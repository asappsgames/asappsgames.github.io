// Small life of Midnight fair: friendly ghosts that peep out of the walls and wave, one that flies ahead of us, a coaster train that races along on its own rails, lamps on the pier that go out one after the other, search lights.
import * as THREE from 'three';
import { V3, clamp, damp, lerp, sstep, rng } from '../../util.js';
import { AT } from './shape.js';
import { LAMPS } from './look.js';
import { GHOSTS } from './plan.js';
import { floorAt } from './land.js';

/* a sheet with two round eyes: its hem swims, one side of it is an arm that waves. iA: place, heading. iB: size, seed, how much of it one sees, how it waves */
const GHOST_VS = /* glsl */`in vec4 iA, iB; out vec3 vP, vN, vL; out vec3 vG; void main() { vec3 p = position; float k = iB.y * 40., t = uTime * 2.1 + k, low = smoothstep(1.4, .1, p.y), arm = smoothstep(.45, .95, p.x) * smoothstep(1.7, 1.0, p.y) * smoothstep(.2, .7, p.y); p.x += (sin(t + p.y * 2.6) * .10 + sin(t * 1.7 + p.z * 3.) * .05) * low; p.z += cos(t * .9 + p.y * 2.2) * .12 * low; p.y += arm * iB.w * (.75 + .30 * sin(uTime * 9. + k)); p.x += arm * iB.w * .25; p.y += .10 * sin(t * .8);
  vL = p; vG = vec3(iB.z, iB.y, iB.w); float c = cos(iA.w), s = sin(iA.w); vec3 q = p * iB.x; vP = vec3(c * q.x - s * q.z, q.y, s * q.x + c * q.z) + iA.xyz; vN = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z); gl_Position = iB.z < .01 ? vec4(2., 2., 2., 1.) : lay(vP, iA.y - 2.); }`;
const GHOST_FS = /* glsl */`in vec3 vP, vN, vL, vG; out vec4 o; void main() { vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float e = pow(1. - sat(dot(N, V)), 1.8), up = smoothstep(-.1, 1.2, vL.y); vec3 c = mix(vec3(.35, .95, .85), vec3(.75, .55, 1.25), fract(vG.y * 3.7)); float a = (.30 + .70 * e) * mix(.25, 1., up); vec3 g = c * (.34 + 1.15 * e) + vec3(.55, .60, .62) * .30 * up;
  if (vL.z > .0) { vec2 q = vec2(abs(vL.x) - .30, vL.y - 1.50); float blink = max(.10, smoothstep(.0, .05, abs(fract(uTime * .23 + vG.y * 5.) - .5) - .012)), eye = smoothstep(1., .86, length(q * vec2(1., .72 / blink)) / .165), mouth = smoothstep(1., .85, length(vec2(vL.x, vL.y - 1.02) * vec2(1., .8)) / (.13 + .06 * vG.z)), shine = smoothstep(1., .7, length(q - vec2(-.05, .07)) / .05), cheek = smoothstep(.16, .04, length(vec2(abs(vL.x) - .52, vL.y - 1.20))); float d = max(eye, mouth); g = mix(g + vec3(.9, .15, .35) * cheek * .8, vec3(.015, .01, .03), d); a = mix(a, .95, d); g += vec3(1.6) * shine * eye; }
  a *= vG.x; o = vec4(sane(haze(g * (.8 + .2 * sin(uTime * 1.3 + vG.y * 9.)), vec3(0.), vP)) * a, a); }`;
/* strings of little lamps along all the paths of the fair: from the wheel and from the coaster one looks down on them. One draw call. iA: place, number */
const DOT_VS = LAMPS + /* glsl */`in vec4 iA; out vec2 vQ; out vec3 vC; void main() { float k = iA.w, h = fract(k * .6180), r = fract(k * .2713 + .1); vec4 v = viewMatrix * vec4(iA.xyz, 1.); float D = length(v.xyz), run = .60 + .40 * step(.5, fract((floor(k) - floor(uTime * 5.)) / 6. * 1.5)); vec3 c = r < .62 ? vec3(1., .62, .26) : r < .74 ? vec3(1., .16, .20) : r < .86 ? vec3(.14, .90, .78) : vec3(1., .22, .52); vQ = position.xy; vC = c * run * lampOn(k) * smoothstep(3., 14., D) * exp(-D * .0011) * smoothstep(h * .8, h * .8 + .1, uWake); v.xy += position.xy * (.26 + D * .0030); vH = 1.; gl_Position = vC.r + vC.g < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * v; }`;
const DOT_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * (k * k * .40 + 3.4 * smoothstep(.42, .16, r)), 0.); }';
/** Places of the lamps: along five paths on each side of the road and across from path to path, hanging a little between their poles. */
function strings(course) {
  const L = [], p = new V3(), add = (s, sd, d, q) => { const y = floorAt(course, s, sd, d); if (y < 0.7) return; course.place(s, 0, 0, p); const a = course.row(s, {}), l = sd * (course.edge(s, sd) + d); L.push(a.x + Math.cos(a.th) * l, y + 3.4 - 0.9 * Math.abs(Math.sin(q)), a.z + Math.sin(a.th) * l, L.length / 4 + 1); };
  for (const [a, b, first] of [[-330, 500, 24], [504, 1226, 13], [1640, 2180, 70], [2480, 3850, 13]]) for (const sd of [-1, 1]) { for (const [j, d0] of [13, 27, 45, 68, 94].entries()) if (d0 >= first) for (let s = a + j * 2; s < b; s += 5.4 + j * 0.5) add(s, sd, d0 + 5 * Math.sin(s / 37 + j * 2 + sd), s / 21 * Math.PI); for (let s = a + 20, i = 0; s < b; s += 47 + 13 * (i++ % 3)) for (let d = first; d < 96; d += 4.6) add(s + 0.22 * d * (i % 2 ? 1 : -1), sd, d, d / 18 * Math.PI); }
  return L;
}
const LOST = AT.dark + 90;                                        // from here on the lamps go out

export class Life {
  /** back: the road is driven the other way (r10b), metres fall. */
  constructor(place, { put, keep, material }, uniforms, rides, back = false) {
    this.back = back;
    const { course, kits, props } = place, r = rng(31), geo = props.geo.ghost, g = keep(new THREE.InstancedBufferGeometry()), n = GHOSTS.length; g.index = geo.index; g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal); this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.B = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new V3(), 1);
    this.ghosts = put(g, material(GHOST_VS, GHOST_FS, uniforms, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 14, true); this.ghosts.visible = false; this.seed = GHOSTS.map(() => r()); this.place = place; this.course = course; this.p = new V3(); this.rides = rides;
    { const L = strings(course), quad = keep(new THREE.PlaneGeometry(2, 2)), d = keep(new THREE.InstancedBufferGeometry()); d.index = quad.index; d.setAttribute('position', quad.attributes.position); d.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(L), 4)); d.instanceCount = this.count = L.length / 4; d.boundingSphere = new THREE.Sphere(new V3(), 1); this.dots = put(d, material(DOT_VS, DOT_FS, uniforms, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), 12.5, false); }
    this.train = kits.by.train.items.map((q, i) => ({ q, i })); this.lead = 0; this.lampsOut = []; for (const [k, dim] of [['halo', 1]]) { const K = kits.by[k]; K.items.forEach((q, i) => { if (q.s !== null && q.s > LOST - 40 && q.s < AT.finish + 700) this.lampsOut.push({ K, i, q, col: q.col.clone(), at: LOST + 40 + (AT.finish - LOST - 60) * r(), on: true }); }); }
  }
  /** t: clock, h: seconds, s: metre of the car, lat, N: the numbers of the shaders, after: seconds since the finish. */
  move(t, h, s, lat, N) {
    const { place, course, A, B, p } = this, calm = place.calm;
    this.dots.visible = this.back ? s < AT.dark && !(s < AT.mouth && s > 1500) : (s > 400 && s < AT.mouth) || (s > AT.ghostEnd - 200 && s < AT.dark);
    // the ghosts
    const on = s > AT.mouth - 120 && s < AT.maze + 40; this.ghosts.visible = on; if (on) {
      GHOSTS.forEach(([m, sd, y], i) => { let q, l, hh, show, wave = 0, size = 1.15 + 0.35 * this.seed[i]; const th = (mm) => course.th(mm);
        if (!sd) { q = this.back ? Math.min(AT.ghostEnd - 10, Math.max(s - 25 - 5 * Math.sin(t * 0.7), AT.mouth - 40)) : Math.max(AT.mouth + 24, Math.min(s + 25 + 5 * Math.sin(t * 0.7), AT.ghostEnd + 46)); l = 4.4 * Math.sin(q * 0.021); hh = 3.4 + 0.9 * Math.sin(t * 1.3); show = 0.85; wave = 0.5 + 0.5 * Math.sin(t * 0.8); size = 1.5; }                                     // this one flies ahead, looks back at us and waits at the end
        else { q = m; const d = this.back ? s - m : m - s, k = sstep(74, 44, d) * (1 - sstep(4, -6, d)); show = 0.2 + 0.75 * k; if (d > 90 || d < -14) show = 0; l = sd * (course.hw(m) + lerp(1.5, -1.3, k)); hh = y * 0.8 + 0.25 + 0.2 * Math.sin(t * 1.7 + i); wave = k; }
        course.place(q, l, hh, p); A.setXYZW(i, p.x, p.y, p.z, th(q) + (this.back ? Math.PI : 0) + (sd ? -sd * 0.45 * (this.back ? -1 : 1) : 0.3 * Math.sin(t * 0.9))); B.setXYZW(i, size, this.seed[i], show, wave); }); A.needsUpdate = B.needsUpdate = true; }
    // the train: it waits at the foot of the lift, climbs beside us and races us down, always a little ahead or behind
    if (s > AT.lift - 200 && s < AT.coasterEnd + 60) { const from = AT.lift + 34, to = AT.coasterEnd - 24, want = this.back ? (s > to + 26 ? to : clamp(s - 20 - 12 * Math.sin(s * 0.011), from, to)) : s < from - 26 ? from : clamp(s + 20 + 12 * Math.sin(s * 0.011), from, to), way = this.back ? -1 : 1; this.at = h > 0 && this.at !== undefined && Math.abs(want - this.at) < 60 ? damp(this.at, want, 2.2, h) : want; const K = place.kits.by.train; for (const { q, i } of this.train) { const m = this.at - way * i * 3.9, l = course.hw(m) + 1.95; course.place(m, l, 0.10 + 0.03 * Math.abs(Math.sin(t * 23 + i)), p); q.x = p.x; q.y = p.y; q.z = p.z; q.s = m; q.base = p.y; q.yaw = course.th(m) + (this.back ? Math.PI : 0); q.lat = l; K.write && place.kits.write(K, i); } }
    // the lamps
    if (s > LOST - 500 && !this.back) for (const o of this.lampsOut) { const want = s < o.at; if (want !== o.on) { o.on = want; o.q.col.copy(o.col).multiplyScalar(want ? 1 : 0); place.kits.write(o.K, o.i); } }
    // search lights at the wheel and at the top of the coaster
    if (place.beams.visible) { const S = this.spots ||= [[640, -70, 0], [AT.wheel + 70, -70, 1], [AT.wheel + 60, 64, 2], [AT.crest - 40, -50, 3], [AT.crest + 30, 56, 4], [AT.duck, 60, 5]].map(([m, l, k]) => { const o = course.place(m, l, 0, new V3()); o.y = 3; return [o, k]; }); for (const [o, k] of S) { const a = t * (calm ? 0.10 : 0.22) + k * 1.9, w = 0.42; p.set(o.x + Math.cos(a) * w * 90, o.y + 90, o.z + Math.sin(a) * w * 90); place.beam(k, o.x, o.y, o.z, p, 210, 11); } }
  }
}
