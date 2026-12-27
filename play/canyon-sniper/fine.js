// Rock for the glass: at 1,000 m a triangle of the land fills a third of the scope and its edges look like paper. Here every triangle is cut into many small ones on the graphics
// chip (one template, one instance for each triangle of the land), and the vertex shader moves each corner by a shape of the place's own. No file grows, and nothing is drawn while the scope is down.
// The shape may depend on the place and the normal only, so neighbours stay closed. All cells on screen are cut the same way, so no seams open either.
import * as THREE from 'three';

/** goes in front of a vertex shader: FINE(aP0, aP1, aP2) is the corner between the three corners of the land, the same for aN, aC and aU */
export const FINE_GLSL = /* glsl */`
in vec4 aP0, aP1, aP2, aN0, aN1, aN2, aC0, aC1, aC2; in vec2 aU0, aU1, aU2;
#define FINE(a, b, c) (a * position.x + b * position.y + c * position.z)
`;

/**
 * geos: meshes of one pack that share a lattice (userData.q). cell: size of a piece in metres, small enough that a glass shows few of them. cuts: into how many parts each edge is cut
 * -> [{ geometry, at, r }] one for each piece; draw those that core.seen(at, r, glass)
 */
export function cutFine(geos, { cell = 80, cuts = 5 } = {}) {
  // the template: corners as shares of the three corners of a triangle
  const T = [], I = [], id = {};
  for (let i = 0; i <= cuts; i++) for (let j = 0; j <= cuts - i; j++) {
    id[i + '.' + j] = T.length / 3;
    T.push((cuts - i - j) / cuts, i / cuts, j / cuts);
  }
  for (let i = 0; i < cuts; i++) for (let j = 0; j < cuts - i; j++) {
    I.push(id[i + '.' + j], id[(i + 1) + '.' + j], id[i + '.' + (j + 1)]);
    if (j < cuts - i - 1) I.push(id[(i + 1) + '.' + j], id[(i + 1) + '.' + (j + 1)], id[i + '.' + (j + 1)]);
  }
  const position = new THREE.BufferAttribute(new Float32Array(T), 3), index = new THREE.BufferAttribute(new Uint16Array(I), 1), q = geos[0].userData.q, cells = new Map();
  geos.forEach((g) => {
    const P = g.attributes.position.array, ix = g.index.array;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 4, b = ix[t + 1] * 4, c = ix[t + 2] * 4, k = q.w / 32767 / 3,
        x = (P[a] + P[b] + P[c]) * k, y = (P[a + 1] + P[b + 1] + P[c + 1]) * k, z = (P[a + 2] + P[b + 2] + P[c + 2]) * k, key = `${Math.floor(x / cell)},${Math.floor(y / cell / 1.6)},${Math.floor(z / cell)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(g, t);
    }
  });
  const out = [], lo = new THREE.Vector3(), hi = new THREE.Vector3(), v = new THREE.Vector3();
  for (const list of cells.values()) {
    const n = list.length / 2, geometry = new THREE.InstancedBufferGeometry(), src = geos[0].attributes;
    geometry.setAttribute('position', position);
    geometry.setIndex(index);
    geometry.instanceCount = n;
    lo.setScalar(1e9);
    hi.setScalar(-1e9);
    for (const [name, to] of [['position', 'aP'], ['aN', 'aN'], ['aC', 'aC'], ['aU', 'aU']]) {
      if (!src[name]) continue;
      const w = src[name].itemSize, all = new src[name].array.constructor(n * 3 * w);
      for (let i = 0; i < n; i++) {
        const g = list[i * 2], t = list[i * 2 + 1], A = g.attributes[name].array, ix = g.index.array;
        for (let c = 0; c < 3; c++) {
          const o = ix[t + c] * w;
          for (let k = 0; k < w; k++) all[(i * 3 + c) * w + k] = A[o + k];
          if (name === 'position') { v.set(A[o], A[o + 1], A[o + 2]); lo.min(v); hi.max(v); }
        }
      }
      const buffer = new THREE.InstancedInterleavedBuffer(all, w * 3, 1);
      for (let c = 0; c < 3; c++) geometry.setAttribute(to + c, new THREE.InterleavedBufferAttribute(buffer, w, c * w, src[name].normalized));
    }
    lo.multiplyScalar(q.w / 32767);
    hi.multiplyScalar(q.w / 32767);
    const at = new THREE.Vector3().addVectors(lo, hi).multiplyScalar(0.5), r = lo.distanceTo(hi) / 2 + 3;
    at.x += q.x;
    at.y += q.y;
    at.z += q.z;
    geometry.boundingSphere = new THREE.Sphere(at, r);
    out.push({ geometry, at, r });
  }
  return out;
}

/**
 * Depth for walls, seen through the glass. uStones: heights of the broken stones (0 deep, 1 out). lod: how blurred. The ray walks into the rock until it meets a stone,
 * and the sun has to find its way out again. Everything happens in the plane of the picture: `step` is how far the picture moves for one metre along the ray.
 */
export const RELIEF_GLSL = /* glsl */`
uniform sampler2D uStones; uniform vec2 uRays;   // steps into the rock, steps towards the sun
// from: where the ray meets the wall (picture). into: the way through the whole depth. Gives how far it came (0..1) and the height there
vec2 walkIn(vec2 from, vec2 into, float lod) {
  float h = 0., last = 0., t = 0.;
  for (float i = 1.; i <= uRays.x; i++) {
    t = i / uRays.x; h = textureLod(uStones, from + into * t, lod).r;
    if (h > 1. - t) { t -= (h - 1. + t) / max(h - last + 1. / uRays.x, .02) / uRays.x; break; }
    last = h;
  }
  return vec2(t, textureLod(uStones, from + into * t, lod).r);
}
// out_: the way to the sun until it has left the stones, 1 - own high
float walkOut(vec2 at, vec2 out_, float own, float lod) {
  float lit = 1.;
  for (float i = 1.; i <= uRays.y; i++) {
    float s = i / uRays.y; s *= s * .85 + .15;
    lit = min(lit, 1. - smoothstep(0., .05 + .10 * s, textureLod(uStones, at + out_ * s, lod).r - own - s * (1. - own)));
  }
  return lit;
}
`;

/**
 * Bushes and boulders on the ground, only through the glass: one round body in a cell, cut with the ray itself, so that it stands up even where one looks along the ground.
 * p: where the ray d meets the ground, G: its normal. s: size of a cell. k: share of cells with a body, height to width, roughness (below 1 it is a stone with flat sides).
 * far: how many cells back along the ray one can still stand in the way (3 along the ground, 2 towards the sun).
 * Gives how far before the ground the body was met, 0 = not. With d = -uSun it tells whether the body stands in the sun.
 */
export const BODY_GLSL = /* glsl */`
float body(vec3 p, vec3 d, vec3 G, float s, vec3 k, int far, out vec3 n, out float id) {
  float best = 0.; vec2 way = normalize(d.xz + 1e-5), was = vec2(1e9);
  n = G; id = 0.;
  if (k.x > .02) for (int i = 0; i < far; i++) {
    vec2 c0 = floor((p.xz - way * s * (float(i) * .60 - .04)) / s);
    if (c0 == was) continue;
    was = c0;
    float h = fract(sin(dot(c0, vec2(12.98, 78.23)) + s) * 43758.5), h2 = fract(h * 157.3), h3 = fract(h * 917.1);
    if (h > k.x) continue;
    vec2 c = (c0 + .24 + .52 * vec2(h2, h3)) * s; float r = s * (.05 + .16 * h2 * h3 + .05 * h3);
    vec3 q = p - vec3(c.x, p.y - (G.x * (c.x - p.x) + G.z * (c.y - p.z)) / max(G.y, .3), c.y), u = vec3(1., 1. / k.y, 1.), o = q * u, e = d * u;
    float a = dot(e, e), b = dot(o, e), w = b * b - a * (dot(o, o) - r * r * 1.7);
    if (w < 0.) continue;
    vec3 near = p - d * b / a;
    r *= 1. + k.z * (textureLod(uNoise, vec2(near.x + near.z * .7, near.y * 1.3 + near.z * .4) / (s * .42) + h, 1.).a - .5);
    w = b * b - a * (dot(o, o) - r * r);
    if (w < 0.) continue;
    float t = (-b - sqrt(w)) / a, away = (-b + sqrt(w)) / a; vec3 m = normalize((o + e * t) * u);
    if (k.z < 1.) for (int j = 0; j < 5; j++) {
      float g = h * 40. + float(j) * 2.4; vec3 f = normalize(vec3(cos(g), .25 + .9 * fract(g * 1.7), sin(g)));
      float to = r * k.y * (.58 + .30 * fract(g * 3.1)) * (1. + .5 * (1. - f.y)) - dot(q, f), dn = dot(d, f), x = to / dn;
      if (dn < 0.) { if (x > t) { t = x; m = f; } } else away = min(away, x);
    }
    if (t < away && t < best) { best = t; n = m; id = h2; }
  }
  return -best;
}
`;

/** how far stone may move away from the land it is made of: hardly outwards, or it would grow over things that stand or hang on it, and not far inwards, or they would float */
export const KEEP_GLSL = 'float keep_(float h) { return h > 0. ? .35 * (1. - exp(-h / .35)) : -2.4 * (1. - exp(h / 2.4)); }\n';

/**
 * Smooth over the flat sides of the land: every new corner is drawn towards the round surface that the normals of the three old corners describe. k: how much, 0..1.
 * most: how far at the very most, in units of the lattice (metres / uQ.w): large triangles would bulge over what stands in front of them.
 * Along an edge only its two ends count, so neighbours stay closed as long as k depends on the place and the normal only.
 */
export const ROUND_GLSL = /* glsl */`
vec3 rounded(vec3 p, float k, float most) {
  vec3 q = vec3(0.); vec3 a = aP0.xyz, b = aP1.xyz, c = aP2.xyz, na = normalize(aN0.xyz), nb = normalize(aN1.xyz), nc = normalize(aN2.xyz);
  q = (p - na * dot(p - a, na)) * position.x + (p - nb * dot(p - b, nb)) * position.y + (p - nc * dot(p - c, nc)) * position.z;
  q = (q - p) * k; return p + q * most / (most + length(q));
}
`;

/**
 * A wall with depth, for any place (needs RELIEF_GLSL in front of it). wall(): where the ray really meets the stones. on(): a picture on that wall, thrown on from the side or from the front;
 * at a corner the two melt into each other. slope(): the normal that such a picture gives. u, v are metres along the wall and up.
 */
export const WALL_GLSL = /* glsl */`
struct Wall { bool side; float lean, mixed, deep, lod, own, hollow; vec2 u, gx, gy, v, hx, hy; };
vec2 flatten(vec3 q, bool side) { return side ? vec2(q.z + q.x * .3, q.y) : vec2(q.x - q.z * .3, q.y); }
// d: way of the ray. W: normal of the big shape, G: with the small bumps. shift: how far the beds are moved up here. depth: metres. size: metres in one picture of uStones, o: where in it. texels: its width
Wall wall(vec3 p, vec3 dx, vec3 dy, vec3 d, vec3 W, vec3 G, float steep, float shift, float depth, vec2 size, vec2 o, float texels, float px) {
  Wall w; vec3 A = abs(W); A *= A; A *= A; w.lean = (A.x - A.z) / (A.x + A.z + 1e-4); w.mixed = smoothstep(-.3, .3, w.lean); w.side = w.lean > 0.;
  w.u = flatten(p, w.side) + vec2(0., shift); w.gx = flatten(dx, w.side); w.gy = flatten(dy, w.side); w.v = flatten(p, !w.side) + vec2(0., shift); w.hx = flatten(dx, !w.side); w.hy = flatten(dy, !w.side);
  w.deep = depth * steep * smoothstep(0., .5, abs(w.lean)) * smoothstep(.4, .2, px); w.lod = log2(max(px * texels / size.x, 1.)); w.own = .5; w.hollow = 1.;
  if (w.deep > .02) {
    vec2 o2 = w.side ? o : o + .37, into = flatten(d, w.side) * w.deep / max(-dot(d, G), .24), q = w.u - into * .35, k = walkIn(q / size + o2, into / size, w.lod);
    w.u = q + into * k.x; w.own = k.y; w.hollow = clamp(1. - (textureLod(uStones, w.u / size + o2, w.lod + 4.5).r - w.own) * 2.5, .24, 1.15);
  }
  return w;
}
vec4 on(sampler2D t, Wall w, vec2 k, vec2 o) {
  vec4 a = textureGrad(t, w.u / k + (w.side ? o : o + .37), w.gx / k, w.gy / k);
  if (abs(w.lean) < .3) a = mix(a, textureGrad(t, w.v / k + (w.side ? o + .37 : o), w.hx / k, w.hy / k), w.side ? 1. - w.mixed : w.mixed);
  return a;
}
vec3 slope(vec3 G, Wall w, vec2 s) {
  vec3 a = w.side ? vec3(0., 0., 1.) : vec3(1., 0., 0.), T = normalize(a - G * dot(a, G) + 1e-5), B = normalize(vec3(0., 1., 0.) - G * G.y + 1e-5);
  return normalize(G - T * s.x - B * s.y);
}
// how much sun finds its way between the stones
float between(Wall w, vec3 G, vec2 size, vec2 o) { return w.deep < .2 ? 1. : walkOut(w.u / size + (w.side ? o : o + .37), flatten(uSun, w.side) / size * min(w.deep * (1. - w.own) / max(dot(uSun, G), .08), 12.), w.own, w.lod); }
`;

/** the finest grain of all: two sheets of noise, turned against each other and of sizes that never meet, so that no row repeats. q: metres on the surface, seen from the side */
export const GRAIN_GLSL = /* glsl */`
vec4 grain(vec3 p, float s) { vec2 q = vec2(p.x - p.z + p.y * .3, p.y - p.x * .35 + p.z * .2) / s; return (texture(uNoise, q) * .55 + texture(uNoise, vec2(q.x * .53 + q.y * .85, q.y * .53 - q.x * .85) * 1.37 + .31) * .45 - .5) * 1.4 + .5; }
// the smallest one: too small for anybody to see it repeat
vec4 dustOf(vec3 p, float s) { return texture(uNoise, vec2(p.x - p.z + p.y * .3, p.y - p.x * .35 + p.z * .2) / s); }
`;

/** the rocks of a place a second time, cut finely, shown only while the scope is up. list: [[geometries of one lattice, material, { cell, cuts }] ...]. look(glass) says whether they are shown: then hide the coarse ones */
export function fineRocks(core, own, list) {
  const meshes = [];
  for (const [geos, mat, opt, tag] of list) for (const c of cutFine(geos, opt)) {
    const m = new THREE.Mesh(own.keep(c.geometry), mat), q = geos[0].userData.q;
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    m.frustumCulled = false;
    m.userData = { at: c.at, r: c.r, tag };
    m.visible = !meshes.length;            // one is there for the warm-up
    m.onBeforeRender = () => { mat.uniforms.uQ.value.copy(q); mat.uniformsNeedUpdate = true; };
    own.group.add(m);
    meshes.push(m);
  }
  const eye = core.cam.position;
  return {
    meshes,
    /** gone(tag): true = this one is not there at the moment */
    look(glass, gone) {
      if (core.coarse) glass = 0;      // only for tests: the simple rock through the glass (dev/canyon-sniper/scope/covered.mjs)
      for (const m of meshes) {
        const o = m.userData;
        m.visible = glass > 0 && !gone?.(o.tag) && core.seen(o.at, o.r, glass);
        if (m.visible) m.renderOrder = 0.1 + Math.max(0, o.at.distanceTo(eye) - o.r) * 1e-4;     // near ones first: what lies behind them is never shaded
      }
      return glass > 0;
    },
  };
}
