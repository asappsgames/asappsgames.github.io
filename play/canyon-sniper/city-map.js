// The clockwork city on paper: ground, hill, canal, the way of the clock, the high rails with their points, and where every house and lamp stands. No three.js here, so that Node can read it too.
// The rifle lies at (0, 452, 0) and looks along -z. "Front" of the hill is the side it sees.
const { sin, cos, hypot, atan2, max, min, abs, floor, PI } = Math, TAU = PI * 2;
export const EYE = [0, 452, 0], WATER = 225, STREET = 230;
const clamp = (x, a, b) => max(a, min(b, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const h2 = (x, z) => { const s = sin(x * 127.1 + z * 311.7) * 43758.5453; return s - floor(s); };
const noise = (x, z) => { const i = floor(x), j = floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); };

// ---------------------------------------------------------------- the great lines of the plan
/** where the clock tower stands at first, seen 8 degrees left of straight ahead; the moon stands behind it. Where it wants to go: over the lamp works at the foot of the hill */
export const START = [-108.6, -772], END = [28, -545];
const cd = hypot(START[0], START[1]);
/** the canal runs from the rifle to the clock and on behind it */
export const CANAL = { dir: [START[0] / cd, START[1] / cd], half: 23, from: 40, to: 1900 };
/** metres along and beside the canal */
export const canalAt = (x, z) => [x * CANAL.dir[0] + z * CANAL.dir[1], -x * CANAL.dir[1] + z * CANAL.dir[0]];
export const HILL = { x: 175, z: -800, r: 216, top: 412, flat: 74 };
const hd = hypot(HILL.x, HILL.z), FRONT = [-HILL.x / hd, -HILL.z / hd], RIGHT = [-FRONT[1] * -1, -FRONT[0]];      // seen from the rifle
/** a place on the hill: a = 0 in front, growing to the right, once around */
export const onHill = (r, a) => [HILL.x + r * (FRONT[0] * cos(a) + RIGHT[0] * sin(a)), HILL.z + r * (FRONT[1] * cos(a) + RIGHT[1] * sin(a))];
export const hillAngle = (x, z) => { const dx = x - HILL.x, dz = z - HILL.z; return atan2(dx * RIGHT[0] + dz * RIGHT[1], dx * FRONT[0] + dz * FRONT[1]); };
/** the way of the clock: a slight bend to the right. t 0..1 */
export function wayAt(t) { const mx = -72, mz = -640, a = 1 - t; return [a * a * START[0] + 2 * a * t * mx + t * t * END[0], a * a * START[1] + 2 * a * t * mz + t * t * END[1]]; }
export function wayDir(t) { const mx = -72, mz = -640, a = 1 - t, x = 2 * a * (mx - START[0]) + 2 * t * (END[0] - mx), z = 2 * a * (mz - START[1]) + 2 * t * (END[1] - mz), l = hypot(x, z); return [x / l, z / l]; }

/** height of the streets and squares; without the water of the canal */
export function street(x, z) {
  const d = hypot(x, z), q = hypot(x - HILL.x, z - HILL.z);
  let y = STREET + (noise(x / 260 + 7, z / 260 + 3) - 0.5) * 9 * sstep(60, 200, abs(canalAt(x, z)[1]));
  y += 92 * Math.exp(-((d / 190) ** 2));
  if (q < HILL.r + 30) { const k = 1 - clamp((q - HILL.flat) / (HILL.r - HILL.flat), 0, 1); y = max(y, lerp(y, HILL.top, k ** 0.94)); }
  y += 26 * sstep(1000, 1900, d) + 30 * sstep(330, 900, abs(canalAt(x, z)[1])) * sstep(300, 1100, d);
  return y;
}

// ---------------------------------------------------------------- high rails
/** a smooth line through points, measured in metres. at(s, out) -> [x, y, z, dx, dy, dz] */
export function line(pts, step = 4) {
  const P = [], n = pts.length, g = (i) => pts[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)], L = hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]), m = max(2, Math.round(L / step));
    for (let k = i ? 1 : 0; k <= m; k++) {
      const t = k / m, t2 = t * t, t3 = t2 * t;
      P.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  const S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
  const len = S.at(-1);
  return {
    P, S, len, at(s, out = []) {
      s = clamp(s, 0, len);
      let lo = 0, hi = P.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; S[m] <= s ? lo = m : hi = m; }
      const L = S[hi] - S[lo] || 1, t = (s - S[lo]) / L;
      for (let q = 0; q < 3; q++) { out[q] = lerp(P[lo][q], P[hi][q], t); out[q + 3] = (P[hi][q] - P[lo][q]) / L; }
      return out;
    },
    /** metres along the line where it comes closest to a place */
    near(x, z) { let best = 0, d = 1e9; for (let i = 0; i < P.length; i++) { const e = hypot(P[i][0] - x, P[i][2] - z); if (e < d) { d = e; best = S[i]; } } return best; },
  };
}
const DEG = PI / 180, spiral = (a) => { const k = clamp((a - 66) / 940, 0, 1); return [lerp(238, 92, k), lerp(272, 431, k)]; };      // degrees around the hill -> how far out, how high
const winding = (from, to, by = 12, out = 0, lift = 0) => { const L = []; for (let a = from; a <= to + 0.01; a += by) { const [r, y] = spiral(a), [x, z] = onHill(r + out, a * DEG); L.push([x, y + lift, z]); } return L; };
const ring = (r, y, from, to, by = 10) => { const L = []; for (let a = from; a <= to + 0.01; a += by) { const [x, z] = onHill(r, a * DEG); L.push([x, y, z]); } return L; };
export const SUMMIT = { r: 92, y: 431 };
/** beside the spiral, towards the rifle: leaves at `from`, back at `to` (degrees) */
const bay = (from, to, out) => { const L = []; for (let i = 0; i <= 10; i++) { const a = lerp(from, to, i / 10), [r, y] = spiral(a), k = sstep(0, 0.32, i / 10) * (1 - sstep(0.68, 1, i / 10)), [x, z] = onHill(r + out * k, a * DEG); L.push([x, y - 2.5 * k, z]); } return L; };
export const RAILS = {
  entry: line([[350, 366, -40], [215, 382, -98], [80, 389, -122], [-60, 389, -124], [-190, 380, -152], [-330, 348, -228], [-470, 304, -340], [-598, 274, -462], [-655, 265, -556], [-626, 264, -606], [-560, 264, -618]]),      // close below the rifle, then far around through the west: the way the king comes
  west: line([[-760, 266, -640], [-560, 264, -618], [-390, 263, -594], [-300, 263, -584], [-212, 263, -580]]),                    // from the depot in the west to the first points
  old: line([[-212, 263, -580], [-150, 263, -581], [-80, 263, -588], [-10, 264, -606], [40, 266, -640], [66, 268, -700]]),           // the old bridge over the canal. The clock goes right through it
  quay: line([[-212, 263, -580], [-166, 263, -558], [-118, 263, -524], [-58, 263, -484], [20, 263, -462], [110, 264, -466], [205, 266, -503], [292, 269, -572], ...winding(66, 90)]),
  gate: line([[-58, 263, -484], [-8, 262, -452], [44, 261.5, -432], [100, 262, -431], [158, 264, -456], [205, 266, -503]]),        // pass 0, a loop towards the rifle: through the gate of the old town
  climb: line(winding(90, 1006)),
  tower: line(bay(318, 398, 24)),       // pass 1: under the water tower
  crane: line(bay(678, 762, 22)),       // pass 2: under the magnet
  summit: line(ring(SUMMIT.r, SUMMIT.y, 1006 - 720, 1006 - 360, 10)),                                                              // around the beacon, closed: begins and ends at 286 degrees
  short: line([...[-52, -46].map((a) => { const [x, z] = onHill(SUMMIT.r, a * DEG); return [x, SUMMIT.y, z]; }), ...[[74, -22], [70, 6]].map(([r, a]) => { const [x, z] = onHill(r, a * DEG); return [x, SUMMIT.y, z]; }), ...[[92, 34], [108, 44]].map(([r, a]) => { const [x, z] = onHill(r, a * DEG); return [x, SUMMIT.y, z]; })]),      // inside, across the ring at its end
};

// ---------------------------------------------------------------- what stands where
/** feet of the clock at step n (0: where it stands). side: -1 left, 1 right; fore: -1 hind, 1 front */
export const STEPS = 18, LEG = { side: 30, fore: 26 };
export function footAt(n, side, fore) { const t = clamp(n / STEPS, 0, 1), [x, z] = wayAt(t), [dx, dz] = wayDir(t); return [x + dx * fore * LEG.fore + dz * side * LEG.side, z + dz * fore * LEG.fore - dx * side * LEG.side]; }      // side 1 is on the right as the rifle sees it

/** how much larger everything on the rails is than it was drawn (make_king.py) */
export const BIG = 1.55, KING = 1.8;      // the trams of the city, and the king with everything he meets
/** no houses here: [x, z, radius] around the gate, the water tower and the crane */
export const CLEAR = [['gate', 40], ['tower', 24], ['crane', 30]].map(([k, r]) => { const p = RAILS[k].at(RAILS[k].len / 2); return [p[0], p[2], r]; }).concat([[END[0], END[1] + 12, 62]]);
/** the works that make the gas for all lamps: great round holders behind iron frames. x, z, radius, height */
export const WORKS = [[122, -536, 20, 40], [160, -556, 17, 34], [153, -518, 14, 30]];

/** builds the list of houses. Every one: { x, z, a (which way its front looks), w, d, y0, h, kind, near } */
export function layout(seed = 7) {
  const R = rng(seed), houses = [], lamps = [], cell = new Map(), key = (x, z) => floor(x / 40) * 4096 + floor(z / 40);
  // no roof between the eye and a rail: for every quarter of a degree the lines of sight that must stay open
  const BIN = 0.25 * DEG, sight = new Map(), open = (x, y, z) => { const D = hypot(x, z), b = floor(atan2(x, -z) / BIN); if (!sight.has(b)) sight.set(b, []); sight.get(b).push([D, (EYE[1] - y) / D]); };
  for (const k in RAILS) for (const p of RAILS[k].P) { const a = hillAngle(p[0], p[2]), back = hypot(p[0] - HILL.x, p[2] - HILL.z) < HILL.r + 40 && abs(a) > 1.45; if (!back) for (let e = -1; e < 2; e++) open(p[0] + e * 3, p[1] - 9, p[2]); }
  const free = (x, z, r) => { const az = atan2(x, -z), D = hypot(x, z), e = r / D; let y = 1e9; for (let b = floor((az - e) / BIN); b <= floor((az + e) / BIN); b++) for (const [q, s] of sight.get(b) || []) if (q > D + 4) y = min(y, EYE[1] - s * (D + r)); return y; };
  const RAILP = [];
  for (const k in RAILS) for (let s = 0; s < RAILS[k].len; s += 9) RAILP.push(RAILS[k].at(s).slice(0, 3));
  const feet = [];
  for (let n = 0; n <= STEPS; n++) for (const s of [-1, 1]) for (const f of [-1, 1]) feet.push(footAt(n, s, f));
  /** may something of this size stand here? */
  const may = (x, z, r, row) => {
    const [s, q] = canalAt(x, z);
    if (s > 0 && abs(q) < CANAL.half + 6 + r * 0.8) return false;
    if (hypot(x - START[0], z - START[1]) < 62 + r) return false;                                             // the square around the clock
    for (const f of feet) if (hypot(x - f[0], z - f[1]) < 9 + r * 0.95) return false;
    for (const w of WORKS) if (hypot(x - w[0], z - w[1]) < w[2] + r + 5) return false;
    for (const w of CLEAR) if (hypot(x - w[0], z - w[1]) < w[2] + r * 0.8) return false;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of cell.get(key(x + i * 40, z + j * 40)) || []) if (o.row !== row && hypot(x - o.x, z - o.z) < (r + o.r) * 0.92) return false;
    return true;
  };
  let row = 0;
  function put(x, z, a, w, d, h, o = {}) {
    const r = hypot(w, d) / 2 * 0.8;
    if (!may(x, z, r, row)) return null;
    let low = 1e9; const c = cos(a), s = sin(a);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) low = min(low, street(x + c * i * w / 2 + s * j * d / 2, z - s * i * w / 2 + c * j * d / 2));
    // never into a rail, never before one
    let top = min(low + h, free(x, z, r) - 3);
    for (const p of RAILP) if (hypot(p[0] - x, p[2] - z) < r + 7) top = min(top, p[1] - 9);
    if (top - low < 15) return null;
    const H = { x, z, a, w, d, y0: low - 3, h: top - low + 3, seed: R(), kind: 0, r, row, dist: hypot(x, z), ...o };
    houses.push(H);
    const k = key(x, z); cell.has(k) ? cell.get(k).push(H) : cell.set(k, [H]);
    return H;
  }
  const lampAt = (x, z, big = 0) => { const y = street(x, z); lamps.push([x, y + 5.2, z, big]); };
  // 1. what frames the picture: a church on the left with its weathercock, a tall old house on the right, chimneys close below
  row++; put(-92, -178, 0.35, 26, 30, 118, { kind: 'church' }); row++; put(104, -206, -0.4, 30, 26, 104, { kind: 'corner' }); row++; put(-196, -330, 0.5, 30, 34, 126, { kind: 'church' }); row++; put(330, -470, -0.5, 28, 32, 132, { kind: 'church' }); row++; put(-330, -560, 0.6, 30, 30, 120, { kind: 'corner' });
  // 2. along the canal: narrow tall houses, gable by gable
  for (const side of [-1, 1]) for (const [off, tall] of [[0, 1], [34, 1.1], [66, 1.15]]) {
    row++;
    for (let s = 120 + R() * 12; s < 1500;) {
      const w = 12 + R() * 9, d = 24 + R() * 7, q = side * (CANAL.half + 13 + d / 2 + off), m = s + w / 2, x = m * CANAL.dir[0] - q * CANAL.dir[1], z = m * CANAL.dir[1] + q * CANAL.dir[0];
      if (R() > 0.05) put(x, z, atan2(-CANAL.dir[1] * -side, CANAL.dir[0] * -side), w, d, (34 + R() * 34) * tall);
      if (!off && R() < 0.62) { const e = side * (CANAL.half + 5); lampAt(s * CANAL.dir[0] - e * CANAL.dir[1], s * CANAL.dir[1] + e * CANAL.dir[0], s < 700 ? 1 : 0); }
      s += w + (R() < 0.08 ? 14 : 0.6);
    }
  }
  // 3. the hill: terrace over terrace, houses that lean on each other
  for (const r0 of [222, 197, 172, 147, 121, 96]) {
    row++;
    for (let a0 = R(), a = a0; a < a0 + TAU;) {
      const w = 13 + R() * 9, d = 15 + R() * 5, da = w / r0, [x, z] = onHill(r0, a + da / 2), out = atan2(x - HILL.x, z - HILL.z), front = abs(((a + da / 2 + PI) % TAU) - PI) < 1.9;
      if (front || R() < 0.5) put(x, z, out, w, d, 24 + R() * 24, { hill: true });
      if (R() < 0.4 && front) { const [lx, lz] = onHill(r0 + d / 2 + 4, a); lampAt(lx, lz); }
      a += da + (R() < 0.12 ? 9 / r0 : 0.5 / r0);
    }
  }
  // 4. everything else: rings of streets around the hill, as such cities grow
  for (let r0 = 262; r0 < 1750; r0 += 47 + r0 * 0.012) {
    row++;
    for (let a0 = R(), a = a0; a < a0 + TAU;) {
      const far = r0 > 900, w = (far ? 26 : 15) + R() * (far ? 26 : 14), d = 22 + R() * 8, da = w / r0, [x, z] = onHill(r0, a + da / 2), D = hypot(x, z), az = abs(atan2(x, -z));
      if (z < 40 && D > 95 && az < 1.42 && D < 2300) {
        const up = R(), h = (up > 0.965 ? 96 + R() * 40 : 34 + R() * 42) * (D > 1300 ? 1.25 : 1);
        if (R() > 0.06) put(x, z, atan2(x - HILL.x, z - HILL.z) + (R() < 0.5 ? PI : 0), w, d, h, up > 0.985 ? { kind: 'church' } : {});
        if (R() < (D < 900 ? 0.5 : 0.3)) { const [lx, lz] = onHill(r0 + d / 2 + 7, a); if (abs(canalAt(lx, lz)[1]) > CANAL.half + 3) lampAt(lx, lz); }
      }
      a += da + (R() < 0.10 ? 13 / r0 : 0.5 / r0);
    }
  }
  // the square of the clock and its way are lit too
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = START[0] + cos(a) * 56, z = START[1] + sin(a) * 56; if (abs(canalAt(x, z)[1]) > CANAL.half + 4) lampAt(x, z, 1); }
  for (let n = 1; n < STEPS + 3; n++) { const t = min(1, n / STEPS), [x, z] = wayAt(t), [dx, dz] = wayDir(t); for (const s of [-1, 1]) { const e = s * (n % 2 ? 44 : 16), lx = x - dz * e, lz = z + dx * e; if (abs(canalAt(lx, lz)[1]) > CANAL.half + 4) lampAt(lx, lz, 1); } }
  return { houses, lamps };
}

/** a map of the roofs, four metres a cell: what falls lands on it, and it tells what hides behind a house */
export function roofs(houses) {
  const n = 480, m = 4, x0 = -960, z0 = -1880, H = new Float32Array(n * n);
  for (const h of houses) {
    if (h.dist > 1400) continue;
    const c = cos(h.a), s = sin(h.a), q = h.r * 1.3;
    for (let i = max(0, floor((h.x - q - x0) / m)); i <= min(n - 1, floor((h.x + q - x0) / m)); i++) for (let j = max(0, floor((h.z - q - z0) / m)); j <= min(n - 1, floor((h.z + q - z0) / m)); j++) {
      const dx = x0 + (i + 0.5) * m - h.x, dz = z0 + (j + 0.5) * m - h.z, u = abs(dx * c - dz * s) / (h.w / 2), v = abs(dx * s + dz * c) / (h.d / 2);
      if (u < 1.06 && v < 1.06) H[j * n + i] = max(H[j * n + i], h.y0 + h.h - (h.rise ?? 9) * max(u, 0.2));
    }
  }
  return (x, z) => { const i = floor((x - x0) / m), j = floor((z - z0) / m), y = street(x, z); return i < 0 || j < 0 || i >= n || j >= n ? y : max(y, H[j * n + i]); };
}
