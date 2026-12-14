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
  w = 0.0; T = 293.0; P = 293.0; float sw = 0.0, st = 0.0;
  for (int i = 0; i < ${NL}; i++) {
    if (i >= uNL) break;
    float r = uLs[i].w; vec3 q = p - uLs[i].xyz; float d2 = dot(q, q);
    if (d2 >= r * r) continue;
    float f = 1.0 - sqrt(d2) / r; f = f * f * (3.0 - 2.0 * f);
    w = max(w, f); sw += f; st += f * uLk[i].x; P = max(P, 293.0 + (uLk[i].y - 293.0) * f);
  }
  if (sw > 0.0) T = st / sw;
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

// o: { scene, camera, Phys, target(cx, cy), Tat, spark, puff, hurt, holesChanged, world() }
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
      spots.forEach((s, i) => { const sc = Math.abs(s.T - T0) + 0.2 * (s.Tp - T0) + (s.hole ? 1e5 : 0) + (s.fire > 0 ? 1e5 : 0); if (sc < bs) { bs = sc; bi = i; } });
      spots.splice(bi, 1);
    }
    const T = Math.max(4, tg.T || T0);
    const s = { key: tg.key, kind: tg.kind, pos: tg.rest.clone(), pt: tg.pt.clone(), r, T, Tp: T, m: matOf(tg), tg, hole: null, V: 0, fire: 0, hl: 0, hot: 0, age: 0, lastHit: 0 };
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
  // one spot over dt seconds with Pin watts going in (negative: taken out)
  function heat(s, dt, Pin, clock) {
    const m = s.m, r = s.r, thin = m.thick < r;
    const C = m.rho * m.c * (thin ? Math.PI * r * r * m.thick : 2 / 3 * Math.PI * r * r * r);
    const G = (thin ? 3 * Math.PI * m.k * m.thick : 2 * Math.PI * m.k * r) + 12 * Math.PI * r * r * (thin ? 2 : 1);
    const A = Math.PI * r * r * (thin ? 2 : 1);
    // burning keeps itself going for a while: the wood or paper is the fuel
    let P = Pin;
    if (s.fire > 0) { P += Math.max(0, 1100 - s.T) * G * 1.2 + 40 * A * 1e3; s.fire -= dt; }
    const n = Math.max(1, Math.min(40, Math.ceil(dt * G / Math.max(C, 1e-12) * 4)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const rad = 0.85 * SIGMA * (s.T ** 4 - T0 ** 4) * A;
      let T = (s.T + h / C * (P - rad + G * T0)) / (1 + h * G / C);
      if (!isFinite(T)) T = s.T;
      // melting (or burning away): past the melting point most of what goes in melts more of it
      const top = m.burn ? m.melt : m.melt;
      if (T > top && (s.kind === 'part' || m.burn)) {
        const ex = (T - Math.max(top, s.T)) * C;
        if (ex > 0) {
          const per = m.rho * (m.c * (top - T0) + (m.burn ? 2e6 : 3e5));
          s.V += 0.8 * ex / per;
          T = Math.max(top, s.T) + 0.2 * (T - Math.max(top, s.T));
        }
      }
      if (m.burn && T >= m.melt) { if (s.fire <= 0) s.fire = 6; T = Math.min(T, 1250); }
      T = Math.min(Math.max(T, 4), m.boil * 1.15, 4e4);
      s.T = T;
    }
    if (s.T > s.Tp) s.Tp = s.T;
    s.age += dt;
    // a part melted through: the crater is a real hole in it
    if (s.V > 0 && s.kind === 'part' && s.tg.part) {
      const R = Math.min(Math.cbrt(3 * s.V / (2 * Math.PI)), 3);
      if (!s.hole && R > 2e-4) {
        const p = s.tg.part, w = o.world();
        s.hole = { x: s.pos.x, y: s.pos.y, z: s.pos.z, r: R, t: -Infinity, shot: w ? w.shots : 0, kind: m.burn ? 'burn' : 'melt', laser: true };
        p.holes.push(s.hole); s.holeR0 = 0;
      }
      if (s.hole) { s.hole.r = R; if (R > (s.holeR0 || 0) * 1.04 + 1e-4) { s.holeR0 = R; s.dirty = true; } }
    }
    // a person's skin: burns get worse with the heat
    if (s.kind === 'person' && s.tg.grp != null) {
      if (s.T >= 620) s.hot += dt;
      const lvl = s.hot > 2 ? 4 : s.T >= 470 ? 3 : s.T >= 373 ? 2 : s.T >= 330 ? 1 : 0;
      if (lvl > s.hl) { s.hl = lvl; o.hurt(s.tg.grp, lvl, s.tg.zone ? { [s.tg.zone]: lvl } : null); }
    }
    if (Pin) s.lastHit = clock;
  }

  let clock = 0, lastRefresh = 0, fxT = 0;
  const cur = { tg: null, s: null };
  // beam: { on, cx, cy, mode: 1 heat / -1 cool, P watts, w metres }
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
        heat(s, dt, b.mode * b.P * (b.mode > 0 ? s.m.abs : 0.9), clock);
        hitInfo = s;
      }
      cur.s = s;
      drawBeam(t ? t.pt : null, b, s, dt);
    } else { beam.visible = false; cur.s = null; }
    // everything else cools back (or warms back) towards the room
    for (const s of spots) if (s !== cur.s) heat(s, dt, 0, clock);
    // a hole that grew: the parts (and the physics) have to know
    if (spots.some(s => s.dirty) && clock - lastRefresh > 0.08) { for (const s of spots) s.dirty = false; lastRefresh = clock; o.holesChanged(); }
    upload();
    return { busy: (b && b.on) || spots.some(s => Math.abs(s.T - T0) > 2 || s.fire > 0), spot: hitInfo };
  }
  function upload() {
    const L = spots.slice().sort((a, b) => score(b) - score(a)).slice(0, NL);
    const U = LASER_U;
    L.forEach((s, i) => {
      const rr = Math.max(s.r * 1.15, s.hole ? s.hole.r * 1.4 : 0);
      U.uLs.value[i].set(s.pos.x, s.pos.y, s.pos.z, rr); U.uLk.value[i].set(s.T, s.Tp, 0, 0);
    });
    U.uNL.value = L.length;
  }
  const score = s => Math.abs(s.T - T0) + 0.3 * (s.Tp - T0) + (s.hole ? 500 : 0);
  // temperature at a point, given what is there without the laser (Tb): the same mix the shaders draw
  function Tat(p, Tb) {
    let w = 0, sw = 0, st = 0;
    const U = LASER_U, n = U.uNL.value;
    for (let i = 0; i < n; i++) {
      const q = U.uLs.value[i], r = q.w, d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      if (d >= r) continue;
      let f = 1 - d / r; f = f * f * (3 - 2 * f);
      w = Math.max(w, f); sw += f; st += f * U.uLk.value[i].x;
    }
    return sw > 0 ? Tb + (st / sw - Tb) * w : Tb;
  }
  function drawBeam(pt, b, s, dt) {
    const camPos = camera.position;
    const end = pt ? V2.copy(pt) : V2.set(b.ndcX || 0, b.ndcY || 0, 0.5).unproject(camera).sub(camPos).normalize().multiplyScalar(60).add(camPos);
    const d = camPos.distanceTo(end);
    // the emitter: low and to the right of the view, as if held
    const org = V1.set(0.78, -0.82, 0.5).unproject(camera).sub(camPos).normalize().multiplyScalar(Math.max(d * 0.25, camera.near * 4)).add(camPos);
    const dir = end.clone().sub(org), len = dir.length(); if (len < 1e-9) { beam.visible = false; return; }
    dir.divideScalar(len);
    const heatMode = b.mode > 0, lg = Math.log10(Math.max(b.P, 1));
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
      if (!heatMode && s.T < 250) o.puff(end.x, end.y - S * 0.3, end.z, '#eef6ff', S * 1.4, { max: 1.4, op: 0.3 });
    }
  }
  function clear() {
    for (const s of spots) if (s.hole && s.tg.part) { const i = s.tg.part.holes.indexOf(s.hole); if (i >= 0) s.tg.part.holes.splice(i, 1); }
    spots = []; upload(); beam.visible = false;
  }
  // forget the spots without touching the parts (the world was rebuilt or repaired: its holes are gone already)
  function reset() { spots = []; upload(); beam.visible = false; }
  return { step, Tat, clear, reset, spots: () => spots, hide: () => { beam.visible = false; } };
}
