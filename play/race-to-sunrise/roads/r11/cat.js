// The cat. One mesh from cat.py (0 fur, 1 light fur, 2 inside of the ears, 3 nose, 5 whiskers), some thousand tufts of hair that are planted on it when the road is loaded, two eyes.
// She breathes, purrs, moves the tip of her tail and one ear when the cars are near; and when somebody comes round the bend towards her face one eye opens, looks after him and closes again.
import * as THREE from 'three';
import { V3, clamp, damp, sstep, rng } from '../../util.js';
import { MOONLIT } from './look.js';
import { AT } from './shape.js';
import { lying, FLOOR } from './land.js';

const FUR = MOONLIT + /* glsl */`
uniform float uEarX; uniform vec4 uCatMove, uNose;   // uCatMove: breath, tail, ear (the one left of uEarX), how much rose light lies on her back. uNose: how it twitches in our wind, how strong the fairy lights are
/** colour of her coat: ginger, with darker bands that break up; k.y: along the body from the nose to the tip of the tail */
vec3 coat(vec3 p, vec2 k, float light, vec4 n) { float a = (k.y * .5 + .5) * 212., w = texture(uNoise, vec2(a * .013, p.y * .021)).r - .5, b = sin(a * .52 + w * 9.), band = smoothstep(.30, .62, b + (n.r - .5) * .9) * smoothstep(.02, .10, k.y * .5 + .5 + .006 * p.y), back = smoothstep(12., 41., p.y); vec3 c = mix(vec3(.58, .235, .070), vec3(.46, .150, .036), back); c = mix(c, vec3(.150, .046, .014), band * (.35 + .55 * back)); c = mix(c, vec3(.70, .47, .27), smoothstep(11., 2., p.y) * .55); return mix(c, vec3(.78, .68, .54), light); }
vec3 moved(vec3 p, vec3 n, vec2 k) { p += n * max(k.x, 0.) * uCatMove.x * 2.3; float tip = smoothstep(.80, 1., k.y); p.xz += vec2(.5, 1.) * tip * tip * uCatMove.y * 9.; p.y += tip * tip * abs(uCatMove.y) * 3.2; float ear = smoothstep(55., 68., p.y) * step(p.x, uEarX); p.xz += vec2(.9, .3) * ear * uCatMove.z * 4.; return p; }
vec3 lightOn(vec3 P, vec3 N, vec3 V, float ao, float soft) { float rim = pow(1. - sat1(abs(dot(N, V))), 2.6), wrap = sat1((dot(N, uMoon.xyz) + .35) / 1.35), up = N.y * .5 + .5; return (uAmb * (.35 + .75 * up) + MOON * uMoon.w * wrap * 1.35 + uSunCol * sat1((dot(N, uSun) + .3) / 1.3) + vec3(1., .42, .30) * uCatMove.w * up * .30) * ao + (MOON * uMoon.w * .75 + vec3(1., .5, .4) * uCatMove.w * .30 + uSunCol * .12 + vec3(1., .52, .18) * uNose.y * (.55 + .45 * sat1(1. - P.y / 60.))) * rim * soft * ao + vec3(1., .56, .22) * uNose.y * .16 * ao * exp(-abs(P.y - 18.) * .05); }
`;
const BODY_VS = FUR + /* glsl */`in float aMat, aAO; in vec2 aKey; out vec3 vP, vN, vO; out vec2 vK; out float vA; flat out float vM; void main() { vec3 p = moved(position, normal, aKey); if (aMat > 4.5 && aMat < 5.5) p += vec3(sin(uTime * 23. + position.y) * uNose.x * 1.2, sin(uTime * 2.1 + position.z) * .5 + sin(uTime * 19. + position.y) * uNose.x * 1.6, 0.) * aKey.y * aKey.y; else if (aMat > 2.5 && aMat < 3.5) p += vec3(sin(uTime * 31.) * .30, abs(sin(uTime * 27.)) * .55, 0.) * uNose.x; vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; vO = position; vN = mat3(modelMatrix) * normal; vK = aKey; vA = aAO; vM = aMat; gl_Position = lay(vP, ${FLOOR.toFixed(1)}); }`;
const BODY_FS = FUR + /* glsl */`in vec3 vP, vN, vO; in vec2 vK; in float vA; flat in float vM; in float vH; out vec4 o;
void main() { if (uMir > .5 && vH < 0.) discard; vec3 V = normalize(uCam - vP), N = normalize(vN); vec4 n = texture(uNoise, vO.xy / 9. + vO.z / 13.), h = texture(uNoise, vec2(vO.x * .061 + vO.z * .047, vO.y * .11 + vO.z * .02)), h2 = texture(uNoise, vec2(vO.x * .23 - vO.z * .19, vO.y * .13 + vO.x * .05)); h = mix(h, h2, .45); int m = int(vM + .5); vec3 c = m == 1 ? coat(vO, vK, 1., n) : m == 2 ? vec3(.55, .20, .17) : m == 3 ? vec3(.50, .13, .12) : m == 5 ? vec3(.85) : m == 6 ? vec3(.10, .035, .022) : coat(vO, vK, 0., n); c *= .62 + .62 * h.r; vec3 g = vec3(0.); if (m == 5) g = (MOON * uMoon.w * .5 + uAmb * .3); N = normalize(N + (h.xyz - .5) * .5);
  vec3 seen = uCam + (vP - uCam) * mix(1., .38, smoothstep(140., 330., length(uCam - vP))); o = vec4(sane(haze(c * lightOn(vP, N, V, vA, m == 3 ? .5 : 1.), g, seen)), uMir > .5 ? vH : 1.); }`;                                                       // from far away the haze takes less of her: she has to stand out against the light
const HAIR_VS = FUR + /* glsl */`in vec4 iA, iB, iC; in float iD; out vec3 vP, vN, vO; out vec2 vK, vQ; out float vL;
void main() { vec3 n = iB.xyz, f = iC.xyz, s = normalize(cross(f, n)); vec2 k = vec2(iB.w, iC.w); vec3 root = moved(iA.xyz, n, k); float big = 1.15 + .65 * iA.w, t = position.y, sway = sin(uTime * 1.3 + iA.x * .2 + iA.z * .3) * .12; vec3 p = root - n * .5 + s * position.x * big + f * (t * 5.2 * big) + n * (t * (2.1 - 1.2 * t) * big * (1. + position.z) + sway * t * t); vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; vO = iA.xyz; vN = mat3(modelMatrix) * normalize(n + f * .35 * t + s * position.x * .5); vK = k; vQ = vec2(position.x, t); vL = iD; vH = 1.; gl_Position = projectionMatrix * viewMatrix * w; }`;
const HAIR_FS = FUR + /* glsl */`in vec3 vP, vN, vO; in vec2 vK, vQ; in float vL; in float vH; out vec4 o; void main() { vec3 V = normalize(uCam - vP), N = normalize(vN); vec4 n = texture(uNoise, vO.xy / 9. + vO.z / 13.); float st = texture(uNoise, vec2(vQ.x * 1.3 + vO.x, vQ.y * .16 + vO.z)).r; vec3 c = coat(vO, vK, vL, n) * (.50 + .55 * st + .40 * vQ.y); vec3 seen = uCam + (vP - uCam) * mix(1., .38, smoothstep(140., 330., length(uCam - vP))); o = vec4(sane(haze(c * lightOn(vP, N, V, .45 + .55 * vQ.y, 1.15), vec3(0.), seen)), 1.); }`;
const EYE_VS = /* glsl */`in vec4 iA; uniform float uEyeR; out vec3 vP, vN; flat out float vW; void main() { vec4 w = modelMatrix * vec4(iA.xyz + position * uEyeR, 1.); vP = w.xyz; vN = mat3(modelMatrix) * position; vW = iA.w; gl_Position = lay(vP, ${FLOOR.toFixed(1)}); }`;
// an eye: a ball with a lid drawn on it. uEyeSee: where she looks (world), how far it is open. uEyeF: the way the face looks
export const EYE_FS = FUR + /* glsl */`
#ifdef AWAKE
#define EYES_OPEN uEyeSee.w
#else
#define EYES_OPEN (vW > .5 ? uEyeSee.w : 0.)
#endif
in vec3 vP, vN; flat in float vW; in float vH; uniform vec4 uEyeSee; uniform vec3 uEyeF; uniform float uSlit; out vec4 o;
void main() { if (uMir > .5 && vH < 0.) discard; vec3 V = normalize(uCam - vP), N = normalize(vN), F = uEyeF, S = normalize(cross(vec3(0., 1., 0.), F)), U = cross(F, S); float x = dot(N, S), y = dot(N, U), open = EYES_OPEN, slant = x * .28 * (vW > .5 ? 1. : -1.), arch = sqrt(max(0., 1. - x * x * 1.35)), top = mix(-.16, .66, open) * arch + slant, low = mix(-.20, -.46, open) * arch + slant, e = min(top - y, y - low), px = fwidth(y) + .01;
  vec4 n = texture(uNoise, vP.xz / 3. + vP.y); vec3 fur = mix(vec3(.40, .145, .038), vec3(.52, .23, .080), smoothstep(-.5, .5, y)) * (.6 + .6 * n.r), c = fur * lightOn(vP, normalize(N + U * (y - top) * .9), V, .9, .6), g = vec3(0.); float line = smoothstep(.17, .05, abs(e)) * smoothstep(.95, .75, abs(x)); c *= 1. - .86 * line;
  if (e > 0.) { vec3 L = normalize(uEyeSee.xyz - vP); vec2 q = vec2(x - clamp(dot(L, S) * .62, -.36, .36), y - clamp(dot(L, U) * .5, -.24, .16) - .02); float r = length(q), a = atan(q.y, q.x), ir = texture(uNoise, vec2(a * .9, r * .5)).r; vec3 iris = mix(vec3(.62, .70, .06), vec3(.10, .62, .16), smoothstep(.12, .55, r)) * (.55 + .8 * ir); iris = mix(iris, vec3(.02, .05, .01), smoothstep(.60, .76, r)); float slit = smoothstep(uSlit + px, uSlit - px, abs(q.x) / max(.02, sqrt(max(0., 1. - q.y * q.y * 3.4)))); iris = mix(iris, vec3(.004), slit); vec3 R = reflect(-V, N); float hl = smoothstep(.93, .97, dot(R, normalize(uMoon.xyz + vec3(0., .3, 0.)))) + .5 * smoothstep(.965, .985, dot(R, normalize(uEyeSee.xyz - vP + vec3(0., 6., 0.)))); float shadow = smoothstep(0., .22, top - y); g = iris * (1.15 + 2.2 * uEyeSee.w * exp(-r * 1.5)) * (.30 + .70 * shadow) + vec3(.9, .95, 1.) * hl * 1.5; c = mix(c, vec3(0.), smoothstep(0., .03, e)); g *= smoothstep(0., .03, e); }
  o = vec4(sane(haze(c, g, vP)), uMir > .5 ? vH : 1.); }`;

export class Cat {
  constructor(place, { put, keep, material }, U, x) {
    const { course } = place, F = this.F = lying(course), geo = place.props.geo.cat, M = new THREE.Matrix4().makeRotationY(-F.th).setPosition(F.x, FLOOR - 0.2, F.z), set = (o) => { o.matrix.copy(M); o.matrixWorld.copy(M); return o; }; this.M = M;
    this.u = { uEarX: { value: x.head[0] }, uCatMove: { value: new THREE.Vector4() }, uNose: { value: new THREE.Vector4() }, uEyeSee: { value: new THREE.Vector4() }, uEyeF: { value: new V3(x.face[0], x.face[2], -x.face[1]).applyAxisAngle(new V3(0, 1, 0), -F.th) }, uSlit: { value: 0.1 }, uEyeR: { value: x.eyeR } }; const all = { ...U, ...this.u };
    this.nose = new V3(x.nose[0], x.nose[2], -x.nose[1]); this.bare = [{ at: this.nose, r: 3.4 }, ...x.eyes.map(([a, b, c]) => ({ at: new V3(a, c, -b).addScaledVector(new V3(x.face[0], x.face[2], -x.face[1]), 1.6), r: x.eyeR * 1.12 }))];
    this.body = set(put(geo, material(BODY_VS, BODY_FS, all), 1, false)); this.hair = set(put(this.#hair(geo, keep, F), material(HAIR_VS, HAIR_FS, all, { side: THREE.DoubleSide }), 1, false));
    { const s = keep(new THREE.SphereGeometry(1, 26, 18)), g = keep(new THREE.InstancedBufferGeometry()); g.index = s.index; g.setAttribute('position', s.attributes.position); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(x.eyes.flatMap(([a, b, c], i) => [a, c, -b, i === 0 ? 1 : 0])), 4)); g.instanceCount = 2; g.boundingSphere = new THREE.Sphere(new V3(), 170); this.eyes = set(put(g, material(EYE_VS, EYE_FS, all), 1)); }
    this.head = new V3(x.head[0], x.head[2], -x.head[1]).applyMatrix4(M); this.open = 0; this.t = 0; this.twitch = 0; this.flick = 0; this.v = new V3();
  }
  /** Tufts of hair on the coat: evenly over the surface, each lies the way fur grows, from the nose backwards and down. */
  #hair(geo, keep) {
    const P = geo.attributes.position.array, N = geo.attributes.normal, K = geo.attributes.aKey, m = geo.attributes.aMat.array, ix = geo.index.array, r = rng(4711), A = [], B = [], C = [], D = [], a = new V3(), b = new V3(), c = new V3(), n = new V3(), p = new V3(), f = new V3(), q = new V3(), e1 = new V3(), e2 = new V3(), at = (v, i) => v.fromArray(P, i * 3); let left = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const [i0, i1, i2] = [ix[i], ix[i + 1], ix[i + 2]]; if (m[i0] > 1.5 || m[i1] > 1.5 || m[i2] > 1.5) continue; at(a, i0); at(b, i1); at(c, i2); left += e1.subVectors(b, a).cross(e2.subVectors(c, a)).length() / 2 / 5.4; if (a.y < 1.4) continue;
      while (left > r()) {
        left--; let u = r(), w = r(); if (u + w > 1) { u = 1 - u; w = 1 - w; } p.copy(a).addScaledVector(e1.subVectors(b, a), u).addScaledVector(e2.subVectors(c, a), w); n.set(N.getX(i0), N.getY(i0), N.getZ(i0)); const ky = K.getY(i0), light = m[i0] === 1 ? 1 : 0; if (light && r() < 0.4) continue; if (this.bare.some((e) => e.at.distanceTo(p) < e.r)) continue; const face = 1 - sstep(16, 44, this.nose.distanceTo(p));
        // which way the body runs here: towards larger k.y
        q.set(0, 0, 0); for (const [j, v] of [[i0, a], [i1, b], [i2, c]]) q.addScaledVector(v, K.getY(j)); const mean = (K.getY(i0) + K.getY(i1) + K.getY(i2)) / 3; f.copy(q).addScaledVector(a, -mean).addScaledVector(b, -mean).addScaledVector(c, -mean); if (f.lengthSq() < 1e-9) f.set(0, -1, 0); f.normalize(); f.y -= 0.45; f.addScaledVector(n, -f.dot(n)).normalize(); f.x += (r() - 0.5) * 0.5; f.z += (r() - 0.5) * 0.5; f.addScaledVector(n, -f.dot(n)).normalize();
        A.push(p.x, p.y, p.z, r() - 1.15 * face); B.push(n.x, n.y, n.z, K.getX(i0)); C.push(f.x, f.y, f.z, ky); D.push(light);
      }
    }
    // in no order, so that a quality step that draws fewer of them thins them out everywhere
    for (let i = D.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), swap = (L, w) => { for (let k = 0; k < w; k++) { const v = L[i * w + k]; L[i * w + k] = L[j * w + k]; L[j * w + k] = v; } }; swap(A, 4); swap(B, 4); swap(C, 4); swap(D, 1); }
    // one tuft: three pointed leaves side by side. x across, y along, z how far it stands off
    const V = [], I = []; for (const [x0, l, s] of [[-0.62, 0.86, 0.5], [0, 1, 0], [0.62, 0.8, 0.7]]) { const o = V.length / 3; V.push(x0 - 0.46, 0, s, x0 + 0.46, 0, s, x0 * 1.1 - 0.34, l * 0.55, s, x0 * 1.1 + 0.34, l * 0.55, s, x0 * 1.25, l, s); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); for (const [k, L, w] of [['iA', A, 4], ['iB', B, 4], ['iC', C, 4], ['iD', D, 1]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(L), w)); this.hairs = A.length / 4; g.instanceCount = this.hairs; g.boundingSphere = new THREE.Sphere(new V3(40, 20, 0), 170); return g;
  }
  /** How many tufts the quality step draws; far away a third is enough. */
  share(k, s) { this.hair.geometry.instanceCount = Math.round(this.hairs * k * (0.34 + 0.66 * sstep(AT.train + 80, AT.quilt, s))); }
  /** t: clock, h: seconds, s: metre of the car, car: its place, dawn: rose light on her back. Returns the breath, 0 to 1. */
  move(t, h, s, car, dawn, place) {
    const on = s > AT.lip && s < AT.quiltEnd + 80; this.body.visible = this.hair.visible = this.eyes.visible = on; if (!on) { this.open = 0; return 0; }
    const T = t % 4.0, breath = T < 1.8 ? sstep(0, 1.8, T) : 1 - sstep(1.8, 3.7, T), near = s > AT.tail - 130 && s < AT.quiltEnd, m = this.u.uCatMove.value, D = this.head.distanceTo(car); this.flick = Math.max(0, this.flick - h); if (near && this.flick <= 0) this.flick = 2.3 + 2.1 * Math.abs(Math.sin(t * 7.7)); const k = sstep(0.9, 0, this.flick);
    m.set(breath, Math.sin(t * 0.7) * 0.22 + Math.sin(t * 17) * 0.18 * k * k + (s > AT.tail - 160 && s < AT.tail + 40 ? 0.5 * Math.sin(t * 3.4) : 0), 0.5 * Math.sin(t * 38) * sstep(0.35, 0, Math.abs(this.flick - 1.1)), dawn);
    // our wind: nose and whiskers twitch when the car goes by below them. Fairy lights: warm light on the edge of her coat
    const wind = s > AT.turnEnd && s < AT.paws ? sstep(95, 40, D) : 0; this.u.uNose.value.x = h > 0 ? damp(this.u.uNose.value.x, wind, 5, h) : wind; this.u.uNose.value.y = sstep(AT.toysEnd - 400, AT.quilt, s) * (1 - 0.7 * sstep(AT.paws, AT.quiltEnd, s));
    // the eye: it opens when somebody comes round towards her face, follows the car, blinks, and falls shut again when he is past
    const want = s > AT.turnEnd - 74 && s < AT.face + 70 ? 1 : 0; this.open = h > 0 ? damp(this.open, want, want ? 2.6 : 3.2, h) : want; const see = this.u.uEyeSee.value; see.set(car.x, car.y + 1, car.z, this.open); this.u.uSlit.value = damp(this.u.uSlit.value, want ? 0.075 + 0.10 * sstep(60, 170, D) : 0.3, 3, h || 0.016); return breath;
  }
}
