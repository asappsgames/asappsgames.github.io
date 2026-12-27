// The jungle ravine: a green cauldron full of falls and mist, a lake, and in the lake the hill with the overgrown temple. Used by missions c7 and c8.
// Files (made by dev/canyon-sniper/ravine): land.bin (land.sh), plants.bin (make_plants.py), hill.bin (make_hill.py); the sky borrows clouds.pic.bin of the canyon.
// Units are metres. The rifle lies at (0, 452, 0) and looks along -z; water lies at y = 1.2, the hill stands at (130, 0, -760), the digger's road comes from the left at y = 140.
import * as THREE from 'three';
import { TAU, YUP, clamp, damp, f1, lerp, lin, rng, sstep } from './core.js';
import { SKY_AZ, SKY_EL } from './metal.js';
import { KIND, createJungle } from './ravine-plants.js';
import { createWaters } from './ravine-water.js';
import { createHill } from './ravine-hill.js';
import { createLife } from './life.js';
import { ravineLife } from './life-ravine.js';
import { createRoad } from './ravine-road.js';
import { cutFine } from './fine.js';
import { cliffPicture, glassJungle, stonesPicture } from './ravine-glass.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const LIGHTS = {
  // the morning after rain: the sun stands ahead to the left and shines through leaves and mist towards the rifle
  morning: {
    sun: V(-0.652, 0.695, -0.304), bake: 0, air: [0.00013, 0.00085, 100, 0.30], cloud: [0.42, 0.56], shaft: V(0.42, 0.42, 0.32), exposure: 0.70, cool: V(0.93, 1.0, 1.03), warm: V(1.03, 1.0, 0.93), sat: 1.10, mist: 1, beams: 1, wet: 1, gather: 0.5,
    colours: {
      uSunCol: V(4.7, 3.95, 2.55), uAmbSky: lin('#8fc4cc', 0.92), uBounce: V(1.05, 1.18, 0.52), uAmbLow: V(0.055, 0.085, 0.070), uZenith: lin('#69abc9', 0.98), uMidSky: lin('#a9d3d8', 1.15), uHorizon: lin('#f1f0d6', 1.35),
      uHazeNear: lin('#4d97a2', 0.60), uHazeFar: lin('#c9e4df', 0.98), uGlow: V(0.66, 0.56, 0.28)
    },
  },
  // dusk: the sun has gone behind the gap on the left and only touches what stands high; the rest is teal shade and lamps
  dusk: {
    sun: V(-0.860, 0.235, -0.452), bake: 1, air: [0.00016, 0.00100, 105, 0.16], cloud: [0.35, 0.55], shaft: V(0.16, 0.10, 0.12), exposure: 1.06, cool: V(0.90, 0.99, 1.10), warm: V(1.05, 0.99, 0.95), sat: 1.10, mist: 0.62, beams: 0.12, wet: 1, gather: 1.0,
    colours: {
      uSunCol: V(3.5, 1.30, 0.74), uAmbSky: lin('#6f9fbe', 0.74), uBounce: V(0.42, 0.40, 0.40), uAmbLow: V(0.024, 0.060, 0.076), uZenith: lin('#1b3f78', 0.70), uMidSky: lin('#6a7cb4', 0.86), uHorizon: lin('#f3a391', 1.08),
      uHazeNear: lin('#256a7a', 0.46), uHazeFar: lin('#7c8fb0', 0.66), uGlow: V(0.92, 0.30, 0.22)
    },
  },
};

// where the cameras of the finishes and of the start screen stand or pass: [x, y, z, how much room they need]
const CAMERAS = [[-398, 268, -852, 44], [-372, 262, -836, 40], [-340, 250, -800, 34], [-190, 96, -440, 40], [-150, 100, -416, 40], [-170, 96, -470, 40], [-160, 90, -520, 34], [-206, 184, -568, 46], [-190, 184, -590, 40], [-180, 180, -620, 30], [-236, 222, -512, 26], [-262, 222, -540, 26], [-256, 170, -470, 34], [-230, 140, -416, 34], [-46, 8, -404, 40], [-40, 16, -412, 44], [-60, 50, -388, 36], [-16, 120, -356, 40], [34, 42, -392, 44], [0, 34, -400, 36], [-214, 132, -500, 40], [-206, 132, -470, 40], [-90, 372, -470, 20], [-150, 372, -480, 20]];

/** places for the golden bells: seen from the rifle, nothing grows there or in the way */
export const BELLS = { pillar: [-314, 226.4, -512], tree: [212, 305.6, -411], tunnel: [-392, 143.8, -866], falls: [-100, 243.4, -1118] };

// where water falls: x, z, the way it leaps (unit), top, foot, width, reach, how thin
const f_ = (x, z, ax, az, top, foot, wide, reach, thin, spread) => ({ x, z, ax, az, top, foot, wide, reach, thin, spread });

export function createRavine(core, metals, { land, plants, hill: hillPack, clouds }, G) {
  const { U, cam, tier, shadow, quad } = core, own = core.scope(), { keep, shader, once } = own, J = land.js, V3 = new THREE.Vector3(), r = rng(17);
  own.pack(land);
  G.ctx.sound.need?.('ravine');
  let light = LIGHTS.morning;
  const area = shadow.area;
  shadow.area = { at: V(20, 200, -690), half: 720, depth: 2700 };

  // height of the ground, from the baked grid
  const GR = land.data.ground, [gnx, gnz] = GR.shape;
  const ground = (x, z) => {
    const u = clamp((x - GR.org[0]) / GR.cell, 0, gnx - 1.01), v = clamp((z - GR.org[1]) / GR.cell, 0, gnz - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, q = (a, b) => GR.a[a * gnz + b];
    return ((q(i, j) * (1 - g) + q(i, j + 1) * g) * (1 - f) + (q(i + 1, j) * (1 - g) + q(i + 1, j + 1) * g) * f) * GR.unit + GR.base;
  };

  // ================================================================ sky: haze, high clouds, and pillars of green rock that fade away into it
  const skyTex = once(2048, 448, `
    uniform sampler2D tl, tc, tw;
    void main(){
      vec2 u = vec2(vUv.x, clamp(1. - vUv.y, .002, .998)); float x = clamp(u.x, .001, .999) * .5;
      o = vec4(texture(tl, u).r, texture(tw, vec2(x, u.y)).r, texture(tw, vec2(.5 + x, u.y)).r, texture(tc, u).r);
    }
  `, { tl: { value: clouds.tex[0] }, tc: { value: clouds.tex[1] }, tw: { value: clouds.tex[2] } }, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 2 });
  clouds.free();
  U.uSky.value = skyTex;
  const uStars = { value: 0 }, skyMat = shader({
    depthWrite: false, uniforms: { uInv: { value: new THREE.Matrix4() }, uStars }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: /* glsl */`
    uniform sampler2D uSky; uniform float uStars; in vec3 vD;
    float star(vec2 p, float n) { vec2 i = floor(p), f = p - i; float h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), k = fract(h * 57.3); vec2 c = vec2(.2 + .6 * h, .2 + .6 * k); float r = length(f - c); return step(n, fract(h * 91.7)) * smoothstep(.066, .0, r) * (.3 + 1.7 * k * k * k) * (.75 + .25 * sin(uTime * (1.5 + 3. * h) + h * 60.)); }
    float n1(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main() {
      vec3 d = normalize(vD); float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.)), sun = max(dot(d, uSun), 0.);
      vec3 col = skyGrad(d) + uSunCol * (pow(sun, 7.) * .13 + pow(sun, 60.) * .22) * smoothstep(-.10, .10, el);
      vec2 u = vec2(az / ${f1(SKY_AZ)} + .37 + uTime * .00025, el / ${f1(SKY_EL)});
      vec4 k = texture(uSky, u); float cover = k.a * smoothstep(.05, .30, u.y) * smoothstep(1., .90, u.y) * .80 * smoothstep(2.9, 2.3, abs(az));
      if (uStars > 0.) { vec2 q = vec2(az * cos(el), el); col += vec3(.80, .88, 1.) * (star(q * 58., .78) + star(q * 29. + 7., .88) * 1.7) * uStars * smoothstep(.05, .45, d.y); }   // only in the long watch
      float back = pow(max(dot(d, uSun) * .5 + .5, 0.), 4.);
      vec3 cl = uSunCol * (k.r * k.r * .16 + k.r * .07 + back * .26 * (1. - k.g * .5)) + uAmbSky * (.34 + .46 * k.g); cl = mix(cl, uHorizon, exp(-max(u.y, 0.) * 4.5) * .65);
      col = mix(col, uHorizon * .95, texture(uSky, vec2(u.x * 1.1 - uTime * .0002, min(u.y, .98))).b * .45 * (1. - cover) * smoothstep(1., .72, u.y)); col = mix(col, cl, cover);
      // pillars of rock with green on their heads, four rows deep, each paler. The last row lies over the others, so it comes first: where it covers, the rest need not be worked out (half a millisecond)
      vec3 front = vec3(0.); float seen = 1.;
      if (el < .30) for (int i = 3; i >= 0; i--) {
        float f = float(i), n = 11. + f * 6., x = az * n * .51 + f * 7.31, h = .006 + (3. - f) * .010 + (texture(uNoise, vec2(az * .31 + f * .2, .13)).r - .5) * .045, side = 0., id = 0.;
        for (float k = -1.; k < 2.; k++) {
          float c = floor(x) + k, a = fract(sin(c * 91.7 + f * 13.1) * 437.5), b = fract(a * 57.3), g = fract(b * 31.7), w = .17 + .26 * b, q = (x - c - .5 - (g - .5) * .8) / w, top = (.022 + .120 * a * a) * (1. - f * .06) * step(.30, g);
          float lean = q + (a - .5) * .5 * (1. - q * q), e = top * pow(max(1. - pow(abs(lean), 2.6), 0.), .62), q2 = (q - (b > .5 ? .62 : -.62)) / .62, e2 = top * (.42 + .25 * g) * pow(max(1. - pow(abs(q2), 2.4), 0.), .6); e = max(e, e2);
          if (e > h) { h = e; id = a; side = e2 >= e ? q2 : q; }
        }
        float rough = (texture(uNoise, vec2(x * .37, .31 + f * .23)).r - .5) * .022 + (texture(uNoise, vec2(x * 1.7, .77)).r - .5) * .010, leaves = (texture(uNoise, vec2(x * 5.3, .57 + f * .1)).r - .5) * .0075; h += rough * smoothstep(.0, .05, h) + leaves;
        float m = smoothstep(uPix * 1.1, -uPix * 1.1, el - h); if (m < .001) continue;
        float up = clamp((el + .01) / (h + .01), 0., 1.), r1 = texture(uNoise, vec2(x * 1.3, el * 2.6 + f)).r, r2 = texture(uNoise, vec2(x * 4.6, el * 11. + id)).r, r3 = texture(uNoise, vec2(x * 2.3 + id, el * 21.)).r, green = max(smoothstep(.70, .92, up + (r2 - .5) * .3), smoothstep(.49, .58, r1 * .5 + r3 * .5)), lit = smoothstep(.75, -.75, side + (r1 - .5) * 1.2);
        vec3 body = mix(vec3(.26, .25, .215) * (.45 + 1.1 * r2), vec3(.060, .125, .042) * (.45 + 1.1 * r3), green) * (uAmbSky * .75 + uSunCol * (.04 + .30 * lit)); vec3 air = mix(uHazeNear, uHazeFar, .42 + f * .17) + uGlow * back * .5;
        front += seen * m * mix(body, air, clamp(.40 + f * .15 + (1. - up) * (1. - up) * .55, 0., .97)); seen *= 1. - m; if (seen < .001) break;
      }
      col = front + col * seen;
      o = vec4(col + (n1(gl_FragCoord.xy) - .5) * .004, 1.);
    }
  `
  });
  const sky = new THREE.Mesh(quad.geometry, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = 5;
  own.group.add(sky);

  // ================================================================ plants, then the ground they stand on
  const jungle = createJungle(core, own, plants, { sites: land.data.sites.a, looks: land.data.trees.a, lianas: land.data.lianas.a, ground, keepClear: [...CAMERAS, ...Object.values(BELLS).flatMap(([x, y, z]) => [[x, y, z, 9], [x * 0.975, y + 8, z * 0.975, 8], [x * 0.95, y + 14, z * 0.95, 7]])] });
  const uBake = { value: 0 }, uCut = { value: 0 }, uWet = { value: 1 }, DIR = J.pathDir, uRoad = { value: new THREE.Vector4(J.mouth[0], J.mouth[1], DIR[0], DIR[1]) };
  const rockMat = shader({
    uniforms: { uQ: { value: land.geo.rock0.userData.q }, uBake, uLeaf: { value: jungle.leafTex }, uCut, uRoad, uWet, uDetail: { value: 1 } }, vertexShader: `
    uniform vec4 uQ; uniform float uBake; in vec4 aN, aC; in vec2 aU; out vec3 vP; out vec4 vN, vC; out float vCl;
    void main() {
      vP = position * uQ.w + uQ.xyz; vCl = cloudShade(vP); vN = vec4(aN.xyz, mix(aN.w, aU.y, uBake)); vC = vec4(aC.r, mix(aC.g, aU.x, uBake), aC.ba);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform sampler2D uLeaf; uniform float uCut, uWet, uDetail; uniform vec4 uRoad; in vec3 vP; in vec4 vN, vC; in float vCl;
    void main() {
      vec3 G = normalize(vN.xyz), V = uCam - vP; float D = length(V), px = D * uPix; V /= D;
      vec3 A = abs(G); A *= A; A *= A; A /= A.x + A.y + A.z; float side = A.x + A.z + 1e-3;
      vec4 big = texture(uNoise, vP.xz / 330.), mid = texture(uNoise, vP.xz / 71. + vP.y / 210.);
      // the wall: tall blocks, hung with streaks of water and moss
      float y = vP.y + (big.r - .5) * 26. + (mid.r - .5) * 9.; vec2 ux = vec2(vP.z + vP.x * .3, y), uz = vec2(vP.x - vP.z * .3, y);
      float w2 = 1. - smoothstep(.10, .55, px), w3 = (1. - smoothstep(.02, .10, px)) * uDetail;
      vec4 r1 = (texture(uNoise, ux / vec2(94., 151.)) * A.x + texture(uNoise, uz / vec2(94., 151.) + .37) * A.z) / side, r2, r3 = vec4(.5);
      // the finer ones come from the side the wall faces most, with a size of picture worked out by hand: a sample less, and no seam where the sides meet
      vec2 uw = A.x > A.z ? ux + 5.4 : uz + 16.2; r2 = textureLod(uNoise, uw / vec2(27., 38.), max(0., log2(px * 17.)));
      if (w3 > .01) r3 = textureLod(uNoise, uw / 6.7, max(0., log2(px * 76.)));
      vec2 s = (r1.ba - .5) * 1.5 + (r2.ba - .5) * 1.7 * w2 + (r3.ba - .5) * 1.2 * w3; vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5);
      float steep = 1. - smoothstep(.42, .70, G.y + (r2.r - .5) * .16);
      vec3 n = normalize(G - (tx * s.x * sign(dot(tx, vec3(A.z * sign(G.z), 0., -A.x * sign(G.x))) + 1e-5) + vec3(0., 1., 0.) * s.y) * steep * 1.1);
      float bed = texture(uNoise, vec2(.23, (y + (r1.r - .5) * 16.) / 150.)).r, crack = mix(1., smoothstep(.0, .34, r1.g), .34) * mix(1., smoothstep(.0, .36, r2.g), .50 * w2) * mix(1., smoothstep(0., .4, r3.g), .4 * w3);
      vec3 rock = mix(vec3(.105, .098, .108), vec3(.235, .205, .178), smoothstep(.38, .60, bed * .6 + r1.r * .4)); rock = mix(rock, vec3(.30, .215, .135), smoothstep(.52, .66, r1.r * .6 + r2.r * .4) * .5);
      float run = texture(uNoise, vec2((vP.x * .8 + vP.z) / 21., vP.y / 260. + .3)).r * .72 + r2.r * .28, wet = smoothstep(.50, .62, run) * uWet;
      rock *= mix(1., .42, wet) * mix(.50, 1.08, crack) * (.72 + .55 * r2.r);
      // green on the wall: hanging gardens on every step, moss where water runs
      float cav = vC.b, moss = smoothstep(.47, .60, r1.r * .30 + r2.r * .30 + big.g * .10 + run * .30 + G.y * .30 - .04) * (1. - smoothstep(.62, .9, wet) * .3);
      vec2 lq = A.y > .5 ? vP.xz : A.x > A.z ? vP.zy : vP.xy; vec4 L1 = texture(uLeaf, lq / 17.); float lf1 = 1. - smoothstep(.12, .7, px), lf2 = (1. - smoothstep(.03, .2, px)) * uDetail;
      float lf3 = (1. - smoothstep(.012, .10, px)) * uDetail; vec4 L = L1; if (lf2 > .01) L = mix(L, textureLod(uLeaf, lq.yx / 6.1 + .3, max(0., log2(px * 84.))), .45 * lf2); if (lf3 > .01) { vec4 L3 = textureLod(uLeaf, lq / 2.35 + .6, max(0., log2(px * 218.))); L = mix(L, L3, .50 * lf3); } vec4 L0 = texture(uLeaf, vP.xz / 83. + vP.y / 190.); vec3 leaf = mix(vec3(.016, .055, .018), vec3(.105, .205, .036), clamp(mix(.42, L.a * .55 + L.b * .5, lf1) * (.65 + .6 * mid.g), 0., 1.)); leaf = mix(leaf, vec3(.17, .235, .03), smoothstep(.55, .72, mid.r + big.r * .2 - .06) * .5);
      float lush = max(1. - steep, moss * .92), lao = mix(1., .42 + .85 * L.b, lf1) * (.46 + .80 * L0.b);
      vec3 up = normalize(G + vec3(0., .55, 0.)), nl_ = normalize(up + vec3(L.r - .5, 0., L.g - .5) * -1.7 * lf1 + vec3(L0.r - .5, 0., L0.g - .5) * -2.4); n = normalize(mix(n, nl_, lush));
      vec3 alb = mix(rock, leaf * lao, lush);
      // the digger's road: raw red earth, only where it has been
      vec2 q = vP.xz - uRoad.xy; float along = dot(q, uRoad.zw), road = vC.a * smoothstep(uCut + 2., uCut - 3., along + (mid.r - .5) * 6.);
      if (road > .01) { float rut = smoothstep(.30, .45, abs(fract(along / 3.1) - .5)) * smoothstep(8., 10., abs(dot(q, vec2(-uRoad.w, uRoad.z)))) * step(abs(dot(q, vec2(-uRoad.w, uRoad.z))), 19.); vec4 e = texture(uNoise, vP.xz / 9.), e2 = texture(uNoise, vP.xz / 2.7); vec3 soil = mix(vec3(.105, .056, .034), vec3(.255, .140, .078), e.r * .7 + e2.r * .4 - .1) * (1. - .45 * rut) * mix(1., .55, steep); alb = mix(alb, soil, road); n = normalize(mix(n, normalize(G + vec3(e.b - .5, 0., e.a - .5) * -1.2), road)); lush *= 1. - road; }
      float shore = smoothstep(7., 1.5, vP.y + (mid.r - .5) * 5.); alb = mix(alb, vec3(.085, .080, .062) * (.6 + .8 * r2.r), shore * .85); lush *= 1. - shore;
      float ao = vC.r * mix(1., .5 + .5 * smoothstep(.1, .45, cav), .8), gn = dot(n, uSun), nl = mix(max(gn, 0.), smoothstep(-.25, 1., gn), lush), sh = sunAt(vP, G, vN.w) * vCl; nl *= mix(smoothstep(-.02, .22, dot(G, uSun)), 1., lush * .7);
      vec3 amb = uAmbSky * ao * (.34 + .66 * ao) * (.66 + .50 * n.y) * 1.15 + uBounce * vC.g * (1.0 - .35 * n.y) * .8 + uAmbLow * (.4 + .6 * ao);
      vec3 col = alb * (uSunCol * nl * sh + amb) + leaf * vec3(2.4, 2.1, .6) * lush * uSunCol * sh * pow(max(dot(-V, uSun), 0.), 3.) * .4 + alb * bang(vP, n);
      // wet stone shines
      float gloss = (1. - lush) * (.25 + .75 * wet) * uWet, Fr = .03 + .60 * pow(1. - max(dot(n, V), 0.), 5.); vec3 H = normalize(V + uSun); col += (skyGrad(vec3(reflect(-V, n).x, abs(reflect(-V, n).y), reflect(-V, n).z)) * Fr * ao * .55 + uSunCol * pow(max(dot(n, H), 0.), 60.) * .8 * sh * smoothstep(0., .1, gn)) * gloss;
      o = vec4(haze(col, vP), 1.);
    }
  `
  });
  // through the glass: the same land, cut finely, with stones that stand out and leaves one can look into (ravine-glass.js)
  const SIZE = tier.near > 1 ? 2048 : 1024, cliffTex = once(SIZE, SIZE, cliffPicture(SIZE), {}, { anisotropy: 4 }), stonesTex = once(SIZE / 2, SIZE / 2, stonesPicture, { t: { value: cliffTex } }, { format: THREE.RedFormat }), uRays = { value: new THREE.Vector2(8, 4) };
  const fineMat = shader(glassJungle({ uQ: rockMat.uniforms.uQ, uBake, uLeaf: rockMat.uniforms.uLeaf, uCut, uRoad, uWet, uCliff: { value: cliffTex }, uStones: { value: stonesTex }, uRays }, SIZE / 2));
  const rocks = [], fine = [];
  for (const c of cutFine(Object.entries(land.geo).filter(([name]) => name.startsWith('rock')).map(([, g]) => g), { cell: 110, cuts: tier.near > 1 ? 6 : 3 })) {
    const m = new THREE.Mesh(keep(c.geometry), fineMat);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.userData = c;
    m.visible = fine.length === 0;      // one is there for the warm-up
    fine.push(m);
    own.group.add(m);
  }
  for (const [name, g] of Object.entries(land.geo)) {
    const pieces = name.startsWith('rock') ? core.inPieces(g, 1500).map(keep) : [];
    for (const p of pieces) {
      const m = new THREE.Mesh(p, rockMat);
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      rocks.push(m);
      own.group.add(m);
    }
    for (const p of tier.every > 1 && pieces.length ? pieces : [g]) own.shadowOf(shadow.caster(p), 'still');
  }

  // ================================================================ water and mist
  const [fx, fz] = J.fall, falls = [
    f_(fx, fz + 8, 0, 1, 424, 158, 108, 26, 0.12, 0.10), f_(fx + 6, fz + 62, 0, 1, 160, 1, 128, 20, 0.22, 0.12), f_(-452, -938, 0.86, 0.50, 268, 30, 26, 24, 0.55, 0.3), f_(-330, -1180, 0.45, 0.89, 420, 60, 18, 18, 0.72, 0.5), f_(228, -1188, -0.25, 0.97, 430, 80, 16, 16, 0.78, 0.5),
    f_(420, -960, -0.92, 0.38, 410, 40, 24, 22, 0.62, 0.4), f_(396, -590, -0.96, -0.28, 372, 30, 14, 14, 0.8, 0.5)
  ];
  // each fall starts where there is rock: walk from the wanted place into the wall until the ground is high enough
  for (const f of falls.slice(2)) {
    let k = 0;
    while (k < 60 && ground(f.x, f.z) < f.top - 14) { f.x -= f.ax * 4; f.z -= f.az * 4; k++; }
    f.top = Math.min(f.top, ground(f.x, f.z) + 2);
    f.x += f.ax * 10; f.z += f.az * 10;
    f.foot = Math.max(1, ground(f.x + f.ax * (f.reach + 14), f.z + f.az * (f.reach + 14)) - 4);
  }
  const waters = createWaters(G, own, {
    land, falls, ground,
    // banks of mist: x, y, z, half width, strength, height over width
    mists: [[-150, 168, -930, 230, 0.60, 0.30], [40, 150, -1090, 170, 0.62, 0.40], [-320, 190, -760, 120, 0.40, 0.40], [250, 120, -640, 150, 0.40, 0.30], [-140, 60, -1010, 210, 0.62, 0.42], [90, 96, -1130, 260, 0.55, 0.36], [330, 70, -930, 190, 0.55, 0.42], [-330, 120, -950, 170, 0.50, 0.42], [-250, 26, -610, 130, 0.50, 0.36], [60, 18, -520, 170, 0.42, 0.24], [300, 40, -600, 150, 0.46, 0.34], [-60, 236, -1120, 220, 0.42, 0.34], [-40, 420, -1320, 330, 0.55, 0.22], [360, 400, -1300, 300, 0.50, 0.22], [-460, 380, -1160, 260, 0.50, 0.24], [470, 300, -700, 190, 0.36, 0.34], [-120, 40, -330, 110, 0.36, 0.30], [140, 190, -980, 170, 0.30, 0.34]],
    // shafts of sun: x, y, z where they land, half width, length, strength. They fall behind the digger's road, so that the machine stands dark before them
    beams: [[-330, 150, -930, 30, 420, 0.36], [-270, 120, -900, 17, 420, 0.42], [-215, 90, -960, 26, 460, 0.32], [-130, 120, -900, 32, 460, 0.32], [-60, 190, -860, 18, 420, 0.40], [20, 250, -800, 17, 420, 0.38], [70, 60, -590, 40, 500, 0.18], [190, 170, -640, 30, 460, 0.20], [-150, 12, -545, 26, 520, 0.16], [-20, 330, -480, 17, 300, 0.14]],
  });

  const hill = createHill(G, own, { pack: hillPack, layout: J, jungle, waters, ground }), road = createRoad(G, own, { layout: J, jungle, uCut, ground });

  // ================================================================ a flock of white birds: they circle over the lake, and rise all at once when something frightens them
  const NB = 90, birdGeo = keep(new THREE.InstancedBufferGeometry());
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.62, 0.10, 0.03, 0, 0, 0.02, 0.52, -0.10, 0.03, 0, 0.10, 0.03, -0.14, 0.62, 0.05, -0.10, 0.10, 0.03, 0.20, 0.60, 0.05, 0.16, 1.32, 0.02, 0.22, -0.10, 0.03, -0.14, -0.62, 0.05, -0.10, -0.10, 0.03, 0.20, -0.60, 0.05, 0.16, -1.32, 0.02, 0.22], 3));
  birdGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 5, 7, 6, 5, 8, 7, 9, 11, 10, 10, 11, 12, 10, 12, 13]);
  const bA = new THREE.InstancedBufferAttribute(new Float32Array(NB * 4), 4), bB = new THREE.InstancedBufferAttribute(new Float32Array(NB * 4), 4);
  bA.setUsage(THREE.DynamicDrawUsage); bB.setUsage(THREE.DynamicDrawUsage);
  birdGeo.setAttribute('iA', bA); birdGeo.setAttribute('iB', bB);
  const birds = own.add(new THREE.Mesh(birdGeo, shader({
    side: THREE.DoubleSide, vertexShader: /* glsl */`
    in vec4 iA, iB; out vec3 vP; out float vN;   // iA: place, size; iB: heading, bank, wing beat, how hard it beats
    void main() {
      vec3 p = position; float w = abs(p.x), s = sign(p.x), a = sin(iB.z - w * 1.1) * iB.w * w + .10 * w; p.y += a * .62; p.x -= s * a * a * .30; float cb = cos(iB.y), sb = sin(iB.y); p.xy = mat2(cb, sb, -sb, cb) * p.xy; float c = cos(iB.x), z = sin(iB.x); p.xz = mat2(c, z, -z, c) * p.xz;
      float D = length(iA.xyz - uCam); vP = iA.xyz + p * max(iA.w, D * uPix * 1.6); vN = .55 + .45 * sin(iB.z - w); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: 'in vec3 vP; in float vN; void main() { float sh = sunAt(vP, vec3(0., 1., 0.), 1.); o = vec4(haze(vec3(.86, .87, .84) * (uSunCol * (.20 + .34 * vN) * sh + uAmbSky * .85), vP), 1.); }'
  })), 3);
  const B = Array.from({ length: NB }, (_, i) => ({ ph: r() * TAU, rad: 60 + r() * 90, y: r() * 26, v: 0.12 + r() * 0.05, off: r() * 5, beat: r() * TAU, size: 2.1 + r() * 0.9, flock: i % 3, up: 0, x: 0, z: 0 }));
  const FLOCKS = [[-60, 232, -640], [60, 384, -820], [-210, 300, -560]], fright = { t: 99, x: 0, y: 0, z: 0 };
  function birdsStep(w) {
    fright.t += w;
    const n = Math.round(NB * Math.min(1, tier.many * 0.7)), wild = fright.t < 14 ? sstep(0, 0.6, fright.t) * sstep(14, 8, fright.t) : 0;
    birdGeo.instanceCount = n;
    for (let i = 0; i < n; i++) {
      const b = B[i], c = FLOCKS[b.flock], k = i * 4;
      b.ph += w * b.v * (1 + wild * 1.6);
      b.beat += w * (5.5 + 9 * wild + (i % 5) * 0.3);
      const rr = b.rad * (1 + 0.25 * Math.sin(b.ph * 0.7 + b.off)) * (1 + wild * 0.8), gl = Math.sin(b.ph * 2.3 + b.off) > 0.2 ? 0.16 : 0.75;
      let x = c[0] + Math.cos(b.ph + b.flock) * rr, y = c[1] + b.y + Math.sin(b.ph * 1.7 + b.off) * 9 + wild * 34, z = c[2] + Math.sin(b.ph + b.flock) * rr * 0.8;
      if (wild > 0 && i % 3) {   // most of them come up out of the trees where the noise was
        const q = clamp(fright.t / 9 - (i % 7) * 0.02, 0, 1), a = b.off * 3.1 + i, R = 14 + 210 * q;
        x = lerp(fright.x + Math.cos(a) * R, x, sstep(0.75, 1, q)); y = lerp(fright.y + (12 + b.y * 3) * Math.sqrt(q) * 2.2, y, sstep(0.75, 1, q)); z = lerp(fright.z + Math.sin(a) * R, z, sstep(0.75, 1, q));
      }
      const hx = x - b.x, hz = z - b.z;
      bA.array[k] = x; bA.array[k + 1] = y; bA.array[k + 2] = z; bA.array[k + 3] = b.size;
      if (hx * hx + hz * hz > 1e-6 && w > 0) bB.array[k] = Math.atan2(-hx, -hz);
      bB.array[k + 1] = -0.35; bB.array[k + 2] = b.beat; bB.array[k + 3] = Math.max(gl, wild * 0.95);
      b.x = x; b.z = z;
    }
    bA.needsUpdate = bB.needsUpdate = true;
  }

  // ================================================================ the giant tree on the spur to the right
  const [gx, gz, gy] = J.spur, big = plants.data.giant.a;
  jungle.monument(['giant', 'giant_far'], gx, gy - 2, gz, 190);
  for (let i = 0; i < big.length; i += 5) {
    // where the nest of c8 hangs, the bough is bare
    if (big[i + 4] < 6 && Math.hypot(gx + big[i] / 50 - 116, gz + big[i + 2] / 50 + 469) < 21 && gy + big[i + 1] / 50 - big[i + 3] / 400 < 496) continue;
    jungle.add(gx + big[i] / 50, gy - 2 + big[i + 1] / 50, gz + big[i + 2] / 50, big[i + 3] / 200, big[i + 4], { sky: 0.95, lean: 0.05 });
  }

  // ================================================================ around the ledge
  const PIVOT = V(0, 452.32, 0);
  const FERNS = { tall: [[-0.40, -0.27, -0.10, 0.12, 0.4, 0.1], [0.46, -0.24, -0.16, 0.12, 2.1, 0.1], [-0.52, -0.22, 0.10, 0.15, 1.2, 0]], wide: [[-0.98, -0.30, -0.10, 0.22, 0.4, 0.1], [0.86, -0.24, -0.30, 0.15, 2.1, 0.1], [-1.24, -0.22, 0.10, 0.26, 1.2, 0]] };
  // branches that hang into the picture from a tree behind the rifle: some for a wide picture, some for a tall one. On a very wide screen one would see where they begin, so there are none
  const branch = (x, y, z, s, t, l) => ({ s, i: jungle.add(x, y, z, s, KIND.BOUGH, { q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t, l, 'YXZ')), tint: 0.3 + 0.4 * r(), sky: 0.8 }) });
  const BRANCHES = { wide: [branch(-13.5, 463.5, -17, 1.9, -0.35, -0.12), branch(-17, 459.5, -21, 1.5, -0.10, 0.10), branch(15.5, 465.2, -20, 2.1, Math.PI + 0.45, 0.06), branch(21, 461.0, -25, 1.7, Math.PI + 0.15, -0.10)], tall: [branch(-14.2, 459.0, -14, 1.35, -0.25, -0.03), branch(-15.0, 457.6, -18, 1.15, 0.05, 0.06), branch(10.8, 460.2, -16, 1.35, Math.PI + 0.35, 0.02)] };

  // ================================================================ today's bullet: a glade for its target, and a gap in the leaves on the way there
  const cleared = [];
  function glade(plan) {
    const A = jungle.A;
    for (const [i, s] of cleared) jungle.set(i, A[i * 4], A[i * 4 + 1], A[i * 4 + 2], null, s);
    cleared.length = 0;
    if (!plan) return;
    hill.reset();
    waters.reset();
    road.cut(-60, true);
    const E = [0, 452.4, 0], d = [plan.x - E[0], plan.y + (plan.on === 'air' ? 0 : 9) - E[1], plan.z - E[2]], D = Math.hypot(...d), room = plan.on === 'air' ? 6 : 34;
    for (let i = 0; i < jungle.count; i++) {
      const k = i * 4, s = A[k + 3], kind = jungle.C[k + 2];
      if (s <= 0 || kind > 5 || kind === KIND.BOUGH) continue;
      const x = A[k], y = A[k + 1] + s, z = A[k + 2], f = clamp((x * d[0] + (y - E[1]) * d[1] + z * d[2]) / (D * D), 0.05, 1), off = Math.hypot(x - d[0] * f, y - E[1] - d[1] * f, z - d[2] * f);
      if (off > s * 1.6 + 9 && (plan.on === 'air' || Math.hypot(x - plan.x, z - plan.z) > room + s)) continue;
      cleared.push([i, s]);
    }
    for (const [i] of cleared) jungle.set(i, A[i * 4], A[i * 4 + 1], A[i * 4 + 2], null, 0);
  }

  const SHAFT = V(0, 0, 0);
  let drift = 0, planted = '';
  const LEDGE = { colours: [[0.16, 0.15, 0.155], [0.30, 0.275, 0.25], [0.22, 0.16, 0.12], [0.060, 0.085, 0.030], [0.050, 0.095, 0.022], [0.095, 0.135, 0.034]], cover: 0.85, lichen: 0.85, wet: 0.55 };
  G.rifle?.setLedge?.(LEDGE);
  const place = {
    id: 'ravine', heat: 0.4, own, ground, land, jungle, waters, hill, road, layout: J, uCut, falls, get light() { return light; },
    ledge: LEDGE,
    setLight(name) {
      if (place.light_) place.light_.shaft.copy(SHAFT);
      light = place.light_ = LIGHTS[name];
      SHAFT.copy(light.shaft);
      uBake.value = light.bake;
      jungle.uDusk.value = light.bake;
      waters.uMist.value = light.mist;
      waters.uBeam.value = light.beams;
      core.setLight(light);
      shadow.stale = true;
      glade(G.level?.plan);
    },
    /** how much of the stars one sees: only in the long watch it gets that dark */
    stars(k) { uStars.value = k; },
    /** everybody flies up: x, y, z is where the noise was */
    startle(x, y, z) { Object.assign(fright, { t: 0, x, y, z }); },
    sky(inverse) { skyMat.uniforms.uInv.value = inverse; },
    wantsMirror: () => tier.mirror > 0 && core.seen(V3.set(60, 2, -660), 300),
    look(glass, frame) {
      rockMat.uniforms.uDetail.value = tier.detail;
      for (const m of rocks) {
        const b = m.geometry.boundingSphere;
        m.visible = !glass && core.shown(m.geometry);
        m.renderOrder = 1 + Math.max(0, b.center.distanceTo(cam.position) - b.radius) * 1e-4;
      }
      uRays.value.fromArray(tier.rays);
      // the finishes fill the picture with the hill: on a phone they do without the light in the haze (nobody sees the difference, and it is a sixth of the picture)
      light.shaft.copy(SHAFT).multiplyScalar(tier.near <= 1 && /film|quiet/.test(G.S.cam) ? 0 : 1);
      for (const m of fine) {
        const b = m.userData;
        m.visible = glass > 0 && core.seen(b.at, b.r, glass);
        if (m.visible) m.renderOrder = 1 + Math.max(0, b.at.distanceTo(cam.position) - b.r) * 1e-4;
      }
      hill.look(glass, frame);
      jungle.look(glass, frame);
      // the glass cuts through the haze: mist and shafts of light step back while one aims
      const g = glass ? light.gather : 0, C = light.colours, clear = glass ? lerp(0.35, 0.9, g) : 1, beam = glass ? 0.12 : 1;
      waters.uMist.value = light.mist * clear;
      waters.uBeam.value = light.beams * beam;
      // big lenses gather light: at dusk one sees more through the scope than with the bare eye
      U.uAmbLow.value.copy(C.uAmbLow).multiplyScalar(1 + 2.4 * g);
      U.uAmbSky.value.copy(C.uAmbSky).multiplyScalar(1 + 0.75 * g);
      U.uHazeNear.value.copy(C.uHazeNear).multiplyScalar(1 + 0.55 * g);
      G.post.FX.uExp.value = light.exposure * (1 + 0.16 * g);
      const near = cam.position.distanceTo(PIVOT) < 40, shape = core.view.tall ? 'tall' : 'wide';
      const frame_ = core.view.W / core.view.H > 2 ? '' : shape;
      if (planted !== shape + frame_) {
        planted = shape + frame_;
        jungle.plantLedge(FERNS[shape], PIVOT);
        for (const k in BRANCHES) for (const b of BRANCHES[k]) { const q = b.i * 4, A = jungle.A; jungle.set(b.i, A[q], A[q + 1], A[q + 2], null, k === frame_ ? b.s : 0); }
      }
      jungle.ferns.visible = near && !glass;
      life.look(glass, frame);
    },
    step(w, time, wind) {
      drift += w * wind;
      U.uCloud.value.x = drift * 2.4 + time * 0.8;
      U.uCloud.value.y = -drift;
      jungle.uGust.value.set(wind * 0.010, wind * 0.004, 0);
      waters.step(w);
      hill.step(w);
      birdsStep(w);
      life.step(w, wind);
    },
    dispose() {
      light.shaft.copy(SHAFT);
      jungle.uRing.value.w = 0;
      G.rifle?.setLedge?.();   // back to sandstone
      waters.dispose();
      life.dispose();
      shadow.area = area;
      shadow.crowd = null;
      own.dispose();
    },
  };
  const life = place.life = createLife(G, place, ravineLife(LIGHTS));
  return place;
}
