// The red rock as the scope shows it: the same land, beds and colours as rockMat in canyon.js, but cut finely (fine.js), with steps of real depth, boulders, gravel and bushes.
// It only ever runs inside the round glass, so a pixel may cost more here. What changes slowly is worked out in the corners.
import { BODY_GLSL, FINE_GLSL, RELIEF_GLSL } from './fine.js';
import { f1 } from './core.js';

export const STONES = 41;   // metres of wall in one picture of the stones

/** the source for own.shader(); uniforms: uQ, uStrata, uCliff, uStones, uRays, uBake, uFar. height: metres in the strata picture */
export const glassRock = (uniforms, height) => ({
  uniforms, vertexShader: /* glsl */`
    uniform vec4 uQ; uniform float uBake, uFar; uniform sampler2D uStrata, uCliff;
    out vec4 vP, vN, vB, vC, vT;
    ${FINE_GLSL}
    float roll(vec3 p) { return (textureLod(uNoise, p.xz / 610., 1.).r - .5) * 30. + (textureLod(uNoise, p.xz / 97. + p.y / 400., 2.).r - .5) * 7.; }
    // how far a point of a wall stands out, in metres: broad bulges, broken corners, hard beds in front of soft ones. Nothing moves on flat ground: there things stand
    float shape(vec3 p, vec3 n) {
      float side = n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4), steep = 1. - smoothstep(.55, .88, n.y), y = p.y + roll(p);
      vec2 a = vec2(p.z + p.x * .3, y), b = vec2(p.x - p.z * .3, y);
      #define BOTH(k, o, l) mix(textureLod(uNoise, b / k + o, l), textureLod(uNoise, a / k + o, l), side)
      float s = (BOTH(43., .3, 3.).r - .5) * 5.5 + (BOTH(15., .7, 3.).r - .5) * 3.4 + (textureLod(uStrata, vec2(.5, y / ${f1(height)}), 1.).a - .5) * 1.8;
      s += (mix(textureLod(uCliff, b / ${f1(STONES)} + .61, 4.5).b, textureLod(uCliff, a / ${f1(STONES)} + .2, 4.5).b, side) - .5) * 2.4;
      return s * steep * (1. + uFar * 2.);
    }
    void main() {
      vec4 aN = FINE(aN0, aN1, aN2), aC = FINE(aC0, aC1, aC2); vec2 aU = FINE(aU0, aU1, aU2);
      vec3 p = FINE(aP0, aP1, aP2).xyz * uQ.w + uQ.xyz, n = normalize(aN.xyz), t = normalize(vec3(n.z, 0., -n.x) + 1e-4), b = cross(t, n);
      float k = smoothstep(.36, .10, distance(p, uCam) * uPix), h = shape(p, n), e = 1.4;
      vN = vec4(n - (t * (shape(p + t * e, n) - h) + b * (shape(p + b * e, n) - h)) / e * k * .8, mix(aN.w, aU.y, uBake));
      p += n * (h * k + .3 * k);
      vP = vec4(p, roll(p));                       // w: how far the beds are shifted here
      vB = vec4(n, cloudShade(p));                 // the land without its small bumps; shadow of the clouds
      vC = vec4(aC.r, mix(aC.g, aU.x, uBake), aC.ba);
      // torn: so that sand does not end along the edge of a triangle; where scrub grows; dark varnish that ran down with the rain
      vec2 rag = vec2(p.x - p.z * .27, p.y * .80 - p.z * .60 - p.x * .16);
      float str = textureLod(uNoise, vec2((p.x * .8 + p.z) / 47., p.y / 300. + .3), 1.).r * .75 + textureLod(uNoise, vec2((p.x * .8 + p.z) / 13., p.y / 90.), 3.).r * .25;
      vT = vec4((textureLod(uNoise, rag / 23., 2.).r - .5) * 1.1 + (textureLod(uNoise, rag / 7.3, 4.).r - .5) * .7,
        textureLod(uNoise, p.xz / 610., 1.).g * .3 + textureLod(uNoise, p.xz / 97. + p.y / 400., 2.).r * .7, smoothstep(.50, .68, str) * smoothstep(100., 230., p.y) * smoothstep(446., 400., p.y), 0.);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform sampler2D uStrata, uCliff; uniform float uFar;
    in vec4 vP, vN, vB, vC, vT;
    #define TEXG(t, u, a, b) textureGrad(t, u, a, b)
    ${RELIEF_GLSL}
    ${BODY_GLSL}
    void main() {
      vec3 p = vP.xyz, G = normalize(vN.xyz), V = p - uCam, dx = dFdx(p), dy = dFdy(p), F = cross(dx, dy);
      float D = length(V), px = D * uPix; vec3 d = V / D;
      // what is a wall and what is ground: the land itself knows, not the small bumps on it
      F = normalize(F * sign(dot(F, vB.xyz)) + 1e-9);
      vec3 W = normalize(normalize(vB.xyz) * .8 + F * .12 + G * .3), A = abs(W);
      A *= A; A *= A;
      float torn = (vT.x + (texture(uNoise, vec2(p.x - p.z * .27, p.y * .80 - p.z * .60 - p.x * .16) / 4.3).r - .5) * .7) * smoothstep(.22, .55, W.y), steep = 1. - smoothstep(.55, .80, W.y + torn * .8);
      // the picture of the stones is thrown on from the side or from the front; at a corner the two melt into each other
      float lean = (A.x - A.z) / (A.x + A.z + 1e-4), mixed = smoothstep(-.3, .3, lean); bool side = lean > 0.;
      vec2 ax = side ? vec2(.3, 1.) : vec2(1., -.3), o2 = vec2(side ? .2 : .61);
      #define WALL(v) vec2(dot((v).xz, ax), (v).y)
      vec2 u = WALL(p) + vec2(0., vP.w), gx = WALL(dx), gy = WALL(dy), into = vec2(0.);
      float deep = 2.6 * steep * smoothstep(.0, .5, abs(lean)) * smoothstep(.4, .2, px), lod = log2(max(px * ${f1(2048 / STONES)}, 1.)), own = .5, hollow = 1.;
      if (deep > .02) {
        float run = deep / max(-dot(d, G), .22);
        into = WALL(d) * run;
        vec2 q = u - into * .35, w = walkIn(q / ${f1(STONES)} + o2, into / ${f1(STONES)}, lod);
        u = q + into * w.x;
        own = w.y;
        hollow = clamp(1. - (textureLod(uStones, u / ${f1(STONES)} + o2, lod + 4.5).r - own) * 2.6, .25, 1.15);
      }
      float w2 = 1. - smoothstep(.12, .50, px), w3 = 1. - smoothstep(.06, .26, px);
      vec4 c1 = TEXG(uCliff, u / 173. + (side ? 0. : .37), gx / 173., gy / 173.), c2 = TEXG(uCliff, u / ${f1(STONES)} + o2, gx / ${f1(STONES)}, gy / ${f1(STONES)}),
        c3 = TEXG(uCliff, (u / ${f1(STONES)} + o2) * 4. + .13, gx / ${f1(STONES / 4)}, gy / ${f1(STONES / 4)});
      if (abs(lean) < .3 && steep > .06) {
        vec2 bx = side ? vec2(1., -.3) : vec2(.3, 1.), v = vec2(dot(p.xz, bx), p.y + vP.w), hx = vec2(dot(dx.xz, bx), dx.y), hy = vec2(dot(dy.xz, bx), dy.y); float k = side ? 1. - mixed : mixed;
        c1 = mix(c1, TEXG(uCliff, v / 173. + (side ? .37 : 0.), hx / 173., hy / 173.), k);
        c2 = mix(c2, TEXG(uCliff, v / ${f1(STONES)} + (side ? .61 : .2), hx / ${f1(STONES)}, hy / ${f1(STONES)}), k);
      }
      vec2 s = (c1.rg - .5) * 1.0 + (c2.rg - .5) * 1.5 * w2 + (c3.rg - .5) * 1.1 * w3;
      vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5), n = normalize(G + (-tx * s.x * sign(dot(tx, side ? vec3(0., 0., -sign(G.x)) : vec3(sign(G.z), 0., 0.)) + 1e-5) - vec3(0., 1., 0.) * s.y) * steep * 1.5);
      // the beds: the same pile of layers on every wall
      vec4 st = texture(uStrata, vec2(.5, (u.y + (c1.b - .3) * 5. * steep) / ${f1(height)}));
      st.rgb *= st.rgb;
      vec3 alb = st.rgb;
      float crack = mix(1., c1.a, .28) * mix(1., c2.a, .18 * w2) * mix(1., c3.a, .3 * w3), shade = 1.;
      alb *= mix(1., mix(.50, 1., crack), steep) * mix(1., .80 + .55 * mix(c1.b, c2.b, .5 * w2), steep) * mix(vec3(1.), vec3(.52, .44, .47), vT.z * steep * .62);
      // ground: sand, gravel, boulders, bushes, the green edge of the river, the bed of the railway. On a slope it is thrown on from the side, or it would be drawn out into threads
      if (steep < .94 || p.y < 24.) {
        int way = F.y + torn * .3 < .70 ? (abs(F.x) > abs(F.z) ? 0 : 1) : 2;
        #define DOWN(v) (way == 0 ? (v).zy : way == 1 ? (v).xy : (v).xz)
        #define SAND(k) TEXG(uNoise, g / k, ga / k, gb / k)
        vec2 g = DOWN(p), ga = DOWN(dx), gb = DOWN(dy);
        vec4 t1 = SAND(31.), t2 = SAND(6.3), t3 = SAND(1.7), t4 = SAND(.61); float sandy = 1. - steep, fine = smoothstep(.3, .12, px) * sandy;
        alb = mix(mix(st.rgb, mix(vec3(.62, .37, .20), vec3(.80, .58, .37), smoothstep(.35, .62, t1.r)), .62) * (.84 + .34 * t2.r), alb, steep);
        n = normalize(n - vec3(t1.b - .5, 0., t1.a - .5) * .9 * sandy - vec3(t2.b - .5, 0., t2.a - .5) * .9 * sandy * w2 + (vec3(t3.b - .5, 0., t3.a - .5) * 1.1 + vec3(t4.b - .5, 0., t4.a - .5) * .9) * fine);
        alb *= 1. + ((t3.r - .5) * .55 + (t4.r - .5) * .5) * fine;
        float bank = smoothstep(17., 4., p.y + (t1.r - .5) * 10.);
        alb = mix(alb, mix(vec3(.13, .20, .06), vec3(.24, .29, .10), t2.r), bank * smoothstep(.40, .55, t1.g * .4 + vT.y * .6) * smoothstep(.3, .7, G.y) * .9);
        alb = mix(alb, vec3(.72, .60, .44), smoothstep(4.5, 1.5, p.y) * .7);
        alb = mix(alb, vec3(.33, .27, .235) * (.7 + .6 * t2.g), vC.a * smoothstep(.6, .9, G.y));
        if (steep < .8 && px < .3 && vC.a < .5) {
          vec3 S = normalize(F + W), bn; float id, t, bush = .60 * smoothstep(.70, .86, W.y) * (1. - vC.a) * smoothstep(.30, .52, vT.y) * (1. - uFar * .6), stone = .62 * sandy * (1. - vC.a) * smoothstep(.60, .74, F.y);
          t = body(p, d, S, 2.3, vec3(stone, .62, .7), 3, bn, id);
          if (t > 0.) {
            alb = mix(st.rgb, vec3(.45, .30, .21), .35) * (.75 + .5 * id) * (.8 + .5 * t3.r);
            n = normalize(bn + (vec3(t4.b, t4.r, t4.a) - .5) * .8);
            shade = .35 + .65 * smoothstep(-.3, .6, bn.y);
          } else if (body(p, -uSun, S, 2.3, vec3(stone, .62, .7), 2, bn, id) > 0.) shade = 0.;
          float q = body(p, d, S, 6.5, vec3(bush, .72, 1.3), 3, bn, id);
          if (q > 0.) {
            vec3 at = p - d * q; vec4 l = textureLod(uNoise, vec2(at.x + at.z * .6, at.y + at.z * .5) / 1.15, log2(max(px * 445., 1.))), l2 = textureLod(uNoise, vec2(at.x - at.z * .4, at.y * 1.2 + at.z * .3) / .43, log2(max(px * 1190., 1.)));
            alb = mix(vec3(.075, .105, .040), mix(vec3(.24, .27, .10), vec3(.36, .33, .16), id), smoothstep(.30, .66, l.r * .5 + l2.r * .5));
            n = normalize(bn + (vec3(l.b, l.r, l.a) - .5) * 1.7 + (vec3(l2.b, l2.r, l2.a) - .5) * 1.2);
            shade = .30 + .70 * smoothstep(-.35, .75, bn.y);
          } else if (t <= 0. && body(p, -uSun, S, 6.5, vec3(bush, .72, 1.3), 2, bn, id) > 0.) shade = 0.;
        }
      }
      float ao = vC.r * hollow, cav = vC.b;
      alb *= mix(vec3(.60, .50, .52), vec3(1.), smoothstep(.10, .46, cav)) * (1. + .16 * smoothstep(.55, .9, cav));
      float up = dot(uSun, G), nl = max(dot(n, uSun), 0.) * smoothstep(-.02, .22, up), sh = 0.;
      if (nl * shade > 0.) {
        sh = sunAt(p, G, vN.w) * vB.w * shade;
        if (sh > .02 && deep > .2) sh *= walkOut(u / ${f1(STONES)} + o2, WALL(uSun) / ${f1(STONES)} * min(deep * (1. - own) / max(up, .08), 12.), own, lod);
      }
      ao *= .62 + .38 * shade;
      vec3 amb = uAmbSky * ao * ao * (.62 + .55 * n.y) * 1.25 + uBounce * vC.g * (1.05 - .35 * n.y) + uAmbLow * ao * .55;
      o = vec4(haze(alb * (uSunCol * nl * sh + amb * mix(1., crack, .5) + bang(p, n)), p), 1.);
    }
  `
});
