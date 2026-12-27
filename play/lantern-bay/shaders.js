// All shaders of Lantern Bay. `look` holds the colours of a bay (linear light); everything else is shared by the bays.
import { SIGNS } from './colour.js';
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(5)).join(', ')})`;

export function shaders(look) {
const COMMON = /* glsl */`
precision highp float;
uniform float uTime, uWake, uClip;
uniform float uWind, uTide, uDawn; // 0 in a still night; the height of the water above its usual level; how far the sun is up
uniform vec3 uSunAt;
uniform vec3 uMoonAt;            // where the moon stands in the sky
uniform vec4 uMap;               // the part of the bay that the maps from above show: x, z, width, depth
uniform sampler2D uLight, uNoise;
uniform vec3 uHaze, uMid, uTop;   // the sky from the horizon up; it changes a little from puzzle to puzzle
#define HAZE uHaze
#define MID uMid
#define TOP uTop
const vec3 MOON = ${v3(look.moon)};
vec3 unit(vec3 v) { return v / max(length(v), 1e-4); }
vec2 mapUv(vec2 p) { return (p - uMap.xy) / uMap.zw; }
vec4 lightAt(vec2 p) { return texture2D(uLight, mapUv(p)); }                  // rgb: beams, a: lamps
float luma(vec3 c) { return dot(c, vec3(.25, .6, .15)); }
float graze(vec3 n, vec3 v, float k) { return pow(clamp(1. - dot(n, v), 0., 1.), k); }   // Fresnel-like: 1 at the rim
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.);
  float m = clamp(dot(unit(vec3(d.x, h, d.z)), uMoonAt), 0., 1.);
  vec3 haze = HAZE * mix(vec3(1.), vec3(1.55, 1.12, 1.20), uWake * .8);
  vec3 c = mix(haze, MID, smoothstep(0., .085, h));
  c = mix(c, TOP, smoothstep(.05, .30, h));
  c += MOON * (pow(m, 14.) * .035 + pow(m, 90.) * .085 + pow(m, 700.) * .20) * exp(-h * 1.5);
  if (uDawn > 0.) { float s = clamp(dot(unit(vec3(d.x, h, d.z)), uSunAt), 0., 1.); c += (vec3(1., .42, .16) * (pow(s, 5.) * .13 + pow(s, 40.) * .27) + vec3(1., .70, .36) * pow(s, 400.) * 1.0) * exp(-h * 3.2) * uDawn; }
  return c * mix(mix(.62, 1., uDawn), 1., smoothstep(-.6, .75, m));
}
// Air between the eye and a thing: far things melt into the sky, low things stand in mist, and light colours the mist.
vec3 air(vec3 c, vec3 p, float mist) {
  vec3 v = p - cameraPosition; float d = length(v); vec3 dir = v / d;
  float far = 1. - exp(-pow(max(d - 26., 0.) * .0115, 1.25));
  vec3 fogc = skyBase(vec3(dir.x, .004, dir.z));
  float n = texture2D(uNoise, p.xz * .021 + vec2(uTime * .0045, uTime * .002)).r * texture2D(uNoise, p.xz * .047 - vec2(uTime * .006, 0.)).g * 2.2;
  float low = mist * (1. - .5 * uWind) * exp(-max(p.y - uTide, 0.) * 1.35) * (.25 + .75 * smoothstep(.1, 1.5, n + .15)) * smoothstep(16., 52., d);
  vec4 l = lightAt(p.xz);
  vec3 glow = l.rgb * vec3(.24, .17, .11) + vec3(1., .46, .15) * l.a * .20; glow /= 1. + 2.2 * luma(glow);
  c = mix(c, fogc * .62 + glow * .75, low);
  return mix(c, fogc + glow * .16 * exp(-max(p.y, 0.) * .3), far);
}`;

// Everything made of stone, wood, brass, leaves and glass panes.
const SOLID_VERT = COMMON + /* glsl */`
attribute vec4 aCol, aMat;
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying float vMoon; varying vec2 vInst;
#ifdef INST
attribute vec2 aInst;            // x: 0..1 'being touched' or lit, y: order in which its windows wake
#endif
#ifdef SHADED
attribute float aBase; uniform sampler2D uSeen, uSeenMoon;                      // which lamps and how much moon every corner sees (shade.js)
#endif
#ifdef CUT
attribute vec2 aCut;             // where on its cut face a corner of the prism lies
#endif
#ifdef WHALE
uniform vec3 uBend;              // x: arch of the back, y: tail lift, z: tail beat
#endif
void main() {
  vec3 p = position, n = normal; vCol = aCol; vMat = aMat; vVis = vec4(1.); vMoon = 1.; vInst = vec2(0.); vObj = position;
  #ifdef SHADED
    int at = int(aBase) + gl_VertexID; ivec2 px = ivec2(at & 1023, at >> 10); vVis = texelFetch(uSeen, px, 0); vMoon = texelFetch(uSeenMoon, px, 0).r;
  #endif
  #ifdef CUT
    vVis.xy = aCut;
  #endif
  #ifdef WHALE
    float u = p.x / 11.; float t = max(-u, 0.);
    p.y += -uBend.x * u * u * 3.2 + uBend.y * t * t * 5.5 + uBend.z * t * t * 1.2;
    float s = -uBend.x * u * .58 - (uBend.y * t * 1.0 + uBend.z * t * .22);
    n = normalize(vec3(n.x - s * n.y, n.y + s * n.x, n.z));
  #endif
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = m * instanceMatrix;
  #endif
  #ifdef INST
    vInst = aInst;
  #endif
  vec4 w = m * vec4(p, 1.);
  float sway = aMat.w, gust = uWind * (.6 + .4 * sin(uTime * .55 + w.x * .12 + w.z * .07));                         // gusts run over the bay from left to right
  w.x += sway * (sin(uTime * 1.1 + w.x * .7 + w.z * .5) * .10 + sin(uTime * 2.7 + w.z * 2.1 + w.x) * (.035 + .09 * gust) + gust * (.34 + .16 * sin(uTime * 4.3 + w.x * 1.3 + w.y * 2.)));
  w.z += sway * sin(uTime * .9 + w.x * .9) * (.05 + .10 * gust);
  vP = w.xyz; vN = mat3(m) * n;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SOLID_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying float vMoon; varying vec2 vInst;
uniform vec3 uMoonDir, uLampPos[4], uLampCol[4], uHeart; uniform vec4 uWoke; uniform float uWin, uDark, uStorm; uniform int uLamps;   // uDark: share of windows that stay dark tonight
 uniform highp sampler2D uMoonMap; uniform mat4 uMoonMat;
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP);
  vec3 alb = pow(clamp(vCol.rgb, 0., 1.), vec3(2.2)); float ao = clamp(vCol.a, 0., 1.);   // clamp: edges of a triangle may overshoot
  #ifdef INST
  ao = mix(1., ao, .72);
  #endif
  float metal = vMat.x, gloss = vMat.y, emit = vMat.z;
  // the foot of everything in the water is dark, wet and a little green
  float dry = vP.y - uTide, foot = smoothstep(.62, .34, dry) * step(vMat.w, .02); alb = mix(alb, alb * vec3(.55, .82, .62), foot * .6) * (1. - .5 * smoothstep(.34, .10, dry)); gloss += (.55 * smoothstep(.42, .12, dry) + .30 * uWind * smoothstep(1.6, .3, dry)) * (1. - metal);
  #ifndef PLAIN
  // hand-made grain: the same noise from three sides, used for tone and for a slight bump
  vec3 b = abs(N); b /= b.x + b.y + b.z; vec3 q = vP * .42;
  vec4 g = texture2D(uNoise, q.zy) * b.x + texture2D(uNoise, q.xz) * b.y + texture2D(uNoise, q.xy) * b.z;
  float stone = step(.03, metal) * step(metal, .10); metal *= 1. - stone; float leaf = step(.13, vMat.w);
  #ifdef FINE
  if (uClip < -1.) {                                                                            // not in the reflection: nobody can see it there
  #ifdef RICH
  vec4 g2 = texture2D(uNoise, q.zy * 3.1) * b.x + texture2D(uNoise, q.xz * 3.1) * b.y + texture2D(uNoise, q.xy * 3.1) * b.z;
  vec4 g3 = texture2D(uNoise, q.zy * 7.) * b.x + texture2D(uNoise, q.xz * 7.) * b.y + texture2D(uNoise, q.xy * 7.) * b.z;
  #else
  // on phones the fine grain comes only from the side that faces it most, and the finest not at all where it would be smaller than a point of the screen
  vec3 qx = dFdx(q), qy = dFdy(q); bool flat_ = b.y > max(b.x, b.z), side = b.x > b.z; vec2 qq = flat_ ? q.xz : side ? q.zy : q.xy, q1 = flat_ ? qx.xz : side ? qx.zy : qx.xy, q2 = flat_ ? qy.xz : side ? qy.zy : qy.xy; float grit = .88 * smoothstep(64., 50., distance(vP, cameraPosition));
  vec4 g2 = mix(vec4(.5), textureGrad(uNoise, qq * 3.1, q1 * 3.1, q2 * 3.1), .88), g3 = vec4(.5); if (grit > 0.) g3 = mix(g3, textureGrad(uNoise, qq * 7., q1 * 7., q2 * 7.), grit);
  #endif
  alb *= mix(1., .62 + .5 * g.r + .34 * g2.g, .85 - metal * .5);
  float crack = smoothstep(.022, .0, abs(g.b * .6 + g2.r * .4 - .5)) * smoothstep(.45, .6, g.g) * stone;                 // hair cracks in the rock
  alb *= (1. - .30 * crack) * mix(1., .70 + .60 * g3.g, stone * .8) * mix(1., .35 + 1.30 * smoothstep(.25, .8, g3.r * .6 + g2.b * .4), leaf);
  N = unit(N + (vec3(g2.b, g2.r, g2.g) - .5) * .34 * (1. - metal * .6) + (vec3(g3.b, g3.r, g3.g) - .5) * (.38 * stone + .75 * leaf));
  #ifdef RICH
  // up close: grit in the stone, blades in the turf
  float close = smoothstep(46., 16., distance(vP, cameraPosition)) * (1. - metal); const mat2 R1 = mat2(.829, .559, -.559, .829) * 11.3, R2 = mat2(.454, -.891, .891, .454) * 17.9;   // two turned layers, or the grid of the noise shows like knitting
  vec4 g4 = (texture2D(uNoise, R1 * q.zy) + texture2D(uNoise, R2 * q.zy + .37).gbra) * .5 * b.x + (texture2D(uNoise, R1 * q.xz) + texture2D(uNoise, R2 * q.xz + .37).gbra) * .5 * b.y + (texture2D(uNoise, R1 * q.xy) + texture2D(uNoise, R2 * q.xy + .37).gbra) * .5 * b.z; g4 = clamp((g4 - .5) * 1.5 + .5, 0., 1.); float turf = smoothstep(.02, .10, alb.g - max(alb.r, alb.b) * .92) * (1. - stone * .5);
  alb *= mix(1., .58 + .84 * g4.r, close * .8) * mix(1., .55 + 1.15 * smoothstep(.3, .72, g4.g * .6 + g3.b * .4), close * turf); N = unit(N + (vec3(g4.b, g4.r, g4.g) - .5) * close * (.42 + .4 * turf));
  #endif
  } else alb *= .8;
  #else
  alb *= mix(1., .55 + .8 * g.r, .85 - metal * .5); N = unit(N + (g.gbr - .5) * .3 * (1. - metal * .6));
  #endif
  #endif
  float moon = vMoon;
  #ifdef RICH
  if (uClip < -1.) { // sharp moon shadows: branches on the turf, rocks on rocks (every other step takes them per corner from shade.js)
    vec4 m = uMoonMat * vec4(vP + unit(vN) * .12, 1.); float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.2))) * 43758.5) * 6.28; moon = 0.;
    for (int i = 0; i < 6; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + .5) / 6.) * .0011; moon += step(m.z - .0012, texture2D(uMoonMap, m.xy + vec2(cos(a), sin(a)) * r).r); } moon /= 6.;
  }
  #endif
  // sky, moon and a soft fill from the viewer's side
  float up = N.y * .5 + .5;
  vec3 L = mix(vec3(.032, .042, .090), vec3(.080, .185, .240), up * up) * (ao * ao * .35 + ao * .65);
  L += vec3(.050, .092, .142) * max(dot(N, vec3(.28, .38, .88)), 0.) * ao;
  float md = dot(N, uMoonDir); L += MOON * 1.08 * smoothstep(-.12, 1., md) * moon * (.55 + .45 * ao);
  if (uDawn > 0.) L += (vec3(1., .46, .20) * 1.5 * smoothstep(-.25, 1., dot(N, normalize(uSunAt + vec3(0., .16, 0.)))) + vec3(.20, .12, .10) * (N.y * .5 + .5)) * uDawn * (.4 + .6 * ao);
  // lamps: soft shadows are baked per lamp into aVis
  vec3 spec = vec3(0.); float vis[4]; vis[0] = vVis.x; vis[1] = vVis.y; vis[2] = vVis.z; vis[3] = vVis.w;
  for (int i = 0; i < 4; i++) {
    if (i >= uLamps) break;
    vec3 d = uLampPos[i] - vP; float r2 = dot(d, d); vec3 l = d * inversesqrt(r2);
    float w = max((dot(N, l) + .3) / 1.3, 0.) * vis[i] / (1. + r2 * .085);
    L += uLampCol[i] * w * (.45 + .55 * ao);
    spec += uLampCol[i] * pow(max(dot(N, normalize(l + V)), 0.), 40.) * vis[i] / (1. + r2 * .05);
  }
  // light that beams and small lamps spill around them
  vec4 lm = lightAt(vP.xz); lm /= 1. + .75 * max(luma(lm.rgb), lm.a * .5); float lx = lightAt(vP.xz + vec2(.7, 0.)).a, lz = lightAt(vP.xz + vec2(0., .7)).a;
  vec3 from = normalize(vec3((lx - lm.a) * 4., .55, (lz - lm.a) * 4.));
  float hgt = exp(-abs(vP.y - 2.6) * .30), soft = .35 + .65 * max(dot(N, from), 0.);
  L += (lm.rgb * .95 + vec3(1., .56, .24) * lm.a * .34) * hgt * soft * (.35 + .65 * ao);
  L /= 1. + .17 * luma(L);                                                      // strong light bends over instead of burning out
  vec3 c = alb * L * (1. - metal * .80);
  // shine
  vec3 r = reflect(-V, N); float fr = graze(N, V, 4.);
  vec3 env = mix(vec3(.03, .055, .085), skyBase(vec3(r.x, max(r.y, 0.), r.z)) * 1.15, smoothstep(-.25, .35, r.y)) + (lm.rgb * .9 + vec3(1., .56, .24) * lm.a * .5) * hgt * mix(.5, .12 + .6 * pow(max(dot(r, from), 0.), 3.), metal);
  float ms = pow(max(dot(N, normalize(uMoonDir + V)), 0.), mix(12., 90., gloss));
  c += (env * mix(.05 + .5 * fr, 1., metal) * mix(vec3(1.), alb * 1.9, metal) * gloss * 1.25 + (MOON * ms * 1.4 * moon + spec * 1.3) * gloss * mix(vec3(.5), alb * 2., metal)) * ao;
  c += skyBase(vec3(0., .05, -1.)) * fr * .28 * ao * up;                        // rim of night air
  // windows wake in order; flowers open when light finds them
  if (emit > .97) { float k = luma(lm.rgb) * 1.6 + lm.a * .8; c += alb * (.10 + min(k, 1.6)); }
  else if (emit > .02) {
    #ifndef SHADED
      float order = vInst.y;
    #else
      float order = clamp(length(vP.xz - uHeart.xz) / 34. + fract(sin(dot(floor(vP * 1.6), vec3(12.99, 78.2, 37.7))) * 43758.5) * .10, 0., .96);
    #endif
    float late = step(.945, fract(sin(dot(floor(vP * 1.6), vec3(39.3, 11.1, 83.2))) * 24634.63)) * .62;                      // somebody is always still up
    float win = max(uWin, step(order, 1.) * (order + (uWoke.z - length(vP.xz - uWoke.xy)) / 34.));      // uWoke: the wave of light that runs outwards from the last lamp
    float on = max(smoothstep(order, order + .035, win), late * step(0., order) * (1. - .7 * uStorm)); on *= step(uDark, fract(sin(dot(floor(vP * 1.6), vec3(7.31, 53.7, 19.9))) * 15731.7) + step(order, 0.)); float pop = on * (1. + .8 * exp(-max(win - order, 0.) * 26.) * step(.001, win));
    c = mix(alb * vec3(.03, .06, .08) + min(env, vec3(.3)) * .10, pow(alb, vec3(1.25)) * vec3(3.4, 2.5, 1.65) * pop, on);
  }
  #ifdef TOUCH
    c += (alb * .8 + .12) * vec3(1.7, 1.0, .40) * vInst.x * (.16 + 1.5 * graze(N, V, 2.) + .7 * max(N.y, 0.));
  #endif
  #ifdef WHALE
    vec3 back = normalize(vec3(-.35, .55, -.76)); float rimw = pow(clamp(1. - dot(N, V), 0., 1.), 2.4) * smoothstep(-.35, .6, dot(N, back) + .35);
    c = c * 1.25 + MOON * rimw * .62 + vec3(.45, 1., .85) * step(.97, emit) * (1.1 + .5 * sin(uTime * 2. + vObj.x * 3.));
    c = mix(c, air(c, vP, .3), .42); c = mix(c, skyBase(vec3(0., .02, -1.)) * 1.2, smoothstep(.5, -.3, vP.y) * .5);
  #else
  c = air(c, vP, .62);
  #endif
  gl_FragColor = vec4(c, 1.);
}`;

// Mirror discs and the prism: a fake but lively environment.
const GLASS_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst;
uniform vec3 uMoonDir;
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N;
  vec3 r = reflect(-V, N); float f = graze(N, V, 3.); vec4 lm = lightAt(vP.xz);
  #ifdef PRISM
    vec2 e2 = min(vVis.xy, 1. - vVis.xy); float cut = smoothstep(.055, .012, min(e2.x, e2.y)), edge = max(f, cut * .9);
    vec3 sky = skyBase(vec3(r.x, abs(r.y) * .4, r.z));
    float band = vVis.x * .55 + vVis.y * .85 + N.x * .6 + dot(V, vec3(1.4, .0, .3)) + uTime * .02;
    vec3 rain = clamp(abs(fract(band + vec3(0., .67, .33)) * 6. - 3.) - 1., 0., 1.); rain *= rain;
    float ray = smoothstep(.30, .0, abs(fract(band * 1.5 + .2) - .5));
    vec3 c = sky * (.55 + 1.6 * edge) + vec3(.006, .035, .042) + MOON * cut * .16 + rain * (.012 + .05 * edge) * (.4 + ray);
    c += vInst.x * (vec3(1., .74, .42) * (.06 + 1.25 * cut + .5 * f) + rain * (.20 + .75 * ray));
    c += MOON * pow(max(dot(reflect(-V, N), uMoonDir), 0.), 30.) * .9;
  #else
    // a small painted world slides through the glass as it turns: night sky, sometimes the moon, a far shore, still water
    float rad = length(vObj.xy), az = atan(r.x, -r.z), y = vObj.y * .46 + vObj.x * r.x * .05 + .02, x = vObj.x * .46 + az * 1.1;
    float bump = texture2D(uNoise, vec2(x * .11, .31)).r * .24 + texture2D(uNoise, vec2(x * .55, .77)).g * .07 - .085;
    vec3 sky = mix(HAZE * 1.9, MID * 1.5 + vec3(.0, .012, .02), smoothstep(.0, .34, y)) + MOON * .05 * exp(-abs(y - bump) * 9.);
    vec2 mo = vec2(vObj.x * .46 + sin(az - atan(uMoonAt.x, -uMoonAt.z) - 2.6) * .55, y - .21); float md = length(mo); sky += MOON * (smoothstep(.105, .090, md) * .62 + .10 * exp(-md * 7.));
    vec2 st = vec2(x, y) * 26.; vec2 si = floor(st); float sh = fract(sin(dot(si, vec2(12.99, 78.23))) * 43758.5); sky += vec3(.6, .8, .85) * step(.80, sh) * smoothstep(.22, .0, length(fract(st) - .5)) * smoothstep(.12, .3, y);
    vec3 c = mix(sky, vec3(.007, .034, .052), smoothstep(bump + .010, bump - .010, y));
    float wl = texture2D(uNoise, vec2(x * .35, y * 2.6 + uTime * .01)).r; vec3 wat = mix(HAZE * 1.15, MID * .55, smoothstep(.0, -.36, y)) * (.55 + .8 * wl) + MOON * .10 * exp(-abs(mo.x) * 16.) * wl;
    c = mix(c, wat, smoothstep(.004, -.008, y));
    float sheen = smoothstep(.15, .0, abs(vObj.x * .7 + vObj.y * .55 + sin(az) * 1.1 - .1)) + .5 * smoothstep(.05, .0, abs(vObj.x * .7 + vObj.y * .55 + sin(az) * 1.1 - .40));
    c += MOON * sheen * .060 + skyBase(vec3(r.x, .05, r.z)) * f * .9; c *= mix(1., .55, smoothstep(.72, .93, rad));
    c *= 1. + .25 * vInst.x;                                                                       // the beam lands in the middle: hot spot, soft bloom on the glass, bright rim
    c += vInst.x * (vec3(1., .74, .40) * 1.7 * exp(-rad * rad * 26.) + vec3(1., .56, .22) * (.15 * exp(-rad * rad * 4.5) + .015) + vec3(1., .62, .28) * .55 * smoothstep(.76, .90, rad) * (1. - smoothstep(.90, .94, rad)));
    c = mix(c, c * .35, smoothstep(.80, .93, rad) * .7);
  #endif
  lm /= 1. + 2. * max(luma(lm.rgb), lm.a * .5); c += (lm.rgb * .07 + vec3(1., .56, .24) * lm.a * .07);
  gl_FragColor = vec4(air(c, vP, .3), 1.);
}`;

const WATER_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform sampler2D uReflect, uRipple, uShore; uniform vec2 uScreen; uniform vec3 uMoonDir;
void main() {
  vec3 v = vP - cameraPosition; float d = length(v); vec3 V = v / d;
  vec2 p = vP.xz; float t = uTime;
  // two slow sheets of ripples plus the rings that things make
  vec2 n = (texture2D(uNoise, p * .115 + vec2(t * .012, t * .017)).rg + texture2D(uNoise, p * .27 + vec2(-t * .021, t * .011)).gb - 1.) * .5;
  n += (texture2D(uNoise, p * vec2(.03, .07) + t * .004).br - .5) * .5;
  n += (texture2D(uNoise, p * vec2(.05, .16) - vec2(t * .055, t * .012)).gr - .5) * uWind * 1.5;                       // wind waves that march to the right
  float calm = mix(.62, .22 + .14 * uWind, smoothstep(12., 70., d)) * (1. + .55 * uWind), sea = 0.; vec2 slope = n * calm;
  if (uWind > .3) { // a heavy swell from two sides, with sharp backs
    float w = texture2D(uNoise, p * .031 + t * .003).r * 8., a = p.x * .34 + p.y * .52 + w - t * 1.05, b = p.x * .66 - p.y * .27 + w * .8 - t * 1.4, k = smoothstep(.3, .9, uWind) * smoothstep(120., 40., d), ca = 1. - abs(sin(a)), cb = 1. - abs(sin(b));
    sea = (ca * ca * .65 + cb * cb * .35) * k; slope += (vec2(.55, .84) * cos(a) * sign(sin(a)) * ca + vec2(.92, -.38) * cos(b) * sign(sin(b)) * cb * .6) * k * -.42; }
  vec2 uvm = mapUv(p); float inside = step(0., uvm.x) * step(uvm.x, 1.) * step(0., uvm.y) * step(uvm.y, 1.);
  vec2 ring = texture2D(uRipple, uvm).rg * inside; slope += ring;
  float shore = texture2D(uShore, uvm).r * inside;
  vec2 suv = gl_FragCoord.xy / uScreen; suv.y = 1. - suv.y;
  float stretch = 1. / (1. + d * .030); vec2 fine = texture2D(uNoise, p * vec2(.55, 1.25) + vec2(t * .03, -t * .045)).rg - .5;
  vec2 off = vec2((slope.x - ring.x) * .008 + fine.x * .016 + ring.x * .045, (slope.y - ring.y) * .030 + fine.y * .050 + ring.y * .10) * stretch;
  off.x += (texture2D(uNoise, vec2(suv.x * 1.6 + t * .004, suv.y * uScreen.y * .035 + t * .03)).g - .5) * .055 * smoothstep(38., 120., d);   // far water breaks a reflection into thin slices
  float len = .030 * stretch; vec3 r = vec3(0.);                                 // light on water stretches towards the eye
  r += texture2D(uReflect, suv + off + vec2(0., -len)).rgb * .16 + texture2D(uReflect, suv + off * .8 + vec2(0., -len * .5)).rgb * .22 + texture2D(uReflect, suv + off * .6).rgb * .26;
  r += texture2D(uReflect, suv + off * .8 + vec2(0., len * .5)).rgb * .21 + texture2D(uReflect, suv + off + vec2(0., len)).rgb * .15;
  vec3 N = normalize(vec3(-slope.x * .55, 1., -slope.y * .55)); float c1 = 1. - max(dot(N, -V), 0.);
  float fr = mix(.40, 1., pow(c1, 2.6));
  vec4 lm = lightAt(p);
  vec3 lit = lm.rgb + vec3(1., .50, .17) * lm.a * .42; lit /= 1. + 1.1 * luma(lit);
  // body of the water: deep green, it drinks the light and glows a little
  vec3 deep = mix(vec3(.006, .050, .062), vec3(.012, .100, .098), smoothstep(-.5, .8, n.x + n.y + .3 * shore));
  deep += lit * vec3(.085, .070, .035) + vec3(.006, .038, .036) * shore * (.6 + .5 * luma(lit));
  deep *= 1. + smoothstep(.3, .9, uWind) * (sea * 2.6 - .55);
  vec3 c = deep * (1. - fr * .8) + r * fr * vec3(.90, .98, 1.);
  // glints: moon path and warm sparks under the beam
  vec2 tiny = (texture2D(uNoise, p * vec2(.9, 2.1) + vec2(-t * .05, t * .035)).gb - .5) * .55 + fine * .25; vec3 H = normalize(uMoonAt - V);
  // the moon's road: glitter that gathers under the moon and thins out towards us
  float road = exp(-pow(abs(dot(normalize(V.xz), normalize(vec2(-uMoonAt.z, uMoonAt.x)))) * 15., 1.6)), az = atan(V.x, -V.z), row = 650. * pow(1. / d, .6);
  float bend = texture2D(uNoise, vec2(row * .013, .4)).b * 3.; float chop = texture2D(uNoise, vec2(az * 7.3 + bend + t * .020, row - t * .10)).r * .6 + texture2D(uNoise, vec2(az * 4.7 - bend * 1.7 - t * .015, row * .61 + t * .07)).g * .5;   // bend: breaks up the repeats of the noise
  c += MOON * road * smoothstep(.56, .74, chop) * (.05 + .60 * smoothstep(28., 100., d)) * .75;
  c += lit * pow(clamp(tiny.x * 1.1 + tiny.y * 1.3 + .20, 0., 1.), 3.) * 1.6;
  c += (lit * .35 + MOON * .10) * clamp(length(ring) * 2.2, 0., 1.);
  // a thin moving line of light where water meets stone
  float edge = smoothstep(.30, .52, shore + .10 * sin(t * .8 + p.x * 1.7 + p.y * 1.3) + (n.x - n.y) * .10) * (1. - smoothstep(.62, .80, shore));
  c += (vec3(.10, .24, .25) + lit * .8) * edge * .42;
  // white caps, torn into streaks by the wind, and rings of rain
  if (uWind > .02) { // thin torn crests that march with the wind, gathered in fields
    float w = texture2D(uNoise, p * vec2(.085, .36) - vec2(t * .062, t * .012)).r * .75 + texture2D(uNoise, p * vec2(.31, .90) - vec2(t * .13, 0.)).g * .25, crest = smoothstep(.055, .008, abs(w - .56)), field = smoothstep(.46, .70, texture2D(uNoise, p * vec2(.020, .034) - vec2(t * .020, 0.)).b), torn = smoothstep(.40, .66, texture2D(uNoise, p * vec2(.55, 1.6) - vec2(t * .20, 0.)).r);
    c += (vec3(.13, .20, .22) + lit * .7) * crest * (field * torn * (1. + sea) + smoothstep(.34, .72, sea) * torn * 1.3) * smoothstep(.05, .75, uWind) * smoothstep(110., 24., d); }
  gl_FragColor = vec4(air(c, vP, .80), 1.);
}`;

const SKY_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform float uStars, uMoonSize, uStorm; uniform vec3 uBolt;   // uStorm: how far clouds have closed the sky. uBolt: a far flash behind them (direction x, z, strength)
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vP - cameraPosition); vec3 c = skyBase(d);
  float m = dot(d, uMoonAt), r = acos(clamp(m, -1., 1.)) / uMoonSize;
  // moon: warm-white disc with soft seas
  vec3 mx = normalize(cross(vec3(0., 1., 0.), uMoonAt)), my = cross(uMoonAt, mx); vec2 q = vec2(dot(d, mx), dot(d, my)) / uMoonSize;
  float seas = texture2D(uNoise, q * .16 + .37).r * .7 + texture2D(uNoise, q * .33 + .1).g * .5;
  float disc = smoothstep(1.03, .97, r); vec3 mc = vec3(.94, .98, .84) * (1.04 - .46 * smoothstep(.42, .74, seas)) * (.82 + .18 * sqrt(max(1. - r * r, 0.)));
  // thin clouds drift through the moonlight
  vec2 cp = vec2(d.x / max(-d.z, .15), d.y * 5.2); float cl = texture2D(uNoise, cp * vec2(.55, 1.1) + vec2(uTime * (.0011 + .010 * uWind), 0.)).r * .65 + texture2D(uNoise, cp * vec2(1.3, 2.7) - vec2(uTime * (.0016 + .006 * uWind), .2)).g * .35;
  cl = smoothstep(.50 - .30 * uStorm, .78 - .22 * uStorm, cl) * smoothstep(.0, .05, d.y) * (1. - smoothstep(.2 + .3 * uStorm, .5 + .4 * uStorm, d.y)) * mix(.12, 1., step(.9, uStars));
  // stars
  vec2 sp = vec2(atan(d.x, -d.z), d.y) * 62.; vec2 id = floor(sp), f = fract(sp) - .5; float s = 0.;
  for (int i = 0; i < 2; i++) { vec2 o = id + float(i) * 57.; float h = hash(o); vec2 k = (vec2(hash(o + 3.1), hash(o + 7.7)) - .5) * .7; float b = pow(h, 9.) * 2.6 + step(.55, h) * .16 * step(.9, uStars); s += b * smoothstep(.10 + .05 * h, 0., length(f - k)) * (.7 + .3 * sin(uTime * (1. + h * 2.) + h * 40.)); }
  c += vec3(.85, .95, 1.) * s * uStars * (1. - uDawn) * smoothstep(.012, .07, d.y) * (1. - cl) * smoothstep(1.2, 2.6, r);
  float bank = d.y + (texture2D(uNoise, vec2(d.x * 2.6 + uTime * .0006, d.y * 7.)).r * .6 + texture2D(uNoise, vec2(d.x * 7. - uTime * .0009, d.y * 16. + .3)).g * .4 - .5) * .040; c = mix(c, mc, disc * (1. - .55 * uDawn) * smoothstep(-.002, .046, bank));       // it sinks into a bank of haze, not behind a straight line
  if (uDawn > 0.) { float sr = acos(clamp(dot(d, uSunAt), -1., 1.)) / .045; c = mix(c, vec3(3.2, 1.9, .85), smoothstep(1.02, .94, sr) * smoothstep(.0, .3, uDawn)); } float lid = cl * uStorm; c = mix(c, HAZE * .55 + MOON * (.018 + .10 * exp(-r * .8)), lid * .86); c += MOON * cl * (.045 * (1. - .6 * uStorm) + .30 * exp(-r * .42));
  c += vec3(.55, .66, 1.) * uBolt.z * (.25 + cl) * exp(-pow(length(vec2(d.x - uBolt.x, d.z - uBolt.y)) * 3.2, 2.)) * smoothstep(.34, .0, d.y) * smoothstep(-.002, .055, d.y);
  gl_FragColor = vec4(c, 1.);
}`;

const HILL_FRAG = COMMON + /* glsl */`
varying vec3 vP; varying float vK;
void main() {
  if (vP.y < uClip) discard;
  vec3 dir = normalize(vP - cameraPosition), sky = skyBase(vec3(dir.x, .012, dir.z));
  vec3 c = mix(vec3(.020, .070, .110), sky, .40 + .20 * vK) * (.86 + .28 * texture2D(uNoise, vP.xy * .013).r);
  c = mix(sky * 1.02, c, smoothstep(-1., 9. + 9. * vK, vP.y));
  gl_FragColor = vec4(c, 1.);
}`;

// A beam is a ribbon that always faces the eye: bright core, warm body, wide glow with drifting mist in it.
const BEAM_VERT = COMMON + /* glsl */`
attribute vec3 iA, iB, iC; attribute vec4 iD; attribute float iE;   // iD: power, tail, head, width + 4 * dye. iE: from where on the light is spent (in tenths of a metre), and how much (behind the point)
varying vec2 vQ, vWide, vEnd; varying vec3 vC, vP; varying float vLen, vW, vPow, vTail, vDye;
void main() {
  vDye = floor(iD.w * .25); vEnd = vec2(floor(iE) * .1, fract(iE) * 1.0102);
  vec3 dir = normalize(iB - iA); float len = max(iD.z - iD.y, 0.), W = 1.5 * (iD.w - vDye * 4.);
  // far ends are drawn a little wider, so that they do not thin out; the fragment shader divides by the same width, or the light would bend where the two triangles meet
  vWide = max(vec2(1.), vec2(length(cameraPosition - iA - dir * iD.y), length(cameraPosition - iA - dir * iD.z)) / 44.); float k = position.x > 0. ? vWide.y : vWide.x;
  float u = position.x > 0. ? len + W : -W; vec3 p = iA + dir * (iD.y + u);
  vec3 side = normalize(cross(dir, cameraPosition - p)); p += side * position.y * W * k;
  vQ = vec2(u, position.y * W * k); vC = iC; vLen = len; vW = W; vPow = iD.x * step(.001, len) * step(.004, iD.x); vP = p; vTail = iD.y;
  vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; vec4 near = projectionMatrix * (v + vec4(0., 0., .9, 0.)); gl_Position.z = near.z / near.w * gl_Position.w;
}`;
const BEAM_FRAG = COMMON + SIGNS + /* glsl */`
varying vec2 vQ, vWide, vEnd; varying vec3 vC, vP; varying float vLen, vW, vPow, vTail, vDye;
void main() {
  if (vP.y < uClip) discard;
  float y = vQ.y / mix(vWide.x, vWide.y, (vQ.x + vW) / (vLen + 2. * vW)), past = max(max(-vQ.x, vQ.x - vLen), 0.), d = length(vec2(past, y)), a = vTail + vQ.x;
  float mist = texture2D(uNoise, vP.xz * .06 + vec2(uTime * .012, vP.y * .07)).r * .7 + texture2D(uNoise, vec2(a * .05 - uTime * .02, y * .22 + vP.x * .01)).g * .7;
  float dust = texture2D(uNoise, vec2(a * .11 - uTime * .035, y * 1.1 + .3)).b; dust = smoothstep(.55, .9, dust);
  float flow = 1. + .10 * sin(a * 1.1 - uTime * 7.);
  float shaft = smoothstep(.46, .06, d) * (.34 + .50 * mist) + smoothstep(.20, .0, d) * .30;
  float core = exp(-d * d / .0034) * 2.3 * flow, body = shaft * (.80 + .7 * dust) * flow, halo = exp(-d * 2.4) * .16 * (.2 + mist);
  float ends = smoothstep(-.2, 1.7, min(vQ.x, vLen - vQ.x)); body *= mix(.26, 1., ends); halo *= mix(.05, 1., ends); core *= mix(.6, 1., ends);
  float fade = exp(-max(a - 26., 0.) * .055) * (1. - vEnd.y * smoothstep(vEnd.x, vEnd.x + 4.5, a)), rim = smoothstep(vW, vW * .55, d);
  vec3 c = mix(vC, vDye > .5 ? vec3(1.) : ${v3(look.core || [1, 0.90, 0.66])}, .60) * core + vC * (body * 1.10 + halo) * rim;
  if (vDye > .5) c = mix(c, vC * .5 + 1.5, signInBeam(vec2(a - uTime * 1.1, y), vDye) * smoothstep(.2, 1.4, min(vQ.x, vLen - vQ.x)));   // coloured light carries its sign along
  gl_FragColor = vec4(c * vPow * fade, 1.);
}`;

// Sprites: soft dots, flares, sparks, smoke, touch rings.
const SPRITE_VERT = COMMON + /* glsl */`
attribute vec4 iPos, iCol;       // iPos.w: size; iCol.a: kind + turn
varying vec2 vQ; varying vec3 vC, vP; varying float vKind, vTurn;
void main() {
  vKind = floor(iCol.a); vTurn = fract(iCol.a); vQ = position.xy; vC = iCol.rgb; vP = iPos.xyz;
  vec4 v = viewMatrix * vec4(iPos.xyz, 1.); float px = max(iPos.w, -v.z * .0011); vC *= min(1., pow(iPos.w / px, 1.5));
  if (vKind > 3.5) { vec3 w = iPos.xyz + vec3(position.x, 0., position.y) * iPos.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }
  else { v.xy += position.xy * px; gl_Position = projectionMatrix * v; vec4 near = projectionMatrix * (v + vec4(0., 0., min(iPos.w, 1.4), 0.)); gl_Position.z = near.z / near.w * gl_Position.w; }
}`;
const SPRITE_FRAG = COMMON + /* glsl */`
varying vec2 vQ; varying vec3 vC, vP; varying float vKind, vTurn;
void main() {
  if (vP.y < uClip) discard;
  float r = length(vQ), a = 0.; if (r > 1.) discard;
  if (vKind == 0.) a = pow(1. - r, 2.4);                                             // soft light
  else if (vKind == 1.) { a = exp(-r * r * 26.) * 1.4 + exp(-r * r * 260.) * 3.; }     // mote, spark
  else if (vKind == 2.) {                                                            // flare with fine rays
    float t = vTurn * TAU_; vec2 q = mat2(cos(t), -sin(t), sin(t), cos(t)) * vQ; vec2 k = abs(q); vec2 h = abs(vec2(q.x + q.y, q.x - q.y)) * .707;
    a = (exp(-k.y * 46.) * exp(-k.x * 4.2) + exp(-k.x * 46.) * exp(-k.y * 4.2) + .45 * exp(-h.x * 60.) * exp(-h.y * 6.5) + .45 * exp(-h.y * 60.) * exp(-h.x * 6.5) + exp(-r * r * 60.) * 1.6 + exp(-r * 5.) * .22) * smoothstep(1., .6, r);
  } else if (vKind == 3.) { float n = texture2D(uNoise, vQ * .22 + vTurn * 7. + vec2(0., -uTime * .02)).r * .75 + texture2D(uNoise, vQ * .5 - vTurn * 3.).g * .45; a = smoothstep(1., .1, r + (n - .55) * .9) * (.35 + n * .8); }   // mist
  else { float e = (r - .86) / .06, w = (r - .72) / .16; a = exp(-e * e) + exp(-w * w) * .22;       // ring that lies flat
    if (vKind > 4.5) { float t = atan(vQ.y, vQ.x) / TAU_ * 16. - vTurn, k = abs(fract(t + .5) - .5) * r; a = a * .8 + smoothstep(.075, .035, k) * smoothstep(.58, .62, r) * smoothstep(.82, .78, r) * .9; } }   // with a mark for every position of the mirror
  gl_FragColor = vec4(vC * a, 1.);
}`;

const MIST_VERT = COMMON + /* glsl */`
attribute vec4 iPos; attribute vec2 iSize; varying vec2 vQ; varying vec3 vP; varying float vK;
void main() { vec3 p = iPos.xyz; p.x += sin(uTime * .035 + iPos.w * 9.) * 2.2; vQ = position.xy; vK = iPos.w; vP = p + vec3(position.x * iSize.x, max(position.y, -.35) * iSize.y, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const MIST_FRAG = COMMON + /* glsl */`
varying vec2 vQ; varying vec3 vP; varying float vK;
void main() {
  float n = texture2D(uNoise, vec2(vP.x * .030 - uTime * .006, vP.y * .10 + vK * 3.)).r * .7 + texture2D(uNoise, vec2(vP.x * .075 + uTime * .008, vP.y * .2 + vK)).g * .45;
  float a = smoothstep(1., .15, abs(vQ.x)) * smoothstep(1., -.1, vQ.y) * smoothstep(-.35, -.05, vQ.y) * smoothstep(.38, .95, n) * .55;
  vec3 dir = normalize(vP - cameraPosition); vec4 l = lightAt(vP.xz);
  vec3 c = skyBase(vec3(dir.x, .01, dir.z)) * .95 + l.rgb * .16 + vec3(1., .55, .25) * l.a * .20;
  gl_FragColor = vec4(c * a, a);
}`;

const LANTERN_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst;
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); float f = max(dot(N, V), 0.);
  float rib = mix(.52, 1., smoothstep(.02, .16, abs(fract(vObj.y * 6.5 + .25) - .5))), low = (vObj.y + .30) * 2.3, fire = exp(-low * low), cap = smoothstep(.50, .30, vObj.y), k = vInst.x;
  float seam = mix(.72, 1., smoothstep(.0, .10, abs(fract(atan(vObj.x, vObj.z) * 1.273) - .5)));
  vec3 paper = mix(vec3(.95, .27, .05), vec3(.95, .15, .07), vInst.y * .9);
  vec3 c = paper * (.13 + 1.25 * fire) * rib * seam * cap * (.35 + .65 * f) * k + vec3(1.35, .78, .30) * fire * fire * f * f * rib * k + pow(clamp(vCol.rgb, 0., 1.), vec3(2.2)) * vec3(.05, .08, .11);
  gl_FragColor = vec4(air(c, vP, 0.), 1.);
}`;

// A mirror made of light: the hint.
const GHOST_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst; uniform float uGhost;
void main() {
  if (vP.y < uClip) discard; float f = graze(unit(vN), normalize(cameraPosition - vP), 1.6);
  // solid light: it covers a little of what is behind it, or nobody would see it on snow and brass. The hoop is amber with a white-hot edge, the pane in it (FILL) only a breath
#ifdef FILL
  float a = .20 + .10 * f; vec3 c = vec3(1., .58, .16) * 1.25;
#else
  float a = mix(.40, .80, f); vec3 c = mix(vec3(1., .44, .07) * 1.05, vec3(1., .80, .40) * 1.9, f * f);
#endif
  float k = smoothstep(-1.15, -.55, vObj.y) * uGhost; gl_FragColor = vec4(c * a * k, min(a * k, .95));
}`;

const GLOBE_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst;
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); float nv = clamp(dot(N, V), 0., 1.), f = graze(N, V, 2.5), k = vInst.x;
  vec3 r = reflect(-V, N), sky = skyBase(vec3(r.x, abs(r.y) * .4, r.z));
  vec3 asleep = sky * (.30 + 1.1 * f) + vec3(.022, .125, .128) * (.55 + .45 * nv) + vec3(.10, .34, .32) * f + MOON * pow(max(dot(N, normalize(vec3(-.45, .75, .3))), 0.), 60.) * .8;
  vec3 awake = vec3(1., .56, .20) * (.9 + 1.0 * nv) + vec3(1., .86, .58) * pow(nv, 5.) * 3.6;
  gl_FragColor = vec4(air(mix(asleep, awake * (1. + .04 * sin(uTime * 7. + vP.x)), clamp(k, 0., 1.)) * (1. + max(k - 1., 0.)), vP, 0.), 1.);
}`;

  return { COMMON, SOLID_VERT, SOLID_FRAG, GLASS_FRAG, WATER_FRAG, SKY_FRAG, HILL_FRAG, BEAM_VERT, BEAM_FRAG, SPRITE_VERT, SPRITE_FRAG, MIST_VERT, MIST_FRAG, LANTERN_FRAG, GLOBE_FRAG, GHOST_FRAG };
}
