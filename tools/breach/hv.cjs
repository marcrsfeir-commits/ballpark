// what happens to a target as the speed climbs
const G = require('path').join(__dirname, '../../games/breach/') ;
const P = require(G + 'physics.js'); const A = require(G + 'ammo.js'); const B = require(G + 'maps.js');
for (const f of ['maps-a.js', 'maps-b.js', 'maps-c.js']) require(G + f);
const [mapId, id, ...vs] = process.argv.slice(2);
const m = B.LIST.find(x => x.id === mapId);
const a0 = A.AMMO.find(x => x.id === id);
const area = poly => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };
for (const v of vs.map(Number)) {
  const a = P.prepAmmo(Object.assign({}, a0, { v }));
  const w = P.compileMap(m);
  const r = P.fire(w, a, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: 0, z: 0 });
  const booms = r.events.filter(e => e.type === 'boom' || e.type === 'vapor');
  let tot = 0, cut = 0; const lost = [];
  for (const p of w.parts) {
    if (p.ghost || p.m.gas) continue;
    const A0 = area(p.poly); tot += A0;
    const maxR = Math.max(0, ...p.holes.map(h => h.r));
    // rough share of the part inside the biggest hole
    let inside = 0, n = 0;
    const xs = p.poly.map(q => q[0]), ys = p.poly.map(q => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let i = 0; i < 30; i++) for (let j = 0; j < 30; j++) {
      const x = x0 + (i + .5) / 30 * (x1 - x0), y = y0 + (j + .5) / 30 * (y1 - y0);
      if (!P.pip(p.poly, x, y)) continue; n++;
      if (p.holes.some(h => Math.hypot(x - h.x, y - h.y) < h.r)) inside++;
    }
    const f = n ? inside / n : 0; cut += f * A0;
    if (f > 0.9) lost.push(p.label);
  }
  const W = booms.find(e => e.type === 'vapor');
  console.log(`${String(v).padStart(8)} m/s  ${r.verdict.title.padEnd(12)} KE ${(0.5 * a.m * v * v / 4.184e6).toPrecision(3)} kg TNT  removed ${(100 * cut / tot).toFixed(0)}% of the target  wholly gone: ${lost.length}  ${W ? 'PLASMA' : ''}`);
}
