const path = 'D:/Claude Work/ballpark/games/breach/';
delete require.cache[require.resolve(path + 'physics.js')];
const P = require(path + 'physics.js');
const { AMMO } = require(path + 'ammo.js');
const AM = Object.fromEntries(AMMO.map(a => [a.id, P.prepAmmo(a)]));
function pen(id, mat) {
  const w = P.compileMap({ id: 'b', view: [-1, -2, 6, 4], parts: [{ m: mat, r: [0, -1.5, 5, 3] }], goal: { x: 5.5, y: -1, w: 0.4, h: 2, label: 'g' } });
  const r = P.fire(w, AM[id], { x: -0.05, y: 0, angle: 0, range: 0 });
  const m = r.tracks.find(t => t.role === 'main');
  const L = m.layers[0];
  return L ? Math.round(L.len * 1000) : 0;
}
const ids = process.argv[2] ? process.argv[2].split(',') : ['r308', 'r50ap', 'r145', 'c30', 'b40', 'k88', 'k105', 'k120', 'bb16'];
const mats = ['rha', 'hsla', 'mild', 'castiron', 'gold', 'alu'];
console.log('round'.padEnd(28) + mats.map(m => m.padStart(9)).join(''));
for (const id of ids) { if (!AM[id]) { console.log('no ' + id); continue; } console.log(AM[id].name.slice(0, 27).padEnd(28) + mats.map(m => String(pen(id, m)).padStart(9)).join('')); }
