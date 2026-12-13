// Validate every BREACH map and fire its test rounds.
// usage: node check-maps.cjs [file-filter e.g. maps-a] [--quiet]
const fs = require('fs');
const G = 'D:/Claude Work/ballpark/games/breach/';
const Phys = require(G + 'physics.js');
const { AMMO, AMMO_CATS } = require(G + 'ammo.js');
const B = require(G + 'maps.js');
const filter = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null;
const quiet = process.argv.includes('--quiet');
const files = fs.readdirSync(G).filter(f => /^maps-.*\.js$/.test(f)).sort();
const before = B.LIST.length;
const origin = new Map(B.LIST.map(m => [m, 'maps.js']));
for (const f of files) {
  const n0 = B.LIST.length;
  try { require(G + f); } catch (e) { console.log(`ERROR loading ${f}: ${e.stack}`); process.exitCode = 1; continue; }
  for (let i = n0; i < B.LIST.length; i++) origin.set(B.LIST[i], f);
}
const CATS = ['Everyday', 'Walls & buildings', 'Cars & trucks', 'Armour & shields', 'Military vehicles', 'Vaults & safes', 'Fortifications', 'Nature & water', 'Air & space', 'Weird & wonderful'];
const SCENES = ['range', 'street', 'house', 'indoor', 'vault', 'desert', 'field', 'pool', 'sea', 'space', 'sky', 'castle', 'snow', 'lab', 'forest'];
const AM = Object.fromEntries(AMMO.map(a => [a.id, Phys.prepAmmo(a)]));
const ids = new Set();
let errors = 0, warns = 0;
const counts = {};
const err = (m, s) => { errors++; console.log(`  ERROR [${m.id}] ${s}`); };
const warn = (m, s) => { warns++; console.log(`  warn  [${m.id}] ${s}`); };
const NONASCII = /[^\x20-\x7E]/;
for (const m of B.LIST) {
  const file = origin.get(m);
  if (filter && !file.includes(filter)) continue;
  counts[m.cat] = (counts[m.cat] || 0) + 1;
  if (!quiet) console.log(`${file.padEnd(10)} ${m.id.padEnd(22)} ${m.cat.padEnd(18)} ${m.name}`);
  if (!m.id || ids.has(m.id)) err(m, 'missing or duplicate id'); ids.add(m.id);
  if (!/^[a-z0-9-]+$/.test(m.id || '')) err(m, 'id must be lowercase a-z 0-9 -');
  if (!CATS.includes(m.cat)) err(m, `bad cat "${m.cat}"`);
  if (!SCENES.includes(m.scene)) err(m, `bad scene "${m.scene}" (use one of ${SCENES.join(', ')})`);
  for (const k of ['name', 'blurb', 'fact']) { if (!m[k]) err(m, `missing ${k}`); else if (NONASCII.test(m[k])) err(m, `${k} has non-ASCII characters (plain ASCII only, no emoji)`); }
  if (m.name && m.name.length > 30) warn(m, `name is long (${m.name.length} chars)`);
  if (m.blurb && m.blurb.length > 140) warn(m, `blurb is long (${m.blurb.length} chars)`);
  const v = m.view;
  if (!v || v.length !== 4 || !(v[2] > v[0]) || !(v[3] > v[1])) { err(m, 'bad view'); continue; }
  const asp = (v[2] - v[0]) / (v[3] - v[1]);
  if (asp < 0.9 || asp > 2.4) warn(m, `view aspect ${asp.toFixed(2)} (keep 1.2 - 2.0)`);
  if (!m.aim || m.aim.length !== 3) err(m, 'aim must be [x, y, angleDeg]');
  else if (m.aim[0] < v[0] || m.aim[0] > v[2] || m.aim[1] < v[1] || m.aim[1] > v[3]) err(m, 'aim point outside view');
  if (!AM[m.ammo]) err(m, `default ammo "${m.ammo}" not found`);
  if (!Array.isArray(m.tests) || m.tests.length < 3) err(m, 'tests needs 3-8 ammo ids');
  else for (const t of m.tests) if (!AM[t]) err(m, `test ammo "${t}" not found`);
  const g = m.goal;
  if (!g || !(g.w > 0) || !(g.h > 0) || !g.label) err(m, 'bad goal');
  else if (g.x < v[0] || g.y < v[1] || g.x + g.w > v[2] + 1e-9 || g.y + g.h > v[3] + 1e-9) err(m, 'goal not inside view');
  let w;
  try { w = Phys.compileMap(m); } catch (e) { err(m, 'compile: ' + e.message); continue; }
  if (w.parts.length > 160) warn(m, `${w.parts.length} parts (keep under ~120 for speed)`);
  for (const p of w.parts) {
    const b = p.bbox;
    if (!p.bg && !p.raw.who && (b[2] < v[0] || b[0] > v[2] || b[3] < v[1] || b[1] > v[3])) warn(m, `part "${p.label}" is completely outside the view`);
    if (p.label && NONASCII.test(p.label)) err(m, `label "${p.label}" has non-ASCII characters`);
  }
  // people: a limb may leave the picture, the person may not
  const ppl = {};
  for (const p of w.parts) if (p.raw.who) (ppl[p.raw.who] = ppl[p.raw.who] || []).push(p);
  for (const k in ppl) {
    const out = ppl[k].every(p => { const b = p.bbox; return b[2] < v[0] || b[0] > v[2] || b[3] < v[1] || b[1] > v[3]; });
    if (out) warn(m, `person "${ppl[k][0].label}" is completely outside the view`);
    const head = ppl[k].find(p => p.raw.zone === 'head');
    if (head && !out) { const b = head.bbox; if (b[2] < v[0] || b[0] > v[2] || b[3] < v[1] || b[1] > v[3]) warn(m, `${head.label}'s head is outside the view`); }
  }
  if (!m.aim) continue;
  // fire default + tests
  const res = [];
  const verdicts = new Set();
  let slow = 0;
  for (const id of [...new Set([m.ammo, ...(m.tests || [])])]) {
    const a = AM[id]; if (!a) continue;
    Phys.resetDamage(w);
    const t0 = Date.now();
    let r;
    try {
      const ang = m.aim[2];
      r = Phys.fire(w, a, { x: m.aim[0], y: m.aim[1], angle: ang, range: a.fixed ? 0 : (m.range || a.range || 10) });
    } catch (e) { err(m, `fire ${id}: ${e.stack}`); continue; }
    const ms = Date.now() - t0;
    if (ms > 250) slow++;
    for (const tr of r.tracks) for (const p of tr.pts) if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.v)) { err(m, `NaN in track for ${id}`); break; }
    verdicts.add(r.goalHit ? 'in' : 'out');
    res.push(`${id}:${r.goalHit ? 'IN' : r.verdict.title.toLowerCase().replace(/ /g, '_')}${ms > 120 ? `(${ms}ms)` : ''}`);
    if (r.verdict.code === 'miss' && id === m.ammo) warn(m, `default ammo ${id} MISSES the target from the default aim`);
  }
  if (slow) warn(m, `${slow} shots took over 250 ms`);
  if (verdicts.size < 2) warn(m, 'all test rounds give the same result (pick tests so some get in and some do not)');
  if (!quiet) console.log('     ' + res.join('  '));
}
console.log(`\n${B.LIST.length} maps total (${before} in maps.js). ${errors} errors, ${warns} warnings.`);
console.log('per category (filtered):', JSON.stringify(counts));
if (errors) process.exitCode = 1;
