// TEETER: a plank on a pivot with loads already on it. Drop the hanging weight where the plank balances.
// Perfect spot: x* = -sum(m_i * x_i) / M. Daily = five loads seeded by the date (same for everyone). Practice = endless.
(() => {
  const $ = id => document.getElementById(id);
  const store = Ballpark.store('teeter');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HALF = 4;            // plank runs from -4 m to +4 m
  const PIVOT_H = 0.8;       // pivot height above the ground (m)
  const THICK = 0.16;        // plank thickness (m)
  const MAX_T = Math.asin((PIVOT_H - 0.02) / HALF); // the plank end touches the ground here
  const HOVER = 1.75;        // the hanging weight's bottom, above the plank top (m)
  const LEVELS = [1, 2, 3, 4, 5];

  // ---------- things to put on the plank ----------
  // w,h = base size (m); lo/hi = mass range (kg); size grows gently with mass
  const KINDS = {
    books: { name: 'stack of books', w: 0.46, h: 0.34, lo: 3, hi: 9 },
    bowling: { name: 'bowling ball', w: 0.36, h: 0.36, lo: 5, hi: 7 },
    melon: { name: 'watermelon', w: 0.62, h: 0.42, lo: 4, hi: 11 },
    pumpkin: { name: 'pumpkin', w: 0.62, h: 0.5, lo: 6, hi: 24 },
    paint: { name: 'paint bucket', w: 0.42, h: 0.48, lo: 5, hi: 16 },
    toolbox: { name: 'toolbox', w: 0.6, h: 0.38, lo: 6, hi: 18 },
    tire: { name: 'tire', w: 0.66, h: 0.66, lo: 8, hi: 13 },
    suitcase: { name: 'suitcase', w: 0.64, h: 0.5, lo: 10, hi: 23 },
    kettle: { name: 'kettlebell', w: 0.44, h: 0.5, lo: 8, hi: 32 },
    sandbag: { name: 'sandbag', w: 0.74, h: 0.4, lo: 15, hi: 40 },
    crate: { name: 'crate', w: 0.7, h: 0.7, lo: 12, hi: 45 },
    anvil: { name: 'anvil', w: 0.76, h: 0.46, lo: 25, hi: 50 },
  };
  const KIND_IDS = Object.keys(KINDS);
  function makeLoad(kind, m, x) {
    const K = KINDS[kind], mid = (K.lo + K.hi) / 2, f = Math.min(1.22, Math.max(0.82, Math.cbrt(m / mid)));
    return { kind, m, x, w: K.w * f, h: K.h * f };
  }
  const q05 = v => Math.round(v * 20) / 20;
  const fmtKg = m => (Number.isInteger(m) ? m : m.toFixed(1)) + ' kg';

  // ---------- puzzle generator ----------
  function makeRound(level, seed) {
    const r = Ballpark.rng(seed);
    const pick = a => a[Math.floor(r() * a.length)];
    const mass = (K, halves) => { const v = K.lo + r() * (K.hi - K.lo); return halves ? Math.round(v * 2) / 2 : Math.round(v); };
    const halves = level >= 5;
    for (let tries = 0; tries < 4000; tries++) {
      const n = level === 1 ? 1 : level === 2 ? 2 : level === 3 ? 2 : 3;
      const side = r() < 0.5 ? -1 : 1, loads = [];
      for (let i = 0; i < n; i++) {
        const kind = pick(KIND_IDS), K = KINDS[kind];
        let s = side;
        if (level === 3) s = i === 0 ? side : -side;
        if (level >= 4) s = i === 0 ? side : i === 1 ? -side : (r() < 0.5 ? side : -side);
        const x = s * q05(0.6 + r() * 3.0);
        loads.push(makeLoad(kind, mass(K, halves), x));
      }
      const hk = pick(KIND_IDS), held = makeLoad(hk, mass(KINDS[hk], halves), 0);
      const tq = loads.reduce((s, l) => s + l.m * l.x, 0), ans = -tq / held.m;
      if (Math.abs(ans) < 0.75 || Math.abs(ans) + held.w / 2 > HALF - 0.12) continue;
      let ok = true;
      for (const l of loads) {
        if (Math.abs(l.x) + l.w / 2 > HALF - 0.05) ok = false;
        if (Math.abs(l.x - ans) < (l.w + held.w) / 2 + 0.12) ok = false;
      }
      for (let i = 0; i < n && ok; i++) for (let j = i + 1; j < n; j++) {
        const a = loads[i], b = loads[j];
        if (Math.abs(a.x - b.x) < Math.max(1.15, (a.w + b.w) / 2 + 0.2)) ok = false;
      }
      if (level >= 3 && ok) { // both sides loaded: keep it a real puzzle, not one side dwarfing the other
        const L = loads.filter(l => l.x < 0).reduce((s, l) => s - l.m * l.x, 0), R = loads.filter(l => l.x > 0).reduce((s, l) => s + l.m * l.x, 0);
        if (Math.min(L, R) / Math.max(L, R) < 0.25) ok = false;
      }
      if (!ok) continue;
      return { level, seed, loads, held, ans };
    }
    throw new Error('no round for ' + seed);
  }

  // ---------- state ----------
  const cv = $('c'), ctx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, S = 60, PX = 0, PY = 0, GROUND = 0;
  let mode = 'daily', R = null, phase = 'idle', roundIdx = 0;
  let aimX = 0, showX = 0, sway = 0, dragging = false, lastTick = 0;
  let fall = null, theta = 0, omega = 0, thetaT = 0, released = false, settleT = 0, shake = 0, result = null;
  let practice = store.get('practice', { n: 0, sum: 0 });
  let muted = !!store.get('muted', false), ac = null;

  function layout() {
    const b = $('stage').getBoundingClientRect();
    DPR = Math.min(2, devicePixelRatio || 1); W = b.width; H = b.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    S = Math.min(W * 0.92 / (HALF * 2 + 0.5), H / 4.6, 112);
    PX = W / 2; GROUND = Math.min(H - Math.max(14, S * 0.35), Math.max(S * 4.4 + 40, H * 0.66)); PY = GROUND - PIVOT_H * S;
    draw();
  }

  // ---------- sound ----------
  function audio() {
    if (muted) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(hz, t0, dur, type = 'sine', vol = 0.2, slide = 0) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(hz, t); if (slide) o.frequency.exponentialRampToValueAtTime(hz * slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  const sfxTick = () => tone(1800, 0, 0.03, 'square', 0.03);
  const sfxThud = (v = 1) => { tone(110, 0, 0.22, 'sine', 0.35 * v, 0.45); tone(62, 0, 0.3, 'triangle', 0.25 * v, 0.7); };
  function sfxCreak() {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(190, t + 0.35);
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(f).connect(g).connect(a.destination); o.start(t); o.stop(t + 0.45);
  }
  function sfxScore(pts) {
    const notes = pts >= 95 ? [660, 880, 1320] : pts >= 75 ? [660, 880] : pts >= 45 ? [587] : [311, 233];
    notes.forEach((hz, i) => tone(hz, 0.05 + i * 0.09, 0.35, pts >= 45 ? 'triangle' : 'sine', 0.2));
  }
  const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function paintMute() { $('mute').innerHTML = muted ? ICON_OFF : ICON_ON; $('mute').setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound'); }
  $('mute').onclick = () => { muted = !muted; store.set('muted', muted); paintMute(); if (!muted) tone(880, 0, 0.12, 'triangle', 0.15); };

  // ---------- drawing the things (origin = bottom centre, y up is negative) ----------
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function drawThing(l, alpha = 1) {
    const w = l.w * S, h = l.h * S, k = l.kind;
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineJoin = 'round';
    const lw = Math.max(1, S * 0.018); ctx.lineWidth = lw;
    if (k === 'crate') {
      rr(-w / 2, -h, w, h, 2); ctx.fillStyle = '#c08a4e'; ctx.fill(); ctx.strokeStyle = '#6d4520'; ctx.stroke();
      const b = w * 0.14; ctx.fillStyle = '#a06c36';
      ctx.fillRect(-w / 2, -h, w, b); ctx.fillRect(-w / 2, -b, w, b); ctx.fillRect(-w / 2, -h, b, h); ctx.fillRect(w / 2 - b, -h, b, h);
      ctx.beginPath(); ctx.moveTo(-w / 2 + b, -b); ctx.lineTo(w / 2 - b, -h + b); ctx.lineWidth = b * 0.8; ctx.strokeStyle = '#a06c36'; ctx.stroke();
      ctx.lineWidth = lw; ctx.strokeStyle = '#6d4520'; rr(-w / 2, -h, w, h, 2); ctx.stroke();
    } else if (k === 'kettle') {
      const r = Math.min(w, h * 0.68) / 2;
      ctx.beginPath(); ctx.arc(0, -h + r * 0.9, r * 0.62, Math.PI, 0); ctx.lineWidth = r * 0.28; ctx.strokeStyle = '#2b3038'; ctx.stroke();
      ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(0, -r, r, 0, Math.PI * 2); ctx.fillStyle = '#3a414b'; ctx.fill(); ctx.strokeStyle = '#1d2127'; ctx.stroke();
      ctx.fillStyle = '#ffffff22'; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 1.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1d2127'; ctx.fillRect(-r * 0.5, -h * 0.04, r, h * 0.04);
    } else if (k === 'melon') {
      ctx.beginPath(); ctx.ellipse(0, -h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fillStyle = '#3f8f3a'; ctx.fill();
      ctx.save(); ctx.clip(); ctx.strokeStyle = '#1f5a22'; ctx.lineWidth = w * 0.06;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(0, -h / 2, Math.abs(i) * w * 0.12 + w * 0.04, h / 2, 0, 0, Math.PI * 2); if (i === 0) continue; ctx.stroke(); }
      ctx.restore(); ctx.lineWidth = lw; ctx.strokeStyle = '#1a4a1c'; ctx.beginPath(); ctx.ellipse(0, -h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (k === 'pumpkin') {
      ctx.fillStyle = '#e8772e'; ctx.strokeStyle = '#a4481a';
      for (const [dx, rx] of [[-0.26, 0.26], [0.26, 0.26], [-0.1, 0.24], [0.1, 0.24]]) { ctx.beginPath(); ctx.ellipse(dx * w, -h * 0.46, rx * w, h * 0.46, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#5c7a2a'; ctx.fillRect(-w * 0.04, -h * 1.04, w * 0.08, h * 0.16);
    } else if (k === 'anvil') {
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, -h); ctx.lineTo(w * 0.36, -h); ctx.quadraticCurveTo(w * 0.5, -h, w * 0.5, -h * 0.86);
      ctx.lineTo(w * 0.2, -h * 0.66); ctx.lineTo(w * 0.12, -h * 0.3); ctx.lineTo(w * 0.32, -h * 0.14); ctx.lineTo(w * 0.32, 0);
      ctx.lineTo(-w * 0.32, 0); ctx.lineTo(-w * 0.32, -h * 0.14); ctx.lineTo(-w * 0.14, -h * 0.3); ctx.lineTo(-w * 0.18, -h * 0.66);
      ctx.quadraticCurveTo(-w * 0.44, -h * 0.72, -w * 0.5, -h); ctx.closePath();
      ctx.fillStyle = '#4b5563'; ctx.fill(); ctx.strokeStyle = '#1f2937'; ctx.stroke();
      ctx.fillStyle = '#ffffff26'; ctx.fillRect(-w * 0.45, -h * 0.97, w * 0.8, h * 0.08);
    } else if (k === 'sandbag') {
      ctx.beginPath(); ctx.moveTo(-w * 0.5, -h * 0.1); ctx.quadraticCurveTo(-w * 0.52, -h * 0.9, -w * 0.3, -h * 0.95);
      ctx.quadraticCurveTo(0, -h * 1.05, w * 0.3, -h * 0.95); ctx.quadraticCurveTo(w * 0.52, -h * 0.9, w * 0.5, -h * 0.1); ctx.quadraticCurveTo(0, h * 0.04, -w * 0.5, -h * 0.1);
      ctx.fillStyle = '#c9b07a'; ctx.fill(); ctx.strokeStyle = '#7d6a40'; ctx.stroke();
      ctx.setLineDash([lw * 2, lw * 2]); ctx.beginPath(); ctx.moveTo(-w * 0.4, -h * 0.5); ctx.quadraticCurveTo(0, -h * 0.58, w * 0.4, -h * 0.5); ctx.stroke(); ctx.setLineDash([]);
    } else if (k === 'books') {
      const cols = ['#c2410c', '#1d4ed8', '#15803d', '#a21caf'], n = 4, bh = h / n;
      for (let i = 0; i < n; i++) {
        const off = ((i * 37) % 7 - 3) / 3 * w * 0.06, bw = w * (0.86 + (i % 2) * 0.14);
        rr(-bw / 2 + off, -bh * (i + 1), bw, bh, 1); ctx.fillStyle = cols[i]; ctx.fill(); ctx.strokeStyle = '#00000055'; ctx.stroke();
        ctx.fillStyle = '#f5efe0'; ctx.fillRect(bw / 2 + off - bw * 0.06, -bh * (i + 1) + bh * 0.2, bw * 0.04, bh * 0.6);
      }
    } else if (k === 'bowling') {
      const r = Math.min(w, h) / 2; ctx.beginPath(); ctx.arc(0, -r, r, 0, Math.PI * 2); ctx.fillStyle = '#5b21b6'; ctx.fill(); ctx.strokeStyle = '#2e1065'; ctx.stroke();
      ctx.fillStyle = '#1e0b45'; for (const [dx, dy] of [[-0.28, -1.35], [0.02, -1.48], [-0.05, -1.12]]) { ctx.beginPath(); ctx.arc(dx * r, dy * r, r * 0.11, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffffff30'; ctx.beginPath(); ctx.arc(r * 0.35, -r * 1.4, r * 0.22, 0, Math.PI * 2); ctx.fill();
    } else if (k === 'paint') {
      ctx.beginPath(); ctx.moveTo(-w * 0.44, -h * 0.86); ctx.lineTo(w * 0.44, -h * 0.86); ctx.lineTo(w * 0.4, 0); ctx.lineTo(-w * 0.4, 0); ctx.closePath();
      ctx.fillStyle = '#e5e7eb'; ctx.fill(); ctx.strokeStyle = '#6b7280'; ctx.stroke();
      ctx.fillStyle = '#0ea5e9'; ctx.fillRect(-w * 0.42, -h * 0.62, w * 0.84, h * 0.26);
      ctx.beginPath(); ctx.moveTo(-w * 0.44, -h * 0.86); ctx.lineTo(w * 0.44, -h * 0.86); ctx.lineTo(w * 0.44, -h * 0.8);
      ctx.quadraticCurveTo(w * 0.2, -h * 0.8, w * 0.16, -h * 0.66); ctx.quadraticCurveTo(w * 0.12, -h * 0.8, -w * 0.44, -h * 0.8); ctx.fillStyle = '#0ea5e9'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, -h * 0.86, w * 0.4, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = '#6b7280'; ctx.stroke();
    } else if (k === 'toolbox') {
      ctx.beginPath(); ctx.moveTo(-w * 0.16, -h * 0.82); ctx.lineTo(-w * 0.16, -h); ctx.lineTo(w * 0.16, -h); ctx.lineTo(w * 0.16, -h * 0.82); ctx.lineWidth = lw * 2.4; ctx.strokeStyle = '#1f2937'; ctx.stroke(); ctx.lineWidth = lw;
      rr(-w / 2, -h * 0.82, w, h * 0.82, 3); ctx.fillStyle = '#dc2626'; ctx.fill(); ctx.strokeStyle = '#7f1d1d'; ctx.stroke();
      ctx.fillStyle = '#7f1d1d'; ctx.fillRect(-w / 2, -h * 0.6, w, lw * 1.5); ctx.fillStyle = '#d1d5db'; ctx.fillRect(-w * 0.06, -h * 0.66, w * 0.12, h * 0.12);
    } else if (k === 'tire') {
      const r = Math.min(w, h) / 2; ctx.beginPath(); ctx.arc(0, -r, r, 0, Math.PI * 2); ctx.fillStyle = '#1f2328'; ctx.fill();
      ctx.strokeStyle = '#3a4048'; ctx.lineWidth = r * 0.08; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.84, -r + Math.sin(a) * r * 0.84); ctx.lineTo(Math.cos(a) * r * 0.98, -r + Math.sin(a) * r * 0.98); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, -r, r * 0.5, 0, Math.PI * 2); ctx.fillStyle = '#9ca3af'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, -r, r * 0.16, 0, Math.PI * 2); ctx.fillStyle = '#4b5563'; ctx.fill();
    } else if (k === 'suitcase') {
      rr(-w * 0.14, -h * 1.02, w * 0.28, h * 0.16, 4); ctx.lineWidth = lw * 2; ctx.strokeStyle = '#3f2a14'; ctx.stroke(); ctx.lineWidth = lw;
      rr(-w / 2, -h * 0.9, w, h * 0.9, 6); ctx.fillStyle = '#0f766e'; ctx.fill(); ctx.strokeStyle = '#063b37'; ctx.stroke();
      ctx.fillStyle = '#e9c58f'; ctx.fillRect(-w * 0.32, -h * 0.9, w * 0.06, h * 0.9); ctx.fillRect(w * 0.26, -h * 0.9, w * 0.06, h * 0.9);
    }
    ctx.restore();
  }
  function tag(text, x, y, hot) {
    const fs = Math.max(11, Math.min(15, S * 0.2));
    ctx.font = `800 ${fs}px "Segoe UI", system-ui, sans-serif`;
    const tw = ctx.measureText(text).width + fs * 0.9, th = fs * 1.55;
    rr(x - tw / 2, y - th, tw, th, th / 2); ctx.fillStyle = hot ? '#ff8a5c' : '#f4fbffe8'; ctx.fill();
    ctx.fillStyle = hot ? '#2a0f02' : '#10202b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y - th / 2 + 0.5);
    return tw;
  }

  // ---------- scene ----------
  function landY(held, x) { // top of whatever the dropped weight lands on (plank frame, metres above plank top)
    let top = 0;
    for (const l of R.loads) if (Math.abs(l.x - x) < (l.w + held.w) / 2 - 0.02) top = Math.max(top, l.h);
    return top;
  }
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // sky + hills
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#163447'); g.addColorStop(1, '#2a5566');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#21495a'; ctx.beginPath(); ctx.moveTo(0, GROUND - S * 0.9);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, GROUND - S * (0.6 + 0.35 * Math.sin(x / W * 5.3 + 1)));
    ctx.lineTo(W, GROUND); ctx.lineTo(0, GROUND); ctx.fill();
    ctx.fillStyle = '#3b6b4a'; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = '#4c8259'; ctx.fillRect(0, GROUND, W, 3);
    const dr = Ballpark.rng('teeter-scene');
    ctx.strokeStyle = '#4f8a5c'; ctx.lineWidth = 1.5;
    for (let i = 0; i < Math.min(90, W / 9); i++) {
      const x = dr() * W, y = GROUND + 8 + dr() * Math.max(0, H - GROUND - 14), hh = 3 + dr() * 5;
      ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.lineTo(x - 3, y - hh); ctx.moveTo(x, y); ctx.lineTo(x, y - hh - 2); ctx.moveTo(x + 2, y); ctx.lineTo(x + 3.5, y - hh); ctx.stroke();
    }
    ctx.fillStyle = '#f3e9cf22'; ctx.beginPath(); ctx.arc(W * 0.84, Math.min(70, GROUND * 0.18), 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f3e9cf'; ctx.beginPath(); ctx.arc(W * 0.84, Math.min(70, GROUND * 0.18), 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff12';
    for (let i = 0; i < 4; i++) {
      const cx = (0.12 + i * 0.25 + dr() * 0.08) * W, cy = (0.12 + dr() * 0.3) * GROUND, cw = (40 + dr() * 50) * Math.min(1, W / 900);
      ctx.beginPath(); ctx.ellipse(cx, cy, cw, cw * 0.22, 0, 0, Math.PI * 2); ctx.ellipse(cx + cw * 0.3, cy - cw * 0.12, cw * 0.45, cw * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (!R) return;

    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    ctx.save(); ctx.translate(sx, 0);
    // fulcrum
    ctx.beginPath(); ctx.moveTo(PX, PY); ctx.lineTo(PX - PIVOT_H * S * 0.62, GROUND); ctx.lineTo(PX + PIVOT_H * S * 0.62, GROUND); ctx.closePath();
    ctx.fillStyle = '#ff8a5c'; ctx.fill(); ctx.strokeStyle = '#a84b26'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#a84b26'; ctx.beginPath(); ctx.arc(PX, PY + S * 0.12, S * 0.06, 0, Math.PI * 2); ctx.fill();
    // chocks hold the plank level until the weight lands
    if (!released) for (const s of [-1, 1]) {
      const cx = PX + s * (HALF - 0.35) * S, top = PY;
      ctx.beginPath(); ctx.moveTo(cx - S * 0.18, GROUND); ctx.lineTo(cx + S * 0.18, GROUND); ctx.lineTo(cx + S * 0.1, top); ctx.lineTo(cx - S * 0.1, top); ctx.closePath();
      ctx.fillStyle = '#6b7f8c'; ctx.fill(); ctx.strokeStyle = '#3c4c57'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // plank frame
    ctx.save(); ctx.translate(PX, PY); ctx.rotate(theta);
    const pl = HALF * S, th = THICK * S;
    rr(-pl, -th, pl * 2, th, 3); ctx.fillStyle = '#e2b77a'; ctx.fill(); ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#c99556'; ctx.fillRect(-pl + 3, -th * 0.45, pl * 2 - 6, Math.max(1, th * 0.12));
    // ruler: tick every 0.5 m, numbers every metre (distance from the pivot)
    ctx.strokeStyle = '#6b4218'; ctx.fillStyle = '#4a2c0e';
    const fs = Math.max(9, Math.min(12, S * 0.14)); ctx.font = `700 ${fs}px "Segoe UI", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let i = -8; i <= 8; i++) {
      const x = i * 0.5 * S, big = i % 2 === 0; ctx.lineWidth = big ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, -th * (big ? 0.62 : 0.36)); ctx.stroke();
    }
    ctx.fillStyle = '#d6ecf4';
    for (let i = -3; i <= 3; i++) if (i) ctx.fillText(String(Math.abs(i)), i * S, th * 0.25 + 2);
    // loads (+ the dropped one once it has landed)
    const all = R.loads.map(l => ({ l, y: 0 }));
    if (fall && fall.landed) all.push({ l: { ...R.held, x: fall.x }, y: fall.restY, held: true });
    for (const { l, y } of all) { ctx.save(); ctx.translate(l.x * S, -th - y * S); drawThing(l); ctx.restore(); }
    // ghost of the perfect spot after the round
    if (result) {
      const gx = R.ans * S, gy = -th - landY(R.held, R.ans) * S;
      ctx.save(); ctx.translate(gx, gy); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 2;
      rr(-R.held.w * S / 2, -R.held.h * S, R.held.w * S, R.held.h * S, 4); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#7dffb0'; ctx.beginPath(); ctx.moveTo(0, -R.held.h * S - 6); ctx.lineTo(-7, -R.held.h * S - 16); ctx.lineTo(7, -R.held.h * S - 16); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // tags (staggered so neighbours never overlap)
    const placed = all.map(t => ({ x: t.l.x * S, y: -th - t.y * S, w: t.l.w * S, h: t.l.h * S, body: t })), tfs = Math.max(11, Math.min(15, S * 0.2));
    ctx.font = `800 ${tfs}px "Segoe UI", system-ui, sans-serif`;
    for (const t of all.slice().sort((a, b) => (a.y + a.l.h) - (b.y + b.l.h))) {
      const text = fmtKg(t.l.m), tw = ctx.measureText(text).width + tfs * 0.9, tH = tfs * 1.55, cx = t.l.x * S;
      let y = -th - (t.y + t.l.h) * S - 6;
      for (let guard = 0; guard < 8; guard++) {
        const hit = placed.find(p => p.body !== t && Math.abs(p.x - cx) < (p.w + tw) / 2 + 4 && y > p.y - p.h - 3 && y - tH < p.y + 3);
        if (!hit) break;
        y = hit.y - hit.h - 4;
      }
      placed.push({ x: cx, y, w: tw, h: tH });
      tag(text, cx, y, t.held);
    }
    ctx.restore();

    // the hanging weight + cable
    if (phase === 'aim' || (fall && !fall.landed)) {
      const hx = PX + (fall ? fall.x : showX) * S;
      const bottom = fall ? PY - THICK * S - fall.y * S : PY - THICK * S - HOVER * S;
      const top = bottom - R.held.h * S;
      ctx.strokeStyle = '#cfe7f0aa'; ctx.lineWidth = 2;
      if (!fall) {
        ctx.beginPath(); ctx.moveTo(hx, 0); ctx.lineTo(hx, top - 10); ctx.stroke();
        ctx.beginPath(); ctx.arc(hx, top - 5, 5, Math.PI * 0.2, Math.PI * 1.8); ctx.stroke();
        // where it will land
        ctx.setLineDash([3, 5]); ctx.strokeStyle = '#ff8a5c99'; ctx.beginPath(); ctx.moveTo(hx, bottom + 4); ctx.lineTo(hx, PY - THICK * S - landY(R.held, showX) * S - 2); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.save(); ctx.translate(hx, bottom); if (!fall) { ctx.translate(0, -R.held.h * S - 5); ctx.rotate(sway); ctx.translate(0, R.held.h * S + 5); }
      drawThing({ ...R.held }); ctx.restore();
      const side = (fall ? fall.x : showX) > 2.3 ? -1 : 1;
      tag(fmtKg(R.held.m), hx + side * (R.held.w * S / 2 + Math.max(30, S * 0.45)), top + R.held.h * S * 0.5 + 10, true);
    }
    ctx.restore();
  }

  // ---------- loop ----------
  let raf = 0, last = 0;
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    let busy = false;
    if (phase === 'aim') {
      const d = aimX - showX;
      showX += d * Math.min(1, dt * 18);
      sway += ((-d * 0.5) - sway) * Math.min(1, dt * 10); sway = Math.max(-0.35, Math.min(0.35, sway));
      if (Math.abs(d) > 0.001 || Math.abs(sway) > 0.002) busy = true; else { showX = aimX; sway = 0; }
    }
    if (fall && !fall.landed) {
      busy = true;
      fall.v += 9.8 * dt * (RM ? 3 : 1.6); fall.y -= fall.v * dt;
      if (fall.y <= fall.restY) { fall.y = fall.restY; fall.landed = true; fall.t = now; sfxThud(Math.min(1, R.held.m / 30 + 0.4)); shake = RM ? 0 : 5; }
    }
    if (fall && fall.landed && !released) { busy = true; if (now - fall.t > 380) { released = true; sfxCreak(); } }
    if (released && phase === 'drop') {
      busy = true;
      if (RM) { theta = thetaT; omega = 0; }
      else {
        const k = 55, c = 6.5;
        omega += (k * (thetaT - theta) - c * omega) * dt; theta += omega * dt;
        if (Math.abs(theta) >= MAX_T) { theta = Math.sign(theta) * MAX_T; if (Math.abs(omega) > 0.25) { sfxThud(Math.min(1, Math.abs(omega) / 1.5)); shake = 4; } omega = -omega * 0.25; }
      }
      settleT += dt;
      if ((Math.abs(omega) < 0.004 && Math.abs(theta - thetaT) < 0.003) || settleT > 2.6) { theta = thetaT; omega = 0; finishRound(); }
    }
    if (shake) { shake = shake < 0.3 ? 0 : shake * 0.86; busy = true; }
    draw();
    if (busy) kick();
  }

  // ---------- rounds ----------
  const ptsFor = err => err <= 0.03 ? 100 : Math.max(0, Math.round(100 - 60 * err - 40 * err * err));
  const pipClass = p => p >= 90 ? 'g' : p >= 70 ? 'y' : p >= 40 ? 'o' : 'r';
  function verdict(err, pts) {
    return err <= 0.03 ? 'Dead level. Not even a wobble.' : pts >= 90 ? 'Barely a twitch.' : pts >= 70 ? 'Close. It leans a little.' : pts >= 40 ? 'It tips. You felt that.' : 'Thud. Way off.';
  }
  function dailyRound(day, i) { return makeRound(LEVELS[i], `teeter-${day}-${i}`); }
  function loadDaily() {
    const day = Ballpark.today(); let st = store.get('daily', null);
    if (!st || st.day !== day) { st = { day, rounds: [] }; store.set('daily', st); }
    return st;
  }
  function paintPips() {
    const p = $('pips');
    if (mode !== 'daily') { p.innerHTML = `<span class="hint">${practice.n ? `avg ${Math.round(practice.sum / practice.n)} · ${practice.n} played` : 'endless'}</span>`; return; }
    const st = loadDaily();
    p.innerHTML = LEVELS.map((_, i) => { const r = st.rounds[i]; return `<span class="pip ${r ? pipClass(r.pts) : i === roundIdx && phase !== 'idle' ? 'now' : ''}"></span>`; }).join('');
  }
  function startRound(round) {
    R = round; phase = 'aim'; fall = null; released = false; theta = 0; omega = 0; thetaT = 0; settleT = 0; result = null;
    aimX = showX = 0; sway = 0;
    $('pop').hidden = true; $('next').hidden = true; $('drop').hidden = false; $('drop').disabled = false;
    const K = KINDS[R.held.kind];
    $('ask').innerHTML = `Where does the <em>${fmtKg(R.held.m)}</em> ${K.name} go?`;
    $('hint').textContent = mode === 'daily' ? `Load ${roundIdx + 1} of 5 · drop it where the plank stays level` : 'Drop it where the plank stays level';
    $('msg').textContent = '';
    paintPips(); draw();
  }
  function nextDaily() { const st = loadDaily(); roundIdx = st.rounds.length; startRound(dailyRound(st.day, roundIdx)); }
  function nextPractice() { roundIdx = 0; startRound(makeRound(1 + Math.floor(Math.random() * 5), 'p' + Math.random())); }

  function doDrop() {
    if (phase !== 'aim') return;
    audio();
    const x = Math.round(aimX * 100) / 100;
    showX = aimX = x; sway = 0;
    phase = 'drop'; $('drop').disabled = true;
    const restY = landY(R.held, x);
    fall = { x, y: HOVER, v: 0, restY, landed: false };
    const errS = x - R.ans, err = Math.abs(errS);
    thetaT = err <= 0.03 ? 0 : Math.max(-MAX_T, Math.min(MAX_T, MAX_T * Math.tanh(errS / 0.55) * 1.04));
    result = null; kick();
  }
  function finishRound() {
    if (phase !== 'drop') return;
    phase = 'done';
    const err = Math.abs(fall.x - R.ans), pts = ptsFor(err);
    result = { err, pts };
    const pop = $('pop'); pop.hidden = false;
    pop.innerHTML = `<b style="color:${pts >= 90 ? '#7dffb0' : pts >= 70 ? '#facc15' : pts >= 40 ? '#fb923c' : '#f87171'}">${pts === 100 ? 'PERFECT' : '+' + pts}</b><span>${err <= 0.03 ? 'spot on' : 'off by ' + err.toFixed(2) + ' m'}</span>`;
    pop.style.animation = 'none'; void pop.offsetWidth; pop.style.animation = '';
    $('msg').textContent = verdict(err, pts) + ' The dashed outline shows the balance point.';
    sfxScore(pts);
    $('drop').hidden = true; $('next').hidden = false;
    if (mode === 'daily') {
      const st = loadDaily();
      if (st.rounds.length === roundIdx) { st.rounds.push({ pts, err: Math.round(err * 100) / 100, x: fall.x, th: Math.round(theta * 1000) / 1000 }); store.set('daily', st); }
      $('next').textContent = st.rounds.length >= LEVELS.length ? 'See results' : 'Next load';
      if (st.rounds.length >= LEVELS.length) finishDaily(st);
    } else {
      practice.n++; practice.sum += pts; store.set('practice', practice); $('next').textContent = 'Next load';
    }
    paintPips(); draw();
    setTimeout(() => { if (phase === 'done' && document.activeElement === document.body) $('next').focus({ preventScroll: true }); }, 50);
  }
  function finishDaily(st) {
    const total = st.rounds.reduce((s, r) => s + r.pts, 0);
    Ballpark.report('teeter', { score: total, max: 500, label: `${total}/500` });
    const s = store.get('stats', { played: 0, best: 0, streak: 0, last: null });
    if (s.last !== st.day) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      const yd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      s.streak = s.last === yd ? s.streak + 1 : 1; s.played++; s.best = Math.max(s.best, total); s.last = st.day;
      store.set('stats', s);
    }
  }

  // ---------- input ----------
  const toX = e => { const b = cv.getBoundingClientRect(); return (e.clientX - b.left - PX) / S; };
  const clampX = x => { const lim = HALF - R.held.w / 2 - 0.02; return Math.max(-lim, Math.min(lim, x)); };
  function setAim(x) {
    const nx = clampX(x);
    if (Math.floor(nx * 2) !== Math.floor(aimX * 2) && performance.now() - lastTick > 40) { sfxTick(); lastTick = performance.now(); }
    aimX = nx; kick();
  }
  cv.addEventListener('pointerdown', e => {
    if (phase !== 'aim') return;
    audio(); dragging = true;
    try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    setAim(toX(e)); $('msg').textContent = '';
  });
  cv.addEventListener('pointermove', e => { if (dragging && phase === 'aim') setAim(toX(e)); });
  const up = () => { if (dragging) { dragging = false; if (phase === 'aim') $('msg').textContent = 'Happy with it? Press Drop it.'; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('drop').onclick = doDrop;
  addEventListener('keydown', e => {
    if (!$('intro').hidden || !$('results').hidden) return;
    if (phase === 'done' && (e.key === 'Enter' || e.key === ' ')) { if (document.activeElement !== $('next')) { e.preventDefault(); $('next').click(); } return; }
    if (phase !== 'aim') return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); audio(); setAim(aimX + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.02 : 0.1)); }
    else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement !== $('drop')) { if (e.repeat) return; e.preventDefault(); doDrop(); }
  });
  $('next').onclick = () => {
    if (mode === 'daily') { const st = loadDaily(); st.rounds.length >= LEVELS.length ? showResults() : nextDaily(); }
    else nextPractice();
  };

  // ---------- screens ----------
  function miniSvg(r) {
    const a = (r.th || 0) * 180 / Math.PI;
    const col = pipClass(r.pts) === 'g' ? '#4ade80' : pipClass(r.pts) === 'y' ? '#facc15' : pipClass(r.pts) === 'o' ? '#fb923c' : '#f87171';
    return `<svg viewBox="0 0 44 26" aria-hidden="true"><path d="M22 14 L16 25 H28 Z" fill="#ff8a5c"/><g transform="rotate(${a.toFixed(1)} 22 14)"><rect x="3" y="11" width="38" height="3" rx="1.5" fill="${col}"/></g></svg>`;
  }
  function overall(total) {
    return total >= 470 ? 'Human spirit level.' : total >= 420 ? 'You could run a crane.' : total >= 360 ? 'Steady hands, good instincts.'
      : total >= 280 ? 'A bit wobbly, mostly upright.' : 'The plank has filed a complaint.';
  }
  function showResults() {
    const st = loadDaily(); if (st.rounds.length < LEVELS.length) { nextDaily(); return; }
    phase = 'idle';
    const total = st.rounds.reduce((s, r) => s + r.pts, 0);
    $('rDate').textContent = 'TEETER · ' + new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
    $('rTotal').textContent = total; $('rVerdict').textContent = overall(total);
    $('rRows').innerHTML = st.rounds.map((r, i) => {
      const rd = dailyRound(st.day, i);
      return `<li>${miniSvg(r)}<span>${fmtKg(rd.held.m)} ${KINDS[rd.held.kind].name}</span><span class="off">${r.err <= 0.03 ? 'spot on' : 'off ' + r.err.toFixed(2) + ' m'}</span><span class="pts">${r.pts}</span></li>`;
    }).join('');
    $('results').hidden = false; $('share').textContent = 'Copy result';
    tickNext(); paintPips();
  }
  function shareText() {
    const st = loadDaily(), total = st.rounds.reduce((s, r) => s + r.pts, 0);
    const d = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const bars = st.rounds.map(r => r.err <= 0.03 ? '[ level ]' : (r.th > 0 ? '[ \\ ' : '[ / ') + r.err.toFixed(2) + ' ]').join(' ');
    return `TEETER ${d}: ${total}/500\n${st.rounds.map(r => r.pts).join(' · ')}\n${bars}\nmarcrsfeir-commits.github.io/ballpark`;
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
    $('nextIn').textContent = `New loads in ${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`;
    tickTimer = setTimeout(tickNext, 30000);
  }
  function paintIntro() {
    const s = store.get('stats', { played: 0, best: 0, streak: 0 }), st = loadDaily();
    $('stats').innerHTML = s.played ? `<span><b>${s.played}</b>PLAYED</span><span><b>${s.best}</b>BEST</span><span><b>${s.streak}</b>STREAK</span>` : '';
    $('playDaily').textContent = st.rounds.length >= LEVELS.length ? "See today's result" : st.rounds.length ? `Continue today (${st.rounds.length}/5)` : "Today's five loads";
    $('logo').innerHTML = `<svg viewBox="0 0 150 100" aria-hidden="true"><rect x="0" y="88" width="150" height="12" rx="3" fill="#3b6b4a"/><path d="M75 58 L60 88 H90 Z" fill="#ff8a5c" stroke="#a84b26" stroke-width="2"/>
      <g transform="rotate(-4 75 58)"><rect x="8" y="51" width="134" height="7" rx="2" fill="#e2b77a" stroke="#8a5a2b" stroke-width="1.5"/>
      <rect x="16" y="27" width="24" height="24" rx="2" fill="#c08a4e" stroke="#6d4520" stroke-width="1.5"/><path d="M20 47 L36 31" stroke="#a06c36" stroke-width="3"/>
      <circle cx="113" cy="42" r="9" fill="#3a414b"/><path d="M106 36 A7 7 0 0 1 120 36" stroke="#2b3038" stroke-width="3" fill="none"/></g>
      <path d="M75 4 V18" stroke="#cfe7f0" stroke-width="2"/><circle cx="75" cy="27" r="9" fill="#5b21b6"/></svg>`;
  }
  function beginDaily() {
    mode = 'daily'; $('mode').textContent = 'DAILY · #' + Ballpark.dayNumber('2026-12-06'); $('intro').hidden = true;
    const st = loadDaily(); if (st.rounds.length >= LEVELS.length) { showResults(); return; }
    nextDaily();
  }
  function beginPractice() { mode = 'practice'; $('mode').textContent = 'PRACTICE'; $('intro').hidden = true; nextPractice(); }
  $('playDaily').onclick = () => { audio(); beginDaily(); };
  $('playPractice').onclick = () => { audio(); beginPractice(); };

  // test hooks for automated checks
  window.__teeter = {
    get state() { return { phase, mode, aimX, ans: R && R.ans, theta, thetaT, result, roundIdx }; },
    make: makeRound, setAim: x => { setAim(x); showX = aimX; }, drop: doDrop,
  };

  addEventListener('resize', layout);
  new ResizeObserver(layout).observe($('stage'));
  paintMute(); paintIntro(); layout();
})();
