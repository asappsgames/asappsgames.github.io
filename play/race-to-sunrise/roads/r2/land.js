// The ground of the red canyon, made when the road loads: sand on both sides, railway, rail and stone walls, the rock of the tunnel, the plain far out, the gorge.
// Everything long lies in one mesh in metres of the road, so only the stretch around the car is drawn.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep } from '../../util.js';

const LOOP = 168, FIRST = 34;                                     // after metre 34 * 168 = 5712 everything repeats every 168 m (the endless end of the road)
const hash = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Soft noise -1..1 over (s, lat). parts: how many lumps in 168 m of road, wide: metres across. */
export function lumps(s, lat, parts, wide, seed) {
  const u = s / LOOP * parts, v = lat / wide, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b), id = (n) => (n >= FIRST * parts ? n % parts : n + 7919);
  return (lerp(lerp(hash(id(i), j, seed), hash(id(i + 1), j, seed), f), lerp(hash(id(i), j + 1, seed), hash(id(i + 1), j + 1, seed), f), g)) * 2 - 1;
}

/** Collects skins; each is a list of cross sections. At the end all rows are sorted along the road. */
export class Skins {
  /** room: about how many corners it will be; it grows by itself. Straight into the numbers the graphics chip gets: as lists they left 40 MB of waste behind. */
  constructor(room = 90000) { this.n = this.ni = 0; this.room = 0; this.rows = []; this.I = new Uint32Array(room * 6); this.#grow(room); }
  #grow(room) { for (const [k, T, w] of [['P', Float32Array, 3], ['N', Float32Array, 3], ['R', Float32Array, 4], ['M', Uint8Array, 1], ['O', Float32Array, 1]]) { const a = new T(room * w); if (this[k]) a.set(this[k]); this[k] = a; } this.room = room; }
  /** section(s) -> [[x, y, z, lat, height, v, occlusion], ...], always the same number of points. flip: which side is seen. */
  add(from, to, step, m, flip, section) {
    const n = Math.max(1, Math.round((to - from) / step)), base = this.n, e1 = new V3(), e2 = new V3(), q = new V3(); let before = null, now = section(from), next; const w = now.length, more = (n + 1) * w; if (base + more > this.room) this.#grow(Math.ceil((base + more) * 1.3));
    const cells = n * (w - 1) * 6; if (this.ni + cells > this.I.length) { const a = new Uint32Array(Math.ceil((this.ni + cells) * 1.3)); a.set(this.I); this.I = a; } const { P, N, R, M, O, I } = this; let v = base, x = this.ni;
    for (let i = 0; i <= n; i++) { // three cross sections at a time are enough
      const s = from + (to - from) * i / n; next = i < n ? section(from + (to - from) * (i + 1) / n) : now; const A = next, B = before || now;
      for (let j = 0; j < w; j++) {
        const p = now[j], a = A[j], b = B[j], c = now[Math.min(j + 1, w - 1)], d = now[Math.max(j - 1, 0)]; e1.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); e2.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]); q.crossVectors(e2, e1).normalize().multiplyScalar(flip ? -1 : 1);
        P[v * 3] = p[0]; P[v * 3 + 1] = p[1]; P[v * 3 + 2] = p[2]; N[v * 3] = q.x; N[v * 3 + 1] = q.y; N[v * 3 + 2] = q.z; R[v * 4] = s; R[v * 4 + 1] = p[3]; R[v * 4 + 2] = p[4]; R[v * 4 + 3] = p[5]; M[v] = m; O[v++] = p[6] ?? 1;
      }
      if (i < n) { const at = x; for (let j = 0; j < w - 1; j++) { const o = base + i * w + j; if (flip) { I[x++] = o; I[x++] = o + w; I[x++] = o + 1; I[x++] = o + 1; I[x++] = o + w; I[x++] = o + w + 1; } else { I[x++] = o; I[x++] = o + 1; I[x++] = o + w; I[x++] = o + 1; I[x++] = o + w + 1; I[x++] = o + w; } } this.rows.push([s, at, x]); }
      before = now; now = next;
    } this.n = v; this.ni = x;
  }
  mesh() {
    this.rows.sort((a, b) => a[0] - b[0]); const { n, ni } = this, I = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let at = 0; const rows = this.rows.map(([s, a, b]) => { const from = at; I.set(this.I.subarray(a, b), at); at += b - a; return [s, from]; }), g = new THREE.BufferGeometry(), f = (k, w) => new THREE.BufferAttribute(this[k].subarray(0, n * w), w);
    g.setAttribute('position', f('P', 3)); g.setAttribute('normal', f('N', 3)); g.setAttribute('aR', f('R', 4)); g.setAttribute('aM', f('M', 1)); g.setAttribute('aO', f('O', 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); for (const k of ['P', 'N', 'R', 'M', 'O', 'I']) this[k] = null; return { g, rows };
  }
}

/** Where the railway runs beside the road: metres to the right of its middle, or null. */
export function trackLat(s, AT) {
  if (s < AT.narrows + 6) return -lerp(47, 20, sstep(110, 340, s)) - 34 * sstep(AT.narrows - 210, AT.narrows + 30, s) ** 1.6;
  if (s > 4900) return lerp(210, 43, sstep(4900, 5500, s)); return null;
}
/** The gorge as numbers: an axis across the road's direction at its middle. Used here, for the walls along its rims, and in the shaders. */
export function gorgeOf(course, AT) { const m = course.axes((AT.out + AT.rim) / 2), along = (s) => { const r = course.row(s, {}); return [(r.x - m.x) * m.sin - (r.z - m.z) * m.cos, (r.x - m.x) * m.cos + (r.z - m.z) * m.sin]; }, near = (b) => 15 * Math.sin(b * 0.0105 + 1) + 58 * Math.sin(b * 0.0043 + 2.2), far = (b) => 13 * Math.sin(b * 0.0118 + 4) + 52 * Math.sin(b * 0.0047 + 0.6), [a0, b0] = along(AT.out + 4), [a1, b1] = along(AT.rim); return { ...m, a0: a0 - near(b0), a1: a1 - far(b1), head: 690, round: 330, near, far }; }
/** One point of a rim: side 0 = where the tunnel comes out, 1 = the other bank. Returns [a, b]. */
export function rimAt(g, side, b) { const t = clamp((b - (g.head - g.round)) / g.round, 0, 1), m = g.a0 + g.near(b), n = g.a1 + g.far(b), w = (n - m) * 0.5 * (1 - Math.sqrt(1 - t * t)); return side ? n - w : m + w; }

/** Cross sections beside the road: guard rail, low stone wall, parapet of the viaduct; the dam of the railway with its two rails. [metres outwards, height, occlusion] */
export const GUARD = [[0.34, 0.40, 0.7], [0.24, 0.47], [0.30, 0.55, 0.8], [0.30, 0.64, 0.8], [0.24, 0.72], [0.34, 0.80]], LOW = [[0.02, -0.3, 0.5], [0.04, 0.10, 0.6], [0.12, 0.58], [0.20, 0.66], [0.72, 0.68], [0.82, 0.58], [0.95, -0.4, 0.5]], PARAPET = [[0, -0.1, 0.5], [0.02, 0.16, 0.7], [0.10, 0.20], [0.12, 0.92], [0.02, 0.96], [0.04, 1.14], [0.12, 1.18], [0.62, 1.18], [0.70, 1.12], [0.68, 0.96], [0.60, 0.92], [0.60, -0.9], [0.95, -1.0], [0.95, -1.5], [0.60, -1.7, 0.7], [-9.4, -1.7, 0.5]];
export const RAIL = [[-3.4, -0.75], [-2.2, 0.10], [-1.11, 0.12], [-1.11, 0.27], [-0.99, 0.27], [-0.99, 0.12], [0.99, 0.12], [0.99, 0.27], [1.11, 0.27], [1.11, 0.12], [2.2, 0.10], [3.4, -0.75]];
/** A cross section pulled along the edge of the road. side: 0 both. inner: along the main road, not the outer edge of a passage. */
export function wallAlong(K, course, from, to, step, side, m, prof, inner) { const tmp = new V3(); for (const sd of side ? [side] : [-1, 1]) K.add(from, to, step, m, sd < 0, (s) => { let v = 0; return prof.map(([x, h, o], i) => { if (i) v += Math.hypot(x - prof[i - 1][0], h - prof[i - 1][1]); const e = inner ? course.hw(s) : course.edge(s, sd), lat = sd * (e + x); course.place(s, lat, h, tmp); return [tmp.x, tmp.y, tmp.z, lat, h, v, o ?? 1]; }); }); }
/** A tunnel of raw, blasted rock from a to b. hallAt(s): how much wider it is there (1: normal). */
export function tube(K, course, a0, b0, hallAt) {
  const N = 24, tmp = new V3(); K.add(a0 - 3, b0 + 3, 2.2, 1, false, (s) => {
    const hw = course.hw(s), out = [], mouth = 1 - sstep(0, 14, Math.min(s - a0 + 3, b0 + 3 - s)), hall = hallAt(s); let v = 0, last = null;
    for (let i = 0; i <= N; i++) { const a = -0.12 + (Math.PI + 0.24) * i / N, c = Math.cos(a), n = Math.sin(a), pw = 0.62, rough = (0.55 * lumps(s, i * 1.9, 24, 1.7, 21) + 0.30 * lumps(s * 2.1, i * 3.3, 24, 1.3, 23)) * (1 - 0.5 * mouth), x = Math.sign(c) * Math.abs(c) ** pw * (hw * (1 + (hall - 1) * 0.45) + 1.75 + rough * 0.9 + 0.5 * mouth), h = Math.sign(n) * Math.abs(n) ** 0.80 * (8.3 * hall + rough * 1.2 + 0.4 * mouth); course.place(s, x, h, tmp); if (last) v += last.distanceTo(tmp); last = tmp.clone(); out.push([tmp.x, tmp.y, tmp.z, x, h, v, 0.62 + 0.38 * clamp(0.5 - rough * 0.8, 0, 1) * (h < 0.6 ? 0.6 : 1)]); } return out;
  });
}

export function landMesh(course, AT, CUT, PLAIN) {
  const K = new Skins(), row = {}, at = (s, lat, y, h, v, o) => { const r = course.row(s, row); return [r.x + Math.cos(r.th) * lat, y, r.z + Math.sin(r.th) * lat, lat, h, v, o]; }, tmp = new V3();
  const edgeY = (s, lat) => { const r = course.row(s, row); return r.y - lat * Math.sin(r.bank); };
  /** height of the sand at d metres outside the edge of the road */
  const sand = (s, sd, d) => {
    const e = course.edge(s, sd), lat = sd * (e + d), y0 = edgeY(s, sd * e), road = course.y(s), narrow = sstep(AT.narrows - 26, AT.narrows + 16, s) * (1 - sstep(AT.tunnel + 20, AT.tunnel + 40, s)), end = sstep(4600, 5600, s), open = sd > 0 ? sstep(4170, 4260, s) * (1 - sstep(4640, 4760, s)) : 0;                              // on the right of the last long bend the land falls away: from there one looks back over the gorge
    let h = -0.10 - 0.34 * sstep(0.4, 2.6, d) + 0.85 * sstep(3, 13, d) * (0.45 + lumps(s, lat, 7, 17, 3)) + 0.22 * lumps(s, lat, 24, 5, 5) * sstep(1.5, 5, d) + 2.6 * sstep(18, 60, d) * (0.5 + lumps(s, lat, 3, 60, 9)) * (1 - 0.35 * end) * (1 - narrow) * (1 - open);
    h += narrow * (0.25 * sstep(1, 4, d) + 1.5 * sstep(4, 12, d)); let y = lerp(y0, road, sstep(1, 12, d)) + h; const t = trackLat(s, AT); if (t !== null) y = lerp(y, course.y(s) * (1 - 0.6 * sstep(30, 110, Math.abs(t))) + (PLAIN * 0.6 + 0.4) * sstep(30, 110, Math.abs(t)) - 0.15, sstep(9, 3.6, Math.abs(lat - t))); y = lerp(y, PLAIN - 0.5 + 0.8 * lumps(s, lat, 3, 60, 9), sstep(lerp(52, 12, open), lerp(150, 60, open), d) * (1 - narrow)); return s > 3000 && s < AT.rim - 8 ? y - 26 * ((AT.rim - 8 - s) / 34) ** 1.3 : y;                       // at the far bank of the gorge the sand runs down over the edge of the rock
  };
  const COLS = [-0.7, 0.35, 1.2, 2.6, 4.6, 7, 10, 13.5, 18, 24, 32, 43, 58, 78, 105, 140, 190], OCC = (d) => 1;
  // sand on both sides; inside a bend it must not fold over itself
  const strip = (from, to, step, reach) => { for (const sd of [-1, 1]) K.add(from, to, step, 0, sd < 0, (s) => { let k = 0; for (let q = -60; q <= 60; q += 20) k = Math.max(k, course.kap(s + q) * sd); const most = Math.min(reach, k > 1e-4 ? 0.72 / k - course.edge(s, sd) : 1e9); return COLS.map((c) => { const d = c > 0 ? c * Math.min(1, most / 190 + (1 - most / 190) * sstep(30, 0, c) * (most > 40 ? 1 : 0)) : c; const m = s > 3000 && s < AT.rim - 8 ? lerp(s, AT.rim - 8, sstep(40, 130, d)) : s, y = sand(m, sd, d), e = course.edge(m, sd); return at(m, sd * (e + d), y, y - course.y(m), d, OCC(d)); }); }); };
  strip(-416, AT.narrows + 14, 6, 190); strip(AT.narrows + 14, AT.tunnel + 6, 4, 17); strip(AT.rim - 42, AT.rim - 8, 4.3, 190); strip(AT.rim - 8, 8990, 6, 190);

  // the railway: a low dam, ballast, two rails
  for (const [a, b] of [[-416, AT.narrows + 4], [4904, 8990]]) K.add(a, b, 6, 5, false, (s) => { const t = trackLat(s, AT), y = course.y(s) * (1 - 0.6 * sstep(30, 110, Math.abs(t))) + (PLAIN * 0.6 + 0.4) * sstep(30, 110, Math.abs(t)); return RAIL.map(([x, h]) => at(s, t + x, y + h, y + h - course.y(s), x)); });

  // what keeps a car on the road: guard rails, low stone walls, parapets
  const wall = (...a) => wallAlong(K, course, ...a);
  wall(-416, AT.narrows - 4, 6, 0, 3, GUARD); wall(AT.narrows - 4, CUT.from - CUT.open, 5, 0, 2, LOW); wall(CUT.from - CUT.open, CUT.to + CUT.open, 4, -CUT.side, 2, LOW); wall(CUT.from - CUT.open, CUT.to + CUT.open, 3, CUT.side, 2, LOW); wall(CUT.to + CUT.open, AT.tunnel + 2, 5, 0, 2, LOW);
  wall(AT.out - 2, AT.lip - 1, 5, 0, 2, PARAPET); wall(AT.land + 1, AT.rim + 14, 5, 0, 2, PARAPET); wall(AT.rim + 14, 4640, 5, 0, 3, GUARD); wall(4640, 8990, 6, 0, 2, LOW);
  // the wall between road and passage, and the planks over the passage
  wall(CUT.from, CUT.to, 3, CUT.side, 2, [[0.02, 0], [0.05, 0.34], [0.16, 0.72], [0.34, 0.86], [0.76, 0.86], [0.94, 0.72], [1.05, 0.34], [1.08, 0]], true); wall(CUT.from - 2, CUT.to + 2, 3, CUT.side, 4, [[0.1, 5.05, 0.8], [0.1, 4.70, 0.6], [7.9, 4.35, 0.35], [8.6, 4.35, 0.3]], true);

  // the tunnel
  tube(K, course, AT.tunnel, AT.out, (s) => 1 + 0.42 * sstep(2150, 2185, s) * (1 - sstep(2280, 2320, s)));
  return K.mesh();
}
