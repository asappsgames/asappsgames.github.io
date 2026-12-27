// The frozen walls as the scope shows them: the same rock, snow and ice as LAND_FS in gorge.js, but cut finely (fine.js): slabs with real depth, snow that lies on them as a thick soft layer with a clean edge,
// ice one can look into. It only ever runs inside the round glass, so a pixel may cost more here.
import { FINE_GLSL, GRAIN_GLSL, RELIEF_GLSL, KEEP_GLSL, ROUND_GLSL, WALL_GLSL } from './fine.js';
import { f1 } from './core.js';

const SIZE = 31, S2 = `vec2(${f1(SIZE)})`;   // metres of wall in one picture of the slabs
/** heights of two sizes of slabs in one picture (t: uRock) */
export const slabPicture = 'uniform sampler2D t; void main() { o = vec4(clamp(texture(t, vUv).b * 1.25 * .76 + texture(t, vUv * 3. + .13).b * 1.25 * .24, 0., 1.)); }';

/** the source for own.shader(); uniforms: those of the land and uRock, uIce, uStones, uRays. lit: the light functions of the gorge. px: width of uStones */
export const glassIce = (uniforms, lit, px) => ({
  uniforms, vertexShader: /* glsl */`
    uniform vec4 uQ; uniform sampler2D uRock; out vec4 vP; out vec4 vN, vB, vC; out float vU;
    ${FINE_GLSL}${ROUND_GLSL}${KEEP_GLSL}
    float roll(vec3 p) { return (textureLod(uNoise, p.xz / 57., 2.).r - .5) * 10. + (textureLod(uNoise, p.xz / 170., 1.).r - .5) * 26.; }   // the slabs begin at another height in every column, or the wall looks laid by a mason
    // how far a point stands out, in metres: on a wall bulges and the corners of the great slabs, on snow low drifts. Nothing on the flat: there things stand
    float shape(vec3 p, vec3 n) {
      float side = n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4), steep = 1. - smoothstep(.42, .78, n.y), y = p.y + roll(p); vec2 a = vec2(p.z + p.x * .3, y), b = vec2(p.x - p.z * .3, y);
      #define BOTH(k, o, l) mix(textureLod(uNoise, b / k + o, l), textureLod(uNoise, a / k + o, l), side)
      float s = (BOTH(vec2(37., 59.), .3, 3.).r - .5) * 4.4 + (BOTH(vec2(13., 21.), .7, 3.).r - .5) * 2.7 + (mix(textureLod(uRock, b / ${S2} + .57, 4.2).b, textureLod(uRock, a / ${S2} + .2, 4.2).b, side) - .28) * 3.4;
      return mix(((textureLod(uNoise, p.xz / vec2(31., 47.), 3.).r - .5) * 2.0 + (textureLod(uNoise, p.xz / 12., 4.).r - .5) * .7) * (1. - smoothstep(.86, .97, n.y)), keep_(s), steep);
    }
    void main() {
      vec4 aN = FINE(aN0, aN1, aN2), aC = FINE(aC0, aC1, aC2); vec3 n = normalize(aN.xyz), p = rounded(FINE(aP0, aP1, aP2).xyz, .60 * (1. - smoothstep(.90, .985, n.y)), .45 / uQ.w) * uQ.w + uQ.xyz, t = normalize(vec3(n.z, 0., -n.x) + 1e-4), b = cross(t, n);
      float k = smoothstep(.36, .10, distance(p, uCam) * uPix), h = shape(p, n), e = 1.2;
      vN = vec4(normalize(n - (t * (shape(p + t * e, n) - h) + b * (shape(p + b * e, n) - h)) / e * k * .85), aN.w); p += n * h * k;
      vP = vec4(p, roll(p)); vB = vec4(n, cloudShade(p)); vC = aC; vU = FINE(aU0, aU1, aU2).x; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  `, fragmentShader: lit + /* glsl */`
    uniform sampler2D uRock, uIce; in vec4 vP; in vec4 vN, vB, vC; in float vU;
    ${RELIEF_GLSL}${WALL_GLSL}${GRAIN_GLSL}
    void main() {
      vec3 L = vP.xyz, G = normalize(vN.xyz), e = L - uCam, dx = dFdx(L), dy = dFdy(L); float D = length(e), px = D * uPix; vec3 d = e / D, V = -d, W = normalize(vB.xyz * .75 + G * .5);
      float w2 = 1. - smoothstep(.14, .60, px), w3 = 1. - smoothstep(.05, .22, px), w4 = 1. - smoothstep(.02, .085, px), steep = 1. - smoothstep(.40, .82, W.y);
      vec4 big = texture(uNoise, L.xz / 530. + L.y / 900.), mid = texture(uNoise, L.xz / 83. + L.y / 190.), t2 = texture(uNoise, L.xz / 7.1 + L.y / 13.), t3 = grain(L, 5.9), t4 = dustOf(L.zxy, 1.9);
      float ice = smoothstep(.35, .65, vC.a + (mid.r - .5) * .5), ao = vC.r, cav = vC.b, sh = dot(G, uSun) > -.12 ? sunAt(L, G, vN.w) * vB.w : 0.; vec3 col = vec3(0.);
      // ---- the wall itself. Ice is smoother, one sees less far into its cracks
      Wall w = wall(L, dx, dy, d, W, G, steep * smoothstep(.7, .3, ice), vP.w, 2.7, ${S2}, vec2(.2), ${f1(px)}, px);
      vec4 c1 = vec4(.5, .5, .35, 1.), c2 = c1, c3 = c1, c4 = c1; vec3 nr = G; float lie = 0.;
      if (ice < .99) {
        c1 = on(uRock, w, vec2(118.), vec2(0.)); c2 = on(uRock, w, ${S2}, vec2(.2)); c3 = on(uRock, w, vec2(8.7), vec2(.4)); c4 = on(uRock, w, vec2(2.9), vec2(.7));
        nr = slope(G, w, ((c1.rg - .5) * .9 + (c2.rg - .5) * 1.6 * w2 + (c3.rg - .5) * 1.0 * w3 + (c4.rg - .5) * .6 * w4) * (.35 + steep) * 1.3); nr = normalize(nr - (vec3(t3.b, t3.r, t3.a) - .5) * .5 * w3 - (vec3(t4.b, t4.r, t4.a) - .5) * .45 * w4); lie = slope(G, w, ((c1.rg - .5) * 1.1 + (c2.rg - .5) * 1.5 * w2 + (c3.rg - .5) * .5 * w3) * (.35 + steep) * 1.3).y - G.y;
      }
      float high = c2.b * .62 + c3.b * .38;
      // ---- snow lies wherever it finds hold, a thick layer: its edge is clean, and under it is shade
      float hold = G.y * .95 + clamp(lie, 0., .5) * .95 + (cav - .5) * -.55 + (mid.r - .5) * .46 + (t2.r - .5) * .34 + (t3.r - .5) * .06 * w3 + (big.r - .5) * .3 + (c1.b - .30) * .5 * steep - ice * steep * .40 + (.26 - c2.b) * .34 * w2 * steep;
      float rag = max(fwidth(hold) * .9, mix(.06, .022, w3)), snow = smoothstep(.443 - rag, .443 + rag, hold) * smoothstep(-.12, .12, G.y + lie * .7), under = smoothstep(.30, .45, hold) * (1. - snow) * w3, glass = ice * (1. - snow);
      if (snow < .99 && ice < .99) {
        float band = texture(uNoise, vec2((L.x * .7 + L.z * .6 + L.y * .5) / 96., (L.y - L.x * .22) / 41.)).r, miss = smoothstep(.40, .58, mid.r * .45 + t2.r * .55), crack = mix(1., c1.a, .30) * mix(1., c2.a, (.16 + .56 * miss) * w2) * mix(1., c3.a, .46 * (1. - miss) * w3) * mix(1., c4.a, .30 * w4);   // where the big joints are missing there are small ones
        vec3 alb = mix(vec3(.105, .112, .135), vec3(.235, .215, .215), smoothstep(.36, .64, band)); alb = mix(alb, vec3(.30, .205, .145), smoothstep(.55, .70, mid.r * .5 + big.r * .3 + t2.r * .2) * .55);
        alb *= (.60 + 1.45 * mix(.28, high, w2)) * (1. + ((t3.r - .5) * .55 + (t4.r - .5) * .6 * w4) * w3); alb *= mix(.36, 1., crack);
        float rime = smoothstep(.10, .36, lie * 1.2 + (t2.r - .5) * .4 + (t3.r - .5) * .4 * w3 + .06) * .5 + smoothstep(.56, .70, texture(uNoise, vec2((L.x * .8 + L.z) / 19., L.y / 130.)).r * .8 + t3.r * .2) * .34 * steep;   // hoar frost on the upper edges, and thin ice that ran down
        alb = mix(alb, vec3(.52, .60, .70) * (.8 + .4 * t4.r), rime); alb *= mix(vec3(.56, .58, .66), vec3(1.), smoothstep(.12, .50, cav));
        float nl = max(dot(nr, uSun), 0.) * smoothstep(-.02, .2, dot(G, uSun)), s = sh * (1. - .75 * under); if (s * nl > .01) s *= between(w, G, ${S2}, vec2(.2));
        vec3 r = alb * (uSunCol * nl * s + around(nr, ao * max(w.hollow, .42) * (1. - .45 * under), vC.g) * mix(1., crack, .5) + bang(L, nr) + beam(L, nr) + lanterns(L, nr));
        r += uSunCol * s * pow(max(dot(nr, normalize(uSun + V)), 0.), 40.) * .08 * (.4 + rime);
        col += r * (1. - ice) * (1. - snow);
      }
      if (glass > .01) {
        // ice: runnels and scoops on it, and inside it veils and planes where it once broke. They lie deeper, so they move against the surface when the eye moves
        vec4 i1 = on(uIce, w, vec2(47.), vec2(0.)), i2 = on(uIce, w, vec2(12.5), vec2(.3)), i3 = on(uIce, w, vec2(3.6), vec2(.6));
        vec3 n = slope(G, w, ((i1.rg - .5) * 1.1 + (i2.rg - .5) * 1.5 * w2 + (i3.rg - .5) * 1.5 * w3 + (t4.ba - .5) * .8 * w4) * 1.35); vec3 in_ = refract(d, n, .76); Wall q = w; q.u += flatten(in_, w.side) * 2.4 / max(-dot(in_, G), .35); q.v += flatten(in_, !w.side) * 2.4 / max(-dot(in_, G), .35);
        vec4 j1 = on(uNoise, q, vec2(23., 31.), vec2(.2)), j2 = on(uNoise, q, vec2(7.1, 9.3), vec2(.6)); float broke = (smoothstep(.09, .01, j1.g) * (.5 + 1.2 * j2.r) + smoothstep(.10, .02, j2.g) * .6 * smoothstep(.42, .58, j1.r)) * w2, veil = smoothstep(.42, .64, i3.a * .35 + j2.r * .65) * w3;
        float years = texture(uNoise, vec2((L.x + L.z) / 210., (L.y + (big.r - .5) * 40.) / 23.)).r, along = L.x * .8 + L.z * .9, run_ = texture(uNoise, vec2(along / 13., L.y / 190. + .3)).r * .55 + texture(uNoise, vec2(along / 2.9, L.y / 47.)).r * .45;
        float deep = sat(.30 + (run_ - .5) * 1.7 * steep + (.52 - cav) * 1.9 + (i1.b - .5) * .7 + (i2.b - .5) * .8 * w2 + (i3.b - .5) * .7 * w3 + (years - .5) * .8 - smoothstep(.2, .7, G.y) * .3 - broke * .25), milk = sat(smoothstep(.55, .80, i1.a * .5 + i2.a * .5 * w2 + (years - .5) * .5 + max(n.y, 0.) * .22 - (run_ - .5) * 1.1 * steep) + broke * .55 + veil * .38 * (1. - run_));
        vec3 r = iceLit(n, G, V, L, deep, milk, ao, vC.g, vU * (1. + (i1.b - .5) * .8 + broke * .5), sh, .95);
        vec2 g = L.xy * 4.3 + L.z * 3.1, gi = floor(g); float h = fract(sin(dot(gi, vec2(12.98, 78.23))) * 43758.5); r += step(.93, h) * smoothstep(.42, .1, length(fract(g) - .5)) * w4 * smoothstep(.9, 1., fract(h * 7.7 + dot(V.xy, vec2(3.1, 2.3)))) * (uSunCol * sh * .8 + uAmbSky * .5);
        col += r * glass;
      }
      if (snow > .01) {
        // wind has combed it: long ribs with a sharp side, fine grain, and a glitter where a crystal looks at you
        vec2 q = vec2(dot(L.xz, vec2(.86, .5)), dot(L.xz, vec2(-.5, .86))); vec4 r1 = texture(uNoise, q / vec2(5.2, 13.)), r2 = texture(uNoise, q / vec2(27., 61.)), r3 = texture(uNoise, q / vec2(1.3, 3.1) + L.y / 3.); float flat_ = smoothstep(.45, .8, G.y);
        vec3 n = normalize(G - vec3(r1.b - .5, 0., r1.a - .5) * (.75 + .65 * flat_) - vec3(r2.b - .5, 0., r2.a - .5) * .9 - vec3(r3.b - .5, (r3.r - .5) * .4, r3.a - .5) * .75 * w3 - (vec3(t4.b, t4.r, t4.a) - .5) * .30 * w4 + vec3(0., lie * .4, 0.));
        vec3 alb = mix(vec3(.80, .85, .92), vec3(.90, .92, .95), r2.r) * (.90 + .12 * r1.r + (.10 * r3.r + .08 * t4.r) * w3); alb *= mix(1., .86, smoothstep(.62, .50, hold) * w3);
        vec3 s = snowLit(alb, n, G, L, mix(ao, 1., .18), vC.g, sh); s += vec3(dot(uSunCol, vec3(.34, .46, .20))) * vU * vec3(.08, .17, .19);
        vec2 g = L.xz * 3.1 + L.y, i = floor(g); float h = fract(sin(dot(i, vec2(12.98, 78.23))) * 43758.5), k = smoothstep(.93, 1., fract(h * 7.7 + dot(V.xz, vec2(3.1, 2.3)) + uTime * .02)) * smoothstep(.40, .08, length(fract(g) - .5)) * step(.72, h); s += k * w3 * (uSunCol * sh * 1.6 + uAmbSky * .8 + beam(L, n) * .8);
        float run = texture(uNoise, vec2(q.x / 120. - uTime * .085 * uWind, q.y / 15.)).r * .6 + texture(uNoise, vec2(q.x / 41. - uTime * .19 * uWind, q.y / 6.)).r * .4;   // powder that runs low over the flats
        s = mix(s, s * 1.10 + uAmbSky * .05 + uSunCol * sh * .05, smoothstep(.50, .66, run) * smoothstep(.72, .95, G.y)); s /= 1. + max(max(s.r, max(s.g, s.b)) - .80, 0.) * .40; col += s * snow;   // snow in the open sun keeps its shape
      }
      o = vec4(haze(col, L), 1.);
    }
  `
});
