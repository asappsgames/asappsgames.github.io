// The land ships: hulls on wheels under saffron sails. How they roll, lean, throw dust, lose a mast, skid, turn over or go over the edge of the hole. Used by mission-ships.js.
// Models: chasm/ships.bin (dev/canyon-sniper/chasm/make_ships.py). A ship looks along its own -z, its wheels stand on y = 0.
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { HOLE, LANE, SALT, holeR } from './chasm-land.js';

const STEP = 5;
/** the way of the ships: s metres from the far right, q metres beside it (+ = away from the hole). Past the near edge of the hole it can go on in a circle around it */
export const NEAR = LANE.reduce((b, [x, z], i) => { const d = Math.hypot(x - HOLE.x, z - HOLE.z); return d < b.d ? { d, i } : b; }, { d: 1e9, i: 0 });
export const S_NEAR = NEAR.i * STEP;
export function wayAt(s, q, ring, out) {
  let x, z, dx, dz;
  if (ring && s > S_NEAR) {
    const R = NEAR.d + 26 * sstep(0, 500, s - S_NEAR), a0 = Math.atan2(LANE[NEAR.i][1] - HOLE.z, LANE[NEAR.i][0] - HOLE.x), a = a0 + (s - S_NEAR) / (NEAR.d + 20);
    x = HOLE.x + Math.cos(a) * (R + q); z = HOLE.z + Math.sin(a) * (R + q); dx = -Math.sin(a); dz = Math.cos(a);
  } else {
    const u = clamp(s / STEP, 0, LANE.length - 2.001), i = u | 0, f = u - i, a = LANE[i], b = LANE[i + 1]; dx = b[0] - a[0]; dz = b[1] - a[1]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    x = a[0] + (b[0] - a[0]) * f + dz * q; z = a[1] + (b[1] - a[1]) * f - dx * q;
  }
  out.x = x; out.z = z; out.yaw = Math.atan2(-dx, -dz); return out;
}

const SIZE = { skate: { half: 9, wide: 5, speed: 27, masts: [[0, 5.7, -0.6, 1]], mast: 'mast1', h: 19, w: 12.5 }, clipper: { half: 29, wide: 8.5, speed: 24, mast: 'mast3', h: 46, w: 21 }, ark: { half: 64, wide: 19, speed: 11, mast: 'mast4', h: 74, w: 32 } };
const CLOTH = [[[0.92, 0.42, 0.045], [0.80, 0.17, 0.055]], [[0.90, 0.36, 0.05], [0.86, 0.72, 0.50]], [[0.84, 0.13, 0.07], [0.93, 0.47, 0.07]], [[0.93, 0.50, 0.08], [0.88, 0.28, 0.05]]];

export function createFleet(G, own, pack) {
  const { S, fx, metals, core, R } = G, { shader, keep } = own, V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
  const uKit = metals.kitWith({ 2: ['#1d2f74', 0, 0.26], 10: ['#121b42', 0, 0.32], 11: ['#e6dbc2', 0, 0.6], 14: ['#80613f', 0, 0.75], 0: ['#5a5f6a', 0.9, 0.42] }), wood = metals.metal(own, { MOVES: 1 }, { uKit }), plain = metals.metal(own, {}, { uKit });

  // ================================================================ sails: seven battens, stripes, a moon for a sign. The sun shines through them. All sails of the fleet are one draw call, so are all masts of a kind and all stays of a kind
  const MOST = 16, sailG = (() => { const P = [], I = [], nu = 9, nv = 15; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { P.push(i / (nu - 1), j / (nv - 1), 0); if (i < nu - 1 && j < nv - 1) { const k = j * nu + i; I.push(k, k + 1, k + nu, k + 1, k + nu + 1, k + nu); } } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; })();
  const vec4s = () => ({ value: Array.from({ length: MOST }, () => new THREE.Vector4()) }), vec3s = () => ({ value: Array.from({ length: MOST }, () => new THREE.Vector3()) }), uSails = { uSailA: vec4s(), uAirA: vec4s(), uCloth: vec3s(), uCloth2: vec3s() };
  const SAIL_VS = /* glsl */`
    uniform vec4 uSailA[${MOST}], uAirA[${MOST}]; // height, width, how far it has come down, seed; how full, how it shakes, how much is torn
    vec3 sail(vec2 u, vec4 S, vec4 A) {
      float v = u.y, rib = v * 7., w = S.y * (.70 + .34 * sin(v * 2.5 + .35)) * (1. - .16 * v), x = (u.x - .20) * w, full = sin(3.1416 * clamp(u.x * .94 + .04, 0., 1.)) * S.y * .15 * A.x * (.75 + .35 * sin(v * 3.1416));
      full += abs(sin(rib * 3.1416)) * S.y * .018 * A.x + sin(uTime * 9. + u.x * 7. - v * 5. + S.w * 9.) * u.x * A.y * S.y * .07;
      float y = v * S.x; y -= x * .10 * (1. - v);
      // coming down: the battens fall on each other, the cloth hangs out in folds between them
      float d = S.z; y = mix(y, floor(rib) / 7. * S.x * .07 + fract(rib) * S.x * .010 - (u.x * .9) * S.x * .03, d); full += d * sin(fract(rib) * 3.1416) * S.y * .11 * (mod(floor(rib), 2.) < .5 ? 1. : -1.) * (1. - .5 * (1. - d));
      return vec3(full, y, x);
    }`;
  const sailMat = shader({ side: THREE.DoubleSide, uniforms: uSails, vertexShader: SAIL_VS + /* glsl */`
    uniform vec3 uCloth[${MOST}], uCloth2[${MOST}]; out vec3 vP, vN; out vec2 vU; flat out vec4 vS, vA; flat out vec3 vC1, vC2;
    void main() { int i = gl_InstanceID; vU = position.xy; vS = uSailA[i]; vA = uAirA[i]; vC1 = uCloth[i]; vC2 = uCloth2[i]; vec3 p = sail(vU, vS, vA), a = sail(vU + vec2(.06, 0.), vS, vA) - sail(vU - vec2(.06, 0.), vS, vA), b = sail(vU + vec2(0., .036), vS, vA) - sail(vU - vec2(0., .036), vS, vA); vN = mat3(instanceMatrix) * cross(b, a);
      vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: /* glsl */`
    in vec3 vP, vN; in vec2 vU; flat in vec4 vS, vA; flat in vec3 vC1, vC2;
    void main() {
      vec3 N = normalize(vN), e = uCam - vP; float D = length(e), px = D * uPix; vec3 V = e / D; if (dot(N, V) < 0.) N = -N;
      float rib = vU.y * 7., k = floor(rib), f = rib - k, tear = texture(uNoise, vU * vec2(1.3, 2.1) + vS.w).r; if (vA.z > 0. && tear < vA.z * .62 && f > .08) discard;
      vec3 alb = mod(k, 2.) < .5 ? vC1 : vC2; vec2 c = (vU - vec2(.56, .54)) * vec2(1.0, vS.x / vS.y); float r = length(c); alb = mix(alb, vec3(.84, .76, .58), max(1. - smoothstep(.0, .012, abs(r - .235) - .030), (1. - smoothstep(.0, .012, r - .175)) * smoothstep(.0, .012, length(c - vec2(.075, .045)) - .145)));
      alb *= .80 + .30 * texture(uNoise, vU * vec2(.6, .35) * vS.y / 9.).r + .10 * texture(uNoise, vP.yz * .9).r;
      float nl = dot(N, uSun), day = sunAt(vP, N * sign(nl), 1.); vec3 tint = alb * alb * 1.25 + alb * .25;
      vec3 col = alb * (uSunCol * max(nl, 0.) * day * .80 + uAmbSky * (.62 + .30 * N.y) + uBounce * (.30 - .20 * N.y)) + tint * uSunCol * (max(-nl, 0.) * .74 + .05) * day;
      float batten = 1. - smoothstep(.12, .27, min(f, 1. - f) * vS.x / 7.), edge = 1. - smoothstep(.008, .016, min(vU.x, 1. - vU.x)), sew = (1. - smoothstep(.0, .012, abs(fract(vU.x * 5.) - .5) * vS.y / 5. - .02)) * .35;
      col = mix(col, vec3(.16, .11, .07) * (uAmbSky + uSunCol * max(nl, 0.) * day), max(max(batten, edge), sew * smoothstep(.10, .03, px)) * (1. - smoothstep(.3, 1.6, px)));
      o = vec4(haze(col + alb * bang(vP, N), vP), 1.);
    }
  ` });
  const sailDepth = keep(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uSailA: uSails.uSailA, uAirA: uSails.uAirA, uTime: core.U.uTime }, vertexShader: 'uniform float uTime;' + SAIL_VS + 'void main() { gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(sail(position.xy, uSailA[gl_InstanceID], uAirA[gl_InstanceID]), 1.); }', fragmentShader: 'precision highp float; out vec4 o; void main() { o = vec4(1.); }' }));
  // stays: thin lines that never get thinner than a pixel
  const stayMat = shader({ side: THREE.DoubleSide, uniforms: { uW: { value: 0.1 } }, vertexShader: 'uniform float uW; in vec3 aB; in vec2 aT; out vec3 vP; void main() { vec3 a = (instanceMatrix * vec4(position, 1.)).xyz, b = (instanceMatrix * vec4(aB, 1.)).xyz, p = mix(a, b, aT.x); vec3 v = p - uCam, s = normalize(cross(b - a, v) + vec3(1e-6)); float w = max(uW, .55 * length(v) * uPix); vP = p + s * aT.y * w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: 'in vec3 vP; void main() { o = vec4(haze(vec3(.10, .085, .07) * (uAmbSky + uSunCol * .4), vP), 1.); }' });
  const stayG = (list) => { const P = [], B = [], T = [], I = []; for (const [a, b] of list) { const k = P.length / 3; for (const [t, s] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { P.push(...a); B.push(...b); T.push(t, s); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g; };

  // ---------------------------------------------------------------- the fleet as few draw calls: made when the last ship is there
  const AWAY = new THREE.Matrix4().compose(new THREE.Vector3(0, -9000, 0), new THREE.Quaternion(), new THREE.Vector3(1e-3, 1e-3, 1e-3));
  let rig = null;
  const many = (g, mat, n, where, set) => { const m = new THREE.InstancedMesh(g, mat, n); keep(m); m.frustumCulled = false; m.onBeforeRender = set; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); where(m); return m; };
  function build() {
    rig = { masts: [], stays: [], sails: [] }; const world = (m) => own.group.add(m), dark = (m) => own.shadowOf(m), D = core.shadow.caster(pack.geo.mast1).material;
    for (const name of new Set(all.map((A) => A.K.mast))) {
      const L = all.filter((A) => A.K.mast === name).flatMap((A) => A.masts.map((M) => ({ A, M }))), near = pack.geo[name], far = pack.geo[name + '_far'] || near;
      const m = many(near, plain, L.length, world, () => { const u = plain.uniforms, q = m.geometry.userData; u.uQ.value.copy(q.q); u.uUs.value = q.us; u.uRoll.value = 0; u.uHeat.value = 0.4; u.uSand.value = 0.1; u.uSeed.value = 0.2; u.uFlash.value = 0; plain.uniformsNeedUpdate = true; });
      const c = many(far, D, L.length, dark, () => { D.uniforms.uQ.value.copy(far.userData.q); D.uniformsNeedUpdate = true; }); c.instanceMatrix = m.instanceMatrix; rig.masts.push({ m, c, L, near, far });
    }
    for (const kind of new Set(all.map((A) => A.kind))) { const L = all.filter((A) => A.kind === kind); rig.stays.push({ L, m: many(L[0].lines, stayMat, L.length, world, () => { stayMat.uniforms.uW.value = kind === 'ark' ? 0.16 : kind === 'clipper' ? 0.09 : 0.05; stayMat.uniformsNeedUpdate = true; }) }); }
    rig.sails = all.flatMap((A) => A.masts.map((M) => ({ A, M }))).slice(0, MOST); rig.sail = many(sailG, sailMat, rig.sails.length, world, () => {}); rig.cast = many(sailG, sailDepth, rig.sails.length, dark, () => {}); rig.cast.instanceMatrix = rig.sail.instanceMatrix;
    rig.sails.forEach(({ A, M }, i) => { const c = CLOTH[A.n % CLOTH.length]; uSails.uCloth.value[i].set(...c[0]); uSails.uCloth2.value[i].set(...c[1]); });
  }
  function drawRig() {
    if (!rig) build(); let any = false, glass = G.gun.glass();
    for (const { m, c, L, near, far } of rig.masts) { let on = false, close = false; L.forEach(({ A, M }, i) => { on ||= A.on; close ||= A.on && (A.p.distanceTo(core.cam.position) * core.U.uPix.value < 0.17); m.setMatrixAt(i, A.on ? M.m : AWAY); }); m.visible = c.visible = on; m.geometry = close ? near : far; m.instanceMatrix.needsUpdate = true; }
    for (const { L, m } of rig.stays) { let on = false; L.forEach((A, i) => { const yes = A.on && !A.cut && core.seen(A.p, A.K.half * 1.6, glass); on ||= yes; m.setMatrixAt(i, yes ? A.root : AWAY); }); m.visible = on; m.instanceMatrix.needsUpdate = true; }
    rig.sails.forEach(({ A, M }, i) => { const K = A.K, big = A.kind === 'ark' ? 0.80 : 0.84; any ||= A.on; rig.sail.setMatrixAt(i, A.on ? M.root : AWAY); uSails.uSailA.value[i].set(K.h * M.k * big, K.w * M.k, M.drop, A.n * 0.7 + M.i * 0.23); uSails.uAirA.value[i].set(M.full, M.shake, M.tear, 0); });
    rig.sail.visible = rig.cast.visible = any; rig.sail.instanceMatrix.needsUpdate = true; sailMat.uniformsNeedUpdate = sailDepth.uniformsNeedUpdate = true;
  }

  const all = [];
  /** kind: skate, clipper or ark. n: which cloth */
  function ship(kind, n = 0) {
    const K = SIZE[kind], J = pack.js[kind], A = {
      kind, K, n, on: false, state: 'sail', s: 0, q: 0, ring: false, p: new THREE.Vector3(0, -999, 0), yaw: 0, roll: 0, pitch: 0, wy: 0, wr: 0, wp: 0, vy: 0, v: 0, vel: new THREE.Vector3(), slip: 0, want: K.speed, turn: 0, dust: 0, t: 0, root: new THREE.Matrix4(), quat: new THREE.Quaternion(), parts: [], masts: [], sunk: 0, heat: 1, seed: n * 0.31
    };
    const add = (name, local, mat = wood, extra = {}) => { const m = metals.machine(own, pack, name, mat); Object.assign(m.userData, { pos: new THREE.Vector3(), sand: 0.15, seed: n * 0.37 + A.parts.length * 0.11, local: new THREE.Matrix4(), reach: K.half * 1.1, ...extra }); if (local) m.userData.local.setPosition(...local); A.parts.push(m); return m; };
    A.hull = add(kind, null, wood);
    if (kind === 'clipper') A.rudder = add('rudder', J.rudder, wood, { reach: 8 });
    (J.masts || K.masts).forEach(([x, y, z, k = 1], i) => A.masts.push({ m: new THREE.Matrix4(), local: new THREE.Matrix4(), k, at: new THREE.Vector3(x, y, z), fall: 0, w: 0, way: 0, drop: 0, tear: 0, full: 1, shake: 0.12, boom: 0.35, down: false, root: new THREE.Matrix4(), i }));
    const lines = []; for (const M of A.masts) { const top = [M.at.x, M.at.y + K.h * M.k * 0.93, M.at.z]; for (const s of [-1, 1]) for (const dz of kind === 'skate' ? [0] : [-0.12, 0, 0.12]) lines.push([top, [s * K.wide * (kind === 'skate' ? 0.88 : 0.62), M.at.y - (kind === 'skate' ? 3.4 : 0.2), M.at.z + dz * K.half]]); }
    if (kind === 'skate') lines.push([[0, 5.7 + 18, -0.6], [0, 2.9, -8.4]], [[0, 5.7 + 18, -0.6], [0, 2.6, 7.2]]);
    else { const b = kind === 'ark' ? [0, 32.3, -90] : [0, 18.1, -41], f = A.masts[0], tp = (M, u = 0.93) => [0, M.at.y + K.h * M.k * u, M.at.z]; lines.push([tp(f), b], [tp(f, 0.6), b.map((v, i) => i === 2 ? v * 0.8 : v - 0.8)]); for (let i = 1; i < A.masts.length; i++) lines.push([tp(A.masts[i]), tp(A.masts[i - 1])]); lines.push([tp(A.masts.at(-1)), [0, kind === 'ark' ? 27 : 15, K.half * 0.94]]); }
    A.lines = all.find((B) => B.kind === kind)?.lines || stayG(lines);
    A.add = add;
    /** a point of the ship in the world */
    A.at = (v, out) => (Array.isArray(v) ? out.set(...v) : out.copy(v)).applyMatrix4(A.root);
    A.reset = (o = {}) => { Object.assign(A, { on: true, state: 'sail', s: 0, q: 0, ring: false, yaw: 0, roll: 0, pitch: 0, wy: 0, wr: 0, wp: 0, vy: 0, slip: 0, want: K.speed, turn: 0, dust: 0, t: 0, sunk: 0, heat: 1 }, o); A.v = o.v ?? A.want; for (const M of A.masts) Object.assign(M, { fall: 0, w: 0, way: 0, drop: 0, tear: 0, full: 1, shake: 0.12, down: false }); A.p.y = SALT; if (A.rudder) A.rudder.userData.gone = false; pose(A, 0); return A; };
    all.push(A);
    return A;
  }

  const W = { x: 0, z: 0, yaw: 0 }, was = new THREE.Vector3();
  /** its place on the way, its lean, its wheels, everything that hangs on it */
  function pose(A, w) {
    was.copy(A.p);
    if (A.state === 'sail') {
      A.v = damp(A.v, A.want, 0.8, w); A.s += A.v * w;
      if (A.way) A.way(A.s, W); else wayAt(A.s, A.q, A.ring, W); const y0 = A.yaw, bump = Math.sin(A.t * 7.3 + A.seed * 9) * 0.0035 + Math.sin(A.t * 4.1 + A.seed * 5) * 0.004;
      A.p.set(W.x, SALT, W.z); A.yaw = W.yaw; let turn = w > 0 ? Math.atan2(Math.sin(A.yaw - y0), Math.cos(A.yaw - y0)) / w : 0; turn = clamp(turn, -0.4, 0.4); A.turn = damp(A.turn, turn, 2, w);
      A.roll = clamp(-A.turn * A.v * 0.016 - S.wind * 0.006, -0.16, 0.16) + bump * (A.kind === 'skate' ? 3 : 1); A.pitch = Math.sin(A.t * 5.2 + A.seed * 7) * 0.004 * (A.kind === 'skate' ? 2.5 : 1);
    } else if (A.state === 'loose') {
      // nothing holds the course any more: speed, slip and lean by simple laws
      const g = A.brake ?? 5; A.v = Math.max(0, A.v - g * w); A.yaw += A.wy * w; A.slip = damp(A.slip, clamp(A.wy * 1.2, -1.2, 1.2), 1.4, w); A.wy *= Math.exp(-0.25 * w);
      const a = A.yaw - A.slip * 0.7; A.p.x -= Math.sin(a) * A.v * w; A.p.z -= Math.cos(a) * A.v * w;
      const d = Math.hypot(A.p.x - HOLE.x, A.p.z - HOLE.z), an = (Math.atan2(A.p.z - HOLE.z, A.p.x - HOLE.x) + TAU) % TAU;
      if (d < holeR(an, SALT) - A.K.half * 0.10 && !A.over) { A.over = true; A.state = 'fall'; A.vy = 0; A.wp = -0.35; A.say?.('over'); }
    }
    if (A.state === 'fall') {
      A.vy -= 9.81 * w; A.wp = Math.max(A.wp - 0.12 * w, -0.8); A.pitch += A.wp * w; A.p.y += A.vy * w; A.p.x -= Math.sin(A.yaw) * A.v * w; A.p.z -= Math.cos(A.yaw) * A.v * w; A.roll += A.wr * w;
      const d = Math.hypot(A.p.x - HOLE.x, A.p.z - HOLE.z); if (d > HOLE.r * 0.62 && A.p.y < SALT - 20) { A.v *= Math.exp(-3 * w); A.p.x += (HOLE.x - A.p.x) * 0.25 * w; A.p.z += (HOLE.z - A.p.z) * 0.25 * w; }
      if (A.p.y < HOLE.floor + 60) A.on = false;
    } else if (A.state !== 'sail') { A.wr += (A.tip ?? 0) * w; A.wr -= (A.roll - (A.rest ?? 0)) * (A.tip ? 0 : 3.2) * w; A.wr *= Math.exp(-(A.tip ? 0.1 : 1.8) * w); A.roll += A.wr * w; const most = A.most ?? 0.22; if (Math.abs(A.roll) > most) { A.roll = Math.sign(A.roll) * most; if (Math.abs(A.wr) > 0.25) A.say?.('thump'); A.wr *= -0.18; A.tip = 0; } A.pitch = damp(A.pitch, A.nose ?? 0, 2.2, w); }
    A.t += w;
    if (w > 0) A.vel.copy(A.p).sub(was).multiplyScalar(1 / w);
    A.quat.setFromEuler(E3.set(A.pitch, A.yaw, A.roll, 'YXZ'));
    // a ship that leans over turns on the wheels of that side
    V3.set(-Math.sign(A.roll) * -A.K.wide * 0.85 * (1 - Math.cos(A.roll)), Math.abs(Math.sin(A.roll)) * A.K.wide * 0.85 + (A.high && A.state === 'loose' ? A.high * (1 - Math.cos(A.roll)) / 2 + Math.max(0, -Math.sin(A.pitch)) * A.K.half * 0.8 : 0), 0).applyAxisAngle(YUP, A.yaw); A.root.compose(V4.copy(A.p).add(A.state === 'fall' ? V3.set(0, 0, 0) : V3), A.quat, ONE);
    poseParts(A, w, A.root);
    if (w > 0 && A.on && A.state !== 'fall') dust(A, w);
  }
  function poseParts(A, w, root) {
    A.root.copy(root);
    for (const m of A.parts) { const o = m.userData; m.matrix.multiplyMatrices(A.root, o.local); m.matrixWorld.copy(m.matrix); o.pos.setFromMatrixPosition(m.matrix); o.roll = m === A.hull || m === A.rudder ? (o.roll || 0) + A.v * w : 0; }
    for (const M of A.masts) {
      if (M.down) { M.w += (Math.sin(M.fall) * 1.15 + 0.10) * w * (A.kind === 'ark' ? 0.75 : 1.2); M.fall += M.w * w; const most = M.most ?? 1.42; if (M.fall > most) { if (M.w > 0.3) A.say?.('mast', M); M.fall = most; M.w *= -0.14; if (Math.abs(M.w) < 0.05) M.w = 0; } }
      M.drop = damp(M.drop, M.want || 0, M.want ? 1.6 : 4, w); M.full = damp(M.full, M.down || A.state !== 'sail' ? 0.25 : 0.75 + 0.06 * Math.abs(S.wind), 2, w); M.shake = damp(M.shake, M.down || A.state !== 'sail' ? 1 : 0.12, 3, w);
      if (M.fall) { Q1.setFromAxisAngle(V3.set(Math.cos(M.way), 0, Math.sin(M.way)), M.fall); M.local.compose(M.at, Q1, V4.setScalar(M.k)); } else M.local.compose(M.at, Q1.identity(), V4.setScalar(M.k));
      M.m.multiplyMatrices(A.root, M.local);
      const side = S.wind < 0 ? -1 : 1; M.root.copy(M.m).multiply(M1.compose(V3.set(0, A.K.h * (A.kind === 'ark' ? 0.13 : 0.11), 0), Q2.setFromAxisAngle(YUP, side * (M.boom + (M.down ? Math.sin(A.t * 3 + M.i) * 0.1 : 0))), V4.set(side / M.k, 1 / M.k, 1 / M.k)));
    }
  }
  /** everything that hangs on a ship whose place somebody else has set */
  function hang(A, w) { const s = A.state; A.state = 'end'; const p = A.p.clone(), q = [A.roll, A.pitch, A.yaw, A.v], root = A.root.clone(), v = A.vel.clone(); A.v = 0; A.wr = A.wp = A.wy = 0; poseParts(A, w, root); A.p.copy(p); [A.roll, A.pitch, A.yaw, A.v] = q; A.vel.copy(v); A.state = s; }
  /** a long white plume, and grains that jump from the wheels */
  const WHITE = [0.60, 0.555, 0.55];
  function dust(A, w) {
    if (A.v < 3) return; const big = A.kind === 'ark' ? 2.4 : A.kind === 'clipper' ? 1.35 : 0.8, hard = A.state === 'loose' ? 2.6 : 1;
    A.dust -= w * (A.v / A.K.speed) * hard; if (A.dust > 0) return; A.dust = A.kind === 'skate' ? 0.16 : 0.11;
    const s = R() < 0.5 ? -1 : 1, back = A.state === 'loose' ? R() * 2 - 1 : 0.55 + R() * 0.45; A.at(V3.set(s * A.K.wide * 0.9, 0.5, A.K.half * back), V4); const vx = A.vel.x * 0.30, vz = A.vel.z * 0.30;
    fx.blow(V4.x, SALT + 1, V4.z, vx + S.wind * 0.5 + (R() - 0.5) * 2, 1.6 + R() * 2.4 * hard, vz + (R() - 0.5) * 2, 1.8 * big, 5.2 * big, 3.0 + R() * 1.6, WHITE, { heat: -0.7, alpha: 0.56, drag: 0.7, rise: 0.4 });
    if (hard > 1 || R() < 0.4) for (let i = 0; i < 3 * hard; i++) fx.spark(V4.x + (R() - 0.5) * 3, SALT + 0.6, V4.z + (R() - 0.5) * 3, vx + (R() - 0.5) * 9, 3 + R() * 7 * hard, vz + (R() - 0.5) * 9, 0.5 + R() * 0.7, 0.06 * big, 2);
  }

  // ================================================================ what can happen to it
  const fell = (A, M, way, late = 0) => { M.down = true; M.way = way; M.w = -late; M.want = 0.35; M.tear = 0.35 + R() * 0.3; };
  /** the shoe of the main mast is gone: it comes down over the bow and takes the wind out of the ship */
  /** how: 'bow' over the bow, 'domino' one after the other towards the stern, 'side' over the side, and the ship leans after it */
  function breakMast(A, i = 1, how = 'bow', to = 1) {
    if (how !== 'bow') {
      Object.assign(A, { state: 'loose', brake: how === 'side' ? 5 : 7, wy: (R() - 0.5) * 0.12 - (how === 'side' ? to * 0.10 : 0), nose: how === 'side' ? 0 : 0.03, rest: how === 'side' ? to * 0.2 : 0, cut: true, heat: 0.15 });
      if (how === 'side') { A.tip = to * 0.45; A.most = 1.05; }
      A.masts.forEach((M, k) => { const n = Math.abs(k - i); fell(A, M, how === 'side' ? to * -Math.PI / 2 + (R() - 0.5) * 0.4 : (R() - 0.5) * 0.4, n * (how === 'side' ? 0.12 : 0.42)); M.want = 0.6 + R() * 0.3; });
      return;
    }
    A.state = 'loose'; A.brake = 6.5; A.wy = (R() - 0.5) * 0.12; A.nose = -0.045; A.rest = (R() - 0.5) * 0.12; A.cut = true; fell(A, A.masts[i], Math.PI + (R() - 0.5) * 0.5); A.masts.forEach((M, k) => { if (k !== i) { M.want = 0.75 + R() * 0.2; if (k < i) fell(A, M, Math.PI + (R() - 0.5) * 0.7, 0.5); } }); A.heat = 0.15; }
  /** nobody steers any more. way: -1 to the left as it looks, 1 to the right */
  function breakRudder(A, way) { A.state = 'loose'; A.brake = 3.0; A.wy = -way * (A.kind === 'skate' ? 1.0 : 0.34); A.tip = way * (A.kind === 'skate' ? 1.4 : 0.20); A.most = A.kind === 'skate' ? 1.25 : 1.28; A.heat = 0.15; if (A.rudder) A.rudder.userData.gone = true; for (const M of A.masts) M.want = 0.2; }
  /** something heavy has run into it, or it into something */
  function wreck(A, way = 1) { if (A.state === 'fall') return; A.state = 'loose'; A.brake = 11; A.wy += way * 0.25; A.tip = way * 0.35; A.most = 1.1 + R() * 0.2; A.cut = true; A.masts.forEach((M, k) => fell(A, M, (R() - 0.5) * 2 + Math.PI, k * 0.25)); A.heat = 0.1; }

  return {
    ship, all, breakMast, breakRudder, wreck, pose, hang, materials: { wood, plain, uKit },
    step(w) { for (const A of all) if (A.on) pose(A, w); },
    /** which ships touch: calls back once for each pair */
    meet(cb) { for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (!a.on || !b.on || a.kind === 'skate' && b.kind === 'skate' || a.met === b || a.state === 'fall' || b.state === 'fall') continue; if (a.p.distanceTo(b.p) < (a.K.half + b.K.half) * 0.62 && (a.state === 'loose' && a.v > 3 || b.state === 'loose' && b.v > 3)) { a.met = b; cb(a, b); } } },
    look(visible) {
      for (const A of all) {
        for (const m of A.parts) { m.userData.heat = A.heat; visible(m, A.on && !m.userData.gone, m.userData.reach, A.kind === 'ark' ? 0.24 : 0.17); }
      }
      drawRig();
    },
    reset() { for (const A of all) { A.on = false; A.met = null; A.over = A.hitBy = false; A.shove = 0; A.brake = A.nose = A.rest = A.most = A.high = undefined; A.tip = 0; A.cut = false; for (const M of A.masts) M.want = 0; for (const m of A.parts) m.userData.gone = false; } }
  };
}
