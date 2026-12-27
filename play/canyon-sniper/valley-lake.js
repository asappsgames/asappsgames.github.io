// The water of the drowned valley, and the only thing in this game that the player moves with a bullet: its height. `lake.to(height, seconds)`; everything that swims, wades or drowns asks `lake.at(x, z)`.
// What lies under the surface is drawn by its own material and dimmed by haze() in core.js (uLake: height, how far one sees, where it stood lately). The sheet here only adds what water adds: its mirror picture,
// rings, rain, foam, the edge along the shore. Through the glass it mirrors far less, as if the glass were ground against the glare: there one sees down to the roofs.
// On phones too the towers stand on their heads: a second small picture of coarse shapes only (mirrored), see mirror().
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, sstep } from './core.js';

export const HIGH = 416, FULL = 408, LOW = 394, EMPTY = 380;
const LAMPS = 10;      // lamps that throw a broken streak onto the water
export const RINGS = 6, CZ = -1320, RAD = 458;
/** where the dam's face towards the lake stands at this x */
export const damZ = (x) => Math.abs(x) < 212 ? CZ + Math.sqrt(RAD * RAD - x * x) : -905;

/** the shadow with one look at each map instead of four: for everything whose pixels are larger than the edge of a shadow is soft. FAR_SUN(px): is that so here? Used by water, land and all that was built */
export const FAST_GLSL = /* glsl */`
#define FAR_SUN(px) (uTaps < .5 && (px) > .12)
    float sunFast(vec3 p, vec3 n) { vec3 s = (uShS * vec4(p + n * uShK.x, 1.)).xyz, e = abs(s - .5); float r = max(max(e.x, e.y), e.z) < .497 ? texture(uShST, s) : 1.; s = (uShD * vec4(p + n * uShK.z, 1.)).xyz; e = abs(s - .5); if (max(max(e.x, e.y), e.z) < .495) r = min(r, texture(uShDT, s)); return r; }`;

export function createLake(core, own, G, { bed, rainUniform, gapUniform, homes }) {
  const { U, cam, tier, world } = core, { keep, shader } = own, { mirror } = G.post, V = new THREE.Vector3();
  const L = { level: FULL, goal: FULL, from: FULL, t: 1, secs: 1, high: FULL, fall: 0, calm: 1, rings: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -1, 0)), next: 0, near: [], sunk: [], thin: [], partly: [], swap: [], plain: [], lamps: 0,  uMirror: { value: 0 } };   // sunk: meshes that know how high they reach (userData.top). thin: crowds of trees, half of them is enough in the mirror. swap: { m, g }: a mesh, and the coarser shape for the mirror. plain: [fine meshes, those that stand for all of them in the mirror]
  // ---------------------------------------------------------------- the floor of the lake as a picture: depth, shore line
  const [nx, nz] = bed.shape, tex = keep(new THREE.DataTexture((() => { const d = new Uint8Array(nx * nz); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) d[j * nx + i] = bed.a[i * nz + j]; return d; })(), nx, nz, THREE.RedFormat));
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  // where windows and lanterns shine up through the water at night: a soft map of light
  const shine = keep(new THREE.DataTexture((() => { const d = new Uint8Array(nx * nz); for (const [x, z, k, r] of homes) { const u = (x - bed.org[0]) / bed.cell, v = (z - bed.org[1]) / bed.cell, R = r / bed.cell; for (let j = Math.max(0, Math.floor(v - R * 3)); j <= Math.min(nz - 1, v + R * 3); j++) for (let i = Math.max(0, Math.floor(u - R * 3)); i <= Math.min(nx - 1, u + R * 3); i++) { const o = j * nx + i; d[o] = Math.min(255, d[o] + 255 * k * Math.exp(-((i - u) ** 2 + (j - v) ** 2) / (R * R))); } } return d; })(), nx, nz, THREE.RedFormat));
  shine.minFilter = shine.magFilter = THREE.LinearFilter; shine.unpackAlignment = 1; shine.needsUpdate = true;
  L.uDark = { value: new THREE.Vector3(0, -430, 1e4) };
  /** height of the floor (metres), exact enough to walk on */
  L.floor = (x, z) => {
    const u = clamp((x - bed.org[0]) / bed.cell, 0, nx - 1.01), v = clamp((z - bed.org[1]) / bed.cell, 0, nz - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, q = (a, b) => bed.a[a * nz + b];
    return ((q(i, j) * (1 - g) + q(i, j + 1) * g) * (1 - f) + (q(i + 1, j) * (1 - g) + q(i + 1, j + 1) * g) * f) * bed.unit + bed.base;
  };
  /** height of the surface at a place: a breath of swell, and the rings that run over it */
  L.at = (x, z) => {
    let h = L.level + 0.16 * Math.sin(x * 0.041 + U.uTime.value * 0.9) * Math.sin(z * 0.037 - U.uTime.value * 0.7) * L.calm;
    for (const r of L.rings) if (r.w > 0.01 && r.z > 0) { const d = Math.hypot(x - r.x, z - r.y) - r.z; if (Math.abs(d) < 26) h += r.w * Math.cos(d * 0.24) * Math.exp(-d * d / 160); }
    return h;
  };
  /** something fell, or a sluice moved: a ring runs out from there. k: height of its wave */
  L.ring = (x, z, k = 0.8) => { const r = L.rings[L.next++ % RINGS]; r.set(x, z, 0.5, k); };
  L.to = (y, secs = 5) => { L.from = L.level; L.goal = y; L.t = 0; L.secs = Math.max(0.01, secs * Math.abs(y - L.level) / 14); };
  L.set = (y) => { L.level = L.goal = L.from = L.high = y; L.t = 1; L.fall = 0; };

  // ---------------------------------------------------------------- the sheet
  const uRing = { value: L.rings }, uBed = { value: tex }, uMap = { value: new THREE.Vector4(bed.org[0], bed.org[1], 1 / (nx * bed.cell), 1 / (nz * bed.cell)) }, uBedK = { value: new THREE.Vector2(bed.unit * 255, bed.base) }, uGlare = { value: 1 }, uFlow = { value: new THREE.Vector4(0, 0, 0, 0) }, uInk = L.uInk = { value: new THREE.Vector4(0, 0, 0, 0) }, uLampP = { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uLampK = { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uLampN = { value: 0 }, lampAt = Array.from({ length: LAMPS }, () => new THREE.Vector4()), uNight = L.uNight = { value: 0 };
  const g = keep(new THREE.BufferGeometry()), P = [], I = [], NX = 38, NZ = 30;
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const x = lerp(-470, 280, i / NX), t = (j / NZ) ** 1.15; P.push(x, 0, lerp(46, damZ(x) + 1.2, t)); if (i < NX && j < NZ) { const a = i * (NZ + 1) + j, b = a + NZ + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  const mat = shader({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...mirror, uMirrorOn: L.uMirror, uRing, uBed, uMap, uBedK, uGlare, uFlow, uInk, uLampP, uLampK, uLampN, uNight, uRain: rainUniform, uGap: gapUniform, uShine: { value: shine }, uDark: L.uDark }, vertexShader: 'out vec3 vP; void main() { vP = vec3(position.x, uLake.x, position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: FAST_GLSL + /* glsl */`
    uniform sampler2D uMirror, uBed, uShine; uniform vec3 uDark; uniform mat4 uMirrorM; uniform float uMirrorOn, uGlare, uRain, uNight, uGap; uniform vec4 uRing[${RINGS}], uMap, uFlow, uInk, uLampP[${LAMPS}]; uniform vec4 uLampK[${LAMPS}]; uniform int uLampN; uniform vec2 uBedK; in vec3 vP;   // uFlow: where the water runs to (x, z), how strongly, and how much round and round. uInk: black on the water (x, z, radius, how thick)
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    // drops: every cell of the surface has one ring at a time, somewhere else each time
    vec2 drops(vec2 p, float s, float t) { vec2 c = floor(p / s), f = p / s - c, a = vec2(0.); float h = hash(c), k = t * (.9 + .5 * h) + h * 9., i = floor(k), u = k - i; vec2 q = f - .5 - .34 * (vec2(hash(c + i), hash(c - i - 3.7)) - .5); float l = length(q), e = exp(-pow((l - u * .42) * 22., 2.)) * (1. - u); return q / max(l, .02) * e * sin((l - u * .42) * 60.); }
    // the same large and plain, to be seen from the ledge: a bright circle that opens and is gone
    float circle(vec2 p, float s, float t, float px) { vec2 c = floor(p / s), f = p / s - c; float h = hash(c), k = t * (.45 + .3 * h) + h * 9., i = floor(k), u = k - i; vec2 q = f - .5 - .5 * (vec2(hash(c + i), hash(c - i - 3.7)) - .5); float w = max(.055, px * .8), l = length(q) * s, r = u * s * .24; return (smoothstep(w * 1.6, 0., abs(l - r)) + .55 * smoothstep(w * 1.6, 0., abs(l - r * .55))) * (1. - u) * (1. - u) * step(.25, fract(h * 7.3 + i * .37)) * .055 / w; }
    void main() {
      vec3 V = vP - uCam; float D = length(V), px = D * uPix, t = uTime; vec3 d = V / D; vec2 p = vP.xz;
      vec4 a = texture(uNoise, p / 83. + vec2(t * .007, t * .004)), b = texture(uNoise, p / 27. - vec2(t * .013, -t * .009)), c = texture(uNoise, p / 7.3 + vec2(-t * .031, t * .022)), e = texture(uNoise, p / 230. + vec2(t * .003, 0.));
      float fine = 1. - smoothstep(.12, 1.0, px), gust = smoothstep(.46, .62, e.r);      // a breath of wind roughens it here and there: between those streaks it is a mirror
      vec2 s = (a.ba - .5) * .030 + (b.ba - .5) * .034 * (.4 + gust) + (c.ba - .5) * .050 * fine * (.25 + gust); float foam = 0.;
      if (uRain > .01) s += (px < .30 ? (drops(p, 1.9, t) + drops(p + 7.3, 1.2, t * 1.2)) * .16 * uRain * (1. - smoothstep(.05, .30, px)) : vec2(0.)) + (c.ab - .5) * .05 * uRain * smoothstep(.1, .6, px);
      for (int i = 0; i < ${RINGS}; i++) if (uRing[i].w > .01) { vec2 q = p - uRing[i].xy; float l = length(q), k = l - uRing[i].z, m = exp(-k * k / 200.) * uRing[i].w; s += q / max(l, 1.) * sin(k * .24) * m * .16; foam += m * smoothstep(7., 0., abs(k)) * smoothstep(.50, .66, b.r * .5 + c.r * .5) * .55; }
      // towards an open sluice everything is drawn out into threads
      if (uFlow.z > .01) {
        vec2 q = p - uFlow.xy; float l = length(q), k = max(uFlow.z * exp(-l / 62.) * 1.05 - .05, 0.);
        if (k > .01) {   // smeared along its way in two layers that take turns, so it runs and never tears
          vec2 u = -q / max(l, 2.); u = normalize(u + vec2(-u.y, u.x) * uFlow.w); vec2 side = vec2(-u.y, u.x), g = vec2(0.); float m = 0., run = 6. + 260. / (l + 12.);
          for (int j = 0; j < 2; j++) { float f = fract(t * .55 + .5 * float(j)), w = 1. - abs(2. * f - 1.); vec2 o = p - u * f * run + float(j) * 31.; vec4 c = vec4(0.); for (int i = 0; i < 3; i++) { vec2 e = o + u * float(i) * (1.3 + 20. / (l + 9.)); c += texture(uNoise, e / 8.5) * .20 + texture(uNoise, vec2(e.x * .8 + e.y * .6, e.y * .8 - e.x * .6) / 20.7) * .1333; } m += (c.r + (a.r - .5) * .20) * w; g += (c.ba - .5) * w; }
          s += (u * g.x + side * g.y) * .34 * k; foam += smoothstep(.60 - .26 * min(k, 1.), .72 - .20 * min(k, 1.), m) * smoothstep(.0, .5, k);
        }
      }
      float wet_ = uRain > .01 && D < 460. ? (circle(p, 5.2, t, px) + circle(p + 2.3, 3.6, t * 1.2, px) * smoothstep(260., 120., D) + circle(p * 1.0 + 9.1, 8.5, t * .8, px)) * uRain * smoothstep(460., 200., D) : 0.;
      float h = uLake.x - (texture(uBed, (p - uMap.xy) * uMap.zw).r * uBedK.x + uBedK.y);      // how deep it is here
      vec3 n = normalize(vec3(-s.x, 1., -s.y)); float nv = max(dot(n, -d), .015), F = .025 + .975 * pow(1. - nv, 5.2); vec3 q = reflect(d, n); q.y = abs(q.y) + .01;
      vec3 sky = vec3(0.); float in_ = 0.;
      if (uMirrorOn > .5) { vec4 m = uMirrorM * vec4(vP + vec3(s.x, 0., s.y) * min(D * .55, 60.), 1.); vec2 u = m.xy / m.w; if (m.w > 0.) { in_ = smoothstep(0., .04, min(min(u.x, u.y), min(1. - u.x, 1. - u.y))); sky = min(texture(uMirror, clamp(u, .002, .998)).rgb, 8.); } }
      if (in_ < .999) { vec3 own = skyGrad(q); float wall = smoothstep(.55, .16, q.y + (texture(uNoise, vec2(atan(q.x, -q.z) * .5, .3)).r - .5) * .34) * smoothstep(.12, .45, abs(q.x)); own = mix(own, uAmbSky * vec3(.14, .19, .12) + uBounce * vec3(.05, .07, .03), wall * .85); sky = mix(own, sky, in_); }
      // the sulphur gap in the storm: the water takes more of it than nature allows, and throws broken gold towards us (the numbers of the gap: valley-sky.js)
      if (uGap > .01) { float hot = smoothstep(.75, 1.9, sky.r) * (1. - smoothstep(.30, .55, abs(q.x))); F = mix(F, max(F, .30), hot * uGap); vec3 r2 = reflect(d, normalize(vec3(-s.x * 4.2 - (c.b - .5) * .10, 1., -s.y * 4.2 - (c.a - .5) * .55 - .02))); float gx = r2.x / max(-r2.z, .15) - .05, gy = r2.y - .27 - gx * .20; sky += vec3(2.6, 1.55, .50) * smoothstep(.075, .0, abs(gy)) * exp(-gx * gx * 9.) * smoothstep(.40, .60, c.r * .6 + b.g * .4) * uGap * smoothstep(520., 90., D) / max(F, .05) * .20; }
      F *= uGlare; float sh = (uTaps < .5 ? sunFast(vP, vec3(0., 1., 0.)) : sunAt(vP, vec3(0., 1., 0.), 1.)) * cloudShade(vP); vec3 H = normalize(uSun - d), col = sky * F + uSunCol * sh * min(pow(max(dot(n, H), 0.), 420.) * 5., 6.) * uGlare + (uAmbSky * .7 + uSunCol * sh * .3) * wet_ * (.35 + .65 * uGlare);
      // where the one ray of sun falls the water glows from inside
      if (uSunRay.w < .999) { float k = rayLight(vP); col += uSunCol * k * (vec3(.030, .075, .055) + .06 * smoothstep(.52, .70, c.r * .5 + b.r * .5)); }
      // lamps: a streak towards the eye, broken by the ripples. uLampP: where its mirror picture lies on the water, and the way there; uLampK: colour, width. (lampsNow() below)
      for (int i = 0; i < uLampN; i++) { vec2 v = uLampP[i].zw, e = p - uLampP[i].xy; float al = dot(e, v), lz = 2.5 + distance(uLampP[i].xy, uCam.xz) * .055; if (abs(al) > lz * 7.) continue; float ac = dot(e, vec2(-v.y, v.x)) + s.x * 26., w = uLampK[i].w + abs(al) * .012 + px * .7; float k = exp(-ac * ac / (w * w) - abs(al) / lz) * (.35 + 1.5 * smoothstep(.46, .60, c.r * .6 + b.g * .4)); col += uLampK[i].rgb * k * mix(.45, 1., uGlare); }
      // the edge: a thin line of froth that breathes, and where it is only a hand deep one sees the ground
      float lap = smoothstep(.9, .0, h + (b.r - .5) * .9 + .16 * sin(t * .8 + p.x * .07)) * smoothstep(-.9, .1, h) * smoothstep(.36, .60, c.r * .6 + b.r * .4); foam = clamp(foam + lap * .5, 0., 1.);
      vec3 white = vec3(.72, .78, .78) * (uSunCol * (.08 * uSunRay.w + .40 * sh) + uAmbSky * .9); float A = clamp(F + foam * .8, 0., 1.);
      col = col * (1. - foam * .8) + white * foam * .8 + bang(vP, vec3(0., 1., 0.)) * .06;
      if (uNight > .01) { vec2 q = (p - uMap.xy) * uMap.zw; float g = texture(uShine, q + s * .010).r; g *= smoothstep(uDark.z + 20., uDark.z, distance(p, uDark.xy)); col += vec3(1.5, .74, .22) * g * uNight * smoothstep(0., 3., h) * exp(-h / 34.) * (.80 + .30 * b.r) * mix(1., .35, smoothstep(.35, 1., uGlare)); }
      if (uInk.w > .01) { float l = distance(p, uInk.xy) + (a.r - .5) * 40. + (b.r - .5) * 14., k = smoothstep(uInk.z, uInk.z * .45, l) * uInk.w; col *= 1. - .93 * k; A = max(A, k * .86); }
      if (h < -.4) discard;
      o = vec4(haze(col / max(A, .02), vP + vec3(0., .01, 0.)) * A, A);
    }`
  });
  const sheet = own.add(new THREE.Mesh(g, mat), 4);
  sheet.matrixAutoUpdate = false;
  // the same for every pixel, so it is reckoned once for each picture and eye
  sheet.onBeforeRender = () => { const C = U.uCam.value, h = C.y - L.level; for (let i = 0; i < uLampN.value; i++) { const q = lampAt[i], t = h / (C.y - 2 * L.level + q.y), x = q.x - C.x, z = q.z - C.z, l = Math.hypot(x, z) || 1; uLampP.value[i].set(C.x + x * t, C.z + z * t, x / l, z / l); uLampK.value[i].w = q.w * 0.5 * t; } mat.uniformsNeedUpdate = true; };
  L.sheet = sheet;

  // ---------------------------------------------------------------- the mirror on phones: only what a place has marked with userData.mirror, coarse shapes, everything else is away for that moment
  const hidden = [], shown = [], coarse = [];
  let waits = 0; const last = { frame: -9, size: '', at: new THREE.Vector3(), turn: new THREE.Quaternion(), fov: 0, x: 0, y: 0 };
  L.coarse = (m) => { m.userData.coarse = true; m.visible = false; coarse.push(m); return m; };
  /** draws it; the computer sees the true world (game.js does that by itself). Returns false: nothing more to do */
  L.reflect = (sky) => {
    if (tier.mirror > 0 && L.level > EMPTY + 9) {   // the true world, without what lies under the water anyway. When the lake is empty there are only puddles: the coarse picture is enough for them
      mat.uniforms.uMirrorOn = mirror.uMirrorOn;
      for (const m of L.sunk) if (m.visible && m.userData.top < L.level) { m.visible = false; hidden.push(m); }
      for (const m of L.thin) { m.userData.n = m.count; m.count = Math.ceil(m.count * 0.5); }
      for (const s of L.swap) { const g = s.m.geometry; s.m.geometry = s.g; s.g = g; } for (const [fine, plain] of L.plain) if (fine.some((m) => m.visible) && !plain[0].visible) { for (const m of fine) if (m.visible) { m.visible = false; hidden.push(m); } for (const m of plain) { m.visible = true; m.geometry.setDrawRange(0, Infinity); shown.push(m); } }      // half as wide and broken by the ripples: there the simple shapes are enough
      waits = 2;
      return true;
    }
    mat.uniforms.uMirrorOn = L.uMirror;
    // every second picture is enough: the last one is looked up by place, not by pixel, so it stays right while the eye turns. After a cut, a jump or a pause it is drawn at once
    const f = G.S.frame, size = `${core.view.W} ${core.view.H} ${core.view.DPR} ${tier.samples}`, still = f - last.frame === 1 && size === last.size && cam.position.distanceTo(last.at) < 0.4 && 1 - Math.abs(cam.quaternion.dot(last.turn)) < 1.5e-4 && Math.abs(cam.fov - last.fov) < 0.6 && Math.abs(cam.shift.x - last.x) + Math.abs(cam.shift.y - last.y) < 0.002;
    if (still) { L.uMirror.value = 1; return false; }
    last.frame = f; last.size = size; last.at.copy(cam.position); last.turn.copy(cam.quaternion); last.fov = cam.fov; last.x = cam.shift.x; last.y = cam.shift.y;
    L.uMirror.value = 0;
    for (const s of L.swap) { const g = s.m.geometry; s.m.geometry = s.g; s.g = g; } for (const m of L.partly) m.geometry.setDrawRange(0, m.geometry.userData.some);
    for (const group of world.children) for (const m of group.children) if (m.visible && !m.userData.coarse && !m.userData.mirror) { m.visible = false; hidden.push(m); }
    for (const m of coarse) m.visible = !m.userData.gone;
    G.post.drawMirror(L.level, sky);
    for (const m of coarse) m.visible = false;
    for (const m of hidden) m.visible = true;
    for (const m of L.partly) m.geometry.setDrawRange(0, Infinity); for (const s of L.swap) { const g = s.m.geometry; s.m.geometry = s.g; s.g = g; }
    hidden.length = 0;
    L.uMirror.value = 1;
    return false;
  };

  /** a picture begins: the first is the mirror, with the second everything is back */
  L.begins = () => { if (waits > 0 && --waits === 0) { for (const m of hidden) m.visible = true; for (const m of shown) m.visible = false; hidden.length = shown.length = 0; for (const m of L.thin) m.count = m.userData.n; for (const s of L.swap) { const g = s.m.geometry; s.m.geometry = s.g; s.g = g; } } };

  // ---------------------------------------------------------------- what the water does
  L.step = (w, wind) => {
    const was = L.level;
    if (L.t < 1) { L.t = Math.min(1, L.t + w / L.secs); const k = L.t; L.level = lerp(L.from, L.goal, k < 0.12 ? k * k * 4.2 : sstep(-0.14, 1.04, k)); if (L.t === 1) L.level = L.goal; }
    L.fall = damp(L.fall, w > 0 ? (L.level - was) / w : 0, 5, w);      // metres a second, falling is negative
    L.high = L.level >= L.high ? L.level : Math.max(L.level, damp(L.high, L.level, 0.018, w) - 0.04 * w);
    U.uLake.value.x = L.level;
    U.uLake.value.z = L.high;
    for (const r of L.rings) if (r.w > 0.01) { r.z += 21 * w; r.w *= Math.exp(-0.34 * w); } else r.w = 0;
    // while it falls it runs off everything it has let go: threads of water along the eaves and walls that have just come out
    if (L.fall < -0.5 && w > 0) for (const o of L.near) {
      if (o.y < L.level || o.y > L.level + 9 || G.fx.R() > 0.10 * w * 60 * tier.many) continue;
      const R = G.fx.R, a = R() * TAU; G.fx.blow(o.x + Math.cos(a) * o.r, o.y - R() * 2, o.z + Math.sin(a) * o.r, 0, -3 - R() * 3, 0.6, 0.45, 2.6, 0.9 + R() * 0.5, [0.50, 0.57, 0.60], { alpha: 0.34, fall: 9, drag: 0.4 });
    }
  };
  /** a lamp at p that the water shall repeat; size in metres. Ask anew in every picture */
  L.lamp = (x, y, z, r, g, b, size = 1.4) => { const n = L.lamps; if (n >= LAMPS || y < L.level + 0.3) return; lampAt[n].set(x, y, z, size); uLampK.value[n].set(r, g, b, 1); L.lamps++; };
  L.look = (glass) => {
    uLampN.value = L.lamps; L.lamps = 0;
    uGlare.value = (glass ? 0.40 : 1) * (1 - 0.35 * uNight.value);
    U.uLake.value.y = glass ? 62 : 46 - 14 * Math.min(1, Math.max(0, rainUniform.value));
  };
  L.flow = (x, z, k, round = 0) => uFlow.value.set(x, z, k, round);
  L.dispose = () => { U.uLake.value.set(-1e5, 20, -1e5, 0); U.uLakeD.value.set(0, 0, 0, -1e5); };
  U.uLake.value.set(FULL, 24, FULL, 338);
  U.uLakeD.value.set(0, CZ, RAD - 4, -930);
  return L;
}
