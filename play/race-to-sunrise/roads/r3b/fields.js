// The end of the way down: rice terraces under water on both sides of a dead straight road, the mist of the valley below them, far ridges, and the avenue of old cedars that leads out to them.
// Everything here is made when the road is loaded, nothing is fetched. It counts in the metres of this race, right is right, and repeats exactly every STEP metres, so the last stretch can go on for ever.
import * as THREE from 'three';
import { rng, glf } from '../../util.js';
import { MIRROR_UV } from '../../shaders.js';
import { FROM, STEP, m } from './shape.js';

export const START = m(-366), END = m(FROM) - 20;                                 // where the terraces begin and end
/** Terraces from the road outwards: [width, height against the road]. The road runs on a narrow dam, and both sides stay wide and nearly flat for long: only so one sees much water from the car. */
const STEPS = { '1': [[17, -2.0], [21, -2.35], [22, -2.75], [20, -3.2], [22, -3.7], [18, -4.4], [15, -5.4], [13, -6.8], [12, -8.4], [12, -10.2], [13, -12.2], [14, -14.4], [16, -17]], '-1': [[19, -1.9], [22, -2.2], [17, -1.6], [14, -0.5], [15, 0.9], [12, 2.3], [12, 3.9], [13, 5.8]] }, RIM = 0.16;
export const HW = 6.4;
const VERGE = 5.0, waves = [[1, 0.62], [2, 0.30], [3, 0.16]];

/** Where step k of a side lies at a metre: metres from the middle of the road, and its height against the road. The edges wind like the slope they follow. */
export function edgeOf(sd, k, s) {
  const S = STEPS[sd]; let l = HW + VERGE; for (let i = 0; i < k; i++) l += S[i][0]; const u = (s - START) / STEP * Math.PI * 2, big = Math.min(1, k / 7) * (sd > 0 ? 7.5 : 5); let w = 0; for (const [n, a] of waves) w += a * Math.sin(u * n + k * 0.34 * n + (sd > 0 ? 0 : 2.1) + n); return l + w * big;
}
export const heightOf = (sd, k) => STEPS[sd][Math.max(0, Math.min(k, STEPS[sd].length - 1))][1];
export const levels = (sd) => STEPS[sd].length;
/** The wooded slope above the last terrace on the left: metres from the road, height against the road. */
const HILL = [[0, 0], [10, 3], [26, 11], [50, 23], [84, 35], [130, 44], [190, 48]];
export function hillAt(d) { for (let i = 1; i < HILL.length; i++) if (d < HILL[i][0]) { const [a, b] = [HILL[i - 1], HILL[i]]; return a[1] + (b[1] - a[1]) * (d - a[0]) / (b[0] - a[0]); } return HILL.at(-1)[1]; }

/** first: the first corner of a triangle tells its flat values, not the last (picture.js).
 *  kinds: 0 water, 1 grass of banks and dykes, 2 the slope above. aT: metre, metres from the road, kind, number of the terrace. */
export function fieldMesh(course, first = false) {
  const rows = [], n = Math.round((END - START) / 7), row = {}; let P, N, T, H, v = 0, all = 0;
  const cross = (sd, s) => { // from the road outwards: [distance, height, kind of the piece that follows, level, normal: 0 up, 1 a bank]
    const C = [[HW - 0.3, -0.12, 1, 0, 0], [HW + 1.7, -0.10, 1, 0, 1]], L = STEPS[sd].length; for (let k = -1; k < L - 1; k++) { const b = edgeOf(sd, k + 1, s), h0 = k < 0 ? -1.2 : heightOf(sd, k), h1 = heightOf(sd, k + 1), q = Math.max(k, 0); if (k < 0) C.push([b - 0.6, h1 + 0.5, 1, 0, 1], [b - 0.3, h1 + 0.2, 1, 0, 1], [b, h1, 0, 0, 0], [b + 0.5, h1, 0, 0, 0]); else if (h1 < h0) C.push([b - 0.7, h0, 1, q, -1], [b - 0.5, h0 + RIM, 1, q, 0], [b, h0 + RIM, 1, q, 1], [b + 0.3, h1, 0, k + 1, 0]); else C.push([b - 0.4, h0, 1, q, -1], [b, h1 + RIM, 1, k + 1, 0], [b + 0.5, h1 + RIM, 1, k + 1, 1], [b + 0.7, h1, 0, k + 1, 0]); }
    const e = edgeOf(sd, L, s), h = heightOf(sd, L - 1); if (sd > 0) C.push([e - 0.5, h, 1, L - 1, -1], [e, h + 0.3, 2, L, 1], [e + 30, h - 20, 2, L, 1], [e + 90, h - 60, 2, L, 1]); else { C.push([e - 0.4, h, 1, L - 1, -1]); for (const [d, up] of HILL) C.push([e + d, h + up + 0.3, 2, L, -1]); } return C;
  };
  for (let i = 0; i <= n; i++) {
    const s = START + (END - START) * i / n; course.row(s, row); const cx = Math.cos(row.th), cz = Math.sin(row.th); if (i < n) rows.push([s, 0]);
    for (const sd of [1, -1]) { const C = cross(sd, s); if (!P) { all = (n + 1) * (C.length + cross(-sd, s).length); P = new Float32Array(all * 3); N = new Float32Array(all * 3); T = new Float32Array(all * 4); H = new Float32Array(all); } for (let j = 0; j < C.length; j++) { const c = C[j], d = c[0], b = c[4] * 0.75 * sd, q = Math.hypot(b, 1); P[v * 3] = row.x + cx * d * sd; P[v * 3 + 1] = row.y + c[1]; P[v * 3 + 2] = row.z + cz * d * sd; N[v * 3] = cx * b / q; N[v * 3 + 1] = 1 / q; N[v * 3 + 2] = cz * b / q; T[v * 4] = s; T[v * 4 + 1] = d * sd; T[v * 4 + 2] = c[2]; T[v * 4 + 3] = c[3]; H[v++] = c[1]; } }
  }
  const wide = all / (n + 1), I = all > 65535 ? new Uint32Array(n * (wide - 2) * 6) : new Uint16Array(n * (wide - 2) * 6); let e = 0; const tri = (x, y, z) => { if (first) { I[e++] = z; I[e++] = x; I[e++] = y; } else { I[e++] = x; I[e++] = y; I[e++] = z; } }, right = 2 + STEPS['1'].length * 4 + 4; for (let i = 0; i < n; i++) { rows[i][1] = e; for (let j = 0; j < wide - 1; j++) { if (j === right - 1) continue; const a = i * wide + j, b = a + wide; if (j < right) { tri(a, a + 1, b); tri(a + 1, b + 1, b); } else { tri(a + 1, a, b); tri(b + 1, a + 1, b); } } }                // z, on the near side of its strip, tells the kind (flat)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 4)); g.setAttribute('aH', new THREE.BufferAttribute(H, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, rows };
}
export const FIELD_VS = /* glsl */`in vec4 aT; in float aH; out vec3 vP, vN; out vec2 vT; flat out vec2 vKd; out float vH_; void main() { vP = position; vN = normal; vT = aT.xy; vKd = aT.zw; vH_ = aH; gl_Position = lay(position, position.y); if (uMir > .5) gl_Position = vec4(2., 2., 2., 1.); }`;
/** near: GLSL with heads(). */
export const FIELD_FS = (near) => near + 'uniform sampler2D uM0; uniform vec2 uScreen;' + MIRROR_UV + /* glsl */`
in vec3 vP, vN; in vec2 vT; flat in vec2 vKd; in float vH, vH_; out vec4 o;
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN); vec2 q = vP.xz + uWrap.yz; float s = vT.x + uWrap.x, l = vT.y, k = floor(vKd.y + .5), fine = exp(-D * .035); vec4 a = texture(uNoise, q / 23.), b = texture(uNoise, q / 5.1 + .3), c = texture(uNoise, q / 1.3 + .6); int m = int(vKd.x + .5); vec3 col, G = groundAt(vT.x, clamp(l, -17., 17.)) * smoothstep(30., 12., abs(l));
  // small dykes across divide every terrace into fields; some are still dry or already green
  float len = 16. + 9. * h11(k + 3. + step(0., l) * 40.), cell = floor(168. / len), u = s / (168. / cell) + h11(k * 7.1 + 1.) + .10 * sin(l * .21 + k), id = h21(vec2(mod(floor(u), cell), k + step(0., l) * 50.)), px = fwidth(u) + 1e-4, dyke = smoothstep(.026 + px, .014, abs(fract(u - .5) - .5) + (b.r - .5) * .010) * step(vKd.x, .5); float wet = 1. - max(dyke, smoothstep(.0, .5, vKd.x));
  vec3 grass = mix(vec3(.030, .050, .016), vec3(.115, .135, .038), smoothstep(.30, .75, b.r * .6 + c.r * .4)) * (.55 + .7 * c.g); grass = mix(grass, vec3(.115, .080, .045) * (.5 + .8 * c.r), smoothstep(.56, .74, a.g * .6 + b.g * .4) * .7); if (m == 2) grass = mix(vec3(.016, .030, .014), vec3(.050, .062, .026), b.r) * (.6 + .6 * c.r);
  N = normalize(N + vec3(c.b - .5, 0., c.a - .5) * .7 * fine * (1. - wet) + vec3(b.b - .5, 0., b.a - .5) * .4 * exp(-D * .01) * (1. - wet)); float back = pow(sat(dot(-V, uSun)), 3.), up = N.y * .5 + .5;
  vec3 land = grass * (uAmb * (.35 + .65 * up) + G * .9 + uSunCol * (sat(dot(N, uSun) + .10) * .85 + back * .38 * (1. - .5 * up)) + heads(vP, N, .4)) + uSunCol * vec3(.10, .085, .030) * back * pow(1. - sat(dot(N, V)), 4.) * (.4 + .9 * c.r);                                    // blades against the light have a golden edge
  if (wet > .001) {                                                    // a still sheet of water over dark mud: it holds the sky, the clouds, the sun and the wood on the slope
    float wind = smoothstep(.52, .74, texture(uNoise, q / 61. + uTime * .010).r); vec2 r2 = (texture(uNoise, q / vec2(3.9, 2.3) + uTime * vec2(.030, .021)).ba - .5) * (.006 + .034 * wind) * exp(-D * .006) + (a.ba - .5) * .004; vec3 R = reflect(-V, normalize(vec3(r2.x, 1., r2.y))); R.y = max(abs(R.y), .004); R = normalize(R);
    vec3 sky = skyBase(R); vec4 cl = cloudAt(R); sky = mix(sky, cl.r * uCloudLit + cl.g * uCloudAmb, cl.b * .92 * smoothstep(.0, .05, R.y));
    float out_ = dot(R.xz, vec2(1., 0.)), far_ = 150. / max(out_, .001), top = vP.y + R.y * far_, wood = step(.02, out_) * smoothstep(38., 30., top + 12. + (texture(uNoise, vec2((q.y + R.z * far_) / 31., .2)).r - .5) * 16.); sky = mix(sky, hazeCol(vec3(R.x, .02, R.z), vP) * .30 + uAmb * .03, wood * .86);
    float level = exp(-max(abs(vKd.x < .5 ? vH_ + 2.1 : 9.) - .7, 0.) * 1.6); if (level > .02) { vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; sky = mix(sky, texture(uM0, mirrorBack(vP, uv) + r2 * vec2(.8, 1.6)).rgb, level * .85); }          // the terraces near the height of the road use the picture the wet road mirrors in: houses, trees, cloth fish
    float F = .05 + .95 * pow(1. - sat(V.y), 3.6), sp = max(dot(R, uSun), 0.); vec3 mud = mix(vec3(.030, .024, .018), vec3(.055, .046, .030), b.r) * (uAmb * .9 + uSunCol * .12 + G * .5);
    // rows of young rice; far away they only darken the mirror a little
    vec2 g2 = vec2(l * 3.4, (vT.x - ${glf(m(0))}) * 4.) ; vec2 gc = fract(g2) - .5; float tuft = smoothstep(.34, .10, length(gc + (h21(floor(g2)) - .5) * .3)) * exp(-D * .10), rice = step(.42, id) * (1. - step(.93, id)); float shade = rice * mix(.10 + .28 * smoothstep(.02, .18, V.y), tuft, exp(-D * .10)); 
    vec3 w = mix(mud, sky, F) + uSunCol * (pow(sp, 2600.) * 9. + pow(sp, 220.) * .55 + pow(sp, 30.) * .05) * (.5 + F); w = mix(w, (uAmb * .6 + uSunCol * (.10 + .5 * back)) * vec3(.075, .135, .030), shade * .8); if (id > .93) w = land * .9;
    col = mix(land, w, wet);
  } else col = land;
  col = haze(col, vec3(0.), vP); col = mix(col, hazeCol(normalize(vec3(-V.x, .02, -V.z)), vP), smoothstep(620., 1240., D)); o = vec4(sane(col), 1.);                                    // the morning haze swallows the end of it
}`;

/** Three rows of far mountains towards the sunrise. They travel with the camera, so they never come nearer. A flat fan of silhouettes: [angle from the last straight, share of the height]. */
export function ridgeMesh() {
  const P = [], K = [], I = [], r = rng(63), n = 150; [[3600, 280, 0.15], [5400, 520, 2.2], [7300, 840, 4.4]].forEach(([R, H, ph], j) => { const base = P.length / 3; for (let i = 0; i <= n; i++) {
    const a = (i / n * 2 - 1) * 1.45, u = a * 3.1 + ph; let h = 0.50 + 0.24 * Math.sin(u * 1.3) + 0.15 * Math.sin(u * 3.1 + 1) + 0.09 * Math.sin(u * 7.3 + 2) + 0.06 * Math.sin(u * 17 + ph) + (r() - 0.5) * 0.06; const open = Math.exp(-(((a - 0.10) / 0.24) ** 2)); h *= 1 - 0.80 * open; h = Math.max(0.03, h) * (0.55 + 0.75 * Math.min(1, Math.abs(a) / 0.9));          // low where the sun comes up
    P.push(Math.sin(a) * R, -90, Math.cos(a) * R, Math.sin(a) * R, -60 + H * h, Math.cos(a) * R); K.push(j, 0, j, 1); if (i < n) { const q = base + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I); return g;
}
/** The fan is turned so that angle 0 is the last straight, positive to the right. */
export const RIDGE_VS = /* glsl */`in vec2 aR; uniform vec4 uRidge; out vec3 vP; out vec2 vR; void main() { vR = aR; vec2 q = position.z * uRidge.xy + position.x * vec2(-uRidge.y, uRidge.x); vP = vec3(q.x, position.y, q.y) + vec3(uCam.x, uRidge.z, uCam.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); vH = 1.; }`;
export const RIDGE_FS = /* glsl */`in vec3 vP; in vec2 vR; in float vH; out vec4 o; void main() {
  vec3 d = normalize(vP - uCam); float n = texture(uNoise, vec2(atan(d.x, d.z) * 9., vR.y * .8 + vR.x * .3)).r; vec3 dark = uAmb * vec3(.10, .105, .15) * (.7 + .6 * n) + uSunCol * .012 * n, hz = hazeCol(normalize(vec3(d.x, .03, d.z)), vP); float air = (vR.x < .5 ? .50 : vR.x < 1.5 ? .70 : .85) + .22 * (1. - vR.y);
  o = vec4(sane(mix(dark, hz, clamp(air, 0., 1.))), 1.);
}`;

/** An old cedar, 34 m high, for the shader of r3's things (materials 9 needles, 10 bark). level: 0 near, 1, 2 far. */
export function cedar(level) {
  const P = [], N = [], M = [], A = [], K = [], I = [], r = rng(7 + level), put = (p, n, m, ao, k) => { const l = Math.hypot(...n) || 1; P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); M.push(m); A.push(ao); K.push(...k); return P.length / 3 - 1; };
  { const H = [[0, 1.75], [0.7, 1.15], [2.2, 0.86], [9, 0.70], [18, 0.46], [28, 0.16]], n = [9, 6, 4][level], R = level > 1 ? [H[0], H[3], H[5]] : H; const o = P.length / 3; R.forEach(([h, w], i) => { for (let j = 0; j <= n; j++) { const a = j / n * 6.2832, q = w * (i < 2 && level < 2 ? 1 + 0.16 * Math.sin(a * 4 + 1) : 1); put([Math.cos(a) * q, h, Math.sin(a) * q], [Math.cos(a), i < 1 ? 0.5 : 0.04, Math.sin(a)], 10, Math.min(1, 0.55 + h * 0.05) * (h > 9 ? 0.5 : 1), [0, h / 28]); } }); for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) { const a = o + i * (n + 1) + j; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } }
  const tiers = [13, 7, 4][level], n = [9, 7, 5][level], lo = 8.5, hi = 34.5; for (let t = 0; t < tiers; t++) {
    const f = t / tiers, h = lo + (hi - lo) * f, high = (hi - lo) / tiers * 1.75, W = 5.0 * (1 - f) ** 0.72 * Math.min(1, 0.62 + f * 3) + 0.55, turn = r() * 6, o = P.length / 3; put([0, h + high, 0], [0, 1, 0], 9, 0.85, [0.15, 1]);
    for (let j = 0; j < n * 2; j++) { const a = turn + j / (n * 2) * 6.2832, long = j % 2 ? 0.66 : 1, w = W * long * (0.86 + r() * 0.28), y = h - (j % 2 ? -0.5 : 0.9) * (0.7 + 0.6 * (1 - f)) + (r() - 0.5) * 0.7; put([Math.cos(a) * w, y, Math.sin(a) * w], [Math.cos(a) * 0.9, 0.55, Math.sin(a) * 0.9], 9, 0.45 + 0.5 * f, [j % 2 ? 0.35 : 1, 0]); } for (let j = 0; j < n * 2; j++) I.push(o, o + 1 + (j + 1) % (n * 2), o + 1 + j);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(M, 1)); g.setAttribute('aAO', new THREE.Float32BufferAttribute(A, 1)); g.setAttribute('aKey', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I); return g;
}
/** The snow cornice where the road begins again after the leap: z runs against the drive, 0 at the edge of the asphalt. For the same shader (material 18, snow). */
export function cornice(half) {
  const P = [], N = [], M = [], A = [], K = [], I = [], r = rng(5), nx = 26, C = [[-2.2, 0.03], [-0.6, 0.05], [0.5, -0.04], [1.5, -0.5], [2.1, -1.5], [2.0, -3.2], [1.2, -5.5]]; for (let i = 0; i <= nx; i++) { const x = (i / nx * 2 - 1) * half, b = 0.55 + 0.75 * r(), edge = Math.abs(x) / half; C.forEach(([z, y], j) => { const out = j > 1 ? b : 1; P.push(x, y + (j > 2 ? (r() - 0.5) * 0.35 : 0) + 0.5 * edge ** 6, -z * out); const q = [[0, 1, 0], [0, 1, 0], [0, 1, -0.3], [0, 0.6, -1], [0, 0.1, -1], [0, -0.3, -1], [0, -0.5, -1]][j], l = Math.hypot(...q); N.push(q[0], q[1] / l, q[2] / l); M.push(18); A.push(j > 4 ? 0.45 : 1); K.push(0, 0); }); }
  const w = C.length; for (let i = 0; i < nx; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(M, 1)); g.setAttribute('aAO', new THREE.Float32BufferAttribute(A, 1)); g.setAttribute('aKey', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I); return g;
}
