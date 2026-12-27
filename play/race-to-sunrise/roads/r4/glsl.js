// r4, Storm coast: the GLSL this road puts into the shared shaders (see place.js): light of the storm, wet basalt, planks, foam on the road, the rainbow.
// STORM comes first in each of them: the lighthouse beam and the lightning are real lights with a place, every material asks them.
import { glf } from '../../util.js';
import { AT } from './shape.js';

export const WAVES = 6;
export const STORM = /* glsl */`
uniform vec4 uStrike, uHouse, uBreak[${WAVES}]; uniform vec3 uShow; uniform float uWarn[${WAVES}];      // uStrike: x, z of the lightning, strength, seed. uHouse: x, z of the lighthouse, angle of its beam, strength. uBreak: metre, half length, reach across, seconds since the strike. uShow: rainbow, storm, tide
/** How much of the lighthouse beam falls on a point: four beams, a quarter turn apart. */
float beamAt(vec3 p) { vec2 d = p.xz + uWrap.yz - uHouse.xy, u = vec2(cos(uHouse.z), sin(uHouse.z)); float r = length(d), q = min(abs(d.x * u.y - d.y * u.x), abs(dot(d, u))), w = 4. + r * .058; return smoothstep(w, w * .15, q) * exp(-r * .0007) * uHouse.w; }
/** Light of the sky on foam and spray: paler than on anything else, so white water shows even in the dark. */
vec3 pale() { return mix(uAmb, vec3(dot(uAmb, vec3(.34, .42, .24))), .62) * 2.5; }
/** Light of lightning and lighthouse on a surface. */
vec3 storm(vec3 p, vec3 N) {
  vec3 c = vec3(0.); if (uStrike.z > .01) { vec3 L = normalize(vec3(uStrike.x - p.x - uWrap.y, 420., uStrike.y - p.z - uWrap.z)); float nl = sat(dot(N, L)); c += vec3(.70, .82, 1.22) * uStrike.z * (nl * (1.6 + 2.8 * nl) + .10 + .12 * sat(N.y)); }
  if (uHouse.w > .01) { vec3 L = normalize(vec3(uHouse.x - p.x - uWrap.y, 60. - p.y, uHouse.y - p.z - uWrap.z)); c += vec3(1.30, 1.05, .66) * beamAt(p) * (.35 + 1.5 * sat(dot(N, L))); } return c;
}
`;

/** Own surface of the road: waves that run over it, planks of the bridge, sand of the tidal flats. */
export const SURFACE = STORM + /* glsl */`
void surface(vec2 q, float s, float l, float hw, float D, vec4 n0, vec4 n1, vec4 n2, vec4 n3, inout vec3 alb, inout float pud, inout float mk, inout vec2 g) {
  float fade = exp(-D * .012);
  if (s > ${glf(AT.bridge + 12)} && s < ${glf(AT.bridgeEnd - 6)}) {                                     // planks, laid across; wide dark gaps, every plank its own grey
    float a = s / .42, id = floor(a), f = fract(a), h = h11(id * .713), gap = smoothstep(.10, .03, min(f, 1. - f)) * exp(-D * .05), grain = texture(uNoise, vec2(l * .11 + h * 7., a * .9)).r, nail = smoothstep(.10, .05, length(vec2(abs(abs(l) - hw * .55) - .1, (f - .5) * .42))) * exp(-D * .12);
    vec3 wood = mix(vec3(.050, .036, .026), vec3(.105, .080, .060), h * .55 + grain * .6); alb = mix(wood, vec3(.32, .30, .27), mk * .55) * (1. - .85 * gap) * (1. - .5 * nail); pud = pud * .35 * (1. - gap) + .12 * h; g = g * .5 + vec2(h - .5, (f - .5) * .5) * .12 * exp(-D * .03); mk *= .4;
  }
  float foam = 0.; for (int i = 0; i < ${WAVES}; i++) {                                                   // what a wave leaves on the road
    vec4 b = uBreak[i]; float ds = abs(s - b.x) / b.y; if (ds > 1.5) continue; float t = b.w; if (t < 0. && t > -1.6) t += 6.4;
    float edge = mix(-hw - 7., b.z + .6, smoothstep(.0, .42, t)) - max(t - 1.5, 0.) * 3.1, wob = (n1.r - .5) * 2.4 + (n2.r - .5) * 3., k = smoothstep(edge + .7, edge - .9, l + wob) * smoothstep(1.35, .75, ds + (n2.g - .5) * .5), old = clamp((t - .3) * .30, 0., 1.), web = 1. - texture(uNoise, vec2(s + .5 * n1.r, l * .62 + t * .55) / 13.).g, body = texture(uNoise, vec2(s / 7.5, l / 15. + t * .07)).r * .6 + n2.r * .4, lace = max(smoothstep(.34 + .42 * old, .60 + .42 * old, body + .12 * n1.r), smoothstep(.40 + .22 * old, .78, web) * smoothstep(.22 + .35 * old, .55 + .35 * old, body) * .85) * (.72 + .5 * n0.r), rim = smoothstep(1.3, .0, abs(l + wob - edge)) * step(.02, t) * smoothstep(1.35, .8, ds);
    float on = t > -.01 ? smoothstep(4.6, 2.6, t) : 0.; foam = max(foam, max(k * lace, rim * .8) * on); pud = max(pud, k * on * .95); g += vec2(n1.b - .5, n1.a - .5) * k * on * 1.3;
  }
  alb = mix(alb, vec3(.60, .70, .78) * mix(1., .75, uDawn), foam * .92); pud *= 1. - foam * .75; mk *= 1. - foam;
  if (uShow.z > .01) {                                                                                 // wind has blown wet sand over the tidal road
    float sand = smoothstep(.46, .66, n3.r * .55 + n2.r * .30 + smoothstep(hw - 3.4, hw - .1, abs(l)) * .34 + (n0.r - .5) * .12) * uShow.z; alb = mix(alb, vec3(.135, .095, .064) * (.75 + .5 * n0.r), sand * .85); mk *= 1. - sand * .8; pud = max(pud * (1. - sand * .4), smoothstep(.50, .66, n3.r * .7 + n2.r * .3) * .8 * uShow.z); g += (n1.ba - .5) * .4 * sand;
  }
  float edgeDirt = smoothstep(hw - 1.1, hw, abs(l) + (n1.r - .5) * .9); alb = mix(alb, vec3(.030, .027, .022) * (.6 + .9 * n0.r), edgeDirt * .7); mk *= 1. - edgeDirt * .4;
  float eye = smoothstep(.10, .05, length(vec2(abs(l) - hw + .95, (fract(s / 9.) - .5) * 9.))); alb += eye * (l > 0. ? vec3(4., 1.5, .3) : vec3(3., 3.3, 3.8)) * exp(-D * .004) * smoothstep(3., 15., D) * (1. - .8 * uDawn);                                // glass studs along both edges
  float b = beamAt(vP); alb *= 1. + b * (9. + 7. * fade) + uStrike.z * 2.2; g *= 1. - .3 * b;
}
`;

/** Walls and kerbs of this road. 20 stone wall, 21 arrow boards, 22 cut rock, 23 concrete of the gallery, 24 turf, 25 timber, 26 cobbles, 27 stones of the tidal road, 28 lamps on the wall before a wave. */
export const SIDE = STORM + /* glsl */`
void sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g) {
  float near = exp(-D * .02), wet = .5;
  if (m == 20) {                                                                                       // rough blocks, moss in the joints; every few metres one is painted white
    float row = floor(v / .36), a = s / .82 + .5 * mod(row, 2.) + h11(row) * .3, id = floor(a); vec2 f = abs(vec2(fract(a), fract(v / .36)) - .5); float j = smoothstep(.5, .43, f.x) * smoothstep(.5, .36, f.y), tone = h21(vec2(id, row)), pale = step(fract(s / 9.6), .115) * step(.12, v);
    alb = mix(vec3(.052, .055, .062), vec3(.115, .112, .108), tone) * (.6 + .7 * n.r) * mix(.35, 1., mix(.8, j, near)); alb = mix(alb, vec3(.05, .075, .028) * (.6 + .8 * n.r), smoothstep(.52, .74, n2.r + .35 * sat(N.y) - .25 * j) * .8); alb = mix(alb, vec3(.62, .63, .60) * (.75 + .4 * n.r), pale * smoothstep(.25, .4, n.r + .15)); wet = .8;
  } else if (m == 21) {                                                                                // arrows outside a bend: pale paint on black boards, lit by small lamps from below
    float a = abs(fract(s / 3.2 - abs(h - 1.62) * .62) - .5), y = abs(h - 1.62), k = smoothstep(.17, .20, a) * step(y, .37); alb = mix(vec3(.02), vec3(.7, .5, .2), k); g = vec3(1.9, .92, .20) * k * (.55 + .75 * smoothstep(.4, -.4, h - 1.62)) * mix(1.15, .35, uDawn) + vec3(1.2, .5, .1) * .02; wet = .3;
  } else if (m == 22) {                                                                                // columns of basalt behind and below
    float a = s / 1.7 + h11(floor(h / 6.)) * .3, f = abs(fract(a) - .5), id = floor(a), t = h11(id * 1.7); alb = mix(vec3(.022, .025, .033), vec3(.048, .051, .060), t) * (.6 + .7 * n.r) * mix(.4, 1., smoothstep(.5, .38, f)); alb *= mix(.55, 1., smoothstep(.02, .07, abs(fract(h / 2.7 + t * 3.) - .5) + .02)); wet = 1.2;
  } else if (m == 23) { float st = texture(uNoise, vec2(s / 1.9, h / 14.)).r; alb = vec3(.135, .130, .120) * (.55 + .5 * n2.r) * (.75 + .4 * n.r) * mix(1., .45, smoothstep(.45, .75, st) * smoothstep(0., 2., h)); wet = .7; }
  else if (m == 24) { alb = mix(vec3(.022, .036, .012), vec3(.070, .088, .026), n.r * .7 + n2.r * .4) * (.6 + .6 * n2.g); wet = .15; }
  else if (m == 26) { vec2 q = vec2(s, v) / vec2(.34, .27); q.x += .5 * mod(floor(q.y), 2.); vec2 e = fract(q) - .5; float d = length(e * vec2(1., 1.1)), t = h21(floor(q)); alb = mix(vec3(.050, .050, .054), vec3(.105, .098, .090), t) * mix(mix(.75, .30, near), 1., smoothstep(.52, .34, d)) * (.75 + .4 * n.r); N = normalize(N + vec3(e.x, 0., e.y) * .7 * near); wet = 1.6; }                     // cobbles
  else if (m == 28) { float on = 0.; for (int i = 0; i < 6; i++) if (abs(s - uBreak[i].x) < uBreak[i].y + 26.) on = uWarn[i]; float a = fract(s / 3.2), run = smoothstep(.55, 1., .5 + .5 * sin(s * .42 - uTime * 11.)); g = vec3(7., 1.05, .16) * smoothstep(.10, .06, abs(a - .5)) * (.05 + on * (.25 + 1.5 * run)); alb = vec3(.02); wet = .2; }          // red lamps along the wall: they run while a wave is coming
  else if (m == 25) { float a = s / 2.6, id = floor(a), gr = texture(uNoise, vec2(s * .10, v * 1.7 + h11(id))).r; alb = vec3(.095, .068, .046) * (.55 + .8 * gr) * mix(.35, 1., smoothstep(.0, .03, abs(fract(a) - .5) * -1. + .5)); wet = .5; }
  else { float a = s / 1.5, id = floor(a); vec2 f = abs(vec2(fract(a), fract(v / .5)) - .5); alb = mix(vec3(.11, .085, .064), vec3(.20, .165, .125), h21(vec2(id, floor(v / .5)))) * (.7 + .5 * n.r) * mix(.45, 1., smoothstep(.5, .44, f.x)); alb = mix(alb, vec3(.03, .045, .02), smoothstep(.5, .75, n2.r) * .7); wet = .8; }
  vec3 R = reflect(-V, N); float F = pow(1. - sat(dot(N, V)), 4.); g += alb * storm(vP, N) * 1.2 + (skyBase(vec3(R.x, abs(R.y), R.z)) + vec3(.5, .62, 1.) * uStrike.z) * (.02 + .30 * F) * wet * (.35 + .65 * n.g);
}
`;

/** Own materials of the things in storm.bin; the list stands in dev/race-to-sunrise/r4/make_storm.py. */
export const PROP = STORM + /* glsl */`
void propMore(int m, vec2 k, vec2 f, vec3 V, vec3 N, float D, float seed, float wake, float nz, inout vec3 alb, inout vec3 g, inout float gloss) {
  float up = sat(N.y), near = exp(-D * .012); bool lamp = false;
  if (m == 50) {                                                                                       // basalt: blue-black, wet, cracks across, moss and orange lichen on the heads
    float t = k.x * .5 + .5, st = texture(uNoise, vec2(f.x * .31 + k.x * 3., f.y * .035)).r, cr = smoothstep(.0, .035, abs(fract(f.y / 2.9 + k.x * 5.) - .5)), n2 = texture(uNoise, vP.xz * .21).r;
    alb = mix(vec3(.026, .030, .041), vec3(.066, .069, .080), t * .75 + nz * .3) * mix(1., .62, smoothstep(.42, .70, st)) * mix(1., mix(.45, 1., cr), near); alb = mix(alb, vec3(.105, .062, .034), smoothstep(.62, .82, texture(uNoise, f * vec2(.07, .045) + k.x).r) * .38);
    float gr = smoothstep(.25, .8, up) * smoothstep(-.35, .75, k.y + (n2 - .5) * 1.2); alb = mix(alb, mix(vec3(.030, .052, .014), vec3(.085, .105, .026), nz), gr * .9); alb = mix(alb, vec3(.34, .19, .035), smoothstep(.70, .76, texture(uNoise, vP.xz * .45 + f.y * .2).g * .6 + nz * .3) * (1. - gr) * smoothstep(-.9, .3, k.y) * .55);
    vec4 fine = texture(uNoise, vec2(f.x * .83 + k.x * 7., f.y * .47)); alb *= mix(1., (.55 + .75 * fine.r) * mix(1., .55, smoothstep(.62, .86, fine.g)), near); vec3 lampL = groundAt(vR.x, clamp(vR.y, -15., 15.)) * exp(-max(vR.z, 0.) / 9.) * vR.w;
    float run = smoothstep(.66, .92, texture(uNoise, vec2(f.x * 1.1 + k.x * 3., f.y * .085 + uTime * .32)).r) * (1. - up) * near * uShow.y; g += (lampL * .20 + uAmb * .22 + storm(vP, N) * .10) * run * vA;                                                // rain runs down the stone
    float sea = smoothstep(2.6, .3, vP.y + (nz - .5) * 1.4); alb = mix(alb, vec3(.012, .017, .018), sea * .8); gloss = mix(1.25, .15, gr) + sea;
  }
  else if (m == 51) { vec2 q = f / vec2(.62, .34); q.x += .5 * mod(floor(q.y), 2.) + h11(floor(q.y)) * .4; vec2 e = abs(fract(q) - .5); float j = smoothstep(.5, .40, e.x) * smoothstep(.5, .34, e.y), t = h21(floor(q)), wear = smoothstep(.50, .70, texture(uNoise, f * .17 + seed).r + .22 * smoothstep(1.2, .0, vP.y - 3.6)); alb = mix(vec3(.40, .39, .36) * (.82 + .18 * j), mix(vec3(.10, .10, .105), vec3(.19, .18, .165), t) * mix(.5, 1., j), wear * .85) * (.75 + .4 * nz) * (1. + .5 * near * (t - .5) * .3); gloss = .45; }
  else if (m == 52) { vec2 q = vec2(k.x * 12. + .5 * mod(floor((k.y * .5 + .5) * 7.), 2.), k.y); float t = h21(vec2(floor(q.x), floor((k.y * .5 + .5) * 7.))); alb = mix(vec3(.026, .030, .040), vec3(.062, .066, .080), t) * mix(.45, 1., smoothstep(.0, .08, fract(q.x)) * .7 + .3); alb = mix(alb, vec3(.055, .070, .022), smoothstep(.56, .74, texture(uNoise, vP.xz * .22 + f.y * .1).r) * .75); gloss = 1.1; }
  else if (m == 53) {                                                                                  // warm small windows, a curtain on each side, somebody left the lamp on
    vec2 q = k * .5 + .5; float h = h21(floor(vP.xz * .7) + seed * 17.), on = step(.16, h), cur = smoothstep(.27, .20, min(q.x, 1. - q.x) + .05 * sin(q.y * 9. + h * 9.)), lampy = exp(-dot(vec2(q.x - .3 - .4 * h, q.y - .62) * vec2(1.6, 1.), vec2(q.x - .3 - .4 * h, q.y - .62)) * 14.);
    vec3 warm = mix(vec3(1.9, .86, .27), vec3(1.6, .98, .52), fract(h * 7.)); g = warm * on * wake * (.34 + .5 * q.y + 2.0 * lampy) * mix(1., .55, cur) * (.93 + .07 * sin(uTime * 3. + h * 40.)) * mix(1., .35, uDawn); vec3 R = reflect(-V, N); g += (skyBase(vec3(R.x, abs(R.y), R.z)) + vec3(.5, .6, 1.) * uStrike.z) * (.05 + .7 * pow(1. - sat(dot(N, V)), 5.)); alb = vec3(.02); lamp = true;
  }
  else if (m == 54) { alb = k.x > .52 ? vec3(.62, .62, .58) : k.x > -.35 ? vC * .42 + .015 : vec3(.17, .035, .022); alb *= (.7 + .5 * nz) * mix(1., .55, smoothstep(.55, .8, texture(uNoise, f * vec2(.6, .12) + seed).r)); gloss = 1.; }
  else if (m == 55) {                                                                                  // the lighthouse: dressed stone, two coral bands
    float h = k.y * .5 + .5, a = atan(N.z, N.x) * 5.6 + .5 * mod(floor(h * 40.), 2.); vec2 e = abs(vec2(fract(a), fract(h * 40.)) - .5); float j = smoothstep(.5, .45, e.x) * smoothstep(.5, .40, e.y), t = h21(vec2(floor(a), floor(h * 40.))), band = step(.30, h) * step(h, .485) + step(.725, h) * step(h, .86);
    alb = mix(vec3(.62, .56, .45), vec3(.56, .115, .070), band) * (.80 + .26 * t) * mix(.62, 1., mix(.85, j, exp(-D * .006))) * (.82 + .3 * nz); alb *= mix(1., .62, smoothstep(.5, .8, texture(uNoise, vec2(a * .13, h * 1.3)).r)); gloss = .5;
  }
  else if (m == 56) { vec2 u = vec2(cos(uHouse.z), sin(uHouse.z)), d = normalize(vec2(uCam.x - vP.x, uCam.z - vP.z)); float hit = max(abs(dot(d, u)), abs(d.x * u.y - d.y * u.x)), rings = .6 + .4 * sin(f.y * 9.); g = vec3(1., .80, .46) * (2.6 * rings + 90. * pow(hit, 900.) + 16. * pow(hit, 60.)) * uHouse.w; alb = vec3(.4, .36, .28); lamp = true; }
  else if (m == 57) { int i = int(seed * ${glf(WAVES)}); float w = 0.; for (int j = 0; j < ${WAVES}; j++) if (j == i) w = uWarn[j]; float on = step(.5, fract(uTime * 1.9 + (k.x > 0. ? .5 : 0.))); g = vec3(6., .62, .10) * (w * on * 1.9 + .035); alb = vec3(.05, .02, .01); lamp = true; }
  else if (m == 58) { vec2 e = abs(fract(vec2(f.x + f.y, f.x - f.y) * 5.) - .5); alb = vec3(.23, .165, .095) * (.45 + .8 * nz) * mix(.35, 1., smoothstep(.34, .46, max(e.x, e.y))); gloss = .1; }
  else if (m == 59) {                                                                                  // three waves in a triangle
    vec2 q = k * vec2(.62, .60) + vec2(0., .10); float tri = max(abs(q.x) * .866 + q.y * .5, -q.y) - .30, w = 1.; for (int i = 0; i < 3; i++) { float y = q.y + .20 - float(i) * .15; w = min(w, abs(y - .035 * sin(q.x * 26. + float(i) * 1.2)) + smoothstep(.30 - float(i) * .085, .33 - float(i) * .085, abs(q.x))); }
    float ed = smoothstep(.012, -.012, tri), inn = smoothstep(.012, -.012, tri + .055), ink = smoothstep(.030, .018, w) * inn; vec3 c = mix(vec3(.02), vec3(.95, .62, .08), inn) * (1. - ink * .97); alb = c * ed; g = c * ed * .55 * mix(1., .4, uDawn);
  }
  else if (m == 60) { float gr = texture(uNoise, vec2(f.x * .9 + seed, f.y * .9) * vec2(1., .22) + k.x).r; alb = mix(vec3(.040, .029, .021), vec3(.115, .082, .055), gr) * (.7 + .5 * nz); gloss = .7; }
  else if (m == 61) { float t = k.y * .5 + .5, n2 = texture(uNoise, vP.xz * .06).r; alb = mix(vec3(.012, .022, .006), mix(vec3(.075, .105, .026), vec3(.155, .135, .045), smoothstep(.45, .75, n2)), t) * (.7 + .6 * nz); gloss = .12; g += alb * uSunCol * (pow(sat(dot(-V, uSun)), 3.) * .5 + .24) * t * vA; }
  else if (m == 62) { alb = vC * .5 * (.7 + .4 * nz); gloss = .05; }
  else if (m == 63) { vec2 q = f / vec2(1.55, .78); q.x += .5 * mod(floor(q.y), 2.); vec2 e = abs(fract(q) - .5); float j = smoothstep(.5, .46, e.x) * smoothstep(.5, .43, e.y), t = h21(floor(q) + floor(N.xz * 2.) * 7.); alb = mix(vec3(.20, .145, .090), vec3(.33, .245, .150), t) * mix(.42, 1., mix(.82, j, exp(-D * .008))) * (.72 + .5 * nz); alb = mix(alb, vec3(.07, .075, .06), smoothstep(.52, .78, texture(uNoise, vec2(f.x * .3, f.y * .05) + seed).r) * .6); gloss = .55; }
  else if (m == 64) { float gr = texture(uNoise, vec2(vP.x + vP.z, f.y) * vec2(.8, .12) + seed).r; alb = mix(vec3(.060, .048, .040), vec3(.175, .145, .120), gr) * (.6 + .6 * nz); float low = smoothstep(3.6, 1.1, vP.y + (nz - .5) * 2.); alb = mix(alb, vec3(.018, .034, .012) * (.6 + nz), low * .85); gloss = .5 + low; }
  else if (m == 65) { alb = vec3(.62, .58, .51) * (.65 + .55 * nz); gloss = .05; g += alb * uSunCol * pow(1. - sat(dot(N, V)), 2.) * .10; }
  else if (m == 66) { alb = vec3(.018, .015, .016); gloss = .5; }
  else if (m == 67) { alb = mix(vec3(.075, .190, .150), vec3(.15, .30, .245), nz) * (.75 + .4 * texture(uNoise, f * vec2(.7, .1)).r); gloss = 1.; }
  else if (m == 68) { alb = vec3(.36, .21, .06); gloss = 3.; }
  else if (m == 69) { float st = texture(uNoise, vec2((vP.x + vP.z) * .31, f.y * .05)).r, bd = smoothstep(.0, .05, abs(fract(f.y / .62) - .5) * -1. + .5); alb = vec3(.150, .142, .128) * (.55 + .55 * nz) * mix(1., .42, smoothstep(.45, .74, st)) * mix(.75, 1., bd); alb = mix(alb, vec3(.03, .05, .018), smoothstep(.6, .8, st * .5 + nz * .55) * .7 * smoothstep(.2, .6, up + .3)); gloss = .8; }
  else if (m == 70) { alb = (k.x < -.5 ? vec3(.62, .10, .05) : k.x < .5 ? vec3(.62, .58, .50) : vec3(.06, .28, .30)) * (.8 + .3 * nz); g += alb * uSunCol * .22 * sat(dot(-V, uSun)); gloss = .05; }
  if (!lamp) g += alb * storm(vP, N) * vA * 1.15 + vec3(.55, .68, 1.05) * uStrike.z * gloss * .05 * pow(1. - sat(dot(N, V)), 3.) * vA;
}
`;

/** Own sky: a storm deck with rain hanging from it, lightning, and later the rainbow opposite the sun. */
export const SKY = STORM + /* glsl */`
vec3 skyMore(vec3 d, vec3 c, float cover) {
  float az = atan(d.x, -d.z), e = d.y;
  if (uShow.y > .01) { float a = texture(uNoise, vec2(az * 1.90986 + .004 * uTime, e * .22 + uTime * .010)).r, b = texture(uNoise, vec2(az * .477465 + 3.1, .4)).r; float veil = smoothstep(.40, .70, b * .75 + a * .30) * smoothstep(.30, .04, e) * smoothstep(-.01, .02, e); c *= 1. - .45 * veil * uShow.y; }                       // rain that hangs from the clouds
  if (uShow.y > .01 && e > .012) {                                                                     // scraps of low cloud that the wind drives along under the deck, and the pale rifts between them
    vec2 p = d.xz / (e + .10) * .115 + vec2(-.0125, .0042) * uTime; float w = texture(uNoise, p * 1.7 + .3).r - .5, a = texture(uNoise, p + w * .10).r * .62 + texture(uNoise, p * 2.9 + w * .2 + .6).r * .38, low = smoothstep(.012, .09, e) * smoothstep(.86, .40, e), scrap = smoothstep(.50, .68, a) * low, rift = smoothstep(.40, .24, a) * low * smoothstep(.02, .30, e);
    c += (uCloudLit * .055 + uSkySun * .050 * smoothstep(-.6, 1., dot(normalize(d.xz), uSunXZ))) * rift * uShow.y; c = mix(c, c * .22 + vec3(.0025, .0040, .0065) + vec3(.30, .38, .62) * uStrike.z * .16, scrap * .86 * uShow.y);
  }
  if (uStrike.z > .01) {
    vec2 to = normalize(vec2(uStrike.x - uCam.x - uWrap.y, uStrike.y - uCam.z - uWrap.z)); float a0 = atan(to.x, -to.y), da = az - a0; da -= 6.2831853 * floor(da / 6.2831853 + .5); float s = uStrike.w, k = uStrike.z;
    c += vec3(.55, .66, 1.12) * k * exp(-da * da * 2.6) * (.07 + cover * .62 * smoothstep(-.02, .30, e) * (.30 + .9 * smoothstep(.20, .85, texture(uNoise, vec2(az * .477465, e * 1.2 + s)).r))) * 1.25;
  }
  if (uShow.x > .01) {                                                                                 // the rainbow: red outside, a pale inside, a faint second one with its colours turned round
    vec3 a = normalize(vec3(-uSunXZ.x, -.06, -uSunXZ.y)); float g = acos(clamp(dot(d, a), -1., 1.)), t = (g - .505) / .052, u = (g - .665) / .075; vec3 bow = sat(1.35 - 1.9 * abs(vec3(t) - vec3(.86, .52, .20))) * vec3(1.15, .95, 1.10); bow += vec3(.35, 0., .45) * sat(1. - 3. * abs(t - .02)); bow *= smoothstep(-.12, .12, t) * smoothstep(1.35, .95, t);
    vec3 bow2 = sat(1.3 - 1.9 * abs(vec3(u) - vec3(.15, .5, .85))) * smoothstep(-.1, .2, u) * smoothstep(1.2, .8, u); float low = smoothstep(-.01, .05, d.y), patchy = .72 + .5 * texture(uNoise, vec2(az * .477465, d.y * .8)).r;
    c += (bow * .50 + bow2 * .09 + vec3(.75, .70, .72) * .11 * smoothstep(.505, .30, g)) * uShow.x * low * patchy * vec3(1., .96, .92);
  }
  return c;
}
`;
