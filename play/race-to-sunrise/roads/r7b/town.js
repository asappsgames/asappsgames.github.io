// The big things only r7b has: the hill of the town as one sees it from the water, the hollow with the market under the leap, the edge of the hillside street, and the land outside the gate.
import { V3, clamp, lerp, sstep, rng, keyed } from '../../util.js';
import { M, CLEAR, Heap, TINTS } from '../r7/mason.js';
import { along } from '../r7/town.js';
import { AT, CUT } from './shape.js';

const UP = new V3(0, 1, 0), STONE = [0.60, 0.52, 0.40, 0.3], SLAB = [0.5, 0.42, 0.32, 0.5];
const FOOT = [[-0.02, -0.12, 0.6], [0.0, 0.18, 0.8], [0.05, 0.22], [0.62, 0.22], [0.66, 0.18]], BEAM = [[-0.02, -0.12, 0.6], [0.0, 0.26, 0.8], [0.06, 0.34], [0.66, 0.34], [0.74, 0.26], [0.78, -7.5]], WAVE = [[-0.02, -0.12, 0.6], [0.0, 0.30, 0.8], [0.10, 1.10], [0.02, 1.16, 0.8], [0.02, 1.30], [0.10, 1.36], [1.45, 1.36], [1.55, 1.28], [1.75, -8]];
const KERB = [[-0.02, -0.12, 0.6], [0, 0.15, 0.8], [0.05, 0.20], [CLEAR + 0.06, 0.23, 0.6]], WALL = [[-0.02, -0.12, 0.6], [0.02, 0.12, 0.8], [0.05, 0.62], [0.0, 0.66, 0.7], [0.0, 0.78], [0.05, 0.84], [0.42, 0.84], [0.47, 0.78], [0.47, -9, 0.8]], FIELD = [[-0.02, -0.12, 0.7], [0.03, 0.42, 0.8], [0.10, 0.50], [0.42, 0.52], [0.50, 0.42], [0.55, -0.1, 0.7]];

/** Kerbs, walls and floors along the road. squares: [from, to, side, depth]. */
export function lay(K, squares) {
  const C = K.course, to = C.road.to - 6, floor = (a, b, sd, d) => along(K, a, b, 3, sd, M.FLOOR, [[CLEAR + 0.04, 0.225], [CLEAR + d * 0.33, 0.24], [CLEAR + d * 0.66, 0.25], [CLEAR + d + 0.1, 0.26, 0.6]], { tint: SLAB });
  // the mole: on the left the quay, on the right the wall against the waves; the harbour lies on the left
  along(K, -416, AT.quay3Turn + 2, 5, -1, M.QUAY, BEAM); along(K, -416, AT.mole3Turn - 20, 5, 1, M.QUAY, WAVE); along(K, AT.mole3Turn - 20, AT.quay3Turn, 3, 1, M.KERB, KERB);
  along(K, AT.quay3Turn, AT.stairs, 3, 1, M.KERB, KERB); along(K, AT.quay3Turn + 2, AT.stairs, 3, -1, M.KERB, KERB); for (const sd of [-1, 1]) along(K, AT.stairs, AT.top + 4, 3, sd, M.KERB, FOOT);
  along(K, AT.top + 4, AT.ramp + 30, 3, -1, M.KERB, KERB); along(K, AT.top + 4, AT.footTurn + 86, 3, 1, M.KERB, KERB); along(K, AT.footTurn + 86, AT.roofs3 - 4, 3, 1, M.PLASTER, WALL, { tint: [0.62, 0.50, 0.33, 0.21] }); along(K, AT.roofs3 - 4, AT.ramp + 30, 3, 1, M.KERB, KERB);
  for (const sd of [-1, 1]) { along(K, AT.ramp + 30, AT.lip - 0.5, 3, sd, M.KERB, FOOT); along(K, AT.land + 0.5, AT.touch + 30, 3, sd, M.KERB, FOOT); along(K, AT.touch + 30, AT.arch + 8, 3, sd, M.KERB, KERB); along(K, AT.arch + 8, to, 6, sd, M.RUBBLE, FIELD, { tint: [0.46, 0.39, 0.29, 0.4] }); }
  for (const q of squares) floor(...q);
  // outside the gate: verge, ditch, fields. Everything comes back every 168 m
  for (const sd of [-1, 1]) along(K, AT.arch + 8, to, 7, sd, M.EARTH, (s) => [0.5, 1.6, 3.2, 6, 12, 22, 40, 70].map((x) => [x, verge(s, sd, x)]), { tint: [0.4, 0.34, 0.24, 0.5], smooth: true });
}
const roll = (s, k) => Math.sin(s / 168 * 6.2831853 * 2 + k) * 0.5 + Math.sin(s / 168 * 6.2831853 * 5 + k * 2.3) * 0.25;
const LAND = [[0.5, -0.12, 0], [1.6, 0.05, 0], [3.2, 0.12, 0], [6, 0.35, 0.2], [12, 1.0, 0.5], [22, 1.9, 0.9], [40, 1.6, 1.4], [70, -7, 0]];
/** Height of the fields beside the road outside the gate, x metres from its edge. */
export const verge = (s, sd, x) => { let i = 1; while (i < LAND.length - 1 && x > LAND[i][0]) i++; const [x0, h0, w0] = LAND[i - 1], [x1, h1, w1] = LAND[i], t = clamp((x - x0) / (x1 - x0), 0, 1), h = lerp(h0 + w0 * roll(s, sd + i - 4), h1 + w1 * roll(s, sd + i - 3), t); return lerp(Math.max(h, -0.3), h, sstep(AT.arch + 8, AT.arch + 90, s)); };

/** The hollow under the leap: the market on its floor, walls all round. at(a, b): a metres on from the lip, b to the right. */
export class Hollow {
  constructor(K) { const C = K.course; this.K = K; this.ax = C.axes(AT.lip); this.th = this.ax.th; this.y = C.y(AT.ramp) - 13; this.top = C.y(AT.ramp + 20); this.long = AT.land - AT.lip; this.wide = 37; }
  at(a, b) { return this.ax.at(a, b); }
  #face(p, n, m, tint, w) { const H = this.K.heap; H.begin(AT.lip + 30); H.face(p.map(([a, b, y, u, v]) => { const [x, z] = this.at(a, b); return [x, y, z, AT.lip + clamp(a, 0, this.long), b, v ?? 0, u ?? 0, 1]; }), new V3(this.ax.sin * n[0] + this.ax.cos * n[1], n[2] || 0, -this.ax.cos * n[0] + this.ax.sin * n[1]), m, tint, w); H.end(); }
  build() {
    const { K, y, top, long: L, wide: W } = this, C = K.course, hw = C.hw(AT.lip) + 0.66, land = C.y(AT.land), lw = C.hw(AT.land) + 0.66, LIT = [0.5, 0.42, 0.32, 1], ROCK = [0.52, 0.43, 0.31, 1];
    for (let a = 0; a < L; a += L / 8) for (let b = -W; b < W; b += W / 4) this.#face([[a, b, y], [a + L / 8, b, y], [a + L / 8, b + W / 4, y], [a, b + W / 4, y]], [0, 0, 1], M.FLOOR, LIT, [1, 1]);
    const wall = (a, b0, b1, y1, n, m = M.ASHLAR) => this.#face([[a, b0, y, 0, 0], [a, b1, y, b1 - b0, 0], [a, b1, y1, b1 - b0, y1 - y], [a, b0, y1, 0, y1 - y]], [n, 0], m, ROCK, [b1 - b0, y1 - y]); wall(0.1, -hw, hw, C.y(AT.lip) - 0.05, 1); wall(L - 0.1, -lw, lw, land + 0.15, -1); for (const sd of [-1, 1]) { const o = sd > 0 ? [hw, W + 9] : [-W - 9, -hw], p = sd > 0 ? [lw, W + 9] : [-W - 9, -lw]; wall(0.1, ...o, top + 0.9, 1, M.RUBBLE); wall(L - 0.1, ...p, land - 0.5, -1, M.RUBBLE); }
    // terraces left and right of the ramp and of the landing
    for (const sd of [-1, 1]) { this.#face([[-46, sd * 5.8, top], [0, sd * hw, top], [0, sd * (W + 9), top], [-46, sd * (W + 9), top]], [0, 0, 1], M.FLOOR, SLAB, [1, 1]); for (let a = -46; a < -1; a += 6) { const b = Math.min(a + 6, -0.5), p = C.y(AT.lip + a), q = C.y(AT.lip + b), l = (s) => sd * (C.hw(s) + 0.62); if (q < top) continue; this.#face([[a, l(AT.lip + a), top, a, 0], [b, l(AT.lip + b), top, b, 0], [b, l(AT.lip + b), q + 0.2, b, q - top], [a, l(AT.lip + a), Math.max(p, top) + 0.2, a, p - top]], [0, sd], M.RUBBLE, [0.52, 0.43, 0.31, 0.4], [60, 8]); } }
  }
}

/** The hill of the town above the harbour, built for the view from the water: hundreds of houses that look at the sea. x, n: world, n = to the north. */
export function hill(K) {
  const C = K.course, H = new Heap(142000), r = rng(9191), q = {}, path = []; for (let s = AT.quay - 60; s < AT.palace; s += 5) { C.row(s, q); path.push([q.x, -q.z, q.y, q.hw, s]); } const quayN = -C.row(AT.quay3, q).z, stairX = C.row(AT.stairs + 60, q).x, base = C.y(AT.quay) - 0.4;
  const found = [0, null], near = (x, n) => { let m = 1e9, k = 0; const N = path.length; for (let i = 0; i < N; i += 6) { const p = path[i], d = (p[0] - x) ** 2 + (p[1] - n) ** 2; if (d < m) { m = d; k = i; } } for (let c = k, i = Math.max(0, c - 5); i < Math.min(N, c + 6); i++) { const p = path[i], d = (p[0] - x) ** 2 + (p[1] - n) ** 2; if (d < m) { m = d; k = i; } } found[0] = Math.sqrt(m); found[1] = path[k]; return found; }; // always the same pair: take it apart at once
  const SLOPE = [[0, 0], [60, 1.5], [200, 9], [265, 14], [420, 29], [540, 33.5], [640, 38], [900, 41], [1080, 44], [2000, 46]], RIDGE = [[1060, 0], [1250, 26], [1450, 78], [1650, 128], [1850, 150]];
  const T = (x, n) => { const d = n - quayN - 0.05 * Math.abs(x - 60), h = base + keyed(SLOPE, d) + keyed(RIDGE, d) * (0.34 + 0.66 * Math.exp(-(((x - 60) / 430) ** 2))) + 34 * sstep(stairX - 110, stairX - 420, x) * sstep(60, 460, d) * sstep(1500, 700, d) + 1.1 * Math.sin(x * 0.03) + 0.8 * Math.sin(n * 0.045 + x * 0.013), [dist, o] = near(x, n), out = dist - o[3]; return Math.min(h, o[2] - 0.45 + Math.max(0, out - 9) * 0.10 + Math.max(0, out - 70) * 0.35); };
  // the ground, coarse: houses stand on it
  const d = 30, x0 = -760, n0 = quayN + 6, Y = new Map(), at = (i, j) => { const k = i * 1000 + j; if (!Y.has(k)) Y.set(k, T(x0 + i * d, n0 + j * d)); return Y.get(k); }, v = new V3(); H.begin(0);
  for (let i = 0; i < 55; i++) for (let j = 0; j < 62; j++) { const x = x0 + i * d, n = n0 + j * d, [dist, o] = near(x + d / 2, n + d / 2); if ((dist < 26 && o[4] > AT.quay3) || (dist < 66 && o[4] > AT.ramp - 6 && o[4] < AT.porch)) continue; v.set(-(at(i + 1, j) - at(i, j)) / d, 1, (at(i, j + 1) - at(i, j)) / d).normalize(); H.face([[x, at(i, j), -n, 0, 99, 0, 0, 1], [x + d, at(i + 1, j), -n, 0, 99, 0, 0, 1], [x + d, at(i + 1, j + 1), -n - d, 0, 99, 0, 0, 1], [x, at(i, j + 1), -n - d, 0, 99, 0, 0, 1]], v, M.EARTH, [0.3, 0.26, 0.2, 0.5]); } H.end();
  const L = Object.create(Object.getPrototypeOf(K)); Object.assign(L, { heap: H, r: () => r(), course: C }); const homes = [], glow = []; let count = 0; const face = H.face; let back_ = true; H.face = function (p, v, m, c, w) { if (back_ || v.z > -0.7 || m === M.TILES) face.call(this, p, v, m, c, w); };                                                         // walls nobody ever sees are left out
  for (let n = quayN + 26, row = 0; n < quayN + 1560; row++, n += n < quayN + 440 ? 15 : n < quayN + 1000 ? 30 : 42) { const deep = n > quayN + 440; for (let x = -660 + 8 * (row % 2); x < (n > quayN + 1050 ? 640 : 800); ) {
    const wide = (7 + 5 * r()) * (deep ? 1.65 : 1), mid = x + wide / 2, m = n + (r() - 0.5) * 4, [dist, o] = near(mid, m + 5), out = dist - o[3], back = 8 + 2.5 * r(); x += wide + (r() < 0.2 ? 3 + 3 * r() : 0.2); const low = o[4] > AT.footTurn + 60 && o[4] < AT.roofs3 && m < o[1]; if (out < (low ? 17 : 20) || r() < (n > quayN + 1050 ? 0.30 : 0.06) || (Math.abs(mid - stairX) < 27 && m > quayN + 180 && m < quayN + 480)) continue;
    const y0 = T(mid, m + 4), F = r() < (deep ? 0.6 : 0.42) ? 3 : 2; let top = y0 + F * 3.15 + 0.7 + r(); if (low && out < 90) top = Math.min(top, o[2] - 0.2 - 0.03 * out + 0.7 * r()); if (top < y0 + 2.6) continue; if (o[4] > AT.ramp - 20 && o[4] < AT.porch && out < 56) continue;
    const pick = r(); back_ = low && out < 90; L.house({ a: { x: mid - wide / 2, z: -m, y: y0, s: AT.quay, lat: 99 }, b: { x: mid + wide / 2, z: -m, y: y0, s: AT.quay, lat: 99 }, n: { x: 0, z: 1 }, top, depth: back, tint: TINTS.sea[Math.floor(r() * 8) % 8], wall: M.FAR, foot: y0 - 1.4, roof: pick < 0.12 ? 'flat' : pick < 0.36 ? 'hip' : pick < 0.52 ? 'turned' : 'gable', plain: true, belt: false, pitch: 0.36 + 0.08 * r(), at: 0 }); count++; if (low && out < 80) homes.push({ x: mid, n: m + back / 2, top, s: o[4], back, flat: pick < 0.12 });
    for (let k = 0; k < 2; k++) if (r() < 0.62) glow.push([mid + (r() - 0.5) * wide * 0.8, y0 + 1.6 + 3.1 * Math.floor(r() * F), -m + 0.4, 0.5 + r() * r() * 1.4, r()]);
  } } back_ = true;
  for (let s = AT.quay3Turn + 10; s < AT.touch; s += 13) for (const sd of [-1, 1]) { const p = C.row(s, q), l = sd * (p.hw + (s > AT.stairs && s < AT.top ? 2 : 0.4)); if (s > AT.lip - 4 && s < AT.land + 4) continue; glow.push([p.x + Math.cos(p.th) * l, p.y + 4.2, p.z + Math.sin(p.th) * l, 2.2, 0.3]); }                                                                    // the lamps of the streets one is going to drive: the great stairway is a double line of light
  return { mesh: H.mesh(), T, homes, glow, count, x: stairX, n: quayN };
}

/** Hills around the last piece of road: it runs on a ridge towards the place where the sun comes up. a: metres on from the finish, b: to the right. */
export function country(K) {
  const H = new Heap(26600), C = K.course, ax = C.axes(AT.finish), y0 = C.y(AT.finish), n = new V3(), wave = (a, b) => Math.sin(a * 0.0051 + b * 0.0023 + 0.7) * Math.sin(b * 0.0062 - a * 0.0017 + 1.9);
  const f = (a, b) => { const o = Math.abs(b), valley = sstep(900, 160, o - 0.12 * Math.max(a, 0)); return y0 - 9.5 - 24 * sstep(60, 420, o) + 15 * wave(a, b) * sstep(90, 400, o) + (34 + 60 * (0.5 + 0.5 * Math.sin(b * 0.0031 + 0.9))) * sstep(900, 3400, a + 0.4 * o) * (1 - 0.82 * valley) + 46 * sstep(500, 1500, o) * (0.4 + 0.6 * Math.sin(a * 0.0016 + b * 0.0009)) ** 2; };
  const d = 62, P = (i, j) => { const a = -900 + i * d, b = -2300 + j * d, [x, z] = ax.at(a, b); return [x, f(a, b) - (Math.abs(b) < 66 ? 4 : 0), z, AT.finish, 99, 0, 0, 1]; }; H.begin(0);
  for (let i = 0; i < 88; i++) for (let j = 0; j < 75; j++) { const a = -900 + i * d, b = -2300 + j * d; if (a < -640 && Math.abs(b) < 260) continue; const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], ga = (q[1][1] - q[0][1]) / d, gb = (q[3][1] - q[0][1]) / d; n.set(-ga * ax.sin - gb * ax.cos, 1, ga * ax.cos - gb * ax.sin).normalize(); H.face(q, n, M.EARTH, [0.4, 0.34, 0.24, 0.5]); } H.end(); return { mesh: H.mesh(), f, ax };
}
