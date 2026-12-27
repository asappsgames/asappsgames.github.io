// The wind. It blows from the front right; gusts cross the land as fronts that one sees coming (GUSTS, uFront), then they push car, trees and leaves. Rags of cloud before the moon, later the black lid that lifts; leaves by the thousand.
import * as THREE from 'three';
import { V3, keyed, lerp, rng, sstep } from '../../util.js';
import { AT, GUSTS, blow } from './shape.js';
import { FLY_VS, FLY_FS } from './storm.js';

/** Which way the wind goes, radians from straight on in the direction of driving (3.1: into our faces, 4.7: to the left, 6.3: with us). At the end it turns and carries everything up into the light. */
const TURN = [[-300, 5.75], [40, 5.1], [320, 4.05], [5600, 4.05]];
/** How many leaves (0..1), old metres. */
const MANY = [[-3700, 1], [-300, 1], [40, 0.95], [300, 0.8], [560, 0.5], [900, 0.42], [1100, 0.35], [1146, 0.35], [1158, 0], [1186, 0], [1200, 0.4], [1640, 0.55], [2240, 0.6], [2260, 0.7], [2700, 0.6], [2830, 0.28], [3560, 0.28], [3588, 0], [3732, 0], [3745, 0.35], [4120, 0.3], [4240, 0.5], [4300, 0.75], [4760, 0.75], [4900, 0.4], [5700, 0.4]];
export class Gale {
  constructor(place, { put, keep, material }, U) {
    this.place = place; this.course = place.course; const n = this.all = 1500, r = rng(77), quad = keep(new THREE.PlaneGeometry(2, 2)), g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, () => r())), 4)); g.boundingSphere = new THREE.Sphere(new V3(), 1); g.instanceCount = 700;
    this.fly = put(g, material(FLY_VS, FLY_FS, U, { side: THREE.DoubleSide }), 3.6, false); this.x = 0; this.z = -1; this.k = 1; this.p = new V3(); this.scud = [0, 0]; const th = this.course.th(3200) + Math.PI + 4.05; this.breeze = [Math.sin(th), -Math.cos(th)];
  }
  move(t, h, s, N, wrap) {
    const { course, place, p } = this, calm = place.calm, dt = Math.max(0, h), th = course.th(s) + Math.PI, a = th + keyed(TURN, s), gx = Math.sin(a), gz = -Math.cos(a); let push = 0, side = 0;
    const F = N.uFront.value; F[0].w = F[1].w = 0; let i = 0; for (const [at, sd, k] of GUSTS) { const d = s - at; if (d > 300 || d < -130) continue; const b = blow(-d) * k; if (b > push) { push = b; side = -sd; } if (i > 1) continue; course.place(at, 0, 0, p); const q = course.th(at) + Math.PI, dx = Math.cos(q) * -sd * 0.78 - Math.sin(q) * 0.62, dz = Math.sin(q) * -sd * 0.78 + Math.cos(q) * 0.62; F[i++].set(dx, dz, p.x * dx + p.z * dz - 0.55 * d, k * sstep(300, 230, d) * (1 - sstep(-70, -130, d))); }
    const flutter = 0.5 * Math.sin(t * 0.8) * Math.sin(t * 0.37 + 1) + 0.25 * Math.sin(t * 1.9), rx = Math.cos(th), rz = Math.sin(th); this.x = gx; this.z = gz; this.k = 1 + 0.35 * flutter + 0.9 * push; const top = (calm ? 0.45 : 1) * (s < 300 ? 2.6 : 2.1); N.uGale.value.set((gx * this.k + rx * side * push * 1.6) * top, (gz * this.k + rz * side * push * 1.6) * top); N.uBreeze.value.set(this.breeze[0], this.breeze[1]);
    // leaves: where the wind has carried them. At the end it lifts them
    const D = N.uDrift.value, w = (calm ? 4 : 9) * this.k, up = lerp(-1.4, 4.6, sstep(330, -150, s)); D.x += (gx * w + rx * side * push * 16) * dt; D.z += (gz * w + rz * side * push * 16) * dt; D.y += up * dt; N.uMoved.value.set(wrap.y, 0, wrap.z); N.uHow.value.set(keyed(MANY, s) * (calm ? 0.4 : 1), course.y(s) - 1.2, lerp(0.5, 3.2, sstep(420, -300, s))); this.fly.visible = N.uHow.value.x > 0.01;
    // the sky
    this.scud[0] += gx * dt * 0.075 * (calm ? 0.4 : 1); this.scud[1] += gz * dt * 0.075 * (calm ? 0.4 : 1); const dark = s > AT.dark; N.uScud.value.set(-this.scud[0], -this.scud[1], 0, dark ? 1 : 0); N.uLid.value.set(dark ? 0 : 1 - 0.25 * sstep(-900, -1500, s), keyed([[-1300, 0.42], [-420, 0.27], [-100, 0.21], [300, 0.165], [800, 0.135], [1170, 0.12]], s), keyed([[-420, 1], [0, 0.9], [400, 0.7], [1170, 0.55]], s)); this.push = push * side;
  }
  /** Quality: how many leaves there are at most. */
  share(k) { this.fly.geometry.instanceCount = k > 1 ? this.all : k < 0.8 ? 380 : 760; }
}
