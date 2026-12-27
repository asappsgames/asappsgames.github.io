// The kraken of c16: arms made of links along a curve, what they carry, and the head with its glass belly. Only how it looks and moves; what each arm is up to is in mission-kraken.js.
// An arm is a curve with four points (tip, back, up, base). The base stands on the floor of the lake, so nobody sees where it ends. u runs from 0 (tip) to 1 (base); the joint with the lamp sits at `u`.
// Models: valley/kraken.bin (dev/canyon-sniper/valley/make_kraken.py). link and elbow point along +y towards the tip and show +z to the rifle.
import * as THREE from 'three';
import { TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { WATERY } from './dam-machines.js';
import { FULL } from './valley-lake.js';

const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ONE = vec(1, 1, 1), XAX = vec(1, 0, 0), ZAX = vec(0, 0, 1);
const HS = 2.3, HAT_ = 2.0, KIT = { 0: ['#4a4d58', 0.9, 0.42], 2: ['#63408c', 0.3, 0.34], 10: ['#34205a', 0.2, 0.36], 11: ['#a98ac4', 0.1, 0.38], 15: ['#7df3ff', 0, 0.1] }, N = 44;

export function createKraken(G, own, pack) {
  const { core, metals, fx, R, S, play, place } = G, { lake, built } = place, J = pack.js, V = vec(), V2 = vec(), V3 = vec(), T = vec(), X = vec(), Z = vec(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), E = new THREE.Euler(), EYE = G.gun.EP;
  own.pack(pack);
  // it brings its own light: the blue hour is too dark for something violet. Cold from the front, amber from the lamps below it (as many as still burn)
  const lit = { uAmbSky: { value: vec() }, uBounce: { value: vec() }, uSunCol: { value: vec(0.62, 0.55, 1.05) } }, mat = metals.metal(own, {}, { uKit: metals.kitWith(KIT), ...lit }), arms = [], all = [], later = (p) => G.later(p) * 0.4;
  // against the evening sky it has an edge of light: rose from the west behind it, blue from above. Stronger far away, where an arm is only a dark ribbon
  { const end = 'o = vec4(haze(col, vP), 1.);', fs = mat.fragmentShader, i = fs.lastIndexOf(end); mat.fragmentShader = fs.slice(0, i) + 'float edge_ = pow(1. - max(dot(N, V), 0.), 3.5) * smoothstep(-.7, .3, N.y + .4); col += mix(vec3(.24, .42, 1.15), vec3(1.55, .52, .62), smoothstep(.55, -.35, N.y)) * edge_ * uBounce.r * mix(.45, 1.6, smoothstep(110., 420., D)); ' + fs.slice(i); }
  const part = (name, reach = 4, mirrored = true) => { const m = metals.machine(own, pack, name, mat); Object.assign(m.userData, { pos: vec(), sand: 0, seed: R(), reach, on: false }); m.userData.mirror = mirrored; m.userData.caster.removeFromParent(); all.push(m); return m; };      // no shadows: the blue hour has none
  const set = (m, p, q, s = 1) => { metals.put(m, p, q, s); m.userData.pos.copy(p); m.userData.on = true; };

  // ================================================================ links, all arms together
  const crowd = (name, cap) => {
    const g = pack.geo[name], m = new THREE.InstancedMesh(g, mat, cap); own.keep(m); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.userData.mirror = true;
    m.onBeforeRender = () => { const u = mat.uniforms; u.uQ.value.copy(m.geometry.userData.q); u.uUs.value = m.geometry.userData.us; u.uSand.value = 0; u.uHeat.value = kr.cold; u.uFlash.value = 0; u.uRoll.value = 0; mat.uniformsNeedUpdate = true; };
    return own.add(m);
  };
  const NEAR = core.tier.mirror > 0 ? 110 : 46, near = crowd('link', NEAR), far = crowd('link_far', 420), swap = { m: near, g: pack.geo.link_far }; lake.swap.push(swap);
  let nNear = 0, nFar = 0;
  /** one more link at p, its axis along t, z towards the rifle, s = radius */
  function link(p, t, s, fine) {
    const w = (fine || s > 0.030 * V2.copy(p).sub(core.cam.position).length()) && nNear < NEAR ? near : far, i = w === near ? nNear++ : nFar < 420 ? nFar++ : -1; if (i < 0) return;
    Z.copy(EYE).sub(p); X.crossVectors(t, Z).normalize(); Z.crossVectors(X, t);
    const a = w.instanceMatrix.array, o = i * 16;
    a[o] = X.x * s; a[o + 1] = X.y * s; a[o + 2] = X.z * s; a[o + 4] = t.x * s; a[o + 5] = t.y * s; a[o + 6] = t.z * s; a[o + 8] = Z.x * s; a[o + 9] = Z.y * s; a[o + 10] = Z.z * s; a[o + 12] = p.x; a[o + 13] = p.y; a[o + 14] = p.z; a[o + 15] = 1; a[o + 3] = a[o + 7] = a[o + 11] = 0;
  }

  // ================================================================ arms
  /** o: base [x, z], u (joint), thick (radius at the water), thin (at the tip), sway */
  function arm(o = {}) {
    const a = { base: vec(), tip: vec(), back: vec(), up: 58, u: 0.7, thick: 3.9, thin: 1.2, lens: 3.1, knob: 1, wet: 0, sway: 1.5, waves: 1.1, pace: 0.9, ph: R() * TAU, twist: null, e: 0, on: false, way: '', t: 0, wild: 0, fell: 0, side: 1, heat: 1, beads: null, cut: false, hidden: false, joint: vec(), eye: vec(), jt: vec(0, 1, 0), pts: new Float32Array((N + 1) * 3), len: new Float32Array(N + 1), drop: 0, dv: 0, ...o }; a.sway0 = a.sway;
    a.elbow = part('elbow', 12); a.lamp = part('lens', 5); a.end = part('tip', 12, false); arms.push(a);
    return a;
  }
  const bez = (a, u, out) => {
    // e: how far it is out of the water. Under way it is rolled in, and unrolls
    const k = sstep(0.25, 1, a.e), v = 1 - u, y0 = FULL - 26, m = a.up / 58, c0 = v * v * v, c1 = 3 * v * v * u, c2 = 3 * v * u * u, c3 = u * u * u, b = a.base, cx = b.x + 5 * m * a.side, cy = FULL + a.up * 0.42;
    const tx = lerp(cx, a.tip.x, k), ty = lerp(cy - 9 * m, a.tip.y, k), tz = lerp(b.z + 6 * m, a.tip.z, k), bx = lerp(cx + 7 * m * a.side, a.tip.x + a.back.x, k), by = lerp(cy + 12 * m, a.tip.y + a.back.y, k), bz = lerp(b.z + 2, a.tip.z + a.back.z, k);
    out.set(c0 * tx + c1 * bx + c2 * b.x + c3 * b.x, c0 * ty + c1 * by + c2 * (FULL + a.up) + c3 * y0 - (1 - sstep(0, 0.8, a.e)) * (a.up * 0.95 + 12), c0 * tz + c1 * bz + c2 * (b.z - 8 * m) + c3 * b.z);
    return out;
  };
  /** the curve T seconds of the world from now, all its points */
  function curve(a) {
    const P = a.pts, w = S.w; let L = 0;
    for (let i = 0; i <= N; i++) {
      const u = i / N; bez(a, u, V); const env = 4 * u * (1 - u), f = a.pace * (1 + 4 * a.wild), g = a.sway * (1 + 5 * a.wild) * env;
      V.x += Math.sin(u * a.waves * TAU + w * f + a.ph) * g; V.z += Math.cos(u * a.waves * TAU * 0.8 + w * f * 0.83 + a.ph) * g * 0.7; V.y += Math.sin(u * 9 + w * f * 0.7) * g * 0.16;
      if (a.wild > 0.01) { const k = a.wild * (1 - u) ** 1.5; const m = a.up / 58; V.x += Math.sin(w * 7.1 + u * 7) * 17 * k * m; V.y += Math.sin(w * 5.7 + u * 6 + 1) * 9 * k * m; V.z += Math.cos(w * 6.5 + u * 5) * 12 * k * m; }
      if (a.twist) { const h = a.twist, q = u * h.turns * TAU + h.at, r = h.r * Math.min(1, 5 * u) * sstep(1.0, 0.7, u) + h.r * 0.25; V.x += Math.cos(q) * r; V.z += Math.sin(q) * r; }
      if (a.drop) V.y -= a.drop;
      if (a.fell > 0) { V2.set(a.base.x, FULL - 6, a.base.z); V.sub(V2).applyAxisAngle(ZAX, -a.fell * a.side).add(V2); }
      const o = i * 3; if (i) L += Math.hypot(V.x - P[o - 3], V.y - P[o - 2], V.z - P[o - 1]); P[o] = V.x; P[o + 1] = V.y; P[o + 2] = V.z; a.len[i] = L;
    }
    // the joint
    const k = a.u * N, i = Math.min(N - 1, k | 0); a.s = lerp(a.len[i], a.len[i + 1], k - i); at(a, a.s, a.joint, a.jt);
  }
  /** place and direction (towards the tip) at s metres from the tip */
  function at(a, s, p, t) {
    let i = 0; while (i < N - 1 && a.len[i + 1] < s) i++;
    const P = a.pts, k = clamp((s - a.len[i]) / Math.max(1e-4, a.len[i + 1] - a.len[i]), -0.2, 1.2), o = i * 3; p.set(lerp(P[o], P[o + 3], k), lerp(P[o + 1], P[o + 4], k), lerp(P[o + 2], P[o + 5], k)); t.set(P[o] - P[o + 3], P[o + 1] - P[o + 4], P[o + 2] - P[o + 5]).normalize();
    return p;
  }
  const radius = (a, s) => lerp(a.thin, a.thick, Math.min(1, s / (1.1 * a.up)) ** 0.75);
  const facing = (t, p, out) => { Z.copy(EYE).sub(p); X.crossVectors(t, Z).normalize(); Z.crossVectors(X, t); M4.makeBasis(X, t, Z); return out.setFromRotationMatrix(M4); };
  function draw(a, fine) {
    a.elbow.userData.on = a.lamp.userData.on = a.end.userData.on = false;
    if (!a.on) return;
    curve(a);
    const deep = lake.level - 15, re = radius(a, a.s) * 1.18 * a.knob, each = (s0, up) => { let s = s0; for (let i = 0; i < 70; i++) { const r = radius(a, s), d = 1.10 * r; s += up ? -0.18 * r : d; if (up ? s < 0.75 * a.thin : s > a.len[N]) break; at(a, s, V3, T); if (!up && V3.y < deep) break; if (V3.y > deep) link(V3, T, r, fine); if (up) s -= d - 0.18 * r; } return s; };
    each(a.s + (a.bare ? 0 : 0.55) * re, false);
    if (!a.cut) { each(a.s - (a.bare ? 0 : 0.75) * re, true); at(a, Math.min(a.s, 1.15 * a.thin), V3, T); set(a.end, V3, facing(T, V3, Q), a.thin * 1.05); a.end.userData.heat = kr.cold; }
    if (a.joint.y > deep && !a.bare) { facing(a.jt, a.joint, Q); set(a.elbow, a.joint, Q, re); a.elbow.userData.heat = 0; a.eye.set(0, 0, 1).applyQuaternion(Q).multiplyScalar(re * 1.36).add(a.joint); set(a.lamp, a.eye, Q, a.lens); a.lamp.userData.heat = a.heat; }
  }
  /** from the joint to the tip the links let go of each other */
  function burst(a) {
    curve(a); a.beads = []; a.cut = true; place.voice.say('valley-beads', { volume: 0.8, delay: later(a.joint), pan: G.pan(a.joint) });
    for (let s = a.s - 1.2 * radius(a, a.s), i = 0; s > 0 && i < 44; i++) { const r = radius(a, s); at(a, s, V3, T); a.beads.push({ p: V3.clone(), t: T.clone(), ax: vec(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), v: vec((R() - 0.5) * 7, 1 + R() * 6, (R() - 0.5) * 7), w: 2 + R() * 6, r, wait: i * 0.045, wet: 0 }); s -= 1.1 * r; }
  }
  function beadStep(a, w) {
    let live = 0;
    for (const b of a.beads) {
      if (b.gone) continue; live++;
      if ((b.wait -= w) > 0) continue;
      if (!b.wet) { b.v.y -= 9.81 * w; b.p.addScaledVector(b.v, w); b.t.applyAxisAngle(b.ax, b.w * w); if (b.p.y < lake.level) { b.wet = 0.01; b.v.multiplyScalar(0.15); if (R() < 0.45) { place.splash(V.copy(b.p), 0.5 + b.r * 0.35); } } }
      else { b.wet += w; b.p.addScaledVector(b.v, w); b.p.y -= 3.2 * w; b.t.applyAxisAngle(b.ax, 0.6 * w); if (b.wet > 5) b.gone = true; }
    }
    if (!live) a.beads = null;
  }
  /** the joint is through. way: pearls (falls apart into its links), whip (lashes about, then goes under), tree (falls over as a whole), candle (straightens up with fright, stands stiff, and drops into the lake) */
  function kill(a, way, side = 1) {
    a.way = way; a.t = 0; a.heat = 0; a.side = side; if (way === 'pearls') burst(a); else if (way === 'tree') a.fv = 0.02; else if (way === 'candle') { a.twist = null; a.drop = 0; a.dv = 0; }
  }
  function step(a, w) {
    if (a.beads) beadStep(a, w);
    if (!a.on || !a.way) return;
    a.t += w; const was = a.t - w;
    if (a.way === 'pearls') { a.wild = damp(a.wild, 0.12, 4, w); a.e = Math.max(0, a.e - w * 0.34); }
    else if (a.way === 'whip') { a.wild = a.t < 1.9 ? damp(a.wild, 0.75, 7, w) : damp(a.wild, 0.2, 2, w); if (R() < w * 60 && a.t < 2.6) { fx.spark(a.joint.x, a.joint.y, a.joint.z, (R() - 0.5) * 26, 4 + R() * 16, (R() - 0.5) * 26, 0.7, 0.07); fx.blow(a.joint.x, a.joint.y, a.joint.z, (R() - 0.5) * 9, 5, (R() - 0.5) * 9, 1.0, 3, 1.2, [0.07, 0.05, 0.10], { alpha: 0.7, fall: 4 }); } if (a.t > 1.7) a.e = Math.max(0, a.e - w * 0.36); for (const t of [0.5, 1.1, 1.8]) if (was < t && a.t >= t) { V.set(a.pts[0], lake.level, a.pts[2]); place.splash(V, 2.2); play('wave', { volume: 0.4, rate: 1.4, delay: later(V), pan: G.pan(V) }); } }
    else if (a.way === 'candle') {
      const m = a.up / 58, k = 1 - Math.exp(-7 * w); V.set(a.base.x + 5 * m * a.side, FULL + a.up * 1.75, a.base.z + 4 * m); a.tip.lerp(V, k); a.back.lerp(V.set(0, -a.up * 0.45, 0), k); a.sway = damp(a.sway, 0.12, 6, w); a.wild = a.t < 1.25 ? 0.035 * sstep(0.3, 0.6, a.t) : 0;
      if (a.t > 1.25) { a.dv += 62 * w; a.drop += a.dv * w; if (R() < w * 60) fx.blow(a.base.x + (R() - 0.5) * 12 * m, lake.level + 1, a.base.z + 4 + R() * 6, (R() - 0.5) * 9, 8 + R() * 14, (R() - 0.5) * 9, 1.6, 5, 1.4, WATERY, { alpha: 0.6, fall: 9 }); }
      if (a.drop > a.up * 1.9) { V.set(a.base.x, lake.level, a.base.z + 3); a.on = false; a.sway = a.sway0; place.splash(V, 5); lake.ring(V.x, V.z, 2.2); G.kick(3.5, 1); play('wave', { volume: 0.9, rate: 0.9, delay: later(V), pan: G.pan(V) }); play('burst', { volume: 0.4, rate: 0.6, delay: later(V), pan: G.pan(V) }); }
    }
    else if (a.way === 'tree') {
      if (a.fell < 1.46) { a.fv += (0.12 + Math.sin(Math.min(a.fell, 1.5)) * 1.5) * w; a.fell = Math.min(1.47, a.fell + a.fv * w); if (a.fell >= 1.46) { for (let i = 0; i < 6; i++) { at(a, i / 6 * a.s + 2, V3, T); place.splash(V.copy(V3).setY(lake.level), 2.4); } G.kick(3.5, 2); play('wave', { volume: 1, rate: 0.8, delay: later(a.joint), pan: G.pan(a.joint) }); play('crash', { volume: 0.5, rate: 0.8, delay: later(a.joint) }); } }
      else a.e = Math.max(0, a.e - w * 0.25);
    }
    if (a.e <= 0 && !a.beads) a.on = false;
  }

  // ================================================================ things that arms carry, chains, boats
  const lamp = part('lamp', 8), saw = part('saw', 9), clamp_ = part('clamp', 5), boats = [part('boat', 6), part('boat', 6), part('boat', 6)], chain = crowd('chain', 60), chainAt = { on: false, a: vec(), b: vec(), slack: 0 };
  function chainStep() {
    chain.count = 0; if (!chainAt.on) return;
    const n = 46, A = chain.instanceMatrix.array, d = V.copy(chainAt.b).sub(chainAt.a), L = d.length(); T.copy(d).normalize();
    for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, sag = Math.sin(k * Math.PI) * chainAt.slack; V3.lerpVectors(chainAt.a, chainAt.b, k); V3.y -= sag; X.set(T.z, 0, -T.x).normalize(); Z.crossVectors(X, T); if (i & 1) { V2.copy(X); X.copy(Z); Z.copy(V2).negate(); } const s = L / n * 0.95, o = i * 16; A[o] = X.x * s; A[o + 1] = X.y * s; A[o + 2] = X.z * s; A[o + 4] = T.x * s * 1.15; A[o + 5] = T.y * s * 1.15; A[o + 6] = T.z * s * 1.15; A[o + 8] = Z.x * s; A[o + 9] = Z.y * s; A[o + 10] = Z.z * s; A[o + 12] = V3.x; A[o + 13] = V3.y; A[o + 14] = V3.z; A[o + 15] = 1; }
    chain.count = n; chain.instanceMatrix.needsUpdate = true;
  }

  // ================================================================ the head. y = 0 is where it floats; the belly of glass goes down to -9.5
  // HS: how much bigger than its model
  const BIG = vec(HS, HS, HS), head = { size: HS, heart: 1.5, on: false, st: 'off', t: 0, p: vec(), q: new THREE.Quaternion(), root: new THREE.Matrix4(), yaw: 0, lean: 0, roll: 0, open: 0, want: 0, eyes: 1, glow: 1, out: 0, hearts: [0, 1, 2].map((i) => ({ i, off: false, p: vec(), m: part('heart', 4, false), ph: i * TAU / 3 })), petals: [0, 1, 2, 3, 4, 5].map(() => part('petal', 7, false)), skull: part('skull', 32) };
  const uFlare = { value: new THREE.Vector4(0, 0, 0, 1) }, uHeart = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uQ = { value: pack.geo.mantle.userData.q };
  const glass = new THREE.Mesh(pack.geo.mantle, own.shader({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uQ, uFlare, uHeart }, vertexShader: 'uniform vec4 uQ; in vec4 aN; out vec3 vP, vN; void main() { vec4 w = modelMatrix * vec4(position * uQ.w + uQ.xyz, 1.); vP = w.xyz; vN = mat3(modelMatrix) * aN.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: /* glsl */`
    uniform vec4 uFlare, uHeart[3]; in vec3 vP, vN;
    void main() {
      vec3 V = normalize(uCam - vP), n = normalize(vN); if (dot(n, V) < 0.) n = -n; float F = .05 + .95 * pow(1. - max(dot(n, V), 0.), 4.), a = texture(uNoise, vP.xy / 9. + uTime * .02).r, b = texture(uNoise, vP.zy / 5. - uTime * .03).g;
      vec3 r = reflect(-V, n), c = skyGrad(vec3(r.x, abs(r.y), r.z)) * F, murk = vec3(.05, .16, .22) * (.5 + a) * uAmbSky * 2.; float k = .20 + .16 * b;
      for (int i = 0; i < 3; i++) { vec3 d = uHeart[i].xyz - vP; vec3 e = normalize(-V); float l = length(d - e * dot(d, e)); c += vec3(1.6, .42, .10) * uHeart[i].w * exp(-l * l / 26.) * .55; }
      c += uFlare.rgb * (.3 + .7 * a); o = vec4(haze((c + murk * k) / max(k + F * .6, .05), vP), clamp(k + F * .6 + dot(uFlare.rgb, vec3(.2)), 0., 1.));
    }`
  }));
  glass.frustumCulled = glass.matrixAutoUpdate = glass.matrixWorldAutoUpdate = false; glass.renderOrder = 6; glass.visible = false; own.add(glass, 6);
  // on its head it wears the tower of the town hall
  const HAT = built.info.hat, hat = built.parts.hat, hatHome = { p: vec(...HAT.slice(0, 3)), q: new THREE.Quaternion().setFromAxisAngle(YUP, HAT[3] * Math.PI / 180) }, hatAt = { mode: 'home', p: vec(), q: new THREE.Quaternion(), v: vec(), w: 0, t: 0, s: 1, fly: null }, HATS = vec();
  /** through the air to the head or home again. there: 'worn' or 'home' */
  hatAt.throw = (there, secs = 1.9, done) => { hatAt.fly = { p: hatAt.p.clone(), q: hatAt.q.clone(), s: hatAt.s, k: 0, secs, there, done }; };
  const worn = (p, q) => { p.set(0.8, 27.2 + 0.15 * Math.sin(S.w * 1.7), 0.5).applyMatrix4(head.root); q.copy(head.q).multiply(Q.setFromEuler(E.set(-0.10, 0.12, -0.17 + 0.05 * Math.sin(S.w * 1.3)))); };
  function hatStep(w) {
    hatAt.t += w;
    const f = hatAt.fly;
    if (f) {
      f.k = Math.min(1, f.k + w / f.secs); const k = f.k; if (f.there === 'worn') worn(V3, Q2); else { V3.copy(hatHome.p); Q2.copy(hatHome.q); }
      hatAt.p.copy(f.p).lerp(V3, k); hatAt.p.y += 4 * 32 * k * (1 - k); hatAt.q.copy(f.q).slerp(Q2, k).multiply(Q.setFromAxisAngle(ZAX, Math.sin(k * Math.PI) * 5.2 * (1 - k))); hatAt.s = lerp(f.s, f.there === 'worn' ? HAT_ : 1, k);
      if (R() < w * 60 * (1 - k)) fx.blow(hatAt.p.x, hatAt.p.y - 4, hatAt.p.z, (R() - 0.5) * 3, -6, (R() - 0.5) * 3, 1, 3, 1, WATERY, { alpha: 0.6, fall: 9 }); if (k >= 1) { hatAt.mode = f.there; hatAt.fly = null; f.done?.(); }
    } else if (hatAt.mode === 'home') { hatAt.p.copy(hatHome.p); hatAt.q.copy(hatHome.q); hatAt.s = 1; }
    else if (hatAt.mode === 'worn') { worn(hatAt.p, hatAt.q); hatAt.s = HAT_; }
    else if (hatAt.mode === 'swims') { hatAt.p.addScaledVector(hatAt.v, w); hatAt.v.multiplyScalar(Math.exp(-0.8 * w)); hatAt.p.y = damp(hatAt.p.y, lake.at(hatAt.p.x, hatAt.p.z) - 3.4, 3, w); hatAt.w += w * 1.4; hatAt.q.setFromEuler(E.set(0.10 * Math.sin(S.w * 1.9), hatAt.w, 0.13 * Math.sin(S.w * 1.5), 'YXZ')); }
    if (hatAt.mode !== hatAt.was || hatAt.mode !== 'home' || hatAt.fly) { built.move(hat, hatAt.p, hatAt.q, HATS.setScalar(hatAt.s)); hatAt.was = hatAt.mode; }
  }
  function headStep(w) {
    const h = head; if (!h.on) return; h.t += w; h.open = damp(h.open, h.want, h.want > h.open ? 2.2 : 5, w);
    h.q.setFromEuler(E.set(h.lean + 0.02 * Math.sin(S.w * 0.8), h.yaw + 0.05 * Math.sin(S.w * 0.37), h.roll + 0.022 * Math.sin(S.w * 0.63 + 1), 'YXZ')); h.root.compose(h.p, h.q, BIG);
    for (const o of h.hearts) { const t = S.w * 0.20 + o.ph; o.p.set((o.i - 1) * 6.4 + 3.6 * Math.sin(t), 3.0 + 2.2 * Math.sin(t * 1.7 + o.ph), 10.5 + 1.6 * Math.cos(t * 2 + o.i)).applyMatrix4(h.root); }
  }
  function headDraw() {
    const h = head; glass.visible = h.on; if (!h.on) { for (const m of [h.skull, ...h.petals, ...h.hearts.map((o) => o.m)]) m.userData.on = false; return; }
    set(h.skull, h.p, h.q, HS); h.skull.userData.heat = h.eyes; glass.matrix.copy(h.root); glass.matrixWorld.copy(h.root); uFlare.value.set(0.9 * h.out, 0.35 * h.out, 0.08 * h.out, 1);
    h.petals.forEach((m, i) => { const a = (-100 + i * 33.3 + 16.6 - 0) * Math.PI / 180, r = 18.3, k = h.open * (2.0 + 0.25 * Math.sin(i * 2.4)) + 0.02 * Math.sin(S.w * 3 + i); V.set(Math.sin(a) * r, -5.4, Math.cos(a) * r - 0.4).applyMatrix4(h.root); Q.copy(h.q).multiply(Q2.setFromAxisAngle(YUP, a)).multiply(Q2.setFromAxisAngle(XAX, k)); set(m, V, Q, HS); });
    h.hearts.forEach((o, i) => { o.m.userData.on = false; if (!o.off) { set(o.m, o.p, Q.copy(h.q).multiply(Q2.setFromAxisAngle(YUP, S.w * 0.8 + o.ph)), h.heart * (1 + 0.10 * Math.max(0, Math.sin(S.w * 5.5 + i)) ** 4)); o.m.userData.heat = (0.45 + 0.9 * h.open) * h.glow; } uHeart.value[i].set(o.p.x, o.p.y, o.p.z, o.off ? 0 : (0.35 + 0.8 * h.open) * h.glow); });
  }

  /** an arm that has just come out of the lake: water runs off all of it, thick at first, then in drops */
  function run(a, w) { a.wet = Math.max(0, a.wet - w * 0.16); if (a.wet <= 0 || !a.on || a.e < 0.15) return; const m = a.up / 58, n = w * 34 * a.wet * core.tier.many; for (let i = R() < n % 1 ? Math.ceil(n) : Math.floor(n); i > 0; i--) { const s = R() ** 0.8 * a.s * 1.3; at(a, s, V3, T); if (V3.y < lake.level + 2) continue; const r = radius(a, s); fx.blow(V3.x + (R() - 0.5) * r * 1.6, V3.y - r * 0.6, V3.z + r * 0.5, (R() - 0.5) * 1.5, -4 - 3 * R(), (R() - 0.5) * 1.5, 0.5 * m, 1.7 * m, 1.1 + 0.5 * R(), WATERY, { alpha: 0.42 * Math.min(1, a.wet * 2), fall: 9, drag: 0.25 }); } }
  /** water runs off everything that has just come up */
  function drips(p, k, w) { if (R() < w * 24 * k * core.tier.many) fx.blow(p.x + (R() - 0.5) * 4, p.y - R() * 5, p.z + (R() - 0.5) * 4, 0, -5, 0, 0.5, 2.6, 0.9, WATERY, { alpha: 0.4, fall: 9, drag: 0.4 }); }
  const kr = {
    arms, arm, at, curve, kill, run, radius, lamp, saw, clamp: clamp_, boats, chain: chainAt, head, hat: hatAt, hatHome, part, set, facing, drips, info: J, cold: 0.8, mat,
    step(w) { for (const a of arms) { step(a, w); run(a, w); } headStep(w); hatStep(w); for (const a of arms) if (a.on && a.e > 0.1 && a.e < 0.97 && !a.way) drips(V.set(a.pts[0], a.pts[1], a.pts[2]), 1, w); },
    /** how many lamps burn below it; how much light it gets at all (0: a black shape) */
    lamps: 1, lit: 1,
    look(visible) {
      lit.uAmbSky.value.copy(core.U.uAmbSky.value).multiplyScalar(2.1 * kr.lit); lit.uBounce.value.set(1.5, 0.72, 0.22).multiplyScalar((0.25 + 0.95 * clamp(kr.lamps, 0, 1)) * kr.lit); lit.uSunCol.value.set(0.62, 0.55, 1.05).multiplyScalar(kr.lit);
      const fine = G.gun.glass() || S.cam === 'film' || S.cam === 'flight'; nNear = nFar = 0;
      for (const a of arms) { draw(a, fine && core.seen(a.joint, 26, G.gun.glass())); if (a.beads) for (const b of a.beads) if (!b.gone) link(b.p, b.t, b.r, fine); }
      near.count = nNear; far.count = nFar; near.visible = nNear > 0; far.visible = nFar > 0; near.instanceMatrix.needsUpdate = far.instanceMatrix.needsUpdate = true;
      headDraw(); chainStep(); chain.visible = chain.count > 0;
      for (const m of all) visible(m, m.userData.on, m.userData.reach, 0.10);
    },
    dispose() { lake.swap.splice(lake.swap.indexOf(swap) >>> 0, 1); },
    reset() { for (const a of arms) Object.assign(a, { sway: a.sway0, drop: 0, dv: 0, on: false, e: 0, wet: 0, way: '', wild: 0, fell: 0, fv: 0, beads: null, cut: false, heat: 1, twist: null }); for (const m of all) m.userData.on = false; Object.assign(head, { on: false, st: 'off', t: 0, open: 0, want: 0, eyes: 1, glow: 1, out: 0, lean: 0, roll: 0 }); for (const o of head.hearts) o.off = false; chainAt.on = false; chainAt.slack = 0; hatAt.mode = 'home'; hatAt.fly = null; hatAt.was = ''; hatStep(0); kr.cold = 0.8; },
  };
  return kr;
}
