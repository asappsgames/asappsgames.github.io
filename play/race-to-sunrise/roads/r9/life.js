// Small life of Launch site, and what answers to the car: the saucer that wakes, a rover that races along the shoulder, lamps that wave when the rocket rises, pelicans, sparks in the hall.
import * as THREE from 'three';
import { V3, clamp, damp, sstep, rng } from '../../util.js';
import { AT } from './shape.js';
import { SAUCER, lamps } from './plan.js';

/* lamps in hands: points of light that sway, each in its own time. iA: place, number */
const LAMP_VS = /* glsl */`in vec4 iA; uniform float uCheer; out vec2 vQ; out vec3 vC; void main() { float k = iA.w, on = smoothstep(k * .75, k * .75 + .25, uCheer), t = uTime * (2.6 + 1.6 * fract(k * 7.)) + k * 40.; vec3 p = iA.xyz + vec3(sin(t) * .42, abs(cos(t)) * .28 * on, cos(t * .7) * .25) * on; vec4 v = viewMatrix * vec4(p, 1.); float D = length(v.xyz); vQ = position.xy; vC = mix(vec3(1., .52, .18), vec3(1., .72, .42), fract(k * 3.)) * on * exp(-D * .0016) * smoothstep(2., 9., D); v.xy += position.xy * (.42 + D * .0034); vH = 1.; gl_Position = on < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * v; }`;
const LAMP_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * (k * k * .55 + 3.2 * smoothstep(.30, .12, r)), 0.); }';

export class Life {
  constructor(place, { put, keep, material }, uniforms) {
    const quad = keep(new THREE.PlaneGeometry(2, 2)), g = keep(new THREE.InstancedBufferGeometry()), r = rng(77); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(lamps), 4)); g.instanceCount = lamps.length / 4; g.boundingSphere = new THREE.Sphere(new V3(), 1);
    this.lamps = put(g, material(LAMP_VS, LAMP_FS, uniforms, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), 16, false); this.lamps.visible = false;
    const find = (k, tag) => { const K = place.kits.by[k], i = K.items.findIndex((q) => q.tag === tag); return { K, i, q: K.items[i], y: K.items[i].y }; }; this.saucer = find('saucer', 2); this.rover = find('rover', 3); this.place = place; this.up = 0; this.spin = 0; this.lead = -30; this.arc = 0;
    this.flock = Array.from({ length: 11 }, (_, i) => ({ row: (i + 1) >> 1, side: i % 2 ? 1 : -1, size: 2.1 + 0.4 * r(), phase: i * 0.09 + r() * 0.05 })); place.birds = this.flock.map((b) => ({ x: 0, y: -99, z: 0, yaw: 0, size: b.size, phase: b.phase })); this.p = new V3();
  }
  /** t: clock, h: seconds, s: metre of the car, lat: its place, N: the numbers of the shaders, L: the launch. */
  move(t, h, s, lat, N, L) {
    const { place, saucer: S, rover: R, p } = this, { course, kits } = place, fx = place.fx;
    N.uCheer.value = h > 0 ? damp(N.uCheer.value, L.T > 0.2 ? 1 : 0, 1.6, h) : L.T > 0.2 ? 1 : 0; this.lamps.visible = N.uCheer.value > 0.01 && s > AT.camp - 200;
    // the saucer: it wakes 170 m before us, stands in the air over its room while we slide past, and turns its light after us
    if (s < 900) { const want = s > SAUCER.s - 175 && s < SAUCER.s + 420 ? 1 : 0; this.up = h > 0 ? damp(this.up, want, want ? 1.5 : 0.6, h) : want; const u = this.up; this.spin += h * (0.05 + 1.5 * u); N.uWakeUp.value = u; const q = S.q; q.yaw = this.spin; q.y = S.y + u * (9.5 + 0.7 * Math.sin(t * 1.3)); kits.write(S.K, S.i); course.place(Math.min(s + 14, SAUCER.s + 60), lat, 0, p); place.beam(4, q.x, q.y + 1.2, q.z, p.lerp(this.foot ||= course.place(SAUCER.s, SAUCER.lat, 0, new V3()), 0.35), 34, 6 * u); }
    // the rover waits beside the way of the crawler, races along with us for a while and falls behind, waving its flag
    if (s > AT.land && s < AT.trench) { const from = AT.touch + 60, to = AT.crawler - 60, on = s > from - 40 && s < to + 60; if (!on) this.lead = 26; else this.lead -= h * (s < to - 120 ? 4.5 : 26); const m = clamp(s + this.lead, from - 10, to + 40), q = R.q, side = -1 * -1, l = side * (course.edge(m, side) + 2.3); course.place(m, l, 0, p); q.x = p.x; q.z = p.z; q.y = p.y - 0.05 + 0.05 * Math.abs(Math.sin(t * 17)); q.s = m; q.yaw = course.th(m) + 0.06 * Math.sin(t * 5); q.base = p.y; kits.write(R.K, R.i); }
    // pelicans glide over the surf in a row, and climb when the engines light
    { const on = s > AT.trenchEnd - 60 && s < AT.steam; place.flock.visible = on; if (on) { const up = L.T > 0 ? L.T * L.T * 2.4 : 0; this.flock.forEach((b, i) => { const m = clamp(s + 120 + 40 * Math.sin(t * 0.13) - b.row * 5.5, AT.trenchEnd, AT.pad - 30), B = place.birds[i]; course.place(m, -(30 + 9 * Math.sin(t * 0.21) + b.side * b.row * 3.4), 0, p); B.x = p.x; B.z = p.z; B.y = 9 + 1.6 * Math.sin(t * 0.8 + b.row * 0.5) + up; B.yaw = course.th(m); }); } }
    // somebody welds high up in the hall
    if (h > 0 && fx && s > AT.hall - 60 && s < AT.hallEnd) { this.arc -= h; if (this.arc < 0) { this.arc = 0.03; const k = Math.sin(t * 2.1) + Math.sin(t * 5.3) > 0.2; if (k) for (const [m, l, y] of [[AT.hall + 96, -21, 34], [AT.hall + 166, 22, 26]]) if (m > s) { course.place(m, l, 0, p); for (let i = 0; i < 3; i++) fx.spark(p.x, p.y + y, p.z, (fx.fx() - 0.5) * 5, 1 + fx.fx() * 3, (fx.fx() - 0.5) * 5, 1.6 + fx.fx(), p.y, 0.05 + fx.fx() * 0.04); } } }
  }
}
