// c9, the land ships. A fleet without a crew races over the salt; it brings the head of a drill to the hole. First three skates far out in the lying air, each with a double that is not there.
// Then three clippers that chase each other around the hole: a mast stops one ship, a rudder can stop two. Last the ark: two claws, then the lock of its anchor, through the gaps of a turning wheel.
// Files: chasm/ships.bin (dev/canyon-sniper/chasm/make_ships.py).
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { S_NEAR, createFleet, wayAt } from './chasm-ships.js';
import { HOLE, SALT, holeR, screened } from './chasm-land.js';
import { SHORT, track } from './flight.js';

const RACE = 100, WHITE = [0.60, 0.555, 0.55], ROSE = [0.86, 0.66, 0.60];   // seconds the clippers may race before the ark has slipped away behind them
export function createShips(G, { ships: pack }) {
  const { S, fx, metals, core, play, R, cam, place } = G, own = core.scope(), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V3 = vec(), V4 = vec(), A1 = vec(), B1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), M1 = new THREE.Matrix4(), ONE = vec(1, 1, 1), W = {};
  own.pack(pack); fx.lane.deep = 0.985; fx.lane.wide = 2.4;   // ship follows ship through the dust: the line of sight is kept clearer than elsewhere
  const J = pack.js, fleet = createFleet(G, own, pack), flip = !!G.level.flip, { wood, plain } = fleet.materials;
  const skates = [0, 1, 2].map((n) => fleet.ship('skate', n)), clippers = [0, 1, 2].map((n) => fleet.ship('clipper', n)), ark = fleet.ship('ark', 3);

  // ---------------------------------------------------------------- the skates run in loops of their own, far out where the ground turns to water
  const LOOPS = [[255, -925, 175, 62, 1, 0.2], [195, -1262, 170, 78, -1, 2.0], [600, -862, 132, 78, 1, 4.1]];
  skates.forEach((A, i) => { const [cx, cz, a, b, dir, from] = LOOPS[i], L = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); A.way = (s, out) => { const u = from + dir * s / L * TAU, dx = -Math.sin(u) * a * dir, dz = Math.cos(u) * b * dir; out.x = cx + Math.cos(u) * a; out.z = cz + Math.sin(u) * b; out.yaw = Math.atan2(-dx, -dz); return out; }; });

  // ---------------------------------------------------------------- mirages: the same ship again, beside itself, over its own picture upside down. No dust, no shadow, no weight
  const uGhost = { uAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } }, ghostMat = own.shader({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...uGhost, uOne: { value: -1 }, uQ: { value: new THREE.Vector4() }, uSailOf: { value: 0 } }, vertexShader: /* glsl */`
    uniform vec4 uQ, uAt[4]; uniform int uOne; in vec4 aN, aC; out vec3 vP, vN; out vec2 vK; out float vH; flat out vec3 vI;   // uAt: height the picture is mirrored at, how far it has dissolved. Two instances each: upright and upside down
    void main() { int g = uOne < 0 ? gl_InstanceID / 2 : uOne; float down = float(gl_InstanceID & 1), line = uAt[g].x, pop = uAt[g].y; vI = vec3(float(g), down, pop); vec4 w = instanceMatrix * vec4(position * uQ.w + uQ.xyz, 1.); float h = w.y - line; vH = h; h *= down > .5 ? -.86 : 1.; w.y = line + h; vec3 s = normalize(vec3(uCam.z - w.z, 0., w.x - uCam.x)); w.xyz += s * (sin(h * .55 + uTime * 3.1 + vI.x * 2.1) * .45 + sin(h * 1.7 - uTime * 5.3) * .22) * (1. + pop * 14.); w.y += pop * sin(h * .8 + uTime * 9.) * 3.;
      vP = w.xyz; vN = mat3(instanceMatrix) * aN.xyz; vK = aC.xy; gl_Position = projectionMatrix * viewMatrix * w; }
  `, fragmentShader: /* glsl */`
    uniform float uSailOf; in vec3 vP, vN; in vec2 vK; in float vH; flat in vec3 vI;
    void main() { float id = floor(vK.y * 16.), nl = max(dot(normalize(vN), uSun), 0.); vec3 alb = id == 2. ? vec3(.030, .055, .22) : id == 5. ? vec3(1.6, .55, .10) : id == 1. ? vec3(.62, .40, .14) : id == 11. ? vec3(.78, .70, .55) : id == 10. ? vec3(.02, .03, .12) : id == 14. ? vec3(.26, .17, .10) : vec3(.13, .12, .12);
      if (uSailOf > .5) { float r = (vK.x - .02) * 7., f = fract(r); vec3 a = vI.x < .5 ? vec3(.92, .42, .045) : vI.x < 1.5 ? vec3(.90, .36, .05) : vec3(.84, .13, .07), b = vI.x < .5 ? vec3(.80, .17, .055) : vI.x < 1.5 ? vec3(.86, .72, .50) : vec3(.93, .47, .07); alb = mod(floor(r), 2.) < .5 ? a : b; alb *= mix(.25, 1., smoothstep(.02, .06, min(f, 1. - f))) * .8; }
      vec3 c = alb * (uSunCol * (uSailOf > .5 ? .42 : nl * .7) + uAmbSky * .8); c = mix(haze(c, vP), uHazeFar * .92, .14);
      float band = .5 + .5 * sin(vH * (vI.y > .5 ? 2.3 : 1.1) + uTime * 4.2 + vI.x * 6.3), a = (vI.y > .5 ? .58 : .94) * (.80 + .20 * band) * smoothstep(-.2, 1.4, vH) * (1. - vI.z); o = vec4(c, a); }
  `
  });
  const sheet = (() => { const g = own.keep(new THREE.PlaneGeometry(1, 1, 5, 21)), n = g.attributes.position.count, p = new Float32Array(n * 3), N = new Float32Array(n * 4), C = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const u = g.attributes.position.getX(i) + 0.5, v = g.attributes.position.getY(i) + 0.5, w = 12.5 * (0.70 + 0.34 * Math.sin(v * 2.5 + 0.35)) * (1 - 0.16 * v); p.set([Math.sin(3.14 * u) * 1.6, 8 + v * 15.5 - (u - 0.2) * w * 0.1, (u - 0.2) * w], i * 3); N.set([0.95, 0, 0.3, 0], i * 4); C.set([v + 0.02, 0.7, 0.5, 0], i * 4); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aN', new THREE.BufferAttribute(N, 4)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.userData.q = new THREE.Vector4(0, 0, 0, 1); return g; })();
  const ghosts = [...skates, ark].map((A, i) => ({ A, i, on: false, pop: 0, lift: A === ark ? 11 : 7, off: A === ark ? -0.165 : (i % 2 ? 1 : -1) * (0.062 + 0.014 * i), root: new THREE.Matrix4(), p: vec(), vel: vec() })), double = ghosts[3];
  const air = [[pack.geo.skate_far, [0, 0, 0]], [pack.geo.mast1, [0, 5.7, -0.6]], [sheet, [0, 0, 0]]].map(([g, at]) => {
    const m = own.keep(new THREE.InstancedMesh(g, ghostMat, 6)), L = new THREE.Matrix4().setPosition(...at); m.frustumCulled = false; m.renderOrder = 6.2; m.onBeforeRender = () => { const u = ghostMat.uniforms; u.uQ.value.copy(g.userData.q); u.uSailOf.value = g === sheet ? 1 : 0; u.uOne.value = -1; ghostMat.uniformsNeedUpdate = true; }; own.group.add(m);
    return { m, set() { let on = false; for (const H of ghosts) { if (H === double) continue; const yes = H.on && core.seen(H.p, 26, G.gun.glass()); on ||= yes; M1.multiplyMatrices(H.root, L); if (!yes) M1.makeScale(1e-3, 1e-3, 1e-3).setPosition(0, -9000, 0); m.setMatrixAt(H.i * 2, M1); m.setMatrixAt(H.i * 2 + 1, M1); uGhost.uAt.value[H.i].set(H.p.y, H.pop, 0, 0); } m.visible = on; m.instanceMatrix.needsUpdate = true; } };
  });
  // the double of the ark: hull, masts and sails, upright and upside down
  const ARKM = J.ark.masts, big = [[pack.geo.ark_far, 1, () => M1.identity()], [pack.geo.mast4, 4, (k) => { const [x, y, z, s] = ARKM[k]; return M1.makeScale(s, s, s).setPosition(x, y, z); }], [sheet, 4, (k) => { const [x, y, z, s] = ARKM[k]; return M1.makeScale(3 * s, 3.82 * s, 2.56 * s).setPosition(x, y + 9.6 * s - 30.5 * s, z); }]].map(([g, n, local]) => {
    const m = own.keep(new THREE.InstancedMesh(g, ghostMat, n * 2)), L = Array.from({ length: n }, (_, k) => local(k).clone()); m.frustumCulled = false; m.renderOrder = 6.1; m.onBeforeRender = () => { const u = ghostMat.uniforms; u.uQ.value.copy(g.userData.q); u.uSailOf.value = g === sheet ? 1 : 0; u.uOne.value = 3; ghostMat.uniformsNeedUpdate = true; }; own.group.add(m);
    return { set() { m.visible = double.on && core.seen(double.p, 95, G.gun.glass()); if (!m.visible) return; uGhost.uAt.value[3].set(double.p.y, double.pop, 0, 0); for (let k = 0; k < n; k++) { M1.multiplyMatrices(double.root, L[k]); m.setMatrixAt(k * 2, M1); m.setMatrixAt(k * 2 + 1, M1); } m.instanceMatrix.needsUpdate = true; } };
  });
  /** where the double of a ship stands: the same distance away, turned a little around the eye, and a hand's breadth over the ground */
  const beside = (p, off, out, lift = 7) => { const x = p.x - G.gun.EP.x, z = p.z - G.gun.EP.z, c = Math.cos(off), s = Math.sin(off); return out.set(G.gun.EP.x + x * c - z * s, SALT + lift, G.gun.EP.z + x * s + z * c); };

  // ---------------------------------------------------------------- what the ark carries. Its left side looks at the rifle
  const HALF = Q2.setFromAxisAngle(YUP, Math.PI).clone(), put = (m, x, y, z, q = HALF) => { m.userData.local.compose(V3.set(x, y, z), q, ONE); return m; };
  const braces = J.ark.braces.map(([x, y, z]) => ({ m: put(ark.add('brace', null, plain, { reach: 12 }), -x, y, z), at: [-x, y, z], eye: [-x - 1.7, y + 1.5, z], air: vec(), open: 0, w: 0, off: false }));
  const drill = put(ark.add('drill', null, plain, { reach: 16 }), ...J.ark.drill), windlass = put(ark.add('windlass', null, plain, { reach: 7 }), -J.ark.windlass[0], J.ark.windlass[1], J.ark.windlass[2]), LOCK = [-J.ark.lock[0], J.ark.lock[1] + 3.3, J.ark.lock[2]], lock = put(ark.add('lock', null, plain, { reach: 5 }), ...LOCK), anchor = put(ark.add('anchor', null, plain, { reach: 7 }), -J.ark.anchor[0], J.ark.anchor[1], J.ark.anchor[2]);
  const own_ = [drill, windlass, lock, anchor, ...braces.map((b) => b.m)];
  let spin = 0; const SPIN = 0.80;
  /** is a blade of the turning wheel in front of the lock, T seconds of the world from now? */
  const covered = (T) => { const third = TAU / 5, a = spin + SPIN * T, x = ((a % third) + third) % third; return Math.min(x, third - x) < 0.40; };

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o }), ahead = (A, v, T, out) => { if (A.way) A.way(A.s + A.v * T, W); else wayAt(A.s + A.v * T, A.q, A.ring, W); return out.set(...v).applyAxisAngle(YUP, W.yaw).add(V4.set(W.x, SALT, W.z)); };
  const tSkate = skates.map((A, k) => target({ kind: 'skate', A, r: 2.7, view: 16, rank: 1 + k * 0.1, rate: 1.1, worth: 90, slow: 1.3, follow: (T, out) => ahead(A, J.skate.lamp, T, out) }));
  const tGhost = skates.map((A, k) => ghosts[k]).map((H, k) => target({ kind: 'skate', H, ghost: true, r: 2.7, view: 16, rank: 1 + k * 0.1, follow: (T, out) => beside(ahead(H.A, [0, 0, 0], T, A1), H.off, out).setY(SALT + 7 + 4.6) }));
  const tMast = clippers.map((A, k) => target({ kind: 'mast', A, r: 2.5, view: 24, rank: 1 + k * 0.1, rate: 0.75, worth: 110, slow: 1.3, follow: (T, out) => ahead(A, J.clipper.step, T, out) }));
  const tHub = clippers.map((A, k) => target({ kind: 'rudder', A, r: 2.4, view: 24, rank: 1.05 + k * 0.1, rate: 0.9, worth: 130, slow: 1.3, follow: (T, out) => ahead(A, J.clipper.hub, T, out) }));
  const tBrace = braces.map((b, k) => target({ kind: 'claw', b, r: 2.3, view: 24, rank: 1 + k * 0.1, rate: 0.8, worth: 120, slow: 1.3, follow: (T, out) => ahead(ark, b.eye, T, out) }));
  const tAir = braces.map((b, k) => target({ kind: 'claw', b, H: double, ghost: true, r: 2.3, view: 24, rank: 1 + k * 0.1, follow: (T, out) => out.copy(b.air).addScaledVector(double.vel, T) }));
  const tLock = target({ kind: 'lock', r: 2.3, view: 20, rank: 0.5, ring: 0.75, slow: 1.6, worth: 200, rate: 0.6, guard: covered, follow: (T, out) => ahead(ark, [LOCK[0] - 1.2, LOCK[1], LOCK[2]], T, out) });
  // golden bells: on the hat of a mushroom, on a tower far behind, on the edge of the hole itself
  const bells = [[-491, 352.8, -505.5], [516, 308.6, -1002], [HOLE.x + 210, SALT + 3.9, HOLE.z - 40]].map((p, i) => G.bell(own, p, i));
  const flags = G.flags(own, [[-150, SALT, -430, 1.3], [165, SALT, -470, 1.3], [420, SALT, -640, 1.4], [-330, SALT, -640, 1.4], [120, SALT, -1060, 1.6], [650, SALT, -840, 1.6]]);
  const targets = [...tSkate, ...tGhost, ...tMast, ...tHub, ...tBrace, ...tAir, tLock, ...bells.map((b) => b.target)];
  const sails = [...tSkate, ...tGhost, ...tMast, ...tHub, ...tBrace, ...tAir, tLock];
  const st = { phase: '', t: 0, danger: 0, slow: 0, attract: 0, late: 0, end: -1, down: 0 };
  const sailing = (L) => L.reduce((n, A) => n + (A.on && A.state === 'sail' ? 1 : 0), 0), clear = () => !G.flight.fl.on && G.flight.fl.after < 0;

  function aimTargets() {
    const p = st.phase, set = (t, A, v) => { t.on = S.play && A.on && A.state === 'sail'; if (t.on) { A.at(v, t.pos); t.vel.copy(A.vel); } };
    tSkate.forEach((t) => set(t, t.A, J.skate.lamp));
    tGhost.forEach((t) => { t.on = S.play && t.H.on && t.H.pop <= 0; t.pos.copy(t.H.p).setY(t.H.p.y + 4.6); t.vel.copy(t.H.vel); });
    tAir.forEach((t) => { t.on = S.play && double.on && double.pop <= 0 && !t.b.off && ark.p.x < 800; t.b.air.set(...t.b.eye).applyMatrix4(double.root); t.pos.copy(t.b.air); t.vel.copy(double.vel); });
    tMast.forEach((t) => set(t, t.A, J.clipper.step)); tHub.forEach((t) => set(t, t.A, J.clipper.hub));
    tBrace.forEach((t) => { set(t, ark, t.b.eye); t.on &&= p === 'ark' && !t.b.off && ark.p.x < 800; });
    set(tLock, ark, [LOCK[0] - 1.2, LOCK[1], LOCK[2]]); tLock.on &&= p === 'ark' && braces.every((b) => b.off) && ark.p.x < 720;
    // behind a tower of salt nothing can be hit; looked up a few times a second, one after the other
    sails.forEach((t, k) => { const n = Math.floor(S.w * 7 + k * 0.38); if (t.on && (t.seen !== n || !t.was)) { t.seen = n; t.hidden = screened(t.pos.x, t.pos.y, t.pos.z, 1); } t.was = t.on; });
  }

  // ================================================================ hits
  const salt = (p, k, n = 10) => { for (let i = 0; i < n; i++) fx.blow(p.x + (R() - 0.5) * 6 * k, SALT + 1, p.z + (R() - 0.5) * 6 * k, (R() - 0.5) * 16 * k, 4 + R() * 9 * k, (R() - 0.5) * 16 * k, 2.4 * k, 6 * k, 2.6 + R() * 1.6, WHITE, { heat: -0.7, fall: 3, alpha: 0.85, drag: 0.9 }); for (let i = 0; i < n * 3; i++) fx.spark(p.x, SALT + 1, p.z, (R() - 0.5) * 26 * k, 5 + R() * 18 * k, (R() - 0.5) * 26 * k, 0.8 + R() * 1.2, 0.09 * k, 2); };
  const chips = (p, v, k = 1) => { fx.burst(p, v, { n: 50, speed: 26 * Math.sqrt(k), size: 0.09, fire: Math.round(4 * k), scale: 0.9 * k, dark: 0 }); fx.debris([0, 1, 2], 14, p, v, 18, 0.8 * k, 9); fx.flash(p.x, p.y, p.z, 50 * k, [9, 5, 1.8]); };
  for (const A of fleet.all) A.say = (what, M) => {
    const k = A.kind === 'ark' ? 2.6 : A.kind === 'clipper' ? 1.4 : 0.8;
    if (what === 'over') { play('chasm-deep', { volume: 0.7 }); G.bonus('extra', 1); fx.debris([2, 0], 10, A.p, A.vel, 14, 1.2, 9); }
    else if (what === 'mast') { salt(A.p, k * 0.8, 5); G.thud('chasm-mast', A.p, 0.5, 1.2); G.kick(A.kind === 'ark' ? 2.5 : 1, 0); }
    else { salt(A.p, k, 9); G.thud('chasm-crash', A.p, 0.6, 1); }
  };
  // How a ship of the plain ends (deaths.js). A skate: it skids away, stands on its nose, rolls over once, or loses its wheels, and they overtake it. A mast: over the bow, over the side, or all three one after the other.
  // The helm: its great wheel runs on alone. A claw of the ark: it opens, breaks off, or is thrown up
  const SKATE = { heart: ['skid', 'nose'], side: ['roll'], top: ['nose'], low: ['wheels'] }, MAST = { heart: ['bow', 'domino'], side: ['side'], top: ['domino'], low: ['bow'] }, HELM = { heart: ['runs', 'hops'], side: ['runs'], top: ['hops'], low: ['sparks'] }, CLAW = { heart: ['open', 'off'], side: ['off'], top: ['thrown'], low: ['open'] };
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    const p = t.pos.clone(), D = G.deaths, ahead = V3.copy(t.A?.vel || t.vel).setY(0).clone(), fore = ahead.clone().normalize(), right = vec(-fore.z, 0, fore.x);
    if (t.kind === 'skate') {
      const A = t.A, way = D.way('skate', SKATE, t), to = D.side(t); chips(p, A.vel, 1); fleet.breakRudder(A, to);
      if (way === 'nose') { A.nose = -0.95; A.brake = 30; A.tip = 0; A.wy *= 0.2; A.high = 5; D.after(1.15, () => { if (A.state === 'loose') { A.nose = 0.03; A.brake = 9; salt(A.p, 0.8, 7); G.thud('chasm-crash', A.p, 0.4, 1.3); } }); D.brass(p, ahead, 3); }
      else if (way === 'roll') { A.tip = to * 7; A.most = Math.PI; A.high = 6.5; A.rest = to * Math.PI; A.brake = 6; if (D.joke(0.3)) D.chute(p, vec(0, 12, 0)); }
      else if (way === 'wheels') { for (let i = 0; i < 4; i++) D.fling('wheel', V4.copy(p).addScaledVector(right, (i & 1 ? 1 : -1) * 4).setY(SALT + 2).clone(), ahead.clone().multiplyScalar(1.05 + 0.16 * i).addScaledVector(right, (i - 1.5) * 2.4).add(vec(0, 5 + R() * 5, 0)), { k: 1.5, bounce: 0.5, life: 14 }); A.brake = 13; A.tip = 0; D.trail(() => A.state === 'loose' && A.v > 2 ? V4.copy(A.p).setY(SALT + 0.8) : null, { how: 'sparks', sec: 2.4, k: 3, every: 0.02 }); } A.v *= 0.9; A.masts[0].down = true; A.masts[0].way = R() * TAU; A.masts[0].want = 0.4; ghosts[A.n].pop = 0.001; play('chasm-sail', { volume: 0.8, delay: G.later(p) * 0.5, pan: G.pan(p) }); G.thud('burst', p, 0.6, 1.2); return; }
    if (t.kind === 'mast') { chips(p, t.A.vel, 1.5); const way = D.way('mast', MAST, t); fleet.breakMast(t.A, 1, way, D.side(t)); if (way === 'domino') for (const k of [0.45, 0.9]) D.after(k, () => { play('cable', { volume: 0.5, rate: 0.9 + k * 0.3, pan: G.pan(p) }); }); play('chasm-mast', { volume: 1, delay: G.later(p) * 0.5, pan: G.pan(p) }); return; }
    if (t.kind === 'rudder') {
      // nobody steers: towards the next ship if one is near, else into the hole
      const A = t.A, right = V3.set(Math.cos(A.yaw), 0, -Math.sin(A.yaw)); let way = 1, near = 230; if (!A.ring || A.s < S_NEAR - 260) way = right.dot(V4.set(HOLE.x - A.p.x, 0, HOLE.z - A.p.z)) > 0 ? 1 : -1;
      for (const B of clippers) if (B !== A && B.on && B.state === 'sail') { const d = V4.copy(B.p).sub(A.p), l = d.length(); if (l < near) { near = l; way = right.dot(d) > 0 ? 1 : -1; } }
      const how = D.way('helm', HELM, t);
      D.fling('wheel', p, ahead.clone().multiplyScalar(1.15).addScaledVector(right, -way * (how === 'hops' ? 3 : 7)).add(vec(0, how === 'hops' ? 21 : 8, 0)), { k: 4.2, heavy: 1.4, bounce: how === 'hops' ? 0.62 : 0.35, life: 18 });
      if (how === 'sparks') D.trail(() => A.state === 'loose' && A.v > 3 ? A.at([0, 0.8, A.K.half * 0.85], V4) : null, { how: 'sparks', sec: 4, k: 5, every: 0.016 });
      chips(p, A.vel, 1.3); fleet.breakRudder(A, way); play('chasm-skid', { volume: 0.7, rate: 1.25, delay: G.later(p) * 0.5, pan: G.pan(p) }); return;
    }
    if (t.kind === 'claw') { t.b.off = true; t.b.w = 1.6; const way = D.way('claw', CLAW, t); if (way !== 'open') { const out = (t.b.at[0] > 0 ? 1 : -1) * (t.b === braces[0] ? 1 : 1); D.part(t.b.m, { c: [-4, 5, 0], v: ahead.clone().addScaledVector(vec(dir.x, 0, dir.z), -7).add(vec(0, way === 'thrown' ? 27 : 7, 0)), w: vec(dir.x * 2 * out, 1.2, dir.z * 2), r: 3, heavy: 1.8, trail: 'thin', life: 14 }); } if (braces.every((b) => b.off) && !double.pop) double.pop = 0.001; chips(p, ark.vel, 1.6); ark.wr += t.b === braces[0] ? 0.05 : -0.05; play('groan', { volume: 0.8, rate: 0.9 }); play('cable', { volume: 0.7 }); return; }
    startEnd();
  }
  /** a bullet flies through a picture made of air: it ripples and is gone for a while */
  function ghosted(t) { t.H.pop = 0.001; play('chasm-air', { volume: 0.5, rate: 2.2 }); G.hint('mirage'); }

  // ================================================================ machines in motion
  function carry(w) {
    spin += SPIN * w * (st.end >= 0 ? clamp(1 - st.end, 0, 1) : 1);
    for (const b of braces) { if (b.off) { b.w = Math.max(b.w - 2.2 * w, -0.4); b.open = clamp(b.open + b.w * w, 0, 1.15); } b.m.userData.local.compose(V3.set(...b.at), Q1.copy(HALF).multiply(Q2.setFromAxisAngle(V4.set(0, 0, 1), -b.open)), ONE); }
    windlass.userData.local.compose(V3.set(-J.ark.windlass[0], J.ark.windlass[1], J.ark.windlass[2]), Q1.setFromAxisAngle(V4.set(1, 0, 0), -spin), ONE);
    if (!loose.on) drill.userData.local.compose(V3.set(...J.ark.drill), Q1.setFromAxisAngle(V4.set(1, 0, 0), 0.3 + Math.sin(ark.t * 1.3) * 0.012 * (braces.filter((b) => b.off).length * 3 + 1)), ONE);
  }
  /** nothing stops the ark: what lies in its way it pushes aside */
  function plough(w) {
    if (!ark.on || ark.state !== 'sail') return;
    for (const B of [...clippers, ...skates]) {
      if (B.shove) { B.p.x += B.sx * B.shove * w; B.p.z += B.sz * B.shove * w; B.shove = B.shove > 0.3 ? B.shove * Math.exp(-1.1 * w) : 0; }
      if (!B.on || B.state !== 'loose') continue;
      const dx = B.p.x - ark.p.x, dz = B.p.z - ark.p.z, c = Math.cos(ark.yaw), s = Math.sin(ark.yaw), side = dx * c - dz * s, along = dx * s + dz * c, room = 21 + B.K.half * 0.55;
      if (Math.abs(along) > 66 + B.K.half * 0.5 || Math.abs(side) > room) continue;
      const to = Math.sign(side) || 1; B.sx = to * c; B.sz = -to * s;
      if (!B.hitBy) { B.hitBy = true; B.wy += to * (along > 0 ? 0.5 : -0.5); B.tip = to * 0.5; B.most = 1.25; B.cut = true; B.masts.forEach((M) => { if (!M.down) Object.assign(M, { down: true, way: Math.atan2(-B.sx, B.sz) - B.yaw, want: 0.4, tear: 0.5 }); }); V3.copy(B.p).setY(SALT + 6); chips(V3.clone(), ark.vel, 2); salt(V3, 1.6, 12); G.thud('chasm-crash', V3, 0.9, 0.85); }
      B.shove = Math.max(B.shove || 0, (room - Math.abs(side)) * 2.6 + 3);
    }
  }
  function move(w) {
    carry(w); fleet.step(w);
    for (const m of own_) if (m !== drill || !loose.on) { m.matrix.multiplyMatrices(ark.root, m.userData.local); m.matrixWorld.copy(m.matrix); m.userData.pos.setFromMatrixPosition(m.matrix); }
    plough(w);
    fleet.meet((a, b) => { if (a === ark || b === ark) return; fleet.wreck(a, 1); fleet.wreck(b, -1); V3.copy(a.p).lerp(b.p, 0.5).setY(SALT + 8); chips(V3.clone(), a.vel, 3.4); salt(V3, 2, 16); G.thud('chasm-crash', V3, 1, 0.9); G.bonus('chain', 1); });
    for (const H of ghosts) { const A = H.A; H.on = H === double ? st.phase === 'ark' && st.end < 0 && (braces.some((b) => !b.off) || H.pop > 0) && !H.gone : A.on && A.state === 'sail' || H.pop > 0 && H.pop < 1; if (!H.on) continue; was.copy(H.p); beside(A.p, H.off + Math.sin(st.t * 0.21 + H.i) * 0.006, H.p, H.lift); if (w > 0) H.vel.copy(H.p).sub(was).multiplyScalar(1 / w); H.root.compose(H.p, Q1.setFromAxisAngle(YUP, A.yaw - H.off), ONE); if (H.pop > 0) { H.pop += w * 1.1; if (H.pop >= 1 && A.on && A.state === 'sail') { if (H === double && braces.every((b) => b.off)) H.gone = true; H.pop = 0; if (H !== double) H.off = -H.off; } } }
    for (const b of bells) b.step(w); flags.step(w, S.wind);
  }
  const was = vec();

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; };
  function race() { const from = flip ? [520, 610, 690] : [1050, 1205, 1330]; clippers.forEach((A, i) => A.reset({ s: S_NEAR - from[i], q: [2, 30, 12][i], ring: true, v: 24 })); }
  const haze = () => skates.forEach((A, i) => A.reset({ s: i * 90, v: 27 }));
  const comes = (from = 800) => ark.reset({ s: S_NEAR - from, q: 16, v: 17, want: 17 });
  function story(dt) {
    st.t += dt; st.slow = damp(st.slow, st.phase === 'ark' && braces.every((b) => b.off) && st.end < 0 ? 1 : 0, 3, dt);
    if (!S.play) return; const flow = dt * S.flow, first = flip ? clippers : skates, second = flip ? skates : clippers;
    if (st.phase === 'haze') {
      if (st.t > 1.2) G.hint('lead'); if (sailing(skates) < 3) G.hintDone('lead'); st.danger = st.t < 90 ? 0.3 * st.t / 90 : clamp(0.3 + 0.7 * (st.t - 90) / 70, 0, 1); if (st.danger >= 1) return lose();
      if (!sailing(first) && clear() && (st.late += dt) > 1.0) { st.late = 0; go('race'); G.checkpoint(1); flip ? haze() : race(); play('horn', { volume: 0.4, rate: 1.1 }); }
    } else if (st.phase === 'race') {
      st.down += flow; st.danger = clamp(st.down / RACE, 0, 1); if (sailing(second) < 3) G.hintDone('lead');
      if (st.danger >= 1) return lose();
      if (!sailing(second) && clear() && (st.late += dt) > 1.6) { st.late = 0; go('ark'); G.checkpoint(2); comes(); play('horn', { volume: 0.8, rate: 0.55 }); G.hint('claws'); }
    } else if (st.phase === 'ark') {
      ark.want = ark.p.x > 470 ? 17 : 10.5; st.danger = clamp(0.35 + 0.65 * (500 - ark.p.x) / 1000, 0, 1); if (braces.every((b) => b.off)) { if (!st.heart) { st.heart = true; G.loop('heart', 0.8); } }
      if (ark.p.x < -500) return lose();
    }
  }
  function lose() { go('lost'); G.stopLoop('heart', 1); play('horn', { volume: 0.7, rate: 0.6 }); ark.want = 22; G.fail('escaped'); }

  // ================================================================ the end of the ark: its anchor bites, the ship swings around it, lies down, and lets go of what it carried
  const wk = { real: 0, t: 0, cut: -1, c: vec(), a: 0, said: 0 }, loose = { on: false, p: vec(), v: vec(), roll: 0, lean: 0, yaw: 0, st: 'fly', t: 0, w: 0, edge: vec(), from: vec(), len: 1, s: 0, sp: 0 }, look = vec(), DR = 12.6;
  const once = (n, f) => { if (wk.said === n) { wk.said++; f(); } };
  function startEnd() {
    S.cam = 'film'; S.play = false; G.finish(); go('fall'); G.stopLoop('heart', 0.3); G.stopLoop('chasm-roll', 0.6);
    // the plain looks the same everywhere: during the cut the ship may stand where the end has room
    ark.s = S_NEAR - 330; ark.v = 17; fleet.pose(ark, 0); ark.state = 'end'; st.end = 0;
    Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0 }); ark.at([-26, 0, -78], wk.c).setY(SALT); wk.a = Math.atan2(ark.p.z - wk.c.z, ark.p.x - wk.c.x); wk.r = Math.hypot(ark.p.x - wk.c.x, ark.p.z - wk.c.z); wk.yaw = ark.yaw;
    ark.at([-15, 0, -58], V3); chips(V3.setY(SALT + 20).clone(), ark.vel, 2.6); play('chasm-chain', { volume: 1 });
  }
  const rate = (r) => r < 1.2 ? 0.42 : r < 1.8 ? lerp(0.42, 1, (r - 1.2) / 0.6) : 1;
  /** the world goes on during a cut; what lies between two pictures is not told */
  const leap = (stop, most = 6) => { for (let i = 0; i < most * 30 && !stop(); i++) endStep(1 / 30); };
  function endStep(w) {
    const t = wk.t += w, A = ark, bite = sstep(0.7, 1.5, t); st.end = t;
    // it swings around the point where the anchor holds; the stern is quicker than the bow
    const om = 0.205 * bite * (1 - sstep(6.2, 8.6, t)); wk.a -= om * w; A.t += w; was.copy(A.p);
    if (t < 1.1) { A.p.x -= Math.sin(A.yaw) * 17 * w; A.p.z -= Math.cos(A.yaw) * 17 * w; wk.a = Math.atan2(A.p.z - wk.c.z, A.p.x - wk.c.x); wk.r = Math.hypot(A.p.x - wk.c.x, A.p.z - wk.c.z); wk.y0 = A.yaw + wk.a; }
    else { A.p.x = wk.c.x + Math.cos(wk.a) * wk.r; A.p.z = wk.c.z + Math.sin(wk.a) * wk.r; A.yaw = wk.y0 - wk.a - 0.30 * sstep(1.1, 4.5, t); }
    const lie = sstep(4.4, 6.4, t); A.roll = -0.10 * bite * Math.sin(Math.min(t, 3) * 1.2) - 0.30 * sstep(1.6, 4.4, t) - 0.80 * lie * lie + 0.05 * Math.exp(-Math.max(t - 6.4, 0) * 2.5) * Math.sin(Math.max(t - 6.4, 0) * 7); A.pitch = -0.045 * bite * (1 - lie); A.vel.copy(A.p).sub(was).multiplyScalar(1 / Math.max(w, 1e-5));
    A.quat.setFromEuler(E3.set(A.pitch, A.yaw, A.roll, 'YXZ')); A.root.compose(V3.set(0, Math.sin(Math.abs(A.roll)) * 15, 0).add(A.p), A.quat, ONE); A.heat = Math.max(0.1, 1 - t * 0.4);
    fleet.hang(A, w);
    [1.6, 2.5, 3.3, 4.2].forEach((at, i) => { const M = A.masts[i]; if (t > at && !M.down) { M.down = true; M.way = Math.PI * 0.5 + 0.35 * (i % 2 ? 1 : -1) + Math.PI; M.want = 0.3; M.tear = 0.5; M.most = 1.35; A.cut = true; play('chasm-mast', { volume: 0.7, rate: 0.8 + i * 0.07 }); } });
    // salt goes up in sheets where the wheels are dragged sideways
    if (t > 0.9 && t < 8.4 && (wk.dust = (wk.dust || 0) - w) < 0) { wk.dust = core.view.tall ? 0.070 : 0.040; const thin = core.view.tall ? 0.42 : 0.55, k = clamp(Math.hypot(A.vel.x, A.vel.z) / 17, 0.2, 1.4); for (let i = 0; i < 2; i++) { A.at([17, 0, -50 + R() * 105], V4); fx.blow(V4.x, SALT + 1, V4.z, A.vel.x * 0.75 + (R() - 0.5) * 9, (5 + R() * 13) * k, A.vel.z * 0.75 + (R() - 0.5) * 9, 3 + R() * 2, 8, 1.9 + R() * 1.3, WHITE, { heat: -0.7, fall: 5, alpha: thin, drag: 0.8 }); } for (let i = 0; i < 6; i++) fx.spark(V4.x, SALT + 1, V4.z, A.vel.x * (0.8 + R() * 0.6), 6 + R() * 18, A.vel.z * (0.8 + R() * 0.6), 0.9 + R(), 0.22, 2); }
    if (t > 0.95) once(0, () => { G.kick(9, 6); salt(wk.c, core.view.tall ? 1.5 : 2.2, core.view.tall ? 7 : 12); play('chasm-skid', { volume: 1 }); }); if (t > 6.2) once(1, () => { G.kick(10, -5); salt(A.at([18, 0, 0], V4), 3.2, 16); play('chasm-crash', { volume: 1, rate: 0.7 }); });
    if (t > 3.2 && !loose.on) letGo(); if (loose.on) coin(w);
  }
  /** the head of the drill: flies, lands on its rim, rolls to the hole like a coin and goes over */
  function letGo() {
    loose.on = true; loose.st = 'fly'; loose.t = 0; loose.p.setFromMatrixPosition(drill.matrix); loose.v.copy(loose.p).sub(wk.c).setY(0).normalize().multiplyScalar(13).addScaledVector(ark.vel, 0.75).setY(9); play('groan', { volume: 1, rate: 0.7 });
    // it comes down on the side of the hole; from there a bend leads to the nearest place of the edge
    const a = Math.atan2(loose.p.z - HOLE.z, loose.p.x - HOLE.x) - 0.40, r = holeR((a + TAU) % TAU, SALT) - 0.5; loose.edge.set(HOLE.x + Math.cos(a) * r, SALT + DR, HOLE.z + Math.sin(a) * r);
  }
  const bend = (u, out) => { const a = loose.from, b = loose.mid, c = loose.edge, k = 1 - u; return out.set(k * k * a.x + 2 * k * u * b.x + u * u * c.x, SALT + DR, k * k * a.z + 2 * k * u * b.z + u * u * c.z); };
  function coin(w) {
    const L = loose; L.t += w;
    if (L.st === 'fly') {
      L.v.y -= 9.81 * w; L.p.addScaledVector(L.v, w); L.roll += w * 1.2; L.lean = damp(L.lean, 0, 2, w); L.yaw = Math.atan2(-L.v.x, -L.v.z);
      if (L.p.y < SALT + DR) { L.p.y = SALT + DR; if (L.v.y < -5) { salt(L.p, 3, 16); G.kick(6, 2); play('crash', { volume: 1, rate: 0.7 }); L.v.y *= -0.22; } else { L.st = 'roll'; L.from.copy(L.p); L.sp = Math.max(17, Math.hypot(L.v.x, L.v.z)); L.mid = L.p.clone().addScaledVector(V3.copy(L.v).setY(0).normalize(), 62); L.len = L.from.distanceTo(L.mid) * 0.55 + L.mid.distanceTo(L.edge) * 0.8; L.s = 0; L.t = 0; play('chasm-coin', { volume: 1 }); } }
    } else if (L.st === 'roll') {
      // slower and slower, and it just makes it
      const left = 1 - L.s; L.sp = Math.max(L.sp - 1.7 * w, 4.4 + 14 * left); L.s = Math.min(1, L.s + L.sp * w / L.len); bend(Math.min(1, L.s + 0.02), A1); bend(L.s, L.p); if (L.s < 0.98) L.yaw = Math.atan2(-(A1.x - L.p.x), -(A1.z - L.p.z)); L.roll += L.sp * w / DR; L.lean = 0.10 * Math.sin(L.t * 1.6) + 0.16 * Math.sin(L.s * 3.1);
      if ((L.d = (L.d || 0) - w) < 0) { L.d = 0.05; fx.blow(L.p.x, SALT + 1, L.p.z, (R() - 0.5) * 7, 3 + R() * 5, (R() - 0.5) * 7, 2.2, 6, 2.4, WHITE, { heat: -0.7, fall: 2, alpha: 0.75 }); for (let i = 0; i < 4; i++) fx.spark(L.p.x, SALT + 0.8, L.p.z, (R() - 0.5) * 14, 4 + R() * 9, (R() - 0.5) * 14, 0.8 + R() * 0.8, 0.14, 2); }
      if (L.s >= 1) { L.st = 'tip'; L.t = 0; L.w = 0; }
    } else if (L.st === 'tip') {
      // it stands on the edge and thinks about it
      const k = L.t; L.roll += w * 0.12 * Math.cos(k * 3.2); L.lean = 0.10 * Math.sin(k * 3.0) * Math.exp(-k * 0.3); const f = Math.max(0, k - 0.9); L.p.addScaledVector(V3.set(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)), f * 2.4 * w); L.p.y -= f * f * 5 * w; if (k > 1.7) { L.st = 'gone'; L.v.set(-Math.sin(L.yaw) * 5, -5, -Math.cos(L.yaw) * 5); fx.debris([3, 4], 12, V3.copy(L.p).setY(SALT), L.v, 8, 0.9, 8); }
    } else { L.v.y -= 9.81 * w; L.v.x += (HOLE.x - L.p.x) * 0.06 * w; L.v.z += (HOLE.z - L.p.z) * 0.06 * w; L.p.addScaledVector(L.v, w); L.roll += 0.7 * w; L.lean += 0.32 * w; }
    // its axis lies across its way
    Q1.setFromEuler(E3.set(0, L.yaw, L.lean, 'YXZ')).multiply(Q2.setFromAxisAngle(V3.set(1, 0, 0), -L.roll)); metals.put(drill, L.p, Q1); drill.userData.pos.copy(L.p);
  }

  function film(dt) {
    const r = wk.real += dt, w = dt * rate(r); endStep(w);
    if (!wk.leap && r > 2.2) { wk.leap = 1; leap(() => wk.t > 2.8); } if (wk.leap === 1 && loose.st === 'roll' && loose.s > 0.26) { wk.leap = 2; leap(() => loose.s > 0.90 || loose.st !== 'roll'); }
    const tall = core.view.tall, L = loose, back = V4; let fov = 50, cut = 0;
    if (r < 2.2) { cut = 1; cam.position.set(wk.c.x + 26, SALT + 3.4, wk.c.z + 34); look.set(wk.c.x + 8, SALT + 15 - r * 2, wk.c.z - 8); ark.at([-10, 14, -52], A1); look.lerp(A1, 0.55); fov = tall ? 66 : 54; }
    else if (wk.t < 5.2 || L.st === 'fly' || L.st === 'roll' && L.s < 0.03) { cut = 2; const k = wk.t; cam.position.set(ark.p.x + 30 - k * 5, SALT + 62 + k * 3, ark.p.z + 172 - k * 6); V3.copy(ark.p).setY(SALT + 24); if (L.on) V3.lerp(L.p, sstep(3.6, 6.5, k) * 0.75); look.lerp(V3, wk.cut === 2 ? 1 - Math.exp(-dt * 5) : 1); fov = tall ? 62 : 46; }
    else if (L.st === 'roll' && L.s < 0.66) { cut = 3; back.set(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)); A1.copy(L.p).addScaledVector(back, tall ? 60 : 44).add(V3.set(-back.z * -15, 0, back.x * -15)); A1.y = SALT + 5.5; wk.eye ||= A1.clone(); wk.eye.lerp(A1, 1 - Math.exp(-dt * 2.6)); cam.position.copy(wk.eye); look.lerp(L.p, 1 - Math.exp(-dt * 6)); fov = tall ? 60 : 46; }
    else if (L.st !== 'gone' || L.p.y > SALT - 6) { cut = 4; const a = Math.atan2(L.edge.z - HOLE.z, L.edge.x - HOLE.x); cam.position.set(HOLE.x + Math.cos(a - 0.20) * 176, SALT + 6 + (wk.near = damp(wk.near ?? 0, 1, 0.3, dt)) * 4, HOLE.z + Math.sin(a - 0.20) * 176); look.lerp(V3.copy(L.p).setY(L.p.y - 2), 1 - Math.exp(-dt * 5)); fov = tall ? 62 : 50; }
    else { cut = 4; once(2, () => play('chasm-deep', { volume: 1 })); S.cam = 'quiet'; qt.t = 0; go('quiet'); }
    if (cut !== wk.cut) { wk.cut = cut; if (cut === 3) { wk.eye = null; look.copy(L.p); } if (cut === 4) look.copy(L.p); }
    cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = fov;
    if (!G.reduced && wk.t > 0.9 && wk.t < 7 && cut < 4) { const k = 0.0045 * (1 - sstep(5.5, 7, wk.t)); cam.rotation.x += Math.sin(r * 61) * k; cam.rotation.y += Math.sin(r * 73 + 1) * k; }
  }
  const qt = { t: 0, m: 0 };
  function quiet(dt) {
    // the ark lies on its side before the hole that has swallowed its drill; smoke comes out of it, and the wind draws salt over the plain
    const t = qt.t += dt, tall = core.view.tall, e = sstep(0, 16, t), b = Math.sin(t * 0.12) * 2 * sstep(6, 16, t); endStep(dt);
    if ((qt.m -= dt) < 0) {
      qt.m = 0.16; ark.at([-6 + R() * 8, 16, -50 + R() * 16], V3); fx.blow(V3.x, V3.y, V3.z, 2 + S.wind * 0.5, 5 + R() * 3, (R() - 0.5) * 2, 2.2, 5, 5.5, [0.10, 0.09, 0.09], { heat: 0.25 * Math.exp(-t * 0.2), rise: 4, drag: 0.6, alpha: 0.62 });
      if (R() < 0.4) fx.blow(ark.p.x - 90 + R() * 60, SALT + 1.5, ark.p.z + 40 + R() * 90, 14, 0.6, 2, 3, 4, 5, WHITE, { heat: -0.7, drag: 0.05, alpha: 0.22 });
    }
    if (tall) { cam.position.set(ark.p.x + 46 - 5 * e + b, SALT + 52 + 6 * e, ark.p.z + 196 + 8 * e); look.set(ark.p.x - 6, SALT + 12, ark.p.z - 20); cam.fov = 58; }
    else { cam.position.set(ark.p.x + 34 - 7 * e + b, SALT + 40 + 6 * e, ark.p.z + 144 + 6 * e); look.set(ark.p.x - 8, SALT + 14, ark.p.z - 22); cam.fov = 46; }
    cam.up.set(0, 1, 0); cam.lookAt(look); if (t > 1.1) G.end();
  }
  function attract(dt) {
    st.attract += dt; const t = st.attract, tall = core.view.tall;
    // three ships and the ark, evenly around the hole: one of them always runs past in front
    if (!clippers.some((A) => A.on)) [...clippers, ark].forEach((A, i) => A.reset({ s: S_NEAR - 80 + i * 468, q: [0, 22, 6, 10][i], ring: true, v: 24, want: 24 }));
    const b = t * 0.016, sway = Math.sin(t * 0.06);
    // over the near edge of the hole; ship after ship runs past between the eye and the dark
    cam.position.set(HOLE.x + 150 + sway * 60, SALT + (tall ? 64 : 50) + Math.sin(t * 0.05) * 9, HOLE.z + 470 + Math.cos(b) * 26); look.set(HOLE.x - 40 + sway * 40, SALT + (tall ? -22 : 2), HOLE.z + 60); cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = tall ? 58 : 44; G.aside(0.36);
  }

  const LONG = {
    film: true, slow: 0.02, arc: 7, side: 1.2, rate: 0.75, follow: true, aim: (out) => ark.at([LOCK[0] - 1.2, LOCK[1], LOCK[2]], out),
    keys: (D) => [[0, 60], [0.8, 66], [1.3, 110], [1.9, D * 0.34], [2.5, D * 0.52], [3.0, D * 0.58], [3.6, D - 90], [4.3, D - 26], [5.2, D - 8], [5.8, D]], cams: [[0, -2.3, 0.4, 1.7, 42], [0.8, -2.5, 0.6, 0.4, 44], [1.4, -1.0, 0.62, -4.6, 64], [2.5, 0.8, 0.4, -4.8, 60], [3.1, 1.2, 0.55, -4.8, 56], [3.8, -0.9, 0.7, -4.8, 66], [4.6, -1.1, 0.4, -5.2, 50], [5.8, 0.4, 0.5, -6.4, 48]]
  };
  return {
    id: 'c9', own, targets, st, fleet, skates, clippers, ark, ghosts, loose, light: 'glare', help: 1.12, windMarks: 1, pause: 0.7, bells, ghosted, get cut() { return { n: wk.cut, seconds: wk.real }; }, get danger() { return st.danger; }, get stage() { return st.phase; },
    count(s) { const p = st.phase, L = p === 'haze' ? (flip ? clippers : skates) : flip ? skates : clippers; if (p === 'haze' || p === 'race') { s.targets = 3; s.targetsLeft = sailing(L); } else { s.targets = 3; s.targetsLeft = st.end >= 0 ? 0 : 1 + braces.filter((b) => !b.off).length; } },
    wind: (w) => 3.3 + Math.sin(w * 0.17 + 0.5) * 1.5 + Math.sin(w * 0.46) * 0.4, slowmo: () => lerp(1, 0.42, st.slow), pulse: (t) => st.phase === 'ark' && st.heart ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, story, aimTargets, move: (w) => { if (S.cam !== 'film' && S.cam !== 'quiet') move(w); else { for (const b of bells) b.step(w); flags.step(w, S.wind); for (const m of own_) if (m !== drill || !loose.on) { m.matrix.multiplyMatrices(ark.root, m.userData.local); m.matrixWorld.copy(m.matrix); m.userData.pos.setFromMatrixPosition(m.matrix); } } },
    pick: () => { const f = S.focus; return f?.ghost ? [...tSkate, ...tBrace].find((t) => t.on && !t.hidden) || f : f; },
    ride: (t) => t.ghost ? null : t.kind === 'lock' ? LONG : t.kind === 'skate' && sailing(skates) === 1 || (t.kind === 'mast' || t.kind === 'rudder') && sailing(clippers) === 1 ? SHORT : null, ready: (t) => !t.ghost && (t.kind === 'skate' ? true : t.kind === 'mast' || t.kind === 'rudder' ? t.dist < 1180 : true),
    begin(n) {
      Object.assign(st, { phase: ['haze', 'race', 'ark'][n], t: 0, danger: 0, slow: 0, late: 0, end: -1, down: 0, heart: false }); loose.on = false; Object.assign(wk, { real: 0, t: 0, cut: -1, near: undefined, eye: null, leap: 0 }); fleet.reset(); for (const b of braces) Object.assign(b, { off: false, open: 0, w: 0 }); for (const H of ghosts) Object.assign(H, { on: false, pop: 0, gone: false }); spin = 0; ark.state = 'sail';
      if (n === 0) flip ? race() : haze(); if (n === 1) flip ? haze() : race(); if (n === 2) comes(640); for (const b of bells) b.reset(n > 0); move(0); aimTargets();
    },
    remember() {},
    frame() { const t = S.focus, home = -10.5 * RAD; if (st.phase === 'ark') return { y: G.gun.yawOf(ark.p) * 0.85, p: -13 * RAD }; if (t?.on) return { y: t.ay * 0.8, p: lerp(home, t.ap - 2 * RAD, 0.5) }; return { y: 0.15, p: home }; },
    film, quiet, attract, opening: { hero(t, P, K) { const A = (flip ? clippers : skates).find((q) => q.on) || skates[0]; K.copy(A.p); const k = flip ? 1 : 0.42; P.set(K.x - 40 * k + t * 5 * k, SALT + 6 * k + 1 + t * 2, K.z + 62 * k - t * 3 * k); K.y += flip ? 20 : 8; return core.view.tall ? 64 : 50; } },
    lamps(glow) {
      const tw = 0.8 + 0.2 * Math.sin(S.w * 6), f = S.focus;
      for (const A of skates) if (A.on && A.state === 'sail') glow(A.at(J.skate.lamp, V3), 2.6, 2.5 * tw, 0.9 * tw, 0.12, 3); for (const H of ghosts) if (H.on && H !== double) glow(V3.copy(H.p).setY(H.p.y + 4.6), 2.6, 1.9 * tw * (1 - H.pop), 0.7 * tw * (1 - H.pop), 0.10, 3);
      for (const A of clippers) if (A.on && A.state === 'sail') { glow(A.at(J.clipper.step, V3), 2.6, 1.9 * tw, 0.6 * tw, 0.08, 3); glow(A.at(J.clipper.hub, V3), 2.6, 2.3 * tw, 0.7 * tw, 0.09, 3); }
      if (double.on) for (const b of braces) if (!b.off) glow(V3.copy(b.air), 3, 1.9 * tw * (1 - double.pop), 0.6 * tw * (1 - double.pop), 0.08, 4);
      if (ark.on && st.end < 0) { for (const b of braces) if (!b.off) glow(ark.at(b.eye, V3), 3, 2.4 * tw, 0.75 * tw, 0.1, 4); if (braces.every((b) => b.off)) { const b = (covered(0) ? 0.25 : 1) * (1.2 + 1.2 * G.beat(S.t)); glow(ark.at([LOCK[0] - 1.4, LOCK[1], LOCK[2]], V3), 5, 2.4 * b, 0.6 * b, 0.08, 6); } }
    },
    look(visible) { fleet.look(visible); for (const m of own_) visible(m, ark.on && (m !== drill || !loose.on || loose.p.y > HOLE.floor + 80), m.userData.reach, 0.16); for (const a of [...air, ...big]) a.set(); },
    shadowAt(out) {
      if (st.end >= 0) { out.copy(loose.on && loose.st !== 'fly' && loose.st !== 'gone' ? loose.p : ark.p).setY(SALT + 20); return loose.on && loose.s > 0.5 ? 70 : 165; }
      if (S.focus?.on && (S.sc > 0.5 || S.cam === 'flight')) { out.copy(S.focus.pos).setY(SALT + 15); return S.focus.kind === 'skate' ? 46 : S.focus.kind === 'claw' || S.focus.kind === 'lock' ? 130 : 95; }
      // all ships that sail, in one map
      const L = fleet.all.filter((A) => A.on && A.p.y > SALT - 40); if (!L.length) { out.set(120, SALT, -640); return 200; } out.set(0, SALT + 10, 0); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const A of L) { x0 = Math.min(x0, A.p.x); x1 = Math.max(x1, A.p.x); z0 = Math.min(z0, A.p.z); z1 = Math.max(z1, A.p.z); } out.x = (x0 + x1) / 2; out.z = (z0 + z1) / 2; return clamp(Math.hypot(x1 - x0, z1 - z0) / 2 + 80, 90, 620);
    },
    sounds() { const near = fleet.all.reduce((k, A) => A.on && A.state === 'sail' ? Math.max(k, clamp(420 / A.p.distanceTo(cam.position), 0, 1) * (A.kind === 'ark' ? 1.3 : A.kind === 'clipper' ? 1 : 0.5)) : k, 0), A = fleet.all.find((a) => a.on); return { ...place.sounds(), 'chasm-roll': [st.end >= 0 ? 0 : 0.55 * near * (S.sc > 0.5 ? 1.2 : 1), 1, A ? G.pan(A.p) : 0] }; },
    dispose() { fx.lane.deep = fx.lane.wide = undefined; G.stopLoop('chasm-roll', 0.4); own.dispose(); },
  };
}
