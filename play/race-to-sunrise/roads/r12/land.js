// The land of Harvest road, made from the shape of the road when it is loaded: terraces of vines, the ridge of the mills, meadows, wheat, the river, the valley of the balloons, and hills behind all of it.
// floorAt() tells plan.js how high the ground is, so everything stands on it. The river is one flat disc at height 0 (BASE in look.js).
import * as THREE from 'three';
import { lerp, sstep } from '../../util.js';
import { AT, millSide } from './shape.js';

const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v) - 0.5; };
const hill = (x, y) => vn(x, y) + 0.5 * vn(x * 2.1 + 7, y * 2.1 + 3) + 0.25 * vn(x * 4.3 + 1, y * 4.3 + 9), mid = (a, b, soft, s) => sstep(a - soft, a + soft, s) * (1 - sstep(b - soft, b + soft, s)), T = Math.PI * 2 / 168;

/** From here on (car's metre) the valley: everything comes back every 168 m, so that the last stretch can go on for ever. */
export const VALLEY = 4800;
/** Terraces: the first wall stands 3 m from the road, one every 9 m. */
export const STEP = 9, FIRST = 3, UP = 3.0, DOWN = -2.3, tier = (d) => { if (d < FIRST) return 0; const k = Math.min(5, Math.floor((d - FIRST) / STEP)); return k + sstep(0, 0.9, d - FIRST - k * STEP); };
const wide = new WeakMap();
/** The height of the country far from the road: a soft average of the heights the road has near by, plus hills. */
function country(course, x, z, s) {
  let L = wide.get(course); if (!L) { L = []; for (let q = -360; q < VALLEY + 200; q += 70) { const r = course.row(q, {}); L.push([r.x, r.z, r.y, q]); } wide.set(course, L); } let a = 0, w = 0;
  for (let i = 0; i < L.length; i++) { const p = L[i]; if (Math.abs(p[3] - s) > 900) continue; const e = Math.exp(-((p[0] - x) ** 2 + (p[1] - z) ** 2) / 78000) + 1e-9; a += p[2] * e; w += e; } return a / w + 26 * hill(x / 330, z / 330) + 4 * hill(x / 90, z / 90);
}
/** How much wheat stands d metres out from the edge of the road, 0..1. */
export function wheatAt(s, side, d) {
  const field = mid(AT.wheat + 30, AT.wheatEnd - 6, 14, s) * sstep(1.4, 1.8, d) * (1 - sstep(88, 96, d)), last = sstep(VALLEY + 40, VALLEY + 110, s) * sstep(3.4, 3.8, d) * (1 - sstep(72, 80, d + 5 * Math.sin(s * T * 2 + side))); return Math.max(field, last);
}
/** r12b (road.storm): where r12 has its three mills stand two others and the giant one one drives through; and before the first metres lies a hilltop that comes back every 168 m, its sides fall away, so that the sun has the whole sky. */
const PADS = AT.mills.map((m, i) => [m + 5, millSide(i)]), hilltop = (road, s, side, d) => { const b = Math.sin(s * T + side) * 0.6 + Math.sin(s * T * 2 + 2 * side) * 0.4; return road - 0.16 - 0.5 * sstep(2, 6, d) - 3.4 * sstep(8, 46, d) - 38 * sstep(46, 230, d) + 5 * b * sstep(50, 160, d) + 70 * sstep(300, 780, d); };
/** Height of the ground (world), d metres out from the edge of the road. */
export function floorAt(course, s, side, d, x, z) {
  const storm = course.road.storm, road = course.y(s), l = side * (course.edge(s, side) + d), wave = hill(s / 46, l / 36), near = Math.max(0, d); let y = road - 0.16;
  if (s < 960) { const t = tier(d), far = Math.max(0, d - 48); y = lerp(side > 0 ? road - 0.16 + UP * t + 0.26 * far : road - 0.16 + DOWN * t - 0.16 * Math.min(far, 90), y, sstep(850, 940, s)); if (storm && s < 110) y = lerp(y, hilltop(road, s, side, d), sstep(110, -70, s)); }
  if (s > 850 && s < 1700) { const r = mid(900, 1470, 46, s); let q = road - 0.16 - 8.5 * sstep(2.2, 15, d) - 13 * sstep(15, 120, d); for (const [m, sd] of storm?.pads || PADS) if (sd === side) { const k = Math.exp(-(((s - m) / 13) ** 4)); if (k > 0.01 && d < 17) q = lerp(q, road - 7.6 * sstep(0.9, 1.9, d), k * (1 - sstep(12, 17, d))); } if (storm) q = lerp(q, road - 0.3 - 0.8 * sstep(8, 26, d), sstep(34, 20, Math.abs(s - storm.hall)) * (1 - sstep(16, 34, d))); y = lerp(y, q, r); }
  if (s > 1580 && s < 2320) y += mid(1640, 2260, 40, s) * (side > 0 ? 9 : -4) * sstep(45, 150, d);
  if (s > 2200 && s < 2860) y += mid(2260, 2790, 40, s) * ((side > 0 ? 4.5 : -2.5) * sstep(6, 60, d) + 2.2 * wave * sstep(5, 26, d));
  if (s > 2700 && s < 3640) y += mid(2800, 3570, 40, s) * (0.1 + 2.6 * wave * sstep(8, 60, d));
  if (s > VALLEY - 620) { const v = sstep(VALLEY - 40, VALLEY + 60, s), b = Math.sin(s * T + side) * 0.6 + Math.sin(s * T * 2 + 2 * side) * 0.4, FLOOR = course.y(5600), up = lerp(road - 0.2, FLOOR - 0.2, sstep(3.5, 60, d)) - 0.5 * sstep(2, 6, d) + 30 * sstep(84, 300, d + 14 * b) + 16 * sstep(280, 620, d) + 5 * b * sstep(80, 200, d), meadow = road - 0.18 + 5 * sstep(10, 90, d) * (side > 0 ? 1 : 0.4) + 3.0 * wave * sstep(5, 30, d); y = lerp(s > 4262 ? meadow : y, up, v); }
  if (d > 100 && s < VALLEY + 60 && !(storm && s < -70)) { if (x === undefined) { const r = course.row(s, {}); x = r.x + Math.cos(r.th) * l; z = r.z + Math.sin(r.th) * l; } y = lerp(y, country(course, x, z, s), sstep(100, 240, d) * (1 - sstep(VALLEY - 60, VALLEY + 60, s)) * (storm ? sstep(-70, 110, s) : 1)); }
  if (s > 3860 && s < 4330) { const a = sstep(3896, 3914, s + 9 * vn(s / 9, l / 8) * sstep(1, 8, d) - 0.05 * near), b = 1 - sstep(4236, 4254, s + 9 * vn(s / 8, l / 9) * sstep(1, 8, d) + 0.10 * near), out = 1 - sstep(105, 150, d + 34 * hill(s / 60, side * 5)), bank = s < 4000 ? Math.min(y, 0.75 + 0.05 * near) : y; y = lerp(s < 4000 ? lerp(y, bank, sstep(3868, 3890, s)) : y, s > 4090 ? -0.5 - 1.3 * sstep(1, 12, d) : -1.8, a * b * out); }
  return y + 0.82 * wheatAt(s, side, d);
}

const OUT = [0, 0.9, 1.5, 1.9, 3, 3.9, 6, 9, 12, 12.9, 16.5, 21, 21.9, 25.5, 30, 30.9, 35, 39, 39.9, 48, 60, 74, 82, 100, 125, 160, 210, 280, 390, 560, 800];
/** Rows along the road, both sides, drawn in a window like the road. aS: metre, metres to the right, height of the road. aK: wheat, stone wall, vines, how far out (0..1). from, to: r12b goes further. */
export function floor(course, from = -356, to = AT.end - 4) {
  const pads = course.road.storm ? [...course.road.storm.pads, [course.road.storm.hall]] : PADS, low = course.road.storm ? 20 : -1e9, rows = [], a = {}, list = [], near = (s, m, r) => s > m - r && s < m + r, bend = (s, side) => { let k = 0; for (let q = -160; q <= 160; q += 20) k = Math.max(k, course.kap(s + q) * side); return k > 1e-4 ? 0.84 / k : 1e4; };
  for (let s = from; s < to;) { list.push(s); s += near(s, 3905, 24) || near(s, 4246, 22) || near(s, 2828, 18) || near(s, 3556, 14) || pads.some(([m]) => near(s, m, 20)) ? 3 : 8; } list.push(to); const m = OUT.length, all = list.length * m * 2, P = new Float32Array(all * 3), S = new Float32Array(all * 3), K = new Uint8Array(all * 4), I = new Uint32Array((list.length - 1) * (m - 1) * 12); let v0 = 0, i0 = 0;
  list.forEach((s, i) => {
    course.row(s, a); const c = Math.cos(a.th), q = Math.sin(a.th); for (const side of [-1, 1]) { const e = course.edge(s, side), most = bend(s, side) - e; for (let j = 0; j < m; j++) {
      const d = Math.min(OUT[j], Math.max(40, most)), l = side * (e + d), x = a.x + c * l, z = a.z + q * l, y = floorAt(course, s, side, d, x, z) - (j === 0 ? 0.25 : 0); P[v0 * 3] = x; P[v0 * 3 + 1] = y; P[v0 * 3 + 2] = z; S[v0 * 3] = s; S[v0 * 3 + 1] = l; S[v0 * 3 + 2] = a.y;
      const wall = s < 900 && s > low && j > 3 && j < 20 ? (OUT[j] - FIRST) % STEP < 1 ? 1 : 0 : 0; K[v0 * 4] = 255 * wheatAt(s, side, d); K[v0 * 4 + 1] = 255 * wall; K[v0 * 4 + 2] = 255 * (s < 960 ? sstep(2, 5, d) * (1 - sstep(860, 940, s)) : 0); K[v0++ * 4 + 3] = Math.min(255, 255 * d / 300); } }
    if (i) { rows.push([list[i - 1], i0]); const A = (i - 1) * m * 2, B = i * m * 2; for (let j = 0; j < m - 1; j++) { const u = A + m + j, v = B + m + j; I.set([A + j, B + j, A + j + 1, A + j + 1, B + j, B + j + 1, u, u + 1, v, u + 1, v + 1, v], i0); i0 += 12; } }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 3)); g.setAttribute('aK', new THREE.BufferAttribute(K, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals(); const n = g.attributes.normal.array, k = new Int8Array(n.length); for (let i = 0; i < n.length; i += 3) { const f = n[i + 1] < 0 ? -127 : 127; k[i] = n[i] * f; k[i + 1] = n[i + 1] * f; k[i + 2] = n[i + 2] * f; } g.setAttribute('aN', new THREE.BufferAttribute(k, 3, true)); g.deleteAttribute('normal'); return { g, rows };
}
