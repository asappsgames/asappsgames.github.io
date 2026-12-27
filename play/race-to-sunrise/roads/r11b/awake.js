// The cat, awake. A body with bones (awake.py): every corner and every tuft of fur follows one bone and, near a joint, its parent. The pose is made of places: hips, chest, head and four paws; legs reach for their places, and stretch when they are too far.
//   she watches   north of the bend, crouched; head and eyes follow the car from far, two green lights in the rain
//   she plays     one paw after the other comes down outside the bend, straight ahead of us and never on the road; both are bound to the metre of the car
//   she leaps     over road and car, in two bounds, the second one far ahead and right across the picture; then she sits down and washes herself. This goes by a clock (62 m/s count as usual), so she never hangs in the air
// With fewer movements she only watches.
import * as THREE from 'three';
import { V3, clamp, damp, lerp, sstep, rng, lin } from '../../util.js';
import { ADD } from '../../place.js';
import { MOONLIT } from '../r11/look.js';
import { EYE_FS } from '../r11/cat.js';
import { lying, FLOOR } from '../r11/land.js';
import { AT, STRIKE } from './shape.js';

const BONES = 17, SKIN = /* glsl */`uniform mat4 uBone[${BONES}]; mat4 bent(float b, float o, float w) { return uBone[int(b + .5)] * w + uBone[int(o + .5)] * (1. - w); }\n`;
const FUR = MOONLIT + /* glsl */`
uniform vec4 uWarm;   // how strong the fairy lights are, how wet she is, a flash of lightning, how much light of the morning
vec3 coat(vec3 p, float ky, float light, vec4 n) { float a = (ky * .5 + .5) * 190., w = texture(uNoise, vec2(a * .013, p.y * .021)).r - .5, b = sin(a * .55 + w * 9.), band = smoothstep(.30, .62, b + (n.r - .5) * .9), back = smoothstep(40., 70., p.y); vec3 c = mix(vec3(.58, .235, .070), vec3(.46, .150, .036), back); c = mix(c, vec3(.150, .046, .014), band * (.40 + .50 * back)); c = mix(c, vec3(.70, .47, .27), smoothstep(40., 30., p.y) * smoothstep(-60., -20., -p.z) * smoothstep(12., 4., abs(p.x)) * .8); return mix(c, vec3(.78, .68, .54), light) * (1. - .22 * uWarm.y); }
vec3 lightOn(vec3 P, vec3 N, vec3 V, float ao, float soft) { float rim = pow(1. - sat1(abs(dot(N, V))), 2.4), wrap = sat1((dot(N, uMoon.xyz) + .35) / 1.35), up = N.y * .5 + .5; return (uAmb * (.40 + .80 * up) + MOON * uMoon.w * wrap * 1.35 + uSunCol * sat1((dot(N, uSun) + .3) / 1.3) + vec3(1., .56, .22) * uWarm.x * .34 * exp(-abs(P.y - 16.) * .030) + vec3(.62, .76, 1.) * uWarm.z * 1.5 * (.35 + .65 * up)) * ao + (MOON * uMoon.w * .75 + vec3(1., .55, .20) * uWarm.x * 1.7 + vec3(.55, .70, 1.) * (.16 * uWarm.y + 1.3 * uWarm.z) + uSunCol * .12) * rim * soft * ao; }
vec3 seen(vec3 P) { return uCam + (P - uCam) * mix(1., .40, smoothstep(160., 420., length(uCam - P))); }                                                                    // the haze takes less of her from far away
`;
const BODY_VS = SKIN + FUR + /* glsl */`in float aMat, aAO; in vec2 aKey; in float aWho; uniform vec4 uTwitch; out vec3 vP, vN, vO; out float vK, vA; flat out float vM; void main() { float mt = mod(aMat + .5, 8.) - .5, b = floor((aMat + .5) / 8.); vec3 p = position; if (mt > 4.5 && mt < 5.5) p.y += sin(uTime * 2.3 + position.y) * .5 * aKey.y * aKey.y; else if (mt > 2.5 && mt < 3.5) p.y += abs(sin(uTime * 19.)) * .5 * uTwitch.x; mat4 m = bent(b, aWho, aKey.x); vec4 w = modelMatrix * (m * vec4(p, 1.)); vP = w.xyz; vO = position; vN = mat3(modelMatrix) * (mat3(m) * normal); vK = aKey.y; vA = aAO; vM = mt; gl_Position = lay(vP, ${FLOOR.toFixed(1)}); }`;
const BODY_FS = FUR + /* glsl */`in vec3 vP, vN, vO; in float vK, vA; flat in float vM; in float vH; out vec4 o;
void main() { if (uMir > .5 && vH < 0.) discard; vec3 V = normalize(uCam - vP), N = normalize(vN); vec4 n = texture(uNoise, vO.xy / 9. + vO.z / 13.), h = texture(uNoise, vec2(vO.x * .061 + vO.z * .047, vO.y * .11 + vO.z * .02)), h2 = texture(uNoise, vec2(vO.x * .23 - vO.z * .19, vO.y * .13 + vO.x * .05)); h = mix(h, h2, .45); int m = int(vM + .5); vec3 c = m == 1 ? coat(vO, vK, 1., n) : m == 2 ? vec3(.55, .20, .17) : m == 3 ? vec3(.50, .13, .12) : m == 5 ? vec3(.85) : m == 6 ? vec3(.10, .035, .022) : coat(vO, vK, 0., n); c *= .62 + .62 * h.r; vec3 g = vec3(0.); if (m == 5) g = MOON * uMoon.w * .5 + uAmb * .4 + vec3(.3, .4, .5) * uWarm.z; N = normalize(N + (h.xyz - .5) * .5);
  o = vec4(sane(haze(c * lightOn(vP, N, V, vA, m == 3 ? .5 : 1.), g, seen(vP))), uMir > .5 ? vH : 1.); }`;
const HAIR_VS = SKIN + FUR + /* glsl */`in vec4 iA, iB, iC, iD; out vec3 vP, vN, vO; out vec2 vQ; out float vL, vK;
void main() { mat4 m = bent(iD.y, iD.z, iB.w); vec3 n = iB.xyz, f = iC.xyz, s = normalize(cross(f, n)); float big = (1.15 + .65 * iA.w) * (1. - .16 * uWarm.y), t = position.y, sway = sin(uTime * 1.3 + iA.x * .2 + iA.z * .3) * .12; vec3 p = iA.xyz - n * .5 + s * position.x * big + f * (t * 5.2 * big) + n * (t * (2.1 - 1.2 * t) * big * (1. + position.z) * (1. - .35 * uWarm.y) + sway * t * t); vec4 w = modelMatrix * (m * vec4(p, 1.)); vP = w.xyz; vO = iA.xyz; vN = mat3(modelMatrix) * (mat3(m) * normalize(n + f * .35 * t + s * position.x * .5)); vK = iC.w; vQ = vec2(position.x, t); vL = iD.x; vH = 1.; gl_Position = projectionMatrix * viewMatrix * w; }`;
const HAIR_FS = FUR + /* glsl */`in vec3 vP, vN, vO; in vec2 vQ; in float vL, vK; in float vH; out vec4 o; void main() { vec3 V = normalize(uCam - vP), N = normalize(vN); vec4 n = texture(uNoise, vO.xy / 9. + vO.z / 13.); float st = texture(uNoise, vec2(vQ.x * 1.3 + vO.x, vQ.y * .16 + vO.z)).r; vec3 c = coat(vO, vK, vL, n) * (.50 + .55 * st + .40 * vQ.y); o = vec4(sane(haze(c * lightOn(vP, N, V, .45 + .55 * vQ.y, 1.15), vec3(0.), seen(vP))), 1.); }`;
const EYE_VS = /* glsl */`in vec4 iA; uniform float uEyeR; out vec3 vP, vN; flat out float vW; void main() { vec4 w = modelMatrix * vec4(iA.xyz + position * uEyeR, 1.); vP = w.xyz; vN = mat3(modelMatrix) * position; vW = iA.w; gl_Position = lay(vP, ${FLOOR.toFixed(1)}); }`;
/* two lights in the dark: from far away an eye is smaller than a pixel. iA: the eye */
const SPARK_VS = /* glsl */`in vec4 iA; uniform vec4 uFar; out vec2 vQ; out vec3 vC; void main() { vec4 v = viewMatrix * (modelMatrix * vec4(iA.xyz, 1.)); float D = length(v.xyz); vQ = position.xy; vC = vec3(.34, 1., .28) * uFar.x * smoothstep(120., 420., D) * exp(-D * .00035); v.xy += position.xy * (3. + D * .0052); vH = 1.; gl_Position = projectionMatrix * v; }`;
const SPARK_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * (k * k * k * .55 + 4.2 * smoothstep(.30, .10, length(vQ * vec2(1., 1.5)))), 0.); }';

/** A place in the frame of the road at the cat (x right of the road, y along it as built, z up) as a point of the model. */
const at = (x, y, z) => new V3(x, z, -y), UP = new V3(0, 1, 0);
// poses in her own frame: x to her right, y the way she looks, z up. P hips, C chest, H head, paws: front left, front right, hind left, hind right; T: three pieces of the tail, as directions
const POSE = {
  watch: { P: [0, -32, 35], C: [0, 28, 29], H: [0, 47, 47], FL: [-17, 42, 7], FR: [17, 42, 7], BL: [-18, -44, 5], BR: [18, -44, 5], T: [[0, -1, -.25], [.3, -1, .1], [.5, -.7, .6]] },
  tense: { P: [0, -36, 43], C: [0, 24, 22], H: [0, 45, 38], FL: [-18, 42, 7], FR: [18, 42, 7], BL: [-18, -40, 5], BR: [18, -40, 5], T: [[0, -1, .3], [.2, -.8, .7], [.1, -.4, 1]] },
  fly: { P: [0, -36, -2], C: [0, 36, 5], H: [0, 60, 20], FL: [-13, 92, 0], FR: [13, 98, 6], BL: [-14, -88, -8], BR: [14, -96, -2], T: [[0, -1, .2], [0, -1, .3], [0, -.8, .6]] },
  land: { P: [0, -20, 46], C: [0, 26, 27], H: [0, 47, 42], FL: [-15, 48, 7], FR: [15, 44, 7], BL: [-16, -8, 9], BR: [16, -14, 5], T: [[0, -.7, .8], [0, -.5, 1], [.2, -.2, 1]] },
  sit: { P: [0, -24, 25], C: [0, 8, 55], H: [0, 22, 78], FL: [-10, 24, 7], FR: [10, 24, 7], BL: [-23, -4, 5], BR: [23, -4, 5], T: [[.3, -1, -.35], [1, -.5, -.05], [.9, .6, .05]] },
}, KEYS = ['P', 'C', 'H', 'FL', 'FR', 'BL', 'BR'];
/** Two bounds: out of our sight from her place into the bend, then right across the road, far enough ahead that all of her is in the picture. s: old metre of the car when she starts; times in seconds; places [x, y]. */
const LEAP = { s: 3890, usual: 62, crouch: 0.2, hop: 1.05, gather: 0.2, air: 1.75, mid: [72, 62], to: [-52, -104], low: 34, high: 38, sit: 0.8 }, HOME = [88, 356, Math.PI], T1 = LEAP.crouch + LEAP.hop, T2 = T1 + LEAP.gather, T3 = T2 + LEAP.air, way = (a, b) => Math.PI + Math.atan2(a[0] - b[0], a[1] - b[1]);
export const PLACES = [HOME, LEAP.mid, LEAP.to];

export class Awake {
  constructor(place, { put, keep, material }, U, x) {
    const { plain: course } = place, F = this.F = lying(course), geo = place.props.geo.awake, M = this.M = new THREE.Matrix4().makeRotationY(-F.th).setPosition(F.x, FLOOR - 0.2, F.z), set = (o) => { o.matrix.copy(M); o.matrixWorld.copy(M); return o; }; this.place = place; this.inv = M.clone().invert(); this.x = x;
    this.bones = Array.from({ length: BONES }, () => new THREE.Matrix4()); this.u = { uBone: { value: this.bones }, uWarm: { value: new THREE.Vector4() }, uTwitch: { value: new THREE.Vector4() }, uEyeSee: { value: new THREE.Vector4() }, uEyeF: { value: new V3() }, uSlit: { value: 0.3 }, uEyeR: { value: x.eyeR }, uCatMove: { value: new THREE.Vector4() }, uNose: { value: new THREE.Vector4() }, uEarX: { value: 0 }, uFar: { value: new THREE.Vector4() } }; const all = { ...U, ...this.u };
    // the parent of a corner's bone, so that the corner program needs no table
    { const m = geo.attributes.aMat.array, who = new Float32Array(m.length); for (let i = 0; i < m.length; i++) who[i] = x.parents[m[i] >> 3]; geo.setAttribute('aWho', new THREE.BufferAttribute(who, 1)); }
    this.body = set(put(geo, material(BODY_VS, BODY_FS, all), 1, false)); this.hair = set(put(this.#hair(geo, keep), material(HAIR_VS, HAIR_FS, all, { side: THREE.DoubleSide }), 1, false));
    const many = (g0, n) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = g0.index; g.setAttribute('position', g0.attributes.position); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(x.eyes.flatMap(([a, b, c], i) => [a, c, -b, i ? 0 : 1])), 4)); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new V3(), 200); return g; };
    this.eyes = put(many(keep(new THREE.SphereGeometry(1, 26, 18)), 2), material(EYE_VS, EYE_FS, all, {}, { AWAKE: 1 }), 1, false); this.far = put(many(keep(new THREE.PlaneGeometry(2, 2)), 2), material(SPARK_VS, SPARK_FS, all, ADD), 16, false);
    const J = x.joints.map((p) => at(...p)); this.J = J; this.face0 = at(...x.face).normalize(); this.tail0 = [J[14], J[15], J[16], at(...x.tail)]; this.head = new V3(); this.look = new V3(0, 40, 0); this.clock = 0; this.done = [0, 0, 0]; this.pose = {}; for (const k of KEYS) this.pose[k] = new V3(); this.pose.T = [0, 1, 2].map(() => new V3()); this.v = Array.from({ length: 14 }, () => new V3()); this.m1 = new THREE.Matrix4(); this.m2 = new THREE.Matrix4(); this.scale = new THREE.Matrix4(); this.beat = 9; this.wave = U.uWave.value; { const o = at(70, 204, 0).applyMatrix4(M); U.uBend.value.set(o.x, o.z); }
  }
  /** Tufts of hair, as on the sleeping cat (r11/cat.js); each knows its bones. */
  #hair(geo, keep) {
    const P = geo.attributes.position.array, N = geo.attributes.normal, K = geo.attributes.aKey, m = geo.attributes.aMat.array, who = geo.attributes.aWho.array, ix = geo.index.array, r = rng(815), L = [], [a, b, c, n, p, f, q, e1, e2] = Array.from({ length: 9 }, () => new V3()), get = (v, i) => v.fromArray(P, i * 3), nose = at(...this.x.nose), bare = [{ at: nose, r: 3.4 }, ...this.x.eyes.map((e) => ({ at: at(...e).add(at(...this.x.face).multiplyScalar(1.6)), r: this.x.eyeR * 1.12 }))]; let left = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const [i0, i1, i2] = [ix[i], ix[i + 1], ix[i + 2]]; if ((m[i0] & 7) > 1 || (m[i1] & 7) > 1 || (m[i2] & 7) > 1) continue; get(a, i0); get(b, i1); get(c, i2); left += e1.subVectors(b, a).cross(e2.subVectors(c, a)).length() / 2 / 5.4;
      while (left > r()) {
        left--; let u = r(), w = r(); if (u + w > 1) { u = 1 - u; w = 1 - w; } p.copy(a).addScaledVector(e1.subVectors(b, a), u).addScaledVector(e2.subVectors(c, a), w); n.set(N.getX(i0), N.getY(i0), N.getZ(i0)); const light = (m[i0] & 7) === 1 ? 1 : 0, bone = m[i0] >> 3; if ((light && r() < 0.4) || bare.some((e) => e.at.distanceTo(p) < e.r)) continue; const short = Math.max(bone === 3 ? 1 - sstep(16, 44, nose.distanceTo(p)) : 0, light ? 0.7 : 0, bone > 3 && bone < 14 ? 0.45 : 0);
        // fur runs from the nose backwards; on the legs down
        if (bone > 3 && bone < 14) f.set(0, -1, 0.15); else f.set(0, -0.5, 1); q.set((r() - 0.5) * 0.7, (r() - 0.5) * 0.4, (r() - 0.5) * 0.7); f.add(q); f.addScaledVector(n, -f.dot(n)).normalize(); L.push([p.x, p.y, p.z, r() - 1.15 * short, n.x, n.y, n.z, K.getX(i0), f.x, f.y, f.z, K.getY(i0), light, bone, who[i0], 0]);
      }
    }
    for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
    const V = [], I = []; for (const [x0, l, s] of [[-0.62, 0.86, 0.5], [0, 1, 0], [0.62, 0.8, 0.7]]) { const o = V.length / 3; V.push(x0 - 0.46, 0, s, x0 + 0.46, 0, s, x0 * 1.1 - 0.34, l * 0.55, s, x0 * 1.1 + 0.34, l * 0.55, s, x0 * 1.25, l, s); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    const g = keep(new THREE.InstancedBufferGeometry()), D = new THREE.InstancedInterleavedBuffer(new Float32Array(L.flat()), 16); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(D, 4, i * 4))); this.hairs = L.length; g.instanceCount = this.hairs; g.boundingSphere = new THREE.Sphere(new V3(), 200); return g;
  }
  /** How many tufts are drawn: k of the quality step, a third of them from far away. s: old metre. */
  share(k, s) { const d = Math.max(0, s - 4420); this.hair.geometry.instanceCount = Math.round(this.hairs * k * (0.30 + 0.70 * sstep(260, 20, d))); this.hair.visible = this.body.visible && s < 5000; }

  #basis(out, dir, up) { const [r, u] = [this.v[12], this.v[13]]; r.crossVectors(dir, up).normalize(); u.crossVectors(r, dir); return out.makeBasis(r, dir, u); }
  /** Bone i: what stood at a0 and pointed along d0 (with u0 above it) stands at a, points along d, and is k times as long. */
  #bone(i, a0, d0, u0, a, d, u, k = 1) { const B = this.bones[i], N = this.#basis(this.m1, d0, u0).transpose(); this.#basis(B, d, u); if (k !== 1) B.multiply(this.scale.makeScale(1, k, 1)); B.multiply(N); const t = this.v[11].copy(a0).applyMatrix4(B); B.setPosition(a.x - t.x, a.y - t.y, a.z - t.z); }
  /** A leg of two bones reaches from its joint for a place; pole: where the joint in the middle points; bow: how much longer than the way it may grow, so that it bends up into an arch. foot: bone of the paw, flat on the ground as much as `flat` says. */
  #leg(up, low, foot, owner, goal, pole, flat, fwd, bow = 1.02, show = 0) {
    const { J, v } = this, a0 = J[up], b0 = J[low], c0 = foot ? J[foot] : this.toe0[low === 11 ? 0 : 1], A = v[0].copy(a0).applyMatrix4(this.bones[owner]), D = v[1].subVectors(goal, A), l1 = a0.distanceTo(b0), l2 = b0.distanceTo(c0), d = Math.max(4, D.length()), k = Math.max(1, d / (l1 + l2) * bow); D.divideScalar(d); const x = clamp((l1 * l1 * k * k + d * d - l2 * l2 * k * k) / (2 * d), 0, l1 * k), h = Math.sqrt(Math.max(0, l1 * l1 * k * k - x * x)), side = v[2].copy(pole).addScaledVector(D, -pole.dot(D)).normalize(), B = v[3].copy(A).addScaledVector(D, x).addScaledVector(side, h), d0 = v[4], d1 = v[5], u0 = v[6];
    d0.subVectors(b0, a0).normalize(); d1.subVectors(B, A).normalize(); u0.set(0, 0, up < 10 ? 1 : -1); this.#bone(up, a0, d0, u0, A, d1, pole, B.distanceTo(A) / l1); d0.subVectors(c0, b0).normalize(); d1.subVectors(goal, B).normalize(); this.#bone(low, b0, d0, u0, B, d1, pole, goal.distanceTo(B) / l2);
    if (foot) { const w = v[7].set(0, 0, -1), e = v[8].copy(this.rt).cross(d1); e.lerp(fwd, flat).normalize(); const top = v[10].copy(UP).addScaledVector(d1, -(1 - flat)).normalize(); if (show > 0) { e.lerp(v[9].copy(UP).addScaledVector(fwd, 0.25).normalize(), show).normalize(); top.lerp(this.off, show).normalize(); } this.#bone(foot, c0, w, UP, goal, e, top); }                        // show: toes up, the pads of the paw towards us
  }
  /** Mixes two poses and turns them into the frame of the road. root: [x, y, z, heading, pitch]. */
  #set(A, B, k, [x, y, z, th, pitch]) {
    const s = Math.sin(th), c = Math.cos(th), ct = Math.cos(pitch), st = Math.sin(pitch), go = (o, a, b, free) => { const X = lerp(a[0], b[0], k), Y0 = lerp(a[1], b[1], k), Z0 = lerp(a[2], b[2], k), Y = Y0 * ct - Z0 * st, Z = Y0 * st + Z0 * ct; return free ? o.set(c * X + s * Y, Z, -(-s * X + c * Y)) : o.set(x + c * X + s * Y, z + Z, -(y - s * X + c * Y)); };
    for (const n of KEYS) go(this.pose[n], A[n], B[n]); for (let i = 0; i < 3; i++) go(this.pose.T[i], A.T[i], B.T[i], true).normalize(); this.fw = go(this.fw_ ||= new V3(), [0, 1, 0], [0, 1, 0], true); this.rt = go(this.rt_ ||= new V3(), [1, 0, 0], [1, 0, 0], true);
  }
  /** Everything from the places of the pose. seeing: where she looks (point of the model). */
  #solve(t, seeing, tilt, flat, sway) {
    const { J, pose: p, v, bones } = this, Z = new V3(0, 0, -1), q = this.q ||= Array.from({ length: 8 }, () => new V3()); this.toe0 ||= [at(-15, -42, 5), at(15, -42, 5)];
    const along = q[0].subVectors(p.C, p.P).normalize(), up = q[1].copy(UP); this.#bone(0, at(0, -34, 51), Z, UP, p.P, along, up); this.#bone(1, at(0, 34, 51), Z, UP, p.C, along, up);
    const N = q[2].copy(J[2]).applyMatrix4(bones[1]), n0 = q[3].subVectors(J[3], J[2]), n = q[4].subVectors(p.H, N), l0 = n0.length(), l = Math.max(8, n.length()); n.divideScalar(l); this.#bone(2, J[2], n0.divideScalar(l0), UP, N, n, q[5].copy(UP).addScaledVector(this.fw, -0.4).normalize(), clamp(l / l0, 0.6, 1.7));
    // the head turns after what she sees, but not further than a neck can
    const D = q[5].subVectors(seeing, p.H).normalize(), side = clamp(D.dot(this.rt), -0.86, 0.86), front = Math.max(0.30, D.dot(this.fw)), high = clamp(D.y, -0.62, 0.45); D.copy(this.fw).multiplyScalar(front).addScaledVector(this.rt, side); D.y = 0; D.normalize().multiplyScalar(Math.sqrt(1 - high * high)); D.y = high; this.gaze ||= D.clone(); this.gaze.lerp(D, this.soft).normalize(); this.#bone(3, J[3], this.face0, UP, p.H, this.gaze, q[6].copy(UP).addScaledVector(this.rt, tilt).normalize());
    const back = q[7]; for (const i of [0, 1]) { const a = this.arch[i]; back.copy(this.fw).multiplyScalar(a - 1).addScaledVector(UP, 1.2 * a - 0.15); this.#leg(4 + 3 * i, 5 + 3 * i, 6 + 3 * i, 1, i ? p.FR : p.FL, back, flat[i], this.fw, 1.02 + 0.30 * a, this.pads[i]); } back.copy(this.fw); back.y = 0.25; this.#leg(10, 11, 0, 0, p.BL, back, 1, this.fw); this.#leg(12, 13, 0, 0, p.BR, back, 1, this.fw);
    const T = q[6].copy(this.tail0[0]).applyMatrix4(bones[0]); for (let i = 0; i < 3; i++) { const d0 = q[4].subVectors(this.tail0[i + 1], this.tail0[i]), l = d0.length(), d = q[3].copy(p.T[i]).addScaledVector(this.rt, Math.sin(t * 1.9 - i * 0.9) * sway * (0.25 + 0.35 * i)).normalize(); d0.divideScalar(l); this.#bone(14 + i, this.tail0[i], d0, v[10].set(0, 1, 0.3), T, d, v[9].copy(UP).addScaledVector(this.fw, 0.3)); T.addScaledVector(d, l); }
  }
  /** t: clock, h: seconds, s: OLD metre of the car, v: its speed, car: its place in the world, jump: the camera went to another place of the road. warm: fairy lights, wet, flash. */
  move(t, h, s, v, car, jump, warm, wet, flash) {
    const on = s < 5400 && s > 3180, { place, pose: p, x } = this, calm = place.calm, C = this.c ||= new V3(); this.body.visible = this.eyes.visible = on; this.far.visible = on && s > 4300; if (!on) { this.hair.visible = false; return; } C.copy(car).applyMatrix4(this.inv); C.y += 1.2;
    this.pads ||= [0, 0]; this.pads[0] = this.pads[1] = 0; this.off ||= new V3(); if (jump) { this.clock = clamp((LEAP.s - s) / LEAP.usual, 0, 60); this.gaze = null; this.done.fill(s < 3900 ? 1 : 0); } else if (s < LEAP.s) this.clock += h * clamp(v / LEAP.usual, 0.5, 1.4); else this.clock = 0; this.soft = jump || h === 0 ? 1 : 1 - Math.exp(-h * 9); const T = calm ? 0 : this.clock, flat = [1, 1], arch = this.arch ||= [0, 0]; arch[0] = arch[1] = 0; const see = this.see ||= new V3(); see.copy(C); let tilt = 0.10 * Math.sin(t * 0.7), sway = 0.9;
    if (T < LEAP.crouch) {
      // she watches; when one comes near her hips begin to dance
      const near = sstep(4260, 4100, s) * (calm ? 0 : 1), k = Math.max(0.55 * near, sstep(0, LEAP.crouch, T)); this.#set(POSE.watch, POSE.tense, k, [HOME[0], HOME[1], 0, HOME[2], 0]); p.P.x += Math.sin(t * 9) * 2.6 * near * (T > 0 ? 0 : 1) * sstep(4000, 4060, s); sway = 0.9 + 0.8 * near;
      if (!calm) for (const [i, S] of STRIKE.entries()) {
        const up = sstep(S.up, S.up - 30, s), hit = sstep(S.hit + 13, S.hit, s), off = sstep(S.off, S.off - 22, s), a = p[S.paw]; if (up <= 0 || off >= 1) continue; const G = this.g ||= new V3(), rest = this.rest ||= new V3(); rest.copy(a); const over = at(lerp(rest.x, S.x, 0.75), lerp(-rest.z, S.y, 0.75), 46 + 2.5 * Math.sin(t * 9)); G.copy(rest).lerp(over, up); over.set(S.x, 7, -S.y); G.lerp(over, hit * hit); if (hit < 1) G.y = Math.max(G.y, 7 + (1 - hit * hit) * 30 * up); G.lerp(rest, off); if (off > 0) G.y += 24 * Math.sin(off * Math.PI); a.copy(G); flat[i] = up < 1 ? 1 - up * 0.8 : lerp(0.2, 1, hit); arch[i] = 0.5 * up * (1 - off); this.pads[i] = up * (1 - sstep(0.35, 0.95, hit)); this.off.subVectors(G, C).setY(0).normalize();
        // the chest goes with the paw, the head after it for a moment
        const go = up * (1 - off); p.C.x += (S.x - p.C.x) * 0.16 * go; p.C.z += (-S.y - p.C.z) * 0.20 * go; p.C.y += 9 * go * (1 - hit); p.H.x += (S.x - p.H.x) * 0.16 * go; p.H.z += (-S.y - p.H.z) * 0.18 * go; p.H.y += 7 * go * (1 - 0.6 * hit); see.lerp(a, 0.45 * hit * (1 - off)); tilt += (i ? 0.18 : -0.18) * go;
        if (hit >= 1 && !this.done[i]) { this.done[i] = 1; this.#thud(a, h, 1); this.#shed(a, p[i ? 'C' : 'C'], h, 60); }
      }
    } else if (T < T1 || (T >= T2 && T < T3)) {
      // through the air: a bow, the body along the path, all four stretched out
      const two = T >= T2, u = two ? (T - T2) / LEAP.air : (T - LEAP.crouch) / LEAP.hop, A = two ? LEAP.mid : HOME, B = two ? LEAP.to : LEAP.mid, H = two ? LEAP.high : LEAP.low, x = lerp(A[0], B[0], u), y = lerp(A[1], B[1], u), rise = Math.atan2(4 * H * (1 - 2 * u), Math.hypot(A[0] - B[0], A[1] - B[1])) * 1.2, a = sstep(0, two ? 0.12 : 0.18, u), b = sstep(two ? 0.80 : 0.74, 0.97, u); this.#set(b > 0 ? POSE.fly : POSE.tense, b > 0 ? POSE.land : POSE.fly, b > 0 ? b : a, [x, y, 4 * H * u * (1 - u) + 36 * a * (1 - b), way(A, B), rise * a * (1 - b * 0.6)]); flat[0] = flat[1] = b; see.set(B[0] + (B[0] - A[0]) * 0.4, 12, -(B[1] + (B[1] - A[1]) * 0.4)); tilt = 0; sway = 0.3; this.done[2] = 0; if (h > 0) this.#shed(p.P, p.C, h, 90 * h);
    } else if (T < T2) {
      // down between the two lanes, and at once up again
      const q = (T - T1) / LEAP.gather; this.#set(POSE.land, POSE.tense, sstep(0.1, 0.8, q), [LEAP.mid[0], LEAP.mid[1], -7 * Math.sin(q * Math.PI), lerp(way(HOME, LEAP.mid), way(LEAP.mid, LEAP.to), sstep(0, 0.9, q)), 0]); see.set(LEAP.to[0], 10, -LEAP.to[1]); tilt = 0; sway = 0.3; if (!this.done[2]) { this.done[2] = 1; if (!jump && h > 0) this.#thud(at(LEAP.mid[0], LEAP.mid[1] - 40, 7), h, 0.7); }
    } else {
      // down again: she sits, turns to the road and washes a paw, as if nothing had happened
      const q = T - T3, sit = sstep(0.12, 0.95, q), turn = sstep(0.25, 1.2, q), B = LEAP.to; if (!this.done[2]) { this.done[2] = 1; if (!jump) this.#thud(at(B[0] - 20, B[1] - 34, 7), h, 1.2); } this.#set(POSE.land, POSE.sit, sit, [B[0], B[1], -6 * Math.sin(clamp(q / 0.35, 0, 1) * Math.PI), lerp(way(LEAP.mid, B), LEAP.sit, turn), 0]);
      const wash = sstep(1.0, 1.5, q) * (0.5 + 0.5 * Math.cos(clamp(((q - 1) % 7.5) - 5.8, 0, 1) * Math.PI * 2)), lick = 0.5 + 0.5 * Math.sin(q * 8.5); if (wash > 0) { const mouth = this.mouth ||= new V3(); mouth.copy(p.H).addScaledVector(this.fw, 27).addScaledVector(this.rt, 5); mouth.y -= 13 - 7 * lick; p.FR.lerp(mouth, wash); flat[1] = 1 - wash; p.H.addScaledVector(this.fw, 3 * wash * lick); p.H.y -= 3 * wash * (1 - lick); see.lerp(mouth.addScaledVector(this.fw, 14), wash); see.y -= 10 * wash; tilt = lerp(tilt, 0.42, wash); } sway = 0.35;
    }
    if (jump) this.wave.w = 0; else { this.wave.z += 74 * h; this.wave.w *= Math.exp(-1.5 * h); } this.#solve(t, see, tilt, flat, sway); const B = this.bones[3], H = this.head.copy(p.H).applyMatrix4(this.M); for (const o of [this.eyes, this.far]) { o.matrix.multiplyMatrices(this.M, B); o.matrixWorld.copy(o.matrix); }
    const u = this.u; u.uEyeF.value.copy(this.gaze).transformDirection(this.M); { const blink = Math.abs(((t * 0.23) % 1) - 0.5) < 0.02 ? 0.1 : 1; u.uEyeSee.value.set(car.x, car.y + 1, car.z, blink * (T > T3 + 1 ? 0.55 : 1)); const D = H.distanceTo(car); u.uSlit.value = damp(u.uSlit.value, flash > 0.3 ? 0.10 : 0.20 + 0.22 * sstep(120, 420, D), 5, h || 0.016); u.uFar.value.x = blink * 1.1; u.uTwitch.value.x = sstep(140, 60, D); } u.uWarm.value.set(warm, wet, flash, 0);
  }
  /** Something very heavy and very soft comes down: the ground shakes, wool and drops fly. */
  /** Drops fly off the wet fur, n of them, somewhere between two places of her. */
  #shed(a, b, h, n) { const { fx } = this.place; if (!fx || h <= 0) return; this.wet = (this.wet || 0) + n; const w = this.w ||= new V3(); while (this.wet > 1) { this.wet--; w.lerpVectors(a, b, fx.fx() * 1.2 - 0.1).applyMatrix4(this.M); const e = fx.fx() * 6.283, v = 4 + 15 * fx.fx(); fx.spark(w.x + Math.cos(e) * 9, w.y + 4 + (fx.fx() - 0.5) * 12, w.z + Math.sin(e) * 9, Math.cos(e) * v, 2 + 12 * fx.fx(), Math.sin(e) * v, 0.7 + 0.5 * fx.fx(), FLOOR, 0.07 + 0.07 * fx.fx(), 1); } }
  #thud(p, h, k) {
    const { place } = this, { fx } = place; place.kick?.(0.85 * k, 0); place.say?.('land', { volume: 0.55 * k, rate: 0.55 }); if (h <= 0 || !fx) return; const w = this.w ||= new V3(); w.copy(p).applyMatrix4(this.M); this.wave.set(w.x, w.z, 4, k);
    for (let i = 0; i < 30 * k; i++) { const a = fx.fx() * 6.283, v = 9 + 16 * fx.fx(), c = i % 3 ? [0.30, 0.38, 0.50] : [0.55, 0.42, 0.22]; fx.puff(w.x + Math.cos(a) * 6, FLOOR + 0.5 + fx.fx() * 2, w.z + Math.sin(a) * 6, Math.cos(a) * v, 3 + 6 * fx.fx(), Math.sin(a) * v, 0.8 + 0.7 * fx.fx(), 1.2, 5.5, ...c, 0.55, FLOOR); } for (let i = 0; i < 46 * k; i++) { const a = fx.fx() * 6.283, v = 10 + 24 * fx.fx(); fx.spark(w.x + Math.cos(a) * 6, FLOOR + 0.6, w.z + Math.sin(a) * 6, Math.cos(a) * v, 7 + 16 * fx.fx(), Math.sin(a) * v, 0.7 + 0.6 * fx.fx(), FLOOR, 0.05 + 0.05 * fx.fx(), 1); }
  }
}
