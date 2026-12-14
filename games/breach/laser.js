// BREACH laser: a beam that heats (or chills) whatever it points at.
// Every spot it touches is a small lump of that material with its own temperature. The beam puts power in (or, set
// to cool, takes it out); the lump loses heat into the rest of the material (conduction), to the air and by
// radiation. Hot enough, a part melts (or burns) a real hole that later shots go through; things that burn catch fire
// and char; chilled far enough, anything frosts over.
import * as THREE from 'three';

export const NL = 24;
const v4s = () => Array.from({ length: NL }, () => new THREE.Vector4());
export const LASER_U = { uLs: { value: v4s() }, uLk: { value: v4s() }, uNL: { value: 0 } };

// shared by every material that can be lasered: where the spots are and what they did
export const LASER_GLSL = `
#ifndef BREACH_LASDECL
#define BREACH_LASDECL
uniform vec4 uLs[${NL}]; uniform vec4 uLk[${NL}]; uniform int uNL;
// w: how much the laser spots set the temperature here, T: theirs, P: the hottest they ever got here
void bLas(vec3 p, out float w, out float T, out float P) {
  w = 0.0; T = 293.0; P = 293.0; float cb = 0.0;
  for (int i = 0; i < ${NL}; i++) {
    if (i >= uNL) break;
    float r = uLs[i].w; vec3 q = p - uLs[i].xyz; float d2 = dot(q, q);
    if (d2 >= r * r) continue;
    float f = 1.0 - sqrt(d2) / r; f = f * f * (3.0 - 2.0 * f);
    w = max(w, f); float c = (uLk[i].x - 293.0) * f; if (abs(c) > abs(cb)) cb = c; P = max(P, 293.0 + (uLk[i].y - 293.0) * f);
  }
  if (w > 0.0) T = 293.0 + cb / w;
}
float bLHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bLNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bLHash(i), bLHash(i + vec3(1, 0, 0)), f.x), mix(bLHash(i + vec3(0, 1, 0)), bLHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(bLHash(i + vec3(0, 0, 1)), bLHash(i + vec3(1, 0, 1)), f.x), mix(bLHash(i + vec3(0, 1, 1)), bLHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 bLGlowOf(float T) {
  if (T <= 650.0) return vec3(0.0);
  float t = clamp((T - 650.0) / 2350.0, 0.0, 1.0);
  vec3 c = mix(vec3(0.45, 0.015, 0.0), vec3(1.0, 0.22, 0.02), smoothstep(0.0, 0.18, t));
  c = mix(c, vec3(1.0, 0.55, 0.16), smoothstep(0.14, 0.42, t));
  c = mix(c, vec3(1.0, 0.86, 0.6), smoothstep(0.38, 0.78, t));
  c = mix(c, vec3(1.0, 0.97, 0.92), smoothstep(0.72, 1.0, t));
  c = mix(c, vec3(0.72, 0.82, 1.0), smoothstep(6000.0, 40000.0, T));
  return c * min(pow((T - 650.0) / 650.0, 2.0) * 1.3, 9.0);
}
// the mark heat leaves, by material (2 metal, 1 burns, 0 other): temper colours, char, soot. rgb + strength
vec4 bLMark(float kind, float Tp) {
  if (kind > 1.5) { vec3 c = Tp < 520.0 ? vec3(0.78, 0.66, 0.42) : Tp < 560.0 ? vec3(0.55, 0.36, 0.5) : Tp < 620.0 ? vec3(0.28, 0.36, 0.62) : vec3(0.3, 0.29, 0.28); return vec4(c, smoothstep(470.0, 560.0, Tp) * 0.75); }
  if (kind > 0.5) return vec4(0.045, 0.038, 0.034, smoothstep(480.0, 600.0, Tp) * 0.93);
  return vec4(0.12, 0.11, 0.1, smoothstep(520.0, 950.0, Tp) * 0.5);
}
// frost: hoar crystals out of the air on anything below freezing, thicker the colder
float bLFrost(float T, vec3 p) { return smoothstep(272.0, 190.0, T) * (0.55 + 0.45 * bLNoise(p * 260.0)); }
#endif
`;

// a plain material (the crash-test dummies) gets the same heat, char and frost, at its world position
export function laserPatch(mat, kind) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LASER_U);
    sh.vertexShader = 'varying vec3 vLW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vLW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vLW;\n' + LASER_GLSL + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 bLGl = vec3(0.0); float bFrost = 0.0;
  { float bLw, bLT, bLP; bLas(vLW, bLw, bLT, bLP);
    if (bLw > 0.0) { bLGl = bLGlowOf(bLT) * bLw; bFrost = bLFrost(bLT, vLW) * bLw; vec4 mk = bLMark(${kind.toFixed(1)}, bLP); diffuseColor.rgb = mix(diffuseColor.rgb, mk.rgb, mk.a * bLw); }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97), bFrost * 0.85); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += bLGl;');
  };
  mat.customProgramCacheKey = () => 'breach-las-' + kind;
}

const SIGMA = 5.67e-8, T0 = 293;
const BOIL = { alu: 2743, al5083: 2743, castal: 2743, mild: 3134, plate: 3134, hsla: 3134, rha: 3134, ar500: 3134, hy80: 3134, castiron: 3134, copper: 2835, lead: 2022, gold: 3129, tungsten: 5828, ti: 3560, du: 4404, water: 373, glass: 2500, granite: 2900, concrete: 2900 };
// scenery has no thickness of its own: thin sheets heat right through
const THIN = { paper: 0.0012, linen: 0.001, cardboard: 0.004, glass: 0.008, rubber: 0.01, plastic: 0.004 };

// o: { scene, camera, Phys, target(cx, cy), Tat, spark, puff, drip({x,y,z,n,size,T,boil}), hurt, holesChanged, world() }
export function makeLaser(o) {
  const { scene, camera, Phys } = o;
  let spots = [];
  // ---- the beam: a hot core, a soft glow round it, and a flare where it lands
  // narrow at the emitter end (it is near the eye), full width where it lands
  const geo = new THREE.CylinderGeometry(1, 0.22, 1, 14, 1, true);
  const bm = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const core = new THREE.Mesh(geo, bm(0xffffff)), glow = new THREE.Mesh(geo, bm(0xffffff));
  const flareTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.7)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false }));
  const beam = new THREE.Group(); beam.add(glow, core, flare); beam.visible = false; beam.renderOrder = 6;
  for (const m of [core, glow, flare]) { m.frustumCulled = false; m.renderOrder = 6; }
  scene.add(beam);
  const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

  // ---- materials: what the spot is made of
  function matOf(tg) {
    const MAT = Phys.MAT[tg.mid] || {}, th = Phys.therm({ mid: tg.mid });
    const kind = MAT.kind || '';
    const thick = tg.part ? Math.max(tg.part.thick || 0.01, 1e-4) : THIN[tg.mid] || Infinity;
    return {
      rho: MAT.rho || 2000, c: th.c, k: th.k, melt: th.melt, burn: !!th.burn, boil: BOIL[tg.mid] || th.melt * 2.2, thick,
      abs: kind === 'metal' ? 0.35 : /glass/.test(tg.mid) ? 0.12 : 0.85, kind,
    };
  }
  function newSpot(tg, r) {
    if (spots.length >= NL * 2) {
      // forget the one closest to the room's temperature that left nothing behind
      let bi = -1, bs = Infinity;
      spots.forEach((s, i) => { const sc = Math.max(Math.abs(s.T - T0), Math.abs(s.Tr - T0)) + 0.2 * (s.Tp - T0) + (s.hole ? 1e5 : 0) + (s.fire > 0 ? 1e5 : 0); if (sc < bs) { bs = sc; bi = i; } });
      spots.splice(bi, 1);
    }
    const T = Number.isFinite(tg.T) ? Math.max(0, tg.T) : T0;
    const pb = tg.part && tg.part.bbox, Rmax = pb ? Math.min(Math.max(pb[2] - pb[0], pb[3] - pb[1], tg.part.thick || 0, 0.05), 30) : 3;
    const s = { key: tg.key, kind: tg.kind, pos: tg.rest.clone(), pt: tg.pt.clone(), r, T, Tp: T, m: matOf(tg), tg, hole: null, V: 0, Tr: T, R: Math.min(1.6 * r, Math.max(3 * r, 2)), Rcap: Math.max(3 * r, Math.min(tg.part ? Math.min(Rmax * 0.5, 2) : 1, Math.max(0.12, 8 * r))), on: 0, dripAcc: 0, drops: 0, Rmax, Vmax: tg.part ? 2 / 3 * Math.PI * Rmax ** 3 : Infinity, fire: 0, hl: 0, hot: 0, age: 0, lastHit: 0, dir: 1 };
    spots.push(s);
    return s;
  }
  function spotFor(tg, r) {
    let best = null, bd = Infinity;
    for (const s of spots) {
      if (s.key !== tg.key) continue;
      const d = s.pos.distanceTo(tg.rest), lim = Math.max(0.6 * s.r, s.hole ? s.hole.r * 1.15 : 0);
      if (d < lim && d < bd) { bd = d; best = s; }
    }
    return best || newSpot(tg, r);
  }
  // implicit step of  C dT/dt = P - rad(T) - Gk (T - Tk) - Ga (T - T0): stable at any temperature (radiation grows as T^4),
  // never below absolute zero. Newton from above the root on a convex function converges without overshoot.
  function implicitT(T, h, P, C, Gk, Tk, Ga, A) {
    const ea = 0.85 * SIGMA * A, K = C / h, T04 = T0 ** 4;
    if (-K * T - ea * T04 - Gk * Tk - Ga * T0 - P >= 0) return 0;
    const hiT = Math.max(T, T0, Tk), G = Gk + Ga;
    let x = hiT + Math.max(P, 0) / K;
    if (P > 0) x = Math.min(x, Math.max(hiT, (P / ea + T04) ** 0.25));
    for (let i = 0; i < 240; i++) {
      const g = K * (x - T) + ea * (x ** 4 - T04) + Gk * (x - Tk) + Ga * (x - T0) - P, d = K + 4 * ea * x ** 3 + G;
      const nx = x - g / d;
      if (!(nx >= 0) || !isFinite(nx)) return Math.max(0, isFinite(x) ? x : T);
      if (Math.abs(nx - x) <= 1e-12 * x) return nx;
      x = nx;
    }
    return x;
  }
  // the heated region of a spot (radius R): heat capacity, surface and conduction out into the cold bulk
  function geom(m, R) {
    const thin = m.thick < R, V = thin ? Math.PI * R * R * m.thick : 2 / 3 * Math.PI * R ** 3;
    return { C: m.rho * m.c * V, A: 2 * Math.PI * R * R, G: thin ? 3 * Math.PI * m.k * m.thick : 2 * Math.PI * m.k * R };
  }
  // radius of the region whose heat capacity is Cneed
  function radiusFor(m, Cneed) {
    const V = Cneed / (m.rho * m.c), R = Math.cbrt(3 * V / (2 * Math.PI));
    return R <= m.thick ? R : Math.sqrt(V / (Math.PI * m.thick));
  }
  const DROP_V = 1.4e-8; // one molten droplet (3 mm across)
  // temperatures move in log steps so that 293 K to 1e12 K takes about as long as 293 K to 3000 K
  const uOf = T => Math.log(1 + T / 10), TofU = u => 10 * (Math.exp(u) - 1);
  function approach(T, Tt, h) {
    const u = uOf(T), ut = uOf(Tt), sp = Math.min(Math.max(Math.abs(ut - u) / 2.5, 1.2), 12) * h;
    return Math.abs(ut - u) <= sp ? Tt : TofU(u + Math.sign(ut - u) * sp);
  }
  // one spot over dt seconds. Tt: the temperature the beam is driving it to (null: the beam is elsewhere). The spot is a
  // small core under the beam (T) in a bigger heated region (Tr, radius R) that spreads with time; the region is what
  // stores the heat and what cools slowly into the cold bulk, so a spot stays hot for seconds to minutes after the beam
  // leaves. Melting only comes from the heat the hot core pushes into the material.
  const COLD_MAX = 30; // how far the cold of one spot can reach (metres): the whole scene round it
  function heat(s, dt, Tt, clock) {
    const m = s.m, r = s.r, thin = m.thick < r, drv = Tt != null;
    const Cc = m.rho * m.c * (thin ? Math.PI * r * r * m.thick : 2 / 3 * Math.PI * r * r * r);
    const Gc = thin ? 3 * Math.PI * m.k * m.thick : 2 * Math.PI * m.k * r;
    const Ga = 12 * Math.PI * r * r * (thin ? 2 : 1), A = Math.PI * r * r * (thin ? 2 : 1);
    const alpha = m.k / (m.rho * m.c);
    // burning keeps itself going for a while: the wood or paper is the fuel
    let P = 0;
    if (s.fire > 0 && !drv) { P = Math.max(0, 1100 - s.T) * (Gc + Ga) * 1.2 + 40 * A * 1e3; }
    if (s.fire > 0) s.fire -= dt;
    if (drv) { s.on += dt; if (Tt > s.T * 1.001 + 0.5) s.dir = 1; else if (Tt < s.T * 0.999 - 0.5) s.dir = -1; }
    const n = drv ? 1 : Math.max(1, Math.min(40, Math.ceil(dt * (Gc + Ga) / Math.max(Cc, 1e-12) * 4)));
    const h = dt / n, vapour = m.boil * 1.15, V0 = s.V;
    for (let i = 0; i < n; i++) {
      let T = drv ? approach(s.T, Tt, h) : implicitT(s.T, h, P, Cc, Gc, s.Tr, Ga, A);
      // what the hot core pushes into the material melts it (or burns it away); boiling strips it faster
      if (drv && T > m.melt && (s.kind === 'part' || m.burn) && s.V < s.Vmax) {
        const gas = T > vapour, push = 3 * Gc * (T - m.melt) + 0.3 * 0.85 * SIGMA * (T ** 4) * A;
        const per = gas ? m.rho * (m.c * (m.boil - T0) + 6e6) : m.rho * (m.c * (m.melt - T0) + (m.burn ? 2e6 : 3e5));
        s.V = Math.min(s.V + (gas ? 0.5 : 0.8) * h * push / per, s.Vmax);
      }
      if (m.burn && T >= m.melt) { if (s.fire <= 0) s.fire = 6; if (!drv && T > 1250) T = 1250; }
      s.T = isFinite(T) ? Math.max(T, 0) : s.T;
      // the region: while the beam is on it is dragged along with the core; otherwise it gives its heat to the bulk, the
      // air and as light (and takes it back, if cold)
      const g = geom(m, s.R);
      let Tr = implicitT(s.Tr, h, Gc * (s.T - s.Tr), g.C, g.G, T0, 10 * g.A, g.A);
      if (!isFinite(Tr)) Tr = s.Tr;
      if (drv) Tr = approach(Tr, s.T, h);
      // it spreads: by diffusion while the beam is on, and by as much as the heat it holds needs (the same heat in more
      // material is cooler). Spread conserves the energy.
      let Rn = Math.max(s.R, Math.sqrt((1.6 * r) ** 2 + 4 * alpha * s.on));
      if (drv) Rn = Math.max(Rn, 2.5 * r); else Rn = Math.max(Rn, radiusFor(m, Math.abs(g.C * (Tr - T0)) / (Tr >= T0 ? 1500 : 200)));
      Rn = Math.min(Rn, s.Rcap);
      if (Rn > s.R * 1.0002) { if (!drv) Tr = T0 + (Tr - T0) * g.C / geom(m, Rn).C; s.R = Rn; }
      s.Tr = Tr;
    }
    if (s.T > s.Tp) s.Tp = s.T;
    s.age += dt;
    // phases, set by the temperature. Heat flowing out of a hot spot falls off roughly as 1/distance, so material is
    // molten out to r (T - T0) / (Tm - T0) and boils out to r (T - T0) / (Tb - T0): just past the melting point only a
    // small pool, a thousand times hotter and everything for a long way round turns to gas. Each front creeps out to
    // its edge, faster the hotter the spot. Wood and plastic char first; the carbon left goes to gas near 3,900 K.
    const tp = s.tg.part;
    if (drv && s.kind === 'part' && tp && !tp.spent) {
      const Tm = m.melt, Tb = m.burn ? 3900 : m.boil;
      if (s.T > Tm) s.Fm = Math.min(Math.min(r * (s.T - T0) / Math.max(Tm - T0, 1), s.Rmax * 1.5), (s.Fm || 0) + dt * 0.002 * Math.sqrt(s.T / Tm));
      if (s.T > Tb) s.Fv = Math.min(Math.min(r * (s.T - T0) / Math.max(Tb - T0, 1), s.Rmax * 1.5), (s.Fv || 0) + dt * 0.006 * Math.sqrt(s.T / Tb));
      const fr = Math.max((s.Fm || 0) * 1.2, (s.Fv || 0) * 1.3);
      if (fr > s.Rcap) s.Rcap = Math.min(fr, s.Rmax);
      // the gas front has crossed the whole part: there is nothing left of it
      if ((s.Fv || 0) >= s.Rmax * 0.98 || (s.T > Tb && s.hole && s.hole.r >= s.Rmax * 0.98)) {
        const w = o.world();
        tp.spent = { t: -Infinity, shot: w ? w.shots : 0, laser: true };
        s.spent = tp; s.dirty = true;
        if (o.puff) for (let i = 0; i < 4; i++) o.puff(s.pt.x + (Math.random() - 0.5) * s.Rmax * 0.3, s.pt.y + i * s.Rmax * 0.1, s.pt.z, i < 2 ? '#e9e4ff' : '#c9c2b8', Math.min(s.Rmax, 3) * (0.35 + i * 0.12), i < 2 ? { max: 0.6, op: 0.6 } : { max: 2, op: 0.25 });
      }
    }
    // cold, mirrored on heat. Counted in powers of ten from the room, 0 K sits as far below (capped at the same ten and a
    // half) as 10 trillion K sits above, so a spot driven to 0 K sends its cold out as fast as that gas front races
    // through a part, and everything round it freezes; milder cold spreads slower, like milder heat. The front gathers
    // speed as the spot itself gets colder.
    if (drv && Tt < T0 - 1 && s.kind !== 'person') {
      const kT = Math.min(Math.log10(T0 / Math.max(Tt, 1e-9)), Math.log10(1e13 / T0));
      const k = kT * Math.min(Math.max((T0 - s.T) / (T0 - Tt), 0), 1);
      s.Fc = Math.min(COLD_MAX, (s.Fc || 0) + dt * 0.006 * Math.sqrt(T0 * 10 ** k / 3134));
      if (s.Fc > s.Rcap) s.Rcap = s.Fc;
      if (s.Fc > s.R) s.R = s.Fc;
    }
    // under ~80 K the air itself condenses on the cold surface and runs off as liquid air (pale blue drops)
    // (while the beam holds it there and a few seconds after: past that the frost has sealed the surface)
    if (s.Tr < 80 && o.drip && s.kind !== 'person' && clock - s.lastHit < 5) {
      s.airAcc = (s.airAcc || 0) + dt * Math.min(6, 1 + (s.R || 0) * 0.6);
      const k = Math.min(Math.floor(s.airAcc), 4);
      if (k >= 1) { s.airAcc -= k; o.drip({ x: s.pt.x, y: s.pt.y, z: s.pt.z, n: k, size: Math.min(Math.max(s.r * 0.25, 0.003), 0.02), T: s.Tr, cold: true }); }
    }
    // a part melted through: the crater is a real hole in it (it grows a step at a time, up to the part's own size)
    if ((s.V > 0 || s.Fv > 0 || s.Fm > 0) && s.kind === 'part' && s.tg.part) {
      const prev = s.hole ? s.hole.r : 0;
      const R = Math.min(Math.max(Math.cbrt(3 * s.V / (2 * Math.PI)), s.Fv || 0, (s.Fm || 0) * 0.6), s.Rmax, Math.max(prev, 2e-4) * 1.3 + 0.002);
      if (!s.hole && R > 2e-4) {
        const p = s.tg.part, w = o.world();
        s.hole = { x: s.pos.x, y: s.pos.y, z: s.pos.z, r: R, t: -Infinity, shot: w ? w.shots : 0, kind: m.burn ? 'burn' : 'melt', laser: true };
        p.holes.push(s.hole); s.holeR0 = 0;
      }
      if (s.hole) { s.hole.r = Math.max(R, s.hole.r); if (s.hole.r > (s.holeR0 || 0) * 1.04 + 1e-4) { s.holeR0 = s.hole.r; s.dirty = true; } }
    }
    // molten metal and rock: droplets run out of the pool and fall (more the more melted); above the boiling point it
    // leaves as vapour instead
    if (s.kind === 'part' && !m.burn && s.T > m.melt && o.drip) {
      const gas = s.T > m.boil;
      s.dripAcc += (s.V - V0) * (gas ? 0.15 : 0.7) / DROP_V + (gas ? 0 : dt * 5 * Math.min(1, r / 0.01));
      const k = Math.min(Math.floor(s.dripAcc), 6);
      if (k >= 1) {
        s.dripAcc -= Math.floor(s.dripAcc); s.drops += k;
        o.drip({ x: s.pt.x, y: s.pt.y, z: s.pt.z, n: k, size: Math.min(Math.max(r * 0.2, 0.0025), 0.02), T: s.T, boil: m.boil });
      } else if (s.dripAcc > 50) s.dripAcc = 0;
    }
    // a person's skin: burns get worse with the heat
    if (s.kind === 'person' && s.tg.grp != null) {
      if (s.T >= 620) s.hot += dt;
      const lvl = s.hot > 2 ? 4 : s.T >= 470 ? 3 : s.T >= 373 ? 2 : s.T >= 330 ? 1 : 0;
      if (lvl > s.hl) { s.hl = lvl; o.hurt(s.tg.grp, lvl, s.tg.zone ? { [s.tg.zone]: lvl } : null); }
    }
    if (drv) s.lastHit = clock;
  }

  let clock = 0, lastRefresh = 0, fxT = 0;
  const cur = { tg: null, s: null };
  // beam: { on, cx, cy, Tt: the temperature (K) it drives what it touches to, w metres }
  const V3b = new THREE.Vector3(), V3c = new THREE.Vector3();
  function step(dt, b) {
    clock += dt;
    let hitInfo = null;
    if (b && b.on) {
      const t = o.target(b.cx, b.cy);
      cur.tg = t;
      const r = Math.max(b.w / 2, 5e-4);
      let s = null;
      if (t && t.tg) {
        s = spotFor(Object.assign({}, t.tg, { pt: t.pt, T: t.T }), r);
        s.pt.copy(t.pt);
        heat(s, dt, b.Tt, clock);
        hitInfo = s;
      }
      cur.s = s;
      // the beam goes on through a hole it made, but the gas and plasma filling that hole soak up the beam (laser
      // drillers call it plasma shielding), so the walls of the hole go on heating: a part keeps climbing towards the
      // target even after the beam is through it
      cur.thru = [];
      if (t) {
        const A = camera.position, B = t.pt, AB = V3b.copy(B).sub(A), L2 = AB.lengthSq();
        for (const q of spots) {
          if (q === s || !q.hole || q.kind !== 'part' || q.spent || !(q.lastHit > clock - 0.3) || L2 < 1e-12) continue;
          const u = V3c.copy(q.pos).sub(A).dot(AB) / L2;
          if (u <= 0 || u >= 1) continue;
          if (V3c.copy(A).addScaledVector(AB, u).distanceTo(q.pos) < q.hole.r * 1.1 + q.r) { heat(q, dt, b.Tt, clock); cur.thru.push(q); }
        }
      }
      drawBeam(t ? t.pt : null, b, s, dt);
      // the hole the beam runs through boils on: its gas pours out round the beam
      for (const q of cur.thru) {
        const Tb = q.m.burn ? 3900 : q.m.boil;
        if (q.T > Tb && o.puff && Math.random() < dt * 12) {
          const g = 1 + Math.min(Math.log10(q.T / Tb), 6) * 0.6, R = Math.max(q.hole.r, q.r * 4);
          const Rp = Math.min(R, 1.5) * Math.min(g, 2);
          o.puff(q.pos.x, q.pos.y, q.pos.z, q.T > 1e4 ? '#e9e4ff' : null, Rp * 0.8, { fire: q.T <= 1e4, max: 0.4, op: 0.55 });
          o.puff(q.pos.x, q.pos.y + Rp * 0.5, q.pos.z, '#b9b2a8', Rp * 1.2, { max: 1.4, op: 0.22 });
        }
      }
    } else { beam.visible = false; cur.s = null; cur.thru = []; }
    // everything else cools back (or warms back) towards the room
    for (const s of spots) if (s !== cur.s && !(cur.thru && cur.thru.includes(s))) heat(s, dt, null, clock);
    // a hole that grew: the parts (and the physics) have to know
    if (spots.some(s => s.dirty) && clock - lastRefresh > 0.08) { for (const s of spots) s.dirty = false; lastRefresh = clock; o.holesChanged(); }
    upload();
    const busy = (b && b.on) || spots.some(s => Math.abs(s.T - T0) > 2 || Math.abs(s.Tr - T0) > 2 || s.fire > 0);
    const slow = busy && !(b && b.on) && !spots.some(s => s.fire > 0 || Math.abs(s.T - s.Tr) > 40 || s.T > s.m.melt);
    return { busy, slow, spot: hitInfo };
  }
  // each spot is drawn as its heated region and, while the core is clearly hotter (or colder), a small core on top
  function upload() {
    const L = spots.slice().sort((a, b) => score(b) - score(a));
    const U = LASER_U;
    let k = 0; upE = [];
    for (const s of L) {
      if (k >= NL) break;
      // at least as deep as the part is thick (the crater wall is far from the surface point), at least the crater
      const tk = s.tg.part && isFinite(s.m.thick) ? Math.min(s.m.thick, 0.3) * 1.1 : 0, hr = Math.max(s.hole ? s.hole.r * 1.4 : 0, tk);
      const ent = (rr, T) => {
        if (k >= NL) return;
        // the shader works in float32: past 1e7 K it is white anyway, and sums of 1e12 would overflow
        U.uLs.value[k].set(s.pos.x, s.pos.y, s.pos.z, rr); U.uLk.value[k].set(Math.min(T, 1e7), Math.min(s.Tp, 1e7), 0, 0);
        upE.push({ x: s.pos.x, y: s.pos.y, z: s.pos.z, r: rr, T }); k++;
      };
      ent(Math.max(s.R * 1.15, hr), s.Tr);
      if (Math.abs(s.T - s.Tr) > 120) ent(Math.max(s.r * 1.15, hr), s.T);
    }
    U.uNL.value = k;
  }
  let upE = [];
  const score = s => Math.max(Math.abs(s.T - T0), Math.abs(s.Tr - T0)) + 0.3 * (s.Tp - T0) + (s.hole ? 500 : 0);
  // temperature at a point, given what is there without the laser (Tb): the same mix the shaders draw
  function Tat(p, Tb) {
    let best = 0;
    for (const q of upE) {
      const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      if (d >= q.r) continue;
      let f = 1 - d / q.r; f = f * f * (3 - 2 * f);
      const c = (q.T - Tb) * f; if (Math.abs(c) > Math.abs(best)) best = c;
    }
    return Math.max(0, Tb + best);
  }
  function drawBeam(pt, b, s, dt) {
    const camPos = camera.position;
    const end = pt ? V2.copy(pt) : V2.set(b.ndcX || 0, b.ndcY || 0, 0.5).unproject(camera).sub(camPos).normalize().multiplyScalar(60).add(camPos);
    const d = camPos.distanceTo(end);
    // the emitter: just under the middle of the view, so the beam leaves from the player's eye line
    const org = V1.set(0, -0.62, 0.5).unproject(camera).sub(camPos).normalize().multiplyScalar(Math.max(Math.min(d * 0.1, 2), camera.near * 6)).add(camPos);
    const dir = end.clone().sub(org), len = dir.length(); if (len < 1e-9) { beam.visible = false; return; }
    dir.divideScalar(len);
    const heatMode = s ? s.dir > 0 : b.Tt > T0, lg = Math.min(Math.log10(Math.max(b.Tt, 10)) + 1, 14);
    const col = heatMode ? new THREE.Color(1, 0.3 + 0.05 * lg, 0.12) : new THREE.Color(0.45, 0.85, 1);
    const rc = Math.max(b.w / 2, d * 0.0011) * (0.8 + 0.08 * lg);
    for (const m of [core, glow]) { m.position.copy(org).addScaledVector(dir, len / 2); m.quaternion.setFromUnitVectors(UP, dir); }
    const fl = 0.85 + 0.15 * Math.random();
    core.scale.set(rc * 0.45, len, rc * 0.45); core.material.color.setRGB(1, 1, 1).lerp(col, 0.35).multiplyScalar(1.4 * fl);
    glow.scale.set(rc * 2.2, len, rc * 2.2); glow.material.color.copy(col).multiplyScalar(0.55 * fl);
    flare.position.copy(end).addScaledVector(dir, -Math.min(d * 0.01, 0.05));
    const T = s ? s.T : T0, hotGlow = T > 900 ? Math.min(2.5, (T - 900) / 800) : 0;
    flare.scale.setScalar(Math.max(rc * 10, d * 0.02) * (1 + hotGlow * 0.6) * fl);
    flare.material.color.copy(col).lerp(new THREE.Color(1, 0.95, 0.85), Math.min(1, hotGlow * 0.5)).multiplyScalar(0.9 + hotGlow * 0.4);
    beam.visible = true;
    // sparks, smoke, steam, mist
    fxT -= dt;
    if (s && pt && fxT <= 0) {
      fxT = 0.06;
      const n = camPos.clone().sub(end).normalize(), m = s.m, S = Math.max(s.r * 4, d * 0.004);
      if (heatMode && s.T >= m.melt * 0.95 && !m.burn) o.spark(end.x, end.y, end.z, n.x, n.y, 3 + Math.round(lg), 1.3, S * 6);
      if (s.fire > 0 || (m.burn && s.T > 480)) o.puff(end.x, end.y, end.z, s.fire > 0 ? '#3a3632' : '#77706a', S * 1.5, { max: 1.6, op: 0.4 });
      if (s.fire > 0) o.puff(end.x, end.y + S * 0.5, end.z, null, S * 1.2, { fire: true, max: 0.35, op: 0.8 });
      // boiling off: metal vapour, bright where it leaves and dull grey as it cools
      const Tb = m.burn ? 3900 : m.boil;
      if (heatMode && s.kind === 'part' && s.T > Tb) {
        const g = 1 + Math.min(Math.log10(s.T / Tb), 6) * 0.6, Fv = Math.max(s.Fv || 0, S);
        o.puff(end.x, end.y, end.z, s.T > 1e4 ? '#e9e4ff' : null, Math.min(Fv * 1.2, S * 1.3 * g * 3), { fire: s.T <= 1e4, max: 0.45, op: 0.85 });
        o.puff(end.x, end.y + S * 0.4 * g, end.z, '#b9b2a8', S * 1.8 * g, { max: 1.5, op: 0.35 });
      }
      if (!heatMode && s.T < 250) {
        const g = 1 + Math.min(Math.log10(T0 / Math.max(s.T, 1e-9)), 10.5) * 0.25;
        o.puff(end.x, end.y - S * 0.3, end.z, '#eef6ff', Math.min(Math.max(s.Fc || 0, S) * 0.5, S * 1.4 * g * 3), { max: 1.4, op: 0.3 });
      }
    }
  }
  function clear() {
    for (const s of spots) if (s.hole && s.tg.part) { const i = s.tg.part.holes.indexOf(s.hole); if (i >= 0) s.tg.part.holes.splice(i, 1); }
    for (const s of spots) if (s.spent && s.spent.spent && s.spent.spent.laser) s.spent.spent = null;
    spots = []; upload(); beam.visible = false;
  }
  // forget the spots without touching the parts (the world was rebuilt or repaired: its holes are gone already)
  function reset() { spots = []; upload(); beam.visible = false; }
  return { step, Tat, clear, reset, spots: () => spots, hide: () => { beam.visible = false; } };
}
