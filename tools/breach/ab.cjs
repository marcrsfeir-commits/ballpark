// same shots through old and new physics at real speeds: verdicts must match exactly
const G = 'D:/Claude Work/ballpark/games/breach/';
const NEW = require(G + 'physics.js');
delete require.cache[require.resolve(G + 'physics.js')];
const OLD = require('./physics.before-speed.js');
const A = require(G + 'ammo.js'); const B = require(G + 'maps.js');
for (const f of ['maps-a.js', 'maps-b.js', 'maps-c.js']) require(G + f);
let n = 0, diff = [];
for (const m of B.LIST) for (const id of [...new Set([m.ammo, ...(m.tests || [])])]) {
  const a0 = A.AMMO.find(x => x.id === id); if (!a0) continue;
  const go = P => { const a = P.prepAmmo(a0); const r = P.fire(P.compileMap(m), a, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: a.fixed ? 0 : (m.range || a0.range || 10) }); return r.verdict.title + '|' + r.verdict.detail + '|' + r.tracks.length; };
  const o = go(OLD), w = go(NEW); n++;
  if (o !== w) diff.push(`${m.id}/${id}: ${o} => ${w}`);
}
console.log(n, 'shots compared;', diff.length ? 'DIFF:\n' + diff.join('\n') : 'all identical');
