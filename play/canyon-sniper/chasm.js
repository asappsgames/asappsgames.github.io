// The salt chasm: a white plain as flat as a table, towers of salt, and a hole without a bottom. Missions c9 and c10.
// The land is grown in code (chasm-land.js), so this place needs no files of its own. y = SALT is the plain, the hole stands at HOLE.
import * as THREE from 'three';
import { NOISE, RAD, TAU, YUP, clamp, f1, lerp, lin, rng, sstep } from './core.js';
import { cutFine, FINE_GLSL, GRAIN_GLSL, RELIEF_GLSL, ROUND_GLSL, WALL_GLSL } from './fine.js';
import { DUST, SAND } from './fx.js';
import { SKY_AZ, SKY_EL } from './metal.js';
import { createChasmProps } from './chasm-props.js';
import { createLife } from './life.js';
import { chasmLife } from './life-chasm.js';
import { HOLE, LANE, SALT, TOWERS, ground, holeR, makeLand, plainMap } from './chasm-land.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const LIGHTS = {
  // late afternoon: a white-gold sun lies low on the right, everything drags a long blue shadow
  glare: {
    sun: V(0.850, 0.250, -0.415), pit: [SALT - 1, 210], air: [0.000060, 0.00016, 210, 0.75], cloud: [0, 0.6], shaft: V(0, 0, 0), exposure: 0.56, cool: V(0.94, 0.985, 1.09), warm: V(1.03, 1.0, 0.955), sat: 1.10, night: 0,
    colours: { uSunCol: V(5.9, 4.25, 2.55), uAmbSky: lin('#8fb2ea', 0.98), uBounce: V(1.25, 1.10, 0.95), uAmbLow: V(0.30, 0.27, 0.28), uZenith: lin('#2b6fc0', 0.95), uMidSky: lin('#79b6e2', 1.15), uHorizon: lin('#ffe2b4', 1.55), uHazeNear: lin('#b9c3e6', 0.95), uHazeFar: lin('#ffd9b0', 1.10), uGlow: V(1.10, 0.62, 0.20) },
  },
  // the blue hour: the sun has gone down behind the right-hand towers, its last red runs along the ground; the hole breathes a cold light
  dusk: {
    sun: V(0.930, 0.105, -0.352), pit: [SALT - 1, 210], air: [0.000075, 0.00020, 200, 0.8], cloud: [0, 0.6], shaft: V(0, 0, 0), exposure: 0.95, cool: V(0.93, 0.965, 1.13), warm: V(1.045, 0.985, 0.95), sat: 1.14, night: 1,
    colours: { uSunCol: V(2.65, 0.92, 0.42), uAmbSky: lin('#6f7fd8', 0.62), uBounce: V(0.50, 0.38, 0.52), uAmbLow: V(0.12, 0.13, 0.23), uZenith: lin('#101f5c', 0.75), uMidSky: lin('#4b55ae', 0.80), uHorizon: lin('#f0896a', 1.05), uHazeNear: lin('#5a5fae', 0.62), uHazeFar: lin('#c98296', 0.80), uGlow: V(1.35, 0.42, 0.16) },
  },
};

// ---------------------------------------------------------------- what the plain, the walls and the sky share
const SALT_GLSL = /* glsl */`
    uniform vec4 uDeep; uniform vec3 uDeepC; uniform float uNight;   // light that comes up out of the hole: middle of it, how far it reaches; its colour
    // Salt lets light in: its shadow side is never black, and the edge between light and shade is soft
    vec3 saltLit(vec3 alb, vec3 n, vec3 G, vec3 p, float ao, float sh, vec3 V) {
      float w = .22, nl = max((dot(n, uSun) + w) / (1. + w), 0.); nl *= mix(1., nl, .35) * smoothstep(-.10, .12, dot(G, uSun));
      vec3 amb = uAmbSky * ao * (.74 + .42 * n.y) + uBounce * (.22 - .16 * n.y) * ao + uAmbLow * ao * .5;
      vec3 e = uDeep.xyz - p; float q = length(e); amb += uDeepC * max(dot(n, e / q) * .6 + .4, 0.) * exp(-q / uDeep.w) * ao;
      vec3 c = alb * (uSunCol * nl * sh + amb + bang(p, n));
      float back = pow(max(dot(-V, uSun), 0.), 5.); return c + alb * uSunCol * vec3(1., .72, .50) * back * .06 * sh;
    }
    // grains that flash when they happen to look at the eye
    float glint(vec2 p, vec3 V, float px) { vec2 g = p * 2.6, i = floor(g); float h = fract(sin(dot(i, vec2(12.98, 78.23))) * 43758.5), k = fract(h * 7.7 + dot(V, vec3(5.1, 3.3, 4.7)) * 2.4); return smoothstep(.94, 1., k) * step(.55, h) * smoothstep(.40, .05, length(fract(g) - .5)) * smoothstep(.12, .03, px); }
    // mountains on the edge of the world, blue and flat. el: height over the horizon in radians. rgb, a: how much of it covers the sky
    vec4 ranges(float az, float el, float soft) {
      vec4 o_ = vec4(0.);
      for (int i = 0; i < 3; i++) {
        float f = float(i), x = az * (1.7 - f * .3) + f * 4.1 + .6, a = texture(uNoise, vec2(x * .17, .17 + f * .29)).r, b = texture(uNoise, vec2(x * .71, .57 + f * .19)).r, c = texture(uNoise, vec2(x * 2.6, .33 + f * .21)).r, d = texture(uNoise, vec2(x * 9.1, .71)).r;
        float h = .0055 + max(a - .40, 0.) * (.20 - f * .045) + (b - .45) * .017 * (1. - f * .2) + (1. - abs(c * 2. - 1.)) * .0050 + (d - .5) * .0022, m = smoothstep(soft, -soft, el - h);
        vec3 r = mix(uHazeFar, uHazeNear, .30 + f * .30); r += uSunCol * vec3(.020, .014, .012) * smoothstep(.42, .60, texture(uNoise, vec2(x * 1.9, el * 13. + f)).r) * toSun(vec3(sin(az), 0., -cos(az)));
        r = mix(uHazeFar * 1.02, r, smoothstep(-.001, .010, el)); o_ = vec4(mix(o_.rgb, r, m), max(o_.a, m));
      }
      return o_;
    }
`;
// the pile of beds in the walls: white on the plain and in the towers, then rose, ochre, turquoise, violet the deeper it goes
const STRATA = 1024, TOP = 480, PILE = 1460;

export function createChasm(core, metals, { gear, mirror }, G) {
  const { U, cam, tier, shadow, quad } = core, own = core.scope(), { keep, shader, once } = own, V3 = V(0, 0, 0), V4 = V(0, 0, 0), Q1 = new THREE.Quaternion();
  G.ctx.sound.need?.('chasm');
  let light = LIGHTS.glare;
  const area = shadow.area, land = makeLand(tier.near > 1 ? 1.15 : tier.near < 1 ? 0.6 : 0.8);
  shadow.area = { at: V(40, SALT + 60, -830), half: 1010, depth: 3400 };
  // what flies up here is salt
  const ground_ = [[DUST, [...DUST]], [SAND, [...SAND]]], WHITE = [0.86, 0.84, 0.82];
  for (const [c] of ground_) c.splice(0, 3, ...WHITE);

  // ================================================================ pictures drawn once by the GPU
  // broken salt: beds with joints, and nodules like coral on them. RG slope, B height, A crack
  const wallTex = once(1024, 1024, NOISE + /* glsl */`
    vec2 face(vec2 p) {
      vec2 q = p + (vec2(fb(p, 5.), fb(p + .37, 5.)) - .5) * vec2(.050, .030); float n = 11., y = q.y * n, k = floor(y), t = y - k, id = mod(k, n), m = 3. + floor(h2(vec2(id, 3.)).x * 5.), x = q.x * m + h2(vec2(id, 7.)).x * 5., j = floor(x), f = x - j;
      float a = h2(vec2(mod(j, m), id)).x, e = min(f, 1. - f) / m * 1.7, d = min(t, 1. - t) / n, joint = step(.35, a), c = smoothstep(0., .0050, min(d * 1.4, mix(.05, e, joint)));
      float nod = 1. - smoothstep(.0, .62, cell(q * 1. + .13, 26.)), pop = smoothstep(.45, .62, fb(p + .6, 6.));
      float h = h2(vec2(id, 5.)).x * .50 + a * .34 + smoothstep(0., .018, min(d, mix(.05, e, joint))) * .36 - t * .20 + (1. - nod) * .26 * pop;
      return vec2(h + fb(p + .2, 13.) * .42 + fb(p, 48.) * .20, c);
    }
    void main() { float s = 1. / 1024.; vec2 h = face(vUv); o = vec4(.5 + (face(vUv + vec2(s, 0.)).x - h.x) * 3.2, .5 + (face(vUv + vec2(0., s)).x - h.x) * 3.2, h.x * .50, h.y); }
  `, {}, { anisotropy: 4 });
  // the crust: polygons with raised edges, big ones and small ones in them. RG slope, B how high the edge stands, A noise
  const crustTex = once(1024, 1024, NOISE + /* glsl */`
    float h(vec2 p) { vec2 q = p + (vec2(fb(p, 7.), fb(p + .41, 7.)) - .5) * .045; float a = cell(q, 9.), b = cell(q + .23, 27.), r = exp(-a * a * 900. * .11), s = exp(-b * b * 900. * .10); return r * (.75 + .5 * fb(p, 31.)) + s * .30 * (1. - r) + fb(p + .5, 23.) * .16; }
    void main() { float s = 1. / 1024., a = h(vUv); o = vec4(.5 + (h(vUv + vec2(s, 0.)) - a) * 2.4, .5 + (h(vUv + vec2(0., s)) - a) * 2.4, a * .75, fb(vUv + .1, 11.)); }
  `, {}, { anisotropy: tier.near > 1 ? 8 : 4 });
  // thin feathers of ice, very high, and a few long bars low over the horizon. R light, G sky light, B feathers, A cover
  const skyTex = once(2048, 448, NOISE + /* glsl */`
    void main() {
      vec2 p = vUv; float w = fb(p * vec2(.6, .5) + .2, 4.) - .5, f = fb(vec2(p.x * 1.4 + p.y * .9 + w * .3, p.y * .20 + w * .10), 8.), g = fb(vec2(p.x * 3. + p.y * 2., p.y * .5 + w * .2), 22.);
      float feather = smoothstep(.46, .72, f + (g - .5) * .45) * smoothstep(.12, .42, p.y) * (.5 + .8 * fb(p + .7, 3.)), bar = fb(vec2(p.x * .9, p.y * 7. + w * .8), 5.), low = smoothstep(.015, .06, p.y) * smoothstep(.24, .09, p.y), c = smoothstep(.55, .66, bar + low * .06 - .03) * low;
      o = vec4(clamp(.55 + (bar - fb(vec2((p.x + .012) * .9, (p.y - .01) * 7. + w * .8), 5.)) * 6., 0., 1.), .7, feather, c * .75);
    }
  `, {}, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 2 });
  U.uSky.value = skyTex;
  const strataTex = (() => {
    const r = rng(31), d = new Uint8Array(STRATA * 16), pale = ['#f4efe6', '#ece4d8', '#f7f3ec', '#e9dcd2', '#f1e6de'], book = [[SALT + 1, [...pale, ...pale, '#ecd0c6', '#e6d3bd', '#dfc3bb', '#d5dcd6']], [SALT - 8, pale], [SALT - 60, ['#f0dcd2', '#e8c4bb', '#f3e9e0', '#dfaea6', '#eed9c4']], [SALT - 150, ['#d99a8e', '#e9cbb2', '#c97f79', '#ecd9c6', '#d8a56f', '#f0e4d6']], [SALT - 290, ['#8fb7b4', '#cfd9d2', '#6f9da3', '#d9b9a6', '#b0cbc4', '#e6e2d6']], [SALT - 480, ['#5f7fa0', '#93a9bf', '#6a5f93', '#a9b8c8', '#4f6a92']], [-1200, ['#4a4a78', '#6e6ba0', '#3c5480', '#7f8fb8']]];
    let y = TOP, i = 0; const c = new THREE.Color(), n = new THREE.Color();
    const pick = () => { const k = book.findIndex(([to]) => y > to), l = book[Math.max(k, 0)][1]; return new THREE.Color(l[Math.floor(r() * l.length)]).convertLinearToSRGB(); };
    c.copy(pick()); let next = y - 3;
    for (; i < STRATA; i++) {
      y = TOP - i / STRATA * PILE;
      if (y < next) { c.copy(n.copy(pick()).lerp(c, 0.15)); next = y - 2.0 - 11 * r() ** 2; }
      const v = 0.95 + 0.08 * r(), seam = y < SALT - 70 && r() < 0.035 + 0.05 * sstep(SALT - 200, -500, y) ? 255 : 0;          // A: seams of crystal, they answer to light
      for (let j = 0; j < 4; j++) d.set([c.r * v * 255, c.g * v * 255, c.b * v * 255, seam], (i * 4 + j) * 4);
    }
    const t = keep(new THREE.DataTexture(d, 4, STRATA));
    t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  })();
  const map = plainMap(tier.near > 1 ? 768 : 512), mapTex = keep(new THREE.DataTexture(map.d, map.size, map.size));
  mapTex.colorSpace = THREE.NoColorSpace; mapTex.magFilter = THREE.LinearFilter; mapTex.minFilter = THREE.LinearMipmapLinearFilter; mapTex.generateMipmaps = true; mapTex.needsUpdate = true;

  // ================================================================ light that only this place has
  const L = {
    uDeep: { value: new THREE.Vector4(HOLE.x, SALT - 170, HOLE.z, 190) }, uDeepC: { value: V(0, 0, 0) }, uNight: { value: 0 }, uSeam: { value: V(0, 0, 0) }, uFire: { value: new THREE.Vector4(0, -9999, 0, 60) }, uFireC: { value: V(0, 0, 0) }, uDetail: { value: 1 }, uWall: { value: wallTex }, uStrata: { value: strataTex }
  }, uRays = { value: new THREE.Vector2(8, 4) };

  // ================================================================ walls and towers
  const mesh = ({ P, N, C, I }) => {
    // the same lattice as the packed models, so that cutFine() and the shadow casters can read it
    const n = P.length / 3, lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), p = new Int16Array(n * 4), a = new Int8Array(n * 4), c = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { V3.fromArray(P, i * 3); lo.min(V3); hi.max(V3); }
    return { n, lo, hi, build(q) { for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { p[i * 4 + k] = Math.round((P[i * 3 + k] - q.getComponent(k)) / q.w * 32767); a[i * 4 + k] = Math.round(N[i * 3 + k] * 127); } for (let k = 0; k < 4; k++) c[i * 4 + k] = Math.round(C[i * 4 + k] * 255); }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(p, 4, true)); g.setAttribute('aN', new THREE.BufferAttribute(a, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(c, 4, true)); g.setIndex(new THREE.BufferAttribute(n > 65535 ? I : Uint16Array.from(I), 1)); g.boundingBox = new THREE.Box3(lo, hi); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); g.userData = { q, us: 1, tris: I.length / 3 }; return g; } };
  };
  const Q0 = new THREE.Vector4(0, -200, -950, 1800), QT = new THREE.Vector4(0, SALT + 100, -1000, 1900);
  const holeG = mesh(land.hole).build(Q0), deepG = mesh(land.deep).build(Q0), towerG = land.towers.map((t) => mesh(t).build(QT));
  const WALL_FS = /* glsl */`
    #ifdef GLASS
    ${RELIEF_GLSL}${WALL_GLSL}${GRAIN_GLSL}
    #endif
    uniform sampler2D uWall, uStrata; uniform float uDetail; uniform vec3 uSeam, uFireC; uniform vec4 uFire; in vec3 vP; in vec4 vN, vC;
    void main() {
      vec3 G = normalize(vN.xyz), e = vP - uCam; float D = length(e), px = D * uPix; vec3 V = -e / D, A = abs(G); A *= A; A *= A; A /= A.x + A.y + A.z;
      
      #ifdef GLASS
      float steep = 1. - smoothstep(.42, .80, vN.w); vec3 col_ = vec3(1.);      // what is wall and what is ledge is decided by the big shape
      #else
      float steep = 1. - smoothstep(.42, .80, G.y);
      #endif
      float d = ${f1(SALT)} - vP.y; vec4 big = texture(uNoise, vP.xz / 410.), mid = texture(uNoise, vP.xz / 71. + vP.y / 260.);
      float y = vP.y + (big.r - .5) * 16. + (mid.r - .5) * 5.; vec2 ux = vec2(vP.z + vP.x * .3, y), uz = vec2(vP.x - vP.z * .3, y);
      #ifdef GLASS
      // where the ray really meets the beds: they stand out by up to two metres
      float w2 = 1. - smoothstep(.12, .50, px), w3 = 1. - smoothstep(.05, .20, px), side = A.x + A.z + 1e-3; Wall w = wall(vP, dFdx(vP), dFdy(vP), -V, vec3(G.x, vN.w, G.z), G, steep, y - vP.y, 2.3, vec2(31.), vec2(.2), 1024., px); if (w.side) ux = w.u; else uz = w.u; vec4 fi = grain(vP, 5.3), gr = dustOf(vP.zxy, 1.7);
      vec4 c1 = on(uWall, w, vec2(121.), vec2(0.)), c2 = on(uWall, w, vec2(31.), vec2(.2)), c3 = on(uWall, w, vec2(9.1), vec2(.4));
      #else
      float w2 = 1. - smoothstep(.12, .50, px), w3 = (1. - smoothstep(.022, .09, px)) * uDetail, side = A.x + A.z + 1e-3;
      vec4 c1 = (texture(uWall, ux / 121.) * A.x + texture(uWall, uz / 121. + .37) * A.z) / side, c2 = (texture(uWall, ux / 31. + .2) * A.x + texture(uWall, uz / 31. + .57) * A.z) / side, c3 = vec4(.5, .5, .5, 1.); if (w3 > .01) c3 = (texture(uWall, ux / 7.3 + .4) * A.x + texture(uWall, uz / 7.3 + .1) * A.z) / side;
      #endif
      vec2 s = (c1.rg - .5) * 1.1 + (c2.rg - .5) * 1.4 * w2 + (c3.rg - .5) * 1.0 * w3; vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5);
      vec3 n = normalize(G + (-tx * s.x * sign(dot(tx, vec3(A.z * sign(G.z), 0., -A.x * sign(G.x))) + 1e-5) - vec3(0., 1., 0.) * s.y) * (.3 + .7 * steep) * 1.35); vec4 t1 = texture(uNoise, vP.xz / 13.), t2 = texture(uNoise, vP.xz / 3.7);
      #ifdef GLASS
      n = slope(G, w, s * (.3 + .7 * steep) * 1.5);      // no seam where the wall turns
      #endif
      n = normalize(n - vec3(t1.b - .5, 0., t1.a - .5) * .7 * (1. - steep) - vec3(t2.b - .5, 0., t2.a - .5) * .6 * (1. - steep) * w2);
      vec4 st = texture(uStrata, vec2(.5, (${f1(TOP)} - y - (c1.b - .3) * 4. * steep) / ${f1(PILE)})); vec3 alb = st.rgb * st.rgb; float crack = mix(1., c1.a, .30) * mix(1., c2.a, .55 * w2) * mix(1., c3.a, .5 * w3);
      alb = mix(vec3(.80, .785, .765) * (.90 + .16 * t1.r), alb, steep * smoothstep(-6., 4., d + 260. * step(d, 0.)) );      // fresh salt lies on every ledge
      float veil = smoothstep(.50, .66, texture(uNoise, vec2((vP.x * .8 + vP.z) / 15., vP.y / 110. + .2)).r) * steep; alb = mix(alb, vec3(.84, .82, .79), veil * .45);      // brine that ran down and dried
      alb *= mix(.56, 1., crack) * (.82 + .42 * mix(c1.b, c2.b, .5 * w2)) * mix(vec3(.74, .72, .78), vec3(1.), smoothstep(.18, .52, vC.g));
      #ifdef GLASS
      // crystals, pores and thin sheets of salt, only through the glass
      vec4 c4 = on(uWall, w, vec2(2.9, 2.1), vec2(.7)); float w4 = 1. - smoothstep(.025, .10, px); vec3 q3 = (vec3(fi.b, fi.r, fi.a) - .5) * w3, q4 = (vec3(gr.b, gr.r, gr.a) - .5) * w4;
      n = slope(n, w, (c4.rg - .5) * w4 * steep * .9); n = normalize(n - q3 * .9 - q4 * .8); alb *= mix(1., .55 + .45 * c4.a, w4 * .5 * steep) * (1. + (fi.r - .5) * .34 * w3 + (gr.r - .5) * .42 * w4) * (.80 + .60 * mix(.33, c2.b * .6 + c3.b * .4, steep));
      alb = mix(alb, vec3(.90, .885, .86), smoothstep(.56, .62, fi.r * .5 + t1.r * .3 + c3.b * .3) * .38 * w3);      // flowers of fresh salt
      #endif
      float sh = dot(G, uSun) > -.10 ? sunAt(vP, G, d > 45. ? 0. : 1.) * smoothstep(1., .72, d / (uSun.y / length(uSun.xz) * 415.)) : 0., ao =      // how far down a low sun reaches into the hole
 vC.r * mix(.75, 1., crack);
      #ifdef GLASS
      // beds and nodules throw shadows on each other
      if (sh > .02) sh *= between(w, G, vec2(31.), vec2(.2)); ao *= w.hollow; ao *= .50 + .75 * vC.b; col_ = mix(vec3(1.04, 1., .96), vec3(.86, .92, 1.05), smoothstep(.62, .25, vC.b));
      #endif
      vec3 col = saltLit(alb, n, G, vP, ao, sh, V);
      #ifdef GLASS
      col *= col_;
      #endif
      col /= 1. + max(max(col.r, max(col.g, col.b)) - .75, 0.) * .26;      // straight sun on white salt: the beds must stay to be seen
      if (d > 1100.) col = vec3(0.);
      // seams of crystal: they drink light and give it back; a fire that falls past makes them blaze
      vec3 f = uFire.xyz - vP; float q = length(f), near = exp(-q / uFire.w); col += alb * uFireC * max(dot(n, f / q) * .7 + .3, 0.) * near;
      float seam = smoothstep(.45, .75, st.a) * steep, cut = .35 + .9 * pow(max(dot(reflect(-V, n), normalize(f)), 0.), 6.) + c2.b * .5; vec3 tone = mix(vec3(.10, .85, .80), vec3(.52, .34, 1.), smoothstep(.35, .65, big.g * .4 + mid.r * .6)); col += seam * tone * cut * (uSeam * (.35 + .65 * texture(uNoise, vec2(vP.y / 60. - uTime * .03, dot(vP.xz, vec2(.01)))).r) + uFireC * near * .30);
      // the dark at the bottom: the air itself swallows what is deep down
      float dark = 1. - exp(-max(d - 20., 0.) / 260.); vec3 air = mix(uAmbSky * vec3(.10, .19, .27), uDeepC * .30, uNight * .7) * (1. - smoothstep(120., 800., d) * .92); col = mix(col, air, dark * dark * (1. - near * .8));
      o = vec4(haze(col, vec3(vP.x, max(vP.y, ${f1(SALT)}), vP.z)), 1.);      // the haze of the plain does not pour into the hole
    }
  `;
  const wallMat = (q) => shader({ uniforms: { ...L, uQ: { value: q } }, vertexShader: 'uniform vec4 uQ; in vec4 aN, aC; out vec3 vP; out vec4 vN, vC; void main() { vP = position * uQ.w + uQ.xyz; vN = aN; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: SALT_GLSL + WALL_FS });
  // through the glass: every triangle cut into many, and the salt swells, hangs over and steps back in beds (fine.js)
  const uStones = { value: once(1024, 1024, 'uniform sampler2D t; void main() { o = vec4(clamp(texture(t, vUv).b * 1.5 * .74 + texture(t, vUv * 3. + .13).b * 1.5 * .26, 0., 1.)); }', { t: { value: wallTex } }, { format: THREE.RedFormat }) };
  const fineMat = (q) => shader({ defines: { GLASS: 1 }, uniforms: { ...L, uRays, uStones, uQ: { value: q } }, vertexShader: FINE_GLSL + ROUND_GLSL + `
    uniform vec4 uQ; out vec3 vP; out vec4 vN, vC;
    float tri(vec3 p, vec3 A, vec2 k, float lod) { return textureLod(uNoise, p.zy * k, lod).r * A.x + textureLod(uNoise, p.xy * k + .3, lod).r * A.z + textureLod(uNoise, p.xz * k.xx, lod).r * A.y; }
    float swell(vec3 p, vec3 A) { float a = tri(p, A, vec2(1. / 46., 1. / 31.), 2.), b = tri(p, A, vec2(1. / 15., 1. / 9.), 3.), y = p.y + (a - .5) * 7., f = fract(y / 3.7), g = fract(y / 1.45 + .3); return (a - .5) * 3.6 + (b - .5) * 1.9 + (smoothstep(0., .22, f) * (1. - smoothstep(.60, 1., f)) - .5) * 1.0 * (A.x + A.z) + (smoothstep(0., .3, g) * (1. - smoothstep(.65, 1., g)) - .5) * .34 * (A.x + A.z); }
    void main() {
      vec3 N = normalize(FINE(aN0, aN1, aN2).xyz), p = rounded(FINE(aP0, aP1, aP2).xyz, .75 * (1. - smoothstep(.75, .93, N.y)), .45 / uQ.w) * uQ.w + uQ.xyz, A = abs(N); A *= A; A /= A.x + A.y + A.z; vC = FINE(aC0, aC1, aC2);
      vec3 T = normalize(vec3(N.z, 0., -N.x) + 1e-5), B = cross(N, T); float h = swell(p, A), e = .55; vP = p + N * h; vN = vec4(normalize(N * e - T * (swell(p + T * e, A) - h) - B * (swell(p + B * e, A) - h)), N.y); vC.b = clamp(.5 + h * .22, 0., 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: SALT_GLSL + WALL_FS });
  const matHole = wallMat(Q0), matTower = own.twin(matHole, { uQ: { value: QT } }), walls = [];
  for (const [whole, m_, order] of [[holeG, matHole, 1.2], [deepG, matHole, 1.3], ...towerG.map((g) => [g, matTower, 0])]) for (const g of whole.attributes.position.count > 65535 || whole.userData.tris < 6000 ? [whole] : core.inPieces(whole, 2400).map(keep)) {
    const m = new THREE.Mesh(g, m_);
    m.userData.of = whole;
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.userData.order = order;
    walls.push(m);
    own.group.add(m);
  }
  const fine = []; if (tier.rays[1] > 3) { const glassHole = fineMat(Q0), glassTower = own.twin(glassHole, { uQ: { value: QT } }); for (const [list, mat] of [[[holeG], glassHole], [towerG.slice(1), glassTower]]) for (const c of cutFine(list, { cell: 58, cuts: tier.near > 1 ? 4 : 3 })) { const m = new THREE.Mesh(c.geometry, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = fine.length === 0; m.userData = { at: c.at, r: c.r }; own.keep(c.geometry); own.group.add(m); fine.push(m); } }
  [holeG, ...towerG].forEach((g) => own.shadowOf(shadow.caster(g), 'still'));

  // ================================================================ the plain: a crust of polygons, pools like mirrors, worn ways; far out it turns into a lake that is not there
  const plainMat = shader({
    uniforms: { ...L, ...mirror, uMirror: { value: null }, uCrust: { value: crustTex }, uMap: { value: mapTex }, uMapK: { value: new THREE.Vector4(map.x0, map.z0, 1 / map.m, 0) }, uRim: { value: 0 } }, vertexShader: 'in float aRim; out vec3 vP; out float vRim; void main() { vP = position; vRim = aRim; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: SALT_GLSL + /* glsl */`
    uniform sampler2D uCrust, uMap, uMirror, uSky; uniform vec4 uMapK, uFire; uniform vec3 uFireC; uniform float uDetail; uniform mat4 uMirrorM; uniform float uMirrorOn; in vec3 vP; in float vRim;
    void main() {
      vec3 e = vP - uCam; float D = length(e), px = D * uPix, foot = px / max(-e.y / D, .02); vec3 d = e / D, V = -d; vec2 p = vP.xz, m = (p - uMapK.xy) * uMapK.z;
      vec4 k = all(lessThan(abs(m - .5), vec2(.5))) ? texture(uMap, m) : vec4(1., 0., 0., .5); vec4 big = texture(uNoise, p / 830.), mid = texture(uNoise, p / 137. + .2);
      // through the glass: the crust has a height, its ridges stand up; and it is made of crystals
      float w3 = (1. - smoothstep(.035, .11, px)) * (1. - smoothstep(.10, .34, foot)) * uDetail; vec4 g1 = vec4(.5), g2 = g1;
      if (w3 > .01) {
        float h = 0.; vec2 in_ = d.xz / max(-d.y, .16) * .62 * w3; for (int i = 0; i < 2; i++) { vec2 q = p + in_ * (1. - h); h = texture(uCrust, q / 73.).b * .66 + texture(uCrust, q.yx / 17.3 + .3).b * .34; } p += in_ * (1. - h);
        vec2 q = vec2(p.x * .82 + p.y * .57, p.y * .82 - p.x * .57); g1 = texture(uNoise, q / 2.9); g2 = texture(uNoise, q.yx / .83 + .2);
      }
      float w1 = 1. - smoothstep(1.2, 5., foot), w2 = (1. - smoothstep(.20, .9, foot)) * uDetail; vec4 a = texture(uCrust, p / 73.), b = texture(uCrust, p.yx / 17.3 + .3), c = vec4(.5); if (w2 > .01) c = texture(uCrust, p / 4.7 + .1);
      float wet = k.g * smoothstep(.62, .30, a.b * (.55 + .3 * mid.r)), worn = k.b;
      vec2 s = (a.rg - .5) * 1.5 * w1 + (b.rg - .5) * 1.0 * w1 + (c.rg - .5) * .8 * w2 + ((.5 - g1.ba) * .60 + (.5 - g2.ba) * .40) * w3; s *= (1. - worn * .75) * (.55 + .75 * k.a);
      vec3 n = normalize(vec3(-s.x, 1., -s.y)); float ridge = max(a.b * w1, 0.) * (1. - worn);
      vec3 alb = mix(vec3(.80, .785, .765), vec3(.88, .872, .86), ridge); alb = mix(alb, vec3(.76, .67, .60), smoothstep(.44, .68, big.r * .6 + mid.r * .4) * .32); alb *= .93 + .12 * b.a; alb *= 1. + ((g1.r - .5) * .22 + (g2.r - .5) * .30) * w3; alb = mix(alb, vec3(.70, .675, .655) * (.86 + .22 * texture(uNoise, vec2(p.x, p.y) / 3.1).r), worn * .8);
      float sh = sunAt(vP, vec3(0., 1., 0.), 1.), ao = k.r * mix(1., .80 + .3 * a.b, w1 * .6) * (1. - .30 * smoothstep(14., 0., vRim));
      // the sun lies so low that every edge of the crust throws its own little shadow
      vec2 sd = normalize(uSun.xz); float lee = 0.; if (w1 > .02) lee = max(texture(uCrust, (p + sd * .9) / 73.).b - a.b, 0.) * 1.4 + max(texture(uCrust, (p.yx + sd.yx * .35) / 17.3 + .3).b - b.b, 0.) * .55; if (w3 > .01) lee += max(texture(uCrust, (p + sd * .22) / 4.7 + .1).b - c.b, 0.) * .5 * w3; sh *= 1. - min(lee * w1 * (1. - worn), .82);
      vec3 col = saltLit(alb, n, vec3(0., 1., 0.), vP, ao, sh, V) ; col += uSunCol * sh * glint(p, V, foot) * 1.4 * (1. - wet);
      vec3 f = uFire.xyz - vP; float q = length(f); col += alb * uFireC * max(f.y / q, 0.) * exp(-q / uFire.w) * .6;
      // a finger of water over the salt: the whole sky lies in it
      if (wet > .01) {
        vec4 r1 = texture(uNoise, p / 9. + vec2(uTime * .02, 0.)), r2 = texture(uNoise, p / 31. - vec2(0., uTime * .013)); vec3 w = normalize(vec3((r1.b - .5) * .030 + (r2.b - .5) * .022, 1., (r1.a - .5) * .030 + (r2.a - .5) * .022)), r = reflect(d, w); r.y = abs(r.y); float az = atan(r.x, -r.z), F = .06 + .94 * pow(1. - max(dot(w, V), 0.), 4.);
        vec3 sky = skyGrad(r); vec4 h = ranges(az, asin(clamp(r.y, 0., 1.)), .003); sky = mix(sky, h.rgb, h.a); vec4 cl = textureLod(uSky, vec2(az / ${f1(SKY_AZ)} + .5 + uTime * .0002, asin(clamp(r.y, 0., 1.)) / ${f1(SKY_EL)}), 1.); sky = mix(sky, uSunCol * .30 + uAmbSky * .5, cl.b * .5);
        if (uMirrorOn > .5) { vec4 mm = uMirrorM * vec4(vP + vec3(w.x, 0., w.z) * min(D * .08, 20.), 1.); vec2 u = mm.xy / mm.w; float in_ = smoothstep(0., .03, min(min(u.x, u.y), min(1. - u.x, 1. - u.y))); if (mm.w > 0.) sky = mix(sky, texture(uMirror, clamp(u, .002, .998)).rgb, in_); }
        vec3 bed_ = alb * mix(vec3(.50, .86, .86), vec3(.34, .72, .78), k.g * .6 + mid.r * .4) * (uAmbSky * .85 + uSunCol * .21 * sh), pool = mix(bed_, sky, clamp(F * 1.25 + .16, 0., 1.)); pool += uSunCol * sh * min(pow(max(dot(w, normalize(uSun + V)), 0.), 900.) * 14., 8.); col = mix(col, pool, wet * .96);
      }
      // the air lies: under a flat angle the ground shows the sky instead of itself
      float az = atan(d.x, -d.z), low = -d.y, wob = (texture(uNoise, vec2(az * 9., uTime * .05)).r - .5) * .012 + (texture(uNoise, vec2(az * 31. + uTime * .02, low * 40. - uTime * .06)).r - .5) * .010, lie = smoothstep(.082, .040, low + wob);
      if (lie > 0.) { float el = max(low - .012, 0.) * 1.15; vec3 r = normalize(vec3(d.x, el, d.z)), sky = skyGrad(r); vec4 h = ranges(az + wob * .35, el + wob * .3, .0022); sky = mix(sky, h.rgb * .97, h.a); col = mix(haze(col, vP), sky, lie * .93); } else col = haze(col, vP);
      o = vec4(col, 1.);
    }
  `
  });
  {
    // rings around the hole, the first one follows its edge
    const na = land.rim.length, P = [], R = [], I = [], out = [0, 1.4, 4, 9, 18, 34, 60, 100, 160, 250, 380, 560, 820, 1200, 1800, 2900, 5000, 9000, 16000, 30000];
    out.forEach((w, j) => { for (let i = 0; i < na; i++) { const a = i / na * TAU, r = lerp(land.rim[i] + w, HOLE.r + w, sstep(0, 160, w)); P.push(HOLE.x + Math.cos(a) * r, SALT, HOLE.z + Math.sin(a) * r); R.push(w); if (j < out.length - 1) { const k = j * na + i, n = j * na + (i + 1) % na; I.push(k, n, k + na, n, n + na, k + na); } } });
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aRim', new THREE.Float32BufferAttribute(R, 1));
    g.setIndex(I);
    plainMat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(g, plainMat);
    m.frustumCulled = false;
    m.renderOrder = 1;
    m.matrixAutoUpdate = false;
    // while the mirror itself is drawn, the plain must not read it
    m.onBeforeRender = (r, scene, eye) => { plainMat.uniforms.uMirror.value = eye === cam ? mirror.uMirror.value : null; plainMat.uniformsNeedUpdate = true; };
    own.group.add(m);
  }

  // the stone under the rifle is salt too: white, with a rose bed and a breath of turquoise in the hollows
  const LEDGE = { colours: [[0.66, 0.60, 0.565], [0.80, 0.765, 0.73], [0.70, 0.46, 0.41], [0.84, 0.82, 0.79], [0.50, 0.64, 0.63], [0.84, 0.66, 0.60]], cover: 0.92, lichen: 0.35, wet: 0.10 };
  G.rifle?.setLedge?.(LEDGE);

  // ================================================================ sky
  const skyMat = shader({
    depthWrite: false, uniforms: { ...L, uInv: { value: new THREE.Matrix4() } }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: SALT_GLSL + /* glsl */`
    uniform sampler2D uSky; in vec3 vD;
    float star(vec2 p, float n) { vec2 i = floor(p), f = p - i; float h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), k = fract(h * 57.3); vec2 c = vec2(.2 + .6 * h, .2 + .6 * k); float r = length(f - c); return step(n, fract(h * 91.7)) * smoothstep(.10, .0, r) * (.3 + 1.7 * k * k * k) * (.75 + .25 * sin(uTime * (1.5 + 3. * h) + h * 60.)); }
    void main() {
      vec3 d = normalize(vD); float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.)); vec3 col = skyGrad(d); float s = max(dot(d, uSun), 0.);
      col += uSunCol * (pow(s, 5.) * .035 + pow(s, 40.) * .10 + pow(s, 420.) * .55 + smoothstep(.99985, .99993, s) * 9.);
      if (uNight > .01) { vec2 q = vec2(az * cos(el), el); col += vec3(.80, .88, 1.) * (star(q * 58., .78) + star(q * 29. + 7., .90) * 1.6) * uNight * .8 * smoothstep(.06, .5, d.y) * (1. - toSun(d) * .7); }
      vec2 u = vec2(az / ${f1(SKY_AZ)} + .5 + uTime * .0002, el / ${f1(SKY_EL)}); vec4 k = texture(uSky, u);
      if (abs(az) > 2.6) k = mix(textureLod(uSky, u, 0.), textureLod(uSky, vec2(u.x - sign(az) * ${f1(TAU / SKY_AZ)}, u.y), 0.), smoothstep(2.6, 3.1416, abs(az)) * .5);
      k.ba *= smoothstep(1., .75, u.y); float near = toSun(d); near *= near; col = mix(col, uSunCol * vec3(.22, .20, .19) * (.45 + near) + uAmbSky * .42, k.b * .62 * (1. - k.a)); col = mix(col, uSunCol * k.r * k.r * (.10 + .30 * near) + uAmbSky * .45 + uGlow * .4 * near, k.a * .75);
      vec4 r = ranges(az, el, uPix * 1.2); col = mix(col, r.rgb, r.a); o = vec4(col, 1.);
    }
  `
  });
  const skyMesh = new THREE.Mesh(quad.geometry, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = 5;
  own.group.add(skyMesh);

  const props = createChasmProps(core, own, { glsl: SALT_GLSL, L }, G.fx);
  {
    // the bottom that is none: a lid of darkness
    const lid = new THREE.Mesh(quad.geometry, shader({ side: THREE.DoubleSide, uniforms: L, vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uDeepC; void main() { o = vec4(uAmbSky * .006 + uDeepC * .012, 1.); }' }));
    lid.rotation.x = Math.PI / 2; lid.scale.setScalar(260); lid.position.set(HOLE.x, HOLE.floor + 4, HOLE.z); lid.renderOrder = 1.4;
    own.group.add(lid);
  }

  // ================================================================ what the game sees of the place
  let deepGlow = 0;
  const place = {
    id: 'chasm', own, SALT, HOLE, LANE, TOWERS, ground, holeR, L, light_: LIGHTS, evening: 'glare', mirrorLevel: SALT + 0.05, props, cliffTex: wallTex, get light() { return light; },
    ledge: LEDGE,
    /** loops that belong to the place: thin wind over the plain, the breath of the hole, and its own music in the place of the common one */
    sounds: () => ({ 'chasm-air': [G.S.sc > 0.5 && G.S.cam === 'eye' ? 0.20 : 0.38, light.night ? 0.85 : 1, 0], ...(G.ctx.sound.info?.['music-chasm'] ? { 'music-chasm': [0.42], music: [0] } : {}) }),
    /** how brightly the hole breathes: 0 .. 1 and more */
    set glow(v) { deepGlow = v; }, get glow() { return deepGlow; },
    setLight(name) {
      light = LIGHTS[name] || LIGHTS.glare;
      core.setLight(light);
      L.uNight.value = light.night;
      shadow.stale = true;
    },
    step(w, time, wind) { props.step(w); life.step(w, wind); },
    sky(inverse) { skyMat.uniforms.uInv.value = inverse; },
    wantsMirror: () => tier.mirror > 0,
    look(glass, frame) {
      life.look(glass, frame);
      // an eye that adapts: with the sun behind the camera the salt would be nothing but white
      { const e = cam.matrixWorld.elements, s = U.uSun.value, h = Math.hypot(e[8], e[10]) * Math.hypot(s.x, s.z) || 1; G.post.FX.uExp.value = light.exposure * (1 - 0.30 * sstep(0.15, 0.95, (e[8] * s.x + e[10] * s.z) / h)); }
      L.uDetail.value = tier.detail;
      uRays.value.fromArray(tier.rays).multiplyScalar(tier.near > 1 ? 0.75 : 0.5).round();
      const g = deepGlow + 0.10 * light.night;
      L.uDeepC.value.set(0.26, 1.30, 1.62).multiplyScalar(g * (1 - 0.42 * Math.min(1, g)));       // the stone gets only a part of it; the crystals keep the rest
      L.uSeam.value.set(1, 1, 1).multiplyScalar(0.10 + 1.7 * g);
      for (const m of walls) { const b = m.geometry.boundingSphere; m.visible = core.shown(m.geometry, glass) && !(glass && fine.length && m.userData.of !== deepG && m.userData.of !== towerG[0]); m.renderOrder = m.userData.order || 0.1 + Math.max(0, b.center.distanceTo(cam.position) - b.radius) * 1e-4; }
      for (const m of fine) { m.visible = glass > 0 && core.seen(m.userData.at, m.userData.r, glass); if (m.visible) m.renderOrder = 0.1 + Math.max(0, m.userData.at.distanceTo(cam.position) - m.userData.r) * 1e-4; }
    },
    dispose() {
      G.rifle?.setLedge?.();   // back to sandstone
      for (const k of ['chasm-air', 'music-chasm', 'music']) G.stopLoop(k, 0.6);   // the common music starts again by itself
      ground_.forEach(([c, was]) => c.splice(0, 3, ...was));
      shadow.area = area;
      G.stopLoop('music', 0.6);
      life.dispose();
      own.dispose();
    },
  };
  const life = place.life = createLife(G, place, chasmLife(LIGHTS));
  return place;
}
