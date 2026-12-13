const G='D:/Claude Work/ballpark/games/breach/';const P=require(G+'physics.js'),A=require(G+'ammo.js'),B=require(G+'maps.js');for(const f of ['maps-a.js','maps-b.js','maps-c.js'])require(G+f);
const tally = {thrown:0, shred:0, melt:0, fire:0, cook:0, jolt:0};
const ex = {thrown:[], shred:[], melt:[], cook:[], jolt:[]};
for (const m of B.LIST) { const w0 = P.compileMap(m); if (!w0.groups || !w0.groups.length) continue;
  for (const a0 of A.AMMO) { const a = P.prepAmmo(a0); const w = P.compileMap(m);
    let r; try { r = P.fire(w, a, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: a.fixed ? 0 : (m.range || 10), z: 0 }); } catch (e) { console.log('ERR', m.id, a0.id, e.message); continue; }
    for (const g of r.after.groups) {
      const k = g.shredded ? 'shred' : g.dv > 2.5 ? 'thrown' : g.melted ? 'melt' : g.cooked ? 'cook' : g.dv > 0.05 ? 'jolt' : null;
      if (g.fire) tally.fire++;
      if (k) { tally[k]++; if (ex[k] && (k !== "thrown" || g.mass > 300) && ex[k].length < 14) ex[k].push(`${m.id}/${a0.id}:${g.label} dv=${g.dv.toFixed(1)} P=${g.maxP.toFixed(0)}`); }
    }
  }
}
console.log(tally); for (const k in ex) console.log(k, ex[k]);
