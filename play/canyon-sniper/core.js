// The engine under Canyon Sniper: renderer, light, shared shader code, shadow maps, picture quality steps and the order of a frame.
// Everything a place or a mission makes is registered in a scope, so that it can be freed in one go when the player moves on.
import * as THREE from 'three';
import { grab } from './early.js';
import { letGo, unpack } from './unpack.js';

export const TAU = Math.PI * 2, RAD = Math.PI / 180, { clamp, lerp } = THREE.MathUtils;
export const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
/** seeded random numbers: the same seed gives the same run */
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** a number as GLSL text */
export const f1 = (n) => {
  const s = String(+n.toFixed(6));
  return /[.e]/.test(s) ? s : s + '.';
};
export const lin = (hex, gain = 1) => {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r * gain, c.g * gain, c.b * gain);
};
export const YUP = new THREE.Vector3(0, 1, 0);

/** What each quality step spends. Everything here can change at any moment, without a new shader. */
export const TIERS = {
  // every: how often the shadows of moving things are drawn anew, in pictures. many: share of the smoke, dust and debris. near: how early the fine models come. rays: steps into the rock and towards the sun, through the glass
  low: {
    samples: 2, stat: 2048, dyn: 1024, taps: 0, puffs: 230, puffScale: 3, shaftSteps: 0, bloom: 4, bloomFrom: 2, slim: 1, trees: 0.5, detail: 0, near: 0.6,
    motes: 0, many: 0.5, soft: 0, mirror: 0, every: 3, rays: [5, 3]
  },
  medium: {
    samples: 4, stat: 2560, dyn: 1024, taps: 0, puffs: 420, puffScale: 2, shaftSteps: 8, bloom: 4, bloomFrom: 2, slim: 1, trees: 0.65, detail: 1, near: 1,
    motes: 60, many: 0.62, soft: 1, mirror: 0, every: 2, rays: [8, 4]
  },
  high: {
    samples: 4, stat: 3328, dyn: 2048, taps: 1, puffs: 700, puffScale: 2, shaftSteps: 26, bloom: 6, bloomFrom: 1, slim: 0, trees: 1.5, detail: 1, near: 1.7,
    motes: 160, many: 1.6, soft: 1, mirror: 1, every: 1, rays: [14, 8]
  }
};

// ---------------------------------------------------------------- shared GLSL
const ATMOS = /* glsl */`
    precision highp float; precision highp int;
    precision highp sampler2DShadow;
    uniform vec3 uSun, uCam, uSunCol, uAmbSky, uBounce, uAmbLow, uZenith, uMidSky, uHorizon, uHazeNear, uHazeFar, uGlow;
    uniform vec4 uAir;   // haze: everywhere, extra down in the canyon, height it falls off over, how much of the sun's glow it takes
    uniform vec4 uCloud;   // cloud shadow: x, z of the drift, strength, how much of the ground is covered
    uniform float uTime, uPix, uTaps;
    uniform mat4 uShF, uProjF; uniform sampler2DShadow uShFT;
#ifdef FP
#define CLIP(w) near(uProjF * viewMatrix * (w))
    vec4 near(vec4 p) { p.z = p.z * .01 - p.w * .985; return p; }
    // things at arm's length get the first slice of the depth range to themselves
#else
#define CLIP(w) (projectionMatrix * viewMatrix * (w))
#endif
    uniform sampler2D uNoise; uniform mat4 uShS, uShD;
    uniform sampler2DShadow uShST, uShDT; uniform vec4 uShK;
    float sat(float x) { return clamp(x, 0., 1.); }
    float toSun(vec3 d) { return dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * .5 + .5; }
    // 1 = the side of the sky where the sun stands
    vec3 skyGrad(vec3 d) {
      float e = max(d.y, 0.), a = toSun(d);
      vec3 col = mix(uHorizon, uMidSky, smoothstep(-.02, .20, e));
      col = mix(col, uZenith, smoothstep(.08, .62, e));
      return col * (1. + .10 * a) + uGlow * (a * a * .7 + a * .3) * exp(-e * 5.);
    }
    // aerial perspective: thicker low in the canyon, violet close by, sky-coloured far away
    uniform vec2 uPit;   // a hole in the ground: below this height the haze does not get thicker, but the light gets less (metres until a third is left). Fire keeps its light
    uniform vec4 uLake, uLakeD; uniform vec3 uLakeC, uLakeM;   // still water one can look into: height of its surface, metres until a third of the light is left, how high it stood lately; colour of deep water. No other place has it (height -1e5). uLake.w: below this height (behind the dam) lies mist of the colour uLakeM. uLakeD: the dam: a circle (x, z, radius) and everything beyond z = w stay dry
    /** through how much water one sees a point, in lengths of sight; 0: none. Above 4.6 nothing of its colour is left: a dear material can stop there and give haze(vec3(0.), p) */
    float drowned(vec3 wp) { return wp.y >= uLake.x || wp.z <= uLakeD.w || distance(wp.xz, uLakeD.xy) <= uLakeD.z ? 0. : length(wp - uCam) * (uCam.y > uLake.x ? (uLake.x - wp.y) / max(uCam.y - wp.y, .01) : 1.) / uLake.y; }
    vec3 haze(vec3 col, vec3 wp) {
      float mist = 0.;
      if (wp.y < uLake.x) {
        if (wp.z > uLakeD.w && distance(wp.xz, uLakeD.xy) > uLakeD.z) {   // seen through so many metres of water; red goes first
          float deep = uLake.x - wp.y, w = length(wp - uCam) * (uCam.y > uLake.x ? deep / max(uCam.y - wp.y, .01) : 1.);
          col = mix(uLakeC * (.30 + .70 * exp(-deep / 14.)), col * exp(-deep * vec3(.085, .030, .034)), exp(-w / uLake.y));
        } else mist = smoothstep(uLake.w, uLake.w - 85., wp.y);      // the gorge behind the dam is full of it
      }
      if (wp.y < uPit.x) { col *= mix(exp((wp.y - uPit.x) / uPit.y), 1., smoothstep(.8, 2.4, max(col.r, max(col.g, col.b)))); wp.y = uPit.x; }
      vec3 v = wp - uCam;
      float D = length(v) + 1e-3, k = v.y / uAir.z, kk = abs(k) < 1e-3 ? 1. : (1. - exp(-k)) / k;
      float od = D * (uAir.x + uAir.y * exp(-max(uCam.y, 0.) / uAir.z) * kk) * smoothstep(0., 500., D);
      vec3 T = exp(-od * vec3(1.02, 1.08, 1.22));
      float a = toSun(v);
      vec3 air = mix(uHazeNear, uHazeFar, smoothstep(.10, 1.0, od)) + uGlow * a * a * uAir.w;
      return mix(max(col, 0.) * T + air * (1. - T) * .92, uLakeM, mist);
    }
    uniform vec4 uBang; uniform vec3 uBangC;
    // light of the last explosion
    vec3 bang(vec3 p, vec3 n) {
      vec3 d = uBang.xyz - p;
      float q = length(d) / uBang.w, f = max(1. - q, 0.);
      return uBangC * (max(dot(n, d / (q * uBang.w + 1e-3)), 0.) * .85 + .15) * f * f;
    }
    uniform vec4 uSunRay;   // a lid of cloud with one hole: where the light falls through onto the height of the lake (x, z), radius, how bright everything else stays. 1: no lid
    float rayLight(vec3 p) { vec2 q = p.xz - uSun.xz / uSun.y * (p.y - 408.) - uSunRay.xy; return smoothstep(uSunRay.z, uSunRay.z * .45, length(q)); }
    float cloudShade(vec3 p) {
      if (uSunRay.w < .999) return mix(uSunRay.w, 1., rayLight(p));
      vec2 q = p.xz - uSun.xz / uSun.y * p.y + uCloud.xy;
      float n = textureLod(uNoise, q / 2300. + vec2(.13, .42), 0.).r * .72 + textureLod(uNoise, q / 760., 0.).r * .28;
      return 1. - uCloud.z * smoothstep(uCloud.w, uCloud.w + .065, n);
    }
    float pcf(sampler2DShadow t, vec3 s, float tx) {
      float a = (texture(t, s + vec3(-.38, -.94, 0.) * tx) + texture(t, s + vec3(.94, -.38, 0.) * tx) + texture(t, s + vec3(.38, .94, 0.) * tx) + texture(t, s + vec3(-.94, .38, 0.) * tx)) * .25;
      if (uTaps < .5) return a;
      return a * .5 + (texture(t, s + vec3(1.7, 1.1, 0.) * tx) + texture(t, s + vec3(-1.1, 1.7, 0.) * tx) + texture(t, s + vec3(-1.7, -1.1, 0.) * tx) + texture(t, s + vec3(1.1, -1.7, 0.) * tx)) * .125;
    }
    // 1 = in the sun. base: what was baked for places outside the big shadow map. n: geometric normal
    float sunAt(vec3 p, vec3 n, float base) {
      vec3 s = (uShS * vec4(p + n * uShK.x, 1.)).xyz, e = abs(s - .5);
      float r = max(max(e.x, e.y), e.z) < .497 ? pcf(uShST, s, uShK.y) : base;
#ifdef FP
      vec3 q = (uShF * vec4(p + n * .0022, 1.)).xyz;
      e = abs(q - .5);
      if (max(max(e.x, e.y), e.z) < .495) r = min(r, pcf(uShFT, q, 1. / 1024.));
#else
      vec3 q = (uShD * vec4(p + n * uShK.z, 1.)).xyz;
      e = abs(q - .5);
      if (max(max(e.x, e.y), e.z) < .495) r = min(r, pcf(uShDT, q, uShK.w));
#endif
      return r;
    }
  `;
export const FULL_VS = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export const NOISE = /* glsl */`
vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float vn(vec2 p, float n) {
  p *= n; vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(h2(mod(i, n)).x, h2(mod(i + vec2(1, 0), n)).x, f.x), mix(h2(mod(i + vec2(0, 1), n)).x, h2(mod(i + 1., n)).x, f.x), f.y);
}
float fb(vec2 p, float n) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * vn(p, n); a *= .52; n *= 2.; } return s; }
float cell(vec2 p, float n) {
  p *= n; vec2 i = floor(p), f = p - i; float a = 9., b = 9.;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) { vec2 g = vec2(x, y), q = g + h2(mod(i + g, n)) - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else b = min(b, d); }
  return sqrt(b) - sqrt(a);
}
float hgt(vec2 p) { float r = 1. - abs(fb(p + .31, 6.) * 2.1 - 1.05); return fb(p, 9.) * .8 + .42 * r * r + .12 * vn(p, 64.); }
`;

// ---------------------------------------------------------------- our own mesh files (dev/canyon-sniper/pack.py): gzip, delta coded
let space = null;      // where a file is unzipped: one after the other in the same place
async function unzip(buf) {
  const m = new Uint8Array(buf), n = m.length;
  if (m[0] !== 0x1f || m[1] !== 0x8b) return [buf, n];      // some servers unpack it themselves
  const size = new DataView(buf).getUint32(n - 4, true);    // a gzip file says at its end how long it will be
  if (!space || space.byteLength < size) space = new ArrayBuffer(Math.ceil(size * 1.2));
  const room = space, to = new Uint8Array(room), from = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  for (let at = 0; ;) { const { done, value } = await from.read(); if (done) break; to.set(value, at); at += value.length; }
  return [room, size];
}
/** what unpack.js has read, as geometries */
function tight({ js, mesh, data }) {
  const geo = {};
  for (const [name, { P, N, C, U, I, t }] of Object.entries(mesh)) {
    const h = js.mesh[name], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 4, true));
    g.setAttribute('aN', new THREE.BufferAttribute(N, 4, true));
    g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true));
    if (U) g.setAttribute('aU', new THREE.BufferAttribute(U, 2, true));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...h.lo), new THREE.Vector3(...h.hi));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    g.userData = { q: new THREE.Vector4(...h.q), us: h.us || 1, tris: t };
    g.name = name;
    geo[name] = g;
  }
  return { geo, data, js };
}
/** fetched side by side, but opened one after the other: all files of a place opened at once took more memory than the finished place */
let turn = Promise.resolve();
export async function loadPack(url) {
  const res = await grab(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const zip = await res.arrayBuffer(), mine = turn.then(() => openPack(zip));
  turn = mine.catch(() => {});
  return mine;
}
/** gives back the memory the files were opened in */
export function packsDone() { turn.then(() => { space = null; letGo(); }); }
async function openPack(zip) {
  const [buf, size] = await unzip(zip);
  if (new DataView(buf).getUint8(3) === 50) return tight(unpack(buf, size));      // 'LSP2'
  const jl = new DataView(buf).getUint32(4, true), js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl))), at = 8 + jl,
    B = new Uint8Array(buf, 0, size), geo = {};
  for (const [name, h] of Object.entries(js.mesh)) {
    const { n, t } = h, P = new Int16Array(n * 4), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), I = new Uint16Array(t * 3);
    for (let a = 0, o = at + h.p; a < 3; a++, o += n * 2) for (let i = 0, v = 0; i < n; i++) {
      v = (v + (B[o + i] | (B[o + n + i] << 8))) & 65535;
      P[i * 4 + a] = v;
    }
    for (let a = 0, o = at + h.a; a < 8; a++, o += n) {
      const T = a < 4 ? N : C, k = a & 3;
      for (let i = 0, v = 0; i < n; i++) {
        v = (v + B[o + i]) & 255;
        T[i * 4 + k] = v;
      }
    }
    for (let i = 0, o = at + h.i, k = t * 3, top = 0; i < k; i++) {
      const d = B[o + i] | (B[o + k + i] << 8);
      I[i] = top - d;
      if (!d) top++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 4, true));
    g.setAttribute('aN', new THREE.BufferAttribute(N, 4, true));
    g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    if (h.u != null) {
      const U = new Int16Array(n * 2);
      for (let a = 0, o = at + h.u; a < 2; a++, o += n * 2) for (let i = 0, v = 0; i < n; i++) {
        v = (v + (B[o + i] | (B[o + n + i] << 8))) & 65535;
        U[i * 2 + a] = v;
      }
      g.setAttribute('aU', new THREE.BufferAttribute(U, 2, true));
    }
    const lo = new THREE.Vector3(...h.lo), hi = new THREE.Vector3(...h.hi);
    g.boundingBox = new THREE.Box3(lo, hi);
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    g.userData = { q: new THREE.Vector4(...h.q), us: h.us || 1, tris: t };
    g.name = name;
    geo[name] = g;
  }
  const TY = { uint8: Uint8Array, int8: Int8Array, int16: Int16Array, uint16: Uint16Array, float32: Float32Array }, data = {};
  for (const [name, d] of Object.entries(js.data)) data[name] = { ...d, a: new TY[d.type](buf.slice(at + d.o, at + d.o + d.n * TY[d.type].BYTES_PER_ELEMENT)) };
  return { geo, data, js };
}

/** joins meshes of one pack that share a lattice (same userData.q) into fewer, so that they need fewer draws. Neighbours go together until `most` triangles */
export function joinParts(list, most = 6500) {
  const left = [...list].sort((a, b) => b.userData.tris - a.userData.tris), out = [];
  while (left.length) {
    const group = [left.pop()];
    let tris = group[0].userData.tris;
    const at = group[0].boundingSphere.center;
    while (true) {
      let best = -1, near = 1e9;
      left.forEach((g, i) => { const d = g.boundingSphere.center.distanceTo(at); if (tris + g.userData.tris <= most && d < near) { near = d; best = i; } });
      if (best < 0) break;
      tris += left[best].userData.tris;
      group.push(left.splice(best, 1)[0]);
    }
    if (group.length === 1) { out.push(group[0]); continue; }
    const g = new THREE.BufferGeometry(), count = group.reduce((n, p) => n + p.attributes.position.count, 0), index = new Uint16Array(tris * 3);
    for (const [name, a] of Object.entries(group[0].attributes)) {
      const all = new a.array.constructor(count * a.itemSize);
      let o = 0;
      for (const p of group) { all.set(p.attributes[name].array, o); o += p.attributes[name].array.length; }
      g.setAttribute(name, new THREE.BufferAttribute(all, a.itemSize, a.normalized));
    }
    let o = 0, base = 0;
    for (const p of group) { for (const i of p.index.array) index[o++] = i + base; base += p.attributes.position.count; }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.boundingBox = group.reduce((b, p) => b.union(p.boundingBox), new THREE.Box3());
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    g.userData = { ...group[0].userData, tris };
    out.push(g);
  }
  return out;
}

/** ctx: what the page gives the game (dev/BRIEF.md) */
/** the other way round: one wide mesh (mountains all around, a long wall) in pieces of at most `most` triangles, so that those outside the picture need not be drawn. The same triangles, the same corners.
 *  share: the pieces keep the corners of the whole and only split the list of triangles, which costs next to no memory; the whole must live as long as they do. Ask core.shown() what is in the picture.
 *  bones: a model of numbered parts that move: no piece holds two of them, userData.part says which */
export function cutApart(g, most = 4000, share = false, bones = false) {
  const P = g.attributes.position.array, ix = g.index.array, q = g.userData.q, n = ix.length / 3, mid = new Float32Array(n * 3), out = [];
  const part = (i) => g.attributes.aC.array[ix[i * 3] * 4 + 3];
  /** which way a piece faces: the middle of all its triangles, and by how much the farthest one turns away from it. Nothing if they turn too far */
  const facing = (list) => {
    const N = [], axis = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const i of list) {
      const [x, y, z] = [0, 1, 2].map((j) => ix[i * 3 + j] * 4);
      a.set(P[y] - P[x], P[y + 1] - P[x + 1], P[y + 2] - P[x + 2]);
      b.set(P[z] - P[x], P[z + 1] - P[x + 1], P[z + 2] - P[x + 2]);
      c.crossVectors(a, b);
      if (c.lengthSq() > 0) { N.push(c.clone().normalize()); axis.add(N.at(-1)); }
    }
    axis.normalize();
    const least = N.reduce((m, v) => Math.min(m, v.dot(axis)), 1);
    return least > 0.1 ? { axis, turn: Math.sqrt(1 - least * least) } : null;
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) mid[i * 3 + a] += P[ix[i * 3 + j] * 4 + a];
  const cut = (list) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const i of list) for (let a = 0; a < 3; a++) { const v = mid[i * 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    if (list.length > most) {
      const s = lo.map((l, a) => hi[a] - l), a = s.indexOf(Math.max(...s));
      list.sort((x, y) => mid[x * 3 + a] - mid[y * 3 + a]);
      cut(list.slice(0, list.length >> 1));
      cut(list.slice(list.length >> 1));
      return;
    }
    list.sort((x, y) => x - y);      // in the old order, for the cache of the graphics chip
    const map = new Map(), index = new Uint16Array(list.length * 3), p = new THREE.BufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3();
    let o = 0;
    for (const i of list) for (let j = 0; j < 3; j++) { const k = ix[i * 3 + j]; let m = map.get(k); if (m == null) map.set(k, m = map.size); index[o++] = share ? k : m; }
    for (const [name, b] of Object.entries(g.attributes)) {
      if (share) { p.setAttribute(name, b); continue; }
      const w = b.itemSize, all = new b.array.constructor(map.size * w);
      for (const [k, m] of map) for (let c = 0; c < w; c++) all[m * w + c] = b.array[k * w + c];
      p.setAttribute(name, new THREE.BufferAttribute(all, w, b.normalized));
    }
    p.setIndex(new THREE.BufferAttribute(index, 1));
    for (const k of map.keys()) box.expandByPoint(v.set(P[k * 4], P[k * 4 + 1], P[k * 4 + 2]).multiplyScalar(q.w / 32767).add(q));
    p.boundingBox = box;
    p.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    p.userData = { ...g.userData, tris: list.length, whole: g.boundingSphere, face: facing(list), part: bones ? part(list[0]) : 0 };
    p.name = g.name;
    out.push(p);
  };
  if (!bones) cut(Array.from({ length: n }, (_, i) => i));
  else {
    const parts = new Map();
    for (let i = 0; i < n; i++) { const k = part(i); parts.has(k) ? parts.get(k).push(i) : parts.set(k, [i]); }
    for (const list of parts.values()) cut(list);
  }
  return out;
}

export function createCore(ctx) {
  const { canvas } = ctx;
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false, depth: false
  });
  // Which corner of a triangle tells its `flat` values: the first one, as Apple's chips do it. WebGL's own rule is the last; for that WebKit writes every list of corners anew and keeps the copies.
  // So a `flat` value has to be the same on all three corners (dev/canyon-sniper/tight/flat.mjs checks the models). Everything that comes from the instance or a uniform is.
  const corner = renderer.getContext().getExtension('WEBGL_provoking_vertex');
  if (corner) corner.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL);
  renderer.info.autoReset = false;
  renderer.autoClear = false;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // the last pass does tone and sRGB itself
  const world = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 2, 30000), fpCam = new THREE.PerspectiveCamera(60, 1, 0.02, 60);
  world.matrixWorldAutoUpdate = true;
  cam.shift = { x: 0, y: 0 };   // shift: moves the middle of the picture, in halves of the screen
  const sun = new THREE.Vector3(-0.57, 0.72, 0.40).normalize();
  const view = { W: 1, H: 1, DPR: 1, tall: true, safe: { top: 0, right: 0, bottom: 0, left: 0 } };
  const tier = { name: ctx.quality in TIERS ? ctx.quality : 'medium', ...TIERS[ctx.quality in TIERS ? ctx.quality : 'medium'] };

  // uniforms shared by every material
  const v3 = () => ({ value: new THREE.Vector3() }), v4 = (...a) => ({ value: new THREE.Vector4(...a) }), m4 = () => ({ value: new THREE.Matrix4() });
  const U = {
    uSun: { value: sun }, uPit: { value: new THREE.Vector2(-1e5, 1) }, uLake: { value: new THREE.Vector4(-1e5, 20, -1e5, 0) }, uLakeC: { value: new THREE.Vector3() }, uLakeM: { value: new THREE.Vector3() }, uSunRay: { value: new THREE.Vector4(0, 0, 1, 1) }, uLakeD: { value: new THREE.Vector4(0, 0, 0, -1e5) }, uCam: v3(), uTime: { value: 0 }, uPix: { value: 0.001 }, uTaps: { value: tier.taps }, uNoise: { value: null }, uShS: m4(), uShD: m4(), uShF: m4(), uShST: { value: null }, uShDT: { value: null }, uShFT: { value: null }, uShK: v4(), uProjF: { value: fpCam.projectionMatrix }, uBang: v4(0, 0, 0, 1), uBangC: v3(), uAir: v4(0.000085, 0.00015, 170, 0), uCloud: v4(0, 0, 0.8, 0.535), uSky: { value: null }, // the clouds of the place
       uSunCol: v3(), uAmbSky: v3(), uBounce: v3(), uAmbLow: v3(), uZenith: v3(), uMidSky: v3(), uHorizon: v3(), uHazeNear: v3(), uHazeFar: v3(), uGlow: v3(),
  };
  /** sets the light of a level: a table of colours (see LIGHTS in a place) */
  const setLight = (L) => {
    sun.copy(L.sun).normalize();
    for (const k in L.colours) U[k].value.copy(L.colours[k]);
    U.uAir.value.set(...L.air);
    U.uPit.value.set(...(L.pit || [-1e5, 1]));
    U.uCloud.value.z = L.cloud[0];
    U.uCloud.value.w = L.cloud[1];
  };

  // ---------------------------------------------------------------- drawing a full screen with one shader
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  quad.matrixAutoUpdate = false;
  quadScene.add(quad);
  const pass = (mat, target) => {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  };

  // The quad of the full-screen passes lives as long as the game. A billow, a flake or a drop may borrow its corners (geometry.setIndex(quad.geometry.index) ...), but freeing a geometry also deletes
  // the buffers it only borrowed, and from then on every pass would fail and the picture stand still. So whatever is borrowed is given back first.
  const lasting = new Set([quad.geometry.index, ...Object.values(quad.geometry.attributes)]);
  const free = (t) => {
    if (t.isBufferGeometry && t !== quad.geometry) {
      for (const k of Object.keys(t.attributes)) if (lasting.has(t.attributes[k])) t.deleteAttribute(k);
      if (lasting.has(t.index)) t.setIndex(null);
    } else if (t === quad.geometry) return;
    t.dispose?.();
  };

  /** everything one place or mission makes; dispose() frees it all and takes its things out of the world */
  function scope() {
    const trash = [], casters = [], group = new THREE.Group();
    group.matrixAutoUpdate = false;
    world.add(group);
    const keep = (o) => {
      trash.push(o);
      return o;
    };
    const own = { group, keep, shader: (o) => keep(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, ...o, uniforms: { ...U, ...o.uniforms }, vertexShader: ATMOS + o.vertexShader, fragmentShader: ATMOS + 'out vec4 o;\n' + o.fragmentShader,
    })),
    /** same program, a few values of its own */
    twin: (m, uniforms) => {
      const c = keep(new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, side: m.side, defines: m.defines, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader
      }));
      c.uniforms = { ...m.uniforms, ...uniforms };
      return c;
    },
    /** full screen pass */
    post: (fs, uniforms) => keep(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, vertexShader: FULL_VS, fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o;\n' + fs, depthTest: false, depthWrite: false
    })),
    /** a texture drawn once by the GPU */
    once: (w, h, fs, uniforms = {}, opt = {}) => {
      const rt = keep(new THREE.WebGLRenderTarget(
        w, h,
        {
          depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
          wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, ...opt
        }
      ));
      rt.bytes = w * h * (opt.format === THREE.RedFormat ? 1 : 4) * (opt.generateMipmaps === false ? 1 : 1.33);
      const m = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, uniforms, vertexShader: FULL_VS, fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o;\n' + fs, depthTest: false
      });
      pass(m, rt);
      m.dispose();
      return rt.texture;
    },
    /** meshes of a pack belong to the scope too */
    pack: (p) => {
      Object.values(p.geo).forEach((g) => keep(g));
      return p;
    },
    add: (m, order) => {
      m.frustumCulled = false;
      if (order != null) m.renderOrder = order;
      group.add(m);
      return m;
    },
    /** which: 'moving' (default), 'still' or 'hand' */
    shadowOf: (c, which = 'moving') => {
      shadow[which].add(c);
      casters.push(c);
      return c;
    },
    dispose() {
      world.remove(group);
      casters.forEach((c) => c.removeFromParent());
      casters.length = 0;
      for (const t of trash) free(t);
      trash.length = 0;
      group.clear();
    },
    bytes: () => { const seen = new Set(); return trash.reduce((s, t) => s + (t.bytes || 0) + (t.isBufferGeometry ? geoBytes(t, seen) : 0), 0); }, };
    return own;
  }
  /** seen: lists of corners that have been counted; pieces of one model share them */
  const geoBytes = (g, seen) => {
    let b = g.index ? g.index.count * g.index.array.BYTES_PER_ELEMENT : 0;
    for (const k in g.attributes) { const a = g.attributes[k]; if (seen.has(a)) continue; seen.add(a); b += a.count * a.itemSize * a.array.BYTES_PER_ELEMENT; }
    return b;
  };
  const base = scope();
  // R soft fbm, G cracks (0 = crack), BA slope of a rough height field
  U.uNoise.value = base.once(512, 512, NOISE + `
    void main() {
      float e = 1. / 512., h = hgt(vUv);
      o = vec4(fb(vUv, 5.), min(cell(vUv + .03 * fb(vUv, 7.), 11.) * 2.2, 1.), .5 + (hgt(vUv + vec2(e, 0.)) - h) * 7., .5 + (hgt(vUv + vec2(0., e)) - h) * 7.);
    }
  `, {}, { anisotropy: 4 });

  // ================================================================ sun shadows
  // Three maps: a big one for everything that stands still (drawn once, and again when something falls), a small one that follows the action, one for the rifle and its ledge.
  const depthMat = base.keep(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uQ: { value: new THREE.Vector4() } }, vertexShader: `
    uniform vec4 uQ;
    void main() {
      vec4 p = vec4(position * uQ.w + uQ.xyz, 1.);
#ifdef USE_INSTANCING
      p = instanceMatrix * p;
#endif
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
    }
  `, fragmentShader: 'precision highp float; out vec4 o; void main() { o = vec4(1.); }',
  }));
  const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
    shCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const SIDE = new THREE.Vector3(), HALF = new THREE.Vector3(), BALL = new THREE.Sphere();
  /** the ball around a thing that throws a shadow; null: many things, or nobody knows */
  const ballOf = (o) => (o.isInstancedMesh || o.geometry.isInstancedBufferGeometry || !o.geometry.boundingSphere ? null : BALL.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld));
  /** marks what may wait for the second picture: whatever lies farthest from where the eye looks. false: it is little enough for one */
  function halve(list) {
    const e = cam.matrixWorld.elements, rows = list.filter((o) => o.visible).map((o) => {
      const b = ballOf(o), d = b ? b.center.distanceTo(cam.position) : 1;
      return [o, b ? Math.acos(clamp(-((b.center.x - e[12]) * e[8] + (b.center.y - e[13]) * e[9] + (b.center.z - e[14]) * e[10]) / d, -1, 1)) - Math.asin(Math.min(1, b.radius / d)) : -9, (o.geometry.index?.count || 0) / 3 * (o.count || 1)];
    }).sort((x, y) => x[1] - y[1]), sum = rows.reduce((s, r) => s + r[2], 0);
    let n = 0;
    for (const o of list) o.half_ = false;
    if (sum < 60000) return false;
    for (const [o, , size] of rows) { if (n >= sum / 2) o.layers.mask = 2; o.half_ = true; n += size; }
    return true;
  }
  const shadowMap = (size) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, format: THREE.RedFormat, generateMipmaps: false });
    const d = rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    return rt;
  };
  // how far the big map is, when it is drawn in parts. fresh: something has changed; left: parts still to do; done: the map holds everything; bands: borders of the strips, or null for two halves
  const part = { fresh: true, left: 0, done: false, bands: null, sun: new THREE.Vector3(), last: new THREE.Matrix4() };
  const shadow = {
    maps: { stat: null, dyn: null, fp: null }, still: new THREE.Scene(), moving: new THREE.Scene(), hand: new THREE.Scene(),
    /** the big map no longer fits what stands there. It is drawn whole, or on phones in parts over a few pictures (drawStill) */
    get stale() { return part.fresh || part.left > 0; }, set stale(v) { part.fresh = v; if (!v) part.left = 0; },
    /** true: it comes in strips and may wait for a picture that has nothing else to do */
    get calm() { return !!this.crowd && part.done && part.sun.equals(sun); },
    /** a place with thousands of still things: { edges(side), show(side, lo, hi) }: its strips stand upright on the map, so that a tall tree lies in one of them, see ravine-plants.js */
    crowd: null, area: { at: new THREE.Vector3(170, 190, -700), half: 960, depth: 2600 }, // what the big map covers; a place sets it
       size() {
      // (re)makes the maps for the quality step
      const m = this.maps;
      for (const [k, s, u] of [['stat', tier.stat, 'uShST'], ['dyn', tier.dyn, 'uShDT'], ['fp', 1024, 'uShFT']]) if (m[k]?.width !== s) {
        m[k]?.depthTexture.dispose();
        m[k]?.dispose();
        m[k] = shadowMap(s);
        U[u].value = m[k].depthTexture;
      }
      U.uShK.value.y = 1 / tier.stat;
      U.uShK.value.w = 1 / tier.dyn;
      U.uShK.value.x = 1.1;
      this.stale = true;
    },
    aim(c, half, depth, out, from = sun) {
      shCam.position.copy(c).addScaledVector(from, depth * 0.5);
      shCam.up.set(0, 1, 0);
      shCam.lookAt(c);
      shCam.left = shCam.bottom = -half;
      shCam.right = shCam.top = half;
      shCam.near = 0;
      shCam.far = depth;
      shCam.updateProjectionMatrix();
      shCam.updateMatrixWorld();
      out.multiplyMatrices(BIAS, shCam.projectionMatrix).multiply(shCam.matrixWorldInverse);
    },
    draw(which, scene) {
      const rt = this.maps[which];
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, shCam);
    },
    /** a mesh that only throws a shadow */
    caster(g, q) {
      const m = new THREE.Mesh(g, depthMat);
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.onBeforeRender = () => {
        depthMat.uniforms.uQ.value.copy(q || g.userData.q);
        depthMat.uniformsNeedUpdate = true;
      };
      return m;
    },
    /** The big map. In one go it can take more triangles than the picture itself (the jungle: 770,000), so on phones (whole = false) it comes in parts:
     *  - the light has not moved: strip by strip, the others keep the shadows they had meanwhile. Nothing is ever missing; what has fallen loses its old shadow up to a quarter of a second late.
     *  - the light has moved (lightning): first what stands in front of the eye, the rest in the next picture. */
    drawStill(whole = true) {
      const a = this.area, rt = this.maps.stat, list = this.still.children, m = U.uShS.value, fresh = part.fresh;
      if (whole || fresh) {
        part.sun.copy(sun);
        part.last.copy(m);
      }
      this.aim(a.at, a.half, a.depth, m, part.sun);
      const side = SIDE.setFromMatrixColumn(shCam.matrixWorld, 0), all = () => { for (const o of list) o.layers.mask = 1; this.crowd?.show(side); };
      if (whole) {
        all();
        this.draw('stat', this.still);
        this.stale = false;
        part.done = true;
        return;
      }
      if (fresh) {
        part.fresh = false;
        part.bands = this.crowd && part.done && part.last.equals(m) ? this.crowd.edges(side) : null;
        if (part.bands) part.left = part.bands.length - 1;
        else {
          all();
          part.left = halve(list) ? 2 : 1;
        }
      }
      part.left--;
      if (part.bands) {
        const lo = part.bands[part.left], hi = part.bands[part.left + 1], col = (v) => (v / a.half * 0.5 + 0.5) * rt.width, x = Math.max(0, Math.floor(col(lo))), end = Math.min(rt.width, Math.ceil(col(hi)));
        for (const o of list) {
          const e = o.matrixWorld.elements, box = !o.isInstancedMesh && !o.geometry.isInstancedBufferGeometry && e[0] === 1 && e[5] === 1 && !e[12] && !e[14] && o.geometry.boundingBox;
          let v = 0, r = 1e9;
          if (box) { box.getCenter(BALL.center); box.getSize(HALF).multiplyScalar(0.5); v = BALL.center.sub(a.at).dot(side); r = HALF.x * Math.abs(side.x) + HALF.y * Math.abs(side.y) + HALF.z * Math.abs(side.z); }
          else if (ballOf(o)) { v = BALL.center.sub(a.at).dot(side); r = BALL.radius; }
          o.layers.mask = v + r > lo - 4 && v - r < hi + 4 ? 1 : 2;
        }
        this.crowd.show(side, lo - 4, hi + 4);
        rt.scissor.set(x, 0, end - x, rt.height);
        rt.scissorTest = true;
        this.draw('stat', this.still);
        rt.scissorTest = false;
        return;
      }
      if (part.done = !part.left) for (const o of list) if (o.half_) o.layers.mask ^= 3;
      if (fresh) this.draw('stat', this.still);
      else {
        renderer.setRenderTarget(rt);      // the second half comes on top of the first
        renderer.render(this.still, shCam);
      }
    },
    drawMoving(at, half) {
      this.aim(at, half, Math.max(half * 5, 900), U.uShD.value);
      U.uShK.value.z = 0.05 + half * 0.0024 * (1024 / tier.dyn + 1) * 0.5;
      this.draw('dyn', this.moving);
    },
    drawHand(at) {
      this.aim(at, 1.12, 6, U.uShF.value);
      this.draw('fp', this.hand);
    },
  };

  /** everything that depends on the camera, once its place and angle are known */
  const frustum = new THREE.Frustum(), M4 = new THREE.Matrix4(), sph = new THREE.Sphere();
  function lens() {
    cam.updateProjectionMatrix();
    if (cam.shift.x || cam.shift.y) {
      cam.projectionMatrix.elements[8] -= cam.shift.x;
      cam.projectionMatrix.elements[9] += cam.shift.y;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    U.uCam.value.copy(cam.position);
    U.uPix.value = 2 * Math.tan(cam.fov * RAD / 2) / (view.H * view.DPR);
    fpCam.fov = cam.fov;
    fpCam.aspect = cam.aspect;
    fpCam.updateProjectionMatrix();
    if (cam.shift.x || cam.shift.y) {
      fpCam.projectionMatrix.elements[8] -= cam.shift.x;
      fpCam.projectionMatrix.elements[9] += cam.shift.y;
    }
  }
  /** is a ball in the picture? glass: half angle of the scope, only what is inside the round glass counts then */
  function seen(p, r, glass = 0) {
    sph.center.copy(p);
    sph.radius = r;
    if (!frustum.intersectsSphere(sph)) return false;
    if (!glass) return true;
    const e = cam.matrixWorld.elements, x = p.x - e[12], y = p.y - e[13], z = p.z - e[14], d = Math.hypot(x, y, z);
    return d < r || Math.acos(clamp(-(x * e[8] + y * e[9] + z * e[10]) / d, -1, 1)) - Math.asin(r / d) < glass * 1.03;
  }

  const AWAY = new THREE.Vector3();
  /** a wall in short pieces, for shown(). Where water mirrors the land nothing would be saved, only more draws made: there it stays whole */
  const inPieces = (g, most, bones) => (tier.mirror ? [g] : cutApart(g, most, true, bones));
  /** is a piece of land in the picture? A piece on its own knows it best; where water mirrors the land, the wall it belongs to decides, because the mirror shows what lies above the picture */
  function shown(g, glass = 0) {
    const b = tier.mirror && g.userData.whole || g.boundingSphere;
    if (!seen(b.center, b.radius, glass)) return false;
    if (tier.mirror) return true;
    // all its triangles turn their backs: the graphics chip would throw every single one away
    const f = g.userData.face;
    if (f) { AWAY.copy(b.center).sub(cam.position); if (AWAY.dot(f.axis) >= f.turn * AWAY.length() + b.radius) return false; }
    return !g.boundingBox || frustum.intersectsBox(g.boundingBox);
  }

  shadow.size();
  return { renderer, canvas, world, cam, fpCam, sun, view, tier, U, scope, base, pass, quad, shadow, lens, seen, shown, inPieces, frustum, setLight, setTier(name) {
    Object.assign(tier, TIERS[name], { name });
    U.uTaps.value = tier.taps;
    shadow.size();
  },
  dispose() {
    base.dispose();
    quad.geometry.dispose();
    for (const k in shadow.maps) {
      shadow.maps[k].depthTexture.dispose();
      shadow.maps[k].dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();
  }, };
}
