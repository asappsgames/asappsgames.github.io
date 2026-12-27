// How the frozen sound looks: snow, blue ice with light inside, black sea ice that mirrors the sky, and the northern lights with what they throw on everything.
// Same interface as shaders.js; what is not here (sprites, beams, mist, the hint) comes from there. `look` holds the colours of the bay (linear light).
//
// Material codes in the vertices (written by dev/lantern-bay/frozen/shapes.py): aMat.x .06 rock, .12 ice, .20 snow, from .35 metal. aMat.z on ice: light inside; else .5 window, .75 flame.
// uDance: the own clock of the lights (they speed up when they dance). uNorth: how strong they are. uAurA, uAurB, uAurC: their body, their veil, their lower hem.
import { colourShaders } from './colour.js';
import { stormShaders } from './frozen-storm.js';
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(5)).join(', ')})`;

/** Declarations and air, shared by all shaders of the bay. */
const common = (look) => /* glsl */`
precision highp float;
uniform float uTime, uWake, uClip, uDance, uNorth, uCave, uBeam, uSnow; uniform vec2 uBlow;      // uSnow, uBlow: how thick the snow flies, how far the wind has carried it (frozen-storm.js)
uniform vec3 uBeacon;             // the light of the tower; uBeam: how strong it burns
uniform vec3 uMoonAt, uHaze, uMid, uTop, uAurA, uAurB, uAurC;
uniform vec4 uMap;
uniform sampler2D uLight, uNoise;
#define HAZE uHaze
#define MID uMid
#define TOP uTop
const vec3 MOON = ${v3(look.moon)};
vec3 unit(vec3 v) { return v / max(length(v), 1e-4); }
vec2 mapUv(vec2 p) { return (p - uMap.xy) / uMap.zw; }
vec4 lightAt(vec2 p) { return texture2D(uLight, mapUv(p)); }                  // rgb: beams and coloured lamps, a: warm lamps
float luma(vec3 c) { return dot(c, vec3(.25, .6, .15)); }
float graze(vec3 n, vec3 v, float k) { return pow(clamp(1. - dot(n, v), 0., 1.), k); }
/** What the northern lights throw on a place: slow fields of green and violet. */
vec3 northAt(vec2 p) {
  float a = texture2D(uNoise, p * .0052 + vec2(uDance * .0060, uDance * .0022)).r, b = texture2D(uNoise, p * vec2(.0105, .0046) - vec2(uDance * .0085, .13)).g;
  return mix(uAurA, uAurB, smoothstep(.38, .64, a)) * (.30 + 1.35 * smoothstep(.30, .74, b)) * uNorth;
}
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.); vec3 c = mix(HAZE, MID, smoothstep(0., .13, h)); c = mix(c, TOP, smoothstep(.07, .42, h));
  float gate = exp(-d.x * d.x * 5.); c += (uAurA * .026 + uAurB * .024) * uNorth * gate * exp(-h * 6.5);                      // the sky behind the gate of ice is never quite dark
  return c * mix(.72, 1., gate);
}
vec3 airWith(vec3 c, vec3 p, float mist, vec3 north, vec4 l) {    // for those who know already what light falls here
  vec3 v = p - cameraPosition; float d = length(v); vec3 dir = v / d; float far = 1. - exp(-pow(max(d - 34. + 10. * uSnow, 0.) * .0078 * (1. + .9 * uSnow), 1.35));
  vec3 fogc = skyBase(vec3(dir.x, .015, dir.z)) + vec3(.026, .038, .056) * uSnow;
  float n = texture2D(uNoise, p.xz * .019 + vec2(uTime * .0040, uTime * .002)).r * texture2D(uNoise, p.xz * .044 - vec2(uTime * .005, 0.)).g * 2.2;
  float low = mist * exp(-max(p.y, 0.) * 1.7) * (.15 + .85 * smoothstep(.25, 1.5, n + .1)) * smoothstep(20., 60., d);
  if (uSnow > .01) low = max(low, uSnow * .62 * exp(-max(p.y - .1, 0.) * 1.1) * smoothstep(.42, .74, texture2D(uNoise, vec2((p.x - uBlow.x) * .024, p.z * .075)).r * .65 + texture2D(uNoise, vec2((p.x - uBlow.x * 1.3) * .06, p.z * .19)).g * .4) * smoothstep(12., 34., d));          // snow that runs low over the ice
  vec3 glow = l.rgb * .20 + vec3(1., .46, .15) * l.a * .18; glow /= 1. + 2.2 * luma(glow); fogc += north * .030;
  c = mix(c, fogc * .85 + glow * .75, low); return mix(c, fogc + glow * .14 * exp(-max(p.y, 0.) * .3), far);
}
vec3 air(vec3 c, vec3 p, float mist) { return airWith(c, p, mist, northAt(p.xz), lightAt(p.xz)); }`;

export function frozenShaders(look) {
  const COMMON = common(look);

  // Snow, ice, rock, wood, brass.
  const SOLID_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying float vMoon; varying vec2 vInst;
uniform vec3 uMoonDir, uLampPos[4], uLampCol[4], uHeart; uniform vec4 uWoke; uniform float uWin; uniform int uLamps; uniform highp sampler2D uMoonMap; uniform mat4 uMoonMat;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.2, 37.7))) * 43758.5453); }
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); float dist = distance(vP, cameraPosition), nv0 = clamp(dot(N, V), 0., 1.);
  vec3 alb = pow(clamp(vCol.rgb, 0., 1.), vec3(2.2)); float ao = clamp(vCol.a, 0., 1.);
  #ifdef INST
  ao = mix(1., ao, .72);
  #endif
  float metal = vMat.x, gloss = clamp(vMat.y, 0., 1.), emit = clamp(vMat.z, 0., 1.), code = step(metal, .30);
  float snow = code * smoothstep(.145, .185, metal), ice = code * (1. - snow) * smoothstep(.085, .112, metal), stone = code * step(.03, metal) * (1. - snow) * (1. - ice); metal *= 1. - code;
  float wet = smoothstep(.42, .10, vP.y) * (1. - snow); alb *= 1. - .45 * wet * (1. - ice); gloss += .5 * wet * (1. - metal);
  // grain: the same noise from three sides
  vec3 b = abs(N); b /= b.x + b.y + b.z; vec3 q = vP * .42; float vein = 0., cloud = .5;
  vec4 g = vec4(.5); if (uClip < -1.) g = texture2D(uNoise, q.zy) * b.x + texture2D(uNoise, q.xz) * b.y + texture2D(uNoise, q.xy) * b.z;       // uClip > -1: this is the reflection, nobody sees grain there
  #ifdef FINE
  if (uClip < -1.) {
    vec4 g2 = texture2D(uNoise, q.zy * 3.1) * b.x + texture2D(uNoise, q.xz * 3.1) * b.y + texture2D(uNoise, q.xy * 3.1) * b.z;
    float rough = 1. - snow - ice; alb *= mix(1., .62 + .5 * g.r + .34 * g2.g, (.85 - metal * .5) * rough) * mix(1., .90 + .14 * g2.r + .06 * g.g, snow);
    alb *= 1. - .30 * stone * smoothstep(.022, .0, abs(g.b * .6 + g2.r * .4 - .5)) * smoothstep(.45, .6, g.g);
    N = unit(N + (vec3(g2.b, g2.r, g2.g) - .5) * (.34 * rough * (1. - metal * .6) + .13 * snow + .10 * ice) + (g.gbr - .5) * (.16 * snow + .30 * ice));
    #ifdef RICH
    float close = smoothstep(60., 18., dist); const mat2 R1 = mat2(.829, .559, -.559, .829) * 11.3; vec4 g4 = texture2D(uNoise, R1 * q.zy) * b.x + texture2D(uNoise, R1 * q.xz) * b.y + texture2D(uNoise, R1 * q.xy) * b.z;
    N = unit(N + (vec3(g4.b, g4.r, g4.g) - .5) * close * (.40 * stone + .20 * snow + .05 * ice)); alb *= mix(1., .62 + .76 * g4.r, close * .7 * stone);
    #endif
    if (ice > .01) { // what is inside the ice: clouds of air and white cracks that lie deeper than its skin
      vec3 i1 = (vP - V * .55 / (.35 + nv0)) * .30, i2 = (vP - V * 1.5 / (.35 + nv0)) * .19; cloud = texture2D(uNoise, i1.xy + i1.z * .7).r * .6 + texture2D(uNoise, i2.zy + i2.x * .6).g * .4;
      float v1 = abs(texture2D(uNoise, i1.xy * vec2(.62, .30) + i1.z * .5).b - .5), v2 = abs(texture2D(uNoise, i2.zy * vec2(.8, .34) + i2.x * .5).a - .5);
      vein = (smoothstep(.012 + fwidth(v1) * 1.4, .0, v1) * .7 + smoothstep(.010 + fwidth(v2) * 1.4, .0, v2) * .45) * smoothstep(.42, .66, cloud) * smoothstep(120., 30., dist);
    }
  } else alb *= mix(.85, 1., snow);
  #else
  alb *= mix(1., .55 + .8 * g.r, (.85 - metal * .5) * (1. - snow - ice * .6)); N = unit(N + (g.gbr - .5) * mix(.3, .14, snow) * (1. - metal * .6)); if (ice > .01) cloud = texture2D(uNoise, vP.xy * vec2(.071, .043) + vP.z * .031).r * .65 + texture2D(uNoise, vP.zy * vec2(.13, .059) + vP.x * .053).g * .35;
  #endif
  float moon = vMoon;
  #ifdef RICH
  if (uClip < -1.) { vec4 m = uMoonMat * vec4(vP + unit(vN) * .12, 1.); float turn = hash(vec3(gl_FragCoord.xy, 0.)) * 6.28; moon = 0.; for (int i = 0; i < 6; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + .5) / 6.) * .0011; moon += step(m.z - .0012, texture2D(uMoonMap, m.xy + vec2(cos(a), sin(a)) * r).r); } moon /= 6.; }
  #endif
  // the light of the night: blue from above, the northern lights in moving fields, a pale key from behind
  float up = N.y * .5 + .5, open = ao * ao * .35 + ao * .65; vec3 north = northAt(vP.xz);
  vec3 L = mix(vec3(.022, .040, .098), vec3(.050, .112, .196), up * up) * open; L += north * up * up * (.35 + .65 * ao) * mix(.27, .12, ice);
  L += vec3(.030, .058, .098) * max(dot(N, vec3(.28, .38, .88)), 0.) * ao; L += MOON * smoothstep(-.12, 1., dot(N, uMoonDir)) * moon * (.55 + .45 * ao);
  float built = code * (1. - snow) * (1. - ice) * (1. - stone); alb *= 1. + built * .9;                                       // painted boards stay readable in the dark
  { vec3 d = uBeacon - vP; float r2 = dot(d, d); L += vec3(1., .62, .30) * uBeam * max((dot(N, d * inversesqrt(r2)) + .55) / 1.55, 0.) * (.4 + .6 * ao) * (1. - .75 * ice) / (1. + r2 * .022); }
  L += vec3(.004, .030, .085) * (1. - ao) * (snow + ice);                       // shadows in snow and ice are blue, not black
  vec3 spec = vec3(0.), through = vec3(0.); float vis[4]; vis[0] = vVis.x; vis[1] = vVis.y; vis[2] = vVis.z; vis[3] = vVis.w; float soft = mix(.30, .50, max(snow, ice));
  for (int i = 0; i < 4; i++) {
    if (i >= uLamps) break; vec3 d = uLampPos[i] - vP; float r2 = dot(d, d); vec3 l = d * inversesqrt(r2);
    L += uLampCol[i] * max((dot(N, l) + soft) / (1. + soft), 0.) * vis[i] / (1. + r2 * .085) * (.45 + .55 * ao); through += uLampCol[i] / (1. + r2 * .12); spec += uLampCol[i] * pow(max(dot(N, normalize(l + V)), 0.), 40.) * vis[i] / (1. + r2 * .05);
  }
  vec4 spill = lightAt(vP.xz), lm = spill / (1. + .75 * max(luma(spill.rgb), spill.a * .5)); float lx = lm.a, lz = lm.a; if (uClip < -1.) { lx = lightAt(vP.xz + vec2(.7, 0.)).a; lz = lightAt(vP.xz + vec2(0., .7)).a; }
  vec3 from = normalize(vec3((lx - lm.a) * 4., .55, (lz - lm.a) * 4.)), near = lm.rgb + vec3(1., .56, .24) * lm.a * .40; float hgt = exp(-abs(vP.y - 2.6) * .30);
  L += near * hgt * (.35 + .65 * max(dot(N, from), 0.)) * (.35 + .65 * ao); L /= 1. + .17 * luma(L);
  vec3 c = alb * L * (1. - metal * .80);
  // shine
  vec3 r = reflect(-V, N); float fr = graze(N, V, 4.);
  vec3 env = mix(vec3(.02, .045, .085), skyBase(vec3(r.x, max(r.y, 0.), r.z)) * 1.2 + north * .10 * smoothstep(0., .35, r.y), smoothstep(-.25, .35, r.y)) + near * hgt * mix(.5, .12 + .6 * pow(max(dot(r, from), 0.), 3.), metal);
  float ms = pow(max(dot(N, normalize(uMoonDir + V)), 0.), mix(12., 90., gloss)); vec3 tone = mix(vec3(1.), alb * 1.9, metal);
  if (ice > .01) { // light goes into the ice and comes out blue; deep cracks glow by themselves
    float deep = 1. - ao, heart = emit * (.16 + 2.3 * deep * deep + .55 * smoothstep(.35, .75, cloud)) * (.90 + .10 * sin(uTime * .35 + vP.x * .3 + vP.y * .2)) * uCave; vec3 blue = mix(vec3(.012, .20, .56), vec3(.16, .78, 1.), clamp(heart * .85, 0., 1.));
    vec3 body = alb * (L * .66 + through * .22 + north * .04) + vec3(.55, .80, .90) * vein * (luma(L) * .9 + .05 + heart * .35) + blue * heart;
    c = mix(c, body, ice);
  }
  c += (env * mix(.05 + .5 * fr, 1., metal) * tone * gloss * 1.25 + (MOON * ms * 1.8 * moon + spec * 1.3) * gloss * mix(vec3(.5), alb * 2., metal)) * ao; c += skyBase(vec3(0., .05, -1.)) * fr * .30 * ao * up;
  #ifdef FINE
  if (snow > .5 && uClip < -1. && dist < 62.) { // crystals that flash when the eye moves
    vec3 cell = floor(vP * 17.), f = fract(vP * 17.) - .5; float h = hash(cell), tw = sin(h * 612. + dot(V, vec3(31., 23., 37.)) + uTime * (.3 + h)); c += (north * .9 + MOON * .8 + near * 1.2 + .05) * step(.955, h) * smoothstep(.46, .05, length(f)) * pow(max(tw, 0.), 10.) * 1.6 * smoothstep(62., 30., dist) * ao;
  }
  #endif
  if (code < .5 || metal > .3 || (snow + ice + stone) < .1) { // windows wake in order; flames always burn
    if (emit > .65 && emit < .85) c = pow(alb, vec3(1.2)) * vec3(2.9, 1.9, 1.05) * (1. + .10 * sin(uTime * 7. + vP.x * 5.) * sin(uTime * 3.1 + vP.z));
    else if (emit > .02 && emit < .65) {
      #ifndef SHADED
        float order = vInst.y;
      #else
        float order = clamp(length(vP.xz - uHeart.xz) / 34. + hash(floor(vP * 1.6)) * .10, 0., .96);
      #endif
      float win = max(uWin, step(order, 1.) * (order + (uWoke.z - length(vP.xz - uWoke.xy)) / 34.));      // uWoke: the wave of light that runs outwards from the last lamp
      float late = step(.90, fract(sin(dot(floor(vP * 1.6), vec3(39.3, 11.1, 83.2))) * 24634.63)) * .62, on = max(smoothstep(order, order + .035, win), late * step(0., order)), pop = on * (1. + .8 * exp(-max(win - order, 0.) * 26.) * step(.001, win));
      c = mix(alb * vec3(.03, .06, .09) + min(env, vec3(.3)) * .14, pow(alb, vec3(1.25)) * vec3(3.4, 2.4, 1.5) * pop, on);
    }
  }
  #ifdef TOUCH
    c += (alb * .8 + .12) * vec3(1.6, 1.1, .55) * vInst.x * (.16 + 1.5 * graze(N, V, 2.) + .7 * max(N.y, 0.));
  #endif
  gl_FragColor = vec4(airWith(c, vP, .5, north, spill), 1.);
}`;

  // The sea has frozen over: plates of black ice that mirror the sky, snow blown over some of them, open water between them and round everything that stands in it.
  const WATER_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform sampler2D uReflect, uRipple, uShore, uPlates; uniform vec2 uScreen; uniform vec3 uMoonDir; uniform vec4 uRun;   // uRun: light that runs through the cracks: from where (x, z), how far it has come, how strong
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 v = vP - cameraPosition; float d = length(v), t = uTime; vec3 V = v / d; vec2 p = vP.xz;
  vec2 uvm = mapUv(p); float inside = step(0., uvm.x) * step(uvm.x, 1.) * step(0., uvm.y) * step(uvm.y, 1.); vec2 ring = texture2D(uRipple, uvm).rg * inside; float shore = texture2D(uShore, uvm).r * inside;
  vec4 big = texture2D(uNoise, p * .021 + .31), mid = texture2D(uNoise, p * .083 + vec2(.2, .7)), plate = texture2D(uPlates, p / 34. + (big.rg - .5) * .05);   // plate: way to its edge, which one, way to a small crack, drifts
  // open water: cracks between the plates, wider in some places, and a ring round every rock
  float gap = plate.r * 1.6, own = (plate.g - .5) * smoothstep(.0, .35, gap), wide = .035 + .34 * smoothstep(.54, .74, big.b), water = max(smoothstep(wide + .06, wide, gap), smoothstep(.17, .30, shore + (mid.r - .5) * .16));
  float drift = plate.a * .45 + big.g * .55 + own * .30 + (mid.b - .5) * .22 + uSnow * .055, snow = smoothstep(.52, .60, drift) * smoothstep(wide + .08, wide + .34, gap) * (1. - water) * smoothstep(.20, .10, shore + (mid.g - .5) * .1);
  vec2 n = (texture2D(uNoise, p * .27 + vec2(-t * .015, t * .009)).gb - .5) * .45 + (texture2D(uNoise, p * .115 + vec2(t * .009, t * .012)).rg - .5) * .35;
  vec2 slope = mix((mid.rg - .5) * .05 + vec2(own, own * .4) * .05, n, water) + ring * mix(.25, 1., water);
  // the mirror
  vec2 suv = gl_FragCoord.xy / uScreen; suv.y = 1. - suv.y; float stretch = 1. / (1. + d * .030), len = mix(.012, .030, water) * stretch; vec2 fine = texture2D(uNoise, p * vec2(.55, 1.25) + vec2(t * .02, -t * .03)).rg - .5;
  vec2 off = vec2(slope.x * .012 + fine.x * mix(.004, .014, water) + ring.x * .040, slope.y * .040 + fine.y * mix(.012, .046, water) + ring.y * .09) * stretch;
  vec3 r = texture2D(uReflect, suv + off + vec2(0., -len)).rgb * .28 + texture2D(uReflect, suv + off * .8).rgb * .44 + texture2D(uReflect, suv + off + vec2(0., len)).rgb * .28;
  vec3 N = normalize(vec3(-slope.x * .5, 1., -slope.y * .5)); float c1 = 1. - max(dot(N, -V), 0.), fr = mix(.34, 1., pow(c1, 2.8)) * mix(.86, 1., water);
  vec4 lm = lightAt(p); vec3 lit = lm.rgb + vec3(1., .50, .17) * lm.a * .42; lit /= 1. + 1.1 * luma(lit); vec3 north = northAt(p);
  // black ice: clear down to the dark, with white cracks and frozen breath in it
  float crack = smoothstep(.085, .0, plate.b + (mid.a - .5) * .06) * smoothstep(.40, .62, big.a * .55 + mid.g * .45) * (1. - water), under = smoothstep(.03, .0, abs(texture2D(uNoise, (p + V.xz * .8) * .11).a - .5)) * .5 * (1. - water), breath = smoothstep(.56, .80, texture2D(uNoise, p * .19 + V.xz * .1).g) * (1. - water);
  vec3 deep = mix(vec3(.004, .030, .052), vec3(.003, .020, .034), water) + lit * vec3(.075, .080, .085) + vec3(.004, .030, .050) * shore + north * .012 + vec3(.012, .050, .070) * breath * .6;
  vec3 c = deep * (1. - fr * .75) + r * fr * vec3(.90, .97, 1.); vec3 day = vec3(.056, .112, .196) + north * mix(.20, .08, smoothstep(40., 110., d)) + MOON * .30 + lit * .85;
  c += (crack * .34 + under * .14) * day * smoothstep(90., 24., d); c = mix(c, c + day * .05, (1. - water) * .8);
  // the raised rim of every plate catches the light
  c += day * .30 * smoothstep(wide + .03, wide + .08, gap) * smoothstep(wide + .30, wide + .10, gap) * (1. - water) * smoothstep(100., 20., d);
  // snow that the wind has laid down
  float grain = texture2D(uNoise, p * .9).r * .5 + texture2D(uNoise, p * 2.3 + .4).g * .5, lee = texture2D(uNoise, p * .083 + vec2(.2, .7) + vec2(.018, .010)).b - mid.b;   // lee: soft dunes, lit from one side
  vec3 white = vec3(.80, .88, .97) * day * (.80 + .22 * grain + lee * 1.7) * (1. - .42 * smoothstep(.02, .20, shore)); white /= 1. + .20 * luma(white);
  float h = hash(floor(p * 13.)); white += (north * .8 + MOON * .7 + lit) * step(.965, h) * smoothstep(.5, .1, length(fract(p * 13.) - .5)) * pow(max(sin(h * 700. + dot(V, vec3(40., 17., 31.)) + t * .4), 0.), 8.) * smoothstep(60., 26., d) * 1.3;
  c = mix(c, white, snow * .94);
  if (uSnow > .01) { float run = texture2D(uNoise, vec2((p.x - uBlow.x) * .045, p.y * .34 + sin(p.x * .11 + t * .2) * .22)).r * .6 + texture2D(uNoise, vec2((p.x - uBlow.x * 1.25) * .11, p.y * .85)).g * .45; c += vec3(.75, .86, 1.) * day * smoothstep(.50, .78, run) * uSnow * .75 * smoothstep(110., 30., d); }        // and tongues of it on the ice
  c += (lit * .35 + north * .10 + .02) * clamp(length(ring) * 2.0, 0., 1.);
  if (uRun.w > .001) { // all lamps burn: light runs out through every crack in the ice
    float away = length(p - uRun.xy) - uRun.z, head = exp(-pow(max(away, 0.) / 1.6, 2.)) * exp(min(away, 0.) * .11), in_ = smoothstep(.55, .0, gap) * .45 + smoothstep(.13, .02, gap) * 1.6 + crack * .5;
    c += mix(uAurA, uAurB, .5 + .5 * sin(away * .35 + atan(p.y - uRun.y, p.x - uRun.x) * 2.)) * head * in_ * uRun.w * (1. - .8 * smoothstep(.2, .4, shore));
  }
  float line = smoothstep(.17, .25, shore + (mid.r - .5) * .16) * (1. - smoothstep(.28, .40, shore)); c += (vec3(.03, .09, .11) + lit * .5) * line * water * .5;
  gl_FragColor = vec4(airWith(c, vP, .8, north, lm), 1.);
}`;

  // Plates of ice for WATER_FRAG, worked out once into a tile.
  const PLATES_FRAG = /* glsl */`
uniform sampler2D uNoise;
vec2 h2(vec2 p, float n, float s) { p = mod(p, n); return fract(sin(vec2(dot(p, vec2(127.1, 311.7)) + s, dot(p, vec2(269.5, 183.3)) + s * 1.7)) * 43758.5453); }
// way to the nearest border between cells, and a number for the cell
vec2 cells(vec2 x, float n, float s) {
  vec2 i = floor(x), f = fract(x), o = vec2(0.), best = vec2(0.); float d = 9.;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 g = vec2(float(a), float(b)), r = g + .12 + .76 * h2(i + g, n, s) - f; float k = dot(r, r); if (k < d) { d = k; best = r; o = g; } }
  float e = 9.; for (int a = -2; a <= 2; a++) for (int b = -2; b <= 2; b++) { vec2 g = o + vec2(float(a), float(b)), r = g + .12 + .76 * h2(i + g, n, s) - f; if (dot(best - r, best - r) > 1e-5) e = min(e, dot(.5 * (best + r), normalize(r - best))); }
  return vec2(e, h2(i + o, n, s + 3.).x);
}
void main() {
  vec2 w = (texture2D(uNoise, vUv * 3.).rg - .5) * .020 + (texture2D(uNoise, vUv * 9.).gb - .5) * .006, a = cells((vUv + w) * 8., 8., 1.), b = cells((vUv + w * 1.5) * 23., 23., 7.);
  gl_FragColor = vec4(min(a.x * 34. / 8. / 1.6, 1.), a.y, min(b.x * 34. / 23. / 1.2, 1.), texture2D(uNoise, vUv * 2. + .3).r * .6 + texture2D(uNoise, vUv * 7.).b * .4);
}`;

  const SKY_FRAG = COMMON + /* glsl */`
varying vec3 vP; uniform float uStars;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vP - cameraPosition); vec3 c = skyBase(d); float az = atan(d.x, -d.z);
  // a thin veil of light over the whole sky, behind the great curtains
  float veil = texture2D(uNoise, vec2(az * .55 + uDance * .0030, d.y * .9 - uDance * .001)).r * .6 + texture2D(uNoise, vec2(az * 1.7 - uDance * .0042, d.y * .5 + .4)).g * .4; veil = smoothstep(.42, .80, veil) * smoothstep(.0, .06, d.y) * smoothstep(.75, .12, d.y);
  c += mix(uAurA, uAurB, smoothstep(.03, .22, d.y)) * veil * .085 * uNorth;
  for (int i = 0; i < 2; i++) {
    vec2 sp = vec2(az, d.y) * (i == 0 ? 74. : 150.), id = floor(sp), f = fract(sp) - .5; float h = hash(id + float(i) * 57.); vec2 k = (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .7;
    float b = i == 0 ? pow(h, 14.) * 3.4 : step(.70, h) * .42; c += mix(vec3(.75, .88, 1.), vec3(1., .90, .78), step(.8, hash(id + 1.7))) * b * smoothstep(i == 0 ? .05 + .04 * h : .075, 0., length(f - k)) * (.75 + .25 * sin(uTime * (1. + h * 2.) + h * 40.)) * uStars * smoothstep(.015, .09, d.y) * (1. - .7 * clamp(veil * uNorth, 0., 1.));
  }
  if (uSnow > .01) { vec2 q = vec2(az * 1.3 - uBlow.x * .0016, d.y * 2.2); float cl = texture2D(uNoise, q * .5).r * .6 + texture2D(uNoise, q * vec2(1.4, 1.9) + vec2(-uBlow.x * .0011, .3)).g * .45; c = mix(c, HAZE * 1.05 + vec3(.022, .032, .050) * (.5 + cl) + uAurA * .05 * uNorth, clamp(uSnow * 1.25 - .10, 0., 1.) * smoothstep(.95 - uSnow, 1.25 - uSnow, cl + .22) * .94); }      // clouds close the sky
  gl_FragColor = vec4(c, 1.);
}`;

  // The curtains themselves: ribbons of light that hang in great folds. Where a fold turns its edge to us the light adds up. Built in frozen.js.
  const NORTH_VERT = COMMON + /* glsl */`
attribute vec4 iA, iB;            // iA: middle, half width, distance, phase. iB: lower hem, height, depth of the folds, strength
varying vec2 vQ; varying float vEdge, vPow, vPh, vEnd;
vec2 way(float s) {
  float a = s * 3.1 + iA.w, t = uDance; vec2 c = vec2(iA.x + s * iA.y, -iA.z);
  c.x += iB.z * (sin(a * 2.3 + t * .11) * .20 + sin(a * 5.3 - t * .17 + iA.w) * .10 + sin(a * 10.7 + t * .29) * .022);     // so little that no fold ever lies over another: that would end in a hard line
  c.y += iB.z * (cos(a * 1.7 - t * .09) * .85 + sin(a * 4.1 + t * .14) * .36 + cos(a * 9.1 - t * .23) * .07); return c;
}
void main() {
  float s = position.x * 2. - 1., e = .004; vec2 c = way(s), u = normalize(way(s + e) - way(s - e)), eye = normalize(c - cameraPosition.xz);
  vEdge = u.x * eye.y - u.y * eye.x;                               // 0 where we look along the ribbon
   vEnd = 1. - smoothstep(.34, .96, abs(s)); vPow = iB.w; vPh = iA.w; vQ = vec2(s * iA.y, position.y);
  float hem = iB.x + iB.z * .20 * sin(s * 5. + uDance * .13 + iA.w * 2.); vec4 w = vec4(c.x, hem + position.y * iB.y, c.y, 1.);
  gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w * .99995;
}`;
  const NORTH_FRAG = COMMON + /* glsl */`
varying vec2 vQ; varying float vEdge, vPow, vPh, vEnd; uniform float uRace;
void main() {
  float edge = abs(vEdge), thick = min(1. / max(edge, .22), 3.4) * smoothstep(.02, .80, edge), x = vQ.x, t = uDance;                 // brighter where it turns away from us, but no fold ends in a hard line
  float v = vQ.y - .13 * texture2D(uNoise, vec2(x * .009 + t * .003, vPh)).b - .03 * texture2D(uNoise, vec2(x * .05 - t * .006, vPh)).r; vec4 a = texture2D(uNoise, vec2(x * .0060 + t * .0042, vPh * .37)), b = texture2D(uNoise, vec2(x * .026 - t * .0085, vPh * .71 + v * .015)), c = texture2D(uNoise, vec2(x * .092 + t * .017, vPh * .13 + v * .03));
  float rays = smoothstep(.36, .72, b.r * .50 + c.g * .50), tall = .26 + .95 * smoothstep(.30, .72, a.g * .5 + b.g * .5), patchy = .10 + 1.25 * smoothstep(.36, .66, a.r), u = v / tall;                       // rays stand upright, some reach far higher than others
  float hem = smoothstep(.0, .045 + .07 * c.r, v), body = hem * (exp(-u * 3.6) * (.16 + 1.05 * rays) + exp(-v * 18.) * (.25 + .45 * rays)), top = smoothstep(1., .72, v);
  vec3 light = mix(mix(uAurA, uAurB, smoothstep(.10, .62, u + (a.b - .5) * .35)), uAurC, exp(-max(v, 0.) * 22.) * .85) * (body + hem * exp(-v * 30.) * .55);                // the hem changes its colour; added on top, green and rose would only make white
  float wave = pow(.5 + .5 * sin(x * .030 - t * .55 + vPh * 3.), 8.) + .7 * pow(.5 + .5 * sin(x * .047 + t * .43 + vPh), 10.); light *= 1. + uRace * (1.5 * wave - .25);      // when they dance, bright waves race along them
  light *= thick * patchy * vEnd * top * vPow * uNorth; gl_FragColor = vec4(light / (1. + .46 * luma(light)), 1.);
}`;

  const HILL_FRAG = COMMON + /* glsl */`
varying vec3 vP; varying float vK;     // vK: light on the slope, +10 for the far range
void main() {
  if (vP.y < uClip) discard;
  float back = step(5., vK), k = vK - back * 10.; vec3 dir = normalize(vP - cameraPosition), sky = skyBase(vec3(dir.x, .02, dir.z)); vec2 q = vP.xy + vec2(vP.z * .7, 0.);
  float n = texture2D(uNoise, q * .021).r * .6 + texture2D(uNoise, q * .063).g * .4, face = smoothstep(.22, .74, k + (n - .5) * .30), rock = smoothstep(.10, -.10, k - .34 + (n - .5) * .7) * smoothstep(4., 16., vP.y) * .7;
  vec3 c = mix(vec3(.022, .046, .108), vec3(.115, .205, .300), face) + northAt(vP.xz * .25) * (.025 + .085 * face); c = mix(c, vec3(.012, .022, .050), rock);
  c = mix(c, sky, .26 + .26 * back); c = mix(sky * 1.05 + vec3(.004, .010, .016), c, smoothstep(-1., 11. + 14. * back, vP.y)); gl_FragColor = vec4(c, 1.);
}`;

  // Mirrors and the crystal: a small painted world that slides through the glass, here with northern lights.
  const GLASS_FRAG = COMMON + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst; uniform vec3 uMoonDir;
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; vec3 r = reflect(-V, N), warm = vec3(1., .86, .60); float f = graze(N, V, 3.); vec4 lm = lightAt(vP.xz);
  #ifdef PRISM
    vec2 e2 = min(vVis.xy, 1. - vVis.xy); float cut = smoothstep(.055, .012, min(e2.x, e2.y)), edge = max(f, cut * .9); vec3 sky = skyBase(vec3(r.x, abs(r.y) * .4, r.z)) + northAt(vP.xz + r.xz * 30.) * .05;
    float band = vVis.x * .55 + vVis.y * .85 + N.x * .6 + dot(V, vec3(1.4, .0, .3)) + uTime * .02; vec3 rain = clamp(abs(fract(band + vec3(0., .67, .33)) * 6. - 3.) - 1., 0., 1.); rain *= rain; float ray = smoothstep(.30, .0, abs(fract(band * 1.5 + .2) - .5));
    float inner = texture2D(uNoise, vVis.xy * .5 + V.xy * .22 + N.xz * .3).r, slant = smoothstep(.10, .0, abs(fract(vVis.x * .5 + vVis.y * .8 + V.x * .9 + N.z * .4) - .5)); vec3 c = sky * (.30 + 1.7 * edge) + mix(vec3(.004, .022, .040), vec3(.030, .10, .15), inner) + (MOON + vec3(.12, .20, .26)) * (cut * .55 + slant * .16) + rain * (.030 + .10 * edge) * (.35 + ray) + vInst.x * (warm * (.06 + 1.25 * cut + .5 * f) + rain * (.20 + .75 * ray)); c += MOON * pow(max(dot(reflect(-V, N), uMoonDir), 0.), 30.) * .9;
  #else
    float rad = length(vObj.xy), az = atan(r.x, -r.z), y = vObj.y * .46 + vObj.x * r.x * .05 + .06, x = vObj.x * .46 + az * 1.1, bump = texture2D(uNoise, vec2(x * .13, .31)).r * .30 + texture2D(uNoise, vec2(x * .60, .77)).g * .09 - .12;
    vec3 sky = mix(HAZE * 1.7, MID * 1.6, smoothstep(.0, .34, y)); float w = x * 1.9 + sin(y * 7. + uDance * .10) * .10, fold = texture2D(uNoise, vec2(w * .22 + uDance * .004, .13)).r, rays = texture2D(uNoise, vec2(w * 1.4, y * .10 + .5)).g, up = y - bump - .06 - .16 * fold;
    sky += mix(uAurA, uAurB, smoothstep(.02, .30, up)) * smoothstep(.0, .03, up) * exp(-max(up, 0.) * 6.5) * (.25 + .9 * smoothstep(.35, .7, rays)) * smoothstep(.35, .6, fold) * .42 * uNorth;
    vec2 st = vec2(x, y) * 26., si = floor(st); sky += vec3(.7, .85, 1.) * step(.84, fract(sin(dot(si, vec2(12.99, 78.23))) * 43758.5)) * smoothstep(.22, .0, length(fract(st) - .5)) * smoothstep(.12, .3, y);
    vec3 c = mix(sky, mix(vec3(.045, .10, .17), vec3(.012, .035, .075), smoothstep(bump, bump - .16, y)) + northAt(vP.xz) * .05, smoothstep(bump + .010, bump - .010, y)); float wl = texture2D(uNoise, vec2(x * .35, y * 2.6)).r;
    c = mix(c, mix(HAZE * 1.2, MID * .6, smoothstep(.0, -.36, y)) * (.55 + .8 * wl) + (uAurA * .7 + uAurB * .3) * .06 * uNorth * wl, smoothstep(.004, -.008, y));
    float sheen = smoothstep(.15, .0, abs(vObj.x * .7 + vObj.y * .55 + sin(az) * 1.1 - .1)) + .5 * smoothstep(.05, .0, abs(vObj.x * .7 + vObj.y * .55 + sin(az) * 1.1 - .40)); c += (MOON + .1) * sheen * .10 + skyBase(vec3(r.x, .05, r.z)) * f * .9;
    float rime = smoothstep(.62, .92, rad + (texture2D(uNoise, vObj.xy * .9).g - .5) * .42); c = mix(c, vec3(.16, .26, .36) + northAt(vP.xz) * .10, rime * .42);          // rime creeps in from the edge
    c *= 1. + .25 * vInst.x; c += vInst.x * (warm * 1.7 * exp(-rad * rad * 26.) + warm * (.15 * exp(-rad * rad * 4.5) + .015) + warm * .45 * smoothstep(.76, .90, rad) * (1. - smoothstep(.90, .94, rad))); c = mix(c, c * .35, smoothstep(.80, .93, rad) * .5);
  #endif
  lm /= 1. + 2. * max(luma(lm.rgb), lm.a * .5); c += (lm.rgb * .07 + vec3(1., .56, .24) * lm.a * .07); gl_FragColor = vec4(air(c, vP, .3), 1.);
}`;

  return { COMMON, SOLID_FRAG, WATER_FRAG, SKY_FRAG, HILL_FRAG, GLASS_FRAG, NORTH_VERT, NORTH_FRAG, PLATES_FRAG, ...colourShaders(COMMON), ...stormShaders(COMMON) };
}
