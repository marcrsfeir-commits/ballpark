const path = 'D:/Claude Work/ballpark/games/breach/';
const P = require(path + 'physics.js');
const { AMMO } = require(path + 'ammo.js');
const AM = Object.fromEntries(AMMO.map(a => [a.id, P.prepAmmo(a)]));
// a horizontal surface (top at y=0); projectile comes from upper-left descending at `g` degrees below horizontal (grazing angle)
function run(id, mat, t, g, range) {
  const w = P.compileMap({ id: 'r', view: [-3, -3, 3, 3], parts: [{ m: mat, r: [-3, -t, 6, t] }], goal: { x: -3, y: -3, w: 6, h: 3 - t, label: 'Below' } });
  const r = P.fire(w, AM[id], { x: 0, y: 0.0001, angle: -g, range: range || 10 });
  const ric = r.events.find(e => e.type === 'ricochet' && e.role === 'main');
  return `${AM[id].name.padEnd(26)} ${mat.padEnd(7)} ${String(t * 1000).padStart(5)}mm grazing ${String(g).padStart(2)}deg -> ${r.verdict.title.padEnd(12)} ${ric ? 'ricochet at ' + ric.deg + ' deg obliquity' : ''}`;
}
const out = [];
for (const g of [3, 6, 10, 20]) out.push(run('p9', 'water', 5, g));
for (const g of [3, 10, 20, 45, 80]) out.push(run('r556', 'water', 5, g, 50));
for (const g of [10, 30, 60, 85]) out.push(run('p9', 'ar500', 0.0095, g));
for (const g of [5, 15, 30, 60]) out.push(run('p9', 'mild', 0.0008, g));
for (const g of [3, 6, 10, 20]) out.push(run('k120', 'rha', 0.08, g, 1000));
for (const g of [5, 10, 20, 40]) out.push(run('r50ap', 'rha', 0.02, g, 100));
for (const g of [5, 15, 30]) out.push(run('baseball', 'concrete', 0.2, g, 18));
console.log(out.join('\n'));
