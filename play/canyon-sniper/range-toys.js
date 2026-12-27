// The workshop of the range: everything that rings, bursts or flies there is turned out of a few lines of numbers, so it needs no files.
// Shape: builds a mesh from turned and swept surfaces. createToys: one material for bronze, clay, paper, glass, silk, rubber and ice, drawn by the dozen (one draw per kind); ropes; coloured stars; rings that show a sound; shards and scraps.
import * as THREE from 'three';
import { TAU, clamp, rng } from './core.js';
import { ENV } from './metal.js';
import { PREMUL } from './fx.js';

/** what a surface is made of; a is its first colour, b its second (where `tint` is over one half) */
export const MAT = { BRONZE: 0, GOLD: 1, CLAY: 2, PAPER: 3, GLASS: 4, WOOD: 5, SILK: 6, RUBBER: 7, FRUIT: 8, ICE: 9, LIGHT: 10, IRON: 11, STEEL: 12 };

// ================================================================ shapes
const val = (f, u, v) => typeof f === 'function' ? f(u, v) : f;
export class Shape {
  P = []; N = []; C = []; U = []; I = [];
  /** a sheet of nu x nv squares. f(u, v) -> [x, y, z]; closed: u = 1 meets u = 0. shade (1 = open to the light), tint, sway (how far it flutters, 1 = its own size): numbers or functions of u, v */
  grid(nu, nv, f, { mat = 0, tint = 0, shade = 1, sway = 0, closed = true, flip = false } = {}) {
    const { P, N, C, U, I } = this, base = P.length / 3, w = nu + 1, q = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) q.push(f(i / nu, j / nv));
    const at = (i, j) => q[clamp(j, 0, nv) * w + (closed ? (i + nu) % nu : clamp(i, 0, nu))];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = q[j * w + i], a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
      // at a pole the ring has no width: there the next ring tells
      let x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2];
      if (x1 * x1 + y1 * y1 + z1 * z1 < 1e-9) { const k = j < nv / 2 ? j + 1 : j - 1, e = at(i - 1, k), g = at(i + 1, k); x1 = g[0] - e[0]; y1 = g[1] - e[1]; z1 = g[2] - e[2]; }
      const x2 = d[0] - c[0], y2 = d[1] - c[1], z2 = d[2] - c[2], s = flip ? -1 : 1;
      let nx = (y1 * z2 - z1 * y2) * s, ny = (z1 * x2 - x1 * z2) * s, nz = (x1 * y2 - y1 * x2) * s;
      const l = Math.hypot(nx, ny, nz) || 1;
      P.push(p[0], p[1], p[2]);
      N.push(-nx / l, -ny / l, -nz / l);
      U.push(i / nu, j / nv);
      C.push(val(shade, i / nu, j / nv) * 255, mat, val(tint, i / nu, j / nv) * 255, val(sway, i / nu, j / nv) * 255);
      if (i < nu && j < nv) { const o = base + j * w + i; I.push(o, o + 1, o + w, o + 1, o + w + 1, o + w); }
    }
    return this;
  }
  /** turned around y. line: [[radius, height], ...] from below upwards on the outside; round: soft between the points (Catmull-Rom), else every corner is kept by its own `turn`. lobes, deep: melon ribs */
  turn(line, { n = 28, steps = 3, lobes = 0, deep = 0, sharp = 1, ...o } = {}) {
    const m = line.length - 1, pt = (i) => line[clamp(i, 0, m)], nv = m * steps;
    const along = (v, k) => { const x = v * m, i = Math.min(m - 1, Math.floor(x)), f = x - i, a = pt(i - 1)[k], b = pt(i)[k], c = pt(i + 1)[k], d = pt(i + 2)[k]; return steps < 2 ? b + (c - b) * f : 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
    return this.grid(n, nv, (u, v) => { const a = u * TAU, r = Math.max(0, along(v, 0)) * (lobes ? 1 - deep * Math.abs(Math.sin(a * lobes / 2)) ** sharp : 1); return [Math.cos(a) * r, along(v, 1), Math.sin(a) * r]; }, o);
  }
  /** a round bar through points. r: number or function of the way along it (0..1) */
  bar(pts, r, { n = 7, steps = 4, ...o } = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), nv = Math.max(1, (pts.length - 1) * steps), fr = c.computeFrenetFrames(nv, false), p = new THREE.Vector3();
    return this.grid(n, nv, (u, v) => { const j = Math.round(v * nv), a = u * TAU, k = val(r, v), A = fr.normals[j], B = fr.binormals[j]; c.getPoint(v, p); return [p.x + (A.x * Math.cos(a) + B.x * Math.sin(a)) * k, p.y + (A.y * Math.cos(a) + B.y * Math.sin(a)) * k, p.z + (A.z * Math.cos(a) + B.z * Math.sin(a)) * k]; }, o);
  }
  /** takes another shape into this one, moved by a matrix */
  put(s, m = new THREE.Matrix4()) {
    const V = new THREE.Vector3(), base = this.P.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < s.P.length; i += 3) { V.set(s.P[i], s.P[i + 1], s.P[i + 2]).applyMatrix4(m); this.P.push(V.x, V.y, V.z); V.set(s.N[i], s.N[i + 1], s.N[i + 2]).applyMatrix3(nm).normalize(); this.N.push(V.x, V.y, V.z); }
    this.C.push(...s.C); this.U.push(...s.U); for (const i of s.I) this.I.push(i + base);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(this.N.map((x) => Math.round(x * 127))), 3, true));
    g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(this.C.map((x) => Math.round(clamp(x, 0, 255)))), 4, false));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(this.U, 2));
    g.setIndex(this.I);
    g.userData = { q: new THREE.Vector4(0, 0, 0, 1), us: 1, tris: this.I.length / 3 };
    return g;
  }
}
/** a matrix from place, turn (axis, angle) and size */
export const at = (x = 0, y = 0, z = 0, axis = null, a = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), axis ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), a) : new THREE.Quaternion(), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));

// ================================================================ the material
const TOY_VS = /* glsl */`
    uniform float uWind; in vec3 aN; in vec4 aC; in vec2 aU; in vec4 iA, iB, iC;   // iA: colour, light from inside. iB: colour, flash. iC: other material (or -1), seed, how much of it is there, spare
    out vec3 vP, vN, vL, vO; out vec2 vU; out vec4 vC; flat out vec4 vA, vB, vM; flat out float vS;
    void main() {
      vec3 p = position; float sw = aC.a / 255.;
      if (sw > 0.) { float t = uTime * 3.3 + iC.y * 40.; p.x += sin(t + p.y * 1.9) * sw * .55 + uWind * sw * .10; p.z += sin(t * .83 + p.y * 2.6 + p.x) * sw * .7; p.y += abs(uWind) * sw * .035; }   // cloth in the wind
      vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz; vL = position; vO = aN; vU = aU; vA = iA; vB = iB; vM = iC;
      vC = vec4(aC.r / 255., aC.g, aC.b / 255., 0.); vS = length(instanceMatrix[1].xyz);
      vN = mat3(instanceMatrix) * aN;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;
const TOY_FS = ENV + /* glsl */`
    in vec3 vP, vN, vL, vO; in vec2 vU; in vec4 vC; flat in vec4 vA, vB, vM; flat in float vS;
    vec3 dent(vec3 N, vec2 s, float k) { vec3 T = normalize(cross(vec3(.02, 1., .03), N)), B = cross(N, T); return normalize(N + (T * s.x + B * s.y) * k); }
    void main() {
      vec3 V = normalize(uCam - vP), N = normalize(vN); float face = dot(N, V), ao = vC.r, tint = smoothstep(.45, .55, vC.b), seed = vM.y, glow = vA.a, px = length(uCam - vP) * uPix / vS;
      int m = int((vM.x >= 0. ? vM.x : vC.g) + .5);
      if (face < 0.) { N = -N; face = -face; ao *= m == 6 || m == 3 ? .9 : .6; }
      if (vM.z < .999 && texture(uNoise, vL.xy * .37 + vL.z * .21 + seed).r * .8 + .1 > vM.z) discard;
      vec3 A = vA.rgb, B = vB.rgb, alb = mix(A, B, tint), col, add = vec3(0.); float metal = 0., rough = .5;
      vec2 g = abs(vO.z) > .55 ? vL.xy : vec2(atan(vL.x, vL.z) * 1.2, vL.y);
      vec4 n = texture(uNoise, g * .31 + seed), f = texture(uNoise, g * 1.13 + seed * 3.);
      float near = smoothstep(.10, .02, px), back = max(-dot(N, uSun), 0.), sun = 0.;
      bool thin = m == 3 || m == 6 || m == 7 || m == 9;
      if (dot(N, uSun) > 0. || thin) sun = sunAt(vP + (thin ? uSun * vS * 1.3 : vec3(0.)), N, 1.) * cloudShade(vP);
      if (m == 0) {   // bronze, beaten by hand: dents, a green skin in the hollows, bright where hands and mallets have been; its second colour is enamel
        N = dent(N, (n.ba - .5) * .55 + (f.ba - .5) * .35 * near, .55); metal = .96;
        float old = smoothstep(.55, 1.1, (1. - ao) * 1.3 + n.r * .55 - .1);
        alb = mix(A * (.82 + .4 * f.r), vec3(.085, .235, .205), old * .72); metal -= old * .6; rough = mix(.24, .62, old) + .12 * f.r;
        alb = mix(alb, B * (.75 + .4 * n.r), tint); metal *= 1. - .85 * tint; rough = mix(rough, .30, tint);
      } else if (m == 1) {   // gold: a glint runs over it again and again
        N = dent(N, (n.ba - .5) * .4, .35); alb = vec3(1., .69, .21) * (.92 + .16 * f.r); metal = 1.; rough = .13 + .1 * f.r;
        add = vec3(1.5, .95, .30) * (.10 + pow(sat(sin(uTime * 2.6 - (vL.x + vL.y * .7) * 1.4 + seed)), 18.) * 1.5) * max(glow, .35);
      } else if (m == 2) {   // glazed clay
        alb *= .84 + .30 * n.r; alb = mix(alb, alb * .55, smoothstep(.62, .75, f.r) * near * .5); rough = .30 + .25 * f.r; N = dent(N, f.ba - .5, .10 * near);
      } else if (m == 3) {   // paper over thin ribs, with a flame inside
        float rib = abs(fract(vU.y * 11.) - .5) * 2., seam = abs(fract(vU.x * 8.) - .5) * 2., crease = smoothstep(.80, .98, rib) + smoothstep(.93, .995, seam) * .6;
        alb *= .90 + .2 * n.r; alb *= 1. - .35 * crease; rough = .85;
        float flame = 1.25 - .85 * smoothstep(.0, 1., vU.y); float core = flame * (.45 + .75 * face * face); add = (alb * (.35 + .65 * alb) * vec3(1.15, 1., .8) * (core + .22) + mix(vec3(1., .62, .26), alb, .35) * core * core * .42) * glow * (1. - .55 * crease) * (.93 + .07 * sin(uTime * 9. + seed * 40.));
        add += alb * uSunCol * back * sun * .34;
      } else if (m == 4) {   // blown glass: the world stands small and coloured in it
        vec3 r = refract(-V, N, .78), T = pow(max(A, .012), vec3(.55 + 1.5 * (1. - face)));
        N = dent(N, n.ba - .5, .10); gF0 = .085; add = envAt(r, .03) * T * .92 + A * glow * (.14 + 1.35 * face * face * face) + uSunCol * T * pow(max(dot(r, uSun), 0.), 14.) * sun * .8;
        alb = vec3(.0); rough = .05; if (tint > .5) { alb = B; add *= .12; rough = .6; }
      } else if (m == 5) { alb *= .60 + .65 * texture(uNoise, vec2(vU.x * 1.7 + seed, vU.y * .23)).r; rough = .82; }   // wood, cork, rope
      else if (m == 6) {   // silk
        N = dent(N, vec2(sin(vU.x * 75. + seed * 9.) * .10, 0.) + (n.ba - .5) * .4, .6); alb *= .92 + .16 * f.r; rough = .55; add = alb * uSunCol * back * sun * .62 + alb * uAmbSky * .22 + alb * glow;
      } else if (m == 7) {   // rubber, stretched thin: light goes through it
        rough = .15; alb *= .95; float rim = pow(1. - face, 2.); add = alb * alb * (uSunCol * (back * .55 + .10 * rim) * sun + uAmbSky * .35) + alb * glow;
      } else if (m == 8) {   // fruit
        alb = mix(A, B, smoothstep(.15, .85, vU.y + (n.r - .5) * .7)); alb *= 1. - .35 * smoothstep(.60, .72, f.r) * near; rough = .28 + .2 * n.r; add = alb * glow;
      } else if (m == 9) {   // ice with light in it
        N = dent(N, (n.ba - .5) + (f.ba - .5) * .5 * near, .30); float w = smoothstep(.40, .75, n.r * .6 + f.r * .4);
        alb = mix(A, vec3(.86, .93, .97), w * .6); rough = .10 + .25 * w; vec3 r = refract(-V, N, .80); add = envAt(r, .25) * mix(A, vec3(1.), .15) * .55 + A * uSunCol * (back * .30 + .05) * sun + A * glow * (.30 + 1.1 * face) + vec3(.9, 1., 1.) * glow * pow(face, 5.) * .35; alb *= .35;
      } else if (m == 10) { o = vec4(haze(alb * glow * (1. + 1.6 * face * face), vP), 1.); return; }
      else if (m == 11) { alb *= .75 + .4 * n.r; metal = .55; rough = .52; }
      else { metal = 1.; N = dent(N, n.ba - .5, .22); rough = .26 + .16 * f.r; }   // polished steel
      col = surface(N, V, alb, metal, rough, ao, sun, vP) + (alb + .03) * bang(vP, N) * ao + add;
      col += vB.a * (alb * .8 + .2) * vec3(2.6, 1.9, 1.0) * (.35 + .9 * pow(1. - face, 1.5));
      o = vec4(haze(col, vP), 1.);
    }
  `;

export function createToys(G, own) {
  const { core, place } = G, { tier, cam } = core, R = rng(91), V = new THREE.Vector3(), Q = new THREE.Quaternion(), W = new THREE.Vector3(), M = new THREE.Matrix4(), S3 = new THREE.Vector3(), uWind = { value: 0 };
  const mat = own.shader({ side: THREE.DoubleSide, uniforms: { uWind }, vertexShader: TOY_VS, fragmentShader: TOY_FS }), depth = core.shadow.caster(new THREE.BufferGeometry()).material, kinds = {};
  const dyn = (g, name, max, size = 4) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const send = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };

  /** a kind of toy, at most `max` of them at a time */
  function kind(name, shape, max, { shadow = true } = {}) {
    const g = own.keep(shape.build()), m = own.keep(new THREE.InstancedMesh(g, mat, max)), a = dyn(g, 'iA', max), b = dyn(g, 'iB', max), c = dyn(g, 'iC', max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    own.add(m, 0.5);
    let cast = null;
    if (shadow) {
      cast = own.keep(new THREE.InstancedMesh(g, depth, max));
      cast.instanceMatrix = m.instanceMatrix;
      cast.frustumCulled = false;
      cast.onBeforeRender = () => { depth.uniforms.uQ.value.set(0, 0, 0, 1); depth.uniformsNeedUpdate = true; };
      own.shadowOf(cast);
    }
    kinds[name] = { m, cast, a, b, c, max, list: [] };
  }
  /** one toy: change its fields at any time. p place, q turn, s size (number or Vector3), a, b colours, glow, flash, mat (another material than the shape says), show 0..1 (it crumbles) */
  function add(name, o = {}) {
    const h = { on: true, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, a: [1, 1, 1], b: [1, 1, 1], glow: 0, flash: 0, mat: -1, seed: R(), show: 1, ...o };
    kinds[name].list.push(h);
    return h;
  }

  // ---------------------------------------------------------------- ropes and strings: always turned to the eye, never thinner than a point
  const NL = 72, SEG = 8, lines = [], LP = new Float32Array(NL * (SEG + 1) * 6), LT = new Float32Array(NL * (SEG + 1) * 6), LC = new Float32Array(NL * (SEG + 1) * 8), lineGeo = own.keep(new THREE.BufferGeometry());
  {
    const I = [];
    for (let l = 0; l < NL; l++) for (let i = 0; i < SEG; i++) { const k = (l * (SEG + 1) + i) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    for (const [n, arr, s] of [['position', LP, 3], ['aT', LT, 3], ['aS', LC, 4]]) { const a = new THREE.BufferAttribute(arr, s); a.setUsage(THREE.DynamicDrawUsage); lineGeo.setAttribute(n, a); }
    lineGeo.setIndex(I);
    lineGeo.setDrawRange(0, 0);
  }
  const lineMesh = own.add(new THREE.Mesh(lineGeo, own.shader({ side: THREE.DoubleSide, vertexShader: `
    in vec3 aT; in vec4 aS; out vec3 vP, vT, vK; out float vS;
    void main() { vec3 v = position - uCam; float D = length(v), w = max(abs(aS.w), .85 * D * uPix); vT = normalize(aT + 1e-5); vP = position + normalize(cross(vT, v)) * sign(aS.w) * w; vS = sign(aS.w); vK = aS.rgb; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }
  `, fragmentShader: /* glsl */`
    in vec3 vP, vT, vK; in float vS;
    void main() { vec3 V = normalize(uCam - vP), s = normalize(cross(vT, V)), N = normalize(V * sqrt(max(1. - vS * vS, 0.)) + s * vS); float nl = max(dot(N, uSun), 0.), sun = nl > 0. ? sunAt(vP, N, 1.) * cloudShade(vP) : 0.;
      o = vec4(haze(vK * (.75 + .4 * fract(dot(vP, vT) * 1.3 + vS * .4)) * (uSunCol * nl * sun + uAmbSky * (.7 + .4 * N.y) + uBounce * .12), vP), 1.); }
  ` })), 0.45);
  /** a rope from a to b (live vectors). sag: metres it hangs through, r: half its thickness */
  const line = (a, b, o = {}) => { const l = { on: true, a, b, sag: 0, r: 0.12, col: [0.16, 0.12, 0.09], ...o }; lines.push(l); return l; };
  function flushLines() {
    let k = 0;
    for (const l of lines) {
      if (!l.on || k >= NL) continue;
      const o = k++ * (SEG + 1);
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG, x = l.a.x + (l.b.x - l.a.x) * t, y = l.a.y + (l.b.y - l.a.y) * t - l.sag * 4 * t * (1 - t), z = l.a.z + (l.b.z - l.a.z) * t, dy = l.b.y - l.a.y - l.sag * 4 * (1 - 2 * t);
        for (let s = 0; s < 2; s++) { const j = (o + i) * 2 + s; LP[j * 3] = x; LP[j * 3 + 1] = y; LP[j * 3 + 2] = z; LT[j * 3] = l.b.x - l.a.x; LT[j * 3 + 1] = dy; LT[j * 3 + 2] = l.b.z - l.a.z; LC[j * 4] = l.col[0]; LC[j * 4 + 1] = l.col[1]; LC[j * 4 + 2] = l.col[2]; LC[j * 4 + 3] = s ? l.r : -l.r; }
      }
    }
    lineGeo.setDrawRange(0, k * SEG * 6);
    lineMesh.visible = k > 0;
    for (const n of ['position', 'aT', 'aS']) send(lineGeo.attributes[n], k * (SEG + 1) * 2);
  }

  // ---------------------------------------------------------------- stars: coloured sparks that hang, twinkle and go out
  const NS = 900, st = { p: new Float32Array(NS * 3), v: new Float32Array(NS * 3), c: new Float32Array(NS * 3), life: new Float32Array(NS), full: new Float32Array(NS), w: new Float32Array(NS), g: new Float32Array(NS), d: new Float32Array(NS), next: 0 };
  const starGeo = own.keep(new THREE.InstancedBufferGeometry());
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  starGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const sA = dyn(starGeo, 'aA', NS), sB = dyn(starGeo, 'aB', NS), sC = dyn(starGeo, 'aK', NS, 3), GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  starGeo.instanceCount = 0;
  const starMesh = own.add(new THREE.Mesh(starGeo, own.shader({ ...GLOW, side: THREE.DoubleSide, vertexShader: `
    in vec4 aA, aB; in vec3 aK; out vec2 vU; flat out vec3 vK;
    void main() { vec3 c = aA.xyz, d = c - uCam; float D = length(d), w = max(aB.w, 1.15 * D * uPix), l = length(aB.xyz); vec3 t = l > .5 ? aB.xyz / l : vec3(0., 1., 0.), s = normalize(cross(t, d)); t = normalize(cross(d, s)); vU = position.xy;
      vK = aK * aA.w * min(1., aB.w / (1.15 * D * uPix) + .35); vec3 p = c + s * position.x * w + t * (position.y * (w + l * .075) - l * .05); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }
  `, fragmentShader: 'in vec2 vU; flat in vec3 vK; void main() { float r = length(vU); if (r > 1.) discard; float k = 1. - r; o = vec4(vK * (k * k + 1.6 * pow(k, 6.)), 0.); }' })), 12);
  /** one star. rgb may go beyond 1; g: how strongly it falls, d: how soon the air stops it */
  function star(x, y, z, vx, vy, vz, rgb, life, w = 0.3, g = 5, d = 1.1) {
    const i = st.next, k = i * 3; st.next = (i + 1) % NS;
    st.p[k] = x; st.p[k + 1] = y; st.p[k + 2] = z; st.v[k] = vx; st.v[k + 1] = vy; st.v[k + 2] = vz; st.c[k] = rgb[0]; st.c[k + 1] = rgb[1]; st.c[k + 2] = rgb[2];
    st.life[i] = st.full[i] = life; st.w[i] = w; st.g[i] = g; st.d[i] = d;
  }
  /** a ball of stars, as fireworks do it */
  function peony(p, rgb, { n = 90, speed = 30, life = 1.7, w = 0.45, g = 6, d = 1.5, second = null } = {}) {
    n = Math.round(n * Math.min(1, tier.many + 0.12));
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y), s = speed * (0.86 + 0.22 * R());
      star(p.x, p.y, p.z, Math.cos(a) * r * s, y * s, Math.sin(a) * r * s, second && i % 3 === 0 ? second : rgb, life * (0.7 + 0.5 * R()), w, g, d);
    }
  }
  function starsStep(w) {
    let n = 0; const a = sA.array, b = sB.array, c = sC.array;
    for (let i = 0; i < NS; i++) {
      if (st.life[i] <= 0) continue;
      st.life[i] -= w;
      const k = i * 3, dr = Math.exp(-st.d[i] * w), f = st.life[i] / st.full[i];
      st.v[k] *= dr; st.v[k + 1] = st.v[k + 1] * dr - st.g[i] * w; st.v[k + 2] *= dr;
      st.p[k] += st.v[k] * w; st.p[k + 1] += st.v[k + 1] * w; st.p[k + 2] += st.v[k + 2] * w;
      if (f <= 0) continue;
      const j = n++ * 4, tw = f < 0.45 ? 0.55 + 0.45 * Math.sin(i * 7.1 + st.life[i] * 34) : 1;
      a[j] = st.p[k]; a[j + 1] = st.p[k + 1]; a[j + 2] = st.p[k + 2]; a[j + 3] = Math.min(1, f * 1.7) * tw; b[j] = st.v[k]; b[j + 1] = st.v[k + 1]; b[j + 2] = st.v[k + 2]; b[j + 3] = st.w[i];
      c[j / 4 * 3] = st.c[k]; c[j / 4 * 3 + 1] = st.c[k + 1]; c[j / 4 * 3 + 2] = st.c[k + 2];
    }
    starGeo.instanceCount = n; starMesh.visible = n > 0;
    send(sA, n); send(sB, n); send(sC, n);
  }

  // ---------------------------------------------------------------- rings: a sound one can see
  const NR = 28, rings = Array.from({ length: NR }, () => ({ t: 9, life: 1, p: new THREE.Vector3(), r0: 1, r1: 10, rgb: [1, 1, 1], q: new THREE.Quaternion(), thick: 0.1 })), ringGeo = own.keep(new THREE.InstancedBufferGeometry());
  let ringNext = 0;
  ringGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  ringGeo.setIndex([0, 1, 2, 0, 2, 3]);
  ringGeo.instanceCount = 0;
  const rA = dyn(ringGeo, 'aA', NR), rB = dyn(ringGeo, 'aB', NR), rC = dyn(ringGeo, 'aK', NR);
  const ringMesh = own.add(new THREE.Mesh(ringGeo, own.shader({ ...GLOW, side: THREE.DoubleSide, vertexShader: `
    in vec4 aA, aB, aK; out vec2 vU; flat out vec4 vK; out vec3 vP;
    void main() { vec3 p = vec3(position.xy * aA.w, 0.); p += 2. * cross(aB.xyz, cross(aB.xyz, p) + aB.w * p); vP = p + aA.xyz; vU = position.xy; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }
  `, fragmentShader: 'in vec2 vU; flat in vec4 vK; in vec3 vP; void main() { float r = length(vU), w = max(vK.a, fwidth(r) * 1.4), e = exp(-pow((r - .94) / w, 2.) * 2.) + .16 * smoothstep(.45, .94, r) * step(r, .94); if (r > 1. || e < .01) discard; o = vec4(vK.rgb * e, 0.); }' })), 11);
  /** a ring that runs out from p. q: how its plane lies (none: towards the eye) */
  function ring(p, r0, r1, rgb, life = 1.1, { q = null, thick = 0.05 } = {}) {
    const o = rings[ringNext++ % NR]; o.t = 0; o.life = life; o.p.copy(p); o.r0 = r0; o.r1 = r1; o.rgb = rgb; o.thick = thick;
    if (q) o.q.copy(q); else o.q.copy(cam.quaternion);
  }
  function ringsStep(w) {
    let n = 0;
    for (const o of rings) {
      o.t += w; const k = o.t / o.life; if (k >= 1) continue;
      const j = n++ * 4, e = 1 - (1 - k) ** 2.4, f = (1 - k) ** 1.6;
      rA.array.set([o.p.x, o.p.y, o.p.z, o.r0 + (o.r1 - o.r0) * e], j); rB.array.set([o.q.x, o.q.y, o.q.z, o.q.w], j); rC.array.set([o.rgb[0] * f, o.rgb[1] * f, o.rgb[2] * f, o.thick * (0.5 + e)], j);
    }
    ringGeo.instanceCount = n; ringMesh.visible = n > 0; send(rA, n); send(rB, n); send(rC, n);
  }

  // ---------------------------------------------------------------- pieces: hard shards that fall and bounce, light scraps that sail down
  const NB = 150, bits = [];
  kind('shard', new Shape().grid(5, 3, (u, v) => { const a = u * TAU, r = [0, 0.62, 0.50, 0][Math.round(v * 3)] * (0.75 + 0.35 * Math.sin(a * 2 + 1)); return [Math.cos(a) * r, (v - 0.5) * 0.22 + r * r * 0.35, Math.sin(a) * r * 0.8]; }, {}), NB, { shadow: false });
  kind('scrap', new Shape().grid(3, 3, (u, v) => [(u - 0.5) * 1.1, 0.16 * Math.sin(u * 3 + v * 2), (v - 0.5) * 0.8], { closed: false }), NB, { shadow: false });
  for (const k of ['shard', 'scrap']) for (let i = 0; i < NB; i++) bits.push({ k, h: add(k, { on: false }), v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0, air: 0 });
  const from = { shard: 0, scrap: NB };
  /** n pieces from p. light: they sail instead of falling. speed: thrown outwards, v: speed of what they came from */
  function burst(k, p, n, { a = [1, 1, 1], b = a, m = MAT.CLAY, speed = 14, v = null, size = 1, life = 5, r = 1, glow = 0, up = 0.35 } = {}) {
    n = Math.round(n * Math.min(1, tier.many + 0.1));
    for (let i = 0; i < n; i++) {
      const o = bits[(k === 'shard' ? 0 : NB) + from[k]++ % NB], h = o.h, y = R() * 2 - 1, t = R() * TAU, c = Math.sqrt(1 - y * y), s = speed * (0.35 + R() * 0.9);
      V.set(Math.cos(t) * c, y, Math.sin(t) * c);
      Object.assign(h, { on: true, a: i % 3 === 0 ? b : a, b, mat: m, s: size * (0.45 + R() * 0.9), glow, show: 1 });
      h.p.copy(p).addScaledVector(V, r * R());
      o.v.copy(V).multiplyScalar(s); o.v.y += speed * up; if (v) o.v.add(v);
      o.w.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(k === 'scrap' ? 7 : 16);
      h.q.set(R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5).normalize();
      o.life = life * (0.6 + R() * 0.6); o.air = R() * 9;
    }
  }
  function bitsStep(w) {
    if (w <= 0) return;
    for (const o of bits) {
      const h = o.h; if (!h.on) continue;
      if ((o.life -= w) <= 0) { h.on = false; continue; }
      if (o.k === 'scrap') { const d = Math.exp(-1.7 * w); o.v.multiplyScalar(d); o.v.y -= 3.6 * w; o.air += w; o.v.x += Math.sin(o.air * 3.1) * 5 * w + G.S.wind * 0.5 * w; o.v.z += Math.cos(o.air * 2.3) * 4 * w; }
      else { o.v.multiplyScalar(Math.exp(-0.08 * w)); o.v.y -= 9.81 * w; }
      h.p.addScaledVector(o.v, w);
      const l = o.w.length(); if (l > 0.01) h.q.premultiply(Q.setFromAxisAngle(W.copy(o.w).multiplyScalar(1 / l), l * w));
      h.show = Math.min(1, o.life * 1.4);
      const g = place.ground(h.p.x, h.p.z);
      if (h.p.y < g + 0.15 && h.p.y > g - 14 && o.v.y < 0) { h.p.y = g + 0.15; o.v.y *= o.k === 'scrap' ? 0 : -0.34; o.v.x *= 0.6; o.v.z *= 0.6; o.w.multiplyScalar(0.5); }
    }
  }

  function flush() {
    for (const k in kinds) {
      const K = kinds[k], { m, cast, a, b, c, max } = K; let n = 0;
      for (const h of K.list) {
        if (!h.on || n >= max) continue;
        M.compose(h.p, h.q, typeof h.s === 'number' ? S3.setScalar(h.s) : h.s).toArray(m.instanceMatrix.array, n * 16);
        const j = n++ * 4;
        a.array[j] = h.a[0]; a.array[j + 1] = h.a[1]; a.array[j + 2] = h.a[2]; a.array[j + 3] = h.glow;
        b.array[j] = h.b[0]; b.array[j + 1] = h.b[1]; b.array[j + 2] = h.b[2]; b.array[j + 3] = h.flash;
        c.array[j] = h.mat; c.array[j + 1] = h.seed; c.array[j + 2] = h.show; c.array[j + 3] = 0;
      }
      m.count = n; m.visible = n > 0;
      if (cast) { cast.count = n; cast.visible = n > 0; }
      send(m.instanceMatrix, n); send(a, n); send(b, n); send(c, n);
    }
    flushLines();
  }
  return {
    kind, add, line, star, peony, ring, burst, flush, R,
    step(w) { uWind.value = G.S.wind; starsStep(w); ringsStep(w); bitsStep(w); },
    clear() { st.life.fill(0); for (const o of rings) o.t = 9; for (const o of bits) o.h.on = false; },
  };
}
