// Long meshes that follow the road: asphalt, kerbs and walls, arrow boards, wires. All are drawn in windows, so only the stretch around the car costs anything.
import * as THREE from 'three';
import { V3, clamp } from './util.js';

/** Cross sections for the right hand side: [metres out from the wall line, height, material of the piece that follows]. Materials: sideFS in shaders.js. */
export const PROFILES = {
  walk: [[0, -0.05, 0], [0, 0.16, 1], [13, 0.22, 0]],
  rail: [[0, 0, 0], [0.10, 0.34, 0], [0.17, 0.62, 2], [0.18, 0.74, 0], [0.22, 1.02, 0], [0.55, 1.04, 0], [0.62, -1.0, 0], [-2.2, -2.3, 0], [-8, -2.6, 9]],
  tube: [[0, 0, 0], [0.02, 0.22, 0], [0.55, 0.24, 3], [1.0, 1.4, 3], [1.05, 3.9, 5], [0.30, 5.5, 4], [-0.05, 5.95, 5], [-2.6, 7.2, 5], [-8.2, 7.7, 9]],
  edge: [[0, 0, 6], [0.02, 0.30, 0], [0.30, 0.34, 1], [4.2, 0.34, 0], [4.25, -2.6, 0], [-9.8, -3.0, 9]],
};

class Skin {                                                     // collects corners for the side shader, straight into the numbers the graphics chip gets (as lists they would leave 20 MB of waste behind)
  constructor(room) { this.n = 0; this.rows = []; this.#grow(room); }
  #grow(room) { const more = (k, T, n) => { const a = new T(n * room); if (this[k]) a.set(this[k]); this[k] = a; }; more('P', Float32Array, 12); more('N', Float32Array, 12); more('R', Float32Array, 16); more('M', Uint8Array, 4); more('I', Uint32Array, 6); this.room = room; }
  /** How many corners of triangles there are so far. */
  get length() { return this.n * 6; }
  /** pts: four corners; n: their normal; rs: 16 numbers, four for each corner. Both may be used again for the next face. */
  quad(pts, n, rs, m, turn) {
    if (this.n === this.room) this.#grow(this.room * 2); const { P, N, R, M, I } = this, q = this.n++, o = q * 4, i = q * 6;
    for (let c = 0; c < 4; c++) { const v = pts[c], a = (o + c) * 3, b = (o + c) * 4; P[a] = v.x; P[a + 1] = v.y; P[a + 2] = v.z; N[a] = n.x; N[a + 1] = n.y; N[a + 2] = n.z; for (let k = 0; k < 4; k++) R[b + k] = rs[c * 4 + k]; M[o + c] = m; }
    I[i] = o; I[i + 1] = o + (turn ? 2 : 1); I[i + 2] = o + (turn ? 1 : 2); I[i + 3] = o + 1; I[i + 4] = o + (turn ? 2 : 3); I[i + 5] = o + (turn ? 3 : 2);
  }
  mesh() {
    const g = new THREE.BufferGeometry(), { n } = this, own = (a, k) => (a.length === n * k ? a : a.slice(0, n * k)), I = own(this.I, 6); g.setAttribute('position', new THREE.BufferAttribute(own(this.P, 12), 3)); g.setAttribute('normal', new THREE.BufferAttribute(own(this.N, 12), 3));
    g.setAttribute('aR', new THREE.BufferAttribute(own(this.R, 16), 4)); g.setAttribute('aM', new THREE.BufferAttribute(own(this.M, 4), 1)); g.setIndex(new THREE.BufferAttribute(n * 4 > 65535 ? I : new Uint16Array(I), 1)); return { g, rows: this.rows };
  }
}

export function roadMesh(course) {
  const cols = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1]; let lines = 0, cells = 0; for (const [a, b] of course.road.asphalt) { const n = Math.round((b - a) / 3); lines += n + 1; cells += n; } const V = lines * 7, P = new Float32Array(V * 3), N = new Float32Array(V * 3), R = new Float32Array(V * 2), W = new Float32Array(V), I = V > 65535 ? new Uint32Array(cells * 36) : new Uint16Array(cells * 36), rows = [], p = new V3(), r = new V3(), u = new V3(), f = new V3(); let v = 0, e = 0;
  for (const [a, b] of course.road.asphalt) {
    const n = Math.round((b - a) / 3), base = v;
    for (let i = 0; i <= n; i++) {
      const s = a + (b - a) * i / n, hw = course.hw(s), left = course.edge(s, -1), right = course.edge(s, 1);
      for (const c of cols) { const lat = c * (c < 0 ? left : right); course.place(s, lat, 0, p, r, u, f); P[v * 3] = p.x; P[v * 3 + 1] = p.y; P[v * 3 + 2] = p.z; N[v * 3] = u.x; N[v * 3 + 1] = u.y; N[v * 3 + 2] = u.z; R[v * 2] = s; R[v * 2 + 1] = lat; W[v++] = hw; }
      if (i < n) { rows.push([s, e]); for (let j = 0; j < 6; j++) { const q = base + i * 7 + j; I[e++] = q; I[e++] = q + 1; I[e++] = q + 7; I[e++] = q + 1; I[e++] = q + 8; I[e++] = q + 7; } }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('aR', new THREE.BufferAttribute(R, 2)); g.setAttribute('aW', new THREE.BufferAttribute(W, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, rows };
}

/** road.sides: { from, to, step, profile, side: -1 | 1 | both when left out, inner: true to stand at the edge of the main road instead of the outer wall }. In the order of the road. */
export function sideMesh(course) {
  let quads = 0; const a = new V3(), b = new V3(), c = new V3(), d = new V3(), e1 = new V3(), e2 = new V3(), n = new V3(), runs = [];
  for (const run of course.road.sides) { const k = Math.round((run.to - run.from) / run.step); for (let i = 0; i < k; i++) runs.push([run.from + (run.to - run.from) * i / k, run.from + (run.to - run.from) * (i + 1) / k, run]); } runs.sort((x, y) => x[0] - y[0]);
  for (const [, , run] of runs) quads += ((typeof run.profile === 'string' ? PROFILES[run.profile] : run.profile).length - 1) * (run.side ? 1 : 2); const K = new Skin(Math.max(1, quads)), pts = [a, b, c, d], rs = new Array(16).fill(0.5), both = [-1, 1], L = [-1], Rr = [1];
  for (const [sa, sb, run] of runs) {
    const prof = typeof run.profile === 'string' ? PROFILES[run.profile] : run.profile; K.rows.push([sa, K.length]);
    for (const sd of run.side ? (run.side < 0 ? L : Rr) : both) {
      const wa = run.inner ? course.hw(sa) : course.edge(sa, sd), wb = run.inner ? course.hw(sb) : course.edge(sb, sd); let v = 0;
      for (let j = 0; j < prof.length - 1; j++) {
        const p0 = prof[j], p1 = prof[j + 1], x0 = p0[0], h0 = p0[1], m = p0[2], x1 = p1[0], h1 = p1[1], len = Math.hypot(x1 - x0, h1 - h0);
        course.place(sa, sd * (wa + x0), h0, a); course.place(sa, sd * (wa + x1), h1, b); course.place(sb, sd * (wb + x0), h0, c); course.place(sb, sd * (wb + x1), h1, d);
        e1.subVectors(b, a); e2.subVectors(c, a); n.crossVectors(e1, e2).normalize().multiplyScalar(sd);
        rs[0] = rs[4] = sa; rs[8] = rs[12] = sb; rs[1] = sd * (wa + x0); rs[5] = sd * (wa + x1); rs[9] = sd * (wb + x0); rs[13] = sd * (wb + x1); rs[2] = rs[10] = h0; rs[6] = rs[14] = h1; rs[3] = rs[11] = v; rs[7] = rs[15] = v + len; K.quad(pts, n, rs, m, sd < 0); v += len;
      }
    }
  }
  return K.mesh();
}

/** Arrow boards outside the bends. road.boards: [from, to, side, height of the foot] */
export function boardMesh(course) {
  const K = new Skin(64), u = new V3(), f = new V3(), r = new V3(), at = (s, sd, h) => course.place(s, sd * (course.edge(s, sd) + 0.42), h, new V3());
  for (const [a, b, sd, foot] of course.road.boards) for (let s = a; s < b; s += 4) {
    K.rows.push([s, K.length]); course.place(s, 0, 0, new V3(), r, u, f); const n = r.clone().multiplyScalar(-sd), h0 = foot, h1 = foot + 0.8;
    K.quad([at(s, sd, h0), at(s, sd, h1), at(s + 4, sd, h0), at(s + 4, sd, h1)], n, [s, sd * 9, 0.38, 0, s, sd * 9, 1.18, 0, s + 4, sd * 9, 0.38, 0, s + 4, sd * 9, 1.18, 0], 7, sd < 0);
  }
  return K.mesh();
}

/** wires: { s, a: [x, y, z], b: [x, y, z], r, base, col } */
export function wireMesh(wires) {
  wires.sort((x, y) => x.s - y.s); const n = wires.length, P = new Float32Array(n * 12), A = new Float32Array(n * 16), B = new Float32Array(n * 16), C = new Float32Array(n * 12), I = new Uint32Array(n * 6), rows = [];
  wires.forEach((w, i) => {
    for (let k = 0; k < 4; k++) { P.set([(k & 1) - 0.5, (k >> 1) - 0.5, 0], (i * 4 + k) * 3); A.set([...w.a, w.r], (i * 4 + k) * 4); B.set([w.b[0] - w.a[0], w.b[1] - w.a[1], w.b[2] - w.a[2], w.base], (i * 4 + k) * 4); C.set([w.col.x, w.col.y, w.col.z], (i * 4 + k) * 3); }
    I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); rows.push([w.s, i * 6]);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('iA', new THREE.BufferAttribute(A, 4)); g.setAttribute('iB', new THREE.BufferAttribute(B, 4)); g.setAttribute('iC', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, rows };
}

/** Draws only the rows between metre a and b. */
export function windowTo({ g, rows }, a, b) {
  const find = (s) => { let lo = 0, hi = rows.length; while (lo < hi) { const m = (lo + hi) >> 1; if (rows[m][0] < s) lo = m + 1; else hi = m; } return lo; };
  const i = clamp(find(a) - 1, 0, rows.length - 1), j = find(b), start = rows[i][1], end = j >= rows.length ? g.index.count : rows[j][1]; g.setDrawRange(start, Math.max(0, end - start));
}
