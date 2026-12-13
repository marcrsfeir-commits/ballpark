const path = 'D:/Claude Work/ballpark/games/breach/';
const P = require(path + 'physics.js');
const { AMMO } = require(path + 'ammo.js');
const AM = Object.fromEntries(AMMO.map(a => [a.id, P.prepAmmo(a)]));
function pen(id, mat, range) {
  const w = P.compileMap({ id: 'b', view: [-1, -2, 6, 4], parts: [{ m: mat, r: [0, -1.5, 5, 3] }], goal: { x: 5.5, y: -1, w: 0.4, h: 2, label: 'g' } });
  const r = P.fire(w, AM[id], { x: -0.05, y: 0, angle: 0, range: range || 0 });
  const m = r.tracks.find(t => t.role === 'main');
  const ev = r.events.filter(e => e.role === 'main' && (e.type === 'tumble' || e.type === 'breakup')).map(e => e.type + '@' + Math.round(e.x * 1000));
  let deepest = 0; for (const t of r.tracks) for (const p of t.pts) if (p.x > deepest) deepest = p.x;
  return `${AM[id].name.slice(0, 26).padEnd(27)} ${mat.padEnd(6)} main ${String(Math.round((m.layers[0] ? m.layers[0].len : 0) * 1000)).padStart(5)} mm  deepest ${String(Math.round(deepest * 1000)).padStart(5)} mm  ${m.end}  ${ev.join(' ')}`;
}
const ids = (process.argv[2] || 'p22,p9,p9hp,p45,p357,p44,r556,r855,r762x39,r308,r338,r50,buck,slug,flechette').split(',');
for (const mat of (process.argv[3] || 'gel').split(',')) for (const id of ids) console.log(pen(id, mat));
