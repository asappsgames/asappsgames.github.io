// Parachutes of orange and white silk. One shape for all of them: a dome of 32 stripes on its lines. Three carry the capsule home; the fourth comes down over the road and stays there, held up by the wind like a tent: one drives through it.
// Everything is reckoned from numbers that are set in every picture (home.js), nothing is remembered.
import * as THREE from 'three';
import { V3 } from '../../util.js';

const RINGS = 14, GORES = 32, STEPS = 64;
/* position: how far from the crown (0..1; above 1: on the lines, 2 at their end), angle 0..1, side of a line. iA: middle of the hem, radius. iB: where the lines meet, how far it has come down (0 dome, 1 lies over the road). iC: heading, seed, how much of it one sees, how much the wind plays with it */
const VS = /* glsl */`in vec4 iA, iB, iC; uniform float uRoadY; out vec3 vP, vN; out vec2 vU; out float vK; 
vec3 at(float u, float a) {
  float th = a * 6.2831853, t = uTime * 1.7 + iC.y * 9., R = iA.w, c = cos(th), s = sin(th); vec2 d = vec2(c, s); float w = u * 1.72, sc = 1. - .05 * smoothstep(.5, 1., u) * abs(sin(th * 16.)); vec3 dome = vec3(d * sin(w) * R * sc, cos(w) * R * .82 + R * .12); dome = dome.xzy; dome += vec3(sin(t + c * 3.), 0., cos(t * 1.1 + s * 3.)) * u * R * .02;
  if (iB.w < .001) return iA.xyz + dome;
  // over the road: x across, z along. The wind holds it up as an arch; both ends open like a mouth, what is left lies on the water
  vec2 q = d * u * R * vec2(.86, 1.02); float x = abs(q.x), arch = 10.2 * sqrt(max(1. - pow(x / 14.2, 2.6), 0.)), out_ = smoothstep(13., 17., x); float h = arch - 1.5 * out_ + 4.6 * smoothstep(R * .80, R, abs(q.y)) * exp(-x * x / 160.); float wave = (sin(q.y * .34 - t * 3.1 + q.x * .12) * .42 + sin(q.y * .13 + q.x * .31 + t * 2.3) * .38) * (1. - out_ * .8) * smoothstep(0., 6., h) * (1. + iC.w); h += wave * .55 + .25 * sin(x * 1.1 + t) * out_;
  float ch = cos(iC.x), sh = sin(iC.x); vec2 g = q + vec2(sin(q.y * .2 + t) * .3 * (1. - out_), 0.); vec3 flat_ = vec3(ch * g.x - sh * g.y, h, sh * g.x + ch * g.y), low = vec3(0., uRoadY, 0.); vec3 m0 = vec3(iB.x, 0., iB.z); vec3 A = iA.xyz + dome, B = m0 + low + flat_; float k = iB.w; k = clamp(k * 1.5 - .5 * (1. - u), 0., 1.); return mix(A, B, k * k * (3. - 2. * k)); }
void main() {
  float u = position.x, a = position.y; vU = vec2(u, a); vK = iC.z; if (iC.z < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (u > 1.) { vec3 r = at(1., a), p = mix(r, iB.xyz, u - 1.), e = normalize(uCam - p), t = normalize(cross(iB.xyz - r, e)); float D = length(uCam - p); p += t * position.z * max(.035, D * .0007) * step(iB.w, .02); vP = p; vN = e; gl_Position = iB.w > .02 ? vec4(2., 2., 2., 1.) : lay(p, 0.); return; }
  float e = .012; vec3 p = at(u, a), du = at(min(u + e, 1.), a) - at(max(u - e, .0), a), da = at(u, a + e) - at(u, a - e); vP = p; vN = normalize(cross(da, du) + 1e-6); gl_Position = lay(p, 0.);
}`;
const FS = /* glsl */`in vec3 vP, vN; in vec2 vU; in float vK; in float vH; uniform vec3 uSilkSun; out vec4 o; void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = normalize(uCam - vP), N = normalize(vN); if (vU.x > 1.) { o = vec4(sane(haze(vec3(.55, .50, .44) * (uAmb + uSunCol * .3), vec3(0.), vP)), 1.); return; }
  if (vU.x < .045) discard; float g = vU.y * 32., f = abs(fract(g) - .5), stripe = step(.5, fract(g * .5)); vec3 c = mix(vec3(.90, .86, .78), vec3(1., .24, .035), stripe); if (vU.x > .955) c = vec3(1., .24, .035); if (abs(vU.x - .52) < .02) c = vec3(.90, .86, .78);
  float seam = smoothstep(.47, .5, f), rib = smoothstep(.0, .012, abs(fract(vU.x * 9.) - .5) - .485); float ndv = abs(dot(N, V)), sun = dot(N, uSun), back = sun * dot(N, V) < 0. ? 1. : 0.;                                                       // back: the sun stands on the other side of the cloth and shines through it
  vec3 L = uAmb * (.55 + .30 * N.y) + uSunCol * (abs(sun) * mix(.75, .62, back) + .16) + uSilkSun * (.35 + .65 * ndv) * (.65 + .35 * back); vec3 col = c * L * (1. - .35 * seam) * (1. - .25 * rib); col += c * c * uSunCol * back * abs(sun) * .55; o = vec4(sane(haze(col, vec3(0.), vP)), 1.); }`;

export class Silk {
  constructor(place, { put, keep, material }, uniforms, n = 4) {
    const P = [], I = [], id = (r, k) => r * (STEPS + 1) + k; for (let r = 0; r <= RINGS; r++) for (let k = 0; k <= STEPS; k++) P.push(r / RINGS, k / STEPS, 0); for (let r = 0; r < RINGS; r++) for (let k = 0; k < STEPS; k++) I.push(id(r, k), id(r + 1, k), id(r, k + 1), id(r, k + 1), id(r + 1, k), id(r + 1, k + 1));
    for (let k = 0; k < GORES / 2; k++) { const o = P.length / 3; P.push(1.0001, k * 2 / GORES, -1, 1.0001, k * 2 / GORES, 1, 2, k * 2 / GORES, -1, 2, k * 2 / GORES, 1); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); for (const k of ['iA', 'iB', 'iC']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new V3(), 1); this.g = g; this.n = n;
    this.u = { uRoadY: { value: 0 }, uSilkSun: { value: new V3() } }; this.m = put(g, material(VS, FS, { ...uniforms, ...this.u }, { side: THREE.DoubleSide }), 2.5, true);
  }
  /** Number i: middle of its hem, radius, where its lines meet, how far it lies over the road (0..1), heading, how much one sees (0, 1), wind. */
  set(i, at, r, foot, down = 0, th = 0, on = 1, wind = 0) { const { iA, iB, iC } = this.g.attributes; iA.setXYZW(i, at.x, at.y, at.z, r); iB.setXYZW(i, foot.x, foot.y, foot.z, down); iC.setXYZW(i, th, (i * 0.37) % 1, on, wind); iA.needsUpdate = iB.needsUpdate = iC.needsUpdate = true; }
  /** first: number of the first one that is drawn, count: how many. */
  show(on) { this.m.visible = on; }
}
