// BREACH effects: everything that flies, burns or hangs in the air after an impact. Explosions (flash, fireball,
// shock front, smoke column, embers), rubble that bounces off the target and stays where it lands, glowing chunks,
// molten drops, dust, sparks and fires that keep burning. Positions are metres. Motion runs in "view time": a
// slow-motion factor (env.sm) shrinks speeds by sm and gravity by sm^2, so small targets stay readable.
// Fireballs run on the physics clock instead (real seconds after the blast): under manual slow motion the view passes
// step() the screen time and the slow factor env.F, so a blast forms at its true rate, just F times slower.
// Time can run backwards. Particles, sparks, rings and craters are worked out from how long ago they were born on the
// view clock (env.cV), so any moment can be drawn again. What collides (rubble) or follows its own clock (fireballs,
// the light of the flash) is stepped forward only at the live edge and keeps a short history, one entry per recorded
// frame, which replay reads back (seek) and a new branch of time cuts short (truncate).
import * as THREE from 'three';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const coarse = matchMedia('(pointer: coarse)').matches;
const R = Math.random;
const V3 = THREE.Vector3;

// four billowy puffs in a 2 x 2 atlas, shared by fire and smoke
function puffAtlas() {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N * 2;
  const g = c.getContext('2d');
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 4; k++) {
    const ox = (k % 2) * N, oy = (k >> 1) * N, cx = ox + N / 2, cy = oy + N / 2;
    g.save(); g.beginPath(); g.rect(ox, oy, N, N); g.clip();
    for (let i = 0; i < 38; i++) {
      const a = rnd() * 6.283, d = Math.pow(rnd(), 0.7) * N * 0.25, r = N * (0.09 + rnd() * 0.19);
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, l = (140 + rnd() * 115) | 0;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${l},${l},${l},${(0.2 + rnd() * 0.22).toFixed(3)})`); gr.addColorStop(1, `rgba(${l},${l},${l},0)`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    g.globalCompositeOperation = 'destination-in';
    const m = g.createRadialGradient(cx, cy, N * 0.1, cx, cy, N * 0.5);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.7, 'rgba(0,0,0,.6)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(ox, oy, N, N);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const P_VERT = `attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iSR;
varying vec2 vUv; varying vec4 vCol; varying float vLit;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iSR.y), s = sin(iSR.y);
  vec2 r = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
  mvPosition.xy += r * iSR.x;
  vLit = clamp(r.y + 0.5, 0.0, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = (uv + vec2(mod(iSR.z, 2.0), floor(iSR.z / 2.0))) * 0.5;
  vCol = iCol;
  #include <fog_vertex>
}`;
const P_FRAG = `uniform sampler2D map; uniform float uLit;
varying vec2 vUv; varying vec4 vCol; varying float vLit;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vCol.a;
  if (a < 0.004) discard;
  vec3 c = vCol.rgb * mix(0.55 + 0.6 * t.r, t.r * 1.2 * (0.58 + 0.66 * vLit), uLit);
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// glow colour of hot matter, linear RGB, brightness included (T in kelvin)
function bb(T, out) {
  const t = clamp((T - 650) / 2350, 0, 1);
  const r = 1, g = clamp(0.03 + t * 1.25, 0, 0.97), b = clamp(t * t * 1.15 - 0.02, 0, 0.92);
  const lum = clamp(Math.pow(Math.max(T - 600, 0) / 1300, 2), 0, 7);
  out[0] = r * lum; out[1] = g * lum; out[2] = b * lum;
  return out;
}

export function makeFx(o) {
  const { scene, fgroup, camera, flash, env } = o;
  const tex = puffAtlas();

  // ---------------------------------------------------------------- billboard particle systems
  function sys(cap, additive) {
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
    const pos = new Float32Array(cap * 3), col = new Float32Array(cap * 4), sr = new Float32Array(cap * 4);
    const aP = new THREE.InstancedBufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    const aC = new THREE.InstancedBufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage);
    const aS = new THREE.InstancedBufferAttribute(sr, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', aP); geo.setAttribute('iCol', aC); geo.setAttribute('iSR', aS);
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uLit: { value: additive ? 0 : 1 } }]),
      vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false, fog: !additive,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    mat.uniforms.map.value = tex;
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = additive ? 4 : 3;
    fgroup.add(mesh);
    return { cap, list: [], pos, col, sr, aP, aC, aS, geo, mesh };
  }
  const ADD = sys(coarse ? 1400 : 3000, true), SMK = sys(coarse ? 900 : 2000, false);
  ADD.arch = coarse ? 9000 : 24000; SMK.arch = coarse ? 6000 : 14000;
  const cTmp = [0, 0, 0];
  // the frame being recorded (live), and the clock of the frame being drawn
  let FR = 0, seekF = 0, seekA = 0;

  // ---- motion with linear drag k and a steady vertical pull a, from a point at a speed: closed form, so any moment can
  // be drawn without stepping. A path that meets a floor is planned once, bounce by bounce, as up to four such pieces.
  const sTmp = { x: 0, y: 0, z: 0 }, vTmp = { vx: 0, vy: 0, vz: 0 };
  function segAt(s, tau, o) {
    const t = tau - s.t0, k = s.k;
    let E, Ey;
    if (k > 1e-6) { E = -Math.expm1(-k * t) / k; Ey = (t - E) / k; } else { E = t; Ey = t * t / 2; }
    o.x = s.x + s.vx * E; o.y = s.y + s.vy * E + s.a * Ey; o.z = s.z + s.vz * E;
    return o;
  }
  function segVel(s, tau, o) {
    const t = tau - s.t0, k = s.k, e = k > 1e-6 ? Math.exp(-k * t) : 1, E = k > 1e-6 ? -Math.expm1(-k * t) / k : t;
    o.vx = s.vx * e; o.vy = s.vy * e + s.a * E; o.vz = s.vz * e;
    return o;
  }
  // T: how long it can last; bounce: kept fraction of the downward speed (0: it stops where it lands)
  function plan(x, y, z, vx, vy, vz, k, a, floor, bounce, T) {
    const segs = [{ t0: 0, x, y: floor != null ? Math.max(y, floor) : y, z, vx, vy, vz, k, a }];
    if (floor == null || !(T > 0)) return segs;
    let s = segs[0], t0 = 0;
    for (let b = 0; b < 3; b++) {
      const yAt = t => segAt(s, t, sTmp).y - floor;
      let lo = t0, hi = -1;
      const N = 24, h = (T - t0) / N;
      if (!(h > 0)) break;
      for (let i = 1; i <= N; i++) { const t = t0 + h * i; if (yAt(t) < 0) { hi = t; break; } lo = t; }
      if (hi < 0) break;
      for (let it = 0; it < 16; it++) { const m = (lo + hi) / 2; if (yAt(m) < 0) hi = m; else lo = m; }
      const P = segAt(s, hi, { x: 0, y: 0, z: 0 }), V = segVel(s, hi, { vx: 0, vy: 0, vz: 0 });
      const up = bounce && b < 2 && V.vy < 0 ? -V.vy * bounce : 0;
      if (up > Math.max(1e-4, Math.abs(a) * 0.004)) { s = { t0: hi, x: P.x, y: floor, z: P.z, vx: V.vx * 0.8, vy: up, vz: V.vz * 0.8, k, a }; segs.push(s); t0 = hi; continue; }
      segs.push({ t0: hi, x: P.x, y: floor, z: P.z, vx: V.vx * 0.8, vy: 0, vz: V.vz * 0.8, k: Math.max(k, 8), a: 0 });
      break;
    }
    return segs;
  }
  function segOf(segs, tau) { let s = segs[0]; for (let i = 1; i < segs.length; i++) if (segs[i].t0 <= tau) s = segs[i]; return s; }

  // p: {x,y,z, vx,vy,vz, s0,s1, max, kind, ...}; born now on the view clock, it starts moving after its delay. Every
  // particle of this stretch of time is kept (up to S.arch), so going back in time finds it again.
  function emit(S, p) {
    p.cb = env.cV || 0; p.ts = p.ts || 1; p.delay = p.delay || 0;
    p.rot = p.rot == null ? R() * 6.283 : p.rot; p.vr = p.vr == null ? (R() - 0.5) * 0.8 : p.vr;
    p.cell = (R() * 4) | 0; p.drag = p.drag == null ? 1 : p.drag; p.buoy = p.buoy || 0; p.g = p.g || 0;
    p.segs = plan(p.x, p.y, p.z, p.vx, p.vy, p.vz, p.drag, p.buoy - p.g, p.floor, p.bounce || 0, p.max);
    p.end = p.cb + (p.delay + p.max) * p.ts;
    S.list.push(p);
    const span = p.end - p.cb; if (!(S.span >= span)) S.span = span;
    if (S.list.length > S.arch) S.list.splice(0, S.list.length - S.arch);
  }
  // draw a system as it is at view time cV (newest first, so a full buffer keeps the latest)
  function stepSys(S, cV) {
    const L = S.list;
    let n = 0, any = false;
    let i = L.length - 1;
    while (i >= 0 && L[i].cb > cV) i--;
    const tMin = cV - (S.span || 0) - 1e-9;
    for (; i >= 0; i--) {
      const p = L[i];
      if (p.cb < tMin) break;
      if (cV >= p.end) continue;
      any = true;
      const life = (cV - p.cb) / p.ts - p.delay;
      if (life < 0) continue;
      if (n >= S.cap) continue;
      const k = life / p.max;
      segAt(segOf(p.segs, life), life, sTmp);
      const rot = p.rot + p.vr * life;
      let r = 0, g = 0, b = 0, a = 1, s = p.s0;
      switch (p.kind) {
        case 'fire': {
          const T = 850 + (p.T0 - 850) * Math.pow(1 - k, 1.6);
          bb(T, cTmp); r = cTmp[0]; g = cTmp[1]; b = cTmp[2];
          a = p.a0 * Math.min(1, k * 14) * Math.pow(1 - k, 1.3);
          s = p.s0 + (p.s1 - p.s0) * Math.sqrt(k);
          break;
        }
        case 'flash': { const f = Math.pow(1 - k, 2); r = 7 * f; g = 6 * f; b = 4.5 * f; a = 1; s = p.s0 * (0.7 + 0.6 * k); break; }
        case 'ember': {
          const fl = 0.65 + 0.35 * Math.sin(life * 31 + p.rot * 7), f = Math.pow(1 - k, 0.7) * fl * (p.hot || 1);
          r = 3.2 * f; g = 1.1 * f; b = 0.22 * f; a = 1; s = p.s0 * (1 - 0.5 * k);
          break;
        }
        case 'molten': { const f = Math.pow(1 - k, 0.5); r = 4.5 * f; g = 1.9 * f; b = 0.5 * f; a = 1; s = p.s0 * (1 - 0.6 * k); break; }
        case 'shock': { const f = 1 - k; r = p.c[0] * f; g = p.c[1] * f; b = p.c[2] * f; a = 1; s = p.s0 + (p.s1 - p.s0) * Math.sqrt(k); break; }
        default: { // smoke, dust, steam
          const glow = p.glow ? Math.max(0, 1 - k / p.glow) : 0;
          r = p.c[0] + 2.2 * glow * glow; g = p.c[1] + 0.75 * glow * glow; b = p.c[2] + 0.12 * glow * glow;
          a = p.a0 * Math.min(1, k * 10) * Math.pow(1 - k, 1.4);
          s = p.s0 + (p.s1 - p.s0) * (1 - Math.pow(1 - k, 2.2));
        }
      }
      const i3 = n * 3, i4 = n * 4;
      S.pos[i3] = sTmp.x; S.pos[i3 + 1] = sTmp.y; S.pos[i3 + 2] = sTmp.z;
      S.col[i4] = r; S.col[i4 + 1] = g; S.col[i4 + 2] = b; S.col[i4 + 3] = a;
      S.sr[i4] = s; S.sr[i4 + 1] = rot; S.sr[i4 + 2] = p.cell; S.sr[i4 + 3] = 0;
      n++;
    }
    S.geo.instanceCount = n;
    if (n || S.drawn) { S.aP.needsUpdate = true; S.aC.needsUpdate = true; S.aS.needsUpdate = true; }
    S.drawn = n > 0;
    return any;
  }
  // cut a system back to what was born by view time cV (a new branch of time)
  function cutSys(S, cV) { let n = S.list.length; while (n > 0 && S.list[n - 1].cb > cV + 1e-12) n--; S.list.length = n; }

  // ---------------------------------------------------------------- rubble chunks (instanced, three rough shapes)
  function rock(seed) {
    const g = new THREE.IcosahedronGeometry(1, 0);
    const a = g.attributes.position, h = new Map();
    let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < a.count; i++) {
      const key = `${a.getX(i).toFixed(3)},${a.getY(i).toFixed(3)},${a.getZ(i).toFixed(3)}`;
      if (!h.has(key)) h.set(key, 0.55 + rnd() * 0.6);
      const f = h.get(key); a.setXYZ(i, a.getX(i) * f, a.getY(i) * f, a.getZ(i) * f);
    }
    g.computeVertexNormals();
    return g;
  }
  const CH_MAX = coarse ? 1200 : 2600, VAR = 3;
  const chMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.08 });
  chMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aGlow;\nvarying float vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGlow = aGlow;');
    sh.fragmentShader = 'varying float vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0, 0.3, 0.05) * vGlow * vGlow * 5.0;');
  };
  chMat.customProgramCacheKey = () => 'breach-rubble';
  const cap1 = Math.ceil(CH_MAX / VAR);
  const IM = [];
  for (let v = 0; v < VAR; v++) {
    const geo = rock(97 + v * 131);
    const glow = new THREE.InstancedBufferAttribute(new Float32Array(cap1), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aGlow', glow);
    const m = new THREE.InstancedMesh(geo, chMat, cap1);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
    m.setColorAt(0, new THREE.Color()); fgroup.add(m);
    IM.push({ m, glow });
  }
  // every piece of this stretch of time (CH), the ones still moving step at the live edge and write their path into
  // c.tp (x, y, z, spin angle per recorded frame, from frame c.f0); replay reads it back
  let CH = [], chDirty = false, chWait = false, chMov = false, quietFx = false;
  // rubble does not stay forever: a piece at rest shrinks away 8 s (view time) after it stopped, and any piece goes
  // 25 s after it was made. These are functions of view time, so a rewind past the moment brings the piece back.
  const CH_REST = 8, CH_LIFE = 25, CH_SHRINK = 0.6;
  const goesAt = c => Math.min(c.restV != null ? c.restV + CH_REST : Infinity, c.cb + CH_LIFE);
  const shrinkOf = (c, cV) => { const g = goesAt(c); return cV <= g ? 1 : Math.max(0, 1 - (cV - g) / CH_SHRINK); };
  const CH_ARCH = CH_MAX * 3;
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new V3(), p4 = new V3(), dq = new THREE.Quaternion();
  const glowOf = (c, cV) => { if (!(c.glow0 > 0)) return 0; const g = c.glow0 * Math.exp(-Math.max(0, cV - c.cb) / (c.cool || 2.2)); return g > 0.004 ? g : 0; };

  // c: {x,y,z, vx,vy,vz (view units), s, color (THREE.Color), glow, g}
  function chunk(c) {
    let vis = 0;
    for (const q of CH) if (q.goneF == null) vis++;
    if (vis >= CH_MAX) {
      // make room: the oldest resting piece goes (else the oldest); it comes back if time runs back past this moment
      let k = CH.findIndex(q => q.goneF == null && q.rest); if (k < 0) k = CH.findIndex(q => q.goneF == null);
      if (k >= 0) CH[k].goneF = FR;
    }
    if (CH.length >= CH_ARCH) { let k = CH.findIndex(q => q.goneF != null); if (k < 0) k = 0; CH.splice(k, 1); }
    c.q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)); c.q = c.q0.clone(); c.th = 0;
    c.ax = new V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); c.spin = c.spin == null ? (R() - 0.5) * 18 : c.spin;
    if (c.sx == null) { c.sx = c.s * (0.7 + R() * 0.6); c.sy = c.s * (0.5 + R() * 0.5); c.sz = c.s * (0.7 + R() * 0.6); }
    else c.s = Math.max(c.sx, c.sy, c.sz);
    c.v = (R() * VAR) | 0; c.life = 0; c.rest = false; c.drag = c.drag == null ? 0.25 : c.drag;
    c.ghost = env.solidAt(c.x, c.y, c.z);
    c.glow0 = c.glow || 0; c.cb = env.cV || 0; c.f0 = FR; c.tp = null; c.tn = 0; c.goneF = null; c.restF = null; c.restV = null;
    CH.push(c); chDirty = true;
  }
  function stepChunks(dt) {
    const e = env, fl = e.floorOn ? e.floorY : -Infinity;
    let moving = false; chWait = false;
    for (let i = 0; i < CH.length; i++) {
      const c = CH[i];
      if (c.goneF != null) continue;
      const k = shrinkOf(c, e.cV);
      if (k < 1) { if (k <= 0) { c.goneF = FR; chDirty = true; continue; } moving = true; chDirty = true; }
      else if (c.rest) chWait = true;
      if (c.rest) continue;
      c.life += dt;
      moving = true; chDirty = true;
      // fast pieces move in several short steps, so a thin wall is not jumped over
      const nSub = Math.max(1, Math.min(16, Math.ceil(Math.hypot(c.vx, c.vy, c.vz) * dt / Math.max(e.S * 0.01, 1e-4)))), sdt = dt / nSub;
      let hit = false;
      for (let ss = 0; ss < nSub && !c.rest; ss++) {
        const d = Math.exp(-c.drag * sdt);
        c.vx *= d; c.vy *= d; c.vz *= d; c.vy -= c.g * sdt;
        const h = (c.flat ? Math.min(c.sx, c.sy, c.sz) : c.sy) * 0.55;
        // move one axis at a time; a step into solid is undone and bounces
        const nx = c.x + c.vx * sdt;
        if (!c.ghost && e.solidAt(nx, c.y, c.z)) { c.vx = -c.vx * 0.3; c.vy *= 0.8; c.vz *= 0.8; hit = true; } else c.x = nx;
        const nz = c.z + c.vz * sdt;
        if (!c.ghost && e.solidAt(c.x, c.y, nz)) { c.vz = -c.vz * 0.3; c.vx *= 0.8; c.vy *= 0.8; hit = true; } else c.z = nz;
        const ny = c.y + c.vy * sdt;
        let landed = false;
        if (ny < fl + h) { landed = c.vy < 0; c.y = fl + h; }
        else if (!c.ghost && e.solidAt(c.x, ny + (c.vy < 0 ? -h : h), c.z)) { if (c.vy < 0) landed = true; else { c.vy = -c.vy * 0.3; hit = true; } }
        else c.y = ny;
        if (landed) {
          c.vy = -c.vy * 0.28; c.vx *= 0.6; c.vz *= 0.6; c.spin *= 0.55;
          if (Math.abs(c.vy) < Math.max(0.02, 1.1 * Math.sqrt(c.g * c.sy + 1e-9)) && Math.hypot(c.vx, c.vz) < Math.max(0.03, 2 * Math.sqrt(c.g * c.sy + 1e-9))) { c.rest = true; c.restF = FR; c.restV = e.cV; c.vx = c.vy = c.vz = 0; }
        }
        if (hit) { c.spin *= 0.7; hit = false; }
        if (c.ghost && !e.solidAt(c.x, c.y, c.z)) c.ghost = false;
      }
      if (c.ghost && !e.solidAt(c.x, c.y, c.z)) c.ghost = false;
      c.th += c.spin * dt;
      // lost in the sky or in space: let it go after a while
      const FRr = Math.max(e.S * 5, e.farR || 0);
      const far = Math.abs(c.x - e.cx) > FRr || Math.abs(c.z) > FRr || c.y < e.floorY - e.S * 3 || c.y > e.floorY + FRr * 1.6;
      if (far || (!e.floorOn && c.life > 9)) c.goneF = FR + 1;
    }
    for (const c of CH) if (c.glow0 > 0 && c.goneF == null && glowOf(c, e.cV) > 0) { moving = true; chDirty = true; break; }
    chMov = moving;
    return moving || chWait;
  }
  // write this frame of every piece still on the move (after everything that can spawn one has run)
  function recChunks(f) {
    for (const c of CH) {
      if (c.f0 > f || (c.restF != null && c.restF < f) || (c.goneF != null && c.goneF <= f)) continue;
      const i = f - c.f0;
      if (i < c.tn - 1) continue;
      if (!c.tp || c.tp.length < (i + 1) * 4) { const n = new Float32Array(Math.max(64, (i + 1) * 8)); if (c.tp) n.set(c.tp.subarray(0, c.tn * 4)); c.tp = n; }
      for (let j = c.tn; j <= i; j++) { c.tp[j * 4] = c.x; c.tp[j * 4 + 1] = c.y; c.tp[j * 4 + 2] = c.z; c.tp[j * 4 + 3] = c.th; }
      c.tn = i + 1;
    }
  }
  // draw every piece as it was at frame f (+ a of the way to the next)
  function drawChunks(f, a, cV, live) {
    const cnt = [0, 0, 0];
    for (let ci = CH.length - 1; ci >= 0; ci--) {
      const c = CH[ci];
      if (c.f0 > f || (c.goneF != null && c.goneF <= f)) continue;
      if (shrinkOf(c, cV) <= 0) continue;
      const I = IM[c.v]; if (cnt[c.v] >= cap1) continue;
      const n = cnt[c.v]++;
      let x = c.x, y = c.y, z = c.z, th = c.th;
      if (!live && c.tn) {
        const i = f - c.f0, tp = c.tp;
        if (i >= c.tn - 1) { const j = (c.tn - 1) * 4; x = tp[j]; y = tp[j + 1]; z = tp[j + 2]; th = tp[j + 3]; }
        else { const j = i * 4, k = j + 4; x = tp[j] + (tp[k] - tp[j]) * a; y = tp[j + 1] + (tp[k + 1] - tp[j + 1]) * a; z = tp[j + 2] + (tp[k + 2] - tp[j + 2]) * a; th = tp[j + 3] + (tp[k + 3] - tp[j + 3]) * a; }
      }
      const sk = shrinkOf(c, cV);
      dq.setFromAxisAngle(c.ax, th); q4.copy(c.q0).premultiply(dq);
      m4.compose(p4.set(x, y, z), q4, s4.set(c.sx * sk, c.sy * sk, c.sz * sk));
      I.m.setMatrixAt(n, m4); I.m.setColorAt(n, c.color); I.glow.array[n] = glowOf(c, cV);
    }
    for (let v = 0; v < VAR; v++) {
      const I = IM[v]; I.m.count = cnt[v];
      I.m.instanceMatrix.needsUpdate = true; if (I.m.instanceColor) I.m.instanceColor.needsUpdate = true; I.glow.needsUpdate = true;
    }
  }
  // a new branch of time from frame f: what came later is forgotten, what was moving picks up from where it was
  function cutChunks(f, cvAt) {
    CH = CH.filter(c => c.f0 <= f);
    for (const c of CH) {
      if (c.goneF != null && c.goneF > f) c.goneF = null;
      if (!c.tn) continue;
      const n = Math.min(c.tn, f - c.f0 + 1); c.tn = n;
      const j = (n - 1) * 4, tp = c.tp;
      c.x = tp[j]; c.y = tp[j + 1]; c.z = tp[j + 2]; c.th = tp[j + 3];
      if (c.restF != null && c.restF >= f) { c.rest = false; c.restF = null; c.restV = null; }
      if (!c.rest) {
        const dt = n >= 2 ? cvAt(c.f0 + n - 1) - cvAt(c.f0 + n - 2) : 0;
        if (dt > 1e-9) { const k = j - 4; c.vx = (tp[j] - tp[k]) / dt; c.vy = (tp[j + 1] - tp[k + 1]) / dt; c.vz = (tp[j + 2] - tp[k + 2]) / dt; c.spin = (tp[j + 3] - tp[k + 3]) / dt; }
        c.ghost = env.solidAt(c.x, c.y, c.z);
      }
    }
    chDirty = true;
  }

  // ---------------------------------------------------------------- sparks (streaks)
  const SP_MAX = 500, spPos = new Float32Array(SP_MAX * 6), spCol = new Float32Array(SP_MAX * 6);
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = new THREE.LineSegments(spGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparks.frustumCulled = false; fgroup.add(sparks);
  let SPK = [];
  const SP_ARCH = coarse ? 2500 : 6000;
  function rndDir(dx, dy, spread) {
    const a = Math.acos(1 - R() * (1 - Math.cos(spread))), b = R() * Math.PI * 2;
    const d = new V3(dx, dy, 0); if (d.lengthSq() < 1e-12) d.set(0, 1, 0); d.normalize();
    const u = new V3(-d.y, d.x, 0), w = new V3(0, 0, 1);
    return d.multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a) * Math.cos(b)).addScaledVector(w, Math.sin(a) * Math.sin(b));
  }
  function spark(x, y, z, dx, dy, n, spread, speed) {
    const S = env.S, g = 9.8 * clamp(S / 2, 0.15, 3) * 0.5, cb = env.cV || 0;
    for (let i = 0; i < n; i++) {
      const d = rndDir(dx, dy, spread == null ? 1.1 : spread), sp = (speed || S) * (0.8 + R() * 1.6);
      SPK.push({ x, y, z, vx: d.x * sp, vy: d.y * sp, vz: d.z * sp, cb, max: 0.18 + R() * 0.35, g });
    }
    if (SPK.length > SP_ARCH) SPK.splice(0, SPK.length - SP_ARCH);
  }
  // sparks fly straight under gravity: drawn from their age at view time cV (newest first)
  function stepSparks(cV) {
    let m = 0, any = false;
    for (let i = SPK.length - 1; i >= 0 && m < SP_MAX; i--) {
      const s = SPK[i], life = cV - s.cb;
      if (life < 0) continue;
      if (life >= 1) break;
      if (life >= s.max) continue;
      any = true;
      const vy = s.vy - s.g * life, x = s.x + s.vx * life, y = s.y + s.vy * life - 0.5 * s.g * life * life, z = s.z + s.vz * life;
      const k = 1 - life / s.max, tl = 0.035;
      spPos.set([x, y, z, x - s.vx * tl, y - vy * tl, z - s.vz * tl], m * 6);
      spCol.set([1.0 * k, 0.85 * k, 0.55 * k, 0, 0, 0], m * 6); m++;
    }
    spGeo.setDrawRange(0, m * 2); spGeo.attributes.position.needsUpdate = true; spGeo.attributes.color.needsUpdate = true;
    return any;
  }

  // ---------------------------------------------------------------- ground ring (blast wave raising dust)
  const ringGeo = new THREE.RingGeometry(0.82, 1, 64); ringGeo.rotateX(-Math.PI / 2);
  let RINGS = [];
  function ring(x, y, z, R1, dur, col) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.scale.setScalar(R1 * 0.05); m.renderOrder = 4; m.visible = false; fgroup.add(m);
    RINGS.push({ m, R1, dur, cb: env.cV || 0 });
    if (RINGS.length > 24) { const r = RINGS.shift(); fgroup.remove(r.m); r.m.material.dispose(); }
  }
  function stepRings(cV) {
    let any = false;
    for (const r of RINGS) {
      const k = (cV - r.cb) / r.dur;
      r.m.visible = k >= 0 && k < 1;
      if (!r.m.visible) continue;
      any = true;
      r.m.scale.setScalar(r.R1 * (0.05 + 0.95 * Math.sqrt(k))); r.m.material.opacity = 0.55 * (1 - k) * (1 - k);
    }
    return any;
  }
  function cutRings(cV) { RINGS = RINGS.filter(r => { if (r.cb <= cV + 1e-12) return true; fgroup.remove(r.m); r.m.material.dispose(); return false; }); }

  // ---------------------------------------------------------------- lasting emitters (fires, molten drips)
  let EMS = [];
  // o: {pos: V3 (may be moved by the caller), r, dur, kind: 'fire'|'drip'|'smoke', rate}
  // they only make new particles at the live edge; the particles they made are kept, so replay needs nothing from them
  function emitter(o) { o.life = 0; o.acc = 0; o.cb = env.cV || 0; EMS.push(o); return o; }
  function stepEmitters(dt) {
    const e = env, sm = e.sm;
    let w = 0;
    for (const m of EMS) {
      if (m.life >= m.dur || m.dead) continue;
      m.life += dt; if (m.life >= m.dur) continue;
      w++;
      const fade = Math.min(1, (m.dur - m.life) / (m.dur * 0.3)), r = m.r;
      m.acc += dt * (m.rate || 30) * fade;
      while (m.acc >= 1) {
        m.acc -= 1;
        const x = m.pos.x + (R() - 0.5) * r * 1.2, z = m.pos.z + (R() - 0.5) * (m.rz || r) * 1.2, y = m.pos.y + (m.yOff || 0) + (R() - 0.3) * r * 0.25;
        if (m.kind === 'drip') {
          emit(ADD, { kind: 'molten', x, y, z, vx: 0, vy: -0.2 * sm, vz: 0, s0: Math.max(r * 0.05, e.S * 0.003), max: 0.6 + R() * 0.8, g: 9.8 * sm * sm, drag: 0.2, floor: e.floorOn ? e.floorY : null });
          continue;
        }
        if (m.kind !== 'smoke') emit(ADD, { kind: 'fire', x, y, z, vx: (R() - 0.5) * r * 0.4, vy: r * (1.1 + R() * 1.1), vz: (R() - 0.5) * r * 0.4, s0: r * (0.45 + R() * 0.3), s1: r * (0.12 + R() * 0.1), max: 0.55 + R() * 0.6, T0: 1500 + R() * 300, a0: 0.33, drag: 1.2 });
        if (R() < (m.kind === 'smoke' ? 1 : 0.45) && !e.vac) {
          const l = 0.05 + R() * 0.05;
          emit(SMK, { kind: 'smoke', x, y: y + r * 0.6, z, vx: (R() - 0.5) * r * 0.3 + (e.wind || 0) * r, vy: r * (0.7 + R() * 0.6), vz: (R() - 0.5) * r * 0.3, s0: r * 0.6, s1: r * (2.4 + R() * 2), max: 3.5 + R() * 3, c: [l, l * 0.95, l * 0.9], a0: 0.55, glow: 0.12, drag: 0.35, buoy: r * 0.15 });
        }
      }
    }
    return w > 0;
  }
  function cutEmitters(cV) { EMS = EMS.filter(m => m.cb <= cV + 1e-12); for (const m of EMS) { m.life = Math.max(0, cV - m.cb); m.acc = 0; } }

  // ---------------------------------------------------------------- fireballs on the physics clock
  // A blast's fireball grows like a strong point explosion (Sedov-Taylor): R = rf (tau / tf)^0.4, where
  // tf = sqrt(rf^5 rho_air / E) is when it reaches full size rf (about 1.5 ms x W^(1/3) for W kg of TNT: 1.5 ms for a
  // kilogram, 0.7 s for 100 kilotons). It starts white-hot and cools as it swells to yellow and orange; then it stops
  // being pushed, rises, soot spreads over it from the cooler folds, and it breaks up into the flames and smoke the
  // particle systems carry on with. A pale shock shell rides its edge, runs on ahead once it stops, and raises a ring
  // of dust where it meets the ground. tau is in real seconds: under manual slow motion it advances at dt / F, in auto
  // it is paced so the forming takes about a second on screen whatever the size.
  const FB_NOISE = `
float fh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fn3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * fn3(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
`;
  const FB_VERT = `uniform float uT; uniform float uAmp; uniform float uSeed;
uniform highp sampler2D uRT; uniform float uRK; uniform float uBoost; uniform float uFY;
varying vec3 vN; varying vec3 vWP; varying vec3 vO; varying float vH; varying float vPr;
#include <fog_pars_vertex>
${FB_NOISE}
void main() {
  vec3 p = normalize(position);
  vec3 w = vec3(fbm(p * 1.6 + uSeed), fbm(p * 1.6 + uSeed + 7.3), fbm(p * 1.6 + uSeed + 13.1));
  float h = fbm(p * 2.6 + w * 1.4 + vec3(0.0, 0.0, uT));
  vec3 q = p * (1.0 + (h - 0.47) * uAmp);
  vPr = 0.0;
  // walls stop the fire: in each direction it reaches no further than the first solid wall that has not given way
  // (uRT: per direction round the blast, where it meets walls, their depth span and any hole open in them); what
  // cannot go through is pushed along the walls instead (uBoost)
  if (uRK > 0.5) {
    vec3 C = modelMatrix[3].xyz; float Rs = length(modelMatrix[0].xyz);
    float lw = length(q) * Rs * uBoost, reach = 1e30, rho = length(p.xy);
    int bi = clamp(int(floor((atan(p.y, p.x) / 6.2831853 + 0.5) * 128.0)), 0, 127);
    if (rho > 1e-3) for (int k = 0; k < 4; k++) {
      vec4 c = texelFetch(uRT, ivec2(bi, 2 * k), 0);
      if (c.x <= 0.0) break;
      float t3 = c.x / rho;
      if (t3 > lw) break;
      float z = C.z + p.z * t3;
      if (z < c.y || z > c.z) continue;
      vec4 o = texelFetch(uRT, ivec2(bi, 2 * k + 1), 0);
      if (abs(z - o.x) < o.y) continue;
      reach = t3; break;
    }
    if (uFY > -1e8 && p.y < -1e-3) reach = min(reach, max(uFY - C.y, -Rs) / p.y);
    float L = min(lw, reach * 0.985);
    vPr = step(reach * 0.985, lw);
    q = q * (L / max(length(q) * Rs, 1e-12));
  }
  vH = h; vO = p;
  vec4 wp = modelMatrix * vec4(q, 1.0); vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * p);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
  const FB_FRAG = `uniform float uTemp; uniform float uSoot; uniform float uA; uniform float uT; uniform float uSeed;
varying vec3 vN; varying vec3 vWP; varying vec3 vO; varying float vH; varying float vPr;
#include <fog_pars_fragment>
${FB_NOISE}
vec3 bBody(float T) {
  float t = clamp((T - 650.0) / 2350.0, 0.0, 1.0);
  vec3 c = mix(vec3(0.45, 0.015, 0.0), vec3(1.0, 0.22, 0.02), smoothstep(0.0, 0.18, t));
  c = mix(c, vec3(1.0, 0.55, 0.16), smoothstep(0.14, 0.42, t));
  c = mix(c, vec3(1.0, 0.86, 0.6), smoothstep(0.38, 0.78, t));
  c = mix(c, vec3(1.0, 0.97, 0.92), smoothstep(0.72, 1.0, t));
  return mix(c, vec3(0.86, 0.92, 1.0), smoothstep(6000.0, 20000.0, T));
}
void main() {
  vec3 V = normalize(cameraPosition - vWP);
  float mu = clamp(abs(dot(normalize(vN), V)), 0.0, 1.0);
  // boiling: cells of hot gas welling up between darker, cooler folds (domain-warped noise, two scales)
  vec3 o = vO * 4.0 + vec3(uSeed);
  float n1 = fbm(o + vec3(uT * 1.3, -uT * 0.8, uT * 0.5));
  float n2 = fbm(o * 2.3 + n1 * 2.2 - vec3(uT * 2.1));
  float m = clamp(vH * 0.45 + n1 * 0.3 + n2 * 0.4 - 0.08, 0.0, 1.0);
  float cell = smoothstep(0.25, 0.85, m);
  // what you see: the hottest cells white, the folds yellow to orange, the limb redder; all of it dimmer as it cools.
  // (Shown on a squeezed scale: past ~3000 K everything would just read as white.)
  float k = clamp((uTemp - 900.0) / 2200.0, 0.0, 1.6);
  float T = 700.0 + 2700.0 * k * (0.35 + 0.75 * cell) * (0.55 + 0.45 * pow(mu, 0.45));
  float lum = clamp(pow(max(T - 650.0, 0.0) / 1500.0, 1.6), 0.0, 2.2) * (0.75 + 0.25 * mu);
  lum *= 1.0 + 0.35 * vPr;
  vec3 c = bBody(T) * lum;
  c = mix(c, vec3(0.85, 0.92, 1.0) * lum, smoothstep(6000.0, 14000.0, uTemp) * cell * 0.7);
  // soot spreads from the folds as it cools
  float s = (1.0 - smoothstep(uSoot * 1.25 - 0.28, uSoot * 1.25 - 0.02, cell * 0.8 + n2 * 0.2)) * smoothstep(0.0, 0.12, uSoot);
  vec3 smoke = vec3(0.07, 0.06, 0.052) * (0.55 + 0.6 * mu) + c * 0.04;
  c = mix(c, smoke, s);
  gl_FragColor = vec4(c, uA * mix(0.3, 1.0, smoothstep(0.0, 0.4, mu)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
  const SH_VERT = `varying vec3 vN; varying vec3 vWP;
void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
  const SH_FRAG = `uniform float uS; uniform vec3 uC; varying vec3 vN; varying vec3 vWP;
void main() { vec3 V = normalize(cameraPosition - vWP); float mu = abs(dot(normalize(vN), V)); gl_FragColor = vec4(uC * pow(1.0 - mu, 5.0) * uS, 1.0); }`;
  const fbGeo = new THREE.IcosahedronGeometry(1, coarse ? 14 : 26), shGeo = new THREE.IcosahedronGeometry(1, 12);
  const haloTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(0.6, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const fbMat = () => new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTemp: { value: 3000 }, uSoot: { value: 0 }, uA: { value: 1 }, uT: { value: 0 }, uAmp: { value: 0.08 }, uSeed: { value: 0 }, uRT: { value: null }, uRK: { value: 0 }, uBoost: { value: 1 }, uFY: { value: -1e9 } }]),
    vertexShader: FB_VERT, fragmentShader: FB_FRAG, transparent: true, depthWrite: false, fog: true,
  });
  const shMat = water => new THREE.ShaderMaterial({ uniforms: { uS: { value: 0 }, uC: { value: water ? new THREE.Color(0.5, 0.7, 0.9) : new THREE.Color(1.6, 1.62, 1.7) } },
    vertexShader: SH_VERT, fragmentShader: SH_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const haloMat = () => new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffffff });
  // compile the three programs up front (else the first blast stalls a frame or two)
  const warm = [new THREE.Mesh(fbGeo, fbMat()), new THREE.Mesh(shGeo, shMat(false)), new THREE.Sprite(haloMat())];
  for (const m of warm) { m.scale.setScalar(1e-5); m.frustumCulled = false; fgroup.add(m); }
  let warmN = 3;
  const cT = [0, 0, 0];
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // BL: fireballs still forming or cooling at the live edge; BA: every fireball of this stretch of time, with its clock
  // (tau) written per recorded frame in B.tp from frame B.f0 until B.endF
  let BL = [], BA = [];
  function blast(e, rf, W) {
    const E = env, vac = E.vac;
    const rfP = (vac ? 0.8 : 1.5) * Math.cbrt(W) * (e.era ? 0.45 : 1);
    // sqrt(rfP^5 * 1.2 / (W * 4.184e6)), written so that rfP^5 cannot overflow (it does past ~1e61 m: a 1e100 m/s shot)
    const tf = Math.sqrt(1.2 / 4.184e6) * Math.pow(rfP, 2.5) / Math.sqrt(W), tc = tf * 6, lw = Math.log10(1 + W);
    const B = {
      e, W, rf, x: e.x, y: e.y, y0: e.y, z: e.z || 0, tf, tc, tau: 0, Rv: 0, Rs: 0, T: 0, cool: 0, a: 1, L: 0,
      aF: E.reduce ? 0.2 : clamp(0.34 + 0.11 * lw, 0.34, 1.25), aC: E.reduce ? 0.6 : clamp(1.0 + 0.25 * lw, 1.0, 2.6),
      T0: e.hot ? 14000 : 7000, Tend: e.hot ? 3900 : 3000, rise: vac ? 0 : 0.35 * Math.sqrt(9.8 * rf),
      tg: clamp(0.14 + 0.05 * Math.cbrt(W), 0.14, 0.55) * (vac ? 0.6 : 1),
      nearFloor: E.floorOn && e.y - E.floorY < rf * 1.2, st1: false, st2: false, ring: false, seed: R() * 50,
      ts: E.manual ? Math.max(1, tc / (E.sm * 1.5)) : 1,
    };
    B.fb = new THREE.Mesh(fbGeo, fbMat()); B.fb.renderOrder = 2; B.fb.frustumCulled = false;
    B.fb.material.uniforms.uSeed.value = B.seed; fgroup.add(B.fb);
    // where the walls round it are (the view works that out from the parts and their holes)
    B.rt = E.reach ? E.reach.init(B) : null;
    if (B.rt) { const u = B.fb.material.uniforms; u.uRT.value = B.rt.tex; u.uRK.value = 1; u.uFY.value = E.floorOn ? E.floorY : -1e9; }
    if (!vac) { B.sh = new THREE.Mesh(shGeo, shMat(E.water)); B.sh.renderOrder = 4; B.sh.frustumCulled = false; fgroup.add(B.sh); }
    B.halo = new THREE.Sprite(haloMat()); B.halo.renderOrder = 5; fgroup.add(B.halo);
    B.f0 = FR; B.tp = null; B.tn = 0; B.endF = null; B.RvMax = 0;
    BL.push(B); BA.push(B);
    if (BL.length > 8) killBlast(BL[0]);
    while (BA.length > 16) { const k = BA.findIndex(q => q.dead); if (k < 0) break; disposeBlast(BA[k]); BA.splice(k, 1); }
    blastPose(B);
    return B;
  }
  function showBlast(B, on) { for (const m of [B.fb, B.sh, B.halo]) if (m) m.visible = on && (m !== B.sh || B.shOn) && (m !== B.halo || B.L > 0.05); }
  function disposeBlast(B) { for (const m of [B.fb, B.sh, B.halo]) if (m) { fgroup.remove(m); m.material.dispose(); } if (B.rt) { B.rt.tex.dispose(); B.rt = null; } }
  // gone from the live edge: hidden, kept (time may run back into it)
  function killBlast(B) {
    if (B.dead) return;
    B.dead = true; B.endF = FR;
    showBlast(B, false);
    BL = BL.filter(b => b !== B);
  }
  function blastPose(B) {
    const x = Math.max(B.tau / B.tf, 0);
    let a = 1;
    if (x < 1) {
      B.Rv = B.rf * Math.pow(Math.max(x, 1e-12), 0.4); B.Rs = B.Rv * 1.03; B.cool = 0;
      B.T = B.Tend + (B.T0 - B.Tend) * (1 - Math.sqrt(x));
    } else {
      const c = (B.tau - B.tf) / B.tc; B.cool = c;
      B.Rv = B.rf * (1 + 0.16 * (1 - Math.exp(-2 * c)));
      B.Rs = B.rf * Math.pow(x, 0.4);
      B.T = 800 + (B.Tend - 800) * Math.exp(-2.2 * c);
      B.y = B.y0 + B.rise * (B.tau - B.tf);
      a = 1 - smooth(0.5, 1.0, c);
    }
    B.a = a; if (B.Rv > B.RvMax) B.RvMax = B.Rv;
    const u = B.fb.material.uniforms;
    B.fb.position.set(B.x, B.y, B.z); B.fb.scale.setScalar(Math.max(B.Rv, 1e-7));
    u.uTemp.value = B.T; u.uA.value = a; u.uSoot.value = clamp(B.cool * 1.3, 0, 1);
    if (B.rt && env.reach) { env.reach.now(B); u.uBoost.value = B.rt.boost; }
    u.uAmp.value = 0.05 + 0.15 * Math.min(1, x) + 0.1 * Math.min(1, B.cool);
    u.uT.value = 0.9 * Math.min(x, 1) + 1.4 * B.cool;
    if (B.sh) {
      const k = x < 1 ? 0.3 : 0.55 * clamp(1 - (B.Rs / B.rf - 1) / 3, 0, 1);
      B.shOn = k > 0.01; B.sh.visible = B.shOn; B.sh.position.set(B.x, B.y0, B.z); B.sh.scale.setScalar(Math.max(B.Rs, 1e-7)); B.sh.material.uniforms.uS.value = k;
    }
    bb(B.T, cT); const L = Math.max(cT[0], cT[1], cT[2]);
    B.L = L * a;
    B.halo.visible = B.L > 0.05;
    B.halo.position.set(B.x, B.y, B.z); B.halo.scale.setScalar(Math.max(B.Rv, 1e-7) * 2.5);
    const hk = 0.09 * a * Math.min(L, 4) / Math.max(L, 1e-6);
    B.halo.material.color.setRGB(cT[0] * hk, cT[1] * hk, cT[2] * hk);
  }
  // dS: screen seconds. Manual slow motion: tau runs at dS / F. Auto: the forming takes aF seconds, the cooling aC.
  function blastStep(B, dS) {
    const E = env;
    B.tau += dS * (E.manual ? 1 / E.F : B.tau < B.tf ? B.tf / B.aF : B.tc / B.aC);
    blastPose(B);
    const x = B.tau / B.tf;
    if (!B.st1 && x >= 0.6) { B.st1 = true; stageFlames(B); }
    if (!B.st2 && x >= 1) { B.st2 = true; if (!E.vac) stageSmoke(B); craterOf(B); }
    if (B.nearFloor && !B.ring && !E.vac && B.Rs >= Math.max(B.y0 - E.floorY, 0)) { B.ring = true; stageRing(B); }
    if (B.cool > 1.05) { killBlast(B); return false; }
    return true;
  }
  function recBlasts(f) {
    for (const B of BL) {
      const i = f - B.f0; if (i < 0) continue;
      if (!B.tp || B.tp.length <= i) { const n = new Float64Array(Math.max(64, (i + 1) * 2)); if (B.tp) n.set(B.tp.subarray(0, B.tn)); B.tp = n; }
      for (let j = B.tn; j <= i; j++) B.tp[j] = B.tau;
      B.tn = i + 1;
    }
  }
  // every fireball as it was at frame f (+ a): its clock read back, the stages it had reached
  function drawBlasts(f, a) {
    const vis = [];
    for (const B of BA) {
      const on = f >= B.f0 && (B.endF == null || f < B.endF) && B.tn > 0;
      if (on) {
        const i = Math.min(f - B.f0, B.tn - 1), j = Math.min(i + 1, B.tn - 1);
        B.tau = B.tp[i] + (B.tp[j] - B.tp[i]) * a;
        blastPose(B); vis.push(B);
      }
      showBlast(B, on);
    }
    return vis;
  }
  function cutBlasts(f) {
    BA = BA.filter(B => { if (B.f0 <= f) return true; disposeBlast(B); return false; });
    for (const B of BA) {
      if (B.endF != null && B.endF > f) { B.endF = null; B.dead = false; }
      B.tn = Math.min(B.tn, f - B.f0 + 1);
      if (B.tn > 0) B.tau = B.tp[B.tn - 1];
      blastPose(B);
      const x = B.tau / B.tf, E = env;
      B.st1 = x >= 0.6; B.st2 = x >= 1; B.ring = B.nearFloor && !E.vac && B.Rs >= Math.max(B.y0 - E.floorY, 0);
      B.RvMax = B.Rv;
      showBlast(B, !B.dead);
    }
    BL = BA.filter(B => !B.dead);
  }
  // the brightest fireball lights the scene, in its own colour
  function blastLight(list) {
    let best = null, bv = 0;
    for (const B of list || BL) { const v = B.L * B.Rv * B.Rv; if (v > bv) { bv = v; best = B; } }
    if (!best) return;
    flash.position.set(best.x, best.y, best.z);
    flash.intensity = Math.max(flash.intensity, 1.2 * best.Rv * best.Rv * Math.min(best.L, 3));
    flash.distance = best.Rv * 16;
    bb(best.T, cT); const m = Math.max(cT[0], cT[1], cT[2], 1e-6); flash.color.setRGB(cT[0] / m, cT[1] / m, cT[2] / m);
  }
  // how far a forming fireball has got towards a point: 1 once it has passed (or there is none near)
  let CUR = [];
  function front(x, y, z) {
    let f = 1;
    for (const B of CUR) {
      if (B.tau >= B.tf) continue;
      const d = Math.hypot(x - B.x, y - B.y, z - B.z);
      if (d > B.rf * 1.3) continue;
      f = Math.min(f, clamp(B.Rv / Math.max(d, 1e-6), 0, 1));
    }
    return f;
  }

  // ---------------------------------------------------------------- explosion
  // e: {x,y,z, W (kg TNT), rf (fireball radius, m), hot, cook, era}. The fireball is a blast (above); the flames, embers,
  // dust ring, smoke and mushroom are let go as it reaches each stage, so they keep in step at any slow-motion speed.
  function explode(e) {
    const E = env, S = E.S;
    const W = Math.max(e.W || 0.1, 1e-3);
    const rf = clamp(e.rf || 1.5 * Math.cbrt(W), S * 0.012, S * 300) * (e.era ? 0.45 : 1);
    E.farR = Math.max(E.farR || 0, rf * 6);
    return blast(e, rf, W);
  }
  // as it nears full size: flames over it, embers and sparks flung out, molten metal if it was hot
  function stageFlames(B) {
    const E = env, sm = E.sm, S = E.S, g = E.vac ? 0 : 9.8 * sm * sm, red = E.reduce ? 0.5 : 1, cs = coarse ? 0.6 : 1;
    const { e, W, rf, tg, nearFloor, ts } = B, x0 = B.x, y0 = B.y, z0 = B.z;
    const lg = Math.log10(1 + W * (e.era ? 0.3 : 1)), T0 = e.hot ? 4200 : 2500;
    const nF = Math.round(clamp(26 + 34 * lg, 22, 150) * red * cs);
    for (let i = 0; i < nF; i++) {
      const d = new V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize();
      if (nearFloor && d.y < 0) d.y = -d.y * 0.4;
      const reach = rf * (0.25 + 0.75 * Math.cbrt(R())), D = 3.2 / tg, r0 = reach * 0.75, v = reach * 0.3 * D;
      emit(ADD, { kind: 'fire', x: x0 + d.x * r0, y: y0 + d.y * r0, z: z0 + d.z * r0, vx: d.x * v, vy: d.y * v, vz: d.z * v, drag: D, ts,
        buoy: E.vac ? 0 : rf * 0.8, s0: rf * (0.3 + R() * 0.25), s1: rf * (0.75 + R() * 0.55), max: tg * (2.4 + R() * 2.2) + 0.15, T0: T0 * (0.85 + R() * 0.3), a0: 0.3 * clamp(Math.sqrt(36 / nF), 0.4, 1) });
    }
    const nE = Math.round(clamp(18 + 26 * lg, 12, 150) * red * cs);
    for (let i = 0; i < nE; i++) {
      const d = new V3(R() - 0.5, R() - 0.2, R() - 0.5).normalize(), v = rf * (2.5 + R() * 6) / Math.max(tg * 3, 0.4), r0 = B.Rv * 0.7;
      emit(ADD, { kind: 'ember', x: x0 + d.x * r0, y: y0 + d.y * r0, z: z0 + d.z * r0, vx: d.x * v, vy: d.y * v, vz: d.z * v, drag: 0.5, g, s0: Math.max(rf * 0.035, S * 0.0025), max: 1 + R() * 2.2, floor: E.floorOn ? E.floorY : null, bounce: 0.3, hot: e.hot ? 1.6 : 1 });
    }
    spark(x0, y0, z0, 0, 1, Math.round(50 * red), Math.PI, rf * 4);
    if (e.hot) for (let i = 0; i < 40 * red; i++) {
      const d = new V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), v = rf * (3 + R() * 5) / 0.5, r0 = B.Rv * 0.5;
      emit(ADD, { kind: 'molten', x: x0 + d.x * r0, y: y0 + d.y * r0, z: z0 + d.z * r0, vx: d.x * v, vy: d.y * v, vz: d.z * v, drag: 0.7, g, s0: Math.max(rf * 0.03, S * 0.002), max: 0.8 + R() * 1.4, floor: E.floorOn ? E.floorY : null });
    }
    if (e.cook) {
      for (let i = 0; i < 46 * red; i++) {
        const v = rf * (3 + R() * 4), sp = 0.25;
        emit(ADD, { kind: 'fire', x: x0, y: y0, z: z0, vx: (R() - 0.5) * v * sp, vy: v, vz: (R() - 0.5) * v * sp, drag: 1.6, buoy: rf * 0.5, s0: rf * 0.3, s1: rf * 0.7, max: 0.5 + R() * 0.9, T0: 2200, a0: 0.34, delay: R() * 0.5, ts });
      }
      for (let i = 0; i < 70 * red; i++) {
        const d = new V3(R() - 0.5, R() * 0.9, R() - 0.5).normalize(), v = rf * (4 + R() * 8);
        emit(ADD, { kind: 'ember', x: x0, y: y0, z: z0, vx: d.x * v, vy: d.y * v, vz: d.z * v, drag: 0.35, g, s0: Math.max(rf * 0.04, S * 0.003), max: 1.4 + R() * 2.5, floor: E.floorOn ? E.floorY : null, bounce: 0.3, hot: 1.5, delay: R() * 0.8 });
      }
    }
  }
  // the shock front reaching the ground: a ring of dust thrown outwards
  function stageRing(B) {
    const E = env, red = E.reduce ? 0.5 : 1, cs = coarse ? 0.6 : 1, { e, W, rf, ts } = B;
    const lg = Math.log10(1 + W * (e.era ? 0.3 : 1)), fy = E.floorY + rf * 0.02;
    ring(B.x, fy, B.z, rf * 5, 0.75 * ts, E.water ? 0x9ab8cc : 0xc9b48e);
    const nD = Math.round(clamp(16 + 20 * lg, 12, 90) * red * cs);
    for (let i = 0; i < nD; i++) {
      const a = R() * 6.283, rr = rf * (0.5 + R() * 0.6), v = rf * (2.5 + R() * 2.5), l = 0.16 + R() * 0.08;
      emit(SMK, { kind: 'dust', x: B.x + Math.cos(a) * rr, y: fy + rf * 0.1, z: B.z + Math.sin(a) * rr, vx: Math.cos(a) * v, vy: rf * 0.25 * R(), vz: Math.sin(a) * v, drag: 1.6, ts,
        s0: rf * 0.35, s1: rf * (1 + R()), max: 2 + R() * 2.5, c: [l * 1.05, l, l * 0.86], a0: 0.5, buoy: rf * 0.05, delay: rr / (rf * 8) });
    }
  }
  // full size: smoke lit orange from inside, a column on big blasts, the mushroom on very big ones
  function stageSmoke(B) {
    const E = env, red = E.reduce ? 0.5 : 1, cs = coarse ? 0.6 : 1, { e, W, rf, tg, nearFloor, ts } = B, x0 = B.x, y0 = B.y, z0 = B.z;
    const lg = Math.log10(1 + W * (e.era ? 0.3 : 1)), steam = E.water;
    const nS = Math.round(clamp(20 + 28 * lg, 14, 120) * red * cs);
    for (let i = 0; i < nS; i++) {
      const d = new V3(R() - 0.5, R() * 0.8 - 0.2, R() - 0.5).normalize(), r0 = rf * 0.6 * Math.cbrt(R());
      const l = steam ? 0.55 + R() * 0.2 : 0.045 + R() * 0.07;
      emit(SMK, { kind: 'smoke', x: x0 + d.x * r0, y: y0 + d.y * r0, z: z0 + d.z * r0, vx: d.x * rf * 1.2, vy: d.y * rf * 1.2 + rf * 0.4, vz: d.z * rf * 1.2, drag: 1.1, ts,
        buoy: rf * (0.25 + R() * 0.3), s0: rf * 0.55, s1: rf * (1.5 + R() * 1.4), max: Math.min(12, 3.2 + R() * 3 + Math.cbrt(W) * 0.5), c: steam ? [l, l, l * 1.02] : [l * 1.08, l, l * 0.88], a0: steam ? 0.45 : 0.7,
        glow: steam ? 0 : 0.16, delay: tg * R() * 0.9 });
    }
    if (W > 15 && !steam) {
      const nC = Math.round(clamp(8 * Math.log10(W), 8, 36) * red * cs);
      for (let i = 0; i < nC; i++) {
        const f = i / nC, l = 0.05 + R() * 0.05;
        emit(SMK, { kind: 'smoke', x: x0 + (R() - 0.5) * rf * 0.4, y: y0 + rf * 0.3, z: z0 + (R() - 0.5) * rf * 0.4, vx: (R() - 0.5) * rf * 0.2, vy: rf * (1.2 + f * 2.2), vz: (R() - 0.5) * rf * 0.2, drag: 0.55, ts,
          buoy: rf * 0.2, s0: rf * 0.7, s1: rf * (1.8 + f * 1.8), max: Math.min(14, 6 + R() * 4), c: [l * 1.1, l, l * 0.85], a0: 0.62, glow: 0.12, delay: f * 0.9 });
      }
    }
    if (W > 300 && !steam) {
      const nM = Math.round(clamp(10 * Math.log10(W), 24, 60) * red * cs);
      for (let i = 0; i < nM; i++) {
        const a = R() * 6.283, rr = rf * (0.35 + R() * 0.55), up = rf * (1.6 + R() * 0.5), l = 0.07 + R() * 0.06;
        emit(SMK, { kind: 'smoke', x: x0 + Math.cos(a) * rr * 0.5, y: y0 + rf * 0.5, z: z0 + Math.sin(a) * rr * 0.5, vx: Math.cos(a) * rr * 0.55, vy: up, vz: Math.sin(a) * rr * 0.55, drag: 0.32, ts,
          buoy: rf * 0.05, s0: rf * 0.6, s1: rf * (1.3 + R() * 0.8), max: 14, c: [l * 1.15, l * 0.98, l * 0.82], a0: 0.72, glow: 0.35, delay: R() * 0.5 });
      }
      for (let i = 0; i < nM * 0.6; i++) {
        const f = R(), l = 0.12 + R() * 0.05;
        emit(SMK, { kind: 'dust', x: x0 + (R() - 0.5) * rf * 0.3, y: (nearFloor ? E.floorY : B.y0) + rf * 0.1, z: z0 + (R() - 0.5) * rf * 0.3, vx: (R() - 0.5) * rf * 0.1, vy: rf * (0.9 + f * 1.1), vz: (R() - 0.5) * rf * 0.1, drag: 0.4, ts,
          buoy: rf * 0.1, s0: rf * 0.25, s1: rf * (0.45 + f * 0.4), max: 14, c: [l * 1.05, l, l * 0.85], a0: 0.55, delay: tg * 0.5 + f * 1.5 });
      }
    }
  }
  // on (or just above) the ground it leaves a crater and throws the ground about
  function craterOf(B) {
    const E = env, { e, W } = B, Wc = W * (e.era ? 0.3 : 1), Rc = Math.min(0.5 * Math.cbrt(Wc), E.S * 30);
    if (E.floorOn && !E.water && B.y0 - E.floorY < 0.6 * Math.cbrt(Wc) && Rc > E.S * 0.02) crater(B.x, B.z, Rc, e.hot);
  }
  // a hypervelocity hit: molten metal and plasma sprayed back out of the crater in a cone, and a pinpoint of white light
  function ejecta(x, y, z, dx, dy, v, En, col) {
    const E = env, sm = E.sm, g = E.vac ? 0 : 9.8 * sm * sm, red = E.reduce ? 0.5 : 1;
    const lg = Math.log10(Math.max(En, 1)), n = Math.round(clamp(10 + (lg - 4) * 7, 10, 60) * red * (coarse ? 0.6 : 1));
    const vej = Math.min(v * 0.45, 2e5), vv = E.manual ? vej * sm : Math.min(vej * sm, E.S * 7);
    const c = new THREE.Color(col || '#c8c8c8');
    for (let i = 0; i < n; i++) {
      const d = rndDir(dx, dy, 1.05), sp = vv * (0.25 + R() * 0.9), hot = R() < 0.7;
      if (hot) emit(ADD, { kind: 'molten', x, y, z, vx: d.x * sp, vy: d.y * sp, vz: d.z * sp, drag: 0.35, g, s0: Math.max(E.S * 0.0022, Math.min(E.S * 0.006, 0.004 + lg * 0.0004)), max: 0.6 + R() * 1.3, floor: E.floorOn ? E.floorY : null, bounce: 0.1 });
      else chunk({ x, y, z, vx: d.x * sp * 0.6, vy: d.y * sp * 0.6, vz: d.z * sp * 0.6, s: E.S * (0.0015 + R() * 0.003), color: c.clone().offsetHSL(0, 0, (R() - 0.5) * 0.15), g, glow: 0.9, cool: 1.6, drag: 0.4 });
    }
    emit(ADD, { kind: 'flash', x, y, z, vx: 0, vy: 0, vz: 0, s0: E.S * clamp(0.012 + (lg - 4) * 0.006, 0.012, 0.09), max: 0.14, rot: 0, vr: 0 });
  }
  // ---------------------------------------------------------------- craters (scorched bowl decal + thrown earth)
  const craterTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(12,10,9,0.95)'); gr.addColorStop(0.45, 'rgba(26,22,19,0.92)'); gr.addColorStop(0.62, 'rgba(58,50,42,0.85)');
    gr.addColorStop(0.72, 'rgba(120,104,86,0.7)'); gr.addColorStop(0.86, 'rgba(70,62,52,0.35)'); gr.addColorStop(1, 'rgba(60,52,44,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    // streaks of thrown earth
    for (let i = 0; i < 70; i++) {
      const a = R() * 6.283, r0 = 70 + R() * 20, r1 = r0 + 15 + R() * 40;
      g.strokeStyle = `rgba(40,34,28,${0.15 + R() * 0.25})`; g.lineWidth = 1 + R() * 3;
      g.beginPath(); g.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); g.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1); g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const craterGeo = new THREE.CircleGeometry(1, 48); craterGeo.rotateX(-Math.PI / 2);
  let CRATERS = [];
  function crater(x, z, Rc, hot) {
    const E = env, sm = E.sm, g = E.vac ? 0 : 9.8 * sm * sm;
    const m = new THREE.Mesh(craterGeo, new THREE.MeshLambertMaterial({ map: craterTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.position.set(x, E.floorY + E.S * 0.0004 + CRATERS.length * E.S * 0.00005, z); m.rotation.y = R() * 6.283; m.scale.setScalar(Rc * 0.1); m.renderOrder = 1; m.receiveShadow = true;
    m.visible = false; fgroup.add(m);
    CRATERS.push({ m, Rc, cb: env.cV || 0 });
    // the earth that came out of it
    const col = E.floorColor || new THREE.Color('#5a4e40'), n = Math.round(clamp(10 + Rc / E.S * 40, 10, 50) * (coarse ? 0.55 : 1) * (E.reduce ? 0.6 : 1));
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, rr = Rc * Math.sqrt(R()) * 0.8, v = (8 + R() * 22) * Math.sqrt(Math.max(Rc, 0.3)) * sm;
      const el = 0.5 + R() * 0.7;
      chunk({ x: x + Math.cos(a) * rr, y: E.floorY + Rc * 0.05, z: z + Math.sin(a) * rr, vx: Math.cos(a) * v * Math.cos(el), vy: v * Math.sin(el), vz: Math.sin(a) * v * Math.cos(el),
        s: Math.max(Rc * (0.02 + R() * R() * 0.07), E.S * 0.003), color: col.clone().offsetHSL(0, 0, (R() - 0.5) * 0.12), g, glow: hot && R() < 0.2 ? 0.6 : 0, cool: 2.5 });
    }
  }
  function stepCraters(cV) {
    let moving = false;
    for (const c of CRATERS) {
      const life = cV - c.cb; c.m.visible = life >= 0;
      if (life >= 0) { c.m.scale.setScalar(c.Rc * (0.1 + 0.9 * Math.min(1, Math.sqrt(life / 0.5)))); if (life < 0.5) moving = true; }
    }
    return moving;
  }

  // ---------------------------------------------------------------- plasma trail
  // past ~2.5 km/s the air a round shoves aside gets hot enough to glow (stagnation temperature ~ v^2 / 2cp, held
  // down by the air breaking apart and ionising): it leaves a short-lived glowing streak, meteor-style
  function trail(x0, y0, z0, x1, y1, z1, v, D, few) {
    const E = env;
    if (E.vac || E.water || !(v > 2500)) return;
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    if (!(L > 1e-6)) return;
    const k = clamp((v - 2500) / 7500, 0, 1), red = E.reduce ? 0.5 : 1;
    const T = Math.min(9000, 300 + v * v / 2010);
    const s = Math.max(D * 2.2, E.S * 0.0025) * (1 + k * 1.2);
    const n = Math.max(1, Math.min(few ? 5 : 22, Math.ceil(L / (s * 0.7))) * red * (coarse ? 0.6 : 1)) | 0;
    for (let i = 0; i < n; i++) {
      const f = (i + R()) / n, j = s * 0.5;
      emit(ADD, { kind: 'fire', x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, z: z0 + (z1 - z0) * f, vx: (R() - 0.5) * j, vy: (R() - 0.5) * j + j * 0.4, vz: (R() - 0.5) * j,
        drag: 2.2, buoy: 0, s0: s * 0.5, s1: s * (1.1 + R() * 0.7), max: 0.14 + 0.32 * k + R() * 0.12, T0: T * (0.8 + R() * 0.25), a0: 0.05 + 0.11 * k });
    }
  }

  // ---------------------------------------------------------------- small puffs (impacts) and the old boom
  function puff(x, y, z, color, r, o) {
    o = o || {};
    if (o.fire) { emit(ADD, { kind: 'fire', x, y, z, vx: 0, vy: 0, vz: 0, s0: r * 0.3, s1: r * 0.7, max: o.max || 0.4, T0: 2400, a0: o.op || 0.8, drag: 0, delay: o.delay }); return; }
    const c = new THREE.Color(color || '#9a948c');
    emit(SMK, { kind: 'dust', x, y, z, vx: o.vx || 0, vy: r * (o.rise == null ? 0.08 : o.rise), vz: o.vz || 0, s0: r * 0.35, s1: r * 1.2, max: o.max || 1.6, c: [c.r, c.g, c.b], a0: o.op || 0.5, drag: 0.4, delay: o.delay });
  }
  function dust(x, y, z, col, r, n, o) {
    o = o || {};
    const c = new THREE.Color(col);
    for (let i = 0; i < n; i++) {
      const d = new V3(R() - 0.5, R() - 0.3, R() - 0.5).normalize(), v = r * (0.8 + R() * 1.8) * (o.speed || 1);
      const l = 0.8 + R() * 0.35;
      emit(SMK, { kind: 'dust', x: x + d.x * r * 0.3, y: y + d.y * r * 0.3, z: z + d.z * r * 0.3, vx: d.x * v + (o.vx || 0), vy: d.y * v + (o.vy || 0), vz: d.z * v, drag: 1.4,
        s0: r * 0.4, s1: r * (1.2 + R() * 1.3), max: 2.2 + R() * 2.8, c: [c.r * l, c.g * l, c.b * l], a0: o.a || 0.5, buoy: env.vac ? 0 : r * 0.08, delay: o.delay ? R() * o.delay : 0 });
    }
  }
  function molten(x, y, z, r, n, vel) {
    const E = env, g = E.vac ? 0 : 9.8 * E.sm * E.sm;
    for (let i = 0; i < n; i++) {
      const d = new V3(R() - 0.5, R() - 0.4, R() - 0.5).normalize(), v = (vel || r * 3) * (0.3 + R());
      emit(ADD, { kind: 'molten', x, y, z, vx: d.x * v, vy: d.y * v, vz: d.z * v, drag: 0.6, g, s0: Math.max(r * 0.08, E.S * 0.0025), max: 0.7 + R() * 1.3, floor: E.floorOn ? E.floorY : null, bounce: 0.15 });
    }
  }
  function embers(x, y, z, r, n) {
    const E = env, g = E.vac ? 0 : 9.8 * E.sm * E.sm;
    for (let i = 0; i < n; i++) {
      const d = new V3(R() - 0.5, R() * 0.7, R() - 0.5).normalize(), v = r * (1 + R() * 3);
      emit(ADD, { kind: 'ember', x, y, z, vx: d.x * v, vy: d.y * v, vz: d.z * v, drag: 0.6, g: g * 0.4, s0: Math.max(r * 0.03, E.S * 0.002), max: 1 + R() * 2, floor: E.floorOn ? E.floorY : null, bounce: 0.2 });
    }
  }

  function clear() {
    for (const B of BA) disposeBlast(B);
    BL = []; BA = []; CUR = BL;
    ADD.list.length = 0; SMK.list.length = 0; ADD.span = SMK.span = 0; ADD.geo.instanceCount = 0; SMK.geo.instanceCount = 0;
    CH = []; for (const I of IM) I.m.count = 0; chDirty = false;
    SPK = []; spGeo.setDrawRange(0, 0);
    for (const r of RINGS) { fgroup.remove(r.m); r.m.material.dispose(); }
    RINGS = []; EMS = [];
    for (const c of CRATERS) { fgroup.remove(c.m); c.m.material.dispose(); }
    CRATERS = []; env.farR = 0;
    flash.intensity = 0; FT = new Float32Array(8 * 256); FTn = 0; FR = 0; lastDraw = '';
  }
  function clearRubble() { CH = CH.filter(c => !c.rest); for (const I of IM) I.m.count = 0; chDirty = true; }
  // the light of the brightest fireball, per recorded frame: intensity, where, colour, reach
  let FT = new Float32Array(8 * 256), FTn = 0, lastDraw = '';
  function recFlash(f) {
    if (FT.length < (f + 1) * 8) { const n = new Float32Array(Math.max(FT.length * 2, (f + 1) * 8)); n.set(FT); FT = n; }
    for (let j = FTn; j <= f; j++) { const o = j * 8; FT[o] = flash.intensity; FT[o + 1] = flash.position.x; FT[o + 2] = flash.position.y; FT[o + 3] = flash.position.z; FT[o + 4] = flash.color.r; FT[o + 5] = flash.color.g; FT[o + 6] = flash.color.b; FT[o + 7] = flash.distance; }
    FTn = Math.max(FTn, f + 1);
  }
  function seekFlash(f, a) {
    if (!FTn) { flash.intensity = 0; return; }
    const i = Math.min(f, FTn - 1), j = Math.min(i + 1, FTn - 1), o = i * 8, p = j * 8;
    flash.intensity = FT[o] + (FT[p] - FT[o]) * a; flash.position.set(FT[o + 1], FT[o + 2], FT[o + 3]); flash.color.setRGB(FT[o + 4], FT[o + 5], FT[o + 6]); flash.distance = FT[o + 7];
  }
  // draw everything as it is at view time cV (frame f + a of the next, for what keeps a history)
  function draw(f, a, cV, live) {
    let alive = false;
    if (stepSys(ADD, cV)) alive = true;
    if (stepSys(SMK, cV)) alive = true;
    const key = f + ':' + a.toFixed(4) + ':' + cV;
    if (!live || chDirty) { if (key !== lastDraw || live) drawChunks(f, a, cV, live); lastDraw = key; chDirty = false; }
    if (stepSparks(cV)) alive = true;
    if (stepRings(cV)) alive = true;
    if (stepCraters(cV)) alive = true;
    return alive;
  }
  // the live edge. dt: view time for the particle systems; dS: screen time, for the blasts (see blastStep)
  function step(dt, dS) {
    if (dS == null) dS = dt;
    if (warmN > 0 && --warmN === 0) for (const m of warm) m.visible = false;
    let alive = false;
    CUR = BL;
    if (BL.length) { for (const B of BL.slice()) if (blastStep(B, dS)) alive = true; blastLight(); }
    if (stepEmitters(dt)) alive = true;
    const chA = stepChunks(dt);
    if (flash.intensity > 0.01) { flash.intensity *= Math.exp(-dt * 9); alive = true; } else flash.intensity = 0;
    if (draw(FR, 0, env.cV || 0, true)) alive = true;
    quietFx = chA && !chMov && !alive;
    return alive || chA;
  }
  // after a live frame f (everything that could spawn has run): write the histories
  function record(f) { recChunks(f); recBlasts(f); recFlash(f); }
  // replay: frame f (+ a of the way to the next) at view time cV
  function seek(f, a, cV) {
    seekF = f; seekA = a;
    CUR = drawBlasts(f, a);
    seekFlash(f, a);
    draw(f, a, cV, false);
  }
  // a new branch of time from frame f (view time cV): what came later is dropped. cvAt(i): view time of frame i
  function truncate(f, cV, cvAt) {
    FR = f;
    cutSys(ADD, cV); cutSys(SMK, cV);
    cutChunks(f, cvAt);
    SPK = SPK.filter(s => s.cb <= cV + 1e-12);
    cutRings(cV); cutEmitters(cV); cutBlasts(f);
    CRATERS = CRATERS.filter(c => { if (c.cb <= cV + 1e-12) return true; fgroup.remove(c.m); c.m.material.dispose(); return false; });
    FTn = Math.min(FTn, f + 1); seekFlash(f, 0);
    CUR = BL; lastDraw = ''; draw(f, 0, cV, false);
  }
  // a new round: nothing from before frame f can be gone back to, so what had ended by then is let go
  function prune(f, cV) {
    BA = BA.filter(B => { if (!B.dead || B.endF > f) return true; disposeBlast(B); return false; });
    for (const S of [ADD, SMK]) S.list = S.list.filter(p => p.end > cV);
    for (const c of CH) if (c.restF != null && c.restF < f && c.tp) { c.tp = null; c.tn = 0; }
    CH = CH.filter(c => c.goneF == null || c.goneF > f);
    SPK = SPK.filter(s => cV - s.cb < s.max);
    EMS = EMS.filter(m => m.life < m.dur && !m.dead);
    RINGS = RINGS.filter(r => { if (cV - r.cb < r.dur) return true; fgroup.remove(r.m); r.m.material.dispose(); return false; });
  }
  function setFrame(f) { FR = f; }
  const stats = () => ({ add: ADD.list.length, smoke: SMK.list.length, chunks: CH.length, vis: CH.filter(c => c.goneF == null).length, resting: CH.filter(c => c.rest).length, glowing: CH.filter(c => glowOf(c, env.cV || 0) > 0.05).length, emitters: EMS.filter(m => m.life < m.dur && !m.dead).length, sparks: SPK.length, blasts: BL.length });
  return { trail, bb, explode, ejecta, front, blasts: () => BL, shown: () => CUR, allBlasts: () => BA, puff, dust, molten, embers, spark, chunk, emitter, step, record, seek, truncate, prune, setFrame, clear, clearRubble, stats, quiet: () => quietFx, rndDir, chunkCap: CH_MAX };
}
