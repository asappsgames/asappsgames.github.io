// What the player holds and lies on: the rifle, its bolt and brass, the silk ribbon that shows the wind, the ledge, the muzzle flash, and the trail and the glow of a bullet on its way.
// Files: gear.bin (dev/canyon-sniper/ledge.py, make_gear.py) and one for every other rifle, scope and muzzle in arms/ (arms.py, make_arms.py). Only looks live here; aiming and shooting are in gun.js.
import * as THREE from 'three';
import { YUP, damp, f1, sstep } from './core.js';
import { PREMUL } from './fx.js';

export const PIVOT = new THREE.Vector3(0, 452.32, 0);   // the swivel the rifle turns on
export const V_B = 880;   // speed of the bullet, metres a second

// ---------------------------------------------------------------- how the parts of the armoury look (gear.js says how they handle)
// steel: dark, light, roughness. engrave: 0 rising sun, 1 feathers, 2 brushed. kit: other colours for single materials (numbers as in dev/canyon-sniper/kit.py: 1 brass, 7 chrome, 9 copper).
// grip: cut chequering on the fore-end: z, half length, y. bolt: how far it turns and comes back; or way: 'drum' (a step for every shot), 'pump' (breathes while it fills), 'hammer' (falls, and is cocked again).
// brass: false = no empty case jumps out. flash: colour of the muzzle flash. voice: the sound after the shot, 'bolt' stands in while its file is not there
const LOOKS = {
  longhorn: { steel: [[0.085, 0.10, 0.135], [0.13, 0.115, 0.12], 0.27], engrave: 0, enamel: [0.02, 0.10, 0.11], leather: [0.085, 0.040, 0.020], grip: [-0.335, 0.105, -0.001], bolt: { turn: 1.05, back: 0.092 } },
  heron: { steel: [[0.24, 0.29, 0.34], [0.36, 0.40, 0.44], 0.20], engrave: 1, enamel: [0.020, 0.115, 0.235], leather: [0.20, 0.105, 0.050], grip: null, bolt: { turn: 0, back: 0.088 }, kit: { 1: ['#e6c28a', 1, 0.24] } },
  anvil: { steel: [[0.060, 0.058, 0.058], [0.105, 0.098, 0.092], 0.42], engrave: 2, enamel: [0.36, 0.045, 0.018], leather: [0.060, 0.034, 0.022], grip: null, bolt: { turn: 1.25, back: 0.100 }, kit: { 1: ['#b8782f', 1, 0.34], 9: ['#c4714a', 1, 0.34] } },
  whisper: { steel: [[0.028, 0.036, 0.040], [0.046, 0.056, 0.058], 0.46], engrave: 2, enamel: [0.030, 0.050, 0.055], leather: [0.105, 0.046, 0.024], grip: null, bolt: { turn: 0.80, back: 0.085 }, kit: { 1: ['#c9a06a', 1, 0.36] } },
  carousel: { steel: [[0.150, 0.145, 0.150], [0.24, 0.22, 0.21], 0.26], engrave: 0, enamel: [0.42, 0.030, 0.045], leather: [0.23, 0.045, 0.030], grip: null, bolt: { way: 'drum', turn: Math.PI / 4, back: 0 }, brass: false, voice: ['arm-drum', 0.6, 1, 0.05], kit: { 1: ['#eab558', 1, 0.20], 5: ['#ffb84a', 0, 0.4] } },
  spire: { steel: [[0.20, 0.215, 0.235], [0.30, 0.31, 0.33], 0.30], engrave: 2, enamel: [0.028, 0.060, 0.235], leather: [0.055, 0.045, 0.060], grip: null, bolt: { turn: 0.95, back: 0.130 }, voice: ['bolt', 0.55, 0.84, 0.50], kit: { 1: ['#c9a25c', 1, 0.28] } },
  firefly: { steel: [[0.105, 0.120, 0.105], [0.18, 0.20, 0.17], 0.26], engrave: 2, enamel: [0.020, 0.120, 0.070], leather: [0.165, 0.080, 0.032], grip: null, bolt: { way: 'pump', turn: 0, back: 0.036 }, brass: false, flash: [6.5, 14, 3.2], voice: ['arm-charge', 0.30, 1, 0.08], kit: { 1: ['#dba54c', 1, 0.17] } },
  lullaby: { steel: [[0.110, 0.062, 0.040], [0.175, 0.105, 0.068], 0.36], engrave: 1, enamel: [0.024, 0.030, 0.055], leather: [0.105, 0.046, 0.024], grip: null, bolt: { way: 'hammer', turn: -0.72, back: 0 }, brass: false, voice: ['arm-hammer', 0.6, 1, 0.62], kit: { 1: ['#d8a24e', 1, 0.30] } },
};
// style: 0 oiled wood, 1 lacquer with gold dust, 2 charred with embers. dark, light, worn edge, how much the figure of the wood shows
const STOCKS = {
  walnut: [0, [0.060, 0.020, 0.009], [0.200, 0.072, 0.024], [0.60, 0.36, 0.17], 1],
  ash: [0, [0.300, 0.190, 0.095], [0.520, 0.370, 0.205], [0.80, 0.66, 0.44], 0.72],
  cherry: [0, [0.125, 0.018, 0.008], [0.340, 0.070, 0.024], [0.66, 0.28, 0.13], 0.9],
  lagoon: [1, [0.002, 0.045, 0.055], [0.006, 0.120, 0.128], [0.10, 0.42, 0.42], 0.25],
  ebony: [0, [0.010, 0.008, 0.007], [0.040, 0.029, 0.023], [0.20, 0.15, 0.11], 0.9],
  ember: [2, [0.012, 0.010, 0.010], [0.034, 0.027, 0.024], [0.10, 0.08, 0.07], 0.6],
  // 3 mother-of-pearl, 4 jade, 5 porcelain, 6 copper with its green skin, 7 a night with stars: here the three colours mean what metal.js makes of them
  pearl: [3, [0.56, 0.53, 0.50], [0.95, 0.95, 0.95], [0.70, 0.66, 0.60], 0],
  jade: [4, [0.012, 0.105, 0.058], [0.085, 0.330, 0.180], [0.62, 0.78, 0.66], 0],
  china: [5, [0.58, 0.595, 0.58], [0.008, 0.030, 0.24], [0.66, 0.67, 0.65], 0],
  copper: [6, [0.62, 0.27, 0.14], [0.13, 0.42, 0.35], [0.80, 0.42, 0.24], 0],
  cosmos: [7, [0.003, 0.006, 0.030], [0.040, 0.012, 0.085], [0.12, 0.14, 0.26], 0],
};
// two colours from the knot to the end; then a pattern: 1 small stars, 2 stripes, 3 tiger, 4 autumn leaves, 5 comets
const SILK = {
  red: [[0.72, 0.055, 0.032], [0.72, 0.055, 0.032], 0], blue: [[0.030, 0.165, 0.64], [0.030, 0.165, 0.64], 0], gold: [[0.80, 0.44, 0.055], [0.86, 0.52, 0.09], 0], mint: [[0.075, 0.52, 0.32], [0.12, 0.62, 0.42], 0],
  violet: [[0.25, 0.085, 0.66], [0.32, 0.11, 0.72], 0], snow: [[0.80, 0.78, 0.72], [0.84, 0.82, 0.78], 0], night: [[0.006, 0.012, 0.060], [0.018, 0.030, 0.150], 1], dawn: [[0.90, 0.50, 0.08], [0.20, 0.08, 0.62], 0.02],
  candy: [[0.80, 0.045, 0.085], [0.86, 0.83, 0.78], 2], tiger: [[0.86, 0.30, 0.025], [0.90, 0.46, 0.07], 3], leaf: [[0.86, 0.56, 0.06], [0.40, 0.030, 0.022], 4], comet: [[0.010, 0.018, 0.105], [0.035, 0.020, 0.170], 5],
};
// light of the line a bullet draws: near the bullet, far behind; how much it shines by itself; sparks along it; what it is made of: 1 ink, 2 bubbles, 3 petals, 4 fire of a meteor
const TRAILS = {
  white: [[1, 1, 1], [1, 1, 1], 0, 0], gold: [[2.0, 1.15, 0.30], [1.3, 0.55, 0.10], 0.7, 0.25], sky: [[0.35, 0.95, 1.9], [0.15, 0.45, 1.5], 0.6, 0], rose: [[2.0, 0.50, 0.85], [1.3, 0.28, 0.65], 0.6, 0],
  spark: [[3.0, 1.05, 0.20], [1.6, 0.30, 0.05], 0.8, 1], aurora: [[0.25, 1.9, 0.95], [0.55, 0.35, 2.2], 0.7, 0.35],
  ink: [[0.010, 0.012, 0.030], [0.030, 0.030, 0.060], 0, 0, 1], bubble: [[0.75, 1.15, 1.5], [1.2, 0.8, 1.4], 0.5, 0, 2], petal: [[1.7, 0.72, 0.95], [1.5, 0.95, 1.05], 0.55, 0, 3], meteor: [[6.0, 3.6, 1.5], [2.7, 0.42, 0.05], 1, 1, 4],
};
// where something may dangle: from a ring on the left of the fore-end, where one sees it while playing
const HOOK = { longhorn: [-0.0275, -0.030, -0.300], heron: [-0.0240, -0.030, -0.325], anvil: [-0.0305, -0.052, -0.300], whisper: [-0.0290, -0.010, -0.316], carousel: [-0.0250, -0.045, -0.296], spire: [-0.0180, -0.006, -0.340], firefly: [-0.0180, -0.006, -0.246], lullaby: [-0.0245, -0.028, -0.315] };
const FACE = { key: [-0.55, 0.05], whale: [0.12, 0.12], moon: [0.5, 0.06], moth: [-0.55, 0.24] }, PLAIN = [0, 0];      // flat charms are turned halfway to the player, so they show their face in the hand and in the armoury; broad ones lean against the stock instead of cutting into it
const FIRST = { rifle: 'longhorn', scope: 'brass', muzzle: 'plain', stock: 'walnut', ribbon: 'red', trail: 'white', charm: 'none', mark: 'own' };

const EYEPIECE = 0.029, M1 = new THREE.Matrix4();

export function createRifle(core, metals, fx, gear, sounds) {
  const { base: own, shadow, quad } = core, { keep, shader } = own, { metal } = metals;
  const V4 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), R = fx.R;
  own.pack(gear);
  const rig = new THREE.Group(), foot = new THREE.Group();
  rig.position.copy(PIVOT);
  foot.position.copy(PIVOT);
  rig.rotation.order = 'YXZ';
  own.group.add(rig, foot);
  const hookAt = new THREE.Vector3(), swing = { a: 0, b: 0, va: 0, vb: 0, yaw: 0, face: 0, lean: 0, grow: 1, on: false };
  const v3s = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) });
  const rifleMat = metal(own, { FP: 1, RIFLE: 1 }, { uWipe: { value: new THREE.Vector2() }, uLook: v3s(7), uLookK: { value: new THREE.Vector4() }, uGrip: { value: new THREE.Vector4() }, uFill: { value: 1 }, uShow: { value: new THREE.Vector2(0, 1) }, uEtch: { value: null } });
  rifleMat.uniforms.uSand.value = 0.9;
  /** the look of a rifle with a stock of some wood, as uniforms */
  const looks = {}, lookOf = (rifle, stock) => looks[rifle + stock] ||= (() => {
    const L = LOOKS[rifle], W = STOCKS[stock], v = (a) => new THREE.Vector3(...a), g = L.grip;
    return { uKit: metals.kitWith(L.kit).value, uLook: [v(L.steel[0]), v(L.steel[1]), v(W[1]), v(W[2]), v(W[3]), v(L.enamel), v(L.leather)], uLookK: new THREE.Vector4(W[0], L.engrave, L.steel[2], W[4]), uGrip: g ? new THREE.Vector4(...g, 1) : new THREE.Vector4() };
  })();
  const LOOK0 = lookOf('longhorn', 'walnut');
  const hold = (name, parent, mat = rifleMat, casts = true) => {
    const m = new THREE.Mesh(gear.geo[name], mat);
    m.frustumCulled = false;
    m.renderOrder = -10;
    m.onBeforeRender = () => {
      mat.uniforms.uQ.value.copy(m.geometry.userData.q);
      if (mat.uniforms.uUs) mat.uniforms.uUs.value = m.geometry.userData.us;
      if (mat === rifleMat) { const l = m.userData.look || LOOK0; for (const k in l) mat.uniforms[k].value = l[k]; mat.uniforms.uWipe.value.set(0, 0); }
      mat.uniformsNeedUpdate = true;
    };
    parent.add(m);
    if (casts) {
      const c = shadow.caster(gear.geo[name]);
      c.matrixWorldAutoUpdate = false;
      c.matrixWorld = m.matrixWorld;
      own.shadowOf(c, 'hand');
    }
    return m;
  };
  const cast = { map: null, was: [] };      // what the shadow map of the rifle was drawn from
  // Four places for parts. Each has two meshes, so that a new part can take the place of the old one along a line of light: no cut.
  const part = () => {
    const m = new THREE.Mesh(gear.geo.rifle, rifleMat), o = m.userData = { look: LOOK0, wipe: 0, side: 0 };
    m.frustumCulled = false;
    m.renderOrder = -10;
    m.onBeforeRender = () => {
      const u = rifleMat.uniforms, g = m.geometry.userData;
      u.uQ.value.copy(g.q);
      u.uUs.value = g.us;
      for (const k in o.look) u[k].value = o.look[k];
      u.uWipe.value.set((o.wipe - m.position.z) / m.scale.z, o.side);
      rifleMat.uniformsNeedUpdate = true;
    };
    rig.add(m);
    return m;
  };
  const places = {};
  for (const k of ['rifle', 'bolt', 'scope', 'muzzle']) {
    const now = part(), old = part(), c = shadow.caster(now.geometry);
    c.matrixWorldAutoUpdate = false;
    c.matrixWorld = now.matrixWorld;
    c.onBeforeRender = () => { c.material.uniforms.uQ.value.copy(c.geometry.userData.q); c.material.uniformsNeedUpdate = true; };
    own.shadowOf(c, 'hand');
    old.visible = false;
    now.geometry = c.geometry = gear.geo[k];
    places[k] = { now, old, caster: c, geo: gear.geo[k], look: LOOK0 };
  }
  // what dangles from the stock: a small thing on three links, a pendulum in two directions
  const charm = hold('bolt', rig), charmShade = shadow.hand.children.at(-1);
  charm.visible = charmShade.visible = false;
  charm.rotation.order = 'ZXY';
  const stand = hold('stand', foot), standShade = shadow.hand.children.at(-1), standGeo = gear.geo.stand;      // a rifle may bring a stand of its own

  // the ledge: sandstone at arm's length
  // Its colours come from the place: two for the beds, one for their iron bands, what the wind left in the hollows, two of lichen; then how much lies in the hollows, how much lichen, how wet it is
  const SANDSTONE = {
    colours: [[0.46, 0.215, 0.098], [0.62, 0.365, 0.20], [0.50, 0.22, 0.12], [0.58, 0.36, 0.20], [0.42, 0.44, 0.24], [0.80, 0.42, 0.10]], cover: 0.75, lichen: 0.62, wet: 0
  };
  const uLedge = { value: SANDSTONE.colours.map((c) => new THREE.Vector3(...c)) }, uLedgeK = { value: new THREE.Vector3(0.75, 0.62, 0) };
  const ledgeMat = shader({
    defines: { FP: 1 }, uniforms: { uQ: { value: gear.geo.ledge.userData.q }, uLedge, uLedgeK, uShow: rifleMat.uniforms.uShow }, vertexShader: `
    uniform vec4 uQ; in vec4 aN, aC; out vec3 vP, vL;
    out vec3 vN; out vec4 vC;
    void main() {
      vL = position * uQ.w + uQ.xyz; vec4 w = modelMatrix * vec4(vL, 1.);
      vP = w.xyz; vN = mat3(modelMatrix) * aN.xyz;
      vC = aC; gl_Position = CLIP(w);
    }
  `, fragmentShader: /* glsl */`
    uniform vec3 uLedge[6], uLedgeK; uniform vec2 uShow; in vec3 vP, vL, vN;
    in vec4 vC;
    void main() {
      vec3 G = normalize(vN), V = vP - uCam; float D = length(V);
      vec3 A = abs(G); A *= A; A *= A;
      A /= A.x + A.y + A.z; vec3 q = vL;
      vec4 a1 = texture(uNoise, q.zy / .92) * A.x + texture(uNoise, q.xz / .92) * A.y + texture(uNoise, q.xy / .92) * A.z, a2 = texture(uNoise, q.zy / .19) * A.x + texture(uNoise, q.xz / .19) * A.y + texture(uNoise, q.xy / .19) * A.z, a3 = texture(uNoise, q.zy / .043) * A.x + texture(uNoise, q.xz / .043) * A.y + texture(uNoise, q.xy / .043) * A.z;
      vec2 b = (a1.ba - .5) * .8 + (a2.ba - .5) * 1.15 + (a3.ba - .5) * .9;
      vec3 T = normalize(vec3(G.y, -G.x, 0.) + 1e-4), B = cross(G, T);
      vec3 n = normalize(G - (T * b.x + B * b.y) * 1.25);
      float layer = q.y * 1.0 + (a1.r - .5) * .05;
      vec4 bd = texture(uNoise, vec2(.37, layer * 2.1));
      vec3 alb = mix(uLedge[0], uLedge[1], smoothstep(.36, .62, bd.r));
      alb = mix(alb, uLedge[2], smoothstep(.55, .68, bd.g) * .5 * (1. - A.y));
      alb *= .52 + .34 * a2.r + .30 * a3.r; alb *= mix(.80, 1., smoothstep(.0, .20, a1.g));
      {
        float bed = abs(fract(q.y * 17. + (a1.r - .5) * 1.2) - .5);
        alb *= 1. - .35 * smoothstep(.10, .0, bed) * (1. - A.y) - .12 * smoothstep(.12, .0, bed) * A.y;
      }
      alb = mix(alb, uLedge[3] * (.50 + .7 * a3.r), smoothstep(.72, .95, G.y) * smoothstep(.95, .70, vC.r) * uLedgeK.x);
      // blown sand lies in the hollows
      float li = smoothstep(.565, .60, a1.r * .55 + a2.r * .30 + a3.r * .15) * smoothstep(.2, .7, G.y);
      alb = mix(alb, mix(uLedge[4], uLedge[5], step(.52, texture(uNoise, q.xz / 1.9 + .3).r)), li * uLedgeK.y);
      // lichen
      alb *= mix(vec3(.46, .36, .34), vec3(1.), smoothstep(.45, .95, vC.b));
      float ao = vC.r, nl = max(dot(n, uSun), 0.) * smoothstep(-.05, .2, dot(G, uSun)), sh = nl > 0. ? sunAt(vP, G, 1.) * cloudShade(vP) : 0.;
      vec3 amb = uAmbSky * ao * (.62 + .55 * n.y) * 1.1 + uBounce * (1. - ao) * .10 + uAmbLow * .8 * ao;
      vec3 col = alb * (uSunCol * nl * sh + amb);
      // in the armoury the light of the rifle also falls on the stone around it
      if (uShow.x > 0.) col = col * (1. - .72 * uShow.x) + alb * .62 * uShow.x * uShow.y * ao * exp(-dot(vL, vL) * 1.1) * (vec3(1.30, 1.02, .72) * max(dot(n, vec3(-.680, .682, -.269)), 0.) + vec3(.30, .42, .64) * max(dot(n, vec3(.800, .500, -.332)), 0.));
      if (uLedgeK.z > 0.) {   // rain, spray or ice on the stone
        vec3 E = normalize(uCam - vP); float f = .03 + .97 * pow(1. - max(dot(n, E), 0.), 5.);
        col = mix(col, skyGrad(reflect(-E, n)) * ao, f * uLedgeK.z) + uSunCol * pow(max(dot(n, normalize(E + uSun)), 0.), 90.) * 1.6 * uLedgeK.z * sh;
      }
      o = vec4(col * (1. - .32 * uShow.x), 1.);
    }
  `
  });
  hold('ledge', foot, ledgeMat, false).renderOrder = -8;

  // ================================================================ muzzle flash, brass, ribbon
  const flashMat = shader({
    ...PREMUL, defines: { FP: 1 }, side: THREE.DoubleSide, uniforms: { uF: { value: 0 }, uHue: { value: new THREE.Vector3(14, 7.5, 2.6) } }, vertexShader: 'out vec2 vQ; void main() { vQ = position.xy; gl_Position = CLIP(modelMatrix * vec4(position.xy, 0., 1.)); }', fragmentShader: `
    uniform float uF; uniform vec3 uHue; in vec2 vQ;
    void main() {
      float r = length(vQ), a = atan(vQ.y, vQ.x), k = pow(abs(cos(a * 2.5 + .6)), 6.) * .75 + .25, f = smoothstep(k * (.55 + uF * .45), 0., r) + exp(-r * r * 22.) * 1.6;
      if (r > 1.) discard; o = vec4(uHue * f * uF, 0.);
    }
  `
  }), flash = new THREE.Mesh(quad.geometry, flashMat);
  flash.frustumCulled = false;
  flash.renderOrder = -5;
  flash.visible = false;
  rig.add(flash);
  const casing = hold('case', own.group, rifleMat, false);
  casing.visible = false;
  const cs = { on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), life: 0, rings: 0 };
  const silk = shader({
    defines: { FP: 1 }, side: THREE.DoubleSide, uniforms: { uQ: { value: gear.geo.ribbon.userData.q }, uUs: { value: gear.geo.ribbon.userData.us }, uWind: { value: 0 }, uSilk: v3s(2), uStars: { value: 0 }, uShow: rifleMat.uniforms.uShow }, vertexShader: `
    uniform vec4 uQ; uniform float uUs, uWind;
    in vec4 aN, aC; in vec2 aU; out vec3 vP, vN; out vec2 vU;
    void main() {
      vec3 p0 = position * uQ.w + uQ.xyz; vec2 u = aU * uUs;
      float l = u.x, k = p0.y > .5 ? 0. : 1.; vec3 c = (modelMatrix * vec4(p0.x, 0., p0.z, 1.)).xyz;
      float g = clamp(abs(uWind) / 6., 0., 1.), sd = sign(uWind);
      vec3 d = normalize(vec3(sd * (.25 + g), -.95 + g * .9, .28));
      float w = l * 26. - uTime * (5. + 5. * g) + floor(p0.y * 300.) * 0., a = l * (.18 + .34 * g);
      vec3 s = normalize(cross(d, vec3(0., 0., 1.)));
      vec3 p = c + d * l * (1. - .12 * g) + s * sin(w) * a * .42 + vec3(0., 0., 1.) * cos(w * .8 + 1.) * a * .32;
      vec3 T = normalize(d + s * cos(w) * .5), B = normalize(vec3(0., 0., 1.) * .5 + s * .86 + vec3(0., sin(w * .7) * .4, 0.));
      vP = p + B * u.y * .1; vN = normalize(cross(T, B)); vU = vec2(l / .30, u.y * 10.);
      gl_Position = CLIP(vec4(vP, 1.));
    }
  `, fragmentShader: `
    uniform vec3 uSilk[2]; uniform float uStars; uniform vec2 uShow; in vec3 vP, vN; in vec2 vU;
    void main() {
      vec3 N = normalize(vN), V = normalize(uCam - vP);
      if (dot(N, V) < 0.) N = -N; float nl = dot(N, uSun), sh = sunAt(vP, N, 1.);
      vec3 alb = mix(uSilk[0], uSilk[1], smoothstep(.0, .95, vU.x)); float star = 0.;
      if (uStars > .01 && uStars < .1) alb = mix(alb, vec3(.86, .10, .16), exp(-pow((vU.x - .45) / .22, 2.)) * .9);   // the red in the middle of a dawn
      if (uStars > 1.5) {
        vec2 p = vec2(vU.x, vU.y); float n = texture(uNoise, vec2(p.x * .9, p.y * .22)).r;
        if (uStars < 2.5) { float d = fract(p.x * 8. + p.y * .55); alb = mix(uSilk[0], uSilk[1], smoothstep(.46, .50, d) * smoothstep(1., .96, d)); }
        else if (uStars < 3.5) { float k = abs(fract(p.x * 7.5 + (n - .5) * .9) - .5); alb = mix(alb, vec3(.018, .012, .012), smoothstep(.03, .0, k - .045 - .26 * abs(p.y) * (.6 + .8 * n))); alb = mix(alb, vec3(.86, .80, .70), smoothstep(.62, .85, abs(p.y)) * .45); }
        else if (uStars < 4.5) { alb = mix(mix(uSilk[0], vec3(.86, .20, .03), smoothstep(.05, .5, p.x)), uSilk[1], smoothstep(.45, 1., p.x)); float v = min(abs(p.y), abs(fract(p.x * 9. - abs(p.y) * 1.1) - .5) * .5); alb *= 1. - .45 * smoothstep(.055, .015, v); alb *= .82 + .4 * n; }
        else { float a = p.x * 4.5, i = floor(a), f = fract(a), h = fract(sin(i * 91.7 + 3.1) * 437.5), d = p.y - (h - .5) * .95 - (f - .2) * (h - .5) * .5; star = 1.3 * exp(-pow((f - .18) * 15., 2.) - pow(d * 5.5, 2.)) + .55 * smoothstep(.18, .24, f) * smoothstep(1., .3, f) * exp(-pow(d * 7. / (1.15 - f), 2.)); }
      }
      else if (uStars > .5) { vec2 q = vec2(vU.x * 26., vU.y * 26.), i = floor(q); float h = fract(sin(dot(i, vec2(12.98, 78.23))) * 43758.5); q = fract(q) - .5; star = step(.80, h) * smoothstep(.34, .05, length(q) + (1. - h)); }
      o = vec4(vec3(1.5, 1.35, .9) * star + alb * (uSunCol * (max(nl, 0.) + max(-nl, 0.) * .55) * sh * cloudShade(vP) + uAmbSky * .75) + uSunCol * pow(max(dot(N, normalize(V + uSun)), 0.), 24.) * .10 * sh, 1.);
      if (uShow.x > 0.) { float k = dot(N, vec3(-.680, .682, -.269)); o.rgb = mix(o.rgb, (vec3(1.5, 1.35, .9) * star + alb * (vec3(3.1, 2.5, 1.8) * (max(k, 0.) + max(-k, 0.) * .5) + .55)) * uShow.y, uShow.x); }
    }
  `
  }), ribbonM = new THREE.Mesh(gear.geo.ribbon, silk);
  ribbonM.frustumCulled = false;
  ribbonM.renderOrder = -9;
  rig.add(ribbonM);

  // ================================================================ a bullet on its way
  const trailMat = shader({
    ...PREMUL, side: THREE.DoubleSide, uniforms: { uFrom: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() }, uGo: { value: new THREE.Vector4() }, uFall: { value: new THREE.Vector2(1, 1) }, uHue: v3s(2), uHueK: { value: new THREE.Vector3() }, uNear: { value: new THREE.Vector2(26, 0.035) } }, vertexShader: `
    uniform vec3 uFrom, uDir; uniform vec4 uGo; uniform vec2 uFall, uNear; uniform vec3 uHueK;   // drop and drift of this rifle; where the line begins, and how thin it is there
    in vec2 aT; out vec2 vT; out vec3 vS;
    void main() {
      float s = uNear.x + aT.x * max(uGo.x - uNear.x, 0.), t = s / ${f1(V_B)};
      vec3 p = uFrom + uDir * s + vec3(0., -4.9 * uFall.x * t * t, 0.) + normalize(vec3(-uDir.z, 0., uDir.x)) * uGo.y * uFall.y * t * t;
      float age = max(uGo.z - t, 0.); vec3 v = p - uCam;
      float D = length(v); vec3 sd = normalize(cross(uDir, v));
      p += (sd * sin(s * .16 + uGo.z * 5.) + vec3(0., cos(s * .16 + uGo.z * 5.), 0.)) * age * .16;
      float bead = step(1.5, uHueK.z) * step(uHueK.z, 3.5), w = max(uNear.y * (bead > .5 ? 7. : uHueK.z > 3.5 ? 2.6 : 1.) + age * (uHueK.z > 3.5 ? .34 : .16), (bead > .5 ? 6. : uHueK.z > .5 ? 2.2 : 1.4) * D * uPix);
      vT = vec2(exp(-age * 2.3) * smoothstep(uNear.x, uNear.x * 4.6, s), aT.y); vS = vec3(s, age, w);
      gl_Position = projectionMatrix * viewMatrix * vec4(p + sd * aT.y * w, 1.);
    }
  `, fragmentShader: `
    uniform vec4 uGo; uniform vec3 uHue[2]; uniform vec3 uHueK; in vec2 vT; in vec3 vS;
    void main() {
      float cover = .42 * (1. - uHueK.x * .5), edge = 0., a = max(1. - vT.y * vT.y, 0.) * vT.x * uGo.w; vec3 hue = mix(uHue[0], uHue[1], smoothstep(.0, 1.1, vS.y));
      vec3 c = (uAmbSky * .8 + uSunCol * .35) * hue * .55 + hue * uHueK.x;
      if (uHueK.y > 0.) c += hue * uHueK.y * 3.2 * smoothstep(.62, .72, texture(uNoise, vec2(vS.x / 23., vS.y * .3 + vT.y * .06)).r) * exp(-vS.y);   // sparks that stay behind
      if (uHueK.z > 3.5) { float core = pow(a / max(uGo.w, .01), 3.); c = mix(uHue[1] * (.5 + 1.1 * texture(uNoise, vec2(vS.x / 9., vT.y * .3 + vS.y * .5)).r), uHue[0], core) * exp(-vS.y * .8); }
      else if (uHueK.z > 1.5) {   // things that stay in the air one by one
        float thread = pow(max(1. - vT.y * vT.y, 0.), 14.) * vT.x * uGo.w * .30, len = max(.16, vS.z * 2.1), i = floor(vS.x / len), h = fract(sin(i * 91.7) * 437.5), h2 = fract(h * 57.3), big = vS.z * (.30 + .42 * h); vec2 d = vec2((fract(vS.x / len) - .5 - (h2 - .5) * .3) * len, vT.y * vS.z - (h2 - .5) * .9 * vS.z);
        if (uHueK.z < 2.5) { float q = length(d) / big, rim = smoothstep(.30, .0, abs(q - .82)); a = (rim + smoothstep(1., .9, q) * .10 + smoothstep(.22, .0, length(d / big - vec2(-.35, .35))) * .9) * vT.x * uGo.w; c = (uAmbSky * .5 + uSunCol * .3) * (.55 + .6 * cos(6.2832 * (h + q * .5 + vec3(0., .33, .67)))) + hue * .5; edge = (smoothstep(.17, .03, abs(q - 1.03)) * .62 + smoothstep(1., .55, q) * .16) * vT.x * uGo.w; }      // the dark edge lets one see them before salt and snow
        else { float t = h * 6.28 + vS.y * (2. + 3. * h2); d = mat2(cos(t), sin(t), -sin(t), cos(t)) * d / big; d.y /= .55 + .35 * d.x; float q = length(d); a = smoothstep(1., .82, q) * vT.x * uGo.w * 1.3; c = (uAmbSky * .8 + uSunCol * .45) * hue * mix(.80, .30, smoothstep(.55, .98, q)); cover = .92; }
        c = mix((uAmbSky * .8 + uSunCol * .4) * hue, c, smoothstep(0., .25, a)); a = min(max(a, thread), 1.);
      }
      o = vec4(c * a, a * cover);
      if (edge > 0.) o = vec4(o.rgb + hue * vec3(.05, .07, .13) * edge * (1. - o.a), o.a + edge * (1. - o.a));
      if (uHueK.z > .5 && uHueK.z < 1.5) { float n = texture(uNoise, vec2(vS.x / 7., vT.y * .25 + vS.y * .35)).r; a = min(1., a * 1.5) * smoothstep(.12 + vS.y * .10, .40 + vS.y * .16, n + .10); o = vec4(hue * a, a * .94); }      // ink in water: it covers what is behind it
    }
  `
  });
  const trail = (() => {
    const P = [], T = [], I = [], n = 90;
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
      P.push(0, 0, 0);
      T.push((i / n) ** 1.6, s);
      if (i < n && s > 0) {
        const q = i * 2;
        I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2));
    g.setIndex(I);
    const m = new THREE.Mesh(g, trailMat);
    m.frustumCulled = false;
    m.renderOrder = 13;
    m.visible = false;
    own.group.add(m);
    return m;
  })();
  const glowMat = shader({
    ...PREMUL, uniforms: { uAt: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector4(1, 1, 1, 1) } }, vertexShader: `
    uniform vec3 uAt; uniform vec4 uK; out vec2 vQ;
    void main() {
      vQ = position.xy; vec4 v = viewMatrix * vec4(uAt, 1.);
      v.xy += position.xy * max(uK.w, 5. * -v.z * uPix);
      gl_Position = projectionMatrix * v;
    }
  `, fragmentShader: `
    uniform vec4 uK; in vec2 vQ;
    void main() {
      float r = length(vQ), a = exp(-r * r * 7.) + exp(-r * r * 60.) * 2.;
      if (r > 1.) discard; o = vec4(uK.rgb * a, 0.);
    }
  `
  }), glow = new THREE.Mesh(quad.geometry, glowMat);
  glow.frustumCulled = false;
  glow.renderOrder = 15;
  glow.visible = false;
  own.group.add(glow);
  const HALO = 12, haloGeo = keep(new THREE.InstancedBufferGeometry());
  haloGeo.setIndex(quad.geometry.index);
  haloGeo.setAttribute('position', quad.geometry.attributes.position);
  const hA = new THREE.InstancedBufferAttribute(new Float32Array(HALO * 4), 4),
    hB = new THREE.InstancedBufferAttribute(new Float32Array(HALO * 4), 4);
  haloGeo.setAttribute('aA', hA);
  haloGeo.setAttribute('aB', hB);
  haloGeo.instanceCount = 0;

  // ================================================================ putting the parts together
  const worn = {}, silkTo = [new THREE.Vector3(), new THREE.Vector3()], sweep = { t: 1, from: 0, to: 0, time: 0.7 };
  let boltTime = 0.95, boltWay = LOOKS.longhorn.bolt, tip = -1.10, back0 = 0, turned = 0, full = 1, look_ = LOOKS.longhorn;
  /** gear: ids as in gear.js. packs: the opened files of what is not in gear.bin, by id. smooth: the new parts take the place of the old ones along a line of light */
  function wear(g, packs = {}, smooth = false) {
    const own_ = (k, id, name) => id === FIRST[k] ? gear : packs[id], body = own_('rifle', g.rifle), meta = body.js, look = lookOf(g.rifle, g.stock), [mz, mk] = meta.muzzle, [bx, by, bz] = meta.pivot || [0, 0, 0];
    const want = { rifle: [body.geo.rifle], bolt: [body.geo.bolt, bz, 1, bx, by], scope: [own_('scope', g.scope).geo.scope], muzzle: [own_('muzzle', g.muzzle).geo.muzzle, mz, mk] };
    let lo = 9, hi = -9;
    for (const k in places) {
      const p = places[k], [geo, z = 0, s = 1, x = 0, y = 0] = want[k], same = p.geo === geo && p.look === look && p.z === z && p.s === s;
      p.old.visible = false;
      p.now.userData.side = 0;
      if (same) continue;
      if (smooth) {
        const { old, now } = p;
        old.geometry = p.geo;
        old.position.copy(now.position);
        old.rotation.copy(now.rotation);
        old.scale.copy(now.scale);
        old.userData.look = p.look;
        old.visible = true;
        if (p.geo !== geo || k === 'rifle') for (const [q, a, b] of [[p.geo, now.position.z, now.scale.z], [geo, z, s]]) { const B = q.boundingBox; lo = Math.min(lo, a + B.min.z * b); hi = Math.max(hi, a + B.max.z * b); }
      }
      Object.assign(p, { geo, look, z, s });
      p.now.geometry = p.caster.geometry = geo;
      p.now.userData.look = look;
      p.now.position.set(x, y, z);
      if (k === 'bolt') { p.now.rotation.set(0, 0, 0); back0 = z; turned = 0; }
      p.now.scale.setScalar(s);
    }
    if (smooth && hi > lo) Object.assign(sweep, { t: 0, from: hi + 0.02, to: lo - 0.02, time: 0.45 + 0.35 * (hi - lo) });
    else for (const k in places) places[k].old.visible = false;
    look_ = LOOKS[g.rifle];
    boltWay = look_.bolt;
    stand.geometry = standShade.geometry = body.geo.stand || standGeo;
    flashMat.uniforms.uHue.value.set(...(look_.flash || [14, 7.5, 2.6]));
    tip = mz - (own_('muzzle', g.muzzle).js.tip || 0.177) * mk;
    flash.position.z = tip - 0.02;
    ribbonM.position.set(meta.tie[0] + 0.012, 0, meta.tie[1] + 0.915);
    const dangle = g.charm !== 'none' && packs['charm-' + g.charm];
    hookAt.set(...HOOK[g.rifle]);
    charm.position.copy(hookAt);
    if (dangle && charm.geometry !== dangle.geo.charm) { charm.geometry = charmShade.geometry = dangle.geo.charm; if (smooth) Object.assign(swing, { grow: 0, va: 5, vb: 3 }); }
    [swing.face, swing.lean] = FACE[g.charm] || PLAIN;
    swing.on = charm.visible = charmShade.visible = !!dangle;
    charm.userData.look = look;
    stand.userData.look = look;
    const S0 = SILK[g.ribbon], T0 = TRAILS[g.trail], u = trailMat.uniforms;
    silkTo[0].set(...S0[0]);
    silkTo[1].set(...S0[1]);
    if (!smooth) silkTo.forEach((c, i) => silk.uniforms.uSilk.value[i].copy(c));
    silk.uniforms.uStars.value = S0[2];
    u.uHue.value[0].set(...T0[0]);
    u.uHue.value[1].set(...T0[1]);
    u.uHueK.value.set(T0[2], T0[3], T0[4] || 0);
    Object.assign(worn, g);
  }
  function sweepStep(dt) {
    for (let i = 0; i < 2; i++) silk.uniforms.uSilk.value[i].lerp(silkTo[i], 1 - Math.exp(-7 * dt));
    if (sweep.t >= 1) return;
    sweep.t = Math.min(1, sweep.t + dt / sweep.time);
    const e = sweep.t, z = sweep.from + (sweep.to - sweep.from) * e * e * (3 - 2 * e), done = sweep.t >= 1;
    for (const k in places) {
      const { now, old } = places[k];
      if (!old.visible) continue;
      now.userData.wipe = old.userData.wipe = z;
      now.userData.side = done ? 0 : 1;
      old.userData.side = -1;
      if (done) old.visible = false;
    }
  }

  let boltAt = 1, spat = true, glare = 0, breathe = 0; const TAU_ = Math.PI * 2;
  return {
    rig, foot, trail, glow, trailMat, glowMat, wear, worn,
    /** where the bullet comes out, along the bore */
    get tip() { return tip; },
    /** what one hears after the shot: name, volume, rate, seconds later */
    get voice() { return look_.voice || ['bolt', 0.55, 1, 0.42]; },
    /** how long the bolt takes, how far the bullet falls and drifts (gear.js) */
    handle(h) {
      boltTime = h.bolt;
      trailMat.uniforms.uFall.value.set(h.drop, h.drift);
    },
    /** the armoury's own light: how much of it, and the exposure of the place it must hold its own against */
    studio(k, exposure = 1) { rifleMat.uniforms.uShow.value.set(k, 0.86 / exposure); },
    /** the space a part takes up, or would take up if there were one: metres from the swivel. For the camera of the armoury */
    box(kind, out) {
      const all = places.rifle.geo.boundingBox, of = (k) => { const p = places[k], b = p.geo.boundingBox; return out.set(b.min, b.max).applyMatrix4(M1.makeScale(p.s, p.s, p.s).setPosition(0, 0, p.z)); }, set = (x0, y0, z0, x1, y1, z1) => { out.min.set(x0, y0, z0); out.max.set(x1, y1, z1); return out; };
      if (kind === 'scope') return of('scope');
      if (kind === 'muzzle') { of('muzzle'); out.max.z += 0.10; return out; }                                    // with a piece of the barrel it sits on
      if (kind === 'stock') return set(all.min.x, all.min.y, Math.min(0.10, all.max.z - 0.36), all.max.x, 0.03, all.max.z);
      if (kind === 'ribbon') { const z = ribbonM.position.z - 0.915; return set(-0.06, -0.17, z - 0.05, 0.08, 0.03, z + 0.28); }
      if (kind === 'charm') { const b = charm.visible ? charm.geometry.boundingBox : null, h = b ? b.min.y : -0.08, w = b ? Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) : 0.045; return set(hookAt.x - w, hookAt.y + h, hookAt.z - w, hookAt.x + w, hookAt.y + 0.022, hookAt.z + w); }
      if (kind === 'mark') return set(-EYEPIECE, gear.js.scopeY - EYEPIECE, 0.318, EYEPIECE, gear.js.scopeY + EYEPIECE, 0.320);      // every scope ends in the same eyepiece
      if (kind === 'trail') return set(-0.10, -0.05, tip - 1.2, 0.10, 0.12, tip + 0.10);
      out.copy(all).min.z = tip;
      out.max.y = Math.max(out.max.y, places.scope.geo.boundingBox.max.y);
      return out;
    },
    /** where a charm hangs */
    hook: hookAt,
    /** the lines cut into the glass: they can be seen from behind the rifle too */
    setEtch(t) { rifleMat.uniforms.uEtch.value = t; },
    get span() { return [tip, places.rifle.geo.boundingBox.max.z]; },
    /** the stone the rifle lies on: { colours: six [r, g, b], cover, lichen, wet }, all may be left out */
    setLedge(o = {}) {
      const L = { ...SANDSTONE, ...o };
      L.colours.forEach((c, i) => uLedge.value[i].set(...c));
      uLedgeK.value.set(L.cover, L.lichen, L.wet);
    },
    /** what is at arm's length is only drawn in the wide view */
    show(yes) {
      rig.visible = foot.visible = yes;
      casing.visible = yes && cs.on;
      if (yes) {
        rig.updateMatrixWorld();
        foot.updateMatrixWorld();
        casing.updateMatrixWorld();
      }
    },
    /** only the flash, for the armoury */
    blink() {
      glare = 0.8;
      flash.rotation.z += 1.7;
    },
    /** the shot leaves: flash, then the bolt works */
    fired() {
      boltAt = 0;
      turned = (turned + 1) % 8;
      swing.va += 7;
      swing.vb += (R() - 0.5) * 6;
      glare = 1;
      flash.rotation.z += 1.7;
    },
    reset() {
      boltAt = 1;
      turned = 0;
      spat = true;
      glare = 0;
      cs.on = false;
      trail.visible = glow.visible = false;
    },
    /** its own small shadow map: 50,000 triangles with the heaviest parts. While nothing on it has moved (by a tenth of a millimetre; a dot of the map is two) the old one is still right */
    castShadow() {
      const now = [core.sun.x, core.sun.y, core.sun.z];
      for (const c of shadow.hand.children) if (c.visible) now.push(c.geometry.id, ...c.matrixWorld.elements);
      if (cast.map === shadow.maps.fp && cast.was.length === now.length && now.every((v, i) => Math.abs(v - cast.was[i]) < 1e-4)) return;
      cast.map = shadow.maps.fp;
      cast.was = now;
      shadow.drawHand(V4.copy(PIVOT).add(new THREE.Vector3(0, -0.05, 0.05)));
    },
    /** reload: 0..1 while a new clip goes in, -1 otherwise */
    step(dt, { wind, yaw, wide, reload }) {
      sweepStep(dt);
      boltAt = Math.min(1, boltAt + dt / boltTime);
      let b = boltAt, turn = sstep(0.36, 0.46, b) * (1 - sstep(0.86, 0.96, b)), back = sstep(0.46, 0.60, b) * (1 - sstep(0.70, 0.86, b));
      if (reload >= 0) {
        turn = sstep(0.05, 0.15, reload) * (1 - sstep(0.88, 0.97, reload));
        back = sstep(0.15, 0.28, reload) * (1 - sstep(0.74, 0.88, reload));
      }
      const b0 = places.bolt.now, way = boltWay.way, load = reload >= 0 ? reload : 0;
      if (way === 'drum') b0.rotation.z = -boltWay.turn * (turned - 1 + sstep(0.02, 0.62, b) + 0.05 * Math.sin(Math.min(1, b * 1.5) * 9.4) * (1 - sstep(0.4, 0.8, b))) - TAU_ * sstep(0.12, 0.90, load) * 2;
      else if (way === 'hammer') b0.rotation.x = boltWay.turn * (1 - sstep(0.52, 0.86, b)) * (b < 1 ? 1 : 0) + boltWay.turn * 0.5 * sstep(0.06, 0.16, load) * (1 - sstep(0.84, 0.95, load));
      else if (way !== 'pump') b0.rotation.z = turn * boltWay.turn;
      if (way === 'pump') { full = reload >= 0 ? sstep(0.10, 0.96, reload) : sstep(0.10, 0.98, b); b0.position.z = back0 + boltWay.back * (sstep(0, 0.12, Math.min(b, reload >= 0 ? reload : 1)) - full) + (full > 0.99 ? 0.0012 * Math.sin(breathe * 1.7) : 0); } else { full = 1; b0.position.z = back0 + back * boltWay.back; }
      breathe += dt;
      if (swing.on) {
        // 45 mm of pendulum: quick, and never quite still in the wind
        const w = rig.rotation.y - swing.yaw, h = Math.min(dt, 1 / 60), n = Math.max(1, Math.ceil(dt * 120)), s = dt / n; swing.yaw = rig.rotation.y; swing.vb -= w * 9; for (let i = 0; i < n; i++) { swing.va += (-190 * swing.a - 2.6 * swing.va) * s; swing.vb += (-190 * (swing.b - wind * 0.012 * (1 + 0.5 * Math.sin(breathe * 1.3))) - 2.6 * swing.vb) * s; swing.a += swing.va * s; swing.b += swing.vb * s; }
        swing.a = Math.max(-0.9, Math.min(0.9, swing.a)); swing.b = Math.max(-0.35, Math.min(0.9, swing.b)); swing.grow = damp(swing.grow, 1, 9, dt); charm.rotation.set(-rig.rotation.x + swing.a, swing.face + 0.22 * Math.sin(breathe * 0.7) + swing.b * 0.6, -rig.rotation.z - swing.b - swing.lean); charm.scale.setScalar(swing.grow);
      }
      rifleMat.uniforms.uFill.value = full;
      if (b > 0.58 && !spat && look_.brass === false) spat = true;
      if (b > 0.58 && !spat) {
        // the empty case jumps out
        spat = true;
        cs.on = true;
        cs.life = 0;
        cs.rings = 0;
        cs.p.set(0.024, 0.012, 0.05).applyEuler(rig.rotation).add(PIVOT);
        cs.v.set(1.15 + R() * 0.3, 1.55 + R() * 0.3, 0.12).applyAxisAngle(YUP, -yaw);
        cs.q.setFromEuler(rig.rotation);
        cs.w.set(4 + R() * 6, 9 + R() * 8, 5);
      }
      if (b < 0.4) spat = false;
      if (cs.on) brass(dt, wide);
      glare = damp(glare, 0, 26, dt);
      flash.visible = glare > 0.03;
      flashMat.uniforms.uF.value = glare;
      flash.scale.setScalar(0.34);
      silk.uniforms.uWind.value = wind;
    },
  };
  /** the case falls on the ledge, rings, rolls and lies still */
  function brass(dt, wide) {
    cs.life += dt;
    const h = dt / 2;
    for (let i = 0; i < 2; i++) {
      cs.v.y -= 9.81 * h;
      cs.p.addScaledVector(cs.v, h);
      const x = cs.p.x - PIVOT.x, z = cs.p.z - PIVOT.z, rr = Math.hypot(x * 0.82, z - 0.55);
      const top = PIVOT.y - 0.178 - 0.05 * sstep(0.2, 0.9, rr) - 0.10 * sstep(0.55, 0.88, rr) + 0.22 * Math.exp(-(((x - 0.98) / 0.34) ** 2 + ((z - 0.15) / 0.40) ** 2));
      if (rr < 0.92 && cs.p.y < top + 0.008 && cs.p.y > top - 0.1) {
        cs.p.y = top + 0.008;
        if (cs.v.y < -0.25) {
          cs.v.y *= -0.48;
          cs.v.x = cs.v.x * 0.72 + (R() - 0.5) * 0.3;
          cs.v.z = cs.v.z * 0.72 + (R() - 0.5) * 0.3;
          cs.w.multiplyScalar(-0.7).add(V4.set((R() - 0.5) * 12, (R() - 0.5) * 12, (R() - 0.5) * 12));
          if (cs.rings++ < 3 && wide) sounds('casing', { volume: 0.5 / cs.rings, rate: 0.95 + R() * 0.2, pan: 0.35 });
        } else {
          cs.v.y = 0;
          cs.v.multiplyScalar(Math.exp(-5 * h));
          cs.w.multiplyScalar(Math.exp(-6 * h));
        }
      }
      const w = cs.w.length();
      if (w > 0.01) cs.q.premultiply(Q1.setFromAxisAngle(V4.copy(cs.w).multiplyScalar(1 / w), w * h));
    }
    casing.position.copy(cs.p);
    casing.quaternion.copy(cs.q);
    if (cs.life > 14 || cs.p.y < PIVOT.y - 6) cs.on = false;
  }
}
