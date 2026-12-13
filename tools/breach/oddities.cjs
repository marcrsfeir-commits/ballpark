const path = 'D:/Claude Work/ballpark/games/breach/';
const P = require(path + 'physics.js');
const { AMMO } = require(path + 'ammo.js');
const AM = Object.fromEntries(AMMO.map(a => [a.id, P.prepAmmo(a)]));
// layers: [[mat, thickness], ...] in a stack from x=0, goal behind
function stack(id, layers, angDeg, range) {
  const parts = []; let x = 0;
  for (const [m, t] of layers) { parts.push({ m, r: [x, -0.5, t, 1] }); x += t; }
  const w = P.compileMap({ id: 's', view: [-0.6, -0.6, x + 0.6, 0.6], parts, goal: { x: x + 0.002, y: -0.5, w: 0.3, h: 1, label: 'Behind it' } });
  const a = (angDeg || 0) * Math.PI / 180;
  const r = P.fire(w, AM[id], { x: -0.3 * Math.cos(a), y: -0.3 * Math.sin(a), angle: angDeg || 0, range: range == null ? 5 : range });
  return `${AM[id].name.slice(0, 24).padEnd(25)} ${layers.map(l => l[0] + ' ' + l[1] * 1000 + 'mm').join(' + ').padEnd(34)} ${String(angDeg || 0).padStart(3)}deg -> ${r.verdict.title.padEnd(12)} ${r.verdict.detail}`;
}
const out = [];
out.push(stack('buck', [['linen', 0.001], ['aramid', 0.010]]));
out.push(stack('p44', [['linen', 0.001], ['aramid', 0.010]]));
out.push(stack('birdshot', [['pc', 0.0045]]));
out.push(stack('golf', [['pc', 0.0045]], 0, 10));
out.push(stack('golf', [['pc', 0.006]], 0, 10));
out.push(stack('baseball', [['glass', 0.004]], 5, 15));
out.push(stack('brick', [['glass', 0.004]], 8, 5));
out.push(stack('baseball', [['mild', 0.0008]], 0, 15));
out.push(stack('p9', [['mild', 0.0008]], 0, 10));
out.push(stack('p9', [['mild', 0.0008]], 60, 10));
out.push(stack('longbow', [['mild', 0.00085], ['linen', 0.025]], 5, 20));
out.push(stack('longbow', [['mild', 0.00085], ['linen', 0.025]], 0, 20));
out.push(stack('longbow', [['linen', 0.025]], 0, 20));
out.push(stack('buck', [['bglass', 0.030]]));
out.push(stack('p44', [['bglass', 0.026]]));
out.push(stack('kornet', [['granite', 0.3], ['concrete', 1.0]], 0, 100));
out.push(stack('rpg7', [['granite', 0.3], ['concrete', 0.3]], 0, 100));
out.push(stack('c30', [['rconcrete', 0.45]], 0, 300));
out.push(stack('c30', [['ice', 3]], 0, 300));
out.push(stack('r50ap', [['sand', 1.5]], 0, 100));
out.push(stack('r50', [['sand', 1.5]], 0, 100));
out.push(stack('k155', [['granite', 1.1]], 0, 1000));
out.push(stack('bb', [['cardboard', 0.003]], 0, 5));
console.log(out.join('\n'));
