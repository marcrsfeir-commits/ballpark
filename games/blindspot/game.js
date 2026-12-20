// BLIND SPOT: something moves, slips behind cover, and you tap the moment it reaches the marker.
// Every motion is an exact formula (constant speed, slowing down, falling, bouncing back), so the true moment
// is known to the millisecond. Daily = five rounds seeded by the date (same for everyone). Practice = endless.
(() => {
  const $ = id => document.getElementById(id);
  const store = Ballpark.store('blindspot');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TIERS = [1, 2, 3, 4, 5];
  const EPOCH = '2026-12-20';
  const MISS = 1000;           // no tap this long after the true moment = missed

  // ---------- rounds ----------
  // World units: x 0..10 left to right, y up from the ground (y = 0).
  const NAMES = { 1: 'Mine cart', 2: 'Slow cart', 3: 'Sliding stone', 4: 'Falling sandbag', 5: 'Bounce-back ball' };
  function makeRound(tier, seed) {
    const r = Ballpark.rng(seed), U = (a, b) => a + r() * (b - a);
    for (let k = 0; k < 6000; k++) {
      if (tier === 1 || tier === 2) {
        const v = tier === 1 ? U(1.7, 2.5) : U(1.1, 1.55), x0 = 0.7, c0 = U(3.3, 4.3);
        const hid = tier === 1 ? U(0.9, 1.5) : U(1.8, 2.7);
        const flag = c0 + 0.55 + v * hid, c1 = flag + U(0.8, 1.3);
        if (c1 > 9.6 || flag - c0 < 1.2) continue;
        const tTrue = (flag - x0) / v;
        return { tier, seed, kind: 'cart', name: NAMES[tier], v, x0, c0, c1, flag, tTrue, tEnd: Math.max(tTrue + 0.9, (11 - x0) / v) };
      }
      if (tier === 3) {
        const v0 = U(3.0, 3.9), x0 = 0.7, xs = U(8.0, 8.9), a = v0 * v0 / (2 * (xs - x0));
        const flag = xs - U(0.8, 1.5), tStop = v0 / a;
        const tTrue = (v0 - Math.sqrt(v0 * v0 - 2 * a * (flag - x0))) / a;
        const hid = U(1.0, 1.8), te = tTrue - hid;
        if (te < 0.85) continue;
        const c0 = x0 + v0 * te - 0.5 * a * te * te - 0.42, c1 = xs + U(0.6, 0.85);
        if (c0 < 2.4 || flag - c0 < 0.9 || c1 > 9.75) continue;
        return { tier, seed, kind: 'stone', name: NAMES[3], v0, a, x0, xs, c0, c1, flag, tStop, tTrue, tEnd: Math.max(tTrue + 0.9, tStop + 0.4) };
      }
      if (tier === 4) {
        const g = U(2.1, 2.9), y0 = 4.75, bx = U(4.2, 5.8), yf = U(0.75, 1.5);
        const tTrue = Math.sqrt(2 * (y0 - yf) / g), hid = U(0.45, 0.75), te = tTrue - hid;
        const yc1 = y0 - 0.5 * g * te * te + 0.21, yc0 = Math.max(0.35, yf - U(0.35, 0.55));
        if (te < 0.9 || yc1 > 3.9 || yc1 - yf < 0.7) continue;
        const tLand = Math.sqrt(2 * (y0 - 0.21) / g);
        return { tier, seed, kind: 'drop', name: NAMES[4], g, y0, bx, yf, yc0, yc1, tLand, tTrue, tEnd: Math.max(tTrue + 0.9, tLand + 1.2) };
      }
      const v = U(1.9, 2.6), x0 = 0.7, c0 = U(3.0, 4.1), xw = c0 + U(2.8, 4.3);
      if (xw > 9.3) continue;
      const L = xw - 0.24, flag = c0 + 0.5 + U(0.1, 0.7) * (L - c0 - 0.9);
      const tTrue = ((L - x0) + (L - flag)) / v, hid = tTrue - (c0 + 0.3 - x0) / v;
      if (hid < 1.4 || hid > 2.8) continue;
      return { tier, seed, kind: 'ball', name: NAMES[5], v, x0, c0, xw, L, flag, tTrue, tEnd: tTrue + 1.1 };
    }
    throw new Error('no round for ' + seed);
  }
  // Where the thing is at time t (s after launch): x, y (centre) and a spin angle.
  function posOf(R, t) {
    t = Math.max(0, t);
    if (R.kind === 'cart') { const x = R.x0 + R.v * t; return { x, y: 0.5, spin: (x - R.x0) / 0.13 }; }
    if (R.kind === 'stone') { const tt = Math.min(t, R.tStop); const x = R.x0 + R.v0 * tt - 0.5 * R.a * tt * tt; return { x, y: 0.17, spin: (x - R.x0) * 0.25 }; }
    if (R.kind === 'ball') {
      const s = R.v * t, turn = R.L - R.x0, x = s <= turn ? R.x0 + s : R.L - (s - turn);
      return { x, y: 0.24, spin: (s <= turn ? s : 2 * turn - s) / 0.24 };
    }
    // drop
    if (t <= R.tLand) return { x: R.bx, y: R.y0 - 0.5 * R.g * t * t, spin: t * 0.6 };
    let tt = t - R.tLand, vb = R.g * R.tLand * 0.38;
    while (vb > 0.2) { const dur = 2 * vb / R.g; if (tt < dur) return { x: R.bx, y: 0.21 + vb * tt - 0.5 * R.g * tt * tt, spin: R.tLand * 0.6 }; tt -= dur; vb *= 0.38; }
    return { x: R.bx, y: 0.21, spin: R.tLand * 0.6 };
  }
  const ptsFor = eAbs => eAbs <= 15 ? 100 : Math.max(0, Math.min(99, Math.round(100 * Math.pow(Math.max(0, 1 - (eAbs - 15) / 585), 1.4))));
  const pipClass = p => p >= 90 ? 'g' : p >= 65 ? 'y' : p >= 35 ? 'o' : 'r';
  const fmtErr = e => e == null ? 'no tap' : Math.abs(e) <= 15 ? 'spot on' : `${Math.abs(e)} ms ${e < 0 ? 'early' : 'late'}`;

  // ---------- state ----------
  const cv = $('c'), ctx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, S = 60, OX = 0, OY = 0;
  let mode = 'daily', R = null, phase = 'idle', roundIdx = 0;
  let t0 = 0, tNow = 0, tap = null, reveal = 0, revealAt = 0, flash = 0, crossed = false, popShown = false, result = null, wind = 0;
  let practice = store.get('practice', { n: 0, sum: 0 });
  let muted = !!store.get('muted', false), ac = null, bg = null, raf = 0, sparks = [];

  function layout() {
    const b = $('stage').getBoundingClientRect();
    DPR = Math.min(2, devicePixelRatio || 1); W = b.width; H = b.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    const top = R && R.kind === 'drop' ? 6.4 : 3.6, bot = 0.75;
    S = Math.max(10, Math.min(W / 9.9, H / (top + bot + 0.15), 120));
    OX = W / 2 - 5 * S; OY = Math.min(H - bot * S, Math.max(top * S + 6, H - Math.max(bot * S, H * 0.2)));
    bg = null; draw();
  }
  const X = x => OX + x * S, Y = y => OY - y * S;

  // ---------- sound ----------
  function audio() {
    if (muted) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(hz, t0s, dur, type = 'sine', vol = 0.2, slide = 0) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0s;
    o.type = type; o.frequency.setValueAtTime(hz, t); if (slide) o.frequency.exponentialRampToValueAtTime(hz * slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  const sfxGo = () => { tone(520, 0, 0.09, 'triangle', 0.12); tone(780, 0.1, 0.12, 'triangle', 0.14); };
  const sfxTap = () => { tone(1500, 0, 0.05, 'square', 0.06); tone(300, 0, 0.12, 'sine', 0.2, 0.5); };
  const sfxThud = () => tone(90, 0, 0.25, 'sine', 0.3, 0.5);
  function sfxScore(pts) {
    const notes = pts >= 95 ? [660, 880, 1320] : pts >= 70 ? [660, 880] : pts >= 40 ? [587] : [311, 233];
    notes.forEach((hz, i) => tone(hz, 0.03 + i * 0.09, 0.35, pts >= 40 ? 'triangle' : 'sine', 0.2));
  }
  const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function paintMute() { $('mute').innerHTML = muted ? ICON_OFF : ICON_ON; $('mute').setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound'); }
  $('mute').onclick = () => { muted = !muted; store.set('muted', muted); paintMute(); if (!muted) tone(880, 0, 0.12, 'triangle', 0.15); };

  // ---------- drawing ----------
  const SKY = { cart: ['#0d1630', '#24365e', '#3d4f78'], stone: ['#26324f', '#5c6f96', '#a9b9d6'], drop: ['#2c6fb0', '#64a6dc', '#bfe0f4'], ball: ['#2a1b33', '#7a3f4a', '#e08a5a'] };
  const GROUND = { cart: '#2a2418', stone: '#cfe3f2', drop: '#4f8a3c', ball: '#5a3b24' };
  function paintBg() { // sky, far hills, stars, ground: drawn once per round/resize
    bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height;
    const g = bg.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const k = R ? R.kind : 'cart', sky = SKY[k], gy = Y(0);
    const gr = g.createLinearGradient(0, 0, 0, gy); gr.addColorStop(0, sky[0]); gr.addColorStop(0.6, sky[1]); gr.addColorStop(1, sky[2]);
    g.fillStyle = gr; g.fillRect(0, 0, W, gy + 1);
    const rnd = Ballpark.rng('bs-scene-' + k);
    if (k === 'cart' || k === 'stone') for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.6})`; const s = rnd() < 0.15 ? 2 : 1; g.fillRect(rnd() * W, rnd() * gy * 0.75, s, s); }
    if (k === 'drop') for (let i = 0; i < 5; i++) { const cx = rnd() * W, cy = 20 + rnd() * gy * 0.45, s = S * (0.4 + rnd() * 0.4); g.fillStyle = 'rgba(255,255,255,.35)'; for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(cx + j * s * 0.7, cy + (j % 2) * s * 0.15, s * 0.5, 0, 7); g.fill(); } }
    if (k === 'ball') { g.fillStyle = 'rgba(255,214,150,.55)'; g.beginPath(); g.arc(W * 0.82, gy - S * 0.9, S * 0.8, 0, 7); g.fill(); }
    // far hills
    g.fillStyle = k === 'stone' ? 'rgba(220,235,250,.35)' : k === 'drop' ? 'rgba(60,110,70,.55)' : 'rgba(0,0,0,.28)';
    g.beginPath(); g.moveTo(0, gy);
    for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, gy - S * (0.5 + 0.35 * Math.sin(x / (S * 1.7) + 1) + 0.2 * Math.sin(x / (S * 0.6))));
    g.lineTo(W, gy); g.closePath(); g.fill();
    g.fillStyle = GROUND[k]; g.fillRect(0, gy, W, H - gy);
    if (k === 'stone') { g.fillStyle = '#e8f3fb'; g.fillRect(0, gy, W, S * 0.06); g.fillStyle = 'rgba(120,170,210,.35)'; for (let i = 0; i < 8; i++) g.fillRect(rnd() * W, gy + S * (0.12 + rnd() * 0.4), S * (0.6 + rnd()), 1.5); }
    if (k === 'drop') { g.fillStyle = '#3c6e2e'; g.fillRect(0, gy, W, S * 0.08); }
    if (k === 'ball') { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; for (let x = (OX % (S * 0.8)); x < W; x += S * 0.8) { g.beginPath(); g.moveTo(x, gy); g.lineTo(x, H); g.stroke(); } g.fillStyle = '#7a5434'; g.fillRect(0, gy, W, S * 0.06); }
    if (k === 'cart') { // rails and sleepers
      g.fillStyle = '#4a3a26'; for (let x = OX % (S * 0.45); x < W; x += S * 0.45) g.fillRect(x, gy - S * 0.02, S * 0.2, S * 0.1);
      g.fillStyle = '#9aa3ad'; g.fillRect(0, gy - S * 0.07, W, Math.max(2, S * 0.05));
    }
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

  function drawThing(p, alpha = 1, ghost = false) {
    ctx.save(); ctx.globalAlpha = alpha;
    const k = R.kind;
    if (ghost) { ctx.setLineDash([4, 3]); ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; }
    if (k === 'cart') {
      const cx = X(p.x), bw = 1.0 * S, top = Y(0.82), bot = Y(0.24);
      ctx.beginPath(); ctx.moveTo(cx - bw / 2, top); ctx.lineTo(cx + bw / 2, top); ctx.lineTo(cx + bw * 0.42, bot); ctx.lineTo(cx - bw * 0.42, bot); ctx.closePath();
      if (ghost) ctx.stroke(); else {
        ctx.fillStyle = '#7b828c'; ctx.fill(); ctx.strokeStyle = '#3b4048'; ctx.lineWidth = Math.max(1.5, S * 0.035); ctx.stroke();
        ctx.fillStyle = '#5b616a'; ctx.fillRect(cx - bw * 0.46, top + S * 0.16, bw * 0.92, S * 0.06);
        ctx.fillStyle = '#20222a'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(cx + (i - 2) * bw * 0.19, top, S * 0.11, Math.PI, 0); ctx.fill(); }
        for (const dx of [-0.27, 0.27]) {
          const wx = cx + dx * S, wy = Y(0.13);
          ctx.fillStyle = '#2b2e34'; ctx.beginPath(); ctx.arc(wx, wy, S * 0.13, 0, 7); ctx.fill();
          ctx.strokeStyle = '#a7adb5'; ctx.lineWidth = Math.max(1, S * 0.025); ctx.beginPath();
          for (let i = 0; i < 2; i++) { const a = p.spin + i * Math.PI / 2; ctx.moveTo(wx + Math.cos(a) * S * 0.11, wy + Math.sin(a) * S * 0.11); ctx.lineTo(wx - Math.cos(a) * S * 0.11, wy - Math.sin(a) * S * 0.11); }
          ctx.stroke();
        }
      }
      if (ghost) { for (const dx of [-0.27, 0.27]) { ctx.beginPath(); ctx.arc(X(p.x) + dx * S, Y(0.13), S * 0.13, 0, 7); ctx.stroke(); } }
    } else if (k === 'stone') {
      const cx = X(p.x), cy = Y(0.17);
      ctx.beginPath(); ctx.ellipse(cx, cy, S * 0.42, S * 0.17, 0, 0, 7);
      if (ghost) ctx.stroke(); else {
        const gr = ctx.createLinearGradient(0, cy - S * 0.17, 0, cy + S * 0.17); gr.addColorStop(0, '#9aa1ab'); gr.addColorStop(0.5, '#6b727c'); gr.addColorStop(1, '#474c55');
        ctx.fillStyle = gr; ctx.fill(); ctx.fillStyle = '#c8323c'; ctx.fillRect(cx - S * 0.42, cy - S * 0.03, S * 0.84, S * 0.06);
        ctx.strokeStyle = '#c8323c'; ctx.lineWidth = Math.max(2, S * 0.07); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - S * 0.12, cy - S * 0.2); ctx.lineTo(cx - S * 0.12, cy - S * 0.32); ctx.lineTo(cx + S * 0.2, cy - S * 0.32); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.ellipse(cx - S * 0.15 + Math.sin(p.spin) * S * 0.05, cy - S * 0.09, S * 0.12, S * 0.03, 0, 0, 7); ctx.fill();
      }
    } else if (k === 'drop') {
      const cx = X(p.x), cy = Y(p.y), w = S * 0.36, h = S * 0.42;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(p.spin * 3) * 0.08);
      ctx.beginPath(); ctx.moveTo(-w * 0.18, -h * 0.5); ctx.quadraticCurveTo(-w * 0.62, -h * 0.25, -w * 0.5, h * 0.3); ctx.quadraticCurveTo(-w * 0.45, h * 0.52, 0, h * 0.52);
      ctx.quadraticCurveTo(w * 0.45, h * 0.52, w * 0.5, h * 0.3); ctx.quadraticCurveTo(w * 0.62, -h * 0.25, w * 0.18, -h * 0.5); ctx.closePath();
      if (ghost) ctx.stroke(); else {
        ctx.fillStyle = '#d8b57a'; ctx.fill(); ctx.strokeStyle = '#7a5a2c'; ctx.lineWidth = Math.max(1.5, S * 0.03); ctx.stroke();
        ctx.fillStyle = '#7a5a2c'; ctx.fillRect(-w * 0.22, -h * 0.52, w * 0.44, h * 0.1);
        ctx.strokeStyle = 'rgba(122,90,44,.6)'; ctx.beginPath(); ctx.moveTo(-w * 0.2, h * 0.1); ctx.lineTo(w * 0.2, h * 0.1); ctx.stroke();
      }
      ctx.restore();
    } else {
      const cx = X(p.x), cy = Y(0.24), r = S * 0.24;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
      if (ghost) ctx.stroke(); else {
        ctx.fillStyle = '#e8eef5'; ctx.fill();
        ctx.save(); ctx.clip(); ctx.translate(cx, cy); ctx.rotate(p.spin); ctx.fillStyle = '#e2384d';
        ctx.fillRect(-r, -r * 0.33, r * 2, r * 0.66); ctx.restore();
        ctx.strokeStyle = '#7a1c28'; ctx.lineWidth = Math.max(1.5, S * 0.03); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.4, r * 0.18, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
  }
  function hiddenAt(p) { // is any part of the thing (or its shadow) under the cover?
    if (R.kind === 'drop') return p.y - 0.21 < R.yc1 + 0.4;
    const hw = R.kind === 'cart' ? 0.55 : R.kind === 'stone' ? 0.45 : 0.3, right = R.kind === 'ball' ? R.xw + 0.3 : R.c1;
    return p.x + hw > R.c0 && p.x - hw < right;
  }
  function shadow(p) {
    if (R.kind === 'drop') { const hgt = Math.max(0, p.y - 0.21), s = 1 / (1 + hgt * 0.4); ctx.fillStyle = `rgba(0,0,0,${0.3 * s})`; ctx.beginPath(); ctx.ellipse(X(p.x), Y(0) + 2, S * 0.24 * s, S * 0.06 * s, 0, 0, 7); ctx.fill(); return; }
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(X(p.x), Y(0) + 1, S * (R.kind === 'cart' ? 0.5 : 0.36), S * 0.05, 0, 0, 7); ctx.fill();
  }

  // the cover, drawn over the thing; alpha drops when revealed
  function drawCover(a) {
    ctx.save(); ctx.globalAlpha = a;
    const k = R.kind;
    if (k === 'cart') {
      const x0 = X(R.c0), x1 = X(R.c1), hh = x => 1.5 + 0.75 * Math.sin(Math.PI * (x - R.c0) / (R.c1 - R.c0)) + 0.08 * Math.sin(x * 3.1);
      const gb = Y(0) + S * 0.12;
      ctx.beginPath(); ctx.moveTo(x0, gb); ctx.lineTo(x0, Y(1.5));
      for (let x = R.c0; x <= R.c1 + 0.001; x += 0.1) ctx.lineTo(X(x), Y(hh(x)));
      ctx.lineTo(x1, Y(1.5)); ctx.lineTo(x1, gb); ctx.closePath();
      const gr = ctx.createLinearGradient(0, Y(2.3), 0, Y(0)); gr.addColorStop(0, '#4d7336'); gr.addColorStop(0.25, '#5d4a30'); gr.addColorStop(1, '#3b2e1f');
      ctx.fillStyle = gr; ctx.fill();
      ctx.fillStyle = '#5f8a3e'; ctx.beginPath(); for (let x = R.c0; x <= R.c1 + 0.001; x += 0.1) ctx.lineTo(X(x), Y(hh(x))); for (let x = R.c1; x >= R.c0 - 0.001; x -= 0.1) ctx.lineTo(X(x), Y(hh(x) - 0.18)); ctx.closePath(); ctx.fill();
      const rnd = Ballpark.rng('rocks' + R.seed); ctx.fillStyle = 'rgba(0,0,0,.18)';
      for (let i = 0; i < 14; i++) { const x = R.c0 + 0.4 + rnd() * (R.c1 - R.c0 - 0.8), y = 0.3 + rnd() * (hh(x) - 0.7); ctx.beginPath(); ctx.ellipse(X(x), Y(y), S * (0.08 + rnd() * 0.12), S * 0.06, 0, 0, 7); ctx.fill(); }
      for (const [px, dir] of [[R.c0, 1], [R.c1, -1]]) { // stone portals
        ctx.fillStyle = '#8b8378'; ctx.fillRect(X(px) - (dir > 0 ? S * 0.12 : S * 0.16), Y(1.55), S * 0.28, Y(0) - Y(1.55));
        ctx.fillStyle = '#6b645a'; for (let i = 0; i < 4; i++) ctx.fillRect(X(px) - (dir > 0 ? S * 0.12 : S * 0.16), Y(0.38 * i + 0.36), S * 0.28, 2);
        ctx.fillStyle = '#9d958a'; ctx.fillRect(X(px) - S * 0.2, Y(1.7), S * 0.4, S * 0.18);
      }
    } else if (k === 'stone') {
      const x0 = X(R.c0), x1 = X(R.c1), top = Y(1.25);
      rr(x0, top, x1 - x0, Y(0) - top + S * 0.12, [S * 0.25, S * 0.25, 0, 0]); ctx.fillStyle = '#eef6fc'; ctx.fill();
      ctx.strokeStyle = 'rgba(120,160,200,.45)'; ctx.lineWidth = 1.5;
      for (let row = 0; row < 3; row++) {
        const y = Y(0.4 * row + 0.4); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
        for (let x = R.c0 + (row % 2 ? 0.35 : 0.7); x < R.c1 - 0.1; x += 0.7) { ctx.beginPath(); ctx.moveTo(X(x), y); ctx.lineTo(X(x), Y(0.4 * row)); ctx.stroke(); }
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x0, top + S * 0.25);
      for (let x = R.c0; x <= R.c1 + 0.001; x += 0.25) ctx.lineTo(X(x), Y(1.32 + 0.06 * Math.sin(x * 5)));
      ctx.lineTo(x1, top + S * 0.25); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(150,190,225,.35)'; ctx.fillRect(x0, Y(0.12), x1 - x0, S * 0.12);
    } else if (k === 'drop') {
      const xa = R.bx - 2.3, xb = R.bx + 2.3, ya = R.yc0, yb = R.yc1;
      ctx.fillStyle = '#f4f8fb';
      ctx.fillRect(X(xa), Y(yb), (xb - xa) * S, (yb - ya) * S);
      const rnd = Ballpark.rng('cloud' + R.seed);
      for (let x = xa; x <= xb + 0.01; x += 0.45) {
        ctx.beginPath(); ctx.arc(X(x), Y(yb), S * (0.32 + rnd() * 0.2), 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(X(x), Y(ya), S * (0.22 + rnd() * 0.12), 0, 7); ctx.fill();
      }
      for (const x of [xa, xb]) { ctx.beginPath(); ctx.arc(X(x), Y((ya + yb) / 2), S * Math.min(0.6, (yb - ya) * 0.55), 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(170,195,215,.45)'; ctx.fillRect(X(xa), Y(ya + 0.12), (xb - xa) * S, S * 0.12);
    } else {
      const x0 = X(R.c0), x1 = X(R.xw + 0.05), top = Y(1.6);
      ctx.fillStyle = '#9c6a3e'; ctx.fillRect(x0, top, x1 - x0, Y(0) - top + S * 0.12);
      ctx.strokeStyle = 'rgba(60,35,15,.45)'; ctx.lineWidth = 1.5;
      for (let x = R.c0 + 0.3; x < R.xw; x += 0.3) { ctx.beginPath(); ctx.moveTo(X(x), top); ctx.lineTo(X(x), Y(0)); ctx.stroke(); }
      ctx.fillStyle = '#6b3f22'; ctx.beginPath(); ctx.moveTo(x0 - S * 0.3, top); ctx.lineTo((x0 + x1) / 2, Y(2.35)); ctx.lineTo(x1 + S * 0.3, top); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4d2c16'; ctx.fillRect(x0 - S * 0.3, top - 2, x1 - x0 + S * 0.6, S * 0.08);
    }
    ctx.restore();
  }
  function drawFixed() { // parts that never hide: the bounce wall, the balloon, the marker
    const k = R.kind;
    if (k === 'ball') {
      ctx.fillStyle = '#5e5650'; ctx.fillRect(X(R.xw), Y(2.0), S * 0.22, Y(0) - Y(2.0) + 1);
      ctx.fillStyle = '#7a716a'; for (let i = 0; i < 6; i++) ctx.fillRect(X(R.xw) + ((i % 2) ? S * 0.11 : 0), Y(0.33 * i + 0.3), S * 0.11, 2);
    }
    if (k === 'drop') {
      const bx = X(R.bx), sw = Math.sin(performance.now() / 900) * (RM ? 0 : S * 0.04);
      ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(bx - S * 0.25 + sw, Y(5.12)); ctx.lineTo(bx - S * 0.42 + sw, Y(5.55)); ctx.moveTo(bx + S * 0.25 + sw, Y(5.12)); ctx.lineTo(bx + S * 0.42 + sw, Y(5.55)); ctx.stroke();
      const gr = ctx.createRadialGradient(bx + sw - S * 0.15, Y(5.95), S * 0.05, bx + sw, Y(5.85), S * 0.6);
      gr.addColorStop(0, '#ffcf7a'); gr.addColorStop(1, '#e0603a');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(bx + sw, Y(5.88), S * 0.52, S * 0.48, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(120,30,10,.45)'; ctx.beginPath(); ctx.ellipse(bx + sw, Y(5.88), S * 0.2, S * 0.47, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = '#8a5a2b'; rr(bx - S * 0.25 + sw, Y(5.12), S * 0.5, S * 0.26, 3); ctx.fill();
      if (phase === 'ready' || phase === 'wind') { ctx.strokeStyle = '#d8c39a'; ctx.beginPath(); ctx.moveTo(bx + sw, Y(4.86)); ctx.lineTo(bx + sw * 0.5, Y(4.97)); ctx.stroke(); }
    }
    // marker
    const hot = flash > 0 ? flash : 0, col = hot ? `rgba(255,${181 + 74 * hot | 0},${71 + 184 * hot | 0},1)` : '#ffb547';
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2 + hot * 2; ctx.setLineDash([6, 5]);
    if (k === 'drop') {
      ctx.beginPath(); ctx.moveTo(X(R.bx - 2.0), Y(R.yf)); ctx.lineTo(X(R.bx + 2.0), Y(R.yf)); ctx.stroke(); ctx.setLineDash([]);
      for (const x of [R.bx - 2.0, R.bx + 2.0]) { ctx.beginPath(); ctx.arc(X(x), Y(R.yf), 4 + hot * 3, 0, 7); ctx.fill(); }
    } else {
      const fx = X(R.flag), baseY = k === 'cart' ? 0.5 : k === 'stone' ? 0.17 : 0.24;
      const topY = k === 'cart' ? 1.5 + 0.75 * Math.sin(Math.PI * (R.flag - R.c0) / (R.c1 - R.c0)) + 0.08 * Math.sin(R.flag * 3.1) : k === 'stone' ? 1.32 : 1.45;
      ctx.beginPath(); ctx.moveTo(fx, Y(topY)); ctx.lineTo(fx, Y(baseY) + S * 0.2); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(fx - S * 0.14, Y(baseY) + S * 0.32); ctx.lineTo(fx, Y(baseY) + S * 0.2); ctx.lineTo(fx + S * 0.14, Y(baseY) + S * 0.32); ctx.stroke();
      if (k === 'cart') { // lamp on a post on the hilltop
        ctx.fillStyle = '#3a3026'; ctx.fillRect(fx - 2, Y(topY + 0.85), 4, S * 0.85);
        ctx.fillStyle = `rgba(255,200,90,${0.25 + hot * 0.4})`; ctx.beginPath(); ctx.arc(fx, Y(topY + 0.95), S * (0.32 + hot * 0.2), 0, 7); ctx.fill();
        ctx.fillStyle = col; rr(fx - S * 0.1, Y(topY + 1.08), S * 0.2, S * 0.24, 3); ctx.fill();
      } else if (k === 'stone') { // pennant
        ctx.fillStyle = '#3a3a44'; ctx.fillRect(fx - 1.5, Y(topY + 0.9), 3, S * 0.9);
        ctx.fillStyle = hot ? col : '#e2384d'; ctx.beginPath(); ctx.moveTo(fx + 1, Y(topY + 0.9)); ctx.lineTo(fx + S * 0.45, Y(topY + 0.76)); ctx.lineTo(fx + 1, Y(topY + 0.6)); ctx.closePath(); ctx.fill();
      } else { // hanging lamp under the eave
        ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, Y(1.6)); ctx.lineTo(fx, Y(1.42)); ctx.stroke();
        ctx.fillStyle = `rgba(255,200,90,${0.3 + hot * 0.4})`; ctx.beginPath(); ctx.arc(fx, Y(1.3), S * (0.3 + hot * 0.2), 0, 7); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(fx - S * 0.13, Y(1.22)); ctx.lineTo(fx + S * 0.13, Y(1.22)); ctx.lineTo(fx + S * 0.06, Y(1.42)); ctx.lineTo(fx - S * 0.06, Y(1.42)); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
  function tagText(text, x, y, color) {
    ctx.save(); ctx.font = `800 ${Math.max(11, Math.min(15, S * 0.2))}px "Segoe UI", system-ui, sans-serif`;
    const w = ctx.measureText(text).width + 12, h = Math.max(18, Math.min(24, S * 0.3));
    const lx = Math.max(4, Math.min(W - w - 4, x - w / 2));
    rr(lx, y - h, w, h, h / 2); ctx.fillStyle = 'rgba(8,12,24,.82)'; ctx.fill();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, lx + w / 2, y - h / 2 + 0.5);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!R) { ctx.fillStyle = '#121a2e'; ctx.fillRect(0, 0, W, H); return; }
    if (!bg) paintBg();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const t = phase === 'ready' ? 0 : phase === 'wind' ? 0 : tNow;
    let p = posOf(R, t);
    if (phase === 'wind' && !RM) p = { ...p, x: p.x - Math.sin(wind * 30) * 0.015 * (R.kind === 'drop' ? 0 : 1), y: p.y + (R.kind === 'drop' ? Math.sin(wind * 30) * 0.01 : 0) };
    if (!hiddenAt(p) || reveal > 0) { ctx.save(); ctx.globalAlpha = hiddenAt(p) ? reveal : 1; shadow(p); ctx.restore(); }
    drawThing(p);
    drawCover(1 - 0.72 * reveal);
    if (tap && reveal > 0) {
      const gp = posOf(R, tap.t);
      drawThing(gp, 0.9 * reveal, true);
      const ty = R.kind === 'drop' ? Y(gp.y) - S * 0.35 : Y(R.kind === 'cart' ? 0.95 : 0.6);
      tagText('YOU', R.kind === 'drop' ? X(gp.x) + S * 0.9 : X(gp.x), R.kind === 'drop' ? Y(gp.y) + S * 0.12 : ty, '#ffffff');
    }
    drawFixed();
    if (tap && reveal > 0 && result && result.e != null && Math.abs(result.e) > 15) { // gap bar between your tap and the marker
      const gp = posOf(R, tap.t), col = result.e < 0 ? '#7dd3fc' : '#fb923c';
      ctx.save(); ctx.globalAlpha = reveal; ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = 'round'; const tk = Math.max(5, S * 0.1);
      if (R.kind === 'drop') { const x = X(R.bx) - S * 0.55, a = Y(gp.y), b = Y(R.yf); ctx.beginPath(); ctx.moveTo(x, a); ctx.lineTo(x, b); ctx.moveTo(x - tk, a); ctx.lineTo(x + tk, a); ctx.moveTo(x - tk, b); ctx.lineTo(x + tk, b); ctx.stroke(); }
      else { const y = Y(0) + S * 0.34, a = X(gp.x), b = X(R.flag); ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.moveTo(a, y - tk); ctx.lineTo(a, y + tk); ctx.moveTo(b, y - tk); ctx.lineTo(b, y + tk); ctx.stroke(); }
      ctx.restore();
    }
    for (const s of sparks) { ctx.fillStyle = `rgba(255,${200 + (s.c * 55) | 0},120,${Math.max(0, s.life)})`; ctx.fillRect(s.x - 2, s.y - 2, 4, 4); }
  }

  // ---------- loop ----------
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  let lastF = 0;
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (lastF || now)) / 1000); lastF = now;
    let more = false;
    if (phase === 'wind') { wind += dt; if (wind >= 0.65) { phase = 'run'; t0 = now; tNow = 0; setAct('NOW', false); $('msg').textContent = ''; } more = true; }
    if (phase === 'run' || phase === 'reveal' || phase === 'done') {
      tNow = (now - t0) / 1000;
      if (phase === 'run' && tNow * 1000 > R.tTrue * 1000 + MISS) doTap(null);
      if (tap) {
        reveal = Math.min(1, reveal + dt / (RM ? 0.01 : 0.18));
        if (!crossed && tNow >= R.tTrue) { crossed = true; flash = 1; burst(); }
        if (!popShown && tNow >= Math.max(R.tTrue, tap.t) + 0.25) showPop();
      }
      if (R.kind === 'drop' && !R._thud && tNow >= R.tLand && tap) { R._thud = 1; sfxThud(); }
      more = tNow < R.tEnd + 0.1 || phase !== 'done';
    }
    if (flash > 0) { flash = Math.max(0, flash - dt * 1.6); more = true; }
    if (sparks.length) { for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 500 * dt; s.life -= dt * 1.4; } sparks = sparks.filter(s => s.life > 0); more = true; }
    if (R && R.kind === 'drop' && (phase === 'ready' || phase === 'wind')) more = true; // balloon sway
    draw();
    if (more) kick(); else lastF = 0;
  }
  function burst() {
    if (RM) return;
    const x = R.kind === 'drop' ? X(R.bx) : X(R.flag), y = R.kind === 'drop' ? Y(R.yf) : Y(R.kind === 'cart' ? 0.5 : 0.25);
    for (let i = 0; i < 18; i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 160; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 1, c: Math.random() }); }
  }

  // ---------- flow ----------
  function setAct(label, disabled) { const b = $('act'); b.textContent = label; b.disabled = !!disabled; }
  function verdict(e, pts) {
    if (e == null) return 'It came and went. Tap sooner next time.';
    const a = Math.abs(e);
    return a <= 15 ? 'Right on the mark. Your inner clock is spot on.' : pts >= 90 ? 'A blink away.' : pts >= 65 ? (e < 0 ? 'A touch early.' : 'A touch late.')
      : pts >= 35 ? (e < 0 ? 'Jumped the gun.' : 'It got there before you.') : (e < 0 ? 'Way too early.' : 'Long gone by then.');
  }
  const ASK = {
    cart: () => 'Tap when the cart is <em>under the lamp</em>',
    stone: () => 'Tap when the stone reaches <em>the flag</em>',
    drop: () => 'Tap when the sandbag crosses <em>the dashed line</em>',
    ball: () => 'Tap when the ball comes <em>back</em> under the lamp',
  };
  const HINT = {
    cart: 'Steady speed the whole way.', stone: 'It is slowing down. It stops behind the wall.',
    drop: 'It falls faster and faster.', ball: 'It bounces off the back wall at the same speed.',
  };
  function dailyRound(day, i) { return makeRound(TIERS[i], `blindspot-${day}-${i}`); }
  function loadDaily() {
    const day = Ballpark.today(); let st = store.get('daily', null);
    if (!st || st.day !== day) { st = { day, rounds: [] }; store.set('daily', st); }
    return st;
  }
  function paintPips() {
    const p = $('pips');
    if (mode !== 'daily') { p.innerHTML = `<span class="hint">${practice.n ? `avg ${Math.round(practice.sum / practice.n)} · ${practice.n} played` : 'endless'}</span>`; return; }
    const st = loadDaily();
    p.innerHTML = TIERS.map((_, i) => { const r = st.rounds[i]; return `<span class="pip ${r ? pipClass(r.pts) : i === roundIdx && phase !== 'idle' ? 'now' : ''}"></span>`; }).join('');
  }
  function startRound(round) {
    const kindChanged = !R || R.kind !== round.kind;
    R = round; phase = 'ready'; tap = null; reveal = 0; flash = 0; crossed = false; popShown = false; result = null; tNow = 0; wind = 0; sparks = [];
    $('pop').hidden = true;
    $('ask').innerHTML = ASK[R.kind]();
    $('hint').textContent = (mode === 'daily' ? `Round ${roundIdx + 1} of 5 · ` : '') + HINT[R.kind];
    $('msg').textContent = 'Press Go when you are ready.';
    setAct('Go', false);
    if (kindChanged) layout(); else { bg = null; draw(); }
    paintPips(); kick();
    setTimeout(() => { if (phase === 'ready') $('act').focus({ preventScroll: true }); }, 30);
  }
  function go() {
    if (phase !== 'ready') return;
    audio(); sfxGo(); phase = 'wind'; wind = 0; $('msg').textContent = 'Get ready...';
    setAct('NOW', true); kick();
  }
  function doTap(ts) {
    if (phase !== 'run') return;
    let t;
    if (ts == null) t = null; else { t = (ts - t0) / 1000; if (!(t >= 0) || t > 60) t = (performance.now() - t0) / 1000; }
    const e = t == null ? null : Math.round((t - R.tTrue) * 1000);
    tap = { t: t == null ? R.tTrue + MISS / 1000 : t };
    result = { e, pts: e == null ? 0 : ptsFor(Math.abs(e)) };
    phase = 'reveal'; if (t != null) sfxTap();
    setAct('NOW', true); $('msg').textContent = '';
    kick();
  }
  function showPop() {
    popShown = true; phase = 'done';
    const { e, pts } = result, pop = $('pop'); pop.hidden = false; pop.classList.toggle('side', R.kind === 'drop');
    pop.innerHTML = `<b style="color:${pts >= 90 ? '#7dffb0' : pts >= 65 ? '#facc15' : pts >= 35 ? '#fb923c' : '#f87171'}">${pts === 100 ? 'PERFECT' : '+' + pts}</b><span>${fmtErr(e)}</span>`;
    pop.style.animation = 'none'; void pop.offsetWidth; pop.style.animation = '';
    $('msg').textContent = verdict(e, pts);
    sfxScore(pts);
    if (mode === 'daily') {
      const st = loadDaily();
      if (st.rounds.length === roundIdx) { st.rounds.push({ pts, e }); store.set('daily', st); }
      setAct(st.rounds.length >= TIERS.length ? 'See results' : 'Next', false);
      if (st.rounds.length >= TIERS.length) finishDaily(st);
    } else {
      practice.n++; practice.sum += pts; store.set('practice', practice); setAct('Next', false);
    }
    paintPips();
    setTimeout(() => { if (phase === 'done') $('act').focus({ preventScroll: true }); }, 50);
  }
  function next() {
    if (mode === 'daily') { const st = loadDaily(); st.rounds.length >= TIERS.length ? showResults() : nextDaily(); }
    else nextPractice();
  }
  function nextDaily() { const st = loadDaily(); roundIdx = st.rounds.length; startRound(dailyRound(st.day, roundIdx)); }
  function nextPractice() { roundIdx = 0; startRound(makeRound(1 + Math.floor(Math.random() * 5), 'p' + Math.random())); }
  function finishDaily(st) {
    const total = st.rounds.reduce((s, r) => s + r.pts, 0);
    Ballpark.report('blindspot', { score: total, max: 500, label: `${total}/500` });
    const s = store.get('stats', { played: 0, best: 0, streak: 0, last: null });
    if (s.last !== st.day) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      const yd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      s.streak = s.last === yd ? s.streak + 1 : 1; s.played++; s.best = Math.max(s.best, total); s.last = st.day;
      store.set('stats', s);
    }
  }

  // ---------- input ----------
  // The tap is timed from the input event's own timestamp (pointerdown / keydown), not from when the click lands.
  function primary(ts) {
    if (phase === 'run') doTap(ts);
    else if (phase === 'ready') go();
    else if (phase === 'done') next();
  }
  cv.addEventListener('pointerdown', e => { if (!$('intro').hidden || !$('results').hidden) return; audio(); primary(e.timeStamp); });
  $('act').addEventListener('pointerdown', e => { if (phase === 'run') { e.preventDefault(); doTap(e.timeStamp); } });
  $('act').addEventListener('click', () => { if (phase === 'ready') go(); else if (phase === 'done') next(); });
  addEventListener('keydown', e => {
    if (!$('intro').hidden || !$('results').hidden) return;
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault(); if (e.repeat) return;
    primary(e.timeStamp);
  });
  addEventListener('keyup', e => { if (e.key === ' ' && $('intro').hidden && $('results').hidden) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { // switching away mid-run would freeze your inner clock: run it again
    if (document.hidden && (phase === 'run' || phase === 'wind')) { startRound(R); $('msg').textContent = 'Paused. Press Go to run it again.'; }
  });

  // ---------- screens ----------
  function miniSvg(kind, pts) {
    const col = { g: '#4ade80', y: '#facc15', o: '#fb923c', r: '#f87171' }[pipClass(pts)];
    const shape = kind === 'drop' ? `<rect x="17" y="3" width="6" height="7" rx="2" fill="${col}"/><path d="M20 12 V20" stroke="${col}" stroke-width="1.5" stroke-dasharray="2 2"/><path d="M6 22 H34" stroke="#ffb547" stroke-width="2" stroke-dasharray="3 2"/>`
      : `<rect x="16" y="6" width="20" height="18" rx="${kind === 'cart' ? 2 : 3}" fill="${kind === 'stone' ? '#e8f2fb' : kind === 'ball' ? '#9c6a3e' : '#5d4a30'}"/><circle cx="${kind === 'ball' ? 10 : 8}" cy="20" r="4" fill="${col}"/><path d="M26 2 V24" stroke="#ffb547" stroke-width="2" stroke-dasharray="3 2"/>`;
    return `<svg viewBox="0 0 40 26" aria-hidden="true">${shape}</svg>`;
  }
  function overall(total) {
    return total >= 470 ? 'Atomic clock.' : total >= 420 ? 'You could time a rocket launch.' : total >= 350 ? 'A solid sense of timing.'
      : total >= 260 ? 'Your inner clock runs a bit loose.' : 'Your inner clock needs a new battery.';
  }
  function showResults() {
    const st = loadDaily(); if (st.rounds.length < TIERS.length) { nextDaily(); return; }
    phase = 'idle';
    const total = st.rounds.reduce((s, r) => s + r.pts, 0);
    $('rDate').textContent = 'BLIND SPOT · ' + new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
    $('rTotal').textContent = total; $('rVerdict').textContent = overall(total);
    $('rRows').innerHTML = st.rounds.map((r, i) => {
      const rd = dailyRound(st.day, i);
      return `<li>${miniSvg(rd.kind, r.pts)}<span>${rd.name}</span><span class="off">${fmtErr(r.e)}</span><span class="pts">${r.pts}</span></li>`;
    }).join('');
    $('results').hidden = false; $('share').textContent = 'Copy result';
    tickNext(); paintPips();
  }
  function shareText() {
    const st = loadDaily(), total = st.rounds.reduce((s, r) => s + r.pts, 0);
    const d = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const offs = st.rounds.map(r => r.e == null ? 'miss' : Math.abs(r.e) <= 15 ? 'spot on' : (r.e > 0 ? '+' : '-') + Math.abs(r.e) + 'ms').join(' · ');
    return `BLIND SPOT ${d}: ${total}/500\n${st.rounds.map(r => r.pts).join(' · ')}\n${offs}\nmarcrsfeir-commits.github.io/ballpark`;
  }
  $('share').onclick = () => {
    const text = shareText(), done = () => { $('share').textContent = 'Copied'; };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => { $('share').textContent = 'Copy failed'; });
    else $('share').textContent = 'Copy failed';
  };
  $('toPractice').onclick = () => { $('results').hidden = true; beginPractice(); };
  let tickTimer = 0;
  function tickNext() {
    clearTimeout(tickTimer);
    if ($('results').hidden) return;
    const n = new Date(), t = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), s = Math.max(0, Math.floor((t - n) / 1000));
    $('nextIn').textContent = `New rounds in ${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`;
    tickTimer = setTimeout(tickNext, 30000);
  }
  function paintIntro() {
    const s = store.get('stats', { played: 0, best: 0, streak: 0 }), st = loadDaily();
    $('stats').innerHTML = s.played ? `<span><b>${s.played}</b>PLAYED</span><span><b>${s.best}</b>BEST</span><span><b>${s.streak}</b>STREAK</span>` : '';
    $('playDaily').textContent = st.rounds.length >= TIERS.length ? "See today's result" : st.rounds.length ? `Continue today (${st.rounds.length}/5)` : "Today's five";
    $('logo').innerHTML = LOGO;
  }
  const LOGO = `<svg viewBox="0 0 150 100" aria-hidden="true"><rect x="0" y="80" width="150" height="20" fill="#2a2418"/><rect x="0" y="77" width="150" height="3" fill="#9aa3ad"/>
    <path d="M62 80 V44 Q90 22 122 44 V80 Z" fill="#4f6b35"/><path d="M62 80 V50 Q90 30 122 50 V80 Z" fill="#5d4a30"/><rect x="59" y="42" width="8" height="38" fill="#8b8378"/><rect x="117" y="42" width="8" height="38" fill="#8b8378"/>
    <path d="M14 52 H44 L41 72 H17 Z" fill="#7b828c" stroke="#3b4048" stroke-width="2"/><circle cx="22" cy="75" r="4.5" fill="#2b2e34"/><circle cx="36" cy="75" r="4.5" fill="#2b2e34"/>
    <path d="M98 6 V31" stroke="#3a3026" stroke-width="3"/><circle cx="98" cy="9" r="9" fill="rgba(255,200,90,.3)"/><rect x="94" y="4" width="8" height="10" rx="2" fill="#ffb547"/>
    <path d="M98 34 V70" stroke="#ffb547" stroke-width="2.4" stroke-dasharray="5 4"/><path d="M92 76 L98 70 L104 76" stroke="#ffb547" stroke-width="2.4" fill="none"/></svg>`;
  function beginDaily() {
    mode = 'daily'; $('mode').textContent = 'DAILY · #' + Ballpark.dayNumber(EPOCH); $('intro').hidden = true;
    const st = loadDaily(); if (st.rounds.length >= TIERS.length) { showResults(); return; }
    nextDaily();
  }
  function beginPractice() { mode = 'practice'; $('mode').textContent = 'PRACTICE'; $('intro').hidden = true; nextPractice(); }
  $('playDaily').onclick = () => { audio(); beginDaily(); };
  $('playPractice').onclick = () => { audio(); beginPractice(); };

  // test hooks for automated checks
  window.__blind = {
    get state() { return { phase, mode, roundIdx, kind: R && R.kind, tTrue: R && R.tTrue, tNow, t0, result, reveal }; },
    make: makeRound, posOf, ptsFor, start: r => startRound(r), go,
    tapAt: tSec => doTap(t0 + tSec * 1000),
  };

  addEventListener('resize', layout);
  new ResizeObserver(layout).observe($('stage'));
  paintMute(); paintIntro(); layout();
})();
