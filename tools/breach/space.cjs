const G = 'D:/Claude Work/ballpark/games/breach/';
const P = require(G + 'physics.js');
const { AMMO } = require(G + 'ammo.js');
const B = require(G + 'maps.js'); for (const f of ['maps-a.js', 'maps-b.js', 'maps-c.js']) require(G + f);
const list = B.LIST;
const AM = Object.fromEntries(AMMO.map(a => [a.id, P.prepAmmo(a)]));
const ids = process.argv[2].split(','), ammo = process.argv[3].split(',');
for (const id of ids) {
  const m = list.find(x => x.id === id); if (!m) { console.log('no map ' + id); continue; }
  const w = P.compileMap(m);
  const row = [];
  for (const a of ammo) {
    P.resetDamage(w);
    const A = AM[a];
    const r = P.fire(w, A, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: A.fixed ? 0 : (m.range || A.range || 10) });
    row.push(`${a}:${r.goalHit ? 'IN' : r.verdict.title.toLowerCase()}`);
  }
  console.log(id.padEnd(22), row.join('  '));
}
