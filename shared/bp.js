// BALLPARK shared helpers (classic script, no build step).
// Every game page includes:  <script src="../../shared/bp.js"></script>
// It adds a small "◂ BALLPARK" pill linking back to the hub, and exposes window.Ballpark:
//   Ballpark.report(gameId, { score, max, label })  -> shows today's result on the hub card
//   Ballpark.today()                                  -> 'YYYY-MM-DD' (local date)
//   Ballpark.dayNumber(epoch)                         -> daily puzzle number (1 on epoch day)
//   Ballpark.dateForDay(n, epoch)                     -> Date of puzzle n
//   Ballpark.rng(seed)                                -> seeded random() for deterministic dailies
//   Ballpark.store(gameId)                            -> { get(key, fallback), set(key, value) } namespaced localStorage
// Put data-bp-pos="br" | "tl" | "tr" on <body> to choose the pill's home corner (default bottom-left).
(function () {
  const STATUS = 'ballpark.status';
  const pad = n => String(n).padStart(2, '0');
  const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function safeGet(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  }
  function safeSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ } }

  function report(game, data) {
    const all = safeGet(STATUS, {});
    all[game] = { ...data, date: today(), at: Date.now() };
    safeSet(STATUS, all);
    const days = safeGet('ballpark.days', []);           // drives the hub's overall streak
    if (!days.includes(today())) { days.push(today()); safeSet('ballpark.days', days.slice(-400)); }
  }
  function dayNumber(epoch = '2026-09-15', d = new Date()) {
    const [y, m, dd] = epoch.split('-').map(Number);
    const e = Date.UTC(y, m - 1, dd), t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.floor((t - e) / 86400000) + 1;
  }
  function dateForDay(n, epoch = '2026-09-15') {
    const [y, m, dd] = epoch.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, dd) + (n - 1) * 86400000);
    return new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  }
  function rng(seed) {
    let h = 2166136261;
    const s = String(seed);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    let a = h >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function store(game) {
    const k = key => `ballpark.${game}.${key}`;
    return { get: (key, fallback) => safeGet(k(key), fallback), set: (key, value) => safeSet(k(key), value) };
  }

  // The pill sits in its home corner. When it would cover a button, a field or text there, it shrinks to a
  // round arrow, and if that is not enough it moves to the nearest free corner or edge. It goes back home
  // as soon as home is free again.
  function injectPill() {
    if (document.querySelector('.bp-back')) return;
    const pos = document.body.dataset.bpPos || 'bl';
    const GAP = 10, MINI = 34;
    const a = document.createElement('a');
    a.className = 'bp-back';
    a.href = '../../index.html';
    a.title = 'Back to all games';
    a.setAttribute('aria-label', 'Back to all games');
    const word = document.createElement('span');
    word.textContent = ' BALLPARK';
    a.append('◂', word);
    a.style.cssText = 'position:fixed;z-index:2147483000;box-sizing:border-box;display:flex;align-items:center;justify-content:center;white-space:pre;' +
      'font:700 10px/1 "Cascadia Mono",Consolas,monospace;letter-spacing:.18em;' +
      'padding:7px 11px;border-radius:999px;background:rgba(8,12,22,.78);color:#fff;border:1px solid rgba(255,255,255,.28);' +
      'text-decoration:none;opacity:.72;backdrop-filter:blur(4px);transition:opacity .15s';
    a.onmouseenter = () => { a.style.opacity = '1'; };
    a.onmouseleave = () => { a.style.opacity = '.72'; };
    document.body.append(a);
    const full = a.getBoundingClientRect();

    // places to sit, best first: [mini?, left or right, 0 = top .. 1 = bottom]
    const hx = pos[1] === 'r' ? 'r' : 'l', ox = hx === 'r' ? 'l' : 'r';
    const hy = pos[0] === 't' ? 0 : 1, oy = 1 - hy, near = hy ? 0.75 : 0.25, far = 1 - near;
    const SPOTS = [[0, hx, hy], [1, hx, hy], [1, ox, hy], [1, hx, oy], [1, ox, oy],
      [1, hx, near], [1, ox, near], [1, hx, 0.5], [1, ox, 0.5], [1, hx, far], [1, ox, far]];
    const box = ([mini, x, y]) => {
      const w = mini ? MINI : full.width, h = mini ? MINI : full.height;
      const vw = document.documentElement.clientWidth || innerWidth;
      return { l: x === 'l' ? GAP : vw - GAP - w, t: GAP + (innerHeight - 2 * GAP - h) * y, w, h };
    };
    const CONTROL = 'button,a,input,select,textarea,label,summary,[role=button],[role=slider],[contenteditable=true]';
    const scrolls = e => {
      for (; e; e = e.parentElement) {
        if (/fixed|sticky/.test(getComputedStyle(e).position)) return false;
        const root = e === document.scrollingElement;
        if (e.scrollHeight > e.clientHeight + 4 && (root || /auto|scroll/.test(getComputedStyle(e).overflowY))) return true;
      }
      return false;
    };
    const MINI_PTS = [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]];
    const FULL_PTS = [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.02, 0.05], [0.98, 0.05], [0.02, 0.95], [0.98, 0.95], [0.5, 0.95], [0.5, 0.05]];
    // text that ignores the mouse (score read-outs, titles) is invisible to elementsFromPoint, so list it apart
    let ghosts = [];
    function findGhosts() {
      ghosts = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), g = document.createRange();
      for (let n, left = 1500; left-- && (n = walk.nextNode());) {
        const p = n.parentElement;
        if (!n.data.trim() || a.contains(p) || getComputedStyle(p).pointerEvents !== 'none' || !p.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        g.selectNodeContents(n);
        ghosts.push(...g.getClientRects());
      }
    }
    // what a spot would hide: 10 = a control or field, 6 = a button you can scroll clear (2 if it is a wide row),
    // 3 = text that stays put, 1 = text you can scroll clear, 0.5 = a canvas
    function cost(i) {
      const b = box(SPOTS[i]), seen = new Set();
      const over = r => r.left < b.l + b.w && r.right > b.l && r.top < b.t + b.h && r.bottom > b.t;
      let c = ghosts.some(over) ? 3 : 0;
      for (const [fx, fy] of SPOTS[i][0] ? MINI_PTS : FULL_PTS) {
        const e = document.elementsFromPoint(b.l + b.w * fx, b.t + b.h * fy).find(n => !a.contains(n));
        if (!e || seen.has(e)) continue;
        seen.add(e);
        const ctl = e.closest(CONTROL);
        if (ctl) {
          if (/INPUT|SELECT|TEXTAREA/.test(ctl.tagName) || !scrolls(ctl)) return 10;
          c = Math.max(c, ctl.getBoundingClientRect().width > 200 ? 2 : 6);
          continue;
        }
        if (e.tagName === 'CANVAS' && i > 1) c = Math.max(c, 0.5);
        if (c >= 3) continue;
        for (const n of e.childNodes) {
          if (n.nodeType !== 3 || !n.data.trim()) continue;
          const g = document.createRange();
          g.selectNodeContents(n);
          for (const r of g.getClientRects()) {
            if (over(r)) { c = Math.max(c, scrolls(e) ? 1 : 3); break; }
          }
        }
      }
      return c;
    }
    const away = i => i > 4 ? 7 : i > 1 ? 0.6 : 0; // another corner is fine; halfway up an edge only to clear a fixed control
    let at = -1, homeFree = 0, down = false, checked = 0, rest = 0;
    function sit(i) {
      const [mini, x, y] = SPOTS[i], b = box(SPOTS[i]);
      if (i !== at) {
        word.style.display = mini ? 'none' : '';
        a.style.width = a.style.height = mini ? MINI + 'px' : '';
        a.style.padding = mini ? '0' : '7px 11px';
        a.style.fontSize = mini ? '13px' : '10px';
        a.style.letterSpacing = mini ? '0' : '.18em';
        at = i;
      }
      a.style.left = x === 'l' ? GAP + 'px' : 'auto';
      a.style.right = x === 'r' ? GAP + 'px' : 'auto';
      a.style.top = y === 1 ? 'auto' : b.t + 'px';
      a.style.bottom = y === 1 ? GAP + 'px' : 'auto';
    }
    function settle(tick) {
      if (tick === true && rest > 0) { rest--; return; }
      rest = 0;
      // never move under a finger or a mouse that is about to press it
      if (document.hidden || down || a.matches(':hover') || document.activeElement === a) return;
      if (Date.now() - checked > 3000) { findGhosts(); checked = Date.now(); }
      const now = cost(at);
      if (at > 0 && cost(0) === 0) { if (++homeFree > 1) { homeFree = 0; sit(0); } return; }
      homeFree = 0;
      if (now < 1) return;
      let best = at, low = now + away(at);
      if (at === 0) { const c = cost(1); if (c <= now) { best = 1; low = c; } } // the arrow alone always hides less
      for (let i = 0; i < SPOTS.length; i++) {
        if (i === at || away(i) >= low - 0.5) continue; // could not win anyway
        const c = cost(i) + away(i);
        if (c < low - 0.5) { low = c; best = i; }
      }
      if (best !== at) sit(best);
      else rest = 5; // nowhere better: leave it a while unless the player does something
    }
    sit(0);
    let soon = 0;
    const later = ms => { clearTimeout(soon); soon = setTimeout(() => settle(), ms); };
    addEventListener('pointerdown', () => { down = true; }, { passive: true, capture: true });
    for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { down = false; later(250); }, { passive: true, capture: true });
    addEventListener('scroll', () => later(180), { passive: true, capture: true });
    addEventListener('resize', () => { sit(at); later(120); });
    later(300);
    setInterval(() => settle(true), 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectPill);
  else injectPill();

  // Offline support: the hub's service worker (sw.js at the site root) caches every game.
  // Registering here too means opening any game directly also makes the whole site available offline.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js', { scope: '../../', updateViaCache: 'none' }).then(r => r.update()).catch(() => {});

  // a new version took over: reload when the player is idle (never mid-click) so the fresh code is used
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    let lastInput = Date.now();
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (performance.now() < 20000) { location.reload(); return; } // just opened or reloaded: switch to the new version now
      const t = setInterval(() => { if (document.hidden || Date.now() - lastInput > 8000) { clearInterval(t); location.reload(); } }, 1000);
    });
  }

  // Random per-device salt so daily puzzles differ between devices (kept stable on this device).
  function deviceSeed() {
    let s = safeGet('ballpark.seed', null);
    if (!s) { s = Math.random().toString(36).slice(2, 10); safeSet('ballpark.seed', s); }
    return s;
  }

  window.Ballpark = { report, today, dayNumber, dateForDay, rng, store, deviceSeed, status: () => safeGet(STATUS, {}) };
})();
