// The land of Midnight fair, made from the shape of the road when it is loaded: a flat island by the sea with grass and trodden paths, a lake under the slide, the hill the ghost train runs through, a beach.
// floorAt() tells plan.js how high the ground is, so everything stands on it. Water (lake and sea) is one flat disc at height 0 (BASE in look.js).
import * as THREE from 'three';
import { clamp, lerp, sstep } from '../../util.js';
import { AT } from './shape.js';

const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v) - 0.5; };
const hill = (x, y) => vn(x, y) + 0.5 * vn(x * 2.1 + 7, y * 2.1 + 3) + 0.25 * vn(x * 4.3 + 1, y * 4.3 + 9), mid = (a, b, soft, s) => sstep(a - soft, a + soft, s) * (1 - sstep(b - soft, b + soft, s));

/** Metres between which the road stands on legs, with land under it. Where the lake lies, and the hill. Where the land ends. */
export const HIGH = [[490, 1262], [2562, AT.lip]], LAKE = [1218, 1600], HILL = [AT.mouth + 5, AT.ghostEnd + 3], SHORE = 3896;
/** Height of the ground (world), d metres out from the edge of the road. */
export function floorAt(course, s, side, d) {
  if (s > SHORE + 46) return -6; const road = course.y(s), l = side * (course.edge(s, side) + d), wave = hill(s / 46, l / 36);
  const jump = course.road.shore !== undefined, near = jump && s < 600 ? Math.max(2.86, lerp(road - 0.16 - 0.5 * Math.max(0, d - 2.2), 2.86, sstep(576, 598, s))) : s < 1200 ? lerp(road - 0.14, 2.86, sstep(484, 530, s)) : s < 2200 ? road - 0.16 : lerp(road - 0.14, 3.2, sstep(2536, 2606, s)); let y = lerp(near, 2.9, sstep(20, 60, d)) + 0.7 * wave * sstep(10, 40, d);
  if (jump) y = s < 600 && s > 470 ? Math.max(near, y) : lerp(y, -2.4, sstep(course.road.shore + 26, course.road.shore - 16, s + 9 * hill(s / 21, l / 17) * sstep(1, 9, d)));                                                                        // r10b: the hill one lands on; the street ends in the sea
  y = lerp(y, -1.4, mid(LAKE[0], LAKE[1], 26, s) * sstep(0.6, 7 + 5 * hill(s / 17, side * 3), d) * (1 - sstep(58, 84, d + 26 * hill(s / 50, side * 5))));           // the lake
  { const [a, b] = HILL, k = sstep(a, a + 5, s) * (1 - sstep(b - 5, b, s)); if (k > 0) { const top = road + 10.6 + 3.2 * sstep(0, 26, d) * (0.6 + wave); y = lerp(y, lerp(top, y, sstep(26, 84, d + 14 * wave)), k * sstep(0.5, 1.3, d)); } }
  y = lerp(y, -2, sstep(112, 158, d + 40 * hill(s / 110, side * 7)));                                                                                  // all round is the sea
  y = lerp(y, -3, sstep(SHORE - 60, SHORE + 26, s + 16 * hill(s / 40, l / 30) + 0.12 * d)); const deep = s > 1180 && s < 1270 ? 1.5 * sstep(1180, 1200, s) * (1 - sstep(1262, 1270, s)) : 0; return Math.min(y, road - (d < 12 ? 0.14 + deep : -40));
}

const OUT = [0, 0.8, 1.6, 4, 8, 14, 21, 29, 40, 54, 72, 96, 128, 180];
/** Rows along the road, both sides (and between them where the road stands on legs, and over the ghost train), drawn in a window like the road. */
export function floor(course) {
  const P = [], S = [], I = [], rows = [], a = {}, list = [], near = (s, m, r) => s > m - r && s < m + r, end = course.road.shore; for (let s = end === undefined ? -356 : end - 40; s < SHORE + 40;) { list.push(s); s += near(s, HILL[0], 9) || near(s, HILL[1], 9) || (end !== undefined && near(s, 588, 14)) ? 2 : 6; } list.push(SHORE + 40);
  const m = OUT.length; list.forEach((s, i) => {
    course.row(s, a); const c = Math.cos(a.th), q = Math.sin(a.th), high = HIGH.some(([f, t]) => s > f && s < t), over = s > HILL[0] + 4 && s < HILL[1] - 4; for (const side of [-1, 1]) for (let j = 0; j < m; j++) { const e = course.edge(s, side), l = side * (e + OUT[j]), y = floorAt(course, s, side, OUT[j]) - (j === 0 && (!high || (end !== undefined && s < 580)) ? 0.25 : 0); P.push(a.x + c * l, y, a.z + q * l); S.push(s, l, a.y); }
    if (i) { rows.push([list[i - 1], I.length]); const A = (i - 1) * m * 2, B = i * m * 2; for (let j = 0; j < m - 1; j++) { I.push(A + j, B + j, A + j + 1, A + j + 1, B + j, B + j + 1); const u = A + m + j, v = B + m + j; I.push(u, u + 1, v, u + 1, v + 1, v); } if (high || over) { const j = high ? 0 : 2; I.push(A + j, A + m + j, B + j, A + m + j, B + m + j, B + j); } }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I); g.computeVertexNormals(); const n = g.attributes.normal.array, k = new Int8Array(n.length); for (let i = 0; i < n.length; i += 3) { const f = n[i + 1] < 0 ? -127 : 127; k[i] = n[i] * f; k[i + 1] = n[i + 1] * f; k[i + 2] = n[i + 2] * f; } g.setAttribute('aN', new THREE.BufferAttribute(k, 3, true)); g.deleteAttribute('normal'); return { g, rows };
}
