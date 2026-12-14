/* BREACH physics core: materials, projectile model, shot simulation. No DOM, runs in the browser and in node.

   Model (all SI units):
   - Air: quadratic drag + gravity. Space maps use vacuum (no drag, no gravity).
   - Solids: Alekseevskii-Tate penetration. The target pushes back with Rt + k*rho_t*u^2 (u = penetration speed).
     A projectile stronger than that (strength Yp) stays rigid (k = nose factor N). A weaker one erodes (k = 1/2)
     and its rear slows by Yp/(rho_p*L). Soft lead bullets mushroom first: length turns into diameter at constant mass.
   - Thin plates: target strength is capped by the plugging limit 4*sum(tau*h)/D over the material still ahead
     (up to the next air gap), so a 0.8 mm door skin can't resist like a steel block.
   - Brittle targets crack (weaker around the hole); concrete, stone and brick form an entry crater.
   - Size effect: big projectiles see slightly weaker targets (Rt * (D/1 cm)^-0.1), the DeMarre trend.
   - Oblique hits: the nose has to bite one diameter deep before it is pushed back out, so it ricochets when
     1/2 m v^2 cos^2(theta) < sigma*A*D/2.
   - Shaped charges: a copper jet (rho 8900, no strength) with a tip-to-tail velocity gradient. Jet length is
     calibrated so each warhead matches its rated RHA penetration; everything else (concrete, spaced armour,
     ERA) follows from the physics. ERA tiles cut the jet; tandem warheads set them off with a precursor.
   - High explosive: breach radius from the US Army breaching formula P = R^3*K*C (masonry, concrete, earth,
     timber), a cutting-charge rule for steel plates, peak overpressure (Mills 1987) for glass, drywall and other
     light panels, plus steel fragments thrown at Gurney-like speeds. */
(function (root) {
  'use strict';
  const G = 9.81, MPA = 1e6, EPS = 2e-7;
  // above this an impact outruns every solid's sound speed many times over: the projectile turns to plasma on contact
  // and its kinetic energy goes off like an explosive charge (hypervelocity cratering), so it is modelled as one
  const HYPER = 10000, TNT_J = 4.184e6, HV0 = 2000, HV1 = 10000, HV_PLASMA = 7000;
  // Relativistic kinetic energy, (gamma - 1) m c^2, written as m v^2 gamma^2 / (gamma + 1) so it stays exact at low speed
  // (it equals 1/2 m v^2 when gamma = 1). Real physics ends at c; the game does not: gamma uses beta capped at 0.9999
  // and above that the energy keeps growing with the square of the typed speed, so a faster shot is always a bigger one.
  const C_LIGHT = 2.99792458e8, B_CAP = 0.9999, V_CAP = B_CAP * C_LIGHT, G_CAP = 1 / Math.sqrt(1 - B_CAP * B_CAP);
  function keOf(m, v) {
    if (!(v > 0)) return 0;
    const b = Math.min(v / C_LIGHT, B_CAP), g = 1 / Math.sqrt(1 - b * b);
    const vv = b * C_LIGHT;
    let E = m * vv * vv * g * g / (g + 1);
    if (v > V_CAP) E *= (v / V_CAP) * (v / V_CAP);
    return E;
  }
  // the speed that carries kinetic energy E (inverse of keOf)
  function vOfKE(m, E) {
    if (!(E > 0)) return 0;
    const x = E / (m * C_LIGHT * C_LIGHT);
    const g = 1 + x, b = Math.sqrt(x * (x + 2)) / g;
    if (b <= B_CAP) return b * C_LIGHT;
    const Ecap = (G_CAP - 1) * m * C_LIGHT * C_LIGHT;
    return V_CAP * Math.sqrt(E / Ecap);
  }
  const REL_V = 1e6; // under this the old Newtonian drag is kept untouched (gamma is 1.000005 there)
  // drag over a stretch ds of air (rhoA kg/m3): returns the new speed and the energy shed. k = 1/2 rho Cd A / m.
  function dragRel(m, v, k, ds) {
    if (v < REL_V) { const v2 = v * Math.exp(-k * ds); return { v: v2, dE: keOf(m, v) - keOf(m, v2) }; }
    const n = Math.min(400, Math.max(1, Math.ceil(k * ds / 0.02))), h = ds / n;
    let E = keOf(m, v), E0 = E, vc = v;
    for (let i = 0; i < n; i++) {
      let v1 = vc;
      for (let j = 0; j < 2; j++) { const vm = (vc + v1) / 2; v1 = vOfKE(m, Math.max(0, E - k * m * vm * vm * h)); }
      E = keOf(m, v1); vc = v1;
    }
    return { v: vc, dE: E0 - E };
  }
  function tnt(W) {
    if (W < 1) return Math.max(1, Math.round(W * 1000)) + ' g';
    if (W < 1000) return (W < 10 ? +W.toFixed(1) : Math.round(W)) + ' kg';
    const u = (v, one) => v + ' ' + one + (v === 1 ? '' : 's');
    if (W < 1e6) return u(+(W / 1000).toFixed(W < 1e4 ? 1 : 0), 'tonne');
    if (W < 1e9) return u(+(W / 1e6).toFixed(W < 1e7 ? 1 : 0), 'kiloton');
    if (W < 1e12) return u(+(W / 1e9).toFixed(W < 1e10 ? 1 : 0), 'megaton');
    return (W / 1e9).toExponential(1).replace('e+', 'e') + ' megatons';
  }

  // ---------- materials ----------
  // rho kg/m3 · Rt MPa (target resistance) · tau MPa (shear / fracture strength used for plugging)
  const MAT = Object.create(null);
  function M(id, name, rho, Rt, tau, kind, color, extra) {
    MAT[id] = Object.assign({ id, name, rho, Rt: Rt * MPA, tau: tau * MPA, kind, color }, extra || {});
  }
  // gases / zones
  M('air', 'Air', 1.225, 0, 0, 'gas', null, { gas: true });
  M('vacuum', 'Vacuum', 0, 0, 0, 'gas', null, { gas: true });
  M('slatgap', 'Slat cage', 1.225, 0, 0, 'gas', null, { gas: true, slat: true });
  // fluids & soft
  M('water', 'Water', 1000, 0.3, 0, 'fluid', '#2f7fc9', { blast: { p0: 1e9, k: 0 } });
  M('gel', 'Ballistic gel', 1060, 1.2, 0.4, 'soft', '#e8c36a', { soft: true, blast: { p0: 300, k: 2 } });
  M('tissue', 'Body', 1060, 1.2, 0.4, 'soft', '#e0b14a', { soft: true, body: true, blast: { p0: 300, k: 2 } });
  M('clay', 'Backing clay', 1500, 6, 1, 'soft', '#8f7a5a', { soft: true, blast: { p0: 400, k: 2 } });
  M('foam', 'Foam', 40, 0.4, 0.15, 'soft', '#e6dc9c', { soft: true, blast: { p0: 6, k: 0.1 } });
  M('snow', 'Packed snow', 400, 1.5, 0.2, 'soil', '#eef4fb', { soft: true, breachK: 0.05 });
  M('ice', 'Ice', 917, 60, 1.5, 'glass', '#bfe3f2', { crack: { r: 6, f: 0.4 }, breachK: 0.15 });
  M('soil', 'Packed earth', 1700, 20, 1.5, 'soil', '#7a5a3a', { soft: true, breachK: 0.07 });
  M('sand', 'Dry sand', 1600, 35, 0.5, 'soil', '#d9bf7f', { soft: true, breachK: 0.07 });
  M('gravel', 'Gravel', 1900, 60, 1, 'soil', '#8d8a82', { breachK: 0.1 });
  // fibrous / wood / boards
  M('paper', 'Paper (stacked)', 800, 25, 6, 'paper', '#efe9d8', { soft: true, blast: { p0: 40, k: 2 } });
  M('cardboard', 'Cardboard', 120, 2, 1, 'paper', '#b98d5a', { soft: true, blast: { p0: 5, k: 1 } });
  M('pine', 'Pine', 500, 40, 10, 'wood', '#d6a463', { soft: true, breachK: 0.23 });
  M('oak', 'Oak', 750, 70, 15, 'wood', '#9b6a3a', { soft: true, breachK: 0.23 });
  M('plywood', 'Plywood', 600, 50, 12, 'wood', '#d9b27a', { soft: true, breachK: 0.23 });
  M('drywall', 'Gypsum board', 700, 8, 1, 'board', '#e9e6df', { soft: true, blast: { p0: 15, k: 3 } });
  // masonry, concrete, stone
  M('brick', 'Brick', 1900, 250, 8, 'masonry', '#b5523b', { crater: 2, crack: { r: 4, f: 0.5 }, breachK: 0.35 });
  M('cmu', 'Concrete block', 2000, 220, 8, 'masonry', '#a3a19a', { crater: 2, crack: { r: 4, f: 0.5 }, breachK: 0.35 });
  M('concrete', 'Concrete', 2300, 390, 14, 'concrete', '#9b9b93', { crater: 2.5, crack: { r: 5, f: 0.6 }, breachK: 0.45 });
  M('rconcrete', 'Reinforced concrete', 2400, 420, 16, 'concrete', '#8e928f', { crater: 2.5, crack: { r: 5, f: 0.6 }, breachK: 0.7 });
  M('hsconcrete', 'High-strength concrete', 2450, 800, 25, 'concrete', '#8a9097', { crater: 2, crack: { r: 4, f: 0.65 }, breachK: 0.8 });
  M('uhpc', 'Fibre UHPC', 2550, 1150, 45, 'concrete', '#7c858f', { crater: 1.5, crack: { r: 3, f: 0.7 }, breachK: 1.0 });
  M('granite', 'Granite', 2700, 1500, 20, 'stone', '#8a8580', { crater: 2, crack: { r: 4, f: 0.6 }, breachK: 0.45 });
  M('limestone', 'Limestone', 2500, 600, 12, 'stone', '#cfc3a3', { crater: 2, crack: { r: 4, f: 0.6 }, breachK: 0.35 });
  M('sandstone', 'Sandstone', 2300, 350, 9, 'stone', '#c99f6e', { crater: 2, crack: { r: 4, f: 0.6 }, breachK: 0.35 });
  M('asphalt', 'Asphalt', 2300, 120, 5, 'stone', '#3b3b3d', { crater: 2, breachK: 0.3 });
  // glass & polymers
  M('glass', 'Window glass', 2500, 1500, 6, 'glass', '#9fd6e8', { crack: { r: 20, f: 0.15 }, blast: { p0: 4, k: 1.5 }, alpha: 0.4 });
  M('tglass', 'Tempered glass', 2500, 1500, 12, 'glass', '#a6dbe9', { crack: { r: 400, f: 0.05 }, blast: { p0: 10, k: 3 }, alpha: 0.4 });
  M('lglass', 'Laminated glass', 2400, 1300, 40, 'glass', '#99d0e2', { crack: { r: 12, f: 0.4 }, blast: { p0: 20, k: 4 }, alpha: 0.45 });
  M('bglass', 'Ballistic glass', 2350, 1800, 40, 'glass', '#8cc6d8', { crack: { r: 8, f: 0.55 }, blast: { p0: 200, k: 15 }, alpha: 0.55 });
  M('pc', 'Polycarbonate', 1200, 260, 55, 'polymer', '#cfe8f0', { blast: { p0: 60, k: 12 }, alpha: 0.5 });
  M('acrylic', 'Acrylic', 1180, 220, 30, 'polymer', '#d6eef5', { crack: { r: 6, f: 0.5 }, blast: { p0: 30, k: 8 }, alpha: 0.5 });
  M('rubber', 'Rubber', 1150, 35, 12, 'polymer', '#2b2b2e', { soft: true, blast: { p0: 80, k: 10 } });
  M('plastic', 'Plastic', 1050, 80, 20, 'polymer', '#4a4f57', { blast: { p0: 20, k: 6 } });
  M('leather', 'Leather', 900, 30, 20, 'fabric', '#7a4a2a', { soft: true, fabric: { sharp: 0.6 }, blast: { p0: 60, k: 8 } });
  M('linen', 'Layered linen', 350, 40, 15, 'fabric', '#d8ccb0', { soft: true, fabric: { sharp: 0.5 }, blast: { p0: 30, k: 2 } });
  M('aramid', 'Aramid (Kevlar)', 1100, 1300, 500, 'fabric', '#d7b740', { fabric: { sharp: 0.18 }, blast: { p0: 300, k: 30 } });
  M('aramidc', 'Aramid composite', 1300, 1100, 380, 'fabric', '#5d6b3a', { fabric: { sharp: 0.4 }, blast: { p0: 400, k: 40 } });
  M('uhmwpe', 'UHMWPE (Dyneema)', 970, 1500, 550, 'fabric', '#eeeeea', { fabric: { sharp: 0.45 }, blast: { p0: 400, k: 30 } });
  M('zylon', 'Zylon', 1540, 1400, 650, 'fabric', '#c9a14a', { fabric: { sharp: 0.3 }, blast: { p0: 400, k: 40 } });
  M('nextel', 'Nextel/Kevlar blanket', 1400, 700, 350, 'fabric', '#e2d8bf', { fabric: { sharp: 0.5 }, blast: { p0: 200, k: 20 } });
  M('cfrp', 'Carbon fibre', 1600, 700, 160, 'composite', '#26282c', { blast: { p0: 300, k: 40 } });
  M('honeycomb', 'Aluminium honeycomb', 80, 6, 3, 'composite', '#c9cfd4', { blast: { p0: 30, k: 1 } });
  M('ablator', 'Heat-shield ablator', 270, 8, 2, 'composite', '#6b4b2e', { blast: { p0: 50, k: 2 } });
  M('electronics', 'Electronics', 1800, 150, 30, 'misc', '#2f6b3a', { blast: { p0: 60, k: 6 } });
  M('battery', 'Battery cells', 2400, 200, 25, 'misc', '#3c4a6a', { blast: { p0: 100, k: 6 } });
  // ceramics
  M('alumina', 'Alumina ceramic', 3900, 4500, 250, 'ceramic', '#f1efe9', { capYp: 2500e6, crack: { r: 4, f: 0.35 }, blast: { p0: 800, k: 60 } });
  M('sic', 'Silicon carbide', 3200, 5500, 300, 'ceramic', '#5b5f66', { capYp: 3000e6, crack: { r: 4, f: 0.35 }, blast: { p0: 800, k: 60 } });
  M('b4c', 'Boron carbide', 2520, 6000, 320, 'ceramic', '#3d4148', { capYp: 3500e6, crack: { r: 4, f: 0.35 }, blast: { p0: 800, k: 60 } });
  // metals
  M('alu', 'Aluminium', 2700, 1000, 450, 'metal', '#b8c0c8', { cutF: 3 });
  M('al5083', 'Aluminium armour', 2660, 1300, 500, 'metal', '#a9b3bd', { cutF: 3.5 });
  M('ti', 'Titanium alloy', 4430, 4000, 1100, 'metal', '#8c8f99', { cutF: 7 });
  M('mild', 'Mild steel', 7850, 2000, 700, 'metal', '#6f7783', { cutF: 4 });
  M('plate', 'Tempered armour plate', 7850, 3000, 1000, 'metal', '#77808b', { cutF: 5 });
  M('hsla', 'Boron steel', 7850, 3500, 1000, 'metal', '#66707c', { cutF: 6 });
  M('rha', 'RHA armour steel', 7850, 5500, 1000, 'metal', '#5a6470', { cutF: 8 });
  M('ar500', 'AR500 armour plate', 7850, 6800, 1200, 'metal', '#4f5966', { cutF: 9 });
  M('fh', 'Face-hardened armour', 7850, 6500, 1000, 'metal', '#56606b', { cutF: 8 });
  M('hy80', 'HY-80 hull steel', 7850, 4300, 900, 'metal', '#5f6974', { cutF: 7 });
  M('hardplate', 'Hardplate steel', 7850, 6000, 1100, 'metal', '#535c66', { cutF: 8 });
  M('castiron', 'Cast iron', 7200, 2300, 250, 'metal', '#4d4f54', { cutF: 3, crack: { r: 3, f: 0.6 } });
  M('castal', 'Cast aluminium', 2700, 900, 250, 'metal', '#9aa3ab', { cutF: 2.5 });
  M('copper', 'Copper', 8960, 1600, 400, 'metal', '#b87333', { cutF: 3 });
  M('lead', 'Lead', 11340, 250, 30, 'metal', '#5f6670', { cutF: 1.5 });
  M('gold', 'Gold', 19300, 650, 250, 'metal', '#e3b341', { cutF: 3 });
  M('tungsten', 'Tungsten alloy', 17600, 6200, 1300, 'metal', '#4a4d55', { cutF: 12 });
  M('du', 'Depleted uranium', 18600, 5800, 1200, 'metal', '#3f4a3a', { cutF: 12 });
  // reactive
  M('era', 'Reactive armour tile', 1800, 400, 60, 'era', '#7a8a3a', { era: { heat: 0.7, ke: 0.15, kg: 0.3 } });
  M('era5', 'Heavy reactive armour', 3500, 1500, 300, 'era', '#5f6e2e', { era: { heat: 0.75, ke: 0.35, kg: 0.4 } });

  // ---------- geometry helpers ----------
  function areaOf(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; }
  function perimOf(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]); return s; }
  function rectPoly(r, rot) {
    const [x, y, w, h] = r;
    let pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    if (rot) {
      const cx = x + w / 2, cy = y + h / 2, a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      pts = pts.map(([px, py]) => [cx + (px - cx) * c - (py - cy) * s, cy + (px - cx) * s + (py - cy) * c]);
    }
    return pts;
  }
  function circlePoly(cx, cy, r, n) {
    n = n || Math.max(12, Math.min(40, Math.round(8 + r * 60)));
    const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  }
  function pip(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  }
  function polyDist(poly, x, y) {
    if (pip(poly, x, y)) return 0;
    let d = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, segDist(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]));
    return d;
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  // nearest point of a polygon to (x, y): inside -> the point itself, distance 0
  function polyNear(poly, x, y) {
    if (pip(poly, x, y)) return { d: 0, x, y };
    let best = { d: Infinity, x, y };
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const ax = poly[j][0], ay = poly[j][1], dx = poly[i][0] - ax, dy = poly[i][1] - ay, l2 = dx * dx + dy * dy;
      let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t, qy = ay + dy * t, d = Math.hypot(x - qx, y - qy);
      if (d < best.d) best = { d, x: qx, y: qy };
    }
    return best;
  }
  function centroidOf(poly) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const f = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
      a += f; cx += (poly[j][0] + poly[i][0]) * f; cy += (poly[j][1] + poly[i][1]) * f;
    }
    if (Math.abs(a) < 1e-14) { let x = 0, y = 0; for (const p of poly) { x += p[0]; y += p[1]; } return [x / poly.length, y / poly.length]; }
    return [cx / (3 * a), cy / (3 * a)];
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

  // ---------- world ----------
  function flatten(list, out) { for (const x of list) { if (!x) continue; if (Array.isArray(x)) flatten(x, out); else out.push(x); } return out; }

  function compileMap(def) {
    const raw = withPeople(def, flatten(def.parts || [], []));
    const parts = [];
    for (const r of raw) {
      const m = MAT[r.m];
      if (!m) throw new Error(`map ${def.id}: unknown material ${r.m}`);
      let poly = r.poly ? r.poly.map(p => [p[0], p[1]]) : r.r ? rectPoly(r.r, r.rot) : r.c ? circlePoly(r.c[0], r.c[1], r.c[2], r.n) : null;
      if (!poly || poly.length < 3) throw new Error(`map ${def.id}: bad part`);
      if (areaOf(poly) < 0) poly.reverse();
      const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
      const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const area = Math.abs(areaOf(poly));
      const thick = r.t || Math.min(bbox[2] - bbox[0], bbox[3] - bbox[1], 2 * area / perimOf(poly) * 1.0);
      const edges = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        edges.push([a[0], a[1], b[0], b[1], dy / l, -dx / l]);
      }
      // ghost parts in the maps are the things inside (a jet, the crew, the cash): real and hittable, but they only
      // fill part of the depth, so a shot at another depth passes beside them
      parts.push({ i: parts.length, m, mid: r.m, label: r.label || m.name, poly, bbox, thick, edges, ghost: false, bg: !!r.bg, gap: r.gap || 0.08,
        content: !!r.ghost, side: !!r.side, react: r.react || null, raw: r, arc: r.arc || null,
        holes: [], chans: [], cracks: [], marks: [], heat: [], spent: null, gone: false, deco: r.deco || null });
    }
    const medium = MAT[def.medium || 'air'];
    let view = def.view;
    if (!view) {
      let b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of parts) { b = [Math.min(b[0], p.bbox[0]), Math.min(b[1], p.bbox[1]), Math.max(b[2], p.bbox[2]), Math.max(b[3], p.bbox[3])]; }
      const pw = (b[2] - b[0]) * 0.25 + 0.05, ph = (b[3] - b[1]) * 0.25 + 0.05;
      view = [b[0] - pw, b[1] - ph, b[2] + pw, b[3] + ph];
    }
    const w = { def, parts, medium, view, goal: def.goal || null, shots: 0, vac: medium.id === 'vacuum', depth: clamp((view[2] - view[0]) * 0.5, 0.06, 5) };
    w.at = (x, y, D) => regionAt(w, x, y, D || 0.01);
    setupContents(w);
    return w;
  }

  function resetDamage(w) { for (const p of w.parts) { p.holes = []; p.chans = []; p.cracks = []; p.marks = []; p.heat = []; p.spent = null; p.gone = false; p.melted = false; } for (const G of w.groups || []) G.inj = null; w.shots = 0; }

  // ---------- contents ----------
  const PERSON = /officer|soldier|pilot|passenger|person|driver|hiker|hunter|camper|sniper|defender|legionary|angler|glaciologist|mannequin|crew|helmet/i;
  // most things inside are hollow (an airframe is skins over frames): through the whole section they hold about as
  // much as this much solid material, so they are modelled as that material spread thin
  function fillOf(p) {
    if (p.raw.fill) return p.raw.fill;
    const k = p.m.kind, t = p.thick;
    if (k === 'metal') return Math.min(1, (p.m.rho < 5000 ? 0.025 : 0.012) / t);
    if (k === 'wood' || k === 'polymer' || k === 'composite' || k === 'misc') return Math.min(1, 0.04 / t);
    return 1;
  }
  function setupContents(w) {
    const g = w.goal, V = w.view, eps = Math.hypot(V[2] - V[0], V[3] - V[1]) * 0.006, groups = [];
    let cur = null;
    for (const p of w.parts) {
      if (!p.content) { cur = null; continue; }
      const b = p.bbox, who = p.raw.who || null;
      if (cur && cur.who === who && cur.side === p.side && (who || (b[0] <= cur.bbox[2] + eps && b[2] >= cur.bbox[0] - eps && b[1] <= cur.bbox[3] + eps && b[3] >= cur.bbox[1] - eps))) {
        cur.parts.push(p); cur.bbox = [Math.min(cur.bbox[0], b[0]), Math.min(cur.bbox[1], b[1]), Math.max(cur.bbox[2], b[2]), Math.max(cur.bbox[3], b[3])];
      } else { cur = { i: groups.length, parts: [p], bbox: b.slice(), label: who ? p.raw.person.name : p.label, side: p.side, who, person: who ? p.raw.person : null }; groups.push(cur); }
    }
    for (const G of groups) {
      const inGoal = g && G.parts.some(p => !(p.bbox[2] < g.x || p.bbox[0] > g.x + g.w || p.bbox[3] < g.y || p.bbox[1] > g.y + g.h));
      G.scenery = G.side || !inGoal;
      G.zw = G.person ? 0.42 * G.person.s : G.scenery ? w.depth * 0.3 : PERSON.test(G.label) ? Math.min(0.45, w.depth * 0.6) : w.depth * 0.6;
      G.zc = G.scenery ? (G.i % 2 ? -1 : 1) * w.depth * 0.33 : 0;
      let fuel = 0, ammo = 0;
      for (const p of G.parts) {
        p.grp = G.i;
        p.zc = p.raw.zc != null ? p.raw.zc : G.zc; p.zw = p.raw.zw != null ? p.raw.zw : G.zw;
        const f = Math.min(1, fillOf(p) * (p.raw.fillMul || 1));
        if (f < 1) { p.fill = f; p.m = Object.assign({}, p.m, { rho: p.m.rho * f, Rt: p.m.Rt * f, tau: p.m.tau * f, fill: f }); }
        if (p.react) { fuel += p.react.fuel || 0; ammo += p.react.ammo || 0; }
      }
      G.react = fuel || ammo ? { fuel, ammo } : null;
    }
    w.groups = groups;
  }
  // ---------- people ----------
  // A person is a body in 3D: capsules on a skeleton, in one of a few poses. The section the physics works in is the
  // body's silhouette on the cutting plane, split into zones (head, chest, belly, arms, legs), all of it tissue.
  // Pose coordinates: fwd (the way they face), up, lat (to their side); metres for a 1.76 m adult, feet (or, for the
  // seated poses 'pilot' and 'recline', the seat) at the origin.
  // segs: [fwdA, upA, latA, fwdB, upB, latB, radius, zone, mirrored (a left and a right one), width factor]
  const LIMBS = (foot, shin, thigh, upper, fore) => [
    [...foot, 0.04, 'leg', 1, 1], [...shin, 0.055, 'leg', 1, 1], [...thigh, 0.075, 'leg', 1, 1],
    [...upper, 0.05, 'arm', 1, 1], [...fore, 0.042, 'arm', 1, 1]];
  const TRUNK = (abd, chest, neck) => [[...abd, 0.115, 'abdomen', 0, 1.3], [...chest, 0.125, 'chest', 0, 1.4], [...neck, 0.055, 'head', 0, 1]];
  const POSES = {
    stand: { head: [0.015, 1.635, 0.105], segs: [
      ...LIMBS([-0.02, 0.04, 0.1, 0.15, 0.035, 0.1], [0.02, 0.46, 0.1, 0, 0.09, 0.1], [0, 0.86, 0.1, 0.02, 0.48, 0.1], [0, 1.39, 0.215, 0.02, 1.12, 0.225], [0.02, 1.11, 0.225, 0.07, 0.87, 0.22]),
      ...TRUNK([0, 0.9, 0, 0, 1.07, 0], [0, 1.16, 0, 0, 1.37, 0], [0.005, 1.47, 0, 0.01, 1.55, 0])] },
    sit: { head: [0.02, 1.2, 0.105], segs: [
      ...LIMBS([0.43, 0.04, 0.1, 0.6, 0.035, 0.1], [0.44, 0.5, 0.1, 0.46, 0.1, 0.1], [0, 0.5, 0.1, 0.42, 0.52, 0.1], [0, 0.97, 0.215, 0.16, 0.76, 0.215], [0.17, 0.75, 0.2, 0.42, 0.8, 0.17]),
      ...TRUNK([0, 0.5, 0, 0.02, 0.66, 0], [0, 0.74, 0, 0, 0.95, 0], [0.01, 1.04, 0, 0.015, 1.11, 0])] },
    sitlow: { head: [0.02, 1.03, 0.105], segs: [
      ...LIMBS([0.42, 0.04, 0.1, 0.6, 0.035, 0.1], [0.4, 0.44, 0.1, 0.45, 0.08, 0.1], [0, 0.33, 0.1, 0.38, 0.45, 0.1], [0, 0.8, 0.215, 0.14, 0.6, 0.215], [0.15, 0.59, 0.2, 0.36, 0.62, 0.17]),
      ...TRUNK([0, 0.33, 0, 0.02, 0.49, 0], [0, 0.57, 0, 0, 0.78, 0], [0.01, 0.87, 0, 0.015, 0.94, 0])] },
    pilot: { head: [0.02, 0.82, 0.105], segs: [
      ...LIMBS([0.66, -0.15, 0.1, 0.8, -0.11, 0.1], [0.44, 0.16, 0.1, 0.66, -0.12, 0.1], [0, 0.12, 0.1, 0.42, 0.16, 0.1], [0, 0.59, 0.2, 0.14, 0.38, 0.2], [0.15, 0.37, 0.19, 0.38, 0.36, 0.12]),
      ...TRUNK([0, 0.12, 0, 0.02, 0.28, 0], [0, 0.36, 0, 0, 0.57, 0], [0.01, 0.66, 0, 0.015, 0.73, 0])] },
    recline: { head: [-0.26, 0.76, 0.105], segs: [
      ...LIMBS([0.86, 0.18, 0.1, 0.88, 0.34, 0.1], [0.44, 0.22, 0.1, 0.84, 0.18, 0.1], [0, 0.1, 0.1, 0.42, 0.22, 0.1], [-0.18, 0.52, 0.19, -0.02, 0.36, 0.19], [0, 0.35, 0.18, 0.22, 0.46, 0.14]),
      ...TRUNK([0, 0.12, 0, -0.06, 0.28, 0], [-0.08, 0.34, 0, -0.2, 0.53, 0], [-0.24, 0.6, 0, -0.26, 0.66, 0])] },
    kneel: { head: [0.03, 1.22, 0.105], segs: [
      ...LIMBS([-0.35, 0.04, 0.1, -0.44, 0.05, 0.1], [0.05, 0.07, 0.1, -0.34, 0.06, 0.1], [0, 0.5, 0.1, 0.06, 0.12, 0.1], [0, 0.99, 0.215, 0.12, 0.77, 0.215], [0.13, 0.76, 0.2, 0.32, 0.88, 0.15]),
      ...TRUNK([0, 0.52, 0, 0, 0.68, 0], [0, 0.76, 0, 0.01, 0.97, 0], [0.015, 1.06, 0, 0.02, 1.13, 0])] },
    crouch: { head: [0.14, 1.09, 0.105], segs: [
      ...LIMBS([0.02, 0.04, 0.11, 0.18, 0.035, 0.11], [0.12, 0.5, 0.11, 0.03, 0.09, 0.11], [-0.2, 0.42, 0.11, 0.12, 0.52, 0.11], [0.02, 0.86, 0.215, 0.14, 0.64, 0.2], [0.15, 0.63, 0.18, 0.38, 0.74, 0.12]),
      ...TRUNK([-0.2, 0.45, 0, -0.12, 0.62, 0], [-0.08, 0.68, 0, 0.04, 0.87, 0], [0.08, 0.95, 0, 0.11, 1.0, 0])] },
    prone: { head: [0.74, 0.2, 0.105], segs: [
      ...LIMBS([-1.0, 0.06, 0.12, -1.04, 0.19, 0.12], [-0.6, 0.08, 0.12, -0.98, 0.07, 0.12], [-0.18, 0.11, 0.1, -0.58, 0.09, 0.12], [0.46, 0.17, 0.23, 0.62, 0.06, 0.23], [0.63, 0.06, 0.23, 0.88, 0.08, 0.2]),
      ...TRUNK([-0.12, 0.13, 0, 0.08, 0.14, 0], [0.18, 0.15, 0, 0.48, 0.16, 0], [0.58, 0.17, 0, 0.64, 0.19, 0])] },
  };
  // where a pose point lands in the world: [x, y, depth offset from the body's middle]
  function bodyXf(o) {
    const pz = POSES[o.pose] || POSES.stand, s = o.s || 1, f = o.f || 1, a = (o.rot || 0) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), front = o.view === 'front';
    return (fw, up, lat) => {
      const lx = front ? lat : f * fw, lz = front ? f * fw : lat;
      return [o.x + s * (lx * c - up * sn), o.y + s * (lx * sn + up * c), s * lz];
    };
  }
  // anchor: {x, y} is the pose's origin; or head: [x, y] puts the middle of the head there
  function bodyAt(o) {
    if (o.head) { const X = bodyXf(Object.assign({}, o, { x: 0, y: 0 })), pz = POSES[o.pose] || POSES.stand, h = X(pz.head[0], pz.head[1], 0); o = Object.assign({}, o, { x: o.head[0] - h[0], y: o.head[1] - h[1] }); }
    return o;
  }
  function bodyBox(o) {
    const X = bodyXf(o), pz = POSES[o.pose] || POSES.stand, b = [Infinity, Infinity, -Infinity, -Infinity], s = o.s || 1;
    const add = (q, r) => { b[0] = Math.min(b[0], q[0] - r); b[1] = Math.min(b[1], q[1] - r); b[2] = Math.max(b[2], q[0] + r); b[3] = Math.max(b[3], q[1] + r); };
    for (const g of pz.segs) for (const m of g[8] ? [1, -1] : [1]) { add(X(g[0], g[1], g[2] * m), g[6] * s * (o.view === 'front' ? g[9] : 1)); add(X(g[3], g[4], g[5] * m), g[6] * s * (o.view === 'front' ? g[9] : 1)); }
    add(X(pz.head[0], pz.head[1], 0), pz.head[2] * s);
    return b;
  }
  function capsulePoly(ax, ay, bx, by, r, n) {
    const a = Math.atan2(by - ay, bx - ax), pts = [];
    for (let i = 0; i <= n; i++) { const t = a + Math.PI / 2 + Math.PI * i / n; pts.push([ax + Math.cos(t) * r, ay + Math.sin(t) * r]); }
    for (let i = 0; i <= n; i++) { const t = a - Math.PI / 2 + Math.PI * i / n; pts.push([bx + Math.cos(t) * r, by + Math.sin(t) * r]); }
    return pts;
  }
  // o: {name, id, pose, view ('side' or 'front'), f, s, rot (deg), x, y | head, gear: {helmet: material}}
  // The section holds the body's silhouette: limbs first, so where they overlap the trunk the trunk counts.
  function personParts(o) {
    o = bodyAt(o);
    const pz = POSES[o.pose] || POSES.stand, s = o.s || 1, X = bodyXf(o), front = o.view === 'front';
    const meta = { name: o.name, id: o.id, pose: o.pose in POSES ? o.pose : 'stand', view: front ? 'front' : 'side', s, f: o.f || 1, rot: o.rot || 0, x: o.x, y: o.y, gear: o.gear || null };
    const base = { m: 'tissue', label: o.name, ghost: true, who: o.id, zw: (front ? 0.5 : 0.42) * s, person: meta };
    const out = [];
    const order = ['leg', 'arm', 'abdomen', 'chest', 'head'];
    for (const zn of order) for (const g of pz.segs) {
      if (g[7] !== zn) continue;
      for (const m of g[8] ? (front ? [1, -1] : [1]) : [1]) {
        const A = X(g[0], g[1], g[2] * m), B = X(g[3], g[4], g[5] * m), r = g[6] * s * (front ? g[9] : 1);
        out.push(Object.assign({}, base, { zone: zn, poly: capsulePoly(A[0], A[1], B[0], B[1], r, 5) }));
      }
    }
    const H = X(pz.head[0], pz.head[1], 0), hr = pz.head[2] * s;
    if (o.gear && o.gear.helmet) out.push(Object.assign({}, base, { m: o.gear.helmet, zone: 'gear', label: o.name + "'s helmet", c: [H[0], H[1] + hr * 0.12, hr + 0.014 * s], n: 18 }));
    out.push(Object.assign({}, base, { zone: 'head', c: [H[0], H[1], hr], n: 16 }));
    return out;
  }
  const HUMAN = /crew|cabin|\bcab\b|cockpit|pilot|driver|seat|room|hallway|bedroom|garage|flat|living|shop|kitchen|fighting|compound|hiding|hide|trench|shelter|cave|boat|defender|bailey|hangar|machinery|quarters|interior|module|position|troop|turret|inside the mountain|under the bed|behind the island|behind the wall/i;
  const OLDP = /officer|soldier|pilot|passenger|person|driver|hiker|hunter|camper|sniper|defender|legionary|angler|glaciologist|crew|helmet/i;
  const rawPoly = r => r.poly ? r.poly : r.r ? rectPoly(r.r, r.rot) : r.c ? circlePoly(r.c[0], r.c[1], r.c[2], r.n) : null;
  const boxOf = pl => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of pl) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); } return b; };
  const boxHit = (a, b, e) => a[0] <= b[2] + (e || 0) && a[2] >= b[0] - (e || 0) && a[1] <= b[3] + (e || 0) && a[3] >= b[1] - (e || 0);
  function segX(a, b, c, d) {
    const d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
    return d1 * d2 < 0 && d3 * d4 < 0;
  }
  function polysClash(A, B) {
    for (const q of A) if (pip(B, q[0], q[1])) return true;
    for (const q of B) if (pip(A, q[0], q[1])) return true;
    for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (segX(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
    return false;
  }
  function clashes(parts, solids) {
    for (const p of parts) {
      const pl = rawPoly(p), b = boxOf(pl);
      for (const s of solids) {
        if (!boxHit(b, s.b, 0.004) || !polysClash(pl, s.pl)) continue;
        if (s.carve && s.carve.some(g => pl.every(q => pip(g, q[0], q[1])))) continue; // inside air cut out of it later
        return true;
      }
    }
    return false;
  }
  function namesFor(def, L) {
    const c = def.cat;
    if (/turret/i.test(L)) return ['Gunner', 'Commander', 'Loader'];
    if (/crew compartment/i.test(L)) return ['Driver', 'Gunner', 'Commander'];
    if (/fighting/i.test(L)) return ['Gunner', 'Commander', 'Loader'];
    if (/troop/i.test(L)) return ['Soldier', 'Soldier', 'Soldier'];
    if (c === 'Air & space' && /crew|cabin|module|quarters|interior/i.test(L)) return ['Astronaut', 'Astronaut', 'Astronaut'];
    if (/pilot|cockpit/i.test(L)) return ['Pilot', 'Co-pilot', 'Crew'];
    if (/hangar|machinery/i.test(L)) return ['Sailor', 'Sailor', 'Sailor'];
    if (c === 'Cars & trucks' || c === 'Military vehicles') return ['Driver', 'Passenger', 'Passenger'];
    if (c === 'Fortifications' || /position|compound|bailey|defender/i.test(L)) return ['Soldier', 'Soldier', 'Soldier'];
    if (/room|hallway|bedroom|garage|flat|living|kitchen|shop|cabin|under the bed|island/i.test(L)) return ['Resident', 'Resident', 'Resident'];
    return ['Person', 'Person', 'Person'];
  }
  function posesFor(def, L) {
    if (/under the bed/i.test(L)) return ['prone'];
    if (/hangar|machinery/i.test(L)) return ['stand', 'kneel'];
    if (def.cat === 'Air & space' && /module|quarters|interior/i.test(L)) return ['stand', 'sit', 'kneel'];
    if (def.cat === 'Cars & trucks' || def.cat === 'Military vehicles' || def.cat === 'Air & space') return ['sit', 'recline', 'kneel', 'prone'];
    if (/hiding|hide|trench|shelter|cave|island|behind the wall|position/i.test(L)) return ['kneel', 'sit', 'prone'];
    return ['stand', 'kneel', 'sit', 'prone'];
  }
  // a body whose box (scaled, mirrored) has its bottom at y and its middle at cx
  function placeAt(name, id, pose, s, f, cx, y, gear) {
    const b = bodyBox({ pose, s, f, x: 0, y: 0 });
    return personParts({ name, id, pose, s, f, gear, x: cx - (b[0] + b[2]) / 2, y: y - b[1] + 0.001 });
  }
  const SEAT = /^((driver|passenger|front|rear|crew|commander|gunner|loader)\s+)?seat( cushion)?$|^rear seat cushion$/i;
  // find room for a crew in a space meant for people: on the floor (or in the seats) inside the goal, not overlapping
  // anything solid. Seats seen end-on (a narrow block: the section cuts across the vehicle) get someone sitting in
  // them facing out of the section; elsewhere people stand, sit, kneel or lie as the space allows.
  function autoCrew(def, raw, n0) {
    const g = def.goal, found = [], solids = [], floors = [], V = def.view;
    let n = n0;
    if (V && V[3] - V[1] < 1.2) return found; // a close-up of a few centimetres of armour: nobody fits in the picture
    const gas = [];
    raw.forEach((r, i) => { const m = MAT[r.m]; if (m && m.gas && !r.ghost) { const pl = rawPoly(r); if (pl) gas.push({ i, pl }); } });
    for (let i = 0; i < raw.length; i++) {
      const r = raw[i], m = MAT[r.m];
      if (!m || m.gas || r.side) continue;
      const pl = rawPoly(r); if (!pl) continue;
      const b = boxOf(pl);
      if ((!r.ghost || /floor|deck|walkway|platform|rug|carpet|\bmat\b/i.test(r.label || '')) && (r.bg || b[2] - b[0] >= 0.3)) floors.push(b);
      if (r.bg || SEAT.test(r.label || '') || /cushion|bench|seat (frame|strut|rail)/i.test(r.label || '')) continue;
      solids.push({ pl, b, ghost: !!r.ghost, carve: gas.filter(q => q.i > i).map(q => q.pl) });
    }
    const floorAt = (x0, x1, top) => { let y = -Infinity; for (const b of floors) if (b[0] <= x1 && b[2] >= x0 && b[3] <= top + 1e-6 && b[3] > y) y = b[3]; return y; };
    const crewy = /crew|troop|turret|fighting|hangar|machinery|quarters|compound|position|room|bailey|module|cabin|cab\b/i.test(g.label);
    const names = namesFor(def, g.label);
    const take = parts => { found.push(parts); n++; for (const p of parts) { const pl = rawPoly(p); solids.push({ pl, b: boxOf(pl), ghost: true }); } };
    // 1. seats
    const seats = raw.filter(r => SEAT.test(r.label || '')).map(r => ({ r, b: boxOf(rawPoly(r)) })).filter(q => boxHit(q.b, [g.x, g.y, g.x + g.w, g.y + g.h], 0.05)).sort((p, q) => p.b[0] - q.b[0]);
    for (const q of seats) {
      if (found.length >= 3) break;
      const bw = q.b[2] - q.b[0], bh = q.b[3] - q.b[1], cx = (q.b[0] + q.b[2]) / 2;
      // seen end-on the block is the seat back, from the cushion up: thighs on the cushion, feet on the floor
      const fl = floorAt(q.b[0], q.b[2], q.b[1] - 0.1), hTh = isFinite(fl) ? q.b[1] - fl : 0.43;
      const pose = hTh >= 0.34 ? 'sit' : hTh >= 0.2 ? 'sitlow' : 'pilot', th = pose === 'sit' ? 0.425 : pose === 'sitlow' ? 0.255 : 0;
      let parts = null;
      for (const s of [1, 0.92, 0.85]) {
        if (bw < 0.7 && bh > 0.3) parts = personParts({ name: names[found.length], id: 'p' + n, pose, view: 'front', f: 1, s, x: cx, y: q.b[1] - th * s + 0.004 });
        else { const b = bodyBox({ pose: 'sit', s, f: -1, x: 0, y: 0 }); parts = personParts({ name: names[found.length], id: 'p' + n, pose: 'sit', f: -1, s, x: cx - (b[0] + b[2]) / 2 + 0.12 * s, y: q.b[3] - 0.425 * s }); }
        if (!clashes(parts, solids)) break;
        parts = null;
      }
      if (parts) take(parts);
    }
    if (found.length) return found;
    // 2. on the floor
    const k = crewy ? clamp(Math.floor(g.w / 0.85), 1, 3) : 1, poses = posesFor(def, g.label);
    for (let i = 0; i < k; i++) {
      const slot = g.x + g.w * (i + 0.5) / k, half = g.w / k / 2;
      let best = null;
      for (const pose of poses) {
        for (const s of [1, 0.92, 0.85]) {
          const pb = bodyBox({ pose, s, f: -1, x: 0, y: 0 });
          if (pb[2] - pb[0] > (pose === 'prone' ? g.w * 1.1 : Math.max(g.w / k * 1.25, 0.6))) continue;
          for (const off of [0, -0.3, 0.3, -0.6, 0.6, -0.85, 0.85]) {
            const cx = slot + off * half;
            let feet = floorAt(cx - 0.12, cx + 0.12, g.y + 0.3);
            if (!isFinite(feet) || feet < g.y - 3) feet = g.y >= 0 && g.y <= 1.2 ? 0 : g.y; // the floor below the picture
            const parts = personParts({ name: names[i], id: 'p' + n, pose, s, f: -1, x: cx - (pb[0] + pb[2]) / 2, y: feet - pb[1] + 0.001 });
            if (clashes(parts, solids)) continue;
            const hd = parts.find(q => q.zone === 'head'), hb = hd ? boxOf(rawPoly(hd)) : null;
            if (hb && ((hb[0] + hb[2]) / 2 < g.x || (hb[0] + hb[2]) / 2 > g.x + g.w || (hb[1] + hb[3]) / 2 < g.y || (hb[1] + hb[3]) / 2 > g.y + g.h + 0.15)) continue;
            best = parts; break;
          }
          if (best) break;
        }
        if (best) break;
      }
      if (best) take(best);
    }
    return found;
  }
  // The people in a map: the old stand-in figures (made of boxes and circles) become bodies, and a space meant for
  // people (a crew compartment, a cabin, a room) with nobody in it gets its crew. A map can list its own (people: [...])
  // or have none (people: false).
  function withPeople(def, raw) {
    if (def.people === false) return raw;
    let out = raw.slice(), n = 0;
    const g = def.goal, found = [];
    if (Array.isArray(def.people)) {
      for (const q of def.people) found.push(personParts(Object.assign({ f: -1 }, q, { id: 'p' + n++ })));
    } else {
      const old = new Map();
      for (const r of raw) if (r.ghost && OLDP.test(r.label || '') && !/seat|mannequin/i.test(r.label || '')) { if (!old.has(r.label)) old.set(r.label, []); old.get(r.label).push(r); }
      const helmets = old.get('Helmet') || []; old.delete('Helmet');
      const drop = new Set();
      for (const [name, rs] of old) {
        let b = [Infinity, Infinity, -Infinity, -Infinity], head = null, gear = null;
        for (const r of rs) { const bb = boxOf(rawPoly(r)); b = [Math.min(b[0], bb[0]), Math.min(b[1], bb[1]), Math.max(b[2], bb[2]), Math.max(b[3], bb[3])]; if (r.c && (!head || r.c[1] > head[1])) head = r.c; drop.add(r); }
        for (const h of helmets) { const hb = boxOf(rawPoly(h)); if (boxHit(hb, b, 0.05)) { gear = { helmet: h.m }; drop.add(h); b = [Math.min(b[0], hb[0]), b[1], Math.max(b[2], hb[2]), Math.max(b[3], hb[3])]; if (!head || h.c) head = h.c || head; } }
        const bw = b[2] - b[0], bh = b[3] - b[1], cx = (b[0] + b[2]) / 2;
        const seat = raw.some(r => r.ghost && /seat/i.test(r.label || '') && boxHit(boxOf(rawPoly(r)), b, 0.02));
        let pose, s;
        if (bh >= 1.35) { pose = 'stand'; s = bh / 1.76; }
        else if (bw > bh * 1.6 && bh < 0.7) { pose = 'prone'; s = bw / 1.95; }
        else if (seat) { pose = 'sit'; s = bh / 1.3; }
        else { pose = 'kneel'; s = bh / 1.32; }
        s = clamp(s, 0.8, 1.08);
        const f = pose === 'prone' && head ? (head[0] >= cx ? 1 : -1) : -1;
        found.push(placeAt(name, 'p' + n++, pose, s, f, cx, b[1], gear));
      }
      out = out.filter(r => !drop.has(r));
      if (!found.length && g && HUMAN.test(g.label)) found.push(...autoCrew(def, out, n));
    }
    // the same name twice: number them
    const cnt = {};
    for (const ps of found) cnt[ps[0].person.name] = (cnt[ps[0].person.name] || 0) + 1;
    const seen = {};
    for (const ps of found) {
      const nm = ps[0].person.name;
      if (cnt[nm] < 2) continue;
      const k = seen[nm] = (seen[nm] || 0) + 1, nn = `${nm} ${k}`;
      for (const p of ps) { p.label = p.zone === 'gear' ? nn + "'s helmet" : nn; p.person = ps[0].person; }
      ps[0].person.name = nn;
    }
    for (const ps of found) for (const p of ps) out.push(p);
    return out;
  }

  // ---------- injuries ----------
  const BODY = ['head', 'chest', 'abdomen', 'arm', 'leg'];
  const STATUS = ['Unhurt', 'Lightly hurt', 'Injured', 'Critical', 'Killed'];
  // energy a body zone soaks up (J) for a light wound, a serious one, a critical one, a fatal one
  const ZT = { head: [1, 5, 20, 80], chest: [5, 60, 400, 1500], abdomen: [5, 80, 500, 2000], arm: [5, 150, 1500, 5000], leg: [5, 150, 1500, 6000] };
  const lvlOf = (x, th) => x >= th[3] ? 4 : x >= th[2] ? 3 : x >= th[1] ? 2 : x >= th[0] ? 1 : 0;
  // side-on blast (kPa): burst eardrums, lung injury, severe lung injury, likely fatal. A longer blast (a bigger charge)
  // does the same harm at a lower pressure.
  const blastTh = W => W < 50 ? [35, 100, 250, 700] : W < 5000 ? [35, 90, 180, 450] : [35, 80, 140, 300];
  const THROW = [3, 7, 14, 22]; // m/s: knocked down, hurt landing, badly hurt, fatal
  const BURN = [40e3, 120e3, 300e3, 800e3]; // J/m2 on bare skin: reddened, blistered, deep burns, fatal
  function injure(ctx, G) {
    const w = ctx.world, pe = G.person;
    const info = ctx.after.groups[G.i] || (ctx.after.groups[G.i] = { i: G.i, label: G.label, hits: 0, frags: 0, kicks: [], dv: 0, maxP: 0, maxT: 0 });
    const prev = G.inj || null;
    const Z = {}; for (const z of BODY) Z[z] = { E: 0, n: 0, lvl: 0, by: null, byE: 0 };
    const wounds = [];
    let nFrag = 0, Edep = 0, Er = 0, tR = Infinity, tPen = 0;
    for (const P of ctx.tracks) for (const L of P.layers) {
      if (!L.part || L.part.grp !== G.i) continue;
      const zn = L.part.raw.zone;
      if (!Z[zn]) continue;
      const z = Z[zn], dE = Math.max(0, (L.eIn || 0) - (L.eOut != null ? L.eOut : 0));
      z.E += dE; z.n++; Edep += dE;
      if (P.role === 'frag' || P.role === 'debris') nFrag++;
      if (dE > z.byE) { z.byE = dE; z.by = P.role; }
      if ((P.role === 'main' || P.role === 'jet' || P.role === 'pellet') && L.t0 < tR) { tR = L.t0; Er = L.eIn || 0; }
      tPen = Math.max(tPen, L.t0);
      if (wounds.length < 60) wounds.push({ t: L.t0, x: L.x0, y: L.y0, zone: zn, E: dE, role: P.role });
    }
    for (const z of BODY) Z[z].lvl = lvlOf(Z[z].E, ZT[z]);
    const worstZ = BODY.reduce((a, b) => Z[b].E / ZT[b][2] > Z[a].E / ZT[a][2] ? b : a, 'chest');
    if (nFrag >= 8 && Z[worstZ].lvl > 0) Z[worstZ].lvl = Math.min(4, Z[worstZ].lvl + 1);
    const pen = Math.max(...BODY.map(z => Z[z].lvl));
    const P = info.maxP || 0, P0 = Math.max(info.maxP0 || 0, P), bth = blastTh(info.pW || 1), blast = lvlOf(P, bth);
    const dv = info.dv || 0, thr = lvlOf(dv, THROW);
    // heat on the skin: the fireball's flash (only with a clear line to it), and burning fuel close by
    let Q = 0, tHeat = 0, inFire = false;
    for (const e of ctx.events) {
      if (e.type !== 'boom' || !(e.W > 0) || !e.rf) continue;
      let d = Infinity, nx = 0, ny = 0;
      for (const p of G.parts) { const q = polyNear(p.poly, e.x, e.y); if (q.d < d) { d = q.d; nx = q.x; ny = q.y; } }
      if (d > 5 * e.rf || (d > 0 && !clearLine(w, e.x, e.y, nx, ny))) continue;
      const hot = e.hot ? 6000 : 2600, tf = (e.hot ? 0.006 : 0.012) * Math.cbrt(e.W), inside = d <= e.rf;
      const q = inside ? SIGMA * 0.9 * hot ** 4 + 1500 * (hot - T0) : SIGMA * 0.9 * hot ** 4 * (e.rf / d) ** 2;
      Q += q * tf; tHeat = Math.max(tHeat, e.t); if (inside) inFire = true;
    }
    for (const f of ctx.fires) {
      let d = Infinity, nx = 0, ny = 0;
      for (const p of G.parts) { const q = polyNear(p.poly, f.x, f.y); if (q.d < d) { d = q.d; nx = q.x; ny = q.y; } }
      if (d > 2 || (d > 0 && !clearLine(w, f.x, f.y, nx, ny))) continue;
      Q += Math.min(2e6, 2e5 + 6e3 * (f.kg || 0)); tHeat = Math.max(tHeat, f.t);
    }
    const heat = lvlOf(Q, BURN);
    const zl = {};
    for (const z of BODY) zl[z] = Math.max(Z[z].lvl, heat, z === 'chest' ? blast : z === 'head' ? Math.min(blast, 2) : Math.max(0, blast - 1), Math.max(0, thr - (z === 'head' ? 0 : 1)));
    let lvl = Math.max(pen, blast, thr, heat);
    if ([pen, blast, thr, heat].filter(x => x >= 2).length >= 2) lvl = Math.min(4, lvl + 1);
    if (prev) {
      lvl = prev.lvl >= 2 && lvl >= 2 ? Math.min(4, Math.max(lvl, prev.lvl) + 1) : Math.max(lvl, prev.lvl);
      for (const z of BODY) zl[z] = Math.max(zl[z], prev.zl[z]);
    }
    const zmax = Math.max(...BODY.map(z => zl[z]));
    if (lvl > zmax) zl[worstZ] = lvl;
    // what did it: the worst of the four
    const zw = { head: 'head', chest: 'chest', abdomen: 'belly', arm: 'arms', leg: 'legs' };
    const rw = r => r === 'jet' ? 'the jet' : r === 'main' ? 'the round' : r === 'pellet' ? 'pellets' : r === 'frag' ? 'fragments' : r === 'debris' ? 'pieces of the round' : 'something';
    const causes = [];
    if (pen) {
      const zs = BODY.filter(z => Z[z].n).sort((a, b) => Z[b].lvl - Z[a].lvl || Z[b].E - Z[a].E);
      const by = Z[zs[0]].by, many = nFrag >= 2;
      causes.push({ lvl: pen, k: 'pen', txt: many && by !== 'main' && by !== 'jet' ? `hit by ${nFrag} ${nFrag > 1 && by === 'debris' ? 'pieces of the round' : 'fragments'} (${zs.map(z => zw[z]).join(', ')})` : `${rw(by)} hit the ${zw[zs[0]]}${zs.length > 1 ? ' and ' + zs.slice(1).map(z => zw[z]).join(', ') : ''}` });
    }
    if (blast) causes.push({ lvl: blast, k: 'blast', txt: `${Math.round(P).toLocaleString('en-US')} kPa of blast (${blast >= 2 ? 'lungs' : 'eardrums'})` });
    if (heat) causes.push({ lvl: heat, k: 'heat', txt: inFire ? 'caught in the fireball' : heat >= 3 ? 'badly burned' : 'burned' });
    if (thr) causes.push({ lvl: thr, k: 'thrown', txt: `thrown at ${dv.toFixed(dv < 10 ? 1 : 0)} m/s` });
    causes.sort((a, b) => b.lvl - a.lvl);
    // the armour's share: what the round had when it hit the target, what it had left when it reached them, and the
    // blast outside against the blast that got to them
    const main = ctx.tracks.find(t => t.primary) || ctx.tracks.find(t => t.role === 'main');
    const L0 = main && main.layers.find(l => l.part && !l.part.m.gas);
    const E0 = L0 ? L0.eIn || 0 : 0;
    let inLine = false;
    if (main && main.pts.length > 1) {
      const a = main.pts[0], b = main.pts[1], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, B = G.bbox;
      let t0 = 0, t1 = 1e4;
      for (const [o, d, lo, hi] of [[a.x, dx / l, B[0] - 0.03, B[2] + 0.03], [a.y, dy / l, B[1] - 0.03, B[3] + 0.03]]) {
        if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) t1 = -1; continue; }
        let u0 = (lo - o) / d, u1 = (hi - o) / d; if (u0 > u1) [u0, u1] = [u1, u0];
        t0 = Math.max(t0, u0); t1 = Math.min(t1, u1);
      }
      inLine = t1 >= t0;
    }
    const bare = Math.max(lvlOf(P0, bth), inLine && E0 > 0 ? lvlOf(E0 * 0.6, ZT.chest) : 0, prev ? prev.bare : 0);
    const tEnd = Math.max(tPen, tHeat, info.pT || 0, ...(info.kicks || []).map(k => k.t));
    G.inj = { lvl, zl, bare };
    info.person = pe;
    info.inj = { lvl, status: STATUS[lvl], causes, zl, zones: Object.fromEntries(BODY.map(z => [z, { E: Z[z].E, n: Z[z].n, lvl: Z[z].lvl }])),
      P, P0, dv, Q, Edep, Er, E0, inLine, bare, nFrag, reached: tR < Infinity, before: prev ? { lvl: prev.lvl, zl: prev.zl } : null, tEnd };
    for (const wd of wounds) ctx.events.push({ t: wd.t, type: 'wound', grp: G.i, zone: wd.zone, lvl: Z[wd.zone].lvl, x: wd.x, y: wd.y, role: wd.role });
    // always say how they came out of it; nothing touched them: say so once the shot is over, not before the round arrives
    const tSay = lvl > 0 || wounds.length ? tEnd : ctx.events.reduce((m, e) => Math.max(m, e.t || 0), tEnd);
    ctx.events.push({ t: tSay, type: 'hurt', grp: G.i, lvl, zl, name: pe.name });
  }

  // contents away from the shot's depth (or already blown away) are not in this shot's plane
  // how far (in depth) a content part sits from the shot's plane, if it is only masked for this shot
  function offPlane(w, p) {
    const mz = w.maskedZ;
    if (!p.ghost) return 0;
    if (!mz || !mz.set.has(p)) return Infinity;
    return Math.max(0, Math.abs(p.zc - mz.z) - p.zw / 2);
  }
  function maskDepth(w, z) {
    const masked = [];
    for (const p of w.parts) if (!p.ghost && (p.content ? p.gone || Math.abs(z - p.zc) > p.zw / 2 : p.gone)) { p.ghost = true; masked.push(p); }
    return masked;
  }

  // ---------- heat ----------
  // c J/(kg K), k W/(m K), melt K: where it melts, softens, or (burn) catches fire and chars
  const TH = Object.create(null);
  function TQ(ids, c, k, melt, o) { for (const id of ids.split(' ')) TH[id] = Object.assign({ c, k, melt }, o); }
  TQ('alu al5083 castal honeycomb', 900, 160, 933); TQ('ti', 520, 7, 1941);
  TQ('mild plate hsla rha ar500 fh hy80 hardplate', 470, 45, 1720); TQ('castiron', 460, 50, 1450);
  TQ('copper', 385, 400, 1358); TQ('lead', 129, 35, 600); TQ('gold', 129, 318, 1337); TQ('tungsten', 134, 170, 3500); TQ('du', 116, 27, 1405);
  TQ('glass tglass lglass bglass', 840, 1, 1000); TQ('pc', 1200, 0.2, 500); TQ('acrylic', 1470, 0.19, 440);
  TQ('plastic', 1500, 0.2, 520, { burn: true }); TQ('rubber', 2000, 0.15, 600, { burn: true });
  TQ('pine oak plywood', 1700, 0.15, 570, { burn: true }); TQ('paper cardboard', 1300, 0.06, 506, { burn: true });
  TQ('drywall', 1000, 0.2, 1400); TQ('foam', 1500, 0.03, 500, { burn: true });
  TQ('leather linen', 1500, 0.1, 530, { burn: true }); TQ('aramid aramidc', 1400, 0.04, 700, { burn: true }); TQ('uhmwpe', 1900, 0.4, 420, { burn: true });
  TQ('zylon', 1300, 0.1, 920); TQ('nextel', 1000, 0.1, 1600); TQ('cfrp', 1000, 5, 700, { burn: true }); TQ('ablator', 1200, 0.1, 3000);
  TQ('electronics', 900, 1, 500); TQ('battery', 1000, 1, 420, { burn: true });
  TQ('brick cmu', 840, 0.7, 1800); TQ('concrete rconcrete hsconcrete uhpc', 880, 1.7, 1500); TQ('granite sandstone', 790, 3, 1500); TQ('limestone', 900, 1.3, 1100);
  TQ('asphalt', 920, 0.75, 500, { burn: true }); TQ('alumina', 880, 30, 2345); TQ('sic', 750, 120, 3000); TQ('b4c', 950, 30, 2700);
  TQ('ice snow', 2100, 2.2, 273); TQ('water', 4186, 0.6, 373); TQ('gel', 3500, 0.5, 330); TQ('tissue', 3500, 0.5, 620, { burn: true }); TQ('clay', 1000, 1, 1400);
  TQ('soil gravel', 800, 0.5, 1400); TQ('sand', 830, 0.3, 1900); TQ('era era5', 1500, 0.3, 480);
  const SIGMA = 5.67e-8, T0 = 293;
  const therm = p => TH[p.mid] || { c: 900, k: 1, melt: 1500 };
  // thickness that soaks up heat: hollow contents only have thin walls
  const heatThick = p => p.fill ? Math.min(p.thick * p.fill, 0.004) : p.thick;
  // temperature rise of a part's surface under heat flux q (W/m2) for t seconds: thin parts heat right through,
  // thick ones only in a skin sqrt(alpha t) deep
  // (averaged over at least the outer millimetre: a flash that only heats the top few microns does not melt anything)
  function surfaceRise(p, q, t) {
    const th = therm(p), rho = MAT[p.mid].rho, tk = heatThick(p);
    const layer = Math.max(0.001, 2 * Math.sqrt(th.k / (rho * th.c) * t));
    if (tk < layer) return { dT: q * t / (rho * th.c * tk), thin: true };
    return { dT: q * t / (rho * th.c * layer), thin: false };
  }
  function addHeat(ctx, p, x, y, r, Tp, t, thin, src) {
    const th = therm(p), shot = ctx.world.shots, A = ctx.after;
    if (th.burn) Tp = Math.min(Tp, 1250); // it burns: flames, not a hotter surface
    const over = Tp >= th.melt;
    p.heat.push({ x, y, r, T: Tp, t, shot, melt: over && !th.burn, burn: over && !!th.burn, src: src || 'blast' });
    if (!A.hot || Tp > A.hot.T) A.hot = { T: Tp, label: p.label, part: p.i, melt: over && !th.burn, burn: over && !!th.burn };
    if (!over || p.bg || p.raw.who) return;
    const map = th.burn ? A.burned : A.melted;
    map.set(p.label, Math.max(map.get(p.label) || 0, Tp));
    if (th.burn) p.marks.push({ x, y, r: r * 0.9, t, shot, kind: 'char' });
    if (thin) p.holes.push({ x, y, r: r * (th.burn ? 0.55 : 0.7), t, shot, kind: th.burn ? 'burn' : 'melt' });
  }
  // a fireball: detonation products at about 2600 K for some milliseconds, radius about 1.5 W^(1/3) m
  function fireballHeat(ctx, e) {
    const w = ctx.world, W = e.W, cw = Math.cbrt(W);
    const hot = e.hot ? 6000 : 2600, Rf = e.rf, tf = (e.hot ? 0.006 : 0.012) * cw;
    for (const p of w.parts) {
      if (p.ghost || p.m.gas || p.spent) continue;
      const nr = polyNear(p.poly, e.x, e.y);
      if (nr.d > 2.5 * Rf) continue;
      const inside = nr.d <= Rf;
      const q = inside ? SIGMA * 0.9 * hot ** 4 + 1500 * (hot - T0) : SIGMA * 0.9 * hot ** 4 * (Rf / nr.d) ** 2;
      const r0 = surfaceRise(p, q, tf), th = therm(p);
      const Tp = Math.min(T0 + r0.dT, hot, th.burn ? 1250 : th.melt * 1.9);
      if (Tp < 450) continue;
      const r = inside ? Math.max(0.3 * Rf, Math.sqrt(Math.max(0, Rf * Rf - nr.d * nr.d))) : 0.3 * Rf * Rf / nr.d;
      addHeat(ctx, p, nr.x, nr.y, Math.min(r, 4 * Rf), Tp, e.t + tf * 0.3, r0.thin, 'blast');
    }
  }
  // a penetrator turns most of the energy it loses into heat in the wall of its channel
  function channelHeat(ctx, P, L) {
    const p = L.part;
    if (!p || p.ghost || p.m.gas || p.m.soft || p.m.kind === 'fluid' || L.end === 'vaporised') return;
    const dE = Math.max(0, L.eIn - (L.eOut != null ? L.eOut : 0));
    if (dE < 50) return;
    const th = therm(p), rho = MAT[p.mid].rho * (p.fill || 1);
    const D = L.D || P.D0, len = Math.max(L.len || 0, D * 0.5), rh = Math.max(1.6 * D, 0.002);
    const dT = 0.6 * dE / (rho * Math.PI * (rh * rh - D * D / 4) * len * th.c);
    if (dT < 120) return;
    const Tp = Math.min(T0 + dT, th.burn ? 1250 : th.melt * 1.6);
    const x1 = L.x1 != null ? L.x1 : L.x0, y1 = L.y1 != null ? L.y1 : L.y0, t1 = L.t1 != null ? L.t1 : L.t0;
    const n = len > 8 * rh ? 3 : 1;
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; addHeat(ctx, p, L.x0 + (x1 - L.x0) * f, L.y0 + (y1 - L.y0) * f, rh * 1.3, Tp, L.t0 + (t1 - L.t0) * f, false, 'hit'); }
  }
  // burning fuel: a pool fire at about 1300 K. It heats things for about a minute after the shot
  function fuelFire(ctx, f) {
    const w = ctx.world, G = w.groups[f.grp], Tf = 1300, dur = 60;
    const qf = SIGMA * 0.9 * Tf ** 4 + 30 * (Tf - T0);
    const bw = G.bbox[2] - G.bbox[0], bh = G.bbox[3] - G.bbox[1], R = Math.hypot(bw, bh) * 0.8 + 1;
    for (const p of w.parts) {
      if (p.ghost || p.m.gas || p.bg || p.spent) continue;
      const own = p.content && p.grp === G.i;
      const nr = polyNear(p.poly, f.x, f.y);
      if (!own && nr.d > R) continue;
      const q = own ? qf : qf * clamp(1 - nr.d / R, 0.12, 1);
      const r0 = surfaceRise(p, q, dur), th = therm(p);
      const Tp = Math.min(T0 + r0.dT, Tf);
      if (Tp < 450) continue;
      const c = own ? centroidOf(p.poly) : [nr.x, nr.y];
      const pr = Math.hypot(p.bbox[2] - p.bbox[0], p.bbox[3] - p.bbox[1]) / 2;
      addHeat(ctx, p, c[0], c[1], own ? pr * 1.1 : Math.min(pr, Math.max(R - nr.d, 0.3)), Tp, f.t + 0.05, own ? false : r0.thin, 'fire');
      if (own && Tp >= th.melt) { p.melted = true; ctx.after.groups[G.i] = Object.assign(ctx.after.groups[G.i] || {}, { melted: true }); }
    }
  }
  // what sets the things inside off: hits that dump enough energy into them, or a fireball/blast reaching them
  function triggerOf(ctx, G) {
    const w = ctx.world, ps = G.parts.filter(p => !p.ghost);
    if (!ps.length) return null;
    let best = null;
    const take = (t, why) => { if (!best || t < best.t) best = { t, why }; };
    for (const P of ctx.tracks) for (const L of P.layers) {
      if (!L.part || !ps.includes(L.part)) continue;
      const dE = L.eIn - (L.eOut != null ? L.eOut : 0);
      if (P.role === 'jet' || dE > (G.react.ammo ? 2500 : 1200)) take(L.t0, P.role === 'jet' ? 'jet' : 'hit');
    }
    for (const e of ctx.events) {
      if (e.type !== 'boom' || !(e.W > 0) || e.grp === G.i) continue;
      let d = Infinity, nx = 0, ny = 0;
      for (const p of ps) { const q = polyNear(p.poly, e.x, e.y); if (q.d < d) { d = q.d; nx = q.x; ny = q.y; } }
      const clear = d === 0 || clearLine(w, e.x, e.y, nx, ny);
      if (G.react.fuel && d < e.rf && clear) take(e.t, 'fireball');
      if (G.react.ammo && clear && (d < 0.5 * e.rf || mills(Math.max(d, 1e-3) / Math.cbrt(e.W)) > 2500)) take(e.t, 'blast');
    }
    return best;
  }
  function reactions(ctx) {
    const w = ctx.world;
    let n = 0;
    for (const G of w.groups || []) {
      if (!G.react || ctx.reacted.has(G.i)) continue;
      const trig = triggerOf(ctx, G);
      if (!trig) continue;
      ctx.reacted.add(G.i);
      let cx = 0, cy = 0, a = 0;
      for (const p of G.parts) { const c = centroidOf(p.poly), ar = Math.abs(areaOf(p.poly)); cx += c[0] * ar; cy += c[1] * ar; a += ar; }
      cx /= a; cy /= a;
      const info = ctx.after.groups[G.i] = Object.assign(ctx.after.groups[G.i] || {}, { why: trig.why });
      if (G.react.fuel) {
        const f = { grp: G.i, t: trig.t + 0.002, x: cx, y: cy, kg: G.react.fuel };
        ctx.fires.push(f); info.fire = true;
        ctx.events.push({ t: f.t, type: 'fire', x: cx, y: cy, grp: G.i, kg: f.kg, r: Math.hypot(G.bbox[2] - G.bbox[0], G.bbox[3] - G.bbox[1]) / 2 });
      }
      if (G.react.ammo) {
        const t = trig.t + 0.003;
        info.cooked = true;
        ctx.events.push({ t, type: 'cook', x: cx, y: cy, grp: G.i, W: G.react.ammo, label: G.label });
        detonate(ctx, cx, cy, t + 1e-4, G.react.ammo, { frags: { n: 36, g: 30, v: 1100 }, cook: true, grp: G.i });
        n++;
      }
    }
    return n;
  }
  // blasts shove the things inside: reflected impulse on the side facing the blast over their mass
  function kick(ctx, G) {
    const w = ctx.world, ps = G.parts.filter(p => offPlane(w, p) !== Infinity);
    if (!ps.length) return;
    let M = 0, cx = 0, cy = 0;
    for (const p of ps) { const c = centroidOf(p.poly), m = Math.abs(areaOf(p.poly)) * p.zw * MAT[p.mid].rho * Math.max(p.fill || 1, 0.15); M += m; cx += c[0] * m; cy += c[1] * m; }
    if (!(M > 0)) return;
    cx /= M; cy /= M;
    if (G.person) M = 75 * Math.pow(G.person.s, 3);
    const bw = G.bbox[2] - G.bbox[0], bh = G.bbox[3] - G.bbox[1], size = Math.max(bw, bh, 0.05);
    const kicks = [];
    let hits = 0, frags = 0, maxP = 0, maxP0 = 0, pW = 0, pT = 0;
    for (const e of ctx.events) {
      if (e.type !== 'boom' || !(e.W > 0) || e.grp === G.i) continue;
      let d = Infinity, nx = cx, ny = cy;
      for (const p of ps) { const q = polyNear(p.poly, e.x, e.y), dz = offPlane(w, p), dd = dz ? Math.hypot(q.d, dz) : q.d; if (dd < d) { d = dd; nx = q.x; ny = q.y; } }
      const cw = Math.cbrt(e.W), Z = Math.max(d, 0.05 * cw) / cw;
      let pk = Math.min(mills(Z), 2e6) * 1000;
      if (w.vac) pk *= 0.15;
      maxP0 = Math.max(maxP0, pk);
      // walls in the way: a few mm of sheet lets much of the push through, a real wall almost none
      if (d > 0) { const sb = solidBetween(w, e.x, e.y, nx, ny, ps); if (sb > 1e-4) pk *= 0.5 * Math.exp(-sb / 0.03); }
      if (pk > maxP) { maxP = pk; pW = e.W; pT = e.t; }
      let dx = cx - e.x, dy = cy - e.y, l = Math.hypot(dx, dy);
      if (l < 1e-6) { dx = 0; dy = 1; l = 1; }
      dx /= l; dy /= l;
      const I = 0.5 * pk * 0.0025 * cw * (1 + Math.min(Z, 10) * 0.15) * 1.6;
      const face = Math.abs(dy) * bw + Math.abs(dx) * bh;
      const dv = Math.min(I * face * G.zw / M, 300);
      if (dv < 0.05) continue;
      const side = (nx - cx) * dy - (ny - cy) * dx;
      kicks.push({ t: e.t, vx: dx * dv, vy: dy * dv, w: (side >= 0 ? 1 : -1) * dv / size * (0.4 + 0.8 * ctx.rand()) });
    }
    for (const P of ctx.tracks) for (const L of P.layers) {
      if (!L.part || !ps.includes(L.part)) continue;
      hits++; if (P.role === 'frag' || P.role === 'debris') frags++;
      const dp = (L.mIn || P.m0) * L.vIn - (L.mOut != null ? L.mOut : 0) * (L.vOut || 0);
      if (dp / M < 0.05) continue;
      const pt = P.pts.find(q => q.t >= L.t0) || P.pts[P.pts.length - 1];
      kicks.push({ t: L.t0, vx: Math.cos(pt.a) * dp / M, vy: Math.sin(pt.a) * dp / M, w: (ctx.rand() - 0.5) * dp / M / size });
    }
    let vx = 0, vy = 0;
    for (const k of kicks) { vx += k.vx; vy += k.vy; }
    let maxT = 0;
    for (const p of ps) for (const h of p.heat) if (h.shot === w.shots) maxT = Math.max(maxT, h.T);
    const info = ctx.after.groups[G.i] = Object.assign(ctx.after.groups[G.i] || {}, { i: G.i, label: G.label, hits, frags, kicks, dv: Math.hypot(vx, vy), maxP: maxP / 1000, maxP0: maxP0 / 1000, pW, pT, maxT, mass: M, cx, cy });
    // close to a big blast it does not fly off in one piece: it is torn apart (people-shaped dummies just get knocked over)
    const k0 = ps[0].m.kind, steel = k0 === 'metal' && MAT[ps[0].mid].rho > 5000;
    const shredAt = steel ? 2500e3 : k0 === 'metal' || k0 === 'composite' || k0 === 'misc' ? 700e3 : k0 === 'wood' || k0 === 'board' || k0 === 'paper' ? 300e3 : k0 === 'glass' ? 60e3 : 500e3;
    if ((maxP > shredAt || info.cooked) && !G.person && !PERSON.test(G.label)) info.shredded = true;
    if (info.dv > 60) { const k = 60 / info.dv; for (const q of kicks) { q.vx *= k; q.vy *= k; q.w *= k; } info.dv = 60; }
    if (info.dv > 2.5 || info.melted || info.shredded) for (const p of ps) p.goneNext = true;
  }
  // how much material the blasts broke loose this shot
  function rubbleMass(ctx) {
    const w = ctx.world, out = new Map();
    let kg = 0;
    for (const p of w.parts) {
      if (p.m.gas || p.bg) continue;
      for (const h of p.holes) {
        if (h.shot !== w.shots || (h.kind !== 'blast' && h.kind !== 'vapor')) continue;
        let inside = 0;
        const N = 10;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
          const x = h.x + ((i + 0.5) / N * 2 - 1) * h.r, y = h.y + ((j + 0.5) / N * 2 - 1) * h.r;
          if ((x - h.x) ** 2 + (y - h.y) ** 2 < h.r * h.r && pip(p.poly, x, y)) inside++;
        }
        const area = inside / (N * N) * 4 * h.r * h.r;
        const m = area * Math.min(2 * h.r, p.content ? p.zw : w.depth) * p.m.rho;
        if (m > 0.01) { kg += m; out.set(p.m.name, (out.get(p.m.name) || 0) + m); }
      }
    }
    return { kg, by: [...out.entries()].sort((a, b) => b[1] - a[1]) };
  }
  // ---------- what is left standing ----------
  // Parts hold each other up where they touch. When holes cut a piece off from everything that reaches the ground it
  // falls, and a big blast close by throws it: the gas and air carry about 3 km/s of momentum per kg of TNT, and a
  // piece catches the share its size takes up as seen from the blast (so a tonne going off under a tank throws the turret).
  function edgePts(p) {
    if (p._ep) return p._ep;
    const P = p.poly, n = P.length, out = [], step = perimOf(P) / Math.min(160, Math.max(24, n * 4));
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
    }
    return (p._ep = out);
  }
  // a contact is only cut where a hole goes right through the part's depth: the target is a slice of something deeper,
  // and a hole smaller than that leaves it held up in front of and behind the hole
  let DEPTH = 1;
  function inHole(p, x, y) {
    const zc = p.content ? p.zc : 0, hz = p.content ? p.zw / 2 : DEPTH / 2;
    for (const h of p.holes) { const z = h.z || 0, far = Math.max(Math.abs(zc - hz - z), Math.abs(zc + hz - z)); if ((x - h.x) ** 2 + (y - h.y) ** 2 < h.r * h.r - far * far) return true; }
    return false;
  }
  function touch1(a, b, eps, live) {
    const B = b.bbox;
    for (const q of edgePts(a)) {
      const x = q[0], y = q[1];
      if (x < B[0] - eps || x > B[2] + eps || y < B[1] - eps || y > B[3] + eps) continue;
      if (polyDist(b.poly, x, y) > eps) continue;
      if (live && (inHole(a, x, y) || inHole(b, x, y))) continue;
      return true;
    }
    return false;
  }
  function touching(a, b, eps, live) {
    const A = a.bbox, B = b.bbox;
    if (A[0] > B[2] + eps || A[2] < B[0] - eps || A[1] > B[3] + eps || A[3] < B[1] - eps) return false;
    return touch1(a, b, eps, live) || touch1(b, a, eps, live);
  }
  // share of a part not yet blown away (a piece mostly inside blast holes is rubble already, not a loose piece)
  function leftFrac(p) {
    if (!p.holes.length) return 1;
    const b = p.bbox, pts = edgePts(p).slice();
    for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { const x = b[0] + (b[2] - b[0]) * i / 6, y = b[1] + (b[3] - b[1]) * j / 6; if (pip(p.poly, x, y)) pts.push([x, y]); }
    let n = 0; for (const q of pts) if (!inHole(p, q[0], q[1])) n++;
    return n / pts.length;
  }
  function standing(w, live) {
    DEPTH = w.depth || 1;
    // maps leave small gaps between parts that sit on each other, and a drop shorter than ~1% of the scene is no fall,
    // so "touching" is within that
    const V = w.view, eps = Math.max(0.004, Math.hypot(V[2] - V[0], V[3] - V[1]) * 0.012), fy = V[1] + eps;
    const ps = w.parts.filter(p => !p.m.gas && !p.content && !(live && (p.gone || p.spent || leftFrac(p) < 0.15)));
    const up = new Set(), queue = [];
    for (const p of ps) if (p.bg || (p.bbox[1] <= fy && edgePts(p).some(q => q[1] <= fy && !(live && inHole(p, q[0], q[1]))))) { up.add(p); queue.push(p); }
    while (queue.length) {
      const a = queue.pop();
      for (const b of ps) if (!up.has(b) && touching(a, b, eps, live)) { up.add(b); queue.push(b); }
    }
    return { up, ps, eps };
  }
  // area of a part that is really its material: maps draw hollow things as a filled shape with air painted over it
  function solidArea(w, p) {
    const b = p.bbox, A = Math.abs(areaOf(p.poly)), ps = w.parts;
    let inN = 0, vis = 0;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = b[0] + (b[2] - b[0]) * (i + 0.5) / 8, y = b[1] + (b[3] - b[1]) * (j + 0.5) / 8;
      if (!pip(p.poly, x, y)) continue;
      inN++;
      let top = true;
      for (let k = ps.length - 1; k > p.i; k--) { const q = ps[k], c = q.bbox; if (q.ghost || x < c[0] || x > c[2] || y < c[1] || y > c[3]) continue; if (pip(q.poly, x, y)) { top = false; break; } }
      if (top) vis++;
    }
    return inN ? A * vis / inN : A;
  }
  function settle(ctx) {
    const w = ctx.world;
    let tCut = -1;
    for (const p of w.parts) if (!p.content && !p.bg) for (const h of p.holes) if (h.shot === w.shots) tCut = Math.max(tCut, h.t);
    if (tCut < 0) return;
    if (!w._base) w._base = standing(w, false).up;
    const now = standing(w, true), eps = now.eps;
    const loose = now.ps.filter(p => w._base.has(p) && !now.up.has(p) && !p.bg && p.m.kind !== 'fluid');
    if (!loose.length) return;
    const seen = new Set(), D = w.depth;
    for (const p0 of loose) {
      if (seen.has(p0)) continue;
      const comp = [p0], q = [p0]; seen.add(p0);
      while (q.length) { const a = q.pop(); for (const b of loose) if (!seen.has(b) && touching(a, b, eps, true)) { seen.add(b); comp.push(b); q.push(b); } }
      let M = 0, cx = 0, cy = 0, big = comp[0], bigM = 0;
      const bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of comp) {
        const c = centroidOf(p.poly), m = solidArea(w, p) * leftFrac(p) * D * p.m.rho;
        M += m; cx += c[0] * m; cy += c[1] * m; if (m > bigM) { bigM = m; big = p; }
        bb[0] = Math.min(bb[0], p.bbox[0]); bb[1] = Math.min(bb[1], p.bbox[1]); bb[2] = Math.max(bb[2], p.bbox[2]); bb[3] = Math.max(bb[3], p.bbox[3]);
      }
      if (!(M > 0)) continue;
      cx /= M; cy /= M;
      const bw = bb[2] - bb[0], bh = bb[3] - bb[1], size = Math.max(bw, bh, 0.05);
      let vx = 0, vy = 0, wz = (ctx.rand() - 0.5) * 0.8, t = tCut;
      for (const e of ctx.events) {
        if (e.type !== 'boom' || !(e.W > 0)) continue;
        let d = Infinity, nx = cx, ny = cy;
        for (const p of comp) { const n = polyNear(p.poly, e.x, e.y); if (n.d < d) { d = n.d; nx = n.x; ny = n.y; } }
        let dx = cx - e.x, dy = cy - e.y; const l = Math.hypot(dx, dy) || 1; if (l < 1e-6) { dx = 0; dy = 1; } else { dx /= l; dy /= l; }
        const r = Math.max(d, 0.05 * Math.cbrt(e.W), 0.05);
        let f = Math.min(0.5, (Math.abs(dy) * bw + Math.abs(dx) * bh) * D / (4 * Math.PI * r * r));
        if (d > 0) { const sb = solidBetween(w, e.x, e.y, nx, ny, comp); if (sb > 1e-4) f *= 0.5 * Math.exp(-sb / 0.03); }
        const dv = f * e.W * 3000 / M;
        if (dv < 0.05) continue;
        vx += dx * dv; vy += dy * dv; t = Math.max(t, e.t);
        wz += ((nx - cx) * dy - (ny - cy) * dx >= 0 ? 1 : -1) * dv / size * (0.3 + 0.5 * ctx.rand());
      }
      const sp = Math.hypot(vx, vy);
      if (sp > 120) { vx *= 120 / sp; vy *= 120 / sp; }
      if (w.vac && sp < 0.3) continue; // nothing pulls it down out there
      // contents fixed to it go with it
      const grps = [];
      for (const G of w.groups || []) {
        const gi = ctx.after.groups[G.i];
        if (gi && gi.shredded) continue;
        if (G.parts.some(c => !c.gone && comp.some(p => touching(p, c, eps, true)))) { grps.push(G.i); for (const c of G.parts) c.goneNext = true; }
      }
      for (const p of comp) p.goneNext = true;
      (ctx.after.falls || (ctx.after.falls = [])).push({ idx: comp.map(p => p.i), grps, vx, vy, w: clamp(wz, -8, 8), t, dv: Math.min(sp, 120), M,
        label: big.label + (comp.length > 1 ? ` and ${comp.length - 1} more piece${comp.length > 2 ? 's' : ''}` : '') });
      void bigM;
    }
  }
  function aftermath(ctx) {
    for (const e of ctx.events) if ((e.type === 'boom' || e.type === 'era') && e.W > 0 && e.rf) fireballHeat(ctx, e);
    for (const P of ctx.tracks) for (const L of P.layers) channelHeat(ctx, P, L);
    for (const f of ctx.fires) fuelFire(ctx, f);
    for (const G of ctx.world.groups || []) kick(ctx, G);
    for (const G of ctx.world.groups || []) if (G.person && !G.parts.every(p => p.gone)) injure(ctx, G);
    ctx.after.rubble = rubbleMass(ctx);
    settle(ctx);
  }

  let CUR = null; // projectile being flown right now
  function regionAt(w, x, y, D) {
    const ps = w.parts;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      if (p.ghost) continue;
      const b = p.bbox;
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (!pip(p.poly, x, y)) continue;
      if (p.m.gas) return { key: 'g' + p.i, part: p, mat: p.m, gas: true, f: 1, fr: 1 };
      if (p.spent) return { key: 'h' + p.i, part: p, mat: w.medium, gas: true, f: 1, fr: 1, hole: true };
      for (const h of p.holes) if ((x - h.x) ** 2 + (y - h.y) ** 2 < h.r * h.r) return { key: 'h' + p.i, part: p, mat: w.medium, gas: true, f: 1, fr: 1, hole: true };
      let f = 1, fr = 1;
      for (const c of p.cracks) if (c.shot !== w.shots && (x - c.x) ** 2 + (y - c.y) ** 2 < c.r * c.r) f = Math.min(f, c.f);
      for (const c of p.chans) {
        if (CUR && c.shot === w.shots && c.track !== CUR.id && c.role !== 'jet') continue;
        if (segDist(x, y, c.x0, c.y0, c.x1, c.y1) < c.r) {
          const k = Math.min(1, (c.r / (D / 2)) ** 2);
          f = Math.min(f, 1 - 0.95 * k); fr = Math.min(fr, 1 - 0.95 * k);
        }
      }
      return { key: 's' + p.i, part: p, mat: p.m, gas: false, f, fr };
    }
    return { key: 'bg', part: null, mat: w.medium, gas: true, f: 1, fr: 1 };
  }

  // nearest boundary along a ray (edges of every part + blast-hole circles)
  function raycast(w, x, y, dx, dy, maxT, all) {
    let best = maxT, bn = null;
    const list = all ? [] : null;
    for (const p of w.parts) {
      if (p.ghost) continue;
      const b = p.bbox;
      // slab test
      let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-12) { if (x < b[0] || x > b[2]) continue; } else {
        let a = (b[0] - x) / dx, c = (b[2] - x) / dx; if (a > c) { const s = a; a = c; c = s; }
        t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1 + 1e-12) continue;
      }
      if (Math.abs(dy) < 1e-12) { if (y < b[1] || y > b[3]) continue; } else {
        let a = (b[1] - y) / dy, c = (b[3] - y) / dy; if (a > c) { const s = a; a = c; c = s; }
        t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1 + 1e-12) continue;
      }
      for (const e of p.edges) {
        const ex = e[2] - e[0], ey = e[3] - e[1];
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-15) continue;
        const qx = e[0] - x, qy = e[1] - y;
        const t = (qx * ey - qy * ex) / den;
        if (t <= 1e-10 || t > best) continue;
        const s = (qx * dy - qy * dx) / den;
        if (s < 0 || s > 1) continue;
        if (all) list.push(t); else { best = t; bn = [e[4], e[5]]; }
      }
      for (const h of p.holes) {
        const fx = x - h.x, fy = y - h.y;
        const bq = fx * dx + fy * dy, cq = fx * fx + fy * fy - h.r * h.r;
        const disc = bq * bq - cq;
        if (disc < 0) continue;
        const sq = Math.sqrt(disc);
        for (const t of [-bq - sq, -bq + sq]) {
          if (t <= 1e-10 || t > best) continue;
          if (all) list.push(t); else { best = t; const px = x + dx * t - h.x, py = y + dy * t - h.y, l = Math.hypot(px, py) || 1; bn = [px / l, py / l]; }
        }
      }
    }
    if (all) return list.sort((a, b) => a - b);
    return bn ? { t: best, n: bn } : null;
  }

  // shear capacity of the material still ahead (until the next gas gap): [{t0, t1, tau}]
  function supportAhead(w, x, y, dx, dy, maxT, D) {
    const ts = raycast(w, x, y, dx, dy, maxT, true);
    const segs = [];
    let prev = 0;
    ts.push(maxT);
    for (const t of ts) {
      if (t - prev < 1e-9) { prev = t; continue; }
      const tm = (prev + t) / 2;
      const r = regionAt(w, x + dx * tm, y + dy * tm, D);
      if (r.gas) break;
      segs.push({ t0: prev, t1: t, tau: r.mat.tau * r.f, duct: DUCT[r.mat.kind] === 1 });
      prev = t;
      if (t >= maxT) break;
    }
    return segs;
  }
  const DUCT = { metal: 1, polymer: 1, fabric: 1, composite: 1 };
  // plugging limit of the plate(s) ahead, plus "dish": a blunt object much wider than a ductile plate
  // has to bend the whole plate before it can shear a plug out (Wen-Jones: energy ~ D^2 t rather than
  // D t^2). Dishing soaks up energy but doesn't load the nose harder, so it only slows the projectile.
  // Pointed noses petal through instead and barely dish.
  function plugParts(segs, s, P) {
    const Dn = Math.min(P.D, 1.3 * P.D0);
    let sd = 0, sb = 0, td = 0;
    for (const g of segs) {
      if (g.duct) td += g.t1 - g.t0;
      const a = Math.max(g.t0, s);
      if (g.t1 > a) { if (g.duct) sd += g.tau * (g.t1 - a); else sb += g.tau * (g.t1 - a); }
    }
    const fd = td > 0 ? Math.min(12, 1 + 0.25 * (1 - 0.7 * (P.sharp || 0)) * Math.max(0, Dn / td - 1)) : 1;
    return { plug: 4 * (sd + sb) / Dn, dish: P.jet ? 0 : 4 * sd * (fd - 1) / Dn };
  }
  function supportSum(segs, s) {
    let sum = 0;
    for (const g of segs) { const a = Math.max(g.t0, s); if (g.t1 > a) sum += g.tau * (g.t1 - a); }
    return sum;
  }

  // ---------- penetration helpers ----------
  // 1/2 rp (v-u)^2 + Yp = 1/2 rt u^2 + Rt   ->  u in [0, v]
  function tateU(v, rp, Yp, rt, Rt) {
    const c = 0.5 * rp * v * v + Yp - Rt;
    if (c <= 0) return 0;
    const disc = rp * rp * v * v - 2 * (rp - rt) * c;
    const u = 2 * c / (rp * v + Math.sqrt(Math.max(0, disc)));
    return clamp(u, 0, v);
  }
  const sizeScale = D => clamp(Math.pow(D / 0.01, -0.2), 0.45, 1.3);
  const spd0 = P => Math.hypot(P.vx, P.vy);
  const frontArea = P => P.tumbled && !P.settled ? Math.max(Math.PI * P.D * P.D / 4, P.D * Math.max(P.L, P.D) * 0.85) : Math.PI * P.D * P.D / 4 * (P.settled ? 1.3 : 1);
  const dragN = P => P.settled ? 0.5 : P.tumbled ? 0.8 : P.N;

  // Mills (1987) peak incident overpressure, kPa, Z in m/kg^(1/3)
  const mills = Z => 1772 / (Z * Z * Z) - 114 / (Z * Z) + 108 / Z;
  function overRadius(W, kPa) {
    if (W <= 0) return 0;
    let lo = 0.05, hi = 400;
    if (mills(hi) > kPa) return hi * Math.cbrt(W);
    if (mills(lo) < kPa) return 0;
    for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (mills(m) > kPa) lo = m; else hi = m; }
    return lo * Math.cbrt(W);
  }
  function breachRadius(part, W, tamped) {
    const m = part.m, lb = W * 2.2046, C = tamped ? 1.0 : 1.8;
    if (m.breachK) return Math.cbrt(lb / (m.breachK * C)) * 0.3048;
    const thick = part.thick * (part.fill || 1);
    if (m.kind === 'metal') {
      const tin = Math.max(thick / 0.0254, 0.01);
      const rin = lb / (0.75 * tin * (m.cutF || 4) * (tamped ? 0.6 : 1));
      return Math.min(rin * 0.0254, overRadius(W, 60 + 900 * thick * 1000 / 25));
    }
    if (m.kind === 'era') return 0;
    if (m.blast) return overRadius(W, m.blast.p0 + m.blast.k * thick * 1000);
    if (m.crack) return overRadius(W, 2000);
    return 0;
  }

  // ---------- projectiles ----------
  function makeProj(spec, x, y, dx, dy, v, role, t) {
    const D = spec.d, A = Math.PI * D * D / 4;
    const L = spec.L || spec.m / (spec.rho * A);
    return {
      spec, role, kind: spec.kind, x, y, vx: dx * v, vy: dy * v, t: t || 0,
      m: spec.m, m0: spec.m, D, D0: D, L, L0: L, rho: spec.rho, Yp: spec.Yp, N: spec.N || 0.3, Cd: spec.Cd == null ? 0.3 : spec.Cd,
      expand: spec.expand || 1, tumble: spec.tumble || 0, tumbleAcc: 0, tumbled: false, sharp: spec.sharp || 0,
      fuze: spec.he ? (spec.he.fuze || 'impact') : null, firstContact: null, solidPath: 0, cdepth: 0,
      jet: spec.jet || null, coh: 0, alive: true, end: null, endPart: null, pts: [], layers: [], cur: null, slatS: 0,
      v0: v, e0: keOf(spec.m, v), kE: 0,
    };
  }

  function rec(ctx, P, force) {
    const sp = Math.hypot(P.vx, P.vy);
    const last = P.pts[P.pts.length - 1];
    if (!force && last) {
      const moved = Math.hypot(P.x - last.x, P.y - last.y);
      if (moved < ctx.recStep && Math.abs(sp - last.v) < 0.02 * last.v + 1 && Math.abs(P.D - last.D) < 0.05 * last.D) return;
    }
    P.pts.push({ t: P.t, x: P.x, y: P.y, v: sp, D: P.D, L: P.L, m: P.m, tu: P.tumbled ? 1 : 0, a: Math.atan2(P.vy, P.vx) });
    const g = ctx.world.goal;
    if (g && !ctx.goalHit) {
      const E = keOf(P.m, sp);
      if (P.x > g.x && P.x < g.x + g.w && P.y > g.y && P.y < g.y + g.h && (E > (g.minE || 5) || P.role === 'jet')) {
        ctx.goalHit = { t: P.t, role: P.role, v: sp, E, x: P.x, y: P.y };
        ctx.events.push({ t: P.t, type: 'goal', x: P.x, y: P.y });
      } else if (P.role === 'main' && P.x > g.x && P.x < g.x + g.w && P.y > g.y && P.y < g.y + g.h && (!ctx.goalWeak || E > ctx.goalWeak.E)) ctx.goalWeak = { E, v: sp };
    }
  }
  function ev(ctx, P, type, extra) { ctx.events.push(Object.assign({ t: P.t, type, x: P.x, y: P.y, role: P.role, track: P.id }, extra || {})); }
  function finish(ctx, P, why, part) {
    if (!P.alive) return;
    const L = P.layers[P.layers.length - 1];
    if (why === 'consumed' && L && L.open && L.vIn > HV_PLASMA && P.role !== 'frag') why = 'vaporised';
    P.alive = false; P.end = why; P.endPart = part || (P.cur && P.cur.part) || null;
    closeLayer(P, why);
    if (why !== 'shatter') release(ctx, P, L); // a thin sheet's share rides on in the debris cloud (Whipple shield)
    airRelease(P);
    flushRelease(ctx, P);
    rec(ctx, P, true);
  }

  // ---------- hypervelocity ----------
  // TNT holds 4.2 MJ per kilo; a round passes that once 1/2 v^2 does, at 2.9 km/s. Above ~2 km/s, the energy a round
  // loses inside something solid stops going quietly into a channel and comes out as a crater, a flash and a blast.
  // The share grows smoothly with the speed it hit at: none at 2 km/s, a third at 5 km/s, all of it from 10 km/s.
  function hvFrac(v) { const x = clamp((v - HV0) / (HV1 - HV0), 0, 1); return x * x * (3 - 2 * x); }
  function release(ctx, P, L) {
    if (!L || L.rel || !L.part || P.jet || P.role === 'frag') return;
    const m = L.part.m;
    if (m.gas || m.rho < 300 || m.kind === 'fluid') return;
    const f = hvFrac(L.vIn);
    if (f <= 0) return;
    L.rel = true;
    const W = f * Math.max(0, L.eIn - (L.eOut || 0)) / TNT_J;
    if (!(W > 2e-4)) return; // under 0.2 g of TNT: a spark, nothing more
    const x1 = L.x1 != null ? L.x1 : P.x, y1 = L.y1 != null ? L.y1 : P.y;
    const len = Math.hypot(x1 - L.x0, y1 - L.y0);
    (P.rel || (P.rel = [])).push({ x: (L.x0 + x1) / 2, y: (L.y0 + y1) / 2, t: L.t1 != null ? L.t1 : P.t, W, Wa: 0, hot: L.vIn > 5000, tamped: len > 4 * L.D && len > 0.5 * Math.cbrt(W / 1600), v: L.vIn, part: L.part.i });
  }
  // energy one round let go close together (inside each other's fireball) goes off as one blast. They all go off once
  // every round of the shot has finished flying: the craters form after the rounds and their pieces arrive, so one
  // piece's crater never opens the way for its sibling.
  function flushRelease(ctx, P) {
    const R = P.rel;
    if (!R || !R.length) return;
    P.rel = null;
    const out = [];
    for (const r of R) {
      const c = out.find(c => Math.hypot(c.x - r.x, c.y - r.y) < 0.6 * Math.cbrt(c.W + r.W));
      if (c) {
        const W = c.W + r.W;
        c.x = (c.x * c.W + r.x * r.W) / W; c.y = (c.y * c.W + r.y * r.W) / W; c.W = W;
        c.Wa = (c.Wa || 0) + (r.Wa || 0);
        c.hot = c.hot || r.hot; c.tamped = c.tamped || r.tamped; c.v = Math.max(c.v, r.v); c.t = Math.min(c.t, r.t);
      } else out.push(Object.assign({}, r));
    }
    for (const c of out) {
      ev(ctx, P, 'vapor', { x: c.x, y: c.y, t: c.t, W: c.W, v: c.v });
      (ctx.relQ || (ctx.relQ = [])).push(c);
      if (P.role === 'main') { ctx.vaporW = (ctx.vaporW || 0) + c.W; ctx.airW = (ctx.airW || 0) + (c.Wa || 0); }
    }
  }
  function setOffReleases(ctx) {
    const Q = ctx.relQ;
    if (!Q || !Q.length) return;
    ctx.relQ = null;
    Q.sort((a, b) => a.t - b.t);
    for (const c of Q) detonate(ctx, c.x, c.y, c.t, c.W, { hot: c.hot, tamped: c.tamped, hv: c.v });
  }

  // Energy a round sheds to the air at hypervelocity: the air molecules hit its front so hard they turn to plasma and go
  // off. Each stretch of path records what it shed; when the round is done the stretches are merged into at most 12 blasts.
  function airShed(P, x, y, t, dE, v) {
    if (!(dE > 0) || v <= HV0 || P.jet || P.role === 'frag') return;
    (P.air || (P.air = [])).push({ x, y, t, dE, v });
  }
  function airRelease(P) {
    const S = P.air;
    if (!S || !S.length) return;
    P.air = null;
    let tot = 0;
    for (const s of S) { s.W = hvFrac(s.v) * s.dE / TNT_J; tot += s.W; }
    if (!(tot > 2e-4)) return;
    const target = tot / 12, G = [];
    let c = null;
    for (const s of S) {
      if (!c) c = { W: 0, x: 0, y: 0, t: 0, v: 0 };
      c.W += s.W; c.x += s.x * s.W; c.y += s.y * s.W; c.t += s.t * s.W; c.v = Math.max(c.v, s.v);
      if (c.W >= target && G.length < 11) { G.push(c); c = null; }
    }
    if (c && c.W > 0) { if (G.length < 12) G.push(c); else { const l = G[G.length - 1], W = l.W + c.W; l.x = (l.x * l.W + c.x) / W; l.y = (l.y * l.W + c.y) / W; l.t = (l.t * l.W + c.t) / W; l.W = W; l.v = Math.max(l.v, c.v); c = null; } }
    for (const g of G) {
      if (!(g.W > 0)) continue;
      const W = g.W, x = g.x / W, y = g.y / W, t = g.t / W;
      (P.rel || (P.rel = [])).push({ x, y, t, W, Wa: W, hot: g.v > 5000, tamped: false, v: g.v, part: -1 });
    }
  }

  function openLayer(P, reg) {
    const sp = Math.hypot(P.vx, P.vy);
    P.layers.push({ part: reg.part, label: reg.part.label, mat: reg.mat.id, vIn: sp, eIn: keOf(P.m, sp), mIn: P.m, x0: P.x, y0: P.y, t0: P.t, len: 0, open: true, D: P.D });
  }
  function closeLayer(P, why) {
    const L = P.layers[P.layers.length - 1];
    if (!L || !L.open) return;
    const sp = Math.hypot(P.vx, P.vy);
    L.open = false; L.vOut = sp; L.eOut = keOf(P.m, sp); L.mOut = P.m; L.end = why || 'exit';
    L.len = Math.hypot(P.x - L.x0, P.y - L.y0); L.t1 = P.t; L.x1 = P.x; L.y1 = P.y;
  }

  // ---------- explosions ----------
  function detonate(ctx, x, y, t, W, opts) {
    opts = opts || {};
    const w = ctx.world;
    ctx.events.push({ t, type: opts.era ? 'era' : 'boom', x, y, W, tamped: !!opts.tamped, r: overRadius(W, 100), rf: (w.medium && w.medium.id === 'vacuum' ? 0.8 : 1.5) * Math.cbrt(W), hot: !!opts.hot, cook: !!opts.cook, grp: opts.grp, hv: opts.hv || 0 });
    const vac = w.medium && w.medium.id === 'vacuum';
    if (!opts.noHoles) for (const p of w.parts) {
      if (p.m.gas || p.spent) continue;
      const dz = offPlane(w, p);
      if (dz === Infinity) continue;
      if (opts.era && !p.m.blast) continue;
      if (opts.heat && !(p.m.blast || (p.m.kind === 'metal' && p.thick < 0.006))) continue;
      let r = breachRadius(p, W, opts.tamped);
      if (vac) r = Math.min(r, 0.6 * Math.cbrt(W));
      if (r <= dz) continue;
      const d = polyDist(p.poly, x, y);
      if (Math.sqrt(r * r - dz * dz) > d) p.holes.push({ x, y, r, t, shot: w.shots, kind: opts.hot ? 'vapor' : 'blast', W });
    }
    // goal: inside it, or high overpressure with a clear line
    const g = w.goal;
    if (g && !ctx.goalHit && !opts.era) {
      const gx = clamp(x, g.x, g.x + g.w), gy = clamp(y, g.y, g.y + g.h);
      const d = Math.hypot(gx - x, gy - y);
      const inside = d === 0;
      const p = d > 0 ? mills(d / Math.cbrt(W)) : Infinity;
      if (inside || (!vac && p > 120 && clearLine(w, x, y, gx, gy))) {
        ctx.goalHit = { t, role: 'blast', v: 0, E: 0, x: gx, y: gy, blast: Math.round(Math.min(p, 99999)), cook: !!opts.cook };
        ctx.events.push({ t, type: 'goal', x: gx, y: gy });
      }
    }
    // fragments
    const f = opts.frags;
    if (f && f.n) {
      const R = ctx.rand;
      const m = f.g / 1000, d = Math.cbrt(m / 7850) * 1.05;
      const spec = { m, d, rho: 7850, Yp: 1.4e9, N: 0.6, Cd: 1.0, kind: 'frag', L: d, tumble: 0 };
      const base = opts.dir != null ? opts.dir : null;
      for (let i = 0; i < f.n; i++) {
        let a = (i + R() * 0.8) / f.n * Math.PI * 2;
        if (base != null && i < f.n * 0.4) a = base + (R() - 0.5) * 0.9;
        const v = f.v * (0.75 + R() * 0.5);
        const P = makeProj(spec, x + Math.cos(a) * 1e-3, y + Math.sin(a) * 1e-3, Math.cos(a), Math.sin(a), v, 'frag', t);
        ctx.queue.push(P);
      }
    }
  }
  // metres of solid (stronger than 20 MPa) on the straight line between two points
  function solidBetween(w, x0, y0, x1, y1, skip) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1e-6) return 0;
    const dx = (x1 - x0) / L, dy = (y1 - y0) / L;
    const ts = raycast(w, x0, y0, dx, dy, L, true);
    ts.unshift(0); ts.push(L);
    let solid = 0;
    for (let i = 0; i + 1 < ts.length; i++) {
      const a = ts[i], b = ts[i + 1];
      if (b - a < 1e-9) continue;
      const r = regionAt(w, x0 + dx * (a + b) / 2, y0 + dy * (a + b) / 2, 0.01);
      if (!r.gas && r.mat.Rt > 20 * MPA && !(skip && r.part && skip.includes(r.part))) solid += b - a;
    }
    return solid;
  }
  function clearLine(w, x0, y0, x1, y1) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1e-6) return true;
    const dx = (x1 - x0) / L, dy = (y1 - y0) / L;
    const ts = raycast(w, x0, y0, dx, dy, L, true);
    ts.unshift(0); ts.push(L);
    let solid = 0;
    for (let i = 0; i + 1 < ts.length; i++) {
      const a = ts[i], b = ts[i + 1];
      if (b - a < 1e-9) continue;
      const px = x0 + dx * (a + b) / 2, py = y0 + dy * (a + b) / 2;
      let r = regionAt(w, px, py, 0.01);
      if (r.hole && r.part && !r.part.m.gas && !r.part.holes.some(h => h.r >= 0.01 && (px - h.x) ** 2 + (py - h.y) ** 2 < h.r * h.r)) r = { gas: false, mat: r.part.m };
      if (!r.gas && r.mat.Rt > 20 * MPA) solid += b - a;
    }
    return solid < 0.004;
  }

  function detonateHE(ctx, P, inSolid) {
    const he = P.spec.he;
    ev(ctx, P, 'detonate', { W: he.kg });
    finish(ctx, P, 'detonated');
    detonate(ctx, P.x, P.y, P.t, he.kg, { tamped: inSolid, frags: he.frags ? { n: he.frags, g: he.fragG || 6, v: he.fragV || 1500 } : null, dir: Math.atan2(P.vy, P.vx) });
  }

  function detonateHEAT(ctx, P, reg) {
    const h = P.spec.heat;
    const sp = Math.hypot(P.vx, P.vy), dx = P.vx / sp, dy = P.vy / sp;
    ev(ctx, P, 'heat');
    finish(ctx, P, 'detonated');
    if (h.tandem && reg.mat.era && !reg.part.spent) {
      reg.part.spent = { t: P.t, shot: ctx.world.shots };
      ctx.events.push({ t: P.t, type: 'era', x: P.x, y: P.y, W: reg.mat.era.kg, precursor: true });
      detonate(ctx, P.x, P.y, P.t, reg.mat.era.kg, { era: true });
    }
    if (h.kg) detonate(ctx, P.x, P.y, P.t + 1e-5, h.kg * 0.35, { heat: true });
    const so = h.standoff;
    const jspec = { kind: 'jet', m: 0, d: h.jd, rho: 8900, Yp: 0, N: 0.5, Cd: 0, L: h.jetL, jet: { vtip: h.vtip, vtail: h.vtail, L0: h.jetL, cd: h.cd } };
    jspec.m = 8900 * Math.PI * h.jd * h.jd / 4 * h.jetL;
    const J = makeProj(jspec, P.x - dx * so, P.y - dy * so, dx, dy, h.vtip, 'jet', P.t);
    J.primary = true;
    ctx.queue.unshift(J);
  }

  function triggerERA(ctx, P, reg) {
    const part = reg.part, e = reg.mat.era;
    part.spent = { t: P.t, shot: ctx.world.shots };
    ev(ctx, P, 'era', { W: e.kg });
    detonate(ctx, P.x, P.y, P.t, e.kg, { era: true });
    if (P.jet) { P.L *= (1 - e.heat); P.m = P.rho * Math.PI * P.D * P.D / 4 * P.L; }
    else {
      P.L *= (1 - e.ke); P.m *= (1 - e.ke);
      const a = Math.atan2(P.vy, P.vx) + 0.035, sp = Math.hypot(P.vx, P.vy);
      P.vx = Math.cos(a) * sp; P.vy = Math.sin(a) * sp;
    }
  }

  // ---------- region transitions ----------
  function computeSolid(ctx, P, reg) {
    const sp = Math.hypot(P.vx, P.vy), dx = P.vx / sp, dy = P.vy / sp;
    const w = ctx.world;
    const hit = raycast(w, P.x, P.y, dx, dy, 1e6);
    const capT = Math.max(10 * P.D, 0.02);
    const support = supportAhead(w, P.x, P.y, dx, dy, capT, P.D);
    P.cur = { part: reg.part, s: 0, nextB: hit ? hit.t : 1e6, support, capT, supS: 0, capped: support.length > 0 && support[support.length - 1].t1 >= capT - 1e-9 };
  }

  function contactSigma(P, reg, sp, support) {
    const sc = sizeScale(P.D);
    let Rt = reg.mat.Rt * reg.f * sc;
    if (reg.mat.fabric && P.sharp) Rt *= 1 - P.sharp * (1 - reg.mat.fabric.sharp);
    if (reg.mat.crater) Rt *= 0.5;
    const pp = plugParts(support, 0, P);
    const RtE = Math.min(Rt, pp.plug), dish = Math.min(pp.dish, Math.max(0, Rt - RtE));
    const rt = reg.mat.rho * reg.fr;
    const N = dragN(P);
    const sigR = RtE + N * rt * sp * sp;
    const Yp = reg.mat.capYp ? Math.min(P.Yp, reg.mat.capYp) : P.Yp;
    if (Yp >= sigR) return { sigma: sigR, rigid: true, dish };
    const u = tateU(sp, P.rho, Yp, rt, RtE);
    return { sigma: u > 0 ? RtE + 0.5 * rt * u * u : 0.5 * P.rho * sp * sp + Yp, rigid: false, u, dish };
  }

  function tryRicochet(ctx, P, reg, n) {
    const sp = Math.hypot(P.vx, P.vy), dx = P.vx / sp, dy = P.vy / sp;
    const cosT = -(dx * n[0] + dy * n[1]);
    if (cosT > 0.996 || cosT <= 0) return false;
    const w = ctx.world;
    const capT = Math.max(10 * P.D, 0.02);
    const support = supportAhead(w, P.x, P.y, dx, dy, capT, P.D);
    const c = contactSigma(P, reg, sp, support);
    const A = frontArea(P);
    const thin = support.length && support[support.length - 1].t1 < capT - 1e-9;
    const bite = thin ? Math.min(P.D, Math.max(1e-5, support[support.length - 1].t1 * cosT)) : P.D;
    const X = (c.sigma + c.dish) * A * bite / (P.m * sp * sp);
    if (cosT * cosT >= X) return false;
    // bounce: keep most of the sliding speed, lose the normal one
    const vn = cosT * sp;
    const tx = P.vx + vn * n[0], ty = P.vy + vn * n[1];
    const mu = 0.12 + 0.3 * Math.min(1, X);
    const e = 0.12;
    const hard = c.sigma > P.Yp;
    if (hard && !P.jet) {
      const loss = clamp(0.6 * cosT * (1 - P.Yp / c.sigma), 0, 0.7);
      P.m *= 1 - loss; P.L *= 1 - loss;
      P.D = Math.min(P.D * (1 + 0.5 * cosT), P.D0 * Math.max(P.expand, 1.4));
      if (P.L > 1.5 * P.D || P.spec.kind === 'bullet') P.tumbled = true;
    }
    P.vx = tx * (1 - mu) + n[0] * vn * e;
    P.vy = ty * (1 - mu) + n[1] * vn * e;
    P.x -= dx * EPS * 3; P.y -= dy * EPS * 3;
    P.x += n[0] * EPS * 2; P.y += n[1] * EPS * 2;
    const deg = Math.round(Math.acos(clamp(cosT, -1, 1)) * 180 / Math.PI);
    ev(ctx, P, 'ricochet', { mat: reg.mat.id, part: reg.part.i, deg, splat: hard });
    reg.part.marks.push({ x: P.x, y: P.y, r: P.D0 * 0.9, t: P.t, shot: w.shots, kind: 'scuff' });
    if (reg.mat.crack) reg.part.cracks.push({ x: P.x, y: P.y, r: Math.min(reg.mat.crack.r * P.D0, reg.mat.crack.r > 100 ? 9 : 2), f: reg.mat.crack.f, t: P.t, shot: w.shots });
    P.ricochets = (P.ricochets || 0) + 1;
    return true;
  }

  function onExit(ctx, P, from) {
    const w = ctx.world, L = P.layers[P.layers.length - 1];
    const sp = Math.hypot(P.vx, P.vy);
    const lost = L ? 1 - P.m / L.mIn : 0;
    // channel left behind
    if (L) addChannel(ctx, P, L, true);
    // glass and brittle panes kick the projectile off line a little
    if (from.mat.kind === 'glass' && !P.jet) {
      const a = Math.atan2(P.vy, P.vx) + (ctx.rand() - 0.5) * 0.05;
      P.vx = Math.cos(a) * sp; P.vy = Math.sin(a) * sp;
    }
    // hypervelocity break-up (Whipple-shield effect) and bullet break-up
    // a long-rod penetrator does not shatter like that: it loses its nose and keeps going until it is worn short
    if (!P.jet && P.role !== 'debris' && sp > 2600 && lost > 0.03 && L && L.len < 4 * P.D0 && P.m > 1e-5 && !(P.kind === 'rod' && P.L >= 4 * Math.max(P.D, P.D0))) {
      splitInto(ctx, P, 10, 0.5, 'shatter', 0.4);
      return;
    }
    if (P.spec.kind === 'bullet' && P.role !== 'debris' && lost > 0.35 && sp > 150 && P.m > 1e-4) splitInto(ctx, P, 3, 0.14, 'breakup');
  }

  function splitInto(ctx, P, n, spread, why, keep) {
    const sp = Math.hypot(P.vx, P.vy), a0 = Math.atan2(P.vy, P.vx);
    ev(ctx, P, why, { n });
    const parts = n;
    for (let i = 0; i < parts; i++) {
      const a = a0 + (parts === 1 ? 0 : (i / (parts - 1) - 0.5) * 2 * spread) + (ctx.rand() - 0.5) * spread * 0.3;
      const m = P.m * (keep || 1) / parts;
      const d = Math.cbrt(m * 6 / (Math.PI * P.rho));
      const spec = { m, d, rho: P.rho, Yp: Math.max(P.Yp, 0.2e9), N: 0.6, Cd: 1.0, kind: 'debris', L: d };
      const Q = makeProj(spec, P.x, P.y, Math.cos(a), Math.sin(a), sp * (0.85 + ctx.rand() * 0.12), 'debris', P.t);
      Q.parentRole = P.role;
      ctx.queue.push(Q);
    }
    finish(ctx, P, why);
  }

  function addChannel(ctx, P, L, done) {
    const part = L.part, len = Math.hypot(P.x - L.x0, P.y - L.y0);
    if (!part || len < 1e-7) return;
    const r = Math.max(L.D, P.D) / 2 * (P.jet ? 2.2 : part.m.kind === 'fabric' || part.m.soft ? 0.7 : 1.05);
    part.chans.push({ x0: L.x0, y0: L.y0, x1: P.x, y1: P.y, r, t0: L.t0, t1: P.t, shot: ctx.world.shots, role: P.role, track: P.id });
    const m = part.m;
    if (m.crater && P.role !== 'debris') {
      part.marks.push({ x: L.x0, y: L.y0, r: Math.min(P.D0 * m.crater * 1.4, 0.35 * part.thick + P.D0), t: L.t0, shot: ctx.world.shots, kind: 'crater' });
      if (done) part.marks.push({ x: P.x, y: P.y, r: Math.min(P.D0 * m.crater * 2.2, 0.4 * part.thick + P.D0), t: P.t, shot: ctx.world.shots, kind: 'scab' });
    }
  }

  function transition(ctx, P, from, to, hit) {
    const w = ctx.world;
    // leaving a solid
    if (!from.gas) {
      closeLayer(P, 'exit');
      onExit(ctx, P, from);
      if (!P.alive) return to;
      release(ctx, P, P.layers[P.layers.length - 1]);
    }
    if (to.gas) {
      P.cur = null;
      if (!from.gas) P.cdepth = 0;
      if (to.mat.slat) P.slatS = 0;
      // void-sensing fuze: detonate on breaking into a void after real penetration
      if (P.fuze === 'void' && P.solidPath > (P.spec.he.voidMin || 0.5)) { detonateHE(ctx, P, false); }
      return to;
    }
    const sp = Math.hypot(P.vx, P.vy), dx = P.vx / sp, dy = P.vy / sp;
    let n = hit ? hit.n : [-dx, -dy];
    if (n[0] * dx + n[1] * dy > 0) n = [-n[0], -n[1]];
    const weak = from.gas || (from.mat.Rt * from.f < 0.2 * to.mat.Rt * to.f);
    // thin sheets (thinner than the projectile is wide) keep the Whipple-shield behaviour: it shatters going through
    // warheads
    if (P.kind === 'heat' && to.mat.rho >= 300) { detonateHEAT(ctx, P, to); return to; }
    if (P.fuze === 'impact' && to.mat.rho >= 300) { detonateHE(ctx, P, false); return to; }
    if (P.fuze && P.firstContact == null && to.mat.rho >= 300) P.firstContact = P.t;
    // reactive armour
    if (to.mat.era && !to.part.spent && (P.jet || (sp > 900 && P.m > 0.08) || P.m > 2)) {
      ev(ctx, P, 'impact', { mat: to.mat.id, part: to.part.i, v: sp });
      triggerERA(ctx, P, to);
      return regionAt(w, P.x, P.y, P.D);
    }
    if (weak && !P.jet && tryRicochet(ctx, P, to, n)) return regionAt(w, P.x, P.y, P.D);
    ev(ctx, P, 'impact', { mat: to.mat.id, part: to.part.i, v: sp, cos: -(dx * n[0] + dy * n[1]), nx: n[0], ny: n[1] });
    if (to.mat.crack && !P.jet && P.role !== 'debris') {
      const cr = to.mat.crack;
      to.part.cracks.push({ x: P.x, y: P.y, r: cr.r > 100 ? 9 : clamp(cr.r * P.D, 0.004, 0.25), f: cr.f, t: P.t, shot: w.shots, seed: Math.floor(ctx.rand() * 1e6) });
    }
    openLayer(P, to);
    computeSolid(ctx, P, to);
    return to;
  }

  // ---------- the flight loop ----------
  function fly(ctx, P) {
    const w = ctx.world;
    CUR = P;
    const V = ctx.bounds;
    let reg = regionAt(w, P.x, P.y, P.D);
    if (!reg.gas) { openLayer(P, reg); computeSolid(ctx, P, reg); }
    rec(ctx, P, true);
    let steps = 0;
    while (P.alive) {
      if (++steps > 60000) { finish(ctx, P, 'timeout'); break; }
      let sp = Math.hypot(P.vx, P.vy);
      if (P.jet) {
        const j = P.jet;
        sp = j.vtail + (j.vtip - j.vtail) * clamp(P.L / j.L0, 0, 1);
        if (sp < 1000 || P.L < 0.01 * j.L0) { finish(ctx, P, 'spent'); ev(ctx, P, 'jetEnd'); break; }
      }
      if (sp < 0.5) { finish(ctx, P, 'stopped'); ev(ctx, P, 'stop'); break; }
      const dx = P.vx / Math.hypot(P.vx, P.vy), dy = P.vy / Math.hypot(P.vx, P.vy);

      if (reg.gas) {
        const hit = raycast(w, P.x, P.y, dx, dy, ctx.airStep);
        const ds = hit ? hit.t + EPS : ctx.airStep;
        let sp2 = sp;
        const rhoA = reg.mat.rho;
        if (rhoA > 0 && !P.jet) {
          const k = 0.5 * rhoA * P.Cd * frontArea(P) / P.m;
          sp2 = sp >= REL_V ? dragRel(P.m, sp, k, ds).v : sp * Math.exp(-k * ds);
          if (sp > HV0) airShed(P, P.x + dx * ds / 2, P.y + dy * ds / 2, P.t + ds / 2 / Math.max((sp + sp2) / 2, 1e-6), keOf(P.m, sp) - keOf(P.m, sp2), sp);
        }
        const dt = ds / Math.max((sp + sp2) / 2, 1e-6);
        P.x += dx * ds; P.y += dy * ds; P.t += dt;
        P.vx = dx * sp2; P.vy = dy * sp2 - (ctx.gravity && !P.jet ? G * dt : 0);
        if (P.jet) {
          P.coh += ds;
          const c = P.jet.cd;
          if (P.coh > 7 * c) { P.L *= Math.exp(-ds / (14 * c)); }
        }
        if (reg.mat.slat && P.kind === 'heat') {
          P.slatS += ds;
          if (P.slatS > 0.05 && P.D > reg.part.gap) { ev(ctx, P, 'caught'); finish(ctx, P, 'caught', reg.part); break; }
        }
        if (P.fuze === 'delay' && P.firstContact != null && P.t - P.firstContact >= P.spec.he.delay) { detonateHE(ctx, P, false); break; }
        if (P.x < V[0] || P.x > V[2] || P.y < V[1] || P.y > V[3]) { finish(ctx, P, 'flew'); break; }
        const nr = regionAt(w, P.x, P.y, P.D);
        if (nr.key !== reg.key) reg = transition(ctx, P, reg, nr, hit);
        if (P.alive) rec(ctx, P);
        continue;
      }

      // ---- inside a solid ----
      if (!P.cur) { openLayer(P, reg); computeSolid(ctx, P, reg); if (!P.cur) { finish(ctx, P, 'stopped'); break; } }
      const S = P.cur;
      const mat = reg.mat;
      if (S.s - (S.fChk || 0) > Math.max(P.D, 0.01)) {
        S.fChk = S.s;
        const r2 = regionAt(w, P.x, P.y, P.D);
        if (!r2.gas && r2.part === reg.part) { reg.f = r2.f; reg.fr = r2.fr; }
      }
      const sc = sizeScale(P.D);
      let Rt = mat.Rt * reg.f * sc;
      const rt = mat.rho * reg.fr;
      if (mat.fabric && P.sharp) Rt *= 1 - P.sharp * (1 - mat.fabric.sharp);
      if (mat.crater) Rt *= clamp(P.cdepth / (mat.crater * P.D), 0.25, 1);
      if (S.capped && S.s - S.supS > S.capT * 0.4) {
        const sup = supportAhead(w, P.x, P.y, dx, dy, S.capT, P.D);
        for (const g of sup) { g.t0 += S.s; g.t1 += S.s; }
        S.support = sup; S.supS = S.s; S.capped = sup.length > 0 && sup[sup.length - 1].t1 >= S.s + S.capT - 1e-9;
      }
      const pp = plugParts(S.support, S.s, P);
      const RtE = Math.min(Rt, pp.plug), dish = Math.min(pp.dish, Math.max(0, Rt - RtE));
      const A = frontArea(P);
      const N = dragN(P);
      let u, erode = 0, acc;
      const Yp = mat.capYp ? Math.min(P.Yp, mat.capYp) : P.Yp;
      if (P.jet) {
        u = tateU(sp, P.rho, 0, rt, RtE); erode = sp - u; acc = 0;
      } else {
        const sigR = RtE + N * rt * sp * sp;
        if (Yp >= sigR) { u = sp; acc = sigR * A / P.m; }
        else { u = tateU(sp, P.rho, Yp, rt, RtE); erode = sp - u; acc = Yp * A / P.m; }
        acc += dish * A / P.m;
      }
      let dt = Infinity;
      const remainB = S.nextB - S.s;
      if (u > 1e-6) dt = Math.min(dt, (remainB + EPS) / u, 0.3 * P.D / u);
      if (acc > 0) dt = Math.min(dt, 0.04 * sp / acc);
      if (erode > 0) dt = Math.min(dt, 0.04 * P.L / erode);
      if (!isFinite(dt)) dt = 1e-6;
      dt = Math.max(dt, Math.min(1e-11, 1e-3 * P.D / Math.max(u, sp, 1))); // floor shrinks only at absurd speeds
      const ds = u * dt;
      P.x += dx * ds; P.y += dy * ds; P.t += dt;
      S.s += ds; P.cdepth += ds; P.solidPath += ds;
      let nsp = sp - acc * dt;
      if (erode > 0) {
        const dl = erode * dt;
        if (P.jet) { P.L = Math.max(0, P.L - dl); P.m = P.rho * Math.PI * P.D * P.D / 4 * P.L; }
        else if (P.expand > 1 && !P.tumbled && P.D < P.D0 * P.expand - 1e-12) {
          const nL = Math.max(P.L - dl, 1e-7);
          let nD = P.D * Math.sqrt(P.L / nL);
          const Dm = P.D0 * P.expand;
          if (nD > Dm) { nD = Dm; P.m = P.rho * Math.PI * nD * nD / 4 * nL; }
          if (nD >= Dm - 1e-12 && !P.hardened) { P.hardened = true; P.Yp *= 4; }
          P.L = nL; P.D = nD;
        } else {
          P.L = Math.max(0, P.L - dl);
          P.m = P.tumbled ? P.m * (P.L / Math.max(P.L + dl, 1e-12)) : P.rho * Math.PI * P.D * P.D / 4 * P.L;
        }
      }
      if (P.jet) nsp = P.jet.vtail + (P.jet.vtip - P.jet.vtail) * clamp(P.L / P.jet.L0, 0, 1);
      // spin-stabilised bullets yaw and tumble in soft stuff
      if (P.tumbled && !P.settled && P.role !== 'debris' && (mat.soft || mat.kind === 'fluid')) {
        P.tumbleS = (P.tumbleS || 0) + ds / P.D0 * Math.min(1.6, mat.rho / 1000);
        if (P.tumbleS > 14 && P.spec.kind === 'bullet') P.settled = true;
      }
      if (!P.tumbled && !P.jet && P.role !== 'debris' && mat.kind === 'soil') {
        P.soilAcc = (P.soilAcc || 0) + ds / P.D0 * Math.min(1, mat.rho / 1700);
        if (P.soilAcc > 70) { P.tumbled = true; ev(ctx, P, 'tumble', { mat: mat.id }); }
      }
      if (P.tumble && !P.tumbled && (mat.soft || mat.kind === 'fluid')) {
        P.tumbleAcc += ds / P.D0 * Math.min(1.6, mat.rho / 1000);
        if (P.tumbleAcc > P.tumble) {
          P.tumbled = true; ev(ctx, P, 'tumble', { mat: mat.id });
          if (P.spec.fragV && P.role === 'main' && (P.layers.length ? P.layers[P.layers.length - 1].vIn : spd0(P)) > P.spec.fragV) { closeLayer(P, 'exit'); const L = P.layers[P.layers.length - 1]; if (L) addChannel(ctx, P, L, false); splitInto(ctx, P, 4, 0.35, 'breakup'); break; }
        }
      }
      const spd = Math.max(nsp, 0);
      P.vx = dx * spd; P.vy = dy * spd;
      if (P.fuze === 'delay' && P.firstContact != null && P.t - P.firstContact >= P.spec.he.delay) { detonateHE(ctx, P, true); break; }
      if (!P.jet && (P.m < 0.015 * P.m0 || P.L < 0.02 * P.D0)) {
        ev(ctx, P, 'consumed', { mat: mat.id, part: reg.part.i });
        addChannel(ctx, P, P.layers[P.layers.length - 1], false);
        finish(ctx, P, 'consumed', reg.part); break;
      }
      if (P.jet && (P.L < 0.01 * P.jet.L0 || nsp < 1000)) {
        addChannel(ctx, P, P.layers[P.layers.length - 1], false);
        ev(ctx, P, 'jetEnd'); finish(ctx, P, 'spent', reg.part); break;
      }
      if (spd < 0.5) {
        addChannel(ctx, P, P.layers[P.layers.length - 1], false);
        if (P.fuze === 'delay' || P.fuze === 'void') { detonateHE(ctx, P, true); break; }
        ev(ctx, P, 'stop', { mat: mat.id, part: reg.part.i });
        finish(ctx, P, 'stopped', reg.part); break;
      }
      if (S.s >= S.nextB - 1e-12) {
        const nr = regionAt(w, P.x, P.y, P.D);
        if (nr.key !== reg.key) {
          const hit = { t: 0, n: null };
          // boundary normal: find the edge we just crossed
          const back = raycast(w, P.x - dx * 4 * EPS, P.y - dy * 4 * EPS, dx, dy, 8 * EPS);
          hit.n = back ? back.n : null;
          reg = transition(ctx, P, reg, nr, hit.n ? hit : null);
          if (P.alive && !reg.gas && P.cur == null) computeSolid(ctx, P, reg);
        } else {
          // crossed an edge of a part underneath: keep going, refresh the next boundary
          const nb = raycast(w, P.x, P.y, dx, dy, 1e6);
          S.nextB = S.s + (nb ? nb.t : 1e6);
        }
      }
      if (P.alive) rec(ctx, P);
    }
  }

  // ---------- approach flight (shooter -> aim point) ----------
  function approach(ammo, aimAngleDeg, range, vacuum) {
    const a = aimAngleDeg * Math.PI / 180;
    const dx = Math.cos(a), dy = Math.sin(a);
    if (ammo.fixed || !range || range <= 0) return { v: ammo.v, dir: [dx, dy], t: 0, elev: 0, ok: true };
    const k = vacuum ? 0 : 0.5 * 1.225 * (ammo.Cd || 0.3) * Math.PI * ammo.d * ammo.d / 4 / ammo.m;
    if (!vacuum && ammo.v >= REL_V) {
      // too fast for gravity to matter: a straight run with relativistic drag, remembering where the energy was shed
      const N = 600, ds = range / N, air = [];
      let v = ammo.v, t = 0;
      for (let i = 0; i < N; i++) {
        const r = dragRel(ammo.m, v, k, ds);
        air.push({ al: (i + 0.5) * ds, dE: r.dE, v });
        t += ds / Math.max((v + r.v) / 2, 1e-6); v = r.v;
      }
      return { v, dir: [dx, dy], t, elev: 0, ok: true, air };
    }
    const g = vacuum ? 0 : G;
    const nx = -dy, ny = dx;
    function shoot(e) {
      const la = a + e;
      let vx = Math.cos(la) * ammo.v, vy = Math.sin(la) * ammo.v, x = 0, y = 0, t = 0;
      let dt = Math.max(range / ammo.v / 400, 1e-5);
      if (k * ammo.v * dt > 0.02) dt = 0.02 / (k * ammo.v);
      for (let i = 0; i < 40000; i++) {
        const sp = Math.hypot(vx, vy);
        const ax = -k * sp * vx, ay = -k * sp * vy - g;
        const hx = vx + ax * dt / 2, hy = vy + ay * dt / 2, hs = Math.hypot(hx, hy);
        vx += (-k * hs * hx) * dt; vy += (-k * hs * hy - g) * dt;
        x += hx * dt; y += hy * dt; t += dt;
        const along = x * dx + y * dy;
        if (along >= range) return { off: x * nx + y * ny, vx, vy, t };
        if (sp < 1 || along < -1) return null;
      }
      return null;
    }
    let lo = -0.3, hi = 0.9, best = null;
    const f0 = shoot(0);
    if (f0 && Math.abs(f0.off) < 1e-4) best = f0;
    else {
      // find a bracket
      let ok = false, prev = shoot(lo), pe = lo;
      for (let e = lo + 0.02; e <= hi; e += 0.02) {
        const r = shoot(e);
        if (prev && r && Math.sign(prev.off) !== Math.sign(r.off)) { lo = pe; hi = e; ok = true; break; }
        prev = r; pe = e;
      }
      if (!ok) {
        // out of reach: lob at the best angle and report short
        let far = null;
        for (let e = -0.3; e < 1.2; e += 0.05) { const r = shoot(e); if (r && (!far || r.off > far.off)) far = r; }
        const fv = far || { vx: dx * ammo.v * 0.2, vy: dy * ammo.v * 0.2, t: 0 };
        const s = Math.hypot(fv.vx, fv.vy);
        return { v: s, dir: [fv.vx / s, fv.vy / s], t: fv.t, elev: 0, ok: false };
      }
      let rl = shoot(lo);
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2, r = shoot(m);
        if (!r) { hi = m; continue; }
        if (Math.sign(r.off) === Math.sign(rl.off)) { lo = m; rl = r; } else hi = m;
        best = r;
        if (Math.abs(r.off) < 1e-4) break;
      }
      best = best || rl;
    }
    const s = Math.hypot(best.vx, best.vy);
    return { v: s, dir: [best.vx / s, best.vy / s], t: best.t, elev: (lo + hi) / 2 * 180 / Math.PI, ok: true };
  }

  // ---------- fire a shot ----------
  function fire(w, ammo, o) {
    w.shots++;
    const masked = maskDepth(w, o.z || 0);
    w.maskedZ = { set: new Set(masked.filter(p => !p.gone)), z: o.z || 0 };
    try { return fireIn(w, ammo, o); }
    finally {
      w.maskedZ = null;
      for (const p of masked) p.ghost = false;
      for (const p of w.parts) if (p.goneNext) { p.gone = true; delete p.goneNext; }
    }
  }
  function fireIn(w, ammo, o) {
    const V = w.view, vw = V[2] - V[0], vh = V[3] - V[1];
    const pad = Math.max(vw, vh) * 0.6;
    const ctx = {
      world: w, ammo, events: [], tracks: [], queue: [], goalHit: null, fires: [], reacted: new Set(),
      after: { hot: null, melted: new Map(), burned: new Map(), groups: {}, rubble: null },
      rand: rng(`${w.def.id}|${ammo.id}|${o.x.toFixed(4)}|${o.y.toFixed(4)}|${o.angle}|${w.shots}`),
      bounds: [V[0] - pad, V[1] - pad, V[2] + pad, V[3] + pad],
      airStep: Math.max(vw, vh) / 90, recStep: Math.max(vw, vh) / 700, gravity: !w.vac,
    };
    const ap = approach(ammo, o.angle, o.range, w.vac);
    const dx = ap.dir[0], dy = ap.dir[1];
    // start where the line of fire enters the view (a little outside)
    const ex = V[0] - vw * 0.04, ey = V[1] - vh * 0.04, fx = V[2] + vw * 0.04, fy = V[3] + vh * 0.04;
    let tBack = Infinity;
    const bx = -dx, by = -dy;
    if (bx < -1e-12) tBack = Math.min(tBack, (ex - o.x) / bx); else if (bx > 1e-12) tBack = Math.min(tBack, (fx - o.x) / bx);
    if (by < -1e-12) tBack = Math.min(tBack, (ey - o.y) / by); else if (by > 1e-12) tBack = Math.min(tBack, (fy - o.y) / by);
    if (!isFinite(tBack) || tBack < 0) tBack = 0;
    const sx = o.x + bx * tBack, sy = o.y + by * tBack;
    const startV = ap.v;
    let main = null;
    if (ammo.pellets) {
      const pl = ammo.pellets, R = ctx.rand;
      const spec = { kind: pl.kind || 'bullet', m: pl.g / 1000, d: pl.mm / 1000, rho: pl.rho || 11340, Yp: (pl.Yp || 150) * MPA, N: pl.N || 0.45, Cd: pl.Lmm ? 0.9 : 0.47, expand: pl.expand || 1.6, sharp: pl.sharp || 0, tumble: pl.tumble || 0, L: pl.Lmm ? pl.Lmm / 1000 : pl.mm / 1000 * 0.67 };
      const spreadR = Math.tan(pl.spread * Math.PI / 180) * Math.max(o.range || 5, 1);
      for (let i = 0; i < pl.n; i++) {
        const off = (pl.n === 1 ? 0 : (i / (pl.n - 1) - 0.5) * 2) * spreadR * (0.6 + R() * 0.4) + (R() - 0.5) * spreadR * 0.3;
        const P = makeProj(spec, sx - dy * off, sy + dx * off, dx, dy, startV * (0.95 + R() * 0.1), i === Math.floor(pl.n / 2) ? 'main' : 'pellet', 0);
        if (P.role === 'main') { main = P; P.primary = true; }
        ctx.queue.push(P);
      }
    } else {
      main = makeProj(ammo, sx, sy, dx, dy, startV, 'main', 0);
      main.primary = true;
      ctx.queue.push(main);
    }
    if (ap.air && main) {
      const B = ctx.bounds;
      for (const a of ap.air) {
        const x = o.x + dx * (a.al - o.range), y = o.y + dy * (a.al - o.range);
        if (x < B[0] || x > B[2] || y < B[1] || y > B[3]) continue; // shed before the scene: nothing there to hit
        airShed(main, x, y, Math.hypot(x - sx, y - sy) / Math.max(a.v, 1), a.dE, a.v);
      }
    }
    let id = 0, guard = 0;
    const drain = () => {
      while (ctx.queue.length && guard++ < 520) {
        const P = ctx.queue.shift();
        P.id = id++;
        fly(ctx, P);
        ctx.tracks.push(P);
      }
      ctx.queue.length = 0;
    };
    drain();
    setOffReleases(ctx);
    // fuel catching fire and ammunition cooking off, then the heat and the shove everything got
    for (let k = 0; k < 3 && reactions(ctx); k++) { drain(); setOffReleases(ctx); }
    CUR = null;
    aftermath(ctx);
    return summarize(ctx, main, ap, [sx, sy]);
  }

  // lower-case a label for use mid-sentence, but keep acronyms (IIIA, MBT, ERA...)
  function fmtSpeed(v) { return v < 1e9 ? `${Math.round(v).toLocaleString('en-US')} m/s` : `${v.toExponential(1).replace('e+', 'e')} m/s`; }
  function lc(s) { return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; }
  // "into the crew compartment", but "behind the web" when the label already says where
  const PREP = /^(behind|under|underneath|beneath|past|out|inside|through|below|above|beyond|into|in|on|over|across|between)\b/i;
  function into(g) { return g ? (PREP.test(g.label) ? lc(g.label) : 'into the ' + lc(g.label)) : 'through'; }

  function summarize(ctx, main, ap, start) {
    const w = ctx.world;
    const jet = ctx.tracks.find(t => t.role === 'jet');
    const layers = [];
    for (const t of [main, jet]) if (t) for (const L of t.layers) layers.push(Object.assign({ by: t.role }, L, { part: L.part ? L.part.i : null }));
    let code, title, detail;
    const g = w.goal;
    const last = main.layers[main.layers.length - 1];
    const deepTrack = jet || main;
    const lastDeep = deepTrack.layers[deepTrack.layers.length - 1];
    const firstHit = main.layers.find(l => l.part && !l.part.m.gas);
    const eLeft = main.end === 'flew' ? keOf(main.m, Math.hypot(main.vx, main.vy)) : 0, kept = main.e0 > 0 ? eLeft / main.e0 : 0;
    const solidW = (ctx.vaporW || 0) - (ctx.airW || 0);
    const airTxt = ctx.airW > 0.05 ? ` The air in its path went off like ${tnt(ctx.airW)} of TNT along the way.` : '';
    const boomTxt = solidW > 1e-3 ? ` The impact went off like ${tnt(solidW)} of TNT${kept > 0.05 ? `, and it flew on with ${kept > 0.995 ? 'over 99' : Math.round(kept * 100)}% of its energy` : ''}.` : '';
    if (ctx.goalHit) {
      code = 'breach'; title = 'BREACHED';
      detail = ctx.goalHit.cook ? `It set off the ammunition inside. That blast got ${into(g)}.` : ctx.goalHit.role === 'blast' ? (solidW > 1e-3 && firstHit ? `It hit at ${fmtSpeed(firstHit.vIn)} and went off like ${tnt(solidW)} of TNT: the blast got ${into(g)}.` : `The blast got ${into(g)}.`) :
        ctx.goalHit.role === 'jet' ? `The jet got ${into(g)}.` :
        `${ctx.goalHit.role === 'main' ? 'It' : ctx.goalHit.role === 'frag' ? 'A fragment' : ctx.goalHit.role === 'pellet' ? 'A pellet' : 'A piece'} got ${into(g)} at ${Math.round(ctx.goalHit.v).toLocaleString('en-US')} m/s.` + (ctx.goalHit.role !== 'blast' && !ctx.goalHit.cook ? boomTxt : '');
    } else if (ctx.goalWeak && main.layers.some(l => l.part && !l.part.bg)) {
      code = 'spent'; title = 'SPENT';
      const e = ctx.goalWeak.E, ej = e < 0.1 ? e.toFixed(2) : e < 10 ? e.toFixed(1) : Math.round(e);
      detail = `It got ${into(g)} with only ${ej} J left: a sting, not a wound.`;
    } else if (main.end === 'caught') { code = 'caught'; title = 'CAUGHT'; detail = 'The warhead wedged between the slats and its fuze shorted out.'; }
    else if (jet) {
      code = 'stopped'; title = 'HELD';
      detail = lastDeep ? `The jet died ${fmtLen(lastDeep.len)} into the ${lc(lastDeep.label)}.` : 'The jet broke up in the air.';
    } else if (main.end === 'vaporised') { code = 'stopped'; title = 'VAPORISED'; detail = `It turned to plasma on the ${lc(last.label)} and went off like ${tnt(solidW)} of TNT, but the blast did not get ${into(g)}.`; }
    else if (main.end === 'detonated') { code = 'stopped'; title = 'HELD'; detail = g ? `It blew up before it got ${into(g)}.` : 'It blew up short of the target.'; }
    else if (!main.layers.some(l => l.part && !l.part.bg) && !main.ricochets) { code = 'miss'; title = 'MISSED'; detail = last ? 'It missed the target and hit the ' + lc(last.label) + '.' : 'It never hit anything.'; }
    else if ((main.end === 'stopped' || main.end === 'consumed') && main.endPart && main.endPart.bg && main.layers.some(l => l.part && !l.part.bg && l.end === 'exit')) { code = 'through'; title = 'WENT THROUGH'; detail = g ? `Passed through but never got ${into(g)}.` : 'Passed clean through.'; }
    else if (main.end === 'stopped' || main.end === 'consumed') {
      code = 'stopped'; title = main.end === 'consumed' ? (main.spec.kind === 'bullet' || main.spec.kind === 'soft' ? 'SPLATTERED' : 'ERODED') : 'STOPPED';
      detail = !last ? 'Stopped.' : last.len < 5e-4 ? `${main.end === 'consumed' ? 'Flattened' : 'Stopped dead'} on the face of the ${lc(last.label)}.` : `${main.end === 'consumed' ? 'Used up' : 'Stopped'} ${fmtLen(last.len)} into the ${lc(last.label)}.`;
      detail += boomTxt;
    } else if (main.end === 'shatter') { code = 'stopped'; title = 'SHATTERED'; detail = 'It broke into a debris cloud.'; }
    else if (main.end === 'breakup') { code = 'stopped'; title = 'BROKE UP'; detail = 'It broke into pieces.'; }
    else if (main.ricochets && !main.layers.some(l => l.end === 'exit')) { code = 'ricochet'; title = 'RICOCHET'; detail = `Glanced off at ${ctx.events.find(e => e.type === 'ricochet' && e.role === 'main').deg} degrees from straight-on.`; }
    else if (main.end === 'flew' && main.layers.length) { code = 'through'; title = 'WENT THROUGH'; detail = (g ? `Passed through but never got ${into(g)}.` : 'Passed clean through.') + boomTxt; }
    else { code = 'miss'; title = 'MISSED'; detail = 'It never hit anything.'; }
    // a round so light for its size that the air strips nearly all of its energy before it arrives: the shock does the work
    if (firstHit && ctx.airW > 0.05 && firstHit.eIn < 0.01 * keOf(ctx.ammo.m, ctx.ammo.v)) {
      detail = `It burned up in the air before it got there; its shock wave went off like ${tnt(ctx.airW)} of TNT along the way.` + (ctx.goalHit ? ` The blast got ${into(g)}.` : '');
    } else detail += airTxt;
    if (ctx.ammo.v >= C_LIGHT) detail += ' Faster than light: real physics has no answer there, so the game keeps scaling the energy.';
    let tEnd = 0;
    for (const t of ctx.tracks) for (const p of t.pts) if (p.t > tEnd) tEnd = p.t;
    for (const e of ctx.events) if (e.t > tEnd) tEnd = e.t;
    return {
      shot: w.shots, ammo: ctx.ammo, approach: ap, start, tracks: ctx.tracks, events: ctx.events.sort((a, b) => a.t - b.t),
      goalHit: ctx.goalHit, layers, verdict: { code, title, detail }, tEnd,
      after: { hot: ctx.after.hot, melted: [...ctx.after.melted.entries()], burned: [...ctx.after.burned.entries()], rubble: ctx.after.rubble, groups: Object.values(ctx.after.groups).filter(g => g.label), falls: ctx.after.falls || [] },
      main: { end: main.end, mFrac: main.m / main.m0, dRatio: main.D / main.D0, lFrac: main.L / main.L0, tumbled: main.tumbled, v: Math.hypot(main.vx, main.vy), ricochets: main.ricochets || 0 },
      pellets: ctx.ammo.pellets ? { n: ctx.tracks.filter(t => t.role === 'main' || t.role === 'pellet').length } : null,
    };
  }

  function fmtLen(m) {
    if (m < 0.001) return `${(m * 1000).toFixed(2)} mm`;
    if (m < 0.01) return `${(m * 1000).toFixed(1)} mm`;
    if (m < 1) return `${Math.round(m * 1000)} mm`;
    if (m < 10) return `${m.toFixed(2)} m`;
    return `${m.toFixed(1)} m`;
  }

  // ---------- ammo prep + calibration ----------
  function prepAmmo(a) {
    const o = Object.assign({}, a);
    o.m = a.g / 1000; o.d = a.mm / 1000; o.v = a.v; o.Yp = (a.Yp || 300) * MPA; o.rho = a.rho || 10500;
    o.N = a.N == null ? 0.3 : a.N; o.Cd = a.Cd == null ? 0.3 : a.Cd;
    if (a.Lmm) o.L = a.Lmm / 1000;
    if (a.heat) {
      const h = Object.assign({ vtip: 8000, vtail: 2000, tandem: false, kg: 0.5 }, a.heat);
      h.cd = (h.cd || a.mm) / 1000; h.jd = h.cd * 0.11; h.standoff = (h.so || 2.5) * h.cd;
      h.jetL = calibrateJet(h, h.pen / 1000);
      o.heat = h;
    }
    return o;
  }
  let RHA_BLOCK = null;
  function rhaBlock() {
    if (!RHA_BLOCK) RHA_BLOCK = compileMap({ id: '_rha', view: [-2, -2, 6, 2], parts: [{ m: 'rha', r: [0, -1.5, 5, 3] }] });
    resetDamage(RHA_BLOCK);
    return RHA_BLOCK;
  }
  function jetPen(h, L) {
    const w = rhaBlock();
    const ctx = { world: w, events: [], queue: [], tracks: [], rand: rng('jet'), bounds: [-3, -3, 7, 3], airStep: 0.05, recStep: 0.01, gravity: false };
    const spec = { kind: 'jet', m: 8900 * Math.PI * h.jd * h.jd / 4 * L, d: h.jd, rho: 8900, Yp: 0, N: 0.5, Cd: 0, L, jet: { vtip: h.vtip, vtail: h.vtail, L0: L, cd: h.cd } };
    const J = makeProj(spec, -h.standoff, 0, 1, 0, h.vtip, 'jet', 0);
    fly(ctx, J);
    return Math.max(0, J.x);
  }
  function calibrateJet(h, pen) {
    let L = pen;
    for (let i = 0; i < 6; i++) { const p = jetPen(h, L); if (p <= 0) { L *= 2; continue; } L *= pen / p; }
    return L;
  }
  // semi-infinite RHA penetration at a given speed (ammo card stat)
  function rhaPen(ammo, v) {
    if (ammo.heat) return ammo.heat.pen / 1000;
    if (ammo.pellets) return 0;
    const w = rhaBlock();
    const ctx = { world: w, events: [], queue: [], tracks: [], rand: rng('rha'), bounds: [-3, -3, 7, 3], airStep: 0.05, recStep: 0.01, gravity: false };
    const P = makeProj(ammo, -0.01, 0, 1, 0, v || ammo.v, 'main', 0);
    fly(ctx, P);
    return Math.max(0, P.x);
  }

  const api = { POSES, STATUS, BODY, bodyXf, peopleKit: { personParts, bodyBox, rawPoly, boxOf, polysClash, autoCrew }, hvFrac, keOf, vOfKE, C_LIGHT, HV0, HV1, HV_PLASMA, therm, centroidOf, polyNear, HYPER, TNT_J, tnt, into, lc, MAT, G, compileMap, resetDamage, fire, approach, prepAmmo, rhaPen, regionAt, raycast, rng, fmtLen, overRadius, mills, polyDist, pip, circlePoly, rectPoly, sizeScale, tateU };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BreachPhys = api;
})(typeof self !== 'undefined' ? self : this);
