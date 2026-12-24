// NAPKIN — three Fermi estimates a day. Ratio scoring, simulated crowd histogram, archive.
import { QUESTIONS } from './questions.js';

const BP = window.Ballpark;
const store = BP.store('napkin');
const EPOCH = '2026-09-01';
const COLORS = ['#f0533f', '#5263f2', '#22c96f'];
const app = document.getElementById('app');
const today = BP.dayNumber(EPOCH);
let day = today, qi = 0, state = null, calcOpen = false;

// ---------- data ----------
// Day n's 3 questions are picked on this device from the ones it has seen least (newest additions first),
// then kept for that day. Bonus rounds use negative day numbers.
const NEW_FROM = 89; // questions from this index on were added in Nov 2026
const bonusLabel = n => 'Bonus ' + -n;
function questionsFor(n) {
  let set = store.get('set:' + n, null);
  const stale = Array.isArray(set) && !load(n).answers.length && !set.some(i => i >= NEW_FROM); // picked before the new questions existed, never played
  if (stale || !Array.isArray(set) || set.length !== 3 || set.some(i => !QUESTIONS[i])) {
    const seen = store.get('qseen', {});
    let tick = store.get('qtick', 0);
    const idx = QUESTIONS.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    idx.sort((a, b) => (seen[a] || 0) - (seen[b] || 0) || (b >= NEW_FROM) - (a >= NEW_FROM));
    set = idx.slice(0, 3);
    for (const i of set) seen[i] = ++tick;
    store.set('qseen', seen); store.set('qtick', tick); store.set('set:' + n, set);
  }
  return set.map(i => ({ ...QUESTIONS[i], id: i }));
}
const load = n => store.get('day:' + n, { answers: [] });
const save = () => store.set('day:' + day, state);

// ---------- numbers ----------
const WORDS = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, tn: 1e12, trillion: 1e12, quadrillion: 1e15 };
function parseGuess(s) {
  s = String(s).toLowerCase().replace(/,/g, '').replace(/\s+/g, ' ').trim();
  if (!s) return NaN;
  const x = s.match(/^([\d.]+)\s*(?:x|×|\*)\s*10\s*\^\s*(-?\d+)$/);
  if (x) return parseFloat(x[1]) * 10 ** parseInt(x[2]);
  let total = 1, num = NaN;
  const m = s.match(/^([\d.]+(?:e[+-]?\d+)?)\s*([a-z ]*)$/);
  if (!m) return NaN;
  num = parseFloat(m[1]);
  for (const w of m[2].split(' ').filter(Boolean)) { if (!WORDS[w]) return NaN; total *= WORDS[w]; }
  return num * total;
}
function fmt(n) {
  if (!isFinite(n)) return '—';
  if (Math.abs(n) >= 1e15) return n.toExponential(2).replace('e+', ' × 10^');
  return n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 10 ? 2 : Math.abs(n) < 1000 ? 1 : 0 });
}
// panels and results: 800 billion reads better than twelve digits, and never breaks mid-number on a phone
const say = n => {
  for (const [v, w] of [[1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (n >= v && n < v * 1000) return +(n / v).toFixed(2) + ' ' + w;
  return fmt(n);
};
const short = n => { const a = Math.abs(n); return a >= 1e12 ? +(n / 1e12).toFixed(1) + 'T' : a >= 1e9 ? +(n / 1e9).toFixed(1) + 'B' : a >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : a >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : +n.toFixed(2) + ''; };
const pointsFor = r => Math.round(100 * Math.max(0, 1 - Math.abs(Math.log10(r)) / 1.5));
// accuracy tier 0 (within 10%) .. 4 (more than 10x off), drawn as a coloured square (.tier) and named in share text
const tierOf = r => { const e = Math.max(r, 1 / r); return e <= 1.1 ? 0 : e <= 1.5 ? 1 : e <= 3 ? 2 : e <= 10 ? 3 : 4; };
const TIER_NAMES = ['spot on', 'within 1.5x', 'within 3x', 'within 10x', 'way off'];
const tierMark = r => { const t = tierOf(r); return `<i class="tier t${t}" title="${TIER_NAMES[t]}"></i>`; };
function ratioText(r) {
  const label = Math.max(r, 1 / r) <= 1.1 ? 'Spot On' : r > 1 ? 'Too High' : 'Too Low';
  const v = r >= 1e5 ? short(r) : r >= 100 ? Math.round(r).toLocaleString('en-US') : r < 0.01 ? '1/' + short(1 / r) : r.toFixed(2);
  return { v: v + '×', label };
}
// simulated crowd (seeded, log-normal around the answer)
function crowd(q) {
  const r = BP.rng('crowd:' + q.id), bias = (r() - 0.5) * 0.5, sd = 0.35 + r() * 0.4, out = [];
  for (let i = 0; i < 800; i++) {
    const z = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
    out.push(Math.log10(q.a) + bias + sd * z);
  }
  return out;
}

// ---------- sound ----------
let ac = null, muted = store.get('muted', false);
function beep(freq, dur = 0.09, type = 'sine', vol = 0.1, delay = 0) {
  if (muted) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* no audio */ }
}
// landing chime, one per accuracy tier (best first)
const CHIMES = [[523, 659, 784, 1047], [523, 659, 784], [440, 554], [330, 294], [220, 165]];
const chime = t => CHIMES[t].forEach((f, i) => beep(f, t < 3 ? 0.28 : 0.2, 'triangle', 0.13, i * 0.085));
const ICON_ON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function showMute() {
  const b = document.getElementById('mute');
  b.innerHTML = muted ? ICON_OFF : ICON_ON;
  b.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
}
document.getElementById('mute').onclick = () => { muted = !muted; store.set('muted', muted); showMute(); toast(muted ? 'Sound off' : 'Sound on'); };
showMute();

// The answer this guess was scored against. If a reference answer was corrected later, old rounds keep the one they were scored on.
function answerOf(q, ans) {
  const a = ans.guess / ans.ratio;
  return Math.abs(a / q.a - 1) < 1e-6 ? q.a : +a.toPrecision(6);
}

// ---------- views ----------
const CALC_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/></svg>';
function header(q) {
  const qs = [0, 1, 2].map(i => `<span class="${i === qi ? 'on' : state.answers[i] ? 'done' : ''}">Q${i + 1} ${state.answers[i] ? tierMark(state.answers[i].ratio) : '○'}</span>`).join('');
  return `<div class="head"><span>Napkin</span><div class="qs">${qs}</div><span>${day < 0 ? bonusLabel(day) : (day === today ? '' : 'Archive · ') + 'No. ' + String(day).padStart(3, '0')}</span></div>`;
}

let raf = 0;
function render(fresh = false) {
  cancelAnimationFrame(raf);
  const qsDay = questionsFor(day);
  document.documentElement.style.setProperty('--c', COLORS[Math.min(qi, 2)]);
  if (qi >= 3) return renderFinal(qsDay);
  const q = qsDay[qi], ans = state.answers[qi];
  return ans ? renderResult(q, ans, fresh) : renderQuestion(q);
}

function renderQuestion(q) {
  app.innerHTML = `<section class="card">${header(q)}
    <div class="qtext ${q.e ? 'has-pic' : ''}">${q.e ? `<div class="polaroid" aria-hidden="true">${BALLPARK_PIC(q.e, 'bp-pic big', q.unit)}</div>` : ''}${q.q}</div>
    <label class="field"><input id="guess" inputmode="decimal" autocomplete="off" placeholder="your guess" aria-label="Your guess"><span class="unit">${q.unit}</span></label>
    <div class="preview" id="preview"></div>
    <div class="row"><button class="calcbtn" id="calcBtn" title="Calculator" aria-label="Calculator">${CALC_ICON}</button><button class="lock" id="lock">LOCK IT IN</button></div>
    <div id="calc"></div></section>`;
  const inp = document.getElementById('guess'), prev = document.getElementById('preview'), lock = document.getElementById('lock');
  const update = () => {
    const raw = inp.value, n = parseGuess(raw);
    if (/^[\d,]+$/.test(raw.replace(/\s/g, '')) && raw.length) {           // live thousands separators
      const digits = raw.replace(/[^\d]/g, ''), pos = raw.length - inp.selectionStart;
      inp.value = Number(digits).toLocaleString('en-US');
      inp.setSelectionRange(inp.value.length - pos, inp.value.length - pos);
    }
    prev.textContent = raw && !/^[\d,]+$/.test(raw.trim()) ? (isFinite(n) ? '= ' + fmt(n) : 'try “3.5 million”, “2k” or “4e6”') : '';
    lock.classList.toggle('ready', isFinite(n) && n > 0);
  };
  inp.addEventListener('input', update);
  inp.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); // otherwise the same key press also clicks the focused Next button and skips the answer
    if (!e.repeat) submit();
  });
  lock.onclick = submit;
  document.getElementById('calcBtn').onclick = () => { calcOpen = !calcOpen; drawCalc(inp, update); };
  if (calcOpen) drawCalc(inp, update);
  inp.focus();
  function submit() {
    const n = parseGuess(inp.value);
    if (!isFinite(n) || n <= 0) { prev.textContent = 'type a number first'; return; }
    const ratio = n / q.a;
    state.answers[qi] = { guess: n, ratio, pts: pointsFor(ratio) };
    save(); calcOpen = false; render(true);
  }
}

function drawCalc(inp, update) {
  const box = document.getElementById('calc');
  if (!calcOpen) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="calc"><input id="expr" placeholder="e.g. 70*60*24" aria-label="Calculator"><div class="keys">${
    ['7', '8', '9', '÷', '(', '4', '5', '6', '×', ')', '1', '2', '3', '−', '^', '0', '.', '=', '+', 'C'].map(k => `<button data-k="${k}">${k}</button>`).join('')
  }<button class="use" data-k="use">use as guess</button></div></div>`;
  const ex = document.getElementById('expr');
  const evalExpr = () => {
    const s = ex.value.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\^/g, '**').replace(/,/g, '');
    if (!/^[\d+\-*/().eE\s]*$/.test(s) || !s.trim()) return NaN;
    try { return Function('"use strict";return (' + s + ')')(); } catch { return NaN; }
  };
  box.querySelectorAll('button').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (k === 'C') ex.value = '';
    else if (k === '=') { const v = evalExpr(); ex.value = isFinite(v) ? String(+v.toPrecision(12)) : 'error'; }
    else if (k === 'use') { const v = evalExpr(); if (isFinite(v)) { inp.value = String(Math.round(v * 100) / 100); update(); calcOpen = false; drawCalc(inp, update); inp.focus(); } }
    else ex.value += k;
  });
  ex.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = evalExpr(); if (isFinite(v)) ex.value = String(+v.toPrecision(12)); } });
  ex.focus();
}

function renderResult(q, ans, fresh) {
  const A = answerOf(q, ans);
  const { v, label } = ratioText(ans.ratio);
  const c = crowd({ ...q, a: A }), mine = Math.abs(Math.log10(ans.ratio));
  const closer = Math.round(100 * c.filter(x => Math.abs(x - Math.log10(A)) > mine).length / c.length);
  const la = Math.log10(A), lo = la - 2, hi = la + 2, bins = new Array(25).fill(0);
  for (const x of c) { const i = Math.floor((x - lo) / (hi - lo) * 25); if (i >= 0 && i < 25) bins[i]++; }
  const max = Math.max(...bins);
  const pos = x => Math.min(99, Math.max(1, (x - lo) / (hi - lo) * 100));
  // when the two tags would overlap, push Answer and You to opposite sides of their lines
  const pa = pos(la), pg = pos(Math.log10(ans.guess)), near = Math.abs(pa - pg) < 14, youRight = pg >= pa;
  const side = r => near ? (r ? ' class="r"' : ' class="l"') : '';
  app.innerHTML = `<section class="card result">${header(q)}
    <p class="asked">${q.q}</p>
    <div class="panels"><div class="panel"><small>YOU GUESSED</small><b>${say(ans.guess)}</b><em>${q.unit}</em></div>
      <div class="panel ans"><small>ANSWER</small><b id="ansNum">${say(A)}</b><em>${q.unit}</em></div></div>
    <div class="verdict"><div><small>YOU LANDED</small><div class="ratio">${v}</div><div class="rlabel">${label}</div>
      <div class="closer">closer than ${closer}% of players · +${ans.pts} pts</div></div>
      <div><small>HOW EVERYONE GUESSED</small><div class="hist">${bins.map((b, i) => `<i style="height:${Math.max(3, b / max * 100)}%;animation-delay:${i * 18}ms"></i>`).join('')}
        <div class="mark answer" id="ansMark" style="left:${pa}%"><span${side(!youRight)}>Answer</span></div><div class="mark" style="left:${pg}%"><span${side(youRight)}>You</span></div></div>
        <div class="axis"><span>${short(10 ** lo)}</span><span>${short(A)}</span><span>${short(10 ** hi)}</span></div><div class="sim">simulated crowd</div></div></div>
    <details><summary>NAPKIN MATH</summary><p>${A === q.a ? '' : `This answer was updated after you played. It is now ${say(q.a)} ${q.unit}. `}${q.n}</p></details>
    <div class="next"><button class="lock ready" id="next">${qi < 2 ? `QUESTION ${qi + 2} →` : 'SEE RESULTS →'}</button></div></section>`;
  const nextBtn = document.getElementById('next');
  nextBtn.onclick = () => { qi++; render(); };
  nextBtn.onkeydown = e => { if (e.key === 'Enter' && e.repeat) e.preventDefault(); }; // a held Enter must not run on
  nextBtn.focus({ preventScroll: true });
  if (fresh) reveal(ans, A, pg, pa, tierOf(ans.ratio));
}

// Count from the guess to the real answer (log scale) while the Answer line slides away from You; then the score lands.
function reveal(ans, A, from, to, tier) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { chime(tier); return; }
  const card = app.querySelector('.card'), num = document.getElementById('ansNum'), mark = document.getElementById('ansMark');
  const l0 = Math.log10(ans.guess), l1 = Math.log10(A), ms = 700 + 350 * Math.min(2, Math.abs(l1 - l0));
  const t0 = performance.now();
  let step = 0;
  card.classList.add('counting');
  const frame = now => {
    const t = Math.min(1, Math.max(0, (now - t0) / ms)), k = 1 - (1 - t) ** 3;
    if (t < 1) {
      num.textContent = say(+(10 ** (l0 + (l1 - l0) * k)).toPrecision(Math.abs(l1 - l0) < 0.1 ? 5 : 3));
      mark.style.left = from + (to - from) * k + '%';
      const s = Math.floor(k * 14);
      if (s > step) { step = s; beep(l1 >= l0 ? 300 + s * 26 : 660 - s * 26, 0.05, 'triangle', 0.05); }
      raf = requestAnimationFrame(frame);
      return;
    }
    num.textContent = say(A); mark.style.left = to + '%';
    card.classList.remove('counting'); card.classList.add('landed');
    chime(tier);
  };
  num.textContent = say(ans.guess); mark.style.left = from + '%';
  raf = requestAnimationFrame(frame);
}

function renderFinal(qsDay) {
  document.documentElement.style.setProperty('--c', '#26282e');
  const total = state.answers.reduce((s, a) => s + a.pts, 0), line = state.answers.map(a => tierMark(a.ratio)).join('');
  if (!state.done) {
    state.done = true; save();
    if (day === today) BP.report('napkin', { score: total, max: 300, label: `${total}/300` });
    const st = store.get('stats', { days: 0, spot: 0, sumLog: 0, n: 0 });
    if (day > 0) st.days++; for (const a of state.answers) { st.n++; st.sumLog += Math.abs(Math.log10(a.ratio)); if (Math.max(a.ratio, 1 / a.ratio) <= 1.1) st.spot++; }
    store.set('stats', st);
  }
  app.innerHTML = `<section class="card final"><div class="head"><span>Napkin</span><span class="tiers">${line}</span><span>${day < 0 ? bonusLabel(day) : 'No. ' + String(day).padStart(3, '0')}</span></div>
    <h2>${total} / 300</h2><div>${total >= 240 ? 'Human calculator.' : total >= 170 ? 'Solid napkin work.' : total >= 100 ? 'In the right ballpark.' : 'Wild guesses — that\'s half the fun.'}</div>
    <div class="rows">${qsDay.map((q, i) => { const a = state.answers[i], t = ratioText(a.ratio); return `<div><span>${tierMark(a.ratio)}</span><span>${q.q}<small>You said <b>${say(a.guess)}</b> · real <b>${say(answerOf(q, a))}</b> ${q.unit}</small></span><b>${t.v}</b></div>`; }).join('')}</div>
    <div class="btns"><button class="solid" id="more">3 MORE QUESTIONS</button><button id="share">COPY RESULT</button><button id="arch">PLAY THE ARCHIVE</button><a href="../../index.html">BALLPARK</a></div></section>`;
  document.getElementById('share').onclick = () => {
    const text = `Napkin ${day < 0 ? bonusLabel(day) : 'No. ' + day} · ${total}/300\n${state.answers.map((a, i) => `Q${i + 1} ${ratioText(a.ratio).v} (${TIER_NAMES[tierOf(a.ratio)]})`).join('\n')}`;
    navigator.clipboard?.writeText(text).then(() => toast('Copied!'), () => toast('Copy failed'));
  };
  document.getElementById('arch').onclick = () => openMenu('archive');
  document.getElementById('more').onclick = () => { const b = store.get('bonusN', 0) + 1; store.set('bonusN', b); openDay(-b); };
}

// ---------- menu ----------
function openMenu(tab = 'archive') {
  const m = document.getElementById('menu');
  const st = store.get('stats', { days: 0, spot: 0, sumLog: 0, n: 0 });
  const body = tab === 'archive'
    ? `<div class="arch">${Array.from({ length: today }, (_, i) => today - i).map(n => {
        const s = load(n), d = BP.dateForDay(n, EPOCH);
        const tot = s.done ? s.answers.reduce((a, x) => a + x.pts, 0) : null;
        return `<button data-n="${n}" class="${n === today ? 'today' : ''}"><b>No. ${n}</b><small>${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${tot == null ? (s.answers.length ? 'in progress' : 'unplayed') : tot + ' pts'}</small></button>`;
      }).join('')}</div>`
    : tab === 'how'
      ? `<p>Each day brings three questions with enormous answers. Nobody knows them exactly — use napkin math: break the question into pieces you can guess, multiply them out, and lock it in.</p><p>You score on how close your <b>ratio</b> is: 1.00× is perfect, 2× (or 0.5×) is off by double. Type numbers like <b>3,500,000</b>, <b>3.5 million</b>, <b>2k</b> or <b>4e6</b>, and use the calculator button.</p><p class="legend"><i class="tier t0"></i> within 10% · <i class="tier t1"></i> within 1.5× · <i class="tier t2"></i> within 3× · <i class="tier t3"></i> within 10× · <i class="tier t4"></i> further.</p>`
      : `<p>Days played: <b>${st.days}</b><br>Spot-ons: <b>${st.spot}</b><br>Average miss: <b>${st.n ? (10 ** (st.sumLog / st.n)).toFixed(2) + '×' : '—'}</b></p>`;
  m.innerHTML = `<div class="box"><div class="tabs">${[['archive', 'Archive'], ['how', 'How to play'], ['stats', 'Stats']].map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}<button data-close style="margin-left:auto" aria-label="Close">×</button></div>${body}</div>`;
  m.hidden = false;
  m.onclick = e => {
    if (e.target === m || e.target.closest('[data-close]')) { m.hidden = true; return; }
    const t = e.target.closest('[data-tab]'); if (t) return openMenu(t.dataset.tab);
    const d = e.target.closest('[data-n]'); if (d) { m.hidden = true; openDay(Number(d.dataset.n)); }
  };
}
document.getElementById('menuBtn').onclick = () => openMenu('archive');

function openDay(n) {
  day = n; state = load(n);
  qi = state.done ? 3 : state.answers.length;
  render();
  scrollTo(0, 0);
}
function toast(t) { const el = document.getElementById('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { el.hidden = true; }, 1600); }

const params = new URLSearchParams(location.search);
openDay(Number(params.get('day')) || today);
if (!store.get('seenHelp', false)) { store.set('seenHelp', true); openMenu('how'); }
