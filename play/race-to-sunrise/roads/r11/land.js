// The ground of Tiny garden, made from the shape of the road when it is loaded: terrace and its edge, lawn, the mossy hollow of the mushrooms, banks of the pond, the toy corner, tulip bed, table cloth.
// floorAt() tells plan.js how high the ground is, so everything stands on it. The blanket of the cat is one piece of its own (quilt()), because the road comes back over it. Far away, and in the pond, one flat disc at height 0 (BASE in look.js).
import * as THREE from 'three';
import { lerp, sstep } from '../../util.js';
import { AT } from './shape.js';

const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v) - 0.5; };
export const hill = (x, y) => vn(x, y) + 0.5 * vn(x * 2.1 + 7, y * 2.1 + 3) + 0.25 * vn(x * 4.3 + 1, y * 4.3 + 9);

/** Metres where the ground begins and ends its own pieces: the road is on a plank, a ruler, blocks or a train there and the ground lies far below. */
const EDGE = AT.terrace + 6, LAWN = 2.2;
/** Height of the ground (world), d metres out from the edge of the road. */
export function floorAt(course, s, side, d) {
  const road = course.y(s), l = side * (course.edge(s, side) + d), near = sstep(1.5, 12, d);
  if (s < EDGE) return road - 0.14;                                                                                                                                            // the terrace: flat, as far as one sees
  if (s < AT.lawn + 30) { const y = LAWN + 1.2 * hill(s / 30, l / 26) * near; return Math.min(road - 0.14 - 0.0 * d, lerp(y, road - 0.14, sstep(AT.lawn - 20, AT.lawn + 30, s) * (1 - near))); }
  if (s < AT.ring - 40) return road - 0.14 - 0.35 * sstep(0.4, 2, d) + near * (0.6 + 2.6 * hill(s / 34 + side * 3, d / 24)) + 3 * sstep(30, 110, d);
  if (s < AT.tools) { const k = sstep(AT.ring - 40, AT.ring + 60, s) * (1 - sstep(AT.tools - 90, AT.tools, s)); return road - 0.14 + near * (0.6 + 2.6 * hill(s / 34 + side * 3, d / 24)) + sstep(6, 60, d) * k * (7 + 7 * hill(s / 50 + side * 5, d / 34)) + 3 * sstep(30, 110, d); }                           // a hollow: the moss rises on both sides
  if (s < AT.ruler - 2) return road - 0.14 + near * (0.4 + 1.0 * hill(s / 30 + side * 3, d / 20)) + 2 * sstep(40, 110, d);
  if (s < AT.lip + 2) return lerp(2.0 + near * 1.2 * hill(s / 26, l / 22), 0.7, sstep(AT.lip - 26, AT.lip, s));                                                                     // below the ruler, down to the pond
  if (s < AT.land - 2) return -4;                                                                                                                                              // water
  if (s < AT.toysEnd - 4) return lerp(0.6, 1.9 + near * 0.9 * hill(s / 26, l / 22), sstep(AT.land, AT.land + 30, s));
  if (s < AT.quilt + 10) return Math.min(road - 0.14, lerp(1.9 + near * 0.9 * hill(s / 26, l / 22), 3.1, sstep(AT.toysEnd - 4, AT.toysEnd + 30, s)));
  if (s < AT.cloth - 40) return road - 0.14 - 0.3 * sstep(0.4, 2, d) + near * (0.5 + 1.8 * hill(s / 22 + side * 3, d / 14)) + 3.5 * sstep(24, 90, d);                                                       // the tulip bed
  const w = s % 168; return road - 0.16 + sstep(5, 30, d) * (0.9 * Math.sin(w / 168 * 6.2832 * 3 + d * 0.11) * Math.sin(d * 0.07 + side) + 0.5 * Math.sin(w / 168 * 6.2832 * 7 - d * 0.19));                                           // the cloth lies in soft folds
}
const OUT = [0, 0.8, 2.2, 5, 9, 14, 21, 30, 42, 58, 80, 110, 150, 200];
/** Rows along the road, both sides, drawn in a window like the asphalt. from, to: which metres. */
export function floor(course, from = -356, to = AT.end - 10) {
  const P = [], N = [], S = [], I = [], rows = [], a = {}, list = [], sharp = [EDGE, AT.lip + 2, AT.land - 2]; for (let s = from; s < to;) { list.push(s); s += sharp.some((e) => Math.abs(s - e) < 5) ? 1 : s > AT.lip + 6 && s < AT.land - 8 ? 20 : 6; }
  const m = OUT.length; list.forEach((s, i) => {
    course.row(s, a); const c = Math.cos(a.th), q = Math.sin(a.th), quilt = s > AT.quilt + 10 && s < AT.quiltEnd + 6; for (const side of [-1, 1]) for (let j = 0; j < m; j++) { const e = course.edge(s, side), l = side * (e + OUT[j]), y = floorAt(course, s, side, OUT[j]) - (j === 0 ? 0.25 : 0); P.push(a.x + c * l, y, a.z + q * l); S.push(s, l, a.y); }
    if (i && !quilt) { rows.push([list[i - 1], I.length]); const A = (i - 1) * m * 2, B = i * m * 2; for (let j = 0; j < m - 1; j++) { I.push(A + j, B + j, A + j + 1, A + j + 1, B + j, B + j + 1); const u = A + m + j, v = B + m + j; I.push(u, u + 1, v, u + 1, v + 1, v); } }
  });
  return { g: finish(P, I, { aS: S }), rows };
}
function finish(P, I, more) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); for (const k in more) g.setAttribute(k, new THREE.Float32BufferAttribute(more[k], k === 'uv' ? 2 : k === 'aW' ? 1 : 3)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal.array, k = new Int8Array(n.length); for (let i = 0; i < n.length; i += 3) { const f = n[i + 1] < 0 ? -127 : 127; k[i] = n[i] * f; k[i + 1] = n[i + 1] * f; k[i + 2] = n[i + 2] * f; } g.setAttribute('aN', new THREE.BufferAttribute(k, 3, true)); g.deleteAttribute('normal'); return g;
}

/** Where the cat lies: the frame of the road at this metre. x: to the right, y: along the road, up: above the blanket. */
export const LIE = AT.flank + 90, FLOOR = 3.4;
export function lying(course) { const r = course.row(LIE, {}), c = Math.cos(r.th), s = Math.sin(r.th); return { x: r.x, z: r.z, th: r.th, at: (x, y) => [r.x + c * x + s * y, r.z + s * x - c * y], back: (X, Z) => [c * (X - r.x) + s * (Z - r.z), s * (X - r.x) - c * (Z - r.z)] }; }
/** Height of the blanket at a place of the world: flat where the road and the cat are, soft folds everywhere else. */
export function quiltAt(course, X, Z, near = null) { const d = near ?? course.clear(X, Z, (AT.quilt + AT.quiltEnd) / 2, 720) - 9.4, k = sstep(1.5, 16, d); return FLOOR - 0.16 + k * (1.1 + 2.3 * hill(X / 46, Z / 38) + 1.1 * Math.sin(X * 0.09 + 3 * hill(X / 90, Z / 90)) * hill(Z / 60, X / 80 + 5)); }
export function quilt(course) {
  const F = lying(course), P = [], U = [], W = [], I = [], x0 = -206, x1 = 440, y0 = -350, y1 = 486, n = 72, m = 92, id = new Int32Array((n + 1) * (m + 1)).fill(-1), clearA = (X, Z) => course.clear(X, Z, (AT.quilt + AT.quiltEnd) / 2, 720), ends = [course.axes(AT.quilt + 6), course.axes(AT.quiltEnd + 2)], out = (X, Z) => { const f = (e, sg) => sg * ((X - e.x) * e.sin - (Z - e.z) * e.cos), a = f(ends[0], 1), b = f(ends[1], -1); return Math.min(a, (X - ends[1].x) ** 2 + (Z - ends[1].z) ** 2 < 260 ** 2 ? b : 99); };
  let k = 0; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const [X, Z] = F.at(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * j / m), d = clearA(X, Z), e = out(X, Z); if (d > 215 || e < -14) continue; const edge = Math.min(sstep(215, 200, d), 1); let y = quiltAt(course, X, Z, d - 9.4); if (e < 4) y = lerp(y, 1.2, sstep(2, -10, e)); y = lerp(-1, y, edge); id[i * (m + 1) + j] = k++; P.push(X, y, Z); U.push(X, Z); W.push(d < 9 ? 0.6 : lerp(0.62, 1, sstep(9, 13, d))); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = id[i * (m + 1) + j], b = id[(i + 1) * (m + 1) + j], c = id[i * (m + 1) + j + 1], d = id[(i + 1) * (m + 1) + j + 1]; if (a < 0 || b < 0 || c < 0 || d < 0) continue; I.push(a, b, c, b, d, c); }
  // under the road the blanket is pressed down, so that it never looks through the asphalt
  const at = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) { at.set(P[i], P[i + 1], P[i + 2]); if (clearA(P[i], P[i + 2]) < 17) P[i + 1] = Math.min(P[i + 1], FLOOR - 0.3); } return finish(P, I, { uv: U, aW: W });
}
