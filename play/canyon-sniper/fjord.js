// The storm fjord: slanting slabs of wet slate around black water, a ceiling of cloud with the last red light under its edge, spruces, waterfalls, a lighthouse. Used by missions c5 and c6.
// Files (made in dev/canyon-sniper/fjord): fjord/fjord.bin (land.sh), fjord/ceiling.pic.bin (ceiling.py, pics.py), fjord/shore.bin (make_shore.py). Parts: fjord-sea.js (swell and water), fjord-sky.js (sky, lightning, rain, beam).
// Units are metres. The rifle lies at (0, 452, 0) and looks along -z, the sea is at y = SEA (366) and moves up and down by up to eight metres.
import * as THREE from 'three';
import { NOISE, RAD, TAU, YUP, clamp, f1, lerp, lin, rng, sstep } from './core.js';
import { SEA, SWELL_GLSL, createSea, createSwell } from './fjord-sea.js';
import { createStorm } from './fjord-sky.js';
import { SPRAY } from './fjord-kit.js';
import { createLife } from './life.js';
import { fjordLife } from './life-fjord.js';
import { fineRocks } from './fine.js';
import { glassSlate, sheetPicture } from './fjord-glass.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const LIGHTS = {
  // the sun stands in the slit between cloud and sea, straight ahead: everything is lit from behind, the rest is the blue of the storm
  storm: {
    sun: V(-0.105, 0.030, -0.994), air: [0.00016, 0.0016, 150, 0.12], cloud: [0, 0.5], shaft: V(0, 0, 0), exposure: 1.12, cool: V(0.93, 0.99, 1.09), warm: V(1.04, 1.0, 0.94), sat: 1.10,
    colours: {
      uSunCol: V(2.6, 0.54, 0.115), uAmbSky: V(0.078, 0.128, 0.165), uBounce: V(0.040, 0.062, 0.070), uAmbLow: V(0.012, 0.022, 0.027), uZenith: V(0.020, 0.034, 0.047), uMidSky: V(0.034, 0.052, 0.066),
      uHorizon: V(0.16, 0.070, 0.062), uHazeNear: V(0.026, 0.047, 0.060), uHazeFar: V(0.052, 0.068, 0.084), uGlow: V(0.50, 0.095, 0.020)
    },
  },
};
const DIP = [0.279, -0.102];   // the beds of the rock lean: metres up per metre along x and z (see land.py)

export function createFjord(core, metals, { fjord: land, shore, gear, ceiling, mirror }, G) {
  const { U, cam, tier, shadow, quad } = core, own = core.scope(), { keep, shader, once } = own, V3 = V(0, 0, 0), S3 = V(0, 0, 0), Q1 = new THREE.Quaternion();
  own.pack(land);
  own.pack(shore);
  G.ctx.sound.need?.('fjord');
  const swell = createSwell(), storm = createStorm(core, own, ceiling, G.reduced), light = LIGHTS.storm;

  // ================================================================ heights: what lies where
  const GR = land.data.ground, [gnx, gnz] = GR.shape, lift = land.js.sea - SEA;
  /** height of the rock (or of the ground under the sea) */
  const solid = (x, z) => {
    const u = clamp((x - GR.org[0]) / GR.cell, 0, gnx - 1.01), v = clamp((z - GR.org[1]) / GR.cell, 0, gnz - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, q = (a, b) => GR.a[a * gnz + b];
    return ((q(i, j) * (1 - g) + q(i, j + 1) * g) * (1 - f) + (q(i + 1, j) * (1 - g) + q(i + 1, j + 1) * g) * f) * GR.unit + GR.base - lift;
  };
  /** what a bullet or a stone meets. The waves count only in part: they hide things, but they are no rock (missions look for them with swell.hides) */
  const ground = (x, z) => Math.max(solid(x, z), SEA + Math.min(swell.at(x, z), 2));
  const wet = (x, z) => solid(x, z) < SEA + 1;

  // ================================================================ rock: slate in slanting slabs
  const slate = once(1024, 1024, NOISE + /* glsl */`
    vec2 face(vec2 p) {   // height, crack. Long thin slabs, broken across by steep joints; no two the same
      vec2 q = p + (vec2(fb(p, 6.), fb(p + .37, 6.)) - .5) * vec2(.05, .022); float h = 0., c = 1.;
      float n = 13., y = q.y * n, k = floor(y), t = y - k, r = h2(vec2(mod(k, n), 3.)).x, m = 3. + floor(h2(vec2(mod(k, n), 5.)).x * 4.), x = q.x * m + r * 7. + t * .22, j = floor(x), f = x - j;
      vec2 id = vec2(mod(j, m), mod(k, n)); float a = h2(id).x, e = min(f, 1. - f) / m * 1.9, d = min(t * .9, 1. - t) / n;
      if (a > .45) { float t2 = fract(t * 3. + a), k2 = floor(t * 3. + a); d = min(d, min(t2, 1. - t2) / n / 3. + .0012); h += h2(id + k2).y * .16; }   // some slabs split again into sheets
      c = smoothstep(.0, .0045, min(d, e)); h += h2(id + 9.).y * .55 + smoothstep(0., .014, min(d, e * 1.3)) * .32 - t * .26;
      return vec2(h + fb(p + .2, 12.) * .42 + fb(p, 46.) * .20, c);
    }
    void main() { float s = 1. / 1024.; vec2 h = face(vUv); float a = face(vUv + vec2(s, 0.)).x - h.x, b = face(vUv + vec2(0., s)).x - h.x; o = vec4(.5 + a * 3., .5 + b * 3., h.x * .52, h.y); }
  `, {}, { anisotropy: 4 });
  const uDetail = { value: 1 };
  const rockMat = shader({
    uniforms: { uQ: { value: land.geo.rock0.userData.q }, uSlate: { value: slate }, uDetail, ...storm.uniforms, uRings: { value: swell.rings }, uCalm: { value: 1 } }, vertexShader: `
    uniform vec4 uQ; in vec4 aN, aC; out vec3 vP; out vec4 vN, vC;
    void main() { vP = position * uQ.w + uQ.xyz; vN = aN; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }
  `, fragmentShader: storm.glsl + /* glsl */`
    uniform sampler2D uSlate, uCeil; uniform vec4 uSheet; uniform float uDetail, uSlit; in vec3 vP; in vec4 vN, vC;
    // the peaks stand in the cloud: it closes over them softly, as dark as the ceiling itself
    vec3 ceil_(vec3 c, float h) {
      vec2 q = vec2(vP.x * .8 + vP.z * .6 + uTime * 5., vP.y * 1.3 + uTime * .8); float g = texture(uCeil, q / 2300.).g, g2 = texture(uCeil, q / 800. + .3).g;
      return mix(c, uAmbSky * mix(.16, .36, g * .6 + g2 * .4) + uHazeNear * .34 + vec3(.40, .52, .75) * uSheet.w * .10, smoothstep(120., 310., h + (g - .5) * 190. + (g2 - .5) * 60.) * .985);
    }
    float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (3.1416 * d * d); }
    void main() {
      vec3 G = normalize(vN.xyz), V = uCam - vP; float D = length(V), px = D * uPix; V /= D; vec3 A = abs(G); A *= A; A *= A; A /= A.x + A.y + A.z;
      float h = vP.y - ${f1(SEA)}, steep = 1. - smoothstep(.50, .82, G.y); vec4 big = texture(uNoise, vP.xz / 530.), mid = texture(uNoise, vP.xz / 83. + vP.y / 310.);
      float y = vP.y + dot(vP.xz, vec2(${DIP.map(f1).join(', ')})) + (big.r - .5) * 26. + (mid.r - .5) * 5.;
      // three sizes of broken slate; each fades out before it would flicker
      vec2 ux = vec2(vP.z + vP.x * .3, y), uz = vec2(vP.x - vP.z * .3, y); float w2 = 1. - smoothstep(.10, .45, px), w3 = (1. - smoothstep(.02, .085, px)) * uDetail, side = A.x + A.z + 1e-3;
      vec4 c1 = (texture(uSlate, ux / 190.) * A.x + texture(uSlate, uz / 190. + .37) * A.z) / side, c2 = (texture(uSlate, ux / 43. + .2) * A.x + texture(uSlate, uz / 43. + .61) * A.z) / side, c3 = vec4(.5, .5, .5, 1.);
      if (w3 > .01) c3 = (texture(uSlate, ux / 9.1 + .4) * A.x + texture(uSlate, uz / 9.1 + .1) * A.z) / side;
      vec2 s = (c1.rg - .5) * 1.25 + (c2.rg - .5) * 1.5 * w2 + (c3.rg - .5) * 1.0 * w3; vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5);
      vec3 n = normalize(G + (-tx * s.x * sign(dot(tx, vec3(A.z * sign(G.z), 0., -A.x * sign(G.x))) + 1e-5) - vec3(0., 1., 0.) * s.y) * (.35 + .65 * steep) * 1.45);
      vec4 t1 = texture(uNoise, vP.xz / 27.), t2 = texture(uNoise, vP.xz / 5.9);
      n = normalize(n + vec3(t1.b - .5, 0., t1.a - .5) * -.9 * (1. - steep) - vec3(t2.b - .5, 0., t2.a - .5) * .8 * (1. - steep) * w2);
      // colour: blue-black slate, rusty bands, a few veins of quartz
      float band = texture(uNoise, vec2(.31, y / 97.)).r * .6 + texture(uNoise, vec2(.77, y / 21.)).r * .4, crack = mix(1., c1.a, .35) * mix(1., c2.a, .62 * w2) * mix(1., c3.a, .5 * w3);
      vec3 alb = mix(vec3(.052, .064, .076), vec3(.128, .138, .142), smoothstep(.36, .66, band)); alb = mix(alb, vec3(.150, .098, .066), smoothstep(.56, .70, mid.r * .5 + band * .5) * .65);
      alb *= (.62 + .75 * mix(c1.b, c2.b, .5 * w2)) * mix(.42, 1., crack);
      float vein = abs(texture(uNoise, vec2(dot(vP.xz, vec2(.7, .7)) / 160. + y / 90., y / 55.)).r - .52); alb = mix(alb, vec3(.42, .42, .40), smoothstep(.010, .002, vein) * smoothstep(.5, .7, big.g * .4 + mid.g * .6) * .55 * steep);
      // what grows and lies on it: moss and heather on every slope that is not a wall, old snow high up in the gullies
      float ao = vC.r, cav = vC.b, moss = smoothstep(.40, .66, G.y + (t1.r - .5) * .35) * smoothstep(5., 18., h + (mid.r - .5) * 14.);
      vec3 green = mix(vec3(.030, .046, .017), vec3(.085, .098, .032), t2.r * .6 + t1.r * .4); green = mix(green, vec3(.105, .058, .040), smoothstep(.52, .64, t1.g * .3 + big.r * .7) * .6);
      moss *= 1. - vC.a; alb = mix(alb, green * (.7 + .6 * cav), moss * .94);   // vC.a: bare rock, where people climb
      float snow = smoothstep(.50, .60, (1. - cav) * .55 + texture(uNoise, vP.xz / 61. + vP.y / 77.).r * .30 + (h - 230.) / 700. + G.y * .10) * smoothstep(150., 230., h); alb = mix(alb, vec3(.52, .58, .64) * (.75 + .3 * t2.r), snow);
      alb *= mix(vec3(.46, .48, .52), vec3(1.), smoothstep(.12, .50, cav));
      // the sea keeps the foot of the walls black and glossy, with a pale line of salt and weed where the swell reaches
      float tide = smoothstep(17., 4., h + (mid.r - .5) * 9.); alb = mix(alb, vec3(.016, .021, .020), tide * .85); alb = mix(alb, vec3(.075, .080, .040), smoothstep(5., 0., abs(h - 15. - (mid.r - .5) * 9.)) * .45 * steep);
      float run = smoothstep(.50, .70, texture(uNoise, vec2((vP.x * .8 + vP.z) / 17., vP.y / 210.)).r) * steep, wetness = sat(.42 + .5 * run + .6 * tide - snow * .6 - moss * .4), rough = mix(.62, .20, wetness * (.5 + .5 * c2.b));
      // light: the grey sky, the slit over the sea, the sun or the lightning, lamps
      float nl = max(dot(n, uSun), 0.), base = mix(vN.w, 1., uStrike), sh = nl > 0. ? sunAt(vP, G, base) : 0.; nl *= smoothstep(-.02, .20, dot(G, uSun));
      // moss in the low sun: gold and grey, not lemon
      alb = mix(alb, dot(alb, vec3(.36)) * vec3(.92, .80, .68), moss * min(nl * sh * 3., 1.) * (1. - uStrike) * .62);
      vec3 amb = uAmbSky * ao * (.66 + .50 * n.y) * 2.0 + uAmbLow * ao * (1. - .4 * n.y), slit = (uGlow * 1.6 + vec3(.05, .012, .004)) * vC.g * (.55 + .6 * max(dot(n, normalize(vec3(-.10, .18, -.98))), 0.)) * uSlit;
      vec3 col = alb * (uSunCol * nl * sh + amb * mix(1., crack, .5) + slit * 2.2 + bang(vP, n) + beam(vP, n) * 1.4);
      float nv = max(dot(n, V), .03); vec3 H = normalize(V + uSun), R = reflect(-V, n); float a = rough * rough, F = .03 + .97 * pow(1. - nv, 5.) * (1. - rough);
      col += pano(R, 1.5 + rough * 7.) * F * wetness * ao * (.30 + .7 * smoothstep(-.1, .3, R.y)) + uSunCol * sh * nl * ggx(max(dot(n, H), 0.), a + .02) * .045 * wetness;
      o = vec4(haze(ceil_(col, h), vP), 1.);
    }
  `
  });
  const rocks = [], walls = Object.entries(land.geo).filter(([name]) => name.startsWith('rock')).map(([, g]) => g);
  for (const g of walls.flatMap((w) => core.inPieces(w, 1500).map(keep))) {
    const m = new THREE.Mesh(g, rockMat);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    rocks.push(m);
    own.group.add(m);
  }
  // through the glass: the same walls, cut finely, with sheets that stand out (fjord-glass.js). A weak machine keeps the simple ones
  let fine = null;
  if (tier.rays[1] > 3) {
    const uRays = { value: new THREE.Vector2(...tier.rays) }, stones = once(1024, 1024, sheetPicture, { t: { value: slate } }, { format: THREE.RedFormat }),
      mat = shader(glassSlate({ ...rockMat.uniforms, uQ: { value: new THREE.Vector4() }, uStones: { value: stones }, uRays }, storm.glsl, DIP, SEA, 1024));
    fine = fineRocks(core, own, [[walls, mat, { cell: 110, cuts: tier.near > 1 ? 5 : 3 }]]);
    fine.rays = uRays.value;
  }
  [...walls, land.geo.unseen].map((g) => own.shadowOf(shadow.caster(g), 'still'));
  const area = shadow.area;
  shadow.area = { at: V(0, SEA + 60, -620), half: 900, depth: 3000 };

  // how high the walls stand for each direction, seen from the middle of the water: the water mirrors it
  {
    const n = 512, d = new Uint8Array(n * 4), at = [10, -560];
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * TAU;
      let e = 0;
      for (let s = 60; s < 2300; s += 12) e = Math.max(e, Math.atan2(solid(at[0] + Math.sin(a) * s, at[1] - Math.cos(a) * s) - SEA - 8, s));
      d.fill(clamp(e / 1.2 * 255, 0, 255), i * 4, i * 4 + 4);
    }
    const t = keep(new THREE.DataTexture(d, n, 1));
    t.wrapS = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    storm.setWall(t);
  }
  const SH = land.data.shore, shoreTex = (() => {
    // rows of the picture are z, columns x
    const [nx, nz] = SH.shape, d = new Uint8Array(nx * nz);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) d[j * nx + i] = SH.a[i * nz + j];
    const t = keep(new THREE.DataTexture(d, nx, nz, THREE.RedFormat));
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return { tex: t, org: SH.org, cell: SH.cell, nx, nz };
  })();
  const sea = createSea(core, own, swell, storm, shoreTex, mirror);

  // ================================================================ spruces, bent by the wind: they give the walls their size
  const plantMat = shader({
    side: THREE.DoubleSide, uniforms: { uQ: { value: new THREE.Vector4() }, ...storm.uniforms }, vertexShader: `
    uniform vec4 uQ; in vec4 aN, aC; out vec3 vP, vN; out vec4 vC;
    void main() {
      vec3 p = position * uQ.w + uQ.xyz; vec4 w = instanceMatrix * vec4(p, 1.); float t = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.23))) * 43758.5);
      float g = p.y * p.y * .012; w.x += (sin(uTime * 1.7 + t * 40.) * .5 + sin(uTime * 3.1 + t * 17.) * .25 + .6) * g; vP = w.xyz; vN = mat3(instanceMatrix) * aN.xyz; vC = vec4(aC.rgb, t);
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `, fragmentShader: storm.glsl + /* glsl */`
    uniform sampler2D uCeil; in vec3 vP, vN; in vec4 vC;
    void main() {
      vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float ao = vC.r;
      vec3 alb = vC.g > .87 ? vec3(.040, .028, .020) : mix(vec3(.018, .032, .020), vec3(.048, .070, .034), vC.b * .7 + vC.a * .4);
      float nl = smoothstep(-.4, 1., dot(N, uSun)), sh = sunAt(vP, N, 1.);
      vec3 c = alb * (uSunCol * nl * sh * ao + uAmbSky * ao * (.8 + .6 * N.y) * 1.3 + uGlow * .9 * max(dot(N, vec3(-.1, .1, -.98)), 0.) * ao + beam(vP, N) + bang(vP, N)) + pano(reflect(-V, N), 5.) * .05 * ao;
      float h = vP.y - ${f1(SEA)}, g = texture(uCeil, vec2(vP.x * .8 + vP.z * .6 + uTime * 5., vP.y * 1.3 + uTime * .8) / 2300.).g;
      c = mix(c, uAmbSky * .26 + uHazeNear * .34, smoothstep(95., 250., h + (g - .5) * 190.) * .97);   // in the same cloud as the rock it stands on
      o = vec4(haze(c, vP), 1.);
    }
  `
  });
  const crowd = (g, mat, cap) => {
    const m = new THREE.InstancedMesh(g, mat, cap);
    keep(m);
    m.frustumCulled = false;
    m.count = 0;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.onBeforeRender = () => {
      mat.uniforms.uQ.value.copy(g.userData.q);
      mat.uniformsNeedUpdate = true;
    };
    own.group.add(m);
    return m;
  };
  const trees = [];
  {
    const a = land.data.sites.a, r = rng(9);
    for (let i = 0; i < a.length; i += 4) {
      const x = a[i] / 20, y = a[i + 1] / 40 + SEA, z = a[i + 2] / 10, s = a[i + 3] / 1000;
      trees.push({ x, y, z, s, k: i / 4 & 1, e: new Float32Array(new THREE.Matrix4().compose(V3.set(x, y - 0.4 * s, z), Q1.setFromAxisAngle(YUP, r() * TAU), S3.set(s * (0.9 + r() * 0.3), s * (0.9 + r() * 0.4), s * (0.9 + r() * 0.3))).elements) });
    }
  }
  const treeNear = [1, 2].map((i) => crowd(shore.geo['spruce' + i], plantMat, 90)), treeFar = [1, 2].map((i) => crowd(shore.geo[`spruce${i}_far`], plantMat, 260)), treeTiny = crowd(shore.geo.spruce_tiny, plantMat, 1900);
  /** picks the few trees that matter for this view, and at which detail. glass: half angle of the scope, 0 without it */
  function replant(glass) {
    const n = [0, 0, 0, 0, 0], C = cam.position, z = U.uPix.value * core.view.H * core.view.DPR / tier.trees;
    let every = 0;
    for (const t of trees) {
      const d = Math.hypot(t.x - C.x, t.y - C.y, t.z - C.z), size = t.s * 9 / (d * z);
      if (size < 0.004 || (size < 0.007 && (every++ & 1)) || !core.seen(t, 9 * t.s + 1, glass)) continue;
      const near = size > 0.06 && n[t.k] < 90, mid = size > 0.022 && n[2 + t.k] < 260, w = near ? treeNear[t.k] : mid ? treeFar[t.k] : treeTiny, j = near ? t.k : mid ? 2 + t.k : 4;
      if (n[j] < w.instanceMatrix.count) w.instanceMatrix.array.set(t.e, 16 * n[j]++);
    }
    [...treeNear, ...treeFar, treeTiny].forEach((w, i) => {
      w.count = n[i];
      w.visible = n[i] > 0;
      w.instanceMatrix.clearUpdateRanges();
      w.instanceMatrix.addUpdateRange(0, n[i] * 16);
      w.instanceMatrix.needsUpdate = true;
    });
  }

  // ================================================================ waterfalls: they spring from the walls and the wind takes them before they reach the sea
  {
    const P = [], A = [], I = [], add = (x, y0, z, y1, w, ax, az, seed) => {
      const n = 26, b0 = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const t = i / n, y = y0 + (y1 - y0) * t, out = 11 * Math.sqrt(t);
        for (const s of [-1, 1]) {
          P.push(x + ax * out, y, z + az * out);
          A.push(t, s * w * (0.35 + 1.25 * t), y0 - y1, seed);
        }
        if (i < n) {
          const q = b0 + i * 2;
          I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        }
      }
    };
    for (const [x, z, ax, az, w, sd, top] of [[-420, -430, 1, -0.1, 4.6, 0.3, 190], [420, -560, -1, -0.1, 4.0, 0.7, 170], [-520, -900, 1, 0.1, 6.0, 0.15, 230], [420, -1130, -1, 0.15, 5.4, 0.42, 210], [-470, -1480, 1, 0.1, 7.0, 0.55, 260]]) {
      let px = x, pz = z;
      for (let k = 0; k < 130 && solid(px, pz) > SEA + top; k++) {
        px += ax * 4;
        pz += az * 4;
      }
      let fx = px, fz = pz;
      for (let k = 0; k < 40 && solid(fx, fz) > SEA + 20; k++) {
        fx += ax * 4;
        fz += az * 4;
      }
      add(px - ax * 7, SEA + top + 4, pz - az * 7, Math.max(SEA, solid(px + ax * 26, pz + az * 26)), w, ax, az, sd);
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aF', new THREE.Float32BufferAttribute(A, 4));
    g.setIndex(I);
    own.add(new THREE.Mesh(g, shader({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: storm.uniforms, vertexShader: `
    in vec4 aF; out vec4 vF; out vec3 vP;
    void main() {
      vF = aF; vec2 f = normalize(position.xz - uCam.xz); vP = position + vec3(-f.y, 0., f.x) * aF.y; float g = sin(uTime * .31 + aF.w * 20.) * .5 + sin(uTime * .83 + aF.w * 9.) * .25 + .9;
      vP.x += aF.x * aF.x * 26. * g; vF.y = sign(aF.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: storm.glsl + `
    in vec4 vF; in vec3 vP;
    void main() {
      float t = vF.x, y = sqrt(t + .004) * vF.z, x = vF.y + (texture(uNoise, vec2(vF.w, y / 60. - uTime * .13)).r - .5) * .5 * t;
      float a = texture(uNoise, vec2(x * .16 + vF.w, y / 150. - uTime * .30)).r, b = texture(uNoise, vec2(x * .43 + vF.w * 3., y / 78. - uTime * .46)).r, body = 1. - abs(x), th = a * .6 + b * .4, need = mix(.34, .56, t) + .3 * pow(max(1. - body, 0.), 2.);
      float k = smoothstep(need, need + .18, th) * smoothstep(0., .35, body) * mix(.95, .30, t) * smoothstep(0., .04, t) * smoothstep(1., .80, t);
      vec3 c = uAmbSky * 1.35 + uSunCol * uStrike * .18 + uGlow * .25 + beam(vP, normalize(uCam - vP)) * .7; o = vec4(haze(c, vP), k);
    }
  `
    })), 8);
  }

  // ================================================================ the ledge under the rifle: the same slate at arm's length, moss, water running over it
  const ledgeMat = shader({
    defines: { FP: 1 }, uniforms: { uQ: { value: gear.geo.ledge.userData.q }, ...storm.uniforms }, vertexShader: `
    uniform vec4 uQ; in vec4 aN, aC; out vec3 vP, vL, vN; out vec4 vC;
    void main() { vL = position * uQ.w + uQ.xyz; vec4 w = modelMatrix * vec4(vL, 1.); vP = w.xyz; vN = mat3(modelMatrix) * aN.xyz; vC = aC; gl_Position = CLIP(w); }
  `, fragmentShader: storm.glsl + /* glsl */`
    in vec3 vP, vL, vN; in vec4 vC;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec3 G = normalize(vN), V = uCam - vP; float D = length(V); V /= D; vec3 A = abs(G); A *= A; A *= A; A /= A.x + A.y + A.z; vec3 q = vL;
      vec4 a1 = texture(uNoise, q.zy / .92) * A.x + texture(uNoise, q.xz / .92) * A.y + texture(uNoise, q.xy / .92) * A.z, a2 = texture(uNoise, q.zy / .19) * A.x + texture(uNoise, q.xz / .19) * A.y + texture(uNoise, q.xy / .19) * A.z, a3 = texture(uNoise, q.zy / .043) * A.x + texture(uNoise, q.xz / .043) * A.y + texture(uNoise, q.xy / .043) * A.z;
      vec2 b = (a1.ba - .5) * .9 + (a2.ba - .5) * 1.05 + (a3.ba - .5) * .75; vec3 T = normalize(vec3(G.y, -G.x, 0.) + 1e-4), B = cross(G, T);
      // sheets of slate that lean: every one a step
      float lay = q.y * 1. + q.x * .30 - q.z * .12 + (a1.r - .5) * .045, st = fract(lay * 19.), sheet = floor(lay * 19.), ed = smoothstep(.10, .0, st) + smoothstep(.93, 1., st);
      float moss = smoothstep(.50, .62, a1.r * .62 + a2.r * .28 + (1. - vC.b) * .22 + .04) * smoothstep(.35, .8, G.y), pool = smoothstep(.50, .42, a1.r * .7 + a2.r * .2 + vC.b * .1) * smoothstep(.86, .96, G.y) * (1. - moss);
      vec3 n = normalize(G - (T * b.x + B * b.y) * mix(1.15, .10, pool) + vec3(.35, 0., -.1) * ed * .5 * (1. - pool));
      vec3 alb = mix(vec3(.050, .060, .070), vec3(.115, .122, .126), hash(vec2(sheet, 3.)) * .7 + a2.r * .3); alb = mix(alb, vec3(.135, .085, .055), smoothstep(.55, .68, a1.g * .4 + a2.r * .6) * .5);
      alb *= (.55 + .45 * a2.r + .35 * a3.r) * (1. - .55 * ed); alb = mix(alb, vec3(.50, .50, .44), smoothstep(.60, .66, a2.r * .5 + a1.b * .5) * .20);
      alb = mix(alb, mix(vec3(.030, .045, .012), vec3(.120, .135, .034), a3.r * .7 + a2.r * .3) * (.6 + .8 * a3.g), moss * .95); alb *= mix(vec3(.40), vec3(1.), smoothstep(.40, .92, vC.b)) * mix(1., .55, pool);
      // drops that hit it: small rings that run out in the puddles
      vec2 cell = floor(q.xz / .085), f = q.xz / .085 - cell; float h0 = hash(cell), ph = fract(uTime * (1.1 + h0) + h0 * 7.), rr = length(f - .5 - .3 * (vec2(hash(cell + floor(uTime * (1.1 + h0) + h0 * 7.)), hash(cell - 3.1)) - .5));
      float ring = exp(-pow((rr - ph * .42) * 26., 2.)) * (1. - ph) * pool; n = normalize(n + vec3(f.x - .5, 0., f.y - .5) * ring * 1.6);
      float ao = vC.r, rough = mix(mix(.34, .55, a2.r), .05, pool); rough = mix(rough, .8, moss); vec3 amb = uAmbSky * ao * (.70 + .55 * n.y) * 1.45 + uAmbLow * ao;
      float nl = max(dot(n, uSun), 0.), sh = nl > 0. ? sunAt(vP, G, 1.) : 0., nv = max(dot(n, V), .03), F = .03 + .97 * pow(1. - nv, 5.) * (1. - rough * .7); vec3 R = reflect(-V, n), H = normalize(V + uSun); float al = rough * rough + .004, nh = max(dot(n, H), 0.), dd = nh * nh * (al * al - 1.) + 1.;
      vec3 col = alb * (uSunCol * nl * sh + amb + (uGlow * 1.5) * max(dot(n, normalize(vec3(-.1, .25, -.96))), 0.) * ao + bang(vP, n)) + pano(R, 1. + rough * 7.) * F * ao * (1. - moss * .8) + uSunCol * sh * nl * min(al * al / (3.1416 * dd * dd), 60.) * .05 * (1. - moss);
      o = vec4(col, 1.);
    }
  `
  });

  // ================================================================ the lighthouse on its skerry. In c6 it is dark: something has taken the light
  const towerAt = V(...(land.js.tower || [-128, 363, -588])), stoneMat = metals.metal(own, {}), tower = metals.machine(own, shore, 'lighthouse', stoneMat), lantern = metals.machine(own, shore, 'lantern', stoneMat), house = { on: false, turn: 0 };
  Q1.setFromAxisAngle(YUP, 0.5);
  for (const m of [tower, lantern]) {
    Object.assign(m.userData, { pos: towerAt.clone().setY(towerAt.y + 15), sand: 0.06, seed: 0.3 });
    metals.put(m, towerAt, Q1);
  }
  function towerStep(w) {
    if (!house.on) return;
    house.turn += w * TAU / 15;
    const b = storm.beam;
    b.on = true;
    b.p.set(towerAt.x, towerAt.y + 24.9, towerAt.z);
    b.d.set(Math.sin(house.turn) * Math.cos(-0.035), -0.035, -Math.cos(house.turn) * Math.cos(-0.035)).normalize();
    b.power = 0.62;
    b.half = 3.4 * RAD;
    b.c.set(3.6, 2.9, 1.8);
    b.show = 0.8;   // light in rain, not a rod
    b.near = 1.6;
  }

  // the glass of the scope must not swallow the little light there is
  G.fx.lane.deep = 0.99;
  const ink = G.post.FX.uInk;
  if (ink) ink.value = 0.004;
  // no dust drifts through this air
  const motes = core.base.group.children.find((m) => m.material?.uniforms?.uDrift);
  if (motes) motes.material.visible = false;
  // the rifle lies on it as long as this place is on show
  const ledge = G.rifle.foot.children.find((m) => m.material.uniforms?.uLedge), ledgeWas = ledge?.material;
  if (ledge) ledge.material = ledgeMat;

  // ================================================================ surf: now and then a swell breaks against the walls and stands up white
  const SURF = [];
  {
    const r = rng(17);
    for (let k = 0; k < 900 && SURF.length < 34; k++) {
      const x = (r() - 0.5) * 640, z = -90 - r() * 1300;
      if (!wet(x, z) || Math.min(solid(x + 16, z), 999) < SEA + 14 && solid(x - 16, z) < SEA + 14 && solid(x, z - 16) < SEA + 14 && solid(x, z + 16) < SEA + 14) continue;
      const nx = solid(x + 14, z) - solid(x - 14, z), nz = solid(x, z + 14) - solid(x, z - 14), l = Math.hypot(nx, nz) || 1;
      SURF.push({ x: x + nx / l * 5, z: z + nz / l * 5, nx: nx / l, nz: nz / l, was: 0, rest: r() * 3 });
    }
  }
  function surfStep(w) {
    const { fx } = G, near = tier.many;
    for (const s of SURF) {
      const h = swell.at(s.x, s.z), up = h - s.was;
      s.was = h;
      s.rest -= w;
      if (s.rest > 0 || h < 2.4 || up < 0 || w <= 0) continue;
      s.rest = 4.5 + fx.R() * 3;
      const d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z), n = Math.round((d < 700 ? 7 : 3) * Math.sqrt(near));
      for (let i = 0; i < n; i++) {
        const a = (fx.R() - 0.5) * 42, mid = 1 - Math.abs(a) / 24;   // a torn line along the wall, highest in the middle, not one ball
        fx.blow(s.x - s.nz * a, SEA + h * 0.8 + 1, s.z + s.nx * a, -s.nx * (2 + fx.R() * 5), 5 + mid * 11 + fx.R() * 6, -s.nz * (2 + fx.R() * 5), 1.5 + fx.R() * 1.6 + mid * 1.2, 8, 1.5 + fx.R() * 0.8, SPRAY, { fall: 10, drag: 0.3, alpha: 0.30, heat: -0.6 });
      }
    }
  }

  // stones of slate that fly, bounce and lie still
  const NSTONE = 54, stoneGeo = (() => {
    const r = rng(44), g = new THREE.IcosahedronGeometry(1, tier.name === 'high' ? 2 : 1), p = g.attributes.position, cuts = Array.from({ length: 10 }, () => {
      const y = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - y * y);
      return [Math.cos(a) * s, y, Math.sin(a) * s, 0.40 + r() * 0.34];
    });
    for (let i = 0; i < p.count; i++) {
      V3.fromBufferAttribute(p, i).normalize();
      let d = 1;
      for (const [x, y, z, h] of cuts) {
        const c = V3.x * x + V3.y * y + V3.z * z;
        if (c > 0) d = Math.min(d, h / c);
      }
      p.setXYZ(i, V3.x * d * 0.95, V3.y * d * 0.42, V3.z * d * 0.72);
    }
    g.computeVertexNormals();
    return keep(g);
  })(), stones = new THREE.InstancedMesh(stoneGeo, shader({
    uniforms: storm.uniforms, vertexShader: 'out vec3 vP, vL; void main() { vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; vL = position; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: storm.glsl + /* glsl */`
    in vec3 vP, vL;
    void main() {
      vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float n = texture(uNoise, vL.xz * .6 + vL.y * .4).r, nl = max(dot(N, uSun), 0.);
      vec3 alb = mix(vec3(.050, .060, .070), vec3(.135, .140, .140), n) * (.8 + .5 * texture(uNoise, vL.xy * 1.9).r);
      o = vec4(haze(alb * (uSunCol * nl * sunAt(vP, N, 1.) + uAmbSky * (1.2 + .7 * N.y) + uGlow * 1.3 * max(-N.z, 0.) + bang(vP, N) + beam(vP, N)) + pano(reflect(-V, N), 5.) * .10, vP), 1.);
    }
  `
  }), NSTONE);
  keep(stones);
  own.add(stones);
  stones.instanceMatrix.array.fill(0);
  stones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stones.visible = false;
  const flying = Array.from({ length: NSTONE }, () => ({ on: false, p: V(0, 0, 0), v: V(0, 0, 0), q: new THREE.Quaternion(), w: V(0, 0, 0), s: 1, life: 0 })), M4 = new THREE.Matrix4();
  let nextStone = 0;
  /** throws a stone of size s metres */
  function stone(x, y, z, vx, vy, vz, s, life = 9) {
    const b = flying[nextStone++ % NSTONE], R = G.fx.R;
    b.on = true;
    b.p.set(x, y, z);
    b.v.set(vx, vy, vz);
    b.q.set(R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5).normalize();
    b.w.set((R() - 0.5) * 15, (R() - 0.5) * 15, (R() - 0.5) * 15);
    b.s = s;
    b.life = life;
  }
  function stonesStep(w) {
    if (w <= 0) return;
    let any = false;
    flying.forEach((b, i) => {
      if (b.on) {
        any = true;
        b.v.y -= 9.81 * w;
        b.p.addScaledVector(b.v, w);
        const l = b.w.length(), g = solid(b.p.x, b.p.z) + b.s * 0.3;
        if (l > 1e-3) b.q.premultiply(Q1.setFromAxisAngle(V3.copy(b.w).multiplyScalar(1 / l), l * w));
        if (b.p.y < g && b.p.y > g - 5 && b.v.y < 0) {
          b.p.y = g;
          b.v.y *= -0.32;
          b.v.x *= 0.6;
          b.v.z *= 0.6;
          b.w.multiplyScalar(0.55);
        }
        if (b.s > 0.7 && b.p.y < SEA && b.p.y > SEA - 3 && b.v.y < -6) {
          b.p.y = SEA - 4;
          place.splash(S3.set(b.p.x, SEA, b.p.z), 0.6 + b.s * 0.4);
        }
        if ((b.life -= w) < 0 || b.p.y < SEA - 20) b.on = false;
      }
      stones.setMatrixAt(i, M4.compose(b.p, b.q, S3.setScalar(b.on ? b.s * clamp(b.life * 2, 0.001, 1) : 1e-5)));
    });
    stones.visible = any;
    stones.instanceMatrix.needsUpdate = true;
  }

  // rags of cloud that drift along the walls
  let nextRag = 0;
  function rag(age = 0) {
    const { fx } = G, R = fx.R, side = R() < 0.5 ? -1 : 1, z = -180 - R() * 1100, h = SEA + 70 + R() * 130;
    let x = side * 60;
    while (Math.abs(x) < 520 && solid(x, z) < h - 12) x += side * 14;
    fx.blow(x - side * (26 + R() * 30), h, z, 3 + R() * 3, 0.7, 0, 30 + R() * 34, 1.6, 15 + R() * 8, [0.20, 0.24, 0.27], { heat: -1, alpha: 0.17, drag: 0.02 });
  }

  // ================================================================ what the game sees of the place
  storm.thunder = (near, from, power) => {
    const d = Math.hypot(from.x, from.z) / 340;
    G.play(near ? 'fjord-thunder' : 'fjord-rumble', { volume: (near ? 0.9 : 0.5) * power, rate: 0.92 + storm.S.t % 0.1 + 0.08 * Math.sin(from.x), delay: Math.min(near ? 1.6 : 2.6, d * 0.35), pan: clamp(from.x / 1500, -0.7, 0.7) });
  };
  const place = {
    id: 'fjord', heat: 0, own, SEA, swell, sea, storm, shore, tower: towerAt, ledges: land.js.ledges || [[262, 420, -700], [-240, 420, -560]], /** loops that belong to the place: rain and swell in one, and its own music as soon as that file is there */ sounds: () => ({ 'fjord-storm': [(0.34 + 0.16 * storm.wet) * (1 - 0.7 * place.dawn) * (G.S.sc > 0.5 && G.S.cam === 'eye' ? 0.75 : 1), 1], ...(G.ctx.sound.info?.['music-fjord'] ? { 'music-fjord': [0.42], music: [0] } : {}) }), /** the stone at arm's length under the rifle, yes or no */ slab(yes) {
      if (ledge) ledge.visible = yes;
    }, /** a mesh of the same rock, for a mission that needs a piece of it finer. scope: who owns it */ rock(scope, geo) {
      const m = scope.add(new THREE.Mesh(geo, scope.twin(rockMat, { uQ: { value: geo.userData.q } })), 0.05);
      m.visible = false;
      return m;
    }, /** light in the tower, yes or no */ lighthouse(yes) {
      house.on = yes;
      if (!yes) storm.beam.on = false;
    }, solid, ground, wet, crowd, plantMat, ledgeMat, slate, mirrorLevel: SEA, /** 0 clear .. 1 a squall that hides everything beyond a few hundred metres */ mist: 0, /** 0 storm .. 1 the cloud tears open */ dawn: 0, get light() {
      return light;
    }, setLight() {
      core.setLight(light);
      storm.setLight(light);
      storm.metalSky();
    }, stone, /** fills the air with them at once, at the beginning */ rags(n) {
      for (const b of flying) b.on = false;
      for (let i = 0; i < n; i++) rag();
    }, /** a bullet or a stone meets the water, or the rock */ splash(p, k = 1) {
      const { fx } = G, R = fx.R;
      if (solid(p.x, p.z) > SEA + swell.at(p.x, p.z) - 1) {
        for (let i = 0; i < 6 * k; i++) fx.blow(p.x, p.y, p.z, (R() - 0.5) * 7, 2 + R() * 5, (R() - 0.5) * 7, 1.6 * k, 3.4, 2.2, [0.10, 0.11, 0.12], { heat: -0.8, drag: 1.2, alpha: 0.8 });
        for (let i = 0; i < 14 * k; i++) fx.spark(p.x, p.y + 0.5, p.z, (R() - 0.5) * 18, 5 + R() * 13, (R() - 0.5) * 18, 0.4 + R() * 0.6, 0.05);
        for (let i = 0; i < 5; i++) stone(p.x, p.y + 1, p.z, (R() - 0.5) * 9, 6 + R() * 9, 4 + R() * 6, 0.3 + R() * 0.5, 6);
        return;
      }
      p.y = SEA + swell.at(p.x, p.z);
      const n = Math.ceil(5 * k * tier.many);
      for (let i = 0; i < n; i++) fx.blow(p.x + (R() - 0.5) * 1.5 * k, p.y, p.z + (R() - 0.5) * 1.5 * k, (R() - 0.5) * 3 * k, (9 + R() * 11) * Math.sqrt(k), (R() - 0.5) * 3 * k, 0.9 * k, 2.6 * k, 1.5 + R() * 0.7, SPRAY, { fall: 11, drag: 0.4, alpha: 0.9, heat: -0.5 });
      for (let i = 0; i < 26 * k; i++) {
        const a = R() * TAU, s = (2 + R() * 7) * Math.sqrt(k);
        fx.spark(p.x, p.y + 0.3, p.z, Math.cos(a) * s, (9 + R() * 14) * Math.sqrt(k), Math.sin(a) * s, 0.9 + R() * 1.1, 0.07 + 0.05 * k, 2);
      }
    }, step(w, time, wind) {
      swell.t = time;
      storm.step(G.dt || w, w, wind);
      towerStep(w);
      surfStep(w);
      stonesStep(w);
      if ((nextRag -= w) < 0) {
        nextRag = 1.2;
        rag();
      }
      life.step(w, wind);
    }, sky(inverse) {
      storm.sky(inverse);
      sea.aim(inverse);
    }, wantsMirror: () => tier.mirror > 0 && !place.dry && cam.position.y < SEA + 190, /** once a frame, after the camera is known: what is in the picture */ look(glass, frame) {
      uDetail.value = tier.detail;
      storm.uRain.value.x = clamp(Math.tan(30 * RAD) / Math.tan(cam.fov * RAD / 2), 0.6, 22);
      // a squall: the rain itself hides what is far away
      const m = place.mist * place.mist;
      U.uAir.value.set(light.air[0] + 0.0070 * m, light.air[1] + 0.003 * m, light.air[2], light.air[3] * (1 - 0.7 * m));
      storm.open = place.dawn;
      storm.mist = sstep(0.25, 0.95, place.mist);
      storm.light();
      storm.mirrorSky();
      if (!G.again) sea.flush();      // it hands over the lights on the water and starts a new list
      for (const m of [tower, lantern]) {
        const o = m.userData, there = m === tower || !house.gone;
        m.visible = there && core.seen(o.pos, 24, glass);
        m.geometry = o.pos.distanceTo(cam.position) * U.uPix.value * core.view.DPR < 0.10 * tier.near ? o.near : o.far;
        o.caster.visible = there;
        o.heat = house.on ? 1.8 : 0.08;
      }
      if (house.on) {
        const k = 1 + 5 * sstep(0.93, 0.999, V3.subVectors(cam.position, storm.beam.p).normalize().dot(storm.beam.d));   // it looks at you for a moment
        G.fx.lamp(storm.beam.p, 5 + k * 1.6, 2.4 * k, 1.9 * k, 1.1 * k, 4);
      }
      fine?.rays.fromArray(tier.rays).multiplyScalar(tier.near > 1 ? 0.75 : 0.5).round();      // the way into the stone is what costs most here
      const close = !!fine?.look(glass);
      for (const m of rocks) {
        const b = m.geometry.boundingSphere;
        m.visible = !close && core.shown(m.geometry, glass);
        m.renderOrder = 0.1 + Math.max(0, b.center.distanceTo(cam.position) - b.radius) * 1e-4;
      }
      if (frame % 7 === 1 || glass !== place.lastGlass) replant(glass);
      place.lastGlass = glass;
      life.look(glass, frame);
    }, dispose() {
      for (const k of ['fjord-storm', 'fjord-skim', 'fjord-giant', 'music-fjord', 'music']) G.stopLoop(k, 0.6);   // the common music starts again by itself
      if (ledge) Object.assign(ledge, { material: ledgeWas, visible: true });
      if (motes) motes.material.visible = true;
      if (ink) ink.value = 0.045;
      G.fx.lane.deep = undefined;
      shadow.area = area;
      storm.restore();
      life.dispose();
      own.dispose();
    },
  };
  const life = place.life = createLife(G, place, fjordLife(swell));
  return place;
}
