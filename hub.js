// BALLPARK hub: game cards with today's status pulled from what each game reported.
import { pixelText } from './games/krilldive/js/font.js';

const GAMES = [
  {
    id: 'krilldive', name: 'KRILLDIVE', path: 'games/krilldive/', insp: 'inspired by Krillion',
    blurb: 'Name the rarest answer you can. Obvious ones float — rare ones sink to the trench.',
    bg: 'linear-gradient(160deg,#1c4a75 0%,#0b1d31 55%,#050b14 100%)', accent: '#ff4f8b', glow: 'rgba(70,211,240,.35)',
    art: '<img src="games/krilldive/assets/icon-256.png" alt="">',
  },
  {
    id: 'jarful', name: 'JARFUL', path: 'games/jarful/', insp: 'inspired by Amountle',
    blurb: 'Things pour into a jar. You get fifteen seconds to say how many.',
    bg: 'linear-gradient(160deg,#1a1430 0%,#0b0a12 70%)', accent: '#a78bfa', glow: 'rgba(167,139,250,.4)',
    art: `<svg viewBox="0 0 90 90" aria-hidden="true"><defs><radialGradient id="b1" cx=".35" cy=".35"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#b9a5ff"/></radialGradient><radialGradient id="b2" cx=".35" cy=".35"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ff9ad5"/></radialGradient></defs>
      <path d="M22 18h46l-4 64H26z" fill="rgba(255,255,255,.06)" stroke="#d9ccff" stroke-width="2.5"/><ellipse cx="45" cy="18" rx="23" ry="5" fill="none" stroke="#d9ccff" stroke-width="2.5"/>
      ${[[34,72],[46,73],[57,71],[40,62],[52,62],[30,62],[60,61],[35,52],[47,52],[57,51],[42,42],[53,40],[45,22]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="6" fill="url(#${i%3?'b1':'b2'})"/>`).join('')}</svg>`,
  },
  {
    id: 'napkin', name: 'NAPKIN', path: 'games/napkin/', insp: 'inspired by Fermi.gg',
    blurb: 'Three huge estimates a day. How many, how far, how heavy? Napkin math only.',
    bg: 'linear-gradient(160deg,#f0533f 0%,#c8392a 100%)', accent: '#fff3c4', onAccent: '#7a1d12', glow: 'rgba(255,255,255,.25)',
    art: `<svg viewBox="0 0 100 80" aria-hidden="true"><path d="M10 14 L84 8 L90 66 L16 72 Z" fill="#fbf7ee"/><path d="M10 14 L84 8 L90 66 L16 72 Z" fill="none" stroke="#e7dfcf" stroke-width="2"/>
      <g stroke="#2b2b2b" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M24 30 h14 M31 23 v14"/><path d="M46 30 l8 0"/><path d="M60 24 l8 12 M68 24 l-8 12"/><path d="M24 52 q6 -8 12 0 t12 0"/><path d="M56 50 h22"/><path d="M58 58 h18"/></g>
      <path d="M70 70 L92 20 L97 23 L75 73 Z" fill="#ffc94a"/><path d="M70 70 l-2 7 l7 -4 z" fill="#2b2b2b"/></svg>`,
  },
  {
    id: 'oddhue', name: 'ODD HUE', path: 'games/oddhue/', insp: 'inspired by the HSL Color Game',
    blurb: 'Six blocks, one is a shade off. Find it — they get closer every time.',
    bg: 'linear-gradient(160deg,#ffffff 0%,#eceaf8 100%)', fg: '#16161d', accent: '#5b5bd6', glow: 'rgba(91,91,214,.18)',
    art: `<svg viewBox="0 0 96 66" aria-hidden="true">${[0,1,2,3,4,5].map(i=>`<rect x="${4+(i%3)*31}" y="${4+Math.floor(i/3)*31}" width="27" height="27" rx="5" fill="${i===4?'#7474ea':'#5b5bd6'}"/>`).join('')}</svg>`,
  },
  {
    id: 'toscale', name: 'TO SCALE', path: 'games/toscale/', insp: 'inspired by Size It Up',
    blurb: 'Stretch the silhouette to its real size. Is a toucan bigger than a tennis racket?',
    bg: 'linear-gradient(160deg,#16213f 0%,#0b1020 70%)', accent: '#e5212e', glow: 'rgba(106,168,255,.3)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><line x1="2" y1="76" x2="108" y2="76" stroke="#3f5aa0" stroke-width="2"/>
      <path d="M8 76 l4-16 q2-8 9-9 l8-1 q5 0 6 5 l2 21z" fill="#6aa8ff"/><circle cx="31" cy="44" r="5" fill="#6aa8ff"/>
      <path d="M52 76 v-10 q0-14 10-22 q8-8 18-9 q12 0 18 10 q4 7 2 14 v17 h-6 v-12 h-28 v12z" fill="#e5212e"/><path d="M96 26 l8-8 M98 18 h6 v6" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'circle', name: 'CIRCLE UP', path: 'games/circle/', insp: 'inspired by neal.fun',
    blurb: 'Draw a perfect circle around the dot. Freehand. How round can you go?',
    bg: 'linear-gradient(160deg,#151922 0%,#0b0d12 100%)', accent: '#34d399', glow: 'rgba(52,211,153,.3)',
    art: `<svg viewBox="0 0 90 90" aria-hidden="true"><path d="M45 12 C66 12 79 27 78 46 C77 66 62 79 44 78 C25 77 12 63 13 44 C14 26 27 13 47 13" fill="none" stroke="url(#cg1)" stroke-width="6" stroke-linecap="round"/><defs><linearGradient id="cg1" x1="0" x2="1"><stop offset="0" stop-color="#34d399"/><stop offset=".6" stop-color="#fde047"/><stop offset="1" stop-color="#f87171"/></linearGradient></defs><circle cx="45" cy="45" r="3.5" fill="#fff"/></svg>`,
  },
  {
    id: 'spender', name: 'BIG SPENDER', path: 'games/spender/', insp: 'inspired by neal.fun',
    blurb: 'You just inherited $100 billion. Spend every cent — yachts, tanks, football clubs.',
    bg: 'linear-gradient(160deg,#22c55e 0%,#15803d 100%)', accent: '#fff', onAccent: '#15803d', glow: 'rgba(255,255,255,.25)',
    art: `<svg viewBox="0 0 100 80" aria-hidden="true"><rect x="10" y="22" width="70" height="40" rx="6" fill="#d9f99d" transform="rotate(-8 45 42)"/><rect x="18" y="18" width="70" height="40" rx="6" fill="#ecfccb" stroke="#166534" stroke-width="2"/><circle cx="53" cy="38" r="11" fill="none" stroke="#166534" stroke-width="2.5"/><text x="53" y="44" font-size="16" font-weight="800" text-anchor="middle" fill="#166534" font-family="Arial">$</text></svg>`,
  },
  {
    id: 'password', name: 'PASSWORD PANIC', path: 'games/password/', insp: 'inspired by neal.fun',
    blurb: 'Pick a password. Then a planet. Then a leap year. Then a fish. It never ends.',
    bg: 'linear-gradient(160deg,#fbfaf6 0%,#ece9df 100%)', fg: '#1b1b1f', accent: '#e5484d', glow: 'rgba(229,72,77,.15)',
    art: `<svg viewBox="0 0 100 80" aria-hidden="true"><rect x="8" y="26" width="84" height="30" rx="8" fill="#fff" stroke="#1b1b1f" stroke-width="3"/><text x="15" y="46.5" font-size="13" font-weight="700" fill="#1b1b1f" font-family="Consolas,monospace">May#</text><g fill="#f59e0b"><ellipse cx="52" cy="41.5" rx="6" ry="4"/><path d="M57 41.5 l4.5 -4 v8 z"/></g><circle cx="49" cy="40.5" r="1" fill="#1b1b1f"/><text x="64" y="46.5" font-size="13" font-weight="700" fill="#1b1b1f" font-family="Consolas,monospace">144</text><rect x="20" y="62" width="60" height="10" rx="3" fill="#e5484d"/><rect x="20" y="10" width="60" height="10" rx="3" fill="#30a46c"/></svg>`,
  },
  {
    id: 'fuse', name: 'FUSE', path: 'games/fuse/', insp: 'inspired by Infinite Craft',
    blurb: 'Water + Fire = Steam. Start with four elements and fuse your way to thousands of things.',
    bg: 'linear-gradient(160deg,#ffffff 0%,#eef0ff 100%)', fg: '#1d1d22', accent: '#6366f1', glow: 'rgba(99,102,241,.18)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><rect x="4" y="12" width="44" height="22" rx="6" fill="#fff" stroke="#c9c9d3"/><path d="M16 16.5 q-5 6.5 -5 9.5 a5 5 0 0 0 10 0 q0 -3 -5 -9.5z" fill="#3b82f6"/><text x="24" y="28" font-size="10" font-weight="700" font-family="Segoe UI,sans-serif" fill="#1d1d22">Water</text>
      <rect x="60" y="12" width="40" height="22" rx="6" fill="#fff" stroke="#c9c9d3"/><path d="M71 31 a5 5 0 0 1 -5 -5 c0 -4 4 -5 3 -9.5 c4 2 7 5.5 7 9.5 a5 5 0 0 1 -5 5z" fill="#f97316"/><path d="M71 31 a2.5 2.5 0 0 1 -2.5 -2.5 c0 -2 2 -2.5 2 -4.5 c2 1 3 2.6 3 4.5 a2.5 2.5 0 0 1 -2.5 2.5z" fill="#fde047"/><text x="79" y="28" font-size="10" font-weight="700" font-family="Segoe UI,sans-serif" fill="#1d1d22">Fire</text>
      <rect x="28" y="48" width="52" height="24" rx="6" fill="#eef0ff" stroke="#6366f1" stroke-width="2"/><g stroke="#94a3b8" stroke-width="2" fill="none" stroke-linecap="round"><path d="M34 56 h7 a2.5 2.5 0 1 0 -2.5 -2.5"/><path d="M34 60 h10"/><path d="M34 64 h6 a2.5 2.5 0 1 1 -2.5 2.5"/></g><text x="49" y="65" font-size="10" font-weight="700" font-family="Segoe UI,sans-serif" fill="#1d1d22">Steam</text></svg>`,
  },
  {
    id: 'auction', name: 'GOING ONCE', path: 'games/auction/', insp: 'inspired by neal.fun',
    blurb: 'Ruby slippers, a T. rex, Lennon\'s tooth. Guess what famous lots really sold for.',
    bg: 'linear-gradient(160deg,#f5efe3 0%,#e7dcc4 100%)', fg: '#2a2118', accent: '#2a2118', onAccent: '#f5d77e', glow: 'rgba(201,162,74,.3)',
    art: `<svg viewBox="0 0 100 80" aria-hidden="true"><rect x="22" y="6" width="56" height="56" rx="3" fill="url(#gf)"/><rect x="29" y="13" width="42" height="42" fill="#fffdf7"/><path d="M35 27 q3 12 13 14 l14 3 q5 1 5 5 v1 H50 q-7 0 -11 -6 l-1.5 9 h-3 z" fill="#b91c1c"/><path d="M38 30 q2 7 8 9" stroke="#fca5a5" stroke-width="1.5" fill="none"/><defs><linearGradient id="gf" x1="0" x2="1"><stop offset="0" stop-color="#c9a24a"/><stop offset=".5" stop-color="#f5d77e"/><stop offset="1" stop-color="#b8892c"/></linearGradient></defs><g transform="rotate(-35 89 66)"><rect x="81" y="56" width="17" height="8" rx="2" fill="#6b4423"/><rect x="88" y="64" width="3" height="15" rx="1" fill="#8b5a2b"/></g></svg>`,
  },
  {
    id: 'lifelist', name: 'BEEN THERE', path: 'games/lifelist/', insp: 'inspired by neal.fun',
    blurb: '200 things to do in a lifetime. Tick off the ones you\'ve done and see what you\'re missing.',
    bg: 'linear-gradient(160deg,#fff7ed 0%,#ffedd5 100%)', fg: '#3b2a1a', accent: '#f97316', glow: 'rgba(249,115,22,.2)',
    art: `<svg viewBox="0 0 90 80" aria-hidden="true">${[0, 1, 2].map(i => `<rect x="10" y="${10 + i * 22}" width="16" height="16" rx="4" fill="${i < 2 ? '#f97316' : '#fff'}" stroke="#f97316" stroke-width="2"/>${i < 2 ? `<path d="M13 ${18 + i * 22} l4 4 l7 -8" stroke="#fff" stroke-width="2.5" fill="none"/>` : ''}<rect x="34" y="${14 + i * 22}" width="${44 - i * 8}" height="8" rx="4" fill="#fdba74"/>`).join('')}</svg>`,
  },
  {
    id: 'trolley', name: 'TROLLEY TROUBLE', path: 'games/trolley/', insp: 'inspired by neal.fun',
    blurb: 'Pull the lever or don\'t. 42 ridiculous dilemmas, one questionable conscience.',
    bg: 'linear-gradient(160deg,#fefce8 0%,#fde68a 100%)', fg: '#292524', accent: '#292524', onAccent: '#fde68a', glow: 'rgba(250,204,21,.3)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><path d="M2 60 H50 L100 30 M50 60 H108" stroke="#292524" stroke-width="3" fill="none"/><rect x="10" y="44" width="26" height="14" rx="3" fill="#ef4444"/><circle cx="16" cy="60" r="3" fill="#292524"/><circle cx="30" cy="60" r="3" fill="#292524"/><line x1="50" y1="60" x2="58" y2="44" stroke="#292524" stroke-width="3"/><circle cx="58" cy="43" r="3.5" fill="#ef4444"/><g fill="#facc15"><ellipse cx="92" cy="22" rx="7" ry="4.5"/><circle cx="86.5" cy="15.5" r="3.6"/><path d="M98 20 l4 -3 v4z"/></g><path d="M83 15 l-3.5 1.2 l3.5 1.4z" fill="#f97316"/><circle cx="86" cy="14.5" r=".8" fill="#292524"/><path d="M98 40 h7 v9 l-1 4 q-1 3 -5 3 h-5 q-3 0 -3 -3 q0 -3 3 -3 h4z" fill="#ef4444"/><rect x="98" y="40" width="7" height="3" fill="#fff"/></svg>`,
  },
  {
    id: 'robot', name: 'NOT A ROBOT', path: 'games/robot/', insp: 'inspired by neal.fun',
    blurb: 'Prove you\'re human. Then prove it again. And again. The captcha is getting suspicious.',
    bg: 'linear-gradient(160deg,#f8fafc 0%,#e2e8f0 100%)', fg: '#0f172a', accent: '#2563eb', glow: 'rgba(37,99,235,.18)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><rect x="6" y="20" width="98" height="40" rx="4" fill="#fff" stroke="#cbd5e1" stroke-width="2"/><rect x="16" y="30" width="20" height="20" rx="3" fill="#fff" stroke="#94a3b8" stroke-width="2"/><path d="M19 40 l5 5 l9 -11" stroke="#22c55e" stroke-width="3" fill="none"/><text x="42" y="44.5" font-size="9" font-weight="700" font-family="Segoe UI,sans-serif" fill="#0f172a">I'm not a robot</text><line x1="94" y1="5" x2="94" y2="1.5" stroke="#64748b" stroke-width="1.6"/><circle cx="94" cy="1.8" r="1.5" fill="#ef4444"/><rect x="86" y="5" width="16" height="12" rx="3" fill="#64748b"/><circle cx="90.8" cy="10.5" r="1.8" fill="#e0f2fe"/><circle cx="97.2" cy="10.5" r="1.8" fill="#e0f2fe"/></svg>`,
  },
  {
    id: 'downhill', name: 'DOWNHILL', path: 'games/downhill/', insp: 'original endless roller',
    blurb: 'Real ball physics on a track that curves, tilts and dives. Tunnels, moving blocks, ramps, and a new Daily Hill to master.',
    bg: 'linear-gradient(160deg,#3b0a54 0%,#1a0b2e 60%,#0d0221 100%)', accent: '#ff3d9a', glow: 'rgba(255,61,154,.38)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><defs><linearGradient id="dhs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6a8"/><stop offset=".5" stop-color="#ffb347"/><stop offset="1" stop-color="#ff3d7f"/></linearGradient></defs>
      <circle cx="55" cy="30" r="20" fill="url(#dhs)"/>${[34, 39, 44].map((y, i) => `<rect x="30" y="${y}" width="50" height="${1.5 + i}" fill="#2a0d40"/>`).join('')}
      <path d="M48 46 L62 46 L104 80 L6 80 Z" fill="#1a0b2e" stroke="#ff3d9a" stroke-width="2"/><path d="M55 46 L55 80 M51.5 46 L33 80 M58.5 46 L77 80 M20 70 L90 70 M32 58 L78 58" stroke="#ff3d9a" stroke-width="1.5"/>
      <rect x="66" y="56" width="7" height="6" fill="#ff2a4a" stroke="#ffe14d" stroke-width="1"/><circle cx="46" cy="66" r="6" fill="#20d8ff"/><path d="M42 63 L50 69 M42 69 L50 63" stroke="#fff" stroke-width="1.4"/></svg>`,
  },
  {
    id: 'skylane', name: 'SKYLANE', path: 'games/skylane/', insp: 'original endless roller',
    blurb: 'One smooth road floating over the clouds. Tap to steer, every new piece of road is a point, and the pace keeps rising.',
    bg: 'linear-gradient(170deg,#0d1d4a 0%,#06102e 55%,#03061a 100%)', accent: '#5ff2ff', glow: 'rgba(95,242,255,.32)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><rect width="110" height="52" fill="#06102e"/><rect y="44" width="110" height="36" fill="#2b4a86"/>
      <circle cx="84" cy="16" r="8" fill="#f4f1e6"/><circle cx="84" cy="16" r="13" fill="#9fb7ff" opacity=".18"/>${[[12, 8], [30, 20], [48, 6], [64, 26], [22, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#cfe0ff"/>`).join('')}
      <path d="M50 44 L60 44 L96 80 L14 80 Z" fill="#b9c3dc"/><path d="M50 44 L14 80 M60 44 L96 80" stroke="#5ff2ff" stroke-width="2.4"/>
      <rect x="57" y="50" width="6" height="5" fill="#ff8c22" stroke="#ffb347" stroke-width="1"/><circle cx="52" cy="68" r="7" fill="#eef2ff"/><path d="M45.5 68 H58.5" stroke="#1a2a6c" stroke-width="2.2"/><path d="M45.5 68 H58.5" stroke="#5ff2ff" stroke-width="1"/></svg>`,
  },
  {
    id: 'fairshare', name: 'FAIR SHARE', path: 'games/fairshare/', insp: 'original cutting game',
    blurb: 'One straight swipe. Cut the cookie in exactly half, then a third, then a quarter. Five treats a day.',
    bg: 'linear-gradient(160deg,#4a2e1a 0%,#24160d 60%,#140c07 100%)', accent: '#ffc94a', onAccent: '#241600', glow: 'rgba(255,201,74,.28)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><ellipse cx="55" cy="43" rx="47" ry="33" fill="#e4d6c0"/>
      <path d="M52 13 A30 30 0 0 0 52 73 Z" fill="#d9a15a" stroke="#a8692f" stroke-width="2"/><path d="M58 13 A30 30 0 0 1 58 73 Z" fill="#d9a15a" stroke="#a8692f" stroke-width="2"/>
      ${[[36, 32], [42, 56], [31, 46], [70, 30], [78, 48], [66, 62], [44, 22], [74, 18]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.6" ry="2.7" fill="#4a2a14"/>`).join('')}
      <path d="M55 3 V78" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/>
      <text x="38" y="47" font-size="9" font-weight="900" fill="#241600" font-family="Segoe UI,Arial" text-anchor="middle">50</text><text x="72" y="47" font-size="9" font-weight="900" fill="#241600" font-family="Segoe UI,Arial" text-anchor="middle">50</text></svg>`,
  },
  {
    id: 'sandbox', name: 'SANDLOT', path: 'games/sandbox/', insp: 'original physics sandbox',
    blurb: 'Sand, water, lava, acid, little walkers and bombs. Then lightning, viruses, black holes and a nuke.',
    bg: 'linear-gradient(160deg,#1b2233 0%,#0b0e16 75%)', accent: '#f2c14e', onAccent: '#1b1405', glow: 'rgba(242,193,78,.3)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true" shape-rendering="crispEdges">
      <rect x="0" y="70" width="110" height="10" fill="#70727c"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<rect x="${2 + i * 4}" y="${70 - [2, 5, 8, 10, 11, 10, 8, 5, 2][i] * 2}" width="4" height="${[2, 5, 8, 10, 11, 10, 8, 5, 2][i] * 2}" fill="${i % 2 ? '#d9b874' : '#e6c682'}"/>`).join('')}
      <rect x="44" y="56" width="4" height="14" fill="#70727c"/><rect x="74" y="56" width="4" height="14" fill="#70727c"/><rect x="48" y="60" width="26" height="10" fill="#2c76e2"/><rect x="48" y="60" width="26" height="2" fill="#5b9cf0"/>
      <rect x="84" y="62" width="10" height="8" fill="#b9844a"/><rect x="84" y="62" width="10" height="1" fill="#6e4622"/>
      <rect x="99" y="56" width="2" height="2" fill="#eec49e"/><rect x="98" y="58" width="4" height="2" fill="#eec49e"/><rect x="99" y="60" width="2" height="4" fill="#e65050"/><rect x="98" y="64" width="2" height="6" fill="#343e70"/><rect x="101" y="64" width="2" height="6" fill="#343e70"/>
      <path d="M66 4 L58 24 H66 L60 42 L76 18 H68 L74 4 Z" fill="#fde047"/>
      <rect x="20" y="20" width="4" height="4" fill="#ff7a1a"/><rect x="24" y="16" width="4" height="4" fill="#ffb347"/><rect x="16" y="16" width="4" height="4" fill="#ffd27a"/><rect x="20" y="12" width="4" height="4" fill="#fff1c2"/><rect x="28" y="22" width="3" height="3" fill="#ff7a1a"/><rect x="13" y="24" width="3" height="3" fill="#ff9a3a"/>
      <rect x="86" y="26" width="3" height="3" fill="#b434e2"/><rect x="90" y="30" width="3" height="3" fill="#d070ff"/><rect x="83" y="31" width="3" height="3" fill="#8a2ab0"/><rect x="88" y="35" width="3" height="3" fill="#b434e2"/></svg>`,
  },
  {
    id: 'scratch', name: 'SCRATCH', path: 'games/scratch/', insp: 'original memory game',
    blurb: 'Find matching number pairs. Each tile hides a number — reveal them all.',
    bg: 'linear-gradient(160deg,#667eea 0%,#764ba2 100%)', accent: '#fff', onAccent: '#667eea', glow: 'rgba(102,126,234,.3)',
    art: `<svg viewBox="0 0 96 96" aria-hidden="true">${[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].map(i=>`<rect x="${4+(i%4)*21}" y="${4+Math.floor(i/4)*21}" width="19" height="19" rx="3" fill="${i===0?'#667eea':'#764ba2'}"/><text x="${13.5+(i%4)*21}" y="${20+Math.floor(i/4)*21}" text-anchor="middle" font-size="10" font-weight="bold" fill="#fff">${i%4+1}</text>`).join('')}</svg>`,
  },
  {
    id: 'teeter', name: 'TEETER', path: 'games/teeter/', insp: 'original balance game',
    blurb: 'A plank on a pivot and one more weight on the hook. Drop it where the plank stays perfectly level. Five loads a day.',
    bg: 'linear-gradient(165deg,#1d4256 0%,#10202b 65%,#08121a 100%)', accent: '#ff8a5c', onAccent: '#2a0f02', glow: 'rgba(255,138,92,.3)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><rect x="0" y="70" width="110" height="10" fill="#3b6b4a"/><path d="M55 46 L43 70 H67 Z" fill="#ff8a5c" stroke="#a84b26" stroke-width="2"/>
      <g transform="rotate(-5 55 46)"><rect x="5" y="40" width="100" height="6" rx="2" fill="#e2b77a" stroke="#8a5a2b" stroke-width="1.4"/>
      <rect x="12" y="20" width="20" height="20" rx="2" fill="#c08a4e" stroke="#6d4520" stroke-width="1.4"/><path d="M15 37 L29 23" stroke="#a06c36" stroke-width="3"/>
      <circle cx="84" cy="32" r="8" fill="#3a414b"/><path d="M78 27 A6 6 0 0 1 90 27" stroke="#2b3038" stroke-width="2.6" fill="none"/></g>
      <path d="M62 2 V12" stroke="#cfe7f0" stroke-width="1.6"/><circle cx="62" cy="19" r="7" fill="#5b21b6"/><path d="M62 28 V36" stroke="#ff8a5c" stroke-width="1.4" stroke-dasharray="2 2"/></svg>`,
  },
  {
    id: 'bankshot', name: 'BANKSHOT', path: 'games/bankshot/', insp: 'original mini golf',
    blurb: 'One putt per hole. Bank it off the rails, bounce off bumpers, slide across ice. Sink it or stop close. Five holes a day.',
    bg: 'linear-gradient(165deg,#1d4a3a 0%,#0f2620 65%,#08140f 100%)', accent: '#ffd23f', onAccent: '#2a2002', glow: 'rgba(255,210,63,.28)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><rect x="4" y="6" width="102" height="70" rx="7" fill="#c98a4b"/><rect x="10" y="12" width="90" height="58" rx="2" fill="#2f8f5b"/>
      <rect x="10" y="20" width="90" height="7" fill="rgba(255,255,255,.06)"/><rect x="10" y="41" width="90" height="7" fill="rgba(255,255,255,.06)"/><rect x="10" y="62" width="90" height="7" fill="rgba(255,255,255,.06)"/>
      <circle cx="30" cy="30" r="9" fill="#e6cf92"/><line x1="54" y1="12" x2="54" y2="48" stroke="#8a5a2b" stroke-width="6" stroke-linecap="round"/><line x1="54" y1="12" x2="54" y2="48" stroke="#d9a066" stroke-width="3.4" stroke-linecap="round"/>
      <circle cx="80" cy="54" r="5.5" fill="#e23c4f"/><circle cx="80" cy="54" r="3" fill="#fff"/>
      <polyline points="22,62 46,58 96,36 82,24" fill="none" stroke="#fff" stroke-width="1.8" stroke-dasharray="1 4" stroke-linecap="round" opacity=".85"/>
      <circle cx="82" cy="24" r="4.6" fill="#08130f"/><line x1="82" y1="24" x2="82" y2="2" stroke="#eee" stroke-width="1.8"/><path d="M82 2 L95 6.5 L82 11 Z" fill="#ffd23f"/>
      <circle cx="22" cy="62" r="4" fill="#fff"/></svg>`,
  },
  {
    id: 'blindspot', name: 'BLIND SPOT', path: 'games/blindspot/', insp: 'original timing game',
    blurb: 'A cart, a sliding stone, a falling sandbag: each one slips out of sight. Keep it moving in your head and tap the moment it reaches the marker. Five a day.',
    bg: 'linear-gradient(165deg,#24365e 0%,#121a2e 65%,#0a0f1e 100%)', accent: '#ffb547', onAccent: '#2a1a02', glow: 'rgba(255,181,71,.3)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><rect x="0" y="66" width="110" height="14" fill="#2a2418"/><rect x="0" y="63" width="110" height="3" fill="#9aa3ad"/>
      <path d="M44 66 V32 Q70 12 100 32 V66 Z" fill="#4f6b35"/><path d="M44 66 V38 Q70 20 100 38 V66 Z" fill="#5d4a30"/><rect x="41" y="30" width="7" height="36" fill="#8b8378"/><rect x="96" y="30" width="7" height="36" fill="#8b8378"/>
      <path d="M4 40 H32 L29 58 H7 Z" fill="#7b828c" stroke="#3b4048" stroke-width="2"/><circle cx="11" cy="61" r="4" fill="#2b2e34"/><circle cx="25" cy="61" r="4" fill="#2b2e34"/>
      <path d="M78 2 V22" stroke="#3a3026" stroke-width="3"/><circle cx="78" cy="6" r="8" fill="rgba(255,200,90,.3)"/><rect x="74" y="1" width="8" height="10" rx="2" fill="#ffb547"/>
      <path d="M78 25 V56" stroke="#ffb547" stroke-width="2.4" stroke-dasharray="5 4"/><path d="M72 62 L78 56 L84 62" stroke="#ffb547" stroke-width="2.4" fill="none"/></svg>`,
  },
  {
    id: 'crease', name: 'CREASE', path: 'games/crease/', insp: 'original folding puzzle',
    blurb: 'A sheet of paper gets folded, then punched right through. Tap every spot where there will be a hole once it opens out. Five sheets a day, or endless.',
    bg: 'linear-gradient(165deg,#17635a 0%,#0c3f3a 65%,#062622 100%)', accent: '#ff7a59', onAccent: '#2b0d03', glow: 'rgba(255,122,89,.3)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><path d="M0 16 H110 M0 40 H110 M0 64 H110 M19 0 V80 M43 0 V80 M67 0 V80 M91 0 V80" stroke="#fff" stroke-width=".7" opacity=".16"/>
      <rect x="22" y="7" width="66" height="66" fill="none" stroke="#fff8ea" stroke-width="1.2" stroke-dasharray="4 3" opacity=".6"/><path d="M25 10 V76 H91 Z" fill="#062622" opacity=".45"/>
      <path d="M22 7 V73 H88 Z" fill="#ff7a59"/><path d="M22 7 L88 73 L50 73 L22 45 Z" fill="#fff3dc" stroke="#b98d6a" stroke-width="1"/>
      <circle cx="40" cy="42" r="5.2" fill="#0c3f3a" stroke="#8d5a42" stroke-width="1"/><circle cx="60" cy="62" r="5.2" fill="#0c3f3a" stroke="#8d5a42" stroke-width="1"/>
      <g fill="none" stroke="#6bf0a6" stroke-width="1.8"><circle cx="57" cy="25" r="6"/><circle cx="77" cy="45" r="6"/></g></svg>`,
  },
  {
    id: 'breach', name: 'BREACH', path: 'games/breach/', insp: 'original 3D armour sandbox',
    blurb: 'Load a real target, from a car door to a tank, with crash-test dummies inside, and fire anything from a dart to a 120 mm rod at any speed. Slow it down a billion times and see what the armour saved them from.',
    bg: 'linear-gradient(160deg,#2b2520 0%,#121418 70%)', accent: '#ff7a1a', onAccent: '#2a1200', glow: 'rgba(255,122,26,.3)',
    art: `<svg viewBox="0 0 110 80" aria-hidden="true"><rect x="0" y="70" width="110" height="10" fill="#3a332c"/>
      <rect x="76" y="24" width="29" height="40" fill="none" stroke="#ffd23f" stroke-width="1.4" stroke-dasharray="3 2.5"/>
      <rect x="58" y="10" width="9" height="60" fill="#8a96a3" stroke="#4d5763" stroke-width="1.4"/><path d="M62.5 41 l-5 -10 M62.5 41 l-6 8 M62.5 41 l4 -11 M62.5 41 l5 9" stroke="#3a424c" stroke-width="1.2"/>
      <path d="M2 41 H32" stroke="#ff7a1a" stroke-width="1.6" stroke-dasharray="4 3" opacity=".85"/>
      <path d="M28 37 H45 Q53 37 57 41 Q53 45 45 45 H28 Z" fill="#c9823f" stroke="#5a2f0e" stroke-width="1.2"/>
      <g fill="#ffb36b"><path d="M68 39 l15 -7 l-2 5 z"/><path d="M68 42 l18 2 l-3 3 z"/><path d="M68 41 l12 10 l-4 1 z"/><circle cx="90" cy="33" r="1.7"/><circle cx="95" cy="45" r="1.5"/><circle cx="87" cy="54" r="1.6"/></g></svg>`,
  },
];

const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const read = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } };

const title = document.getElementById('title');
const drawTitle = () => title.replaceChildren(pixelText('BALLPARK', { px: innerWidth < 520 ? 5 : 8, color: '#ffc94a', shadow: '#7a4b00' }));
drawTitle();
addEventListener('resize', drawTitle);

// NEW / UPDATED badges: version.json carries a content hash per game; the player's last-seen hashes live in
// ballpark.seen. A first visit marks everything as seen (no wall of badges); opening a game clears its badge.
let builds = null;
const SEEN = 'ballpark.seen';
const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase();
function badgeFor(id) {
  const b = builds && builds[id], seen = read(SEEN, null);
  if (!b || !seen) return '';
  if (!(id in seen)) return `<span class="fresh new" title="New game">NEW</span>`;
  if (seen[id] !== b.h) {
    const note = b.n ? ` · ${b.n}` : '';
    const title = `Changed on ${fmtDay(b.d)} since you last played${note}`;
    return `<span class="fresh" title="${title}">UPDATED ${fmtDay(b.d)}</span>`;
  }
  return '';
}
function markSeen(id) {
  if (!builds || !builds[id]) return;
  const seen = read(SEEN, {});
  seen[id] = builds[id].h;
  try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* storage blocked */ }
}

function render() {
  const status = read('ballpark.status', {});
  const t = today();
  let done = 0;
  const wrap = document.getElementById('games');
  wrap.replaceChildren();
  for (const g of GAMES) {
    const s = status[g.id];
    const playedToday = s && s.date === t;
    if (playedToday) done++;
    const a = document.createElement('a');
    a.className = 'card';
    a.href = g.path;
    a.style.cssText = `--bg:${g.bg};--fg:${g.fg || '#fff'};--accent:${g.accent};--on-accent:${g.onAccent || (g.fg ? '#fff' : '#0b0b10')};--glow:${g.glow}`;
    a.innerHTML = `${playedToday ? '<span class="tick" title="Played today"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' : ''}
      <div class="art">${g.art}</div>
      <h2>${g.name} ${badgeFor(g.id)}</h2>
      <p>${g.blurb}</p>
      <div class="insp">${g.insp}</div>
      <div class="meta"><span class="status ${playedToday ? 'done' : ''}">${playedToday ? `TODAY · ${s.label || s.score}` : 'NOT PLAYED TODAY'}</span><span class="play">${playedToday ? 'AGAIN' : 'PLAY'} ▸</span></div>`;
    a.addEventListener('click', () => markSeen(g.id));
    wrap.append(a);
  }
  // scorecard tile: copy every result from today in one go
  const card = document.createElement('div');
  card.className = 'card scorecard';
  card.style.cssText = '--bg:linear-gradient(160deg,#10161d,#07090c);--fg:#f3f1e7;--accent:#ffc94a;--on-accent:#1a1200;--glow:rgba(255,201,74,.18)';
  const lines = GAMES.map(g => { const s = status[g.id]; return `${g.name.padEnd(10, ' ')} ${s && s.date === t ? s.label || s.score : '—'}`; });
  card.innerHTML = `<div class="art"><svg viewBox="0 0 90 80" aria-hidden="true"><rect x="6" y="6" width="78" height="68" rx="6" fill="#05080b" stroke="#2a3440" stroke-width="3"/>
      ${[0, 1, 2, 3, 4].map(i => `<rect x="14" y="${14 + i * 11}" width="34" height="6" rx="2" fill="#2a3440"/><rect x="56" y="${14 + i * 11}" width="20" height="6" rx="2" fill="${i < done ? '#ffc94a' : '#3a2f12'}"/>`).join('')}</svg></div>
    <h2>SCORECARD</h2><pre class="lines">${lines.join('\n')}</pre>
    <div class="meta"><span class="status">${done ? `${done} PLAYED TODAY` : 'PLAY A GAME FIRST'}</span><button class="play" type="button">COPY ▸</button></div>`;
  card.querySelector('button').onclick = () => {
    const text = `BALLPARK · ${t}\n${lines.join('\n')}`;
    navigator.clipboard?.writeText(text).then(() => { card.querySelector('button').textContent = 'COPIED'; });
  };
  wrap.append(card);
  document.getElementById('todayCount').textContent = `${done} / ${GAMES.length}`;
  const days = new Set(read('ballpark.days', []));
  let streak = 0;
  const d = new Date();
  if (!days.has(today(d))) d.setDate(d.getDate() - 1);
  while (days.has(today(d))) { streak++; d.setDate(d.getDate() - 1); }
  document.getElementById('streak').textContent = streak;
  document.getElementById('dateLabel').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
}
render();
addEventListener('pageshow', render);
addEventListener('storage', render);

// Offline: sw.js precaches every game; show a badge once this device has the full copy.
// a new version took over: reload when the player is idle (never mid-click) so the fresh code is used
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let lastInput = Date.now();
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (performance.now() < 20000) { location.reload(); return; } // just opened or reloaded: switch to the new version now
    const t = setInterval(() => { if (document.hidden || Date.now() - lastInput > 8000) { clearInterval(t); location.reload(); } }, 1000);
  });
}

// subtle build label in the footer
fetch('version.json', { cache: 'no-store' }).then(r => r.json()).then(v => {
  const el = document.getElementById('ver'); if (el) el.textContent = `v${v.v} · ${v.built}`;
  if (v.games) {
    builds = v.games;
    if (!read(SEEN, null)) { // first visit on this device: nothing is "new" to someone who has never been here
      const all = {}; for (const id in builds) all[id] = builds[id].h;
      try { localStorage.setItem(SEEN, JSON.stringify(all)); } catch { /* storage blocked */ }
    }
    render();
  }
}).catch(() => {});

async function offlineBadge() {
  const el = document.getElementById('offline');
  if (!el || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); reg.update().catch(() => {});
    await navigator.serviceWorker.ready;
    for (let i = 0; i < 40; i++) {                       // wait for the install to finish caching
      const keys = await caches.keys();
      if (keys.some(k => k.startsWith('ballpark-'))) { el.innerHTML = '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" style="vertical-align:-1px;margin-right:4px"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>PLAYABLE OFFLINE'; el.hidden = false; return; }
      await new Promise(r => setTimeout(r, 500));
    }
  } catch { /* storage blocked (private mode) — the site still works online */ }
}
offlineBadge();
