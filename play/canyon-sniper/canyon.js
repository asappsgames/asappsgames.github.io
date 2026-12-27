// The red canyon: one sculpted solid with baked light, the sky, the river, the railway line with its viaduct, plants, falls, eagles. Used by missions c1 and c2.
// Files (made by dev/canyon-sniper): canyon.bin (land.sh), clouds.pic.bin (bake.mjs clouds, art.sh, pics.py), viaduct.bin (make_viaduct.py), plants and eagle from gear.bin (make_gear.py).
// Units are metres. The rifle lies at (0, 452, 0) and looks along -z, the river runs at y = 0. The viaduct stands at z = -1240.
import * as THREE from 'three';
import { NOISE, TAU, YUP, clamp, damp, f1, joinParts, lerp, lin, rng, sstep } from './core.js';
import { cutFine } from './fine.js';
import { glassRock } from './canyon-glass.js';
import { ENV, SKY_AZ, SKY_EL } from './metal.js';
import { createLife } from './life.js';
import { canyonLife } from './life-canyon.js';

// ---------------------------------------------------------------- the two times of day: one strong light each
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const LIGHTS = {
  // noon: a hard sun behind the left shoulder, blue sky, and the orange light that sunlit rock throws into the shadows
     noon: { sun: V(-0.57, 0.72, 0.40), bake: 0, air: [0.000085, 0.00015, 170, 0], cloud: [0.80, 0.535], shaft: V(0.22, 0.20, 0.18), exposure: 0.66, cool: V(0.95, 0.975, 1.08), warm: V(1.02, 1.005, 0.97), sat: 1.07, colours: { uSunCol: V(3.55, 3.18, 2.62), uAmbSky: lin('#6f9fe6', 0.92), uBounce: V(3.1, 1.52, 0.70), uAmbLow: V(0.40, 0.235, 0.16), uZenith: lin('#1f63cc', 1.05), uMidSky: lin('#58a0ee', 1.25), uHorizon: lin('#cbe4fa', 1.45), uHazeNear: lin('#7fa6e0', 0.95), uHazeFar: lin('#a6c6f0', 1.05), uGlow: V(0.05, 0.035, 0.01), }, }, // the last hour: gold on every wall that sees the sun, violet in every one that does not, a sky from apricot to deep blue
     gold: {
       sun: V(-0.82, 0.27, 0.42), bake: 1, air: [0.000110, 0.00021, 190, 0.55], cloud: [0.62, 0.52], shaft: V(2.5, 1.35, 0.52), exposure: 0.72,
       cool: V(0.95, 0.94, 1.10), warm: V(1.035, 1.0, 0.94), sat: 1.10,
       colours: {
         uSunCol: V(4.6, 2.42, 0.98), uAmbSky: lin('#7e86dc', 0.80), uBounce: V(3.3, 1.35, 0.62), uAmbLow: V(0.34, 0.20, 0.24),
         uZenith: lin('#1c3f9e', 0.80), uMidSky: lin('#7c86d6', 0.98), uHorizon: lin('#ffb98c', 1.30), uHazeNear: lin('#8370c0', 0.74),
         uHazeFar: lin('#e59f92', 0.90), uGlow: V(1.35, 0.50, 0.07)
       }
     },
};

export function createCanyon(core, metals, { canyon: land, viaduct: bridge, gear, clouds, mirror }, G) {
  const { U, cam, tier, shadow, quad } = core, own = core.scope(), { keep, shader, twin, once } = own;
  const V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), S3 = new THREE.Vector3(), E3 = new THREE.Euler();
  own.pack(land);
  own.pack(bridge);
  let light = LIGHTS.noon, footbridge = null, pole = null, poleFar = null;
  const COURSES = 15, edges = [];
  {
    const r = rng(12);
    let y = 0;
    for (let i = 0; i < COURSES; i++) {
      edges.push(y);
      y += 0.35 + r() * r() * 1.6;
    }
    for (let i = 0; i < COURSES; i++) edges[i] /= y;
    edges.push(1);
  }
  const cliffTex = once(1024, 1024, NOISE + /* glsl */`
    uniform float e[${COURSES + 1}];
    vec2 face(vec2 p) {   // height, crack
      vec2 q = p + (vec2(fb(p, 5.), fb(p + .37, 5.)) - .5) * vec2(.075, .020);
      float y = fract(q.y), h = 0., c = 1.;
      for (int i = 0; i < ${COURSES}; i++) if (y >= e[i] && y < e[i + 1]) {
        float k = float(i), t = (y - e[i]) / (e[i + 1] - e[i]), w = e[i + 1] - e[i], n = 3. + floor(h2(vec2(k, 3.)).x * 6.), x = q.x * n + h2(vec2(k, 7.)).x, j = floor(x), f = x - j;
        float a = (h2(vec2(mod(j, n), k)).x - .5) * .55, b = 1. + (h2(vec2(mod(j + 1., n), k)).x - .5) * .55;
        if (f < a) { b = a; a = -1. + (h2(vec2(mod(j - 1., n), k)).x - .5) * .55; j -= 1.; } else if (f > b) {
          a = b; b = 2. + (h2(vec2(mod(j + 2., n), k)).x - .5) * .55;
          j += 1.;
        }
        float dx = min(f - a, b - f) / n, dy = min(t, 1. - t) * w, soft = step(.6, h2(vec2(k, 11.)).x), d = mix(min(dx, dy * 1.6), dy * 1.6, soft * .75);
        c = smoothstep(.0, .0065, d);
        h = smoothstep(.0, .022, d) * .55 + h2(vec2(mod(j, n) + 5., k)).y * .55 * (1. - soft) + h2(vec2(k, 2.)).x * .5 - t * .18;
      }
      return vec2(h + fb(p + .2, 14.) * .55 + fb(p, 48.) * .22, c);
    }
    void main() {
      float s = 1. / 1024.; vec2 h = face(vUv);
      float a = face(vUv + vec2(s, 0.)).x - h.x, b = face(vUv + vec2(0., s)).x - h.x;
      o = vec4(.5 + a * 3.2, .5 + b * 3.2, h.x * .45, h.y);
    }
  `, { e: { value: edges } }, { anisotropy: 4 });
  // the pile of beds, river to mesa tops: colour, and how hard each bed is
  const STRATA = 1024, STRATA_H = 580;
  const strataTex = (() => {
    const r = rng(8), d = new Uint8Array(4 * STRATA * 4), beds = [];
    const book = [
      [0, ['#7a4a38', '#8a5842', '#6e4236']], [66, ['#74392a', '#88452f', '#643127', '#96543a']], [130, ['#b38a63', '#c0986f', '#a67a57']],
      [166, ['#aa6440', '#b97a52', '#985438']], [206, ['#b05c34', '#bd6d3e', '#a04f30', '#c98a58', '#aa5532', '#d3a474']],
      [266, ['#b86236', '#a95430', '#c57a47', '#9a4a2e', '#c07040']], [312, ['#cf9a66', '#c08655']],
      [342, ['#cfa273', '#c08c5e', '#d9b88a', '#b37c52']], [388, ['#dcc7a0', '#d2b68a', '#e4d3b0', '#c6a47a']],
      [440, ['#bf6c40', '#ae5833', '#cc8455', '#a05032', '#d29c6c']]
    ];
    const mean = book.map(([, l]) => l.map((h) => new THREE.Color(h).convertLinearToSRGB()).reduce((a, c) => a.add(c), new THREE.Color(0, 0, 0)).multiplyScalar(1 / l.length));
    for (let y = 0; y < STRATA_H;) {
      let k = 0;
      while (k < book.length - 1 && book[k + 1][0] <= y) k++;
      const h = (0.8 + r() * r() * 10) * (k === 4 || k === 5 ? 1.7 : 1),
        c = new THREE.Color(book[k][1][Math.floor(r() * book[k][1].length)]).convertLinearToSRGB().lerp(mean[k], r() < 0.3 ? 0.1 : 0.62),
        v = 0.92 + r() * 0.14;
      beds.push([y, y + h, c.r * v, c.g * v, c.b * v, r()]);
      y += h;
    }
    let b = 0;
    for (let i = 0; i < STRATA; i++) {
      const y = i / STRATA * STRATA_H;
      while (b < beds.length - 1 && beds[b][1] < y) b++;
      const B = beds[b], N = beds[Math.min(b + 1, beds.length - 1)], f = sstep(0.55, 0, B[1] - y) * 0.5, fine = 0.95 + 0.1 * r();
      for (let j = 0; j < 4; j++) d.set([0, 1, 2].map((k) => clamp(lerp(B[2 + k], N[2 + k], f) * fine * 255, 0, 255)).concat(lerp(B[5], N[5], f) * 255), (i * 4 + j) * 4);
    }
    const t = keep(new THREE.DataTexture(d, 4, STRATA));
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  })();
  // cloud atlas -> RGBA (light, sky light, cirrus, cover); puffs -> (light, sky light, 0, cover)
  const skyTex = once(4096, 896, `
    uniform sampler2D tl, tc, tw;
    void main(){
      vec2 u = vec2(vUv.x, clamp(1. - vUv.y, .002, .998)); float x = clamp(u.x, .001, .999) * .5;
      o = vec4(texture(tl, u).r, texture(tw, vec2(x, u.y)).r, texture(tw, vec2(.5 + x, u.y)).r, texture(tc, u).r);
    }
  `, { tl: { value: clouds.tex[0] }, tc: { value: clouds.tex[1] }, tw: { value: clouds.tex[2] } }, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 2 });
  clouds.free();
  U.uSky.value = skyTex;

  // ================================================================ rock
  // every point carries its light twice: baked for noon in the colour, for the late sun in aU (bounced light, sun)
  const uBake = { value: 0 }, uDetail = { value: 1 }, uRays = { value: new THREE.Vector2(8, 4) };
  const rockMat = shader({
    uniforms: { uQ: { value: land.geo.rock0.userData.q }, uStrata: { value: strataTex }, uCliff: { value: cliffTex }, uFar: { value: 0 }, uBake, uDetail }, vertexShader: `
    uniform vec4 uQ; uniform float uBake; in vec4 aN, aC;
    in vec2 aU;
    out vec3 vP; out vec4 vN, vC;
    void main() {
      vP = position * uQ.w + uQ.xyz; vN = vec4(aN.xyz, mix(aN.w, aU.y, uBake));
      vC = vec4(aC.r, mix(aC.g, aU.x, uBake), aC.ba);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform sampler2D uStrata, uCliff; uniform float uFar, uDetail;
    in vec3 vP; in vec4 vN, vC;
    void main() {
      vec3 G = normalize(vN.xyz), V = vP - uCam;
      float D = length(V), px = D * uPix; vec3 A = abs(G);
      A *= A; A *= A;
      A /= A.x + A.y + A.z; float steep = 1. - smoothstep(.45, .80, G.y);
      vec4 big = texture(uNoise, vP.xz / 610.), mid = texture(uNoise, vP.xz / 97. + vP.y / 400.);
      float y = vP.y + (big.r - .5) * 30. + (mid.r - .5) * 7.;
      // three sizes of broken rock; each fades out before it would flicker
      vec2 ux = vec2(vP.z + vP.x * .3, y), uz = vec2(vP.x - vP.z * .3, y);
      float w2 = 1. - smoothstep(.12, .50, px), w3 = (1. - smoothstep(.022, .09, px)) * uDetail;
      vec4 c1 = texture(uCliff, ux / 173.) * A.x + texture(uCliff, uz / 173. + .37) * A.z, c2 = vec4(.5, .5, .5, 1.) * (A.x + A.z), c3 = c2;
      if (w2 > .01 + .5 * (1. - uDetail)) c2 = texture(uCliff, ux / 41. + .2) * A.x + texture(uCliff, uz / 41. + .61) * A.z;
      if (w3 > .01) c3 = texture(uCliff, ux / 9.7 + .4) * A.x + texture(uCliff, uz / 9.7 + .1) * A.z;
      float side = A.x + A.z + 1e-3;
      c1 /= side;
      c2 /= side;
      c3 /= side; vec2 s = (c1.rg - .5) * 1.0 + (c2.rg - .5) * 1.5 * w2 + (c3.rg - .5) * 1.1 * w3;
      vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5);
      vec3 n = normalize(G + (-tx * s.x * sign(dot(tx, vec3(A.z * sign(G.z), 0., -A.x * sign(G.x))) + 1e-5) - vec3(0., 1., 0.) * s.y) * steep * 1.5);
      vec4 t1 = texture(uNoise, vP.xz / 31.), t2 = texture(uNoise, vP.xz / 6.3);
      n = normalize(n + vec3(t1.b - .5, 0., t1.a - .5) * -.9 * (1. - steep) - vec3(t2.b - .5, 0., t2.a - .5) * .9 * (1. - steep) * w2);
      // the beds: the same pile of layers on every wall
      vec4 st = texture(uStrata, vec2(.5, (y + (c1.b - .3) * 5. * steep) / ${f1(STRATA_H)}));
      vec3 alb = st.rgb * st.rgb; float hard = st.a;
      float crack = mix(1., c1.a, .28) * mix(1., c2.a, .60 * w2) * mix(1., c3.a, .5 * w3);
      alb *= mix(1., mix(.50, 1., crack), steep) * mix(1., .80 + .55 * mix(c1.b, c2.b, .5 * w2), steep);
      float str = texture(uNoise, vec2((vP.x * .8 + vP.z) / 47., vP.y / 300. + .3)).r * .75 + texture(uNoise, vec2((vP.x * .8 + vP.z) / 13., vP.y / 90.)).r * .25, var = smoothstep(.50, .68, str) * steep;
      alb *= mix(vec3(1.), vec3(.52, .44, .47), var * .62 * smoothstep(100., 230., vP.y) * smoothstep(446., 400., vP.y));
      // dark varnish that ran down with the rain
      // sand and scree where it can lie
      vec3 sand = mix(st.rgb * st.rgb, mix(vec3(.62, .37, .20), vec3(.80, .58, .37), smoothstep(.35, .62, t1.r)), .62) * (.84 + .34 * t2.r);
      alb = mix(sand, alb, steep);
      float ao = vC.r, cav = vC.b;
      alb *= mix(vec3(.60, .50, .52), vec3(1.), smoothstep(.10, .46, cav)) * (1. + .16 * smoothstep(.55, .9, cav));
      // scrub: thousands of small dark cushions on the flats, each with a lit side
      float flat_ = smoothstep(.70, .86, G.y) * (1. - vC.a) * smoothstep(.30, .52, big.g * .3 + mid.r * .7) * (1. - uFar * .6);
      if (flat_ > .01 && px < 2.) {
        vec2 q = vP.xz / 6.5, i = floor(q), f = q - i;
        float h = fract(sin(dot(i, vec2(12.98, 78.23))) * 43758.5), h2_ = fract(h * 57.3);
        vec2 c = f - vec2(.3 + .4 * h, .3 + .4 * h2_);
        float r = .10 + .16 * h2_, e = length(c) - r, k = smoothstep(px / 6.5 + .03, -.02, e) * step(.42, h) * flat_;
        alb = mix(alb, mix(vec3(.10, .13, .055), vec3(.21, .22, .10), sat(.5 - dot(c, uSun.xz) / r * -.5)), k * .92);
        alb *= 1. - .45 * step(.42, h) * flat_ * smoothstep(px / 6.5 + .06, 0., length(c + uSun.xz * .22) - r * .9) * (1. - k);
      }
      // green edge along the river, pale bars, and the graded bed of the railway
      float bank = smoothstep(17., 4., vP.y + (t1.r - .5) * 10.);
      alb = mix(alb, mix(vec3(.13, .20, .06), vec3(.24, .29, .10), t2.r), bank * smoothstep(.40, .55, t1.g * .4 + mid.r * .6) * smoothstep(.3, .7, G.y) * .9);
      alb = mix(alb, vec3(.72, .60, .44), smoothstep(4.5, 1.5, vP.y) * .7);
      alb = mix(alb, vec3(.33, .27, .235) * (.7 + .6 * t2.g), vC.a * smoothstep(.6, .9, G.y));
      float nl = max(dot(n, uSun), 0.), sh = nl > 0. ? sunAt(vP, G, vN.w) * cloudShade(vP) : 0.;
      nl *= smoothstep(-.02, .22, dot(G, uSun));
      vec3 amb = uAmbSky * ao * ao * (.62 + .55 * n.y) * 1.25 + uBounce * vC.g * (1.05 - .35 * n.y) + uAmbLow * ao * .55;
      vec3 col = alb * (uSunCol * nl * sh + amb * mix(1., crack, .5) + bang(vP, n));
      o = vec4(haze(col, vP), 1.);
    }
  `
  });
  // heights of two sizes of stones in one picture: what the glass walks through
  const stonesTex = once(tier.near < 1 ? 1024 : 2048, tier.near < 1 ? 1024 : 2048, 'uniform sampler2D t; void main() { o = vec4(texture(t, vUv).b * .74 + texture(t, vUv * 4. + .13).b * .26); }', { t: { value: cliffTex } }, { format: THREE.RedFormat });
  const fineMat = shader(glassRock({ uQ: rockMat.uniforms.uQ, uStrata: { value: strataTex }, uCliff: { value: cliffTex }, uStones: { value: stonesTex }, uRays, uBake, uFar: { value: 0 } }, STRATA_H));
  const rocks = [], fine = [], walls = joinParts(Object.entries(land.geo).filter(([name]) => name.startsWith('rock')).map(([, g]) => g)).map(keep);
  for (const g of walls.flatMap((w) => core.inPieces(w, 1500).map(keep))) {      // in short pieces: only what is in the picture and faces the eye is drawn
    const m = new THREE.Mesh(g, rockMat);
    m.matrixAutoUpdate = false;
    rocks.push(m);
    own.group.add(m);
  }
  const farMat = twin(rockMat, { uQ: { value: land.geo.far.userData.q }, uFar: { value: 1 } });
  const farRock = core.inPieces(land.geo.far, 2500).map((g) => {
    const m = new THREE.Mesh(keep(g), farMat);
    m.matrixAutoUpdate = false;
    m.renderOrder = 0.9;
    own.group.add(m);
    return m;
  });
  const fineFar = twin(fineMat, { uQ: farMat.uniforms.uQ, uFar: farMat.uniforms.uFar });
  for (const [list, mat, cell] of [[walls, fineMat, 120], [[land.geo.far], fineFar, 420]]) for (const c of cutFine(list, { cell, cuts: tier.near > 1 ? 6 : 3 })) {
    const m = new THREE.Mesh(keep(c.geometry), mat);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.userData = c;
    m.visible = fine.length === 0;      // one is there for the warm-up
    fine.push(m);
    own.group.add(m);
  }
  [...walls, land.geo.unseen].map((g) => own.shadowOf(shadow.caster(g), 'still'));

  // ================================================================ sky
  const skyMat = shader({
    depthWrite: false, uniforms: { uInv: { value: new THREE.Matrix4() } }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: /* glsl */`
    uniform sampler2D uSky; in vec3 vD;
    void main() {
      vec3 d = normalize(vD); float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.));
      vec3 col = skyGrad(d);
      vec2 u = vec2(az / ${f1(SKY_AZ)} + .5 + uTime * .00022, el / ${f1(SKY_EL)});
      vec4 k = texture(uSky, u);
      if (abs(az) > 2.6) k = mix(textureLod(uSky, u, 0.), textureLod(uSky, vec2(u.x - sign(az) * ${f1(TAU / SKY_AZ)}, u.y), 0.), smoothstep(2.6, 3.1416, abs(az)) * .5);
      // the two ends of the panorama meet behind the rifle
      float cover = k.a * smoothstep(.028, .115, u.y + (texture(uNoise, vec2(az * 1.3, .77)).r - .5) * .05) * smoothstep(1., .93, u.y);
      col = mix(col, vec3(.93, .97, 1.05), texture(uSky, vec2(u.x - uTime * .0003, u.y)).b * .55 * (1. - cover));
      float L = k.r;
      vec3 cl = uSunCol * (L * L * .46 + L * .16) + uAmbSky * (.20 + .52 * k.g) + vec3(.20, .16, .17) * (1. - k.g);
      cl = mix(cl, uHazeFar * 1.02, exp(-max(u.y, 0.) * 7.5) * .72);
      col = mix(col, cl, cover);
      // mesas and ranges beyond the last real rock: three flat layers, each bluer and paler
      if (el < .08) for (int i = 0; i < 3; i++) {
        float f = float(i), s = az * (2.1 - f * .35) + f * 3.7, a = texture(uNoise, vec2(s * .11, .13 + f * .31)).r, b = texture(uNoise, vec2(s * .43, .57 + f * .17)).r, g = texture(uNoise, vec2(s * .97, .31 + f * .23)).r;
        float mesa = smoothstep(.49, .535, a + (b - .5) * .22 + (g - .5) * .10) * .017 + smoothstep(.56, .585, a - (b - .5) * .3 + (g - .5) * .2) * .014 + smoothstep(.60, .63, g) * .008;
        float h = .004 + (2. - f) * .0075 + mesa * (1.1 - f * .15) + (b - .45) * .014 + (texture(uNoise, vec2(s * 2.3, .9)).r - .5) * .003;
        float m = smoothstep(uPix * .9, -uPix * .9, el - h);
        vec3 c = mix(uHazeFar, uHazeNear * vec3(.80, .78, .92), .24 + f * .21);
        c += uSunCol * vec3(.030, .020, .016) * (1. + f) * smoothstep(.35, .65, texture(uNoise, vec2(s * 1.7, el * 9. + f)).r);
        c *= .93 + .16 * smoothstep(h - .016, h, el) + .10 * (texture(uNoise, vec2(s * 5.1, el * 3. + f)).r - .5);
        col = mix(col, c, m);
      }
      o = vec4(col, 1.);
    }
  `
  });
  const skyMesh = new THREE.Mesh(quad.geometry, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = 5;
  own.group.add(skyMesh);

  // ================================================================ river
  const uGap = { value: new THREE.Vector2(0, 0) };
  const riverMat = shader({
    uniforms: { uGap, ...mirror, uMirror: { value: null } }, vertexShader: 'in vec2 aR; out vec3 vP; out vec2 vR; void main() { vP = position; vR = aR; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`
    uniform vec2 uGap; uniform sampler2D uMirror;
    uniform mat4 uMirrorM; uniform float uMirrorOn;
    in vec3 vP; in vec2 vR;
    void main() {
      if (vR.y > uGap.x && vR.y < uGap.y) discard;   // here the wave has its own water
      vec3 V = vP - uCam; float D = length(V), px = D * uPix;
      vec3 d = V / D; float t = uTime, e = abs(vR.x);
      vec2 q = vec2(vR.x * 34., vR.y - t * 5.);
      vec4 a = texture(uNoise, q / vec2(38., 64.)), b = texture(uNoise, (q + vec2(3., -t * 2.)) / vec2(11., 21.));
      float w = 1. - smoothstep(.2, 1.2, px);
      vec2 s = (a.ba - .5) * .32 + (b.ba - .5) * .34 * w;
      vec3 n = normalize(vec3(-s.x, 1., -s.y));
      float nv = max(dot(n, -d), .02), F = .02 + .98 * pow(1. - nv, 5.);
      float sh = sunAt(vP, vec3(0., 1., 0.), 1.) * cloudShade(vP);
      vec3 deep = mix(vec3(.010, .20, .215), vec3(.045, .46, .42), smoothstep(.25, .95, e + (a.r - .5) * .5));
      deep *= .30 + .95 * sh;
      vec3 r = reflect(d, n); r.y = abs(r.y);
      vec3 sky = mix(skyGrad(r), uBounce * vec3(.177, .184, .229) * (.35 + .8 * sh), smoothstep(.75, .35, r.y) * .75);
      if (uMirrorOn > .5) {   // what really stands over the water, broken by its ripples
        vec4 m = uMirrorM * vec4(vP + vec3(s.x, 0., s.y) * min(D * .06, 26.), 1.);
        vec2 q = m.xy / m.w; float in_ = smoothstep(0., .03, min(min(q.x, q.y), min(1. - q.x, 1. - q.y)));
        if (m.w > 0.) sky = mix(sky, texture(uMirror, clamp(q, .002, .998)).rgb, in_);
        F = min(F * 1.25 + .05, 1.);
      }
      vec3 col = mix(deep, sky, F);
      vec3 h = normalize(uSun - d); col += uSunCol * sh * min(pow(max(dot(n, h), 0.), 420.) * 9., 6.);
      float rap = smoothstep(.56, .72, texture(uNoise, vec2(vR.x * .22, vR.y / 210.)).r) , foam = smoothstep(.44, .60, b.r * .6 + texture(uNoise, (q + vec2(7., -t * 1.3)) / vec2(4.3, 9.1)).r * .4) * smoothstep(.46, .64, a.r + rap * .22 + smoothstep(.65, 1., e) * .16);
      col = mix(col, vec3(.80, .86, .88) * (.36 + .72 * sh), foam * (.10 + .75 * rap));
      o = vec4(haze(col, vP), 1.);
    }
  `
  });
  {
    const R = land.js.river, P = [], A = [], I = [];
    R.forEach(([x, z], i) => {
      const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l,
        nz = (b[0] - a[0]) / l;
      for (const s of [-1, 1]) {
        P.push(x + nx * s * 62, 1.2, z + nz * s * 62);
        A.push(s * 1.15, i * 12);
      }
      if (i) {
        const q = i * 2;
        I.push(q - 2, q - 1, q, q - 1, q + 1, q);
      }
    });
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 2));
    g.setIndex(I);
    riverMat.side = THREE.DoubleSide;
    // while the mirror itself is drawn, the river must not read it
    const m = new THREE.Mesh(g, riverMat);
    m.onBeforeRender = (r, scene, eye) => {
      riverMat.uniforms.uMirror.value = eye === cam ? mirror.uMirror.value : null;
      riverMat.uniformsNeedUpdate = true;
    };
    m.frustumCulled = false;
    m.renderOrder = 4;
    own.group.add(m);
  }

  // ================================================================ the railway line
  // one point every 4 m, x and z
  const LINE = land.js.track, LINE_L = (LINE.length - 1) * 4, DECK = land.js.deck;
  const lineAt = (s, out) => {
    const q = clamp(s, 0, LINE_L - 0.01) / 4, i = q | 0, f = q - i, a = LINE[i], b = LINE[i + 1];
    return out.set(a[0] + (b[0] - a[0]) * f, DECK, a[1] + (b[1] - a[1]) * f);
  };
  // where x = 0, in the middle of the viaduct
  const S_MID = (() => { let s = LINE_L; while (lineAt(s, V3).x < 0) s -= 0.5; return s; })();
  {
    // ballast with sleepers as one painted ribbon, rails as real steel; the viaduct brings its own
    const P = [], A = [], I = [], RP = [], RN = [], RI = [], a = new THREE.Vector3(), b = new THREE.Vector3();
    let n = 0, m = 0;
    for (let s = 0; s <= LINE_L; s += 4) {
      lineAt(s, a);
      lineAt(s + 2, b);
      lineAt(s - 2, V4);
      const dx = b.x - V4.x, dz = b.z - V4.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      if (a.x > -268 && a.x < 246 && a.z < -1200) {
        n = m = 0;
        continue;
      }
      for (const u of [-1, 1]) {
        P.push(a.x + nx * u * 5.4, DECK - 0.72, a.z + nz * u * 5.4);
        A.push(u, s);
      }
      if (n++) {
        const q = P.length / 3;
        I.push(q - 4, q - 3, q - 2, q - 3, q - 1, q - 2);
      }
      for (const u of [-2.75, 2.75]) for (const [w, h, ux, uy] of [[-0.18, -0.6, -1, 0], [-0.18, 0, -0.5, 0.9], [0.18, 0, 0.5, 0.9], [0.18, -0.6, 1, 0]]) {
        RP.push(a.x + nx * (u + w), DECK + h, a.z + nz * (u + w));
        RN.push(nx * ux, uy, nz * ux);
      }
      if (m++) {
        const q = RP.length / 3 - 8;
        for (const o of [0, 4]) for (let k = 0; k < 3; k++) {
          const c = q + o + k;
          RI.push(c - 8, c - 7, c, c - 7, c + 1, c);
        }
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 2));
    g.setIndex(I);
    const bed = new THREE.Mesh(g, shader({
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, transparent: true, vertexShader: 'in vec2 aR; out vec3 vP; out vec2 vR; void main() { vP = position; vR = aR; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `
    in vec3 vP; in vec2 vR;
    void main() {
      float px = length(vP - uCam) * uPix, e = abs(vR.x);
      vec4 a = texture(uNoise, vP.xz / 3.1), b = texture(uNoise, vP.xz / 17.);
      float t = abs(fract(vR.y / 2.) - .5) * 2., tie = smoothstep(.52 - px * .4, .58 + px * .4, t) * step(e, .74) * smoothstep(2.4, .6, px);
      vec3 c = mix(vec3(.36, .29, .245) * (.55 + .8 * a.g), vec3(.20, .125, .085) * (.6 + .8 * a.r), tie);
      float sh = sunAt(vP, vec3(0., 1., 0.), 1.) * cloudShade(vP);
      c *= uSunCol * uSun.y * sh + uAmbSky * .9 + uAmbLow * .3;
      o = vec4(haze(c, vP), smoothstep(1., .80, e + (b.r - .5) * .35));
    }
  `
    }));
    bed.frustumCulled = false;
    bed.renderOrder = 2;
    own.group.add(bed);
    const r = keep(new THREE.BufferGeometry());
    r.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3));
    r.setAttribute('normal', new THREE.Float32BufferAttribute(RN, 3));
    r.setIndex(RI);
    const rail = new THREE.Mesh(r, shader({
      side: THREE.DoubleSide, vertexShader: 'out vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: ENV + `
    in vec3 vP, vN;
    void main() {
      vec3 N = normalize(vN), V = normalize(uCam - vP);
      float top = smoothstep(.5, .9, N.y);
      o = vec4(haze(surface(N, V, mix(vec3(.24, .13, .08), vec3(.70, .70, .72), top), top, mix(.8, .22, top), 1., sunAt(vP, N, 1.) * cloudShade(vP), vP), vP), 1.);
    }
  `
    }));
    rail.frustumCulled = false;
    own.group.add(rail);
  }

  // ================================================================ plants, poles, water that falls: scale
  const plantMat = shader({
    side: THREE.DoubleSide, uniforms: { uQ: { value: new THREE.Vector4() } }, vertexShader: `
    uniform vec4 uQ; in vec4 aN, aC; out vec3 vP, vN;
    out vec4 vC;
    void main() {
      vec3 p = position * uQ.w + uQ.xyz; vec4 w = instanceMatrix * vec4(p, 1.);
      float t = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.23))) * 43758.5);
      vP = w.xyz; vN = mat3(instanceMatrix) * aN.xyz;
      vC = vec4(aC.rgb, t); gl_Position = projectionMatrix * viewMatrix * w;
    }
  `, fragmentShader: /* glsl */`
    in vec3 vP, vN; in vec4 vC;
    void main() {
      vec3 N = normalize(vN), d = normalize(vP - uCam);
      bool leaf = vC.g > .8 && vC.g < .87;
      vec4 a = texture(uNoise, vP.xz / 1.7 + vP.y / 2.3), b = texture(uNoise, vP.xy / .8);
      if (leaf) N = normalize(N + vec3(a.b - .5, b.r - .5, a.a - .5) * 1.5);
      vec3 alb = leaf ? mix(vec3(.085, .125, .045), vec3(.20, .235, .085), a.r * .8 + vC.b * .5 - .2) * mix(vec3(1.), vec3(1.25, 1.0, .72), vC.a * .8) : vC.g > .9 ? vec3(.22, .14, .09) : vec3(.70, .64, .50);
      float ao = vC.r, nl = leaf ? smoothstep(-.35, 1., dot(N, uSun)) : max(dot(N, uSun), 0.);
      o = vec4(haze(alb * (uSunCol * nl * ao * sunAt(vP, N, 1.) * cloudShade(vP) + uAmbSky * ao * (.6 + .5 * N.y) + uBounce * vec3(.161, .171, .186) * (.5 - .4 * N.y) * ao), vP), 1.);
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
      const x = a[i] / 20, y = a[i + 1] / 50, z = a[i + 2] / 20, s = a[i + 3] / 1000 * (y < 60 ? 1.5 : 1.15);
      trees.push({
        x, y, z, s, k: i / 4 & 1, e: new Float32Array(new THREE.Matrix4().compose(
          V3.set(x, y - 0.15 * s, z), Q1.setFromAxisAngle(YUP, r() * TAU), S3.set(s * (1 + r() * 0.3), s, s * (1 + r() * 0.3))
        ).elements)
      });
    }
  }
  const treeNear = [1, 2].map((i) => crowd(gear.geo['juniper' + i], plantMat, 90)),
    treeFar = [1, 2].map((i) => crowd(gear.geo[`juniper${i}_far`], plantMat, 220)), treeTiny = crowd(gear.geo.juniper_tiny, plantMat, 1700);
  /** picks the few trees that matter for this view, and at which detail. glass: half angle of the scope, 0 without it */
  function replant(glass) {
    const n = [0, 0, 0, 0, 0], C = cam.position, z = U.uPix.value * core.view.H * core.view.DPR / tier.trees;
    let every = 0;
    for (const t of trees) {
      const d = Math.hypot(t.x - C.x, t.y - C.y, t.z - C.z), size = t.s * 3 / (d * z);
      if (size < 0.0035 || (size < 0.006 && (every++ & 1)) || !core.seen(t, 3 * t.s + 1, glass)) continue;
      const near = size > 0.035 && n[t.k] < 90, mid = size > 0.011 && n[2 + t.k] < 220,
        w = near ? treeNear[t.k] : mid ? treeFar[t.k] : treeTiny, j = near ? t.k : mid ? 2 + t.k : 4;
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
  {
    const list = [];
    for (let s = 20; s < LINE_L; s += 42) {
      lineAt(s, V3);
      if (V3.x < 270 && V3.z < -1200) continue;
      lineAt(s + 2, V4).sub(V3);
      const l = Math.hypot(V4.x, V4.z), nx = -V4.z / l, nz = V4.x / l;
      list.push(new THREE.Matrix4().compose(
        new THREE.Vector3(V3.x + nx * 7.4, DECK - 0.9, V3.z + nz * 7.4), new THREE.Quaternion().setFromAxisAngle(YUP, Math.atan2(-V4.x, -V4.z)),
        new THREE.Vector3(1.15, 1.15, 1.15)
      ));
    }
    // near: the turned pole with its insulators; far: a few crossed boards
    const board = (w, x0, y0, x1, y1) => [[x0 - w, y0, 0], [x0 + w, y0, 0], [x1 + w, y1, 0], [x1 - w, y1, 0]], quads = [board(0.11, 0, -0.7, 0, 8.3), board(0.11, 0, -0.7, 0, 8.3).map(([x, y]) => [0, y, x]), [[-1.3, 7.0, 0], [1.3, 7.0, 0], [1.3, 7.25, 0], [-1.3, 7.25, 0]], [[-1.0, 6.0, 0], [1.0, 6.0, 0], [1.0, 6.22, 0], [-1.0, 6.22, 0]]], plain = keep(new THREE.BufferGeometry());
    plain.setAttribute('position', new THREE.Float32BufferAttribute(quads.flat(2), 3));
    plain.setAttribute('aN', new THREE.Float32BufferAttribute(quads.flatMap((q) => q.flatMap(() => [0, 0.2, 1, 0])), 4));
    plain.setAttribute('aC', new THREE.Float32BufferAttribute(quads.flatMap((q) => q.flatMap(() => [0.9, 0.95, 0.5, 0])), 4));
    plain.setIndex(quads.flatMap((q, i) => [0, 1, 2, 0, 2, 3].map((k) => k + i * 4)));
    plain.userData = { q: new THREE.Vector4(0, 0, 0, 1), us: 1, tris: 8 };
    pole = crowd(gear.geo.pole, plantMat, list.length);
    poleFar = crowd(plain, plantMat, list.length);
    for (const m of [pole, poleFar]) {
      list.forEach((e, i) => m.setMatrixAt(i, e));
      m.count = list.length;
    }
  }
  // height of the ground, from the baked grid
  const GR = land.data.ground, [gnx, gnz] = GR.shape;
  const groundAt = (x, z) => {
    const u = clamp((x - GR.org[0]) / GR.cell, 0, gnx - 1.01), v = clamp((z - GR.org[1]) / GR.cell, 0, gnz - 1.01), i = u | 0, j = v | 0,
      f = u - i, g = v - j, q = (a, b) => GR.a[a * gnz + b];
    return ((q(i, j) * (1 - g) + q(i, j + 1) * g) * (1 - f) + (q(i + 1, j) * (1 - g) + q(i + 1, j + 1) * g) * f) * GR.unit + GR.base;
  };
  {
    // two falls that spring from the cliffs, and the mist at their feet
    const P = [], A = [], I = [], add = (x, y0, z, y1, w, ax, az, seed) => {
      const n = 20, b0 = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const t = i / n, y = y0 + (y1 - y0) * t, out = 9 * Math.sqrt(t);
        for (const s of [-1, 1]) {
          P.push(x + ax * out, y, z + az * out);
          A.push(t, s * w * (0.35 + 0.9 * t), y0 - y1, seed);
        }
        if (i < n) {
          const q = b0 + i * 2;
          I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        }
      }
    };
    for (const [x, z, ax, az, w, sd] of [[176, -1010, -1, 0.15, 5, 0.3], [-262, -905, 1, 0.1, 4.2, 0.7], [470, -545, 0, 1, 4.5, 0.15]]) {
      let px = x, pz = z;
      for (let k = 0; k < 40 && groundAt(px, pz) > 262; k++) {
        px += ax * 4;
        pz += az * 4;
      }
      let fx = px, fz = pz;
      for (let k = 0; k < 6; k++) {
        fx += ax * 4;
        fz += az * 4;
      }
      add(px - ax * 7, 268, pz - az * 7, Math.max(groundAt(fx, fz), 1), w, ax, az, sd);
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aF', new THREE.Float32BufferAttribute(A, 4));
    g.setIndex(I);
    const m = new THREE.Mesh(g, shader({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: `
    in vec4 aF; out vec4 vF; out vec3 vP;
    void main() {
      vF = aF; vec2 f = normalize(position.xz - uCam.xz);
      vP = position + vec3(-f.y, 0., f.x) * aF.y;
      vF.y = sign(aF.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: `
    in vec4 vF; in vec3 vP;
    void main() {
      float t = vF.x, y = sqrt(t + .004) * vF.z, x = vF.y + (texture(uNoise, vec2(vF.w, y / 60. - uTime * .13)).r - .5) * .4 * t;
      float a = texture(uNoise, vec2(x * .16 + vF.w, y / 150. - uTime * .30)).r, b = texture(uNoise, vec2(x * .43 + vF.w * 3., y / 78. - uTime * .46)).r, body = 1. - abs(x), th = a * .6 + b * .4, need = mix(.34, .50, t) + .3 * pow(max(1. - body, 0.), 2.);
      float k = smoothstep(need, need + .16, th) * smoothstep(0., .3, body) * mix(1., .55, t) * smoothstep(0., .04, t) * smoothstep(1., .93, t);
      float sh = sunAt(vP, vec3(0., 1., 0.), 1.);
      vec3 c = uAmbSky * .8 + uSunCol * sh * (.18 + .30 * b);
      o = vec4(haze(c, vP), k);
    }
  `
    }));
    m.frustumCulled = false;
    m.renderOrder = 8;
    own.group.add(m);
  }
  {
    // a rope bridge far down over the river
    const z = -900, H0 = 128;
    let a = -30, b = -30;
    while (a > -260 && groundAt(a, z) < H0) a -= 2;
    while (b < 260 && groundAt(b, z) < H0) b += 2;
    const y0 = H0 + 1, n = 60, P = [], A = [], I = [];
    footbridge = (x) => {
      const t = (x - a) / (b - a);
      return [x, y0 - 4 * (b - a) * 0.075 * t * (1 - t), z];
    };
    const strip = (dz, dy, h, kind) => {
      const k = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = a + (b - a) * t, y = y0 + dy - 4 * (b - a) * 0.075 * t * (1 - t);
        for (const s of [-1, 1]) {
          P.push(x, y + (kind ? s * h : 0), z + dz + (kind ? 0 : s * h));
          A.push(t * (b - a), s, kind);
        }
        if (i < n) {
          const q = k + i * 2;
          I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        }
      }
    };
    strip(0, 0, 1.3, 0);
    strip(-1.3, 0.75, 0.75, 1);
    strip(1.3, 0.75, 0.75, 1);
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(A, 3));
    g.setIndex(I);
    const m = new THREE.Mesh(g, shader({
      side: THREE.DoubleSide, transparent: true, vertexShader: `
    in vec3 aB; out vec3 vB, vP;
    void main() {
      vB = aB; vP = position; vP.z += sin(uTime * .9 + aB.x * .05) * .35;
      vP.y += sin(uTime * 1.3 + aB.x * .09) * .12;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: `
    in vec3 vB, vP;
    void main() {
      float px = length(vP - uCam) * uPix, a;
      if (vB.z < .5) a = mix(.8, step(.18, fract(vB.x / .8)), smoothstep(.5, .2, px));
      else {
        float rope = smoothstep(.80 - px, .86, abs(vB.y)), post = smoothstep(.40, .46, abs(fract(vB.x / 2.4) - .5));
        a = max(rope, post * .8) * mix(.45, 1., smoothstep(.6, .15, px));
      }
      if (a < .02) discard; vec3 c = vec3(.34, .22, .13) * (.7 + .6 * texture(uNoise, vP.xz).r);
      o = vec4(haze(c * (uSunCol * .6 * sunAt(vP, vec3(0., 1., 0.), 1.) + uAmbSky), vP), a);
    }
  `
    }));
    m.frustumCulled = false;
    m.renderOrder = 7;
    own.group.add(m);
  }

  // ================================================================ eagles
  const eagleMat = shader({
    side: THREE.DoubleSide, uniforms: { uQ: { value: gear.geo.eagle.userData.q }, uUs: { value: gear.geo.eagle.userData.us }, uFlap: { value: new THREE.Vector4() } }, vertexShader: /* glsl */`
    uniform vec4 uQ, uFlap; uniform float uUs;
    in vec4 aN, aC; in vec2 aU; out vec3 vP, vN;
    out vec4 vC;
    void main() {
      vec3 p = position * uQ.w + uQ.xyz, n = aN.xyz;
      float f = aU.x * uUs, s = sign(p.x); vC = aC;
      float a = uFlap.x * f * .62 + uFlap.x * f * f * .42 + (sin(uFlap.y - f * 1.7) * uFlap.z) * (f * .5 + f * f * .55);
      p.y += sin(a) * f * .95; p.x -= s * (1. - cos(a)) * f * .95;
      n = normalize(n - vec3(s * a * .9, 0., 0.) * step(.02, f));
      vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz;
      vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w;
    }
  `, fragmentShader: /* glsl */`
    in vec3 vP, vN; in vec4 vC;
    void main() {
      vec3 V = normalize(uCam - vP), N = normalize(vN);
      if (dot(N, V) < 0.) N = -N; float t = vC.b, px = length(vP - uCam) * uPix;
      bool beak = vC.g < .12;
      vec3 alb = mix(vec3(.050, .030, .020), vec3(.30, .165, .075), smoothstep(.08, .45, t));
      alb = mix(alb, vec3(.86, .72, .50), smoothstep(.55, .78, t));
      if (beak) alb = vec3(.85, .52, .10); float nl = dot(N, uSun), thru = max(-nl, 0.) * .35;
      vec3 col = alb * (uSunCol * (max(nl, 0.) + thru) * mix(.6, 1., vC.r) + uAmbSky * (.6 + .4 * N.y) * vC.r + uBounce * vec3(.177, .197, .229) * (.6 - .5 * N.y) * vC.r);
      col += uSunCol * pow(1. - abs(dot(N, V)), 4.) * .07;
      o = vec4(haze(col, vP), 1.);
    }
  `
  });
  // where they circle: middle and radius
  const RINGS = [[-34, 474, -330, 62], [40, 470, -520, 84], [-70, 482, -640, 70]];
  const eagles = RINGS.map((ring, i) => {
    const m = new THREE.Mesh(gear.geo.eagle, eagleMat), flap = new THREE.Vector4();
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    m.onBeforeRender = () => {
      eagleMat.uniforms.uFlap.value.copy(flap);
      eagleMat.uniformsNeedUpdate = true;
    };
    m.userData = { flap, ph: i * 2.1, ring, s: 3.0 - i * 0.35, posed: false };
    return own.add(m);
  });
  /** puts one eagle somewhere by hand for this frame */
  const poseEagle = (i, p, yaw, roll, s, flap) => {
    const m = eagles[i];
    m.userData.posed = true;
    m.userData.flap.set(0.22, flap, 0.50, 0);
    m.matrix.compose(p, Q1.setFromEuler(E3.set(0.03, yaw, roll, 'YXZ')), S3.set(s, s, s));
    m.matrixWorld.copy(m.matrix);
  };
  let fright = 0;      // a shot makes them beat their wings, rise and circle wider for a while
  function eaglesStep(w, time) {
    fright = damp(fright, life.shots && life.heard > 0.9 && life.heard < 5 ? 1 : 0, 1.4, w);
    eagles.forEach((m, i) => {
      const o = m.userData;
      if (o.posed) {
        o.posed = false;
        return;
      }
      o.ph += w * (0.17 - i * 0.02) * (1 + 0.6 * fright);
      const [cx, cy, cz, r] = o.ring, work = Math.max(sstep(0.35, 0.9, Math.sin(o.ph * 1.9 + i * 2)), fright * 1.4);
      o.flap.set(0.20, time * 7.5 + i, 0.55 * work, 0);
      m.matrix.compose(
        V3.set(cx + Math.cos(o.ph) * r * (1 + 0.3 * fright), cy + Math.sin(o.ph * 0.7 + i) * 7 + 16 * fright, cz + Math.sin(o.ph) * r * (1 + 0.3 * fright)),
        Q1.setFromEuler(E3.set(0.03, -o.ph + Math.PI, -0.42, 'YXZ')), S3.setScalar(o.s)
      );
      m.matrixWorld.copy(m.matrix);
    });
  }

  // ================================================================ the viaduct, built from the start out of the 63 pieces it breaks into
  const span = metals.skeleton(own, bridge, ['viaduct', 'fine_a', 'fine_b', 'viaduct_far'], bridge.js.pieces, { STONEWORK: 1 });
  span.mat.uniforms.uSand.value = 0.7;
  // the plain model throws the same shadow as the fine one, with half the triangles
  const spanStill = own.shadowOf(span.caster(bridge.geo.viaduct_far), 'still'), spanMoving = own.shadowOf(span.caster(bridge.geo.viaduct_far));
  spanMoving.visible = false;

  // ================================================================ what the game sees of the place
  let drift = 0;
  const place = {
    id: 'canyon', evening: 'gold', own, DECK, LINE_L, S_MID, lineAt, ground: groundAt,
    /** the deck of the rope bridge at x */
    footbridge, span, pieces: bridge.js.pieces, river: land.js.river, uGap, riverMat, eagles, poseEagle, cliffTex, crowd, plantMat, get light() {
      return light;
    },
    /** 'noon' or 'gold' */
    setLight(name) {
      light = LIGHTS[name];
      uBake.value = light.bake;
      core.setLight(light);
      shadow.stale = true;
    },
    /** the viaduct is about to move: from now on the small shadow map draws it */
    loosen(yes) {
      spanStill.visible = !yes;
      spanMoving.visible = yes;
      shadow.stale = true;
    },
    /** the viaduct lies still where it is: back into the big map */
    settle() {
      spanStill.visible = true;
      spanMoving.visible = false;
      shadow.stale = true;
    },
    step(w, time, wind) {
      drift += w * wind;
      U.uCloud.value.x = drift * 2.9 + time * 0.8;
      U.uCloud.value.y = -drift * 1.2;
      eaglesStep(w, time);
      life.step(w, wind);
    },
    /** the sky needs the inverse camera just before it is drawn */
    sky(inverse) {
      skyMat.uniforms.uInv.value = inverse;
    },
    /** is there enough river in the picture to be worth a mirror? */
    wantsMirror: () => tier.mirror > 0 && cam.position.y < 420 && core.seen(V3.set(20, 2, -700), 420),
    /** once a frame, after the camera is known: what is in the picture */
    look(glass, frame) {
      uDetail.value = tier.detail;
      uRays.value.fromArray(tier.rays);
      // near ones first: what lies behind them is never shaded
      for (const m of rocks) {
        const b = m.geometry.boundingSphere;
        m.visible = !glass && core.shown(m.geometry);
        m.renderOrder = 0.1 + Math.max(0, b.center.distanceTo(cam.position) - b.radius) * 1e-4;
      }
      for (const m of farRock) m.visible = !glass && core.shown(m.geometry);
      for (const m of fine) {
        const b = m.userData;
        m.visible = glass > 0 && core.seen(b.at, b.r, glass);
        if (m.visible) m.renderOrder = 0.1 + Math.max(0, b.at.distanceTo(cam.position) - b.r) * 1e-4;
      }
      const v = Math.hypot(cam.position.x + 17, cam.position.z + 1240) * U.uPix.value * core.view.DPR / tier.near,
        see = core.seen(V3.set(-17, 250, -1240), 285, glass);
      const [whole, fineA, fineB, plain] = span.meshes;                    // the ornament only close by, the plain one from the rifle
      const far = v >= (tier.near > 1 ? 0.45 : 0.27);
      whole.visible = see && !far;
      plain.visible = see && far;
      fineA.visible = fineB.visible = see && v < (tier.near > 1 ? 0.30 : 0.20);
      pole.visible = glass > 0 || tier.near > 1;
      poleFar.visible = !pole.visible;
      if (frame % 7 === 1 || glass !== place.lastGlass) replant(glass);
      place.lastGlass = glass;
      life.look(glass, frame);
    },
    dispose() {
      life.dispose();
      own.dispose();
    },
  };
  const life = place.life = createLife(G, place, canyonLife(LIGHTS));
  return place;
}
