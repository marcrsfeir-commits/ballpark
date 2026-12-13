// fire every map's default round + a few rounds at extreme speeds; report errors, NaN, slow shots, track counts
const G = 'D:/Claude Work/ballpark/games/breach/';
const Phys = require(G + 'physics.js');
const A = require(G + 'ammo.js');
const B = require(G + 'maps.js');
for (const f of ['maps-a.js', 'maps-b.js', 'maps-c.js']) require(G + f);
const AMMO = A.AMMO, BY = Object.fromEntries(AMMO.map(a => [a.id, a]));
const SPEEDS = (process.argv[2] || '1,30,1e4,1e5,1e6,1e8,3e8,1e12,1e20').split(',').map(Number);
const ROUNDS = (process.argv[3] || 'default,p9,r308,r762ap,k120,buck,rpg7,mk82,pubdart').split(',');
const maps = B.LIST.filter(m => m && m.id);
const bad = [], slow = [], stats = {};
let n = 0;
const t0 = Date.now();
for (const v of SPEEDS) {
  let worst = 0, worstId = '', maxTracks = 0;
  for (const m of maps) for (const rid of ROUNDS) {
    const a0 = BY[rid === 'default' ? m.ammo : rid]; if (!a0) continue;
    const a = Object.assign(Phys.prepAmmo(a0), { v });
    const w = Phys.compileMap(m);
    const s = Date.now();
    let r;
    try { r = Phys.fire(w, a, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: a.fixed ? 0 : (m.range || a0.range || 10) }); }
    catch (e) { bad.push(`${v} ${m.id}/${a0.id} THROW ${e.message}`); continue; }
    const dt = Date.now() - s; n++;
    if (dt > worst) { worst = dt; worstId = m.id + '/' + a0.id; }
    if (dt > 1500) slow.push(`${v} ${m.id}/${a0.id} ${dt}ms tracks=${r.tracks.length}`);
    maxTracks = Math.max(maxTracks, r.tracks.length);
    const nanPt = r.tracks.some(t => t.pts.some(p => !isFinite(p.x) || !isFinite(p.y) || !isFinite(p.v) || !isFinite(p.t)));
    const nanEv = r.events.some(e => !isFinite(e.x) || !isFinite(e.y) || !isFinite(e.t));
    const nanL = r.layers.some(L => !isFinite(L.vIn) || (L.vOut != null && !isFinite(L.vOut)));
    if (nanPt || nanEv || nanL || !r.verdict || !r.verdict.title) bad.push(`${v} ${m.id}/${a0.id} NaN pts=${nanPt} ev=${nanEv} layers=${nanL} verdict=${r.verdict && r.verdict.title}`);
    // also the 3D-side: holes/channels finite
    for (const p of w.parts) for (const c of p.chans) if (![c.x0, c.y0, c.x1, c.y1, c.r, c.t0, c.t1].every(isFinite)) { bad.push(`${v} ${m.id}/${a0.id} chan NaN`); break; }
    stats[v] = stats[v] || {}; stats[v][r.verdict.code] = (stats[v][r.verdict.code] || 0) + 1;
  }
  console.log(`v=${v}: worst ${worst}ms (${worstId}), max tracks ${maxTracks}, verdicts ${JSON.stringify(stats[v])}`);
}
// approach (range drag) at extreme speeds
for (const v of SPEEDS) for (const rid of ['p9', 'r308', 'k120', 'pubdart']) {
  const a = Object.assign(Phys.prepAmmo(BY[rid]), { v });
  for (const R of [10, 1000, 20000]) {
    const ap = Phys.approach(a, 0, R, false);
    if (ap.ok && (!isFinite(ap.v) || ap.v > v * 1.0001 || ap.v < 0)) bad.push(`approach ${rid} v=${v} R=${R} -> ${ap.v}`);
  }
}
// rhaPen at extreme speeds
for (const v of SPEEDS) for (const rid of ['p9', 'r762ap', 'k120']) {
  const a = Object.assign(Phys.prepAmmo(BY[rid]), { v });
  const s = Date.now(); let p;
  try { p = Phys.rhaPen(a, v); } catch (e) { bad.push(`rhaPen ${rid} ${v} THROW ${e.message}`); continue; }
  if (!isFinite(p)) bad.push(`rhaPen ${rid} ${v} -> ${p}`);
  if (v === SPEEDS[SPEEDS.length - 1] || v === 1e6) console.log(`rhaPen ${rid} @${v}: ${(p * 1000).toFixed(1)} mm in ${Date.now() - s} ms`);
}
console.log(`${n} shots in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(bad.length ? 'BAD:\n' + bad.slice(0, 40).join('\n') + (bad.length > 40 ? `\n... ${bad.length} total` : '') : 'no bad results');
if (slow.length) console.log('SLOW:\n' + slow.slice(0, 20).join('\n'));
