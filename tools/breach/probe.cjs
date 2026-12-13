const G = 'D:/Claude Work/ballpark/games/breach/';
const P = require(G + 'physics.js'); const A = require(G + 'ammo.js'); const B = require(G + 'maps.js');
for (const f of ['maps-a.js', 'maps-b.js', 'maps-c.js']) require(G + f);
const [mapId, ...ids] = process.argv.slice(2);
const m = B.LIST.find(x => x.id === mapId);
for (const id of ids) {
  const a0 = A.AMMO.find(x => x.id === id), a = P.prepAmmo(a0);
  const w = P.compileMap(m);
  const t0 = Date.now();
  const r = P.fire(w, a, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: a.fixed ? 0 : (m.range || a0.range || 10), z: 0 });
  const ms = Date.now() - t0;
  const af = r.after;
  console.log(`\n== ${m.id} / ${id}: ${r.verdict.title} | ${r.verdict.detail} (${ms} ms, ${r.tracks.length} tracks)`);
  console.log(' hottest:', af.hot && `${Math.round(af.hot.T - 273)} C on ${af.hot.label}${af.hot.melt ? ' (molten)' : ''}${af.hot.burn ? ' (burning)' : ''}`);
  console.log(' melted:', af.melted.map(x => x[0]).join(', ') || '-', '| burned:', af.burned.map(x => x[0]).join(', ') || '-');
  console.log(' rubble:', af.rubble && Math.round(af.rubble.kg) + ' kg', af.rubble && af.rubble.by.slice(0, 3).map(x => x[0] + ' ' + Math.round(x[1])).join(', '));
  for (const g of af.groups) console.log(`  [${g.label}] hits ${g.hits} (frags ${g.frags}) dv ${g.dv.toFixed(1)} m/s, peak ${Math.round(g.maxP)} kPa, maxT ${Math.round(g.maxT)} K${g.fire ? ' FIRE' : ''}${g.cooked ? ' COOKED' : ''}${g.melted ? ' MELTED' : ''}${g.why ? ' (' + g.why + ')' : ''} mass ${Math.round(g.mass)} kg`);
  const ev = {}; for (const e of r.events) ev[e.type] = (ev[e.type] || 0) + 1;
  console.log(' events:', JSON.stringify(ev));
  const heats = w.parts.reduce((s, p) => s + p.heat.length, 0), holes = w.parts.reduce((s, p) => s + p.holes.length, 0);
  console.log(' heat spots', heats, 'holes', holes, 'gone:', w.parts.filter(p => p.gone).map(p => p.label).join(', ') || '-');
}
