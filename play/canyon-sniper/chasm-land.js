// The land of the salt chasm, grown in code: the hole with its terraces, the towers of salt, the heights. No files, no three.js (dev/canyon-sniper/rock.mjs reads it too, for the daily targets).
// Metres; the rifle lies at (0, 452, 0) on its own tower and looks along -z, the plain is flat at SALT. Every mesh: { P: Float32 xyz, N: xyz, C: [sky seen, hollow, colour shift, kind] 0..1, I }.
export const SALT = 232;
export const HOLE = { x: -30, z: -800, r: 205, floor: -950 };
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (i, j, k = 0) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** smooth noise 0..1. wrap: x repeats after so many cells. It is asked six million times while the place is made: no list and no function may be created in here (they were 200 MB of garbage) */
const noise = (x, y, seed = 0, wrap = 0) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = wrap ? ((i % wrap) + wrap) % wrap : i, b = wrap ? ((i + 1) % wrap + wrap) % wrap : i + 1; return lerp(lerp(hash(a, j, seed), hash(b, j, seed), u), lerp(hash(a, j + 1, seed), hash(b, j + 1, seed), u), v); };
const fbm = (x, y, seed, wrap = 0, n = 4) => { let s = 0, a = 0.5, k = 1; for (let o = 0; o < n; o++) { s += a * noise(x * k, y * k, seed + o * 17, wrap * k); a *= 0.5; k *= 2; } return s / (1 - 0.5 ** n); };

// ---------------------------------------------------------------- the beds: hard ones stand out, soft ones are washed back. The same pile everywhere on the plain, going down for ever
const BEDS = (() => { const out = []; let y = 480, i = 0; while (y > -980) { const h = 2.2 + 9 * hash(i, 3) ** 2; out.push({ y, h, hard: hash(i, 5) }); y -= h; i++; } return out; })();
/** -1 (soft) .. 1 (hard) at a height, with rounded edges */
export function bed(y) { let a = 0, b = BEDS.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (BEDS[m].y >= y) a = m; else b = m - 1; } const B = BEDS[a], t = (B.y - y) / B.h, w = Math.min(t, 1 - t) * B.h; return (B.hard * 2 - 1) * clamp(w / 0.9, 0, 1); }

// ---------------------------------------------------------------- the hole
// terraces: at so many metres under the plain the wall steps in by so much
const STEPS = [[9, 5], [31, 11], [66, 7], [104, 13], [158, 9], [221, 12], [300, 9], [392, 10], [500, 8], [640, 7]];
/** radius of the hole at angle a (0 = +x, quarter = +z) and height y */
export function holeR(a, y) {
  const d = SALT - y, s = a / TAU, lobes = 1 + 0.055 * Math.sin(3 * a + 0.8) + 0.035 * Math.sin(5 * a + 2.1) + 0.018 * Math.sin(9 * a);
  let r = HOLE.r * lobes;
  for (let i = 0; i < STEPS.length; i++) { const at = STEPS[i][0], by = STEPS[i][1]; r -= by * sstep(at - 1.6, at + 1.6, d + (noise(s * 14, at, 71, 14) - 0.5) * 11) * (0.55 + 0.9 * noise(s * 9, at * 0.3, 72, 9)); }
  r += (fbm(s * 46, d / 70, 5, 46) - 0.5) * 19 + (Math.abs(fbm(s * 90, d / 160, 9, 90, 3) - 0.5) * -26 + 4) * sstep(3, 26, d) + bed(y + (noise(s * 7, 1, 8, 7) - 0.5) * 12) * 1.9 * sstep(2, 8, d);
  return r + 2.6 * Math.exp(-d / 2.4) * 0 - sstep(3.2, 0, d) * 2.2;           // the crust hangs over a little
}
/** the wall as a mesh. na: points around, rows: heights */
function wall(na, ys, floorDark = 0) {
  const nr = ys.length, P = new Float32Array(na * nr * 3), R = new Float32Array(na * nr), C = new Float32Array(na * nr * 4), I = new Uint32Array(na * (nr - 1) * 6); let o = 0;
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = i / na * TAU, r = holeR(a, ys[j]), k = j * na + i; R[k] = r; P[k * 3] = HOLE.x + Math.cos(a) * r; P[k * 3 + 1] = ys[j]; P[k * 3 + 2] = HOLE.z + Math.sin(a) * r; }
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) {
    const k = j * na + i, q = R[k], d = SALT - ys[j], around = (R[j * na + (i + 1) % na] + R[j * na + (i + na - 1) % na]) / 2, up = R[Math.max(0, j - 1) * na + i], open = HOLE.r * HOLE.r / (HOLE.r * HOLE.r + d * d * 0.55);
    // sky: how much of the opening it sees; less in a gully and under a ledge, more on a terrace
    C[k * 4] = clamp(open * (0.72 + (up - q) * 0.05) + (around - q) * 0.05, 0.03, 1); C[k * 4 + 1] = clamp(0.5 + (around - q) * 0.16 + (up - q) * 0.05, 0, 1); C[k * 4 + 2] = 0.5; C[k * 4 + 3] = clamp(d / 900, 0, 1);
    if (j < nr - 1) { const n = j * na + (i + 1) % na; I[o++] = k; I[o++] = k + na; I[o++] = n; I[o++] = n; I[o++] = k + na; I[o++] = n + na; }
  }
  return finish(P, C, I, true);
}
/** smooth normals; inside: they point to the axis of the hole */
function finish(P, C, I, inside) {
  const N = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; }
  let sign = 0; for (let i = 0; i < P.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; if (inside) sign += N[i] * (HOLE.x - P[i]) + N[i + 2] * (HOLE.z - P[i + 2]); }
  if (inside && sign < 0) { for (let i = 0; i < N.length; i++) N[i] = -N[i]; for (let t = 0; t < I.length; t += 3) { const s = I[t]; I[t] = I[t + 1]; I[t + 1] = s; } }
  return { P, N, C, I };
}
const rows = (from, to, fine, wide) => { const out = [from]; while (out.at(-1) > to) { const y = out.at(-1), near = Math.min(...STEPS.map(([d]) => Math.abs(SALT - y - d))); out.push(y - lerp(fine, wide, sstep(3, 14, near))); } return out; };

// ---------------------------------------------------------------- towers of salt. x, z, height, radius, seed; the first one carries the rifle
export const TOWERS = [
  [2, 22, 218.4, 25, 1, 0], [-505, -520, 118, 40, 2, 1], [-735, -905, 224, 74, 3, 2], [452, -1075, 188, 40, 4, 3], [668, -648, 104, 48, 5, 1], [-335, -1395, 262, 58, 6, 3], [262, -1560, 176, 78, 7, 2], [918, -1345, 226, 96, 8, 4], [-1130, -1420, 250, 120, 9, 2],
  [70, -2050, 300, 82, 10, 3], [-452, -268, 62, 25, 11, 1], [405, -300, 48, 22, 12, 1], [-905, -420, 96, 46, 13, 4], [1230, -720, 140, 74, 14, 2], [560, -1890, 236, 112, 15, 4], [-820, -2150, 300, 140, 16, 2], [1500, -1750, 262, 130, 17, 4], [-1650, -900, 210, 124, 18, 2],
  [-585, -575, 46, 15, 19, 3], [520, -1010, 74, 20, 20, 1], [735, -700, 38, 17, 21, 0], [-660, -850, 92, 24, 22, 3], [-250, -1330, 118, 30, 23, 1], [1010, -1090, 88, 28, 24, 1], [-1010, -1330, 120, 34, 25, 3], [348, -1500, 92, 32, 26, 1]
];
/** radius of a tower at angle a and share u of its height (0 foot, 1 top). The last number of a tower says what became of it: 0 column, 1 mushroom, 2 steps, 3 needle, 4 broad with a saddle */
export function towerR(T, a, u) {
  const [, , h, r, seed, kind] = T, y = SALT + h * u, s = a / TAU, home = seed === 1;
  let k = home ? 1 + 1.9 * (1 - u) ** 2.2 : 0.80 + 0.62 * (1 - u) ** 3 - 0.20 * Math.exp(-(((u - 0.13) / 0.07) ** 2)) + 0.16 * sstep(0.62, 0.84, u) * hash(seed, 1) - 0.12 * sstep(0.35, 0.5, u) * hash(seed, 2);          // wide foot, a waist where the salt wind gnaws, a cap that hangs over
  if (kind === 1) k = 0.66 + 0.75 * (1 - u) ** 5 - 0.22 * Math.exp(-(((u - 0.20) / 0.12) ** 2)) + 0.62 * sstep(0.50, 0.74, u) - 0.10 * sstep(0.86, 0.97, u);
  else if (kind === 2) { k = 1.42 - 0.92 * u; for (const [at, by] of [[0.24, 0.20], [0.47, 0.16], [0.70, 0.15]]) k += by * (0.5 - sstep(at - 0.035, at + 0.035, u + (noise(s * 6, at * 9, seed, 6) - 0.5) * 0.10)); }
  else if (kind === 3) k = 0.42 + 1.25 * (1 - u) ** 3.2 - 0.10 * Math.exp(-(((u - 0.16) / 0.08) ** 2)) + 0.10 * Math.exp(-(((u - 0.62) / 0.10) ** 2)) - 0.16 * sstep(0.7, 1, u);
  else if (kind === 4) k = (1.05 + 0.5 * (1 - u) ** 2.4 - 0.12 * Math.exp(-(((u - 0.12) / 0.06) ** 2))) * lerp(1, 0.62 + 0.55 * Math.cos(a - seed) ** 2, sstep(0.45, 0.72, u));
  k *= 1 + 0.17 * Math.sin(2 * a + seed) + 0.10 * Math.sin(3 * a + seed * 2.3) + 0.06 * Math.sin(5 * a + seed * 1.7);
  let q = r * k + (fbm(s * 13, y / 34, seed * 7, 13) - 0.5) * r * 0.42 + (Math.abs(fbm(s * 22, y / 90, seed * 11, 22, 3) - 0.5) * -0.62 + 0.09) * r * 0.5 + bed(y) * (home ? 0.6 : 1.7) * sstep(0.02, 0.08, u);
  if (home) q = Math.min(q, 34 + 40 * (1 - u));
  return q * (u > 0.965 ? Math.sqrt(Math.max(0, 1 - ((u - 0.965) / 0.035) ** 2)) : 1);                 // a rounded head
}
/** is a tower between the rifle and a point? pad: metres added to the rock */
export function screened(x, y, z, pad = 0) {
  const top = SALT + 220.4, D = Math.hypot(x, z), ux = x / D, uz = z / D;
  for (let i = 1; i < TOWERS.length; i++) {
    const T = TOWERS[i], along = T[0] * ux + T[1] * uz, r = T[3];
    if (along < 60 || along > D + r || Math.abs(T[0] * uz - T[1] * ux) > r * 1.7 + 6) continue;
    for (let s = Math.max(60, along - r * 1.7); s < Math.min(D - 3, along + r * 1.7); s += r * 0.22) { const u = (top + (y - top) * s / D - SALT) / T[2]; if (u > 0.98 || u < 0) continue; const dx = ux * s - T[0], dz = uz * s - T[1]; if (Math.hypot(dx, dz) < towerR(T, Math.atan2(dz, dx), u) + pad) return true; }
  }
  return false;
}
function tower(T, na, nu) {
  const [x, z, h, r, seed] = T, P = new Float32Array(na * (nu + 1) * 3), C = new Float32Array(na * (nu + 1) * 4), I = new Uint32Array(na * nu * 6), us = []; let o = 0; for (let j = 0; j <= nu; j++) { const t = j / nu; us.push(t < 0.12 ? t * 0.7 : t > 0.93 ? 0.944 + (t - 0.93) * 0.8 : lerp(0.084, 0.944, (t - 0.12) / 0.81)); } us[nu] = 1;
  const R = us.map((u) => { const l = new Float64Array(na); for (let i = 0; i < na; i++) l[i] = towerR(T, i / na * TAU, u); return l; });
  for (let j = 0; j <= nu; j++) for (let i = 0; i < na; i++) {
    const a = i / na * TAU, q = R[j][i], k = j * na + i, av = (R[j][(i + 1) % na] + R[j][(i + na - 1) % na]) / 2, over = R[Math.min(nu, j + 2)][i];
    P[k * 3] = x + Math.cos(a) * q; P[k * 3 + 1] = SALT - (j ? 0 : 1.5) + h * us[j] + (us[j] > 0.93 ? (fbm(a * 2 + 9, q / 9, seed, 0, 3) - 0.5) * r * 0.10 : 0); P[k * 3 + 2] = z + Math.sin(a) * q;
    C[k * 4] = clamp(0.62 + 0.38 * sstep(0, 0.25, us[j]) - clamp((over - q) / r, 0, 0.5) * 0.9 + (q - av) * 0.05, 0.12, 1); C[k * 4 + 1] = clamp(0.5 + (q - av) * 0.14 + (q - over) * 0.02, 0, 1); C[k * 4 + 2] = hash(seed, 9);
    if (j < nu) { const n = j * na + (i + 1) % na; I[o++] = k; I[o++] = k + na; I[o++] = n; I[o++] = n; I[o++] = k + na; I[o++] = n + na; }
  }
  return finish(P, C, I);
}

// ---------------------------------------------------------------- what is where
/** height of what a falling thing or a bullet meets */
/** the edge of the hole (0) and of its ledges (1 ..), looked up: hundreds of sparks ask for it in every picture */
const EDGES = 256; let edges = null;
function edgeAt(a, k) {
  if (!edges) { edges = new Float32Array(EDGES * (STEPS.length + 1)); for (let i = 0; i < EDGES; i++) for (let s = 0; s <= STEPS.length; s++) edges[s * EDGES + i] = holeR(i / EDGES * TAU, s ? SALT - STEPS[s - 1][0] - 5 : SALT - 1); }
  const u = a / TAU * EDGES, i = Math.floor(u), f = u - i, b = k * EDGES; return edges[b + i % EDGES] * (1 - f) + edges[b + (i + 1) % EDGES] * f;
}
export function ground(x, z) {
  for (const T of TOWERS) { const dx = x - T[0], dz = z - T[1], d = Math.hypot(dx, dz); if (d > T[3] * 2.6) continue; const a = (Math.atan2(dz, dx) + TAU) % TAU; if (d < towerR(T, a, 0.5) * 0.98) { let lo = 0.5, hi = 1; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (towerR(T, a, m) > d) lo = m; else hi = m; } return SALT + T[2] * lo; } if (d < towerR(T, a, 0.01)) return SALT + T[2] * 0.06; }
  const dx = x - HOLE.x, dz = z - HOLE.z, d = Math.hypot(dx, dz); if (d < HOLE.r * 1.2) { const a = (Math.atan2(dz, dx) + TAU) % TAU; if (d < edgeAt(a, 0)) { for (let k = 0; k < STEPS.length; k++) if (d > edgeAt(a, k + 1)) return SALT - STEPS[k][0] - 3; return HOLE.floor; } }
  return SALT;
}
/** detail 0.6 .. 1.6. Gives the meshes: hole (upper part), deep, towers (near ones finer) */
export function makeLand(detail = 1) {
  const n = (k) => Math.max(8, Math.round(k * detail / 8) * 8);
  return {
    hole: wall(n(360), rows(SALT, 40, 1.5 / Math.sqrt(detail), 4.6 / Math.sqrt(detail))), deep: wall(n(160), rows(42, HOLE.floor, 5.5, 17)),
    towers: TOWERS.map((T, i) => { const d = Math.hypot(T[0], T[1]), k = i ? clamp(900 / d, 0.45, 1.25) : 0.8; return tower(T, n(76 * k), Math.max(14, Math.round(52 * k * detail))); }),
    rim: Array.from({ length: n(360) }, (_, i) => holeR(i / n(360) * TAU, SALT))
  };
}

// ---------------------------------------------------------------- the way of the land ships: from the far right, close by the near edge of the hole, away to the left. Points x, z
export const LANE = (() => {
  const K = [[2050, -1560], [1560, -1390], [1120, -1210], [760, -985], [455, -745], [215, -575], [-40, -520], [-300, -545], [-560, -640], [-850, -735], [-1200, -770], [-1650, -760]], out = [], at = (i) => K[clamp(i, 0, K.length - 1)];
  for (let i = 0; i < K.length - 1; i++) for (let k = 0; k < 40; k++) { const t = k / 40, [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)], f = (n) => 0.5 * (2 * q[n] + (r[n] - p[n]) * t + (2 * p[n] - 5 * q[n] + 4 * r[n] - s[n]) * t * t + (3 * q[n] - p[n] - 3 * r[n] + s[n]) * t ** 3); out.push([f(0), f(1)]); }
  const L = [out[0]]; let rest = 0; for (let i = 1; i < out.length; i++) { const [ax, az] = out[i - 1], [bx, bz] = out[i], l = Math.hypot(bx - ax, bz - az); let s = 5 - rest; while (s <= l) { L.push([ax + (bx - ax) * s / l, az + (bz - az) * s / l]); s += 5; } rest = l - (s - 5); }
  return L;                 // one point every 5 m
})();
/** a map of the plain for the shader: size x size bytes RGBA, from x0, z0, m metres wide. R: open to the sky, G: wet, B: worn by wheels, A: rough */
export function plainMap(size = 512, x0 = -1500, z0 = -2350, m = 2900) {
  const d = new Uint8Array(size * size * 4), way = new Float32Array(size * size).fill(1e9), step = m / size;
  for (const [x, z] of LANE) { const i = (x - x0) / step, j = (z - z0) / step, R = 9; for (let b = Math.max(0, Math.floor(j - R)); b <= Math.min(size - 1, j + R); b++) for (let a = Math.max(0, Math.floor(i - R)); a <= Math.min(size - 1, i + R); a++) { const e = Math.hypot(a + 0.5 - i, b + 0.5 - j) * step, k = b * size + a; if (e < way[k]) way[k] = e; } }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = x0 + (i + 0.5) * step, z = z0 + (j + 0.5) * step, k = j * size + i, hx = x - HOLE.x, hz = z - HOLE.z, dh = Math.sqrt(hx * hx + hz * hz) - HOLE.r; let ao = 1;
    for (let t = 0; t < TOWERS.length; t++) { const T = TOWERS[t], tx = x - T[0], tz = z - T[1], e = Math.sqrt(tx * tx + tz * tz) - T[3] * 1.35; if (e < 90) ao *= 1 - 0.5 * Math.exp(-Math.max(e, 0) / 20); }
    const big = fbm(x / 420, z / 420, 41), fine = fbm(x / 95, z / 95, 43), wet = sstep(0.53, 0.60, big * 0.72 + fine * 0.28 + 0.05 * Math.exp(-(((z + 430) / 160) ** 2))) * sstep(12, 70, dh) * sstep(20, 46, way[k]);
    d[k * 4] = ao * 255; d[k * 4 + 1] = wet * 255; d[k * 4 + 2] = sstep(34, 6, way[k]) * (0.6 + 0.4 * noise(x / 9, z / 9, 45)) * 255; d[k * 4 + 3] = clamp(fbm(x / 60, z / 60, 47) + 0.35 * sstep(60, 4, Math.abs(dh)), 0, 1) * 255;
  }
  return { d, size, x0, z0, m };
}
