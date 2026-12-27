// The needles as the scope shows them: the same stone and the same colours as rockMat in needles.js, but cut finely (fine.js): tall split columns with real depth, sharp cracks, crusts of lichen.
// It only ever runs inside the round glass, so a pixel may cost more here.
import { FINE_GLSL, GRAIN_GLSL, RELIEF_GLSL, KEEP_GLSL, ROUND_GLSL, WALL_GLSL } from './fine.js';
import { f1 } from './core.js';

const SIZE = [35, 44];   // metres of wall in one picture of the stones: columns, taller than wide
const S2 = `vec2(${SIZE.map(f1).join(', ')})`;

/** the source for own.shader(); uniforms: uQ, uCliff, uStones, uRays. sea: height of the clouds, px: width of uStones. many: for the crowd of needles far away, one mesh many times, not cut any finer */
export const glassNeedle = (uniforms, sea, px, many) => ({
  uniforms, vertexShader: many ? /* glsl */`
    uniform vec4 uQ; in vec4 aN, aC; out vec4 vP, vN, vB, vC;
    void main() {
      vec4 p = instanceMatrix * vec4(position * uQ.w + uQ.xyz, 1.); vec3 n = normalize(mat3(instanceMatrix) * aN.xyz);
      vP = vec4(p.xyz, (textureLod(uNoise, p.xz / 190. + p.y / 330., 1.).r - .5) * 13.); vN = vec4(n, aN.w); vB = vec4(n, 0.); vC = aC; gl_Position = projectionMatrix * viewMatrix * p;
    }
  ` : /* glsl */`
    uniform vec4 uQ; uniform sampler2D uCliff; out vec4 vP, vN, vB, vC;
    ${FINE_GLSL}${ROUND_GLSL}${KEEP_GLSL}
    float roll(vec3 p) { return (textureLod(uNoise, p.xz / 190. + p.y / 330., 1.).r - .5) * 13. + (textureLod(uNoise, p.xz / 47., 2.).r - .5) * 3.; }
    // how far a point stands out, in metres: bulges, the corners of the great columns, ledges where one broke off. Nothing on flat ground: there things stand
    float shape(vec3 p, vec3 n) {
      float side = n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4), steep = 1. - smoothstep(.55, .85, n.y), y = p.y + roll(p); vec2 a = vec2(p.z + p.x * .3, y), b = vec2(p.x - p.z * .3, y);
      #define BOTH(k, o, l) mix(textureLod(uNoise, b / k + o, l), textureLod(uNoise, a / k + o, l), side)
      float s = (BOTH(vec2(31., 71.), .3, 3.).r - .5) * 4.6 + (BOTH(vec2(11., 19.), .7, 3.).r - .5) * 3.0 + (BOTH(vec2(4.7, 7.9), .1, 4.).r - .5) * 1.1 + (mix(textureLod(uCliff, b / ${S2} + .37, 4.2).b, textureLod(uCliff, a / ${S2}, 4.2).b, side) - .45) * 2.6;
      return keep_(s) * steep;
    }
    void main() {
      vec4 aN = FINE(aN0, aN1, aN2), aC = FINE(aC0, aC1, aC2); vec3 n = normalize(aN.xyz), q = FINE(aP0, aP1, aP2).xyz, p = rounded(q, .75 * (1. - smoothstep(.70, .92, n.y)), .45 / uQ.w) * uQ.w + uQ.xyz, t = normalize(vec3(n.z, 0., -n.x) + 1e-4), b = cross(t, n);
      float k = smoothstep(.36, .10, distance(p, uCam) * uPix), h = shape(p, n), e = 1.1;
      vN = vec4(n - (t * (shape(p + t * e, n) - h) + b * (shape(p + b * e, n) - h)) / e * k * .85, aN.w); p += n * (h * k + .25 * k);
      vP = vec4(p, roll(p)); vB = vec4(n, 0.); vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform sampler2D uCliff; in vec4 vP, vN, vB, vC;
    ${RELIEF_GLSL}${WALL_GLSL}${GRAIN_GLSL}
    void main() {
      vec3 p = vP.xyz, G = normalize(vN.xyz), e = p - uCam, dx = dFdx(p), dy = dFdy(p); float D = length(e), px = D * uPix; vec3 d = e / D, W = normalize(vB.xyz * .75 + G * .5);
      vec4 big = texture(uNoise, p.xz / 190. + p.y / 330.), mid = texture(uNoise, vec2(p.x + p.z + p.y * .3, p.y * .8 - p.x * .3) / 47.), sm = texture(uNoise, vec2(p.x - p.z + p.y * .4, p.y - p.x * .35) / 11.), fi = grain(p, 6.7), gr = dustOf(p.zxy, 2.1);
      float steep = 1. - smoothstep(.52, .80, W.y + (sm.r - .5) * .35), w2 = 1. - smoothstep(.12, .50, px), w3 = 1. - smoothstep(.05, .20, px), w4 = 1. - smoothstep(.018, .075, px);
      Wall w = wall(p, dx, dy, d, W, G, steep, vP.w, ${many ? '0.' : '2.8'}, ${S2}, vec2(0.), ${f1(px)}, px);
      vec4 c2 = on(uCliff, w, ${S2}, vec2(0.)), c3 = on(uCliff, w, vec2(11.3, 9.7), vec2(.21));
      vec2 s = (c2.rg - .5) * 1.8 * w2 + (c3.rg - .5) * 1.0 * w3;
      vec3 n = slope(G, w, s * steep * ${many ? '.6' : '1.4'}); n = normalize(n - vec3(sm.b - .5, 0., sm.a - .5) * .8 * (1. - steep) - vec3(fi.b - .5, (fi.r - .5) * .4, fi.a - .5) * (.35 + .7 * (1. - steep)) * w3 - vec3(gr.b - .5, (gr.g - .5) * .3, gr.a - .5) * .55 * w4);
      float high = c2.b * .6 + c3.b * .4, crack = mix(1., c2.a, .62 * w2 * steep) * mix(1., c3.a, .24 * w3 * steep), cav = vC.b;
      // colour: as in the wide view, with what only shows from close by
      float tone = big.r * .30 + mid.r * .34 + sm.r * .22 + fi.r * .14;
      vec3 alb = mix(vec3(.158, .140, .180), vec3(.315, .280, .325), smoothstep(.32, .68, tone)); alb = mix(alb, vec3(.42, .320, .325), smoothstep(.50, .64, mid.r * .5 + big.g * .15 + sm.r * .25 + high * .22) * .55);
      alb *= 1. - .42 * smoothstep(.54, .72, texture(uNoise, vec2((p.x * .8 + p.z + p.y * .08) / 37., p.y / 230.)).r * .8 + fi.r * .2) * (1. - max(W.y, 0.));   // dark runs of old water
      alb *= (.70 + .62 * mix(.45, high, w2 * steep)) * (1. + ((fi.r - .5) * .5 + (gr.r - .5) * .55 * w4) * w3);
      // lichen: rings and crusts with a sharp edge, first on what stands out into the light; moss on every shelf
      float up = smoothstep(.40, .74, G.y + (sm.r - .5) * .50 + (fi.r - .5) * .26), dry = fi.r * .38 + sm.r * .36 + mid.r * .26, lich = smoothstep(.535, .575, dry + (high - .45) * .10 * steep + (gr.r - .5) * .06) * (.35 + .65 * smoothstep(-.1, .4, G.y));
      vec3 crust = mix(vec3(.50, .30, .060), vec3(.40, .37, .27), smoothstep(.42, .58, sm.r * .5 + mid.r * .5)) * (.72 + .55 * gr.r); alb = mix(alb, crust, lich * .62 * (1. - vC.a) * mix(.6, 1., w3));
      vec3 moss = mix(vec3(.060, .066, .026), vec3(.30, .205, .055), sm.r * .55 + fi.r * .45) * (.62 + .75 * gr.r); alb = mix(alb, moss, up * .86 * (1. - vC.a)); alb = mix(alb, vec3(.44, .36, .37) * (.8 + .4 * fi.r), vC.a * .75);
      alb *= mix(.34, 1.06, crack) * mix(vec3(.46, .42, .58), vec3(1.), smoothstep(.15, .52, cav));
      float gn = dot(G, uSun), nl = max(dot(n, uSun), 0.), sh = nl > 0. ? sunAt(p + vec3(0., (1. - steep) * 1.5, 0.), G, vN.w) : 0.; nl *= smoothstep(-.02, .16, gn); if (sh * nl > .01) sh *= between(w, G, ${S2}, vec2(0.));
      float h = max(p.y - ${f1(sea)}, 0.), below = exp(-h / 210.), lift = clamp(.62 - .72 * n.y, 0., 1.4), gate = .55 + .65 * max(dot(n, normalize(vec3(uSun.x, 0., uSun.z))), 0.), room = max(w.hollow, .36);
      vec3 c = alb * (uSunCol * nl * sh + uAmbSky * vC.r * room * (.52 + .48 * n.y) * 1.62 + (uBounce * (.35 + .75 * below) * lift * gate + uAmbLow * .35 * below) * (.18 + .82 * vC.g) * (.35 + .65 * room) + bang(p, n));
      c += uSunCol * pow(1. - max(dot(n, -d), 0.), 4.) * sh * max(dot(d, uSun), 0.) * .06;
      o = vec4(haze(c, p), 1.);
    }
  `
});
