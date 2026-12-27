// r6b: the crater from the inside. A round wall with two openings, the lake, and in its middle the rock the road winds down around; from its top rises the great fountain. Shaders are those of r6 (../r6/crater.js).
import * as THREE from 'three';
import { clamp, lerp, sstep } from '../../util.js';
import { AT, TOP, WIDE } from './shape.js';
import { fbm } from '../r6/land.js';
import { outlines, buildLake, buildRiver, WALL_VS, wallFS } from '../r6/crater.js';
import { RIVER, RAVINE } from './land.js';

/** Where lava comes down the wall: part of the way round, half width, strength. */
const FALLS = [[0.02, 9, 1], [0.075, 4, 0.8], [0.12, 6, 1], [0.18, 13, 1], [0.235, 5, 0.9], [0.29, 8, 1], [0.35, 4, 0.8], [0.40, 11, 1], [0.46, 6, 0.9], [0.52, 9, 1], [0.575, 4, 0.8], [0.63, 12, 1], [0.69, 5, 0.9], [0.75, 8, 1], [0.81, 5, 0.8], [0.865, 11, 1], [0.93, 6, 1]];

const WALL_FS = wallFS(13.5, 0.40), mesh = (P, A, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeVertexNormals(); return g; };

export function buildCrater(place, tools) {
  const { put, keep, material, uniforms } = tools, { course } = place, land = place.landscape, { C, lake } = land, E = outlines(land, 6, [C.x - WIDE - 40, C.z - WIDE - 40, C.x + WIDE + 40, C.z + WIDE + 40])[0], n = E.length, L = E.length_, P = [], A = [], I = [], N = 16;
  // --- the wall: rows from the lake to the rim; where a road goes through, some of its stones are missing
  const doors = [AT.mouth, AT.shore].map((s) => { const r = course.row(s, {}); return { x: r.x, z: r.z, y: r.y, cs: Math.cos(r.th), sn: Math.sin(r.th) }; }), hole = (e, h0, h1) => doors.some((d) => { const dx = e.x - d.x, dz = e.z - d.z; return Math.hypot(dx, dz) < 60 && Math.abs(dx * d.cs + dz * d.sn) < 13.5 && lake + h1 > d.y - 1 && lake + h0 < d.y + 9.5; });
  E.forEach((e, i) => { let f = 0; for (const [a, w, k] of FALLS) { let d = Math.abs(e.u - a * L); d = Math.min(d, L - d); f = Math.max(f, k * Math.exp(-((d / w) ** 2) * 0.7)); } const near = doors.some((d) => Math.hypot(e.x - d.x, e.z - d.z) < 34), top = 88 + 13 * fbm(e.u / 90 + 3, 2, 3) + 5 * fbm(e.u / 17, 8, 2); e.top = top; if (near) f = 0;
    for (let k = 0; k < N; k++) { const last = k === N - 1, h = last ? top + 7 : k === 0 ? -3 : (k - 0.4) / (N - 2.4) * top, nn = fbm(e.u / 19 + 40, h / 12, 3), st = Math.max(0, fbm(e.u / 33, h / 8 + 9, 2)), out = (h * 0.20 + (nn * 5 + st * 6) * sstep(-2, 6, h) * (near ? 0.15 : 1)) + (last ? 26 : 0); P.push(e.x + e.nx * out, lake + h, e.z + e.nz * out); A.push(e.u, h, last ? 0 : f, lake); } });
  for (let i = 0; i < n; i++) for (let k = 0; k < N - 1; k++) { const j = (i + 1) % n, a = i * N + k, b = j * N + k; if (hole(E[i], A[a * 4 + 1], A[(a + 1) * 4 + 1]) && hole(E[j], A[a * 4 + 1], A[(a + 1) * 4 + 1])) continue; I.push(a, a + 1, b, b, a + 1, b + 1); }
  let g = mesh(P, A, I); { const q = g.attributes.normal; let s = 0; for (let i = 0; i < n; i++) s -= q.getX(i * N + 6) * E[i].nx + q.getZ(i * N + 6) * E[i].nz; if (s < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g = mesh(P, A, I); } }
  const wall = put(keep(g), material(WALL_VS, WALL_FS, uniforms), 2.6, false), water = buildLake(place, tools, E);
  // --- the door behind you: when you are round the fountain the hall you came from has run full, and it pours out of the door
  let pour; { const d = doors[0], H = d.y - lake, rows = [-3, 4, 12, 22, 32, 42, 52, H - 1, H + 4, H + 7, H + 10, H + 16], cols = E.map((e, i) => i).filter((i) => Math.hypot(E[i].x - d.x, E[i].z - d.z) < 40 && Math.abs((E[i].x - d.x) * d.cs + (E[i].z - d.z) * d.sn) < 24).sort((i, j) => ((i - j + n * 1.5) % n) - n / 2), pp = [], aa = [], ii = [];
    cols.forEach((i, c) => { const e = E[i], q = Math.abs((e.x - d.x) * d.cs + (e.z - d.z) * d.sn); rows.forEach((h, k) => { const out = h * 0.20 + (q < 12 ? -1.4 : 1.6); pp.push(e.x + e.nx * out, lake + h, e.z + e.nz * out); aa.push(e.u, h, 1.05 * Math.exp(-((q / 11) ** 4)) * sstep(H + 11, H + 6, h), lake); if (c < cols.length - 1 && k < rows.length - 1) { const o0 = c * rows.length + k; ii.push(o0, o0 + 1, o0 + rows.length, o0 + 1, o0 + rows.length + 1, o0 + rows.length); } }); });
    let g2 = mesh(pp, aa, ii), nn = g2.attributes.normal, w = 0; cols.forEach((i, c) => { w += nn.getX(c * rows.length + 5) * E[i].nx + nn.getZ(c * rows.length + 5) * E[i].nz; }); if (w > 0) { for (let i = 0; i < ii.length; i += 3) [ii[i], ii[i + 1]] = [ii[i + 1], ii[i]]; g2 = mesh(pp, aa, ii); }
    pour = put(keep(g2), material(WALL_VS, WALL_FS, uniforms, { side: THREE.DoubleSide }), 2.55, false); }
  // --- the rock in the middle: from the wall beside the road up to its top, where the fire comes out
  const p = [], a = [], ix = [], o = {}, M = 9, s0 = AT.ring - 6, s1 = AT.ringEnd + 10, m = Math.round((s1 - s0) / 6); for (let i = 0; i <= m; i++) {
    const s = lerp(s0, s1, i / m), r = course.row(s, o), x = r.x + Math.cos(r.th) * (r.hw + 13), z = r.z + Math.sin(r.th) * (r.hw + 13), y = r.y + 17, d = Math.hypot(x - C.x, z - C.z), late = 0;
    for (let k = 0; k < M; k++) { const t = k / (M - 1), q = lerp(1, lerp(26 / d, 0.86, late), t ** 0.9), ang = Math.atan2(z - C.z, x - C.x), w = fbm(Math.cos(ang) * 3 + 9, t * 4 + Math.sin(ang) * 3, 3), rr = d * q * (1 + 0.10 * w * Math.sin(t * Math.PI)); p.push(C.x + Math.cos(ang) * rr, lerp(y, lerp(TOP, y + 14, late), t ** 1.25) + 4 * w * Math.sin(t * Math.PI), C.z + Math.sin(ang) * rr); a.push(ang * 60, lerp(40, 60, t), t > 0.35 && !late ? 0.95 * Math.exp(-(((((ang * 1.6 + 9) % 1) - 0.5) / 0.13) ** 2)) * sstep(0.35, 0.8, t) : 0, lake); }
    if (i < m) for (let k = 0; k < M - 1; k++) { const q = i * M + k; ix.push(q, q + 1, q + M, q + 1, q + M + 1, q + M); }
  }
  { // the side the road does not touch: a bare face from the lake up to the top
    const at = (s) => { const r = course.row(s, o); return Math.atan2(r.z - C.z, r.x - C.x); }, a0 = at(AT.ring - 6), a1 = at(AT.ringEnd + 10), way = Math.sign(Math.sin(at(AT.ring + 10) - a0)), span = (((a0 - a1) * way) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) + 0.16, F = [[107, -4], [103, 8], [97, 22], [89, 37], [80, 51], [66, 62], [45, 71], [26, TOP - lake]], w0 = p.length / 3, k0 = Math.ceil(span / 0.055); for (let i = 0; i <= k0; i++) {
      const g = a1 + way * (span * i / k0 - 0.08), cs = Math.cos(g), sn = Math.sin(g); F.forEach(([rr, h], k) => { const w = fbm(cs * 5 + 9, h / 13 + sn * 5, 3), side = Math.min(1, Math.min(i, k0 - i) / 4), q = rr - 5 * (1 - side) + (k < F.length - 1 ? w * 11 : 0); p.push(C.x + cs * q, lake + h + (k > 1 && k < F.length - 1 ? w * 3 : 0), C.z + sn * q); a.push(g * 60, h, k > 3 ? 0.95 * Math.exp(-(((((g * 1.9 + 9) % 1) - 0.5) / 0.12) ** 2)) : 0, lake); });
      if (i < k0) for (let k = 0; k < F.length - 1; k++) { const q = w0 + i * F.length + k; ix.push(q, q + 1, q + F.length, q + 1, q + F.length + 1, q + F.length); }
    }
  }
  const rock = put(keep(mesh(p, a, ix)), material(WALL_VS, WALL_FS, uniforms, { side: THREE.DoubleSide }), 2.5, false); uniforms.uPitA.value.set(C.x, C.z, WIDE - 8, lake); uniforms.uPitB.value.set(C.x, C.z, 1, 0); uniforms.uPitC.value.set(C.x, C.z, 1, 0);
  buildRiver(place, tools, RAVINE); const ravine = place.stream; buildRiver(place, tools, RIVER);
  return { wall, lake: water, near(s) { const on = s > AT.mouth - 420 && s < AT.shore + 40; wall.visible = water.visible = rock.visible = on; pour.visible = on && s > AT.ring + 30; ravine.visible = s > AT.shore + 120 && s < AT.field + 60; place.stream.visible = s > AT.land && s < AT.back + 160; uniforms.uPitB.value.w = sstep(AT.mouth - 160, AT.mouth - 10, s) * (1 - sstep(AT.shore - 10, AT.shore + 120, s)); } };
}
export { clamp };
