// BANKSHOT course + physics. Shared by the game (window.BankCourse) and the node solvability check (module.exports).
// World: a W x H green, y grows downward. The ball starts near the bottom; one putt per hole.
(function (root) {
  const W = 9, H = 14;
  const BALL = 0.28;          // ball radius
  const WALL = 0.14;          // interior wall half-thickness
  const CUP = 0.42;           // cup radius (drawn)
  const CAPTURE = 0.36;       // ball centre this close to the cup centre...
  const CAP_V = 3.0;          // ...and slower than this drops in
  const BREAK_R = 0.8, BREAK_A = 1.3; // the green slopes gently into the cup
  const VMAX = 11;            // full-power putt speed
  const DECEL = { felt: 1.6, sand: 6.5, ice: 0.32 };
  const E_RAIL = 0.8, E_PEG = 0.55, E_BUMP = 0.95, KICK = 1.4, TANG = 0.97;
  const DT = 1 / 240, TMAX = 30;

  // ---------- holes ----------
  // A template returns { name, start, cup, walls: [[x1,y1,x2,y2]], posts: [{x,y,r,bump}], zones: [{t,shape,x,y,w,h|r}] }
  const j = (r, a) => (r() * 2 - 1) * a;
  const box = (x1, y1, x2, y2) => [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]];
  const T = {
    1: [
      r => { const cx = 4.5 + j(r, 1.8), side = cx > 4.5 ? -1 : 1;
        return { name: 'The Opener', start: { x: 4.5 + j(r, 1), y: 12.2 }, cup: { x: cx, y: 2.6 + j(r, 0.6) }, walls: [], posts: [],
          zones: [{ t: 'sand', shape: 'c', x: cx + side * 2.3, y: 6.6 + j(r, 1), r: 1.2 }] }; },
      r => ({ name: 'Twin Pegs', start: { x: 4.5 + j(r, 0.4), y: 12.2 }, cup: { x: 4.5 + j(r, 0.6), y: 2.8 + j(r, 0.4) }, walls: [],
        posts: [{ x: 3.1, y: 7 + j(r, 0.6), r: 0.38 }, { x: 5.9, y: 7 + j(r, 0.6), r: 0.38 }], zones: [] }),
      r => ({ name: 'Ice Rink', start: { x: 4.5 + j(r, 1.5), y: 12.2 }, cup: { x: 4.5 + j(r, 1.5), y: 2.5 + j(r, 0.5) }, walls: [], posts: [],
        zones: [{ t: 'ice', shape: 'r', x: 0, y: 5 + j(r, 0.5), w: W, h: 3.6 }] }),
    ],
    2: [
      r => ({ name: 'The Shelf', start: { x: 1.8, y: 12.2 }, cup: { x: 1.8 + j(r, 0.6), y: 2.8 + j(r, 0.6) },
        walls: [[0, 7, 5.6 + j(r, 0.3), 7]], posts: [], zones: [] }),
      r => ({ name: 'The Block', start: { x: 4.5 + j(r, 0.3), y: 12.2 }, cup: { x: 4.5 + j(r, 0.4), y: 2.3 + j(r, 0.3) },
        walls: box(3.1, 5.6, 5.9, 8.4), posts: [], zones: [{ t: 'sand', shape: 'r', x: 3.1, y: 0.0, w: 2.8, h: 1.1 }] }),
      r => ({ name: 'The Fence', start: { x: 2.2, y: 12.2 }, cup: { x: 6.8 + j(r, 0.5), y: 2.6 + j(r, 0.5) },
        walls: [[4.5, 0, 4.5, 8.6 + j(r, 0.4)]], posts: [], zones: [] }),
    ],
    3: [
      r => ({ name: 'Pinball', start: { x: 4.5 + j(r, 1.5), y: 12.2 }, cup: { x: 4.5 + j(r, 1.2), y: 2.2 + j(r, 0.3) }, walls: [],
        posts: [{ x: 2.8, y: 6.2, r: 0.48, bump: 1 }, { x: 6.2, y: 6.2, r: 0.48, bump: 1 }, { x: 4.5, y: 8.4, r: 0.48, bump: 1 }, { x: 4.5, y: 4.3, r: 0.48, bump: 1 }],
        zones: [] }),
      r => { const cx = 4.5 + j(r, 1.6), cy = 3 + j(r, 0.4);
        return { name: 'The Bunker', start: { x: 4.5 + j(r, 1), y: 12.2 }, cup: { x: cx, y: cy }, walls: [],
          posts: [{ x: cx - 0.9, y: cy + 3.2, r: 0.34 }, { x: cx + 0.9, y: cy + 3.2, r: 0.34 }, { x: cx, y: cy + 5.2, r: 0.34 }],
          zones: [{ t: 'sand', shape: 'c', x: cx, y: cy, r: 1.6 }] }; },
      r => { const cx = 2 + j(r, 0.5), cy = 2.6 + j(r, 0.4);
        return { name: 'Glacier', start: { x: 2 + j(r, 0.3), y: 12.2 }, cup: { x: cx, y: cy },
          walls: [[0, 6.6, 5.6 + j(r, 0.3), 6.6]], posts: [],
          zones: [{ t: 'ice', shape: 'r', x: 0, y: 0, w: W, h: H }, { t: 'felt', shape: 'c', x: cx, y: cy, r: 1.5 }] }; },
      r => { const cx = 4.5 + j(r, 0.8), cy = 3.6 + j(r, 0.4), posts = [];
        for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + Math.PI / 6 + i * Math.PI / 3; posts.push({ x: cx + Math.cos(a) * 2.2, y: cy + Math.sin(a) * 2.2, r: 0.4, bump: 1 }); }
        return { name: 'The Island', start: { x: 4.5 + j(r, 1.5), y: 12.4 }, cup: { x: cx, y: cy }, walls: [], posts,
          zones: [{ t: 'ice', shape: 'r', x: 0, y: 0, w: W, h: H }, { t: 'sand', shape: 'c', x: cx, y: cy, r: 1.15 }] }; },
    ],
    4: [
      r => ({ name: 'Hairpin', start: { x: 2.2, y: 12.2 }, cup: { x: 6.8 + j(r, 0.4), y: 11.4 + j(r, 0.5) },
        walls: [[4.5, 3.6 + j(r, 0.3), 4.5, H]], posts: [], zones: [{ t: 'sand', shape: 'c', x: 0.6, y: 0.6, r: 1.6 }] }),
      r => { const gx = r() < 0.5 ? 6.6 : 2.4;
        return { name: 'The Gate', start: { x: 9 - gx, y: 12.4 }, cup: { x: 9 - gx + j(r, 0.4), y: 2.4 + j(r, 0.3) },
          walls: [[0, 7, gx - 0.75, 7], [gx + 0.75, 7, W, 7]], posts: [{ x: 4.5, y: 3.6, r: 0.42, bump: 1 }], zones: [] }; },
      r => ({ name: 'Fortress', start: { x: 4.5 + j(r, 1.2), y: 12.2 }, cup: { x: 4.5, y: 3.2 },
        walls: [[3.1, 1.7, 3.1, 4.4], [5.9, 1.7, 5.9, 4.4], [3.1, 4.4, 5.9, 4.4]], posts: [], zones: [{ t: 'sand', shape: 'r', x: 3.1, y: 4.4, w: 2.8, h: 1.4 }] }),
    ],
    5: [
      r => ({ name: 'Zigzag', start: { x: 1.6, y: 12.4 }, cup: { x: 1.6 + j(r, 0.4), y: 2.3 + j(r, 0.3) },
        walls: [[0, 9.5, 5.6 + j(r, 0.2), 9.5], [W, 5.2, 3.4 + j(r, 0.2), 5.2]], posts: [], zones: [] }),
      r => ({ name: 'Switchback', start: { x: 1.6, y: 12.4 }, cup: { x: 1.6 + j(r, 0.4), y: 2.3 + j(r, 0.3) },
        walls: [[0, 9.5, 6 + j(r, 0.2), 9.5], [W, 5.2, 3 + j(r, 0.2), 5.2]], posts: [{ x: 6.4, y: 7.35, r: 0.4, bump: 1 }],
        zones: [{ t: 'sand', shape: 'r', x: 5.6, y: 0, w: 3.4, h: 3.2 }] }),
    ],
  };

  function mirror(h) {
    const mx = x => W - x;
    h.start.x = mx(h.start.x); h.cup.x = mx(h.cup.x);
    h.walls = h.walls.map(w => [mx(w[0]), w[1], mx(w[2]), w[3]]);
    h.posts.forEach(p => { p.x = mx(p.x); });
    h.zones.forEach(z => { z.x = z.shape === 'r' ? W - z.x - z.w : mx(z.x); });
    return h;
  }
  function makeHole(tier, rng, which) {
    const list = T[tier], k = which == null ? Math.floor(rng() * list.length) : which;
    const h = list[k](rng);
    h.tier = tier; h.tpl = k;
    if (rng() < 0.5) mirror(h);
    return h;
  }

  // ---------- physics ----------
  function surfaceAt(h, x, y) { // last zone listed wins (so a felt patch can sit on ice)
    let t = 'felt';
    for (const z of h.zones) {
      const inside = z.shape === 'c' ? (x - z.x) ** 2 + (y - z.y) ** 2 <= z.r * z.r : x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
      if (inside) t = z.t;
    }
    return t;
  }
  function segHit(px, py, a, b, c, d, rad) { // closest point on segment, returns [nx, ny, pen] or null
    const vx = c - a, vy = d - b, L = vx * vx + vy * vy;
    let t = L ? ((px - a) * vx + (py - b) * vy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = a + vx * t, qy = b + vy * t, dx = px - qx, dy = py - qy, dd = dx * dx + dy * dy, R = BALL + rad;
    if (dd >= R * R) return null;
    const dist = Math.sqrt(dd) || 1e-6;
    return [dx / dist, dy / dist, R - dist];
  }
  function bounds() { return [[0, 0, W, 0], [W, 0, W, H], [W, H, 0, H], [0, H, 0, 0]]; }

  // collide position p with everything; returns list of contacts [nx, ny, pen, kind]
  function contacts(h, px, py) {
    const out = [];
    for (const w of bounds()) { const c = segHit(px, py, w[0], w[1], w[2], w[3], 0); if (c) out.push([c[0], c[1], c[2], 'rail']); }
    for (const w of h.walls) { const c = segHit(px, py, w[0], w[1], w[2], w[3], WALL); if (c) out.push([c[0], c[1], c[2], 'rail']); }
    for (let i = 0; i < h.posts.length; i++) { const p = h.posts[i];
      const dx = px - p.x, dy = py - p.y, R = BALL + p.r, dd = dx * dx + dy * dy;
      if (dd < R * R) { const d = Math.sqrt(dd) || 1e-6; out.push([dx / d, dy / d, R - d, p.bump ? 'bump' : 'peg', i]); }
    }
    return out;
  }

  // Simulate one putt. angle in radians (0 = +x, screen coords), power 0..1.
  // Returns { path: [[x,y],...] every 2 steps, events: [{t, kind, v}], end: {x,y}, sunk, t, dist }
  function simulate(h, angle, power, opts = {}) {
    let x = h.start.x, y = h.start.y, v = VMAX * Math.max(0, Math.min(1, power));
    let vx = Math.cos(angle) * v, vy = Math.sin(angle) * v;
    const path = opts.noPath ? null : [[x, y]], events = [];
    let t = 0, sunk = false, step = 0, lastHit = -1;
    while (t < TMAX) {
      t += DT; step++;
      const sp = Math.hypot(vx, vy);
      // cup break + capture
      const cx = h.cup.x - x, cy = h.cup.y - y, cd = Math.hypot(cx, cy);
      if (cd < CAPTURE && sp < CAP_V) { sunk = true; x = h.cup.x; y = h.cup.y; events.push({ t, kind: 'cup', v: sp }); break; }
      if (cd < BREAK_R && cd > 1e-4) { vx += cx / cd * BREAK_A * DT; vy += cy / cd * BREAK_A * DT; }
      // rolling resistance by surface
      const a = DECEL[surfaceAt(h, x, y)];
      const sp2 = Math.hypot(vx, vy);
      if (sp2 <= a * DT) break; // stopped
      { const k = (sp2 - a * DT) / sp2; vx *= k; vy *= k; }
      x += vx * DT; y += vy * DT;
      // collisions (a couple of passes for corners)
      for (let pass = 0; pass < 2; pass++) {
        const cs = contacts(h, x, y);
        if (!cs.length) break;
        for (const [nx, ny, pen, kind, idx] of cs) {
          x += nx * pen; y += ny * pen;
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            const e = kind === 'bump' ? E_BUMP : kind === 'peg' ? E_PEG : E_RAIL;
            const tx = vx - vn * nx, ty = vy - vn * ny;
            vx = tx * TANG - e * vn * nx; vy = ty * TANG - e * vn * ny;
            if (kind === 'bump') { vx += nx * KICK; vy += ny * KICK; const s = Math.hypot(vx, vy); if (s > VMAX * 1.1) { vx *= VMAX * 1.1 / s; vy *= VMAX * 1.1 / s; } }
            if (-vn > 0.25 && step - lastHit > 6) { events.push({ t, kind, v: -vn, idx }); lastHit = step; }
          }
        }
      }
      if (path && step % 2 === 0) path.push([x, y]);
    }
    if (path) path.push([x, y]);
    const dist = sunk ? 0 : Math.hypot(x - h.cup.x, y - h.cup.y);
    return { path, events, end: { x, y }, sunk, t, dist };
  }

  // first thing the ball would touch going straight along `angle` (for the aim line)
  function firstContact(h, angle, maxLen = 30) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let s = 0;
    while (s < maxLen) {
      s += 0.03;
      const x = h.start.x + dx * s, y = h.start.y + dy * s;
      if (contacts(h, x, y).length) return { x, y, s };
      if (Math.hypot(x - h.cup.x, y - h.cup.y) < CAPTURE) return { x, y, s, cup: true };
    }
    return { x: h.start.x + dx * maxLen, y: h.start.y + dy * maxLen, s: maxLen };
  }

  function points(res) { // 100 in the cup, else falls off with distance (0 at 5 m)
    if (res.sunk) return 100;
    const f = Math.max(0, 1 - res.dist / 5);
    return Math.round(90 * Math.pow(f, 1.5));
  }

  const API = { W, H, BALL, WALL, CUP, VMAX, DECEL, T, makeHole, simulate, firstContact, surfaceAt, points, mirror };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.BankCourse = API;
})(typeof window !== 'undefined' ? window : this);
