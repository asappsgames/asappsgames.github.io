// The land of Rain forest, made from the shape of the road when it is loaded (about 0.1 s): forest floor on both sides, the gorge under the wooden bridge, the clearing of the giant,
// the giant itself, the hollow trunk one can drive through, and the water. floorAt() tells plan.js how high the ground is, so everything that grows stands on it.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, rng } from '../../util.js';
import { AT, CUT, GIANT } from './shape.js';

/* soft random hills: the same everywhere, without a picture */
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v) - 0.5; };
export const hill = (x, y) => vn(x, y) + 0.5 * vn(x * 2.1 + 7, y * 2.1 + 3) + 0.25 * vn(x * 4.3 + 1, y * 4.3 + 9);

export const POOL = { village: -2.2, gorge: -46 };               // height of the water: by the village (against the road), in the gorge (world)
/** How much the river of the village lies beside metre s (left side). */
const riverAt = (s) => 1 - sstep(238, 318, s), fordAt = (s) => sstep(AT.ford - 26, AT.ford + 2, s) * (1 - sstep(AT.fordEnd - 2, AT.fordEnd + 26, s));
/** How deep the gorge is at metre s, l metres to the right of the road: 0 on top, 1 at the river. */
export const gorgeMid = (l) => AT.river + 11 * Math.sin(l / 52 + 0.4) + 4 * Math.sin(l / 17) * sstep(8, 20, Math.abs(l));
/** Where the ground breaks off, l metres to the right of the road. far: the side one lands on. */
export const brink = (l, far) => (far ? gorgeMid(l) + 53 + 6 * vn(l / 13, 3.7) + 2.5 * vn(l / 4.1, 9.1) : gorgeMid(l) - 53 + 8 * vn(l / 15, 7.3) + 2.5 * vn(l / 4.7, 2.1));
/** How far a wall of the gorge stands out below its brink, v metres down: steps with ledges between them, broken rock. */
export function stepOut(l, v, far, rough = 1) {
  const q = far ? 1 : -1; let o = 0.7 * sstep(0, 1.5, v) + 0.10 * v; for (let i = 0; i < 4; i++) { const h = [8, 20, 33, 46][i] + 9 * vn(l / 27 + i * 7, 2.5 * q), w = 4.6 * clamp(0.62 + 1.9 * vn(l / 19 + i * 11, 5.1 + q), 0, 1.5); o += w * sstep(h - 0.9, h + 0.7, v); }
  const a = vn(l / 6.3 + 30 * q, v / 7.7), b = vn(l / 2.9, v / 3.9 + 40 * q); return Math.max(0.3, o + rough * sstep(1, 4, v) * (3.0 * (0.5 - Math.abs(a) * 2) + 1.5 * (0.5 - Math.abs(b) * 2)));
}
/** Height of the ground beside the road against the road, d metres out from its edge. */
export function floorAt(course, s, side, d) {
  if (s > AT.rim - 70 && s < AT.far + 60) { const l = side * (course.edge(s, side) + d), top = lerp(course.y(AT.rim) - 0.8, course.y(AT.far) - 1.6, sstep(AT.rim, AT.far, s)) + 1.3 * hill(s / 19, l / 19 + 50) * sstep(3, 12, d), y = lerp(top, POOL.gorge - 16, sstep(-5, -2, Math.min(s - brink(l, false), brink(l, true) - s))), near = 1 - Math.max(sstep(AT.rim - 70, AT.rim - 20, s) * (1 - sstep(AT.far + 20, AT.far + 60, s)), 0); return lerp(y - course.y(s), plain(course, s, side, d), near); }
  return plain(course, s, side, d);
}
function plain(course, s, side, d) {
  const rise = 2.6 * hill(s / 47 + side * 9, 3.3) + 1.7, bank = rise * sstep(2.5, 13, d) + 2.6 * hill(s / 21 + side * 30, d / 17) * sstep(2, 10, d) + 7.0 * hill(s / 90, d / 60 + side * 7) * sstep(12, 60, d) + 0.35 * hill(s / 3.1, d / 2.7 + side * 5) * sstep(0.5, 2.5, d) - 0.10; let y = bank;
  const v = side < 0 ? riverAt(s) : 0; if (v > 0) y = lerp(y, -0.15 - 4.4 * sstep(9 + 2 * vn(s / 9, 1), 19, d) + 7.5 * sstep(74, 100, d), v);                                  // down to the river of the village
  const f = fordAt(s); if (f > 0) y = lerp(y, -0.55 - 0.6 * sstep(1, 8, d) + 0.5 * hill(s / 7, d / 7), f);
  const spring = side < 0 ? sstep(AT.spring - 26, AT.spring - 8, s) * (1 - sstep(AT.spring + 8, AT.spring + 26, s)) : 0; if (spring > 0) y = lerp(y, 9.5 * sstep(5.5, 8.5, d + 1.2 * vn(s / 4, 8)) + 0.8 * hill(s / 5, d / 5) * sstep(2, 5, d), spring);                       // a step of rock with a spring on it
  const h = s > CUT.from - 24 && s < CUT.to + 24 && side === CUT.side ? 1 : 0; if (h) y = Math.min(y, lerp(y, 0.6 + d * 0.16, sstep(CUT.from - 24, CUT.from, s) * (1 - sstep(CUT.to, CUT.to + 24, s)))); const out = course.road.shore; if (out !== undefined && s < out) y = lerp(y, -5.4, sstep(out, out - 46, s)); return y;                       // shore (only r8b): the metre at which the forest ends in the great river
}

const OUT = [0.3, 1.2, 2.4, 4.2, 6.5, 9.5, 13.5, 19, 27, 39, 56, 80, 118, 190];
class Mesh { constructor() { this.P = []; this.N = []; this.S = []; this.I = []; this.rows = []; this.W = []; }
  build(keep, extra) { const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(this.S, 3)); g.setIndex(this.I); g.computeVertexNormals(); if (extra === 'land') { const n = g.attributes.normal.array, a = new Int8Array(n.length / 3 * 4); for (let i = 0; i < n.length / 3; i++) { const up = n[i * 3 + 1] < 0 ? -1 : 1; for (let k = 0; k < 3; k++) a[i * 4 + k] = Math.round(n[i * 3 + k] * 127 * up); a[i * 4 + 3] = Math.round(this.W[i] * 127); } g.setAttribute('aN', new THREE.BufferAttribute(a, 4, true)); g.deleteAttribute('normal'); } else if (extra === 'wood') g.setAttribute('aW', new THREE.Float32BufferAttribute(this.W, 4)); else g.deleteAttribute('normal'); return { g, rows: this.rows }; } }

/** Forest floor: rows every 5 m, denser beside the road. The gorge is part of it: there the two sides meet under the bridge. */
export function floor(course, keep) {
  const M = new Mesh(), a = {}, end = AT.tree - 60, first = course.road.shore !== undefined ? course.road.shore - 64 : -356, n = Math.round((end - first) / 4), m = OUT.length; let base = [];
  for (let i = 0; i <= n; i++) {
    const s = first + (end - first) * i / n; course.row(s, a); const c = Math.cos(a.th), q = Math.sin(a.th), row = []; const under = s > AT.rim - 14 && s < AT.far + 26;
    for (const side of [-1, 1]) for (let j = under ? -2 : 0; j < m; j++) {
      const d = j < 0 ? 0 : OUT[j], e = course.edge(s, side), l = side * (j === -2 ? 0 : j === -1 ? e * 0.5 : e + d), y = course.y(s) + (j < 0 ? floorAt(course, s, side, -(e + 0) * (j === -2 ? 1 : 0.5)) : floorAt(course, s, side, d)) - (j < 0 ? 0.6 : 0); row.push(M.P.length / 3); M.P.push(a.x + c * l, y, a.z + q * l); M.S.push(s, l, course.y(s)); M.W.push(under ? 0.1 : clamp(1.15 - d / 5, 0, 1)); }
    if (i) { M.rows.push([s - 5, M.I.length]); const w = row.length / 2, bw = base.length / 2; for (let k = 0; k < 2; k++) { const A = base.slice(k * bw, (k + 1) * bw).slice(-Math.min(w, bw)), B = row.slice(k * w, (k + 1) * w).slice(-Math.min(w, bw)); for (let j = 0; j < A.length - 1; j++) { const [p, r, t, u] = [A[j], A[j + 1], B[j], B[j + 1]]; if (k) M.I.push(p, r, t, r, u, t); else M.I.push(p, t, r, r, t, u); } } } base = row;
  }
  return M.build(keep, 'land');
}
/** Height of the ground at the brink of the gorge (world), and a place on its wall v metres below: [metre, height]. */
export const brinkY = (course, l, far) => { const e = brink(l, far) + (far ? 7 : -7), sd = l < 0 ? -1 : 1; return course.y(e) + floorAt(course, e, sd, Math.max(Math.abs(l) - course.edge(e, sd), 0.2)); };
export const ledge = (l, i, far) => [8, 20, 33, 46][i] + 9 * vn(l / 27 + i * 7, 2.5 * (far ? 1 : -1));
export const wallAt = (course, l, v, far, off = 0) => [brink(l, far) + (far ? -1 : 1) * (stepOut(l, v, far) + off), brinkY(course, l, far) - v];
/** The two walls of the gorge, from their brink down into the river: finer than the forest floor, because the whole flight looks at them. aW: metres across, metres down, far wall (1), how far under the open sky. */
export function gorge(course, keep) {
  const M = new Mesh(), a = {}, L = []; for (let l = -204; l <= 204; ) { L.push(l); l += Math.abs(l) < 70 ? 2.6 : Math.abs(l) < 120 ? 4.5 : 8; }
  for (const far of [false, true]) { const base = M.P.length / 3, V = [-2, -1]; for (let v = 0; v < 62; v += v < 12 ? 1.7 : 2.2) V.push(v); const n = V.length;
    L.forEach((l, i) => { const e = brink(l, far), top = brinkY(course, l, far); V.forEach((v, j) => { const out = v < 0 ? (v === -2 ? -9 : -3) : stepOut(l, v, far), s = e + (far ? -out : out); course.row(clamp(s, AT.lip - 40, AT.far + 40), a); const f = s - clamp(s, AT.lip - 40, AT.far + 40), c = Math.cos(a.th), q = Math.sin(a.th); M.P.push(a.x + c * l + q * f, v < 0 ? top + (v === -2 ? -0.35 : 0.12) : top - v - 0.25 * sstep(0, 2, v), a.z + q * l - c * f); M.S.push(s, l, course.y(s)); M.W.push(l, Math.max(v, 0), far ? 1 : 0, 1 - 0.62 * sstep(4, 50, v)); if (i && j) { const x = base + (i - 1) * n + j - 1, y = base + i * n + j - 1; if (far) M.I.push(x, y, x + 1, x + 1, y, y + 1); else M.I.push(x, x + 1, y, x + 1, y + 1, y); } }); }); }
  M.rows.push([AT.rim, 0]); return M.build(keep, 'wood');
}
/** Where the giant stands: the middle of the long bend. */
export function heart(course) { const a = course.row((AT.tree + AT.treeEnd) / 2, {}); return { x: a.x - Math.cos(a.th) * GIANT.r, z: a.z - Math.sin(a.th) * GIANT.r, y: course.y(AT.tree) - 3 }; }
/** The ground around it, and further on under the crowns: only seen through mist. */
export function clearing(course, keep) {
  const M = new Mesh(), h = heart(course), A = 48, R = [16, 24, 32, 41, 52, 66, 84, 110, 150]; for (let i = 0; i < R.length; i++) for (let j = 0; j <= A; j++) { const t = j / A * Math.PI * 2, x = h.x + Math.cos(t) * R[i], z = h.z + Math.sin(t) * R[i]; M.P.push(x, h.y + 2.5 * hill(x / 23, z / 23) - 5 * sstep(60, 150, R[i]), z); M.S.push(AT.tree + 40, 90, h.y); M.W.push(0.1); if (i && j) { const a = (i - 1) * (A + 1) + j - 1, b = i * (A + 1) + j - 1; M.I.push(a, b, a + 1, a + 1, b, b + 1); } }
  M.rows.push([AT.tree, 0]); return M.build(keep, 'land');
}
/** The giant: a trunk of 50 m across on roots like walls. Where the road enters and leaves nothing stands in its way. */
export function giant(course, keep) {
  const M = new Mesh(), h = heart(course), A = 88, Y = [-4, 0, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66, 78, 92, 108], r = rng(80), fins = Array.from({ length: 11 }, (_, i) => ({ a: (i + (r() - 0.5) * 0.5) / 11 * Math.PI * 2, k: 0.6 + 0.6 * r(), top: 22 + 26 * r() }));
  for (let i = 0; i < Y.length; i++) for (let j = 0; j <= A; j++) {
    const t = j / A * Math.PI * 2, y = Y[i]; let q = GIANT.trunk * (1 - 0.16 * sstep(0, 50, y) + 0.10 * sstep(70, 108, y)) + 0.9 * Math.sin(t * 17 + y * 0.03) + 0.7 * Math.sin(t * 29 + 2 + y * 0.05) + 1.8 * hill(t * 3, y / 14); let fold = 0;
    for (const f of fins) { let d = Math.abs(((t - f.a + 9.42478) % 6.28319) - 3.14159); const u = clamp(1 - y / f.top, 0, 1), e = Math.exp(-((d / (0.055 + 0.05 * u)) ** 2)); q += 13 * f.k * u * u * e + 1.6 * Math.exp(-((d / 0.08) ** 2)); fold = Math.max(fold, e); } q = Math.min(q, GIANT.r - 13.5);
    M.P.push(h.x + Math.cos(t) * q, h.y + y, h.z + Math.sin(t) * q); M.S.push(AT.tree + 40, 90, h.y); M.W.push(t * GIANT.trunk * 0.9, y, 0, 0.35 + 0.4 * fold + 0.25 * sstep(0, 40, y)); if (i && j) { const a = (i - 1) * (A + 1) + j - 1, b = i * (A + 1) + j - 1; M.I.push(a, b, a + 1, a + 1, b, b + 1); } }
  M.rows.push([AT.tree, 0]); return M.build(keep, 'wood');
}
/** Its limbs: [points, radius], long arms of the crown. Used for a mesh and for the leaves on them (plan.js). */
export function limbs(course) {
  const h = heart(course), r = rng(81), L = []; for (let i = 0; i < 17; i++) { const a = (i * 0.38197 + r() * 0.04) * Math.PI * 2, up = 56 + i * 2.6, far = (i < 9 ? 52 + r() * 24 : 40 - (i - 9) * 3.4 + r() * 10), P = []; for (let k = 0; k <= 6; k++) { const t = k / 6, q = 17 + far * t; P.push(new V3(h.x + Math.cos(a + 0.25 * t * (i % 2 ? 1 : -1)) * q, h.y + up + 15 * Math.sin(t * 1.9) + 2 * Math.sin(k * 2 + i), h.z + Math.sin(a + 0.25 * t * (i % 2 ? 1 : -1)) * q)); } L.push([P, 3.4 - i * 0.09]); } return L;
}
export function limbMesh(course, keep) {
  const M = new Mesh(), h = heart(course), side = new V3(), up = new V3(), t = new V3(), p = new V3(); for (const [P, r0] of limbs(course)) { const base = M.P.length / 3, n = 9; for (let i = 0; i < P.length; i++) { t.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize(); side.set(-t.z, 0, t.x).normalize(); up.crossVectors(side, t); const r = r0 * (1 - 0.78 * (i / (P.length - 1))); for (let j = 0; j <= n; j++) { const a = j / n * Math.PI * 2; p.copy(P[i]).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r * 1.1); M.P.push(p.x, p.y, p.z); M.S.push(AT.tree + 40, 90, h.y); M.W.push(a * r, i * 8, 0, 0.5 + 0.5 * Math.sin(a)); if (i && j) { const A = base + (i - 1) * (n + 1) + j - 1, B = base + i * (n + 1) + j - 1; M.I.push(A, A + 1, B, A + 1, B + 1, B); } } } }
  M.rows.push([AT.tree, 0]); return M.build(keep, 'wood');
}

/** The fallen giant: a hollow trunk along the short cut. Holes in its roof let rain, light and roots in. */
export const TUBE = { up: 1.55, inner: 3.32, outer: 4.55, holes: [[2176, 2186, 0.35], [2212, 2219, -0.15], [2241, 2255, 0.25], [2272, 2277, -0.35]] };
export function trunk(course, keep) {
  const M = new Mesh(), a = {}, A = 30, from = CUT.from - 0.5, to = CUT.to + 0.5, mid = (s) => CUT.side * (course.hw(s) + CUT.gap + CUT.width / 2);
  const ring = (s, t, r, inside) => { course.row(s, a); const l = mid(s) + Math.cos(t) * r, h = TUBE.up + Math.sin(t) * r; M.P.push(a.x + Math.cos(a.th) * l, course.y(s) - Math.sin(a.bank) * l + h, a.z + Math.sin(a.th) * l); M.S.push(s, l, course.y(s)); let open = 0.25; for (const [p, q] of TUBE.holes) open = Math.max(open, 1.0 * Math.exp(-((Math.max(0, p - s, s - q) / 6) ** 2))); const ends = Math.exp(-Math.min(s - from, to - s) / 9); M.W.push(s, t * r, inside ? 1 : 0, inside ? clamp(Math.max(open * (0.6 + 0.4 * -Math.sin(t)), ends), 0, 1) : 0.5 + 0.5 * Math.sin(t)); };
  // rows along the trunk, closer together beside the holes
  const at = []; for (let s = from; s < to - 0.6;) { at.push(s); s += TUBE.holes.some(([p, q]) => s > p - 3 && s < q + 2) ? 0.85 : 1.96; } at.push(to); const n = at.length - 1, step = Math.PI * 2 / A;
  // the holes: along every column of the trunk one runs from one row to another, and those two rows are moved to where the wood broke off: in long splinters at both ends, round at the sides. grid: what became of each corner (0 left alone, 1 the edge of a hole, 2 gone)
  const grid = new Uint8Array((n + 1) * (A + 1)), move = new Map(), id = (i, k) => i * (A + 1) + k;
  TUBE.holes.forEach(([p, q, c], j) => { for (let k = 1; k < A; k++) {
    const e = k * step - Math.PI / 2 - c * 2, u = Math.abs(e) / 0.74; if (u > 1.5) continue; const L = (q - p) / 2, f = u < 1 ? (1 - u ** 2.6) ** (1 / 2.6) : 0, jag = (z) => (h2(k + z, 77 + j) - 0.5) * 2.6, lo = p + L * (1 - f) + jag(0) + (k % 2) * 0.5, hi = q - L * (1 - f) + jag(40) - (k % 2) * 0.5, near = (s) => at.reduce((b, v, i) => (Math.abs(v - s) < Math.abs(at[b] - s) ? i : b), 0), i0 = near(lo), i1 = near(hi);
    if (u < 1 && i1 - i0 > 1) { for (let i = i0 + 1; i < i1; i++) grid[id(i, k)] = 2; for (const [i, s, d] of [[i0, lo, -1], [i1, hi, 1]]) { grid[id(i, k)] = 1; move.set(id(i, k), [s - at[i], (h2(i, k) - 0.5) * 0.3 * step, d * (0.10 + 0.22 * h2(k, i))]); } }
    else for (let i = near(p + 1); i <= near(q - 1); i++) move.set(id(i, k), [0, (h2(i, k + 9) - 0.5) * 0.7 * step, 0]); } });
  const rim = new Map(), side = (x, y, by) => { const key = x < y ? x * 1e5 + y : y * 1e5 + x; rim.set(key, (rim.get(key) || 0) | by); };
  for (const inside of [1, 0]) {
    const base = M.P.length / 3; for (let i = 0; i <= n; i++) for (let k = 0; k <= A; k++) { const s = at[i], kk = k % A, m = move.get(id(i, k)) || [0, 0, 0], w = hill(s / (inside ? 3.1 : 5.3) + inside * 20, kk / A * (inside ? 9 : 7)) * (inside ? 0.30 : 0.75), rag = i === n ? (h2(kk, i) - 0.5) * 2.4 : 0; ring(clamp(s + rag + m[0] + (inside ? 0 : m[2]), from - 1, to + 3), kk * step + m[1], (inside ? TUBE.inner : TUBE.outer) + (Math.sin(kk * step) < -0.55 && inside ? 0 : w * (kk ? 1 : 0)), inside); }
    for (let i = 1; i <= n; i++) for (let k = 0; k < A; k++) { if (Math.sin((k + 0.5) * step) < -0.62) continue; const x = id(i - 1, k), y = id(i, k); for (const T of [[x, y, x + 1], [x + 1, y, y + 1]]) { const gone = T.some((v) => grid[v] === 2); if (inside) for (let j = 0; j < 3; j++) side(T[j], T[(j + 1) % 3], gone ? 1 : 2); if (!gone) M.I.push(...(inside ? T : [T[0], T[2], T[1]]).map((v) => base + v)); } }
  }
  // round the holes one sees how thick the wood is
  { const all = (n + 1) * (A + 1); for (const [key, by] of rim) if (by === 3) { const x = Math.floor(key / 1e5), y = key % 1e5, o = M.P.length / 3; for (const v of [x, y, all + x, all + y]) { M.P.push(...M.P.slice(v * 3, v * 3 + 3)); M.S.push(...M.S.slice(v * 3, v * 3 + 3)); M.W.push(M.W[v * 4], M.W[v * 4 + 1], 1, v < all ? 0.9 : 0.7); } M.I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
  // the broken end: wood between bark and hollow
  const lip = (s) => { const o = M.P.length / 3; for (let k = 0; k <= A; k++) for (const r of [TUBE.inner - 0.02, TUBE.outer + 0.02]) ring(s, k * step, r, 1); for (let k = 0; k < A; k++) { if (Math.sin((k + 0.5) * step) < -0.62) continue; const x = o + k * 2; M.I.push(x, x + 2, x + 1, x + 1, x + 2, x + 3); } }; lip(to); M.rows.push([CUT.from, 0]); return M.build(keep, 'wood');
}

/** Water: beside the village, through the ford, at the bottom of the gorge. Each: { g, from, to (metres of the car in which it shows), flow }. */
export function waters(course, keep) {
  const out = [], a = {}, sheet = (rows, show, flow) => { const M = new Mesh(); rows.forEach((row, i) => row.forEach(([x, y, z, s, l], j) => { M.P.push(x, y, z); M.S.push(s, l, y); if (i && j) { const w = row.length, p = (i - 1) * w + j - 1, q = i * w + j - 1; M.I.push(p, p + 1, q, p + 1, q + 1, q); } })); M.rows.push([0, 0]); out.push({ ...M.build(keep), show, flow }); }, at = (s, l, y) => { course.row(s, a); return [a.x + Math.cos(a.th) * l, y, a.z + Math.sin(a.th) * l, s, l]; };
  if (course.road.shore === undefined) { const y = course.y(100) + POOL.village, rows = []; for (let s = -356; s <= 330; s += 14) rows.push([100, 60, 40, 28, 20, 14].map((l) => at(s, -l - 6, y))); const th = course.th(100); sheet(rows, [-400, 420], [Math.sin(th), -Math.cos(th), 0.5, 1]); }
  { const y = course.y(AT.ford + 20) - 0.02, rows = [], th = course.th(AT.ford + 20); for (const s of [AT.ford - 12, AT.ford + 2, AT.ford + 18, AT.ford + 36, AT.fordEnd + 12]) for (const side of [0]) rows.push([-130, -70, -35, -20, -9.2].map((l) => at(s, l, y))); sheet(rows, [AT.ford - 420, AT.ford + 160], [Math.cos(th), Math.sin(th), 1.6, 0]); const right = []; for (const s of [AT.ford - 12, AT.ford + 2, AT.ford + 18, AT.ford + 36, AT.fordEnd + 12]) right.push([9.2, 20, 35, 70, 130].map((l) => at(s, l, y - 0.12))); sheet(right, [AT.ford - 420, AT.ford + 160], [Math.cos(th), Math.sin(th), 1.6, 0]); }
  { const rows = [], th = course.th(AT.river); for (const s of [AT.river - 58, AT.river - 24, AT.river, AT.river + 24, AT.river + 58]) rows.push([-205, -120, -70, -30, 0, 30, 70, 120, 205].map((l) => at(s, l, POOL.gorge))); sheet(rows, [AT.rim - 260, AT.tree + 40], [Math.cos(th), Math.sin(th), 2.6, 2]); }
  return out;
}
