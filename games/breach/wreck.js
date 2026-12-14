// BREACH: the scenery breaks. When a blast goes off, everything drawn around the slice (walls carried on round the
// building, fences, gates, huts, trees, racks, glass, the ground) that lies within the reach of its blast wave is cut
// into chunks on the spot (each triangle goes to the nearest of a scatter of seeds, big faces split first), and each
// chunk is thrown when the shock front gets to it.
//
// How far a blast breaks things goes with the cube root of its size (scaled distance, Hopkinson-Cranz): R = Z W^(1/3),
// W in kg of TNT, Z in m/kg^(1/3) by what the thing is: glass about 14 (it goes at a few kPa), leaves and sheet
// about 5, wood 3.5, steel fittings 3.2, brick and concrete 1.4, the ground (a crater) 0.3, solid metal 0.45.
// The front reaches distance d at t = tf (d / rf)^2.5 (Sedov-Taylor, the fireball's own growth law) until it has slowed
// to the speed of sound, then at 343 m/s. A chunk leaves at a speed that falls off with distance, tilted up, spinning,
// under gravity and a little air drag, bounces twice on the ground and stops. Near the fireball it comes off charred
// or glowing; inside the fireball of a kiloton or more it burns away as it goes.
//
// Every chunk's flight is a closed-form function of the time since its blast's front reached it, so the whole wreck
// is drawn from one number per blast: its clock (the fireball's own clock while it burns, then view time). That clock
// is written down per frame, which is all that rewinding needs.
//
// On the GPU: chunk transforms live in a float texture (3 texels each: move + scale, rotation, glow / char / moving /
// side); every scenery material is patched to look its vertex's chunk up (attribute aBody, 0 = never moved).
import * as THREE from 'three';
import { LASER_U, LASER_GLSL } from './laser.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V3 = THREE.Vector3;
const TEXW = 1024;

// what a look breaks like: Z (m/kg^(1/3)), speed factor, chunk size (m), drag (1/s), bounce, thrown up (ground)
// rubble: solid lumps let go with each chunk (colour, how many per square metre of what broke)
const CLASS = {
  glass: { Z: 14, vm: 1.6, cell: 0.16, drag: 0.6, bounce: 0.1 },
  light: { Z: 5, vm: 1.5, cell: 0.3, drag: 1.6, bounce: 0.05 },
  wood: { Z: 3.5, vm: 1.2, cell: 0.3, drag: 0.15, bounce: 0.25, rub: 1.5 },
  bark: { Z: 2.2, vm: 0.9, cell: 0.35, drag: 0.12, bounce: 0.2, rub: 1 },
  metal: { Z: 3.2, vm: 1.0, cell: 0.32, drag: 0.1, bounce: 0.3 },
  wall: { Z: 2.6, vm: 0.9, cell: 0.32, drag: 0.1, bounce: 0.2, rub: 3 },
  masonry: { Z: 1.4, vm: 0.65, cell: 0.42, drag: 0.08, bounce: 0.18, rub: 5 },
  ground: { Z: 0.3, vm: 0.8, cell: 0.4, drag: 0.1, bounce: 0.12, up: true, rub: 4 },
  heavy: { Z: 1.0, vm: 0.4, cell: 0.4, drag: 0.05, bounce: 0.25 },
};
const RUB_COL = { granite: '#9b958d', concrete: '#a6a59f', paint: '#d9d4c8', paving: '#a19d94', terrazzo: '#cfcac0', epoxy: '#9aa0a4', grass: '#5d6b3c', strata: '#7a6248', crate: '#8f6a3e', bark: '#5b4632' };
const LOOK_CLASS = {
  window: 'glass', leaf: 'light', leaf2: 'light', hedge: 'light', flag: 'light', cardboard: 'light', crate: 'wood', bark: 'bark',
  rack: 'metal', rackOrange: 'metal', steel: 'metal', dark: 'metal', black: 'metal', rubber: 'metal', vent: 'metal', red: 'metal',
  yellow: 'metal', lamp: 'metal', lampWarm: 'metal', hazard: 'metal', white: 'metal', paint: 'wall', granite: 'masonry',
  concrete: 'masonry', paving: 'ground', terrazzo: 'ground', epoxy: 'ground', grass: 'ground', strata: 'ground',
  turned: 'heavy', bronze: 'heavy', gold: 'heavy',
};
export function classOf(mat) { return CLASS[LOOK_CLASS[mat && mat.userData && mat.userData.look] || 'masonry']; }

const VERT_HEAD = `
uniform highp sampler2D uBodyTex;
uniform float uSide;
attribute float aBody;
varying float vBodyMov; varying float vBodyGlow; varying float vBodyChar; varying vec3 vBW; varying vec3 vBR;
vec4 bdTex(int i) { return texelFetch(uBodyTex, ivec2(i % ${TEXW}, i / ${TEXW}), 0); }
vec3 bdRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
const VERT_GET = `
int bdId = int(aBody + 0.5);
vec4 bdT0 = vec4(0.0, 0.0, 0.0, 1.0), bdT1 = vec4(0.0, 0.0, 0.0, 1.0), bdT2 = vec4(0.0);
if (bdId > 0) { bdT0 = bdTex(bdId * 3); bdT1 = bdTex(bdId * 3 + 1); bdT2 = bdTex(bdId * 3 + 2); }
vBodyGlow = bdT2.x; vBodyChar = bdT2.y; vBodyMov = bdT2.z;
`;
const VERT_MOVE = `
vec3 bRest = transformed;
if (bdId > 0) {
  transformed = bdT0.xyz + bdT0.w * bdRot(bdT1, transformed);
  // an object drawn twice either side of the slice: a flying chunk is drawn by the copy on its own side only
  if (uSide != 0.0 && bdT2.z > 0.5 && bdT2.w * uSide < 0.0) transformed = bdT0.xyz;
}
`;
const FRAG_HEAD = `
#define BREACH_WRECK
uniform vec4 uScorch[4]; uniform int uNScorch; uniform float uWKind;
varying float vBodyMov; varying float vBodyGlow; varying float vBodyChar; varying vec3 vBW; varying vec3 vBR;
${LASER_GLSL}
`;
// the laser (scenery without the damage shader): heat glow, frost and marks where its spots are, at the rest position
// (a chunk that flies off carries its hot or frosted patch with it)
const FRAG_LAS = `
#ifndef BREACH_DMG
float bFrost = 0.0; vec3 bLGl = vec3(0.0);
{ float bLw, bLT, bLP; bLas(vBR, bLw, bLT, bLP);
  if (bLw > 0.0) {
    float Tn = mix(293.0 + vBodyGlow * 1700.0, bLT, bLw);
    bLGl = bLGlowOf(Tn) * bLw; bFrost = bLFrost(Tn, vBR) * bLw;
    vec4 mk = bLMark(uWKind, bLP); diffuseColor.rgb = mix(diffuseColor.rgb, mk.rgb, mk.a * bLw);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97), bFrost * 0.85); }
#endif
`;
const BURN_LOOK = new Set(['leaf', 'leaf2', 'hedge', 'flag', 'cardboard', 'crate', 'bark', 'grass']);
const kindOfLook = l => BURN_LOOK.has(l) ? 1 : LOOK_CLASS[l] === 'metal' || LOOK_CLASS[l] === 'heavy' ? 2 : 0;
const FRAG_CHAR = `
{
  float bSc = vBodyChar;
#ifdef BREACH_DMG
  vec3 bSW = bBore ? bP : vBW;
#else
  vec3 bSW = vBW;
#endif
  if (vBodyMov < 0.5) for (int i = 0; i < 4; i++) {
    if (i >= uNScorch) break;
    float r = uScorch[i].w; float d = length(bSW - uScorch[i].xyz);
    bSc = max(bSc, (1.0 - smoothstep(r * 0.5, r, d)) * 0.86);
  }
  diffuseColor.rgb *= 1.0 - 0.85 * bSc;
}
`;
const FRAG_GLOW = `
totalEmissiveRadiance += mix(vec3(1.0, 0.32, 0.05), vec3(1.0, 0.93, 0.82), vBodyGlow) * (vBodyGlow * vBodyGlow * 5.0);
#ifndef BREACH_DMG
totalEmissiveRadiance += bLGl;
#endif
`;

// closed-form flight with linear drag k and gravity: E = (1 - e^-kt) / k
function segAt(s, t, o) {
  const k = s.k, u = t - s.t0;
  let E, Ey;
  if (k > 1e-6) { E = -Math.expm1(-k * u) / k; Ey = (u - E) / k; } else { E = u; Ey = u * u / 2; }
  o.x = s.x + s.vx * E; o.y = s.y + s.vy * E + s.a * Ey; o.z = s.z + s.vz * E;
  return o;
}
function segVel(s, t, o) {
  const k = s.k, u = t - s.t0, e = k > 1e-6 ? Math.exp(-k * u) : 1, E = k > 1e-6 ? -Math.expm1(-k * u) / k : u;
  o.vx = s.vx * e; o.vy = s.vy * e + s.a * E; o.vz = s.vz * e;
  return o;
}
// the flight of a chunk from (x,y,z) at speed v: pieces between bounces on the floor (y = floor, null: none),
// the last one sliding to a stop. Returns { segs, rest: time it stops (Infinity if never) }
function plan(x, y, z, vx, vy, vz, k, floor, bounce, half, a, solid) {
  const segs = [{ t0: 0, x, y, z, vx, vy, vz, k, a }];
  const fy = floor == null ? null : floor + half;
  if (fy == null && !solid) return { segs, rest: Infinity };
  if (fy != null && y < fy) segs[0].y = fy;
  let s = segs[0], ghost = solid ? !!solid(s.x, s.y, s.z) : false, budget = solid ? 240 : 0, fb = 0;
  // a slide to a stop must not end inside a wall: cut its speed until its end is in the open
  const slide = (t0, X, Y, Zz, Wv) => {
    const sg = { t0, x: X, y: Y, z: Zz, vx: Wv.vx * 0.5, vy: 0, vz: Wv.vz * 0.5, k: 3.5, a: 0 };
    if (solid) for (let i = 0; i < 6 && solid(sg.x + sg.vx / 3.5, sg.y, sg.z + sg.vz / 3.5); i++) { sg.vx *= i < 5 ? 0.5 : 0; sg.vz *= i < 5 ? 0.5 : 0; }
    return sg;
  };
  for (let b = 0; b < 8; b++) {
    // the next thing it meets: the floor, or the start of a standing wall (stepped finely while the budget lasts)
    let lo = s.t0, hi = -1, kind = 0, h = 0.02 + Math.abs(s.vy) / 9.8 * 0.1;
    for (let i = 0; i < 400; i++) {
      let hh = h;
      if (budget > 0) { segVel(s, lo, VV); hh = Math.min(h, 0.1 / Math.max(Math.hypot(VV.vx, VV.vy, VV.vz), 0.1)); }
      const t = lo + hh; segAt(s, t, P);
      if (fy != null && P.y < fy) { hi = t; kind = 1; break; }
      if (budget > 0) { budget--; const ins = solid(P.x, P.y, P.z); if (ghost) { if (!ins) ghost = false; } else if (ins) { hi = t; kind = 2; break; } }
      lo = t; if (hh === h) h *= 1.25; if (lo - s.t0 > 600) break;
    }
    if (hi < 0) return { segs, rest: Infinity };
    if (kind === 1) {
      const yAt = t => segAt(s, t, P).y - fy;
      for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (yAt(m) < 0) hi = m; else lo = m; }
      const Q = segAt(s, hi, { x: 0, y: 0, z: 0 }), W = segVel(s, hi, { vx: 0, vy: 0, vz: 0 });
      const up = fb < 2 && W.vy < 0 ? -W.vy * bounce : 0;
      if (up > 0.6) { s = { t0: hi, x: Q.x, y: fy, z: Q.z, vx: W.vx * 0.55, vy: up, vz: W.vz * 0.55, k, a }; segs.push(s); fb++; continue; }
      segs.push(slide(hi, Q.x, fy, Q.z, W));
      return { segs, rest: hi + 2.2 };
    }
    // a wall: find where it starts, which way it faces, and bounce off it
    for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; segAt(s, m, P); if (solid(P.x, P.y, P.z)) hi = m; else lo = m; }
    const Lp = segAt(s, lo, { x: 0, y: 0, z: 0 }), Hp = segAt(s, hi, { x: 0, y: 0, z: 0 }), W = segVel(s, lo, { vx: 0, vy: 0, vz: 0 });
    const ax = [!solid(Lp.x, Hp.y, Hp.z), !solid(Hp.x, Lp.y, Hp.z), !solid(Hp.x, Hp.y, Lp.z)];
    if (!ax[0] && !ax[1] && !ax[2]) { const m = Math.max(Math.abs(W.vx), Math.abs(W.vy), Math.abs(W.vz)); ax[0] = Math.abs(W.vx) === m; ax[1] = !ax[0] && Math.abs(W.vy) === m; ax[2] = !ax[0] && !ax[1]; }
    if (ax[1] && W.vy < 0 && -W.vy * 0.25 <= 0.6) { segs.push(slide(lo, Lp.x, Lp.y, Lp.z, W)); return { segs, rest: lo + 2.2 }; }
    const R = 0.25, D = 0.8;
    s = { t0: lo, x: Lp.x, y: Lp.y, z: Lp.z, vx: ax[0] ? -W.vx * R : W.vx * D, vy: ax[1] ? -W.vy * R : W.vy * D, vz: ax[2] ? -W.vz * R : W.vz * D, k, a };
    segs.push(s);
  }
  return { segs, rest: Infinity };
}
const VV = { vx: 0, vy: 0, vz: 0 };
const P = { x: 0, y: 0, z: 0 };
function segOf(segs, t) { let s = segs[0]; for (let i = 1; i < segs.length; i++) if (segs[i].t0 <= t) s = segs[i]; return s; }

export function makeWreck({ env, coarse, reduce, onBreak, shield, anchor, solid }) {
  // ---- the body texture and the uniforms every patched material shares
  let rows = 64;
  let data = new Float32Array(TEXW * rows * 4);
  let tex = new THREE.DataTexture(data, TEXW, rows, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const U = { uBodyTex: { value: tex }, uScorch: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uNScorch: { value: 0 } };
  let bodies = [null]; // id 0: never moves
  const geos = new Map(); // geometry -> { meshes, h (around half), side }
  let groups = []; // one per blast
  let dirty = false;

  function grow(n) {
    if (n * 3 <= TEXW * rows) return;
    while (n * 3 > TEXW * rows) rows *= 2;
    const d2 = new Float32Array(TEXW * rows * 4); d2.set(data); data = d2;
    const t2 = new THREE.DataTexture(data, TEXW, rows, THREE.RGBAFormat, THREE.FloatType);
    t2.magFilter = t2.minFilter = THREE.NearestFilter; t2.needsUpdate = true;
    tex.dispose(); tex = t2; U.uBodyTex.value = tex;
  }
  function writeIdent(id, side) {
    const o = id * 12;
    data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 1;
    data[o + 4] = 0; data[o + 5] = 0; data[o + 6] = 0; data[o + 7] = 1;
    data[o + 8] = 0; data[o + 9] = 0; data[o + 10] = 0; data[o + 11] = side;
  }

  // ---- patch a scenery material (side: +1 / -1 for the two copies of an object drawn around the slice, else 0)
  function patch(mat, side) {
    if (!mat || !mat.isMeshStandardMaterial || mat.userData.wreck) return;
    mat.userData.wreck = true;
    if (side !== 'scorch') mat.side = THREE.DoubleSide;
    const uSide = { value: typeof side === 'number' ? side : 0 };
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
    mat.onBeforeCompile = (sh, r) => {
      if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(mat, sh, r);
      Object.assign(sh.uniforms, U, LASER_U); sh.uniforms.uSide = uSide; sh.uniforms.uWKind = { value: kindOfLook(mat.userData.look) };
      sh.vertexShader = VERT_HEAD + sh.vertexShader
        .replace('#include <defaultnormal_vertex>', VERT_GET + 'objectNormal = bdRot(bdT1, objectNormal);\n#include <defaultnormal_vertex>')
        .replace('#include <project_vertex>', VERT_MOVE + '#include <project_vertex>\n  vBW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vBR = (modelMatrix * vec4(bRest, 1.0)).xyz;')
        .replace('vWP = (uRigI * modelMatrix * vec4(transformed, 1.0)).xyz;', 'vWP = (uRigI * modelMatrix * vec4(bRest, 1.0)).xyz;');
      sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', 'if (vBodyMov < 0.5) {\n#include <clipping_planes_fragment>\n}')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_LAS + FRAG_CHAR)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n#ifndef BREACH_DMG\n  metalnessFactor *= 1.0 - bFrost; roughnessFactor = mix(roughnessFactor, 0.92, bFrost);\n#endif')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_GLOW);
    };
    const base = prevKey && prevKey !== THREE.Material.prototype.customProgramCacheKey ? prevKey : null;
    mat.customProgramCacheKey = () => (base ? base.call(mat) : '') + '|wreck-2';
    mat.needsUpdate = true;
  }
  // the ground plane and other surfaces that only scorch
  function patchScorch(mat) { patch(mat, 'scorch'); }
  // shadows of moving chunks: one depth material for every patched mesh
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); sh.uniforms.uSide = { value: 0 };
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', VERT_GET + VERT_MOVE + '#include <project_vertex>');
  };
  depthMat.customProgramCacheKey = () => 'wreck-depth-1';

  // ---- after a scene is dressed: what can break
  function prepare(list) {
    clear();
    geos.clear();
    const at = new Map();
    for (const m of list) {
      if (!m.geometry || !m.geometry.attributes.position) continue;
      m.updateMatrixWorld();
      const prevAt = at.get(m.geometry);
      if (!m.matrixWorld.equals(IDENT) || (prevAt && !prevAt.equals(m.matrixWorld))) {
        const g2 = m.geometry.clone(); g2.applyMatrix4(m.matrixWorld); m.geometry = g2;
        m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); m.updateMatrix(); m.updateMatrixWorld();
      }
      if (!at.has(m.geometry)) at.set(m.geometry, m.matrixWorld.clone());
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const clip = mats[0] && mats[0].userData.clip && mats[0].userData.clip[0];
      const side = clip ? Math.sign(clip.normal.z) : 0;
      for (const x of mats) patch(x, side);
      if (m.castShadow && !mats.some(x => x.alphaTest > 0 || x.alphaMap)) m.customDepthMaterial = depthMat;
      let g = geos.get(m.geometry);
      if (!g) { g = { meshes: [], h: clip ? -clip.constant : null, orig: m.geometry }; geos.set(m.geometry, g); }
      g.meshes.push(m);
      const geo = m.geometry;
      if (!geo.attributes.aBody) geo.setAttribute('aBody', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
    }
  }

  // a geometry drawn with shared vertices is unshared first, so each triangle can belong to a body of its own
  function flatten(info) {
    let geo = null; for (const [g, inf] of geos) if (inf === info) { geo = g; break; }
    if (!geo || info.flat) return geo;
    const ng = geo.index ? geo.toNonIndexed() : geo;
    if (!ng.attributes.aBody || ng.attributes.aBody.count !== ng.attributes.position.count) ng.setAttribute('aBody', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count), 1));
    if (ng !== geo) { for (const m of info.meshes) m.geometry = ng; geos.delete(geo); geos.set(ng, info); if (geo !== info.orig) geo.dispose(); }
    info.flat = true;
    return ng;
  }
  // ---- what a blast leaves hanging. A coarse grid of the scenery round the blast: the cells a triangle covers are
  // joined, filled neighbours are joined, and a group of cells stands if it reaches the ground, a standing part of the
  // target (anchor) or the edge of the searched box (what lies beyond is taken as holding). Run with and without what
  // this blast broke loose: what stood before and stands no more falls. Returns the falling pieces, as triangle lists.
  function hanging(G, ox, oy, oz, reach, fl) {
    if (env.vac || fl == null || !G.bodies.length) return [];
    const cs = clamp(reach / 48, 0.12, 0.45), N = Math.ceil(2 * reach / cs) + 1;
    const X0 = ox - reach, Y0 = Math.max(fl - cs, oy - reach), Z0 = oz - reach;
    const first = G.bodies[0].id, cell = new Map(), cX = [], cY = [], cZ = [], tris = [];
    const cellOf = (x, y, z) => {
      const i = Math.floor((x - X0) / cs), j = Math.floor((y - Y0) / cs), k = Math.floor((z - Z0) / cs);
      if (i < 0 || j < 0 || k < 0 || i >= N || j >= N || k >= N) return -1;
      const key = (i * N + j) * N + k;
      let id = cell.get(key); if (id === undefined) { id = cX.length; cell.set(key, id); cX.push(i); cY.push(j); cZ.push(k); }
      return id;
    };
    for (const [geo, info] of geos) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (bb.min.x > ox + reach || bb.max.x < X0 || bb.min.y > oy + reach || bb.max.y < Y0 || bb.min.z > oz + reach || bb.max.z < Z0) continue;
      const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null, ab = geo.attributes.aBody ? geo.attributes.aBody.array : null;
      const mats = info.meshes[0].material, list = Array.isArray(mats) ? mats : [mats], half = info.h;
      const groupsG = geo.groups && geo.groups.length ? geo.groups : [{ start: 0, count: idx ? idx.length : pos.length / 3, materialIndex: 0 }];
      for (const g of groupsG) {
        const M = list[g.materialIndex] || list[0], C = classOf(M);
        for (let t = g.start; t < g.start + g.count; t += 3) {
          const body = idx || !ab ? 0 : ab[t];
          const kind = body < 0.5 ? 0 : body >= first ? 1 : -1;
          if (kind < 0) continue; // gone in an earlier blast
          const a = (idx ? idx[t] : t) * 3, b = (idx ? idx[t + 1] : t + 1) * 3, c = (idx ? idx[t + 2] : t + 2) * 3;
          if (half != null && Math.abs((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3) < half) continue;
          const L = Math.max(Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[b], pos[c + 1] - pos[b + 1], pos[c + 2] - pos[b + 2]));
          const m = Math.min(48, Math.ceil(L / cs)), ids = []; let edge = false, last = -2;
          for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) {
            const s1 = u / m || 0, s2 = v / m || 0, s0 = 1 - s1 - s2;
            const id = cellOf(pos[a] * s0 + pos[b] * s1 + pos[c] * s2, pos[a + 1] * s0 + pos[b + 1] * s1 + pos[c + 1] * s2, pos[a + 2] * s0 + pos[b + 2] * s1 + pos[c + 2] * s2);
            if (id < 0) { edge = true; continue; }
            if (id !== last && !ids.includes(id)) ids.push(id); last = id;
            if (m === 0) break;
          }
          if (!ids.length) continue;
          tris.push({ info, t, ids, kind, edge, C, look: M.userData.look });
        }
      }
    }
    const nc = cX.length;
    if (!nc || !tris.some(tr => tr.kind === 1)) return [];
    // cells that hold by themselves: on the ground, inside a standing part, on the edge of the box
    const holds = new Uint8Array(nc);
    for (let id = 0; id < nc; id++) {
      const y0 = Y0 + cY[id] * cs;
      if (y0 <= fl + cs * 0.5 || cX[id] === 0 || cZ[id] === 0 || cX[id] === N - 1 || cY[id] === N - 1 || cZ[id] === N - 1) holds[id] = 1;
      else if (anchor && anchor(X0 + (cX[id] + 0.5) * cs, y0 + cs * 0.5, Z0 + (cZ[id] + 0.5) * cs, cs)) holds[id] = 1;
    }
    const NB = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (i * 9 + j * 3 + k > 0) NB.push([i, j, k]);
    function pass(withBroken) {
      const par = new Int32Array(nc).fill(-1), ok = new Uint8Array(nc);
      const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
      for (const tr of tris) { if (tr.kind === 1 && !withBroken) continue; for (const id of tr.ids) if (par[id] < 0) par[id] = id; }
      for (const tr of tris) {
        if (tr.kind === 1 && !withBroken) continue;
        for (let q = 1; q < tr.ids.length; q++) join(tr.ids[0], tr.ids[q]);
      }
      for (let id = 0; id < nc; id++) {
        if (par[id] < 0) continue;
        for (const [i, j, k] of NB) {
          const x = cX[id] + i, y = cY[id] + j, z = cZ[id] + k;
          if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) continue;
          const o = cell.get((x * N + y) * N + z);
          if (o !== undefined && par[o] >= 0) join(id, o);
        }
      }
      for (let id = 0; id < nc; id++) if (par[id] >= 0 && holds[id]) ok[find(id)] = 1;
      for (const tr of tris) if (tr.edge && (tr.kind === 0 || withBroken)) ok[find(tr.ids[0])] = 1;
      return { stands: id => ok[find(id)] === 1, root: id => find(id) };
    }
    const pre = pass(true), post = pass(false), out = new Map();
    for (const tr of tris) {
      if (tr.kind !== 0 || !pre.stands(tr.ids[0]) || post.stands(tr.ids[0])) continue;
      const r = post.root(tr.ids[0]);
      let L = out.get(r); if (!L) out.set(r, L = []); L.push(tr);
    }
    return [...out.values()];
  }

  // ---- a blast: cut what it reaches into chunks and give each its flight
  // e: {x, y, z, W (kg TNT), rf}; B: the fireball (fx3d), whose clock (tau) the wreck follows while it burns
  function blast(e, B) {
    const tA = performance.now();
    const W = Math.max(e.W || 0, 1e-6), cW = Math.cbrt(W), ox = e.x, oy = e.y, oz = e.z || 0;
    const rf = B ? B.rf : e.rf || 1.5 * cW, tf = B ? B.tf : 1.5e-3 * cW;
    const tS = Math.pow(0.4 * rf / (343 * Math.pow(tf, 0.4)), 1 / 0.6), RS = rf * Math.pow(Math.max(tS, 1e-30) / tf, 0.4);
    const arrive = d => d <= RS ? tf * Math.pow(d / rf, 2.5) : tS + (d - RS) / 343;
    const vapor = W >= 1e6, fl = env.floorOn ? env.floorY : null;
    const R = mulberry(Math.floor(ox * 1000 + oy * 7919 + oz * 104729 + W) | 0);
    const G = { B, ox, oy, oz, rf, tf, W, f0: env.frame(), dc: 0, tape: [], bodies: [], settle: 0, last: -1, rub: reduce ? 60 : coarse ? 110 : 280 };
    // how much would break: the chunk size grows so the count stays affordable
    const budget = coarse ? 2200 : 6000;
    let area = 0, reachR = 0; const eA = [], eL = [], eC = [];
    const work = [];
    for (const [geo, info] of geos) {
      const mats = info.meshes[0].material, list = Array.isArray(mats) ? mats : [mats];
      const groupsG = geo.groups && geo.groups.length ? geo.groups : [{ start: 0, count: geo.index ? geo.index.count : geo.attributes.position.count, materialIndex: 0 }];
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const dBox = Math.hypot(Math.max(bb.min.x - ox, 0, ox - bb.max.x), Math.max(bb.min.y - oy, 0, oy - bb.max.y), Math.max(bb.min.z - oz, 0, oz - bb.max.z));
      let maxR = 0; for (const g of groupsG) maxR = Math.max(maxR, classOf(list[g.materialIndex] || list[0]).Z * cW);
      if (dBox > maxR) continue;
      reachR = Math.max(reachR, maxR);
      work.push({ geo, info, list, groupsG });
    }
    if (!work.length) return null;
    // non-indexed, in world space (the dress has identity transforms; a mesh that moved is baked in)
    for (const w of work) {
      let geo = w.geo;
      if (!w.info.flat) {
        const ng = geo.index ? geo.toNonIndexed() : geo; // (toNonIndexed keeps the groups, in vertices now)
        if (!ng.attributes.aBody || ng.attributes.aBody.count !== ng.attributes.position.count) ng.setAttribute('aBody', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count), 1));
        if (ng !== geo) { for (const m of w.info.meshes) m.geometry = ng; geos.delete(geo); geos.set(ng, w.info); w.geo = ng; if (geo !== w.info.orig) geo.dispose(); }
        w.info.flat = true;
        w.groupsG = ng.groups && ng.groups.length ? ng.groups : [{ start: 0, count: ng.attributes.position.count, materialIndex: 0 }];
      }
      const pos = w.geo.attributes.position.array, ab = w.geo.attributes.aBody.array;
      for (const g of w.groupsG) {
        const C = classOf(w.list[g.materialIndex] || w.list[0]), Rd = C.Z * cW;
        for (let t = g.start; t < g.start + g.count; t += 3) {
          if (ab[t] > 0.5) continue;
          const i = t * 3, cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, cy = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
          if (Math.hypot(cx - ox, cy - oy, cz - oz) > Rd + triR(pos, i)) continue;
          const a = triArea(pos, i);
          area += a; eA.push(a); eL.push(maxEdge(pos, i)); eC.push(C.cell);
        }
      }
    }
    // how many new triangles splitting makes at a given chunk scale: about (longest edge / edge) for a sliver, about
    // 2 area / edge^2 for a fat one (what is already small enough costs nothing). The scale grows until both the
    // chunks and the new triangles fit what we can draw.
    const est = sc => { let n = 0; for (let k = 0; k < eA.length; k++) { const e = eC[k] * sc * 0.7; n += Math.max(0, eL[k] / e - 1, 2.3 * eA[k] / (e * e) - 1); } return n; };
    const triBudget = coarse ? 55000 : 150000;
    let scale = Math.max(1, Math.sqrt(area / budget) / 0.5);
    for (let it = 0; it < 6; it++) { const n = est(scale); if (n <= triBudget) break; scale *= Math.min(2.5, Math.max(1.05, Math.sqrt(n / triBudget))); }
    const tB = performance.now();
    // split, then sort triangles into chunks
    const shut = new Map(); let tSp = 0, tSh = 0;
    const left = { v: triBudget * 3 * 1.6 };
    for (const w of work) {
      const geo = w.geo;
      const tS0 = performance.now();
      const out = splitGeo(geo, w.groupsG, (g) => { const C = classOf(w.list[g.materialIndex] || w.list[0]); return { Rd: C.Z * cW, edge: C.cell * scale * 0.7 }; }, ox, oy, oz, left);
      if (out) { for (const m of w.info.meshes) m.geometry = out; geos.delete(geo); geos.set(out, w.info); w.geo = out; if (geo !== w.info.orig) geo.dispose(); w.groupsG = out.groups && out.groups.length ? out.groups : [{ start: 0, count: out.attributes.position.count, materialIndex: 0 }]; }
      tSp += performance.now() - tS0;
      const pos = w.geo.attributes.position.array, ab = w.geo.attributes.aBody.array;
      for (const g of w.groupsG) {
        const C = classOf(w.list[g.materialIndex] || w.list[0]), Rd = C.Z * cW, cell = C.cell * scale;
        const seeds = new Map(), seedAt = new Map(); // cell key -> body, seed
        const half = w.info.h;
        for (let t = g.start; t < g.start + g.count; t += 3) {
          if (ab[t] > 0.5) continue;
          const i = t * 3, cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, cy = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
          if (half != null && Math.abs(cz) < half) continue; // the part of an 'around' object the slice stands in for
          const d = Math.hypot(cx - ox, cy - oy, cz - oz);
          if (d > Rd) continue;
          if (maxEdge(pos, i) > cell * 3) continue;
          const gx = Math.floor(cx / cell), gy = Math.floor(cy / cell), gz = Math.floor(cz / cell);
          // behind a wall that still stands, only what is close breaks (the wall takes the shock; what gets round is weak)
          if (shield && d > Rd * 0.35) {
            const key = cell + ':' + gx + ',' + gy + ',' + gz;
            let s = shut.get(key);
            if (s === undefined) { const q0 = performance.now(); s = shield(ox, oy, oz, (gx + 0.5) * cell, (gy + 0.5) * cell, (gz + 0.5) * cell); shut.set(key, s); tSh += performance.now() - q0; }
            if (s) continue;
          }
          // nearest jittered seed among the 8 cells on the side of the cell it is in (near enough to the true nearest)
          let best = 0, bd = Infinity;
          const ux = cx / cell - gx < 0.5 ? -1 : 0, uy = cy / cell - gy < 0.5 ? -1 : 0, uz = cz / cell - gz < 0.5 ? -1 : 0;
          for (let a = ux; a <= ux + 1; a++) for (let b = uy; b <= uy + 1; b++) for (let c = uz; c <= uz + 1; c++) {
            const X = gx + a, Y = gy + b, Zc = gz + c, key = ((X & 2047) * 2048 + (Y & 2047)) * 2048 + (Zc & 2047);
            let s = seedAt.get(key);
            if (!s) { hash3(X, Y, Zc); s = [(X + 0.15 + 0.7 * HS[0]) * cell, (Y + 0.15 + 0.7 * HS[1]) * cell, (Zc + 0.15 + 0.7 * HS[2]) * cell]; seedAt.set(key, s); }
            const dd = (cx - s[0]) ** 2 + (cy - s[1]) ** 2 + (cz - s[2]) ** 2;
            if (dd < bd) { bd = dd; best = key; }
          }
          let bo = seeds.get(best);
          if (!bo) { bo = { id: bodies.length, C, look: (w.list[g.materialIndex] || w.list[0]).userData.look, sx: 0, sy: 0, sz: 0, a: 0, x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity }; bodies.push(bo); seeds.set(best, bo); G.bodies.push(bo); bo.G = G; }
          const ar = triArea(pos, i) + 1e-9;
          bo.sx += cx * ar; bo.sy += cy * ar; bo.sz += cz * ar; bo.a += ar;
          for (let v = 0; v < 3; v++) { const x = pos[i + v * 3], y = pos[i + v * 3 + 1], z = pos[i + v * 3 + 2]; if (x < bo.x0) bo.x0 = x; if (y < bo.y0) bo.y0 = y; if (z < bo.z0) bo.z0 = z; if (x > bo.x1) bo.x1 = x; if (y > bo.y1) bo.y1 = y; if (z > bo.z1) bo.z1 = z; }
          ab[t] = ab[t + 1] = ab[t + 2] = bo.id;
        }
      }
      w.geo.attributes.aBody.needsUpdate = true;
    }
    const tC = performance.now();
    if (!G.bodies.length) return null;
    // what stood on the chunks that just broke comes down: one body per piece left hanging, no push of its own
    const hang = hanging(G, ox, oy, oz, clamp(reachR * 1.4 + 1.5, 2, 30), fl);
    for (const comp of hang) {
      const bo = { id: bodies.length, C: comp[0].C, look: comp[0].look, fall: true, sx: 0, sy: 0, sz: 0, a: 0, x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
      bodies.push(bo); G.bodies.push(bo); bo.G = G;
      for (const tr of comp) {
        const geo = flatten(tr.info), pos = geo.attributes.position.array, ab = geo.attributes.aBody.array, i = tr.t * 3;
        ab[tr.t] = ab[tr.t + 1] = ab[tr.t + 2] = bo.id; geo.attributes.aBody.needsUpdate = true;
        const ar = triArea(pos, i) + 1e-9;
        bo.sx += (pos[i] + pos[i + 3] + pos[i + 6]) / 3 * ar; bo.sy += (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3 * ar; bo.sz += (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3 * ar; bo.a += ar;
        for (let v = 0; v < 3; v++) { const x = pos[i + v * 3], y = pos[i + v * 3 + 1], z = pos[i + v * 3 + 2]; if (x < bo.x0) bo.x0 = x; if (y < bo.y0) bo.y0 = y; if (z < bo.z0) bo.z0 = z; if (x > bo.x1) bo.x1 = x; if (y > bo.y1) bo.y1 = y; if (z > bo.z1) bo.z1 = z; }
      }
    }
    G.falls = hang.length; G.msF = Math.round(performance.now() - tC);
    grow(bodies.length);
    // each chunk's flight
    for (const bo of G.bodies) {
      const C = bo.C, cx = bo.sx / bo.a, cy = bo.sy / bo.a, cz = bo.sz / bo.a;
      bo.c = new V3(cx, cy, cz); bo.side = cz >= 0 ? 1 : -1;
      const size = Math.max(bo.x1 - bo.x0, bo.y1 - bo.y0, bo.z1 - bo.z0, 0.02), half = Math.min(bo.y1 - bo.y0, size) * 0.3;
      let dx = cx - ox, dy = cy - oy, dz = cz - oz; const d = Math.max(Math.hypot(dx, dy, dz), 1e-3), Rd = C.Z * cW;
      dx /= d; dy /= d; dz /= d;
      // ground thrown up out of the crater; everything else outward, tilted up a little
      if (C.up) { dx *= 0.45; dz *= 0.45; dy = Math.abs(dy) * 0.5 + 0.9; } else dy += 0.25;
      dx += (R() - 0.5) * 0.35; dy += (R() - 0.5) * 0.35; dz += (R() - 0.5) * 0.35;
      const n = Math.hypot(dx, dy, dz) || 1;
      let v = C.vm * clamp(7 * Math.pow(Rd / d, 1.5), 3, 900) * (0.75 + R() * 0.5);
      bo.vap = vapor && d < rf * 0.9;
      if (bo.vap) v = Math.max(v, Math.min(3000, 0.12 * 0.4 * Math.pow(rf, 2.5) / (tf * Math.pow(d, 1.5))));
      bo.ta = arrive(d);
      const fly = plan(cx, cy, cz, dx / n * v, dy / n * v, dz / n * v, C.drag, fl, C.bounce, Math.max(half, 0.01), env.vac ? 0 : -9.8, solid);
      bo.segs = fly.segs; bo.rest = fly.rest; bo.v = [dx / n * v, dy / n * v, dz / n * v]; bo.size = size;
      bo.ax = new V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize();
      bo.w = Math.min(60, v / Math.max(size, 0.1) * (0.25 + R() * 0.6)) * (R() < 0.5 ? -1 : 1);
      bo.glow0 = bo.vap ? 1 : clamp(1 - d / (2.2 * rf), 0, 1) * (W > 0.5 ? 0.9 : 0.4);
      bo.char = clamp(1.25 - d / (2.6 * rf), 0, 0.9);
      bo.tvap = clamp(0.12 * tf, 1e-5, 0.6);
      if (bo.fall) {
        const dn = Math.hypot(Math.max(bo.x0 - ox, 0, ox - bo.x1), Math.max(bo.y0 - oy, 0, oy - bo.y1), Math.max(bo.z0 - oz, 0, oz - bo.z1));
        bo.ta = arrive(dn) + 0.04; bo.vap = false; bo.glow0 = 0; bo.char = 0;
        const f2 = plan(cx, cy, cz, (R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3, C.drag, fl, C.bounce * 0.6, Math.max(cy - bo.y0, 0.01), -9.8, solid);
        bo.segs = f2.segs; bo.rest = f2.rest; bo.v = [0, 0, 0];
        bo.w = (0.3 + R() * 0.9) / Math.max(1, Math.sqrt(size)) * (R() < 0.5 ? -1 : 1);
      }
      // it lies where it fell for about 10 s of view time (the blast clock runs at sm x real time), then shrinks away
      // over 0.6 s; one that never comes to rest is let go after 25 s
      const smG = Math.max(env.sm || 1, 0.05);
      bo.sh0 = Math.min(isFinite(bo.rest) ? bo.rest + 10 * smG : 25 * smG, 25 * smG);
      // one that comes down still inside a wall (it started in it and never got out) is not left sitting there: it goes as it lands
      if (solid && isFinite(bo.rest)) { const o = segAt(segOf(bo.segs, bo.rest), bo.rest, pv); if (solid(o.x, o.y, o.z)) { bo.inWall = true; bo.sh0 = bo.rest; } } bo.shd = 0.6 * smG;
      const moveEnd = bo.ta + Math.min(isFinite(bo.rest) ? bo.rest : 30, bo.sh0) + (bo.vap ? bo.tvap : 0);
      G.moveEnd = Math.max(G.moveEnd || 0, moveEnd); G.shFirst = Math.min(G.shFirst == null ? Infinity : G.shFirst, bo.ta + bo.sh0);
      G.settle = Math.max(G.settle, bo.ta + bo.sh0 + bo.shd);
      writeIdent(bo.id, bo.side);
    }
    G.tape.push([G.f0 - 1, 0]);
    G.ms = [performance.now() - tA, tB - tA, tSp, tSh, tC - tB, performance.now() - tC].map(Math.round).join('/'); G.tris = work.reduce((n, w) => n + w.geo.attributes.position.count / 3, 0);
    groups.push(G);
    dirty = true;
    return G;
  }

  // ---- the chunks at their blast's clock
  const q = new THREE.Quaternion(), tv = new V3(), pv = { x: 0, y: 0, z: 0 };
  let live = false, wQuiet = false;
  function pose(G, dc) {
    if (dc === G.last) return;
    if (dc > G.settle && G.last > G.settle) { G.last = dc; return; }
    G.last = dc;
    for (const bo of G.bodies) {
      const o = bo.id * 12, t = dc - bo.ta;
      if (!(t > 0)) {
        if (data[o + 10] !== 0 || data[o + 3] !== 1 || data[o] !== 0) writeIdent(bo.id, bo.side);
        bo.broke = false;
        continue;
      }
      if (!bo.broke) { bo.broke = true; if (live && onBreak && bo.C.rub && G.rub > 0) G.rub -= onBreak(bo, RUB_COL[bo.look] || '#9a968f', G); }
      const tt = isFinite(bo.rest) ? Math.min(t, bo.rest) : t;
      segAt(segOf(bo.segs, tt), tt, pv);
      const th = bo.w * (1 - Math.exp(-0.5 * tt)) / 0.5;
      q.setFromAxisAngle(bo.ax, th);
      let s = 1, glow = bo.glow0 > 0 ? bo.glow0 * Math.exp(-t / 1.2) : 0;
      if (bo.vap) { const k = t / bo.tvap; s = Math.max(0, 1 - k); glow = s > 0 ? 1 - 0.4 * k : 0; }
      if (t > bo.sh0) { s *= Math.max(0, 1 - (t - bo.sh0) / bo.shd); if (s <= 0) glow = 0; }
      // T0 = c + move - s R c, so that a vertex v lands on c + move + s R (v - c)
      tv.copy(bo.c).applyQuaternion(q).multiplyScalar(s);
      data[o] = pv.x - tv.x; data[o + 1] = pv.y - tv.y; data[o + 2] = pv.z - tv.z; data[o + 3] = s;
      data[o + 4] = q.x; data[o + 5] = q.y; data[o + 6] = q.z; data[o + 7] = q.w;
      data[o + 8] = glow < 0.004 ? 0 : glow; data[o + 9] = bo.char; data[o + 10] = 1; data[o + 11] = bo.side;
    }
    dirty = true;
  }
  // the scorch left round each blast: the size of its fireball so far, a little more
  function scorch() {
    const L = U.uScorch.value; let n = 0;
    for (let i = groups.length - 1; i >= 0 && n < 4; i--) {
      const G = groups[i]; if (G.dc <= 0) continue;
      const r = G.rf * Math.min(1, Math.pow(G.dc / G.tf, 0.4)) * 1.6;
      L[n++].set(G.ox, G.oy, G.oz, r);
    }
    U.uNScorch.value = n;
  }
  function upload() { if (dirty) { tex.needsUpdate = true; dirty = false; } scorch(); }

  // live: each blast's clock follows its fireball while that burns, then runs on view time (dV x sm = real seconds)
  function step(dV, dS) {
    if (!groups.length) return false;
    let busy = false, noisy = false; live = true;
    for (const G of groups) {
      const B = G.B;
      if (B && !B.dead) {
        if (dS > 0 && B.tau > G.dc) G.rB = (B.tau - G.dc) / dS;
        G.dc = Math.max(G.dc, B.tau); G.td = 0;
      } else if (dS > 0) {
        // what is still flying slides from the fireball's pace over to view time, rather than jumping
        const want = dV * env.sm / dS, k = Math.min(1, (G.td = (G.td || 0) + dS) / 0.8), s = k * k * (3 - 2 * k);
        G.dc += ((G.rB || want) + (want - (G.rB || want)) * s) * dS;
      }
      pose(G, G.dc);
      if (G.dc < G.settle) { busy = true; if (!(G.dc >= G.moveEnd && G.dc < G.shFirst)) noisy = true; }
    }
    live = false;
    upload();
    wQuiet = busy && !noisy;
    return busy;
  }
  function record(f) { for (const G of groups) { const T = G.tape; if (T.length && T[T.length - 1][1] > G.settle && G.dc > G.settle) continue; if (!T.length || T[T.length - 1][1] !== G.dc || T[T.length - 1][0] < f - 1) T.push([f, G.dc]); } }
  function dcAt(G, f, a) {
    const T = G.tape; if (!T.length || f < T[0][0]) return 0;
    let lo = 0, hi = T.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (T[m][0] <= f) lo = m; else hi = m - 1; }
    const e = T[lo], n = T[lo + 1];
    if (n && n[0] === f + 1 && a > 0) return e[1] + (n[1] - e[1]) * a;
    if (n && n[0] > f + 1) return e[1] + (n[1] - e[1]) * Math.min(1, (f + a - e[0]) / (n[0] - e[0]));
    return e[1];
  }
  function seek(f, a) {
    for (const G of groups) { const dc = f < G.f0 ? 0 : dcAt(G, f, a); G.dc = dc; G.last = NaN; pose(G, dc); }
    upload();
  }
  // a new branch of time from frame f: blasts set off later never happened
  function truncate(f) {
    groups = groups.filter(G => {
      if (G.f0 <= f) return true;
      for (const bo of G.bodies) { writeIdent(bo.id, 0); bo.dead = true; }
      return false;
    });
    for (const G of groups) { G.tape = G.tape.filter(e => e[0] <= f); G.dc = dcAt(G, f, 0); G.last = NaN; pose(G, G.dc); }
    // chunks of forgotten blasts give their triangles back
    if (bodies.some(b => b && b.dead)) for (const [geo] of geos) {
      const ab = geo.attributes.aBody; if (!ab) continue;
      let ch = false; const A = ab.array;
      for (let i = 0; i < A.length; i++) { const b = bodies[A[i] | 0]; if (b && b.dead) { A[i] = 0; ch = true; } }
      if (ch) ab.needsUpdate = true;
    }
    dirty = true; upload();
  }
  // everything whole again: each object gets back the geometry it was dressed with (so repeated blasts and repairs
  // do not keep adding triangles)
  function clear() {
    const next = [];
    for (const [geo, info] of geos) {
      const g0 = info.orig || geo;
      if (geo !== g0) { for (const m of info.meshes) m.geometry = g0; geo.dispose(); info.flat = false; }
      const ab = g0.attributes.aBody; if (ab && ab.array.some(v => v !== 0)) { ab.array.fill(0); ab.needsUpdate = true; }
      next.push([g0, info]);
    }
    geos.clear(); for (const [g0, info] of next) geos.set(g0, info);
    bodies = [null]; groups = []; data.fill(0); dirty = true; U.uNScorch.value = 0;
    upload();
  }
  const stats = () => ({ clock: groups.map(G => [G.dc, G.moveEnd, G.shFirst, G.settle].map(v => +(+v).toFixed(2))), quiet: wQuiet, falls: groups.map(G => G.falls || 0), fallen: groups.flatMap(G => G.bodies.filter(b => b.fall).map(b => ({ id: b.id, box: [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1].map(v => +v.toFixed(2)), ta: +b.ta.toFixed(3), rest: +b.rest.toFixed(2), moved: [data[b.id * 12], data[b.id * 12 + 1], data[b.id * 12 + 2]].map(v => +v.toFixed(2)) }))), msF: groups.map(G => G.msF || 0), ms: groups.map(G => G.ms), tris: groups.map(G => G.tris), groups: groups.length, bodies: bodies.length - 1, moving: groups.reduce((n, G) => n + G.bodies.filter(b => G.dc > b.ta).length, 0), geos: geos.size });
  // the broken chunk a ray meets first, where it is now (its scenery geometry moved by its transform): for the probe.
  // Bounding spheres first, then the triangles of the chunks they let through (per geometry, listed once per blast)
  const triIdx = new WeakMap(), pa = new V3(), pb = new V3(), pc = new V3(), pq = new THREE.Quaternion(), ph = new V3(), pcen = new V3();
  function trisOf(geo) {
    const ab = geo.attributes.aBody; if (!ab) return null;
    let c = triIdx.get(geo);
    if (c && c.v === ab.version) return c.m;
    const m = new Map(), A = ab.array;
    for (let t = 0; t + 2 < A.length; t += 3) { const id = A[t] | 0; if (!id) continue; let l = m.get(id); if (!l) m.set(id, l = []); l.push(t); }
    triIdx.set(geo, { v: ab.version, m });
    return m;
  }
  function pick(ray, far) {
    const cand = [];
    for (let id = 1; id < bodies.length; id++) {
      const o = id * 12; if (data[o + 10] !== 1) continue;
      const bo = bodies[id], s = data[o + 3]; if (!bo || bo.dead || !(s > 0.02) || !bo.c) continue;
      if (bo.rad == null) bo.rad = Math.hypot(Math.max(bo.c.x - bo.x0, bo.x1 - bo.c.x), Math.max(bo.c.y - bo.y0, bo.y1 - bo.c.y), Math.max(bo.c.z - bo.z0, bo.z1 - bo.c.z)) * 1.01;
      pq.set(data[o + 4], data[o + 5], data[o + 6], data[o + 7]);
      pcen.copy(bo.c).applyQuaternion(pq).multiplyScalar(s).add(pb.set(data[o], data[o + 1], data[o + 2]));
      const r = bo.rad * s, d = ray.distanceSqToPoint(pcen); if (d > r * r) continue;
      const t = pcen.sub(ray.origin).dot(ray.direction); if (t + r < 0 || t - r > far) continue;
      cand.push([t - r, id]);
    }
    if (!cand.length) return null;
    cand.sort((a, b) => a[0] - b[0]);
    let best = null, bd = far;
    const geoList = [...geos.keys()].map(g => [g, trisOf(g)]).filter(x => x[1]);
    for (const [t0, id] of cand) {
      if (t0 > bd) break;
      const o = id * 12, s = data[o + 3]; pq.set(data[o + 4], data[o + 5], data[o + 6], data[o + 7]); pc.set(data[o], data[o + 1], data[o + 2]);
      const T0 = pc.clone(), mv = v => v.applyQuaternion(pq).multiplyScalar(s).add(T0);
      for (const [g, m] of geoList) {
        const l = m.get(id); if (!l) continue;
        const P = g.attributes.position.array;
        for (const t of l) {
          const i = t * 3;
          mv(pa.set(P[i], P[i + 1], P[i + 2])); mv(pb.set(P[i + 3], P[i + 4], P[i + 5])); const c3 = mv(new V3(P[i + 6], P[i + 7], P[i + 8]));
          if (ray.intersectTriangle(pa, pb, c3, false, ph)) { const dd = ph.distanceTo(ray.origin); if (dd < bd) { bd = dd; best = { id, dist: dd, point: ph.clone() }; } }
        }
      }
    }
    if (!best) return null;
    const bo = bodies[best.id], o = best.id * 12, G = bo.G, tt = G ? G.dc - bo.ta : 0;
    return Object.assign(best, { look: bo.look, glow: data[o + 8], char: data[o + 9], vap: !!bo.vap && data[o + 3] < 0.999, flying: !isFinite(bo.rest) || tt < bo.rest });
  }
  // a chunk's state now: broken loose (it is no longer where its scenery was), how hot it glows, how charred
  const body = id => { const o = id * 12; return { broke: data[o + 10] === 1, glow: data[o + 8], char: data[o + 9] }; };
  // where each chunk lies when it stops (for checks): [x, y, z] per chunk that comes to rest
  const rests = () => groups.flatMap(G => G.bodies.filter(b => isFinite(b.rest) && b.segs && !b.inWall).map(b => { const o = segAt(segOf(b.segs, b.rest), b.rest, { x: 0, y: 0, z: 0 }); return [o.x, o.y, o.z]; }));
  return { patch, patchScorch, prepare, blast, step, quiet: () => wQuiet, rests, record, seek, truncate, clear, stats, body, pick, uniforms: U };
}

const IDENT = new THREE.Matrix4();
function triArea(p, i) {
  const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
  return 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
}
function triR(p, i) {
  const cx = (p[i] + p[i + 3] + p[i + 6]) / 3, cy = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, cz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3;
  let r = 0; for (let v = 0; v < 3; v++) r = Math.max(r, Math.hypot(p[i + v * 3] - cx, p[i + v * 3 + 1] - cy, p[i + v * 3 + 2] - cz));
  return r;
}
const HS = new Float64Array(3);
function hash3(x, y, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); HS[0] = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  h = Math.imul(h + 0x9e3779b9 | 0, 2246822519); HS[1] = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  h = Math.imul(h + 0x7f4a7c15 | 0, 3266489917); HS[2] = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  return HS;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// split the triangles near (ox,oy,oz) until no edge is longer than its group's edge (longest edge in half each time),
// every attribute carried along. Returns a new geometry, or null if nothing needed splitting.
function splitGeo(geo, groups, par, ox, oy, oz, left) {
  const names = Object.keys(geo.attributes), A = names.map(n => geo.attributes[n]);
  const pos = geo.attributes.position.array, AB = geo.attributes.aBody ? geo.attributes.aBody.array : null;
  const P = groups.map(g => par(g));
  const nearOf = (i, Rd) => Math.hypot((pos[i] + pos[i + 3] + pos[i + 6]) / 3 - ox, (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3 - oy, (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3 - oz) <= Rd + triR(pos, i);
  let need = false;
  for (let gi = 0; gi < groups.length && !need; gi++) {
    const g = groups[gi], { Rd, edge } = P[gi];
    for (let t = g.start; t < g.start + g.count; t += 3) { const i = t * 3; if (!(AB && AB[t] > 0.5) && maxEdge(pos, i) > edge && nearOf(i, Rd)) { need = true; break; } }
  }
  if (!need) return null;
  // a vertex is one flat record of every attribute; the position comes first
  const sizes = A.map(a => a.itemSize), stride = sizes.reduce((s, v) => s + v, 0);
  const pi = names.indexOf('position'), offs = []; { let o = 0; for (const s of sizes) { offs.push(o); o += s; } }
  let pool = new Float32Array(stride * 4096), np = 0;
  const newV = () => { if ((np + 1) * stride > pool.length) { const p2 = new Float32Array(pool.length * 2); p2.set(pool); pool = p2; } return np++; };
  const load = t => { const v = newV(), b = v * stride; for (let k = 0; k < A.length; k++) { const s = sizes[k], src = A[k].array, o = t * s; for (let j = 0; j < s; j++) pool[b + offs[k] + j] = src[o + j]; } return v; };
  const midV = (u, w) => { const v = newV(), b = v * stride, bu = u * stride, bw = w * stride; for (let j = 0; j < stride; j++) pool[b + j] = (pool[bu + j] + pool[bw + j]) * 0.5; return v; };
  const po = offs[pi];
  const dist = (u, w) => { const a = u * stride + po, b = w * stride + po; return Math.hypot(pool[a] - pool[b], pool[a + 1] - pool[b + 1], pool[a + 2] - pool[b + 2]); };
  const count0 = geo.attributes.position.count;
  let out = new Float32Array(Math.max(count0 * stride * 2, 1024)), no = 0; // floats used
  const put = v => { if (no + stride > out.length) { const o2 = new Float32Array(out.length * 2); o2.set(out); out = o2; } out.set(pool.subarray(v * stride, v * stride + stride), no); no += stride; };
  const putRaw = t => { if (no + stride * 3 > out.length) { const o2 = new Float32Array(out.length * 2); o2.set(out); out = o2; } for (let q = 0; q < 3; q++) { for (let k = 0; k < A.length; k++) { const s = sizes[k], src = A[k].array, o = (t + q) * s; for (let j = 0; j < s; j++) out[no + offs[k] + j] = src[o + j]; } no += stride; } };
  const newGroups = [], stack = [];
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi], { Rd, edge } = P[gi], start = no / stride;
    for (let t = g.start; t < g.start + g.count; t += 3) {
      const i = t * 3;
      if (left.v <= 0 || (AB && AB[t] > 0.5) || maxEdge(pos, i) <= edge || !nearOf(i, Rd)) { putRaw(t); continue; }
      np = 0;
      stack.length = 0; stack.push(load(t), load(t + 1), load(t + 2));
      while (stack.length) {
        const c = stack.pop(), b = stack.pop(), a = stack.pop();
        const l0 = dist(a, b), l1 = dist(b, c), l2 = dist(c, a), L = Math.max(l0, l1, l2);
        if (L > edge && left.v > 0) {
          let x = a, y = b, z = c; if (L === l1) { x = b; y = c; z = a; } else if (L === l2) { x = c; y = a; z = b; }
          const m = midV(x, y);
          stack.push(x, m, z, m, y, z);
          continue;
        }
        put(a); put(b); put(c); left.v -= 3;
      }
    }
    newGroups.push({ start, count: no / stride - start, materialIndex: g.materialIndex });
  }
  const nv = no / stride, ng = new THREE.BufferGeometry();
  names.forEach((n, k) => {
    const s = sizes[k], arr = new Float32Array(nv * s), o = offs[k];
    for (let v = 0; v < nv; v++) for (let j = 0; j < s; j++) arr[v * s + j] = out[v * stride + o + j];
    ng.setAttribute(n, new THREE.BufferAttribute(arr, s, A[k].normalized));
  });
  if (geo.groups && geo.groups.length) for (const g of newGroups) ng.addGroup(g.start, g.count, g.materialIndex);
  ng.computeBoundingBox(); ng.computeBoundingSphere();
  return ng;
}
function d3(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function maxEdge(p, i) {
  return Math.max(Math.hypot(p[i] - p[i + 3], p[i + 1] - p[i + 4], p[i + 2] - p[i + 5]), Math.hypot(p[i + 3] - p[i + 6], p[i + 4] - p[i + 7], p[i + 5] - p[i + 8]), Math.hypot(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]));
}
