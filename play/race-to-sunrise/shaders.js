// Every shader of the game. They share one set of numbers (uniforms of light.js) and the chunks AIR and LAY.
//   AIR   sky, clouds, coloured haze, and the "unrolled street": two pictures that say what light falls on the road at (s, lat)
//         and what a mirror beside the road would see. Car paint reflects these, so the lights that run over a body are really there.
//   LAY   the mirror pass: the world drawn upside down at the height of the road below each thing, for the wet asphalt.
//         uMir is 1. in the mirror pass and 0. in the picture itself. It is a constant, not a number that is sent: every material has a twin for
//         the mirror (world.js), so nothing in the picture itself is ever discarded and the graphics chip can skip what is hidden.
// Numbers in the course: s metres along, l metres to the right, h metres up. uCourse = (first s, 1 / length, 1 / length of one wall strip).
// uWrap = how far the world was moved back while the car rolls on after the finish (metres of road, x, z): added wherever a pattern must not jump.
import { glf } from './util.js';

export const CARS = 6;                                          // cars the road knows about: player, five rivals
export const WALLS = { segs: 6, w: 4096, row: 24, high: 24, wide: 13 };

export const AIR = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uCam, uSun, uSkyTop, uSkyMid, uSkyHor, uSkySun, uSunCol, uCloudLit, uCloudAmb, uHazeA, uHazeB, uAmb, uHaze, uCourse, uWrap;
#ifdef MIRROR
#define uMir 1.
#define uFine 0.
uniform float uBolt, uTime, uMirW, uTun, uDawn, uWake, uStars, uCloudTurn;
#else
#define uMir 0.
uniform float uBolt, uTime, uMirW, uTun, uDawn, uWake, uFine, uStill, uStars, uCloudTurn;
#endif
uniform vec2 uSunXZ; uniform vec4 uMoon, uGust; uniform float uBlow;             // uGust: where the player's car is (x, z) and where it goes; uBlow: the wind behind it, 0 to 1.2
uniform sampler2D uNoise, uClouds, uGround, uWall;
#define sat(x) clamp(x, 0., 1.)
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; return fract(p * (p + p)); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 sane(vec3 c) { float s = c.r + c.g + c.b; return s >= 0. && s < 1e6 ? min(c, vec3(60.)) : vec3(0.); }                    // a pixel that is not a number would be smeared over the whole picture by the blurs
vec2 away0(vec2 d) { return vec2(abs(d.x) < 1e-3 ? 1e-3 : d.x, abs(d.y) < 1e-3 ? 1e-3 : d.y); }
vec3 skyBase(vec3 d) {
  float e = max(d.y, 0.), m = max(dot(d, uSun), 0.), a = dot(normalize(d.xz + 1e-5), uSunXZ) * .5 + .5; a *= a; a *= a;
  vec3 c = mix(mix(uSkyHor, uSkySun, a * a * a), uSkyMid, smoothstep(0., .24, e)); c = mix(c, uSkyTop, smoothstep(.12, .66, e));
  float m2 = m * m, m8 = m2 * m2; m8 *= m8; float m64 = m8 * m8; m64 *= m64; m64 *= m64;
  float n = max(dot(d, uMoon.xyz), 0.), n8 = n * n; n8 *= n8; n8 *= n8; float n64 = n8 * n8; n64 *= n64; n64 *= n64;
  return c + uSunCol * (.05 * m8 + .22 * m64) + vec3(.42, .56, .95) * uMoon.w * (.10 * n8 + .30 * n64);
}
// clouds.webp: r light from a low sun or moon, g light from below, b cover. Its middle column looks towards the light.
vec4 cloudAt(vec3 d) {
  float az = atan(d.x * uSunXZ.y - d.z * uSunXZ.x, dot(d.xz, uSunXZ)) + uCloudTurn;
  return textureLod(uClouds, vec2(.5 + az * .15915494, 1. - pow(max(asin(clamp(d.y, 0., 1.)) / 1.3962634, 0.), .5882353)), 0.);
}
// wet air: teal on one side of town, magenta on the other; far away it takes the colour of the sky behind it
vec3 hazeCol(vec3 d, vec3 p) {
  float z = .5 + .5 * sin(p.x * .0045 + p.z * .0072 + 1.1); vec3 n = mix(uHazeA, uHazeB, z * z * (3. - 2. * z));
  return mix(n, skyBase(normalize(vec3(d.x, max(d.y, 0.) * .6 + .01, d.z))), uHaze.z);
}
float optical(vec3 wp, float D) {
  float k = (wp.y - uCam.y) / uHaze.y, kk = abs(k) < 1e-3 ? 1. : (1. - exp(-k)) / k;
  return D * uHaze.x * exp(-max(uCam.y, 0.) / uHaze.y * .55) * clamp(kk, 0., 3.);
}
vec3 haze(vec3 lit, vec3 glow, vec3 wp) {
  vec3 v = wp - uCam; float D = length(v), od = optical(wp, D); od = mix(od, min(od, .30), step(.01, uTun));
  vec3 X = exp(-od * vec3(.92, 1., 1.12)); return lit * X + glow * exp(-od * .55) + hazeCol(v / D, wp) * (1. - X);
}
// the unrolled street
vec3 groundAt(float s, float l) { return textureLod(uGround, vec2((s - uCourse.x) * uCourse.y, l / 36. + .5), 0.).rgb; }
vec3 wallTap(float s, float v, float part) {
  float q = (s - uCourse.x) * uCourse.z, g = floor(q);
  return textureLod(uWall, vec2(q - g, (clamp(g, 0., ${glf(WALLS.segs - 1)}) * 3. + part + clamp(v, .04, .96)) / ${glf(WALLS.segs * 3)}), 0.).rgb;
}
vec3 street(vec3 p, vec3 r, vec3 rw, float width) {             // p: lat, h, s.  r: right, up, forward.  rw: the same direction in the world
  float tw = min(max(width - p.x * sign(r.x), .05) / max(abs(r.x), 1e-3), 900.), tc = (9. - p.y) / max(r.y, 1e-3), tg = p.y / max(-r.y, 1e-3);
  vec3 far = skyBase(rw) * (1. - uTun);
  if (r.y < 0. && tg < tw) { vec3 q = p + r * tg; return groundAt(q.z, q.x) * .22 + far * .25 * exp(-tg * .08); }
  vec3 q = p + r * tw; float hh = q.y / ${glf(WALLS.high)};
  vec3 c = hh < 1. ? wallTap(q.z, hh, r.x > 0. ? 1. : 0.) * exp(-tw * .012) * smoothstep(1., .7, hh) : vec3(0.);
  if (r.y > .02) { vec3 o = p + r * tc; if (abs(o.x) < ${glf(WALLS.wide)}) c += wallTap(o.z, o.x / ${glf(2 * WALLS.wide)} + .5, 2.) * exp(-tc * .012); }
  return c + far * mix(.35, 1., smoothstep(0., .5, r.y));
}
`;
export const LAY = /* glsl */`
out float vH;
vec4 lay(vec3 p, float base) {
  if (uMir > .5) { float b = mix(base, 0., uMirW); vH = p.y - b; p.y = 2. * b - p.y; vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.); c.y = -c.y; return c; }
  vH = 1.; return projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;
const CUT = 'in float vH; out vec4 o;\n#define CUT if (uMir > .5 && vH < 0.) discard;\n#define OUT(c) o = vec4(sane(c), uMir > .5 ? vH : 1.);\n';
export const FULL_VS = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// A room behind a window: the picture of a real little room (rooms.webp, made in Blender), folded back onto its walls, so it moves like a room.
// Its alpha says how deep the first thing stands (1 at the window, .5 at the back wall): near the camera the view ray is followed until it meets something, so counters, shelves and lamps move against each other.
const ROOM = /* glsl */`
uniform sampler2D uRooms;
vec3 roomAt(float id, vec2 k, vec3 r, vec2 flat2, float D) {     // k: place on the window -1..1.  r: view ray, right, up, inwards.  D: metres to the camera
  // a very slanting look is held back a little: nothing was photographed from there
  vec3 d = vec3(r.xy * flat2, max(r.z, .05)); d.xy *= min(1., 1.0 * d.z / max(length(d.xy), 1e-3)); vec2 t2 = (sign(d.xy) - k) / away0(d.xy); float t = min(min(t2.x, t2.y), 1. / d.z);
  vec3 p = vec3(k + d.xy * t, d.z * t); vec2 q = p.xy / (1. + p.z), cell = vec2(mod(id, 4.), floor(id / 4.));                                    // the back wall fills the middle half of the picture
#define PLACE(q) ((cell + clamp(vec2(q.x, -q.y) * .5 + .5, .012, .988)) / 4.)
#if defined(ROOMS) && !defined(MIRROR)
  if (D < 46. && uFine > .5 && uStill > .01) {                // only for eyes that have time to look: uStill is 0 at speed
    float n = uFine > 1.5 ? 20. : 12., w = 1. / (1. + p.z), a = 0., b = 1., on = 0.; for (float i = 1.; i <= n; i++) { b = i / n; vec2 e = mix(k, q, b); float z = 1. / mix(1., w, b) - 1., z1 = 2. - 2. * textureLod(uRooms, PLACE(e), 0.).a; if (z > z1 + .012 && z < z1 + (e.y > .12 ? .10 : .22)) { on = 1.; break; } a = b; }
    if (on > .5) { for (int i = 0; i < 4; i++) { float c = (a + b) * .5; vec2 e = mix(k, q, c); float z = 1. / mix(1., w, c) - 1.; if (z > 2. - 2. * textureLod(uRooms, PLACE(e), 0.).a + .012) b = c; else a = c; } q = mix(q, mix(k, q, b), smoothstep(46., 34., D) * uStill); }
  }
#endif
  vec3 c = textureLod(uRooms, PLACE(q), clamp(log2(D * .055 * float(textureSize(uRooms, 0).x) / 1536.), 0., 3.)).rgb; return c * c * 2.3;
}`;

/* ------------------------------------------------------------------ houses, lamps, furniture, ships: one shader, a material number per corner */
export const PROP_VS = /* glsl */`
in float aMat, aAO; in vec2 aKey; in vec4 iA, iB, iC, iD;
out vec3 vP, vN, vC; out vec2 vK, vF; out vec4 vR; flat out float vSeed; out float vM, vA;
void main() {
  vec3 p = position * iB.xyz, n = normalize(normal / iB.xyz + 1e-5); float c = cos(iA.w), s = sin(iA.w);
  if (iD.w < 0.) { float a = sin(uTime * 1.3 + iC.a * 40.) * .07; p.x -= a * (p.y - .6); }                                                       // hangs from a wire: sways
  // the wind of the car: strongest just behind it, gone after some 50 metres. What hangs swings with it, leaves and cloth bend and flutter
  float gust = 0.; if (uBlow > .03 && (iD.w < 0. || (aMat > 11.5 && aMat < 12.5) || (aMat > 14.5 && aMat < 15.5) || (aMat > 22.5 && aMat < 23.5))) { vec2 gd = iA.xz - uGust.xy; float gb = -dot(gd, uGust.zw), gs = abs(dot(gd, vec2(-uGust.w, uGust.z))); gust = uBlow * smoothstep(-4., 3., gb) * exp(-max(gb, 0.) / 17.) * exp(-gs / 13.); }
  vec3 w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; vN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
  if (gust > .004) { float ph = uTime * 11. + iC.a * 40.; if (iD.w < 0.) { float q = max(.6 - p.y, 0.), sw = gust * (.55 + .45 * sin(ph)); w.xz += uGust.zw * q * sw * .9; w.y += q * sw * sw * .35; } else { float q = clamp(p.y * .30, 0., 1.6), fl = sin(ph + p.y * 2.3 + position.x * 3.1 + position.z * 2.7); w.xz += uGust.zw * gust * q * (.34 + .26 * fl); w.y += gust * q * .10 * fl; } }
  vP = w;
  vec2 t = normalize(vec2(-n.z, n.x) + 1e-5); vF = vec2(dot(p.xz, t), p.y + iA.y); vM = aMat; vA = aAO; vK = aKey; vC = iC.rgb; vSeed = iC.a;
  vR = vec4(iD.x - p.z * iD.z, iD.y + p.x * iD.z, p.y + iA.y - iB.w, abs(iD.w)); gl_Position = lay(w, iB.w);
}`;
/** more: GLSL of a road file for its own material numbers from 50 on: void propMore(int m, vec2 k, vec2 f, vec3 V, vec3 N, float D, float seed, float wake, float nz, inout vec3 alb, inout vec3 g, inout float gloss). k: window place, f: metres on the wall.
 *  FACADES, ROOMS: only bodies that have such corners (material 5; 31 to 49) carry that part of the program (place.js looks): the smaller it is, the faster every pixel of it. */
export const propFS = (more) => /* glsl */`
in vec3 vP, vN, vC; in vec2 vK, vF; in vec4 vR; flat in float vSeed; in float vM, vA; uniform sampler2D uFacade, uSigns; uniform float uSignal;
${CUT}${ROOM}
${more || ''}
void main() {
  CUT int m = int(vM + .5); vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5), g = vec3(0.); float up = N.y * .5 + .5;
  // light: the sky, the sun, and the street that shines up the walls
  vec3 st = groundAt(vR.x, clamp(vR.y, -15., 15.)) * exp(-max(vR.z, 0.) / 9.) * vR.w, L = uAmb * (.35 + .65 * up) * vA + st * (.75 - .35 * N.y) * vA + uSunCol * sat(dot(N, uSun)) * .55 * vA;
  float wake = smoothstep(vSeed * .8, vSeed * .8 + .12, uWake), nz = texture(uNoise, vF * .13 + vSeed).r, gloss = .5; vec3 alb = vec3(.20, .21, .24);
  if (m == 0) alb *= .75 + .5 * nz;                                                                    // concrete
  else if (m == 1) alb = vec3(.055, .06, .075);                                                        // dark metal
  else if (m == 2) { g = vC * (2.6 + 1.2 * sin(uTime * 1.4 + vSeed * 40.) * step(.75, vSeed)) * wake; alb = vec3(.02); }        // light strip in the colour of the thing
  else if (m == 3 || m == 4) {                                                                         // plain lit window, warm or cold
    float on = step(.22, h11(vSeed * 91. + floor(vF.x * .3) * 7. + floor(vF.y * .3) * 13.)); vec2 q = vK * .5 + .5;
    g = (m == 3 ? vec3(1.5, .66, .22) : vec3(.36, .82, 1.25)) * on * wake * (.22 + .78 * q.y * q.y) * (.45 + .55 * smoothstep(.02, .06, abs(q.x - .5))) * (.55 + .45 * smoothstep(0., .3, q.x) * smoothstep(1., .7, q.x)); alb = vec3(.03);
  }
#ifdef FACADES
  else if (m == 5) {                                                                                 // tower: a picture of windows, rooms when near, a calm average far away
    vec2 size = vec2(83.2, 105.6), at = floor(vec2(vSeed * 32., vSeed * 977.)) / 32., q = vF / size + at; float F = pow(1. - sat(dot(N, V)), 4.); vec3 warm = vec3(1.75, .86, .34), cool = vec3(.42, .95, 1.5);
    vec4 w = texture(uFacade, q); vec3 col = mix(warm, cool, sat(w.g + (vSeed - .5) * .7)); float light = w.r;
    float rooms = uFine > 1.5 ? 190. : 105.; if (D < rooms && uFine > .5) {                                                                      // the glass lies deeper than the wall, and behind it is a room with a lit ceiling
      vec2 tn = normalize(vec2(-N.z, N.x) + 1e-5); vec3 r = vec3(dot(-V.xz, tn), -V.y, max(dot(V, N), .10)); vec2 sl = clamp(r.xy / r.z, -2.4, 2.4); float k = smoothstep(rooms, rooms * .5, D);
      vec4 b = textureLod(uFacade, (vF + sl * .32) / size + at, 0.); vec2 cell = vec2(2.6, 3.3), f = fract((vF + sl * .32) / cell), id = floor((vF + sl * .32) / cell); float on = step(.06, b.r);
      vec3 d = vec3(sl / cell, 1.); vec2 t2 = (step(0., d.xy) - f) / away0(d.xy); float t = min(min(t2.x, t2.y), 1.35); vec3 p = vec3(f + d.xy * t, t);
      float ceil_ = step(.995, p.y), back = step(1.34, t), h = h21(id + vSeed * 57.), lamp = smoothstep(.16, .04, length((p.xz - vec2(.5, .6)) * vec2(1., .9))) * ceil_;
      float stuff = back * step(p.y, .22 + .4 * h21(vec2(floor(p.x * 5.), h * 91.))) * .55, frame = back * step(max(abs(p.x - .3 - .4 * h), abs(p.y - .62) * 1.3), .13) * .4;
      float room = .34 + .5 * p.y * (1. - .4 * t / 1.35) - stuff * .5 + frame + lamp * 5.; light = mix(light, on * w.a * b.a * (.35 + .9 * b.r) * room * 1.15, k); col = mix(col, mix(warm, cool, step(.62, h + (vSeed - .5) * .5)), k * .8);
    }
    g = col * light * 1.5 * wake;
    if (D > 620.) {                                                                                    // far away a window is smaller than a pixel: keep single glints, on cells that grow with distance
      float lv = max(log2(D / 900.), 0.), k = floor(lv), z = 3.4 * exp2(k); vec2 c1 = floor(vF / z), c2 = floor(vF / (z * 2.)), f1 = fract(vF / z) - .5, f2 = fract(vF / (z * 2.)) - .5; float h1 = h21(c1 + vSeed * 91.), h2 = h21(c2 + vSeed * 37.), t = fract(lv);
      vec2 a = vec2(step(.74, h1) * smoothstep(.5, .25, max(abs(f1.x), abs(f1.y))), step(.72, h2) * smoothstep(.5, .25, max(abs(f2.x), abs(f2.y))));
      g = mix(g, (mix(warm, cool, step(.62, h11(h1 * 57.))) * a.x * (1. - t) + mix(warm, cool, step(.62, h11(h2 * 57.))) * a.y * t) * 1.25 + col * w.r * .5, smoothstep(620., 1100., D));
    }
    g *= mix(1., .22, uDawn); alb = mix(vec3(.045, .055, .085), vec3(.13, .14, .18), w.b);
    float band = fract(vF.y / 260. - uTime * .07 + vSeed * 3.); g += vC * smoothstep(.985, 1., band) * 1.3 * step(.55, vSeed);                     // slow bands of light climb some of the towers
    vec3 R = reflect(-V, N); g += skyBase(vec3(R.x, abs(R.y), R.z)) * (.05 + .6 * F) * w.a * .8;
  }
#endif
  else if (m == 6) alb = mix(vec3(.12, .14, .2), vC * .35 + .06, .55) * (.7 + .6 * fract(vSeed * 7. + vK.x * 3.7));                                // painted panel
  else if (m == 7) g = vec3(5., .18, .10) * (.35 + .65 * step(.5, fract(uTime * .55 + vSeed)));        // red lamp that blinks
  else if (m == 8) { g = vec3(3.6, 4.1, 4.9) * wake; alb = vec3(.1); }                                 // white lamp
  else if (m == 9) g = vec3(5.2, 2.0, .42) * wake;                                                     // amber lamp
  else if (m == 12) {                                                                                  // awning cloth, striped, lit from below
    float s = smoothstep(-.04, .04, sin(vK.x * 50.2)); vec3 c = mix(vC * .55 + .05, vec3(.62, .58, .50), s); alb = c * .42; g = c * (st * .16 + vec3(.55, .30, .12) * (1. - up) * .55) * wake; gloss = .15;
  }
  else if (m == 13) { alb = vec3(.17, .085, .04) * (.7 + .7 * texture(uNoise, vF * vec2(.9, .08) + vSeed).r); gloss = .35; }                       // wood
  else if (m == 14) { float e = vK.y; g = mix(vec3(2.5, .42, .07), vec3(4.2, 1.7, .46), smoothstep(-.9, .55, e)) * (.62 + .38 * sat(dot(N, V))) * wake * (.9 + .1 * sin(uTime * 2.3 + vSeed * 50.)) * mix(1., .5, uDawn); alb = vec3(.1); }   // paper with a lamp inside
  else if (m == 15) { float lf = texture(uNoise, vF * vec2(.55, .5) + vP.xz * .11).g; alb = mix(vec3(.018, .050, .030), vec3(.07, .13, .04), nz) * (.35 + 1.3 * smoothstep(.40, .85, lf)) * (.5 + .9 * up); gloss = .1; }                                  // leaves
  else if (m == 16) { alb = vec3(.30, .31, .33); gloss = 3.; }                                         // bright metal
  else if (m == 17 || m == 22) {                                                                       // a lit poster (17) or a wide lit board (22), from the sign sheet
    float k = m == 22 ? 16. + floor(fract(vSeed * 9.7) * 8.) : 24. + floor(fract(vSeed * 9.7 + vF.x * .013) * 8.); vec2 q = vK * .5 + .5, uv = k < 24. ? vec2(mod(k, 2.) * .25, .5 + floor((k - 16.) / 2.) * .125) + vec2(.02 + q.x * .115, 1. - q.y) * vec2(1., .125) : vec2(.5 + mod(k, 4.) * .125, .5 + floor((k - 24.) / 4.) * .25) + vec2(q.x, 1. - q.y) * vec2(.125, .25);
    vec3 t = texture(uSigns, uv).rgb; float frame = smoothstep(0., .5, min(min(q.x, 1. - q.x), min(q.y, 1. - q.y) * .6)); g = (vC * (t.r * 2.4 + .12 + .20 * frame + .10 * step(.5, fract(q.y * 26.))) + mix(vec3(1.3), vC.brg, .5) * t.g * 1.7) * wake * mix(1., .5, uDawn); alb = vec3(.02);
  }
  else if (m == 18) { vec2 q = vF / vec2(.62, .21); q.x += .5 * mod(floor(q.y), 2.); vec2 f = abs(fract(q) - .5); float j = smoothstep(.5, .44, f.x) * smoothstep(.5, .38, f.y); alb = mix(vec3(.10, .065, .055), vec3(.15, .105, .10), h21(floor(q))) * mix(.55, 1., mix(.8, j, exp(-D * .03))) * (.7 + .6 * nz); gloss = .3; }   // brick
  else if (m == 19) { float k = floor(vK.x * 4. + .5); vec3 c = uSignal > 3.5 ? vec3(.25, 5.2, 1.6) : vec3(6., .22, .10) * step(k, uSignal - .5); g = c; alb = vec3(.02); }                                                      // start lights: 0 dark, 1..3 red, 4 green
  else if (m == 20) { alb = vec3(.012); gloss = 5.; }                                                  // dark glass
  else if (m == 21) { float s = step(.5, fract((vK.x + abs(vK.y)) * 3.)); alb = mix(vec3(.02), vec3(.6, .28, .03), s); g = vec3(1.4, .62, .06) * s * .55; }                                                                       // chevrons of a crash cushion
  else if (m == 23) {                                                                                  // leaf blades: tone of the leaf, and the light of the nearest little lamp in the crown
    float tone = vK.x * .5 + .5; alb = mix(vec3(.022, .075, .035), vec3(.115, .22, .060), tone * tone); g = mix(alb, vec3(.10, .085, .02), .5) * vec3(5.2, 2.3, .55) * vK.y * vK.y * 1.5 * wake * mix(1., .4, uDawn) + alb * uSunCol * pow(sat(dot(-V, uSun)), 3.) * .35; gloss = .35;
  }
  ${more ? 'else if (m >= 50) propMore(m, vK, vF, V, N, D, vSeed, wake, nz, alb, g, gloss);' : ''}
#ifdef ROOMS
  else if (m >= 31) {                                                                                  // a lit room behind glass
    vec2 t = normalize(vec2(-N.z, N.x)); vec3 r = vec3(dot(-V.xz, t), -V.y, max(dot(V, N), .06)); float id = m == 31 ? 8. + floor(h21(floor(vF * .4) + vSeed * 77.) * 8.) : float(m - 32), on = m == 31 ? step(.28, h21(floor(vF * .4) + vSeed * 31.)) : 1.;
    g = roomAt(id, vK, r, m == 31 ? vec2(.95, .80) : vec2(.62, .85), D) * on * wake * mix(1., .45, uDawn) * mix(1.35, 1.0, exp(-D * .02)); float F = pow(1. - sat(dot(N, V)), 5.); g += street(vec3(vR.y, vR.z, vR.x), vec3(-sign(vR.y) * .8, .1, .55), reflect(-V, N), 12.) * (.03 + .5 * F); alb = vec3(.02);
  }
#endif
  else alb = vec3(.012);
  if (m < 2 || m == 6 || (m > 11 && m != 14 && m < 31) || m >= 50) { vec3 R = reflect(-V, N); float F = .03 + .5 * pow(1. - sat(dot(N, V)), 5.); g += (skyBase(vec3(R.x, abs(R.y), R.z)) + st) * F * vA * gloss * 2.; }
  vec3 c = haze(alb * L, g, vP); OUT(c)
}`;

/* ------------------------------------------------------------------ neon signs: a box, with tubes that stand in front of the panel behind them */
export const SIGN_VS = /* glsl */`
in vec4 iA, iB, iC, iD; out vec3 vP, vC, vG; out vec2 vU; flat out vec4 vX; flat out vec2 vT;
void main() {
  vec3 p = position * vec3(iB.x, iB.y, .30); float c = cos(iA.w), s = sin(iA.w); vec3 w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; vP = w; vC = iC.rgb; vG = vec3(position.xy + .5, abs(normal.z)); int k = int(iB.z);
  vec2 q = vec2(normal.z < 0. ? .5 - position.x : position.x + .5, .5 - position.y), cell, size;
  if (k < 16) { size = vec2(.0625, .5); cell = vec2(float(k) * .0625, 0.); } else if (k < 24) { size = vec2(.25, .125); cell = vec2(float((k - 16) & 1) * .25, .5 + float((k - 16) >> 1) * .125); } else { size = vec2(.125, .25); cell = vec2(.5 + float((k - 24) & 3) * .125, .5 + float((k - 24) >> 2) * .25); }
  vU = cell + (q * .97 + .015) * size; vX = vec4(iC.a, size / iB.xy, normal.z < 0. ? -1. : 1.); vT = vec2(c, s); gl_Position = lay(w, iB.w);
}`;
export const SIGN_FS = /* glsl */`
in vec3 vP, vC, vG; in vec2 vU; flat in vec4 vX; flat in vec2 vT; uniform sampler2D uSigns; ${CUT}
void main() {
  CUT float seed = vX.x, wake = smoothstep(seed * .8, seed * .8 + .1, uWake) * mix(1., .25 + .75 * step(.4, fract(sin(floor(uTime * 24.) * 12.9 + seed * 99.) * 437.)), step(.93, seed));
  vec3 V = uCam - vP; float D = length(V); vec3 second = mix(vec3(1.4, 1.5, 1.7), vC.gbr * 1.2, step(.5, fract(seed * 5.)));
  vec3 l = vec3(dot(V, vec3(vT.x, 0., vT.y)) * vX.w, V.y, abs(dot(V, vec3(-vT.y, 0., vT.x)))); vec2 slide = clamp(l.xy / max(l.z, .1), -1.5, 1.5) * .16 * vec2(-1., 1.) * vX.yz * smoothstep(120., 40., D);       // how far the panel lies behind the tubes
  vec3 t = texture(uSigns, vU).rgb, back = texture(uSigns, vU + slide).rgb, soft = texture(uSigns, vU + slide, 4.).rgb;
  float edge = min(min(vG.x, 1. - vG.x), min(vG.y, 1. - vG.y)), pulse = .85 + .15 * sin(uTime * 2. + seed * 60.);
  vec3 g = vG.z > .5 ? vC * (t.r * 3.0 + back.b * .34 + soft.r * .85 + .06) + second * (t.g * 1.9 + soft.g * .45) : vC * .5;
  g += vC * .55 * smoothstep(.035, .0, edge) * step(.5, vG.z); g *= wake * pulse * mix(1., .55, uDawn); vec3 c = haze(vec3(.02) * uAmb, g, vP); OUT(c)
}`;

/** Where a point of the road finds its reflection. The mirror is drawn every second picture on `medium` and `low`; in between it is a sixtieth of a second old, and the camera has moved on by more than a metre.
 *  Its alpha says how high above the road the mirrored thing is (the sky: 2000), so we know where the look meets it: that place is looked up through the camera the mirror was drawn with. Our own car has moved on too (uMirCar, uMirMove).
 *  mirrorBack(): where to read uM0 for the point P of a road or a water, uv: its place on the screen, upside down. The long blurs uM1 and uM2 are new in every picture (picture.js) and need none of this. A shader that uses it declares uM0 first. */
export const MIRROR_UV = /* glsl */`
uniform mat4 uMirVP; uniform float uMirOld; uniform vec4 uMirCar; uniform vec3 uMirMove;
vec2 mirrorBack(vec3 P, vec2 uv) {
  if (uMirOld < .5) return uv; vec3 d = P - uCam; d /= max(-d.y, .05); vec2 u = uv;
  for (int i = 0; i < 2; i++) { float h = texture(uM0, clamp(u, .001, .999)).a; vec3 X = P + d * (h > 900. ? 4e3 : h); vec2 e = X.xz - uMirCar.xy; if (h < 1.6 && abs(dot(e, uMirCar.wz)) < 1.25 && abs(dot(e, vec2(uMirCar.z, -uMirCar.w))) < 2.7) X -= uMirMove; vec4 c = uMirVP * vec4(X, 1.); u = vec2(c.x, -c.y) / c.w * .5 + .5; } return u;
}`;

/* ------------------------------------------------------------------ the road */
export const ROAD_VS = /* glsl */`in vec2 aR; in float aW; out vec3 vP, vN, vR; void main() { vP = position; vN = normal; vR = vec3(aR, aW); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
/** road: the numbers of the course that are painted on it (start line, finish line, standing water).
 *  more: GLSL of a road file for its own surface (sand, snow, cobbles): void surface(vec2 q, float s, float l, float hw, float D, vec4 n0, vec4 n1, vec4 n2, vec4 n3, inout vec3 alb, inout float pud, inout float mk, inout vec2 g). q: metres across and along that never jump. */
export const roadFS = ({ start, finish, pools = [], studsTo = -1e4 }, more) => /* glsl */`
in vec3 vP, vN, vR; out vec4 o; uniform sampler2D uM0, uM1, uM2; uniform vec2 uScreen; uniform float uRain, uWet, uRoadMir; uniform vec4 uCars[${CARS}], uCarK[${CARS}], uGlowAt, uDisc; uniform vec3 uGlow, uUnder; uniform int uNear;
${MIRROR_UV}
${more || ''}
vec3 rings(vec2 p, float t) {                                   // rain drops: small circles that run outwards
  vec2 c = floor(p), f = fract(p) - .5; float h = h21(c), k0 = t * (.9 + .5 * h) + h * 7., a = fract(k0), on = step(.45, h21(c + floor(k0) * 1.37));
  vec2 k = f - (vec2(h21(c + 3.1), h21(c + 8.7)) - .5) * .5; float r = length(k), w = r - a * .34, e = exp(-w * w * 900.); return vec3(k / max(r, .01) * sin(w * 60.) * e, e) * on * (1. - a) * (1. - a);
}
void main() {
  float s = vR.x, l = vR.y, hw = vR.z; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5); float nv = max(dot(N, V), 0.); vec2 q = vec2(l, s + uWrap.x);
  vec2 qt = mat2(.88, .47, -.47, .88) * q; vec4 n0 = texture(uNoise, qt * .83), n1 = texture(uNoise, qt.yx / 3.1 + .21), n2 = texture(uNoise, q / vec2(5.3, 19.) + .37), n3 = texture(uNoise, q / vec2(19., 83.) + .13);
  float near = exp(-D * .045), fine = exp(-D * .10), px = fwidth(l), lane = hw / 3., u = l / lane, rut = exp(-pow((abs(fract(u) - .5) - .26) * 7., 2.));                  // two worn tracks in every lane hold more water
  float pud = smoothstep(.47, .66, n3.r * .60 + n2.r * .38 + rut * .05 + smoothstep(hw - 1.8, hw - .2, abs(l)) * .10) * uWet;
  ${pools.map(([ps, pl, len, w]) => `{ vec2 e = vec2((s - ${glf(ps)}) / ${glf(len / 2)}, (l - ${glf(pl)}) / ${glf(w / 2)}); pud = max(pud, smoothstep(1.12, .82, length(e) + (n2.r - .5) * .5)); }`).join('\n  ')}
  // paint on the road
  float dash = step(fract(s / 12.), .36), mk = 0., a1 = abs(fract(u + .5) - .5) * lane; if (abs(l) < hw - lane * .5) mk = smoothstep(.075 + px, .075 - px * .5, a1) * dash;
  float e = abs(abs(l) - (hw - .55)); mk = max(mk, smoothstep(.08 + px, .08 - px * .5, e));
  float st = s - ${glf(start + 50)}; if (abs(st) < .35 && abs(l) < hw) mk = 1.;
  float gs = fract((s - ${glf(start)}) / 8.); if (s > ${glf(start - 4)} && s < ${glf(start + 48)}) { float g = abs(abs(l) - 3.2); mk = max(mk, step(g, 1.35) * step(abs(gs - .72), .012) + step(abs(g - 1.35), .06) * step(.60, gs) * step(gs, .73)); }                       // the boxes of the grid
  float fin = s - ${glf(finish)}; if (fin > 0. && fin < 5.4) mk = step(.5, fract((floor(l / .9) + floor(fin / .9)) * .5));
  mk *= smoothstep(.10, .45, n1.g + n2.r * .55) * (.85 + .15 * n0.r);
  // fine stones, seams, repairs
  float seam = smoothstep(.05, .0, abs(fract(s / 24. + n2.r * .02) - .5) * 24.) * .5, patch_ = step(.80, h21(floor(q / vec2(3.1, 13.)))) * exp(-D * .02);
  vec3 alb = mix(vec3(.0135, .0145, .018) * (.8 + .5 * n0.r * fine) * (.85 + .3 * n2.r) * (1. - .3 * patch_), vec3(.27, .285, .30), mk * .85); alb *= 1. - .5 * seam * (1. - mk); alb *= mix(1., .55, pud);
  if (uFine > 1.5 && D < 26.) { vec4 nn = texture(uNoise, q * 3.7); alb *= 1. + (nn.g - .55) * .9 * smoothstep(26., 6., D) * (1. - pud); n0.ba = mix(n0.ba, nn.ba, .35 * smoothstep(26., 6., D)); }                                                                   // grains of stone, close by
  // the water on it
  vec2 g = (n0.ba - .5) * .75 * fine + (n1.ba - .5) * .7 * near; ${more ? 'surface(q, s, l, hw, D, n0, n1, n2, n3, alb, pud, mk, g);' : ''} g *= 1. - pud * .92; vec3 rp = vec3(0.);
  if (uRain > .02 && D < 30.) { rp = rings(q * 2.6, uTime * 1.6); if (D < 14.) rp += rings(q * 3.9 + 7.3, uTime * 1.9 + .4) * smoothstep(14., 9., D); float k = uRain * smoothstep(30., 8., D); g += rp.xy * k * (.15 + .85 * pud) * .8; }
  // the mirrored world: long blurs are the wet asphalt, the sharp one is the standing water
  vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; vec2 u0 = mirrorBack(vP, uv), off = g * vec2(.030, .075) / (1. + D * .035); u0.x = clamp(u0.x, .002, .998); uv.x = clamp(uv.x, .002, .998);
  vec3 m0 = texture(uM0, u0 + off * .55).rgb, m1 = texture(uM1, uv + off * 1.6).rgb, m2 = texture(uM2, uv + off * 1.6 + vec2(0., .012)).rgb;
  float Fr = .07 + .93 * pow(1. - nv, 3.3), grain = 1. + (smoothstep(.25, .85, n0.r) - .5) * .8 * fine * (1. - .7 * uDawn); vec3 wet = mix(m1, m2, .55) * grain * mix(1.30, .86, uDawn);
  vec3 refl = mix(wet, m0 * mix(1.05, .90, uDawn), pud * .88) * Fr * uRoadMir * uWet; refl *= 1. - .35 * mk * (1. - pud);
  // light from the street, and from the cars
  vec3 G = groundAt(s, l), L = G + uAmb * .55 + uSunCol * sat(dot(N, uSun)) * 1.1, red = vec3(0.), add = vec3(0.), pool = vec3(0.); float shade = 1., dark = 1.;
  for (int i = 0; i < uNear; i++) {                                                                    // the player's car first, then only those close enough to matter
    vec4 c = uCars[i], k = uCarK[i]; vec2 r = vP.xz - c.xy, far_ = r - vec2(c.z, -c.w) * 9.; float rest = 1. - dot(far_, far_) / 400.; if (rest < 0.) continue; rest = min(1., rest * 3.); vec2 p = vec2(dot(r, vec2(c.w, c.z)), dot(r, vec2(c.z, -c.w)));                 // right and forward of the car
    vec2 b = abs(p) - vec2(.86, 2.05); float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), f = 1. - k.x; shade *= 1. - f * .93 * smoothstep(.62, -.35, d); dark *= 1. - f * .55 * smoothstep(.25, -.35, d);
    if (uDawn > .02) { float al = -dot(r, uSunXZ), ac = dot(r, vec2(uSunXZ.y, -uSunXZ.x)); shade *= 1. - f * .62 * uDawn * smoothstep(1.5 + al * .05, .5, abs(ac)) * smoothstep(-.5, 1.2, al) * exp(-max(al, 0.) * .13); }          // the long shadow of a low sun
    if (i == 0) { pool = uUnder * f * (.10 + .90 * smoothstep(-.5, .1, d)) * exp(-max(d, 0.) * 1.5); add += pool * 3.4; }                                                             // coloured light under the player's car
    float back = -p.y - 2.1; red += vec3(1., .035, .02) * k.y * rest * smoothstep(-.2, .9, back) / (1. + back * back * .30 + p.x * p.x * .9) * step(0., back + .2);
    float fr = p.y - 2.1; add += vec3(.8, .92, 1.1) * k.z * rest * smoothstep(.2, 4., fr) * exp(-fr * .055) / (1. + pow(abs(p.x) / (1.2 + fr * .24), 4.)) * 1.5;
    vec2 j = r + vec2(c.z, -c.w) * 3.2; add += vec3(.95, .55, .50) * k.w * exp(-dot(j, j) * .28) * 1.1;
  }
  add += uGlow * exp(-dot(vP - uGlowAt.xyz, vP - uGlowAt.xyz) * uGlowAt.w);
  vec3 col = alb * (L * shade + (red + add) * 2.2) * 1.5 + refl * dark + (G * .016 * (1. - pud) * grain + (red + add) * .10 * grain) * shade;
  float ce = smoothstep(.085, .045, abs(abs(l) - (hw - .22))) * step(fract(s / 7.), .034 + D * .0006);                                                                        // studs along both edges
  col += (l > 0. ? vec3(1., .16, .42) : vec3(.12, .72, 1.)) * ce * 7. * (1. - .8 * uDawn) * step(s, ${glf(studsTo)}) * step(.5, uWake) + vec3(.9, .95, 1.) * mk * dot(add, vec3(.33)) * .16;
  col += rp.z * uRain * smoothstep(26., 6., D) * (G * .035 + uAmb * .035 + add * .06) * (.3 + pud);
  if (uDisc.w > .001) {                                                                                // the turntable of the car picker: a rim of light and a turning dial of short marks
    vec2 r = vP.xz - uDisc.xy; float d = length(r), a = atan(r.y, r.x) + uDisc.z, w = max(fwidth(d), .012), rim = smoothstep(w * 1.5 + .022, w * .5, abs(d - 3.45)), tick = smoothstep(.10 + w, .10 - w, abs(d - 3.72)) * step(.62, fract(a * 72. / 6.2831853)) * step(fract(a * 6. / 6.2831853), .82);
    vec3 lamp = vec3(1.0, .50, .20); col = mix(col, col * (.55 + .45 * smoothstep(3.3, 3.6, d)), uDisc.w); col += (lamp * rim * 7. + vec3(.75, .85, 1.) * tick * .8 + lamp * exp(-abs(d - 3.45) * 3.2) * .16) * uDisc.w; col += pool * (.55 + .45 * n0.r) * uDisc.w * .60;                                    // on the table the coloured light also shows on dry sand and dark planks
  }
  col = haze(col, ${/surfaceGlow/.test(more || '') ? 'surfaceGlow' : 'vec3(0.)'}, vP); o = vec4(sane(col), 1.);
}`;                                                                       // a road file may declare vec3 surfaceGlow in its SURFACE: light the road gives off itself (lava)

/* ------------------------------------------------------------------ kerbs, barriers, tunnel, bridge edges: long skins beside the road */
export const SIDE_VS = /* glsl */`in vec4 aR; in float aM; out vec3 vP, vN; out vec4 vR; out float vM; void main() { vP = position; vN = normal; vR = aR; vM = aM; gl_Position = lay(position, position.y - aR.z); }`;
/** more: GLSL of a road file for its own material numbers from 20 on: void sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g). s never jumps; h: height, v: metres round the profile, G: street light. */
export const sideFS = ({ tunnel }, more) => /* glsl */`
in vec3 vP, vN; in vec4 vR; in float vM; ${CUT}${ROOM}
${more || ''}
void main() {
  CUT int m = int(vM + .5); float s = vR.x, l = vR.y, h = vR.z, v = vR.w; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5), g = vec3(0.); vec4 n = texture(uNoise, vec2(s + uWrap.x, v) / 3.1), n2 = texture(uNoise, vec2(s + uWrap.x, v) / 17.);
  vec3 G = groundAt(s, clamp(l, -16., 16.)) * exp(-max(h, 0.) / 7.), L = uAmb * (.5 + .4 * N.y) + G * .8 + uSunCol * sat(dot(N, uSun)) * .6, alb = vec3(.13, .135, .15) * (.6 + .6 * n2.r) * (.8 + .4 * n.r); float nv = sat(dot(N, V)), F = pow(1. - nv, 4.);
  vec3 tint = l > 0. ? vec3(1., .09, .36) : vec3(.05, .62, 1.);
  if (m == 1) {                                                                                        // wet pavement of large slabs
    float t = smoothstep(.04, .0, min(abs(fract(s / 2.4) - .5) * 2.4, abs(fract(v / 1.2) - .5) * 1.2)); alb = vec3(.07, .072, .085) * (.6 + .8 * n2.r) * (1. - .6 * t) * (.85 + .3 * h21(floor(vec2(s / 2.4, v / 1.2) + .5)));
    float w = smoothstep(.45, .62, n2.r); vec3 R = reflect(-V, N); g = (skyBase(R) * .5 + G * .30 + (wallTap(s - 2.6, .12, l > 0. ? 1. : 0.) + wallTap(s - .9, .2, l > 0. ? 1. : 0.) + wallTap(s + .9, .12, l > 0. ? 1. : 0.) + wallTap(s + 2.6, .2, l > 0. ? 1. : 0.)) * .085) * (.05 + .6 * F) * (.35 + .65 * w);
  }
  else if (m == 2) g = tint * 5.2 * smoothstep(0., .3, uWake);                                          // light strip
  else if (m == 3) {                                                                                   // tunnel tiles
    float t = step(.035, fract(v / 1.35)) * step(.02, fract(s / 3.)); alb = vec3(.23, .17, .13) * (.55 + .5 * n2.r) * mix(.35, 1., t); float a = fract((s - ${glf(tunnel[0])}) / 14.);
    g = vec3(1., .42, .09) * (.10 + .9 * F) * smoothstep(.5, .1, abs(a - .30)) * .55 * t; float band = smoothstep(.05, .03, abs(h - 1.25)); g += vec3(.10, .85, 1.) * band * 1.1 * step(.25, fract(s / 28.));
  }
  else if (m == 4) { float a = fract((s - ${glf(tunnel[0])}) / 14.); g = vec3(1., .43, .085) * 13. * smoothstep(.0, .02, a) * smoothstep(.60, .58, a); alb = vec3(.05); }                    // tunnel lamps
  else if (m == 5) { float a = fract(s / 12.); alb = vec3(.09, .08, .078) * (.5 + .8 * n2.r); alb *= mix(1., .35, smoothstep(.06, .03, abs(a - .5))); }                                      // vault with ribs
  else if (m == 6) {                                                                                   // small lamps in the kerb of the bridge: a glass with round ends and bars, let into a metal frame. Far away they are bright points
    vec2 q = vec2((fract(s / 28.) - .14) * 28., h - .165); float d = length(max(abs(q) - vec2(.40, .012), 0.)) - .052, w = .004 + D * .0007, lamp = smoothstep(w, -w, d), frame = smoothstep(w, -w, d - .035) - lamp; alb = mix(vec3(.09, .095, .11) * (.7 + .5 * n.r), vec3(.34, .35, .38), frame);
    float bars = mix(1. - .62 * smoothstep(.36, .44, abs(fract(q.x / .134) - .5)), .8, smoothstep(5., 16., D)); g = mix(vec3(1.6, 2.2, 3.2), vec3(3.4, 1.7, .75), uDawn) * (lamp * bars * (1.1 + 2.6 * smoothstep(12., 70., D)) * (1. - .35 * abs(q.x) / .45) + .16 * exp(-max(d, 0.) * 11.) * (1. - lamp));
  }
  else if (m == 7) { float a = abs(fract(s / 3.2 - abs(h - .78) * .6) - .5); alb = vec3(.02); g = vec3(1., .10, .34) * 3.6 * smoothstep(.20, .23, a); }                                       // arrows outside a bend
  else if (m == 8) {                                                                                   // shops along the passage: one lit room every 4.8 m, wood between them
    float q = s / 4.8, id = floor(q), a = fract(q) * 2. - 1., hh = (h - .55) / 1.35 - 1.; vec2 k = vec2(a / .84, hh); vec2 t = normalize(vec2(-N.z, N.x)); vec3 r = vec3(dot(-V.xz, t), -V.y, max(dot(V, N), .06)); bool win = abs(k.x) < 1. && abs(k.y) < 1.;
    alb = vec3(.12, .06, .032) * (.7 + .6 * n.r); if (win) { k.x *= dot(t, vec2(dFdx(vP.x), dFdx(vP.z))) * dFdx(s) < 0. ? -1. : 1.; g = roomAt(floor(h11(id * 3.7) * 8.), k, r, vec2(.6, .9), D) * 1.1; alb = vec3(.01); } else if (h > 3.3) g = vec3(2.4, .9, .22) * smoothstep(.1, .0, abs(h - 3.62)) * 1.6;
    g += G * .05 * F;
  }
  else if (m == 9) { alb = vec3(.10, .055, .03) * (.6 + .7 * n.r) * mix(1., .45, step(.9, fract(s / 2.4))); g = vec3(1.2, .45, .10) * .05; }                                                  // wooden ceiling
  ${more ? 'else if (m >= 20) sideMore(m, s + uWrap.x, l, h, v, V, N, D, n, n2, G, alb, g);' : ''}
  vec3 c = haze(alb * L * 1.25, g, vP); OUT(c)
}`;

/* ------------------------------------------------------------------ wires, cables and strings: as thin as they are, but never thinner than a pixel */
export const WIRE_VS = /* glsl */`
in vec4 iA, iB; in vec3 iC; uniform float uPixel; out vec3 vP, vC; out float vK, vX; out vec2 vRoad;
void main() {
  vec3 a = iA.xyz, d = iB.xyz, p = a + d * (position.y + .5); float D = length(uCam - p), w = max(iA.w, D * uPixel * 1.5); vec3 side = normalize(cross(d, uCam - p)); p += side * position.x * 2. * w; vP = p; vX = position.x * 2.; vK = min(1., iA.w / w + .03); vC = iC; gl_Position = lay(p, iB.w);
}`;
export const WIRE_FS = /* glsl */`
in vec3 vP, vC; in float vK, vX; ${CUT}
void main() { CUT vec3 V = normalize(uCam - vP); float rim = 1. - .6 * vX * vX; vec3 c = haze(vC * .05 * (uAmb * 2. + uSunCol * .06), vC * uSunCol * pow(sat(dot(-V, uSun)), 24.) * .05 + vC * .012, vP); float D = length(uCam - vP); o = vec4(c * rim, uMir > .5 ? 1. : 1.); o *= vK * smoothstep(2.0, 5.0, D); }`;

/* ------------------------------------------------------------------ cars: paint, carbon, glass, lamps, wheels. RIVAL = drawn five at a time with numbers per car */
export const CAR_VS = /* glsl */`
in float aMat, aAO; in vec2 aKey; out vec3 vP, vN, vO, vRP; out vec2 vK; out float vM, vA; out mat3 vRF; flat out vec4 vI, vT;
#ifdef RIVAL
in vec4 iX, iY, iZ, iS, iT; in vec3 iH;
#else
uniform mat3 uFrame; uniform vec3 uCarAt, uCarRoad; uniform mat4 uPart[20]; uniform float uWave, uShine; uniform vec4 uSway; in float aPart;                    // body, wing, struts, 4 x hub, 4 x wheel, 4 x face, then what stands on the roof and what moves on it, then what is soft, then two thin wings: a matrix for each
#endif
void main() {
  vO = position; vK = aKey; vM = aMat; vA = aAO;
#ifdef RIVAL
  // one body for five characters: a part with 32 x (id + 1) added to its material is the mark of one rival, the others fold it into a point. Everything above the shoulders is a little higher or lower on each
  float own = floor(aMat / 32.); int me = int(iS.z + .5); vM = aMat - own * 32.; if (own > .5) { vO.x += aKey.x * (sin(uTime * 17. + aKey.y * 2.) + sin(uTime * 7.3)) * .035; if (int(own + .5) - 1 != me) vO = vec3(0., .4, 0.); } vO.y += max(vO.y - .76, 0.) * (me == 0 ? -.16 : me == 1 ? .20 : me == 3 ? .08 : 0.);
  vec4 p = vec4(vO, 1.); vec3 w = vec3(dot(iX, p), dot(iY, p), dot(iZ, p)), at = vec3(iX.w, iY.w, iZ.w); vN = vec3(dot(iX.xyz, normal), dot(iY.xyz, normal), dot(iZ.xyz, normal));
  vRF = mat3(vec3(iH.y, 0., iH.x), vec3(0., 1., 0.), vec3(iH.x, 0., -iH.y)); vec3 road = vec3(iS.y, at.y - iH.z, iS.x); vI = iS; vT = iT; float base = iH.z;
#else
  mat4 part = uPart[int(aPart + .5)]; vec3 lp = position; if (aPart > 17.5) { float f = aKey.x * .5 + .5; lp.y += f * f * .05 * sin(uTime * 47. + aKey.y * 1.3 - f * 2.) * sat(uShine - .6); } else if (aPart > 16.5) { float f = aKey.x * .5 + .5; lp.x += uSway.x * f * f + uSway.y * f * sin(aKey.y * uSway.w - uSway.z); lp.z -= abs(uSway.x) * f * f * .18; } else if (aPart > 15.5) {      // soft: held at one end (first free number -1), free at the other (1); uSway: bend, height of the wave (metres), where the wave is, how many waves
    float f = aKey.x * .5 + .5; lp.x += sin(f * 7. - uTime * 13. + position.y * 3.) * .045 * f * uWave; } vec3 w = (part * vec4(lp, 1.)).xyz, at = uCarAt; vN = mat3(part) * normal; vRF = uFrame; vec3 road = uCarRoad; vI = vec4(0.); vT = vec4(0.); float base = uCarAt.y - uCarRoad.y;
#endif
  vP = w; vec3 r = w - at; vRP = road + vec3(dot(r, vRF[0]), dot(r, vRF[1]), dot(r, vRF[2])); gl_Position = lay(w, base);
}`;
export const CAR_FS = /* glsl */`
in vec3 vP, vN, vO, vRP; in vec2 vK; in float vM, vA; in mat3 vRF; flat in vec4 vI, vT; uniform sampler2D uLines, uSigns, uLivery; uniform vec4 uFitS, uFitT; uniform float uWidth, uBrake, uLamp, uNitro, uHeat, uHot, uWetCar, uShade, uKeep, uSteel, uFlake, uMetal, uStudio, uPlate, uGlass, uShine, uLine;
uniform vec3 uPaint, uPaintEdge, uPaint2, uTrim, uCabin, uDash, uUnder, uPlateBack, uPlateInk; uniform vec4 uStripe, uLinesAt, uSplit, uSpots[6], uKey, uFilm; uniform vec3 uSoil; ${CUT}          // uKey: a big soft lamp beside the camera, only in the garage: where it stands, how strong
// what the lacquer mirrors: the real street, and a light rig that travels with the car (two long strips above, one on each side), so its shape always reads
float lampK = 1.;                                                // lacquer takes less of the garage's lamp than metal and rubber, or dark paint turns grey
vec3 env(vec3 R) {
  vec3 r = vec3(dot(R, vRF[0]), dot(R, vRF[1]), dot(R, vRF[2])), c = street(vRP, r, R, uWidth) * mix(vec3(1.), vec3(1.14, .88, .66), uDawn); vec2 b = r.xz / max(r.y, .05);
  float top = smoothstep(.17, .05, abs(abs(b.x) - .34)) * smoothstep(2.4, .9, abs(b.y)) * step(.05, r.y), rail = smoothstep(.075, .045, abs(r.y - .30 - .06 * r.z)) * smoothstep(.25, .6, abs(r.x));
  return c + uStudio * (vec3(.80, .92, 1.15) * top * 3.4 + mix(vec3(1.25, .80, .62), vec3(.62, .82, 1.25), step(0., r.x)) * rail * 1.5) + uKey.w * lampK * vec3(1., .96, .90) * (1.6 * smoothstep(.35, .92, dot(R, uKey.xyz)) + .12);
}
float seg(float a, float b, float x, float w) { return smoothstep(a - w, a + w, x) * smoothstep(b + w, b - w, x); }
#ifdef RIVAL
float tailSign(vec2 k, int id) {                                 // five different faces from behind
  float x = abs(k.x), y = k.y;
  if (id == 0) return max(seg(.30, .84, x, .01) * smoothstep(.16, .08, abs(y - .42)), seg(.30, .84, x, .01) * smoothstep(.16, .08, abs(y + .28)));                       // two bars
  if (id == 1) { float r = 0.; for (int i = 0; i < 3; i++) { vec2 p = vec2((x - .42 - float(i) * .20) * 7.2, y * 1.05); r = max(r, smoothstep(.12, .04, abs(length(p) - .52))); } return r; }          // rings
  if (id == 2) return seg(.20, .86, x, .01) * smoothstep(.17, .07, abs(y - (abs(fract(x * 4.6) - .5) * 2.4 - .6)));                                                     // zigzag
  if (id == 3) { float r = 0.; for (int i = 0; i < 5; i++) r = max(r, smoothstep(.020, .010, abs(x - .50 - float(i) * .085 - y * .03)) * smoothstep(.85, .75, abs(y))); return r; }                    // upright blades
  return max(smoothstep(.13, .06, abs(y - .55 + x)) * seg(.03, .86, x, .01), smoothstep(.10, .04, abs(y + .62)) * seg(.0, .30, x, .01));                                 // the leader: wings
}
float bandOf(vec3 p, int id) {                                    // one bright band from nose to tail, different on each, so they can be told apart from above and from in front
  float x = abs(p.x), w = max(fwidth(p.x), .004); if (id == 0) return seg(.10, .20, x, w); if (id == 1) return seg(.56, .80, x, w); if (id == 2) return seg(.0, .05 + .30 * fract(p.z * .8), x, w); if (id == 3) return seg(-.52, -.30, p.x, w); return seg(-1., .15, x, w) - seg(-1., .06, x, w);
}
float noseSign(vec2 k, int id) {
  float x = abs(k.x), y = k.y; if (id == 0) return seg(.35, .88, x, .01) * smoothstep(.16, .06, abs(y - .1 - (x - .6) * 1.2)); if (id == 1) return smoothstep(.10, .03, abs(length(vec2((x - .70) * 6., y - .2)) - .55)) + smoothstep(.1, .03, abs(length(vec2((x - .5) * 6., y - .05)) - .4));
  if (id == 2) return seg(.40, .9, x, .01) * step(.35, fract(x * 14.)) * smoothstep(.3, .2, abs(y - .2)); if (id == 3) return smoothstep(.03, .01, abs(x - .84 + y * .06)) + seg(.45, .82, x, .01) * smoothstep(.12, .04, abs(y + .15)); return seg(.30, .9, x, .01) * smoothstep(.13, .05, abs(y - (x - .55) * 2.));
}
#endif
void main() {
  CUT int m = int(vM + .5); vec3 V = normalize(uCam - vP), N = normalize(vN + 1e-5); if (dot(N, V) < -.15 && uMir < .5) N = -N;
  vec3 g = vec3(0.), c = vec3(0.), paint = uPaint, edgeTone = uPaintEdge; float nv = sat(dot(N, V)), ao = vA, up = N.y * .5 + .5, lamp = uLamp, brake = uBrake, nitro = uNitro; int id = 0;
#ifdef RIVAL
  id = int(vI.z + .5); float sig = floor(vI.w * .5) * .125; brake = vI.w - 2. * floor(vI.w * .5) + sig * 1.6; lamp = 1. + sig * 2.4; nitro = vT.w;                                                            // two numbers in one: brake below 2, and in steps of 2 how brightly he signals with his lamps
  paint = vT.rgb; vec3 tone = paint / max(max(paint.r, paint.g), max(paint.b, .001)); if (m == 0 && normalize(vN).y > .30) paint = mix(paint, tone * .42 + .10, bandOf(vO, id)); edgeTone = paint * vec3(.34, .20, .24);      // tone: the rival's own colour as light
#else
  { float d = dot(vP, uSplit.xyz) - uSplit.w; if (d < 0.) discard; g += vec3(5., 2.2, .7) * exp(-d * 26.) + vec3(1.2, .5, .15) * exp(-d * 5.); }                                // car picker: one car gives way to the next at a sheet of light
#endif
  if (m == 0 || m == 10 || m == 19 || m == 5) lampK = .22; vec3 R = reflect(-V, N), G = groundAt(vRP.z, vRP.x); float F5 = pow(1. - nv, 5.); float low = mix(.42, 1., smoothstep(.12, .62, vO.y)); vec3 L = (uAmb * (.20 + .95 * up * up) + vec3(.17, .18, .21) * max(uStudio - .3, 0.) * (.3 + .7 * up) + G * (.45 + .55 * up) * .8) * ao * low + uUnder * (1. - up) * smoothstep(.75, .1, vO.y) * 1.1 + uSunCol * sat(dot(N, uSun)) * mix(ao, 1., .5) * uShade + uKey.w * lampK * vec3(1., .96, .90) * .5 * sat(dot(N, uKey.xyz)) * ao;
  float sun = pow(sat(dot(R, uSun)), 220.) * 7. * uShade;
  if (m == 0 || m == 10 || m == 19) {                             // lacquer: the car's, in the second colour, and what stands on the roof
    float gap = 1., rim = 0.;
#ifndef RIVAL
    if (m == 0 && uMir < .5) {                                    // panel gaps, from a picture of distances: seen from the side and from above
      float al = (uLinesAt.x - vO.z) / uLinesAt.y, a = texture(uLines, vec2(al, sat(vO.y / uLinesAt.w) * .5)).r, b = texture(uLines, vec2(al, (1. + sat(abs(vO.x) / uLinesAt.w)) * .5)).r, top = smoothstep(.55, .72, abs(normalize(vN).y)), d = mix(a, b, top) * 40., w = max(fwidth(d), .3);
      if (w < 9.) { gap = smoothstep(2.3 - w * .3, 3.6 + w * .9, d); rim = smoothstep(7., 3., d) * gap; }
    }
    float ww = max(fwidth(vO.x), .001), stripe = seg(uStripe.x, uStripe.y, vO.x, ww) + seg(uStripe.z, uStripe.w, vO.x, ww); if (m == 19) stripe = 0.;
    if (m == 0 && uFitS.w > .5) {                                 // a pattern from the garage, a picture of distances like the gaps: x along the car, seen from the side and from above. uFitS: middle, height, size, on. uFitT: middle, across, size, 1 = a number that must not stand in the mirror
      float along = -vO.z, turn = uFitT.w > .5 ? sign(vO.x) : 1.; vec3 fn = normalize(cross(dFdx(vO), dFdy(vO)) + 1e-9); vec2 q = vec2((along - uFitS.x) * turn, vO.y - uFitS.y) / uFitS.z, t = vec2((along - uFitT.x) / uFitT.z, uFitT.w > .5 ? vO.x / uFitT.y : abs(vO.x) / uFitT.y - .6);
      float a = texture(uLivery, vec2(q.x / 4.8 + .5, clamp(.5 - q.y / 1.2, .004, .996) * .5)).r, b = texture(uLivery, vec2(t.x / 4.8 + .5, .5 + clamp(.5 - t.y / 1.2, .004, .996) * .5)).r, d = mix(a, b, smoothstep(.55, .72, abs(fn.y))), w = clamp(fwidth(d) * .8, .008, .3);
      stripe = max(stripe, smoothstep(.5 - w, .5 + w, d) * (1. - smoothstep(.78, .90, abs(fn.z))));
    }
    if (m == 0 && uSpots[0].w > 0.) {                             // big soft-edged patches of the second colour, as on a koi: balls that melt into each other (place, size)
      float q = (texture(uNoise, vO.xz * .42 + vO.y * .3).r - .5) * .42; for (int i = 0; i < 6; i++) { vec3 e = (vO - uSpots[i].xyz) / max(uSpots[i].w, .01); q += exp(-dot(e, e)); } float w = max(fwidth(q) * .9, .020); stripe = max(stripe, smoothstep(.46 - w, .46 + w, q));
    }
    if (m == 10) stripe = 1.; paint = mix(paint, uPaint2, stripe); edgeTone = mix(edgeTone, uPaint2 * .3, stripe);
#endif
    vec2 rn = texture(uNoise, vO.xz * 2.3 + vO.y).ba - .5, bn = texture(uNoise, vO.xz * 5.1 + vO.y * 3.).rg; float bead = smoothstep(.70, .78, bn.r + bn.g * .25) * uWetCar;
    vec3 Nc = normalize(N + vec3(rn.x, 0., rn.y) * (.003 + .05 * bead) * smoothstep(.15, .7, N.y)), Rc = reflect(-V, Nc), e = env(Rc); float F = .045 + .955 * F5, spark = 1. + .22 * uFlake * (texture(uNoise, vO.xz * 9. + vO.yy * 7.).r - .5) * smoothstep(9., 2., length(uCam - vP));
    vec3 body = mix(paint, edgeTone, pow(1. - nv, 1.8) * mix(.55, 1., uMetal)), soft = groundAt(vRP.z + R.z * -4., vRP.x + dot(R, vRF[0]) * 7.) * .55 + skyBase(vec3(R.x, abs(R.y), R.z)) * .75 + uSunCol * (.10 + .55 * pow(sat(dot(R, uSun)), 9.)) * uShade;
    soft = mix(soft, dot(soft, vec3(.3, .5, .2)) * vec3(1.18, .92, .72), .6 * uDawn);                  // the metal layer below the lacquer sees a blurred street
    c = body * (L * mix(.95, .55, uMetal) + soft * (.35 + .65 * ao) * mix(.45, .95, uMetal) * spark) * (1. - .34 * uDawn);                                          // solid lacquer is lit like chalk under glass, metallic mirrors softly from within
    c += e * body * uFlake * smoothstep(.80, .96, texture(uNoise, vO.xz * 27. + vO.yy * 19.).g) * smoothstep(5., 1.6, length(uCam - vP)) * .9;                                   // single flakes catch a light, close by
    c += e * (F * 1.7 + .20 * body) * mix(.35, 1., ao) + uSunCol * sun * .35; c *= mix(uLine, 1., gap); c += rim * e * .05; c += body * vec3(1., .10, .06) * brake * .10 * smoothstep(1.2, 2.2, vO.z);
  } else if (m == 1 || m == 3 || m == 16 || m == 11 || m == 12 || m == 8) {                            // carbon, satin, black gloss, mesh, holes, cabin
    vec3 a = m == 1 ? vec3(.020, .021, .025) : m == 11 ? vec3(.018) : m == 8 ? uCabin : m == 12 ? vec3(.002) : vec3(.012); float gl = m == 1 ? .55 : m == 16 ? 1.25 : m == 3 ? .35 : m == 11 ? .15 : 0., F = .05 + .95 * F5;
    if (m == 1) { vec2 w = floor(vO.xz * 190. + vO.y * 190.); a *= .75 + .6 * step(.5, fract((w.x + w.y) * .5)) * smoothstep(7., 2.5, length(uCam - vP)); }
    if (m == 11) { vec2 h = fract(vO.xy * vec2(58., 58.) + vec2(floor(vO.y * 58.) * .5, 0.)) - .5; a *= 1. - .8 * smoothstep(.30, .22, length(h)); g += vec3(1., .05, .03) * brake * .05; }
    c = a * L * 1.2 + env(R) * F * gl * (.30 + .70 * ao) + uSunCol * sun * gl * .3; if (m == 8) {                                                    // the cabin: at night the lit dashboard throws a warm light on the seats, the street a cool one from above
      vec3 q = vec3(clamp(vO.x, -uDash.z, uDash.z), uDash.x, -uDash.y) - vO, flat3 = normalize(cross(dFdx(vO), dFdy(vO)) + 1e-9); float far = dot(q, q);
      c = a * (uAmb + G * .4) * .8 * ao + (a + .055) * ((vec3(1., .50, .20) * 3.4 * exp(-far * 2.6) * (.18 + .82 * sat(dot(flat3, q / sqrt(far + .002)))) + vec3(.34, .42, .60) * .55 * (.25 + .75 * sat(flat3.y))) * mix(.35, 1., ao) * (1. - .9 * uDawn));
    }
    if (m == 12) c = vec3(.0015, .002, .003) + vec3(1.6, .38, .06) * (uHeat * .35 + nitro * 1.2) * pow(sat(vK.x), 2.);
  } else if (m == 2) {                                                                                 // rubber
    float gr = smoothstep(.08, .05, abs(fract(length(vO.yz) * 70.) - .5)), tread = step(.62, abs(normalize(vN).x)) > .5 ? 1. : .55 + .45 * step(.16, fract(atan(vO.y, vO.z) * 9. + abs(vO.x) * 9.)) * step(.05, abs(fract(vO.x * 14.) - .5));
    c = vec3(.012, .0125, .014) * L * (1.3 - .3 * gr) * tread + (uAmb * .5 + G * .2) * (.006 + .05 * F5) * ao;
  } else if (m == 4 || m == 14 || m == 13 || m == 17) {                                                // bright metals: mirror, wheels, hot steel, trim
    vec3 k = m == 4 ? vec3(.9, .92, .95) : m == 13 ? vec3(.62, .47, .40) : m == 17 ? uTrim : mix(vec3(.36, .375, .40), uTrim, uSteel); float thin = sat(length(fwidth(N)) * 1.6 - .25); c = k * (mix(env(R), G * .35 + uAmb * 1.6 + uSunCol * .12, thin) * 1.15 + L * .30 + uSunCol * sun * .4 * (1. - thin)) * mix(.25, 1., ao);          // a trim thinner than a pixel must not sparkle
    if (m == 13) g += vec3(2.4, .5, .08) * (uHeat * .18 + nitro * .5);
  } else if (m == 5) { c = env(R) * (.07 + .93 * F5) * 2.0 + uSunCol * sun + vec3(.004, .005, .008) + g; o = vec4(haze(c, vec3(0.), vP), sat(uGlass + F5 * .3)); return; }                     // glass
  else if (m == 6) {
#ifdef RIVAL
    c = vec3(.01) + env(R) * (.05 + F5); g = vec3(.85, .95, 1.15) * 9. * noseSign(vK, id) * lamp;
#else
    float r = vK.x, lens = vK.y > .5 ? .10 + 1.05 * smoothstep(.13, .05, abs(r - .74)) + 1.5 * smoothstep(.36, .10, r) : 1., on = vK.y > .5 ? smoothstep(0., .5, lamp) : smoothstep(0., .25, lamp * 1.3 - (1. - sat((abs(vO.x) - .45) * 2.2)));
    g += vec3(.86, .95, 1.12) * 13. * lens * on; c = vec3(.02) + env(R) * (.05 + F5) * step(.5, vK.y);
#endif
  } else if (m == 7) {
#ifdef RIVAL
    c = vec3(.008) + env(R) * (.04 + F5 * .8); g = (id == 1 ? vec3(1., .16, .05) : id == 2 ? vec3(1., .03, .16) : vec3(1., .04, .025)) * tailSign(vK, id) * (4.6 + 9. * brake);
#else
    float ring = vK.y < -.5 ? .06 + smoothstep(.16, .05, abs(vK.x - .74)) + (.2 + brake) * smoothstep(.34, .12, vK.x) : 1.;
    g += vK.y > .5 ? vec3(1., .03, .02) * 8. * step(.5, fract(uTime * 2.2)) * sat(lamp) : vec3(1., .045, .025) * (4.4 + 10. * brake) * ring * smoothstep(.0, .3, lamp - abs(vO.x) * .3); c = vec3(.01) + env(R) * (.03 + F5 * .6);
#endif
  } else if (m == 9) { float r = length(vO.yz); vec3 k = vec3(.42, .40, .39); c = k * (env(R) * .8 + L * .3) * (.8 + .2 * sin(r * 900.)) * ao; g += vec3(3.4, .62, .07) * uHot * smoothstep(.09, .22, r) * (.75 + .25 * sin(atan(vO.y, vO.z) * 14.)); }       // brake disc
#ifdef RIVAL
  else if (m == 15) { float f = fract(uTime * .9), on = id == 3 && vO.y > 1.05 && vO.y < 1.45 ? .10 + 2.2 * (step(f, .10) + step(abs(f - .24), .05)) : 1.; if (lamp > 1.01) on = 1. + (lamp - 1.) * .7; c = vec3(.01); g = (tone * .94 + .06) * 3.4 * on; }       // a light in the rival's own colour. The lamp on the nervous one's roof flashes twice, then waits
#else
  else if (m == 15) g += vec3(1.7, .55, .12) * .9;
#endif
#ifndef RIVAL
  else if (m == 21 || m == 22) {                                                                       // paper or silk in the first or second colour, with a light behind it that grows with the speed (uShine)
    float tip = sat(vK.x * .5 + .5); vec3 t = m == 21 ? uPaint : uPaint2; t = mix(t * mix(1., .55, sat(-vK.x)), sqrt(t) * vec3(1., .90, .70), tip * tip * .72); float fibre = texture(uNoise, vO.zy * vec2(1.3, 5.) + vO.x * 1.7).r, body_ = pow(nv, .55), h = uShine * (.35 + .65 * body_) * (.55 + .9 * tip) * (.72 + .56 * fibre) * (.35 + .65 * ao);
    c = t * (L * .75 + uAmb * .3) * (.8 + .4 * fibre) + env(R) * F5 * .10; g += mix(t, sqrt(t) * vec3(1., .86, .62), sat(h * .16) * body_) * vec3(1.20, .84, .52) * h + vec3(1., .035, .02) * brake * 7. * smoothstep(.84, .98, tip);                              // the loose hem of a tail is a brake light too
  }
  else if (m == 23) { float q = fract(vK.x * .5 + .5 - uTime * .85), on = .10 + smoothstep(0., .07, q) * smoothstep(.62, .40, q); g += vec3(1.75, .92, .36) * on * 5.5 * sat(lamp); c = vec3(.10, .07, .04) * L + env(R) * (.04 + F5) * .5; }                                  // a bulb of a running light, first free number: its place in the ring
  else if (m == 24) {                                                                                  // a heart of red glass with a fire in it that beats (uShine)
    float deep = pow(nv, .75), n = texture(uNoise, vO.xy * vec2(1.5, .9) + vO.z * .8).r, n2 = texture(uNoise, vO.zy * vec2(2.7, 1.9) - uTime * .035).g, vein = smoothstep(.085, .0, abs(n - .5)) + .6 * smoothstep(.06, .0, abs(n2 - .52)), h = uShine * (.35 + .65 * ao);
    c = vec3(.34, .008, .014) * (L * .8 + uAmb * .25) + env(R) * (.05 + .95 * F5) * 1.15 + uSunCol * sun * .4; g += (mix(vec3(.42, .003, .012), vec3(1., .060, .030), deep * (.30 + .9 * n2)) * (.14 + .86 * deep) + vec3(1., .22, .07) * vein * .26 * deep) * h;
  }
  else if (m == 25) {                                                                                  // the wing of a beetle: thin as paper, veined like a leaf, its colour turns with the angle; it shines with uShine. Free numbers: along the wing, across it
    float s = vK.x * .5 + .5, q = vK.y * .5 + .5, cell = min(abs(fract(s * 13. + q * 1.6) - .5), abs(fract(q * 5. - s * 1.2) - .5)), net = smoothstep(.10, .03, cell), edge = smoothstep(.12, .0, min(q, 1. - q)); vec3 hue = .5 + .5 * cos(6.2832 * (vec3(.02, .34, .62) + .75 * nv + .42 * s + .16 * q)), t = mix(vec3(.08, .80, .66), hue, .55);
    c = t * L * .35 + env(R) * (.06 + .94 * F5) * (.6 + .8 * t); g += (t * (.30 + .85 * net + .8 * edge) * (.45 + .75 * s) + vec3(1., .72, .30) * net * .18) * uShine;
  }
  else if (m == 20) { vec2 q = floor((vK * .5 + .5) * vec2(6., 4.)); c = mix(vec3(.016, .017, .02), vec3(.78, .77, .72), mod(q.x + q.y, 2.)) * (L * .9 + uSunCol * .12) + env(R) * .02; }                              // the cloth of the flag
  else if (m == 18) {                                                                                  // number plate: a symbol and four marks of no script, from the sign sheet, with its own little lamp
    vec2 q = vK * .5 + .5, uv = vec2(mod(uPlate, 2.) * .25, .5 + floor(uPlate * .5) * .125) + vec2(.008 + q.x * .234, .010 + (1. - q.y) * .105); vec3 t = texture(uSigns, uv).rgb; float ink = smoothstep(.22, .55, max(t.r, t.g)); c = mix(uPlateBack, uPlateInk, ink) * (L * .8 + vec3(1., .92, .8) * .55 * uLamp * (1. - .7 * uDawn)) + env(R) * (.02 + F5);
  }
#endif
#ifndef MIRROR
  // what the road has left on the car (coat.js). uFilm: water, dust, snow, how far the drops have run. x right, y up, z back
  // Never more than about a third of the paint, and always at the same places: along the sills, behind the wheels, on the edges of roof and bonnet. The sides, the tail and every flat panel keep their colour, so that one knows one's own car at a glance (show/coat.mjs measures it)
  if (uFilm.x + uFilm.y + uFilm.z > .01 && (m < 4 || m == 10 || m == 16 || m == 19)) {
    vec3 fn = normalize(vN); float na = texture(uNoise, vec2(vO.z * .31, vO.y * 1.7 + vO.x * 1.1)).r, nb = texture(uNoise, vO.xz * 1.35 + vO.y * 1.9).g, nc = texture(uNoise, vO.zy * vec2(1.6, 2.9) + vO.x).b;
    float sill = smoothstep(.40, .13, vO.y), wheel = max(exp(-pow((vO.z + .72) * 2.6, 2.)), exp(-pow((vO.z - 1.98) * 2.6, 2.))) * smoothstep(.66, .24, vO.y), rim = smoothstep(.50, .66, fn.y) * smoothstep(.95, .83, fn.y) * smoothstep(.45, .62, vO.y);
    if (uFilm.y > .01) { float k = smoothstep(.40, .78, uFilm.y * (max(smoothstep(.56, .14, vO.y), wheel) * .98 + rim * .18) * (.66 + .76 * na)); c = mix(c, uSoil * (L * 1.05 + uAmb * .18) * (.80 + .40 * nb), k * .80); }                                                              // dust and mud: from below
    if (uFilm.z > .01 && m != 2) { float k = smoothstep(.52, .70, uFilm.z * max(rim * .98, max(sill * .80, wheel * .92)) * (.52 + .96 * mix(nb, nc, .5))); c = mix(c, vec3(.74, .81, .93) * (L * 1.05 + uAmb * .45 + uSunCol * .06) * (.86 + .28 * na), k * .95); }                             // snow: on the edges, on the sills, thrown up behind the wheels
    if (uFilm.x > .01 && m != 2) { vec2 q = vec2(vO.y * 2.9 + vO.x * 2.6, vO.z * .30 - uFilm.w * .55); float r = texture(uNoise, q).b, r2_ = texture(uNoise, q * vec2(2.3, 1.7) + .4).a, k = (smoothstep(.58, .64, r) * smoothstep(.72, .66, r) + .7 * smoothstep(.62, .68, r2_)) * uFilm.x * smoothstep(9., 5., length(uCam - vP)); vec3 e2 = skyBase(vec3(R.x, abs(R.y), R.z)); c = c * (1. - .10 * k) + (e2 * .13 + G * .12 + uSunCol * .04 + vec3(.012)) * k; }        // drops that run back in the wind
  }
#endif
  c = haze(c, g, vP); OUT(c) if (uMir < .5) o.a = uKeep;          // the picture's alpha tells the speed blur to leave this car alone
}`;
// at speed the spokes melt into a disc
export const SPIN_VS = /* glsl */`uniform vec3 uCarAt, uCarRoad; uniform mat4 uSpinAt[4]; out vec3 vP, vN; out vec2 vQ; void main() { mat4 m = uSpinAt[gl_InstanceID]; vQ = position.yz; vP = (m * vec4(position, 1.)).xyz; vN = normalize(mat3(m) * vec3(1., 0., 0.)); gl_Position = lay(vP, uCarAt.y - uCarRoad.y); }`;
export const SPIN_FS = /* glsl */`
in vec3 vP, vN; in vec2 vQ; uniform float uSpin, uHot, uSteel; uniform vec3 uCarRoad, uTrim; uniform vec4 uSwirl; ${CUT}
void main() {                                                    // uSwirl: the colour of the turning wheel, if it is not that of the metal
  float r = length(vQ); if (r > 1.) discard; vec3 V = normalize(uCam - vP), N = normalize(vN + 1e-5); if (dot(N, V) < 0.) N = -N; float a = atan(vQ.y, vQ.x), st = .5 + .5 * sin(a * 2. + 1.); vec3 G = groundAt(uCarRoad.z, uCarRoad.x);
  vec3 c = mix(mix(vec3(.10, .105, .115), uTrim * .3, uSteel), uSwirl.rgb, uSwirl.a) * (uAmb * .8 + G * .7) * (.6 + .9 * st * smoothstep(.2, .9, r)) + vec3(2.4, .42, .05) * uHot * smoothstep(.95, .55, r) * smoothstep(.2, .4, r) * .5; o = vec4(haze(c, vec3(0.), vP), uSpin * mix(.94, .66, smoothstep(.25, .9, r)) * smoothstep(1., .985, r));
}`;
// the ghost: a car made of light, only its edges and a few running lines
export const GHOST_VS = /* glsl */`out vec3 vP, vN, vO; void main() { vO = position; vP = (modelMatrix * vec4(position, 1.)).xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); vH = 1.; }`;
export const GHOST_FS = /* glsl */`in vec3 vP, vN, vO; uniform float uK; uniform vec3 uTint; ${CUT}
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; float nv = abs(dot(normalize(vN), V)), rim = pow(1. - nv, 2.2), run = smoothstep(.75, 1., sin(vO.z * 9. + uTime * 7.) * .5 + .5) * .35, scan = .75 + .25 * step(.5, fract(vO.y * 26.));
  vec3 c = uTint * (.05 + rim * 1.25 + run * (.25 + rim)) * scan; o = vec4(c * uK * exp(-D * .004), uK * (.22 * nv + .10));
}`;

/* ------------------------------------------------------------------ the sky dome */
export const SKY_VS = /* glsl */`out vec3 vD; void main() { vD = position; vec3 p = position; if (uMir > .5) p.y = -p.y; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.); if (uMir > .5) c.y = -c.y; gl_Position = c.xyww; gl_Position.z = c.w * .99999; }`;
/** more: GLSL of a road file: vec3 skyMore(vec3 d, vec3 c, float cover), c = sky so far, cover = clouds there. For northern lights, a rainbow, distant lightning. */
export const skyFS = (more) => /* glsl */`
${more || ''}
in vec3 vD; out vec4 o;
float stars(vec3 d) {
  float s = 0.; for (int k = 0; k < 2; k++) { float z = k == 0 ? 88. : 170.; vec3 q = d * z, c = floor(q), f = fract(q) - .5; float h = h31(c + float(k) * 71.); vec3 j = (vec3(fract(h * 57.), fract(h * 131.), fract(h * 251.)) - .5) * .5; float r = length(f - j), w = max(fwidth(q.x) + fwidth(q.y), .10);
    s += step(.962, h) * smoothstep(w * 1.2, 0., r) * (.3 + 2.2 * pow(fract(h * 877.), 5.)) * (.75 + .25 * sin(uTime * (1.5 + 3. * fract(h * 97.)) + h * 900.)); } return s;
}
void main() {
  vec3 d = normalize(vD); d.y = max(d.y, 0.); vec3 c = skyBase(d); vec4 k = cloudAt(d); float m = max(dot(d, uSun), 0.), low = exp(-d.y * 5.), az = atan(d.x, -d.z), lit = k.r * k.r * 2.;
  if (uStars > .01 && d.y > .02) c += stars(d) * uStars * smoothstep(.03, .3, d.y) * vec3(.75, .86, 1.15);
  c += uSunCol * 1.5 * smoothstep(.99908, .99930, m) * (.72 + .28 * smoothstep(.99908, .99990, m));                                   // a big low sun
  if (uMoon.w > .01) {                                            // a big hazy moon with its grey seas
    vec3 mx = normalize(cross(uMoon.xyz, vec3(0., 1., 0.))), my = cross(mx, uMoon.xyz); vec2 q = vec2(dot(d, mx), dot(d, my)) / .046; float r = length(q), e = fwidth(r) * 1.2 + .01;
    if (dot(d, uMoon.xyz) > 0. && r < 1.1) { float sea = texture(uNoise, q * .11 + .37).r * .7 + texture(uNoise, q * .29 + .1).r * .3; vec3 face = vec3(1.02, 1.06, 1.12) * mix(.62, 1.15, smoothstep(.38, .60, sea)) * (1. - .28 * r * r); c = mix(c, face * 2.1 * min(uMoon.w, 1.), smoothstep(1. + e, 1. - e, r)); }
  }
  float mo = max(dot(d, uMoon.xyz), 0.), mo8 = pow(mo, 14.); vec3 town = mix(vec3(.42, .86, 1.1), vec3(1.16, .60, 1.0), .5 + .5 * sin(az * 2. + 1.2));
  vec3 cl = uCloudLit * lit * (1. + .8 * mo8 * uMoon.w) + vec3(.62, .70, 1.) * uBolt * (.15 + k.g * k.g * 1.4) * (.4 + .6 * smoothstep(-.6, .9, sin(az * 2. + uBolt * 3.))) + uCloudAmb * mix(vec3(1.), town, uStars) * (.03 + pow(k.g, 1.7) * (.9 + 1.5 * low)) + skyBase(d) * .10;
  c = mix(c, cl, k.b * smoothstep(-.005, .05, d.y) * mix(.96, .90 + .1 * k.b, uStars));
  ${more ? 'c = skyMore(d, c, k.b);' : ''}
  vec3 h = hazeCol(vec3(d.x, 0., d.z), uCam + d * 900.); float f = exp(-d.y * mix(15., 11., uHaze.z)) * mix(.90, .45, uHaze.z) * (1. - .85 * step(.01, uTun)); c = mix(c, h, f) * (1. + .7 * uTun); o = vec4(sane(c), uMir > .5 ? 2e3 : 1.);
}`;

/* ------------------------------------------------------------------ light in the air, spray, sparks, rain, birds, marks */
export const HALO_VS = /* glsl */`in vec4 iA, iB, iC, iD; out vec2 vQ; out vec3 vC; void main() { vec3 p = iA.xyz; if (uMir > .5) p.y = 2. * iB.w - p.y; vec4 v = viewMatrix * vec4(p, 1.); float D = length(v.xyz); vQ = position.xy; vC = iC.rgb * smoothstep(1.5, 9., D) * exp(-D * .0045) * smoothstep(iC.a * .8, iC.a * .8 + .12, uWake) * (1. - .6 * uDawn); v.xy += position.xy * iB.x; v.xyz *= 1. - .5 / max(D, 1.); gl_Position = projectionMatrix * v; if (uMir > .5) gl_Position.y = -gl_Position.y; vH = 1.; }`;
export const HALO_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * k * k * (.35 + .65 * k * k), 0.); }';
export const PUFF_VS = /* glsl */`in vec4 iA, iB, iC; out vec2 vQ, vS; out vec4 vC; out float vY; void main() { vec3 p = iA.xyz; vec4 v = viewMatrix * vec4(p, 1.); float D = -v.z, c = cos(iC.x), s = sin(iC.x); vec2 q = mat2(c, s, -s, c) * position.xy * iA.w; v.xy += q; vec3 w = p + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * q.y; vY = (w.y - iC.y) / max(iA.w * .5, .1); vQ = position.xy; vS = iC.zw; vC = iB; vC.a *= smoothstep(1.2, 5.6, D); gl_Position = projectionMatrix * v; vH = 1.; }`;
export const PUFF_FS = 'in vec2 vQ, vS; in vec4 vC; in float vY; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; vec4 n = texture(uNoise, vQ * .16 + vS); float a = (1. - r) * (1. - r) * smoothstep(.22, .72, n.r + (1. - r) * .35) * 1.6 * vC.a * smoothstep(.0, 1., vY); vec3 c = vC.rgb * (.7 + .6 * n.r); o = vec4(c * a, a); }';
// stretched light. kind 0 sparks, 1 flames, 2 lines of air and spray, 3 a round flash
export const RAY_VS = /* glsl */`in vec4 iA, iB, iC; out vec2 vQ; out vec4 vC; flat out float vW; void main() { vec3 a = iA.xyz, t = iB.xyz; vec3 e = normalize(uCam - a), d = normalize(t + 1e-5), sd = normalize(cross(d, e)); float D = length(uCam - a), w = iB.w > 2.5 ? iA.w : max(iA.w * mix(.14, 1., smoothstep(1.5, 8., D)), D * .0011); vec3 p = a + t * (position.y * .5 + .5) + sd * position.x * w; vQ = position.xy; vC = iC; vC.rgb *= min(1., iA.w / w + .25) * (iB.w < .5 ? smoothstep(1.2, 3.6, D) : 1.); vW = iB.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); vH = 1.; }`;
export const RAY_FS = /* glsl */`in vec2 vQ; in vec4 vC; flat in float vW; out vec4 o; void main() {
  float x = abs(vQ.x), y = vQ.y * .5 + .5; if (vW < .5) { float hd = smoothstep(1., .0, length(vec2(x, max(y - .72, 0.) / .28))); o = vec4(vC.rgb * hd * hd * smoothstep(0., .5, y), 0.); return; } if (vW > 2.5) { float r = length(vQ), k = max(1. - r, 0.), ln = max(1. - abs(vQ.x), 0.), up = max(1. - abs(vQ.y), 0.); o = vec4(vC.rgb * (k * k * k * .75 + smoothstep(.16, .0, r) * 1.6 + exp(-abs(vQ.y) * 26.) * ln * ln * .8 + exp(-abs(vQ.x) * 34.) * up * up * .35), 0.); return; } if (vW > 1.5) { o = vec4(vC.rgb * (1. - x * x) * smoothstep(0., .3, y) * smoothstep(1., .6, y), 0.); return; }
  float t = y, n = texture(uNoise, vec2(vQ.x * .10 + vC.a, t * .22 - uTime * 2.6 + vC.a * 3.)).r, w = mix(.42, 1., smoothstep(0., .22, t)) * (1. - t * .82), r = x / max(w, .02) + (n - .5) * 1.1 * t, k = smoothstep(1., .2, r) * smoothstep(1., .5, t + (n - .5) * .5);
  vec3 c = mix(vec3(.16, .36, 1.6), mix(vec3(2.6, 1.0, .22), vec3(1.6, .3, .08), t), smoothstep(.12, .62, t)); c += vec3(2.2, 2.6, 3.4) * smoothstep(.55, .0, r) * smoothstep(.5, .0, t); c *= 1. + .5 * (.5 + .5 * cos(t * 26.)) * smoothstep(.6, .1, t); o = vec4(c * k * vC.rgb, 0.);
}`;
export const RAIN_VS = /* glsl */`in vec4 iA; uniform vec3 uRun, uVel, uLit, uAhead; uniform float uK; uniform vec4 uDrop; out vec2 vQ; out vec3 vC; void main() { vec3 box = vec3(22., 12., 22.), p = (fract(iA.xyz - uRun / box) - .5) * box; p += uAhead * 6.; float D = length(p); vec3 a = uCam + p, d = uVel * .0085 * uDrop.y * (.6 + .6 * iA.w), e = normalize(-p), sd = normalize(cross(d, e)); float w = (.0022 + D * .00062) * uDrop.z; if (uDrop.w > .5) d = normalize(d) * w * (1. + length(uVel) * .03); vec3 q = a + d * position.y + sd * position.x * w; vQ = position.xy; float ah = max(dot(normalize(p), uAhead), 0.); vC = (uLit * (.5 + iA.w) + uAmb * .3 + vec3(.25, .3, .36) * smoothstep(.55, 1., ah)) * uK * smoothstep(1.6, 4.0, D) * smoothstep(12., 6., D) * step(iA.w, uK); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); vH = 1.; }`;
export const RAIN_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; uniform vec4 uDrop; uniform vec3 uDropTint; void main() { float k = uDrop.w > .5 ? smoothstep(1., .1, length(vQ)) : (1. - abs(vQ.x)) * (1. - vQ.y * vQ.y); o = vec4(vC * uDropTint * k * .5, 0.); }';
// tyre marks darken the road and, fresh from a slide, glow (aG: light and when it was made). Drawn as light + road * alpha
export const MARK_VS = 'in vec2 aM; in vec4 aG; out vec2 vM; out vec3 vG; out float vD; void main() { vM = aM; float age = uTime - aG.a; vG = aG.rgb * step(0., age) * (exp(-max(age, 0.) * 13.) + .08 * exp(-max(age, 0.) * 2.2)); vD = length(position - uCam); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_Position.z -= .0004 * gl_Position.w; vH = 1.; }';
export const MARK_FS = 'in vec2 vM; in vec3 vG; in float vD; out vec4 o; void main() { float e = 1. - pow(abs(vM.y), 6.), n = texture(uNoise, vec2(vM.y * .2, vD * .35)).r; float y = abs(vM.y), rib = smoothstep(.92, .74, y) * smoothstep(.42, .66, y); o = vec4(vG * rib * (.10 + 1.0 * smoothstep(.34, .72, n)) * smoothstep(.5, 3., vD), 1. - vM.x * e * smoothstep(90., 40., vD)); }';
// search lights: iA from where and how long, iB direction and width
export const CONE_VS = /* glsl */`in vec4 iA, iB; out vec3 vN, vP; out float vL; void main() { vec3 d = normalize(iB.xyz), sx = normalize(cross(d, vec3(.01, .02, 1.))), sz = cross(sx, d), p = position; float L = iA.w; vL = -p.y; vec3 w = iA.xyz + d * (-p.y) * L + (sx * p.x + sz * p.z) * iB.w; vN = normalize(sx * normal.x + sz * normal.z); vP = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); vH = 1.; }`;
export const CONE_FS = 'in vec3 vN, vP; in float vL; out vec4 o; void main() { vec3 V = uCam - vP; float D = length(V), k = abs(dot(normalize(vN), V / D)); o = vec4(vec3(.62, .82, 1.) * k * k * .42 * pow(max(1. - vL, 0.), 1.3) * exp(-D * .004) * smoothstep(3., 14., D) * (1. - uDawn), 0.); }';
// sea birds: three quads, the wings beat in the shader. iA place and heading, iB size, phase
export const BIRD_VS = /* glsl */`in vec4 iA; in vec2 iB; out float vS; out vec3 vP; void main() { vec3 p = position; float beat = sin(uTime * 7. + iB.y * 40.) * smoothstep(-.2, .5, sin(uTime * .7 + iB.y * 17.)); p.y += abs(p.x) * (.28 + .62 * beat) - p.x * p.x * .22; vS = abs(p.x); p *= iB.x; float c = cos(iA.w), s = sin(iA.w); vP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; gl_Position = lay(vP, 0.); }`;
export const BIRD_FS = `in float vS; in vec3 vP; ${CUT} void main() { CUT vec3 c = haze(mix(vec3(.10, .09, .12), vec3(.03), smoothstep(.75, 1., vS)) * (uAmb + uSunCol * .12), uSunCol * .03 * smoothstep(.2, .9, vS), vP); OUT(c) }`;
