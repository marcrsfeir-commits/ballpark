// Brute-force check that every BANKSHOT hole template can be holed in one putt.
// node tools/bankshot-check.mjs [seedsPerTemplate=4] [angleStepDeg=0.5]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const C = require('../games/bankshot/course.js');

function rng(seed) { // same as shared/bp.js Ballpark.rng
  let h = 2166136261; const s = String(seed);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const seeds = +process.argv[2] || 4, step = (+process.argv[3] || 0.5) * Math.PI / 180;
let bad = 0;
for (const tier of (process.argv[4] ? process.argv[4].split(",").map(Number) : [1, 2, 3, 4, 5])) {
  C.T[tier].forEach((_, k) => {
    for (let s = 0; s < seeds; s++) {
      const h = C.makeHole(tier, rng(`chk-${tier}-${k}-${s}`), k);
      // placement sanity: start/cup not touching walls or posts
      const clear = (p, r) => !h.walls.some(w => { const vx = w[2] - w[0], vy = w[3] - w[1], L = vx * vx + vy * vy; let t = ((p.x - w[0]) * vx + (p.y - w[1]) * vy) / L; t = Math.max(0, Math.min(1, t)); return Math.hypot(p.x - w[0] - vx * t, p.y - w[1] - vy * t) < r + C.WALL; })
        && !h.posts.some(q => Math.hypot(p.x - q.x, p.y - q.y) < r + q.r) && p.x > r && p.x < C.W - r && p.y > r && p.y < C.H - r;
      if (!clear(h.start, C.BALL + 0.05) || !clear(h.cup, C.CUP)) { console.log('PLACEMENT', tier, h.name, s); bad++; }
      let sinks = 0, total = 0, direct = false, angles = new Set();
      for (let a = 0; a < Math.PI * 2; a += step) {
        for (let p = 0.04; p <= 1.0001; p += 0.01) {
          total++;
          const r = C.simulate(h, a, p, { noPath: true });
          if (r.sunk) { sinks++; angles.add(Math.round(a / step)); if (!r.events.some(e => e.kind !== 'cup')) direct = true; }
        }
      }
      const pct = (100 * sinks / total).toFixed(3);
      const ok = sinks >= 3;
      if (!ok) bad++;
      console.log(`${ok ? 'ok ' : 'BAD'} T${tier} ${h.name.padEnd(16)} seed ${s}  sink ${pct}% (${sinks})  angles ${angles.size}  direct ${direct}`);
    }
  });
}
console.log(bad ? `${bad} problem(s)` : 'all holes sinkable');
process.exit(bad ? 1 : 0);
