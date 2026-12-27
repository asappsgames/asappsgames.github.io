// Many of a kind, like kits.js, but chosen by distance alone: on a road that folds back over itself the metre says little about what you can see.
// A thing: { x, y, z, yaw, sx, sy, sz, base (height of the road next to it, for the mirror), col, seed, s, lat, dir, street }. Up to four bodies per kind, from fine to coarse; the coarsest that fits goes into the mirror.
import * as THREE from 'three';

const NUM = 16;

export class Herd {
  constructor(put, keep) { this.put = put; this.keep = keep; this.all = []; this.by = {}; }
  #buffer(geo, n, material, order, mirror) {
    const g = this.keep(new THREE.InstancedBufferGeometry()), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * NUM), NUM); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 0; return { g, buf, m: this.put(g, material, order, mirror), n: 0, cap: n, idx: new Int32Array(n).fill(-1), sent: 0, lo: 1e9, peak: 0 };                    // idx: which things lie in the buffer; only what has changed is sent again
  }
  /** bodies: [[geometry, up to this distance], ...], the last distance is the range. wet: how far it is mirrored (0: not at all), with which of the bodies. most: how many of them can be seen at once. show: [from, to] metres of the car. */
  add(name, bodies, material, items, { order = 2, wet = 0, wetBody = bodies.length - 1, most = items.length, show = null } = {}) {
    if (!items.length) return null; const n = items.length, geo = bodies[0][0]; if (!geo.boundingSphere) geo.computeBoundingSphere(); const ball = geo.boundingSphere, K = { name, items, n, D: new Float32Array(n * NUM), S: new Float32Array(n * 4), ball, wet, show, bodies: bodies.map(([g, to], j) => ({ to, ...this.#buffer(g, Math.min([most].flat()[j] ?? [most].flat()[0], n), material, order, false) })) };
    if (wet) K.mir = this.#buffer(bodies[wetBody][0], Math.min([most].flat().at(-1), n), material, order, 'only'); for (let i = 0; i < n; i++) this.write(K, i); this.all.push(K); return (this.by[name] = K);
  }
  /** Copies one thing's numbers into the arrays. Call it again after moving a thing. */
  write(K, i) {
    for (const b of K.mir ? [...(K.bodies || []), K.mir] : K.bodies || []) { const k = b.idx.indexOf(i); if (k >= 0) b.idx[k] = -1; }
    const q = K.items[i], o = i * NUM, D = K.D, S = K.S, c = K.ball, big = Math.max(q.sx, q.sy, q.sz), co = q.col;
    D[o] = q.x; D[o + 1] = q.y; D[o + 2] = q.z; D[o + 3] = q.yaw; D[o + 4] = q.sx; D[o + 5] = q.sy; D[o + 6] = q.sz; D[o + 7] = q.base ?? q.y; D[o + 8] = co.x; D[o + 9] = co.y; D[o + 10] = co.z; D[o + 11] = q.seed; D[o + 12] = q.s ?? 0; D[o + 13] = q.lat ?? 99; D[o + 14] = q.dir ?? 1; D[o + 15] = q.street ?? 1;
    S[i * 4] = q.x; S[i * 4 + 1] = q.y + c.center.y * q.sy; S[i * 4 + 2] = q.z; S[i * 4 + 3] = q.r ?? (c.radius + Math.hypot(c.center.x, c.center.z)) * big;
  }
  /** eye, dir, planes: the camera. at: metre of the car. close: how far fine bodies are used. stretch: how far things are drawn. wet: is there a mirror at all. */
  cull(eye, dir, planes, at, { stretch, close, wet }) {
    const [p, q] = planes;
    for (const K of this.all) {
      const { D, S, n, bodies: L, mir } = K, last = L.length - 1; for (const b of L) { b.n = 0; b.lo = 1e9; } if (mir) { mir.n = 0; mir.lo = 1e9; } if (!K.show || (at > K.show[0] && at < K.show[1])) {
        const far = L[last].to * stretch, far2 = far * far, wet2 = wet && mir ? K.wet * K.wet : 0;
        for (let i = 0; i < n; i++) {
          const o = i * 4, x = S[o] - eye.x, y = S[o + 1] - eye.y, z = S[o + 2] - eye.z, r = S[o + 3], d2 = x * x + y * y + z * z; if (d2 > far2 && d2 > (far + r) * (far + r)) continue;
          if (x * dir.x + y * dir.y + z * dir.z < -r || x * p.x + y * p.y + z * p.z < -r || x * q.x + y * q.y + z * q.z < -r) continue; const from = i * NUM; let k = 0; while (k < last && d2 > (L[k].to * (k > 1 ? Math.max(close, 0.62) : close)) ** 2) k++;                          // the coarsest bodies stay far away, also on a slow computer
         
take(L[k], D, from, i); if (d2 < wet2) take(mir, D, from, i);
        }
      }
      for (const b of L) send(b); if (mir) send(mir);
    }
  }
}
/** On `low` some things take a smaller program (or the same one without what `low` leaves out anyway, defines: LOW). Only for what is never mirrored itself: the mirror has its own programs. */
export class Cheap {
  constructor(light) { this.fine = light.U.uFine; this.pairs = []; this.on = false; }
  pair(o, material) { this.pairs.push([o, o.material, material]); }
  set() { const on = this.fine.value < 0.5; if (on === this.on) return; this.on = on; for (const [o, full, small] of this.pairs) o.material = on ? small : full; }
}
function take(b, D, from, i) { const n = b.n; if (n >= b.cap) return; b.n = n + 1; if (b.idx[n] === i) return; b.idx[n] = i; if (n < b.lo) b.lo = n; const A = b.buf.array, to = n * NUM; for (let j = 0; j < NUM; j++) A[to + j] = D[from + j]; }
function send(b) { const n = b.n; b.g.instanceCount = n; b.m.visible = n > 0; if (n > b.peak) b.peak = n; if (b.lo < n) { b.buf.addUpdateRange(b.lo * NUM, (n - b.lo) * NUM); b.buf.needsUpdate = true; } }

/** Mountains all round, cut into pieces by direction, so that only what stands in the picture is drawn (and mirrored). Every piece keeps the outline of its floor plan, low and high: it is out of the picture when all these points lie beyond one edge of it. */
export class Round {
  /** part: { pos, index, s } of land.bin, s: 0 seen by night, 200 always, 400 in the morning. at: the point the directions are counted from. */
  constructor(geometry, part, at, make, sectors = 14) {
    const box = {}, { pos, index, s } = part;
    for (let i = 0; i < index.length; i += 3) { const a = index[i], x = pos[a * 3] - at.x, z = pos[a * 3 + 2] - at.z, k = Math.floor((Math.atan2(z, x) / Math.PI * 0.5 + 0.5) * sectors) % sectors + Math.min(s[a], s[index[i + 1]], s[index[i + 2]]); (box[k] ||= []).push(a, index[i + 1], index[i + 2]); }
    this.pieces = Object.entries(box).map(([k, list]) => {
      const g = new THREE.BufferGeometry(); for (const n in geometry.attributes) g.setAttribute(n, geometry.attributes[n]); g.setIndex(new THREE.BufferAttribute(new index.constructor(list), 1));
      let lo = 1e9, hi = -1e9; const pts = [...new Set(list)].map((a) => { const y = pos[a * 3 + 1]; lo = Math.min(lo, y); hi = Math.max(hi, y); return [pos[a * 3], pos[a * 3 + 2]]; }); return { m: make(g), when: Math.floor(k / 100) * 100, rim: hull(pts).flatMap(([x, z]) => [x, lo, z, x, hi, z]) };
    });
  }
  /** off: how far they have been moved along. morning: which of the groups. */
  cull(eye, dir, planes, off, morning) {
    const X = off.x - eye.x, Y = -eye.y, Z = off.y - eye.z, out = (rim, n) => { for (let i = 0; i < rim.length; i += 3) if ((rim[i] + X) * n.x + (rim[i + 1] + Y) * n.y + (rim[i + 2] + Z) * n.z > 0) return false; return true; };
    for (const q of this.pieces) q.m.visible = !(q.when === (morning ? 0 : 400) || out(q.rim, dir) || out(q.rim, planes[0]) || out(q.rim, planes[1]));
  }
}
function hull(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (list) => { const h = []; for (const q of list) { while (h.length > 1) { const [a, b] = [h[h.length - 2], h[h.length - 1]]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break; h.pop(); } h.push(q); } h.pop(); return h; };
  return p.length < 3 ? p : [...half(p), ...half(p.slice().reverse())];
}
