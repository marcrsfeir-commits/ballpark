/* BREACH maps - Military vehicles, Fortifications, Air & space */
(function (root) {
  'use strict';
  const B = (typeof module !== 'undefined' && module.exports) ? require('./maps.js') : root.BreachMaps;
  const { R, P, C, RR, box, tube, stackX, stackY, rebar, slats, ground, goal, Rot, shell, rrect, inset } = B.H;
  const D2R = Math.PI / 180;
  // sloped layers: lean `deg` from vertical (+ = top leans away from a shooter on the left), cut by horizontal
  // lines yb..yt. x0 = outer face at height y0. Layer thicknesses are measured square to the face.
  const slope = (x0, y0, yb, yt, deg, layers) => {
    const t = Math.tan(deg * D2R), c = Math.cos(deg * D2R), out = [];
    let d = 0;
    for (const [m, th, label, o] of layers) {
      if (m !== 'gap') {
        const a = x0 + d / c, b = x0 + (d + th) / c;
        out.push(P(m, [[a + (yb - y0) * t, yb], [b + (yb - y0) * t, yb], [b + (yt - y0) * t, yt], [a + (yt - y0) * t, yt]], label, o));
      }
      d += th;
    }
    return out;
  };
  // ring sector (arch / curved skin) between radii r0 < r1, angles a0..a1 degrees counter-clockwise
  const ring = (m, cx, cy, r0, r1, a0, a1, label, n, o) => {
    n = n || Math.max(8, Math.ceil(Math.abs(a1 - a0) / 6));
    o = Object.assign({ arc: [cx, cy, r0, r1, a0, a1] }, o); // kept so the part editor can make the arch thicker
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * D2R; pts.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); }
    for (let i = n; i >= 0; i--) { const a = (a0 + (a1 - a0) * i / n) * D2R; pts.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]); }
    return P(m, pts, label, o);
  };
  // points on an ellipse from a0 to a1 degrees
  const ell = (cx, cy, a, b, a0, a1, n) => {
    const pts = [];
    for (let i = 0; i <= n; i++) { const t = (a0 + (a1 - a0) * i / n) * D2R; pts.push([cx + Math.cos(t) * a, cy + Math.sin(t) * b]); }
    return pts;
  };
  // thin strip from (x0,y0) to (x1,y1), thickness t to the left of the direction
  const seg = (m, x0, y0, x1, y1, t, label, o) => {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l * t, ny = dx / l * t;
    return P(m, [[x0, y0], [x1, y1], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]], label, o);
  };
  // split a block into n slabs. The engine samples old channels and cracks once per part, so one thick part lets a
  // later fragment ride an earlier fragment's channel all the way through it. Slabs keep that error small.
  // Each slab keeps the full thickness (t) so blast and cutting-charge sizes are worked out for the whole block.
  const slabsX = (m, x, y, w, h, n, label) => { const out = []; for (let i = 0; i < n; i++) out.push(R(m, x + w * i / n, y, w / n, h, label, { t: w })); return out; };
  const slabsY = (m, x, y, w, h, n, label) => { const out = []; for (let i = 0; i < n; i++) out.push(R(m, x, y + h * i / n, w, h / n, label, { t: h })); return out; };
  const rings = (m, cx, cy, r0, r1, a0, a1, n, label) => { const out = []; for (let i = 0; i < n; i++) out.push(ring(m, cx, cy, r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n, a0, a1, label, 0, { t: r1 - r0 })); return out; };
  const G = { ghost: true };
  // contents that react when hit: fuel burns, ammunition cooks off (kg of TNT it is worth)
  const FUEL = kg => ({ ghost: true, react: { fuel: kg } }), AMMO = kg => ({ ghost: true, react: { ammo: kg } });

  B.add([
    // ================================================================== MILITARY VEHICLES
    {
      id: 'humvee-door', cat: 'Military vehicles', name: 'Up-armoured Humvee door', scene: 'desert',
      blurb: 'Aluminium skin, half an inch of high-hard armour steel and a spall liner, with 7 cm glass above. An ambush at 50 m.',
      fact: 'The Humvee was designed as an unarmoured jeep. Armoured versions weigh about twice as much, which wore out engines and suspensions.',
      view: [-0.8, -0.15, 3.0, 2.2], aim: [0.0, 1.0, 0], ammo: 'r762ap', range: 50,
      tests: ['p9', 'r556', 'r308', 'r762ap', 'r50', 'r145', 'rpg7'],
      goal: goal(0.075, 0.57, 2.03, 1.23, 'Cabin'),
      people: [{ name: 'Driver', pose: 'sitlow', view: 'front', f: 1, s: 1, x: 0.474, y: 0.555 }, { name: 'Passenger', pose: 'sitlow', view: 'front', f: 1, s: 1, x: 1.706, y: 0.555 }],
      parts: [
        ground(-0.8, 3.0, 0.15, 'sand', 'Sand'),
        RR('rubber', -0.02, 0, 0.32, 0.93, 0.12, 'Tyre', G), RR('alu', 0.04, 0.24, 0.2, 0.45, 0.04, 'Wheel', G),
        RR('rubber', 1.88, 0, 0.32, 0.93, 0.12, 'Tyre', G), RR('alu', 1.94, 0.24, 0.2, 0.45, 0.04, 'Wheel', G),
        R('rha', 0.0, 0.533, 2.18, 0.012, 'Underbody armour'), R('alu', 0.0, 0.545, 2.18, 0.004, 'Floor'),
        R('alu', 0.0, 1.835, 2.18, 0.003, 'Roof skin'), R('rha', 0.0, 1.81, 2.18, 0.025, 'Roof armour'),
        // left door
        R('alu', 0.0, 0.55, 0.0025, 0.7, 'Door skin (aluminium)'),
        R('ar500', 0.0025, 0.55, 0.0127, 0.7, 'High-hard armour steel (12.7 mm)'),
        R('aramidc', 0.062, 0.55, 0.008, 0.7, 'Spall liner'), R('plastic', 0.07, 0.55, 0.004, 0.7, 'Door trim'),
        R('rha', 0.0, 1.25, 0.075, 0.02, 'Window frame'),
        R('bglass', 0.005, 1.27, 0.07, 0.54, 'Ballistic window (70 mm)'),
        // seats and tunnel
        R('mild', 0.25, 0.6, 0.004, 0.23, 'Seat frame'), R('foam', 0.254, 0.6, 0.44, 0.21, 'Driver seat'), R('mild', 0.694, 0.6, 0.004, 0.23, 'Seat frame'),
        box('mild', 0.86, 0.549, 0.46, 0.42, 0.005, 'Transmission tunnel'), R('castal', 0.95, 0.56, 0.28, 0.3, 'Transmission'),
        R('mild', 1.482, 0.6, 0.004, 0.23, 'Seat frame'), R('foam', 1.486, 0.6, 0.44, 0.21, 'Passenger seat'), R('mild', 1.926, 0.6, 0.004, 0.23, 'Seat frame'),
        // right door
        R('plastic', 2.106, 0.55, 0.004, 0.7, 'Door trim'), R('aramidc', 2.11, 0.55, 0.008, 0.7, 'Spall liner'),
        R('ar500', 2.165, 0.55, 0.0127, 0.7, 'High-hard armour steel (12.7 mm)'), R('alu', 2.1777, 0.55, 0.0025, 0.7, 'Door skin (aluminium)'),
        R('rha', 2.105, 1.25, 0.075, 0.02, 'Window frame'), R('bglass', 2.105, 1.27, 0.07, 0.54, 'Ballistic window (70 mm)'),
        // gunner turret
        box('rha', 0.72, 1.838, 0.74, 0.32, 0.01, 'Gun shield', 'air', 'Turret', G), R('mild', 1.46, 2.02, 0.6, 0.05, 'M2 machine gun', G),
      ],
    },
    {
      id: 'm113-side', cat: 'Military vehicles', name: 'M113 aluminium side', scene: 'field',
      blurb: '38 mm of aluminium armour around eleven soldiers. Light enough to float. Strong enough for what?',
      fact: 'The M113 used aluminium so it could be air-dropped and swim. More than 80,000 have been built since 1960.',
      view: [-1.1, -0.2, 3.8, 2.6], aim: [0.4, 1.3, 0], ammo: 'r50', range: 300,
      tests: ['r556', 'r308', 'r762ap', 'r50', 'r50ap', 'r145', 'c25', 'rpg7'],
      goal: goal(0.44, 0.48, 1.8, 1.33, 'Troop compartment'),
      parts: [
        ground(-1.1, 3.8, 0.2, 'soil', 'Ground'),
        R('mild', 0.0, 0.0, 0.38, 0.04, 'Track (ground run)'), R('mild', 0.0, 0.74, 0.38, 0.04, 'Track (top run)'),
        RR('rubber', 0.02, 0.06, 0.34, 0.62, 0.08, 'Road wheel tyre'), RR('alu', 0.07, 0.13, 0.24, 0.48, 0.05, 'Road wheel (aluminium)'),
        R('mild', 0.0, 0.8, 0.4, 0.004, 'Track shroud'),
        R('al5083', 0.40, 0.43, 0.038, 1.42, 'Hull side (38 mm aluminium)'),
        R('al5083', 2.24, 0.43, 0.038, 1.42, 'Hull side (38 mm aluminium)'),
        R('al5083', 0.40, 0.43, 1.878, 0.04, 'Belly (aluminium)'),
        R('al5083', 0.40, 1.812, 1.878, 0.038, 'Roof (38 mm aluminium)'),
        R('alu', 0.44, 0.76, 0.38, 0.03, 'Bench'), R('foam', 0.44, 0.79, 0.38, 0.08, 'Seat cushion'), R('foam', 0.44, 0.9, 0.05, 0.55, 'Back cushion'),
        R('alu', 1.858, 0.76, 0.38, 0.03, 'Bench'), R('foam', 1.858, 0.79, 0.38, 0.08, 'Seat cushion'), R('foam', 2.188, 0.9, 0.05, 0.55, 'Back cushion'),
        R('mild', 2.298, 0.0, 0.38, 0.04, 'Track (ground run)'), R('mild', 2.298, 0.74, 0.38, 0.04, 'Track (top run)'),
        RR('rubber', 2.318, 0.06, 0.34, 0.62, 0.08, 'Road wheel tyre'), RR('alu', 2.368, 0.13, 0.24, 0.48, 0.05, 'Road wheel (aluminium)'),
        R('mild', 2.278, 0.8, 0.4, 0.004, 'Track shroud'),
        box('al5083', 1.5, 1.85, 0.5, 0.22, 0.02, 'Commander cupola', 'air', 'Cupola', G), R('mild', 1.9, 2.0, 0.85, 0.05, 'M2 machine gun', G),
      ],
    },
    {
      id: 'stryker-slat', cat: 'Military vehicles', name: 'Stryker with slat armour', scene: 'desert',
      blurb: 'A cage of steel bars 40 cm out from the hull. It is meant to catch an RPG before its jet can form.',
      fact: 'Slat armour does not stop the jet. It crushes the warhead nose or shorts the fuze, so the jet never forms.',
      view: [-1.0, -0.2, 4.4, 3.0], aim: [0.42, 1.4085, 0], ammo: 'rpg7', range: 100,
      tests: ['r145', 'c30', 'law', 'rpg7', 'rpg7vr', 'at4', 'k120'],
      goal: goal(0.976, 0.62, 2.488, 1.47, 'Troop compartment'),
      parts: [
        ground(-1.0, 4.4, 0.2, 'sand', 'Sand'),
        RR('rubber', 0.97, 0, 0.42, 1.1, 0.2, 'Tyre', G), RR('rubber', 3.05, 0, 0.42, 1.1, 0.2, 'Tyre', G),
        P('ar500', [[0.95, 0.95], [1.25, 0.45], [3.19, 0.45], [3.49, 0.95], [3.478, 0.95], [3.183, 0.462], [1.257, 0.462], [0.962, 0.95]], 'Lower hull (12 mm)'),
        R('ar500', 0.95, 0.95, 0.012, 1.15, 'Hull side (12 mm hard steel)'), R('ar500', 3.478, 0.95, 0.012, 1.15, 'Hull side (12 mm hard steel)'),
        R('aramidc', 0.938, 0.98, 0.012, 1.08, 'MEXAS backing'), R('alumina', 0.92, 0.98, 0.018, 1.08, 'MEXAS ceramic tiles (18 mm)'),
        R('aramidc', 3.49, 0.98, 0.012, 1.08, 'MEXAS backing'), R('alumina', 3.502, 0.98, 0.018, 1.08, 'MEXAS ceramic tiles (18 mm)'),
        R('aramidc', 0.962, 0.95, 0.012, 1.15, 'Spall liner'), R('aramidc', 3.466, 0.95, 0.012, 1.15, 'Spall liner'),
        R('ar500', 0.95, 2.09, 2.54, 0.012, 'Roof'), R('alu', 1.0, 0.6, 2.44, 0.02, 'Floor'),
        R('foam', 0.975, 0.75, 0.42, 0.08, 'Troop seat'), R('foam', 2.995, 0.75, 0.42, 0.08, 'Troop seat'),
        ...slats(0.42, 0.75, 2.0, 0.08, 0.012, 0.075),
        R('mild', 0.5, 0.75, 0.42, 0.012, 'Cage arm'), R('mild', 0.5, 1.98, 0.42, 0.012, 'Cage arm'),
        ...slats(3.92, 0.75, 2.0, 0.08, 0.012, 0.075),
        R('mild', 3.52, 0.75, 0.4, 0.012, 'Cage arm'), R('mild', 3.52, 1.98, 0.4, 0.012, 'Cage arm'),
        box('mild', 1.9, 2.102, 0.6, 0.35, 0.01, 'Weapon station', 'air', 'Weapon station', G), R('mild', 2.5, 2.3, 0.7, 0.05, 'Machine gun', G),
      ],
    },
    {
      id: 'mbt-era', cat: 'Military vehicles', name: 'Tank with reactive armour', scene: 'desert',
      blurb: 'Bricks of explosive on the side skirts blow outward when a jet hits, slicing it up before it reaches the hull.',
      fact: 'Israel first used reactive armour in combat in 1982. Tandem warheads were the answer: a small charge pops the brick first.',
      view: [-1.4, -0.2, 4.6, 3.0], aim: [-0.05, 1.05, 0], ammo: 'rpg7', range: 100,
      tests: ['r145', 'c30', 'rpg7', 'rpg7vr', 'at4', 'kornet', 'k125'],
      goal: goal(0.72, 0.49, 2.36, 0.92, 'Fighting compartment'),
      people: [{ name: 'Gunner', pose: 'recline', s: 0.85, x: 1.54, y: 0.67 }, { name: 'Commander', pose: 'recline', s: 0.85, x: 2.72, y: 0.67 }],
      parts: [
        ground(-1.4, 4.6, 0.2, 'sand', 'Sand'),
        R('mild', 0.03, 0.0, 0.58, 0.05, 'Track (ground run)'), R('mild', 0.03, 0.82, 0.58, 0.05, 'Track (top run)'),
        RR('rubber', 0.1, 0.06, 0.44, 0.75, 0.1, 'Road wheels'), RR('mild', 0.22, 0.22, 0.2, 0.43, 0.05, 'Wheel hub'),
        R('rubber', 0.0, 0.62, 0.012, 0.7, 'Rubber side skirt'),
        R('era', -0.05, 0.72, 0.05, 0.55, 'Reactive armour brick'),
        R('rha', 0.64, 0.45, 0.08, 1.0, 'Hull side (80 mm)'), R('rha', 3.08, 0.45, 0.08, 1.0, 'Hull side (80 mm)'),
        R('rha', 0.72, 0.45, 2.36, 0.04, 'Hull floor'), R('rha', 0.72, 1.41, 2.36, 0.04, 'Hull roof'),
        R('mild', 1.2, 0.49, 1.4, 0.18, 'Autoloader carousel', AMMO(90)),
        R('mild', 3.19, 0.0, 0.58, 0.05, 'Track (ground run)'), R('mild', 3.19, 0.82, 0.58, 0.05, 'Track (top run)'),
        RR('rubber', 3.26, 0.06, 0.44, 0.75, 0.1, 'Road wheels'), RR('mild', 3.38, 0.22, 0.2, 0.43, 0.05, 'Wheel hub'),
        R('rubber', 3.788, 0.62, 0.012, 0.7, 'Rubber side skirt'), R('era', 3.8, 0.72, 0.05, 0.55, 'Reactive armour brick'),
        shell('rha', [[0.95, 1.45], [2.85, 1.45], [2.72, 1.92], [2.3, 2.18], [1.5, 2.18], [1.08, 1.92]], 0.22, 'Cast turret', 'air', 'Turret interior'),
        R('rha', 2.75, 1.78, 1.6, 0.12, 'Gun barrel', G),
      ],
    },
    {
      id: 'mbt-turret-front', cat: 'Military vehicles', name: 'MBT turret front', scene: 'desert',
      blurb: 'Over 80 cm of steel, ceramic and rubber, sloped back. The thickest armour on any vehicle. What can get through?',
      fact: 'Composite armour was a British secret called Chobham. Ceramic breaks up the dart, rubber-steel sandwiches bulge into jets.',
      view: [-1.2, 0.8, 3.7, 3.3], aim: [0.1865, 1.95, 0], ammo: 'k125', range: 2000,
      tests: ['rpg7vr', 'at4', 'k105', 'k125', 'k120', 'k120du', 'kornet', 'railgun'],
      goal: goal(1.28, 1.56, 2.2, 0.74, 'Turret crew'),
      parts: [
        R('rha', -1.2, 0.8, 4.9, 0.66, 'Hull', G),
        R('rha', -1.2, 1.46, 4.9, 0.04, 'Hull roof'),
        R('rha', -1.2, 1.86, 1.25, 0.15, 'Gun barrel', G),
        ...slope(0, 1.55, 1.5, 2.35, 25, [
          ['rha', 0.06, 'Outer steel plate (60 mm)'],
          ['alumina', 0.08, 'Ceramic layer'], ['rha', 0.03, 'Steel plate'], ['rubber', 0.02, 'Rubber layer'], ['rha', 0.03, 'Steel plate'],
          ['alumina', 0.08, 'Ceramic layer'], ['rha', 0.03, 'Steel plate'], ['rubber', 0.02, 'Rubber layer'], ['rha', 0.03, 'Steel plate'],
          ['alumina', 0.08, 'Ceramic layer'], ['rha', 0.03, 'Steel plate'], ['rubber', 0.02, 'Rubber layer'], ['rha', 0.03, 'Steel plate'],
          ['alumina', 0.08, 'Ceramic layer'], ['rha', 0.03, 'Steel plate'], ['rubber', 0.02, 'Rubber layer'], ['rha', 0.03, 'Steel plate'],
          ['rha', 0.1, 'Rear steel plate (100 mm)'],
          ['aramidc', 0.025, 'Spall liner'],
        ]),
        R('rha', 1.25, 2.31, 2.35, 0.04, 'Turret roof'), R('rha', 3.55, 1.5, 0.05, 0.85, 'Turret rear'),
        R('rha', 1.0, 1.5, 2.55, 0.04, 'Turret floor'),
        R('mild', 2.6, 1.56, 0.9, 0.5, 'Ammunition bustle', AMMO(60)),
        R('mild', 1.6, 2.35, 0.3, 0.2, 'Gunner sight', G),
      ],
    },
    {
      id: 'mbt-roof', cat: 'Military vehicles', name: 'Tank roof (top attack)', scene: 'field',
      blurb: 'The turret roof is only 40 mm of steel. Missiles like Javelin climb and dive onto it from above.',
      fact: 'Tank roofs are thin because armour weighs so much: every square metre of 40 mm steel is over 300 kg.',
      view: [-1.5, 0.6, 5.0, 4.0], aim: [2.0, 2.3, -60], ammo: 'javelin', range: 500,
      tests: ['javelin', 'hellfire', 'r50ap', 'r145', 'c25', 'c30', 'k155', 'mk82'],
      goal: goal(0.98, 1.5, 2.3, 0.745, 'Turret crew'),
      parts: [
        R('rha', -1.5, 0.6, 6.5, 0.82, 'Hull', G),
        R('rha', -1.5, 1.42, 6.5, 0.04, 'Hull roof'),
        R('mild', 3.45, 1.46, 1.55, 0.05, 'Engine deck grille'),
        P('rha', [[0.0, 1.46], [0.75, 1.46], [0.95, 2.3], [0.3, 2.3]], 'Front armour (composite)'),
        R('rha', 0.3, 2.26, 3.05, 0.04, 'Turret roof (40 mm)'),
        R('aramidc', 0.95, 2.245, 2.35, 0.015, 'Spall liner'),
        R('rha', 3.25, 1.46, 0.1, 0.84, 'Turret rear'),
        R('rha', -1.5, 1.85, 1.55, 0.14, 'Gun barrel', G),
        box('rha', 1.1, 2.3, 0.45, 0.22, 0.03, 'Commander sight', 'air', 'Sight', G),
        box('rha', 2.7, 2.3, 0.5, 0.15, 0.03, 'Hatch', 'air', 'Hatch', G),
        R('mild', 1.4, 1.5, 0.5, 0.5, 'Gunner seat', G),
      ],
    },
    {
      id: 'panther-glacis', cat: 'Military vehicles', name: 'Panther sloped glacis', scene: 'snow',
      blurb: '80 mm of steel laid back at 55 degrees. Sloped armour is thicker along the line of fire and throws shots off.',
      fact: 'Allied tank crews found the Panther front almost immune to 75 mm guns. They learned to flank it.',
      view: [-1.6, -0.2, 4.2, 3.1], aim: [0.5, 1.3, 0], ammo: 'k88', range: 500,
      tests: ['r145', 'c40', 'cannonball', 'k88', 'pf', 'law', 'rpg7', 'k105'],
      goal: goal(0.76, 0.5, 3.1, 0.88, 'Crew compartment'),
      people: [{ name: 'Driver', pose: 'sit', s: 1, x: 2.0, y: 0.48 }, { name: 'Loader', pose: 'kneel', s: 0.95, x: 3.2, y: 0.48 }],
      parts: [
        ground(-1.6, 4.2, 0.2, 'snow', 'Snow'),
        RR('mild', 0.25, 0.0, 3.95, 0.95, 0.45, 'Track', G),
        ...[0.85, 1.55, 2.25, 2.95, 3.65].map(x => C('mild', x, 0.47, 0.42, 'Road wheel', G)),
        ...slope(0, 0.95, 0.95, 1.9, 55, [['rha', 0.08, 'Upper glacis (80 mm at 55 deg)']]),
        ...slope(0, 0.95, 0.45, 0.95, -55, [['rha', 0.06, 'Lower glacis (60 mm at 55 deg)']]),
        R('rha', 0.7, 0.45, 3.45, 0.03, 'Hull floor'), R('rha', 1.36, 1.88, 2.79, 0.02, 'Hull roof'),
        R('rha', 4.1, 0.45, 0.05, 1.45, 'Rear plate'),
        R('castiron', 0.9, 0.55, 0.55, 0.45, 'Transmission', G),
        shell('rha', [[1.75, 1.9], [3.95, 1.9], [4.0, 2.55], [2.15, 2.65], [1.85, 2.45]], 0.06, 'Turret', 'air', 'Turret interior'),
        C('rha', 1.8, 2.22, 0.24, 'Gun mantlet (100 mm)'),
        R('rha', -1.6, 2.17, 3.4, 0.1, 'Gun barrel (75 mm L/70)', G),
      ],
    },
    {
      id: 'battleship-belt', cat: 'Military vehicles', name: 'Battleship armour belt', scene: 'sea',
      blurb: '307 mm of face-hardened armour, sloped 19 degrees behind the hull plating. Built to stop its own 16-inch shells.',
      fact: 'Battleship belts were only proof at long range, where shells arrive slower and falling. Slide the range in and see.',
      view: [-3.5, -3.3, 7.0, 3.7], aim: [0.0, 0.9, 0], ammo: 'k16', range: 25500,
      tests: ['k16', 'railgun', 'kornet', 'hellfire', 'cruise'],
      goal: goal(1.75, -1.35, 5.2, 2.93, 'Machinery spaces'),
      parts: [
        R('water', -3.5, -3.3, 3.5, 3.3, 'Sea', { bg: true }),
        R('rha', 0.0, -3.3, 0.038, 6.7, 'Outer hull (38 mm)'),
        ...slope(0.25, 1.8, -1.4, 1.8, -19, [0, 1, 2].map(() => ['fh', 0.307 / 3, 'Belt armour (307 mm, face-hardened)', { t: 0.329 }]).concat([['rha', 0.022, 'Backing plate (22 mm)', { t: 0.329 }]])),
        ...slope(1.352, -1.4, -3.3, -1.4, -19, [['rha', 0.06, 'Lower belt (tapering)']]),
        R('rha', 0.0, 1.8, 7.0, 0.15, 'Armour deck (150 mm)'),
        R('mild', 0.6, 1.6, 6.4, 0.016, 'Splinter deck'),
        R('mild', 0.0, 3.38, 7.0, 0.02, 'Main deck'), R('oak', 0.0, 3.4, 7.0, 0.08, 'Teak planking'),
        R('mild', 2.1, -3.3, 0.016, 1.9, 'Torpedo bulkhead'), R('water', 2.116, -3.3, 0.5, 1.9, 'Liquid layer (fuel oil)'),
        R('mild', 2.616, -3.3, 0.016, 1.9, 'Torpedo bulkhead'),
        R('mild', 3.4, -3.3, 3.6, 0.03, 'Inner bottom'),
        R('mild', 3.8, -1.3, 1.8, 2.6, 'Boiler', G),
        R('mild', 2.2, 2.0, 1.2, 1.3, 'Secondary gun magazine', AMMO(700)),
      ],
    },
    {
      id: 'carrier-deck', cat: 'Military vehicles', name: 'Carrier flight deck', scene: 'sea',
      blurb: 'A 45 mm steel flight deck, the gallery deck, then a hangar full of jets and fuel. Hit from above.',
      fact: 'In 1945 British carriers with armoured flight decks shrugged off kamikazes that burned out American wooden decks.',
      view: [-14, -11.8, 12, 3.2], aim: [0.0, 0.0, -75], ammo: 'mk82',
      tests: ['r50', 'c30', 'k155', 'hellfire', 'mk82', 'mk84', 'cruise', 'blu109'],
      goal: goal(-13.9, -10.6, 25.8, 7.55, 'Hangar bay'),
      parts: [
        R('plate', -14, -0.045, 26, 0.045, 'Flight deck (45 mm steel)'),
        ...[-10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5].map(x => R('mild', x, -0.75, 0.014, 0.705, 'Deck beam')),
        R('mild', -14, -0.76, 26, 0.012, 'Beam flange'),
        R('mild', -14, -3.02, 26, 0.012, 'Gallery deck (12 mm)'),
        ...[-6, 3.5, 8].map(x => R('mild', x, -3.0, 0.006, 2.24, 'Bulkhead')),
        R('rha', -14, -10.66, 26, 0.06, 'Hangar deck (60 mm)'),
        P('alu', [[-11, -9.4], [-1.5, -9.4], [0.5, -8.6], [-1.5, -8.0], [-6, -7.9], [-8.5, -6.2], [-9.4, -6.2], [-9.6, -8.0], [-11, -8.3]], 'Parked fighter', FUEL(3000)),
        P('alu', [[3, -9.4], [11, -9.4], [12, -8.6], [11, -8.0], [7, -7.9], [5, -6.4], [4.3, -6.4], [4.1, -8.0], [3, -8.3]], 'Parked fighter', FUEL(3000)),
        P('alu', [[-12, 0.4], [-4, 0.4], [-3, 1.2], [-4, 1.7], [-8, 1.8], [-10.5, 3.0], [-11.3, 3.0], [-11.4, 1.5], [-12, 1.2]], 'Fighter on deck', FUEL(3000)),
        R('mild', -14, -11.8, 26, 1.14, 'Magazines and machinery', AMMO(400)),
      ],
    },

    // ================================================================== FORTIFICATIONS
    {
      id: 'sandbag-wall', cat: 'Fortifications', name: 'Sandbag wall', scene: 'field',
      blurb: 'A wall of burlap bags filled with sand, two bags thick. Cheap, fast, and older than gunpowder.',
      fact: 'Sand is superb at stopping bullets: the grains grind the bullet down and soak up its energy in a short distance.',
      view: [-1.1, -0.15, 1.9, 1.5], aim: [0.0, 0.585, 0], ammo: 'r50', range: 100,
      tests: ['p9', 'r556', 'r308', 'r50', 'r145', 'rpg7', 'k155'],
      goal: goal(0.66, 0.0, 0.9, 1.0, 'Fighting position'),
      people: [{ name: 'Soldier', pose: 'crouch', s: 0.85, x: 1.12, y: 0, gear: { helmet: 'aramid' } }],
      parts: (() => {
        const out = [ground(-1.1, 1.9, 0.15, 'soil', 'Ground')];
        const bag = (x, y, w, h) => out.push(RR('linen', x, y, w, h, 0.045, 'Sandbag (burlap)'), RR('sand', x + 0.0015, y + 0.0015, w - 0.003, h - 0.003, 0.0435, 'Sand'));
        for (let k = 0; k < 8; k++) {
          const y = k * 0.13;
          if (k % 2 === 0) { bag(0.0, y, 0.32, 0.13); bag(0.33, y, 0.32, 0.13); } else bag(0.0, y, 0.65, 0.13);
        }
        return out;
      })(),
    },
    {
      id: 'hesco-wall', cat: 'Fortifications', name: 'HESCO barrier', scene: 'desert',
      blurb: 'A MIL 7 basket: wire mesh lined with fabric and filled with 2.1 m of sand. The wall around every forward base.',
      fact: 'HESCO baskets were invented in the late 1980s to hold back floods. Armies found a few metres of sand stops most things that fly.',
      view: [-1.2, -0.2, 3.9, 3.0], aim: [0.0, 1.1, 0], ammo: 'rpg7', range: 200,
      tests: ['r50', 'r145', 'c30', 'rpg7', 'at4', 'kornet', 'k120', 'k155'],
      goal: goal(2.14, 0.0, 1.7, 2.7, 'Compound'),
      people: [{ name: 'Soldier', pose: 'stand', s: 0.99, x: 2.465, y: 0, gear: { helmet: 'aramid' } }],
      parts: [
        ground(-1.2, 3.9, 0.2, 'sand', 'Sand'),
        ...box('plastic', 0.0, 0.0, 2.13, 2.21, 0.002, 'Geotextile liner', 'sand', 'Sand fill'),
        R('mild', -0.004, 0.0, 0.004, 2.21, 'Steel mesh', G), R('mild', 2.13, 0.0, 0.004, 2.21, 'Steel mesh', G),
        R('mild', 1.065, 0.0, 0.004, 2.21, 'Mesh divider', G),
        R('mild', 2.9, 0.0, 1.0, 2.6, 'Living container', G),
      ],
    },
    {
      id: 'jersey-barrier', cat: 'Fortifications', name: 'Jersey barrier', scene: 'street',
      blurb: 'The sloped concrete barrier from every motorway and checkpoint. Duck behind it. Is it cover or just concealment?',
      fact: 'The shape was designed in New Jersey in the 1950s so car wheels ride up the slope instead of the car flipping over.',
      view: [-0.75, -0.1, 1.55, 1.25], aim: [0.1736, 0.5, 0], ammo: 'r50', range: 50,
      tests: ['p9', 'r556', 'r308', 'r50', 'r50ap', 'c30', 'rpg7', 'k155'],
      goal: goal(0.62, 0.0, 0.9, 0.8, 'Hiding place'),
      people: [{ name: 'Person', pose: 'crouch', s: 0.8, x: 0.972, y: 0 }],
      parts: [
        ground(-0.75, 1.55, 0.1, 'asphalt', 'Road'),
        P('rconcrete', [[0, 0], [0.61, 0], [0.61, 0.076], [0.48, 0.254], [0.381, 0.813], [0.229, 0.813], [0.13, 0.254], [0, 0.076]], 'Reinforced concrete'),
        ...[[0.09, 0.1], [0.52, 0.1], [0.2, 0.42], [0.41, 0.42], [0.25, 0.74], [0.36, 0.74]].map(([x, y]) => C('mild', x, y, 0.008, 'Rebar', { n: 10 })),
      ],
    },
    {
      id: 'ww2-casemate', cat: 'Fortifications', name: 'Atlantic Wall casemate', scene: 'sea',
      blurb: 'A coastal gun room behind two metres of reinforced concrete, with two more overhead. Battleships off the beach.',
      fact: 'On D-Day naval guns fired thousands of shells at the Atlantic Wall, yet many casemates had to be taken by men on foot.',
      view: [-3.5, -1.2, 8.0, 5.8], aim: [0.0, 1.8, 0], ammo: 'k16', range: 2000,
      tests: ['k88', 'at4', 'k155', 'kornet', 'k120du', 'k16', 'railgun', 'cruise'],
      goal: goal(2.0, 0.0, 4.0, 2.6, 'Gun room'),
      parts: [
        ground(-3.5, 8.0, 1.2, 'sand', 'Sand'),
        R('rconcrete', 0, -1.0, 7.0, 1.0, 'Floor slab'),
        ...slabsX('rconcrete', 0, 0, 2.0, 2.6, 5, 'Front wall (2 m)'), rebar(0, 0, 2.0, 2.6, 0.5, 0.52, 0.026),
        ...slabsY('rconcrete', 0, 2.6, 7.0, 2.0, 5, 'Roof (2 m)'), rebar(0, 2.6, 7.0, 2.0, 1.0, 0.5, 0.026),
        R('rconcrete', 6.0, 0, 1.0, 2.6, 'Rear wall'),
        P('sand', [[-3.0, 0], [0, 0], [0, 1.3]], 'Sand berm'),
        P('sand', [[-0.4, 4.6], [7.4, 4.6], [6.8, 5.1], [0.2, 5.1]], 'Sand and turf cover'),
        R('mild', 2.6, 0.9, 2.2, 0.3, 'Gun barrel', G), RR('mild', 3.8, 0.0, 1.4, 1.3, 0.1, 'Gun carriage', G),
      ],
    },
    {
      id: 'aircraft-shelter', cat: 'Fortifications', name: 'Hardened aircraft shelter', scene: 'desert',
      blurb: 'A concrete arch, a sand cushion and a burster slab over a steel liner. A fighter jet waits inside. Bombs from above.',
      fact: 'In 1991 ordinary bombs bounced off Iraqi aircraft shelters. Laser-guided penetrator bombs went straight through them.',
      view: [-15, -1.5, 15, 15.5], aim: [0.0, 11.91, -80], ammo: 'blu109',
      tests: ['k155', 'mk82', 'mk84', 'cruise', 'blu109', 'gbu28', 'mop'],
      goal: goal(-6.0, 0.0, 12.0, 6.0, 'Aircraft'),
      parts: [
        ground(-15, 15, 1.5, 'sand', 'Sand'),
        R('rconcrete', -9, -0.4, 18, 0.4, 'Floor slab'),
        ...rings('hsconcrete', 0, 0, 11.31, 11.91, 0, 180, 2, 'Burster slab (0.6 m)'),
        ring('sand', 0, 0, 10.31, 11.31, 0, 180, 'Sand cushion (1 m)'),
        ...rings('rconcrete', 0, 0, 8.51, 10.31, 0, 180, 12, 'Reinforced concrete arch (1.8 m)'),
        ring('mild', 0, 0, 8.5, 8.51, 0, 180, 'Steel liner (10 mm)'),
        C('alu', 0, 2.1, 0.62, 'Fighter jet', FUEL(2500)), R('alu', -4.7, 1.85, 9.4, 0.14, 'Wings', FUEL(1500)),
        P('alu', [[-0.1, 2.6], [0.1, 2.6], [0.1, 5.0], [-0.1, 5.0]], 'Tail fin', G),
        R('mild', -0.08, 0, 0.16, 1.5, 'Nose gear', G), R('mild', -1.2, 0, 0.12, 1.85, 'Main gear', G), R('mild', 1.08, 0, 0.12, 1.85, 'Main gear', G),
      ],
    },
    {
      id: 'blast-door', cat: 'Fortifications', name: 'Mountain blast doors', scene: 'snow',
      blurb: 'Two steel-clad concrete doors, each 90 cm thick and 25 tonnes, in a granite tunnel. The command centre lies behind.',
      fact: 'The blast doors of NORAD at Cheyenne Mountain are so well balanced that one person can swing 25 tonnes shut.',
      view: [-2.5, -1.5, 11.5, 7.0], aim: [2.0, 1.6, 0], ammo: 'kornet', range: 200,
      tests: ['r50', 'rpg7', 'at4', 'kornet', 'k120du', 'railgun', 'cruise', 'k16'],
      goal: goal(6.92, 0.0, 4.5, 3.9, 'Inside the mountain'),
      parts: [
        R('granite', -2.5, 4.0, 14, 3.0, 'Granite'), R('granite', -2.5, -1.5, 14, 1.2, 'Granite'),
        R('concrete', -2.5, -0.3, 14, 0.3, 'Tunnel floor'),
        R('plate', 2.0, 0, 0.025, 4.0, 'Steel face (25 mm)'), R('rconcrete', 2.025, 0, 0.86, 4.0, 'Concrete core (86 cm)'),
        R('plate', 2.885, 0, 0.025, 4.0, 'Steel back (25 mm)'),
        R('plate', 6.0, 0, 0.025, 4.0, 'Steel face (25 mm)'), R('rconcrete', 6.025, 0, 0.86, 4.0, 'Concrete core (86 cm)'),
        R('plate', 6.885, 0, 0.025, 4.0, 'Steel back (25 mm)'),
        ...[0.4, 1.0, 2.2, 2.8, 3.4].map(y => C('mild', 2.455, y, 0.016, 'Rebar', { n: 10 })),
        ...[0.4, 1.0, 2.2, 2.8, 3.4].map(y => C('mild', 6.455, y, 0.016, 'Rebar', { n: 10 })),
        box('mild', 8.2, 0.0, 3.0, 3.2, 0.02, 'Building on springs', 'air', 'Room', G),
      ],
    },
    {
      id: 'castle-wall', cat: 'Fortifications', name: 'Castle curtain wall', scene: 'castle',
      blurb: 'Dressed limestone faces with a rubble-and-mortar core, 2.6 m thick, behind a moat. Bring up the guns.',
      fact: 'Cannon ended the age of tall castle walls. Forts got low and thick, with earth banks that swallowed the shot.',
      view: [-7.5, -1.5, 8.5, 9.4], aim: [0.0, 3.0, 0], ammo: 'cannonball', range: 300,
      tests: ['longbow', 'musket', 'cannonball', 'k88', 'k155', 'rpg7', 'k16', 'railgun'],
      goal: goal(2.62, 0.05, 4.8, 4.0, 'Inner bailey'),
      parts: [
        ground(-7.5, 8.5, 1.5, 'soil', 'Ground'),
        R('water', -6.5, -1.4, 4.6, 1.25, 'Moat'),
        P('limestone', [[-0.7, 0], [0.01, 0], [0.01, 1.8]], 'Battered plinth'),
        R('limestone', 0.0, 0.0, 0.45, 7.0, 'Ashlar facing (limestone)'),
        R('gravel', 0.45, 0.0, 1.7, 7.0, 'Rubble and lime-mortar core'),
        R('limestone', 2.15, 0.0, 0.45, 7.0, 'Inner facing'),
        R('limestone', 0.0, 7.0, 0.6, 1.9, 'Merlon'), R('limestone', 2.3, 7.0, 0.3, 0.9, 'Rear parapet'),
        R('oak', 0.6, 7.0, 1.7, 0.06, 'Wall-walk'),
        P('oak', [[4.2, 0], [8.5, 0], [8.5, 3.2], [6.35, 4.6], [4.2, 3.2]], 'Timber hall', G),
      ],
    },
    {
      id: 'log-palisade', cat: 'Fortifications', name: 'Log palisade', scene: 'forest',
      blurb: 'A wall of 30 cm pine logs, sharpened at the top, with defenders on a fire step behind it.',
      fact: 'Frontier forts were built from logs because they were free and fast. Against arrows and muskets they worked.',
      view: [-2.6, -0.3, 3.0, 3.6], aim: [0.0, 2.2, 0], ammo: 'musket', range: 50,
      tests: ['longbow', 'musket', 'p9', 'slug', 'r308', 'r50', 'cannonball'],
      goal: goal(0.43, 1.62, 1.1, 1.36, 'Defenders'),
      people: [{ name: 'Defender', pose: 'kneel', s: 0.93, head: [0.8, 2.75] }],
      parts: [
        ground(-2.6, 3.0, 0.8, 'soil', 'Ground'),
        P('soil', [[-1.2, 0], [0.01, 0], [0.01, 0.5]], 'Earth bank'),
        P('pine', [[0, -0.8], [0.3, -0.8], [0.3, 3.0], [0.15, 3.35], [0, 3.0]], 'Pine log (30 cm)'),
        R('oak', 0.3, 0.6, 0.12, 0.15, 'Cross rail'), R('oak', 0.3, 2.62, 0.12, 0.15, 'Cross rail'),
        R('pine', 0.42, 1.55, 1.3, 0.06, 'Fire step'), R('pine', 1.6, 0.0, 0.12, 1.55, 'Post'),
      ],
    },
    {
      id: 'reactor-containment', cat: 'Fortifications', name: 'Reactor containment', scene: 'field',
      blurb: '1.2 m of post-tensioned concrete with a steel liner, wrapped around a nuclear reactor. Built to hold, not to fight.',
      fact: 'Containment walls are squeezed by steel tendons pulled to hundreds of tonnes each, so the concrete never goes into tension.',
      view: [-5.5, -1.2, 10.5, 9.5], aim: [0.0, 3.25, 0], ammo: 'kornet', range: 200,
      tests: ['r50', 'rpg7', 'at4', 'kornet', 'k120du', 'railgun', 'k16', 'cruise'],
      goal: goal(1.21, 0.1, 8.0, 5.85, 'Inside containment'),
      parts: [
        ground(-5.5, 10.5, 1.2, 'soil', 'Ground'),
        R('rconcrete', -0.6, -1.2, 11.1, 1.2, 'Base mat'),
        R('hsconcrete', 0.0, 0.0, 1.2, 9.0, 'Post-tensioned concrete (1.2 m)'),
        ...[0.75, 1.75, 2.75, 3.75, 4.75, 5.75, 6.75, 7.75].map(y => C('hsla', 0.6, y, 0.05, 'Tendon duct', { n: 12 })),
        ring('hsconcrete', 20.6, 9.0, 19.5, 20.6, 152, 180, 'Dome'),
        R('mild', 1.2, 0.0, 0.006, 9.0, 'Steel liner (6 mm)'), ring('mild', 20.6, 9.0, 19.494, 19.5, 152, 180, 'Steel liner'),
        R('rconcrete', 1.206, 6.0, 9.3, 0.6, 'Operating floor'),
        R('mild', 4.8, 0.0, 3.6, 9.5, 'Steam generator', G),
        R('mild', 1.4, 8.6, 9.1, 0.5, 'Polar crane', G),
      ],
    },

    // ================================================================== AIR & SPACE
    {
      id: 'airliner-windshield', cat: 'Air & space', name: 'Airliner windshield', scene: 'sky',
      blurb: 'Three plies of toughened glass and two vinyl layers, raked back 50 degrees. A 1.8 kg bird at take-off speed.',
      fact: 'Windshields are certified by firing a dead chicken at them from a gas cannon. Heater film keeps the vinyl tough.',
      view: [-1.25, 0.4, 1.95, 2.15], aim: [0.417, 1.35, 0], ammo: 'chicken', range: 5,
      tests: ['chicken', 'hail', 'golf', 'brick', 'p9', 'r308', 'cannonball'],
      goal: goal(0.85, 1.2, 1.0, 0.45, 'Pilots'),
      people: [{ name: 'Pilot', pose: 'pilot', s: 0.95, x: 1.55, y: 0.8 }],
      parts: [
        P('plastic', [[-1.23, 0.74], [-1.17, 0.64], [-1.07, 0.56], [-0.92, 0.51], [-0.75, 0.49], [-0.75, 0.99], [-0.92, 0.97], [-1.07, 0.92], [-1.17, 0.84]], 'Radome (fibreglass)'),
        seg('alu', -0.75, 0.49, -0.75, 0.99, 0.004, 'Forward bulkhead'),
        seg('alu', -0.75, 0.99, -0.06, 1.0, 0.003, 'Nose skin'), seg('alu', -0.75, 0.49, 1.95, 0.46, 0.003, 'Belly skin'),
        R('electronics', -0.7, 0.5, 0.85, 0.09, 'Avionics bay', G),
        R('alu', -0.06, 0.95, 0.16, 0.05, 'Windshield frame'),
        ...slope(0, 1.0, 1.0, 1.65, 50, [
          ['tglass', 0.003, 'Outer glass ply (3 mm)'], ['plastic', 0.006, 'Vinyl interlayer + heater'],
          ['tglass', 0.009, 'Structural glass ply (9 mm)'], ['plastic', 0.0015, 'Vinyl interlayer'],
          ['tglass', 0.009, 'Structural glass ply (9 mm)'],
        ]),
        seg('alu', 0.775, 1.65, 1.95, 1.96, 0.003, 'Fuselage skin'),
        P('plastic', [[0.35, 0.75], [0.95, 0.75], [0.95, 1.17], [0.6, 1.17]], 'Instrument panel'),
        R('alu', 0.2, 0.6, 1.75, 0.02, 'Cockpit floor'),
        P('foam', [[1.3, 0.62], [1.8, 0.62], [1.8, 1.45], [1.68, 1.45], [1.68, 0.795], [1.2, 0.795], [1.2, 0.72], [1.3, 0.72]], 'Pilot seat', G),
      ],
    },
    {
      id: 'a10-tub', cat: 'Air & space', name: 'A-10 titanium bathtub', scene: 'sky',
      blurb: 'The A-10 pilot sits in a tub of titanium up to 38 mm thick. Ground fire from below. Does it reach the pilot?',
      fact: 'The A-10 tub weighs over 500 kg. Pilots have flown home with the tub dented and the jet half shot away.',
      view: [-1.9, -0.55, 1.6, 2.1], aim: [-0.744, 0.45, 15], ammo: 'r145', range: 500,
      tests: ['r762x39', 'r50', 'r145', 'c20', 'c25', 'c30', 'rpg7'],
      goal: goal(-0.51, -0.03, 1.02, 1.6, 'Pilot'),
      people: [{ name: 'Pilot', pose: 'pilot', view: 'front', f: 1, s: 1.1, x: 0, y: 0.15, gear: { helmet: 'aramid' } }],
      parts: [
        P('alu', [...ell(0, 1.15, 0.85, 1.45, 180, 360, 24), ...ell(0, 1.15, 0.8484, 1.4484, 360, 180, 24)], 'Fuselage skin'),
        P('acrylic', [...ell(0, 1.15, 0.55, 0.7, 0, 180, 18), ...ell(0, 1.15, 0.538, 0.688, 180, 0, 18)], 'Canopy (acrylic)'),
        seg('alu', -0.85, 1.15, -0.55, 1.15, 0.004, 'Canopy sill'), seg('alu', 0.55, 1.15, 0.85, 1.15, 0.004, 'Canopy sill'),
        R('electronics', -0.62, -0.05, 0.14, 0.25, 'Avionics', G), R('electronics', 0.5, -0.05, 0.14, 0.25, 'Avionics', G),
        R('ti', -0.56, -0.085, 1.12, 0.025, 'Titanium tub floor'),
        R('ti', -0.56, -0.06, 0.038, 0.85, 'Titanium side (38 mm)'), R('ti', -0.56, 0.79, 0.025, 0.36, 'Titanium side (25 mm)'),
        R('ti', 0.522, -0.06, 0.038, 0.85, 'Titanium side (38 mm)'), R('ti', 0.535, 0.79, 0.025, 0.36, 'Titanium side (25 mm)'),
        R('aramidc', -0.522, -0.035, 0.008, 1.18, 'Nylon spall curtain'), R('aramidc', 0.514, -0.035, 0.008, 1.18, 'Nylon spall curtain'),
        R('mild', -0.25, -0.06, 0.5, 0.21, 'Ejection seat', G),
      ],
    },
    {
      id: 'airliner-fuselage', cat: 'Air & space', name: 'Gunshot inside an airliner', scene: 'sky',
      blurb: 'A shot fired across the cabin at the wall: a trim panel, an insulation blanket and 1.6 mm of aluminium. Does it hole the plane?',
      fact: 'A bullet hole will not suck anyone out. Cabin air leaks slowly and the packs keep up. Movies get this badly wrong.',
      view: [-1.3, -0.1, 4.0, 3.95], aim: [0.663, 2.0, 180], ammo: 'p9', range: 3,
      tests: ['p9', 'p9hp', 'p22', 'p380', 'pellet', 'bb', 'airsoft'],
      goal: goal(-1.25, 0.6, 1.7, 2.8, 'Open sky'),
      people: false, // the shot crosses the cabin at head height: nobody sits in its path
      parts: [
        ring('alu', 2.4, 1.9, 1.8784, 1.88, 0, 180, 'Skin (1.6 mm aluminium)', 90),
        ring('alu', 2.4, 1.9, 1.8784, 1.88, 180, 360, 'Skin (1.6 mm aluminium)', 90),
        ring('foam', 2.4, 1.9, 1.8, 1.86, 100, 262, 'Insulation blanket'),
        ring('plastic', 2.4, 1.9, 1.74, 1.744, 118, 236, 'Sidewall panel'),
        R('acrylic', 0.66, 2.15, 0.06, 0.34, 'Window (next row)', G),
        R('cfrp', 0.75, 0.98, 3.4, 0.012, 'Floor panel'), R('alu', 0.75, 0.82, 3.4, 0.16, 'Floor beams', G),
        box('plastic', 0.86, 2.72, 0.85, 0.5, 0.004, 'Overhead bin'),
        R('foam', 0.95, 0.992, 1.55, 1.05, 'Seat row', G),
        R('alu', 1.2, 0.2, 1.6, 0.6, 'Cargo container', G),
      ],
    },
    {
      id: 'heli-seat', cat: 'Air & space', name: 'Helicopter armoured seat', scene: 'sky',
      blurb: 'Ground fire from below, up through the belly and the floor into a boron carbide seat bucket. Does it reach the pilot?',
      fact: 'Boron carbide is one of the hardest materials made and is lighter than aluminium: that is why aircraft seats use it.',
      view: [-1.6, -0.35, 1.6, 2.1], aim: [-0.204, 0.0, 70], ammo: 'r762ap', range: 100,
      tests: ['p9', 'r556', 'r762x39', 'r308', 'r762ap', 'r50', 'r145'],
      goal: goal(-0.24, 0.635, 0.48, 0.75, 'Pilot'),
      people: [{ name: 'Pilot', pose: 'pilot', view: 'front', f: 1, s: 1.0, x: 0, y: 0.71, gear: { helmet: 'aramid' } }],
      parts: [
        shell('alu', rrect(-1.15, 0.0, 2.3, 2.2, 0.5, 4), 0.0012, 'Fuselage skin', 'air', 'Cabin'),
        R('alu', -0.6, 0.0012, 0.004, 0.3, 'Keel beam'), R('alu', 0.6, 0.0012, 0.004, 0.3, 'Keel beam'),
        ...stackY(-1.1, 0.33, 2.2, [['alu', 0.0005, 'Floor skin'], ['honeycomb', 0.019, 'Honeycomb floor core'], ['alu', 0.0005, 'Floor skin']]),
        R('mild', -0.23, 0.33, 0.025, 0.22, 'Seat strut'), R('mild', 0.205, 0.33, 0.025, 0.22, 'Seat strut'),
        ...stackY(-0.25, 0.63, 0.5, [['foam', 0.06, 'Seat cushion'], ['aramidc', 0.008, 'Aramid backing'], ['b4c', 0.01, 'Boron carbide plate (10 mm)']]),
        R('b4c', -0.27, 0.552, 0.02, 0.5, 'Side armour'), R('b4c', 0.25, 0.552, 0.02, 0.5, 'Side armour'),
        R('mild', -0.03, 0.33, 0.06, 0.18, 'Cyclic stick', G),
      ],
    },
    {
      id: 'satellite-panel', cat: 'Air & space', name: 'Satellite honeycomb panel', scene: 'space', medium: 'vacuum',
      blurb: 'Insulation blanket, a carbon-skinned aluminium honeycomb panel, then an electronics box. Debris at orbital speed.',
      fact: 'Over 30,000 pieces of tracked debris circle the Earth. A 1 cm bolt carries the energy of a car at motorway speed.',
      view: [-0.08, -0.085, 0.18, 0.085], aim: [-0.0063, 0.0, 0], ammo: 'debris', range: 0,
      tests: ['meteor', 'debris', 'slingshot', 'p9', 'r556', 'r50'],
      goal: goal(0.0515, -0.0485, 0.097, 0.097, 'Electronics'),
      parts: [
        R('nextel', -0.0063, -0.075, 0.0003, 0.15, 'Beta cloth'), R('foam', -0.006, -0.075, 0.005, 0.15, 'Multi-layer insulation'),
        ...stackX(0, -0.075, 0.15, [['cfrp', 0.0005, 'Carbon facesheet (0.5 mm)'], ['honeycomb', 0.025, 'Aluminium honeycomb (25 mm)'], ['cfrp', 0.0005, 'Carbon facesheet (0.5 mm)']]),
        R('alu', 0.026, 0.044, 0.024, 0.004, 'Bracket'), R('alu', 0.026, -0.048, 0.024, 0.004, 'Bracket'),
        ...box('alu', 0.05, -0.05, 0.1, 0.1, 0.0015, 'Electronics box (1.5 mm Al)', 'air', 'Box interior'),
        ...[0.072, 0.098, 0.124].map(x => R('electronics', x, -0.045, 0.0016, 0.09, 'Circuit board')),
      ],
    },
    {
      id: 'heat-shield', cat: 'Air & space', name: 'Capsule heat shield', scene: 'space', medium: 'vacuum',
      blurb: 'Five centimetres of ablator on a carbon-and-honeycomb carrier, then a gap and the crew cabin. Something hits it in orbit.',
      fact: 'An ablator works by burning away: the char layer carries heat off with it. Orion uses Avcoat, the Apollo recipe.',
      view: [-3.6, -0.9, 3.6, 3.9], aim: [-0.1, 0.0008, 80], ammo: 'debris', range: 0,
      tests: ['meteor', 'debris', 'slingshot', 'p9', 'r308', 'r50'],
      goal: goal(-1.25, 0.33, 2.5, 1.5, 'Crew cabin'),
      people: [-0.75, 0.75].map(x => ({ name: 'Astronaut', pose: 'pilot', view: 'front', f: 1, s: 1.0, x, y: 0.48 })),
      parts: [
        shell('cfrp', [[-2.5, 0.55], [2.5, 0.55], [1.0, 3.3], [-1.0, 3.3]], 0.03, 'Backshell (tiles on carbon)', 'vacuum', 'Unpressurised gap'),
        shell('alu', [[-2.1, 0.32], [2.1, 0.32], [0.85, 2.95], [-0.85, 2.95]], 0.006, 'Pressure vessel (6 mm Al-Li)', 'air', 'Crew cabin'),
        R('cfrp', -0.45, 3.3, 0.9, 0.4, 'Docking tunnel', G),
        ring('ablator', 0, 6, 5.95, 6.0, 245.4, 294.6, 'Avcoat ablator (50 mm)', 40),
        ring('cfrp', 0, 6, 5.946, 5.95, 245.4, 294.6, 'Carbon carrier skin', 40),
        ring('honeycomb', 0, 6, 5.916, 5.946, 245.4, 294.6, 'Honeycomb carrier', 40),
        ring('cfrp', 0, 6, 5.912, 5.916, 245.4, 294.6, 'Carbon carrier skin', 40),
        R('foam', -1.05, 0.34, 0.6, 0.14, 'Crew seat', G), R('foam', 0.45, 0.34, 0.6, 0.14, 'Crew seat', G),
      ],
    },
    {
      id: 'lm-wall', cat: 'Air & space', name: 'Apollo lunar module wall', scene: 'space', medium: 'vacuum',
      blurb: 'A foil-thin meteor shield, a Mylar blanket, then a 0.3 mm aluminium pressure skin. Two astronauts lived inside it.',
      fact: 'Parts of the LM cabin wall were thinner than three sheets of kitchen foil. A dropped screwdriver could have holed it.',
      view: [-0.05, -0.035, 0.11, 0.065], aim: [0.0, 0.005, 0], ammo: 'pubdart', range: 0,
      tests: ['pubdart', 'blowdart', 'airsoft', 'bb', 'pellet', 'p22', 'meteor'],
      goal: goal(0.0504, -0.03, 0.055, 0.09, 'Cabin', 0.2),
      parts: [
        R('alu', 0.0, -0.035, 0.00015, 0.1, 'Meteor shield (0.15 mm Al)'),
        R('foam', 0.014, -0.035, 0.022, 0.1, 'Mylar and Kapton blanket'),
        R('alu', 0.05, -0.035, 0.0003, 0.1, 'Pressure skin (0.3 mm Al)'),
        R('alu', 0.0503, 0.04, 0.01, 0.003, 'Stiffener'), R('alu', 0.0503, -0.032, 0.01, 0.003, 'Stiffener'),
        R('alu', 0.0, 0.045, 0.0503, 0.002, 'Standoff', G),
      ],
    },
    {
      id: 'spacesuit', cat: 'Air & space', name: 'Spacesuit arm', scene: 'space', medium: 'vacuum',
      blurb: 'A spacewalk sleeve: Kevlar-Nomex fabric, Mylar insulation, a restraint layer and a rubber bladder. Can a sharp point hole it?',
      fact: 'A spacesuit has about 14 layers. A small puncture is survivable: a backup oxygen pack can feed a leak for around 30 minutes.',
      view: [-0.05, -0.068, 0.17, 0.068], aim: [0.0, 0.0, 0], ammo: 'pubdart', range: 0,
      tests: ['airsoft', 'paintball', 'golf', 'pubdart', 'bb', 'crossbow', 'p22'],
      goal: goal(0.0062, -0.06, 0.1093, 0.12, 'Pressurised interior', 0.2),
      parts: (() => {
        const L = [['nextel', 0.0006, 'Ortho-fabric (Kevlar, Nomex, Gore-Tex)'], ['foam', 0.004, 'Aluminised Mylar insulation'],
          ['rubber', 0.0004, 'Neoprene-coated nylon'], ['linen', 0.0006, 'Dacron restraint layer'], ['rubber', 0.0005, 'Urethane bladder'],
          ['gap', 0.003], ['plastic', 0.002, 'Cooling garment tubes'], ['gap', 0.0046]];
        const out = [...stackX(0, -0.065, 0.13, L)];
        out.push(RR('gel', 0.0161, -0.065, 0.09, 0.13, 0.01, 'Arm (muscle and bone)'));
        out.push(...stackX(0.1061, -0.065, 0.13, L.slice().reverse()));
        return out;
      })(),
    },
    {
      id: 'moon-base', cat: 'Air & space', name: 'Moon base under regolith', scene: 'space', medium: 'vacuum',
      blurb: 'An aluminium habitat buried under two metres of Moon dirt. Nothing burns up on the way down here. What gets through?',
      fact: 'The Moon has no air to slow meteoroids, so they hit at 20 km/s or more. Two metres of regolith also blocks most radiation.',
      view: [-9.0, -1.0, 9.0, 9.0], aim: [0.0, 6.0, -70], ammo: 'debris', range: 0,
      tests: ['meteor', 'debris', 'r50', 'k120', 'railgun', 'rods'],
      goal: goal(-1.4, 1.0, 2.8, 2.4, 'Crew quarters'),
      parts: [
        ground(-9.0, 9.0, 1.0, 'sand', 'Lunar regolith'),
        P('sand', [[-7.5, 0], [7.5, 0], [3.0, 6.0], [-3.0, 6.0]], 'Regolith cover (2 m)'),
        C('foam', 0, 2.0, 2.06, 'Insulation blanket', { n: 40 }), C('alu', 0, 2.0, 2.0, 'Habitat shell (5 mm Al)', { n: 40 }),
        C('air', 0, 2.0, 1.995, 'Habitat air', { n: 40 }),
        R('alu', -1.75, 0.95, 3.5, 0.04, 'Floor'),
        RR('foam', -1.3, 0.99, 0.9, 0.55, 0.08, 'Bunk', G), RR('electronics', 0.5, 0.99, 0.8, 1.6, 0.05, 'Life support rack', G),
        P('alu', [[5.2, 0], [7.8, 0], [7.2, 1.2], [5.8, 1.2]], 'Lander', FUEL(2000)), R('alu', 6.1, 1.2, 0.8, 1.0, 'Lander cabin', G),
      ],
    },
  ]);
})(typeof self !== 'undefined' ? self : this);
