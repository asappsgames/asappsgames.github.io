// GLSL of Launch site. It stands behind the chunks AIR and LAY of ../../shaders.js and uses their sky, haze and street light.
// SITE holds what is new here: the fire of the rocket is a lamp that flies.
//   engine()   its light on a surface      shade()   what stands beside the road throws shadows in it, counted along the road, so they run while it climbs
// Blocks stand on one line in places: comments there only at the end of a line.
import { AT, CUT } from './shape.js';
import { glf } from '../../util.js';

export const POSTS = { step: 14, out: 0.75, tall: 1.15, masts: 56, mastOut: 1.6, mastTall: 9.5 };      // the posts of the railing and the lamp masts on the last stretch: plan.js puts them there, shade() knows them
export const SITE = /* glsl */`
uniform vec4 uEng, uEngRoad; uniform float uCount, uSea, uBeat, uBand, uCheer, uWakeUp; uniform vec3 uRise;
// uEng: place of the fire, strength. uEngRoad: the same counted along the road (metre, metres to the right, metres above it), how strong its shadows are. uCount: seconds of the countdown. uSea: 0 salt flats, 1 the sea. uRise: towards the real sun
const vec3 FIRE = vec3(1., .60, .27);
vec3 engine(vec3 p, vec3 N, float wrap) { if (uEng.w < .002) return vec3(0.); vec3 r = uEng.xyz - p; float d2 = dot(r, r); return FIRE * uEng.w * sat((dot(N, r / sqrt(d2)) + wrap) / (1. + wrap)) * 15. / (1. + d2 / 30000.); }
float row(vec2 p, float lat, float every, float tall, float w) { // a row of posts: how much of the light they take away at p
  vec3 L = uEngRoad.xyz; float t = (lat - L.y) / (p.y - L.y); if (t <= 0. || t >= 1.) return 0.; float h = L.z * (1. - t), s = mix(L.x, p.x, t), b = w + 1.6 * (1. - t), d = abs(fract(s / every + .5) - .5) * every; return smoothstep(b, b * .35, d) * min(1., w * 1.6 / b) * smoothstep(tall * 1.12, tall * .90, h);
}
float bar(vec2 p, float lat, float high, float w) { vec3 L = uEngRoad.xyz; float t = (lat - L.y) / (p.y - L.y); if (t <= 0. || t >= 1.) return 0.; float h = L.z * (1. - t), b = w + .5 * (1. - t); return smoothstep(b, b * .3, abs(h - high)) * min(1., w * 1.5 / b); }
float shade(vec2 p, float hw) {
  if (uEngRoad.w < .01) return 1.; float k = 0.; for (int i = 0; i < 2; i++) { float sd = i == 0 ? -1. : 1.; k = max(k, max(row(p, sd * (hw + ${glf(POSTS.out)}), ${glf(POSTS.step)}, ${glf(POSTS.tall)}, .16), bar(p, sd * (hw + ${glf(POSTS.out)}), .98, .09))); k = max(k, row(p, sd * (hw + ${glf(POSTS.mastOut)}), ${glf(POSTS.masts)}, ${glf(POSTS.mastTall)}, .26)); } return 1. - k * uEngRoad.w;
}
float hash1(float p) { return fract(sin(p * 91.7) * 437.5); }
// digits of seven lights. q: 0..1 in the cell, d: which digit
float digit(vec2 q, float d) {
  int n = int(d + .5), on = n == 0 ? 119 : n == 1 ? 36 : n == 2 ? 93 : n == 3 ? 109 : n == 4 ? 46 : n == 5 ? 107 : n == 6 ? 123 : n == 7 ? 37 : n == 8 ? 127 : 111; float k = 0.; vec2 p = (q - .5) * vec2(1.25, 2.1); p.x += p.y * -.10;
#define SEG(i, a, b) { vec2 e = abs(p - a) - b; float d_ = max(e.x + e.y * .0, e.y); d_ = max(e.x, e.y); k = max(k, smoothstep(.02, -.02, d_) * float((on >> i) & 1)); }
  SEG(0, vec2(0., .88), vec2(.36, .09)) SEG(1, vec2(-.46, .45), vec2(.09, .36)) SEG(2, vec2(.46, .45), vec2(.09, .36)) SEG(3, vec2(0., 0.), vec2(.36, .09)) SEG(4, vec2(-.46, -.45), vec2(.09, .36)) SEG(5, vec2(.46, -.45), vec2(.09, .36)) SEG(6, vec2(0., -.88), vec2(.36, .09)) return k;
}
`;

/* ------------------------------------------------------------------ materials of the models, from 50 on (models.py). vC of a rocket is the light of the lamps that stand round it */
export const PROP = SITE + /* glsl */`
void propMore(int m, vec2 k, vec2 f, vec3 V, vec3 N, float D, float seed, float wake, float nz, inout vec3 alb, inout vec3 g, inout float gloss) {
  vec4 n = texture(uNoise, f * .11 + seed); float day = uDawn; vec3 lit = vec3(0.);
  if (m == 50 || m == 51 || m == 57 || m == 53 || m == 52) {
    lit = vC * (.30 + .70 * sat(.55 - N.y * .6 + .3 * dot(N, vec3(.6, 0., .8)))) * (1. - .75 * day); gloss = 1.4; float z = (k.y * .5 + .5) * 96., line = smoothstep(.10, .0, abs(fract(z / 7.3) - .5) * 7.3 - .02);
    if (m == 50) {                                                                                     // the skin of the rocket: white, a belt of squares, orange bands, on its head a sun that rises
      alb = vec3(.80, .80, .77) * (.90 + .14 * n.r); float a = k.x * 8.; alb = mix(alb, vec3(.03, .035, .05), step(63., z) * step(z, 71.) * step(.5, fract((floor(a) + floor((z - 63.) / 2.)) * .5))); alb = mix(alb, vec3(.86, .17, .025), max(step(58.4, z) * step(z, 60.6), step(3., z) * step(z, 7.)));
      vec2 e = vec2((abs(k.x) - .5) * 14.1, z - 76.6); float r = length(e), an = atan(e.y, e.x); float sun = step(0., e.y) * max(smoothstep(1.75, 1.65, r), step(2.0, r) * smoothstep(3.7, 3.6, r) * step(.52, fract(an * 11. / 6.2832 * 2. + .25))); alb = mix(alb, vec3(.95, .30, .03), sun); alb = mix(alb, vec3(.95, .30, .03), smoothstep(.16, .10, abs(e.y + .35)) * step(abs(e.x), 4.4));
      float ice = step(8., z) * step(z, 57.) * smoothstep(.42, .70, n.g * .6 + n.r * .4); alb = mix(alb, vec3(.90, .95, 1.), ice * .55); gloss = mix(1.4, .5, ice); alb *= 1. - .35 * line * step(z, 60.); }
    else if (m == 51) { alb = vec3(.76, .77, .77) * (.82 + .26 * n.r); float q = fract(k.y * 6.); alb = mix(alb, vec3(.86, .17, .025), step(.955, abs(k.y + .02)) + smoothstep(.02, .015, abs(q - .5)) * .9); alb *= 1. - .3 * smoothstep(.02, .0, abs(fract(k.x * 4.) - .5)); }
    else if (m == 57) { float st = texture(uNoise, vec2(f.x * .7 + seed, f.y * .05)).r; alb = mix(vec3(.030, .027, .025), vec3(.23, .21, .19), smoothstep(.35, .75, st * .6 + n.r * .4)) ; gloss = .4; }
    else if (m == 53) { alb = vec3(.78, .84, .90) * (.86 + .2 * n.r); gloss = .7; lit *= 1.1; }
    else { alb = vec3(.30, .31, .33) * (.8 + .4 * n.r); gloss = 1.; lit *= .55; }
    g += alb * lit; if (abs(seed - .37) < .001) g += alb * vec3(1., .46, .15) * uEng.w * (3.4 * exp(-z / 11.) + .8 * exp(-z / 40.)) * (1.2 - .6 * N.y);                                   // the flying rocket: its own fire lights it from below
  }
  else if (m == 54) { alb = vec3(.16, .11, .08) * (.7 + .6 * n.r); gloss = 2.2; g += vec3(5., 1.7, .35) * min(uEng.w, 1.) * step(1.5, vC.r + vC.g + vC.b) * .6; }                                                        // engine bells
  else if (m == 55) {                                                                                  // inside of the assembly hall: panels, lamps that wash up the wall, tall slits of glass
    vec2 q = f / vec2(5.5, 9.); vec2 c = abs(fract(q) - .5); float seam = max(smoothstep(.47, .49, c.x), smoothstep(.478, .492, c.y)); alb = vec3(.26, .28, .31) * (.8 + .3 * n.r) * (1. - .45 * seam); float slit = step(.80, fract(f.x / 22. + .4)) * step(.06, fract(f.y / 9.));
    float wash = .30 + .70 * exp(-abs(fract(f.y / 18. - .12) - .5) * 4.); g += alb * vec3(.95, .98, 1.05) * wash * 1.35 * wake + mix(vec3(.10, .17, .26), vec3(1.5, .95, .55), day) * slit * (.5 + .5 * n.g) * .8; gloss = .4;
  }
  else if (m == 56) {                                                                                  // outside of the hall: ribs, bands, and on the front a sun as tall as a church
    float rib = .5 + .5 * cos(f.x * 2.1); alb = vec3(.44, .46, .50) * (.86 + .14 * rib * exp(-D * .004)) * (.85 + .25 * n.r); float hh = (k.y * .5 + .5) * 126.;
    alb = mix(alb, vec3(.70, .15, .03), smoothstep(.4, .0, abs(abs(hh - 14.) - 3.) - 1.)); 
    vec2 e = vec2((abs(k.x) - .63) * 54., hh - 62.); float r = length(e), an = atan(e.y, e.x), aa = .15 + D * .002, sun = step(0., e.y) * max(smoothstep(8. + aa, 8. - aa, r), smoothstep(10. - aa, 10. + aa, r) * smoothstep(17. + aa, 17. - aa, r) * smoothstep(.02, .06, abs(fract(an * 11. / 6.2832 + .25) - .5) - .22)); float sea = 0.; for (float i = 0.; i < 3.; i++) sea = max(sea, smoothstep(.9 + aa, .9 - aa, abs(e.y + 3.4 + i * 4.6)) * step(abs(e.x), 17. - i * 4.5)); vec3 mark = mix(vec3(.90, .30, .03), vec3(.10, .24, .52), sea);
    alb = mix(alb, mark, max(sun, sea)); g += alb * vec3(1.05, .98, .86) * (.85 * exp(-hh * .020) + .30 * exp(-abs(hh - 62.) * .05)) * 1.15 * wake * (1. - .85 * day); gloss = .5;
  }
  else if (m == 58) {                                                                                  // the bowl of a great dish: white panels, a ring of light along its edge
    float r = k.x, a = k.y; float seam = max(smoothstep(.012, .004, abs(fract(r * 5.) - .5) * .2), smoothstep(.02, .005, abs(fract(a * (r > .5 ? 20. : 10.)) - .5) * .12 / max(r, .1))); alb = vec3(.74, .76, .79) * (.9 + .15 * n.r) * (1. - .35 * seam * exp(-D * .004)); g += alb * (vec3(1., .55, .22) * exp(-(1. - r) * 5.) * 1.3 + vec3(.30, .62, 1.) * exp(-r * 6.) * 1.1) * wake * (1. - .6 * day); gloss = .5;
  }
  else if (m == 60) { alb = vec3(.92, .52, .10); gloss = 5.; }
  else if (m == 61) { float h = fract(seed * 7.); alb = h < .3 ? vec3(.80, .82, .84) : h < .55 ? vec3(.86, .52, .20) : h < .8 ? vec3(.26, .56, .62) : vec3(.80, .36, .36); alb *= .8 + .3 * n.r; gloss = 1.2; }
  else if (m == 62) { float blink = step(.03, fract(uTime * .21 + seed * 9.)); g += vec3(.20, 1.5, 1.35) * (1. + .6 * step(.3, blink)) * blink; alb = vec3(.02); }
  else if (m == 63) {                                                                                  // the countdown: two digits, under them ten lamps that go out one by one
    vec2 q = k * .5 + .5; alb = vec3(.012); float c = clamp(ceil(uCount), 0., 99.), on = 0.; vec2 p = vec2((q.x - .16) / .32, (q.y - .24) / .68); if (p.x > 0. && p.x < 1. && p.y > 0. && p.y < 1.) on = digit(p, floor(c / 10.)); p.x = (q.x - .52) / .32; if (p.x > 0. && p.x < 1. && p.y > 0. && p.y < 1.) on = max(on, digit(p, mod(c, 10.)));
    float dots = step(q.y, .16) * step(.05, q.y) * step(abs(fract(q.x * 10.) - .5), .32) * step(floor(q.x * 10.), min(c, 60.) / 6.); float hot = uEng.w > .01 ? step(.5, fract(uTime * 3.)) : 1.; g += vec3(5.2, 1.5, .22) * (on + dots * .8) * hot + vec3(.10, .03, .01) * (1. - on); gloss = 2.;
  }
  else if (m == 64) { alb = mix(vec3(.75, .25, .10), vec3(.18, .45, .50), step(.5, fract(seed * 5.))) * .5; g += alb * vec3(2.6, 1.5, .7) * (.35 + .65 * exp(-dot(k - vec2(0., -.4), k - vec2(0., -.4)) * 1.2)) * (1. - .8 * day) * step(.25, fract(seed * 13.)); gloss = .1; }                            // a tent with a lamp inside
  else if (m == 65) { float s = step(.5, fract((f.x + f.y) * .45)); alb = mix(vec3(.025), vec3(.80, .46, .03), s) * (.75 + .4 * n.r); g += alb * vec3(1., .8, .5) * .16 * wake; gloss = .6; }                                                                     // yellow and black
  else if (m == 66) {                                                                                  // inside the empty stage: a net of triangles milled into the metal
    float D2 = exp(-D * .03); vec2 q = vec2(vR.x, k.x * 11.) / 1.05; float a = abs(fract(q.y) - .5), b = abs(fract(q.x * .866 + q.y * .5) - .5), c = abs(fract(q.x * .866 - q.y * .5) - .5), e = max(max(a, b), c), rib = smoothstep(.43, .47, e); alb = mix(vec3(.16, .19, .17), vec3(.40, .46, .42), rib) * (.75 + .5 * n.r); g += alb * mix(vec3(.25, .60, .85), vec3(1.15, .62, .28), smoothstep(-.4, .9, abs(k.x))) * (.25 + .9 * exp(-abs(fract(vR.x / 20. + .5) - .5) * 9.)) * mix(.8, 1.2, D2 * rib); gloss = 1.6;
  }
  else if (m == 67) { float h = fract(seed * 5.3); alb = h < .25 ? vec3(.42, .62, .56) : h < .5 ? vec3(.72, .46, .44) : h < .75 ? vec3(.74, .62, .36) : vec3(.36, .52, .68); alb *= (.62 + .3 * n.r); gloss = .15; g += alb * vec3(1.5, .92, .52) * (.10 + .34 * exp(-abs(vR.z - 2.4) * .7)) * (.5 + .8 * texture(uNoise, f * .07 + seed * 3.).r) * wake * (1. - .8 * day); }                                               // stucco in the colours of ice cream
  else if (m == 68) { alb = mix(vec3(.55, .54, .52), vC * .6 + .05, .35) * (.7 + .4 * n.r); g += vC * .05 * wake * (1. - day) * sat(-N.y); gloss = .5; }
  else if (m == 69) { float run = .55 + .45 * step(.5, fract(uTime * .8 - vK.x * 2. - vF.y * .12 + seed)); g += vC * 3.4 * run * wake * (1. - .45 * day); alb = vec3(.03); }
  else if (m == 70) { alb = mix(vec3(.82, .82, .80), vec3(.88, .16, .03), step(.5, fract(vR.z / 15.3))) * (.8 + .3 * n.r); if (vR.w > .9 && vR.z < 6.) alb = vec3(.90, .22, .04); gloss = .6; g += alb * vC * .35; }
  else if (m == 72) { g += vec3(5.2, 2.6, .9) * (.05 + .95 * uCheer) * (.8 + .2 * sin(uTime * 9. + seed * 50.)); alb = vec3(.2); }                     // a lamp in somebody's hand: dark until the rocket rises
  else if (m == 73) { float a = k.x * 11., pan = max(smoothstep(.46, .49, abs(fract(a) - .5)), smoothstep(.40, .46, abs(fract(k.y * 7.) - .5) - .0)); alb = vec3(.46, .50, .56) * (.8 + .3 * n.r) * (1. - .4 * pan); gloss = 3.4; g += vC * sat(-N.y) * (.18 + .55 * uWakeUp); }                      // brushed steel in panels
  else if (m == 74) { float rib = smoothstep(.44, .47, abs(fract(k.x * 5.) - .5)); alb = vec3(.02); g += mix(vec3(1.9, 1.05, .45), vec3(.35, 1.5, 1.2), uWakeUp) * (.55 + .45 * sat(dot(N, V))) * (1. - .8 * rib); gloss = 3.; }
  else if (m == 71) { alb = vec3(.75, .20, .03) * (.7 + .4 * n.r); gloss = 1.; g += alb * .06; }
}`;

/* ------------------------------------------------------------------ the road */
const zone = (a, b, soft = 6) => `(smoothstep(${glf(a - soft)}, ${glf(a + soft)}, s) * smoothstep(${glf(b + soft)}, ${glf(b - soft)}, s))`;
export const SURFACE = SITE + /* glsl */`
void surface(vec2 q, float s, float l, float hw, float D, vec4 n0, vec4 n1, vec4 n2, vec4 n3, inout vec3 alb, inout float pud, inout float mk, inout vec2 g) {
  float a = abs(l), px = fwidth(l), fine = exp(-D * .09), paint = smoothstep(.10, .45, n1.g + n2.r * .55), grid = step(s, 92.) + step(${glf(AT.finish)}, s) * step(s, ${glf(AT.finish + 5.4)}); mk *= sat(grid);
  float edge = smoothstep(.075 + px, .075 - px * .5, abs(a - (hw - .40))), mid = smoothstep(.065 + px, .065 - px * .5, a) * step(fract(q.y / 12.), .36), stop_ = 0.; float town = 1. - smoothstep(${glf(AT.town + 20)}, ${glf(AT.town + 70)}, s), hall = ${zone(AT.hall - 8, AT.hallEnd + 6, 1.5)}, deck = ${zone(AT.hallEnd + 40, AT.touch + 60)}, way = ${zone(AT.way, AT.wayEnd + 60, 30)}, tren = ${zone(AT.trench - 6, AT.trenchEnd + 4, 3)}, dune = ${zone(AT.dunes + 20, AT.campEnd, 40)}, last = smoothstep(${glf(AT.campEnd - 40)}, ${glf(AT.campEnd + 20)}, s), salt = ${zone(AT.salt, AT.saltEnd + 40, 24)};
  // concrete slabs with dark joints everywhere but in the town and the dunes
  float slab = max(max(salt, last), max(deck, max(way, hall))), jy = abs(fract(q.y / 6.) - .5) * 6., jx = a, joint = max(smoothstep(.06 + px, .02, 3. - jy < 0. ? 0. : abs(jy - 3.)), 0.); joint = max(smoothstep(.05 + fwidth(q.y), .0, abs(jy - 3.)), smoothstep(.05 + px, .0, abs(a - hw * .5))) * exp(-D * .012); float id = h21(floor(vec2(l / max(hw * .5, 1.), q.y / 6. + .5)));
  vec3 conc = mix(vec3(.085, .086, .088), vec3(.150, .148, .142), n2.r * .6 + n0.r * .25 * fine + .15 * id) * (1. - .55 * joint); alb = mix(alb, conc, slab); vec3 white = vec3(.42, .42, .40), yel = vec3(.55, .30, .03);
  mk = max(mk, edge * paint * (1. - hall)); mk = max(mk, mid * paint * (1. - hall) * (1. - tren)); alb = mix(alb, mix(white, yel, max(way, max(hall, last)) * .85), mk * .85 * step(grid, .5) + grid * mk * .8);
  if (salt > .01) { float crust = smoothstep(.40, .74, n2.r * .42 + n1.r * .30 + smoothstep(hw - 3.4, hw, a) * .46); alb = mix(alb, vec3(.40, .42, .44) * (.75 + .4 * n0.r), crust * salt * .85); mk *= 1. - crust * salt * .8; pud = mix(pud, max(pud, smoothstep(.50, .64, n3.r * .6 + n2.r * .4) * .85) * (1. - crust), salt); g *= 1. - .7 * salt; }                  // salt blown over the road, water on it
  if (hall > .01) { vec2 t = fract(q / 3.); float tile = max(smoothstep(.49, .5, abs(t.x - .5)), smoothstep(.49, .5, abs(t.y - .5))) * exp(-D * .03); vec3 fl = mix(vec3(.030, .070, .062), vec3(.048, .098, .086), n2.r * .6 + n1.r * .3) * (1. - .4 * tile); float lane = smoothstep(.12 + px, .12 - px * .5, abs(a - (hw - .9))) + smoothstep(.10 + px, .10 - px * .5, abs(a - (hw - 1.5))) * step(.5, fract(q.y / 1.6)); fl = mix(fl, yel * .9, lane); alb = mix(alb, fl, hall); pud = mix(pud, .70 + .12 * n2.r, hall); }                                                                        // a polished floor
  if (way > .01) { float dust = smoothstep(.45, .75, n2.r * .5 + n1.r * .25 + smoothstep(hw - 3., hw, a) * .5), tr = smoothstep(.42, .5, abs(fract(q.y / .62) - .5)) * smoothstep(.9, .6, abs(a - 5.6)) * .6; alb = mix(alb, vec3(.21, .165, .11) * (.7 + .5 * n0.r), dust * way * .75); alb *= 1. - tr * way * .35 * fine; mk *= 1. - dust * way; pud *= 1. - way * .6; }                              // gravel dust, prints of the great tracks
  if (tren > .01) { float so = texture(uNoise, vec2(q.x / 5., q.y / 60.)).r; vec3 b = mix(vec3(.020, .018, .017), vec3(.105, .098, .090), smoothstep(.35, .8, so * .7 + n1.r * .3)); alb = mix(alb, b * (1. - .4 * joint), tren); pud = mix(pud, max(pud, smoothstep(.44, .58, n3.r * .55 + n2.r * .4)), tren); mk *= 1. - tren * .6; }
  if (dune > .01) { float sand = smoothstep(.50, .66, n3.r * .35 + n2.r * .35 + texture(uNoise, vec2(q.x / 9. + q.y / 15., q.y / 34.)).r * .25 + smoothstep(hw - 3.6, hw, a) * .28); float rip = .85 + .3 * texture(uNoise, vec2(q.x + q.y * .4, q.y) / vec2(.8, 2.6)).r; alb = mix(alb, vec3(.33, .25, .155) * rip, sand * dune); mk *= 1. - sand * dune; pud *= 1. - sand * dune; }
  if (last > .01) { float so = texture(uNoise, vec2(q.x / 7., q.y / 90.)).r; alb *= 1. - last * (.28 + .30 * smoothstep(.4, .7, so)); pud = mix(pud, max(pud, smoothstep(.50, .64, n3.r * .6 + n2.g * .35) * .8), last); }
  // the fire of the rocket and the shadows that run in it
  if (uEng.w > .002) { float k = shade(vec2(s, l), hw); for (int i = 0; i < min(uNear, 3); i++) { vec4 c = uCars[i]; vec3 r = uEng.xyz - vP; float far_ = length(r.xz); vec2 dir = r.xz / max(far_, 1.), e = vP.xz - c.xy; float along = -dot(e, dir), len = min(1.1 * far_ / max(r.y, 1.), 34.), side = abs(dot(e, vec2(dir.y, -dir.x))), w = mix(.86, 1.9, abs(dot(dir, vec2(c.w, c.z)))); k = min(k, 1. - (1. - uCarK[i].x) * .88 * uEngRoad.w * smoothstep(w + .25, w - .25, side) * smoothstep(-2., -1., along) * smoothstep(len + 2., len * .35, along)); }
    vec3 e = engine(vP, vec3(0., 1., 0.), .0); surfaceGlow = alb * e * k * 2.0; alb *= mix(1., k, .75); }
}`.replace('void surface(', 'vec3 surfaceGlow = vec3(0.);\nvoid surface(');

/* ------------------------------------------------------------------ walls that go along with the road. 20 the trench, 21 its rim, 22 low concrete kerb, 23 steel rail */
export const SIDE = SITE + /* glsl */`
void sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g) {
  vec3 P = uCam - V * D; float fine = exp(-D * .03);
  if (m == 20) {                                                                                       // fire bricks, burned black, wet
    vec2 q = vec2(s / .9, v / .42); q.x += .5 * mod(floor(q.y), 2.); vec2 f = abs(fract(q) - .5); float j = smoothstep(.5, .46, f.x) * smoothstep(.5, .42, f.y), so = texture(uNoise, vec2(s / 13., h / 40.)).r, drip = texture(uNoise, vec2(s / 1.9, h / 26.)).r;
    alb = mix(vec3(.22, .115, .070), vec3(.30, .19, .12), h21(floor(q))) * mix(.45, 1., mix(.75, j, fine)); alb *= mix(1., .16, smoothstep(.35, .62, so * .7 + drip * .3) * smoothstep(13., 4., h)); float wet = smoothstep(.52, .66, drip); alb *= 1. - .4 * wet; g += (uAmb * .5 + G * .5) * wet * pow(1. - sat(dot(N, V)), 3.) * .8;
    float lamp = smoothstep(.75, .55, length(vec2((fract(s / 21.) - .5) * 21., h - 6.2))); g += vec3(5.5, .55, .18) * lamp * (.55 + .45 * sin(uTime * 5. + floor(s / 21.) * 1.2)); alb += alb * vec3(3.2, .35, .1) * exp(-length(vec2((fract(s / 21.) - .5) * 21., h - 6.2)) * .45) * .9; g += alb * uBeat * vec3(3., 1.5, .6);
  }
  else if (m == 21) { alb = vec3(.13, .13, .125) * (.6 + .7 * n2.r) * (.85 + .3 * n.r); alb = mix(alb, vec3(.07, .085, .04), smoothstep(.5, .7, n2.g * .6 + n.g * .3) * step(3., abs(l) - 9.)); }
  else if (m == 22) { alb = vec3(.20, .20, .195) * (.7 + .5 * n2.r) * (.8 + .4 * n.r); float c = abs(fract(s / 14.) - .5) * 14.; alb *= 1. - .5 * smoothstep(.06, .0, abs(c - 7.)); float st = smoothstep(.30, .22, abs(h - .24) * 2.2 + abs(fract(s / 14. + .25) - .5) * 14.); g += mix(vec3(3.4, 1.5, .4), vec3(3., .35, .2), step(0., l)) * st * .8 * (1. - .7 * uDawn); }
  else if (m == 23) { alb = vec3(.26, .27, .29) * (.7 + .5 * n.r); vec3 R = reflect(-V, N); g += skyBase(vec3(R.x, abs(R.y), R.z)) * .16 + engine(P, N, .2) * .10; }
  g += alb * engine(P, N, .25);
}`;

/* ------------------------------------------------------------------ the ground beside the road. aS: metre, lat, height of the road there */
export const LAND_VS = /* glsl */`in vec3 aN, aS; out vec3 vP, vN, vS; void main() { vP = position; vN = aN; vS = aS; gl_Position = lay(position, aS.z); }`;
export const LAND_FS = SITE + /* glsl */`
in vec3 vP, vN, vS; in float vH; out vec4 o;
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN); float s = vS.x, l = vS.y, a_ = abs(l), steep = 1. - N.y; vec2 q = vP.xz;
  vec4 a = texture(uNoise, q / 37.), b = texture(uNoise, q / 6.7), c = texture(uNoise, q / 1.3); float fine = exp(-D * .03); c = mix(vec4(.5), c, fine); b = mix(vec4(.5), b, .3 + .7 * exp(-D * .008)); N = normalize(N + (vec3(c.b, .5, c.a) - .5) * .9 * fine + (vec3(b.b, .5, b.a) - .5) * .5 * exp(-D * .012));
  float town = 1. - smoothstep(${glf(AT.town + 30)}, ${glf(AT.salt + 10)}, s), salt = ${zone(AT.salt, AT.saltEnd + 20, 30)}, yard = ${zone(AT.saltEnd + 40, AT.lip + 6, 20)}, way = ${zone(AT.land - 4, AT.trench - 10, 12)}, dune = ${zone(AT.trenchEnd, AT.campEnd + 60, 40)}, last = smoothstep(${glf(AT.campEnd + 20)}, ${glf(AT.campEnd + 120)}, s);
  vec3 grass = mix(vec3(.050, .078, .026), vec3(.165, .175, .070), b.r * .6 + a.r * .4) * (.6 + .7 * c.r), sand = mix(vec3(.24, .175, .105), vec3(.42, .33, .21), b.r * .5 + a.g * .5) * (.75 + .4 * c.r), conc = mix(vec3(.080, .080, .080), vec3(.135, .132, .126), a.r * .6 + b.r * .3) * (.85 + .25 * c.r), grav = mix(vec3(.14, .105, .066), vec3(.29, .225, .145), c.r * .6 + b.r * .3), white = vec3(.42, .44, .46) * (.7 + .4 * c.r);
  { vec2 k = abs(fract(vec2(s, l) / 12.) - .5) * 12.; conc *= 1. - .5 * max(smoothstep(.10, .02, 6. - k.x), smoothstep(.10, .02, 6. - k.y)) * exp(-D * .01); }
  vec3 alb = grass; float lot = smoothstep(.52, .60, a.g * .5 + b.r * .2 + smoothstep(26., 12., a_) * .35); alb = mix(alb, mix(conc * .8, sand * .5, .35), lot * town); alb = mix(alb, mix(white, grav, smoothstep(.3, .7, b.r)), salt); alb = mix(alb, mix(conc, grass, smoothstep(.55, .75, a.r) * smoothstep(60., 110., a_)), yard);
  if (way > .01) { float tr = smoothstep(9.4, 10.4, a_) * smoothstep(21., 18., a_), pr = .75 + .25 * smoothstep(.2, .5, abs(fract(s / 1.15) - .5)); alb = mix(alb, mix(grass, grav * mix(1., pr, fine), max(tr, smoothstep(.6, .75, a.r + (22. - a_) * .02))), way); }                       // two bands of river gravel for the great tracks
  if (dune > .01) { float gr = smoothstep(.50, .68, a.r * .55 + b.g * .3 + vP.y * .012) * step(steep, .4), rip = texture(uNoise, vec2(q.x * .8 + q.y * .35, q.y * .3) / 1.1).r; alb = mix(alb, mix(sand * (.82 + .3 * rip * fine), grass * 1.2, gr * .7), dune); }
  alb = mix(alb, mix(conc, grass * 1.1, smoothstep(.50, .62, a.r * .6 + b.g * .3 + smoothstep(26., 40., a_) * .06)), last); alb = mix(alb, conc * vec3(.95, .9, .84), smoothstep(.25, .5, steep) * max(last, yard)); float beach = smoothstep(2.6, 1.2, vP.y) * max(dune, last); alb = mix(alb, sand * mix(.45, 1., smoothstep(.25, 1.1, vP.y)), beach);
  float old = smoothstep(${glf(AT.trench - 70)}, ${glf(AT.trench - 40)}, s) * smoothstep(${glf(AT.trenchEnd + 70)}, ${glf(AT.trenchEnd + 40)}, s); alb = mix(alb, conc * vec3(2.0, 1.8, 1.6) * (.55 + .7 * texture(uNoise, vec2(l + s, vP.y * 1.3) / 11.).r) * (1. - .35 * smoothstep(.07, .02, abs(fract(vP.y / 2.4) - .5))), old * smoothstep(.12, .4, steep));                       // the hill of the old pad is concrete
  vec3 G = groundAt(s, clamp(l, -17.5, 17.5)) * smoothstep(30., 9., a_) * exp(-abs(vP.y - vS.z) * .2), L = uAmb * (.40 + .60 * (N.y * .5 + .5)) * (.8 + .4 * a.r) + uSunCol * sat(dot(N, uSun)) * (1. - min(uEng.w * 20., 1.)) + G * 1.3 + uAmb * (.45 + .5 * town) + old * vec3(.55, .40, .30) * smoothstep(.1, .4, steep); float hw = 9.4;
  if (uEng.w > .002) L += engine(vP, N, .12) * shade(vec2(s, l), hw) * 1.1; if (uMoon.w > .01) L += vec3(.20, .30, .46) * sat(dot(N, uMoon.xyz)) * uMoon.w * .5;
  o = vec4(sane(haze(alb * L, vec3(0.), vP)), uMir > .5 ? vH : 1.);
}`;

/* ------------------------------------------------------------------ the great flat: salt under a film of water, later the sea. A disc at height 0 that travels with the camera (BASE of the place) */
export const BASE = (mirrorUV) => SITE + 'uniform sampler2D uM0; uniform vec2 uScreen;' + mirrorUV + /* glsl */`
in vec3 vP; out vec4 o;
void main() {
  if (uMir > .5) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec2 q = vP.xz + uWrap.yz; float t = uTime, near = exp(-D * .016), mid = exp(-D * .004), sea = uSea; vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; vec2 u0 = mirrorBack(vP, uv);
  vec4 a = texture(uNoise, q / vec2(23., 15.) + t * vec2(.006, .011) * sea), b = texture(uNoise, q / vec2(5.1, 3.4) - t * vec2(.021, .013) * sea), c = texture(uNoise, q / vec2(1.7, 1.1) + t * vec2(.05, .031) * sea), big = texture(uNoise, q / 190.);
  // salt grows in cells: ridges a hand high that look out of the water
  vec2 w = q + (texture(uNoise, q / 17.).ba - .5) * 5.5 + (b.ba - .5) * .9; vec2 h = w / 3.4; vec2 r3 = vec2(1., 1.732), ha = mod(h, r3) - r3 * .5, hb = mod(h - r3 * .5, r3) - r3 * .5, gv = dot(ha, ha) < dot(hb, hb) ? ha : hb; gv = abs(gv); float cell = .5 - max(dot(gv, vec2(.5, .866)), gv.x), px = fwidth(cell) + .012, ridge = smoothstep(.055 + px, .0, cell) * mix(1., .35, smoothstep(.02, .10, px)); float dry = smoothstep(.40, .66, big.r * .62 + a.g * .30); float crust = max(ridge * (.35 + .65 * dry), smoothstep(.62, .86, dry + b.r * .25)) * (1. - sea);
  vec2 n = mix(((a.ba - .5) * .010 + (b.ba - .5) * .012 * near), (a.ba - .5) * .10 + (b.ba - .5) * .13 * mid + (c.ba - .5) * .10 * near, sea); vec3 N = normalize(vec3(n.x, 1., n.y)), R = reflect(-V, N); R.y = max(abs(R.y), .004); R = normalize(R);
  vec3 sky = skyBase(R); vec4 cl = cloudAt(R); sky = mix(sky, cl.r * cl.r * 2. * uCloudLit + cl.g * uCloudAmb, cl.b * .9 * smoothstep(0., .05, R.y)); vec3 mir = texture(uM0, u0 + n * vec2(.55, 1.1)).rgb; sky = mix(sky, mir, mix(.92, .55, sea) * smoothstep(5., 12., D));
  float F = mix(.10 + .90 * pow(1. - sat(V.y), 2.6), .04 + .96 * pow(1. - sat(V.y), 4.4), sea), sp = max(dot(reflect(-V, normalize(vec3(n.x * 1.6, 1., n.y * 1.6))), uSun), 0.); vec3 deep = mix(vec3(.13, .14, .15) * (.6 + .5 * b.r), mix(vec3(.004, .020, .026), vec3(.012, .050, .052), a.r), sea) * (uAmb * 1.1 + uSunCol * .12);
  vec3 col = mix(deep, sky, F) + uSunCol * (pow(sp, 900.) * 4. + pow(sp, 90.) * .45 * sea + pow(sp, 18.) * .05) * (.45 + .75 * F) * (.6 + .8 * c.r); vec3 E = engine(vP, vec3(0., 1., 0.), .3); col += E * mix(vec3(.05), vec3(.012, .03, .03), sea);
  vec3 sl = vec3(.50, .53, .57) * (.72 + .4 * c.r) * (.8 + .3 * b.r), Ls = uAmb * .95 + uSunCol * max(uSun.y, .0) * 1.2 + vec3(.20, .30, .46) * uMoon.w * max(uMoon.y, 0.) * .9 + E; col = mix(col, sl * Ls, crust * .85);
  float foam = sea * smoothstep(.70, .86, a.r * .5 + b.r * .4 + .12 * sin(q.x * .02)) * near * .35; col = mix(col, vec3(.6) * (uAmb + uSunCol * .2 + E), foam); o = vec4(sane(haze(col, vec3(0.), vP)), 1.);
}`;

/* ------------------------------------------------------------------ the sky: the real sun (the lamp of the world may be the rocket), a glow round the fire */
export const SKY = SITE + /* glsl */`
vec3 skyMore(vec3 d, vec3 c, float cover) {
  { float az = max(dot(normalize(d.xz + 1e-5), uSunXZ), 0.); c += uBand * (vec3(1.7, .20, .06) * exp(-d.y * 34.) + vec3(.26, .035, .07) * exp(-d.y * 13.)) * (.14 + .86 * az * az * az) * (1. - .5 * cover); }                                          // BAND: a thin line of red over the sea
  if (uEng.w > .002) { float f = max(dot(d, uSun), 0.); c -= uSunCol * 1.5 * smoothstep(.99908, .99930, f) * (.72 + .28 * smoothstep(.99908, .99990, f)) * (1. - .96 * cover * smoothstep(-.005, .05, d.y)); float f8 = pow(f, 8.); c -= uSunCol * (.05 * f8 + .22 * pow(f8, 8.)) * .78 * (1. - .9 * cover); c = max(c, 0.); }                                  // the lamp of the world is the rocket now: the disc of the sun must not stand there
  float m = max(dot(d, uRise), 0.), up = smoothstep(-.03, .02, uRise.y); float age = smoothstep(.0, .045, uRise.y), rim = mix(.99965, .99915, age); vec3 sun = mix(vec3(2.6, .30, .07), vec3(6.8, 3.6, 1.3), age * age); float before = step(.002, uEng.w); c += sun * up * (1.5 * smoothstep(rim - .00012, rim + .00012, m) * smoothstep(-.003, .003, d.y) * before + mix(.05, .10, age) * pow(m, 120.) + mix(.012, .020, age) * pow(m, 10.));
  if (uEng.w > .002) { vec3 e = normalize(uEng.xyz - uCam); float k = max(dot(d, e), 0.); c += FIRE * uEng.w * (.012 * pow(k, 5.) + .15 * pow(k, 70.)) * (.5 + 1.6 * cover); } return c;
}`;
