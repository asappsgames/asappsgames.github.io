// The mason of Old town: builds houses when the road loads, exactly along the street, bends included. One mesh, drawn in windows of the road.
// It gives walls and roofs only; windows, doors, lamps and all that hangs on a wall are pieces (town.bin) that it asks the plan to hang up.
// While it builds it writes down the skyline: how high the houses stand on both sides, metre by metre. The shaders take the shadows of the low sun from that (sunAt in glsl.js).
//
// Corners of the mesh: aR (s, lat, metres above the street, metres along the wall), aC (tint, seed), aW (width and height of that wall), aM (material, occlusion)
import * as THREE from 'three';
import { V3, clamp } from '../../util.js';

export const M = { PLASTER: 0, RUBBLE: 1, ASHLAR: 2, TILES: 3, SOFFIT: 4, TRIM: 5, FLOOR: 6, KERB: 7, VAULT: 8, QUAY: 9, EARTH: 10, FAR: 11, STEPS: 12, COBBLE: 13 };
export const FLOOR = 3.15, CLEAR = 0.36;                         // height of a storey; metres between the line cars slide along and the wall behind it (the kerb stands there)

/** Collects flat faces, house by house, straight into the numbers the graphics chip gets: as lists, and with one little array per corner, the stones of this town left 80 MB of waste behind, all within a quarter of a second. */
export class Heap {
  /** room: about how many corners it will be; if there are more, it grows. */
  constructor(room = 4096) { this.n = this.ni = this.first = 0; this.fine = new Float64Array(24); /* the normals of the last eight corners, not rounded yet: see soften() */ this.room = 0; this.rows = []; this.I = new Uint32Array(Math.ceil(room * 1.52)); this.#grow(room); }
  #grow(room) { for (const [k, T, w] of [['P', Float32Array, 3], ['N', Int8Array, 3], ['R', Float32Array, 4], ['C', Uint8Array, 4], ['W', Float32Array, 2], ['M', Uint8Array, 2]]) { const a = new T(room * w); if (this[k]) a.set(this[k]); this[k] = a; } this.room = room; }
  begin(s) { this.first = this.ni; this.at = s; }
  end() { if (this.ni > this.first) this.rows.push([this.at, this.first, this.ni]); }
  /** p: 3 or 4 corners [x, y, z, s, lat, h, u, occlusion] in a row round the face; n: the side it is seen from. */
  face(p, n, m, c, w = ONE) {
    const o = this.n, k = p.length, a = p[0], b = p[1], d = p[2], cx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), cy = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), cz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]), turn = cx * n.x + cy * n.y + cz * n.z < 0;
    if (o + k > this.room) this.#grow(Math.ceil(this.room * 1.6)); if (this.ni + 9 > this.I.length) { const a = new Uint32Array(Math.ceil(this.I.length * 1.6)); a.set(this.I); this.I = a; } const { P, N, R, C, W, M, I, fine } = this, nx = n.x, ny = n.y, nz = n.z, rx = Math.round(nx * 127), ry = Math.round(ny * 127), rz = Math.round(nz * 127), c0 = c[0] * 255, c1 = c[1] * 255, c2 = c[2] * 255, c3 = c[3] * 255, w0 = w[0], w1 = w[1];
    for (let i = 0; i < k; i++) { const q = p[i], v = o + i, j = v * 3, r = v * 4, e = v * 2; P[j] = q[0]; P[j + 1] = q[1]; P[j + 2] = q[2]; N[j] = rx; N[j + 1] = ry; N[j + 2] = rz; const f = (v & 7) * 3; fine[f] = nx; fine[f + 1] = ny; fine[f + 2] = nz; R[r] = q[3]; R[r + 1] = q[4]; R[r + 2] = q[5]; R[r + 3] = q[6]; C[r] = c0; C[r + 1] = c1; C[r + 2] = c2; C[r + 3] = c3; W[e] = w0; W[e + 1] = w1; M[e] = m; M[e + 1] = (q[7] ?? 1) * 255; }
    let e = this.ni; for (let i = 1; i < k - 1; i++) { I[e++] = o; I[e++] = o + i + (turn ? 1 : 0); I[e++] = o + i + (turn ? 0 : 1); } this.ni = e; this.n = o + k;
  }
  /** The corners a and b share the mean of their normals. Both among the last eight. */
  join(a, b) { const { N, fine: F } = this, p = (a & 7) * 3, q = (b & 7) * 3, x = F[p] + F[q], y = F[p + 1] + F[q + 1], z = F[p + 2] + F[q + 2], l = Math.hypot(x, y, z) || 1; F[p] = F[q] = x / l; F[p + 1] = F[q + 1] = y / l; F[p + 2] = F[q + 2] = z / l; a *= 3; b *= 3; N[a] = N[b] = Math.round(x / l * 127); N[a + 1] = N[b + 1] = Math.round(y / l * 127); N[a + 2] = N[b + 2] = Math.round(z / l * 127); }
  mesh() {
    this.rows.sort((a, b) => a[0] - b[0]); let all = 0; const rows = this.rows.map(([s, a, b]) => { const at = all; all += b - a; return [s, at]; }), { n } = this, I = n > 65535 ? new Uint32Array(all) : new Uint16Array(all), g = new THREE.BufferGeometry(), f = (k, w, norm = false) => new THREE.BufferAttribute(this[k].subarray(0, n * w), w, norm); let at = 0; for (const [, a, b] of this.rows) { I.set(this.I.subarray(a, b), at); at += b - a; }
    g.setAttribute('position', f('P', 3)); g.setAttribute('normal', f('N', 3, true)); g.setAttribute('aR', f('R', 4)); g.setAttribute('aC', f('C', 4, true)); g.setAttribute('aW', f('W', 2)); g.setAttribute('aM', f('M', 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); for (const k of ['P', 'N', 'R', 'C', 'W', 'M']) this[k] = null; this.rows = []; this.I = null; return { g, rows };          // the stones stand: what they were made of can go
  }
}
const ONE = [1, 1], CORNERS = Array.from({ length: 64 }, () => [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]); let at_ = 0;
// What a house needs for a moment only is always the same, too: the list of corners of a face, a direction, a size. 6,000 houses with new ones each left 20 MB of waste
const Q = [[], [], [], [0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0, 0]], SIZE = [0.5, 0.5], VECS = Array.from({ length: 32 }, () => new V3()); let vi = 0;
function quad(a, b, c, d, e) { const n = arguments.length, q = Q[n]; q[0] = a; q[1] = b; q[2] = c; if (n > 3) q[3] = d; if (n > 4) q[4] = e; return q; }
const size = (a, b) => { SIZE[0] = a; SIZE[1] = b; return SIZE; }, vec = (x, y, z) => VECS[vi = (vi + 1) & 31].set(x, y, z);
const copy = (v) => { const q = CORNERS[at_ = (at_ + 1) & 63]; for (let i = 0; i < 8; i++) q[i] = v[i]; return q; };

/** What the shaders know about the street, one column every 2 m: rows 0..2 the nearest lamps (place, strength), row 3 skyline (height left, right, distance of the walls left, right), row 4 direction of the street, its height, half width. */
export class Skyline {
  constructor(course) {
    const n = this.n = Math.ceil(course.length / 2) + 1; this.S0 = course.S0; this.D = new Float32Array(n * 4 * 5); const r = {};
    for (let i = 0; i < n; i++) { course.row(this.S0 + i * 2, r); this.D.set([r.y, r.y, r.hw + r.exL + CLEAR, r.hw + r.exR + CLEAR], (n * 3 + i) * 4); this.D.set([Math.sin(r.th), Math.cos(r.th), r.y, r.hw], (n * 4 + i) * 4); }
  }
  col(s) { return clamp(Math.round((s - this.S0) / 2), 0, this.n - 1); }
  wall(side, a, b, top, lat) { for (let i = this.col(a); i <= this.col(b); i++) { const o = (this.n * 3 + i) * 4, k = side > 0 ? 1 : 0; this.D[o + k] = Math.max(this.D[o + k], top); this.D[o + 2 + k] = lat; } }
  /** lamps: [{ s, x, y, z, k }]. Three nearest per column; a lamp has faded out at 16 m, so nobody sees them change. */
  lamps(list) {
    const p = list.slice().sort((a, b) => a.s - b.s); let lo = 0; for (let i = 0; i < this.n; i++) { const s = this.S0 + i * 2; while (lo < p.length && p[lo].s < s - 24) lo++; const near = []; for (let j = lo; j < p.length && p[j].s < s + 24; j++) near.push(p[j]); near.sort((a, b) => Math.abs(a.s - s) - Math.abs(b.s - s)); for (let k = 0; k < 3; k++) { const L = near[k]; if (L) this.D.set([L.x, L.y, L.z, L.k], (this.n * k + i) * 4); } }
  }
  texture() { const t = new THREE.DataTexture(this.D, this.n, 5, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }
}

// plaster and shutters. Light like stone that has seen a thousand summers
export const TINTS = {
  noble: [[0.62, 0.50, 0.33], [0.56, 0.36, 0.17], [0.60, 0.44, 0.26], [0.52, 0.27, 0.16], [0.64, 0.56, 0.44]],
  lane: [[0.58, 0.36, 0.15], [0.55, 0.24, 0.14], [0.62, 0.49, 0.30], [0.50, 0.20, 0.10], [0.64, 0.52, 0.27], [0.40, 0.40, 0.27], [0.62, 0.57, 0.48], [0.56, 0.31, 0.20]],
  sea: [[0.66, 0.46, 0.18], [0.62, 0.24, 0.13], [0.68, 0.60, 0.46], [0.30, 0.42, 0.46], [0.58, 0.33, 0.28], [0.68, 0.52, 0.24], [0.42, 0.46, 0.34], [0.64, 0.36, 0.16]],
};
export const SHUTTERS = [[0.035, 0.115, 0.070], [0.045, 0.105, 0.150], [0.130, 0.060, 0.028], [0.115, 0.130, 0.100], [0.150, 0.030, 0.022], [0.050, 0.150, 0.145]];

export class Mason {
  /** plan: where pieces are hung up (add); r: seeded numbers. room: see Heap. */
  constructor(plan, course, room = 206000) { this.plan = plan; this.course = course; this.heap = new Heap(room); this.sky = new Skyline(course); this.r = plan.r; this.row = {}; this.fronts = []; this.lanterns = []; }
  between(a, b) { return a + (b - a) * this.r(); }
  pick(a) { return a[Math.floor(this.r() * a.length) % a.length]; }
  /** World place at metre s, lat to the right. The street does not lean for houses. */
  spot(s, lat) { const r = this.course.row(s, this.row); return [r.x + Math.cos(r.th) * lat, r.y, r.z + Math.sin(r.th) * lat]; }

  /** One house. a, b: front corners { x, z, s, lat, y (street) }, seen from the street a is on the left hand or on the right, n says where the street is. top: height of the eaves. */
  house({ a, b, n, top, depth = 9, tint, seed = this.r(), wall = M.PLASTER, roof = 'gable', foot = null, pitch = 0.40, over = 0.55, belt = true, noble = false, plain = false, at = null }) {
    const H = this.heap, dx = b.x - a.x, dz = b.z - a.z, w = Math.hypot(dx, dz), t = { x: dx / w, z: dz / w }, c = [...tint, seed], ya = foot ?? a.y, yb = foot ?? b.y, low = foot === null ? -1.4 : 0, hh = [w, top - (ya + yb) / 2]; H.begin(at ?? (a.s + b.s) / 2);
    const P = (u, d, y, h, uu = u, o = 1) => { const k = u / w, q = CORNERS[at_ = (at_ + 1) & 63]; q[0] = a.x + t.x * u - n.x * d; q[1] = y; q[2] = a.z + t.z * u - n.z * d; q[3] = a.s + (b.s - a.s) * k; q[4] = a.lat + (b.lat - a.lat) * k; q[5] = h; q[6] = uu; q[7] = o; return q; }, /* always the same 64 corners in turn: a face takes its numbers out at once */ g = (u) => ya + (yb - ya) * u / w, up = vec(0, 1, 0), nv = vec(n.x, 0, n.z), back = vec(-n.x, 0, -n.z), left = vec(-t.x, 0, -t.z), right = vec(t.x, 0, t.z);
    H.face(quad(P(0, 0, ya + low, low), P(w, 0, yb + low, low), P(w, 0, top, top - yb), P(0, 0, top, top - ya)), nv, wall, c, hh);
    const ridge = top + depth / 2 * pitch, sw = wall === M.PLASTER && seed < (foot === null ? 0.45 : 0.16) ? M.RUBBLE : wall; // a side wall that was never meant to be seen is often bare stone
    for (let i = 0; i < 2; i++) { const u = i ? w : 0, nn = i ? right : left; H.face(roof === 'gable' ? quad(P(u, 0, g(u) + low, low, 0), P(u, depth, g(u) + low, low, depth), P(u, depth, top, top - g(u), depth), P(u, depth / 2, ridge, ridge - g(u), depth / 2), P(u, 0, top, top - g(u), 0)) : quad(P(u, 0, g(u) + low, low, 0), P(u, depth, g(u) + low, low, depth), P(u, depth, top, top - g(u), depth), P(u, 0, top, top - g(u), 0)), nn, sw, c, size(depth, hh[1])); }
    H.face(quad(P(0, depth, ya + low, low), P(w, depth, yb + low, low), P(w, depth, top, top - yb), P(0, depth, top, top - ya)), back, sw, c, hh);
    if (roof === 'hip' || roof === 'turned' || roof === 'shed') { // four slopes to a short ridge; a ridge that runs away from the street; one slope
      const e = 0.35, y0 = top + 0.02, tc = [0.40 + 0.22 * seed, 0.155 + 0.07 * this.r(), 0.075 + 0.03 * this.r(), seed], nn = (x, y, z) => vec(x, y, z).normalize(), q = Math.hypot(1, pitch), A = P(-e, -e, y0, 0, 0), B = P(w + e, -e, y0, 0, w), C2 = P(w + e, depth + e, y0, 0, w), D2 = P(-e, depth + e, y0, 0, 0), up2 = (v, u) => { v[6] = u; return v; }, slope = (p, n3, run) => { for (let i = 0; i < p.length; i++) { const z = p[i] = copy(p[i]); z[5] = i < 2 ? 0 : run; } H.face(p, n3, M.TILES, tc, size(w, run)); }, ft = (k) => nn(n.x * k * pitch, 1, n.z * k * pitch), sd = (k) => nn(t.x * k * pitch, 1, t.z * k * pitch);
      if (roof === 'hip') { const half = Math.min(w, depth) / 2 + e, ry = y0 + half * pitch, long = w > depth, R1 = long ? P(half - e, depth / 2, ry, 0) : P(w / 2, half - e, ry, 0), R2 = long ? P(w - half + e, depth / 2, ry, 0) : P(w / 2, depth - half + e, ry, 0), run = half * q; if (long) { slope(quad(A, B, R2, R1), ft(1), run); slope(quad(C2, D2, R1, R2), ft(-1), run); slope(quad(up2(copy(D2), 0), up2(copy(A), depth), up2(copy(R1), depth / 2)), sd(-1), run); slope(quad(up2(copy(B), 0), up2(copy(C2), depth), up2(copy(R2), depth / 2)), sd(1), run); } else { slope(quad(up2(copy(D2), 0), up2(copy(A), depth), up2(copy(R1), depth - half), up2(copy(R2), half)), sd(-1), run); slope(quad(up2(copy(B), 0), up2(copy(C2), depth), up2(copy(R2), depth - half), up2(copy(R1), half)), sd(1), run); slope(quad(A, B, up2(copy(R1), w / 2)), ft(1), run); slope(quad(C2, D2, up2(copy(R2), w / 2)), ft(-1), run); } }
      else if (roof === 'turned') { const ry = y0 + (w / 2 + e) * pitch, R1 = P(w / 2, -e, ry, 0), R2 = P(w / 2, depth + e, ry, 0), run = (w / 2 + e) * q; slope(quad(up2(copy(D2), 0), up2(copy(A), depth), up2(copy(R1), depth), up2(copy(R2), 0)), sd(-1), run); slope(quad(up2(copy(B), 0), up2(copy(C2), depth), up2(copy(R2), depth), up2(copy(R1), 0)), sd(1), run); for (let i = 0; i < 2; i++) { const d = i ? depth : 0, n3 = i ? back : nv; H.face(quad(P(0, d, top, top - g(0), 0), P(w, d, top, top - g(w), w), P(w / 2, d, top + w / 2 * pitch, top - g(0) + w / 2 * pitch, w / 2)), n3, wall, c, hh); } }
      else { const ry = y0 + (depth + 2 * e) * pitch * 0.62, run = (depth + 2 * e) * Math.hypot(1, pitch * 0.62), E = P(w + e, depth + e, ry, 0, w), F2 = P(-e, depth + e, ry, 0, 0); slope(quad(A, B, E, F2), nn(n.x * pitch * 0.62, 1, n.z * pitch * 0.62), run); H.face(quad(P(0, depth, top, 0), P(w, depth, top, 0), P(w, depth, ry - 0.2, 0), P(0, depth, ry - 0.2, 0)), back, sw, c, hh); for (let i = 0; i < 2; i++) { const u = i ? w : 0, n3 = i ? right : left; H.face(quad(P(u, 0, top, top - g(u), 0), P(u, depth, top, top - g(u), depth), P(u, depth, ry - 0.2, ry - g(u), depth)), n3, sw, c, size(depth, hh[1])); } }
    } else if (roof === 'gable') { // two slopes with an overhang, the board under the eaves, the tiles' ends
      const e = 0.10, y0 = top - over * pitch + 0.10, q = Math.hypot(1, pitch), nf = vec(n.x * pitch / q, 1 / q, n.z * pitch / q), nb = vec(-n.x * pitch / q, 1 / q, -n.z * pitch / q), len = (depth / 2 + over) * q, tc = [0.40 + 0.22 * seed, 0.155 + 0.07 * this.r(), 0.075 + 0.03 * this.r(), seed];
      H.face(quad(P(-e, -over, y0, 0, -e), P(w + e, -over, y0, 0, w + e), P(w + e, depth / 2, ridge + 0.10, len, w + e), P(-e, depth / 2, ridge + 0.10, len, -e)), nf, M.TILES, tc, size(w, len)); H.face(quad(P(-e, depth + over, y0, 0, -e), P(w + e, depth + over, y0, 0, w + e), P(w + e, depth / 2, ridge + 0.10, len, w + e), P(-e, depth / 2, ridge + 0.10, len, -e)), nb, M.TILES, tc, size(w, len));
      if (!plain) { H.face(quad(P(-e, -over, y0 - 0.10, 0), P(w + e, -over, y0 - 0.10, 0), P(w + e, -over, y0, 0.1), P(-e, -over, y0, 0.1)), nv, M.TILES, tc, size(w, -1)); H.face(quad(P(-e, -over, y0 - 0.09, 0.0, -e, 0.7), P(w + e, -over, y0 - 0.09, 0.0, w + e, 0.7), P(w + e, 0, top - 0.02, over, w + e, 0.35), P(-e, 0, top - 0.02, over, -e, 0.35)), vec(0, -1, 0), M.SOFFIT, c, size(w, over)); }
    } else { // flat, with a low wall round it
      const y = top - 0.75; H.face(quad(P(0, 0, y, 0, 0), P(w, 0, y, 0, w), P(w, depth, y, depth, w), P(0, depth, y, depth, 0)), up, M.FLOOR, [0.58, 0.40, 0.27, seed], size(w, depth)); if (!plain) this.#band(P, w, top - 0.08, 0.20, 0.12, nv, up, c, g);
    }
    if (!plain) { if (roof === 'gable') this.#band(P, w, top - 0.42, 0.26, 0.17, nv, up, c, g); if (belt) for (const y of noble ? [FLOOR + 1.1, 2 * FLOOR + 1.4] : [FLOOR + 0.55]) if (ya + y < top - 2) this.#band(P, w, y, 0.20, 0.07, nv, up, c, g, true); }
    H.end(); return { a, b, n, t, w, g, deep: depth, top, seed, tint, P, wide: w, ground: (ya + yb) / 2, floors: Math.max(1, Math.round((top - Math.max(ya, yb) - 0.9) / FLOOR)) };
  }
  /** A stone line along a front: y above the street (rel) or in the world. */
  #band(P, w, y, h, d, nv, up, c, g, rel = false) {
    const H = this.heap, y0 = rel ? g(0) + y : y, y1 = rel ? g(w) + y : y, k = [0.60, 0.52, 0.40, c[3]]; H.face(quad(P(0, -d, y0, y), P(w, -d, y1, y), P(w, -d, y1 + h, y + h), P(0, -d, y0 + h, y + h)), nv, M.TRIM, k, size(w, h)); H.face(quad(P(0, 0, y0 + h, y + h), P(w, 0, y1 + h, y + h), P(w, -d, y1 + h, y + h), P(0, -d, y0 + h, y + h)), up, M.TRIM, k, size(w, h));
    H.face(quad(P(0, 0, y0, y, 0, 0.4), P(w, 0, y1, y, w, 0.4), P(w, -d, y0 + (y1 - y0), y, w, 0.7), P(0, -d, y0, y, 0, 0.7)), vec(0, -1, 0), M.TRIM, k, size(w, h));
  }

  /** Hangs a piece on the front of a house: u metres from corner a, h metres above the street. */
  hang(kind, q, u, h, o = {}) { const p = q.P(u, 0, 0, 0), y = q.g(u) + h; return this.plan.add(kind, { x: p[0], y, z: p[2], yaw: Math.atan2(-q.n.z, -q.n.x), s: p[3], lat: p[4], dir: Math.sign(p[4]) || 1, base: q.g(u), street: 0, col: new V3(1, 1, 1), ...o }); }

  /** A row of houses between two metres of the street, on one side. back: metres behind the line where cars slide along. */
  street(from, to, side, { back = 0, floors = [3, 4], wide = [6.4, 9.6], style = 'lane', depth = 9, lit = 0.3, stone = 0.16, flat = 0.1, dress = true } = {}) {
    const C = this.course, r = this.r; let s = from, last = null; while (s < to - 3) {
      const w = this.between(...wide), mid = s + w / 2, k = C.kap(mid), lat = side * (C.edge(mid, side) + CLEAR + back), f = clamp(1 - k * lat, 0.35, 3); let ds = w / f; if (to - s - ds < wide[0] * 0.75 / f) ds = to - s; const e = s + ds; let bow = 0; const point = (m) => { const l = side * (C.edge(m, side) + CLEAR + back + bow), p = this.spot(m, l); return { x: p[0], y: p[1], z: p[2], s: m, lat: l }; };
      // a straight front between two points of a curve, or of a street that narrows, would stand in the way: it moves back until all of it is clear
      for (let i = 0; i < 3; i++) { const a = point(s), b = point(e), q = {}; let in_ = 0; for (let v = 0.1; v < 0.95; v += 0.1) { const m = s + ds * v, r2 = C.row(m, q), l = (a.x + (b.x - a.x) * v - r2.x) * Math.cos(r2.th) + (a.z + (b.z - a.z) * v - r2.z) * Math.sin(r2.th); in_ = Math.max(in_, C.edge(m, side) + CLEAR + back - l * side); } if (in_ < 0.01) break; bow += in_; }
      const a = point(s), b = point(e), len = Math.hypot(b.x - a.x, b.z - a.z), m = this.spot(mid, 0), n = { x: (b.z - a.z) / len, z: -(b.x - a.x) / len }; if (n.x * (m[0] - a.x) + n.z * (m[2] - a.z) < 0) { n.x *= -1; n.z *= -1; }
      const F = Math.round(this.between(floors[0], floors[1] + 0.001)), top = Math.max(a.y, b.y) + F * FLOOR + 0.9 + r() * 0.7, noble = style === 'noble', wall = r() < stone ? (noble ? M.ASHLAR : M.RUBBLE) : M.PLASTER, q = this.house({ a, b, n, top, depth, tint: this.pick(TINTS[style === 'noble' ? 'noble' : style === 'sea' ? 'sea' : 'lane']), wall, noble, roof: r() < flat ? 'flat' : 'gable' });
      this.sky.wall(side, s, e, top + 0.25, Math.abs((a.lat + b.lat) / 2)); q.side = side; q.style = style; q.back = back; this.fronts.push(q); if (dress) { this.dress(q, { lit, style }); if (!last) this.gable(q, 0, lit, style); } last = q; s = e;
    } if (last && dress) this.gable(last, last.w, lit, style);
  }

  /** A row of houses between two points of the world [x, z], looking at the side given by n (right-hand side of the way from p to q: 1, left: -1). s, lat: where on the road they count. */
  line(p, q, look, { y, s, lat = 40, floors = [3, 4], wide = [7, 10], style = 'noble', depth = 10, lit = 0.15, stone = 0.15, sky = 0 } = {}) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = { x: -t[1] * look, z: t[0] * look }, r = this.r; let u = 0; while (u < L - 2) { let w = this.between(...wide); if (L - u - w < wide[0] * 0.75) w = L - u; const pt = (v) => ({ x: p[0] + t[0] * v, z: p[1] + t[1] * v, y, s, lat }), F = Math.round(this.between(floors[0], floors[1] + 0.001)), h = this.house({ a: pt(u), b: pt(u + w), n, top: y + F * FLOOR + 0.9 + r() * 0.7, depth, tint: this.pick(TINTS[style === 'noble' ? 'noble' : 'lane']), wall: r() < stone ? M.ASHLAR : M.PLASTER, noble: style === 'noble' }); Object.assign(h, { side: Math.sign(lat), style, back: 3 }); this.dress(h, { lit, style, glow: false }); if (u === 0) this.gable(h, 0, lit, style); u += w; if (u > L - 2) this.gable(h, h.w, lit, style); } if (sky) this.sky.wall(Math.sign(lat), s - sky, s + sky, y + 11, Math.abs(lat));
  }

  /** The side wall of the first and the last house of a row: one sees it across the alley or when a square opens. */
  gable(q, u, lit, style) {
    const r = this.r, D = q.deep, col = new V3(...this.pick(SHUTTERS)), f = { P: (d) => q.P(u, d, 0, 0), g: () => q.g(u), n: { x: u ? q.t.x : -q.t.x, z: u ? q.t.z : -q.t.z } }, n = Math.max(2, Math.round(D / 3.6)); for (let i = 0; i < n; i++) for (let k = 0; k < q.floors; k++) { if (q.g(u) + k * FLOOR + 2.9 > q.top) continue; if (k === 0) { if (r() < 0.45) this.hang('win_s', f, (i + 0.5) * D / n, 1.45, { col, sy: 1.25, sz: 1.25, street: r() < lit ? 1 : 0 }); } else if (r() < 0.78) this.hang(this.pick(['win_a', 'win_b', 'win_c']), f, (i + 0.5) * D / n, k * FLOOR + 0.9, { col, street: r() < lit ? 1 : 0 }); } if (r() < 0.4) this.hang('vine', f, D * (0.25 + 0.5 * r()), 0, { sy: 1.1 + 0.5 * r(), sx: 1.1, sz: 1.2, col: new V3(1, 1, 1) });
  }

  /** Windows, doors and everything else on a front. */
  dress(q, { lit, style, glow: shine = true }) {
    const r = this.r, noble = style === 'noble', n = Math.max(1, Math.round((q.w - 0.8) / (noble ? 3.3 : 2.75))), gap = q.w / n, col = new V3(...this.pick(SHUTTERS)), fade = 0.8 + 0.5 * r(); col.multiplyScalar(fade); const door = Math.floor(r() * n), warm = new V3(1.0, 0.52, 0.20), shopAt = style === 'market' ? 0.75 : style === 'sea' ? 0.34 : 0.20;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * gap, wide = gap > 3.3;
      // the ground floor
      if (i === door) this.hang(noble || r() < 0.3 ? 'door_a' : 'door_b', q, u, noble ? 0 : 0.02, { col }); else if (r() < shopAt && gap > 3.0) { const on = r() < 0.7 ? 1 : 0; this.hang('shop', q, u, 0, { col, street: on }); if (on && shine) this.#light(q, u, 1.6, warm, 5.5, 2.6, 2.4); if (q.back > 1.2) this.hang('awn', q, u, 3.15, { col: this.pick([[0.62, 0.10, 0.06], [0.05, 0.24, 0.22], [0.62, 0.36, 0.06], [0.08, 0.16, 0.36]].map((c) => new V3(...c))) }); }
      else if (r() < 0.75) { const on = r() < lit * 0.6 ? 1 : 0; this.hang('win_s', q, u, 1.45, { col, street: on, sx: 1, sy: 1.25, sz: 1.25 }); if (on && shine) this.#light(q, u, 1.9, warm, 1.4, 0.8, 0.9); }
      // the storeys
      for (let f = 1; f < q.floors; f++) {
        const h = f * FLOOR + (noble ? 1.05 : 0.85) + 0.02 * q.seed, y = q.g(u) + h; if (y + 2.0 > q.top - 0.3) { if (y + 1.0 < q.top - 0.45) this.hang('win_s', q, u, h + 0.1, { col, street: r() < lit * 0.4 ? 1 : 0 }); continue; } if (r() < 0.05) continue;
        const on = r() < lit ? 1 : 0; let kind = this.pick(['win_a', 'win_b', 'win_b', 'win_c', 'win_a']), hh = h; if (noble && f === 1 && wide) { kind = 'win_r'; hh = h - 0.35; } else if (r() < (style === 'sea' ? 0.30 : 0.15) && gap > 2.6 && f === 1 + Math.floor(q.seed * 2)) { kind = 'balc'; hh = f * FLOOR + 0.35; }
        this.hang(kind, q, u, hh, { col, street: on }); if (on && shine && f < 3) this.#light(q, u, hh + 0.8, warm, kind === 'win_a' ? 0.7 : 2.6, 1.1, 1.6); if (kind !== 'balc' && kind !== 'win_r' && r() < 0.28) this.hang('boxes', q, u, hh, { col: new V3(1, 1, 1) });
      }
    }
    // rain pipe, climber, shrine, cats on the sills come from the plan; here only what belongs to every house
    if (r() < 0.5) this.hang('pipe', q, 0.22, 0.2, { sy: q.top - q.g(0.22) - 0.5, col: new V3(1, 1, 1) }); if (style !== 'noble' && r() < 0.13) this.hang('vine', q, q.w * 0.5 + (r() - 0.5) * gap, 0, { sy: 0.9 + 0.35 * r(), col: new V3(1, 1, 1) });
    if (r() < 0.55) { const p = q.P(q.w * (0.2 + 0.6 * r()), 2.5 + 3 * r(), 0, 0), c = q.top + 1.3; if (!q.flat) this.plan.add(this.pick(['chimney1', 'chimney2']), { x: p[0], y: c, z: p[2], yaw: Math.atan2(-q.n.z, -q.n.x), s: p[3], lat: p[4], base: c - 8, col: new V3(...q.tint) }); }
  }
  #light(q, u, h, col, k, len, tall) { const p = q.P(u, 0, 0, 0); this.plan.light(p[3], clamp(p[4], -15, 15), h, col, k, len, tall); }

  /** An iron lantern on the wall line at metre s. It is a real lamp: it lights walls, stones and cars. */
  lantern(s, side, { h = 4.15, k = 1, lat = null, wall = true } = {}) {
    const C = this.course, l = lat ?? side * (C.edge(s, side) + CLEAR), p = this.spot(s, l), r = C.row(s, {}), x = l - side * 0.95, q = this.spot(s, x); if (wall) this.plan.add('lamp', { x: p[0], y: p[1] + h, z: p[2], yaw: r.th + (side > 0 ? 0 : Math.PI), s, lat: l, dir: side, base: p[1], street: 1, col: new V3(1, 1, 1) });
    this.lamp(s, q[0], q[1] + h - 0.12, q[2], x, h, k);
  }
  /** A lamp without a body: something else shows it. */
  lamp(s, x, y, z, lat, h, k = 1, seen = true) { this.lanterns.push({ s, x, y, z, k }); this.plan.light(s, clamp(lat, -15, 15), h, WARM, 9 * k, 0.8, 0.9, Math.abs(lat) < 1.5 ? 2 : lat < 0 ? 0 : 1); if (seen) this.plan.halo(s, lat, h - 0.12, WARM, 2.1, 0.17 * k); }
}
export const WARM = new V3(1.0, 0.50, 0.17);
