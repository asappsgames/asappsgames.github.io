// r6, Fire mountain: the GLSL this road puts into the shared shaders (see place.js): glow of lava, cooling crust, the bridge that breaks open under the wheels, rock lit from below, the night over the mountain.
// FIRE comes first in each of them: lava is the lamp of this road, every material asks it.
import { glf } from '../../util.js';
import { AT } from './shape.js';
import { BOMBS } from './live.js';

export const FIRE = /* glsl */`
uniform sampler2D uCrust; uniform vec4 uHill, uPitA, uPitB, uPitC, uBomb[${BOMBS.length}], uBombR[${BOMBS.length}]; uniform vec3 uShow; uniform float uNow;
// uHill: x, z of the mountain, how bright it burns, how far its eruption is. uPitA, B, C: x, z, radius of the bowl and of the bay behind the gallery; A.w height of the lake, B.w 1 while the crater is near
// uBomb: x, z, seconds since it hit (-9: none), half width. uBombR: metre, side, half length, height of the road there. uShow: heat of the ground, morning, minerals. uNow: a clock that slows down with the race
/** Colour of lava: 0 cold, .4 dark red, .7 orange, 1 yellow white. */
vec3 hot(float t) { t = sat(t); float t2 = t * t; return vec3(5.6, 2.7, .70) * vec3(t2, t2 * t * sqrt(t), t2 * t2 * t2); }
/** Light of lava on a surface: the lake of the crater from below, the burning mountain from its side, a bomb that has just hit. */
vec3 fire(vec3 p, vec3 N) {
  vec3 q = p + vec3(uWrap.y, 0., uWrap.z), c = vec3(0.);
  if (uPitB.w > .01) { float d = min(length(q.xz - uPitA.xy) - uPitA.z, min(length(q.xz - uPitB.xy) - uPitB.z, length(q.xz - uPitC.xy) - uPitC.z)), h = max(q.y - uPitA.w, 0.), in_ = smoothstep(26., -14., d); c += vec3(1.75, .50, .085) * in_ * (.34 + .66 * sat(.62 - N.y)) * (exp(-h * .038) * 1.25 + .10) * uPitB.w * (.94 + .06 * sin(uNow * 2.3 + p.x * .05)); }
  vec2 m = uHill.xy - q.xz; float r = length(m); vec3 L = normalize(vec3(m.x, 520., m.y)); c += vec3(1.05, .20, .035) * uHill.z * (sat(dot(N, L)) * .85 + .10) * (.35 + .65 * exp(-r * .0006));
  for (int i = 0; i < ${BOMBS.length}; i++) { vec4 b = uBomb[i]; if (b.z < -.4 || b.z > 4.) continue; vec3 e = vec3(b.x - p.x, uBombR[i].w - p.y + 1.2, b.y - p.z); float k = dot(e, e); if (k > 3600.) continue; c += vec3(3.6, 1.15, .22) * smoothstep(-.4, 0., b.z) * (exp(-max(b.z, 0.) * 1.1) + .25 * smoothstep(4., 2., b.z)) * (.25 + .75 * sat(dot(N, e) / sqrt(k))) * b.w * 22. / (22. + k); }
  return c;
}
`;

/** on: GLSL that says (0..1) where the road is cooling crust, rim: where its hot edge is. Own surface of the road: ash on the asphalt, the plates of the lava bridge, craters of the bombs. surfaceGlow is light the road gives off itself (shaders.js adds it). */
export const surfaceOf = (on, rim = 'smoothstep(hw - 1.6, hw - .1, al + (n1.r - .5) * 1.4)') => FIRE + /* glsl */`
uniform vec4 uWay; uniform float uWayAt;                          // heading of the road 0, 45, 90 and 180 metres after uWayAt
vec3 surfaceGlow = vec3(0.);
void surface(vec2 q, float s, float l, float hw, float D, vec4 n0, vec4 n1, vec4 n2, vec4 n3, inout vec3 alb, inout float pud, inout float mk, inout vec2 g) {
  float near = exp(-D * .03), al = abs(l);
  float on = ${on};
  // ash the wind has swept over the road, thicker at the edges and between the tracks
  float ash = smoothstep(.50, .72, n3.r * .46 + n2.r * .30 + n1.r * .12 + smoothstep(hw - 3.2, hw - .1, al) * .26) * (1. - on); alb = mix(alb, vec3(.052, .048, .050) * (.55 + .8 * n0.r), ash * .86); mk *= 1. - ash * .72; g += (n1.ba - .5) * .35 * ash;
  if (on > .01) {                                                                                      // plates of crust over glowing lava: they give way where a car runs, and close again behind it
    vec2 w = q / 11.5; vec4 c = texture(uCrust, w), f = texture(uCrust, w.yx * 2.9 + .37); float load = 0., wake = 0.;
    for (int i = 0; i < uNear; i++) { vec4 k = uCars[i]; vec2 r = vP.xz - k.xy, p = vec2(dot(r, vec2(k.w, k.z)), dot(r, vec2(k.z, -k.w))); float lift = 1. - uCarK[i].x; vec2 b = max(abs(p) - vec2(.9, 1.9), 0.); load += exp(-dot(b, b) * .55) * lift; float bk = -p.y - 1.2; wake += step(0., bk) * exp(-bk * .055) * exp(-pow(abs(abs(p.x) - .82) * 1.7, 2.)) * lift * smoothstep(0., 2.5, bk); }
    float beat = .5 + .5 * sin(uNow * 1.7 + n3.r * 22. + s * .03), rimE = ${rim}, heat = .30 + .26 * beat * smoothstep(.40, .66, n3.g) + .95 * min(load, 1.) + .40 * min(wake, 1.) + .55 * rimE;
    float wide = .045 + .17 * heat, hair = .03 + .13 * max(heat - .42, 0.), gl = smoothstep(wide, wide * .12, c.g) + .8 * smoothstep(hair, 0., f.g) * smoothstep(.35, .8, heat); gl = max(gl, exp(-c.g * 6.5) * heat * .42);
    vec3 crust = mix(vec3(.006, .006, .007), vec3(.026, .024, .027), c.r * .75 + f.r * .35) * (.75 + .5 * c.b); alb = mix(alb, crust, on); mk *= 1. - on; pud *= 1. - on; vec2 e = vec2(.006, 0.); g = mix(g, vec2(texture(uCrust, w + e.xy).r - c.r, texture(uCrust, w + e.yx).r - c.r) * 2.4 * near, on);
    float far = smoothstep(30., 150., D); vec4 cf = texture(uCrust, q / 47.); surfaceGlow += (hot(smoothstep(.20, .03, cf.g) * .74) * .8 + vec3(.62, .13, .018) * (.5 + .9 * rimE)) * far * on; alb *= 1. - .6 * far * on;
    surfaceGlow += hot(min(gl * (.50 + .42 * heat), 1.12)) * on * (.85 + .3 * beat) + vec3(.9, .16, .02) * (exp(-c.g * 3.) * .22 * heat + rimE * .10) * on;
  }
  for (int i = 0; i < ${BOMBS.length}; i++) {                                                          // where a bomb comes down: first its light, then the hit, then a fire that cools
    vec4 b = uBombR[i]; float t = uBomb[i].z; if (t < -2.6 || abs(s - b.x) > b.z * 4.) continue; vec2 e = vec2((s - b.x) / b.z, (l - b.y) / uBomb[i].w); float r = length(e), wob = (n1.r - .5) * .5 + (n2.r - .5) * .35;
    if (t < 0.) { float k = smoothstep(-2.6, 0., t), R = mix(2.6, 1.02, k), w = .055 + .03 * k, blink = .6 + .4 * sin(t * mix(10., 34., k)); surfaceGlow += vec3(4.2, .85, .10) * (smoothstep(w * 2., w, abs(r - R)) + .8 * smoothstep(w * 2., w, abs(r - 1.02)) * step(.35, fract(atan(e.y, e.x) * 1.2732 + t * .6))) * (.35 + 1.0 * k) * blink + vec3(1.6, .34, .05) * exp(-r * r * 1.1) * k * k * .9; }
    else if (t < ${glf(4.9)}) {
      float cool = clamp(t / 4.4, 0., 1.), in_ = smoothstep(1.08, .80, r + wob), c = texture(uCrust, q / 5.2 + float(i) * .3).g, wide = mix(.75, .05, sqrt(cool)), gl = smoothstep(wide, wide * .15, c) * in_; alb = mix(alb, vec3(.012), in_ * .9); mk *= 1. - in_; pud *= 1. - in_;
      surfaceGlow += hot(gl * mix(1.08, .42, cool)) * smoothstep(1., .82, cool) + vec3(5., 2., .5) * exp(-t * 6.) * smoothstep(1.9, .1, r) + vec3(3.2, .7, .08) * smoothstep(.16, .0, abs(r - 1. - t * 2.6)) * exp(-t * 3.2) + vec3(1.1, .20, .02) * exp(-r * r * .9) * (1. - cool) * .55;
    }
  }
  if (uShow.y > .01) { float dust = smoothstep(.48, .70, n3.r * .5 + n2.r * .3 + smoothstep(hw - 3., hw - .1, al) * .30) * uShow.z; alb = mix(alb, vec3(.21, .135, .060) * (.6 + .7 * n0.r), dust * .75 * (1. - on)); mk *= 1. - .6 * dust; pud *= 1. - .3 * dust; }                      // yellow dust of the springs
  float eye = smoothstep(.10, .05, length(vec2(al - hw + .95, (fract(s / 9.) - .5) * 9.))) * (1. - on); surfaceGlow += eye * mix(vec3(.25, 1.35, 1.6), vec3(1.9, .95, .35), step(0., l)) * exp(-D * .005) * smoothstep(3., 15., D) * (1. - .85 * uDawn);                                   // glass studs along both edges: cold on the left, warm on the right
  float edge = smoothstep(hw - .8, hw, al + (n1.r - .5) * .7) * (1. - on); alb = mix(alb, vec3(.026, .024, .026) * (.6 + .9 * n0.r), edge * .8); mk *= 1. - edge * .5;
  if (uWet < .98 && uTun < .99) {                                                                      // a dry road still shines at a flat angle: the lava beside it lies on the asphalt as a warm sheen
    float w = s - uWayAt, th = w < 45. ? mix(uWay.x, uWay.y, w / 45.) : w < 90. ? mix(uWay.y, uWay.z, w / 45. - 1.) : mix(uWay.z, uWay.w, min(w / 90. - 1., 1.)); vec3 V = normalize(uCam - vP), rw = vec3(-V.x, V.y, -V.z), Ra = vec3(cos(th), 0., sin(th)), Fa = vec3(Ra.z, 0., -Ra.x);
    float rx = dot(rw, Ra), fr = pow(1. - max(V.y, 0.), 5.) * smoothstep(.0, .12, abs(rx)) * (.72 + .56 * n0.r); surfaceGlow += min(street(vec3(l, .02, s), vec3(rx, rw.y, dot(rw, Fa)), rw, hw + 1.4), vec3(3.)) * fr * (.20 + .46 * smoothstep(.20, .80, n2.r * .80 + n1.r * .20)) * (1. - uWet) * (1. - .7 * ash) * (1. - .8 * on);
  }
  alb *= 1. + dot(fire(vP, vec3(0., 1., 0.)), vec3(.4)) * 1.2;
}
`;

export const SURFACE = surfaceOf(`smoothstep(${glf(AT.bridge - 6)}, ${glf(AT.bridge + 5)}, s + (n1.r - .5) * 9.) * smoothstep(${glf(AT.bridgeEnd + 6)}, ${glf(AT.bridgeEnd - 5)}, s + (n1.g - .5) * 9.)`);

/** Walls and edges of this road. 20 bank of clinker, 21 arrow boards, 22 cut rock in layers, 23 lava tube, 24 curtain of falling lava, 25 broken edge of the bridge, 26 old lava stone wall, 27 sinter of the springs, 28 roof and wall of the gallery. */
export const SIDE = FIRE + /* glsl */`
void sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g) {
  float near = exp(-D * .02), sheen = .4; vec2 w = vec2(s + step(l, 0.) * 41.3, v);
  if (m == 24) {                                                                                       // falling lava: hot tongues between cooler ones, torn open at the lower end; what is behind shows through the tears
    float fall = uNow * 7.5, x = s / 6.2 + (n2.r - .5) * .22, a = texture(uCrust, vec2(x, (h + fall) / 23.)).g, b = texture(uNoise, vec2(s / 7.7, (h + fall * 1.35) / 34.)).r, c = texture(uNoise, vec2(s / 2.1, (h + fall * 1.15) / 15. + .3)).r, gap = texture(uNoise, vec2(s / 27. + .13, h / 160. + .37)).r + (b - .5) * .16 + (c - .5) * .20 + smoothstep(2., 11., h) * .13 - smoothstep(0., -12., h) * .05, open_ = smoothstep(.36, .262, gap);
    if (gap < .262 && uMir < .5) discard; float t = .56 + .42 * smoothstep(.62, .06, a) + (b - .5) * .55 + (c - .5) * .30 + .10 * smoothstep(9., 11., h); t *= mix(1., .52, open_); g = hot(t) * 1.05 + vec3(.7, .10, .01); alb = vec3(.02); return;
  }
  if (m == 30) {                                                                                       // lava that pours over the scarp: single streams, wide and narrow, each with cooler edges
    float fall = uNow * 6.5, k = texture(uNoise, vec2(s / 71. + .21, h / 210. + .37)).r * .60 + texture(uNoise, vec2((s + .9 * sin(h * .55 + s * .2)) / 11.7, h / 75. + .2)).r * .40 + (texture(uNoise, vec2(s / 3.1, (h + fall) / 23.)).r - .5) * .12 + .012 * (6. - h) / 6.; if (k < .585 && uMir < .5) discard;
    float a = texture(uCrust, vec2(s / 7.1, (h + fall) / 21.)).g, b = texture(uNoise, vec2(s / 5.7, (h + fall * 1.3) / 27.)).r; g = hot(.44 + .26 * smoothstep(.585, .66, k) + .24 * smoothstep(.6, .06, a) + (b - .5) * .5) * .95; alb = vec3(.02); return;
  }
  if (m == 21 || m == 29) { float mid = m == 21 ? 1.62 : .74, a = abs(fract(s / 3.2 - abs(h - mid) * .62) - .5), y = abs(h - mid) * (m == 21 ? 1. : 1.32), k = smoothstep(.17, .20, a) * step(y, .37); alb = mix(vec3(.02), vec3(.5, .45, .3), k); g = vec3(.35, 1.55, 1.75) * k * (.55 + .75 * smoothstep(.4, -.4, h - mid)) * mix(1.1, .35, uDawn); return; }                   // arrows outside a bend, in the cold light of the observatory
  vec4 c = texture(uCrust, w / 5.7), f = texture(uCrust, w.yx / 1.9 + .2);
  if (m == 20) { float sc = smoothstep(.0, .22, c.g); alb = mix(vec3(.014, .013, .015), vec3(.056, .050, .050), c.r * .6 + f.r * .5) * mix(.45, 1., sc); float red = smoothstep(.52, .74, n2.r); alb = mix(alb, vec3(.085, .030, .018) * (.5 + f.r), red * .6); g = hot(smoothstep(.10, .0, c.g) * smoothstep(.56, .74, n2.g + .1 * uShow.x) * .78) * uShow.x; alb = mix(alb, vec3(.33, .22, .07) * (.5 + .7 * f.r), smoothstep(.45, .68, n2.r) * uShow.z * .7); }
  else if (m == 22 || m == 28) { if (m == 28) { c = texture(uCrust, vec2(s, v * 1.7) / 17.); c.r = mix(c.r, f.r, .35); f = texture(uCrust, w.yx / 4.3 + .2); f.g = 1.; }                                                                       // flows that lie on each other: black and dense, red and loose at their seams
    float y = h + 1.5 * n2.r + .7 * sin(s * .05), k = fract(y / 2.6), id = floor(y / 2.6), t = h11(id * 1.7), slag = smoothstep(.62, .86, k) + smoothstep(.14, .0, k); alb = mix(mix(vec3(.022, .021, .025), vec3(.058, .054, .058), t), vec3(.150, .042, .022), slag * .8) * (.45 + .5 * c.r + .5 * f.r); alb *= mix(.4, 1., smoothstep(.0, .16, f.g)); if (m == 28) alb *= .8; sheen = .6; alb = mix(alb, vec3(.36, .24, .08) * (.5 + .6 * f.r), smoothstep(.50, .72, n2.g) * uShow.z * .6);
  }
  else if (m == 23) {                                                                                  // the tube: skin that ran and froze, ledges where the river once stood, cracks that still glow
    float ledge = abs(fract(h / 2.15 + .04 * n2.r) - .5), drip = texture(uNoise, vec2(s / 3.1, h / 21.)).r; alb = mix(vec3(.020, .016, .018), vec3(.075, .050, .044), drip * .6 + c.b * .5) * (.6 + .6 * f.r) * mix(1.5, .8, smoothstep(.0, .10, ledge)); vec4 big = texture(uCrust, w / 19.); float heat = smoothstep(.40, .66, texture(uNoise, vec2(s / 61., v / 23.)).r + .10 * smoothstep(4., 0., h)); g = hot(smoothstep(.085 * heat, .0, big.g) * (.45 + .45 * heat)) + vec3(.75, .12, .012) * exp(-big.g * 6.) * heat * .55 + hot(smoothstep(.05, .0, c.g) * heat * .5) * .6; sheen = 1.3;
  }
  else if (m == 25) { float heat = .62 + .2 * sin(uNow * 1.3 + s * .11); alb = vec3(.022, .020, .022) * (.5 + c.r); g = hot(smoothstep(.34, .02, c.g) * heat + smoothstep(-.35, -1.5, h) * .62) + vec3(.8, .14, .02) * exp(-c.g * 3.) * .5; }
  else if (m == 26) { float row = floor(v / .34), a = s / .74 + .5 * mod(row, 2.) + h11(row) * .3, id = floor(a); vec2 e = abs(vec2(fract(a), fract(v / .34)) - .5); float j = smoothstep(.5, .40, e.x) * smoothstep(.5, .32, e.y), t = h21(vec2(id, row)); alb = mix(vec3(.028, .025, .028), vec3(.088, .070, .066), t) * (.5 + .9 * f.r) * mix(.35, 1., mix(.8, j, near)); }
  else { float t = texture(uNoise, vec2(s / 23., v / 3.)).r; alb = mix(vec3(.46, .40, .32), mix(vec3(.60, .33, .09), vec3(.42, .15, .05), n.r), smoothstep(.40, .66, t)) * (.55 + .5 * n.r); sheen = 1.4; }
  vec3 R = reflect(-V, N); float F = pow(1. - sat(dot(N, V)), 4.); g += alb * fire(vP, N) * 2.0 + (skyBase(vec3(R.x, abs(R.y), R.z)) * (1. - uTun) * .6 + G * .12) * (.03 + .32 * F) * sheen * (.3 + .7 * f.r);
}
`;

/** Own materials of the things in fire.bin; the list stands in dev/race-to-sunrise/r6/make_fire.py. */
export const PROP = FIRE + /* glsl */`
void propMore(int m, vec2 k, vec2 f, vec3 V, vec3 N, float D, float seed, float wake, float nz, inout vec3 alb, inout vec3 g, inout float gloss) {
  float up = sat(N.y), near = exp(-D * .012); bool lamp = false;
  if (m == 50) {                                                                                       // lava rock: black and rough, red where it is loose, seams that glow deep inside (k.y: how much)
    vec4 c = texture(uCrust, f / 4.3 + seed), d = texture(uCrust, vP.xz / 3.1 + f.y * .1); float t = mix(c.r, d.r, up); alb = mix(vec3(.013, .012, .014), vec3(.064, .057, .058), t * .8 + nz * .2) * mix(.45, 1., smoothstep(0., .2, mix(c.g, d.g, up))); alb = mix(alb, vec3(.125, .038, .022) * (.4 + t), smoothstep(.50, .72, texture(uNoise, vec2(f.x * .06 + seed, f.y * .16)).r) * .75);
    alb = mix(alb, vec3(.10, .097, .100) * (.6 + .5 * nz), smoothstep(.55, .95, up) * .55 * (1. - uShow.y));                                                                   // ash lies on everything flat
    alb = mix(alb, mix(vec3(.50, .36, .05), vec3(.30, .13, .05), nz) * (.5 + .6 * t), smoothstep(.52, .70, texture(uNoise, vP.xz * .05 + f.y * .04).r) * uShow.z * .75); vec4 big = texture(uCrust, f / 11. + seed * 3.); float ht = max(k.y, 0.) * uShow.x * smoothstep(.36, .62, texture(uNoise, vec2(f.x, f.y) / 17. + seed).r); g = hot(smoothstep(.03 + .10 * ht, .0, big.g) * (.35 + .55 * ht)) * step(.01, ht) + vec3(.8, .13, .015) * exp(-big.g * 6.) * ht * .55; gloss = .55;
  }
  else if (m == 51) {                                                                                  // skin of a flow that ran like honey and froze in ropes: silver black
    vec4 c = texture(uCrust, vec2(k.x, k.y) * .5 + seed), d = texture(uNoise, vP.xz * .9); alb = mix(vec3(.013, .013, .017), vec3(.070, .070, .082), c.r * .7 + c.b * .35) * (.7 + .5 * d.r); g = hot(smoothstep(.10, .0, c.g) * .62) * smoothstep(.45, .7, fract(seed * 7.)) * uShow.x; gloss = 1.5;
  }
  else if (m == 52) { float t = texture(uNoise, vec2(atan(N.z, N.x) * .6 + seed, f.y * .22 - uNow * .06)).r; g = hot(.62 + .5 * t * (k.y * .5 + .5)) * (.8 + .2 * sin(uNow * 3. + seed * 20.)); alb = vec3(.02); lamp = true; }                                      // open lava
  else if (m == 53) {                                                                                  // dressed stone of the drowned church, soot upwards, warm light from below
    vec2 q = f / vec2(.92, .46); q.x += .5 * mod(floor(q.y), 2.); vec2 e = abs(fract(q) - .5); float j = smoothstep(.5, .44, e.x) * smoothstep(.5, .39, e.y), t = h21(floor(q) + floor(N.xz * 2.) * 7.); alb = mix(vec3(.155, .115, .088), vec3(.28, .215, .165), t) * mix(.38, 1., mix(.82, j, exp(-D * .008))) * (.55 + .6 * nz); alb *= mix(1., .32, smoothstep(.42, .76, texture(uNoise, vec2(f.x * .22, f.y * .05) + seed).r)); gloss = .25; g += alb * vec3(1.7, .40, .06) * exp(-max(k.y + 1., 0.) * 1.15) * (.8 + .2 * sin(uNow * 2. + 1.)) * uShow.x;
  }
  else if (m == 54) { float t = texture(uNoise, vec2(f.x * .15, f.y * .2 - uNow * .1)).r; g = vec3(2.6, .72, .10) * (.45 + .9 * t) * (.75 + .25 * sin(uNow * 5. + seed * 9.)) * mix(1.3, .5, k.y * .5 + .5); alb = vec3(.02); lamp = true; }                                  // a window with fire behind it
  else if (m == 55) { vec4 w = texture(uNoise, f / 3.7 + seed); N = normalize(N + vec3(w.b - .5, 0., w.a - .5) * .30); vec3 R = reflect(-V, N); float F = pow(1. - sat(dot(N, V)), 4.); alb = vec3(.004, .003, .005); g += (skyBase(vec3(R.x, abs(R.y), R.z)) + vec3(.9, .35, .55) * pow(sat(dot(R, uSun)), 24.) * uDawn * 2.) * (.022 + .55 * F); gloss = .3; }       // volcanic glass: black, and the whole sky in it
  else if (m == 56) { vec2 q = f / vec2(1.1, .30); float t = h21(floor(q)), j = smoothstep(.0, .05, fract(q.y)) * smoothstep(.0, .02, fract(q.x)); alb = vC * (.38 + .3 * t) * mix(.5, 1., j) * (.7 + .4 * nz); gloss = .5; }                                       // painted boards and sheet metal of the huts
  else if (m == 57) { vec2 q = k * .5 + .5; float h = h21(floor(vP.xz * .7) + seed * 17.), lampy = exp(-dot(vec2(q.x - .3 - .4 * h, q.y - .66) * vec2(1.6, 1.), vec2(q.x - .3 - .4 * h, q.y - .66)) * 12.), bar = smoothstep(.02, .035, min(abs(q.x - .5), abs(q.y - .42))); g = mix(vec3(1.75, .98, .44), vec3(.55, 1.25, 1.45), step(.62, h)) * (.30 + .5 * q.y + 1.9 * lampy) * bar * mix(1., .4, uDawn); alb = vec3(.02); lamp = true; }                  // windows of the observatory: somebody watches all night
  else if (m == 58) { g = vC * (3.2 + .5 * sin(uTime * 1.1 + seed * 30.)) * mix(1., .45, uDawn); alb = vec3(.03); lamp = true; }                                                                                                                                   // survey lamp
  else if (m == 59) { float on = step(.5, fract(uNow * 1.6 + (k.x > 0. ? .5 : 0.))); g = vec3(6.5, 1.1, .12) * (on * 1.7 + .05); alb = vec3(.05, .02, .01); lamp = true; }
  else if (m == 60) {                                                                                  // sign: a mountain and three stones that fly
    vec2 q = k * vec2(.62, .60) + vec2(0., .10); float tri = max(abs(q.x) * .866 + q.y * .5, -q.y) - .30, hill = max(abs(q.x) * .8 + q.y - .02, -q.y - .20), st = min(min(length(q - vec2(-.115, .13)), length(q - vec2(.135, .10))), length(q - vec2(.02, .22))); float inn = smoothstep(.012, -.012, tri + .055), ink = max(smoothstep(.010, -.006, hill), smoothstep(.036, .026, st)) * inn; vec3 c = mix(vec3(.02), vec3(.95, .55, .06), inn) * (1. - ink * .97), e = c * smoothstep(.012, -.012, tri); alb = e; g = e * .60 * mix(1., .4, uDawn);
  }
  else if (m == 61) { float gr = texture(uNoise, vec2(f.x * .9 + seed, f.y * .22)).r; alb = mix(vec3(.012, .010, .010), vec3(.050, .040, .036), gr); vec4 c = texture(uCrust, vec2(f.x * .8 + seed, f.y * .22)); g = hot(smoothstep(.12, .0, c.g) * smoothstep(.42, .66, texture(uNoise, vec2(seed, f.y * .3 - uNow * .03)).r) * .72) * uShow.x; gloss = .3; }                         // charred tree, embers in its bark
  else if (m == 62) { alb = mix(mix(vec3(.62, .46, .05), vec3(.80, .70, .20), nz), vec3(.55, .42, .30), smoothstep(.2, -.8, k.y + (nz - .5) * .8)) * (.55 + .5 * texture(uCrust, f / 2.1 + seed).r); gloss = .3; g += alb * vec3(1.2, .34, .05) * max(k.y, 0.) * uShow.x * .8; }                                   // sulphur
  else if (m == 63) { float b = texture(uNoise, vec2(atan(N.z, N.x) * .3 + seed, f.y * .5)).r; alb = mix(vec3(.66, .58, .48), mix(vec3(.68, .36, .08), vec3(.40, .13, .05), nz), smoothstep(.42, .62, b + .18 * (.4 - k.y))) * (.62 + .45 * nz); gloss = 1.1; }                                                      // sinter of the geysers
  else if (m == 64) { float t = k.y * .5 + .5; alb = mix(vec3(.030, .018, .012), mix(vec3(.21, .035, .020), vec3(.40, .10, .030), nz), t) * (.7 + .5 * nz); gloss = .12; g += alb * uSunCol * (pow(sat(dot(-V, uSun)), 3.) * .5 + .24) * t * vA; }                                                   // the red leaves of the first plants
  else if (m == 65) { alb = (k.x < -.5 ? vec3(.75, .08, .03) : k.x < .5 ? vec3(.80, .60, .30) : vec3(.06, .34, .38)) * (.8 + .3 * nz); g += alb * uSunCol * .22 * sat(dot(-V, uSun)); gloss = .05; }
  else if (m == 66) { alb = vec3(.36, .20, .07); gloss = 3.; }
  else if (m == 67) { float h = f.y; alb = mix(vec3(.42, .40, .38), vec3(.46, .065, .030), step(.5, fract(h / 2.4))) * (.6 + .5 * nz); gloss = .8; }                                                                                                                                                                // mast, red and white
  else if (m == 69) { vec4 c = texture(uCrust, vec2(f.x, f.y) / 3.3 + seed); g = hot(.95 - .62 * smoothstep(.05, .5, c.g) * (.7 + .3 * c.r)) * (.85 + .15 * sin(uNow * 6. + seed * 9.)); alb = vec3(.02); lamp = true; }             // a bomb that has just come down
  else if (m == 68) {                                                                                  // flows on flows: hard black ledges, loose red slag between them (k.y > 0: the seam still glows)
    vec4 c = texture(uCrust, f / 6.1 + seed), d = texture(uCrust, f.yx / 2.3); float y = f.y + 1.1 * texture(uNoise, f / 31. + seed).r, t = h11(floor(y / 2.2) * 1.7 + floor(seed * 9.)), slag = smoothstep(.1, -.9, k.y); alb = mix(mix(vec3(.022, .020, .024), vec3(.062, .055, .059), t), vec3(.165, .046, .024), slag * (.45 + .5 * nz)) * (.40 + .55 * c.r + .45 * d.r) * mix(.45, 1., smoothstep(0., .16, d.g)); alb = mix(alb, vec3(.105, .10, .105) * (.6 + .5 * nz), smoothstep(.6, .95, up) * .6 * (1. - uShow.y));
    alb = mix(alb, mix(vec3(.46, .32, .08), vec3(.34, .15, .07), nz) * (.5 + .7 * c.r), smoothstep(.46, .66, texture(uNoise, vec2(vP.x + vP.z, f.y * 2.) / 41.).r) * uShow.z * .85); float ht = max(k.y, 0.) * uShow.x * smoothstep(.45, .68, texture(uNoise, f / 23. + seed * 2.).r); g = hot(smoothstep(.10, .0, c.g) * ht * 1.1) + vec3(.8, .13, .015) * exp(-c.g * 5.) * ht * .7; gloss = .6;
  }
  if (!lamp) g += alb * fire(vP, N) * vA * 1.9;
}
`;

/** Own sky: stars between rags of ash, everything near the mountain lit from below. */
export const SKY = FIRE + /* glsl */`
float stars(vec3 d);
vec3 skyMore(vec3 d, vec3 c, float cover) {
  vec2 to = normalize(uHill.xy - uCam.xz - uWrap.yz); float a = dot(normalize(d.xz + 1e-5), to), e = d.y;
  if (uShow.y < .99 && e > .02) c += stars(d) * smoothstep(.02, .22, e) * (1. - cover * .97) * (1. - uShow.y) * vec3(1.05, .95, 1.25) * (1. - uTun);
  if (uHill.w > 0. && uHill.w < 5.) { vec3 top = normalize(vec3(uHill.x - uCam.x - uWrap.y, 400. - uCam.y, uHill.y - uCam.z - uWrap.z)); float q = acos(clamp(dot(d, top), -1., 1.)) - uHill.w * .30; c += (uSkySun * .30 + .10) * exp(-q * q * mix(5200., 900., uHill.w / 5.)) * exp(-uHill.w * .75) * smoothstep(-.02, .06, e); }                                // the wave of pressure runs over the sky
  float n = max(a, 0.); n *= n; float n4 = n * n, glow = uHill.z * (n4 * n4 * n4 * .95 * exp(-e * 4.4) + n4 * .13 * exp(-e * 5.)); c += vec3(1.05, .155, .030) * glow * (.32 + 1.25 * cover) * (1. - .55 * uShow.y);
  return c;
}
`;

/** The plain far away: black lava with a few cracks that still glow; in the morning it is only dark land. */
export const BASE = () => FIRE + /* glsl */`
in vec3 vP; in float vH; out vec4 o;
void main() {
  vec3 V = uCam - vP; float D = length(V); vec2 w = vP.xz + uWrap.yz; vec4 a = texture(uCrust, w / 74.), b = texture(uCrust, w.yx / 211. + .3); float n = texture(uNoise, w / 900.).r, far = smoothstep(2600., 500., D), P = smoothstep(.46, .66, n);
  vec3 alb = mix(vec3(.012, .012, .015), vec3(.040, .038, .044), a.r * .6 + b.r * .4) * mix(1., 1.6, uShow.y); alb = mix(alb, mix(vec3(.15, .075, .035), vec3(.24, .17, .08), n), smoothstep(.40, .60, b.r * .5 + n * .5) * uShow.z);
  vec3 c = alb * (uAmb + uSunCol * .5 * max(uSun.y, .02) + fire(vP, vec3(0., 1., 0.))); c += hot((smoothstep(.10, .0, a.g) * .42 + smoothstep(.07, .0, b.g) * .5) * P * far) * uShow.x; o = vec4(sane(haze(c, vec3(0.), vP)), 1.);
}`;
