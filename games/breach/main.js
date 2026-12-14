/* BREACH - a 3D armour penetration sandbox. Build a stack of plates (or load one of 100 real targets), pick a round,
   fire, and watch it in slow motion. physics.js decides what happens (2D, in the shot's plane); view3d.js draws it. */
import { createView } from './view3d.js';
import * as SA from './section.js';

const Phys = self.BreachPhys, AMMO = self.BreachAmmo.AMMO, AMMO_CATS = self.BreachAmmo.AMMO_CATS, MAPLIB = self.BreachMaps;
const MAT = Phys.MAT;
const store = Ballpark.store('breach');
const $ = id => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const CATS = ['Everyday', 'Walls & buildings', 'Cars & trucks', 'Armour & shields', 'Military vehicles', 'Vaults & safes', 'Fortifications', 'Nature & water', 'Air & space', 'Weird & wonderful'];
const ROUND_ART = SA.ROUND_ART; // which arts draw as balls: lives in section.js with the other art tables
const DUCT = new Set(['metal', 'polymer', 'fabric', 'composite']);

// ------------------------------------------------------------------ data
const AMMO_BY = Object.create(null), PREP = Object.create(null);
for (const a of AMMO) {
  AMMO_BY[a.id] = a; PREP[a.id] = Phys.prepAmmo(a);
  try { a._pen = Phys.rhaPen(PREP[a.id]); } catch (e) { a._pen = 0; }
  a._E = 0.5 * a.g / 1000 * a.v * a.v;
}
SA.setPrep(PREP);
const MAPS = [], MAP_BY = Object.create(null);
for (const m of MAPLIB.LIST) {
  if (!m || !m.id || MAP_BY[m.id] || !CATS.includes(m.cat)) continue;
  try { Phys.compileMap(m); } catch (e) { console.warn('BREACH: skipped map', m.id, e.message); continue; }
  MAPS.push(m); MAP_BY[m.id] = m;
}
MAPS.sort((a, b) => CATS.indexOf(a.cat) - CATS.indexOf(b.cat));

// ------------------------------------------------------------------ formatting
const fmtLen = Phys.fmtLen;
const sci = x => x.toExponential(x < 1e100 ? 1 : 0).replace('e+', 'e');
const fmtV = v => v < 10 ? `${v.toFixed(1)} m/s` : v < 1e9 ? `${Math.round(v).toLocaleString('en-US')} m/s` : `${sci(v)} m/s`;
const LIGHT = 299792458;
function fmtE(J) {
  if (!isFinite(J) || J <= 0) return '0 J';
  if (J < 10) return `${J.toFixed(1)} J`;
  if (J < 1e4) return `${Math.round(J).toLocaleString('en-US')} J`;
  if (J < 1e6) return `${(J / 1e3).toFixed(J < 1e5 ? 1 : 0)} kJ`;
  if (J < 1e9) return `${(J / 1e6).toFixed(J < 1e8 ? 1 : 0)} MJ`;
  if (J < 1e12) return `${(J / 1e9).toFixed(J < 1e11 ? 1 : 0)} GJ`;
  if (J < 1e15) return `${(J / 1e12).toFixed(J < 1e14 ? 1 : 0)} TJ`;
  if (J < 1e18) return `${(J / 1e15).toFixed(J < 1e17 ? 1 : 0)} PJ`;
  if (J < 1e21) return `${(J / 1e18).toFixed(J < 1e20 ? 1 : 0)} EJ`;
  return `${sci(J)} J`;
}
function fmtMass(g) {
  if (g < 1) return `${(g * 1000).toFixed(0)} mg`;
  if (g < 1000) return `${g < 10 ? +g.toFixed(2) : Math.round(g)} g`;
  if (g < 1e6) return `${+(g / 1000).toFixed(g < 1e4 ? 1 : 0)} kg`;
  return `${+(g / 1e6).toFixed(1)} t`;
}
const fmtRange = r => r < 10 ? `${r.toFixed(1)} m` : r < 1000 ? `${Math.round(r)} m` : `${(r / 1000).toFixed(r < 1e4 ? 2 : 1)} km`;
const fmtMM = mm => mm < 10 ? `${+mm.toFixed(1)} mm` : `${Math.round(mm)} mm`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ammoStats = a => `${fmtV(a.v)} · ${fmtMass(a.g)} · ${fmtE(a._E)}` + (a._pen > 0.0005 ? ` · ${fmtLen(a._pen)} RHA` : '');
const lowerBound = (a, x) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; };

// ------------------------------------------------------------------ plate bench
const BENCH_Y = 1.0;
const STACKS = [
  { id: 'rha50', name: 'Armour steel block', blurb: '50 mm of rolled homogeneous armour, square on.', plates: [{ m: 'rha', t: 50 }] },
  { id: 'glacis', name: 'Sloped glacis', blurb: '80 mm at 60 degrees: 160 mm along the line of fire, and it loves a ricochet.', plates: [{ m: 'rha', t: 80, ang: 60, h: 0.7 }] },
  { id: 'spaced', name: 'Spaced armour', blurb: 'A thin hard plate to break the round, a gap, then the real plate.', plates: [{ m: 'hardplate', t: 8 }, { m: 'rha', t: 40, gap: 300 }] },
  { id: 'rifleplate', name: 'Rifle plate', blurb: 'Silicon carbide on a polyethylene backer, like a level IV body armour insert.', plates: [{ m: 'sic', t: 8, h: 0.32, w: 0.25 }, { m: 'uhmwpe', t: 12, gap: 0, h: 0.32, w: 0.25 }] },
  { id: 'vest', name: 'Soft vest', blurb: 'About 8 mm of aramid: pistol rated, not rifle rated.', plates: [{ m: 'aramid', t: 8, h: 0.4, w: 0.32 }] },
  { id: 'era', name: 'Reactive tile on a hull', blurb: 'An explosive tile at 60 degrees in front of a sloped hull.', plates: [{ m: 'era', t: 30, ang: 60 }, { m: 'rha', t: 60, ang: 60, gap: 120 }] },
  { id: 'carskin', name: 'Car door skins', blurb: 'Two 0.8 mm steel sheets 11 cm apart.', plates: [{ m: 'mild', t: 0.8, h: 0.6, w: 0.8 }, { m: 'mild', t: 0.8, gap: 110, h: 0.6, w: 0.8 }] },
  { id: 'sandwich', name: 'Ceramic sandwich', blurb: 'Steel, a thick alumina core, then steel: a simple composite armour.', plates: [{ m: 'rha', t: 25 }, { m: 'alumina', t: 60, gap: 0 }, { m: 'rha', t: 40, gap: 0 }] },
  { id: 'glass', name: 'Bullet-resistant glass', blurb: '40 mm glass laminate with a polycarbonate spall liner.', plates: [{ m: 'bglass', t: 40, w: 0.6 }, { m: 'pc', t: 6, gap: 0, w: 0.6 }] },
  { id: 'cavity', name: 'Brick cavity wall', blurb: 'Two skins of brick with a 50 mm cavity.', plates: [{ m: 'brick', t: 100, h: 1.2, w: 1.2 }, { m: 'brick', t: 100, gap: 50, h: 1.2, w: 1.2 }] },
  { id: 'concrete', name: 'Reinforced concrete', blurb: '300 mm of reinforced concrete, like a bunker wall.', plates: [{ m: 'rconcrete', t: 300, h: 1.2, w: 1.2 }] },
  { id: 'whipple', name: 'Whipple shield', blurb: 'Spacecraft armour: a thin bumper, a fabric layer, a wall. It shatters what hits it.', plates: [{ m: 'alu', t: 1.5 }, { m: 'nextel', t: 6, gap: 100 }, { m: 'alu', t: 4, gap: 100 }] },
];
const LIM = { t: [0.1, 1500], ang: [-80, 80], gap: [0, 3000], h: [0.05, 3], w: [0.05, 3] };
function normPlate(p) {
  const o = Object.assign({ m: 'rha', t: 20, ang: 0, gap: 50, h: 0.5, w: 0.5 }, p || {});
  if (!MAT[o.m] || MAT[o.m].gas) o.m = 'rha';
  for (const k of Object.keys(LIM)) { const v = +o[k]; o[k] = isFinite(v) ? clamp(v, LIM[k][0], LIM[k][1]) : LIM[k][0]; }
  return o;
}
function normBench(b) {
  const plates = (b && Array.isArray(b.plates) ? b.plates : []).slice(0, 10).map(normPlate);
  if (!plates.length) plates.push(normPlate({ m: 'rha', t: 20 }));
  return { plates };
}
function benchDef(b) {
  const parts = [];
  let x = 0, maxX = 0.05, maxH = 0.3;
  b.plates.forEach((p, i) => {
    if (i) x += p.gap / 1000;
    const t = p.t / 1000, a = p.ang * Math.PI / 180, los = t / Math.cos(a), cx = x + los / 2;
    parts.push({ m: p.m, r: [cx - t / 2, BENCH_Y - p.h / 2, t, p.h], rot: p.ang, t, label: `${MAT[p.m].name} (${fmtMM(p.t)})` });
    x += los;
    maxX = Math.max(maxX, cx + Math.abs(Math.sin(a)) * p.h / 2 + Math.cos(a) * t / 2);
    maxH = Math.max(maxH, p.h);
  });
  const gx = maxX + 0.03, span = Math.max(gx, 0.25);
  return {
    id: 'bench', name: 'Plate bench', cat: 'Plates', scene: 'lab', medium: 'air',
    blurb: `${b.plates.length} plate${b.plates.length > 1 ? 's' : ''}, ${fmtMM(b.plates.reduce((s, p) => s + p.t, 0))} of material`,
    fact: 'Armour engineers quote the ballistic limit: the slowest impact that still gets through. Sloping a plate makes the path longer and makes ricochets likely.',
    view: [-0.3 - span * 0.35, BENCH_Y - maxH / 2 - 0.12, gx + 0.35 + span * 0.15, BENCH_Y + maxH / 2 + 0.12],
    aim: [0, BENCH_Y, 0], goal: { x: gx, y: BENCH_Y - 3, w: 3, h: 6, label: 'Behind the armour' }, parts, range: 10, ammo: 'p9',
  };
}
function flat(list, out) { for (const x of list) { if (!x) continue; if (Array.isArray(x)) flat(x, out); else out.push(x); } return out; }
// ---- part editor: layers, and making them thicker or thinner
// a layer = consecutive parts with the same label and material (an arch built from 12 rings is one layer)
function layersOf(raw) {
  const out = [];
  raw.forEach((r, i) => {
    const L = out[out.length - 1];
    if (L && L.label === (r.label || '') && L.m === r.m && !!L.ghost === !!r.ghost) L.idx.push(i);
    else out.push({ idx: [i], label: r.label || '', m: r.m, ghost: !!r.ghost });
  });
  return out;
}
const polyOfRaw = r => r.poly ? r.poly.map(q => [q[0], q[1]]) : r.r ? Phys.rectPoly(r.r, r.rot) : r.c ? Phys.circlePoly(r.c[0], r.c[1], r.c[2], r.n) : null;
function arcPoly(cx, cy, r0, r1, a0, a1, n) {
  const D = Math.PI / 180, pts = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * D; pts.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); }
  for (let i = n; i >= 0; i--) { const a = (a0 + (a1 - a0) * i / n) * D; pts.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]); }
  return pts;
}
// "Sand cushion (1 m)" -> "Sand cushion (1.25 m)" when the number is this layer's thickness
function relabel(label, T, f) {
  return label.replace(/(\d+(?:\.\d+)?)\s*(mm|cm|m)\b/, (all, num, u) => {
    const v = +num * (u === 'mm' ? 1e-3 : u === 'cm' ? 1e-2 : 1);
    if (Math.abs(v - T) > T * 0.35) return all;
    const nv = v * f, txt = u === 'mm' ? +(nv * 1e3).toFixed(nv < 0.01 ? 1 : 0) : u === 'cm' ? +(nv * 100).toFixed(nv < 0.1 ? 1 : 0) : +nv.toFixed(nv < 10 ? 2 : 1);
    return txt + ' ' + u;
  });
}
// thickness of a layer (m), along its own thin direction
function layerInfo(raw, L) {
  const r0 = raw[L.idx[0]];
  if (L.ghost) return { kind: 'fill' };
  if (r0.arc) { let R0 = Infinity, R1 = -Infinity; for (const i of L.idx) { const a = raw[i].arc; if (!a) return null; R0 = Math.min(R0, a[2]); R1 = Math.max(R1, a[3]); } return { kind: 'arc', c: [r0.arc[0], r0.arc[1]], R0, R1, T: R1 - R0 }; }
  if (r0.c && L.idx.length === 1) return { kind: 'circle', T: r0.c[2] * 2 };
  const polys = L.idx.map(i => polyOfRaw(raw[i]));
  if (polys.some(P => !P)) return null;
  // flat plates and slabs (four-sided, all parallel, stacked one on the next): scale the stack along its normal
  const dirs = polys.map(quadDir);
  if (dirs.every(d => d && Math.abs(d[0] * dirs[0][1] - d[1] * dirs[0][0]) < 0.035)) {
    const [ux, uy] = dirs[0], nx = -uy, ny = ux;
    let s0 = Infinity, s1 = -Infinity, u0 = Infinity, u1 = -Infinity, sum = 0;
    for (const P of polys) {
      let a = Infinity, b = -Infinity;
      for (const q of P) { const s = q[0] * nx + q[1] * ny, u = q[0] * ux + q[1] * uy; a = Math.min(a, s); b = Math.max(b, s); u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
      s0 = Math.min(s0, a); s1 = Math.max(s1, b); sum += b - a;
    }
    if (polys.length === 1 || Math.abs(sum - (s1 - s0)) < 0.05 * (s1 - s0)) return { kind: 'poly', n: [nx, ny], u: [ux, uy], s0, s1, u0, u1, T: s1 - s0 };
  }
  // anything else (curved shells, blocks side by side, logs): each piece thickens on its own
  return { kind: 'each', T: polys.reduce((a, P) => a + polyThick(P), 0) / polys.length };
}
// long-edge direction of a parallelogram (else null)
function quadDir(P) {
  if (P.length !== 4) return null;
  const e = i => [P[(i + 1) % 4][0] - P[i][0], P[(i + 1) % 4][1] - P[i][1]];
  const a = e(0), b = e(1), c = e(2), d = e(3), cr = (p, q) => Math.abs(p[0] * q[1] - p[1] * q[0]) / (Math.hypot(...p) * Math.hypot(...q) || 1);
  if (cr(a, c) > 0.035 || cr(b, d) > 0.035) return null;
  const v = Math.hypot(...a) >= Math.hypot(...b) ? a : b, l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l];
}
function polyThick(P) {
  let A = 0, per = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; A += a[0] * b[1] - b[0] * a[1]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]); }
  return Math.min(x1 - x0, y1 - y0, Math.abs(A) / per);
}
// the direction a solid shape is thinnest in (minor axis of its outline) and its extent along a direction
function minorAxis(P) {
  let cx = 0, cy = 0; for (const q of P) { cx += q[0]; cy += q[1]; } cx /= P.length; cy /= P.length;
  let xx = 0, yy = 0, xy = 0; for (const q of P) { const dx = q[0] - cx, dy = q[1] - cy; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2; // major axis angle + 90 degrees
  return [Math.cos(a), Math.sin(a)];
}
function extentAlong(P, ax) { let a = Infinity, b = -Infinity; for (const q of P) { const s = q[0] * ax[0] + q[1] * ax[1]; a = Math.min(a, s); b = Math.max(b, s); } return [a, b]; }
// a thin curved strip (a helmet shell, a skillet wall) rather than a solid lump?
function isStrip(P) { const [a, b] = extentAlong(P, minorAxis(P)); return polyThick(P) < 0.2 * (b - a); }
// thicken one polygon: every vertex on the side away from the goal moves out across the material by (f-1) x the
// local thickness there; the goal side stays put. Returns the new polygon and each vertex's move.
function offsetPoly(P, f, gx, gy) {
  const n = P.length; let A = 0;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }
  const sg = A >= 0 ? 1 : -1, out = [], mv = [];
  for (let k = 0; k < n; k++) {
    const v = P[k]; let best = Infinity, bq = null;
    for (let j = 0; j < n; j++) {
      if (j === k || j === (k - 1 + n) % n) continue;
      const a = P[j], b = P[(j + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey;
      if (L2 < 1e-18) continue;
      const t = ((v[0] - a[0]) * ex + (v[1] - a[1]) * ey) / L2;
      if (t < -0.05 || t > 1.05) continue;
      const tc = Math.min(1, Math.max(0, t)), qx = a[0] + ex * tc, qy = a[1] + ey * tc, dx = v[0] - qx, dy = v[1] - qy, d = Math.hypot(dx, dy);
      if (d < 1e-9) continue;
      const L = Math.sqrt(L2), nox = sg * ey / L, noy = -sg * ex / L; // outward normal of that edge
      if (nox * dx + noy * dy >= 0) continue; // v is not across the material from it
      if (d < best) { best = d; bq = [qx, qy]; }
    }
    if (bq && Math.hypot(v[0] - gx, v[1] - gy) > Math.hypot(bq[0] - gx, bq[1] - gy)) {
      const dx = (v[0] - bq[0]) * (f - 1), dy = (v[1] - bq[1]) * (f - 1);
      out.push([v[0] + dx, v[1] + dy]); mv.push([dx, dy]);
    } else { out.push([v[0], v[1]]); mv.push(null); }
  }
  return { poly: out, mv };
}
// rebuild raw parts with layer L scaled by f; layers further from the goal move out so the stack stays tight
function thicken(raw, L, f, goal, aim) {
  const info = layerInfo(raw, L); if (!info) return;
  const gx = goal ? goal.x + goal.w / 2 : 0, gy = goal ? goal.y + goal.h / 2 : 0, inL = new Set(L.idx);
  if (info.kind === 'fill') { for (const i of L.idx) raw[i] = Object.assign({}, raw[i], { fillMul: (raw[i].fillMul || 1) * f }); return; }
  const re = r => Object.assign({}, r, { label: relabel(r.label || '', info.T, f) });
  if (info.kind === 'circle') { const r = raw[L.idx[0]]; raw[L.idx[0]] = Object.assign(re(r), { c: [r.c[0], r.c[1], r.c[2] * f] }, r.t ? { t: r.t * f } : {}); return; }
  if (info.kind === 'arc') {
    const [cx, cy] = info.c, out = Math.hypot(gx - cx, gy - cy) < (info.R0 + info.R1) / 2; // goal inside the arch: grow outward
    const A = out ? info.R0 : info.R1, d = (f - 1) * info.T * (out ? 1 : -1);
    const mapR = r => A + (r - A) * f;
    for (const i of L.idx) {
      const r = raw[i], a = r.arc, n = (polyOfRaw(r).length / 2) - 1, r0 = mapR(a[2]), r1 = mapR(a[3]);
      const lo = Math.min(r0, r1), hi = Math.max(r0, r1);
      raw[i] = Object.assign(re(r), { poly: arcPoly(cx, cy, lo, hi, a[4], a[5], n), arc: [cx, cy, lo, hi, a[4], a[5]], r: undefined, c: undefined }, r.t ? { t: r.t * f } : {});
    }
    raw.forEach((r, i) => {
      if (inL.has(i) || !r.arc || Math.abs(r.arc[0] - cx) > 1e-6 || Math.abs(r.arc[1] - cy) > 1e-6) return;
      const a = r.arc, beyond = out ? a[2] >= info.R1 - 1e-6 : a[3] <= info.R0 + 1e-6;
      if (!beyond) return;
      const n = (polyOfRaw(r).length / 2) - 1, r0 = Math.max(0.001, a[2] + d), r1 = Math.max(0.002, a[3] + d);
      raw[i] = Object.assign({}, r, { poly: arcPoly(cx, cy, r0, r1, a[4], a[5], n), arc: [cx, cy, r0, r1, a[4], a[5]], r: undefined, c: undefined });
    });
    return;
  }
  if (info.kind === 'each') {
    const moved = [];
    for (const i of L.idx) {
      const r = raw[i];
      if (r.c) { raw[i] = Object.assign(re(r), { c: [r.c[0], r.c[1], r.c[2] * f] }, r.t ? { t: r.t * f } : {}); continue; }
      const P = polyOfRaw(r);
      let o;
      if (isStrip(P)) o = offsetPoly(P, f, gx, gy);
      else {
        // a solid lump: stretch it across its thinnest direction, keeping the goal side (else the far side from the shooter)
        const ax = minorAxis(P), [a, b] = extentAlong(P, ax), gs = gx * ax[0] + gy * ax[1];
        let plus = gs > (a + b) / 2;
        if (gs > a && gs < b && aim) plus = (aim[0] - Math.cos(aim[2] * Math.PI / 180)) * ax[0] + (aim[1] - Math.sin(aim[2] * Math.PI / 180)) * ax[1] < (a + b) / 2;
        const A = plus ? b : a;
        o = { poly: [], mv: [] };
        for (const q of P) { const sq = q[0] * ax[0] + q[1] * ax[1], d = (A + (sq - A) * f) - sq; o.poly.push([q[0] + ax[0] * d, q[1] + ax[1] * d]); o.mv.push(Math.abs(d) > 1e-12 ? [ax[0] * d, ax[1] * d] : null); }
      }
      raw[i] = Object.assign(re(r), { poly: o.poly, r: undefined, rot: undefined, c: undefined }, r.t ? { t: r.t * f } : {});
      P.forEach((q, k) => moved.push({ x: q[0], y: q[1], m: o.mv[k] }));
    }
    // whatever sits on the outside of it moves out with the face beneath (a few rings deep)
    const reach = info.T * Math.max(1.5, Math.abs(f - 1) * 2) + 1e-4, done = new Set(L.idx);
    for (let pass = 0; pass < 4 && moved.length; pass++) {
      const add = [];
      raw.forEach((r, i) => {
        if (done.has(i) || r.bg || r.c) return;
        const P = polyOfRaw(r); if (!P) return;
        const near = P.map(q => { let b = null, bd = Infinity; for (const m of moved) { const d = Math.hypot(q[0] - m.x, q[1] - m.y); if (d < bd) { bd = d; b = m; } } return { b, bd }; });
        if (!near.every(o => o.b && o.b.m && o.bd < reach) || !P.every((q, k) => Math.hypot(q[0] - gx, q[1] - gy) >= Math.hypot(near[k].b.x - gx, near[k].b.y - gy) - 1e-6)) return;
        const Q = P.map((q, k) => [q[0] + near[k].b.m[0], q[1] + near[k].b.m[1]]);
        raw[i] = Object.assign({}, r, { poly: Q, r: undefined, rot: undefined, c: undefined, arc: undefined });
        done.add(i); P.forEach((q, k) => add.push({ x: q[0], y: q[1], m: near[k].b.m }));
      });
      moved.push(...add);
      if (!add.length) break;
    }
    return;
  }
  // flat or sloped layer: scale along its normal, keeping the face toward the goal where it is (or, when the goal
  // is inside the layer's span, keeping the face away from the shooter)
  const [nx, ny] = info.n, gs = gx * nx + gy * ny;
  let towardPlus = gs > (info.s0 + info.s1) / 2;
  if (gs > info.s0 && gs < info.s1 && aim) { const sx = aim[0] - Math.cos(aim[2] * Math.PI / 180), sy = aim[1] - Math.sin(aim[2] * Math.PI / 180); towardPlus = sx * nx + sy * ny < (info.s0 + info.s1) / 2; }
  const A = towardPlus ? info.s1 : info.s0, d = (f - 1) * info.T * (towardPlus ? -1 : 1);
  for (const i of L.idx) {
    const r = raw[i], P = polyOfRaw(r);
    const Q = P.map(q => { const s = q[0] * nx + q[1] * ny, ns = A + (s - A) * f; return [q[0] + nx * (ns - s), q[1] + ny * (ns - s)]; });
    raw[i] = Object.assign(re(r), { poly: Q, r: undefined, rot: undefined, c: undefined }, r.t ? { t: r.t * f } : {});
  }
  const eps = info.T * 0.02 + 1e-6, [ux, uy] = info.u;
  raw.forEach((r, i) => {
    if (inL.has(i) || r.bg) return;
    const P = polyOfRaw(r); if (!P) return;
    let lo = Infinity, hi = -Infinity, ulo = Infinity, uhi = -Infinity;
    for (const q of P) { const s = q[0] * nx + q[1] * ny, u = q[0] * ux + q[1] * uy; lo = Math.min(lo, s); hi = Math.max(hi, s); ulo = Math.min(ulo, u); uhi = Math.max(uhi, u); }
    const beyond = towardPlus ? hi <= info.s0 + eps : lo >= info.s1 - eps;
    const overlap = uhi > info.u0 + eps && ulo < info.u1 - eps;
    if (!beyond || !overlap) return;
    raw[i] = Object.assign({}, r, { poly: P.map(q => [q[0] + nx * d, q[1] + ny * d]), r: undefined, rot: undefined, c: undefined, arc: undefined });
  });
}
function presetDef(def, ed) {
  const raw = flat(def.parts || [], []).slice(), parts = [], idx = [];
  // thickness first (geometry), on the original layers
  let grew = false;
  for (const L of layersOf(raw)) { const e = ed && ed[L.idx[0]]; if (e && e.t && Math.abs(e.t - 1) > 1e-6) { thicken(raw, L, e.t, def.goal, def.aim); grew = true; } }
  raw.forEach((r, i) => { const e = ed && ed[i]; if (e && e.del) return; parts.push(e && e.m ? Object.assign({}, r, { m: e.m }) : r); idx.push(i); });
  let view = def.view;
  if (grew && view) {
    // make room if a layer grew past the edge of the picture
    let b = view.slice();
    for (const r of parts) { if (r.bg) continue; const P = polyOfRaw(r); if (!P) continue; for (const q of P) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); } }
    const m = Math.hypot(b[2] - b[0], b[3] - b[1]) * 0.03;
    if (b[0] < view[0] || b[1] < view[1] || b[2] > view[2] || b[3] > view[3]) view = [Math.min(view[0], b[0] - m), Math.min(view[1], b[1] - m), Math.max(view[2], b[2] + m), Math.max(view[3], b[3] + m)];
  }
  return { def: Object.assign({}, def, { parts, view }), idx };
}

// ------------------------------------------------------------------ state
// the laser's state (its code is at the end of the file)
const LZ = { on: false, mode: 1, T: 3000, w: 0.02, beam: false, key: false, cx: 0, cy: 0, pid: null, touches: 0, snd: null };
let lasBusy = false, lasSlow = false, slowT = 0;
const st = {
  mode: 'sandbox', src: 'bench', preset: null, map: null, world: null, rawIdx: null, edits: {},
  bench: normBench(store.get('bench', { plates: STACKS[0].plates })),
  ammo: null, range: 10, aim: [0, 0, 0], aimZ: 0, res: null, play: null, lastRes: null,
  vSet: null, muted: !!store.get('muted', false), cut: { bench: !!store.get('cutB', false), preset: store.get('cutP', true) !== false }, dress: store.get('dress', true) !== false, bcam: false, daily: null,
};
const stats = Object.assign({ shots: 0, breached: [], held: [] }, store.get('stats', {}));
const TC = st.tc = { auto: store.get('tAuto', true) !== false, F: clamp(+store.get('tF', 1e4) || 1e4, 1, 1e12), paused: false };
const clk = { t0: null, t: 0 }; // the clock on the time bar: seconds of real time, counted from the first impact

// the round as fired: its real stats, or the same round at the speed the player typed
let prepMemo = null;
function prep() {
  const p = PREP[st.ammo.id];
  if (!st.vSet || st.mode !== 'sandbox') return p;
  if (!prepMemo || prepMemo.id !== p.id || prepMemo.v !== st.vSet) prepMemo = Object.assign({}, p, { v: st.vSet });
  return prepMemo;
}

// ------------------------------------------------------------------ 3D view
const V = createView($('gl'));
if (!V) $('glFail').hidden = false;

// shot-plane bookkeeping: damage carries the depth z it happened at; a shot only "sees" damage near its own z
function prepZ(z, D) {
  const saved = [];
  for (const p of st.world.parts) {
    saved.push({ p, ghost: p.ghost, holes: p.holes, chans: p.chans, cracks: p.cracks, marks: p.marks, heat: p.heat });
    if (st.src === 'bench') { const pl = st.bench.plates[p.i]; if (pl && Math.abs(z) > pl.w / 2) p.ghost = true; }
    const near = it => it.z == null || Math.abs(it.z - z) <= (it.r || 0) + D;
    p.holes = p.holes.filter(near); p.chans = p.chans.filter(near); p.cracks = p.cracks.filter(near); p.marks = p.marks.filter(near); p.heat = (p.heat || []).filter(near);
  }
  return saved;
}
function unprepZ(saved) {
  const fresh = [];
  for (const s of saved) {
    const p = s.p;
    for (const k of ['holes', 'chans', 'cracks', 'marks', 'heat']) {
      const nw = p[k].filter(it => !('z' in it));
      for (const it of nw) fresh.push({ p, k, it });
      p[k] = s[k].concat(nw);
    }
    p.ghost = s.ghost;
  }
  return fresh;
}
function withZ(z, fn) { const s = prepZ(z, 0.002); try { return fn(); } finally { unprepZ(s); } }

// depth of every track: the main round and jet fly in the shot plane, pellets and fragments spread out of it
function zAtIdx(tr, i, f) { const c = tr._cum; if (!c) return tr._z0 || 0; const s = c[i] + (f && i + 1 < c.length ? (c[i + 1] - c[i]) * f : 0); return tr._z0 + tr._zs * s; }
function nearestIdx(tr, x, y) { let bi = 0, bd = Infinity; const p = tr.pts; for (let i = 0; i < p.length; i++) { const d = (p[i].x - x) ** 2 + (p[i].y - y) ** 2; if (d < bd) { bd = d; bi = i; } } return [bi, bd]; }
function zAtPoint(tr, x, y) { return zAtIdx(tr, nearestIdx(tr, x, y)[0]); }
function tagShot(res, z, fresh) {
  const R = Phys.rng(`z|${st.map.id}|${res.shot}|${z.toFixed(4)}`);
  const byId = new Map(res.tracks.map(t => [t.id, t]));
  for (const tr of res.tracks) {
    const c = [0]; for (let i = 1; i < tr.pts.length; i++) c.push(c[i - 1] + Math.hypot(tr.pts[i].x - tr.pts[i - 1].x, tr.pts[i].y - tr.pts[i - 1].y));
    tr._cum = c; tr._z0 = z; tr._shot = res.shot;
    tr._zs = tr.role === 'main' || tr.role === 'jet' ? 0 : tr.role === 'pellet' ? (R() - 0.5) * 0.09 : tr.role === 'frag' ? (R() - 0.5) * 1.5 : (R() - 0.5) * 0.75;
  }
  for (const tr of res.tracks) {
    if (tr.role !== 'debris' || !tr.pts.length) continue;
    const p0 = tr.pts[0]; let bz = z, bd = Infinity;
    for (const o of res.tracks) {
      if (o === tr || o.role === 'debris' || !o.pts.length) continue;
      const [i, d] = nearestIdx(o, p0.x, p0.y);
      if (d < bd) { bd = d; bz = zAtIdx(o, i); }
    }
    tr._z0 = bz;
  }
  // depth of the new damage
  const newChans = fresh.filter(f => f.k === 'chans');
  for (const f of newChans) {
    const c = f.it, tr = byId.get(c.track);
    c.z = tr ? zAtPoint(tr, c.x0, c.y0) : z;
    const dx = c.x1 - c.x0, dy = c.y1 - c.y0, l = Math.hypot(dx, dy) || 1, e = Math.max(1e-5, c.r * 0.05);
    c.exit = !Phys.pip(f.p.poly, c.x1 + dx / l * e, c.y1 + dy / l * e);
  }
  for (const f of fresh) {
    if (f.k === 'chans') continue;
    let bz = z, bd = Infinity;
    for (const g of newChans) {
      if (g.p !== f.p) continue;
      const c = g.it, d = Math.min(Math.hypot(f.it.x - c.x0, f.it.y - c.y0), Math.hypot(f.it.x - c.x1, f.it.y - c.y1));
      if (d < bd && d < c.r * 4 + (f.it.r || 0)) { bd = d; bz = c.z; }
    }
    f.it.z = bz;
  }
  // dished plates and petals (bench plates only)
  if (st.src !== 'bench') return;
  for (const tr of res.tracks) {
    if (tr.role !== 'main' && tr.role !== 'pellet') continue;
    for (const L of tr.layers) {
      const p = L.part; if (!p || !p.dents || !DUCT.has(p.m.kind)) continue;
      const pl = st.bench.plates[p.i]; if (!pl) continue;
      const x1 = L.x1 != null ? L.x1 : L.x0, y1 = L.y1 != null ? L.y1 : L.y0, len = Math.hypot(x1 - L.x0, y1 - L.y0);
      let dx, dy;
      if (len > 1e-7) { dx = (x1 - L.x0) / len; dy = (y1 - L.y0) / len; }
      else { const q = tr.pts[Math.min(tr.pts.length - 1, lowerBound(tr.pts.map(p2 => p2.t), L.t0))]; dx = Math.cos(q.a); dy = Math.sin(q.a); }
      const D = L.D || tr.D0, t = p.thick, E = Math.max(0, L.eIn - (L.eOut != null ? L.eOut : 0)), sig = Math.max(p.m.Rt, 5e7) / 4;
      const thin = t < 1.5 * D;
      let Rr, amp;
      // near the ballistic limit a thin plate dishes wide; far above it the damage stays local around the hole
      const f = L.end === 'exit' && L.vIn > 0 ? clamp(1 - (L.vOut || 0) / L.vIn, 0, 1) : 1;
      if (thin) { Rr = clamp(D * (1.3 + 2 * t / D) * (1 + 2.2 * f), 1.6 * D, 0.45 * Math.min(pl.h, pl.w)); amp = Math.min(Math.sqrt(E / (Math.PI * sig * t)) * (0.25 + 0.75 * f), 0.3 * Rr, 8 * t + 0.5 * D); }
      else { Rr = clamp(3 * D, D, 0.4 * Math.min(pl.h, pl.w)); amp = Math.min(0.2 * t, 0.7 * D) * (L.end === 'exit' ? 1 : 0.35); }
      if (p.m.kind === 'fabric') amp = Math.min(amp * 2, 0.5 * Rr);
      if (!(amp > 1e-5)) continue;
      const zz = zAtPoint(tr, L.x0, L.y0);
      p.dents.push({ x: (L.x0 + x1) / 2, y: (L.y0 + y1) / 2, z: zz, dx, dy, R: Rr, amp, t0: L.t0, t1: L.t1 != null ? L.t1 : L.t0 + 1e-6, shot: res.shot });
      let cr = D / 2;
      for (const c of p.chans) if (c.shot === res.shot && c.track === tr.id) { c.ext = Math.max(c.ext || 0, amp * 1.25); cr = c.r; }
      if (L.end === 'exit' && thin && t < 0.9 * D && (p.m.kind === 'metal' || p.m.kind === 'polymer' || p.m.kind === 'composite')) {
        p.petals.push({ x: x1, y: y1, z: zz, dx, dy, r: cr, len: clamp(D * 0.55 + t * 4, D * 0.4, D * 1.4), n: (tr.spec.sharp || 0) > 0.5 ? 4 : 5 + (res.shot % 2), t: L.t1, shot: res.shot, seed: res.shot * 131 + p.i * 7 + tr.id, push: amp * 0.9 });
      }
    }
  }
}

// ------------------------------------------------------------------ target loading
function depthFor(view) { return clamp((view[2] - view[0]) * 0.5, 0.06, 5); }
function zRange() { return st.src === 'bench' ? Math.max(...st.bench.plates.map(p => p.w)) / 2 * 0.96 : depthFor(st.map.view) * 0.42; }
function loadTarget(o) {
  o = o || {};
  if (st.src === 'bench') { st.map = benchDef(st.bench); st.rawIdx = null; }
  else { const r = presetDef(st.preset, st.edits); st.map = r.def; st.rawIdx = r.idx; }
  st.world = Phys.compileMap(st.map);
  for (const p of st.world.parts) { p.dents = []; p.petals = []; }
  if (!o.keepAim) { st.aim = st.map.aim.slice(); st.aimZ = 0; }
  else {
    const Vw = st.map.view; st.aim[0] = clamp(st.aim[0], Vw[0], Vw[2]); st.aim[1] = clamp(st.aim[1], Vw[1], Vw[3]);
    const zr = zRange(); st.aimZ = clamp(st.aimZ, -zr, zr);
  }
  if (st.src === 'bench' && !o.keepAim) st.aim[0] = 0;
  st.lastRes = null; st.res = null; st.round = null; st.play = null; limitTok++;
  if (V) {
    V.setDress(st.dress);
    V.setTarget({ edited: st.src === 'preset' && Object.keys(st.edits).length > 0, world: st.world, def: st.map, src: st.src, plates: st.bench.plates, depth: st.src === 'bench' ? 1 : depthFor(st.map.view), floorY: st.src === 'bench' ? 0 : st.map.view[1], scene: st.map.scene, vacuum: st.world.vac });
    V.setCut(st.cut[st.src === 'bench' ? 'bench' : 'preset'], st.aimZ);
    if (!o.keepCam) V.view('default', null, true);
    if (st.bcam) { V.bulletCam(true, roundSize().Lr); bcamK = ''; }
  }
  $('results').hidden = true; $('pop').hidden = true;
  syncTargetUI();
  syncRange(); setButtons(); refresh();
}
function setPreset(id) {
  st.src = 'preset'; st.preset = MAP_BY[id] || MAPS[0]; st.edits = {};
  if (st.mode === 'sandbox') { store.set('src', 'preset'); store.set('map', st.preset.id); }
  st.range = st.preset.range || (st.ammo && st.ammo.range) || 10;
  loadTarget();
}
function setBench(plates) {
  st.src = 'bench';
  if (plates) st.bench = normBench({ plates });
  store.set('bench', st.bench); store.set('src', 'bench');
  loadTarget();
}
function setAmmo(id) {
  const a = AMMO_BY[id] || AMMO_BY.p9;
  st.ammo = a; st.vSet = null;
  $('ammoName').textContent = a.name; $('ammoCat').textContent = a.cat; $('ammoStats').textContent = ammoStats(a);
  SA.artBox($('ammoArt'), a);
  if (st.mode === 'sandbox') store.set('ammo', a.id);
  const rmax = rangeMax(a);
  if (st.range > rmax) st.range = rmax;
  syncRange(); updateAim();
}

// ------------------------------------------------------------------ target UI (picker button, plate list, part inspector)
const MAT_GROUPS = [
  ['Armour and steel', ['rha', 'hardplate', 'ar500', 'fh', 'plate', 'hy80', 'hsla', 'mild', 'castiron']],
  ['Light and exotic metals', ['alu', 'al5083', 'castal', 'ti', 'copper', 'lead', 'gold', 'tungsten', 'du']],
  ['Ceramics', ['alumina', 'sic', 'b4c']],
  ['Reactive', ['era', 'era5']],
  ['Glass and plastics', ['glass', 'tglass', 'lglass', 'bglass', 'pc', 'acrylic', 'plastic', 'rubber', 'ice']],
  ['Fibres and composites', ['aramid', 'aramidc', 'uhmwpe', 'zylon', 'nextel', 'cfrp', 'honeycomb', 'ablator', 'leather', 'linen']],
  ['Concrete and stone', ['concrete', 'rconcrete', 'hsconcrete', 'uhpc', 'brick', 'cmu', 'granite', 'limestone', 'sandstone', 'asphalt']],
  ['Wood and paper', ['oak', 'pine', 'plywood', 'drywall', 'paper', 'cardboard']],
  ['Soft and loose', ['gel', 'clay', 'foam', 'water', 'sand', 'soil', 'gravel', 'snow', 'electronics', 'battery']],
];
const MAT_OPTIONS = (() => {
  const seen = new Set(); let h = '';
  for (const [g, ids] of MAT_GROUPS) {
    const ok = ids.filter(id => MAT[id] && !MAT[id].gas);
    if (!ok.length) continue;
    h += `<optgroup label="${esc(g)}">` + ok.map(id => { seen.add(id); return `<option value="${id}">${esc(MAT[id].name)}</option>`; }).join('') + '</optgroup>';
  }
  const rest = Object.keys(MAT).filter(id => !seen.has(id) && !MAT[id].gas);
  if (rest.length) h += '<optgroup label="Other">' + rest.map(id => `<option value="${id}">${esc(MAT[id].name)}</option>`).join('') + '</optgroup>';
  return h;
})();

function thumb(c, def, goal) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  const tf = SA.fit(def.view, w, h, 3);
  SA.drawScene(g, w, h, tf, def);
  const lay = document.createElement('canvas'); lay.width = w; lay.height = h;
  SA.drawWorld(lay.getContext('2d'), tf, Phys.compileMap(def), () => true, { thumb: true, w, h });
  g.drawImage(lay, 0, 0);
  if (goal && def.goal) { const gl = def.goal; g.setLineDash([4, 3]); g.strokeStyle = '#ffd23f'; g.lineWidth = 1.2; g.strokeRect(SA.SX(tf, gl.x), SA.SY(tf, gl.y + gl.h), gl.w * tf.s, gl.h * tf.s); g.setLineDash([]); }
}
function syncTargetUI() {
  const bench = st.src === 'bench';
  $('mapName').textContent = bench ? 'Plate bench' : st.preset.name;
  $('mapCat').textContent = bench ? `PLATES · ${st.bench.plates.length}` : st.preset.cat;
  $('where').innerHTML = bench ? `<b>Plate bench</b> · ${esc(st.map.blurb)}` : `<b>${esc(st.preset.name)}</b> · ${esc(st.preset.blurb)}`;
  thumb($('mapThumb'), st.map, !bench);
  $('bench').hidden = !bench || st.mode !== 'sandbox';
  $('inspect').hidden = bench || st.mode !== 'sandbox';
  if (bench) renderPlates(); else { $('inspSum').textContent = Object.keys(st.edits).length ? '(edited)' : ''; if ($('inspect').open) renderParts(); }
  const cb = $('cutBtn'), on = st.cut[bench ? 'bench' : 'preset'];
  cb.classList.toggle('on', on); cb.setAttribute('aria-pressed', on ? 'true' : 'false');
  // the Scene toggle: only for targets that have a diorama (and not while their parts are edited)
  const db = $('dioBtn'), canD = !!(V && !bench && V.hasDress(st.preset.id));
  db.hidden = !canD; db.disabled = canD && Object.keys(st.edits).length > 0;
  db.classList.toggle('on', st.dress); db.setAttribute('aria-pressed', st.dress ? 'true' : 'false');
  db.title = db.disabled ? 'The scene is off while parts are edited' : 'Show the whole place around the target';
}
function renderPlates() {
  const ol = $('plates'), P = st.bench.plates;
  const total = P.reduce((s, p) => s + p.t, 0), los = P.reduce((s, p) => s + p.t / Math.cos(p.ang * Math.PI / 180), 0);
  const area = P.reduce((s, p) => s + MAT[p.m].rho * p.t / 1000, 0);
  $('benchSum').textContent = `${fmtMM(total)} · line of fire ${fmtMM(los)} · ${Math.round(area).toLocaleString('en-US')} kg/m²`;
  ol.innerHTML = P.map((p, i) => `
    <li class="plate" data-i="${i}">
      <div class="pl-top">
        <span class="pl-n">${i + 1}</span><i class="sw" style="background:${MAT[p.m].color || '#888'}"></i>
        <select class="pl-mat" aria-label="Plate ${i + 1} material">${MAT_OPTIONS}</select>
        <button class="mini ic" type="button" data-act="up" aria-label="Move plate ${i + 1} towards the gun"${i ? '' : ' disabled'}><span class="chv up"></span></button>
        <button class="mini ic" type="button" data-act="down" aria-label="Move plate ${i + 1} away from the gun"${i < P.length - 1 ? '' : ' disabled'}><span class="chv dn"></span></button>
        <button class="mini" type="button" data-act="dup" aria-label="Copy plate ${i + 1}"${P.length >= 10 ? ' disabled' : ''}>Copy</button>
        <button class="mini ic" type="button" data-act="del" aria-label="Remove plate ${i + 1}"${P.length > 1 ? '' : ' disabled'}>x</button>
      </div>
      <div class="pl-grid">
        <label><span>Thick</span><input type="number" inputmode="decimal" data-k="t" min="0.1" max="1500" step="any" value="${+p.t.toFixed(2)}"><em>mm</em></label>
        <label><span>Angle</span><input type="number" inputmode="numeric" data-k="ang" min="-80" max="80" step="5" value="${Math.round(p.ang)}"><em>deg</em></label>
        <label${i ? '' : ' class="off"'}><span>Gap</span><input type="number" inputmode="numeric" data-k="gap" min="0" max="3000" step="10" value="${Math.round(p.gap)}"${i ? '' : ' disabled'}><em>mm</em></label>
        <label><span>Height</span><input type="number" inputmode="decimal" data-k="h" min="0.05" max="3" step="0.05" value="${+p.h.toFixed(2)}"><em>m</em></label>
        <label><span>Width</span><input type="number" inputmode="decimal" data-k="w" min="0.05" max="3" step="0.05" value="${+p.w.toFixed(2)}"><em>m</em></label>
      </div>
    </li>`).join('');
  ol.querySelectorAll('.pl-mat').forEach((s, i) => { s.value = P[i].m; });
  $('addPlate').disabled = P.length >= 10;
}
let benchTimer = 0;
function benchChanged(now) {
  clearTimeout(benchTimer);
  const go = () => {
    store.set('bench', st.bench); store.set('benchCustom', st.bench);
    loadTarget({ keepAim: true, keepCam: true });
  };
  if (now) go(); else benchTimer = setTimeout(go, 260);
}
$('plates').addEventListener('input', e => {
  const el = e.target, li = el.closest('.plate'); if (!li || st.play) return;
  const p = st.bench.plates[+li.dataset.i];
  if (el.classList.contains('pl-mat')) { p.m = el.value; li.querySelector('.sw').style.background = MAT[p.m].color || '#888'; benchChanged(true); return; }
  const k = el.dataset.k; if (!k) return;
  const v = parseFloat(el.value); if (!isFinite(v)) return;
  p[k] = clamp(v, LIM[k][0], LIM[k][1]);
  benchChanged(false);
});
$('plates').addEventListener('change', e => {
  const el = e.target; if (!el.dataset || !el.dataset.k) return;
  const li = el.closest('.plate'), p = st.bench.plates[+li.dataset.i];
  el.value = el.dataset.k === 't' ? +p.t.toFixed(2) : el.dataset.k === 'ang' || el.dataset.k === 'gap' ? Math.round(p[el.dataset.k]) : +p[el.dataset.k].toFixed(2);
});
$('plates').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b || st.play) return;
  const i = +b.closest('.plate').dataset.i, P = st.bench.plates;
  const act = b.dataset.act;
  if (act === 'up' && i > 0) [P[i - 1], P[i]] = [P[i], P[i - 1]];
  else if (act === 'down' && i < P.length - 1) [P[i + 1], P[i]] = [P[i], P[i + 1]];
  else if (act === 'dup' && P.length < 10) P.splice(i + 1, 0, normPlate(Object.assign({}, P[i], { gap: Math.max(P[i].gap, 20) })));
  else if (act === 'del' && P.length > 1) P.splice(i, 1);
  else return;
  sndClick(); benchChanged(true);
  const f = $('plates').querySelector(`.plate[data-i="${Math.min(i + (act === 'down' ? 1 : act === 'up' ? -1 : 0), P.length - 1)}"] button[data-act="${act}"]`);
  if (f && !f.disabled) f.focus();
});
$('addPlate').onclick = () => {
  if (st.play || st.bench.plates.length >= 10) return;
  const last = st.bench.plates[st.bench.plates.length - 1];
  st.bench.plates.push(normPlate({ m: last.m, t: last.t, ang: 0, gap: 50, h: last.h, w: last.w }));
  sndClick(); benchChanged(true);
};
function renderParts() {
  const ol = $('partsList');
  const raw = flat(st.preset.parts || [], []), rows = [], byRaw = new Map();
  st.world.parts.forEach((p, i) => byRaw.set(st.rawIdx[i], p));
  layersOf(raw).forEach((L, li) => {
    const ps = L.idx.map(i => byRaw.get(i)).filter(Boolean);
    if (!ps.length || ps[0].m.gas) return;
    const p = ps[0], e = st.edits[L.idx[0]] || {}, f = e.t || 1, info = layerInfo(raw, L);
    let size;
    if (p.content) size = `${fmtLen(p.thick * (p.fill || 1))} of ${esc(MAT[p.mid].name.toLowerCase())} through it`;
    else size = fmtLen(info && info.T ? info.T * f : p.thick);
    const tag = f !== 1 ? ` <em class="pt-f">x${+f.toFixed(2)}</em>` : '';
    rows.push(`<li data-l="${li}"><i class="sw" style="background:${p.m.color || '#888'}"></i><span class="pt-l">${esc(p.label)}${ps.length > 1 ? ` <small class="pt-n">${ps.length} pieces</small>` : ''}<small>${esc(MAT[p.mid].name)} · ${size}${tag}${p.bg ? ' · ground' : ''}${p.content ? ' · inside' : ''}</small></span>`
      + `<span class="pt-c"><button class="mini ic" type="button" data-act="thin" aria-label="Less ${esc(p.label)}" ${f <= 0.11 ? 'disabled' : ''}>-</button><button class="mini ic" type="button" data-act="thick" aria-label="More ${esc(p.label)}" ${f >= 7.9 ? 'disabled' : ''}>+</button>`
      + `<select aria-label="Material of ${esc(p.label)}">${MAT_OPTIONS}</select><button class="mini ic" type="button" data-act="del" aria-label="Remove ${esc(p.label)}">x</button></span></li>`);
    rows[rows.length - 1] = rows[rows.length - 1].replace('<select', `<select data-m="${p.mid}"`);
  });
  ol.innerHTML = rows.join('');
  ol.querySelectorAll('select').forEach(s => { s.value = s.dataset.m; });
  $('partsReset').disabled = !Object.keys(st.edits).length;
}
const layerAt = li => layersOf(flat(st.preset.parts || [], []))[li];
function editLayer(L, patch) { for (const i of L.idx) st.edits[i] = Object.assign({}, st.edits[i], patch); }
$('inspect').addEventListener('toggle', () => { if ($('inspect').open) renderParts(); });
$('partsList').addEventListener('change', e => {
  const li = e.target.closest('li'); if (!li || st.play) return;
  editLayer(layerAt(+li.dataset.l), { m: e.target.value });
  loadTarget({ keepAim: true, keepCam: true });
});
$('partsList').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b || st.play || b.disabled) return;
  const li = +b.closest('li').dataset.l, L = layerAt(li); if (!L) return;
  if (b.dataset.act === 'del') editLayer(L, { del: true });
  else {
    const f0 = (st.edits[L.idx[0]] || {}).t || 1, f = clamp(+(f0 * (b.dataset.act === 'thick' ? 1.25 : 0.8)).toFixed(4), 0.1, 8);
    editLayer(L, { t: Math.abs(f - 1) < 0.01 ? 1 : f });
  }
  sndClick(); loadTarget({ keepAim: true, keepCam: true });
  // keep keyboard focus on the same control after the list is rebuilt
  const nb = $('partsList').querySelector(`li[data-l="${li}"] button[data-act="${b.dataset.act}"]`); if (nb) nb.focus();
});
$('partsReset').onclick = () => { if (st.play) return; st.edits = {}; loadTarget({ keepAim: true, keepCam: true }); };

// ------------------------------------------------------------------ range, aim, hud
const rangeMin = a => Math.min(0.5, (a.range || 1) * 0.5);
const rangeMax = a => Math.max(a.rmax || (a.range || 10) * 20, 5);
function syncRange() {
  const a = st.ammo; if (!a || !st.map) return;
  const el = $('range'), hint = $('rangeHint');
  const pa = prep();
  if (a.fixed) { el.disabled = true; $('rangeVal').textContent = '-'; hint.textContent = `Arrives at ${fmtV(pa.v)} (dropped or guided)`; }
  else {
    el.disabled = st.mode === 'daily';
    const lo = rangeMin(a), hi = rangeMax(a);
    st.range = clamp(st.range, lo, hi);
    el.value = Math.round(Math.log(st.range / lo) / Math.log(hi / lo) * 1000);
    $('rangeVal').textContent = fmtRange(st.range);
    const ap = Phys.approach(pa, st.aim[2], st.range, st.world.vac);
    hint.textContent = ap.ok ? `Arrives at ${fmtV(ap.v)}` + (ap.v < pa.v * 0.995 ? ` (${Math.round((1 - ap.v / pa.v) * 100)}% slower than at the muzzle)` : '') : 'Out of reach: it falls short and lobs in';
  }
  $('angVal').textContent = `${Math.round(st.aim[2])}°`;
  syncSpeed();
  hud();
}
// ---- speed: any value the player types, 0.1 m/s up to a googol (1e100 m/s). Results stay consistent to ~1e120;
// past ~1e150 the squared speeds overflow a double, so the cap sits well below that
// the slider covers 1 m/s to light speed on a log scale
const V_MIN = 0.1, V_MAX = 1e100, SL_LO = 1, SL_HI = LIGHT;
const plainV = v => v < 1e9 ? String(+v.toPrecision(v < 10 ? 3 : 9)) : sci(v);
function parseSpeed(str) {
  const s = String(str).trim().toLowerCase().replace(/[\s,_]/g, '').replace(/m\/s$/, '');
  const m = /^(\d*\.?\d+(?:e[+-]?\d+)?)(km\/s|kms|km|k|c)?$/.exec(s);
  if (!m) return NaN;
  const k = !m[2] ? 1 : m[2] === 'c' ? LIGHT : 1000;
  return Math.min(parseFloat(m[1]) * k, V_MAX); // 1e999 and friends mean 'as fast as it goes'
}
function setSpeed(v) {
  if (st.mode !== 'sandbox' || !st.ammo) return;
  if (!(v > 0) || !isFinite(v)) return;
  v = clamp(v, V_MIN, V_MAX);
  st.vSet = Math.abs(v / st.ammo.v - 1) < 1e-9 ? null : v;
  syncRange(); updateAim();
}
function syncSpeed() {
  const a = st.ammo; if (!a) return;
  const v = prep().v, custom = !!(st.vSet && st.mode === 'sandbox');
  const inp = $('speedIn');
  if (document.activeElement !== inp) { inp.value = plainV(v); inp.classList.remove('bad'); }
  $('speedR').value = Math.round(clamp(Math.log(v / SL_LO) / Math.log(SL_HI / SL_LO), 0, 1) * 1000);
  $('speedTag').textContent = custom ? 'CUSTOM' : '';
  $('speedReset').disabled = !custom;
  $('ammoStats').textContent = custom ? `${fmtV(v)} · ${fmtMass(a.g)} · ${fmtE(0.5 * a.g / 1000 * v * v)} (real speed ${fmtV(a.v)})` : ammoStats(a);
  const r = v / a.v, notes = [];
  notes.push(custom ? `${r >= 100 ? Math.round(r).toLocaleString('en-US') : +r.toPrecision(r < 10 ? 2 : 3)} times its real speed of ${fmtV(a.v)}.` : `Its real ${a.fixed ? 'impact' : 'muzzle'} speed. Type any speed, or drag.`);
  const hf = a.heat ? 0 : Phys.hvFrac(v);
  if (hf > 0) notes.push(`It carries the energy of ${Phys.tnt(0.5 * a.g / 1000 * v * v / Phys.TNT_J)} of TNT (anything faster than 2.9 km/s carries more than its own weight). ${hf > 0.99 ? 'Everything it loses' : `About ${Math.max(1, Math.round(hf * 100))}% of what it loses`} in a hit comes out as a blast${v > Phys.HV_PLASMA ? ', and the round turns to plasma doing it' : ''}.`);
  if (v >= V_MAX) notes.push('That is the top of the dial: a googol (1e100) m/s.');
  if (v >= LIGHT) notes.push('Faster than light is impossible: treat this as fiction, the physics here ignores relativity.');
  else if (v >= 0.1 * LIGHT) notes.push('At this speed relativity would matter, and the physics here ignores it.');
  const h = $('speedHint'); h.textContent = notes.join(' '); h.classList.toggle('warn', hf > 0.3 || v >= 0.1 * LIGHT);
}
$('speedR').addEventListener('input', () => setSpeed(+(SL_LO * Math.pow(SL_HI / SL_LO, +$('speedR').value / 1000)).toPrecision(3)));
$('speedIn').addEventListener('input', () => { const v = parseSpeed($('speedIn').value); $('speedIn').classList.toggle('bad', !(v > 0 && isFinite(v))); });
$('speedIn').addEventListener('change', () => { const v = parseSpeed($('speedIn').value); if (v > 0 && isFinite(v)) setSpeed(v); $('speedIn').classList.remove('bad'); $('speedIn').value = plainV(prep().v); syncSpeed(); });
$('speedIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('speedIn').blur(); } else if (e.key === 'Escape') { $('speedIn').value = plainV(prep().v); $('speedIn').blur(); } });
$('speedReset').onclick = () => { if (st.play && st.mode !== 'sandbox') return; st.vSet = null; syncRange(); updateAim(); sndClick(); };

function firstSolid() {
  const w = st.world, Vw = w.view, ang = st.aim[2] * Math.PI / 180, dx = Math.cos(ang), dy = Math.sin(ang), ax = st.aim[0], ay = st.aim[1];
  let t0 = -Infinity, t1 = Infinity;
  const slab = (o, d, lo, hi) => { if (Math.abs(d) < 1e-12) return; let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); };
  slab(ax, dx, Vw[0], Vw[2]); slab(ay, dy, Vw[1], Vw[3]);
  if (!isFinite(t0)) t0 = -1; if (!isFinite(t1)) t1 = 1;
  t0 = Math.min(t0, 0) - (Vw[2] - Vw[0]) * 0.03;
  const sx = ax + dx * t0, sy = ay + dy * t0, len = t1 - t0;
  return withZ(st.aimZ, () => {
    let x = sx, y = sy, left = len;
    for (let k = 0; k < 40 && left > 0; k++) {
      const h = Phys.raycast(w, x, y, dx, dy, left);
      if (!h) break;
      const nx = x + dx * (h.t + 1e-6), ny = y + dy * (h.t + 1e-6);
      const r = Phys.regionAt(w, nx, ny, 0.001);
      if (r.part && !r.gas) return { sx, sy, ex: ax + dx * t1, ey: ay + dy * t1, dx, dy, hit: [x + dx * h.t, y + dy * h.t], part: r.part };
      left -= h.t + 1e-6; x = nx; y = ny;
    }
    return { sx, sy, ex: ax + dx * t1, ey: ay + dy * t1, dx, dy, hit: null, part: null };
  });
}
let aimInfo = null;
function updateAim() {
  if (!st.world) return;
  aimInfo = firstSolid();
  // mid-round the aim stays up (the next shot can go in while this one plays), except in the bullet's own camera
  if (V) V.setAim(st.mode === 'sandbox' && !st.bcam || st.play && (st.mode !== 'sandbox' || st.bcam) || st.mode === 'daily' && st.daily && st.daily.answered ? null : { sx: aimInfo.sx, sy: aimInfo.sy, ex: aimInfo.ex, ey: aimInfo.ey, ax: st.aim[0], ay: st.aim[1], z: st.aimZ, dx: aimInfo.dx, dy: aimInfo.dy, hit: aimInfo.hit, noLine: st.bcam, ammo: st.ammo });
  if (V && V.viewModel) V.viewModel(st.mode === 'sandbox' && !st.bcam && !LZ.on, st.ammo);
  if (V && st.bcam && !st.play) { const k = bcamKey(); if (k !== bcamK) { bcamK = k; bcamPreview(); } }
  hud(); kick();
}
// ------------------------------------------------------------------ bullet cam
// the camera rides a few round-lengths behind and beside the round, so it fills the frame and the target comes at you;
// after the hit it eases out to the side to watch it go in. Before the shot, the round waits at the start of the run.
let bcamK = '';
const TWIST = 0.25; // one turn of rifling per 25 cm of travel (about 1 in 10 inches)
const SPUN = SA.SPUN;
function bcamKey() { return [st.src, st.map && st.map.id, st.ammo && st.ammo.id, st.vSet, st.range, st.aim.join(','), st.aimZ].join('|'); }
function roundSize(spec) {
  const sp = spec || prep(), art = sp.art || 'shotball', D = sp.d || 0.005;
  const L = ROUND_ART.has(art) ? D : visLen(art, sp.L || sp.m / ((sp.rho || 8000) * Math.PI * D * D / 4), D);
  const Lr = clamp(Math.max(L, D), 1e-4, 60);
  return { art, L: isFinite(L) ? L : D, D, Lr };
}
function airMach(v) { return !st.world.vac && !(st.world.medium && st.world.medium.id === 'water') ? v / 343 : 0; }
function chasePose(x, y, z, a, Lr, b) {
  // b = 0: riding just behind and beside the round; 1: pulled out to the side, watching it go in
  const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
  const back = Lr * (2.1 + 1.9 * b), side = Lr * (3.3 + 5.2 * b), up = Lr * (0.75 + 1.2 * b), ahead = Lr * (0.35 + 1.0 * b);
  return { pos: [x - dx * back + nx * up, y - dy * back + ny * up, z + side], tgt: [x + dx * ahead, y + dy * ahead, z] };
}
function bcamPreview(how) {
  if (!V || !st.bcam || st.play || !aimInfo || !st.world) return;
  const r = roundSize(), pa = prep();
  V.bulletCam(true, r.Lr);
  const dl = Math.hypot(aimInfo.dx, aimInfo.dy) || 1, ux = aimInfo.dx / dl, uy = aimInfo.dy / dl;
  const hx = aimInfo.hit ? aimInfo.hit[0] : st.aim[0], hy = aimInfo.hit ? aimInfo.hit[1] : st.aim[1];
  const run = Math.hypot(hx - aimInfo.sx, hy - aimInfo.sy);
  const back = Math.min(run * 0.7, Math.max(r.Lr * 30, V.S * 0.05));
  const x = hx - ux * back, y = hy - uy * back, a = Math.atan2(uy, ux);
  const ap = Phys.approach(pa, st.aim[2], st.ammo.fixed ? 0 : st.range, st.world.vac);
  V.preview({ art: r.art, x, y, z: st.aimZ, ang: a, L: r.L, D: r.D, hero: true, mach: airMach(ap.ok ? ap.v : pa.v) });
  V.setMotes({ x0: aimInfo.sx, y0: aimInfo.sy, x1: hx + ux * r.Lr * 4, y1: hy + uy * r.Lr * 4, z: st.aimZ, L: r.Lr });
  bcamDetail(hx, hy, ux, uy, r.Lr);
  const c = chasePose(x, y, st.aimZ, a, r.Lr, 0);
  V.bcamPose(c.pos, c.tgt, how || 'tween');
}
function bcamDetail(hx, hy, ux, uy, Lr) {
  const s = Math.min(Lr * 45, V.S * 0.6);
  V.capDetail({ cx: hx + ux * s * 0.22, cy: hy + uy * s * 0.22, s });
}
function toggleBcam(on) {
  if (!V) return;
  st.bcam = on == null ? !st.bcam : !!on;
  const b = $('bcamBtn'); b.classList.toggle('on', st.bcam); b.setAttribute('aria-pressed', st.bcam);
  if (st.bcam) { bcamK = ''; if (!st.play) updateAim(); else V.bulletCam(true, roundSize().Lr); }
  else { V.bulletCam(false); updateAim(); V.resetFollow(); V.view(VIEWS[viewIdx], { x: st.aim[0], y: st.aim[1], z: st.aimZ }); }
  kick();
}
const penCache = new Map();
function penAt(a, v) { const k = a.id + '|' + Math.round(v); if (!penCache.has(k)) { let p = 0; try { p = Phys.rhaPen(PREP[a.id], v); } catch (e) { p = 0; } penCache.set(k, p); } return penCache.get(k); }
function hud() {
  if (!st.ammo || !st.world) return;
  const a = st.ammo, pa = prep();
  const ap = Phys.approach(pa, st.aim[2], a.fixed ? 0 : st.range, st.world.vac);
  const v = ap.ok ? ap.v : 0, E = 0.5 * pa.m * v * v;
  const pen = a.pellets ? 0 : pa.heat ? pa.heat.pen / 1000 : penAt(a, v), hf = pa.heat ? 0 : Phys.hvFrac(v);
  const at = aimInfo && aimInfo.part ? `${aimInfo.part.label} · ${aimInfo.part.m.name}, ${fmtLen(aimInfo.part.thick)}` : 'open air';
  const hit = (pen > 0.0005 ? ` · up to ${fmtLen(pen)} RHA` : '') + (hf > 0.02 ? ` · hits like up to ${Phys.tnt(hf * E / Phys.TNT_J)} of TNT` : '');
  $('hud').innerHTML = `<b>${esc(a.name)}${st.vSet && st.mode === 'sandbox' ? ' (custom speed)' : ''}</b>\n${fmtV(v)} · ${fmtE(E)}${hit}\nAim: ${esc(at)}\nAngle ${Math.round(st.aim[2])}° · depth ${st.aimZ >= 0 ? '+' : ''}${Math.round(st.aimZ * 1000)} mm`;
}
function nudgeAim(dy, dz, fine) {
  const Vw = st.map.view, step = Math.hypot(Vw[2] - Vw[0], Vw[3] - Vw[1]) * (fine ? 0.002 : 0.012);
  st.aim[1] = clamp(st.aim[1] + dy * step, Vw[1], Vw[3]);
  const zr = zRange(); st.aimZ = clamp(st.aimZ + dz * step, -zr, zr);
  aimMoved();
}
function aimMoved() {
  if (V && V.cutOn) { V.setCut(true, st.aimZ); refresh(); }
  syncRange(); updateAim();
}
function turn(d) { st.aim[2] = ((st.aim[2] + d + 540) % 360) - 180; aimMoved(); }

// ------------------------------------------------------------------ damage display
// A round is every shot fired while the last one was still playing out: they share one clock, each starting at the
// moment it was fired (s.off), so a second round can hit while the first one's fireball is still growing.
function progFn(tNow) {
  const R = st.play, first = R && R.shots.length ? R.shots[0].res.shot : Infinity;
  const offs = R ? new Map(R.shots.map(s => [s.res.shot, s.off])) : null;
  const f = (it, chan) => {
    if (it.shot < first) return 1;
    const off = offs.get(it.shot); if (off == null) return 0;
    const tl = tNow - off;
    return chan ? clamp((tl - it.t0) / Math.max(it.t1 - it.t0, 1e-12), 0, 1) : ((it.tv != null ? it.tv : it.t) <= tl ? 1 : 0);
  };
  f.shot = R && R.shots.length ? R.shots[R.shots.length - 1].res.shot : Infinity;
  f.fresh = s => !!offs && offs.has(s);
  return f;
}
function capVisFn(tNow) {
  const pr = progFn(tNow), z = st.aimZ;
  return (it, chan) => pr(it, chan) >= 1 && (it.z == null || Math.abs(it.z - z) <= (it.r || 0) + 0.002);
}
let capKey = '';
function capRefresh(tNow) {
  if (!V || !V.cutOn) { capKey = ''; return; }
  const vis = capVisFn(tNow);
  let n = 0;
  for (const p of st.world.parts) {
    for (const h of p.holes) if (vis(h)) n++;
    for (const c of p.cracks) if (vis(c)) n++;
    for (const k of p.marks) if (vis(k)) n++;
    for (const c of p.chans) if (vis(c, true)) n++;
    if (p.spent && vis(p.spent)) n++;
  }
  const k = `${st.world.shots}|${n}|${st.aimZ}|${st.map.id}|${st.world.parts.length}`;
  if (k !== capKey) { V.drawCap(vis); capKey = k; }
}
function refresh() {
  if (!V || !st.world) return;
  // mid-round the next frame redraws everything at its own moment
  if (st.play) { capKey = ''; updateAim(); kick(); return; }
  V.updateDamage(progFn(Infinity));
  capKey = ''; capRefresh(Infinity);
  V.beginProj();
  if (st.round && st.round.shots.length) { for (const s of st.round.shots) showEmbedded(s.res); }
  else if (st.lastRes && st.lastRes.shot === st.world.shots) showEmbedded(st.lastRes);
  V.endProj(); V.setFrags([]);
  updateAim();
}
// the physics length is a solid slug of the same mass. A real jacketed bullet is longer (copper is lighter, the nose is
// hollow under the jacket), so it is drawn about 1.3 x (pistol) to 1.5 x (rifle) longer; missiles, rockets and shells are
// mostly air and motor, so they get at least their real length-to-calibre ratio
const MIN_LD = SA.MIN_LD;
function visLen(art, L, D) {
  if (SPUN.has(art)) L *= clamp(1.1 + 0.15 * L / D, 1.25, 1.6);
  return MIN_LD[art] ? Math.max(L, D * MIN_LD[art]) : L;
}
function projOf(tr, q, z) {
  const art = tr.role === 'pellet' || (tr.spec && !tr.spec.art) ? ((st.ammo && st.ammo.pelletArt) || 'shotball') : SA.artOf(tr);
  const D = q.D || tr.D0, L = ROUND_ART.has(art) ? D : visLen(art, q.L || tr.L0 || D, D);
  return { key: 't' + (tr._shot || 0) + '_' + tr.id, art, x: q.x, y: q.y, z, ang: q.a, L, D, tumbled: !!q.tu && !ROUND_ART.has(art), minVis: tr.role === 'pellet' ? 0.009 : 0.022 };
}
function showEmbedded(res) {
  for (const tr of res.tracks) {
    if ((tr.role === 'main' || tr.role === 'pellet') && tr.end === 'stopped' && tr.pts.length) {
      const i = tr.pts.length - 1; V.proj(projOf(tr, tr.pts[i], zAtIdx(tr, i)));
    }
  }
}

// ------------------------------------------------------------------ timeline (sim time -> display time)
// shots: [{res, off}], each on the round's clock from its off
function buildTimeline(shots) {
  const Vw = st.world.view, diag = Math.hypot(Vw[2] - Vw[0], Vw[3] - Vw[1]);
  const S = diag / 1.7;
  const tracks = [];
  for (const s of shots) for (const tr of s.res.tracks) if (tr.pts.length > 1) tracks.push({ tr, off: s.off });
  let ts = [];
  for (const { tr, off } of tracks) for (const p of tr.pts) ts.push(p.t + off);
  for (const s of shots) for (const e of s.res.events) ts.push(e.t + s.off);
  ts.sort((a, b) => a - b);
  const u = [ts[0] || 0], tEps = Math.min(1e-12, ((ts[ts.length - 1] || 0) - (ts[0] || 0)) * 1e-9);
  for (let i = 1; i < ts.length; i++) if (ts[i] - u[u.length - 1] > tEps) u.push(ts[i]);
  ts = u;
  const n = ts.length, rate = new Float64Array(n);
  const inView = (x, y) => x > Vw[0] && x < Vw[2] && y > Vw[1] && y < Vw[3];
  for (const { tr, off } of tracks) {
    const v0 = Math.max(tr.pts[0].v, 1);
    const wgt = tr.role === 'main' || tr.role === 'jet' ? 1 : tr.role === 'pellet' ? 0.85 : 0.5;
    for (let i = 0; i + 1 < tr.pts.length; i++) {
      const a = tr.pts[i], b = tr.pts[i + 1], dt = b.t - a.t;
      if (dt <= 0) continue;
      const ds = Math.hypot(b.x - a.x, b.y - a.y), v = (a.v + b.v) / 2;
      let vs = S * Math.max(0.07, Math.sqrt(v / v0)) / wgt;
      if (!inView(a.x, a.y) && !inView(b.x, b.y)) vs *= tr.role === 'main' ? 2.5 : 6;
      const r = ds / vs / dt;
      const ka = lowerBound(ts, a.t + off), kb = lowerBound(ts, b.t + off);
      for (let k = ka; k < kb; k++) if (r > rate[k]) rate[k] = r;
    }
  }
  const hold = new Float64Array(n);
  for (const s of shots) {
  let firstImpact = false, nh = 0;
  for (const e of s.res.events) {
    let hsec = 0;
    if (e.type === 'impact' && (e.role === 'main' || e.role === 'jet') && !firstImpact) { firstImpact = true; hsec = 0.18; }
    else if (e.type === 'boom') hsec = e.cook ? 0.3 : 0.22;
    else if (e.type === 'fire') hsec = 0.12;
    else if (e.type === 'heat' || e.type === 'era') hsec = 0.12;
    else if (e.type === 'goal') hsec = 0.18;
    else if (e.type === 'ricochet' && e.role === 'main') hsec = 0.1;
    if (hsec && nh < 8 && !reduce) { hold[lowerBound(ts, e.t + s.off)] += hsec; nh++; }
  }
  }
  const A = new Float64Array(n), B = new Float64Array(n);
  let tau = 0, flight = 0;
  for (let k = 0; k < n; k++) {
    A[k] = tau; tau += hold[k]; B[k] = tau;
    if (k + 1 < n) { const d = rate[k] * (ts[k + 1] - ts[k]); tau += d; flight += d; }
  }
  const target = clamp(flight, 1.4, 6.0 * Math.min(shots.length, 3));
  const k = flight > 0 ? target / flight : 1;
  tau = 0;
  for (let i = 0; i < n; i++) {
    A[i] = tau; tau += hold[i]; B[i] = tau;
    rate[i] *= k;
    if (i + 1 < n) tau += rate[i] * (ts[i + 1] - ts[i]);
  }
  return { ts, rate, A, B, total: tau, tail: 0.9 };
}
function simTime(tl, T) {
  const { ts, rate, A, B } = tl, n = ts.length;
  if (T <= 0) return ts[0];
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (A[m] <= T) lo = m; else hi = m - 1; }
  const k = lo;
  if (T < B[k] || k + 1 >= n) return ts[k];
  return rate[k] > 0 ? Math.min(ts[k + 1], ts[k] + (T - B[k]) / rate[k]) : ts[k + 1];
}
// display time for a sim time (inverse of simTime, landing after any hold at that moment)
function invTime(tl, t) {
  const { ts, rate, A, B } = tl, n = ts.length;
  if (!(t > ts[0])) return 0;
  if (t >= ts[n - 1]) return A[n - 1];
  const k = Math.max(0, lowerBound(ts, t) - 1);
  return Math.min(A[k + 1], B[k] + (t - ts[k]) * rate[k]);
}
// how many times slower than real time the auto pace runs at display time T (null while held on a moment)
function autoFactor(tl, T) {
  const { rate, A, B } = tl, n = rate.length;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (A[m] <= T) lo = m; else hi = m - 1; }
  return T < B[lo] || !(rate[lo] > 0) ? null : rate[lo];
}
function trackAt(tr, t) {
  const p = tr.pts;
  if (!p.length || t < p[0].t) return null;
  if (t >= p[p.length - 1].t) { const q = p[p.length - 1]; return { i: p.length - 1, f: 0, x: q.x, y: q.y, q, done: true }; }
  let lo = 0, hi = p.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].t <= t) lo = m; else hi = m; }
  const a = p[lo], b = p[hi], f = (t - a.t) / ((b.t - a.t) || 1);
  return { i: lo, f, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, q: a, b, done: false };
}

// ------------------------------------------------------------------ sound
let AC = null, master = null, noiseBuf = null, lastImpactSnd = 0;
function audio() {
  if (st.muted) return null;
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const comp = AC.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6;
      master = AC.createGain(); master.gain.value = 0.55; master.connect(comp); comp.connect(AC.destination);
      noiseBuf = AC.createBuffer(1, AC.sampleRate * 1.5, AC.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { AC = null; return null; }
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function noise(t, dur, type, f0, f1, q, gain, attack) {
  if (!(gain > 0.002) || !(dur > 0) || !(f0 > 0)) return;
  const a = AC, src = a.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); fl.Q.value = q;
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + (attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl); fl.connect(g); g.connect(master); src.start(t, Math.random()); src.stop(t + dur + 0.05);
}
function tone(t, f0, f1, dur, gain, type, attack) {
  if (!(gain > 0.002) || !(dur > 0) || !(f0 > 0) || !(f1 > 0)) return;
  const a = AC, o = a.createOscillator(); o.type = type || 'sine';
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + (attack || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
const wrapSnd = f => function () { try { return f.apply(this, arguments); } catch (e) { /* audio must never break a shot */ } };
const sndShot = wrapSnd(ammo => {
  if (!audio()) return; const t = AC.currentTime + 0.01, c = ammo.cat;
  const E = Math.log10(Math.max(ammo._E, 1)), big = clamp((E - 3) / 5, 0, 1);
  if (c === 'Thrown & bows') { if (/bow|arbalest|crossbow/.test(ammo.id)) { tone(t, 190, 120, 0.25, 0.25, 'triangle'); noise(t, 0.12, 'highpass', 2000, 1500, 0.7, 0.08); } else noise(t, 0.3, 'bandpass', 400, 1400, 1.2, 0.18, 0.08); return; }
  if (c === 'Air & tools') { noise(t, 0.08, 'highpass', 1800, 900, 0.8, 0.35); tone(t, 220, 90, 0.06, 0.2); return; }
  if (c === 'Rockets & missiles') { noise(t, 0.9, 'lowpass', 900, 300, 0.7, 0.4, 0.05); tone(t, 70, 40, 0.5, 0.3); return; }
  if (c === 'Bombs') { tone(t, 1700, 520, 0.9, 0.12, 'sine', 0.05); return; }
  if (ammo.id === 'railgun') { tone(t, 2400, 60, 0.35, 0.3, 'sawtooth'); noise(t, 0.25, 'highpass', 3000, 800, 0.5, 0.4); return; }
  if (c === 'Exotic') { noise(t, 1.0, 'bandpass', 300, 120, 0.8, 0.35, 0.3); return; }
  noise(t, 0.12 + big * 0.9, 'lowpass', 5200 - big * 4300, 300, 0.8, 0.55 + big * 0.3);
  noise(t, 0.05, 'highpass', 3000, 2000, 0.5, 0.3 * (1 - big));
  tone(t, 120 - big * 60, 35, 0.15 + big * 0.6, 0.4 + big * 0.4);
});
const sndImpact = wrapSnd((kind, E) => {
  if (!audio()) return; const now = AC.currentTime; if (now - lastImpactSnd < 0.03) return; lastImpactSnd = now;
  const t = now + 0.005, k = clamp(Math.log10(Math.max(E, 1)) / 7, 0.15, 1), gn = 0.15 + 0.35 * k;
  switch (kind) {
    case 'metal': case 'era': { const f = 2600 - k * 1900; tone(t, f, f * 0.98, 0.5, gn * 0.5); tone(t, f * 2.76, f * 2.7, 0.3, gn * 0.25); noise(t, 0.03, 'highpass', 3000, 2500, 0.5, gn); break; }
    case 'glass': case 'ceramic': noise(t, 0.08, 'highpass', 4000, 3000, 0.7, gn); for (let i = 0; i < 5; i++) tone(t + 0.02 + Math.random() * 0.25, 3000 + Math.random() * 3500, 3000, 0.12, gn * 0.15); break;
    case 'wood': case 'board': case 'paper': noise(t, 0.09, 'bandpass', 700, 400, 1.5, gn); tone(t, 210, 150, 0.08, gn * 0.6); break;
    case 'masonry': case 'concrete': case 'stone': noise(t, 0.35, 'lowpass', 1400, 200, 0.7, gn); tone(t, 90, 50, 0.2, gn * 0.6); break;
    case 'fluid': noise(t, 0.4, 'bandpass', 1300, 300, 1, gn); break;
    case 'soil': noise(t, 0.25, 'lowpass', 900, 200, 0.7, gn); break;
    default: noise(t, 0.12, 'lowpass', 500, 150, 0.8, gn); tone(t, 110, 70, 0.1, gn * 0.5);
  }
});
const sndRicochet = wrapSnd(() => { if (!audio()) return; const t = AC.currentTime + 0.01; tone(t, 2600, 900, 0.55, 0.16, 'triangle', 0.01); noise(t, 0.04, 'highpass', 3000, 2400, 0.6, 0.25); });
const sndBoom = wrapSnd(W => {
  if (!audio()) return; const t = AC.currentTime + 0.01, k = clamp(Math.log10(Math.max(W, 0.01) * 100) / 5, 0.2, 1);
  noise(t, 0.6 + k * 2.4, 'lowpass', 900 - k * 600, 60, 0.7, 0.6 + k * 0.4, 0.005); tone(t, 70, 25, 0.5 + k * 1.5, 0.6);
});
const sndFire = wrapSnd(() => { if (!audio()) return; const t = AC.currentTime + 0.02; noise(t, 2.6, 'lowpass', 700, 300, 0.5, 0.35, 0.3); noise(t + 0.1, 1.8, 'bandpass', 2200, 1400, 0.25, 0.12, 0.05); });
const sndGoal = wrapSnd(() => { if (!audio()) return; const t = AC.currentTime + 0.05; tone(t, 880, 880, 0.12, 0.12, 'square'); tone(t + 0.14, 660, 660, 0.16, 0.12, 'square'); });
const sndHeld = wrapSnd(() => { if (!audio()) return; const t = AC.currentTime + 0.05; tone(t, 330, 320, 0.18, 0.1, 'triangle'); tone(t + 0.12, 494, 490, 0.3, 0.1, 'triangle'); });
const sndClick = wrapSnd(() => { if (!audio()) return; tone(AC.currentTime, 1200, 900, 0.03, 0.05, 'square'); });

// ------------------------------------------------------------------ firing + playback
// the world's damage as it stands, to go back to if time is run back to before a shot and something else is fired
function worldSnap() {
  const w = st.world;
  return { shots: w.shots, parts: w.parts.map(p => [p.gone, p.melted, p.spent]), inj: (w.groups || []).map(G => G.inj) };
}
function worldRestore(s) {
  const w = st.world, k = s.shots, keep = it => !(it.shot > k);
  w.parts.forEach((p, i) => {
    for (const key of ['holes', 'chans', 'cracks', 'marks', 'heat', 'dents']) if (p[key]) p[key] = p[key].filter(keep);
    [p.gone, p.melted, p.spent] = s.parts[i];
  });
  (w.groups || []).forEach((G, i) => { G.inj = s.inj[i]; });
  w.shots = k;
}
function fireNow(onDone) {
  if (!V) return;
  // the daily puzzle is one shot: firing again skips to the end
  if (st.play && (st.mode !== 'sandbox' || st.play.at == null && st.play.shots.length >= MAX_SHOTS)) { skipPlay(); return; }
  const R0 = st.round;
  if (R0 && R0.at != null) branchHere(R0);
  const a = prep(), z = st.aimZ, snap = worldSnap();
  const ray = ammoRay; ammoRay = null;
  if (V.weaponFire) V.weaponFire();
  const saved = prepZ(z, a.d || 0.01);
  let res;
  try { res = Phys.fire(st.world, a, { x: st.aim[0], y: st.aim[1], angle: st.aim[2], range: a.fixed ? 0 : st.range, z }); }
  finally { const fresh = unprepZ(saved); if (res) { if (ray) rayStart(res, ray); tagShot(res, z, fresh); if (ray) rayZ(res, ray); } }
  st.res = res; st.lastRes = res;
  addShot(res, onDone, snap);
  if (st.mode === 'sandbox') {
    stats.shots++;
    if (st.src === 'preset' && !Object.keys(st.edits).length) {
      if (res.goalHit && !stats.breached.includes(st.preset.id)) stats.breached.push(st.preset.id);
      if (!res.goalHit && res.verdict.code !== 'miss' && !stats.held.includes(st.preset.id)) stats.held.push(st.preset.id);
    }
    store.set('stats', stats);
  }
}
const MAX_SHOTS = 12;
// click / tap / Enter / F: a round leaves the camera along the ray through that spot (the middle of the view for the
// keys) and goes into the same world; the damage stays until Repair. If this playback already holds the most it can,
// it is run out and the shot goes in straight after, so no click is lost.
let queuedFire = null, ammoRay = null;
const RAY_SLOPE = 3.8; // steepest the line may climb out of the section plane (depth per unit along it): about 75 degrees off it
// a small ring in the middle of the view while the player aims with the keyboard (Enter / F fire through it)
function kbdAim(on) {
  let x = document.getElementById('xhair');
  if (!x && on && V) {
    const cv = document.querySelector('#stage canvas') || document.querySelector('canvas');
    if (!cv || !cv.parentElement) return;
    x = document.createElement('div'); x.id = 'xhair'; x.setAttribute('aria-hidden', 'true');
    cv.parentElement.appendChild(x);
    cv.addEventListener('pointermove', () => kbdAim(false));
  }
  if (x) x.classList.toggle('on', !!on && st.mode === 'sandbox');
}
function shoot(ray) {
  if (!V || st.mode !== 'sandbox') return;
  ray = ray || V.shootRay(null); if (!ray) return;
  const p = st.play;
  if (p && p.at == null && p.shots.length >= MAX_SHOTS) { queuedFire = ray; skipPlay(); return; }
  aimFromRay(ray);
  fireNow();
}
// the section shot that goes with a camera ray: depth = where it lands, angle = the ray seen from the side, aimed so the line
// runs through the point it hit (or through where it crosses the view if that point is outside it)
function aimFromRay(r) {
  const [px, py, pz] = r.p, [dx, dy, dz] = r.d, proj = Math.hypot(dx, dy), Vw = st.map.view, zr = zRange();
  const ux = proj > 1e-6 ? dx / proj : 1, uy = proj > 1e-6 ? dy / proj : 0;
  let ax = px, ay = py;
  if (!(px >= Vw[0] && px <= Vw[2] && py >= Vw[1] && py <= Vw[3]) && proj > 1e-6) {
    let t0 = -Infinity, t1 = Infinity;
    const slab = (o, d, lo, hi) => { if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) t1 = -Infinity; return; } let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); };
    slab(px, ux, Vw[0], Vw[2]); slab(py, uy, Vw[1], Vw[3]);
    if (t0 <= t1) { const t = clamp(0, t0, t1); ax = px + ux * t; ay = py + uy * t; }
  }
  st.aim[0] = clamp(ax, Vw[0], Vw[2]); st.aim[1] = clamp(ay, Vw[1], Vw[3]);
  if (proj > 1e-6) st.aim[2] = Math.atan2(dy, dx) * 180 / Math.PI;
  st.aimZ = clamp(pz, -zr, zr);
  ammoRay = { o: r.o, d: r.d, p: [px, py, st.aimZ], ux, uy, slope: clamp(proj > 1e-6 ? dz / proj : 0, -RAY_SLOPE, RAY_SLOPE) };
  aimMoved();
}
// the round's flight starts at the camera: a short straight run from just in front of it to where the section's own path
// begins (when that begins in front of the camera), so the tracer is seen leaving the viewer
function rayStart(res, ray) {
  const main = res.tracks.find(t => t.role === 'main'); if (!main || main.pts.length < 2) return;
  const p0 = main.pts[0], k = V.S * 0.05, mx = ray.o[0] + ray.d[0] * k, my = ray.o[1] + ray.d[1] * k;
  const dxs = p0.x - mx, dys = p0.y - my, len = Math.hypot(dxs, dys);
  if (!(len > V.S * 1e-3) || dxs * ray.ux + dys * ray.uy <= 0) return;
  const v0 = Math.max(p0.v, 1), a = Math.atan2(dys, dxs), add = [];
  for (let i = 0; i < 4; i++) { const f = i / 4; add.push(Object.assign({}, p0, { x: mx + dxs * f, y: my + dys * f, t: p0.t - len * (1 - f) / v0, a })); }
  main.pts.unshift(...add);
}
// and its depth runs along the ray, so what the round passes in front of or behind in 3D is what it passes
function rayZ(res, ray) {
  for (const tr of res.tracks) {
    if (!(tr.role === 'main' || tr.role === 'jet' || tr.role === 'pellet') || !tr._cum || !tr.pts.length) continue;
    const i = nearestIdx(tr, ray.p[0], ray.p[1])[0];
    tr._z0 = ray.p[2] - ray.slope * tr._cum[i]; tr._zs = ray.slope + (tr.role === 'pellet' ? tr._zs : 0);
  }
}
// what a shot needs to be played: its events (local times), where it hits, the paths drawn behind it
function prepShot(res) {
  const extra = [];
  for (const tr of res.tracks) if (tr.role === 'main' || tr.role === 'jet' || tr.role === 'pellet') for (const L of tr.layers) if (L.end === 'exit' && L.x1 != null) extra.push({ t: L.t1, type: 'exit', x: L.x1, y: L.y1, mat: L.mat, role: tr.role, track: tr.id, part: L.part });
  const after = res.after || { groups: [] }, W = st.world;
  for (const G of after.groups) {
    if (!G || !G.kicks) continue;
    const thrown = G.dv > 2.5 && !G.shredded;
    for (const k of G.kicks) extra.push({ t: k.t, type: 'kick', grp: G.i, k, thrown });
    if (G.shredded) {
      const tk = G.kicks.length ? Math.max(...G.kicks.map(k => k.t)) : 0, ck = res.events.find(e => e.type === 'cook' && e.grp === G.i);
      const vx = G.kicks.reduce((a, k) => a + k.vx, 0), vy = G.kicks.reduce((a, k) => a + k.vy, 0);
      extra.push({ t: ck ? ck.t + 2e-4 : tk, type: 'shred', grp: G.i, vx: clamp(vx, -40, 40), vy: clamp(vy, -40, 40), dv: G.dv, hot: !!ck });
    }
    if (G.melted && !G.shredded) { const f = res.events.find(e => e.type === 'fire' && e.grp === G.i); extra.push({ t: (f ? f.t : 0) + 1e-4, type: 'melt', grp: G.i }); }
  }
  // pieces cut off from the ground fall, or get thrown by the blast
  for (const f of after.falls || []) extra.push({ t: f.t * (1 + 1e-9) + 1e-12, type: 'fall', f });
  // a hypervelocity round turns into plasma from the instant it touches: the physics sets its blast off where it ends
  // up (often a few cm in, a few hundred picoseconds later), but on screen the fireball and the vaporised hole start
  // forming at first contact. Within the fireball's own forming time (ms to s) that shift does not show, except at
  // extreme slow motion, where it would leave the round sitting in the wall with nothing happening.
  const shown = new Map();
  for (const e of res.events) {
    if (e.type !== 'boom' || !e.hot || !(e.W > 0)) continue;
    let imp = null;
    for (const f of res.events) if (f.type === 'impact' && f.t <= e.t && (!imp || f.t > imp.t) && (f.role === 'main' || f.role === 'jet')) imp = f;
    const tfE = 1.48e-3 * Math.cbrt(e.W);
    if (!imp || e.t - imp.t > tfE * 0.02 || e.t - imp.t <= 0) continue;
    shown.set(e, Object.assign({}, e, { t: imp.t, x: imp.x + (e.x - imp.x) * 0.35, y: imp.y + (e.y - imp.y) * 0.35 }));
    for (const p of W.parts) for (const h of p.holes) if (h.shot === res.shot && h.kind === 'vapor' && h.t === e.t) h.tv = imp.t;
  }
  const crum = [];
  for (const p of W.parts) for (const h of p.holes) if (h.shot === res.shot) crum.push({ t: h.tv != null ? h.tv : h.t, type: 'crumble', part: p, hole: h });
  if (V.planCrumble) V.planCrumble(crum);
  for (const c of crum) extra.push(c);
  const ev = res.events.map(e => shown.get(e) || e).concat(extra).sort((a, b) => a.t - b.t);
  const hit = res.events.find(e => e.type === 'impact' && (e.role === 'main' || e.role === 'jet'));
  const pathTracks = res.tracks.filter(t => (t.role === 'main' || t.role === 'jet' || t.role === 'pellet') && t.pts.length > 1);
  // where the camera should stop chasing: the lead track's last contact with the target
  const lead = res.tracks.find(t => t.role === 'jet') || res.tracks.find(t => t.role === 'main');
  let hold = null;
  if (lead && lead.layers.length) { const L = lead.layers[lead.layers.length - 1]; hold = L.end === 'exit' && L.x1 != null ? { t: L.t1, x: L.x1, y: L.y1 } : null; }
  const firstHit = hit || res.events.find(e => e.type === 'impact') || res.events[0];
  let t0 = Infinity, t1 = -Infinity;
  for (const tr of res.tracks) if (tr.pts.length) { t0 = Math.min(t0, tr.pts[0].t); t1 = Math.max(t1, tr.pts[tr.pts.length - 1].t); }
  for (const e of ev) { t0 = Math.min(t0, e.t); t1 = Math.max(t1, e.t); }
  if (!isFinite(t0)) { t0 = 0; t1 = 0; }
  const before = {}; for (const g of after.groups || []) if (g.inj) before[g.i] = g.inj.before;
  return { res, ev, hit, hold, pathTracks, before, t0, t1, tHit: firstHit ? firstHit.t : t0 };
}
// shift a local {t, ...} onto the round's clock
const onClock = (o, off) => o ? Object.assign({}, o, { t: o.t + off }) : null;
function newRound() {
  const R = {
    shots: [], F0: V.roundStart(), tape: { f: [], cS: [], t: [], T: [], ck: [], bs: [], bb: [], fe: [] }, cS: 0,
    t: 0, T: 0, tl: null, ev: [], ei: 0, tEnd: 0, tHit: 0, hit: null, hold: null, tailW: 0, feff: 1,
    cine: !reduce, trail: new Map(), pathIdx: new Map(), at: null, dir: 1, ri: 0, ended: false, onDone: null,
  };
  st.round = R;
  V.damageReset();
  return R;
}
// the round's timeline, events and paths, from its shots
function roundRebuild(R) {
  R.tl = buildTimeline(R.shots);
  R.tEnd = Math.max(...R.shots.map(s => s.t1 + s.off));
  const S = R.shots[R.shots.length - 1];
  R.tHit = S.tHit + S.off; R.hit = onClock(S.hit, S.off); R.hold = onClock(S.hold, S.off);
  const all = [];
  R.pathIdx = new Map();
  for (const s of R.shots) for (const tr of s.pathTracks) { R.pathIdx.set(s.res.shot + ':' + tr.id, all.length); all.push(tr.pts.map((p, i) => [p.x, p.y, zAtIdx(tr, i)])); }
  V.setPaths(all);
}
function addShot(res, onDone, snap) {
  let R = st.round;
  const fresh = !R || !R.shots.length || st.mode !== 'sandbox' || R.ended && !lastBusy || R.shots.length >= MAX_SHOTS;
  if (fresh) R = newRound();
  const S = prepShot(res);
  S.off = R.shots.length ? R.t : 0; S.f = V.frameNo + 1; S.snap = snap;
  R.shots.push(S);
  // its events join the ones still to come
  const done = R.ev.slice(0, R.ei), rest = R.ev.slice(R.ei).concat(S.ev.map(e => ({ e, s: S, at: e.t + S.off })));
  rest.sort((a, b) => a.at - b.at);
  R.ev = done.concat(rest);
  roundRebuild(R);
  if (R.shots.length === 1) { R.t = R.tl.ts[0]; R.T = 0; } else R.T = invTime(R.tl, R.t);
  R.tailW = 0; R.ended = false; R.onDone = onDone || null;
  st.play = R;
  clk.t0 = R.tHit; clk.t = R.t; TC.paused = false;
  V.resetFollow(); V.setLive(true);
  // sandbox shots come from the camera: it stays where the player put it, so the next click aims from the same place
  if (st.mode === 'sandbox' && !st.bcam) V.holdCam();
  if (st.bcam) {
    // the run-up to the hit, slowed to a few seconds whatever the speed, so the target comes at you
    const mt = res.tracks.find(t => t.role === 'main') || res.tracks.find(t => t.role === 'pellet');
    const r = roundSize(mt && mt.spec && mt.spec.d ? mt.spec : null);
    const p0 = mt && mt.pts[0], run = p0 && S.hit ? Math.hypot(S.hit.x - p0.x, S.hit.y - p0.y) : 0;
    const Tw = clamp(run / (V.S * 0.08), 2.5, 5), span = R.tHit - R.t;
    R.bc = { Lr: r.Lr, rate: span > 0 && !reduce ? span / Tw : 0, spin: 0, last: null, b: 0, shot: res.shot }; R.bc.run = R.bc.rate > 0;
    V.bulletCam(true, r.Lr); V.preview(null);
  } else R.bc = null;
  if (fresh) { V.peopleStart(res.shot, S.before); tapeRec(R, 0); }
  $('pop').hidden = true; $('stageTip').classList.add('gone');
  sndShot(AMMO_BY[res.ammo.id] || st.ammo);
  updateAim(); setButtons(); kick();
}
function skipPlay() {
  const R = st.round; if (!R) return;
  if (R.at != null) { R.at = R.tape.cS[R.tape.cS.length - 1]; R.dir = 1; TC.paused = false; kick(); return; }
  const p = st.play; if (!p) return;
  p.T = p.tl.total + p.tl.tail; p.t = p.tEnd; p.tailW = 99; if (p.bc) p.bc.run = false; TC.paused = false; kick();
}
// ---- going back in time. Every frame of the round is written down (tapeRec here, V.record for the view); going back
// reads those frames back (the screen clock cS picks the frame), so it runs at the pace it was watched at
function tapeRec(R, dS) {
  const tp = R.tape; R.cS += dS;
  tp.f.push(V.frameNo); tp.cS.push(R.cS); tp.t.push(R.t); tp.T.push(R.T); tp.ck.push(clk.t);
  tp.bs.push(R.bc ? R.bc.spin : 0); tp.bb.push(R.bc ? R.bc.b : 0); tp.fe.push(R.feff || 1);
}
function canRewind() { const R = st.round; return !!(R && R.tape.f.length > 1 && st.mode === 'sandbox'); }
// dir: -1 back, 1 forward (towards the live edge)
function timeRun(dir) {
  const R = st.round; if (!canRewind()) return;
  if (R.at == null) {
    if (dir > 0) { TC.paused = false; kick(); syncNow(); return; }
    R.at = R.cS; R.ri = R.tape.f.length - 1;
  }
  R.dir = dir; TC.paused = false; st.play = R; V.setLive(false);
  $('pop').hidden = true;
  setButtons(); kick(); syncNow();
}
function replayStep(R, dS) {
  const tp = R.tape, n = tp.f.length;
  R.at += dS * R.dir;
  if (R.at <= tp.cS[0]) { R.at = tp.cS[0]; if (R.dir < 0) { TC.paused = true; R.dir = 1; syncNow(); } }
  if (R.at >= tp.cS[n - 1]) { showFrame(R, n - 1, 0); toLive(R); return; }
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tp.cS[m] <= R.at) lo = m; else hi = m - 1; }
  const span = lo + 1 < n ? tp.cS[lo + 1] - tp.cS[lo] : 0;
  showFrame(R, lo, span > 0 ? (R.at - tp.cS[lo]) / span : 0);
}
function showFrame(R, i, a) {
  const tp = R.tape, j = Math.min(i + 1, tp.f.length - 1), lin = k => tp[k][i] + (tp[k][j] - tp[k][i]) * a;
  R.ri = i;
  V.seek(tp.f[i], tp.f[j] === tp.f[i] + 1 ? a : 0);
  R.t = lin('t'); R.T = lin('T'); clk.t = lin('ck'); R.feff = tp.fe[i];
  if (R.bc) { R.bc.spin = lin('bs'); R.bc.b = lin('bb'); R.bc.run = false; }
  drawShot(R, R.t, 0, true);
}
// caught up with the live edge
function toLive(R) {
  R.at = null; V.goLive();
  st.play = R.ended ? null : R;
  V.setLive(!R.ended);
  if (R.ended) { refresh(); showPop(R.shots[R.shots.length - 1].res); }
  setButtons(); syncNow();
}
// fired while looking back: the moment on screen becomes now, and shots fired after it never happened
function branchHere(R) {
  const tp = R.tape, i = R.ri, f = tp.f[i];
  const k = R.shots.findIndex(s => s.f > f);
  if (k >= 0) { worldRestore(R.shots[k].snap); R.shots.length = k; }
  V.goLive(f);
  for (const key in tp) tp[key].length = i + 1;
  R.t = tp.t[i]; R.T = tp.T[i]; clk.t = tp.ck[i]; R.cS = tp.cS[i]; R.at = null; R.dir = 1;
  if (!R.shots.length) { st.round = null; st.play = null; V.setPaths([]); return; }
  const last = R.shots[R.shots.length - 1].res;
  st.res = st.lastRes = last;
  R.ev = [];
  for (const s of R.shots) for (const e of s.ev) R.ev.push({ e, s, at: e.t + s.off });
  R.ev.sort((a, b) => a.at - b.at);
  R.ei = 0; while (R.ei < R.ev.length && R.ev[R.ei].at <= R.t) R.ei++;
  roundRebuild(R);
  R.T = invTime(R.tl, R.t);
  R.ended = false; R.tailW = 0; st.play = R; V.setLive(true);
  if (R.bc) R.bc.run = false;
  $('results').hidden = true; $('pop').hidden = true;
}
function trackById(res, id) { return res.tracks.find(t => t.id === id); }
const FXK = {
  metal: { col: '#6c737c', sparks: true, speed: 0.55, size: 0.0028 }, era: { col: '#5f6b33', sparks: true, speed: 0.7, size: 0.005 },
  ceramic: { col: '#eeeae2', dust: '#f2efe8', speed: 0.6, size: 0.0035 }, glass: { col: '#d8f1ff', speed: 0.7, size: 0.004, n: 1.6 },
  masonry: { col: '#a8553f', dust: '#b39a86', speed: 0.5, size: 0.006 }, concrete: { col: '#8e928f', dust: '#a9a8a2', speed: 0.5, size: 0.006 },
  stone: { col: '#8d8a86', dust: '#aaa69f', speed: 0.5, size: 0.006 }, soil: { col: '#7a5a3a', dust: '#8c7356', speed: 0.45, size: 0.006 },
  wood: { col: '#9b6a3a', speed: 0.55, size: 0.005 }, board: { col: '#d9d3c8', dust: '#dcd6cc', speed: 0.45, size: 0.004 }, paper: { col: '#e8e2d2', speed: 0.4, size: 0.004 },
  fluid: { col: '#cfe9ff', speed: 0.6, size: 0.003, n: 1.4 }, soft: { col: '#e8c36a', speed: 0.35, size: 0.004, n: 0.6 },
  fabric: { col: '#d7b740', dust: '#d8cfa8', speed: 0.35, size: 0.003 }, composite: { col: '#3b3d41', speed: 0.45, size: 0.003 },
  polymer: { col: '#cfd4d8', speed: 0.5, size: 0.003 }, misc: { col: '#4d5257', sparks: true, speed: 0.5, size: 0.003 },
};
function fxHit(kind, mat, x, y, z, dx, dy, E, scale, exit) {
  const k = FXK[kind]; if (!k || !V) return;
  const lg = Math.log10(Math.max(E, 1));
  const n = Math.round(clamp(3 + lg * 3, 3, 34) * scale * (k.n || 1) * (reduce ? 0.4 : 1));
  const col = (mat && mat.color) || k.col;
  V.burst(x, y, z, dx, dy, { n, color: col, speed: k.speed * (0.7 + lg * 0.08), spread: exit ? 0.7 : 1.25, size: k.size * (0.7 + lg * 0.1), life: 2.4 });
  if (k.sparks && !exit) V.spark(x, y, z, dx, dy, Math.round(clamp(lg * 4, 4, 40) * scale), 1.0);
  if (k.dust) V.puff(x, y, z, k.dust, V.S * clamp(0.02 + lg * 0.012, 0.03, 0.2) * scale, { max: 1.8, op: 0.5 });
  if (kind === 'fluid') V.puff(x, y, z, '#e8f6ff', V.S * 0.05 * scale, { max: 0.8, op: 0.45 });
}
let lastBoom = null;
function handleEvent(e, res) {
  const tr = trackById(res, e.track);
  const z = tr && tr._cum ? zAtPoint(tr, e.x, e.y) : st.aimZ;
  const mat = MAT[e.mat] || null, kind = mat ? mat.kind : null;
  let dx = 1, dy = 0;
  if (tr && tr.pts.length) { const q = tr.pts[Math.min(tr.pts.length - 1, lowerBound(tr.pts.map(p => p.t), e.t))]; dx = Math.cos(q.a); dy = Math.sin(q.a); }
  const E = e.v && tr ? 0.5 * tr.m0 * e.v * e.v : 1000;
  const major = e.role === 'main' || e.role === 'jet' || e.role === 'pellet';
  switch (e.type) {
    case 'impact':
      if (!major && Math.random() < 0.6) break;
      if (kind) fxHit(kind, mat, e.x, e.y, z, -dx, -dy, E, major ? 1 : 0.3, false);
      if (major && kind && e.v > 2500 && kind !== 'fluid' && kind !== 'soft' && kind !== 'fabric' && kind !== 'paper') V.ejecta(e.x, e.y, z, -dx, -dy, e.v, E, (mat && mat.color) || FXK[kind].col);
      if (major) sndImpact(kind, E);
      if (e.role === 'main' && E > 2e5 && !reduce) V.shake(Math.min(0.8, Math.log10(E / 2e5) * 0.2 + 0.1));
      break;
    case 'exit':
      if (kind && kind !== 'fluid') fxHit(kind, mat, e.x, e.y, z, dx, dy, Math.max(E, 2000), 0.7, true);
      break;
    case 'ricochet': V.spark(e.x, e.y, z, dx, dy, 24, 0.9); if (e.role === 'main') sndRicochet(); break;
    case 'boom': case 'era': {
      const G = e.grp != null && st.world.groups ? st.world.groups[e.grp] : null, bz = G ? G.zc : z;
      lastBoom = { x: e.x, y: e.y, z: bz, rf: e.rf || 1.5 * Math.cbrt(e.W || 0.1), t: e.t, shot: res.shot };
      V.explode({ x: e.x, y: e.y, z: bz, W: e.W, rf: e.rf, hot: e.hot, cook: e.cook, era: e.type === 'era' });
      // the round itself going off (not a cook-off or armour tile): its case tears apart
      if (e.type === 'boom' && e.grp == null && !e.cook && V.casingBurst) {
        const mt = res.tracks.find(t => t.role === 'main' && t.end === 'detonated' && t.pts.length && Math.abs(t.pts[t.pts.length - 1].t - e.t) < 1e-3);
        const sp = mt && mt.spec, fill = sp ? (sp.he && sp.he.kg) || (sp.heat && sp.heat.kg) || 0 : 0;
        if (mt && fill > 0) {
          const q = mt.pts[mt.pts.length - 1];
          V.casingBurst({ x: q.x, y: q.y, z: zAtIdx(mt, mt.pts.length - 1), ang: q.a, D: q.D || mt.D0, L: projOf(mt, q, 0).L, caseKg: Math.max(0.05, mt.m0 - fill), fillKg: fill, col: SA.paintOf ? SA.paintOf(SA.artOf(mt)) : null });
        }
      }
      if (!reduce) V.shake(0.3 + Math.log10(Math.max(e.W || 0.1, 0.01) * 10) * 0.18);
      sndBoom(e.W || 1);
      break;
    }
    case 'crumble': {
      const from = lastBoom && lastBoom.shot === res.shot && Math.abs(lastBoom.t - e.t) < 1e-6 ? lastBoom : null;
      V.crumble(e.part, e.hole, from);
      break;
    }
    case 'kick': V.rigKick(e.grp, e.k, e.thrown); break;
    case 'shred': V.rigShred(e.grp, e); break;
    case 'melt': V.rigMelt(e.grp); break;
    case 'fall': V.fall(e.f); break;
    case 'fire': V.rigFire(e.grp, e.kg); sndFire(); break;
    case 'wound': V.wound(e.grp, e.zone, e.lvl, e.x, e.y, z, res.shot); break;
    case 'hurt': {
      const mt = res.tracks.find(t => t.role === 'jet') || res.tracks.find(t => t.role === 'main');
      const dir = mt && mt.pts.length > 1 ? Math.sign(mt.pts[mt.pts.length - 1].x - mt.pts[0].x) || 1 : 1;
      V.hurt(e.grp, e.lvl, e.zl, dir);
      break;
    }
    case 'cook': sndBoom(2); break;
    case 'heat': V.puff(e.x, e.y, z, '#ffffff', V.S * 0.06, { fire: true, max: 0.35, op: 1, rise: 0 }); V.spark(e.x, e.y, z, dx, dy, 18, 0.5); sndBoom(0.5); break;
    case 'shatter': case 'breakup': V.spark(e.x, e.y, z, dx, dy, 20, 0.9); break;
    case 'caught': V.spark(e.x, e.y, z, -dx, -dy, 16, 1.2); sndImpact('metal', 1e5); break;
    case 'goal': if (st.mode === 'sandbox') break; $('stage').classList.remove('hit'); void $('stage').offsetWidth; $('stage').classList.add('hit'); break;
  }
}
let raf = 0, lastNow = 0, lastBusy = false;
function kick() { if (!raf && V) raf = requestAnimationFrame(frame); }
function frame(now) {
  raf = 0;
  const raw = lastNow ? (now - lastNow) / 1000 : 1 / 60, dt = clamp(raw, 0, 0.05); lastNow = now;
  const R = st.round, dS = TC.paused ? 0 : dt;
  let rec = false;
  if (R && R.at != null) replayStep(R, dS);
  else {
    // a frame is written down while the round plays and while what it set off is still moving
    rec = !!(R && dS > 0 && (st.play || lastBusy));
    if (rec) V.tick();
    const p = st.play;
    if (p) {
      let t, done;
      if (p.bc && p.bc.run) {
        t = Math.min(p.tHit, p.t + dS * p.bc.rate); done = false; p.feff = 1 / p.bc.rate;
        if (t >= p.tHit) p.bc.run = false;
        p.T = invTime(p.tl, t);
      } else if (TC.auto) {
        p.T += dS;
        t = Math.max(p.t, simTime(p.tl, Math.min(p.T, p.tl.total)));
        const f = autoFactor(p.tl, Math.min(p.T, p.tl.total)); if (f) p.feff = f;
        done = p.T >= p.tl.total + p.tl.tail;
      } else {
        // one clock, F times slower than real time; the run-up to the impact goes at the auto pace until it is
        // close enough to watch at this speed (else a bullet at 1e9 x slower would take years to arrive)
        t = p.t + dS / TC.F;
        const lead = p.tHit - 1.2 / TC.F;
        if (p.t < lead) t = Math.min(lead, Math.max(t, simTime(p.tl, Math.min(p.T + dS, p.tl.total))));
        if (t >= p.tEnd) p.tailW += dS;
        done = p.tailW >= 0.6;
        p.feff = TC.F;
      }
      p.t = t; p.T = TC.auto ? p.T : invTime(p.tl, t);
      clk.t = t;
      while (p.ei < p.ev.length && p.ev[p.ei].at <= t) { const x = p.ev[p.ei++]; handleEvent(x.e, x.s.res); }
      drawShot(p, t, dt);
      if (done) endPlay();
    } else if (clk.t0 != null && dS > 0) clk.t += TC.auto ? dS * V.sm : dS / TC.F;
  }
  if (LZ.on || LZ.beam || lasBusy) lasTick(lasSlow ? clamp(raw, 0, 0.5) : dt);
  const busy = V.frame(dt, TC);
  if (rec && st.round === R) { V.record(); tapeRec(R, dS); }
  lastBusy = busy;
  syncTimebar(now);
  if ((st.play && !TC.paused) || busy || LZ.beam || (lasBusy && !lasSlow)) kick();
  else if (lasBusy) { if (!slowT) slowT = setTimeout(() => { slowT = 0; kick(); }, 250); }
  else lastNow = 0;
}
// rp: replaying (what was written down sets the bullet cam's spin and blend)
function drawShot(p, t, dt, rp) {
  V.updateDamage(progFn(t));
  capRefresh(t);
  V.beginProj();
  const fr = [];
  let focus = null, focusA = 0;
  const tTail0 = TC.auto ? simTime(p.tl, Math.max(0, Math.min(p.T, p.tl.total) - 0.06)) : Math.max(p.tl.ts[0], t - Math.min(0.03 / TC.F, 2e-4));
  const lastS = p.shots[p.shots.length - 1];
  for (const s of p.shots) {
    const tl = t - s.off, tTail = tTail0 - s.off, sk = s.res.shot + ':';
    for (const tr of s.res.tracks) {
      const q = trackAt(tr, tl);
      const role = tr.role;
      if (!q) { const pi = p.pathIdx.get(sk + tr.id); if (pi != null) V.pathOff(pi); continue; }
      const z = zAtIdx(tr, q.i, q.f);
      if (role === 'main' || role === 'pellet' || role === 'jet') {
        const pi = p.pathIdx.get(sk + tr.id);
        if (pi != null) V.pathTo(pi, q.i, q.x, q.y, z);
        if ((role === 'main' || role === 'jet') && (s === lastS || !focus)) { focus = [q.x, q.y, z]; const fa = q.b ? Math.atan2(q.b.y - q.q.y, q.b.x - q.q.x) : q.q.a; if (isFinite(fa)) focusA = fa; }
        if (q.done && !(role !== 'jet' && tr.end === 'stopped')) continue;
        const a = q.b ? Math.atan2(q.b.y - q.q.y, q.b.x - q.q.x) : q.q.a;
        if (role === 'jet') { const p0 = tr.pts[0]; V.proj({ key: 'j' + s.res.shot + '_' + tr.id, jet: { x: p0.x, y: p0.y }, x: q.x, y: q.y, z, ang: a, D: tr.D0 || 0.003 }); }
        else {
          const o = projOf(tr, q.q, z); o.x = q.x; o.y = q.y; o.ang = isFinite(a) ? a : q.q.a;
          // fast enough to light up the air: a glow around it and a plasma streak behind
          const vq = q.q.v || 0, air = !st.world.vac && !(st.world.medium && st.world.medium.id === 'water');
          o.v = vq; o.glow = air && !q.done ? clamp((vq - 2500) / 7500, 0, 1) : 0;
          if (p.bc && role === 'main' && s === lastS) {
            o.hero = true; o.mach = air && !q.done ? vq / 343 : 0;
            if (!rp && SPUN.has(o.art) && !q.done) {
              // rifling spin, tied to the distance travelled but never faster than 2 turns a second on screen
              const ls = p.bc.last; if (ls) p.bc.spin += Math.min(Math.hypot(q.x - ls[0], q.y - ls[1]) / TWIST * 6.2832, 12.566 * dt);
              p.bc.last = [q.x, q.y];
            }
            o.spin = p.bc.spin;
          }
          V.proj(o);
          const tk = sk + tr.id;
          if (o.glow > 0 && !rp) {
            const pv = p.trail.get(tk);
            if (pv) V.trail(pv[0], pv[1], pv[2], q.x, q.y, z, vq, o.D, role === 'pellet');
            p.trail.set(tk, [q.x, q.y, z]);
          } else p.trail.delete(tk);
        }
      } else {
        if (q.done) continue;
        const qt = trackAt(tr, tTail) || { x: tr.pts[0].x, y: tr.pts[0].y, i: 0, f: 0 };
        fr.push({ x: q.x, y: q.y, z, tx: qt.x, ty: qt.y, tz: zAtIdx(tr, qt.i, qt.f), s: (q.q.D || tr.D0 || 0.003) * 0.6, c: role === 'frag' ? [0.42, 0.43, 0.45] : [0.66, 0.68, 0.71], rot: tr.id * 1.7 + tl * 4000 });
      }
    }
  }
  V.endProj(); V.setFrags(fr);
  if (p.bc && focus) {
    if (!p.cine) { if (!p.bc.held && p.hit) { p.bc.held = true; const c = chasePose(p.hit.x, p.hit.y, st.aimZ, focusA, p.bc.Lr, 1); V.bcamPose(c.pos, c.tgt); } }
    else {
      if (!rp && t >= p.tHit) p.bc.b = Math.min(1, p.bc.b + dt / 0.9);
      const b = p.bc.b * p.bc.b * (3 - 2 * p.bc.b), c = chasePose(focus[0], focus[1], focus[2], focusA, p.bc.Lr, b);
      V.bcamPose(c.pos, c.tgt);
    }
  } else if (p.cine && focus) {
    const pre = p.hit && t < p.hit.t;
    const Vw = st.world.view, mx = (Vw[2] - Vw[0]) * 0.08, my = (Vw[3] - Vw[1]) * 0.08;
    const fp = pre ? [p.hit.x, p.hit.y, st.aimZ] : p.hold && t > p.hold.t ? [p.hold.x, p.hold.y, st.aimZ] : [clamp(focus[0], Vw[0] - mx, Vw[2] + mx), clamp(focus[1], Vw[1] - my, Vw[3] + my), focus[2]];
    V.follow(fp[0], fp[1], fp[2], V.S * (st.src === 'bench' ? 0.62 : 0.6), dt || 1 / 60);
  }
}
function endPlay() {
  const p = st.play; st.play = null; p.ended = true;
  while (p.ei < p.ev.length) { const x = p.ev[p.ei++]; handleEvent(x.e, x.s.res); }
  const res = p.shots[p.shots.length - 1].res;
  refresh(); V.setLive(false);
  finishPaths(p);
  if (st.mode !== 'sandbox') showPop(res);   // the sandbox has no banner: you see what happened
  if (res.goalHit) sndGoal(); else sndHeld();
  if (st.mode === 'sandbox') showResults(res);
  setButtons();
  if (queuedFire) { const q = queuedFire; queuedFire = null; setTimeout(() => shoot(q), 0); }
  if (p.onDone) p.onDone(res);
  $('gl').setAttribute('aria-label', `${res.verdict.title}. ${res.verdict.detail}`);
}
function finishPaths(R) {
  // put each path's head back on its last real point
  for (const s of R.shots) for (const tr of s.pathTracks) {
    const i = R.pathIdx.get(s.res.shot + ':' + tr.id); if (i == null) continue;
    const n = tr.pts.length - 1, q = tr.pts[n];
    V.pathTo(i, n, q.x, q.y, zAtIdx(tr, n));
  }
}
function showPop(res) {
  const el = $('pop');
  el.className = 'pop ' + (res.goalHit ? 'in' : 'out');
  el.innerHTML = `<b>${esc(res.verdict.title)}</b><span>${esc(res.verdict.detail)}</span>`;
  el.hidden = false;
  clearTimeout(showPop.t); showPop.t = setTimeout(() => { el.hidden = true; }, 4200);
}

// ------------------------------------------------------------------ results
const endWord = e => ({ vaporised: 'turned to plasma', stopped: 'stopped', consumed: 'used up', detonated: 'blew up', caught: 'caught', spent: 'jet spent', shatter: 'shattered', breakup: 'broke up' }[e] || e);
function showResults(res) {
  $('results').hidden = false;
  const t = $('rTitle'); t.textContent = res.verdict.title; t.className = res.goalHit ? 'in' : 'out';
  $('rDetail').textContent = ' ' + res.verdict.detail;
  graph(res);
  const tb = $('rLayers'); tb.innerHTML = '';
  const rows = res.layers.slice(0, 18);
  for (const L of rows) {
    const m = MAT[L.mat], tr = document.createElement('tr'), part = st.world.parts[L.part];
    const stopped = L.end && L.end !== 'exit';
    if (stopped) tr.className = 'stop';
    const took = L.eOut != null ? Math.max(0, L.eIn - L.eOut) : L.eIn;
    const who = part && part.raw && part.raw.who ? part.raw.zone : null, ZN = { head: 'head', chest: 'chest', abdomen: 'belly', arm: 'arm', leg: 'leg', gear: 'helmet' };
    tr.innerHTML = `<td><i style="background:${m && m.color ? m.color : '#888'}"></i>${esc(who && who !== 'gear' ? L.label + ' (' + (ZN[who] || who) + ')' : L.label)}${L.by === 'jet' ? ' (jet)' : ''}</td><td>${fmtLen(L.len || 0)}${part && !part.bg && !who && Math.abs((L.len || 0) - part.thick) > part.thick * 0.08 && L.end === 'exit' ? `<small>${fmtLen(part.thick)} plate</small>` : ''}</td><td>${fmtV(L.vIn)} &rarr; ${stopped ? esc(endWord(L.end)) : fmtV(L.vOut || 0)}</td><td>${L.by === 'jet' ? '-' : fmtE(took)}</td>`;
    tb.appendChild(tr);
  }
  if (!rows.length) tb.innerHTML = '<tr><td colspan="4">It never touched the target.</td></tr>';
  // line-of-sight summary
  const solid = res.layers.filter(L => L.by !== 'jet' && st.world.parts[L.part] && !st.world.parts[L.part].bg);
  const los = solid.reduce((s, L) => s + (L.len || 0), 0), areal = solid.reduce((s, L) => s + (MAT[L.mat] ? MAT[L.mat].rho : 0) * (L.len || 0), 0);
  $('rLos').innerHTML = solid.length ? `Along the line of fire it went through <b>${solid.length} layer${solid.length > 1 ? 's' : ''}</b>, <b>${fmtLen(los)}</b> of material weighing <b>${Math.round(areal).toLocaleString('en-US')} kg/m²</b> (as heavy as ${fmtLen(areal / 7850)} of steel).` : '';
  peopleReport(res);
  damageReport(res);
  recovered(res);
  $('rFact').innerHTML = `<b>Did you know?</b> ${esc(st.src === 'bench' ? st.map.fact : st.preset.fact)}`;
  $('rAmmoInfo').textContent = `${st.ammo.name}: ${st.ammo.info || ''}`;
  ballisticLimit(res);
}
// the people inside: what happened to each of them, and what the armour did for them
function peopleReport(res) {
  const el = $('rPeople'), ppl = res.after ? res.after.groups.filter(g => g.person && g.inj) : [];
  if (!ppl.length) { el.hidden = true; el.innerHTML = ''; return; }
  const cnt = [0, 0, 0, 0, 0];
  for (const G of ppl) cnt[G.inj.lvl]++;
  const sum = [4, 3, 2, 1, 0].filter(l => cnt[l]).map(l => `${cnt[l]} ${Phys.STATUS[l].toLowerCase()}`).join(', ');
  const kJ = E => E >= 1e6 ? `${(E / 1e6).toFixed(1)} MJ` : E >= 1000 ? `${(E / 1000).toFixed(E < 1e4 ? 1 : 0)} kJ` : `${Math.round(E)} J`;
  const kPa = P => `${Math.round(P).toLocaleString('en-US')} kPa`;
  const rows = ppl.map(G => {
    const j = G.inj, lines = [];
    const explained = (j.E0 > 0 && j.inLine) || j.P0 > 5;
    const cause = j.causes && j.causes.length ? j.causes.map(c => c.txt).join('; ') : explained ? '' : 'Nothing reached them.';
    if (cause) lines.push(cause.charAt(0).toUpperCase() + cause.slice(1) + (/[.!]$/.test(cause) ? '' : '.'));
    // the round
    if (j.E0 > 0 && j.inLine) {
      if (j.reached && j.Er > 0) {
        const pct = clamp(Math.round((1 - j.Er / j.E0) * 100), 0, 100);
        lines.push(`The round hit the armour with <b>${kJ(j.E0)}</b> and still had <b>${kJ(j.Er)}</b> when it reached them: the armour took <b>${pct}%</b>.`);
      } else lines.push(`The armour stopped the round: it hit with <b>${kJ(j.E0)}</b> and none of that reached them.`);
    } else if (j.E0 > 0 && !j.inLine && !(j.P0 > 5)) lines.push('They were not in the line of fire.');
    // the blast
    if (j.P0 > 5) {
      const cut = j.P0 > 0 ? clamp(Math.round((1 - j.P / j.P0) * 100), 0, 100) : 0;
      lines.push(j.P < j.P0 * 0.97 ? `The blast was <b>${kPa(j.P0)}</b> outside and <b>${kPa(j.P)}</b> where they were: the armour cut it by <b>${cut}%</b>.` : `The blast reached them at full strength: <b>${kPa(j.P)}</b>.`);
    }
    if (j.nFrag) lines.push(`${j.nFrag} fragment${j.nFrag > 1 ? 's' : ''} hit them.`);
    // without it
    if (j.bare > j.lvl) lines.push(`Without the armour: <b class="p-l${j.bare}">${Phys.STATUS[j.bare]}</b>.`);
    else if (j.lvl > 0 && j.bare === j.lvl && (j.E0 > 0 || j.P0 > 5)) lines.push(`Without the armour it would have been the same: <b class="p-l${j.bare}">${Phys.STATUS[j.bare]}</b>.`);
    if (j.before && j.before.lvl > 0) lines.push(`Already ${Phys.STATUS[j.before.lvl].toLowerCase()} by an earlier shot.`);
    return `<li><span class="p-badge p-l${j.lvl}">${esc(Phys.STATUS[j.lvl])}</span><b>${esc(G.label)}</b><p>${lines.join(' ')}</p></li>`;
  });
  el.hidden = false;
  el.innerHTML = `<div class="r-sub">People inside: ${esc(sum)}</div><ul>${rows.join('')}</ul>`;
}
function damageReport(res) {
  const el = $('rDamage'), A = res.after;
  if (!A) { el.hidden = true; return; }
  const out = [];
  if (A.hot && A.hot.T > 420) {
    const c = Math.round(A.hot.T - 273);
    out.push(`<li><b>Hottest point:</b> ${c.toLocaleString('en-US')} °C on ${esc(A.hot.label)}${A.hot.melt ? ' (melting)' : A.hot.burn ? ' (burning)' : c > 500 ? ' (glowing)' : ''}.</li>`);
  }
  if (A.melted.length) out.push(`<li><b>Melted:</b> ${A.melted.map(m => esc(m[0])).join(', ')}.</li>`);
  if (A.burned.length) out.push(`<li><b>Burned:</b> ${A.burned.map(m => esc(m[0])).join(', ')}.</li>`);
  if (A.rubble && A.rubble.kg > 0.05) out.push(`<li><b>Broken loose:</b> ${fmtMass(A.rubble.kg * 1000)}${A.rubble.by.length ? ' (' + A.rubble.by.slice(0, 3).map(b => esc(b[0]).toLowerCase() + ' ' + fmtMass(b[1] * 1000)).join(', ') + ')' : ''}.</li>`);
  if (A.falls && A.falls.length) {
    const fs = A.falls.slice().sort((a, b) => b.M - a.M);
    out.push(`<li><b>Knocked loose:</b> ${fs.slice(0, 3).map(f => esc(f.label) + ' (' + fmtMass(f.M * 1000) + (f.dv > 3 ? ', thrown at ' + Math.round(f.dv) + ' m/s' : ', fell') + ')').join('; ')}${fs.length > 3 ? `; and ${fs.length - 3} more` : ''}.</li>`);
  }
  for (const G of A.groups) {
    if (!G || G.person) continue;
    const bits = [];
    if (G.hits) bits.push(`hit ${G.hits} time${G.hits > 1 ? 's' : ''}${G.frags ? ` (${G.frags} by fragments)` : ''}`);
    if (G.cooked) bits.push('its ammunition cooked off');
    if (G.fire) bits.push('caught fire');
    if (G.melted && !G.shredded) bits.push('melted down');
    if (G.shredded) bits.push('was torn apart');
    else if (G.dv > 2.5) bits.push(`was thrown at ${G.dv.toFixed(G.dv < 10 ? 1 : 0)} m/s`);
    else if (G.dv > 0.05) bits.push('was shaken');
    if (G.maxP > 5) bits.push(`felt ${Math.round(G.maxP).toLocaleString('en-US')} kPa of blast`);
    if (!bits.length) continue;
    out.push(`<li><b>${esc(G.label)}:</b> ${bits.join(', ')}.</li>`);
  }
  el.hidden = !out.length;
  el.innerHTML = out.length ? `<div class="r-sub">What else happened</div><ul>${out.join('')}</ul>` : '';
}
function graph(res) {
  const c = $('graph'), g = c.getContext('2d'), w = c.width, h = c.height;
  g.clearRect(0, 0, w, h);
  const tr = res.tracks.find(t => t.role === 'jet') || res.tracks.find(t => t.role === 'main');
  if (!tr || tr.pts.length < 2) return;
  const s = [0]; for (let i = 1; i < tr.pts.length; i++) s.push(s[i - 1] + Math.hypot(tr.pts[i].x - tr.pts[i - 1].x, tr.pts[i].y - tr.pts[i - 1].y));
  const ts = tr.pts.map(p => p.t);
  const sAt = t => s[Math.min(s.length - 1, lowerBound(ts, t))];
  const lay = tr.layers.map(L => ({ a: sAt(L.t0), b: L.t1 != null ? sAt(L.t1) : s[s.length - 1], L }));
  let s0 = 0, s1 = s[s.length - 1];
  if (lay.length) { const a = lay[0].a, b = lay[lay.length - 1].b, span = Math.max(b - a, 0.02); s0 = Math.max(0, a - span * 0.25); s1 = Math.min(s[s.length - 1], b + span * 0.35); }
  const vmax = Math.max(...tr.pts.map(p => p.v)) * 1.25;
  const px = v => 34 + (v - s0) / ((s1 - s0) || 1) * (w - 46), py = v => h - 26 - v / vmax * (h - 40);
  for (const l of lay) { const m = MAT[l.L.mat]; g.fillStyle = m && m.color ? m.color : '#666'; g.globalAlpha = 0.35; const x0 = px(Math.max(l.a, s0)), x1 = px(Math.min(l.b, s1)); g.fillRect(x0, 10, Math.max(1.5, x1 - x0), h - 36); }
  g.globalAlpha = 1;
  g.strokeStyle = 'rgba(255,255,255,.15)'; g.lineWidth = 1; g.beginPath(); g.moveTo(34, 10); g.lineTo(34, h - 26); g.lineTo(w - 10, h - 26); g.stroke();
  g.strokeStyle = tr.role === 'jet' ? '#ffb347' : '#ff7a1a'; g.lineWidth = 2.2; g.beginPath();
  let started = false;
  for (let i = 0; i < tr.pts.length; i++) { if (s[i] < s0 || s[i] > s1) continue; const x = px(s[i]), y = py(tr.pts[i].v); if (started) g.lineTo(x, y); else { g.moveTo(x, y); started = true; } }
  g.stroke();
  g.fillStyle = '#9aa3af'; g.font = '600 18px "Segoe UI", system-ui, sans-serif';
  g.fillText(fmtV(vmax / 1.25), 40, 28);
  g.textAlign = 'right'; g.fillText(fmtLen(s1 - s0), w - 12, h - 6); g.textAlign = 'left';
  g.fillText(tr.role === 'jet' ? 'jet tip' : 'speed', 40, h - 6);
}
function recovered(res) {
  const c = $('recArt'), g = c.getContext('2d'), w = c.width, h = c.height;
  g.clearRect(0, 0, w, h);
  const a = st.ammo, m = res.main, art = a.pellets ? (a.pelletArt || 'shotball') : a.art;
  const round = ROUND_ART.has(art);
  const sp = PREP[a.id];
  let L0 = sp.L || sp.m / (sp.rho * Math.PI * sp.d * sp.d / 4), D0 = sp.d;
  if (a.pellets) L0 = D0 = a.pellets.mm / 1000;
  let len = 90, wid = len * D0 / L0; if (round) len = wid = 40; if (wid > 44) { const k = 44 / wid; wid *= k; len *= k; } wid = Math.max(wid, 4);
  g.globalAlpha = 0.25; SA.drawProj(g, art, 60, h / 2, 0, len, wid); g.globalAlpha = 1;
  const gone = m.end === 'consumed' || m.end === 'shatter' || m.end === 'detonated' || m.end === 'spent' || m.end === 'vaporised';
  if (!gone) SA.drawProj(g, art, 180, h / 2, 0, len * Math.max(0.15, m.lFrac / Math.max(1, m.dRatio * 0.6)), Math.min(60, wid * m.dRatio));
  g.fillStyle = '#9aa3af'; g.font = '600 13px "Segoe UI", system-ui, sans-serif'; g.fillText('before', 40, h - 4); g.fillText(gone ? '' : 'after', 165, h - 4);
  let txt;
  if (m.end === 'vaporised') txt = 'Nothing left: it hit so fast that it turned to plasma, and its energy went off like a bomb.';
  else if (m.end === 'detonated') txt = 'It exploded. The warhead case became fragments.';
  else if (m.end === 'caught') txt = 'Wedged in the slat cage, warhead never fired.';
  else if (gone) txt = res.ammo.heat ? 'A shaped charge spends itself as a metal jet.' : 'Nothing worth recovering: it was used up.';
  else {
    const parts = [`${Math.round(m.mFrac * 100)}% of its mass left`];
    if (m.dRatio > 1.12) parts.push(`flattened to ${m.dRatio.toFixed(1)}x its width`);
    if (m.lFrac < 0.9) parts.push(`${Math.round((1 - m.lFrac) * 100)}% of its length eroded away`);
    if (m.tumbled) parts.push('it tumbled');
    if (m.ricochets) parts.push(`${m.ricochets} ricochet${m.ricochets > 1 ? 's' : ''}`);
    txt = parts.join(', ') + (m.v > 1 && m.end === 'flew' ? `. Still doing ${fmtV(m.v)}.` : '.');
    txt = txt[0].toUpperCase() + txt.slice(1);
  }
  $('recTxt').textContent = txt;
}
// ballistic limit: the slowest impact (same aim, undamaged target) that still gets behind the armour
let limitTok = 0;
async function ballisticLimit(res) {
  const tok = ++limitTok, el = $('rLimit');
  const a = res.ammo;
  if (a.heat) { el.innerHTML = `A shaped-charge jet does not care about speed: this one cuts about <b>${fmtLen(a.heat.pen / 1000)}</b> of armour steel.`; return; }
  if (a.pellets || a.he || a.fixed) { el.textContent = ''; return; }
  el.textContent = 'Working out the ballistic limit...';
  const def = st.map, z = st.aimZ, aim = st.aim.slice(), bench = st.src === 'bench', plates = st.bench.plates;
  const test = v => {
    const w = Phys.compileMap(def);
    if (bench) for (const p of w.parts) { const pl = plates[p.i]; if (pl && Math.abs(z) > pl.w / 2) p.ghost = true; }
    const r = Phys.fire(w, Object.assign({}, a, { v, fixed: true }), { x: aim[0], y: aim[1], angle: aim[2], range: 0, z });
    return !!r.goalHit;
  };
  const tick = () => new Promise(r => setTimeout(r, 0));
  let lo = 5, hi = Math.max(clamp(a.v * 3, 1500, 7000), Math.min(a.v * 1.5, 1e100));
  await tick(); if (tok !== limitTok) return;
  let okHi; try { okHi = test(hi); } catch (e) { el.textContent = ''; return; }
  if (!okHi) { el.innerHTML = `Even at <b>${fmtV(hi)}</b> this round would not get ${esc(Phys.into(def.goal))}.`; return; }
  await tick(); if (tok !== limitTok) return;
  if (test(lo)) { el.innerHTML = 'It gets through at <b>any</b> speed: this target barely slows it.'; return; }
  for (let i = 0; i < 40; i++) {
    await tick(); if (tok !== limitTok) return;
    const mid = Math.sqrt(lo * hi);
    if (test(mid)) hi = mid; else lo = mid;
    if (hi / lo < 1.01) break;
  }
  const vImp = res.approach.v, d = (vImp / hi - 1) * 100;
  el.innerHTML = `<b>Ballistic limit about ${fmtV(hi)}.</b> This shot arrived at ${fmtV(vImp)}, ${Math.abs(d) < 2 ? 'right on the edge' : d > 0 ? `${Math.round(d)}% faster than it needed` : `${Math.round(-d)}% too slow`}.`;
}

// ------------------------------------------------------------------ buttons, repair, replay
function setButtons() {
  const busy = !!st.play, R = st.round, salvo = st.mode === 'sandbox';
  // mid-round FIRE adds another shot to it (up to MAX_SHOTS); the daily puzzle keeps one shot, so there it skips
  $('fire').textContent = busy && (!salvo || R && R.at == null && R.shots.length >= MAX_SHOTS) ? 'SKIP' : 'FIRE';
  $('fire').title = busy && salvo ? 'Fire another round into this one (Space)' : '';
  $('replay').disabled = busy || !canRewind();
  $('reset').disabled = busy || st.world.shots === 0;
  $('pickMap').disabled = busy; $('pickAmmo').disabled = busy && !salvo; $('speedIn').disabled = busy && !salvo; $('speedR').disabled = busy && !salvo; $('addPlate').disabled = busy || st.bench.plates.length >= 10;
  $('panel').classList.toggle('busy', busy);
  $('tRev').disabled = !canRewind();
}
function repair() {
  if (st.play) return;
  Phys.resetDamage(st.world);
  for (const p of st.world.parts) { p.dents = []; p.petals = []; }
  st.lastRes = null; st.round = null; limitTok++; queuedFire = null;
  if (V) { V.damageReset(); V.clearPaths(); V.clearFx(); V.peopleReset(); }
  $('results').hidden = true; setButtons(); refresh();
}
// the round again from its first frame, as it was watched
function replay() {
  const R = st.round;
  if (st.play || !canRewind()) return;
  R.at = R.tape.cS[0]; R.ri = 0; R.dir = 1; TC.paused = false; st.play = R; V.setLive(false);
  $('pop').hidden = true;
  setButtons(); kick(); syncNow();
}

// ------------------------------------------------------------------ pickers
let mapTab = null, ammoTab = null;
function openSheet(id) { $(id).hidden = false; const f = $(id).querySelector('.cardbtn.cur') || $(id).querySelector('.tab.on'); if (f) f.focus({ preventScroll: false }); }
function closeSheets() { for (const id of ['mapSheet', 'ammoSheet']) $(id).hidden = true; }
function buildMapTabs() {
  const el = $('mapTabs'); el.innerHTML = '';
  for (const c of ['Plates'].concat(CATS)) {
    const n = c === 'Plates' ? STACKS.length + 1 : MAPS.filter(m => m.cat === c).length; if (!n) continue;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tab' + (c === mapTab && !qOf('mapQ') ? ' on' : ''); b.textContent = c === 'Plates' ? 'Plate bench' : `${c} ${n}`; b.setAttribute('role', 'tab');
    b.onclick = () => { mapTab = c; $('mapQ').value = ''; buildMapTabs(); buildMapGrid(); };
    el.appendChild(b);
  }
  $('mapCount').textContent = `${MAPS.length} targets · ${stats.breached.length} breached · or build your own`;
}
function card(el, cur, title, blurb, tag, draw, onPick) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'cardbtn' + (cur ? ' cur' : '');
  const c = document.createElement('canvas'); c.width = 320; c.height = 200;
  b.appendChild(c);
  b.insertAdjacentHTML('beforeend', `<b>${esc(title)}</b><p>${esc(blurb)}</p>` + (tag ? `<span class="tag">${esc(tag)}</span>` : ''));
  b.onclick = () => { closeSheets(); onPick(); sndClick(); };
  el.appendChild(b);
  requestAnimationFrame(() => draw(c));
}
function buildMapGrid() {
  const el = $('mapGrid'); el.innerHTML = '';
  if (mapTab === 'Plates' && !qOf('mapQ')) {
    const mine = normBench(store.get('benchCustom', st.bench));
    card(el, st.src === 'bench', 'Your build', `${mine.plates.length} plate${mine.plates.length > 1 ? 's' : ''}: ${mine.plates.map(p => `${fmtMM(p.t)} ${MAT[p.m].name}`).join(', ')}`, 'EDITABLE', c => thumb(c, benchDef(mine), false), () => setBench(mine.plates));
    for (const s of STACKS) card(el, false, s.name, s.blurb, '', c => thumb(c, benchDef(normBench(s)), false), () => setBench(s.plates));
    return;
  }
  const q = qOf('mapQ'), list = q ? MAPS.filter(m => qHit(q, m.name, m.blurb, m.cat, m.id)) : MAPS.filter(m => m.cat === mapTab);
  if (q && !list.length) noHits(el, 'No target matches "' + $('mapQ').value.trim() + '".');
  for (const m of list) {
    card(el, st.src === 'preset' && m.id === st.preset.id, m.name, m.blurb, stats.breached.includes(m.id) ? 'BREACHED' : '', c => thumb(c, m, true), () => setPreset(m.id));
  }
}
function buildAmmoTabs() {
  const el = $('ammoTabs'); el.innerHTML = '';
  for (const c of AMMO_CATS) {
    const n = AMMO.filter(a => a.cat === c).length; if (!n) continue;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tab' + (c === ammoTab && !qOf('ammoQ') ? ' on' : ''); b.textContent = c; b.setAttribute('role', 'tab');
    b.onclick = () => { ammoTab = c; $('ammoQ').value = ''; buildAmmoTabs(); buildAmmoGrid(); };
    el.appendChild(b);
  }
  $('ammoCount').textContent = `${AMMO.length} rounds`;
}
function buildAmmoGrid() {
  const el = $('ammoGrid'); el.innerHTML = '';
  const q = qOf('ammoQ'), list = q ? AMMO.filter(a => qHit(q, a.name, a.info, a.cat, a.id)) : AMMO.filter(a => a.cat === ammoTab);
  if (q && !list.length) noHits(el, 'No round matches "' + $('ammoQ').value.trim() + '".');
  for (const a of list) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cardbtn' + (a.id === st.ammo.id ? ' cur' : '');
    const c = document.createElement('canvas'); c.width = 320; c.height = 140;
    b.appendChild(c); SA.artBox(c, a);
    b.insertAdjacentHTML('beforeend', `<b>${esc(a.name)}</b><em>${esc(ammoStats(a))}</em><p>${esc(a.info || '')}</p>`);
    b.onclick = () => { closeSheets(); setAmmo(a.id); sndClick(); };
    el.appendChild(b);
  }
}
function openMapSheet() { if (st.play || st.mode !== 'sandbox') return; $('mapQ').value = ''; mapTab = st.src === 'bench' ? 'Plates' : st.preset.cat; buildMapTabs(); buildMapGrid(); openSheet('mapSheet'); if (matchMedia('(pointer: fine)').matches) $('mapQ').focus(); }
function openAmmoSheet() { if (st.mode !== 'sandbox') return; $('ammoQ').value = ''; ammoTab = st.ammo.cat; buildAmmoTabs(); buildAmmoGrid(); openSheet('ammoSheet'); if (matchMedia('(pointer: fine)').matches) $('ammoQ').focus(); }
$('pickMap').onclick = openMapSheet; $('pickAmmo').onclick = openAmmoSheet;
// search: every word has to appear somewhere in the name, the description or the group; it looks across all the tabs
function qOf(id) { const w = $(id).value.trim().toLowerCase().split(/\s+/).filter(Boolean); return w.length ? w : null; }
function qHit(q, ...f) { const s = f.filter(Boolean).join(' ').toLowerCase(); return q.every(w => s.includes(w)); }
function noHits(el, t) { const p = document.createElement('p'); p.className = 'nohits'; p.textContent = t; el.appendChild(p); }
$('mapQ').addEventListener('input', () => { buildMapTabs(); buildMapGrid(); });
$('ammoQ').addEventListener('input', () => { buildAmmoTabs(); buildAmmoGrid(); });
for (const id of ['mapQ', 'ammoQ']) $(id).addEventListener('keydown', e => {
  if (e.key === 'Enter') { const f = $(id === 'mapQ' ? 'mapGrid' : 'ammoGrid').querySelector('.cardbtn'); if (f) { e.preventDefault(); f.click(); } }
});
for (const b of document.querySelectorAll('[data-close]')) b.onclick = closeSheets;
for (const id of ['mapSheet', 'ammoSheet']) $(id).addEventListener('click', e => { if (e.target.id === id) closeSheets(); });

// ------------------------------------------------------------------ input
const gl = $('gl');
let downAt = null;
gl.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
gl.addEventListener('pointerup', e => {
  if (LZ.on) return;
  const d = downAt; downAt = null;
  if (!d || !V || st.mode !== 'sandbox' || st.play && st.bcam) return;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 500 || PR.on && PR.touch) return;
  shoot(V.shootRay(e.clientX, e.clientY));
});
let tipT = 0;
// the probe: what is at the exact point under the mouse (or a finger held still on the range): its name, temperature
// and state, kept up to date as it heats, melts or flies (a few times a second while the pointer stays there)
const probeEl = $('probe');
const PR = { on: false, x: 0, y: 0, touch: false, last: 0, raf: 0, hold: 0, hide: 0, key: '', moved: false };
// kelvin at any size: 0 K (absolute zero), 4,200 K, 3.5 million K, 1.2 trillion K, 4.0e15 K
function fmtK(T) {
  if (!(T > 0)) return '0 K (absolute zero)';
  if (T >= 1e15) return T.toExponential(1).replace('e+', 'e') + ' K';
  for (const [v, n] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (T >= v) return (T / v).toFixed(1) + ' ' + n + ' K';
  return (T < 10 ? T.toFixed(2).replace(/0+$/, '').replace(/\.$/, '') : Math.round(T).toLocaleString('en-US')) + ' K';
}
function probeFmt(r) {
  const cls = r.T >= 798 ? 'hot' : r.T >= 333 ? 'warm' : '';
  if (r.T >= 1e6) return { t: fmtK(r.T), cls };
  const c = Math.round(r.T - 273.15);
  return { t: `${c.toLocaleString('en-US')} °C <small>${fmtK(r.T)}</small>`, cls };
}
function probeDraw() {
  if (!PR.on || !V) return;
  const r = V.probe(PR.x, PR.y);
  if (!r) { probeEl.hidden = true; PR.key = ''; return; }
  const f = probeFmt(r), key = r.name + '|' + r.sub + '|' + f.t + '|' + r.state;
  if (key !== PR.key) {
    PR.key = key;
    probeEl.querySelector('.pr-n').textContent = r.name;
    probeEl.querySelector('.pr-sub').textContent = r.sub && r.sub !== r.name ? r.sub : '';
    const t = probeEl.querySelector('.pr-t'); t.innerHTML = f.t; t.className = 'pr-t' + (f.cls ? ' ' + f.cls : '');
    probeEl.querySelector('.pr-s').textContent = r.state;
  }
  probeEl.hidden = false;
  probePlace();
}
// beside the pointer (above a finger, so it is not under it), kept inside the stage
function probePlace() {
  if (probeEl.hidden) return;
  const S = gl.parentNode.getBoundingClientRect(), w = probeEl.offsetWidth, h = probeEl.offsetHeight;
  let x = PR.x - S.left + 16, y = PR.y - S.top + (PR.touch ? -h - 34 : 18);
  if (x + w > S.width - 6) x = PR.x - S.left - w - 16;
  if (y + h > S.height - 6) y = PR.y - S.top - h - 14;
  x = clamp(x, 6, Math.max(6, S.width - w - 6)); y = clamp(y, 6, Math.max(6, S.height - h - 6));
  probeEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}
// read again soon after the pointer moves, and a few times a second while it rests there (things heat, cool and fly)
function probeLoop(t) {
  PR.raf = 0;
  if (!PR.on) return;
  if (t - PR.last > (PR.moved ? 90 : 280)) { PR.last = t; PR.moved = false; probeDraw(); }
  PR.raf = requestAnimationFrame(probeLoop);
}
function probeAt(x, y, touch) {
  const was = PR.on;
  PR.x = x; PR.y = y; PR.touch = touch; PR.on = true; PR.moved = true; clearTimeout(PR.hide);
  if (!was) { PR.last = performance.now(); probeDraw(); } else probePlace();
  if (!PR.raf) PR.raf = requestAnimationFrame(probeLoop);
}
function probeOff() { PR.on = false; probeEl.hidden = true; PR.key = ''; if (PR.raf) cancelAnimationFrame(PR.raf); PR.raf = 0; }
gl.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { if (e.buttons && !LZ.beam) probeOff(); else probeAt(e.clientX, e.clientY, false); return; }
  if (PR.hold && downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) { clearTimeout(PR.hold); PR.hold = 0; }
  if (PR.on && PR.touch) { PR.x = e.clientX; PR.y = e.clientY; PR.moved = true; probePlace(); }
});
gl.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') { if (!LZ.on) probeOff(); return; }
  clearTimeout(PR.hold);
  const x = e.clientX, y = e.clientY;
  PR.hold = setTimeout(() => { PR.hold = 0; probeAt(x, y, true); }, 520);
});
const probeLift = e => { if (e.pointerType === 'mouse') return; clearTimeout(PR.hold); PR.hold = 0; if (PR.on) PR.hide = setTimeout(probeOff, 1800); };
gl.addEventListener('pointerup', probeLift); gl.addEventListener('pointercancel', probeLift);
gl.addEventListener('pointerleave', e => { $('stageTip').classList.add('gone'); if (e.pointerType === 'mouse') probeOff(); });
const VIEWS = ['default', 'side', 'front', 'back', 'top'];
let viewIdx = 0;
function setView(name) { if (!V) return; if (st.bcam) { st.bcam = false; $('bcamBtn').classList.remove('on'); $('bcamBtn').setAttribute('aria-pressed', 'false'); V.bulletCam(false); updateAim(); } viewIdx = Math.max(0, VIEWS.indexOf(name)); V.resetFollow(); V.view(name, { x: st.aim[0], y: st.aim[1], z: st.aimZ }); kick(); }
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => setView(b.dataset.view);
function toggleCut() {
  if (!V) return;
  const k = st.src === 'bench' ? 'bench' : 'preset';
  st.cut[k] = !st.cut[k]; store.set(k === 'bench' ? 'cutB' : 'cutP', st.cut[k]);
  V.setCut(st.cut[k], st.aimZ); capKey = '';
  syncTargetUI(); refresh();
}
$('cutBtn').onclick = toggleCut;
$('bcamBtn').onclick = () => toggleBcam();
function toggleDress() {
  if (!V || st.play) return;
  st.dress = !st.dress; store.set('dress', st.dress);
  loadTarget({ keepAim: true });
}
$('dioBtn').onclick = toggleDress;
// ------------------------------------------------------------------ slow motion
// Auto: the game paces each shot, stretched where things happen. Manual: one clock for the round, the blasts, the
// heat, the rubble and the smoke alike, F times slower than real time (1 = real time, 1e12 = a trillion times slower).
function fmtFactor(F) {
  if (!(F > 1.04)) return 'Real time';
  for (const [d, n] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (F >= d * 0.9995) return `${+(F / d).toPrecision(F / d < 100 ? 2 : 3)} ${n} times slower`;
  return `${(F < 10 ? +F.toFixed(1) : Math.round(F)).toLocaleString('en-US')} times slower`;
}
function fmtDur(s, signed) {
  const a = Math.abs(s), sg = signed ? (s < 0 ? '-' : '+') : '';
  if (!(a > 0)) return (signed ? '' : '') + '0 s';
  for (const [d, n] of [[60, 'min'], [1, 's'], [1e-3, 'ms'], [1e-6, '\u00b5s'], [1e-9, 'ns'], [1e-12, 'ps'], [1e-15, 'fs']]) {
    if (a >= d * 0.9995 || d === 1e-15) { const v = a / d; return sg + (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v)) + ' ' + n; }
  }
}
function setTC(o) {
  Object.assign(TC, o);
  store.set('tAuto', TC.auto); store.set('tF', TC.F);
  if (o.auto === false && st.play) st.play.T = invTime(st.play.tl, st.play.t);
  tbKey = ''; kick();
}
function curFactor() { return TC.auto ? (st.play ? st.play.feff || 1 : 1 / Math.max(V ? V.sm : 1, 1e-3)) : TC.F; }
function nudgeSlow(d) { setTC({ auto: false, F: clamp(Math.pow(10, Math.round((Math.log10(curFactor()) + d) * 4) / 4), 1, 1e12) }); }
function togglePause() { setTC({ paused: !TC.paused }); }
function syncNow() { tbKey = ''; syncTimebar(performance.now() + 1e3); }
// the rewind button: back, or forward again if it is already going back
function toggleRev() {
  const R = st.round; if (!canRewind()) return;
  if (R.at != null && R.dir < 0 && !TC.paused) timeRun(1); else timeRun(-1);
}
$('tSlow').addEventListener('input', () => setTC({ auto: false, F: clamp(Math.pow(10, +$('tSlow').value), 1, 1e12) }));
$('tPause').onclick = togglePause;
$('tRev').onclick = toggleRev;
$('tAuto').onclick = () => setTC({ auto: !TC.auto });
$('tSkip').onclick = () => skipPlay();
let tbKey = '', tbAt = 0;
function syncTimebar(now) {
  if (now - tbAt < 90 && tbKey) return;
  tbAt = now;
  const F = curFactor(), lg = Math.log10(Math.max(F, 1));
  const fac = (TC.auto ? 'Auto: ' : '') + fmtFactor(F) + (F > 1.04 ? ' \u00b7 1 s = ' + fmtDur(1 / F) : '');
  const ck = clk.t0 == null ? '' : (st.play && clk.t < clk.t0 ? fmtDur(clk.t - clk.t0, true) + ' to impact' : fmtDur(clk.t - clk.t0, true) + ' after impact');
  const R = st.round, back = !!(R && R.at != null), rev = back && R.dir < 0;
  const key = fac + '|' + ck + '|' + TC.paused + '|' + TC.auto + '|' + !!st.play + '|' + (TC.auto ? lg.toFixed(2) : '') + '|' + back + rev + canRewind();
  if (key === tbKey) return;
  tbKey = key;
  $('tFactor').textContent = (TC.paused ? 'Paused \u00b7 ' : rev ? 'Rewinding \u00b7 ' : back ? 'Replay \u00b7 ' : '') + (back ? fmtFactor(F) : fac);
  $('tRev').disabled = !canRewind();
  $('tRev').setAttribute('aria-pressed', rev && !TC.paused ? 'true' : 'false');
  $('tRev').setAttribute('aria-label', rev && !TC.paused ? 'Play forward' : 'Rewind');
  $('timebar').classList.toggle('back', back);
  $('tClock').textContent = ck;
  if (TC.auto || document.activeElement !== $('tSlow')) $('tSlow').value = clamp(lg, 0, 12).toFixed(2);
  $('tSlow').setAttribute('aria-valuetext', fmtFactor(F));
  $('timebar').classList.toggle('auto', TC.auto);
  $('tAuto').classList.toggle('on', TC.auto); $('tAuto').setAttribute('aria-pressed', TC.auto ? 'true' : 'false');
  $('tPause').setAttribute('aria-pressed', TC.paused ? 'true' : 'false'); $('tPause').setAttribute('aria-label', TC.paused ? 'Play' : 'Pause');
  $('tSkip').hidden = !st.play;
  $('tSkip').title = back ? 'Back to now' : 'Jump to the end of this shot';
}
document.addEventListener('keydown', e => {
  if (!$('intro').hidden || !$('about').hidden || !$('dailyDone').hidden) {
    if (e.key === 'Escape' && !$('about').hidden) $('about').hidden = true;
    return;
  }
  if (!$('mapSheet').hidden || !$('ammoSheet').hidden) { if (e.key === 'Escape') closeSheets(); return; }
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (e.key === ' ' || e.key === 'Enter') {
    if (tag === 'BUTTON' || tag === 'SUMMARY') return;
    e.preventDefault();
    if (LZ.on && e.key === ' ') { if (!e.repeat && !LZ.beam) lasKeyStart(); return; }
    if (st.mode === 'sandbox') shoot(); else if (st.play) skipPlay();
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'f') { if (st.mode === 'sandbox' && !LZ.on && !e.repeat) { kbdAim(true); shoot(); } return; }
  if (k === 'h') { if (st.mode === 'sandbox') setLaser(!LZ.on); return; }
  if (k === 'x' && LZ.on) { lasFlip(); return; }
  if (k === 'c') { toggleCut(); return; }
  if (k === 'n') { if (!$('dioBtn').hidden && !$('dioBtn').disabled) toggleDress(); return; }
  if (k === 'b') { toggleBcam(); return; }
  if (k === 'p' || k === 'k') { togglePause(); return; }
  if (k === 'j') { timeRun(-1); return; }
  if (k === 'l') { const R = st.round; if (R && R.at != null) timeRun(1); else if (TC.paused) togglePause(); return; }
  if (k === ',' || k === '<') { nudgeSlow(0.25); return; }
  if (k === '.' || k === '>') { nudgeSlow(-0.25); return; }
  if (k === 'v') { setView(VIEWS[(viewIdx + 1) % VIEWS.length]); return; }
  if (st.mode !== 'sandbox') return;
  if (st.play && !(e.key.startsWith('Arrow') || k === 'q' || k === 'e' || k === 'a' || k === '-' || k === '_' || k === '=' || k === '+')) return;
  if (e.key.startsWith('Arrow')) {
    const st5 = (e.shiftKey ? 1 : 5) * Math.PI / 180;
    const dA = e.key === 'ArrowLeft' ? -st5 : e.key === 'ArrowRight' ? st5 : 0, dE = e.key === 'ArrowUp' ? st5 : e.key === 'ArrowDown' ? -st5 : 0;
    if (V && V.orbitBy) { V.orbitBy(dA, dE); kbdAim(true); kick(); }
    e.preventDefault();
  }
  else if (k === 'r') repair();
  else if (k === '-' || k === '_') setSpeed(prep().v / 2);
  else if (k === '=' || k === '+') setSpeed(prep().v * 2);
  else if (k === '[' || k === ']') { const el = $('range'); el.value = clamp(+el.value + (k === ']' ? 40 : -40), 0, 1000); el.dispatchEvent(new Event('input')); }
  else if (k === 't') openMapSheet();
  else if (k === 'a') openAmmoSheet();
});
$('range').addEventListener('input', () => {
  const a = st.ammo, lo = rangeMin(a), hi = rangeMax(a);
  st.range = lo * Math.pow(hi / lo, +$('range').value / 1000);
  syncRange();
});
$('fire').onclick = () => fireNow();
$('replay').onclick = replay; $('reset').onclick = repair;
$('aimReset').onclick = () => { if (st.play && st.mode !== 'sandbox') return; st.aim = st.map.aim.slice(); st.aimZ = 0; aimMoved(); };
const hold = (el, fn) => {
  let t1 = 0, t2 = 0;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); fn(); t1 = setTimeout(() => { t2 = setInterval(fn, 70); }, 350); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, stop);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); fn(); } });
};
const aimOk = () => !st.play || st.mode === 'sandbox';
hold($('angUp'), () => { if (aimOk()) turn(1); }); hold($('angDn'), () => { if (aimOk()) turn(-1); });

const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function setMuteIcon() { $('mute').innerHTML = st.muted ? ICON_OFF : ICON_ON; $('mute').setAttribute('aria-label', st.muted ? 'Unmute sound' : 'Mute sound'); }
$('mute').onclick = () => { lasStop(); st.muted = !st.muted; store.set('muted', st.muted); setMuteIcon(); if (!st.muted) sndClick(); };
$('help').onclick = () => { $('about').hidden = false; $('aboutClose').focus(); };
$('aboutClose').onclick = () => { $('about').hidden = true; };

// ------------------------------------------------------------------ daily "Call it"
const DAY_EPOCH = '2026-12-13';
function makePicks(day) {
  const R = Ballpark.rng('breach-daily|' + day);
  const cats = CATS.slice().sort(() => R() - 0.5).filter(c => MAPS.some(m => m.cat === c)).slice(0, 5);
  const want = [true, true, false, false, R() < 0.5].sort(() => R() - 0.5);
  const picks = [];
  cats.forEach((c, i) => {
    const pool = MAPS.filter(m => m.cat === c);
    const def = pool[Math.floor(R() * pool.length)];
    const cands = [...new Set([def.ammo, ...(def.tests || [])])].filter(id => AMMO_BY[id]).sort(() => R() - 0.5);
    let chosen = null, fallback = null;
    for (const id of cands) {
      const w = Phys.compileMap(def), a = PREP[id];
      let r;
      try { r = Phys.fire(w, a, { x: def.aim[0], y: def.aim[1], angle: def.aim[2], range: a.fixed ? 0 : (def.range || a.range || 10) }); } catch (e) { continue; }
      if (r.verdict.code === 'miss') continue;
      if (!fallback) fallback = id;
      if (!!r.goalHit === want[i]) { chosen = id; break; }
    }
    picks.push({ map: def.id, ammo: chosen || fallback || def.ammo });
  });
  return picks;
}
function dailyState() {
  const day = Ballpark.today();
  let d = store.get('daily', null);
  if (!d || d.day !== day || !Array.isArray(d.picks) || d.picks.some(p => !MAP_BY[p.map] || !AMMO_BY[p.ammo])) { d = { day, picks: makePicks(day), answers: [] }; store.set('daily', d); }
  return d;
}
function enterDaily() {
  if (st.play) return;
  st.mode = 'daily'; setLaser(false); $('lasBtn').hidden = true;
  $('mDaily').classList.add('on'); $('mSandbox').classList.remove('on');
  $('mDaily').setAttribute('aria-selected', 'true'); $('mSandbox').setAttribute('aria-selected', 'false');
  $('sandboxCtl').hidden = true; $('dailyCtl').hidden = false; $('results').hidden = true;
  $('modeTag').textContent = 'CALL IT · #' + (Ballpark.dayNumber(DAY_EPOCH) + 1);
  const d = dailyState();
  if (d.answers.length >= d.picks.length) { showDailyDone(d); return; }
  dailyRound(d);
}
function dailyRound(d) {
  const i = d.answers.length, pk = d.picks[i];
  st.daily = { d, i, answered: false };
  st.src = 'preset'; st.preset = MAP_BY[pk.map]; st.edits = {};
  st.ammo = AMMO_BY[pk.ammo]; st.vSet = null;
  const a = PREP[pk.ammo], def = MAP_BY[pk.map];
  st.range = a.fixed ? 0 : (def.range || AMMO_BY[pk.ammo].range || 10);
  loadTarget();
  $('dRound').textContent = `ROUND ${i + 1} / ${d.picks.length}`;
  $('dPips').innerHTML = d.picks.map((_, k) => `<i class="${k < i ? (d.answers[k].ok ? 'ok' : 'no') : k === i ? 'now' : ''}"></i>`).join('');
  SA.artBox($('dAmmoArt'), st.ammo);
  $('dAmmo').textContent = st.ammo.name; $('dAmmoStats').textContent = ammoStats(st.ammo) + (a.fixed ? '' : ` · from ${fmtRange(st.range)}`);
  $('dQ').innerHTML = `${esc(def.name)}: does it get <em>${esc(Phys.into(def.goal))}</em>?`;
  $('dBtns').hidden = false; $('dOutcome').hidden = true; $('dNext').hidden = true;
  updateAim();
}
function dailyCall(callIn) {
  if (!st.daily || st.daily.answered || st.play) return;
  st.daily.answered = true;
  $('dBtns').hidden = true;
  fireNow(res => {
    const ok = !!res.goalHit === callIn;
    const d = st.daily.d;
    d.answers.push({ call: callIn, hit: !!res.goalHit, ok, title: res.verdict.title });
    store.set('daily', d);
    const o = $('dOutcome'); o.hidden = false; o.className = 'd-out ' + (ok ? 'ok' : 'no');
    o.innerHTML = `<b>${ok ? 'Right call' : 'Wrong call'}</b>${esc(res.verdict.detail)} <span class="dim">${esc(MAP_BY[d.picks[st.daily.i].map].fact)}</span>`;
    $('dPips').children[st.daily.i].className = ok ? 'ok' : 'no';
    const last = d.answers.length >= d.picks.length;
    $('dNext').textContent = last ? 'See your score' : 'Next';
    $('dNext').hidden = false; $('dNext').focus();
    if (last) report(d);
  });
}
function report(d) { const score = d.answers.filter(a => a.ok).length; Ballpark.report('breach', { score, max: d.picks.length, label: `${score}/${d.picks.length}` }); }
function showDailyDone(d) {
  const score = d.answers.filter(a => a.ok).length;
  $('ddDate').textContent = 'CALL IT · ' + d.day;
  $('ddTotal').textContent = score;
  $('ddVerdict').textContent = ['Trust the physics next time.', 'Tough day on the range.', 'Coin-flip territory.', 'Not bad at all.', 'Sharp eye.', 'Perfect. Armour engineers want your number.'][score] || '';
  $('ddRows').innerHTML = d.picks.map((p, k) => { const a = d.answers[k] || {}; return `<li><div>${esc(AMMO_BY[p.ammo].name)} vs ${esc(MAP_BY[p.map].name)}<span>You said ${a.call ? 'gets in' : 'held'} · it ${a.hit ? 'got in' : 'was held'}</span></div><b class="${a.ok ? 'ok' : 'no'}">${a.ok ? 'RIGHT' : 'WRONG'}</b></li>`; }).join('');
  const mid = new Date(); mid.setHours(24, 0, 0, 0);
  const hrs = Math.floor((mid - Date.now()) / 3600000), min = Math.floor((mid - Date.now()) / 60000) % 60;
  $('ddNext').textContent = `New calls in ${hrs} h ${min} min`;
  $('dailyDone').hidden = false; $('ddShare').focus();
}
$('dIn').onclick = () => dailyCall(true);
$('dOut').onclick = () => dailyCall(false);
$('dNext').onclick = () => { const d = st.daily.d; if (d.answers.length >= d.picks.length) showDailyDone(d); else dailyRound(d); };
$('ddShare').onclick = async () => {
  const d = dailyState(), score = d.answers.filter(a => a.ok).length;
  const txt = `BREACH Call it ${d.day}: ${score}/${d.picks.length}\n${d.answers.map(a => a.ok ? 'O' : 'x').join(' ')}`;
  try { await navigator.clipboard.writeText(txt); $('ddShare').textContent = 'Copied'; } catch (e) { $('ddShare').textContent = txt; }
  setTimeout(() => { $('ddShare').textContent = 'Copy result'; }, 1800);
};
$('ddSandbox').onclick = () => { $('dailyDone').hidden = true; enterSandbox(); };
function enterSandbox() {
  if (st.play) return;
  st.mode = 'sandbox'; st.daily = null; $('lasBtn').hidden = false;
  $('mSandbox').classList.add('on'); $('mDaily').classList.remove('on');
  $('mSandbox').setAttribute('aria-selected', 'true'); $('mDaily').setAttribute('aria-selected', 'false');
  $('sandboxCtl').hidden = false; $('dailyCtl').hidden = true;
  $('modeTag').textContent = 'SANDBOX';
  bootSandbox();
}
function bootSandbox() {
  st.ammo = AMMO_BY[store.get('ammo', 'p9')] || AMMO_BY.p9;
  setAmmo(st.ammo.id);
  if (store.get('src', 'bench') === 'preset' && MAP_BY[store.get('map', '')]) { st.src = 'preset'; st.preset = MAP_BY[store.get('map')]; st.edits = {}; st.range = st.preset.range || st.ammo.range || 10; loadTarget(); }
  else { st.src = 'bench'; st.bench = normBench(store.get('bench', { plates: STACKS[0].plates })); loadTarget(); }
}
$('mSandbox').onclick = () => { if (st.mode !== 'sandbox') enterSandbox(); };
$('mDaily').onclick = () => { if (st.mode !== 'daily') enterDaily(); };

// ------------------------------------------------------------------ intro
$('logo').innerHTML = `<svg viewBox="0 0 220 110" aria-hidden="true">
  <defs><linearGradient id="lgp" x1="0" x2="1"><stop offset="0" stop-color="#6b7684"/><stop offset=".5" stop-color="#a9b4c0"/><stop offset="1" stop-color="#55606c"/></linearGradient></defs>
  <path d="M118 14 L146 4 L146 92 L118 102 Z" fill="url(#lgp)"/><path d="M146 4 L152 8 L152 96 L146 92 Z" fill="#3c434c"/>
  <path d="M10 55 H82" stroke="#ff7a1a" stroke-width="2" stroke-dasharray="6 5" opacity=".7"/>
  <path d="M72 49 H98 Q112 49 118 55 Q112 61 98 61 H72 Z" fill="#c9823f" stroke="#2a1200" stroke-width="1.5"/>
  <g fill="#c4ccd6"><path d="M152 50 l18 -9 l-2 7 z"/><path d="M152 56 l22 2 l-4 5 z"/><path d="M152 53 l14 14 l-6 1 z" opacity=".8"/><circle cx="184" cy="40" r="2.2"/><circle cx="194" cy="58" r="1.8"/><circle cx="178" cy="74" r="2"/></g>
</svg>`;
function introStats() {
  const d = store.get('daily', null);
  const today = d && d.day === Ballpark.today() && d.answers.length >= d.picks.length ? `${d.answers.filter(a => a.ok).length}/5` : '-';
  $('stats').innerHTML = `<div><b>${stats.shots}</b>SHOTS</div><div><b>${stats.breached.length}/${MAPS.length}</b>BREACHED</div><div><b>${today}</b>TODAY</div>`;
}
$('goSandbox').onclick = () => { $('intro').hidden = true; audio(); kick(); };
$('goDaily').onclick = () => { $('intro').hidden = true; audio(); enterDaily(); };

// ------------------------------------------------------------------ boot
setMuteIcon();
introStats();
if (V) {
  new ResizeObserver(() => { V.resize(); kick(); }).observe($('stage'));
  V.resize();
  V.controls.addEventListener('change', kick);
  await V.dioReady; // the scene files (dio/*.js) register before the first target loads
}
bootSandbox();
setTimeout(() => $('stageTip').classList.add('gone'), 5000);
// test hook (headless checks)
self.__breach = {
  st, MAPS, AMMO, STACKS, fire: () => fireNow(), shootAt: (x, y) => shoot(V.shootRay(x, y)), skip: skipPlay, setPreset, setBench, setAmmo, enterDaily, enterSandbox, repair, toggleCut, setView,
  setTC, busy: () => !!st.play, verdict: () => st.lastRes && st.lastRes.verdict, view: V,
  aimAt: (y, z) => { st.aim[1] = y; st.aimZ = z; aimMoved(); },
  setSpeed, timeRun, replay, round: () => st.round,
  presetDef, layersOf, layerInfo, flat, polyThick, polyOfRaw, minorAxis, extentAlong, isStrip,
};

// ---------- the laser: hold on anything to heat it up or cool it down
// the target slider: 0 K (absolute zero) at the bottom, then 1 K up to 1e13 K on a log scale; room temperature has a notch
const lasT = v => { v = +v; if (v <= 0) return 0; if (Math.abs(v - 202) <= 5) return 293; return v < 15 ? v / 15 : Math.pow(10, (v - 15) * 13 / 985); };
const lasW = v => 0.001 * Math.pow(500, v / 1000);
function lasLen(m) { return m >= 0.1 ? Math.round(m * 100) + ' cm' : m >= 0.01 ? (m * 100).toFixed(1).replace(/\.0$/, '') + ' cm' : (m * 1000).toFixed(1).replace(/\.0$/, '') + ' mm'; }
function lasSync() {
  LZ.T = lasT($('lasTemp').value); LZ.w = lasW(+$('lasW').value);
  LZ.mode = LZ.T >= 293 ? 1 : -1;
  const room = Math.abs(LZ.T - 293) < 1;
  $('lasTempV').textContent = fmtK(LZ.T).replace(' (absolute zero)', '') + (LZ.T <= 0 ? ' (abs. zero)' : '');
  $('lasWV').textContent = lasLen(LZ.w);
  $('lasPanel').classList.toggle('cool', LZ.mode < 0);
  $('lasI').textContent = LZ.T <= 0 ? 'Cools what it touches to absolute zero' : room ? 'Brings what it touches back to room temperature' : (LZ.mode > 0 ? 'Heats' : 'Cools') + ' what it touches to ' + fmtK(LZ.T);
}
// X: jump the target between absolute zero and a glowing 3000 K
function lasFlip() { $('lasTemp').value = LZ.T > 293 ? 0 : 278; lasSync(); }
function setLaser(on) {
  LZ.on = !!(on && V && st.mode === 'sandbox');
  if (!LZ.on && LZ.beam) lasEnd();
  $('lasBtn').classList.toggle('on', LZ.on); $('lasBtn').setAttribute('aria-pressed', LZ.on);
  $('lasPanel').hidden = !LZ.on;
  gl.classList.toggle('lasing', LZ.on);
  // the gun is put away while the laser is out
  if (V && V.viewModel) V.viewModel(st.mode === 'sandbox' && !st.bcam && !LZ.on, st.ammo);
  if (V && V.controls) {
    // the left button (one finger) fires the beam; the camera turns with the right button (two fingers)
    V.controls.mouseButtons.LEFT = LZ.on ? -1 : 0; V.controls.mouseButtons.RIGHT = LZ.on ? 0 : 2;
    V.controls.touches.ONE = LZ.on ? -1 : 0;
  }
  if (LZ.on) lasSync();
  kick();
}
function lasBegin(x, y) { LZ.cx = x; LZ.cy = y; LZ.beam = true; lasStart(); kick(); }
function lasEnd() { LZ.beam = false; LZ.key = false; LZ.pid = null; lasStop(); }
// the keyboard beams at the aim marker (move it with the arrows)
// Space beams through the middle of the view, the same place Enter / F shoot
function lasKeyAim() {
  const r = gl.getBoundingClientRect();
  LZ.cx = r.left + r.width / 2; LZ.cy = r.top + r.height / 2;
  kbdAim(true);
}
function lasKeyStart() { LZ.key = true; lasKeyAim(); lasBegin(LZ.cx, LZ.cy); probeAt(LZ.cx, LZ.cy, false); }
document.addEventListener('keyup', e => { if (e.key === ' ' && LZ.key) lasEnd(); });
gl.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse') LZ.touches++;
  if (!LZ.on) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (LZ.touches > 1) { if (LZ.beam) lasEnd(); return; }
  LZ.pid = e.pointerId; lasBegin(e.clientX, e.clientY);
  if (e.pointerType !== 'mouse') probeAt(e.clientX, e.clientY, true);
});
gl.addEventListener('pointermove', e => { if (LZ.beam && e.pointerId === LZ.pid) { LZ.cx = e.clientX; LZ.cy = e.clientY; } });
for (const ev of ['pointerup', 'pointercancel']) gl.addEventListener(ev, e => {
  if (e.pointerType !== 'mouse') LZ.touches = Math.max(0, LZ.touches - 1);
  if (LZ.beam && e.pointerId === LZ.pid) lasEnd();
});
window.addEventListener('blur', () => { if (LZ.beam) lasEnd(); });
function lasTick(dt) {
  if (!V || !V.laserStep) return;
  if (LZ.key) { lasKeyAim(); if (PR.on) { PR.x = LZ.cx; PR.y = LZ.cy; PR.moved = true; } }
  const r = gl.getBoundingClientRect();
  const b = LZ.beam ? { on: true, cx: LZ.cx, cy: LZ.cy, ndcX: (LZ.cx - r.left) / r.width * 2 - 1, ndcY: -((LZ.cy - r.top) / r.height) * 2 + 1, Tt: LZ.T, w: LZ.w } : null;
  const res = V.laserStep(dt, b);
  lasBusy = res.busy; lasSlow = !!res.slow;
  if (res.holes) { capKey = ''; if (!st.play) refresh(); }
  lasSound(res.spot);
}
// sound: a hum that rises with the power; sizzle when something melts or burns, a hiss when it freezes
function lasStart() {
  const a = audio(); if (!a || LZ.snd) return;
  const t = a.currentTime, g = a.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.08); g.connect(master);
  const o1 = a.createOscillator(); o1.type = 'sawtooth';
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; o1.connect(lp); lp.connect(g);
  const o2 = a.createOscillator(); o2.type = 'sine'; const g2 = a.createGain(); g2.gain.value = 0.5; o2.connect(g2); g2.connect(g);
  const n = a.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
  const nf = a.createBiquadFilter(); nf.type = 'bandpass'; nf.Q.value = 0.7; const ng = a.createGain(); ng.gain.value = 0.02;
  n.connect(nf); nf.connect(ng); ng.connect(g);
  o1.start(t); o2.start(t); n.start(t, Math.random());
  LZ.snd = { g, o1, o2, n, nf, ng };
  lasSound(null);
}
function lasStop() {
  const s = LZ.snd; LZ.snd = null; if (!s || !AC) return;
  const t = AC.currentTime;
  s.g.gain.cancelScheduledValues(t); s.g.gain.setValueAtTime(Math.max(s.g.gain.value, 0.0001), t); s.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  for (const x of [s.o1, s.o2, s.n]) x.stop(t + 0.15);
}
function lasSound(sp) {
  const s = LZ.snd; if (!s || !AC) return;
  const t = AC.currentTime, lg = Math.min(Math.log10(Math.max(LZ.T, 10)) + 1, 14);
  s.o1.frequency.setTargetAtTime(LZ.mode > 0 ? 55 + 9 * lg : 110 + 14 * lg, t, 0.05);
  s.o2.frequency.setTargetAtTime(LZ.mode > 0 ? 220 + 40 * lg : 900 + 60 * lg, t, 0.05);
  let nz = LZ.mode > 0 ? 0.03 : 0.12;
  if (sp) { if (sp.fire > 0 || sp.T >= sp.m.melt * 0.95) nz = 0.45; else if (sp.T < 250) nz = 0.3; }
  s.ng.gain.setTargetAtTime(nz, t, 0.06); s.nf.frequency.setTargetAtTime(LZ.mode > 0 ? 2400 : 6500, t, 0.1);
}
$('lasBtn').onclick = () => setLaser(!LZ.on);
$('lasTemp').addEventListener('input', lasSync); $('lasW').addEventListener('input', lasSync);
lasSync();
