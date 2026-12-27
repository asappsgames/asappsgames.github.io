// r4, Storm coast: the land. One function says how high the ground is anywhere; from it come a fine strip along the road, a coarse picture of the whole coast
// (so lightning can show the bay from shore to shore), and a small map of the shore for the sea.
import * as THREE from 'three';
import { clamp, lerp, sstep, keyed } from '../../util.js';
import { AT, LIGHT } from './shape.js';
import { STORM } from './glsl.js';

// ------------------------------------------------------------------ noise
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return ((hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g) * 2 - 1; };
export const fbm = (x, y, o = 4) => { let s = 0, a = 1, n = 0; for (let k = 0; k < o; k++) { s += a * noise(x, y); n += a; a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.01 + 4.7; } return s / n; };

// ------------------------------------------------------------------ the shape of the coast, along the road
/** right of the road: where the cliff starts (metres behind the kerb) and how high it is. */
const FOOT = [[-420, 17], [200, 17], [330, 13], [400, 2.4], [1690, 2.4], [1712, 5.2], [2222, 5.2], [2250, 2.4], [3000, 2.4]], CLIFF = [[-420, 9], [330, 9], [420, 8], [620, 11], [760, 7], [900, 13], [1100, 17], [1300, 13], [1500, 18], [1700, 24], [2100, 27], [2240, 20], [2340, 13], [2420, 5], [2450, 0]];
/** the island of the long turn: height of its rim, by the angle from where the turn begins; the road goes down along it, the meadow inside is a shallow bowl */
const RIM = [[0, 45], [0.9, 30], [1.9, 14], [2.8, 2.5], [3.5, 4], [4.6, 17], [5.6, 38], [6.29, 45]];
const HILLS = [[-420, 34], [300, 40], [900, 55], [1700, 74], [2200, 60], [2420, 16]];

export class Land {
  /** end: the metre where the land ends behind the village. box: x, z, columns and rows of the coarse grid (r4b lies elsewhere). */
  constructor(course, { end = -700, box = [-1700, -1720, 134, 232] } = {}) {
    this.course = course; this.end = end; this.box = box; const a = course.row(LIGHT.s, {}), c = course.row(AT.turn + 350, {}); this.light = { x: a.x + Math.cos(a.th) * LIGHT.lat, z: a.z + Math.sin(a.th) * LIGHT.lat, y: 27.5 };
    this.hill = { x: c.x + Math.cos(c.th) * 250, z: c.z + Math.sin(c.th) * 250, a: 0 }; const b = course.row(AT.turn, {}); this.hill.a = Math.atan2(b.x - this.hill.x, -(b.z - this.hill.z));                       // the last island: the middle of the long turn
    this.rows = []; for (let s = Math.max(course.S0, end); s <= AT.turnEnd + 160; s += 14) { const r = course.row(s, {}); this.rows.push([s, r.x, r.z, Math.cos(r.th), Math.sin(r.th)]); } this.piers = [AT.bridge + 10, 3995, 4325, AT.bridgeEnd].map((s) => { const r = course.row(s, {}); return [r.x, r.z]; });
  }
  /** The nearest place on the road: s, lat, and how far it is past the ends. */
  near(x, z, hint) {
    let m = 1e18, b = null; for (let i = 0, L = this.rows; i < L.length; i++) { const r = L[i]; if (hint !== undefined && Math.abs(r[0] - hint) > 700) continue; const d = (r[1] - x) ** 2 + (r[2] - z) ** 2; if (d < m) { m = d; b = r; } }
    const o = this.o ||= {}, dx = x - b[1], dz = z - b[2]; o.s = b[0] + dx * b[4] - dz * b[3]; o.lat = dx * b[3] + dz * b[4]; o.d = Math.sqrt(m); return o;
  }
  /** Metres to the shore: more than 0 on land. */
  shore(x, z, s, lat) {
    const hw = this.course.hw(s), L = this.light, H = this.hill; let d = -1e3; const wob = 7 * fbm(x / 46, z / 46, 3);
    if (s < 2470) d = Math.max(d, Math.min(lat + hw + lerp(9, 13, sstep(1600, 1800, s)) + (Math.abs(lat) > hw + 8 ? wob : wob * 0.3), 300 - lat + wob * 4, (2452 - s) * 1.4 + 12, (s - this.end) * 1.2));
    if (s > 2400 && s < 3060) d = Math.max(d, hw + 4.5 - Math.abs(lat));                                    // the causeway: a dam of stones
    if (s > 2950 && s < 3760) d = Math.max(d, Math.min(46 - Math.abs(lat) + wob, (s - 2985) * 1.0, (3690 - s) * 1.0 + wob), 84 + wob - Math.hypot(x - L.x, z - L.z));
    if (s > 4540) d = Math.max(d, 312 + wob * 1.6 - Math.hypot(x - H.x, z - H.z) - 60 * sstep(5300, 5460, s)); for (const p of this.piers) d = Math.max(d, 17 - Math.hypot(x - p[0], z - p[1]));
    return d;
  }
  /** Height of the ground. s, lat: the nearest place on the road. */
  height(x, z, s, lat) {
    const { course, light: L, hill: H } = this, hw = course.hw(s), y = course.y(clamp(s, -404, 8000)), t = Math.abs(lat) - hw, d = this.shore(x, z, s, lat), rough = fbm(x / 13, z / 13, 3), big = fbm(x / 95, z / 95, 4); if (d < -30) return -9;
    let h = y - 0.35;
    if (s < 2470 && lat > 0) { const f = keyed(FOOT, s), c = keyed(CLIFF, s), k = t - f; h += c * sstep(4.4, 7.6, k) + keyed(HILLS, s) * sstep(14, 210, k) * (0.72 + 0.6 * big) + rough * 1.3 * sstep(5, 14, k) + 0.045 * Math.max(0, k - 5); }
    else if (s > 2950 && s < 3790) { // the headland: a plateau with the lighthouse, the road climbs through it
      const r = Math.hypot(x - L.x, z - L.z), knoll = 27.5 * sstep(40, 27, r), side = lat > 0 ? Math.min(13, 5 + 7 * sstep(3030, 3110, s)) * sstep(3600, 3520, s) : 0; h = Math.max(h + (side + rough * 0.8) * sstep(5.8, 9.4, t) + big * 3 * sstep(14, 40, t), lat < 0 ? knoll + rough * 0.6 * sstep(24, 30, r) : -9); if (lat < 0) h = Math.min(h, Math.max(y + 1.5 + 0.10 * t, knoll)); h = lerp(-1, h, sstep(3004, 3024, s));
    } else if (s >= 4500) { // the island of the long turn: an open meadow
      const r = Math.hypot(x - H.x, z - H.z), turn = (Math.atan2(x - H.x, -(z - H.z)) - H.a + 12.566) % 6.2832, rim = keyed(RIM, turn), bowl = lerp(11, rim * 0.92, sstep(30, 248, r)) + 3.5 * big; if (lat > 0) h = lerp(h, bowl, sstep(2.5, 70, t)); else h = Math.min(h, y) - 0.12 * Math.max(0, t - 3); h += rough * 0.7 * sstep(4, 16, t);
    }
    if (d < 0) return lerp(-1.4, -9, sstep(0, -30, d)); if (s < 2470 && lat < 0) return lerp(-1.4, h, sstep(0.2, 8.5, d)); const wall = sstep(7, 16, h);                                // where it is high the shore is a cliff, and columns stand in front of it (contour)
    return lerp(-1.4, h, lerp(sstep(0, 24, d + rough * 1.5), sstep(4.6, 9.5, d), wall));
  }
}

const S = 17;                                                    // the grid of the coarse coast
/** Distance to the shore and height on a grid over the whole bay, once. */
Land.prototype.grid = function () {
  if (this.G) return this.G; const [X0, Z0, NX, NZ] = this.box, D = new Float32Array(NX * NZ), H = new Float32Array(NX * NZ), Q = new Float32Array(NX * NZ * 2);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * S, z = Z0 + j * S, q = this.near(x, z), k = j * NX + i; const inside = sstep(0, 5, Math.min(i, NX - 1 - i, j, NZ - 1 - j)); D[k] = lerp(-60, this.shore(x, z, q.s, q.lat), inside); H[k] = lerp(-9, this.height(x, z, q.s, q.lat), inside); Q[k * 2] = q.s; Q[k * 2 + 1] = q.lat; } return this.G = { D, H, Q };
};
/** Walks along the shore, at distance d from the water, and calls each(x, z, nx, nz, s, lat) every step metres; n points out to sea. */
Land.prototype.contour = function (d, step, each) {
  const { D } = this.grid(), [X0, Z0, NX, NZ] = this.box, next = new Map(), key = (k, side) => k * 2 + side, P = new Map(), cut = (a, b, id, ax, az, bx, bz) => { if (!P.has(id)) { const t = (d - D[a]) / (D[b] - D[a]); P.set(id, [ax + (bx - ax) * t, az + (bz - az) * t]); } return id; };
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = j * NX + i, b = a + 1, c = a + NX + 1, e = a + NX, x = X0 + i * S, z = Z0 + j * S, A = D[a] > d, B = D[b] > d, C = D[c] > d, E = D[e] > d; if (A === B && B === C && C === E) continue;
    const t = () => cut(a, b, key(a, 0), x, z, x + S, z), r = () => cut(b, c, key(b, 1), x + S, z, x + S, z + S), u = () => cut(e, c, key(e, 0), x, z + S, x + S, z + S), l = () => cut(a, e, key(a, 1), x, z, x, z + S), go = (p, q) => next.set(p, q);
    const m = (A ? 1 : 0) + (B ? 2 : 0) + (C ? 4 : 0) + (E ? 8 : 0); if (m === 1) go(t(), l()); else if (m === 2) go(r(), t()); else if (m === 4) go(u(), r()); else if (m === 8) go(l(), u()); else if (m === 3) go(r(), l()); else if (m === 6) go(u(), t()); else if (m === 12) go(l(), r()); else if (m === 9) go(t(), u()); else if (m === 14) go(l(), t()); else if (m === 13) go(t(), r()); else if (m === 11) go(r(), u()); else if (m === 7) go(u(), l()); else { go(t(), l()); go(u(), r()); }
  }
  const done = new Set(), starts = [...next.keys()].filter((k) => { for (const v of next.values()) if (v === k) return false; return true; }); for (const k0 of [...starts, ...next.keys()]) { // open lines first, then the closed ones
    if (done.has(k0)) continue; let k = k0, left = step / 2, p = P.get(k); done.add(k); while (next.has(k)) { k = next.get(k); const q = P.get(k), dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; let at = left; while (at < l) { const x = p[0] + dx * at / l, z = p[1] + dz * at / l, e = 6, g = (a, b) => { const o = this.near(a, b); return this.shore(a, b, o.s, o.lat); }, nx = g(x - e, z) - g(x + e, z), nz = g(x, z - e) - g(x, z + e), n = Math.hypot(nx, nz) || 1, o = this.near(x, z); each(x, z, nx / n, nz / n, o.s, o.lat); at += step; } left = at - l; p = q; if (done.has(k)) break; done.add(k); }
  }
};

// ------------------------------------------------------------------ meshes
const VS = /* glsl */`in vec4 aG; out vec3 vP, vN; out vec4 vG; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normal; vG = aG; gl_Position = lay(vP, aG.x); }`;
// aG: height of the road there (for the mirror), metre of the road, metres to the side, how far inland
const FS = STORM + /* glsl */`
in vec3 vP, vN; in vec4 vG; in float vH; out vec4 o;
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN); vec2 w = vP.xz + uWrap.yz; vec4 n = texture(uNoise, w / 7.3), n2 = texture(uNoise, w / 41.), n3 = texture(uNoise, w / 2.1 + vP.y * .13); float fine = exp(-D * .008), slope = N.y;
  N = normalize(N + vec3(n.b - .5, 0., n.a - .5) * .9 * fine + vec3(n2.b - .5, 0., n2.a - .5) * .7); float turf = smoothstep(.58, .82, slope + (n.r - .5) * .25 + (n2.r - .5) * .2) * smoothstep(.6, 2.6, vP.y + n.r);
  vec2 hz = normalize(vec2(-N.z, N.x) + 1e-4); float col = dot(w, hz), a = fract(col / 1.75), id = floor(col / 1.75), calm = smoothstep(90., 260., D), t = mix(h11(id * 1.9), texture(uNoise, vec2(col / 90., .3)).r, calm);                         // upright columns wherever it is steep
  vec3 rock = mix(vec3(.026, .030, .040), vec3(.064, .066, .076), t * .8 + n.r * .3) * mix(mix(.45, 1., smoothstep(.0, .13, min(a, 1. - a)) * .8 + .2), .85, calm) * mix(1., .6, smoothstep(.45, .75, texture(uNoise, vec2(col * .03, vP.y * .02)).r));
  vec3 grass = mix(vec3(.022, .034, .013), vec3(.070, .080, .030), n.r * .7 + n3.g * .3); grass = mix(grass, vec3(.135, .112, .040), smoothstep(.46, .72, n2.r + (n3.r - .5) * .3) * .75); grass = mix(grass, vec3(.115, .050, .075), smoothstep(.60, .76, texture(uNoise, w / 19. + .4).r * .6 + n3.g * .4) * .55); grass *= .62 + .75 * n3.r * fine + .3 * (1. - fine);
  vec3 alb = mix(rock, grass, turf); float sand = smoothstep(1.7, .5, vP.y + (n.r - .5) * .8); alb = mix(alb, mix(vec3(.010, .015, .016), vec3(.14, .10, .07), uShow.z), sand); alb *= .72 + .28 * smoothstep(-.3, .3, N.y);
  float up = N.y * .5 + .5; vec3 L = uAmb * (.30 + .70 * up) + uSunCol * sat(dot(N, uSun) * .9 + .1 * turf) * .62, R = reflect(-V, N); vec3 c = alb * (L + storm(vP, N) * 1.15); c += alb * uSunCol * turf * (pow(sat(dot(-V, uSun)), 3.) * .55 + .20 * (.55 + .9 * n3.r * fine));                 // grass lets the low sun through
  c += (skyBase(vec3(R.x, abs(R.y), R.z)) + vec3(.5, .62, 1.) * uStrike.z) * (1. - turf) * (.03 + .25 * pow(1. - sat(dot(N, V)), 4.)) * (.5 + n.g); c = haze(c, vec3(0.), vP); o = vec4(sane(c), uMir > .5 ? vH : 1.);
}`;

/** place, tools: see more() in place.js. */
export function buildLand(place, { put, keep, material, long, uniforms }) {
  const { course } = place, land = place.landscape, mat = material(VS, FS, uniforms), geo = (P, A, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeVertexNormals(); return g; };
  { // the fine strip on both sides of the road
    const right = [0.15, 1.2, 2.6, 4.2, 6, 8.2, 11, 15, 20, 27, 36, 48, 64, 86], left = [0.15, 1.2, 2.6, 4.2, 6, 8, 10.5, 14, 19, 26, 36, 48], P = [], A = [], I = [], rows = [], o = {};
    for (const [a, b] of [[-416, 2480], [2960, 3730], [4600, 5470]]) for (const sd of [1, -1]) {
      const cols = sd > 0 ? right : left, m = cols.length, n = Math.round((b - a) / 5), base = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const s = a + (b - a) * i / n, r = course.row(s, o), kap = r.kap * sd, cs = Math.cos(r.th), sn = Math.sin(r.th), edge = course.edge(s, sd), lim = kap > 1e-4 ? 0.82 / kap : 1e9;
        for (const c of cols) { const lat = sd * Math.min(edge + c, Math.max(lim, edge + 0.2)), x = r.x + cs * lat, z = r.z + sn * lat; let h = land.height(x, z, s, lat); if (c < 1.3) h = Math.min(h, r.y - 0.25); P.push(x, h, z); A.push(r.y, s, lat, 0); }
        if (i < n) { rows.push([s, I.length]); for (let j = 0; j < m - 1; j++) { const q = base + i * m + j; if (sd > 0) I.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); else I.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); } }
      }
    }
    // rows of both sides come mixed: sort the stretches by metre, so that only those around the car are drawn
    const parts = rows.map((r, i) => ({ s: r[0], from: r[1], to: i + 1 < rows.length ? rows[i + 1][1] : I.length })).sort((x, y) => x.s - y.s), J = [], out = []; for (const p of parts) { out.push([p.s, J.length]); for (let k = p.from; k < p.to; k++) J.push(I[k]); }
    const g = geo(P, A, J); long({ g, rows: out }, 680); place.ground3d = put(g, mat, 3, false);                                                     // not in the mirror: the walls in front of it are
  }
  { // the whole coast, coarse, lower than the strip where the strip lies
    const [x0, z0, nx, nz] = land.box, P = [], A = [], I = [], H = new Float32Array(nx * nz), map = new Float32Array(nx * nz * 2), G = land.grid();
    for (let k = 0; k < nx * nz; k++) { let h = G.H[k]; const s = G.Q[k * 2], lat = G.Q[k * 2 + 1], t = Math.abs(lat) - course.hw(s); map[k * 2] = G.D[k]; map[k * 2 + 1] = h; if (t < 90) h -= lerp(3.2, 0.5, sstep(24, 90, t)) + (t < 26 ? 5 * sstep(26, 12, t) : 0); H[k] = h; P.push(x0 + (k % nx) * S, h, z0 + Math.floor(k / nx) * S); A.push(0, s, lat, 1); }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if (Math.max(H[a], H[b], H[c], H[d]) < -1.2) continue; I.push(a, c, b, b, c, d); }
    place.coast = put(keep(geo(P, A, I)), mat, 3.2, false);
    const half = new Uint16Array(nx * nz * 2); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(clamp(map[i], -400, 400)); const t = keep(new THREE.DataTexture(half, nx, nz, THREE.RGFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    uniforms.uMap.value = t; uniforms.uMapAt.value.set(x0 - S / 2, z0 - S / 2, 1 / (nx * S), 1 / (nz * S));
  }
}
