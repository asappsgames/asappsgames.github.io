// How the sunken city looks: blue-green water all around, light that falls through the surface in shafts and draws a moving net on the sand, old warm stone, corals that glow when light finds them.
// Same interface as shaders.js; what is not here (sprites, beams, the hint) comes from there. `look` holds the colours of the bay (linear light).
//
// Material codes in the vertices (written by dev/lantern-bay/deep/shapes.py): aMat.x .06 stone, .12 coral, .20 weed, .27 skin of the turtle, from .35 metal. aMat.z on coral: how strongly it answers light; on stone and glass .5 a window that wakes.
// uCaust: a tile with the net of light. uLive: how strongly living light glows by itself. uGlowRing: a wave of light over the floor (x, z, how far, how strong). uSwim: 0 the city sleeps, 1 it is on its way. uTravel: how far it has come. uStream: the current (x, z).
import { colourShaders } from './colour.js';
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(5)).join(', ')})`;

const common = (look) => /* glsl */`
precision highp float;
uniform float uTime, uWake, uClip, uLive, uSwim, uHerUp, uTravel, uPearlK, uNight, uGale; uniform vec2 uDrift;      // uHerUp: how far she has lifted her head. uGale, uDrift: how strong the current of the night tide is, how far it has carried things (deep-night.js)
uniform vec3 uMoonAt, uHaze, uMid, uTop, uPearl, uHeart;          // uHeart: the middle of the town, it always stands in the light
uniform vec4 uMap, uGlowRing; uniform vec2 uStream;
uniform sampler2D uLight, uNoise, uCaust;
#define HAZE uHaze
#define MID uMid
#define TOP uTop
const vec3 MOON = ${v3(look.moon)};
const vec3 PEARL = vec3(1., .70, .42);
#define SUN (TOP * .84 + vec3(.150, .122, .076) * (.12 + 2.55 * TOP.g))      // light from above still has some white in it, or every stone and coral would be the same green
vec3 unit(vec3 v) { return v / max(length(v), 1e-4); }
vec2 mapUv(vec2 p) { return (p - uMap.xy) / uMap.zw; }
vec4 lightAt(vec2 p) { return texture2D(uLight, mapUv(p)); }                  // rgb: beams and coloured lamps, a: warm lamps
float luma(vec3 c) { return dot(c, vec3(.25, .6, .15)); }
float graze(vec3 n, vec3 v, float k) { return pow(clamp(1. - dot(n, v), 0., 1.), k); }
/** Water without end: light above, dark below. */
vec3 skyBase(vec3 d) {
  float h = d.y; vec3 c = mix(HAZE, MID, smoothstep(-.03, .20, h)); c = mix(c, TOP, smoothstep(.12, .62, h));
  float m = clamp(dot(unit(vec3(d.x, max(h, 0.), d.z)), unit(uMoonAt)), 0., 1.); m *= m; c += TOP * (m * m * .42 + m * m * m * m * m * .55);
  return c * mix(.46, 1., smoothstep(-.34, .04, h));
}
/** The net of light that the waves far above draw on everything. */
float net(vec2 p) {
  vec2 a = p * .062 + uStream * .02; float t = uTime * .011; float x = texture2D(uCaust, a + vec2(t, t * .7)).r, y = texture2D(uCaust, mat2(.80, -.60, .60, .80) * a * 1.21 + vec2(-t * .9, t * 1.1) + .37).r;
  return min(x, y);
}
/** Clouds of light: where the shafts come down there is more of it. */
float pools(vec2 p) { return smoothstep(.40, .66, texture2D(uNoise, p * .013 + vec2(uTime * .0021, -uTime * .0013)).r * .65 + texture2D(uNoise, p * .031 - vec2(uTime * .0030, 0.)).g * .35) + .85 * exp(-dot(p - uHeart.xz + vec2(3., 2.), p - uHeart.xz + vec2(3., 2.)) / 70.); }
/** Where the current runs strongest: broad tongues that travel with it. Whatever lives lights up where one of them touches it. */
float gust(vec2 p) {
  if (uGale < .001) return 0.; vec2 q = p - uDrift; return uGale * smoothstep(.47, .72, texture2D(uNoise, vec2(q.x * .0125, q.y * .030)).r * .65 + texture2D(uNoise, vec2((q.x - uDrift.x * .2) * .034, q.y * .072)).g * .40);
}
vec3 airWith(vec3 c, vec3 p, float mist, vec4 l) {
  vec3 v = p - cameraPosition; float d = length(v); vec3 dir = v / d; float far = 1. - exp(-pow(max(d - 20. + 5. * uGale, 0.) * .0135 * (1. + .45 * uGale), 1.25));
  c *= exp(-max(d - 14., 0.) * vec3(.0105, .0016, .0008));                      // water drinks the red first
  vec3 fogc = skyBase(vec3(dir.x, dir.y * .8 + .01, dir.z)); vec3 glow = l.rgb * .16 + vec3(1., .50, .20) * l.a * .14; glow /= 1. + 2.2 * luma(glow);
  float n = texture2D(uNoise, p.xz * .017 + vec2(uTime * .0035, uTime * .002)).r, low = mist * exp(-max(p.y, 0.) * .9) * smoothstep(.35, .75, n) * smoothstep(24., 70., d) * .42;
  if (uGale > .001) low = max(low, gust(p.xz * vec2(1., 1.4)) * .60 * exp(-max(p.y - .2, 0.) * .75) * smoothstep(13., 40., d));                                       // sand that the current carries along
  c = mix(c, fogc * 1.08 + glow * .6 + vec3(.012, .020, .018) * uGale, low); return mix(c, fogc + glow * .12 * exp(-max(p.y, 0.) * .3), far);
}
vec3 air(vec3 c, vec3 p, float mist) { return airWith(c, p, mist, lightAt(p.xz)); }
/** How strongly the wave of light glows here. */
float waveAt(vec2 p) { float a = length(p - uGlowRing.xy) - uGlowRing.z; return uGlowRing.w * exp(-pow(max(a, 0.) / 1.8, 2.)) * exp(min(a, 0.) * .16); }`;

// How the water moves what grows in it: slow, and the tip later than the foot.
const SWAY = /* glsl */`
  { float s = aMat.w; if (s > 0.) { float ph = uTime * .62 + w.x * .13 + w.z * .09, a = ph - s * 2.4; vec2 k = vec2(sin(a) + .28 * sin(a * 2.7 + w.z), .55 * sin(a * .83 + 1.3) + .16 * sin(a * 3.1 + w.x)) * .92 + uStream * (.75 + .25 * sin(uTime * 2.1 - s * 3. + w.x)); w.xz += k * s; w.y -= dot(k, k) * s * s * .20; } }`;

/** The hexagons in the floor: x how near to a joint, y which one. Everybody takes them for the paving of the old city. */
const PLATES = /* glsl */`
vec2 plates(vec2 p) {
  p = p * .118 + vec2(.21, .05); const vec2 s = vec2(1., 1.7320508); vec4 h = floor(vec4(p, p - vec2(.5, 1.)) / s.xyxy) + .5; vec4 q = vec4(p - h.xy * s, p - (h.zw + .5) * s);
  vec4 k = dot(q.xy, q.xy) < dot(q.zw, q.zw) ? vec4(q.xy, h.xy) : vec4(q.zw, h.zw + .5); vec2 a = abs(k.xy); return vec2(.5 - max(dot(a, s * .5), a.x), fract(sin(dot(k.zw, vec2(41.3, 289.1))) * 43758.5));
}`;

export function deepShaders(look, base) {
  const COMMON = common(look);

  const SOLID_VERT = COMMON + base.SOLID_VERT.slice(base.SOLID_VERT.indexOf('attribute vec4 aCol')).replace(/float sway = aMat\.w[\s\S]*?(?=vP = w\.xyz)/, SWAY + '\n  ');

  // Stone, coral, weed, brass, glass panes, and the skin of what sleeps here.
  const SOLID_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying float vMoon; varying vec2 vInst;
uniform vec3 uMoonDir, uLampPos[4], uLampCol[4]; uniform vec4 uWoke; uniform float uWin; uniform int uLamps; uniform highp sampler2D uMoonMap; uniform mat4 uMoonMat;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.2, 37.7))) * 43758.5453); }
#ifdef HER
/** Scales: x how far from the seam between two of them, y which one. */
vec2 scales(vec3 p) {
  vec3 i = floor(p); float a = 9., b = 9., id = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = i + vec3(float(x), float(y), float(z)), o = fract(sin(vec3(dot(g, vec3(127.1, 311.7, 74.7)), dot(g, vec3(269.5, 183.3, 246.1)), dot(g, vec3(113.5, 271.9, 124.6)))) * 43758.5453); float d = length(g + .15 + .7 * o - p); if (d < a) { b = a; a = d; id = o.x; } else b = min(b, d); } return vec2(b - a, id);
}
#endif
void main() {
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); float dist = distance(vP, cameraPosition);
  vec3 alb = pow(clamp(vCol.rgb, 0., 1.), vec3(2.2)); float ao = clamp(vCol.a, 0., 1.);
  #ifdef INST
  ao = mix(1., ao, .72);
  #endif
  float metal = vMat.x, gloss = clamp(vMat.y, 0., 1.), emit = clamp(vMat.z, 0., 1.), code = step(metal, .31);
  float skin = code * step(.235, metal), weed = code * step(.16, metal) * (1. - skin), coral = code * step(.09, metal) * (1. - skin) * (1. - weed), stone = code * step(.03, metal) * (1. - skin) * (1. - weed) * (1. - coral); metal *= 1. - code;
  if (weed > .5 && dot(N, V) < 0.) N = -N;
  // grain: the same noise from three sides
  vec3 b = abs(N); b /= b.x + b.y + b.z; vec3 q = vP * .42; vec4 g = texture2D(uNoise, q.zy) * b.x + texture2D(uNoise, q.xz) * b.y + texture2D(uNoise, q.xy) * b.z; float rough = stone + skin * .5;
  #ifdef FINE
    vec4 g2 = texture2D(uNoise, q.zy * 3.1) * b.x + texture2D(uNoise, q.xz * 3.1) * b.y + texture2D(uNoise, q.xy * 3.1) * b.z;
    alb *= mix(1., .60 + .52 * g.r + .36 * g2.g, (.9 - metal * .5) * rough) * mix(1., .70 + .60 * g2.r, coral * .7);
    alb *= 1. - .34 * stone * smoothstep(.024, .0, abs(g.b * .6 + g2.r * .4 - .5)) * smoothstep(.44, .6, g.g);                                                   // hair cracks
    N = unit(N + (vec3(g2.b, g2.r, g2.g) - .5) * (.36 * stone + .42 * coral + .22 * skin + .10 * metal));
    #ifdef RICH
      float close = smoothstep(60., 18., dist); const mat2 R1 = mat2(.829, .559, -.559, .829) * 11.3, R2 = mat2(.454, -.891, .891, .454) * 17.9;                     // two turned layers, or the grid of the noise shows like knitting
      vec4 g4 = (texture2D(uNoise, R1 * q.zy) + texture2D(uNoise, R2 * q.zy + .37).gbra) * .5 * b.x + (texture2D(uNoise, R1 * q.xz) + texture2D(uNoise, R2 * q.xz + .37).gbra) * .5 * b.y + (texture2D(uNoise, R1 * q.xy) + texture2D(uNoise, R2 * q.xy + .37).gbra) * .5 * b.z; g4 = clamp((g4 - .5) * 1.5 + .5, 0., 1.);
      N = unit(N + (vec3(g4.b, g4.r, g4.g) - .5) * close * (.42 * stone + .50 * coral + .2 * skin)); alb *= mix(1., .60 + .78 * g4.r, close * (.75 * stone + .6 * coral));
    #endif
  #else
    alb *= mix(1., .55 + .82 * g.r, .85 * rough + .4 * coral); N = unit(N + (g.gbr - .5) * .30 * (rough + coral));
  #endif
  // sand lies on everything that is low and flat
  float dust = stone * smoothstep(.55, .95, N.y) * smoothstep(1.7, .0, vP.y) * smoothstep(.40, .60, g.g) * .6 + stone * smoothstep(.30, .02, vP.y + (g.r - .5) * .35); alb = mix(alb, vec3(.44, .37, .24) * (.7 + .5 * g.r), clamp(dust, 0., .9)); ao *= mix(1., .50 + .50 * smoothstep(-.02, .34, vP.y), stone);                       // the sand round every foot lies in its shadow, so heaped sand has no edge
  float seam = 0.;
  #ifdef HER
    { bool leg = vObj.x > 11. || vObj.x < -10.5 || abs(vObj.z) > 6.5; float horn = smoothstep(6.6, 8.2, vObj.x) * float(HER), belly = smoothstep(.10, -.45, vN.y) * float(HER); vec2 sc = scales(vObj * vec3(1., 1.12, 1.) / mix(1.42, 1.9, 1. - float(HER)) + 3.); float shown = smoothstep(.04, .55, uHerUp), h = smoothstep(.0, .20, sc.x) * (1. - horn) * (1. - belly * .85) * shown; seam = (1. - smoothstep(.03, .13, sc.x)) * (1. - horn) * (1. - belly * .7) * shown;      // shown: as long as she sleeps she is a mossy hill, nothing more
      vec3 dpx = dFdx(vP), dpy = dFdy(vP), r1 = cross(dpy, N), r2 = cross(N, dpx); float det = dot(dpx, r1); N = unit(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * .30);
      vec3 scale = mix(vec3(.105, .085, .034), vec3(.30, .215, .075), sc.y * .7 + g.g * .5) * (.62 + .55 * smoothstep(.05, .6, sc.x)); alb = mix(scale, vec3(.60, .56, .34), seam * .85); alb = mix(alb, vec3(.62, .60, .40) * (.8 + .3 * g.r), belly * .85); alb = mix(alb, mix(vec3(.40, .29, .10), vec3(.15, .10, .035), smoothstep(.35, .75, g.r + .35 * sin(vObj.x * 2.2 + vObj.y))), horn); { float lx = vObj.x - 4.1, my = 2.62 - .16 * lx + .62 * exp(-max(lx, 0.) * 1.5) - .05 * sin(lx * 1.3), line = float(HER) * smoothstep(.0, .5, lx) * smoothstep(9.8, 9.0, vObj.x) * smoothstep(.17, .05, abs(vObj.y - my)); alb *= 1. - .82 * line; seam *= 1. - line; }                                      // she smiles a little, as turtles do
      alb = mix(alb, vec3(.07, .13, .06), .45 * smoothstep(.45, .75, g.b + .25 * vN.y - .1) * (1. - .7 * uHerUp)); vec3 hill = mix(vec3(.215, .20, .135), vec3(.085, .135, .065), smoothstep(.38, .62, g.g * .6 + g.b * .4 + .22 * vN.y)) * (.62 + .6 * g.r); alb = mix(hill, alb, shown); gloss = mix(.12, mix(.30, .55, horn), shown); emit = seam; }
  #endif
  float sun = mix(vMoon, 1., weed * .40);
  #ifdef RICH
    { vec4 m = uMoonMat * vec4(vP + unit(vN) * .12, 1.); float turn = hash(vec3(gl_FragCoord.xy, 0.)) * 6.28; sun = 0.; for (int i = 0; i < 6; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + .5) / 6.) * .0011; sun += step(m.z - .0012, texture2D(uMoonMap, m.xy + vec2(cos(a), sin(a)) * r).r); } sun /= 6.; }
  #endif
  // light: from above through the waves, a soft glow from all sides, the pearl, the lamps
  float up = N.y * .5 + .5, open = ao * ao * .4 + ao * .6, deepest = smoothstep(-1., 17., vP.y); vec2 slant = vP.xz - uMoonDir.xz / max(uMoonDir.y, .3) * vP.y; float ca = net(slant), pool = pools(slant);
  vec3 L = mix(HAZE * .95 + vec3(.010, .016, .018), MID * .95 + TOP * .75 + vec3(.012, .014, .012), up * up) * open * (.90 + .50 * deepest) * (1. + .5 * weed); L += (MID * .42 + vec3(.030, .046, .046)) * max(dot(N, vec3(.28, .38, .88)), 0.) * ao;                                          // a little white in it, or all stone would be green
  L += SUN * max(dot(N, uMoonDir) * .85 + .15, 0.) * sun * (.5 + .5 * ao) * (.65 + 1.35 * pool) * (.52 + 3.1 * ca) * (1. + .5 * deepest) * mix(1., .72, weed);
  { vec3 d = uPearl - vP; float r2 = dot(d, d); L += PEARL * uPearlK * 1.15 * max((dot(N, d * inversesqrt(r2)) + .5) / 1.5, 0.) * (.4 + .6 * ao) * mix(.34, 1., smoothstep(4., 34., r2)) / (1. + r2 * .020); }
  vec3 spec = vec3(0.); float vis[4]; vis[0] = vVis.x; vis[1] = vVis.y; vis[2] = vVis.z; vis[3] = vVis.w; float soft = mix(.30, .70, max(weed, coral));
  for (int i = 0; i < 4; i++) {
    if (i >= uLamps) break; vec3 d = uLampPos[i] - vP; float r2 = dot(d, d); vec3 l = d * inversesqrt(r2);
    L += uLampCol[i] * max((dot(N, l) + soft) / (1. + soft), 0.) * vis[i] / (1. + r2 * .085) * (.45 + .55 * ao) * mix(1., .5, weed); spec += uLampCol[i] * pow(max(dot(N, normalize(l + V)), 0.), 40.) * vis[i] / (1. + r2 * .05);
  }
  vec4 spill = lightAt(vP.xz), lm = spill / (1. + .75 * max(luma(spill.rgb), spill.a * .5)); float lx = lightAt(vP.xz + vec2(.7, 0.)).a, lz = lightAt(vP.xz + vec2(0., .7)).a;
  vec3 from = normalize(vec3((lx - lm.a) * 4., .55, (lz - lm.a) * 4.)), near = lm.rgb + vec3(1., .58, .26) * lm.a * .40; float hgt = exp(-abs(vP.y - 2.6) * .30);
  L += near * hgt * (.35 + .65 * max(dot(N, from), 0.)) * (.35 + .65 * ao) * mix(1., .55, weed); L /= 1. + .17 * luma(L);
  #ifdef HER
    L += uHerUp * ((SUN * 1.1 + vec3(.10, .085, .05)) * max(dot(N, normalize(vec3(-.35, .55, .76))) * .8 + .2, 0.) + PEARL * .42 * max(dot(N, normalize(vec3(.75, .10, .65))), 0.)) * (.4 + .6 * ao);                                              // she is meant to be seen: a light of her own
  #endif
  vec3 c = alb * L * (1. - metal * .80);
  if (weed > .5) c += alb * (SUN + MID * .5) * (.40 + 1.1 * sun * (.4 + 1.8 * ca)) * (.35 + .65 * clamp(dot(-V, uMoonDir) * .5 + .8, 0., 1.)) * ao * .75;                              // light shines through leaves
  // shine
  vec3 r = reflect(-V, N); float fr = graze(N, V, 4.);
  vec3 env = mix(HAZE * .5, skyBase(vec3(r.x, r.y, r.z)) * 1.25, smoothstep(-.5, .35, r.y)) + TOP * ca * .5 * smoothstep(.1, .8, r.y) + near * hgt * mix(.5, .12 + .6 * pow(max(dot(r, from), 0.), 3.), metal);
  { vec3 d = normalize(uPearl - vP); env += PEARL * uPearlK * .5 * pow(max(dot(r, d), 0.), 12.); }
  env += metal * vec3(.085, .056, .020) * (.5 + .5 * N.y);                      // brass stays brass, also in green water
  float ms = pow(max(dot(N, normalize(uMoonDir + V)), 0.), mix(12., 90., gloss)); vec3 tone = mix(vec3(1.), alb * 1.9, metal);
  c += (env * mix(.05 + .5 * fr, 1., metal) * tone * gloss * 1.25 + (TOP * ms * 1.6 * sun + spec * 1.3) * gloss * mix(vec3(.5), alb * 2., metal)) * ao; c += (MID * .8 + TOP * .4) * fr * .34 * ao * up;
  // what lives here answers light: with its own colour, and tips glow longer than stems
  float touched = gust(vP.xz), wave = waveAt(vP.xz) + touched * .60;
  if (coral > .5) { float touch = luma(lm.rgb) * .9 + lm.a * .55, beat = .75 + .25 * sin(uTime * .9 + vP.x * .8 + vP.z * .6); c += pow(alb, vec3(1.25)) * emit * (uLive * beat * (.30 + .45 * uNight) + min(touch, 1.4) * 1.15 + wave * 2.4) * (.55 + .8 * fr); }
  if (skin > .5) { float glow = emit * (uSwim * (.16 + .50 * pow(.5 + .5 * sin(uTime * 1.1 - vObj.x * .35), 3.)) + wave * .7); c += vec3(.14, .95, .72) * glow; }
  if (weed > .5) c += alb * wave * .30 * (.3 + vMat.w) + vec3(.08, .85, .66) * touched * (.14 + 1.5 * vMat.w * vMat.w) * .75;
  if (code < .5 || (stone + coral + weed + skin) < .1) { // windows wake in order
    if (emit > .02 && emit < .65) {
      #ifndef SHADED
        float order = vInst.y;
      #else
        float order = clamp(length(vP.xz - uHeart.xz) / 34. + hash(floor(vP * 1.6)) * .10, 0., .96);
      #endif
      float win = max(uWin, step(order, 1.) * (order + (uWoke.z - length(vP.xz - uWoke.xy)) / 34.));      // uWoke: the wave of light that runs outwards from the last lamp
      float late = step(.93, fract(sin(dot(floor(vP * 1.6), vec3(39.3, 11.1, 83.2))) * 24634.63)) * .5, on = max(smoothstep(order, order + .035, win), late * step(0., order)), pop = on * (1. + .8 * exp(-max(win - order, 0.) * 26.) * step(.001, win));
      c = mix(alb * HAZE * .5 + min(env, vec3(.3)) * .18, vec3(3.3, 2.15, 1.10) * (.75 + .25 * alb) * pop, on);
    }
  }
  #ifdef TOUCH
    c += (alb * .8 + .12) * vec3(1.6, 1.1, .55) * vInst.x * (.16 + 1.5 * graze(N, V, 2.) + .7 * max(N.y, 0.));
  #endif
  #ifdef HER
    gl_FragColor = vec4(mix(airWith(c, vP, .5, spill), c, .50 * uHerUp), 1.);
  #else
    gl_FragColor = vec4(airWith(c, vP, .5, spill), 1.);
  #endif
}`;

  // The sea floor: sand that the current has combed, the joints of great six-sided plates, the net of light, shadows, and the glow of the beams.
  const WATER_FRAG = COMMON + PLATES + /* glsl */`
varying vec3 vP; uniform sampler2D uRipple, uShore; uniform highp sampler2D uMoonMap; uniform mat4 uMoonMat; uniform vec3 uMoonDir; uniform float uUp, uEasy; uniform vec4 uShell;      // uEasy: 1 on the lowest picture step: no pebbles, no mica, fewer looks at the shadows
      // uUp: everything has come up, shadows stand still. uShell: middle and half axes of what the city stands on
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 v = vP - cameraPosition; float d = length(v), t = uTime; vec3 V = v / d; vec2 p = vP.xz, uvm = mapUv(p); float inside = step(0., uvm.x) * step(uvm.x, 1.) * step(0., uvm.y) * step(uvm.y, 1.);
  vec2 ring = texture2D(uRipple, uvm).rg * inside; float shore = texture2D(uShore, uvm).r * inside;
  vec4 big = texture2D(uNoise, p * .019 + .31), mid = texture2D(uNoise, p * .071 + vec2(.2, .7)), fine = texture2D(uNoise, p * .47); vec2 pl = plates(p + (mid.rg - .5) * .5);
  // ripples: combed sand, in fields, bent round everything that stands in it
  float field = smoothstep(.40, .60, big.g) * smoothstep(100., 26., d), way = p.y * 2.9 + p.x * .75 + (big.r - .5) * 26. + (mid.r - .5) * 5. + shore * 3.0, w = abs(fwidth(way)) + .001, k = field * smoothstep(1.6, .5, w) * (1. - .7 * smoothstep(.05, .012, pl.x)); float s = sin(way), crest = s * .5 + .5;
  vec3 N = unit(vec3((mid.g - .5) * .55 + (fine.r - .5) * .30 + (big.b - .5) * .5 - .14 * k * cos(way), 1., (mid.b - .5) * .55 + (fine.g - .5) * .30 + (big.a - .5) * .5 - .42 * k * cos(way)) + vec3(ring.x, 0., ring.y) * .35);
  float joint = smoothstep(.030, .004, pl.x + (fine.b - .5) * .012) * (1. - smoothstep(.10, .22, shore)), buried = smoothstep(.36, .60, big.a * .6 + mid.b * .4 + .10); joint *= mix(1., .22, buried); float lip = smoothstep(.060, .030, pl.x) * smoothstep(.012, .030, pl.x) * (1. - buried);
  vec3 alb = mix(vec3(.40, .335, .215), vec3(.56, .49, .345), big.r * .5 + mid.g * .5) * (.80 + .40 * fine.g) * (1. - .16 * k * (1. - crest)); alb = mix(alb, vec3(.35, .345, .26) * (.75 + .5 * mid.a) * (.92 + .16 * pl.y), .55 * (1. - buried)); alb = mix(alb, vec3(.10, .15, .095), joint * .78); alb *= 1. + .20 * lip;
  if (uEasy < .5 && d < 48.) { vec2 id = floor(p * 1.9), f = fract(p * 1.9) - .5; float h = hash(id); vec2 o = (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .6; float e = length((f - o) * vec2(1., 1. + h)) - .03 - .11 * fract(h * 37.), near = smoothstep(48., 20., d) * step(.80, h) * step(.42, texture2D(uNoise, p * .055 + .6).g); alb = mix(alb, mix(vec3(.20, .17, .13), vec3(.80, .74, .62), step(.86, h)), smoothstep(.02, -.02, e) * near * .8); alb *= 1. - .35 * smoothstep(.10, .0, e) * smoothstep(-.02, .02, e) * near; }      // pebbles and bits of shell
  alb = mix(alb, vec3(.12, .17, .10), smoothstep(.16, .46, shore) * .42);                                                                                  // green round the feet of things
  // light
  float sun = 1.; if (uEasy > .5) { vec4 m = uMoonMat * vec4(vP + vec3(0., .05, 0.), 1.); float turn = hash(gl_FragCoord.xy) * 6.28, r = .0012; sun = mix(1., .5 * (step(m.z - .0010, texture2D(uMoonMap, m.xy + vec2(cos(turn), sin(turn)) * r).r) + step(m.z - .0010, texture2D(uMoonMap, m.xy - vec2(cos(turn), sin(turn)) * r).r)), uUp * step(0., m.x) * step(m.x, 1.) * step(0., m.y) * step(m.y, 1.)); }
  else { vec4 m = uMoonMat * vec4(vP + vec3(0., .05, 0.), 1.); float turn = hash(gl_FragCoord.xy) * 6.28, o = 0.; for (int i = 0; i < 4; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + .5) / 4.) * .0021; o += step(m.z - .0010, texture2D(uMoonMap, m.xy + vec2(cos(a), sin(a)) * r).r); } sun = mix(1., o * .25, uUp * step(0., m.x) * step(m.x, 1.) * step(0., m.y) * step(m.y, 1.)); }
  float ca = net(p), pool = pools(p), ao = 1. - .62 * smoothstep(.12, .62, shore), up = N.y; vec4 spill = lightAt(p), lm = spill / (1. + .55 * max(luma(spill.rgb), spill.a * .5));
  vec3 L = (HAZE * .30 + MID * .50 + TOP * .42) * ao * (.55 + .45 * N.y) + SUN * max(dot(N, uMoonDir), 0.) * sun * (.40 + 1.30 * pool) * (.36 + 3.1 * ca) * mix(1., .75, smoothstep(30., 90., d));
  { vec3 q = uPearl - vP; float r2 = dot(q, q); L += PEARL * uPearlK * 1.0 * max(dot(N, q * inversesqrt(r2)), 0.) * ao / (1. + r2 * .020); }
  vec3 lit = lm.rgb * 1.05 + vec3(1., .58, .26) * lm.a * .62; L += lit * (.62 + .38 * dot(N, unit(vec3((lightAt(p + vec2(.8, 0.)).a - lm.a) * 3., 1., (lightAt(p + vec2(0., .8)).a - lm.a) * 3.)))) * (.45 + .55 * ao); L /= 1. + .15 * luma(L);
  vec3 c = alb * L * 1.08; c += alb * lit * length(ring) * .8;
  if (uEasy < .5 && d < 44.) c += (TOP + lit * .8) * step(.985, hash(floor(p * 11.))) * smoothstep(.45, .10, length(fract(p * 11.) - .5)) * pow(max(sin(hash(floor(p * 11.) + 2.) * 700. + dot(V, vec3(40., 17., 31.)) + t * .5), 0.), 10.) * smoothstep(44., 18., d) * .30 * sun;       // grains of mica
  // the plates wake
  float wave = waveAt(p), alive = uSwim * (.16 + .30 * pow(.5 + .5 * sin(t * .9 - length(p - uShell.xy) * .16), 3.)); float gale = gust(p), seam = smoothstep(.050, .0, pl.x) * .30 + smoothstep(.018, .004, pl.x) * .9;
  c += mix(vec3(.10, .92, .70), vec3(.20, .62, 1.), .5 + .5 * sin(p.x * .11 + p.y * .07)) * seam * (wave * 1.15 + alive) * (1. - .8 * smoothstep(.2, .5, shore)) + vec3(.12, .75, .62) * wave * .035;
  if (uGale > .001) { // the current: tongues of sand, and sparks of living light that wake in them
    float run = texture2D(uNoise, vec2((p.x - uDrift.x) * .05, p.y * .36 + sin(p.x * .10 + t * .2) * .22)).r * .6 + texture2D(uNoise, vec2((p.x - uDrift.x * 1.25) * .12, p.y * .9)).g * .45; c += vec3(.50, .44, .32) * L * smoothstep(.50, .80, run) * uGale * .42;
    vec2 cell = floor(p * 2.3), f = fract(p * 2.3) - .5; float h = hash(cell); vec2 o = vec2(hash(cell + 5.3), hash(cell + 9.1)) - .5; c += vec3(.12, .95, .72) * gale * (.022 + 1.5 * step(.86, h) * smoothstep(.13, .0, length(f - o * .7)) * (.5 + .5 * sin(t * (2. + 4. * h) + h * 40.))) * smoothstep(75., 20., d); }
  c = airWith(c, vP, .8, spill);
  if (uSwim > .001) { // she has left the ground: beyond the edge of her shell there is only deep water
    float e = length((p - uShell.xy) / uShell.zw) + (mid.r - .5) * .03, off = smoothstep(.985, 1.0, e) * uSwim, rim = smoothstep(.90, .985, e) * (1. - smoothstep(.985, 1.0, e)) * uSwim; vec3 under = skyBase(vec3(V.x, V.y * 1.5, V.z)) * mix(1., .80, smoothstep(.0, -.30, V.y));
    c = mix(c + vec3(.10, .80, .62) * rim * .22, under, off); }
  gl_FragColor = vec4(c, 1.);
}`;

  // The net of light, worked out once: thin bright seams between cells, soft light inside them.
  const CAUST_FRAG = /* glsl */`
uniform sampler2D uNoise;
vec2 h2(vec2 p, float n, float s) { p = mod(p, n); return fract(sin(vec2(dot(p, vec2(127.1, 311.7)) + s, dot(p, vec2(269.5, 183.3)) + s * 1.7)) * 43758.5453); }
float edge(vec2 x, float n, float s) {
  vec2 i = floor(x), f = fract(x), o = vec2(0.), best = vec2(0.); float d = 9.;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 g = vec2(float(a), float(b)), r = g + .10 + .80 * h2(i + g, n, s) - f; float k = dot(r, r); if (k < d) { d = k; best = r; o = g; } }
  float e = 9.; for (int a = -2; a <= 2; a++) for (int b = -2; b <= 2; b++) { vec2 g = o + vec2(float(a), float(b)), r = g + .10 + .80 * h2(i + g, n, s) - f; if (dot(best - r, best - r) > 1e-5) e = min(e, dot(.5 * (best + r), normalize(r - best))); }
  return e;
}
void main() {
  vec2 w = (texture2D(uNoise, vUv * 2.).rg - .5) * .085 + (texture2D(uNoise, vUv * 6.).gb - .5) * .022; float a = edge((vUv + w) * 7., 7., 1.), b = edge((vUv + w * .8 + .13) * 11., 11., 7.), n = texture2D(uNoise, vUv * 3. + .2).r;
  float thin = mix(.030, .075, n), v = exp(-a / thin) * .85 + exp(-a / .20) * .26 + (exp(-b / (thin * .8)) * .45 + exp(-b / .16) * .16) * smoothstep(.35, .65, n); gl_FragColor = vec4(clamp(v, 0., 1.));
}`;

  const SKY_FRAG = COMMON + /* glsl */`
varying vec3 vP;
void main() {
  vec3 d = normalize(vP - cameraPosition), sun = unit(uMoonAt); vec3 c = skyBase(d); float az = atan(d.x, -d.z), az0 = atan(sun.x, -sun.z), el = asin(clamp(d.y, -1., 1.)), el0 = asin(sun.y);
  // shafts: they all come from one point above the picture
  float a = atan(az - az0, max(el0 - el, .02)), far = el0 - el, t = uTime; float r1 = texture2D(uNoise, vec2(a * 1.9 + t * .0045, far * .05 + t * .002)).r, r2 = texture2D(uNoise, vec2(a * 5.2 - t * .0070, .37 + far * .04)).g, rays = smoothstep(.42, .74, r1 * .62 + r2 * .42);
  c += TOP * rays * smoothstep(-.16, .30, d.y) * smoothstep(1.35, .5, abs(a)) * (.55 + .55 * smoothstep(.0, .5, d.y));
  // the surface, far above: it only shows where one looks up
  float roof = smoothstep(.42, .85, d.y); if (roof > 0.) { vec2 p = d.xz / max(d.y, .2) * 9.; c += TOP * net(p * 2.2) * roof * 1.6; }
  gl_FragColor = vec4(c, 1.);
}`;

  // Ruins on the way to the horizon: only shapes in the haze. When she swims they come towards us and pass on both sides.
  const HILL_VERT = /* glsl */`
attribute float aK; attribute vec2 aRow; varying float vK; varying vec3 vP; uniform float uTravel, uSwim;
void main() {
  vK = fract(aK); vec3 p = position; float z = -330. + mod(aRow.y + 330. + uTravel, 300.), near = smoothstep(-250., -40., z); p.z += z; p.x += aRow.x * (1. + uSwim * near * 1.4) + sign(aRow.x) * uSwim * near * 26.; p.y = p.y * step(z, mix(-52., -8., step(.02, uSwim))) - uSwim * 5. - near * uSwim * 3.; vP = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
  const HILL_FRAG = COMMON + /* glsl */`
varying vec3 vP; varying float vK;
void main() {
  vec3 v = vP - cameraPosition; float d = length(v); vec3 dir = v / d, back = skyBase(vec3(dir.x, dir.y * .8 + .01, dir.z)); float n = texture2D(uNoise, vP.xy * .045 + vP.z * .013).r;
  float thick = max(mix(.66 + .14 * uSwim, .955, smoothstep(70., 250., d)), .985 * uSwim * smoothstep(-130., -62., vP.z)); vec3 c = mix(back * (.30 + .30 * vK + .16 * n), back, thick); c = mix(back * .97, c, smoothstep(-3. - 9. * uSwim, 5., vP.y));
  gl_FragColor = vec4(c, 1.);
}`;

  // Mirrors and the crystal: a small painted world under water slides through the glass.
  const GLASS_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst; uniform vec3 uMoonDir;
void main() {
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; vec3 r = reflect(-V, N), warm = vec3(1., .82, .54); float f = graze(N, V, 3.); vec4 lm = lightAt(vP.xz);
  #ifdef PRISM
    vec2 e2 = min(vVis.xy, 1. - vVis.xy); float cut = smoothstep(.055, .012, min(e2.x, e2.y)), edge = max(f, cut * .9); vec3 sky = skyBase(vec3(r.x, abs(r.y), r.z));
    float band = vVis.x * .55 + vVis.y * .85 + N.x * .6 + dot(V, vec3(1.4, .0, .3)) + uTime * .02; vec3 rain = clamp(abs(fract(band + vec3(0., .67, .33)) * 6. - 3.) - 1., 0., 1.); rain *= rain; float ray = smoothstep(.30, .0, abs(fract(band * 1.5 + .2) - .5));
    float slant = smoothstep(.10, .0, abs(fract(vVis.x * .5 + vVis.y * .8 + V.x * .9 + N.z * .4) - .5)), ca = net(vP.xz * 2. + vVis.xy * 3.);
    vec3 c = sky * (.40 + 1.5 * edge) + TOP * (cut * .85 + slant * .22 + ca * .5) + rain * (.030 + .10 * edge) * (.35 + ray) + vInst.x * (warm * (.06 + 1.25 * cut + .5 * f) + rain * (.20 + .75 * ray));
  #else
    float rad = length(vObj.xy), az = atan(r.x, -r.z), y = vObj.y * .46 + vObj.x * r.x * .05 + .05, x = vObj.x * .46 + az * 1.1, t = uTime;
    vec3 sky = mix(HAZE * 1.5, MID * 1.7, smoothstep(-.1, .22, y)); sky = mix(sky, TOP * 1.35, smoothstep(.12, .52, y)); float ray = texture2D(uNoise, vec2((x + y * .35) * .60 + t * .003, .13)).r * .6 + texture2D(uNoise, vec2((x + y * .35) * 1.7 - t * .004, .57)).g * .4; sky += TOP * smoothstep(.46, .72, ray) * smoothstep(-.12, .35, y) * .8;
    float id = floor(x * 5.), fx = fract(x * 5.) - .5, h = fract(sin(id * 91.7) * 4375.5), top = -.03 + .16 * h * h, wide = .20 + .22 * fract(h * 7.); float ruin = step(abs(fx), wide) * smoothstep(top + .008, top - .008, y - .055 * step(.55, h) * sqrt(max(0., 1. - fx * fx / wide / wide))); vec3 c = mix(sky, mix(HAZE, sky, .35) * .55, ruin * smoothstep(-.12, .0, y));
    float floor_ = smoothstep(.004, -.012, y + .07); c = mix(c, mix(HAZE * 1.2, vec3(.16, .20, .15), smoothstep(-.08, -.42, y)) + TOP * net(vec2(x * 22., 6. / (abs(y + .07) + .06))) * .55, floor_);
    float sheen = smoothstep(.15, .0, abs(vObj.x * .7 + vObj.y * .55 + sin(az) * 1.1 - .1)) + .5 * smoothstep(.05, .0, abs(vObj.x * .7 + vObj.y * .55 + sin(az) * 1.1 - .40)); c += TOP * sheen * .26 + skyBase(vec3(r.x, .1, r.z)) * f * .8;
    float grown = smoothstep(.66, .93, rad + (texture2D(uNoise, vObj.xy * .9).g - .5) * .40); c = mix(c, vec3(.050, .120, .070) + TOP * .06, grown * .5);                                // a breath of green creeps in from the edge
    c *= 1. + .25 * vInst.x; c += vInst.x * (warm * 1.7 * exp(-rad * rad * 26.) + warm * (.15 * exp(-rad * rad * 4.5) + .015) + warm * .45 * smoothstep(.76, .90, rad) * (1. - smoothstep(.90, .94, rad))); c = mix(c, c * .35, smoothstep(.80, .93, rad) * .5);
  #endif
  lm /= 1. + 2. * max(luma(lm.rgb), lm.a * .5); c += (lm.rgb * .07 + vec3(1., .56, .24) * lm.a * .07); gl_FragColor = vec4(air(c, vP, .3), 1.);
}`;

  // ── what swims, floats and shines ──
  const SHAFT_VERT = COMMON + /* glsl */`
attribute vec4 iS; varying vec2 vQ; varying float vPh, vFade; varying vec3 vP; uniform vec3 uMoonDir;   // iS: x, z on the ground, half width, phase
void main() {
  vec3 foot = vec3(iS.x, -1., iS.y); foot.z = -64. + mod(foot.z + 64. + uTravel, 78.); vec3 dir = unit(vec3(uMoonDir.x, max(uMoonDir.y, .4), uMoonDir.z)); float h = position.y * .5 + .5; vec3 p = foot + dir * h * 40.; vec3 side = normalize(cross(dir, cameraPosition - p));
  float w = iS.z * mix(1.15, .62, h); p += side * position.x * w; vQ = vec2(position.x, h); vPh = iS.w; vP = p; float d = distance(foot, cameraPosition); vFade = smoothstep(13., 24., d) * smoothstep(92., 60., d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
  const SHAFT_FRAG = COMMON + /* glsl */`
varying vec2 vQ; varying float vPh, vFade; varying vec3 vP;
void main() {
  float x = vQ.x, n = texture2D(uNoise, vec2(x * .16 + vPh, uTime * .010 + vPh)).r * .6 + texture2D(uNoise, vec2(x * .47 - uTime * .006, vPh * 3. + uTime * .013)).g * .5, a = smoothstep(.36, .82, n) * pow(max(1. - x * x, 0.), 1.6), dust = .75 + .5 * texture2D(uNoise, vP.xy * .07 + vec2(0., uTime * .010)).b;
  gl_FragColor = vec4(TOP * a * dust * smoothstep(.0, .30, vQ.y) * smoothstep(1., .75, vQ.y) * (.35 + .65 * smoothstep(.0, .55, vQ.y)) * .55 * vFade, 1.);
}`;
  /** Specks in the water. iS: place in a box, phase. */
  const MOTE_VERT = COMMON + /* glsl */`
attribute vec4 iS; varying vec2 vQ; varying vec3 vC;
void main() {
  float t = uTime, k = iS.w; vec3 p = vec3(iS.x, iS.y, iS.z); p.x = -30. + mod(p.x + 30. + t * (.10 + .14 * k) + uDrift.x * (.75 + .5 * k) + sin(t * .23 + k * 40.) * .8, 60.); p.y = .3 + mod(p.y - t * (.05 + .10 * fract(k * 7.)), 15.); p.z = cameraPosition.z - 64. + mod(p.z + uTravel, 60.); p.x += cameraPosition.x;
  float d = distance(p, cameraPosition), living = step(.72 - .30 * uGale, fract(k * 13.)) * uNight, tw = pow(max(sin(t * (.6 + k) + k * 60.), 0.), 6.), size = (.030 + .055 * fract(k * 29.)) * (1. + living * .7);
  vC = mix(TOP * .9 + vec3(.05), vec3(.20, .95, .85) * 2.2 * tw, living) * smoothstep(4., 10., d) * smoothstep(62., 34., d) * (.35 + .65 * fract(k * 5.)); vQ = position.xy; vec4 v = viewMatrix * vec4(p, 1.); float px = max(size * (1. - .35 * uGale), -v.z * .0012); vC *= size / px * mix(1., .34 * smoothstep(9., 24., d), uGale); v.xy += position.xy * px * 2.2 * vec2(1. + 6. * uGale, 1. - .50 * uGale); v.y += position.y * uSwim * .0; gl_Position = projectionMatrix * v;
}`;
  const MOTE_FRAG = COMMON + /* glsl */`varying vec2 vQ; varying vec3 vC; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; gl_FragColor = vec4(vC * (exp(-r * 7.) + exp(-r * 40.) * 1.5), 1.); }`;
  /** Bubbles: iS: where they start, when. iT: how high, how fast, size, how long (0: again and again). */
  const BUBBLE_VERT = COMMON + /* glsl */`
attribute vec4 iS, iT; varying vec2 vQ; varying float vK; varying vec3 vP;
void main() {
  float once = step(.001, iT.w), way = once > .5 ? (uTime - iS.w) * iT.y : fract(uTime * iT.y / iT.x + iS.w) * iT.x, u = way / iT.x; vec3 p = iS.xyz; float s = iT.z * (.55 + .65 * clamp(u, 0., 1.)); p.y += way; p.xz += vec2(sin(way * 1.7 + iS.w * 50.), cos(way * 1.3 + iS.w * 31.)) * (.05 + .11 * min(way, 3.)) + uStream * way * .25;
  vK = smoothstep(0., .05, u) * smoothstep(1., .88, u) * step(0., u) * step(u, 1.); vQ = position.xy; vec4 v = viewMatrix * vec4(p, 1.); v.xy += position.xy * s * vec2(1. + .10 * sin(uTime * 9. + iS.w * 80.), 1. - .10 * sin(uTime * 9. + iS.w * 80.)) * step(.001, vK); vP = p; gl_Position = projectionMatrix * v;
}`;
  const BUBBLE_FRAG = COMMON + /* glsl */`
varying vec2 vQ; varying float vK; varying vec3 vP;
void main() {
  float r = length(vQ); if (r > 1. || vK < .01) discard; float rim = smoothstep(.55, .95, r) * smoothstep(1., .93, r), high = exp(-dot(vQ - vec2(-.34, .42), vQ - vec2(-.34, .42)) * 22.), low = smoothstep(.35, .9, r) * smoothstep(.3, -.8, vQ.y); vec4 l = lightAt(vP.xz); vec3 near = l.rgb * .5 + PEARL * l.a * .35; near /= 1. + luma(near);
  gl_FragColor = vec4((TOP * 1.5 + near) * (rim * .75 + low * .28) + (TOP + .35) * high * 1.3 + MID * .06, 1.) * vK * exp(-max(distance(vP, cameraPosition) - 20., 0.) * .012);
}`;
  /** Fish: a school has a middle and a way to go (uSchool, uHead), every fish its own place in it and its own rhythm. */
  const FISH_VERT = COMMON + /* glsl */`
attribute vec4 aCol, aMat; attribute vec4 iS; attribute vec3 iT; varying vec3 vN, vP; varying vec2 vM; varying vec3 vC, vTint; uniform vec4 uSchool[6], uHead[6];    // uSchool: middle, how far it spreads. uHead: way (unit), how much it turns in a ring. iS: school, place. iT: size, phase, colour
void main() {
  int k = int(iS.x); vec4 mid = uSchool[k], way = uHead[k]; float ph = iT.y * 6.283, t = uTime; vec3 o = iS.yzw * mid.w; vec3 dir = way.xyz;
  if (way.w > .001) { float a = ph + t * (.55 + .25 * iT.x), r = mid.w * (.45 + .55 * abs(iS.y)); vec3 ringed = vec3(cos(a) * r, iS.z * mid.w * 1.7, sin(a) * r); o = mix(o, ringed, way.w); dir = normalize(mix(dir, vec3(-sin(a), .10 * sin(t + ph), cos(a)), way.w)); }
  o += vec3(sin(t * .7 + ph), sin(t * .9 + ph * 2.), cos(t * .6 + ph * 3.)) * .22; dir = normalize(dir + vec3(sin(t * .5 + ph) * .10, sin(t * .8 + ph) * .10, cos(t * .4 + ph) * .10));
  vec3 p = position; float bend = sin(t * (6.5 + 3. * iT.x) + ph - p.x * 5.) * .085 * (0.45 - p.x); p.z += bend; vec3 n = normal; n.x += bend * .6;
  vec3 x = dir, z = normalize(cross(x, vec3(0., 1., 0.))), y = cross(z, x); mat3 m = mat3(x, y, z); vec3 w = mid.xyz + o + m * p * iT.x; vN = m * n; vP = w; vC = aCol.rgb; vM = aMat.yz; vTint = iT.z < .33 ? vec3(.25, .85, 1.) : iT.z < .66 ? vec3(1., .62, .25) : vec3(.95, .45, .85); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;
  const FISH_FRAG = COMMON + /* glsl */`
varying vec3 vN, vP; varying vec2 vM; varying vec3 vC, vTint;
void main() {
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; vec3 r = reflect(-V, N), alb = pow(vC, vec3(2.2)); vec4 l = lightAt(vP.xz); vec3 near = l.rgb * .8 + PEARL * l.a * .4; near /= 1. + .6 * luma(near); { vec3 d = uPearl - vP; near += PEARL * uPearlK * .9 * max(dot(N, normalize(d)) + .3, 0.) / (1. + dot(d, d) * .02); }
  vec3 c = alb * (MID * .5 + SUN * (.45 + 1.2 * max(N.y, 0.)) + near) + skyBase(r) * vM.x * (.35 + graze(N, V, 3.)) + near * vM.x * .25 + vTint * vM.y * (.50 + 1.25 * uNight) * (.8 + .2 * sin(uTime * 2. + vP.x)); gl_FragColor = vec4(air(c, vP, 0.), 1.);
}`;
  const JELLY_VERT = COMMON + /* glsl */`
attribute vec4 aCol, aMat; varying vec3 vN, vP, vO; varying float vPh;
void main() {
  vec3 p = position, n = normal; vPh = fract(instanceMatrix[3].x * .37 + instanceMatrix[3].z * .11); float beat = sin(uTime * 1.5 + vPh * 6.28), bell = smoothstep(-.2, .8, p.y), k = 1. + .16 * beat * (1. - bell * .8) * step(-.25, p.y); p.xz *= k; p.y -= .10 * beat * (1. - bell);
  float s = aMat.w; p.x += s * (sin(uTime * 1.1 + p.y * 2.2 + vPh * 9.) * .30 + uStream.x * .5); p.z += s * cos(uTime * .9 + p.y * 1.9 + vPh * 5.) * .30 + s * uStream.y * .5; vO = position; vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz; vN = mat3(instanceMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w;
}`;
  const JELLY_FRAG = COMMON + /* glsl */`
varying vec3 vN, vP, vO; varying float vPh;
void main() {
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); float f = 1. - abs(dot(N, V)); f = f * f; vec3 tint = mix(vec3(.55, .30, 1.), vec3(1., .35, .62), step(.5, fract(vPh * 7.))); float rib = pow(.5 + .5 * cos(atan(vO.z, vO.x) * 8.), 6.) * smoothstep(-.1, .4, vO.y), arms = smoothstep(-.1, -.4, vO.y);
  vec3 c = (tint * (.07 + .72 * f) + tint * rib * .22 + TOP * .25 * max(N.y, 0.) + tint * arms * .16) * (.42 + .62 * uNight) * (1. + .25 * sin(uTime * 1.5 + vPh * 6.28)); float d = distance(vP, cameraPosition), a = .10 + .30 * f; gl_FragColor = vec4(c * exp(-max(d - 24., 0.) * .012), a * exp(-max(d - 24., 0.) * .02));
}`;
  /** Her eye. vInst.x: how far it is open, vInst.y: where she looks. */
  const EYE_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying float vMoon; varying vec2 vInst;
void main() {
  vec3 q = vObj / 1.75, N = unit(vN), V = normalize(cameraPosition - vP), r = reflect(-V, N); vec2 u = q.xy - vec2(vInst.y * .32, .04); float a = length(u), th = atan(u.y, u.x), fib = texture2D(uNoise, vec2(th * .95, a * .5)).r * .6 + texture2D(uNoise, vec2(th * 2.6, a * .9 + .3)).g * .5, pupil = smoothstep(.235, .205, length(u * vec2(1.25, .95)));
  vec3 iris = mix(vec3(2.1, 1.12, .20), vec3(.50, .13, .02), smoothstep(.16, .56, a + (fib - .5) * .22)) + vec3(.35, 1.05, .42) * smoothstep(.10, .0, abs(a - .26)) * fib * .5; iris *= .55 + .9 * fib; iris = mix(iris, vec3(.012, .012, .014), pupil); iris = mix(iris, vec3(.16, .11, .05), smoothstep(.54, .62, a));
  float gl = exp(-dot(q.xy - vec2(-.24, .34), q.xy - vec2(-.24, .34)) * 60.) * 2.6 + exp(-dot(q.xy - vec2(.22, -.18), q.xy - vec2(.22, -.18)) * 90.) * .6; vec3 c = iris * (.75 + .25 * N.y) + skyBase(vec3(r.x, abs(r.y), r.z)) * .35 + (TOP + .8) * gl;
  // lids: heavy, scaly, with a thin bright line where the light gets under them
  float open = clamp(vInst.x, 0., 1.), line = q.y + .10 * q.x * q.x, hi = mix(-.10, .74, open), lo = mix(-.16, -.70, open), lid = max(smoothstep(hi - .012, hi + .012, line), smoothstep(lo + .012, lo - .012, line)), seam = exp(-abs(line - hi) * 26.); float fold = .5 + .5 * sin(line * 34. + sin(q.x * 9.) * .6);
  vec3 skin = mix(vec3(.17, .135, .050), vec3(.36, .27, .10), fold * .5 + .5 * texture2D(uNoise, vObj.xy * .5).r) * (HAZE * .95 + MID * (.6 + .5 * N.y) + (SUN * 1.25 + vec3(.10, .085, .05)) * (.30 + .95 * max(dot(N, normalize(vec3(-.35, .62, .70))), 0.)) * uHerUp) + vec3(.10, .55, .42) * seam * uSwim * .3; c = mix(c, skin, lid) * mix(1., .45, (1. - lid) * smoothstep(.16, .0, hi - line));
  gl_FragColor = vec4(mix(air(c, vP, 0.), c, .62 * uHerUp), 1.);
}`;

  const more = colourShaders(COMMON), GLOBE_FRAG = more.GLOBE_FRAG.replace('if (wish < .5) {', `if (k > 1.02 && wish < .5 && vP.y > 9.) { // the pearl: light from inside, and the colours of mother-of-pearl over it
    float n = texture2D(uNoise, vObj.xy * .22 + vObj.z * .13).r, w = nv * 1.6 + n * .9 + uTime * .02; vec3 sheen = .5 + .5 * cos(6.283 * (w + vec3(0., .33, .67))); c = PEARL * vec3(1., 1.1, 1.25) * (.55 + 1.5 * nv * nv) * k * 1.25 + sheen * vec3(.55, .42, .50) * (.30 + .8 * f) + vec3(1., .95, .85) * pow(nv, 3.) * .9;
  } else if (wish < .5) {`).replace('vec3 rest = sky * (.30 + 1.1 * f) + vec3(.05, .10, .12) * (.55 + .45 * nv) + vec3(.22, .32, .34) * f;', 'vec3 rest = skyBase(vec3(-V.x - side.x * q.x, -V.y - q.y * .9, -V.z)) * (.34 + .22 * nv) + sky * f * 1.3 + vec3(.012, .030, .034) + vec3(.10, .17, .17) * f;');
  return { COMMON, SOLID_VERT, SOLID_FRAG, WATER_FRAG, SKY_FRAG, HILL_VERT, HILL_FRAG, GLASS_FRAG, CAUST_FRAG, SHAFT_VERT, SHAFT_FRAG, MOTE_VERT, MOTE_FRAG, BUBBLE_VERT, BUBBLE_FRAG, FISH_VERT, FISH_FRAG, JELLY_VERT, JELLY_FRAG, EYE_FRAG, ...more, GLOBE_FRAG };
}
