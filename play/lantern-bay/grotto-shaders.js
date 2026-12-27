// How the Echo grotto looks: wet dripstone in indigo dark, moonlight that falls through a hole in the roof, black still water that mirrors everything, and glow-worms that turn the roof into a night sky.
// Same interface as shaders.js; what is not here (sprites, beams, the hint, the glass of the mirrors) comes from there. `look` holds the colours of the bay (linear light).
//
// Material codes in the vertices (written by dev/lantern-bay/grotto/shapes.py): aMat.x .06 rough rock, .12 dripstone, .20 leaves, .27 water of a pool, from .35 metal. aMat.z on dripstone: how much light goes through it (crystals .9); on pools the order in which they wake; elsewhere .5 a lamp that wakes, .75 a light that always burns.
// uWorm: the wave that wakes the glow-worms (x, z, how far, how strongly the front flashes). uWormK: how awake the roof is as a whole, 0..1. uPool: where moonlight lands (x, z, how wide, how strong). uHole: the opening in the roof (x, y, z, half width). uSong: a ring of light on the water that runs out from a singing shell (x, z, how far, how strong), uSongTint its colour.
import { colourShaders } from './colour.js';
import { shellShaders } from './shells.js';
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(5)).join(', ')})`;

const common = (look) => /* glsl */`
precision highp float;
uniform float uTime, uWake, uClip, uTide, uWormK, uDim, uFrugal;                        // uDim: how dark this night is (night tide). uFrugal: 1 on the lowest quality step: fewer looks at the noise
uniform vec3 uMoonAt, uHaze, uMid, uTop; uniform vec4 uMap, uWorm, uPool[3], uHole;
uniform sampler2D uLight, uNoise;
#define HAZE uHaze
#define MID uMid
#define TOP uTop
const vec3 MOON = ${v3(look.moon)}, WORM = vec3(.10, .80, .86), EMBER = vec3(.62, .33, .15);
vec3 unit(vec3 v) { return v / max(length(v), 1e-4); }
vec2 mapUv(vec2 p) { return (p - uMap.xy) / uMap.zw; }
vec4 lightAt(vec2 p) { return texture2D(uLight, mapUv(p)); }                  // rgb: beams and coloured lamps, a: warm lamps
float luma(vec3 c) { return dot(c, vec3(.25, .6, .15)); }
float graze(vec3 n, vec3 v, float k) { return pow(clamp(1. - dot(n, v), 0., 1.), k); }
/** The dark of the cave: a little lighter where the opening is. */
vec3 skyBase(vec3 d) {
  float h = d.y; vec3 c = mix(HAZE, MID, smoothstep(-.02, .20, h)); c = mix(c, TOP, smoothstep(.12, .60, h));
  float m = clamp(dot(unit(vec3(d.x, max(h, 0.), d.z)), uMoonAt), 0., 1.); m *= m; m *= m; c += MOON * (m * m * .030 + pow(m, 9.) * .085) * (1. - uDim);
  return c + WORM * uWormK * .030 * smoothstep(-.05, .35, h);
}
/** Moonlight lies in pools; between them there is only a breath of it. */
float moonAt(vec2 p) { float s = 0.; for (int i = 0; i < 3; i++) { vec2 d = (p - uPool[i].xy) / uPool[i].z; s += uPool[i].w * exp(-dot(d, d)); } return min(s, 1.6) * (1. - .85 * uDim); }
vec3 air(vec3 c, vec3 p, float mist) {
  vec3 v = p - cameraPosition; float d = length(v); vec3 dir = v / d; float far = 1. - exp(-pow(max(d - 30., 0.) * .0096, 1.3)); vec3 fogc = skyBase(vec3(dir.x, max(dir.y, .0) * .8 + .01, dir.z)) * 1.15; vec4 l = lightAt(p.xz);
  vec3 glow = l.rgb * vec3(.24, .18, .12) + vec3(1., .48, .17) * l.a * .20; glow /= 1. + 2.2 * luma(glow);
  float n = texture2D(uNoise, p.xz * .021 + vec2(uTime * .0035, uTime * .0015)).r * texture2D(uNoise, p.xz * .047 - vec2(uTime * .004, 0.)).g * 2.2, low = mist * exp(-max(p.y - uTide, 0.) * 1.25) * (.20 + .8 * smoothstep(.1, 1.5, n + .15)) * smoothstep(18., 56., d) * .8;
  c = mix(c, fogc * .9 + MOON * moonAt(p.xz) * .05 + glow * .7, low); return mix(c, fogc + glow * .14 * exp(-max(p.y, 0.) * .3), far);
}`;

export function grottoShaders(look, base) {
  const COMMON = common(look), swap = (s) => COMMON + s.slice(base.COMMON.length), hash = `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.2, 37.7))) * 43758.5453); }\n`;
  const SOLID_VERT = COMMON + 'uniform float uWind;\n' + base.SOLID_VERT.slice(base.SOLID_VERT.indexOf('attribute vec4 aCol'));

  // rock, dripstone, leaves, the water of the pools, wood and brass
  const SOLID_FRAG = COMMON + hash + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying float vMoon; varying vec2 vInst;
uniform vec3 uMoonDir, uLampPos[4], uLampCol[4]; uniform float uWin; uniform int uLamps; uniform highp sampler2D uMoonMap; uniform mat4 uMoonMat;
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP), alb = pow(clamp(vCol.rgb, 0., 1.), vec3(2.2)); float ao = clamp(vCol.a, 0., 1.);
  #ifdef INST
  ao = mix(1., ao, .72);
  #endif
  float code = vMat.x, gloss = vMat.y, emit = vMat.z, metal = step(.35, code) * code, drip = step(.09, code) * step(code, .16), leaf = step(.17, code) * step(code, .23), water = step(.24, code) * step(code, .30), rock = step(.03, code) * step(code, .09);
  vec4 lm = lightAt(vP.xz); lm /= 1. + .75 * max(luma(lm.rgb), lm.a * .5); float pool = moonAt(vP.xz);
  if (water > .5) { // a bowl full of light: it wakes in its turn
    float on = smoothstep(emit, emit + .10, uWin), pop = exp(-max(uWin - emit - .06, 0.) * 9.) * on; vec2 q = vP.xz; vec2 n = texture2D(uNoise, q * .21 + vec2(uTime * .012, uTime * .009)).rg + texture2D(uNoise, q * .47 - vec2(uTime * .017, 0.)).gb - 1.; vec3 M = normalize(vec3(n.x * .16, 1., n.y * .16)), r = reflect(-V, M); float f = .10 + .90 * graze(M, V, 4.);
    vec3 c = skyBase(vec3(r.x, abs(r.y), r.z)) * f * 1.6 + vec3(.004, .030, .040) * (1. + 2. * n.x) + MOON * pow(max(dot(M, normalize(uMoonDir + V)), 0.), 160.) * pool * vMoon * 2. + (lm.rgb + vec3(1., .5, .2) * lm.a * .5) * .16;
    float caustic = smoothstep(.10, .0, abs(texture2D(uNoise, q * .33 + n * .10 + uTime * .013).r - .5)); c += vec3(.02, .62, .68) * (on * (.42 + .75 * caustic + .25 * sin(uTime * .9 + q.x)) + pop * 1.5 + .025); gl_FragColor = vec4(air(c, vP, .3), 1.); return;
  }
  // everything near the water is wet and dark, with a green breath
  float dry = vP.y - uTide, foot = smoothstep(.75, .30, dry) * (1. - leaf); alb = mix(alb, alb * vec3(.55, .80, .72), foot * .6) * (1. - .45 * smoothstep(.34, .08, dry)); gloss += .55 * smoothstep(.55, .10, dry) * (1. - metal);
  #ifndef PLAIN
  vec3 b = abs(N); b /= b.x + b.y + b.z; vec3 q = vP * .42; vec4 g = texture2D(uNoise, q.zy) * b.x + texture2D(uNoise, q.xz) * b.y + texture2D(uNoise, q.xy) * b.z;
  #ifdef FINE
  if (uClip < -1.) {
  mat2 A = drip > .5 ? mat2(2.3, .11, -.16, .62) : mat2(3.1, 0., 0., 3.1), B = drip > .5 ? mat2(4.1, -.55, .62, 1.35) : mat2(7., 0., 0., 7.); 
  #ifdef RICH
  vec4 g2 = texture2D(uNoise, A * q.zy) * b.x + texture2D(uNoise, q.xz * 3.1) * b.y + texture2D(uNoise, A * q.xy) * b.z, g3 = texture2D(uNoise, B * q.zy) * b.x + texture2D(uNoise, mat2(4.4, 1.9, -1.9, 4.4) * q.xz) * b.y + texture2D(uNoise, B * q.xy) * b.z;
  #else
  // on phones the fine grain comes only from the side that faces it most, and the finest not at all where it would be smaller than a point of the screen
  vec3 qx = dFdx(q), qy = dFdy(q); bool flat_ = b.y > max(b.x, b.z), side = b.x > b.z; vec2 qq = flat_ ? q.xz : side ? q.zy : q.xy, q1 = flat_ ? qx.xz : side ? qx.zy : qx.xy, q2 = flat_ ? qy.xz : side ? qy.zy : qy.xy; float grit = .88 * smoothstep(64., 50., distance(vP, cameraPosition)); mat2 K = flat_ ? mat2(3.1, 0., 0., 3.1) : A, F = flat_ ? mat2(4.4, 1.9, -1.9, 4.4) : B;
  vec4 g2 = mix(vec4(.5), textureGrad(uNoise, K * qq, K * q1, K * q2), .88), g3 = vec4(.5); if (grit > 0.) g3 = mix(g3, textureGrad(uNoise, F * qq, F * q1, F * q2), grit);
  #endif
  // on dripstone the grain runs down; slightly turned, or the tiles of the noise show like knitting
  alb *= mix(1., .62 + .5 * g.r + .34 * g2.g, .85 - metal * .5); float crack = smoothstep(.022, .0, abs(g.b * .6 + g2.r * .4 - .5)) * smoothstep(.45, .6, g.g) * rock; alb *= (1. - .30 * crack) * mix(1., .70 + .60 * g3.g, rock * .8 + drip * .45) * mix(1., .45 + 1.1 * smoothstep(.25, .8, g3.r), leaf);
  N = unit(N + (vec3(g2.b, g2.r, g2.g) - .5) * .34 * (1. - metal * .6) * (1. - .35 * drip) + (vec3(g3.b, g3.r, g3.g) - .5) * (.38 * rock + .22 * drip + .5 * leaf)); gloss *= mix(1., .55 + .9 * g2.b, drip + rock);
  #ifdef RICH
  float close = smoothstep(46., 14., distance(vP, cameraPosition)) * (1. - metal); const mat2 R1 = mat2(.829, .559, -.559, .829) * 11.3; vec4 g4 = texture2D(uNoise, R1 * q.zy) * b.x + texture2D(uNoise, R1 * q.xz) * b.y + texture2D(uNoise, R1 * q.xy) * b.z;
  alb *= mix(1., .62 + .76 * g4.r, close * (.8 * rock + .16 * drip)); N = unit(N + (vec3(g4.b, g4.r, g4.g) - .5) * close * (.40 * rock + .10 * drip));
  #endif
  } else alb *= .85;
  #else
  alb *= mix(1., .55 + .8 * g.r, .85 - metal * .5); N = unit(N + (g.gbr - .5) * .3 * (1. - metal * .6));
  #endif
  #endif
  float moon = vMoon;
  #ifdef RICH
  if (uClip < -1.) { vec4 m = uMoonMat * vec4(vP + unit(vN) * .12, 1.); float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.2))) * 43758.5) * 6.28; moon = 0.; for (int i = 0; i < 6; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + .5) / 6.) * .0011; moon += step(m.z - .0012, texture2D(uMoonMap, m.xy + vec2(cos(a), sin(a)) * r).r); } moon /= 6.; }
  #endif
  float up = N.y * .5 + .5, md = dot(N, uMoonDir); vec3 L = mix(vec3(.036, .034, .078), vec3(.074, .132, .205), up * up) * (ao * ao * .35 + ao * .65) * (1. - .25 * uDim);
  L += vec3(.058, .080, .140) * max(dot(N, vec3(.28, .38, .88)), 0.) * ao;                                          // a soft fill from our side
  L += MOON * (.16 + 1.75 * pool) * smoothstep(-.18, 1., md) * mix(.35, 1., moon) * (.5 + .5 * ao);
  L += WORM * uWormK * (.08 + .34 * up * up) * ao * (.7 + .6 * texture2D(uNoise, vP.xz * .05 + uTime * .004).g);   // what the roof sends down when it is awake
  vec3 spec = vec3(0.), thru = vec3(0.); float vis[4]; vis[0] = vVis.x; vis[1] = vVis.y; vis[2] = vVis.z; vis[3] = vVis.w;
  for (int i = 0; i < 4; i++) { if (i >= uLamps) break; vec3 d = uLampPos[i] - vP; float r2 = dot(d, d); vec3 l = d * inversesqrt(r2); float w = max((dot(N, l) + .3) / 1.3, 0.) * vis[i] / (1. + r2 * .085); L += (uLampCol[i] + EMBER) * w * (.45 + .55 * ao);                 // a lamp that waits has an ember in it, and the stone round it is warm
    spec += uLampCol[i] * pow(max(dot(N, normalize(l + V)), 0.), 40.) * vis[i] / (1. + r2 * .05); thru += uLampCol[i] / (1. + r2 * .16); }
  float lx = lightAt(vP.xz + vec2(.7, 0.)).a, lz = lightAt(vP.xz + vec2(0., .7)).a; vec3 from = normalize(vec3((lx - lm.a) * 4., .55, (lz - lm.a) * 4.)); float hgt = exp(-abs(vP.y - 2.6) * .30), soft = .35 + .65 * max(dot(N, from), 0.);
  L += (lm.rgb * .95 + vec3(1., .56, .24) * lm.a * .34) * hgt * soft * (.35 + .65 * ao); L /= 1. + .17 * luma(L); vec3 c = alb * L * (1. - metal * .80);
  // light goes a little way into dripstone, and right through a crystal
  float gem = smoothstep(.80, .90, emit) * drip, deep = drip * emit * (1. - gem); vec3 warm = alb * alb * 1.2 + alb * vec3(.20, .08, .04); c += warm * deep * (thru * .22 + (lm.rgb + vec3(1., .5, .2) * lm.a * .5) * hgt * .22 + MOON * pool * moon * max(-md, 0.) * .5) * (.4 + .6 * ao);
  vec3 r = reflect(-V, N); float fr = graze(N, V, 4.); vec3 env = mix(vec3(.018, .034, .060), skyBase(vec3(r.x, max(r.y, 0.), r.z)) * 1.3 + MOON * .10 * smoothstep(.55, 1., dot(r, uMoonDir)) * (.3 + pool), smoothstep(-.25, .35, r.y)) + (lm.rgb * .9 + vec3(1., .56, .24) * lm.a * .5) * hgt * mix(.5, .12 + .6 * pow(max(dot(r, from), 0.), 3.), metal) + WORM * uWormK * .22 * smoothstep(.0, .8, r.y);
  float ms = pow(max(dot(N, normalize(uMoonDir + V)), 0.), mix(14., 110., clamp(gloss, 0., 1.))); c += (env * mix(.05 + .55 * fr, 1., metal) * mix(vec3(1.), alb * 1.9, metal) * gloss * 1.25 + (MOON * ms * (.35 + 2.4 * pool) * mix(.3, 1., moon) + spec * 1.3) * gloss * mix(vec3(.5), alb * 2., metal)) * ao;
  c += skyBase(vec3(0., .1, -1.)) * fr * .30 * ao * up + MOON * pool * fr * .16 * moon * step(metal, .1);
  if (gem > 0.) { float facet = pow(max(dot(N, V), 0.), 3.), k = min(luma(thru) * .8 + luma(lm.rgb) * .5 + lm.a * .4, 1.6) + uWake * .45 + pool * .30; c += gem * (alb * (.10 + .55 * facet) * (.18 + k) + (alb * .5 + .3) * fr * (.25 + .9 * k)); }
  if (rock + drip + leaf < .5 && emit > .02) { // lamps on boats and stages
    float on = emit > .7 ? 1. : step(vInst.y, 0.) ; c = mix(alb * .10 + min(env, vec3(.3)) * .10, pow(alb, vec3(1.25)) * vec3(3.4, 2.5, 1.65) * (.92 + .10 * sin(uTime * 9. + vP.x * 7.)), on); }
  #ifdef TOUCH
    c += (alb * .8 + .12) * vec3(1.7, 1.0, .40) * vInst.x * (.16 + 1.5 * graze(N, V, 2.) + .7 * max(N.y, 0.));
  #endif
  gl_FragColor = vec4(air(c, vP, .62), 1.);
}`;

  // black water, still as glass: it doubles the roof, and only rings disturb it
  const WATER_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform sampler2D uReflect, uRipple, uShore; uniform vec2 uScreen; uniform vec4 uSong; uniform vec3 uSongTint;
void main() {
  vec3 v = vP - cameraPosition; float d = length(v); vec3 V = v / d; vec2 p = vP.xz; float t = uTime;
  vec2 n = (texture2D(uNoise, p * .075 + vec2(t * .006, t * .009)).rg + texture2D(uNoise, p * .19 + vec2(-t * .010, t * .006)).gb - 1.) * .5; float calm = mix(.34, .10, smoothstep(12., 70., d)); vec2 slope = n * calm;
  vec2 uvm = mapUv(p); float inside = step(0., uvm.x) * step(uvm.x, 1.) * step(0., uvm.y) * step(uvm.y, 1.); vec2 ring = texture2D(uRipple, uvm).rg * inside; slope += ring; float shore = texture2D(uShore, uvm).r * inside;
  vec2 suv = gl_FragCoord.xy / uScreen; suv.y = 1. - suv.y; float stretch = 1. / (1. + d * .030); vec2 fine = texture2D(uNoise, p * vec2(.40, .95) + vec2(t * .014, -t * .020)).rg - .5;
  vec2 off = vec2((slope.x - ring.x) * .010 + fine.x * .006 + ring.x * .045, (slope.y - ring.y) * .034 + fine.y * .020 + ring.y * .10) * stretch; float len = .013 * stretch; vec3 r = texture2D(uReflect, suv + off * .8).rgb; if (uFrugal < .5) r = r * .44 + (texture2D(uReflect, suv + off + vec2(0., -len)).rgb + texture2D(uReflect, suv + off + vec2(0., len)).rgb) * .28;
  vec3 N = normalize(vec3(-slope.x * .55, 1., -slope.y * .55)); float fr = mix(.42, 1., pow(1. - max(dot(N, -V), 0.), 2.4)); vec4 lm = lightAt(p); vec3 lit = lm.rgb + vec3(1., .52, .19) * lm.a * .42; lit /= 1. + 1.1 * luma(lit); float pool = moonAt(p);
  // the body of the water: nearly nothing, a little green where a light goes in
  vec3 deep = vec3(.0025, .0085, .0150) + lit * vec3(.045, .058, .046) + MOON * pool * vec3(.05, .10, .11) + vec3(.004, .022, .026) * shore * (.5 + .7 * luma(lit)) + WORM * uWormK * .012; vec3 c = deep * (1. - fr * .75) + r * fr * vec3(.93, .97, 1.);
  if (max(lit.r, lit.g) > .004) { vec2 tiny = (texture2D(uNoise, p * vec2(.9, 2.1) + vec2(-t * .03, t * .022)).gb - .5) * .55 + fine * .25; c += lit * pow(clamp(tiny.x * 1.1 + tiny.y * 1.3 + .16, 0., 1.), 3.) * 1.5; }
  if (pool > .02) { float spark = smoothstep(.62, .80, texture2D(uNoise, p * vec2(.7, 1.9) + vec2(t * .017, -t * .011)).r * .6 + texture2D(uNoise, p * vec2(1.7, 3.1) - vec2(t * .02, 0.)).g * .5); c += MOON * spark * pool * .55; }                             // moonlight glitters where it lands
  c += (lit * .35 + MOON * .10 + WORM * uWormK * .20) * clamp(length(ring) * 2.2, 0., 1.);
  float edge = smoothstep(.32, .52, shore + .06 * sin(t * .6 + p.x * 1.7 + p.y * 1.3)) * (1. - smoothstep(.62, .80, shore)); c += (vec3(.030, .090, .110) + lit * .8 + MOON * pool * .3) * edge * .40;
  if (uDim > .01) { // when the moon has gone the water itself begins to glow: along every shore, and wherever something touches it
    float grain = texture2D(uNoise, p * .33 + vec2(t * .006, -t * .004)).r * .55 + texture2D(uNoise, mat2(.80, -.60, .60, .80) * p * .71 - vec2(0., t * .008)).g * .55, cells = smoothstep(.50, .78, grain), rim = smoothstep(.18, .50, shore + .05 * sin(t * .5 + p.x * .9)) * (1. - smoothstep(.62, .82, shore)); float touch = clamp(length(ring) * 3.2, 0., 1.4);
    c += WORM * uDim * (rim * (.10 + .75 * cells) * .55 + touch * (.18 + 1.2 * cells) + cells * luma(lit) * .25 + smoothstep(.70, .95, grain) * .05); }
  { float a = length(p - uSong.xy) - uSong.z; if (uSong.w > .001) { float w = (exp(-a * a * 2.6) + .5 * exp(-(a + 1.5) * (a + 1.5) * 4.) + .25 * exp(-(a + 2.9) * (a + 2.9) * 5.)) * smoothstep(.0, 2.5, uSong.z); c += uSongTint * w * uSong.w * .5 * (.35 + .65 * fr); } }              // a shell sings
  gl_FragColor = vec4(air(c, vP, .70), 1.);
}`;

  // what one sees through the hole: the night outside
  const SKY_FRAG = COMMON + hash + /* glsl */`
varying vec3 vP; uniform float uStars, uMoonSize, uRiver;                        // uRiver: how much brighter the river of stars has become
void main() {
  vec3 d = normalize(vP - cameraPosition), h = normalize(uHole.xyz - cameraPosition); vec3 side = normalize(cross(vec3(0., 1., 0.), -h)), up = cross(-h, side); vec2 q = vec2(dot(d, side), dot(d, up)) * length(uHole.xyz - cameraPosition) / uHole.w;       // q: -1..1 over the opening
  vec3 c = mix(MOON * .115 + vec3(.012, .022, .060), vec3(.010, .020, .062), clamp(length(q - vec2(-.45, -.10)) * .75, 0., 1.)); c = mix(c, c * .45, uDim);
  // a river of stars, from the lower left to the upper right
  float along = dot(q, normalize(vec2(.62, .78))), across = dot(q, normalize(vec2(-.78, .62))) + .10 * sin(along * 3.), dust = texture2D(uNoise, q * .42 + .3).r * .6 + texture2D(uNoise, q * 1.1).g * .4, milk = exp(-across * across * 9.) * smoothstep(.25, .8, dust); c += (vec3(.16, .15, .30) * milk + vec3(.26, .16, .24) * milk * milk * 1.4) * (.55 + .35 * uDim + 1.3 * uRiver) + WORM * milk * uRiver * .35;
  vec2 s = q * 26.; float st = 0.; for (int i = 0; i < 3; i++) { vec2 id = floor(s) + float(i) * 57., f = fract(s) - .5; float k = hash(id), big = pow(k, 14.); vec2 o = (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .7; st += (big * (3.2 + 2.5 * uRiver) + step(.80 - .35 * milk, k) * .35) * smoothstep(.10 + .10 * big, 0., length(f - o)) * (.72 + .28 * sin(uTime * (1. + k * 2.) + k * 40.)); s = s * 1.7 + 3.1; } c += vec3(.86, .93, 1.) * st * mix(.10, 1., step(.9, uStars));
  // the moon, half behind the edge of the rock
  vec2 m = q - vec2(-.56, -.12); float r = length(m) / .235, seas = texture2D(uNoise, m * .9 + .37).r * .7 + texture2D(uNoise, m * 2.1 + .1).g * .5, disc = smoothstep(1.03, .96, r) * (1. - uDim); vec3 mc = vec3(.94, .97, .90) * (1.06 - .46 * smoothstep(.42, .74, seas)) * (.80 + .20 * sqrt(max(1. - r * r, 0.))); c = mix(c, mc * 1.12, disc); c += MOON * (.34 * exp(-max(r - 1., 0.) * 1.5) + .08 * exp(-r * .5)) * (1. - disc) * (1. - uDim);
  gl_FragColor = vec4(c, 1.);
}`;

  // roof and walls of the cave (grotto-roof.js). aRim: 1 where the rock is cut open round the hole
  const ROOF_VERT = COMMON + `attribute float aRim, aGlow; varying vec3 vP, vN; varying float vRim, vGlow; void main() { vP = position; vN = normal; vRim = aRim; vGlow = aGlow; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
  const ROOF_FRAG = COMMON + hash + /* glsl */`
varying vec3 vP, vN; varying float vRim, vGlow;
void main() {
  if (vP.y < uClip) discard; vec3 N = unit(vN), V = normalize(cameraPosition - vP), b = abs(N); b /= b.x + b.y + b.z; vec3 q = vP * .052; vec4 g = texture2D(uNoise, q.zy) * b.x + texture2D(uNoise, q.xz) * b.y + texture2D(uNoise, q.xy) * b.z, g2 = g.gbra;                    // in the reflection the coarse grain will do
  if (uClip < -1. && uFrugal < .5) { if (uFrugal < .1) g2 = texture2D(uNoise, q.zy * vec2(4.1, 2.3)) * b.x + texture2D(uNoise, q.xz * 3.7) * b.y + texture2D(uNoise, q.xy * vec2(4.1, 2.3)) * b.z; else { // phones: the fine grain only from the side that faces it most
    vec3 qx = dFdx(q), qy = dFdy(q); bool flat_ = b.y > max(b.x, b.z), side = b.x > b.z; vec2 k = flat_ ? vec2(3.7) : vec2(4.1, 2.3); g2 = mix(vec4(.5), textureGrad(uNoise, (flat_ ? q.xz : side ? q.zy : q.xy) * k, (flat_ ? qx.xz : side ? qx.zy : qx.xy) * k, (flat_ ? qy.xz : side ? qy.zy : qy.xy) * k), .9); } }
  N = unit(N + (vec3(g2.b, g2.r, g2.g) - .5) * .9 + (vec3(g.b, g.r, g.g) - .5) * .7); vec3 alb = mix(vec3(.085, .080, .120), vec3(.23, .185, .185), smoothstep(.35, .75, g.r * .6 + g2.g * .4)); alb *= .55 + .9 * g2.r; alb = mix(alb, vec3(.32, .30, .32), vRim * .5);
  vec3 to = uHole.xyz - vP; float far = length(to * vec3(1., 1., .8)) / uHole.w; float lit = exp(-pow(max(far - .75, 0.) * 1.05, 1.5)) * (.35 + .65 * max(dot(N, normalize(to)), 0.)); vec3 L = vec3(.050, .062, .120) * (.6 + .4 * N.y) + vec3(.045, .070, .110) * max(dot(N, V), 0.); L += MOON * (lit * .9 + vRim * 1.5 * max(dot(N, normalize(vec3(-.5, .4, -.9))) * .6 + .4, 0.)) * (1. - uDim);
  float wave = smoothstep(4., -12., length(vP.xz - uWorm.xy) - uWorm.z); L += WORM * vGlow * (.7 + .8 * g2.g) * (.62 + 2.1 * wave * uWormK) + WORM * .10 * wave * uWormK;                 // the rock shines where the glow-worms sit
  vec4 lm = lightAt(vP.xz); L += (lm.rgb + vec3(1., .5, .2) * lm.a * .4) * .5 * exp(-max(vP.y - 3., 0.) * .12); vec3 c = alb * L * 1.5; float wet = pow(max(dot(N, normalize(normalize(to) + V)), 0.), 22.); c += MOON * wet * lit * .35 * (1. - uDim); gl_FragColor = vec4(air(c, vP, .5), 1.);
}`;

  // glow-worms: a drop of blue light under the roof and the thread that hangs from it. iW: place, phase. iK: size, length of the thread, how early it wakes
  const WORM_VERT = COMMON + /* glsl */`
attribute vec4 iW; attribute vec3 iK; uniform float uWormUp;                          // iK: size, length of the thread, how thick they sit here
 varying vec2 vQ; varying float vL, vB; varying vec3 vC, vP;       // uWormUp: how far they have flown away (end of the night tide)
void main() {
  vec3 p = iW.xyz; float k = iW.w, a = length(p.xz - uWorm.xy) - uWorm.z + (k - .5) * 9.; float on = smoothstep(1., -3., a), flash = exp(-max(-a, 0.) * .16) * on * uWorm.w, rest = smoothstep(.30, .85, iK.z) * step(.35, fract(k * 7.31)) * .85 + step(.93, fract(k * 7.31)) * .45;            // asleep: a few points, and a faint glow where they sit close together
  vB = max(rest * (.55 + .45 * sin(uTime * (.4 + k) + k * 50.)), on * uWormK * (.62 + .38 * sin(uTime * (.5 + k * 1.3) + k * 60.)) * (.75 + 2.2 * pow(fract(k * 13.7), 2.))) + flash * 1.1;
  vC = mix(vec3(.10, .85, 1.), mix(vec3(.18, 1., .70), vec3(.32, .55, 1.), step(.5, fract(k * 3.3))), .55 * fract(k * 5.1));
  if (uWormUp > 0.) { float t = clamp(uWormUp * 1.5 - fract(k * 9.7) * .5, 0., 1.); t = t * t * (3. - 2. * t); float s = 6. * k + t * 7. + uTime * .3, w = (1. - t) * 14. * t; float along = (fract(k * 173.3) - .5) * 2.1, across = (fract(k * 317.7) + fract(k * 479.1) - 1.) * .34; vec3 to = uHole.xyz + vec3(vec2(.62, .78) * along + vec2(-.78, .62) * (across - .10 * sin(along * 3.)), -.35) * uHole.w * 1.12; p = mix(p, to, t) + vec3(cos(s), .3 * sin(s * 1.3), sin(s)) * w; vB = max(vB, .8 * step(.001, t)) * (1. + .6 * sin(t * 3.14)); }
  float dist = distance(p, cameraPosition), size = max(iK.x, dist * .00155); vB *= pow(iK.x / size, 1.2); vL = uWormUp > 0. ? 1. : iK.y / size; vec4 v = viewMatrix * vec4(p, 1.); vQ = vec2(position.x, position.y > 0. ? 1. : -vL); v.xy += vQ * size; vP = p; gl_Position = projectionMatrix * v; if (vB < .004) gl_Position = vec4(0., 0., 2., 1.);
}`;
  const WORM_FRAG = COMMON + /* glsl */`
varying vec2 vQ; varying float vL, vB; varying vec3 vC, vP;
void main() {
  if (vP.y < uClip) discard; float r = length(vQ), dot_ = exp(-r * r * 7.) * 1.5 + exp(-r * r * 60.) * 2.6, s = vQ.y / -vL, bead = .35 + .65 * smoothstep(.35, .0, abs(fract(-vQ.y * .42 + vP.x) - .5)), thread = step(vQ.y, 0.) * exp(-vQ.x * vQ.x * 34.) * (1. - s) * (1. - s) * bead * .42 * step(1.5, vL);
  float fog = exp(-max(distance(vP, cameraPosition) - 45., 0.) * .0085); gl_FragColor = vec4((vC * (dot_ + thread) + vec3(.35) * exp(-r * r * 60.)) * vB * fog, 1.);
}`;

  // shafts of moonlight. iA: where it comes through the hole, half width; iB: where it lands, half width; iC: strength, phase
  const SHAFT_VERT = COMMON + /* glsl */`
attribute vec4 iA, iB; attribute vec2 iC; varying vec2 vQ; varying vec2 vC; varying vec3 vP;
void main() { float h = position.y * .5 + .5; vec3 p = mix(iB.xyz, iA.xyz, h), dir = normalize(iA.xyz - iB.xyz), side = normalize(cross(dir, cameraPosition - p)); p += side * position.x * mix(iB.w, iA.w, h); vQ = vec2(position.x, h); vC = iC; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
  const SHAFT_FRAG = COMMON + /* glsl */`
varying vec2 vQ; varying vec2 vC; varying vec3 vP;
void main() {
  if (vP.y < uClip) discard; float x = vQ.x, n = texture2D(uNoise, vec2(x * .22 + vC.y, uTime * .007 + vC.y)).r * .6 + texture2D(uNoise, vec2(x * .6 - uTime * .004, vC.y * 3. + uTime * .009)).g * .5, a = smoothstep(.30, .80, n) * pow(max(1. - x * x, 0.), 1.4), dust = .70 + .6 * texture2D(uNoise, vP.xy * .06 + vec2(0., uTime * .008)).b;
  gl_FragColor = vec4(MOON * a * dust * smoothstep(.0, .22, vQ.y) * smoothstep(1., .90, vQ.y) * (.45 + .55 * vQ.y) * vC.x * (1. - uDim), 1.);
}`;

  // She who swims below. aInst: where in the beat, how visible. Under the water she is drawn at the depth of the water's face, or it would hide her
  const MANTA_VERT = COMMON + /* glsl */`
attribute vec4 aCol, aMat; attribute vec2 aInst; varying vec3 vP, vN, vObj; varying vec4 vCol, vMat; varying float vShow;
void main() {
  vec3 p = position, n = normal; float s = abs(p.z) / 5.4, a = mix(.17, .40, smoothstep(-1.5, 3., instanceMatrix[3].y)) * pow(s, 1.35) * sin(aInst.x - s * 1.25) + .10 * s; p.y += a * abs(p.z); n = normalize(n + vec3(0., 0., -sign(p.z) * a * 1.2)); p.x -= .25 * s * abs(sin(aInst.x - s)); if (p.x < -2.) p.z += .10 * (p.x + 2.) * sin(aInst.x * .7 + p.x * .5);
  vObj = position; vCol = aCol; vMat = aMat; vShow = aInst.y; vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz; vN = mat3(instanceMatrix) * n; vec4 q = projectionMatrix * viewMatrix * w;
  if (vP.y < .02) { vec3 f = cameraPosition + (vP - cameraPosition) * ((cameraPosition.y - .03) / (cameraPosition.y - vP.y)); vec4 k = projectionMatrix * viewMatrix * vec4(f, 1.); q.z = k.z / k.w * q.w; } gl_Position = q;
}`;
  const MANTA_FRAG = COMMON + hash + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat; varying float vShow; uniform vec3 uMoonDir;
void main() {
  if (vP.y < uClip) discard; vec3 N = unit(vN), V = normalize(cameraPosition - vP); float s = abs(vObj.z) / 5.4, back = step(.75, vMat.z), below = step(vP.y, .0), deep = max(-vP.y, 0.);
  vec2 q = vec2(vObj.x + 1.3 * pow(s, 1.5) * 2., abs(vObj.z)); vec2 g = q * vec2(2.3, 1.75) + vec2(0., .3 * sin(q.x * 2.)), id = floor(g), f = fract(g) - .5; float h = hash(id + 3.), r = length(f - (vec2(hash(id), hash(id + 9.)) - .5) * .55), star = smoothstep(.16 + .13 * h, .02, r) * step(.35, h) * (.55 + .45 * sin(uTime * (1. + h * 2.) + h * 30.)); vec2 g2 = q * vec2(5.1, 4.3) + 7.; float dust = smoothstep(.34, .0, length(fract(g2) - .5)) * step(.62, hash(floor(g2) + 5.)) * .35;
  float line = smoothstep(.055, .0, abs(vObj.x - (1.45 - 3.35 * pow(s, 1.55)))) * step(.03, s) * step(s, .97), rib = smoothstep(.05, .0, abs(fract(q.x * .8 + s * .6) - .5) - .02) * smoothstep(.1, .5, s) * .10;     // light along the front of her wings
  float edge = smoothstep(.0, .5, 1. - s), show = vShow; vec3 light = WORM * 1.5 * (star * 1.6 + dust + rib) * (back * .8 + .35) * (.5 + .5 * edge) + mix(WORM, vec3(.7, .85, 1.), .4) * line * .9; float fr = graze(N, V, 2.2);
  if (below > .5) { // seen through black water: her stars, and a soft dark where she hides the roof's picture
    float dim = exp(-deep * .26), ripple = .8 + .4 * texture2D(uNoise, vP.xz * .16 + uTime * .03).r; float a = .80 * dim * show * (1. - smoothstep(.90, 1., s)); gl_FragColor = vec4(air((light * 3.2 + WORM * (.05 + .22 * pow(s, 2.) + .14 * smoothstep(.5, 0., abs(vObj.z))) + vec3(.006, .014, .034)) * dim * ripple * show, vec3(vP.x, 0., vP.z), .1) * step(.001, show), a); return; }
  vec3 alb = pow(vCol.rgb, vec3(2.2)) * (.8 + .4 * texture2D(uNoise, vObj.xz * .3).r), L = mix(vec3(.05, .07, .14), vec3(.10, .20, .32), N.y * .5 + .5) + MOON * 1.2 * max(dot(N, uMoonDir), 0.) + WORM * uWormK * (.25 + .25 * N.y) + lightAt(vP.xz).rgb * .5 * exp(-abs(vP.y - 3.) * .2) + vec3(1., .5, .2) * lightAt(vP.xz).a * .3 * exp(-vP.y * .12); vec3 c = alb * L * 1.05 + light * 2.2 + (MOON * .5 + WORM * .3) * fr * smoothstep(1., .72, s) + MOON * pow(max(dot(N, normalize(uMoonDir + V)), 0.), 40.) * .8; gl_FragColor = vec4(air(c, vP, .2), 1.);
}`;
  // bats: aInst.x where in the beat, aInst.y 0 asleep with folded wings, 1 flying; aMat.w how far out on a wing
  const BAT_VERT = SOLID_VERT.replace(/float sway = aMat\.w[\s\S]*?(?=vP = w\.xyz)/, '').replace('mat4 m = modelMatrix;', '{ float k = aMat.w, a = mix(1.35, sin(aInst.x) * .95, aInst.y); float z = p.z, o = max(abs(z) - .08, 0.); p.z = sign(z) * (abs(z) - o + o * cos(a) * mix(.45, 1., aInst.y)); p.y += o * sin(a) * step(.001, k) * mix(-.2, 1., aInst.y); } mat4 m = modelMatrix;');

  const GLOBE_COMMON = colourShaders(COMMON);
  return { COMMON, SOLID_VERT, SOLID_FRAG, WATER_FRAG, SKY_FRAG, HILL_FRAG: 'precision highp float; varying vec3 vP; varying float vK; void main() { gl_FragColor = vec4(vP * vK, 1.); }', ROOF_VERT, ROOF_FRAG, WORM_VERT, WORM_FRAG, SHAFT_VERT, SHAFT_FRAG, MANTA_VERT, MANTA_FRAG, BAT_VERT, GLASS_FRAG: swap(base.GLASS_FRAG), MIST_VERT: swap(base.MIST_VERT), MIST_FRAG: swap(base.MIST_FRAG), ...GLOBE_COMMON, ...shellShaders(COMMON) };
}
