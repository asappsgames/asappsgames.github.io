// The jungle of the ravine: some five thousand crowns, palms and bushes, lianas, the leaves around the ledge. Every leaf is a triangle, nothing is cut out of a picture: that keeps a thick jungle quick on a phone.
// One list holds every plant (place, turn, size, kind). A few times a second look() picks the ones in the picture, each in the detail its size on the screen deserves, and packs them into instanced meshes.
// Files: ravine/plants.bin (make_plants.py), places in ravine/land.bin (land_bake.py).
import * as THREE from 'three';
import { NOISE, TAU, clamp, rng } from './core.js';

export const KIND = { ROUND: 0, FLAT: 1, PALM: 2, BUSH: 3, BLOOM: 4, TALL: 5, LIANA: 6, LIANAS: 7, BOUGH: 8 };
// which mesh each kind uses, from close to far: [mesh, size on the screen it needs (share of the height), how many at most]
const MESHES = {
  crownA: 340, crownA_mid: 620, crownA_far: 1500, crownB: 200, crownB_mid: 420, crownB_far: 1100, crownC: 40, crownC_mid: 120, palm: 90, palm_far: 700, bush: 130, bush_far: 900,
  tall: 60, tall_far: 700, micro: 4200, liana: 260, lianas: 260, bough: 12
};
const PLAIN = new Set(['crownA_far', 'crownB_far', 'micro']);   // what the mirror of the lake shows
const STEPS = [
  [['crownA', 0.110], ['crownA_mid', 0.036], ['crownA_far', 0.0135], ['micro', 0.0028]],
  [['crownB', 0.110], ['crownB_mid', 0.036], ['crownB_far', 0.0135], ['micro', 0.0028]],
  [['palm', 0.060], ['palm_far', 0.0050]],
  [['bush', 0.050], ['bush_far', 0.0080]],
  [['crownC', 0.110], ['crownC_mid', 0.030], ['crownA_far', 0.0120], ['micro', 0.0028]],
  [['tall', 0.150], ['tall_far', 0.0060]],
  [['liana', 0.014]], [['lianas', 0.060], ['liana', 0.016]], [['bough', 0.01]],
];
const TALL = [2, 2, 3.2, 2, 2, 5, 1, 1, 6];   // height of each kind for size 1: how big it is on the screen

/** GLSL: what every plant does with its instance. iA = place and size, iQ = turn, iC = tint, sky it sees, kind, sun at dusk */
const PLANT = /* glsl */`
  uniform vec4 uQ, uRing; uniform vec3 uGust;
  in vec4 aN, aC, iA, iQ, iC; in vec2 aU;
  vec3 turn(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
  vec3 plantAt(vec3 p) {
    vec3 w = iA.xyz + turn(iQ, p * iA.w); float ph = uTime * 1.05 + iA.x * .021 + iA.z * .017, s = aC.a * iA.w;
    w.xz += (vec2(sin(ph), cos(ph * .83 + iC.x * 5.)) * .030 + uGust.xy * (.6 + .4 * sin(ph * 2.7 + p.y * 2.))) * s;
    if (uRing.w > 0.) {   // the note of the great disc runs through the leaves
      vec2 d = iA.xz - uRing.xy; float q = length(d), k = (uRing.z - q) / 46.;
      if (k > 0.) { float a = exp(-k * 1.3) * sin(k * 7.) * uRing.w * smoothstep(0., .25, k); w.xz += d / max(q, 1.) * a * s; w.y -= abs(a) * s * .35; }
    }
    return w;
  }
`;

/** keepClear: [x, y, z, r] places where a camera will stand: no plant there */
export function createJungle(core, own, pack, { sites, looks, lianas, ground, keepClear = [] }) {
  const { U, cam, tier, shadow } = core, { keep, shader, once } = own, V3 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), r = rng(41);
  own.pack(pack);
  const uRing = { value: new THREE.Vector4(0, 0, 0, 0) }, uGust = { value: new THREE.Vector3() }, uDusk = { value: 0 }, uFresh = { value: 1 };

  // ================================================================ leaves as a picture, for everything too far away to have real ones: slope, height, a number for each leaf
  const leafTex = once(512, 512, NOISE + /* glsl */`
    vec2 leaves(vec2 p) {   // height, number of the leaf on top
      vec2 best = vec2(0., 0.);
      for (int l = 0; l < 4; l++) {
        float n = l == 0 ? 7. : l == 1 ? 9. : l == 2 ? 11. : 14.; vec2 q = p * n + float(l) * 3.7, i = floor(q), f = q - i;
        for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) {
          vec2 g = vec2(x, y), c = mod(i + g - floor(float(l) * 3.7), n), h = h2(c + float(l) * 17.), k = h2(c * 1.7 + float(l) * 5.); vec2 d = f - g - h * .8 - .1;
          float a = k.x * 6.2832; d = vec2(d.x * cos(a) + d.y * sin(a), d.y * cos(a) - d.x * sin(a)) / (.95 + .35 * k.y);
          float t = d.x + .5, w = .30 * sin(3.1416 * pow(clamp(t, 0., 1.), .75)), e = 1. - abs(d.y) / max(w, 1e-3);
          if (t > 0. && t < 1. && e > 0.) { float z = .16 * float(l) + .20 * h.x + .30 * sqrt(e) + .12 * t - .07 * smoothstep(.10, .0, abs(d.y) / max(w, .02)); if (z > best.x) best = vec2(z, fract(h.y * 7.31 + k.y)); }
        }
      }
      return best;
    }
    void main() {
      float s = 1. / 512.; vec2 h = leaves(vUv);
      float a = leaves(vUv + vec2(s, 0.)).x - h.x, b = leaves(vUv + vec2(0., s)).x - h.x;
      o = vec4(clamp(.5 + a * 3.4, 0., 1.), clamp(.5 + b * 3.4, 0., 1.), h.x, h.y);
    }
  `, {}, { anisotropy: 4 });

  // ================================================================ how a leaf looks
  const LEAF_FS = /* glsl */`
    uniform sampler2D uLeaf; uniform float uDusk, uFresh, uGlass, uSeg; in vec3 vP, vN, vO; in vec4 vC; in vec2 vU; flat in vec4 vI; flat in float vCl;
    void main() {
      vec3 N = normalize(vN), V = uCam - vP; float D = length(V), px = D * uPix; V /= D;
      float kind = vC.g, seed = vI.x, ao = vC.r, thin = 1., cover = 1., shine = .16; vec3 alb;   // cover: through the glass every leaf gets its true outline, cut out of its triangle
      if (kind > .4 && kind < .6) {   // bark: pale, with moss on its upper side
        bool big = vI.z > 8.5; vec4 b = big ? texture(uNoise, vec2((vO.x + vO.z) / 7., vO.y / 61.)) : texture(uNoise, vec2(atan(vO.x, vO.z) * .5 + seed, vO.y * .22)), c = big ? texture(uNoise, (vO.xy + vO.z * .7) / 9.) : texture(uNoise, vO.xy * 1.3 + vO.z);
        alb = mix(vec3(.13, .10, .085), vec3(.40, .35, .29), smoothstep(.36, .62, b.r * .7 + c.r * .3)) * (.6 + .5 * vC.b); if (big) alb = mix(alb, vec3(.21, .185, .15), .45); alb = mix(alb, vec3(.085, .125, .035), smoothstep(.40, .66, c.r + N.y * .14) * .92); N = normalize(N + vec3(b.b - .5, 0., b.a - .5) * .8); thin = 0.;
      } else {
        // colours: from blue green in the shade to yellow green at the tips, every plant a little different
        vec3 deep = mix(vec3(.018, .072, .030), vec3(.034, .082, .018), seed), top = mix(vec3(.075, .215, .040), vec3(.165, .235, .030), fract(seed * 3.7)); float t = vC.b;
        if (kind > .2 && kind < .4 || abs(vU.x) + abs(vU.y) < 1e-4) {   // a mass of leaves without real ones: the picture gives them
          vec3 A = abs(vO - vec3(0., .9, 0.)); vec2 q = A.y > max(A.x, A.z) ? vO.xz : A.x > A.z ? vO.zy : vO.xy; q = q * .52 + seed * 7.;
          vec4 L = texture(uLeaf, q); float fade = smoothstep(.21, .05, px / vI.w);
          vec3 T = normalize(vec3(N.z, 0., -N.x) + 1e-4), B = cross(N, T); N = normalize(N - (T * (L.r - .5) + B * (L.g - .5)) * 2.3 * fade);
          ao *= mix(1., .24 + 1.10 * smoothstep(.12, .78, L.b), fade); t = mix(.42, L.a * .8, fade); if (kind > .2 && kind < .4) { ao *= .75; thin = .3; }
          if (LENS) { float e = L.b * .62 + abs(dot(normalize(vN), V)) * 1.5 - .56; cover = clamp(e / max(fwidth(e), .02) + .5, 0., 1.); }
        } else { float rib = smoothstep(.10, .03, abs(vU.y)), vein = smoothstep(.30, .0, abs(fract(vU.x * 7. - abs(vU.y) * 1.2) - .5)) * smoothstep(.012, .004, px / vI.w); t += rib * .22; ao *= 1. - vein * .10;
          if (LENS) {
            float x = vU.x, v = abs(vU.y), comb = abs(fract(x * 4.6 - v * .75 + seed) - .5) * 2., wide = min(1., (1. - x) * uSeg), w = wide * (min(1., sqrt(x * (uSeg < 1.5 ? 7. : 14.) + .01)) - .06 - .40 * smoothstep(.25, .95, comb) * smoothstep(.10, .30, x) * smoothstep(1.02, .75, x)), e = w - v;   // uSeg: how many pieces the ribbon of a leaf has; only the last one ends in a point
            cover = clamp(e / max(fwidth(e), .02) + .5, 0., 1.);
            float side = smoothstep(.09, .0, abs(fract(x * 4.6 - v * .75 + seed) - .5)) * smoothstep(.02, .008, px / vI.w); t += side * .16; ao *= .84 + .16 * smoothstep(0., .22, e); shine = .34; N = normalize(N + (.5 - comb) * .22 * smoothstep(.03, .01, px / vI.w));
          } N = normalize(N + (.5 - abs(fract(vU.x * 7. - abs(vU.y) * 1.2) - .5)) * vein * .12); }
        alb = mix(deep, top, clamp(t * 1.15 * (.45 + .55 * ao), 0., 1.)); if (kind > .8) alb = mix(alb, vec3(.26, .34, .035), .45);
        if (vI.z > 3.5 && vI.z < 4.5 && kind < .2) alb = mix(alb, mix(vec3(.80, .13, .085), vec3(.92, .36, .20), t), smoothstep(.30, .42, fract(vC.b * 5.3 + seed)) * uFresh);   // a tree in blossom
      }
      float nl = dot(N, uSun), wrap = smoothstep(-.30, 1., nl) * (.35 + .65 * ao), sky = vI.y, sh = sunAt(vP, N, 1.) * vCl;
      float thru = pow(max(dot(-V, uSun), 0.), 3.) * .75 + .22 * max(-nl, 0.);   // light that comes through the leaf
      vec3 glow = alb * vec3(2.6, 2.3, .7) * thru * thin * (.25 + .75 * ao);
      vec3 col = alb * (uSunCol * wrap * sh + (uAmbSky * (.62 + .50 * N.y) * sky + uBounce * (.30 - .24 * N.y) * sky + uAmbLow) * (.18 + .82 * ao)) + glow * uSunCol * sh;
      vec3 H = normalize(V + uSun); col += (uSunCol * pow(max(dot(N, H), 0.), 26.) * shine * sh + uAmbSky * pow(1. - max(dot(N, V), 0.), 4.) * .10 * sky) * ao * thin;   // still wet from the rain
      col += alb * bang(vP, N) * 1.4;
      if (cover < .02) discard;
      o = vec4(FOGGED(col), cover);
    }
  `;
  const VS = PLANT + /* glsl */`
    out vec3 vP, vN, vO; out vec4 vC; out vec2 vU; flat out vec4 vI; flat out float vCl;
    void main() {
      vec3 p = position * uQ.w + uQ.xyz; vO = p; vP = plantAt(p); vN = turn(iQ, aN.xyz); vC = aC; vU = aU; vI = vec4(iC.xyz, iA.w); vCl = cloudShade(iA.xyz);
      gl_Position = CLIP(vec4(vP, 1.));
    }
  `;
  const uGlass = { value: 0 }, uniforms = () => ({ uQ: { value: new THREE.Vector4() }, uGlass, uSeg: { value: 2 }, uRing, uGust, uDusk, uFresh, uLeaf: { value: leafTex } });
  // LENS: is the scope up? The far leaves have a program for each case, because what only the glass needs would cost time in the plain picture too
  const own_ = uniforms(), mat = shader({ side: THREE.DoubleSide, defines: { 'FOGGED(c)': 'haze(c, vP)', LENS: 'false' }, uniforms: own_, vertexShader: VS, fragmentShader: LEAF_FS }),
    lens = shader({ side: THREE.DoubleSide, defines: { 'FOGGED(c)': 'haze(c, vP)', LENS: 'true' }, uniforms: own_, vertexShader: VS, fragmentShader: LEAF_FS }),
    handMat = shader({ side: THREE.DoubleSide, defines: { FP: 1, 'FOGGED(c)': 'c', LENS: '(uGlass > .5)' }, uniforms: uniforms(), vertexShader: VS, fragmentShader: LEAF_FS });
  const depth = keep(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uQ: { value: new THREE.Vector4() }, uTime: U.uTime, uRing, uGust }, vertexShader: 'precision highp float; uniform float uTime;\n' + PLANT + 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + turn(iQ, (position * uQ.w + uQ.xyz) * iA.w), 1.); }', fragmentShader: 'precision highp float; out vec4 o; void main() { o = vec4(1.); }' }));

  // ================================================================ the list
  const CAP = sites.length / 4 + lianas.length / 5 + 900, A = new Float32Array(CAP * 4), Q = new Float32Array(CAP * 4), C = new Float32Array(CAP * 4), kinds = new Uint8Array(CAP), rider = new Uint8Array(CAP);
  let n = 0, dirty = true;
  /** adds a plant. rides: 0 it stands on the ground, 1 on the hill (moves only while the hill does), 2 it may fall at any time (the digger's road). What moves throws its shadow with the moving things. Returns its number */
  function add(x, y, z, size, kind, { turn = r() * TAU, lean = 0.06, tint = r(), sky = 1, dusk = 1, rides = 0, q = null } = {}) {
    const i = n++;
    A.set([x, y, z, size], i * 4);
    if (!q) { Q1.setFromEuler(new THREE.Euler((r() - 0.5) * lean * 2, turn, (r() - 0.5) * lean * 2, 'YXZ')); q = Q1; }
    Q.set([q.x, q.y, q.z, q.w], i * 4);
    C.set([tint, sky, kind, dusk], i * 4);
    kinds[i] = kind;
    rider[i] = rides;
    dirty = true;
    return i;
  }
  for (let i = 0, k = 0; i < sites.length; i += 4, k += 4) {
    const x = sites[i] / 20, y = sites[i + 1] / 40, z = sites[i + 2] / 20, s = sites[i + 3] / 1000;
    if (keepClear.some((c) => Math.hypot(c[0] - x, c[2] - z) < c[3] + s * 1.3 && c[1] - y > -14 && c[1] - y < s * 3 + c[3])) continue;
    add(x, y, z, s, looks[k], { sky: 0.30 + 0.85 * looks[k + 1] / 255, tint: looks[k + 2] / 255, dusk: looks[k + 3] / 255 });
  }
  for (let i = 0; i < lianas.length; i += 5) {
    const x = lianas[i] / 20, y = lianas[i + 1] / 20, z = lianas[i + 2] / 20, low = ground(x + lianas[i + 3] / 250, z + lianas[i + 4] / 250), L = clamp(10 + r() * r() * 46, 8, Math.max(8, y - low - 4));
    add(x, y, z, L, r() < 0.4 ? KIND.LIANA : KIND.LIANAS, { lean: 0.02, sky: 0.7 });
  }

  // ================================================================ the meshes
  const inst = (g, name, cap) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const crowd = (name, cap, material, order = 0.5) => {
    const src = pack.geo[name], seg = /_mid|palm|tall|liana/.test(name) ? 1 : /^bush$|bough/.test(name) ? 5 : 2, g = keep(new THREE.InstancedBufferGeometry());
    g.setIndex(src.index);
    for (const k of ['position', 'aN', 'aC', 'aU']) if (src.attributes[k]) g.setAttribute(k, src.attributes[k]);
    if (!src.attributes.aU) g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, material), o = m.userData = { name, cap, n: 0, a: inst(g, 'iA', cap), q: inst(g, 'iQ', cap), c: inst(g, 'iC', cap), tris: src.userData.tris, box: src.boundingBox };
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.renderOrder = order;
    m.onBeforeRender = (renderer, scene, eye) => {
      material.uniforms.uQ.value.copy(src.userData.q);
      if (material.uniforms.uSeg) material.uniforms.uSeg.value = seg;
      m.material.uniformsNeedUpdate = true;
      // the lake as a mirror (post.js draws the world a second time with a camera of its own): there everybody stands in his plainest form
      if (material === mat) g.instanceCount = eye === cam ? o.n : o.plain ? o.n + o.extra : 0;
    };
    o.plain = PLAIN.has(name);
    o.extra = 0;
    /** also: only for the mirror, behind the ones that are really there */
    o.put = (i, also) => {
      if (o.n + o.extra >= cap) return;
      const k = (also ? o.n + o.extra++ : o.n++) * 4;
      for (let j = 0, s = i * 4; j < 4; j++) { o.a.array[k + j] = A[s + j]; o.q.array[k + j] = Q[s + j]; o.c.array[k + j] = C[s + j]; }
    };
    /** from: only what stands behind this number has changed */
    o.done = (from = 0) => {
      g.instanceCount = o.n;
      m.visible = o.n + o.extra > 0;
      if (o.n + o.extra > from) for (const b of [o.a, o.q, o.c]) { b.clearUpdateRanges(); b.addUpdateRange(from * 4, (o.n + o.extra - from) * 4); b.needsUpdate = true; }
    };
    return m;
  };
  const pools = {};
  Object.entries(MESHES).forEach(([name, cap], i) => { pools[name] = crowd(name, cap, mat, name.includes('_') || name === 'micro' ? 0.7 + i * 0.001 : 0.05 + i * 0.001); own.group.add(pools[name]); });
  lens.alphaToCoverage = true;      // clean edges for the leaves cut out in the glass
  const first = crowd('bush_far', 1, lens);      // never in the picture: for the warm-up, so that nothing has to be compiled when the glass comes up
  first.geometry.instanceCount = 1;
  first.visible = false;
  own.group.add(first);
  // shadows: everything that stands still in one go (drawn once), what rides on something in a second set
  const SHADE = [['crownA_far', [0, 4]], ['crownB_far', [1]], ['palm_far', [2]], ['bush_far', [3]], ['tall_far', [5]], ['lianas', [6, 7]]];
  const sets = ['still', 'moving'].map((which) => SHADE.map(([name, of]) => {
    const m = crowd(name, which === 'still' ? 4200 : 420, depth);
    m.userData.of = of;
    own.shadowOf(m, which);
    return m;
  }));
  let loose = false;   // does the hill move just now?
  const moves = (i) => rider[i] === 2 || rider[i] === 1 && loose;
  let movers = [];
  /** the shadows of what moves */
  function reshade() {
    for (const m of sets[1]) {
      const o = m.userData;
      o.n = 0;
      for (const i of movers) if (o.of.includes(kinds[i]) && A[i * 4 + 3] > 0) o.put(i);
      o.done();
    }
  }
  // and of what stands still: 660,000 triangles for the whole valley. core.js (drawStill) asks for all of them or for a strip of the big map
  const across = (i, side) => { const k = i * 4, c = shadow.area.at; return (A[k] - c.x) * side.x + (A[k + 1] - c.y) * side.y + (A[k + 2] - c.z) * side.z; };
  shadow.crowd = {
    /** borders of the strips, across the map from edge to edge: each holds about as many triangles as the others */
    edges(side, many = 10) {
      const cost = {}, rows = [], half = shadow.area.half, out = [-half];
      for (const m of sets[0]) for (const kind of m.userData.of) cost[kind] = m.userData.tris;
      let sum = 0, run = 0;
      for (let i = 0; i < n; i++) if (!moves(i) && A[i * 4 + 3] > 0 && cost[kinds[i]]) { const v = across(i, side); if (Math.abs(v) < half) { rows.push([v, cost[kinds[i]]]); sum += cost[kinds[i]]; } }
      rows.sort((a, b) => a[0] - b[0]);
      for (const [v, c] of rows) { run += c; if (run > sum * out.length / many && out.length < many) out.push(v); }
      out.push(half);
      return out;
    },
    /** puts the plants between two borders into the still set, or all of them */
    show(side, lo = -1e9, hi = 1e9) {
      const flat = Math.sqrt(Math.max(0, 1 - side.y * side.y));
      for (const m of sets[0]) {
        // from foot to tip and to both sides, for size 1; standing plants lean a little
        const o = m.userData, b = o.box, wide = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) * 1.1 + 0.08 * (b.max.y - b.min.y), foot = Math.min(b.min.y * side.y, b.max.y * side.y) - wide * flat, tip = Math.max(b.min.y * side.y, b.max.y * side.y) + wide * flat;
        o.n = 0;
        let nth = 0;
        for (let i = 0; i < n; i++) {
          const s = A[i * 4 + 3];
          if (s <= 0 || moves(i) || !o.of.includes(kinds[i])) continue;
          if (++nth > o.cap) break;      // the list is full (231 of 4,431 crowns): strip by strip the same ones stay without a shadow as in one go
          const v = across(i, side);
          if (v + s * tip >= lo && v + s * foot <= hi) o.put(i);
        }
        o.done();
      }
    }
  };
  const at = new THREE.Vector3();
  const mirrored = [], FAR = ['crownA_far', 'crownB_far', 'palm_far', 'bush_far', 'crownA_far', 'tall_far'];
  let last = -1, wait = 0, moved = false, z = 1, glassNow = 0;
  /** puts plant i into the mesh its size on the screen deserves */
  function pick(i) {
    const k = i * 4, P = cam.position, e = cam.matrixWorld.elements, s = A[k + 3], x = A[k] - P.x, y = A[k + 1] - P.y, w = A[k + 2] - P.z;
    if (s <= 0 || x * e[8] + y * e[9] + w * e[10] > s * 5) return;   // behind the eye
    const kind = kinds[i], h = TALL[kind] * s, d = Math.sqrt(x * x + y * y + w * w), size = h / (d * z) * (glassNow && kind === KIND.TALL ? 4 : 1), steps = STEPS[kind];
    if (size < steps[steps.length - 1][1]) return;
    at.set(A[k], A[k + 1] + h * (kind > 5 ? -0.5 : 0.5), A[k + 2]);
    if (!core.seen(at, h * 0.75 + s * 0.6, glassNow)) return;
    let j = 0;
    while (size < steps[j][1] || pools[steps[j][0]].userData.n >= pools[steps[j][0]].userData.cap && j < steps.length - 1) j++;
    pools[steps[j][0]].userData.put(i);
    if (tier.mirror && !PLAIN.has(steps[j][0]) && kind !== KIND.PALM && kind !== KIND.BUSH && kind < 5) mirrored.push(i, kind);
  }
  /** picks what is in the picture: everything a few times a second, what moves every time. glass: half angle of the scope, 0 without it */
  function look(glass, frame) {
    uGlass.value = glass ? 1 : 0;
    for (const m of [...Object.values(pools), ...(giant || [])]) if (m.isMesh) m.material = glass ? lens : mat;
    lookGiant(glass);
    if (dirty) {
      movers = [];
      for (let i = 0; i < n; i++) if (moves(i)) movers.push(i);
      reshade();
      shadow.stale = true;
    } else if (moved) reshade();
    z = 2 * Math.tan(cam.fov * Math.PI / 360) / clamp(tier.trees * (core.view.tall ? 1.05 : 0.80), 0.4, 1);
    glassNow = glass;
    if (dirty || glass !== last || --wait <= 0) {
      last = glass; wait = 6;
      mirrored.length = 0;
      for (const k in pools) pools[k].userData.n = pools[k].userData.extra = 0;
      for (let i = 0; i < n; i++) if (!moves(i)) pick(i);
      for (const k in pools) pools[k].userData.fixed = pools[k].userData.n;
      for (const i of movers) pick(i);
      for (let k = 0; k < mirrored.length; k += 2) pools[FAR[mirrored[k + 1]]].userData.put(mirrored[k], true);
      for (const k in pools) pools[k].userData.done();
    } else if (moved) {
      for (const k in pools) { pools[k].userData.n = pools[k].userData.fixed; pools[k].userData.extra = 0; }
      for (const i of movers) pick(i);
      for (const k in pools) { const o = pools[k].userData; o.done(o.fixed); }
    }
    dirty = moved = false;
  }
  /** the giant is looked at every picture: it is only one */
  function lookGiant(glass) {
    if (!giant) return;
    const see = core.seen(giant.at, giant.r, glass), close = giant.at.distanceTo(cam.position) * U.uPix.value * core.view.DPR / tier.near < 0.5;
    giant[0].visible = see && close;
    giant[1].visible = see && !close;
  }

  // ================================================================ ferns on the ledge, an arm's length from the eye
  const ferns = crowd('fern', 12, handMat, -7);
  own.group.add(ferns);
  /** list: [x, y, z, size, turn, lean] in metres from the rifle's swivel */
  function plantLedge(list, pivot) {
    const o = ferns.userData;
    o.n = 0;
    for (const [x, y, z, s, t, l = 0] of list) {
      Q1.setFromEuler(new THREE.Euler(l, t, 0, 'YXZ'));
      const k = o.n++ * 4;
      o.a.array.set([pivot.x + x, pivot.y + y, pivot.z + z, s], k);
      o.q.array.set([Q1.x, Q1.y, Q1.z, Q1.w], k);
      o.c.array.set([r(), 1, 3, 1], k);
    }
    o.done();
  }

  // ================================================================ one great tree, in two degrees of detail
  let giant = null;
  function monument([near, far_], x, y, z, tall) {
    giant = [near, far_].map((name) => {
      const m = crowd(name, 1, mat, 0.6), o = m.userData;
      o.a.array.set([x, y, z, 1]); o.q.array.set([0, 0, 0, 1]); o.c.array.set([0.4, 1, 9, 1]);
      o.n = 1; o.done();
      own.group.add(m);
      return m;
    });
    const s = crowd(far_, 1, depth), o = s.userData;
    o.a.array.set([x, y, z, 1]); o.q.array.set([0, 0, 0, 1]);
    o.n = 1; o.done();
    own.shadowOf(s, 'still');
    giant.at = new THREE.Vector3(x, y + tall * 0.5, z);
    giant.r = tall;
  }

  return {
    mat, leafTex, monument, uGlass, uRing, uGust, uDusk, uFresh, add, look, plantLedge, ferns, A, Q, C, pools, get count() { return n; },
    /** moves plant i. s: new size, 0 hides it */
    set(i, x, y, z, q, s) {
      const k = i * 4;
      A[k] = x; A[k + 1] = y; A[k + 2] = z;
      if (q) { Q[k] = q.x; Q[k + 1] = q.y; Q[k + 2] = q.z; Q[k + 3] = q.w; }
      if (s != null) A[k + 3] = s;
      if (moves(i)) moved = true;
      else dirty = true;
    },
    /** the hill begins to move (true) or lies still again (false) */
    loosen(yes) { loose = yes; dirty = true; },
    /** a cut in the film: pick again at once */
    again() { wait = 0; },
    tris: () => Object.values(pools).reduce((s, m) => s + m.userData.n * m.userData.tris, 0),
  };
}
