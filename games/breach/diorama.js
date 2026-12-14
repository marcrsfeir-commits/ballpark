// BREACH dioramas: a whole little world around a target, so the gold vault is a depository on its lawn, with a corridor,
// a round vault door and racks of bars, instead of a slice standing in a studio. The physics still works on the slice at
// the shot's depth and this module only draws. Anything that carries on a part of the slice (a wall continued along the
// building, a door set into it, a floor laid on the slab) shares that part's damage uniforms, so holes, glowing edges
// and scorch cut through it exactly where they cut the slice. view3d builds the kit (see dress() there).
import * as THREE from 'three';

const Phys = self.BreachPhys;
const V3 = THREE.Vector3;

// ------------------------------------------------------------------ geometry helpers
// a box from corner to corner, UVs in metres so textures tile at their real size
export function bx(x0, y0, z0, x1, y1, z1, uvs = 1) {
  const g = new THREE.BoxGeometry(Math.max(x1 - x0, 1e-5), Math.max(y1 - y0, 1e-5), Math.max(z1 - z0, 1e-5));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return worldUV(g, uvs);
}
// UVs from world position, picked per face by its normal (x faces use z,y; y faces x,z; z faces x,y)
export function worldUV(g, s = 1) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i) * Math.sign(n.getX(i) || 1); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i) * -Math.sign(n.getY(i) || 1); }
    else { u = -p.getX(i) * Math.sign(n.getZ(i) || 1) * -1; v = p.getY(i); }
    uv[i * 2] = u / s; uv[i * 2 + 1] = v / s;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// a cylinder between two points
export function cyl(a, b, r0, r1 = r0, seg = 16, open = false) {
  const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, open);
  g.translate(0, L / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  g.applyQuaternion(q); g.translate(A.x, A.y, A.z);
  return g;
}
export function moved(g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
  if (s !== 1) g.scale(s, s, s);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}
// merge geometries into one (each gets position, normal, uv; indexed or not)
export function mergeGeos(list) {
  list = list.filter(Boolean);
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0, oi = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, c = p.count;
    pos.set(p.array.subarray ? p.array.subarray(0, c * 3) : p.array, ov * 3);
    if (n) nor.set(n.array.subarray(0, c * 3), ov * 3);
    if (t) uv.set(t.array.subarray(0, c * 2), ov * 2);
    if (g.index) { const a = g.index.array; for (let i = 0; i < g.index.count; i++) idx[oi + i] = a[i] + ov; oi += g.index.count; }
    else { for (let i = 0; i < c; i++) idx[oi + i] = ov + i; oi += c; }
    ov += c;
    g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  m.computeBoundingSphere(); m.computeBoundingBox();
  return m;
}
// a bin of geometries per material key, merged into one mesh each at the end (keeps the draw calls down)
export function batcher() {
  const bins = new Map();
  return {
    add(key, g) { if (!g) return; let b = bins.get(key); if (!b) bins.set(key, b = []); b.push(g); },
    flush(fn) { for (const [k, list] of bins) if (list.length) fn(k, mergeGeos(list)); bins.clear(); },
  };
}
// a 400 oz bar: a trapezoid (narrower on top), flat-shaded; the top face samples the stamp half of the texture (u < 0.5)
export function barGeo(L, W, H, t) {
  const b = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]], tp = [[-L / 2 + t, -W / 2 + t], [L / 2 - t, -W / 2 + t], [L / 2 - t, W / 2 - t], [-L / 2 + t, W / 2 - t]];
  const P = [], N = [], U = [], I = [];
  const quad = (a, b2, c, d, uvq) => {
    const o = P.length / 3, e1 = new V3().subVectors(b2, a), e2 = new V3().subVectors(d, a), n = new V3().crossVectors(e1, e2).normalize();
    for (const q of [a, b2, c, d]) { P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); }
    U.push(...uvq); I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const B = b.map(q => new V3(q[0], 0, q[1])), Tp = tp.map(q => new V3(q[0], H, q[1]));
  quad(Tp[3], Tp[2], Tp[1], Tp[0], [0.02, 0.02, 0.48, 0.02, 0.48, 0.98, 0.02, 0.98]);
  quad(B[0], B[1], B[2], B[3], [0.55, 0, 0.95, 0, 0.95, 1, 0.55, 1]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(B[j], B[i], Tp[i], Tp[j], [0.55, 0, 0.95, 0, 0.95, 0.3, 0.55, 0.3]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

// ------------------------------------------------------------------ textures (drawn once, kept for every visit)
const TEX = {};
function cv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function tex(key, w, h, draw, o = {}) {
  if (TEX[key]) return TEX[key];
  const t = new THREE.CanvasTexture(cv(w, h, draw));
  t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.userData.keep = true;
  return (TEX[key] = t);
}
// desktop gets double-resolution stone, which the bullet cam looks at from centimetres away
const HI = typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches;
function speckle(g, w, h, R, n, cols, rMin, rMax) {
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(R() * cols.length) | 0]; const r = rMin + R() * (rMax - rMin); g.beginPath(); g.ellipse(R() * w, R() * h, r, r * (0.5 + R() * 0.6), R() * 3, 0, 6.3); g.fill(); }
}
function noiseFill(g, w, h, R, base, amp, cell) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) { const a = (R() - 0.5) * amp; g.fillStyle = a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`; g.fillRect(x, y, cell, cell); }
}
// polished granite in big ashlar blocks: tile = 2.4 m x 1.2 m (two blocks across, two courses)
export const T = {
  granite: () => tex('granite', HI ? 1024 : 512, HI ? 512 : 256, (g, w, h) => {
    const R = Phys.rng('granite'), q = w / 512;
    g.fillStyle = '#b3a69d'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, R, 5200 * q * q, ['#8d8079', '#cfc4bb', '#6f6560', '#d9cfc6', '#a1867a', '#3e3936'], 0.6, 2.2);
    for (let i = 0; i < 4; i++) { const x = (i % 2) * w / 2 + (i > 1 ? w / 4 : 0), y = (i > 1 ? h / 2 : 0); g.fillStyle = `rgba(${R() < 0.5 ? '255,250,245' : '40,30,25'},${0.03 + R() * 0.04})`; g.fillRect(x, y, w / 2, h / 2); g.fillRect(x - w, y, w / 2, h / 2); }
    g.strokeStyle = 'rgba(40,32,28,.55)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 1); g.lineTo(w, 1); g.moveTo(0, h / 2); g.lineTo(w, h / 2);
    g.moveTo(1, 0); g.lineTo(1, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h / 2); g.moveTo(w / 4, h / 2); g.lineTo(w / 4, h); g.moveTo(w * 0.75, h / 2); g.lineTo(w * 0.75, h); g.stroke();
  }),
  // board-formed concrete: 1.2 m tile, horizontal form boards and tie holes
  concrete: () => tex('concreteB', 256, 256, (g, w, h) => {
    const R = Phys.rng('concB');
    noiseFill(g, w, h, R, '#a9a59d', 0.08, 4);
    speckle(g, w, h, R, 900, ['rgba(80,76,70,.35)', 'rgba(255,255,255,.25)'], 0.4, 1.3);
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + R() * 0.05})`; g.fillRect(0, i * h / 6, w, h / 6); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, i * h / 6, w, 1.2); }
    g.fillStyle = 'rgba(30,30,30,.55)'; for (const [x, y] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { g.beginPath(); g.arc(x * w, y * h, 2.2, 0, 6.3); g.fill(); }
  }),
  // light painted wall (corridor): eggshell paint over block, 1.2 m tile
  paint: () => tex('paint', 256, 256, (g, w, h) => {
    const R = Phys.rng('paint');
    noiseFill(g, w, h, R, '#d9d5cb', 0.035, 8);
    g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 1.5;
    for (let r = 0; r < 6; r++) { g.beginPath(); g.moveTo(0, r * h / 6); g.lineTo(w, r * h / 6); g.stroke(); for (let c = 0; c < 3; c++) { const x = (c + (r % 2) * 0.5) * w / 3; g.beginPath(); g.moveTo(x, r * h / 6); g.lineTo(x, (r + 1) * h / 6); g.stroke(); } }
  }),
  // polished terrazzo floor: 0.8 m tile with brass divider strips
  terrazzo: () => tex('terrazzo', 512, 512, (g, w, h) => {
    const R = Phys.rng('terrazzo');
    g.fillStyle = '#cfc8bc'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, R, 4200, ['#9a8f82', '#e9e3d9', '#6c6259', '#b5a58f', '#7e8588', '#f3efe8'], 0.8, 3.2);
    g.strokeStyle = '#b08a46'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
  }),
  // sealed epoxy floor (vault): soft mottling, 2 m tile
  epoxy: () => tex('epoxy', 256, 256, (g, w, h) => {
    const R = Phys.rng('epoxy');
    noiseFill(g, w, h, R, '#8b9196', 0.05, 16); noiseFill2(g, w, h, R);
  }),
  grass: () => tex('grass', 512, 512, (g, w, h) => {
    const R = Phys.rng('grass');
    noiseFill(g, w, h, R, '#4c7a32', 0.12, 16);
    for (let i = 0; i < 16000; i++) {
      const x = R() * w, y = R() * h, l = 3 + R() * 7, a = (R() - 0.5) * 0.9;
      g.strokeStyle = ['#3d6a28', '#5d8f3c', '#6fa04a', '#355d22', '#7aa956'][(R() * 5) | 0]; g.lineWidth = 1 + R();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke();
    }
  }),
  paving: () => tex('paving', 256, 256, (g, w, h) => {
    const R = Phys.rng('paving');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const c = 168 + (R() * 22 | 0); g.fillStyle = `rgb(${c},${c - 3},${c - 8})`; g.fillRect(i * 64, j * 64, 64, 64); }
    speckle(g, w, h, R, 1500, ['rgba(0,0,0,.18)', 'rgba(255,255,255,.2)'], 0.4, 1.2);
    g.strokeStyle = 'rgba(60,55,50,.6)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  }),
  // the side of the plinth: topsoil, clay, gravel, rock, in bands (tile 2 m wide x 0.6 m tall, v = 0 at the bottom)
  strata: () => tex('strata', 512, 256, (g, w, h) => {
    const R = Phys.rng('strata');
    const bands = [[0, 0.12, '#3c2c20'], [0.12, 0.42, '#7a5a3c'], [0.42, 0.7, '#8d6d48'], [0.7, 0.88, '#9a8a74'], [0.88, 1, '#5b5650']];
    for (const [a, b, c] of bands) { g.fillStyle = c; g.fillRect(0, a * h, w, (b - a) * h + 1); }
    speckle(g, w, h, R, 2600, ['rgba(0,0,0,.25)', 'rgba(255,255,255,.18)', 'rgba(60,40,20,.4)'], 0.6, 2.4);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${150 + R() * 60 | 0},${140 + R() * 50 | 0},${120 + R() * 40 | 0},.9)`; const y = h * (0.72 + R() * 0.25); g.beginPath(); g.ellipse(R() * w, y, 2 + R() * 6, 1.5 + R() * 4, R() * 3, 0, 6.3); g.fill(); }
    for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(30,20,10,.5)'; g.lineWidth = 0.8; const x = R() * w; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + (R() - 0.5) * 20, h * 0.08, x + (R() - 0.5) * 12, h * (0.1 + R() * 0.12)); g.stroke(); }
    g.fillStyle = '#4c7a32'; g.fillRect(0, 0, w, h * 0.025);
  }),
  // turned and polished steel (the vault door face): fine concentric rings, centre in the middle of the texture
  turned: () => tex('turned', 512, 512, (g, w, h) => {
    const R = Phys.rng('turned');
    g.fillStyle = '#c3c7cc'; g.fillRect(0, 0, w, h);
    for (let r = 2; r < w * 0.72; r += 1.4) { g.strokeStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + R() * 0.07})`; g.lineWidth = 1; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 6.3); g.stroke(); }
  }),
  brushed: () => tex('brushed', 256, 256, (g, w, h) => {
    const R = Phys.rng('brushed');
    g.fillStyle = '#b9bec4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const y = R() * h, x = R() * w, l = 30 + R() * 120; g.strokeStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + R() * 0.06})`; g.lineWidth = 0.6 + R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke(); if (x + l > w) { g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + l - w, y); g.stroke(); } }
  }),
  // gold: the left half is the top of a bar (stamp: refiner's mark, fineness, serial), the right half plain cast metal
  gold: () => tex('goldbar', 512, 256, (g, w, h) => {
    const R = Phys.rng('gold');
    g.fillStyle = '#f0c35a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,240,200' : '120,80,10'},${0.05 + R() * 0.08})`; g.beginPath(); g.ellipse(R() * w, R() * h, 1 + R() * 5, 0.6 + R() * 2, R() * 3, 0, 6.3); g.fill(); }
    g.save(); g.translate(w * 0.25, h / 2); g.rotate(-Math.PI / 2);
    g.fillStyle = 'rgba(110,70,10,.55)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 30px monospace'; g.fillText('999.9', 0, -54);
    g.font = 'bold 22px monospace'; g.fillText('FINE GOLD', 0, -16);
    g.beginPath(); g.ellipse(0, 26, 24, 14, 0, 0, 6.3); g.lineWidth = 3; g.strokeStyle = 'rgba(110,70,10,.55)'; g.stroke();
    g.font = 'bold 15px monospace'; g.fillText('RD', 0, 27);
    g.font = '18px monospace'; g.fillText('No 48' + (100 + (R() * 899 | 0)), 0, 66);
    g.restore();
  }),
  hazard: () => tex('hazard', 128, 128, (g, w, h) => {
    g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1b1b';
    for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 32 + h, h); g.lineTo(i * 64 + h, h); g.fill(); }
  }),
  bronze: () => tex('bronze', 256, 512, (g, w, h) => {
    const R = Phys.rng('bronze');
    noiseFill(g, w, h, R, '#8a6436', 0.06, 6);
    g.strokeStyle = 'rgba(40,25,10,.7)'; g.lineWidth = 4;
    for (const [x, y, ww, hh] of [[16, 20, w / 2 - 24, h * 0.42], [w / 2 + 8, 20, w / 2 - 24, h * 0.42], [16, h * 0.5, w / 2 - 24, h * 0.46], [w / 2 + 8, h * 0.5, w / 2 - 24, h * 0.46]]) g.strokeRect(x, y, ww, hh);
    g.fillStyle = 'rgba(40,25,10,.8)'; g.fillRect(w / 2 - 2, 0, 4, h);
    g.fillStyle = '#d6b072'; g.fillRect(w / 2 - 22, h * 0.47, 12, 46); g.fillRect(w / 2 + 10, h * 0.47, 12, 46);
  }),
  // the inscription over the door, cut into granite
  frieze: () => tex('frieze', 1024, 128, (g, w, h) => {
    const R = Phys.rng('frieze');
    g.fillStyle = '#b3a69d'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, R, 3000, ['#8d8079', '#cfc4bb', '#6f6560', '#d9cfc6'], 0.6, 2);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 64px Georgia, serif';
    g.fillStyle = 'rgba(255,250,240,.35)'; g.fillText('RESERVE  DEPOSITORY', w / 2 + 2, h / 2 + 3);
    g.fillStyle = '#3b3430'; g.fillText('RESERVE  DEPOSITORY', w / 2, h / 2);
  }),
  sign: (key, text, bg, fg, w = 256, h = 96, font = 'bold 44px sans-serif') => tex('sign-' + key, w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
    const lines = text.split('\n'); lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * parseInt(font.match(/(\d+)px/)[1]) * 1.1));
  }),
  hedge: () => tex('hedge', 256, 256, (g, w, h) => {
    const R = Phys.rng('hedge');
    g.fillStyle = '#2b4f24'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = ['#3c6a2e', '#22401c', '#4f803a', '#2f5a28', '#1a3216'][(R() * 5) | 0]; g.beginPath(); g.ellipse(R() * w, R() * h, 2 + R() * 4, 1.2 + R() * 2.4, R() * 3, 0, 6.3); g.fill(); }
  }),
  // a slit window: dark glass, a reflection streak, bronze mullions
  window: () => tex('window', 128, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2b3a49'); gr.addColorStop(0.45, '#4f6577'); gr.addColorStop(0.55, '#1b2632'); gr.addColorStop(1, '#121a22');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6b4d2a'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h);
    for (let i = 1; i < 4; i++) g.fillRect(0, i * h / 4 - 3, w, 6);
  }),
  bark: () => tex('bark', 64, 256, (g, w, h) => { const R = Phys.rng('bark'); noiseFill(g, w, h, R, '#5a4330', 0.18, 4); for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(20,12,6,.5)'; g.beginPath(); const x = R() * w; g.moveTo(x, 0); g.lineTo(x + (R() - 0.5) * 8, h); g.stroke(); } }),
  vent: () => tex('vent', 128, 128, (g, w, h) => { g.fillStyle = '#7d848a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2e32'; for (let i = 0; i < 12; i++) g.fillRect(8, 8 + i * 10, w - 16, 5); }),
};
function noiseFill2(g, w, h, R) {
  for (let i = 0; i < 40; i++) { const x = R() * w, y = R() * h, r = 20 + R() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},.05)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
}
// a material look: what a kit material (or a twin of a part's material) should look like
export function look(name, o = {}) {
  const L = {
    granite: { map: T.granite(), rep: [1 / 2.4, 1 / 1.2], color: '#ffffff', rough: 0.34, metal: 0 },
    concrete: { map: T.concrete(), rep: [1 / 1.2, 1 / 1.2], color: '#ffffff', rough: 0.92, metal: 0 },
    paint: { map: T.paint(), rep: [1 / 1.2, 1 / 1.2], color: '#ffffff', rough: 0.8, metal: 0 },
    terrazzo: { map: T.terrazzo(), rep: [1 / 0.8, 1 / 0.8], color: '#ffffff', rough: 0.16, metal: 0 },
    epoxy: { map: T.epoxy(), rep: [0.5, 0.5], color: '#ffffff', rough: 0.3, metal: 0 },
    grass: { map: T.grass(), rep: [1 / 1.6, 1 / 1.6], color: '#ffffff', rough: 0.95, metal: 0 },
    paving: { map: T.paving(), rep: [1 / 1.2, 1 / 1.2], color: '#ffffff', rough: 0.85, metal: 0 },
    strata: { map: T.strata(), rep: [0.5, 1 / 0.6], color: '#ffffff', rough: 1, metal: 0 },
    steel: { map: T.brushed(), rep: [1, 1], color: '#e4e8ec', rough: 0.38, metal: 0.6 },
    turned: { map: T.turned(), rep: [1, 1], color: '#ffffff', rough: 0.24, metal: 0.95 },
    rack: { color: '#56616b', rough: 0.55, metal: 0.35 },
    rackOrange: { color: '#d86a1e', rough: 0.5, metal: 0.25 },
    gold: { map: T.gold(), rep: [1, 1], color: '#ffffff', rough: 0.27, metal: 1 },
    bronze: { map: T.bronze(), rep: [1, 1], color: '#ffffff', rough: 0.36, metal: 0.85 },
    hazard: { map: T.hazard(), rep: [4, 4], color: '#ffffff', rough: 0.6, metal: 0 },
    dark: { color: '#24272b', rough: 0.6, metal: 0.4 },
    black: { color: '#131416', rough: 0.45, metal: 0.3 },
    rubber: { color: '#1b1c1e', rough: 0.9, metal: 0 },
    hedge: { map: T.hedge(), rep: [1 / 0.8, 1 / 0.8], color: '#ffffff', rough: 0.95, metal: 0 },
    leaf: { color: '#3f6b33', rough: 0.9, metal: 0, flat: true },
    leaf2: { color: '#4f7f3a', rough: 0.9, metal: 0, flat: true },
    bark: { map: T.bark(), rep: [3, 1], color: '#ffffff', rough: 0.95, metal: 0 },
    window: { map: T.window(), rep: [1, 1], color: '#ffffff', rough: 0.08, metal: 0.5 },
    lamp: { color: '#fff7e6', rough: 0.4, metal: 0, emissive: '#fff1d6', ei: 3.2 },
    lampWarm: { color: '#ffe2b0', rough: 0.4, metal: 0, emissive: '#ffcf86', ei: 2.6 },
    red: { color: '#b3221c', rough: 0.4, metal: 0.2 },
    yellow: { color: '#e7b51f', rough: 0.55, metal: 0.1 },
    white: { color: '#e9e7e2', rough: 0.6, metal: 0 },
    cardboard: { color: '#9a7a52', rough: 0.9, metal: 0 },
    crate: { color: '#8f6a3e', rough: 0.85, metal: 0 },
    vent: { map: T.vent(), rep: [1, 1], color: '#ffffff', rough: 0.6, metal: 0.5 },
    flag: { color: '#1f3a6b', rough: 0.85, metal: 0 },
  }[name];
  return Object.assign({ name }, L, o);
}
// apply a look to a MeshStandardMaterial (map repeat is per material, so the map is cloned when it has to differ)
export function applyLook(m, L) {
  if (!L) return m;
  if (L.name) m.userData.look = L.name;
  if (L.color) m.color.set(L.color);
  if (L.rough != null) m.roughness = L.rough;
  if (L.metal != null) m.metalness = L.metal;
  m.roughnessMap = null;
  if (L.map) { const t = L.map.clone(); t.userData.own = true; t.repeat.set(L.rep ? L.rep[0] : 1, L.rep ? L.rep[1] : 1); t.needsUpdate = true; m.map = t; }
  else m.map = null;
  if (L.emissive) { m.emissive = new THREE.Color(L.emissive); m.emissiveIntensity = L.ei || 1; }
  if (L.flat) m.flatShading = true;
  if (L.transparent) { m.transparent = true; m.opacity = L.opacity == null ? 1 : L.opacity; m.depthWrite = false; }
  m.needsUpdate = true;
  return m;
}

// ------------------------------------------------------------------ the dioramas
export const DIORAMAS = {};
export function hasDiorama(id) { return !!DIORAMAS[id]; }
// the other scenes live in dio/<category>.js, each exporting SCENES = { mapId: k => {...} }. They load in parallel
// and a broken file only loses its own category (a warning, the plain slice instead)
export const DIO_FILES = ['everyday', 'walls', 'cars', 'armour', 'military', 'vaults', 'fort', 'nature', 'air', 'weird'];
export const dioReady = Promise.allSettled(DIO_FILES.map(f => import('./dio/' + f + '.js').then(m => { Object.assign(DIORAMAS, m.SCENES || {}); })))
  .then(rs => rs.forEach((r, i) => { if (r.status === 'rejected') console.warn('BREACH scenes failed to load: dio/' + DIO_FILES[i] + '.js', r.reason); }));

// a few low trees (trunk + two flat-shaded crowns), instanced by the caller through the batcher; y0 = ground height
export function tree(B, x, z, h, R, y0 = 0) {
  B.add('bark', cyl([x, y0, z], [x, y0 + h * 0.45, z], h * 0.045, h * 0.03, 7));
  const c1 = new THREE.IcosahedronGeometry(h * 0.3, 1); c1.translate(x, y0 + h * 0.62, z); jiggle(c1, R, h * 0.05);
  const c2 = new THREE.IcosahedronGeometry(h * 0.22, 1); c2.translate(x + h * 0.1, y0 + h * 0.84, z - h * 0.05); jiggle(c2, R, h * 0.04);
  B.add(R() < 0.5 ? 'leaf' : 'leaf2', c1); B.add('leaf2', c2);
}
export function jiggle(g, R, a) {
  const p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4);
    if (!seen.has(k)) seen.set(k, [(R() - 0.5) * a, (R() - 0.5) * a, (R() - 0.5) * a]);
    const d = seen.get(k); p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  g.computeVertexNormals();
}

// =========================================================================================== Gold reserve vault
// Plan (x along the shot, z toward the camera; the slice is z = -2.35..2.35 and the building stops at its front face,
// like an architect's model cut open):
//   west facade x 0..0.9 (granite + concrete), corridor x 0.9..2.4, vault casing x 2.4..3.015 (steel / concrete / steel /
//   concrete / steel), vault x 3.015..6.4 with three rows of racks, back casing x 6.4..7.015, east wall x 7.015..7.915.
//   The vault runs back to z = -5.6 (end casing to -6.26), a back corridor z -7.4..-6.26, north wall z -8.3..-7.4.
//   The round door is in the casing at z = -3.9, the entrance in the facade at z = -5.
DIORAMAS['gold-vault'] = (k) => {
  const R = Phys.rng('dio-vault'), full = !k.coarse;
  const ZF = k.depth / 2, ZB = -8.3, XE = 7.915;
  const P = n => k.part(n);
  const granite = P('Granite facing (300 mm)')[0], conc = P('Concrete wall (600 mm)')[0], roof = P('Roof slab')[0];
  const found = P('Foundation')[0], ground = P('Ground')[0], vroof = P('Vault roof')[0];
  const plates = P('Steel plate (25 mm)'), cores = P('Concrete').filter(M => M.p.mid === 'rconcrete');
  const racks = P('Gold racks'), bars = P('Gold bars');
  const casing = [plates[0], cores[0], plates[1], cores[1], plates[2]]; // x order
  const cx = casing.map(M => [M.p.bbox[0], M.p.bbox[2]]);
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const steelL = look('steel', { color: '#c9ced3' });
  k.styleOf(granite, look('granite')); k.styleOf(conc, look('concrete')); k.styleOf(roof, look('concrete')); k.styleOf(vroof, look('concrete'));
  casing.forEach(M => k.styleOf(M, M.p.m.kind === 'metal' ? steelL : look('concrete')));

  // ---- the plinth: grass on top, strata on the sides; it carries the ground's damage (craters show in the lawn)
  const PX0 = -9, PX1 = 12.5, PZ0 = -13, PZ1 = 6.5, PY0 = k.floorY;
  k.hide(ground); k.hide(found);
  k.ext(ground, bx(PX0, PY0, PZ0, PX1, 0, PZ1), [look('strata'), look('strata'), look('grass'), look('strata'), look('strata'), look('strata')], { cap: box(PX0, PY0, PX1, 0), capLook: look('strata') });
  if (k.plinth) k.plinth({ x0: PX0, x1: PX1, z0: PZ0, z1: PZ1, y0: PY0, y1: 0, top: look('grass'), side: look('strata') });
  // the foundation slab under the building, only seen in the cut
  k.cap(box(6.4, -0.4, XE, 0), look('concrete'), ZB, ZF, 2);

  // ---- the shell: walls carried on round the building, all sharing the slice's damage
  k.ext(granite, bx(0, 0, ZB, 0.3, 4.6, -ZF), look('granite'));
  k.ext(conc, bx(0.3, 0, ZB + 0.3, 0.9, 4.6, -ZF), look('concrete'));
  // north wall (granite outside, concrete inside) and east wall
  k.ext(granite, bx(0.3, 0, ZB, XE, 4.6, ZB + 0.3), look('granite'));
  k.ext(conc, bx(0.9, 0, ZB + 0.3, 7.015, 4.6, ZB + 0.9), look('concrete'));
  k.ext(conc, bx(7.015, 0, ZB + 0.3, 7.615, 4.6, ZF), look('concrete'), { cap: box(7.015, 0, 7.615, 4.6) });
  k.ext(granite, bx(7.615, 0, ZB + 0.3, XE, 4.6, ZF), look('granite'), { cap: box(7.615, 0, XE, 4.6) });
  // roof slab over the whole building (the slice ends at x 6.4)
  k.ext(roof, bx(0, 4.6, ZB, XE, 5.0, -ZF), look('concrete'));
  k.ext(roof, bx(6.4, 4.6, -ZF, XE, 5.0, ZF), look('concrete'), { cap: box(6.4, 4.6, XE, 5.0) });
  // the vault casing: carried back to the end casing, then the end casing (layers now run across z) and the back casing
  casing.forEach((M, i) => k.ext(M, bx(cx[i][0], 0, -5.6, cx[i][1], 4.0, -ZF), M.p.m.kind === 'metal' ? look('steel', { color: '#c9ced3' }) : look('concrete')));
  const lay = [0.025, 0.27, 0.025, 0.27, 0.025];
  let zz = -5.6;
  casing.forEach((M, i) => { k.ext(M, bx(2.4, 0, zz - lay[i], 7.015, 4.0, zz), M.p.m.kind === 'metal' ? look('steel', { color: '#c9ced3' }) : look('concrete')); zz -= lay[i]; });
  let xx = 6.4;
  casing.slice().reverse().forEach((M, i) => { const w = lay[4 - i]; k.ext(M, bx(xx, 0, -5.6, xx + w, 4.0, ZF), M.p.m.kind === 'metal' ? look('steel', { color: '#c9ced3' }) : look('concrete'), { cap: box(xx, 0, xx + w, 4.0) }); xx += w; });
  k.ext(vroof, bx(2.4, 4.0, -6.26, 7.015, 4.6, -ZF), look('concrete'));
  k.ext(vroof, bx(6.4, 4.0, -ZF, 7.015, 4.6, ZF), look('concrete'), { cap: box(6.4, 4.0, 7.015, 4.6) });

  // ---- floors: terrazzo in the corridors, sealed epoxy in the vault with painted aisle lines
  k.on(found, bx(0.9, 0, -7.4, 2.4, 0.004, ZF), look('terrazzo'), { ext: true });
  k.on(found, bx(2.4, 0, -7.4, 7.015, 0.004, -6.26), look('terrazzo'), { ext: true });
  k.on(found, bx(3.015, 0, -5.6, 6.4, 0.004, ZF), look('epoxy'), { ext: true });
  const B = k.batcher();
  for (const x of [3.3, 4.33, 5.27, 6.25]) B.add('yellow', bx(x - 0.03, 0.004, -5.4, x + 0.03, 0.006, ZF));
  B.add('hazard', bx(1.35, 0.004, -5.25, 2.4, 0.007, -2.55));

  // ---- corridor walls painted (a skin on the concrete, so holes go through it), a dark skirting band
  k.on(conc, bx(0.9, 0, ZB + 0.9, 0.902, 4.6, ZF), look('paint'), { ext: true, part: true });
  k.on(plates[0], bx(2.398, 0, -5.6, 2.4, 4.0, ZF), look('paint', { color: '#e6e2d8' }), { ext: true, part: true });
  B.add('dark', bx(0.902, 0, ZB + 0.9, 0.912, 0.14, ZF)); B.add('dark', bx(2.388, 0, -5.6, 2.398, 0.14, ZF));
  // conduit and a cable tray along the corridor
  B.add('steel', cyl([0.95, 4.02, ZB + 0.9], [0.95, 4.02, ZF], 0.025, 0.025, 10));
  B.add('steel', cyl([0.95, 4.12, ZB + 0.9], [0.95, 4.12, ZF], 0.018, 0.018, 10));
  B.add('dark', bx(0.92, 4.22, ZB + 0.9, 1.22, 4.25, ZF)); B.add('dark', bx(0.92, 4.25, ZB + 0.9, 0.94, 4.3, ZF)); B.add('dark', bx(1.2, 4.25, ZB + 0.9, 1.22, 4.3, ZF));
  for (let z = ZB + 1.4; z < ZF; z += 1.2) B.add('dark', bx(0.91, 4.18, z, 1.25, 4.22, z + 0.04));

  // ---- lights: linear fittings in the corridor and over the vault aisles, plus a few real lights
  const fit = (x, y, z, len, w, tag) => { B.add('dark', bx(x - w / 2 - 0.02, y, z - len / 2, x + w / 2 + 0.02, y + 0.07, z + len / 2)); B.add(tag || 'lamp', bx(x - w / 2, y - 0.012, z - len / 2 + 0.03, x + w / 2, y, z + len / 2 - 0.03)); };
  for (let z = -6.8; z < ZF - 0.3; z += 1.6) fit(1.65, 4.48, z, 1.2, 0.16);
  for (let x = 3.6; x < 6.8; x += 1.6) fit(x, 4.48, -6.83, 1.0, 0.16);
  for (const x of [3.3, 4.33, 5.27, 6.25]) for (let z = -4.8; z < ZF - 0.3; z += 1.7) fit(x, 3.9, z, 1.2, 0.1);
  k.light('#fff0d8', 7, 8, 1.75, 3.9, -1.0);
  k.light('#fff0d8', 7, 8, 1.75, 3.9, -5.2);
  if (full) k.light('#ffe9c4', 10, 7, 4.8, 3.4, 0.8);
  k.light('#ffe9c4', 10, 7, 4.8, 3.4, -3.2);

  // ---- the round vault door (in the casing at z -3.9): frame ring, turned door with locking bolts, wheel, hinge, time lock
  const DZ = -3.9, DY = 1.45, DR = 1.05;
  const ring = new THREE.TorusGeometry(DR + 0.12, 0.09, 12, 64); ring.rotateY(Math.PI / 2); ring.translate(2.36, DY, DZ);
  k.on(plates[0], worldUV(ring, 0.5), look('steel', { color: '#aeb4ba' }), { ext: true });
  const disc = new THREE.CylinderGeometry(DR, DR, 0.22, 64); disc.rotateZ(Math.PI / 2);
  // turned face: UVs from the disc's own face so the rings are concentric
  { const p = disc.attributes.position, uv = disc.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getZ(i) / (DR * 2.8), 0.5 + p.getY(i) / (DR * 2.8)); }
  disc.translate(2.27, DY, DZ);
  k.on(plates[0], disc, look('turned', { metal: 0.42, rough: 0.32, color: '#f4f6f8' }), { ext: true });
  const boltG = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; boltG.push(cyl([2.17, DY + Math.sin(a) * (DR - 0.1), DZ + Math.cos(a) * (DR - 0.1)], [2.14, DY + Math.sin(a) * (DR - 0.1), DZ + Math.cos(a) * (DR - 0.1)], 0.045, 0.045, 14)); }
  for (const g of boltG) B.add('steel', g);
  const hub = cyl([2.16, DY, DZ], [2.0, DY, DZ], 0.13, 0.11, 24); B.add('steel', hub);
  const wheel = new THREE.TorusGeometry(0.42, 0.028, 10, 48); wheel.rotateY(Math.PI / 2); wheel.translate(1.98, DY, DZ); B.add('steel', worldUV(wheel, 0.3));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.3; B.add('steel', cyl([1.99, DY, DZ], [1.98, DY + Math.sin(a) * 0.42, DZ + Math.cos(a) * 0.42], 0.022, 0.018, 8)); B.add('black', new THREE.SphereGeometry(0.045, 12, 8).translate(1.98, DY + Math.sin(a) * 0.47, DZ + Math.cos(a) * 0.47)); }
  B.add('steel', cyl([2.2, DY - 1.0, DZ + DR + 0.22], [2.2, DY + 1.0, DZ + DR + 0.22], 0.11, 0.11, 24));
  for (const y of [DY - 0.7, DY + 0.7]) B.add('steel', bx(2.16, y - 0.08, DZ + DR - 0.15, 2.24, y + 0.08, DZ + DR + 0.22));
  B.add('dark', bx(2.32, DY + DR + 0.28, DZ - 0.3, 2.4, DY + DR + 0.62, DZ + 0.3));
  for (let i = 0; i < 3; i++) B.add('white', new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20).rotateZ(Math.PI / 2).translate(2.31, DY + DR + 0.45, DZ - 0.17 + i * 0.17));
  k.sign('vault1', 'VAULT  1', '#1f2a36', '#e9d9a8', 2.395, DY + DR + 0.95, DZ, 0.9, 0.3, 'x-', { ext: true, part: plates[0] });
  // the back of the door inside the vault
  k.on(plates[2], worldUV(new THREE.CylinderGeometry(DR - 0.05, DR - 0.05, 0.04, 48).rotateZ(Math.PI / 2).translate(3.035, DY, DZ), 0.5), look('steel'), { ext: true });
  for (let i = 0; i < 6; i++) { const y = DY - 0.75 + i * 0.3; B.add('steel', bx(3.05, y - 0.03, DZ - 1.0, 3.09, y + 0.03, DZ + 1.0)); }

  // ---- racks: grey uprights and orange beams, steel decks, three rows from the cut face back to the end casing.
  // The middle of each row (the slice's rack, z +-1.41) rides that rack's rig, so a blast that throws it throws the shelves.
  const rackRows = racks.map(M => [M.p.bbox[0], M.p.bbox[2]]);
  const rackBits = (Bn, x0, x1, z0, z1) => {
    const t = 0.05, ys = [1.17, 2.47];
    for (let z = z0; z <= z1 + 1e-6; z += (z1 - z0) / Math.max(1, Math.round((z1 - z0) / 0.94))) {
      for (const x of [x0 + t / 2, x1 - t / 2]) Bn.add('rack', bx(x - t / 2, 0, z - t / 2, x + t / 2, 2.6, z + t / 2));
    }
    for (const y of ys) {
      for (const x of [x0, x1 - 0.04]) Bn.add('rackOrange', bx(x, y - 0.1, z0, x + 0.04, y, z1));
      Bn.add('steel', bx(x0 + 0.04, y, z0, x1 - 0.04, y + 0.03, z1));
    }
    // the top shelf: deposit boxes and sealed crates
    for (let z = z0 + 0.05; z < z1 - 0.35; z += 0.42 + R() * 0.12) {
      if (R() < 0.55) continue;
      const w = 0.28 + R() * 0.12, h = 0.18 + R() * 0.14;
      Bn.add(R() < 0.6 ? 'cardboard' : 'crate', bx(x0 + 0.08, 2.5, z, x0 + 0.08 + Math.min(w * 1.6, x1 - x0 - 0.16), 2.5 + h, z + w));
    }
  };
  racks.forEach((M, i) => {
    const [x0, x1] = rackRows[i], zw = M.p.zw / 2, zc = M.p.zc;
    k.hide(M, true);
    const Bi = k.batcher(); rackBits(Bi, x0, x1, zc - zw, zc + zw);
    Bi.flush((key, g) => k.on(M, g, look(key), { rig: true }));
    rackBits(B, x0, x1, -5.35, zc - zw - 0.02);
    if (zc + zw + 0.02 < ZF) rackBits(B, x0, x1, zc + zw + 0.02, ZF - 0.02);
  });

  // ---- gold: real 400 oz bars (255 x 75 x 45 mm, trapezoid), cross-stacked on the floor and on the first shelf.
  // In the slice they are the "Gold bars" part's own geometry (its material, so holes and melt show on them); on behind.
  const bar = barGeo(0.255, 0.075, 0.045, 0.012);
  const stack = (x0, x1, z0, z1, y0, y1, out) => {
    const H = 0.045, nL = Math.max(1, Math.floor((y1 - y0) / H));
    for (let l = 0; l < nL; l++) {
      const y = y0 + l * H, along = l % 2 === 0, top = l === nL - 1;
      if (!full && !top && l > 0) { out.push(bx(x0 + 0.02, y, z0 + 0.02, x1 - 0.02, y + H, z1 - 0.02, 0.5)); continue; }
      if (along) { // bars along x
        const nx = Math.max(1, Math.floor((x1 - x0) / 0.27)), px = (x1 - x0) / nx;
        for (let z = z0 + 0.045; z < z1 - 0.04; z += 0.085) for (let j = 0; j < nx; j++) out.push(bar.clone().translate(x0 + px * (j + 0.5), y, z));
      } else { // across
        const nx = Math.max(1, Math.floor((x1 - x0) / 0.085)), px = (x1 - x0) / nx;
        for (let z = z0 + 0.135; z < z1 - 0.13; z += 0.27) for (let j = 0; j < nx; j++) out.push(bar.clone().rotateY(Math.PI / 2).translate(x0 + px * (j + 0.5), y, z));
      }
    }
  };
  bars.forEach(M => {
    const b = M.p.bbox, inS = [];
    k.hide(M, true);
    k.styleOf(M, look('gold'));
    stack(b[0], b[2], -ZF, ZF, b[1], b[3], inS);
    k.on(M, mergeGeos(inS), null, {});
    const back = []; stack(b[0], b[2], -5.3, -ZF - 0.01, b[1], b[3], back);
    k.ext(M, mergeGeos(back), look('gold'));
  });
  bar.dispose();

  // ---- the corridor's furniture: a bullion trolley, CCTV, an extinguisher, the exit, a guard's desk by the entrance
  const tz = -6.1;
  B.add('steel', bx(1.25, 0.18, tz - 0.45, 2.05, 0.22, tz + 0.45));
  for (const [x, z] of [[1.32, tz - 0.38], [1.98, tz - 0.38], [1.32, tz + 0.38], [1.98, tz + 0.38]]) { B.add('rubber', new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14).rotateX(Math.PI / 2).translate(x, 0.07, z)); B.add('steel', bx(x - 0.02, 0.1, z - 0.02, x + 0.02, 0.18, z + 0.02)); }
  B.add('steel', cyl([1.25, 0.22, tz - 0.4], [1.2, 1.0, tz - 0.4], 0.016)); B.add('steel', cyl([1.25, 0.22, tz + 0.4], [1.2, 1.0, tz + 0.4], 0.016)); B.add('steel', cyl([1.2, 1.0, tz - 0.4], [1.2, 1.0, tz + 0.4], 0.016));
  const tro = []; stack(1.4, 1.95, tz - 0.36, tz + 0.36, 0.22, 0.22 + 0.135, tro); B.add('goldD', mergeGeos(tro));
  B.add('white', bx(0.95, 4.3, -2.9, 1.05, 4.36, -2.8)); B.add('white', cyl([1.0, 4.3, -2.85], [1.08, 4.22, -3.0], 0.035, 0.03, 12)); B.add('black', cyl([1.08, 4.22, -3.0], [1.1, 4.205, -3.04], 0.02, 0.02, 10));
  B.add('red', cyl([0.97, 0.45, -1.0 - 1.6], [0.97, 0.95, -1.0 - 1.6], 0.075, 0.075, 16)); B.add('black', cyl([0.97, 0.95, -2.6], [0.97, 1.03, -2.6], 0.03, 0.02, 8)); B.add('dark', bx(0.902, 0.4, -2.68, 0.93, 1.05, -2.52));
  k.sign('exit', 'EXIT', '#11632f', '#ffffff', 0.905, 2.6, -6.6, 0.42, 0.16, 'x+', { emissive: true });
  k.sign('auth', 'AUTHORISED\nPERSONNEL ONLY', '#f3f1ea', '#a81d18', 2.396, 2.2, -1.6, 0.6, 0.3, 'x-', { ext: true, part: plates[0], w: 320, h: 160, font: 'bold 40px sans-serif' });
  B.add('crate', bx(1.0, 0, -7.25, 1.75, 0.76, -6.6)); B.add('dark', bx(1.0, 0.76, -7.25, 1.75, 0.79, -6.6)); B.add('black', bx(1.3, 0.79, -7.1, 1.6, 1.0, -7.08)); B.add('lampWarm', bx(1.32, 0.81, -7.08, 1.58, 0.98, -7.075));

  // ---- the facade: plinth course, pilasters, the entrance bay with bronze doors, slit windows, cornice and parapet
  k.on(granite, bx(-0.06, 0, ZB, 0, 0.5, ZF), look('granite'), { ext: true, part: true });
  const pil = (zc) => { k.on(granite, bx(-0.14, 0.5, zc - 0.26, 0, 4.25, zc + 0.26), look('granite'), { ext: true }); k.on(granite, bx(-0.2, 0, zc - 0.32, 0, 0.5, zc + 0.32), look('granite'), { ext: true }); k.on(granite, bx(-0.2, 4.1, zc - 0.32, 0, 4.25, zc + 0.32), look('granite'), { ext: true }); };
  for (const zc of [-3.0, -7.0]) pil(zc);
  // the entrance bay projects 0.5 m with the doors in its face, two steps, lanterns either side
  k.on(granite, bx(-0.5, 0, -6.2, 0, 4.6, -3.8), look('granite'), { ext: true });
  k.on(granite, bx(-0.56, 4.25, -6.3, 0, 4.6, -3.7), look('granite'), { ext: true });
  k.deco(bx(-0.515, 0.3, -5.6, -0.5, 3.1, -4.4), look('bronze'), { uvBox: [-5.6, 0.3, -4.4, 3.1], axis: 'x' });
  B.add('granite', bx(-0.62, 0.3, -5.72, -0.5, 3.22, -5.6)); B.add('granite', bx(-0.62, 0.3, -4.4, -0.5, 3.22, -4.28)); B.add('granite', bx(-0.62, 3.1, -5.72, -0.5, 3.3, -4.28));
  B.add('granite', bx(-1.3, 0, -6.0, -0.5, 0.15, -4.0)); B.add('granite', bx(-0.95, 0.15, -5.9, -0.5, 0.3, -4.1));
  k.deco(bx(-0.512, 3.42, -6.15, -0.502, 4.05, -3.85), null, { map: T.frieze(), axis: 'x', uvBox: [-6.15, 3.42, -3.85, 4.05] });
  for (const z of [-6.0, -4.0]) { B.add('black', cyl([-0.5, 2.3, z], [-0.62, 2.3, z], 0.02)); B.add('black', bx(-0.72, 2.1, z - 0.07, -0.58, 2.42, z + 0.07)); B.add('lampWarm', bx(-0.71, 2.14, z - 0.06, -0.59, 2.38, z + 0.06)); }
  for (const z of [-1.9 - 0.6, -7.9 + 0.3]) k.deco(bx(-0.012, 2.3, z - 0.14, -0.002, 3.9, z + 0.14), look('window'), { axis: 'x', uvBox: [z - 0.14, 2.3, z + 0.14, 3.9] });
  k.on(granite, bx(-0.12, 4.25, ZB - 0.12, 0, 4.6, ZF), look('granite'), { ext: true, part: true });
  k.on(roof, bx(-0.32, 4.6, ZB - 0.32, 0.2, 4.78, ZF), look('granite'), { ext: true, part: true });
  k.on(roof, bx(0, 5.0, ZB, 0.35, 5.5, ZF), look('granite'), { ext: true, part: true });
  k.on(roof, bx(0.35, 5.0, ZB, XE, 5.5, ZB + 0.35), look('granite'), { ext: true });
  k.on(roof, bx(XE - 0.35, 5.0, ZB + 0.35, XE, 5.5, ZF), look('granite'), { ext: true, part: true });
  k.on(granite, bx(XE, 4.25, ZB - 0.12, XE + 0.12, 4.6, ZF), look('granite'), { ext: true });
  k.on(granite, bx(0, 4.25, ZB - 0.12, XE, 4.6, ZB), look('granite'), { ext: true });
  k.on(roof, bx(-0.32, 4.6, ZB - 0.32, XE + 0.32, 4.78, ZB), look('granite'), { ext: true });
  k.on(roof, bx(XE - 0.2, 4.6, ZB, XE + 0.32, 4.78, ZF), look('granite'), { ext: true, part: true });

  // ---- the roof: two guard posts at the back corners, plant, a flag
  const post = (x0, z0) => {
    B.add('concreteD', bx(x0, 5.0, z0, x0 + 1.3, 5.9, z0 + 1.3));
    for (const [a, b2, c, d] of [[x0 - 0.01, 5.9, z0 + 0.1, z0 + 1.2], [x0 + 1.3, 5.9, z0 + 0.1, z0 + 1.2]]) k.deco(bx(a, b2, c, a + 0.01, b2 + 0.55, d), look('window'), { axis: 'x', uvBox: [c, b2, d, b2 + 0.55] });
    for (const zz2 of [z0 - 0.01, z0 + 1.3]) k.deco(bx(x0 + 0.1, 5.9, zz2, x0 + 1.2, 6.45, zz2 + 0.01), look('window'), { axis: 'z', uvBox: [x0 + 0.1, 5.9, x0 + 1.2, 6.45] });
    B.add('concreteD', bx(x0, 6.45, z0, x0 + 1.3, 6.55, z0 + 1.3)); B.add('granite', bx(x0 - 0.08, 6.55, z0 - 0.08, x0 + 1.38, 6.68, z0 + 1.38));
    for (const [cx2, cz2] of [[x0, z0], [x0 + 1.25, z0], [x0, z0 + 1.25], [x0 + 1.25, z0 + 1.25]]) B.add('concreteD', bx(cx2, 5.9, cz2, cx2 + 0.05, 6.45, cz2 + 0.05));
  };
  post(0.45, ZB + 0.45); post(XE - 1.75, ZB + 0.45);
  B.add('vent', bx(3.6, 5.0, -5.0, 5.0, 5.7, -3.9)); B.add('dark', bx(3.55, 5.7, -5.05, 5.05, 5.76, -3.85));
  for (const [x, z] of [[3.95, -4.45], [4.65, -4.45]]) { B.add('black', cyl([x, 5.76, z], [x, 5.8, z], 0.28, 0.28, 24)); B.add('steel', cyl([x, 5.8, z], [x, 5.82, z], 0.04, 0.04, 8)); }
  B.add('steel', cyl([5.6, 5.12, -4.4], [5.6, 5.12, -1.2], 0.12, 0.12, 14)); B.add('steel', bx(5.4, 5.0, -1.4, 5.8, 5.4, -1.0));
  B.add('steel', cyl([3.9, 5.0, ZB + 0.6], [3.9, 8.6, ZB + 0.6], 0.04, 0.025, 10)); B.add('yellow', new THREE.SphereGeometry(0.06, 12, 8).translate(3.9, 8.64, ZB + 0.6));
  const flag = new THREE.PlaneGeometry(1.2, 0.72, 12, 1); { const p = flag.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.6) * 4) * 0.06 * (p.getX(i) + 0.6)); } flag.computeVertexNormals(); flag.translate(0.6, 0, 0); flag.translate(3.92, 8.15, ZB + 0.6);
  k.deco(flag, look('flag'), { double: true });

  // ---- the grounds: an apron along the facade, the path to the doors, bollards, hedges, lamps, a fence with its gate
  // open on the line of fire, a guard hut by the gate, trees. Nothing stands on the shot's line (z near 0).
  B.add('paving', bx(-2.2, 0, ZB - 0.6, 0, 0.012, ZF + 0.6));
  B.add('paving', bx(-8.5, 0, -6.0, -2.2, 0.012, -4.0));
  B.add('paving', bx(-9, 0, -1.1, -2.2, 0.01, 1.1));
  for (let z = ZB; z <= ZF + 0.5; z += 1.4) { if (Math.abs(z) < 2.5 || (z > -6.4 && z < -3.6)) continue; B.add('steel', cyl([-2.35, 0, z], [-2.35, 0.9, z], 0.09, 0.09, 14)); B.add('yellow', bx(-2.44, 0.78, z - 0.09, -2.26, 0.84, z + 0.09)); }
  for (const [z0, z1] of [[ZB - 0.4, -6.5], [-3.5, -2.45]]) { const hg = bx(-1.0, 0, z0, -0.35, 0.75, z1); B.add('hedge', hg); }
  const lampPost = (x, z) => { B.add('black', cyl([x, 0, z], [x, 3.6, z], 0.07, 0.045, 12)); B.add('black', cyl([x, 3.6, z], [x + 0.45, 3.75, z], 0.03)); B.add('black', bx(x + 0.3, 3.62, z - 0.14, x + 0.62, 3.78, z + 0.14)); B.add('lamp', bx(x + 0.32, 3.6, z - 0.12, x + 0.6, 3.62, z + 0.12)); };
  for (const z of [-7.6, -3.0, 3.2]) lampPost(-2.9, z);
  // fence: posts and three rails, gate leaves swung open on the line of fire
  const FX = -3.6;
  for (let z = PZ0 + 0.4; z < PZ1 - 0.3; z += 2.0) { if (Math.abs(z) < 1.4) continue; B.add('steel', bx(FX - 0.04, 0, z - 0.04, FX + 0.04, 2.1, z + 0.04)); }
  for (const [a, b2] of [[PZ0 + 0.4, -1.4], [1.4, PZ1 - 0.3]]) for (const y of [0.15, 1.05, 1.95]) B.add('steel', bx(FX - 0.02, y, a, FX + 0.02, y + 0.04, b2));
  for (const [a, b2] of [[PZ0 + 0.4, -1.4], [1.4, PZ1 - 0.3]]) for (let z = a + 0.15; z < b2; z += 0.15) B.add('steelThin', bx(FX - 0.008, 0.15, z - 0.008, FX + 0.008, 2.05, z + 0.008));
  for (const s of [-1, 1]) {
    const hz = s * 1.4;
    B.add('steel', bx(FX - 0.07, 0, hz - 0.07, FX + 0.07, 2.3, hz + 0.07));
    const leaf = []; for (const y of [0.15, 1.95]) leaf.push(bx(0, y, -0.02, 1.25, y + 0.05, 0.02)); for (let x = 0.1; x < 1.25; x += 0.15) leaf.push(bx(x - 0.008, 0.15, -0.008, x + 0.008, 2.0, 0.008));
    for (const g of leaf) { g.translate(FX, 0, hz); B.add('steel', g); }
  }
  // guard hut
  const hx = -6.2, hz2 = -3.0;
  B.add('white', bx(hx, 0, hz2, hx + 1.6, 2.4, hz2 + 1.6)); B.add('dark', bx(hx - 0.1, 2.4, hz2 - 0.1, hx + 1.7, 2.55, hz2 + 1.7));
  k.deco(bx(hx + 1.6, 1.0, hz2 + 0.15, hx + 1.61, 2.1, hz2 + 1.45), look('window'), { axis: 'x', uvBox: [hz2 + 0.15, 1.0, hz2 + 1.45, 2.1] });
  k.deco(bx(hx + 0.15, 1.0, hz2 + 1.6, hx + 1.45, 2.1, hz2 + 1.61), look('window'), { axis: 'z', uvBox: [hx + 0.15, 1.0, hx + 1.45, 2.1] });
  // the barrier arm is up: the gate is open
  B.add('white', bx(hx + 1.55, 0, hz2 + 1.65, hx + 1.75, 1.1, hz2 + 1.85)); B.add('red', bx(hx + 1.6, 1.1, hz2 + 1.7, hx + 1.7, 3.9, hz2 + 1.8));
  for (let y = 1.5; y < 3.8; y += 0.6) B.add('white', bx(hx + 1.595, y, hz2 + 1.695, hx + 1.705, y + 0.3, hz2 + 1.805));
  if (full) for (const [x, z, h] of [[-7.5, -10.5, 5.2], [-4.8, -11.6, 4.4], [-1.2, -11.2, 5.6], [2.6, -11.8, 4.8], [6.2, -11.2, 5.4], [9.8, -10.6, 4.6], [10.8, -6.0, 5.0], [10.6, -1.5, 4.2], [10.9, 3.4, 4.8], [-8.0, -6.8, 4.0]]) tree(B, x, z, h, R);
  else for (const [x, z, h] of [[-4.8, -11.6, 4.4], [2.6, -11.8, 4.8], [10.8, -6.0, 5.0]]) tree(B, x, z, h, R);

  B.flush((key, g) => k.add(g, key === 'goldD' ? look('gold') : key === 'concreteD' ? look('concrete') : key === 'steelThin' ? look('steel') : look(key)));
  k.ground(0, '#5d7a3e');
  k.view({ pos: [-5.2, 6.6, 12.8], tgt: [2.2, 2.0, -2.0] });
};
