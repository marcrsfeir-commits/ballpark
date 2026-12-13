/* BREACH maps - set B: Cars & trucks, Armour & shields, Vaults & safes, Nature & water */
(function (root) {
  'use strict';
  const B = (typeof module !== 'undefined' && module.exports) ? require('./maps.js') : root.BreachMaps;
  const { R, P, C, RR, box, tube, stackX, stackY, rebar, slats, ground, goal, Rot, shell, rrect, inset } = B.H;

  // ---- local helpers ----
  // points along a circular arc (degrees, a0 -> a1)
  const arc = (cx, cy, r, a0, a1, n) => {
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  };
  // curved plate: the ring between radius r - t and r, from angle a0 to a1 (helmets, breastplates, logs)
  const band = (m, cx, cy, r, t, a0, a1, label, n) => P(m, [...arc(cx, cy, r, a0, a1, n || 24), ...arc(cx, cy, r - t, a1, a0, n || 24)], label);
  // straight slab of thickness t laid along p0 -> p1 (t goes to the left of the direction)
  const strip = (m, p0, p1, t, label, o) => {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy), nx = -dy / l * t, ny = dx / l * t;
    return P(m, [p0, p1, [p1[0] + nx, p1[1] + ny], [p0[0] + nx, p0[1] + ny]], label, o);
  };
  // wheel: tyre + rim ring
  const wheel = (cx, cy, r, rim) => [C('rubber', cx, cy, r, 'Tyre'), C('alu', cx, cy, rim, 'Wheel rim'), C('air', cx, cy, rim - 0.025, 'Air')];

  B.add([
    // =====================================================================  CARS & TRUCKS
    {
      id: 'windscreen', cat: 'Cars & trucks', name: 'Through the windscreen', scene: 'street',
      blurb: 'A laminated windscreen raked at nearly 60 degrees, then the driver. Is a slanted pane any help at all?',
      fact: 'A windscreen is two 2 mm sheets of glass glued to a plastic film. It stops gravel and keeps you in the car, not bullets.',
      view: [-0.55, -0.1, 3.05, 1.8], aim: [1.293, 1.15, 0], ammo: 'p9', range: 15,
      tests: ['bb', 'p22', 'p9', 'p45', 'buck', 'r556', 'baseball', 'brick'],
      goal: goal(1.72, 0.98, 0.4, 0.36, "Driver's seat"),
      parts: [
        ground(-0.55, 3.05, 0.1, 'asphalt', 'Road'),
        P('mild', [[-0.02, 0.3], [-0.02, 0.72], [1.0, 0.94], [1.62, 1.36], [2.8, 1.36], [3.05, 1.0], [3.05, 0.3]], 'Body side', { ghost: true, side: true }),
        ...wheel(0.42, 0.31, 0.31, 0.19), ...wheel(2.82, 0.31, 0.31, 0.19),
        R('plastic', -0.02, 0.3, 0.004, 0.42, 'Bumper cover'), box('alu', 0.0, 0.42, 0.06, 0.12, 0.004, 'Crash beam'),
        P('mild', [[-0.02, 0.72], [1.0, 0.94], [1.0, 0.9408], [-0.02, 0.7208]], 'Bonnet'),
        R('castiron', 0.3, 0.38, 0.42, 0.36, 'Engine', { ghost: true }),
        R('mild', 1.0, 0.3, 0.0012, 0.64, 'Firewall'), R('mild', 1.0, 0.3, 2.0, 0.001, 'Floor pan'),
        P('plastic', [[1.01, 0.72], [1.45, 0.74], [1.5, 0.84], [1.3, 0.925], [1.02, 0.945]], 'Dashboard'),
        Rot('mild', 1.36, 0.84, 0.3, 0.035, 28, 'Steering column'),
        Rot('plastic', 1.52, 0.92, 0.36, 0.03, 70, 'Steering wheel'),
        strip('lglass', [1.0, 0.95], [1.62, 1.36], 0.005, 'Laminated windscreen (2.1 + 0.76 + 2.1 mm)'),
        R('mild', 1.6, 1.36, 1.45, 0.0008, 'Roof'), R('foam', 1.6, 1.335, 1.45, 0.025, 'Headliner'),
        RR('foam', 1.65, 0.42, 0.5, 0.13, 0.04, 'Seat cushion'),
        Rot('foam', 2.13, 0.8, 0.12, 0.6, -12, 'Seat back'), Rot('mild', 2.14, 0.8, 0.003, 0.56, -12, 'Seat frame'),
        RR('foam', 2.16, 1.12, 0.1, 0.2, 0.04, 'Headrest'),
        RR('foam', 2.45, 0.42, 0.55, 0.13, 0.04, 'Rear seat', { ghost: true }),
        strip('tglass', [3.05, 1.0], [2.8, 1.36], 0.004, 'Rear window', { ghost: true }),
      ],
    },
    {
      id: 'pickup-tailgate', cat: 'Cars & trucks', name: 'Pickup from behind', scene: 'street',
      blurb: 'Shot from behind: a double-skinned tailgate, 1.7 m of empty bed, then the cab wall and the back seat.',
      fact: 'A tailgate is two thin steel skins with air between them. To a bullet it is barely there.',
      view: [-0.95, -0.1, 3.05, 2.15], aim: [0.0, 1.12, -2], ammo: 'p9', range: 20,
      tests: ['bb', 'pellet', 'p22', 'p9', 'p45', 'birdshot', 'buck', 'r556'],
      goal: goal(1.95, 0.95, 1.05, 0.88, 'Crew cab'),
      parts: [
        ground(-0.95, 3.05, 0.1, 'asphalt', 'Road'),
        P('mild', [[-0.02, 0.6], [-0.02, 1.4], [1.78, 1.4], [1.82, 1.84], [2.7, 1.86], [3.05, 1.55], [3.05, 0.6]], 'Body side', { ghost: true, side: true }),
        ...wheel(0.85, 0.4, 0.4, 0.25),
        box('mild', -0.06, 0.56, 0.16, 0.16, 0.003, 'Rear bumper'),
        // tailgate: outer skin, bracing, inner skin, liner
        R('mild', 0.0, 0.84, 0.0008, 0.56, 'Tailgate outer skin'),
        box('mild', 0.0008, 1.02, 0.045, 0.04, 0.0008, 'Tailgate brace'),
        R('mild', 0.02, 1.16, 0.0015, 0.12, 'Latch rod'),
        R('mild', 0.0458, 0.84, 0.0008, 0.56, 'Tailgate inner skin'),
        R('plastic', 0.0466, 0.88, 0.005, 0.52, 'Bed liner'),
        R('mild', 0.0, 1.4, 0.0524, 0.002, 'Tailgate cap'),
        // bed
        R('mild', 0.05, 0.86, 1.72, 0.0009, 'Bed floor'), R('plastic', 0.05, 0.8609, 1.72, 0.006, 'Bed liner'),
        R('mild', 0.1, 0.62, 1.6, 0.06, 'Chassis rail', { ghost: true }),
        RR('rubber', 0.95, 0.64, 0.6, 0.2, 0.08, 'Spare tyre', { ghost: true }),
        box('alu', 1.4, 1.4, 0.36, 0.22, 0.002, 'Toolbox'),
        R('mild', 1.77, 0.86, 0.0008, 0.54, 'Bed front wall'),
        // cab
        R('mild', 1.8, 0.86, 0.0008, 0.58, 'Cab back wall'),
        R('tglass', 1.8, 1.44, 0.005, 0.38, 'Rear window'),
        R('mild', 1.78, 1.82, 1.27, 0.0009, 'Cab roof'),
        R('mild', 1.8, 0.92, 1.25, 0.0012, 'Cab floor'),
        R('plastic', 1.81, 0.9, 0.003, 0.52, 'Back wall trim'),
        R('foam', 1.82, 0.95, 0.11, 0.5, 'Rear seat back'), R('mild', 1.875, 0.97, 0.002, 0.46, 'Seat frame'),
        RR('foam', 1.93, 0.92, 0.5, 0.13, 0.04, 'Rear seat cushion'),
        RR('foam', 2.6, 0.92, 0.42, 0.6, 0.05, 'Front seat', { ghost: true }),
      ],
    },
    {
      id: 'police-door', cat: 'Cars & trucks', name: 'Police car door (IIIA)', scene: 'street',
      blurb: 'An officer crouches behind the open door of a patrol car fitted with a IIIA aramid panel. Does it hold?',
      fact: 'Ordinary doors stop almost nothing, so many patrol cars get aramid door panels. They are rated for handguns only.',
      view: [-0.85, -0.08, 1.35, 1.55], aim: [0.0, 0.64, 0], ammo: 'p44', range: 10,
      tests: ['p9', 'p45', 'p357', 'p44', 'p57', 'slug', 'r556', 'r308'],
      goal: goal(0.12, 0.05, 0.5, 1.2, 'Officer behind the door'),
      parts: [
        ground(-0.85, 1.35, 0.08, 'asphalt', 'Road'),
        C('plastic', 0.3, 1.12, 0.1, 'Officer', { ghost: true }), Rot('plastic', 0.33, 0.72, 0.24, 0.52, 10, 'Officer', { ghost: true }),
        Rot('plastic', 0.45, 0.4, 0.4, 0.14, 0, 'Officer', { ghost: true }), Rot('plastic', 0.26, 0.2, 0.13, 0.4, 0, 'Officer', { ghost: true }),
        R('mild', 0.0, 0.32, 0.0008, 0.66, 'Door outer skin'),
        R('aramid', 0.004, 0.36, 0.010, 0.6, 'IIIA aramid panel (10 mm)'),
        tube('hsla', 0.04, 0.6, 0.017, 0.0025, 'Side-impact beam'),
        R('tglass', 0.065, 0.4, 0.004, 0.56, 'Window glass (wound down)'),
        R('mild', 0.072, 0.74, 0.0015, 0.2, 'Window regulator'),
        R('mild', 0.085, 0.32, 0.0008, 0.66, 'Door inner panel'), R('plastic', 0.0858, 0.32, 0.003, 0.66, 'Door trim'),
        R('mild', 0.0, 0.32, 0.089, 0.002, 'Door bottom'),
        R('mild', 0.0, 0.98, 0.089, 0.012, 'Window sill'),
        R('mild', 0.01, 0.99, 0.015, 0.38, 'Window frame', { ghost: true }),
        R('mild', 0.0, 1.37, 0.06, 0.015, 'Window frame top'),
        R('rubber', 0.6, 0.0, 0.25, 0.66, 'Front tyre', { ghost: true }),
        P('mild', [[0.55, 0.66], [1.35, 0.72], [1.35, 0.74], [0.55, 0.68]], 'Bonnet', { ghost: true }),
      ],
    },
    {
      id: 'suv-b4', cat: 'Cars & trucks', name: 'Armoured SUV window (B4)', scene: 'street',
      blurb: 'A B4 civilian armoured SUV: 35 mm of glass and polycarbonate in the window, 3.5 mm armour steel in the door.',
      fact: 'B4 is rated to stop a .44 Magnum: plenty against a carjacker with a handgun, nowhere near enough against a rifle.',
      view: [-0.8, -0.08, 1.55, 1.7], aim: [0.0, 1.28, 0], ammo: 'p44', range: 5,
      tests: ['p9', 'p357', 'p44', 'p500', 'slug', 'r556', 'r762x39', 'r308'],
      goal: goal(0.11, 0.42, 0.8, 1.1, 'Cabin'),
      parts: [
        ground(-0.8, 1.55, 0.08, 'asphalt', 'Road'),
        RR('rubber', 0.02, 0.0, 0.27, 0.7, 0.08, 'Tyre'), RR('alu', 0.06, 0.13, 0.19, 0.44, 0.03, 'Wheel rim'),
        box('mild', 0.0, 0.32, 0.14, 0.1, 0.002, 'Sill'),
        R('mild', 0.14, 0.36, 1.41, 0.0012, 'Floor pan'),
        // lower door
        R('mild', 0.0, 0.42, 0.0008, 0.62, 'Door outer skin'),
        R('ar500', 0.012, 0.42, 0.0035, 0.62, 'Armour steel (3.5 mm)'),
        tube('hsla', 0.05, 0.68, 0.018, 0.003, 'Side-impact beam'),
        R('mild', 0.1, 0.42, 0.0008, 0.62, 'Door inner panel'), R('plastic', 0.1008, 0.42, 0.003, 0.62, 'Door trim'),
        R('mild', 0.0, 1.04, 0.104, 0.008, 'Window sill'),
        // window: glass-clad polycarbonate, overlap strips at the frame
        R('bglass', 0.0, 1.048, 0.03, 0.44, 'Ballistic glass (30 mm)'),
        R('pc', 0.03, 1.048, 0.005, 0.44, 'Polycarbonate spall liner'),
        R('ar500', 0.035, 1.03, 0.004, 0.05, 'Armour overlap'), R('ar500', 0.035, 1.46, 0.004, 0.05, 'Armour overlap'),
        R('mild', 0.0, 1.488, 0.03, 0.06, 'Roof rail'),
        R('mild', 0.0, 1.548, 1.55, 0.0009, 'Roof'), R('ar500', 0.03, 1.53, 1.52, 0.003, 'Roof armour'),
        // seat and console
        R('mild', 0.24, 0.38, 0.003, 0.56, 'Seat frame'), R('foam', 0.243, 0.38, 0.48, 0.54, 'Seat'), R('mild', 0.723, 0.38, 0.003, 0.56, 'Seat frame'),
        RR('foam', 0.38, 0.95, 0.2, 0.2, 0.05, 'Headrest'),
        box('plastic', 0.85, 0.37, 0.18, 0.3, 0.003, 'Centre console'),
        R('foam', 1.12, 0.38, 0.43, 0.54, 'Passenger seat', { ghost: true }),
      ],
    },
    {
      id: 'cash-van', cat: 'Cars & trucks', name: 'Cash-in-transit van', scene: 'street',
      blurb: 'Aluminium skin over 6 mm armour steel and an aramid spall liner. Built to B6: rifle ball rounds. And the rest?',
      fact: 'Cash vans are rated like armoured limos. The weak point robbers go for is the crew getting in and out, not the walls.',
      view: [-1.15, -0.1, 2.95, 2.75], aim: [0.0, 1.38, 0], ammo: 'r308', range: 50,
      tests: ['p44', 'buck', 'r556', 'r308', 'r762ap', 'r50', 'rpg7'],
      goal: goal(0.03, 0.78, 1.94, 1.72, 'Cash compartment'),
      parts: [
        ground(-1.15, 2.95, 0.1, 'asphalt', 'Road'),
        RR('rubber', 0.02, 0.0, 0.26, 0.72, 0.08, 'Tyre'), RR('alu', 0.06, 0.14, 0.18, 0.44, 0.03, 'Wheel rim'),
        RR('rubber', 1.72, 0.0, 0.26, 0.72, 0.08, 'Tyre'), RR('alu', 1.76, 0.14, 0.18, 0.44, 0.03, 'Wheel rim'),
        R('mild', 0.0, 0.72, 2.0, 0.006, 'Floor armour'), R('plywood', 0.03, 0.726, 1.94, 0.018, 'Floor'),
        // left wall (shot side)
        ...stackX(0.0, 0.72, 1.84, [['alu', 0.0012, 'Aluminium skin'], ['ar500', 0.006, 'Armour steel (6 mm)'], ['aramidc', 0.008, 'Aramid spall liner'], ['plywood', 0.012, 'Plywood lining']]),
        // right wall
        ...stackX(1.9728, 0.72, 1.84, [['plywood', 0.012, 'Plywood lining'], ['aramidc', 0.008, 'Aramid spall liner'], ['ar500', 0.006, 'Armour steel (6 mm)'], ['alu', 0.0012, 'Aluminium skin']]),
        R('alu', 0.0, 2.56, 2.0, 0.0012, 'Roof skin'), R('ar500', 0.0, 2.55, 2.0, 0.005, 'Roof armour'),
        // cash trolley and cassettes
        box('mild', 0.35, 0.75, 0.62, 1.1, 0.003, 'Cash trolley'),
        ...[0.8, 1.1, 1.4].map(y => box('plastic', 0.38, y, 0.56, 0.22, 0.004, 'Cash cassette', 'paper', 'Banknotes')),
        R('copper', 1.2, 0.75, 0.4, 0.22, 'Coin bags'),
        R('mild', 1.15, 1.4, 0.8, 0.01, 'Shelf'), R('paper', 1.25, 1.41, 0.6, 0.2, 'Banknote bundles'),
      ],
    },
    {
      id: 'state-limo', cat: 'Cars & trucks', name: 'Head-of-state limo', scene: 'street',
      blurb: 'A sniper on a rooftop fires down at a 127 mm window of glass and polycarbonate. The door below is 200 mm thick.',
      fact: 'Presidential limos are built well beyond any civilian rating. Their windows are around five inches of glass and plastic.',
      view: [-1.0, -0.1, 1.95, 1.8], aim: [0.0, 1.32, -20], ammo: 'r50', range: 200,
      tests: ['r308', 'r762ap', 'r338', 'r50', 'r50ap', 'r145', 'rpg7', 'rpg7vr'],
      goal: goal(0.21, 0.52, 1.1, 0.93, 'Rear seat'),
      parts: [
        ground(-1.0, 1.95, 0.1, 'asphalt', 'Road'),
        RR('rubber', 0.02, 0.0, 0.3, 0.76, 0.09, 'Run-flat tyre'), RR('alu', 0.07, 0.15, 0.2, 0.46, 0.03, 'Wheel rim'),
        R('hardplate', 0.0, 0.4, 1.95, 0.012, 'Blast floor'), R('foam', 0.2, 0.412, 1.75, 0.03, 'Floor insulation'),
        // the door: 200 mm of layers
        ...stackX(0.0, 0.42, 0.58, [['mild', 0.002, 'Steel skin'], ['hardplate', 0.012, 'Hardened steel'], ['alumina', 0.02, 'Ceramic tiles'], ['ti', 0.01, 'Titanium'],
          ['aramidc', 0.03, 'Aramid backing'], ['gap', 0.1], ['alu', 0.004, 'Inner panel'], ['leather', 0.003, 'Leather trim']]),
        R('hardplate', 0.0, 0.988, 0.2, 0.012, 'Window sill armour'),
        // the window: 127 mm
        ...stackX(0.0, 1.0, 0.46, [['bglass', 0.026, 'Ballistic glass'], ['pc', 0.003, 'Polycarbonate interlayer'], ['bglass', 0.026, 'Ballistic glass'], ['pc', 0.003, 'Polycarbonate interlayer'],
          ['bglass', 0.026, 'Ballistic glass'], ['pc', 0.003, 'Polycarbonate interlayer'], ['bglass', 0.026, 'Ballistic glass'], ['pc', 0.014, 'Polycarbonate spall layer']]),
        R('hardplate', 0.0, 1.46, 0.16, 0.06, 'Window frame armour'),
        R('mild', 0.0, 1.52, 1.95, 0.002, 'Roof skin'), R('hardplate', 0.02, 1.505, 1.93, 0.015, 'Roof armour'),
        // rear seat
        R('leather', 0.35, 0.45, 0.6, 0.42, 'Rear seat'), R('foam', 0.355, 0.455, 0.59, 0.41, 'Seat foam'),
        RR('leather', 0.95, 0.45, 0.16, 0.9, 0.05, 'Seat back'), R('foam', 0.96, 0.46, 0.14, 0.88, 'Seat foam'),
        box('mild', 1.3, 0.44, 0.5, 0.5, 0.003, 'Comms equipment', 'electronics', 'Radios'),
      ],
    },
    {
      id: 'semi-engine', cat: 'Cars & trucks', name: 'Semi truck, head on', scene: 'desert',
      blurb: 'Stopping a truck head-on: grille, radiator, then a 15-litre diesel lengthwise, six cylinders deep, before the cab.',
      fact: 'Armies use .50 calibre rifles to stop vehicles at checkpoints. Ball rounds splash on the block; hard-cored AP rounds reach the cylinders.',
      view: [-0.65, -0.1, 3.55, 2.7], aim: [0.12, 1.16, 0], ammo: 'r50', range: 150,
      tests: ['r308', 'r50', 'r50ap', 'r145', 'c20', 'c30', 'rpg7', 'k120'],
      goal: goal(0.52, 0.95, 1.037, 0.47, 'Cylinders'),
      parts: (() => {
        const out = [
          ground(-0.65, 3.55, 0.1, 'asphalt', 'Road'),
          ...wheel(0.75, 0.52, 0.52, 0.3), ...wheel(3.3, 0.52, 0.52, 0.3),
          box('mild', -0.08, 0.48, 0.2, 0.34, 0.006, 'Steel bumper'),
          R('mild', 0.1, 0.85, 0.015, 0.95, 'Chrome grille', { ghost: true }),
          R('alu', 0.16, 0.9, 0.004, 0.86, 'Charge-air cooler'),
          R('alu', 0.2, 0.9, 0.002, 0.86, 'Radiator'), R('water', 0.202, 0.9, 0.04, 0.86, 'Radiator coolant'), R('alu', 0.242, 0.9, 0.002, 0.86, 'Radiator'),
          R('plastic', 0.3, 0.9, 0.004, 0.86, 'Fan shroud'),
          R('castal', 0.44, 0.72, 0.012, 0.78, 'Front gear cover'),
          R('castiron', 0.452, 0.72, 1.16, 0.7, 'Engine block'),
          R('castiron', 0.452, 1.42, 1.16, 0.13, 'Cylinder head'), R('castal', 0.47, 1.55, 1.12, 0.06, 'Valve cover'),
          R('castal', 0.47, 0.5, 1.1, 0.22, 'Oil pan'), R('mild', 0.47, 0.72, 1.12, 0.012, 'Crankshaft (main bearings)', { ghost: true }),
          R('water', 0.47, 0.98, 0.022, 0.4, 'Water jacket'),
        ];
        for (let i = 0; i < 6; i++) {
          const bx = 0.52 + i * 0.18;
          out.push(R('air', bx, 0.95, 0.137, 0.47, 'Cylinder bore'));
          out.push(R('castal', bx, [0.95, 0.99, 1.03, 0.95, 1.03, 0.99][i] - 0.0, 0.137, 0.1, 'Piston'));
          out.push(R('water', bx + 0.149, 0.98, 0.019, 0.4, 'Water jacket'));
        }
        out.push(
          R('castiron', 1.612, 0.62, 0.04, 0.7, 'Flywheel housing'), R('mild', 1.66, 0.6, 0.05, 0.48, 'Flywheel'),
          P('plastic', [[0.08, 1.8], [1.72, 1.98], [1.72, 1.986], [0.08, 1.806]], 'Fibreglass hood'),
          R('alu', 1.72, 0.98, 0.003, 1.0, 'Firewall'), R('foam', 1.723, 0.98, 0.03, 1.0, 'Insulation'),
          R('alu', 1.72, 0.97, 1.6, 0.003, 'Cab floor'),
          P('plastic', [[1.755, 1.55], [2.1, 1.6], [2.1, 1.78], [1.755, 1.95]], 'Dashboard'),
          strip('lglass', [1.75, 1.98], [1.95, 2.55], 0.006, 'Windshield'),
          R('alu', 1.95, 2.55, 1.6, 0.003, 'Cab roof'),
          RR('foam', 2.45, 1.0, 0.5, 0.75, 0.06, 'Driver seat', { ghost: true }),
        );
        return out;
      })(),
    },
    {
      id: 'f1-cell', cat: 'Cars & trucks', name: 'F1 survival cell', scene: 'street',
      blurb: 'Cut across the cockpit: a Zylon anti-intrusion panel over a carbon and honeycomb tub. Made to stop debris.',
      fact: 'F1 tub sides carry Zylon panels, the fibre once used in body armour, so a broken wishbone cannot spear the driver.',
      view: [-0.85, -0.05, 0.85, 1.1], aim: [-0.33, 0.3, 0], ammo: 'jav', range: 6,
      tests: ['golf', 'jav', 'bb', 'p9', 'p44', 'buck', 'r556', 'r308'],
      goal: goal(-0.29, 0.1, 0.58, 0.44, 'Cockpit'),
      parts: [
        ground(-0.85, 0.85, 0.05, 'asphalt', 'Track'),
        R('plywood', -0.15, 0.0, 0.3, 0.01, 'Plank (wood composite)'),
        R('cfrp', -0.75, 0.01, 1.5, 0.004, 'Floor'),
        // tub floor
        R('cfrp', -0.33, 0.04, 0.66, 0.002, 'Tub skin'), R('honeycomb', -0.33, 0.042, 0.66, 0.018, 'Honeycomb'), R('cfrp', -0.33, 0.06, 0.66, 0.002, 'Tub skin'),
        // left side (shot side): Zylon, CFRP, honeycomb, CFRP
        ...stackX(-0.33, 0.04, 0.52, [['zylon', 0.0062, 'Zylon anti-intrusion panel'], ['cfrp', 0.002, 'Carbon skin'], ['honeycomb', 0.02, 'Aluminium honeycomb'], ['cfrp', 0.002, 'Carbon skin']]),
        ...stackX(0.2998, 0.04, 0.52, [['cfrp', 0.002, 'Carbon skin'], ['honeycomb', 0.02, 'Aluminium honeycomb'], ['cfrp', 0.002, 'Carbon skin'], ['zylon', 0.0062, 'Zylon anti-intrusion panel']]),
        R('foam', -0.3, 0.42, 0.06, 0.14, 'Headrest padding'), R('foam', 0.24, 0.42, 0.06, 0.14, 'Headrest padding'),
        // seat shell
        P('cfrp', [[-0.22, 0.07], [0.22, 0.07], [0.22, 0.45], [0.218, 0.45], [0.218, 0.072], [-0.218, 0.072], [-0.218, 0.45], [-0.22, 0.45]], 'Seat shell'),
        // halo
        ...tube('ti', -0.24, 0.78, 0.024, 0.004, 'Halo (titanium)'), ...tube('ti', 0.24, 0.78, 0.024, 0.004, 'Halo (titanium)'),
        RR('linen', -0.17, 0.075, 0.34, 0.46, 0.08, 'Driver', { ghost: true }), C('plastic', 0.0, 0.64, 0.13, 'Helmet', { ghost: true }),
        R('cfrp', -0.75, 0.014, 0.4, 0.03, 'Bargeboard', { ghost: true }), R('cfrp', 0.35, 0.014, 0.4, 0.03, 'Bargeboard', { ghost: true }),
      ],
    },

    // =====================================================================  ARMOUR & SHIELDS
    {
      id: 'riot-shield', cat: 'Armour & shields', name: 'Police riot shield', scene: 'street',
      blurb: 'A clear 6 mm polycarbonate riot shield, made for bricks and bottles. What happens when someone brings a gun?',
      fact: 'Riot shields are not bullet resistant. Polycarbonate shrugs off a thrown brick, but even a .22 goes straight through.',
      view: [-1.45, -0.08, 1.2, 1.95], aim: [0.0, 1.2, 0], ammo: 'p9', range: 10,
      tests: ['brick', 'baseball', 'golf', 'slingshot', 'bb', 'p22', 'p380', 'p9'],
      goal: goal(0.03, 0.3, 0.45, 1.55, 'Officer behind the shield'),
      parts: [
        ground(-1.45, 1.2, 0.08, 'asphalt', 'Road'),
        C('plastic', 0.24, 1.66, 0.11, 'Officer', { ghost: true }), RR('plastic', 0.12, 0.88, 0.25, 0.66, 0.06, 'Officer', { ghost: true }),
        R('plastic', 0.14, 0.0, 0.09, 0.9, 'Officer', { ghost: true }), R('plastic', 0.27, 0.0, 0.09, 0.9, 'Officer', { ghost: true }),
        R('rubber', -0.003, 0.47, 0.0105, 0.012, 'Edge trim'), R('rubber', -0.003, 1.53, 0.0105, 0.012, 'Edge trim'),
        R('pc', 0.0, 0.48, 0.006, 1.06, 'Polycarbonate shield (6 mm)'),
        R('foam', 0.006, 0.84, 0.025, 0.24, 'Arm pad'),
        R('plastic', 0.031, 0.86, 0.06, 0.02, 'Handle'), R('plastic', 0.031, 1.02, 0.06, 0.02, 'Arm strap'),
      ],
    },
    {
      id: 'ballistic-shield', cat: 'Armour & shields', name: 'Ballistic shield (IIIA)', scene: 'indoor',
      blurb: 'A SWAT entry shield: 12 mm of pressed polyethylene and a small glass viewport. Is the window the weak spot?',
      fact: 'The viewport is rated the same as the shield, so it has to be thick. Against rifles, teams switch to heavy steel or ceramic shields.',
      view: [-0.95, 0.68, 0.75, 1.86], aim: [0.0, 1.47, 0], ammo: 'p44', range: 7,
      tests: ['p9', 'p357', 'p44', 'p500', 'p57', 'slug', 'r556', 'r308'],
      goal: goal(0.04, 0.78, 0.42, 0.98, 'Officer behind the shield'),
      parts: [
        C('plastic', 0.2, 1.6, 0.115, 'Officer', { ghost: true }), RR('plastic', 0.1, 0.68, 0.27, 0.78, 0.06, 'Officer', { ghost: true }),
        R('plastic', -0.0015, 0.75, 0.0015, 0.66, 'Cover'), R('plastic', -0.0015, 1.53, 0.0015, 0.12, 'Cover'),
        R('uhmwpe', 0.0, 0.75, 0.012, 0.66, 'Polyethylene panel (12 mm)'), R('uhmwpe', 0.0, 1.53, 0.012, 0.12, 'Polyethylene panel (12 mm)'),
        R('mild', -0.0015, 1.41, 0.037, 0.008, 'Viewport frame'), R('mild', -0.0015, 1.522, 0.037, 0.008, 'Viewport frame'),
        R('bglass', -0.0015, 1.418, 0.03, 0.104, 'Viewport glass (30 mm)'), R('pc', 0.0285, 1.418, 0.005, 0.104, 'Polycarbonate backing (5 mm)'),
        R('foam', 0.012, 1.0, 0.03, 0.2, 'Arm pad'), R('alu', 0.042, 1.06, 0.045, 0.02, 'Handle'),
        R('rubber', -0.004, 1.65, 0.018, 0.012, 'Edge trim'), R('rubber', -0.004, 0.738, 0.018, 0.012, 'Edge trim'),
      ],
    },
    {
      id: 'knight-plate', cat: 'Armour & shields', name: 'Knight in plate armour', scene: 'castle',
      blurb: 'A 2 mm tempered steel breastplate over a padded arming doublet. A war arrow comes in from 50 m. Agincourt?',
      fact: 'Bulletproof once meant proofed: armourers fired a pistol at a new breastplate and kept the dent as a proof mark.',
      view: [-0.95, 0.62, 0.85, 1.88], aim: [0.001, 1.25, -8], ammo: 'longbow', range: 50,
      tests: ['slingshot', 'longbow', 'compound', 'arbalest', 'crossbow', 'musket', 'p22', 'p9'],
      goal: goal(0.06, 1.02, 0.2, 0.4, "Knight's chest"),
      parts: [
        R('plate', 0.06, 0.62, 0.09, 0.36, 'Leg harness', { ghost: true }), R('plate', 0.17, 0.62, 0.09, 0.36, 'Leg harness', { ghost: true }),
        C('plate', 0.15, 1.63, 0.12, 'Bascinet', { ghost: true }), R('plate', 0.08, 1.44, 0.15, 0.08, 'Gorget', { ghost: true }),
        RR('plate', 0.12, 1.12, 0.09, 0.3, 0.04, 'Arm harness', { ghost: true }),
        ...[0, 1, 2].map(i => Rot('plate', 0.065 + i * 0.012, 0.985 - i * 0.045, 0.002, 0.06, -12, 'Fauld lame')),
        band('plate', 0.5, 1.22, 0.5, 0.002, 155, 205, 'Breastplate (2 mm tempered steel)'),
        band('linen', 0.5, 1.22, 0.498, 0.012, 155, 205, 'Arming doublet (padded linen)'),
        band('plate', -0.2, 1.22, 0.5, 0.0018, -25, 25, 'Backplate'),
      ],
    },
    {
      id: 'chainmail', cat: 'Armour & shields', name: 'Mail hauberk', scene: 'castle',
      blurb: 'Riveted iron mail over a thick padded aketon, the armour of the Crusades. Arrows, bolts or a sling stone?',
      fact: 'Mail is great against cuts but a narrow bodkin point can burst the rings. The padding underneath does a lot of the stopping.',
      view: [-0.95, 0.5, 0.9, 1.84], aim: [0.0094, 1.15, -5], ammo: 'longbow', range: 50,
      tests: ['slingshot', 'baseball', 'arbalest', 'longbow', 'compound', 'crossbow', 'musket', 'p22'],
      goal: goal(0.05, 0.62, 0.22, 0.76, 'Body under the mail'),
      parts: [
        R('linen', 0.07, 0.5, 0.09, 0.12, 'Leg', { ghost: true }), R('linen', 0.18, 0.5, 0.09, 0.12, 'Leg', { ghost: true }),
        C('mild', 0.17, 1.6, 0.115, 'Mail coif', { ghost: true }), P('mild', [[0.04, 1.66], [0.3, 1.66], [0.17, 1.84]], 'Nasal helm', { ghost: true }),
        band('mild', 1.2, 1.0, 1.2, 0.001, 160, 200, 'Riveted mail (as 1 mm of iron)'),
        band('linen', 1.2, 1.0, 1.199, 0.025, 160, 200, 'Padded aketon (25 mm)'),
        band('mild', -0.88, 1.0, 1.2, 0.001, -20, 20, 'Riveted mail (as 1 mm of iron)'),
        R('leather', 0.02, 0.92, 0.29, 0.03, 'Belt'),
      ],
    },
    {
      id: 'scutum', cat: 'Armour & shields', name: 'Roman scutum', scene: 'field',
      blurb: 'A legionary shield: 9 mm of glued birch plywood under linen and calfskin, with an iron boss. Here comes a pilum.',
      fact: 'The pilum had a long thin iron shank, built to punch through a shield and bend so the shield became useless.',
      view: [-1.3, -0.08, 1.2, 1.75], aim: [0.0197, 1.05, 0], ammo: 'jav', range: 20,
      tests: ['slingshot', 'brick', 'baseball', 'longbow', 'jav', 'arbalest', 'musket', 'p9'],
      goal: goal(0.11, 0.25, 0.4, 1.3, 'Legionary behind the shield'),
      parts: [
        ground(-1.3, 1.2, 0.08, 'soil', 'Ground'),
        C('mild', 0.29, 1.58, 0.11, 'Legionary', { ghost: true }), RR('brick', 0.17, 0.72, 0.26, 0.72, 0.06, 'Legionary', { ghost: true }),
        R('leather', 0.2, 0.0, 0.08, 0.74, 'Legionary', { ghost: true }), R('leather', 0.32, 0.0, 0.08, 0.74, 'Legionary', { ghost: true }),
        band('leather', 1.6, 0.8, 1.6, 0.0015, 160, 200, 'Calfskin facing'),
        band('linen', 1.6, 0.8, 1.5985, 0.001, 160, 200, 'Linen'),
        band('plywood', 1.6, 0.8, 1.5975, 0.009, 160, 200, 'Birch plywood (3 layers, 9 mm)'),
        band('leather', 1.6, 0.8, 1.5885, 0.001, 160, 200, 'Leather backing'),
        R('air', -0.01, 0.72, 0.03, 0.16, 'Hand hole'),
        band('mild', 0.004, 0.8, 0.09, 0.0015, 90, 270, 'Iron boss (umbo)'),
        R('oak', 0.024, 0.785, 0.022, 0.03, 'Hand grip'),
        C('mild', 0.1, 1.345, 0.007, 'Iron rim'), C('mild', 0.1, 0.255, 0.007, 'Iron rim'),
      ],
    },
    {
      id: 'kevlar-helmet', cat: 'Armour & shields', name: 'Combat helmet (ACH)', scene: 'range',
      blurb: 'An 8 mm aramid-composite combat helmet with foam pads, on a clay headform. Built for fragments and 9 mm.',
      fact: 'Most head wounds in modern wars come from fragments, not bullets, so that is what combat helmets are designed against.',
      view: [-0.42, 1.3, 0.32, 1.84], aim: [-0.136, 1.6134, 0], ammo: 'p9', range: 10,
      tests: ['pellet', 'p9', 'p357', 'p44', 'p57', 'r556', 'r762x39', 'p500'],
      goal: goal(-0.08, 1.48, 0.16, 0.14, 'Clay headform'),
      parts: [
        R('clay', -0.05, 1.3, 0.1, 0.17, 'Headform neck'),
        C('clay', 0.0, 1.55, 0.112, 'Clay headform'),
        band('foam', 0.0, 1.55, 0.141, 0.019, 10, 160, 'Foam pads'),
        band('aramidc', 0.0, 1.55, 0.15, 0.008, -30, 170, 'Aramid composite shell (8 mm)'),
        R('linen', -0.11, 1.36, 0.008, 0.16, 'Chin strap', { ghost: true }),
        R('plywood', -0.12, 1.3, 0.24, 0.012, 'Stand', { ghost: true }),
      ],
    },
    {
      id: 'brodie-helmet', cat: 'Armour & shields', name: 'WW1 Brodie helmet', scene: 'field',
      blurb: 'A 0.9 mm manganese steel soup bowl, seen side-on. The danger falls from above: shrapnel from air bursts.',
      fact: 'The Brodie was pressed from one sheet of tough manganese steel. Its wide brim was meant to shield the shoulders too.',
      view: [-0.42, 1.3, 0.34, 1.82], aim: [-0.0479, 1.6616, -70], ammo: 'musket', range: 200,
      tests: ['hail', 'slingshot', 'pellet', 'p22', 'musket', 'p45', 'p9', 'r308'],
      goal: goal(-0.07, 1.47, 0.14, 0.12, 'Clay headform'),
      parts: [
        R('clay', -0.045, 1.3, 0.09, 0.15, 'Headform neck'),
        C('clay', 0.0, 1.53, 0.1, 'Clay headform'),
        band('leather', 0.0, 1.53, 0.118, 0.004, 25, 155, 'Oilcloth liner'),
        band('plate', 0.0, 1.53, 0.14, 0.0009, 25, 155, 'Manganese steel crown (0.9 mm)'),
        strip('plate', [-0.1269, 1.5892], [-0.205, 1.562], 0.0009, 'Brim'),
        strip('plate', [0.205, 1.562], [0.1269, 1.5892], 0.0009, 'Brim'),
        R('leather', -0.09, 1.36, 0.006, 0.2, 'Chin strap', { ghost: true }),
      ],
    },

    // =====================================================================  VAULTS & SAFES
    {
      id: 'gun-safe-cheap', cat: 'Vaults & safes', name: 'Budget gun safe', scene: 'house',
      blurb: 'A big-box-store gun safe, cut across: 1.9 mm steel, one layer of gypsum fire board, a carpet lining.',
      fact: 'Fire board is just gypsum: it slows a fire, not a bullet. Burglars rarely shoot safes anyway, they pry thin ones open.',
      view: [-0.85, -0.06, 1.45, 1.7], aim: [0.0, 0.9, 0], ammo: 'p9', range: 5,
      tests: ['bb', 'pellet', 'p22', 'p9', 'p45', 'buck', 'slug', 'r556'],
      goal: goal(0.03, 0.08, 0.64, 1.15, 'Gun compartment'),
      parts: (() => {
        const out = [
          ground(-0.85, 1.45, 0.08, 'concrete', 'Garage floor'),
          R('rubber', 0.02, 0.0, 0.06, 0.05, 'Foot'), R('rubber', 0.62, 0.0, 0.06, 0.05, 'Foot'),
          R('mild', 0.0, 0.05, 0.7, 1.55, 'Steel body (14 gauge, 1.9 mm)'),
          R('drywall', 0.0019, 0.0519, 0.6962, 1.5462, 'Gypsum fire board (16 mm)'),
          R('cardboard', 0.0179, 0.0679, 0.6642, 1.5142, 'Carpeted lining board'),
          R('air', 0.0209, 0.0709, 0.6582, 1.5082, 'Gun compartment'),
          R('plywood', 0.0209, 1.27, 0.6582, 0.018, 'Shelf'),
          box('plastic', 0.08, 1.288, 0.22, 0.08, 0.003, 'Pistol case'), box('plastic', 0.36, 1.288, 0.22, 0.08, 0.003, 'Pistol case'),
        ];
        for (let i = 0; i < 6; i++) out.push(R('oak', 0.06 + i * 0.1, 0.075, 0.05, 0.32, 'Rifle stock', { ghost: true }), R('mild', 0.076 + i * 0.1, 0.395, 0.018, 0.84, 'Rifle', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'gun-safe-premium', cat: 'Vaults & safes', name: 'Premium gun safe door', scene: 'house',
      blurb: 'A heavy gun safe seen from the side: a 6.35 mm (1/4 inch) steel door plate, two layers of fire board, big bolts.',
      fact: 'Quarter-inch plate sounds tough, but it is soft steel. Rifle rounds that splash off a hardened AR500 target punch straight through it.',
      view: [-0.85, -0.06, 1.45, 1.7], aim: [0.0, 0.95, 0], ammo: 'r308', range: 20,
      tests: ['p9', 'p44', 'slug', 'r556', 'r855', 'r308', 'r50', 'r762ap'],
      goal: goal(0.09, 0.12, 0.5, 1.0, 'Gun compartment'),
      parts: [
        ground(-0.85, 1.45, 0.08, 'concrete', 'Garage floor'),
        R('concrete', -0.02, 0.0, 0.69, 0.05, 'Plinth'),
        // body: top, bottom and back walls
        R('mild', 0.0, 1.5955, 0.65, 0.0045, 'Body steel (7 gauge, 4.5 mm)'), R('drywall', 0.0, 1.5635, 0.65, 0.032, 'Fire board (2 layers)'),
        R('mild', 0.0, 0.05, 0.65, 0.0045, 'Body steel (7 gauge, 4.5 mm)'), R('drywall', 0.0, 0.0545, 0.65, 0.032, 'Fire board (2 layers)'),
        R('drywall', 0.6135, 0.05, 0.032, 1.55, 'Fire board (2 layers)'), R('mild', 0.6455, 0.05, 0.0045, 1.55, 'Body steel (7 gauge, 4.5 mm)'),
        // door
        ...stackX(0.0, 0.09, 1.47, [['mild', 0.00635, 'Door plate (6.35 mm)'], ['drywall', 0.016, 'Fire board'], ['drywall', 0.016, 'Fire board'], ['gap', 0.035], ['mild', 0.0015, 'Door back cover'], ['linen', 0.004, 'Door organiser']]),
        ...[0.32, 0.78, 1.3].map(y => C('mild', 0.058, y, 0.019, 'Locking bolt (38 mm)')),
        R('mild', 0.04, 0.6, 0.002, 0.9, 'Bolt linkage'),
        R('rubber', -0.004, 1.56, 0.004, 0.035, 'Door seal'),
        // contents
        P('oak', [[0.12, 0.09], [0.36, 0.09], [0.36, 0.14], [0.2, 0.4], [0.14, 0.4]], 'Rifle stocks', { ghost: true }),
        R('mild', 0.14, 0.4, 0.06, 0.9, 'Rifles', { ghost: true }), R('mild', 0.3, 0.14, 0.03, 1.1, 'Rifles', { ghost: true }),
        R('plywood', 0.3954, 1.25, 0.218, 0.018, 'Shelf'), R('electronics', 0.42, 1.268, 0.15, 0.1, 'Dehumidifier', { ghost: true }),
      ],
    },
    {
      id: 'tl15-safe', cat: 'Vaults & safes', name: 'TL-15 jewellery safe', scene: 'indoor',
      blurb: 'A UL TL-15 safe, the jeweller kind: a 25 mm solid steel body bolted to a plinth. Shot through the side.',
      fact: 'TL-15 means an expert with hand and power tools needs 15 minutes of working time to open the door. Bullets are not part of the test.',
      view: [-1.1, -0.08, 1.2, 1.55], aim: [0.0, 0.5, 0], ammo: 'r50', range: 15,
      tests: ['slug', 'r308', 'r762ap', 'r50', 'r50ap', 'r145', 'c20', 'rpg7'],
      goal: goal(0.03, 0.11, 0.56, 0.89, 'Jewellery drawers'),
      parts: (() => {
        const out = [
          ground(-1.1, 1.2, 0.08, 'concrete', 'Floor slab'),
          R('concrete', -0.02, 0.0, 0.66, 0.08, 'Anchor plinth'),
          R('mild', 0.0, 0.08, 0.62, 0.95, 'Solid steel body (25 mm)'),
          R('air', 0.025, 0.105, 0.57, 0.9, 'Interior'),
        ];
        for (let i = 0; i < 5; i++) {
          const y = 0.12 + i * 0.175;
          out.push(...box('mild', 0.04, y, 0.54, 0.14, 0.0015, 'Drawer'), R('linen', 0.042, y + 0.0015, 0.536, 0.012, 'Velvet tray'));
          out.push(R('gold', 0.1 + (i % 3) * 0.12, y + 0.0135, 0.06, 0.012, 'Gold'));
        }
        out.push(R('mild', 0.25, 1.03, 0.12, 0.03, 'Handle', { ghost: true }));
        return out;
      })(),
    },
    {
      id: 'tl30-safe', cat: 'Vaults & safes', name: 'TL-30 composite safe', scene: 'vault',
      blurb: 'A TL-30 door from the side: steel, drill-proof hardplate and 90 mm of fibre composite, about 115 mm in all.',
      fact: 'Behind the lock sits a sheet of tempered glass. If someone drills through and cracks it, spring bolts lock the door for good.',
      view: [-1.15, -0.08, 1.5, 1.65], aim: [0.0, 1.02, 0], ammo: 'c30', range: 30,
      tests: ['r50', 'r50ap', 'r145', 'c20', 'c30', 'rpg7', 'at4', 'k120'],
      goal: goal(0.13, 0.17, 0.53, 1.1, 'Contents'),
      parts: [
        ground(-1.15, 1.5, 0.08, 'concrete', 'Floor slab'),
        // body walls: steel / composite / steel
        ...stackY(0.0, 1.45, 0.75, [['mild', 0.00635, 'Steel'], ['uhpc', 0.05, 'Composite fill'], ['mild', 0.00635, 'Steel']]),
        ...stackY(0.0, 0.1127, 0.75, [['mild', 0.00635, 'Steel'], ['uhpc', 0.05, 'Composite fill'], ['mild', 0.00635, 'Steel']]),
        ...stackX(0.6873, 0.05, 1.4, [['mild', 0.00635, 'Steel'], ['uhpc', 0.05, 'Composite fill'], ['mild', 0.00635, 'Steel']]),
        R('mild', -0.01, 0.0, 0.77, 0.05, 'Base', { ghost: true }),
        // door
        ...stackX(0.0, 0.12, 1.26, [['mild', 0.0127, 'Steel face (12.7 mm)'], ['hardplate', 0.006, 'Drill-resistant hardplate'], ['uhpc', 0.09, 'Composite fill (90 mm)'], ['mild', 0.00635, 'Inner plate']]),
        R('mild', 0.04, 1.36, 0.04, 0.06, 'Bolt', { ghost: true }), R('mild', 0.04, 0.1, 0.04, 0.06, 'Bolt', { ghost: true }),
        R('tglass', 0.115, 0.72, 0.004, 0.16, 'Glass relocker plate'), box('mild', 0.119, 0.7, 0.06, 0.2, 0.003, 'Lock case'),
        R('mild', -0.06, 0.75, 0.06, 0.1, 'Dial', { ghost: true }),
        // contents
        R('mild', 0.12, 0.6, 0.567, 0.008, 'Shelf'), R('mild', 0.12, 1.0, 0.567, 0.008, 'Shelf'),
        R('gold', 0.3, 0.608, 0.3, 0.08, 'Gold bars'), R('paper', 0.25, 1.008, 0.35, 0.15, 'Banknotes'),
        box('mild', 0.25, 0.12, 0.35, 0.3, 0.002, 'Cash box', 'paper', 'Banknotes'),
      ],
    },
    {
      id: 'atm-safe', cat: 'Vaults & safes', name: 'Cash machine', scene: 'street',
      blurb: 'A free-standing ATM: plastic fascia and electronics on top, a 12.7 mm steel safe below holding the cash cassettes.',
      fact: 'Only the bottom half of an ATM is a safe. Thieves blow them open with gas or rip them out with a truck rather than shoot them.',
      view: [-1.0, -0.08, 1.4, 1.68], aim: [0.0, 0.45, 0], ammo: 'r308', range: 10,
      tests: ['p9', 'p44', 'slug', 'r556', 'r855', 'r308', 'r50', 'r762ap'],
      goal: goal(0.03, 0.065, 0.56, 0.67, 'Cash cassettes'),
      parts: [
        ground(-1.0, 1.4, 0.08, 'concrete', 'Pavement'),
        // upper cabinet
        R('mild', 0.0, 0.76, 0.65, 0.0015, 'Cabinet floor'), R('mild', 0.0, 1.6, 0.65, 0.0015, 'Cabinet top'), R('mild', 0.6485, 0.76, 0.0015, 0.84, 'Cabinet back'),
        R('plastic', 0.0, 0.76, 0.004, 0.84, 'Plastic fascia'),
        R('glass', 0.004, 1.18, 0.006, 0.24, 'Screen'), R('electronics', 0.01, 1.18, 0.04, 0.24, 'Display'),
        Rot('mild', -0.05, 1.02, 0.12, 0.012, -15, 'Keypad'),
        box('electronics', 0.1, 1.0, 0.3, 0.16, 0.004, 'Computer', 'air'),
        box('mild', 0.06, 0.78, 0.5, 0.16, 0.002, 'Cash dispenser', 'electronics', 'Dispenser mechanism'),
        R('plastic', 0.004, 0.86, 0.06, 0.012, 'Cash slot'),
        // lower safe
        R('plastic', 0.0, 0.05, 0.004, 0.71, 'Plastic fascia'),
        R('mild', 0.01, 0.05, 0.0127, 0.7, 'Safe door (12.7 mm steel)'),
        R('mild', 0.01, 0.7373, 0.6, 0.0127, 'Safe top (12.7 mm)'), R('mild', 0.01, 0.05, 0.6, 0.0127, 'Safe floor (12.7 mm)'),
        R('mild', 0.5973, 0.05, 0.0127, 0.7, 'Safe back (12.7 mm)'),
        ...[0.09, 0.24, 0.39, 0.54].map(y => box('plastic', 0.06, y, 0.47, 0.12, 0.004, 'Cash cassette', 'paper', 'Banknotes')),
        R('concrete', -0.02, 0.0, 0.69, 0.05, 'Anchor plinth'),
      ],
    },
    {
      id: 'vault-wall', cat: 'Vaults & safes', name: 'Bank vault wall', scene: 'vault',
      blurb: 'The wall around the vault: 600 mm of concrete packed with three mats of rebar, lined with 6 mm steel plate.',
      fact: 'Vault walls are reinforced far more densely than buildings so that a burglar with a jackhammer meets steel every few centimetres.',
      view: [-1.7, -0.1, 1.7, 2.3], aim: [0.0, 1.05, 0], ammo: 'rpg7', range: 50,
      tests: ['r50', 'r50ap', 'c30', 'rpg7', 'at4', 'kornet', 'k120', 'k155'],
      goal: goal(0.61, 0.05, 0.8, 2.0, 'Vault'),
      parts: [
        ground(-1.7, 1.7, 0.1, 'concrete', 'Floor slab'),
        R('rconcrete', 0.0, 0.0, 0.6, 2.3, 'Reinforced concrete (600 mm)'),
        rebar(0.04, 0.0, 0.04, 2.3, 0.04, 0.1, 0.02), rebar(0.28, 0.0, 0.04, 2.3, 0.04, 0.15, 0.02), rebar(0.52, 0.0, 0.04, 2.3, 0.04, 0.1, 0.02),
        R('mild', 0.6, 0.0, 0.006, 2.3, 'Steel liner (6 mm)'),
        R('mild', 1.3, 0.0, 0.4, 2.1, 'Safe deposit boxes', { ghost: true }),
        R('mild', 0.7, 0.0, 0.4, 0.8, 'Cash trolley', { ghost: true }),
      ],
    },
    {
      id: 'laminated-vault-door', cat: 'Vaults & safes', name: '1930s laminated vault door', scene: 'vault',
      blurb: 'A 14 inch door of 28 alternating hard and soft steel laminations: hard to stop drills, soft to stop cracks.',
      fact: 'Old vault makers laminated hard and soft steel because hard steel defeats drills but shatters under a hammer, and soft steel does not.',
      view: [-1.6, -0.1, 2.0, 2.45], aim: [0.0, 1.1, 0], ammo: 'k88', range: 100,
      tests: ['r50ap', 'c20', 'c40', 'k88', 'rpg7', 'at4', 'k120', 'k16'],
      goal: goal(0.53, 0.08, 1.4, 2.0, 'Vault'),
      parts: (() => {
        const L = [['mild', 0.01, 'Polished steel face']];
        for (let i = 0; i < 28; i++) L.push(i % 2 ? ['mild', 0.012, 'Soft steel lamination'] : ['hardplate', 0.012, 'Hardened steel lamination']);
        L.push(['mild', 0.01, 'Back plate']);
        return [
          ground(-1.6, 2.0, 0.1, 'concrete', 'Floor slab'),
          R('rconcrete', -0.05, 2.15, 0.6, 0.3, 'Vault wall'), R('rconcrete', -0.05, 0.0, 0.6, 0.08, 'Threshold'),
          ...stackX(0.0, 0.08, 2.07, L),
          ...[0.5, 1.1, 1.7].map(y => R('mild', 0.356, y, 0.17, 0.08, 'Locking bolt')),
          R('mild', 0.356, 0.08, 0.01, 2.07, 'Bolt-work cover'),
          R('mild', 1.0, 0.08, 0.9, 1.8, 'Safe deposit boxes', { ghost: true }),
          R('gold', 0.7, 0.08, 0.3, 0.1, 'Gold bars'), R('paper', 0.7, 0.18, 0.25, 0.3, 'Banknotes'),
        ];
      })(),
    },
    {
      id: 'gold-vault', cat: 'Vaults & safes', name: 'Gold reserve vault', scene: 'vault',
      blurb: 'A Fort Knox style depository: granite and concrete walls, a corridor, then a vault casing of steel plate and concrete.',
      fact: 'The US Bullion Depository at Fort Knox is clad in granite and its vault walls are steel plates, beams and concrete.',
      view: [-3.0, -0.6, 6.4, 5.0], aim: [0.0, 1.4, 0], ammo: 'kornet', range: 1000,
      tests: ['law', 'rpg7vr', 'kornet', 'hellfire', 'k120du', 'railgun', 'k16', 'cruise'],
      goal: goal(3.06, 0.05, 3.2, 3.9, 'Gold vault'),
      parts: [
        ground(-3.0, 6.4, 0.6, 'soil', 'Ground'),
        R('concrete', 0.0, -0.4, 6.4, 0.4, 'Foundation', { bg: true }),
        R('granite', 0.0, 0.0, 0.3, 4.6, 'Granite facing (300 mm)'), R('concrete', 0.3, 0.0, 0.6, 4.6, 'Concrete wall (600 mm)'),
        R('rconcrete', 0.0, 4.6, 6.4, 0.4, 'Roof slab'),
        ...stackX(2.4, 0.0, 4.0, [['mild', 0.025, 'Steel plate (25 mm)'], ['rconcrete', 0.27, 'Concrete'], ['mild', 0.025, 'Steel plate (25 mm)'], ['rconcrete', 0.27, 'Concrete'], ['mild', 0.025, 'Steel plate (25 mm)']]),
        rebar(2.425, 0.0, 0.27, 4.0, 0.135, 0.4, 0.06, 'mild'), rebar(2.72, 0.0, 0.27, 4.0, 0.135, 0.4, 0.06, 'mild'),
        R('rconcrete', 2.4, 4.0, 4.0, 0.6, 'Vault roof'),
        ...[0, 1, 2].map(i => R('mild', 3.5 + i * 0.95, 0.0, 0.7, 2.6, 'Gold racks', { ghost: true })),
        ...[0, 1, 2].map(i => R('gold', 3.55 + i * 0.95, 0.0, 0.6, 0.35, 'Gold bars')),
        ...[0, 1, 2].map(i => R('gold', 3.55 + i * 0.95, 1.2, 0.6, 0.2, 'Gold bars')),
      ],
    },
    {
      id: 'jewel-case', cat: 'Vaults & safes', name: 'Jewellery display case', scene: 'indoor',
      blurb: 'A smash-and-grab target: a counter case of 10.5 mm laminated security glass. A brick comes in from the front.',
      fact: 'Security glass is laminated with thick plastic layers, so it cracks but holds together. Smash-and-grab gangs need many blows.',
      view: [-0.95, -0.05, 1.0, 1.3], aim: [0.0, 1.05, -20], ammo: 'brick', range: 3,
      tests: ['brick', 'baseball', 'golf', 'hail', 'slingshot', 'pellet', 'p22', 'p9'],
      goal: goal(0.02, 0.875, 0.56, 0.29, 'Display case'),
      parts: [
        ground(-0.95, 1.0, 0.05, 'concrete', 'Shop floor'),
        box('plywood', 0.0, 0.0, 0.6, 0.85, 0.018, 'Cabinet'),
        R('plywood', 0.0, 0.85, 0.6, 0.018, 'Display deck'), R('linen', 0.0, 0.868, 0.6, 0.006, 'Velvet'),
        R('lglass', 0.0, 0.874, 0.0105, 0.3, 'Laminated security glass (10.5 mm)'),
        R('lglass', 0.0, 1.174, 0.6, 0.0105, 'Laminated security glass (10.5 mm)'),
        R('tglass', 0.594, 0.874, 0.006, 0.3, 'Sliding door (staff side)'),
        R('gold', 0.12, 0.874, 0.05, 0.012, 'Gold bracelet'), C('gold', 0.22, 0.886, 0.012, 'Ring'),
        R('plastic', 0.33, 0.874, 0.07, 0.13, 'Watch stand'), RR('gold', 0.34, 0.98, 0.05, 0.05, 0.02, 'Watch'),
        P('linen', [[0.46, 0.874], [0.54, 0.874], [0.52, 1.0], [0.48, 1.0]], 'Necklace bust'), R('gold', 0.47, 0.97, 0.06, 0.008, 'Necklace'),
      ],
    },

    // =====================================================================  NATURE & WATER
    {
      id: 'frozen-lake', cat: 'Nature & water', name: 'Frozen lake', scene: 'snow',
      blurb: 'Fired down from a high bank: 4 cm of snow, 15 cm of lake ice, then water. Does anything reach the fish below?',
      fact: 'Ice is brittle and water is dense. Together they stop most bullets within a metre, and fast rifle rounds simply break up.',
      view: [-1.6, -2.2, 2.6, 0.7], aim: [0.0, 0.04, -45], ammo: 'p9', range: 15,
      tests: ['hail', 'p22', 'p9', 'p44', 'slug', 'r556', 'r308', 'r50'],
      goal: goal(0.12, -1.15, 1.6, 0.8, 'Water under the ice'),
      parts: [
        R('soil', -1.6, -2.2, 4.2, 0.3, 'Lake bed', { bg: true }),
        R('water', -1.6, -1.9, 4.2, 1.75, 'Lake water'),
        R('ice', -1.6, -0.15, 4.2, 0.15, 'Lake ice (15 cm)'),
        R('snow', -1.6, 0.0, 4.2, 0.04, 'Snow'),
        R('air', 1.9, -0.15, 0.2, 0.19, 'Fishing hole'), R('water', 1.9, -0.15, 0.2, 0.12, 'Water in the hole'),
        P('gel', [[0.55, -0.72], [0.75, -0.66], [0.95, -0.72], [0.75, -0.78]], 'Pike', { ghost: true }), P('gel', [[0.95, -0.72], [1.03, -0.67], [1.03, -0.77]], 'Pike', { ghost: true }),
        P('gel', [[1.1, -1.0], [1.25, -0.96], [1.4, -1.0], [1.25, -1.04]], 'Perch', { ghost: true }),
        R('mild', 2.0, -0.6, 0.002, 0.64, 'Fishing line', { ghost: true }),
      ],
    },
    {
      id: 'snowbank', cat: 'Nature & water', name: 'Snowbank', scene: 'snow',
      blurb: 'A plough bank of packed snow, about 2 m thick at chest height. Winter soldiers dug in behind banks like this.',
      fact: 'Snow is light, but there is a lot of it. Winter warfare manuals ask for about 2 m of packed snow to stop rifle fire.',
      view: [-1.2, -0.25, 3.8, 2.5], aim: [0.4056, 0.8, 0], ammo: 'r556', range: 50,
      tests: ['p9', 'slug', 'r556', 'r308', 'r50', 'c20', 'rpg7', 'k120'],
      goal: goal(2.9, 0.0, 0.7, 1.3, 'Snow trench'),
      parts: [
        ground(-1.2, 3.8, 0.25, 'soil', 'Frozen ground'),
        P('snow', [[0, 0], [0.25, 0.6], [0.6, 1.05], [1.1, 1.35], [1.7, 1.38], [2.2, 1.15], [2.6, 0.7], [2.85, 0]], 'Packed snow'),
        P('ice', [[0.25, 0.6], [0.6, 1.05], [1.1, 1.35], [1.7, 1.38], [2.2, 1.15], [2.6, 0.7], [2.59, 0.69], [2.19, 1.13], [1.7, 1.36], [1.1, 1.33], [0.6, 1.03], [0.255, 0.59]], 'Icy crust'),
        RR('linen', 3.0, 0.0, 0.42, 0.8, 0.1, 'Soldier', { ghost: true }), C('linen', 3.18, 0.95, 0.12, 'Soldier', { ghost: true }),
        R('pine', 3.5, 0.0, 0.08, 1.9, 'Fence post', { ghost: true }),
      ],
    },
    {
      id: 'dune-crest', cat: 'Nature & water', name: 'Sand dune crest', scene: 'desert',
      blurb: 'A sniper lies just behind the crest of a big desert dune. The shot has to cross 1.25 m of sand under the top.',
      fact: 'Dry sand is superb armour: its grains grind bullets down. Rifle rounds stop in 15 to 25 cm, which is why sandbags work.',
      view: [-1.6, -0.3, 6.0, 3.6], aim: [1.56, 2.0, 0], ammo: 'r50', range: 300,
      tests: ['r556', 'r308', 'r338', 'r50', 'r50ap', 'c30', 'rpg7', 'k120'],
      goal: goal(2.95, 1.95, 0.9, 0.45, 'Sniper hide'),
      parts: [
        ground(-1.6, 6.0, 0.3, 'sand', 'Desert floor'),
        P('sand', [[-1.6, 0], [-1.6, 1.33], [2.5, 2.2], [5.89, 0]], 'Wind-packed dune sand'),
        P('linen', [[2.95, 1.97], [3.85, 1.39], [3.88, 1.48], [2.98, 2.07]], 'Sniper', { ghost: true }), C('linen', 2.96, 2.1, 0.09, 'Sniper', { ghost: true }),
        R('mild', 2.62, 2.15, 0.4, 0.025, 'Rifle', { ghost: true }),
      ],
    },
    {
      id: 'oak-log', cat: 'Nature & water', name: 'Fallen oak log', scene: 'forest',
      blurb: 'Cover in the woods: a fallen oak 90 cm across. The shot clips the upper half, through 83 cm of hardwood.',
      fact: 'Green oak is dense and full of water. Hunters find even big rifle rounds rarely make it through a mature trunk.',
      view: [-1.2, -0.1, 1.9, 1.5], aim: [0.0333, 0.62, 0], ammo: 'r308', range: 100,
      tests: ['p9', 'slug', 'r556', 'r308', 'r338', 'r50', 'r50ap', 'c20'],
      goal: goal(0.95, 0.0, 0.7, 0.75, 'Hiding place'),
      parts: [
        ground(-1.2, 1.9, 0.1, 'soil', 'Forest floor'),
        C('pine', 0.45, 0.45, 0.45, 'Bark'),
        C('oak', 0.45, 0.45, 0.425, 'Oak sapwood'),
        C('oak', 0.45, 0.45, 0.28, 'Oak heartwood'),
        P('linen', [[1.0, 0.0], [1.65, 0.0], [1.65, 0.2], [1.0, 0.25]], 'Hunter', { ghost: true }), C('linen', 1.02, 0.36, 0.1, 'Hunter', { ghost: true }),
        R('oak', -0.9, 0.0, 0.06, 0.25, 'Stump', { ghost: true }),
      ],
    },
    {
      id: 'redwood', cat: 'Nature & water', name: 'Giant redwood', scene: 'forest',
      blurb: 'Hiding behind a coast redwood 5 m across: 30 cm of fibrous bark each side and 4.4 m of soft heartwood.',
      fact: 'Redwood bark can be 30 cm thick. It is so fibrous and full of water that it protects the tree from forest fires.',
      view: [-2.2, -0.4, 8.4, 5.6], aim: [-0.1, 1.5, 0], ammo: 'k120', range: 500,
      tests: ['r50', 'c30', 'cannonball', 'k88', 'rpg7', 'k120', 'k16', 'railgun'],
      goal: goal(5.5, 0.0, 1.2, 2.0, 'Hiding place'),
      parts: [
        ground(-2.2, 8.4, 0.4, 'soil', 'Forest floor'),
        P('pine', [[-0.6, 0], [-0.1, 0.9], [-0.1, 5.6], [5.1, 5.6], [5.1, 0.9], [5.6, 0]], 'Fibrous bark (30 cm)'),
        P('pine', [[-0.25, 0], [0.2, 0.9], [0.2, 5.6], [4.8, 5.6], [4.8, 0.9], [5.25, 0]], 'Redwood heartwood'),
        RR('linen', 5.75, 0.0, 0.45, 1.65, 0.15, 'Hiker', { ghost: true }), C('linen', 5.97, 1.82, 0.14, 'Hiker', { ghost: true }),
        R('pine', -1.6, 0.0, 0.5, 5.6, 'Another trunk', { ghost: true }),
      ],
    },
    {
      id: 'granite-boulder', cat: 'Nature & water', name: 'Granite boulder', scene: 'field',
      blurb: 'A glacial erratic: a lump of granite about 1.1 m thick where the shot hits. Hardest natural cover there is?',
      fact: 'Granite is one of the hardest common rocks. It shatters into a crater around the impact, and that soaks up a lot of energy.',
      view: [-1.2, -0.1, 2.2, 1.65], aim: [0.0, 0.55, 0], ammo: 'rpg7', range: 100,
      tests: ['r308', 'r50', 'r50ap', 'c30', 'rpg7', 'at4', 'kornet', 'k120'],
      goal: goal(1.25, 0.0, 0.7, 1.0, 'Hiding place'),
      parts: [
        ground(-1.2, 2.2, 0.1, 'soil', 'Ground'),
        P('granite', [[0.05, -0.05], [-0.03, 0.3], [0.08, 0.75], [0.33, 1.05], [0.7, 1.12], [1.0, 0.9], [1.16, 0.5], [1.12, -0.05]], 'Granite'),
        P('gravel', [[-0.15, 0], [0.05, 0], [0.0, 0.08], [-0.1, 0.05]], 'Scree'),
        RR('linen', 1.35, 0.0, 0.4, 0.8, 0.1, 'Hiker', { ghost: true }), C('linen', 1.52, 0.92, 0.11, 'Hiker', { ghost: true }),
      ],
    },
    {
      id: 'glacier-cave', cat: 'Nature & water', name: 'Glacier ice cave', scene: 'snow',
      blurb: 'A research ice cave dug into a glacier, 3.3 m in from the blue ice face. How far does a round get through ice?',
      fact: 'Glacier ice is squeezed so hard that the air bubbles are pushed out, which is why it looks blue and is denser than lake ice.',
      view: [-4.0, -0.5, 8.0, 6.5], aim: [0.17, 1.4, 0], ammo: 'k120', range: 500,
      tests: ['r50', 'r50ap', 'c30', 'rpg7', 'kornet', 'k120', 'k16', 'railgun'],
      goal: goal(3.6, 0.4, 2.8, 1.95, 'Ice cave'),
      parts: [
        ground(-4.0, 8.0, 0.5, 'gravel', 'Moraine'),
        P('ice', [[0, 0], [0.3, 2.0], [0.1, 4.0], [0.6, 6.5], [8.0, 6.5], [8.0, 0]], 'Glacier ice'),
        P('snow', [[0.6, 6.5], [8.0, 6.5], [8.0, 6.2], [0.55, 6.2]], 'Firn'),
        RR('air', 3.5, 0.3, 3.0, 2.2, 0.8, 'Ice cave'),
        R('water', 3.6, 0.3, 2.8, 0.06, 'Meltwater'),
        RR('linen', 4.6, 0.36, 0.4, 1.2, 0.12, 'Glaciologist', { ghost: true }), C('linen', 4.8, 1.75, 0.15, 'Glaciologist', { ghost: true }),
        R('alu', 5.4, 0.36, 0.5, 0.7, 'Instrument rack', { ghost: true }),
      ],
    },
    {
      id: 'rock-shelter', cat: 'Nature & water', name: 'Sandstone rock shelter', scene: 'desert',
      blurb: 'Campers under a sandstone overhang with 3 m of rock above them. A bomb falls almost straight down on the cliff top.',
      fact: 'Sandstone is grains of sand glued by minerals. It is soft enough to carve, which is how whole cities like Petra were cut into cliffs.',
      view: [-5.0, -0.8, 7.0, 6.0], aim: [0.5, 5.0, -80], ammo: 'mk84', range: 0,
      tests: ['hail', 'k155', 'mk82', 'mk84', 'blu109', 'gbu28', 'rods'],
      goal: goal(-1.3, 0.05, 3.6, 1.9, 'Rock shelter'),
      parts: [
        R('sandstone', -5.0, -0.8, 12.0, 0.8, 'Bedrock', { bg: true }),
        R('sand', -5.0, -0.2, 8.4, 0.2, 'Valley floor', { bg: true }),
        P('sandstone', [[-1.5, 2.0], [2.5, 2.0], [3.3, 1.3], [3.5, 0], [7.0, 0], [7.0, 5.0], [-1.5, 5.0]], 'Sandstone (3 m above the shelter)'),
        P('sandstone', [[-1.5, 2.0], [-1.5, 2.25], [-1.0, 2.0]], 'Drip line'),
        P('linen', [[-0.6, 0], [0.6, 0], [0.0, 1.1]], 'Tent', { ghost: true }),
        RR('linen', 1.2, 0.0, 0.35, 0.9, 0.1, 'Camper', { ghost: true }), C('linen', 1.37, 1.05, 0.12, 'Camper', { ghost: true }),
      ],
    },
    {
      id: 'lake-skip', cat: 'Nature & water', name: 'Skipping off a lake', scene: 'field',
      blurb: 'A shot hits a calm lake at 7 degrees, short of a boat. Does it dive and die, or skip up into the aluminium hull?',
      fact: 'Bullets and cannonballs skip off water at shallow angles. Naval gunners once bounced round shot across the waves on purpose.',
      view: [-1.0, -0.8, 5.8, 2.7], aim: [0.0, 0.0001, -7], ammo: 'p9', range: 30,
      tests: ['golf', 'musket', 'p9', 'p45', 'slug', 'r556', 'r308', 'cannonball'],
      goal: goal(3.83, -0.13, 1.54, 0.55, 'Boat'),
      parts: [
        R('soil', -1.0, -0.8, 6.8, 0.15, 'Lake bed', { bg: true }),
        R('water', -1.0, -0.65, 6.8, 0.65, 'Lake'),
        // flat-bottomed aluminium jon boat, cut across
        R('air', 3.802, -0.158, 1.596, 0.6, 'Inside the boat'),
        R('alu', 3.8, -0.16, 0.002, 0.6, 'Aluminium hull side (2 mm)'), R('alu', 5.398, -0.16, 0.002, 0.6, 'Aluminium hull side (2 mm)'),
        R('alu', 3.8, -0.16, 1.6, 0.002, 'Aluminium hull bottom'),
        R('alu', 3.79, 0.42, 0.03, 0.02, 'Gunwale'), R('alu', 5.38, 0.42, 0.03, 0.02, 'Gunwale'),
        R('alu', 3.802, 0.14, 1.596, 0.004, 'Bench seat'),
        RR('linen', 4.45, 0.144, 0.35, 0.6, 0.1, 'Angler', { ghost: true }), C('linen', 4.62, 0.87, 0.12, 'Angler', { ghost: true }),
        strip('mild', [4.75, 0.62], [5.8, 1.1], 0.012, 'Fishing rod', { ghost: true }),
      ],
    },
  ]);
})(typeof self !== 'undefined' ? self : this);
