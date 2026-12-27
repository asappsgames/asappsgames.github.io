// The light of the lotus lagoon: just after sunset. Its own sky, water, stone and leaves; beams, sprites and lamps come from shaders.js and only get the air of this bay.
// In this bay the water is as still as a mirror, and it answers touch: every ring that runs over it glows teal, like plankton on a warm night.
import { shaders } from './shaders.js';
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(5)).join(', ')})`;

export function lagoonShaders(look) {
const base = shaders(look);
const COMMON = /* glsl */`
precision highp float;
${base.HILL_FRAG.split('\nvarying')[0].match(/^uniform [^;]+;/gm).join('\n')}
uniform float uLift;
uniform float uDusk;                        // 0 the sun has just gone ... 1 deep night. uMoonAt: where the sun went down
uniform sampler2D uLeaves;
uniform float uDeep;                        // 0 in the evenings of the first twenty puzzles; the night tide: how strongly the sea glows by itself
#define HAZE uHaze
#define MID uMid
#define TOP uTop
const vec3 MOON = ${v3(look.moon)};         // the last light of the sky, warm rose
const vec3 VEIN = ${v3(look.vein)};
vec3 unit(vec3 v) { return v / max(length(v), 1e-4); }
vec2 mapUv(vec2 p) { return (p - uMap.xy) / uMap.zw; }
vec4 lightAt(vec2 p) { return texture2D(uLight, mapUv(p)); }                  // rgb: beams, a: lamps
float luma(vec3 c) { return dot(c, vec3(.25, .6, .15)); }
float graze(vec3 n, vec3 v, float k) { return pow(clamp(1. - dot(n, v), 0., 1.), k); }
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.); vec3 u = unit(vec3(d.x, h, d.z));
  float m = clamp(dot(u, unit(vec3(uMoonAt.x, 0., uMoonAt.z))), 0., 1.), side = m * m;
  vec3 low = mix(HAZE * vec3(.34, .36, .80), HAZE, side * side), c = mix(low, MID, smoothstep(.0, .046, h));
  c = mix(c, TOP, smoothstep(.030, .135, h)); c = mix(c, TOP * vec3(.50, .62, .78), smoothstep(.18, .70, h));
  c += HAZE * vec3(1.20, .84, .40) * (pow(m, 40.) * .75 + pow(m, 6.) * .14) * exp(-h * 44.);      // where the sun went down
  return c * mix(vec3(1.), vec3(1.10, 1.04, 1.02), uWake);
}
vec3 air(vec3 c, vec3 p, float mist) {
  vec3 v = p - cameraPosition; float d = length(v); vec3 dir = v / d;
  float far = 1. - exp(-pow(max(d - 34., 0.) * .0098, 1.35));
  vec3 fogc = skyBase(vec3(dir.x, .012, dir.z)) * .84;
  float n = texture2D(uNoise, p.xz * .021 + vec2(uTime * .0045, uTime * .002)).r * texture2D(uNoise, p.xz * .047 - vec2(uTime * .006, 0.)).g * 2.2;
  float low = mist * exp(-max(p.y, 0.) * 1.5) * (.12 + .60 * smoothstep(.25, 1.5, n + .1)) * smoothstep(24., 66., d);
  vec4 l = lightAt(p.xz);
  vec3 glow = l.rgb * vec3(.24, .16, .12) + vec3(1., .44, .26) * l.a * .20; glow /= 1. + 2.2 * luma(glow);
  c = mix(c, fogc * .75 + glow * .75, low);
  return mix(c, fogc + glow * .16 * exp(-max(p.y, 0.) * .3), far);
}`;

// Stone, bark, bamboo, leaves, brass. Same corner data as in the harbour (shaders.js), other light: rose from behind, violet from above, teal out of the roots.
const SOLID_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying float vMoon; varying vec2 vInst;
uniform vec3 uMoonDir, uLampPos[4], uLampCol[4], uHeart; uniform vec4 uWoke; uniform float uWin; uniform int uLamps; uniform highp sampler2D uMoonMap; uniform mat4 uMoonMat;
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP);
  vec3 alb = pow(clamp(vCol.rgb, 0., 1.), vec3(2.2)); float ao = clamp(vCol.a, 0., 1.);
  #ifdef INST
  ao = mix(1., ao, .72);
  #endif
  float metal = vMat.x, gloss = vMat.y, emit = vMat.z, leaf = step(.13, vMat.w), thin = step(.05, vMat.w), stone = step(.03, metal) * step(metal, .10); metal *= 1. - stone;
  float sleek = step(.40, gloss) * (1. - metal), crown = step(.150, vMat.w) * step(vMat.w, .195) * step(emit, .02);
  float foot = smoothstep(.50, .22, vP.y) * step(vMat.w, .02) * (1. - metal); alb = mix(alb, alb * vec3(.50, .80, .70), foot * .6) * (1. - .55 * smoothstep(.30, .06, vP.y) * step(vMat.w, .02)); gloss += .6 * smoothstep(.36, .08, vP.y) * step(vMat.w, .02) * (1. - metal);
  float living = smoothstep(.18, .26, emit) * smoothstep(.42, .34, emit);
  #ifndef PLAIN
  vec3 b = abs(N); b /= b.x + b.y + b.z; vec3 q = vP * .42;
  #ifdef INST
  q = vObj * .42;                                                               // things that move take their grain with them
  #endif
  vec4 g = texture2D(uNoise, q.zy) * b.x + texture2D(uNoise, q.xz) * b.y + texture2D(uNoise, q.xy) * b.z; float rough = (1. - metal) * (1. - living) * (1. - sleek);
  if (crown > .5) {                                                               // the crowns of the trees: a picture of many leaves, laid on from three sides
    vec3 k = vP * vec3(.30); vec4 lf = texture2D(uLeaves, k.zy) * b.x + texture2D(uLeaves, k.xz) * b.y + texture2D(uLeaves, k.xy) * b.z; float show = smoothstep(90., 26., distance(vP, cameraPosition));
    alb *= mix(.86, .26 + 1.36 * lf.r, .35 + .65 * show); N = unit(N + (vec3(lf.g, .5, lf.b) - .5) * vec3(1.5, 0., 1.5) * show + vec3(0., (lf.r - .5) * .7 * show, 0.)); rough = 0.; ao *= mix(1., .55 + .5 * lf.r, show);
  }
  #ifdef FINE
  if (uClip < -1.) {
  #ifdef RICH
  vec4 g2 = texture2D(uNoise, q.zy * 3.1) * b.x + texture2D(uNoise, q.xz * 3.1) * b.y + texture2D(uNoise, q.xy * 3.1) * b.z;
  vec4 g3 = texture2D(uNoise, q.zy * 7.) * b.x + texture2D(uNoise, q.xz * 7.) * b.y + texture2D(uNoise, q.xy * 7.) * b.z;
  #else
  // on phones the fine grain comes only from the side that faces it most, and the finest not at all where it would be smaller than a point of the screen
  vec3 qx = dFdx(q), qy = dFdy(q); bool flat_ = b.y > max(b.x, b.z), side = b.x > b.z; vec2 qq = flat_ ? q.xz : side ? q.zy : q.xy, q1 = flat_ ? qx.xz : side ? qx.zy : qx.xy, q2 = flat_ ? qy.xz : side ? qy.zy : qy.xy; float grit = .88 * smoothstep(64., 50., distance(vP, cameraPosition));
  vec4 g2 = mix(vec4(.5), textureGrad(uNoise, qq * 3.1, q1 * 3.1, q2 * 3.1), .88), g3 = vec4(.5); if (grit > 0.) g3 = mix(g3, textureGrad(uNoise, qq * 7., q1 * 7., q2 * 7.), grit);
  #endif
  alb *= mix(1., .62 + .5 * g.r + .34 * g2.g, .85 * rough + .15 * metal);
  float crack = smoothstep(.024, .0, abs(g.b * .6 + g2.r * .4 - .5)) * smoothstep(.45, .6, g.g) * stone;
  alb *= (1. - .38 * crack) * mix(1., .66 + .66 * g3.g, stone * .8) * mix(1., .42 + 1.16 * smoothstep(.25, .8, g3.r * .6 + g2.b * .4), leaf);
  N = unit(N + (vec3(g2.b, g2.r, g2.g) - .5) * .34 * rough + (vec3(g3.b, g3.r, g3.g) - .5) * (.42 * stone + .7 * leaf) * rough);
  #ifdef RICH
  float close = smoothstep(46., 16., distance(vP, cameraPosition)) * rough * (1. - thin); const mat2 R1 = mat2(.829, .559, -.559, .829) * 11.3, R2 = mat2(.454, -.891, .891, .454) * 17.9;
  vec4 g4 = (texture2D(uNoise, R1 * q.zy) + texture2D(uNoise, R2 * q.zy + .37).gbra) * .5 * b.x + (texture2D(uNoise, R1 * q.xz) + texture2D(uNoise, R2 * q.xz + .37).gbra) * .5 * b.y + (texture2D(uNoise, R1 * q.xy) + texture2D(uNoise, R2 * q.xy + .37).gbra) * .5 * b.z; g4 = clamp((g4 - .5) * 1.5 + .5, 0., 1.); float turf = smoothstep(.02, .10, alb.g - max(alb.r, alb.b) * .92) * (1. - stone * .5);
  alb *= mix(1., .58 + .84 * g4.r, close * .8) * mix(1., .55 + 1.15 * smoothstep(.3, .72, g4.g * .6 + g3.b * .4), close * turf); N = unit(N + (vec3(g4.b, g4.r, g4.g) - .5) * close * (.42 + .4 * turf));
  #endif
  } else alb *= .85;
  #else
  alb *= mix(1., .55 + .8 * g.r, .85 * rough); N = unit(N + (g.gbr - .5) * .3 * rough);
  #endif
  #endif
  float moon = vMoon;
  #ifdef RICH
  if (uClip < -1. && sleek < .5) {                                                  // smooth leaves would show the grain of these samples
    vec4 m = uMoonMat * vec4(vP + unit(vN) * .12, 1.); float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.2))) * 43758.5) * 6.28; moon = 0.;
    for (int i = 0; i < 6; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + .5) / 6.) * .0016; moon += step(m.z - .0014, texture(uMoonMap, m.xy + vec2(cos(a), sin(a)) * r).r); } moon /= 6.;
  }
  #endif
  float up = N.y * .5 + .5, day = mix(1.25, .90, uDusk);
  #ifdef INST
  day *= 1. + .70 * uDeep;                                                       // what one plays with must be easy to find in the glowing night
  #endif
  vec3 L = mix(vec3(.070, .046, .090), vec3(.185, .150, .335), up * up) * (ao * ao * .4 + ao * .6) * day;
  L += vec3(.110, .110, .225) * max(dot(N, vec3(.22, .36, .90)), 0.) * ao * mix(1., .8, uDusk);      // the dark side of the sky, behind us
  float md = dot(N, uMoonDir); L += MOON * mix(1.30, .45, uDusk) * smoothstep(-.15, 1., md) * moon * (.45 + .55 * ao);
  float through = pow(max(dot(-V, uMoonDir), 0.), 3.) * thin; L += MOON * vec3(1.1, .9, .35) * through * mix(1.1, .3, uDusk) * (.3 + .7 * moon) * ao;                // light through leaves
  vec3 spec = vec3(0.); float vis[4]; vis[0] = vVis.x; vis[1] = vVis.y; vis[2] = vVis.z; vis[3] = vVis.w;
  for (int i = 0; i < 4; i++) {
    if (i >= uLamps) break;
    vec3 d = uLampPos[i] - vP; float r2 = dot(d, d); vec3 l = d * inversesqrt(r2);
    float w = max((dot(N, l) + mix(.3, .7, thin)) / mix(1.3, 1.7, thin), 0.) * vis[i] / (1. + r2 * .085);
    L += uLampCol[i] * w * (.45 + .55 * ao);
    spec += uLampCol[i] * pow(max(dot(N, normalize(l + V)), 0.), 40.) * vis[i] / (1. + r2 * .05);
  }
  vec4 lm = lightAt(vP.xz); lm /= 1. + .75 * max(luma(lm.rgb), lm.a * .5); float lx = lightAt(vP.xz + vec2(.7, 0.)).a, lz = lightAt(vP.xz + vec2(0., .7)).a;
  vec3 from = normalize(vec3((lx - lm.a) * 4., .55, (lz - lm.a) * 4.));
  float hgt = exp(-abs(vP.y - 2.6) * .30), soft = .35 + .65 * max(dot(N, from), 0.);
  L += (lm.rgb * .95 + vec3(1., .52, .32) * lm.a * .34) * hgt * soft * (.35 + .65 * ao);
  L /= 1. + .17 * luma(L);
  vec3 c = alb * L * (1. - metal * .80);
  // roots, carved bands and the drops at the ends of hanging roots: teal light that walks slowly outwards and wakes up near a beam or a flower
  float walk = .5 + .5 * sin(uTime * .9 - length(vP.xz - uHeart.xz) * .55 - vP.y * .8), near = min(luma(lm.rgb) * .9 + lm.a * .55, 1.6), beat = (.24 + .34 * walk * walk) * mix(.75, 1.25, uDusk) + near * .75 + uWake * (.35 + .45 * walk); beat *= 1. + .55 * uDeep;
  c += VEIN * living * beat;
  c += VEIN * .055 * beat * exp(-max(vP.y, 0.) * .9) * (1. - living) * (1. - metal) * ao;                       // and the roots shine a little on what grows round them
  vec3 r = reflect(-V, N); float fr = graze(N, V, 4.); vec3 above = skyBase(vec3(r.x, max(r.y, 0.), r.z)); above = mix(above, vec3(1.02, .96, .80) * luma(above), metal * .72);              // brass stays gold, also under a red sky
  vec3 env = mix(vec3(.040, .040, .070), above * 1.1, smoothstep(-.25, .30, r.y)) + (lm.rgb * .9 + vec3(1., .52, .32) * lm.a * .5) * hgt * mix(.5, .12 + .6 * pow(max(dot(r, from), 0.), 3.), metal);
  float ms = pow(max(dot(N, normalize(uMoonDir + V)), 0.), mix(12., 90., gloss));
  c += (env * mix(.05 + .5 * fr, 1., metal) * mix(vec3(1.), mix(alb * 1.9, vec3(1., .80, .44) * luma(alb) * 2.7, .5), metal) * gloss * 1.25 + (MOON * ms * 1.1 * moon + spec * 1.3) * gloss * mix(vec3(.5), alb * 2., metal)) * ao;
  c += skyBase(vec3(uMoonAt.x, .02, -1.)) * graze(N, V, 3.) * mix(.22, .34, thin) * ao * up * (.4 + .6 * moon);                       // rim of evening light
  if (emit > .97) { float k = luma(lm.rgb) * 1.6 + lm.a * .8; c += alb * (.12 + min(k, 1.6)); }
  else if (emit > .42) {
    #ifndef SHADED
      float order = vInst.y, late = 0.;
    #else
      float order = clamp(length(vP.xz - uHeart.xz) / 34. + fract(sin(dot(floor(vP * 1.6), vec3(12.99, 78.2, 37.7))) * 43758.5) * .10, 0., .96), late = step(.55, fract(sin(dot(floor(vP * 1.6), vec3(39.3, 11.1, 83.2))) * 24634.63)) * .34;       // some lights in the tower never go out
    #endif
    float win = max(uWin, step(order, 1.) * (order + (uWoke.z - length(vP.xz - uWoke.xy)) / 34.));      // uWoke: the wave of light that runs outwards from the last lamp
    float on = max(smoothstep(order, order + .035, win), late * step(0., order)), pop = on * (1. + .8 * exp(-max(win - order, 0.) * 26.) * step(.001, win));
    c = mix(alb * vec3(.06, .05, .08) + min(env, vec3(.3)) * .10, pow(alb, vec3(1.25)) * vec3(3.4, 2.2, 1.35) * pop, on);
  }
  #ifdef TOUCH
    c += (alb * .8 + .12) * vec3(1.7, 1.0, .40) * vInst.x * (.16 + 1.5 * graze(N, V, 2.) + .7 * max(N.y, 0.));
  #endif
  c = air(c, vP, .55);
  gl_FragColor = vec4(c, 1.);
}`;

const WATER_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform sampler2D uReflect, uRipple, uShore; uniform vec2 uScreen; uniform vec3 uMoonDir; uniform vec4 uWave;     // uWave: a ring of light that runs out from (x, y), how far it is, how strong
void main() {
  vec3 v = vP - cameraPosition; float d = length(v); vec3 V = v / d;
  vec2 p = vP.xz; float t = uTime;
  vec2 n = (texture2D(uNoise, p * .060 + vec2(t * .006, t * .009)).rg + texture2D(uNoise, p * .15 + vec2(-t * .010, t * .006)).gb - 1.) * .5;
  // almost no wind: only here and there a breath of air makes the mirror rough
  float breath = smoothstep(.52, .74, texture2D(uNoise, p * vec2(.012, .026) + vec2(t * .0035, -t * .002)).r); vec2 slope = n * mix(.10, .42, breath);
  vec2 uvm = mapUv(p), rim = smoothstep(vec2(0.), vec2(.05), uvm) * smoothstep(vec2(1.), vec2(.95), uvm); float inside = rim.x * rim.y;       // the maps from above fade out at their edges
  vec2 ring = texture2D(uRipple, uvm).rg * inside; slope += ring;
  float shore = texture2D(uShore, uvm).r * inside;
  vec2 suv = gl_FragCoord.xy / uScreen; suv.y = 1. - suv.y;
  float stretch = 1. / (1. + d * .030); vec2 fine = texture2D(uNoise, p * vec2(.55, 1.25) + vec2(t * .02, -t * .03)).rg - .5;
  vec2 off = vec2((slope.x - ring.x) * .012 + fine.x * .010 * breath + ring.x * .045, (slope.y - ring.y) * .034 + fine.y * (.008 + .040 * breath) + ring.y * .10) * stretch;
  float len = mix(.010, .028, breath) * stretch; vec3 r = texture2D(uReflect, suv + off + vec2(0., -len)).rgb * .24 + texture2D(uReflect, suv + off * .7).rgb * .46 + texture2D(uReflect, suv + off + vec2(0., len)).rgb * .30;
  vec3 N = normalize(vec3(-slope.x * .55, 1., -slope.y * .55)); float c1 = 1. - max(dot(N, -V), 0.);
  float fr = mix(.46, 1., pow(c1, 2.4));
  vec4 lm = lightAt(p);
  vec3 lit = lm.rgb + vec3(1., .46, .27) * lm.a * .42; lit /= 1. + 1.1 * luma(lit);
  vec3 deep = mix(vec3(.010, .026, .058), vec3(.012, .070, .092), smoothstep(-.4, .6, n.x + n.y + .5 * shore));
  deep += lit * vec3(.090, .058, .052) + VEIN * .055 * shore * shore * (.7 + .3 * sin(t * .9 - length(p - vec2(uMap.x + uMap.z * .5, -20.)) * .5));
  vec3 c = deep * (1. - fr * .8) + r * fr * vec3(.96, .93, 1.);
  if (max(lit.r, lit.g) > .004) { vec2 tiny = (texture2D(uNoise, p * vec2(.9, 2.1) + vec2(-t * .03, t * .022)).gb - .5) * .55 + fine * .25; c += lit * pow(clamp(tiny.x * 1.1 + tiny.y * 1.3 + .20, 0., 1.), 3.) * 1.3; }          // only where light falls
  // rings glow: tiny living things light up where the water is touched
  float stir = length(ring); const mat2 A1 = mat2(.819, .574, -.574, .819) * .83, A2 = mat2(.391, -.921, .921, .391) * 1.97, A3 = mat2(.966, .259, -.259, .966) * .117; float cells = 0.; if (stir > .002 || uDeep > .01 || uWave.w > .001) cells = smoothstep(.47, .74, texture2D(uNoise, A1 * p + n * .3).r * .55 + texture2D(uNoise, A2 * p - n * .2).g * .55) * smoothstep(.30, .62, texture2D(uNoise, A3 * p + .3).b);
  c += VEIN * clamp(stir * 1.7, 0., 1.2) * (.20 + 1.45 * cells) * .54; c += lit * .30 * clamp(stir * 2.2, 0., 1.);
  if (uDeep > .01) { // gusts of wind run over the water, and where they touch it the sea glows; round every root and stone it never quite goes out
    vec2 g = p * vec2(.0135, .042) - vec2(t * .034, t * .006); float gust = smoothstep(.53, .82, texture2D(uNoise, g).r * .62 + texture2D(uNoise, g * 2.3 + .4).g * .38), row = texture2D(uNoise, p * vec2(.10, .62) - vec2(t * .10, t * .03)).r, crest = smoothstep(.54, .70, row) * (.35 + .65 * smoothstep(.40, .62, texture2D(uNoise, p * vec2(.33, 1.1) + t * .05).g));
    c += VEIN * uDeep * (gust * (crest * 1.05 + cells * .30 + .05) + .20 * cells * smoothstep(.10, .55, shore)) * mix(vec3(1.), vec3(.55, .80, 1.5), smoothstep(.45, .7, texture2D(uNoise, p * .013).b)); }
  float ahead = length(p - uWave.xy) - uWave.z, front = uWave.w * (ahead > 0. ? exp(-ahead * ahead * .9) : exp(ahead * .20));
  c += (VEIN * (.07 + 1.25 * cells) + vec3(1., .42, .50) * .16 * smoothstep(-9., 0., ahead)) * front * .85;
  float edge = smoothstep(.30, .52, shore + .06 * sin(t * .5 + p.x * 1.7 + p.y * 1.3) + (n.x - n.y) * .10) * (1. - smoothstep(.62, .80, shore));
  c += (VEIN * .13 + lit * .7) * edge * .34;
  gl_FragColor = vec4(air(c, vP, .70), 1.);
}`;

const SKY_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform float uStars;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vP - cameraPosition); vec3 c = skyBase(d); float h = max(d.y, 0.), az = atan(d.x, -d.z), sun = az - atan(uMoonAt.x, -uMoonAt.z);
  // long feathers of cloud that lean away from the sun; it still lights them from below
  vec2 q = vec2(sun * (1.0 + h * 3.), h * 6.2 - abs(sun) * .55); float w = texture2D(uNoise, q * vec2(.42, .55) + vec2(uTime * .0007, .13)).r, f = texture2D(uNoise, q * vec2(1.15, 2.6) + vec2(uTime * .0011, w * .22)).g * .55 + texture2D(uNoise, q * vec2(3.1, 7.4) - vec2(uTime * .0016, w * .3)).b * .30 + texture2D(uNoise, q * vec2(8., 19.) + w).r * .15;
  float body = smoothstep(.46, .76, f * .74 + w * .36) * smoothstep(.010, .030, h) * (1. - .75 * smoothstep(.10, .5, h)), below = texture2D(uNoise, q * vec2(1.15, 2.6) + vec2(uTime * .0011, w * .22 - .16)).g, lit = clamp((f - below * .55) * 2.2, 0., 1.);
  float warm = exp(-h * 15.) * (.30 + .70 * exp(-sun * sun * 3.)); vec3 fire = HAZE * vec3(1.10, .80, .95) + vec3(.030, .006, .02), ash = mix(MID, TOP, smoothstep(.02, .09, h)) * vec3(.74, .70, .90);
  c = mix(c, mix(ash, fire, clamp(lit * warm * 1.6, 0., 1.)), body * mix(.82, .55, uDusk));
  // a young moon, thin as a nail, with the evening star beside it; more stars from puzzle to puzzle
  vec3 moonAt = normalize(vec3(uMoonAt.x + ${look.crescent[0].toFixed(3)}, ${look.crescent[1].toFixed(3)} - uLift, -1.)), mx = normalize(cross(vec3(0., 1., 0.), moonAt)), my = cross(moonAt, mx); vec2 k = vec2(dot(d, mx), dot(d, my)) / .0165; float front = step(0., dot(d, moonAt)), disc = smoothstep(1.04, .95, length(k)) * front, dark = smoothstep(.90, 1.02, length(k - vec2(-.36, .30)));
  disc *= 1. - step(.01, uDeep); front *= 1. - step(.01, uDeep); c = mix(c, vec3(1.0, .92, .80) * 1.25, disc * dark); c += vec3(.10, .07, .10) * disc * (1. - dark) * .5 + vec3(1., .85, .75) * exp(-length(k) * 1.4) * .10 * front;
  vec2 e = k - vec2(3.1, 1.7); float star = exp(-dot(e, e) * 60.) * 3. + exp(-abs(e.x) * 9.) * exp(-abs(e.y) * 60.) * .5 + exp(-abs(e.y) * 9.) * exp(-abs(e.x) * 60.) * .5; c += vec3(1., .95, .90) * star * (.85 + .15 * sin(uTime * 2.3)) * front;
  vec2 sp = vec2(az, d.y) * 70., id = floor(sp), fr = fract(sp) - .5; float s = 0.;
  for (int i = 0; i < 2; i++) { vec2 o = id + float(i) * 57.; float g = hash(o); vec2 j = (vec2(hash(o + 3.1), hash(o + 7.7)) - .5) * .7; s += (pow(g, 9.) * 2.2 + step(.6, g) * .14 * step(.9, uStars)) * smoothstep(.09 + .05 * g, 0., length(fr - j)) * (.7 + .3 * sin(uTime * (1. + g * 2.) + g * 40.)); }
  c += vec3(.92, .90, 1.) * s * step(.9, uStars) * smoothstep(mix(.085, .020, uDusk), mix(.22, .090, uDusk), d.y) * mix(.55, 1.1, uDusk) * (1. - body);
  if (uDeep > .01) { // the milky way stands over the water, and now and then a star falls
    vec3 ax = normalize(vec3(.62, .55, .56)); float across = dot(d, ax) + .16, along = atan(dot(d, normalize(cross(ax, vec3(0., 1., 0.)))), dot(d, cross(ax, normalize(cross(ax, vec3(0., 1., 0.)))))); vec2 mw = vec2(along * 1.5, across * 2.2); float dust = texture2D(uNoise, mw * vec2(.9, 1.3)).r * .55 + texture2D(uNoise, mw * vec2(2.3, 3.4) + .3).g * .30 + texture2D(uNoise, mw * vec2(6., 9.)).b * .15, band = exp(-across * across * 26.), lane = smoothstep(.28, .78, dust + .10 - .5 * exp(-across * across * 260.));
    c += (vec3(.30, .26, .52) * .40 + vec3(.95, .62, .55) * .16 * exp(-across * across * 90.)) * band * lane * smoothstep(.0, .16, d.y) * uDeep * .95; vec2 fs = vec2(along, across) * 210.; float g2 = hash(floor(fs)); c += vec3(.95, .95, 1.) * step(.955, g2) * smoothstep(.42, .0, length(fract(fs) - .5)) * band * (.35 + 4. * fract(g2 * 97.)) * .30 * uDeep * step(.9, uStars) * smoothstep(.02, .14, d.y);
    float nr = floor(uTime / 5.3), u = fract(uTime / 5.3) * 5.3; vec2 m0 = vec2(uMoonAt.x + (hash(vec2(nr, 3.)) - .5) * 1.1, .20 + .22 * hash(vec2(nr, 9.))), md = normalize(vec2(hash(vec2(nr, 5.)) - .5, -.42)), at = vec2(az, d.y) - m0 - md * u * .42; float tail = dot(at, -md), off = length(at + md * tail); c += vec3(.85, .95, 1.) * step(0., tail) * exp(-tail * 16.) * exp(-off * off * 260000.) * smoothstep(.62, .30, u) * smoothstep(0., .08, u) * 1.5 * step(.9, uStars) * step(.35, hash(vec2(nr, 1.))); }
  gl_FragColor = vec4(c, 1.);
}`;

const HILL_FRAG = COMMON + /* glsl */`
varying vec3 vP; varying float vK;
void main() {
  if (vP.y < uClip) discard;
  vec3 dir = normalize(vP - cameraPosition), sky = skyBase(vec3(dir.x, .012, dir.z)) * .84;                  // the same air that lies over the far water, so nothing shows where they meet
  float n = texture2D(uNoise, vP.xy * vec2(.017, .009)).r, m = texture2D(uNoise, vP.xy * vec2(.05, .021)).g;
  vec3 far = mix(vec3(.062, .022, .105), vec3(.040, .046, .098), smoothstep(.35, .75, m * .6 + n * .4)), c = mix(far, sky * vec3(.95, .85, 1.1), .16 + .34 * vK) * (.88 + .24 * n);
  c = mix(sky, c, smoothstep(-1., 9. + 24. * vK, vP.y));
  gl_FragColor = vec4(c, 1.);
}`;

// ───────────────────────── the lotus ─────────────────────────
// Every petal is a small sheet, bent in the vertex shader: closed it leans over its neighbours, open it lies back like a hand. One drawing for the lamps, one for the small
// flowers on the water, one for the giant. position: (across -1..1, along 0..1, row 0 inner .. 1 outer). aPetal: its place on the ring, a random number, where its row starts.
const LOTUS_VERT = COMMON + /* glsl */`
attribute vec3 aPetal; attribute vec4 aBloom;           // aBloom: how far open, light in the heart, shade of pink, a phase
varying vec3 vP, vN, vHeart; varying vec4 vL; varying vec2 vQ; varying float vRow, vSize;
vec3 petal(float s, float t, float row, float az, float r, float open) {
  float o = clamp(open * 1.5 - (1. - row) * .5, 0., 1.12), a0 = mix(.80 + .05 * row, mix(.36, 1.50, row) + (r - .5) * .16, o), b = mix(-1.94 - .06 * row, mix(-.30, -.78, row), o) - .10 * o * (r - .5), L = mix(mix(1.06, .84, row), mix(1.02, 1.24, row), o) * mix(.93, 1.05, r), a = a0 + b * t;
  float x = .15 + .03 * row + (1. - o) * (.035 * row + .045 * r) * sin(3.14 * min(t * 1.15, 1.)) + L * (cos(a0) - cos(a)) / b, y = L * (sin(a) - sin(a0)) / b, W = mix(.24, .305, row) * mix(.86, 1., o) * (.42 + .62 * smoothstep(0., .52, t)) * pow(max(1. - pow(t, 3.4), 0.), .62), k = mix(1.25, .85, o), e = s * k;
  float side = W * sin(e) / k, inn = W * (1. - cos(e)) / k + .05 * o * sin(t * 9. + r * 9.) * s * s * W; vec2 nrm = vec2(-cos(a), sin(a));      // nrm: towards the heart, in the plane (outwards, up)
  x += nrm.x * inn; y += nrm.y * inn; float c = cos(az), sn = sin(az); return vec3(sn * x + c * side, y - .56, c * x - sn * side);
}
void main() {
  float open = aBloom.x + .012 * sin(uTime * 1.1 + aBloom.w * 6. + aPetal.x) * aBloom.x, e = .03; vec3 p = petal(position.x, position.y, position.z, aPetal.x, aPetal.y, open), ds = petal(position.x + e, position.y, position.z, aPetal.x, aPetal.y, open) - p; float dt = position.y > .9 ? -e : e; vec3 dl = (petal(position.x, position.y + dt, position.z, aPetal.x, aPetal.y, open) - p) * sign(dt);
  mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(p, 1.); vP = w.xyz; vN = mat3(m) * cross(dl, ds); vHeart = (m * vec4(0., .05, 0., 1.)).xyz; vSize = length(m[0].xyz); vQ = position.xy; vRow = position.z; vL = aBloom;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const LOTUS_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vHeart; varying vec4 vL; varying vec2 vQ; varying float vRow, vSize; uniform vec3 uMoonDir;
void main() {
  if (vP.y < uClip) discard;
  vec3 V = normalize(cameraPosition - vP), N = unit(vN); float face = dot(N, V) > 0. ? 1. : -1.; N *= face;                                // the outward side of the sheet is its back
  float t = vQ.y, s = vQ.x, edge = smoothstep(.70, 1., abs(s)), rib = .5 + .5 * cos(s * 26.), fine = texture2D(uNoise, vec2(s * .35 + vL.w, t * .16)).r;
  vec3 pale = vec3(1., .84, .82), rose = mix(vec3(.93, .21, .42), vec3(.80, .12, .50), vL.z), alb = mix(pale, rose, smoothstep(.22, 1.10, t + .20 * edge + .30 * (fine - .5)) * .94); alb = mix(alb, vec3(.86, .92, .55), smoothstep(.22, .0, t) * .55); alb *= .90 + .14 * rib * smoothstep(.02, .3, t);
  vec3 heart = vHeart - vP; float hd = length(heart) / vSize; vec3 hl = heart / max(length(heart), 1e-3); float k = vL.y, inner = max(dot(N, hl), 0.);
  float up = N.y * .5 + .5, day = mix(1.25, .70, uDusk); vec3 L = mix(vec3(.060, .034, .066), vec3(.140, .098, .240), up * up) * day + vec3(.066, .060, .140) * max(dot(N, vec3(.22, .36, .90)), 0.);
  L += MOON * mix(1.15, .45, uDusk) * (smoothstep(-.2, 1., dot(N, uMoonDir)) * .8 + pow(max(dot(-V, uMoonDir), 0.), 2.) * .9);
  vec4 lm = lightAt(vP.xz); lm /= 1. + .9 * max(luma(lm.rgb), lm.a * .5); float hgt = exp(-abs(vP.y - 2.6) * .30); L += (lm.rgb * .8 + vec3(1., .52, .34) * lm.a * .30) * hgt;
  // the light in the heart falls on the inside of the petals and shines through them
  float fall = 1. / (.35 + hd * hd * 1.7); vec3 warm = mix(vec3(1., .62, .34), vec3(1., .40, .42), smoothstep(.2, 1.1, hd)); L += warm * k * fall * (.65 * inner + .34 + .20 * edge) * 1.55;
  L /= 1. + .20 * luma(L); vec3 c = alb * L;
  c += mix(rose, vec3(1., .55, .36), .5) * k * (.10 + .34 * smoothstep(.75, .1, t)) * fall * .55;                                                       // glow of the flesh itself
  float asleep = (1. - smoothstep(0., .5, vL.x)); c *= mix(1., (.55 + .45 * smoothstep(.0, .6, t)) * (1. - .42 * smoothstep(.45, 1., abs(s))) * (1. - .30 * (1. - vRow) * smoothstep(1., .55, t)) * mix(1., mix(.52, .34, uDusk), step(4., vSize)), asleep);      // petals that lie over each other: dark seams c += rose * vec3(1.1, .9, 1.) * asleep * (.045 + .035 * sin(uTime * 1.3 + vL.w * 6.)) * smoothstep(1.2, .2, t) * step(vSize, 4.);              // a closed bud dreams
  vec3 r = reflect(-V, N); float fr = graze(N, V, 3.); c += skyBase(vec3(r.x, abs(r.y) * .6, r.z)) * (.03 + .42 * fr) + skyBase(vec3(uMoonAt.x, .02, -1.)) * fr * .30 * edge;
  #ifdef LAMP
  c = mix(c, vec3(luma(c)) * vec3(.70, 1., 1.), asleep * .45); c += vec3(.212, .791, .716) * asleep * (.20 + .34 * smoothstep(.95, .25, t) + .22 * pow(max(dot(N, V), 0.), 2.)) * (.88 + .12 * sin(uTime * 1.3));       // a lamp that waits: cool light inside, like the lamps of all other bays
  #endif
  #ifdef DULL
  c = mix(vec3(luma(c)), c, mix(.60, 1., clamp(vL.y * 1.6, 0., 1.)));                                                // the small ones do not compete with the lamps until light has found them
  #endif
  gl_FragColor = vec4(air(c, vP, .3), 1.);
}`;

// What comes from the harbour and only needs the air of this bay.
const theirs = base.HILL_FRAG.split('\nvarying')[0], out = {}; for (const k in base) out[k] = base[k].replace(theirs, COMMON);
// the painted world inside the mirrors: a lower, warmer sky
out.GLASS_FRAG = out.GLASS_FRAG.replace('HAZE * 1.9, MID * 1.5', 'HAZE * .85, MID * 1.1').replace('mix(HAZE * 1.15, MID * .55', 'mix(HAZE * .55, MID * .60').replace('rain * (.012 + .05 * edge) * (.4 + ray)', 'rain * (.050 + .15 * edge) * (.4 + ray)').replace('c *= 1. + .25 * vInst.x;', 'c += VEIN * uDeep * (.030 + .060 * smoothstep(.75, -.75, vObj.y)) + VEIN * uDeep * .16 * smoothstep(.70, .90, rad); c *= 1. + .25 * vInst.x;');      // and a crystal that waits already dreams of colours
return { ...out, SOLID_FRAG, WATER_FRAG, SKY_FRAG, HILL_FRAG, LOTUS_VERT, LOTUS_FRAG };
}
