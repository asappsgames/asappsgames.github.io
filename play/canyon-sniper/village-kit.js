// What the villages of the game have in common (needles-village.js, gorge-village.js): rooms with somebody at home, houses in crowds, wood and rope, lamps, prayer flags. Everything stands still, so each kind is one mesh and one call.
import * as THREE from 'three';
import { YUP, rng } from './core.js';
import { PREMUL } from './fx.js';

/** what one has come for: some light of its own, so that its colours stay colours in shade and against the sun, and only a part of the haze (keep: how much of the way counts) */
export function vivid(mat, self, keep = 0.56) {
  mat.fragmentShader = mat.fragmentShader.replace('col += uFlash * vec3(.5, .9, 1.)', `if (id != 5) col += alb * ${self.toFixed(3)}; col += uFlash * vec3(.5, .9, 1.)`).replace('o = vec4(haze(col, vP), 1.);', `o = vec4(haze(col, mix(uCam, vP, ${keep.toFixed(3)})), 1.);`);
  return mat;
}
/** the enemy in the snow: signal red, ivory and gold. Nothing else in the ice gorge is red */
export const SIGNAL = { 0: ['#4c4b52', 0.9, 0.42], 1: ['#f0b24a', 1, 0.26], 2: ['#c9260f', 0, 0.30], 9: ['#e08a5a', 1, 0.3], 10: ['#4a0e10', 0, 0.4], 11: ['#f4e4c6', 0, 0.36] };

/** cones of light from lamps that move, one draw for all of them. put(p: the lamp, d: where it shines (length 1), len, r: how wide at its end, c: colour) every frame, then done() */
export function createCones(own, most) {
  const g = own.keep(new THREE.InstancedBufferGeometry()), c = new THREE.ConeGeometry(1, 1, 14, 1, true);
  c.translate(0, -0.5, 0); c.rotateX(-Math.PI / 2); g.setIndex(c.index.clone()); g.setAttribute('position', c.attributes.position.clone()); c.dispose();
  const [P, D, C] = ['iP', 'iD', 'iC'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
  const mesh = own.add(new THREE.Mesh(g, own.shader({ ...PREMUL, side: THREE.DoubleSide, vertexShader: `in vec4 iP, iD, iC; out vec3 vP, vN, vC; out float vZ; void main() {
      vec3 f = iD.xyz, r = normalize(cross(vec3(0., 1., 0.), f) + 1e-4), u = cross(f, r); vZ = position.z; vC = iC.rgb; vN = r * position.x + u * position.y; vP = iP.xyz + vN * iD.w + f * position.z * iP.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    // bright where the shell looks at the eye, nothing at its rim: so it has no edge. (max: at a smoothed edge vZ is a little more than 1, and a power of less than nothing is a black dot)
    fragmentShader: 'in vec3 vP, vN, vC; in float vZ; void main() { float k = pow(abs(dot(normalize(vN + 1e-5), normalize(vP - uCam))), 1.7) * pow(max(1. - vZ, 0.), 1.5) * smoothstep(0., .04, vZ) * (.7 + .6 * texture(uNoise, vP.xz / 23. + vP.y / 17. - uTime * .02).r); o = vec4(vC * k, 0.); }' })), 6.5);
  mesh.frustumCulled = false;
  let n = 0;
  return { mesh, put(p, d, len, r, c) { if (n >= most) return; P.array.set([p.x, p.y, p.z, len], n * 4); D.array.set([d.x, d.y, d.z, r], n * 4); C.array.set([...c, 0], n++ * 4); }, done() { g.instanceCount = n; mesh.visible = n > 0; P.needsUpdate = D.needsUpdate = C.needsUpdate = true; n = 0; } };
}

/** a material of metals.metal() whose windows (ember of the tint .72, shade 0 at the floor and 1 at the ceiling) show who is at home */
export function lit(mat, self = 0, dim = null) {   // self: light of its own, so that the red stays red against the sun; and only half the haze: what one has come for must not drown in it
  // dim: { uniforms, glsl, add }, with a function float dim(vec3 p): how much of the light in the windows is on, 0..1. add: more light for the walls (col, alb, vP, N)
  if (dim) { Object.assign(mat.uniforms, dim.uniforms); mat.fragmentShader = dim.glsl + mat.fragmentShader; if (dim.add) mat.fragmentShader = mat.fragmentShader.replace('col += uFlash * vec3(.5, .9, 1.)', `${dim.add} col += uFlash * vec3(.5, .9, 1.)`); }
  if (self) vivid(mat, self);
  mat.fragmentShader = mat.fragmentShader.replace('if (id == 15 && uHeat < .2) {', /* glsl */`if (id == 5 && tint > .705 && tint < .74) {
        bool long_ = A.x > A.z; float along = long_ ? vL.z : vL.x, h = vS.x * 2.75, seed_ = uSeed * 23. + floor(vL.y / 3.1) * 2.7 + (long_ ? step(0., vO.x) * 3.1 : 7. + step(0., vO.z) * 1.7), soft = .035 + px * .8, who = 0.;
#ifdef HOME
        seed_ += floor((vP.x + vP.z) / 22.) * 1.7;
#endif
        for (int i = 0; i < 3; i++) {
          float f = float(i), go = uTime * (.38 + .11 * f) + seed_ + f * 2.1; vec2 p = vec2(along - (f - 1.) * 2.9 - 1.15 * sin(go), h - .07 * abs(sin(uTime * (3.1 + f * .5) + seed_)) * step(.3, abs(cos(go))));
          who = max(who, smoothstep(1. + soft * 2.4, 1. - soft * 2.4, min(length(vec2(p.x / .47, (p.y - .66) / .62)), length(p - vec2(0., 1.44)) / .31)));
          who = max(who, smoothstep(soft, -soft, abs(p.x) - (2.24 - p.y)) * step(1.72, p.y) * step(p.y, 2.24));
          float up = .8 + .5 * sin(uTime * 1.7 + seed_ + f); vec2 a = p - vec2(.42, 1.02), d = vec2(cos(up), sin(up)); float k = clamp(dot(a, d), 0., .62); who = max(who, smoothstep(.09 + soft, .09 - soft, length(a - d * k)));
        }
        float lamp = .62 + .75 * exp(-pow((h - 2.15) * 1.1, 2.)) + .14 * sin(along * 2.19 + seed_) + .10 * (texture(uNoise, vec2(along * .31, h * .23 + uTime * .02)).r - .5);
        col = vec3(3.6, 1.42, .30) * lamp * mix(1., .12, who * smoothstep(1.2, .25, px)) * mix(vec3(1.), vec3(1.15, .55, .35), who) * (.55 + .45 * uHeat)${dim ? ' * (.06 + .94 * dim(vP))' : ''};
      }
      if (id == 15 && uHeat < .2) {`);
  return mat;
}

/** free(x, y, z): may something hang there? uGone: { value: Float32Array }, group g is hidden while its number is above .5 (0: always there). dim: see lit(). cloths: the colours of the flags. snow: it lies on everything that is level */
export function villageKit(core, metals, own, pack, { free = () => true, uGone = { value: new Float32Array(1) }, dim = null, cloths = [], snow = false, seed = 31 } = {}) {
  const r = rng(seed), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = V(), V2 = V(), V3 = V();
  const HIDE = `uniform float uGone[${uGone.value.length}];`, gone = 'uGone[int(aG + .5)] > .5';
  /** a crowd of one model: near and far geometry, filled by whoever knows which of them are in the picture */
  const crowd = (name, cap, m_) => {
    const near = pack.geo[name], far = pack.geo[name + '_far'], m = new THREE.InstancedMesh(far, m_, cap);
    own.keep(m); m.frustumCulled = false; m.count = 0; m.visible = false; m.matrixAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.userData = { near, far };
    m.onBeforeRender = () => { const u = m_.uniforms; u.uQ.value.copy(m.geometry.userData.q); u.uUs.value = m.geometry.userData.us; u.uSand.value = 0; u.uSeed.value = 0.4; u.uHeat.value = 1; m_.uniformsNeedUpdate = true; };
    own.group.add(m);
    return m;
  };
  const P = [], N = [], C = [], I = [], lamps = [], cloth = [];      // C: brightness, metres along it, group
  const quad = (a, b, c, d, g, ao, u0 = 0, u1 = 0) => { const i = P.length / 3; V1.copy(b).sub(a); V2.copy(d).sub(a); V3.crossVectors(V1, V2).normalize(); for (const [p, u] of [[a, u0], [b, u1], [c, u1], [d, u0]]) { P.push(p.x, p.y, p.z); N.push(V3.x, V3.y, V3.z); C.push(ao, u, g); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const post = (p, h, w, g, ao = 0.6) => { quad(V(p.x - w, p.y, p.z), V(p.x + w, p.y, p.z), V(p.x + w, p.y + h, p.z), V(p.x - w, p.y + h, p.z), g, ao); quad(V(p.x, p.y, p.z - w), V(p.x, p.y, p.z + w), V(p.x, p.y + h, p.z + w), V(p.x, p.y + h, p.z - w), g, ao); };
  const lamp = (p, size, c, g) => { if (free(p.x, p.y, p.z)) lamps.push([p.x, p.y, p.z, size, ...c, g, r()]); };
  /** something that hangs between two points: each(p, q, sideways, metres so far, metres then) for every piece */
  const strip = (a, b, sag, w, g, ao, each, n = 14, dy = 0) => { const at = (t) => V().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t) + dy), s = V().crossVectors(V1.copy(b).sub(a).setY(0).normalize(), YUP).multiplyScalar(w), L = a.distanceTo(b); for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n); each(p, q, s, L * i / n, L * (i + 1) / n); } return at; };
  /** a rope bridge with a lantern every few metres. k: how big */
  function bridge(a, b, k, colour, sag = a.distanceTo(b) * 0.11) {
    const at = strip(a, b, sag, 0.75 * k, 0, 1, (p, q, s, u0, u1) => { quad(p.clone().add(s), q.clone().add(s), q.clone().sub(s), p.clone().sub(s), 0, 1, u0, u1); for (const e of [1, -1]) { const h = V(0, 1.25 * k, 0), w = V(0, 0.09 * k, 0), o = s.clone().multiplyScalar(e); quad(p.clone().add(o).add(h), q.clone().add(o).add(h), q.clone().add(o).add(h).sub(w), p.clone().add(o).add(h).sub(w), 0, 0.7); } });
    const m = Math.max(3, Math.round(a.distanceTo(b) / (6.5 * k))); for (let t = 0; t <= m; t++) { const p = at(t / m); post(p, 1.9 * k, 0.05 * k, 0); lamp(p.setY(p.y + 1.7 * k), 2.6 * k, colour, 0); }
  }
  /** a string with n flags between two points. k: how big */
  function string(a, b, n, k) {
    const L = a.distanceTo(b), at = strip(a, b, L * 0.09, 0, 0, 0.5, (p, q) => { const w = V(0, 0.055 * k, 0); quad(p, q, q.clone().sub(w), p.clone().sub(w), 0, 0.5); }), d = V(b.x - a.x, 0, b.z - a.z).normalize();
    for (let t = 0; t < n; t++) { const p = at((t + 0.8) / (n + 0.6)); if (free(p.x, p.y, p.z)) cloth.push([p.x, p.y, p.z, Math.min(1.45 * k, L / n * 0.82), d.x, d.z, t % cloths.length, r()]); }
  }
  /** makes the meshes out of everything that was put there */
  function build() {
    const wood = own.keep(new THREE.BufferGeometry());
    wood.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); wood.setAttribute('aN', new THREE.Int8BufferAttribute(N.map((x) => Math.round(x * 127)), 3, true)); wood.setAttribute('aW', new THREE.Float32BufferAttribute(C, 3)); wood.setIndex(I);
    const woodMesh = own.add(new THREE.Mesh(wood, own.shader({
      side: THREE.DoubleSide, defines: snow ? { SNOW: 1 } : {}, uniforms: { uGone }, vertexShader: `
      ${HIDE} in vec3 aN, aW; out vec3 vP, vN; out vec2 vW;
      void main() { float aG = aW.z; vP = position; vN = aN; vW = aW.xy; gl_Position = ${gone} ? vec4(9., 9., 9., 1.) : projectionMatrix * viewMatrix * vec4(position, 1.); }`, fragmentShader: `
      in vec3 vP, vN; in vec2 vW;
      void main() {
        vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float px = distance(uCam, vP) * uPix, near = smoothstep(.30, .08, px), b = fract(vW.y / .62);
        vec3 alb = mix(vec3(.30, .165, .095), vec3(.44, .27, .17), texture(uNoise, vec2(vW.y * .37, vP.y * .1)).r); alb *= vW.x * mix(1., mix(.45, 1.1, smoothstep(.0, .14, min(b, 1. - b))), near * step(.01, vW.y));
  #ifdef SNOW
        alb = mix(alb, vec3(.72, .78, .88), smoothstep(.45, .8, normalize(vN).y) * smoothstep(.02, .5, vW.x));
  #endif
        float nl = max(dot(N, uSun), 0.), sh = nl > 0. ? sunAt(vP, N, 1.) : 0.;
        o = vec4(haze(alb * (uSunCol * nl * sh + uAmbSky * (.8 + .5 * N.y) * 1.4 + uBounce * (.45 - .4 * N.y) + bang(vP, N)), vP), 1.);
      }`
    }), 1));

    // ================================================================ lamps: too many for the lamps of the machines, and they never move
    const inst = (g, name, list, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), n); g.setAttribute(name, a); return a; }, square = () => { const g = own.keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
    const lampGeo = square(); inst(lampGeo, 'aA', lamps.map((l) => l.slice(0, 4)), 4); inst(lampGeo, 'aB', lamps.map((l) => l.slice(4, 7)), 3); inst(lampGeo, 'aC', lamps.map((l) => l.slice(7)), 2); lampGeo.instanceCount = lamps.length;
    const lampMesh = own.add(new THREE.Mesh(lampGeo, own.shader({
      ...PREMUL, uniforms: { uGone, ...dim?.uniforms }, vertexShader: `
      ${HIDE} in vec4 aA; in vec3 aB; in vec2 aC; out vec2 vQ; out vec3 vC;
      ${dim ? dim.glsl : ''} void main() {
        float aG = aC.x; vQ = position.xy; vec4 v = viewMatrix * vec4(aA.xyz, 1.); float D = -v.z, s = max(aA.w, 5.5 * D * uPix); v.xyz *= 1. - min(1.4 * aA.w, 3.) / D; v.xy += position.xy * s;
        vC = aB * (.80 + .14 * sin(uTime * (1.1 + 2. * aC.y) + aC.y * 60.) + .06 * sin(uTime * 7.3 + aC.y * 90.)) * exp(-D * .00042) * min(1., .25 + aA.w / s)${dim ? ' * dim(aA.xyz)' : ''}; gl_Position = ${gone} || D < 1. ? vec4(9., 9., 9., 1.) : projectionMatrix * v;
      }`, fragmentShader: `
      in vec2 vQ; in vec3 vC; void main() { float r = length(vQ); if (r > 1.) discard; o = vec4(vC * (exp(-r * r * 9.) * .42 + exp(-r * r * 60.) * 1.1) * smoothstep(1., .7, r), 0.); }`
    }), 13));

    // ================================================================ prayer flags
    const flagGeo = own.keep(new THREE.InstancedBufferGeometry()); { const b = new THREE.PlaneGeometry(1, 1, 2, 4); flagGeo.setIndex(b.index.clone()); flagGeo.setAttribute('position', b.attributes.position.clone()); b.dispose(); }
    inst(flagGeo, 'aA', cloth.map((c) => c.slice(0, 4)), 4); inst(flagGeo, 'aB', cloth.map((c) => c.slice(4, 6).concat(c[7])), 3); inst(flagGeo, 'aC', cloth.map((c) => cloths[c[6]]), 3); flagGeo.instanceCount = cloth.length;
    const uWind = { value: 1 };
    const flagMesh = own.add(new THREE.Mesh(flagGeo, own.shader({
      side: THREE.DoubleSide, uniforms: { uWind }, vertexShader: `
      uniform float uWind; in vec4 aA; in vec3 aB, aC; out vec3 vP, vN, vC;
      void main() {   // a cloth that hangs from the string, and the wind lifts it
        float h = .5 - position.y, t = uTime * (3.2 + aB.z * 1.6) + aB.z * 50.; vec3 d = vec3(aB.x, 0., aB.y), s = vec3(-d.z, 0., d.x); float lift = (.28 + .10 * abs(uWind)) * (.7 + .3 * sin(t * .37)), a = lift + .34 * sin(t - h * 2.6 + position.x * 1.4) * h;
        vec3 down = vec3(0., -cos(a), 0.) + s * sin(a) * (uWind < 0. ? -1. : 1.); vP = aA.xyz + d * position.x * aA.w + down * h * aA.w * 1.25; vN = normalize(cross(d, down)); vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`, fragmentShader: `
      in vec3 vP, vN, vC;
      void main() { vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float sh = sunAt(vP, N, 1.); o = vec4(haze(vC * (uSunCol * sh * (max(dot(N, uSun), 0.) * .7 + .36 * pow(max(dot(-V, uSun), 0.), 2.) + .08) + uAmbSky * 1.2 + uBounce * .30 + .08), vP), 1.); }`
    }), 1));
    return { uWind, flags: flagMesh, lamps: lampMesh, wood: woodMesh };
  }
  return { crowd, quad, post, lamp, strip, bridge, string, build, lamps, cloth, uGone, r };
}
