// Adds the BREACH card to the hub and bumps the game count (20 -> 21). Idempotent.
const fs = require('fs');
const R = 'D:/Claude Work/ballpark/';
let hub = fs.readFileSync(R + 'hub.js', 'utf8');
if (!hub.includes("id: 'breach'")) {
  const entry = `  {
    id: 'breach', name: 'BREACH', path: 'games/breach/', insp: 'original 3D armour sandbox',
    blurb: 'Stack armour plates or load a real target, from a car door to a tank, and fire anything from a dart to a 120 mm rod, at any speed you like. Watch it in 3D slow motion.',
    bg: 'linear-gradient(160deg,#2b2520 0%,#121418 70%)', accent: '#ff7a1a', onAccent: '#2a1200', glow: 'rgba(255,122,26,.3)',
    art: \`<svg viewBox="0 0 110 80" aria-hidden="true"><rect x="0" y="70" width="110" height="10" fill="#3a332c"/>
      <rect x="76" y="24" width="29" height="40" fill="none" stroke="#ffd23f" stroke-width="1.4" stroke-dasharray="3 2.5"/>
      <rect x="58" y="10" width="9" height="60" fill="#8a96a3" stroke="#4d5763" stroke-width="1.4"/><path d="M62.5 41 l-5 -10 M62.5 41 l-6 8 M62.5 41 l4 -11 M62.5 41 l5 9" stroke="#3a424c" stroke-width="1.2"/>
      <path d="M2 41 H32" stroke="#ff7a1a" stroke-width="1.6" stroke-dasharray="4 3" opacity=".85"/>
      <path d="M28 37 H45 Q53 37 57 41 Q53 45 45 45 H28 Z" fill="#c9823f" stroke="#5a2f0e" stroke-width="1.2"/>
      <g fill="#ffb36b"><path d="M68 39 l15 -7 l-2 5 z"/><path d="M68 42 l18 2 l-3 3 z"/><path d="M68 41 l12 10 l-4 1 z"/><circle cx="90" cy="33" r="1.7"/><circle cx="95" cy="45" r="1.5"/><circle cx="87" cy="54" r="1.6"/></g></svg>\`,
  },
`;
  const m = /\r?\n\];\r?\n/.exec(hub); // hub.js may be checked out with CRLF (core.autocrlf)
  if (!m) throw new Error('GAMES end not found');
  const eol = m[0].startsWith('\r') ? '\r\n' : '\n';
  const end = m.index + (eol.length);
  hub = hub.slice(0, end) + entry.replace(/\n/g, eol) + hub.slice(end);
  fs.writeFileSync(R + 'hub.js', hub);
  console.log('hub.js: added BREACH');
} else console.log('hub.js: already has BREACH');
let ix = fs.readFileSync(R + 'index.html', 'utf8');
const before = ix;
ix = ix.replace('BALLPARK — twenty free browser games:', 'BALLPARK — twenty-one free browser games:')
  .replace('one-putt mini golf and more.', 'one-putt mini golf, bullets versus armour and more.')
  .replace('twenty free games · daily puzzles', 'twenty-one free games · daily puzzles')
  .replace('<b id="todayCount">0 / 20</b>', '<b id="todayCount">0 / 21</b>');
if (ix !== before) { fs.writeFileSync(R + 'index.html', ix); console.log('index.html: counts bumped'); } else console.log('index.html: no change (already bumped or text differs)');
