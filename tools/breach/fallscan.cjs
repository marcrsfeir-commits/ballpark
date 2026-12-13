const G = require('path').join(__dirname, '../../games/breach/') ;
const P = require(G + 'physics.js'); const A = require(G + 'ammo.js'); const B = require(G + 'maps.js');
for (const f of ['maps-a.js', 'maps-b.js', 'maps-c.js']) require(G + f);
const speeds = (process.argv[2] || 'real').split(',');
let n = 0, nf = 0, slow = 0, slowId = '';
for (const sp of speeds) for (const m of B.LIST) {
  for (const id of [m.ammo, ...(m.try || [])].filter(Boolean).slice(0, 3)) {
    const am = A.AMMO.find(x => x.id === id); if (!am) continue;
    const a = P.prepAmmo(Object.assign({}, am, sp !== 'real' ? { v: +sp } : {}));
    const w = P.compileMap(m);
    const t0 = Date.now();
    const r = P.fire(w, a, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: 0, z: 0 });
    const dt = Date.now() - t0; if (dt > slow) { slow = dt; slowId = `${m.id}/${id}@${sp}`; }
    n++;
    if (r.after.falls.length) { nf++; console.log(`${m.id}/${id}@${sp}: ${r.verdict.title} | ` + r.after.falls.map(f => `${f.label} ${f.M < 1000 ? Math.round(f.M) + ' kg' : (f.M / 1000).toFixed(1) + ' t'} ${f.dv > 3 ? 'thrown ' + f.dv.toFixed(0) + ' m/s' : 'fell'}${f.grps.length ? ' +contents' : ''}`).join(' | ').slice(0, 300)); }
  }
}
console.log(`${n} shots, ${nf} with falls, slowest ${slow} ms (${slowId})`);
