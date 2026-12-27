// GLSL that goes into the shared shaders of the road and of the walls beside it (openings SURFACE and SIDE of ../../shaders.js), and the walls themselves as cross sections.
import { AT, CUT } from './shape.js';
import { glf } from '../../util.js';
import { FOREST, BARKS } from './look.js';

/** Cross sections, right hand side: [metres out from the wall line, height, material of the piece that follows]. */
export const WALL = {
  log: [[0.02, -0.05, 20], [-0.02, 0.22, 20], [0.05, 0.44, 20], [0.20, 0.56, 20], [0.40, 0.56, 20], [0.55, 0.44, 20], [0.60, 0.10, 20], [0.60, -0.5, 20]],                       // a trunk that lies beside the road
  low: [[0, -0.05, 21], [0.04, 0.86, 21], [0.12, 0.94, 21], [0.24, 0.94, 21], [0.30, 0.86, 21], [0.30, 0.60, 21]],                                                       // top beam of the wooden bridge
  beam: [[0, 0.34, 21], [0.02, 0.60, 21], [0.16, 0.60, 21], [0.16, 0.34, 21]],                                                                                            // lower beam
  rail: [[0, 0.86, 21], [0.0, 1.10, 21], [0.17, 1.10, 21], [0.17, 0.86, 21]],                                                                                             // upper beam
  edge: [[-0.35, -0.02, 21], [-0.33, 0.13, 21], [0.55, 0.13, 21], [0.56, -0.42, 21], [-0.35, -0.46, 21]],                                                                 // the curb of the deck and its side
};

const planks = `smoothstep(${glf(AT.rim - 8)}, ${glf(AT.rim - 4)}, s)`;
export const SURFACE = FOREST + /* glsl */`
void surface(vec2 q, float s, float l, float hw, float D, vec4 n0, vec4 n1, vec4 n2, vec4 n3, inout vec3 alb, inout float pud, inout float mk, inout vec2 g) {
  float px = fwidth(l), a = abs(l), old = step(s, 92.) + step(${glf(AT.finish)}, s) * step(s, ${glf(AT.finish + 5.4)}), fine = exp(-D * .09), wear = smoothstep(.16, .48, n1.g + n2.r * .5); vec3 P = uCam; 
  float line = smoothstep(.065 + px, .065 - px * .5, abs(a - (hw - .42))) + smoothstep(.07 + px, .07 - px * .5, a) * step(fract(q.y / 12.), .38); mk = mix(sat(line) * wear * .85, mk, sat(old)); float side = smoothstep(hw - 2.2, hw - .2, a + (n1.r - .5) * 1.5), wood = ${planks}, tube = step(${glf(CUT.from - 8)}, s) * step(s, ${glf(CUT.to + 8)}) * step(hw + .3, l * ${glf(CUT.side)});
  if (wood < .999) {                                                                       // an old jungle road: patched asphalt, red mud pressed into it, leaves the rain has brought down
    float patch_ = step(.72, h21(floor(vec2((l + 3.) / 3.4, q.y / 9.)))) * exp(-D * .02), crack = smoothstep(.030, .0, abs(n1.r - .5)) * step(.45, n3.r) * fine; alb = mix(vec3(.020, .021, .021), vec3(.036, .034, .031), smoothstep(.35, .7, n2.r)) * (.70 + .65 * n0.r * fine + .12) * (1. - .28 * patch_) * (1. - .55 * crack); alb = mix(alb, vec3(.26, .25, .21) * (1. + .9 * step(hw - 1.2, a)), mk * .80);
    float mud = smoothstep(.55, .85, n2.r * .5 + n1.g * .22 + side * .55); alb = mix(alb, mix(vec3(.075, .034, .014), vec3(.130, .062, .024), n1.r) * (.7 + .5 * n0.r), mud * .75); mk *= 1. - mud * .7; pud *= 1. - mud * .5;
    if (uFine > .5) { vec2 c = q * vec2(1.9, 1.5), id = floor(c); float h = h21(id), on = step(.80 - side * .35, h); vec2 f = fract(c) - .5 - .45 * (fract(h * vec2(517., 911.)) - .5); float an = h * 40., ca = cos(an), sa = sin(an); f = vec2(ca * f.x - sa * f.y, sa * f.x + ca * f.y); float leaf = smoothstep(.0, -.05, abs(f.y) * 2.2 + f.x * f.x * 3.2 - .13 - .06 * fract(h * 77.)) * on * smoothstep(34., 14., D); vec3 lc = mix(vec3(.17, .105, .022), mix(vec3(.050, .100, .018), vec3(.20, .055, .016), step(.75, fract(h * 53.))), step(.45, fract(h * 31.))); alb = mix(alb, lc * (.75 + .5 * step(0., f.y)), leaf * .92); mk *= 1. - leaf; pud *= 1. - leaf * .7; }
    if (tube > .5) { alb = mix(vec3(.070, .036, .016), vec3(.150, .085, .036), n1.r * .6 + n0.r * .4); mk = 0.; pud *= .25; }                                            // mulch inside the hollow trunk
    if (s > ${glf(AT.ford - 14)} && s < ${glf(AT.fordEnd + 14)}) { float w = smoothstep(${glf(AT.ford - 9)}, ${glf(AT.ford + 5)}, s + (n1.r - .5) * 5.) * smoothstep(${glf(AT.fordEnd + 9)}, ${glf(AT.fordEnd - 5)}, s + (n1.g - .5) * 5.); vec4 r1 = texture(uNoise, vec2(q.x - uTime * 1.5, q.y) / vec2(4.6, 2.6)), r2 = texture(uNoise, vec2(q.x - uTime * 2.4, q.y) / vec2(1.6, .9) + .4); float foam = smoothstep(.62, .80, r1.r * .5 + r2.r * .5); alb = mix(alb, mix(vec3(.016, .022, .015), vec3(.20, .22, .19), foam), w); mk *= 1. - w; pud = mix(pud, .93 - foam * .5, w); g += ((r1.ba - .5) * 2.4 + (r2.ba - .5) * 1.6 * fine) * w; }      // the ford: the river runs over the road, from left to right
  }
  if (wood > .001) {                                                                       // planks across the road, worn pale where wheels run
    float wd = .34, y = q.y / wd, id = floor(y), f = fract(y) - .5, r1 = h11(id * 1.7 + 3.), r2 = h11(id * 3.1 + 11.), aa = fwidth(y), gap = smoothstep(.5 - .035 - aa, .5 - .02, abs(f)) * exp(-D * .016), seamAt = (r1 - .5) * hw * 1.1, seam = smoothstep(.03 + px, .0, abs(l - seamAt)) * exp(-D * .05); vec4 gr = texture(uNoise, vec2(l / 2.1 + r1 * 9., q.y / .21)), kn = uFine > .5 ? texture(uNoise, vec2(l / 1.1 + r2 * 5., q.y / .8 + r1)) : vec4(.5);
    float rut = exp(-pow((min(abs(a - 1.3), abs(a - 3.1)) - .0) * 1.6, 2.)); vec3 pl = mix(vec3(.088, .058, .034), vec3(.270, .195, .120), r1 * r1 * .75 + gr.r * .35) * (.60 + .66 * gr.g) * (.84 + .32 * r2); pl = mix(pl, vec3(.235, .190, .135), rut * .45); pl = mix(pl, vec3(.050, .082, .022), smoothstep(.56, .76, n2.r * .5 + n1.g * .2 + side * .42) * .8 * (1. - rut * .7)); pl *= .86 + .28 * kn.g;
    float nail = smoothstep(.030, .016, length(vec2(a - hw * .62, f * wd * 1.) - vec2(0., .0))) * exp(-D * .10); pl *= (1. - .86 * gap) * (1. - .6 * seam) * (1. - .7 * nail); alb = mix(alb, mix(pl, vec3(.44, .40, .32), mk * .62), wood); g = mix(g, vec2(gr.b - .5, (gr.a - .5) + f * .5) * .7 * fine, wood); pud *= 1. - wood * (1. - gap) * .55;
  }
  // sun through the leaves lies in spots on the road
  { vec3 dir = normalize(vP - uCam); vec3 p = uCam + dir * D; float sunny = leaves(p, s); alb *= 1. + 0. * P.x; alb *= mix(1., mix(.30, 1.25, sunny) * uBack, sat(dot(uSunF, vec3(.4)))); }
}`;

export const SIDE = FOREST + BARKS + /* glsl */`
void sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g) {
  vec3 P = uCam - V * D; float fine = exp(-D * .05);
  if (m == 20) { float e, piece = floor(s / 9.), r = h11(piece + 5.); alb = barkColour(vec2(v * 1.3, s) + r * 17., P, N.y * .34 + (r - .5) * .16, .05, D, e); float cut = smoothstep(.12, .05, abs(fract(s / 9.) - .5) * 9. - 4.36); alb *= 1. - .75 * smoothstep(4.40, 4.47, abs(fract(s / 9.) - .5) * 9.); g += skyBase(vec3(0., 1., 0.)) * .02 * sat(N.y) * uWetK(); }
  else if (m == 21) { float gr = texture(uNoise, vec2(s / 2.3, v / .19 + .4)).r, big = texture(uNoise, vec2(s / 7.1, v / 1.3)).r; alb = mix(vec3(.080, .050, .028), vec3(.215, .150, .092), gr * .6 + big * .4) * (.7 + .5 * n.r); alb = mix(alb, vec3(.045, .078, .020), smoothstep(.56, .74, n2.r * .55 + n.g * .3 + N.y * .12) * .8); alb *= 1. - .6 * smoothstep(.03, .0, abs(fract(s / 6.) - .5) * 6.) * fine; }
  alb *= mix(1., mix(.35, 1.2, leaves(P, s)) * uBack, sat(dot(uSunF, vec3(.4)))); g += flies(P, s) * alb * 1.2 + heads(P, N, .3) * alb * .6;
}`.replace('uWetK()', 'sat(uHaze.x * 260.)');
