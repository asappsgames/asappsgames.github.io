// The swarm of mission c8: some seven hundred (on a strong computer fourteen hundred) small flying machines with one will. Each only knows where it would like to be right now and flies there; what they are together comes from the groups:
// band (a comet's tail behind a leader; the fifth band is the serpent: everybody in one long line), shell (a veil around the nest), lure (a ball around a stone lamp), bird (one giant with beating wings), fall (dead: a dark ember on its way down), float (a lamp that drifts on the lake and goes out), rise (one that lifts off the water again, very slowly, like a lantern of paper).
// Drawn three ways: real models close to the eye, darts of twelve triangles further away, and a point of light for each.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rng, sstep } from './core.js';
import { PREMUL } from './fx.js';

export const DEAD = 0, BAND = 1, SHELL = 2, LURE = 3, BIRD = 4, FALL = 5, FLOAT = 6, RISE = 7;
const MAX = 1400, NEAR = 64, LEVEL = 1.3;

export function createSwarm(G, own, pack, { mat, waters }) {
  const { core, S, fx } = G, { U, cam, tier } = core, r = rng(61), f = (n = 1) => new Float32Array(MAX * n);
  const p = f(3), v = f(3), mode = new Uint8Array(MAX), band = new Uint8Array(MAX), lag = f(), late = f(), a1 = f(), a2 = f(), a3 = f(), t0 = f(), lit = f().fill(1), size = f(), keen = f();
  for (let i = 0; i < MAX; i++) {
    band[i] = i % 4; lag[i] = 0.12 + 2.7 * ((i * 0.618) % 1) ** 1.3; late[i] = 0.05 + 7.2 * ((i * 0.618) % 1); a1[i] = r() * TAU; a2[i] = r(); a3[i] = r() * 2 - 1; size[i] = 2.0 + r() * 0.9; keen[i] = 0.75 + r() * 0.6;
  }
  const count = () => Math.min(MAX, Math.round(960 * tier.many));
  /** what the groups follow; the mission fills it */
  const SNAKE = 4, lead = [0, 1, 2, 3, 4].map(() => ({ at: null })), nest = new THREE.Vector3(), lure = new THREE.Vector3(), bird = { p: new THREE.Vector3(), q: new THREE.Quaternion(), flap: 0, open: 0, span: 118 };
  const V = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S3 = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, -1);

  // where each one sits in the giant bird: [x (-1..1 of the span), y, z] and which part
  const seat = f(4);
  for (let i = 0; i < MAX; i++) {
    const k = r(), s = i & 1 ? 1 : -1; let x, y, z, part;
    if (k < 0.70) { const u = 0.10 + 0.90 * r() ** 0.75, c = 0.30 * (1 - u) ** 0.6 + 0.05, w = r() ** 1.4; x = s * u; z = -0.13 + 0.26 * u * u - 0.10 * Math.sin(u * 3) + c * w; y = 0.02 * (r() - 0.5) * (1 - u); part = w < 0.12 ? 1.5 : 1; }   // wings: more of them along the front edge
    else if (k < 0.88) { const u = r() * 2 - 1, a = r() * TAU, q = 0.062 * Math.sqrt(1 - u * u); x = Math.cos(a) * q; y = Math.sin(a) * q; z = u * 0.24 - 0.02; part = 2; }   // body
    else if (k < 0.93) { const a = r() * TAU, q = 0.030 * Math.sqrt(r()); x = Math.cos(a) * q; y = 0.035 + Math.sin(a) * q; z = -0.27 - 0.07 * r(); part = 3; }   // head
    else { const u = r() * 2 - 1, w = r(); x = u * 0.13 * w; y = 0; z = 0.20 + 0.24 * w * (1 - 0.3 * Math.abs(u)); part = 4; }   // tail
    seat.set([x, y, z, part], i * 4);
  }

  // ================================================================ one step
  /** w: seconds of the world, t: its clock */
  function step(w, t) {
    if (w <= 0) return;
    const n = count(), h = Math.min(w, 0.05);
    for (let i = 0; i < n; i++) {
      const m = mode[i], k = i * 3;
      if (m === DEAD) continue;
      if (m === FALL) {
        const dr = Math.exp(-0.13 * h);
        v[k] = v[k] * dr + (28 + a3[i] * 92 - p[k]) * 0.058 * h; v[k + 1] = v[k + 1] * dr - 13.5 * h; v[k + 2] = v[k + 2] * dr + (-490 - 74 * (a2[i] - 0.5) * 2 - p[k + 2]) * 0.058 * h;   // the air over the lake draws them in: wherever the bird was hit, the stars come down on the water
        p[k] += v[k] * h; p[k + 1] += v[k + 1] * h; p[k + 2] += v[k + 2] * h;
        lit[i] = damp(lit[i], 0.55 + 0.45 * Math.sin(t * 17 + a1[i] * 9), 5, h);
        const g = p[k + 1] < 260 ? G.place.ground(p[k], p[k + 2]) : -99;
        if (p[k + 1] < Math.max(g, LEVEL)) {
          p[k + 1] = Math.max(g, LEVEL);
          if (g < 2) { mode[i] = FLOAT; t0[i] = 0; if (i % 5 === 0) for (let j = 0; j < 3; j++) fx.spark(p[k], 2, p[k + 2], (r() - 0.5) * 5, 6 + r() * 6, (r() - 0.5) * 5, 0.8, 0.14, 2); }
          else { mode[i] = DEAD; if (i % 3 === 0) for (let j = 0; j < 3; j++) fx.spark(p[k], p[k + 1] + 1, p[k + 2], (r() - 0.5) * 12, 5 + r() * 8, (r() - 0.5) * 12, 0.6, 0.07); }
        }
        continue;
      }
      if (m === FLOAT) {
        t0[i] += h;
        p[k + 1] = LEVEL + 0.25 * Math.sin(t * 1.3 + a1[i]);
        p[k] += Math.sin(a1[i] + t * 0.1) * 0.5 * h; p[k + 2] += (0.6 + Math.cos(a1[i] * 2)) * 0.5 * h;
        lit[i] = damp(lit[i], t0[i] < 9 + a2[i] * 26 ? 0.60 + 0.24 * Math.sin(t * 2.1 + a1[i] * 5) : 0, 1.1, h);
        if (lit[i] < 0.01 && t0[i] > 40) mode[i] = DEAD;
        continue;
      }
      if (m === RISE) {
        t0[i] += h;
        const up = (5 + 9 * a2[i]) * sstep(0, 4, t0[i]);
        p[k] += (Math.sin(t * 0.33 + a1[i]) * 1.6 + 1.1) * h; p[k + 1] += up * h; p[k + 2] += Math.cos(t * 0.27 + a1[i] * 3) * 1.6 * h;
        lit[i] = damp(lit[i], (0.62 + 0.20 * Math.sin(t * 1.7 + a1[i] * 5)) * sstep(520, 380, p[k + 1]), 1.5, h);
        if (p[k + 1] > 530) mode[i] = DEAD;
        continue;
      }
      let stiff = 5.2, drag = 3.1, top = 58;
      if (m === BAND) {
        const b = lead[band[i]], snake = band[i] === SNAKE, l = snake ? late[i] : lag[i];
        b.at(l, T);
        const q = snake ? (l < 0.45 ? 10 : 4.2 + 5.6 * Math.sin(Math.PI * Math.min(1, 0.12 + l / 8.2))) * (0.9 + 0.2 * Math.sin(t * 3.4 - l * 4)) : 2.5 + (4 + 4.2 * l) * (0.75 + 0.45 * Math.sin(t * 1.15 - l * 2.4 + band[i])), s = a1[i] + t * (0.9 + a2[i]);
        T.x += Math.cos(s) * q; T.y += Math.sin(s * 1.3 + a3[i]) * q * 0.62; T.z += Math.sin(s) * q;
        if (snake) { stiff = 15; drag = 6; top = 120; } else { stiff = 9; drag = 4.6; top = 95; }
      } else if (m === SHELL) {
        const y = 12 - 86 * a2[i], th = a1[i] + t * (0.42 + 0.30 * a3[i]) * (i & 1 ? 1 : 0.7), rr = 15 + 17 * Math.sin(Math.PI * clamp((8 - y) / 84, 0, 1)) + 5 * a3[i] + 2.5 * Math.sin(t * 1.4 + y * 0.12);
        T.set(nest.x + Math.cos(th) * rr, nest.y + y + 2 * Math.sin(t * 1.9 + a1[i] * 3), nest.z + Math.sin(th) * rr);
        top = 72;
      } else if (m === LURE) {
        const th = a1[i] + t * (1.8 + a2[i]), rr = 6 + 15 * a2[i] + 3 * Math.sin(t * 2.2 + a1[i]);
        T.set(lure.x + Math.cos(th) * rr, lure.y + 7 + a3[i] * 9 + 3 * Math.sin(th * 1.7), lure.z + Math.sin(th) * rr);
        top = 84;
      } else {   // BIRD
        const j = i * 4, x = seat[j], u = Math.abs(x), part = seat[j + 3], sp = bird.span;
        let y = seat[j + 1], z = seat[j + 2], X = x;
        if (part < 2) { const g = bird.flap - u * 1.15, l = Math.sin(g) * 0.52 * u ** 1.25 + 0.05; y += l; X = x * (1 - 0.16 * Math.abs(l)); z += 0.05 * Math.cos(g) * u; }
        else if (part === 2) { const o = 1 + 1.7 * bird.open; X *= o; y *= o; }   // the breast opens and the heart shows
        T.set(X * sp, y * sp, z * sp).applyQuaternion(bird.q).add(bird.p);
        T.x += Math.sin(t * 2.3 + a1[i] * 7) * 1.3; T.y += Math.cos(t * 1.9 + a1[i] * 5) * 1.3;
        stiff = 11; drag = 5.2; top = 130;
      }
      const c = keen[i], dx = T.x - p[k], dy = T.y - p[k + 1], dz = T.z - p[k + 2], dd = Math.exp(-drag * h);
      let vx = v[k] * dd + dx * stiff * c * h, vy = v[k + 1] * dd + dy * stiff * c * h, vz = v[k + 2] * dd + dz * stiff * c * h;
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz), lim = top * (0.85 + 0.3 * a2[i]);
      if (sp > lim) { const q = lim / sp; vx *= q; vy *= q; vz *= q; }
      v[k] = vx; v[k + 1] = vy; v[k + 2] = vz;
      p[k] += vx * h; p[k + 1] += vy * h; p[k + 2] += vz * h;
      // waves of light run through them
      const wave = m === BAND ? 0.55 + 0.45 * Math.sin(t * 5.5 - (band[i] === SNAKE ? late[i] : lag[i]) * 5) : m === BIRD ? 0.75 + 0.35 * Math.sin(t * 6 - Math.abs(seat[i * 4]) * 9) : m === LURE ? 0.85 + 0.3 * Math.sin(t * 9 + a1[i] * 3) : 0.62 + 0.38 * Math.sin(t * 2.1 + a1[i] * 2 + p[k + 1] * 0.10);
      lit[i] = damp(lit[i], wave, 8, h);
    }
  }

  // ================================================================ drawing
  const inst = (g, name) => { const a = new THREE.InstancedBufferAttribute(f(4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const dart = own.keep(new THREE.InstancedBufferGeometry());
  dart.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, 0.17, 0, 0.05, 0, 0.15, 0.02, -0.17, 0, 0.05, 0, -0.13, 0.02, 0, 0, 0.42, 0.12, 0.08, -0.22, 0.62, 0.13, -0.20, 0.58, 0.13, 0.10, -0.12, 0.08, -0.22, -0.62, 0.13, -0.20, -0.58, 0.13, 0.10], 3));
  dart.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1, 6, 7, 8, 9, 11, 10]);
  dart.instanceCount = 0;
  const dA = inst(dart, 'iA'), dB = inst(dart, 'iB');
  const darts = own.add(new THREE.Mesh(dart, own.shader({
    side: THREE.DoubleSide, vertexShader: /* glsl */`
    in vec4 iA, iB; out vec3 vP, vO; flat out float vL;
    void main() {
      vec3 z = -iB.xyz, x = normalize(cross(vec3(0., 1., 0.), z) + 1e-4), y = cross(z, x); vO = position; vL = iB.w; vP = iA.xyz + (x * position.x + y * position.y + z * position.z) * iA.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    in vec3 vP, vO; flat in float vL;
    void main() {
      vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float sun = sunAt(vP, N, 1.);
      vec3 c = vec3(.10, .070, .045) * (uSunCol * max(dot(N, uSun), 0.) * sun * 1.4 + uAmbSky * (.7 + .5 * N.y) + uBounce * .2) + uSunCol * pow(1. - max(dot(N, V), 0.), 3.) * .10 * sun;
      c += vec3(4.2, 1.35, .16) * smoothstep(.14, .30, vO.z) * vL; o = vec4(haze(c, vP), 1.);
    }
  `
  })), 2);
  const glowGeo = own.keep(new THREE.InstancedBufferGeometry());
  // copies: whoever frees this geometry must not take the shared full screen quad along
  glowGeo.setIndex(core.quad.geometry.index.clone());
  glowGeo.setAttribute('position', core.quad.geometry.attributes.position.clone());
  const gA = inst(glowGeo, 'iA'), gB = inst(glowGeo, 'iB'), uTone = { value: 0 };
  const glows = own.add(new THREE.Mesh(glowGeo, own.shader({
    ...PREMUL, uniforms: { uTone }, vertexShader: /* glsl */`
    in vec4 iA, iB; out vec2 vQ; out vec3 vC;   // iB: colour, light
    void main() { vec4 v = viewMatrix * vec4(iA.xyz, 1.); float D = -v.z, w = max(abs(iA.w) * .95, 3.1 * D * uPix), pull = iA.w < 0. ? .3 : 2. / max(D, 4.); v.xyz *= 1. - pull; w *= iA.w < 0. ? 1. - pull : 1.; v.xy += position.xy * w; vQ = position.xy; float od = D * uAir.x * 1.6; vC = iB.rgb * iB.a * exp(-od) * mix(1., .30, smoothstep(.6, 3.2, w / (D * uPix * 3.1) - 1.)) * mix(.16, 1., smoothstep(12., 90., D)); gl_Position = projectionMatrix * v; }
  `, fragmentShader: 'in vec2 vQ; in vec3 vC; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; o = vec4(vC * (exp(-r * 4.5) * .9 + exp(-r * 40.) * 1.6) * (1. - r), 0.); }'
  })), 13);
  // close ones as real models
  const near = new THREE.InstancedMesh(pack.geo.bee, mat, NEAR);
  own.keep(near);
  near.frustumCulled = false;
  near.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  near.count = 0;
  near.onBeforeRender = () => { mat.uniforms.uQ.value.copy(pack.geo.bee.userData.q); mat.uniforms.uSand.value = 0.1; mat.uniforms.uHeat.value = 1.5; mat.uniformsNeedUpdate = true; };
  own.group.add(near);
  const COLOURS = [[3.0, 1.05, 0.14], [3.1, 1.2, 0.20], [2.8, 0.86, 0.11]], WHITE = [3.4, 2.9, 1.9];
  function draw(glass) {
    const n = count(), C = cam.position, e = cam.matrixWorld.elements, px = U.uPix.value * core.view.DPR / tier.near;
    let nd = 0, ng = 0, nn = 0;
    // a cone around the view is enough to leave out what is not in the picture: cheap, and there are many
    const half = glass || Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.hypot(1, cam.aspect)), wide = half > 1.45 ? -1 : Math.cos(half), ax = -e[8], ay = -e[9], az = -e[10], shifted = cam.shift.x || cam.shift.y ? 0.35 : 0;
    for (let i = 0; i < n; i++) {
      const m = mode[i];
      if (m === DEAD) continue;
      const k = i * 3, x = p[k], y = p[k + 1], z = p[k + 2], dx = x - C.x, dy = y - C.y, dz = z - C.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dx * ax + dy * ay + dz * az < d * (wide - shifted) - 7) continue;
      const c = COLOURS[i % 3], w = m === FALL ? 1 : uTone.value, g = ng++ * 4;
      gA.array[g] = x; gA.array[g + 1] = y; gA.array[g + 2] = z; gA.array[g + 3] = size[i] * (m === FLOAT ? -1.3 : m === RISE ? 1.25 : 1);   // below zero: it lies on the water and is drawn well before it
      const to = WHITE, q = m === FLOAT ? 0.34 : m === RISE ? 0.22 : w;   // on the water they are golden like lanterns
      gB.array[g] = lerp(c[0], to[0], q); gB.array[g + 1] = lerp(c[1], to[1], q); gB.array[g + 2] = lerp(c[2], to[2], q); gB.array[g + 3] = lit[i];
      if (m === FLOAT || m === RISE) continue;
      let vx = v[k], vy = v[k + 1], vz = v[k + 2], s = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (s < 0.5) { vx = 0; vy = 0; vz = -1; s = 1; }
      if (d * px < 0.055 && nn < NEAR) {
        T.set(vx / s, clamp(vy / s, -0.6, 0.6), vz / s).normalize();
        near.setMatrixAt(nn++, M.compose(V.set(x, y, z), Q.setFromUnitVectors(FWD, T), S3.setScalar(size[i])));
        continue;
      }
      const j = nd++ * 4;
      dA.array[j] = x; dA.array[j + 1] = y; dA.array[j + 2] = z; dA.array[j + 3] = size[i];
      dB.array[j] = vx / s; dB.array[j + 1] = vy / s; dB.array[j + 2] = vz / s; dB.array[j + 3] = lit[i];
    }
    dart.instanceCount = nd; darts.visible = nd > 0;
    glowGeo.instanceCount = ng; glows.visible = ng > 0;
    near.count = nn; near.visible = nn > 0;
    for (const [b, c] of [[dA, nd], [dB, nd], [gA, ng], [gB, ng]]) { b.clearUpdateRanges(); b.addUpdateRange(0, c * 4); b.needsUpdate = true; }
    near.instanceMatrix.needsUpdate = true;
  }

  return {
    p, v, mode, band, late, SNAKE, lead, nest, lure, bird, uTone, step, draw, count,
    /** everybody of a group (or all) gets a new will. where(i): only those */
    order(m, where) { const n = MAX; for (let i = 0; i < n; i++) if (mode[i] !== DEAD && mode[i] < FALL && (!where || where(i))) mode[i] = m; },
    /** puts everybody somewhere at once: at(i, out) */
    fill(m, at, where) { for (let i = 0; i < MAX; i++) { if (where && !where(i)) continue; at(i, V); p[i * 3] = V.x; p[i * 3 + 1] = V.y; p[i * 3 + 2] = V.z; v[i * 3] = v[i * 3 + 1] = v[i * 3 + 2] = 0; mode[i] = m; lit[i] = 0.6; } },
    kill() { mode.fill(DEAD); },
    /** all into one long line, or back into their bands */
    line(yes) { for (let i = 0; i < MAX; i++) band[i] = yes ? SNAKE : i % 4; },
    /** those for whom where(i) is true lose their will and fall. push: metres a second away from c */
    drop(where, c, push = 10) {
      let n = 0;
      for (let i = 0; i < MAX; i++) {
        if (mode[i] === DEAD || mode[i] >= FALL || !where(i)) continue;
        const k = i * 3; V.set(p[k] - c.x, p[k + 1] - c.y, p[k + 2] - c.z); const d = V.length() || 1;
        mode[i] = FALL; v[k] = v[k] * 0.45 + V.x / d * push * r(); v[k + 1] = v[k + 1] * 0.4 + V.y / d * push * r() + 3; v[k + 2] = v[k + 2] * 0.45 + V.z / d * push * r();
        lit[i] = 1.6; n++;
      }
      return n;
    },
    /** a band loses its will, in one of several ways (deaths.js): all at once like rain; thrown outwards like a firework; upwards like a fountain; or one after the other, from the head to the tail. Returns how many */
    end(way, where, c) {
      const who = []; for (let i = 0; i < MAX; i++) if (mode[i] !== DEAD && mode[i] < FALL && where(i)) who.push(i);
      const set = new Set(who), at = new THREE.Vector3().copy(c), D = G.deaths;
      if (way === 'fade' || way === 'comet') {
        const far = who.map((i) => Math.hypot(p[i * 3] - at.x, p[i * 3 + 1] - at.y, p[i * 3 + 2] - at.z)), most = Math.max(1, ...far), n = 9, step_ = way === 'fade' ? 0.20 : 0.11;
        for (let k = 0; k < n; k++) D.after(0.02 + k * step_, () => { const now = new Set(who.filter((_, j) => far[j] <= most * (k + 1) / n + 0.01)); this.drop((i) => now.has(i), at, way === 'fade' ? 2 : 9); if (way === 'fade' && k) { const j = who[Math.floor(who.length * k / n)]; if (j != null) G.thud('casing', V.set(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]), 0.10, 0.9 - k * 0.05); } });
      } else {
        this.drop((i) => set.has(i), at, way === 'shell' ? 46 : way === 'fountain' ? 7 : 12);
        if (way === 'fountain') for (const i of who) v[i * 3 + 1] += 15 + 24 * r();
        if (way === 'shell') for (const i of who) { const k = i * 3; V.set(p[k] - at.x, p[k + 1] - at.y, p[k + 2] - at.z).normalize(); v[k] += V.x * 22; v[k + 1] += V.y * 22 + 5; v[k + 2] += V.z * 22; }
      }
      return who.length;
    },
    /** n of those that lie on the water lift off again */
    lift(n) { for (let k = 0; k < 60 && n > 0; k++) { const i = Math.floor(r() * count()); if (mode[i] === FLOAT) { mode[i] = RISE; t0[i] = 0; n--; } } },
    /** the middle of all that fall; from: what to give when nobody does */
    middle(out, from) { let n = 0; out.set(0, 0, 0); for (let i = 0; i < MAX; i += 3) if (mode[i] === FALL) { out.x += p[i * 3]; out.y += p[i * 3 + 1]; out.z += p[i * 3 + 2]; n++; } return n > 4 ? out.divideScalar(n) : out.copy(from); },
    alive: () => { let n = 0; const c = count(); for (let i = 0; i < c; i++) if (mode[i] !== DEAD && mode[i] < FALL) n++; return n; },
  };
}
