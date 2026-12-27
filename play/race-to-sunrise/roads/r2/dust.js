// What is in the air of the desert: sand behind the wheels, sheets of dust in the storm, smoke and steam of the train, grains that fly past, glows around moving lamps.
import * as THREE from 'three';
import * as G from './glsl.js';
import { V3, TAU, clamp, lerp, rng } from '../../util.js';

const PUFFS = 520, GRAINS = 900, GLOWS = 26, BEAMS = 8, SIZE = 18, ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, OVER = { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor };

export class Air {
  /** tools: put, keep, material of place.js */
  constructor({ put, keep, material }) {
    const quad = keep(new THREE.PlaneGeometry(2, 2)), dyn = (n, w) => new THREE.InstancedBufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage), many = (n, names) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); for (const k of names) g.setAttribute(k, dyn(n, 4)); g.instanceCount = 0; return g; }; this.fx = rng(41);
    this.puffs = many(PUFFS, ['iA', 'iB', 'iC']); this.X = new Float32Array(PUFFS * SIZE); this.i = 0; this.order = []; put(this.puffs, material(G.PUFF_VS, G.PUFF_FS, {}, OVER), 14.5, false);          // x y z  vx vy vz  age life  size0 size1  r g b cover  turn ground  rise drag
    this.glows = many(GLOWS, ['iA', 'iB']); this.n = 0; put(this.glows, material(G.GLOW_VS, G.GLOW_FS, {}, ADD), 12.5, false);
    const cone = keep(new THREE.CylinderGeometry(0.03, 1, 1, 20, 1, true)); cone.translate(0, -0.5, 0); const bg = this.cones = keep(new THREE.InstancedBufferGeometry()); bg.index = cone.index; bg.setAttribute('position', cone.attributes.position); bg.setAttribute('normal', cone.attributes.normal); bg.setAttribute('iA', dyn(BEAMS, 4)); bg.setAttribute('iB', dyn(BEAMS, 4)); bg.setAttribute('iC', dyn(BEAMS, 1)); bg.instanceCount = 0; this.b = 0; put(bg, material(G.BEAM_VS, G.BEAM_FS, {}, { ...ADD, side: THREE.DoubleSide }), 13.5, false);
    const g = this.grains = many(GRAINS, ['iA']), r = rng(6), a = g.attributes.iA.array; for (let i = 0; i < a.length; i++) a[i] = r(); this.run = new V3(); this.grain = { uRun: { value: this.run }, uVel: { value: new V3() }, uLit: { value: new V3() }, uAhead: { value: new V3() }, uK: { value: 0 } }; this.grainM = put(g, material(G.GRAIN_VS, G.GRAIN_FS, this.grain, { ...ADD, side: THREE.DoubleSide }), 18.5, false);
  }
  /** The visible light of one car's lamps. k: how thick the air is. */
  beam(x, y, z, dx, dy, dz, length, width, k) { if (this.b >= BEAMS || k < 0.01) return; const i = this.b++, P = this.cones.attributes; P.iA.setXYZW(i, x, y, z, length); P.iB.setXYZW(i, dx, dy, dz, width); P.iC.setX(i, k); }
  clear() { this.X.fill(0); }
  /** A puff that only stands there for this frame (the body of a dust devil). */
  still(x, y, z, size, r, g, b, a, turn, ground) { (this.fixed ||= []).push([x, y, z, size, r, g, b, a, turn, ground]); }
  puff(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, ground, rise = 0.3, drag = 2) { const q = this.X, i = (this.i = (this.i + 1) % PUFFS) * SIZE; q[i] = x; q[i + 1] = y; q[i + 2] = z; q[i + 3] = vx; q[i + 4] = vy; q[i + 5] = vz; q[i + 6] = 1e-4; q[i + 7] = life; q[i + 8] = s0; q[i + 9] = s1; q[i + 10] = r; q[i + 11] = g; q[i + 12] = b; q[i + 13] = a; q[i + 14] = this.fx() * TAU; q[i + 15] = ground; q[i + 16] = rise; q[i + 17] = drag; }
  /** A soft glow for this frame. fade: how fast it is lost in the dust with distance. */
  glow(x, y, z, size, r, g, b, fade = 0.004) { if (this.n >= GLOWS) return; const j = this.n++ * 4, A = this.glows.attributes.iA.array, B = this.glows.attributes.iB.array; A[j] = x; A[j + 1] = y; A[j + 2] = z; A[j + 3] = size; B[j] = r; B[j + 1] = g; B[j + 2] = b; B[j + 3] = fade; }
  shift(dx, dz) { const q = this.X; for (let i = 0; i < q.length; i += SIZE) { q[i] += dx; q[i + 2] += dz; } }

  /** eye, ahead: the camera. wind: metres a second. storm: 0..1 how thick the air is with grains. lit: colour of the light on them. */
  flush(h, eye, ahead, eyeV, wind, storm, lit) {
    const q = this.X, P = this.puffs.attributes, a = P.iA.array, b = P.iB.array, c = P.iC.array, O = this.order; let n = 0; O.length = 0;
    for (let k = 0; k < PUFFS; k++) { const i = k * SIZE; if (!q[i + 6] || q[i + 6] >= q[i + 7]) continue; q[i + 6] += h; if (q[i + 6] >= q[i + 7]) continue; const d = Math.exp(-q[i + 17] * h); q[i + 3] = wind.x + (q[i + 3] - wind.x) * d; q[i + 4] = q[i + 4] * d + q[i + 16] * h; q[i + 5] = wind.z + (q[i + 5] - wind.z) * d; q[i] += q[i + 3] * h; q[i + 1] += q[i + 4] * h; q[i + 2] += q[i + 5] * h; O.push(i); }
    const far = (i) => (q[i] - eye.x) * ahead.x + (q[i + 1] - eye.y) * ahead.y + (q[i + 2] - eye.z) * ahead.z; O.sort((x, y) => far(y) - far(x));                                                   // far ones first: they cover each other
    for (const i of O) { const t = q[i + 6] / q[i + 7], j = n * 4, e = 1 - (1 - t) * (1 - t); if (far(i) < -q[i + 9]) continue; a[j] = q[i]; a[j + 1] = q[i + 1]; a[j + 2] = q[i + 2]; a[j + 3] = lerp(q[i + 8], q[i + 9], e); b[j] = q[i + 10]; b[j + 1] = q[i + 11]; b[j + 2] = q[i + 12]; b[j + 3] = q[i + 13] * Math.min(1, t * 8) * (1 - t) * (1 - t * 0.5); c[j] = q[i + 14] + t * 0.6; c[j + 1] = q[i + 15]; c[j + 2] = q[i + 14] * 0.37; c[j + 3] = q[i + 14] * 0.71 + t * 0.06; n++; }
    if (this.fixed?.length) { for (const f of this.fixed) { if (n >= PUFFS) break; const j = n++ * 4; a[j] = f[0]; a[j + 1] = f[1]; a[j + 2] = f[2]; a[j + 3] = f[3]; b[j] = f[4]; b[j + 1] = f[5]; b[j + 2] = f[6]; b[j + 3] = f[7]; c[j] = f[8]; c[j + 1] = f[9]; c[j + 2] = f[8] * 0.13; c[j + 3] = f[8] * 0.21; } this.fixed.length = 0; }
    this.#send(this.puffs, n); this.#send(this.glows, this.n); this.n = 0; this.cones.instanceCount = this.b; for (const k of ['iA', 'iB', 'iC']) this.cones.attributes[k].needsUpdate = this.b > 0; this.b = 0; const u = this.grain; u.uK.value = storm; this.grainM.visible = storm > 0.02; this.grains.instanceCount = Math.round(GRAINS * clamp(storm * 1.4, 0, 1)); u.uLit.value.copy(lit); u.uAhead.value.copy(ahead); u.uVel.value.set(wind.x * 1.6 - eyeV.x, -0.5 - eyeV.y, wind.z * 1.6 - eyeV.z).clampLength(3, 80); const r = this.run; r.x = (r.x + (eyeV.x - wind.x * 1.6) * h) % 2600; r.y = (r.y + (eyeV.y + 0.5) * h) % 800; r.z = (r.z + (eyeV.z - wind.z * 1.6) * h) % 2600;
  }
  #send(g, n) { g.instanceCount = n; if (n) for (const k in g.attributes) if (k[0] === 'i') { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
}
