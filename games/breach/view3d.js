// BREACH 3D view: a studio range, the target as real meshes (bench plates or extruded sections), damage drawn on the
// GPU (holes cut by a shader, bores, dished plates, petals), a cutaway with a live section face, projectiles,
// fragments and impact effects. The physics stays 2D in the x-y plane at the shot's depth z; this module only draws.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as SA from './section.js';
import { makeFx } from './fx3d.js';
import { makeWreck } from './wreck.js';
import { makeLaser, laserPatch, LASER_U, LASER_GLSL } from './laser.js';
import { makeArmory } from './weapons.js';
import { DIORAMAS, dioReady, applyLook, batcher, mergeGeos, worldUV, bx as dioBox, T as DT } from './diorama.js';

const Phys = self.BreachPhys;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const coarse = matchMedia('(pointer: coarse)').matches;
const NC = 32, NS = 12, ND = 6, NH = 8;
const V3 = THREE.Vector3;

const PBR = {
  metal: { met: 0.55, rough: 0.42 }, era: { met: 0.3, rough: 0.62 }, ceramic: { met: 0, rough: 0.5 },
  glass: { met: 0.05, rough: 0.04, op: 0.3 }, polymer: { met: 0, rough: 0.45 }, fabric: { met: 0, rough: 0.92 },
  composite: { met: 0.15, rough: 0.55 }, wood: { met: 0, rough: 0.78 }, board: { met: 0, rough: 0.9 }, paper: { met: 0, rough: 0.95 },
  masonry: { met: 0, rough: 0.95 }, concrete: { met: 0, rough: 0.95 }, stone: { met: 0, rough: 0.82 }, soil: { met: 0, rough: 1 },
  fluid: { met: 0, rough: 0.08, op: 0.5 }, soft: { met: 0, rough: 0.32, op: 0.62 }, misc: { met: 0.3, rough: 0.6 },
};
const TEX_SIZE = { wood: 0.16, masonry: 0.3, concrete: 0.2, stone: 0.25, soil: 0.2, fabric: 0.03, composite: 0.05, ceramic: 0.1, era: 0.2, board: 0.15, paper: 0.05 };
const CUT_KINDS = new Set([...SA.ERASE_KINDS, 'fabric']);
const DUCT = new Set(['metal', 'polymer', 'fabric', 'composite']);
const BRITTLE = new Set(['masonry', 'concrete', 'stone', 'ceramic', 'glass', 'soil', 'era']);
const METAL_ART = new Set(['bullet', 'hp', 'ap', 'shell', 'rod', 'railslug', 'slug', 'ball', 'bb', 'pellet', 'nail', 'bolt', 'cannonball', 'spear', 'penbomb', 'bomb', 'shotshell', 'fmj', 'lead', 'apg', 'api', 'slap', 'glans', 'shellhe', 'shellap', 'shellapi', 'apcbc', 'apds', 'roddu', 'flechette', 'shotball', 'leadball', 'alball', 'shotput', 'bolt2', 'frag', 'debris']);

// ------------------------------------------------------------------ shader chunks (holes, dents)
const VERT_HEAD = `uniform vec4 uDP[${ND}];\nuniform vec4 uDD[${ND}];\nuniform int uND;\nuniform mat4 uRigI;\nvarying vec3 vWP;\n`;
const VERT_NORMAL = `#include <beginnormal_vertex>
vec3 bDisp = vec3(0.0);
for (int i = 0; i < ${ND}; i++) {
  if (i >= uND) break;
  vec3 dc = uDP[i].xyz; float dR = uDP[i].w; vec3 dd = uDD[i].xyz; float da = uDD[i].w;
  vec3 q = position - dc; q -= dot(q, dd) * dd; float r = length(q);
  if (r < dR) {
    float s = r / dR; float g = 1.0 - s * s;
    bDisp += dd * (da * g * g);
    float gp = -4.0 * s * g / dR;
    vec3 u = r > 1e-7 ? q / r : vec3(0.0);
    objectNormal = normalize(objectNormal - da * gp * dot(objectNormal, dd) * u);
  }
}`;
const FRAG_HEAD = `uniform vec4 uCA[${NC}];\nuniform vec4 uCB[${NC}];\nuniform int uNC;\nuniform vec4 uSp[${NS}];\nuniform vec4 uSk[${NS}];\nuniform int uNS;
uniform vec4 uHt[${NH}];\nuniform vec4 uHk[${NH}];\nuniform int uNH;\nvarying vec3 vWP;\nuniform float uLKind;\n${LASER_GLSL}
#define BREACH_DMG
uniform mat4 uRigI;
uniform mat4 projectionMatrix;
uniform highp sampler2D uPolyTex;
uniform int uPolyRow;
uniform int uPolyN;
uniform vec2 uZr;
uniform vec2 uZx;
// the part's own section (its polygon, kept two corners to a texel) and depth: is a point inside its solid?
vec2 bPV(int i) { vec4 t = texelFetch(uPolyTex, ivec2(i >> 1, uPolyRow), 0); return (i & 1) == 0 ? t.xy : t.zw; }
bool bSolid(vec3 q) {
  if (q.z < uZr.x || q.z > uZr.y || (q.z > uZx.x && q.z < uZx.y)) return false;
  if (uPolyN < 3) return true;
  bool c = false; vec2 a = bPV(uPolyN - 1);
  for (int i = 0; i < 4096; i++) {
    if (i >= uPolyN) break;
    vec2 b = bPV(i);
    if ((b.y > q.y) != (a.y > q.y) && q.x < (a.x - b.x) * (q.y - b.y) / (a.y - b.y) + b.x) c = !c;
    a = b;
  }
  return c;
}
float bHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bHash(i), bHash(i + vec3(1, 0, 0)), f.x), mix(bHash(i + vec3(0, 1, 0)), bHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(bHash(i + vec3(0, 0, 1)), bHash(i + vec3(1, 0, 1)), f.x), mix(bHash(i + vec3(0, 1, 1)), bHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// which hole (if any) a point is inside, by the same broken edge the surface shows (-1: solid)
int bHole(vec3 p) {
  for (int i = 0; i < ${NS}; i++) {
    if (i >= uNS) break;
    float r = uSp[i].w; if (r <= 0.0) continue;
    vec3 q = p - uSp[i].xyz; float d = length(q), jag = uSk[i].x;
    if (d > r * (1.0 + jag)) continue;
    float rr = r;
    if (jag > 0.0) { vec3 nq = q * (3.2 / r) + uSk[i].z; rr = r * (1.0 + jag * ((bNoise(nq) * 0.65 + bNoise(nq * 2.7) * 0.35) * 2.0 - 1.0)); }
    if (d < rr) return i;
  }
  return -1;
}
// colour of something glowing at temperature T (kelvin), dull red to white
vec3 bBody(float T) {
  float t = clamp((T - 650.0) / 2350.0, 0.0, 1.0);
  vec3 c = mix(vec3(0.45, 0.015, 0.0), vec3(1.0, 0.22, 0.02), smoothstep(0.0, 0.18, t));
  c = mix(c, vec3(1.0, 0.55, 0.16), smoothstep(0.14, 0.42, t));
  c = mix(c, vec3(1.0, 0.86, 0.6), smoothstep(0.38, 0.78, t));
  return mix(c, vec3(1.0, 0.97, 0.92), smoothstep(0.72, 1.0, t));
}
`;
const FRAG_CUT = `
gl_FragDepth = gl_FragCoord.z;
float bRing = 0.0, bDark = 0.0; vec3 bHot = vec3(0.0);
vec3 bP = vWP; bool bBore = false, bIn = false; vec3 bNr = vec3(0.0, 0.0, 1.0); float bAO = 1.0, bK = 1.0, bDist = 1.0;
for (int i = 0; i < ${NC}; i++) {
  if (i >= uNC) break;
  vec3 a = uCA[i].xyz; vec3 ab = uCB[i].xyz - a;
  float h = clamp(dot(vWP - a, ab) / max(dot(ab, ab), 1e-14), 0.0, 1.0);
  float d = length(vWP - a - ab * h); float r = uCA[i].w;
  if (uCB[i].w < 0.5) { if (d < r) discard; bRing = max(bRing, 1.0 - smoothstep(r, r * 2.4, d)); }
  else bDark = max(bDark, 1.0 - smoothstep(r * 0.4, r * 1.6, d));
}
for (int i = 0; i < ${NS}; i++) {
  if (i >= uNS) break;
  float r = uSp[i].w; vec3 q = vWP - uSp[i].xyz; float d = length(q); float jag = uSk[i].x; float ty = uSk[i].y;
  float ar = abs(r);
  if (d > ar * (1.0 + jag) * 1.6) continue;
  // broken, crumbly or torn edges: the radius wanders with a little 3D noise (two octaves)
  float rr = ar;
  if (jag > 0.0) { vec3 nq = q * (3.2 / ar) + uSk[i].z; rr = ar * (1.0 + jag * ((bNoise(nq) * 0.65 + bNoise(nq * 2.7) * 0.35) * 2.0 - 1.0)); }
  if (r > 0.0) {
    if (d < rr) { bIn = true; continue; }
    bRing = max(bRing, (ty > 1.5 ? 0.85 : 1.0) * (1.0 - smoothstep(rr, rr * (ty > 1.5 ? 1.25 : 1.4), d)));
    // a hole still opening (or just opened) under great heat: its edge glows, white where it is hottest
    float hw = uSk[i].w;
    if (hw > 0.0) bHot = max(bHot, bBody(900.0 + 2900.0 * hw) * hw * 5.0 * (1.0 - smoothstep(rr, rr * 1.32 + 0.0015, d)));
  }
  else if (ty > 2.5) bDark = max(bDark, 0.97 * (1.0 - smoothstep(rr * 0.55, rr, d)));
  else bDark = max(bDark, 0.85 * (1.0 - smoothstep(rr * 0.3, rr, d)));
}
// a hole is a hole in something solid: looking into it you see its wall, where the line of sight comes out of the
// hole (holes that overlap taken together) and back into the material. If that point is no longer inside this part
// (the hole runs right through), there is nothing of this part to see there.
if (bIn) {
  bool bMov = false;
#ifdef BREACH_WRECK
  bMov = vBodyMov > 0.5;
#endif
  if (bMov || !gl_FrontFacing) discard;
  vec3 ro = (uRigI * vec4(cameraPosition, 1.0)).xyz; float tP = length(vWP - ro); vec3 rd = (vWP - ro) / tP;
  float s = 0.0; int hit = -1;
  for (int it = 0; it < 6; it++) {
    bool ch = false;
    for (int i = 0; i < ${NS}; i++) {
      if (i >= uNS) break;
      float r = uSp[i].w; if (r <= 0.0) continue;
      float rB = r * (1.0 + uSk[i].x) * 1.02;
      vec3 oc = vWP - uSp[i].xyz; float b = dot(oc, rd); float h = b * b - (dot(oc, oc) - rB * rB);
      if (h <= 0.0) continue;
      float sq = sqrt(h), s0 = -b - sq, s1 = -b + sq;
      if (s0 <= s && s1 > s) { s = s1; hit = i; ch = true; }
    }
    if (!ch) break;
  }
  if (hit < 0) discard;
  // the line of sight is out of every hole by s (their largest radii); where it really comes out is the broken wall
  // itself: step along, then halve in on it
  { float sa = 0.0, sb = s;
    for (int k = 1; k <= 10; k++) { float t = s * float(k) / 10.0; if (bHole(vWP + rd * t) < 0) { sb = t; break; } sa = t; }
    for (int k = 0; k < 10; k++) { float m = 0.5 * (sa + sb); if (bHole(vWP + rd * m) >= 0) sa = m; else sb = m; }
    int hi = bHole(vWP + rd * sa); if (hi >= 0) hit = hi;
    s = sb; }
  vec3 q = vWP + rd * s;
  bool ok = bSolid(q);
  for (int i = 0; i < ${NC}; i++) {
    if (i >= uNC) break;
    if (uCB[i].w > 0.5) continue;
    vec3 a = uCA[i].xyz; vec3 ab = uCB[i].xyz - a;
    float hh = clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-14), 0.0, 1.0);
    if (length(q - a - ab * hh) < uCA[i].w) ok = false;
  }
  float sc = (tP + s) / tP;
#if NUM_CLIPPING_PLANES > 0
  for (int i = 0; i < UNION_CLIPPING_PLANES; i++) { vec4 pl = clippingPlanes[i]; if (dot(vClipPosition * sc, pl.xyz) > pl.w) ok = false; }
#endif
  if (!ok) discard;
  vec4 cl = projectionMatrix * vec4(-vViewPosition * sc, 1.0);
  gl_FragDepth = clamp(0.5 * cl.z / cl.w + 0.5, 0.0, 1.0);
  float ar = uSp[hit].w, rB = ar * (1.0 + uSk[hit].x);
  bK = 3.2 / ar;
  vec3 nq = q * bK + uSk[hit].z;
  bNr = normalize(normalize(uSp[hit].xyz - q) + (vec3(bNoise(nq), bNoise(nq + 7.1), bNoise(nq + 13.7)) - 0.5) * 0.9);
  // darker the deeper the line of sight runs into the hole (its chord through the hit sphere, whatever face it came in by)
  { vec3 oc = vWP - uSp[hit].xyz; float b = dot(oc, rd); float h = max(b * b - (dot(oc, oc) - rB * rB), 0.0);
    bAO = clamp(1.0 - 0.55 * sqrt(h) / rB, 0.4, 1.0); }
  bP = q; bBore = true; bRing = 0.0; bDark = 0.0; bDist = tP + s;
  float hw = uSk[hit].w;
  if (hw > 0.0) bHot = bBody(900.0 + 2900.0 * hw) * hw * 3.5;
}
// heat: glowing while hot (now), and the marks it leaves (peak): temper colours on steel, char on things that burn, soot
vec3 bGlow = bHot; float bTint = 0.0; vec3 bTintC = vec3(0.0); float bTb = 293.0;
for (int i = 0; i < ${NH}; i++) {
  if (i >= uNH) break;
  float r = uHt[i].w; float d = length(bP - uHt[i].xyz);
  if (d > r) continue;
  float f = 1.0 - d / r; f = f * f * (3.0 - 2.0 * f);
  float T = 293.0 + (uHk[i].x - 293.0) * f, Tp = 293.0 + (uHk[i].y - 293.0) * f, kind = uHk[i].z;
  bTb = max(bTb, T);
  if (T > 650.0) bGlow = max(bGlow, bBody(T) * min(pow((T - 650.0) / 650.0, 2.0) * 1.3, 9.0));
  if (kind > 1.5) {
    vec3 c = Tp < 520.0 ? vec3(0.78, 0.66, 0.42) : Tp < 560.0 ? vec3(0.55, 0.36, 0.5) : Tp < 620.0 ? vec3(0.28, 0.36, 0.62) : vec3(0.3, 0.29, 0.28);
    float a = smoothstep(470.0, 560.0, Tp) * 0.75; if (a > bTint) { bTint = a; bTintC = c; }
  } else if (kind > 0.5) { float a = smoothstep(480.0, 600.0, Tp) * 0.93; if (a > bTint) { bTint = a; bTintC = vec3(0.045, 0.038, 0.034); } }
  else { float a = smoothstep(520.0, 950.0, Tp) * 0.5; if (a > bTint) { bTint = a; bTintC = vec3(0.12, 0.11, 0.1); } }
}
// the laser: where its spots are they set the temperature (heat or frost), and leave their own marks
float bFrost = 0.0;
{ float bLw, bLT, bLP; bLas(bP, bLw, bLT, bLP);
  if (bLw > 0.0) {
    float Tn = mix(bTb, bLT, bLw);
    bGlow = mix(bGlow, max(bHot, bLGlowOf(Tn)), bLw);
    bFrost = bLFrost(Tn, bP) * bLw;
    vec4 mk = bLMark(uLKind, bLP); if (mk.a > bTint) { bTint = mk.a; bTintC = mk.rgb; }
  } }`;
// close-range grain: smooth value noise in world space, faded in only within uDet of the camera (a few per cent of the
// scene size), so a surface seen from centimetres away in the bullet cam is not a few smeared texels
const DETAIL = { value: 0.5 };
const FRAG_GRAIN = `uniform float uDet;
float bH13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float bVN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bH13(i), bH13(i + vec3(1, 0, 0)), f.x), mix(bH13(i + vec3(0, 1, 0)), bH13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(bH13(i + vec3(0, 0, 1)), bH13(i + vec3(1, 0, 1)), f.x), mix(bH13(i + vec3(0, 1, 1)), bH13(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const GRAIN = `
  if (uDet > 0.0) { float bFz = 1.0 - smoothstep(uDet * 0.3, uDet, length(vViewPosition));
    if (bFz > 0.001) { float bN = bVN(bP * 650.0) * 0.6 + bVN(bP * 2100.0) * 0.4; diffuseColor.rgb *= 1.0 + bFz * (bN - 0.5) * 0.34; } }`;
function addDamage(mat, U0) {
  const arr = n => Array.from({ length: n }, () => new THREE.Vector4());
  const U = U0 || { uCA: { value: arr(NC) }, uCB: { value: arr(NC) }, uNC: { value: 0 }, uSp: { value: arr(NS) }, uSk: { value: arr(NS) }, uNS: { value: 0 }, uDP: { value: arr(ND) }, uDD: { value: arr(ND) }, uND: { value: 0 },
    uHt: { value: arr(NH) }, uHk: { value: arr(NH) }, uNH: { value: 0 }, uRigI: { value: new THREE.Matrix4() },
    uPolyTex: POLY, uPolyRow: { value: 0 }, uPolyN: { value: 0 }, uZr: { value: new THREE.Vector2(-1e9, 1e9) }, uZx: { value: new THREE.Vector2(1e9, -1e9) }, uLKind: { value: 0 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, LASER_U); sh.uniforms.uDet = DETAIL;
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += bDisp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vWP = (uRigI * modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = FRAG_HEAD + FRAG_GRAIN + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_CUT)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  if (bBore) {\n#ifdef USE_MAP\n    { vec3 an = abs(bNr); vec2 tuv = an.x > an.y && an.x > an.z ? bP.zy : an.y > an.z ? bP.xz : bP.xy;\n      float lod = clamp(log2(max(bDist * 0.9, 1e-3)) + 0.5, 0.0, 10.0);\n      diffuseColor.rgb = diffuse * mix(textureLod(map, vMapUv, 12.0).rgb, textureLod(map, tuv * 0.8, lod).rgb, 0.85); }\n#endif\n    float bG = bNoise(bP * bK * 2.3) * 0.6 + bNoise(bP * bK * 9.0) * 0.4;\n    diffuseColor.rgb *= bAO * (0.72 + 0.5 * bG);\n  }\n  diffuseColor.rgb = mix(diffuseColor.rgb, bTintC, bTint);\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97), bFrost * 0.85);\n  diffuseColor.rgb *= (1.0 - 0.5 * bRing) * (1.0 - 0.72 * bDark);' + GRAIN)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('receiveShadow', '(receiveShadow && !bBore)'))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (bBore) normal = normalize(mat3(viewMatrix) * (transpose(mat3(uRigI)) * bNr));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - bFrost; roughnessFactor = mix(roughnessFactor, 0.92, bFrost);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += bGlow;');
  };
  mat.customProgramCacheKey = () => 'breach-dmg-7';
  return U;
}

// every part's section polygon, one row each (two corners to a texel), for the hole walls in the damage shader
const POLY = { value: new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType) };
POLY.value.needsUpdate = true;
// ------------------------------------------------------------------ small helpers
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const texBase = {};
function kindTex(kind) {
  if (!(kind in TEX_SIZE)) return null;
  if (!texBase[kind]) {
    texBase[kind] = canvasTex(96, 96, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 96); g.drawImage(SA.tile(kind), 0, 0, 96, 96); });
    texBase[kind].wrapS = texBase[kind].wrapT = THREE.RepeatWrapping; texBase[kind].anisotropy = 4;
  }
  return texBase[kind];
}
// rolled steel: soft mill-scale blotches and fine brushing, as a colour map and a roughness map
function steelTex(rough) {
  const R = Phys.rng(rough ? 'steel-r' : 'steel-c');
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = rough ? '#9a9a9a' : '#f6f6f6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = R() * w, y = R() * h, r = 8 + R() * 38, a = rough ? 0.03 + R() * 0.05 : 0.01 + R() * 0.022;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); const c = R() < 0.5 ? '0,0,0' : '255,255,255';
      gr.addColorStop(0, 'rgba(' + c + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)');
      g.fillStyle = gr; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
    }
    for (let i = 0; i < 300; i++) {
      const y = R() * h, x = R() * w, l = 20 + R() * 90, a = rough ? 0.035 : 0.014;
      g.strokeStyle = R() < 0.5 ? 'rgba(0,0,0,' + a + ')' : 'rgba(255,255,255,' + a + ')'; g.lineWidth = 0.6 + R() * 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (R() - 0.5) * 1.5); g.stroke();
      if (x + l > w) { g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + l - w, y); g.stroke(); }
    }
  });
  if (rough) t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
const STEEL = { map: null, rough: null };
function shadeHex(hex, f) { const c = new THREE.Color(hex || '#888'); return f < 0 ? c.multiplyScalar(1 + f) : c.lerp(new THREE.Color(1, 1, 1), f); }
function centroid(poly) { let x = 0, y = 0; for (const p of poly) { x += p[0]; y += p[1]; } return [x / poly.length, y / poly.length]; }
function isConvex(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], c = poly[(i + 2) % poly.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-14) continue;
    if (!s) s = Math.sign(cr); else if (Math.sign(cr) !== s) return false;
  }
  return true;
}
function disposeTree(o) {
  o.traverse(c => {
    if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose();
    if (c.material) for (const m of [].concat(c.material)) { if (m.userData.shared) continue; if (m.map && m.map.userData.own) m.map.dispose(); if (m.roughnessMap && m.roughnessMap.userData.own) m.roughnessMap.dispose(); m.dispose(); }
  });
}
function clearGroup(g) { for (const c of g.children.slice()) { g.remove(c); disposeTree(c); } }

// a little studio for reflections: grey room, big soft boxes overhead and to the side
function studioEnv() {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), new THREE.MeshBasicMaterial({ color: 0x4a4f57, side: THREE.BackSide }));
  room.position.y = 5; s.add(room);
  const panel = (w, h, pos, rot, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 0.96), side: THREE.DoubleSide })); m.position.copy(pos); m.rotation.set(rot[0], rot[1], rot[2]); s.add(m); };
  panel(10, 4, new V3(0, 10.9, 0), [Math.PI / 2, 0, 0], 3.2);
  panel(6, 6, new V3(-11.9, 5, 2), [0, Math.PI / 2, 0], 1.6);
  panel(4, 8, new V3(9, 5, -11.9), [0, 0, 0], 1.1);
  panel(8, 5, new V3(3, 5, 11.9), [0, Math.PI, 0], 1.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: 0x2a2d32 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.99; s.add(floor);
  return s;
}

// ------------------------------------------------------------------ projectile shapes (unit: length 1, diameter 1, nose at x = 0)
// A round is a list of [geometry, material] parts. Profiles are [radius, axial] with the axial running 0 (base) to 1 (nose).
const shr = o => { o.userData.shared = true; return o; };
const pmat = (col, met, rough, extra) => shr(new THREE.MeshStandardMaterial(Object.assign({ color: col, metalness: met, roughness: rough }, extra)));
// the curved nose of a profile: from (r0, y0) to (r1, y1), p fattens (1) or slims (<1) the curve
function nose(y0, y1, r0, r1, p, n) {
  const o = []; n = n || 20;
  for (let i = 1; i <= n; i++) { const u = i / n; o.push([r1 + (r0 - r1) * Math.pow(Math.max(0, 1 - u * u), p), y0 + (y1 - y0) * u]); }
  return o;
}
const BASE0 = [[0, 0], [0.44, 0], [0.5, 0.04]];
const PROFILES = {
  ogive: [[0, 0], [0.42, 0], [0.5, 0.05], [0.5, 0.55], [0.48, 0.68], [0.41, 0.8], [0.3, 0.9], [0.16, 0.97], [0, 1]],
  hp: [[0, 0], [0.42, 0], [0.5, 0.05], [0.5, 0.62], [0.45, 0.86], [0.4, 1], [0.22, 0.97], [0, 0.93]],
  slug: [[0, 0], [0.5, 0], [0.5, 0.82], [0.42, 1], [0, 1]],
  rod: [[0, 0], [0.5, 0], [0.5, 0.9], [0.18, 0.99], [0, 1]],
  rail: [[0, 0], [0.5, 0], [0.5, 0.72], [0.25, 0.95], [0, 1]],
  shaft: [[0, 0], [0.5, 0], [0.5, 0.86], [0.85, 0.89], [0, 1]],
  nail: [[0, 0], [1.2, 0], [1.2, 0.03], [0.5, 0.03], [0.5, 0.9], [0, 1]],
  rpg: [[0, 0], [0.5, 0], [0.5, 0.6], [0.95, 0.68], [0.95, 0.8], [0.55, 0.93], [0.12, 1], [0, 1]],
  missile: [[0, 0], [0.5, 0], [0.5, 0.8], [0.35, 0.93], [0.12, 0.99], [0, 1]],
  bomb: [[0, 0], [0.25, 0], [0.47, 0.16], [0.5, 0.3], [0.5, 0.74], [0.4, 0.91], [0.15, 0.99], [0, 1]],
  // handgun round nose, lead round nose with its heel and grease grooves, almond sling bullet
  fmj: BASE0.concat([[0.5, 0.58]], nose(0.58, 1, 0.5, 0, 0.5, 26)),
  lead: [[0, 0], [0.4, 0], [0.42, 0.03], [0.42, 0.24], [0.5, 0.27], [0.5, 0.36], [0.44, 0.38], [0.44, 0.43], [0.5, 0.45], [0.5, 0.52]].concat(nose(0.52, 1, 0.5, 0, 0.55, 26)),
  glans: (() => { const o = []; for (let i = 0; i <= 28; i++) { const u = i / 28; o.push([i === 0 || i === 28 ? 0 : 0.5 * Math.pow(Math.sin(Math.PI * u), 0.7), u]); } return o; })(),
  // artillery shells: HE with a fuze nose, solid AP shot, capped AP with a pointed ballistic hood
  shellhe: BASE0.concat([[0.5, 0.56]], nose(0.56, 0.92, 0.5, 0.15, 0.7, 16), [[0.11, 0.93], [0.11, 1], [0, 1]]),
  shellap: BASE0.concat([[0.5, 0.6]], nose(0.6, 1, 0.5, 0.1, 0.8, 18), [[0, 1]]),
  apcbc: BASE0.concat([[0.5, 0.5]], nose(0.5, 0.985, 0.5, 0.035, 0.78, 26), [[0, 1]]),
  foster: [[0, 0.3], [0.3, 0.2], [0.4, 0], [0.5, 0], [0.5, 0.58]].concat(nose(0.58, 1, 0.5, 0.2, 0.65, 14), [[0, 1]]),
  needle: [[0, 0], [0.5, 0], [0.5, 0.82]].concat(nose(0.82, 1, 0.5, 0, 0.7, 10)),
  // waisted diabolo air-rifle pellet with its hollow skirt
  pellet: [[0, 0.17], [0.3, 0.1], [0.42, 0], [0.5, 0.02], [0.5, 0.06], [0.46, 0.22], [0.31, 0.4], [0.3, 0.47], [0.44, 0.55], [0.5, 0.64]].concat(nose(0.64, 1, 0.5, 0, 0.55, 14)),
  tow: [[0, 0], [0.5, 0], [0.5, 0.86], [0.42, 0.875], [0.1, 0.89], [0.045, 0.9], [0.045, 1], [0, 1]],
  heatfs: [[0, 0], [0.5, 0], [0.5, 0.6]].concat(nose(0.6, 0.9, 0.5, 0.1, 0.75, 14), [[0.06, 0.9], [0.06, 1], [0, 1]]),
  mortar: [[0, 0], [0.11, 0], [0.11, 0.3], [0.2, 0.34], [0.5, 0.46], [0.5, 0.78]].concat(nose(0.78, 1, 0.5, 0, 0.65, 14)),
};
const ART_SHAPE = {
  bullet: 'ogive', ap: 'ogive', apg: 'ogive', api: 'ogive', slap: 'ogive', apds: 'ogive', hp: 'hp', fmj: 'fmj', lead: 'lead', glans: 'glans',
  slug: 'foster', frangible: 'slug', lgg: 'slug', rod: 'rod', roddu: 'rod', railslug: 'rail', flechette: 'needle', pellet: 'pellet',
  shell: 'ogive', shellhe: 'shellhe', shellap: 'shellap', shellapi: 'shellap', apcbc: 'apcbc',
  arrow: 'shaft', bolt: 'shaft', dart: 'shaft', pubdart: 'shaft', javelin: 'shaft', spear: 'shaft', nail: 'nail',
  rpg: 'rpg', pf: 'rpg', missile: 'missile', cruise: 'missile', hellfire: 'missile', javelinm: 'missile', kornet: 'missile', hydra: 'missile', brimstone: 'missile', nlaw: 'missile',
  tow: 'tow', heatfs: 'heatfs', bomb: 'bomb', penbomb: 'bomb', sdb: 'bomb', fab: 'bomb', mortar: 'mortar',
};
// box fins (feathers and vanes) [chord, 2 x span, thickness]; trapezoid fins and wings: n of them, chord, span, thickness, tip chord / root chord
const FINS = { arrow: [0.14, 5, 0.04], bolt: [0.12, 4, 0.05], dart: [0.16, 5, 0.04], pubdart: [0.25, 4, 0.04] };
const TRAP = {
  rod: { n: 6, c: 0.13, span: 1.9, t: 0.08, sw: 0.4 }, roddu: { n: 6, c: 0.13, span: 1.9, t: 0.08, sw: 0.4 },
  flechette: { n: 4, c: 0.22, span: 0.75, t: 0.05, sw: 0.5 },
  rpg: { n: 4, c: 0.16, span: 1.1, t: 0.05, sw: 0.5 }, pf: { n: 4, c: 0.18, span: 1.3, t: 0.05, sw: 0.5 },
  missile: { n: 4, c: 0.1, span: 1.1, t: 0.05, sw: 0.45 }, hellfire: { n: 4, c: 0.1, span: 0.9, t: 0.05, sw: 0.45 }, javelinm: { n: 4, c: 0.08, span: 0.9, t: 0.04, sw: 0.5 },
  kornet: { n: 4, c: 0.1, span: 1.0, t: 0.05, sw: 0.45 }, tow: { n: 4, c: 0.07, span: 1.0, t: 0.04, sw: 0.5 }, hydra: { n: 4, c: 0.1, span: 1.2, t: 0.04, sw: 0.4 },
  brimstone: { n: 4, c: 0.1, span: 0.9, t: 0.04, sw: 0.5 }, nlaw: { n: 4, c: 0.1, span: 1.0, t: 0.04, sw: 0.5 }, heatfs: { n: 6, c: 0.12, span: 1.0, t: 0.05, sw: 0.45 },
  cruise: { n: 4, c: 0.09, span: 1.4, t: 0.05, sw: 0.5 }, bomb: { n: 4, c: 0.2, span: 1.0, t: 0.05, sw: 0.5 }, penbomb: { n: 4, c: 0.16, span: 0.8, t: 0.05, sw: 0.5 },
  sdb: { n: 4, c: 0.08, span: 0.8, t: 0.04, sw: 0.5 }, fab: { n: 4, c: 0.2, span: 1.1, t: 0.05, sw: 0.55 }, mortar: { n: 6, c: 0.24, span: 0.42, t: 0.04, sw: 0.6, r0: 0.1 },
};
// straight wings: root x (0 = tail), chord, half-span, thickness, tip/root
const WINGS = { cruise: { x: 0.42, c: 0.17, span: 2.6, t: 0.03, sw: 0.45 }, sdb: { x: 0.5, c: 0.08, span: 1.6, t: 0.025, sw: 0.5 }, brimstone: { x: 0.45, c: 0.07, span: 0.7, t: 0.03, sw: 0.5 } };
// paint: body finish, bands [y0, y1, colour], a tip or radome [y, colour]
const COPPER = '#c9823f', YEL = '#e6c42a', RED = '#c0282d';
const LOOK = {
  ap: { tip: [0.78, '#1d1d1f'] }, apg: { tip: [0.78, '#2f9a45'] }, api: { tip: [0.8, '#1d1d1f'], bands: [[0.7, 0.785, RED]] },
  shell: { col: '#8a8c5a', met: 0.6, rough: 0.45, bands: [[0.245, 0.315, COPPER]] },
  shellhe: { col: '#5b6838', met: 0.3, rough: 0.55, bands: [[0.1, 0.2, COPPER], [0.62, 0.69, YEL]], tip: [0.93, '#9aa0a6'] },
  shellap: { col: '#222427', met: 0.45, rough: 0.5, bands: [[0.1, 0.19, COPPER]] },
  shellapi: { col: '#222427', met: 0.45, rough: 0.5, bands: [[0.1, 0.19, COPPER], [0.7, 0.77, RED]], tip: [0.86, '#0d0d0e'] },
  apcbc: { col: '#2c302f', met: 0.45, rough: 0.5, bands: [[0.1, 0.19, COPPER]], tip: [0.55, '#a8aeb3'] },
  apds: { col: '#3a3e45', met: 0.85, rough: 0.3, tip: [0.9, '#8d939a'] },
  rod: { col: '#8a9199', met: 0.6, rough: 0.34, tip: [0.9, '#b4bcc4'] }, roddu: { col: '#41444b', met: 0.5, rough: 0.45, tip: [0.9, '#5d616a'] },
  slug: { col: '#8b9097', met: 0.7, rough: 0.5 },
  lead: { col: '#8d9298', met: 0.7, rough: 0.5 }, glans: { col: '#7f858b', met: 0.7, rough: 0.5 }, pellet: { col: '#8f949a', met: 0.7, rough: 0.4 },
  flechette: { col: '#5b6068', met: 0.8, rough: 0.3 }, frangible: { col: '#8e7660', met: 0.3, rough: 0.9 },
  rpg: { col: '#5d6b4f', met: 0.2, rough: 0.55 }, pf: { col: '#59654a', met: 0.2, rough: 0.55 },
  missile: { col: '#c8cbc4', met: 0.2, rough: 0.45 },
  hellfire: { col: '#6a7552', met: 0.2, rough: 0.5, tip: [0.86, '#202326'], bands: [[0.2, 0.235, YEL], [0.55, 0.575, YEL]] },
  javelinm: { col: '#4e5347', met: 0.2, rough: 0.5, tip: [0.84, '#15181a'], bands: [[0.3, 0.325, '#d9d9d0']] },
  kornet: { col: '#66704e', met: 0.2, rough: 0.5, tip: [0.9, '#2a2d2f'], bands: [[0.3, 0.33, YEL]] },
  tow: { col: '#5c6648', met: 0.2, rough: 0.5, bands: [[0.45, 0.5, YEL], [0.14, 0.16, '#d9d9d0']] },
  hydra: { col: '#5b6740', met: 0.2, rough: 0.5, tip: [0.9, '#8f9488'], bands: [[0.78, 0.85, YEL]] },
  brimstone: { col: '#b9bfba', met: 0.2, rough: 0.4, tip: [0.9, '#ecefed'] },
  nlaw: { col: '#6a7355', met: 0.2, rough: 0.5, tip: [0.9, '#2a2d2f'] },
  heatfs: { col: '#66704f', met: 0.25, rough: 0.5, bands: [[0.7, 0.76, YEL], [0.08, 0.14, COPPER]] },
  cruise: { col: '#b8bcc0', met: 0.3, rough: 0.4, tip: [0.93, '#34383b'] },
  bomb: { col: '#4d5532', met: 0.15, rough: 0.6, bands: [[0.8, 0.85, YEL], [0.52, 0.56, YEL]] },
  fab: { col: '#68704f', met: 0.15, rough: 0.6, bands: [[0.8, 0.85, YEL], [0.45, 0.49, '#d8d8d0']] },
  penbomb: { col: '#4f5538', met: 0.25, rough: 0.5, bands: [[0.66, 0.7, YEL]] },
  sdb: { col: '#6b715f', met: 0.2, rough: 0.5, bands: [[0.8, 0.83, YEL]] },
  mortar: { col: '#566040', met: 0.2, rough: 0.55, tip: [0.95, '#9aa0a6'], bands: [[0.6, 0.65, YEL]] },
};
const projGeoCache = {};
// close-up noses: the coarse profiles above, with the curved part resampled smooth (the bullet cam gets within a few mm)
function smoothProfile(shape) {
  const P = PROFILES[shape];
  if (shape === 'ogive') {
    const out = [[0, 0], [0.44, 0], [0.5, 0.035], [0.5, 0.55]];
    for (let i = 1; i <= 30; i++) { const u = i / 30; out.push([i === 30 ? 0 : 0.5 * Math.pow(1 - Math.pow(u, 2.1), 0.6), 0.55 + 0.45 * u]); }
    return out;
  }
  if (shape === 'hp') {
    const out = [[0, 0], [0.42, 0], [0.5, 0.05], [0.5, 0.62]];
    for (let i = 1; i <= 14; i++) { const u = i / 14; out.push([0.5 - 0.1 * Math.pow(u, 1.8), 0.62 + 0.38 * Math.sin(u * Math.PI / 2)]); }
    return out.concat([[0.22, 0.97], [0, 0.93]]);
  }
  return P;
}
const V2 = (r, y) => new THREE.Vector2(r, y);
// a lathe turned to lie along x, nose at 0
function lathe(pts, seg) {
  const g = new THREE.LatheGeometry(pts, seg || 56);
  { const pp = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < pp.count; i++) uv.setY(i, pp.getY(i)); }
  g.rotateZ(-Math.PI / 2); g.translate(-1, 0, 0); g.computeVertexNormals();
  return shr(g);
}
function radAt(P, y) { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (b[1] > a[1] && y >= a[1] && y <= b[1]) return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return 0; }
// the piece of a profile between two heights, grown a hair so a painted band or tip sits proud of the body
function slice(P, y0, y1, k) {
  const pts = [V2(0, y0), V2(radAt(P, y0) * k, y0)];
  for (const p of P) if (p[1] > y0 && p[1] < y1) pts.push(V2(p[0] * k, p[1]));
  pts.push(V2(radAt(P, y1) * k, y1));
  if (y1 < 1) pts.push(V2(0, y1));
  return lathe(pts);
}
// a trapezoid fin set round the tail (or a pair of wings out at x0), merged into one geometry
function finShape(x0, c, span, t, sw, r0) {
  const s = new THREE.Shape(); const e = x0 + c * sw;
  s.moveTo(x0, r0); s.lineTo(x0 + c, r0); s.lineTo(e + c * 0.1, r0 + span); s.lineTo(x0 + c * 0.05, r0 + span); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2);
  return g;
}
function finSet(f) {
  const list = [];
  for (let i = 0; i < f.n; i++) { const g = finShape(-1, f.c, f.span, f.t, f.sw, f.r0 == null ? 0.45 : f.r0); g.rotateX(i / f.n * Math.PI * 2 + Math.PI / 4); list.push(g); }
  return shr(mergeGeos(list));
}
function wingSet(w) {
  const list = [];
  for (const s of [1, -1]) { const g = finShape(-1 + w.x, w.c, w.span, w.t, w.sw, 0.48); g.rotateX(s * Math.PI / 2); list.push(g); }
  return shr(mergeGeos(list));
}
const bandMats = {};
function bandMat(col) { return bandMats[col] || (bandMats[col] = pmat(col, col === COPPER ? 0.8 : 0.1, col === COPPER ? 0.4 : 0.55)); }
// a jacketed bullet: copper, fine turning marks, the six rifling grooves engraved along the bearing surface with
// the barrel's twist, a knurled cannelure, and the lead core showing at the base (u = round the bullet, v = base to nose)
let jacketMat = null;
function jacket() {
  if (jacketMat) return jacketMat;
  const t = canvasTex(512, 512, (g, w, h) => {
    const R = Phys.rng('jacket');
    const gr = g.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, i % 2 ? '#d98a52' : '#c9773f');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { const y = R() * h; g.strokeStyle = 'rgba(' + (R() < 0.5 ? '255,220,190' : '90,40,10') + ',' + (0.05 + R() * 0.08) + ')'; g.lineWidth = 0.6 + R(); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const vy = v => h * (1 - v);
    // engraving: six land marks, each a slanted band with a bright raised edge
    for (let k = 0; k < 6; k++) {
      const u0 = (k / 6 + 0.03) * w, du = w * 0.045, tw = w * 0.025;
      g.fillStyle = 'rgba(70,30,8,.55)'; g.beginPath(); g.moveTo(u0, vy(0.04)); g.lineTo(u0 + du, vy(0.04)); g.lineTo(u0 + du + tw, vy(0.56)); g.lineTo(u0 + tw, vy(0.56)); g.fill();
      g.strokeStyle = 'rgba(255,214,170,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(u0 + du, vy(0.04)); g.lineTo(u0 + du + tw, vy(0.56)); g.stroke();
      for (let j = 0; j < 14; j++) { const v = 0.06 + R() * 0.48, x = u0 + (v - 0.04) / 0.52 * tw + R() * du; g.strokeStyle = 'rgba(60,25,5,.4)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, vy(v)); g.lineTo(x + tw * 0.15, vy(v + 0.06)); g.stroke(); }
    }
    g.fillStyle = 'rgba(60,28,8,.6)'; g.fillRect(0, vy(0.24), w, h * 0.05);
    for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(255,200,160,.35)'; g.fillRect(x, vy(0.235), 2, h * 0.04); }
    g.fillStyle = '#6b6f73'; g.fillRect(0, vy(0.004), w, h * 0.004 + 2);
  });
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  jacketMat = new THREE.MeshStandardMaterial({ map: t, color: '#ffffff', metalness: 0.88, roughness: 0.3 });
  jacketMat.userData.shared = true;
  return jacketMat;
}
const JACKETED = new Set(['bullet', 'hp', 'ap', 'apg', 'api', 'fmj']);

// ---- balls: equirectangular textures (pole up the model's y axis), seams worked out in 3D then flattened to the map
function sphereUV(p) {
  const th = Math.acos(Math.max(-1, Math.min(1, p[1])));
  let u = Math.atan2(p[2], -p[0]) / (2 * Math.PI); if (u < 0) u += 1;
  return [u, th / Math.PI];
}
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add3 = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
function uvPath(g, w, h, pts, close, stroke) {
  const U = pts.map(sphereUV);
  for (let i = 1; i < U.length; i++) { if (U[i][0] - U[i - 1][0] > 0.5) U[i][0] -= 1; else if (U[i][0] - U[i - 1][0] < -0.5) U[i][0] += 1; }
  for (const o of [-1, 0, 1]) {
    g.beginPath(); U.forEach((q, i) => i ? g.lineTo((q[0] + o) * w, q[1] * h) : g.moveTo((q[0] + o) * w, q[1] * h));
    if (close) g.closePath(); if (stroke) g.stroke(); else g.fill();
  }
}
// the baseball / tennis ball seam: two lobes that wind round the sphere
function seamCurve(n) {
  const a = 1, b = 0.4, c = Math.sqrt(4 * a * b), R = a + b, out = [];
  for (let i = 0; i <= n; i++) { const t = i / n * 2 * Math.PI; out.push([(a * Math.cos(t) + b * Math.cos(3 * t)) / R, c * Math.sin(2 * t) / R, (a * Math.sin(t) - b * Math.sin(3 * t)) / R]); }
  return out;
}
function noiseDots(g, w, h, R, n, cols, rmax) {
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(R() * cols.length) | 0]; const r = 0.5 + R() * rmax; g.beginPath(); g.arc(R() * w, R() * h, r, 0, 7); g.fill(); }
}
const ballTex = {};
function baseballTex() {
  return ballTex.baseball || (ballTex.baseball = canvasTex(1024, 512, (g, w, h) => {
    const R = Phys.rng('baseball');
    g.fillStyle = '#efeadc'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, R, 2600, ['rgba(120,100,70,.10)', 'rgba(255,255,255,.18)', 'rgba(150,120,80,.08)'], 2.2);
    const pts = seamCurve(240);
    g.strokeStyle = 'rgba(110,80,50,.55)'; g.lineWidth = 2.2; uvPath(g, w, h, pts, false, true);
    g.strokeStyle = '#b0231c'; g.lineWidth = 3.4; g.lineCap = 'round';
    for (let i = 1; i < pts.length - 1; i += 2) {
      const P = pts[i], T = nrm([pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1], pts[i + 1][2] - pts[i - 1][2]]), S = nrm(crs(P, T));
      const a = nrm(add3(add3(P, S, 0.052), T, 0.016)), b = nrm(add3(add3(P, S, -0.052), T, -0.016));
      uvPath(g, w, h, [a, b], false, true);
    }
  }));
}
function tennisTex() {
  return ballTex.tennis || (ballTex.tennis = canvasTex(1024, 512, (g, w, h) => {
    const R = Phys.rng('tennis');
    g.fillStyle = '#c4d82a'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, R, 7000, ['rgba(255,255,170,.22)', 'rgba(110,130,10,.22)', 'rgba(230,240,120,.2)'], 1.6);
    for (let i = 0; i < 2200; i++) { g.strokeStyle = 'rgba(235,245,150,.18)'; g.lineWidth = 0.8; const x = R() * w, y = R() * h, a = R() * 6.28; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke(); }
    const pts = seamCurve(260);
    for (const [off, col, k] of [[0.06, 'rgba(70,90,0,.55)', 1], [0.045, '#f3f3e6', 1]]) {
      g.fillStyle = col;
      for (let i = 0; i < pts.length - 1; i++) {
        const P = pts[i], Q = pts[i + 1], T = nrm([Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]), S = nrm(crs(P, T));
        uvPath(g, w, h, [nrm(add3(P, S, off)), nrm(add3(Q, S, off)), nrm(add3(Q, S, -off)), nrm(add3(P, S, -off))], true, false);
      }
    }
    noiseDots(g, w, h, R, 1800, ['rgba(255,255,255,.25)', 'rgba(210,210,190,.25)'], 1.4);
  }));
}
function cricketTex(bump) {
  const key = bump ? 'cricketB' : 'cricket';
  return ballTex[key] || (ballTex[key] = canvasTex(1024, 512, (g, w, h) => {
    const R = Phys.rng('cricket');
    if (bump) { g.fillStyle = '#707070'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(0, h * 0.5 - 4, w, 8); return; }
    g.fillStyle = '#a3201f'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, R, 3600, ['rgba(60,5,5,.16)', 'rgba(220,90,70,.14)', 'rgba(90,15,10,.12)'], 2.2);
    g.fillStyle = '#4e0a0a'; g.fillRect(0, h * 0.5 - 3, w, 6);
    g.strokeStyle = '#eee3cd'; g.lineWidth = 2.6; g.lineCap = 'round';
    const circ = (lat, i, n) => { const a = i / n * 2 * Math.PI; return [Math.cos(a) * Math.cos(lat), Math.sin(lat), Math.sin(a) * Math.cos(lat)]; };
    for (const lat of [-0.12, -0.075, 0.075, 0.12]) for (let i = 0; i < 150; i++) {
      const a = circ(lat - 0.012, i, 150), b = circ(lat + 0.012, i + 0.4, 150);
      uvPath(g, w, h, [a, b], false, true);
    }
  }));
}
function golfTex(bump) {
  const key = bump ? 'golfB' : 'golf';
  return ballTex[key] || (ballTex[key] = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = bump ? '#ffffff' : '#f6f5ef'; g.fillRect(0, 0, w, h);
    const N = 380, ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * ga;
      const th = Math.acos(y), cx = (a / (2 * Math.PI) % 1) * w, cy = th / Math.PI * h;
      const ang = 0.052, ry = ang * h / Math.PI, rx = Math.min(ang * w / (2 * Math.PI) / Math.max(Math.sin(th), 0.08), w * 0.2);
      for (const o of [-w, 0, w]) {
        g.save(); g.translate(cx + o, cy); g.scale(rx, ry);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        if (bump) { gr.addColorStop(0, '#000'); gr.addColorStop(0.75, '#555'); gr.addColorStop(1, '#fff'); } else { gr.addColorStop(0, 'rgba(0,0,0,.10)'); gr.addColorStop(0.8, 'rgba(0,0,0,.20)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); }
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
      }
    }
  }));
}
function ironTex() {
  return ballTex.iron || (ballTex.iron = canvasTex(1024, 512, (g, w, h) => {
    const R = Phys.rng('iron');
    g.fillStyle = '#2d2d30'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, R, 5200, ['rgba(95,95,100,.30)', 'rgba(10,10,12,.40)', 'rgba(120,70,40,.16)'], 2.4);
    noiseDots(g, w, h, R, 60, ['rgba(110,60,35,.22)'], 14);
    g.strokeStyle = 'rgba(150,150,155,.35)'; g.lineWidth = 3;
    for (const x of [0, w / 2, w]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  }));
}
function leadTex() {
  return ballTex.lead || (ballTex.lead = canvasTex(512, 256, (g, w, h) => {
    const R = Phys.rng('leadball');
    g.fillStyle = '#82878e'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, R, 1200, ['rgba(70,74,82,.35)', 'rgba(175,180,188,.25)', 'rgba(55,58,66,.25)'], 3);
    g.strokeStyle = 'rgba(190,195,200,.35)'; g.lineWidth = 2;
    for (const x of [0, w / 2, w]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  }));
}
function iceTex() {
  return ballTex.ice || (ballTex.ice = canvasTex(512, 256, (g, w, h) => {
    const R = Phys.rng('hail');
    g.fillStyle = '#cfe8f7'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { const x = R() * w, y = R() * h, r = 8 + R() * 40; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let r = 20; r < 120; r += 18 + R() * 8) { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2 + R() * 3; g.beginPath(); g.arc(w * 0.3, h * 0.5, r, 0, 7); g.stroke(); }
  }));
}
function fleshTex(base, spots, n) {
  return canvasTex(256, 128, (g, w, h) => {
    const R = Phys.rng('flesh' + base);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, R, n, spots, 1.8);
  });
}
function threadTex() {
  const t = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#b4bac0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,44,50,.55)'; g.lineWidth = 6; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(0, i * 32 + 10); g.lineTo(64, i * 32 - 10 + 24); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(0, i * 32 + 22); g.lineTo(64, i * 32 + 2 + 24); g.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 12);
  return t;
}
// lumpy solids (hail, stone, potato, fragments)
function lumpy(geo, amp, sx, sy, sz, seed) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 9.1 + seed) * Math.cos(y * 7.3 + z * 4.1 + seed * 1.7) + 0.5 * Math.sin(z * 13.7 + x * 5.3 + seed * 2.3);
    const k = 1 + amp * n; p.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
  }
  geo.computeVertexNormals();
  return geo;
}
let sphereG = null;
function sphereGeo() { return sphereG || (sphereG = shr(new THREE.SphereGeometry(0.5, 48, 32).translate(-0.5, 0, 0))); }
function sph(mat, geo) { return [[geo || sphereGeo(), mat]]; }
const BUILD = {
  ball: () => sph(pmat('#b4bac1', 0.72, 0.24)),
  bb: () => sph(pmat('#cf8a52', 0.8, 0.26)),
  bbw: () => sph(new THREE.MeshPhysicalMaterial({ color: '#f5f5ef', roughness: 0.28, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25 })),
  paintball: () => sph(new THREE.MeshPhysicalMaterial({ map: canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#e63e8c'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, h / 2 - 1.5, w, 3); g.fillStyle = 'rgba(255,180,215,.25)'; g.fillRect(0, h / 2 - 7, w, 3); }), roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 })),
  shotball: () => sph(pmat('#9aa0a7', 0.6, 0.38)),
  leadball: () => sph(pmat('#ffffff', 0.55, 0.55, { map: leadTex() })),
  alball: () => sph(pmat('#cdd2d8', 0.75, 0.3)),
  shotput: () => sph(pmat('#b0b6bd', 0.72, 0.2)),
  cannonball: () => sph(pmat('#ffffff', 0.5, 0.72, { map: ironTex() })),
  baseball: () => sph(pmat('#ffffff', 0, 0.78, { map: baseballTex() })),
  tennis: () => sph(pmat('#ffffff', 0, 1, { map: tennisTex() })),
  cricket: () => sph(pmat('#ffffff', 0, 0.42, { map: cricketTex(false), bumpMap: cricketTex(true), bumpScale: 2.2 })),
  golf: () => sph(pmat('#ffffff', 0, 0.32, { map: golfTex(false), bumpMap: golfTex(true), bumpScale: 3 })),
  hail: () => sph(new THREE.MeshPhysicalMaterial({ map: iceTex(), color: '#eaf6ff', roughness: 0.22, metalness: 0, transparent: true, opacity: 0.86, clearcoat: 0.8 }), shr(lumpy(new THREE.SphereGeometry(0.5, 40, 28), 0.035, 1, 1, 1, 3).translate(-0.5, 0, 0))),
  stone: () => sph(pmat('#b9b09b', 0, 0.95, { flatShading: true, map: fleshTex('#b9b09b', ['rgba(90,84,70,.35)', 'rgba(230,224,205,.3)', 'rgba(60,56,48,.3)'], 900) }), shr(lumpy(new THREE.IcosahedronGeometry(0.5, 2), 0.09, 1, 0.95, 0.97, 5).translate(-0.5, 0, 0))),
  potato: () => sph(pmat('#ffffff', 0, 0.85, { map: fleshTex('#b89a68', ['rgba(80,55,25,.45)', 'rgba(210,180,130,.35)', 'rgba(60,40,15,.3)'], 500) }), shr(lumpy(new THREE.SphereGeometry(0.5, 32, 22), 0.07, 1, 0.84, 0.8, 8).translate(-0.5, 0, 0))),
  rock: () => [[shr(new THREE.DodecahedronGeometry(0.5, 0).translate(-0.5, 0, 0)), pmat('#6b5a4a', 0.1, 0.9)]],
  // fragments and wreckage: ragged steel shards
  frag: () => [[shr(lumpy(new THREE.IcosahedronGeometry(0.5, 1), 0.28, 1, 0.55, 0.8, 11).translate(-0.5, 0, 0)), pmat('#8a8f96', 0.8, 0.45, { flatShading: true })]],
  brick: () => { const g = shr(new THREE.BoxGeometry(1, 1, 1.5).translate(-0.5, 0, 0)); return [[g, pmat('#ffffff', 0, 0.95, { map: fleshTex('#b5523b', ['rgba(60,20,10,.35)', 'rgba(220,130,100,.3)', 'rgba(40,10,5,.4)'], 1400) })]]; },
  puck: () => { const g = shr(new THREE.CylinderGeometry(0.5, 0.5, 1, 44).rotateZ(Math.PI / 2).translate(-0.5, 0, 0)); return [[g, pmat('#17181a', 0, 0.82)]]; },
  // 12 ga shot column in its wad: a red plastic cup, lead shot filling it and standing out of the mouth
  shotshell: () => {
    const cup = lathe([V2(0, 0), V2(0.5, 0), V2(0.5, 0.34), V2(0.45, 0.36), V2(0.45, 0.1), V2(0, 0.1)], 40);
    const list = []; const sp = new THREE.SphereGeometry(0.13, 8, 6);
    for (let j = 0; j < 6; j++) {
      const yy = 0.16 + j * 0.14, ring = j < 4 ? 0.27 : j === 4 ? 0.2 : 0, k = ring ? 6 : 1;
      for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2 + j * 0.5; list.push(sp.clone().translate(yy - 1 + 0.02, Math.cos(a) * ring * (j === 5 ? 0 : 1), Math.sin(a) * ring)); }
      if (ring) list.push(sp.clone().translate(yy - 1 + 0.02, 0, 0));
    }
    return [[cup, pmat('#b3262b', 0, 0.5)], [shr(mergeGeos(list)), pmat('#868b92', 0.8, 0.36)]];
  },
  beanbag: () => [[shr(new THREE.SphereGeometry(0.5, 28, 18).scale(1, 0.95, 0.95).translate(-0.5, 0, 0)), pmat('#ffffff', 0, 0.95, { map: canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#d9761c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,40,0,.35)'; g.lineWidth = 1; for (let x = 0; x < w; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.fillStyle = '#f2f0e8'; g.fillRect(0, h / 2 - 3, w, 6); }) })]],
  lgg: () => [[lathe(PROFILES.slug.map(p => V2(p[0], p[1])), 40), new THREE.MeshPhysicalMaterial({ color: '#cfe4ee', roughness: 0.1, metalness: 0, transparent: true, opacity: 0.55, clearcoat: 1 })]],
  // a lost M8 bolt: hex head at the back, threaded shank, chamfered tip
  bolt2: () => {
    const m = pmat('#ffffff', 0.9, 0.34, { map: threadTex() }), hm = pmat('#aab0b6', 0.9, 0.3);
    const shaft = lathe([V2(0, 0.12), V2(0.5, 0.12), V2(0.5, 0.96), V2(0.4, 1), V2(0, 1)], 24);
    const head = shr(new THREE.CylinderGeometry(0.92, 0.92, 0.12, 6).rotateZ(-Math.PI / 2).translate(-0.94, 0, 0));
    return [[shaft, m], [head, hm]];
  },
  // a plucked chicken, breast first: body, folded wings, two drumsticks trailing, a neck stump
  chicken: () => {
    const sk = pmat('#ffffff', 0, 0.55, { map: fleshTex('#e8c98f', ['rgba(190,140,90,.35)', 'rgba(255,230,190,.4)', 'rgba(160,110,70,.25)'], 900) });
    const list = [];
    list.push(new THREE.SphereGeometry(0.5, 32, 20).scale(0.94, 0.82, 0.82).translate(-0.47, 0, 0));
    for (const s of [1, -1]) {
      list.push(new THREE.SphereGeometry(0.2, 14, 10).scale(1.5, 0.55, 0.7).rotateY(s * 0.3).translate(-0.4, 0.05, s * 0.42));
      list.push(new THREE.CylinderGeometry(0.1, 0.16, 0.42, 12).rotateZ(Math.PI / 2 + 0.25).rotateX(s * 0.35).translate(-0.8, -0.1, s * 0.22));
      list.push(new THREE.CylinderGeometry(0.045, 0.06, 0.3, 8).rotateZ(Math.PI / 2 - 0.1).rotateX(s * 0.4).translate(-0.98, -0.16, s * 0.3));
    }
    list.push(new THREE.CylinderGeometry(0.07, 0.1, 0.18, 10).rotateZ(-Math.PI / 2 - 0.5).translate(-0.12, 0.28, 0));
    return [[shr(mergeGeos(list)), sk]];
  },
  // an M67 grenade: smooth steel sphere, fuze neck, spoon lever and pull ring
  grenade: () => {
    const body = pmat('#4b5331', 0.35, 0.55), steel = pmat('#a0a6ac', 0.9, 0.3);
    const lever = new THREE.BoxGeometry(0.06, 0.5, 0.18).translate(-0.5, 0.06, 0.45);
    return [[shr(new THREE.SphereGeometry(0.5, 32, 22).translate(-0.5, 0, 0)), body], [shr(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 14).translate(-0.5, 0.55, 0)), steel], [shr(lever), steel], [shr(new THREE.TorusGeometry(0.1, 0.018, 6, 14).translate(-0.5, 0.72, 0.06)), steel]];
  },
  slap: () => {
    const P = smoothProfile('ogive');
    const sabot = new THREE.MeshPhysicalMaterial({ color: '#e0a23a', roughness: 0.2, metalness: 0, transparent: true, opacity: 0.4, depthWrite: false, clearcoat: 0.6 });
    shr(sabot);
    const core = lathe([V2(0, 0.08), V2(0.33, 0.08), V2(0.33, 0.7)].concat(nose(0.7, 0.97, 0.33, 0, 0.9, 12).map(p => V2(p[0], p[1]))), 40);
    return [[lathe(P.map(p => V2(p[0], p[1])), 56), sabot], [core, pmat('#14161a', 0.6, 0.35)]];
  },
};
BUILD.debris = BUILD.frag;
function buildShaped(art, shape) {
  const lk = LOOK[art] || {};
  const col = lk.col || SA.ART_COL[art] || '#c9823f';
  const met = lk.met != null ? lk.met : METAL_ART.has(art) ? 0.8 : 0.12, rough = lk.rough != null ? lk.rough : METAL_ART.has(art) ? 0.32 : 0.6;
  const mat = pmat(col, met, rough);
  const out = [];
  const P = smoothProfile(shape);
  const g = lathe(P.map(p => V2(p[0], p[1])), 56);
  out.push([g, JACKETED.has(art) ? jacket() : mat]);
  if (lk.tip) out.push([slice(P, lk.tip[0], 1, 1.012), pmat(lk.tip[1], 0.45, 0.45)]);
  for (const b of lk.bands || []) out.push([slice(P, b[0], b[1], 1.012), bandMat(b[2])]);
  const tr = TRAP[art];
  if (tr) out.push([finSet(tr), pmat(shadeHex(col, -0.3).getStyle(), 0.5, 0.5, { side: THREE.DoubleSide })]);
  const wg = WINGS[art];
  if (wg) out.push([wingSet(wg), pmat(shadeHex(col, -0.15).getStyle(), 0.4, 0.5, { side: THREE.DoubleSide })]);
  const f = FINS[art];
  if (f) {
    const finMat = pmat(art === 'pubdart' ? '#2a6fdb' : '#d8443a', 0, 0.7, { side: THREE.DoubleSide });
    const n = art === 'arrow' || art === 'bolt' ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const g2 = new THREE.BoxGeometry(f[0], f[1] / 2, f[2]); g2.translate(-1 + f[0] / 2 + 0.01, f[1] / 4, 0); g2.rotateX(i / n * Math.PI * 2 + Math.PI / 4); shr(g2);
      out.push([g2, finMat]);
    }
  }
  return out;
}
function projParts(art) {
  if (projGeoCache[art]) return projGeoCache[art];
  let out;
  if (BUILD[art]) out = BUILD[art]();
  else if (ART_SHAPE[art]) out = buildShaped(art, ART_SHAPE[art]);
  else { const g = shr(new THREE.SphereGeometry(0.5, 40, 24).translate(-0.5, 0, 0)); out = [[g, pmat(SA.ART_COL[art] || '#c9823f', METAL_ART.has(art) ? 0.8 : 0.12, METAL_ART.has(art) ? 0.32 : 0.6)]]; }
  return (projGeoCache[art] = out);
}
function makeProjMesh(art) {
  const grp = new THREE.Group();
  for (const [g, m] of projParts(art)) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; grp.add(mesh); }
  return grp;
}

// ------------------------------------------------------------------ the view
export function createView(canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  // drawn at no more than 1.25x (a 4K screen at 150% is 2.25x the pixels of 1x, and every pixel runs the lighting);
  // while frames take too long the ratio steps down, and it goes back up when things are still
  const PR_BASE = Math.min(devicePixelRatio || 1, 1.25), PR_MIN = Math.min(PR_BASE, 0.75);
  let prNow = PR_BASE, prSlow = 0, prFast = 0, prLast = 0, quietN = 0, forceDraw = true;
  renderer.setPixelRatio(prNow);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  let dtAvg = 1 / 60, shadowTick = 0;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.002, 600);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.1; controls.screenSpacePanning = true; controls.zoomToCursor = true;
  controls.maxPolarAngle = Math.PI * 0.94;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studioEnv(), 0.035).texture;
  scene.environmentIntensity = 0.9;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xe8eefc, 0x2a2420, 0.5); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4e6, 2.3); key.castShadow = true;
  const SM = coarse ? 1024 : 2048; key.shadow.mapSize.set(SM, SM); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xbfd4ff, 1.0); scene.add(rim, rim.target);
  const flash = new THREE.PointLight(0xffbe7a, 0, 0, 2); scene.add(flash);

  const gridTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.30)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
  });
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.anisotropy = 8;
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.93, metalness: 0, map: gridTex });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  let stars = null;

  const tgroup = new THREE.Group(), dgroup = new THREE.Group(), pgroup = new THREE.Group(), fgroup = new THREE.Group(), xgroup = new THREE.Group();
  scene.add(tgroup, dgroup, pgroup, fgroup, xgroup);
  // the diorama around the target (diorama.js): its materials (clipped by the cutaway too), the section faces of the
  // pieces that cross the cut outside the slice's own section, the camera it asks for
  // bullet cam: the camera rides a few lengths from the round (main.js poses it each frame), with the near plane and
  // the orbit limits brought in to millimetres while it is on
  let bcamOn = false, bcamL = 0.01, motes = null, prevG = null, prevArt = null;
  let xmats = [], xcaps = [], dressView = null, dressOn = true, dressed = false, groundY = null, groundCol = null;
  // the diorama's plinth (set by kit.plinth) and the strip of it laid on under a gun longer than the scene
  let plinth = null, padM = null;
  // where loose things come to rest: the diorama's ground when it has one (not in the cutaway: its front half is gone)
  const gy = () => groundY != null && !cutOn ? groundY : floorY;
  const IDENT = new THREE.Matrix4();

  // cut plane: keeps z <= cutZ
  const cutPlane = new THREE.Plane(new V3(0, 0, -1), 0);
  let cutOn = false, cutZ = 0;

  // ---------------------------------------------------------------- state
  let T = null, S = 1, depth = 1, floorY = 0;
  const center = new V3();
  let meshes = [];
  const tubes = new Map(), petalMeshes = new Map();
  // the things inside ride on rigs (one per group: a jet with its wings and wheels) so a blast can throw them
  let rigs = new Map();
  const heatBorn = new Map();
  let hclk = 0; // the heat clock (ms of view time): glows cool on it, so slow motion keeps them hot
  // holes opening over time: a blast hole grows as the shock runs through the solid (r = (E t^2 / rho)^(1/5)), a burnt
  // or melted one more slowly; rubble breaks off as the edge reaches it
  let GROW = new Map(), growing = new Set(), lastProg = null;
  // prog.fresh(shot): the holes of this round's shots open on screen; older ones are simply there
  function growOf(h, p, prog) {
    let g = GROW.get(h);
    if (g) return g;
    if (!fxLive || replaying || !(prog.fresh ? prog.fresh(h.shot) : h.shot === prog.shot) || !(h.kind === 'blast' || h.kind === 'vapor' || h.kind === 'melt' || h.kind === 'burn')) return null;
    let full, aF;
    if (h.kind === 'melt' || h.kind === 'burn') { full = 1.6; aF = 0.9; }
    else {
      const En = Math.max(h.W || 1, 1e-4) * 4.184e6, rho = (p.m && p.m.rho) || 2000;
      full = clamp(Math.sqrt(rho / En) * Math.pow(h.r, 2.5), 1e-12, 3);
      aF = clamp(0.3 + 0.12 * Math.log10(1 + (h.W || 1)), 0.3, 1.1);
    }
    // past any sane speed the hole is effectively infinite: no growth to show (Infinity x 0 would put NaN in the shader)
    if (!isFinite(h.r) || !(full > 0) || !isFinite(full) || !isFinite(aF)) return null;
    g = { h, age: 0, full, aF: reduceM ? 0.15 : aF, f: 0, rim: h.kind === 'vapor' ? 1 : h.kind === 'melt' ? 0.8 : h.kind === 'blast' ? 0.3 : 0, rimNow: 0, cool: 0, pend: [], done: false };
    g.rimNow = g.rim;
    // a wall gives way only once the fire has reached it and pushed on it a moment; until then the fire spreads over it
    if ((h.kind === 'blast' || h.kind === 'vapor') && h.W > 0 && p.poly && p.poly.length > 2) {
      const W = h.W, rfB = (env.vac ? 0.8 : 1.5) * Math.cbrt(W), tfB = Math.sqrt(1.2 / 4.184e6) * Math.pow(rfB, 2.5) / Math.sqrt(W);
      const d = Phys.pip(p.poly, h.x, h.y) ? 0 : Phys.polyNear(p.poly, h.x, h.y).d;
      const tau = tfB * (Math.min(3, Math.pow(d / rfB, d < rfB ? 2.5 : 2)) + 0.3);
      const aFb = reduceM ? 0.2 : clamp(0.34 + 0.11 * Math.log10(1 + W), 0.34, 1.25);
      const delay = env.manual ? tau : tau * aFb / tfB * full / g.aF;
      if (isFinite(delay) && delay > 0) g.age = -delay;
    }
    g.tk = mkTrack(); trRec(g.tk, FR - 1, growVals(g));
    GROW.set(h, g); growing.add(g);
    return g;
  }
  function stepGrow(dV, dS) {
    if (!growing.size) return false;
    for (const g of growing) {
      if (!g.done) {
        g.age += env.manual ? dS / env.F : dS * g.full / g.aF;
        const x = clamp(g.age / g.full, 0, 1);
        g.f = g.h.kind === 'melt' || g.h.kind === 'burn' ? Math.sqrt(x) : Math.pow(x, 0.4);
        if (x >= 1) { g.done = true; g.f = 1; }
      } else {
        g.cool += dV;
        g.rimNow = g.rim * Math.exp(-g.cool / 2.5);
      }
      if (g.pend.length) { const rr = g.h.r * g.f; g.pend = g.pend.filter(q => { if (g.done || q.d <= rr) { q.fn(); return false; } return true; }); }
      if (g.done && g.rimNow < 0.02 && !g.pend.length) growing.delete(g);
    }
    return true;
  }

  // ---------------------------------------------------------------- materials
  function makeMat(p, rep) {
    const k = p.m.kind, pb = PBR[k] || PBR.misc;
    let op = pb.op || 1;
    if (p.mid === 'pc' || p.mid === 'acrylic') op = 0.42;
    if (p.ghost) op = 0.28;
    const transp = op < 1;
    const col = p.m.color || '#8a8f96';
    const mat = new THREE.MeshStandardMaterial({
      color: col, metalness: pb.met, roughness: pb.rough, transparent: transp, opacity: op, depthWrite: !transp,
      side: THREE.DoubleSide, envMapIntensity: transp ? 1.8 : 1,
    });
    const base = kindTex(k);
    if (base && !p.ghost) {
      const t = base.clone(); t.userData.own = true; t.repeat.set(rep[0] / TEX_SIZE[k], rep[1] / TEX_SIZE[k]); t.needsUpdate = true;
      mat.map = t;
    }
    if ((k === 'metal' || k === 'era') && !p.ghost) mat.color.lerp(new THREE.Color('#c9d0d8'), k === 'metal' ? 0.42 : 0.18);
    if (k === 'metal' && !p.ghost) {
      if (!STEEL.map) { STEEL.map = steelTex(false); STEEL.rough = steelTex(true); }
      const s = 0.45, m1 = STEEL.map.clone(), r1 = STEEL.rough.clone();
      for (const t of [m1, r1]) { t.userData.own = true; t.repeat.set(rep[0] / s, rep[1] / s); t.needsUpdate = true; }
      mat.map = m1; mat.roughnessMap = r1; mat.roughness = Math.min(1, pb.rough / 0.6);
    }
    return { mat, transp, op, col, rough: pb.rough };
  }

  function partPlanes(poly) {
    if (!isConvex(poly)) return [];
    let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    const s = a > 0 ? 1 : -1, out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
      if (l < 1e-9) continue;
      const nx = dy / l * s, ny = -dx / l * s; // outward
      out.push(new THREE.Plane(new V3(-nx, -ny, 0), nx * p[0] + ny * p[1] + 0.0002));
    }
    return out;
  }

  // ---------------------------------------------------------------- target
  // the kit a diorama builds with (see diorama.js). Pieces that continue a part share its damage uniforms: ext() for the
  // rest of the structure (it stays put when the slice falls; holes are matched in world space), on() for pieces of the
  // slice itself (children of its mesh: they move, burn, vanish with it). deco()/add() are scenery with no damage.
  function dressKit(t) {
    const reg = m => { m.userData.dress = true; xmats.push(m); return m; };
    const twin = (M, L, rig) => {
      const m = reg(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: '#ffffff' }));
      applyLook(m, L);
      // a piece carrying the structure on beyond the slice draws the walls of holes only outside the slice's own slab
      // (inside it, the slice part draws them)
      if (M && M.U) addDamage(m, rig ? M.U : Object.assign({}, M.U, { uRigI: { value: IDENT }, uZr: { value: new THREE.Vector2(-1e9, 1e9) }, uZx: { value: M.U.uZr.value } }));
      m.userData.uk = (rig ? 'r' : 's') + meshes.indexOf(M);
      return m;
    };
    const plain = (L, o = {}) => { const m = applyLook(reg(new THREE.MeshStandardMaterial({ side: o.double ? THREE.DoubleSide : THREE.FrontSide, color: '#ffffff' })), L); m.userData.uk = 'p'; return m; };
    const put = (geo, mat, o = {}) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = o.shadow !== false; m.receiveShadow = true;
      return m;
    };
    const lit = L => L && L.emissive;
    const kit = {
      THREE, S, depth, floorY, coarse, def: t.def, world: t.world,
      part: label => meshes.filter(M => M.p.label === label),
      // hide a part's own mesh (its decor children stay); noCap: the cutaway does not draw it flat either (open shelving,
      // stacked bars: their 3D pieces are clipped and show their own cut)
      hide: (M, noCap) => { if (!M) return; M.mesh.geometry.setDrawRange(0, 0); if (noCap) M.p.dressSkip = true; },
      // give a slice part the same look as the diorama pieces that continue it (UVs in metres, as theirs)
      styleOf: (M, L) => { if (!M) return; worldUV(M.mesh.geometry); applyLook(M.mat, L); M.col0 = '#' + M.mat.color.getHexString(); },
      ext(M, geo, L, o = {}) {
        if (!M) return null;
        M.ext = true;
        const mat = Array.isArray(L) ? L.map(x => twin(M, x, false)) : twin(M, L, false);
        const m = put(geo, mat, o); xgroup.add(m);
        if (o.cap) { geo.computeBoundingBox(); const bb = geo.boundingBox; kit.cap(o.cap, o.capLook || (Array.isArray(L) ? L[0] : L), bb.min.z, bb.max.z, o.prio || 0); }
        return m;
      },
      on(M, geo, L, o = {}) {
        if (!M) return null;
        if (o.ext) return kit.ext(M, geo, L, o);
        const mat = L ? twin(M, L, true) : M.mat;
        const m = put(geo, mat, o); m.userData.part = M.p; M.mesh.add(m);
        return m;
      },
      deco(geo, L, o = {}) {
        if (o.uvBox) {
          const [u0, v0, u1, v1] = o.uvBox, p = geo.attributes.position, uv = geo.attributes.uv;
          for (let i = 0; i < p.count; i++) uv.setXY(i, ((o.axis === 'z' ? p.getX(i) : p.getZ(i)) - u0) / (u1 - u0), (p.getY(i) - v0) / (v1 - v0));
          uv.needsUpdate = true;
        }
        const mat = plain(L || { color: '#ffffff', rough: 0.4, metal: 0 }, o);
        if (o.map) { mat.map = o.map; mat.needsUpdate = true; }
        const m = put(geo, mat, o); xgroup.add(m);
        return m;
      },
      add(geo, L) { const m = put(geo, plain(L), { shadow: !lit(L) }); xgroup.add(m); return m; },
      // a whole object built around the slice (a car, a tank, an aircraft, a tree): drawn twice, clipped to what lies
      // in front of and behind the slice's slab (|z| > half, default depth / 2), so the slice's own section shows in
      // between. Static scenery: no damage. L may be an array for a multi-material geometry (its groups).
      around(geo, L, o = {}) {
        const h = o.half != null ? o.half : depth / 2, out = [];
        for (const s of [1, -1]) {
          const plane = new THREE.Plane(new V3(0, 0, s), -h);
          const mk = x => { const m = plain(x, { double: o.double !== false }); m.userData.clip = [plane]; m.clippingPlanes = [plane]; return m; };
          const m = put(geo, Array.isArray(L) ? L.map(mk) : mk(L), o); xgroup.add(m); out.push(m);
        }
        return out;
      },
      sign(key, text, bg, fg, x, y, z, w, h, facing, o = {}) {
        const tx = DT.sign(key, text, bg, fg, o.w || 256, o.h || 96, o.font);
        const g = new THREE.PlaneGeometry(w, h);
        if (facing === 'x-') g.rotateY(-Math.PI / 2); else if (facing === 'x+') g.rotateY(Math.PI / 2); else if (facing === 'z-') g.rotateY(Math.PI);
        g.translate(x, y, z);
        const L = { map: tx, rep: [1, 1], color: '#ffffff', rough: 0.5, metal: 0 };
        const m = o.ext && o.part ? kit.ext(o.part, g, L) : kit.deco(g, L);
        m.castShadow = false;
        if (o.emissive) { const mt = m.material; mt.emissive = new THREE.Color('#ffffff'); mt.emissiveMap = mt.map; mt.emissiveIntensity = 1.4; mt.needsUpdate = true; }
        return m;
      },
      // a section face for a piece that crosses the cut outside the slice's own section (the slice's is drawn by cap)
      cap(poly, L, z0, z1, prio = 0) {
        const g = new THREE.ShapeGeometry(new THREE.Shape(poly.map(q => new THREE.Vector2(q[0], q[1]))));
        const mat = applyLook(new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide }), L);
        mat.color.multiplyScalar(0.82);
        const m = new THREE.Mesh(g, mat); m.visible = false; m.renderOrder = 1; xgroup.add(m);
        xcaps.push({ mesh: m, z0, z1, prio });
        return m;
      },
      light(color, intensity, dist, x, y, z) { const l = new THREE.PointLight(color, intensity, dist, 2); l.position.set(x, y, z); xgroup.add(l); return l; },
      batcher,
      view(v) { dressView = v; },
      ground(y, col) { groundY = y; groundCol = new THREE.Color(col || '#6b7f4a'); },
      // the block the scene stands on: x0..x1, z0..z1, y0 (bottom) .. y1 (top), top and side looks
      plinth(o) { plinth = Object.assign({}, o, { mats: [o.side, o.side, o.top, o.side, o.side, o.side].map(L => plain(L)) }); },
    };
    return kit;
  }
  // once a diorama is built, pieces with the same parent, part, look and settings become one mesh: every twin would
  // otherwise re-upload its part's damage arrays each frame, and that per-object cost is most of a diorama's CPU time
  function compactDress() {
    const capSet = new Set(xcaps.map(c => c.mesh));
    const f4 = v => (+v).toFixed(4);
    const tex = x => x ? (x.source ? x.source.uuid : x.uuid) + '@' + [x.repeat.x, x.repeat.y, x.offset.x, x.offset.y, x.rotation].map(f4).join(',') : '';
    const sig = (o, m) => [o.renderOrder, o.castShadow, o.receiveShadow, o.frustumCulled, o.visible, Object.keys(o.geometry.attributes).sort().join(','),
      m.type, m.userData.uk || 'own' + m.uuid, (m.userData.clip || []).map(q => q.normal.z + ':' + q.constant).join(';'), tex(m.map), tex(m.emissiveMap), tex(m.normalMap), tex(m.roughnessMap), m.color ? m.color.getHexString() : '',
      f4(m.roughness), f4(m.metalness), m.emissive ? m.emissive.getHexString() : '', f4(m.emissiveIntensity || 0), m.side, m.transparent, f4(m.opacity),
      f4(m.alphaTest), m.depthWrite, m.depthTest, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.flatShading, m.vertexColors].join('|');
    const parents = [xgroup].concat(meshes.map(M => M.mesh));
    const uses = new Map(), cands = [];
    for (const par of parents) for (const o of par.children) {
      if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || capSet.has(o)) continue;
      if (par !== xgroup && !o.userData.part) continue;
      uses.set(o.geometry, (uses.get(o.geometry) || 0) + 1); cands.push([par, o]);
    }
    const groups = new Map();
    for (const [par, o] of cands) {
      const k = par.uuid + '#' + sig(o, o.material);
      let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(o);
    }
    const kept = new Set();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const geos = list.map(o => {
        o.updateMatrix();
        const ident = o.matrix.equals(IDENT);
        if (ident && uses.get(o.geometry) === 1) return o.geometry;
        const g = o.geometry.clone(); if (!ident) g.applyMatrix4(o.matrix); return g;
      });
      const first = list[0];
      first.geometry = mergeGeos(geos);
      first.position.set(0, 0, 0); first.rotation.set(0, 0, 0); first.scale.set(1, 1, 1); first.updateMatrix();
      kept.add(first.material);
      for (const o of list.slice(1)) {
        o.parent.remove(o);
        const m = o.material;
        if (!kept.has(m) && m.userData.dress) { if (m.map) m.map.dispose(); m.dispose(); xmats = xmats.filter(x => x !== m); }
      }
    }
  }
  // each part's section polygon and depth for the damage shader (hole walls are drawn only inside the solid)
  function polyTex() {
    const recs = meshes.filter(M => M.U);
    const w = Math.max(1, ...recs.map(M => Math.ceil(M.p.poly.length / 2))), h = Math.max(1, recs.length);
    const data = new Float32Array(w * h * 4);
    recs.forEach((M, row) => {
      const P = M.p.poly;
      for (let i = 0; i < P.length; i++) { const o = (row * w + (i >> 1)) * 4 + (i & 1) * 2; data[o] = P[i][0]; data[o + 1] = P[i][1]; }
      M.U.uPolyRow.value = row; M.U.uPolyN.value = P.length;
      const g = M.mesh.geometry; g.computeBoundingBox();
      const m = Math.max(1e-4, (g.boundingBox.max.z - g.boundingBox.min.z) * 0.002);
      M.U.uZr.value.set(g.boundingBox.min.z - m, g.boundingBox.max.z + m);
    });
    const old = POLY.value;
    POLY.value = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
    POLY.value.needsUpdate = true;
    for (const M of recs) M.U.uPolyTex = POLY;
    old.dispose();
  }
  function setTarget(t) {
    T = t; cutApplied = null; LZ.reset(); plinth = null; dropPad();
    clearGroup(tgroup); clearGroup(dgroup); clearGroup(xgroup); xmats = []; xcaps = []; dressView = null; dressed = false; groundY = null; groundCol = null; setMotes(null); preview(null); dcapWin = null; dcap.visible = false; lastVis = null; clearPaths(); clearFx(); clearProj(); clearRubble();
    tubes.clear(); petalMeshes.clear(); meshes = []; rigs = new Map(); people = new Map(); if (tagBox) tagBox.textContent = ''; heatBorn.clear(); solid = null; GROW = new Map(); growing.clear(); lastProg = null;
    const w = t.world, V = w.view, vw = V[2] - V[0], vh = V[3] - V[1];
    for (const p of w.parts) delete p.dressSkip;
    S = Math.hypot(vw, vh); DETAIL.value = Math.min(1, S * 0.08); center.set((V[0] + V[2]) / 2, (V[1] + V[3]) / 2, 0);
    depth = t.depth; floorY = t.floorY;
    for (const p of w.parts) {
      if (p.m.gas) continue;
      let geo, mesh, rep;
      if (t.src === 'bench') {
        const pl = t.plates[p.i], th = pl.t / 1000, duct = DUCT.has(p.m.kind);
        const sh = duct ? clamp(Math.round(pl.h / 0.007), 6, coarse ? 56 : 110) : 1, sw = duct ? clamp(Math.round(pl.w / 0.007), 6, coarse ? 56 : 110) : 1;
        geo = new THREE.BoxGeometry(th, pl.h, pl.w, 1, sh, sw);
        rep = [pl.w, pl.h];
      } else {
        const shape = new THREE.Shape(p.poly.map(q => new THREE.Vector2(q[0], q[1])));
        const d = p.content ? p.zw : p.bg ? depth * 2.6 : depth;
        geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 1, steps: 1 });
        geo.translate(0, 0, -d / 2 + (p.content ? p.zc : 0));
        rep = [1, 1];
      }
      const mm = makeMat(p, rep);
      const U = p.ghost ? null : addDamage(mm.mat);
      mesh = new THREE.Mesh(geo, mm.mat);
      if (t.src === 'bench') { const pl = t.plates[p.i], c = centroid(p.poly); mesh.position.set(c[0], c[1], 0); mesh.rotation.z = pl.ang * Math.PI / 180; }
      mesh.castShadow = !mm.transp; mesh.receiveShadow = true;
      mesh.userData.part = p;
      let rig = null;
      if (p.content) {
        rig = rigs.get(p.grp);
        if (!rig) { rig = { g: new THREE.Group(), dg: new THREE.Group(), parts: [], meshes: [], grp: p.grp }; rig.g.add(rig.dg); rigs.set(p.grp, rig); tgroup.add(rig.g); }
        rig.parts.push(p); rig.meshes.push(mesh); rig.g.add(mesh);
      } else tgroup.add(mesh);
      const k = p.m.kind;
      const tubeOK = !p.ghost && ((CUT_KINDS.has(k) && !mm.transp && p.thick > 0.0025) || (k === 'soft' && mm.transp));
      const th = Phys.therm(p);
      meshes.push({ p, mesh, mat: mm.mat, U, op0: mm.op, col0: mm.col, rough0: mm.rough, transp: mm.transp, plate: t.src === 'bench' ? t.plates[p.i] : null, planes: tubeOK ? partPlanes(p.poly) : [], tubeOK, tubeMat: null, petalMat: null,
        rig, hk: k === 'metal' ? 2 : th.burn ? 1 : 0, heat: [] });
      if (U) U.uLKind.value = k === 'metal' ? 2 : th.burn ? 1 : 0;
    }
    polyTex();
    for (const M of meshes) M.spentFx = !!M.p.spent;
    for (const rig of rigs.values()) initRig(rig);
    buildPeople();
    buildSolid();
    WR.prepare([]);
    if (dressOn && t.src !== 'bench' && !t.edited && t.def && DIORAMAS[t.def.id]) {
      try { DIORAMAS[t.def.id](dressKit(t)); compactDress(); dressed = true; WR.prepare(breakables()); }
      catch (e) { console.warn('diorama failed', e); clearGroup(xgroup); xmats = []; xcaps = []; dressView = null; for (const M of meshes) if (M.mesh.geometry.drawRange.count === 0) M.mesh.geometry.setDrawRange(0, Infinity); }
    }
    // goal zone
    if (t.src !== 'bench' && w.goal) {
      const g = w.goal, gd = depth * 0.55;
      const box = new THREE.BoxGeometry(g.w, g.h, gd);
      const gm = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.05, depthWrite: false }));
      gm.position.set(g.x + g.w / 2, g.y + g.h / 2, 0);
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineDashedMaterial({ color: 0xffd23f, transparent: true, opacity: 0.55, dashSize: S * 0.012, gapSize: S * 0.008 }));
      ed.computeLineDistances(); gm.add(ed); gm.userData.goal = true;
      tgroup.add(gm);
    }
    // studio dressing per scene
    const sc = t.scene, space = t.vacuum || sc === 'space';
    const pal = t.src === 'bench' ? ['#191c21', '#2c3138', '#34383f'] : (SA.SKY[sc] || SA.SKY.range);
    const top = space ? '#020308' : pal[0], bot = space ? '#05060c' : pal[1];
    if (scene.background && scene.background.dispose) scene.background.dispose();
    scene.background = canvasTex(4, 256, (g, cw, ch) => { const gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, cw, ch); });
    const fogCol = new THREE.Color(bot);
    scene.fog = space ? null : new THREE.Fog(fogCol, S * 3.5, S * 13);
    fogBase = null; wide = null;
    floor.visible = !space && sc !== 'sky';
    const fc = t.src === 'bench' ? '#3b3f46' : shadeHex(pal[2], -0.25).getStyle();
    floorMat.color.set(fc);
    const fsz = S * 240; floor.scale.set(fsz, fsz, 1); floor.position.set(center.x, floorY - 0.0005 * S, 0);
    const tile = SA.niceStep(S / 5); floorTile = tile; gridTex.repeat.set(fsz / tile, fsz / tile); gridTex.offset.set((center.x / tile) % 1, 0);
    if (space) {
      if (!stars) {
        const n = 1600, pos = new Float32Array(n * 3), R = Phys.rng('stars');
        for (let i = 0; i < n; i++) { const u = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - u * u); pos.set([r * Math.cos(a), u, r * Math.sin(a)], i * 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false }));
        scene.add(stars);
      }
      stars.visible = true; stars.scale.setScalar(S * 40); stars.position.copy(center);
    } else if (stars) stars.visible = false;
    // lights
    key.position.set(center.x - 1.15 * S, center.y + 1.3 * S, 0.95 * S); key.target.position.copy(center);
    const sc2 = key.shadow.camera; sc2.left = -1.3 * S; sc2.right = 1.3 * S; sc2.top = 1.3 * S; sc2.bottom = -1.3 * S; sc2.near = 0.01 * S; sc2.far = 5 * S; sc2.updateProjectionMatrix();
    rim.position.set(center.x + 1.3 * S, center.y + 0.6 * S, -1.1 * S); rim.target.position.copy(center);
    hemi.intensity = space ? 0.12 : 0.5;
    controls.minDistance = bcamOn ? bcamL * 1.2 : S * 0.015; controls.maxDistance = S * 8;
    camera.near = Math.max(0.0005, S * 0.0015); camera.far = S * 120; camera.updateProjectionMatrix();
    sizeCap();
    setCut(cutOn, cutZ);
  }

  // ---------------------------------------------------------------- cutaway: clip everything in front of the shot plane, show the section face
  const capCv = document.createElement('canvas'), capG = capCv.getContext('2d');
  let capTex = new THREE.CanvasTexture(capCv);
  const capMat = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.03, roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide });
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), capMat); cap.renderOrder = 2; cap.visible = false; scene.add(cap);
  let capTF = null;
  function sizeCap() {
    const V = T.world.view, vw = V[2] - V[0], vh = V[3] - V[1];
    const maxPx = coarse ? 1400 : 2400, s = maxPx / Math.max(vw, vh);
    capCv.width = Math.max(8, Math.round(vw * s)); capCv.height = Math.max(8, Math.round(vh * s));
    capTF = { s, ox: -V[0] * s, oy: V[3] * s };
    capTex.dispose(); capTex = new THREE.CanvasTexture(capCv); capTex.colorSpace = THREE.SRGBColorSpace; capTex.anisotropy = 8;
    capMat.map = capTex; capMat.needsUpdate = true;
    cap.scale.set(vw, vh, 1); cap.position.set((V[0] + V[2]) / 2, (V[1] + V[3]) / 2, cutZ + S * 1e-4);
  }
  const capSkip = p => p.gone || p.dressSkip || (p.raw && p.raw.who) || (p.content && Math.abs(cutZ - p.zc) > p.zw / 2);
  let lastVis = null;
  function drawCap(vis) {
    lastVis = vis;
    if (!T || !cutOn) return;
    capG.setTransform(1, 0, 0, 1, 0, 0); capG.clearRect(0, 0, capCv.width, capCv.height);
    SA.drawWorld(capG, capTF, T.world, vis, { w: capCv.width, h: capCv.height, noGhost: true, skip: capSkip });
    capTex.needsUpdate = true;
    drawDetail();
  }
  // bullet cam: a sharp copy of the section face around the hit (under a millimetre a pixel), just in front of the big one
  const dcapCv = document.createElement('canvas'), dcapG = dcapCv.getContext('2d');
  dcapCv.width = dcapCv.height = coarse ? 768 : 1280;
  const dcapTex = new THREE.CanvasTexture(dcapCv); dcapTex.colorSpace = THREE.SRGBColorSpace; dcapTex.anisotropy = 8;
  const dcapMat = new THREE.MeshStandardMaterial({ map: dcapTex, transparent: true, alphaTest: 0.03, roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide });
  const dcap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), dcapMat); dcap.renderOrder = 2; dcap.visible = false; scene.add(dcap);
  let dcapWin = null, dcapTF = null;
  function capDetail(w) {
    dcapWin = w && T && isFinite(w.s) && w.s > 0 ? w : null;
    if (!dcapWin) { dcap.visible = false; return; }
    const k = dcapCv.width / w.s; dcapTF = { s: k, ox: -(w.cx - w.s / 2) * k, oy: (w.cy + w.s / 2) * k };
    dcap.scale.set(w.s, w.s, 1); dcap.position.set(w.cx, w.cy, cutZ + S * 1.25e-4);
    drawDetail();
  }
  function drawDetail() {
    if (!dcapWin || !T || !cutOn || !lastVis) { dcap.visible = false; return; }
    dcap.visible = true; dcap.position.z = cutZ + S * 1.25e-4;
    dcapG.setTransform(1, 0, 0, 1, 0, 0); dcapG.clearRect(0, 0, dcapCv.width, dcapCv.height);
    SA.drawWorld(dcapG, dcapTF, T.world, lastVis, { w: dcapCv.width, h: dcapCv.height, noGhost: true, skip: capSkip });
    dcapTex.needsUpdate = true;
  }
  let cutApplied = null;
  function setCut(on, z) {
    cutOn = !!on; cutZ = z || 0;
    cutPlane.constant = cutZ;
    cap.visible = cutOn; cap.position.z = cutZ + S * 1e-4;
    if (!cutOn) dcap.visible = false; else if (dcapWin) { dcap.visible = true; dcap.position.z = cutZ + S * 1.25e-4; }
    for (const c of xcaps) { c.mesh.visible = cutOn && cutZ > c.z0 && cutZ < c.z1; c.mesh.position.z = cutZ - S * (0.4 - 0.1 * c.prio) * 1e-4; }
    if (cutApplied === cutOn) return; // only the plane moved: no material changes needed
    cutApplied = cutOn;
    const planes = cutOn ? [cutPlane] : [];
    for (const M of meshes) {
      M.mat.clippingPlanes = planes; M.mat.needsUpdate = true;
      if (M.tubeMat) { M.tubeMat.clippingPlanes = M.planes.concat(planes); M.tubeMat.needsUpdate = true; M.endMat.clippingPlanes = M.tubeMat.clippingPlanes; M.endMat.needsUpdate = true; }
      if (M.petalMat) { M.petalMat.clippingPlanes = planes; M.petalMat.needsUpdate = true; }
    }
    for (const m of xmats) { m.clippingPlanes = (m.userData.clip || []).concat(planes); m.needsUpdate = true; }
    for (const c of tgroup.children) if (c.userData.goal) { c.material.clippingPlanes = planes; c.material.needsUpdate = true; c.children[0].material.clippingPlanes = planes; c.children[0].material.needsUpdate = true; }
    warm();
  }
  // compile every shader variant a shot on this target can need (bores per clip-plane count, petals) when the target
  // loads, so the first impact does not hitch. Clip-plane counts only reach the shader during a real render, so the
  // warm-up meshes ride along (sub-pixel, unculled) in the next frame and are removed right after it.
  const warmPetal = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  let warmG = null;
  function warm() {
    if (warmG) scene.remove(warmG);
    const g = new THREE.Group(), seen = new Set(), planes = cutOn ? [cutPlane] : [];
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.scale.setScalar(1e-7); g.add(m); };
    for (const M of meshes) {
      if (!M.tubeOK) continue;
      tubeMats(M);
      const key = M.tubeMat.clippingPlanes.length + '|' + M.tubeMat.transparent;
      if (seen.has(key)) continue; seen.add(key);
      add(tubeGeo, M.tubeMat); add(endGeo, M.endMat);
    }
    warmPetal.clippingPlanes = planes; warmPetal.needsUpdate = true;
    add(endGeo, warmPetal);
    g.position.copy(controls.target);
    scene.add(g); warmG = g;
  }

  // ---------------------------------------------------------------- damage
  const tmpV = new V3();
  // prog(item, isChannel) -> 0..1 how much of this damage exists at the current playback time
  function updateDamage(prog) {
    if (!T) return;
    lastProg = prog;
    for (const M of meshes) {
      const p = M.p, U = M.U;
      M.mesh.visible = !M.person && !(p.spent && prog(p.spent) >= 1);
      if (!U) continue;
      const cut = CUT_KINDS.has(p.m.kind);
      const list = [];
      for (const c of p.chans) { const f = prog(c, true); if (f > 0) list.push([c, f]); }
      list.sort((a, b) => b[0].shot - a[0].shot || b[0].r - a[0].r);
      let n = 0;
      for (const [c, f] of list) {
        if (n >= NC) break;
        if (!isFinite(c.x0) || !isFinite(c.y0) || !isFinite(c.x1) || !isFinite(c.y1)) continue;
        const z = c.z || 0, dx = c.x1 - c.x0, dy = c.y1 - c.y0, len = Math.hypot(dx, dy) || 1e-9, ux = dx / len, uy = dy / len;
        const cr = Math.min(c.r, 1e4), ext = Math.min(cr * 2 + (c.ext || 0), 1e4);
        const bx = c.x0 + dx * f, by = c.y0 + dy * f, eb = f >= 1 && c.exit ? ext : 0;
        U.uCA.value[n].set(c.x0 - ux * ext, c.y0 - uy * ext, z, cr);
        U.uCB.value[n].set(bx + ux * eb, by + uy * eb, z, cut ? 0 : 1);
        n++;
      }
      U.uNC.value = n;
      let s = 0; const SP = U.uSp.value, SK = U.uSk.value, kd = p.m.kind;
      const jagB = BRITTLE.has(kd) ? 0.34 : kd === 'metal' ? 0.15 : 0.22;
      const seed = it => ((Math.abs(it.x * 12.9898 + it.y * 78.233 + (it.z || 0) * 37.719) * 437.585) % 1) * 61;
      for (const h of p.holes) {
        if (s >= NS) break; if (prog(h) < 1 || !isFinite(h.x) || !isFinite(h.y) || !(h.r >= 0)) continue;
        const melt = h.kind === 'melt' || h.kind === 'burn', g = growOf(h, p, prog);
        if (g && g.f <= 0) continue;
        SK[s].set(melt ? 0.07 : h.kind ? jagB : 0.1, melt ? 2 : 1, seed(h), g ? (g.done ? g.rimNow : g.rim) : 0); SP[s++].set(h.x, h.y, h.z || 0, Math.min(g ? h.r * g.f : h.r, 1e4));
      }
      for (const k of p.marks) {
        if (s >= NS) break; if (prog(k) < 1) continue;
        SK[s].set(k.kind === 'char' ? 0.35 : k.kind === 'crater' || k.kind === 'scab' ? 0.25 : 0, k.kind === 'char' ? 3 : 0, seed(k), 0);
        SP[s++].set(k.x, k.y, k.z || 0, -(k.kind === 'scuff' ? k.r * 0.7 : k.r));
      }
      for (const c of p.cracks) { if (s >= NS) break; if (c.r < 5 && prog(c) >= 1) { SK[s].set(0, 0, 0, 0); SP[s++].set(c.x, c.y, c.z || 0, -c.r * 0.5); } }
      U.uNS.value = s;
      M.heat = p.heat && p.heat.length ? p.heat.filter(h => prog(h) >= 1).sort((a, b) => b.T - a.T).slice(0, NH) : [];
      const craze = p.cracks.some(c => c.r > 5 && prog(c) >= 1);
      if (craze !== !!M.craze) {
        M.craze = craze;
        M.mat.opacity = craze ? Math.max(0.78, M.op0) : M.op0; M.mat.color.set(craze ? '#dde8ee' : M.col0); M.mat.roughness = craze ? 0.65 : M.rough0;
      }
      // dished plates (bench only)
      let d = 0;
      if (M.plate && p.dents && p.dents.length) {
        M.mesh.updateMatrixWorld();
        const inv = M.mesh.matrixWorld.clone().invert(), ang = -M.mesh.rotation.z, ca = Math.cos(ang), sa = Math.sin(ang);
        const ds = p.dents.slice().sort((a, b) => b.shot - a.shot || b.amp - a.amp);
        for (const dn of ds) {
          if (d >= ND) break;
          const f = prog(dn, true); if (f <= 0) continue;
          const e = 1 - (1 - f) * (1 - f);
          tmpV.set(dn.x, dn.y, dn.z).applyMatrix4(inv);
          U.uDP.value[d].set(tmpV.x, tmpV.y, tmpV.z, dn.R);
          U.uDD.value[d].set(dn.dx * ca - dn.dy * sa, dn.dx * sa + dn.dy * ca, 0, dn.amp * e);
          d++;
        }
      }
      U.uND.value = d;
    }
    updateTubes(prog); updatePetals(prog);
    updateHeat(hclk);
    // a reactive tile that went off is gone: show it bursting into pieces once
    for (const M of meshes) {
      if (!M.p.spent) { M.spentFx = false; continue; }
      if (!M.spentFx && prog(M.p.spent) >= 1) { M.spentFx = true; if (fxLive && !replaying) shatterPart(M.p, { spread: 25, glow: 0.6 }); }
    }
  }
  // glow: each hot spot cools from its peak; spots from a fuel fire stay hot while it burns
  function updateHeat(now) {
    let hot = false;
    for (const M of meshes) {
      if (!M.U) continue;
      let n = 0;
      for (const h of M.heat) {
        let b = heatBorn.get(h); if (b == null) { b = fxLive && !replaying ? now : now - 6e4; heatBorn.set(h, b); }
        const age = Math.max(0, now - b) / 1000, hold = h.src === 'fire' ? 8 : 0, tau = h.src === 'fire' ? 5 : h.src === 'hit' ? 3.5 : 2.5;
        const fr = h.src === 'blast' && age < 30 ? FX.front(h.x, h.y, h.z || 0) : 1;
        if (fr <= 0.02) continue;
        if (fr < 1) hot = true;
        const Tn = 293 + (h.T - 293) * Math.min(1, fr * 1.4) * (age < hold ? 1 : Math.exp(-(age - hold) / tau));
        if (Tn > 650) hot = true;
        M.U.uHt.value[n].set(h.x, h.y, h.z || 0, h.r * fr); M.U.uHk.value[n].set(Tn, h.T, M.hk, 0); n++;
      }
      M.U.uNH.value = n;
    }
    return hot;
  }

  // ---------------------------------------------------------------- fire against walls
  // a fireball does not go through a wall still standing: for 128 directions round the blast (in the section, where
  // the parts are), the first walls each ray meets, how deep they run, and the holes that open in them as it burns
  const RT_N = 128, RT_K = 4;
  function reachInit(B) {
    if (!T || !T.world || !meshes.length || !(B.rf > 0) || !isFinite(B.rf)) return null;
    const cx = B.x, cy = B.y, minD = 0.2 * B.rf, cand = [];
    for (const M of meshes) {
      const p = M.p;
      if (M.person || p.ghost || p.gone || p.m.gas || p.spent || !p.poly || p.poly.length < 3 || (p.raw && p.raw.who)) continue;
      const b = p.bbox; if (Math.hypot(b[2] - b[0], b[3] - b[1]) < minD) continue;
      if (Phys.pip(p.poly, cx, cy)) continue;
      cand.push({ M, zr: M.ext ? [-1e9, 1e9] : M.U ? [M.U.uZr.value.x, M.U.uZr.value.y] : [p.zc - p.zw / 2, p.zc + p.zw / 2] });
    }
    if (!cand.length) return null;
    const bins = [];
    for (let i = 0; i < RT_N; i++) {
      const a = ((i + 0.5) / RT_N - 0.5) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), list = [];
      for (const c of cand) {
        const P = c.M.p.poly; let best = Infinity;
        for (let j = 0, k = P.length - 1; j < P.length; k = j++) {
          const ax = P[k][0], ay = P[k][1], ex = P[j][0] - ax, ey = P[j][1] - ay, den = dx * ey - dy * ex;
          if (Math.abs(den) < 1e-14) continue;
          const qx = ax - cx, qy = ay - cy, t = (qx * ey - qy * ex) / den, u = (qx * dy - qy * dx) / den;
          if (t > 1e-9 && u >= 0 && u <= 1 && t < best) best = t;
        }
        if (best === Infinity) continue;
        const px = cx + dx * best, py = cy + dy * best, holes = [];
        for (const h of c.M.p.holes) { const d = Math.hypot(px - h.x, py - h.y); if (d < h.r) holes.push({ h, d }); }
        list.push({ s: best, M: c.M, zr: c.zr, holes });
      }
      list.sort((u, v) => u.s - v.s);
      bins.push(list.slice(0, RT_K));
    }
    const data = new Float32Array(RT_N * 2 * RT_K * 4);
    const tex = new THREE.DataTexture(data, RT_N, 2 * RT_K, THREE.RGBAFormat, THREE.FloatType);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    const rt = { tex, data, bins, boost: 1 };
    reachNow(B, rt);
    return rt;
  }
  // which of those walls still stand right now, and how far open any hole in them is
  const CS = { z0: 0, z1: 0, hz: 0, hh: 0 };
  function crossState(c) {
    const M = c.M, rg = M.rig;
    CS.hz = 0; CS.hh = 0;
    if (!M.mesh.visible || (rg && (rg.hidden || rg.moved || rg.state === 'fly' || rg.state === 'rest'))) { CS.z0 = 1; CS.z1 = -1; return CS; }
    CS.z0 = c.zr[0]; CS.z1 = c.zr[1];
    for (const o of c.holes) {
      const h = o.h; if (lastProg && lastProg(h) < 1) continue;
      const g = GROW.get(h), rv = h.r * (g ? g.f : 1);
      if (!(rv > o.d)) continue;
      const hh = Math.sqrt(rv * rv - o.d * o.d); if (hh > CS.hh) { CS.hh = hh; CS.hz = h.z || 0; }
    }
    return CS;
  }
  function reachDir(rt, B, i, rho, dz, py) {
    const D = rt.data, W = RT_N * 4; let reach = Infinity;
    if (rho > 1e-3) for (let k = 0; k < RT_K; k++) {
      const o = 2 * k * W + i * 4, sd = D[o]; if (!(sd > 0)) break;
      const t3 = sd / rho, z = B.z + dz * t3;
      if (z < D[o + 1] || z > D[o + 2] || Math.abs(z - D[o + W]) < D[o + W + 1]) continue;
      reach = t3; break;
    }
    if (env.floorOn && py < -1e-3) reach = Math.min(reach, Math.max(env.floorY - B.y, -B.Rv) / py);
    return reach;
  }
  function reachNow(B, rt) {
    rt = rt || B.rt; if (!rt) return;
    const D = rt.data, W = RT_N * 4;
    for (let i = 0; i < RT_N; i++) {
      const L = rt.bins[i];
      for (let k = 0; k <= L.length && k < RT_K; k++) {
        const o = 2 * k * W + i * 4, c = L[k];
        if (!c) { D[o] = 0; break; }
        crossState(c);
        D[o] = c.s; D[o + 1] = CS.z0; D[o + 2] = CS.z1; D[o + W] = CS.hz; D[o + W + 1] = CS.hh;
      }
    }
    rt.tex.needsUpdate = true;
    // what cannot go through is pushed along the walls: the free directions grow to keep the volume
    const R = Math.max(B.Rv, 1e-12); let ws = 0, vs = 0;
    for (let e = -2; e <= 2; e++) {
      const el = e * Math.PI / 6.5, ce = Math.cos(el), se = Math.sin(el);
      for (let i = 0; i < RT_N; i += 4) {
        const a = ((i + 0.5) / RT_N - 0.5) * Math.PI * 2;
        const r = Math.min(R, reachDir(rt, B, i, ce, se, ce * Math.sin(a)));
        vs += ce * (r / R) ** 3; ws += ce;
      }
    }
    rt.boost = clamp(Math.cbrt(ws / Math.max(vs, 1e-6)), 1, 1.9);
  }
  function reachAt(B, dx, dy, dz) {
    if (!B.rt) return Infinity;
    const i = clamp(Math.floor((Math.atan2(dy, dx) / (Math.PI * 2) + 0.5) * RT_N), 0, RT_N - 1);
    return reachDir(B.rt, B, i, Math.hypot(dx, dy), dz, dy);
  }

  const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true); tubeGeo.userData.shared = true;
  const endGeo = new THREE.CircleGeometry(1, 18); endGeo.userData.shared = true;
  function tubeMats(M) {
    if (M.tubeMat) return;
    const k = M.p.m.kind, planes = M.planes.concat(cutOn ? [cutPlane] : []);
    if (k === 'soft') {
      M.tubeMat = new THREE.MeshStandardMaterial({ color: '#6a2410', roughness: 0.5, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: planes });
    } else {
      const pb = PBR[k] || PBR.misc;
      M.tubeMat = new THREE.MeshStandardMaterial({ color: shadeHex(M.col0, k === 'metal' ? 0.05 : -0.35), metalness: pb.met, roughness: Math.min(1, pb.rough + 0.15), side: THREE.BackSide, clippingPlanes: planes });
    }
    M.endMat = M.tubeMat.clone(); M.endMat.side = THREE.DoubleSide; M.endMat.clippingPlanes = planes;
  }
  function updateTubes(prog) {
    for (const M of meshes) {
      if (!M.tubeOK) continue;
      for (const c of M.p.chans) {
        const f = prog(c, true);
        let tb = tubes.get(c);
        if (f <= 0 || c.r < 0.0003) { if (tb) tb.visible = false; continue; }
        if (!tb) {
          tubeMats(M);
          tb = new THREE.Mesh(tubeGeo, M.tubeMat);
          const end = new THREE.Mesh(endGeo, M.endMat); end.position.y = 0.5; end.rotation.x = Math.PI / 2; tb.add(end); tb.userData.end = end;
          tubes.set(c, tb); (M.rig ? M.rig.dg : dgroup).add(tb);
        }
        const bx = c.x0 + (c.x1 - c.x0) * f, by = c.y0 + (c.y1 - c.y0) * f, len = Math.hypot(bx - c.x0, by - c.y0);
        if (len < 1e-6) { tb.visible = false; continue; }
        tb.visible = M.mesh.visible;
        tb.position.set((c.x0 + bx) / 2, (c.y0 + by) / 2, c.z || 0);
        tb.rotation.set(0, 0, Math.atan2(by - c.y0, bx - c.x0) - Math.PI / 2);
        tb.scale.set(c.r, len, c.r);
        tb.userData.end.visible = !(f >= 1 && c.exit);
      }
    }
  }
  function updatePetals(prog) {
    for (const M of meshes) {
      const ps = M.p.petals; if (!ps || !ps.length) continue;
      for (const pt of ps) {
        const on = prog(pt) >= 1 && M.mesh.visible;
        let m = petalMeshes.get(pt);
        if (!on) { if (m) m.visible = false; continue; }
        if (!m) {
          if (!M.petalMat) {
            const pb = PBR[M.p.m.kind] || PBR.misc;
            M.petalMat = new THREE.MeshStandardMaterial({ color: M.col0, metalness: pb.met, roughness: pb.rough + 0.08, side: THREE.DoubleSide, clippingPlanes: cutOn ? [cutPlane] : [] });
          }
          m = new THREE.Mesh(petalGeo(pt), M.petalMat); m.castShadow = true;
          petalMeshes.set(pt, m); dgroup.add(m);
        }
        m.visible = true;
      }
    }
  }
  function petalGeo(pt) {
    const R = Phys.rng('petal' + pt.seed);
    const dir = new V3(pt.dx, pt.dy, 0), u = new V3(-pt.dy, pt.dx, 0), v = new V3(0, 0, 1);
    const c = new V3(pt.x, pt.y, pt.z).addScaledVector(dir, pt.push || 0);
    const rad = (a, r) => u.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
    const pos = [];
    const push = (...vs) => { for (const q of vs) pos.push(q.x, q.y, q.z); };
    const n = pt.n;
    for (let i = 0; i < n; i++) {
      const a = (i + R() * 0.35) / n * Math.PI * 2, w = Math.PI / n * 0.86;
      const len = pt.len * (0.7 + R() * 0.55), b1a = 0.55 + R() * 0.35, b2a = 1.15 + R() * 0.35;
      const b1 = c.clone().add(rad(a - w, pt.r)), b2 = c.clone().add(rad(a + w, pt.r));
      const mr = pt.r + len * 0.5 * Math.cos(b1a), mh = len * 0.5 * Math.sin(b1a);
      const m1 = c.clone().add(rad(a - w * 0.55, mr)).addScaledVector(dir, mh), m2 = c.clone().add(rad(a + w * 0.55, mr)).addScaledVector(dir, mh);
      const tip = c.clone().add(rad(a, mr + len * 0.5 * Math.cos(b2a))).addScaledVector(dir, mh + len * 0.5 * Math.sin(b2a));
      push(b1, b2, m2, b1, m2, m1, m1, m2, tip);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return g;
  }
  function damageReset() {
    LZ.reset();
    GROW = new Map(); growing.clear();
    for (const tb of tubes.values()) tb.removeFromParent();
    tubes.clear();
    for (const m of petalMeshes.values()) { dgroup.remove(m); m.geometry.dispose(); }
    petalMeshes.clear();
  }

  // ---------------------------------------------------------------- aim line + marker
  const aimMat = new THREE.LineDashedMaterial({ color: 0xff8a3d, dashSize: 1, gapSize: 1, transparent: true, opacity: 0.9 });
  const aimLine = new THREE.Line(new THREE.BufferGeometry(), aimMat); aimLine.frustumCulled = false; scene.add(aimLine);
  const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 1, 40), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }));
  aimRing.renderOrder = 10; scene.add(aimRing);
  const aimDot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), aimRing.material); aimRing.add(aimDot);
  let lastAim = null;
  function setAim(a) {
    lastAim = a;
    aimLine.visible = aimRing.visible = !!a;
    ARM.place(a && !a.noLine ? a : null, a ? a.ammo : undefined);
    armPad();
    if (!a) return;
    if (a.noLine) aimLine.visible = aimRing.visible = false;
    const pts = [new V3(a.sx, a.sy, a.z), new V3(a.ex, a.ey, a.z)];
    aimLine.geometry.dispose(); aimLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    aimMat.dashSize = S * 0.012; aimMat.gapSize = S * 0.009; aimLine.computeLineDistances();
    const hx = a.hit ? a.hit[0] : a.ax, hy = a.hit ? a.hit[1] : a.ay;
    aimRing.position.set(hx, hy, a.z);
    aimRing.quaternion.setFromUnitVectors(new V3(0, 0, 1), new V3(a.dx, a.dy, 0).normalize());
    aimRing.scale.setScalar(S * 0.014);
  }

  // ---------------------------------------------------------------- projectiles, paths, fragments
  const projPool = new Map(); let projUsed = new Set();
  const jetMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.85, 0.35) });
  const jetGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10); jetGeo.rotateZ(-Math.PI / 2); jetGeo.translate(-0.5, 0, 0); jetGeo.userData.shared = true;
  function clearProj() { for (const g of projPool.values()) { pgroup.remove(g); if (g.userData.sheath) { pgroup.remove(g.userData.sheath); g.userData.sheath.material.dispose(); } if (g.userData.cone) { pgroup.remove(g.userData.cone); g.userData.cone.material.dispose(); } } projPool.clear(); }
  function beginProj() { projUsed = new Set(); }
  // o: {key, art, x, y, z, ang, L, D, tumbled, jet:{x,y,z}}
  function proj(o) {
    projUsed.add(o.key);
    let g = projPool.get(o.key);
    if (!g) {
      g = o.jet ? new THREE.Mesh(jetGeo, jetMat) : makeProjMesh(o.art);
      projPool.set(o.key, g); pgroup.add(g);
    }
    g.visible = true;
    g.position.set(o.x, o.y, o.z);
    const camD = camera.position.distanceTo(g.position);
    if (o.jet) {
      const len = Math.max(Math.hypot(o.x - o.jet.x, o.y - o.jet.y), 1e-4);
      g.rotation.set(0, 0, o.ang);
      g.scale.set(len, Math.max(o.D, camD * 0.003), Math.max(o.D, camD * 0.003));
      return;
    }
    const k = Math.max(1, camD * (o.minVis || 0.02) / Math.max(o.L, o.D));
    // spin about its own axis first (rifling), then point it
    g.rotation.order = 'ZYX';
    g.rotation.set(o.spin || 0, 0, o.ang + (o.tumbled ? Math.PI / 2 : 0));
    g.scale.set(o.L * k, o.D * k, o.D * k);
    machCone(g, o, k);
    let sh = g.userData.sheath;
    const gl = o.glow || 0;
    if (gl > 0 && !sh) {
      sh = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.userData.sheath = sh; pgroup.add(sh);
    }
    if (sh) {
      sh.visible = gl > 0 && g.visible;
      if (sh.visible) {
        FX.bb(Math.min(9000, 300 + o.v * o.v / 2010), bbTmp);
        const m = Math.max(bbTmp[0], 1);
        sh.material.color.setRGB(bbTmp[0] / m, bbTmp[1] / m, bbTmp[2] / m);
        sh.material.opacity = Math.min(1, 0.35 + gl * 0.65);
        sh.position.set(o.x, o.y, o.z);
        sh.scale.setScalar(Math.max(o.L, o.D) * k * (1.4 + gl * 2.2));
      }
    }
  }
  const bbTmp = [0, 0, 0];
  let glowT = null;
  function glowTex() {
    if (glowT) return glowT;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    glowT = new THREE.CanvasTexture(c); return glowT;
  }
  function trail(x0, y0, z0, x1, y1, z1, v, D, few) { if (fxLive && !replaying) FX.trail(x0, y0, z0, x1, y1, z1, v, D, few); }
  function endProj() { for (const [k, g] of projPool) if (!projUsed.has(k)) { g.visible = false; if (g.userData.sheath) g.userData.sheath.visible = false; if (g.userData.cone) g.userData.cone.visible = false; } }
  // the shock wave a supersonic round drags through the air, seen close up: a glassy cone from the nose, half-angle
  // asin(1/M), rippling and fading back over a dozen lengths (drawn only for the round the bullet cam rides with)
  const coneGeo = new THREE.ConeGeometry(1, 1, 64, 1, true); coneGeo.translate(0, -0.5, 0); coneGeo.rotateZ(-Math.PI / 2); coneGeo.userData.shared = true;
  const CONE_V = 'varying float vA; varying vec3 vN; varying vec3 vV;\nvoid main(){ vA = -position.x; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }';
  const CONE_F = 'uniform float uT; uniform float uOp; varying float vA; varying vec3 vN; varying vec3 vV;\nvoid main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rip = 0.7 + 0.3 * sin(vA * 70.0 - uT * 9.0); float a = uOp * (0.06 + 0.94 * pow(f, 4.0)) * (1.0 - smoothstep(0.15, 1.0, vA)) * smoothstep(0.0, 0.015, vA) * rip; gl_FragColor = vec4(0.9, 0.95, 1.0, a); }';
  let coneT = 0;
  function machCone(g, o, k) {
    const M = o.mach || 0;
    let c = g.userData.cone;
    if (!(o.hero && M > 1.02)) { if (c) c.visible = false; return; }
    if (!c) {
      c = new THREE.Mesh(coneGeo, new THREE.ShaderMaterial({ vertexShader: CONE_V, fragmentShader: CONE_F, uniforms: { uT: { value: 0 }, uOp: { value: 0.5 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      c.renderOrder = 6; c.frustumCulled = false; g.userData.cone = c; pgroup.add(c);
    }
    const len = Math.max(o.L, o.D) * k * 14, half = Math.asin(Math.min(1, 1 / M));
    c.visible = g.visible; c.position.copy(g.position); c.rotation.set(0, 0, o.ang);
    c.scale.set(len, len * Math.tan(half), len * Math.tan(half));
    c.material.uniforms.uT.value = coneT; c.material.uniforms.uOp.value = clamp(0.16 + (M - 1) * 0.08, 0.16, 0.32);
  }

  // flight paths (main round, pellets, jet): kept until the next shot
  let paths = [];
  function clearPaths() { for (const p of paths) { pgroup.remove(p.line); p.line.geometry.dispose(); p.line.material.dispose(); } paths = []; }
  function setPaths(list) {
    clearPaths();
    for (const pts of list) {
      const arr = new Float32Array(pts.length * 3 + 3);
      pts.forEach((q, i) => arr.set(q, i * 3));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); g.setDrawRange(0, 0);
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0.55, depthWrite: false }));
      line.frustumCulled = false; pgroup.add(line);
      paths.push({ line, n: pts.length, orig: arr.slice(), h: null });
    }
  }
  // show path i up to point index idx, with a live head point
  function pathOff(i) { const p = paths[i]; if (p) p.line.geometry.setDrawRange(0, 0); }
  function pathTo(i, idx, hx, hy, hz) {
    const p = paths[i]; if (!p) return;
    const pos = p.line.geometry.attributes.position, a = pos.array;
    if (p.h != null && p.h < p.n) a.set(p.orig.subarray(p.h * 3, p.h * 3 + 3), p.h * 3);
    const n = Math.min(idx + 1, p.n);
    pos.setXYZ(n, hx, hy, hz); p.h = n; pos.needsUpdate = true;
    p.line.geometry.setDrawRange(0, n + 1);
  }

  // fragments: instanced chunks at each head + additive streaks behind them
  const FR_MAX = 600;
  const frGeo = new THREE.IcosahedronGeometry(1, 0); frGeo.userData.shared = true;
  const frMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.45 });
  const frags = new THREE.InstancedMesh(frGeo, frMat, FR_MAX); frags.instanceMatrix.setUsage(THREE.DynamicDrawUsage); frags.count = 0; frags.frustumCulled = false;
  frags.setColorAt(0, new THREE.Color()); fgroup.add(frags);
  const stPos = new Float32Array(FR_MAX * 6), stCol = new Float32Array(FR_MAX * 6);
  const stGeo = new THREE.BufferGeometry(); stGeo.setAttribute('position', new THREE.BufferAttribute(stPos, 3).setUsage(THREE.DynamicDrawUsage)); stGeo.setAttribute('color', new THREE.BufferAttribute(stCol, 3).setUsage(THREE.DynamicDrawUsage));
  const streaks = new THREE.LineSegments(stGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  streaks.frustumCulled = false; fgroup.add(streaks);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new V3(), col4 = new THREE.Color();
  // list: [{x,y,z, tx,ty,tz, s, c:[r,g,b], rot}]
  function setFrags(list) {
    let n = 0;
    for (const f of list) {
      if (n >= FR_MAX) break;
      const camD = camera.position.distanceTo(tmpV.set(f.x, f.y, f.z));
      const s = Math.max(f.s, camD * 0.0035);
      q4.setFromAxisAngle(tmpV.set(0.3, 1, 0.5).normalize(), f.rot || 0);
      m4.compose(s4.set(f.x, f.y, f.z), q4, new V3(s, s * 0.7, s * 0.85));
      frags.setMatrixAt(n, m4); frags.setColorAt(n, col4.setRGB(f.c[0], f.c[1], f.c[2]));
      stPos.set([f.x, f.y, f.z, f.tx, f.ty, f.tz], n * 6);
      stCol.set([1, 0.78, 0.5, 0, 0, 0], n * 6);
      n++;
    }
    frags.count = n; frags.instanceMatrix.needsUpdate = true; if (frags.instanceColor) frags.instanceColor.needsUpdate = true;
    stGeo.setDrawRange(0, n * 2); stGeo.attributes.position.needsUpdate = true; stGeo.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- impact effects (engine in fx3d.js)
  let shakeAmt = 0; const shakeOff = new V3();
  const R = Math.random;
  const reduceM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // slow motion for small targets: speeds x sm, gravity x sm^2
  const smOf = () => clamp(Math.sqrt(S / 30), 0.12, 1);
  let wide = null, fogBase = null, floorTile = 1; // blast camera (see wideCam)
  const env = {
    get S() { return S; }, get sm() { return smOf(); }, get floorY() { return gy(); }, get floorOn() { return floor.visible; },
    get cx() { return center.x; }, get vac() { return !!(T && (T.vacuum || T.scene === 'space')); }, get water() { return !!(T && T.world.medium && T.world.medium.id === 'water'); },
    reduce: reduceM, wind: 0.15, farR: 0, manual: false, F: 1, get cV() { return cV; }, frame: () => FR,
    get floorColor() { return groundCol && groundY != null && !cutOn ? groundCol : floorMat.color; },
    solidAt: (x, y, z) => solidAt(x, y, z),
  };
  env.reach = { init: B => reachInit(B), now: B => reachNow(B), at: (B, x, y, z) => reachAt(B, x, y, z) };
  const FX = makeFx({ scene, fgroup, camera, flash, env });
  // the weapon at the start of the aim line
  const ARM = makeArmory({ scene, reduceM, puff: (...a) => FX.puff(...a), groundY: () => gy() });
  // a gun longer than the scene would hang off the end of its plinth: lay the plinth on under it, same lawn and soil
  function dropPad() { if (padM) { scene.remove(padM); padM.geometry.dispose(); padM = null; } }
  function armPad() {
    dropPad();
    const b = ARM.bounds();
    if (!plinth || !b || b.min.x >= plinth.x0 - 0.02 || b.max.x < plinth.x0 - 60) return;
    const z0 = Math.max(plinth.z0, b.min.z - 1.2), z1 = Math.min(plinth.z1, b.max.z + 1.2);
    if (z1 <= z0) return;
    padM = new THREE.Mesh(dioBox(b.min.x - 1.0, plinth.y0, z0, plinth.x0 + 0.002, plinth.y1, z1), plinth.mats);
    padM.receiveShadow = true; padM.castShadow = true; padM.name = 'weapon-pad'; scene.add(padM);
  }
  // the scenery a blast can break and throw (wreck.js): what the dress put round the slice, not the slice's own parts
  // (the physics breaks those) nor what rides a part's rig (the physics throws those)
  // a chunk let go: a few solid lumps of what it was made of go with it, and some dust (returns how many lumps)
  function wreckRubble(bo, col, G) {
    const sm = smOf(), g = env.vac ? 0 : 9.8 * sm * sm, n = Math.min(4, Math.round(bo.a * bo.C.rub * (0.5 + R())));
    const c = new THREE.Color(col), v = bo.v;
    for (let i = 0; i < n; i++) {
      const j = 0.25 * Math.hypot(v[0], v[1], v[2]) + 1;
      FX.chunk({ x: bo.c.x + (R() - 0.5) * bo.size * 0.6, y: bo.c.y + (R() - 0.5) * bo.size * 0.6, z: bo.c.z + (R() - 0.5) * bo.size * 0.6,
        vx: (v[0] + (R() - 0.5) * j) * sm, vy: (v[1] + (R() - 0.5) * j) * sm, vz: (v[2] + (R() - 0.5) * j) * sm,
        s: clamp(bo.size * (0.12 + R() * 0.22), 0.015, 0.16), color: c.clone().offsetHSL(0, 0, (R() - 0.5) * 0.14), g, drag: 0.2, glow: bo.glow0 > 0.3 ? bo.glow0 * 0.6 : 0 });
    }
    if (R() < 0.18) FX.dust(bo.c.x, bo.c.y, bo.c.z, col, clamp(bo.size * 1.4, 0.2, 2.5), 3, { a: 0.4 });
    return Math.max(n, 1);
  }
  // is there a standing wall between a blast and a point? The section is taken as running on round the building
  // (that is what the walls drawn around it show), so the test is in x and y: what lies between counts, not what
  // the blast sits in or what the point itself belongs to. Holes count as open.
  function wreckShield(x0, y0, z0, x1, y1, z1) {
    const n = 18; let a = -1, b = -1;
    const s = [];
    for (let i = 0; i <= n; i++) { const t = i / n; s.push(solidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0)); }
    for (let i = 0; i <= n; i++) if (!s[i]) { a = i; break; }
    for (let i = n; i >= 0; i--) if (!s[i]) { b = i; break; }
    if (a < 0) return false;
    for (let i = a; i <= b; i++) if (s[i]) return true;
    return false;
  }
  // a standing part of the target holds up the scenery that leans on it (the slice runs on round the building)
  const wreckAnchor = (x, y, z, r) => Math.abs(z) <= depth / 2 + r && solidAt(x, y, 0);
  const WR = makeWreck({ env, coarse, reduce: reduceM, onBreak: wreckRubble, shield: wreckShield, anchor: wreckAnchor, solid: (x, y, z) => solidAt(x, y, z) });
  WR.patchScorch(floorMat);
  function breakables() {
    const caps = new Set(xcaps.map(c => c.mesh)), out = [];
    for (const o of xgroup.children) {
      if (!o.isMesh || o.isInstancedMesh || caps.has(o) || !o.visible) continue;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.some(m => !m || !m.isMeshStandardMaterial || (m.userData.uk && m.userData.uk[0] === 'r'))) continue;
      out.push(o);
    }
    return out;
  }

  // what is solid where, for rubble and thrown things to bump into: a grid over the section, each cell listing the
  // parts that overlap it; holes, spent tiles and things that have been thrown or torn away are checked live
  let solid = null;
  function buildSolid() {
    const w = T.world, recs = meshes.filter(M => !M.p.m.gas && !M.p.ghost && M.p.m.kind !== 'fluid' && M.p.m.kind !== 'soft');
    if (!recs.length) { solid = { nx: 0 }; return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const M of recs) { const b = M.p.bbox; x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    const cs = Math.max(x1 - x0, y1 - y0) / 96 || 1, nx = Math.ceil((x1 - x0) / cs) + 1, ny = Math.ceil((y1 - y0) / cs) + 1;
    const cells = new Array(nx * ny);
    for (const M of recs) {
      const p = M.p, b = p.bbox;
      M.hz = T.src === 'bench' ? (T.plates[p.i] ? T.plates[p.i].w / 2 : depth / 2) : p.bg ? depth * 1.3 : depth / 2;
      for (let j = Math.floor((b[1] - y0) / cs); j <= Math.floor((b[3] - y0) / cs); j++)
        for (let i = Math.floor((b[0] - x0) / cs); i <= Math.floor((b[2] - x0) / cs); i++) (cells[j * nx + i] || (cells[j * nx + i] = [])).push(M);
    }
    solid = { x0, y0, cs, nx, ny, cells };
    void w;
  }
  function solidAt(x, y, z) {
    const G = solid; if (!G || !G.nx) return false;
    const i = Math.floor((x - G.x0) / G.cs), j = Math.floor((y - G.y0) / G.cs);
    if (i < 0 || j < 0 || i >= G.nx || j >= G.ny) return false;
    const L = G.cells[j * G.nx + i]; if (!L) return false;
    for (const M of L) {
      const p = M.p;
      if (!M.mesh.visible) continue;
      if (M.rig && (M.rig.moved || M.rig.hidden)) continue;
      if (p.content) { if (Math.abs(z - p.zc) > p.zw / 2) continue; }
      else if (Math.abs(z) > M.hz) continue;
      if (!Phys.pip(p.poly, x, y)) continue;
      let open = false;
      for (const h of p.holes) { const dx = x - h.x, dy = y - h.y, dz = z - (h.z || 0); if (dx * dx + dy * dy + dz * dz < h.r * h.r) { open = true; break; } }
      if (!open) return true;
    }
    return false;
  }

  // the old effect calls, kept for impacts
  function burst(x, y, z, dx, dy, o) {
    const c = new THREE.Color(o.color || '#9a9fa5'), g = env.vac ? 0 : 9.8 * clamp(S / 2, 0.15, 3);
    for (let i = 0; i < o.n; i++) {
      const d = FX.rndDir(dx, dy, o.spread == null ? 1.2 : o.spread), sp = S * (o.speed || 0.6) * (0.35 + R() * 0.9);
      FX.chunk({ x, y, z, vx: d.x * sp, vy: d.y * sp, vz: d.z * sp, s: Math.min(S * (o.size || 0.004), 0.045) * (0.4 + R() * 1.1), color: c.clone().offsetHSL(0, 0, (R() - 0.5) * 0.12), g, drag: o.drag || 0.6, glow: o.glow || 0 });
    }
  }
  const spark = (x, y, z, dx, dy, n, spread) => FX.spark(x, y, z, dx, dy, n, spread);
  const puff = (x, y, z, color, r, o) => FX.puff(x, y, z, color, r, o);
  function boom(x, y, z, r) { FX.explode({ x, y, z, rf: r, W: Math.pow(r / 1.5, 3) }); }
  // e: {x,y,z,W,rf,hot,cook,era}
  // a blast bigger than the scene: back the camera off to take in the fireball and what rises out of it
  function explode(e) {
    const B = FX.explode(e);
    if (fxLive && !replaying && dressed) { try { WR.blast(e, B); } catch (err) { console.warn('wreck failed', err); } }
    if (fxLive && B && B.rf > S * 0.45 && !userTook && !reduceM) wideCam(B);
    return B;
  }
  // a bomb, shell or warhead going off: its case tears apart. The body splits into hot strips thrown out sideways at the
  // Gurney speed (how hard the charge can push a case of that mass), the nose carries on along the line and the tail
  // with its fins is kicked back. o: { x, y, z (the nose), ang, D, L (m), caseKg, fillKg, col (paint) }
  function casingBurst(o) {
    if (!fxLive || replaying) return 0;
    const sm = smOf(), g = env.vac ? 0 : 9.8 * sm * sm, drag = env.vac ? 0 : 0.35 * sm;
    const ax = Math.cos(o.ang), ay = Math.sin(o.ang), D = Math.max(o.D, 0.008), L = Math.max(o.L, D * 1.5);
    const ratio = o.fillKg / Math.max(o.caseKg, 1e-3), vG = clamp(2700 * Math.sqrt(ratio / (1 + 0.5 * ratio)), 250, 3200);
    const n = reduceM ? 16 : coarse ? 40 : 80, paint = new THREE.Color(o.col || '#4b5233'), steel = new THREE.Color('#5d6064');
    const piece = clamp(Math.cbrt(o.caseKg / 7850 / n) * 1.3, 0.004, D * 0.5);
    const at = (f) => [o.x - ax * L * f, o.y - ay * L * f, o.z];
    for (let i = 0; i < n; i++) {
      const f = 0.12 + R() * 0.7, [x, y, z] = at(f), ph = R() * Math.PI * 2;
      // out from the axis: in the plane of the shot (-ay, ax, 0) and across it (0, 0, 1)
      const rx = -ay * Math.cos(ph), ry = ax * Math.cos(ph), rz = Math.sin(ph), v = vG * (0.6 + R() * 0.55), va = vG * 0.12 * (R() - 0.4);
      const s = piece * (0.5 + R() * 1.1), strip = R() < 0.6;
      FX.chunk({ x: x + rx * D * 0.5, y: y + ry * D * 0.5, z: z + rz * D * 0.5, vx: (rx * v + ax * va) * sm, vy: (ry * v + ay * va) * sm, vz: (rz * v) * sm,
        s, sx: strip ? s * 2.2 : null, sy: strip ? s * 0.35 : null, sz: strip ? s * 0.9 : null, flat: strip,
        color: (R() < 0.3 ? paint : steel).clone().offsetHSL(0, 0, (R() - 0.5) * 0.1), g, drag, glow: 0.55 + R() * 0.4, spin: (R() - 0.5) * 40 });
    }
    // the nose goes on, the tail and fins go back; big, slower pieces
    const big = (f, dir, k, col, flat) => { const [x, y, z] = at(f); const sp = vG * k * (0.8 + R() * 0.4);
      FX.chunk({ x, y, z, vx: (ax * dir * sp + (R() - 0.5) * vG * 0.08) * sm, vy: (ay * dir * sp + (R() - 0.5) * vG * 0.08) * sm, vz: (R() - 0.5) * vG * 0.08 * sm,
        s: D * 0.55, sx: flat ? D * 1.1 : D * 0.6, sy: flat ? D * 0.08 : D * 0.5, sz: flat ? D * 0.9 : D * 0.6, flat, color: col, g, drag: drag * 0.6, glow: 0.4, spin: (R() - 0.5) * 14 }); };
    big(0.02, 1, 0.22, steel, false);
    if (!reduceM) { big(0.95, -1, 0.1, paint, false); big(1.0, -1, 0.14, paint, true); big(1.0, -1, 0.14, paint, true); }
    return n;
  }
  function ejecta(x, y, z, dx, dy, v, En, col) { if (fxLive && !replaying) FX.ejecta(x, y, z, dx, dy, v, En, col); }

  const dustOf = p => { const c = new THREE.Color(p.m.color || '#999'); return BRITTLE.has(p.m.kind) || p.m.kind === 'board' ? c.lerp(new THREE.Color('#d8d2c6'), 0.35) : c.lerp(new THREE.Color('#5d5852'), 0.4); };
  function zSpan(p) {
    if (p.content) return [p.zc - p.zw / 2, p.zc + p.zw / 2];
    if (T.src === 'bench' && T.plates[p.i]) return [-T.plates[p.i].w / 2, T.plates[p.i].w / 2];
    const h = p.bg ? depth * 1.3 : depth / 2; return [-h, h];
  }
  // a hole was blown, burnt or melted out of part p: what was there falls or flies out as pieces and dust
  // from: the blast that did it {x,y,z,rf} (or null)
  // what a hole takes out of a part: points where the hole's sphere and the part overlap (minus what earlier holes
  // already took), and that volume
  function holeBite(p, h, max) {
    const zs = zSpan(p), b = p.bbox, hz = h.z || 0, r = h.r;
    const x0 = Math.max(b[0], h.x - r), x1 = Math.min(b[2], h.x + r), y0 = Math.max(b[1], h.y - r), y1 = Math.min(b[3], h.y + r);
    const z0 = Math.max(zs[0], hz - r), z1 = Math.min(zs[1], hz + r);
    if (!(x1 > x0 && y1 > y0 && z1 > z0)) return null;
    const k = p.holes.indexOf(h), before = k > 0 ? p.holes.slice(0, k) : [];
    const pts = [];
    let tries = 0;
    for (; tries < max * 3 && pts.length < max; tries++) {
      const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), z = z0 + R() * (z1 - z0);
      if ((x - h.x) ** 2 + (y - h.y) ** 2 + (z - hz) ** 2 > r * r || !Phys.pip(p.poly, x, y)) continue;
      if (before.some(o => (x - o.x) ** 2 + (y - o.y) ** 2 + (z - (o.z || 0)) ** 2 < o.r * o.r)) continue;
      pts.push([x, y, z]);
    }
    return pts.length ? { pts, V: (x1 - x0) * (y1 - y0) * (z1 - z0) * pts.length / tries } : null;
  }
  const GRAINY = new Set(['soil', 'fabric', 'paper', 'soft']);
  const PLATEY = new Set(['metal', 'glass', 'composite', 'era', 'wood', 'board', 'polymer']);
  const wantPieces = (p, V) => Math.round(clamp(Math.cbrt(V) / S * 520, 3, GRAINY.has(p.m.kind) ? 30 : coarse ? 70 : 140));
  // share the rubble budget between all the holes of one shot, so the last parts to break still get their pieces
  const crumbleN = new WeakMap();
  function planCrumble(list) {
    let sum = 0;
    const want = [];
    for (const it of list) {
      const bite = it.part.m.gas ? null : holeBite(it.part, it.hole, 24);
      const n = bite ? wantPieces(it.part, bite.V) : 0;
      want.push(n); sum += n;
    }
    const k = Math.min(1, FX.chunkCap * 0.8 / Math.max(sum, 1));
    list.forEach((it, i) => crumbleN.set(it.hole, Math.max(want[i] ? 2 : 0, Math.round(want[i] * k))));
  }
  // a hole opens: what was there breaks up and flies. Plates tear into flat shards as thick as the plate, concrete and
  // stone into lumps, earth and cloth mostly into dust; the nearer the blast, the faster, and right by a hypervelocity
  // impact it comes off glowing.
  function crumble(p, h, from) {
    if (!T || p.m.gas) return;
    const hz = h.z || 0, r = h.r, sm = smOf(), g = env.vac ? 0 : 9.8 * sm * sm;
    const kind = p.m.kind, col = new THREE.Color(p.m.color || '#8a8f96');
    const bite = holeBite(p, h, 90);
    if (!bite) return;
    const { pts, V } = bite;
    if (h.kind === 'melt' || h.kind === 'burn') {
      const c = pts[0];
      if (h.kind === 'melt') FX.molten(c[0], c[1], c[2], r, Math.round(clamp(6 + r / S * 200, 6, 30)), r * 2);
      else { FX.embers(c[0], c[1], c[2], r, Math.round(clamp(6 + r / S * 200, 6, 30))); FX.dust(c[0], c[1], c[2], '#2a2622', r * 0.8, 4, { a: 0.55 }); }
      return;
    }
    if (kind === 'fluid') { FX.dust(h.x, h.y, hz, '#d6ecff', Math.min(r, S * 0.2), 10, { a: 0.4 }); return; }
    const t = Math.max((p.thick || 1) * (p.fill || 1), 1e-4), grains = GRAINY.has(kind);
    let n = crumbleN.has(h) ? crumbleN.get(h) : wantPieces(p, V);
    if (coarse) n = Math.min(n, 70);
    const vp = V / Math.max(n, 1);
    // piece size (full widths)
    let pw, pt, flat = false;
    if (grains) { pw = pt = Math.min(Math.cbrt(vp), S * 0.008); }
    else if (PLATEY.has(kind) && t < 0.7 * Math.cbrt(vp)) {
      flat = true; pt = Math.max(t, S * 0.0015);
      pw = clamp(Math.sqrt(vp / t), pt * 1.5, Math.min(pt * 16, S * 0.09));
    } else { pw = pt = clamp(Math.cbrt(vp), S * 0.003, Math.min(Math.max(t, S * 0.004), S * 0.07)); }
    const fx = from ? from.x : h.x, fy = from ? from.y : h.y - r * 0.5, fz = from ? (from.z || 0) : hz, rf = from && from.rf ? from.rf : r;
    const vapor = h.kind === 'vapor', vcap = from ? (vapor ? 170 : 130) : 40;
    const gr = growOf(h, p, h.shot), later = (d, fn) => { if (gr && !gr.done) gr.pend.push({ d, fn }); else fn(); };
    const cP = new V3(), cen = pts.reduce((a, q) => a.set(a.x + q[0], a.y + q[1], a.z + q[2]), cP).divideScalar(pts.length);
    for (let i = 0; i < n; i++) {
      const q = pts[i % pts.length], j = pw * 0.6;
      const x = q[0] + (R() - 0.5) * j, y = q[1] + (R() - 0.5) * j, z = q[2] + (R() - 0.5) * j;
      const d = new V3(x - fx, y - fy, z - fz), dist = d.length() || 1e-6; d.divideScalar(dist);
      d.x += (R() - 0.5) * 0.6; d.y += (R() - 0.5) * 0.6 + 0.2; d.z += (R() - 0.5) * 0.6; d.normalize();
      const vmax = clamp(12 + 60 * rf / Math.max(dist, 0.25 * rf), 6, vcap), v = vmax * (0.15 + 0.85 * Math.pow(R(), 1.5)) * sm;
      const rr = dist / Math.max(rf, 1e-6);
      const glow = vapor ? (rr < 0.35 ? 1 + R() * 0.3 : rr < 0.8 ? 0.55 * R() : 0) : kind === 'metal' && from && rr < 1 ? 0.45 * R() : 0;
      const k = 0.45 + 1.9 * R() * R() * R(), kv = clamp(1 / Math.sqrt(k), 0.6, 1.4), c = { x, y, z, vx: d.x * v * kv, vy: d.y * v * kv, vz: d.z * v * kv, color: col.clone().offsetHSL(0, 0, (R() - 0.5) * 0.1), g, glow, cool: vapor ? 3 : 2 };
      if (flat) { c.sx = pw * k * (0.6 + R() * 0.8) / 2; c.sy = pt / 2; c.sz = pw * k * (0.6 + R() * 0.8) / 2; c.flat = true; c.spin = (R() - 0.5) * 30; }
      else { c.s = pw * k / 2; }
      later(Math.hypot(x - h.x, y - h.y, z - hz), () => FX.chunk(c));
    }
    const dc = dustOf(p), nd = Math.round(clamp(3 + Math.cbrt(V) / S * 70, 3, 26) * (coarse ? 0.55 : 1) * (grains ? 1.8 : 1));
    const dcen = Math.hypot(cen.x - h.x, cen.y - h.y, cen.z - hz);
    later(dcen, () => FX.dust(cen.x, cen.y, cen.z, '#' + dc.getHexString(), clamp(Math.cbrt(V) * 0.8, S * 0.01, S * 0.25), nd, { a: BRITTLE.has(kind) || grains ? 0.6 : 0.4, delay: 0.25 }));
    if (vapor) later(dcen * 0.5, () => FX.molten(cen.x, cen.y, cen.z, Math.min(r, Math.cbrt(V) + S * 0.02), Math.round(clamp(8 + Math.cbrt(V) / S * 60, 8, 30)), Math.min(r * 4, S * 0.5)));
  }
  // a whole part breaks up: a reactive tile going off, or something torn apart by a blast
  // o: {vx, vy (real m/s), spread (m/s), glow, M (matrix if the part has moved)}
  function shatterPart(p, o) {
    if (!T) return;
    o = o || {};
    const zs = zSpan(p), b = p.bbox, sm = smOf(), g = env.vac ? 0 : 9.8 * sm * sm;
    const col = new THREE.Color(p.m.color || '#8a8f96'), kind = p.m.kind;
    const pts = [];
    let tries = 0;
    for (; tries < 400 && pts.length < 120; tries++) {
      const x = b[0] + R() * (b[2] - b[0]), y = b[1] + R() * (b[3] - b[1]), z = zs[0] + R() * (zs[1] - zs[0]);
      if (Phys.pip(p.poly, x, y)) pts.push(new V3(x, y, z));
    }
    if (!pts.length) return;
    const area = (b[2] - b[0]) * (b[3] - b[1]) * pts.length / tries;
    const vol = Math.max(area * (zs[1] - zs[0]), 1e-9);
    const thin = Math.min(p.thick || 1, zs[1] - zs[0]);
    const n = Math.round(clamp(Math.cbrt(vol) / S * 900, 12, p.content ? 140 : 110) * (coarse ? 0.55 : 1));
    let sc = clamp(Math.cbrt(vol / n) * 0.9, S * 0.003, S * 0.05);
    if (p.content) sc = clamp(Math.min(sc * ((p.fill || 1) < 1 ? 0.45 : 0.7), 0.35), S * 0.002, S * 0.025);
    if (thin < sc && !p.content) sc = Math.max(thin, S * 0.0025);
    const c0 = pts.reduce((a, q) => a.add(q), new V3()).divideScalar(pts.length);
    for (let i = 0; i < n; i++) {
      const q = pts[i % pts.length].clone();
      if (o.M) q.applyMatrix4(o.M);
      const c = o.M ? c0.clone().applyMatrix4(o.M) : c0;
      const d = q.clone().sub(c); if (d.lengthSq() < 1e-12) d.set(R() - 0.5, R(), R() - 0.5); d.normalize();
      const sp = (o.spread || 12) * (0.2 + R() * 0.9);
      FX.chunk({ x: q.x, y: q.y, z: q.z, vx: ((o.vx || 0) + d.x * sp) * sm, vy: ((o.vy || 0) + d.y * sp + sp * 0.3) * sm, vz: d.z * sp * sm, s: sc * (0.5 + R() * 1.1),
        color: col.clone().offsetHSL(0, 0, (R() - 0.5) * 0.12), g, glow: R() < 0.25 ? (o.glow || 0) * (0.35 + R() * 0.5) : 0 });
    }
    FX.dust(c0.x, c0.y, c0.z, '#' + dustOf(p).getHexString(), clamp(Math.cbrt(vol) * 0.6, S * 0.01, S * 0.2), 8, { a: 0.5 });
    if (kind === 'era' || o.glow) FX.embers(c0.x, c0.y, c0.z, Math.cbrt(vol), 18);
  }

  // ---------------------------------------------------------------- the things inside: thrown, torn apart, melted
  const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), mC = new THREE.Matrix4(), sV = new V3();
  function initRig(rig) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of rig.parts) { const b = p.bbox; x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    // contents carry their own depth; a piece of the structure knocked loose spans the whole target
    const p0 = rig.parts[0], zcOf = p => p.content ? p.zc : 0, zwOf = p => p.content ? p.zw : depth;
    rig.c = new V3((x0 + x1) / 2, (y0 + y1) / 2, zcOf(p0)); rig.bot = y0; rig.size = Math.max(x1 - x0, y1 - y0, zwOf(p0));
    rig.samples = [];
    for (const p of rig.parts) {
      const st = Math.max(1, Math.floor(p.poly.length / 10)), zc = zcOf(p), zw = zwOf(p);
      for (let i = 0; i < p.poly.length; i += st) for (const z of [zc - zw / 2, zc, zc + zw / 2]) rig.samples.push({ v: new V3(p.poly[i][0], p.poly[i][1], z), skip: false });
    }
    rig.pos = new V3(); rig.vel = new V3(); rig.q = new THREE.Quaternion(); rig.w = new V3(); rig.slump = 0; rig.slumpT = -1;
    rig.M = new THREE.Matrix4(); rig.inv = new THREE.Matrix4(); rig.center = rig.c.clone();
    rig.state = 'still'; rig.moved = false; rig.hidden = false; rig.jolt = null; rig.char = 0;
    rig.g.matrixAutoUpdate = false;
    rig.recs = meshes.filter(M => M.rig === rig);
    for (const M of rig.recs) if (M.U) M.U.uRigI.value = rig.inv;
    rig.tk = mkTrack(); trRec(rig.tk, FR - 1, rigVals(rig));
  }
  function rigMatrix(rig) {
    const c = rig.c;
    rig.M.makeTranslation(c.x + rig.pos.x, c.y + rig.pos.y, c.z + rig.pos.z);
    rig.M.multiply(mA.makeRotationFromQuaternion(rig.q));
    if (rig.slump > 0) {
      const k = rig.slump, by = rig.bot - c.y;
      rig.M.multiply(mA.makeTranslation(0, by, 0)).multiply(mB.makeScale(1 + 0.16 * k, 1 - 0.62 * k, 1 + 0.16 * k)).multiply(mC.makeTranslation(0, -by, 0));
    }
    rig.M.multiply(mA.makeTranslation(-c.x, -c.y, -c.z));
    rig.g.matrix.copy(rig.M); rig.g.matrixWorldNeedsUpdate = true;
    rig.inv.copy(rig.M).invert();
    rig.center.copy(c).applyMatrix4(rig.M);
  }
  // k: {vx, vy (m/s), w (rad/s)}; thrown: the blast moved it for good (else it only shudders)
  function rigKick(grp, k, thrown) {
    const rig = rigs.get(grp); if (!rig || rig.hidden) return;
    const sm = smOf(), dv = Math.hypot(k.vx, k.vy);
    if (!thrown) {
      if (dv < 0.02) return;
      rig.jolt = { t: 0, d: new V3(k.vx, k.vy, 0).normalize(), A: clamp(dv * 0.012, rig.size * 0.002, rig.size * 0.03) };
      return;
    }
    if (!rig.moved) {
      rig.moved = true; rig.state = 'fly'; rig.jolt = null; rig.pos.set(0, 0, 0);
      rigMatrix(rig);
      for (const s of rig.samples) s.skip = solidAt(sV.copy(s.v).applyMatrix4(rig.M).x, sV.y, sV.z);
    }
    if (rig.state === 'rest') rig.state = 'fly';
    rig.vel.x += k.vx * sm; rig.vel.y += k.vy * sm; rig.vel.z += (R() - 0.5) * dv * (k.zs != null ? k.zs : 0.12) * sm;
    const w = (k.w || 0) * sm;
    rig.w.z += w; rig.w.x += (R() - 0.5) * Math.abs(w) * 0.5; rig.w.y += (R() - 0.5) * Math.abs(w) * 0.5;
    // thrown high, it would hang off screen for many seconds (a turret under a tonne of TNT goes ~300 m up): play the arc out of
    // slow motion and up to 4x faster, spinning at its real rate, so it comes back down while you are still watching
    const vy = rig.vel.y / sm, H = vy > 0 ? vy * vy / 19.6 : 0;
    if (H > S * 1.5 && !env.manual) {
      const c = clamp(Math.sqrt(H / (S * 3)), 1, 4), c0 = rig.tsC || 1;
      if (c / sm > (rig.ts || 1)) { rig.w.multiplyScalar(c0 / c); rig.tsC = c; rig.ts = c / sm; }
    }
  }
  // a piece of the structure cut off from the ground: it becomes a loose body that falls or flies (and what is fixed to it goes too)
  let fallN = 0;
  function fall(f) {
    if (!T || T.src === 'bench') return;
    const ps = new Set(f.idx.map(i => T.world.parts[i]));
    const recs = meshes.filter(M => ps.has(M.p));
    if (!recs.length) return;
    const had = recs.find(M => M.rig);
    let rig = had ? had.rig : null;
    if (!rig) {
      rig = { g: new THREE.Group(), dg: new THREE.Group(), parts: [], meshes: [], grp: 'loose' + (fallN++), loose: true };
      rig.g.add(rig.dg); tgroup.add(rig.g); rigs.set(rig.grp, rig);
      for (const M of recs) { rig.parts.push(M.p); rig.meshes.push(M.mesh); rig.g.add(M.mesh); M.rig = rig; }
      initRig(rig);
    }
    const k = { vx: f.vx, vy: f.vy, w: f.w, zs: 0.04 };
    rigKick(rig.grp, k, true);
    for (const g of f.grps || []) rigKick(g, k, true);
  }
  function rigShred(grp, o) {
    const rig = rigs.get(grp); if (!rig || rig.hidden) return;
    rig.hidden = true; rig.g.visible = false; rig.state = 'gone';
    const sp = clamp(o && o.dv ? o.dv * 0.6 : 18, 8, 45);
    for (const p of rig.parts) shatterPart(p, { vx: o && o.vx || 0, vy: o && o.vy || 0, spread: sp, glow: o && o.hot ? 0.7 : 0.3, M: rig.moved || rig.slump ? rig.M : null });
  }
  function rigMelt(grp) {
    const rig = rigs.get(grp); if (!rig || rig.hidden || rig.slumpT >= 0) return;
    rig.slumpT = 0;
    FX.emitter({ pos: rig.center, r: rig.size * 0.12, rz: rig.size * 0.1, dur: 6, kind: 'drip', rate: 14, yOff: -rig.size * 0.05 });
  }
  function rigFire(grp, kg) {
    const rig = rigs.get(grp);
    const r = rig ? clamp(rig.size * 0.22, S * 0.01, S * 0.2) : S * 0.05;
    const dur = clamp(9 + (kg || 0) / 400, 9, 18) * (reduceM ? 0.6 : 1);
    if (rig) { rig.charT = 0; FX.emitter({ pos: rig.center, r, rz: Math.min(rig.size * 0.3, rig.parts[0].zw * 0.5), dur, kind: 'fire', rate: clamp(22 + r / S * 200, 22, 60) * (coarse ? 0.6 : 1), yOff: -rig.size * 0.1 }); }
  }
  // ---------------------------------------------------------------- people: crash-test dummies
  // The physics hit-tests a flat silhouette of each person; this draws the body that silhouette came from, from the same pose
  // skeleton, and colours each part of it by how badly it is hurt: yellow unhurt, then orange, red, deep red, maroon for killed.
  const HURT = ['#e8b830', '#f09a2a', '#e8642a', '#d42b2b', '#5a1d1d'].map(c => new THREE.Color(c));
  const GEAR = { aramid: '#56603f', plastic: '#ecebe6', mild: '#8d939a', steel: '#8d939a', ti: '#9aa0a6', cfrp: '#2b2d31' };
  const ZONES = ['head', 'chest', 'abdomen', 'arm', 'leg'];
  const UPV = new V3(0, 1, 0), tagV = new V3(), sV2 = new V3();
  const FALL = { stand: 84, kneel: 72, crouch: 70, sit: 20, sitlow: 16, pilot: 12, recline: 8, prone: 0 };
  let people = new Map(), tagBox = null, markTex = null;
  const woundGeo = new THREE.SphereGeometry(1, 10, 8), woundMat = new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.95 });
  function dummyMark() {
    // the black-and-yellow target on the side of a crash-test dummy's head (drawn on a cap of a sphere: across = around it)
    if (!markTex) markTex = canvasTex(64, 64, (g, w, h) => {
      for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#141414' : '#f4d43a'; g.fillRect(i * w / 4, 0, w / 4, h); }
      g.fillStyle = '#141414'; g.fillRect(0, h * 0.8, w, h * 0.2);
    });
    return markTex;
  }
  function buildPeople() {
    for (const rig of rigs.values()) {
      const p0 = rig.parts.find(p => p.raw && p.raw.who); if (!p0 || !p0.raw.person) continue;
      const meta = p0.raw.person, pz = Phys.POSES[meta.pose] || Phys.POSES.stand, X = Phys.bodyXf(meta), s = meta.s || 1, zc = p0.content ? p0.zc : 0;
      const front = meta.view === 'front';
      const at = (fw, up, lat) => { const q = X(fw, up, lat); return new V3(q[0], q[1], q[2] + zc); };
      const o0 = at(0, 0, 0), fwd = at(1, 0, 0).sub(o0).normalize(), up = at(0, 1, 0).sub(o0).normalize(), lat = at(0, 0, 1).sub(o0).normalize();
      const mats = {};
      for (const z of ZONES) { mats[z] = new THREE.MeshStandardMaterial({ color: HURT[0].clone(), roughness: 0.45, metalness: 0.05 }); laserPatch(mats[z], 1); }
      const body = new THREE.Group(), segs = [];
      const limb = (A, B, r, zone, wf) => {
        const d = B.clone().sub(A), len = d.length();
        const o = new THREE.Group(); o.position.copy(A).add(B).multiplyScalar(0.5);
        if (wf && wf !== 1) o.scale.set(front ? wf : 1, 1, front ? 1 : wf);
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(len, 1e-4), 4, 12), mats[zone]);
        if (len > 1e-6) m.quaternion.setFromUnitVectors(UPV, d.clone().divideScalar(len));
        m.castShadow = m.receiveShadow = true; o.add(m); body.add(o);
        segs.push({ A, B, r: r * (wf || 1), zone });
      };
      for (const g of pz.segs) {
        const [fA, uA, lA, fB, uB, lB, r, zone, mir, wf] = g;
        limb(at(fA, uA, lA), at(fB, uB, lB), r * s, zone, wf);
        if (mir) limb(at(fA, uA, -lA), at(fB, uB, -lB), r * s, zone, wf);
      }
      const hc = at(pz.head[0], pz.head[1], 0), hr = pz.head[2] * s;
      const head = new THREE.Mesh(new THREE.SphereGeometry(hr, 28, 18), mats.head);
      head.position.copy(hc); head.castShadow = head.receiveShadow = true; body.add(head);
      segs.push({ A: hc, B: hc, r: hr, zone: 'head' });
      const nose = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.2, 12, 8), mats.head);
      nose.position.copy(hc).addScaledVector(fwd, hr * 0.94).addScaledVector(up, -hr * 0.12); body.add(nose);
      const gear = meta.gear && meta.gear.helmet;
      if (gear) {
        const hm = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.2, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.MeshStandardMaterial({ color: GEAR[gear] || '#6b6f74', roughness: 0.6, metalness: gear === 'mild' ? 0.45 : 0.08, side: THREE.DoubleSide }));
        hm.position.copy(hc).addScaledVector(up, hr * 0.1); hm.quaternion.setFromUnitVectors(UPV, up); hm.castShadow = true; body.add(hm);
      } else {
        const capG = new THREE.SphereGeometry(hr * 1.01, 20, 4, 0, Math.PI * 2, 0, 0.5), capM = new THREE.MeshStandardMaterial({ map: dummyMark(), roughness: 0.45 });
        for (const sd of [1, -1]) { const c = new THREE.Mesh(capG, capM); c.position.copy(hc); c.quaternion.setFromUnitVectors(UPV, lat.clone().multiplyScalar(sd)); body.add(c); }
      }
      rig.g.add(body);
      for (const M of rig.recs) { M.person = true; M.mesh.visible = false; }
      const P = body.userData.person = { rig, mats, body, meta, segs, head: hc.clone().addScaledVector(up, hr * (gear ? 1.6 : 1.4)), lvl: -1, zl: {}, wounds: [], topple: null, fallA: FALL[meta.pose] != null ? FALL[meta.pose] : 40 };
      for (const z of ZONES) P.zl[z] = 0;
      P.tag = tagFor(meta.name);
      people.set(rig.grp, P);
    }
  }
  function tagFor(name) {
    if (!tagBox) { tagBox = document.createElement('div'); tagBox.className = 'ptags'; tagBox.setAttribute('aria-hidden', 'true'); }
    if (!tagBox.parentNode && renderer.domElement.parentNode) renderer.domElement.parentNode.appendChild(tagBox);
    const el = document.createElement('div'); el.className = 'ptag';
    const b = document.createElement('b'); b.textContent = name; const sp = document.createElement('span');
    el.append(b, sp); tagBox.appendChild(el);
    return el;
  }
  function setTag(P) {
    const sp = P.tag.lastChild;
    sp.textContent = P.lvl >= 0 ? Phys.STATUS[P.lvl] : '';
    P.tag.dataset.lvl = P.lvl;
  }
  function setZone(P, zone, lvl) {
    if (!(zone in P.zl) || lvl <= P.zl[zone]) return;
    P.zl[zone] = lvl; P.mats[zone].color.copy(HURT[clamp(lvl, 0, 4)]);
  }
  // a round (or a fragment) went through part of a person: a dark mark where it went in, and that part changes colour
  function wound(grp, zone, lvl, x, y, z, shot) {
    const P = people.get(grp); if (!P || P.rig.hidden) return;
    const pt = new V3(x, y, z);
    let best = null, bd = Infinity;
    for (const sg of P.segs) {
      if (sg.zone !== zone) continue;
      const ab = sV.copy(sg.B).sub(sg.A), L2 = ab.lengthSq(), u = L2 > 0 ? clamp(sV2.copy(pt).sub(sg.A).dot(ab) / L2, 0, 1) : 0;
      const q = sg.A.clone().addScaledVector(ab, u), d = pt.distanceTo(q) - sg.r;
      if (d < bd) { bd = d; best = { q, r: sg.r }; }
    }
    const m = new THREE.Mesh(woundGeo, woundMat);
    m.scale.setScalar(clamp(0.008 + 0.0035 * lvl, 0.006, 0.024) * (P.meta.s || 1));
    if (best) { const n = pt.clone().sub(best.q); if (n.lengthSq() < 1e-10) n.set(0, 0, 1); m.position.copy(best.q).addScaledVector(n.normalize(), best.r * 0.97); }
    else m.position.copy(pt);
    m.userData.shot = shot; m.userData.f = FR; P.rig.g.add(m); P.wounds.push(m);
    setZone(P, zone, lvl);
  }
  // the person's final state for this shot: every part at its level, the tag, and someone killed slumps or falls
  function hurt(grp, lvl, zl, dir) {
    const P = people.get(grp); if (!P) return;
    for (const z of ZONES) setZone(P, z, zl && zl[z] || 0);
    P.lvl = Math.max(P.lvl, lvl); setTag(P);
    if (P.lvl >= 4 && !P.topple && P.fallA && !P.rig.moved && P.rig.state !== 'fly' && !P.rig.hidden) P.topple = { t: 0, sgn: dir < 0 ? 1 : -1, done: false };
  }
  function poseRig(P, k) {
    const rig = P.rig, c = rig.c, a = P.topple.sgn * P.fallA * Math.PI / 180 * k;
    rig.q.setFromAxisAngle(sV.set(0, 0, 1), a);
    // pivot on the feet: pos = B - c - R(B - c)
    const d = new V3(0, rig.bot - c.y, 0);
    rig.pos.copy(d).sub(d.clone().applyQuaternion(rig.q));
    rigMatrix(rig);
  }
  function stepPeople(dt) {
    let busy = false;
    for (const P of people.values()) {
      const T = P.topple; if (!T || T.done) continue;
      if (P.rig.state === 'fly' || P.rig.hidden) { T.done = true; continue; }
      T.t += dt; const k = reduceM ? 1 : clamp(T.t / 1.3, 0, 1);
      poseRig(P, k * k * (3 - 2 * k));
      if (k >= 1) T.done = true; else busy = true;
    }
    return busy;
  }
  // a new shot starts: put everyone back to how they were before it (a replay must not stack its own marks twice)
  function peopleStart(shot, before) {
    for (const [grp, P] of people) {
      P.wounds = P.wounds.filter(m => { if (m.userData.shot !== shot) return true; m.removeFromParent(); return false; });
      const b = before && before[grp];
      for (const z of ZONES) { P.zl[z] = 0; P.mats[z].color.copy(HURT[0]); }
      P.lvl = -1;
      if (b) { for (const z of ZONES) setZone(P, z, b.zl && b.zl[z] || 0); P.lvl = b.lvl; }
      setTag(P);
      if (P.topple && !(b && b.lvl >= 4) && !P.rig.moved) { P.topple = null; P.rig.q.identity(); P.rig.pos.set(0, 0, 0); rigMatrix(P.rig); }
    }
  }
  function peopleReset() {
    for (const P of people.values()) { for (const m of P.wounds) m.removeFromParent(); P.wounds = []; }
    peopleStart(null, null);
  }
  function updateTags() {
    if (!tagBox || !people.size) return;
    const el = renderer.domElement, w = el.clientWidth, h = el.clientHeight, ox = el.offsetLeft, oy = el.offsetTop;
    for (const P of people.values()) {
      const t = P.tag;
      tagV.copy(P.head).applyMatrix4(P.rig.M).project(camera);
      if (P.rig.hidden || tagV.z > 1 || Math.abs(tagV.x) > 1.02 || Math.abs(tagV.y) > 1.02) { if (t.style.display !== 'none') t.style.display = 'none'; continue; }
      if (t.style.display) t.style.display = '';
      t.style.transform = `translate(${(ox + (tagV.x + 1) / 2 * w).toFixed(1)}px, ${(oy + (1 - tagV.y) / 2 * h).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
  function peopleInfo() {
    return [...people.values()].map(P => ({ name: P.meta.name, pose: P.meta.pose, lvl: P.lvl, zl: Object.assign({}, P.zl), wounds: P.wounds.length, toppled: !!P.topple, tag: P.tag.textContent, shown: P.tag.style.display !== 'none', head: P.head.clone().applyMatrix4(P.rig.M).toArray().map(v => +v.toFixed(3)) }));
  }
  const CHAR = new THREE.Color('#1c1917');
  function stepRigs(dt) {
    let busy = false;
    const sm = smOf(), g = env.vac ? 0 : 9.8 * sm * sm;
    for (const rig of rigs.values()) {
      if (rig.hidden) continue;
      if (rig.jolt) {
        const J = rig.jolt; J.t += dt;
        rig.pos.copy(J.d).multiplyScalar(J.A * Math.sin(J.t * 38) * Math.exp(-J.t * 6));
        if (J.t > 1) { rig.jolt = null; rig.pos.set(0, 0, 0); }
        rigMatrix(rig); busy = true;
      }
      if (rig.slumpT >= 0 && rig.slump < 1) {
        rig.slumpT += dt; const k = clamp(rig.slumpT / 4, 0, 1); rig.slump = k * k * (3 - 2 * k);
        rigMatrix(rig); busy = true;
      }
      if (rig.charT != null && rig.charT < 1) {
        rig.charT = Math.min(1, rig.charT + dt / 6);
        charRig(rig, rig.charT); rig.chShown = rig.charT;
        busy = true;
      }
      if (rig.state !== 'fly') continue;
      busy = true;
      // long arcs run faster (rig.ts), in small enough steps not to pass through anything
      const T = dt * (env.manual ? 1 : rig.ts || 1), nSub = Math.min(10, Math.max(1, Math.ceil(rig.vel.length() * T / (S * 0.04))));
      for (let sub = 0; sub < nSub && rig.state === 'fly'; sub++) flyStep(rig, T / nSub, g, sm);
    }
    return busy;
  }
  function flyStep(rig, dt, g, sm) {
    {
      const px = rig.pos.x, py = rig.pos.y, pz = rig.pos.z, q0 = rig.q.clone();
      rig.vel.y -= g * dt; rig.vel.multiplyScalar(Math.exp(-0.05 * dt));
      rig.pos.addScaledVector(rig.vel, dt);
      const wl = rig.w.length();
      if (wl > 1e-6) rig.q.premultiply(new THREE.Quaternion().setFromAxisAngle(sV.copy(rig.w).divideScalar(wl), wl * dt));
      rigMatrix(rig);
      let pen = 0, hit = false;
      for (const s of rig.samples) {
        sV.copy(s.v).applyMatrix4(rig.M);
        if (floor.visible && sV.y < gy()) pen = Math.max(pen, gy() - sV.y);
        else if (solidAt(sV.x, sV.y, sV.z)) { if (!s.skip) hit = true; }
        else s.skip = false;
      }
      if (hit) {
        rig.pos.set(px, py, pz); rig.q.copy(q0);
        rig.vel.multiplyScalar(-0.25); rig.w.multiplyScalar(0.5);
        rigMatrix(rig);
      }
      if (pen > 0) {
        rig.pos.y += pen;
        // a heavy piece coming down hard throws up the ground it lands on
        if (rig.vel.y < -4 && rig.size > S * 0.08) {
          const imp = -rig.vel.y / sm;
          FX.dust(rig.center.x, gy(), rig.center.z, '#' + env.floorColor.getHexString(), clamp(rig.size * (0.5 + imp / 60), S * 0.05, S * 0.8), Math.round(clamp(6 + imp / 4, 6, 18)), { a: 0.55 });
          shake(clamp(imp / 40, 0.15, 0.9) * clamp(rig.size / S * 2, 0.3, 1));
        }
        if (rig.vel.y < 0) rig.vel.y = -rig.vel.y * 0.22;
        rig.vel.x *= 0.7; rig.vel.z *= 0.7; rig.w.multiplyScalar(0.7);
        rigMatrix(rig);
      }
      const still = rig.vel.length() < Math.max(0.03, 0.6 * Math.sqrt(g * rig.size * 0.05 + 1e-9)) && rig.w.length() < 0.4;
      if ((hit || pen > 0) && still) { rig.state = 'rest'; rig.vel.set(0, 0, 0); rig.w.set(0, 0, 0); rig.ts = rig.tsC = 1; }
      // gone once it is well off to the side; thrown up, it comes back down
      if (Math.hypot(rig.center.x - center.x, rig.center.z - center.z) > Math.max(S * 6, env.farR || 0) || rig.center.y < floorY - S * 4) { rig.hidden = true; rig.g.visible = false; rig.state = 'gone'; }
    }
  }
  function clearRubble() { FX.clearRubble(); }
  function shake(a) { if (env.manual && env.F > 5) return; shakeAmt = Math.min(1.2, shakeAmt + a); }
  function clearFx() {
    FX.clear(); frags.count = 0; stGeo.setDrawRange(0, 0); shakeAmt = 0;
    FR = 0; cvT = [cV]; hkT = [hclk]; replaying = false;
    WR.clear();
  }
  let fxLive = false;
  function setLive(on) { fxLive = !!on; }
  let fxQuiet = false;
  function stepFx(dV, dS) {
    cV += dV;
    let alive = FX.step(dV, dS);
    // 'quiet': the only thing alive is debris lying still until it is time for it to go (nothing on screen changes)
    const fxA = alive, wrA = WR.step(dV, dS);
    if (wrA) alive = true;
    let other = false;
    if (stepRigs(dV)) other = true;
    if (stepPeople(dV)) other = true;
    hclk += dV * 1000;
    if (updateHeat(hclk)) other = true;
    if (stepGrow(dV, dS)) other = true;
    if (shakeAmt > 0) { shakeAmt = Math.max(0, shakeAmt - dS * 2.4); other = true; }
    if (other) alive = true;
    fxQuiet = alive && !other && (!fxA || FX.quiet()) && (!wrA || WR.quiet());
    return alive;
  }

  // ---------------------------------------------------------------- time going back
  // Each frame of a round (FR, counted from when the target loaded) writes down the view clock, the heat clock and
  // whatever changed on the things that move: the effects (fx3d), the loose bodies, the dummies, the holes still opening.
  // Replay (seek) puts all of it back as it was at any frame, without stepping anything; firing again from an earlier
  // frame (branch) forgets what came after and carries on live from there.
  let cV = 0, FR = 0, cvT = [0], hkT = [0], replaying = false;
  // a track: values that change now and then, kept as (frame, values) whenever they differ from the last ones
  const mkTrack = () => ({ F: [], V: [] });
  function trRec(tk, f, v) {
    const n = tk.F.length;
    if (n && tk.F[n - 1] >= f) { if (tk.F[n - 1] === f) tk.V[n - 1] = v; return; }
    if (n) { const p = tk.V[n - 1]; let same = true; for (let i = 0; i < v.length; i++) if (p[i] !== v[i]) { same = false; break; } if (same) return; }
    tk.F.push(f); tk.V.push(v);
  }
  // the values at frame f (+ a of the way to f + 1 when that frame was written too); null before the first
  function trAt(tk, f, a, out) {
    const F = tk.F; if (!F.length || f < F[0]) return null;
    let lo = 0, hi = F.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (F[m] <= f) lo = m; else hi = m - 1; }
    const v0 = tk.V[lo], v1 = lo + 1 < F.length && F[lo + 1] === f + 1 && a > 0 ? tk.V[lo + 1] : null;
    for (let i = 0; i < v0.length; i++) out[i] = v1 ? v0[i] + (v1[i] - v0[i]) * a : v0[i];
    return out;
  }
  function trCut(tk, f) { let n = tk.F.length; while (n && tk.F[n - 1] > f) n--; tk.F.length = n; tk.V.length = n; }
  const RIG_ST = ['still', 'fly', 'rest', 'gone'];
  const rigVals = r => [r.pos.x, r.pos.y, r.pos.z, r.q.x, r.q.y, r.q.z, r.q.w, r.slump, r.slumpT, r.charT == null ? -1 : r.charT, Math.max(0, RIG_ST.indexOf(r.state)), r.hidden ? 1 : 0, r.moved ? 1 : 0, r.ts || 1, r.tsC || 1];
  const pplVals = P => [P.zl.head, P.zl.chest, P.zl.abdomen, P.zl.arm, P.zl.leg, P.lvl, P.topple ? P.topple.t : -1, P.topple ? P.topple.sgn : 0, P.topple && P.topple.done ? 1 : 0];
  const growVals = g => [g.f, g.rimNow, g.age, g.cool, g.done ? 1 : 0];
  const tv = new Array(16);
  function charRig(rig, k) { for (const M of rig.recs) M.mat.color.copy(new THREE.Color(M.col0)).lerp(CHAR, 0.75 * k); }
  function rigApply(rig, v) {
    rig.pos.set(v[0], v[1], v[2]); rig.q.set(v[3], v[4], v[5], v[6]).normalize(); rig.slump = v[7];
    rigMatrix(rig);
    const hid = v[11] > 0.5; if (hid !== rig.hidden || rig.g.visible === hid) { rig.hidden = hid; rig.g.visible = !hid; }
    const ch = v[9] < 0 ? 0 : v[9]; if (rig.chShown !== ch) { rig.chShown = ch; charRig(rig, ch); }
  }
  function pplApply(P, v, f) {
    for (let i = 0; i < ZONES.length; i++) { const z = ZONES[i], l = Math.round(v[i]); if (P.zl[z] !== l) { P.zl[z] = l; P.mats[z].color.copy(HURT[clamp(l, 0, 4)]); } }
    const lvl = Math.round(v[5]); if (P.lvl !== lvl) { P.lvl = lvl; setTag(P); }
    for (const m of P.wounds) m.visible = m.userData.f == null || m.userData.f <= f;
  }
  // a new round starts at this frame: it is as far back as time can go
  function roundStart() {
    FX.prune(FR, cV);
    cvT[FR] = cV; hkT[FR] = hclk;
    for (const rig of rigs.values()) { if (!rig.tk) rig.tk = mkTrack(); trRec(rig.tk, FR, rigVals(rig)); }
    for (const P of people.values()) { if (!P.tk) P.tk = mkTrack(); trRec(P.tk, FR, pplVals(P)); }
    return FR;
  }
  // the start of a live frame that will be written down
  function tick() { FR++; FX.setFrame(FR); return FR; }
  // the end of it: write it down
  function record() {
    cvT[FR] = cV; hkT[FR] = hclk;
    FX.record(FR); WR.record(FR);
    for (const rig of rigs.values()) if (rig.tk) trRec(rig.tk, FR, rigVals(rig));
    for (const P of people.values()) { if (!P.tk) P.tk = mkTrack(); trRec(P.tk, FR, pplVals(P)); }
    for (const g of growing) trRec(g.tk, FR, growVals(g));
  }
  // show frame f (+ a of the way to the next) from what was written down
  function seek(f, a) {
    f = clamp(f, 0, FR); if (f >= FR) a = 0;
    replaying = true;
    const c0 = cvT[f] != null ? cvT[f] : cV, c1 = a > 0 && cvT[f + 1] != null ? cvT[f + 1] : c0;
    const h0 = hkT[f] != null ? hkT[f] : hclk, h1 = a > 0 && hkT[f + 1] != null ? hkT[f + 1] : h0;
    cV = c0 + (c1 - c0) * a; hclk = h0 + (h1 - h0) * a;
    FX.seek(f, a, cV); WR.seek(f, a);
    for (const rig of rigs.values()) if (rig.tk && trAt(rig.tk, f, a, tv)) rigApply(rig, tv);
    for (const P of people.values()) if (P.tk && trAt(P.tk, f, a, tv)) pplApply(P, tv, f);
    for (const g of GROW.values()) {
      if (!g.tk) continue;
      if (!trAt(g.tk, f, a, tv)) { g.f = 0; g.done = false; continue; }
      g.f = tv[0]; g.rimNow = tv[1]; g.age = tv[2]; g.cool = tv[3]; g.done = tv[4] > 0.5;
    }
    shakeAmt = 0;
  }
  // back to the live edge: from the last frame (nothing lost), or from an earlier one (what came after is forgotten)
  function goLive(f) {
    f = clamp(f == null ? FR : f, 0, FR);
    if (f >= FR) { seek(FR, 0); replaying = false; return; }
    const cvAt = i => cvT[clamp(i, 0, f)];
    cV = cvT[f]; hclk = hkT[f];
    FX.truncate(f, cV, cvAt); WR.truncate(f);
    const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), u = new Array(16);
    for (const rig of rigs.values()) {
      if (!rig.tk) continue;
      trCut(rig.tk, f);
      if (!trAt(rig.tk, f, 0, tv)) continue;
      rigApply(rig, tv);
      rig.slumpT = tv[8]; rig.charT = tv[9] < 0 ? null : tv[9]; rig.state = RIG_ST[tv[10] | 0]; rig.moved = tv[12] > 0.5; rig.ts = tv[13]; rig.tsC = tv[14];
      rig.jolt = null; rig.vel.set(0, 0, 0); rig.w.set(0, 0, 0);
      const F = rig.tk.F, n = F.length;
      if (rig.state === 'fly' && n >= 2 && F[n - 1] === f && F[n - 2] === f - 1) {
        const a = rig.tk.V[n - 2], b = rig.tk.V[n - 1], dt = (cvT[f] - cvT[f - 1]) * (env.manual ? 1 : rig.ts || 1);
        if (dt > 1e-12) {
          rig.vel.set((b[0] - a[0]) / dt, (b[1] - a[1]) / dt, (b[2] - a[2]) / dt);
          q0.set(a[3], a[4], a[5], a[6]).normalize(); q1.set(b[3], b[4], b[5], b[6]).normalize();
          const dq = q1.multiply(q0.invert()), ang = 2 * Math.acos(clamp(dq.w, -1, 1)), s = Math.sqrt(Math.max(1 - dq.w * dq.w, 0));
          if (s > 1e-6 && ang > 1e-9) { const k = (ang > Math.PI ? ang - 2 * Math.PI : ang) / dt / s; rig.w.set(dq.x * k, dq.y * k, dq.z * k); }
        }
      }
    }
    for (const P of people.values()) {
      if (!P.tk) continue;
      trCut(P.tk, f);
      P.wounds = P.wounds.filter(m => { if (m.userData.f == null || m.userData.f <= f) return true; m.removeFromParent(); return false; });
      if (!trAt(P.tk, f, 0, u)) continue;
      pplApply(P, u, f);
      P.topple = u[6] < 0 ? null : { t: u[6], sgn: u[7], done: u[8] > 0.5 };
    }
    for (const [h, g] of GROW) {
      trCut(g.tk, f);
      if (g.tk.F.length < 2) { GROW.delete(h); growing.delete(g); continue; }
      trAt(g.tk, f, 0, tv);
      g.f = tv[0]; g.rimNow = tv[1]; g.age = tv[2]; g.cool = tv[3]; g.done = tv[4] > 0.5; g.pend = [];
      if (!g.done || g.rimNow >= 0.02) growing.add(g); else growing.delete(g);
    }
    for (const [h, b] of heatBorn) if (b > hclk) heatBorn.delete(h);
    cvT.length = f + 1; hkT.length = f + 1; FR = f;
    FX.setFrame(FR);
    replaying = false; shakeAmt = 0;
  }

  // ---------------------------------------------------------------- camera
  let tween = null, userTook = false;
  controls.addEventListener('start', () => { tween = null; userTook = true; });
  function camFor(name, aim) {
    const V = T.world.view, a = aim || { x: center.x, y: center.y, z: 0 };
    const bench = T.src === 'bench';
    switch (name) {
      case 'front': {
        // over the shoulder of the weapon when one shows: behind its back end, up and to the side, so the gun and what
        // it is aimed at are both in frame (the old spot sat inside anything longer than a rifle)
        const wb = ARM.bounds();
        if (wb) {
          // look at a point down the line a little past the muzzle (never past the aim point), from behind the back end
          const r = ARM.root.position, th = ARM.root.rotation.z, dx = Math.cos(th), dy = Math.sin(th);
          const len = Math.max(0.3, Math.hypot(wb.max.x - wb.min.x, wb.max.y - wb.min.y) * 0.9);
          const ahead = Math.min(1.2 * len + 0.6, Math.max(0.5, (a.x - r.x) * dx + (a.y - r.y) * dy)), back = len + 0.35 * len + 0.25;
          // high enough to see over a tall breech or turret
          const up = Math.max(0.1 * len + 0.06, wb.max.y - r.y + 0.15 * len + 0.04);
          return { pos: new V3(r.x - dx * back, r.y - dy * back + up, r.z + 0.3 * len + 0.1), tgt: new V3(r.x + dx * ahead, r.y + dy * ahead, r.z) };
        }
        return { pos: new V3(V[0] - 0.12 * S, a.y + 0.06 * S, a.z + 0.1 * S), tgt: new V3(a.x + 0.15 * S, a.y, a.z) };
      }
      case 'back': return { pos: new V3(V[2] + 0.45 * S, a.y + 0.14 * S, a.z + 0.5 * S), tgt: new V3(a.x + 0.1 * S, a.y, a.z) };
      case 'top': return { pos: new V3(center.x - 0.05 * S, V[3] + 0.95 * S, a.z + 0.12 * S), tgt: center.clone().setZ(a.z) };
      case 'side': return { pos: new V3(center.x - 0.06 * S, center.y + 0.12 * S, 1.15 * S), tgt: center.clone() };
      default:
        if (dressView && !bench) return { pos: new V3(...dressView.pos), tgt: new V3(...dressView.tgt) };
        return bench
          ? { pos: new V3(center.x - 0.62 * S, center.y + 0.3 * S, 0.8 * S), tgt: center.clone() }
          : { pos: new V3(center.x - 0.3 * S, center.y + 0.2 * S, 1.05 * S), tgt: center.clone() };
    }
  }
  function view(name, aim, instant) {
    const c = camFor(name, aim);
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.copy(c.pos); controls.target.copy(c.tgt); tween = null; controls.update(); return; }
    tween = { t: 0, dur: 0.7, p0: camera.position.clone(), t0: controls.target.clone(), p1: c.pos, t1: c.tgt };
  }
  // follow a moving point during playback, keeping the user's viewing angle
  function follow(x, y, z, dist, dt) {
    if (userTook || wide || bcamOn) return;
    tween = null;
    const k = 1 - Math.exp(-dt * 5);
    const off = camera.position.clone().sub(controls.target);
    const d = off.length(), nd = d + (dist - d) * (1 - Math.exp(-dt * 2.2));
    controls.target.lerp(tmpV.set(x, y, z), k);
    camera.position.copy(controls.target).addScaledVector(off.normalize(), nd);
    if (controls.maxDistance > S * 8 && nd < S * 8) controls.maxDistance = S * 8;
  }
  // a fireball bigger than the scene: the camera backs off as it grows (on the same clock), keeping all of it in frame,
  // then settles on what is left once it has cooled
  function wideCam(B) {
    if (wide && wide.B.rf >= B.rf && !wide.B.dead) return;
    const off = camera.position.clone().sub(controls.target);
    const d0 = off.length(); off.normalize(); off.y = Math.max(off.y, 0.22); off.normalize();
    wide = { B, off, d0, dist: d0, e: { x: B.x, y: B.y0, z: B.z }, rf: B.rf, p2: false };
    tween = null;
  }
  function wideFit(dist) {
    controls.maxDistance = Math.max(controls.maxDistance, S * 8, dist * 1.6);
    if (camera.far < dist * 8) { camera.far = dist * 8; camera.updateProjectionMatrix(); }
    if (scene.fog) {
      if (!fogBase) fogBase = [scene.fog.near, scene.fog.far];
      scene.fog.near = Math.max(fogBase[0], dist * 0.9); scene.fog.far = Math.max(fogBase[1], dist * 4);
    }
    if (floor.visible && dist * 7 > floor.scale.x) { const fsz = dist * 9; floor.scale.set(fsz, fsz, 1); gridTex.repeat.set(fsz / floorTile, fsz / floorTile); }
  }
  const tmpW = new V3();
  function wideStep(dt) {
    // the camera backs off with the fireball up to 200 km; past that (a 1e100 m/s shot makes one 1e63 m wide) the numbers stop
    // fitting in the GPU's 32-bit floats and the view matrix turns to NaN
    const B = wide.B, Rv = clamp(isFinite(B.Rv) ? B.Rv : 2e5, S * 0.02, 2e5);
    const want = Math.max(wide.d0, Rv * 4.2), k = 1 - Math.exp(-dt * 6);
    const by = clamp(isFinite(B.y) ? B.y : B.y0, B.y0, B.y0 + Rv * 2); // a rising fireball, but not off into space after it
    const tgt = tmpW.set(B.x, (floor.visible ? Math.max(by, gy()) : by) + Rv * 0.9, B.z);
    const moving = want > wide.dist * 1.001 || controls.target.distanceTo(tgt) > S * 1e-3;
    if (want > wide.dist) wide.dist += (want - wide.dist) * k;
    controls.target.lerp(tgt, 1 - Math.exp(-dt * 5));
    camera.position.copy(controls.target).addScaledVector(wide.off, wide.dist);
    wideFit(wide.dist);
    return moving;
  }
  function bulletCam(on, L) {
    bcamOn = !!on; bcamL = L || bcamL;
    if (!T) return;
    controls.minDistance = bcamOn ? bcamL * 1.2 : S * 0.015;
    if (!bcamOn) { camera.far = S * 120; camera.updateProjectionMatrix(); setMotes(null); preview(null); capDetail(null); }
  }
  // pose the camera: 'tween' eases there (idle), otherwise it is set outright unless the user has grabbed the view
  function bcamPose(p, t, how) {
    if (how === 'tween') {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.set(p[0], p[1], p[2]); controls.target.set(t[0], t[1], t[2]); tween = null; controls.update(); return; }
      tween = { t: 0, dur: 0.8, p0: camera.position.clone(), t0: controls.target.clone(), p1: new V3(p[0], p[1], p[2]), t1: new V3(t[0], t[1], t[2]) };
      return;
    }
    if (userTook) return;
    tween = null; camera.position.set(p[0], p[1], p[2]); controls.target.set(t[0], t[1], t[2]);
  }
  // the round sitting at the start of the bullet cam, before the shot
  function preview(o) {
    if (!o) { if (prevG) { prevG.visible = false; if (prevG.userData.cone) prevG.userData.cone.visible = false; } return; }
    if (!prevG || prevArt !== o.art || prevG.parent !== pgroup) {
      if (prevG) { pgroup.remove(prevG); if (prevG.userData.cone) { pgroup.remove(prevG.userData.cone); prevG.userData.cone.material.dispose(); } }
      prevG = makeProjMesh(o.art); prevArt = o.art; pgroup.add(prevG);
    }
    prevG.visible = true; prevG.position.set(o.x, o.y, o.z);
    prevG.rotation.order = 'ZYX'; prevG.rotation.set(o.spin || 0, 0, o.ang);
    prevG.scale.set(o.L, o.D, o.D);
    machCone(prevG, o, 1);
  }
  // dust hanging in the air along the shot line: from a few centimetres it is what shows the round is moving
  let moteTex = null;
  function setMotes(a) {
    if (motes) { scene.remove(motes); motes.geometry.dispose(); motes.material.dispose(); motes = null; }
    if (!a) return;
    if (!moteTex) moteTex = canvasTex(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); });
    const R = Phys.rng('motes'), n = 520, pos = new Float32Array(n * 3);
    const dx = a.x1 - a.x0, dy = a.y1 - a.y0, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, rad = a.L * 14;
    for (let i = 0; i < n; i++) {
      const u = -0.1 + R() * 1.2, r = rad * Math.sqrt(R()), th = R() * 6.2832, nx = Math.cos(th) * r, nz = Math.sin(th) * r;
      pos[i * 3] = a.x0 + dx * u - uy * nx; pos[i * 3 + 1] = a.y0 + dy * u + ux * nx; pos[i * 3 + 2] = a.z + nz;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    motes = new THREE.Points(g, new THREE.PointsMaterial({ map: moteTex, size: a.L * 0.09, color: '#d8dde4', transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
    motes.frustumCulled = false; scene.add(motes);
  }
  function holdCam() { userTook = true; tween = null; wide = null; }
  function resetFollow() {
    userTook = false; wide = null;
    if (T) { controls.maxDistance = Math.max(S * 8, camera.position.distanceTo(controls.target) * 1.05); }
    if (fogBase && scene.fog) { scene.fog.near = fogBase[0]; scene.fog.far = fogBase[1]; }
    fogBase = null;
  }

  // ---------------------------------------------------------------- picking
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

  // ---------------------------------------------------------------- probe
  // what is at the exact point under the cursor: its name, temperature and state, read from what is drawn there.
  // Inside a hole the drawn surface is the hole's wall further in (see FRAG_CUT), found here the same way.
  const fr = x => x - Math.floor(x);
  const nHash = (x, y, z) => { x = fr(x * 0.3183099 + 0.1) * 17; y = fr(y * 0.3183099 + 0.1) * 17; z = fr(z * 0.3183099 + 0.1) * 17; return fr(x * y * z * (x + y + z)); };
  function nNoise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let fx = x - ix, fy = y - iy, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const L = (a, b, t) => a + (b - a) * t, h = (a, b, c) => nHash(ix + a, iy + b, iz + c);
    return L(L(L(h(0, 0, 0), h(1, 0, 0), fx), L(h(0, 1, 0), h(1, 1, 0), fx), fy), L(L(h(0, 0, 1), h(1, 0, 1), fx), L(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
  }
  // the hole or cut channel a point (in the part's own frame) is in: -1 none, else the hole index (channels: 100 + i)
  function inCut(U, p) {
    for (let i = 0; i < U.uNS.value; i++) {
      const s = U.uSp.value[i], k = U.uSk.value[i], r = s.w; if (r <= 0) continue;
      const qx = p.x - s.x, qy = p.y - s.y, qz = p.z - s.z, dd = Math.hypot(qx, qy, qz), jag = k.x;
      if (dd > r * (1 + jag)) continue;
      let rr = r;
      if (jag > 0) { const c = 3.2 / r, nx = qx * c + k.z, ny = qy * c + k.z, nz = qz * c + k.z; rr = r * (1 + jag * ((nNoise(nx, ny, nz) * 0.65 + nNoise(nx * 2.7, ny * 2.7, nz * 2.7) * 0.35) * 2 - 1)); }
      if (dd < rr) return i;
    }
    for (let i = 0; i < U.uNC.value; i++) {
      const A = U.uCA.value[i], B = U.uCB.value[i]; if (B.w > 0.5) continue;
      const abx = B.x - A.x, aby = B.y - A.y, abz = B.z - A.z, L2 = Math.max(abx * abx + aby * aby + abz * abz, 1e-14);
      const t = clamp(((p.x - A.x) * abx + (p.y - A.y) * aby + (p.z - A.z) * abz) / L2, 0, 1);
      if (Math.hypot(p.x - A.x - abx * t, p.y - A.y - aby * t, p.z - A.z - abz * t) < A.w) return 100 + i;
    }
    return -1;
  }
  const inPoly = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const clipped = (mat, p) => (mat.clippingPlanes || []).some(pl => pl.distanceToPoint(p) < 0);
  // temperature at a point of a part (its own frame), from the same heat spots the shader glows with
  function heatAt(U, p) {
    let T = 293;
    for (let i = 0; i < U.uNH.value; i++) {
      const h = U.uHt.value[i], k = U.uHk.value[i], r = h.w; if (!(r > 0)) continue;
      const dd = Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z); if (dd > r) continue;
      let f = 1 - dd / r; f = f * f * (3 - 2 * f);
      T = Math.max(T, 293 + (k.x - 293) * f);
    }
    for (let i = 0; i < U.uNS.value; i++) {
      const s = U.uSp.value[i], hw = U.uSk.value[i].w; if (s.w <= 0 || hw <= 0) continue;
      const dd = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z), r = s.w * (1 + U.uSk.value[i].x);
      if (dd < r * 1.35) T = Math.max(T, 900 + 2900 * hw * (dd < r ? 1 : 1 - (dd - r) / (r * 0.35)));
    }
    return T;
  }
  const BOIL = { alu: 2743, al5083: 2743, castal: 2743, mild: 3134, plate: 3134, hsla: 3134, rha: 3134, ar500: 3134, hy80: 3134, castiron: 3134, copper: 2835, lead: 2022, gold: 3129, tungsten: 5828, ti: 3560, du: 4404, water: 373 };
  const glowName = T => T < 900 ? 'dull red' : T < 1050 ? 'cherry red' : T < 1250 ? 'orange' : T < 1450 ? 'yellow' : 'white';
  // the state of a material at temperature T (K): th = Phys.therm-style { melt, burn }, o: what has happened to it
  function stateOf(T, th, o = {}) {
    let s;
    if (T >= 1.8e12) s = 'Quark-gluon plasma (protons and neutrons melted)';
    else if (T >= 1e10) s = 'Nuclear plasma (nuclei broken into protons and neutrons)';
    else if (T >= 1e4) s = 'Plasma (atoms stripped of their electrons)';
    else if (!(T > 0)) s = 'Solid, at absolute zero';
    else if (o.vap) s = 'Vaporizing';
    else if (o.gas) s = 'Gas';
    else if (th.burn) s = o.spent ? 'Burnt out' : T >= th.melt ? 'Burning' : o.char ? 'Charred' : T >= 373 ? 'Hot' : T < 263 ? 'Solid, frosted over' : 'Solid';
    else if (o.mid === 'water') s = T >= 373 ? 'Boiling' : T <= 273 ? 'Frozen (ice)' : 'Liquid';
    else if (o.mid === 'ice' || o.mid === 'snow') s = T >= 373 ? 'Boiling' : T >= 273 ? 'Melted (water)' : 'Solid (ice)';
    else if (T >= (BOIL[o.mid] || Math.max(th.melt * 2, 2800))) s = 'Vaporizing';
    else if (T >= th.melt) s = 'Molten';
    else if (T >= th.melt * 0.93) s = 'Melting';
    else if (T >= 798) s = 'Glowing ' + glowName(T);
    else s = T >= 333 ? 'Solid, hot' : T < 120 ? 'Solid, cryogenic' : T < 263 ? 'Solid, frosted over' : 'Solid';
    return o.cond ? s + ' \u00b7 ' + o.cond : s;
  }
  const LOOKS = {
    granite: ['Granite cladding', 'granite'], concrete: ['Concrete', 'concrete'], paint: ['Painted plaster', 'drywall'], terrazzo: ['Terrazzo floor', 'concrete'],
    epoxy: ['Epoxy floor coat', 'plastic'], grass: ['Grass', 'paper'], paving: ['Paving slabs', 'concrete'], strata: ['Soil and rock', 'soil'],
    steel: ['Steel', 'mild'], turned: ['Machined steel', 'mild'], rack: ['Steel shelving', 'mild'], rackOrange: ['Painted steel racking', 'mild'],
    gold: ['Gold', 'gold'], bronze: ['Bronze', 'copper'], hazard: ['Hazard-striped steel', 'mild'], dark: ['Dark steel', 'mild'], black: ['Black steel', 'mild'],
    rubber: ['Rubber', 'rubber'], hedge: ['Hedge leaves', 'paper'], leaf: ['Tree leaves', 'paper'], leaf2: ['Tree leaves', 'paper'], bark: ['Tree trunk (wood)', 'oak'],
    window: ['Window glass', 'glass'], lamp: ['Lamp', 'glass'], lampWarm: ['Lamp', 'glass'], red: ['Painted metal', 'mild'], yellow: ['Painted metal', 'mild'],
    white: ['Painted metal', 'mild'], cardboard: ['Cardboard', 'cardboard'], crate: ['Wooden crate', 'pine'], vent: ['Air vent (steel)', 'mild'], flag: ['Flag (fabric)', 'linen'],
  };
  const PJ = { o: new V3(), p: new V3(), d: new V3(), q: new V3(), M4: new THREE.Matrix4() };
  function probe(cx, cy) {
    if (!T) return null;
    const r = canvas.getBoundingClientRect();
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const res = probeStatic();
    // in front of it: a fireball (its glowing gas), or a chunk broken loose (flying or landed somewhere new)
    let near = res ? res.d : Infinity, out = res;
    for (const B of FX.shown ? FX.shown() : FX.blasts()) {
      if (!B.fb || !B.fb.visible || B.a < 0.3 || !(B.Rv > 0)) continue;
      const R0 = B.Rv * 0.8, c = PJ.q.set(B.x, B.y, B.z), t = c.clone().sub(ray.ray.origin).dot(ray.ray.direction);
      const d2 = ray.ray.distanceSqToPoint(c); if (d2 > R0 * R0) continue;
      const t0 = t - Math.sqrt(R0 * R0 - d2); if (t0 < 0 || t0 >= near) continue;
      if (B.rt) { const P = PJ.o.copy(ray.ray.direction).multiplyScalar(t0).add(ray.ray.origin).sub(c), dl = P.length(); if (dl > 1e-9 && dl > reachAt(B, P.x / dl, P.y / dl, P.z / dl) * 1.02) continue; }
      near = t0;
      out = { name: B.cool > 0.6 ? 'Smoke and hot gas' : 'Fireball', sub: B.cool > 0 ? 'rising and cooling' : 'burning explosive gas, still growing', T: B.T, state: 'Gas' + (B.T >= 798 ? ', glowing ' + glowName(B.T) : ''), d: t0 };
    }
    const dh = WR.pick(ray.ray, near);
    if (dh) {
      const L = LOOKS[dh.look] || ['Debris', ''], th = Phys.therm({ mid: L[1] || 'concrete' }), pt = new V3().copy(dh.point), Tk = LZ.Tat(pt, 293 + dh.glow * 1700);
      out = { name: L[0], sub: dh.flying ? 'broken loose, in the air' : 'broken loose, come to rest', T: Tk, state: stateOf(Tk, th, { mid: L[1], vap: dh.vap, char: dh.char > 0.3 }), d: dh.dist, pt, tg: { kind: 'scenery', key: 'd' + dh.id, rest: pt.clone(), mid: L[1] || 'concrete', look: dh.look } };
    }
    return out;
  }
  function probeStatic() {
    const roots = [tgroup, xgroup]; if (cutOn && cap.visible) roots.push(cap);
    const hits = ray.intersectObjects(roots, true);
    const shown = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    const recOf = part => meshes.find(M => M.p === part);
    for (const h of hits) {
      const o = h.object, mat = o.material;
      if (!o.isMesh || Array.isArray(mat) || !shown(o)) continue;
      if (o === cap) {
        const at = T.world.at ? T.world.at(h.point.x, h.point.y, 0.001) : null;
        if (!at || !at.part) continue;
        const M = recOf(at.part), th = Phys.therm(at.part);
        const rp = new V3(h.point.x, h.point.y, cutZ); if (M && M.U) rp.applyMatrix4(M.U.uRigI.value);
        const Tk = LZ.Tat(rp, M && M.U ? heatAt(M.U, rp) : 293);
        return { name: at.part.m.name, sub: at.part.label + ' (cut open)', T: Tk, state: stateOf(Tk, th, { mid: at.part.mid, spent: at.part.spent, gas: !!at.part.m.gas }), d: h.distance, pt: h.point.clone(), tg: at.part.m.gas ? null : { kind: 'part', key: 'p' + at.part.i, rest: rp, mid: at.part.mid, part: at.part } };
      }
      if (mat.visible === false || mat.opacity === 0 || clipped(mat, h.point)) continue;
      // scenery broken loose has flown from where its geometry was made: nothing of it is here now
      const ab = o.geometry.attributes.aBody;
      let bo = null;
      if (ab && h.face) { const id = Math.round(ab.getX(h.face.a)); if (id > 0) { bo = WR.body(id); if (bo.broke) continue; } }
      // a crash-test dummy
      let pr = null; for (let x = o; x && !pr; x = x.parent) if (x.userData.person) pr = x.userData.person;
      if (pr) {
        const zone = Object.keys(pr.mats).find(z => pr.mats[z] === mat), sp = pr.tag.querySelector('span');
        const hurtTxt = sp && sp.textContent ? sp.textContent : 'Unhurt';
        let Tk = 310; for (const M of pr.rig.recs || []) if (M.U) Tk = Math.max(Tk, heatAt(M.U, PJ.p.copy(h.point).applyMatrix4(M.U.uRigI.value)));
        Tk = Math.max(Tk, LZ.Tat(h.point, Tk));
        return { pt: h.point.clone(), tg: { kind: 'person', key: 'h' + pr.rig.grp, rest: h.point.clone(), mid: 'tissue', grp: pr.rig.grp, zone }, name: pr.meta.name, sub: 'Crash-test dummy' + (zone ? ', ' + zone.replace(/([A-Z])/g, ' $1').toLowerCase() : ''), T: Tk, state: Tk >= 620 ? 'Burning \u00b7 ' + hurtTxt : hurtTxt, d: h.distance };
      }
      // whose material is it: a part's own mesh (or a piece of it), or the rest of the structure carried on beyond the slice
      let M = null, frame = null;
      if (o.userData.part) { M = recOf(o.userData.part); frame = M && M.U ? M.U.uRigI.value : null; }
      else if (mat.userData && /^[sr]\d+$/.test(mat.userData.uk || '')) { M = meshes[+mat.userData.uk.slice(1)]; frame = M && M.U ? (mat.userData.uk[0] === 's' ? IDENT : M.U.uRigI.value) : null; }
      if (M && (M.p.ghost || M.p.gone || M.p.m.gas)) continue;
      if (M && M.U) {
        const U = M.U, p = PJ.p.copy(h.point).applyMatrix4(frame);
        let cond = '';
        if (inCut(U, p) >= 0) {
          // inside a hole: the wall seen through it, where the line of sight comes back into the material
          const oc = PJ.o.copy(camera.position).applyMatrix4(frame), dir = PJ.d.copy(p).sub(oc).normalize();
          let a = 0, b = 0, out = false;
          const lim = 4 * S, st0 = S * 0.004;
          for (let t = st0, i = 0; i < 400 && t < lim; i++, t *= 1.08) { if (inCut(U, PJ.q.copy(dir).multiplyScalar(t).add(p)) < 0) { b = t; out = true; break; } a = t; }
          if (!out) continue;
          for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (inCut(U, PJ.q.copy(dir).multiplyScalar(m).add(p)) >= 0) a = m; else b = m; }
          const q = PJ.q.copy(dir).multiplyScalar(b).add(p);
          const zr = mat.userData.uk && mat.userData.uk[0] === 's' ? null : U.uZr.value, zx = U.uZr.value;
          const solid = (zr ? q.z >= zr.x && q.z <= zr.y : !(q.z > zx.x && q.z < zx.y)) && (M.p.poly.length < 3 || inPoly(M.p.poly, q.x, q.y));
          const qw = PJ.d.copy(q).applyMatrix4(PJ.M4.copy(frame).invert());
          if (!solid || clipped(mat, qw)) continue;
          p.copy(q); cond = 'crater wall';
        }
        const Tk = LZ.Tat(p, heatAt(U, p)), th = Phys.therm(M.p);
        if (!cond && M.rig && (M.rig.moved || M.rig.state === 'fly' || M.rig.state === 'rest')) cond = 'knocked loose';
        if (!cond && M.p.craze) cond = 'cracked';
        return { pt: h.point.clone(), tg: { kind: 'part', key: 'p' + M.p.i, rest: p.clone(), mid: M.p.mid, part: M.p }, name: M.p.m.name, sub: M.p.label, T: Tk, state: stateOf(Tk, th, { mid: M.p.mid, spent: M.p.spent || M.spentFx, char: Tk < th.melt && M.p.spent, cond }), d: h.distance };
      }
      // scenery
      const look = mat.userData && mat.userData.look, L = LOOKS[look];
      if (!L) continue;
      const th = Phys.therm({ mid: L[1] }), glow = bo ? bo.glow : 0;
      const Tk = LZ.Tat(h.point, 293 + glow * 1700);
      let cond = '';
      const SC = WR.uniforms.uScorch.value, nS = WR.uniforms.uNScorch.value;
      for (let i = 0; i < nS; i++) { const s = SC[i]; if (Math.hypot(h.point.x - s.x, h.point.y - s.y, h.point.z - s.z) < s.w * 0.75) { cond = th.burn ? '' : 'scorched'; if (th.burn) bo = Object.assign({}, bo, { char: 1 }); break; } }
      return { pt: h.point.clone(), tg: { kind: 'scenery', key: 'l' + look, rest: h.point.clone(), mid: L[1], look }, name: L[0], sub: '', T: Tk, state: stateOf(Tk, th, { mid: L[1], char: bo && bo.char > 0.3, cond }), d: h.distance };
    }
    return null;
  }
  // the laser: what the beam lands on (the same things the probe reads), and the laser itself
  function laserTarget(cx, cy) {
    if (!T) return null;
    const r = canvas.getBoundingClientRect();
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let res = probeStatic();
    const dh = WR.pick(ray.ray, res ? res.d : Infinity);
    if (dh) {
      const L = LOOKS[dh.look] || ['Debris', 'concrete'], pt = new V3().copy(dh.point);
      res = { T: LZ.Tat(pt, 293 + dh.glow * 1700), d: dh.dist, pt, tg: { kind: 'scenery', key: 'd' + dh.id, rest: pt.clone(), mid: L[1] || 'concrete', look: dh.look } };
    }
    return res && res.pt ? res : null;
  }
  let lzHoles = false;
  const LZ = makeLaser({ scene, camera, Phys, target: laserTarget, spark: (...a) => FX.spark(...a), puff: (...a) => FX.puff(...a),
    // molten droplets run out of the pool and fall, orange at first, dark once they have cooled
    drip: d => { const sm = smOf(), g = env.vac ? 0 : 9.8 * sm * sm, rn = () => Math.random() - 0.5; for (let i = 0; i < d.n; i++) FX.chunk({ x: d.x, y: d.y, z: d.z, vx: rn() * 0.5 * sm, vy: Math.random() * 0.35 * sm, vz: rn() * 0.5 * sm, s: d.size * (0.6 + Math.random() * 0.8), color: new THREE.Color(d.cold ? '#cfe6ff' : '#2a2623'), g, drag: 0.15, glow: d.cold ? 0 : reduceM ? 0.7 : 1, cool: 1.8 }); },
    hurt: (g, l, zl) => hurt(g, l, zl, 0), holesChanged: () => { lzHoles = true; }, world: () => T && T.world });
  function laserStep(dt, b) { const r = LZ.step(dt, b); r.holes = lzHoles; lzHoles = false; return r; }
  function pick(cx, cy) {
    if (!T) return null;
    const r = canvas.getBoundingClientRect();
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const objs = meshes.filter(M => M.mesh.visible && (!M.rig || (!M.rig.hidden && !M.rig.moved)) && !M.p.ghost && !M.p.gone).map(M => M.mesh);
    if (cutOn) objs.push(cap);
    const hits = ray.intersectObjects(objs, true);
    for (const h of hits) {
      if (h.object !== cap && !h.object.userData.part) continue;
      if (h.object === cap) return { x: h.point.x, y: h.point.y, z: cutZ, part: null, cap: true };
      if (cutOn && h.point.z > cutZ + S * 1e-4) continue;
      return { x: h.point.x, y: h.point.y, z: h.point.z, part: h.object.userData.part };
    }
    return null;
  }

  // a shot from the camera through a screen point (null: the middle of the view). p is where the ray first meets
  // something (a part, a person, a piece of scenery or the ground), or a point out in the air if it meets nothing
  // the sandbox's first-person gun (see ARM.hold): on while the player shoots from the camera
  let vmOn = false, vmTgt = null;
  function viewModel(on, ammo) {
    if (on) { vmOn = true; ARM.hold(camera, ammo, vmTgt); armPad(); }
    else if (vmOn) { vmOn = false; vmTgt = null; ARM.hold(null); ARM.place(lastAim && !lastAim.noLine ? lastAim : null); armPad(); }
    forceDraw = true;
  }
  controls.addEventListener('start', () => { vmTgt = null; });
  // keyboard orbit: turn the view round its target by dAz (radians, left-right) and dEl (up-down)
  function orbitBy(dAz, dEl) {
    const off = camera.position.clone().sub(controls.target), sp = new THREE.Spherical().setFromVector3(off);
    sp.theta += dAz; sp.phi = clamp(sp.phi - dEl, 0.08, Math.PI * 0.49); sp.makeSafe();
    camera.position.copy(controls.target).add(off.setFromSpherical(sp));
    userTook = true; tween = null; wide = null; vmTgt = null; controls.update(); forceDraw = true;
  }
  function shootRay(cx, cy) {
    if (!T) return null;
    const r = canvas.getBoundingClientRect();
    if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const hp = pick(cx, cy);
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin.clone(), d = ray.ray.direction.clone().normalize();
    let best = Infinity, p = null, kind = 'air';
    if (hp) { p = new V3(hp.x, hp.y, hp.z); best = p.distanceTo(o); kind = 'part'; }
    const extra = [];
    for (const P of people.values()) if (P.body && !P.rig.hidden) extra.push(P.body);
    for (const c of xgroup.children) if (c.visible && c.isMesh && !c.isInstancedMesh) extra.push(c);
    const hs = ray.intersectObjects(extra, true);
    if (hs.length && hs[0].distance < best) { best = hs[0].distance; p = hs[0].point.clone(); kind = 'scenery'; }
    if (floor.visible && d.y < -1e-6) { const t = (gy() - o.y) / d.y; if (t > 0 && t < best) { best = t; p = o.clone().addScaledVector(d, t); kind = 'ground'; } }
    if (!p) p = o.clone().addScaledVector(d, Math.max(camera.position.distanceTo(controls.target), S));
    vmTgt = p.clone();
    return { o: o.toArray(), d: d.toArray(), p: p.toArray(), kind };
  }

  // ---------------------------------------------------------------- frame
  function resize() {
    const w = Math.max(50, canvas.clientWidth), h = Math.max(50, canvas.clientHeight);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); forceDraw = true;
  }
  // tc: {auto, F, paused}. Auto: the particle systems run on screen time (their own built-in slow motion). Manual:
  // everything runs on one clock F times slower than real time, the view-time systems included (view time = real / sm).
  const TC0 = { auto: true, F: 1, paused: false };
  function frame(dt, tc) {
    tc = tc || TC0;
    const dS = tc.paused ? 0 : dt;
    env.manual = !tc.auto; env.F = Math.max(tc.F || 1, 1);
    const dV = tc.auto ? dS : dS / env.F / smOf();
    let busy = false, quiet = false;
    coneT += dt;
    if (ARM.step(dt)) busy = true;
    if (vmOn) ARM.hold(camera, undefined, vmTgt);
    if (wide && !wide.p2 && !userTook && !bcamOn && (wide.B.dead || wide.B.cool >= 0.65)) {
      wide.p2 = true;
      const gY = floor.visible ? gy() : wide.e.y;
      const tgt = new V3((wide.e.x + center.x) / 2, gY + Math.min(wide.rf * 0.25, S * 0.6), (wide.e.z + 0) / 2);
      const off = camera.position.clone().sub(controls.target); off.y = 0; off.normalize(); off.y = 0.45; off.normalize();
      const d = clamp(wide.rf * 1.4, S * 1.1, Math.min(wide.dist, S * 3.2));
      tween = { t: 0, dur: 2.2, p0: camera.position.clone(), t0: controls.target.clone(), p1: tgt.clone().addScaledVector(off, d), t1: tgt };
    }
    if (tween) {
      tween.t += dt; const f = clamp(tween.t / tween.dur, 0, 1), e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
      camera.position.lerpVectors(tween.p0, tween.p1, e); controls.target.lerpVectors(tween.t0, tween.t1, e);
      if (f >= 1) tween = null;
      busy = true;
    }
    if (wide && !wide.p2 && !userTook && !bcamOn && wideStep(dt)) busy = true;
    if (!replaying) {
      if (stepFx(dV, dS) && !tc.paused) { if (fxQuiet) quiet = true; else busy = true; }
      if (growing.size && lastProg) updateDamage(lastProg);
    } else if (shakeAmt > 0) shakeAmt = 0;
    if (controls.update()) busy = true;
    // keep depth precision with the camera far out (a blast cam kilometres away would z-fight the floor)
    if (T) {
      const cd = camera.position.distanceTo(controls.target);
      const nn = bcamOn ? Math.max(1e-5, Math.min(cd * 0.02, S * 0.0015)) : Math.max(0.0005, S * 0.0015, cd * 0.0025);
      const ff = bcamOn ? S * 30 : Math.max(S * 120, camera.far);
      if (Math.abs(nn - camera.near) > camera.near * 0.08 || ff !== camera.far) { camera.near = nn; camera.far = ff; camera.updateProjectionMatrix(); }
    }
    if (shakeAmt > 0) { shakeOff.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(S * 0.012 * shakeAmt * shakeAmt); camera.position.add(shakeOff); }
    updateTags();
    // a device that is falling behind (frames over ~14 ms) redraws the shadow map every other frame
    dtAvg += (dt - dtAvg) * 0.1; shadowTick++;
    // debris waiting to go changes nothing on screen: draw a quarter of the frames, not all of them
    const skip = quiet && !busy && !forceDraw && (++quietN & 3) !== 0;
    if (quiet) busy = true;
    // adaptive resolution: frames slower than ~20 ms for a while -> fewer pixels; fast again, or at rest -> back up
    const nowMs = performance.now();
    if (busy && !skip && prLast && nowMs - prLast < 250) {
      const ft = nowMs - prLast;
      if (ft > 20) { prFast = 0; if (++prSlow >= 8 && prNow > PR_MIN) { prNow = Math.max(PR_MIN, prNow - 0.25); prSlow = 0; renderer.setPixelRatio(prNow); forceDraw = true; } }
      else if (ft < 13) { prSlow = 0; if (++prFast >= 90 && prNow < PR_BASE) { prNow = Math.min(PR_BASE, prNow + 0.25); prFast = 0; renderer.setPixelRatio(prNow); forceDraw = true; } }
      else { prSlow = Math.max(0, prSlow - 1); }
    }
    prLast = busy && !skip ? nowMs : 0;
    if (!busy && prNow !== PR_BASE) { prNow = PR_BASE; renderer.setPixelRatio(prNow); forceDraw = true; }
    if (!skip) {
      forceDraw = false;
      renderer.shadowMap.needsUpdate = !busy || dtAvg < 0.014 || (shadowTick & 1) === 0;
      renderer.render(scene, camera);
    }
    if (warmG) { scene.remove(warmG); warmG = null; }
    if (shakeAmt > 0) camera.position.sub(shakeOff);
    return busy;
  }

  return {
    renderer, camera, controls, scene, setTarget, setCut, drawCap, updateDamage, damageReset, setAim, beginProj, proj, endProj,
    shootRay, setPaths, pathTo, pathOff, clearPaths, setFrags, burst, casingBurst, spark, puff, boom, shake, clearFx, view, follow, resetFollow, holdCam, viewModel, orbitBy, pick, probe, resize, frame,
    camInfo: () => ({ pos: camera.position.toArray().map(v => +v.toFixed(2)), tgt: controls.target.toArray().map(v => +v.toFixed(2)), wide: wide ? +wide.dist.toFixed(1) : 0, S: +S.toFixed(2), fog: scene.fog ? [+scene.fog.near.toFixed(1), +scene.fog.far.toFixed(1)] : null, live: fxLive, took: userTook }),
    laserStep, laserClear: () => LZ.clear(), laserSpots: () => LZ.spots(),
    weaponFire: () => ARM.fire(), weapon: () => ARM.current(),
    pixelRatio: () => prNow, blasts: () => FX.blasts(), wound, hurt, peopleStart, peopleReset, peopleInfo, trail, explode, ejecta, crumble, planCrumble, shatterPart, fall, rigKick, rigShred, rigMelt, rigFire, setLive, solidAt, wreckStats: () => WR.stats(), wreckRests: () => WR.rests(), fxStats: () => Object.assign(FX.stats(), { rigs: [...rigs.values()].map(r => ({ grp: r.grp, state: r.state, hidden: r.hidden, slump: +r.slump.toFixed(2), x: +r.center.x.toFixed(2), y: +r.center.y.toFixed(2), z: +r.center.z.toFixed(2) })) }),
    bulletCam, bcamPose, preview, setMotes, capDetail, dioReady, get bcamOn() { return bcamOn; },
    roundStart, tick, record, seek, goLive, get frameNo() { return FR; }, get replaying() { return replaying; }, cvAt: i => cvT[i],
    setDress(on) { dressOn = !!on; }, get dressed() { return dressed; }, hasDress: id => !!DIORAMAS[id],
    get S() { return S; }, get sm() { return smOf(); }, get cutOn() { return cutOn; }, get cutZ() { return cutZ; },
  };
}
