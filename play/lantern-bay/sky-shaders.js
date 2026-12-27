// The light of the sky harbour: the hour before sunrise, above the clouds. Its own sky, stone, silk and clouds; beams and sprites come from shaders.js and only get the air of this bay.
// Nothing is mirrored here (kit.reflect is false), so the time that other bays spend on their water goes into the clouds.
import { shaders } from './shaders.js';
import { SEA } from './sky-plan.js';
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(5)).join(', ')})`;

export function skyShaders(look) {
const base = shaders(look);
const COMMON = /* glsl */`
precision highp float;
${base.HILL_FRAG.split('\nvarying')[0].match(/^uniform [^;]+;/gm).join('\n')}
uniform float uDusk;                        // how far the morning has come: 0 first pink ... 1 just before the sun. uDawn: 1 when it is up. uMoonAt: where it will come up
uniform sampler2D uLeaves;
uniform float uDark;                        // 1: the night tide, night above a thunderstorm (sky-night.js)
uniform vec4 uFlash[3];                     // lightning inside the clouds: where (x, z), how bright just now, 1 / how far it reaches
uniform vec4 uWave, uOpen;                  // uWave: a gust with light in it that runs out from (x, y), how far it is, how strong. uOpen: the hole in the clouds: middle (x, y), how wide, how clear the view down is
const float SEA = ${SEA.toFixed(2)};        // where the clouds lie
#define HAZE uHaze
#define MID uMid
#define TOP uTop
#define MOON mix(mix(${v3(look.moon)}, vec3(.190, .345, .400), uDark), vec3(2.30, 1.16, .46), uDawn)
#define DARK uDark
const vec3 FLASH = vec3(.60, .60, 1.05);
vec3 unit(vec3 v) { return v / max(length(v), 1e-4); }
vec2 mapUv(vec2 p) { return (p - uMap.xy) / uMap.zw; }
vec4 lightAt(vec2 p) { return texture2D(uLight, mapUv(p)); }                  // rgb: beams, a: lamps
// 1 inside the map from above, 0 at its edge: beyond it a texture only repeats its last row, and far clouds would get a pillar of light
float within(vec2 p) { vec2 u = mapUv(p), e = smoothstep(vec2(0.), vec2(.05), u) * smoothstep(vec2(1.), vec2(.95), u); return e.x * e.y; }
float luma(vec3 c) { return dot(c, vec3(.25, .6, .15)); }
float flashAt(vec2 p) { float f = 0.; for (int i = 0; i < 3; i++) { vec2 d = (p - uFlash[i].xy) * uFlash[i].w; f += uFlash[i].z * exp(-dot(d, d)); } return f; }
/** The same for land, which the flashes on the horizon never reach: cheaper. */
float flashNear(vec2 p) { vec2 a = (p - uFlash[0].xy) * uFlash[0].w, b = (p - uFlash[1].xy) * uFlash[1].w, k = 1. / (1. + vec2(dot(a, a), dot(b, b))); k *= k; return dot(k, vec2(uFlash[0].z, uFlash[1].z)); }
float graze(vec3 n, vec3 v, float k) { return pow(clamp(1. - dot(n, v), 0., 1.), k); }
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.); vec3 u = unit(vec3(d.x, h, d.z));
  float m = clamp(dot(u, unit(vec3(uMoonAt.x, 0., uMoonAt.z))), 0., 1.), side = m * m;
  vec3 low = mix(HAZE * mix(vec3(.36, .44, 1.05), vec3(.62, .72, 1.02), uDark), HAZE, side * side), c = mix(low, MID, smoothstep(.0, .070, h));
  c = mix(c, TOP, smoothstep(.045, .22, h)); c = mix(c, TOP * vec3(.55, .66, .82), smoothstep(.2, .75, h));
  c += HAZE * mix(vec3(1.25, .95, .50) * (pow(m, 50.) * .60 + pow(m, 7.) * .16), vec3(.50, 1.05, .85) * pow(m, 5.) * .55, uDark) * exp(-h * 30.);
  c += vec3(.010, .046, .030) * uDark * (exp(-pow((h - .150) * 22., 2.)) + .35 * exp(-pow((h - .150) * 7., 2.))) * (.55 + .45 * m);                 // at night the high air itself glows a little, in a thin green band
  c = c * (1. + .10 * uDawn) + vec3(1., .54, .20) * (pow(m, 6.) * .07 + pow(m, 50.) * .36 + pow(m, 400.) * 1.0) * exp(-h * 8.) * uDawn;
  return c * mix(vec3(1.), vec3(1.10, 1.05, 1.02), uWake);
}
// the colour of the air between the clouds, where no light gets to
vec3 deepAir() { return (mix(TOP, MID, .40) * vec3(.86, .92, 1.05) + HAZE * .030) * (1. + .3 * uDawn); }
vec3 air(vec3 c, vec3 p, float mist) {
  vec3 v = p - cameraPosition; float d = length(v); vec3 dir = v / d;
  float far = 1. - exp(-pow(max(d - 38. - 30. * uDawn, 0.) * .0088, 1.35)), low = smoothstep(-2.2, SEA + .4, p.y);          // rock melts into the clouds long before it touches them
  vec3 fogc = skyBase(vec3(dir.x, .012, dir.z)) * .86, l = lightAt(p.xz).rgb; l /= 1. + 2. * luma(l);
  c = mix(c, deepAir() * 1.35 + fogc * .10, low * low * (3. - 2. * low) * (1. - uOpen.w * .85));
  return mix(c, fogc + l * .05 * mist, far);
}`;

// Stone, turf, wood, brass, blossom and cloth. Same corner data as in the harbour (shaders.js), other light: rose from the horizon behind everything, blue from above.
const SOLID_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying float vMoon; varying vec2 vInst;
uniform vec3 uMoonDir, uLampPos[4], uLampCol[4], uHeart; uniform vec4 uWoke; uniform float uWin; uniform int uLamps; uniform highp sampler2D uMoonMap; uniform mat4 uMoonMat;
void main() {
  vec3 N = unit(vN), V = normalize(cameraPosition - vP);
  vec3 alb = pow(clamp(vCol.rgb, 0., 1.), vec3(2.2)); float ao = clamp(vCol.a, 0., 1.);
  #ifdef INST
  ao = mix(1., ao, .72);
  #endif
  float metal = vMat.x, gloss = vMat.y, emit = vMat.z, thin = step(.05, vMat.w), cloth = step(.27, vMat.w), stone = step(.03, metal) * step(metal, .10); metal *= 1. - stone;
  float crown = step(.150, vMat.w) * step(vMat.w, .195) * step(emit, .02), fall = smoothstep(.18, .26, emit) * smoothstep(.42, .34, emit);
  if (cloth > .5 && dot(N, V) < 0.) N = -N;
  #ifdef INST
  float tone = vInst.y < -.5 ? -1. - vInst.y : vInst.y - 2., hi = max(alb.r, max(alb.g, alb.b));                              // the silk of an airship: its coloured stripes may be gold, plum or blue instead (sky.js)
  if (tone > .5 && vMat.w > .055 && vMat.w < .09) alb = mix(alb, (tone < 1.5 ? vec3(.78, .40, .055) : tone < 2.5 ? vec3(.33, .085, .34) : vec3(.075, .27, .60)) * (.82 + .3 * uDusk), smoothstep(.55, .75, (hi - min(alb.r, min(alb.g, alb.b))) / max(hi, .01)));
  #endif
  vec3 b = abs(N); b /= b.x + b.y + b.z; vec3 q = vP * .42;
  #ifdef INST
  q = vObj * .42;                                                               // things that move take their grain with them
  #endif
  vec4 g = texture2D(uNoise, q.zy) * b.x + texture2D(uNoise, q.xz) * b.y + texture2D(uNoise, q.xy) * b.z; float rough = (1. - metal) * (1. - fall) * (1. - cloth);
  if (crown > .5) {                                                               // crowns of blossom: a picture of many small petals, laid on from three sides
    vec3 k = vP * vec3(.42); vec4 lf = texture2D(uLeaves, k.zy) * b.x + texture2D(uLeaves, k.xz) * b.y + texture2D(uLeaves, k.xy) * b.z; float show = smoothstep(90., 26., distance(vP, cameraPosition));
    alb *= mix(.94, .48 + .98 * lf.r, show); N = unit(N + (vec3(lf.g, .5, lf.b) - .5) * vec3(1.3, 0., 1.3) * show + vec3(0., (lf.r - .5) * .6 * show, 0.)); rough = 0.; ao *= mix(1., .64 + .40 * lf.r, show);
  }
  #ifdef FINE
  const mat2 R3 = mat2(.857, .515, -.515, .857) * 3.1, R4 = mat2(.602, -.799, .799, .602) * 6.7;       // turned, or the grid of the noise shows like cloth on the pale rock
  #ifdef RICH
  vec4 g2 = texture2D(uNoise, R3 * q.zy) * b.x + texture2D(uNoise, R3 * q.xz) * b.y + texture2D(uNoise, R3 * q.xy) * b.z;
  vec4 g3 = texture2D(uNoise, R4 * q.zy) * b.x + texture2D(uNoise, R4 * q.xz) * b.y + texture2D(uNoise, R4 * q.xy) * b.z;
  #else
  vec3 qx = dFdx(q), qy = dFdy(q); bool flat_ = b.y > max(b.x, b.z), side = b.x > b.z; vec2 qq = flat_ ? q.xz : side ? q.zy : q.xy, q1 = flat_ ? qx.xz : side ? qx.zy : qx.xy, q2 = flat_ ? qy.xz : side ? qy.zy : qy.xy;       // on phones only from the side that faces it most
  vec4 g2 = textureGrad(uNoise, R3 * qq, R3 * q1, R3 * q2), g3 = vec4(.5);       // and without the finest grain: at this size it only shows the grid of the noise
  #endif
  // turf: many small leaves, the same picture that the crowns are wrapped in, laid on from above at two sizes
  float turf = smoothstep(.02, .10, alb.g - max(alb.r, alb.b) * .92) * (1. - stone * .5) * (1. - thin) * rough;
  if (turf > .02) { vec3 k = q * vec3(3.3); vec2 tq = b.y > .42 ? k.xz : b.x > b.z ? k.zy : k.xy; vec4 lf = texture2D(uLeaves, tq);
  #ifdef RICH
    float lg = texture2D(uLeaves, tq.yx * .43 + .31).r;
  #else
    float lg = .15 + .8 * g.g;
  #endif
    float show = turf * smoothstep(80., 22., distance(vP, cameraPosition)); alb *= mix(1., (.40 + 1.02 * lf.r) * (.70 + .50 * lg), show); N = unit(N + (vec3(lf.g, .5, lf.b) - .5) * vec3(1.5, 0., 1.5) * show); ao *= mix(1., .66 + .44 * lf.r, show); }
  alb *= mix(1., .72 + .46 * g.r + .12 * g2.g, .85 * rough + .15 * metal);
  float crack = smoothstep(.024, .0, abs(g.b * .6 + g2.r * .4 - .5)) * smoothstep(.45, .6, g.g) * stone;
  alb *= (1. - .10 * crack) * mix(1., .84 + .32 * g3.g, stone * .8);
  N = unit(N + (vec3(g2.b, g2.r, g2.g) - .5) * .20 * rough * (1. - turf) + (vec3(g3.b, g3.r, g3.g) - .5) * .20 * stone);
  #ifdef RICH
  float close = smoothstep(46., 16., distance(vP, cameraPosition)) * rough * (1. - thin) * (1. - turf); const mat2 R1 = mat2(.829, .559, -.559, .829) * 11.3, R2 = mat2(.454, -.891, .891, .454) * 17.9;
  vec4 g4 = (texture2D(uNoise, R1 * q.zy) + texture2D(uNoise, R2 * q.zy + .37).gbra) * .5 * b.x + (texture2D(uNoise, R1 * q.xz) + texture2D(uNoise, R2 * q.xz + .37).gbra) * .5 * b.y + (texture2D(uNoise, R1 * q.xy) + texture2D(uNoise, R2 * q.xy + .37).gbra) * .5 * b.z; g4 = clamp((g4 - .5) * 1.5 + .5, 0., 1.);
  alb *= mix(1., .76 + .48 * g4.r, close * .8); N = unit(N + (vec3(g4.b, g4.r, g4.g) - .5) * close * .26);
  #endif
  #else
  alb *= mix(1., .55 + .8 * g.r, .85 * rough); N = unit(N + (g.gbr - .5) * .3 * rough);
  #endif
  float moon = vMoon;
  #ifdef RICH
  { vec4 m = uMoonMat * vec4(vP + unit(vN) * .12, 1.); float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.2))) * 43758.5) * 6.28; moon = 0.;
    for (int i = 0; i < 6; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + .5) / 6.) * .0016; moon += step(m.z - .0014, texture(uMoonMap, m.xy + vec2(cos(a), sin(a)) * r).r); } moon /= 6.; }
  #endif
  // light: the blue dome above, the first rose light from behind, a soft one from our side so that nothing is only a dark shape, and the clouds shine up from below
  float up = N.y * .5 + .5, day = mix(.80, 1.02, uDusk) * (1. + .55 * uDawn), fl = uDark > 0. ? flashNear(vP.xz) : 0.; vec3 night = mix(vec3(1.), vec3(.36, .48, .57), uDark);
  vec3 L = mix(vec3(.215, .165, .240), vec3(.225, .270, .500), up * up) * (ao * ao * .45 + ao * .55) * day * night;
  L += vec3(.430, .375, .440) * max(dot(N, vec3(-.30, .40, .86)), 0.) * ao * day * night;
  L += FLASH * fl * (.16 + .95 * (1. - up)) * (.35 + .65 * ao) * smoothstep(9., -5., vP.y);                                   // a flash in the clouds lights everything from underneath                                          // bright clouds all round light everything a little
  float md = dot(N, uMoonDir), sun = mix(.92, 1.25, uDusk); L += MOON * sun * smoothstep(-.22, 1., md) * moon * (.45 + .55 * ao);
  float through = pow(max(dot(-V, uMoonDir), 0.), 3.) * thin; L += MOON * vec3(1.1, .9, .62) * (through * .9 + .22 * cloth) * sun * (.3 + .7 * moon) * ao;          // light through blossom and cloth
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
  L += (lm.rgb * .95 + vec3(1., .56, .26) * lm.a * .34) * hgt * soft * (.35 + .65 * ao);
  float ahead = length(vP.xz - uWave.xy) - uWave.z, front = uWave.w * (ahead > 0. ? exp(-ahead * ahead * .5) : exp(ahead * .22)); L += vec3(1., .62, .34) * front * .55 * (.3 + .7 * up);
  L /= 1. + .17 * luma(L);
  vec3 c = alb * L * (1. - metal * .80);
  // shine
  vec3 r = reflect(-V, N); float fr = graze(N, V, 4.); vec3 above = skyBase(vec3(r.x, max(r.y, 0.), r.z)); above = mix(above, vec3(1.02, .95, .78) * luma(above) * 1.15, metal * .65);
  vec3 env = mix(deepAir() * 1.3 + HAZE * .06, above * 1.1, smoothstep(-.25, .30, r.y)) + (lm.rgb * .9 + vec3(1., .56, .26) * lm.a * .5) * hgt * mix(.5, .12 + .6 * pow(max(dot(r, from), 0.), 3.), metal);
  float ms = pow(max(dot(N, normalize(uMoonDir + V)), 0.), mix(12., 90., gloss));
  c += (env * mix(.05 + .5 * fr, 1., metal) * mix(vec3(1.), mix(alb * 1.9, vec3(1., .80, .44) * luma(alb) * 2.7, .5) * (1. + 1.1 * uDark), metal) * gloss * 1.25 + (MOON * ms * 1.1 * moon + spec * 1.3) * gloss * mix(vec3(.5), alb * 2., metal)) * ao;
  c += skyBase(vec3(uMoonAt.x, .03, -1.)) * graze(N, V, 3.) * mix(.26, .36, thin) * ao * up * (.35 + .65 * moon);                       // rim of morning light
  if (fall > .5) {                                                                // falling water: streaks that run down faster than the eye can follow, and break into drops
    float s = texture2D(uNoise, vec2(vP.x * .55 + vP.z * .4, vP.y * .055 + uTime * .42)).r * .6 + texture2D(uNoise, vec2(vP.x * 1.6 - vP.z * 1.3, vP.y * .13 + uTime * .85)).g * .4; s = smoothstep(.34, .72, s);
    c = mix(vec3(.20, .30, .46), vec3(.86, .90, 1.), s) * (vec3(.24, .22, .36) * day * night + FLASH * fl * .4 + MOON * .22 * (.4 + .6 * moon) + lm.rgb * .3) + MOON * pow(s, 4.) * .16;
  }
  if (emit > .97) { float k = luma(lm.rgb) * 1.6 + lm.a * .8; c += alb * (.10 + min(k, 1.6)); }
  else if (emit > .42) {
    #ifndef SHADED
      float order = vInst.y, late = 0.;
    #else
      float order = clamp(length(vP.xz - uHeart.xz) / 34. + fract(sin(dot(floor(vP * 1.6), vec3(12.99, 78.2, 37.7))) * 43758.5) * .10, 0., .96), late = step(.50, fract(sin(dot(floor(vP * 1.6), vec3(39.3, 11.1, 83.2))) * 24634.63)) * .50;       // somebody is always up early
    #endif
    float win = max(uWin, step(order, 1.) * (order + (uWoke.z - length(vP.xz - uWoke.xy)) / 34.));      // uWoke: the wave of light that runs outwards from the last lamp
    float on = max(smoothstep(order, order + .035, win), late * step(0., order)), pop = on * (1. + .8 * exp(-max(win - order, 0.) * 26.) * step(.001, win));
    c = mix(alb * vec3(.07, .06, .10) + min(env, vec3(.4)) * .12, pow(alb, vec3(1.25)) * vec3(3.4, 2.3, 1.35) * pop, on);
  }
  #ifdef TOUCH
    c += (alb * .8 + .12) * vec3(1.7, 1.0, .40) * vInst.x * (.16 + 1.5 * graze(N, V, 2.) + .7 * max(N.y, 0.));
  #endif
  gl_FragColor = vec4(air(c, vP, .55), 1.);
}`;

// ───────────────────────── clouds ─────────────────────────
// Every cloud is a card that faces the eye with a picture of a real volume on it (dev/lantern-bay/sky/clouds.py): how it looks lit from behind, from above, from the left, and how thick it is.
// iA: where its foot is, half its width. iB: which picture (0-7, + 8: mirrored), height against width, a number of its own, how fast the wind carries it. iC: range of its drift, size of the high ones
const PUFF_VERT = COMMON + /* glsl */`
attribute vec4 iA, iB; attribute vec2 iC; varying vec2 vUv, vQ; varying vec3 vP; varying vec4 vK; varying vec4 vFog; varying vec3 vShade; uniform sampler2D uShore;
void main() {
  float x = iA.x + uTime * iB.w, X = iC.x; x = mod(x + X, 2. * X) - X; vec3 foot = vec3(x, iA.y + .12 * sin(uTime * .21 + iB.z * 40.), iA.z);
  float away = length(foot.xz - uOpen.xy), gone = smoothstep(uOpen.z - 9., uOpen.z + 5., away + 7. * sin(iB.z * 91.)) , w = iA.w;                                  // where the clouds open, each one drifts outwards and melts
  foot.xz += unit(vec3(foot.xz - uOpen.xy, 0.)).xy * (1. - gone) * 7. * step(.01, uOpen.z);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  // a card has six corners and fits its cloud closely: a good part fewer pixels than a rectangle (dev/lantern-bay/sky/hull.py). HULL: height of the shoulders, left and right end of the top, height of the top
  const vec4 HULL[8] = vec4[8](vec4(-0.06, -0.31, 0.34, 1.00), vec4(-0.24, -0.38, 0.58, 0.61), vec4(-0.02, -0.50, 0.30, 1.00), vec4(-0.02, -0.21, 0.34, 0.83), vec4(-0.10, -0.51, 0.54, 0.86), vec4(-0.34, -0.14, 0.39, 0.63), vec4(-0.80, -0.64, 0.57, 0.30), vec4(-0.32, -0.43, 0.13, 0.56));
  float s = w / 3.2, k = mod(iB.x, 8.), flip = iB.x > 7.5 ? -1. : 1.; vec4 h = HULL[int(k + .5)]; vec2 q = position.xy; if (q.y > 1.5) q = vec2(q.x < 0. ? h.y : h.z, h.w); else if (q.y > .5) q.y = h.x;
  vQ = vec2(q.x * flip, q.y); vP = foot + R * vQ.x * w + U * ((q.y * .5 + .5) * 3.2 - .62) * s * iB.y; vUv = (vec2(mod(k, 2.), 3. - floor(k / 2.)) + (q * .5 + .5) * .992 + .004) * vec2(.5, .25);
  vK = vec4(gone * smoothstep(X, X * .86, abs(x)), flip, iB.z, iC.y);
  // the shadow of the islands lies on the clouds below them, a little towards us; that and the air are worked out at the corners
  vec2 su = mapUv(vP.xz - vec2(uMoonAt.x, -1.) * -2.2); vShade.x = texture2D(uShore, su).r * step(0., su.x) * step(su.x, 1.) * step(0., su.y) * step(su.y, 1.); vShade.y = uDark > 0. ? flashAt(vP.xz) : 0.; vShade.z = within(vP.xz);
  float d = length(vP - cameraPosition); vFog = vec4(skyBase(vec3((vP.x - cameraPosition.x) / d, .012, (vP.z - cameraPosition.z) / d)) * .86, (1. - exp(-pow(max(d - 38., 0.) * .0088, 1.35))) * mix(1., .52, iC.y)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
const PUFF_FRAG = COMMON + /* glsl */`
varying vec2 vUv, vQ; varying vec3 vP; varying vec4 vK, vFog; varying vec3 vShade; uniform sampler2D uPuffs;
void main() {
  if (vK.x < .004) discard; vec2 boil = texture2D(uNoise, vQ * vec2(.21, .13) + vK.z * 7. + uTime * .006).rg - .5; vec2 uv = vUv + boil * vec2(.016, .010) * smoothstep(1., .8, max(abs(vQ.x), abs(vQ.y)));
  vec4 t = texture2D(uPuffs, uv); float a = t.a * vK.x; if (a < .004) discard;
  float y = vQ.y * .5 + .5, high = smoothstep(.10, .80, y), d = length(vP - cameraPosition), far = smoothstep(40., 130., d);
  vec3 dir = normalize(vP - cameraPosition), sunny = MOON * mix(1.05, 1.30, uDusk) * mix(1., .55 + .75 * pow(max(dot(dir, normalize(vec3(uMoonAt.x, dir.y, uMoonAt.z))), 0.), 6.), .7);
  float shade = vShade.x;
  vec3 sky = mix(TOP * 2.10 + MID * .30, MID * 1.45 + HAZE * .22, far), c = deepAir() * (.62 + .30 * high);
  c += sky * t.g * (1. - .55 * shade) * (.55 + .45 * high) * .92;
  c += (MID * .9 + HAZE * .12 + TOP * .5) * pow(t.b, 1.3) * .55 * (1. - .4 * shade);
  c += sunny * pow(t.r, 1.35) * (.26 + .50 * far) * (.35 + .65 * high) * (1. - .6 * shade);
  c *= mix(vec3(1.), mix(vec3(.43, .35, .50), vec3(.30, .37, .46), far), uDark);                // storm clouds: slate violet below us, petrol far away
  vec2 gp = vP.xz + vec2(0., (y - .5) * 1.5); vec4 gl = vec4(0.); if (vShade.z > .001) gl = lightAt(gp) * .40 + (lightAt(gp + vec2(1.1, .8)) + lightAt(gp - vec2(1.1, .8))) * .30; vec3 glow = gl.rgb + vec3(1., .52, .20) * gl.a * .55; glow *= vShade.z / (1. + .9 * luma(glow)); c += glow * (.10 + 1.05 * pow(t.g, 1.4)) * exp(-max(1.5 - vP.y, 0.) * .055) * .80;                                                                 // beams and lamps light the tops
  float ahead = length(vP.xz - uWave.xy) - uWave.z, front = uWave.w * (ahead > 0. ? exp(-ahead * ahead * .16) : exp(ahead * .16)); c += (vec3(1., .56, .40) * (.12 + .95 * t.g) + vec3(1., .74, .42) * t.r * .6) * front * .62;
  // lightning somewhere inside: thin places glow, thick ones stand dark before it, and it is brightest where the cloud is deep
  if (vShade.y > .002) { float grain = texture2D(uNoise, vQ * vec2(.13, .10) + vK.z * 3.).g; c += FLASH * vShade.y * ((.05 + 1.05 * pow(t.r, 1.3) + .22 * t.b) * (1.20 - .80 * high) * (.25 + 1.35 * grain) + vShade.y * vec3(1.25, 1.10, .95) * pow(t.r, 2.2) * (1.1 - high) * .85) * mix(1., .60, step(.5, vK.w)); }
  c *= 1. + .12 * uDawn; c = mix(c, vFog.rgb, vFog.a * (1. - .55 * min(vShade.y, 1.)));
  gl_FragColor = vec4(c * a, a);
}`;
/** The floor under the clouds: what one sees between them, and, when they open, the world far below. */
const WATER_VERT = 'varying vec3 vP; void main() { vP = position + vec3(cameraPosition.x, ' + (SEA - 0.9).toFixed(2) + ', cameraPosition.z - 300.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); gl_Position.z = gl_Position.w * .9998; }';              // behind everything, or it would cut off the feet of the clouds
const WATER_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform sampler2D uBelow; uniform vec4 uBelowAt;                      // uBelowAt: left, far edge, size, depth of the land down there
void main() {
  vec3 v = vP - cameraPosition; float d = length(v); vec3 V = v / d; vec2 p = vP.xz;
  float n = texture2D(uNoise, p * vec2(.013, .021) + vec2(uTime * .0011, 0.)).r * .6 + texture2D(uNoise, p * vec2(.037, .055) - vec2(uTime * .0017, 0.)).g * .4;
  vec3 deep = deepAir(), c = deep * (.62 + .70 * smoothstep(.30, .72, n)); c += (MID * .45 + HAZE * .05) * smoothstep(.52, .80, n) * .6; vec4 fl = lightAt(p) * within(p); vec3 fg = fl.rgb + vec3(1., .52, .20) * fl.a * .55; c += fg / (1. + .9 * luma(fg)) * .30 * (.5 + n); if (uDark > 0.) c += FLASH * flashAt(p) * (.10 + 1.5 * n * n);
  if (uOpen.z > .5) {
    float edge = length(p - uOpen.xy) + 9. * (n - .5), hole = smoothstep(uOpen.z + 6., uOpen.z - 12., edge) * uOpen.w;
    if (hole > .003) {
      vec3 hit = cameraPosition + V * ((cameraPosition.y + uBelowAt.w) / max(-V.y, .02)); vec2 uv = (hit.xz - uBelowAt.xy) / uBelowAt.z; float far = length(hit - cameraPosition);
      vec4 w = texture2D(uBelow, clamp(uv, .002, .998)); vec3 land = pow(w.rgb, vec3(2.2)); float inside = smoothstep(0., .06, uv.x) * smoothstep(1., .94, uv.x) * smoothstep(0., .05, uv.y) * smoothstep(1., .95, uv.y);
      const mat2 T1 = mat2(.93, .37, -.37, .93), T2 = mat2(.80, -.60, .60, .80); float seaSpark = smoothstep(.54, .80, texture2D(uNoise, T1 * hit.xz * vec2(.034, .085) + uTime * .008).r * .55 + texture2D(uNoise, T2 * hit.xz * vec2(.075, .13) - uTime * .012).g * .45) * smoothstep(.35, .7, texture2D(uNoise, hit.xz * .011).b);
      vec3 night = vec3(.012, .030, .075), sea = night + HAZE * .035 + MOON * seaSpark * .030 * pow(max(dot(normalize(vec3(V.x, 0., V.z)), normalize(vec3(uMoonAt.x, 0., uMoonAt.z))), 0.), 10.);
      float water = smoothstep(.010, .060, land.b - land.r * 1.25); vec3 b = mix(sea, land * mix(.34, .62, uDawn) + water * MOON * seaSpark * .010, inside); float tw = .75 + .25 * sin(uTime * 2.1 + floor(hit.x * .4) * 1.7 + floor(hit.z * .4) * 2.3); b += vec3(1., .62, .26) * pow(w.a, 1.4) * inside * 2.6 * tw;
      b = mix(b, TOP * .85 + MID * .30, (1. - exp(-max(far - 160., 0.) * .0016)) * .62); b = mix(b, skyBase(vec3(V.x, .012, V.z)) * .80, smoothstep(420., 1100., far) * .92); c = mix(c, b, hole);
    }
  }
  float far = 1. - exp(-pow(max(d - 38., 0.) * .0088, 1.35)); vec3 fogc = skyBase(vec3(V.x, .012, V.z)) * .86; c = mix(c, fogc, far * (1. - .80 * uOpen.w * smoothstep(uOpen.z + 6., uOpen.z - 12., length(p - uOpen.xy))));
  gl_FragColor = vec4(c, 1.);
}`;

const SKY_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform float uStars;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vP - cameraPosition), c = skyBase(d); float h = max(d.y, 0.), az = atan(d.x, -d.z), sun = az - atan(uMoonAt.x, -uMoonAt.z);
  // high feathers of ice: they catch the sun long before anything else does
  vec2 q = vec2(az * 1.1 + h * .5, h * 5.0 + az * .22); float w = texture2D(uNoise, q * vec2(.40, .60) + vec2(uTime * .0009, .13)).r, f = texture2D(uNoise, q * vec2(.80, 2.2) + vec2(uTime * .0014, w * .55)).g * .58 + texture2D(uNoise, q * vec2(1.9, 5.2) - vec2(uTime * .002, w * .7)).b * .30 + texture2D(uNoise, q * vec2(5., 11.) + w * 2.).r * .12;
  float body = smoothstep(.46, .86, f * .72 + w * .40) * smoothstep(.030, .075, h) * (1. - .7 * smoothstep(.18, .6, h)); vec3 lit = HAZE * vec3(1.15, .80, .85) + MOON * .10 * (1. + uDawn);
  c = mix(c, mix(MID * 1.2 + TOP * .5, lit, exp(-h * 6.5) * (.35 + .65 * exp(-sun * sun * 1.6))), body * .72);
  // the last stars, and the morning star low beside the place where the sun will be
  vec2 sp = vec2(az, d.y) * 66., id = floor(sp), fr = fract(sp) - .5; float s = 0.;
  for (int i = 0; i < 2; i++) { vec2 o = id + float(i) * 57.; float g = hash(o); vec2 j = (vec2(hash(o + 3.1), hash(o + 7.7)) - .5) * .7; s += (pow(g, 10.) * 2.2 + step(.66, g) * .12) * smoothstep(.09 + .05 * g, 0., length(fr - j)) * (.7 + .3 * sin(uTime * (1. + g * 2.) + g * 40.)); }
  c += vec3(.90, .92, 1.) * s * smoothstep(mix(.07, .20, uDusk), mix(.22, .50, uDusk), d.y) * mix(1., .30, uDusk) * (1. - uDawn) * (1. - body);
  vec3 at = normalize(vec3(uMoonAt.x + .19, .115, -1.)), mx = normalize(cross(vec3(0., 1., 0.), at)), my = cross(at, mx); vec2 e = vec2(dot(d, mx), dot(d, my)) / .0165; float front = step(0., dot(d, at)), star = exp(-dot(e, e) * 60.) * 3.2 + exp(-abs(e.x) * 5.) * exp(-abs(e.y) * 42.) * .7 + exp(-abs(e.y) * 5.) * exp(-abs(e.x) * 42.) * .7 + exp(-length(e) * 2.4) * .16;
  c += vec3(1., .96, .90) * star * (.88 + .12 * sin(uTime * 2.3)) * front * (1. - uDawn) * (1. - uDark);
  if (uDawn > .001) { vec3 sa = normalize(vec3(uMoonAt.x, mix(-.055, .040, smoothstep(0., 1., uDawn)), uMoonAt.z)); float r = acos(clamp(dot(d, sa), -1., 1.)) / .040; c = mix(c, vec3(5.2, 3.5, 1.7), smoothstep(1.04, .94, r) * smoothstep(-.012, .016, d.y)); c += vec3(1., .60, .26) * exp(-r * .55) * .75 * smoothstep(0., .3, uDawn); }
  if (uFlash[2].z > .002) { vec3 to = unit(vec3(uFlash[2].x - cameraPosition.x, 0., uFlash[2].y - cameraPosition.z)); c += FLASH * uFlash[2].z * pow(max(dot(unit(vec3(d.x, 0., d.z)), to), 0.), 90.) * exp(-h * 16.) * .30; }
  gl_FragColor = vec4(c, 1.);
}`;

const HILL_FRAG = COMMON + /* glsl */`
varying vec3 vP; varying float vK;
void main() { // far peaks that reach through the clouds: cold blue, with the first light on their snow
  vec3 dir = normalize(vP - cameraPosition), sky = skyBase(vec3(dir.x, .012, dir.z)) * .86; float n = texture2D(uNoise, vP.xy * vec2(.021, .011)).r, m = texture2D(uNoise, vP.xy * vec2(.07, .023)).g;
  vec3 rock = mix(TOP * 1.2 + MID * .3, MID * .9 + HAZE * .10, smoothstep(.35, .75, m * .6 + n * .4)), snow = MID * 1.25 + HAZE * .50 + MOON * .16, c = mix(rock, snow, smoothstep(.62, .78, texture2D(uNoise, vP.xy * vec2(.013, .027) + m * .05).b * .45 + m * .15 + smoothstep(4., 46., vP.y) * .62) * .75);
  c = mix(c, sky, .26 + .34 * vK); c = mix(sky, c, smoothstep(-2., 16. + 22. * vK, vP.y)); gl_FragColor = vec4(c, 1.);
}`;

// ───────────────────────── silk balloons: the lamps ─────────────────────────
// position: (round it 0..1, from its mouth 0 to its crown 1). aFill: how full, light inside, which silk, a phase. aSilk: colour of the light it wishes for (0: any)
const BALLOON_VERT = COMMON + /* glsl */`
attribute vec4 aFill; attribute vec3 aSilk; varying vec3 vP, vN; varying vec4 vL; varying vec2 vQ; varying vec3 vSilk;
vec3 skin(float u, float v, float full) {
  float o = clamp(full * 1.45 - (1. - v) * .42, 0., 1.12), a = u * 6.28318, r1 = v > .60 ? .95 * sqrt(max(1. - pow((v - .60) / .402, 2.), 0.)) : mix(.25, .95, sin(1.5708 * pow(v / .60, .92))), y1 = -.62 + 1.78 * v;
  float tired = .50 * (1. - .82 * pow(v, 1.3)) + .06 * sin(v * 9.), y0 = -.66 + .74 * v - .22 * v * v, pleat = cos(a * 12.), r = mix(tired * (1. + .26 * pleat), r1 * (1. + .035 * abs(cos(a * 6.)) - .02), o), y = mix(y0, y1, o);
  vec3 p = vec3(sin(a) * r, y, cos(a) * r); p.x += (1. - o) * .34 * v * v; p.z += (1. - o) * .16 * v * v; return p;                        // asleep it hangs over to one side, like a nightcap
}
void main() {
  float full = aFill.x + .016 * sin(uTime * 1.7 + aFill.w * 9.) * aFill.x, e = .012; vec3 p = skin(position.x, position.y, full), du = skin(position.x + e, position.y, full) - p; float dv = position.y > .9 ? -.02 : .02; vec3 dl = (skin(position.x, position.y + dv, full) - p) * sign(dv);
  vec3 n = cross(du, dl); if (position.y > .985) n = vec3(0., 1., 0.); float lean = aFill.x * (.045 * sin(uTime * .9 + aFill.w * 6.) + .05); p.x += lean * (p.y + .6); p.y += .10 * aFill.x * (.8 + .2 * sin(uTime * 1.2 + aFill.w * 5.));
  mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(p, 1.); vP = w.xyz; vN = mat3(m) * n; vL = aFill; vQ = position.xy; vSilk = aSilk; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BALLOON_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN; varying vec4 vL; varying vec2 vQ; varying vec3 vSilk; uniform vec3 uMoonDir;
void main() {
  vec3 V = normalize(cameraPosition - vP), N = unit(vN); if (dot(N, V) < 0.) N = -N; float full = clamp(vL.x, 0., 1.), k = vL.y, v = vQ.y, g = vQ.x * 12., gore = floor(g), s = abs(fract(g) - .5) * 2., odd = mod(gore, 2.), id = vL.z;
  vec3 cream = vec3(.92, .76, .56), A = id < .5 ? vec3(.78, .15, .09) : id < 1.5 ? vec3(.07, .34, .38) : id < 2.5 ? vec3(.86, .46, .08) : vec3(.36, .12, .38), alb = mix(cream, A, odd);
  float zig = abs(fract(vQ.x * 24.) - .5) * 2., band = step(.44 + .035 * zig, v) * step(v, .56 + .035 * zig); alb = mix(alb, mix(A, cream, odd), band); alb = mix(alb, vec3(.95, .62, .20), step(.085, v) * step(v, .125) + step(.905, v) * step(v, .935));
  if (dot(vSilk, vec3(1.)) > .01) alb = mix(mix(cream, vSilk, .35), vSilk * .8, odd);
  float seam = smoothstep(.90, 1., s), weave = texture2D(uNoise, vec2(vQ.x * 6., v * 2.) + vL.w).r; alb *= (1. - .30 * seam) * (.90 + .20 * weave);
  float up = N.y * .5 + .5, day = mix(.80, 1.02, uDusk) * (1. + .5 * uDawn) * mix(1., .42, uDark), fr = graze(N, V, 3.), nv = max(dot(N, V), 0.);
  vec3 L = mix(vec3(.10, .07, .14), vec3(.19, .19, .39), up * up) * day + vec3(.18, .16, .28) * max(dot(N, vec3(-.30, .40, .86)), 0.) * day + MOON * (smoothstep(-.3, 1., dot(N, uMoonDir)) * .85 + .30 * pow(max(dot(-V, uMoonDir), 0.), 2.)) * mix(.9, 1.3, uDusk);
  vec4 lm = lightAt(vP.xz); lm /= 1. + .9 * max(luma(lm.rgb), lm.a * .5); L += lm.rgb * .7 * exp(-abs(vP.y - 2.6) * .3); if (uDark > 0.) L += FLASH * flashNear(vP.xz) * (.12 + .5 * (1. - up));
  alb = mix(mix(vec3(luma(alb)), alb, .45), alb, smoothstep(.0, .3, full)); vec3 c = alb * L; float fold = (1. - full) * (.5 + .5 * cos(vQ.x * 75.4)); c *= 1. - .55 * fold * smoothstep(1., .2, v);
  // the flame inside: brightest low in the balloon, seen through the cloth, darker where two cloths lie over each other at the rim
  float heat = exp(-pow((v - .26) * 2.0, 2.)) * .85 + .42, body = mix(.42, 1., pow(nv, .8)); vec3 fire = mix(vec3(1., .60, .26), vec3(1., .86, .58), heat * .5); if (dot(vSilk, vec3(1.)) > .01) fire = mix(fire, vSilk + .15, .6); else fire = mix(vec3(.21, .79, .72), fire, smoothstep(.02, .30, full));       // asleep: cool light, like the lamps of all other bays
  c += (alb * 1.55 + .10) * fire * k * heat * body * (1. - .42 * seam) * 1.42;
  c += skyBase(vec3(uMoonAt.x, .03, -1.)) * fr * .34 * up + alb * fr * k * .25; gl_FragColor = vec4(air(c, vP, .2), 1.);
}`;

const theirs = base.HILL_FRAG.split('\nvarying')[0], out = {}; for (const k in base) out[k] = base[k].replace(theirs, COMMON).replace('if (vP.y < uClip) discard;', '');              // there is no water here that could hide anything
// the painted world inside the mirrors: a morning sky over clouds
out.GLASS_FRAG = out.GLASS_FRAG.replace('HAZE * 1.9, MID * 1.5', 'HAZE * (.80 + .90 * uDark), MID * (1.25 + 1.1 * uDark)').replace('mix(HAZE * 1.15, MID * .55', 'mix(HAZE * (.62 + .7 * uDark), MID * (.85 + .9 * uDark)').replace('vec3(.007, .034, .052), smoothstep(bump', 'TOP * .9 + MID * .3, smoothstep(bump').replace('rain * (.012 + .05 * edge) * (.4 + ray)', 'rain * (.050 + .15 * edge) * (.4 + ray)');
return { ...out, COMMON, SOLID_FRAG, WATER_VERT, WATER_FRAG, SKY_FRAG, HILL_FRAG, PUFF_VERT, PUFF_FRAG, BALLOON_VERT, BALLOON_FRAG };
}
