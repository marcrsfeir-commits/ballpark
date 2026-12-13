/* BREACH maps - Everyday, Walls & buildings, Weird & wonderful */
(function (root) {
  'use strict';
  const B = (typeof module !== 'undefined' && module.exports) ? require('./maps.js') : root.BreachMaps;
  const { R, P, C, RR, box, tube, stackX, stackY, rebar, slats, ground, goal, Rot, shell, rrect, inset } = B.H;

  // small local helpers ------------------------------------------------------
  // bottle / jug / can: thin shell of mat with a liquid inside
  const bottle = (x, y, w, h, wall, mat, label, fill, fillLabel) =>
    [RR(mat, x, y, w, h, Math.min(w, h) * 0.18, label), RR(fill || 'water', x + wall, y + wall, w - 2 * wall, h - 2 * wall, Math.min(w, h) * 0.15, fillLabel || 'Water')];
  // segment of a circle below the line y = yTop (liquid in a drum, laundry heap ...)
  const segBelow = (m, cx, cy, r, yTop, label, n) => {
    n = n || 24;
    const a0 = Math.asin(Math.max(-1, Math.min(1, (yTop - cy) / r)));
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI - a0 + (Math.PI + 2 * a0) * (i / n); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return P(m, pts, label);
  };

  B.add([
    // =================================================================== EVERYDAY
    {
      id: 'phone-book', cat: 'Everyday', name: 'Stack of phone books', scene: 'indoor',
      blurb: 'Four fat phone books, 6 cm of paper each, standing on the kitchen table. Paper is weak, but there is a lot of it.',
      fact: 'Paper stops bullets by sheer friction over a long path: a 25 cm stack of phone books eats most handgun rounds.',
      view: [-0.3, 0.66, 0.5, 1.16], aim: [0.0, 0.88, 0], ammo: 'p9', range: 5,
      tests: ['p22', 'p9', 'p45', 'p44', 'r556', 'r308', 'slug', 'r50'],
      goal: goal(0.262, 0.752, 0.23, 0.33, 'Behind the phone books'),
      parts: (() => {
        const out = [R('oak', -0.3, 0.72, 0.8, 0.03, 'Kitchen table (oak)')];
        const hs = [0.276, 0.285, 0.27, 0.282];
        for (let i = 0; i < 4; i++) {
          const x = i * 0.0655, h = hs[i];
          out.push(R('cardboard', x, 0.75, 0.0015, h, 'Card cover'));
          out.push(R('paper', x + 0.0015, 0.75, 0.0625, h, `Phone book ${i + 1} (1,500 pages)`));
          out.push(R('cardboard', x + 0.064, 0.75, 0.0015, h, 'Card cover'));
        }
        out.push(R('plastic', 0.34, 0.75, 0.09, 0.11, 'Coffee mug', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'smartphone', cat: 'Everyday', name: 'Phone in a shirt pocket', scene: 'indoor',
      blurb: 'The movie trope: a bullet hits the phone in a breast pocket. Glass, a screen, an aluminium frame and a battery. Enough?',
      fact: 'Phones really have stopped small bullets, but only low-energy ones. The battery may then swell and catch fire.',
      view: [-0.14, 1.215, 0.09, 1.385], aim: [0.0, 1.29, 0], ammo: 'p22', range: 7,
      tests: ['airsoft', 'bb', 'pellet', 'p22', 'p380', 'p9', 'p57', 'r556'],
      goal: goal(0.0084, 1.215, 0.0816, 0.17, 'Chest'),
      parts: [
        R('linen', 0.0079, 1.215, 0.0005, 0.17, 'Shirt (cotton)'),
        R('gel', 0.0084, 1.215, 0.0816, 0.17, 'Chest (tissue)'),
        RR('alu', 0.0, 1.2245, 0.0075, 0.1505, 0.003, 'Aluminium frame'),
        R('tglass', 0.0, 1.226, 0.0007, 0.148, 'Cover glass (0.7 mm)'),
        R('electronics', 0.0007, 1.226, 0.0008, 0.148, 'OLED display'),
        R('alu', 0.0015, 1.226, 0.0011, 0.148, 'Midframe (1.1 mm Al)'),
        R('battery', 0.0026, 1.231, 0.0043, 0.104, 'Li-ion battery (4.3 mm)'),
        R('electronics', 0.0026, 1.339, 0.0043, 0.032, 'Logic board'),
        R('tglass', 0.0069, 1.226, 0.0006, 0.148, 'Back glass'),
        R('glass', 0.0075, 1.344, 0.0012, 0.022, 'Camera lens'),
        R('linen', -0.0009, 1.215, 0.0006, 0.115, 'Pocket (cotton)'),
      ],
    },
    {
      id: 'skillet', cat: 'Everyday', name: 'Cast-iron skillet', scene: 'indoor',
      blurb: 'The cartoon shield: a 26 cm cast-iron frying pan with a 5 mm base, held up in front of the cook.',
      fact: 'Cast iron is hard but brittle. Small rounds just dent it; bigger ones crack it and punch a ragged plug out.',
      view: [-0.2, 0.88, 0.35, 1.3], aim: [0.0, 1.12, 0], ammo: 'p9', range: 6,
      tests: ['pellet', 'p22', 'birdshot', 'p9', 'p45', 'p44', 'r556', 'slug'],
      goal: goal(0.058, 0.9, 0.29, 0.39, 'Behind the skillet'),
      parts: [
        R('castiron', 0.0, 1.0, 0.005, 0.25, 'Skillet base (5 mm cast iron)'),
        P('castiron', [[0.0, 1.245], [0.005, 1.245], [0.052, 1.271], [0.047, 1.275]], 'Skillet wall'),
        P('castiron', [[0.0, 1.005], [0.047, 0.975], [0.052, 0.979], [0.005, 1.005]], 'Skillet wall'),
        P('castiron', [[0.044, 0.978], [0.054, 0.978], [0.06, 0.84], [0.042, 0.84]], 'Handle'),
        R('leather', 0.036, 0.84, 0.03, 0.08, 'Oven glove', { ghost: true }),
      ],
    },
    {
      id: 'fridge', cat: 'Everyday', name: 'Fridge full of drinks', scene: 'indoor',
      blurb: 'Thin steel skins and foam are nothing. But the shelf is full of bottles: half a metre of water in the way.',
      fact: 'Water is brutal on fast rifle bullets: they yaw and break up within a few tens of centimetres, while slow handgun rounds push on.',
      view: [-0.45, 0.36, 1.2, 1.46], aim: [0.0, 1.06, 0], ammo: 'p9', range: 8,
      tests: ['p22', 'p9', 'p45', 'p44', 'r556', 'r308', 'slug', 'r50'],
      goal: goal(0.71, 0.37, 0.46, 1.08, 'Behind the fridge'),
      parts: [
        R('mild', 0.0, 0.03, 0.7, 1.75, 'Steel skin (0.6 mm)'),
        R('foam', 0.0006, 0.0306, 0.6988, 1.7488, 'PU foam insulation (45 mm)'),
        R('plastic', 0.0456, 0.0756, 0.6088, 1.6588, 'Plastic liner'),
        R('air', 0.0476, 0.0776, 0.6048, 1.6548, 'Fridge'),
        // freezer divider
        R('plastic', 0.0476, 0.62, 0.6048, 0.06, 'Freezer divider'), R('foam', 0.0496, 0.622, 0.6008, 0.056, 'Divider foam'),
        box('plastic', 0.06, 0.1, 0.58, 0.5, 0.003, 'Freezer drawer'), RR('ice', 0.08, 0.38, 0.25, 0.12, 0.02, 'Frozen peas'), RR('ice', 0.36, 0.38, 0.2, 0.18, 0.02, 'Ice cream tub'),
        // crisper
        box('plastic', 0.055, 0.69, 0.59, 0.24, 0.003, 'Crisper drawer'), RR('gel', 0.08, 0.694, 0.22, 0.15, 0.05, 'Lettuce'), RR('gel', 0.33, 0.694, 0.25, 0.11, 0.04, 'Vegetables'),
        // drinks shelf
        R('tglass', 0.0476, 0.94, 0.6048, 0.005, 'Glass shelf'),
        ...bottle(0.06, 0.945, 0.105, 0.31, 0.0004, 'plastic', '2 L bottle', 'water', 'Soda'),
        ...bottle(0.17, 0.945, 0.105, 0.31, 0.0004, 'plastic', '2 L bottle', 'water', 'Soda'),
        ...bottle(0.29, 0.945, 0.09, 0.08, 0.002, 'plastic', 'Butter tub', 'gel', 'Butter'),
        ...bottle(0.39, 0.945, 0.16, 0.25, 0.0008, 'plastic', 'Milk jug (4 L)', 'water', 'Milk'),
        // upper shelf
        R('tglass', 0.0476, 1.26, 0.6048, 0.005, 'Glass shelf'),
        box('plastic', 0.07, 1.265, 0.2, 0.1, 0.002, 'Leftovers box', 'gel', 'Leftovers'),
        box('alu', 0.3, 1.265, 0.066, 0.122, 0.0002, 'Can of beer', 'water', 'Beer'),
        ...bottle(0.4, 1.265, 0.09, 0.13, 0.004, 'glass', 'Jam jar', 'gel', 'Jam'),
        RR('gel', 0.51, 1.265, 0.11, 0.06, 0.02, 'Cheese'),
      ],
    },
    {
      id: 'under-bed', cat: 'Everyday', name: 'Hiding under the bed', scene: 'house',
      blurb: 'Duvet, 26 cm of foam and pocket springs, then pine slats. Someone is hiding underneath. Shot from above.',
      fact: 'A mattress is mostly air and foam. It barely slows a bullet; the thin wooden slats underneath do more.',
      view: [-0.32, -0.04, 1.18, 0.96], aim: [0.36, 0.6, -60], ammo: 'p9', range: 3,
      tests: ['paintball', 'p22', 'p9', 'birdshot', 'buck', 'r556', 'longbow'],
      goal: goal(0.03, 0.005, 1.15, 0.26, 'Under the bed'),
      people: [{ name: 'Child', pose: 'prone', s: 0.85, x: 0.8, y: 0.004 }],
      parts: (() => {
        const out = [ground(-0.32, 1.18, 0.04, 'oak', 'Floorboards')];
        out.push(R('oak', -0.06, 0.0, 0.06, 0.95, 'Headboard leg'), R('plywood', -0.05, 0.3, 0.04, 0.62, 'Headboard'));
        out.push(R('oak', -0.0, 0.22, 1.18, 0.04, 'Side rail', { ghost: true }));
        for (let x = 0.02; x < 1.15; x += 0.12) out.push(R('pine', x, 0.278, 0.07, 0.018, 'Pine slat (18 mm)'));
        // mattress
        out.push(RR('linen', 0.0, 0.296, 1.2, 0.268, 0.03, 'Mattress ticking'));
        out.push(R('foam', 0.002, 0.298, 1.196, 0.03, 'Base foam'));
        out.push(R('air', 0.002, 0.328, 1.196, 0.17, 'Spring pockets'));
        out.push(R('foam', 0.002, 0.498, 1.196, 0.064, 'Comfort foam (6 cm)'));
        for (let k = 0; k < 10; k++) {
          const cx = 0.065 + k * 0.105;
          for (let j = 0; j < 4; j++) {
            out.push(C('mild', cx - 0.038, 0.345 + j * 0.042, 0.001, 'Spring wire (2 mm)', { n: 6 }));
            out.push(C('mild', cx + 0.038, 0.366 + j * 0.042, 0.001, 'Spring wire (2 mm)', { n: 6 }));
          }
        }
        out.push(P('foam', [[0.0, 0.564], [1.18, 0.564], [1.18, 0.6], [0.3, 0.605], [0.0, 0.59]], 'Duvet'));
        out.push(RR('foam', 0.02, 0.6, 0.32, 0.1, 0.04, 'Pillow'));
        return out;
      })(),
    },
    {
      id: 'washing-machine', cat: 'Everyday', name: 'Front-loading washer', scene: 'indoor',
      blurb: 'Thin steel box, but front-loaders hide heavy concrete counterweights bolted to the tub. Hit one and it is a wall.',
      fact: 'A front-loading washer carries 20 to 40 kg of concrete counterweights to stop it walking across the floor on spin.',
      view: [-0.33, -0.04, 0.97, 0.92], aim: [0.0, 0.29, 0], ammo: 'r556', range: 8,
      tests: ['p9', 'p44', 'r556', 'r308', 'slug', 'r50', 'r50ap'],
      goal: goal(0.61, 0.0, 0.35, 0.86, 'Behind the washer'),
      parts: [
        ground(-0.33, 0.97, 0.04, 'concrete', 'Floor'),
        R('rubber', 0.03, 0.0, 0.05, 0.03, 'Foot'), R('rubber', 0.52, 0.0, 0.05, 0.03, 'Foot'),
        ...box('mild', 0.0, 0.03, 0.6, 0.82, 0.0006, 'Steel cabinet (0.6 mm)'),
        R('plastic', 0.0, 0.83, 0.6, 0.02, 'Top panel'),
        R('plastic', 0.0006, 0.0306, 0.5988, 0.05, 'Plastic base'),
        // counterweights first, the tub circle cuts them to shape
        R('concrete', 0.012, 0.18, 0.12, 0.34, 'Concrete counterweight (side)'),
        R('concrete', 0.08, 0.705, 0.44, 0.1, 'Concrete counterweight (top)'),
        ...tube('plastic', 0.3, 0.47, 0.265, 0.006, 'Outer tub (polypropylene)'),
        ...tube('mild', 0.3, 0.47, 0.24, 0.0007, 'Stainless drum (0.7 mm)'),
        segBelow('linen', 0.3, 0.47, 0.2393, 0.36, 'Wet laundry'),
        segBelow('water', 0.3, 0.47, 0.2393, 0.25, 'Wash water'),
        ...box('castal', 0.36, 0.09, 0.15, 0.08, 0.004, 'Motor housing', 'copper', 'Motor windings'),
        Rot('mild', 0.13, 0.15, 0.022, 0.17, 25, 'Damper'), Rot('mild', 0.47, 0.17, 0.022, 0.12, -25, 'Damper'),
      ],
    },
    {
      id: 'oak-front-door', cat: 'Everyday', name: 'Solid oak front door', scene: 'house',
      blurb: 'A proper 45 mm solid oak front door with a mortice lock and a glass panel. Someone is in the hallway.',
      fact: 'Even a heavy hardwood door is soft cover: most handgun rounds go through 45 mm of oak with energy to spare.',
      view: [-0.72, 0.6, 0.98, 1.86], aim: [0.0, 1.3, 0], ammo: 'p22', range: 4,
      tests: ['pellet', 'p22', 'p9', 'birdshot', 'buck', 'crossbow', 'longbow'],
      goal: goal(0.06, 0.61, 0.9, 1.24, 'Hallway'),
      parts: [
        R('oak', 0.0, 0.0, 0.045, 2.03, 'Solid oak door (45 mm)'),
        // glazed panel
        R('air', 0.0, 1.5, 0.045, 0.3, 'Air'),
        R('oak', 0.0, 1.5, 0.019, 0.015, 'Glazing bead'), R('oak', 0.0, 1.785, 0.019, 0.015, 'Glazing bead'),
        R('oak', 0.026, 1.5, 0.019, 0.015, 'Glazing bead'), R('oak', 0.026, 1.785, 0.019, 0.015, 'Glazing bead'),
        R('lglass', 0.019, 1.5, 0.007, 0.3, 'Laminated glass (6.8 mm)'),
        // mortice lock and handles
        R('mild', 0.0145, 0.92, 0.016, 0.18, 'Mortice lock case'), R('air', 0.016, 0.922, 0.013, 0.176, 'Air'),
        R('mild', 0.018, 0.99, 0.009, 0.05, 'Lock mechanism'),
        R('mild', -0.004, 0.9, 0.004, 0.22, 'Escutcheon plate'), R('mild', 0.045, 0.9, 0.004, 0.22, 'Escutcheon plate'),
        R('mild', -0.07, 1.06, 0.066, 0.018, 'Lever handle'), R('mild', 0.049, 1.06, 0.066, 0.018, 'Lever handle'),
        R('mild', -0.003, 0.76, 0.003, 0.05, 'Letter plate', { ghost: true }),
        R('pine', 0.58, 0.78, 0.36, 0.025, 'Hall table', { ghost: true }), R('pine', 0.9, 0.6, 0.03, 0.18, 'Hall table leg', { ghost: true }),
      ],
    },
    {
      id: 'steel-security-door', cat: 'Everyday', name: 'Steel security door', scene: 'house',
      blurb: 'An apartment security door: 1.5 mm and 1 mm steel skins, wool infill, steel stiffeners. Stops burglars. Bullets?',
      fact: 'Security doors are rated in minutes against crowbars and drills. Bullet resistance is a separate, much heavier rating.',
      view: [-0.62, 0.55, 0.88, 1.6], aim: [0.0, 1.3, 0], ammo: 'p9', range: 4,
      tests: ['pellet', 'p22', 'p380', 'p9', 'p45', 'birdshot', 'buck', 'r556'],
      goal: goal(0.08, 0.56, 0.78, 1.02, 'Hallway'),
      people: [{ name: 'Resident', pose: 'stand', x: 0.35, y: 0 }],
      parts: (() => {
        const out = [];
        out.push(R('plywood', 0.0, 0.0, 0.008, 2.05, 'Decor panel (8 mm MDF)'));
        out.push(R('mild', 0.008, 0.0, 0.0015, 2.05, 'Outer skin (1.5 mm steel)'));
        out.push(R('foam', 0.0095, 0.0, 0.0555, 2.05, 'Mineral wool infill'));
        out.push(R('mild', 0.065, 0.0, 0.001, 2.05, 'Inner skin (1 mm steel)'));
        out.push(R('plywood', 0.066, 0.0, 0.006, 2.05, 'Inner panel (6 mm MDF)'));
        for (const y of [0.62, 1.47]) {
          out.push(R('mild', 0.0095, y, 0.0012, 0.05, 'Stiffener'), R('mild', 0.0095, y, 0.055, 0.0012, 'Stiffener'),
            R('mild', 0.0095, y + 0.0488, 0.055, 0.0012, 'Stiffener'), R('mild', 0.0638, y, 0.0012, 0.05, 'Stiffener'));
        }
        out.push(R('mild', 0.02, 1.04, 0.04, 0.12, 'Lock case (multi-point)'), R('air', 0.0215, 1.0415, 0.037, 0.117, 'Air'),
          R('mild', 0.03, 1.08, 0.02, 0.04, 'Lock cylinder'));
        out.push(R('mild', -0.075, 1.2, 0.075, 0.018, 'Handle'), R('mild', 0.072, 1.2, 0.075, 0.018, 'Handle'));
        out.push(C('glass', 0.036, 1.5, 0.007, 'Door viewer', { ghost: true }));
        out.push(R('pine', 0.5, 0.55, 0.36, 0.02, 'Shoe rack', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'kitchen-island', cat: 'Everyday', name: 'Behind the kitchen island', scene: 'indoor',
      blurb: 'Crouched behind the island: a cupboard of tinned soup, two cabinet backs and a granite top. Good cover?',
      fact: 'Cabinets are thin chipboard; what helps is what is inside them. Tins of soup are mostly water, and water eats bullets.',
      view: [-0.42, -0.05, 1.42, 1.15], aim: [0.0, 0.47, 0], ammo: 'p9', range: 5,
      tests: ['pellet', 'p22', 'p9', 'p45', 'r556', 'r308', 'slug', 'buck'],
      goal: goal(0.93, 0.0, 0.48, 0.92, 'Behind the island'),
      people: [{ name: 'Resident', pose: 'crouch', s: 0.8, x: 1.3, y: 0 }],
      parts: [
        ground(-0.42, 1.42, 0.05, 'concrete', 'Tiled floor'),
        // granite top with overhang on the dining side
        R('granite', -0.02, 0.87, 1.04, 0.03, 'Granite worktop (30 mm)'),
        // kitchen-side cabinet
        R('plywood', 0.05, 0.0, 0.016, 0.1, 'Plinth'),
        R('plywood', 0.0, 0.1, 0.018, 0.6, 'Cupboard door (18 mm)'),
        R('plywood', 0.0, 0.705, 0.018, 0.16, 'Drawer front'),
        ...box('plywood', 0.02, 0.715, 0.56, 0.14, 0.012, 'Drawer'),
        R('mild', 0.05, 0.727, 0.4, 0.012, 'Cutlery'),
        R('plywood', 0.02, 0.1, 0.58, 0.018, 'Cabinet floor'),
        R('plywood', 0.02, 0.4, 0.58, 0.018, 'Shelf'),
        R('plywood', 0.6, 0.1, 0.004, 0.77, 'Cabinet back (4 mm)'),
        ...box('mild', 0.06, 0.118, 0.3, 0.24, 0.001, 'Stock pot (stainless)'),
        ...box('mild', 0.04, 0.418, 0.068, 0.11, 0.0002, 'Tin of soup', 'water', 'Soup'),
        ...box('mild', 0.11, 0.418, 0.068, 0.11, 0.0002, 'Tin of soup', 'water', 'Soup'),
        ...box('cardboard', 0.19, 0.418, 0.1, 0.03, 0.002, 'Box of tea bags'),
        ...box('mild', 0.32, 0.418, 0.068, 0.15, 0.0002, 'Tin of tomatoes', 'water', 'Tomatoes'),
        ...bottle(0.4, 0.418, 0.08, 0.28, 0.003, 'glass', 'Olive oil bottle', 'water', 'Olive oil'),
        // dining-side open shelving
        R('plywood', 0.604, 0.1, 0.004, 0.77, 'Shelf unit back (4 mm)'),
        R('plywood', 0.608, 0.1, 0.32, 0.018, 'Shelf'), R('plywood', 0.608, 0.6, 0.32, 0.018, 'Shelf'),
        R('paper', 0.64, 0.118, 0.24, 0.26, 'Cookbooks'),
        ...shell('glass', [[0.66, 0.7], [0.88, 0.7], [0.84, 0.618], [0.7, 0.618]], 0.006, 'Fruit bowl'),
      ],
    },
    {
      id: 'tyre-wall', cat: 'Everyday', name: 'Earth-filled tyre wall', scene: 'range',
      blurb: 'Old car tyres stacked and rammed full of earth, the cheapest wall there is. 60 cm of dirt in a rubber skin.',
      fact: 'Rammed-earth tyre walls are used for shooting-range berms and off-grid houses. Dirt is one of the best bullet stops there is.',
      view: [-0.75, -0.08, 1.45, 1.38], aim: [0.0, 0.52, 0], ammo: 'r308', range: 50,
      tests: ['p9', 'r556', 'r308', 'r50', 'r50ap', 'c30', 'rpg7', 'at4'],
      goal: goal(0.64, 0.0, 0.78, 1.3, 'Behind the wall'),
      parts: (() => {
        const out = [ground(-0.75, 1.45, 0.08, 'soil', 'Ground')];
        const H = 0.205;
        out.push(R('soil', 0.004, 0.0, 0.622, 4 * H, 'Rammed earth fill'));
        for (let i = 0; i < 4; i++) {
          const y = i * H;
          for (const [x0, s] of [[0.0, 1], [0.63, -1]]) {
            const xo = x0, xi = x0 + s * 0.11;
            // tread with steel belts, sidewalls and bead wire
            out.push(R('rubber', Math.min(xo, xo + s * 0.014), y + 0.01, 0.014, H - 0.02, 'Tread (rubber)'));
            out.push(R('mild', Math.min(xo + s * 0.006, xo + s * 0.0075), y + 0.02, 0.0015, H - 0.04, 'Steel belts'));
            out.push(P('rubber', [[xo, y + 0.01], [xi, y + 0.004], [xi, y + 0.012], [xo, y + 0.02]], 'Sidewall'));
            out.push(P('rubber', [[xo, y + H - 0.01], [xi, y + H - 0.004], [xi, y + H - 0.012], [xo, y + H - 0.02]], 'Sidewall'));
            out.push(C('mild', xi, y + 0.012, 0.005, 'Bead wire'), C('mild', xi, y + H - 0.012, 0.005, 'Bead wire'));
          }
        }
        out.push(R('soil', -0.05, 4 * H, 0.73, 0.06, 'Earth cap', { ghost: true }));
        return out;
      })(),
    },

    // =================================================================== WALLS & BUILDINGS
    {
      id: 'drywall-stud-wall', cat: 'Walls & buildings', name: 'Interior stud wall', scene: 'house',
      blurb: 'Two sheets of 12.5 mm plasterboard on wooden studs with an empty cavity. The wall between two bedrooms.',
      fact: 'Plasterboard is chalk between paper. Almost anything that can hurt you goes through several interior walls.',
      view: [-1.0, -0.08, 1.5, 1.8], aim: [0.0, 1.3, 0], ammo: 'p9', range: 5,
      tests: ['airsoft', 'paintball', 'baseball', 'pellet', 'p22', 'p9hp', 'buck', 'r556'],
      goal: goal(0.12, 0.0, 1.35, 1.78, 'Next bedroom'),
      people: [{ name: 'Resident', pose: 'stand', f: 1, x: 0.27, y: 0 }, { name: 'Sleeper', pose: 'prone', view: 'front', f: 1, x: 0.925, y: 0.545 }],
      parts: [
        ground(-1.0, 1.5, 0.08, 'concrete', 'Floor slab'),
        R('pine', 0.0125, 0.0, 0.089, 0.038, 'Bottom plate (38x89 pine)'),
        R('pine', 0.0125, 0.9, 0.089, 0.038, 'Noggin (38x89 pine)'),
        R('drywall', 0.0, 0.0, 0.0125, 2.4, 'Plasterboard (12.5 mm)'),
        R('drywall', 0.1015, 0.0, 0.0125, 2.4, 'Plasterboard (12.5 mm)'),
        ...box('plastic', 0.06, 0.3, 0.0415, 0.075, 0.002, 'Socket back box'), R('plastic', 0.114, 0.29, 0.008, 0.095, 'Socket'),
        C('copper', 0.05, 0.25, 0.004, 'Cable'),
        R('pine', -0.015, 0.0, 0.015, 0.1, 'Skirting'), R('pine', 0.114, 0.0, 0.015, 0.1, 'Skirting'),
        R('pine', 0.45, 0.3, 0.95, 0.04, 'Bed', { ghost: true }), R('foam', 0.45, 0.34, 0.95, 0.18, 'Mattress', { ghost: true }),
        R('pine', 0.45, 0.0, 0.05, 0.3, 'Bed leg', { ghost: true }), R('pine', 1.35, 0.0, 0.05, 0.3, 'Bed leg', { ghost: true }),
        R('pine', -0.9, 0.0, 0.5, 0.75, 'Chest of drawers', { ghost: true }),
      ],
    },
    {
      id: 'cinder-block-wall', cat: 'Walls & buildings', name: 'Hollow cinder block wall', scene: 'street',
      blurb: 'A 190 mm concrete block garage wall, shot through a hollow core: two 32 mm face shells with air between.',
      fact: 'Hollow blocks are mostly air. Builders fill some cores with grout and steel, but most of a block wall is two thin skins.',
      view: [-0.9, -0.1, 1.3, 1.55], aim: [0.0, 0.9, 0], ammo: 'p9', range: 15,
      tests: ['p22', 'birdshot', 'p9', 'p44', 'buck', 'slug', 'r556', 'r308'],
      goal: goal(0.2, 0.0, 1.05, 1.5, 'Garage'),
      parts: (() => {
        const out = [ground(-0.9, 1.3, 0.1, 'soil', 'Ground'), R('concrete', -0.1, -0.1, 0.39, 0.1, 'Footing', { bg: true })];
        for (let i = 0; i < 8; i++) {
          const y = i * 0.2;
          if (i === 7) {
            out.push(R('cmu', 0.0, y, 0.19, 0.19, 'Bond beam block'), R('concrete', 0.032, y + 0.03, 0.126, 0.16, 'Grout'),
              C('mild', 0.06, y + 0.09, 0.008, 'Rebar'), C('mild', 0.13, y + 0.09, 0.008, 'Rebar'));
            continue;
          }
          out.push(R('cmu', 0.0, y, 0.032, 0.19, 'Face shell (32 mm)'), R('cmu', 0.158, y, 0.032, 0.19, 'Face shell (32 mm)'));
          out.push(R('concrete', 0.0, y + 0.19, 0.032, 0.01, 'Mortar joint'), R('concrete', 0.158, y + 0.19, 0.032, 0.01, 'Mortar joint'));
        }
        out.push(R('mild', 0.5, 0.0, 0.7, 0.9, 'Workbench', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'brick-veneer-wall', cat: 'Walls & buildings', name: 'Brick-veneer house wall', scene: 'house',
      blurb: 'A modern house wall: one skin of brick, a cavity, OSB sheathing, insulated timber studs and plasterboard.',
      fact: 'In most new houses the brick is just a 90 mm rain screen. The structure is a timber frame behind it.',
      view: [-0.8, -0.08, 1.2, 1.42], aim: [0.0, 0.95, 0], ammo: 'r556', range: 30,
      tests: ['p9', 'p44', 'buck', 'slug', 'r556', 'r308', 'r50'],
      goal: goal(0.235, 0.0, 0.94, 1.4, 'Living room'),
      people: [{ name: 'Resident', pose: 'sit', s: 0.95, x: 0.95, y: 0.14 }],
      parts: (() => {
        const out = [ground(-0.8, 1.2, 0.08, 'soil', 'Ground'), R('concrete', -0.05, -0.08, 0.35, 0.2, 'Foundation', { bg: true })];
        out.push(R('brick', 0.0, 0.12, 0.09, 1.4, 'Brick veneer (90 mm)'));
        for (let y = 0.12 + 0.0757; y < 1.42; y += 0.0857) out.push(R('cmu', 0.0, y, 0.09, 0.01, 'Mortar joint'));
        for (const y of [0.42, 0.85, 1.28]) out.push(R('mild', 0.08, y, 0.04, 0.002, 'Wall tie'));
        out.push(R('plastic', 0.115, 0.12, 0.0004, 1.4, 'House wrap'));
        out.push(R('plywood', 0.1154, 0.12, 0.011, 1.4, 'OSB sheathing (11 mm)'));
        out.push(R('pine', 0.1264, 0.12, 0.089, 0.038, 'Sill plate'));
        out.push(R('foam', 0.1264, 0.158, 0.089, 1.4, 'Glass-wool insulation'));
        out.push(R('pine', 0.1264, 0.7, 0.089, 0.038, 'Noggin'));
        out.push(R('plastic', 0.2154, 0.12, 0.0002, 1.4, 'Vapour barrier'));
        out.push(R('drywall', 0.2156, 0.12, 0.0125, 1.4, 'Plasterboard (12.5 mm)'));
        out.push(R('oak', 0.228, 0.12, 0.95, 0.02, 'Floor'));
        out.push(R('linen', 0.5, 0.14, 0.6, 0.45, 'Sofa', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'double-glazed-window', cat: 'Walls & buildings', name: 'Double-glazed window', scene: 'house',
      blurb: 'Two 4 mm panes with a 16 mm gap in a uPVC frame. A mishit golf drive from next door. Does it come through?',
      fact: 'A double-glazed unit is two ordinary panes; once the outer one breaks the inner one usually goes too.',
      view: [-0.6, 0.76, 0.92, 1.86], aim: [0.078, 1.35, 0], ammo: 'golf', range: 12,
      tests: ['airsoft', 'paintball', 'golf', 'pellet', 'p22', 'p9', 'buck'],
      goal: goal(0.11, 0.93, 0.8, 0.8, 'Living room'),
      people: [{ name: 'Resident', pose: 'stand', x: 0.55, y: 0 }],
      parts: [
        // wall below and above the window
        R('brick', 0.0, 0.76, 0.1, 0.1, 'Outer brick'), R('cmu', 0.15, 0.76, 0.1, 0.14, 'Inner block'), R('drywall', 0.25, 0.76, 0.013, 0.14, 'Plaster'),
        P('concrete', [[-0.05, 0.86], [0.1, 0.86], [0.1, 0.9], [-0.05, 0.875]], 'Stone sill'),
        R('mild', -0.02, 1.8, 0.28, 0.006, 'Steel lintel'), R('brick', 0.0, 1.806, 0.1, 0.06, 'Outer brick'), R('cmu', 0.15, 1.806, 0.1, 0.06, 'Inner block'),
        // frame
        ...box('plastic', 0.06, 0.9, 0.07, 0.06, 0.003, 'uPVC frame'), ...box('plastic', 0.06, 1.74, 0.07, 0.06, 0.003, 'uPVC frame'),
        R('plywood', 0.13, 0.9, 0.16, 0.018, 'Window board'),
        // glazing unit
        R('glass', 0.078, 0.96, 0.004, 0.78, 'Outer pane (4 mm)'),
        R('alu', 0.082, 0.96, 0.016, 0.01, 'Spacer bar'), R('alu', 0.082, 1.73, 0.016, 0.01, 'Spacer bar'),
        R('glass', 0.098, 0.96, 0.004, 0.78, 'Inner pane (4 mm)'),
        R('linen', 0.3, 0.95, 0.01, 0.85, 'Curtain', { ghost: true }),
        RR('glass', 0.18, 0.918, 0.06, 0.16, 0.02, 'Vase', { ghost: true }),
      ],
    },
    {
      id: 'log-cabin-wall', cat: 'Walls & buildings', name: 'Log cabin wall', scene: 'forest',
      blurb: 'Scribe-fitted 30 cm pine logs on a stone footing. A lot of wood, but wood is soft.',
      fact: 'Through the middle of a log is 30 cm of wood; at the joint between two logs it is only about half that.',
      view: [-1.0, -0.1, 1.75, 1.95], aim: [0.0, 1.18, 0], ammo: 'r308', range: 50,
      tests: ['p9', 'p44', 'slug', 'r556', 'r308', 'r3006ap', 'r50', 'longbow'],
      goal: goal(0.32, 0.33, 1.38, 1.6, 'Cabin'),
      parts: (() => {
        const out = [ground(-1.0, 1.75, 0.1, 'soil', 'Forest floor')];
        out.push(R('limestone', -0.04, -0.1, 0.38, 0.35, 'Stone footing'));
        for (let i = 0; i < 7; i++) out.push(C('pine', 0.15, 0.4 + i * 0.26, 0.15, `Pine log (300 mm)`));
        out.push(R('pine', 0.3, 0.27, 1.45, 0.045, 'Plank floor'), R('pine', 0.3, 0.12, 0.1, 0.15, 'Floor joist'));
        out.push(R('limestone', 1.25, 0.315, 0.45, 1.0, 'Fireplace', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'adobe-wall', cat: 'Walls & buildings', name: 'Adobe mud-brick wall', scene: 'desert',
      blurb: 'A 45 cm wall of sun-dried mud bricks with mud plaster. Old as civilisation, and still everywhere.',
      fact: 'Thick earth walls are excellent bullet stops: dirt soaks up energy, and small rounds tumble and break up in it.',
      view: [-1.2, -0.1, 1.6, 2.0], aim: [0.0, 1.2, 0], ammo: 'r762x39', range: 50,
      tests: ['p9', 'r762x39', 'r556', 'r308', 'r50', 'r50ap', 'rpg7'],
      goal: goal(0.5, 0.0, 1.05, 1.95, 'Courtyard room'),
      parts: (() => {
        const out = [ground(-1.2, 1.6, 0.1, 'sand', 'Sand')];
        out.push(R('soil', 0.0, 0.0, 0.02, 2.4, 'Mud plaster'), R('soil', 0.47, 0.0, 0.02, 2.4, 'Mud plaster'));
        out.push(R('soil', 0.02, 0.0, 0.45, 2.4, 'Adobe bricks (sun-dried mud)'));
        for (let y = 0.1; y < 2.0; y += 0.11) out.push(R('sand', 0.02, y, 0.45, 0.012, 'Mud mortar'));
        for (let y = 0.1, k = 0; y < 2.0; y += 0.11, k++) out.push(R('sand', k % 2 ? 0.17 : 0.32, y - 0.098, 0.012, 0.098, 'Mud mortar'));
        out.push(R('linen', 0.6, 0.0, 0.8, 0.06, 'Rug', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'rc-apartment-wall', cat: 'Walls & buildings', name: 'Concrete apartment wall', scene: 'house',
      blurb: 'The party wall between two flats: 200 mm of reinforced concrete with steel mesh at both faces, plastered.',
      fact: 'Party walls are made heavy for sound, not bullets, but 200 mm of concrete is real protection against small arms.',
      view: [-1.2, -0.15, 1.6, 1.95], aim: [0.0, 1.2, 0], ammo: 'r308', range: 20,
      tests: ['r556', 'r308', 'r50', 'r50ap', 'c30', 'law', 'rpg7', 'at4'],
      goal: goal(0.23, 0.0, 1.32, 1.9, 'Next-door flat'),
      parts: (() => {
        const out = [ground(-1.2, 1.6, 0.15, 'rconcrete', 'Floor slab')];
        out.push(R('drywall', 0.0, 0.0, 0.01, 2.6, 'Gypsum plaster (10 mm)'));
        out.push(R('rconcrete', 0.01, 0.0, 0.2, 2.6, 'Reinforced concrete (200 mm)'));
        out.push(R('drywall', 0.21, 0.0, 0.01, 2.6, 'Gypsum plaster (10 mm)'));
        for (let y = 0.1; y < 1.95; y += 0.2) out.push(C('mild', 0.056, y, 0.006, 'Rebar (12 mm)', { n: 10 }), C('mild', 0.164, y, 0.006, 'Rebar (12 mm)', { n: 10 }));
        out.push(R('mild', 0.044, 0.0, 0.006, 1.95, 'Vertical bar', { ghost: true }), R('mild', 0.17, 0.0, 0.006, 1.95, 'Vertical bar', { ghost: true }));
        out.push(R('plastic', 0.24, 1.0, 0.05, 0.6, 'TV on the wall', { ghost: true }), R('linen', -1.0, 0.0, 0.7, 0.8, 'Armchair', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'shop-shutter', cat: 'Walls & buildings', name: 'Shop shutter and window', scene: 'street',
      blurb: 'A steel roller shutter of 0.8 mm slats, a gap, then a 10 mm toughened shop window. Made to stop smash-and-grab.',
      fact: 'Roller shutters are rated against bricks, crowbars and car bumpers. A bullet sees a sheet of thin steel.',
      view: [-0.55, 0.55, 0.85, 1.6], aim: [0.0, 1.16, 0], ammo: 'p9', range: 10,
      tests: ['slingshot', 'baseball', 'brick', 'birdshot', 'p22', 'p9', 'slug', 'r556'],
      goal: goal(0.11, 0.56, 0.73, 1.03, 'Shop'),
      parts: (() => {
        const out = [];
        const h = 0.077, b = 0.012, t = 0.0008;
        for (let y = 0.5; y < 1.6; y += h) {
          const pts = [];
          for (let i = 0; i <= 8; i++) pts.push([0.012 - b * Math.sin(Math.PI * i / 8), y + h * i / 8]);
          for (let i = 8; i >= 0; i--) pts.push([0.012 - b * Math.sin(Math.PI * i / 8) + t, y + h * i / 8]);
          out.push(P('mild', pts, 'Shutter slat (0.8 mm steel)'));
          if (y > 0.55) out.push(C('mild', 0.0124, y, 0.0025, 'Slat hinge curl', { n: 8 }));
        }
        out.push(R('tglass', 0.09, 0.5, 0.01, 1.2, 'Toughened glass (10 mm)'));
        out.push(R('plywood', 0.25, 0.4, 0.8, 0.5, 'Display plinth'));
        out.push(RR('plastic', 0.5, 0.9, 0.16, 0.85, 0.06, 'Mannequin', { ghost: true }));
        out.push(...box('cardboard', 0.3, 0.9, 0.16, 0.1, 0.003, 'Shoe box'), ...box('cardboard', 0.78, 0.9, 0.16, 0.1, 0.003, 'Shoe box'));
        return out;
      })(),
    },
    {
      id: 'house-floor', cat: 'Walls & buildings', name: 'Through the floor', scene: 'house',
      blurb: 'Shot straight down through an upstairs floor: carpet, chipboard, a 235 mm pine joist, then the ceiling below.',
      fact: 'Floors stop more than walls only if you hit a joist. Between the joists it is carpet, 18 mm of board and plasterboard.',
      view: [-1.0, 1.0, 1.6, 2.95], aim: [0.205, 2.6855, -84], ammo: 'p9', range: 2,
      tests: ['p22', 'p9', 'p45', 'p44', 'buck', 'slug', 'r556', 'r308'],
      goal: goal(-0.98, 1.0, 2.56, 1.385, 'Kitchen below'),
      parts: (() => {
        const out = [ground(-1.8, 2.4, 0.1, 'concrete', 'Ground slab')];
        out.push(R('drywall', -1.8, 2.4, 4.2, 0.0125, 'Ceiling plasterboard'));
        out.push(R('foam', -1.8, 2.4125, 4.2, 0.1, 'Acoustic insulation'));
        for (let x = -1.2; x < 1.6; x += 0.4) out.push(R('pine', x + 0.2, 2.4125, 0.038, 0.235, 'Joist (38x235 pine)'));
        out.push(R('plywood', -1.8, 2.6475, 4.2, 0.018, 'Chipboard floor (18 mm)'));
        out.push(R('foam', -1.8, 2.6655, 4.2, 0.01, 'Underlay'), R('linen', -1.8, 2.6755, 4.2, 0.01, 'Carpet'));
        out.push(R('pine', -0.95, 1.5, 0.6, 0.7, 'Wall cupboards', { ghost: true }), R('copper', 0.8, 2.05, 0.004, 0.35, 'Lamp cord', { ghost: true }),
          P('plastic', [[0.7, 1.95], [0.904, 1.95], [0.85, 2.05], [0.754, 2.05]], 'Lamp shade', { ghost: true }));
        out.push(R('pine', 0.9, 2.6855, 0.7, 0.3, 'Bed', { ghost: true }));
        return out;
      })(),
    },

    // =================================================================== WEIRD & WONDERFUL
    {
      id: 'ballistic-gel', cat: 'Weird & wonderful', name: 'FBI ballistic gel block', scene: 'lab',
      blurb: 'The standard test block: 406 mm (16 in) of calibrated gelatin. Does the bullet stop inside, or come out the back?',
      fact: 'The FBI wants a duty round to go 12 to 18 inches into gel: deep enough to reach vital organs, not so deep it exits.',
      view: [-0.3, 0.6, 0.75, 1.3], aim: [0.0, 0.855, 0], ammo: 'p9', range: 3,
      tests: ['p22', 'p9hp', 'p57', 'p44', 'buck', 'slug', 'r556', 'r50'],
      goal: goal(0.41, 0.78, 0.33, 0.3, 'Out the back of the block'),
      parts: [
        R('plywood', -0.3, 0.75, 1.05, 0.03, 'Test table'),
        R('gel', 0.0, 0.78, 0.406, 0.152, 'Ballistic gel (406 mm)'),
        R('plastic', 0.0, 0.78, 0.406, 0.002, 'Tray liner'),
        R('mild', -0.24, 0.78, 0.06, 0.03, 'Chronograph', { ghost: true }), R('mild', -0.22, 0.81, 0.02, 0.12, 'Chronograph sensor', { ghost: true }),
        R('cardboard', 0.6, 0.78, 0.01, 0.4, 'Witness card'),
      ],
    },
    {
      id: 'gold-stack', cat: 'Weird & wonderful', name: 'Stack of gold bars', scene: 'vault',
      blurb: 'Half a metre of 400-ounce gold bars on a pallet. Gold is soft, but it is 2.5 times as dense as steel.',
      fact: 'A 400-ounce Good Delivery bar weighs 12.4 kg yet is barely bigger than a house brick. Gold is the densest thing in most vaults.',
      view: [-0.32, -0.05, 0.75, 0.6], aim: [0.0, 0.2435, 0], ammo: 'k88', range: 50,
      tests: ['r50', 'r50ap', 'c30', 'c40', 'rpg7', 'at4', 'k88', 'k120'],
      goal: goal(0.482, 0.14, 0.26, 0.4, 'Behind the gold'),
      parts: (() => {
        const out = [ground(-0.32, 0.75, 0.05, 'concrete', 'Vault floor')];
        out.push(R('pine', 0.0, 0.0, 0.08, 0.1, 'Pallet block'), R('pine', 0.2, 0.0, 0.08, 0.1, 'Pallet block'), R('pine', 0.4, 0.0, 0.08, 0.1, 'Pallet block'));
        out.push(R('pine', -0.01, 0.1, 0.5, 0.04, 'Pallet deck'));
        const h = 0.041;
        for (let L = 0; L < 5; L++) {
          const y = 0.14 + L * h;
          if (L % 2 === 0) {
            for (let i = 0; i < 7; i++) {
              const xc = 0.034 + i * 0.068, up = i % 2 === 0;
              const wb = up ? 0.028 : 0.04, wt = up ? 0.04 : 0.028;
              out.push(P('gold', [[xc - wb, y], [xc + wb, y], [xc + wt, y + h], [xc - wt, y + h]], '400 oz gold bar (end on)'));
            }
          } else {
            out.push(P('gold', [[0.01, y], [0.245, y], [0.235, y + h], [0.0, y + h]], '400 oz gold bar'));
            out.push(P('gold', [[0.245, y], [0.476, y], [0.476, y + h], [0.235, y + h]], '400 oz gold bar'));
          }
        }
        out.push(R('mild', 0.55, 0.0, 0.03, 0.55, 'Cage post', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'ice-hotel-wall', cat: 'Weird & wonderful', name: 'Ice hotel wall', scene: 'snow',
      blurb: 'Two rows of clear river-ice blocks, 80 cm in all, around an ice-hotel bedroom. Ice is brittle, but there is a lot of it.',
      fact: 'Ice hotels are rebuilt every winter from river ice and snow. Rifle bullets crack ice but do not break up in it like in water.',
      view: [-1.0, -0.1, 1.8, 2.0], aim: [0.0, 1.25, 0], ammo: 'r556', range: 30,
      tests: ['p9', 'p44', 'slug', 'r556', 'r308', 'r338', 'r50'],
      goal: goal(0.82, 0.0, 0.95, 1.95, 'Ice hotel room'),
      people: [{ name: 'Guest', pose: 'prone', view: 'front', f: 1, x: 1.35, y: 0.515 }],
      parts: (() => {
        const out = [ground(-1.0, 1.8, 0.1, 'snow', 'Packed snow')];
        for (let k = 0; k < 4; k++) {
          const y = k * 0.51;
          out.push(R('ice', 0.0, y, 0.395, 0.5, 'Ice block (400 mm)'), R('ice', 0.405, y, 0.395, 0.5, 'Ice block (400 mm)'));
          if (k < 3) out.push(R('snow', 0.0, y + 0.5, 0.8, 0.01, 'Snow joint'));
        }
        out.push(R('snow', 0.395, 0.0, 0.01, 2.0, 'Snow joint'));
        out.push(R('ice', 1.0, 0.0, 0.7, 0.45, 'Ice bed', { ghost: true }), R('leather', 1.0, 0.45, 0.7, 0.04, 'Reindeer hide', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'steel-ibeam', cat: 'Weird & wonderful', name: 'Giant steel I-beam', scene: 'field',
      blurb: 'A 940 mm deep steel girder lying on blocks. The web is 24 mm thick; the flanges are 42 mm thick and 418 mm wide.',
      fact: 'An I-beam puts its steel where bending needs it: in the flanges. Hit the web and you meet a fraction of the metal.',
      view: [-0.6, -0.08, 1.0, 1.08], aim: [0.197, 0.47, 0], ammo: 'r50', range: 100,
      tests: ['p9', 'r556', 'r308', 'r762ap', 'r50', 'r50ap', 'c30'],
      goal: goal(0.225, 0.08, 0.7, 0.81, 'Behind the web'),
      parts: [
        ground(-0.6, 1.0, 0.08, 'gravel', 'Gravel'),
        R('oak', 0.02, 0.0, 0.1, 0.04, 'Timber block'), R('oak', 0.3, 0.0, 0.1, 0.04, 'Timber block'),
        R('mild', 0.0, 0.04, 0.418, 0.042, 'Bottom flange (42 mm)'),
        R('mild', 0.197, 0.082, 0.024, 0.849, 'Web (24 mm)'),
        R('mild', 0.0, 0.931, 0.418, 0.042, 'Top flange (42 mm)'),
        P('mild', [[0.167, 0.082], [0.197, 0.082], [0.197, 0.112]], 'Fillet'), P('mild', [[0.221, 0.082], [0.251, 0.082], [0.221, 0.112]], 'Fillet'),
        P('mild', [[0.197, 0.901], [0.197, 0.931], [0.167, 0.931]], 'Fillet'), P('mild', [[0.221, 0.901], [0.251, 0.931], [0.221, 0.931]], 'Fillet'),
      ],
    },
    {
      id: 'anvil', cat: 'Weird & wonderful', name: 'Hide behind the anvil', scene: 'castle',
      blurb: 'A 100 kg blacksmith anvil on an oak stump, hit through the waist: a quarter of a metre of forged steel.',
      fact: 'Anvils are forged steel with a hardened face. They are made to take hammer blows for a hundred years.',
      view: [-0.45, -0.05, 1.3, 1.2], aim: [0.0, 0.72, 0], ammo: 'c30', range: 50,
      tests: ['r50', 'r50ap', 'c30', 'c40', 'rpg7', 'k88', 'k120'],
      goal: goal(0.74, 0.0, 0.52, 1.15, 'Behind the anvil'),
      parts: (() => {
        const y0 = 0.6;
        return [
          ground(-0.45, 1.3, 0.05, 'soil', 'Earth floor'),
          RR('oak', 0.12, 0.0, 0.48, y0, 0.03, 'Oak stump'),
          P('mild', [[0.10, y0], [0.62, y0], [0.6, y0 + 0.03], [0.53, y0 + 0.07], [0.49, y0 + 0.12], [0.5, y0 + 0.17], [0.6, y0 + 0.205],
            [0.72, y0 + 0.215], [0.72, y0 + 0.3], [0.2, y0 + 0.3], [0.0, y0 + 0.275], [0.0, y0 + 0.268], [0.12, y0 + 0.24], [0.2, y0 + 0.2],
            [0.23, y0 + 0.17], [0.24, y0 + 0.12], [0.2, y0 + 0.07], [0.12, y0 + 0.03]], 'Forged steel body'),
          R('plate', 0.2, y0 + 0.28, 0.52, 0.02, 'Hardened steel face'),
          R('air', 0.64, y0 + 0.25, 0.025, 0.05, 'Hardy hole'), R('air', 0.59, y0 + 0.27, 0.012, 0.03, 'Pritchel hole'),
          R('mild', 0.2, y0 + 0.3, 0.3, 0.02, 'Horseshoe', { ghost: true }),
          R('mild', 0.9, 0.0, 0.04, 0.9, 'Tool rack', { ghost: true }),
        ];
      })(),
    },
    {
      id: 'manhole-cover', cat: 'Weird & wonderful', name: 'Manhole cover from above', scene: 'street',
      blurb: 'Shoot straight down into a cast-iron manhole cover: a 25 mm plate with ribs underneath. Can anything reach the sewer?',
      fact: 'Manhole covers are round so they cannot fall through their own hole, and heavy (50 kg or more) so traffic cannot rattle them loose.',
      view: [-0.9, -1.25, 0.9, 0.1], aim: [0.0, 0.0, -88], ammo: 'r308', range: 4,
      tests: ['p9', 'p44', 'slug', 'r556', 'r308', 'r50', 'r50ap', 'c20'],
      goal: goal(-0.49, -1.15, 0.98, 1.06, 'Sewer shaft'),
      parts: (() => {
        const out = [];
        out.push(R('gravel', -0.9, -0.3, 0.3, 0.25, 'Road base', { bg: true }), R('gravel', 0.6, -0.3, 0.3, 0.25, 'Road base', { bg: true }));
        out.push(R('asphalt', -0.9, -0.05, 0.5, 0.05, 'Asphalt'), R('asphalt', 0.4, -0.05, 0.5, 0.05, 'Asphalt'));
        out.push(R('soil', -0.9, -1.25, 0.3, 0.95, 'Earth', { bg: true }), R('soil', 0.6, -1.25, 0.3, 0.95, 'Earth', { bg: true }));
        out.push(R('concrete', -0.6, -1.25, 0.1, 1.0, 'Precast shaft ring'), R('concrete', 0.5, -1.25, 0.1, 1.0, 'Precast shaft ring'));
        out.push(P('concrete', [[-0.6, -0.25], [-0.5, -0.25], [-0.37, -0.06], [-0.4, -0.06]], 'Cone section'), P('concrete', [[0.5, -0.25], [0.6, -0.25], [0.4, -0.06], [0.37, -0.06]], 'Cone section'));
        out.push(R('concrete', -0.42, -0.06, 0.06, 0.06, 'Bedding mortar'), R('concrete', 0.36, -0.06, 0.06, 0.06, 'Bedding mortar'));
        out.push(P('castiron', [[-0.36, -0.06], [-0.3, -0.06], [-0.3, -0.03], [-0.315, -0.03], [-0.315, 0.0], [-0.36, 0.0]], 'Cast-iron frame'));
        out.push(P('castiron', [[0.3, -0.06], [0.36, -0.06], [0.36, 0.0], [0.315, 0.0], [0.315, -0.03], [0.3, -0.03]], 'Cast-iron frame'));
        out.push(R('castiron', -0.312, -0.025, 0.624, 0.025, 'Cover plate (25 mm cast iron)'));
        for (const x of [-0.25, -0.15, -0.05, 0.05, 0.15, 0.25]) out.push(R('castiron', x - 0.008, -0.06, 0.016, 0.035, 'Rib'));
        for (let y = -1.0; y < -0.2; y += 0.25) out.push(R('mild', -0.5, y, 0.12, 0.02, 'Step iron'));
        out.push(R('water', -0.5, -1.25, 1.0, 0.1, 'Sewage'));
        return out;
      })(),
    },
    {
      id: 'grand-piano', cat: 'Weird & wonderful', name: 'Under the grand piano', scene: 'indoor',
      blurb: 'Hiding under a grand piano, shot from above: the lid, the strings, a 150 kg cast-iron plate, then the soundboard.',
      fact: 'The cast-iron plate in a grand piano holds back about 20 tonnes of string tension. It is the heaviest part of the instrument.',
      view: [-0.4, -0.05, 2.05, 1.55], aim: [0.75, 0.969, -65], ammo: 'p9', range: 4,
      tests: ['p9', 'p44', 'buck', 'r556', 'r308', 'r762ap', 'r50', 'r50ap'],
      goal: goal(0.3, 0.005, 1.4, 0.6, 'Under the piano'),
      parts: [
        ground(-0.4, 2.05, 0.05, 'oak', 'Parquet floor'),
        R('oak', 0.12, 0.0, 0.08, 0.62, 'Leg'), R('oak', 1.62, 0.0, 0.08, 0.62, 'Leg'),
        R('oak', 0.22, 0.0, 0.03, 0.62, 'Pedal lyre', { ghost: true }),
        // case
        R('oak', 0.0, 0.62, 0.3, 0.1, 'Keybed'), R('plastic', -0.12, 0.72, 0.42, 0.03, 'Keys'), R('oak', -0.14, 0.72, 0.02, 0.06, 'Key slip'),
        R('oak', 0.15, 0.75, 0.15, 0.06, 'Fallboard'),
        R('oak', 0.3, 0.62, 0.06, 0.33, 'Belly rail'), R('oak', 1.73, 0.62, 0.07, 0.33, 'Rim (laminated maple)'),
        R('oak', 0.36, 0.8, 0.12, 0.06, 'Pin block'),
        R('pine', 0.36, 0.72, 1.37, 0.009, 'Spruce soundboard (9 mm)'),
        ...[0.45, 0.6, 0.75, 0.9, 1.05, 1.2, 1.35, 1.5, 1.65].map(x => R('pine', x, 0.695, 0.022, 0.025, 'Rib')),
        R('pine', 0.62, 0.62, 0.08, 0.075, 'Brace beam'), R('pine', 1.22, 0.62, 0.08, 0.075, 'Brace beam'),
        // iron plate with openings, strings above it
        R('castiron', 0.36, 0.8, 1.37, 0.02, 'Cast-iron plate (20 mm)'),
        R('air', 0.5, 0.8, 0.14, 0.02, 'Plate opening'), R('air', 1.0, 0.8, 0.2, 0.02, 'Plate opening'), R('air', 1.38, 0.8, 0.16, 0.02, 'Plate opening'),
        R('mild', 0.4, 0.86, 1.3, 0.0012, 'Steel string'),
        R('plywood', 0.0, 0.95, 1.8, 0.019, 'Lid (19 mm)'),
        R('oak', -0.3, 0.0, 0.05, 0.5, 'Piano bench', { ghost: true }), R('leather', -0.35, 0.5, 0.25, 0.05, 'Bench top', { ghost: true }),
      ],
    },
    {
      id: 'filing-cabinets', cat: 'Weird & wonderful', name: 'Row of filing cabinets', scene: 'indoor',
      blurb: 'Three steel filing cabinets side by side, drawers a third full of paper. Office cover, shot from the end of the row.',
      fact: 'The steel of a filing cabinet is under a millimetre thick. The paper inside is what does the work.',
      view: [-0.55, -0.05, 1.98, 1.45], aim: [0.0, 0.85, 0], ammo: 'p9', range: 10,
      tests: ['p9', 'p44', 'buck', 'slug', 'r556', 'r308', 'r50', 'r50ap'],
      goal: goal(1.43, 0.0, 0.53, 1.4, 'Behind the cabinets'),
      parts: (() => {
        const out = [ground(-0.55, 1.98, 0.05, 'concrete', 'Office floor')];
        for (let c = 0; c < 3; c++) {
          const x0 = c * 0.475;
          out.push(R('mild', x0, 0.0, 0.0008, 1.32, 'Cabinet side (0.8 mm)'), R('mild', x0 + 0.4692, 0.0, 0.0008, 1.32, 'Cabinet side (0.8 mm)'));
          out.push(R('mild', x0, 1.3192, 0.47, 0.0008, 'Cabinet top'));
          for (let k = 0; k < 4; k++) {
            const y = 0.04 + k * 0.32;
            out.push(R('mild', x0 + 0.015, y, 0.0006, 0.27, 'Drawer side'), R('mild', x0 + 0.4544, y, 0.0006, 0.27, 'Drawer side'),
              R('mild', x0 + 0.015, y, 0.44, 0.0006, 'Drawer bottom'));
            out.push(R('paper', x0 + 0.06 + (k % 2) * 0.03, y + 0.01, 0.05, 0.25, 'Hanging files (paper)'),
              R('paper', x0 + 0.26 + (k % 2) * 0.04, y + 0.01, 0.05, 0.25, 'Hanging files (paper)'));
          }
        }
        out.push(R('plastic', 0.1, 1.32, 0.25, 0.04, 'Desk tray', { ghost: true }), R('plastic', 1.1, 1.32, 0.06, 0.1, 'Plant pot', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'watermelons', cat: 'Weird & wonderful', name: 'Row of watermelons', scene: 'field',
      blurb: 'Three big watermelons in a row on a plank. A thin rind around 25 cm of what is basically water, three times over.',
      fact: 'A watermelon is about 92% water, which is why it bursts so spectacularly: the bullet shoves the water sideways all at once.',
      view: [-0.45, 0.45, 1.4, 1.4], aim: [0.0, 0.915, 0], ammo: 'p9', range: 10,
      tests: ['p22', 'p9', 'p44', 'p500', 'slug', 'r556', 'r308', 'r50ap'],
      goal: goal(0.93, 0.46, 0.45, 0.86, 'Past the last melon'),
      parts: (() => {
        const ell = (m, cx, cy, rx, ry, label) => { const pts = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return P(m, pts, label); };
        const out = [ground(-0.45, 1.4, 0.05, 'soil', 'Field')];
        out.push(R('pine', -0.1, 0.0, 0.05, 0.76, 'Sawhorse leg'), R('pine', 0.85, 0.0, 0.05, 0.76, 'Sawhorse leg'));
        out.push(R('pine', -0.15, 0.76, 1.1, 0.04, 'Plank'));
        for (let i = 0; i < 3; i++) {
          const cx = 0.15 + i * 0.305;
          out.push(ell('gel', cx, 0.915, 0.15, 0.115, 'Rind (12 mm)'), ell('water', cx, 0.915, 0.138, 0.103, 'Flesh (92% water)'));
        }
        return out;
      })(),
    },
  ]);
})(typeof self !== 'undefined' ? self : this);
