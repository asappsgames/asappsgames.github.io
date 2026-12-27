// The green walls as the scope shows them: the same land and the same colours as rockMat in ravine.js, but cut finely (fine.js), with blocks that really stand out, wet cracks, cushions of moss,
// and a carpet of leaves one can look into. It only ever runs inside the round glass, so a pixel may cost more here.
import { FINE_GLSL, RELIEF_GLSL } from './fine.js';
import { NOISE, f1 } from './core.js';

const STONES = 38;   // metres of wall in one picture of the stones

/** tall wet blocks, broken across at uneven heights, smaller ones on them. RG slope, B height, A crack */
export const cliffPicture = (size) => NOISE + /* glsl */`
  // how high the block stands (0..1), and how far its edge is. n: columns, m: rows at least, seed
  vec2 slab(vec2 q, float n, float m0, float seed) {
    float x = q.x * n, k = floor(x), f = x - k, a = (h2(vec2(mod(k, n), seed)).x - .5) * .7, b = 1. + (h2(vec2(mod(k + 1., n), seed)).x - .5) * .7;
    if (f < a) { b = a; k -= 1.; a = -1. + (h2(vec2(mod(k, n), seed)).x - .5) * .7; } else if (f > b) { a = b; k += 1.; b = 2. + (h2(vec2(mod(k + 1., n), seed)).x - .5) * .7; }
    k = mod(k, n); vec2 r = h2(vec2(k, seed + 6.)); float m = m0 + floor(r.x * 3.), y = q.y * m + r.y, j = floor(y), g = y - j, u = (f - a) / max(b - a, .1); vec2 t = h2(vec2(k, mod(j, m) + seed * 3.));
    return vec2(t.x * .75 + .25 * r.y + (u - .5) * (t.y - .5) * .8 + (g - .5) * .22, min(min(f - a, b - f) / n, min(g, 1. - g) / m * .85));
  }
  vec2 face(vec2 p) {
    vec2 w = vec2(fb(p, 5.), fb(p + .37, 6.)) - .5, A = slab(p + w * vec2(.075, .10), 6., 2., 3.), B = slab(p + w.yx * vec2(.05, .07) + .3, 15., 5., 9.); float rough = fb(p + .2, 14.), grain = fb(p, 60.);
    float c = smoothstep(0., .009, A.y + (rough - .5) * .008) * mix(1., smoothstep(0., .005, B.y + (rough - .5) * .006), .55);
    return vec2(A.x * .44 + smoothstep(0., .030, A.y) * .17 + B.x * .15 + smoothstep(0., .014, B.y) * .09 + rough * .28 + grain * .12, c);
  }
  void main() { float s = 1. / ${f1(size)}; vec2 h = face(vUv); o = vec4(.5 + (face(vUv + vec2(s, 0.)).x - h.x) * 4.2, .5 + (face(vUv + vec2(0., s)).x - h.x) * 4.2, clamp(h.x * .86, 0., 1.), h.y); }
`;
/** heights of two sizes of stones in one picture: what the look through the glass walks through */
export const stonesPicture = 'uniform sampler2D t; void main() { o = vec4(texture(t, vUv).b * .76 + texture(t, vUv * 3. + .13).b * .24); }';

/** Leaves one can look into. leafIn: like walkIn, but through the picture of leaves; leafSun: how much sun finds its way down between them */
export const LEAVES_GLSL = /* glsl */`
vec2 leafIn(vec2 from, vec2 into, float lod, float steps) {
  float h = 0., last = 0., t = 0.;
  for (float i = 1.; i <= steps; i++) {
    t = i / steps; h = textureLod(uLeaf, from + into * t, lod).b;
    if (h > 1. - t) { t -= (h - 1. + t) / max(h - last + 1. / steps, .02) / steps; break; }
    last = h;
  }
  return vec2(t, h);
}
float leafSun(vec2 at, vec2 out_, float own, float lod, float steps) {
  float lit = 1.;
  for (float i = 1.; i <= steps; i++) { float s = i / steps; s *= s * .7 + .3; lit = min(lit, 1. - smoothstep(0., .07 + .10 * s, textureLod(uLeaf, at + out_ * s, lod).b - own - s * (1. - own))); }
  return lit;
}
`;

/** the source for own.shader(); uniforms: those of rockMat and uCliff, uStones, uRays */
export const glassJungle = (uniforms, size) => ({
  uniforms, vertexShader: /* glsl */`
    uniform vec4 uQ; uniform float uBake; uniform sampler2D uCliff;
    out vec4 vP, vN, vB, vC;
    ${FINE_GLSL}
    float roll(vec3 p) { return (textureLod(uNoise, p.xz / 330., 1.).r - .5) * 26. + (textureLod(uNoise, p.xz / 71. + p.y / 210., 2.).r - .5) * 9.; }
    // how far a point stands out, in metres: on a wall broad bulges and the corners of the great blocks, on the flats soft humps of what grows there
    float shape(vec3 p, vec3 n) {
      float side = n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4), steep = 1. - smoothstep(.45, .78, n.y), y = p.y + roll(p);
      vec2 a = vec2(p.z + p.x * .3, y), b = vec2(p.x - p.z * .3, y);
      #define BOTH(k, o, l) mix(textureLod(uNoise, b / k + o, l), textureLod(uNoise, a / k + o, l), side)
      float s = (BOTH(vec2(39., 60.), .3, 3.).r - .5) * 4.6 + (mix(textureLod(uCliff, b / ${f1(STONES)} + .37, 4.2).b, textureLod(uCliff, a / ${f1(STONES)}, 4.2).b, side) - .5) * 3.0;
      return mix((textureLod(uNoise, p.xz / 23., 2.).r - .5) * 1.7 + (textureLod(uNoise, p.xz / 9.1, 3.).r - .5) * .9, s, steep);
    }
    void main() {
      vec4 aN = FINE(aN0, aN1, aN2), aC = FINE(aC0, aC1, aC2); vec2 aU = FINE(aU0, aU1, aU2);
      vec3 p = FINE(aP0, aP1, aP2).xyz * uQ.w + uQ.xyz, n = normalize(aN.xyz), t = normalize(vec3(n.z, 0., -n.x) + 1e-4), b = cross(t, n);
      float k = smoothstep(.36, .10, distance(p, uCam) * uPix), h = shape(p, n), e = 1.4;
      vN = vec4(n - (t * (shape(p + t * e, n) - h) + b * (shape(p + b * e, n) - h)) / e * k * .85, mix(aN.w, aU.y, uBake));
      p += n * h * k;
      vP = vec4(p, roll(p)); vB = vec4(n, cloudShade(p)); vC = vec4(aC.r, mix(aC.g, aU.x, uBake), aC.ba);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform sampler2D uLeaf, uCliff; uniform float uCut, uWet; uniform vec4 uRoad;
    in vec4 vP, vN, vB, vC;
    ${RELIEF_GLSL}
    ${LEAVES_GLSL}
    #define TEXG(t, u, a, b) textureGrad(t, u, a, b)
    void main() {
      vec3 p = vP.xyz, G = normalize(vN.xyz), V = p - uCam, dx = dFdx(p), dy = dFdy(p); float D = length(V), px = D * uPix; vec3 d = V / D, W = normalize(vB.xyz * .75 + G * .5), A = abs(W); A *= A; A *= A;
      vec4 big = texture(uNoise, p.xz / 330.), mid = texture(uNoise, p.xz / 71. + p.y / 210.), t1 = texture(uNoise, p.xz / 5.3 + p.y / 7.1);
      float torn = (t1.r - .5) * .30 + (mid.g - .5) * .16, steep = 1. - smoothstep(.42, .66, W.y + torn);
      // ---------------------------------------------------------------- the wall: thrown on from the side or from the front; at a corner the two melt into each other
      float lean = (A.x - A.z) / (A.x + A.z + 1e-4), mixed = smoothstep(-.3, .3, lean); bool side = lean > 0.;
      vec2 ax = side ? vec2(.3, 1.) : vec2(1., -.3); float o2 = side ? 0. : .37;
      #define WALL(v) vec2(dot((v).xz, ax), (v).y)
      vec2 u = WALL(p) + vec2(0., vP.w), gx = WALL(dx), gy = WALL(dy), into = vec2(0.);
      float deep = 2.9 * steep * smoothstep(0., .5, abs(lean)) * smoothstep(.4, .2, px), lod = log2(max(px * ${f1(size / STONES)}, 1.)), own = .5, hollow = 1.;
      if (deep > .03) {
        into = WALL(d) * deep / max(-dot(d, G), .24); vec2 q = u - into * .35, w = walkIn(q / ${f1(STONES)} + o2, into / ${f1(STONES)}, lod); u = q + into * w.x; own = w.y;
        hollow = clamp(1. - (textureLod(uStones, u / ${f1(STONES)} + o2, lod + 4.5).r - own) * 2.4, .22, 1.15);
      }
      float w2 = 1. - smoothstep(.12, .50, px), w3 = 1. - smoothstep(.05, .22, px);
      vec4 c1 = TEXG(uCliff, u / 121. + o2, gx / 121., gy / 121.), c2 = TEXG(uCliff, u / ${f1(STONES)} + o2, gx / ${f1(STONES)}, gy / ${f1(STONES)}), c3 = TEXG(uCliff, (u / ${f1(STONES)} + o2) * 3. + .13, gx / ${f1(STONES / 3)}, gy / ${f1(STONES / 3)}), c4 = TEXG(uCliff, u.yx / 3.9 + .4, gx.yx / 3.9, gy.yx / 3.9);
      if (abs(lean) < .3 && steep > .06) {
        vec2 bx = side ? vec2(1., -.3) : vec2(.3, 1.), v = vec2(dot(p.xz, bx), p.y + vP.w), hx = vec2(dot(dx.xz, bx), dx.y), hy = vec2(dot(dy.xz, bx), dy.y); float k = side ? 1. - mixed : mixed, o3 = side ? .37 : 0.;
        c1 = mix(c1, TEXG(uCliff, v / 121. + o3, hx / 121., hy / 121.), k); c2 = mix(c2, TEXG(uCliff, v / ${f1(STONES)} + o3, hx / ${f1(STONES)}, hy / ${f1(STONES)}), k);
      }
      vec2 s = (c1.rg - .5) * .8 + (c2.rg - .5) * 1.4 * w2 + (c3.rg - .5) * 1.0 * w3 + (c4.gr - .5) * .55 * w3;
      vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5), wn = normalize(G + (-tx * s.x * sign(dot(tx, side ? vec3(0., 0., -sign(G.x)) : vec3(sign(G.z), 0., 0.)) + 1e-5) - vec3(0., 1., 0.) * s.y) * 1.45), n = wn;
      vec4 r1 = texture(uNoise, u / vec2(94., 151.) + o2), r2 = texture(uNoise, u / vec2(27., 38.) + o2 + .2), r3 = texture(uNoise, u / 3.7 + .1);
      float bed = texture(uNoise, vec2(.23, (u.y + (r1.r - .5) * 16.) / 150.)).r, crack = mix(1., c1.a, .30) * mix(1., c2.a, .55 * w2) * mix(1., c3.a, .45 * w3);
      vec3 rock = mix(vec3(.105, .098, .108), vec3(.235, .205, .178), smoothstep(.38, .60, bed * .6 + r1.r * .4)); rock = mix(rock, vec3(.30, .215, .135), smoothstep(.52, .66, r1.r * .6 + r2.r * .4) * .5);
      float run = texture(uNoise, vec2((p.x * .8 + p.z) / 21., p.y / 260. + .3)).r * .72 + r2.r * .28, wet = smoothstep(.50, .62, run) * uWet, high = c2.b * .6 + c3.b * .4;
      rock *= mix(1., .42, wet) * mix(.38, 1.10, crack) * (.62 + .50 * high + .28 * r3.r) * (.80 + .40 * c4.b);
      // lichen: pale rings on what is dry and stands out
      vec4 r4 = texture(uNoise, u.yx / 1.31 + .7); float lichen = smoothstep(.60, .70, r4.g * .55 + r2.r * .45 + (high - .5) * .2) * (1. - wet) * w2; rock = mix(rock, vec3(.33, .34, .275), lichen * .5); rock *= .86 + .28 * mix(.5, r4.r, w3);
      // ---------------------------------------------------------------- moss: velvet cushions, first in the cracks and on every ledge
      float cav = vC.b, moss = r1.r * .30 + r2.r * .30 + big.g * .10 + run * .30 + G.y * .30 - .04 + (wn.y - G.y) * .30 + (.55 - high) * .16 * w2 + (r3.r - .5) * .14; float velvet = smoothstep(.485, .555, moss) * steep; float lush = 1. - steep;
      vec3 alb = rock, leaf = vec3(0.); float gloss = (.25 + .75 * wet) * uWet, soft = 0., glow = 0., dark = 1., rim = pow(1. - max(dot(G, -d), 0.), 2.);
      if (velvet > .01) {
        vec4 m1 = texture(uNoise, u / 1.55 + o2), m2 = texture(uNoise, u.yx / .62); float edge = smoothstep(.0, .35, velvet) * (1. - smoothstep(.35, .95, velvet)), hum = m1.r * .6 + m2.r * .4;
        vec3 m = mix(vec3(.026, .060, .012), vec3(.082, .145, .028), smoothstep(.30, .70, hum + (high - .5) * .4)); m = mix(m, vec3(.135, .155, .038), smoothstep(.56, .70, r2.g) * .5); m *= .45 + 1.0 * hum;
        alb = mix(alb, m, velvet) * (1. - .45 * edge); n = normalize(mix(n, normalize(G + vec3(m1.b - .5, m1.a - .5, m2.b - .5) * 1.3 + vec3(m2.a - .5, .1, m2.r - .5) * .8 * w3), velvet * .9)); gloss *= 1. - velvet; soft = velvet * .7; glow = rim * velvet;
      }
      // ---------------------------------------------------------------- the flats: leaves over leaves over leaves
      if (lush > .02) {
        bool top = W.y > .6 || A.y > max(A.x, A.z);
        #define DOWN(v) (top ? (v).xz : side ? (v).zy : (v).xy)
        vec2 g = DOWN(p), ga = DOWN(dx), gb = DOWN(dy); float K = 7.3, l1 = log2(max(px * 512. / K, 1.)), room = 1.05 * smoothstep(.55, .22, px), h1 = .5, sunIn = 1.;
        if (room > .02) { vec2 w = DOWN(d) * room / max(-dot(d, G), .30), q = g - w * .3, k = leafIn(q / K, w / K, l1, uRays.x); g = q + w * k.x; h1 = k.y; }
        vec4 L = TEXG(uLeaf, g / K, ga / K, gb / K), S = TEXG(uLeaf, g.yx / 2.6 + .3, ga.yx / 2.6, gb.yx / 2.6), L0 = texture(uLeaf, p.xz / 83. + p.y / 190.); if (room <= .02) h1 = L.b;
        float below = smoothstep(.42, .20, h1) * w3, id = mix(L.a, S.a, below), hh = mix(L.b, S.b * .6, below); vec2 sl = mix(L.rg, S.gr, below) - .5;
        // the rib in the middle of each leaf and its paler edge come from the slope of the picture
        vec4 T = TEXG(uLeaf, g / K + .002, ga / K, gb / K); float vein = smoothstep(.02, .10, abs(T.b - L.b)) * (1. - below) * w3;
        leaf = mix(vec3(.018, .060, .016), vec3(.110, .225, .034), clamp(.12 + id * .62 + hh * .42, 0., 1.)); leaf = mix(leaf, vec3(.200, .260, .030), smoothstep(.70, .95, id) * .55 + smoothstep(.55, .72, mid.r + big.r * .2 - .06) * .35); leaf = mix(leaf, vec3(.060, .150, .085), smoothstep(.18, .05, id) * .5);
        leaf *= (.55 + .55 * smoothstep(.10, .62, hh)) * (.50 + .74 * L0.b) * (.90 + .24 * t1.r); leaf *= 1. + .35 * vein;
        if (dot(uSun, G) > .02 && room > .1) sunIn = leafSun(g / K, DOWN(uSun) * room * (1. - h1) / max(dot(uSun, G), .25) / K, h1, l1, uRays.y);
        vec3 ln = normalize(normalize(G + vec3(0., .45, 0.)) - (top ? vec3(sl.x, 0., sl.y) : side ? vec3(0., sl.y, sl.x) : vec3(sl.x, sl.y, 0.)) * 2.1 + vec3(L0.r - .5, 0., L0.g - .5) * -1.6);
        alb = mix(alb, leaf, lush); n = normalize(mix(n, ln, lush)); dark = mix(dark, mix(.30, 1., smoothstep(.12, .55, hh)), lush); dark *= mix(1., sunIn * .5 + .5, lush); gloss = mix(gloss, .42 * uWet * smoothstep(.25, .55, hh), lush); soft = mix(soft, 1., lush); glow = mix(glow, (.35 + .65 * id) * sunIn, lush); own = mix(own, .5, lush); hollow = mix(hollow, 1., lush); deep *= steep;
        lush *= 1.;
        alb = max(alb, 0.); wet = mix(wet, 0., lush); if (lush > .5) crack = 1.; steep = 1. - lush; leaf *= sunIn;
      }
      // ---------------------------------------------------------------- the digger's road: raw red earth with clods in it, only where it has been
      vec2 q = p.xz - uRoad.xy; float along = dot(q, uRoad.zw), across = abs(dot(q, vec2(-uRoad.w, uRoad.z))), road = vC.a * smoothstep(uCut + 2., uCut - 3., along + (mid.r - .5) * 6.);
      if (road > .01) {
        vec4 e = texture(uNoise, p.xz / 9.), e2 = texture(uNoise, p.xz / 2.7), e3 = texture(uNoise, p.xz / .83); float rut = smoothstep(.30, .45, abs(fract(along / 3.1) - .5)) * smoothstep(8., 10., across) * step(across, 19.);
        vec3 soil = mix(vec3(.105, .056, .034), vec3(.255, .140, .078), e.r * .6 + e2.r * .4 + e3.r * .3 - .2) * (1. - .45 * rut) * (.6 + .7 * e3.g) * mix(1., .65, steep); alb = mix(alb, soil, road); n = normalize(mix(n, normalize(G + vec3(e.b - .5, 0., e.a - .5) * -1.2 + vec3(e2.b - .5, 0., e2.a - .5) * -.9 + vec3(e3.b - .5, 0., e3.a - .5) * -.8 * w3), road)); soft *= 1. - road; glow *= 1. - road; leaf *= 1. - road; gloss *= 1. - road * .6;
      }
      float shore = smoothstep(7., 1.5, p.y + (mid.r - .5) * 5.); alb = mix(alb, vec3(.085, .080, .062) * (.6 + .8 * r2.r), shore * .85); soft *= 1. - shore; leaf *= 1. - shore; glow *= 1. - shore;
      // ---------------------------------------------------------------- light
      float ao = vC.r * mix(1., .5 + .5 * smoothstep(.1, .45, cav), .8) * hollow * dark, gn = dot(n, uSun), up = dot(uSun, G), nl = mix(max(gn, 0.), smoothstep(-.25, 1., gn), soft * .8), sh = 0.; nl *= mix(smoothstep(-.02, .22, up), 1., soft * .6);
      if (nl > 0.) { sh = sunAt(p, G, vN.w) * vB.w * mix(1., dark, soft); if (sh > .02 && deep > .2) sh *= walkOut(u / ${f1(STONES)} + o2, WALL(uSun) / ${f1(STONES)} * min(deep * (1. - own) / max(up, .08), 12.), own, lod); }
      vec3 amb = uAmbSky * ao * (.34 + .66 * ao) * (.66 + .50 * n.y) * 1.15 + uBounce * vC.g * (1.0 - .35 * n.y) * .8 + uAmbLow * (.4 + .6 * ao);
      vec3 col = alb * (uSunCol * nl * sh + amb * mix(1., crack, .4)) + alb * bang(p, n);
      col += leaf * vec3(2.4, 2.1, .6) * (1. - steep) * uSunCol * sh * pow(max(dot(d, uSun), 0.), 3.) * .5 * (.4 + glow) + alb * glow * (uSunCol * sh * .22 + uAmbSky * .30 * ao);   // the sun shines through the leaves, and every cushion has a bright rim
      float Fr = .03 + .60 * pow(1. - max(dot(n, -d), 0.), 5.); vec3 H = normalize(uSun - d), rf = reflect(d, n);
      col += (skyGrad(vec3(rf.x, abs(rf.y), rf.z)) * Fr * ao * .55 + uSunCol * (pow(max(dot(n, H), 0.), 60.) * .45 + pow(max(dot(n, H), 0.), 420.) * 1.1 * w3) * sh * smoothstep(0., .1, gn)) * gloss;
      o = vec4(haze(col, p), 1.);
    }
  `
});
