// Interactive MantaSieve model: free rotation on any axis, zoom, feature hotspots.
import * as THREE from 'three';
import { ArcballControls } from 'three/addons/ArcballControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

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

// ---------- model file (our own GLB: one mesh per part, positions/normals/uvs/indices) ----------
async function loadGLB(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`model ${res.status}`);
  const total = +res.headers.get('Content-Length') || 0;
  let buf;
  if (total && res.body && res.body.getReader) {               // show progress: the model is about 1 MB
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
  return json.meshes.map((m) => {
    const p = m.primitives[0], a = json.accessors;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(view(p.attributes.POSITION, Float32Array, a[p.attributes.POSITION].count, 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(view(p.attributes.NORMAL, Float32Array, a[p.attributes.NORMAL].count, 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(view(p.attributes.TEXCOORD_0, Float32Array, a[p.attributes.TEXCOORD_0].count, 2), 2));
    const ia = a[p.indices];
    g.setIndex(new THREE.BufferAttribute(view(p.indices, ia.componentType === 5125 ? Uint32Array : Uint16Array, ia.count, 1), 1));
    return { name: m.name, geometry: g };
  });
}

// ---------- materials ----------
function carbonTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), n = 16, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const warp = ((i + j) % 4) < 2;                       // 2x2 twill
    const gr = warp ? x.createLinearGradient(i * s, 0, i * s + s, 0) : x.createLinearGradient(0, j * s, 0, j * s + s);
    gr.addColorStop(0, warp ? '#2a2d32' : '#33373c');
    gr.addColorStop(0.5, warp ? '#5d636b' : '#484d54');
    gr.addColorStop(1, warp ? '#2a2d32' : '#33373c');
    x.fillStyle = gr; x.fillRect(i * s, j * s, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function materials(renderer) {
  const weave = carbonTexture(); weave.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const paint = new THREE.MeshPhysicalMaterial({ color: 0x56636f, metalness: 0.45, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.5 });
  const carbon = new THREE.MeshPhysicalMaterial({ color: 0x8a8f96, map: weave, metalness: 0.2, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.9 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0f1622, metalness: 0.4, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.9 });
  const satin = new THREE.MeshPhysicalMaterial({ color: 0x2a2d31, metalness: 0.65, roughness: 0.4 });
  [paint, carbon, glass, satin].forEach((m) => { m.side = THREE.DoubleSide; });   // some CAD surfaces face inwards
  return { body: paint, belly_rim: paint, thruster_ring: paint, dome: glass, belly_panel: carbon, thruster: carbon,
    wing_l: carbon, wing_r: carbon, thruster_small_l: satin, thruster_small_r: satin };
}

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
scene.environmentRotation.set(1.25, 0.6, 0);   // keep the bright studio panels off the top surface
const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(4, 3, -1); scene.add(key);
const rim = new THREE.DirectionalLight(0xc87830, 0.8); rim.position.set(-3, 1.5, -3); scene.add(rim);
const fill = new THREE.DirectionalLight(0xbfd2e6, 0.5); fill.position.set(-4, 1.5, 3); scene.add(fill);   // cool fill from the left
scene.add(new THREE.HemisphereLight(0x262b31, 0x9aa4b0, 1.5));   // lifts the underside so the belly panel reads   // warm rim in the site's orange

const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
const START = new THREE.Vector3(0.75, 1.25, 1.05).normalize().multiplyScalar(3.3);
camera.position.copy(START); camera.lookAt(0, 0, 0);

const controls = new ArcballControls(camera, canvas, scene);
controls.setGizmosVisible(false);
controls.enablePan = false; controls.enableFocus = false; controls.enableGrid = false; controls.cursorZoom = false;
controls.minDistance = 1.7; controls.maxDistance = 8;
controls.saveState();

const model = new THREE.Group(); scene.add(model);
let hotspots = [], buttons = [];

function fitDist() {                                       // far enough for the whole model in tall (phone) frames too
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return Math.max(START.length(), 1.25 / (t * camera.aspect));
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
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

// ---------- hotspots and label ----------
const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
function screenOf(p) {
  tmp.copy(p).project(camera);
  return { x: (tmp.x * 0.5 + 0.5) * stage.clientWidth, y: (-tmp.y * 0.5 + 0.5) * stage.clientHeight, z: tmp.z };
}
function placeHotspots() {
  hotspots.forEach((h, i) => {
    const s = screenOf(h.p), b = buttons[i];
    camDir.copy(camera.position).sub(h.p).normalize();
    const facing = camDir.dot(h.n) > 0.05 && s.z < 1;
    b.style.transform = `translate(${s.x}px, ${s.y}px)`;
    b.classList.toggle('away', !facing);
  });
  if (openId !== null) drawLine();
}
function drawLine() {
  const h = hotspots[openId], s = screenOf(h.p);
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
  if (tween) tween(now);
  else if (!reduce && !spinPaused && openId === null && now - lastInput > 4000) orbit(WORLD_UP, dt * 0.22);   // turntable spin: never tips onto an edge-on view
  controls.update();
  renderer.render(scene, camera);
  placeHotspots();
}

// ---------- start ----------
(async () => {
  try {
    loading.hidden = false;
    const [parts, hot] = await Promise.all([loadGLB(fig.dataset.glb), fetch(fig.dataset.hotspots).then((r) => { if (!r.ok) throw new Error(`hotspots ${r.status}`); return r.json(); })]);
    const mats = materials(renderer);
    parts.forEach((p) => model.add(new THREE.Mesh(p.geometry, mats[p.name] || mats.body)));
    if (location.search.includes('debug')) window.__v3d = { THREE, model, camera, controls, renderer, scene, syncControls };
    const descs = JSON.parse(fig.dataset.descs || '{}');
    hotspots = hot.hotspots.map((h) => ({ ...h, p: new THREE.Vector3(...h.p), n: new THREE.Vector3(...h.n), desc: descs[h.id] || '' }));
    const layer = fig.querySelector('.v3d-hotspots');
    buttons = hotspots.map((h, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'v3d-hot'; b.setAttribute('aria-pressed', 'false');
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
