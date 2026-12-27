// What turns at the fair: the big wheel with its gondolas, carousel, teacups, swings, the hammer that rings, the duck that bobs. All of it is reckoned from the clock, nothing is remembered, except the bell.
import * as THREE from 'three';
import * as SH from '../../shaders.js';
import { V3, TAU, damp, sstep } from '../../util.js';
import { PROP } from './look.js';
import { AT, WHEEL } from './shape.js';

const NUM = 16;
/** The corner program of the models with something done to the body first. */
const moved = (code, head = '') => { const a = 'vec3 p = position * iB.xyz, n = normalize(normal / iB.xyz + 1e-5); float c = cos(iA.w), s = sin(iA.w);'; if (!SH.PROP_VS.includes(a)) throw new Error('r10/rides.js: PROP_VS has changed'); return SH.PROP_VS.replace('void main() {', head + 'void main() {').replace(a, `vec3 p = position, n = normal; ${code} p *= iB.xyz; float c = cos(iA.w), s = sin(iA.w);`); };
const ROLL = '{ float ct = cos(uTurn), st = sin(uTurn); p.xy = vec2(p.x * ct - p.y * st, p.y * ct + p.x * st); n.xy = vec2(n.x * ct - n.y * st, n.y * ct + n.x * st); }';

export class Rides {
  /** back: the road is driven the other way (r10b), metres fall. */
  constructor(place, { put, keep, material }, uniforms, back = false) {
    this.back = back; const { course, props, kits } = place, a = course.row(AT.wheel, {}), geo = props.geo.wheel, g = keep(new THREE.InstancedBufferGeometry()), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(NUM), NUM); this.place = place; g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.boundingSphere = new THREE.Sphere(new V3(), 1); g.instanceCount = 1;
    this.hub = new V3(a.x, a.y + WHEEL.up, a.z); this.right = new V3(Math.cos(a.th), 0, Math.sin(a.th)); this.turn = { value: 0 }; buf.array.set([a.x, this.hub.y, a.z, a.th, 1, 1, 1, a.y, 1, 0.62, 0.25, 0, AT.wheel, 99, 1, 0]);
    this.wheel = put(g, material(moved(ROLL, 'uniform float uTurn;\n'), SH.propFS(PROP), { ...uniforms, uTurn: this.turn }, { side: THREE.DoubleSide }), 2, true);
    const all = (k) => (kits.by[k] ? kits.by[k].items.map((q, i) => ({ K: kits.by[k], i, q, yaw: q.yaw, y: q.y })) : []); this.gondolas = all('gondola'); this.round = [...all('carousel').map((o) => [o, 0.42]), ...all('teacups').map((o) => [o, -0.6]), ...all('swings').map((o) => [o, 0.95])]; this.duck = all('duck'); this.afloat = [...all('swan'), ...all('boat')]; this.sway = [...all('bigballoon')]; this.shots = all('shotcar'); this.hammer = kits.by.hammer?.items[0]; this.bell = 0; this.next = 0;
  }
  /** t: clock, h: seconds, s: metre of the car, N: the numbers of the shaders. */
  move(t, h, s, N) {
    const { kits, say } = this.place, slow = this.place.calm ? 0.5 : 1, w = (t * 0.15 * slow) % TAU; this.turn.value = w; this.wheel.visible = this.back ? s > AT.wheel - 60 && s < AT.wheel + 520 : s > 380 && s < AT.wheel + 60; const near = this.back ? (m, a, b) => s - m < a && m - s < b : (m, a, b) => m - s < a && s - m < b;                                     // the wheel: further away its lights are enough (air.js)
    if (near(AT.wheel, 1000, 40)) for (const o of this.gondolas) { const b = w + o.i * TAU / WHEEL.n, q = o.q, c = Math.cos(b) * WHEEL.r, sw = 0.05 * Math.sin(t * 1.1 + o.i); q.x = this.hub.x + this.right.x * c; q.z = this.hub.z + this.right.z * c; q.y = this.hub.y + Math.sin(b) * WHEEL.r; q.yaw = o.yaw + sw; kits.write(o.K, o.i); }
    for (const [o, v] of this.round) if (near(o.q.s, 700, 60)) { o.q.yaw = (o.yaw + t * v * slow) % TAU; kits.write(o.K, o.i); }
    for (const o of this.afloat) if (near(o.q.s, 260, 60)) { o.q.y = o.y + 0.07 * Math.sin(t * 1.4 + o.i * 2.1); o.q.yaw = o.yaw + 0.10 * Math.sin(t * 0.5 + o.i * 1.7); kits.write(o.K, o.i); }
    for (const o of this.duck) if (near(o.q.s, 700, 120)) { o.q.y = o.y + 0.45 * Math.sin(t * 1.1); o.q.yaw = o.yaw + 0.10 * Math.sin(t * 0.37); kits.write(o.K, o.i); }
    for (const o of this.sway) if (near(o.q.s, 900, 40)) { o.q.y = o.y + 1.2 * Math.sin(t * 0.33 + o.i * 2); o.q.x = (o.x ??= o.q.x) + 2.2 * Math.sin(t * 0.21 + o.i); o.q.yaw = o.yaw + t * 0.05; kits.write(o.K, o.i); }
    // the shot towers: up they go when we come near, down in a slow glide; otherwise they try it every eight seconds
    for (const o of this.shots) if (near(o.q.s, 600, 40)) { const q = (t / 8 + o.i * 0.37) % 1, up = q < 0.10 ? 0 : q < 0.24 ? 1 - (1 - (q - 0.10) / 0.14) ** 3 : 1 - sstep(0.30, 0.98, q); o.q.y = o.y + 34 * o.q.sy * up; kits.write(o.K, o.i); }
    // the hammer: somebody hits it just before we come, the scale climbs and the bell rings
    if (this.hammer && h > 0) { const d = (this.hammer.s - s) * (this.back ? -1 : 1); if (d > 0 && d < 46 && t > this.next) { this.next = t + 6; this.bell = 1; say?.('r7-bell', { volume: 0.5, rate: 2.1 }); } this.bell = damp(this.bell, 0, 0.9, h); } N.uBell.value = this.bell;
    N.uLaugh.value = (this.back ? 1 - sstep(AT.mouth, AT.mouth + 120, s) : sstep(AT.mouth - 230, AT.mouth - 60, s)) * (0.75 + 0.25 * Math.sin(t * 7));
  }
}
