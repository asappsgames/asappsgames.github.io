// The land of Launch site, made from the shape of the road when it is loaded: town ground, banks in the salt, yards of concrete, the way of the crawler, the hill of the old pad, dunes and beach, the hill the rocket stands on.
// floorAt() tells plan.js how high the ground is, so everything stands on it. Water (salt or sea) is one flat disc at height 0 (BASE in look.js).
import * as THREE from 'three';
import { clamp, lerp, sstep } from '../../util.js';
import { AT, PAD } from './shape.js';

const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v) - 0.5; };
export const hill = (x, y) => vn(x, y) + 0.5 * vn(x * 2.1 + 7, y * 2.1 + 3) + 0.25 * vn(x * 4.3 + 1, y * 4.3 + 9);
const mid = (a, b, soft, s) => sstep(a - soft, a + soft, s) * (1 - sstep(b - soft, b + soft, s));

/** Height of the pad above the sea, and the hill it stands on: radius on top, radius at the foot. */
export const MOUND = { top: 13, r: 20, foot: 36, long: 28 }, WALL = 13.4;
/** Height of the ground (world), d metres out from the edge of the road. */
export function floorAt(course, s, side, d) {
  const road = course.y(s), l = side * (course.edge(s, side) + d); let y;
  if (s < AT.salt + 60) y = lerp(road - 0.14, -0.9, sstep(70, 120, d)) + 0.5 * hill(s / 40, l / 30) * sstep(14, 40, d);                       // the town
  if (s > AT.salt - 40 && s < AT.hall - 60) { const bank = road - 0.12 - 0.42 * d + 0.35 * hill(s / 9, d / 4 + side * 7) * sstep(0.5, 3, d), k = sstep(AT.salt - 40, AT.salt + 60, s); y = lerp(y ?? bank, Math.max(bank, -1.2), k); }
  if (s > AT.saltEnd + 10 && s < AT.lip + 30) { const yard = lerp(road - 0.12, -1.0, sstep(118, 150, d)), foot = lerp(1.5, -1.0, sstep(118, 150, d)), ramp = Math.max(foot, road - 0.12 - 0.62 * Math.max(0, d - 0.6)), k = sstep(AT.saltEnd + 10, AT.saltEnd + 60, s); y = lerp(y ?? yard, s > AT.hallEnd + 20 ? ramp : yard, k); if (s > AT.lip + 1.5) y = -6; }
  if (s >= AT.lip + 30 && s < AT.land - 2) y = -6;
  if (s >= AT.land - 2 && s < AT.trench + 40) { const flat = road - 0.12, out = lerp(flat, 1.1 + 1.1 * hill(s / 33, l / 27 + 9), sstep(21, 34, d)); y = lerp(out, -1.1, sstep(110, 170, d + 34 * hill(s / 120, side * 5))); }
  if (s > AT.trench - 70 && s < AT.trenchEnd + 60) { const top = course.y(clamp(s, AT.trench, AT.trenchEnd)) + WALL, slope = sstep(9, 24, d), front = lerp(sstep(AT.trench - 2, AT.trench + 2, s) * (1 - sstep(AT.trenchEnd - 2, AT.trenchEnd + 2, s)), sstep(AT.trench - 46, AT.trench - 3, s) * (1 - sstep(AT.trenchEnd + 3, AT.trenchEnd + 46, s)), slope), away = 1 - sstep(44, 96, d), low = y ?? dunes(course, s, side, d, road, l), near = sstep(0.4, 1.3, d); y = lerp(low, top, front * away * near); }
  if (s >= AT.trenchEnd + 60) y = dunes(course, s, side, d, road, l); const end = course.road.shore; if (end !== undefined && s < end + 60) y = lerp(y, -2.4, sstep(end + 26, end - 16, s + 9 * hill(s / 21, l / 17) * sstep(1, 9, d)));                                  // r9b: the town ends in the sea
  return y;
}
function dunes(course, s, side, d, road, l) {
  const wild = mid(AT.trenchEnd + 30, AT.campEnd + 20, 40, s), camp = side > 0 ? mid(AT.camp - 20, AT.campEnd + 40, 40, s) : 0, amp = lerp(1, 0.18, camp), hills = (3.4 * hill(s / 38 + side * 3, d / 30) + 1.8 * hill(s / 15, d / 13 + side * 9)) * sstep(2, 16, d) * amp + 1.6 * sstep(4, 22, d) * (1 - camp); let y = road - 0.14 + hills * wild;
  if (side < 0) y = lerp(y, -1.6, sstep(46, 104, d + 16 * hill(s / 70, 3))); else y = lerp(y, 1.4 + hill(s / 60, d / 50), sstep(120, 220, d) * wild);                                            // the sea lies on the left
  const m = padAt(course, s, l); if (side > 0) y = lerp(y, 3.6, sstep(AT.campEnd, AT.campEnd + 90, s) * sstep(3, 20, d)); if (m > 0) y = lerp(y, MOUND.top, m); const end = sstep(AT.finish - 150, AT.finish - 60, s); return lerp(y, -2.2, end * sstep(-2, 9 + 40 * (1 - end), d));
}
/** 1 on the hill of the pad, 0 beyond its foot. */
export function padAt(course, s, l) { if (s < PAD.s - 120 || s > PAD.s + 120) return 0; const r = Math.hypot(s - PAD.s, l - clamp(l, PAD.lat, PAD.lat + MOUND.long)); return 1 - sstep(MOUND.r, MOUND.foot, r); }

const OUT = [0, 0.8, 1.6, 4, 8, 14, 21, 29, 40, 54, 72, 96, 128, 180];
/** Rows along the road, both sides, drawn in a window like the asphalt. */
export function floor(course) {
  const P = [], N = [], S = [], I = [], rows = [], a = {}, from = course.road.shore === undefined ? -356 : course.road.shore - 40, to = AT.finish - 40, list = []; for (let s = from; s < to;) { list.push(s); s += (s > AT.lip - 4 && s < AT.lip + 4) || (s > AT.land - 6 && s < AT.land + 2) || (s > AT.trench - 50 && s < AT.trench + 4) || (s > AT.trenchEnd - 4 && s < AT.trenchEnd + 50) ? 2 : s > PAD.s - 80 && s < PAD.s + 80 ? 4 : 6; } list.push(to);
  const m = OUT.length; list.forEach((s, i) => {
    course.row(s, a); const c = Math.cos(a.th), q = Math.sin(a.th), under = s > AT.lip + 1 && s < AT.land - 1; for (const side of [-1, 1]) for (let j = 0; j < m; j++) { const e = course.edge(s, side), l = side * (e + OUT[j]), y = floorAt(course, s, side, OUT[j]) - (j === 0 && !under ? 0.25 : 0); P.push(a.x + c * l, y, a.z + q * l); S.push(s, l, a.y); }
    if (i) { rows.push([list[i - 1], I.length]); const A = (i - 1) * m * 2, B = i * m * 2; for (let j = 0; j < m - 1; j++) { I.push(A + j, B + j, A + j + 1, A + j + 1, B + j, B + j + 1); const u = A + m + j, v = B + m + j; I.push(u, u + 1, v, u + 1, v + 1, v); } }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I); g.computeVertexNormals(); const n = g.attributes.normal.array, k = new Int8Array(n.length); for (let i = 0; i < n.length; i += 3) { const f = n[i + 1] < 0 ? -127 : 127; k[i] = n[i] * f; k[i + 1] = n[i + 1] * f; k[i + 2] = n[i + 2] * f; } g.setAttribute('aN', new THREE.BufferAttribute(k, 3, true)); g.deleteAttribute('normal'); return { g, rows };
}
