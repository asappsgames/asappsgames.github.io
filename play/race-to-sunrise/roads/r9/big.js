// The great things that move: the dishes that turn after the car, the rocket itself. They use the materials of the models (propFS), only their corners are moved differently.
import * as THREE from 'three';
import * as SH from '../../shaders.js';
import { V3, clamp, damp, lerp, sstep } from '../../util.js';
import { PROP } from './look.js';
import { DISHES } from './shape.js';

const NUM = 16, PIVOT = 0.86;
/** The corner program of the models with something done to the body first. */
const moved = (code, head = '') => { const a = 'vec3 p = position * iB.xyz, n = normalize(normal / iB.xyz + 1e-5); float c = cos(iA.w), s = sin(iA.w);'; if (!SH.PROP_VS.includes(a)) throw new Error('r9/big.js: PROP_VS has changed'); return SH.PROP_VS.replace('void main() {', head + 'void main() {').replace(a, `vec3 p = position, n = normal; ${code} p *= iB.xyz; float c = cos(iA.w), s = sin(iA.w);`); };
const TILT = `{ float ct = cos(iD.z), st = sin(iD.z); p = vec3(p.x, p.y * ct + p.z * st + ${PIVOT.toFixed(2)}, p.z * ct - p.y * st); n = vec3(n.x, n.y * ct + n.z * st, n.z * ct - n.y * st); }`;                              // the bowl nods round its bearings

class Many {                                                     // a few of a kind, all numbers new in every picture
  constructor(geo, n, material, put, keep, mirror) { const g = this.g = keep(new THREE.InstancedBufferGeometry()), buf = this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * NUM), NUM); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.boundingSphere = new THREE.Sphere(new V3(), 1); this.m = put(g, material, 2, mirror); this.n = 0; }
  begin() { this.n = 0; } add(...v) { this.buf.array.set(v, this.n++ * NUM); } end() { this.g.instanceCount = this.n; this.m.visible = this.n > 0; this.buf.needsUpdate = this.n > 0; }
}
export class Dishes {
  /** small: more of them far out in the salt: [x, z, radius]. */
  constructor(place, { put, keep, material }, uniforms, small) {
    const { course, props } = place, still = material(SH.PROP_VS, SH.propFS(PROP), uniforms, { side: THREE.DoubleSide }), nod = material(moved(TILT), SH.propFS(PROP), uniforms, { side: THREE.DoubleSide }); this.course = course; const all = DISHES.length + small.length;
    this.parts = [0, 1].map((k) => ['foot', 'yoke', 'bowl'].map((n) => new Many(props.geo[`dish${k}_${n}`], k ? all : 6, n === 'bowl' ? nod : still, put, keep, false))); this.wet = ['foot', 'yoke', 'bowl'].map((n) => new Many(props.geo[`dish1_${n}`], all, n === 'bowl' ? nod : still, put, keep, 'only'));
    const p = new V3(); this.list = DISHES.map(([s, lat, r]) => { course.place(s, lat, 0, p); return { x: p.x, z: p.z, r, s }; }); for (const [x, z, r] of small) this.list.push({ x, z, r, s: null }); this.list.forEach((d, i) => { d.az = i * 1.3; d.el = 0.5; d.seed = (i * 0.618) % 1; d.vA = 0; d.vE = 0; });
  }
  /** They look at the car while it is near, otherwise all together at one place in the sky that wanders. h: seconds. cam: the camera's place. */
  move(t, h, car, rest) {
    for (const d of this.list) {
      const dx = car.x - d.x, dz = car.z - d.z, far = Math.hypot(dx, dz), near = 1 - sstep(d.r * 5, d.r * 9, far), a1 = Math.atan2(dx, -dz), a0 = rest + 0.25 * Math.sin(t * 0.07), want = near > 0.02 ? a1 : a0, tilt = lerp(0.80, clamp(1.45 - d.r * 0.5 / Math.max(far, 1), 0.9, 1.32), near); let e = want - d.az; e -= Math.round(e / 6.28319) * 6.28319;
      const quick = lerp(0.25, 1.0, near); if (h > 0) { d.vA = damp(d.vA, clamp(e * 2.2, -quick, quick), 3, h); d.az += d.vA * h; d.el = damp(d.el, tilt, 1.4, h); } else { d.az = want; d.el = tilt; }
    }
  }
  window(cam, dir, planes, on, stretch, wet) {
    for (const L of [...this.parts, this.wet]) for (const p of L) p.begin(); if (on) for (const d of this.list) {
      const x = d.x - cam.position.x, z = d.z - cam.position.z, r = d.r * 1.5, D = Math.hypot(x, z); if (D > 2600 * stretch || x * dir.x + z * dir.z < -r || x * planes[0].x + z * planes[0].z < -r - 20 || x * planes[1].x + z * planes[1].z < -r - 20) continue; const near = D < 230 * Math.max(0.6, stretch) && d.s !== null ? 0 : 1;
      for (const [L, k] of [[this.parts[near], 1], [this.wet, wet ? 1 : 0]]) if (k) L.forEach((p, i) => p.add(d.x, 0, d.z, i ? d.az : 0, d.r, d.r, d.r, 0, 1, 0.55, 0.2, d.seed, d.s ?? -1e4, 99, i === 2 ? d.el : 1, 0));
    } for (const L of [...this.parts, this.wet]) for (const p of L) p.end();
  }
}
/** The rocket that flies: one body, a place and three axes. */
export class Rocket {
  /** body, low: names of its models (r9b: the booster that comes home). */
  constructor(place, { put, keep, material }, uniforms, body = 'rocket', low = 'rocket_low') {
    this.u = { uAt: { value: new V3() }, uUp: { value: new V3(0, 1, 0) }, uAx: { value: new V3(1, 0, 0) }, uTint: { value: new V3() } }; const head = 'uniform vec3 uAt, uUp, uAx, uTint;\n';
    const vs = SH.PROP_VS.replace(/in vec4 iA, iB, iC, iD;/, '').replace(/void main\(\) \{[\s\S]*$/, `${head}void main() { vec3 X = uAx, Y = uUp, Z = cross(X, Y) / max(length(X), .01), p = position; vec3 w = uAt + X * p.x + Y * p.y + Z * p.z; vN = X * normal.x + Y * normal.y + Z * normal.z; vP = w; vec2 t = normalize(vec2(-normal.z, normal.x) + 1e-5); vF = vec2(dot(p.xz, t), p.y); vM = aMat; vA = aAO; vK = aKey; vC = uTint; vSeed = .37; vR = vec4(0., 99., p.y, 0.); gl_Position = lay(w, 1.8); }`);
    this.near = put(place.props.geo[body], material(vs, SH.propFS(PROP), { ...uniforms, ...this.u }), 2, false); this.far = put(place.props.geo[low], this.near.material, 2, false); this.mir = put(place.props.geo[low], this.near.material, 2, 'only');
  }
  set(at, up, side, tint, D, big) { const { uAt, uUp, uAx, uTint } = this.u; uAt.value.copy(at); uAx.value.copy(side).addScaledVector(up, -side.dot(up)).normalize().multiplyScalar(big); uUp.value.copy(up).multiplyScalar(big); uTint.value.copy(tint); this.near.visible = D < 900; this.far.visible = D >= 900; }
}
