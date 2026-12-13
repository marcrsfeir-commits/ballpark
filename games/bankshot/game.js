// BANKSHOT: one-putt mini golf. Aim on the green, set the power, bank it off rails and bumpers.
// Daily = five holes seeded by the date (same for everyone), tiers 1-5. Practice = endless with retries.
(() => {
  const $ = id => document.getElementById(id);
  const C = window.BankCourse, W = C.W, H = C.H;
  const store = Ballpark.store('bankshot');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EPOCH = '2026-12-13';
  const RAIL = 0.42;          // drawn rail around the green (world units)
  const HOLES = 5;

  const cv = $('c'), ctx = cv.getContext('2d'), stage = $('stage');
  let mode = 'daily', hole = null, holeIdx = 0, phase = 'idle';
  let aim = { a: -Math.PI / 2, p: 0.4 };
  let shot = null, playT = 0, speed = 1, evI = 0, sinkT = 0, flashes = {}, lastShot = null;
  let practice = store.get('practice', { n: 0, sum: 0, aces: 0 });
  let muted = store.get('muted', false);
  let view = { s: 40, ox: 0, oy: 0, rot: false, dpr: 1, cw: 0, ch: 0 };

  // ---------- view: world <-> screen (the course turns sideways on wide screens) ----------
  function layout() {
    const r = stage.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const tw = W + RAIL * 2 + 0.3, th = H + RAIL * 2 + 0.3;
    const rot = r.width / Math.max(1, r.height) > 1.15;
    const s = rot ? Math.min(r.width / th, r.height / tw) : Math.min(r.width / tw, r.height / th);
    const gw = (rot ? H : W) * s, gh = (rot ? W : H) * s;
    view = { s, rot, dpr, cw: r.width, ch: r.height, ox: (r.width - gw) / 2, oy: (r.height - gh) / 2 };
    draw();
  }
  function worldTf() { // ctx transform that maps world units to CSS pixels
    const { s, ox, oy, rot, dpr } = view;
    if (rot) ctx.setTransform(0, s * dpr, -s * dpr, 0, (ox + H * s) * dpr, oy * dpr); // (x,y) -> (H - y, x)
    else ctx.setTransform(s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr);
  }
  const toScreen = (x, y) => view.rot ? [view.ox + (H - y) * view.s, view.oy + x * view.s] : [view.ox + x * view.s, view.oy + y * view.s];
  const toWorld = (sx, sy) => view.rot ? [(sy - view.oy) / view.s, H - (sx - view.ox) / view.s] : [(sx - view.ox) / view.s, (sy - view.oy) / view.s];

  // ---------- sound ----------
  let ac = null;
  function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; } } if (ac && ac.state === 'suspended') ac.resume(); return ac; }
  function tone(hz, t0, dur, type = 'sine', vol = 0.2, slide = 0) {
    if (muted || !audio()) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(hz, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, hz + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t0, dur, vol = 0.2, hz = 1800) {
    if (muted || !audio()) return;
    const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + t0;
    src.buffer = b; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 1.2; g.gain.value = vol;
    src.connect(f).connect(g).connect(ac.destination); src.start(t);
  }
  const sfx = {
    putt: p => { noise(0, 0.05, 0.25 + p * 0.3, 2400); tone(160, 0, 0.07, 'sine', 0.25); },
    rail: v => { const k = Math.min(1, v / 6); noise(0, 0.04, 0.08 + k * 0.25, 1300); tone(420, 0, 0.05, 'triangle', 0.05 + k * 0.12); },
    peg: v => { const k = Math.min(1, v / 6); tone(240, 0, 0.09, 'sine', 0.1 + k * 0.2); noise(0, 0.03, 0.1 + k * 0.15, 900); },
    bump: () => { tone(330, 0, 0.16, 'square', 0.07, 420); tone(660, 0.02, 0.1, 'sine', 0.08); },
    cup: () => { tone(620, 0, 0.09, 'sine', 0.22); tone(470, 0.07, 0.12, 'sine', 0.2); noise(0.05, 0.18, 0.12, 700); tone(784, 0.28, 0.14, 'triangle', 0.12); tone(1047, 0.4, 0.22, 'triangle', 0.12); },
    stop: pts => { if (pts >= 60) { tone(523, 0, 0.12, 'triangle', 0.12); tone(659, 0.1, 0.16, 'triangle', 0.12); } else tone(300, 0, 0.18, 'triangle', 0.1, -80); },
  };
  const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function paintMute() { $('mute').innerHTML = muted ? ICON_OFF : ICON_ON; $('mute').setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound'); }

  // ---------- drawing ----------
  function speckles(seed, n) { const r = Ballpark.rng(seed), a = []; for (let i = 0; i < n; i++) a.push([r(), r(), r()]); return a; }
  const SAND_DOTS = speckles('sand', 160), ICE_STREAKS = speckles('ice', 26);
  function zonePath(z) { ctx.beginPath(); if (z.shape === 'c') ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); else ctx.rect(z.x, z.y, z.w, z.h); }
  function drawZone(z) {
    ctx.save(); zonePath(z); ctx.clip();
    if (z.t === 'sand') {
      ctx.fillStyle = '#e6cf92'; ctx.fill();
      ctx.fillStyle = 'rgba(150,112,50,.35)';
      const bx = z.shape === 'c' ? z.x - z.r : z.x, by = z.shape === 'c' ? z.y - z.r : z.y, bw = z.shape === 'c' ? z.r * 2 : z.w, bh = z.shape === 'c' ? z.r * 2 : z.h;
      const n = Math.min(SAND_DOTS.length, Math.ceil(bw * bh * 6));
      for (let i = 0; i < n; i++) { const d = SAND_DOTS[i]; ctx.beginPath(); ctx.arc(bx + d[0] * bw, by + d[1] * bh, 0.03 + d[2] * 0.03, 0, Math.PI * 2); ctx.fill(); }
    } else if (z.t === 'ice') {
      const bx = z.shape === 'c' ? z.x - z.r : z.x, by = z.shape === 'c' ? z.y - z.r : z.y, bw = z.shape === 'c' ? z.r * 2 : z.w, bh = z.shape === 'c' ? z.r * 2 : z.h;
      const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh); g.addColorStop(0, '#d8f4ff'); g.addColorStop(1, '#a9def2');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 0.05; ctx.lineCap = 'round';
      for (const d of ICE_STREAKS) { const x = bx + d[0] * bw, y = by + d[1] * bh, L = 0.3 + d[2] * 0.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + L, y - L * 0.6); ctx.stroke(); }
    } else { drawFelt(); }
    ctx.restore();
    zonePath(z); ctx.lineWidth = 0.06;
    ctx.strokeStyle = z.t === 'sand' ? 'rgba(120,88,36,.55)' : z.t === 'ice' ? 'rgba(120,190,220,.8)' : 'rgba(10,40,25,.5)'; ctx.stroke();
  }
  function drawFelt() {
    ctx.fillStyle = '#2f8f5b'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.045)';
    for (let y = 0; y < H; y += 2) ctx.fillRect(0, y, W, 1);
  }
  function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function drawTable() {
    // shadow + wooden frame
    ctx.fillStyle = 'rgba(0,0,0,.35)'; rrect(-RAIL + 0.12, -RAIL + 0.2, W + RAIL * 2, H + RAIL * 2, 0.5); ctx.fill();
    const g = ctx.createLinearGradient(0, -RAIL, 0, H + RAIL); g.addColorStop(0, '#d9a066'); g.addColorStop(1, '#a8703d');
    ctx.fillStyle = g; rrect(-RAIL, -RAIL, W + RAIL * 2, H + RAIL * 2, 0.5); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,190,.35)'; ctx.lineWidth = 0.05; rrect(-RAIL + 0.08, -RAIL + 0.08, W + RAIL * 2 - 0.16, H + RAIL * 2 - 0.16, 0.42); ctx.stroke();
    drawFelt();
    for (const z of hole.zones) drawZone(z);
    // inner shadow along the rails
    ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 0.14; ctx.strokeRect(0.07, 0.07, W - 0.14, H - 0.14);
  }
  function drawWalls() {
    ctx.lineCap = 'round';
    for (const w of hole.walls) { ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = C.WALL * 2 + 0.08; ctx.beginPath(); ctx.moveTo(w[0] + 0.06, w[1] + 0.1); ctx.lineTo(w[2] + 0.06, w[3] + 0.1); ctx.stroke(); }
    for (const w of hole.walls) { ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = C.WALL * 2 + 0.05; ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke(); }
    for (const w of hole.walls) { ctx.strokeStyle = '#d9a066'; ctx.lineWidth = C.WALL * 2 - 0.06; ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke(); }
    const now = performance.now();
    hole.posts.forEach((p, i) => {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(p.x + 0.06, p.y + 0.1, p.r, 0, Math.PI * 2); ctx.fill();
      if (p.bump) {
        const f = flashes[i] ? Math.max(0, 1 - (now - flashes[i]) / 260) : 0;
        if (f > 0) { ctx.fillStyle = `rgba(255,120,130,${0.45 * f})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.25 + 0.3 * (1 - f)), 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#e23c4f'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = f > 0 ? '#fff6d0' : '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.62, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e23c4f'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.3, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c98a4b'; ctx.beginPath(); ctx.arc(p.x - 0.04, p.y - 0.04, p.r * 0.78, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(90,55,20,.5)'; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.arc(p.x - 0.04, p.y - 0.04, p.r * 0.45, 0, Math.PI * 2); ctx.stroke();
      }
    });
  }
  function drawCup() {
    const c = hole.cup;
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.arc(c.x, c.y, C.CUP + 0.08, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(c.x - 0.1, c.y - 0.1, 0.05, c.x, c.y, C.CUP);
    g.addColorStop(0, '#000'); g.addColorStop(1, '#1d2a24');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, C.CUP, 0, Math.PI * 2); ctx.fill();
  }
  function drawBall(x, y, scale = 1) {
    const r = C.BALL * scale;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(x + 0.06, y + 0.09, r, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#eef0ee'); g.addColorStop(1, '#b9c0bb');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  function drawTrail(path, upto) {
    if (!path || upto < 2) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < upto; i += 2) ctx.lineTo(path[i][0], path[i][1]);
    ctx.lineTo(path[upto - 1][0], path[upto - 1][1]);
    ctx.setLineDash([0.02, 0.22]);
    ctx.strokeStyle = 'rgba(0,30,20,.35)'; ctx.lineWidth = 0.15; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 0.08; ctx.stroke(); ctx.setLineDash([]);
  }
  function drawAim() {
    const s = hole.start, fc = C.firstContact(hole, aim.a, 30);
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 0.05; ctx.setLineDash([0.18, 0.16]); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(fc.x, fc.y); ctx.stroke(); ctx.setLineDash([]);
    if (!fc.cup) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.arc(fc.x, fc.y, C.BALL, 0, Math.PI * 2); ctx.stroke(); }
    // power arrow
    const L = 0.55 + aim.p * 2.1, dx = Math.cos(aim.a), dy = Math.sin(aim.a), ex = s.x + dx * L, ey = s.y + dy * L;
    const col = aim.p < 0.45 ? '#4ade80' : aim.p < 0.7 ? '#facc15' : aim.p < 0.88 ? '#f97316' : '#ef4444';
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s.x + dx * 0.35, s.y + dy * 0.35); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 0.13;
    ctx.beginPath(); ctx.moveTo(s.x + dx * 0.35, s.y + dy * 0.35); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(ex + dx * 0.28, ey + dy * 0.28); ctx.lineTo(ex - dy * 0.2, ey + dx * 0.2); ctx.lineTo(ex + dy * 0.2, ey - dx * 0.2); ctx.closePath(); ctx.fill();
  }
  function drawFlag(ballX, ballY) { // screen space so the flag always stands up
    const c = hole.cup, [sx, sy] = toScreen(c.x, c.y), s = view.s;
    const near = Math.hypot(ballX - c.x, ballY - c.y);
    const alpha = phase === 'sink' || phase === 'done' && shot && shot.sunk ? 0.25 : near < 1.6 ? 0.35 : 1;
    const hgt = Math.max(28, s * 1.5), dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - hgt); ctx.stroke();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(sx, sy - hgt); ctx.lineTo(sx + hgt * 0.5, sy - hgt * 0.84); ctx.lineTo(sx, sy - hgt * 0.66); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function ballPos() {
    if (!shot || phase === 'aim' || phase === 'idle') return [hole.start.x, hole.start.y];
    const P = shot.path, i = Math.max(0, Math.min(P.length - 1, Math.floor(playT / (2 / 240))));
    return P[i];
  }
  function draw() {
    if (!hole) return;
    const dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, view.cw, view.ch);
    worldTf();
    drawTable(); drawCup(); drawWalls();
    let [bx, by] = ballPos();
    if (shot && phase !== 'aim') drawTrail(shot.path, Math.min(shot.path.length, Math.floor(playT / (2 / 240)) + 1));
    if (phase === 'aim') drawAim();
    // start tee mark
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.arc(hole.start.x, hole.start.y, C.BALL + 0.1, 0, Math.PI * 2); ctx.stroke();
    if (phase === 'sink' || (phase === 'done' && shot && shot.sunk)) {
      const k = phase === 'sink' ? Math.max(0, 1 - sinkT / 0.35) : 0;
      if (k > 0) drawBall(hole.cup.x, hole.cup.y, 0.55 + 0.45 * k);
    } else drawBall(bx, by);
    drawFlag(bx, by);
  }

  // ---------- loop ----------
  let raf = 0, last = 0;
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    let busy = Object.keys(flashes).some(k => now - flashes[k] < 300);
    if (phase === 'roll') {
      playT += dt * speed; busy = true;
      while (evI < shot.events.length && shot.events[evI].t <= playT) {
        const e = shot.events[evI++];
        if (e.kind === 'cup') continue;
        if (e.kind === 'bump') { flashes[e.idx] = now; sfx.bump(); } else if (e.kind === 'peg') sfx.peg(e.v); else sfx.rail(e.v);
      }
      if (playT >= shot.t) {
        playT = shot.t;
        if (shot.sunk) { phase = 'sink'; sinkT = 0; sfx.cup(); } else finishShot();
      }
    } else if (phase === 'sink') {
      sinkT += dt; busy = true;
      if (sinkT >= (RM ? 0.05 : 0.4)) finishShot();
    }
    draw();
    if (busy) kick();
  }

  // ---------- holes ----------
  function dailyHole(day, i) { return C.makeHole(i + 1, Ballpark.rng(`bankshot-${day}-${i}`)); }
  function loadDaily() {
    const day = Ballpark.today(); let st = store.get('daily', null);
    if (!st || st.day !== day) { st = { day, shots: [] }; store.set('daily', st); }
    return st;
  }
  const grade = p => p >= 100 ? 'ace' : p >= 60 ? 'g' : p >= 35 ? 'y' : p >= 12 ? 'o' : 'r';
  function paintPips() {
    const el = $('pips');
    if (mode !== 'daily') { el.innerHTML = `<span class="hint">${practice.n ? `avg ${Math.round(practice.sum / practice.n)} · ${practice.aces} in` : 'endless'}</span>`; return; }
    const st = loadDaily();
    el.innerHTML = Array.from({ length: HOLES }, (_, i) => `<i class="pip ${st.shots[i] ? grade(st.shots[i].pts) : i === holeIdx ? 'now' : ''}"></i>`).join('');
  }
  function startHole(h) {
    hole = h; shot = null; phase = 'aim'; playT = 0; flashes = {};
    const c = hole.cup, s = hole.start;
    aim = { a: Math.atan2(c.y - s.y, c.x - s.x), p: 0.4 };
    const dots = Array.from({ length: 5 }, (_, i) => `<i class="${i < hole.tier ? 'on' : ''}"></i>`).join('');
    $('ask').innerHTML = `${mode === 'daily' ? `Hole ${holeIdx + 1} · ` : ''}<em>${hole.name}</em><span class="dots" aria-label="Difficulty ${hole.tier} of 5">${dots}</span>`;
    $('hint').textContent = 'Drag on the green to aim, set the power, then putt';
    $('msg').textContent = ''; $('pop').hidden = true;
    $('controls').hidden = false; $('after').hidden = true; $('shoot').disabled = false;
    paintPower(); paintPips(); draw();
  }
  function nextDaily() { const st = loadDaily(); holeIdx = st.shots.length; startHole(dailyHole(st.day, holeIdx)); }
  function nextPractice() { holeIdx = 0; const tier = 1 + Math.floor(Math.random() * 5); startHole(C.makeHole(tier, Ballpark.rng('p' + Math.random()))); }

  function shoot() {
    if (phase !== 'aim') return;
    audio();
    shot = C.simulate(hole, aim.a, aim.p);
    lastShot = { a: aim.a, p: aim.p };
    phase = 'roll'; playT = 0; evI = 0; speed = 1;
    $('controls').hidden = true; $('hint').textContent = 'Tap to speed it up';
    sfx.putt(aim.p); kick();
  }
  function verdict(res, pts) {
    if (res.sunk) return 'In the cup!';
    return pts >= 75 ? 'Lip out' : pts >= 55 ? 'So close' : pts >= 35 ? 'Not bad' : pts >= 12 ? 'Long way off' : 'Lost it';
  }
  function finishShot() {
    phase = 'done';
    const pts = C.points(shot), d = Math.round(shot.dist * 10) / 10;
    const pop = $('pop');
    pop.className = 'pop' + (shot.sunk ? ' ace' : '');
    pop.innerHTML = shot.sunk ? `<b>IN!</b><span>+100</span>` : `<b>${pts}</b><span>${d.toFixed(1)} m from the cup</span>`;
    pop.hidden = false; pop.style.animation = 'none'; void pop.offsetWidth; pop.style.animation = '';
    if (!shot.sunk) sfx.stop(pts);
    $('msg').textContent = shot.sunk ? 'In the cup! · 100 points' : `${verdict(shot, pts)} · ${d.toFixed(1)} m · ${pts} point${pts === 1 ? '' : 's'}`;
    $('hint').textContent = mode === 'daily' ? `Hole ${holeIdx + 1} of 5` : 'Practice';
    if (mode === 'daily') {
      const st = loadDaily();
      if (st.shots.length === holeIdx) { st.shots.push({ a: +aim.a.toFixed(5), p: +aim.p.toFixed(4), pts, d, in: shot.sunk ? 1 : 0 }); store.set('daily', st); }
      $('next').textContent = st.shots.length >= HOLES ? 'See results' : 'Next hole';
      $('again').hidden = true;
      if (st.shots.length >= HOLES) finishDaily(st);
    } else {
      practice.n++; practice.sum += pts; if (shot.sunk) practice.aces++; store.set('practice', practice);
      $('next').textContent = 'New hole'; $('again').hidden = false;
    }
    $('after').hidden = false; paintPips();
    setTimeout(() => { if (phase === 'done') $('next').focus({ preventScroll: true }); }, 50);
  }
  function finishDaily(st) {
    const total = st.shots.reduce((s, x) => s + x.pts, 0);
    Ballpark.report('bankshot', { score: total, max: 500, label: `${total}/500` });
    const stats = store.get('stats', { days: 0, best: 0, aces: 0, last: '' });
    if (stats.last !== st.day) { stats.days++; stats.best = Math.max(stats.best, total); stats.aces += st.shots.filter(x => x.in).length; stats.last = st.day; store.set('stats', stats); }
  }
  function onNext() {
    $('pop').hidden = true;
    if (mode === 'daily') { const st = loadDaily(); st.shots.length >= HOLES ? showResults() : nextDaily(); }
    else nextPractice();
  }
  function onAgain() { if (mode !== 'practice' || !hole) return; const a = { ...aim }; startHole(hole); aim = a; paintPower(); draw(); }

  // ---------- aim + power input ----------
  const wrapA = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  function setAim(a, p) {
    if (a != null) aim.a = wrapA(a);
    if (p != null) aim.p = Math.max(0.02, Math.min(1, p));
    paintPower(); draw();
  }
  function paintPower() {
    const pct = Math.round(aim.p * 100);
    $('fill').style.width = pct + '%'; $('knob').style.left = pct + '%'; $('pval').textContent = pct;
    $('track').style.setProperty('--full', $('track').clientWidth + 'px');
    $('power').setAttribute('aria-valuenow', pct);
  }
  let dragAim = false;
  function aimAt(e) {
    const r = cv.getBoundingClientRect(), [wx, wy] = toWorld(e.clientX - r.left, e.clientY - r.top);
    const dx = wx - hole.start.x, dy = wy - hole.start.y;
    if (Math.hypot(dx, dy) < 0.25) return;
    setAim(Math.atan2(dy, dx), null);
  }
  cv.addEventListener('pointerdown', e => {
    if (!hole) return;
    if (phase === 'roll') { speed = 4; return; }
    if (phase !== 'aim') return;
    dragAim = true; cv.setPointerCapture(e.pointerId); aimAt(e);
  });
  cv.addEventListener('pointermove', e => { if (dragAim && phase === 'aim') aimAt(e); });
  const endAim = () => { dragAim = false; };
  cv.addEventListener('pointerup', endAim); cv.addEventListener('pointercancel', endAim);

  let dragPow = false;
  function powAt(e) { const r = $('track').getBoundingClientRect(); setAim(null, (e.clientX - r.left) / r.width); }
  $('power').addEventListener('pointerdown', e => { if (phase !== 'aim') return; dragPow = true; $('power').setPointerCapture(e.pointerId); powAt(e); });
  $('power').addEventListener('pointermove', e => { if (dragPow) powAt(e); });
  $('power').addEventListener('pointerup', () => { dragPow = false; });
  $('power').addEventListener('pointercancel', () => { dragPow = false; });

  addEventListener('keydown', e => {
    if (!$('intro').hidden || !$('results').hidden || !hole) return;
    const fine = e.shiftKey;
    if (phase === 'aim') {
      const da = (fine ? 0.2 : 1) * Math.PI / 180, dp = fine ? 0.005 : 0.02;
      if (e.key === 'ArrowLeft') { setAim(aim.a - da, null); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { setAim(aim.a + da, null); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { setAim(null, aim.p + dp); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { setAim(null, aim.p - dp); e.preventDefault(); }
      else if ((e.key === 'Enter' || e.key === ' ') && (document.activeElement === document.body || document.activeElement === $('power') || document.activeElement === cv)) { shoot(); e.preventDefault(); }
    } else if (phase === 'roll' && (e.key === ' ' || e.key === 'Enter')) { speed = 4; e.preventDefault(); }
  });

  // ---------- results ----------
  function miniSvg(h, path) {
    const z = h.zones.map(q => q.shape === 'c' ? `<circle cx="${q.x}" cy="${q.y}" r="${q.r}" fill="${q.t === 'sand' ? '#e6cf92' : q.t === 'ice' ? '#bfe7f7' : '#2f8f5b'}"/>` : `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" fill="${q.t === 'sand' ? '#e6cf92' : q.t === 'ice' ? '#bfe7f7' : '#2f8f5b'}"/>`).join('');
    const w = h.walls.map(q => `<line x1="${q[0]}" y1="${q[1]}" x2="${q[2]}" y2="${q[3]}" stroke="#d9a066" stroke-width="0.4" stroke-linecap="round"/>`).join('');
    const p = h.posts.map(q => `<circle cx="${q.x}" cy="${q.y}" r="${q.r}" fill="${q.bump ? '#e23c4f' : '#c98a4b'}"/>`).join('');
    const step = Math.max(1, Math.floor(path.length / 120));
    const pts = path.filter((_, i) => i % step === 0 || i === path.length - 1).map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(' ');
    const e = path[path.length - 1];
    return `<svg viewBox="-0.5 -0.5 ${W + 1} ${H + 1}" aria-hidden="true"><rect x="-0.5" y="-0.5" width="${W + 1}" height="${H + 1}" rx="0.5" fill="#b98049"/><rect width="${W}" height="${H}" fill="#2f8f5b"/>${z}${w}${p}<circle cx="${h.cup.x}" cy="${h.cup.y}" r="0.55" fill="#08130f"/><polyline points="${pts}" fill="none" stroke="#fff" stroke-width="0.25" stroke-linejoin="round" opacity=".85"/><circle cx="${e[0]}" cy="${e[1]}" r="0.42" fill="#fff"/></svg>`;
  }
  function overall(total) {
    return total >= 450 ? 'Tour pro' : total >= 360 ? 'Club champion' : total >= 260 ? 'Solid round' : total >= 160 ? 'Weekend putter' : 'Windmill victim';
  }
  function showResults() {
    const st = loadDaily(), total = st.shots.reduce((s, x) => s + x.pts, 0), aces = st.shots.filter(x => x.in).length;
    $('rDate').textContent = `BANKSHOT · #${Ballpark.dayNumber(EPOCH)} · ${st.day}`;
    $('rTotal').textContent = total;
    $('rVerdict').textContent = `${overall(total)} · ${aces} of 5 in the cup`;
    $('rRows').innerHTML = st.shots.map((x, i) => {
      const h = dailyHole(st.day, i), res = C.simulate(h, x.a, x.p);
      return `<li>${miniSvg(h, res.path)}<span class="nm">${h.name}<small>Hole ${i + 1}</small></span><span class="off${x.in ? ' ace' : ''}">${x.in ? 'IN' : x.d.toFixed(1) + ' m'}</span><span class="pts">${x.pts}</span></li>`;
    }).join('');
    $('results').hidden = false; tickNext();
    $('share').textContent = 'Copy result';
    setTimeout(() => $('share').focus({ preventScroll: true }), 30);
  }
  function shareText() {
    const st = loadDaily(), total = st.shots.reduce((s, x) => s + x.pts, 0);
    const line = st.shots.map(x => x.in ? 'IN' : x.d.toFixed(1) + 'm').join(' | ');
    return `BANKSHOT #${Ballpark.dayNumber(EPOCH)}: ${total}/500\n${line}\nOne putt per hole. BALLPARK`;
  }
  $('share').addEventListener('click', () => {
    const text = shareText(), done = () => { $('share').textContent = 'Copied!'; };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => { $('share').textContent = 'Copy failed'; });
    else $('share').textContent = 'Copy failed';
  });
  let nextTimer = 0;
  function tickNext() {
    clearTimeout(nextTimer);
    const now = new Date(), t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), ms = t - now;
    const hh = Math.floor(ms / 3600000), mm = Math.floor(ms / 60000) % 60;
    $('nextIn').textContent = `New holes in ${hh} h ${String(mm).padStart(2, '0')} min`;
    if (!$('results').hidden) nextTimer = setTimeout(tickNext, 30000);
  }

  // ---------- intro ----------
  function logoSvg() {
    return `<svg viewBox="0 0 150 104" aria-hidden="true"><rect x="4" y="6" width="142" height="92" rx="9" fill="#c98a4b"/><rect x="12" y="14" width="126" height="76" rx="3" fill="#2f8f5b"/>
      <rect x="12" y="22" width="126" height="8" fill="rgba(255,255,255,.05)"/><rect x="12" y="46" width="126" height="8" fill="rgba(255,255,255,.05)"/><rect x="12" y="70" width="126" height="8" fill="rgba(255,255,255,.05)"/>
      <line x1="66" y1="14" x2="66" y2="62" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round"/><line x1="66" y1="14" x2="66" y2="62" stroke="#d9a066" stroke-width="4" stroke-linecap="round"/>
      <circle cx="104" cy="66" r="7" fill="#e23c4f"/><circle cx="104" cy="66" r="4" fill="#fff"/>
      <polyline points="34,80 48,24 98,42 112,30" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" opacity=".8"/>
      <circle cx="112" cy="30" r="6" fill="#08130f"/><line x1="112" y1="30" x2="112" y2="4" stroke="#eee" stroke-width="2"/><path d="M112 4 L128 9 L112 14 Z" fill="#ffd23f"/>
      <circle cx="34" cy="80" r="5" fill="#fff"/></svg>`;
  }
  function paintIntro() {
    $('logo').innerHTML = logoSvg();
    const stats = store.get('stats', { days: 0, best: 0, aces: 0 }), st = loadDaily();
    $('stats').innerHTML = stats.days ? `<span><b>${stats.days}</b>DAYS</span><span><b>${stats.best}</b>BEST</span><span><b>${stats.aces}</b>HOLED</span>` : '';
    $('playDaily').textContent = st.shots.length >= HOLES ? "See today's result" : st.shots.length ? `Continue (hole ${st.shots.length + 1} of 5)` : "Today's five holes";
  }
  function beginDaily() {
    mode = 'daily'; $('mode').textContent = 'DAILY · #' + Ballpark.dayNumber(EPOCH); $('intro').hidden = true;
    const st = loadDaily();
    if (st.shots.length >= HOLES) { holeIdx = HOLES - 1; startHole(dailyHole(st.day, holeIdx)); phase = 'idle'; $('controls').hidden = true; showResults(); }
    else nextDaily();
  }
  function beginPractice() { mode = 'practice'; $('mode').textContent = 'PRACTICE'; $('intro').hidden = true; $('results').hidden = true; nextPractice(); }

  $('playDaily').addEventListener('click', () => { audio(); beginDaily(); });
  $('playPractice').addEventListener('click', () => { audio(); beginPractice(); });
  $('toPractice').addEventListener('click', beginPractice);
  $('shoot').addEventListener('click', shoot);
  $('next').addEventListener('click', onNext);
  $('again').addEventListener('click', onAgain);
  $('mute').addEventListener('click', () => { muted = !muted; store.set('muted', muted); paintMute(); });
  addEventListener('resize', () => { layout(); paintPower(); });

  paintMute(); paintIntro();
  hole = dailyHole(Ballpark.today(), 0); phase = 'idle';
  requestAnimationFrame(layout);

  // test hooks
  window.__bank = {
    get state() { return { mode, phase, holeIdx, aim: { ...aim }, hole, shot: shot && { sunk: shot.sunk, dist: shot.dist, t: shot.t } }; },
    setAim, shoot, startHole, C, view: () => view, toScreen,
    solve(h = hole, step = 0.5) { // brute-force a holing putt for tests
      for (let a = -Math.PI; a < Math.PI; a += step * Math.PI / 180)
        for (let p = 0.04; p <= 1; p += 0.01) { const r = C.simulate(h, a, p, { noPath: true }); if (r.sunk) return { a, p }; }
      return null;
    },
  };
})();
