// BREACH calibration: fire real rounds at test plates, compare with published behaviour.
const path = 'D:/Claude Work/ballpark/games/breach/';
const P = require(path + 'physics.js');
const { AMMO } = require(path + 'ammo.js');
const AM = Object.fromEntries(AMMO.map(a => [a.id, P.prepAmmo(a)]));

// layers: [[mat, thickness m], ...] stacked along +x starting at x=0; ['gap', t] = air
function slab(layers, H) {
  let x = 0; const parts = [];
  for (const [m, t] of layers) { if (m !== 'gap') parts.push({ m, r: [x, -H, t, 2 * H] }); x += t; }
  return { id: 'cal', view: [-0.3, -H, x + 0.3, H], parts, goal: { x, y: -H, w: 0.3, h: 2 * H, label: 'Behind' } };
}
function shot(ammoId, layers, opt = {}) {
  const a = AM[ammoId];
  const H = Math.max(0.5, a.d * 40);
  const w = P.compileMap(slab(layers, H));
  if (opt.medium) w.medium = P.MAT[opt.medium];
  const r = P.fire(w, a, { x: 0.0005, y: 0, angle: opt.angle || 0, range: opt.range != null ? opt.range : (a.fixed ? 0 : (a.range || 10)) });
  const m = r.tracks.find(t => t.role === 'main');
  const jet = r.tracks.find(t => t.role === 'jet');
  const deep = jet || m;
  const total = layers.reduce((s, l) => s + l[1], 0);
  const depth = Math.min(total, Math.max(0, deep.x));
  return { r, verdict: r.verdict.title, depth, vImp: r.approach.v, vOut: r.goalHit ? r.goalHit.v : 0, through: !!r.goalHit, m: m.m / m.m0, D: m.D / m.D0 };
}
const mm = x => (x * 1000).toFixed(1) + ' mm';
const rows = [];
function T(label, ammo, layers, expect, opt) {
  const s = shot(ammo, layers, opt);
  const ok = expect === 'through' ? s.through : expect === 'stop' ? !s.through : true;
  rows.push(`${ok ? 'ok  ' : 'BAD '} ${label.padEnd(44)} ${s.verdict.padEnd(12)} imp ${s.vImp.toFixed(0).padStart(5)} m/s  ${s.through ? 'out ' + s.vOut.toFixed(0) + ' m/s' : 'depth ' + mm(s.depth)}  m ${(s.m * 100).toFixed(0)}% D x${s.D.toFixed(2)}  [want ${expect}]`);
}
// --- handgun vs steel / sheet / armour
T('9mm vs car skin 0.8 mm', 'p9', [['mild', 0.0008]], 'through');
T('9mm vs car door (2 skins + gap)', 'p9', [['mild', 0.0008], ['gap', 0.1], ['mild', 0.0008]], 'through');
T('9mm vs 3.2 mm mild (1/8")', 'p9', [['mild', 0.0032]], 'either');
T('9mm vs 6.35 mm mild (1/4")', 'p9', [['mild', 0.00635]], 'stop');
T('9mm vs IIIA aramid 8 mm', 'p9', [['aramid', 0.008], ['clay', 0.1]], 'stop', { range: 5 });
T('.44 Mag vs IIIA aramid 8 mm', 'p44', [['aramid', 0.008]], 'stop', { range: 5 });
T('.357 vs IIIA aramid 8 mm', 'p357', [['aramid', 0.008]], 'stop', { range: 5 });
T('5.56 M193 vs IIIA aramid', 'r556', [['aramid', 0.008]], 'through');
T('7.62x39 vs IIIA aramid', 'r762x39', [['aramid', 0.008]], 'through');
T('5.7x28 vs IIIA aramid', 'p57', [['aramid', 0.008]], 'through', { range: 5 });
T('compound arrow vs IIIA aramid', 'compound', [['aramid', 0.008]], 'through', { range: 10 });
T('M80 vs PE level III 25 mm', 'r308', [['uhmwpe', 0.025]], 'stop', { range: 15 });
T('M193 vs PE level III 25 mm', 'r556', [['uhmwpe', 0.025]], 'either', { range: 15 });
T('M855 vs PE level III 25 mm', 'r855', [['uhmwpe', 0.025]], 'through', { range: 15 });
T('7.62 AP vs PE level III', 'r762ap', [['uhmwpe', 0.025]], 'through', { range: 15 });
T('.30-06 AP vs level IV (9 Al2O3+12 PE)', 'r3006ap', [['alumina', 0.009], ['uhmwpe', 0.012]], 'stop', { range: 15 });
T('7.62 AP vs level IV', 'r762ap', [['alumina', 0.009], ['uhmwpe', 0.012]], 'stop', { range: 15 });
T('.50 BMG vs level IV', 'r50', [['alumina', 0.009], ['uhmwpe', 0.012]], 'through', { range: 50 });
T('9mm vs AR500 3/8"', 'p9', [['ar500', 0.0095]], 'stop');
T('M193 vs AR500 3/8"', 'r556', [['ar500', 0.0095]], 'stop', { range: 50 });
T('M855 vs AR500 3/8"', 'r855', [['ar500', 0.0095]], 'stop', { range: 50 });
T('M80 vs AR500 3/8"', 'r308', [['ar500', 0.0095]], 'stop', { range: 100 });
T('.30-06 AP vs AR500 3/8"', 'r3006ap', [['ar500', 0.0095]], 'through', { range: 50 });
T('7.62 AP vs AR500 3/8"', 'r762ap', [['ar500', 0.0095]], 'through', { range: 50 });
T('.50 BMG vs AR500 3/8"', 'r50', [['ar500', 0.0095]], 'through', { range: 100 });
T('.22LR vs 1 mm mild', 'p22', [['mild', 0.001]], 'either');
// --- soft media depths
T('9mm into water (depth)', 'p9', [['water', 6]], 'stop', { range: 3 });
T('5.56 into water (depth)', 'r556', [['water', 6]], 'stop', { range: 3 });
T('.50 BMG into water (depth)', 'r50', [['water', 6]], 'stop', { range: 3 });
T('9mm into pine (depth)', 'p9', [['pine', 2]], 'stop');
T('5.56 into pine (depth)', 'r556', [['pine', 2]], 'stop');
T('7.62 M80 into pine (depth)', 'r308', [['pine', 2]], 'stop');
T('9mm into gel (depth)', 'p9', [['gel', 2]], 'stop', { range: 3 });
T('9mm JHP into gel (depth)', 'p9hp', [['gel', 2]], 'stop', { range: 3 });
T('5.56 into sand (depth)', 'r556', [['sand', 3]], 'stop');
T('.50 BMG into sand (depth)', 'r50', [['sand', 3]], 'stop');
T('7.62 M80 into concrete (depth)', 'r308', [['concrete', 2]], 'stop');
T('.50 BMG into concrete (depth)', 'r50', [['concrete', 2]], 'stop');
T('9mm vs brick 100 mm', 'p9', [['brick', 0.1]], 'stop');
T('M80 vs brick 100 mm', 'r308', [['brick', 0.1]], 'either');
T('9mm vs drywall x2 (12.5mm, gap)', 'p9', [['drywall', 0.0125], ['gap', 0.09], ['drywall', 0.0125]], 'through');
// --- medieval
T('longbow vs 2 mm plate + gambeson', 'longbow', [['plate', 0.002], ['linen', 0.02]], 'stop', { range: 30 });
T('longbow vs 1 mm plate', 'longbow', [['mild', 0.001]], 'through', { range: 30 });
T('longbow vs gambeson only 20 mm', 'longbow', [['linen', 0.02]], 'through', { range: 30 });
T('musket vs 2 mm plate', 'musket', [['mild', 0.002]], 'through', { range: 30 });
// --- soft / blunt
T('chicken vs airliner windshield 25 mm lam', 'chicken', [['lglass', 0.025]], 'stop');
T('chicken vs 6 mm acrylic', 'chicken', [['acrylic', 0.006]], 'through');
T('baseball vs window 4 mm', 'baseball', [['glass', 0.004]], 'through');
T('BB vs window 4 mm', 'bb', [['glass', 0.004]], 'either');
T('golf vs window 4 mm', 'golf', [['glass', 0.004]], 'through');
T('paintball vs window 4 mm', 'paintball', [['glass', 0.004]], 'stop');
T('hail vs car roof 0.7 mm', 'hail', [['mild', 0.0007]], 'stop');
// --- space
T('meteoroid vs 4.8 mm Al wall', 'meteor', [['alu', 0.0048]], 'through', { medium: 'vacuum' });
T('meteoroid vs Whipple (2mm+10cm+4.8mm)', 'meteor', [['alu', 0.002], ['gap', 0.1], ['alu', 0.0048]], 'stop', { medium: 'vacuum' });
// --- HEAT
T('RPG-7 vs 280 mm RHA', 'rpg7', [['rha', 0.28]], 'through');
T('RPG-7 vs 320 mm RHA', 'rpg7', [['rha', 0.32]], 'stop');
T('RPG-7 vs ERA + 120 mm RHA', 'rpg7', [['era', 0.03], ['gap', 0.02], ['rha', 0.12]], 'stop');
T('PG-7VR vs ERA + 300 mm RHA', 'rpg7vr', [['era', 0.03], ['gap', 0.02], ['rha', 0.3]], 'through');
T('RPG-7 vs 600 mm concrete', 'rpg7', [['concrete', 0.6]], 'either');
T('RPG-7 vs 10mm skirt + 0.5m gap + 250 RHA', 'rpg7', [['rha', 0.01], ['gap', 0.5], ['rha', 0.25]], 'either');
T('Javelin vs ERA + 700 RHA', 'javelin', [['era', 0.03], ['gap', 0.02], ['rha', 0.7]], 'through');
// --- big stuff
T('GBU-28 into concrete (depth)', 'gbu28', [['concrete', 40]], 'stop', { angle: 0 });
T('GBU-28 into earth (depth)', 'gbu28', [['soil', 80]], 'stop', { angle: 0 });
T('BLU-109 into r.concrete (depth)', 'blu109', [['rconcrete', 20]], 'stop', { angle: 0 });
T('MOP into r.concrete (depth)', 'mop', [['rconcrete', 80]], 'stop', { angle: 0 });
T('Rods from God into concrete', 'rods', [['concrete', 80]], 'stop', { angle: 0 });
T('Railgun into RHA', 'railgun', [['rha', 3]], 'stop');
console.log(rows.join('\n'));
console.log('\nSemi-infinite RHA at muzzle velocity:');
for (const id of ['p9', 'r556', 'r855', 'r308', 'r762ap', 'r3006ap', 'r50', 'r50ap', 'r50slap', 'r145', 'c20', 'c25', 'c30', 'c40', 'k88', 'k105', 'k125', 'k120', 'k120du', 'k16', 'railgun', 'rods', 'nail'])
  console.log(`  ${AM[id].name.padEnd(34)} ${(P.rhaPen(AM[id]) * 1000).toFixed(0).padStart(5)} mm`);
console.log('\nJet lengths:', Object.values(AM).filter(a => a.heat).map(a => `${a.id} ${(a.heat.jetL * 1000).toFixed(0)}mm`).join(', '));
