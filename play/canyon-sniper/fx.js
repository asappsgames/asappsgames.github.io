// Everything short-lived: smoke, dust, spray and fire (soft billows in their own small buffer), sparks, flying scraps and stones, lamps, the light and the shock of an explosion.
import * as THREE from 'three';
import { TAU, clamp, damp, rng, sstep } from './core.js';
import { DEPTH_GLSL } from './post.js';

export const DUST = [0.34, 0.200, 0.118], SMOKE = [0.115, 0.108, 0.108], GREY = [0.24, 0.225, 0.22], STONE = [0.36, 0.285, 0.205], SPRAY = [0.52, 0.57, 0.60], SAND = [0.42, 0.29, 0.18];
// light adds, body covers
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export { PREMUL };

export function createFx(core, post, metal, smoke) {
  const { U, base, cam, quad, tier, frustum } = core, { DEPTH, FX } = post, R = rng(77);
  const air = new THREE.Scene();
  air.matrixWorldAutoUpdate = false;   // drawn after the world, see drawAir in post.js
  const V = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S3 = new THREE.Vector3();
  let ground = () => 0;   // height of the ground, from the place

  // ---------------------------------------------------------------- the smoke pictures: A = light from the right, above, the front, cover. B = from the left, below, behind
  const rows = (a, b, c, d) => base.once(3072, 384, `
    uniform sampler2D ta, tb, tc, td;
    void main() { vec2 u = vec2(vUv.x, clamp(1. - vUv.y, .003, .997)); o = vec4(texture(ta, u).r, texture(tb, u).r, texture(tc, u).r, texture(td, u).r); }
  `, Object.fromEntries([['ta', a], ['tb', b], ['tc', c], ['td', d]].map(([k, i]) => [k, { value: smoke.tex[i] }])), { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  const smokeA = rows(0, 1, 2, 6), smokeB = rows(3, 4, 5, 6);
  smoke.free();

  // ================================================================ billows
  const NP = 700, f = (n = 1) => new Float32Array(NP * n);
  const P = {
    p: f(3), v: f(3), rgb: f(3), size: f(), grow: f(), age: f().fill(1), life: f().fill(1), rot: f(), spin: f(), pic: f(), heat: f(), alpha: f(),
    rise: f(), drag: f(), fall: f(), thin: f().fill(1), hard: f(), next: 0
  };
  const geo = base.keep(new THREE.InstancedBufferGeometry());
  // eight corners instead of four: a fifth less to draw, and nothing of the round billow is lost
  const K8 = 0.4142;
  geo.setAttribute('position', new THREE.Float32BufferAttribute([1, K8, 0, K8, 1, 0, -K8, 1, 0, -1, K8, 0, -1, -K8, 0, -K8, -1, 0, K8, -1, 0, 1, -K8, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  geo.instanceCount = 0;
  const inst = (g, name, cap) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const pA = inst(geo, 'aA', NP), pB = inst(geo, 'aB', NP), pC = inst(geo, 'aK', NP);
  const puffMat = base.shader({
    ...PREMUL, depthTest: false, uniforms: { uSA: { value: smokeA }, uSB: { value: smokeB }, ...DEPTH }, vertexShader: /* glsl */`
    in vec4 aA, aB, aK;   // place and size | cover, turn, picture, heat | colour, age 0..1
    out vec3 vP; out vec2 vU; flat out vec4 vB, vK;
    flat out vec3 vL; flat out float vS, vZ, vSun;
    void main() {
      vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), F = cross(R, Up);
      float c = cos(aB.y), s = sin(aB.y); vec3 r = R * c + Up * s, u = Up * c - R * s;   // the picture's own right and up
      vP = aA.xyz + (r * position.x + u * position.y) * aA.w;
      vL = vec3(dot(uSun, r), dot(uSun, u), dot(uSun, F));
      vU = vec2((position.x * .5 + .5 + floor(aB.z)) / 8., position.y * .5 + .5);
      vB = aB; vK = aK; vS = aA.w;
      float D = length(aA.xyz - uCam); vB.x *= smoothstep(aA.w * .30 + .5, aA.w * 1.2 + 3., D);
      vZ = -(viewMatrix * vec4(aA.xyz, 1.)).z;
      vSun = sunAt(aA.xyz + uSun * aA.w * .5, vec3(0., 1., 0.), 1.) * cloudShade(aA.xyz);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: DEPTH_GLSL + /* glsl */`
    uniform sampler2D uSA, uSB; in vec3 vP; in vec2 vU;
    flat in vec4 vB, vK; flat in vec3 vL; flat in float vS, vZ, vSun;
    void main() {
      vec2 q = vec2(fract(vU.x * 8.), vU.y) * 2. - 1.;
      float near = sat((eyeDepth(ivec2(gl_FragCoord.xy * uDep.z)) - vZ + vS * .30) / (vS * .62));   // soft where it meets rock
      if (near <= 0. || dot(q, q) > 1.) discard;
      float id = floor(vU.x * 8.), age = vK.a;
      // the inside keeps rolling: the picture is bent by drifting noise, and small torn shapes eat into it as it ages
      vec2 w = texture(uNoise, q * .23 + vec2(vB.y, id * .37) + uTime * .012).rg - .5;
      vec2 e = q + vec2(w.x, texture(uNoise, q.yx * .27 + vB.y + uTime * .009).r - .5) * (.16 + .30 * age);
      e = clamp(e, -.985, .985);
      vec2 u = vec2((e.x * .5 + .5 + id) / 8., e.y * .5 + .5);
      vec4 A = texture(uSA, u), B = texture(uSB, u);
      float loose = max(-vB.w, 0.);   // dust is looser than smoke: it thins out towards its rim
      float n = texture(uNoise, q * .62 + vB.yz * .7 - uTime * .015).r * .62 + texture(uNoise, q * 1.7 + vB.y).r * .38, body = A.a * mix(smoothstep(1., .72, length(q)), smoothstep(.98, .05, length(q)), loose);
      float need = mix(.03, .62, age * age) + (n - .5) * mix(.25, 1.1, age), a = min(smoothstep(need, need + mix(.45, .62, age), body) * vB.x, 1.);
      a *= near;
      if (a < .004) discard;
      vec3 l2 = vL * vL;
      float lit = dot(l2, vec3(vL.x > 0. ? A.r : B.r, vL.y > 0. ? A.g : B.g, vL.z > 0. ? A.b : B.b)), core = 1. - B.b;
      vec3 c = vK.rgb * (uSunCol * (lit * .95 + .03) * mix(.10, 1., vSun) + uAmbSky * (.16 + .80 * A.g) + uBounce * (.05 + .16 * B.g));
      float h = max(vB.w, 0.);
      if (h > .02) {   // fire: brightest where the billow is thick, torn by noise, with dark smoke rolling over it
        float fine = texture(uNoise, q * .36 + vB.y * 1.7 - vec2(0., uTime * .22)).r * .62 + texture(uNoise, q * .95 + vB.y * 3.1).r * .38, hot = h * (.20 + .95 * core * core) * smoothstep(.24, .74, n * .4 + fine * .6) * 1.7 * (.45 + .7 * A.b);
        c = c * (1. - min(h, 1.) * .45) + mix(vec3(.62, .040, .003), vec3(2.5, .80, .10), smoothstep(.45, 1.7, hot)) * smoothstep(.20, .85, hot) * min(.45 + hot * .45, 1.2);
      }
      c += vK.rgb * bang(vP, normalize(uCam - vP)) * (.25 + .75 * A.b);
      o = vec4(haze(c, vP) * a, a * (1. - .30 * sat(h) * step(vB.x, 1.05)));
    }
  `,
  });
  const puffs = new THREE.Mesh(geo, puffMat);
  puffs.frustumCulled = false;
  puffs.matrixAutoUpdate = false;
  air.add(puffs);
  air.visible = false;

  /** one billow: place, speed, size, growth per second, life, colour. rise: the speed it wants upwards; fall: gravity (spray); heat: fire inside, or below zero: how loose it is (dust -0.8) */
  function blow(x, y, z, vx, vy, vz, size, grow, life, rgb, { alpha = 0.9, heat = 0, rise = 0, drag = 0.6, fall = 0, spin = 0, hard = 0 } = {}) {
    if (size > 2.5 && tier.many < 1) { // fewer but larger ones where power is short
      if (R() > tier.many) return;
      size *= 1.17;
    }
    const i = P.next, k = i * 3;
    P.next = (i + 1) % tier.puffs;
    P.p[k] = x;
    P.p[k + 1] = y;
    P.p[k + 2] = z;
    P.v[k] = vx;
    P.v[k + 1] = vy;
    P.v[k + 2] = vz;
    P.size[i] = size;
    P.grow[i] = grow;
    P.age[i] = 0;
    P.life[i] = life;
    P.rot[i] = R() * TAU;
    P.spin[i] = spin || (R() - 0.5) * 0.16;
    P.pic[i] = Math.floor(R() * 8);
    P.heat[i] = heat;
    P.alpha[i] = alpha;
    P.thin[i] = 1;
    P.hard[i] = hard;
    const b = 0.9 + R() * 0.2;
    for (let c = 0; c < 3; c++) P.rgb[k + c] = rgb[c] * b;
    P.rise[i] = rise;
    P.drag[i] = drag;
    P.fall[i] = fall;
  }
  // The line of sight to the next target stays free: billows in front of it thin out within a second.
  const lane = { on: false, veil: 0, level: 0, target: null, from: new THREE.Vector3(), dir: new THREE.Vector3(), dist: 0, r: 4 };
  function puffsStep(dt, windX) {
    for (let i = 0; i < NP; i++) {
      if (P.age[i] >= P.life[i]) continue;
      P.age[i] += dt;
      const k = i * 3, dr = Math.exp(-P.drag[i] * dt);
      P.v[k] = P.v[k] * dr + windX * (1 - dr);
      P.v[k + 1] = P.v[k + 1] * dr + P.rise[i] * (1 - dr) - P.fall[i] * dt;
      P.v[k + 2] *= dr;
      P.p[k] += P.v[k] * dt;
      P.p[k + 1] += P.v[k + 1] * dt;
      P.p[k + 2] += P.v[k + 2] * dt;
      P.size[i] += P.grow[i] * dt * (1 - 0.6 * P.age[i] / P.life[i]);
      if (P.heat[i] > 0) P.heat[i] *= Math.exp(-2.4 * dt);
      P.rot[i] += P.spin[i] * dt;
    }
  }
  function laneStep(dt) {
    const C = lane.from, D = lane.dir;
    let clear = 1;
    if (!lane.on || lane.target !== lane.last) lane.level *= lane.on ? 0.6 : 0;
    lane.last = lane.target;
    lane.level = damp(lane.level, lane.on ? 1 : 0, 5, dt);   // veil: how much of the target the smoke hides
    for (let i = 0; i < NP; i++) {
      if (P.age[i] >= P.life[i]) continue;
      const k = i * 3, x = P.p[k] - C.x, y = P.p[k + 1] - C.y, z = P.p[k + 2] - C.z, a = x * D.x + y * D.y + z * D.z;
      let block = 0;
      if (lane.on && a > 0 && a < lane.dist - 1) {
        const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - a * a)), edge = P.size[i] * 0.95 + lane.r * a / lane.dist;
        block = sstep(edge * 1.15, edge * 0.75, off);
      }
      P.thin[i] = Math.min(damp(P.thin[i], 1, 1.4, dt), 1 - (lane.deep ?? 0.97) * Math.min(1, block * (lane.wide ?? 1.4)) * lane.level);   // wide: how early a cloud at the edge of the line gives way
      if (block) clear *= 1 - block * P.alpha[i] * P.thin[i] * Math.min(1, (1 - P.age[i] / P.life[i]) * 3.2);
    }
    lane.veil = lane.on ? 1 - clear : 0;
  }
  const ball = new THREE.Sphere(), order = [], depth = new Float32Array(NP), nearer = (a, b) => depth[b] - depth[a];
  function puffsFlush() {
    // far ones first
    order.length = 0;
    const e = cam.matrixWorld.elements, C = cam.position;
    for (let i = 0; i < NP; i++) {
      if (P.age[i] >= P.life[i]) continue;
      const k = i * 3;
      depth[i] = -((P.p[k] - C.x) * e[8] + (P.p[k + 1] - C.y) * e[9] + (P.p[k + 2] - C.z) * e[10]);
      if (depth[i] < -P.size[i] || P.alpha[i] * P.thin[i] < 0.02) continue;
      ball.center.set(P.p[k], P.p[k + 1], P.p[k + 2]);
      ball.radius = P.size[i];
      if (frustum.intersectsSphere(ball)) order.push(i);
    }
    order.sort(nearer);
    let n = 0;
    for (const i of order) {
      const k = i * 3, j = n++ * 4, t = P.age[i] / P.life[i], a = pA.array, b = pB.array, c = pC.array,
        fade = Math.min(1, P.age[i] * 9 + 0.35 + P.hard[i]) * Math.min(1, (1 - t) * 3.2) * (P.hard[i] ? 1 + 0.9 * sstep(0.20, 0.09, P.age[i]) : 1);      // hard: a wall of fire in its first moment, nothing shines through
      a[j] = P.p[k];
      a[j + 1] = P.p[k + 1];
      a[j + 2] = P.p[k + 2];
      a[j + 3] = P.size[i];
      b[j] = P.alpha[i] * fade * P.thin[i];
      b[j + 1] = P.rot[i];
      b[j + 2] = P.pic[i];
      b[j + 3] = P.heat[i];
      c[j] = P.rgb[k];
      c[j + 1] = P.rgb[k + 1];
      c[j + 2] = P.rgb[k + 2];
      c[j + 3] = t;
    }
    geo.instanceCount = n;
    air.visible = n > 0 || air.children.some((o) => o !== puffs && o.visible);   // a place may keep its own mist or snow here
    for (const a of [pA, pB, pC]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = true;
    }
  }

  // ================================================================ sparks: short bright streaks along their own speed. cold: 0 fire, 1 blue, 2 drops of water
  const NS = 520,
    sp = {
      p: new Float32Array(NS * 3), v: new Float32Array(NS * 3), life: new Float32Array(NS), full: new Float32Array(NS), w: new Float32Array(NS),
      cold: new Float32Array(NS), next: 0
    };
  const spGeo = base.keep(new THREE.InstancedBufferGeometry());
  spGeo.setIndex(quad.geometry.index);
  spGeo.setAttribute('position', quad.geometry.attributes.position);
  spGeo.instanceCount = 0;
  const sA = inst(spGeo, 'aA', NS), sB = inst(spGeo, 'aB', NS);
  const spMesh = base.add(new THREE.Mesh(spGeo, base.shader({
    ...PREMUL, uniforms: { uLen: { value: 0.035 } }, vertexShader: /* glsl */`
    uniform float uLen; in vec4 aA, aB; out vec2 vQ;
    flat out vec2 vH;
    void main() {
      vec3 v = aB.xyz * uLen, m = aA.xyz + v * position.y * .5, d = normalize(m - uCam), s = normalize(cross(aB.xyz + 1e-4, d));
      float D = length(m - uCam), k = floor(aB.w), w = max(fract(aB.w) * 4., 1.3 * D * uPix);
      vQ = position.xy; vH = vec2(aA.w, k);
      gl_Position = projectionMatrix * viewMatrix * vec4(m + s * position.x * w + normalize(v + 1e-4) * position.y * w, 1.);
    }
  `, fragmentShader: /* glsl */`
    in vec2 vQ; flat in vec2 vH;
    void main() {
      float f = max(1. - vQ.x * vQ.x, 0.) * smoothstep(1., -.2, abs(vQ.y)) * vH.x;
      if (vH.y > 1.5) { o = vec4((uSunCol * .22 + uAmbSky * .55) * f, f * .55); return; }
      o = vec4(mix(mix(vec3(4., .7, .06), vec3(9., 5.5, 2.2), vH.x), vec3(1.4, 6., 8.), step(.5, vH.y)) * f, 0.);
    }
  `,
  })), 14);
  function spark(x, y, z, vx, vy, vz, life, w, cold = 0) {
    const i = sp.next, k = i * 3;
    sp.next = (i + 1) % NS;
    sp.p[k] = x;
    sp.p[k + 1] = y;
    sp.p[k + 2] = z;
    sp.v[k] = vx;
    sp.v[k + 1] = vy;
    sp.v[k + 2] = vz;
    sp.life[i] = sp.full[i] = life;
    sp.w[i] = clamp(w, 0.004, 3.9);
    sp.cold[i] = cold;
  }
  function sparksStep(dt) {
    for (let i = 0; i < NS; i++) {
      if (sp.life[i] <= 0) continue;
      sp.life[i] -= dt;
      const k = i * 3, dr = Math.exp(-0.9 * dt);
      sp.v[k] *= dr;
      sp.v[k + 1] = sp.v[k + 1] * dr - 9.8 * dt;
      sp.v[k + 2] *= dr;
      sp.p[k] += sp.v[k] * dt;
      sp.p[k + 1] += sp.v[k + 1] * dt;
      sp.p[k + 2] += sp.v[k + 2] * dt;
      if (sp.v[k + 1] < 0 && sp.p[k + 1] < 480) {
        const g = ground(sp.p[k], sp.p[k + 2]);
        if (sp.p[k + 1] < g && sp.p[k + 1] > g - 12) {
          sp.p[k + 1] = g;
          sp.v[k + 1] *= -0.42;
          sp.v[k] *= 0.6;
          sp.v[k + 2] *= 0.6;
        }
      }
    }
  }
  function sparksFlush() {
    let n = 0;
    const a = sA.array, b = sB.array;
    for (let i = 0; i < NS; i++) {
      if (sp.life[i] <= 0) continue;
      const k = i * 3, j = n++ * 4;
      a[j] = sp.p[k];
      a[j + 1] = sp.p[k + 1];
      a[j + 2] = sp.p[k + 2];
      a[j + 3] = Math.min(1, sp.life[i] / sp.full[i] * 1.6);
      b[j] = sp.v[k];
      b[j + 1] = sp.v[k + 1];
      b[j + 2] = sp.v[k + 2];
      b[j + 3] = sp.cold[i] + Math.min(0.999, sp.w[i] / 4);
    }
    spGeo.instanceCount = n;
    spMesh.visible = n > 0;
    for (const q of [sA, sB]) {
      q.clearUpdateRanges();
      q.addUpdateRange(0, n * 4);
      q.needsUpdate = true;
    }
  }

  // ================================================================ scraps: bent plates and broken stones that tumble, bounce and lie still
  const packed = (g, mat, tint) => {
    // the attributes of our own mesh files, flat shaded
    g.computeVertexNormals();
    const p = g.attributes.position, q = g.attributes.normal, n = p.count, A = new Int16Array(n * 4), N = new Int8Array(n * 4),
      C = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      A.set([p.getX(i) * 32000, p.getY(i) * 32000, p.getZ(i) * 32000], i * 4);
      N.set([q.getX(i) * 127, q.getY(i) * 127, q.getZ(i) * 127, 0], i * 4);
      C.set([225, mat * 16 + 8, tint * 255, 0], i * 4);
    }
    g.dispose();
    const o = base.keep(new THREE.BufferGeometry());
    o.setAttribute('position', new THREE.BufferAttribute(A, 4, true));
    o.setAttribute('aN', new THREE.BufferAttribute(N, 4, true));
    o.setAttribute('aC', new THREE.BufferAttribute(C, 4, true));
    o.userData = { q: new THREE.Vector4(0, 0, 0, 1), us: 1 };
    return o;
  };
  const plate = (mat, seed) => {
    // a torn, bent sheet with a crumpled corner
    const r = rng(seed), g = new THREE.BoxGeometry(1.7, 0.07, 1.1, 5, 1, 4).toNonIndexed(), p = g.attributes.position, a = r() * 1.2 - 0.6,
      b = 0.25 + r() * 0.4, jag = Array.from({ length: 40 }, () => r() - 0.5);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const key = Math.round((x + 1) * 7) * 3 + Math.round((z + 1) * 9), e = Math.max(Math.abs(x) / 0.85, Math.abs(z) / 0.55) > 0.97 ? 1 : 0.25;
      x += jag[key % 40] * 0.20 * e;
      z += jag[(key * 7 + 3) % 40] * 0.18 * e;
      y += b * x * x + a * x * z + jag[(key * 5 + 1) % 40] * 0.10;
      p.setXYZ(i, x * 0.6, y * 0.6, z * 0.6);
    }
    return packed(g, mat, 0.5);
  };
  const stone = (seed, tint, fine = 3) => {
    // a ball cut by random planes: the shape rock breaks into
    const r = rng(seed), g = new THREE.IcosahedronGeometry(1, fine), p = g.attributes.position, cuts = Array.from({
      length: 11
    }, () => {
      const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u);
      return [Math.cos(a) * s, u, Math.sin(a) * s, 0.42 + r() * 0.34];
    });
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i).normalize();
      let d = 1;
      for (const [x, y, z, h] of cuts) {
        const c = V.x * x + V.y * y + V.z * z;
        if (c > 0) d = Math.min(d, h / c);
      }
      V.multiplyScalar(d * 0.72);
      V.x *= 1.25;
      p.setXYZ(i, V.x, V.y, V.z);
    }
    return packed(g, 8, tint);
  };
  // stones come in two finenesses; the quality step picks
  const STONES = [[stone(44, 0.35), stone(45, 0.9)], [stone(44, 0.35, 2), stone(45, 0.9, 2)]];
  const scrapMat = metal.metal(base, { SCRAP: 1 }), NC = 64;
  const scraps = [plate(2, 41), plate(1, 42), plate(0, 43), ...STONES[0], plate(11, 46)].map(
    (g) => {
      // teal, brass, steel, masonry, canyon rock, cream
      const m = new THREE.InstancedMesh(g, scrapMat, NC);
      base.keep(m);
      base.add(m);
      m.instanceMatrix.array.fill(0);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.visible = false;
      m.onBeforeRender = () => {
        scrapMat.uniforms.uQ.value.copy(g.userData.q);
        scrapMat.uniformsNeedUpdate = true;
      };
      m.userData = { tiny: true, next: 0, b: Array.from({
        length: NC
      }, () => ({
        on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(), life: 0, trail: 0
      })) };
      return m;
    }
  );
  /** kind: 0 teal plate, 1 brass, 2 steel, 3 pale stone, 4 canyon rock, 5 cream plate */
  function scrap(kind, x, y, z, vx, vy, vz, size, life = 9) {
    const o = scraps[kind].userData, b = o.b[o.next];
    o.next = (o.next + 1) % NC;
    b.on = true;
    b.p.set(x, y, z);
    b.v.set(vx, vy, vz);
    b.w.set((R() - 0.5) * 14, (R() - 0.5) * 14, (R() - 0.5) * 14);
    b.q.set(R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5).normalize();
    b.life = life;
    b.trail = kind > 2 && kind < 5 && size > 1.6 ? 0.1 : 0;
    if (kind === 3 || kind === 4) b.s.set(size, size * (0.6 + R() * 0.5), size * (0.7 + R() * 0.4));
    else b.s.set(size * (0.7 + R()), size, size * (0.5 + R() * 0.6));
  }
  function scrapsStep(dt) {
    for (const m of scraps) for (const b of m.userData.b) {
      if (!b.on) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.on = false;
        continue;
      }
      b.v.y -= 9.81 * dt;
      b.v.multiplyScalar(Math.exp(-0.05 * dt));
      b.p.addScaledVector(b.v, dt);
      const w = b.w.length();
      if (w > 1e-3) b.q.premultiply(Q.setFromAxisAngle(V.copy(b.w).multiplyScalar(1 / w), w * dt));
      if (b.trail && b.v.y < -4 && (b.trail -= dt) <= 0) {
        b.trail = 0.11;
        blow(b.p.x, b.p.y, b.p.z, b.v.x * 0.3, b.v.y * 0.3, b.v.z * 0.3, b.s.x * 0.8, b.s.x * 0.9, 1.7, STONE, { alpha: 0.5, drag: 1.4 });
      }
      const g = ground(b.p.x, b.p.z);
      if (b.p.y < g + b.s.x * 0.2 && b.p.y > g - 14 && b.v.y < 0) {
        b.p.y = g + b.s.x * 0.2;
        b.v.y *= -0.32;
        b.v.x *= 0.66;
        b.v.z *= 0.66;
        b.w.multiplyScalar(0.62);
      }
    }
  }
  function scrapsFlush() { // only what flies or lies is drawn: the living ones are packed to the front
    for (const k of [0, 1]) scraps[3 + k].geometry = STONES[tier.mirror ? 0 : 1][k];
    for (const m of scraps) {
      let n = 0;
      for (const b of m.userData.b) if (b.on) m.setMatrixAt(n++, M.compose(b.p, b.q, S3.copy(b.s).multiplyScalar(clamp(b.life * 2, 1e-4, 1))));
      m.count = n;
      m.visible = n > 0;
      if (!n) continue;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, n * 16);
      m.instanceMatrix.needsUpdate = true;
    }
  }

  // ================================================================ lamps seen from far away: add() every frame
  const HALO = 40, haloGeo = base.keep(new THREE.InstancedBufferGeometry());
  haloGeo.setIndex(quad.geometry.index);
  haloGeo.setAttribute('position', quad.geometry.attributes.position);
  const hA = inst(haloGeo, 'aA', HALO), hB = inst(haloGeo, 'aB', HALO);
  let nh = 0;
  const halo = base.add(new THREE.Mesh(haloGeo, base.shader({
    ...PREMUL, vertexShader: `
    in vec4 aA, aB; out vec2 vQ; out vec3 vC;
    void main() {
      vQ = position.xy; vC = aB.rgb; vec4 v = viewMatrix * vec4(aA.xyz, 1.);
      float D = -v.z;
      v.xyz *= 1. - aB.a / D; v.xy += position.xy * max(aA.w, 9. * D * uPix);
      gl_Position = projectionMatrix * v;
    }
  `, fragmentShader: `
    in vec2 vQ; in vec3 vC;
    void main() {
      float r = length(vQ);
      if (r > 1.) discard; o = vec4(vC * (exp(-r * r * 9.) * .5 + exp(-r * r * 70.) * 1.2) * smoothstep(1., .7, r), 0.);
    }
  `,
  })), 13);
  /** pull: how far it is drawn in front of what carries it */
  const lamp = (p, size, r, g, b, pull = 3) => {
    if (nh < HALO) {
      hA.array.set([p.x, p.y, p.z, size], nh * 4);
      hB.array.set([r, g, b, pull], nh++ * 4);
    }
  };
  const lampsFlush = () => {
    haloGeo.instanceCount = nh;
    halo.visible = nh > 0;
    hA.needsUpdate = hB.needsUpdate = true;
    nh = 0;
  };

  // ================================================================ motes: dust and seeds that drift through the light close to the eye
  const NM = 160, moteGeo = base.keep(new THREE.InstancedBufferGeometry());
  moteGeo.setIndex(quad.geometry.index);
  moteGeo.setAttribute('position', quad.geometry.attributes.position);
  const mA = inst(moteGeo, 'aA', NM);
  for (let i = 0; i < NM * 4; i++) mA.array[i] = R();
  const uAir2 = { value: new THREE.Vector3() }, motes = base.add(new THREE.Mesh(moteGeo, base.shader({
    ...PREMUL, uniforms: { uDrift: uAir2 }, vertexShader: /* glsl */`
    uniform vec3 uDrift; in vec4 aA; out vec2 vQ;
    out float vA;
    void main() {   // a box of air that goes along with the camera
      vec3 b = vec3(26., 14., 26.), p = mod(aA.xyz * b + uDrift * (.6 + .8 * aA.w) + vec3(sin(uTime * .7 + aA.w * 40.), cos(uTime * .5 + aA.w * 31.), sin(uTime * .6 + aA.w * 23.)) * .5 - uCam, b) - b * .5;
      vec4 v = viewMatrix * vec4(uCam + p, 1.);
      float D = -v.z, w = max(.008 + .016 * aA.w * aA.w, 1.1 * D * uPix);
      vA = smoothstep(1.2, 3., D) * smoothstep(13., 6., length(p)) * (.35 + .65 * pow(abs(sin(uTime * (.8 + aA.w) + aA.w * 60.)), 3.)) * min(1., .02 / w);
      v.xy += position.xy * w; vQ = position.xy;
      gl_Position = projectionMatrix * v;
    }
  `, fragmentShader: 'in vec2 vQ; in float vA; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; o = vec4(uSunCol * (1. - r) * vA * .55, 0.); }',
  })), 12);
  motes.visible = false;

  // ================================================================ light and shock of an explosion
  const BANG = { t: 0, c: new THREE.Vector3() }, SHOCK = { t: 9, p: new THREE.Vector3(), k: 0 };
  /** throws light on everything within r metres; light: how much of it reaches the glass itself */
  const flash = (x, y, z, r, c, light = 0) => {
    U.uBang.value.set(x, y, z, r);
    BANG.t = 1;
    BANG.c.set(...c);
    if (light) FX.uLight.value.set(c[0] * 0.1, c[1] * 0.1, c[2] * 0.1, light);
  };
  const shock = (p, k) => {
    SHOCK.t = 0;
    SHOCK.p.copy(p);
    SHOCK.k = k;
  };

  /** what the eye behind the glass gets of it. glass: is it up? (gun.js) */
  const view = { glass: 0 }, far = (p) => view.glass ? 1 + 0.8 * sstep(560, 1150, cam.position.distanceTo(p)) : 1;
  // the first picture of a fire is white
  const HOT = [], white = (p, s, cold = 0) => { if (HOT.length < 6) HOT.push({ p: new THREE.Vector3().copy(p), s, t: 0, cold }); };
  /** a ring of dust or spray runs out over the ground, `r` metres wide, over in half a second */
  function skirt(x, y, z, r, rgb = DUST, wet = false) {
    const n = Math.ceil(20 * tier.many), k = far(V.set(x, y, z)); r *= Math.sqrt(k);
    for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.3, q = r * (2.6 + R()); blow(x + Math.cos(a) * r * 0.16, y + 0.7 * k, z + Math.sin(a) * r * 0.16, Math.cos(a) * q, (wet ? 5 : 1.4) + R() * 2, Math.sin(a) * q, r * 0.085, r * 0.36, 0.55 + R() * 0.35, rgb, { alpha: 0.85, drag: 5.2, heat: wet ? 0 : -0.6, hard: 0.5 }); }
  }
  /** a machine bursts: sparks, a core of fire, dark smoke. v: its own speed */
  function burst(p, v, { n = 60, speed = 38, cold = 0, size = 0.16, fire = 9, scale = 1, dark = 5 } = {}) {
    // through the glass a far fire would be a pale little cloud: there it is larger, closed in its first moment, and begins with one white hot picture
    const k = 1 + (far(p) - 1) * Math.min(1, 1.25 / scale), hard = view.glass ? 1 : 0; scale *= k; size *= k; speed *= Math.sqrt(k);
    if (fire > 2) white(p, (3.2 + 1.5 * scale) * (cold ? 0.8 : 1), cold);
    n *= tier.many;
    fire = Math.ceil(fire * Math.sqrt(tier.many));
    dark = Math.ceil(dark * Math.sqrt(tier.many));
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), s = speed * (0.25 + R() * R() * 1.2);
      spark(p.x, p.y, p.z, v.x + Math.cos(a) * q * s, v.y + u * s + speed * 0.12, v.z + Math.sin(a) * q * s, 0.7 + R() * 1.7, size * (0.5 + R()), cold);
    }
    for (let i = 0; i < fire; i++) {
      const a = R() * TAU, s = (3 + R() * 9) * scale;
      blow(
        p.x + Math.cos(a) * scale, p.y + (R() - 0.4) * scale, p.z + Math.sin(a) * scale, v.x * 0.8 + Math.cos(a) * s,
        v.y * 0.7 + 2 + R() * 6 * scale, v.z * 0.8 + Math.sin(a) * s, (1.7 + R() * 1.9) * scale, 6.2 * scale, 0.9 + R() * 0.9, SMOKE,
        { heat: 1.6 + R() + 0.15 * hard, rise: 5, drag: 2.0, alpha: 1, hard }
      );
    }
    for (let i = 0; i < dark; i++) {
      const a = R() * TAU, s = (2 + R() * 6) * scale;
      blow(
        p.x, p.y, p.z, v.x * 0.6 + Math.cos(a) * s, v.y * 0.5 + 3 + R() * 5, v.z * 0.6 + Math.sin(a) * s, 1.9 * scale, 4.6 * scale,
        2.2 + R() * 1.8, SMOKE, { heat: 0.4, rise: 4, drag: 1.2, alpha: 0.92 }
      );
    }
  }
  /** a ring of dust where something heavy lands */
  function dust(x, y, z, n, s, up = 1, rgb = DUST) {
    n = Math.ceil(n * tier.many);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, q = (2 + R() * 5) * s;
      blow(
        x + Math.cos(a) * s, y + s * 0.3, z + Math.sin(a) * s, Math.cos(a) * q * 0.7, (2 + R() * 5) * s * 0.55 * up, Math.sin(a) * q * 0.7,
        s * (1.1 + R() * 0.8), s * 1.7, 2.6 + R() * 2.2 + s * 0.08, rgb, { drag: 1.1, alpha: 0.86, heat: -0.8 }
      );
    }
  }
  /** plates and stones thrown out of p */
  function debris(kinds, n, p, v, speed, size, life = 11) {
    n *= tier.many;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, s = speed * (0.35 + R() * 0.8);
      scrap(kinds[i % kinds.length], p.x, p.y, p.z, v.x + Math.cos(a) * s, v.y + (R() - 0.2) * speed, v.z + Math.sin(a) * s, size * (0.55 + R() * 0.9), life);
    }
  }

  return { air, lane, view, blow, spark, scrap, lamp, flash, shock, burst, white, skirt, dust, debris, R, setGround(g) {
    ground = g;
  },
  /** w: seconds of the world, dt: seconds of the player */
  step(w, dt, windX) {
    uAir2.value.x += w * windX * 0.45;
    uAir2.value.y += w * 0.12;
    puffsStep(w, windX);
    sparksStep(w);
    scrapsStep(w);
    laneStep(dt);
    const slow = Math.max(w, dt * 0.5);
    BANG.t = damp(BANG.t, 0, 5.5, slow);
    for (let i = HOT.length - 1; i >= 0; i--) if ((HOT[i].t += Math.max(w, dt * 0.6)) > 0.13) HOT.splice(i, 1);
    FX.uLight.value.w = damp(FX.uLight.value.w, 0, 11, Math.max(w, dt * 0.35));
    SHOCK.t += Math.max(w, dt * 0.3);
  },
  /** once a frame, after the camera is known */
  flush(eye) {
    motes.visible = eye && tier.motes > 0;
    moteGeo.instanceCount = tier.motes;
    puffsFlush();
    sparksFlush();
    scrapsFlush();
    for (const o of HOT) { const k = sstep(0.13, 0.05, o.t), s = o.s * (0.9 + 5 * o.t); lamp(o.p, s * 2.4, o.cold ? 3 * k : 6 * k, 5 * k, o.cold ? 7 * k : 3.2 * k, 6); lamp(o.p, s * 1.1, 4.5 * k, 4.2 * k, 3.6 * k, 7); }
    lampsFlush();
    U.uBangC.value.copy(BANG.c).multiplyScalar(BANG.t);
    V.copy(SHOCK.p).project(cam);
    FX.uShock.value.set(V.x * 0.5 + 0.5, V.y * 0.5 + 0.5, SHOCK.t * 0.9, SHOCK.t < 0.9 && V.z < 1 ? SHOCK.k * (1 - SHOCK.t / 0.9) : 0);
  },
  clear() {
    P.age.fill(1);
    P.life.fill(1);
    sp.life.fill(0);
    for (const m of scraps) for (const b of m.userData.b) b.on = false;
    BANG.t = 0;
    SHOCK.t = 9;
    HOT.length = 0;
    FX.uLight.value.w = 0;
    lane.on = false;
    lane.level = 0;
  },
  /** billows within r metres of p are gone: nothing hangs before the eye when the view returns to it */
  clearNear(p, r) {
    for (let i = 0; i < NP; i++) {
      const k = i * 3;
      if (Math.hypot(P.p[k] - p.x, P.p[k + 1] - p.y, P.p[k + 2] - p.z) < r) P.age[i] = P.life[i];
    }
  },
  get count() {
    return order.length;
  },
  /** soft fall of something that lies in the air: used by both missions */
  column(x, y, z, s, rgb, heat = 0.3) {
    blow(
      x + (R() - 0.5) * s, y, z + (R() - 0.5) * s, (R() - 0.5) * s, 4 + R() * 5, (R() - 0.5) * s, s * (0.9 + R() * 0.5), s * 1.5, 4.5 + R() * 2,
      rgb, { heat, rise: 5, drag: 0.8, alpha: 0.9 }
    );
  }, };
}
