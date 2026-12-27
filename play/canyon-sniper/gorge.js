// The ice gorge: a cauldron in blue shade under a hanging glacier, a road over the pass across from the rifle, a frozen river far below, first sun on the highest edges. Used by missions c3 and c4.
// Files (made by dev/canyon-sniper/gorge): land.bin (land.sh), ice.bin (ice.sh: everything of ice that can break), eye.bin (make_eye.py). Notes: dev/canyon-sniper/NOTES-gorge.md.
// Units are metres. The rifle lies at (0, 452, 0) and looks along -z. The road runs at y = 372; s is the way along it, q the distance from its middle, + towards the wall.
import * as THREE from 'three';
import { createLife } from './life.js';
import { gorgeLife } from './life-gorge.js';
import { NOISE, TAU, clamp, cutApart, f1, lin, sstep } from './core.js';
import { SKY_AZ, SKY_EL } from './metal.js';
import { iceBlocks } from './ice.js';
import { DUST, SAND, SMOKE } from './fx.js';
import { POWDER, createSnow } from './snow.js';
import { fineRocks } from './fine.js';
import { glassIce, slabPicture } from './gorge-glass.js';
import { createGorgeVillage } from './gorge-village.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SUN = V(-0.72, 0.235, -0.65);   // far left in front of the rifle; land.py bakes the same one
// ---------------------------------------------------------------- the two hours: first light, and the blue hour before it. `twi`: soft light from the side of the sky where the sun will come up; `north`: what the northern light gives, a little of it everywhere, so that at night rock is still rock through the glass; stars, aurora: how much of them
export const LIGHTS = {
  dawn: {
    sun: SUN, air: [0.000095, 0.00024, 190, 0.13], cloud: [0, 0.6], shaft: V(0.55, 0.42, 0.40), exposure: 0.74, cool: V(0.92, 0.985, 1.11), warm: V(1.035, 1.0, 0.955), sat: 1.10, twi: V(0.20, 0.17, 0.27), north: V(0, 0, 0), stars: 0, aurora: 0, powder: [0.35, 0.57, 0.90],
    colours: {
      uSunCol: V(5.6, 2.95, 1.50), uAmbSky: V(0.235, 0.455, 0.90), uBounce: V(0.52, 0.54, 0.74), uAmbLow: V(0.09, 0.18, 0.36), uZenith: lin('#0f4fae', 0.85), uMidSky: lin('#58a4e6', 1.0), uHorizon: lin('#c2dcf4', 1.15),
      uHazeNear: lin('#4a7fd0', 0.66), uHazeFar: lin('#a3b6e6', 0.90), uGlow: V(1.05, 0.56, 0.24)
    }
  },
  blue: {
    sun: SUN, air: [0.000110, 0.00028, 190, 0.08], cloud: [0, 0.6], shaft: V(0, 0, 0), exposure: 0.98, cool: V(0.92, 0.98, 1.12), warm: V(1.03, 1.0, 0.96), sat: 1.10, twi: V(0.13, 0.11, 0.17), north: V(0.026, 0.086, 0.080), stars: 1, aurora: 1, powder: [1.05, 1.12, 1.18],
    colours: {
      uSunCol: V(0.045, 0.06, 0.10), uAmbSky: V(0.085, 0.155, 0.345), uBounce: V(0.12, 0.13, 0.20), uAmbLow: V(0.035, 0.06, 0.12), uZenith: lin('#071a4e', 0.60), uMidSky: lin('#1f58a8', 0.56), uHorizon: lin('#7fb0e0', 0.56),
      uHazeNear: lin('#1f4a94', 0.38), uHazeFar: lin('#5f8fd0', 0.42), uGlow: V(0.34, 0.23, 0.19)
    }
  }
};

/** rim of the crevasse under the tower, metres from its middle; ice.py cuts the floes to the same line */
export const rim = (a) => 112 * (1 + 0.13 * Math.sin(3 * a + 1) + 0.08 * Math.sin(5 * a + 0.4) + 0.035 * Math.sin(11 * a));

// ---------------------------------------------------------------- shared GLSL: searchlight, light inside the ice, and how rock, snow and ice answer to light
const LIT = /* glsl */`
    uniform vec4 uBeamP, uBeamD, uInner; uniform vec3 uBeamC, uInnerC, uTwi, uNorth; uniform float uWind;
    // the searchlight. uBeamP: where it stands, cosine of its half angle; uBeamD: where it looks, how sharp its edge is
    vec3 beam(vec3 p, vec3 n) {
      vec3 d = p - uBeamP.xyz; float l = length(d); d /= l;
      float c = dot(d, uBeamD.xyz), k = smoothstep(uBeamP.w, mix(uBeamP.w, 1., uBeamD.w), c);
      return k > 0. ? uBeamC * k * (max(-dot(n, d), 0.) * .88 + .12) : vec3(0.);
    }
    vec3 around(vec3 n, float ao, float back) {   // everything that is not the sun itself
      vec3 g = normalize(vec3(uSun.x, .30, uSun.z)); float t = dot(n, g) * .5 + .5;
      return uAmbSky * ao * sqrt(ao) * (.66 + .52 * n.y) * 1.22 + uBounce * back * (1.05 - .3 * n.y) + uAmbLow * ao * .6 + uTwi * t * t * ao + uNorth * (ao * (.55 + .55 * n.y) * (.6 + .8 * textureLod(uNoise, vec2(uTime * .006, .31), 0.).r) + .40);
    }
    // lanterns: xyz and strength. Only few things burn here, all of them near the road
    uniform vec4 uLamp[8]; uniform float uLamps;
    vec3 lanterns(vec3 p, vec3 n) {
      if (uLamps < .5 || abs(p.y - 395.) > 75.) return vec3(0.);
      float s = 0.; for (int i = 0; i < 8; i++) { vec3 d = uLamp[i].xyz - p; float q = dot(d, d); s += uLamp[i].w * (max(dot(n, d) / sqrt(q + 1.), 0.) * .8 + .2) / (1. + q / 70.); }
      return vec3(3.1, 1.22, .30) * s;
    }
    vec3 snowLit(vec3 alb, vec3 n, vec3 G, vec3 wp, float ao, float back, float sh) {
      float nl = sat(dot(n, uSun) * .88 + .12) * smoothstep(-.10, .16, dot(G, uSun));
      return alb * (uSunCol * vec3(.60, .64, .68) * nl * sh + around(n, ao, back) + bang(wp, n) * .7 + beam(wp, n) * .8 + lanterns(wp, n));   // held back a little: blown out snow has no shape
    }
    // ice: how deep one looks into it decides its colour; light that enters behind comes out green and blue. thru: how much of the sun arrives through it
    vec3 iceLit(vec3 n, vec3 G, vec3 V, vec3 wp, float deep, float milk, float ao, float back, float thru, float sh, float gloss) {
      vec3 body = mix(vec3(.50, .72, .82), vec3(.055, .30, .47), deep); body = mix(body, vec3(.80, .87, .92), milk);
      float nl = max(dot(n, uSun), 0.) * smoothstep(-.05, .2, dot(G, uSun)), nv = max(dot(n, V), .03), F = .03 + .97 * pow(1. - nv, 5.);
      vec3 in_ = around(n, mix(1., ao, .72), back);
      vec3 col = body * (uSunCol * nl * sh * .62 + in_ * (1. + .35 * deep) + bang(wp, n) + beam(wp, n) * 1.1 + lanterns(wp, n) * .7);
      vec3 white = vec3(dot(uSunCol, vec3(.34, .46, .20)));   // ice swallows the red of the morning: what comes through is mint and blue
      col += mix(white, uSunCol, .22 * (1. - deep)) * thru * mix(vec3(.30, .62, .60), vec3(.03, .36, .56), deep) * 1.05;
      float q = distance(wp, uInner.xyz) / uInner.w; col += uInnerC * (exp(-q * 2.1) + .5 * exp(-q * q * 9.)) * mix(vec3(.75, .95, 1.), vec3(.30, .85, 1.), deep) * (1. - .75 * milk);
      vec3 r = reflect(-V, n); r.y = abs(r.y);
      col = mix(col, skyGrad(r) * (.35 + .65 * ao), F * gloss * (1. - milk * .7));
      vec3 h = normalize(uSun + V); col += uSunCol * sh * min(pow(max(dot(n, h), 0.), 260.) * 7., 5.) * gloss;
      return col;
    }
`;
const LAND_FS = /* glsl */`
    uniform sampler2D uRock, uIce; uniform float uFar, uDetail;
    in vec3 vP, vL; in vec4 vN, vC; in vec3 vU;   // vL: where the point belongs (moving ice takes its pattern along), vU: sun through the ice, broken face, 1 = it moves: ask the shadow map whether the sun is behind it
    vec4 side(sampler2D t, vec2 a, vec2 b, float s, float o, vec3 A) { return (texture(t, a / s + o) * A.x + texture(t, b / s + o + .37) * A.z) / (A.x + A.z + 1e-3); }
    void main() {
      vec3 G = normalize(vN.xyz), e = vP - uCam; float D = length(e), px = D * uPix; vec3 V = -e / D, L = vL;
      vec3 A = abs(G); A *= A; A *= A; A.y *= .35; A /= A.x + A.y + A.z;
      vec2 ux = vec2(L.z + L.x * .3, L.y), uz = vec2(L.x - L.z * .3, L.y);
      float w2 = 1. - smoothstep(.14, .60, px), w3 = (1. - smoothstep(.022, .10, px)) * uDetail, steep = 1. - smoothstep(.40, .82, G.y);
      vec4 big = texture(uNoise, L.xz / 530. + L.y / 900.), mid = texture(uNoise, L.xz / 83. + L.y / 190.), t2 = texture(uNoise, L.xz / 7.1 + L.y / 13.);
      vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5); float flip = sign(dot(tx, vec3(A.z * sign(G.z), 0., -A.x * sign(G.x))) + 1e-5);
      float ice = smoothstep(.35, .65, vC.a + (mid.r - .5) * .5), fresh = vU.y, ao = vC.r, cav = vC.b, sh = 0.;
      if (dot(G, uSun) > -.12) sh = sunAt(vP, G, vN.w) * cloudShade(vP);
      float thru = vU.x * (vU.z > .01 ? mix(1., (sunAt(vP + uSun * 5. + vec3(0., 9., 0.), uSun, 1.) + sunAt(vP + uSun * 5. - vec3(0., 7., 0.), uSun, 1.)) * .46 + .08, vU.z) : 1.);
      vec3 col = vec3(0.);
      // ---- rock: upright joints and slabs in three sizes, dark, with iron and frost in it
      float wide = 1. + 2.7 * uFar;   // the ranges far away show bigger slabs, or the pattern would repeat
      vec3 nr = G; vec4 c1 = vec4(.5, .5, .5, 1.), c2 = c1, c3 = c1; float lie = 0.;
      if (ice < .99) {
        c1 = side(uRock, ux, uz, 118. * wide, 0., A); c2 = side(uRock, ux, uz, 31. * wide, .2, A); if (w3 > .01) c3 = side(uRock, ux, uz, 7.7, .4, A);
        vec2 s = (c1.rg - .5) * 1.15 + (c2.rg - .5) * 1.5 * w2 + (c3.rg - .5) * 1.15 * w3;
        nr = normalize(G + (-tx * s.x * flip - vec3(0., 1., 0.) * s.y) * (.35 + steep) * 1.35);
        lie = nr.y - G.y;
      }
      // ---- snow lies wherever it finds hold: on every flat, on the little ledges of the wall, in the hollows
      float hold = G.y * .95 + max(lie, 0.) * 1.25 + (cav - .5) * -.55 + (mid.r - .5) * .46 + (t2.r - .5) * .34 * w2 + (big.r - .5) * .3 + (c1.b - .30) * .5 * steep - ice * steep * .40;
      float snow = smoothstep(.40, .52, hold - uFar * .05) * (1. - fresh) * smoothstep(-.12, .12, G.y + lie * .7);
#ifdef DRIFT
      snow = 1.;
#endif
      float glass = ice * (1. - snow);
      if (snow < .99 && ice < .99) {
        float band = texture(uNoise, vec2((L.x * .7 + L.z * .6 + L.y * .5) / 96., (L.y - L.x * .22) / 41.) / (1. + 4.2 * uFar) + (big.gb - .5) * .9 * uFar).r, crack = mix(1., c1.a, .45) * mix(1., c2.a, .62 * w2) * mix(1., c3.a, .5 * w3);
        vec3 alb = mix(vec3(.105, .112, .135), vec3(.235, .215, .215), smoothstep(.36, .64, band)); alb = mix(alb, vec3(.30, .205, .145), smoothstep(.55, .72, mid.r * .6 + big.r * .4) * .55);
        alb *= .68 + .62 * mix(c1.b, c2.b, .5 * w2); alb *= mix(.42, 1., crack);
        float rime = smoothstep(.10, .42, lie * 1.2 + (t2.r - .5) * .5 * w2 + .08) * .5 + smoothstep(.56, .74, texture(uNoise, vec2((L.x * .8 + L.z) / 19., L.y / 130.)).r) * .30 * steep * (1. - smoothstep(.35, 1.3, px));   // hoar frost on the upper edges, and thin ice that ran down
        alb = mix(alb, vec3(.52, .60, .70), rime);
        alb *= mix(vec3(.56, .58, .66), vec3(1.), smoothstep(.12, .50, cav));
        float nl = max(dot(nr, uSun), 0.) * smoothstep(-.02, .2, dot(G, uSun));
        vec3 r = alb * (uSunCol * nl * sh + around(nr, ao, vC.g) * mix(1., crack, .5) + bang(vP, nr) + beam(vP, nr) + lanterns(vP, nr));
        r += uSunCol * sh * pow(max(dot(nr, normalize(uSun + V)), 0.), 40.) * .05;
        col += r * (1. - ice) * (1. - snow);
      }
      if (glass > .01) {
        vec4 i1 = side(uIce, ux, uz, 47., 0., A), i2 = side(uIce, ux, uz, 12.5, .3, A), i3 = vec4(.5, .5, .5, .5); if (w3 > .01) i3 = side(uIce, ux, uz, 3.6, .6, A);
        vec2 s = (i1.rg - .5) * 1.0 + (i2.rg - .5) * 1.1 * w2 + (i3.rg - .5) * .8 * w3; s *= mix(1., .55, fresh);
        vec3 n = normalize(G + (-tx * s.x * flip - vec3(0., 1., 0.) * s.y) * .95);
        float years = texture(uNoise, vec2((L.x + L.z) / 210., (L.y + (big.r - .5) * 40.) / 23.)).r;   // bands: every winter one
        float along = L.x * .8 + L.z * .9, run_ = texture(uNoise, vec2(along / 13., L.y / 190. + .3)).r * .6 + texture(uNoise, vec2(along / 4.1, L.y / 66.)).r * .4;   // water ran down here all autumn
      float deep = sat(.30 + (run_ - .5) * 1.5 * steep + (.52 - cav) * 1.9 + (i1.b - .5) * .55 + (i2.b - .5) * .35 * w2 + fresh * .30 + (years - .5) * .7 - smoothstep(.2, .7, G.y) * .3), milk = smoothstep(.55, .80, i1.a * .5 + i2.a * .5 * w2 + (years - .5) * .5 + max(n.y, 0.) * .22 - (run_ - .5) * 1.1 * steep) * (1. - fresh * .8);
        col += iceLit(n, G, V, vP, deep, milk, ao, vC.g, thru * (1. + (i1.b - .5) * .8), sh, .85) * glass;
      }
      if (snow > .01) {
        // wind has combed it: small waves across its way, glitter where a crystal looks at you
        vec2 q = vec2(dot(L.xz, vec2(.86, .5)), dot(L.xz, vec2(-.5, .86))); vec4 r1 = texture(uNoise, q / vec2(5.2, 13.)), r2 = texture(uNoise, q / vec2(27., 61.));
        vec3 n = normalize(G + vec3(r1.b - .5, 0., r1.a - .5) * .55 * w2 * smoothstep(.45, .8, G.y) + vec3(r2.b - .5, 0., r2.a - .5) * .5 + vec3(0., lie * .4, 0.));
        vec3 alb = mix(vec3(.80, .85, .92), vec3(.90, .92, .95), r2.r) * (.94 + .10 * r1.r);
        vec3 s = snowLit(alb, n, G, vP, mix(ao, 1., .18), vC.g, sh);
        s += vec3(dot(uSunCol, vec3(.34, .46, .20))) * thru * vec3(.08, .17, .19);
        if (w3 > .01) { vec2 g = L.xz * 3.1 + L.y; vec2 i = floor(g); float h = fract(sin(dot(i, vec2(12.98, 78.23))) * 43758.5), k = smoothstep(.93, 1., fract(h * 7.7 + dot(V.xz, vec2(3.1, 2.3)) + uTime * .02)) * smoothstep(.45, .1, length(fract(g) - .5)) * step(.72, h); s += k * w3 * (uSunCol * sh * 1.6 + uAmbSky * .8 + beam(vP, n) * .8); }
        // powder that runs low over the flats
        float run = texture(uNoise, vec2(q.x / 120. - uTime * .085 * uWind, q.y / 15.)).r * .6 + texture(uNoise, vec2(q.x / 41. - uTime * .19 * uWind, q.y / 6.)).r * .4;
        s = mix(s, s * 1.10 + uAmbSky * .05 + uSunCol * sh * .05, smoothstep(.50, .66, run) * smoothstep(.72, .95, G.y) * smoothstep(1.6, .3, px));
        col += s * snow;
      }
      o = vec4(haze(col, vP), 1.);
    }
`;

export function createGorge(core, metals, { land, ice, eye, huts, gear, mirror }, G) {
  const { U, cam, tier, shadow, quad } = core, own = core.scope(), { keep, shader, once } = own, V3 = V(0, 0, 0);
  own.pack(land);
  if (ice) own.pack(ice);
  if (eye) own.pack(eye);
  G.ctx.sound.need?.('gorge');
  G.fx.lane.deep = 0.985;   // many small clouds lie behind each other here: before a target they thin out almost completely
  let light = LIGHTS.dawn;
  // what flies up where a bullet or a wreck strikes the ground is snow here
  const ground_ = [[DUST, [...DUST]], [SAND, [...SAND]], [SMOKE, [...SMOKE]]];
  SMOKE.splice(0, 3, 0.062, 0.078, 0.108);   // a cool soot: in this orange sun a grey one would look like sand
  const paint = (rgb) => { for (const c of [POWDER, DUST, SAND]) c.splice(0, 3, ...rgb); };
  const areaWas = { at: shadow.area.at.clone(), half: shadow.area.half, depth: shadow.area.depth };
  Object.assign(shadow.area, { at: V(-20, 330, -640), half: 1010, depth: 3600 });

  // ================================================================ pictures drawn once by the GPU
  // rock: upright slabs, broken across at uneven heights, a slanting set of joints through all of it. RG slope, B height, A crack
  const rockTex = once(1024, 1024, NOISE + /* glsl */`
    vec2 face(vec2 p) {
      vec2 q = p + (vec2(fb(p, 6.), fb(p + .37, 5.)) - .5) * vec2(.050, .11);
      float n = 9., x = q.x * n, k = floor(x), f = x - k, a = (h2(vec2(mod(k, n), 3.)).x - .5) * .6, b = 1. + (h2(vec2(mod(k + 1., n), 3.)).x - .5) * .6;
      if (f < a) { b = a; k -= 1.; a = -1. + (h2(vec2(mod(k, n), 3.)).x - .5) * .6; } else if (f > b) { a = b; k += 1.; b = 2. + (h2(vec2(mod(k + 1., n), 3.)).x - .5) * .6; }
      k = mod(k, n); float m = 2. + floor(h2(vec2(k, 9.)).x * 4.), y = q.y * m + h2(vec2(k, 5.)).y, j = floor(y), g = y - j, u = (f - a) / max(b - a, .1);
      float d = min(min(f - a, b - f) / n, min(g, 1. - g) / m * .8), s = abs(fract((q.x * 2. + q.y * 3.) + fb(p + .7, 4.) * .35) - .5) / 3.6; s = mix(.05, s, step(.45, vn(p + .1, 5.)));
      float c = smoothstep(0., .0060, min(d, s * 1.6 + .001)), h = smoothstep(0., .020, d) * .40 + h2(vec2(k, mod(j, m))).x * .60 + (u - .5) * (h2(vec2(k, 13.)).x - .5) * .9 + g * .16;
      return vec2(h + fb(p + .2, 13.) * .60 + fb(p, 44.) * .26, c);
    }
    void main() { float s = 1. / 1024.; vec2 h = face(vUv); o = vec4(.5 + (face(vUv + vec2(s, 0.)).x - h.x) * 3.3, .5 + (face(vUv + vec2(0., s)).x - h.x) * 3.0, h.x * .45, h.y); }
  `, {}, { anisotropy: 4 });
  // ice: runnels that the water left, shallow scoops, veils of bubbles. RG slope, B depth, A bubbles
  const iceTex = once(512, 512, NOISE + /* glsl */`
    float h(vec2 p) { float w = (fb(p, 4.) - .5) * .12, a = 1. - abs(vn(vec2(p.x + w, p.y * .25 + .3), 14.) * 2. - 1.), c = cell(p * vec2(1., .5) + w * .4, 9.); return a * a * .34 + fb(p + .4, 5.) * .75 + smoothstep(0., .5, c) * .30 + fb(p * vec2(1., .25), 24.) * .24; }
    void main() { float s = 1. / 512., a = h(vUv); o = vec4(.5 + (h(vUv + vec2(s, 0.)) - a) * 5., .5 + (h(vUv + vec2(0., s)) - a) * 5., a * .72, smoothstep(.40, .75, fb(vUv + .2, 9.) * .6 + fb(vUv * vec2(1., .5), 30.) * .5)); }
  `, {}, { anisotropy: 4 });
  // the sky of the first hour: long thin banks near the horizon, combed feathers above. R light, G sky light, B feathers, A cover
  const skyTex = once(2048, 448, NOISE + /* glsl */`
    float bank(vec2 p) { float w = fb(p * vec2(.5, .35) + .3, 4.) - .5; vec2 q = vec2(p.x + w * .10, p.y * .30 + w * .09); return fb(q, 5.) * .62 + fb(q * vec2(1., 2.) + .5, 11.) * .38; }
    void main() {
      vec2 p = vUv; float low = smoothstep(.02, .13, p.y) * smoothstep(.62, .16, p.y), t = bank(p), c = smoothstep(.535, .63, t + low * .045 - .03) * low, d = bank(p + vec2(-.010, -.022));
      float feather = fb(vec2(p.x * 1.0 + p.y * .55, p.y * .16 + fb(p, 3.) * .06), 7.), f = smoothstep(.47, .70, feather + (fb(vec2(p.x * 2. + p.y, p.y * .3), 26.) - .5) * .35) * smoothstep(.16, .45, p.y);
      o = vec4(clamp(.62 + (t - d) * 7., 0., 1.), .55 + .45 * smoothstep(.75, .5, t), f, c);
    }
  `, {}, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 2 });
  U.uSky.value = skyTex;

  // ================================================================ light that only this place has
  const L = {
    uBeamP: { value: new THREE.Vector4(0, 1e5, 0, 0.99) }, uBeamD: { value: new THREE.Vector4(0, 1, 0, 0.5) }, uBeamC: { value: V(0, 0, 0) }, uInner: { value: new THREE.Vector4(0, 1e5, 0, 60) }, uInnerC: { value: V(0, 0, 0) }, uTwi: { value: V(0, 0, 0) }, uNorth: { value: V(0, 0, 0) }, uWind: { value: 1 }, uLamp: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -9999, 0, 0)) }, uLamps: { value: 0 },
    uRock: { value: rockTex }, uIce: { value: iceTex }, uDetail: { value: 1 }
  };
  const landMat = (uniforms = {}, defines = {}, vs) => shader({
    defines, uniforms: { ...L, uFar: { value: 0 }, uQ: { value: new THREE.Vector4() }, ...uniforms }, fragmentShader: LIT + LAND_FS, vertexShader: vs || /* glsl */`
    uniform vec4 uQ; in vec4 aN, aC; in vec2 aU; out vec3 vP, vL, vU; out vec4 vN, vC;
    void main() { vP = vL = position * uQ.w + uQ.xyz; vN = aN; vC = aC; vU = vec3(aU.x, 0., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }
  `
  });

  // ================================================================ rock, snow, ice
  const rockMat = landMat({ uQ: { value: land.geo.rock0.userData.q } }), rocks = [], walls = Object.entries(land.geo).filter(([name]) => name.startsWith('rock')).map(([, g]) => g);
  for (const g of walls.flatMap((w) => core.inPieces(w, 1500).map(keep))) {      // in short pieces: only what is in the picture and faces the eye is drawn
    const m = new THREE.Mesh(g, rockMat);
    m.matrixAutoUpdate = false;
    rocks.push(m);
    own.group.add(m);
  }
  // through the glass: the same walls, cut finely (gorge-glass.js). A weak machine keeps the simple ones
  let fine = null;
  if (tier.rays[1] > 3) {
    const uRays = { value: new THREE.Vector2(...tier.rays) }, stones = once(1024, 1024, slabPicture, { t: { value: rockTex } }, { format: THREE.RedFormat }),
      mat = shader(glassIce({ ...L, uQ: { value: new THREE.Vector4() }, uStones: { value: stones }, uRays }, LIT, 1024));
    fine = fineRocks(core, own, [[walls, mat, { cell: 110, cuts: tier.near > 1 ? 5 : 3 }], ...(ice?.geo.falls ? [[[ice.geo.falls], mat, { cell: 90, cuts: 2 }]] : [])]);
    fine.rays = uRays.value;
  }
  const farMat = landMat({ uQ: { value: land.geo.far.userData.q }, uFar: { value: 1 } }), farRock = cutApart(land.geo.far, 2500).map((g) => {      // all around: only what is in the picture is drawn
    const m = new THREE.Mesh(own.keep(g), farMat);
    m.matrixAutoUpdate = false;
    m.renderOrder = 0.9;
    own.group.add(m);
    return m;
  });
  // two frozen falls stand close enough to deserve every strand
  let falls = null;
  if (ice?.geo.falls) {
    falls = new THREE.Mesh(ice.geo.falls, landMat({ uQ: { value: ice.geo.falls.userData.q } }));
    falls.matrixAutoUpdate = false;
    falls.renderOrder = 0.08;
    own.group.add(falls);
    own.shadowOf(shadow.caster(ice.geo.falls), 'still');
  }
  [...walls, land.geo.unseen].forEach((g) => own.shadowOf(shadow.caster(g), 'still'));

  // ================================================================ sky
  const uStars = { value: new THREE.Vector2() };
  const skyMat = shader({
    depthWrite: false, uniforms: { uInv: { value: new THREE.Matrix4() }, uStars }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: /* glsl */`
    uniform sampler2D uSky; uniform vec2 uStars; in vec3 vD;
    float star(vec2 p, float n) { vec2 i = floor(p), f = p - i; float h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), k = fract(h * 57.3); vec2 c = vec2(.2 + .6 * h, .2 + .6 * k); float r = length(f - c); return step(n, fract(h * 91.7)) * smoothstep(.10, .0, r) * (.3 + 1.7 * k * k * k) * (.75 + .25 * sin(uTime * (1.5 + 3. * h) + h * 60.)); }
    void main() {
      vec3 d = normalize(vD); float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.));
      vec3 col = skyGrad(d);
      float s = max(dot(d, uSun), 0.), day = min(uSunCol.r * .25, 1.);
      col += uSunCol * (pow(s, 7.) * .045 + pow(s, 60.) * .10 + pow(s, 900.) * .8) * day;
      if (uStars.x > 0.) { vec2 q = vec2(az * cos(el), el); col += vec3(.75, .85, 1.) * (star(q * 62., .80) + star(q * 31. + 7., .90) * 1.6) * uStars.x * smoothstep(.04, .5, d.y) * (1. - toSun(d) * .5); }
      if (uStars.y > 0. && el > .02) {   // northern light: curtains that hang from far above, folded, wandering slowly
        float a = 0.; vec3 g = vec3(0.);
        for (int i = 0; i < 3; i++) {
          float f = float(i), x = az * (1.5 + f * .35) + f * 2.1, fold = texture(uNoise, vec2(x * .10 + uTime * .0016, .21 + f * .31)).r + .35 * texture(uNoise, vec2(x * .41 - uTime * .0031, .63 + f * .2)).r, e0 = .10 + fold * .52 + f * .06 - .10, h = (el - e0) / (.17 + .06 * f);
          float ray = .55 + .9 * texture(uNoise, vec2(x * 1.9 + uTime * .004, .4 + f * .17)).r * texture(uNoise, vec2(x * .63 - uTime * .006, .8)).r * 2.2, k = smoothstep(-.10, .05, h) * exp(-max(h, 0.) * 2.6) * ray * smoothstep(.30, .52, texture(uNoise, vec2(x * .17 - uTime * .002, .9 - f * .2)).r);
          g += k * mix(vec3(.10, 1., .52), vec3(.42, .22, .95), smoothstep(.25, 1.3, h)) * (1. - f * .25);
        }
        col += g * uStars.y * .34 * smoothstep(.02, .10, el) * smoothstep(1.35, .7, el);
      }
      vec2 u = vec2(az / ${f1(SKY_AZ)} + .5 + uTime * .00016, el / ${f1(SKY_EL)}); vec4 k = texture(uSky, u);
      if (abs(az) > 2.6) k = mix(textureLod(uSky, u, 0.), textureLod(uSky, vec2(u.x - sign(az) * ${f1(TAU / SKY_AZ)}, u.y), 0.), smoothstep(2.6, 3.1416, abs(az)) * .5);
      k.ba *= smoothstep(1., .72, u.y);
      float near = toSun(d); near *= near;
      col = mix(col, uSunCol * vec3(.23, .24, .28) * (.35 + near) + uAmbSky * .5, k.b * .55 * (1. - k.a));
      vec3 cl = uSunCol * k.r * k.r * (.10 + .34 * near) + uAmbSky * (.34 + .5 * k.g) + uGlow * .30 * near; cl = mix(cl, uHazeFar, exp(-max(u.y, 0.) * 9.) * .5);
      col = mix(col, cl, k.a * .88);
      // ranges beyond the last real one
      for (int i = 0; i < 2; i++) {
        float f = float(i), x = az * (2.3 - f * .5) + f * 3.7 + 1.3, a = texture(uNoise, vec2(x * .21, .13 + f * .31)).r, b = texture(uNoise, vec2(x * .83, .57 + f * .17)).r, c = texture(uNoise, vec2(x * 2.9, .31 + f * .23)).r;
        float h = .012 + (1. - f) * .012 + max(a - .40, 0.) * .19 + (1. - abs(b * 2. - 1.)) * .022 + (c - .5) * .010, m = smoothstep(uPix * .9, -uPix * .9, el - h);
        vec3 r = mix(uHazeFar, uHazeNear, .22 + f * .22); r += uSunCol * vec3(.060, .050, .046) * smoothstep(-.020, .0, el - h) * smoothstep(.42, .60, texture(uNoise, vec2(x * 2.1, el * 11. + f)).r + .10); col = mix(col, r, m);
      }
      o = vec4(col, 1.);
    }
  `
  });
  const skyMesh = new THREE.Mesh(quad.geometry, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = 5;
  own.group.add(skyMesh);

  // ================================================================ the river, frozen: black ice with white cracks, drifts of snow, the sky in it
  const uGlass = { value: null };   // the mirror picture; while that itself is being drawn the river must not read it
  const uHole = { value: new THREE.Vector4(land.js.tower[0], land.js.tower[1], 0, 0) };   // middle of the crevasse, z: 1 = open
  const lakeMat = shader({
    uniforms: { ...L, ...mirror, uMirror: uGlass, uHole }, vertexShader: 'out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: LIT + /* glsl */`
    uniform vec4 uHole; uniform sampler2D uMirror; uniform mat4 uMirrorM; uniform float uMirrorOn; in vec3 vP;
    void main() {
      vec2 h = vP.xz - uHole.xy; float hr = length(h), ha = atan(h.y, h.x), rim = 112. * (1. + .13 * sin(3. * ha + 1.) + .08 * sin(5. * ha + .4) + .035 * sin(11. * ha));
      if (uHole.z > .5 && hr < rim) discard;
      vec3 e = vP - uCam; float D = length(e), px = D * uPix; vec3 d = e / D; vec2 p = vP.xz;
      vec4 a = texture(uNoise, p / 310.), b = texture(uNoise, p / 57. + .3), c = texture(uNoise, p / 11.);
      float w = 1. - smoothstep(.25, 1.6, px), l1 = texture(uNoise, p / 260. + (b.rg - .5) * .03 + .11).g, l2 = texture(uNoise, p / 83. + (c.rg - .5) * .02 + .4).g;
      float crack = max(smoothstep(.075, .015, l1), smoothstep(.10, .02, l2) * .75 * w) , plate = smoothstep(.0, .35, l1);
      float drift = smoothstep(.50, .60, a.r * .55 + b.r * .33 + c.r * .12 + smoothstep(rim + 34., rim, hr) * .16 * step(rim - 1., hr));
      vec3 n = normalize(vec3((b.b - .5) * .10 + (c.b - .5) * .06 * w, 1., (b.a - .5) * .10 + (c.a - .5) * .06 * w));
      float nv = max(dot(n, -d), .02), F = .035 + .965 * pow(1. - nv, 5.), sh = sunAt(vP, vec3(0., 1., 0.), 0.);
      vec3 r = reflect(d, n); r.y = abs(r.y);
      vec3 sky = mix(skyGrad(r), uAmbSky * vec3(.30, .33, .40) + uBounce * .06, smoothstep(.70, .25, r.y) * .8);
      if (uMirrorOn > .5) { vec4 m = uMirrorM * vec4(vP + vec3(n.x, 0., n.z) * min(D * .05, 22.), 1.); vec2 q = m.xy / m.w; float in_ = smoothstep(0., .03, min(min(q.x, q.y), min(1. - q.x, 1. - q.y))); if (m.w > 0.) sky = mix(sky, texture(uMirror, clamp(q, .002, .998)).rgb, in_); F = min(F * 1.3 + .05, 1.); }
      vec3 deep = mix(vec3(.012, .050, .078), vec3(.040, .170, .215), smoothstep(.35, .75, b.r * .6 + plate * .3)) * (uAmbSky * 2.0 + uTwi + uSunCol * .25 * sh + beam(vP, n));
      vec3 col = mix(deep, sky, F);
      float q = distance(vP, uInner.xyz) / uInner.w; col += uInnerC * exp(-q * 2.4) * vec3(.35, .85, 1.) * .8;
      col = mix(col, vec3(.72, .80, .87) * (around(n, .9, .06) * .8 + uSunCol * .3 * sh + beam(vP, n)), crack * .55);
      vec3 N = normalize(vec3((b.b - .5) * .5, 1., (b.a - .5) * .5)); col = mix(col, snowLit(vec3(.84, .88, .93), N, vec3(0., 1., 0.), vP, .82, .05, sh), drift * .93);
      vec3 hv = normalize(uSun - d); col += uSunCol * sh * min(pow(max(dot(n, hv), 0.), 600.) * 9., 6.) * (1. - drift);
      o = vec4(haze(col, vP), 1.);
    }
  `
  });
  {
    const g = keep(new THREE.PlaneGeometry(5200, 4600, 26, 23));
    g.rotateX(-Math.PI / 2);
    g.translate(-1500, 1.2, -1500);
    const m = new THREE.Mesh(g, lakeMat);
    m.onBeforeRender = (r, scene, by) => {
      uGlass.value = by === cam ? mirror.uMirror.value : skyTex;
      lakeMat.uniformsNeedUpdate = true;
    };
    m.frustumCulled = false;
    m.renderOrder = 4;
    m.matrixAutoUpdate = false;
    own.group.add(m);
  }

  // ================================================================ the road over the pass, and the height of the ground
  const ROAD = land.js.road, STEP = 4, SB = land.js.s0, RY = land.js.ry, ROAD_L = SB + (ROAD.length - 1) * STEP;
  /** s metres along the road, q metres beside it, + towards the wall. dir: gets the direction of the road */
  const roadAt = (s, q, y, out, dir) => {
    const u = clamp((s - SB) / STEP, 0, ROAD.length - 1.001), i = u | 0, f = u - i, a = ROAD[i], b = ROAD[i + 1], p = ROAD[Math.max(0, i - 1)], n = ROAD[Math.min(ROAD.length - 1, i + 2)], tx = (b[0] - p[0]) * (1 - f) + (n[0] - a[0]) * f, tz = (b[1] - p[1]) * (1 - f) + (n[1] - a[1]) * f, l = Math.hypot(tx, tz) || 1;
    dir?.set(tx / l, 0, tz / l);
    return out.set(a[0] + (b[0] - a[0]) * f + tz / l * q, y, a[1] + (b[1] - a[1]) * f - tx / l * q);
  };
  const GR = land.data.ground, [gnx, gnz] = GR.shape;
  const groundAt = (x, z) => {
    const u = clamp((x - GR.org[0]) / GR.cell, 0, gnx - 1.01), v = clamp((z - GR.org[1]) / GR.cell, 0, gnz - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, q = (a, b) => GR.a[a * gnz + b];
    return ((q(i, j) * (1 - g) + q(i, j + 1) * g) * (1 - f) + (q(i + 1, j) * (1 - g) + q(i + 1, j + 1) * g) * f) * GR.unit + GR.base;
  };

  // ================================================================ the ledge at arm's length: dark stone under a cushion of packed snow, trodden down where the rifle stands
  const ledge = G.rifle.foot.children.find((m) => m.geometry === gear.geo.ledge), sandstone = ledge.material;
  ledge.material = shader({
    defines: { FP: 1 }, uniforms: { ...L, uQ: { value: gear.geo.ledge.userData.q } }, vertexShader: /* glsl */`
    uniform vec4 uQ; in vec4 aN, aC; out vec3 vP, vL, vN; out vec4 vC;
    void main() {
      vL = position * uQ.w + uQ.xyz; vec3 n = aN.xyz; float r = length(vL.xz * vec2(1.25, 1.)), lie = smoothstep(.35, .85, n.y) * smoothstep(.13, .42, r), w = texture(uNoise, vL.xz / 1.7).r;
      vec3 p = vL + vec3(0., 1., 0.) * lie * (.034 + .026 * w); vec4 q = modelMatrix * vec4(p, 1.);
      vP = q.xyz; vN = mat3(modelMatrix) * n; vC = vec4(aC.rgb, lie); gl_Position = CLIP(q);
    }
  `, fragmentShader: LIT + /* glsl */`
    in vec3 vP, vL, vN; in vec4 vC;
    vec4 tri(float s, vec3 A) { return texture(uNoise, vL.zy / s) * A.x + texture(uNoise, vL.xz / s) * A.y + texture(uNoise, vL.xy / s) * A.z; }
    void main() {
      vec3 G = normalize(vN), V = normalize(uCam - vP), A = abs(G); A *= A; A *= A; A /= A.x + A.y + A.z;
      vec4 a1 = tri(.92, A), a2 = tri(.19, A), a3 = tri(.043, A); vec3 T = normalize(vec3(G.y, -G.x, 0.) + 1e-4), B = cross(G, T);
      vec2 b = (a1.ba - .5) * .8 + (a2.ba - .5) * 1.15 + (a3.ba - .5) * .9; vec3 n = normalize(G - (T * b.x + B * b.y) * 1.25);
      float ao = vC.r, sh = sunAt(vP, G, 1.);
      vec3 alb = mix(vec3(.085, .092, .115), vec3(.22, .205, .21), smoothstep(.36, .62, a1.r)); alb = mix(alb, vec3(.28, .20, .15), smoothstep(.55, .68, a1.g) * .4); alb *= (.50 + .36 * a2.r + .32 * a3.r) * mix(.7, 1., smoothstep(0., .2, a1.g)) * mix(vec3(.5), vec3(1.), smoothstep(.45, .95, vC.b));
      alb = mix(alb, vec3(.50, .58, .70), smoothstep(.48, .62, a2.r * .6 + a3.r * .4 + n.y * .12) * .45);   // rime
      vec3 col = alb * (uSunCol * max(dot(n, uSun), 0.) * sh + around(n, ao, .04) + bang(vP, n) + beam(vP, n));
      // snow: soft and thick, with a torn edge, blue in its hollows, a spark here and there
      float snow = smoothstep(.34, .52, vC.w + (a2.r - .5) * .55 + (a3.r - .5) * .22);
      vec2 c = (a1.ba - .5) * .55 + (a2.ba - .5) * .95 + (a3.ba - .5) * .75; vec3 m = normalize(G - (T * c.x + B * c.y) * 1.1);
      float pits = smoothstep(.30, .55, a2.r * .5 + a3.r * .5); vec3 s = snowLit(vec3(.70, .74, .80) * (.70 + .34 * pits + .10 * a1.r), m, G, vP, mix(ao, 1., .35), .05, sh * (.72 + .28 * pits)); s += uSunCol * sh * vec3(.03, .05, .07) * pow(1. - max(dot(m, V), 0.), 3.);
      vec2 g = vL.xz * 210., i = floor(g); float h = fract(sin(dot(i, vec2(12.98, 78.23))) * 43758.5), k = step(.90, h) * smoothstep(.96, 1., fract(h * 7.7 + dot(V.xz, vec2(5.1, 3.3)))) * smoothstep(.5, .1, length(fract(g) - .5));
      s += k * (uSunCol * sh * 3. + uAmbSky * 1.5 + beam(vP, G));
      col = mix(col, s, snow); o = vec4(col, 1.);
    }
  `
  });

  // ================================================================ the wind made visible
  const snow = createSnow(core, own, G, { crest: land.data.crest.a, lit: LIT, uniforms: L });

  // ================================================================ what the game sees of the place
  const glow = V(0, 0, 0), place = {
    id: 'gorge', heat: 0, own, ground: groundAt, roadAt, RY, ROAD_L, GATE: land.js.gate, tower: land.js.tower, L, LIT, landMat, snow, uHole, river: land.js.river, uGap: { value: new THREE.Vector2() },
    get light() { return light; },
    /** 'dawn' or 'blue' */
    setLight(name) {
      light = LIGHTS[name];
      core.setLight(light);
      L.uTwi.value.copy(light.twi);
      L.uNorth.value.copy(light.north);
      uStars.value.set(light.stars, light.aurora);
      paint(light.powder);
      shadow.stale = true;
      village?.glade(G.level?.plan);
    },
    /** the sun comes up: k 0 = blue hour, 1 = first light. The sun stands still, only its strength grows, so the big shadow map stays */
    rise(k) {
      const a = LIGHTS.blue, b = LIGHTS.dawn, F = G.FX;
      for (const c in a.colours) U[c].value.lerpVectors(a.colours[c], b.colours[c], k);
      L.uTwi.value.lerpVectors(a.twi, b.twi, k);
      L.uNorth.value.lerpVectors(a.north, b.north, sstep(0, 0.6, k));
      uStars.value.set(a.stars * (1 - sstep(0, 0.5, k)), a.aurora * (1 - sstep(0, 0.4, k)));
      F.uExp.value = a.exposure + (b.exposure - a.exposure) * k;
      F.uCool.value.lerpVectors(a.cool, b.cool, k);
      F.uWarm.value.lerpVectors(a.warm, b.warm, k);
      paint(a.powder.map((x, i) => x + (b.powder[i] - x) * k));
    },
    sky(inverse) { skyMat.uniforms.uInv.value = inverse; },
    /** loops that belong to the place: cold wind with powder in it, and its own music in the place of the common one, as soon as that file is there */
    sounds: () => ({ 'gorge-air': [G.S.sc > 0.5 && G.S.cam === 'eye' ? 0.20 : 0.42, 1, 0], ...(G.ctx.sound.info?.['music-gorge'] ? { 'music-gorge': [0.42], music: [0] } : {}) }),
    bare: false,  // true: the camera looks where nothing of the village can be seen (a cloud of snow before it), so nobody draws it
    dry: false,   // true: the camera stands where the river cannot be seen, so nobody draws its mirror
    wantsMirror: () => tier.mirror > 0 && !place.dry && cam.position.y < 430 && core.seen(V3.set(-150, 2, -560), 330),
    /** 0..1: the head goes down behind the snow, out of the light */
    duck: 0,
    /** lantern i burns at p (up to 8 of them light snow and rock around the road); k = strength */
    lantern(i, p, k) { L.uLamp.value[i].set(p.x, p.y, p.z, k); L.uLamps.value = 1; },
    noLanterns() { for (const l of L.uLamp.value) l.set(0, -9999, 0, 0); L.uLamps.value = 0; },
    step(w, time, wind) {
      if (place.duck > 0.001 && G.S.cam === 'eye' && G.S.sc <= 0.5) { cam.position.y -= place.duck * 0.085; cam.rotation.x -= place.duck * 0.020; }
      L.uWind.value = clamp(wind / 3, -2, 2);
      snow.step(w, time, wind);
      life.step(w, wind);
      village?.step(w, wind, G.fx, G.S.cam === 'film');
    },
    look(glass) {
      L.uDetail.value = tier.detail;
      fine?.rays.fromArray(tier.rays).multiplyScalar(tier.near > 1 ? 0.75 : 0.5).round();      // the way into the stone is what costs most here
      const close = !!fine?.look(glass);
      if (falls) falls.visible = !close;
      // near ones first: what lies behind them is never shaded
      for (const m of rocks) {
        const b = m.geometry.boundingSphere;
        m.visible = !close && core.shown(m.geometry, glass);
        m.renderOrder = 0.1 + Math.max(0, b.center.distanceTo(cam.position) - b.radius) * 1e-4;
      }
      for (const m of farRock) m.visible = core.shown(m.geometry, glass);
      snow.look(glass);
      life.look(glass);
      village?.look(glass);
    },
    dispose() {
      G.fx.lane.deep = undefined;
      for (const k of ['gorge-air', 'music-gorge', 'music']) G.stopLoop(k, 0.6);   // the common music starts again by itself
      Object.assign(shadow.area, areaWas);
      ledge.material = sandstone;
      for (const [c, was] of ground_) c.splice(0, 3, ...was);
      snow.dispose();
      life.dispose();
      own.dispose();
    }
  };
  /** the hanging glacier over the road, in the blocks it breaks into */
  if (ice) place.front = iceBlocks(core, own, place, ice.geo.front, ice.js.pieces.front, ice.geo.front_whole);
  // no fir before a bell or before what can be hit on the ice: seen from the rifle, r metres wide
  const KEEP = [...(ice?.js.bells?.c3 || []), ...(ice?.js.bells?.c4 || []), [land.js.tower[0], 480, land.js.tower[1], 46], ...(ice?.js.over ? [163, 294].map((q) => { const u = ice.js.over, p = roadAt(q, 13, 0, V(0, 0, 0)); return [p.x, u.y[clamp(Math.round((q - u.s0) / u.step), 0, u.y.length - 1)] + 6, p.z, 12]; }) : [])].map((b) => { const v = V(b[0], b[1] - 452, b[2]), l = v.length(); return [v.divideScalar(l), Math.max(b[3] || 0, 6) / l]; });
  place.clear = (x, y, z, r) => { const v = V(x, y - 452, z), l = v.length(); v.divideScalar(l); return KEEP.every(([d, a]) => Math.acos(Math.min(1, v.dot(d))) > a + r / l + 0.004); };
  const village = place.village = huts && createGorgeVillage(core, metals, own, place, huts, L);
  const life = place.life = createLife(G, place, gorgeLife(LIGHTS, snow));
  return place;
}
