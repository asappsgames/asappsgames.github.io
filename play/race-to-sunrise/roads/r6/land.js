// r6, Fire mountain: the land. One function says how high the ground is anywhere; from it come a fine strip along the road and a coarse picture of the whole country.
// Black lava with glowing cracks before the crater, coloured hills behind it, then the great hot spring inside the long turn and the plain of the geysers.
import * as THREE from 'three';
import { clamp, lerp, sstep, keyed, glf } from '../../util.js';
import { AT } from './shape.js';
import { FIRE } from './glsl.js';

// ------------------------------------------------------------------ noise
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return ((hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g) * 2 - 1; };
export const fbm = (x, y, o = 4) => { let s = 0, a = 1, n = 0; for (let k = 0; k < o; k++) { s += a * noise(x, y); n += a; a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.01 + 4.7; } return s / n; };

/** height of the country by metres from the edge of the crater: on the side the road comes up, on the side it goes down */
const UP = [[-60, 84], [0, 84], [120, 80], [430, 61], [650, 36], [1000, 11], [1500, 4], [4000, 0]], DOWN = [[-60, 82], [0, 82], [70, 74], [300, 46], [560, 24], [820, 8], [1100, 3], [4000, 0]];
/** how deep under the bridge the lake lies */
export const DROP = 21;
/** metres of the scarp, how far to the right of the road's middle, how high */
export const SCARP = [150, 690, 37.5, 11.5];
/** the river of lava beside the road: metres to the side of the middle, by metre of the road; it goes under the road once */
export const RIVER = { from: -420, to: 1120, width: 9.2, side: [[-420, 25], [640, 25], [700, 23], [880, -24], [960, -34], [1120, -120]], under: [735, 845] };
/** the hot spring: straight ahead where the long turn begins (metres ahead of that place, metres to the right, radius); the road then runs along its shore */
export const SPRING = { s: 4540, ahead: 318, lat: 42, r: 146 };
/** from here on the road is a causeway through the springs: metre where the water begins, how far under the road it lies, how far it reaches to both sides */
export const SHALLOWS = { from: 5316, deep: 0.74, wide: 205 };

/** how wide the bay behind the gallery is, by metre of the road */
const BAY = [[3070, 70], [3190, 140], [3260, 165], [3380, 180], [3480, 150], [3550, 80], [3576, 10]];

/** Knows the nearest place on the road. The roads over this country add height(x, z, s, lat), heat(...), river(s) and, where there is a crater, pit(x, z). */
export class Ground {
  constructor(course) { this.course = course; this.rows = []; for (let s = course.S0; s <= 8780; s += 14) { const r = course.row(s, {}); this.rows.push([s, r.x, r.z, Math.cos(r.th), Math.sin(r.th)]); } }
  /** The nearest place on the road: s, lat, and how far away. */
  near(x, z, hint, o = this.o ||= {}) {
    let m = 1e18, b = null; for (let i = 0, L = this.rows; i < L.length; i++) { const r = L[i]; if (hint !== undefined && Math.abs(r[0] - hint) > 700) continue; const d = (r[1] - x) ** 2 + (r[2] - z) ** 2; if (d < m) { m = d; b = r; } }
    const dx = x - b[1], dz = z - b[2]; o.s = b[0] + dx * b[4] - dz * b[3]; o.lat = dx * b[3] + dz * b[4]; o.d = Math.sqrt(m); return o;
  }
}

export class Land extends Ground {
  constructor(course) {
    super(course); const c = course.row(SPRING.s, {}), at = (r, lat) => ({ x: r.x + Math.cos(r.th) * lat, z: r.z + Math.sin(r.th) * lat }), m = course.row(2955, {});
    this.A = { x: m.x, z: m.z, th: m.th, along: 238, across: 186 }; this.B = { ...at(course.row(3292, {}), -92), r: 84 }; this.C = { ...at(course.row(3474, {}), -92), r: 84 }; /* B, C: only for the light of the bay behind the gallery */ this.lake = course.y(2955) - DROP; this.spring = { x: c.x + Math.cos(c.th) * SPRING.lat + Math.sin(c.th) * SPRING.ahead, z: c.z + Math.sin(c.th) * SPRING.lat - Math.cos(c.th) * SPRING.ahead, r: SPRING.r, y: course.y(5400) - 2.2 };
    this.springs = [this.spring];
  }
  /** Metres to the edge of the crater, less than 0 inside: a round bowl that the bridge crosses, and a bay that reaches round the nose of rock with the gallery. */
  pit(x, z) {
    const { A } = this, dx = x - A.x, dz = z - A.z, u = dx * Math.sin(A.th) - dz * Math.cos(A.th), v = dx * Math.cos(A.th) + dz * Math.sin(A.th), k = Math.hypot(u / A.along, v / A.across), a = (k - 1) * lerp(A.across, A.along, Math.min(1, Math.abs(u) / (Math.hypot(u, v) + 1e-6)));
    const { s, lat } = this.near(x, z, 3390, this.p ||= {}), W = keyed(BAY, s), b = Math.max(lat + 11.4, -11.4 - W - lat, 3080 - s, s - 3576), by = s > 3186 && s < 3600 && lat > -34, m = by || (Math.abs(lat) < 34 && s > 2650) ? 1 : 1 + 43 * sstep(34, 90, Math.abs(lat)), q = clamp(0.5 + 0.5 * (b - a) / m, 0, 1);
    return lerp(b, a, q) - m * q * (1 - q) + 5 * fbm(x / 60, z / 60, 2) * (by || Math.abs(v) < 30 ? 0.1 : 1);
  }
  /** Side of the river of lava at metre s (or null) and how far x is from its middle. */
  river(s) { return s < RIVER.from || s > RIVER.to ? null : keyed(RIVER.side, s) + 2.5 * Math.sin(s / 37) * (s < 690 ? 1 : 0.2); }
  /** The scarp behind the river in the first long bend, lava pours down over it: 0..1 by metre. */
  scarp(s) { return sstep(SCARP[0], SCARP[0] + 50, s) * sstep(SCARP[1], SCARP[1] - 50, s); }
  /** Height of the ground. s, lat: the nearest place on the road. */
  height(x, z, s, lat) {
    const { course } = this, hw = course.hw(s), y = course.y(clamp(s, -404, 8780)), t = Math.abs(lat) - hw, d = this.pit(x, z), rough = fbm(x / 7, z / 7, 3), mid = fbm(x / 34, z / 34, 3), big = fbm(x / 170, z / 170, 4); if (d < -4) return this.lake - 9;
    const after = sstep(3300, 3700, s), wide = lerp(keyed(UP, d), keyed(DOWN, d), after) + course.road.y0; let h;
    if (s < 4430) { // lava: ropes, ridges where the crust was pushed together, hollows
      const ridge = 1 - Math.abs(fbm(x / 52 + 3, z / 52, 3)) * 2.2, field = wide + big * lerp(7, 16, after) + mid * 3.2 + Math.max(0, ridge) ** 3 * 4.5 * (1 - after), cut = s > 1640 && s < 2330 ? 5 : s > 3560 ? 9 : 3, soft = s < 1600 ? lerp(70, 34, sstep(700, 1500, s)) : s > 3560 ? 46 : 26;
      h = lerp(y - 0.35, field, sstep(cut, cut + soft, t)); h += rough * 0.9 * sstep(1.5, 9, t) + Math.max(0, mid) * 2.2 * sstep(4, 12, t) + Math.max(0, ridge - 0.45) * 3.4 * sstep(6, 16, t) * (1 - after); if (s > 2280 && s < 2720 && t < 90) h = t < 15 ? y - 6 : Math.max(h, y + 17 + mid * 5 + (sstep(2296, 2340, s) - 1) * 24);
      if (s > 3560 && s < 3760) h = Math.max(h, y - 0.35 + (11 - (s - 3560) * 0.052) * sstep(2.4, 13, t) + rough * sstep(2, 6, t));                     // the notch in the rim
      if (after > 0.5) { const hill = Math.max(0, fbm(x / 210 + 7, z / 210 + 2, 3) + 0.10) * 95 * sstep(26, 190, t); h += hill; }                       // hills of coloured ash
      h += 30 * Math.exp(-(((d - 34) / 40) ** 2)) * (t > 26 ? sstep(26, 60, t) : 0) * (s > 2650 && s < 3700 ? 1 : 0.4);                                // the rim
    } else { // the basin of the springs: flat, terraces of sinter down to the great spring, painted hills outside the turn
      const S = this.spring, r = Math.hypot(x - S.x, z - S.z), out = lat > 0 ? 1 : 0, hill = (Math.max(0, fbm(x / 230 + 7, z / 230 + 2, 4) + 0.30) * 135 * sstep(34, 260, t) + 7 * sstep(20, 70, t)) * (out ? sstep(5900, 5200, s) * 0.8 + 0.2 : 0.16 * sstep(60, 190, t)) * sstep(S.r + 26, S.r + 230, r), q = sstep(S.r + 86, S.r - 6, r), step = 2.6 * Math.max(0, 1 - q), terrace = S.y + 0.45 + (Math.floor(step * 2.2) + sstep(0.72, 1, (step * 2.2) % 1)) / 2.2 + 0.25 * mid;
      h = y - 0.35 + (rough * 0.35 + mid * 0.5) * sstep(3, 12, t); if (r < S.r + 90) h = lerp(h, Math.min(h, terrace), sstep(0.6, 15, t)); else h = lerp(h, Math.min(h, S.y + 5 + mid * 1.5), sstep(2, 34, t)); if (r < S.r) h = Math.min(h, S.y - 1.4 * sstep(0, 14, S.r - r)); h += hill; if (s > 5250) h = lerp(h, y - 0.55 + rough * 0.3 * sstep(4, 14, t) + mid * sstep(20, 60, t) + 14 * sstep(130, 420, t) * (0.6 + 0.8 * big), sstep(5250, 5380, s)); const g = sstep(SHALLOWS.from - 30, SHALLOWS.from + 26, s) * sstep(SHALLOWS.wide + 6, SHALLOWS.wide - 12, t); if (g > 0) h = lerp(h, y - 0.35 - 0.62 * sstep(0.9, 2.6, t) - 1.3 * sstep(5, 14, t) + rough * 0.05, g);
    }
    const rv = this.river(s); if (rv !== null && s < 1200) { const e = Math.abs(lat - rv), w = RIVER.width + 1.6 * fbm(s / 17, rv, 2); h = lerp(h, y - 0.55, sstep(w + 16, w + 4, e) * sstep(1, 5, t)); h = lerp(h, y - 4.2, sstep(w + 2.6, w - 0.6, e)); h += 0.34 * Math.exp(-(((e - w - 2.9) / 1.6) ** 2)) * (t > 1.5 ? 1 : 0) + (Math.abs(lat) > Math.abs(rv) ? 1.5 * sstep(w + 3, w + 8, e) : 0); if (lat > 30 && s > SCARP[0] && s < SCARP[1]) h += SCARP[3] * this.scarp(s) * sstep(SCARP[2] + 1, SCARP[2] + 5, lat); }
    return h;
  }
  /** How hot the ground is there (0..1), or, less than 0, how much colour of minerals it carries. */
  heat(x, z, s, lat) {
    if (s > 3420) return -clamp(sstep(3560, 3900, s) * (0.55 + 0.5 * fbm(x / 120, z / 120, 3)) + (s > 4430 ? 0.45 : 0) + 0.02, 0.02, 1); const rv = this.river(s), n = fbm(x / 60, z / 60, 3), a = rv === null ? 0 : 0.75 * Math.exp(-Math.max(0, Math.abs(lat - rv) - 8) / 16); return clamp(0.34 + 0.55 * n + a + 0.25 * sstep(1500, 2300, s), 0.03, 1);
  }
}

// ------------------------------------------------------------------ meshes
export const VS = /* glsl */`in vec4 aG; out vec3 vP, vN; out vec4 vG; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normal; vG = aG; gl_Position = lay(vP, aG.x); }`;
// aG: height of the road there (for the mirror), metre of the road, metres to the side, heat (or minus the colour)
/** spring, plain: from which metre there is a hot spring, and the pale plain of the last straight. */
const landFS = ({ spring, plain }) => FIRE + /* glsl */`
uniform vec4 uSpring;
in vec3 vP, vN; in vec4 vG; in float vH; out vec4 o;
/** Colours of a hot spring by the way from its middle (0) to its rim (1): blue, turquoise, green, yellow, orange, rust. */
vec3 bands(float r) { vec3 c = mix(vec3(.004, .055, .115), vec3(.010, .27, .30), smoothstep(.25, .72, r)); c = mix(c, vec3(.09, .38, .20), smoothstep(.70, .82, r)); c = mix(c, vec3(.72, .52, .06), smoothstep(.80, .90, r)); c = mix(c, vec3(.78, .25, .025), smoothstep(.90, 1., r)); c = mix(c, vec3(.33, .095, .035), smoothstep(1.02, 1.20, r)); return c; }
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN); vec2 w = vP.xz + uWrap.yz, wt = mat2(.8, .6, -.6, .8) * w / 47.; vec4 a = texture(uCrust, w / 8.3), b = texture(uCrust, wt), n = texture(uNoise, w / 63.), m = texture(uNoise, w / 5.1); float fine = exp(-D * .012), up = N.y; vec3 g = vec3(0.);
  if (D < 90.) { vec2 e = vec2(.006, 0.); N = normalize(N + vec3(a.r - texture(uCrust, w / 8.3 + e.xy).r, 0., a.r - texture(uCrust, w / 8.3 + e.yx).r) * 3.2 * smoothstep(90., 30., D)); } N = normalize(N + vec3(b.r - .5, 0., b.b - .5) * .35 * (1. - .5 * fine));
  float ht = max(vG.w, 0.) * uShow.x, mi = max(-vG.w, 0.), wet = 0., rough = a.r * .65 + b.r * .35; vec3 alb = mix(vec3(.012, .012, .014), vec3(.060, .057, .062), rough) * mix(.35, 1., smoothstep(0., .16, min(a.g, b.g + .1))) * (.7 + .6 * m.r); alb = mix(alb, vec3(.095, .030, .018) * (.4 + a.r), smoothstep(.56, .74, n.g) * .7);
  alb = mix(alb, vec3(.090, .086, .092) * (.5 + .7 * m.r), smoothstep(.60, .92, up + (a.r - .6) * .5) * smoothstep(.42, .66, n.r) * .55 * (1. - mi));                                       // grey ash in the hollows
  if (ht > .01) { float P = smoothstep(.40, .68, n.r * .55 + n.b * .25 + ht * .42), wide = .02 + .16 * ht, c1 = smoothstep(wide, wide * .1, a.g) * mix(1., .55, smoothstep(40., 140., D)), c2 = smoothstep(.015 + .10 * ht, .0, b.g), pulse = .82 + .18 * sin(uNow * 1.1 + n.g * 30.); g += (hot((c1 * (.42 + .40 * ht) + c2 * (.50 + .5 * ht)) * pulse) + vec3(.62, .095, .010) * (exp(-a.g * 6.) * .35 + exp(-b.g * 7.) * .5) * ht) * P; }
  if (mi > .01) {                                                                                      // ash hills in their colours: layers of rust, ochre, sulphur, rose, pale clay
    float y = vP.y * .052 + (n.r - .5) * .9 + (texture(uNoise, w / 300.).r - .5) * 1.8, t = fract(y), id = floor(y); vec3 A = h11(id * 1.3) < .5 ? vec3(.23, .075, .032) : vec3(.36, .20, .062), B = h11(id * 2.7 + .4) < .4 ? vec3(.50, .40, .11) : h11(id * 2.7 + .4) < .7 ? vec3(.33, .155, .120) : vec3(.37, .33, .26); vec3 ash = mix(mix(A, B, smoothstep(.35, .65, t)), vec3(.12, .115, .095), smoothstep(.55, .8, m.r) * .5) * (.62 + .6 * a.r) * mix(1., 1.15, up);
    float soft = smoothstep(.10, .60, mi + (n.g - .5) * .5); alb = mix(alb, ash, soft); vec2 q = w - uSpring.xy; float r = length(q) / uSpring.z, wob = (n.r - .5) * .22 + (texture(uNoise, w / 21.).r - .5) * .12, near_ = vG.y > ${glf(spring)} ? smoothstep(2.15, 1.08, r + wob * 1.4) : 0.;
    if (near_ > .01) { float ray = texture(uNoise, vec2(atan(q.y, q.x) * 1.9, r * .55)).r; vec3 mat_ = mix(vec3(.60, .50, .38), mix(vec3(.80, .30, .03), vec3(.42, .11, .03), m.r), smoothstep(.40, .56, ray * .75 + n.r * .30 - (r - 1.) * .30)); alb = mix(alb, mat_ * (.65 + .5 * a.r), near_); wet = near_ * .75; }
    if (vG.y > ${glf(plain)}) {                                                                                // the plain of the geysers: pale crust, orange threads of water, small clear pools on both sides
      float on = smoothstep(${glf(plain)}, ${glf(plain + 150)}, vG.y), s = vG.y + uWrap.x, id = floor(s / 56.), sd = sign(vG.z), h = h11(mod(id, 3.) * 7.3 + sd * 2.), lat = 21. + 17. * h, rad = 5.5 + 5. * h11(mod(id, 3.) * 3.1 + sd), rr = length(vec2((fract(s / 56.) - .3 - .4 * h) * 56., abs(vG.z) - lat)) / rad + wob * 1.3, th = smoothstep(.30, .10, abs(texture(uCrust, w / 24.).g - .02)) + smoothstep(.5, .7, texture(uNoise, w / 28.).r) * .5;
      vec3 pl = mix(vec3(.52, .45, .36), mix(vec3(.66, .27, .05), vec3(.34, .12, .045), m.r), min(th * .75, 1.)) * (.62 + .5 * a.r); alb = mix(alb, pl, on); wet = max(wet, on * .7); if (rr < 1.35) { float k = smoothstep(1.35, 1.2, rr) * on; alb = mix(alb, bands(rr), k); wet = mix(wet, 1.6, k * smoothstep(1.06, .98, rr)); if (rr < 1.03) N = normalize(mix(N, vec3((m.b - .5) * .03, 1., (m.a - .5) * .03), k)); }
    }
  }
  float hf = N.y * .5 + .5; vec3 L = uAmb * (.32 + .68 * hf) + uSunCol * sat(dot(N, uSun) * .92 + .08) * .62 + groundAt(vG.y, clamp(vG.z, -17., 17.)) * .55 * exp(-max(abs(vG.z) - 17., 0.) * .09) * step(abs(vG.z), 70.) + fire(vP, N) * 1.5, c = alb * L + g, R = reflect(-V, N); float F = pow(1. - sat(dot(N, V)), 4.);
  c += skyBase(vec3(R.x, abs(R.y), R.z)) * ((.02 + .16 * F) * (.4 + .8 * a.r) * (1. - mi * .7) + wet * (.03 + .55 * F)); if (wet > .2) { vec4 k = cloudAt(normalize(vec3(R.x, abs(R.y) + .02, R.z))); c += uCloudLit * k.r * k.r * k.b * wet * (.05 + .5 * F); }
  o = vec4(sane(haze(c, vec3(0.), vP)), uMir > .5 ? vH : 1.);
}`;
const FS = landFS({ spring: 4400, plain: 5230 }), SPRING_FS = FIRE + /* glsl */`
in vec3 vP, vN; in vec4 vG; in float vH; out vec4 o;
${FS.slice(FS.indexOf('/** Colours of a hot spring'), FS.indexOf('void main()'))}
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec2 w = vP.xz, q = w - vG.yz; float wob = (texture(uNoise, w / 63.).r - .5) * .16 + (texture(uNoise, w / 21.).r - .5) * .07, r = length(q) / vG.w + wob, t = uTime; vec4 n = texture(uNoise, w / 9. + vec2(t * .010, t * .007)), n2 = texture(uNoise, w / 3.1 - t * .013); vec3 N = normalize(vec3((n.b - .5) * .055 + (n2.b - .5) * .025, 1., (n.a - .5) * .055 + (n2.a - .5) * .025));
  vec3 R = reflect(-V, N), c = bands(r) * (vec3(dot(uAmb, vec3(.33))) * 1.5 + uSunCol * .10 + .16); c *= .82 + .3 * texture(uNoise, w / 14.).r; float F = .02 + .50 * pow(1. - sat(dot(N, V)), 5.); vec4 k = cloudAt(normalize(vec3(R.x, abs(R.y) + .02, R.z))); vec3 S = skyBase(vec3(R.x, abs(R.y), R.z)); S = mix(S, uCloudLit * k.r * k.r * 2. + uCloudAmb * k.g * .6, k.b * .9); c = mix(c, S, F * .9) + uSunCol * pow(sat(dot(R, uSun)), 900.) * 2.2;
  c = mix(c, uAmb * .55 + S * .25 + uSunCol * .03, smoothstep(.40, .80, texture(uNoise, w / 90. + vec2(t * .012, 0.)).r) * .42 * smoothstep(.98, .5, r)); o = vec4(sane(haze(c, vec3(0.), vP)), 1.);           // steam that lies on it
}`;

// the springs on both sides of the last straight. aG: height of the road, metre, metres to the side, half width of the road. Nothing in it depends on the metre alone, so the endless road fits together
const shallowFS = (begin) => FIRE + /* glsl */`
in vec3 vP, vN; in vec4 vG; in float vH; out vec4 o;
${FS.slice(FS.indexOf('/** Colours of a hot spring'), FS.indexOf('void main()'))}
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec2 w = vP.xz + uWrap.yz; vec4 n = texture(uNoise, w / 63.), n1 = texture(uNoise, w / 17.), n2 = texture(uNoise, w / 151. + .3), f = texture(uNoise, w / 5.3 + vec2(uTime * .012, uTime * .009)); float d = abs(vG.z) - vG.w - 1.6 - max(n.r - .38, 0.) * 13. - (n1.r - .5) * 2.4, isle = smoothstep(.60, .72, n2.r + (n1.r - .5) * .10), begin = smoothstep(${glf(begin - 4)}, ${glf(begin + 34)}, vG.y + (n.r - .5) * 40.);
  d = mix(-6., d, begin); float r = 1. - d / 46.; r = mix(r, .84 + .30 * smoothstep(.66, .84, n2.r) + (n1.r - .5) * .08, isle * smoothstep(20., 44., d)); float water = smoothstep(1.03, .985, r + (n1.g - .5) * .03);
  vec3 dry = mix(vec3(.60, .50, .38), mix(vec3(.82, .31, .03), vec3(.42, .11, .03), f.r), smoothstep(.40, .60, n1.r + .25 * smoothstep(-7., 0., d))) * (.66 + .5 * texture(uCrust, w / 4.1).r), c = mix(dry, bands(r), water) * (vec3(dot(uAmb, vec3(.33))) * 1.55 + uSunCol * .11 + .17);
  float vein = texture(uCrust, w / 13.).g; c *= mix(1., .80 + .30 * smoothstep(.0, .3, vein), water * smoothstep(.62, .80, r));                                                                       // threads of algae in the shallow parts
  vec3 N = normalize(vec3((f.b - .5) * .05, 1., (f.a - .5) * .05)), R = reflect(-V, N); float F = (.02 + .62 * pow(1. - sat(dot(N, V)), 5.)) * mix(.35, 1., water); vec4 k = cloudAt(normalize(vec3(R.x, abs(R.y) + .02, R.z))); vec3 S = skyBase(vec3(R.x, abs(R.y), R.z)); S = mix(S, uCloudLit * k.r * k.r * 2. + uCloudAmb * k.g * .6, k.b * .9);
  c = mix(c, S, F * .78) + uSunCol * pow(sat(dot(R, uSun)), 700.) * 1.6 * water; c = mix(c, uAmb * .5 + S * .3, smoothstep(.52, .86, texture(uNoise, w / 71. + vec2(uTime * .014, 0.)).r) * .34 * water); o = vec4(sane(haze(c, vec3(0.), vP)), uMir > .5 ? vH : 1.);                  // steam that lies on it
}`;

const geo = (P, A, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeVertexNormals(); return g; };
/** The parts the land is made of. place, tools: see more() in place.js. where: { spring, plain } metres (see landFS). */
export function landParts(place, { put, keep, material, long, uniforms }, where = { spring: 4400, plain: 5230 }) {
  const { course } = place, land = place.landscape, S = land.spring || { x: 0, z: 0, r: 1, y: 0 }, U = { ...uniforms, uSpring: { value: new THREE.Vector4(S.x, S.z, S.r, S.y) } }, mat = material(VS, landFS(where), U);
  return {
    /** The fine strip on both sides of the road. ranges: [from, to] in metres. */
    strip(ranges) {
      const cols = [0.15, 1.2, 2.6, 4.2, 6, 8, 10, 12.5, 15.5, 19, 23, 28, 35, 45, 60, 82], m = cols.length, P = [], A = [], I = [], rows = [], o = {};
      for (const [a, b] of ranges) for (const sd of [1, -1]) {
        const step = a > 0 ? 6 : 5, n = Math.round((b - a) / step), base = P.length / 3;
        for (let i = 0; i <= n; i++) {
          const s = a + (b - a) * i / n, r = course.row(s, o), kap = r.kap * sd, cs = Math.cos(r.th), sn = Math.sin(r.th), edge = course.edge(s, sd), lim = kap > 1e-4 ? 0.82 / kap : 1e9;
          for (const c of cols) { const lat = sd * Math.min(edge + c, Math.max(lim, edge + 0.2)), x = r.x + cs * lat, z = r.z + sn * lat; let h = land.height(x, z, s, lat); if (c < 1.3) h = Math.min(h, r.y - 0.25); P.push(x, h, z); A.push(r.y, s, lat, land.heat(x, z, s, lat)); }
          if (i < n) { rows.push([s, I.length]); for (let j = 0; j < m - 1; j++) { const q = base + i * m + j; if (sd > 0) I.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); else I.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); } }
        }
      }
      const parts = rows.map((r, i) => ({ s: r[0], from: r[1], to: i + 1 < rows.length ? rows[i + 1][1] : I.length })).sort((x, y) => x.s - y.s), J = [], out = []; for (const p of parts) { out.push([p.s, J.length]); for (let k = p.from; k < p.to; k++) J.push(I[k]); }
      const g = geo(P, A, J); long({ g, rows: out }, 640); place.ground3d = put(g, mat, 3, false);
    },
    /** The whole country, coarse. lower(h, x, z, s, lat, t): puts it under the strip and under everything else that is finer. from, to: metres of the road it must hold. */
    country(lower, from = -1e9, to = 6400) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const r of land.rows) if (r[0] < to && r[0] > from) { x0 = Math.min(x0, r[1]); x1 = Math.max(x1, r[1]); z0 = Math.min(z0, r[2]); z1 = Math.max(z1, r[2]); } x0 -= 620; x1 += 620; z0 -= 620; z1 += 620;
      const S = 27, nx = Math.ceil((x1 - x0) / S) + 1, nz = Math.ceil((z1 - z0) / S) + 1, P = [], A = [], I = [], H = new Float32Array(nx * nz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const x = x0 + i * S, z = z0 + j * S, q = land.near(x, z), { s, lat } = q, k = j * nx + i, inside = sstep(0, 7, Math.min(i, nx - 1 - i, j, nz - 1 - j)), t = Math.abs(lat) - course.hw(s), h = lerp(-6, lower(land.height(x, z, s, lat), x, z, s, lat, t), inside); H[k] = h; P.push(x, h, z); A.push(course.y(clamp(s, -404, 8780)), s, lat, land.heat(x, z, s, lat));
      }
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if (Math.max(H[a], H[b], H[c], H[d]) < -1.5) continue; I.push(a, c, b, b, c, d); }
      place.country = put(keep(geo(P, A, I)), mat, 3.2, false);
    },
    /** The water of round springs: discs with their middle and radius at every corner. */
    springs(list) {
      const P = [], A = [], I = [], n = 72; for (const q of list) { const o = P.length / 3; P.push(q.x, q.y, q.z); A.push(q.y, q.x, q.z, q.r); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; P.push(q.x + Math.cos(a) * q.r * 1.12, q.y, q.z + Math.sin(a) * q.r * 1.12); A.push(q.y, q.x, q.z, q.r); I.push(o, o + 1 + (i + 1) % n, o + 1 + i); } }
      place.pool = put(keep(geo(P, A, I)), material(VS, SPRING_FS, U), 3.4, false); place.pool.visible = false;
    },
    /** The water on both sides of the last straight, from this metre on. */
    shallows(from) {
      const P = [], A = [], I = [], rows = [], o = {}, C = [1.1, 4, 10, 24, 60, SHALLOWS.wide], a = from - 12, n = Math.round((8780 - a) / 12); for (let i = 0; i <= n; i++) {
        const s = a + (8780 - a) * i / n, q = course.row(s, o), cs = Math.cos(q.th), sn = Math.sin(q.th), b = i * C.length * 2; for (const sd of [-1, 1]) for (const c of C) { const lat = sd * (q.hw + c); P.push(q.x + cs * lat, q.y - SHALLOWS.deep, q.z + sn * lat); A.push(q.y, s, lat, q.hw); }
        if (i < n) { rows.push([s, I.length]); for (const e of [0, 1]) for (let j = 0; j < C.length - 1; j++) { const k = b + e * C.length + j, m = k + C.length * 2; if (e) I.push(k, k + 1, m, k + 1, m + 1, m); else I.push(k, m, k + 1, k + 1, m, m + 1); } }
      }
      const g = geo(P, A, I); long({ g, rows }, 1500); place.shallows = put(g, material(VS, shallowFS(from), U), 3.5, false);
    },
  };
}
/** The land of r6. */
export function buildLand(place, tools) {
  const { course } = place, land = place.landscape, make = landParts(place, tools); make.strip([[-416, 2316], [3560, 8780]]);
  make.country((h, x, z, s, lat, t) => { // a little lower than the strip where the strip lies
    const d = land.pit(x, z), tube = s > 2300 && s < 3580; if (!tube && t < 86) h -= lerp(3.4, 0.4, sstep(22, 86, t)) + (t < 24 ? 5 * sstep(24, 10, t) : 0); if (d > -4 && d < 46) h -= 9 * sstep(46, 24, d);
    if (s > 4400) for (const q of land.springs) if (Math.hypot(x - q.x, z - q.z) < q.r + 24) h = Math.min(h - 2, q.y - 2.5); if (s > SHALLOWS.from - 20 && t < SHALLOWS.wide + 14) h = Math.min(h, course.y(clamp(s, 0, 8780)) - 3); return h;
  });
  make.springs(land.springs); make.shallows(SHALLOWS.from);
}
export { glf };
