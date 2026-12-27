// The slate of the fjord as the scope shows it: the same rock and the same colours as rockMat in fjord.js, but cut finely (fine.js): slanting sheets that stand out and throw shadows, wet edges that catch the light,
// tufts of moss, quartz with a sharp rim. It only ever runs inside the round glass, so a pixel may cost more here.
import { FINE_GLSL, GRAIN_GLSL, RELIEF_GLSL, KEEP_GLSL, ROUND_GLSL, WALL_GLSL } from './fine.js';
import { f1 } from './core.js';

const SIZE = 36, S2 = `vec2(${f1(SIZE)})`;   // metres of wall in one picture of the sheets
/** heights of two sizes of sheets in one picture (t: the slate) */
export const sheetPicture = 'uniform sampler2D t; void main() { o = vec4(clamp(texture(t, vUv).b * 1.3 * .74 + texture(t, vUv * 3. + .13).b * 1.3 * .26, 0., 1.)); }';

/** the source for own.shader(); uniforms: those of rockMat and uStones, uRays. storm: its light functions. dip: how the beds lean. sea: height of the water, px: width of uStones */
export const glassSlate = (uniforms, storm, dip, sea, px) => ({
  uniforms, vertexShader: /* glsl */`
    uniform vec4 uQ; uniform sampler2D uSlate; out vec4 vP, vN; out vec3 vB; out vec4 vC;
    ${FINE_GLSL}${ROUND_GLSL}${KEEP_GLSL}
    float bed(vec3 p) { return dot(p.xz, vec2(${dip.map(f1).join(', ')})) + (textureLod(uNoise, p.xz / 530., 1.).r - .5) * 26. + (textureLod(uNoise, p.xz / 83. + p.y / 310., 2.).r - .5) * 5.; }
    // how far a point stands out, in metres: bulges, and the edges of the thick beds. Nothing on flat ground: there things stand
    float shape(vec3 p, vec3 n) {
      float side = n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4), steep = 1. - smoothstep(.50, .80, n.y), y = p.y + bed(p); vec2 a = vec2(p.z + p.x * .3, y), b = vec2(p.x - p.z * .3, y);
      #define BOTH(k, o, l) mix(textureLod(uNoise, b / k + o, l), textureLod(uNoise, a / k + o, l), side)
      float s = (BOTH(vec2(57., 29.), .3, 3.).r - .5) * 4.6 + (BOTH(vec2(19., 8.7), .7, 3.).r - .5) * 2.4 + (mix(textureLod(uSlate, b / ${S2} + .57, 4.2).b, textureLod(uSlate, a / ${S2} + .2, 4.2).b, side) - .32) * 3.2;
      return keep_(s) * steep;
    }
    void main() {
      vec4 aN = FINE(aN0, aN1, aN2), aC = FINE(aC0, aC1, aC2); vec3 n = normalize(aN.xyz), p = rounded(FINE(aP0, aP1, aP2).xyz, .8 * (1. - smoothstep(.82, .95, n.y)), .45 / uQ.w) * uQ.w + uQ.xyz, t = normalize(vec3(n.z, 0., -n.x) + 1e-4), b = cross(t, n);
      float k = smoothstep(.36, .10, distance(p, uCam) * uPix), h = shape(p, n), e = 1.2;
      vN = vec4(n - (t * (shape(p + t * e, n) - h) + b * (shape(p + b * e, n) - h)) / e * k * .85, aN.w); p += n * h * k;
      vP = vec4(p, bed(p)); vB = n; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  `, fragmentShader: storm + /* glsl */`
    uniform sampler2D uSlate, uCeil; uniform vec4 uSheet; uniform float uSlit; in vec4 vP, vN; in vec3 vB; in vec4 vC;
    ${RELIEF_GLSL}${WALL_GLSL}${GRAIN_GLSL}
    vec3 ceil_(vec3 c, vec3 p, float h) {   // the peaks stand in the cloud
      vec2 q = vec2(p.x * .8 + p.z * .6 + uTime * 5., p.y * 1.3 + uTime * .8); float g = texture(uCeil, q / 2300.).g, g2 = texture(uCeil, q / 800. + .3).g;
      return mix(c, uAmbSky * mix(.16, .36, g * .6 + g2 * .4) + uHazeNear * .34 + vec3(.40, .52, .75) * uSheet.w * .10, smoothstep(120., 310., h + (g - .5) * 190. + (g2 - .5) * 60.) * .985);
    }
    float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (3.1416 * d * d); }
    void main() {
      vec3 p = vP.xyz, G = normalize(vN.xyz), e = p - uCam, dx = dFdx(p), dy = dFdy(p); float D = length(e), px = D * uPix; vec3 d = e / D, V = -d, W = normalize(vB * .75 + G * .5);
      float h = p.y - ${f1(sea)}, w2 = 1. - smoothstep(.10, .45, px), w3 = 1. - smoothstep(.05, .20, px), w4 = 1. - smoothstep(.02, .08, px);
      vec4 big = texture(uNoise, p.xz / 530.), mid = texture(uNoise, p.xz / 83. + p.y / 310.), t1 = texture(uNoise, p.xz / 27.), t2 = texture(uNoise, p.xz / 5.9 + p.y / 9.), t3 = grain(p, 5.3), t4 = dustOf(p.zxy, 1.7);
      float steep = 1. - smoothstep(.50, .80, W.y + (t2.r - .5) * .3), y = p.y + vP.w; Wall w = wall(p, dx, dy, d, W, G, steep, vP.w, 2.6, ${S2}, vec2(.2), ${f1(px)}, px);
      vec4 c2 = on(uSlate, w, ${S2}, vec2(.2)), c3 = on(uSlate, w, vec2(10.7), vec2(.4)), c4 = on(uSlate, w, vec2(3.3), vec2(.7));
      vec3 n = slope(G, w, ((c2.rg - .5) * 1.8 * w2 + (c3.rg - .5) * 1.0 * w3 + (c4.rg - .5) * .7 * w4) * (.35 + .65 * steep) * 1.4);
      n = normalize(n - vec3(t1.b - .5, 0., t1.a - .5) * .9 * (1. - steep) - vec3(t2.b - .5, 0., t2.a - .5) * .9 * (1. - steep) - (vec3(t3.b, t3.r, t3.a) - .5) * (.35 + .7 * (1. - steep)) * w3 - (vec3(t4.b, t4.r, t4.a) - .5) * .5 * w4);
      float band = texture(uNoise, vec2(.31, y / 97.)).r * .6 + texture(uNoise, vec2(.77, y / 21.)).r * .4, crack = mix(1., c2.a, .66 * w2) * mix(1., c3.a, .42 * w3) * mix(1., c4.a, .30 * w4), high = c2.b * .62 + c3.b * .38;
      vec3 alb = mix(vec3(.052, .064, .076), vec3(.128, .138, .142), smoothstep(.36, .66, band)); alb = mix(alb, vec3(.150, .098, .066), smoothstep(.56, .68, mid.r * .4 + band * .45 + t2.r * .15) * .65);
      alb *= (.50 + 1.35 * mix(.34, high, w2)) * mix(.34, 1., crack) * (1. + ((t3.r - .5) * .6 + (t4.r - .5) * .6 * w4) * w3);
      float vein = abs(texture(uNoise, vec2(dot(p.xz, vec2(.7, .7)) / 160. + y / 90., y / 55.)).r + (t3.r - .5) * .006 - .52); alb = mix(alb, vec3(.42, .42, .40) * (.75 + .5 * t4.r), smoothstep(.0075, .0045, vein) * smoothstep(.5, .7, big.g * .4 + mid.g * .6) * .6 * steep);
      // lichen in grey rings, moss and heather on every slope that is not a wall, old snow high up in the gullies
      float ao = vC.r, cav = vC.b, li = smoothstep(.56, .60, t3.r * .35 + t2.r * .35 + mid.r * .30 + (high - .4) * .12) * smoothstep(8., 30., h); alb = mix(alb, vec3(.155, .165, .140) * (.7 + .6 * t4.r), li * .55 * w3);
      float moss = smoothstep(.46, .58, G.y + (t1.r - .5) * .35 + (t2.r - .5) * .22 + (t3.r - .5) * .14) * smoothstep(5., 18., h + (mid.r - .5) * 14.) * (1. - vC.a), tuft = t3.r * .5 + t4.r * .5;
      vec3 green = mix(vec3(.030, .046, .017), vec3(.085, .098, .032), t2.r * .4 + t1.r * .25 + tuft * .35); green = mix(green, vec3(.105, .058, .040), smoothstep(.50, .60, t1.g * .2 + big.r * .5 + t2.r * .3) * .6); alb = mix(alb, green * (.7 + .6 * cav) * mix(1., .45 + 1.15 * smoothstep(.34, .66, tuft), w3), moss * .94);
      float snow = smoothstep(.52, .58, (1. - cav) * .55 + texture(uNoise, p.xz / 61. + p.y / 77.).r * .30 + (h - 230.) / 700. + G.y * .10 + (t2.r - .5) * .05) * smoothstep(150., 230., h); alb = mix(alb, vec3(.52, .58, .64) * (.75 + .3 * t2.r), snow); alb *= mix(vec3(.46, .48, .52), vec3(1.), smoothstep(.12, .50, cav));
      // the sea keeps the foot of the walls black and glossy, with a pale line of salt and weed where the swell reaches
      float tide = smoothstep(17., 4., h + (mid.r - .5) * 9. + (t2.r - .5) * 5.); alb = mix(alb, vec3(.016, .021, .020) * (.6 + .8 * t3.r), tide * .85); alb = mix(alb, vec3(.075, .080, .040) * (.5 + t4.r), smoothstep(5., 0., abs(h - 15. - (mid.r - .5) * 9. - (t2.r - .5) * 6.)) * .5 * steep);
      float run = smoothstep(.50, .66, texture(uNoise, vec2((p.x * .8 + p.z) / 17., p.y / 210.)).r * .7 + texture(uNoise, vec2((p.x * .8 + p.z) / 3.1, p.y / 47.)).r * .3) * steep, wetness = sat(.42 + .5 * run + .6 * tide - snow * .6 - moss * .4 - li * .3), rough = mix(.62, .18, wetness * (.35 + 1.1 * high));
      float nl = max(dot(n, uSun), 0.), base = mix(vN.w, 1., uStrike), sh = nl > 0. ? sunAt(p, G, base) : 0.; nl *= smoothstep(-.02, .20, dot(G, uSun)); if (sh * nl > .01) sh *= between(w, G, ${S2}, vec2(.2));
      alb = mix(alb, dot(alb, vec3(.36)) * vec3(.92, .80, .68), moss * min(nl * sh * 3., 1.) * (1. - uStrike) * .62);   // moss in the low sun: gold and grey, not lemon
      float room = max(w.hollow, .38); vec3 amb = (uAmbSky * ao * (.66 + .50 * n.y) * 2.1 + uAmbLow * ao * (1. - .4 * n.y)) * room, slit = (uGlow * 1.6 + vec3(.05, .012, .004)) * vC.g * (.45 + .8 * max(dot(n, normalize(vec3(-.10, .18, -.98))), 0.)) * uSlit * (.3 + .7 * room);
      vec3 col = alb * (uSunCol * nl * sh + amb * mix(1., crack, .5) + slit * 2.2 + bang(p, n) + beam(p, n) * 1.4);
      float nv = max(dot(n, V), .03); vec3 H = normalize(V + uSun), R = reflect(d, n); float a = rough * rough, F = .03 + .97 * pow(1. - nv, 5.) * (1. - rough);
      col += pano(R, 1.5 + rough * 7.) * F * wetness * ao * room * (.30 + .7 * smoothstep(-.1, .3, R.y)) * 1.15 + uSunCol * sh * nl * ggx(max(dot(n, H), 0.), a + .02) * .055 * wetness;
      o = vec4(haze(ceil_(col, p, h), p), 1.);
    }
  `
});
