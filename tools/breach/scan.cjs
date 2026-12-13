const G='D:/Claude Work/ballpark/games/breach/';const P=require(G+'physics.js'),A=require(G+'ammo.js'),B=require(G+'maps.js');for(const f of ['maps-a.js','maps-b.js','maps-c.js'])require(G+f);
for (const v of [null, 2e4, 1e8, 1e100]) {
let bad=0,n=0,maxMs=0;for(const m of B.LIST)for(const id of [m.ammo,...m.tests.slice(0,3)]){const a=Object.assign({},P.prepAmmo(A.AMMO.find(x=>x.id===id)));if(v)a.v=v;const w=P.compileMap(m);const t0=Date.now();const r=P.fire(w,a,{x:m.aim[0],y:m.aim[1],angle:m.aim[2],range:a.fixed?0:(m.range||10),z:0});
// second shot on the damaged world, like a player firing again
const r2=P.fire(w,a,{x:m.aim[0],y:m.aim[1],angle:m.aim[2],range:a.fixed?0:(m.range||10),z:0});
maxMs=Math.max(maxMs,Date.now()-t0);n++;
const chk=(v,s)=>{if(typeof v==='number'&&!isFinite(v)){bad++;if(bad<5)console.log('non-finite',s,m.id,id);}};
for(const p of w.parts){for(const h of p.heat){chk(h.T,'T');chk(h.r,'r');chk(h.x,'x');}for(const h of p.holes){chk(h.r,'hole');}}for(const rr of [r,r2]){for(const g of rr.after.groups){chk(g.dv,'dv');for(const k of g.kicks){chk(k.vx,'vx');chk(k.w,'w');}}if(rr.after.hot)chk(rr.after.hot.T,'hot');chk(rr.after.rubble.kg,'rubble');}}
console.log('v=',v||'real',n,'shot pairs, non-finite:',bad,'slowest pair',maxMs,'ms');}
