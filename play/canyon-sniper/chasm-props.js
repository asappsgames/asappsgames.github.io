// The small things of the salt chasm that give it its size: heaps of harvested salt in rows, clusters of crystal, salt that pours over the edge for ever, a flock of flamingos.
import * as THREE from 'three';
import { TAU, clamp, rng } from './core.js';
import { HOLE, SALT, TOWERS, holeR } from './chasm-land.js';

/** solid: list of [x, y, z] rings around y, seg sides -> geometry with flat or smooth normals */
const spun = (prof, seg, squash = 1) => { const P = [], I = []; prof.forEach(([r, y], j) => { for (let i = 0; i < seg; i++) { const a = i / seg * TAU; P.push(Math.cos(a) * r, y, Math.sin(a) * r * squash); if (j < prof.length - 1) { const k = j * seg + i, n = j * seg + (i + 1) % seg; I.push(k, k + seg, n, n, k + seg, n + seg); } } }); return { P, I }; };

export function createChasmProps(core, own, { glsl, L }, fx) {
  const { U, tier, shadow, cam } = core, { keep, shader } = own, r = rng(77), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
  const geometry = ({ P, I, C }, flat) => { let g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (C) g.setAttribute('aTone', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); if (flat) { const f = g.toNonIndexed(); g.dispose(); g = keep(f); } g.computeVertexNormals(); g.userData.q = new THREE.Vector4(0, 0, 0, 1); return g; };
  const many = (g, mat, list, caster) => { const m = new THREE.InstancedMesh(g, mat, list.length); keep(m); list.forEach((t, i) => m.setMatrixAt(i, t)); m.frustumCulled = false; m.renderOrder = 0.8; own.group.add(m); if (caster) { const c = new THREE.InstancedMesh(g, shadow.caster(g).material, list.length); keep(c); c.instanceMatrix = m.instanceMatrix; c.frustumCulled = false; c.onBeforeRender = () => { c.material.uniforms.uQ.value.set(0, 0, 0, 1); c.material.uniformsNeedUpdate = true; }; own.shadowOf(c, 'still'); } return m; };

  // ================================================================ heaps of salt, scraped together and left to dry; crystals on the edge
  const saltMat = shader({ uniforms: { ...L }, vertexShader: 'out vec3 vP, vN, vL; void main() { vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; vL = position; vN = mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: glsl + `
    in vec3 vP, vN, vL;
    void main() { vec3 G = normalize(vN), V = normalize(uCam - vP); vec4 a = texture(uNoise, vP.xz / 3.1 + vP.y / 2.3), b = texture(uNoise, vP.xz / .9 + vP.y / .7); vec3 n = normalize(G + (vec3(a.b, a.r, a.a) - .5) * .7 + (vec3(b.b, b.r, b.a) - .5) * .5);
      o = vec4(haze(saltLit(vec3(.84, .825, .805) * (.86 + .2 * a.r), n, G, vP, .55 + .45 * smoothstep(0., 2.4, vL.y), sunAt(vP, G, 1.), V), vP), 1.); }
  ` });
  const heaps = [], rows = [[-330, -300, -0.35, 7, 9], [70, -350, 0.35, 6, 7], [-640, -470, 0.2, 5, 8]];
  for (const [x0, z0, turn, a, b] of rows) for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { if (r() < 0.12) continue; const u = i * 21 + r() * 2, v = j * 17 + r() * 2, s = 0.85 + r() * 0.35; heaps.push(new THREE.Matrix4().compose(P3.set(x0 + u * Math.cos(turn) - v * Math.sin(turn), SALT - 0.2, z0 - u * Math.sin(turn) - v * Math.cos(turn)), Q.setFromEuler(E.set(0, r() * TAU, 0)), S3.set(5.4 * s, 4.3 * s, 5.4 * s))); }
  many(geometry(spun([[1.04, 0], [0.80, 0.16], [0.50, 0.48], [0.22, 0.82], [0.07, 0.98], [0, 1]], 26)), saltMat, heaps, true);

  // a cluster: blades with cut points that grow out of one root, milky at the foot, rose, clear or turquoise at the tip
  const CP = [], CN = [], CC = [];   // aTone: which colour, how far from the root to the tip, how far across the face (for its bright edges)
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4 + r() * 0.5, lean = i ? 0.28 + 0.52 * Math.sqrt(i / 10) + r() * 0.14 : 0.10, q = (i ? 0.40 - i * 0.018 : 0.56) * (0.8 + r() * 0.4), len = (i ? 3.3 - i * 0.20 : 4.6) * (0.75 + r() * 0.5), n = 5, turn = r() * 6, tone = r();
    M.compose(P3.set(Math.cos(a) * lean * 0.9, -0.35, Math.sin(a) * lean * 0.9), Q.setFromEuler(E.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean, 'XZY')), S3.set(1, 1, 1));
    const at = (k, y, w) => P3.set(Math.cos(k / n * TAU + turn) * q * w, y, Math.sin(k / n * TAU + turn) * q * w).applyMatrix4(M).toArray(), tip = P3.set(q * 0.35, len + q * 1.25, q * 0.1).applyMatrix4(M).toArray();
    for (let k = 0; k < n; k++) {
      const A = at(k, 0, 0.86), B = at(k + 1, 0, 0.86), T1 = at(k, len - (k % 2) * q * 0.5, 1), T2 = at(k + 1, len - ((k + 1) % n % 2) * q * 0.5, 1);
      for (const [x, y, z, la, lb, lc, ua, ub, uc] of [[A, T1, B, 0, 0.86, 0, -1, -1, 1], [B, T1, T2, 0, 0.86, 0.86, 1, -1, 1], [T1, tip, T2, 0.86, 1, 0.86, -1, 0, 1]]) { const e = [y[0] - x[0], y[1] - x[1], y[2] - x[2]], g = [z[0] - x[0], z[1] - x[1], z[2] - x[2]], nn = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...nn) || 1; for (const v of [x, y, z]) { CP.push(...v); CN.push(nn[0] / l, nn[1] / l, nn[2] / l); } CC.push(tone, la, ua, tone, lb, ub, tone, lc, uc); }
    }
  }
  const crystalG = keep(new THREE.BufferGeometry()); crystalG.setAttribute('position', new THREE.Float32BufferAttribute(CP, 3)); crystalG.setAttribute('normal', new THREE.Float32BufferAttribute(CN, 3)); crystalG.setAttribute('aTone', new THREE.Float32BufferAttribute(CC, 3)); crystalG.userData.q = new THREE.Vector4(0, 0, 0, 1);
  const crystalMat = shader({ side: THREE.DoubleSide, uniforms: { ...L }, vertexShader: 'in vec3 aTone; out vec3 vP, vN, vL; out vec3 vT; void main() { vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; vL = position; vN = mat3(instanceMatrix) * normal; vT = vec3(fract(aTone.x * .45 + float(gl_InstanceID) * .37), aTone.yz); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: glsl + `
    uniform vec3 uSeam, uFireC; uniform vec4 uFire; in vec3 vP, vN, vL; in vec3 vT;
    void main() {
      vec3 e = uCam - vP; float D = length(e); vec3 N = normalize(vN), V = e / D; if (dot(N, V) < 0.) N = -N;
      vec3 tint = vT.x < .42 ? vec3(.90, .55, .53) : vT.x < .72 ? vec3(.84, .88, .93) : vec3(.34, .76, .76), milk = vec3(.88, .865, .85), tone = mix(milk, tint, smoothstep(.10, .95, vT.y) * .85);
      // light goes in, breaks at old cracks and comes out on the far side
      float veil = texture(uNoise, vL.xz * .33 + vL.y * .21 + N.xy * .4).g, haze_ = texture(uNoise, vL.xy * .22 + N.z).r, nv = max(dot(N, V), .03), F = .04 + .96 * pow(1. - nv, 5.), sh = sunAt(vP, N, 1.), th = pow(max(dot(-V, uSun), 0.), 2.), px = D * uPix;
      vec3 r = reflect(-V, N), t = refract(-V, N, .66); r.y = abs(r.y); t.y = abs(t.y) * .8 + .05;
      float deep = smoothstep(0., .75, vT.y) * (.55 + .45 * haze_), edge = smoothstep(.80, .97, abs(vT.z)) * step(.01, vT.y) * smoothstep(.5, .06, px);
      vec3 c = saltLit(tone * mix(.86, .42, deep), N, N, vP, .5 + .5 * smoothstep(0., .4, vT.y), sh, V) + tone * tone * (skyGrad(t) * .62 + uSunCol * sh * (.10 + th * .55)) * deep;
      c += tone * (1. - smoothstep(.0, .10, veil)) * (uAmbSky * .35 + uSunCol * sh * .30) * smoothstep(.4, .1, px); c += edge * (uAmbSky * .55 + uSunCol * sh * .35);
      c += skyGrad(r) * F * .9 + uSunCol * sh * min(pow(max(dot(N, normalize(uSun + V)), 0.), 220.) * 9., 7.) + tone * uSeam * (.06 + .26 * vT.y);
      vec3 f = uFire.xyz - vP; float q = length(f); c += tone * uFireC * exp(-q / uFire.w) * .5; o = vec4(haze(c, vP), 1.);
    }
  ` });
  const spots = []; for (let i = 0; i < 70; i++) { const a = r() * TAU, d = holeR(a, SALT) + 3 + r() * r() * 60, s = 0.8 + r() * r() * 2.6; spots.push(new THREE.Matrix4().compose(P3.set(HOLE.x + Math.cos(a) * d, SALT - 0.3, HOLE.z + Math.sin(a) * d), Q.setFromEuler(E.set(0, r() * TAU, 0)), S3.setScalar(s))); }
  for (const T of TOWERS.slice(1, 6)) for (let i = 0; i < 7; i++) { const a = r() * TAU, d = T[3] * 1.35 + 4 + r() * 16; spots.push(new THREE.Matrix4().compose(P3.set(T[0] + Math.cos(a) * d, SALT - 0.3, T[1] + Math.sin(a) * d), Q.setFromEuler(E.set(0, r() * TAU, 0)), S3.setScalar(0.9 + r() * 1.7))); }
  many(crystalG, crystalMat, spots, true);

  // ================================================================ salt pours over the edge, thin as smoke
  const FALLS = [[2.55, 5, 210], [3.35, 8, 260], [4.15, 6, 190], [4.95, 10, 280], [5.7, 5, 170], [0.4, 7, 230]], fallG = (() => { const P = [], A = [], I = []; FALLS.forEach(([a, w, len], f) => { for (let j = 0; j <= 14; j++) for (const s of [-1, 1]) { P.push(a, w, len); A.push(j / 14, s, f * 0.37); if (j < 14 && s > 0) { const q = P.length / 3 - 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } }); const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); return g; })();
  const uEdge = { value: FALLS.map(([a]) => { const d = Math.min(...[-0.012, 0, 0.012].map((e) => holeR(a + e, SALT - 4))) - 1.5; return new THREE.Vector3(HOLE.x + Math.cos(a) * d, SALT - 1.5, HOLE.z + Math.sin(a) * d); }) };
  const falls = new THREE.Mesh(fallG, shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...L, uEdge }, vertexShader: `
    uniform vec3 uEdge[${FALLS.length}]; in vec3 aA; out vec3 vP; out vec3 vA;
    void main() { int f = int(aA.z / .37 + .5); vec3 c = uEdge[f]; float t = aA.x, y = t * t * position.z; vec2 in_ = normalize(vec2(${HOLE.x.toFixed(1)}, ${HOLE.z.toFixed(1)}) - c.xz); c.xz += in_ * sqrt(y) * 1.1; c.y -= y; vec3 s = normalize(vec3(uCam.z - c.z, 0., c.x - uCam.x)); vP = c + s * aA.y * position.y * (.35 + 1.3 * t); vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }
  `, fragmentShader: glsl + `
    in vec3 vP; in vec3 vA;
    void main() { float a = texture(uNoise, vec2(vA.y * .16 + vA.z, vA.x * 1.1 - uTime * .16)).r, b = texture(uNoise, vec2(vA.y * .40 + vA.z * 3., vA.x * 2.6 - uTime * .31)).r, e = 1. - vA.y * vA.y, k = e * smoothstep(.36, .66, a * .6 + b * .4 + e * .12) * smoothstep(1., .35, vA.x) * smoothstep(0., .03, vA.x); float sh = sunAt(vP, vec3(0., 1., 0.), 0.); vec3 c = vec3(.86, .84, .82) * (uSunCol * sh * .42 + uAmbSky * mix(.95, .35, vA.x) + uAmbLow); o = vec4(haze(c, vec3(vP.x, max(vP.y, ${SALT.toFixed(1)}), vP.z)), k * .72); }
  ` }));
  falls.frustumCulled = false; falls.renderOrder = 6; own.group.add(falls);

  // ================================================================ flamingos: they cross the plain in a long line, and their shadows run with them
  const N = Math.round(26 * Math.min(1, tier.many * 1.2)), birdG = (() => {
    // body and neck as thin solids, wings as sheets; part 0 body, 1 wing (x = how far out)
    const P = [], I = [], C = [], add = (pts, tri, tone) => { const k = P.length / 3; for (const p of pts) { P.push(...p); C.push(tone); } for (const t of tri) I.push(t + k); };
    const tube = (line, tone) => line.forEach(([x, y, z, q], i) => { const k = P.length / 3; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { P.push(x + a * q, y + b * q, z); C.push(tone(i)); } if (i) for (let s = 0; s < 4; s++) { const n = (s + 1) % 4; I.push(k - 4 + s, k + s, k - 4 + n, k - 4 + n, k + s, k + n); } });
    tube([[0, 0.02, -1.62, 0.015], [0, 0.03, -1.45, 0.05], [0, 0.05, -1.30, 0.035], [0, 0.02, -0.85, 0.032], [0, 0, -0.45, 0.07], [0, 0, -0.15, 0.17], [0, 0, 0.15, 0.17], [0, 0.02, 0.45, 0.08], [0, 0.03, 0.62, 0.02], [0, 0.01, 1.35, 0.018], [0, 0.0, 1.55, 0.03]], (i) => i < 2 ? 0.95 : i > 7 ? 0.35 : 0.2);
    for (const s of [-1, 1]) add([[s * 0.10, 0.06, -0.20], [s * 0.10, 0.05, 0.26], [s * 0.62, 0.08, -0.30], [s * 0.62, 0.06, 0.22], [s * 1.15, 0.05, -0.22], [s * 1.12, 0.04, 0.16], [s * 1.62, 0.02, 0.02]], s > 0 ? [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6] : [0, 2, 1, 2, 3, 1, 2, 4, 3, 4, 5, 3, 4, 6, 5], 0);
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); return g;
  })();
  const flock = new THREE.InstancedMesh(birdG, shader({ side: THREE.DoubleSide, vertexShader: 'in float aTone; out vec3 vP; out vec2 vT; void main() { vec3 p = position; float w = abs(p.x) * step(aTone, .01) * step(.05, abs(p.x)), f = float(gl_InstanceID); float a = sin(uTime * 7.2 + f * 1.9) * .52 + .06; p.y += w * a + w * w * a * .35; p.x *= 1. - abs(a) * .18 * step(.01, w); p.y += sin(uTime * 7.2 + f * 1.9 + 3.1) * .05; vec4 q = instanceMatrix * vec4(p, 1.); vP = q.xyz; vT = vec2(aTone, w); gl_Position = projectionMatrix * viewMatrix * q; }', fragmentShader: `
    in vec3 vP; in vec2 vT;
    void main() { vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float nl = dot(N, uSun); vec3 alb = mix(vec3(1.0, .44, .42), vec3(1.0, .74, .70), smoothstep(.9, .2, vT.y)); alb = mix(alb, vec3(.035, .03, .035), max(smoothstep(1.05, 1.2, vT.y), step(.9, vT.x))); alb = mix(alb, vec3(.80, .22, .24), step(.3, vT.x) * step(vT.x, .5));
      o = vec4(haze(alb * (uSunCol * (max(nl, 0.) + max(-nl, 0.) * .55 * step(vT.x, .01)) + uAmbSky * 1.25 + uBounce * .5), vP), 1.); }
  ` }), N);
  keep(flock); flock.frustumCulled = false; flock.renderOrder = 0.7; own.group.add(flock);
  const c = shadow.caster(birdG), cast = new THREE.InstancedMesh(birdG, c.material, N); keep(cast); cast.instanceMatrix = flock.instanceMatrix; cast.frustumCulled = false; cast.onBeforeRender = () => { cast.material.uniforms.uQ.value.set(0, 0, 0, 1); cast.material.uniformsNeedUpdate = true; }; own.shadowOf(cast);
  const fly = { t: 40, on: true };
  /** where the flock is: a wide loop between the rifle and the far towers */
  const way = (t, out) => { const a = t * 0.045; return out.set(Math.cos(a) * 520 - 60, 318 + Math.sin(a * 2.3) * 46, -720 + Math.sin(a) * 430); };
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  function step(w) {
    fly.t += w;
    for (let i = 0; i < N; i++) {
      // two arms of an uneven V, each bird a little behind the one before
      const arm = i % 2 ? 1 : -1, k = Math.ceil(i / 2), t = fly.t - k * 0.62; way(t, A); way(t + 0.4, B).sub(A).normalize();
      const y = Math.atan2(-B.x, -B.z), side = arm * k * 3.1 + Math.sin(fly.t * 0.5 + i) * 1.2; A.x += Math.cos(y) * side; A.z -= Math.sin(y) * side; A.y += Math.sin(fly.t * 0.8 + i * 1.3) * 1.1;
      flock.setMatrixAt(i, M.compose(A, Q.setFromEuler(E.set(Math.asin(clamp(B.y, -0.4, 0.4)), y, Math.sin(fly.t * 0.4 + i) * 0.12, 'YXZ')), S3.setScalar(2.1)));
    }
    flock.instanceMatrix.needsUpdate = true;
  }
  return { step, flock, cast, fly, way };
}
