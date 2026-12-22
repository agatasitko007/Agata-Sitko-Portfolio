// Interactive rugged speaker: turning it takes it apart, a full turn puts it back together.
// All sizes are read off Agata's orthographic drawings (1 unit = 1 drawing pixel), origin on the triangle's centre line.
// x runs along the speaker, y is up, z faces the switch side.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

const fig = document.getElementById('speaker3d');
const stage = fig.querySelector('.v3d-stage');
const canvas = fig.querySelector('canvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, C30 = Math.cos(Math.PI / 6), TAN30 = Math.tan(Math.PI / 6);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;

// ---------- how far apart, from how far it has been turned ----------
// 0 = whole, 1 = fully apart. Whole near each full turn, apart around each half turn.
function explodeAt(turn) {
  const t = turn / TAU, half = 1 - Math.abs((t - Math.floor(t)) * 2 - 1);
  return clamp((half - 0.1) / 0.7, 0, 1);
}
console.assert(explodeAt(0) === 0 && explodeAt(TAU) === 0 && explodeAt(-TAU) === 0, 'whole at every full turn');
console.assert(explodeAt(Math.PI) === 1 && explodeAt(-Math.PI) === 1, 'apart at every half turn');

// ---------- textures (drawn here, so there is nothing to download) ----------
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function worn(dirt, scratch) {                               // tileable grime, speckle and scratches on white
  const S = 1024;
  const t = canvasTexture(S, S, (x) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, S, S);
    const tile = (px, py, f) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { x.save(); x.translate(px + dx, py + dy); f(); x.restore(); } };
    for (let i = 0; i < 90; i++) {
      const r = 40 + rnd() * 150, a = rnd() * 0.075, px = rnd() * S, py = rnd() * S;
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${dirt},${a})`); g.addColorStop(1, `rgba(${dirt},0)`);
      tile(px, py, () => { x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r); });
    }
    for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${dirt},${rnd() * 0.22})`; const s = 1 + rnd() * 1.8; x.fillRect(rnd() * S, rnd() * S, s, s); }
    for (let i = 0; i < 70; i++) {
      const a = rnd() * TAU, l = 8 + rnd() * 45, w = 0.6 + rnd(), al = 0.12 + rnd() * 0.3, px = rnd() * S, py = rnd() * S;
      tile(px, py, () => { x.rotate(a); x.strokeStyle = `rgba(${scratch},${al})`; x.lineWidth = w; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l / 2, 3, l, 0); x.stroke(); });
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 420, 1 / 420);
  return t;
}
const grain = canvasTexture(256, 256, (x) => {
  const d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 105 + rnd() * 90; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
});
grain.colorSpace = THREE.NoColorSpace; grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(1 / 130, 1 / 130);

// ---------- materials (colours from the portfolio renders) ----------
const std = (color, roughness, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide, vertexColors: true, ...more });
const lightWear = worn('74,66,56', '60,54,48'), darkWear = worn('20,20,20', '20,20,20');
const M = {
  light: std(0xc6c3bd, 0.7, 0, { map: lightWear, bumpMap: grain, bumpScale: 0.5 }),
  dark: std(0x5a5a57, 0.7, 0.1, { map: darkWear, bumpMap: grain, bumpScale: 1.6 }),
  under: std(0x2b2b2a, 0.85),
  orange: std(0xcf6512, 0.62, 0, { map: lightWear, bumpMap: grain, bumpScale: 0.8 }),
  grille: std(0x34363a, 0.55),
  mesh: std(0x0b0c0d, 0.95, 0, { transparent: true, opacity: 0.8, depthWrite: false }),
  black: std(0x17181a, 0.5),
  hole: std(0x050505, 0.95),
  foam: std(0x1d1e20, 0.9),
  bolt: std(0x6d6c69, 0.42, 0.8),
  steel: std(0xc9cbcd, 0.28, 0.9),
  silver: std(0x9c9fa3, 0.45, 0.55),
  cone: std(0xc3c5c9, 0.36, 0.55),
  brass: std(0xc79a4a, 0.35, 0.85),
  pcb: std(0x17663a, 0.5, 0.1),
  white: std(0xeeece6, 0.55),
  red: std(0xd23a22, 0.5),
  blue: std(0x2347c4, 0.45), yellow: std(0xf0b416, 0.45), redLink: std(0xd4252a, 0.45),
};
for (const k of ['blue', 'yellow']) M[k].vertexColors = false;   // wires are built as plain tubes

// ---------- geometry helpers ----------
const v3 = (...a) => new THREE.Vector3(...a);
const near = (a, b) => Math.abs(a - b) < 0.01;
function mesh(geo, mat, parent, pos, rot) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (parent) parent.add(m);
  return m;
}
const box = (w, h, d, mat, parent, pos, rot) => mesh(new THREE.BoxGeometry(w, h, d), mat, parent, pos, rot);
function soup(tris, mat, parent) {                           // flat-shaded triangles: [point, uv, shade] x 3
  const pos = [], uv = [], col = [];
  for (const [p, t, c] of tris) { pos.push(...p); uv.push(...t); col.push(c, c, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return mesh(g, mat, parent);
}
function poly(points, holes = []) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes = holes; return s;
}
function roundRect(w, h, r, S = THREE.Shape, cx = 0, cy = 0) {
  const s = new S(), x = cx - w / 2, y = cy - h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
const circle = (r, S = THREE.Path, cx = 0, cy = 0) => { const s = new S(); s.absarc(cx, cy, r, 0, TAU); return s; };
function extrude(shape, depth, bevel, mat, parent, pos) {    // front face ends at pos.z + depth, bevel included
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 20 });
  g.translate(0, 0, bevel);
  return mesh(g, mat, parent, pos);
}
function lathe(profile, mat, parent, seg = 40, from = 0, len = TAU) {   // profile [radius, z]; hard edge at every point
  for (let i = 1; i < profile.length; i++) {
    const g = new THREE.LatheGeometry([profile[i - 1], profile[i]].map(([r, z]) => new THREE.Vector2(r, z)), seg, from, len);
    mesh(g, mat, parent, null, [Math.PI / 2, 0, 0]);
  }
}
function bake(group) {                                       // merge an assembly into one mesh per material
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), byMat = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  });
  group.clear();
  for (const [mat, list] of byMat) {
    const n = list.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
      const a = new Float32Array(n * size).fill(1); let at = 0;
      for (const g of list) { if (g.attributes[name]) a.set(g.attributes[name].array, at); at += g.attributes.position.count * size; }
      out.setAttribute(name, new THREE.BufferAttribute(a, size));
    }
    const m = mesh(out, mat, group);
    m.castShadow = !mat.transparent; m.receiveShadow = true;
  }
  return group;
}
function decal(w, h, draw, parent, pos, rot, px = 8) {       // printed graphics
  const map = canvasTexture(w * px, h * px, (x, W, H) => { x.scale(px, px); x.translate(w / 2, h / 2); draw(x); });
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return mesh(new THREE.PlaneGeometry(w, h), mat, parent, pos, rot);
}
function stroke(x, lines, width, color) {
  x.strokeStyle = color; x.lineWidth = width; x.lineJoin = 'miter'; x.lineCap = 'butt';
  for (const l of lines) { x.beginPath(); l.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); }
}

// ---------- screws ----------
function screw(parent, pos, { len = 0, r = 7.5, cross = false, mat = M.bolt, seat = true, rot } = {}) {
  const g = new THREE.Group(); g.position.set(...pos); if (rot) g.rotation.set(...rot); parent.add(g);
  let drive;
  if (cross) { const a = r * 0.62, b = r * 0.17; drive = new THREE.Path([[b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b], [-b, -a], [b, -a], [b, -b], [a, -b], [a, b]].map((p) => new THREE.Vector2(...p))); }
  else drive = new THREE.Path(Array.from({ length: 6 }, (_, i) => new THREE.Vector2(Math.cos(i * TAU / 6) * r * 0.5, Math.sin(i * TAU / 6) * r * 0.5)));
  const head = circle(r, THREE.Shape); head.holes = [drive];
  const geo = new THREE.ExtrudeGeometry(head, { depth: 1.8, bevelThickness: 0.9, bevelSize: 0.9, bevelOffset: -0.9, bevelSegments: 2, curveSegments: 14 });
  mesh(geo, mat, g, [0, 0, 0.6]);
  mesh(new THREE.CircleGeometry(r * 0.75, 16), M.hole, g, [0, 0, 0.7]);
  if (seat) mesh(new THREE.CircleGeometry(r + 1.8, 28), M.under, g, [0, 0, 0.25]);
  if (len) {
    const pts = []; for (let z = 0; z > -len + 4; z -= 3.2) pts.push([4.3, z], [3.3, z - 1.6]);
    pts.push([0.4, -len]);
    mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 12), mat, g, null, [Math.PI / 2, 0, 0]);
  }
  return g;
}

// ---------- the shell: a truncated triangle, narrowing to a waist ----------
const L = 216, W = 72, G = 144;                              // body half length, half length of the flat waist, bumper-side part line
const RE = 136, RC = 98.7, TE = 225, TC = 187;               // centre line to face / to cut-off corner, at the ends and the waist
const along = (x) => clamp((Math.abs(x) - W) / (L - W), 0, 1);
const R = (x) => lerp(RC, RE, along(x)), T = (x) => lerp(TC, TE, along(x));
const V = (x) => (T(x) - 0.5 * R(x)) / C30;                  // half width of a face
const H = (x) => (2 * R(x) - T(x)) * TAN30;                  // half width of a cut-off corner
const atR = (x, v, r) => [x, r * 0.5 + v * C30, r * C30 - v * 0.5];   // front face: normal (0, .5, .87), "up" (0, .87, -.5)
const facePt = (x, v, d) => atR(x, v, R(x) - d);
const cornerPt = (x, w, d) => [x, T(x) - d, -w];

const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
function offset(p, amounts) {                                // move each edge i (p[i] to p[i+1]) inwards
  const n = p.length;
  const lines = p.map((a, i) => { const b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l; return [nx, ny, nx * a[0] + ny * a[1] + amounts[i]]; });
  return lines.map((b, i) => { const a = lines[(i + n - 1) % n], det = a[0] * b[1] - b[0] * a[1]; return [(a[2] * b[1] - b[2] * a[1]) / det, (a[0] * b[2] - b[0] * a[2]) / det]; });
}
// one shell panel: a light plate with grooved, bevelled part lines over a dark liner that forms the groove floor
function panel(parent, pt, half, points) {
  const p = area(points) > 0 ? points : [...points].reverse();
  const isFold = (a, b) => (near(a[0], b[0]) && (near(Math.abs(a[0]), W) || near(Math.abs(a[0]), L)))
    || (near(Math.abs(a[1]), half(a[0])) && near(Math.abs(b[1]), half(b[0])));
  const groove = p.map((a, i) => (isFold(a, p[(i + 1) % p.length]) ? 0 : 1));
  const outer = offset(p, groove.map((g) => g * 1.5)), top = offset(p, groove.map((g) => g * 2.9));
  const cx = top.reduce((s, a) => s + a[0], 0) / top.length, cy = top.reduce((s, a) => s + a[1], 0) / top.length;
  const inner = top.map(([a, b]) => [lerp(a, cx, 0.2), lerp(b, cy, 0.2)]);
  const tint = 0.97 + rnd() * 0.05, n = p.length, tris = [];
  const vert = (q, d, c) => [pt(q[0], q[1], d), q, c * tint];
  const ring = (a, da, ca, b, db, cb) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push(vert(a[i], da, ca), vert(a[j], da, ca), vert(b[j], db, cb), vert(a[i], da, ca), vert(b[j], db, cb), vert(b[i], db, cb)); } };
  ring(outer, 4, 0.35, outer, 1.4, 0.6); ring(outer, 1.4, 0.72, top, 0, 0.86); ring(top, 0, 0.88, inner, 0, 1);
  for (let i = 1; i < n - 1; i++) tris.push(vert(inner[0], 0, 1), vert(inner[i], 0, 1), vert(inner[i + 1], 0, 1));
  soup(tris, M.light, parent);
  const liner = [], lv = (q, d) => [pt(q[0], q[1], d), q, 1];
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; liner.push(lv(a, 9), lv(b, 9), lv(b, 3.4), lv(a, 9), lv(b, 3.4), lv(a, 3.4)); }
  for (let i = 1; i < n - 1; i++) liner.push(lv(p[0], 3.4), lv(p[i], 3.4), lv(p[i + 1], 3.4), lv(p[0], 9), lv(p[i + 1], 9), lv(p[i], 9));
  soup(liner, M.under, parent);
}
// a frame sitting on the front face at (x, v): local x right, y up the face, z outwards
function onFace(parent, x, v, lift = 0) {
  const k = Math.abs(x) > W ? Math.sign(x) * (RE - RC) / (L - W) : 0;
  const n = v3(0, 0.5, C30), ex = n.clone().multiplyScalar(k).add(v3(1, 0, 0)).normalize(), ey = v3(0, C30, -0.5), ez = ex.clone().cross(ey);
  const g = new THREE.Group(); parent.add(g);
  g.matrix.makeBasis(ex, ey, ez); g.matrix.decompose(g.position, g.quaternion, g.scale);
  g.position.set(...facePt(x, v, 0)).addScaledVector(ez, lift);
  return g;
}
const quad = (a, b, c, d) => [a, b, c, a, c, d].map((p) => [p, [p[0], p[1]], 0.8]);

const POCKET = { x: 122, v: 38.5, floor: 86 };               // the large rectangular opening for the control panel
function buildFace(parent, kind) {                           // 'switch' | 'panel' | 'plain'
  const add = (pts) => panel(parent, facePt, V, pts), line = kind === 'panel' ? 93.5 : 79.5;
  const flips = (pts, both = true) => { for (const sx of [1, -1]) for (const sv of both ? [1, -1] : [1]) add(pts.map(([x, v]) => [x * sx, v * sv])); };
  const { x: px, v: pv, floor } = POCKET;
  flips([[W, line], [W, V(W)], [G, V(G)]]);                  // small corner panels
  if (kind === 'panel') {
    flips([[W, pv], [W, line], [G, V(G)], [L, V(L)], [L, 105], [px, pv]]);
    flips([[px, -pv], [px, pv], [L, 105], [L, -105]], false);
    for (const s of [1, -1]) { add([[-W, line * s], [W, line * s], [W, V(0) * s], [-W, V(0) * s]]); add([[-W, pv * s], [W, pv * s], [W, line * s], [-W, line * s]]); }
    // pocket walls and floor
    const top = [[-px, R(px) - 3], [-W, RC - 3], [W, RC - 3], [px, R(px) - 3]], walls = [];
    for (const s of [1, -1]) {
      for (let i = 0; i < 3; i++) walls.push(...quad(atR(top[i][0], pv * s, floor), atR(top[i + 1][0], pv * s, floor), atR(top[i + 1][0], pv * s, top[i + 1][1]), atR(top[i][0], pv * s, top[i][1])));
      walls.push(...quad(atR(px * s, -pv, floor), atR(px * s, pv, floor), atR(px * s, pv, R(px) - 3), atR(px * s, -pv, R(px) - 3)));
    }
    soup(walls, M.dark, parent);
    const f = onFace(parent, 0, 0, floor - RC), s = roundRect(px * 2, pv * 2, 0.1);
    s.holes = [roundRect(206, 54, 3, THREE.Path)];
    extrude(s, 4, 0, M.dark, f, [0, 0, -4]);
  } else {
    flips([[W, 0], [W, line], [G, V(G)], [L, V(L)], [L, 90]]);
    flips([[W, 0], [L, 90], [L, -90]], false);
    const rows = [[line, V(0)], [0, line], [-line, 0], [-V(0), -line]];
    rows.forEach(([a, b], i) => { if (!(kind === 'switch' && i === 1)) add([[-W, a], [W, a], [W, b], [-W, b]]); });
    if (kind === 'switch') {                                 // dark plate with the switch and power socket holes
      const f = onFace(parent, 0, line / 2);
      const holes = () => [roundRect(35, 25, 2, THREE.Path, -28, 0), circle(14, THREE.Path, 36, 0)];
      const a = roundRect(2 * W, line, 0.1); a.holes = holes(); extrude(a, 5, 0, M.under, f, [0, 0, -9]);
      const b = roundRect(2 * W - 3, line - 5, 3); b.holes = holes(); extrude(b, 3.4, 1, M.dark, f, [0, 0, -4.4]);
    }
  }
  for (const sx of [1, -1]) for (const sv of [1, -1]) screw(onFace(parent, 90 * sx, 142 * sv), [0, 0, 0], { r: 7 });
  if (kind === 'plain') return;
  // printed graphics, placed as in the renders
  const vents = onFace(parent, 34, (line + V(0)) / 2 - 6, 0.25), badge = onFace(parent, 0, -(line + V(0)) / 2, 0.25);
  const slashes = (x, n, w, h, gap, lean, c) => { x.fillStyle = c; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * gap; x.beginPath(); x.moveTo(a - w / 2 - lean, h / 2); x.lineTo(a + w / 2 - lean, h / 2); x.lineTo(a + w / 2 + lean, -h / 2); x.lineTo(a - w / 2 + lean, -h / 2); x.fill(); } };
  decal(62, 26, (x) => { slashes(x, 5, 6.4, 17, 10.5, 3, '#8d877d'); slashes(x, 5, 5, 15.4, 10.5, 3, '#131313'); }, vents);
  decal(116, 28, (x) => {
    const c = '#6a6864', k = [0, 6.5, 13];                   // V257: strokes on a 9 x 13 grid
    x.save(); x.translate(-54, -6.5);
    stroke(x, [[[0, 0], [5, 12.4], [10, 0]]], 2.7, c);
    x.translate(14, 0); stroke(x, [[[0, k[0]], [9, k[0]], [9, k[1]], [0, k[1]], [0, k[2]], [10, k[2]]]], 2.7, c);
    x.translate(14, 0); stroke(x, [[[10, k[0]], [0, k[0]], [0, k[1]], [9, k[1]], [9, k[2]], [0, k[2]]]], 2.7, c);
    x.translate(14, 0); stroke(x, [[[-1, k[0]], [9, k[0]], [4, 14.3]]], 2.7, c);
    x.restore(); x.translate(25, 0); slashes(x, 5, 5.4, 15.6, 11, 3.6, c);
  }, badge);
  if (kind === 'switch') decal(74, 40, (x) => {              // KOM.
    const c = '#4a4a49', o = '#d9741c';
    x.translate(-33, -14);
    stroke(x, [[[3.4, 0], [3.4, 28]], [[17, -0.5], [5, 15.5]], [[8.5, 11.5], [18, 28.6]]], 6.6, c);
    stroke(x, [[[25, 3], [36, 3], [36, 25], [25, 25], [25, 3], [30, 3]]], 6.4, o);
    stroke(x, [[[46, 28], [46, 3.4], [53, 21], [60, 3.4], [60, 28]]], 6.2, c);
    x.fillStyle = c; x.fillRect(64.6, 22.6, 5.4, 5.4);
  }, onFace(parent, -174, 0, 0.3));
}
function buildCorner(parent) {
  const add = (a, b) => panel(parent, cornerPt, H, [[a, -H(a)], [b, -H(b)], [b, H(b)], [a, H(a)]]);
  add(-W, W); add(W, G); add(G, L); add(-G, -W); add(-L, -G);
}
// hexagonal ring around the x axis; profile is [x, inradius, corner cut-off, material]
function rings(parent, profile) {
  const at = (x, r, t) => {
    const h = Math.max(0, (2 * r - t) * TAN30), d = Math.min(t, 2 * r), out = [];
    for (let k = 0; k < 3; k++) for (const s of [1, -1]) { const a = Math.PI / 2 + k * TAU / 3; out.push([x, d * Math.sin(a) - s * h * Math.cos(a), d * Math.cos(a) + s * h * Math.sin(a)]); }
    return out;
  };
  for (let i = 1; i < profile.length; i++) {
    const [x0, r0, t0, mat] = profile[i - 1], [x1, r1, t1] = profile[i];
    const a = at(x0, r0, t0), b = at(x1, r1, t1), tris = [];
    for (let k = 0; k < 6; k++) {
      const j = (k + 1) % 6, len = Math.hypot(a[j][1] - a[k][1], a[j][2] - a[k][2]), w = Math.hypot(x1 - x0, r1 - r0), o = i * 37 + k * 91;
      const c = [[a[k], [o, 0], 1], [a[j], [o + len, 0], 1], [b[j], [o + len, w], 1], [b[k], [o, w], 1]];
      if (len > 0.01) tris.push(c[0], c[1], c[2]);
      tris.push(c[0], c[2], c[3]);
    }
    soup(tris, mat, parent);
  }
}

// ---------- assemblies ----------
const root = new THREE.Group();
function holder(rot) { const g = new THREE.Group(); g.rotation.set(...rot); root.add(g); return g; }
const BACK = [0, Math.PI, 0];
const SCREWS = [];                                           // six per end: every corner, and the middle of every side
for (let k = 0; k < 3; k++) {
  const a = Math.PI / 2 + k * TAU / 3;
  SCREWS.push({ y: 209 * Math.sin(a), z: 209 * Math.cos(a), x: 287.3, len: 88 }, { y: -120.5 * Math.sin(a), z: -120.5 * Math.cos(a), x: 273.4, len: 74 });
}
const toX = [0, Math.PI / 2, 0];                             // points a part built along +z towards +x

function buildBody() {
  const body = new THREE.Group();
  [['switch', [0, 0, 0]], ['panel', BACK], ['plain', [TAU / 3, 0, 0]]].forEach(([kind, rot]) => { const g = new THREE.Group(); g.rotation.set(...rot); body.add(g); buildFace(g, kind); });
  for (let k = 0; k < 3; k++) { const g = new THREE.Group(); g.rotation.x = k * TAU / 3; body.add(g); buildCorner(g); }
  for (const rot of [[0, 0, 0], BACK]) {                     // end flanges with the holes the six screws go into
    const g = new THREE.Group(); g.rotation.set(...rot); body.add(g);
    const u = M.under, d = M.dark;
    rings(g, [[215.5, 134.5, 223, d], [215.5, 107, 192, d], [204, 107, 192, u], [204, 130, 220, u]]);
    for (const s of SCREWS) { lathe([[8, 215.8], [4.6, 215.8]], M.bolt, holderAt(g, s), 24); lathe([[4.6, 215.9], [0, 215.9]], M.hole, holderAt(g, s), 24); }
  }
  return bake(body);
}
function holderAt(g, s) { const h = new THREE.Group(); h.position.set(0, s.y, s.z); h.rotation.set(...toX); g.add(h); return h; }

function buildEnd() {                                        // the triangular frame, its three bumpers and the grille
  const g = new THREE.Group(), { dark: d, light: l } = M;
  rings(g, [[216.5, 136, 222, d], [267, 136, 222, l], [273.4, 129.5, 222, l], [273.4, 111.5, 222, l], [267, 105, 222, d], [239, 92, 222, d], [231, 92, 222, d], [231, 107, 222, d], [216.5, 107, 222, d], [216.5, 136, 222, d]]);
  const flat = new THREE.Matrix4().makeBasis(v3(0, 0, -1), v3(0, 1, 0), v3(1, 0, 0));   // shape (across, outwards) extruded along x
  const cap = poly([[30, 235], [44, 219], [40, 205], [17, 183], [-17, 183], [-40, 205], [-44, 219], [-30, 235]]);
  for (let k = 0; k < 3; k++) {
    const c = new THREE.Group(); c.rotation.x = k * TAU / 3; g.add(c);
    const e = new THREE.Group(); flat.decompose(e.position, e.quaternion, e.scale); c.add(e);
    extrude(cap, 71, 4, d, e, [0, 0, 216.4]);
    if (k === 0) {                                           // top bumper: orange inlay, plus a screw on each shoulder
      box(38, 3, 32, M.orange, e, [0, 234.6, 252]); box(42, 1, 36, M.under, e, [0, 234.8, 252]);
      for (const s of [1, -1]) {
        const h = new THREE.Group(); h.position.set(37 * s, 227, 252);
        h.quaternion.setFromUnitVectors(v3(0, 0, 1), v3(16 * s, 14, 0).normalize()); e.add(h); screw(h, [0, 0, 0], { r: 6.6 });
      }
    } else {                                                 // lower bumpers: orange tab on the shoulder facing up
      const s = k === 1 ? 1 : -1;
      const tab = extrude(poly([[45.2, 219], [41, 204], [30, 204], [30, 236], [31.4, 235.6]].map(([a, b]) => [a * s, b])), 30, 1, M.orange, e, [0, 0, 237]);
      tab.position.y += 0.4;
    }
  }
  const hex = [], pitch = 16.4, col = pitch * C30;
  for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) {
    const a = i * col, b = j * pitch + (i & 1 ? pitch / 2 : 0) + 6;
    if (Math.max(-b, b * 0.5 + Math.abs(a) * C30) < 90) hex.push(new THREE.Path(Array.from({ length: 6 }, (_, k) => new THREE.Vector2(a + 7.9 * Math.cos(k * TAU / 6), b + 7.9 * Math.sin(k * TAU / 6)))));
  }
  const plate = new THREE.Group(); flat.decompose(plate.position, plate.quaternion, plate.scale); g.add(plate);
  const tri = (r) => [[0, 2 * r], [-r / TAN30, -r], [r / TAN30, -r]];
  extrude(poly(tri(104), hex), 2, 0, M.grille, plate, [0, 0, 233]);
  mesh(new THREE.ShapeGeometry(poly(tri(104))), M.mesh, plate, [0, 0, 231.5]);   // speaker cloth: the grille reads black, the driver shows faintly
  return bake(g);
}
function buildEndScrews() {
  const g = new THREE.Group();
  for (const s of SCREWS) screw(g, [s.x, s.y, s.z], { len: s.len, r: 7.8, rot: toX, seat: false });
  return bake(g);
}

function buildSpeaker() {                                    // faces +z, sits just behind the grille
  const g = new THREE.Group();
  const plate = roundRect(122, 122, 8); plate.holes = [circle(50)];
  extrude(plate, 3, 0.5, M.steel, g, [0, 0, 0]);
  lathe([[57, 3], [57, 6], [54, 7], [51, 6]], M.steel, g, 56);
  const roll = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return new THREE.Vector2(45.5 + 6 * Math.cos(a), 4 + 5.5 * Math.sin(a)); });
  mesh(new THREE.LatheGeometry(roll, 56), M.foam, g, null, [Math.PI / 2, 0, 0]);
  const dome = Array.from({ length: 9 }, (_, i) => new THREE.Vector2(39.6 * (1 - i / 8), 4 + 4 * Math.sin(Math.PI / 2 * i / 8)));
  mesh(new THREE.LatheGeometry(dome, 56), M.cone, g, null, [Math.PI / 2, 0, 0]);
  lathe([[51, 1], [30, -24]], M.black, g, 48);               // back of the cone, seen through the basket
  for (let i = 0; i < 4; i++) lathe([[54, 0], [53, -9], [44, -25]], M.steel, g, 8, i * TAU / 4 - 0.35, 0.7);
  lathe([[57, 0], [55, -5], [51, -5]], M.steel, g, 56); lathe([[46, -21], [44, -26], [0, -26]], M.steel, g, 56);
  lathe([[40, -26], [40, -31]], M.steel, g, 48);
  lathe([[0, -31], [45, -31], [47, -33], [47, -51], [45, -53], [0, -53]], M.black, g, 56);
  lathe([[37, -53], [37, -58], [35.5, -59.5], [0, -59.5]], M.silver, g, 56);
  decal(50, 40, (x) => { x.fillStyle = '#1c1c1c'; x.textAlign = 'center'; x.font = 'bold 12px Arial, sans-serif'; x.fillText('Y', 0, -4); x.fillText('4Ω 3W', 0, 11); }, g, [0, 0, -59.8], [0, Math.PI, 0]);
  for (const a of [47, -47]) for (const b of [47, -47]) { screw(g, [a, b, 3], { r: 6, cross: true, mat: M.steel, seat: false }); lathe([[3, 0], [3, -12], [0, -12]], M.steel, at(g, a, b), 12); }
  box(26, 12, 2, M.brass, g, [0, -51, -13], [0.5, 0, 0]);    // terminal tag
  for (const s of [1, -1]) mesh(new THREE.SphereGeometry(3, 10, 8), M.steel, g, [8 * s, -53, -15]);
  return bake(g);
}
function at(parent, x, y, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

function buildControls() {                                   // rocker switch and power socket, on the front face
  const g = new THREE.Group(), f = onFace(g, 0, 39.75, -1);
  const s = at(f, -28, 0);
  const rim = roundRect(41, 30, 2.5); rim.holes = [roundRect(32, 21, 1.5, THREE.Path)];
  extrude(rim, 4.5, 1, M.black, s, [0, 0, 0]);
  box(33, 23, 25, M.black, s, [0, 0, -12.4]);
  const rocker = extrude(poly([[-15.2, 0], [15.2, 0], [15.2, 9.5], [0, 4.6], [-15.2, 5.6]]), 20, 0.6, M.black, s);
  rocker.rotation.x = Math.PI / 2; rocker.position.set(0, 10, 0);
  decal(9, 9, (x) => { x.strokeStyle = '#fff'; x.lineWidth = 1.3; x.beginPath(); x.arc(0, 0, 3.3, 0, TAU); x.stroke(); }, s, [-8, 0, 5.4], [0, 0.066, 0]);
  decal(9, 9, (x) => { x.fillStyle = '#fff'; x.fillRect(-0.7, -3.6, 1.4, 7.2); }, s, [8, 0, 7.5], [0, -0.31, 0]);
  for (const x of [-10, 0, 10]) box(1.6, 7, 9, M.brass, s, [x, 0, -29]);
  const j = at(f, 36, 0);
  lathe([[17.5, 0], [17.5, 4.5], [15.5, 7], [8.4, 7], [8.4, -8]], M.black, j, 48);
  lathe([[8.4, -8], [0, -8]], M.hole, j, 24);
  lathe([[2, -8], [2, 4], [0, 5]], M.steel, j, 16);
  lathe([[13, 0], [13, -24], [0, -24]], M.black, j, 40);
  extrude(poly(Array.from({ length: 6 }, (_, i) => [17 * Math.cos(i * TAU / 6), 17 * Math.sin(i * TAU / 6)]), [circle(12.8)]), 5, 0.6, M.steel, j, [0, 0, -16]);
  box(2, 7, 10, M.brass, j, [-6, 0, -28]); box(2, 7, 10, M.brass, j, [7, 0, -28]);
  // short red link between the two, soldered on the back
  const link = new THREE.CatmullRomCurve3([v3(30, 0, -32), v3(26, -6, -46), v3(4, -10, -52), v3(-14, -6, -46), v3(-18, 0, -32)]);
  mesh(new THREE.TubeGeometry(link, 28, 2, 8), M.redLink, f);
  return bake(g);
}

function buildPanel() {                                      // MP3 / Bluetooth control panel with its board standing behind it
  const g = new THREE.Group(), f = onFace(g, 0, 0, POCKET.floor - RC);
  const slotIR = roundRect(11, 14, 3, THREE.Path, -69, 10), slotTF = roundRect(39, 3.2, 1, THREE.Path, -29, 3), slotUSB = roundRect(36, 15, 1, THREE.Path, 33, 14);
  const plate = roundRect(234, 69, 5); plate.holes = [slotIR, slotTF, slotUSB];
  extrude(plate, 5, 1, M.silver, f, [0, 0, 0]);
  box(11, 14, 2, M.black, f, [-69, 10, 2.6]); box(39, 4, 1, M.hole, f, [-29, 3, 0.6]);
  box(36, 15, 12, M.steel, f, [33, 14, -5.4]); box(32, 11, 0.6, M.hole, f, [33, 14, 0.9]); box(28, 4, 3, M.white, f, [33, 16.5, 2.4]);
  for (const x of [28, 38]) box(2.4, 1, 3.2, M.hole, f, [x, 12.4, 2.4]);
  const buttons = [-40, -12, 15, 43];
  for (const x of buttons) {
    const b = mesh(new THREE.SphereGeometry(1, 24, 12), M.silver, f, [x, -11, 5]); b.scale.set(9, 5.8, 3.4);
    lathe([[1.14, 0.01], [1, 0.01]], M.under, scaled(f, x, -11, 5.1, 9, 5.8), 32);
  }
  for (const x of [-105, 105]) screw(f, [x, 0, 5], { r: 7.4, cross: true, mat: M.steel });
  decal(200, 60, (x) => {
    x.strokeStyle = '#8f9194'; x.lineWidth = 0.9; x.beginPath(); x.roundRect(-60, 2, 119, 24, 7); x.stroke();
    x.fillStyle = '#96989b'; x.beginPath(); x.arc(-29, -4.6, 9, Math.PI, TAU); x.fill();
    x.fillStyle = '#f4f4f4'; x.font = 'bold 6.5px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('TF', -29, -15); x.fillText('USB', 33, -23.4);
    x.fillStyle = '#26272a'; x.font = 'bold 5.4px Arial, sans-serif'; x.fillText('/V−', -33.5, 23.6); x.fillText('/V+', 21.5, 23.6); x.fillText('MODE', 43, 23.6);
    const tri = (a, d) => { x.beginPath(); x.moveTo(a, 19.6); x.lineTo(a, 23.6); x.lineTo(a + 3.4 * d, 21.6); x.fill(); };
    x.fillRect(-47.6, 19.6, 0.9, 4); tri(-43.4, -1); tri(-40, -1); tri(-15, 1); x.fillRect(-10.6, 19.6, 0.9, 4); x.fillRect(-8.8, 19.6, 0.9, 4); tri(8, 1); tri(11.4, 1); x.fillRect(15.2, 19.6, 0.9, 4);
    x.fillStyle = '#111'; x.beginPath(); x.arc(73, 6, 1.1, 0, TAU); x.fill();
  }, f, [0, 0, 5.15]);
  // two posts, then the board: component side up
  for (const s of [1, -1]) {
    lathe([[6.6, 0], [6.6, -34], [0, -34]], M.silver, at(f, 94 * s, 0), 24);
    screw(f, [94 * s, 0, -34], { r: 6, cross: true, mat: M.steel, seat: false, rot: [0, Math.PI, 0] });
  }
  const b = at(f, 0, -4);
  box(172, 2, 54, M.pcb, b, [0, 0, -29]);
  const up = [-Math.PI / 2, 0, 0];
  decal(48, 14, (x) => { x.fillStyle = '#17663a'; x.fillRect(-24, -7, 48, 14); const l = [[-22, 5]]; for (let i = 0; i < 6; i++) l.push([-22 + i * 7.5, -4], [-18.3 + i * 7.5, -4], [-18.3 + i * 7.5, 3], [-14.5 + i * 7.5, 3]); stroke(x, [l], 1.7, '#e3c94e'); }, b, [-60, 1.15, -48], up);
  for (const x of buttons) { box(16, 7, 8, M.steel, b, [x, 4, -7]); box(6, 4, 4, M.black, b, [x, 4, -1.6]); }
  const chip = (x, z, w, d) => { box(w, 3.4, d, M.black, b, [x, 2.7, z]); for (let i = 0; i < w / 3 - 1; i++) for (const s of [1, -1]) box(1.1, 1, 2.6, M.steel, b, [x - w / 2 + 2.4 + i * 3, 1.5, z + s * (d / 2 + 1)]); };
  chip(-58, -30, 27, 9); chip(-4, -36, 14, 8); chip(17, -36, 14, 8); chip(54, -30, 17, 15);
  box(12, 5, 5, M.steel, b, [30, 3.4, -23]); lathe([[5, 0], [5, 7], [0, 7]], M.steel, tilt(b, -78, 1, -28), 20);
  for (let i = 0; i < 26; i++) box(3.4, 1.4, 1.8, i % 3 ? M.black : M.brass, b, [-74 + (i * 37) % 150, 1.6, -18 - (i * 11) % 8]);
  for (const [x, m] of [[-2, M.white], [22, M.white], [46, M.red], [74, M.red]]) {
    box(20, 11, 12, m, b, [x, 6.4, -52]); box(15, 7, 1, M.hole, b, [x, 7, -58.1]);
    box(15, 6.6, 7, M.white, b, [x, 7, -61]);                // plug on the end of the wires
  }
  return bake(g);
}
function scaled(p, x, y, z, sx, sy) { const g = at(p, x, y, z); g.scale.set(sx, sy, 1); return g; }
function tilt(p, x, y, z) { const g = at(p, x, y, z); g.rotation.x = -Math.PI / 2; return g; }

// ---------- put it together ----------
root.add(buildBody());
const ends = [[0, 0, 0], BACK].map((rot) => {
  const h = holder(rot), frame = buildEnd(), screws = buildEndScrews(), speaker = buildSpeaker();
  speaker.rotation.set(...toX); h.add(frame, screws, speaker);
  return { frame, screws, speaker };
});
const front = holder([0, 0, 0]), back = holder(BACK), controls = buildControls(), cpanel = buildPanel();
front.add(controls); back.add(cpanel);
root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

// wires follow the parts they are soldered to
const NORMAL = v3(0, 0.5, C30), inward = v3(0, -0.5, -C30);
const onPlane = (x, v, r) => v3(...atR(x, v, r));
const plug = (x) => ({ obj: cpanel, p: onPlane(x, 3, POCKET.floor - 64), d: inward });
const tag = (s, x) => ({ obj: s, p: v3(x, -55, -16), d: v3(0, 0, -1) });
const pin = (x) => ({ obj: controls, p: onPlane(x, 39.75, RC - 34), d: inward });
const WIRES = [
  [tag(ends[0].speaker, 8), plug(-6), M.blue], [tag(ends[0].speaker, -8), plug(2), M.yellow],
  [tag(ends[1].speaker, 8), plug(26), M.blue], [tag(ends[1].speaker, -8), plug(18), M.yellow],
  [pin(43), plug(50), M.blue], [pin(-38), plug(42), M.yellow],
].map(([a, b, mat]) => { const m = mesh(new THREE.BufferGeometry(), mat, root); m.castShadow = true; m.frustumCulled = false; return { a, b, m }; });
const inRoot = (o, v, dir) => { for (let q = o; q !== root; q = q.parent) { q.updateMatrix(); dir ? v.transformDirection(q.matrix) : v.applyMatrix4(q.matrix); } return v; };
function runWires() {
  for (const { a, b, m } of WIRES) {
    const pa = inRoot(a.obj, a.p.clone()), da = inRoot(a.obj, a.d.clone(), true), pb = inRoot(b.obj, b.p.clone()), db = inRoot(b.obj, b.d.clone(), true);
    const side = a.obj === controls ? 14 : 58, a1 = pa.clone().addScaledVector(da, side), b1 = pb.clone().addScaledVector(db, 24);
    const mid = v3(pb.x, 0, 0).lerp(v3(a1.x, 0, 0), 0.25); mid.y = -14; mid.z = pb.z * 0.1;   // sags through the hollow middle
    const curve = new THREE.CatmullRomCurve3([pa, a1, mid, b1, pb]);
    m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(curve, 56, 2.1, 7);
  }
}
let shown = -1;
function setExplode(e) {
  if (Math.abs(e - shown) < 1e-4) return;
  shown = e;
  // order: screws back out, ends slide off, speakers follow, then the control panel and switch lift out
  const s0 = smooth(e, 0, 0.35), s1 = smooth(e, 0.18, 0.72), s2 = smooth(e, 0.4, 0.9), s3 = smooth(e, 0.45, 1);
  for (const { frame, screws, speaker } of ends) {
    frame.position.x = 200 * s1; screws.position.x = frame.position.x + 100 * s0; speaker.position.x = 205 + 116 * s2;
  }
  cpanel.position.copy(NORMAL).multiplyScalar(125 * s3); controls.position.copy(NORMAL).multiplyScalar(105 * s3);
  runWires();
}

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const key = new THREE.DirectionalLight(0xfffaf3, 1.9); key.position.set(-4, 8, 7);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.normalBias = 0.02; key.shadow.bias = -0.0004;
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 1, far: 24 });
const fill = new THREE.DirectionalLight(0xcfdcea, 0.7); fill.position.set(6, 2, 5);
const rim = new THREE.DirectionalLight(0xffffff, 1.1); rim.position.set(2, 5, -7);
scene.add(key, fill, rim);
root.position.y = -42 * 0.01; root.scale.setScalar(0.01);
scene.add(root);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.42 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -1.93; ground.receiveShadow = true; scene.add(ground);
const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 80);

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---------- turning ----------
const START_YAW = -0.62, START = { turn: 0, pitch: 0.36, zoom: 1 };
const goal = { ...START }, now = { ...START };
let lastInput = -1e9, paused = false, visible = true;
const touched = () => { lastInput = performance.now(); };
const zoomBy = (f) => { goal.zoom = clamp(goal.zoom * f, 0.45, 1.6); touched(); };
const tip = (d) => { goal.pitch = clamp(goal.pitch + d, -0.6, 1.35); };

const fingers = new Map(); let pinch = 0, wheelZoom = false;
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); pinch = 0; wheelZoom = true; touched(); });
canvas.addEventListener('pointermove', (e) => {
  const last = fingers.get(e.pointerId); if (!last) return;
  fingers.set(e.pointerId, e); touched();
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) zoomBy(pinch / d); pinch = d; return;
  }
  goal.turn += (e.clientX - last.clientX) * TAU / Math.max(520, stage.clientWidth * 0.85);   // about one stage width per full turn
  tip((e.clientY - last.clientY) * 0.006);
});
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { fingers.delete(e.pointerId); pinch = 0; touched(); });
stage.addEventListener('pointerleave', () => { wheelZoom = false; });
canvas.addEventListener('wheel', (e) => { if (!wheelZoom && !e.ctrlKey) return; e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.001)); }, { passive: false });   // the page scrolls until the model is clicked
canvas.addEventListener('keydown', (e) => {
  const act = { ArrowLeft: () => { goal.turn -= 0.2; }, ArrowRight: () => { goal.turn += 0.2; }, ArrowUp: () => tip(0.12), ArrowDown: () => tip(-0.12), '+': () => zoomBy(0.88), '=': () => zoomBy(0.88), '-': () => zoomBy(1.12) }[e.key];
  if (act) { e.preventDefault(); act(); touched(); }
});
const on = (name, f) => fig.querySelector(`[data-act="${name}"]`).addEventListener('click', f);
on('in', () => zoomBy(0.85)); on('out', () => zoomBy(1.18));
on('reset', () => { touched(); Object.assign(goal, START, { turn: Math.round(goal.turn / TAU) * TAU }); });
const spin = fig.querySelector('[data-act="spin"]');
spin.hidden = reduce;                                        // nothing moves on its own with reduced motion
on('spin', () => { paused = !paused; if (!paused) lastInput = -1e9; spin.setAttribute('aria-label', paused ? 'Resume rotation' : 'Pause rotation'); spin.innerHTML = paused ? '&#9654;' : '&#10074;&#10074;'; });
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; }).observe(stage);

function draw() {
  const e = explodeAt(now.turn);
  setExplode(e);
  root.rotation.y = START_YAW + now.turn;
  const s = smooth(e, 0, 1), tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(lerp(3.2, 3.85, s) / tan, lerp(3.7, 6.3, s) / (tan * camera.aspect)) * now.zoom + 1;   // step back as it opens up
  camera.position.set(0, Math.sin(now.pitch) * dist, Math.cos(now.pitch) * dist); camera.lookAt(0, -0.12, 0);
  renderer.render(scene, camera);
}
let prev = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min((t - prev) / 1000, 0.05); prev = t;
  if (!visible || document.hidden) return;
  if (!reduce && !paused && !fingers.size && t - lastInput > 3000) goal.turn += dt * 0.32;
  const k = 1 - Math.exp(-dt * 9);
  for (const n in now) now[n] += (goal[n] - now[n]) * k;
  draw();
}

resize(); draw();
fig.querySelector('.v3d-fallback').hidden = true; canvas.hidden = false; fig.querySelector('.v3d-ui').hidden = false;
fig.querySelector('figcaption').textContent = fig.dataset.caption;
if (location.search.includes('debug')) window.__spk = { THREE, root, renderer, scene, camera, goal, now, draw, ends, cpanel, controls, explodeAt, pause: () => { paused = true; } };
requestAnimationFrame(frame);
