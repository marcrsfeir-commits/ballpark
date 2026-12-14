/* BREACH section art: the 2D cross-section renderer (used for the cutaway face and the target thumbnails) and the
 projectile drawings used on the round cards. Shared by main.js. */
const Phys = self.BreachPhys;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
let PREP = {};
export function setPrep(p) { PREP = p; }
function fit(view, w, h, pad) {
  const vw = view[2] - view[0], vh = view[3] - view[1];
  const s = Math.min((w - 2 * pad) / vw, (h - 2 * pad) / vh);
  return { s, ox: w / 2 - (view[0] + vw / 2) * s, oy: h / 2 + (view[1] + vh / 2) * s };
}
const SX = (tf, x) => tf.ox + x * tf.s, SY = (tf, y) => tf.oy - y * tf.s;
// ------------------------------------------------------------------ material textures
const PAT = new WeakMap();
function tile(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d'), R = Phys.rng('tile|' + kind);
  g.lineCap = 'round';
  const dots = (n, a, r0, r1, light) => { for (let i = 0; i < n; i++) { g.fillStyle = (light && R() < 0.5) ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; g.beginPath(); g.arc(R() * 48, R() * 48, r0 + R() * (r1 - r0), 0, 7); g.fill(); } };
  switch (kind) {
    case 'wood':
      g.strokeStyle = 'rgba(60,30,5,.35)'; g.lineWidth = 1;
      for (let y = 2; y < 48; y += 4 + R() * 3) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 48; x += 8) g.lineTo(x, y + Math.sin(x / 7 + y) * 1.2); g.stroke(); }
      break;
    case 'masonry':
      g.strokeStyle = 'rgba(235,225,210,.45)'; g.lineWidth = 1.5;
      for (let y = 0; y < 48; y += 12) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(48, y + .5); g.stroke(); for (let x = (y / 12) % 2 ? 12 : 0; x < 48; x += 24) { g.beginPath(); g.moveTo(x + .5, y); g.lineTo(x + .5, y + 12); g.stroke(); } }
      dots(30, .12, .5, 1.2, true);
      break;
    case 'concrete': dots(110, .16, .4, 1.6, true); break;
    case 'stone': dots(60, .14, .6, 2.4, true); g.strokeStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.moveTo(5, 40); g.lineTo(20, 28); g.lineTo(31, 33); g.stroke(); break;
    case 'soil': dots(70, .2, .5, 2, true); break;
    case 'metal':
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
      for (let i = -48; i < 48; i += 6) { g.beginPath(); g.moveTo(i, 48); g.lineTo(i + 48, 0); g.stroke(); }
      break;
    case 'glass':
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(4, 44); g.lineTo(22, 8); g.moveTo(12, 46); g.lineTo(26, 18); g.stroke();
      break;
    case 'fabric': case 'composite':
      g.strokeStyle = kind === 'fabric' ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.12)'; g.lineWidth = 1;
      for (let i = 0; i < 48; i += 4) { g.beginPath(); g.moveTo(i + .5, 0); g.lineTo(i + .5, 48); g.stroke(); }
      g.strokeStyle = 'rgba(0,0,0,.14)';
      for (let i = 2; i < 48; i += 4) { g.beginPath(); g.moveTo(0, i + .5); g.lineTo(48, i + .5); g.stroke(); }
      break;
    case 'soft': g.strokeStyle = 'rgba(0,0,0,.07)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(R() * 48, R() * 48, 1 + R() * 3, 0, 7); g.stroke(); } break;
    case 'paper': g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = 1; for (let y = 1; y < 48; y += 3) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(48, y + .5); g.stroke(); } break;
    case 'board': dots(40, .1, .4, 1, false); break;
    case 'ceramic': g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; for (let i = 0; i < 48; i += 12) { g.beginPath(); g.moveTo(i + .5, 0); g.lineTo(i + .5, 48); g.moveTo(0, i + .5); g.lineTo(48, i + .5); g.stroke(); } break;
    case 'fluid': g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1.2; for (let y = 6; y < 48; y += 12) { g.beginPath(); for (let x = 0; x <= 48; x += 4) g.lineTo(x, y + Math.sin(x / 48 * Math.PI * 2) * 2); g.stroke(); } break;
    case 'era': g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1.5; g.strokeRect(1, 1, 22, 22); g.strokeRect(25, 1, 22, 22); g.strokeRect(1, 25, 22, 22); g.strokeRect(25, 25, 22, 22); break;
    case 'misc': g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(4, 10); g.lineTo(20, 10); g.lineTo(20, 30); g.lineTo(44, 30); g.moveTo(10, 44); g.lineTo(10, 20); g.stroke(); break;
    default: dots(16, .06, .4, 1, true);
  }
  return c;
}
function pattern(g, kind) {
  let m = PAT.get(g); if (!m) { m = {}; PAT.set(g, m); }
  if (!(kind in m)) m[kind] = g.createPattern(tile(kind), 'repeat');
  return m[kind];
}
const PAT_ALPHA = { wood: 1, masonry: 1, concrete: 1, stone: 1, soil: 1, metal: 1, glass: 1, fabric: 1, composite: 1, soft: 1, paper: 1, board: 1, ceramic: 1, fluid: 1, era: 1, misc: 1, polymer: 1 };
const ERASE_KINDS = new Set(['metal', 'ceramic', 'glass', 'wood', 'board', 'masonry', 'concrete', 'stone', 'polymer', 'composite', 'misc', 'paper', 'era']);

// ------------------------------------------------------------------ world drawing
function trace(g, tf, poly) {
  g.beginPath();
  for (let i = 0; i < poly.length; i++) { const x = SX(tf, poly[i][0]), y = SY(tf, poly[i][1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.closePath();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  if (f < 0) { r *= 1 + f; gg *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; gg += (255 - gg) * f; b += (255 - b) * f; }
  return `rgb(${r | 0},${gg | 0},${b | 0})`;
}
// vis(item, isChannel) -> show this damage item now?
function drawWorld(g, tf, w, vis, o) {
  o = o || {};
  const med = w.medium.id;
  for (const p of w.parts) {
    if (p.ghost || (o.skip && o.skip(p))) continue;
    const b = p.bbox;
    if (SX(tf, b[2]) < -50 || SX(tf, b[0]) > o.w + 50 || SY(tf, b[1]) < -50 || SY(tf, b[3]) > o.h + 50) continue;
    trace(g, tf, p.poly);
    if (p.m.gas) {
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over';
      if (p.mid === 'air' && med !== 'air') { g.fillStyle = med === 'water' ? '#232b38' : '#1c222c'; g.fill(); }
      else if (p.mid === 'air') { g.fillStyle = 'rgba(6,8,12,.38)'; g.fill(); }
      continue;
    }
    if (p.spent && vis(p.spent)) {
      g.globalCompositeOperation = 'destination-out'; g.fill(); g.globalCompositeOperation = 'source-over';
      g.setLineDash([3, 3]); g.strokeStyle = 'rgba(40,36,32,.8)'; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
      continue;
    }
    solid(g, tf, p, vis, o);
  }
  if (o.noGhost) return;
  g.globalAlpha = 0.26;
  for (const p of w.parts) {
    if (!p.ghost || p.m.gas) continue;
    trace(g, tf, p.poly); g.fillStyle = p.m.color || '#999'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.stroke();
  }
  g.globalAlpha = 1;
}

function solid(g, tf, p, vis, o) {
  const m = p.m, col = m.color || '#888', kind = m.kind, s = tf.s;
  const thin = p.thick * s < 2.2;
  const trans = kind === 'glass' || kind === 'fluid' || m.id === 'pc' || m.id === 'acrylic';
  if (thin) {
    // a 2 px line; holes and bullet holes are cut out of the line itself (never erase what is behind it)
    g.save();
    if (!o.thumb) {
      const cut = (x, y, r) => { g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); g.arc(x, y, r, 0, 7); g.clip('evenodd'); };
      for (const c of p.chans) if (vis(c, true)) cut(SX(tf, (c.x0 + c.x1) / 2), SY(tf, (c.y0 + c.y1) / 2), Math.max(c.r * s, 1.8));
      for (const h of p.holes) if (vis(h)) cut(SX(tf, h.x), SY(tf, h.y), Math.max(h.r * s, 2));
      trace(g, tf, p.poly);
    }
    g.lineJoin = 'round'; g.strokeStyle = trans ? shade(col, 0.15) : col; g.lineWidth = 2.2; g.stroke();
    g.restore();
    return;
  }
  const x0 = SX(tf, p.bbox[0]) - 2, y0 = SY(tf, p.bbox[3]) - 2, x1 = SX(tf, p.bbox[2]) + 2, y1 = SY(tf, p.bbox[1]) + 2;
  const cx0 = Math.max(x0, -10), cy0 = Math.max(y0, -10), cx1 = Math.min(x1, (o.w || 4000) + 10), cy1 = Math.min(y1, (o.h || 4000) + 10);
  g.save(); g.clip();
  if (trans) { g.globalCompositeOperation = 'destination-out'; g.fillRect(cx0, cy0, cx1 - cx0, cy1 - cy0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = kind === 'fluid' ? 0.72 : 0.42; }
  g.fillStyle = col; g.fillRect(cx0, cy0, cx1 - cx0, cy1 - cy0);
  g.globalAlpha = 1;
  if (!o.thumb) {
    const pk = kind === 'misc' && m.id !== 'electronics' && m.id !== 'battery' ? 'polymer' : kind;
    const pt = pattern(g, pk);
    if (pt) { g.fillStyle = pt; g.fillRect(cx0, cy0, cx1 - cx0, cy1 - cy0); }
  }
  // inner edge: dark rim, glass gets a bright rim
  g.lineWidth = Math.min(3, Math.max(1.5, p.thick * s * 0.25));
  g.strokeStyle = trans ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.38)'; g.stroke();
  if (!o.thumb) damage(g, tf, p, vis);
  g.restore();
}

function damage(g, tf, p, vis) {
  const s = tf.s, m = p.m, kind = m.kind;
  for (const k of p.marks) {
    if (!vis(k)) continue;
    const x = SX(tf, k.x), y = SY(tf, k.y), r = Math.max(k.r * s, 2.5);
    if (k.kind === 'scuff') { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(x, y, r * 1.6, r * 0.5, 0, 0, 7); g.fill(); continue; }
    const R = Phys.rng('mk' + k.x.toFixed(5) + k.y.toFixed(5));
    g.fillStyle = k.kind === 'crater' ? 'rgba(25,20,16,.55)' : 'rgba(30,26,22,.42)';
    g.beginPath();
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, rr = r * (0.65 + R() * 0.45); i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  }
  for (const c of p.cracks) {
    if (!vis(c)) continue;
    const x = SX(tf, c.x), y = SY(tf, c.y);
    const light = kind === 'glass' || kind === 'polymer' || m.id === 'ice';
    g.strokeStyle = light ? 'rgba(255,255,255,.7)' : 'rgba(20,16,12,.55)'; g.lineWidth = 1;
    const R = Phys.rng('ck' + (c.seed || 0) + c.x.toFixed(5));
    if (c.r > 5) {
      // tempered glass: the whole pane crazes into little cubes
      const bw = (p.bbox[2] - p.bbox[0]) * s, bh = (p.bbox[3] - p.bbox[1]) * s;
      const n = Math.min(500, Math.max(30, bw * bh / 30));
      const bx = SX(tf, p.bbox[0]), by = SY(tf, p.bbox[3]);
      g.beginPath();
      for (let i = 0; i < n; i++) { const px = bx + R() * bw, py = by + R() * bh, a = R() * 6.28, l = 2 + R() * 5; g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); }
      g.stroke();
      continue;
    }
    const r = Math.max(c.r * s, 4), n = 7 + Math.floor(R() * 5);
    g.beginPath();
    for (let i = 0; i < n; i++) {
      let a = (i + R() * 0.6) / n * Math.PI * 2, px = x, py = y;
      g.moveTo(px, py);
      for (let j = 1; j <= 4; j++) { a += (R() - 0.5) * 0.5; const rr = r * j / 4 * (0.8 + R() * 0.35); px = x + Math.cos(a) * rr; py = y + Math.sin(a) * rr; g.lineTo(px, py); }
    }
    if (r > 10) { for (const f of [0.35, 0.7]) { const a0 = R() * 6.28; g.moveTo(x + Math.cos(a0) * r * f, y + Math.sin(a0) * r * f); g.arc(x, y, r * f, a0, a0 + 1.5 + R() * 2); } }
    g.stroke();
  }
  for (const c of p.chans) {
    if (!vis(c, true)) continue;
    const w2 = Math.max(2 * c.r * s, 1.3);
    g.lineCap = 'round'; g.lineWidth = w2;
    g.beginPath(); g.moveTo(SX(tf, c.x0), SY(tf, c.y0)); g.lineTo(SX(tf, c.x1) + 0.01, SY(tf, c.y1));
    if (ERASE_KINDS.has(kind)) { g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000'; g.stroke(); g.globalCompositeOperation = 'source-over'; }
    else if (kind === 'fluid') { g.strokeStyle = 'rgba(255,255,255,.12)'; g.stroke(); }
    else { g.strokeStyle = m.id === 'gel' ? 'rgba(120,40,10,.55)' : 'rgba(0,0,0,.4)'; g.stroke(); }
  }
  if (p.holes.length) {
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    for (const h of p.holes) if (vis(h)) {
      const R = Phys.rng('hole' + h.x.toFixed(4) + h.y.toFixed(4)), x = SX(tf, h.x), y = SY(tf, h.y), r = Math.max(h.r * s, 2);
      g.beginPath();
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, rr = r * (0.82 + R() * 0.3); i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }
}
// ------------------------------------------------------------------ backgrounds
const SKY = {
  range: ['#2b3440', '#5d6a74', '#3b3a33'], street: ['#171c2a', '#4b3f4c', '#26262a'], house: ['#22324a', '#6f8090', '#2f3a2c'],
  desert: ['#3c5272', '#c99a64', '#8a6a44'], field: ['#2c4a6c', '#8fa9bd', '#33482c'], sea: ['#22405f', '#86a2b8', '#163452'],
  sky: ['#24548a', '#9dbcd8', '#6d8aa6'], castle: ['#272d38', '#636b78', '#333a30'], snow: ['#4b5a6e', '#bcc7d2', '#c9d2dc'],
  forest: ['#1b2a24', '#46604f', '#1f2a1d'], indoor: ['#3a3430', '#4b433d', '#2f2621'], vault: ['#1e242b', '#2c343d', '#191c20'],
  lab: ['#2a3038', '#38404a', '#1e2227'], pool: ['#27424f', '#3e6474', '#25333a'], space: ['#000', '#05060c', '#000'],
};
function drawScene(g, w, h, tf, def) {
  const sc = SKY[def.scene] ? def.scene : 'range';
  const [c0, c1, c2] = SKY[sc];
  const R = Phys.rng('scene|' + def.id);
  const hy = clamp(SY(tf, 0), h * 0.12, h * 0.98);
  g.clearRect(0, 0, w, h);
  if (def.medium === 'water') {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1d5675'); gr.addColorStop(1, '#071a2a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.08; g.fillStyle = '#bfe8ff';
    for (let i = 0; i < 6; i++) { const x = R() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 40 + R() * 60, 0); g.lineTo(x - 60 + R() * 40, h); g.lineTo(x - 120, h); g.fill(); }
    g.globalAlpha = 0.25; g.fillStyle = '#d8f2ff';
    for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(R() * w, R() * h, 0.8 + R() * 2, 0, 7); g.fill(); }
    g.globalAlpha = 1; vignette(g, w, h); return;
  }
  if (def.medium === 'vacuum' || sc === 'space') {
    g.fillStyle = '#020308'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + R() * 0.7})`; const r = R() < 0.92 ? 0.7 : 1.4; g.fillRect(R() * w, R() * h, r, r); }
    const gr = g.createRadialGradient(w * 0.8, h * 2.2, h * 1.2, w * 0.8, h * 2.2, h * 1.75);
    gr.addColorStop(0, 'rgba(60,120,200,.0)'); gr.addColorStop(0.92, 'rgba(70,140,220,.35)'); gr.addColorStop(1, 'rgba(120,190,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    vignette(g, w, h); return;
  }
  const indoor = sc === 'indoor' || sc === 'vault' || sc === 'lab' || sc === 'pool';
  if (indoor) {
    g.fillStyle = c1; g.fillRect(0, 0, w, hy);
    if (sc === 'indoor') { g.fillStyle = 'rgba(255,255,255,.035)'; for (let x = 0; x < w; x += 28) g.fillRect(x, 0, 12, hy); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, hy - 8, w, 8); }
    if (sc === 'vault') { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (let x = 0; x < w; x += 90) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, hy); g.stroke(); } for (let y = hy; y > 0; y -= 90) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.08)'; for (let x = 8; x < w; x += 90) for (let y = hy - 8; y > 0; y -= 90) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } }
    if (sc === 'lab') { const step = niceStep(80 / tf.s) * tf.s; g.strokeStyle = 'rgba(160,200,255,.07)'; g.lineWidth = 1; for (let x = tf.ox % step; x < w; x += step) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, hy); g.stroke(); } for (let y = hy; y > 0; y -= step) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(w, y + .5); g.stroke(); } }
    if (sc === 'pool') { g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; for (let x = 0; x < w; x += 22) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, hy); g.stroke(); } for (let y = hy; y > 0; y -= 22) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(w, y + .5); g.stroke(); } }
    g.fillStyle = c2; g.fillRect(0, hy, w, h - hy);
    vignette(g, w, h); return;
  }
  const gr = g.createLinearGradient(0, 0, 0, hy); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  g.fillStyle = gr; g.fillRect(0, 0, w, hy);
  if (sc === 'sky' || sc === 'field' || sc === 'sea' || sc === 'house') {
    g.fillStyle = 'rgba(255,255,255,.10)';
    for (let i = 0; i < (sc === 'sky' ? 9 : 4); i++) { const x = R() * w, y = R() * hy * 0.8, s = 30 + R() * 70; for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(x + j * s * 0.45, y + Math.sin(j) * 6, s * 0.5, s * 0.22, 0, 0, 7); g.fill(); } }
  }
  const band = (col, amp, base, freq) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, hy); const ph = R() * 9; for (let x = 0; x <= w; x += 8) g.lineTo(x, hy - base - Math.sin(x * freq + ph) * amp - Math.sin(x * freq * 2.7 + ph) * amp * 0.4); g.lineTo(w, hy); g.closePath(); g.fill(); };
  switch (sc) {
    case 'range': band('rgba(70,58,44,.75)', 6, 26, 0.006); g.fillStyle = 'rgba(40,34,28,.8)'; for (let x = 40 + R() * 80; x < w; x += 140 + R() * 80) { g.fillRect(x, hy - 34, 3, 34); g.fillRect(x + 22, hy - 34, 3, 34); g.fillRect(x - 2, hy - 46, 29, 14); } break;
    case 'street': for (let x = -20; x < w; ) { const bw = 40 + R() * 70, bh = 60 + R() * hy * 0.55; g.fillStyle = 'rgba(14,16,24,.85)'; g.fillRect(x, hy - bh, bw, bh); g.fillStyle = 'rgba(255,205,120,.22)'; for (let wx = x + 6; wx < x + bw - 8; wx += 12) for (let wy = hy - bh + 8; wy < hy - 10; wy += 14) if (R() < 0.35) g.fillRect(wx, wy, 5, 7); x += bw + 4; } break;
    case 'house': band('rgba(40,60,40,.7)', 5, 10, 0.01); for (let x = 30 + R() * 50; x < w; x += 150 + R() * 90) { g.fillStyle = 'rgba(26,30,38,.75)'; g.fillRect(x, hy - 42, 60, 42); g.beginPath(); g.moveTo(x - 6, hy - 42); g.lineTo(x + 30, hy - 66); g.lineTo(x + 66, hy - 42); g.fill(); g.fillStyle = 'rgba(30,50,34,.8)'; g.beginPath(); g.arc(x + 95, hy - 30, 22, 0, 7); g.fill(); } break;
    case 'desert': band('rgba(196,150,96,.55)', 14, 30, 0.004); band('rgba(170,124,78,.7)', 9, 12, 0.007); break;
    case 'field': band('rgba(60,90,58,.6)', 16, 34, 0.003); band('rgba(44,70,40,.85)', 8, 12, 0.006); break;
    case 'sea': g.fillStyle = '#1d4a6e'; g.fillRect(0, hy - Math.min(hy * 0.25, 40), w, Math.min(hy * 0.25, 40)); break;
    case 'castle': band('rgba(50,60,56,.75)', 12, 30, 0.004); { const x = w * (0.62 + R() * 0.2), y = hy - 30; g.fillStyle = 'rgba(36,40,46,.8)'; g.fillRect(x, y - 70, 26, 70); g.fillRect(x + 26, y - 40, 60, 40); g.fillRect(x + 86, y - 80, 26, 80); for (let i = 0; i < 3; i++) { g.fillRect(x + i * 9, y - 78, 6, 8); g.fillRect(x + 86 + i * 9, y - 88, 6, 8); } } break;
    case 'snow': band('rgba(220,228,236,.7)', 18, 30, 0.004); g.fillStyle = 'rgba(40,56,52,.7)'; for (let x = R() * 40; x < w; x += 30 + R() * 50) { const s = 14 + R() * 18, y = hy - 8; g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x - s * 0.6, y); g.lineTo(x + s * 0.6, y); g.fill(); } break;
    case 'forest': for (let k = 0; k < 2; k++) { g.fillStyle = k ? 'rgba(18,30,22,.9)' : 'rgba(34,52,40,.7)'; for (let x = R() * 30; x < w; x += 18 + R() * 30) { const s = (k ? 26 : 18) + R() * 20, y = hy; g.beginPath(); g.moveTo(x, y - s * 3); g.lineTo(x - s * 0.7, y); g.lineTo(x + s * 0.7, y); g.fill(); } } break;
    case 'sky': break;
  }
  const gg = g.createLinearGradient(0, hy, 0, h); gg.addColorStop(0, shade(c2, -0.2)); gg.addColorStop(Math.min(1, 40 / Math.max(1, h - hy)), shade(c2, -0.55)); gg.addColorStop(1, '#0b0a09');
  g.fillStyle = gg; g.fillRect(0, hy, w, h - hy);
  vignette(g, w, h);
}
function vignette(g, w, h) {
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.45)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function niceStep(v) { const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p; }
const ART_COL = {
  bullet: '#c9823f', fmj: '#c9823f', hp: '#c9823f', ap: '#b8863d', apg: '#b8863d', api: '#b8863d', slap: '#d9a441', lead: '#8d9298', glans: '#7f858b',
  shell: '#8a8c5a', shellhe: '#5e6a3c', shellap: '#2c2e31', shellapi: '#2c2e31', apcbc: '#34383a', apds: '#4a4e55',
  rod: '#4f555e', roddu: '#2f3237', railslug: '#9aa4ad', slug: '#8b9097', frangible: '#a98a63', beanbag: '#3f6fb0', lgg: '#cfe4ee',
  ball: '#9aa0a8', bb: '#c4814a', bbw: '#f1f1ea', pellet: '#7d8590', shotball: '#80858c', flechette: '#4b4f56', cannonball: '#2b2c2e', hail: '#e3f4ff', rock: '#6b5a4a',
  golf: '#f4f4f0', baseball: '#f4f1e8', tennis: '#c5dd2b', cricket: '#a8201f', shotput: '#8e949b', leadball: '#7d8389', alball: '#b9c0c7', stone: '#b4ab97', potato: '#b5925c',
  paintball: '#e8448f', chicken: '#efd9ad', brick: '#b5523b', puck: '#1d1f22', arrow: '#c9a066', bolt: '#b6bcc3', dart: '#c9a066', pubdart: '#b9c1c9', javelin: '#c9a066',
  spear: '#9aa1a8', nail: '#a5acb3', rpg: '#5d6b4f', pf: '#59654a', missile: '#c8cbc4', cruise: '#b8bcc0', bomb: '#5a6152', penbomb: '#4f5648',
  hellfire: '#6a7552', javelinm: '#53584c', kornet: '#66704e', tow: '#5c6648', hydra: '#5b6740', brimstone: '#b9bfba', nlaw: '#6a7355', heatfs: '#6a7355',
  grenade: '#4a5230', mortar: '#566040', sdb: '#6b715f', fab: '#6a7157',
  bolt2: '#9aa1a8', frag: '#8a8f96', debris: '#9a9fa5', jet: '#ffb347', shotshell: '#b3262b',
};
// arts that draw as a ball (length = diameter, never tumbled), arts whose length is stretched for show, minimum length/diameter
const ROUND_ART = new Set(['ball', 'bb', 'bbw', 'cannonball', 'hail', 'rock', 'golf', 'baseball', 'paintball', 'chicken', 'shotball', 'tennis', 'cricket', 'shotput', 'leadball', 'alball', 'stone', 'potato', 'grenade']);
const SPUN = new Set(['bullet', 'hp', 'ap', 'fmj', 'lead', 'apg', 'api', 'slap']);
const MIN_LD = { pellet: 1.3, slug: 1.3, glans: 2.1, missile: 8, rpg: 6, pf: 3, shell: 4, shellhe: 4, shellap: 3.4, shellapi: 3.4, apcbc: 4, hellfire: 8, javelinm: 8, kornet: 8, tow: 8, hydra: 9, brimstone: 8, nlaw: 7, heatfs: 5, mortar: 5.5, sdb: 7, fab: 5, bomb: 5, penbomb: 6 };
// which 2D drawing a key uses
const FAMILY = {
  fmj: 'bullet', lead: 'bullet', apg: 'ap', api: 'ap', slap: 'ap', shellhe: 'shell', shellap: 'shell', shellapi: 'shell', apcbc: 'shell', apds: 'shell',
  roddu: 'rod', hellfire: 'missile', javelinm: 'missile', kornet: 'missile', tow: 'missile', hydra: 'missile', brimstone: 'missile', nlaw: 'missile', heatfs: 'missile',
  mortar: 'bomb', sdb: 'bomb', fab: 'bomb', flechette: 'dart', bolt2: 'bolt2', shotball: 'ball', leadball: 'ball', alball: 'ball', shotput: 'ball', cannonball: 'ball',
  tennis: 'ball', cricket: 'ball', stone: 'ball', potato: 'ball', baseball: 'ball', golf: 'ball', bb: 'ball', bbw: 'ball', paintball: 'ball', hail: 'ball', rock: 'ball', grenade: 'ball',
};
const TIP2D = { ap: '#1b1b1b', apg: '#2f9a45', api: '#1b1b1b', slap: '#2b2f36' };
function artOf(tr) {
  if (tr.role === 'frag') return 'frag';
  if (tr.role === 'debris') return 'debris';
  if (tr.role === 'pellet' || (tr.role === 'main' && tr.spec && !tr.spec.art)) return 'shotball';
  return (tr.spec && tr.spec.art) || 'bullet';
}
function drawBall(g, art, r) {
  const col = ART_COL[art] || '#999';
  const gr = g.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.08, 0, 0, r);
  gr.addColorStop(0, shade(col, art === 'hail' ? 0.5 : 0.4)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, -0.42));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
  g.save(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip();
  g.lineWidth = Math.max(0.8, r * 0.07);
  if (art === 'baseball' || art === 'cricket') {
    g.strokeStyle = art === 'baseball' ? '#c0392b' : '#efe4cf';
    g.setLineDash(art === 'baseball' ? [r * 0.1, r * 0.1] : [r * 0.07, r * 0.07]);
    if (art === 'baseball') { g.beginPath(); g.arc(-r * 1.05, 0, r * 0.95, -0.9, 0.9); g.stroke(); g.beginPath(); g.arc(r * 1.05, 0, r * 0.95, Math.PI - 0.9, Math.PI + 0.9); g.stroke(); }
    else { g.beginPath(); g.moveTo(-r, -r * 0.08); g.lineTo(r, -r * 0.08); g.moveTo(-r, r * 0.08); g.lineTo(r, r * 0.08); g.stroke(); }
    g.setLineDash([]);
  } else if (art === 'tennis') {
    g.strokeStyle = '#f5f5ee'; g.lineWidth = Math.max(1, r * 0.1);
    g.beginPath(); g.arc(-r * 1.05, 0, r * 0.95, -0.9, 0.9); g.stroke(); g.beginPath(); g.arc(r * 1.05, 0, r * 0.95, Math.PI - 0.9, Math.PI + 0.9); g.stroke();
  } else if (art === 'golf' && r > 5) {
    g.fillStyle = 'rgba(0,0,0,.16)';
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = (i - 2 + (j % 2) * 0.5) * r * 0.42, y = (j - 2) * r * 0.37; if (x * x + y * y < r * r * 0.7) { g.beginPath(); g.arc(x, y, r * 0.1, 0, 7); g.fill(); } }
  } else if (art === 'paintball') {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke();
  } else if (art === 'potato') {
    g.fillStyle = 'rgba(70,45,20,.5)'; for (const [x, y] of [[-0.3, -0.2], [0.25, 0.3], [0.3, -0.35], [-0.2, 0.4]]) { g.beginPath(); g.arc(x * r, y * r, r * 0.07, 0, 7); g.fill(); }
  } else if (art === 'grenade') {
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-r, i * r * 0.38); g.lineTo(r, i * r * 0.38); g.moveTo(i * r * 0.38, -r); g.lineTo(i * r * 0.38, r); g.stroke(); }
  } else if (art === 'stone') {
    g.fillStyle = 'rgba(60,55,45,.3)'; for (const [x, y] of [[-0.4, 0.1], [0.3, -0.3], [0.1, 0.45]]) { g.beginPath(); g.arc(x * r, y * r, r * 0.12, 0, 7); g.fill(); }
  }
  g.restore();
}
function drawProj(g, art, x, y, ang, len, wid) {
  const col = ART_COL[art] || '#c9823f';
  const fam = FAMILY[art] || art;
  g.save(); g.translate(x, y); g.rotate(ang);
  const L = len, h = Math.max(wid, 1.6) / 2;
  g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1;
  switch (fam) {
    case 'bullet': case 'hp': case 'ap': case 'shell': case 'slug': case 'frangible': case 'apds': {
      g.beginPath(); g.moveTo(-L / 2, -h); g.lineTo(L * 0.05, -h);
      if (art === 'hp' || art === 'slug' || art === 'frangible') { g.lineTo(L / 2, -h * 0.8); g.lineTo(L / 2, h * 0.8); }
      else if (art === 'fmj' || art === 'lead') { g.quadraticCurveTo(L * 0.5, -h * 1.05, L / 2, 0); g.quadraticCurveTo(L * 0.5, h * 1.05, L * 0.05, h); }
      else { g.quadraticCurveTo(L * 0.4, -h, L / 2, 0); g.quadraticCurveTo(L * 0.4, h, L * 0.05, h); }
      g.lineTo(-L / 2, h); g.closePath(); g.fill(); g.stroke();
      if (fam === 'ap') {
        if (art === 'slap') { g.globalAlpha = 0.85; g.fillStyle = '#2b2f36'; g.fillRect(-L * 0.42, -h * 0.55, L * 0.88, h * 1.1); g.globalAlpha = 1; }
        else {
          if (art === 'api') { g.fillStyle = '#c0282d'; g.fillRect(L * 0.18, -h, L * 0.07, h * 2); }
          g.fillStyle = TIP2D[art] || '#1b1b1b'; g.beginPath(); g.moveTo(L * 0.3, -h * 0.6); g.quadraticCurveTo(L * 0.45, -h * 0.3, L / 2, 0); g.quadraticCurveTo(L * 0.45, h * 0.3, L * 0.3, h * 0.6); g.closePath(); g.fill();
        }
      }
      if (fam === 'shell') {
        const cu = '#c9823f';
        g.fillStyle = cu; g.fillRect(-L * 0.36, -h, L * 0.07, h * 2);
        if (art === 'shellhe') { g.fillStyle = '#e6c42a'; g.fillRect(L * 0.1, -h, L * 0.05, h * 2); g.fillStyle = '#9aa1a8'; g.fillRect(L * 0.4, -h * 0.35, L * 0.1, h * 0.7); }
        if (art === 'shellapi') { g.fillStyle = '#c0282d'; g.fillRect(L * 0.2, -h, L * 0.07, h * 2); }
        if (art === 'apcbc') { g.fillStyle = '#9ea4aa'; g.beginPath(); g.moveTo(L * 0.18, -h); g.quadraticCurveTo(L * 0.42, -h * 0.9, L / 2, 0); g.quadraticCurveTo(L * 0.42, h * 0.9, L * 0.18, h); g.closePath(); g.fill(); }
      }
      break;
    }
    case 'rod': case 'railslug': {
      g.beginPath(); g.moveTo(-L / 2, -h); g.lineTo(L * 0.38, -h); g.lineTo(L / 2, 0); g.lineTo(L * 0.38, h); g.lineTo(-L / 2, h); g.closePath(); g.fill(); g.stroke();
      if (fam === 'rod') {
        g.fillStyle = '#9097a0'; g.beginPath(); g.moveTo(L * 0.4, -h * 0.9); g.lineTo(L / 2, 0); g.lineTo(L * 0.4, h * 0.9); g.closePath(); g.fill();
        g.fillStyle = art === 'roddu' ? '#44484f' : '#6c737c'; g.beginPath(); g.moveTo(-L / 2, -h); g.lineTo(-L * 0.36, -h); g.lineTo(-L * 0.46, -h * 3.2); g.lineTo(-L / 2 - L * 0.02, -h * 3.2); g.closePath(); g.moveTo(-L / 2, h); g.lineTo(-L * 0.36, h); g.lineTo(-L * 0.46, h * 3.2); g.lineTo(-L / 2 - L * 0.02, h * 3.2); g.closePath(); g.fill();
      }
      break;
    }
    case 'arrow': case 'bolt': case 'dart': case 'pubdart': case 'javelin': case 'spear': case 'nail': {
      const sh = Math.max(h * 0.5, 0.9);
      g.fillRect(-L / 2, -sh, L * 0.86, sh * 2);
      g.fillStyle = art === 'nail' ? '#a5acb3' : '#8e959c'; g.beginPath(); g.moveTo(L * 0.36, -sh * 2.2); g.lineTo(L / 2, 0); g.lineTo(L * 0.36, sh * 2.2); g.closePath(); g.fill();
      if (art === 'nail') { g.fillRect(-L / 2, -sh * 3, sh * 1.6, sh * 6); }
      else if (art === 'flechette') { g.fillStyle = '#6d727a'; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(-L * 0.3, 0); g.lineTo(-L * 0.46, -sh * 4); g.closePath(); g.moveTo(-L / 2, 0); g.lineTo(-L * 0.3, 0); g.lineTo(-L * 0.46, sh * 4); g.closePath(); g.fill(); }
      else if (art !== 'javelin' && art !== 'spear') { g.fillStyle = art === 'pubdart' ? '#2a6fdb' : '#d8443a'; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(-L * 0.3, 0); g.lineTo(-L * 0.44, -sh * 4); g.closePath(); g.moveTo(-L / 2, 0); g.lineTo(-L * 0.3, 0); g.lineTo(-L * 0.44, sh * 4); g.closePath(); g.fill(); }
      break;
    }
    case 'rpg': case 'pf': case 'missile': case 'cruise': {
      const bh = h * (art === 'pf' ? 0.45 : art === 'rpg' ? 0.6 : 1);
      g.fillRect(-L / 2, -bh, L * 0.72, bh * 2);
      g.beginPath();
      if (art === 'rpg' || art === 'pf') { g.ellipse(L * 0.28, 0, L * 0.16, h, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(L * 0.4, -h * 0.4); g.lineTo(L / 2, 0); g.lineTo(L * 0.4, h * 0.4); g.fill(); }
      else { g.moveTo(L * 0.22, -bh); g.quadraticCurveTo(L * 0.45, -bh, L / 2, 0); g.quadraticCurveTo(L * 0.45, bh, L * 0.22, bh); g.fill(); }
      if (art !== 'rpg' && art !== 'pf' && art !== 'missile' && art !== 'cruise') {
        g.fillStyle = art === 'brimstone' ? '#e9ecea' : art === 'javelinm' ? '#1b1d1f' : '#26292b';
        g.beginPath(); g.moveTo(L * 0.34, -bh * 0.8); g.quadraticCurveTo(L * 0.46, -bh * 0.5, L / 2, 0); g.quadraticCurveTo(L * 0.46, bh * 0.5, L * 0.34, bh * 0.8); g.closePath(); g.fill();
        if (art === 'hydra' || art === 'hellfire') { g.fillStyle = '#e6c42a'; g.fillRect(L * 0.18, -bh, L * 0.03, bh * 2); }
      }
      g.fillStyle = shade(col, -0.35);
      g.beginPath(); g.moveTo(-L / 2, -bh); g.lineTo(-L * 0.36, -bh); g.lineTo(-L / 2, -bh - h * 1.1); g.closePath(); g.moveTo(-L / 2, bh); g.lineTo(-L * 0.36, bh); g.lineTo(-L / 2, bh + h * 1.1); g.closePath(); g.fill();
      if (art === 'cruise') { g.fillRect(-L * 0.05, -bh - h * 1.4, L * 0.12, h * 2.8 + bh * 2); }
      break;
    }
    case 'bomb': case 'penbomb': {
      g.beginPath(); g.moveTo(-L * 0.36, -h); g.lineTo(L * 0.2, -h); g.quadraticCurveTo(L * 0.46, -h, L / 2, 0); g.quadraticCurveTo(L * 0.46, h, L * 0.2, h); g.lineTo(-L * 0.36, h); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = shade(col, -0.3); g.fillRect(-L / 2, -h * 1.15, L * 0.16, h * 2.3);
      if (art === 'sdb') { g.fillRect(-L * 0.12, -h * 1.7, L * 0.2, h * 3.4); }
      g.fillStyle = '#c9b43a'; g.fillRect(L * 0.12, -h, L * 0.03, h * 2);
      if (art === 'bomb' || art === 'fab') g.fillRect(-L * 0.1, -h, L * 0.03, h * 2);
      break;
    }
    case 'chicken': {
      const r = Math.max(L, wid) / 2;
      g.beginPath(); g.ellipse(-r * 0.1, 0, r, r * 0.72, 0, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(-r * 0.7, r * 0.55, r * 0.4, r * 0.18, 0.5, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(-r * 0.15, -r * 0.55, r * 0.35, r * 0.15, -0.3, 0, 7); g.fill(); g.stroke();
      g.fillStyle = shade(col, -0.18); g.beginPath(); g.moveTo(r * 0.8, -r * 0.3); g.lineTo(r * 1.15, -r * 0.15); g.lineTo(r * 0.8, r * 0.1); g.fill();
      break;
    }
    case 'brick': case 'puck': g.fillRect(-L / 2, -h, L, h * 2); g.strokeRect(-L / 2, -h, L, h * 2); break;
    case 'pellet': {
      g.beginPath(); g.moveTo(-L / 2, -h * 0.95); g.lineTo(-L * 0.28, -h * 0.95); g.quadraticCurveTo(-L * 0.18, -h * 0.55, -L * 0.1, -h * 0.55); g.lineTo(-L * 0.02, -h);
      g.quadraticCurveTo(L * 0.4, -h, L / 2, 0); g.quadraticCurveTo(L * 0.4, h, -L * 0.02, h); g.lineTo(-L * 0.1, h * 0.55); g.quadraticCurveTo(-L * 0.18, h * 0.55, -L * 0.28, h * 0.95); g.lineTo(-L / 2, h * 0.95); g.closePath(); g.fill(); g.stroke();
      break;
    }
    case 'glans': {
      g.beginPath(); g.ellipse(0, 0, L / 2, h, 0, 0, 7); g.fill(); g.stroke(); break;
    }
    case 'beanbag': case 'lgg': {
      g.beginPath(); g.ellipse(0, 0, Math.max(L, wid) / 2, h, 0, 0, 7); g.fill(); g.stroke();
      if (art === 'beanbag') { g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(-L * 0.5, 0); g.lineTo(L * 0.5, 0); g.stroke(); }
      break;
    }
    case 'shotshell': {
      g.fillRect(-L / 2, -h, L, h * 2); g.strokeRect(-L / 2, -h, L, h * 2);
      g.fillStyle = '#c9a43a'; g.fillRect(-L / 2, -h, L * 0.22, h * 2);
      break;
    }
    case 'frag': case 'debris': case 'bolt2': {
      const r = Math.max(L, wid) / 2;
      g.beginPath();
      if (art === 'bolt2') {
        g.fillRect(-L / 2, -h * 0.5, L * 0.8, h); g.beginPath(); g.moveTo(-L / 2 - L * 0.04, -h); g.lineTo(-L / 2 + L * 0.2, -h); g.lineTo(-L / 2 + L * 0.2, h); g.lineTo(-L / 2 - L * 0.04, h); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-L * 0.2 + i * L * 0.1, -h * 0.5); g.lineTo(-L * 0.2 + i * L * 0.1, h * 0.5); g.stroke(); }
        break;
      }
      g.moveTo(r, 0); g.lineTo(r * 0.2, -r * 0.9); g.lineTo(-r, -r * 0.4); g.lineTo(-r * 0.6, r * 0.8); g.lineTo(r * 0.4, r * 0.7); g.closePath(); g.fill();
      break;
    }
    default: {
      const r = Math.max(L, wid) / 2;
      if (art === 'hail') g.globalAlpha *= 0.85;
      drawBall(g, art, r);
    }
  }
  g.restore();
}
function artBox(c, ammo) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  g.clearRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1d2128'); gr.addColorStop(1, '#101216'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const sp = PREP[ammo.id];
  let L = sp.L || sp.m / (sp.rho * Math.PI * sp.d * sp.d / 4), D = sp.d;
  if (ammo.pellets) { L = D = ammo.pellets.mm / 1000; }
  else if (MIN_LD[ammo.art]) L = Math.max(L, D * MIN_LD[ammo.art]);
  const round = ROUND_ART.has(ammo.art);
  let len = w * 0.72, wid = len * D / L;
  if (round) { len = wid = h * 0.5; }
  if (wid > h * 0.42) { const k = h * 0.42 / wid; wid *= k; len *= k; }
  wid = Math.max(wid, 3);
  if (ammo.pellets) { const pa = ammo.pelletArt || 'shotball'; for (let i = 0; i < 5; i++) drawProj(g, pa, w * (0.3 + i * 0.1), h * (0.38 + (i % 2) * 0.24), 0, h * 0.2, h * 0.2); return; }
  drawProj(g, ammo.art, w / 2, h / 2, 0, len, wid);
}

// ------------------------------------------------------------------ map thumbnails
const thumbCache = new Map();
const thumbLayer = document.createElement('canvas'), thumbG = thumbLayer.getContext('2d');
function drawThumb(c, def) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  const tf = fit(def.view, w, h, 3);
  drawScene(g, w, h, tf, def);
  let wld = thumbCache.get(def.id);
  if (!wld) { wld = Phys.compileMap(def); thumbCache.set(def.id, wld); }
  thumbLayer.width = w; thumbLayer.height = h;
  thumbG.clearRect(0, 0, w, h);
  drawWorld(thumbG, tf, wld, () => true, { thumb: true, w, h });
  g.drawImage(thumbLayer, 0, 0);
  const gl = def.goal;
  g.setLineDash([4, 3]); g.strokeStyle = '#ffd23f'; g.lineWidth = 1.2;
  g.strokeRect(SX(tf, gl.x), SY(tf, gl.y + gl.h), gl.w * tf.s, gl.h * tf.s); g.setLineDash([]);

}

export { fit, SX, SY, tile, shade, drawWorld, drawScene, SKY, niceStep, ART_COL, ROUND_ART, SPUN, MIN_LD, artOf, drawProj, artBox, drawThumb, ERASE_KINDS };
