// Everything big in Old town that is not a house beside the street: kerbs, floors of the squares, low walls, quay and mole, the vault of the covered passage, the terraces, the ground of the lower town, the headlands.
// It goes into the same mesh as the houses (Heap in mason.js), except the far land.
import { V3, clamp, lerp, sstep, rng } from '../../util.js';
import { M, CLEAR, Heap, TINTS } from './mason.js';

const STONE = [0.60, 0.52, 0.40, 0.3], SLAB = [0.5, 0.42, 0.32, 0.5], UP = new V3(0, 1, 0);

/** A cross section pulled along the street. profile: [[metres outwards, height, occlusion]] or a function of s that gives one. side: -1 left, 1 right. centre: count from the middle of the street, not from its edge. smooth: soft normals. */
export function along(K, from, to, step, side, m, profile, { tint = STONE, smooth = false, centre = false } = {}) {
  const C = K.course, H = K.heap, n = Math.max(1, Math.round((to - from) / step)), q = new V3(), a = new V3(), b = new V3(), c = new V3(), quad = [null, null, null, null], size = [1e3, 0]; let last = null, L = null, row = null, spare = null; // two rows of corners, used in turn
  for (let i = 0; i <= n; i++) {
    const s = from + (to - from) * i / n, e = centre ? 0 : C.edge(s, side), P = typeof profile === 'function' ? profile(s) : profile; if (!L) { L = [0]; for (let j = 1; j < P.length; j++) L.push(L[j - 1] + Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1])); }
    row = spare || P.map(() => [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]); for (let j = 0; j < P.length; j++) { const p = P[j], x = p[0], h = p[1], lat = side * (e + x), r = row[j]; C.place(s, lat, h, q); r[0] = q.x; r[1] = q.y; r[2] = q.z; r[3] = s; r[4] = lat; r[5] = h; r[6] = m <= M.ASHLAR ? s : L[j]; r[7] = p[2] ?? 1; } size[1] = P[P.length - 1][1];
    if (last) { H.begin(s - step); for (let j = 0; j < row.length - 1; j++) { a.set(last[j + 1][0] - last[j][0], last[j + 1][1] - last[j][1], last[j + 1][2] - last[j][2]); b.set(row[j][0] - last[j][0], row[j][1] - last[j][1], row[j][2] - last[j][2]); c.crossVectors(b, a).normalize().multiplyScalar(-side); quad[0] = last[j]; quad[1] = last[j + 1]; quad[2] = row[j + 1]; quad[3] = row[j]; H.face(quad, c, m, tint, size); if (smooth && j) soften(H); } H.end(); } spare = last; last = row;
  }
}
/** Two neighbours of one ring share the mean of their normals. */
function soften(H) { const o = H.n - 4, p = o - 4; H.join(p + 1, o); H.join(p + 2, o + 3); }

const KERB = [[-0.02, -0.12, 0.6], [0, 0.15, 0.8], [0.05, 0.20], [CLEAR + 0.06, 0.23, 0.6]];
const FOOT = [[-0.02, -0.12, 0.6], [0.0, 0.18, 0.8], [0.05, 0.22], [0.62, 0.22], [0.66, 0.18]];
const BEAM = [[-0.02, -0.12, 0.6], [0.0, 0.26, 0.8], [0.06, 0.34], [0.66, 0.34], [0.74, 0.26], [0.78, -7.5]];
const WAVE = [[-0.02, -0.12, 0.6], [0.0, 0.30, 0.8], [0.10, 1.20], [0.02, 1.26, 0.8], [0.02, 1.42], [0.10, 1.48], [1.45, 1.48], [1.55, 1.40], [1.75, -8]];

/** squares: floors behind the kerb where houses stand back: [from, to, side, depth in metres]. */
export function lay(K, { AT, CUT }, squares) {
  const C = K.course, to = C.road.to - 6, open = AT.alley + 50;
  for (const sd of [-1, 1]) for (const [a, b] of [[-416, CUT.from - CUT.open], [CUT.from - CUT.open, CUT.to + CUT.open], [CUT.to + CUT.open, open], [AT.foot - 22, AT.quay - 22]]) along(K, a, b, 3, sd, M.KERB, KERB);
  along(K, AT.quay - 22, AT.quay3Turn + 74, 4, 1, M.KERB, KERB); for (const [a, b, sd, d] of squares) along(K, a, b, 3, sd, M.FLOOR, [[CLEAR + 0.04, 0.225], [CLEAR + d * 0.33, 0.24], [CLEAR + d * 0.66, 0.25], [CLEAR + d + 0.1, 0.26, 0.6]], { tint: SLAB });
  for (const sd of [-1, 1]) { along(K, open, AT.lip - 0.5, 3, sd, M.KERB, FOOT); along(K, AT.land + 0.5, AT.foot - 22, 3, sd, M.KERB, FOOT); }
  along(K, AT.quay - 22, to, 6, -1, M.QUAY, BEAM); along(K, AT.quay3Turn + 74, to, 6, 1, M.QUAY, WAVE);
}

/** The covered passage: a round vault on straight walls, with a rib every eight metres. */
export function vault(K, a, b) {
  const C = K.course, N = 9, ring = (g) => (s) => { const w = C.hw(s) + CLEAR - g, P = [[w, -0.1, 0.55], [w, 1.3, 0.8], [w, 2.7, 0.95]]; for (let i = 1; i <= N; i++) { const t = i / N * Math.PI / 2; P.push([w * Math.cos(t), 2.7 + (2.9 - g) * Math.sin(t), 0.95 - 0.15 * Math.sin(t)]); } return P; };
  for (const sd of [-1, 1]) { along(K, a, b, 4, sd, M.VAULT, ring(0), { centre: true, smooth: true, tint: [0.58, 0.44, 0.27, 0.6] }); for (let s = a + 6; s < b - 3; s += 8) { along(K, s, s + 0.7, 0.7, sd, M.TRIM, ring(0.16), { centre: true, smooth: true }); for (const e of [0, 0.7]) rib(K, s + e, sd, ring(0.16)(s + e), ring(-0.02)(s + e), e ? 1 : -1); } }
}
function rib(K, s, sd, P, Q, way) { const H = K.heap, q = new V3(), th = K.course.th(s), n = new V3(Math.sin(th) * way, 0, -Math.cos(th) * way), pt = ([x, h]) => { K.course.place(s, sd * x, h, q); return [q.x, q.y, q.z, s, sd * x, h, 0, 0.8]; }; H.begin(s); for (let j = 0; j < P.length - 1; j++) H.face([pt(P[j]), pt(P[j + 1]), pt(Q[j + 1]), pt(Q[j])], n, M.TRIM, STONE); H.end(); }

/** The place of the lower town: a = metres straight on from the lip of the leap, b = metres to the right. */
export class Below {
  constructor(K, AT) {
    const C = K.course; this.K = K; this.AT = AT; this.ax = C.axes(AT.lip); this.th = this.ax.th; this.terrace = C.y(AT.alley + 30); this.path = []; this.quay = C.y(AT.quay + 100) - 0.3; const r = {}; for (let s = AT.land; s < C.road.to - 900; s += 4) { C.row(s, r); const dx = r.x - this.ax.x, dz = r.z - this.ax.z; this.path.push([s, dx * this.ax.sin - dz * this.ax.cos, dx * this.ax.cos + dz * this.ax.sin, r.y, r.hw]); }
  }
  at(a, b) { return this.ax.at(a, b); }
  /** nearest piece of street: [distance, metre, height] */
  near(a, b) { let m = 1e9, o = null; for (let i = 0; i < this.path.length; i++) { const p = this.path[i], d = (p[1] - a) ** 2 + (p[2] - b) ** 2; if (d < m) { m = d; o = p; } } return [Math.sqrt(m), o[0], o[3], o[4], o[1]]; }
  /** Height of the ground. It falls from the foot of the terrace to the quay; beside a street it never lies above it. */
  y(a, b) {
    const w = 0.9 * Math.sin(b * 0.031 + 1) + 0.7 * Math.sin(a * 0.043 + b * 0.017), shore = this.quay; let y = lerp(this.terrace - 19, this.terrace - 23, sstep(0, 150, a)); y = lerp(y, 6.5, sstep(150, 430, a)) + w; y = lerp(y, shore, sstep(430, 560, a)); const [d, , h, hw] = this.near(a, b), out = d - hw; if (out < 60) y = Math.min(y, h - 0.45 + Math.max(0, out - 9) * 0.10); return y;
  }
  /** Which metre of the road something down there belongs to (it is drawn around that metre). */
  metre(a, b) { return a < 152 ? this.AT.lip + clamp(a, 0, 150) : this.near(a, b)[1]; }
  corner(a, b, y, u = 0, o = 1, s = null) { const [x, z] = this.at(a, b); return [x, y, z, s ?? this.metre(a, b), b < 0 ? -99 : 99, 0, u, o]; }
  /** Upright wall between two points [a, b], from y0 up to y1, seen from side n (in a, b). */
  wall(p, q, y0, y1, n, m = M.RUBBLE, tint = [0.5, 0.42, 0.31, 0.37]) { const H = this.K.heap, len = Math.hypot(q[0] - p[0], q[1] - p[1]), h = y1 - y0, N = new V3(this.ax.sin * n[0] + this.ax.cos * n[1], 0, -this.ax.cos * n[0] + this.ax.sin * n[1]), c = (k, y, u, v) => { const r = this.corner(k[0], k[1], y, u); r[5] = v; return r; }; H.begin(this.metre((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)); H.face([c(p, y0, 0, 0), c(q, y0, len, 0), c(q, y1, len, h), c(p, y1, 0, h)], N, m, tint, [len, h]); H.end(); }
  floor(a0, a1, b0, b1, y, tint = SLAB, m = M.FLOOR) { const H = this.K.heap; for (let a = a0; a < a1 - 0.1; a += 12) { const e = Math.min(a + 12, a1); H.begin(this.metre((a + e) / 2, (b0 + b1) / 2)); H.face([this.corner(a, b0, y), this.corner(e, b0, y), this.corner(e, b1, y), this.corner(a, b1, y)].map((p, i) => { p[3] = this.AT.lip + (i === 1 || i === 2 ? e : a); p[4] = i < 2 ? b0 : b1; return p; }), UP, m, tint); H.end(); } }
}

/** Terraces, the ground below them and its houses. */
export function below(K, { AT }, plan) {
  const G = new Below(K, AT), H = K.heap, C = K.course, r = rng(4711), T = G.terrace, hw = C.hw(AT.lip) + 0.66, w = 74, from = AT.alley + 50 - AT.lip;
  // the terrace where the street ends: floors on both sides of the ramp, the great wall under it, the walls of the ramp itself
  for (const sd of [-1, 1]) { const o = C.hw(AT.lip - 30) + 0.6; G.floor(from, 0, sd > 0 ? o : -w, sd > 0 ? w : -o, T + 0.02); G.wall([0, sd * hw], [0, sd * w], T - 26, T + 0.02, [1, 0]); for (let a = from; a < -0.6; a += 6) { const b = Math.min(a + 6, -0.5), p = C.row(AT.lip + a, {}), q = C.row(AT.lip + b, {}); H.begin(AT.lip + a); const N = new V3(G.ax.cos * sd, 0, G.ax.sin * sd), c = (s, y, h, u) => { const l = sd * (C.hw(s) + 0.62), z = K.spot(s, l); return [z[0], y, z[2], s, l, h, u, 1]; }; H.face([c(AT.lip + a, T, 0, a), c(AT.lip + b, T, 0, b), c(AT.lip + b, q.y + 0.2, q.y - T, b), c(AT.lip + a, p.y + 0.2, p.y - T, a)], N, M.RUBBLE, [0.5, 0.42, 0.31, 0.37], [60, 8]); H.end(); } }
  G.wall([0, -hw], [0, hw], T - 26, C.y(AT.lip) - 0.05, [1, 0], M.ASHLAR);
  // the landing: a bastion that sticks out of the hill
  const L = AT.land - AT.lip, y = C.y(AT.land), lw = C.hw(AT.land) + 9.6; G.wall([L + 0.2, -lw], [L + 0.2, lw], T - 26, y + 0.2, [-1, 0], M.ASHLAR); for (const sd of [-1, 1]) G.wall([L + 0.2, sd * lw], [L + 26, sd * lw], T - 28, y + 0.1, [0, sd]);
  // ground
  const A = [-10, 612], B = [-330, 430], d = 14, Y = new Map(), at = (i, j) => { const k = i * 1000 + j; if (!Y.has(k)) Y.set(k, G.y(A[0] + i * d, B[0] + j * d)); return Y.get(k); }, n = new V3();
  for (let i = 0; A[0] + i * d < A[1]; i++) for (let j = 0; B[0] + j * d < B[1]; j++) { const a = A[0] + i * d, b = B[0] + j * d; if (a > 470) { const q = G.near(a + d / 2, b + d / 2); if ((a > 545 && q[0] > 40) || (q[1] > AT.quay - 16 && a + d > q[4] - 2)) continue; }                                                                       // no land on the water side of the quay
     n.set(-(at(i + 1, j) - at(i, j)) / d * G.ax.sin - (at(i, j + 1) - at(i, j)) / d * G.ax.cos, 1, (at(i + 1, j) - at(i, j)) / d * G.ax.cos - (at(i, j + 1) - at(i, j)) / d * G.ax.sin).normalize(); H.begin(G.metre(a + d / 2, b + d / 2)); H.face([G.corner(a, b, at(i, j)), G.corner(a + d, b, at(i + 1, j)), G.corner(a + d, b + d, at(i + 1, j + 1)), G.corner(a, b + d, at(i, j + 1))], n, M.EARTH, [0.4, 0.33, 0.25, 0.5]); H.end(); }
  // houses in uneven rows that look at the sea. Under the leap they stay low enough
  const fly = (a) => C.fly.h(AT.lip + clamp(a, 0, AT.touch - AT.lip)); let count = 0; const homes = [], yards = [];
  for (let a = 13; a < 548; a += 14.5) for (let b = -322 + 7 * (Math.round(a / 14.5) % 2); b < 420; ) {
    const wide = 6.5 + 4.5 * r(), a1 = a + (r() - 0.5) * 3.5, mid = b + wide / 2, [dist, , , w2] = G.near(a1 + 5, mid), clear = a1 < 160 ? (Math.abs(mid) > lw + wide / 2 + 1 || a1 < L - 11 ? 99 : 0) : dist - w2; b += wide + (r() < 0.22 ? 2.6 + 2 * r() : 0.15); const stand = a1 < 150 ? 0 : 21; if (clear < stand + 1) continue; if (r() < 0.085) { if (Math.abs(mid) < 120) yards.push([a1 + 5, mid, G.y(a1 + 5, mid), G.metre(a1 + 5, mid), wide]); continue; }                                                                        // a courtyard instead of a house
    const y0 = G.y(a1 + 5, mid), far = Math.abs(mid) > (a1 < 170 ? 78 : 1e9) || (a1 >= 170 && dist - w2 > 46), F = r() < 0.35 ? 3 : 2, back = 8 + 2 * r(); let top = y0 + F * 3.15 + 0.6 + r(); if (Math.abs(mid) < 17 && a1 < 172) top = Math.min(top, fly(a1 + 5) - 6.2 - back * 0.2); const low = Math.abs(mid) < 17 && a1 < 172, pickRoof = r(), kind = far ? (pickRoof < 0.24 ? 'hip' : pickRoof < 0.40 ? 'turned' : 'gable') : pickRoof < 0.15 ? 'flat' : pickRoof < 0.37 ? 'hip' : pickRoof < 0.55 ? 'turned' : pickRoof < 0.68 ? 'shed' : 'gable'; if (!low && r() < 0.045) top += 4.6;                                                // here and there a tower house
    const s = G.metre(a1 + 5, mid), p = G.corner(a1 + back, mid - wide / 2, y0, 0, 1, s), q = G.corner(a1 + back, mid + wide / 2, y0, 0, 1, s), pt = (c) => ({ x: c[0], y: c[1], z: c[2], s, lat: c[4] });
    const h = K.house({ a: pt(p), b: pt(q), n: { x: G.ax.sin, z: -G.ax.cos }, top, depth: back, tint: TINTS.sea[Math.floor(r() * 8) % 8], wall: far ? M.FAR : r() < 0.15 ? M.RUBBLE : M.PLASTER, foot: y0 - 0.5, roof: kind, plain: far, belt: false, at: s, pitch: 0.36 + 0.08 * r() }); count++; homes.push({ h, a: a1 + back / 2, b: mid, top, back, wide, far, s, kind }); if (!far && a1 > 150) K.dress(Object.assign(h, { side: 1, style: 'sea', back: 0 }), { lit: 0.2, style: 'none', glow: false });
  }
  return { G, homes, yards, count };
}

/** Land beyond the town: hills behind the start, two headlands with villages. Its own mesh, drawn when it can be seen. */
export function farLand(K, { AT }, G) {
  const H = new Heap(10600), r = rng(99), n = new V3(), C = K.course; const ridge = (x, k) => 0.5 + 0.5 * Math.sin(x * k + 1.3) * Math.sin(x * k * 2.3 + 0.4);
  // height over (a, b) of the coast. Left cape reaches further out than the right one
  const cape = (a, b) => { const L = sstep(-330, -760, b), R = sstep(440, 1000, b), sl = 1 - sstep(330 + 720 * L * ridge(b, 0.0021), 620 + 900 * L * ridge(b, 0.0021), a), sr = 1 - sstep(260 + 420 * R, 520 + 520 * R * ridge(b, 0.0017), a), bump = 10 * Math.sin(a * 0.011 + b * 0.007) + 7 * Math.sin(a * 0.023 - b * 0.017); return Math.max(L * sl * (62 + 78 * ridge(b + a * 0.4, 0.0052) + bump), R * sr * (50 + 60 * ridge(b - a * 0.3, 0.0047) + bump)) - 7; };
  const d = 46, y = (i, j) => cape(-420 + i * d, -1840 + j * d), P = (i, j) => { const a = -420 + i * d, b = -1840 + j * d, [x, z] = G.at(a, b); return [x, y(i, j), z, AT.lip, 99, 0, 0, 1]; }; H.begin(0);
  for (let i = 0; i < 44; i++) for (let j = 0; j < 80; j++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; if (Math.max(...q.map((p) => p[1])) < -5) continue; const ga = (q[1][1] - q[0][1]) / d, gb = (q[3][1] - q[0][1]) / d; n.set(-ga * G.ax.sin - gb * G.ax.cos, 1, ga * G.ax.cos - gb * G.ax.sin).normalize(); H.face(q, n, M.EARTH, [0.4, 0.34, 0.24, 0.5]); } H.end();
  // white villages on the capes
  const K2 = { heap: H }, homes = []; for (let k = 0; k < 230; k++) { const left = r() < 0.62, a = left ? 330 + 700 * r() : 180 + 420 * r(), b = left ? -520 - 520 * r() ** 1.3 : 560 + 520 * r() ** 1.2, h = cape(a, b); if (h < 3 || h > 70 || cape(a + 30, b) < 1) continue; const [x, z] = G.at(a, b), t = r() * 0.8 - 0.4 + (left ? 0.5 : -0.5), c = Math.cos(G.th + t), s = Math.sin(G.th + t), w = 5 + 4 * r(), e = { x: x - c * w, z: z - s * w, y: h, s: AT.lip, lat: 99 }, f = { x: x + c * w, z: z + s * w, y: h, s: AT.lip, lat: 99 }; homes.push([e, f, { x: s, z: -c }, h]); }
  const q = Object.create(Object.getPrototypeOf(K)); Object.assign(q, { heap: H, r: () => r(), course: C }); for (const [a, b, nn, h] of homes) q.house({ a, b, n: nn, top: h + 5.5 + 4 * r(), depth: 9, tint: TINTS.sea[Math.floor(r() * 8) % 8], wall: M.FAR, foot: h - 3, plain: true, seed: r() });
  return { mesh: H.mesh(), cape };
}
/** Dark hills with cypresses behind the town gate, seen only from the start. */
export function hills(K) {
  const H = new Heap(4800), ax = K.course.axes(0), y0 = K.course.y(0), n = new V3(), f = (a, b) => y0 - 0.6 - 9 * sstep(20, 120, Math.abs(b)) + 60 * sstep(-160, -900, a) * (0.45 + 0.55 * Math.sin(b * 0.0047 + 1.2) * Math.sin(a * 0.004 + 0.4)) + 5 * Math.sin(b * 0.021 + a * 0.013) * sstep(40, 140, Math.abs(b)), d = 40, P = (i, j) => { const a = -30 - i * d, b = -900 + j * d, [x, z] = ax.at(a, b); return [x, f(a, b) - (Math.abs(b) < 26 ? 0.3 : 0), z, 0, 99, 0, 0, 1]; }; H.begin(0);
  for (let i = 0; i < 26; i++) for (let j = 0; j < 45; j++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], ga = -(q[1][1] - q[0][1]) / d, gb = (q[3][1] - q[0][1]) / d; n.set(-ga * ax.sin - gb * ax.cos, 1, ga * ax.cos - gb * ax.sin).normalize(); H.face(q, n, M.EARTH, [0.4, 0.34, 0.24, 0.5]); } H.end(); return { mesh: H.mesh(), y: f, ax };
}
