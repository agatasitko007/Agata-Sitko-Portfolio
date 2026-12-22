// Interactive MantaSieve model: free rotation on any axis, zoom, feature hotspots.
import * as THREE from 'three';
import { ArcballControls } from 'three/addons/ArcballControls.js';

const fig = document.getElementById('manta3d');
const stage = fig.querySelector('.v3d-stage');
const canvas = fig.querySelector('canvas');
const fallback = fig.querySelector('.v3d-fallback');
const loading = fig.querySelector('.v3d-loading');
const tap = fig.querySelector('.v3d-tap');
const ui = fig.querySelector('.v3d-ui');
const label = fig.querySelector('.v3d-label');
const live = fig.querySelector('.v3d-live');
const svg = fig.querySelector('.v3d-line');
const caption = fig.querySelector('figcaption');
const descEl = label.querySelector('.v3d-desc');
const picker = fig.querySelector('.v3d-select');            // phones: one select instead of four buttons
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(hover: none) and (pointer: coarse)').matches;   // phones and tablets only

// ---------- model file (our own GLB: one mesh per part, 16-bit positions and normals, uvs, indices) ----------
async function loadGLB(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`model ${res.status}`);
  const total = +res.headers.get('Content-Length') || 0;
  let buf;
  if (total && res.body && res.body.getReader) {               // show progress: the model is about 1.5 MB
    const reader = res.body.getReader(), chunks = [];           // chunks, not one buffer: a gzipped response
    let got = 0;                                                // can be longer than its Content-Length
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      loading.textContent = `Loading the 3D model… ${Math.min(99, Math.round(got / total * 100))}%`;
    }
    const bytes = new Uint8Array(got); let at = 0;
    for (const c of chunks) { bytes.set(c, at); at += c.length; }
    buf = bytes.buffer;
  } else {
    buf = await res.arrayBuffer();
  }
  const dv = new DataView(buf);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const view = (i, Type, count, comps) => {
    const bv = json.bufferViews[json.accessors[i].bufferView];
    return new Type(buf, binStart + bv.byteOffset, count * comps);
  };
  const packed = (i) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(view(i, Int16Array, json.accessors[i].count, 4), 4), 3, 0, true);   // 16-bit x, y, z + padding
  return json.meshes.map((m) => {
    const p = m.primitives[0], a = json.accessors;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', packed(p.attributes.POSITION));
    g.setAttribute('normal', packed(p.attributes.NORMAL));
    g.setAttribute('uv', new THREE.BufferAttribute(view(p.attributes.TEXCOORD_0, Float32Array, a[p.attributes.TEXCOORD_0].count, 2), 2));
    const ia = a[p.indices];
    g.setIndex(new THREE.BufferAttribute(view(p.indices, ia.componentType === 5125 ? Uint32Array : Uint16Array, ia.count, 1), 1));
    return { name: m.name, geometry: g };
  });
}

// ---------- materials ----------
// a repeating texture drawn pixel by pixel: paint(x, y) returns [r, g, b] in 0..1
function tile(w, h, paint, repeat, srgb) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), im = x.createImageData(w, h);
  for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) {
    const p = paint(i, j);
    im.data[o] = p[0] * 255; im.data[o + 1] = p[1] * 255; im.data[o + 2] = p[2] * 255; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function normalTile(w, h, height, depth, repeat) {
  const at = (i, j) => height((i + w) % w, (j + h) % h);
  return tile(w, h, (i, j) => {
    const n = new THREE.Vector3((at(i - 1, j) - at(i + 1, j)) * depth, (at(i, j + 1) - at(i, j - 1)) * depth, 1).normalize();   // canvas y runs down, v runs up
    return [n.x / 2 + 0.5, n.y / 2 + 0.5, n.z / 2 + 0.5];
  }, repeat);
}
// 2x2 twill, four yarns each way: every yarn passes over two and under two, one step along per row
function twill() {
  const S = 256, Y = S / 4, rep = [1 / 0.05, 1 / 0.05];                    // each yarn is 1/160 of the wingspan wide
  const yarn = (i, j) => {
    const a = Math.floor(i / Y), b = Math.floor(j / Y), k = (a + b) % 4, up = k < 2;   // up: the lengthwise yarn is on top
    const across = ((up ? i : j) % Y) / Y, along = up ? ((k === 0 ? 0 : 1) + (j % Y) / Y) / 2 : ((k === 2 ? 0 : 1) + (i % Y) / Y) / 2;
    return { up, across, along };
  };
  const height = (i, j) => { const y = yarn(i, j); return Math.sqrt(Math.max(0, 1 - (2 * y.across - 1) ** 2)) * 0.55 + Math.sin(Math.PI * y.along) * 0.75; };
  const fibre = (y) => 0.93 + 0.07 * Math.sin(y.across * 40);
  return {
    map: tile(S, S, (i, j) => {
      const y = yarn(i, j), edge = Math.min(1, Math.min(y.across, 1 - y.across) * 9, Math.min(y.along, 1 - y.along) * 14 + 0.2);
      const v = (y.up ? 0.21 : 0.12) * fibre(y) * (0.35 + 0.65 * edge); return [v, v * 0.985, v * 0.955];
    }, rep, true),
    normalMap: normalTile(S, S, height, 7, rep),
    anisotropyMap: tile(S, S, (i, j) => (yarn(i, j).up ? [0.5, 1, 1] : [1, 0.5, 1]), rep),
  };
}
// perforated sheet: hexagonal holes on a staggered grid
function perforated() {
  const W = 128, H = 222, p = 0.0115, rep = [1 / p, 1 / (p * Math.sqrt(3))];
  const edge = (i, j) => {                                                   // 0 at a hole centre, 1 halfway to the next hole
    let d = 9;
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
      const x = Math.abs((i + 0.5) / W - cx), y = Math.abs((j + 0.5) / H - cy) * Math.sqrt(3);
      d = Math.min(d, Math.max(x, x / 2 + y * 0.866) * 2);
    }
    return d;
  };
  const s = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
  return {
    map: tile(W, H, (i, j) => { const v = 0.025 + 0.42 * s(0.66, 0.74, edge(i, j)); return [v, v * 1.02, v * 1.05]; }, rep, true),
    normalMap: normalTile(W, H, (i, j) => s(0.62, 0.86, edge(i, j)), 5, rep),
    roughnessMap: tile(W, H, (i, j) => { const m = s(0.66, 0.74, edge(i, j)); return [0, 1 - 0.62 * m, m]; }, rep),
  };
}
function materials() {
  const Phys = THREE.MeshPhysicalMaterial;
  // brushed metal: fine streaks across the span, only in the roughness so the colour stays even
  const row = Array.from({ length: 256 }, () => Math.random());
  const brushed = tile(256, 256, (i, j) => [0, 0.86 + 0.14 * (row[j] * 0.7 + row[(j * 7 + (i >> 5)) % 256] * 0.3), 1], [1.5, 5]);
  const paint = new Phys({ color: 0x64717f, metalness: 0.8, roughness: 0.44, roughnessMap: brushed, clearcoat: 0.35, clearcoatRoughness: 0.28 });
  const weave = twill();
  const carbon = new Phys({ ...weave, metalness: 0.2, roughness: 0.45, anisotropy: 0.6, normalScale: new THREE.Vector2(0.55, 0.55), clearcoat: 0.7, clearcoatRoughness: 0.16 });
  const mesh = new Phys({ ...perforated(), metalness: 0.7, roughness: 1 });
  const seam = new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.55 });
  const dark = new Phys({ color: 0x040405, roughness: 0.9, specularIntensity: 0.35, envMapIntensity: 0.5 });
  const satin = new Phys({ color: 0x1b1d20, metalness: 0.5, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const blade = new Phys({ color: 0x3a4047, metalness: 0.7, roughness: 0.32 });
  const lens = new Phys({ color: 0x0a0b0d, metalness: 0.4, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05 });
  const iris = new Phys({ color: 0x10246b, metalness: 0.6, roughness: 0.18, clearcoat: 1 });
  const glass = new Phys({ color: 0x000000, roughness: 0.06, envMapIntensity: 0.45, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });   // black + additive = only its reflections show
  return { body: paint, panel: paint, collar: paint, wing_l: carbon, wing_r: carbon, thruster: carbon, lip: carbon, mesh, seam, dark, nozzle: satin, prop: blade, lens, iris, glass };
}

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
// photo studio for the reflections: a pale room with large soft boxes, which give the metal its broad highlights
function studio() {
  const s = new THREE.Scene(), glow = (v, side) => new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v * 1.03), side });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), glow(0.32, THREE.BackSide)));
  const box = (w, h, x, y, z, v) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(v, THREE.DoubleSide)); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(9, 5, -5, 9, 3, 5); box(5, 9, 10, 5, -3, 4); box(10, 3, 0, 4, -11, 3); box(8, 3, -3, 2, 11, 2.2); box(16, 11, 3, -10, 3, 1.9);
  return s;
}
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(studio(), 0.03).texture;
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 4, 1.5); scene.add(key);
const rim = new THREE.DirectionalLight(0xc87830, 0.7); rim.position.set(-3, 1.5, -3); scene.add(rim);   // warm rim in the site's orange

const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
const START = new THREE.Vector3(-0.7, 0.95, 1.1).normalize().multiplyScalar(3.3);
camera.position.copy(START); camera.lookAt(0, 0, 0);

const controls = new ArcballControls(camera, canvas, scene);
controls.setGizmosVisible(false);
controls.enablePan = false; controls.enableFocus = false; controls.enableGrid = false; controls.cursorZoom = false;
controls.minDistance = 1.7; controls.maxDistance = 8;
controls.saveState();

const model = new THREE.Group(); scene.add(model);
let hotspots = [], buttons = [], props = [];

function fitDist() {                                       // far enough for the whole model in tall (phone) frames too
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return Math.max(START.length(), 1.25 / (t * camera.aspect));
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  shift = 0; camera.clearViewOffset();                      // shiftView() eases it back for the new size
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---------- interaction state ----------
let lastInput = -1e9, visible = true, active = !coarse, tween = null, openId = null;
const clock = new THREE.Clock();
const WORLD_UP = new THREE.Vector3(0, 1, 0);
function touched() { lastInput = performance.now(); }
controls.addEventListener('start', () => { touched(); tween = null; });
controls.addEventListener('change', touched);

function syncControls() { camera.updateMatrix(); controls.updateMatrixState(); }

function realUp() { camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion); }   // keep any roll from free rotation
function orbit(axis, ang) {                                 // rotate camera about the origin (keyboard / idle spin)
  realUp();
  camera.position.applyAxisAngle(axis, ang); camera.up.applyAxisAngle(axis, ang);
  camera.lookAt(0, 0, 0); syncControls();
}
function zoomBy(f) {
  const d = THREE.MathUtils.clamp(camera.position.length() * f, controls.minDistance, controls.maxDistance);
  camera.position.setLength(d); syncControls();
}

// eased sweep on the sphere to a preset direction
function sweepTo(dir, dist, done) {
  realUp();
  const from = camera.position.clone(), to = dir.clone().normalize().multiplyScalar(dist);
  const upFrom = camera.up.clone(), upTo = new THREE.Vector3(0, 1, 0);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  const d0 = from.length(), d1 = dist, t0 = performance.now(), T = reduce ? 1 : 1100;
  tween = (now) => {
    const k = Math.min(1, (now - t0) / T), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    const q = qa.clone().slerp(qb, e);
    camera.position.copy(from).normalize().applyQuaternion(q).multiplyScalar(d0 + (d1 - d0) * e);
    camera.up.copy(upFrom).lerp(upTo, e).normalize();
    camera.lookAt(0, 0, 0); syncControls();
    if (k >= 1) { tween = null; done && done(); }
  };
}

// while a label is open the model slides down, so the text doesn't cover the part it describes
let shift = 0;
function shiftView() {
  const h = stage.clientHeight, to = openId === null ? 0 : Math.min(label.offsetHeight * 0.45, h * 0.25);
  if (Math.abs(to - shift) < 0.5) { if (shift === to) return; shift = to; } else shift += (to - shift) * (reduce ? 1 : 0.12);
  if (shift) camera.setViewOffset(stage.clientWidth, h, 0, -shift, stage.clientWidth, h); else camera.clearViewOffset();
}

// ---------- hotspots and label ----------
const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
function screenOf(p) {
  tmp.copy(p).project(camera);
  return { x: (tmp.x * 0.5 + 0.5) * stage.clientWidth, y: (-tmp.y * 0.5 + 0.5) * stage.clientHeight, z: tmp.z };
}
// where a hotspot's button goes: h.clear lifts it above a small feature of that radius, so it doesn't hide it
function buttonAt(h) {
  const s = screenOf(h.p);
  if (h.clear) s.y -= h.clear * stage.clientHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(h.p)) + 24;
  return s;
}
function placeHotspots() {
  hotspots.forEach((h, i) => {
    const s = buttonAt(h), b = buttons[i];
    camDir.copy(camera.position).sub(h.p).normalize();
    const facing = camDir.dot(h.n) > 0.05 && s.z < 1;
    b.style.transform = `translate(${s.x}px, ${s.y}px)`;
    b.classList.toggle('away', !facing);
  });
  if (openId !== null) drawLine();
}
function drawLine() {
  const h = hotspots[openId], s = buttonAt(h);
  const sr = stage.getBoundingClientRect(), lr = label.getBoundingClientRect();
  const lx = lr.left - sr.left + (s.x < lr.left - sr.left ? 0 : lr.width), ly = lr.top - sr.top + lr.height / 2;
  const path = svg.querySelector('path');
  path.setAttribute('d', `M${s.x},${s.y} L${(s.x + lx) / 2},${ly} L${lx},${ly}`);
}
function openFeature(i) {
  const h = hotspots[i];
  closeLabel(true);
  sweepTo(new THREE.Vector3(...h.view), Math.max(3.0, fitDist() * 0.85), () => {
    openId = i;
    label.querySelector('.v3d-name').textContent = h.name;
    descEl.textContent = h.desc; descEl.hidden = !h.desc;      // no placeholder text when a feature has no description
    label.hidden = false; svg.removeAttribute('hidden');
    drawLine();
    const path = svg.querySelector('path'), len = path.getTotalLength();
    path.style.transition = 'none'; path.style.strokeDasharray = len; path.style.strokeDashoffset = reduce ? 0 : len;
    requestAnimationFrame(() => { path.style.transition = reduce ? 'none' : 'stroke-dashoffset .6s ease-out'; path.style.strokeDashoffset = 0; });
    label.classList.remove('show'); requestAnimationFrame(() => label.classList.add('show'));
    live.textContent = h.desc ? `${h.name}. ${h.desc}` : h.name;
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    fig.querySelectorAll('.v3d-feature').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    if (picker) picker.value = String(i);
  });
}
function closeLabel(quiet) {
  openId = null; label.hidden = true; svg.setAttribute('hidden', ''); label.classList.remove('show');
  buttons.forEach((b) => b.setAttribute('aria-pressed', 'false'));
  fig.querySelectorAll('.v3d-feature').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  if (picker && !quiet) picker.value = '';
  if (!quiet) live.textContent = '';
}
label.querySelector('.v3d-close').addEventListener('click', () => closeLabel());

// ---------- keyboard and buttons ----------
canvas.addEventListener('keydown', (e) => {
  realUp();
  const right = new THREE.Vector3().crossVectors(camera.up, camera.position).normalize();
  const step = 0.14; let used = true;
  if (e.key === 'ArrowLeft') orbit(camera.up, -step);
  else if (e.key === 'ArrowRight') orbit(camera.up, step);
  else if (e.key === 'ArrowUp') orbit(right, -step);
  else if (e.key === 'ArrowDown') orbit(right, step);
  else if (e.key === '+' || e.key === '=') zoomBy(0.88);
  else if (e.key === '-' || e.key === '_') zoomBy(1.12);
  else if (e.key === 'Escape') closeLabel();
  else used = false;
  if (used) { e.preventDefault(); touched(); tween = null; }
});
fig.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openId !== null) closeLabel(); });
fig.querySelector('[data-act="in"]').addEventListener('click', () => { touched(); zoomBy(0.85); });
fig.querySelector('[data-act="out"]').addEventListener('click', () => { touched(); zoomBy(1.18); });
// pause / resume the idle turntable (WCAG 2.2.2: moving content can be stopped)
let spinPaused = false;
const spinBtn = fig.querySelector('[data-act="spin"]');
if (spinBtn) {
  if (reduce) spinBtn.hidden = true;                                       // nothing moves on its own anyway
  spinBtn.addEventListener('click', () => {
    spinPaused = !spinPaused;
    spinBtn.setAttribute('aria-pressed', String(spinPaused));
    spinBtn.setAttribute('aria-label', spinPaused ? 'Resume rotation' : 'Pause rotation');
    spinBtn.innerHTML = spinPaused ? '&#9654;' : '&#10074;&#10074;';
  });
}
fig.querySelector('[data-act="reset"]').addEventListener('click', () => { closeLabel(); touched(); sweepTo(START, fitDist()); });
fig.querySelectorAll('.v3d-feature').forEach((b, i) => b.addEventListener('click', () => { touched(); activate(); openFeature(i); }));
if (picker) picker.addEventListener('change', () => { if (picker.value === '') { closeLabel(); return; } touched(); activate(); openFeature(+picker.value); });

// tap-to-explore on touch screens so swiping past the model still scrolls the page
function activate() { active = true; tap.hidden = true; canvas.style.touchAction = 'none'; controls.enabled = true; }
function deactivate() { if (!coarse) return; active = false; tap.hidden = false; canvas.style.touchAction = 'pan-y'; controls.enabled = false; }
tap.addEventListener('click', () => { activate(); canvas.focus({ preventScroll: true }); });
new IntersectionObserver((es) => es.forEach((en) => { visible = en.isIntersecting; if (!visible) deactivate(); })).observe(fig);

// the model is the hero image, so the mouse wheel scrolls the page until the visitor clicks the model
// (trackpad pinch arrives as ctrl + wheel and always zooms)
let wheelZoom = false;
canvas.addEventListener('pointerdown', () => { wheelZoom = true; });
stage.addEventListener('pointerleave', () => { wheelZoom = false; });
stage.addEventListener('wheel', (e) => { if (!wheelZoom && !e.ctrlKey) e.stopPropagation(); }, { capture: true });

// ---------- loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!visible || document.hidden) return;
  shiftView();
  if (tween) tween(now);
  else if (!reduce && !spinPaused && openId === null && now - lastInput > 4000) orbit(WORLD_UP, dt * 0.22);   // turntable spin: never tips onto an edge-on view
  if (!reduce && !spinPaused) props.forEach((p) => { p.rotation.z += dt * p.userData.speed; });
  controls.update();
  renderer.render(scene, camera);
  placeHotspots();
}

// ---------- start ----------
(async () => {
  try {
    loading.hidden = false;
    const [parts, hot] = await Promise.all([loadGLB(fig.dataset.glb), fetch(fig.dataset.hotspots).then((r) => { if (!r.ok) throw new Error(`hotspots ${r.status}`); return r.json(); })]);
    const mats = materials();
    parts.forEach((p) => {
      const m = new THREE.Mesh(p.geometry, mats[p.name] || mats.prop); m.name = p.name;
      if (hot.props[p.name]) { m.position.set(...hot.props[p.name]); m.userData.speed = p.name.startsWith('prop_l') ? -2.6 : 2.6; props.push(m); }
      model.add(m);
    });
    if (location.search.includes('debug')) window.__v3d = { THREE, model, camera, controls, renderer, scene, syncControls };
    const descs = JSON.parse(fig.dataset.descs || '{}');
    hotspots = hot.hotspots.map((h) => ({ ...h, p: new THREE.Vector3(...h.p), n: new THREE.Vector3(...h.n), desc: descs[h.id] || '' }));
    const layer = fig.querySelector('.v3d-hotspots');
    buttons = hotspots.map((h, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = h.clear ? 'v3d-hot lifted' : 'v3d-hot'; b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', `Show ${h.name}`); b.innerHTML = `<span>${i + 1}</span>`;
      b.addEventListener('click', () => { touched(); openFeature(i); });
      layer.appendChild(b); return b;
    });
    resize();
    camera.position.setLength(fitDist()); syncControls(); controls.saveState();
    if (coarse) deactivate(); else activate();
    renderer.render(scene, camera);
    fallback.hidden = true; loading.hidden = true; canvas.hidden = false; layer.hidden = false; ui.hidden = false;
    fig.classList.add('live');
    caption.textContent = coarse
      ? 'MantaSieve in 3D. Tap to explore, then drag to spin it, pinch to zoom or pick a feature.'
      : 'MantaSieve in 3D. Drag to spin it, click it and scroll to zoom, or pick a feature.';
    requestAnimationFrame(frame);
  } catch (err) {
    // show the final render instead and say so, on screen and to screen readers
    loading.hidden = true; canvas.hidden = true; ui.hidden = true; tap.hidden = true; label.hidden = true;
    fig.querySelector('.v3d-hotspots').hidden = true; svg.setAttribute('hidden', '');
    fallback.hidden = false; fig.classList.remove('live');
    caption.textContent = "The 3D model couldn't load. Here is the final render.";
    live.textContent = caption.textContent;
  }
})();
