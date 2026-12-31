// ODD HUE — find the block with a different shade. Classic (one mistake ends it), Rush (60 s, growing grid), Daily (seeded),
// Shades (sort a strip of tiles into a smooth fade against the clock).
const $ = s => document.querySelector(s);
const BP = window.Ballpark;
const store = BP ? BP.store('oddhue') : { get: (k, f) => f, set: () => {} };

const grid = $('#grid');
const strip = $('#strip');
let mode = 'classic', score = 0, running = false, rand = Math.random, oddIndex = 0;
let clockLeft = 60, clockTimer = null, lastT = 0;
let cur = null, finest = null; // this round's colours; the smallest shade gap found this run
const best = store.get('best', { classic: 0, rush: 0, daily: 0, shades: 0 });
const dailyStreak = store.get('dailyStreak', { lastDay: null, streak: 0 });

// every official Daily score by date, for the week strip (older saves only knew the latest one)
const dailyLog = store.get('dailyLog', {});
{ const d = store.get('daily', null); if (d && !(d.date in dailyLog)) dailyLog[d.date] = d.score; }
let runDay = ''; // the day this Daily run belongs to, even if it ends after midnight

const today = () => (BP ? BP.today() : new Date().toISOString().slice(0, 10));
function isConsecutive(lastDay, currentDay) {
  if (!lastDay) return false;
  const last = new Date(lastDay + 'T00:00:00Z');
  const current = new Date(currentDay + 'T00:00:00Z');
  const diffMs = current.getTime() - last.getTime();
  return diffMs === 24 * 60 * 60 * 1000; // exactly 1 day before
}

// ---------- sound ----------
let ac = null, muted = store.get('muted', false);
function beep(freq, dur = 0.09, type = 'sine', vol = 0.12, delay = 0) {
  if (muted) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* no audio */ }
}

const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function showMute() {
  const b = $('#mute');
  b.innerHTML = muted ? ICON_OFF : ICON_ON;
  b.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
}
function toggleMute() { muted = !muted; store.set('muted', muted); showMute(); toast(muted ? 'Sound off' : 'Sound on'); }
$('#mute').addEventListener('click', toggleMute);
showMute();

// colour is painted as pixels, not written into the page, so inspect element can't reveal any answer
function paint(colour) {
  const c = document.createElement('canvas'); c.width = c.height = 4;
  const g = c.getContext('2d'); g.fillStyle = colour; g.fillRect(0, 0, 4, 4);
  return c;
}
function tint(h, s) {
  document.body.style.backgroundColor = `hsl(${h} 26% 8%)`;
  document.documentElement.style.setProperty('--accent', `hsl(${h} ${Math.max(55, s)}% 74%)`);
}

// ---------- difficulty ----------
const layout = () => (mode === 'rush' ? Math.min(7, 2 + Math.floor(score / 4)) : 0); // 0 = classic 3x2
function delta() {
  return mode === 'rush' ? Math.max(3, 20 * Math.pow(0.95, score)) : Math.max(1.4, 24 * Math.pow(0.92, score));
}

function newRound() {
  const n = layout();
  const cols = n || 3, rows = n || 2, count = cols * rows;
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  grid.classList.toggle('square', !!n);
  const h = Math.floor(rand() * 360);
  const s = 35 + Math.floor(rand() * 50);
  const l = 32 + Math.floor(rand() * 36);
  const d = delta() * (rand() < 0.5 ? -1 : 1);
  const l2 = Math.min(92, Math.max(8, l + d));
  oddIndex = Math.floor(rand() * count);
  cur = { a: `hsl(${h} ${s}% ${l}%)`, b: `hsl(${h} ${s}% ${l2}%)`, gap: Math.abs(l2 - l), dir: l2 > l ? 'lighter' : 'darker' };
  tint(h, s);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const b = document.createElement('button');
    b.append(paint(`hsl(${h} ${s}% ${i === oddIndex ? l2 : l}%)`));
    b.setAttribute('aria-label', `Block ${i + 1}`);
    b.dataset.i = i;
    frag.append(b);
  }
  const focused = [...grid.children].indexOf(document.activeElement); // keep a keyboard player's place
  grid.replaceChildren(frag);
  if (focused >= 0) grid.children[Math.min(focused, count - 1)].focus({ preventScroll: true });
  grid.classList.remove('pop'); void grid.offsetWidth; grid.classList.add('pop');
}

// ---------- SHADES: sort the strip into a smooth fade ----------
// `tiles` lives only in this module: each entry's rank (its correct slot) never touches the DOM.
let tiles = [], sel = -1, locked = false, drag = null, solveTimer = null;
const SHADES_START = 40;
const stripSize = () => Math.min(8, 5 + Math.floor(score / 3));
const stripBonus = n => n + 1; // seconds added for sorting a strip of n tiles

function shuffledMiddle(n) {
  const mids = Array.from({ length: n - 2 }, (_, i) => i + 1);
  do {
    for (let i = mids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mids[i], mids[j]] = [mids[j], mids[i]]; }
  } while (mids.every((r, i) => r === i + 1) || (n > 5 && mids.filter((r, i) => r === i + 1).length > 1));
  return [0, ...mids, n - 1];
}

function newStrip() {
  const n = stripSize();
  const lSpan = Math.max(15, 46 - score * 2.2);               // lightness range across the strip
  const hSpan = Math.max(8, 60 - score * 4) * (Math.random() < 0.5 ? -1 : 1); // hue drift across the strip
  const h = Math.floor(Math.random() * 360), s = 45 + Math.floor(Math.random() * 35);
  const l0 = 20 + Math.random() * (80 - lSpan - 20);
  const up = Math.random() < 0.5;
  const colour = r => { const t = r / (n - 1); return `hsl(${((h + hSpan * t) % 360 + 360) % 360} ${s}% ${l0 + lSpan * (up ? t : 1 - t)}%)`; };
  cur = { a: colour(0), b: colour(1), gap: lSpan / (n - 1) };
  tint(h, s);
  sel = -1;
  tiles = shuffledMiddle(n).map(rank => {
    const b = document.createElement('button');
    b.append(paint(colour(rank)));
    if (rank === 0 || rank === n - 1) b.classList.add('pin');
    return { el: b, rank };
  });
  strip.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
  strip.classList.remove('solved', 'reveal');
  renderStrip();
  strip.classList.remove('pop'); void strip.offsetWidth; strip.classList.add('pop');
}

function renderStrip() {
  strip.replaceChildren(...tiles.map(t => t.el));
  tiles.forEach((t, i) => {
    t.el.classList.toggle('sel', i === sel);
    t.el.setAttribute('aria-label', t.el.classList.contains('pin') ? `Tile ${i + 1}, fixed end` : `Tile ${i + 1}`);
  });
}

// animate any reorder: remember where every tile is on screen, apply the change, then slide them from there
function flip(change) {
  const before = new Map(tiles.map(t => [t.el, t.el.getBoundingClientRect().left]));
  change();
  strip.classList.add('instant');
  tiles.forEach(t => { t.el.style.transform = ''; });
  renderStrip();
  tiles.forEach(t => {
    const dx = before.get(t.el) - t.el.getBoundingClientRect().left;
    if (Math.abs(dx) > 0.5) t.el.style.transform = `translateX(${dx}px)`;
  });
  void strip.offsetWidth;
  strip.classList.remove('instant');
  tiles.forEach(t => { t.el.style.transform = ''; });
}

function tapTile(pos) {
  if (!running || locked || mode !== 'shades' || !tiles[pos]) return;
  if (pos === 0 || pos === tiles.length - 1) { toast('The two ends are fixed'); return; }
  if (sel === -1) { sel = pos; beep(520, 0.05, 'triangle', 0.06); renderStrip(); return; }
  if (sel === pos) { sel = -1; renderStrip(); return; }
  const a = sel; sel = -1;
  flip(() => { [tiles[a], tiles[pos]] = [tiles[pos], tiles[a]]; });
  afterMove();
}

function afterMove() {
  beep(330, 0.05, 'triangle', 0.06);
  if (!tiles.every((t, i) => t.rank === i)) return;
  locked = true;
  score++;
  spotted();
  const bonus = stripBonus(tiles.length);
  clockLeft += bonus;
  $('#msg').textContent = `Smooth! +${bonus}s`;
  strip.classList.add('solved');
  [523, 659, 784].forEach((f, i) => beep(f, 0.14, 'triangle', 0.08, i * 0.07));
  clearTimeout(solveTimer);
  solveTimer = setTimeout(() => {
    locked = false;
    if (!running || mode !== 'shades') return;
    $('#msg').textContent = 'Drag tiles into a smooth fade. The dotted ends stay put.';
    newStrip();
  }, 750);
}

strip.addEventListener('pointerdown', e => {
  const b = e.target.closest('button');
  if (!b || !running || locked || drag) return;
  const from = tiles.findIndex(t => t.el === b);
  if (from < 0) return;
  e.preventDefault();
  if (from === 0 || from === tiles.length - 1) { toast('The two ends are fixed'); return; }
  const r0 = tiles[0].el.getBoundingClientRect(), r1 = tiles[1].el.getBoundingClientRect();
  drag = { from, to: from, x0: e.clientX, id: e.pointerId, moved: false, step: r1.left - r0.left, el: b };
  try { b.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
});
strip.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0;
  if (!drag.moved) {
    if (Math.abs(dx) < 7) return;
    drag.moved = true; drag.el.classList.add('dragging');
    if (sel !== -1) { sel = -1; renderStrip(); }
  }
  const n = tiles.length;
  const cdx = Math.max((1 - drag.from) * drag.step, Math.min((n - 2 - drag.from) * drag.step, dx));
  drag.el.style.transform = `translateX(${cdx}px) scale(1.05)`;
  const to = drag.from + Math.round(cdx / drag.step);
  if (to === drag.to) return;
  drag.to = to;
  beep(260 + to * 30, 0.03, 'sine', 0.04);
  tiles.forEach((t, i) => {
    if (i === drag.from) return;
    let s = 0;
    if (drag.from < to && i > drag.from && i <= to) s = -1;
    else if (drag.from > to && i < drag.from && i >= to) s = 1;
    t.el.style.transform = s ? `translateX(${s * drag.step}px)` : '';
  });
});
function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  d.el.classList.remove('dragging');
  if (!d.moved) { if (!cancelled) tapTile(d.from); return; }
  const to = cancelled ? d.from : d.to;
  flip(() => { const [t] = tiles.splice(d.from, 1); tiles.splice(to, 0, t); });
  if (to !== d.from) afterMove();
}
strip.addEventListener('pointerup', e => endDrag(e, false));
strip.addEventListener('pointercancel', e => endDrag(e, true));
// keyboard: Enter/Space on a focused tile acts like a tap (pointer taps are handled above, so skip real clicks)
strip.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || e.detail !== 0) return;
  tapTile(tiles.findIndex(t => t.el === b));
});

// ---------- flow ----------
function start(m) {
  if (!['classic', 'rush', 'daily', 'shades'].includes(m)) m = 'classic';
  mode = m;
  document.querySelectorAll('.modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  score = 0; running = true; locked = false; drag = null; sel = -1; finest = null;
  clearTimeout(solveTimer);
  $('#score').textContent = '0';
  $('#best').textContent = best[m] || 0;
  showStreak();
  document.querySelector('.lost')?.remove();
  $('#over').hidden = true;
  $('.sub').textContent = m === 'shades' ? 'Sort the shades into a smooth fade.' : 'Find the block with a different shade or brightness.';
  grid.hidden = m === 'shades';
  strip.hidden = m !== 'shades';
  const daily = store.get('daily', null);
  let resume = 0;
  if (m === 'daily') {
    runDay = today();
    const open = store.get('dailyRun', null);
    if (open && open.date === runDay && !(daily && daily.date === runDay)) resume = open.score;
    rand = BP ? BP.rng('oddhue:' + runDay + ':' + BP.deviceSeed()) : Math.random;
    $('#msg').textContent = daily && daily.date === today() ? `Today's official score: ${daily.score}. This run is practice.` : resume ? `Picking up today's run at ${resume}.` : "Today's daily colours. Only your first run counts.";
  } else {
    rand = Math.random;
    $('#msg').textContent = m === 'rush' ? '60 seconds. Go!' : m === 'shades' ? 'Drag tiles into a smooth fade. The dotted ends stay put.' : "Tap the block that's different.";
  }
  clearInterval(clockTimer);
  $('#hudMid').hidden = m !== 'rush' && m !== 'shades';
  if (m === 'rush' || m === 'shades') {
    clockLeft = m === 'rush' ? 60 : SHADES_START; lastT = performance.now();
    clockTimer = setInterval(tickClock, 100);
    tickClock();
  }
  // an unfinished Daily carries on where it stopped: replay the seeded rounds already solved
  for (let i = 0; i < resume; i++) { newRound(); score++; keepFinest(); }
  $('#score').textContent = score;
  if (m === 'shades') newStrip(); else newRound();
  showWeek();
}

function showStreak() {
  const el = $('#bestStreak');
  const alive = dailyStreak.lastDay === today() || isConsecutive(dailyStreak.lastDay, today());
  el.hidden = !(mode === 'daily' && dailyStreak.streak > 1 && alive);
  el.textContent = `${dailyStreak.streak}-day streak`;
}

// ---------- the last seven Dailies ----------
function showWeek() {
  const box = $('#week');
  box.hidden = mode !== 'daily';
  if (box.hidden) return;
  const base = new Date(runDay + 'T00:00:00Z').getTime();
  const days = Array.from({ length: 7 }, (_, i) => new Date(base - (6 - i) * 864e5).toISOString().slice(0, 10));
  const top = Math.max(1, ...days.map(d => dailyLog[d] || 0));
  $('#weekBars').replaceChildren(...days.map(d => {
    const has = d in dailyLog, el = document.createElement('div'), bar = document.createElement('i');
    const num = document.createElement('b'), name = document.createElement('span');
    el.className = 'day' + (d === runDay ? ' now' : '') + (has ? '' : ' none');
    num.textContent = has ? dailyLog[d] : '';
    bar.style.height = has ? 4 + Math.round(40 * dailyLog[d] / top) + 'px' : '4px';
    name.textContent = new Date(d + 'T00:00:00Z').toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' });
    el.setAttribute('role', 'listitem');
    el.setAttribute('aria-label', `${d}: ${has ? dailyLog[d] : 'not played'}`);
    el.append(num, bar, name);
    return el;
  }));
}

function tickClock() {
  const now = performance.now();
  clockLeft -= (now - lastT) / 1000; lastT = now;
  const t = $('#hudMid');
  t.textContent = Math.max(0, clockLeft).toFixed(1);
  t.classList.toggle('low', clockLeft < 10);
  if (clockLeft <= 0) end(null);
}

grid.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || !running || mode === 'shades') return;
  const i = Number(b.dataset.i);
  if (i === oddIndex) {
    score++;
    spotted();
    if (mode === 'daily') { const d = store.get('daily', null); if (!d || d.date !== runDay) store.set('dailyRun', { date: runDay, score }); }
    ring(b);
    beep(420 + Math.min(score, 40) * 18, 0.08, 'triangle');
    newRound();
  } else if (mode === 'rush') {
    clockLeft -= 3;
    penalty();
    beep(140, 0.15, 'square', 0.08);
    grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake');
  } else {
    b.classList.add('wrong');
    end(i);
  }
});

// a correct find: bump the score and remember the finest gap seen
function spotted() {
  const el = $('#score');
  el.textContent = score;
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  keepFinest();
}
function keepFinest() { if (cur && (!finest || cur.gap < finest.gap)) finest = { ...cur }; }
// Rush: the three lost seconds drop off the clock
function penalty() {
  const el = document.createElement('span');
  el.className = 'lost'; el.textContent = '-3s';
  $('.board-card').append(el);
  setTimeout(() => el.remove(), 700);
}
// a ring that grows and fades where the right block was, so a find feels like a hit even though the grid refreshes at once
function ring(btn) {
  const card = $('.board-card'), r = btn.getBoundingClientRect(), c = card.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'ring';
  Object.assign(el.style, { left: r.left - c.left + 'px', top: r.top - c.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  card.append(el);
  setTimeout(() => el.remove(), 420);
}
const RANKS = [[12, 'Warming up'], [7, 'Good eye'], [4, 'Sharp eye'], [2.5, 'Hawk eye'], [0, 'Pixel perfect']];
const rankOf = gap => RANKS.find(([min]) => gap >= min)[1];
const gapText = g => (g < 10 ? g.toFixed(1) : Math.round(g)) + '%';
function swatch(id, col) { const g = $(id).getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 4, 4); }
function showEye(missed) {
  // the pair that ended the run, edge to edge, where the difference is far easier to see
  $('#miss').hidden = !missed;
  if (missed) {
    swatch('#missA', missed.a); swatch('#missB', missed.b);
    $('#missGap').textContent = `The odd block was ${gapText(missed.gap)} ${missed.dir}`;
  }
  $('#eye').hidden = !finest;
  if (!finest) return;
  swatch('#eyeA', finest.a); swatch('#eyeB', finest.b);
  $('#eyeRank').textContent = rankOf(finest.gap);
  $('#eyeGap').textContent = (mode === 'shades' ? 'Finest step you sorted: ' : 'Smallest gap you spotted: ') + gapText(finest.gap);
}

function end(wrongIndex) {
  running = false;
  clearInterval(clockTimer);
  clearTimeout(solveTimer);
  if (mode === 'shades') {
    if (drag) { drag.el.classList.remove('dragging'); drag = null; }
    sel = -1;
    // show the correct order of the strip that was left unfinished
    if (!locked) flip(() => { tiles.sort((a, b) => a.rank - b.rank); });
    locked = false;
    strip.classList.add('reveal');
    beep(196, 0.25, 'triangle', 0.08);
  } else {
    grid.querySelectorAll('button')[oddIndex]?.classList.add('right');
    if (wrongIndex != null) beep(110, 0.3, 'sawtooth', 0.07);
  }
  const isBest = score > (best[mode] || 0);
  if (isBest) { best[mode] = score; store.set('best', best); $('#best').textContent = score; }
  let note = isBest && score > 0 ? 'New high score!' : `Best: ${best[mode] || 0}`;
  if (mode === 'daily') {
    const daily = store.get('daily', null);
    if (!daily || daily.date !== runDay) {
      store.set('daily', { date: runDay, score });
      store.set('dailyRun', null);
      dailyLog[runDay] = score;
      for (const d of Object.keys(dailyLog).sort().slice(0, -60)) delete dailyLog[d];
      store.set('dailyLog', dailyLog);
      showWeek();
      if (isConsecutive(dailyStreak.lastDay, runDay)) {
        dailyStreak.streak++;
      } else {
        dailyStreak.streak = 1;
      }
      dailyStreak.lastDay = runDay;
      store.set('dailyStreak', dailyStreak);
      showStreak();
      if (runDay === today()) BP?.report('oddhue', { score, label: `${score} in a row` });
      let streakText = '';
      if (dailyStreak.streak > 1) {
        streakText = ` · ${dailyStreak.streak}-day streak!`;
      }
      note = `Daily score locked in: ${score}${streakText} Come back tomorrow for new colours.`;
    } else note = `Practice run. Today's official score: ${daily.score}.`;
  }
  $('#overTitle').textContent =
    mode === 'shades' ? `Time! ${score} ${score === 1 ? 'strip' : 'strips'} sorted.`
    : mode === 'rush' ? (clockLeft <= 0 ? `Time! You found ${score}.` : `${score} found`)
    : `Game over — ${score} in a row`;
  $('#overText').textContent = note;
  showEye(wrongIndex == null ? null : cur);
  $('#over').hidden = false;
  $('#msg').textContent = mode === 'shades' ? 'This is how the last strip fades.' : wrongIndex == null ? '' : 'The odd one is outlined in green.';
}

$('#again').addEventListener('click', () => start(mode));
$('#share').addEventListener('click', () => {
  const label = mode === 'daily' ? `Daily ${runDay}` : mode === 'rush' ? 'Rush 60s' : mode === 'shades' ? 'Shades (strips sorted)' : 'Classic';
  const eye = finest ? ` · ${rankOf(finest.gap)} (${gapText(finest.gap)} gap)` : '';
  const text = `Odd Hue · ${label}: ${score}${eye}\nBALLPARK`;
  navigator.clipboard?.writeText(text).then(() => toast('Copied!'), () => toast(text));
});
document.querySelectorAll('.modes button').forEach(b => b.addEventListener('click', () => start(b.dataset.mode)));

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Enter') {
    if (e.repeat) return e.preventDefault(); // a held Enter must not run past the result
    if (running || e.target.closest?.('.over, .modes, .mute, a')) return; // let a focused button do its own job
    e.preventDefault();
    return start(mode);
  }
  if (e.repeat) return;
  const n = Number(e.key);
  if (running && n >= 1 && n <= 9) {
    if (mode === 'shades') tapTile(n - 1);
    else grid.querySelectorAll('button')[n - 1]?.click();
  }
  if (e.key === 'm') toggleMute();
});

function toast(t) {
  const el = $('#toast');
  el.textContent = t; el.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { el.hidden = true; }, 1800);
}

start(new URLSearchParams(location.search).get('mode') || 'classic');
