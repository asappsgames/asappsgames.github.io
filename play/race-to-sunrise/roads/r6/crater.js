// r6, Fire mountain: everything that lava fills. The crater with its wall and its lake (the bridge runs across, the gallery behind its falling curtain), and the river beside the first part of the road.
import * as THREE from 'three';
import { clamp, lerp, sstep, glf } from '../../util.js';
import { AT } from './shape.js';
import { FIRE } from './glsl.js';
import { RIVER, DROP, fbm } from './land.js';

/** Where lava comes down the wall: part of the way round, half width in metres, strength. */
const FALLS = [[0.035, 5, 1], [0.105, 3, 0.8], [0.17, 9, 1], [0.235, 4, 0.9], [0.30, 6, 1], [0.385, 11, 1], [0.44, 3.5, 0.8], [0.52, 6, 1], [0.60, 4, 0.85], [0.69, 8, 1], [0.76, 3, 0.8], [0.84, 6, 0.9], [0.93, 4, 1]];

export const WALL_VS = /* glsl */`in vec4 aG; out vec3 vP, vN; out vec4 vG; void main() { vP = position; vN = normal; vG = aG; gl_Position = lay(vP, aG.w); }`;
// aG: metres round the crater, height over the lake, how much lava comes down here, height of the lake
/** band: how thick the flows are, red: how red the slag between them. */
export const wallFS = (band, red) => FIRE + /* glsl */`
in vec3 vP, vN; in vec4 vG; in float vH; out vec4 o;
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN); float u = vG.x, h = vG.y; vec4 c = texture(uCrust, vec2(u, h) / 11.), f = texture(uCrust, vec2(h, u) / 3.7 + .3), n = texture(uNoise, vec2(u / 71., h / 40.));
  float y = h + 5. * n.r + 1.2 * c.r${band > 5 ? ' + 9. * (texture(uNoise, vec2(u / 210., h / 95.)).r - .5)' : ''}, k = fract(y / ${glf(band)}), id = floor(y / ${glf(band)}), t = h11(id * 1.7), slag = ${band > 5 ? 'smoothstep(.34, .62, texture(uNoise, vec2(u / 165. + .4, h / 75.)).g) * (' : ''}smoothstep(.64, .86, k) + smoothstep(.13, .0, k)${band > 5 ? ')' : ''}, col = abs(fract(u / 2.3 + t * 7. + n.g * .7) - .5); vec3 alb = mix(mix(vec3(.020, .018, .021), vec3(.056, .050, .053), t), vec3(.155, .042, .022), slag * ${glf(red)}) * (.40 + .55 * c.r + .5 * f.r) * mix(.45, 1., smoothstep(.0, .16, f.g)) * mix(1., .55, smoothstep(.10, .02, col) * (1. - slag));
  vec3 g = vec3(0.); float fall = uNow * 9., x = u / 6.5 + (n.b - .5) * .8, a = texture(uCrust, vec2(x, (h + fall) / 27.)).g, b = texture(uNoise, vec2(u / 9., (h + fall * 1.2) / 41.)).r, w = vG.z + (b - .5) * .55 + (texture(uNoise, vec2(u / 5., h / 60.)).r - .5) * .7, on = smoothstep(.50, .62, w);
  if (vG.z > .02) { g += hot((.60 + .36 * smoothstep(.55, .05, a) + (b - .5) * .5) * mix(.75, 1., on)) * on + vec3(1.35, .26, .035) * smoothstep(.05, .75, vG.z) * (1. - on) * alb * 14.; }
  g += hot(smoothstep(.12, .0, c.g) * smoothstep(.52, .72, n.g) * .62) + vec3(3.4, .85, .11) * exp(-max(h, 0.) * .55) * (.6 + .5 * b);                                                     // cracks, and the line where the lake eats the rock
  vec3 L = uAmb * (.4 + .6 * N.y) + uSunCol * sat(dot(N, uSun)) * .5 + fire(vP, N) * 1.9; o = vec4(sane(haze(alb * L * 1.25 + g, vec3(.16, .030, .004) * exp(-h * .03) * smoothstep(60., 400., D), vP)), uMir > .5 ? vH : 1.);
}`;
export const WALL_FS = wallFS(4.6, .85);
const LAKE_FS = FIRE + /* glsl */`
in vec3 vP, vN; in vec4 vG; in float vH; out vec4 o;
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec2 w = vP.xz; float d = vG.z, t = uNow; vec4 n = texture(uNoise, w / 190. + t * .0012), n2 = texture(uNoise, w / 57. - t * .003); vec2 bend = (n.ba - .5) * 26. + (n2.ba - .5) * 7.;
  vec4 a = texture(uCrust, (w + bend + vec2(t * .9, t * .35)) / 83.), b = texture(uCrust, (w.yx + bend * .8 + vec2(-t * .7, t * .6)) / 29.); float far = smoothstep(90., 420., D), heat = smoothstep(.36, .70, n.r + (n2.r - .5) * .3), shore = smoothstep(-26., 2., d), pulse = .85 + .15 * sin(t * .9 + n.g * 20.);
  float wide = mix(.05, .20, heat) + .20 * shore, big = smoothstep(wide, wide * .1, a.g), hair = smoothstep(.06 + .10 * heat, .0, b.g) * (.45 + .55 * heat); float glow = max(big * (.80 + .25 * heat), hair * .66) * pulse;
  vec3 c = mix(vec3(.010, .008, .010), vec3(.050, .040, .046), a.r * .5 + b.r * .5) * (uAmb * 2.4 + vec3(.30, .055, .008)) + hot(glow) + vec3(1.5, .27, .030) * (exp(-a.g * mix(5., 2.4, heat)) * mix(.16, .62, heat) + shore * .55) * (.75 + .5 * b.g);
  c += skyBase(reflect(-V, vec3(0., 1., 0.))) * .05 * (1. - big); c = mix(c, vec3(1.15, .22, .028) * (.40 + .7 * heat + .4 * shore), far * .45); o = vec4(sane(haze(c, vec3(.20, .036, .004) * far, vP)), 1.);
}`;
const RIVER_FS = FIRE + /* glsl */`
in vec3 vP, vN; in vec4 vG; in float vH; out vec4 o;                                                 // aG: metre, metres from its middle, half width, height of the road
void main() {
  float s = vG.x, u = vG.y / vG.z, q = u * u, v = 7.5 * max(1. - q, 0.) + .8, D = length(uCam - vP), t = uNow, T = 5., p1 = fract(t / T), p2 = fract(t / T + .5), k = abs(p1 * 2. - 1.); vec4 n = texture(uNoise, vec2(s / 90., vG.y / 40.) + t * .006); vec2 e = vec2((n.b - .5) * 7., (n.a - .5) * 3.);
  vec4 a = texture(uCrust, (vec2(s + v * T * (p1 - .5), vG.y) + e) / vec2(27., 15.)), b = texture(uCrust, (vec2(s + v * T * (p2 - .5) + 41., vG.y + 7.) + e) / vec2(27., 15.)); float cr = mix(a.g, b.g, k), hh = mix(a.r, b.r, k), body = texture(uNoise, vec2((s + 6. * t) / 47., vG.y / 11.)).r;
  float bank = smoothstep(.62, .98, abs(u) + (n.r - .5) * .30), raft = smoothstep(.10, .55, cr + (body - .55) * .9 + bank * .35), temp = mix(1.02, .30, raft) - .20 * bank; float slow = texture(uCrust, vec2(s, vG.y) / 9.).g; temp = mix(temp, .66 * smoothstep(.16, .0, slow) + .10, bank * .85);
  vec3 c = hot(temp) + vec3(1.1, .18, .02) * (1. - bank) * .35 + mix(vec3(.012), vec3(.05, .046, .05), hh) * raft * (uAmb + .1); o = vec4(sane(haze(c, vec3(.10, .016, .002) * smoothstep(40., 260., D), vP)), 1.);
}`;

/** The outline of the crater as points with equal steps: { x, z, nx, nz (away from the lake), u (metres along it) }: walks along the line where pit() is 0. */
export const outline = (land, step = 5) => outlines(land, step)[0];
/** All closed lines where pit() is 0, the longest first. box: [x0, z0, x1, z1]. */
export function outlines(land, step = 5, box = null) {
  const S = 7, { A, C } = land, [x0, z0, x1, z1] = box || [Math.min(A.x, C.x) - 330, Math.min(A.z, C.z) - 330, Math.max(A.x, C.x) + 330, Math.max(A.z, C.z) + 330], nx = Math.ceil((x1 - x0) / S), nz = Math.ceil((z1 - z0) / S), D = new Float32Array(nx * nz), next = new Map(), P = new Map(); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) D[j * nx + i] = land.pit(x0 + i * S, z0 + j * S);
  const cut = (a, b, id) => { if (!P.has(id)) { const t = D[a] / (D[a] - D[b]), ax = a % nx, az = (a / nx) | 0, bx = b % nx, bz = (b / nx) | 0; P.set(id, [x0 + (ax + (bx - ax) * t) * S, z0 + (az + (bz - az) * t) * S]); } return id; };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = b + nx, e = a + nx, m = (D[a] < 0 ? 1 : 0) + (D[b] < 0 ? 2 : 0) + (D[c] < 0 ? 4 : 0) + (D[e] < 0 ? 8 : 0); if (!m || m === 15) continue; const T = () => cut(a, b, a * 2), R = () => cut(b, c, b * 2 + 1), U = () => cut(e, c, e * 2), L = () => cut(a, e, a * 2 + 1), W = { 1: [T, L], 2: [R, T], 3: [R, L], 4: [U, R], 6: [U, T], 7: [U, L], 8: [L, U], 9: [T, U], 11: [R, U], 12: [L, R], 13: [T, R], 14: [L, T], 5: [T, L, U, R], 10: [R, T, L, U] }[m]; for (let k = 0; k < W.length; k += 2) next.set(W[k](), W[k + 1]()); }
  const all = [], done = new Set(); for (const k0 of next.keys()) { if (done.has(k0)) continue; const l = []; let k = k0; while (k !== undefined && !done.has(k)) { done.add(k); l.push(P.get(k)); k = next.get(k); } if (l.length > 12) all.push(l); }
  return all.sort((a, b) => b.length - a.length).map((raw) => { const n = raw.length; let L = 0; const at = [0]; for (let i = 1; i <= n; i++) { const p = raw[i % n], q = raw[i - 1]; L += Math.hypot(p[0] - q[0], p[1] - q[1]); at.push(L); } const m = Math.round(L / step), out = []; let j = 0;
  for (let i = 0; i < m; i++) { const d = i / m * L; while (at[j + 1] < d) j++; const t = (d - at[j]) / (at[j + 1] - at[j] || 1), p = raw[j], q = raw[(j + 1) % n]; out.push({ x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, u: d }); }
  for (let i = 0; i < m; i++) { const p = out[(i + m - 2) % m], q = out[(i + 2) % m], tx = q.x - p.x, tz = q.z - p.z, l = Math.hypot(tx, tz) || 1; out[i].nx = -tz / l; out[i].nz = tx / l; if (land.pit(out[i].x + out[i].nx * 6, out[i].z + out[i].nz * 6) < land.pit(out[i].x - out[i].nx * 6, out[i].z - out[i].nz * 6)) { out[i].nx *= -1; out[i].nz *= -1; } } out.length_ = L; return out; });
}

const seam = (g) => { g.computeVertexNormals(); return g; };
/** The river of lava beside the road. R: { from, to, width }, land.river(s) says where it runs. */
export function buildRiver(place, { put, long, material, uniforms }, R = RIVER) {
  const { course } = place, land = place.landscape;
  const p = [], a = [], ix = [], rowsR = [], o = {}, C = [-1.5, -0.9, -0.45, 0, 0.45, 0.9, 1.5]; let i = 0; for (let s = R.from + 4; s <= R.to; s += 7, i++) {
    const r = course.row(s, o), mid = land.river(s), w = R.width + 1.6 * fbm(s / 17, mid, 2) + 2.2, dm = (land.river(s + 3) - land.river(s - 3)) / 6, cs = Math.cos(r.th), sn = Math.sin(r.th); for (const c of C) { const lat = mid + c * w, ds = -c * w * dm * 0.5; p.push(r.x + cs * lat + sn * ds, r.y - (R.drop ?? 0.86) - 0.10 * c * c + 0.12 * Math.sin(s * 0.8 + c * 4), r.z + sn * lat - cs * ds); a.push(s, c * w, w, r.y); }
    if (s + 7 <= R.to) { rowsR.push([s, ix.length]); for (let k = 0; k < C.length - 1; k++) { const q = i * C.length + k; ix.push(q, q + 1, q + C.length, q + 1, q + C.length + 1, q + C.length); } }
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); rg.setAttribute('aG', new THREE.Float32BufferAttribute(a, 4)); rg.setIndex(ix); seam(rg); long({ g: rg, rows: rowsR }, 900); place.stream = put(rg, material(WALL_VS, RIVER_FS, uniforms, { side: THREE.DoubleSide }), 3.1, false);
}
/** The lake: a sheet that reaches as far as the outline E; every corner knows how far the shore is. */
export function buildLake(place, { put, keep, material, uniforms }, E) {
  const land = place.landscape, lake = land.lake;
  const lakeG = new THREE.PlaneGeometry(1, 1, 44, 44).rotateX(-Math.PI / 2); { const xs = E.map((e) => e.x), zs = E.map((e) => e.z), lo = [Math.min(...xs) - 20, Math.min(...zs) - 20], hi = [Math.max(...xs) + 20, Math.max(...zs) + 20], p = lakeG.attributes.position, a = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const x = lerp(lo[0], hi[0], p.getX(i) + 0.5), z = lerp(lo[1], hi[1], p.getZ(i) + 0.5); p.setXYZ(i, x, lake, z); a.set([0, 0, clamp(land.pit(x, z), -200, 60), lake], i * 4); } lakeG.setAttribute('aG', new THREE.BufferAttribute(a, 4)); } return put(keep(lakeG), material(WALL_VS, LAKE_FS, uniforms, { side: THREE.DoubleSide }), 5, false);
}
export function buildCrater(place, { put, keep, material, long, uniforms }) {
  const { course } = place, land = place.landscape, E = outline(land), n = E.length, L = E.length_, lake = land.lake, P = [], A = [], I = [];
  // rows: height over the lake, then the skirt that lies on the land
  const rows = [-4, -0.5, 4, 9, 14.5, DROP - 1, DROP + 9.6, DROP + 15, DROP + 22, DROP + 30], LEDGE = 5, R = rows.length + 2;
  const spare = {}; E.forEach((e, i) => {
    let f = 0; for (const [a, w, k] of FALLS) { let d = Math.abs(e.u - a * L); d = Math.min(d, L - d); f = Math.max(f, k * Math.exp(-((d / w) ** 2) * 0.7)); } const q = land.near(e.x, e.z), gal = q.s > 3150 && q.s < 3575 && Math.abs(q.lat) < 26, port = Math.abs(q.lat) < course.hw(q.s) + 3.4 && (Math.abs(q.s - 2717) < 30 || Math.abs(q.s - 3192) < 30), rim = land.height(e.x + e.nx * 34, e.z + e.nz * 34, q.s, q.lat) - lake; e.gap = gal || port; e.top = Math.max(DROP + 30, rim * 0.93); e.lat = q.lat; e.s = q.s; if (q.s > 3520 && q.s < 3950 && Math.abs(q.lat) < 90 && !gal) e.top = clamp(land.height(e.x + e.nx * 12, e.z + e.nz * 12, q.s, q.lat) - lake + 0.5, DROP + 1, e.top); if (Math.abs(q.s - 3194) < 60) f = Math.max(f, Math.exp(-(((Math.abs(q.lat) - 25) / 5.5) ** 2)), 0.9 * Math.exp(-(((Math.abs(q.lat) - 47) / 4) ** 2))); if (Math.abs(q.s - 2716) < 60) f = Math.max(f, Math.exp(-(((Math.abs(q.lat) - 30) / 5) ** 2))); if (gal || port) f = 0;
    for (let k = 0; k < R; k++) {
      let h, out; if (k < rows.length) { h = rows[k]; if (gal && k >= LEDGE) { const up = course.y(q.s) - lake; h = k === LEDGE ? up - 1 : k === LEDGE + 1 ? up + 11 : lerp(up + 11, Math.max(e.top, up + 16), (k - LEDGE - 1) / 3); } else if (k > LEDGE + 1) h = lerp(Math.min(rows[LEDGE + 1], e.top), e.top, (rows[k] - rows[LEDGE + 1]) / (rows[rows.length - 1] - rows[LEDGE + 1])); const nn = fbm(e.u / 17 + 40, h / 11, 3), step = Math.max(0, fbm(e.u / 31, h / 7 + 9, 2)); out = h * 0.26 + (nn * 4.2 + step * 5) * sstep(-2, 6, h) * (gal || port ? 0.2 : 1); if (k <= LEDGE && gal) out = Math.min(out, 1.2); } else { out = k === rows.length ? 24 : 54; if (q.s > 3540 && q.s < 3900) out = Math.min(out, Math.max(2, Math.abs(q.lat) - course.hw(q.s) - (k === rows.length ? 12 : 7))); h = Math.max(e.top * (k === rows.length ? 1.0 : 0), land.height(e.x + e.nx * out, e.z + e.nz * out, q.s, q.lat) - lake + (k === rows.length ? 0.6 : -4)); const o = land.near(e.x + e.nx * out, e.z + e.nz * out, q.s, spare); if (o.s > 3186 && o.s < 3580 && Math.abs(o.lat) < 28) h = Math.max(h, course.y(o.s) - lake + 15); }
      P.push(e.x + e.nx * out, lake + h, e.z + e.nz * out); A.push(e.u, h, k < rows.length ? f : 0, lake);
    }
  });
  for (let i = 0; i < n; i++) for (let k = 0; k < R - 1; k++) { const j = (i + 1) % n; if (k === LEDGE && (E[i].gap || E[j].gap)) continue; if (k > (E[i].s > 3548 ? LEDGE : rows.length - 2) && ((E[i].s > 3520 && E[i].s < 3950 && Math.abs(E[i].lat) < 90) || (E[j].s > 3520 && E[j].s < 3950 && Math.abs(E[j].lat) < 90))) continue; const a = i * R + k, b = j * R + k; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); seam(g); { const N = g.attributes.normal; let s = 0; for (let i = 0; i < n; i++) s -= N.getX(i * R + 4) * E[i].nx + N.getZ(i * R + 4) * E[i].nz; if (s < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); seam(g); } }
  const wall = put(keep(g), material(WALL_VS, WALL_FS, uniforms), 2.6, false); const water = buildLake(place, { put, keep, material, uniforms }, E);
  uniforms.uPitA.value.set(land.A.x, land.A.z, 212, lake); uniforms.uPitB.value.set(land.B.x, land.B.z, land.B.r, 0); uniforms.uPitC.value.set(land.C.x, land.C.z, land.C.r, 0);

  buildRiver(place, { put, long, material, uniforms });
  return { wall, lake: water, near(s) { const on = s > 2250 && s < 4300; wall.visible = on; water.visible = on && s < 3900; place.stream.visible = s < RIVER.to + 80; uniforms.uPitB.value.w = sstep(2560, 2700, s) * (1 - sstep(3540, 3610, s)); } };
}
export { AT, clamp, glf };
