/* BREACH maps: helpers + the first maps. More maps live in maps-*.js and call BreachMaps.add([...]).
   Units: metres, x to the right, y UP, ground usually at y = 0. Shots come from the left by default.
   Later parts are drawn on top AND override earlier parts for physics, so "solid box + air box inside" = hollow box. */
(function (root) {
  'use strict';
  const H = {};
  H.R = (m, x, y, w, h, label, o) => Object.assign({ m, r: [x, y, w, h], label }, o);
  H.Rot = (m, cx, cy, w, h, deg, label, o) => Object.assign({ m, r: [cx - w / 2, cy - h / 2, w, h], rot: deg, label }, o);
  H.P = (m, pts, label, o) => Object.assign({ m, poly: pts, label }, o);
  H.C = (m, cx, cy, r, label, o) => Object.assign({ m, c: [cx, cy, r], label }, o);
  H.rrect = (x, y, w, h, r, n) => {
    r = Math.min(r, w / 2, h / 2); n = n || 4;
    const pts = [], cs = [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]];
    for (const [cx, cy, a0] of cs) for (let i = 0; i <= n; i++) { const a = (a0 + i * 90 / n) * Math.PI / 180; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  };
  H.RR = (m, x, y, w, h, rad, label, o) => H.P(m, H.rrect(x, y, w, h, rad), label, o);
  // inset a CONVEX polygon by t
  H.inset = (pts, t) => {
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    const s = a > 0 ? 1 : -1, n = pts.length, lines = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l * s, ny = dx / l * s;
      lines.push([p[0] + nx * t, p[1] + ny * t, dx, dy]);
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const L1 = lines[(i - 1 + n) % n], L2 = lines[i];
      const den = L1[2] * L2[3] - L1[3] * L2[2];
      if (Math.abs(den) < 1e-12) { out.push([L2[0], L2[1]]); continue; }
      const u = ((L2[0] - L1[0]) * L2[3] - (L2[1] - L1[1]) * L2[2]) / den;
      out.push([L1[0] + L1[2] * u, L1[1] + L1[3] * u]);
    }
    return out;
  };
  // hollow shape: outer solid + inner fill (air by default) inset by t
  H.shell = (m, pts, t, label, inner, innerLabel) => [H.P(m, pts, label), H.P(inner || 'air', H.inset(pts, t), innerLabel || 'Air')];
  H.box = (m, x, y, w, h, t, label, inner, innerLabel) => [H.R(m, x, y, w, h, label), H.R(inner || 'air', x + t, y + t, w - 2 * t, h - 2 * t, innerLabel || 'Air')];
  H.tube = (m, cx, cy, r, t, label, inner) => [H.C(m, cx, cy, r, label), H.C(inner || 'air', cx, cy, r - t, inner === 'water' ? 'Water' : 'Air')];
  // slabs side by side going right from x: layers [mat, thickness, label] ('gap' = empty space)
  H.stackX = (x, y, h, layers) => {
    const out = [];
    for (const [m, t, label] of layers) { if (m !== 'gap') out.push(H.R(m, x, y, t, h, label)); x += t; }
    out.end = x;
    return out;
  };
  // slabs going DOWN from the top y (for roofs and floors hit from above)
  H.stackY = (x, y, w, layers) => {
    const out = [];
    for (const [m, t, label] of layers) { y -= t; if (m !== 'gap') out.push(H.R(m, x, y, w, t, label)); }
    out.end = y;
    return out;
  };
  // round bars (rebar) in a grid inside a rectangle
  H.rebar = (x, y, w, h, sx, sy, dia, mat) => {
    const out = [];
    for (let px = x + sx / 2; px < x + w; px += sx) for (let py = y + sy / 2; py < y + h; py += sy) out.push(H.C(mat || 'mild', px, py, dia / 2, 'Rebar', { n: 10 }));
    return out;
  };
  // slat cage: an air zone that catches wide warheads, plus the steel bars
  H.slats = (x, y0, y1, depth, bar, gap) => {
    const out = [H.R('slatgap', x, y0, depth, y1 - y0, 'Slat cage', { gap })];
    for (let y = y0; y + bar <= y1 + 1e-9; y += bar + gap) out.push(H.R('mild', x, y, depth, bar, 'Slat bar'));
    return out;
  };
  H.ground = (x0, x1, depth, m, label) => H.R(m || 'soil', x0, -(depth || 0.6), x1 - x0, depth || 0.6, label || 'Ground', { bg: true });
  H.goal = (x, y, w, h, label, minE) => ({ x, y, w, h, label, minE });

  const LIST = [];
  const add = arr => { for (const m of arr) LIST.push(m); };
  const { R, P, C, RR, box, tube, stackX, stackY, rebar, slats, ground, goal, Rot } = H;

  // ------------------------------------------------------------------ first maps
  add([
    {
      id: 'car-door', cat: 'Cars & trucks', name: 'Sedan door', scene: 'street',
      blurb: 'Two 0.8 mm steel skins, a side-impact beam and a plastic trim panel. Movies say cover. Is it?',
      fact: 'Ordinary car doors are thin pressed steel. Almost every handgun round goes through both skins.',
      view: [-0.75, -0.12, 2.55, 1.75], aim: [0.0, 0.62, 0], ammo: 'p9', range: 10,
      tests: ['p22', 'p9', 'r556', 'bb', 'longbow', 'baseball', 'buck'],
      goal: goal(0.13, 0.36, 1.54, 1.0, 'Cabin'),
      people: [{ name: 'Driver', pose: 'sitlow', view: 'front', f: 1, s: 0.88, x: 0.483, y: 0.306 }, { name: 'Passenger', pose: 'sitlow', view: 'front', f: 1, s: 0.88, x: 1.317, y: 0.306 }],
      parts: [
        ground(-0.75, 2.55, 0.12, 'asphalt', 'Road'),
        RR('rubber', 0.02, 0, 0.24, 0.62, 0.07, 'Tyre'), RR('alu', 0.06, 0.12, 0.16, 0.38, 0.03, 'Wheel rim'),
        RR('rubber', 1.54, 0, 0.24, 0.62, 0.07, 'Tyre'), RR('alu', 1.58, 0.12, 0.16, 0.38, 0.03, 'Wheel rim'),
        box('mild', 0.0, 0.26, 0.13, 0.08, 0.0015, 'Sill'), box('mild', 1.67, 0.26, 0.13, 0.08, 0.0015, 'Sill'),
        R('mild', 0.13, 0.3, 1.54, 0.001, 'Floor pan'),
        R('mild', 0.12, 1.38, 1.56, 0.0008, 'Roof'), R('foam', 0.12, 1.355, 1.56, 0.025, 'Headliner'),
        // left door
        P('mild', [[0.0, 0.34], [0.0008, 0.34], [0.0108, 0.95], [0.01, 0.95]], 'Door outer skin'),
        tube('hsla', 0.055, 0.56, 0.017, 0.0025, 'Side-impact beam'),
        R('mild', 0.07, 0.68, 0.0015, 0.2, 'Window regulator'),
        R('tglass', 0.036, 0.4, 0.004, 0.5, 'Window glass (lowered)'),
        R('mild', 0.1, 0.34, 0.0008, 0.61, 'Door inner panel'), R('plastic', 0.101, 0.34, 0.003, 0.61, 'Door trim'),
        P('tglass', [[0.012, 0.95], [0.016, 0.95], [0.09, 1.36], [0.086, 1.36]], 'Side window'),
        // seats & console
        R('mild', 0.24, 0.36, 0.003, 0.19, 'Seat frame'), R('foam', 0.243, 0.36, 0.48, 0.17, 'Seat cushion'), R('mild', 0.723, 0.36, 0.003, 0.19, 'Seat frame'),
        box('plastic', 0.82, 0.31, 0.16, 0.28, 0.003, 'Centre console'),
        R('mild', 1.074, 0.36, 0.003, 0.19, 'Seat frame'), R('foam', 1.077, 0.36, 0.48, 0.17, 'Seat cushion'), R('mild', 1.557, 0.36, 0.003, 0.19, 'Seat frame'),
        // right door
        R('plastic', 1.696, 0.34, 0.003, 0.61, 'Door trim'), R('mild', 1.699, 0.34, 0.0008, 0.61, 'Door inner panel'),
        tube('hsla', 1.745, 0.56, 0.017, 0.0025, 'Side-impact beam'),
        R('tglass', 1.76, 0.4, 0.004, 0.5, 'Window glass (lowered)'),
        P('mild', [[1.7992, 0.34], [1.8, 0.34], [1.79, 0.95], [1.7892, 0.95]], 'Door outer skin'),
        P('tglass', [[1.784, 0.95], [1.788, 0.95], [1.714, 1.36], [1.71, 1.36]], 'Side window'),
      ],
    },
    {
      id: 'engine-block', cat: 'Cars & trucks', name: 'Hide behind the engine', scene: 'street',
      blurb: 'Bumper, radiator, a cast-iron engine block, then the firewall. The classic action-movie cover.',
      fact: 'The engine block really is the best cover in a car: several centimetres of cast iron plus coolant.',
      view: [-0.7, -0.12, 2.6, 1.6], aim: [0.0, 0.62, 0], ammo: 'r556', range: 30,
      tests: ['p9', 'p44', 'r556', 'r308', 'r50', 'slug'],
      goal: goal(0.865, 0.3, 1.2, 0.68, 'Cabin'),
      parts: [
        ground(-0.7, 2.6, 0.12, 'asphalt', 'Road'),
        C('rubber', 0.6, 0.32, 0.32, 'Tyre'), C('alu', 0.6, 0.32, 0.2, 'Wheel rim'), C('air', 0.6, 0.32, 0.17),
        C('rubber', 2.25, 0.32, 0.32, 'Tyre'), C('alu', 2.25, 0.32, 0.2, 'Wheel rim'), C('air', 2.25, 0.32, 0.17),
        R('plastic', 0.0, 0.36, 0.004, 0.32, 'Bumper cover'), box('alu', 0.03, 0.42, 0.06, 0.12, 0.004, 'Crash beam'),
        R('plastic', 0.0, 0.68, 0.003, 0.24, 'Grille'),
        R('alu', 0.15, 0.42, 0.002, 0.46, 'Radiator fins'), R('water', 0.152, 0.42, 0.026, 0.46, 'Radiator coolant'), R('alu', 0.178, 0.42, 0.002, 0.46, 'Radiator fins'),
        tube('castiron', 0.24, 0.72, 0.03, 0.006, 'Exhaust manifold'),
        // transverse inline-4 block, cut through a cylinder
        R('castiron', 0.3, 0.38, 0.16, 0.48, 'Engine block'),
        R('water', 0.312, 0.46, 0.008, 0.36, 'Water jacket'), R('water', 0.44, 0.46, 0.008, 0.36, 'Water jacket'),
        R('air', 0.33, 0.5, 0.098, 0.32, 'Cylinder bore'), R('castal', 0.33, 0.5, 0.098, 0.07, 'Piston'),
        R('castal', 0.29, 0.86, 0.18, 0.1, 'Cylinder head'), R('castiron', 0.29, 0.3, 0.18, 0.08, 'Crankcase'),
        box('plastic', 0.5, 0.62, 0.12, 0.2, 0.004, 'Intake manifold'),
        box('battery', 0.66, 0.66, 0.16, 0.2, 0.002, 'Car battery', 'battery'),
        R('mild', 0.85, 0.28, 0.0012, 0.68, 'Firewall'), R('foam', 0.8512, 0.28, 0.012, 0.68, 'Sound insulation'),
        R('plastic', 0.9, 0.74, 0.28, 0.14, 'Dashboard'), tube('mild', 1.02, 0.8, 0.02, 0.0016, 'Dash crossbar'),
        P('mild', [[0.0, 0.92], [0.85, 0.97], [0.85, 0.9708], [0.0, 0.9208]], 'Bonnet'),
        P('lglass', [[0.86, 0.97], [0.866, 0.97], [1.45, 1.38], [1.444, 1.38]], 'Windscreen'),
        R('mild', 1.44, 1.38, 0.62, 0.0008, 'Roof'),
        R('mild', 0.86, 0.28, 1.2, 0.001, 'Floor pan'),
      ],
    },
    {
      id: 'vest-3a', cat: 'Armour & shields', name: 'Level IIIA vest', scene: 'range',
      blurb: '10 mm of woven aramid on a block of backing clay, the way body armour is certified.',
      fact: 'Soft armour is rated IIIA when it stops 9 mm and .44 Magnum. Rifle rounds go straight through.',
      view: [-0.55, 0.55, 0.65, 1.6], aim: [0.0, 1.1, 0], ammo: 'p9', range: 5,
      tests: ['p9', 'p44', 'p57', 'r556', 'r762x39', 'compound', 'buck'],
      goal: goal(0.011, 0.82, 0.16, 0.56, 'Clay behind the vest'),
      parts: [
        ground(-0.55, 0.65, 0.2, 'soil', 'Ground'),
        R('pine', 0.03, 0.0, 0.04, 0.8, 'Stand leg'), R('pine', 0.13, 0.0, 0.04, 0.8, 'Stand leg'),
        R('plywood', -0.02, 0.8, 0.24, 0.018, 'Shelf'),
        box('plywood', 0.01, 0.818, 0.18, 0.57, 0.012, 'Clay box', 'clay', 'Backing clay'),
        R('aramid', 0.0, 0.82, 0.01, 0.56, 'IIIA aramid panel (10 mm)'),
        R('linen', -0.003, 0.82, 0.003, 0.56, 'Carrier fabric'),
      ],
    },
    {
      id: 'plate-4', cat: 'Armour & shields', name: 'Level IV ceramic plate', scene: 'range',
      blurb: 'Alumina strike face over a polyethylene backer. Rated to stop armour-piercing rifle rounds.',
      fact: 'The ceramic shatters the hard core of an AP bullet; the polyethylene catches the pieces.',
      view: [-0.55, 0.55, 0.65, 1.6], aim: [0.0, 1.1, 0], ammo: 'r3006ap', range: 15,
      tests: ['r556', 'r855', 'r308', 'r762ap', 'r3006ap', 'r50', 'r50ap'],
      goal: goal(0.031, 0.84, 0.15, 0.5, 'Clay behind the plate'),
      parts: [
        ground(-0.55, 0.65, 0.2, 'soil', 'Ground'),
        R('pine', 0.05, 0.0, 0.04, 0.8, 'Stand leg'), R('pine', 0.15, 0.0, 0.04, 0.8, 'Stand leg'),
        R('plywood', 0.0, 0.8, 0.24, 0.018, 'Shelf'),
        box('plywood', 0.03, 0.818, 0.18, 0.55, 0.012, 'Clay box', 'clay', 'Backing clay'),
        R('rubber', 0.026, 0.84, 0.004, 0.5, 'Foam pad'),
        R('uhmwpe', 0.012, 0.84, 0.014, 0.5, 'Polyethylene backer (14 mm)'),
        R('alumina', 0.003, 0.84, 0.009, 0.5, 'Alumina strike face (9 mm)'),
        R('cfrp', 0.0, 0.84, 0.003, 0.5, 'Cover'),
      ],
    },
    {
      id: 'ar500', cat: 'Armour & shields', name: 'AR500 steel target', scene: 'range',
      blurb: 'A 3/8 inch (9.5 mm) hardened steel plate hanging on chains. Rated level III.',
      fact: 'Hard steel stops lead bullets by flattening them. Hardened AP cores and big calibres still punch it.',
      view: [-0.7, -0.1, 0.9, 1.5], aim: [0.0, 0.95, 0], ammo: 'r308', range: 100,
      tests: ['p9', 'p500', 'r556', 'r855', 'r308', 'r762ap', 'r50'],
      goal: goal(0.0096, 0.62, 0.5, 0.6, 'Behind the plate'),
      parts: [
        ground(-0.7, 0.9, 0.1, 'sand', 'Sand'),
        R('mild', 0.12, 0.0, 0.05, 1.42, 'Stand post'), R('mild', -0.3, 1.38, 0.5, 0.05, 'Cross bar'),
        R('mild', 0.0, 1.22, 0.004, 0.16, 'Chain'),
        R('ar500', 0.0, 0.62, 0.0095, 0.6, 'AR500 plate (9.5 mm)'),
      ],
    },
    {
      id: 'brick-wall', cat: 'Walls & buildings', name: 'Solid brick wall', scene: 'house',
      blurb: 'Two skins of brick with plaster on the inside. Old houses are built like this.',
      fact: 'Brick turns most bullets into dust and fragments, but heavy rifle rounds chew through one brick.',
      view: [-1.1, -0.1, 1.5, 1.5], aim: [0.0, 0.9, 0], ammo: 'r308', range: 50,
      tests: ['p9', 'r556', 'r308', 'r50', 'slug', 'rpg7', 'k155'],
      goal: goal(0.25, 0.05, 1.2, 1.4, 'Room'),
      parts: [
        ground(-1.1, 1.5, 0.12, 'soil', 'Ground'),
        R('concrete', -0.05, -0.12, 0.33, 0.17, 'Footing', { bg: true }),
        R('brick', 0.0, 0.05, 0.1, 1.45, 'Outer brick'), R('cmu', 0.1, 0.05, 0.01, 1.45, 'Mortar collar joint'),
        R('brick', 0.11, 0.05, 0.1, 1.45, 'Inner brick'), R('drywall', 0.21, 0.05, 0.015, 1.45, 'Plaster'),
        R('oak', 0.25, 0.05, 1.2, 0.022, 'Floorboards'),
      ],
    },
    {
      id: 'pine-boards', cat: 'Weird & wonderful', name: 'Twelve pine boards', scene: 'range',
      blurb: 'Twelve 19 mm pine boards with a gap between each. Count how many it gets through.',
      fact: 'A wooden board test is the oldest home penetration test there is. Pine soaks up a lot.',
      view: [-0.45, 0.6, 1.25, 1.55], aim: [0.0, 1.05, 0], ammo: 'p9', range: 5,
      tests: ['p22', 'p9', 'p45', 'r556', 'r308', 'buck', 'longbow'],
      goal: goal(0.7, 0.8, 0.3, 0.5, 'Past board 12'),
      parts: (() => {
        const out = [ground(-0.45, 1.25, 0.1, 'sand', 'Sand')];
        for (let i = 0; i < 12; i++) out.push(R('pine', i * 0.058, 0.8, 0.019, 0.5, `Board ${i + 1}`));
        out.push(R('pine', -0.02, 0.76, 0.7, 0.04, 'Base rail'));
        return out;
      })(),
    },
    {
      id: 'pool', cat: 'Nature & water', name: 'Shoot into a pool', scene: 'pool',
      blurb: '2.5 m of water and a tiled floor. Does diving under really save you?',
      fact: 'Water slows bullets fast. Fast rifle rounds even break apart within the first metre.',
      view: [-1.0, -2.9, 4.2, 0.8], aim: [0.0, 0.0001, -35], ammo: 'p9', range: 6,
      tests: ['p9', 'p44', 'r556', 'r308', 'r50', 'slug', 'speargun'],
      goal: goal(0.6, -2.55, 3.4, 0.4, 'Pool floor'),
      parts: [
        R('concrete', -1.0, -2.9, 5.2, 0.35, 'Pool shell', { bg: true }),
        R('concrete', -1.0, -2.55, 0.5, 2.55, 'Pool wall', { bg: true }),
        R('water', -0.5, -2.55, 4.7, 2.55, 'Water'),
        R('concrete', -1.0, -0.02, 0.5, 0.02, 'Pool deck', { bg: true }),
      ],
    },
    {
      id: 'iss', cat: 'Air & space', name: 'Space station wall', scene: 'space', medium: 'vacuum',
      blurb: 'A thin aluminium bumper, 11 cm of nothing, a fabric blanket, then the pressure wall.',
      fact: 'A Whipple shield works by shattering the debris on a thin bumper so it spreads out before the real wall.',
      view: [-0.2, -0.16, 0.42, 0.18], aim: [0.0, 0.01, 0], ammo: 'meteor', range: 0,
      tests: ['meteor', 'debris', 'p9', 'r308', 'r50'],
      goal: goal(0.1555, -0.14, 0.2, 0.3, 'Crew module'),
      parts: [
        R('alu', 0.0, -0.14, 0.002, 0.3, 'Bumper (2 mm Al)'),
        R('nextel', 0.06, -0.14, 0.006, 0.3, 'Nextel + Kevlar blanket'),
        R('foam', 0.066, -0.14, 0.08, 0.3, 'Insulation (MLI)'),
        R('alu', 0.15, -0.14, 0.0048, 0.3, 'Pressure wall (4.8 mm Al)'),
      ],
    },
    {
      id: 'bunker-deep', cat: 'Fortifications', name: 'Buried command bunker', scene: 'field',
      blurb: '12 m of packed earth, then a 3 m reinforced-concrete roof over the command room.',
      fact: 'Penetrator bombs use thick steel cases and smart fuzes that count layers before going off.',
      view: [-11, -22, 11, 2], aim: [0.0, 0.0, -87], ammo: 'gbu28', range: 0,
      tests: ['mk84', 'blu109', 'gbu28', 'mop', 'rods', 'k155'],
      goal: goal(-6, -18, 12, 3, 'Command room'),
      parts: [
        R('soil', -11, -22, 22, 22, 'Packed earth'),
        R('rconcrete', -8, -15, 16, 3, 'Roof slab (3 m)'), rebar(-8, -15, 16, 3, 1.0, 0.5, 0.04),
        R('rconcrete', -8, -19, 16, 1, 'Floor slab'),
        R('rconcrete', -8, -18, 2, 3, 'Wall'), R('rconcrete', 6, -18, 2, 3, 'Wall'),
        R('air', -6, -18, 12, 3, 'Command room'),
      ],
    },
    {
      id: 'mbt-side', cat: 'Military vehicles', name: 'Tank hull side', scene: 'desert',
      blurb: 'A 10 mm skirt over the running gear, then 80 mm of hull steel between the outside and the crew.',
      fact: 'Tanks are thickest at the front. The sides are much thinner, which is why ambushes go for them.',
      view: [-1.5, -0.2, 4.3, 2.75], aim: [0.0, 0.95, 0], ammo: 'rpg7', range: 100,
      tests: ['r50ap', 'r145', 'c30', 'rpg7', 'at4', 'k120', 'k155'],
      goal: goal(0.73, 0.52, 2.24, 0.86, 'Crew compartment'),
      parts: [
        ground(-1.5, 4.3, 0.2, 'sand', 'Sand'),
        // running gear cut through the axle (looking along the tank): track, dual road wheel, skirt
        ...(() => {
          const L = [
            R('mild', 0.06, 0.0, 0.56, 0.04, 'Track (ground run)'), R('mild', 0.06, 0.8, 0.56, 0.04, 'Track (top run)'),
            R('rubber', 0.08, 0.04, 0.16, 0.06, 'Road wheel tyre'), R('rubber', 0.08, 0.7, 0.16, 0.06, 'Road wheel tyre'),
            R('rubber', 0.42, 0.04, 0.16, 0.06, 'Road wheel tyre'), R('rubber', 0.42, 0.7, 0.16, 0.06, 'Road wheel tyre'),
            R('mild', 0.155, 0.1, 0.012, 0.6, 'Road wheel disc'), R('mild', 0.495, 0.1, 0.012, 0.6, 'Road wheel disc'),
            R('hsla', 0.155, 0.37, 0.495, 0.06, 'Axle and hub'),
            R('rubber', 0.0, 0.5, 0.012, 0.65, 'Skirt rubber'), R('rha', 0.012, 0.5, 0.01, 0.65, 'Side skirt (10 mm)'),
          ];
          const M = L.map(p => Object.assign({}, p, { r: [3.7 - p.r[0] - p.r[2], p.r[1], p.r[2], p.r[3]] }));
          return L.concat(M);
        })(),
        R('rha', 0.65, 0.45, 0.08, 1.0, 'Hull side (80 mm)'),
        R('rha', 0.73, 0.45, 2.24, 0.04, 'Hull floor'), R('rha', 0.73, 1.38, 2.24, 0.04, 'Hull roof'),
        R('rha', 2.97, 0.45, 0.08, 1.0, 'Hull side (80 mm)'),
        box('rha', 0.95, 1.42, 1.8, 0.78, 0.22, 'Turret armour', 'air', 'Turret interior'),
        R('rha', 2.75, 1.86, 1.4, 0.12, 'Gun barrel', { ghost: true }),
      ],
    },
    {
      id: 'vault-door', cat: 'Vaults & safes', name: 'Bank vault door', scene: 'vault',
      blurb: 'Half a metre of drill-proof hardplate, fibre-reinforced UHPC and steel, set in a reinforced wall.',
      fact: 'Modern vault doors are rated in minutes against tools, but they are also brutally thick against anything you fire at them.',
      view: [-1.6, -0.1, 2.6, 2.6], aim: [0.0, 1.1, 0], ammo: 'r50', range: 20,
      tests: ['r50', 'r50ap', 'c30', 'rpg7', 'k120', 'railgun', 'k16'],
      goal: goal(0.62, 0.08, 1.9, 2.1, 'Vault (the cash)'),
      parts: [
        ground(-1.6, 2.6, 0.1, 'concrete', 'Floor slab'),
        R('rconcrete', -0.06, 2.2, 0.68, 0.4, 'Wall above (reinforced)'), rebar(-0.06, 2.2, 0.68, 0.4, 0.15, 0.15, 0.025),
        R('rconcrete', -0.06, 0.0, 0.68, 0.08, 'Threshold'),
        R('hardplate', 0.0, 0.08, 0.025, 2.12, 'Hardplate face (25 mm)'),
        R('uhpc', 0.025, 0.08, 0.38, 2.12, 'Fibre UHPC core (380 mm)'),
        R('mild', 0.405, 0.08, 0.05, 2.12, 'Steel back plate (50 mm)'),
        R('mild', 0.455, 0.6, 0.12, 0.08, 'Locking bolt'), R('mild', 0.455, 1.5, 0.12, 0.08, 'Locking bolt'),
        R('mild', 0.455, 0.08, 0.008, 2.12, 'Bolt work cover'),
        R('mild', 0.95, 0.08, 1.3, 0.9, 'Deposit boxes', { ghost: true }),
        R('gold', 1.2, 0.08, 0.6, 0.12, 'Gold bars'),
        R('paper', 1.9, 0.08, 0.4, 0.5, 'Banknote bundles'),
      ],
    },
  ]);

  const api = { H, LIST, add, list: () => LIST };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BreachMaps = api;
})(typeof self !== 'undefined' ? self : this);
