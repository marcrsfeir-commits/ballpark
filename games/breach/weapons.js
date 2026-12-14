// BREACH: the weapon that fires the round, at real size, at the start of the aim line.
// Every model is built from a few boxes and tubes with the muzzle at the origin and the barrel along +x
// (the body runs back along -x, +y is up). Bombs, shells and guided missiles that arrive from far away get none.
import * as THREE from 'three';

const V3 = THREE.Vector3;
let MAT = null;
function mats() {
  if (MAT) return MAT;
  const m = (color, metalness, roughness) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  MAT = {
    gun: m(0x2a2c30, 0.75, 0.38), blk: m(0x17181a, 0.1, 0.72), wood: m(0x6b3f22, 0, 0.6), od: m(0x4b5233, 0.2, 0.7),
    steel: m(0x8c9096, 0.85, 0.3), tan: m(0xa08a64, 0.1, 0.75), brass: m(0xb08a3c, 0.9, 0.3), copper: m(0xb06a3a, 0.9, 0.35),
    yellow: m(0xd8a71d, 0.2, 0.55), pvc: m(0xe6e4dc, 0, 0.5), bamboo: m(0xb89a5a, 0, 0.6), iron: m(0x242424, 0.6, 0.55),
    navy: m(0x6f777f, 0.5, 0.55), glass: m(0x1c2a33, 0.9, 0.1), rubber: m(0x262321, 0, 0.9),
    string: new THREE.MeshBasicMaterial({ color: 0xe8e4da }),
  };
  return MAT;
}

// ---- building blocks
const AX = new V3(1, 0, 0), UP = new V3(0, 1, 0);
function tube(g, x0, x1, r, mat, y = 0, z = 0, r1 = r, seg = 18) {
  const geo = new THREE.CylinderGeometry(r1, r, Math.abs(x1 - x0), seg); geo.rotateZ(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat); m.position.set((x0 + x1) / 2, y, z); g.add(m); return m;
}
function box(g, x0, x1, y0, y1, w, mat, z = 0, rot = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), w), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = rot; g.add(m); return m;
}
function rod(g, a, b, r, mat, seg = 8) {
  const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), L = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, seg), mat);
  m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); g.add(m); return m;
}
function ball(g, x, y, z, r, mat) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.position.set(x, y, z); g.add(m); return m; }

// ---- the weapons (sizes in metres)
function pistol(g, M) {
  box(g, -0.19, 0, 0.004, 0.036, 0.028, M.gun);
  tube(g, -0.012, 0.001, 0.0058, M.blk, 0.012);
  box(g, -0.175, -0.025, -0.012, 0.006, 0.026, M.blk);
  box(g, -0.205, -0.15, -0.125, -0.005, 0.031, M.blk, 0, -0.22);
  box(g, -0.13, -0.085, -0.03, -0.024, 0.008, M.blk);
  box(g, -0.012, -0.002, 0.036, 0.042, 0.004, M.blk);
}
function revolver(g, M, long) {
  const L = long ? 0.21 : 0.15;
  tube(g, -L, 0, 0.0085, M.steel, 0.014);
  box(g, -L, 0, 0.022, 0.03, 0.01, M.steel);
  tube(g, -L - 0.055, -L - 0.005, 0.021, M.steel, 0.006, 0, 0.021, 12);
  box(g, -L - 0.09, -L + 0.004, -0.018, 0.03, 0.03, M.steel);
  box(g, -L - 0.135, -L - 0.07, -0.13, -0.01, 0.032, M.wood, 0, -0.35);
}
function rifle(g, M, o = {}) {
  const S = o.s || 1, mat = o.wood ? M.wood : o.od ? M.od : M.blk, bl = (o.bl || 0.5) * S;
  tube(g, -bl, 0, 0.0095 * S, M.gun);
  tube(g, -0.045 * S, 0, 0.013 * S, M.gun, 0, 0, 0.013 * S, 12);
  box(g, -bl + 0.02, -0.17 * S, -0.024 * S, 0.026 * S, 0.05 * S, mat);
  box(g, -bl - 0.27 * S, -bl, -0.026 * S, 0.042 * S, 0.042 * S, o.wood ? M.gun : M.blk);
  if (!o.nomag) box(g, -bl - 0.1 * S, -bl - 0.03 * S, -0.17 * S, -0.02 * S, 0.026 * S, M.blk, 0, o.curve ? 0.22 : 0.08);
  box(g, -bl - 0.32 * S, -bl - 0.26 * S, -0.13 * S, -0.01 * S, 0.03 * S, mat, 0, -0.3);
  box(g, -bl - 0.6 * S, -bl - 0.27 * S, -0.07 * S, 0.03 * S, 0.04 * S, mat, 0, o.wood ? 0.06 : 0);
  if (o.scope) {
    tube(g, -bl - 0.24 * S, -bl + 0.06 * S, 0.016 * S, M.blk, 0.08 * S);
    tube(g, -bl + 0.03 * S, -bl + 0.09 * S, 0.024 * S, M.blk, 0.08 * S, 0, 0.022 * S);
    tube(g, -bl - 0.3 * S, -bl - 0.23 * S, 0.02 * S, M.blk, 0.08 * S, 0, 0.018 * S);
    box(g, -bl - 0.18 * S, -bl - 0.15 * S, 0.04 * S, 0.065 * S, 0.02 * S, M.blk);
    box(g, -bl - 0.02 * S, -bl + 0.01 * S, 0.04 * S, 0.065 * S, 0.02 * S, M.blk);
  } else box(g, -0.03 * S, -0.015 * S, 0.008 * S, 0.035 * S, 0.006 * S, M.blk);
  if (o.bipod) for (const s of [-1, 1]) rod(g, [-bl * 0.55, -0.01, 0], [-bl * 0.45, -0.32 * S, s * 0.12 * S], 0.007 * S, M.blk);
  if (o.brake) box(g, -0.13 * S, 0, -0.026 * S, 0.026 * S, 0.055 * S, M.gun);
}
function shotgun(g, M) {
  tube(g, -0.7, 0, 0.011, M.gun, 0.012);
  tube(g, -0.62, -0.06, 0.0105, M.gun, -0.014);
  box(g, -0.5, -0.29, -0.036, 0.004, 0.046, M.blk);
  box(g, -0.92, -0.7, -0.03, 0.036, 0.042, M.gun);
  box(g, -0.97, -0.91, -0.13, -0.01, 0.03, M.blk, 0, -0.3);
  box(g, -1.22, -0.92, -0.09, 0.025, 0.042, M.blk, 0, 0.05);
  ball(g, -0.004, 0.027, 0, 0.003, M.brass);
}
function airrifle(g, M, marker) {
  if (marker) {
    tube(g, -0.3, 0, 0.012, M.blk);
    box(g, -0.6, -0.3, -0.04, 0.05, 0.05, M.blk);
    ball(g, -0.45, 0.12, 0, 0.075, M.yellow);
    box(g, -0.62, -0.56, -0.16, -0.03, 0.03, M.blk, 0, -0.25);
    tube(g, -0.95, -0.6, 0.035, M.steel, -0.02);
    return;
  }
  tube(g, -0.48, 0, 0.0085, M.gun);
  box(g, -0.5, -0.2, -0.03, 0.012, 0.04, M.wood);
  box(g, -0.72, -0.48, -0.022, 0.028, 0.034, M.gun);
  box(g, -1.05, -0.62, -0.08, 0.02, 0.038, M.wood, 0, 0.05);
}
function nailgun(g, M) {
  tube(g, -0.05, 0, 0.012, M.gun);
  box(g, -0.34, -0.03, -0.035, 0.07, 0.06, M.yellow);
  box(g, -0.34, -0.26, -0.2, -0.03, 0.04, M.blk, 0, -0.15);
  box(g, -0.12, -0.04, -0.2, -0.03, 0.022, M.gun, 0, 0.35);
  tube(g, -0.38, -0.34, 0.008, M.brass, -0.17);
}
function spud(g, M) { tube(g, -0.9, 0, 0.032, M.pvc); tube(g, -1.3, -0.9, 0.055, M.pvc); box(g, -0.92, -0.88, -0.15, -0.05, 0.03, M.blk); }
function coilgun(g, M) {
  tube(g, -0.42, 0, 0.007, M.glass);
  for (let i = 0; i < 4; i++) tube(g, -0.38 + i * 0.09, -0.33 + i * 0.09, 0.022, M.copper, 0, 0, 0.022, 14);
  box(g, -0.6, -0.4, -0.06, 0.04, 0.07, M.blk); box(g, -0.62, -0.56, -0.18, -0.05, 0.03, M.blk, 0, -0.25);
}
function airtube(g, M) { tube(g, -6, 0, 0.075, M.steel); tube(g, -7.4, -6, 0.32, M.steel); box(g, -6.6, -6.4, -1.1, -0.3, 0.5, M.gun); }
function blowpipe(g, M) { tube(g, -1.5, 0, 0.009, M.bamboo); tube(g, -1.52, -1.48, 0.016, M.bamboo); }
function musket(g, M) {
  tube(g, -1.1, 0, 0.013, M.steel, 0, 0, 0.0105);
  box(g, -1.12, -0.08, -0.028, 0.004, 0.034, M.wood);
  box(g, -1.5, -1.1, -0.13, 0.015, 0.042, M.wood, 0, 0.12);
  box(g, -1.16, -1.1, 0.005, 0.03, 0.012, M.steel);
}
function fieldgun(g, M) {
  tube(g, -1.9, 0, 0.17, M.iron, 0, 0, 0.11, 20);
  ball(g, -1.95, 0, 0, 0.13, M.iron);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.04, 8, 24), M.wood); w.position.set(-1.5, -0.55, s * 0.42); g.add(w);
    for (let i = 0; i < 6; i++) rod(g, [-1.5, -0.55, s * 0.42], [-1.5 + 0.56 * Math.cos(i * Math.PI / 3), -0.55 + 0.56 * Math.sin(i * Math.PI / 3), s * 0.42], 0.018, M.wood);
  }
  tube(g, -1.5, -1.5 + 1e-3, 0.03, M.iron);
  rod(g, [-1.5, -0.55, -0.42], [-1.5, -0.55, 0.42], 0.035, M.iron);
  box(g, -3.4, -1.3, -0.62, -0.3, 0.2, M.wood, 0, -0.22);
  g.userData.mount = { x: -1.5, y: -1.13, w: 0.7, d: 1.3, mat: M.wood };
}
function bow(g, M, compound) {
  const rx = -0.12, tipX = -0.3, tipY = 0.72, nock = -0.72;
  box(g, rx - 0.04, rx + 0.02, -0.12, 0.12, 0.03, compound ? M.blk : M.wood);
  for (const s of [-1, 1]) {
    rod(g, [rx, s * 0.11, 0], [rx - 0.05, s * 0.4, 0], 0.014, compound ? M.blk : M.wood);
    rod(g, [rx - 0.05, s * 0.4, 0], [tipX, s * tipY, 0], 0.01, compound ? M.blk : M.wood);
    rod(g, [tipX, s * tipY, 0], [nock, 0, 0], 0.0025, M.string, 5);
    if (compound) tube(g, tipX - 0.03, tipX + 0.03, 0.035, M.gun, s * tipY, 0, 0.035, 14).rotation.set(Math.PI / 2, 0, 0);
  }
  tube(g, nock, 0, 0.004, M.blk, 0, 0, 0.004, 8);
}
function crossbow(g, M, s = 1, wood = false) {
  const mat = wood ? M.wood : M.blk;
  box(g, -0.72 * s, 0, -0.03 * s, 0.012 * s, 0.05 * s, mat);
  box(g, -0.92 * s, -0.68 * s, -0.12 * s, 0.01 * s, 0.045 * s, mat, 0, 0.12);
  for (const z of [-1, 1]) {
    rod(g, [-0.06 * s, 0, 0], [-0.2 * s, 0, z * 0.36 * s], 0.012 * s, wood ? M.wood : M.gun);
    rod(g, [-0.2 * s, 0, z * 0.36 * s], [-0.42 * s, 0.006 * s, 0], 0.0025 * s, M.string, 5);
  }
  tube(g, -0.42 * s, 0, 0.004 * s, M.blk, 0.016 * s, 0, 0.004 * s, 8);
  if (s > 2) for (const z of [-1, 1]) rod(g, [-0.5 * s, -0.03 * s, 0], [-0.4 * s, -0.42 * s, z * 0.2 * s], 0.012 * s, M.wood);
}
function speargun(g, M) { tube(g, -0.9, 0, 0.013, M.wood); box(g, -0.78, -0.72, -0.15, -0.01, 0.03, M.blk, 0, -0.25); for (const z of [-1, 1]) rod(g, [-0.02, 0, z * 0.015], [-0.45, 0.01, z * 0.004], 0.005, M.rubber); }
function autocannon(g, M, cal) {
  const r = cal / 1000 * 0.9, L = cal * 0.07, H = cal * 0.009;
  g.userData.mount = { x: -L - H * 1.6, w: H * 1.6, d: H * 1.2, mat: M.od, foot: true };
  tube(g, -L, 0, r * 1.1, M.gun, 0, 0, r);
  tube(g, -cal * 0.006, 0, r * 1.7, M.gun, 0, 0, r * 1.7, 12);
  box(g, -L - H * 3.2, -L, -H * 0.6, H * 0.7, H * 1.1, M.od);
  box(g, -L - H * 2.4, -L - H * 0.8, -H * 1.6, -H * 0.6, H * 0.9, M.od);
  box(g, -L - H * 1.8, -L - H * 1.2, H * 0.7, H * 1.1, H * 0.5, M.gun);
}
function tankgun(g, M, cal, o = {}) {
  const r = cal / 1000 * 0.95, L = cal * (o.L || 0.046), mat = o.naval ? M.navy : M.od;
  tube(g, -L, 0, r * 1.35, mat, 0, 0, r * 0.9, 24);
  if (o.brake) { box(g, -cal * 0.0045, 0, -r * 1.5, r * 1.5, r * 3.2, M.gun); box(g, -cal * 0.009, -cal * 0.0055, -r * 1.3, r * 1.3, r * 2.6, M.gun); }
  else if (!o.naval) tube(g, -L * 0.58, -L * 0.42, r * 1.7, mat, 0, 0, r * 1.7, 20);
  const m = cal / 120;
  if (o.naval) { box(g, -L - 4, -L + 0.5, -2.2, 2.2, 6, M.navy); g.userData.mount = { x: -L - 1.75, w: 4.2, d: 5.6, mat: M.navy }; }
  else {
    g.userData.mount = { x: -L - 1.0 * m, w: 1.3 * m, d: 1.0 * m, mat, foot: true }; box(g, -L - 0.25 * m, -L + 0.3 * m, -0.42 * m, 0.42 * m, 0.9 * m, mat); box(g, -L - 1.8 * m, -L - 0.25 * m, -0.6 * m, 0.55 * m, 2.2 * m, mat); }
}
function shoulder(g, M, a) {
  const id = a.id;
  if (id === 'rpg7' || id === 'rpg7vr') {
    tube(g, -0.95, 0, 0.02, M.gun); tube(g, -0.6, -0.3, 0.032, M.wood);
    tube(g, -1.02, -0.88, 0.04, M.gun, 0, 0, 0.022, 14);
    const wr = a.mm / 2000; tube(g, 0, 0.22, wr * 0.3, M.od, 0, 0, wr, 16); tube(g, 0.22, 0.36, wr, M.od, 0, 0, wr * 0.2, 16);
    box(g, -0.42, -0.38, -0.14, -0.02, 0.03, M.wood, 0, -0.2); box(g, -0.24, -0.2, -0.13, -0.02, 0.03, M.wood, 0, -0.2);
    box(g, -0.36, -0.3, 0.02, 0.07, 0.02, M.blk);
    return;
  }
  if (id === 'pf') { tube(g, -0.8, 0, 0.022, M.od); const wr = 0.0745; tube(g, 0, 0.17, 0.022, M.od, 0, 0, wr, 16); tube(g, 0.17, 0.36, wr, M.od, 0, 0, 0.02, 16); box(g, -0.12, -0.08, 0.02, 0.09, 0.02, M.od); return; }
  const r = id === 'cg84' ? 0.052 : id === 'law' ? 0.036 : 0.046, L = id === 'cg84' ? 1.13 : id === 'law' ? 0.88 : 1.02;
  const mat = id === 'cg84' ? M.gun : M.od;
  tube(g, -L, 0, r, mat);
  tube(g, -L - 0.1, -L, r * 1.5, mat, 0, 0, r, 18);
  box(g, -0.5, -0.44, -r - 0.12, -r, 0.03, M.blk, 0, -0.2);
  box(g, -0.32, -0.26, -r - 0.1, -r, 0.03, M.blk, 0, -0.2);
  box(g, -0.4, -0.3, r, r + 0.05, 0.03, M.blk);
  if (id === 'cg84') tube(g, -0.78, -0.62, 0.016, M.blk, r + 0.05);
}
// a two-wheel ball machine (baseball, cricket and tennis practice): the ball is pinched between two tyres
// spinning opposite ways and leaves at the front edge of the wheels; a chute feeds it from the hopper behind
function ballmachine(g, M, tennis) {
  const R = tennis ? 0.16 : 0.2, gap = tennis ? 0.034 : 0.037, cy = R + gap, top = 2 * R + gap, guard = tennis ? M.yellow : M.blk;
  for (const sy of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.075, 28), M.rubber); w.rotation.x = Math.PI / 2; w.position.set(-R, sy * cy, 0); g.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.35, R * 0.35, 0.09, 16), M.steel); hub.rotation.x = Math.PI / 2; hub.position.set(-R, sy * cy, 0); g.add(hub);
    box(g, -R - 0.07, -R + 0.07, sy * cy - 0.07, sy * cy + 0.07, 0.16, M.gun, 0.13);
    box(g, -2 * R - 0.03, 0.01, sy * (top + 0.015), sy * (top + 0.04), 0.13, guard);
  }
  box(g, -R - 0.03, -R + 0.03, -top, top, 0.05, M.gun, -0.08);
  rod(g, [-2 * R, 0, 0], [-2 * R - 0.55, 0.36, 0], 0.045, M.pvc, 12);
  const hop = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.1, 0.36, 20, 1, true), M.yellow); hop.material = M.yellow; hop.position.set(-2 * R - 0.66, 0.58, 0); g.add(hop);
  g.userData.mount = { x: -R, y: -top, tri: true, mat: M.gun, legR: 0.02 };
}
// a hunting slingshot at full draw: a wooden fork, two flat latex bands and the leather pouch pulled back
function slingshot(g, M) {
  for (const sz of [-1, 1]) {
    rod(g, [0, -0.06, 0], [0.01, 0.035, sz * 0.045], 0.009, M.wood);
    rod(g, [0.01, 0.035, sz * 0.045], [-0.46, 0.0, sz * 0.012], 0.0035, M.tan, 6);
  }
  rod(g, [0, -0.06, 0], [-0.01, -0.2, 0], 0.013, M.wood);
  box(g, -0.49, -0.45, -0.012, 0.012, 0.03, M.blk);
  g.userData.mount = null;
}
// wire- and laser-guided launchers on tripods: TOW (long tube, big day/night sight on top, traversing unit
// below) and Kornet (shorter tube, guidance unit beside it)
function atgm(g, M, kornet) {
  const L = kornet ? 1.2 : 1.75, r = kornet ? 0.08 : 0.115, drop = kornet ? 0.12 : 0.26;
  tube(g, -L, 0, r, M.od, 0, 0, r, 20);
  for (const x of [-L + 0.03, -0.03, -L * 0.45]) tube(g, x - 0.03, x + 0.03, r * 1.12, M.blk, 0, 0, r * 1.12, 20);
  if (kornet) {
    box(g, -0.8, -0.42, -0.07, 0.13, 0.17, M.od, -r - 0.1);
    tube(g, -0.43, -0.4, 0.04, M.glass, 0.04, -r - 0.1);
    box(g, -0.7, -0.5, 0.13, 0.17, 0.05, M.blk, -r - 0.1);
  } else {
    box(g, -1.15, -0.55, r + 0.02, r + 0.3, 0.26, M.od, -0.05);
    tube(g, -0.57, -0.53, 0.07, M.glass, r + 0.16, -0.05);
    box(g, -1.05, -0.6, -r - 0.22, -r, 0.26, M.od);
    box(g, -1.0, -0.88, r + 0.3, r + 0.36, 0.08, M.blk, -0.05);
  }
  box(g, -L * 0.55 - 0.06, -L * 0.55 + 0.06, -r - drop, -r, 0.09, M.blk);
  g.userData.mount = { x: -L * 0.55, y: -r - drop, tri: true, mat: M.od, legR: kornet ? 0.018 : 0.024 };
}
function railgun(g, M) {
  g.userData.mount = { x: -6.75, w: 1.0, d: 0.9, mat: M.gun };
  for (const s of [-1, 1]) box(g, -6, 0, s * 0.06 - 0.025, s * 0.06 + 0.025, 0.08, M.copper);
  box(g, -6, -0.2, -0.16, 0.16, 0.24, M.gun, 0, 0);
  box(g, -7.5, -6, -0.6, 0.6, 1.2, M.gun);
}
function lgg(g, M) { g.userData.mount = { x: -8.2, y: -0.9, w: 22, d: 1.3, mat: M.gun }; tube(g, -9, 0, 0.03, M.steel); tube(g, -10, -9, 0.09, M.steel); tube(g, -16, -10, 0.16, M.steel); for (let i = 0; i < 6; i++) box(g, -15 + i * 2.6, -14.8 + i * 2.6, -0.9, -0.05, 0.12, M.blk); }

// which weapon fires which round; returns null when the round comes from far away (bombs, shells, guided missiles)
const REVOLVERS = new Set(['p357', 'p44', 'p500', 'p454']);
// fixed rounds that are still fired from right here, straight at the target
const FIXED_GUNS = new Set(['tow2a', 'kornet', 'lgg']);
const CAL = { c20: 20, c25: 25, c30: 30, c40: 40, c23: 23, c30fs: 30, k88: 88, k105: 105, k125: 125, k120: 120, k120du: 120, k16: 406, k76: 76.2, k17: 76.2, k120heat: 120, k125heat: 125, k155: 155 };
export function weaponOf(a) {
  if (!a || (a.fixed && !FIXED_GUNS.has(a.id))) return null;
  const id = a.id;
  switch (a.cat) {
    case 'Handguns': return REVOLVERS.has(id) ? { k: 'revolver', long: id === 'p500' || id === 'p454', cal: a.mm } : { k: 'pistol', cal: a.mm };
    case 'Rifles': return { k: 'rifle', cal: a.mm, o: { wood: ['r303', 'r54r', 'r3006ap'].includes(id), scope: ['r338', 'r300wm', 'r65cm'].includes(id), curve: ['r762x39', 'r545'].includes(id), bl: ['r303', 'r54r', 'r3006ap'].includes(id) ? 0.64 : 0.5 } };
    case 'Heavy rifles': return { k: 'rifle', cal: a.mm, o: { s: id === 'lahti' ? 1.6 : 1.3, bl: id === 'lahti' || id === 'boys' ? 0.95 : 0.74, scope: !['boys', 'lahti', 'r145', 'r127api'].includes(id), bipod: true, brake: true, od: id === 'boys' || id === 'lahti', nomag: id === 'r145' } };
    case 'Shotguns': return { k: 'shotgun', cal: 18.5 };
    case 'Autocannon': return { k: 'autocannon', cal: CAL[id] || a.mm };
    case 'Tank & naval guns': return id === 'k16' ? { k: 'tankgun', cal: 406, o: { naval: true, L: 0.05 } } : { k: 'tankgun', cal: CAL[id] || a.mm, o: { brake: ['k88', 'k76', 'k17'].includes(id), L: id === 'k88' ? 0.056 : id === 'k17' ? 0.055 : 0.046 } };
    case 'Rockets & missiles':
      if (id === 'tow2a' || id === 'kornet') return { k: 'atgm', kornet: id === 'kornet', cal: 60, back: true, backX: id === 'kornet' ? -1.45 : -2.0, rk: 0.08 };
      return ['pf', 'law', 'rpg7', 'rpg7vr', 'at4', 'cg84'].includes(id) ? { k: 'shoulder', cal: 84, back: true } : null;
    case 'Thrown & bows':
      if (id === 'longbow' || id === 'compound') return { k: 'bow', compound: id === 'compound', quiet: true };
      if (id === 'crossbow' || id === 'arbalest') return { k: 'crossbow', s: id === 'arbalest' ? 1.25 : 1, wood: id === 'arbalest', quiet: true };
      if (id === 'ballista') return { k: 'crossbow', s: 4, wood: true, quiet: true };
      if (id === 'speargun') return { k: 'speargun', quiet: true };
      if (id === 'blowdart') return { k: 'blowpipe', quiet: true };
      if (id === 'musket') return { k: 'musket', cal: 17.5 };
      if (id === 'cannonball') return { k: 'fieldgun', cal: 112 };
      if (id === 'chicken') return { k: 'airtube', cal: 60, quiet: true, puff: true };
      if (id === 'baseball' || id === 'cricket' || id === 'tennis') return { k: 'ballmachine', tennis: id === 'tennis', quiet: true };
      if (id === 'slingshot') return { k: 'slingshot', quiet: true };
      return null;
    case 'Air & tools':
      if (id === 'bb' || id === 'pellet') return { k: 'airrifle', quiet: true };
      if (id === 'airsoft' || id === 'paintball') return { k: 'airrifle', marker: true, quiet: true };
      if (id === 'nail' || id === 'framing') return { k: 'nailgun', quiet: true };
      if (id === 'potato') return { k: 'spud', cal: 30, puff: true };
      if (id === 'coil') return { k: 'coilgun', quiet: true };
      return null;
    case 'Exotic':
      if (id === 'railgun') return { k: 'railgun', cal: 60, plasma: true };
      if (id === 'lgg') return { k: 'lgg', cal: 20 };
      return null;
  }
  return null;
}
function build(w) {
  const g = new THREE.Group(), M = mats();
  switch (w.k) {
    case 'pistol': pistol(g, M); break;
    case 'revolver': revolver(g, M, w.long); break;
    case 'rifle': rifle(g, M, w.o); break;
    case 'shotgun': shotgun(g, M); break;
    case 'airrifle': airrifle(g, M, w.marker); break;
    case 'nailgun': nailgun(g, M); break;
    case 'spud': spud(g, M); break;
    case 'coilgun': coilgun(g, M); break;
    case 'airtube': airtube(g, M); break;
    case 'blowpipe': blowpipe(g, M); break;
    case 'musket': musket(g, M); break;
    case 'fieldgun': fieldgun(g, M); break;
    case 'bow': bow(g, M, w.compound); break;
    case 'crossbow': crossbow(g, M, w.s, w.wood); break;
    case 'speargun': speargun(g, M); break;
    case 'autocannon': autocannon(g, M, w.cal); break;
    case 'tankgun': tankgun(g, M, w.cal, w.o); break;
    case 'shoulder': shoulder(g, M, w.a); break;
    case 'atgm': atgm(g, M, w.kornet); break;
    case 'ballmachine': ballmachine(g, M, w.tennis); break;
    case 'slingshot': slingshot(g, M); break;
    case 'railgun': railgun(g, M); break;
    case 'lgg': lgg(g, M); break;
  }
  g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return g;
}

// the flash: a soft star of hot gas, drawn once
let flashTex = null;
function flashTexture() {
  if (flashTex) return flashTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(0.18, 'rgba(255,214,120,0.95)'); gr.addColorStop(0.45, 'rgba(255,120,30,0.45)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,220,150,0.5)';
  for (let i = 0; i < 4; i++) { x.save(); x.translate(64, 64); x.rotate(i * Math.PI / 4 + 0.3); x.beginPath(); x.ellipse(0, 0, 62, 5, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
  flashTex = new THREE.CanvasTexture(c); flashTex.colorSpace = THREE.SRGBColorSpace;
  return flashTex;
}

export function makeArmory(o) {
  const root = new THREE.Group(); root.name = 'weapon'; o.scene.add(root);
  const holder = new THREE.Group(); root.add(holder);
  let cur = null, curId = '', curW = null, recoil = 0, flashT = 1, hidden = false;
  const flashes = [];
  function flashSprite(plasma) {
    const m = new THREE.SpriteMaterial({ map: flashTexture(), color: plasma ? 0x9fd8ff : 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 7; root.add(s); return s;
  }
  const fMuzzle = flashSprite(false), fBack = flashSprite(false), fPlasma = flashSprite(true);
  // a heavy gun stands on something: a column from its cradle down to the ground, and a base plate
  const stand = new THREE.Group(); stand.name = 'weapon-stand'; stand.visible = false; o.scene.add(stand);
  const standCol = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)), standFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 1, 24));
  const legs = [0, 1, 2].map(() => new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8)));
  const head = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  const ray = new THREE.Raycaster();
  // where the rest touches the gun: straight up under the middle of it, the first surface met
  function restPoint() {
    const lb = cur.userData.lb, xc = (lb.min.x + lb.max.x) / 2;
    const from = root.localToWorld(new V3(xc, lb.min.y - 0.3, 0)), up = new V3(0, 1, 0).applyQuaternion(root.quaternion);
    ray.set(from, up); ray.far = lb.max.y - lb.min.y + 0.6;
    const hit = ray.intersectObject(cur, true)[0];
    return hit ? hit.point.clone() : root.localToWorld(new V3(xc, lb.min.y, 0));
  }
  for (const m of [standCol, standFoot, head, ...legs]) { m.castShadow = true; m.receiveShadow = true; stand.add(m); }
  function dispose() { if (cur) { holder.remove(cur); cur.traverse(c => { if (c.isMesh) c.geometry.dispose(); }); cur = null; } }
  function set(ammo) {
    const id = ammo ? ammo.id : '';
    if (id === curId) return;
    curId = id; dispose(); curW = weaponOf(ammo);
    if (curW) {
      curW.a = ammo; cur = build(curW); holder.add(cur);
      // nothing to stand on of its own: it goes on a shooting rest, under the middle of the gun
      if (!cur.userData.mount) {
        const lb = new THREE.Box3(), t = new THREE.Box3();
        for (const c of cur.children) if (c.isMesh) { c.geometry.computeBoundingBox(); c.updateMatrix(); lb.union(t.copy(c.geometry.boundingBox).applyMatrix4(c.matrix)); }
        cur.userData.lb = lb; cur.userData.rest = true;
      }
    }
  }
  // a: the aim line (sx, sy: where it starts, dx, dy: its direction, z: the slice), or null to hide
  function place(a, ammo) {
    if (ammo !== undefined) set(ammo);
    hidden = !a;
    root.visible = !!a && !!cur;
    if (!a) return;
    root.position.set(a.sx, a.sy, a.z);
    root.rotation.set(0, 0, Math.atan2(a.dy, a.dx));
    placeStand();
  }
  function placeStand() {
    stand.visible = false;
    let mt = cur && cur.userData.mount;
    if (!mt && cur && cur.userData.rest) { const lb = cur.userData.lb; mt = { rest: true, tri: true, mat: mats().blk, legR: Math.min(0.016, Math.max(0.009, (lb.max.x - lb.min.x) * 0.012)) }; }
    head.visible = false;
    if (!mt || !root.visible || !o.groundY) return;
    root.updateMatrixWorld(true);
    const p = mt.rest ? restPoint() : root.localToWorld(new V3(mt.x, mt.y || 0, 0)), gY = o.groundY(), h = p.y - gY;
    if (!(h > 0.05)) return;
    standCol.material = standFoot.material = mt.mat;
    standCol.visible = !mt.tri;
    legs.forEach((m, i) => {
      m.visible = !!mt.tri; if (!mt.tri) return;
      // one leg back under the tube, two forward and out
      const ang = Math.PI + i * Math.PI * 2 / 3, spread = Math.min(0.9, h * 0.55);
      const foot = new V3(p.x + Math.cos(ang) * spread, gY, p.z + Math.sin(ang) * spread), d = foot.clone().sub(p), L = d.length();
      m.material = mt.mat; m.scale.set(mt.legR || 0.03, L, mt.legR || 0.03);
      m.position.copy(p).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    });
    if (!mt.tri) { standCol.scale.set(mt.w * 0.7, h, mt.d * 0.7); standCol.position.set(p.x, gY + h / 2, p.z); }
    standFoot.visible = !!mt.foot;
    if (mt.rest) { head.visible = true; head.material = mt.mat; head.scale.set(0.06, 0.05, 0.06); head.position.set(p.x, p.y - 0.025, p.z); }
    const fh = Math.min(0.12, h * 0.2), fr = Math.max(mt.w || 0.3, mt.d || 0.3) * 0.75;
    standFoot.scale.set(fr * 2, fh, fr * 2); standFoot.position.set(p.x, gY + fh / 2, p.z);
    stand.visible = true;
  }
  // the world box of the gun and its stand (null when none shows)
  // first person: a hand-held gun sits low and to the right of the view, its muzzle pointing at tgt (a world point, or
  // straight ahead when null). Crew weapons (tank guns, launchers on tripods, the rail gun) are not held: hidden.
  // The offsets scale with the gun's length, so a pistol and a rocket launcher fill the same corner of the view.
  let vm = false;
  const vF = new V3(), vU = new V3(), vR = new V3(), vX = new V3(), vY = new V3(), vZ = new V3(), vM = new THREE.Matrix4();
  function hold(cam, ammo, tgt) {
    // put away: hidden until the next place()
    if (!cam) { if (vm) { vm = false; hidden = true; root.visible = false; } return; }
    vm = true;
    if (ammo !== undefined) set(ammo);
    hidden = !cur || !cur.userData.rest;
    root.visible = !hidden; stand.visible = false;
    if (hidden) return;
    const lb = cur.userData.lb, Lw = Math.max(0.12, lb.max.x - lb.min.x);
    cam.getWorldDirection(vF); vU.set(0, 1, 0).applyQuaternion(cam.quaternion); vR.crossVectors(vF, vU).normalize();
    const dist = Lw * 1.05 + cam.near * 4;
    root.position.copy(cam.position).addScaledVector(vF, dist).addScaledVector(vR, dist * 0.24).addScaledVector(vU, -dist * 0.12);
    if (tgt) vX.copy(tgt).sub(root.position); else vX.copy(vF);
    if (vX.lengthSq() < 1e-12 || vX.dot(vF) <= 0) vX.copy(vF);
    vX.normalize(); vZ.crossVectors(vX, vU);
    if (vZ.lengthSq() < 1e-10) vZ.set(0, 0, 1);
    vZ.normalize(); vY.crossVectors(vZ, vX);
    root.quaternion.setFromRotationMatrix(vM.makeBasis(vX, vY, vZ));
  }
  function bounds() {
    if (!cur || !root.visible || vm) return null;
    root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(cur), t = new THREE.Box3();
    // only what shows: a hidden part of the stand keeps whatever scale it had last
    if (stand.visible) for (const m of stand.children) if (m.visible) b.union(t.setFromObject(m));
    return b.isEmpty() || !Number.isFinite(b.min.x + b.max.x) ? null : b;
  }
  function fire() {
    if (!cur || hidden || !curW) return;
    const w = curW, cal = w.cal || 10;
    recoil = o.reduceM ? 0 : Math.min(1.1, Math.max(0.006, cal * 0.0035)) * (w.rk != null ? w.rk : 1);
    if (w.quiet && !w.puff) { flashT = 1; return; }
    flashT = 0;
    const size = Math.min(7, Math.max(0.09, cal * 0.016));
    const F = w.plasma ? fPlasma : fMuzzle;
    F.visible = !w.puff; F.position.set(size * 0.35, 0, 0); F.scale.setScalar(size); F.userData.size = size;
    const bX = w.backX != null ? w.backX : -1.4;
    if (w.back) { fBack.visible = true; fBack.position.set(bX, 0, 0); fBack.scale.setScalar(1.4); fBack.userData.size = 1.4; }
    // smoke where the gas comes out (behind a recoilless launcher too)
    if (o.puff) {
      const p = root.localToWorld(new V3(size * 0.3, 0, 0));
      o.puff(p.x, p.y, p.z, w.puff ? '#e8e2d6' : '#8a8580', Math.max(0.15, size * 0.9), { max: Math.min(3, 0.6 + cal * 0.012), op: 0.35 });
      if (w.back) { const b = root.localToWorld(new V3(bX - 0.1, 0, 0)); o.puff(b.x, b.y, b.z, '#a49d92', 1.2, { max: 2.5, op: 0.4 }); }
    }
  }
  // dt: real seconds; returns true while something is still moving
  function step(dt) {
    let busy = false;
    if (recoil > 1e-4) { holder.position.x = -recoil; recoil *= Math.exp(-dt * 9); busy = true; } else if (holder.position.x) { holder.position.x = 0; recoil = 0; }
    if (flashT < 1) {
      flashT = Math.min(1, flashT + dt / 0.09); busy = true;
      for (const F of [fMuzzle, fBack, fPlasma]) if (F.visible) { const k = 1 - flashT; F.material.opacity = k; F.scale.setScalar(F.userData.size * (0.7 + 0.6 * flashT)); if (flashT >= 1) F.visible = false; }
    }
    return busy;
  }
  return { set, place, hold, fire, step, bounds, current: () => curW && curW.k, root };
}
