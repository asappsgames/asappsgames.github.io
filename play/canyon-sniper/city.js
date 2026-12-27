// The clockwork city at night: roofs pale with soot, amber streets, a canal that leads straight to the moon. Missions c13 and c14.
// Plan and houses are made in code when the place is loaded (city-map.js, city-houses.js). Everything that shines asks one function whether its street still has light (`power`).
import * as THREE from 'three';
import { NOISE, RAD, TAU, clamp, f1, lin, sstep } from './core.js';
import { SKY_AZ, SKY_EL } from './metal.js';
import { CANAL, END, EYE, HILL, KING, RAILS, START, WATER, WORKS, layout, roofs, street } from './city-map.js';
import { quays, rail, sheet, streets, town } from './city-houses.js';
import { cityLife } from './life-city.js';
import { createLife } from './life.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** where the moon stands: exactly behind the dial of the clock, seen from the rifle (clock.js knows the height of the dial) */
export const DIAL = { y: 282, r: 25 }, MOON = (() => { const y = street(...START) + DIAL.y - 452.4; return V(START[0], y, START[1]).normalize(); })();
export const LIGHTS = {
  // midnight: ink blue and silver above, amber between the houses
  midnight: {
    sun: V(-0.30, 0.52, -0.80), moon: MOON, moonR: 1.80 * RAD, moonC: V(1.0, 0.97, 0.88), air: [0.00016, 0.00070, 95, 0.10], cloud: [0, 0.6], shaft: V(0, 0, 0), exposure: 1.0, cool: V(0.93, 0.985, 1.10), warm: V(1.05, 1.0, 0.94), sat: 1.12, stars: 1, soot: 0.72, wind: 1, awake: [0.05, 0.42], far: 0.45, line: 0,
    colours: { uSunCol: V(0.46, 0.62, 0.92), uAmbSky: V(0.105, 0.165, 0.315), uBounce: V(0.16, 0.12, 0.13), uAmbLow: V(0.05, 0.05, 0.08), uZenith: lin('#050d2c', 0.55), uMidSky: lin('#12306e', 0.50), uHorizon: lin('#3d6cae', 0.52), uHazeNear: lin('#1a3468', 0.34), uHazeFar: lin('#41689f', 0.42), uGlow: V(0.30, 0.36, 0.46) },
  },
  // the hour before dawn: smoke, soot falling thick, a copper moon low behind the hill
  embers: {
    sun: V(0.34, 0.40, -0.85), moon: V(0.335, 0.110, -0.936).normalize(), moonR: 2.3 * RAD, moonC: V(1.0, 0.50, 0.24), air: [0.00022, 0.00095, 105, 0.16], cloud: [0, 0.6], shaft: V(0, 0, 0), exposure: 1.02, cool: V(0.96, 0.98, 1.05), warm: V(1.05, 0.99, 0.94), sat: 1.10, stars: 0.35, soot: 0.86, ice: 1, awake: [0.018, 0.30], far: 1, line: 1,
    colours: { uSunCol: V(0.78, 0.46, 0.34), uAmbSky: V(0.135, 0.145, 0.245), uBounce: V(0.20, 0.13, 0.11), uAmbLow: V(0.06, 0.05, 0.07), uZenith: lin('#0c0f2a', 0.60), uMidSky: lin('#3a2f5c', 0.52), uHorizon: lin('#b0705c', 0.56), uHazeNear: lin('#262a58', 0.34), uHazeFar: lin('#565878', 0.42), uGlow: V(0.50, 0.27, 0.16) },
  },
};
const K = 32767, Q0 = new THREE.Vector4(0, 420, -1000, 2900), US = 128;      // the lattice all houses share: 9 cm

export const POWER_GLSL = /* glsl */`
    uniform sampler2D uGlowT; uniform vec4 uGlowK, uDark, uAwake;
    // how much light a street has: the works feed the lamps, and when they fail the dark comes from the edge inwards. uDark: middle, how far the light still reaches, softness
    float power(vec2 p) {
      if (uDark.z > 1450.) return 1.;      // everywhere
      return smoothstep(uDark.z + uDark.w, uDark.z - uDark.w, distance(p, uDark.xy) + (texture(uNoise, p / 310.).r - .5) * 90.);
    }
    float lampsAt(vec2 p, float lod) { vec2 u = (p - uGlowK.xy) * uGlowK.z; return any(greaterThan(abs(u - .5), vec2(.5))) ? .10 : textureLod(uGlowT, u, lod).r; }
    const vec3 AMBER = vec3(1.0, .50, .16);
    // whatever lies beyond the hill is darker and bluer: the eye shall rest there and find nothing
    vec3 yonder(float D) { return mix(vec3(1.), vec3(.46, .55, .82), smoothstep(780., 1180., D) * uAwake.z); }
    // who is still awake: a few quarters, and in them not every house. s: number of the house. uAwake: least and most
    float awake(vec2 p, float s) { return mix(uAwake.x, uAwake.y, smoothstep(.50, .60, texture(uNoise, p / 690. + .37).r)) * (fract(s * 17.31) > .42 ? 1.45 : .25); }
    // the air between the houses is full of lamplight
    vec3 cityAir(vec3 col, vec3 p, float P) {
      vec3 v = p - uCam; float D = length(v), low = exp(-max(p.y - ${f1(WATER + 14)}, 0.) / 26.);
      if (low > .02) col += AMBER * lampsAt(p.xz, 3.) * P * low * (1. - exp(-D / 900.)) * .30; return haze(col, p);
    }
`;
const HOUSE_VS = 'uniform vec4 uQ; in vec4 aN, aC; in vec2 aU; out vec3 vP, vN; out vec2 vU; flat out vec4 vI; out float vA; void main() { vP = position * uQ.w + uQ.xyz; vN = aN.xyz; vI = aC; vA = aC.r; vU = aU * ' + f1(US) + '; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }';
const HOUSE_FS = POWER_GLSL + /* glsl */`
    uniform float uSoot; uniform vec3 uMoon; in vec3 vP, vN; in vec2 vU; flat in vec4 vI; in float vA;
    float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float boxd(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
    const vec3 STOCK[4] = vec3[4](vec3(.36, .315, .27), vec3(.22, .115, .085), vec3(.42, .385, .33), vec3(.27, .275, .29));
    void main() {
      vec3 e = vP - uCam; float D = length(e), px = D * uPix; vec3 V = -e / D, G = normalize(vN), n = G; int m = int(vI.g * 16.); float s = vI.b, ao = vA, h = vP.y - ${f1(WATER + 5)};
      vec4 big = texture(uNoise, vP.xz / 97. + vP.y / 61.), mid = texture(uNoise, (abs(G.y) > .7 ? vP.xz : vec2(vP.x + vP.z, vP.y)) / 7.3); float P = power(vP.xz);
      vec3 alb = vec3(.2), glow = vec3(0.); float gloss = 0., rough = .6, metal_ = 0.;
      vec3 T = normalize(vec3(G.z, 0., -G.x) + 1e-5);
      if (m < 4 || m == 9) {
        // a wall: windows across and floors up
        bool gab = vU.x > 50., tallw = vI.a > .3 && vI.a < .7, none = vI.a > .8 && m != 9; vec2 u = gab ? vec2(vU.x - 99.5, vU.y) : vU; if (m == 9) u = vec2(vU.x, vU.y);
        vec2 c = floor(u), f = fract(u) - .5; if (tallw) { c = floor(u * vec2(1., .5)); f = fract(u * vec2(1., .5)) - .5; }
        if (gab && c.x != 0.) none = true;
        vec2 q = f * (tallw ? vec2(3.6, 8.4) : vec2(3.4, 4.1)); float r1 = h1(c + s * 91.3), r2 = h1(c.yx + s * 37.7 + 3.1), a = fract(s * 7.31), b = fract(s * 13.7), ground = m == 9 || gab ? 0. : step(vU.y, 1.);
        alb = STOCK[min(m, 3)] * (.62 + .75 * fract(s * 5.77)) * (.78 + .44 * big.r); if (m == 9) alb = vec3(.30, .28, .27);
        if (m == 0 || m == 2) alb = mix(alb, alb * mix(vec3(1.25, .92, .72), vec3(.72, .95, 1.10), b), .8);
        float fine = 1. - smoothstep(.03, .11, px);
        if (m == 1 && fine > .01) { vec2 k = vec2(vU.x * 3.4, vU.y * 4.1) / vec2(.62, .235); k.x += .5 * mod(floor(k.y), 2.); vec2 i = floor(k), g = fract(k); float j = min(min(g.x, 1. - g.x) * .62, min(g.y, 1. - g.y) * .235); alb *= mix(1., (.70 + .55 * h1(i)) * mix(1.45, 1., smoothstep(.008, .022, j)), fine); }
        if (m == 3 && fine > .01) { vec2 k = vec2(vU.x * 3.4, vU.y * 4.1) / vec2(1.7, .68); k.x += .5 * mod(floor(k.y), 2.); vec2 i = floor(k), g = fract(k); float j = min(min(g.x, 1. - g.x) * 1.7, min(g.y, 1. - g.y) * .68); alb *= mix(1., (.82 + .34 * h1(i)) * mix(.55, 1., smoothstep(.0, .035, j)), fine); }
        alb *= mix(.80 + .4 * mid.r, 1., smoothstep(.2, .8, px));
        float seen_ = 1. - smoothstep(.5, 1.9, px);
        if (m == 2) { float bw = .15, d = min(min(abs(abs(q.x) - 1.7), abs(abs(q.y) - 2.05)), abs(abs(q.x) - .98)); vec2 z = vec2(abs(q.x) - 1.34, q.y); if (r2 > .5) d = min(d, abs(z.x * .95 + z.y * .16 * (r1 > .5 ? 1. : -1.)) + step(1.95, abs(q.y)) * 9.); alb = mix(alb, vec3(.055, .042, .036), smoothstep(bw + px * .6, bw - px * .6, d) * seen_); }
        // the pane
        vec2 hb = m == 9 ? vec2(1.02, 1.30) : tallw ? vec2(.72, 3.1) : vec2(.56 + .34 * a, 1.02 + .36 * b); if (ground > .5 && r1 > .35) hb = vec2(1.24, 1.42);
        vec2 w = q - vec2(0., m == 9 ? .35 : ground > .5 ? -.25 : .08); if (m == 9) w = vec2(q.x * .74, (vU.y - .45) * 3.0);
        float d = boxd(w, hb); if (tallw || ground > .5 && r1 > .35 || a > .72 && m != 2) { vec2 t = w - vec2(0., hb.y - hb.x); d = t.y > 0. ? length(t) - hb.x : max(abs(w.x) - hb.x, -w.y - hb.y); }
        if (!none && seen_ > 0.) {
          float on = smoothstep(px * .7, -px * .7, d), rim = smoothstep(px, -px, abs(d - .13) - .11), sill = smoothstep(px, -px, boxd(w + vec2(0., hb.y + .17), vec2(hb.x + .32, .10)));
          alb = mix(alb, m == 2 ? vec3(.07, .055, .045) : alb * 1.5 + .04, rim * .75 * seen_); alb = mix(alb, vec3(.42, .43, .46), sill * (.35 + .5 * uSoot) * seen_);
          // who is up at this hour: the machines that wind the clocks. A light goes on and off now and then
          float t = floor(uTime / 23. + r2 * 7.), odds = tallw ? .30 : awake(vP.xz, s) * (ground > .5 ? 1.5 : 1.), lit = step(1. - odds, h1(c + s * 53.1 + step(.86, r1) * t)) * P;
          vec3 warm = mix(vec3(1.0, .46, .13), vec3(1.0, .70, .36), r2); if (r1 > .93) warm = vec3(.35, .85, .75); if (tallw) warm = mix(vec3(1., .42, .12), vec3(.5, .35, .95), step(.5, fract(w.y * .8 + floor(w.x * 3.) * .5)) * .6);
          // through the glass: a room behind the pane, with depth, curtains and something that moves in it
          float inn = 1.; vec3 room = vec3(1.);
          if (px < .06) {
            vec2 sh = vec2(dot(V, T), V.y) / max(dot(V, G), .12) * -.9, rr = w + sh; float cur = smoothstep(hb.x * .55, hb.x * .62, abs(w.x + sin(w.y * 3. + r1 * 9.) * .03) + (r2 - .5) * .5), back = texture(uNoise, rr * .23 + r1).r, shelf = step(.86, fract(rr.y * 1.3 + r2)) * step(.5, r2);
            float mv = sin(uTime * .35 + r1 * 40.) * hb.x * .8, who = r2 > .62 ? smoothstep(.02, -.02, min(length((rr - vec2(mv, .28)) * vec2(1., .9)) - .20, boxd(rr - vec2(mv, -.42), vec2(.26, .42)) - .10)) : 0.;
            room = mix(vec3(1.), vec3(.55 + .9 * back) * (1.25 - .35 * smoothstep(-1., 1., -rr.y)), .8) * (1. - .75 * shelf) * (1. - .85 * who); room = mix(room, vec3(.85, .55, .35) * (.7 + .3 * sin(w.x * 60.)), cur * .8); inn = smoothstep(.0, -.16, d);
          }
          float bars = min(abs(w.x), min(abs(w.y - hb.y * .28), abs(w.y + hb.y * .36))) - .035; if (m == 9) bars = min(abs(w.x), abs(w.y)) - .04; float cross_ = smoothstep(px * .6, -px * .6, bars) * (1. - smoothstep(.10, .45, px) * .6);
          vec3 r = reflect(-V, G), dark = mix(uAmbSky * .16, skyGrad(vec3(r.x, abs(r.y), r.z)), .22 + .5 * pow(1. - max(dot(G, V), 0.), 3.)); glow += on * seen_ * mix(dark, warm * room * (1.5 + 1.6 * r1 * r1) * mix(.65, 1., inn), lit) * (1. - cross_ * .85); alb = mix(alb, vec3(.03), on * seen_); ao = mix(ao, ao * .6, on);
        }
        if (seen_ < 1. && !none) { float k = awake(vP.xz, s), t = step(1. - k, h1(c + s * 53.1)) * P; glow += (1. - seen_) * vec3(1., .52, .18) * mix(k, t, smoothstep(4., 1.4, px)) * .34 * (ground > .5 ? 1.6 : 1.); alb *= mix(1., .75, 1. - seen_); }
        alb *= 1. - .35 * smoothstep(.45, .75, texture(uNoise, vec2((vP.x + vP.z) / 3.1, vP.y / 41.)).r);                  // soot that ran down
        float ledge = abs(fract(vU.y + .02) - .02) * 4.1; if (m != 9 && !gab && !none) alb *= 1. + .5 * smoothstep(.16 + px, .10, ledge) * (1. - smoothstep(.3, 1., px));
      } else if (m == 4 || m == 5) {
        // slates in rows, soot lying on them like old snow
        vec2 k = vU / vec2(.62, .46); float row = floor(k.y), fine = 1. - smoothstep(.05, .24, px); k.x += .5 * mod(row, 2.) + s * 9.; vec2 g = fract(k); float id = h1(vec2(floor(k.x), row)), lip = smoothstep(0., .16, g.y) * smoothstep(0., .06, min(g.x, 1. - g.x));
        alb = m == 5 ? mix(vec3(.10, .25, .21), vec3(.16, .13, .10), smoothstep(.45, .7, mid.r)) : mix(vec3(.060, .068, .085), vec3(.095, .088, .092), fract(s * 3.3)); alb *= mix(1., (.70 + .6 * id) * mix(.35, 1., lip), fine); gloss = m == 5 ? .25 : .5; rough = .42 + .2 * id; if (m == 5) { float seam = abs(fract(vU.x / 1.1) - .5); alb *= 1. - .4 * smoothstep(.44, .49, seam) * fine; }
        if (fine > .01) { n = normalize(G + vec3(id - .5, 0., h1(vec2(row, floor(k.x))) - .5) * .10 * fine + G * 0.); }
        float near_ = 1. - smoothstep(.10, .34, px), slid = vU.y - 2.4 - 15. * textureLod(uNoise, vec2(vU.x / 130. + s * 7., s), 3.).r + .9 * (textureLod(uNoise, vec2(vU.x / 31. + s * 3., s), 2.).g - .5) - (fract(s * 9.7) > .62 ? 0. : 40.), bare = smoothstep(-.12, .12, slid);
        float lay = smoothstep(.62 - uSoot * .75, .92 - uSoot * .55, big.r * .55 + mid.r * .35 + .32 * smoothstep(.35, .9, G.y) - .16 * smoothstep(.0, 2.4, vU.y) * 0. + (g.y - .5) * .10 * fine + .12 * vI.a);
        alb = mix(alb, vec3(.46, .49, .56) * (.78 + .30 * mid.b + .20 * (id - .5) * fine), lay * (.90 - .34 * fine * (1. - lip) - .10 * fine * id) * (1. - .72 * bare)); gloss *= 1. - lay; ao *= .9 + .1 * lay;
        if (near_ > .01) {
          // the rim of a slab of snow throws a line of shade; along the eave it hangs thick and white
          alb *= 1. - .5 * near_ * smoothstep(.55, .0, slid) * step(0., slid); alb = mix(alb, vec3(.60, .64, .73), near_ * max(smoothstep(-.42, -.10, slid) * step(slid, .1), smoothstep(.55, .25, vU.y)) * .75);
          // a window in the roof: a frame of iron, a dark pane, and behind every fourth somebody still reads
          vec2 cell = vec2(floor(vU.x / 7.3 + s * 3.), 0.), sk = vec2(fract(vU.x / 7.3 + s * 3.) - .5, 0.) * 7.3; sk.y = vU.y - 3.6 - 1.4 * h1(cell + s); float has = step(.55, h1(cell + s * 7.7)), b_ = boxd(sk, vec2(.62, .95)), pane = smoothstep(px, -px, b_) * has;
          float frame = smoothstep(px, -px, abs(b_ - .10) - .10) * has, up_ = step(.72, h1(cell + s * 3.3)) * P; alb = mix(alb, vec3(.05), max(pane, frame) * near_); lay *= 1. - max(pane, frame); glow += near_ * pane * mix(skyGrad(reflect(-V, G)) * .30, mix(vec3(1., .46, .13), vec3(1., .72, .40), h1(cell)) * 1.5 * smoothstep(-.03, .03, abs(sk.x) - .03), up_);
          alb *= 1. - .35 * near_ * has * smoothstep(1.6, .0, sk.y - .95) * step(.95, sk.y) * smoothstep(.75, .55, abs(sk.x));
          // two and two, along the ridge and down to the eave
          if (fract(s * 23.7) > .86 || distance(vP.xz, vec2(-107., -396.)) < 46.) { float w_ = vU.x / 2.5, side = mod(floor(w_), 2.) * 2. - 1.; vec2 q_ = vec2((fract(w_) - .5) * 2.5, vU.y - 2.6 - 1.1 * sin(vU.x * .19 + s * 40.) - side * .42); float paw = smoothstep(.46, .36, length(q_)); for (int i = -1; i < 2; i++) paw = max(paw, smoothstep(.19, .13, length(q_ - vec2(.56, float(i) * .29)))); alb *= 1. - .58 * paw * near_ * (1. - bare); }
        }
      } else if (m == 6 || m == 12) {
        // riveted iron; a girder has a lattice in it
        alb = mix(vec3(.075, .085, .095), vec3(.15, .085, .055), smoothstep(.48, .66, mid.r * .6 + big.r * .4)); gloss = .7; rough = .42;
        if (vI.a > .5) { float z = abs(fract(vU.x / 2.) - .5) * 2., y = clamp(vU.y / 2.0, 0., 1.), bar = min(abs(z - y), min(y, 1. - y) * .9 + .02), w = .13; alb *= mix(.16, 1., smoothstep(w + px * .3, w - px * .3, bar) * (1. - smoothstep(.4, 1.6, px)) + .5 * smoothstep(.4, 1.6, px)); gloss *= .6; }
        if (m == 12) { alb = vec3(.42, .43, .46); gloss = 1.; rough = .22; metal_ = 1.; }
      } else if (m == 7) { alb = mix(vec3(.24, .115, .075), vec3(.10), smoothstep(.4, .7, mid.r)); }
      else if (m == 8) {
        vec2 k = vP.xz / 1.15; float fine = 1. - smoothstep(.12, .5, px); vec2 i = floor(k), g = fract(k) - .5; alb = vec3(.115, .118, .135) * (.75 + .5 * big.r) * mix(1., (.6 + .7 * h1(i)) * smoothstep(.52, .36, length(g)), fine); alb = mix(alb, vec3(.33, .35, .41), smoothstep(.62, .40, big.r * .5 + mid.r * .5) * uSoot * .55); gloss = .35; rough = .35;
      } else if (m == 10 || m == 13) {
        // big hewn blocks: quays, bridges, the walls of the hill
        vec2 k = vU / vec2(2.9, 1.25); k.x += .5 * mod(floor(k.y), 2.); vec2 i = floor(k), g = fract(k); float fine = 1. - smoothstep(.10, .5, px), j = min(min(g.x, 1. - g.x) * 2.9, min(g.y, 1. - g.y) * 1.25); alb = vec3(.225, .225, .24) * (.70 + .5 * big.r) * mix(1., (.70 + .55 * h1(i)) * mix(.4, 1., smoothstep(.02, .14, j)), fine); alb = mix(alb, vec3(.09, .115, .085), smoothstep(${f1(WATER + 7)}, ${f1(WATER)}, vP.y) * .8);
      } else { float b = floor(vU.x / 1.2), g = fract(vU.x / 1.2); alb = vec3(.115, .082, .062) * (.6 + .8 * h1(vec2(b, 3.))) * mix(1., smoothstep(.0, .16, min(g, 1. - g)), 1. - smoothstep(.1, .5, px)); if (G.y > .5) { float a_ = abs(vU.y - 3.9), snow_ = max(smoothstep(2.75, 3.5, a_ + (mid.r - .5) * .9), smoothstep(1.15, .5, a_ + (mid.r - .5) * .8) * .75); alb = mix(alb, vec3(.44, .47, .54), snow_ * uSoot * .85); } }
      // moonlight from behind, the blue of the sky, amber from the street
      float nl = max(dot(n, uSun), 0.), sh = dot(G, uSun) > 0. ? sunAt(vP, G, 1.) : 0.; vec3 amb = uAmbSky * (.58 + .55 * n.y) * ao + uBounce * (.34 - .30 * n.y) * ao * .6;
      vec3 col = alb * (uSunCol * nl * sh * 1.25 + amb + bang(vP, n) * ao);
      vec3 H = normalize(V + uSun); float nh = max(dot(n, H), 0.), fr = pow(1. - max(dot(n, V), 0.), 4.); col += uSunCol * sh * gloss * (pow(nh, mix(140., 10., rough)) * mix(2.4, .4, rough) + fr * .22 * smoothstep(-.2, .4, dot(-V, uSun)));
      float y = vP.y - ${f1(WATER + 8)}, st = lampsAt(vP.xz + G.xz * 5., 0.) * P, up = exp(-max(y - 3., 0.) / (13. + 9. * st)); col += alb * AMBER * st * up * (1.35 + .5 * abs(G.y)) * (.55 + .45 * ao) * (G.y > .5 && m < 6 ? .25 : 1.) * 2.1;
      col += glow; o = vec4(cityAir(col, vP, P) * yonder(D), 1.);
    }
`;

export function createCity(core, metals, { mirror, props }, G) {
  const { U, cam, tier, shadow, quad } = core, own = core.scope(), { keep, shader, once } = own;
  let light = LIGHTS.midnight;
  G.ctx.sound.need?.('range');      // gong, tones and glass come from the range
  const area = shadow.area, plan = layout(), roofAt = roofs(plan.houses);
  shadow.area = { at: V(20, 300, -640), half: 760, depth: 2600 };

  // ================================================================ pictures
  // where there are lamps: seen from above, 3.5 m a point
  const NG = 512, SIDE = 1900, GX = -950, GZ = -1850, glowTex = (() => {
    const f = new Float32Array(NG * NG), m = SIDE / NG;
    const blob = (x, z, r, a) => { const i0 = Math.floor((x - r * 2.4 - GX) / m), i1 = Math.ceil((x + r * 2.4 - GX) / m), j0 = Math.floor((z - r * 2.4 - GZ) / m), j1 = Math.ceil((z + r * 2.4 - GZ) / m); for (let j = Math.max(0, j0); j <= Math.min(NG - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(NG - 1, i1); i++) { const d2 = ((GX + (i + 0.5) * m - x) ** 2 + (GZ + (j + 0.5) * m - z) ** 2) / (r * r); f[j * NG + i] += a * Math.exp(-d2 * 1.6); } };
    for (const [x, , z, big] of plan.lamps) blob(x, z, big ? 19 : 15, big ? 0.75 : 0.62);
    for (const h of plan.houses) if (h.seed > 0.4) blob(h.x, h.z, 17, 0.10);
    const d = new Uint8Array(NG * NG); for (let i = 0; i < d.length; i++) d[i] = 255 * (1 - Math.exp(-f[i] * 1.15));
    const t = keep(new THREE.DataTexture(d, NG, NG, THREE.RedFormat)); t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();
  // a few long clouds. R light, G sky light, B thin veil, A cover
  U.uSky.value = once(1024, 256, NOISE + /* glsl */`
    void main() { vec2 p = vUv; float w = fb(p * vec2(.6, .5) + .2, 4.) - .5, a = fb(vec2(p.x * 1.3 + w * .15, p.y * 2.6 + w * .5), 5.), b = fb(vec2(p.x * 1.3 + w * .15 + .006, p.y * 2.6 + w * .5 - .02), 5.), c = smoothstep(.52, .70, a) * smoothstep(.03, .16, p.y) * smoothstep(1., .7, p.y); o = vec4(clamp(.5 + (a - b) * 6., 0., 1.), .6, smoothstep(.45, .7, fb(p * vec2(2., .7) + .4, 7.)) * .5, c * .8); }
  `, {}, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });

  // ================================================================ light that only this place has
  const L = {
    uGlowT: { value: glowTex }, uGlowK: { value: new THREE.Vector4(GX, GZ, 1 / SIDE, 0) }, uDark: { value: new THREE.Vector4(END[0], END[1], 3000, 60) },
    uSoot: { value: 0.7 }, uAwake: { value: new THREE.Vector4(0.05, 0.42, 0.45, 0) }, uMoon: { value: V(0, 0, -1) }, uMoonC: { value: V(1, 1, 1) }, uMoonR: { value: 0.03 }, uStars: { value: 1 }, uIce: { value: 0 }, uHole: { value: [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)] }, uGather: { value: 0 }, uSpot: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -9999, 0, 1)) }, uSpotC: { value: Array.from({ length: 6 }, () => V(0, 0, 0)) }
  };
  const houseMat = shader({ uniforms: { ...L, uQ: { value: Q0 } }, vertexShader: HOUSE_VS, fragmentShader: HOUSE_FS });
  /** a list of corners as a mesh on the common lattice, so that the shadow casters can read it too */
  function build({ P, N, C, U: T, I }) {
    const n = P.length / 3, p = new Int16Array(n * 4), a = new Int8Array(n * 4), c = new Uint8Array(n * 4), u = new Int16Array(n * 2), box = new THREE.Box3(), v = V(0, 0, 0);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { p[i * 4 + k] = Math.round((P[i * 3 + k] - Q0.getComponent(k)) / Q0.w * K); a[i * 4 + k] = Math.round(N[i * 3 + k] * 127); }
      for (let k = 0; k < 4; k++) c[i * 4 + k] = Math.round(clamp(C[i * 4 + k], 0, 1) * 255);
      u[i * 2] = Math.round(clamp(T[i * 2] / US, -1, 1) * K); u[i * 2 + 1] = Math.round(clamp(T[i * 2 + 1] / US, -1, 1) * K);
      box.expandByPoint(v.fromArray(P, i * 3));
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(p, 4, true)); g.setAttribute('aN', new THREE.BufferAttribute(a, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(u, 2, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.userData = { q: Q0, us: US, tris: I.length / 3 };
    return g;
  }
  const parts = [], add = (s, order, cast = true) => { const m = new THREE.Mesh(build(s), houseMat); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = order; own.group.add(m); parts.push(m); if (cast) own.shadowOf(shadow.caster(m.geometry), 'still'); return m; };
  for (const g of town(plan.houses)) add(g.sheet, 0.2 + g.near * 1e-4, g.near < 900);
  { const s = sheet(); streets(s); const m = add(s, 0.6, false); m.userData.all = true; }
  { const s = sheet(); quays(s); add(s, 0.3); }
  const rails = {};
  for (const [k, from, to] of [['entry'], ['west'], ['old', 0, 118], ['old', 118, 214], ['old', 214], ['quay'], ['gate'], ['climb'], ['tower'], ['crane'], ['summit'], ['short']]) { const s = sheet(); rail(s, k, from, to); const name = k === 'old' ? ['oldA', 'oldB', 'oldC'][[0, 118, 214].indexOf(from)] : k; rails[name] = add(s, 0.25); }

  // ================================================================ the canal: a dark mirror with the moon and the lamps of its quays in it
  const waterMat = shader({
    uniforms: L, vertexShader: 'out vec3 vP; out vec2 vS; void main() { vP = position; vS = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: POWER_GLSL + /* glsl */`
    uniform vec3 uMoon, uMoonC, uHole[3]; uniform float uMoonR, uIce; in vec3 vP; in vec2 vS;
    void main() {
      vec3 e = vP - uCam; float D = length(e), px = D * uPix; vec3 d = e / D; vec2 p = vP.xz; float far = smoothstep(.1, 1.2, px);
      vec2 along2 = vec2(dot(p, vec2(${f1(CANAL.dir[0])}, ${f1(CANAL.dir[1])})), dot(p, vec2(${f1(-CANAL.dir[1])}, ${f1(CANAL.dir[0])})));
      vec2 g = (texture(uNoise, along2.yx / vec2(23., 41.) + vec2(uTime * .011, uTime * .017)).ba - .5) * 1.2 + (texture(uNoise, along2 / vec2(9.7, 5.1) - vec2(uTime * .023, uTime * .011)).ba - .5) * .8 * (1. - far); vec3 n = normalize(vec3(g.x * mix(.15, .012, uIce), 1., g.y * mix(.15, .012, uIce))), r = reflect(d, n); r.y = abs(r.y);
      float F = .04 + .96 * pow(1. - max(dot(-d, n), 0.), 4.); vec3 col = vec3(.006, .012, .022) + skyGrad(r) * F * 1.6;
      // the quays stand in it: their walls dark, their windows as long wavering strokes of amber
      float side = sign(r.x * ${f1(-CANAL.dir[1])} + r.z * ${f1(CANAL.dir[0])}), out_ = abs(r.x * ${f1(-CANAL.dir[1])} + r.z * ${f1(CANAL.dir[0])}), t = (${f1(CANAL.half)} - vS.y * side) / max(out_, .02), up = r.y * t; vec2 at = p + r.xz * t; float along = at.x * ${f1(CANAL.dir[0])} + at.y * ${f1(CANAL.dir[1])};
      float wall = smoothstep(54., 34., up), cel = floor(along / 3.6), hh = fract(sin(cel * 91.7 + floor(up / 4.1) * 37.3 + side * 11.) * 43758.5), lit = step(.66, hh) * smoothstep(.5, .3, abs(fract(along / 3.6) - .5)); col = mix(col, vec3(.010, .013, .022), wall * .85 * F * 1.4);
      float P = power(at); col += AMBER * F * wall * P * (mix(lit, .30, far) * 1.5 * step(6., up) + smoothstep(9., 3., abs(up - 9.)) * lampsAt(at, 2.) * 3.2);
      // the way of the moon
      vec3 m = normalize(vec3(uMoon.x, max(uMoon.y, .05), uMoon.z)); vec2 az = normalize(m.xz); float off = r.x * az.y - r.z * az.x, el = r.y - m.y; float path = exp(-pow(off / (.030 + uMoonR), 2.)) * exp(-pow(el / .16, 2.)); float glit = smoothstep(.40, .74, texture(uNoise, along2.yx / vec2(9.1, 3.7) + vec2(uTime * .02, uTime * .05)).r * .5 + texture(uNoise, along2 / vec2(5.3, 13.7) - vec2(uTime * .03, uTime * .013)).g * .5); col += uMoonC * path * (.55 + 3.2 * glit * (1. - far * .6)) * .85 * F * 2.2;
      if (uIce > .5) {
        // black ice with white cracks and blown soot on it; open water where something has fallen in
        vec4 c1 = texture(uNoise, p / 61.), c2 = texture(uNoise, p.yx / 23. + .3); float fine = 1. - smoothstep(.25, 1.4, px), crack = smoothstep(.050, .012, c1.g) * .8 + smoothstep(.045, .012, c2.g) * .5 * fine, snow_ = smoothstep(.46, .68, c1.r * .6 + c2.r * .4), rim = 0., open_ = 0.; for (int i = 0; i < 3; i++) { float q = distance(p, uHole[i].xy) + (c2.r - .5) * 9.; open_ = max(open_, smoothstep(uHole[i].z, uHole[i].z - 1.5, q)); rim += smoothstep(3.5, 0., abs(q - uHole[i].z - 1.5)) * step(.1, uHole[i].z) + smoothstep(.10, .0, abs(fract(atan(p.y - uHole[i].y, p.x - uHole[i].x) * 1.6 + c1.r * 1.4) - .5)) * smoothstep(uHole[i].z * 3.4, uHole[i].z, q) * .5; }
        vec3 white_ = vec3(.36, .39, .47) * (uAmbSky * 1.5 + uSunCol * .35 + AMBER * lampsAt(p, 1.) * power(p) * .55); col = mix(col, white_, clamp(crack * .55 + snow_ * .50 + rim, 0., .92) * (1. - open_)); col = mix(col, vec3(.004, .010, .018) + skyGrad(r) * F * .8, open_ * .9);
      }
      col += bang(vP, vec3(0., 1., 0.)) * .25; o = vec4(cityAir(col, vP, power(p)) * yonder(D), 1.);
    }
  ` });
  {
    const D = CANAL.dir, P = [], T = [], I = [], w = CANAL.half + 0.5; let i = 0;
    for (let s = CANAL.from; s <= CANAL.to; s += 30, i++) { for (const q of [-w, w]) { P.push(s * D[0] - q * D[1], WATER, s * D[1] + q * D[0]); T.push(s, q); } if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); waterMat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(g, waterMat); m.frustumCulled = false; m.renderOrder = 0.7; own.group.add(m);
  }

  // ================================================================ sky: stars, a moon as large as a clock, and the city going on for ever
  const skyMat = shader({
    depthWrite: false, uniforms: { ...L, uInv: { value: new THREE.Matrix4() } }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: POWER_GLSL + /* glsl */`
    uniform sampler2D uSky; uniform vec3 uMoon, uMoonC; uniform float uMoonR, uStars; in vec3 vD;
    float star(vec2 p, float n) { vec2 i = floor(p), f = p - i; float h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), k = fract(h * 57.3); vec2 c = vec2(.2 + .6 * h, .2 + .6 * k); float r = length(f - c); return step(n, fract(h * 91.7)) * smoothstep(.10, .0, r) * (.3 + 1.7 * k * k * k) * (.75 + .25 * sin(uTime * (1.5 + 3. * h) + h * 60.)); }
    void main() {
      vec3 d = normalize(vD); float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.)); vec3 col = skyGrad(d); float c = acos(clamp(dot(d, uMoon), -1., 1.)), R = uMoonR, near = exp(-max(c - R, 0.) * 9.);
      vec2 q = vec2(az * cos(el), el); col += vec3(.80, .88, 1.) * (star(q * 58., .78) + star(q * 29. + 7., .90) * 1.6) * uStars * .8 * smoothstep(.03, .40, d.y) * (1. - near);
      col += uMoonC * (exp(-max(c - R, 0.) * 38.) * .20 + near * .10);
      vec4 k = texture(uSky, vec2(az / ${f1(SKY_AZ)} + .5 + uTime * .0005, el / ${f1(SKY_EL)})); vec3 lit = uMoonC * (.05 + .55 * near) + uAmbSky * .55;
      float disc = smoothstep(R + uPix, R - uPix, c);
      if (disc > 0.) {      // seas, craters, a soft edge
        vec3 a = normalize(cross(uMoon, vec3(0., 1., 0.))), b = cross(a, uMoon); vec2 m = vec2(dot(d, a), dot(d, b)) / R; float z = sqrt(max(1. - dot(m, m), 0.)); vec2 s = m / (1. + z) ; float sea = smoothstep(.44, .62, texture(uNoise, s * .33 + .37).r), cr = texture(uNoise, s * 1.1 + .1).g, hi = texture(uNoise, s * 2.3).r;
        vec3 mo = uMoonC * (1.05 - .42 * sea + (hi - .5) * .35 - .10 * smoothstep(.12, .02, cr)) * (.62 + .38 * z) * 1.75; col = mix(col, mo, disc);
      }
      col = mix(col, lit * (.5 + .9 * k.r), k.a * .55 * (1. - disc * .55)); col += lit * k.b * .10;
      // far roofs, chimneys and towers, three rows of them; behind the last one works that never sleep
      for (int i = 0; i < 3; i++) {
        float f = float(i), x = az * (46. + f * -10.) + f * 17.3, j = floor(x), g = fract(x), h1_ = fract(sin(j * 91.7 + f * 13.) * 43758.5), h2_ = fract(h1_ * 57.3), h = .013 - f * .009 + .008 * h1_ + (texture(uNoise, vec2(az * .4 + f * .3, .3)).r - .5) * .024;
        h += .010 * (1. - abs(g - .5) * 2.) * step(.4, h2_); if (h2_ > .90) h += .024 * smoothstep(.10, .06, abs(g - .5)); if (h2_ > .80 && h2_ < .86) h += .034 * max(0., 1. - abs(g - .5) * 5.);
        float m = smoothstep(uPix, -uPix, el - h); vec3 r = mix(uHazeFar, uHazeNear, .30 + f * .28) * (.75 + .1 * f); r = mix(uHazeFar * 1.02, r, smoothstep(h - .034, h - .004, el)); vec2 w = vec2(x * 7., el * 460.); r *= mix(vec3(1.), vec3(.50, .60, .86), uAwake.z); float on = step(mix(.985, .88, smoothstep(.52, .64, texture(uNoise, vec2(az * 1.7 + f * .3, .7)).r)), fract(sin(dot(floor(w), vec2(12.98, 78.23)) + f) * 43758.5)) * step(.3, fract(w.x)) * step(.35, fract(w.y)) * step(el, h - .004); r += AMBER * on * (.10 + .12 * f) * smoothstep(1500., 1800., uDark.z); col = mix(col, r, m);
      }
      o = vec4(col, 1.);
    }
  ` });
  const sky = new THREE.Mesh(quad.geometry, skyMat);
  sky.frustumCulled = false; sky.renderOrder = 5; own.group.add(sky);

  // ================================================================ lamps: small stars of gas along the streets and the rails, one draw for all
  const RAIL_LAMPS = [];
  Object.keys(RAILS).forEach((k, i) => { const l = RAILS[k]; for (let s = 5; s < l.len; s += 13) { const [x, y, z, dx, , dz] = l.at(s), n = Math.hypot(dx, dz) || 1; for (const e of [-1, 1]) RAIL_LAMPS.push([x - dz / n * e * 4.1, y + 0.8, z + dx / n * e * 4.1, i, s]); } });
  const lampG = keep(new THREE.InstancedBufferGeometry());
  lampG.setIndex(quad.geometry.index); lampG.setAttribute('position', quad.geometry.attributes.position);
  { const n = plan.lamps.length + RAIL_LAMPS.length, a = new Float32Array(n * 4), b = new Float32Array(n * 2); let i = 0; for (const [x, y, z, big] of plan.lamps) { a.set([x, y, z, big ? 1.3 : 1], i * 4); b.set([-1, 0], i++ * 2); } for (const [x, y, z, k, s] of RAIL_LAMPS) { a.set([x, y, z, 0.62], i * 4); b.set([k, s], i++ * 2); } lampG.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4)); lampG.setAttribute('aWay', new THREE.InstancedBufferAttribute(b, 2)); lampG.instanceCount = n; }
  const NAMES = Object.keys(RAILS), WAY = { uWay: { value: NAMES.map(() => new THREE.Vector4(1, 0, 0, 0)) }, uGap: { value: NAMES.map(() => new THREE.Vector4(-1, -1, -1, -1)) }, uHot: { value: NAMES.map(() => new THREE.Vector4(-1e5, 1e5, 1, 0)) } }, RAIL_GLSL = `uniform vec4 uWay[${NAMES.length}], uGap[${NAMES.length}], uHot[${NAMES.length}];\n    // light of rail k at metre s. uHot: the stretch that matters now, and how bright the rest still is\n    vec4 railLit(int k, float s) { vec4 w = uWay[k], q = uGap[k], h = uHot[k]; float x = s > q.x && s < q.y || s > q.z && s < q.w ? 0. : w.x, hot = x * mix(h.z, 1., smoothstep(h.x - 40., h.x, s) * smoothstep(h.y + 40., h.y, s)); return vec4(x, hot, exp(-pow((s - w.y) / max(w.z, 1.), 2.)) * w.w, 0.); }\n`;       // for every rail: how bright, and a light that runs along it (metres, width, how strong); two stretches that are left out because the way goes elsewhere
  const lampMat = shader({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...L, ...WAY }, vertexShader: RAIL_GLSL + POWER_GLSL + /* glsl */`
    in vec4 aAt; in vec2 aWay; out vec2 vQ; out vec3 vC; out float vK;
    void main() {
      vec3 p = aAt.xyz; float D = distance(p, uCam), size = max(aAt.w * 1.9, D * uPix * 3.4), lit = power(p.xz); vec3 c = vec3(1., .50, .15);
      if (aWay.x > -.5) { vec4 R_ = railLit(int(aWay.x), aWay.y); lit = lit * R_.y + R_.z * 2.; c = mix(vec3(.16, .30, .75), vec3(1., .62, .16), smoothstep(.2, .7, R_.x)); if (R_.x < .2) lit = max(lit, .16); size *= mix(.75, 1.15, clamp(R_.y, 0., 1.)); }
      float fl = .88 + .12 * sin(uTime * 7. + aAt.x * 3.) * sin(uTime * 3.1 + aAt.z); vK = size / max(aAt.w * 1.9, .01); vC = c * lit * fl * 1.5 * exp(-D * .00055); vQ = position.xy; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      vec4 g = projectionMatrix * viewMatrix * vec4(p + normalize(uCam - p) * 1.2 + (r * position.x + u * position.y) * size, 1.); gl_Position = lit < .01 ? vec4(2.) : g;
    }
  `, fragmentShader: 'in vec2 vQ; in vec3 vC; in float vK; void main() { float r = length(vQ), a = exp(-r * r * 5.5) * .55 + smoothstep(.22, .0, r) * 2.2; a *= smoothstep(1., .75, r); o = vec4(vC * a, 0.); }' });
  const lamps = new THREE.Mesh(lampG, lampMat); lamps.frustumCulled = false; lamps.renderOrder = 6; own.group.add(lamps);
  // and between them a warm line on the rail itself, never thinner than a point of the picture: so the eye can follow where a tram will go
  const lineMat = shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...L, ...WAY }, vertexShader: RAIL_GLSL + POWER_GLSL + `
    in vec3 aT; in vec3 aR; out float vX; out vec3 vC; void main() {
      vec3 e = uCam - position; float D = length(e), w = max(1.0, D * uPix * 1.5); vec4 R_ = railLit(int(aR.x), aR.y); float k = (R_.y * R_.y * .62 + R_.z * 1.6) * power(position.xz) * uAwake.w * smoothstep(130., 330., D) * exp(-D * .0006);
      vX = aR.z; vC = vec3(1., .47, .13) * k; vec4 g = projectionMatrix * viewMatrix * vec4(position + e / D * 1.5 + normalize(cross(aT, e)) * w * aR.z, 1.); gl_Position = k < .01 ? vec4(2.) : g; }
  `, fragmentShader: 'in float vX; in vec3 vC; void main() { o = vec4(vC * exp(-vX * vX * 3.2), 0.); }' });
  { const P = [], T = [], K_ = [], I = []; NAMES.forEach((n, k) => { const l = RAILS[n], m = Math.ceil(l.len / 9); for (let i = 0; i <= m; i++) { const s = l.len * i / m, [x, y, z, dx, dy, dz] = l.at(s), b = P.length / 3; for (const e of [-1, 1]) { P.push(x, y + 0.5, z); T.push(dx, dy, dz); K_.push(k, s, e); } if (i) I.push(b - 2, b - 1, b, b - 1, b + 1, b); } });
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(K_, 3)); g.setIndex(I); const m = new THREE.Mesh(g, lineMat); m.frustumCulled = false; m.renderOrder = 5.9; own.group.add(m); m.name = 'line'; }

  // ================================================================ what stands in the city in both missions
  own.pack(props);
  const things = [], stands = [], V3 = V(0, 0, 0), Q1 = new THREE.Quaternion(), UP = V(0, 1, 0);
  function prop(name, x, y, z, yaw = 0, size = 1, still = true) {
    const m = metals.machine(own, props, name, propMat); m.userData.pos = V(x, y, z); m.userData.sand = 0; m.userData.size = size; m.userData.r = props.geo[name].boundingSphere.radius * size + props.geo[name].boundingSphere.center.length() * size;
    metals.put(m, m.userData.pos, Q1.setFromAxisAngle(UP, yaw), size); if (still) own.shadowOf(m.userData.caster, 'still');
    things.push(m); return m;
  }
  const onRail = (name, line, s, still) => { const [x, y, z, dx, , dz] = RAILS[line].at(s); return prop(name, x, y, z, Math.atan2(dx, dz), KING, still); };
  let magnetAt = V(0, 0, 0);

  // ================================================================ what the game sees of the place
  // soot like snow, close to the eye: a box of flakes that goes where the camera goes
  const flakeMat = shader({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...L, uDrift: { value: V(0, 0, 0) }, uMany: { value: 1 } }, vertexShader: /* glsl */`
    in vec4 aS; uniform vec3 uDrift; uniform float uMany; out vec2 vQ; out vec4 vC; void main() {
      vec3 B = vec3(74., 46., 74.), v = uDrift * vec3(1., 1.5 + aS.w * 1.4, 1.) + vec3(sin(uTime * .5 + aS.w * 40.), 0., cos(uTime * .4 + aS.x * 30.)) * .9, p = mod(aS.xyz * B + v - uCam, B) - B * .5 + uCam; float D = distance(p, uCam), s = max(.045 + .05 * aS.w, D * uPix * 1.2);
      vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vQ = position.xy; float a = smoothstep(4., 9., D) * smoothstep(38., 22., D) * step(aS.w, uMany) * min(1., .13 / s); vC = vec4((uAmbSky * 1.5 + uSunCol * .5 + vec3(.10, .06, .03)) * a, a) * .7; gl_Position = a < .01 ? vec4(2.) : projectionMatrix * viewMatrix * vec4(p + (r * position.x + u * position.y) * s, 1.); }
  `, fragmentShader: 'in vec2 vQ; in vec4 vC; void main() { float a = smoothstep(1., .35, length(vQ)); o = vC * a; }' });
  const flakes = (() => { const g = keep(new THREE.InstancedBufferGeometry()), n = 420, a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = (Math.sin(i * 127.1) * 43758.5453) % 1 + (Math.sin(i * 127.1) < 0 ? 1 : 0); g.setIndex(quad.geometry.index.clone()); g.setAttribute('position', quad.geometry.attributes.position.clone()); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; const m = new THREE.Mesh(g, flakeMat); m.frustumCulled = false; m.renderOrder = 7; own.group.add(m); return m; })();
  const SNOW = [0.40, 0.44, 0.54], SMOG = [0.20, 0.21, 0.27], S_ = G.S; let life = null, clock = 0, beatWas = 0, shade = false;
  const startle = (p, hard) => { for (const F of life.flocks) if (F.home.distanceTo(p) < (hard ? 240 : 420)) life.flyUp(F, V3.set(p.x, p.y, p.z), hard); };
  /** is a place on the roofs free before the rifle? */
  const clear = (p) => { for (let t = 0.12; t < 0.97; t += 0.02) if (roofAt(p[0] * t, p[2] * t) > EYE[1] + (p[1] - EYE[1]) * t + 0.5) return false; return true; };
  const chimneys = plan.houses.filter((h) => h.smoke && h.dist > 90 && h.dist < 520 && Math.abs(Math.atan2(h.x, -h.z)) < 0.75 && clear(h.smoke)).filter((_, i) => i % 5 === 0).slice(0, 13).map((h) => h.smoke);
  const run = { name: 0, s: 0, k: 0 }, DAWN = { uHorizon: lin('#ffb684', 0.92), uMidSky: lin('#7a6fa8', 0.62), uHazeFar: lin('#e0a08c', 0.62), uHazeNear: lin('#5d5486', 0.44), uGlow: V(0.95, 0.52, 0.28), uAmbSky: V(0.24, 0.23, 0.34) }; let dawn = 0, dawned = false;
  const place = {
    id: 'city', own, plan, L, rails, build, houseMat, light_: LIGHTS, evening: 'midnight', street, get light() { return light; },
    /** machines stand in the light of the streets below them, and the moon behind them draws their edges */
    streetlit(mat, k = 1, { blocks } = {}) {
      mat.uniforms = { ...mat.uniforms, ...L, uStreet: { value: k } };
      mat.fragmentShader = mat.fragmentShader.replace('void main() {', POWER_GLSL + 'uniform vec3 uMoon, uMoonC, uSpotC[6]; uniform vec4 uSpot[6]; uniform float uStreet, uGather;\nvoid main() {').replace('o = vec4(haze(col, vP), 1.);', `
        float cityP = power(vP.xz); { float st = lampsAt(vP.xz, 2.) * cityP * uStreet, up = exp(-max(vP.y - ${f1(WATER + 10)}, 0.) / 62.); col += (alb + .03) * AMBER * st * up * (.80 - .62 * N.y) * (1.5 + .8 * (1. - metal)) * mix(.5, 1., ao);
          float rim = pow(1. - max(dot(N, V), 0.), 3.) * smoothstep(-.1, .9, dot(-V, uMoon)); col += uMoonC * rim * (.10 + .16 * max(N.y, 0.)) * mix(.4, 1., ao) * (1. + 1.6 * uGather);
          // lamps that hang on the machine itself, and what the moonlit sky in front of it gives. Through the glass nothing one aims at is a black shape
          for (int i = 0; i < 6; i++) { vec3 l = uSpot[i].xyz - vP; float q = length(l), f = max(1. - q / uSpot[i].w, 0.); col += (alb * (1. - .6 * metal) + .05 + .35 * alb * metal) * uSpotC[i] * f * f * (max(dot(N, l / q), 0.) * .85 + .15) * mix(.4, 1., ao) + uSpotC[i] * .16 * f * f * pow(max(dot(reflect(-V, N), l / q), 0.), mix(60., 6., rough)) * (.2 + metal); }
          col += (alb + .02) * uAmbSky * uGather * (.55 + .45 * max(dot(N, V), 0.)) * mix(.45, 1., ao); }
        o = vec4(cityAir(col, vP, cityP), 1.);`);
      // old masonry: courses of hewn blocks, every one its own shade, rain and soot running down
      if (blocks) mat.fragmentShader = mat.fragmentShader.replace('float sun = dot(N, uSun)', `if (id == 8) { vec2 w = A.y > .5 ? vL.xz : A.x > A.z ? vL.zy : vL.xy; float row = floor(w.y / ${f1(blocks[0])}), h = fract(sin(row * 91.7) * 437.5), x = w.x / ${f1(blocks[1])} + h, r = fract(sin(dot(vec2(row, floor(x)), vec2(12.98, 78.23))) * 43758.5); vec2 j = vec2(fract(x), fract(w.y / ${f1(blocks[0])})); j = min(j, 1. - j) * vec2(${f1(blocks[1])}, ${f1(blocks[0])}); float jw = max(px * .7, .07); alb *= mix(1., .72 + .56 * r, smoothstep(1.4, .3, px)) * (1. - .6 * (1. - smoothstep(jw * .6, jw * 1.8, min(j.x, j.y))) * min(1., .16 / jw)); alb *= 1. - .45 * smoothstep(.46, .74, texture(uNoise, vec2(w.x / 9., w.y / 90.)).r) * (1. - A.y); alb = mix(alb, vec3(.46, .49, .56), smoothstep(.5, .9, N.y) * .6); }
      float sun = dot(N, uSun)`);
      return mat;
    },
    /** what falls lands on roofs, and roofs hide what is behind them */
    ground: (x, z) => { const s = x * CANAL.dir[0] + z * CANAL.dir[1]; return s > CANAL.from && Math.abs(x * -CANAL.dir[1] + z * CANAL.dir[0]) < CANAL.half ? WATER - 30 : roofAt(x, z); }, WAY: WAY.uWay.value, HOT: WAY.uHot.value, railNames: Object.keys(RAILS),
    /** how the way of the trams is set: 1 golden, 0 dark blue */
    way(name, k) { place.WAY[NAMES.indexOf(name)].x = k; },
    /** stretches [from, to] of a rail that nobody uses now */
    gap(name, a, b) { WAY.uGap.value[NAMES.indexOf(name)].set(a ? a[0] : -1, a ? a[1] : -1, b ? b[0] : -1, b ? b[1] : -1); },
    /** the stretch of a rail that matters now, in metres; rest: how bright everything else on it still is. Without numbers: all of it */
    hot(name, a = -1e5, b = 1e5, rest = 1) { WAY.uHot.value[NAMES.indexOf(name)].set(a, b, rest, 0); },
    /** a light runs along a rail: the way has just been set */
    run(name, s) { place.WAY[run.name].w = 0; Object.assign(run, { name: NAMES.indexOf(name), s, k: 1 }); },
    /** the clock goes through the old bridge, and it stays broken */
    breakBridge(now) { rails.oldB.userData.off = true; rails.oldB.visible = false; if (now) shadow.stale = true; else shade = true; }, mendBridge() { rails.oldB.userData.off = false; shadow.stale = true; shade = false; },      // in the middle of the game the shadows are drawn anew at the next look through the glass: that picture has room for it
    /** where a golden bell stands: on the ridge that lies closest to a place and that the rifle can see. The bell hangs 3.9 m over its feet */
    perch(x, z) { const r = plan.houses.filter((h) => h.ridge && Math.hypot(h.x - x, h.z - z) < 90).map((h) => h.ridge[0].map((v, i) => (v + h.ridge[1][i]) / 2)).filter(clear).sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z))[0]; return r ? [r[0], r[1] + 4.3, r[2]] : [x, roofAt(x, z) + 4, z]; },
    /** something has gone through the ice. k: 0 .. 2, r: how large the hole is */
    hole(k, x, z, r) { L.uHole.value[k].set(x, z, r); },
    /** as if nobody had ever fought here: bridge, ice, lamps, rails and sky. The game asks for it before another mission begins in the same place */
    whole() { place.mendBridge(); for (let k = 0; k < 3; k++) place.hole(k, 0, 0, 0); dawn = 0; place.beat = null; Object.assign(run, { k: 0 }); for (const w of place.WAY) w.set(1, 0, 0, 0); for (const g of WAY.uGap.value) g.set(-1, -1, -1, -1); for (const h of WAY.uHot.value) h.set(-1e5, 1e5, 1, 0); L.uDark.value.set(END[0], END[1], 3000, 60); for (let i = 0; i < 6; i++) place.spot(i, V3.set(0, -9999, 0), 1, 0, 0, 0); },
    /** 0..1: the first light after a long night */
    dawn(k) { dawn = k; },
    magnet: (out) => out.copy(magnetAt), reachTo(r) { place.wantReach = r; }, prop, things,
    /** the light of the city: how many metres around the works it still reaches */
    set reach(r) { L.uDark.value.z = r; }, get reach() { return L.uDark.value.z; },
    ledge: { colours: [[0.20, 0.215, 0.25], [0.29, 0.31, 0.35], [0.17, 0.16, 0.18], [0.40, 0.42, 0.47], [0.13, 0.20, 0.19], [0.24, 0.22, 0.22]], cover: 0.85, lichen: 0.10, wet: 0.35 },
    sounds: () => ({}),
    setLight(name) {
      light = LIGHTS[name] || LIGHTS.midnight;
      core.setLight(light);
      L.uMoon.value.copy(light.moon); L.uMoonC.value.copy(light.moonC); L.uMoonR.value = light.moonR; L.uStars.value = light.stars; L.uSoot.value = light.soot; L.uAwake.value.set(...light.awake, light.far, light.line); L.uIce.value = light.ice || 0;
      shadow.stale = true;
    },
    /** a shot that hits nothing: snow and soot come off the roof and slide down into the street */
    splash(p) {
      const { fx, R } = G, y = place.ground(p.x, p.z), up = R() * 3; for (let i = 0; i < 9; i++) fx.blow(p.x + (R() - 0.5) * 3, p.y + 0.6, p.z + (R() - 0.5) * 3, (R() - 0.5) * 7, 2 + R() * 6, 2 + (R() - 0.5) * 7, 0.7 + R(), 1.8, 1.3 + R(), SNOW, { alpha: 0.75, fall: 5, drag: 1.2 });
      if (p.y > y - 6 && y > street(p.x, p.z) + 8) { life.slide(p.clone ? p : V3.copy(p), { rgb: SNOW, stone: 0, big: 1.5 + up * 0.2, long: 2.4, wide: 1.6, soft: 0.85, fast: 1.3 }); }
      startle(p, true);
    },
    /** something large has shaken the ground there: snow falls from a few roofs, birds fly up */
    shake(p, k = 1) { for (let i = 0; i < 2 + 3 * k; i++) { const a = G.R() * TAU, r = 30 + G.R() * 70, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = place.ground(x, z); if (y > street(x, z) + 10) life.slide(V3.set(x, y, z), { rgb: SNOW, stone: 0, big: 1.8, long: 2.4, soft: 0.75, fast: 1.4 }); } startle(p, false); },
    /** the birds fly up, all of them. When the clock strikes they are back on their ridge before the next stroke */
    toll() { for (const F of life.flocks) { life.flyUp(F, F.home, false); for (const o of F.all) o.away = 2.0 + 1.4 * o.seed; } }, startle: (p) => startle(p, true),
    /** the chimneys smoke in time: once for every beat */
    puff() { for (const [x, y, z] of chimneys) if (G.R() < 0.8) G.fx.blow(x, y, z, S_.wind * 0.6 + (G.R() - 0.5), 2.6, (G.R() - 0.5), 0.8, 1.25, 5.5, SMOG, { alpha: 0.42, rise: 2.4, drag: 0.35 }); },
    /** beats of the clock that everything keeps time by; whoever has a better clock sets it */
    beat: null, life: null,
    step(w, time, wind) { clock += w; if (!place.beat) { const b = Math.floor(clock / 1.5); if (b !== beatWas) { beatWas = b; place.puff(); } } life.step(w, wind); flakeMat.uniforms.uDrift.value.x += w * (0.7 * wind + 0.3); flakeMat.uniforms.uDrift.value.y -= w; if (run.k > 0) { run.k = Math.max(0, run.k - w * 0.55); run.s += w * 190; place.WAY[run.name].set(place.WAY[run.name].x, run.s, 26, run.k); } },
    sky(inverse) { skyMat.uniforms.uInv.value = inverse; },
    wantsMirror: () => false,
    /** up to six lamps that shine on machines: place, reach, colour. The mission sets them once a picture */
    spot(i, p, reach, r, g, b) { L.uSpot.value[i].set(p.x, p.y, p.z, reach); L.uSpotC.value[i].set(r, g, b); },
    look(glass, frame) {
      // a glass gathers light: on a phone in a park the night must stay readable through it
      const g = glass ? 1 : 0, c = light.colours; L.uGather.value = 0.35 + 1.15 * g; U.uAmbSky.value.copy(c.uAmbSky).multiplyScalar(1 + 0.75 * g); U.uSunCol.value.copy(c.uSunCol).multiplyScalar(1 + 0.45 * g); G.post.FX.uExp.value = light.exposure * (1 + 0.16 * g);
      if (dawn > 0 || dawned) { for (const n in DAWN) (n === 'uAmbSky' ? U[n].value : U[n].value.copy(c[n])).lerp(DAWN[n], dawn); dawned = dawn > 0; }
      for (const m of things) { const o = m.userData, D = o.pos.distanceTo(cam.position); m.visible = core.seen(o.pos, o.r, glass); m.geometry = D * U.uPix.value * core.view.DPR < 0.16 * tier.near * Math.max(o.size, 1) ** 0.5 ? o.near : o.far; }
      for (const m of parts) if (!m.userData.off) m.visible = m.userData.all || core.shown(m.geometry, glass);
      if (shade && glass) { shade = false; shadow.stale = true; }
      flakes.visible = !glass; life.look(glass, frame); },
    dispose() {
      G.rifle?.setLedge?.();
      life.dispose();
      shadow.area = area;
      own.dispose();
    },
  };
  G.rifle?.setLedge?.(place.ledge);
  life = place.life = createLife(G, place, cityLife(plan, { clear, midnight: () => light === LIGHTS.midnight, beat: () => place.beat ? place.beat() : clock / 1.5 }));
  const propMat = place.streetlit(metals.metal(own, {}), 1.5); propMat.uniforms.uKit = metals.kitWith({ 2: ['#2c5a50', 0.25, 0.46], 10: ['#171c22', 0.5, 0.44], 8: ['#565c68', 0, 0.82], 1: ['#b98436', 1, 0.3], 12: ['#08090c', 0, 0.8] });
  prop('beacon', HILL.x, HILL.top - 1, HILL.z); for (const [x, z, r] of WORKS) prop('holder', x, street(x, z) - 1, z, x, r);
  onRail('gate', 'gate', RAILS.gate.len / 2); onRail('watertower', 'tower', RAILS.tower.len / 2); { const m = onRail('crane', 'crane', RAILS.crane.len / 2); const p = m.userData.pos; magnetAt = V(p.x, p.y + 34, p.z); prop('magnet', p.x, p.y + 34, p.z, 0, KING, false); }
  { const [x, y, z, dx, , dz] = RAILS.short.at(RAILS.short.len); prop('buffer', x, y, z, Math.atan2(dx, dz), KING); }
  return place;
}
