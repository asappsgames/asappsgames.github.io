// Animals and other small guests, modelled in code: no files. Clay: soft tubes and thin sheets grown from a few rings of numbers. createCritters: one material and one draw for each kind, however many of it there are.
// A model stands on y = 0 and looks along +z, in metres as in nature. It bends at up to 16 joints; whoever uses it (life.js) sets one angle per joint, animal and picture.
import * as THREE from 'three';
import { clamp, lerp } from './core.js';

/** what a surface is like */
export const SKIN = { FUR: 0, FEATHER: 1, WET: 2, HORN: 3, METAL: 4, GLOW: 5, CLOTH: 6 };
const COL = new Map(), rgbOf = (hex) => {
  let c = COL.get(hex);
  if (!c) { const q = new THREE.Color(hex); COL.set(hex, c = [q.r, q.g, q.b].map((v) => Math.sqrt(v))); }
  return c;
};
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const soft = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

export class Clay {
  P = []; C = []; J = []; I = []; joints = []; name = {};
  /** q: 1 = close by, less = coarser */
  constructor(q = 1) { this.q = q; }
  /** a joint: axis 0 nods (positive: forwards and down), 1 turns (positive: to the left), 2 rolls (positive: its left side up), 3 grows out of its point (0..1). parent: a joint it hangs on */
  joint(name, axis, at, parent = null) {
    this.name[name] = this.joints.length;
    this.joints.push([...at, axis + 4 * (parent == null ? 0 : this.name[parent] + 1)]);
    return this;
  }
  up(j) { return j < 0 ? -1 : (this.joints[j][3] >> 2) - 1; }
  put(p, c, m, j, w) {
    this.P.push(p[0], p[1], p[2]);
    this.C.push(c[0], c[1], c[2], m);
    this.J.push(j + 1, w);
    return this.P.length / 3 - 1;
  }
  /** which joint moves a point between two rings, and how much */
  bend(a, b, f) {
    if (a.j === b.j) return [a.j, lerp(a.w, b.w, f)];
    if (this.up(b.j) === a.j || a.j < 0) return [b.j, b.w * f];
    if (this.up(a.j) === b.j || b.j < 0) return [a.j, a.w * (1 - f)];
    return f < 0.5 ? [a.j, a.w] : [b.j, b.w];
  }
  /** rings: [{ at, r: radius or [across, up], c: colour or [above, below], j: name of the joint, w }]: what a ring leaves out it has from the one before. sq: 2 round, more: boxy. m: SKIN */
  tube(rings, { n = 10, steps = 3, m = 0, sq = 2, side = [1, 0, 0], belly = 0, mirror = false } = {}) {
    const R = [];
    let last = { r: 0.1, c: '#888888', j: null, w: 1 };
    for (const o of rings) { last = { ...last, ...(o.j !== undefined && o.w === undefined ? { w: 1 } : {}), ...o }; R.push(last); }
    const K = R.map((o) => { const c = Array.isArray(o.c) ? o.c : [o.c, o.c]; return { at: o.at, r: Array.isArray(o.r) ? o.r : [o.r, o.r], c: [rgbOf(c[0]), rgbOf(c[1])], j: o.j == null ? -1 : this.name[o.j], w: o.w }; });
    for (const s of mirror ? [1, -1] : [1]) this.#tube(K, Math.max(4, Math.round(n * this.q)), Math.max(1, Math.round(steps * this.q)), m, sq, side, belly, s);
    return this;
  }
  #tube(K, n, steps, m, sq, side, belly, s) {
    const nv = (K.length - 1) * steps, at = (i) => K[clamp(i, 0, K.length - 1)], pts = [];
    for (let v = 0; v <= nv; v++) {
      const i = Math.min(K.length - 2, Math.floor(v / steps)), f = v / steps - i, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      pts.push({ p: [0, 1, 2].map((k) => soft(a.at[k], b.at[k], c.at[k], d.at[k], f)), r: [0, 1].map((k) => Math.max(0.0005, soft(a.r[k], b.r[k], c.r[k], d.r[k], f))), c: [mix3(b.c[0], c.c[0], f), mix3(b.c[1], c.c[1], f)], j: this.bend(b, c, f) });
    }
    const side_ = (j) => s < 0 && this.other?.[j] != null ? this.other[j] : j;
    const base = this.P.length / 3, T = new THREE.Vector3(), S = new THREE.Vector3(...side), U = new THREE.Vector3();
    for (let v = 0; v <= nv; v++) {
      const o = pts[v], a = pts[Math.max(0, v - 1)].p, b = pts[Math.min(nv, v + 1)].p;
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      S.addScaledVector(T, -S.dot(T));
      if (S.lengthSq() < 1e-6) S.set(0, 0, 1).addScaledVector(T, -T.z);
      S.normalize();
      U.crossVectors(T, S);
      for (let i = 0; i < n; i++) {
        const g = i / n * Math.PI * 2, x = Math.cos(g), y = Math.sin(g), e = 2 / sq, cx = Math.sign(x) * Math.abs(x) ** e * o.r[0], cy = Math.sign(y) * Math.abs(y) ** e * o.r[1];
        const k = clamp((y - belly + 0.35) / 0.7, 0, 1);
        this.put([(o.p[0] + S.x * cx + U.x * cy) * s, o.p[1] + S.y * cx + U.y * cy, o.p[2] + S.z * cx + U.z * cy], mix3(o.c[1], o.c[0], k), m, side_(o.j[0]), o.j[1]);
      }
    }
    const tri = (a, b, c) => s > 0 ? this.I.push(a, b, c) : this.I.push(a, c, b);
    for (let v = 0; v < nv; v++) for (let i = 0; i < n; i++) { const a = base + v * n + i, b = base + v * n + (i + 1) % n; tri(a, b, a + n); tri(b, b + n, a + n); }
    for (const [v, flip] of [[0, true], [nv, false]]) {
      const o = pts[v], k = this.put([o.p[0] * s, o.p[1], o.p[2]], mix3(o.c[1], o.c[0], 0.6), m, side_(o.j[0]), o.j[1]), a = base + v * n;
      for (let i = 0; i < n; i++) { const p = a + i, q = a + (i + 1) % n; flip ? tri(p, k, q) : tri(p, q, k); }
    }
  }
  /** a ball or an egg */
  ball(at, r, c, { n = 8, j = null, w = 1, m = 0, axis = [0, 1, 0], mirror = false, sq = 2 } = {}) {
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r], rings = [-1, -0.92, -0.6, 0, 0.6, 0.92, 1].map((t) => { const q = Math.sqrt(Math.max(0, 1 - t * t)); return { at: at.map((v, k) => v + axis[k] * t * (axis[k] ? [rx, ry, rz][k] : 0)), r: axis[1] ? [rx * q, rz * q] : axis[2] ? [rx * q, ry * q] : [ry * q, rz * q], c, j, w }; });
    return this.tube(rings, { n, steps: 1, m, mirror, sq, side: axis[0] ? [0, 1, 0] : [1, 0, 0] });
  }
  /** a thin sheet. rows: from the root to the tip, each { pts: [[x, y, z], ...], c: colour or list of colours along the row, j, w } */
  sheet(rows, { m = 1, mirror = false } = {}) {
    let j = null, w = 1;
    const K = rows.map((o) => { if (o.j !== undefined) { j = o.j; w = 1; } if (o.w !== undefined) w = o.w; const c = (Array.isArray(o.c) ? o.c : [o.c]).map(rgbOf); return { pts: o.pts, c, j: j == null ? -1 : this.name[j], w }; });
    for (const s of mirror ? [1, -1] : [1]) {
      const n = K[0].pts.length, base = this.P.length / 3;
      for (const o of K) o.pts.forEach((p, i) => { const f = i / (n - 1) * (o.c.length - 1), a = Math.min(o.c.length - 1, Math.floor(f)), b = Math.min(o.c.length - 1, a + 1); this.put([p[0] * s, p[1], p[2]], mix3(o.c[a], o.c[b], f - a), m, s < 0 && this.other?.[o.j] != null ? this.other[o.j] : o.j, o.w); });
      for (let v = 0; v < K.length - 1; v++) for (let i = 0; i < n - 1; i++) { const a = base + v * n + i; s > 0 ? this.I.push(a, a + 1, a + n, a + 1, a + n + 1, a + n) : this.I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    }
    return this;
  }
  /** from here on: what is mirrored to the other side hangs on these joints instead: { left: right } */
  pairs(o) { this.other = Object.fromEntries(Object.entries(o).map(([a, b]) => [this.name[a], this.name[b]])); return this; }
  build() {
    const n = this.P.length / 3, P = this.P, N = new Float32Array(n * 3), g = new THREE.BufferGeometry(), ix = this.I;
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2],
        x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; }
    }
    const aN = new Int8Array(n * 4), aC = new Uint8Array(n * 4), aJ = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) { aN[i * 4 + k] = N[i * 3 + k] / l * 127; aC[i * 4 + k] = clamp(this.C[i * 4 + k], 0, 1) * 255; }
      aC[i * 4 + 3] = this.C[i * 4 + 3];
      aJ[i * 4] = this.J[i * 2];
      aJ[i * 4 + 1] = clamp(this.J[i * 2 + 1], 0, 1) * 255;
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    g.setAttribute('aN', new THREE.BufferAttribute(aN, 4, true));
    g.setAttribute('aC', new THREE.BufferAttribute(aC, 4, false));
    g.setAttribute('aJ', new THREE.BufferAttribute(aJ, 4, false));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1));
    g.computeBoundingBox();
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    return g;
  }
}

// ================================================================ the material
const VS = /* glsl */`
  uniform vec4 uJ[16];   // where a joint sits; which axis, and on which other joint it hangs
  in vec4 aN, aC, aJ, iA, iB, iC, iD, iE, iF;   // iA: place, size. iB: turn, nod, roll, seed. iC to iF: the angles
  out vec3 vP, vN, vO, vA; out vec4 vC; out vec2 vS;
  vec3 turned(vec3 v, int x, float a) { float c = cos(a), s = sin(a); return x == 0 ? vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z) : x == 1 ? vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x) : vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); }
  void main() {
    mat4 A = mat4(iC, iD, iE, iF); vec3 p = position, n = aN.xyz; int j = int(aJ.x + .5) - 1; float w = aJ.y / 255.;
    for (int k = 0; k < 4 && j >= 0; k++) {
      vec4 q = uJ[j]; int c = int(q.w + .5), x = c & 3; float a = A[j >> 2][j & 3];
      if (x == 3) p = mix(p, q.xyz + (p - q.xyz) * a, w); else { p = q.xyz + turned(p - q.xyz, x, a * w); n = turned(n, x, a * w); }
      j = (c >> 2) - 1; w = 1.;
    }
    p = turned(turned(turned(p, 2, iB.z), 0, iB.y), 1, iB.x) * iA.w; vN = turned(turned(turned(n, 2, iB.z), 0, iB.y), 1, iB.x);
    vP = p + iA.xyz; vO = position; vA = aC.rgb / 255.; vC = vec4(aC.a, iB.w, iA.w, aN.y);
    vec3 m = iA.xyz + vec3(0., iA.w * .7, 0.); vS = vec2(sunAt(m, vec3(0., 1., 0.), 1.) * cloudShade(m), position.y);
    gl_Position = CLIP(vec4(vP, 1.));
  }`;
const FS = /* glsl */`
  in vec3 vP, vN, vO, vA; in vec4 vC; in vec2 vS;
  uniform float uLift;
  void main() {
    vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
    int m = int(vC.x + .5); float px = length(uCam - vP) * uPix / vC.z, near = smoothstep(.05, .012, px), face = max(dot(N, V), 0.);
    vec3 alb = vA * vA; float seed = vC.y; if (seed > 10. && m == 2) alb *= mix(vec3(.55), .5 + .5 * cos(6.283 * (seed + vO.y * .35 + vec3(0., .36, .67))), .92) * 1.7;   // somebody who changes his colour
    float gloss = 0., thru = 0.; if (seed < -10.) alb *= vec3(.10, .115, .13);   // the black ones on a chessboard
    vec4 n = texture(uNoise, vO.zy * .9 + vO.x * .4 + seed), f = texture(uNoise, vec2(vO.z * 2.2 + vO.x, vO.y * 7.) + seed);
    if (m == 0) { alb *= .80 + .42 * n.r; alb *= mix(1., .62 + .76 * f.r, near); N = normalize(N + (f.bar - .5) * .55 * near); thru = .22; }
    else if (m == 1) { alb *= .86 + .28 * mix(n.r, f.r, near); thru = .35; }
    else if (m == 2) { alb *= .8 + .4 * n.r; gloss = .55; }
    else if (m == 3) { alb *= .75 + .5 * texture(uNoise, vO.yz * 6. + seed).r; gloss = .22; }
    else if (m == 4) { alb *= .85 + .3 * n.r; float old = smoothstep(.56, .68, n.r + (f.r - .5) * .5); alb = mix(alb, vec3(.21, .085, .04), old * .55); gloss = .8 - .6 * old; }
    else if (m == 6) { alb *= .85 + .3 * f.r; thru = .4; }
    float nl = dot(N, uSun), sun = vS.x, low = smoothstep(.55, 0., vS.y) * .25;
    vec3 col = alb * (uSunCol * sun * (max(mix(nl, nl * .75 + .25, thru), 0.) + max(-nl, 0.) * thru * .5) + (uAmbSky * (.62 + .38 * N.y) + uBounce * vec3(.177, .197, .229) * (.6 - .5 * N.y)) * (1. - low));
    float rim = pow(1. - face, 3.5);
    if (gloss > 0.) { vec3 r = reflect(-V, N), h = normalize(uSun + V); col = mix(col, r.y > 0. ? skyGrad(r) : uBounce * .12, gloss * (.05 + .75 * pow(1. - face, 4.))); col += uSunCol * sun * gloss * pow(max(dot(N, h), 0.), 48.) * 1.4; }
    else col += (uSunCol * sun * .16 + uAmbSky * .16) * rim * (.4 + .6 * alb);
    col += alb * bang(vP, N) + alb * uLift;
    if (m == 5) col = vA * vA * (3.4 + face * 2.);
    if (vP.y < uLake.x) col = mix(col, uLakeC * 1.1, .80 * smoothstep(.02, .50, uLake.x - vP.y));      // what swims shows a clear line where the water begins
    o = vec4(haze(col, vP), 1.);
  }`;
// the soft shadow under a body: a long spot on the ground where the sun throws it, and a darker one right under the belly
const SPOT_VS = /* glsl */`
  in vec4 iA, iB; out vec2 vU; out vec3 vP; flat out vec4 vE; flat out vec3 vS;   // iA: place, half length. iB: half width, turn, slope to x and z
  void main() {
    vec2 s = -uSun.xz / max(uSun.y, .3) * iA.w * .8, b = position.xz * (iA.w * 1.35 + abs(s) * .5) + s * .5;
    vU = b; vE = vec4(cos(iB.y), sin(iB.y), iB.x, iA.w); vP = iA.xyz + vec3(b.x, b.x * iB.z + b.y * iB.w, b.y);
    vS = vec3(s, sunAt(iA.xyz + vec3(0., 1., 0.), vec3(0., 1., 0.), 1.) * cloudShade(iA.xyz));
    vec4 p = projectionMatrix * viewMatrix * vec4(vP, 1.); p.z -= .00013 * p.w; gl_Position = p;
  }`;
const SPOT_FS = /* glsl */`
  in vec2 vU; in vec3 vP; flat in vec4 vE; flat in vec3 vS;
  float egg(vec2 p) { return length(vec2(vE.x * p.x - vE.y * p.y, vE.y * p.x + vE.x * p.y) / vE.zw); }
  void main() { float k = 1. - (1. - smoothstep(1.3, .45, egg(vU - vS.xy)) * .66 * vS.z) * (1. - smoothstep(1.35, .2, egg(vU)) * .42); o = vec4(haze(vec3(0.), vP) * k, k); }`;

const PER = ['iA', 'iB', 'iC', 'iD', 'iE', 'iF'];
/** shapes: { name: (clay) => clay }. Only what a place names in `kinds` is built */
export function createCritters(core, own, shapes, kinds, lift = 0) {
  const { keep, shader } = own, uLift = { value: lift }, mat = shader({ side: THREE.DoubleSide, uniforms: { uJ: { value: [] }, uLift }, vertexShader: VS, fragmentShader: FS }), kindsOf = {}, U4 = () => Array.from({ length: 16 }, () => new THREE.Vector4());
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  quad.setIndex([0, 2, 1, 0, 3, 2]);
  for (const [name, cap] of Object.entries(kinds)) {
    const data = PER.map(() => new Float32Array(cap * 4)), attrs = data.map((a) => { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); return b; });
    const made = [1, 0.5].map((q) => {
      const clay = new Clay(q);
      shapes[name](clay);
      const g = clay.build(), i = new THREE.InstancedBufferGeometry();
      for (const [k, a] of Object.entries(g.attributes)) i.setAttribute(k, a);
      i.setIndex(g.index);
      i.boundingBox = g.boundingBox;
      i.boundingSphere = g.boundingSphere;
      PER.forEach((k, a) => i.setAttribute(k, attrs[a]));
      i.instanceCount = 0;
      return { g: keep(i), clay, tris: g.index.count / 3 };
    });
    const clay = made[0].clay, uJ = U4(), m = own.twin(mat, { uJ: { value: uJ }, uLift });
    clay.joints.forEach((j, i) => uJ[i].set(...j));
    const mesh = own.add(new THREE.Mesh(made[0].g, m), 0.45);
    mesh.matrixAutoUpdate = false;
    kindsOf[name] = { name, cap, data, attrs, mesh, fine: made[0], rough: made[1], names: clay.name, n: 0, zero: clay.joints.map((j) => (j[3] & 3) === 3 ? 1 : 0), r: made[0].g.boundingSphere.radius + made[0].g.boundingSphere.center.length() };
  }
  const spots = 48, spotA = new THREE.InstancedBufferAttribute(new Float32Array(spots * 4), 4), spotB = new THREE.InstancedBufferAttribute(new Float32Array(spots * 4), 4), spotG = keep(new THREE.InstancedBufferGeometry());
  for (const a of [spotA, spotB]) a.setUsage(THREE.DynamicDrawUsage);
  spotG.setAttribute('position', quad.attributes.position);
  spotG.setIndex(quad.index);
  spotG.setAttribute('iA', spotA);
  spotG.setAttribute('iB', spotB);
  spotG.instanceCount = 0;
  const spot = own.add(new THREE.Mesh(spotG, shader({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, vertexShader: SPOT_VS, fragmentShader: SPOT_FS })), 0.44);
  spot.matrixAutoUpdate = false;
  let ns = 0;
  return {
    kinds: kindsOf, uLift, mat,
    begin() { for (const k in kindsOf) kindsOf[k].n = 0; ns = 0; },
    /** one more in this picture. a: angles by number of the joint (names: kinds[kind].names) */
    add(kind, x, y, z, size, turn, nod, roll, seed, a) {
      const k = kindsOf[kind];
      if (k.n >= k.cap) return;
      const o = k.n++ * 4, [A, B] = k.data;
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = size;
      B[o] = turn; B[o + 1] = nod; B[o + 2] = roll; B[o + 3] = seed;
      for (let i = 0; i < 16; i++) k.data[2 + (i >> 2)][o + (i & 3)] = a[i] ?? 0;
    },
    /** the shadow under it. slope: rise of the ground per metre to x and to z */
    spot(x, y, z, long, wide, turn, sx = 0, sz = 0) {
      if (ns >= spots) return;
      spotA.array.set([x, y + 0.05, z, long], ns * 4);
      spotB.array.set([wide, turn, sx, sz], ns * 4);
      ns++;
    },
    /** fine: the picture is large enough for the finer shapes (0..1 for every kind, or one number) */
    end(fine = 1) {
      for (const name in kindsOf) {
        const k = kindsOf[name], f = fine === 1 || fine[name] ? k.fine : k.rough;
        k.mesh.visible = k.n > 0;
        if (!k.n) continue;
        k.mesh.geometry = f.g;
        f.g.instanceCount = k.n;
        for (const a of k.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, k.n * 4); a.needsUpdate = true; }
      }
      spot.visible = ns > 0;
      spotG.instanceCount = ns;
      if (ns) for (const a of [spotA, spotB]) { a.clearUpdateRanges(); a.addUpdateRange(0, ns * 4); a.needsUpdate = true; }
    },
  };
}
