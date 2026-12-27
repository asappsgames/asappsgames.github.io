// Metal, paint, wood and glass: one material for every machine, the rifle and the viaduct. Also the two ways to put a model into the world:
// machine() for something in one piece, skeleton() for something that is built from the start out of the pieces it will break into.
import * as THREE from 'three';
import { f1 } from './core.js';

// what the cloud picture covers: left to right, horizon to top
export const SKY_AZ = 200 * Math.PI / 180, SKY_EL = 42 * Math.PI / 180;

// Vertex colour = (shade, material, tint, move or piece). dev/canyon-sniper/kit.py has the same list. Base colour, metal, roughness:
const KIT = [
  ['#5d6167', 0.92, 0.40], ['#d9a04a', 1, 0.25], ['#0f4a50', 0, 0.30], ['#6b3a1c', 0, 0.36], // steel, brass, teal paint, wood
     ['#17181b', 0, 0.72], ['#ff5a1c', 0, 0.5], ['#10181c', 0, 0.05], ['#b9bdc2', 1, 0.20], // rubber, ember, glass, chrome
     ['#dcc8a2', 0, 0.85], ['#c4714a', 1, 0.30], ['#132c33', 0, 0.34], ['#d8cba8', 0, 0.42], // stone, copper, deep teal, cream paint
     ['#0c0b0c', 0, 0.9], ['#33451f', 0, 0.8], ['#5a4030', 0, 0.85], ['#5fe9ff', 0, 0.1], // soot, leaf, timber, power cell
];

// how far the two noises of dirt and wear stretch, metres: a hull of 270 m needs bigger ones, or the pattern shows
const GRAIN = `
#ifdef PLATES
#define WIDE 27.
#define FINE 4.3
#else
#define WIDE 5.3
#define FINE .83
#endif
`;
export const ENV = /* glsl */`
    uniform sampler2D uSky;
    vec3 envAt(vec3 r, float rough) {   // what polished things see: sky and clouds above, sunlit rock below
      vec3 up = normalize(vec3(r.x, abs(r.y) + .015, r.z)), sky = skyGrad(up);
      vec4 k = textureLod(uSky, vec2(atan(r.x, -r.z) / ${f1(SKY_AZ)} + .5, asin(up.y) / ${f1(SKY_EL)}), 2.5 + rough * 6.);
      sky = mix(sky, uSunCol * k.r * k.r * .5 + uAmbSky * .55, k.a * smoothstep(.0, .08, up.y) * .9);
      float t = -r.y, wall = texture(uNoise, vec2(atan(r.x, -r.z) * .35, .4)).r;
      vec3 rock = uBounce * mix(vec3(.306, .368, .457), vec3(.097, .105, .157), smoothstep(-.05, .75, t)) * (.55 + .9 * wall * (1. - rough * .5));
      float w = .025 + rough * .60, h = (wall - .42) * .22 * (1. - rough);
      return mix(rock, sky, smoothstep(-w, w, r.y - h));
    }
    float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (3.1416 * d * d); }
    float gF0 = .045;
    vec3 surface(vec3 N, vec3 V, vec3 alb, float metal, float rough, float ao, float sun, vec3 wp) {   // V: from the surface to the eye
      vec3 F0 = mix(vec3(gF0), alb, metal), H = normalize(V + uSun);
      float nl = max(dot(N, uSun), 0.), nv = max(dot(N, V), .03), nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.), a = max(rough * rough, .012);
      vec3 F = F0 + (1. - F0) * pow(1. - vh, 5.);
      float k = a * .5 + .02, G = .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k));
      vec3 spec = min(F * ggx(nh, a) * G, vec3(30.));
      vec3 Fe = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.), amb = uAmbSky * (.62 + .55 * N.y) * 1.05 + uBounce * vec3(.2, .224, .271) * (.62 - .50 * N.y);
      float so = clamp(pow(nv + ao, 1.5) - 1. + ao, 0., 1.);
      vec3 r = reflect(-V, N);
      return alb * (1. - metal) * (uSunCol * nl * sun * .92 + amb * ao) + spec * uSunCol * nl * sun * 1.3 + envAt(r, rough) * Fe * so;
    }
  `;
const METAL_VS = /* glsl */`
    uniform vec4 uQ;
#ifdef BONES
    uniform vec4 uBone[BONES * 2], uPivot[BONES];
#endif
    uniform float uUs, uRoll; in vec4 aN, aC;
#ifdef RIFLE
    uniform vec2 uWipe;   // where one part takes the place of another: everything beyond that plane is pressed flat onto it. z of the plane, 1: what lies behind stays, -1: what lies ahead stays
#endif
    in vec2 aU; out vec3 vP, vN, vL, vO; flat out vec4 vI;
    out vec2 vS;
#ifdef PLATES
    out vec2 vPl;
#endif
#ifdef BONES
    out vec4 vB; flat out vec3 vH; flat out vec4 vQ;
#endif
#ifdef SEAM
    flat out float vMark;   // 1: this piece is what counts just now
#endif
    void main() {
      vec3 p = position * uQ.w + uQ.xyz, n = aN.xyz;
#ifdef RIFLE
      if (uWipe.y > .5) p.z = max(p.z, uWipe.x); else if (uWipe.y < -.5) p.z = min(p.z, uWipe.x);
#endif
      vL = p; vO = n; vI = aC; vS = vec2(aC.r, 0.);
      int m = int(aC.a * 255. / 32. + .5); vec2 u = aU * uUs;
#ifdef PLATES
      vPl = u;
#endif
#ifdef MOVES
      if (m == 1) {
        float a = -uRoll / u.x, c = cos(a), s = sin(a);
        mat2 R = mat2(c, s, -s, c); p.yz = R * (p.yz - u) + u;
        n.yz = R * n.yz;
      }   // wheels: u = radius (= axle height), z
      else if (m == 2 || m == 3) {
        float a = -uRoll / 2.45; vec2 o = vec2(sin(a), cos(a)) * 1.05;
        p.y += o.x * (m == 2 ? 1. : u.x); p.z += o.y;
      }   // rods follow the pins
      else if (m == 4) p.z += cos(-uRoll / 2.45) * 1.05;
      else if (m == 5) {
        float a = uTime * 34., c = cos(a), s = sin(a);
        mat2 R = mat2(c, s, -s, c); p.xz = R * (p.xz - u) + u;
        n.xz = R * n.xz;
      }
#endif
#ifdef BONES
      int b = int(aC.a * 255. + .5); vec4 bq = uBone[b * 2 + 1];
      vec3 bp = uBone[b * 2].xyz, bc = uPivot[b].xyz;
      p = p - bc;
      {
        float w = uPivot[b].w, st = floor(w / 1048576.);
        w -= st * 1048576.; vB = vec4(p, st * clamp(length(bp) * .12, 0., 1.));
        vH = vec3(mod(w, 128.), mod(floor(w / 128.), 128.), floor(w / 16384.)) * .5;
      }
      p += 2. * cross(bq.xyz, cross(bq.xyz, p) + bq.w * p) + bc + bp;
      n += 2. * cross(bq.xyz, cross(bq.xyz, n) + bq.w * n);
      vQ = bq;
#endif
#ifdef SEAM
      vMark = uBone[b * 2].w;
#endif
      mat4 M = modelMatrix;
#ifdef USE_INSTANCING
      M = M * instanceMatrix;
#endif
      vec4 w = M * vec4(p, 1.); vP = w.xyz; vN = mat3(M) * n;
      gl_Position = CLIP(w);
    }
  `;
const METAL_FS = ENV + GRAIN + /* glsl */`
    uniform mat3 uKit[16]; uniform float uHeat, uSand, uSeed, uFlash;
#ifdef RIFLE
    uniform vec2 uWipe;
    uniform vec3 uLook[7];   // steel dark and light; stock dark, light and worn edge; enamel; leather
    uniform float uFill;   // how full the glass bulbs are with light, 0..1
    uniform sampler2D uEtch;   // the lines on the glass, seen from outside too
    uniform vec2 uShow;    // the armoury has a light of its own, the same in every place: how much of it, and how bright it must be for the exposure of the place
    const vec3 KEY = vec3(-.680, .682, -.269), RIM = vec3(.800, .500, -.332), KEYC = vec3(2.75, 2.20, 1.58), RIMC = vec3(1.90, 2.70, 4.00);
    /** what polished things see in there: a big warm window in front on the left, a cool strip behind, a soft ceiling, a warm floor */
    vec3 room(vec3 r, float rough) {
      float w = .04 + rough * .55; vec3 c = mix(vec3(.060, .044, .034), vec3(.20, .235, .31), smoothstep(-.20 - w, .85 + w, r.y));
      c += KEYC * .92 * smoothstep(.76 - w * .8, .88 + w * .5, dot(r, KEY)) + RIMC * .80 * smoothstep(.76 - w * .8, .90 + w * .5, dot(r, RIM)) + vec3(.42, .35, .28) * smoothstep(.70 - w, .88 + w, dot(r, vec3(-.62, -.10, .778)));
      return c;
    }
    vec3 studio(vec3 N, vec3 V, vec3 alb, float metal, float rough, float ao) {
      vec3 F0 = mix(vec3(gF0), alb, metal), r = reflect(-V, N), d = vec3(0.); float nv = max(dot(N, V), .03), a = max(rough * rough, .014), so = clamp(pow(nv + ao, 1.5) - 1. + ao, 0., 1.);
      vec3 spec = vec3(0.); for (int i = 0; i < 2; i++) { vec3 L = i == 0 ? KEY : RIM, C = i == 0 ? KEYC : RIMC, H = normalize(L + V); float nl = max(dot(N, L), 0.), k = a * .5 + .02; d += C * nl * mix(1., ao, .6); spec += C * nl * min((F0 + (1. - F0) * pow(1. - max(dot(V, H), 0.), 5.)) * ggx(max(dot(N, H), 0.), a) * .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k)), vec3(24.)) * mix(1., ao, .5); }
      d += (mix(vec3(.26, .205, .165), vec3(.42, .46, .56), N.y * .5 + .5) + vec3(.34, .29, .24) * max(dot(N, V), 0.)) * ao;      // ceiling, floor, and a little from where one stands
      vec3 Fe = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.);
      return alb * (1. - metal) * d + spec * .8 + room(r, rough) * Fe * so;
    }
    uniform vec4 uLookK, uGrip;   // stock: 0 oiled wood, 1 lacquer, 2 charred with embers; engraving: 0 sun, 1 feathers, 2 brushed; how rough the steel is; how much the figure of the wood shows. grip: z, half length, y, on
#endif
    in vec3 vP, vN, vL, vO; flat in vec4 vI;
    in vec2 vS;
#ifdef CUT
    uniform vec4 uCut, uTear;   // torn in two: beyond this plane (in the space of the model) nothing is left. uTear: how ragged, which half (1 or -1), how hot the edge still is, which way its triangles turn
#endif
#ifdef PLATES
    in vec2 vPl;
#endif
#ifdef BONES
    in vec4 vB; flat in vec3 vH; flat in vec4 vQ;
#endif
#ifdef SEAM
    flat in float vMark;
#endif
#ifdef STONEWORK
    // A block that has broken off: how deep a point (measured from the middle of the block) lies in what is left of it. Below 0 the stone is gone: most at the edges, here and there a whole corner
    float left_(vec3 b) {
      vec3 e = vH - abs(b), l = b + vH * 7.3;
      float n = textureLod(uNoise, l.xy / 13. + l.z / 19., 1.).r, n2 = textureLod(uNoise, l.zy / 4.1 + l.x / 9., 2.).r, n3 = textureLod(uNoise, l.xz / 37. + l.y / 47., 0.).r;
      return max(min(e.x, e.y), min(max(e.x, e.y), e.z)) - ((n - .30) * 5.5 + (n2 - .5) * 1.8 + max(n3 - .52, 0.) * 22.) * vB.w;
    }
#endif
    void main() {
#ifdef CUT
      float rim_ = 9.;
      if (uCut.w < 90.) {
        rim_ = uTear.y * (uCut.w - dot(vL, uCut.xyz) + (texture(uNoise, vL.xy / 6.1 + vL.z / 7.9).r - .5 + (texture(uNoise, vL.zy / 1.7 + vL.x / 2.3).r - .5) * .45) * uTear.x);
        if (rim_ < 0.) discard;
      }
#endif
#ifdef STONEWORK   // only here: a shader that may throw pixels away loses the free hiding of what lies behind
      // Stone breaks along no straight line, and it is stone all through: where the edge is gone the ray goes on until it meets what is left
      float raw = 0., lump = 0.; vec3 rubble = vec3(0.);
      if (vB.w > .01 && int(vI.g * 16.) == 8) {
        if (!gl_FrontFacing) discard;
        lump = left_(vB.xyz);
        if (lump < 0.) {
          vec3 d = normalize(vP - uCam), b = vB.xyz; d += 2. * cross(-vQ.xyz, cross(-vQ.xyz, d) + vQ.w * d);
          float was = lump, step_ = .35; bool met = false;
          for (int i = 0; i < 8; i++) {
            b += d * step_; lump = left_(b);
            if (lump > 0.) { b -= d * step_ * lump / (lump - was); met = true; break; }
            vec3 e = vH - abs(b);
            if (min(min(e.x, e.y), e.z) < -.02) break;
            was = lump; step_ *= 1.35;
          }
          if (!met) discard;
          vec2 e = vec2(.3, 0.); raw = 1.; lump = distance(b, vB.xyz);
          rubble = normalize(left_(b) - vec3(left_(b + e.xyy), left_(b + e.yxy), left_(b + e.yyx)) + 1e-5);
          rubble += 2. * cross(vQ.xyz, cross(vQ.xyz, rubble) + vQ.w * rubble);
        } else raw = smoothstep(1.1, .0, lump) * vB.w * .8;
      }
#endif
      vec3 V = uCam - vP; float D = length(V), px = D * uPix;
      V /= D; vec3 N = normalize(vN);
#ifdef STONEWORK
      if (raw > .99) N = normalize(rubble + V * .4);
#endif
      if (dot(N, V) < 0. && !gl_FrontFacing) N = -N;
      int id = int(vI.g * 16.); mat3 K = uKit[id];
      vec3 alb = K[0]; float metal = K[1].x, rough = K[1].y, ao = vS.x, tint = vI.b;
#ifdef STONEWORK
      ao = mix(.42, 1., ao);
#endif
      float bend = smoothstep(2.2, 11., length(fwidth(N)) / max(px, 1e-4)) * smoothstep(.05, .012, px);
#ifdef STONEWORK
      bend *= 1. - step(.01, raw);
#endif
      // how sharply the surface turns here: edges lose their paint first
      vec3 A = abs(vO); A *= A; A *= A;
      A /= A.x + A.y + A.z; vec2 q = A.y > .5 ? vL.xz : A.x > A.z ? vL.zy : vL.xy;
      vec4 g = texture(uNoise, vL.zy / WIDE + uSeed) * A.x + texture(uNoise, vL.xz / WIDE + uSeed) * A.y + texture(uNoise, vL.xy / WIDE + uSeed) * A.z, f = texture(uNoise, vL.zy / FINE) * A.x + texture(uNoise, vL.xz / FINE) * A.y + texture(uNoise, vL.xy / FINE) * A.z;
      float up = smoothstep(.35, .9, N.y);
      float view = 0.;
#ifdef RIFLE
      vec3 ember = vec3(0.); float cut_ = 0.;
      vec4 g1 = texture(uNoise, q * 5.1), g2 = texture(uNoise, q * 31.);
      if (id != 15) bend = clamp(length(fwidth(N)) / max(px, 1e-6) * .0035, 0., 1.);
      if (id == 3) {   // walnut: dark figure along the grain, oil finish, cut chequering where the hand would hold it
        float gz = vL.z + (g1.r - .5) * .05;
        vec2 w = vec2(vL.x * 7. - vL.y * 10. + sin(vL.z * 9. + vL.x * 20.) * .06 + (texture(uNoise, vec2(vL.z * .8, .3)).r - .5) * .5, gz);
        float a = texture(uNoise, w * vec2(1.7, .55)).r, b = texture(uNoise, w * vec2(6.3, .8)).r, c = texture(uNoise, vec2(w.x * 34., vL.z * 5.)).r, d = texture(uNoise, vec2(w.x * 90., vL.z * 17.)).r;
        alb = mix(uLook[2], uLook[3], smoothstep(.34, .64, a * .55 + b * .45));
        alb *= mix(1., mix(.62, 1.15, smoothstep(.36, .54, b)) * (.70 + .38 * c + .22 * d), uLookK.w); rough = .30 + (c - .5) * .16 + .10 * smoothstep(.5, .7, g1.r);
        gF0 = .020;
        float nv3 = max(dot(N, V), 0.);
        if (uLookK.x > 6.5) {   // a night under lacquer: stars at two depths, a violet cloud, now and then one that falls
          alb = mix(uLook[2], uLook[3], smoothstep(.42, .70, g1.r)); rough = .07; gF0 = .055; vec2 lean = vec2(V.z, V.y) * .012;
          for (int i = 0; i < 2; i++) { vec2 p = (q + lean * float(i)) * (i == 0 ? 46. : 88.), c = floor(p), f = fract(p) - .5; float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5), h2 = fract(h * 57.31); float st = step(i == 0 ? .80 : .72, h) * smoothstep(i == 0 ? .20 : .16, .0, length(f - (vec2(h2, fract(h * 91.7)) - .5) * .55)); ember += mix(vec3(1.5, 1.8, 2.7), vec3(2.6, 2.0, 1.2), step(.6, h2)) * st * (.35 + .65 * h2) * (.62 + .38 * sin(uTime * (1. + 3. * h2) + h * 60.)) * (i == 0 ? 1.5 : .7); }
          float tt = fract(uTime * .11), z0 = mix(.72, -.62, tt * 2.6), y0 = -.012 + .02 * sin(floor(uTime * .11) * 5.); ember += vec3(2.6, 2.9, 3.6) * step(tt, .385) * smoothstep(.0042, .0, abs(vL.y - y0 - (vL.z - z0) * .10)) * smoothstep(.0, .012, vL.z - z0) * exp(-max(vL.z - z0, 0.) * 14.);
        } else if (uLookK.x > 5.5) {   // copper that has seen a hundred winters
          float pat = smoothstep(.40, .60, g1.r * .62 + g2.r * .28 + (1. - ao) * .40 + max(N.y, 0.) * .06 - bend * .25); alb = mix(uLook[2] * (.75 + .5 * g2.r), uLook[3] * (.55 + .8 * g2.r), pat); metal = 1. - pat; rough = mix(.24 + .14 * g2.r, .78, pat);
        } else if (uLookK.x > 4.5) {   // porcelain: waves painted in blue under the glaze
          vec2 u = vec2(vL.z * 47., atan(vL.y + .030, vL.x) * 3.0); float rw = floor(u.y), x = fract(u.x + rw * .5) - .5, d = length(vec2(x, fract(u.y))), fw = max(px * 60., .02), ink = 0.; if (d > .5) { x = fract(u.x + rw * .5 + .5) - .5; d = length(vec2(x, fract(u.y) + .0)); d = d > .5 ? .5 : d; }
          for (int i = 0; i < 3; i++) ink = max(ink, smoothstep(fw + .030, .012, abs(d - .47 + float(i) * .14))); float zone = smoothstep(-.05, .05, sin(vL.z * 21. + 1.)), line_ = smoothstep(.10 + fw, .05, abs(sin(vL.z * 21. + 1.)));
          alb = mix(uLook[2], uLook[3] * (.65 + .8 * g2.r), max(ink * zone * (.72 + .5 * g1.r), line_ * .9)); rough = .06; gF0 = .060; alb *= 1. - .10 * smoothstep(.05, .0, g2.g) * smoothstep(.0012, .0004, px);
        } else if (uLookK.x > 3.5) {   // jade: clouds and veins, light goes a little way in
          vec4 k1 = texture(uNoise, q * 2.7 + g1.r * .22), k2 = texture(uNoise, q * 7.3 + k1.r * .3); alb = mix(uLook[2], uLook[3], smoothstep(.34, .66, k1.r * .7 + k2.r * .3)); alb = mix(alb, uLook[4], smoothstep(.045, .0, abs(k1.r - .52)) * .45 + smoothstep(.62, .8, k2.r) * .25); rough = .11 + .06 * g2.r; gF0 = .055; ember += alb * pow(1. - nv3, 2.) * (uAmbSky + uSunCol * .25) * .30;
        } else if (uLookK.x > 2.5) {   // mother-of-pearl, laid in pieces between threads of gold
          vec4 k1 = texture(uNoise, q * 3.1); float cell_ = k1.g, own_ = texture(uNoise, floor(q * 34.) / 97.).r; vec3 h = .5 + .5 * cos(6.2832 * (g1.r * 1.3 + own_ * .8 + nv3 * 1.2 + vL.z * 5. + vec3(0., .33, .67)));
          alb = mix(uLook[2] * (.80 + .35 * g2.r), h * uLook[3], .27); rough = .14 + .10 * g2.r; gF0 = .07; float seam = smoothstep(.055, .025, cell_); alb = mix(alb, vec3(.85, .52, .17), seam); metal = seam; rough = mix(rough, .25, seam);
        } else if (uLookK.x > 1.5) {   // charred: a net of cracks, and the fire in them breathes
          vec4 k1 = texture(uNoise, vec2(q.x * 3.3 + g1.r * .10, q.y * 1.5)), k2 = texture(uNoise, vec2(q.x * 9.1 + .3, q.y * 4.7 + g1.r * .1));
          float breath = .55 + .45 * sin(uTime * 1.3 + g1.r * 14.), fire = smoothstep(.115, .02, k1.g) * smoothstep(.40, .56, g1.r) + smoothstep(.12, .03, k2.g) * smoothstep(.50, .62, g1.r) * .7;
          alb *= (.45 + 1.1 * g2.r) * smoothstep(.0, .22, k1.g) * mix(.7, 1., smoothstep(.0, .22, k2.g)); rough = .72 - .35 * k2.r;
          N = normalize(N + (vec3(k1.b, k1.a, k2.b) - .5) * .9 * smoothstep(.0016, .0004, px)); ember = vec3(7., 1.35, .12) * fire * breath;
        } else if (uLookK.x > .5) {   // lacquer: deep colour under glass, with a breath of gold dust in it
          float dust = smoothstep(.735, .80, texture(uNoise, q * 23.).r * .55 + texture(uNoise, q * 61. + .4).r * .45) * smoothstep(.0022, .0006, px);
          alb = mix(alb, vec3(1., .66, .22) * 1.1, dust * .9); rough = .10 + .05 * g1.r; gF0 = .055; metal = dust * .8;
        }
        float zone = uGrip.w * smoothstep(.0, .004, uGrip.y - abs(vL.z - uGrip.x)) * smoothstep(.0, .003, .0095 - abs(vL.y - uGrip.z + (vL.z - uGrip.x) * .02));
        if (zone > .01) {
          vec2 d = vec2(vL.z + vL.y, vL.z - vL.y) / .0030;
          vec2 t = abs(fract(d) - .5); float cut = smoothstep(.36, .48, max(t.x, t.y));
          alb *= 1. - .62 * cut * zone;
          N = normalize(N + normalize(vN) * 0. + mat3(1.) * vec3(0., (fract(d.x) - fract(d.y)), 0.) * .5 * zone * smoothstep(.0016, .0004, px));
          rough += .25 * zone;
        }
        alb = mix(alb, uLook[4], bend * .30);
      }   else if (id == 11) {   // engraved silver: a rising sun with rays, a border and small waves
        float top = step(.6, abs(vO.y));
        vec2 e = top > .5 ? vec2(vL.x, vL.z) : vec2(vL.y + .008, vL.z);
        vec2 c = e - vec2(top > .5 ? 0. : -.012, -.045);
        float r = length(c), an = atan(c.x, -c.y);
        float ln = 0.; float wd = max(px * 1.2, .00028);
        float ray = abs(fract(an * 28. / 6.2832) - .5) * r * 6.2832 / 28.;
        ln = max(ln, smoothstep(wd * 1.6, wd * .5, ray) * smoothstep(.007, .009, r) * smoothstep(.046, .040, r));
        for (int i = 0; i < 4; i++) ln = max(ln, smoothstep(wd * 1.5, wd * .5, abs(r - (.0065 + float(i) * .0016 + (i == 3 ? .030 : 0.)))));
        vec2 b = vec2(top > .5 ? .0168 : .0175, 0.);
        ln = max(ln, smoothstep(wd * 1.5, wd * .5, abs(abs(e.x) - b.x + .0016)));
        vec2 v = vec2(e.x, e.y - .127) / .0062; float row = floor(v.y), u = fract(v.x + row * .5) - .5;
        float sc = length(vec2(u, fract(v.y) - 0.));
        if (abs(e.y - .127) < .030) ln = max(ln, max(smoothstep(.10, .03, abs(sc - .46)), smoothstep(.10, .03, abs(sc - .26))) * step(abs(e.x), b.x - .002));
        if (uLookK.y > 1.5) ln = max(smoothstep(wd * 1.5, wd * .5, abs(abs(e.x) - b.x + .0016)), .35 * smoothstep(.62, .68, texture(uNoise, vec2(e.x * 90., e.y * 1.3)).r));   // only brushed along
        else if (uLookK.y > .5) {   // feathers, row over row
          vec2 f = vec2(e.x / .0105, e.y / .0092); float rw = floor(f.y), x = fract(f.x + rw * .5) - .5, y = fract(f.y), fw = wd / .0100;
          for (int i = 0; i < 2; i++) {
            float yy = y + float(i), xx = i == 0 ? x : fract(x + 1.) - .5, d = length(vec2(xx * 1.9, max(yy - .75, 0.) * 1.6)) - .80;
            if (i == 0 || y < .5) { ln = i == 0 ? smoothstep(fw * 2., fw * .6, abs(d)) : ln; }
          }
          ln = max(ln, smoothstep(fw * 1.6, fw * .5, abs(x)) * step(y, .92));
          ln = max(ln, .75 * smoothstep(.20, .08, abs(fract(y * 5. - abs(x) * 5.) - .5)) * smoothstep(.46, .40, abs(x)) * smoothstep(.0011, .0004, px));
        }
        alb = vec3(.47, .45, .405); metal = 1.; rough = .30 + .18 * g1.r + .22 * (g2.r - .4);
        alb *= mix(vec3(1.), vec3(.16, .13, .12), ln * .9);
        {
          vec2 hx = vec2(e.x + e.y, e.x - e.y) / .0013;
          float hat = max(smoothstep(.36, .5, abs(fract(hx.x) - .5)), smoothstep(.36, .5, abs(fract(hx.y) - .5))) * smoothstep(.0016, .0005, px) * smoothstep(.0455, .047, r) * smoothstep(.052, .050, r);
          alb *= 1. - .6 * hat;
        }
        rough = mix(rough, .7, ln); alb *= .80 + .35 * g1.r;
      }   else if (id == 0) {
        alb = mix(uLook[0], uLook[1], g1.r) * (.7 + tint);
        metal = .92; rough = uLookK.z + .20 * (g1.r - .4) + .22 * (g2.r - .45);
        alb = mix(alb, vec3(.62, .60, .58), bend * .45);
        float scr = smoothstep(.62, .66, texture(uNoise, vec2(q.x * 3. + q.y * 41., q.y * 2.)).r);
        rough += scr * .12; alb += scr * .04;
      }   else if (id == 1 || id == 9) {
        alb *= mix(vec3(.66, .56, .46), vec3(1.05), smoothstep(.30, .56, g1.r + bend * .35));
        rough = .20 + .20 * (g1.r - .3) + .16 * g2.r;
      }   else if (id == 7) { alb *= .82 + .25 * g1.r; rough = .16 + .16 * g1.r + .1 * (g2.r - .4); }   else if (id == 13) { cut_ = 1.; rough = .02; }   // cut glass, see below
      else if (id == 8) {   // mother-of-pearl in one piece
        vec3 h = .5 + .5 * cos(6.2832 * (g1.r * 1.5 + max(dot(N, V), 0.) * 1.3 + vL.z * 9. + vec3(0., .33, .67))); alb = mix(vec3(.56, .53, .50) * (.82 + .35 * g2.r), h * .9, .30); rough = .13 + .10 * g2.r; gF0 = .07;
      }   else if (id == 6) { alb = vec3(.02, .03, .05); metal = 0.; rough = .03; view = step(.25, vL.z); }
      else if (id == 2 || id == 10) {   // enamel, chipped where hands and rock touch it
        alb = uLook[5] * (id == 10 ? .55 : 1.) * (.86 + .28 * g1.r); rough = .14 + .12 * g1.r; float chip = smoothstep(.62, .74, g2.r * .5 + bend * .7);
        alb = mix(alb, vec3(.55, .50, .44), chip); metal = chip * .9; rough = mix(rough, .4, chip);
      }   else if (id == 14) {   // leather: pores and folds
        float pore = texture(uNoise, q * 47.).g, fold = texture(uNoise, q * vec2(9., 5.)).r;
        alb = uLook[6] * (.55 + .5 * smoothstep(.05, .4, pore) + .5 * fold); alb = mix(alb, uLook[6] * 2.2, bend * .35); rough = .52 + .2 * (1. - fold);
        N = normalize(N + (vec3(g2.b, g2.a, g1.b) - .5) * .5 * smoothstep(.0016, .0004, px));
      }
#ifdef SLUG
      if (id == 9 || id == 1) {
        float an = atan(vL.y, vL.x) * .95493, gr = abs(fract(an + vL.z * 34.) - .5);
        alb = id == 9 ? vec3(.93, .50, .27) : vec3(1., .76, .38);
        alb *= .86 + .22 * g2.r; rough = .20 + .14 * g2.r;
        float cut = smoothstep(.10, .05, gr) * step(-.030, vL.z) * step(vL.z, -.0005);
        alb *= 1. - .72 * cut; rough += .3 * cut;
        float scr = smoothstep(.58, .64, texture(uNoise, vec2(an * 3., vL.z * 9.)).r);
        alb *= 1. - .25 * scr;
      }   // the marks the barrel left: they show the spin
#endif
      float dst = smoothstep(.45, .95, N.y) * smoothstep(.40, .70, g1.r * .45 + g2.r * .55) * .20 + (1. - ao) * .22;
      if (id == 3 || id == 11) dst *= .35; alb = mix(alb, vec3(.42, .28, .175), dst * uSand);
      metal *= 1. - dst * .6 * uSand; rough = mix(rough, .8, dst * .8 * uSand);
#else
      if (id == 2 || id == 10 || id == 11) {
        alb *= .72 + .56 * tint; alb *= .86 + .3 * g.r;
        float chip = smoothstep(.52, .60, f.r * .55 + bend * .55 + g.r * .1) * smoothstep(.05, .015, px);
        alb = mix(alb, vec3(.42, .30, .20), chip * .8);
        metal = chip * .6; rough = mix(rough + (g.r - .5) * .22, .5, chip);
      }   else if (id == 1 || id == 9) {
        alb *= mix(vec3(.80, .70, .60), vec3(1.05), smoothstep(.36, .60, g.r + bend * .3));
        rough += (f.r - .5) * .22 + (g.r - .5) * .12;
      }   else if (id == 0) {
        alb *= .40 + .62 * tint; alb = mix(alb, vec3(.33, .17, .09), smoothstep(.56, .72, g.r) * .5);
        rough += (f.r - .5) * .2; alb = mix(alb, vec3(.62), bend * .4);
      }   else if (id == 7) { rough += (g.r - .5) * .06; alb *= .85 + .25 * g.r; }
#endif
#ifdef PLATES
      if (id == 2 || id == 11 || id == 10) {
        // a riveted hull: courses of plates, staggered, every plate its own shade, rust and oil running down from the seams
        vec2 pl = vPl; float have = step(.01, abs(pl.x) + abs(pl.y));
        vec2 sz = vec2(3.4, 5.6);
        float row = floor(pl.x / sz.x), h1 = fract(sin(row * 91.7) * 437.5), x = pl.y / sz.y + h1, c = floor(x), r = fract(sin(dot(vec2(row, c), vec2(12.98, 78.23))) * 43758.5);
        vec2 j = vec2(fract(pl.x / sz.x), fract(x));
        vec2 m = min(j, 1. - j) * sz;
        float e = min(m.x, m.y), jw = max(px * .8, .022), seam = (1. - smoothstep(jw * .6, jw * 1.8, e)) * min(1., .06 / jw) * have, fine = smoothstep(.09, .025, px) * have;
        alb *= mix(1., .91 + .17 * r, smoothstep(1.2, .3, px) * have);
        alb *= 1. - .62 * seam;
        vec2 rv = m.x < m.y ? vec2(m.x - .16, (fract(pl.y / .42) - .5) * .42) : vec2(m.y - .16, (fract(pl.x / .42) - .5) * .42);
        float dome = length(rv), rivet = smoothstep(.052, .036, dome) * fine;
        N = normalize(N + (rivet * (1. - smoothstep(.0, .045, dome)) * .0 + rivet * .35) * normalize(vec3(rv.y, rv.x, rv.y) + 1e-4));
        alb *= 1. - .30 * smoothstep(.085, .05, dome) * (1. - rivet) * fine;
        alb = mix(alb, alb * 1.18, rivet);
        // rust that ran down from a few of the seams, soot along the belly
        float run = texture(uNoise, vec2(pl.y / 2.9 + r * 3., pl.x / 34.)).r, down = 1. - j.x, some = step(.62, r);
        alb = mix(alb, alb * vec3(1.05, .70, .48), smoothstep(.50, .78, run) * smoothstep(.0, .9, down) * .34 * have * some);
        alb *= 1. - .22 * smoothstep(.50, .80, texture(uNoise, vec2(pl.y / 17., pl.x / 41.)).r) * have;
        rough += .10 * (r - .5) + seam * .3;
      }
#endif
#ifdef STONEWORK
      if (id == 8) {   // dressed blocks: every one its own shade, dark joints, long rain marks
        vec2 w = A.y > .5 ? vL.xz : A.x > A.z ? vL.zy : vL.xy;
        float row = floor(w.y / 1.7), h = fract(sin(row * 91.7) * 437.5), len = 2.6 + 1.6 * h, c = floor(w.x / len + h), r = fract(sin(dot(vec2(row, c), vec2(12.98, 78.23))) * 43758.5);
        vec2 j = vec2(fract(w.x / len + h), fract(w.y / 1.7));
        j = min(j, 1. - j) * vec2(len, 1.7);
        float jw = max(px * .8, .035), joint = 1. - smoothstep(jw * .6, jw * 1.7, min(j.x, j.y));
        alb *= mix(1., .80 + .36 * r, smoothstep(.9, .25, px));
        alb = mix(alb, alb * vec3(1.10, .90, .74), step(.72, fract(r * 7.3)) * .6);
        alb *= .80 + .40 * g.r;
        alb *= 1. - joint * .55 * min(1., .09 / jw);
        alb *= .82 + .30 * tint;
        alb = mix(alb, vec3(.40, .28, .20), smoothstep(.52, .72, texture(uNoise, vec2(w.x / 7., w.y / 60.)).r) * .55 * (1. - A.y));
        if (raw > .01) {
          vec4 r1 = texture(uNoise, vL.xy / 2.3 + vL.z / 3.1), r2 = texture(uNoise, vL.zy / .9 + vL.x / 1.7);
          alb = mix(alb, vec3(.44, .33, .235) * (.35 + .9 * r1.r) * (.5 + .9 * r2.g), raw);
          N = normalize(N + vec3(r1.b - .5, r2.b - .5, r1.a - .5) * 1.6 * raw);
          ao *= mix(1., .95 - .35 * smoothstep(0., 5., raw > .99 ? lump : 0.), raw);
        }
      }
      if (id == 0) {
        metal = .22; rough = .52;
        alb = mix(vec3(.050, .068, .080), vec3(.115, .135, .142), tint) * (.75 + .5 * g.r);
        alb = mix(alb, vec3(.30, .135, .06) * (.6 + .8 * f.r), smoothstep(.50, .66, g.r * .6 + f.r * .4) * .8);
      }   // old paint and rust
      if (id == 7) {
        float top = smoothstep(.6, .9, N.y); metal = mix(.2, 1., top);
        rough = mix(.8, .26, top); alb = mix(vec3(.23, .115, .065) * (.6 + .8 * f.r), vec3(.60, .60, .61), top);
      }
      if (id == 14) {
        float k = fract(sin(floor(vL.x * .5 + .25) * 91.7) * 437.5), gr = texture(uNoise, vec2(vL.x * 1.3 + k * 7., vL.z * .11)).r, fi = texture(uNoise, vec2(vL.x * 4.1 + k, vL.z * .23)).r;
        alb = tint > .3 ? mix(vec3(.075, .048, .034), vec3(.23, .150, .098), gr) * (.75 + .5 * k) * (.55 + .8 * fi) : vec3(.25, .20, .165) * (.25 + 1.5 * texture(uNoise, vL.xz / .9).r * texture(uNoise, vL.xz / .31).r);
        rough = .85;
      }
#endif
#ifndef RIFLE
      // only through the glass: no metal is quite smooth. Shallow dents, a grain along its length, and every sharp curve worn bright
      float close_ = uPix < 4e-4 ? smoothstep(.19, .07, px) : 0., lamp_ = 1.;
      if (close_ > .01) {
        float tiny = smoothstep(.10, .035, px); vec4 h1 = texture(uNoise, q / 4.7 + uSeed), h2 = texture(uNoise, vec2(q.x / 1.1, q.y / 7.9) + uSeed), h3 = texture(uNoise, q.yx / 1.9 + .3);
        lamp_ = mix(1., .60 + .85 * smoothstep(.25, .75, texture(uNoise, q / 13. + vec2(uTime * .03, -uTime * .05)).r * .75 + h1.r * .25), close_);
        if (id != 5 && id != 15 && id != 8 && id != 14) {
          float worn = smoothstep(4., 12., length(fwidth(N)) / max(px, 1e-4)) * close_;
          N = normalize(N + ((vec3(h1.b, h1.a, h1.b) - .5) * .30 + (vec3(h3.b, h3.a, h3.r) - .5) * .22 * tiny) * close_);
          alb *= 1. + ((h2.r - .5) * .22 + (h1.r - .5) * .45 + (h3.r - .5) * .34 * tiny) * close_; rough = clamp(rough + ((h2.r - .5) * .42 + (h1.r - .5) * .34) * close_ - worn * .18, .05, 1.);
          float bare = worn * .75; alb = mix(alb, max(alb, vec3(.42, .39, .35)) * 1.15, bare); metal = mix(metal, .85, bare);
        }
      }
      float grime = smoothstep(.45, .75, texture(uNoise, vec2(q.x / 1.9, q.y / 14.) + uSeed).r) * (1. - A.y);
      if (id != 5 && id != 15) alb *= 1. - .30 * grime;
      float sand = uSand * (id == 7 ? .25 : 1.) * clamp(up * .55 + smoothstep(3.4, .4, vL.y) * .55 + (1. - ao) * .35, 0., 1.) * smoothstep(.30, .72, g.r * .6 + f.r * .4 + up * .10);
      alb = mix(alb, vec3(.60, .38, .23), sand * .55);
      metal *= 1. - sand * .7; rough = clamp(mix(rough, .85, sand * .8), .06, 1.);
#endif
#ifdef SEAM
      alb = min(alb * (1. + .45 * vMark), 1.);
#endif
      float sun = dot(N, uSun) > 0. ? sunAt(vP, N, 1.) * cloudShade(vP) : 0.;
      vec3 col = surface(N, V, alb, metal, rough, ao, sun, vP) + (alb + .04) * bang(vP, N) * ao;
#ifdef RIFLE
      if (uShow.x > 0.) col = mix(col, studio(N, V, alb, metal, rough, ao) * uShow.y, uShow.x);
#endif
      if (view > .5) {
        vec2 e = vec2(vL.x, vL.y - .062) / .0192;
        float n = texture(uNoise, vec2(e.x * .13 + .4, .2)).r;
#ifdef RIFLE
        vec2 et = texture(uEtch, vec2(e.x * .5 + .5, (.5 - e.y * .5) * (1024. / 1088.))).rg; float ln = et.r;
#else
        vec2 et = vec2(0.); float ln = 1. - smoothstep(.012, .030, min(abs(e.x), abs(e.y)));
#endif
        // the ground in the glass is the ground of this place: in the colours of its haze and of the light that comes back from below. Red rock, snow, storm sea or jungle, by day and by night
        vec3 land = mix(uHazeNear, uBounce * .35 + uAmbLow * .25, .5), pic = mix(land * (.55 + .7 * texture(uNoise, e * vec2(.07, .35)).r), mix(uHorizon, uMidSky, smoothstep(.0, 1., e.y)), smoothstep(-.02, .03, e.y - .12 - (n - .5) * .5));
        col = mix((pic * (1. - .94 * ln) + vec3(1.15, 1.02, .78) * et.g) * smoothstep(1.02, .72, length(e)), col, .12);
      }
      if (id == 5) {
        float fl = .75 + .5 * texture(uNoise, vL.zy * .13 + vec2(uTime * .21, uTime * .13)).r + .15 * sin(uTime * 3.1 + uSeed * 9.);
#ifndef RIFLE
        fl *= lamp_;      // through the glass one sees that something burns behind the pane
#endif
        col = vec3(4.4, .50, .045) * fl * (.45 + .75 * tint) * uHeat + vec3(2.6, 1.0, .20) * uHeat * tint * tint * pow(max(dot(N, V), 0.), 3.) * .45;
      }
      if (id == 15 && uHeat < .2) {
        float n = texture(uNoise, vec2(vL.z * .21, atan(vL.y - 6.25, vL.x) * .3)).r;
        if (n > .44) discard;
        col = vec3(.02, .03, .035) + envAt(reflect(-V, N), .1) * .10 + vec3(2.6, .5, .06) * smoothstep(.405, .44, n) * .6;
      }   // burst glass, edges still hot
      else if (id == 15) {
        float e = pow(1. - max(dot(N, V), 0.), 2.), b = texture(uNoise, vec2(vL.z * .11 - uTime * .22, atan(vL.y - 6.25, vL.x) * .16)).r, b2 = texture(uNoise, vec2(vL.z * .31 + uTime * .35, atan(vL.y - 6.25, vL.x) * .32)).r;
        float arc = smoothstep(.035, .0, abs(b - .5)) + smoothstep(.02, .0, abs(b2 - .5)) * .6;
        col = mix(vec3(.05, .16, .20), envAt(reflect(-V, N), .05), .05 + .6 * e) + (vec3(.10, .95, 1.25) * (.55 + 1.1 * smoothstep(.35, .7, b)) + vec3(1.6, 3.2, 3.4) * arc) * uHeat;
      }
#ifdef SLUG
      if (id != 5) col += alb * (uAmbSky * .22 + vec3(.16, .09, .05));
      else col = vec3(9., 3.4, .7) * (1.2 - .7 * smoothstep(.0, .0026, length(vL.xy)));
#endif
#ifdef RIFLE
      if (id == 15) {
        // blown glass with light in it: thin at the edge, deep in the middle, a coil that glows and sparks that wander. tint: where the bulb stands in the row, it fills from the back to the front
        float nv = max(dot(N, V), 0.), k = smoothstep(tint * .72, tint * .72 + .28, uFill), rim = pow(1. - nv, 3.), an = atan(vL.y, vL.x); vec3 r = reflect(-V, N), in_ = normalize(-V - N * .55);
        vec3 G1 = vL + in_ * .022, G2 = vL + in_ * .036; float t = uTime;
        float s1 = texture(uNoise, vec2(G1.z * 9. + sin(t * .7) * .06, G1.y * 9. + t * .05)).r, s2 = texture(uNoise, vec2(G2.x * 14. - t * .07, G2.z * 13. + cos(t * .5) * .05)).r, fly = smoothstep(.70, .80, s1) + smoothstep(.72, .82, s2);
        float coil = smoothstep(.62, .95, cos((G2.z * 760. + an * 1.) )) * smoothstep(.62, .90, nv);
        vec3 hue = mix(vec3(.55, 1.25, .16), vec3(1.5, 1.15, .22), pow(nv, 4.));
        vec3 see = mix(envAt(r, .04), room(r, .04) * uShow.y, uShow.x);
        col = vec3(.006, .014, .010) * (uAmbSky + uSunCol * .3) + see * (.06 + .80 * rim) + envAt(refract(-V, N, .72), .10) * vec3(.10, .17, .12) * (1. - k * .5) + uSunCol * sun * pow(max(dot(N, normalize(V + uSun)), 0.), 500.) * 14.;
        col += hue * k * (.04 + .42 * nv * nv * nv + 2.4 * coil * nv + 7.5 * fly * nv) * (.86 + .14 * sin(t * 5. + tint * 9.));
      }
      if (cut_ > .5) {
        // cut glass: what lies behind comes through bent, each colour a little differently, and every face throws its own piece of sky
        vec3 r = reflect(-V, N); float nv = max(dot(N, V), 0.), fr = .05 + .95 * pow(1. - nv, 4.), tw = .5 + .5 * sin(tint * 40. + uTime * .6);
        #define SEE(d) mix(envAt(d, .03), room(d, .03) * uShow.y, uShow.x)
        vec3 a_ = refract(-V, N, .70), b_ = refract(-V, N, .66), c_ = refract(-V, N, .62), k_ = reflect(b_, normalize(vec3(-N.y, N.x, N.z * .3) + 1e-4)); vec3 thru = vec3(SEE(a_).r, SEE(b_).g, SEE(c_).b) * .62 + SEE(k_) * .22; vec3 hue = .5 + .5 * cos(6.2832 * (vL.z * 7. + nv * 1.7 + tint + vec3(0., .33, .67)));
        col = thru * mix(vec3(.86, .92, 1.), hue * 1.5, .36) + SEE(r) * fr * 1.25 + hue * (.05 + .10 * tw) * (uAmbSky + .4 * uShow.x);
      }
      col += ember;
      if (abs(uWipe.y) > .5) col += vec3(9., 4.6, 1.5) * exp(-abs(vL.z - uWipe.x) * 90.) + vec3(2.4, 1.0, .25) * exp(-abs(vL.z - uWipe.x) * 16.);   // the line of light that runs along it
#endif
      col += uFlash * vec3(.5, .9, 1.) * (.4 + .6 * max(N.y, 0.));
#ifdef SEAM
      if (vMark > .01) {   // a glowing seam along the edge of a plate with eight corners (the armour of a knee), and its light on the plate itself
        vec2 k = vec2(abs(vB.x), vB.y); float e = max(max(dot(k, vec2(.462, .887)) / 13.3, dot(k, vec2(.995, .100)) / 10.55), max(dot(k, vec2(.921, -.389)) / 10.73, dot(k, vec2(.581, -.814)) / 13.0)), w = fwidth(e);
        col += vMark * (vec3(5.6, 1.75, .22) * smoothstep(.035 + w, .020, abs(e - .80)) + vec3(.62, .20, .03) * exp(-abs(e - .80) * 9.) * step(e, 1.05)) * (.55 + .45 * sin(uTime * 4.2));
      }
#endif
#ifdef CUT
      if (rim_ < 8.) {   // soot along the tear, and an edge that glows until it has cooled down; inside it is dark
        float in_ = gl_FrontFacing == (uTear.w > 0.) ? 0. : 1.; col *= 1. - .62 * in_;
        col *= mix(.22, 1., smoothstep(0., .9 * uTear.x + .2, rim_)); col += vec3(7., 1.45, .16) * uTear.z * (exp(-rim_ * 11. / (uTear.x + .45)) + .03 * in_);
      }
#endif
      o = vec4(haze(col, vP), 1.);
    }
  `;

export function createMetal(core) {
  const { shadow } = core;
  const uKit = { value: KIT.map(([h, m, r]) => {
    const c = new THREE.Color(h);
    return new THREE.Matrix3().set(c.r, m, 0, c.g, r, 0, c.b, 0, 0);
  }) };

  /** defines: MOVES (wheels, rods, rotors), BONES (pieces), STONEWORK, PLATES (riveted hull), RIFLE, SLUG, FP (at arm's length), CUT (can be torn in two) */
  const metal = (own, defines, extra = {}) => own.shader({
    defines, side: THREE.DoubleSide, vertexShader: METAL_VS, fragmentShader: METAL_FS, uniforms: {
      uQ: { value: new THREE.Vector4() }, uUs: { value: 1 }, uRoll: { value: 0 }, uKit, uHeat: { value: 1 }, uSand: { value: 1 },
      uSeed: { value: 0 }, uFlash: { value: 0 }, ...(defines.CUT ? { uCut: { value: new THREE.Vector4(0, 0, 0, 99) }, uTear: { value: new THREE.Vector4(0, 1, 0, 1) } } : {}), ...(defines.RIFLE ? { uEtch: { value: null }, uShow: { value: new THREE.Vector2(0, 1) }, uFill: { value: 1 } } : {}), ...extra
    },
  });

  /** one machine: near and far mesh under one matrix, with its own wheel angle, heat, dust and flash. Give it a place with put(). */
  const machine = (own, pack, name, mat) => stand(own, pack.geo[name], pack.geo[name + '_far'] || pack.geo[name], mat);
  /** the same model once more: the other half of one that is torn in two (deaths.js). Its material needs the define CUT; userData.cut = { n: Vector3, w, rag, side: 1 or -1, hot } on both */
  const twin = (own, m) => stand(own, m.userData.near, m.userData.far, m.material);
  function stand(own, near, far, mat) {
    const m = new THREE.Mesh(near, mat);
    const o = m.userData = { near, far, roll: 0, heat: 1, sand: 1, seed: 0, flash: 0 };
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    m.frustumCulled = false;
    m.onBeforeRender = () => {
      const u = mat.uniforms, g = m.geometry.userData;
      u.uQ.value.copy(g.q);
      u.uUs.value = g.us;
      u.uRoll.value = o.roll;
      u.uHeat.value = o.heat;
      u.uSand.value = o.sand * 0.62;
      u.uSeed.value = o.seed;
      u.uFlash.value = o.flash;
      if (u.uCut) {
        const k = o.cut;
        if (k) { u.uCut.value.set(k.n.x, k.n.y, k.n.z, k.w); u.uTear.value.set(k.rag, k.side, k.hot, k.turn ?? 1); } else u.uCut.value.w = 99;
      }
      mat.uniformsNeedUpdate = true;
    };
    const c = o.caster = shadow.caster(far);
    c.matrix = m.matrix;
    c.matrixWorld = m.matrixWorld;
    c.matrixWorldAutoUpdate = false;
    own.group.add(m);
    own.shadowOf(c);
    return m;
  }
  const S1 = new THREE.Vector3(1, 1, 1);
  const put = (m, p, q, s) => {
    m.matrix.compose(p, q, s ? S1.setScalar(s) : S1.set(1, 1, 1));
    m.matrixWorld.copy(m.matrix);
  };

  /** a model made of numbered pieces. pieces: [{ c: centre, h: half size, stone }]; number 0 never moves. */
  function skeleton(own, pack, names, pieces, defines) {
    const n = pieces.length, uBone = { value: Array.from({ length: n * 2 }, (_, i) => new THREE.Vector4(0, 0, 0, i & 1)) };
    // w packs half width, half height, half depth and whether it is stone
    const uPivot = { value: pieces.map((p) => p ? new THREE.Vector4(...p.c, Math.round(p.h[0] * 2) + Math.round(p.h[1] * 2) * 128 + Math.round(p.h[2] * 2) * 16384 + (p.stone ? 1048576 : 0)) : new THREE.Vector4()) };
    const mat = metal(own, { BONES: n, ...defines }, { uBone, uPivot });
    const depth = own.keep(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, defines: { BONES: n }, uniforms: { uQ: { value: new THREE.Vector4() }, uBone, uPivot }, vertexShader: `
    uniform vec4 uQ, uBone[BONES * 2], uPivot[BONES];
    in vec4 aC;
    void main() {
      vec3 p = position * uQ.w + uQ.xyz; int b = int(aC.a * 255. + .5);
      vec4 q = uBone[b * 2 + 1]; vec3 c = uPivot[b].xyz;
      p -= c; p += 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p) + c + uBone[b * 2].xyz;
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.);
    }
  `, fragmentShader: 'precision highp float; out vec4 o; void main() { o = vec4(1.); }',
    }));
    const set = (mm, g) => {
      mm.uniforms.uQ.value.copy(g.userData.q);
      if (mm.uniforms.uUs) mm.uniforms.uUs.value = g.userData.us;
      mm.uniformsNeedUpdate = true;
    };
    const root = new THREE.Matrix4(), marks = [], mesh = (g) => {
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
      m.matrix = m.matrixWorld = root;
      m.onBeforeRender = () => set(mat, m.geometry);
      return own.add(m);
    };
    const meshes = names.map((k) => mesh(pack.geo[k]));
    const caster = (g) => {
      const c = new THREE.Mesh(g, depth);
      c.frustumCulled = false;
      c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false;
      c.matrix = c.matrixWorld = root;
      c.onBeforeRender = () => { c.geometry.setDrawRange(0, Infinity); set(depth, c.geometry); };      // a far shape that is not in the picture may have been set to nothing (digger.js); it throws its shadow all the same
      return c;
    };
    return { mat, meshes, root, caster, n, marks, bone(i, p, q) {
      uBone.value[i * 2].set(p.x, p.y, p.z, marks[i] || 0);
      uBone.value[i * 2 + 1].set(q.x, q.y, q.z, q.w);
    },
    at: (i) => uBone.value[i * 2], turn: (i) => uBone.value[i * 2 + 1], reset() {
      for (let i = 0; i < n; i++) {
        uBone.value[i * 2].set(0, 0, 0, 0);
        uBone.value[i * 2 + 1].set(0, 0, 0, 1);
      }
    }, };
  }
  /** a table of materials of its own: { id: ['#colour', metal, rough] } over the common one */
  const kitWith = (o = {}) => ({ value: uKit.value.map((m, i) => { if (!o[i]) return m; const c = new THREE.Color(o[i][0]); return new THREE.Matrix3().set(c.r, o[i][1], 0, c.g, o[i][2], 0, c.b, 0, 0); }) });
  return { metal, machine, twin, skeleton, put, kitWith };
}
