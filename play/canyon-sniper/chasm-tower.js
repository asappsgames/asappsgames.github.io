// The drill tower over the hole: a deck on four great chains, a derrick, four counterweights in their guides, a heart of fire underneath, and the moths that keep it running. Used by mission-hole.js.
// Model: chasm/tower.bin (dev/canyon-sniper/chasm/make_tower.py). Origin of the tower: middle of its deck; +z looks at the rifle.
import * as THREE from 'three';
import { TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { HOLE, SALT, holeR } from './chasm-land.js';

const LINK = 5.6, H = 1 / 90, DECK = SALT + 8;
export const PERIOD = 7;
export function createTower(G, own, pack) {
  const { S, fx, metals, core, R, play } = G, { shader, keep } = own, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = vec(), V2 = vec(), V3 = vec(), V4 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), M1 = new THREE.Matrix4(), ONE = vec(1, 1, 1), J = pack.js;
  const uKit = metals.kitWith({ 2: ['#1d2f74', 0, 0.30], 10: ['#121b42', 0, 0.36], 11: ['#e6dbc2', 0, 0.6], 14: ['#80613f', 0, 0.75] }), iron = metals.metal(own, { MOVES: 1 }, { uKit }), plain = metals.metal(own, {}, { uKit });
  const part = (name, mat, reach, local) => { const m = metals.machine(own, pack, name, mat); Object.assign(m.userData, { pos: vec(), reach, sand: 0.12, heat: 1, local: new THREE.Matrix4(), v: vec(), w: vec(), p: vec(), q: new THREE.Quaternion() }); if (local) m.userData.local.setPosition(...local); return m; };
  const deck = part('deck', plain, 60), low = part('low', plain, 48), high = part('high', iron, 95), heart = part('heart', plain, 16, [0, -13, 0]), weights = J.cage.map(([x, z], i) => Object.assign(part('weight', plain, 14), { i, x, z }));
  const body = [deck, low, high, heart], spare = Object.assign(part('weight', plain, 14), { i: -1, x: 0, z: 0 }); spare.userData.state = 'gone';   // the new weight a moth brings
  low.userData.c = vec(0, 38, 0); high.userData.c = vec(0, 118, 0); deck.userData.c = vec();

  // ================================================================ everything there is more than one of: pylons, links, pieces of the rod
  const AWAY = new THREE.Matrix4().compose(vec(0, -9000, 0), new THREE.Quaternion(), vec(1e-3, 1e-3, 1e-3));
  function many(name, n, cast = true) {
    const near = pack.geo[name], far = pack.geo[name + '_far'], m = keep(new THREE.InstancedMesh(near, plain, n)), out = { m, near, far, n, away(i) { m.setMatrixAt(i, AWAY); } }; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); own.group.add(m); for (let i = 0; i < n; i++) m.setMatrixAt(i, AWAY);
    m.onBeforeRender = () => { const u = plain.uniforms, q = m.geometry.userData; u.uQ.value.copy(q.q); u.uUs.value = q.us; u.uRoll.value = 0; u.uHeat.value = 1; u.uSand.value = 0.12; u.uSeed.value = 0.3; u.uFlash.value = 0; plain.uniformsNeedUpdate = true; };
    if (cast) { const D = core.shadow.caster(far).material, c = keep(new THREE.InstancedMesh(far, D, n)); c.instanceMatrix = m.instanceMatrix; c.frustumCulled = false; c.onBeforeRender = () => { D.uniforms.uQ.value.copy(far.userData.q); D.uniformsNeedUpdate = true; }; own.shadowOf(c); out.c = c; }
    return out;
  }
  const PY = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75], CORNER = [[1, 1], [-1, 1], [-1, -1], [1, -1]];   // front right, front left, back left, back right
  const pylons = many('pylon', 4), heads = PY.map((a, i) => { const d = Math.max(...[-0.05, 0, 0.05].map((e) => holeR(a + e, SALT))) + 15, yaw = Math.atan2(Math.cos(a), Math.sin(a)); M1.compose(V1.set(HOLE.x + Math.cos(a) * d, SALT - 0.4, HOLE.z + Math.sin(a) * d), Q1.setFromAxisAngle(YUP, yaw), ONE); pylons.m.setMatrixAt(i, M1); return vec(...J.head).applyMatrix4(M1); });
  const rods = many('rod', 6, false), links = many('link', 4 * 31 + 4 * 14), hooks = CORNER.map(([x, z]) => [x * J.hook[0], J.hook[1], z * J.hook[2]]);

  // ================================================================ the great chains: points with weight, held at both ends until something breaks
  const N = 30, chains = heads.map((h, i) => ({ i, P: new Float32Array((N + 1) * 3), O: new Float32Array((N + 1) * 3), B: new Float32Array((N + 1) * 3), len: 0, a: true, b: true }));
  const put3 = (A, k, v) => { A[k * 3] = v.x; A[k * 3 + 1] = v.y; A[k * 3 + 2] = v.z; };
  function hang(c) { deckAt(hooks[c.i], V1); const h = heads[c.i], L = h.distanceTo(V1); c.len = L * 1.035 / N; c.a = c.b = true; for (let k = 0; k <= N; k++) { const t = k / N; V2.copy(h).lerp(V1, t); V2.y -= Math.sin(t * Math.PI) * L * 0.09; put3(c.P, k, V2); } c.O.set(c.P); c.B.set(c.P); for (let i = 0; i < 90; i++) sway(c, 0.90); c.B.set(c.P); }
  function sway(c, keep_ = 0.996) {
    const { P, O } = c, g = 9.81 * H * H; c.B.set(P);
    for (let k = 0; k <= N; k++) { const j = k * 3; if (k === 0 && c.a || k === N && c.b) continue; for (let d = 0; d < 3; d++) { const x = P[j + d]; P[j + d] += (x - O[j + d]) * keep_ - (d === 1 ? g : 0); O[j + d] = x; } }
    if (c.a) put3(P, 0, heads[c.i]); if (c.b) { deckAt(hooks[c.i], V1); put3(P, N, V1); }
    for (let it = 0; it < 10; it++) for (let k = 0; k < N; k++) { const a = k * 3, b = a + 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.hypot(x, y, z) || 1, f = (l - c.len) / l, wa = k === 0 && c.a ? 0 : 1, wb = k === N - 1 && c.b ? 0 : 1, s = wa + wb; if (!s) continue; P[a] += x * f * wa / s; P[a + 1] += y * f * wa / s; P[a + 2] += z * f * wa / s; P[b] -= x * f * wb / s; P[b + 1] -= y * f * wb / s; P[b + 2] -= z * f * wb / s; }
  }
  /** end 'a': at the pylon, 'b': at the deck */
  function snap(i, end = 'b') { const c = chains[i]; if (!c.a || !c.b) return; c[end] = false; const k = end === 'b' ? N : 0, h = V1.set(c.P[k * 3], c.P[k * 3 + 1], c.P[k * 3 + 2]).clone(); fx.burst(h, V2.set(0, 6, 0), { n: 70, speed: 40, size: 0.10, fire: 8, scale: 2.4, dark: 3 }); fx.flash(h.x, h.y, h.z, 110, [11, 6, 2]); G.thud('chasm-weight', h, 0.9, 0.8); G.kick(3, end === 'b' ? 2 : -2); return h; }

  // ================================================================ how the deck hangs: a sum of what pulls at it
  const D = { p: vec(HOLE.x, DECK, HOLE.z), q: new THREE.Quaternion(), root: new THREE.Matrix4(), tx: 0, tz: 0, vx: 0, vz: 0, dy: 0, vy: 0, t: 0, ts: 0, swing: 0, hold: 0, rest: 0, order: [0, 1, 2, 3], period: PERIOD, free: null, acc: 0 };
  /** a point of the tower in the world */
  const deckAt = (v, out) => (Array.isArray(v) ? out.set(...v) : out.copy(v)).applyMatrix4(D.root);
  /** the swing of the crooked tower, T seconds from now: + = its front is up and the heart shows */
  const SWING = 5.4, tiltAt = (T = 0) => D.swing * (0.118 + 0.140 * Math.sin((D.ts + T) * TAU / SWING));
  const phase = (i, T = 0) => (D.t + T) / D.period * TAU + D.order[i] * TAU / 4, height = (i, T = 0) => lerp(38.5 + 22 * Math.sin(phase(i, T)), 17, D.hold), stroke = (T = 0) => 8 * Math.sin((D.t + T) / D.period * TAU * 2);
  const shut = J.window + 2.6;
  /** is the clasp of weight i behind its armour, T seconds from now? */
  const covered = (i, T) => D.rest > 0.5 || height(i, T) < shut;
  function pose(w) {
    D.hold = damp(D.hold, D.rest, 2.2, w); D.t += w * (1 - 0.8 * D.hold); if (D.free) return;      // rest: the weights wait below, behind their armour D.ts = (D.ts || 0) + w;
    let tx = 0, tz = 0; for (const m of weights) if (m.userData.state !== 'on') { tx += 0.016; tz += m.x / 35 * 0.020; }
    const k = 5; D.vx += ((tx - D.tx) * k - D.vx * 1.3) * w; D.vz += ((tz - D.tz) * k - D.vz * 1.3) * w; D.tx += D.vx * w; D.tz += D.vz * w; D.dy = damp(D.dy, D.swing ? -7 : 0, 1.2, w);
    const x = D.tx + tiltAt(), z = D.tz + D.swing * 0.05 * Math.sin(D.ts * TAU / SWING * 0.5 + 0.7);
    D.q.setFromEuler(E3.set(-x, 0, z, 'YXZ')); D.p.set(HOLE.x + D.swing * 3 * Math.sin(D.ts * 0.9), DECK + D.dy + Math.sin(D.t / D.period * TAU * 2) * 0.35, HOLE.z + D.swing * 9 * Math.sin(D.ts * TAU / SWING - 0.6)); D.root.compose(D.p, D.q, ONE);
  }
  const set = (m, M) => { m.matrix.copy(M); m.matrixWorld.copy(M); m.userData.pos.setFromMatrixPosition(M); };
  function parts() {
    // once it falls the deck leads; the derrick goes with it until it breaks off
    if (D.free) for (const m of body) { const o = m.userData; if (o.gone) continue; if (m !== deck && !o.alone) { M1.multiplyMatrices(deck.matrix, o.local); set(m, M1); if (m !== heart) o.pos.copy(o.c).applyMatrix4(m.matrix); } else { M1.compose(o.p, o.q, ONE).multiply(new_.makeTranslation(-o.c.x, -o.c.y, -o.c.z)); set(m, M1); o.pos.copy(o.p); } }
    if (!D.free) for (const m of body) { M1.multiplyMatrices(D.root, m.userData.local); set(m, M1); if (m === low) m.userData.pos.addScaledVector(YUP, 40); if (m === high) m.userData.pos.addScaledVector(YUP, 118); }
    high.userData.roll = Math.sin(D.t / D.period * TAU) * 60;
    for (const m of weights) if (m.userData.state === 'on') { const o = m.userData; if (D.free) { M1.multiplyMatrices(deck.matrix, o.local.makeTranslation(m.x, 24, m.z)); } else M1.multiplyMatrices(D.root, o.local.makeTranslation(m.x, o.hook < 1 ? lerp(o.from, height(m.i), sstep(0, 1, o.hook)) : height(m.i), m.z + (1 - (o.hook ?? 1)) * 12)); set(m, M1); }
    // the rod goes up and down through the middle, into the dark
    for (let i = 0; i < rods.n; i++) { if (D.free && i > 1) { rods.away(i); continue; } M1.multiplyMatrices(D.free ? deck.matrix : D.root, new_.makeTranslation(0, 14 + stroke() * (D.free ? 0 : 1) - i * 60, 0)); rods.m.setMatrixAt(i, M1); }
    rods.m.instanceMatrix.needsUpdate = true;
  }
  const new_ = new THREE.Matrix4(), dir = vec(), side = new THREE.Quaternion();
  function chainLinks() {
    let n = 0; const f = D.acc / H;
    for (const c of chains) for (let k = 0; k < N; k++) {
      const a = k * 3, b = a + 3, P = c.P, B = c.B; V1.set(lerp(B[a], P[a], f), lerp(B[a + 1], P[a + 1], f), lerp(B[a + 2], P[a + 2], f)); V2.set(lerp(B[b], P[b], f), lerp(B[b + 1], P[b + 1], f), lerp(B[b + 2], P[b + 2], f));
      dir.copy(V2).sub(V1); const l = dir.length() || 1; Q1.setFromUnitVectors(YUP, dir.divideScalar(l)); links.m.setMatrixAt(n++, M1.compose(V1.add(V2).multiplyScalar(0.5), Q1, V3.set(1.15, l / LINK, 1.15)));
    }
    // short chains from the clasps to the wheels in the roofs
    for (const m of weights) { const o = m.userData, on = o.state === 'on' && !D.free && !(o.hook < 1), y0 = height(m.i) + 4.4, len = J.roof - 1 - y0; for (let k = 0; k < 14; k++) { const y = y0 + (k + 0.5) * 3.1; if (!on || y > J.roof) { links.away(n++); continue; } M1.multiplyMatrices(D.root, new_.compose(V1.set(m.x, y, m.z), Q1.identity(), V2.set(0.62, 0.56, 0.62))); links.m.setMatrixAt(n++, M1); } }
    links.m.instanceMatrix.needsUpdate = true;
  }
  // cables from the roofs of the guides up to the crown: thin lines
  const cable = (() => { const P = [], B = [], T = [], I = []; J.cage.forEach(([x, z], i) => { const top = [Math.sign(x) * J.crown[0] * (Math.abs(x) > 20 ? 1 : 0.8), J.crown[1] + 4, J.crown[2]], low_ = [x, J.roof + 2.8, z]; const k = P.length / 3; for (const [t, s] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { P.push(...low_); B.push(...top); T.push(t, s); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); });
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, shader({ side: THREE.DoubleSide, vertexShader: 'in vec3 aB; in vec2 aT; out vec3 vP; void main() { vec3 a = (modelMatrix * vec4(position, 1.)).xyz, b = (modelMatrix * vec4(aB, 1.)).xyz, p = mix(a, b, aT.x); vec3 v = p - uCam, s = normalize(cross(b - a, v)); float w = max(.34, .55 * length(v) * uPix); vP = p + s * aT.y * w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: 'in vec3 vP; void main() { o = vec4(haze(vec3(.07, .07, .08) * (uAmbSky * 1.2 + uSunCol * .4), vP), 1.); }' })); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; own.group.add(m); return m; })();

  // ================================================================ moths: a glowing belly between two pairs of wings. Some keep watch, some bring new weights out of the deep
  const MOTHS = 7, wingG = (() => {
    // per wing: a fan of rows. aA: how far out, how far back, which wing (0 front, 1 back), side
    const P = [], A = [], I = []; for (const s of [-1, 1]) for (const w of [0, 1]) { const k = P.length / 3, nu = 6, nv = 4; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, r = w ? 6.4 : 10.4, reach = u * r, chord = w ? 5.6 * Math.sin(Math.min(1, u * 1.15 + 0.16) * 2.7) : 5.0 * Math.sin(Math.min(1, u * 0.98 + 0.12) * 2.55) + 0.6 * (1 - u), z0 = w ? 0.2 + u * 3.2 : -1.9 - u * 3.6; P.push(s * (0.8 + reach), 0.5, z0 + (v - 0.12) * chord); A.push(u, v, w, s); if (i < nu && j < nv) { const a = k + i * (nv + 1) + j; I.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1); } } }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); return g; })();
  const uLife = { value: Array.from({ length: MOTHS }, () => new THREE.Vector4()) }, wingMat = shader({ side: THREE.DoubleSide, uniforms: { uLife }, vertexShader: `uniform vec4 uLife[${MOTHS}]; in vec4 aA; out vec3 vP, vN; out vec4 vA; flat out vec4 vL; void main() { vec4 L = uLife[gl_InstanceID]; vec3 p = position; float a = (sin(L.x + aA.z * .55) * .62 + .16) * L.y + (1. - L.y) * -.9 + aA.z * -.06, c = cos(a), s = sin(a), x = abs(p.x) - .8; float bend = -cos(L.x + aA.z * .55) * aA.x * aA.x * 1.4 * L.y; p.x = sign(p.x) * (.8 + x * c); p.y += x * s + bend; vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz; vA = aA; vL = L; vN = mat3(instanceMatrix) * vec3(-sign(position.x) * s, c, 0.); gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: `
    in vec3 vP, vN; in vec4 vA; flat in vec4 vL;
    void main() { vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; vec2 u = vA.xy; float edge = smoothstep(.0, .07, u.y) * smoothstep(1., .93, u.y) * smoothstep(1., .95, u.x), vein = smoothstep(.06, .02, abs(fract(u.y * 4. + u.x * .7) - .5)) * .6 + smoothstep(.05, .0, abs(u.y - .06)); vec2 c = vA.z < .5 ? vec2(.70, .45) : vec2(.60, .50); float e = length((u - c) * vec2(1.7, 1.)); float eye = smoothstep(.24, .22, e) - smoothstep(.15, .13, e) + smoothstep(.07, .05, e);
      vec3 alb = mix(vec3(.10, .13, .34), vec3(.92, .52, .16), clamp(eye + smoothstep(.75, .95, u.x) * .4, 0., 1.)); alb = mix(vec3(.05, .05, .08), alb, edge); alb = mix(alb, vec3(.03), vein * .7);
      // the lamp in its belly shines through the wing
      float lamp = exp(-u.x * 3.1) * vL.z; vec3 col = alb * (uSunCol * abs(dot(N, uSun)) * .4 + uAmbSky * 1.1) + (alb + .06) * vec3(5.2, 2.0, .5) * lamp * (1. - vein * .8); o = vec4(haze(col, vP), 1.); }
  ` });
  const wings = keep(new THREE.InstancedMesh(wingG, wingMat, MOTHS)); wings.frustumCulled = false; own.group.add(wings);
  const moths = Array.from({ length: MOTHS }, (_, i) => { const m = part('moth', plain, 13); Object.assign(m.userData, { i, state: 'gone', t: 0, beat: i * 1.3, path: null, heat: 1.2, load: null }); return m; }), SIZE = 1.45;
  const at = vec();
  /** path(t, out): where it is after t seconds */
  function send(i, path, load = null) { const o = moths[i].userData; Object.assign(o, { state: 'on', t: 0, path, load, smoke: 0, heat: 1.2 }); path(0, o.p); path(0.05, V1); o.v.copy(V1).sub(o.p).multiplyScalar(20); o.q.setFromEuler(E3.set(0, Math.atan2(-o.v.x, -o.v.z), 0)); if (load) Object.assign(load.userData, { state: 'carried', by: moths[i] }); return moths[i]; }
  // How they end (deaths.js). A moth: it burns, bursts, screws itself down, rises once more like a spark, or sails round and round into the deep. A weight: it falls, swings out first, or takes its shoe along
  const MOTH = { heart: ['burn', 'burst'], side: ['screw'], top: ['rise'], low: ['sail'] };
  function shoot(m, push, t = null) {
    const D = G.deaths, way = D.way('moth', MOTH, t), o_ = m.userData;
    o_.how = way; o_.a0 = R() * TAU; o_.t = 0; o_.s0 = D.side(t); o_.p0 = o_.p.y;
    if (way === 'burst') { D.peony(o_.p, V1.copy(o_.v).multiplyScalar(0.4), { n: 110, speed: 30, w: 0.12 }); D.brass(o_.p, o_.v, 4); fall_(m, push); o_.state = 'gone'; if (D.joke()) D.chute(o_.p, V1.set(0, 10, 0), 3.2); const b = D.fling('lamp', o_.p, V1.copy(o_.v).multiplyScalar(0.4).add(V2.set(0, 9, 0)), { k: 2.2, life: 12, glow: { r: 5, c: [3.2, 1.2, 0.2], end: 9 } }); D.trail(() => !b.over && b.p, { how: 'fire', sec: 5, k: 1.2 }); return; }
    fall_(m, push);
    if (way === 'rise') { D.trail(() => o_.state === 'fall' && o_.t < 1.3 && o_.p, { how: 'steam', sec: 1.3, k: 1.4, every: 0.03 }); D.after(1.3, () => { if (o_.state === 'fall') { D.flower(o_.p, V1.set(0, 6, 0), 120); o_.state = 'gone'; D.brass(o_.p, V1.set(0, 8, 0), 4); } }); }
  }
  function fall_(m, push) { const o = m.userData; o.state = 'fall'; o.heat = 0.3; o.v.multiplyScalar(0.5).addScaledVector(push, 10); o.v.y += 3; o.w.set(1 + R() * 2, (R() - 0.5) * 6, 1 + R() * 2); o.lit = 1; fx.burst(o.p, o.v, { n: 80, speed: 30, size: 0.09, fire: 12, scale: 1.7, dark: 4 }); fx.flash(o.p.x, o.p.y, o.p.z, 90, [10, 5, 1.6]); fx.debris([0, 1, 2], 12, o.p, o.v, 18, 0.9); if (o.load) { drop(o.load, o.v); o.load = null; } }
  function drop(m, v) { const o = m.userData; o.state = 'fall'; o.t = 0; o.p.setFromMatrixPosition(m.matrix); o.q.setFromRotationMatrix(m.matrix); o.v.copy(v || V1.set(0, 0, 0)); o.w.set((R() - 0.5) * 0.7, (R() - 0.5) * 0.5, (R() - 0.5) * 0.9); o.by = null; o.hook = 1; }
  function mothStep(w) {
    let burning = null;
    for (const m of moths) {
      const o = m.userData; if (o.state === 'gone') continue; o.beat += w * (o.state === 'on' ? 6.6 : 2);
      if (o.state === 'on') {
        o.t += w; at.copy(o.p); o.path(o.t, o.p); if (w > 0) { V1.copy(o.p).sub(at).multiplyScalar(1 / w); o.v.lerp(V1, 1 - Math.exp(-8 * w)); }
        const yaw = Math.atan2(-o.v.x, -o.v.z), flat = Math.hypot(o.v.x, o.v.z); Q1.setFromEuler(E3.set(clamp(Math.atan2(o.v.y, flat + 4), -0.9, 0.9) * 0.6 + 0.12, yaw, Math.sin(o.t * 1.3 + o.i) * 0.14, 'YXZ')); o.q.slerp(Q1, 1 - Math.exp(-4 * w)); o.p.y += Math.sin(o.beat) * 0.02;
      } else {
        o.t += w;
        if (o.how === 'rise' && o.t < 1.3) { o.v.y += 44 * w; o.v.x *= Math.exp(-w); o.v.z *= Math.exp(-w); o.beat += 30 * w; }
        else if (o.how === 'sail') { o.v.y = damp(o.v.y, -9, 1.2, w); o.v.x = damp(o.v.x, Math.cos(o.a0 + o.t * 0.9 * o.s0) * 19, 1.6, w); o.v.z = damp(o.v.z, Math.sin(o.a0 + o.t * 0.9 * o.s0) * 19, 1.6, w); o.w.set(0.02, 0.9 * o.s0, 0.05); }
        else if (o.how === 'screw') { o.v.y = Math.max(o.v.y - 6 * w, -24); o.v.x = damp(o.v.x, Math.cos(o.a0 + o.t * 6 * o.s0) * 17, 6, w); o.v.z = damp(o.v.z, Math.sin(o.a0 + o.t * 6 * o.s0) * 17, 6, w); o.w.set(0.5, 9 * o.s0, 0.5); }
        else o.v.y -= 9.81 * w;
        o.v.multiplyScalar(Math.exp(-0.10 * w)); o.p.addScaledVector(o.v, w); const l = o.w.length(); o.q.premultiply(Q2.setFromAxisAngle(V1.copy(o.w).divideScalar(l), l * w)); burning = o;
        if ((o.smoke = (o.smoke || 0) - w) < 0) { o.smoke = 0.06; fx.blow(o.p.x, o.p.y, o.p.z, o.v.x * 0.2, o.v.y * 0.25, o.v.z * 0.2, 1.6, 3.4, 3.0, [0.20, 0.17, 0.16], { heat: 0.9, rise: 2, drag: 1.2, alpha: 0.9 }); }
        const d = Math.hypot(o.p.x - HOLE.x, o.p.z - HOLE.z), g = d > 160 ? G.place.ground(o.p.x, o.p.z) : -1e9; if (o.p.y < g + 2 || o.p.y < HOLE.floor + 40) { o.state = 'gone'; if (o.p.y > SALT - 420) { fx.burst(o.p, V1.set(0, 8, 0), { n: 40, speed: 26, fire: 10, scale: 2.2, dark: 4 }); G.thud('crash', o.p, 0.5, 1.2); } }
      }
      metals.put(m, o.p, o.q, SIZE); o.pos.copy(o.p); if (o.load) { M1.compose(V1.copy(o.p).add(V2.set(0, -9.5, 0)), Q1.setFromEuler(E3.set(Math.sin(o.t * 1.9) * 0.08, 0, Math.sin(o.t * 1.4) * 0.10)), ONE); set(o.load, M1); }
    }
    return burning;
  }

  // ================================================================ a piece that falls: strikes the walls and the ledges, breaks salt out of them
  /** w seconds of free fall for { p, q, v, w }; r: how wide it is. hit(p, how hard) */
  function tumble(o, w, r, hit, drag = 0.045) {
    o.v.y -= 9.81 * w; o.v.multiplyScalar(Math.exp(-drag * w)); o.p.addScaledVector(o.v, w); const l = o.w.length(); if (l > 1e-4) o.q.premultiply(Q2.setFromAxisAngle(V1.copy(o.w).divideScalar(l), l * w)).normalize(); o.cool = Math.max(0, (o.cool || 0) - w);
    if (o.p.y > SALT + 2) return; const x = o.p.x - HOLE.x, z = o.p.z - HOLE.z, d = Math.hypot(x, z) || 1, a = (Math.atan2(z, x) + TAU) % TAU, edge = holeR(a, Math.max(o.p.y, HOLE.floor + 10)) - r;
    if (d > edge) { const nx = x / d, nz = z / d, vn = o.v.x * nx + o.v.z * nz; o.p.x = HOLE.x + nx * edge; o.p.z = HOLE.z + nz * edge; if (vn > 0) { o.v.x -= nx * vn * 1.45; o.v.z -= nz * vn * 1.45; } if (!o.cool && (vn > 1.5 || o.v.y < -25)) { const k = clamp((Math.abs(vn) + Math.abs(o.v.y) * 0.35) / 25, 0.3, 1.6); o.cool = 0.45; o.v.y *= 0.72; o.w.x += (R() - 0.5) * k * 0.9; o.w.z += (R() - 0.5) * k * 0.9; hit?.(V4.set(HOLE.x + nx * (edge + r * 0.95), o.p.y, HOLE.z + nz * (edge + r * 0.95)), k); } }
  }
  function weightStep(w) {
    for (const m of [...weights, spare]) { const o = m.userData; if (o.state === 'on' && o.hook < 1) o.hook = Math.min(1, o.hook + w / 0.7); if (o.state !== 'fall') continue; o.t += w; tumble(o, w, 6, (p, k) => { fx.dust(p.x, p.y, p.z, 10 * k, 6, 1.5); fx.debris([4], 8, p, V3.set((HOLE.x - p.x) * 0.06, 4, (HOLE.z - p.z) * 0.06), 12, 1.6, 9); for (let i = 0; i < 20; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 30, R() * 18, (R() - 0.5) * 30, 0.5 + R(), 0.12); G.thud('crash', p, 0.6 * k, 0.8); }); metals.put(m, o.p, o.q); o.pos.copy(o.p); if (o.p.y < HOLE.floor + 30) o.state = 'gone'; }
  }

  const T = {
    spare, D, deck, low, high, heart, weights, moths, chains, heads, hooks, body, pylons, deckAt, height, covered, tiltAt, stroke, snap, send, shoot, drop, tumble, shut, set, SWING,
    /** the clasp of a weight / the heart, T seconds from now */
    clasp: (i, t, out) => deckAt(V1.set(weights[i].x, height(i, t), weights[i].z + 2.2), out),
    heartAt(t, out) { if (!t) return deckAt([0, -13, 5], out); const x = D.tx + tiltAt(t), c = Math.cos(x), s = Math.sin(x), z = HOLE.z + D.swing * 9 * Math.sin((D.ts + t) * TAU / SWING - 0.6); return out.set(HOLE.x + D.swing * 3 * Math.sin((D.ts + t) * 0.9), DECK + D.dy + -13 * c + 5 * s, z + 13 * s + 5 * c); },
    cut(i) { drop(weights[i], V2.set(0, -2, 0)); D.vx += 0.05; D.vz += weights[i].x / 35 * 0.06; },
    hookUp(i) { const o = weights[i].userData; o.state = 'on'; o.from = weights[i].userData.pos.y - DECK; o.hook = 0; D.vx -= 0.04; },
    /** the deck is on its own from here on */
    release() { D.free = true; const o = deck.userData; o.p.copy(D.p); o.q.copy(D.q); o.v.set(0, 0, 0); o.w.set(0, 0, 0); },
    /** the derrick breaks off, in two pieces */
    split(kick = 1) { for (const m of [low, high]) { const o = m.userData; if (o.alone) continue; o.p.copy(o.c).applyMatrix4(m.matrix); o.q.setFromRotationMatrix(m.matrix); o.v.copy(deck.userData.w).cross(V1.copy(o.p).sub(deck.userData.p)).add(deck.userData.v); o.v.x += (R() - 0.5) * 12 * kick; o.v.z += (R() - 0.5) * 12 * kick; o.w.copy(deck.userData.w).multiplyScalar(1.3); o.w.x += (R() - 0.5) * 0.5; o.w.z += (R() - 0.5) * 0.5; o.alone = true; } },
    missing: () => weights.reduce((n, m) => n + (m.userData.state !== 'on' ? 1 : 0), 0),
    reset(order = [0, 1, 2, 3], period = PERIOD) { Object.assign(D, { tx: 0, tz: 0, vx: 0, vz: 0, dy: 0, t: 0, ts: 0, swing: 0, hold: 0, rest: 0, free: null, acc: 0, order, period }); for (const m of weights) Object.assign(m.userData, { state: 'on', hook: 1, by: null }); spare.userData.state = 'gone'; for (const m of moths) Object.assign(m.userData, { state: 'gone', load: null }); for (const m of body) Object.assign(m.userData, { gone: false, alone: false, heat: 1, cool: 0 }); pose(0); chains.forEach(hang); parts(); chainLinks(); },
    step(w) {
      pose(w); D.acc += w; let n = 0; while (D.acc >= H && n++ < 8) { D.acc -= H; for (const c of chains) sway(c); } if (n >= 8) D.acc = 0;
      weightStep(w); const fire = mothStep(w); parts(); chainLinks(); return fire;
    },
    look(visible, tall) {
      const cam = core.cam.position, pix = core.U.uPix.value, glass = G.gun.glass();
      for (const m of body) visible(m, !m.userData.gone && m.userData.pos.y > HOLE.floor + 40, m.userData.reach, m === heart ? 0.16 : 0.22);
      for (const m of [...weights, spare]) visible(m, m.userData.state !== 'gone', 14, 0.16); for (const m of moths) visible(m, m.userData.state !== 'gone', 13, 0.09);
      const far = Math.max(1, Math.hypot(cam.x - HOLE.x, cam.y - SALT, cam.z - HOLE.z) - 200) * pix; for (const [k, near] of [[links, 0.055], [pylons, 0.22], [rods, 0.12]]) { k.m.geometry = far < near * core.tier.near ? k.near : k.far; }
      cable.matrix.copy(D.root); cable.matrixWorld.copy(D.root); cable.visible = !D.free;
      moths.forEach((m, i) => { const o = m.userData; wings.setMatrixAt(i, o.state === 'gone' ? AWAY : m.matrix); uLife.value[i].set(o.beat, o.state === 'on' ? 1 : 0.35, o.state === 'on' ? 1 : 0.5, 0); }); wings.instanceMatrix.needsUpdate = true; wings.visible = moths.some((m) => m.userData.state !== 'gone'); wingMat.uniformsNeedUpdate = true;
    },
  };
  return T;
}
