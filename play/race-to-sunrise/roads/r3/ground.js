// GLSL that goes into the shared shaders of the road and of the walls beside it (openings SURFACE and SIDE of ../../shaders.js), and the walls themselves as cross sections.
import { AT, CUT } from './shape.js';
import { glf } from '../../util.js';
import { NIGHT } from './look.js';

/** Cross sections, right hand side: [metres out from the wall line, height, material of the piece that follows]. */
export const WALL = {
  stone: [[0, -0.05, 20], [0.05, 0.50, 20], [0.10, 0.62, 21], [0.52, 0.64, 21], [0.60, 0.50, 20], [0.66, -0.7, 20]],                                                 // dry stone, knee high, mossy on top
  plough: [[0, -0.05, 22], [0.12, 0.42, 22], [0.42, 0.86, 22], [0.95, 1.12, 22], [1.7, 1.02, 22], [2.7, 0.35, 22], [3.6, -0.5, 22]],                                        // what the snow plough left
  court: [[0, -0.05, 20], [0.02, 0.13, 21], [0.30, 0.15, 25], [14.6, 0.17, 20], [14.8, -1.2, 20]],                                                                         // the village: a kerb and flagstones up to the houses
  hill: [[0, -0.1, 23], [0.06, 0.95, 23], [0.12, 6.9, 23]],                                                                                                                // the back wall of the gallery
  parapet: [[0, -0.05, 24], [0.02, 0.66, 21], [-0.05, 0.70, 21], [-0.05, 0.86, 21], [0.62, 0.88, 21], [0.62, 0.72, 21], [0.55, 0.68, 24], [0.60, -1.3, 24]],                    // the bridge in the clouds
  basin: [[0.02, -0.05, 20], [0.05, 0.50, 21], [0.42, 0.52, 20], [0.46, 0.05, 27], [CUT.gap - 0.46, 0.05, 20], [CUT.gap - 0.42, 0.52, 21], [CUT.gap - 0.05, 0.50, 20], [CUT.gap - 0.02, -0.05, 20]],     // the pool the water falls into, between road and passage
};

export const SURFACE = NIGHT + /* glsl */`
uniform sampler2D uRoadL; uniform vec2 uRoadAt;
float glint(vec2 p) { float h = h21(floor(p)); vec2 f = fract(p) - .5 - .5 * (fract(h * vec2(5170., 9110.)) - .5); return step(.988, h) * smoothstep(.26, .04, length(f)); }                       // a crystal of snow that catches the light: small and round
void surface(vec2 q, float s, float l, float hw, float D, vec4 n0, vec4 n1, vec4 n2, vec4 n3, inout vec3 alb, inout float pud, inout float mk, inout vec2 g) {
  float px = fwidth(l), a = abs(l), old = step(s, 92.) + step(${glf(AT.finish)}, s) * step(s, ${glf(AT.finish + 5.4)}), fine = exp(-D * .09), wear = smoothstep(.16, .48, n1.g + n2.r * .5);
  float line = smoothstep(.065 + px, .065 - px * .5, abs(a - (hw - .42))) + smoothstep(.07 + px, .07 - px * .5, a) * step(fract(q.y / 12.), .38); mk = mix(sat(line) * wear * .85, mk, sat(old));
  // coarse mountain asphalt: tarred seams, patches, a pale middle where nobody drives, moss and needles towards the walls
  float patch_ = step(.70, h21(floor(vec2((l + 3.) / 3.4, q.y / 9.)))) * exp(-D * .02), crack = smoothstep(.030, .0, abs(n1.r - .5)) * step(.45, n3.r) * fine; alb = mix(vec3(.021, .022, .026), vec3(.034, .034, .036), smoothstep(.35, .7, n2.r)) * (.70 + .65 * n0.r * fine + .12) * (1. - .28 * patch_) * (1. - .55 * crack); alb = mix(alb, vec3(.24, .235, .22) * (1. + .9 * step(hw - 1.2, abs(l))), mk * .80);
  float side = smoothstep(hw - 1.7, hw - .1, a + (n1.r - .5) * 1.3), litter = smoothstep(.52, .70, n2.r * .55 + n0.g * .28 + side * .34); alb = mix(alb, mix(vec3(.060, .040, .020), vec3(.030, .046, .018), smoothstep(.44, .68, n3.r) * smoothstep(.12, .75, side)) * (.5 + .9 * n0.r), litter * .80 * (1. - step(${glf(AT.viaduct)}, s) * .8)); mk *= 1. - litter * .8; pud *= (1. - litter * .7) * (.72 - .5 * uDawn);
  // snow: thin at first, then a white road with dark lines where wheels have been
  float sn = snowAt(s); if (sn > .002) {
    float full = smoothstep(.45, .95, sn), t = min(abs(a - 1.15), abs(a - 2.85)) + (n2.r - .5) * .55, track = smoothstep(.46, .12, t), cov = smoothstep(.0, .22, sn * 1.35 - (1. - n2.r * .7 - n1.r * .3) * .9 + side * .5 - track * .5 * (1. - full)), grain = n0.r * fine;
    vec3 sc = mix(vec3(.30, .355, .46), vec3(.41, .455, .53), n1.r) * (.80 + .28 * grain), ice = vec3(.115, .140, .190) * (.75 + .5 * n1.r) * (1. - .30 * smoothstep(.5, .1, abs(fract(q.y * 2.6 + n1.r) - .5)) * fine); sc = mix(sc, ice, track * mix(.55, .92, smoothstep(.35, .62, n3.r + n2.r * .3)));      // wheels press the snow into dark ice
    alb = mix(mix(alb, vec3(.036, .040, .050), sn * .8), sc, cov); mk *= 1. - cov; pud *= 1. - cov; g += (n1.ba - .5) * 1.1 * cov * exp(-D * .03); alb += vec3(.3, .36, .5) * glint(q * 21.) * cov * smoothstep(11., 2., D) * .8;
  }
  vec2 b = texture(uRoadL, vec2((s - uRoadAt.x) * uRoadAt.y, (l + 16.) / 32.)).rg;
  alb *= mix(.62, 1., b.g) * (1. + 1.15 * b.r * uMoon.w * (1. - .4 * sn)) * mix(1., .55 + .45 * b.r, uDawn);                                     // moonlight between the shadows of the trees
}`;

export const SIDE = NIGHT + /* glsl */`
uniform float uFall;
float glint(vec2 p) { float h = h21(floor(p)); vec2 f = fract(p) - .5 - .5 * (fract(h * vec2(5170., 9110.)) - .5); return step(.988, h) * smoothstep(.26, .04, length(f)); }
void sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g) {
  vec3 P = uCam - V * D; float sn = snowAt(s), fine = exp(-D * .05), a = abs(l); vec4 k = texture(uNoise, vec2(s, v * 1.3) / 1.3); float sd = sign(l);
  if (m == 20 || m == 21 || m == 24) {                                                                 // stones: rough ones laid without mortar, or hewn blocks
    vec2 q = m == 24 ? vec2(s / 1.2, h / .44) : m == 21 ? vec2(s / .85, a * 1.1) : vec2(s / .62, h / .27); float r = floor(q.y); q.x += .5 * mod(r, 2.) + .37 * h11(r + 3.); vec2 f = abs(fract(q) - .5), id = floor(q); float j = smoothstep(.5, .42, f.x) * smoothstep(.5, .36, f.y);
    alb = mix(vec3(.085, .088, .10), vec3(.215, .205, .20), h21(id + 7.)) * (.55 + .8 * k.r) * mix(1., mix(.28, 1., j), exp(-D * .022)); float moss = smoothstep(.52, .72, n2.r * .55 + (m == 21 ? .22 : .02) + n.g * .22); alb = mix(alb, mix(vec3(.030, .056, .020), vec3(.060, .090, .030), k.r), moss * .85 * (1. - sn) * (1. - .7 * uDawn));
    float cap = smoothstep(.42, .62, sn + (N.y - .75) * .8 + (n.r - .5) * .3) * sn + uDawn * .55 * smoothstep(.45, .7, n2.r) * step(.6, N.y); alb = mix(alb, vec3(.68, .75, .89), cap);
  } else if (m == 22) {                                                                                // ploughed snow: layers, lumps, a dirty foot
    float lay_ = texture(uNoise, vec2(s / 26., h * .9)).r; alb = mix(vec3(.50, .58, .76), vec3(.78, .84, .94), smoothstep(.2, .75, k.r * .4 + lay_ * .6)) * mix(.55, 1., smoothstep(-.05, .45, h + (n.r - .5) * .4)); N = normalize(N + vec3(k.b - .5, .2, k.a - .5) * .8 * fine); alb *= smoothstep(-.2, .3, sn + .3);
    g += vec3(.6, .75, 1.) * glint(vec2(s, v) * 24.) * smoothstep(12., 3., D) * dot(uAmb + G, vec3(.33)) * .8;
  } else if (m == 23) { float j = smoothstep(.03, .0, abs(fract(s / 8. + .5) - .5) * 8. - .05) + smoothstep(.03, .0, abs(fract(h / 1.6) - .5) * 1.6), run = texture(uNoise, vec2(s / 1.9, h / 17.)).r; alb = vec3(.14, .15, .17) * (.5 + .7 * n2.r) * (1. - .45 * sat(j)) * mix(1., .55, smoothstep(.5, .75, run)); alb = mix(alb, vec3(.62, .70, .86), smoothstep(.35, .0, h) * smoothstep(.3, .6, n.r) * .8); }
  else if (m == 25) {                                                                                  // flagstones of the village, damp: lamps shine in them
    vec2 q = vec2(s / 1.7, a / 1.25); float r = floor(q.y); q.x += .43 * mod(r, 2.) + .3 * h11(r); vec2 f = abs(fract(q) - .5), id = floor(q); float j = smoothstep(.5, .465, f.x) * smoothstep(.5, .455, f.y); alb = mix(vec3(.060, .060, .070), vec3(.125, .115, .110), h21(id)) * (.6 + .7 * n.r) * mix(1., mix(.4, 1., j), exp(-D * .02));
    float F = pow(1. - sat(dot(N, V)), 4.), w = smoothstep(.40, .62, n2.r); vec3 R = reflect(-V, N); g = (skyBase(R) * .4 + G * .25 + (wallTap(s - 2.6, .12, l > 0. ? 1. : 0.) + wallTap(s + .9, .14, l > 0. ? 1. : 0.) + wallTap(s + 2.6, .2, l > 0. ? 1. : 0.)) * .09) * (.05 + .6 * F) * (.35 + .65 * w);
  } else if (m == 27) {                                                                                // the boiling pool under the fall
    float t = uTime, fall = smoothstep(${glf(AT.fall - 46)}, ${glf(AT.fall - 30)}, s) * smoothstep(${glf(AT.fall + 46)}, ${glf(AT.fall + 30)}, s); float b1 = texture(uNoise, vec2(s / 3.1, a / 2.3 - t * .9)).r, b2 = texture(uNoise, vec2(s / 1.3 + t * .4, a / 1.1 + t * .7)).r, foam = smoothstep(.42, .66, b1 * .55 + b2 * .45 + fall * .22); vec3 R = reflect(-V, normalize(vec3(b1 - .5, 1.4, b2 - .5)));
    alb = mix(vec3(.012, .022, .028), vec3(.55, .68, .78), foam); g = skyBase(vec3(R.x, abs(R.y), R.z)) * (.10 + .35 * foam) + uMoonL * uMoon.w * foam * .22;
  }
  g += alb * (heads(P, N, .35) + uMoonL * uMoon.w * sat(dot(N, uMoon.xyz) * .8 + .2) * .55);
}`;
