// The sky needles: blades of stone in a sea of clouds, lit from below by a sun that is only just rising. Used by missions c11 and c12.
// Files (made in dev/canyon-sniper/needles): needles/land.bin (land.sh), needles/sea.pic.bin (sea.py, pics.py), needles/props.bin (make_props.py). Parts: needles-sea.js (the clouds), needles-kit.js (what falls into them).
// Units are metres. The rifle lies at (0, 452, 0) and looks along -z, the clouds lie around y = SEA (300). There is no ground: what falls is gone.
import * as THREE from 'three';
import { NOISE, TAU, YUP, clamp, f1, lin, rng, sstep } from './core.js';
import { SEA, createCloudSea } from './needles-sea.js';
import { createValley } from './needles-valley.js';
import { fineRocks } from './fine.js';
import { glassNeedle } from './needles-glass.js';
import { cliffPicture, stonesPicture } from './ravine-glass.js';
import { createLife } from './life.js';
import { needlesLife } from './life-needles.js';
import { createVillage } from './needles-village.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SUN = V(0.182, 0.066, -0.981).normalize();   // the same in land_bake.py: the light of the needles is baked for it
export const LIGHTS = {
  // the sun lies on the rim of the clouds and shines through them: gold and rose from below, lilac from above
  dawn: {
    // near things dark and blue, each row behind them paler and more golden; the second number is mist that lies on the clouds, so that every needle melts away at its foot
    sun: SUN, air: [0.00022, 0.22, 55, 0.10], cloud: [0, 0.5], shaft: V(0.40, 0.21, 0.10), exposure: 0.72, cool: V(0.95, 0.97, 1.07), warm: V(1.05, 1.0, 0.95), sat: 1.12, disc: 0.010, size: 1,
    colours: {
      uSunCol: V(7.4, 3.3, 1.38), uAmbSky: V(0.145, 0.24, 0.54), uBounce: V(2.3, 0.90, 0.40), uAmbLow: V(0.62, 0.30, 0.27), uZenith: V(0.032, 0.115, 0.35), uMidSky: V(0.25, 0.365, 0.63), uHorizon: V(1.45, 0.77, 0.40),
      uHazeNear: V(0.125, 0.215, 0.46), uHazeFar: V(1.10, 0.66, 0.44), uGlow: V(0.95, 0.40, 0.13)
    },
    sea: { uTop: V(0.18, 0.265, 0.61), uDeep: V(0.72, 0.29, 0.24), uGold: V(2.70, 1.38, 0.64), uThin: V(1.5, 0.66, 0.26) },
  },
  // a quarter of an hour later the disc stands free: more gold, a clear blue above
  sunrise: {
    sun: SUN, air: [0.00013, 0.16, 55, 0.20], cloud: [0, 0.5], shaft: V(0.42, 0.29, 0.17), exposure: 0.72, cool: V(0.95, 0.98, 1.06), warm: V(1.05, 1.0, 0.95), sat: 1.10, disc: 0.052, size: 1.25,
    colours: {
      uSunCol: V(7.4, 4.3, 2.2), uAmbSky: V(0.40, 0.46, 0.78), uBounce: V(1.75, 1.05, 0.70), uAmbLow: V(0.66, 0.40, 0.32), uZenith: V(0.10, 0.24, 0.62), uMidSky: V(0.46, 0.52, 0.86), uHorizon: V(1.32, 0.84, 0.56),
      uHazeNear: V(0.42, 0.36, 0.52), uHazeFar: V(1.02, 0.68, 0.52), uGlow: V(1.10, 0.55, 0.19)
    },
    sea: { uTop: V(0.31, 0.30, 0.60), uDeep: V(0.80, 0.33, 0.24), uGold: V(2.30, 1.24, 0.62), uThin: V(1.7, 0.80, 0.30) },
  },
};
/** stone at arm's length: dark to light, the last two are what grows on it */
const LEDGE = { colours: [[0.10, 0.085, 0.12], [0.17, 0.145, 0.185], [0.26, 0.22, 0.26], [0.36, 0.30, 0.33], [0.40, 0.25, 0.07], [0.52, 0.36, 0.12]], cover: 0.35, lichen: 0.5, wet: 0.15 };

export function createNeedles(core, metals, { land, props, sea: seaImg, village: houses, gear }, G) {
  const { U, cam, tier, shadow, quad } = core, own = core.scope(), { keep, shader, once } = own, V3 = V(0, 0, 0), S3 = V(0, 0, 0), Q1 = new THREE.Quaternion(), J = land.js, GEO = land.geo;
  own.pack(land);
  if (props) own.pack(props);
  G.ctx.sound.need?.('needles');
  let light = LIGHTS.dawn;
  const area = shadow.area;
  shadow.area = { at: V(20, SEA + 60, -720), half: 760, depth: 3200 };
  const sea = createCloudSea(G, own, seaImg, SUN);

  // ================================================================ heights: the tops of the needles, and nothing between them
  const GR = land.data.ground, [gnx, gnz] = GR.shape, gone = new Set();   // gone: needles that have fallen
  const ground = (x, z) => {
    const u = (x - GR.org[0]) / GR.cell, v = (z - GR.org[1]) / GR.cell;
    if (u < 0 || v < 0 || u > gnx - 1.01 || v > gnz - 1.01) return SEA - 160;
    for (const n of gone) { const q = J.needles[n]; if (Math.hypot(x - q[0], z - q[1]) < q[2] * 1.7 + 8) return SEA - 160; }
    const i = u | 0, j = v | 0, f = u - i, g = v - j, q = (a, b) => GR.a[a * gnz + b];
    return ((q(i, j) * (1 - g) + q(i, j + 1) * g) * (1 - f) + (q(i + 1, j) * (1 - g) + q(i + 1, j + 1) * g) * f) * GR.unit + GR.base;
  };

  // ================================================================ sky
  // for polished metal: light, light of the sky, thin high cloud, cover. Only streaks: the heaps of this place lie below
  const skyTex = once(1024, 256, NOISE + /* glsl */`
    void main() {
      vec2 p = vUv * vec2(4., 1.); float s = fb(vec2(p.x * .5 + p.y * .9, p.y * 3.2) * .5, 8.), t = fb(vec2(p.x * .9 - p.y * .4, p.y * 5.) * .5 + .3, 16.), c = smoothstep(.46, .78, s * .65 + t * .35) * smoothstep(.02, .25, vUv.y);
      o = vec4(.5 + .5 * s, .6, c, 0.);
    }
  `, {}, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  U.uSky.value = skyTex;
  const uSkyInv = { value: new THREE.Matrix4() }, uDisc = { value: new THREE.Vector4(SUN.x, 0.01, SUN.z, 1) }, uHide = { value: 0 }, uDim = { value: 1 }, uOmen = { value: 0 };
  const skyMat = shader({
    depthWrite: false, depthTest: true, uniforms: { uSkyInv, uDisc, uHide, uDim, uOmen }, vertexShader: 'uniform mat4 uSkyInv; out vec3 vD; void main() { vec4 w = uSkyInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, .99999, 1.); }', fragmentShader: NOISE + /* glsl */`
    uniform sampler2D uSky; uniform vec4 uDisc; uniform float uHide, uDim, uOmen; in vec3 vD;
    // mountains that stand out of the clouds, very far away: only their outline
    float peaks(float az, float s, float k) { return (textureLod(uNoise, vec2(az * s, k), 0.).r - .47) * .10 + (textureLod(uNoise, vec2(az * s * 4.3, k + .3), 0.).r - .5) * .028 + (textureLod(uNoise, vec2(az * s * 17., k + .6), 0.).r - .5) * .007; }
    void main() {
      vec3 d = normalize(vD); float el = asin(clamp(d.y, -1., 1.)), az = atan(d.x, -d.z); vec3 col = skyGrad(vec3(d.x, max(d.y, 0.), d.z)), s = normalize(uDisc.xyz); float c = dot(d, s), g = toSun(d);
      // streaks of ice, lit from below: rose where they are thick, gold near the sun
      vec2 q = vec2(az * 1.9 + uTime * .0006, el * 5.2); float n = texture(uNoise, vec2(q.x * .21 + q.y * .16, q.y * .52)).r * .6 + texture(uNoise, vec2(q.x * .83 - q.y * .2, q.y * 1.4 + .3)).r * .4, wisp = smoothstep(.50, .80, n + .16 * smoothstep(.10, .34, el) - .10) * smoothstep(.03, .16, el) * smoothstep(1.15, .5, el);
      col = mix(col, mix(vec3(.95, .50, .62), vec3(2.2, 1.12, .62), g * g * g) * mix(vec3(.9, .7, 1.), vec3(1.), uDim) * uDim, wisp * .55);
      // the disc, softly cut by the haze of the horizon, and its light in the air
      float r = acos(clamp(c, -1., 1.)) * 57.296, a = 1. - uHide; col += uGlow * (.70 * exp(-r * .13) + 1.5 * exp(-r * .55)) * a; col += vec3(34., 20., 9.5) * smoothstep(1.18 * uDisc.w, .98 * uDisc.w, r) * smoothstep(-.012, .012, el + .002) * a;
      float m1 = peaks(az + 3., .16, .13) + .010, m2 = peaks(az + 7., .27, .71) - .004;
      vec3 far = mix(uHazeFar, uHorizon, .55) + uGlow * g * g * .5; col = mix(col, far * vec3(.80, .78, .94), smoothstep(.0012, -.0012, el - m1) * .82); col = mix(col, far * vec3(.62, .57, .78), smoothstep(.0012, -.0012, el - m2) * .86);
      if (uOmen > 0.) {   // after c11: very far away hangs something that was not there before. A town on rings, a spike below, and small lights
        vec2 q = vec2((az + .012) / .078, (el - .054) / .078); float y = q.y, w = y > 0. ? .31 * (1. - floor(y * 5.6) / 5.6) * step(y, .98) : .34 * pow(max(1. + y / 1.25, 0.), .8) * step(-1.25, y), e = fwidth(q.x) * 1.2;
        float s_ = smoothstep(w + e, w - e, abs(q.x)) * step(.01, w), hoop = smoothstep(.20, .13, abs(length(vec2(q.x, q.y * 6.5)) - 1.)) * step(abs(q.x), 1.10); s_ = max(s_, hoop);
        vec2 k = floor(q * vec2(17., 13.)); float lamps = step(.80, fract(sin(dot(k, vec2(12.9, 78.2))) * 43758.5)) * smoothstep(.5, .2, length(fract(q * vec2(17., 13.)) - .5));
        col = mix(col, far * vec3(.42, .36, .58), s_ * uOmen * .88); col += vec3(1.5, .75, .25) * lamps * s_ * uOmen;
      }
      col = mix(col, far, smoothstep(.022, -.004, el) * .9);
      o = vec4(max(col, 0.), 1.);
    }
  `
  });
  const skyMesh = own.add(new THREE.Mesh(quad.geometry, skyMat), 6);

  // ================================================================ stone: split along its length, lilac, with ochre lichen; every overhang glows
  const uDetail = { value: 1 };
  const rockMat = shader({
    uniforms: { uQ: { value: new THREE.Vector4() }, uDetail }, vertexShader: `
    uniform vec4 uQ; in vec4 aN, aC; out vec3 vP, vL; out vec4 vN, vC;
    void main() {
      vec4 p = vec4(position * uQ.w + uQ.xyz, 1.); vL = p.xyz; vN = aN; vC = aC;
#ifdef USE_INSTANCING
      p = instanceMatrix * p; vN.xyz = normalize(mat3(instanceMatrix) * aN.xyz); vL.xz += instanceMatrix[3].xz;
#endif
      p = modelMatrix * p; vN.xyz = mat3(modelMatrix) * vN.xyz; vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p;
    }`, fragmentShader: /* glsl */`
    uniform float uDetail; in vec3 vP, vL; in vec4 vN, vC;
    void main() {
      vec3 G = normalize(vN.xyz), V = uCam - vP; float D = length(V), px = D * uPix; V /= D; vec3 A = abs(G); A *= A; A /= A.x + A.y + A.z;
      float w2 = 1. - smoothstep(.05, .30, px), w3 = (1. - smoothstep(.008, .05, px)) * uDetail, side = A.x + A.z + 1e-3;
      // tall broken blocks at three sizes: joints that run up and down, crossed by short breaks. Each size fades before it would flicker
      vec2 ux = vec2(vL.z + vL.x * .3 + vL.y * .21, vL.y - vL.z * .17), uz = vec2(vL.x - vL.z * .3 + 31. - vL.y * .19, vL.y + vL.x * .16);   // askew, or the grid of the noise shows
      const vec2 K1 = vec2(1. / 88., 1. / 260.), K2 = vec2(1. / 27., 1. / 74.), K3 = vec2(1. / 7.1, 1. / 15.);
      vec4 a1 = (texture(uNoise, ux * K1) * A.x + texture(uNoise, uz * K1) * A.z) / side, a2 = (texture(uNoise, ux * K2 + .3) * A.x + texture(uNoise, uz * K2 + .3) * A.z) / side, a3 = vec4(.5, 1., .5, .5);
      if (w3 > .01) a3 = (texture(uNoise, ux * K3 + .7) * A.x + texture(uNoise, uz * K3 + .7) * A.z) / side;
      float top = smoothstep(.55, .82, A.y);   // tops and shelves: there the pattern lies flat, or it would run in long streaks
      if (top > 0.) { vec2 f = vL.xz; a1 = mix(a1, texture(uNoise, f / 71.), top); a2 = mix(a2, texture(uNoise, f.yx / 23. + .3), top); if (w3 > .01) a3 = mix(a3, texture(uNoise, f / 6.3 + .7), top); }
      vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5); vec2 s = (a1.ba - .5) * vec2(.7, .5) + (a2.ba - .5) * vec2(1.0, .7) * w2 + (a3.ba - .5) * vec2(.9, .8) * w3;
      vec3 n = normalize(G - (tx * s.x * (A.x > A.z ? sign(G.x) : sign(G.z)) + vec3(0., 1., 0.) * s.y) * (1. - A.y * .6));
      float split = mix(1., smoothstep(.0, .16, a1.g), .60) * mix(1., smoothstep(.0, .15, a2.g), .62 * w2) * mix(1., smoothstep(.0, .2, a3.g), .45 * w3), cav = vC.b;
      vec4 big = texture(uNoise, vL.xz / 190. + vL.y / 330.), mid = texture(uNoise, vec2(vL.x + vL.z + vL.y * .3, vL.y * .8 - vL.x * .3) / 47.), sm = texture(uNoise, vec2(vL.x - vL.z + vL.y * .4, vL.y - vL.x * .35) / 11.);
      float tone = big.r * .35 + mid.r * .40 + sm.r * .25;
      vec3 alb = mix(vec3(.158, .140, .180), vec3(.315, .280, .325), smoothstep(.30, .72, tone)); alb = mix(alb, vec3(.42, .320, .325), smoothstep(.50, .68, mid.r * .6 + big.g * .15 + sm.r * .3) * .50);   // rose where a block broke off lately
      alb *= 1. - .42 * smoothstep(.54, .74, texture(uNoise, vec2((vL.x * .8 + vL.z + vL.y * .08) / 37., vL.y / 230.)).r) * (1. - A.y);   // dark runs of old water
      float up = smoothstep(.40, .74, G.y + (mid.g - .5) * .22), lich = smoothstep(.50, .66, texture(uNoise, vL.xz / 9. + vL.y / 12.).r * .6 + mid.r * .4) * (.30 + .70 * smoothstep(-.1, .4, G.y));
      alb = mix(alb, vec3(.42, .26, .065), lich * .42 * (1. - vC.a)); alb = mix(alb, mix(vec3(.075, .078, .034), vec3(.27, .185, .050), sm.r), up * .82 * (1. - vC.a)); alb = mix(alb, vec3(.44, .36, .37), vC.a * .75);
      alb *= mix(.40, 1.06, split) * mix(vec3(.46, .42, .58), vec3(1.), smoothstep(.15, .52, cav));
      float nl = max(dot(n, uSun), 0.), sh = nl > 0. ? sunAt(vP + vec3(0., top * 1.5, 0.), G, vN.w) : 0.;   // the sun is so low that a flat top would shade itself in stripes
      nl *= smoothstep(-.02, .16, dot(G, uSun));
      // light: lilac from above; from below the clouds themselves, stronger the nearer they are
      float h = max(vP.y - ${f1(SEA)}, 0.), below = exp(-h / 210.), lift = clamp(.62 - .72 * n.y, 0., 1.4);
      vec3 toS = normalize(vec3(uSun.x, 0., uSun.z)); float gate = .55 + .65 * max(dot(n, toS), 0.);
      vec3 c = alb * (uSunCol * nl * sh + uAmbSky * vC.r * (.52 + .48 * n.y) * 1.55 + (uBounce * (.35 + .75 * below) * lift * gate + uAmbLow * .35 * below) * (.18 + .82 * vC.g) + bang(vP, n));
      c += uSunCol * pow(1. - max(dot(n, V), 0.), 4.) * sh * max(dot(-V, uSun), 0.) * .05;
      o = vec4(haze(c, vP), 1.);
    }
  `
  });
  const mesh = (g, home) => {
    const m = new THREE.Mesh(g, rockMat);
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    m.frustumCulled = false;
    m.onBeforeRender = () => {
      rockMat.uniforms.uQ.value.copy(m.geometry.userData.q);
      rockMat.uniformsNeedUpdate = true;
    };
    (home || own.group).add(m);
    return m;
  };
  const stones = {}, casters = {};
  for (const n of J.names) if (n[0] !== 'f') {
    const m = stones[n] = mesh(GEO[n]);
    m.userData = { near: GEO[n], far: GEO[n + '_far'] || GEO[n], pos: GEO[n].boundingSphere.center, r: GEO[n].boundingSphere.radius };
    casters[n] = own.shadowOf(shadow.caster(GEO[n + '_far'] || GEO[n]), 'still');
  }
  // through the glass: the same needles, cut finely, with columns that stand out (needles-glass.js). A weak machine keeps the simple ones
  let fine = null;
  if (tier.rays[1] > 3) {
    const cliff = once(1024, 1024, cliffPicture(1024), {}, { anisotropy: 4 }), uRays = { value: new THREE.Vector2(...tier.rays) },
      mat = shader(glassNeedle({ uQ: { value: new THREE.Vector4() }, uCliff: { value: cliff }, uStones: { value: once(1024, 1024, stonesPicture, { t: { value: cliff } }, { format: THREE.RedFormat }) }, uRays }, SEA, 1024));
    fine = fineRocks(core, own, Object.keys(stones).map((n) => [[GEO[n]], mat, { cell: 70, cuts: tier.near > 1 ? 6 : 4 }, n]));
    fine.rays = uRays.value;
    fine.uniforms = mat.uniforms;
  }
  // the pieces of those that can fall. They are shown instead of the whole one from the moment it breaks: move(i, p, q) turns piece i about its middle
  const PIECES = {};
  for (const [k, info] of Object.entries(J.pieces)) {
    const [n, i] = k.split('_p'), m = mesh(GEO[k]);
    m.visible = false;
    (PIECES[n] ||= [])[+i] = { mesh: m, c: V(...info.c), h: V(...info.h), p: V(...info.c), q: new THREE.Quaternion(), v: V(0, 0, 0), w: V(0, 0, 0), wet: false };
  }
  const M1 = new THREE.Matrix4(), ONE = V(1, 1, 1);
  const lay = (o) => {
    o.mesh.matrix.compose(o.p, o.q, ONE).multiply(M1.makeTranslation(-o.c.x, -o.c.y, -o.c.z));
    o.mesh.matrixWorld.copy(o.mesh.matrix);
  };

  // far away: three shapes, many times, down to where the haze takes them
  const crowd = (g, mat, list) => {
    const m = new THREE.InstancedMesh(g, mat, list.length);
    keep(m);
    m.frustumCulled = false;
    list.forEach((e, i) => m.setMatrixAt(i, e));
    m.onBeforeRender = () => {
      mat.uniforms.uQ.value.copy(g.userData.q);
      mat.uniformsNeedUpdate = true;
    };
    own.group.add(m);
    return m;
  };
  {
    const r = rng(23), lists = [[], [], []];
    for (let i = 0; i < 74; i++) {
      const az = (r() - 0.5) * 2.1, d = 1900 + 7600 * r() ** 1.4, x = Math.sin(az) * d, z = -Math.cos(az) * d, s = 0.75 + r() * 0.9 + d / 9000;
      if (Math.abs(az - 0.183) < 0.05 + 70 / d && d < 6000) continue;   // the sun keeps its door open
      lists[i % 3].push(new THREE.Matrix4().compose(V(x, SEA * (1 - s) - 26 * r(), z), new THREE.Quaternion().setFromAxisAngle(YUP, r() * TAU), V(s, s, s)));
    }
    const far = ['f1', 'f2', 'f3'].map((n, i) => crowd(GEO[n], rockMat, lists[i]));
    // the same ones as the scope shows them
    if (fine) { const m = shader(glassNeedle({ ...fine.uniforms, uQ: { value: new THREE.Vector4() } }, SEA, 1024, true)); fine.far = [far, ['f1', 'f2', 'f3'].map((n, i) => { const c = crowd(GEO[n], m, lists[i]); c.renderOrder = 0.95; return c; })]; }      // last: most of them stand behind the near ones
  }

  // ledges the rifle can see (land_bake.py finds them): a bell hangs four metres over one
  const ledge = (n, lo, hi, i = 0) => { const l = J.ledges.filter((q) => q[0] === n && q[2] > lo && q[2] < hi), q = l[i % Math.max(1, l.length)] || [n, J.needles[n][0], J.needles[n][3] + 1, J.needles[n][1]]; return [q[1], q[2] + 3.9, q[3]]; };
  const eye = (n) => [J.needles[n][0], J.eyes?.[n] ? J.eyes[n][0] + J.eyes[n][1] * 1.28 : J.needles[n][3] - 50, J.needles[n][1]];   // one hangs in the eye of a needle
  const bells = { c11: [eye('n2'), ledge('s2', 370, 500), ledge('s5', 340, 470)], c12: [eye('s3'), ledge('s1', 340, 460), ledge('s2', 470, 560)] };
  /** no tree in front of a bell, or right beside it */
  const clear = (x, y, z) => [...bells.c11, ...bells.c12].every((b) => {
    const d = Math.hypot(b[0], b[1] - 452, b[2]), k = clamp((x * b[0] + (y + 4 - 452) * (b[1] - 452) + z * b[2]) / (d * d), 0, 1.03);
    return Math.hypot(x - b[0] * k, y + 4 - 452 - (b[1] - 452) * k, z - b[2] * k) > (k > 0.8 ? 10 : 6);
  });

  // ================================================================ larches in autumn gold, wherever a blade leaves room for roots
  const trees = [];
  if (props) {
    const leaf = {
      side: THREE.DoubleSide, uniforms: { uQ: { value: new THREE.Vector4() } }, vertexShader: `
      uniform vec4 uQ; in vec4 aN, aC; out vec3 vP, vN; out vec4 vC;
      void main() {
        vec3 p = position * uQ.w + uQ.xyz; vec4 w = instanceMatrix * vec4(p, 1.); float t = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.23))) * 43758.5), g = p.y * p.y * .006;
        w.x += (sin(uTime * 1.2 + t * 40.) * .5 + sin(uTime * 2.3 + t * 17.) * .25 + .3) * g; vP = w.xyz; vN = mat3(instanceMatrix) * aN.xyz; vC = vec4(aC.rgb, t); gl_Position = projectionMatrix * viewMatrix * w;
      }`, fragmentShader: /* glsl */`
      in vec3 vP, vN; in vec4 vC;
      void main() {
        vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float ao = vC.r, wood = step(.87, vC.g), px = distance(uCam, vP) * uPix;
#ifdef GLASS
        // through the glass: tufts of needles, not paper
        vec4 t1 = texture(uNoise, vec2(vP.x + vP.z * .6, vP.y * 1.5 + vP.x * .2) / 1.05); float lace = t1.r * .55 + t1.b * .45, near = smoothstep(.12, .05, px);
        if (wood < .5 && lace < .45 * near) discard;
        N = normalize(N + (t1.bra - .5) * 2.2 * near); ao *= mix(1., .55 + 1.0 * smoothstep(.42, .66, lace), near);
#endif
        vec3 alb = mix(mix(vec3(.165, .064, .028), vec3(.330, .158, .050), vC.b * .6 + vC.a * .4), vec3(.075, .055, .058), wood);   // amber: the sun of this place adds all the gold
        float nl = dot(N, uSun), sh = sunAt(vP, N, 1.), through = (1. - wood) * pow(max(dot(-V, uSun), 0.), 3.);   // needles let the light through
        vec3 c = alb * ao * mix(.62, 1., ao) * (uSunCol * sh * (max(nl, 0.) * .60 + .08 + through * .50) + uAmbSky * (.75 + .5 * N.y) * 1.5 + uBounce * (.55 - .4 * N.y) * .8 + bang(vP, N));
        o = vec4(haze(c, vP), 1.);
      }
    `
    }, plantMat = shader(leaf), tuftMat = shader({ ...leaf, defines: { GLASS: 1 } });
    const a = land.data.sites.a, r = rng(9), kinds = ['larch1', 'larch2'];
    for (let i = 0; i < a.length; i += 5) {
      const s = a[i + 3] / 1000, x = a[i] / 8, y = a[i + 1] / 8, z = a[i + 2] / 8;
      if (!clear(x, y, z)) continue;
      trees.push({ x, y, z, s, k: (i / 5) & 1, n: J.names[a[i + 4]], e: new Float32Array(new THREE.Matrix4().compose(V3.set(x, y - 0.3, z), Q1.setFromAxisAngle(YUP, r() * TAU), S3.set(s * (0.85 + r() * 0.3), s * (0.85 + r() * 0.4), s * (0.85 + r() * 0.3))).elements) });
    }
    const set = (g, cap, mat = plantMat) => { const m = crowd(g, mat, Array.from({ length: cap }, () => new THREE.Matrix4())); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
    const nearM = kinds.map((k) => set(props.geo[k], 40)), farM = kinds.map((k) => set(props.geo[k + '_far'], 400)), tuftM = kinds.map((k) => set(props.geo[k], 24, tuftMat));   // tufts: only through the glass
    /** today's bullet: no tree on the way to its target, or right beside it */
    trees.glade = (plan) => {
      const E = [0, 452.4, 0], d = plan ? [plan.x, plan.y + (plan.on === 'land' ? 9 : 0) - E[1], plan.z] : null, D2 = plan ? d[0] ** 2 + d[1] ** 2 + d[2] ** 2 : 1;
      for (const t of trees) {
        const y = t.y + 5 * t.s - E[1], f = plan ? clamp((t.x * d[0] + y * d[1] + t.z * d[2]) / D2, 0.03, 1) : 0;
        t.off = !!plan && (Math.hypot(t.x - d[0] * f, y - d[1] * f, t.z - d[2] * f) < 6 + 5 * t.s || Math.hypot(t.x - plan.x, t.z - plan.z) < 32);
      }
    };
    /** picks the trees of this view. glass: half angle of the scope */
    trees.pick = (glass) => {
      const n = [0, 0, 0, 0], C = cam.position, close = glass ? tuftM : nearM, most = glass ? 24 : 40, z = U.uPix.value * core.view.H * core.view.DPR / tier.trees;
      for (const t of trees) {
        const size = t.s * 9 / (Math.hypot(t.x - C.x, t.y - C.y, t.z - C.z) * z);
        if (size < 0.005 || t.off || gone.has(t.n) || !core.seen(t, 9 * t.s + 1, glass)) continue;
        const near = size > 0.05 && n[t.k] < most, w = near ? close[t.k] : farM[t.k], j = near ? t.k : 2 + t.k;
        if (n[j] < w.instanceMatrix.count) w.instanceMatrix.array.set(t.e, 16 * n[j]++);
      }
      [...close, ...farM].forEach((w, i) => { w.count = n[i]; w.visible = n[i] > 0; w.instanceMatrix.needsUpdate = true; });
      for (const w of glass ? nearM : tuftM) w.visible = false;
    };
  }

  // how much of each colour is left while something great stands before the sun: violet night, and gold only at its rim
  const NIGHT = { uSunCol: [0.05, 0.05, 0.06], uAmbSky: [0.26, 0.29, 0.42], uBounce: [0.20, 0.18, 0.34], uAmbLow: [0.26, 0.24, 0.42], uZenith: [0.20, 0.17, 0.24], uMidSky: [0.17, 0.14, 0.24], uHorizon: [0.38, 0.27, 0.40], uHazeNear: [0.22, 0.22, 0.34], uHazeFar: [0.24, 0.21, 0.38], uGlow: [0.95, 0.72, 0.55] };
  const place = {
    id: 'needles', clear, photoFloor: SEA + 16, heat: 0, own, SEA, sea, sun: SUN, ground, stones, pieces: PIECES, lay, gone, needles: J.needles, ledges: J.ledges, sites: land.data.sites.a, names: J.names, bells, ledge: LEDGE, evening: 'dawn', rockMat, mesh, /** 0..1: something great stands before the sun */ shade: 0, get light() { return light; },
    setLight(name) {
      light = LIGHTS[name] || LIGHTS.dawn;
      core.setLight(light);
      place.dark = 0;
      uDim.value = 1;
      sea.colours(light);
      uDisc.value.set(SUN.x, light.disc, SUN.z, light.size);
      shadow.stale = true;
      trees.glade?.(G.level?.plan);
      village?.glade(G.level?.plan);
      place.again = true;
    },
    /** the day goes dark: k 0..1. Everything keeps its colour, but the sun is gone and the sky gives little */
    darken(k) {
      if (Math.abs(k - (place.dark || 0)) < 0.002) return;
      place.dark = k;
      for (const n in light.colours) U[n].value.copy(light.colours[n]).multiply(V3.set(...NIGHT[n]).addScalar(-1).multiplyScalar(k).addScalar(1));
      uDim.value = 1 - 0.86 * k;
      sea.colours(light, k);
    },
    /** what lies under the clouds: only drawn while there is a hole in them */
    valley: createValley(core, own, J.needles),
    /** shows the pieces of a needle instead of the whole one, or puts it back */
    broken(n, yes) {
      stones[n].userData.off = yes;
      casters[n].visible = !yes;
      if (yes) gone.add(n); else gone.delete(n);
      for (const o of PIECES[n] || []) {
        o.mesh.visible = yes;
        if (!yes) { o.p.copy(o.c); o.q.identity(); o.v.set(0, 0, 0); o.w.set(0, 0, 0); o.wet = false; }
        lay(o);
      }
      shadow.stale = true;
      place.again = true;
    },
    /** loops that belong to the place, and its own music as soon as that file is there. hush: 0..1, everything holds its breath */
    sounds: () => { const k = 1 - 0.8 * (place.hush || 0); return { 'needles-wind': [0.5 * k, 1], ...(G.ctx.sound.info?.['music-needles'] ? { 'music-needles': [0.42 * k], music: [0] } : {}) }; },
    /** a bullet goes into the clouds, or hits stone */
    splash(p, k = 1) {
      const { fx } = G, R = fx.R;
      if (p.y > sea.at(p.x, p.z) + 8 && ground(p.x, p.z) > SEA) {
        for (let i = 0; i < 6 * k; i++) fx.blow(p.x, p.y, p.z, (R() - 0.5) * 7, 1 + R() * 4, (R() - 0.5) * 7, 1.4 * k, 3.2, 2.2, [0.34, 0.27, 0.32], { heat: -0.8, drag: 1.2, alpha: 0.8 });
        for (let i = 0; i < 12 * k; i++) fx.spark(p.x, p.y + 0.5, p.z, (R() - 0.5) * 18, 5 + R() * 13, (R() - 0.5) * 18, 0.4 + R() * 0.6, 0.05);
        return;
      }
      for (let i = 0; i < 4 * k; i++) fx.blow(p.x + (R() - 0.5) * 3, SEA + 4, p.z + (R() - 0.5) * 3, (R() - 0.5) * 4, 5 + R() * 5, (R() - 0.5) * 4, 2.4 * k, 5, 2.2, [0.92, 0.72, 0.74], { heat: -0.9, drag: 1.1, alpha: 0.5 });
    },
    step(w, time, wind) { sea.step(w); life.step(w, wind); village?.step(w, wind, G.fx, G.S.cam === 'quiet' || G.S.cam === 'film'); },
    sky(inverse) {
      uSkyInv.value.copy(inverse);
      uOmen.value = place.omen || 0;
      sea.look(inverse);
    },
    look(glass, frame) {
      U.uAir.value.y = light.air[1] * (1 - clamp(sea.u.uHole.value.z / 160, 0, 1));      // where the clouds open their mist goes too: one sees the land
      uDetail.value = tier.detail;
      fine?.rays.fromArray(tier.rays).multiplyScalar(tier.near > 1 ? 0.75 : 0.5).round();      // the way into the stone is what costs most here
      const close = fine?.look(glass, (n) => stones[n].userData.off);
      fine?.far.forEach((l, i) => l.forEach((m) => { m.visible = !!close === !!i; }));
      for (const n in stones) {
        const m = stones[n], o = m.userData;
        m.visible = !close && !o.off && core.seen(o.pos, o.r, glass);
        m.geometry = o.r / (Math.max(o.pos.distanceTo(cam.position) - o.r, 1) * U.uPix.value * core.view.DPR) * tier.near < 260 ? o.far : o.near;
      }
      if (frame % 7 === 1 || glass !== place.lastGlass || place.again) { trees.pick?.(glass); village?.pick(glass); }
      village?.turn(glass);
      place.lastGlass = glass;
      place.again = false;
      life.look(glass, frame);
    },
    dispose() {
      for (const k of ['needles-wind', 'music-needles', 'music']) G.stopLoop(k, 0.6);
      sea.dispose();
      life.dispose();
      shadow.area = area;
      own.dispose();
    },
  };
  const village = place.village = houses && createVillage(core, metals, own, place, houses);
  const life = place.life = createLife(G, place, needlesLife(LIGHTS, J.needles));
  return place;
}
