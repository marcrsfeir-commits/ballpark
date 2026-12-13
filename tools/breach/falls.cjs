const G = require('path').join(__dirname, '../../games/breach/') ;
const P = require(G + 'physics.js'); const A = require(G + 'ammo.js'); const B = require(G + 'maps.js');
for (const f of ['maps-a.js', 'maps-b.js', 'maps-c.js']) require(G + f);
const cases = process.argv.slice(2).map(s => s.split(':'));
for (const [mapId, id, v] of cases) {
  const m = B.LIST.find(x => x.id === mapId);
  const am = A.AMMO.find(x => x.id === (id || m.ammo));
  const a = P.prepAmmo(Object.assign({}, am, v ? { v: +v } : {}));
  const w = P.compileMap(m);
  const t0 = Date.now();
  const r = P.fire(w, a, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: 0, z: 0 });
  console.log(`${mapId}/${am.id}@${v || 'real'}: ${r.verdict.title} (${Date.now() - t0} ms) falls: ` + (r.after.falls.map(f => `${f.label} ${Math.round(f.M)} kg dv ${f.dv.toFixed(1)} (${f.vx.toFixed(1)},${f.vy.toFixed(1)}) w ${f.w.toFixed(1)} grps ${f.grps}`).join(' | ') || 'none'));
}
