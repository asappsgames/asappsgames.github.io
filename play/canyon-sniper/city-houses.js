// Builds the houses, streets and high rails of the clockwork city out of the plan (city-map.js), as plain lists of corners. No three.js.
// A corner: place, normal, colour (shade, material, seed of the house, extra), uv. On walls uv counts windows across and floors up, everywhere else metres.
import { CANAL, EYE, HILL, RAILS, WATER, street } from './city-map.js';
const { sin, cos, hypot, max, min, abs, floor, round, PI } = Math, TAU = PI * 2;
export const MAT = { plaster: 0, brick: 1, frame: 2, stone: 3, slate: 4, copper: 5, iron: 6, pot: 7, cobble: 8, pane: 9, rock: 10, plank: 11, rail: 12, gold: 13 };
const rnd = (s, k) => { const x = sin(s * 917.13 + k * 71.7) * 43758.5453; return x - floor(x); };

/** a growing list of corners */
export function sheet() {
  const P = [], N = [], C = [], U = [], I = [];
  const o = {
    P, N, C, U, I,
    /** a flat piece with corners in order (seen from outside, against the clock). uv: one pair for each; ao: one for each */
    face(pts, uv, mat, seed, ao = 1, extra = 0) {
      const b = P.length / 3, [a, c, d] = pts, ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      pts.forEach((p, i) => { P.push(p[0], p[1], p[2]); N.push(nx, ny, nz); C.push(typeof ao === 'number' ? ao : ao[i], (mat + 0.5) / 16, seed, extra); U.push(uv[i][0], uv[i][1]); });
      for (let i = 2; i < pts.length; i++) I.push(b, b + i - 1, b + i);
    },
    /** a box with its own axes: middle of the bottom, half width along r, half depth along f, height. open: no bottom, `top` false: no lid */
    box(at, r, f, hw, hd, h, mat, seed, { ao = 1, low = ao, taper = 1, top = true, unit = 1, extra = 0, bottom = false } = {}) {
      const c = (i, j, k) => { const t = k ? taper : 1; return [at[0] + r[0] * i * hw * t + f[0] * j * hd * t, at[1] + (r[1] * i * hw + f[1] * j * hd) * t + k * h, at[2] + r[2] * i * hw * t + f[2] * j * hd * t]; };
      const W = 2 * hw / unit, D = 2 * hd / unit, Hh = h / unit, side = (a, b, w) => o.face([c(...a, 0), c(...b, 0), c(...b, 1), c(...a, 1)], [[0, 0], [w, 0], [w, Hh], [0, Hh]], mat, seed, [low, low, ao, ao], extra);
      side([-1, 1], [1, 1], W); side([1, 1], [1, -1], D); side([1, -1], [-1, -1], W); side([-1, -1], [-1, 1], D);
      if (top) o.face([c(-1, 1, 1), c(1, 1, 1), c(1, -1, 1), c(-1, -1, 1)], [[0, 0], [W, 0], [W, D], [0, D]], mat, seed, ao, extra);
      if (bottom) o.face([c(-1, -1, 0), c(1, -1, 0), c(1, 1, 0), c(-1, 1, 0)], [[0, 0], [W, 0], [W, D], [0, D]], mat, seed, low, extra);
    },
    /** something round and upright: rows of [radius, height above y], n sides */
    round(x, y, z, rows, n, mat, seed, { ao = 1, low = ao, turn = 0, extra = 0, unit = 1 } = {}) {
      for (let k = 0; k + 1 < rows.length; k++) {
        const [r0, y0] = rows[k], [r1, y1] = rows[k + 1], sl = hypot(r1 - r0, y1 - y0) || 1, m = Array.isArray(mat) ? mat[k] : mat;
        const b = P.length / 3, ny = (r0 - r1) / sl, nh = (y1 - y0) / sl, a0 = low + (ao - low) * k / (rows.length - 1), a1 = low + (ao - low) * (k + 1) / (rows.length - 1);
        for (let i = 0; i <= n; i++) { const a = turn + i / n * TAU, c = cos(a), s = sin(a); for (const [r, h, q] of [[r0, y0, a0], [r1, y1, a1]]) { P.push(x + c * r, y + h, z + s * r); N.push(c * nh, ny, s * nh); C.push(q, (m + 0.5) / 16, seed, extra); U.push(i / n * TAU * max(r0, r1) / unit, h / unit); } }
        for (let i = 0; i < n; i++) { const q = b + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
    },
    /** a square bar from a to b */
    bar(a, b, w, mat, seed, { ao = 1, sides = 4, extra = 0 } = {}) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = hypot(...d) || 1; d.forEach((v, i) => { d[i] = v / L; });
      let u = abs(d[1]) < 0.9 ? [-d[2], 0, d[0]] : [1, 0, 0]; const ul = hypot(...u); u = u.map((v) => v / ul); const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      const at = (p, i) => { const t = (i + 0.5) / sides * TAU, c = cos(t) * w * 0.707, s = sin(t) * w * 0.707; return [p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s]; };
      for (let i = 0; i < sides; i++) o.face([at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)], [[0, 0], [w, 0], [w, L], [0, L]], mat, seed, ao, extra);
    },
  };
  return o;
}

// ---------------------------------------------------------------- one house
/** fine: 2 close by, 1 in the middle distance, 0 far away */
export function house(o, H, fine) {
  const { x, z, a, w, d, y0, h, seed: s } = H, c = cos(a), q = sin(a), r = [c, 0, -q], f = [q, 0, c], at = (i, j, y) => [x + r[0] * i + f[0] * j, y, z + r[2] * i + f[2] * j], k = (n) => rnd(s, n);
  if (H.kind === 'church') return church(o, H, fine);
  const stock = H.hill ? [2, 0, 3, 2, 1][floor(k(1) * 5)] : w < 22 && k(1) < 0.4 ? 2 : [0, 1, 1, 3, 0][floor(k(1) * 5)], steep = 0.75 + k(2) * 0.55, cols = max(2, round(w / 3.4)), deep = max(2, round(d / 3.4));
  const gable = w < d * 0.95 || H.kind === 'corner' && k(3) < 0.5;       // the gable looks at the street
  const half = (gable ? w : d) / 2, rise = min(half * (fine ? steep * 1.25 : steep), h * 0.42), mans = !gable && k(4) < 0.45 && fine > 0, eave = y0 + h - rise, floors = max(1, round((eave - y0) / 4.1)), jet = fine > 0 && stock === 2 ? 0.55 : 0, jy = y0 + (eave - y0) * 0.36, lo = 0.34, roof = k(5) < 0.10 ? MAT.copper : MAT.slate;
  H.rise = rise;
  const wall = (p0, p1, yb, yt, n, a0, a1) => { const v0 = (yb - y0) / (eave - y0) * floors, v1 = (yt - y0) / (eave - y0) * floors; o.face([[p0[0], yb, p0[1]], [p1[0], yb, p1[1]], [p1[0], yt, p1[1]], [p0[0], yt, p0[1]]], [[0, v0], [n, v0], [n, v1], [0, v1]], stock, s, [a0, a0, a1, a1]); };
  const walls = (g, yb, yt, a0, a1) => { const p = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => { const v = at(i * (w / 2 + g), j * (d / 2 + g), 0); return [v[0], v[2]]; }); for (let i = 0; i < 4; i++) wall(p[i], p[(i + 1) % 4], yb, yt, i % 2 ? deep : cols, a0, a1); };
  if (jet) { walls(0, y0, jy, lo, 0.62); walls(jet, jy, eave, 0.7, 1); const e = at(0, 0, jy); o.box([e[0], jy - 0.5, e[2]], r, f, w / 2 + jet, d / 2 + jet, 0.5, MAT.plank, s, { top: false, ao: 0.5, bottom: false }); }
  else walls(0, y0, eave, lo, 1);
  // the roof. over: how far it hangs over the wall
  const over = fine ? 0.9 + jet : 0.4, W = w / 2 + over, D = d / 2 + over, ye = eave - over * 0.5, yr = eave + rise, sl = hypot(half + over, yr - ye);
  const A = (i, j, y) => (gable ? at(j, i, y) : at(i, j, y)), LL = gable ? D : W, HH = gable ? W : D, flip = (list) => (gable ? list.slice().reverse() : list);       // i along the ridge, j across
  H.ridge = [A(-(mans ? LL * 0.9 : !gable && k(6) < 0.35 ? LL - half * 0.8 : LL), 0, yr), A(mans ? LL * 0.9 : !gable && k(6) < 0.35 ? LL - half * 0.8 : LL, 0, yr)];
  if (mans) {
    // two slopes on each side, the lower one steep: a mansard
    const ym = eave + rise * 0.62, jm = HH * 0.72, s1 = hypot(HH - jm, ym - ye), s2 = hypot(jm, yr - ym);
    for (const e of [1, -1]) {
      const g = (l) => (e > 0 ? l : l.slice().reverse());
      o.face(flip(g([A(-LL, e * HH, ye), A(LL, e * HH, ye), A(LL * 0.96, e * jm, ym), A(-LL * 0.96, e * jm, ym)])), [[0, s1], [2 * LL, s1], [2 * LL, 0], [0, 0]], roof, s, 0.95, 0.5);
      o.face(flip(g([A(-LL * 0.96, e * jm, ym), A(LL * 0.96, e * jm, ym), A(LL * 0.9, 0, yr), A(-LL * 0.9, 0, yr)])), [[0, s2], [2 * LL, s2], [2 * LL, 0], [0, 0]], roof, s, 1, 1);
      o.face(flip(g([A(e * LL, -e * -HH, ye), A(e * LL, -e * HH, ye), A(e * LL * 0.96, -e * jm, ym), A(e * LL * 0.96, e * jm, ym)]).slice()), [[0, s1], [2 * HH, s1], [2 * HH, 0], [0, 0]], roof, s, 0.95, 0.5);
      o.face(flip(g([A(e * LL * 0.96, e * jm, ym), A(e * LL * 0.96, -e * jm, ym), A(e * LL * 0.9, 0, yr)])), [[0, s2], [2 * jm, s2], [jm, 0]], roof, s, 1, 1);
    }
  } else {
    const hip = !gable && k(6) < 0.35, lr = hip ? LL - half * 0.8 : LL;
    for (const e of [1, -1]) {
      const g = (l) => (e > 0 ? l : l.slice().reverse());
      o.face(flip(g([A(-LL, e * HH, ye), A(LL, e * HH, ye), A(lr, 0, yr), A(-lr, 0, yr)])), [[0, sl], [2 * LL, sl], [LL + lr, 0], [LL - lr, 0]], roof, s, 1, 1);
      if (hip) o.face(flip(g([A(e * LL, e * HH, ye), A(e * LL, -e * HH, ye), A(e * lr, 0, yr)])), [[0, sl], [2 * HH, sl], [HH, 0]], roof, s, 1, 1);
      else {
        // the gable: a wall, sometimes with steps on it like a stair
        const n = gable ? cols : deep, top = floors + rise / 4.1, i = e * (LL - over);
        o.face(flip(g([A(i, e * half, eave), A(i, -e * half, eave), A(i, 0, yr - 0.1)])), [[100 - n / 2, floors], [100 + n / 2, floors], [100, top]], stock, s, 1);
        if (gable && fine && e > 0 && k(7) < 0.5) { const st = 4; for (let m = 0; m < st; m++) { const hw = half * (1 - m / st) + 0.5, yb = eave + rise * m / st, p = A(i + 0.1, 0, yb); o.box(p, r, f, hw, 0.55, rise / st + 1.1, stock === 2 ? 0 : stock, s, { ao: 1, unit: 4, extra: 1 }); } }
      }
    }
    if (fine > 1) { const p = A(-lr, 0, yr), t = A(lr, 0, yr); o.bar([p[0], p[1] + 0.1, p[2]], [t[0], t[1] + 0.1, t[2]], 0.5, roof === MAT.copper ? MAT.copper : MAT.slate, s); }
  }
  if (!fine) return;
  // dormers looking at the street, and at the rifle on the other side
  const nD = gable ? 0 : floor(k(8) * 3.4) + (w > 24 ? 1 : 0);
  for (const e of [1, -1]) for (let i = 0; i < nD; i++) {
    const u = (i + 0.5) / nD * 2 - 1, y = eave + rise * (mans ? 0.12 : 0.20), j = e * (HH - over) * (mans ? 0.93 : 0.80), hw = 1.25, hh = 2.5, p = at(u * (w / 2 - 2.4), j, y), ff = [f[0] * e, 0, f[2] * e], back = min(6, half * 0.7);
    const v = (a_, b_, c_) => [p[0] + r[0] * a_ * hw * e + ff[0] * b_, p[1] + c_, p[2] + r[2] * a_ * hw * e + ff[2] * b_];
    o.face([v(-1, 0, 0), v(1, 0, 0), v(1, 0, hh), v(0, 0, hh + 1.2), v(-1, 0, hh)], [[0, 0], [1, 0], [1, 0.8], [0.5, 1.15], [0, 0.8]], MAT.pane, rnd(s, 20 + i * 2 + e), 1);
    o.face([v(1, 0, 0), v(1, -back, hh), v(1, 0, hh)], [[0, 0], [back, hh], [0, hh]], MAT.slate, s, 0.7);
    o.face([v(-1, 0, 0), v(-1, 0, hh), v(-1, -back, hh)], [[0, 0], [0, hh], [back, hh]], MAT.slate, s, 0.7);
    o.face([v(1.25, 0.4, hh - 0.2), v(1.25, -back, hh - 0.2), v(0, -back, hh + 1.3), v(0, 0.4, hh + 1.3)], [[0, 1.8], [back, 1.8], [back, 0], [0, 0]], MAT.slate, s, 1, 1);
    o.face([v(0, 0.4, hh + 1.3), v(0, -back, hh + 1.3), v(-1.25, -back, hh - 0.2), v(-1.25, 0.4, hh - 0.2)], [[0, 0], [back, 0], [back, 1.8], [0, 1.8]], MAT.slate, s, 1, 1);
  }
  // chimneys with pots
  const nC = 1 + floor(k(9) * 2.6);
  for (let i = 0; i < nC; i++) {
    const u = (k(30 + i) * 1.7 - 0.85), v = (k(40 + i) - 0.5) * 0.9, ph = 2.4 + k(50 + i) * 3.2, yb = yr - abs(v) * rise - 1.2, p = A(u * (LL - over - 1), v * HH, yb), cw = 0.8 + k(60 + i) * 0.9;
    o.box(p, r, f, cw, 0.62, ph + 1.2, MAT.brick, s, { ao: 1, unit: 4, extra: 1 });
    if (fine > 1) { o.box([p[0], p[1] + ph + 1.0, p[2]], r, f, cw + 0.16, 0.78, 0.35, MAT.stone, s, { unit: 4, extra: 1 }); const n = cw > 1.2 ? 3 : 2; for (let m = 0; m < n; m++) { const e = ((m + 0.5) / n * 2 - 1) * cw * 0.8; o.round(p[0] + r[0] * e, p[1] + ph + 1.3, p[2] + r[2] * e, [[0.22, 0], [0.17, 0.9 + k(70 + m) * 0.7], [0.24, 1.1 + k(70 + m) * 0.7]], 6, MAT.pot, s); } }
    H.smoke = H.smoke || [p[0], p[1] + ph + 2.6, p[2]];
  }
  // a corner tower with a witch's hat
  if (fine && (H.kind === 'corner' || w > 21 && k(10) < 0.24)) { const e = k(11) < 0.5 ? -1 : 1, R = 3.1, p = at(e * (w / 2 - 0.6), d / 2 - 0.6, y0 + (eave - y0) * 0.30), hh = eave - p[1] + 4; o.round(p[0], p[1], p[2], [[0.4, -4.5], [R, 0]], 10, MAT.stone, s, { ao: 0.7, extra: 1 }); o.round(p[0], p[1], p[2], [[R, 0], [R, hh]], 10, stock === 2 ? 0 : stock, s, { ao: 1, low: 0.6, unit: 3.6 }); o.round(p[0], p[1] + hh, p[2], [[R + 0.7, -0.4], [R * 0.55, 4.4], [0.05, 9.5]], 10, k(12) < 0.6 ? MAT.copper : MAT.slate, s, { extra: 1 }); }
}
function church(o, H, fine) {
  const { x, z, a, w, d, y0, h, seed: s } = H, c = cos(a), q = sin(a), r = [c, 0, -q], f = [q, 0, c], at = (i, j, y) => [x + r[0] * i + f[0] * j, y, z + r[2] * i + f[2] * j], tw = min(w, d) * 0.23, ht = h * 0.56, n = fine ? 8 : 4, T = at(0, d / 2 - tw, y0);
  // nave
  const nh = h * 0.24, nr = w * 0.42, yr = y0 + nh + nr * 1.25, L = d / 2 + 4;
  for (const e of [1, -1]) {
    const g = (l) => (e > 0 ? l : l.slice().reverse());
    o.face(g([at(e * nr, d / 2 - 2, y0), at(e * nr, -L, y0), at(e * nr, -L, y0 + nh), at(e * nr, d / 2 - 2, y0 + nh)]), [[0, 0], [6, 0], [6, 2.4], [0, 2.4]], MAT.stone, s, [0.4, 0.4, 1, 1], 0.5);
    o.face(g([at(e * (nr + 1), d / 2 - 2, y0 + nh - 0.6), at(e * (nr + 1), -L - 1, y0 + nh - 0.6), at(0, -L - 1, yr), at(0, d / 2 - 2, yr)]), [[0, nr * 1.6], [d, nr * 1.6], [d, 0], [0, 0]], MAT.slate, s, 1, 1);
  }
  o.face([at(nr, -L, y0), at(-nr, -L, y0), at(-nr, -L, y0 + nh), at(0, -L, yr), at(nr, -L, y0 + nh)], [[0, 0], [4, 0], [4, 2.4], [2, 5], [0, 2.4]], MAT.stone, s, [0.4, 0.4, 1, 1, 1], 0.5);
  // tower: three storeys, each a little narrower
  let y = y0; for (const [k, hh] of [[1, 0.46], [0.92, 0.30], [0.84, 0.24]]) { o.box([T[0], y, T[2]], r, f, tw * k, tw * k, ht * hh, MAT.stone, s, { ao: 1, low: y === y0 ? 0.4 : 0.8, unit: 4.2, extra: 0.5 }); y += ht * hh; if (fine) o.box([T[0], y - 0.7, T[2]], r, f, tw * k + 0.6, tw * k + 0.6, 0.9, MAT.stone, s, { unit: 4.2, extra: 1 }); }
  o.round(T[0], y, T[2], [[tw * 1.08, -0.2], [tw * 0.42, h * 0.15], [0.12, h * 0.43]], n, k_(s) < 0.55 ? MAT.copper : MAT.slate, s, { turn: Math.atan2(r[2], r[0]) + PI / n, extra: 1 });
  if (fine) for (const i of [-1, 1]) for (const j of [-1, 1]) { const p = at(i * tw * 0.8, d / 2 - tw + j * tw * 0.8, y); o.round(p[0], p[1], p[2], [[0.7, 0], [0.7, 2.6], [0.95, 2.8], [0.05, 7]], 6, [MAT.stone, MAT.stone, MAT.slate], s, { extra: 1 }); }
  H.tip = [T[0], y + h * 0.43, T[2]]; H.rise = 2;
  H.belfry = [T[0], y - ht * 0.12, T[2]];
}
const k_ = (s) => rnd(s, 90);

// ---------------------------------------------------------------- ground
/** streets, squares and the walls of the canal, as rings around the rifle */
export function streets(o) {
  const out = [], na = 136, az0 = -1.62, az1 = 1.62; for (let r = 60; r < 2700; r *= r < 700 ? 1.052 : 1.11) out.push(r);
  const b = o.P.length / 3, h = (x, z) => { const [s, q] = [x * CANAL.dir[0] + z * CANAL.dir[1], -x * CANAL.dir[1] + z * CANAL.dir[0]]; return s > CANAL.from && abs(q) < CANAL.half + 1 ? WATER - 6 : street(x, z); };
  for (const r of out) for (let i = 0; i <= na; i++) { const a = az0 + (az1 - az0) * i / na, x = sin(a) * r, z = -cos(a) * r, y = h(x, z), e = 4, nx = street(x - e, z) - street(x + e, z), nz = street(x, z - e) - street(x, z + e), l = hypot(nx, 2 * e, nz); o.P.push(x, y, z); o.N.push(nx / l, 2 * e / l, nz / l); o.C.push(0.55, (MAT.cobble + 0.5) / 16, 0.5, 0); o.U.push(0, 0); }
  for (let j = 0; j + 1 < out.length; j++) for (let i = 0; i < na; i++) { const q = b + j * (na + 1) + i; o.I.push(q, q + 1, q + na + 1, q + 1, q + na + 2, q + na + 1); }
}
/** quays: a wall down to the water and a stone edge, bridges over the canal */
export const BRIDGES = [212, 330, 455, 930, 1240];
export function quays(o) {
  const D = CANAL.dir, at = (s, q, y) => [s * D[0] - q * D[1], y, s * D[1] + q * D[0]];
  for (const e of [-1, 1]) for (let s = CANAL.from; s < CANAL.to; s += 26) {
    const t = s + 26, w = CANAL.half, y0 = street(...[0, 2].map((i) => at(s, e * (w + 3), 0)[i])), y1 = street(...[0, 2].map((i) => at(t, e * (w + 3), 0)[i])), g = (l) => (e > 0 ? l : l.slice().reverse());
    o.face(g([at(t, e * w, WATER - 4), at(s, e * w, WATER - 4), at(s, e * w, y0 + 0.9), at(t, e * w, y1 + 0.9)]), [[26, 0], [0, 0], [0, y0 - WATER + 5], [26, y1 - WATER + 5]], MAT.rock, 0.3, [0.5, 0.5, 0.9, 0.9], 0.6);
    o.face(g([at(t, e * w, y1 + 0.9), at(s, e * w, y0 + 0.9), at(s, e * (w + 1.2), y0 + 0.9), at(t, e * (w + 1.2), y1 + 0.9)]), [[26, 0], [0, 0], [0, 1.2], [26, 1.2]], MAT.stone, 0.3, 0.9, 1);
    o.face(g([at(t, e * (w + 1.2), y1 + 0.9), at(s, e * (w + 1.2), y0 + 0.9), at(s, e * (w + 1.2), y0 - 1), at(t, e * (w + 1.2), y1 - 1)]), [[26, 0], [0, 0], [0, 2], [26, 2]], MAT.rock, 0.3, 0.8, 0.6);
    o.face(g([at(t, e * (w + 1.2), y1), at(s, e * (w + 1.2), y0), at(s, e * (w + 9), y0 + 0.05), at(t, e * (w + 9), y1 + 0.05)]), [[26, 0], [0, 0], [0, 8], [26, 8]], MAT.cobble, 0.3, 0.6);
  }
  for (const s of BRIDGES) {
    // a humpback bridge on one arch
    const n = 10, w = CANAL.half + 1.5, hw = 4.4, yb = STREETY(s) + 0.4, up = (q) => yb + 4.6 * (1 - (q / w) ** 2), arch = (q) => WATER - 3 + 10.4 * Math.sqrt(max(0, 1 - (q / (w - 3)) ** 2));
    for (let i = 0; i < n; i++) {
      const q0 = -w + 2 * w * i / n, q1 = -w + 2 * w * (i + 1) / n;
      o.face([at(s - hw, q1, up(q1)), at(s - hw, q0, up(q0)), at(s + hw, q0, up(q0)), at(s + hw, q1, up(q1))].reverse(), [[q1, 0], [q0, 0], [q0, 9], [q1, 9]], MAT.cobble, 0.4, 0.9);
      for (const e of [-1, 1]) { const g = (l) => (e > 0 ? l.slice().reverse() : l), m = s + e * hw; o.face(g([at(m, q0, min(arch(q0), up(q0) - 0.5)), at(m, q1, min(arch(q1), up(q1) - 0.5)), at(m, q1, up(q1) + 1.2), at(m, q0, up(q0) + 1.2)]), [[q0, 0], [q1, 0], [q1, 9], [q0, 9]], MAT.rock, 0.4, [0.55, 0.55, 1, 1], 0.6); }
      if (i && i < n - 1) o.face([at(s - hw, q0, arch(q0)), at(s - hw, q1, arch(q1)), at(s + hw, q1, arch(q1)), at(s + hw, q0, arch(q0))].reverse(), [[q0, 0], [q1, 0], [q1, 9], [q0, 9]], MAT.rock, 0.4, 0.4, 0.6);
    }
  }
}
const STREETY = (s) => street(s * CANAL.dir[0], s * CANAL.dir[1]);

// ---------------------------------------------------------------- high rails
/** one stretch of rail with its trestles. from, to in metres */
export function rail(o, name, from = 0, to = RAILS[name].len, { posts = true, seed = 0.37 } = {}) {
  const L = RAILS[name], n = max(1, round((to - from) / 8)), sec = [];
  for (let i = 0; i <= n; i++) { const s = from + (to - from) * i / n, [x, y, z, dx, dy, dz] = L.at(s), l = hypot(dx, dz) || 1; sec.push({ s, p: [x, y, z], r: [-dz / l, 0, dx / l] }); }
  const at = (c, q, y) => [c.p[0] + c.r[0] * q, c.p[1] + y, c.p[2] + c.r[2] * q];
  for (let i = 0; i < n; i++) {
    const a = sec[i], b = sec[i + 1], quad = (q0, y0, q1, y1, mat, extra = 0, ao = 1) => o.face([at(a, q0, y0), at(b, q0, y0), at(b, q1, y1), at(a, q1, y1)], [[a.s, 0], [b.s, 0], [b.s, hypot(q1 - q0, y1 - y0)], [a.s, hypot(q1 - q0, y1 - y0)]], mat, seed, ao, extra);
    quad(3.9, -0.45, -3.9, -0.45, MAT.plank);                                               // sleepers
    quad(-3.3, -2.9, 3.3, -2.9, MAT.iron, 0, 0.5);                                           // belly
    quad(-3.9, -0.45, -3.3, -2.9, MAT.iron, 1, 0.8); quad(3.3, -2.9, 3.9, -0.45, MAT.iron, 1, 0.8);            // girders with a lattice in them
    for (const e of [-2.03, 2.03]) { quad(e + 0.18, 0, e - 0.18, 0, MAT.rail); quad(e - 0.18, 0, e - 0.18, -0.45, MAT.rail); quad(e + 0.18, -0.45, e + 0.18, 0, MAT.rail); }
  }
  if (!posts) return;
  const m = max(1, round((to - from) / 27));
  for (let i = 0; i <= m; i++) {
    const s = min(to - 1.5, max(from + 1.5, from + (to - from) * i / m)), [x, y, z, dx, , dz] = L.at(s), l = hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l, y0 = street(x, z) - 2, hh = y - 2.9 - y0;
    if (hh < 3) continue;
    const wide = 2.3 + hh * 0.10, p = (e, t) => [x + rx * e * (3.1 + (wide - 2.3) * (1 - t)), y0 + hh * t, z + rz * e * (3.1 + (wide - 2.3) * (1 - t))];
    for (const e of [-1, 1]) o.bar(p(e, 0), p(e, 1), 0.85, MAT.iron, seed, { ao: 0.8 });
    const c = max(1, round(hh / 9)); for (let j = 0; j < c; j++) { o.bar(p(-1, j / c), p(1, (j + 1) / c), 0.34, MAT.iron, seed, { sides: 3, ao: 0.8 }); o.bar(p(1, j / c), p(-1, (j + 1) / c), 0.34, MAT.iron, seed, { sides: 3, ao: 0.8 }); o.bar(p(-1, (j + 1) / c), p(1, (j + 1) / c), 0.44, MAT.iron, seed, { sides: 3, ao: 0.8 }); }
  }
}

/** all houses in pieces that can be left out when they are not in the picture: { near, sheet }, one after the other, so that each can go to the graphics chip and be forgotten before the next is made: all at once they take 90 MB for a moment */
export function* town(houses, sector = 13 * PI / 180) {
  const groups = new Map();
  for (const H of houses) {
    const D = hypot(H.x, H.z), key = floor((Math.atan2(H.x, -H.z) + PI) / sector) * 4 + (D < 620 ? 0 : D < 1050 ? 1 : 2);
    if (!groups.has(key)) groups.set(key, { near: D, list: [] });
    const g = groups.get(key); g.near = min(g.near, D); g.list.push([H, D]);
  }
  for (const g of groups.values()) { const s = sheet(); for (const [H, D] of g.list) house(s, H, D < 560 ? 2 : D < 1050 ? 1 : 0); yield { near: g.near, sheet: s }; }
}
export { EYE, HILL };
