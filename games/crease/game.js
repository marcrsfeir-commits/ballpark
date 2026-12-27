// CREASE: a sheet is folded a few times and punched right through. Mark where the holes will be when it opens out.
// Everything sits on an N x N lattice. Folds run along lattice lines or 45-degree diagonals, so every cell lands exactly
// on another cell and the answer is exact. Daily = five sheets seeded by the date (same for everyone).
(() => {
  const $ = id => document.getElementById(id);
  const store = Ballpark.store('crease');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EPOCH = '2026-12-27', HOLE = 0.3;
  
  const PAPERS = [['#ff7a59', '#ffe9dd'], ['#f6c445', '#fff6da'], ['#5cb8f2', '#e4f4ff'], ['#ef7fae', '#ffe8f1'], ['#a48bf0', '#efeaff'], ['#8fd05a', '#f0fadf']];

  // ---------- puzzle ----------
  // A fold {a, b, c}: everything with a*x + b*y > c is flipped across the line a*x + b*y = c, on top of the rest.
  const side = (f, x, y) => f.a * x + f.b * y - f.c;
  function reflect(f, x, y) { const k = 2 * side(f, x, y) / (f.a * f.a + f.b * f.b); return [x - k * f.a, y - k * f.b]; }
  const TRI = [[.5, .2], [.5, .8], [.2, .5], [.8, .5]]; // each cell is four triangles, so diagonal folds stay exact
  // where one sheet point ends up after the folds; cut = a fold ran through it
  function land(folds, x, y) {
    let cut = false;
    for (const f of folds) { const s = side(f, x, y); if (Math.abs(s) < 1e-9) cut = true; else if (s > 0) [x, y] = reflect(f, x, y); }
    return { x, y, cut };
  }
  // the folded packet: for each cell it covers, which sheet cells are stacked there
  function stack(N, folds) {
    const cells = new Map(), bad = new Set();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const p = land(folds, i + .5, j + .5), k = Math.floor(p.y) * N + Math.floor(p.x);
      if (p.cut) bad.add(k); else { if (!cells.has(k)) cells.set(k, []); cells.get(k).push(j * N + i); }
    }
    for (const k of bad) cells.delete(k);
    return cells;
  }
  function silhouette(N, folds) {
    const m = new Map();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const [u, v] of TRI) { const p = land(folds, i + u, j + v); m.set(p.x.toFixed(1) + ',' + p.y.toFixed(1), p); }
    return [...m.values()];
  }
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  function foldOptions(N, folds) {
    const sil = silhouette(N, folds), out = [];
    for (const [a, b] of DIRS) for (let c = -2 * N; c <= 2 * N; c++) {
      const f = { a, b, c }; let n = 0, ok = true;
      for (const p of sil) if (side(f, p.x, p.y) > 0) { n++; const [x, y] = reflect(f, p.x, p.y); if (x < 0 || y < 0 || x > N || y > N) { ok = false; break; } }
      const part = n / sil.length;
      if (ok && part >= 0.16 && part <= 0.5001) out.push({ ...f, diag: !!(a && b), half: part > 0.49 });
    }
    return out;
  }
  // folds, punches, allowed hole count, diagonal folds wanted [min, max], uneven folds wanted (at least)
  const TIERS = {
    1: { N: 6, f: 1, p: 2, h: [4, 4], d: [0, 1], u: 0 },
    2: { N: 6, f: 2, p: 1, h: [4, 4], d: [0, 0], u: 0 },
    3: { N: 6, f: 2, p: 2, h: [5, 8], d: [1, 1], u: 0 },
    4: { N: 6, f: 3, p: 2, h: [7, 11], d: [0, 2], u: 1 },
    5: { N: 8, f: 4, p: 2, h: [10, 18], d: [1, 2], u: 1 },
  };
  function makePuzzle(tier, seed) {
    const r = Ballpark.rng(seed), T = TIERS[tier], N = T.N, pick = a => a[Math.floor(r() * a.length)];
    for (let tries = 0; tries < 4000; tries++) {
      const folds = [];
      while (folds.length < T.f) {
        const opts = foldOptions(N, folds), wantD = r() < 0.4 && T.d[1] > 0, wantHalf = r() < 0.55;
        let o = opts.filter(x => x.diag === wantD); if (o.some(x => x.half === wantHalf)) o = o.filter(x => x.half === wantHalf);
        if (!o.length) break;
        folds.push(pick(o));
      }
      if (folds.length < T.f) continue;
      const d = folds.filter(f => f.diag).length;
      if (d < T.d[0] || d > T.d[1] || folds.filter(f => !f.half).length < T.u) continue;
      const cells = stack(N, folds), keys = [...cells.keys()].sort((x, y) => x - y);
      if (keys.length < 4) continue;
      const punches = [];
      while (punches.length < T.p) { const k = pick(keys); if (!punches.includes(k)) punches.push(k); }
      if (!punches.some(k => cells.get(k).length > 1)) continue;
      const holes = punches.flatMap(k => cells.get(k)).sort((x, y) => x - y);
      if (holes.length < T.h[0] || holes.length > T.h[1]) continue;
      return build({ tier, seed, N, folds, punches, holes, paper: PAPERS[Math.floor(r() * PAPERS.length)] });
    }
    throw new Error('no puzzle for tier ' + tier);
  }

  // ---------- paper as layers of polygons (only for drawing) ----------
  // layer: sheet = outline on the open sheet, m = [a,b,c,d,e,f] sheet -> folded position, flip = back side up
  const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  function split(l, f) {
    const s = l.sheet.map(p => { const q = at(l.m, p[0], p[1]); return side(f, q[0], q[1]); }), lo = [], hi = [];
    l.sheet.forEach((p, i) => {
      const j = (i + 1) % s.length, q = l.sheet[j];
      if (s[i] <= 1e-9) lo.push(p); if (s[i] >= -1e-9) hi.push(p);
      if ((s[i] > 1e-9 && s[j] < -1e-9) || (s[i] < -1e-9 && s[j] > 1e-9)) { const t = s[i] / (s[i] - s[j]), z = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]; lo.push(z); hi.push(z); }
    });
    const real = (poly, sgn) => poly.length > 2 && s.some(v => v * sgn > 1e-9);
    return [real(lo, -1) ? { ...l, sheet: lo } : null, real(hi, 1) ? { ...l, sheet: hi } : null];
  }
  function inside(poly, x, y) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
  function build(P) {
    const N = P.N; let L = [{ sheet: [[0, 0], [N, 0], [N, N], [0, N]], m: [1, 0, 0, 1, 0, 0], flip: false }];
    P.states = [L]; P.steps = [];
    for (const f of P.folds) {
      const stay = [], move = [];
      for (const l of L) { const [lo, hi] = split(l, f); if (lo) stay.push(lo); if (hi) move.push(hi); }
      const [ex, ey] = reflect(f, 0, 0), [ux, uy] = reflect(f, 1, 0), [vx, vy] = reflect(f, 0, 1);
      const R = [ux - ex, uy - ey, vx - ex, vy - ey, ex, ey];
      const flipped = move.map(l => { const m = l.m, o = at(R, m[4], m[5]); return { sheet: l.sheet, flip: !l.flip, m: [R[0] * m[0] + R[2] * m[1], R[1] * m[0] + R[3] * m[1], R[0] * m[2] + R[2] * m[3], R[1] * m[2] + R[3] * m[3], o[0], o[1]] }; }).reverse();
      P.steps.push({ f, stay, move }); L = [...stay, ...flipped]; P.states.push(L);
    }
    P.creases = L.map(l => l.sheet);
    return P;
  }

  // ---------- drawing ----------
  const RING = Array.from({ length: 22 }, (_, i) => [Math.cos(i / 22 * Math.PI * 2) * HOLE, Math.sin(i / 22 * Math.PI * 2) * HOLE]);
  function mix(hex, k) { const n = parseInt(hex.slice(1), 16), g = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return `rgb(${g(n >> 16)},${g(n >> 8 & 255)},${g(n & 255)})`; }
  // v = {x, y, u}: canvas position of the sheet's corner and pixels per cell. proj bends points while a flap is in the air.
  function trace(ctx, v, pts, proj) { pts.forEach((p, i) => { const q = proj ? proj(p) : p; ctx[i ? 'lineTo' : 'moveTo'](v.x + q[0] * v.u, v.y + q[1] * v.u); }); ctx.closePath(); }
  function layer(ctx, v, P, l, holes, o = {}) {
    const back = l.flip !== !!o.over;
    ctx.beginPath(); trace(ctx, v, l.sheet.map(p => at(l.m, p[0], p[1])), o.proj);
    if (holes) for (const h of holes) {
      const x = h.i % P.N + .5, y = Math.floor(h.i / P.N) + .5; if (!inside(l.sheet, x, y)) continue;
      const c = at(l.m, x, y); trace(ctx, v, RING.map(r => [c[0] + r[0] * h.s, c[1] + r[1] * h.s]), o.proj);
    }
    ctx.fillStyle = mix(P.paper[back ? 1 : 0], -(o.dark || 0)); ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(40,20,10,.3)'; ctx.lineWidth = Math.max(.7, v.u * .022); ctx.lineJoin = 'round'; ctx.stroke();
  }
  function shadow(ctx, v, layers, dx, dy, alpha, proj) {
    ctx.beginPath(); // separate paths wound the same way, so overlaps don't get darker
    for (const l of layers) { let pts = l.sheet.map(p => at(l.m, p[0], p[1])).map(p => proj ? proj(p) : p); let A = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; }); if (A < 0) pts.reverse(); trace(ctx, { x: v.x + dx * v.u, y: v.y + dy * v.u, u: v.u }, pts); }
    ctx.fillStyle = `rgba(0,20,18,${alpha})`; ctx.fill();
  }
  function lattice(ctx, v, N, thumb) {
    ctx.strokeStyle = 'rgba(0,30,26,.17)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 1; i < N; i++) { const a = Math.round(v.x + i * v.u) + .5, b = Math.round(v.y + i * v.u) + .5; ctx.moveTo(a, v.y); ctx.lineTo(a, v.y + N * v.u); ctx.moveTo(v.x, b); ctx.lineTo(v.x + N * v.u, b); }
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,248,234,${thumb ? .4 : .5})`; ctx.setLineDash(thumb ? [2, 2] : [5, 5]); ctx.strokeRect(v.x, v.y, N * v.u, N * v.u); ctx.setLineDash([]);
  }
  function matGrid(ctx, v, N) {
    ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 1; i < N; i++) { const a = Math.round(v.x + i * v.u) + .5, b = Math.round(v.y + i * v.u) + .5; ctx.moveTo(a, v.y); ctx.lineTo(a, v.y + N * v.u); ctx.moveTo(v.x, b); ctx.lineTo(v.x + N * v.u, b); }
    ctx.stroke();
  }
  function flat(ctx, v, P, k, holes, thumb) {
    matGrid(ctx, v, P.N); shadow(ctx, v, P.states[k], .05, .09, .35);
    for (const l of P.states[k]) layer(ctx, v, P, l, holes);
    lattice(ctx, v, P.N, thumb);
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function folding(ctx, v, P, k, t, holes) { // t = 0 open, 1 folded over
    const { f, stay, move } = P.steps[k], len = Math.hypot(f.a, f.b), nx = f.a / len, ny = f.b / len, th = Math.PI * t, N = P.N;
    const lift = z => p => { const d = side(f, p[0], p[1]) / len, h = Math.max(0, d) * Math.sin(th), q = d * (Math.cos(th) - 1), g = z ? 1 + .3 * h / N : 1; const x = p[0] + nx * q, y = p[1] + ny * q; return z ? [N / 2 + (x - N / 2) * g, N / 2 + (y - N / 2) * g] : [x + h * .16, y + h * .28]; };
    matGrid(ctx, v, N); shadow(ctx, v, stay, .05, .09, .35);
    for (const l of stay) layer(ctx, v, P, l, holes);
    shadow(ctx, v, move, .05, .09, .28, lift(false));
    const over = t > .5;
    for (const l of over ? [...move].reverse() : move) layer(ctx, v, P, l, holes, { proj: lift(true), over, dark: .24 * Math.sin(th) });
    lattice(ctx, v, N);
  }
  function foldLine(ctx, v, P, k, t) {
    const f = P.folds[k], N = P.N, pts = []; // where the fold line meets the sheet square
    for (const [x0, y0, x1, y1] of [[0, 0, N, 0], [N, 0, N, N], [N, N, 0, N], [0, N, 0, 0]]) { const a = side(f, x0, y0), b = side(f, x1, y1); if (a * b <= 0 && a !== b) { const s = a / (a - b); pts.push([x0 + s * (x1 - x0), y0 + s * (y1 - y0)]); } }
    if (pts.length < 2) return;
    const p = pts[0], q = pts.reduce((m, z) => Math.hypot(z[0] - p[0], z[1] - p[1]) > Math.hypot(m[0] - p[0], m[1] - p[1]) ? z : m, p), e = Math.min(1, t * 1.6);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, v.u * .06); ctx.setLineDash([v.u * .2, v.u * .14]); ctx.beginPath(); ctx.moveTo(v.x + p[0] * v.u, v.y + p[1] * v.u); ctx.lineTo(v.x + (p[0] + (q[0] - p[0]) * e) * v.u, v.y + (p[1] + (q[1] - p[1]) * e) * v.u); ctx.stroke(); ctx.setLineDash([]);
  }
  const punchHoles = (P, n) => { const s = new Set(P.punches.slice(0, n)); return P.holes.filter(i => { const p = land(P.folds, i % P.N + .5, Math.floor(i / P.N) + .5); return s.has(Math.floor(p.y) * P.N + Math.floor(p.x)); }).map(i => ({ i, s: 1 })); };
  // one moment of a clip: 'line' and 'fold' while folding, 'punch', 'hold', 'open' while unfolding
  function moment(ctx, v, P, s, t) {
    const K = P.folds.length;
    if (s.t === 'line') { flat(ctx, v, P, s.k, null); foldLine(ctx, v, P, s.k, t); }
    else if (s.t === 'fold') folding(ctx, v, P, s.k, ease(t), null);
    else if (s.t === 'open') folding(ctx, v, P, s.k, 1 - ease(t), s.holes);
    else if (s.t === 'flat') flat(ctx, v, P, s.k, s.holes);
    else if (s.t === 'punch') {
      const done = t >= .45, k = P.punches[s.k], x = v.x + (k % P.N + .5) * v.u, y = v.y + (Math.floor(k / P.N) + .5) * v.u;
      flat(ctx, v, P, K, punchHoles(P, s.k + (done ? 1 : 0)));
      const z = done ? (t - .45) / .55 : 1 - t / .45, g = 1 + z * z * 1.6, r = HOLE * v.u * g;
      ctx.globalAlpha = 1 - z * .85; ctx.strokeStyle = '#e8eef0'; ctx.lineWidth = v.u * .11 * g; ctx.beginPath(); ctx.arc(x, y - z * v.u * .5, r + ctx.lineWidth / 2, 0, 7); ctx.stroke(); ctx.strokeStyle = '#6d7f82'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  const foldClip = P => [{ t: 'flat', k: 0, d: .3 }, ...P.folds.flatMap((_, k) => [{ t: 'line', k, d: .5 }, { t: 'fold', k, d: .85 }]), ...P.punches.map((_, k) => ({ t: 'punch', k, d: .65 })), { t: 'flat', k: P.folds.length, d: .35, holes: punchHoles(P, 9) }];
  const openClip = P => { const holes = P.holes.map(i => ({ i, s: 1 })); return [{ t: 'flat', k: P.folds.length, d: .3, holes }, ...P.folds.map((_, i) => ({ t: 'open', k: P.folds.length - 1 - i, d: .8, holes }))]; };

  // ---------- sound ----------
  let AC = null, muted = store.get('muted', false);
  function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no audio */ } } if (AC && AC.state === 'suspended') AC.resume(); }
  function tone(f, d, vol, type = 'sine', when = 0, to = f) { if (muted || !AC) return; const t = AC.currentTime + when, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .02); }
  let noise = null;
  function rustle(d, vol, freq) { // filtered noise: paper
    if (muted || !AC) return;
    if (!noise) { noise = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const b = noise.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (.5 + .5 * Math.sin(i / 700) * Math.random()); }
    const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(freq * .6, t); f.frequency.linearRampToValueAtTime(freq, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + d * .5); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f).connect(g).connect(AC.destination); s.start(t, Math.random() * .3, d + .05);
  }
  const sfx = { fold: () => rustle(.6, .16, 3600), punch: () => { tone(170, .09, .28, 'triangle', 0, 70); rustle(.06, .3, 1900); }, mark: () => tone(420, .06, .1, 'triangle', 0, 240), unmark: () => tone(240, .06, .07, 'triangle', 0, 330), hit: n => tone(520 * Math.pow(2, Math.min(n, 14) / 12), .16, .1), miss: () => tone(190, .2, .09, 'triangle', 0, 130), win: () => [0, 4, 7, 12].forEach((s, i) => tone(523 * Math.pow(2, s / 12), .3, .09, 'sine', i * .08)) };
  function paintMute() { $('mute').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>${muted ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12"/>'}</svg>`; $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Mute sound'); }
  $('mute').onclick = () => { muted = !muted; store.set('muted', muted); paintMute(); audio(); };

  // ---------- state ----------
  const cv = $('c'), cx = cv.getContext('2d');
  let P = null, mode = 'daily', phase = 'idle', round = 0, marks = new Set(), clip = null, ci = 0, ct = 0, peek = -1, cursor = -1, judged = 0, result = null, review = false;
  let V = { x: 0, y: 0, u: 40 }, W = 0, H = 0, raf = 0, last = 0, pops = new Map(), run = null, lastHeard = -1;
  const scoreOf = (P, m) => { const hit = P.holes.filter(i => m.has(i)).length, extra = m.size - hit, miss = P.holes.length - hit; return { hit, extra, miss, pts: Math.round(100 * hit / (hit + extra + miss)) }; };
  const grade = p => p === 100 ? 'g' : p >= 65 ? 'y' : p >= 35 ? 'o' : 'r';

  function layout() {
    const b = $('stage').getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = b.width; H = b.height;
    if (!W || !H) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (P) { const s = Math.max(60, Math.min(W - 32, H - 20, 560)); V = { u: s / P.N, x: (W - s) / 2, y: (H - s) / 2 }; }
    draw();
  }
  function ring(x, y, r, col, w, dash) { cx.beginPath(); cx.arc(x, y, r, 0, 7); if (dash) cx.setLineDash(dash); cx.lineWidth = w + 2.5; cx.strokeStyle = 'rgba(0,25,22,.75)'; cx.stroke(); cx.lineWidth = w; cx.strokeStyle = col; cx.stroke(); cx.setLineDash([]); }
  const cell = i => [V.x + (i % P.N + .5) * V.u, V.y + (Math.floor(i / P.N) + .5) * V.u];
  function draw() {
    cx.clearRect(0, 0, W, H); if (!P) return;
    if (peek >= 0) { flat(cx, V, P, peek + 1, peek === P.folds.length - 1 ? punchHoles(P, 9) : null); return; }
    if (clip) moment(cx, V, P, clip[ci], ct / clip[ci].d);
    else if (phase === 'mark') flat(cx, V, P, 0, [...marks].map(i => ({ i, s: pops.has(i) ? pops.get(i) : 1 })));
    else if (phase === 'judge' || phase === 'done') { flat(cx, V, P, 0, P.holes.map(i => ({ i, s: 1 }))); creases(cx, V); }
    if (phase === 'open' || phase === 'judge' || phase === 'done') {
      const list = verdicts(), R = V.u * .4;
      list.forEach(({ i, k }, n) => {
        const [x, y] = cell(i), seen = phase !== 'open' && n < judged;
        if (!seen) { if (marks.has(i)) ring(x, y, R, '#fff', 2.5); return; }
        if (k === 'hit') ring(x, y, R, '#6bf0a6', 3.5);
        else if (k === 'miss') ring(x, y, R, '#ffd34d', 3, [5, 4]);
        else { const d = V.u * .22; for (const [w, c] of [[7, 'rgba(0,25,22,.75)'], [4, '#fff']]) { cx.lineWidth = w; cx.strokeStyle = c; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(x - d, y - d); cx.lineTo(x + d, y + d); cx.moveTo(x + d, y - d); cx.lineTo(x - d, y + d); cx.stroke(); cx.lineCap = 'butt'; } }
      });
    }
    if (phase === 'mark' && cursor >= 0) { const [x, y] = cell(cursor), h = V.u / 2 - 2; cx.lineWidth = 3; cx.strokeStyle = '#06221f'; cx.strokeRect(x - h, y - h, h * 2, h * 2); cx.lineWidth = 1.5; cx.strokeStyle = '#fff'; cx.strokeRect(x - h, y - h, h * 2, h * 2); }
  }
  function creases(ctx, v) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.6; ctx.beginPath(); for (const s of P.creases) trace(ctx, v, s); ctx.stroke(); }
  function verdicts() { const a = []; for (let i = 0; i < P.N * P.N; i++) { const h = P.holes.includes(i), m = marks.has(i); if (h || m) a.push({ i, k: h && m ? 'hit' : h ? 'miss' : 'extra' }); } return a; }

  // ---------- loop ----------
  function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0; const dt = Math.min(.05, last ? (now - last) / 1000 : .016); last = now; let more = false;
    if (clip && peek < 0) {
      const s = clip[ci], key = ci;
      if (lastHeard !== key && (s.t === 'fold' || s.t === 'open')) { lastHeard = key; sfx.fold(); }
      const was = ct / s.d; ct += dt;
      if (s.t === 'punch' && was < .45 && ct / s.d >= .45) sfx.punch();
      if (ct >= s.d) {
        if (phase === 'watch' && s.t === 'fold' && s.k < P.folds.length - 1) showStep(s.k);
        ct = 0; ci++;
        if (ci >= clip.length) { clip = null; phase === 'watch' ? toMark() : toJudge(); }
      }
      more = true;
    }
    for (const [i, s] of pops) { const n = s + dt * 9; if (n >= 1) pops.delete(i); else pops.set(i, n); more = true; }
    if (phase === 'judge') {
      const list = verdicts(), before = Math.floor(judged); judged += dt / (RM ? .001 : .11);
      for (let n = before; n < Math.min(list.length, Math.floor(judged)); n++) list[n].k === 'hit' ? sfx.hit(n) : sfx.miss();
      if (judged >= list.length + 1) toDone(); more = true;
    }
    draw(); if (more) kick();
  }

  // ---------- strip of steps ----------
  function buildStrip() {
    $('strip').innerHTML = '';
    P.folds.forEach((_, k) => {
      const b = document.createElement('button'), lastOne = k === P.folds.length - 1; b.type = 'button'; b.className = 'step';
      b.innerHTML = `<canvas width="152" height="152"></canvas><span>${lastOne ? `${k + 1} + punch` : k + 1}</span>`; b.setAttribute('aria-label', `Show fold ${k + 1} large`); b.tabIndex = -1;
      const v = { x: 10, y: 10, u: 132 / P.N }; flat(b.firstChild.getContext('2d'), v, P, k + 1, lastOne ? punchHoles(P, 9) : null, true);
      b.onclick = () => { if (phase !== 'mark' && phase !== 'done') return; setPeek(peek === k ? -1 : k); b.blur(); };
      $('strip').append(b);
    });
  }
  function showStep(k) { const b = $('strip').children[k]; if (b) { b.classList.add('in'); b.tabIndex = 0; } }
  function setPeek(k) {
    peek = k; [...$('strip').children].forEach((b, i) => b.classList.toggle('on', i === k));
    if (phase === 'mark') say(); if (k >= 0) $('msg').textContent = `Fold ${k + 1}, up close. Tap the sheet to go back.`; else if (phase === 'done') $('msg').innerHTML = verdictText();
    draw();
  }

  // ---------- flow ----------
  function setBtns(act, again) { $('act').textContent = act; $('again').hidden = !again; if (again) $('again').textContent = again; }
  function say() { $('msg').textContent = marks.size ? `${marks.size} ${marks.size === 1 ? 'hole' : 'holes'} marked` : 'Tap the sheet to mark holes.'; }
  function start(p) {
    P = p; marks = new Set(); pops.clear(); result = null; judged = 0; cursor = -1; review = false; $('pop').hidden = true;
    buildStrip(); layout(); watch(); paintPips();
  }
  function watch() {
    phase = 'watch'; peek = -1; clip = foldClip(P); ci = 0; ct = 0; lastHeard = -1;
    [...$('strip').children].forEach(b => { b.classList.remove('in', 'on'); b.tabIndex = -1; });
    const n = P.folds.length; $('ask').textContent = `Watch: ${n} ${n === 1 ? 'fold' : 'folds'}, ${P.punches.length} ${P.punches.length === 1 ? 'punch' : 'punches'}`; $('msg').textContent = ''; setBtns('Skip', null);
    if (RM) { clip = null; toMark(); } else kick();
  }
  function toMark() { phase = 'mark'; clip = null; P.folds.forEach((_, k) => showStep(k)); $('ask').textContent = 'Where are the holes when it opens?'; setBtns('Unfold', RM ? null : 'Watch again'); say(); draw(); }
  function toggle(i) {
    if (phase !== 'mark') return;
    if (peek >= 0) { setPeek(-1); return; }
    if (marks.has(i)) { marks.delete(i); pops.delete(i); sfx.unmark(); } else { marks.add(i); pops.set(i, RM ? .99 : .2); sfx.mark(); }
    say(); kick();
  }
  function unfold() {
    if (!marks.size) { $('msg').textContent = 'Mark at least one hole first.'; return; }
    result = scoreOf(P, marks); peek = -1; [...$('strip').children].forEach(b => b.classList.remove('on'));
    if (mode === 'daily') { const st = loadDaily(); if (st.day === P.day && st.rounds.length === round) { // P.day: a sheet left open past midnight doesn't count for the new day
      st.rounds.push({ pts: result.pts, m: [...marks] }); store.set('daily', st); if (st.rounds.length >= 5) finishDaily(st); } }
    else { run.n++; if (result.pts === 100) { run.score++; if (run.score > store.get('endlessBest', 0)) store.set('endlessBest', run.score); } else run.lives--; }
    playOpen();
  }
  function playOpen() { phase = 'open'; peek = -1; judged = 0; lastHeard = -1; clip = openClip(P); ci = 0; ct = 0; $('pop').hidden = true; $('ask').textContent = 'Opening it out'; $('msg').textContent = ''; setBtns('Skip', null); if (RM) { clip = null; toJudge(); } else kick(); }
  function toJudge() { phase = 'judge'; clip = null; judged = 0; kick(); }
  function verdictText() {
    const r = result; if (r.pts === 100) return `All ${r.hit} holes, nothing extra.`;
    const a = [`<i class="k hit"></i>${r.hit} found`]; if (r.miss) a.push(`<i class="k miss"></i>${r.miss} missed`); if (r.extra) a.push(`<i class="k extra"></i>${r.extra} not there`); return a.join(' &nbsp; ');
  }
  function toDone() {
    phase = 'done'; judged = 999; $('ask').textContent = result.pts === 100 ? 'Perfect sheet' : result.pts >= 65 ? 'Nearly all of them' : result.pts >= 35 ? 'About halfway there' : 'That one got away';
    $('msg').innerHTML = verdictText();
    if (!review) {
      const pop = $('pop'), life = mode === 'endless' && result.pts < 100; pop.innerHTML = `<b style="color:${{ g: '#6bf0a6', y: '#f8cf45', o: '#ff9d57', r: '#ff8a83' }[grade(result.pts)]}">${result.pts === 100 ? 'PERFECT' : mode === 'daily' ? '+' + result.pts : result.pts + '%'}</b>${life ? `<span>${run.lives} spare ${run.lives === 1 ? 'sheet' : 'sheets'} left</span>` : ''}`; pop.hidden = false; pop.style.animation = 'none'; void pop.offsetWidth; pop.style.animation = '';
      if (result.pts === 100) sfx.win();
    }
    setBtns(review ? 'Back to results' : over() ? 'See results' : 'Next sheet', RM ? null : 'Unfold again'); paintPips(); draw();
  }
  const over = () => mode === 'daily' ? loadDaily().rounds.length >= 5 : run.lives <= 0;
  function act() {
    audio();
    if (phase === 'watch') toMark();
    else if (phase === 'mark') unfold();
    else if (phase === 'open') toJudge();
    else if (phase === 'judge') toDone();
    else if (phase === 'done') { if (review || over()) results(); else mode === 'daily' ? nextDaily() : nextEndless(); }
  }
  $('act').onclick = act;
  $('again').onclick = () => { audio(); if (phase === 'mark') watch(); else if (phase === 'done') playOpen(); };

  // ---------- modes ----------
  const puz = (day, i) => Object.assign(makePuzzle(i + 1, `crease-${day}-${i}`), { day });
  function loadDaily() { const day = Ballpark.today(); let st = store.get('daily', null); if (!st || st.day !== day) { st = { day, rounds: [] }; store.set('daily', st); } return st; }
  function nextDaily() { const st = loadDaily(); if (st.rounds.length >= 5) return results(); round = st.rounds.length; start(puz(st.day, round)); }
  function finishDaily(st) {
    const total = st.rounds.reduce((s, r) => s + r.pts, 0); Ballpark.report('crease', { score: total, max: 500, label: `${total}/500` });
    const s = store.get('stats', { played: 0, best: 0, streak: 0, last: null }); if (s.last === st.day) return;
    const y = new Date(); y.setDate(y.getDate() - 1); s.streak = s.last === Ballpark.today(y) ? s.streak + 1 : 1; s.played++; s.best = Math.max(s.best, total); s.last = st.day; store.set('stats', s);
  }
  const tierFor = n => n < 2 ? 1 : n < 4 ? 2 : n < 7 ? 3 : n < 11 ? 4 : n % 3 ? 5 : 4;
  function nextEndless() { start(makePuzzle(tierFor(run.score), 'e' + Math.random())); }
  function beginDaily() { mode = 'daily'; $('mode').textContent = 'DAILY #' + Ballpark.dayNumber(EPOCH); $('intro').hidden = $('results').hidden = true; stopDemo(); nextDaily(); }
  function beginEndless() { mode = 'endless'; run = { score: 0, lives: 3, n: 0, old: store.get('endlessBest', 0) }; $('mode').textContent = 'ENDLESS'; $('intro').hidden = $('results').hidden = true; stopDemo(); nextEndless(); }
  $('playDaily').onclick = () => { audio(); beginDaily(); };
  $('playEndless').onclick = $('toEndless').onclick = () => { audio(); beginEndless(); };
  function paintPips() {
    if (mode === 'endless') { $('pips').innerHTML = `<span>${run.score} perfect</span>` + [0, 1, 2].map(i => `<span class="pip life ${i < run.lives ? '' : 'lost'}"></span>`).join(''); $('pips').setAttribute('aria-label', `${run.score} perfect, ${run.lives} spare sheets left`); return; }
    const st = loadDaily(), shown = phase === 'done' ? st.rounds.length : Math.min(st.rounds.length, round);
    $('pips').innerHTML = [0, 1, 2, 3, 4].map(i => `<span class="pip ${i < shown || (review && st.rounds[i]) ? grade(st.rounds[i].pts) : ''} ${i === round ? 'now' : ''}"></span>`).join(''); $('pips').setAttribute('aria-label', `Sheet ${round + 1} of 5`);
  }
  const NAMES = ['One fold', 'Two folds', 'On the diagonal', 'Three folds', 'Four folds, big sheet'];
  function results() {
    phase = 'idle'; clip = null; $('pop').hidden = true; const daily = mode === 'daily', d = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
    $('rRows').innerHTML = ''; $('rTip').hidden = !daily; $('share').textContent = 'Copy result';
    if (daily) {
      const st = loadDaily(); if (st.rounds.length < 5) return nextDaily();
      const total = st.rounds.reduce((s, r) => s + r.pts, 0);
      $('rDate').textContent = 'CREASE · ' + d; $('rTotal').textContent = total; $('rOut').textContent = 'out of 500';
      $('rVerdict').textContent = total === 500 ? 'Flawless. You think in folds.' : total >= 420 ? 'Sharp as a fresh crease.' : total >= 320 ? 'A steady pair of hands.' : total >= 200 ? 'A few wrinkles to iron out.' : 'Crumpled. Tomorrow is a clean sheet.';
      st.rounds.forEach((r, i) => {
        const p = puz(st.day, i), s = scoreOf(p, new Set(r.m)), li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
        b.innerHTML = `<canvas width="92" height="92"></canvas><span>${NAMES[i]}<small>${s.hit} of ${p.holes.length} holes${s.extra ? `, ${s.extra} not there` : ''}</small></span><b>${r.pts}</b>`;
        flat(b.firstChild.getContext('2d'), { x: 4, y: 4, u: 82 / p.N }, p, 0, p.holes.map(i => ({ i, s: 1.1 })), true);
        b.onclick = () => { $('results').hidden = true; round = i; P = p; marks = new Set(r.m); result = s; review = true; buildStrip(); p.folds.forEach((_, k) => showStep(k)); layout(); paintPips(); playOpen(); }; li.append(b); $('rRows').append(li);
      });
      $('toEndless').textContent = 'Play endless'; tick();
    } else {
      $('rDate').textContent = 'CREASE · ENDLESS'; $('rTotal').textContent = run.score; $('rOut').textContent = run.score === 1 ? 'perfect sheet' : 'perfect sheets';
      $('rVerdict').textContent = run.score > run.old ? 'A new best.' : `Your best is ${store.get('endlessBest', 0)}.`; $('toEndless').textContent = 'Go again'; $('nextIn').textContent = '';
    }
    $('results').hidden = false; $('results').scrollTop = 0;
  }
  function tick() { if ($('results').hidden || mode !== 'daily') return; const n = new Date(), s = (new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n) / 1000; $('nextIn').textContent = `New sheets in ${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`; setTimeout(tick, 30000); }
  $('share').onclick = () => {
    let text; if (mode === 'daily') { const st = loadDaily(); text = `CREASE #${Ballpark.dayNumber(EPOCH)}: ${st.rounds.reduce((s, r) => s + r.pts, 0)}/500\n${st.rounds.map(r => r.pts).join(' · ')}`; } else text = `CREASE endless: ${run.score} perfect`;
    const no = () => { $('share').textContent = 'Copy failed'; }; if (!navigator.clipboard) return no();
    navigator.clipboard.writeText(text + '\nmarcrsfeir-commits.github.io/ballpark').then(() => { $('share').textContent = 'Copied'; }, no);
  };

  // ---------- input ----------
  cv.addEventListener('pointerdown', e => {
    audio(); cursor = -1;
    if (peek >= 0) { setPeek(-1); return; }
    if (phase !== 'mark') return;
    const b = cv.getBoundingClientRect(), x = Math.floor((e.clientX - b.left - V.x) / V.u), y = Math.floor((e.clientY - b.top - V.y) / V.u);
    if (x >= 0 && y >= 0 && x < P.N && y < P.N) toggle(y * P.N + x);
  });
  addEventListener('keydown', e => {
    if (!$('intro').hidden || !$('results').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], tag = document.activeElement;
    if (mv && phase === 'mark') {
      e.preventDefault(); if (peek >= 0) setPeek(-1); if (tag && tag.blur) tag.blur(); const N = P.N;
      if (cursor < 0) cursor = Math.floor(N / 2 - .5) * N + Math.floor(N / 2 - .5); else { const x = Math.max(0, Math.min(N - 1, cursor % N + mv[0])), y = Math.max(0, Math.min(N - 1, Math.floor(cursor / N) + mv[1])); cursor = y * N + x; } draw(); return;
    }
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (tag && tag.tagName === 'BUTTON' && tag !== $('act')) { if (e.repeat) e.preventDefault(); return; } // that button handles it
    e.preventDefault(); if (e.repeat) return; // a held key never runs past the answer
    if (e.key === ' ' && phase === 'mark') { audio(); if (cursor >= 0) toggle(cursor); return; }
    act();
  });
  addEventListener('keyup', e => { if (e.key === ' ' && document.activeElement === $('act')) e.preventDefault(); });

  // ---------- intro ----------
  let demoOn = 0;
  function stopDemo() { demoOn = 0; }
  function demo() {
    const c = $('demo'), g = c.getContext('2d'); c.width = c.height = 420;
    const p = build({ N: 6, folds: [{ a: 1, b: 0, c: 3 }, { a: 0, b: 1, c: 3 }], punches: [7], paper: PAPERS[0], holes: [7, 10, 25, 28] }), v = { x: 42, y: 42, u: 56 };
    const seq = [...foldClip(p), ...openClip(p), { t: 'flat', k: 0, d: 1.6, holes: p.holes.map(i => ({ i, s: 1 })) }]; let i = 0, t = 0, was = 0;
    if (RM) { moment(g, v, p, seq[seq.length - 1], 0); return; }
    const me = demoOn = Math.random() + 1;
    requestAnimationFrame(function f(now) { if (demoOn !== me) return; t += Math.min(.05, was ? (now - was) / 1000 : 0); was = now; if (t >= seq[i].d) { t = 0; i = (i + 1) % seq.length; } g.clearRect(0, 0, 420, 420); moment(g, v, p, seq[i], t / seq[i].d); requestAnimationFrame(f); });
  }
  function paintIntro() {
    const s = store.get('stats', { played: 0, best: 0, streak: 0 }), n = loadDaily().rounds.length, eb = store.get('endlessBest', 0);
    $('stats').innerHTML = (s.played ? `<span><b>${s.played}</b>PLAYED</span><span><b>${s.best}</b>BEST</span><span><b>${s.streak}</b>STREAK</span>` : '') + (eb ? `<span><b>${eb}</b>ENDLESS</span>` : '');
    $('playDaily').textContent = n >= 5 ? "See today's result" : n ? `Continue today (${n}/5)` : "Today's five";
  }

  // hooks for automated checks
  window.__crease = { make: makePuzzle, land, stack, scoreOf, inside, at, tierFor, start, get s() { return { P, phase, mode, round, marks: [...marks], result, run, V, peek, cursor }; } };
  new ResizeObserver(layout).observe($('stage'));
  paintMute(); paintIntro(); demo();
})();
