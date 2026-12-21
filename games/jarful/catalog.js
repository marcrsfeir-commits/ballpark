// JARFUL catalog: what can fall in, and what it falls into. Pure data (no three.js) so the physics bench can use it.
// Item sizes must match the collision bodies in sim.js shapeFor(); `vol` is the item's own volume (world units^3),
// used only to keep a jar from being asked to hold more than it can (the count itself always comes from the sim).

export const ITEMS = {
  gumball:  { name: 'gumballs',        one: 'gumball',        vol: 0.31,  rough: 0.32, metal: 0,    colors: ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#ec407a', '#f5f5f5', '#8e24aa'] },
  marble:   { name: 'marbles',         one: 'marble',         vol: 0.113, rough: 0.08, metal: 0.05, colors: ['#4fc3f7', '#81c784', '#e57373', '#ffb74d', '#ba68c8', '#4db6ac', '#fff176', '#90a4ae'] },
  pingpong: { name: 'ping-pong balls', one: 'ping-pong ball', vol: 0.59,  rough: 0.65, metal: 0,    colors: ['#f6f4ee', '#f6f4ee', '#f6f4ee', '#ff8a1e'], light: true },
  egg:      { name: 'chocolate eggs',  one: 'chocolate egg',  vol: 0.26,  rough: 0.28, metal: 0.45, colors: ['#e2b93b', '#c9ccd6', '#d83a3a', '#2f6fd6', '#8a3fc2', '#2e9e4f'] },
  bean:     { name: 'jelly beans',     one: 'jelly bean',     vol: 0.077, rough: 0.22, metal: 0,    colors: ['#d32f2f', '#ff9800', '#ffeb3b', '#8bc34a', '#2e9e4f', '#e91e63', '#9c27b0', '#8d5a3b', '#f5f5f5', '#2b2b2b'] },
  corn:     { name: 'candy corn',      one: 'candy corn',     vol: 0.13,  rough: 0.5,  metal: 0,    colors: ['#ffffff'], light: true },
  token:    { name: 'arcade tokens',   one: 'arcade token',   vol: 0.084, rough: 0.32, metal: 0.4,  colors: ['#e3b23c', '#e3b23c', '#cfd3da', '#c07a4a'] },
  die:      { name: 'dice',            one: 'die',            vol: 0.216, rough: 0.35, metal: 0,    colors: ['#f7f4ec', '#f7f4ec', '#d93030', '#2f6fe0', '#2e9e4f'], light: true },
  brick:    { name: 'toy bricks',      one: 'toy brick',      vol: 0.2,   rough: 0.3,  metal: 0,    colors: ['#d01b12', '#1a5fd0', '#f2cd37', '#237841', '#f4f4f4', '#fe8a18', '#2a3540'] },
  duck:     { name: 'rubber ducks',    one: 'rubber duck',    vol: 0.3,   rough: 0.38, metal: 0,    colors: ['#ffd21f', '#ffd21f', '#ffd21f', '#ffd21f', '#ffd21f', '#ff9ccf', '#8fd8ff'] },
  acorn:    { name: 'acorns',          one: 'acorn',          vol: 0.12,  rough: 0.55, metal: 0,    colors: ['#b5763a', '#a8662e', '#c48a4a', '#9a5a28', '#8f6a3a'] },
  button:   { name: 'buttons',         one: 'button',         vol: 0.06,  rough: 0.3,  metal: 0,    colors: ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#f5f5f5', '#8e24aa', '#fb8c00', '#3a3a44'] },
  domino:   { name: 'dominoes',        one: 'domino',         vol: 0.08,  rough: 0.3,  metal: 0,    colors: ['#f7f4ec', '#f7f4ec', '#f3e6c4', '#e3ecf7'], light: true },
  pawn:     { name: 'chess pawns',     one: 'chess pawn',     vol: 0.12,  rough: 0.4,  metal: 0,    colors: ['#f2ede2', '#f2ede2', '#2a2a30', '#2a2a30', '#c8a46a'] },
  sweet:    { name: 'wrapped sweets',  one: 'wrapped sweet',  vol: 0.1,   rough: 0.15, metal: 0.15, colors: ['#e53935', '#8e24aa', '#1e88e5', '#43a047', '#fdd835', '#fb8c00', '#ec407a'] },
};
export const KINDS = Object.keys(ITEMS);

// Pick Out mode: clearly different colours per item, with a name to ask for ("how many RED gumballs?").
// No two shades in a set that a player could mix up (no red next to orange or pink).
export const PICK = {
  gumball: [['#e53935', 'red'], ['#fdd835', 'yellow'], ['#1e88e5', 'blue'], ['#43a047', 'green'], ['#f5f5f5', 'white'], ['#8e24aa', 'purple']],
  marble:  [['#4fc3f7', 'blue'], ['#81c784', 'green'], ['#e57373', 'red'], ['#fff176', 'yellow'], ['#ba68c8', 'purple']],
  egg:     [['#e2b93b', 'gold'], ['#c9ccd6', 'silver'], ['#d83a3a', 'red'], ['#2f6fd6', 'blue'], ['#2e9e4f', 'green'], ['#8a3fc2', 'purple']],
  bean:    [['#d32f2f', 'red'], ['#ffeb3b', 'yellow'], ['#2e9e4f', 'green'], ['#f5f5f5', 'white'], ['#2b2b2b', 'black'], ['#9c27b0', 'purple']],
  die:     [['#f7f4ec', 'white'], ['#d93030', 'red'], ['#2f6fe0', 'blue'], ['#2e9e4f', 'green']],
  brick:   [['#d01b12', 'red'], ['#1a5fd0', 'blue'], ['#f2cd37', 'yellow'], ['#237841', 'green'], ['#f4f4f4', 'white'], ['#2a3540', 'black']],
  duck:    [['#ffd21f', 'yellow'], ['#ff9ccf', 'pink'], ['#8fd8ff', 'blue']],
  button:  [['#e53935', 'red'], ['#1e88e5', 'blue'], ['#fdd835', 'yellow'], ['#43a047', 'green'], ['#f5f5f5', 'white'], ['#3a3a44', 'black']],
  pawn:    [['#f2ede2', 'white'], ['#2a2a30', 'black'], ['#c8a46a', 'wooden']],
  sweet:   [['#e53935', 'red'], ['#8e24aa', 'purple'], ['#1e88e5', 'blue'], ['#43a047', 'green'], ['#fdd835', 'yellow']],
  token:   [['#e3b23c', 'gold'], ['#cfd3da', 'silver'], ['#c07a4a', 'copper']],
  pingpong: [['#f6f4ee', 'white'], ['#ff8a1e', 'orange']],
};
export const PICK_KINDS = Object.keys(PICK);

// R = bottom radius, top = rim radius (round); Rx/Rz = half width/depth (rect). H = rim height.
export const JARS = {
  cylinder: { name: 'jar',       R: 3,   top: 3,    H: 6 },
  box:      { name: 'glass cube', rect: true, Rx: 2.6, Rz: 2.6, H: 5.2 },
  beaker:   { name: 'beaker',    R: 2.7, top: 3.19, H: 6.6 },
  vase:     { name: 'tall vase', R: 2.0, top: 2.45, H: 8.2 },
  bowl:     { name: 'bowl',      R: 2.2, top: 4.4,  H: 3.4 },
  tank:     { name: 'fish tank', rect: true, Rx: 3.6, Rz: 1.9, H: 4.6 },
  mug:      { name: 'glass mug', R: 2.5, top: 2.5,  H: 4.6, handle: true },
  // added 2026-12-22 (the Daily only draws from these from that day on, so older Daily jars never shift)
  square:   { name: 'square vase', rect: true, Rx: 1.7, Rz: 1.7, H: 7.4 },
  goblet:   { name: 'candy goblet', R: 1.5, top: 3.4, H: 3.6, lift: 2.4 },   // lift: drawn on a stem; physics floor is the cup's floor
  pail:     { name: 'glass pail', R: 2.3, top: 3.0, H: 4.8, bail: true },
};
export const JAR_TYPES = Object.keys(JARS);
export const JAR_TYPES_OLD = JAR_TYPES.slice(0, 7);   // the 7 jars before 2026-12-22

export function jarVolume(j) { return j.rect ? 4 * j.Rx * j.Rz * j.H : Math.PI * j.H / 3 * (j.R * j.R + j.R * j.top + j.top * j.top); }
// roughly how many fit below the rim (random loose packing ~0.5 of the space)
export function capacity(jar, kind) { return Math.floor(jarVolume(JARS[jar]) * 0.5 / ITEMS[kind].vol); }
export const MAX_BODIES = 300;
