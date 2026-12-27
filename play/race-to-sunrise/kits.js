// Many of a kind: every kind of thing is one draw call. All numbers of all things wait in one array; each frame only what the camera can see goes to the GPU.
// A thing: { x, y, z, yaw, sx, sy, sz, base (height of the road below it, for the mirror), col, seed, s, lat, dir, street (how much street light it gets), r?, from?, to? }
// s = metre it stands at (null: far scenery, shown while the car is between from and to).
import * as THREE from 'three';

const NUM = 16, SEE = 8;

export class Kits {
  /** turn: null, or the sum that turns metres round when the road is driven backwards. */
  constructor(scene, keep, turn = null) { this.turn = turn; this.scene = scene; this.keep = keep; this.all = []; this.by = {}; this.planes = [0, 1, 2].map(() => new THREE.Vector3()); this.stretch = 1; this.close = 1; }

  #buffer(geo, n) {
    const g = this.keep(new THREE.InstancedBufferGeometry()), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * NUM), NUM); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 0; return { g, buf, n: 0 };
  }
  /** range: metres ahead it is drawn. wet: metres ahead it is mirrored. far + farFrom: a simpler body beyond that distance, which also serves the mirror. */
  add(name, geo, material, items, { range = 700, order = 0, mirror = true, wet = 260, far = null, farFrom = 150 } = {}) {
    if (!geo.boundingSphere) geo.computeBoundingSphere(); items.sort((a, b) => ((a.s ?? 9e5) - (b.s ?? 9e5)) * (this.turn !== null && a.s !== null && b.s !== null ? -1 : 1));
    const n = items.length, K = { name, items, n, D: new Float32Array(n * NUM), S: new Float32Array(n * SEE), range, wet, farFrom, ball: geo.boundingSphere, wetCount: 0 };
    K.near = this.#buffer(geo, n); K.near.m = this.scene.put(K.near.g, material, order, far ? false : mirror);
    if (far) { K.far = this.#buffer(far, n); K.far.m = this.scene.put(K.far.g, material, order, false); K.mir = this.#buffer(far, n); K.mir.m = this.scene.put(K.mir.g, material, order, 'only'); }
    for (let i = 0; i < n; i++) this.write(K, i); this.all.push(K); return (this.by[name] = K);
  }
  /** Copies one thing's numbers into the arrays. Call it again after moving a thing. */
  write(K, i) {
    const q = K.items[i], c = K.ball, big = q.sy > 20, size = Math.max(q.sx, q.sy, q.sz), rad = q.r || (q.sign ? Math.hypot(q.sx, q.sy) * 0.55 : c.radius * (big ? 1 : size));
    const t = this.turn, sg = t === null ? 1 : -1, at = (m) => (t === null ? m : t - m), lo = q.from ?? -1e6, hi = q.to ?? 1e6;
    const D = K.D, S = K.S; let o = i * NUM; D[o++] = q.x; D[o++] = q.y; D[o++] = q.z; D[o++] = q.yaw; D[o++] = q.sx; D[o++] = q.sy; D[o++] = q.sz; D[o++] = q.base ?? 0; D[o++] = q.col.x; D[o++] = q.col.y; D[o++] = q.col.z; D[o++] = q.seed; D[o++] = q.s === null ? 0 : at(q.s); D[o++] = q.lat * sg; D[o++] = q.dir * sg; D[o] = q.street;
    o = i * SEE; S[o++] = q.x; S[o++] = q.y + (big ? q.sy / 2 : c.center.y * q.sy); S[o++] = q.z; S[o++] = big ? Math.hypot(q.sx, q.sz, q.sy) * 0.55 : rad + (q.sign ? 0 : c.center.length()); S[o++] = q.s === null ? 1e6 : at(q.s); S[o++] = t === null ? lo : t - hi; S[o++] = t === null ? hi : t - lo; S[o] = 0;
  }
  /** eye, planes: the camera. at: its metre on the course. back: metres behind it that still count. tunnel: [from, to] hides the town outside while inside. */
  /** How free a point stands among the things beside the road: distance to the middle of the nearest one, as a part of its size. Below about 0.6 it may be inside. */
  room(p) { let m = 9; for (const { S, n, name, items, ball } of this.all) if (name !== 'halo') for (let i = 0; i < n; i++) { const o = i * SEE, x = S[o] - p.x, z = S[o + 2] - p.z; if (Math.abs(x) > 14 || Math.abs(z) > 14) continue; const q = items[i]; m = Math.min(m, Math.hypot(x, S[o + 1] - p.y, z) / (ball.radius * Math.max(q.sx, q.sy, q.sz) + 0.4)); } return m; }
  cull(eye, dir, at, back, tunnel) {
    const inside = tunnel && at > tunnel[0] + 12 && at < tunnel[1] - 6, P = this.planes;
    for (const K of this.all) {
      const { D, S, n, near, far, mir } = K, A = near.buf.array, B = far?.buf.array, M = mir?.buf.array, reach = K.range * this.stretch, less = this.even ? Math.min(back, reach) : back, split = far ? K.farFrom * this.close : 1e9; let a = 0, b = 0, m = 0, w = 0;
      for (let i = 0; i < n; i++) {
        const o = i * SEE, s = S[o + 4], rad = S[o + 3], x = S[o] - eye.x, y = S[o + 1] - eye.y, z = S[o + 2] - eye.z, ds = s - at;
        if (at < S[o + 5] || at > S[o + 6]) continue; if (s < 9e5) { if (ds > reach + rad || ds < -less - rad) continue; if (inside && s < tunnel[1] - 20 && Math.abs(s - tunnel[0]) > 900) continue; } if (inside && s < tunnel[1]) continue;
        if (x * dir.x + y * dir.y + z * dir.z < -rad || x * P[0].x + y * P[0].y + z * P[0].z < -rad || x * P[1].x + y * P[1].y + z * P[1].z < -rad) continue;
        const from = i * NUM, wet = (this.even ? Math.abs(ds) : ds) < K.wet || s > 9e5;
        if ((this.even ? Math.abs(ds) : ds) > split) { const to = b++ * NUM; for (let k = 0; k < NUM; k++) B[to + k] = D[from + k]; } else { const to = a++ * NUM; for (let k = 0; k < NUM; k++) A[to + k] = D[from + k]; }
        if (wet) { if (M) { const to = m++ * NUM; for (let k = 0; k < NUM; k++) M[to + k] = D[from + k]; } else w = a; }
      }
      K.wetCount = w; this.#send(near, a); if (far) { this.#send(far, b); this.#send(mir, m); }
    }
  }
  #send(p, count) { p.n = count; p.g.instanceCount = count; p.m.visible = count > 0; if (count) { p.buf.clearUpdateRanges(); p.buf.addUpdateRange(0, count * NUM); p.buf.needsUpdate = true; } }
  /** The mirror pass draws only the nearest ones. */
  mirrorPass(on) { for (const K of this.all) if (!K.far) K.near.g.instanceCount = on ? K.wetCount : K.near.n; }
}
