// c12, the fortress: the biggest thing in the game, and its end. It is called the Crown: a white town on three turning rings, with a spike below that points down like the needles point up.
// fires: six bowls of fire carry the outer ring; each one that goes out makes the whole thing stagger like a top. deep: it dives into the clouds; one hunts a glow, and chimneys that break through the surface.
// Then everything is over: silence, birds, the sun. And it rises before the sun and makes it night. rings: stop them. sun: they swing now, and when their gates stand open one behind the other the sun shines through its heart, right into the rifle.
// File: needles/crown.bin (dev/canyon-sniper/needles/make_crown.py). Tools shared with c11: needles-kit.js.
import * as THREE from 'three';
import { RAD, TAU, clamp, damp, lerp, rng, sstep } from './core.js';
import { SEA } from './needles-sea.js';
import { CLOUD, SOOT, createNeedlesKit } from './needles-kit.js';

const FAR = [-20, 514, -830], NEAR = 684;          // where it hovers at first; how far from the rifle it comes up again, exactly before the sun
const FIRES = { n: 6, need: 5, w: 0.135, time: 72 }, HUNT = { need: 4, up: 4.6, gap: 2.4, misses: 3 }, LAST = { time: 90, w: [0.235, -0.27, 0.31], roll: [0, 62 * RAD, -62 * RAD], period: 6.4, swing: 0.36, shift: [0, 0.05, -0.05] };
const WIDE = {
  vary: true,
  keys: (D) => [[0, 40], [0.22, 56], [0.9, D * 0.76], [1.3, D * 0.92], [1.9, D]], slow: 0.12, arc: 1.6, side: 0, after: 1.5, rate: 1.0,
  cams: [[0, 1.5, 0.5, -3.6, 54], [0.8, -0.9, 0.7, -4.6, 70], [1.3, -3.4, 2.2, -15, 58], [1.9, -12, 8, -52, 48]]
};
// a brake sits inside the rings: the camera stops before them, or it would stand in the iron, and watches the bullet fly in
const BRAKE = {
  ...WIDE, vary: false, keys: (D) => [[0, 40], [0.22, 56], [0.8, D - 300], [1.3, D - 90], [1.9, D]],
  cams: [[0, 1.5, 0.5, -3.6, 54], [0.8, -0.9, 0.7, -4.6, 70], [1.3, -13, 9, -211, 62], [1.9, -18, 14, -298, 56]]
};

export function createCrown(G, { crown }) {
  const { S, fx, metals, core, play, R, cam } = G, own = core.scope(), place = G.place, { sea, needles } = place, kit = createNeedlesKit(G, own), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), EP = G.gun.EP, J = crown.js, RAD_ = J.rings;
  own.pack(crown);
  const flip = !!G.level.flip, paint = kit.paint({ CUT: 1 }), hull = kit.paint({ PLATES: 1 }), chimney = kit.paint({ PLATES: 1, CUT: 1 }), V3 = vec(), V4 = vec(), A1 = vec(), B1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), YAX = vec(0, 1, 0), ZAX = vec(0, 0, 1), XAX = vec(1, 0, 0), UP = vec(0, 1, 0);
  const all = [], make = (name, mat, size, seed = 0) => {
    const m = metals.machine(own, crown, name, mat);
    Object.assign(m.userData, { pos: vec(), sand: 0.03, seed, size, lost: false });
    all.push(m);
    return m;
  };

  // ================================================================ its parts
  const keep = make('keep', hull, 100), spike = make('spike', hull, 100, 0.2), heart = make('heart', hull, 52, 0.4), coreM = make('core', paint, 14), ruin = make('ruin', hull, 60, 0.3);
  const rings = RAD_.map((r, i) => ({ i, r, m: make('ring' + i, hull, r + 8, i * 0.3), a: i * 1.1, v: 0, q: new THREE.Quaternion(), loose: false, state: 'fast', t0: 0 }));
  // two great hoops that never cross the heart: they turn around it when it has come back, and make a sphere of it
  const hoops = [[1, 1.30, 31, 0.10], [2, 1.72, 50, -0.075]].map(([k, s, lean, v], i) => ({ i, s, lean: lean * RAD, v, a: i * 1.3, spin: 0, m: make('ring' + k, hull, 200, 0.5 + i * 0.2), q: new THREE.Quaternion() }));
  const burners = Array.from({ length: FIRES.n }, (_, k) => ({ k, a: (k + 0.5) / FIRES.n * TAU, m: make('burner', paint, 11, k * 0.17), p: vec(), alive: true, puff: 0 }));
  const brakes = rings.flatMap((g) => [0, 1, 2, 3].map((k) => ({ g, k, a: (k + 0.5) / 4 * TAU, m: make('brake', paint, 9, k * 0.2), p: vec(), n: vec() })));
  const stacks = [0, 1, 2, 3].map((k) => ({ k, m: make('stack', chimney, 44, k * 0.25), state: 'off', t: 0, x: 0, z: 0, vx: 0, y: 0, q: new THREE.Quaternion(), hot: true, top: vec() }));
  const C = vec(...FAR), root = new THREE.Quaternion(), tilt = { x: 0, z: 0 }, view = new THREE.Quaternion();
  const st = { phase: '', t: 0, danger: 0, slow: 0, attract: 0, end: -1, out: 0, sunk: 0, vy: 0, down: 0, missed: 0, next: 0, wake: null, light: null, open: 0, dark: 0, leave: 0, freed: 0 };
  // the lines that hold it: one after the other lets go. When the last is gone, it leaves
  const s2 = needles.s2, s3 = needles.s3, belly = [vec(), vec(), vec(), vec()], moor = kit.lines([
    { a: belly[0], b: vec(s2[0] + 34, 520, s2[1] + 6), sag: 24, thick: 0.30 }, { a: belly[1], b: vec(s3[0] - 44, 545, s3[1] - 4), sag: 24, thick: 0.30 }, { a: belly[2], b: vec(needles.s1[0], needles.s1[3] - 2, needles.s1[1]), sag: 10, thick: 0.26 }, { a: belly[3], b: vec(needles.s6[0] + 30, 560, needles.s6[1] + 20), sag: 26, thick: 0.30 }
  ]), flags = kit.pennants([{ line: moor.list[0], n: 22, from: 0.10, to: 0.97, rope: moor.ropes[0] }, { line: moor.list[1], n: 22, from: 0.10, to: 0.97, rope: moor.ropes[1] }]);

  // ================================================================ birds: they know before we do
  const birds = (() => {
    const n = 34, r = rng(3), g = own.keep(new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.55, -1.7, 0, -0.1, 0, 0, -0.5, 0, 0, 0.55, 1.7, 0, -0.1, 0, 0, -0.5], 3));
    const A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    A.setUsage(THREE.DynamicDrawUsage);
    B.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', A);
    g.setAttribute('aH', B);
    g.instanceCount = n;
    const mesh = own.add(new THREE.Mesh(g, own.shader({
      side: THREE.DoubleSide, vertexShader: `in vec4 aA; in float aH; out vec3 vP; void main() { float s = 3.3, f = sin(uTime * 7. + aA.w * 9.) * .55 + .12, c = cos(aH), k = sin(aH); vec3 p = position * s; p.y += abs(position.x) * f * s; vP = aA.xyz + vec3(p.x * c + p.z * k, p.y, -p.x * k + p.z * c); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: 'in vec3 vP; void main() { o = vec4(haze(vec3(.10, .075, .11) + uSunCol * .035, vP), 1.); }'
    })), 1), one = Array.from({ length: n }, () => ({ a: r() * TAU, r: 20 + r() * 60, h: r() * 26, s: 0.7 + r() * 0.5 }));
    const o = { mesh, at: vec(), v: vec(), wild: 0, on: false, step(w) {
      mesh.visible = o.on;
      if (!o.on) return;
      o.at.addScaledVector(o.v, w);
      one.forEach((b, i) => {
        b.a += b.s * w * (0.35 + o.wild);
        const k = 1 + o.wild * 2.2, x = o.at.x + Math.cos(b.a) * b.r * k, z = o.at.z + Math.sin(b.a) * b.r * k * 0.6, y = o.at.y + b.h * k + Math.sin(b.a * 2 + i) * 3;
        A.array.set([x, y, z, i], i * 4);
        B.array[i] = Math.atan2(-Math.sin(b.a) * b.r * b.s * 0.5 + o.v.x, Math.cos(b.a) * b.r * b.s * 0.3 + o.v.z);
      });
      A.needsUpdate = B.needsUpdate = true;
    } };
    return o;
  })();

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const tFire = burners.map((b) => target({ kind: 'fire', b, r: 5.2, view: 44, rate: 0.8, worth: 90, follow: (T, out) => burnerAt(b, out, T), guard: (T) => { burnerAt(b, A1, T); return A1.z < C.z - 20 && Math.abs(A1.x - C.x * (A1.z / C.z)) < 46; } }));
  const tValve = stacks.map((s) => target({ kind: 'valve', s, r: 5.0, view: 40, rate: 0.7, worth: 130, slow: 1.1 }));
  const tBrake = brakes.map((b) => target({ kind: 'brake', b, r: 4.6, view: 40, rate: 0.85, worth: 120, follow: (T, out) => brakeAt(b, out, T) }));
  const tHeart = target({ kind: 'heart', r: 5.4, view: 46, slow: 1.8, worth: 300, guard: (T) => gate(T) < 0.5 });
  const bells = place.bells.c12.map((p, i) => G.bell(own, p, i)), targets = [...tFire, ...tValve, ...tBrake, tHeart, ...bells.map((b) => b.target)];
  /** hard shot: only one ring burns at a time, and it has to be that one */
  const TURN = [2, 0, 1], burning = (g) => !flip || g.i === TURN[3 - spun()];
  const live = (l) => l.reduce((n, b) => n + (b.alive ? 1 : 0), 0), spun = () => rings.reduce((n, g) => n + (g.state === 'fast' ? 1 : 0), 0);

  /** where a point of ring g is, T seconds from now. ang: around the ring, up: across it, out: how far outside its middle line */
  const ringAngle = (g, T) => g.state === 'swing' ? -Math.PI / 2 + swingAt(g, S.w + T) : g.a + g.v * T;
  const swingAt = (g, w) => { const A = LAST.swing * (g.amp ? 1 : clamp((w - g.t0) / 2.6, 0, 1)); return A * Math.sin((w / LAST.period + LAST.shift[g.i]) * TAU); };
  function onRing(g, ang, up, out, T, res) {
    const a = ang, q = Q1.copy(g.base).multiply(Q2.setFromAxisAngle(YAX, ringAngle(g, T)));
    return res.set(Math.cos(a) * (g.r + out), up, Math.sin(a) * (g.r + out)).applyQuaternion(q).add(C);
  }
  const burnerAt = (b, out, T = 0) => onRing(rings[0], b.a, -21, 0.5, T, out).setY(out.y + st.vy * T), brakeAt = (b, out, T = 0) => onRing(b.g, b.a, 0, 6.5, T, out);
  /** 1: all three gates stand open T seconds from now, one behind the other */
  function gate(T) {
    let k = 1;
    for (const g of rings) { if (g.state !== 'swing') return 0; const a = Math.abs(swingAt(g, S.w + T)); k = Math.min(k, clamp((0.165 - a) / 0.05, 0, 1)); }
    return k;
  }
  function aimTargets() {
    const p = st.phase;
    for (const t of tFire) { burnerAt(t.b, t.pos); t.on = S.play && p === 'fires' && t.b.alive && st.out < FIRES.need; const f = (t.pos.z - C.z) / rings[0].r; t.rank = 1 - f * 0.35; if (f < -0.55) t.on = false; }
    for (const t of tValve) { t.on = S.play && p === 'deep' && t.s.state === 'up' && t.s.hot && t.s.y > -40; t.pos.copy(t.s.top); t.vel.set(t.s.vx, t.s.vy || 0, 0); }
    for (const t of tBrake) { brakeAt(t.b, t.pos); V3.copy(t.pos).sub(C).normalize(); const f = V3.dot(V4.copy(EP).sub(C).normalize()); t.on = S.play && p === 'rings' && st.t > 1.2 && t.b.g.state === 'fast' && f > 0.42 && burning(t.b.g); t.rank = 1 + t.b.g.i * 0.1 + (1 - f) * 0.4; }
    tHeart.on = S.play && p === 'sun' && st.t > 0.6;
    tHeart.pos.copy(C);
    tHeart.vel.set(0, 0, 0);
  }

  // ================================================================ hits
  const boom = (p, k, c) => {
    fx.burst(p, V4.set(0, 4, 8).clone(), { n: 90 * k, speed: 36, size: 0.17, fire: Math.round(8 * k), scale: 1.5 * k, dark: 3 });
    fx.debris([5, 1, 0, 2], 12 * k, p, V4.set(0, 5, 10), 24, 1.2 * k, 10);
    fx.flash(p.x, p.y, p.z, 120 * k, c || [10, 4.8, 1.7], 0.05);
  };
  const bellow = (volume = 1, rate = 1, delay = 0) => play('needles-bellow', { volume, rate, delay, pan: G.pan(C) });
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    if (t.kind === 'fire') return hitFire(t.b, t);
    if (t.kind === 'valve') return hitValve(t.s, t);
    if (t.kind === 'brake') return hitBrake(t.b, t);
    if (t.kind === 'heart') return startEnd();
  }
  function blocked(t, dir, p) {
    for (let i = 0; i < 26; i++) fx.spark(p.x, p.y, p.z, -dir.x * 18 + (R() - 0.5) * 34, 5 + R() * 16, -dir.z * 18 + (R() - 0.5) * 34, 0.5 + R() * 0.6, 0.12);
    play('clang', { volume: 0.7, rate: 0.6, delay: G.later(p) * 0.45, pan: G.pan(p) });
    if (t.kind === 'heart') G.hint('sun');
  }
  // How its parts end (deaths.js). A burner: it falls, goes up through its ring like a rocket, whirls off to the side, or hisses first. A chimney under the clouds: it burns and sinks, breaks in the middle, or its hat goes
  // up. A brake: it falls, is thrown far out by the ring, or bursts into its cogs
  const FIRE = { heart: ['fall', 'rocket'], side: ['whirl'], top: ['rocket'], low: ['hiss'] }, STACK = { heart: ['sink', 'breaks'], side: ['breaks'], top: ['hat'], low: ['sink'] }, STOP_ = { heart: ['fall', 'cogs'], side: ['thrown'], top: ['cogs'], low: ['fall'] };
  function hitFire(b, t) {
    b.alive = false;
    st.out++;
    const p = b.p.clone();
    boom(p, 2);
    fx.shock(p, 0.018);
    b.m.userData.lost = false;
    burnerQ(b, Q1);
    const D = G.deaths, way = D.way('burner', FIRE, t), s = D.side(t);
    if (way === 'rocket') D.part(b.m, { c: [0, -8, 0], v: V3.set((p.x - C.x) * 0.03, 10, 9), w: V4.set(0, 7 * s, 0), r: 5, cool: false, thrust: { a: 74, t: 1.6, wob: 5, end(q) { D.flower(q.p, q.v, 170); D.flower(q.p, vec(0, 12, 0), 90, 1); D.brass(q.p, vec(0, 12, 0), 5, 2); b.m.userData.lost = true; D.end(q); } } });
    else {
      kit.fall(b.m, p.clone().setY(p.y + 8), Q1, way === 'whirl' ? V3.set((p.x - C.x) * 0.12 + 16 * s, 15, 12) : V3.set((p.x - C.x) * 0.05, 5, 7), way === 'whirl' ? V4.set(1, 7 * s, 1.4) : V4.set(0.6, 0.2, 0.5), 2, { hang: 8 });
      if (way === 'hiss') D.jet(() => b.m.userData.lost ? null : b.m.userData.pos, (u, o) => o.set(Math.sin(u * 5) * 0.8, 0.5, Math.cos(u * 5) * 0.8), { sec: 3.4, k: 2.8, speed: 40 });
      if (way === 'whirl') D.trail(() => !b.m.userData.lost && b.m.userData.pos, { how: 'sparks', sec: 3, k: 6, every: 0.02 });
    }
    play('burst', { volume: 1, rate: 0.7, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('groan', { volume: 0.9, rate: 0.75, delay: 0.5, pan: G.pan(C) });
    bellow(0.35 + 0.15 * st.out, 1.1 - 0.06 * st.out, 0.6);
    // the ring has lost its lift on that side: it staggers
    st.lurch = 1;
    G.kick(1.5, 1);
    if (st.out === FIRES.need) { st.dive = 0; G.hintDone('fires'); }
  }
  function hitValve(s, t) {
    s.state = 'dead';
    s.t = 0;
    st.down++;
    st.missed = Math.max(0, st.missed - 1);
    const p = s.top.clone();
    boom(p, 2.4);
    fx.shock(p, 0.02);
    play('burst', { volume: 1, rate: 0.62, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('needles-below', { volume: 1, rate: 0.8, delay: 0.8, pan: G.pan(p) });
    bellow(0.6, 0.9, 0.7);
    G.kick(1.8, 1.4);
    const D = G.deaths, way = D.way('stack', STACK, t), to = D.side(t);
    G.deaths.whole(s.m);
    if (way === 'breaks') {
      const c = D.tear(s.m, [0.2, 1, 0], 44, { rag: 5, hot: 1.6 });
      D.part(c, { c: [0, 61, 0], v: vec(7 * to, 9, 5), w: vec(0.15, 0.1, -0.62 * to), r: 9, heavy: 3, trail: 'fire', k0: 4, burns: 6, land: (b, hard, wet) => { if (wet) { kit.plunge(b.p.x, b.p.z, 3); sea.ring(b.p.x, b.p.z, 14, 40, 5, 9); } } });
      play('groan', { volume: 0.9, rate: 0.9, pan: G.pan(p) });
    } else if (way === 'hat') {
      D.fling('ring', p, vec(6 * to, 46, 6), { k: 9, r: 4, heavy: 2, life: 14, w: vec(1.2, 2, 0.8) });
      for (let i = 0; i < 5; i++) D.after(0.15 + i * 0.22, () => { const q = s.top; D.peony(q, vec(0, 34, 0), { n: 70, speed: 17, w: 0.2, life: 2 }); D.jet(() => s.state === 'dead' ? s.top : null, vec(0, 1, 0), { sec: 0.5, k: 4, speed: 60, fire: true }); });
    }
    if (S.hitT < 3.2 && st.lastDown && S.t - st.lastDown < 6) G.bonus('chain', 1);
    st.lastDown = S.t;
  }
  function hitBrake(b, t) {
    const g = b.g, p = b.p.clone();
    // it runs out and swings back: from now on its gate hangs before the heart like the clapper of a bell
    let now = ((g.a + Math.PI / 2) % TAU + TAU * 1.5) % TAU - Math.PI;
    if (Math.abs(now) > Math.PI / 2) now -= Math.sign(now) * Math.PI;   // two gates: the nearer one counts
    Object.assign(g, { state: 'brake', from: g.a, t: 0, amp: 0 });
    g.goal = g.a - now;
    boom(p, 2.2);
    fx.shock(p, 0.018);
    b.m.userData.lost = true;
    const D = G.deaths, way = D.way('brake', STOP_, t), to = D.side(t), out = V3.copy(p).sub(C).normalize().clone();
    if (way === 'cogs') { D.brass(p, vec(0, 12, 14), 6, 3.2); D.peony(p, vec(0, 8, 10), { n: 120, speed: 46, w: 0.24 }); }
    else { b.gone = true; D.part(b.m, { v: out.multiplyScalar(way === 'thrown' ? 46 : 9).add(vec(0, way === 'thrown' ? 20 : 6, 14)), w: vec(1.2, 0.6, 2.6 * to), r: 6, heavy: 2.4, trail: 'fire', k0: 2.6, burns: 7 }); }
    play('burst', { volume: 1, rate: 0.75, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('needles-ring', { volume: 1, rate: 1.15 - g.i * 0.12, delay: 0.3, pan: G.pan(p) });
    bellow(0.5, 1.0, 0.8);
    G.kick(1.8, -1.4);
  }

  // ================================================================ how it stands and turns
  function burnerQ(b, out) { return out.copy(rings[0].base).multiply(Q2.setFromAxisAngle(YAX, ringAngle(rings[0], 0) - b.a)); }
  function sunView() {   // the line from its heart to the rifle is the axis everything hangs on in the second half
    M1.lookAt(EP, C, UP);
    return view.setFromRotationMatrix(M1);
  }
  function pose(w) {
    // the first half: it staggers towards the side whose fires are out, and that side goes round with the ring
    let lx = 0, lz = 0;
    if (st.half < 1) for (const b of burners) if (!b.alive) { const a = b.a - rings[0].a; lx += Math.cos(a); lz += Math.sin(a); }
    const k = (0.030 + 0.012 * st.out) * (1 - st.half);
    st.lurch = damp(st.lurch || 0, 0, 0.9, w);
    tilt.x = damp(tilt.x, lz * k + st.lurch * 0.05 * Math.sin(S.w * 3.1), 1.6, w);
    tilt.z = damp(tilt.z, -lx * k + st.lurch * 0.05 * Math.cos(S.w * 2.7), 1.6, w);
    root.setFromAxisAngle(XAX, tilt.x).multiply(Q1.setFromAxisAngle(ZAX, tilt.z));
    if (st.half > 0) sunView();
    for (const g of rings) {
      if (g.state === 'fast') g.a += g.v * w;
      else if (g.state === 'brake') {
        g.t += w;
        const u = clamp(g.t / 2.4, 0, 1), e = 1 - (1 - u) ** 3;
        g.a = lerp(g.from, g.goal, e);
        if (u >= 1) { g.state = 'swing'; g.t0 = S.w; g.amp = 0; }
      }
      // flat in the first half; in the second its plane holds the line of sight, rolled about it
      g.base = (g.base || new THREE.Quaternion()).copy(root);
      if (st.half > 0) g.base.slerp(Q1.copy(view).multiply(Q2.setFromAxisAngle(ZAX, LAST.roll[g.i] * st.half)), st.half);
      g.q.copy(g.base).multiply(Q1.setFromAxisAngle(YAX, ringAngle(g, 0)));
      metals.put(g.m, C, g.q);
      g.m.userData.pos.copy(C);
    }
    if (st.half > 0) for (const h of hoops) {
      if (h.m.userData.free) continue;
      h.a += h.v * w;
      h.spin += h.v * 1.7 * w;
      h.q.copy(view).multiply(Q1.setFromAxisAngle(ZAX, h.a)).multiply(Q2.setFromAxisAngle(XAX, Math.PI / 2 - h.lean)).multiply(Q1.setFromAxisAngle(YAX, h.spin));
      metals.put(h.m, C, h.q, h.s);
      h.m.userData.pos.copy(C);
    }
    for (const m of [keep, spike, heart, ruin, coreM]) { if (m.userData.free) continue; metals.put(m, C, root); m.userData.pos.copy(C).y += m === keep ? 70 : m === spike ? -90 : 0; }
    for (const b of burners) { onRing(rings[0], b.a, -21, 0.5, 0, b.p); if (b.alive) { metals.put(b.m, onRing(rings[0], b.a, -9.5, 0.5, 0, V3), burnerQ(b, Q1)); b.m.userData.pos.copy(b.p); } }
    for (const b of brakes) {
      onRing(b.g, b.a, 0, 6.5, 0, b.p);
      onRing(b.g, b.a, 0, 3.2, 0, V3);
      metals.put(b.m, V3, Q1.copy(b.g.q).multiply(Q2.setFromAxisAngle(YAX, Math.PI / 2 - b.a)));
      b.m.userData.pos.copy(b.p);
      b.m.userData.heat = b.g.state === 'fast' && burning(b.g) ? 1.4 + 0.4 * Math.sin(S.w * 7 + b.k) : 0.1;
    }
    coreM.userData.heat = 1.5 + 0.6 * Math.sin(S.w * 3);
    belly.forEach((b, i) => b.set([-44, 44, 14, -30][i], -46, [18, 16, 44, -34][i]).applyQuaternion(root).add(C));
  }
  function firesStep(w) {
    if (w <= 0 || st.half > 0) return;
    for (const b of burners) if (b.alive && !b.m.userData.lost && (b.puff -= w) < 0) {
      b.puff = 0.10 + 0.06 * R();
      fx.blow(b.p.x + (R() - 0.5) * 4, b.p.y + 6, b.p.z + (R() - 0.5) * 4, S.wind * 0.4, 11 + R() * 6, 0, 3.2, 5, 1.0 + R() * 0.5, SOOT, { heat: 2.1, rise: 9, alpha: 0.9 });
    }
  }
  /** shows what belongs to the time: town and spike in the first half, ruin and brakes in the second */
  function dress() {
    const second = st.half > 0;
    keep.userData.lost = keep.userData.free ? keep.userData.lost : second;
    spike.userData.lost = second;
    ruin.userData.lost = !second;
    for (const h of hoops) h.m.userData.lost = !second;
    for (const b of brakes) b.m.userData.lost = !second || b.g.gone || b.gone;
    for (const b of burners) if (b.alive) b.m.userData.lost = second;
  }

  // ================================================================ under the clouds
  /** where the hidden thing is: it goes to and fro before the rifle, closer and closer */
  const lair = (t, out) => out.set(lerp(20, 60, sstep(0, 40, t)) + 190 * Math.sin(t * 0.23 + 0.6), SEA - 60, -800 + 90 * Math.sin(t * 0.31));
  function deepStep(w) {
    if (st.phase === 'deep') {
      st.deepT += w;
      lair(st.deepT, V3);
      const k = 0.75 + 0.25 * Math.sin(S.w * 2.2);
      if (!st.light) st.light = [sea.glow(V3, 92, [5.2, 1.75, 0.42]), sea.glow(V3, 200, [1.5, 0.36, 0.16])];
      st.light[0].p.set(V3.x, SEA - 12, V3.z);
      st.light[1].p.set(V3.x, SEA - 34, V3.z);
      st.light[0].k = st.light[1].k = k * sstep(0, 2, st.deepT);
      sea.swell(0, V3.x, V3.z, 120, 15 * sstep(0, 2, st.deepT));
      st.at = (st.at || vec()).copy(V3);
    }
    for (const s of stacks) {
      if (s.state === 'off') continue;
      s.t += w;
      const y0 = s.y;
      if (s.state === 'up') {
        const u = s.t, out = HUNT.up * (flip ? 0.86 : 1);
        s.y = -92 + 88 * sstep(0, 1.3, u) - 92 * sstep(out, out + 1.3, u) + 1.6 * Math.sin(u * 2.4) * sstep(1, 2, u);
        s.x += s.vx * w;
        if (u > out + 1.35) { s.state = 'off'; s.m.userData.lost = true; if (s.hot && S.play) missed(); }
      } else {
        // dead: it leans, burns, and goes down
        s.y -= (4 + 9 * s.t) * w;
        s.lean = Math.min(1, s.lean + w * 0.35);
        if (s.y < -130) { s.state = 'off'; s.m.userData.lost = true; }
      }
      s.vy = w > 0 ? (s.y - y0) / w : 0;
      s.q.setFromAxisAngle(ZAX, -s.vx * 0.004 + s.lean * 0.55 * Math.sign(s.vx || 1)).multiply(Q1.setFromAxisAngle(XAX, 0.05 * Math.sin(s.t * 1.3)));
      V3.set(s.x, SEA + s.y, s.z);
      metals.put(s.m, V3, s.q);
      s.m.userData.pos.copy(V3).y += 40;
      s.top.set(0, 68, 0).applyQuaternion(s.q).add(V3);
      s.m.userData.heat = s.state === 'up' ? (s.hot ? 1.5 + 0.4 * Math.sin(S.w * 8) : 0.12) : 0.5;
      if (w > 0 && s.y > -84) {
        // a wake, and clouds that run down its sides
        if (R() < w * 22) { const a = R() * TAU; fx.blow(s.x + Math.cos(a) * 9 - Math.sign(s.vx) * 5, SEA + 12 + R() * 10, s.z + Math.sin(a) * 9 + 4, -s.vx * 0.5 + Math.cos(a) * 6, 5 + R() * 9, Math.sin(a) * 6 + 3, 4 + R() * 3, 8, 1.8 + R(), CLOUD, { heat: -1, drag: 1.1, fall: 5, alpha: 0.42 }); }
        if ((s.wake -= w) < 0) { s.wake = 0.7; sea.ring(s.x - s.vx * 0.6, s.z, 8, 30, 3.4, 8); }
        if (s.state === 'dead' && R() < w * 26) fx.blow(s.top.x + (R() - 0.5) * 6, s.top.y, s.top.z, S.wind * 0.8, 9 + R() * 9, 0, 4.4, 8, 2.8, SOOT, { heat: 1.8, rise: 9, alpha: 1 });
        if (s.state === 'up' && s.hot && R() < w * 9) fx.blow(s.top.x, s.top.y + 6, s.top.z, S.wind * 0.8, 10, 0, 3, 7, 2.6, [0.20, 0.17, 0.22], { heat: 0.2, rise: 8, alpha: 0.7 });
      }
    }
  }
  function surface() {
    const n = st.next++, s = stacks[n % 4], side = n & 1 ? -1 : 1, lead = st.at || V3.set(0, 0, -800);
    // it comes up where the light has been going; later it is faster, and once a cold chimney comes along to fool the eye
    Object.assign(s, { state: 'up', t: 0, lean: 0, wake: 0, hot: true, y: -92, vx: side * (7 + 2.2 * Math.min(n, 4)) * (flip ? 1.25 : 1), x: clamp(lead.x, -170, 210) - side * 26, z: clamp(lead.z, -900, -640) });
    G.deaths.whole(s.m);
    s.m.userData.lost = false;
    if (n > 0 && n % 2 === 1) {
      const d = stacks[(n + 2) % 4];
      if (d.state === 'off') { Object.assign(d, { state: 'up', t: -0.5, lean: 0, wake: 0, hot: false, y: -92, vx: -side * 8, x: s.x + side * 120, z: s.z - 50 }); d.m.userData.lost = false; }
    }
    play('needles-rise', { volume: 0.8, rate: 1.05, delay: G.later(V3.set(s.x, SEA, s.z)) * 0.4, pan: G.pan(V3) });
    sea.ring(s.x, s.z, 20, 46, 5, 10);
  }
  function missed() {
    st.missed++;
    G.penalty('dived');
    bellow(0.5, 1.2);
    if (st.missed >= HUNT.misses) leave();
  }

  // ================================================================ it gets away
  function leave() {
    if (!S.play) return;
    st.leave = 1e-3;
    const from = st.phase;
    go('lost');
    G.stopLoop('heart', 0.5);
    if (from === 'deep') { C.copy(st.at || C).setY(SEA - 60); C.z = Math.min(C.z, -760); st.half = 0; for (const b of burners) b.alive = b.k < 2; }
    for (const l of moor.list) if (!l.loose) letGo(l.k);
    dress();
    bellow(1, 0.8);
    play('needles-rise', { volume: 1, rate: 0.7 });
    G.fail('flew');
  }
  function letGo(i) {
    const l = moor.list[i];
    if (l.loose) return;
    l.loose = true;
    moor.cut(i, 'from', 1.6);
    play('needles-rope', { volume: 0.9, rate: 0.7, delay: G.later(belly[i]) * 0.45, pan: G.pan(belly[i]) });
    st.lurch = Math.max(st.lurch || 0, 0.5);
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; }, quietNow = () => !G.flight.fl.on && G.flight.fl.after < 0;
  function story(dt) {
    st.t += dt;
    st.slow = damp(st.slow, st.phase === 'sun' && st.end < 0 ? 1 : 0, 2.2, dt);
    if (st.phase === 'lost' && S.cam === 'eye') S.turnTo = { y: G.gun.yawOf(C), p: Math.min(0.62, G.gun.pitchOf(C)), t: 0 };
    if (!S.play) return;
    if (st.phase === 'fires') {
      if (st.t > 1.2) G.hint('fires');
      if (st.out < FIRES.need) {
        st.late += dt * S.flow;
        const gone = Math.floor(st.late / FIRES.time * 4 + (flip ? 0.5 : 0));
        for (let i = 0; i < Math.min(4, gone); i++) letGo([3, 2, 0, 1][i]);
        st.danger = clamp(st.late / FIRES.time, 0, 1);
        if (st.late > FIRES.time) leave();
      } else {
        // too little is left to carry it: it goes down, slowly, all lights on, and the clouds close over the crown
        st.danger = 0;
        if (st.dive > 8.2 && quietNow()) { go('deep'); st.deepT = 0; st.wait = 2.2; G.checkpoint(1); G.hint('deep'); }
      }
    } else if (st.phase === 'deep') {
      st.danger = clamp(st.missed / HUNT.misses, 0, 1);
      if (st.down >= 1) G.hintDone('deep');
      const busy = stacks.some((s) => s.state === 'up' && s.hot);
      if (st.down >= HUNT.need) { if (quietNow() && S.hitT > 1.5) startCalm(); }
      else if (!busy && quietNow() && (st.wait -= dt * S.flow) < 0) { st.wait = HUNT.gap; surface(); }
    } else if (st.phase === 'rings' || st.phase === 'sun') {
      st.late += dt * S.flow;
      st.danger = clamp(0.25 + 0.75 * st.late / LAST.time, 0, 1);
      if (st.late > LAST.time) return leave();
      if (st.phase === 'rings') {
        if (st.t > 1.6) G.hint('rings');
        if (spun() < 3) G.hintDone('rings');
        if (!spun() && rings.every((g) => g.state === 'swing') && quietNow()) { go('sun'); G.checkpoint(3); G.hint('sun'); G.loop('heart', 0.9); }
      }
    }
  }
  function flying(w) {
    if (st.leave) {
      st.leave += w;
      const v = 7 * st.leave + 26 * st.leave * st.leave;
      C.y += v * w;
      C.z -= v * 0.25 * w;
      st.vy = v;
      if (w > 0) for (let i = 0; i < 3; i++) fx.blow(C.x + (R() - 0.5) * 40, C.y - 150 + R() * 20, C.z + (R() - 0.5) * 40, 0, -30 - R() * 30, 0, 10, 14, 1.8, SOOT, { heat: 2.4, alpha: 1 });
      return;
    }
    if (st.phase === 'fires' || st.phase === 'attract') {
      if (st.out < FIRES.need) {
        const y = FAR[1] - 13 * st.out + 3 * Math.sin(S.w * 0.35);
        st.vy = w > 0 ? (y - C.y) * 0.8 : 0;
        C.y = damp(C.y, y, 0.8, w);
      } else {
        const t0 = st.dive;
        st.dive += w;
        const t = st.dive;
        st.vy = -(3 + 10.5 * t);
        C.y += st.vy * w;
        C.z += 10 * w;
        for (const g of rings) g.v = damp(g.v, g.v * 0.3, 0.2, w);
        const low = C.y - 196;
        if (w > 0) {
          for (const [y, r, k] of [[-196, 6, 2], [-44, 48, 6], [-10, 150, 9], [150, 14, 3]]) if (C.y + y < SEA + 14 && !(st.wetAt || []).includes(y)) {   // spike, body, rings, crown: each goes under with its own wave
            (st.wetAt ||= []).push(y);
            sea.ring(C.x, C.z, 12 + k * 3, 44 + k * 6, 6, r);
            for (let i = 0; i < 7 + k * 2; i++) { const a = R() * TAU; fx.blow(C.x + Math.cos(a) * r, SEA + 12, C.z + Math.sin(a) * r, Math.cos(a) * 14, 12 + R() * 14, Math.sin(a) * 14, 9 + R() * 6, 11, 3 + R(), CLOUD, { heat: -1, drag: 0.9, fall: 4, alpha: 0.45 }); }
            play('needles-plunge', { volume: Math.min(1, 0.4 + k * 0.09), rate: 1 - k * 0.05, delay: 0.8, pan: G.pan(C) });
            G.kick(0.3 * k, 0);
          }
        }
        sea.swell(0, C.x, C.z, 150, 22 * sstep(SEA + 130, SEA - 20, C.y) * sstep(SEA - 260, SEA - 120, C.y));
        if (t0 < 4 && t >= 4) bellow(1, 0.7);
        for (const m of [keep, spike, heart, coreM, ...rings.map((g) => g.m), ...burners.map((b) => b.m)]) if (C.y < SEA - 190 && !m.userData.free) m.userData.lost = true;
      }
    }
  }

  // ================================================================ the end that is none: silence, birds, the sun. Then it comes
  const calm = { r: 0, cut: -1, base: vec(), look: vec(), up: 0, said: 0 }, look = vec();
  function startCalm() {
    S.cam = 'film';
    S.play = false;
    go('calm');
    Object.assign(calm, { r: 0, cut: -1, said: 0, up: 0 });
    calm.base.copy(cam.position);
    G.hintDone('deep');
    const p = st.at || C;
    calm.at = p.clone();
    birds.on = true;
    birds.wild = 0;
    birds.at.set(-300, 420, -560);
    birds.v.set(21, 1.5, 3);
  }
  const UPAT = vec();
  function calmStep(dt) {
    const r = calm.r += dt, tall = core.view.tall, p = calm.at, P = cam.position;
    place.hush = sstep(2.5, 6, r) * sstep(13.2, 11.6, r);
    // it dies down there: four blows, each deeper and dimmer
    [0.2, 1.0, 1.7, 2.9].forEach((t, i) => { if (calm.said === i && r > t) {
      calm.said++;
      const x = p.x + (i - 1.5) * 46, z = p.z + ((i * 37) % 60) - 20;
      sea.glow(V3.set(x, SEA - 14 - i * 9, z), 130 - i * 8, [7 / (1 + i * 0.4), 3 / (1 + i * 0.5), 0.9], 3.2);
      sea.ring(x, z, 26 - i * 4, 78, 7, 30);
      fx.flash(x, SEA + 20, z, 260, [5, 2.2, 0.8]);
      play('needles-below', { volume: 1 - i * 0.16, rate: 0.85 - i * 0.07, pan: G.pan(V3) });
      G.kick(2.4 - i * 0.5, 1);
    } });
    if (st.light) { const k = r < 3 ? 1.3 * (1 - r / 3.2) * (0.6 + 0.4 * Math.sin(r * 31)) : 0; st.light[0].k = Math.max(0, k); st.light[1].k = Math.max(0, k); if (r > 3.3) { for (const g of st.light) sea.out(g); st.light = null; } }
    sea.swell(0, p.x, p.z, 120, 15 * sstep(3, 0, r));
    // the birds feel it first; then a ring runs over the clouds, and they rise
    UPAT.copy(sunAt(NEAR));
    if (calm.said === 4 && r > 9.6) { calm.said = 5; birds.v.set(34, 26, 30); play('needles-ring', { volume: 0.25, rate: 0.6 }); sea.ring(UPAT.x, UPAT.z, 16, 55, 8, 20); G.kick(0.5, 0); }
    if (r > 9.6) birds.wild = Math.min(1.6, birds.wild + dt * 0.9);
    if (calm.said === 5 && r > 10.7) { calm.said = 6; play('needles-rise', { volume: 1, rate: 0.6 }); sea.ring(UPAT.x, UPAT.z, 26, 70, 8, 40); sea.glow(V3.set(UPAT.x, SEA - 30, UPAT.z), 170, [3.4, 1.5, 0.5], 6); }
    if (calm.said === 6 && r > 11.7) { calm.said = 7; second(); bellow(1, 0.62); G.kick(3, 2); }
    if (calm.said >= 7) {
      calm.up = clamp((r - 11.7) / 4.6, 0, 1);
      const e = 1 - (1 - calm.up) ** 2.2;
      C.copy(UPAT).setY(lerp(SEA - 170, UPAT.y, e));
      st.vy = 0;
      const wet = sstep(1, 0.35, calm.up);
      sea.swell(0, C.x, C.z, 175, 74 * sstep(0, 0.22, calm.up) * sstep(0.9, 0.42, calm.up));
      sea.swell(1, C.x, C.z, 105, -90 * sstep(0.35, 0.7, calm.up) * sstep(1.3, 0.9, calm.up) * 0.6);
      if (R() < 0.9) for (let i = 0; i < 3; i++) {   // clouds pour down from the rings
        const g = rings[Math.floor(R() * 3)], a = R() * TAU;
        onRing(g, a, (R() - 0.5) * 16, 0, 0, V3);
        if (V3.y > SEA) fx.blow(V3.x, V3.y, V3.z, (R() - 0.5) * 6, -9 - R() * 14, (R() - 0.5) * 6 + 5, 15 + R() * 10, 13, 2.8, CLOUD, { heat: -1, drag: 0.4, fall: 9, alpha: 0.26 * wet });
      }
      st.dark = damp(st.dark, sstep(0.18, 0.62, calm.up), 3, dt);
      place.darken(st.dark);
      if (calm.said === 7 && calm.up > 0.55) { calm.said = 8; play('needles-ring', { volume: 1, rate: 0.75 }); bellow(0.9, 0.8, 0.3); sea.ring(C.x, C.z, 40, 95, 8, 130); G.kick(4, -3); }
    }
    // ---------------------------------------------------------------- the cameras of it: first like every other goodbye in this game
    let n = 0, fov = 50, shake = 0.02;
    const e = sstep(0, 9, r);
    if (r < 12.0) {
      P.set(lerp(calm.base.x, 14, sstep(0, 3, r)) + Math.sin(r * 0.1), lerp(calm.base.y, 498, sstep(0, 5, r)) + 6 * e, lerp(calm.base.z, -26, sstep(0, 5, r)));
      look.set(lerp(p.x * 0.6, 74, sstep(3, 9, r)), lerp(SEA + 40, 430, sstep(2, 8, r)), -800);
      fov = lerp(50, tall ? 66 : 50, e);
      if (r > 9.6) shake = 0.05 + 0.10 * sstep(9.6, 12, r);
    } else if (r < 15.2) {
      // low over the clouds, right before it: it comes up like a mountain
      n = 1;
      const q = (r - 12) / 3.2;
      P.set(58 - 6 * q, SEA + 62 + 8 * q, tall ? -210 : -236);
      look.set(C.x - 4, lerp(SEA + 40, UPAT.y - 6, sstep(0.05, 0.85, q)), C.z);
      fov = tall ? 84 : 66;
      shake = 0.55 * (1 - q) + 0.12;
    } else {
      // back behind the rifle: small under the dark sun
      n = 2;
      const q = sstep(15.2, 18, r);
      P.set(EP.x + 1.6 - 1.6 * q, EP.y + 2.4 - 2.0 * q, EP.z + 7 - 6 * q);
      look.copy(C).lerp(V3.set(EP.x + 60, EP.y + 4, -400), 0.2);
      fov = tall ? 60 : 50;
      shake = 0.06;
    }
    if (n !== calm.cut) { calm.cut = n; S.kick = S.kickV = 0; }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.03;
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = fov;
    if (r > 18.0) fight();
  }
  /** the point before the sun at distance d from the rifle */
  function sunAt(d) { const e = place.light.disc, s = place.sun, l = Math.hypot(s.x, s.z); return A1.set(EP.x + s.x / l * d, EP.y + e * d, EP.z + s.z / l * d); }
  /** naked now: town and spike are gone, only rings around a heart */
  function second() {
    st.half = 1;
    tilt.x = tilt.z = 0;
    for (const g of rings) Object.assign(g, { state: 'fast', v: LAST.w[g.i] * (flip ? -1.25 : 1), a: g.i * 0.8 + 0.3, gone: false });
    for (const b of brakes) b.gone = false;
    for (const m of [heart, coreM, ruin, ...rings.map((g) => g.m), ...hoops.map((h) => h.m)]) m.userData.lost = false;
    dress();
  }
  /** the player has the rifle again */
  function fight() {
    S.cam = 'eye';
    S.play = true;
    C.copy(sunAt(NEAR));
    st.dark = 1;
    place.hush = 0;
    place.darken(1);
    sea.swell(0, 0, 0, 1, 0);
    sea.swell(1, 0, 0, 1, 0);
    birds.on = false;
    st.late = 0;
    go('rings');
    G.gun.reset?.();
    G.checkpoint(2);
    fx.clearNear(EP, 60);
  }

  // ================================================================ the light between the rings
  function lightStep(w) {
    if (st.half < 1 || st.end >= 0) return;
    const o = gate(0);
    st.open = damp(st.open, o, o > st.open ? 22 : 9, Math.max(w, 1e-3));
    if (S.cam === 'eye' || S.cam === 'flight') place.darken(st.dark = damp(st.dark, 1 - 0.90 * st.open, st.open > 0.3 ? 14 : 5, Math.max(w, 1e-3)));
    if (o > 0.5 && !st.shone) { st.shone = true; if (st.phase === 'sun' && S.cam === 'eye') play('needles-ring', { volume: 0.35, rate: 1.6 }); } else if (o <= 0) st.shone = false;
    if (w > 0 && C.y > SEA + 110 && R() < w * 14) { const a = R() * TAU; fx.blow(C.x + Math.cos(a) * 20, C.y - 34, C.z + Math.sin(a) * 20, 0, -26 - R() * 10, 0, 5, 9, 1.3, SOOT, { heat: 2.3, alpha: 0.9 }); }
  }

  // ================================================================ the end of it
  const en = { r: 0, t: 0, cut: -1, base: vec(), to: vec(), said: 0, burst: 0, hole: 0 }, bits = [];
  function startEnd() {
    S.cam = 'film';
    S.play = false;
    G.finish();
    go('end');
    Object.assign(en, { r: 0, t: 0, cut: -1, said: 0, burst: 0, hole: 0 });
    en.base.copy(cam.position);
    en.to.copy(C);
    G.stopLoop('heart', 0.2);
    G.stopLoop('music', 0.3);
    st.end = 0;
    fx.shock(C, 0.05);
    for (let i = 0; i < 160 * core.tier.many; i++) { const a = R() * TAU, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), s = 30 + R() * 90; fx.spark(C.x, C.y, C.z, Math.cos(a) * q * s, u * s, Math.sin(a) * q * s, 1 + R() * 2.4, 0.35, 0); }
    play('needles-shatter', { volume: 1, rate: 1 });
  }
  /** first the heart stops, for a breath; then everything flies apart */
  const rate = (r) => r < 1.3 ? 0.05 : lerp(0.35, 1, sstep(1.3, 2.9, r));
  function free(m, p, q, v, w, k) { const o = { m, p: p.clone(), q: q.clone(), v: v.clone(), w: w.clone(), k, wet: false, rest: 0 }; m.userData.free = true; bits.push(o); return o; }
  function burst() {
    en.burst = 1;
    boom(C, 7, [30, 18, 8]);
    fx.flash(C.x, C.y, C.z, 900, [26, 15, 7], 0.35);
    fx.shock(C, 0.09);
    for (let i = 0; i < 46; i++) { const a = R() * TAU, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), s = 30 + R() * 60; fx.blow(C.x, C.y, C.z, Math.cos(a) * q * s, u * s, Math.sin(a) * q * s, 12, 18, 3.4 + R() * 2, SOOT, { heat: 2.2 + R(), drag: 0.9, alpha: 1 }); }
    fx.debris([5, 1, 0, 2, 5], 60, C, V4.set(0, 8, 0), 90, 3.2, 14);
    sea.ring(C.x, C.z, 46, 130, 9, 60);
    sea.glow(V3.set(C.x, SEA - 10, C.z), 330, [6, 3.2, 1.3], 4, { grow: 40 });
    play('burst', { volume: 1, rate: 0.35 });
    play('needles-below', { volume: 1, rate: 0.5, delay: 0.2 });
    play('crash', { volume: 1, rate: 0.45, delay: 0.5 });
    G.kick(12, 8);
    for (const m of [heart, coreM]) m.userData.lost = true;
    const far = V4.copy(C).sub(EP).setY(0).normalize().clone(), side = vec(-far.z, 0, far.x);
    // one ring falls flat into the clouds, one rolls away over them like a wheel, one leaps up and comes down on a needle, and stays there like a crown
    free(rings[0].m, C, rings[0].q, V3.set(0, 9, 0), V1_.set(0.10, 0.05, -0.16), 6);
    en.wheel = free(rings[1].m, C, rings[1].q, V3.copy(side).multiplyScalar(-34).setY(26), V1_.copy(far).multiplyScalar(0.5), 5);
    en.crown = free(rings[2].m, C, rings[2].q, V3.copy(side).multiplyScalar(20).setY(58), V1_.set(0.7, 0.4, 0.5), 4);
    hoops.forEach((h, i) => { const o = free(h.m, C, h.q, V3.copy(side).multiplyScalar(i ? 62 : -70).setY(i ? 36 : 20).addScaledVector(far, i ? 40 : -20), V1_.set(0.4, i ? 0.7 : -0.5, 0.3), 5); o.scale = h.s; });
    free(ruin, C, root, V3.set(0, 4, 0), V1_.set(0.18, 0.1, 0.22), 6);
    for (const b of brakes) b.gone = b.m.userData.lost = true;
  }
  const V1_ = vec(), REST = vec(), QREST = new THREE.Quaternion();
  function bitsStep(w) {
    for (const o of bits) {
      if (o.rest >= 1) continue;
      if (o.rest) {   // it hangs on the tip and swings itself to rest
        o.hung += w;
        const a = 0.30 * Math.exp(-o.hung * 0.22) * Math.cos(o.hung * 0.95), tip = V3.copy(REST).setY(REST.y + 93);
        Q1.setFromAxisAngle(ZAX, a);
        metals.put(o.m, V4.copy(REST).sub(tip).applyQuaternion(Q1).add(tip), Q2.copy(Q1).multiply(QREST));
        continue;
      }
      const crownFall = o === en.crown;
      if (crownFall) {
        // it knows where it wants to go: a path from here to the highest tip on the right
        o.t = (o.t || 0) + w;
        const u = clamp((o.t - 0.2) / 7.2, 0, 1);
        REST.set(needles.s1[0] + 1, place.stones.s1.userData.near.boundingBox.max.y - 95, needles.s1[1] + 3);
        o.from ||= o.p.clone();
        o.fromQ ||= o.q.clone();
        o.p.lerpVectors(o.from, REST, u).y += 330 * u * (1 - u);
        QREST.setFromAxisAngle(YAX, 0.16).multiply(Q1.setFromAxisAngle(XAX, Math.PI / 2 - 0.10));
        o.q.copy(o.fromQ).slerp(QREST, sstep(0.55, 1, u)).premultiply(Q1.setFromAxisAngle(V3.set(0.6, 0.5, 0.6).normalize(), (1 - sstep(0, 0.96, u)) * 9));
        if (u >= 1) { o.rest = 0.5; o.hung = 0; o.q.copy(QREST); G.kick(1.6, 1); play('needles-ring', { volume: 0.9, rate: 0.9, delay: 0.6, pan: 0.4 }); for (let i = 0; i < 20; i++) { const a = R() * TAU; fx.spark(REST.x + Math.cos(a) * 40, REST.y, REST.z + Math.sin(a) * 40, (R() - 0.5) * 20, 6 + R() * 10, (R() - 0.5) * 20, 1 + R(), 0.2); } }
      } else {
        o.v.y -= 9.81 * w * (o === en.wheel ? 1.4 : 1);
        o.p.addScaledVector(o.v, w);
        const l = o.w.length();
        if (l > 1e-4) o.q.premultiply(Q1.setFromAxisAngle(V3.copy(o.w).multiplyScalar(1 / l), l * w)).normalize();
        const float = o === en.wheel ? SEA + 92 : SEA - 400;
        if (o.p.y < float && o.v.y < 0) { o.p.y = float; o.v.y *= -0.35; if (!o.wet) { o.wet = true; kit.plunge(o.p.x, o.p.z + 20, 8, { fire: 0 }); } o.roll = 1; }
        if (o.roll) {   // half in the clouds it rolls on, slower and slower, and lies down
          o.rt = (o.rt || 0) + w;
          o.v.multiplyScalar(Math.exp(-0.10 * w));
          if (R() < w * 20) fx.blow(o.p.x, SEA + 10, o.p.z + (R() - 0.5) * 30, o.v.x * 0.4, 12 + R() * 12, (R() - 0.5) * 14, 8, 11, 2.6, CLOUD, { heat: -1, drag: 0.9, fall: 4, alpha: 0.4 });
          if ((o.ring = (o.ring || 0) - w) < 0) { o.ring = 0.5; sea.ring(o.p.x, o.p.z, 16, 52, 5, 30); }
          if (o.rt > 3.2) { o.v.y = -4 - 7 * (o.rt - 3.2); o.p.y += o.v.y * w; o.roll = o.rt < 9 ? 1 : 0; o.p.y = Math.min(o.p.y, float - (o.rt - 3.2) ** 2 * 6); }
        }
        if (!o.wet && o.p.y < SEA + 30) { o.wet = true; kit.plunge(o.p.x, o.p.z, 9, { fire: o.m === ruin ? 1.2 : 0 }); }
        if (o.p.y < SEA - 230) { o.rest = 1; o.m.userData.lost = true; }
      }
      metals.put(o.m, o.p, o.q, o.scale);
      o.m.userData.pos.copy(o.p);
    }
  }
  function endStep(dt) {
    const r = en.r += dt, w = dt * rate(r), t = en.t += w;
    st.end = t;
    en.w = w;
    if (!en.burst) {
      // the breath before: cracks of light, no sound
      const k = sstep(0, 1.2, r);
      fx.lamp(C, 60 + 170 * k, 22 * k, 15 * k, 8 * k, 20);
      fx.flash(C.x, C.y, C.z, 420, [7 * k, 4.4 * k, 2.2 * k]);
      place.darken(st.dark = damp(st.dark, 0.75, 2, dt));
      if (r > 1.25) burst();
    } else {
      place.darken(st.dark = damp(st.dark, 0, 1.4, dt));
      bitsStep(w);
      // where it went down the clouds part, wider and wider, and for the first time one sees what lies under them
      const q = r - 5.4;
      if (q > 0) {
        if (en.said < 1) { en.said = 1; G.loop('music', 0); play('needles-rise', { volume: 0.7, rate: 0.5 }); }
        en.hole = 640 * (1 - Math.exp(-q * 0.40)) * sstep(0, 1.6, q);
        openSky();
      }
    }
  }
  const HOLE = vec(70, 0, -620);
  function openSky() {
    sea.hole(HOLE.x, HOLE.z, en.hole, 170);
    sea.swell(2, HOLE.x, HOLE.z, 100 + en.hole, 0);
    place.valley?.show(sstep(20, 260, en.hole), HOLE, en.hole);
  }
  function endCam(r) {
    const P = cam.position, tall = core.view.tall;
    let n = 0, fov = 50, shake = 0.02;
    if (r < 1.9) {
      // before the open gates, very close
      const a = sstep(0, 1.2, r);
      V3.copy(EP).sub(C).normalize();
      P.copy(en.base).lerp(V4.copy(C).addScaledVector(V3, 168).add(A1.set(-26, 18, 0)), a);
      look.copy(C);
      fov = lerp(46, tall ? 72 : 56, a);
      shake = r > 1.25 ? 3.2 * Math.exp(-(r - 1.25) * 2) : 0.03 + 0.25 * a;
    } else if (r < 6.2) {
      // from the ledge: rings fly, roll and fall
      n = 1;
      const q = (r - 1.9) / 4.3;
      P.set(EP.x + 7 - 2 * q, EP.y + 7 + 2 * q, EP.z - 6 + 2 * q);
      look.set(lerp(C.x - 10, C.x + 24, q), lerp(C.y - 6, 420, sstep(0.2, 1, q)), C.z);
      fov = tall ? 76 : 60;
      shake = 0.7 * Math.exp(-(r - 1.9) * 0.9) + 0.04;
    } else {
      // out over the clouds: they part
      n = 2;
      const q = sstep(6.2, 14, r);
      P.set(lerp(10, 34, q), lerp(530, 645, q), lerp(-60, -40, q));
      look.set(lerp(50, 74, q), lerp(330, 344, q), -760);
      fov = lerp(tall ? 68 : 54, tall ? 76 : 60, q);
      shake = 0.02;
    }
    if (n !== en.cut) { en.cut = n; S.kick = S.kickV = 0; }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.03;
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = fov;
    if (r > 12.9) { S.cam = 'quiet'; go('quiet'); qt.t = 0; }
  }
  const qt = { t: 0 };
  function quietStep(dt) {
    const t = qt.t += dt, tall = core.view.tall, e = sstep(0, 22, t);
    en.r += dt;
    bitsStep(dt);
    en.hole = damp(en.hole, 700, 0.1, dt);
    openSky();
    if (!birds.on) { birds.on = true; birds.wild = 0; birds.at.set(-160, 470, -420); birds.v.set(9, 1.2, -4); }
    cam.position.set(34 + Math.sin(t * 0.09) * 3, 645 + 10 * e, -40 - 16 * e);
    look.set(74 + 4 * e, 344 + 14 * e, -760);
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = tall ? 76 : 60;
    if (t > 1.1) G.end();
  }

  // ================================================================ the last ride: over the clouds into the dark sun, through three gates, into the heart
  const LONG = {
    film: true, slow: 0.018, arc: 2, side: 0, rate: 0.62, blink: [6.35, 6.6], /* less motion: from behind, through all three gates */ calm: [0.85, 2.55, 2.55, 1.9], follow: true, aim: (out) => out.copy(C), keys: (D) => [
      [0, 40], [0.9, 44.5], [1.4, 70], [2.0, D * 0.34], [2.6, D - 300], [3.1, D - 236], [3.5, D - 180], [3.95, D - 146], [4.35, D - 118], [4.75, D - 92], [5.25, D - 58], [5.8, D - 34], [6.5, D - 13]
    ], cams: [
      [0, 2.5, 0.25, 1.9, 40], [0.8, 2.7, 0.5, 0.7, 42], [1.4, 1.0, 0.7, -4.6, 66], [2.2, -1.4, 0.9, -5.0, 62], [3.0, -0.8, 1.2, -5.6, 74], [3.7, 0.9, 0.5, -5.2, 82], [4.4, 1.0, -0.5, -5.0, 82], [5.0, -0.9, -0.3, -5.2, 74], [5.8, -0.5, 0.5, -5.6, 58], [6.5, 0.2, 0.3, -6.4, 46]
    ]
  };

  // ================================================================ before the game: it lies at anchor in the sunrise and turns, for ever
  const at = vec();
  function attract(dt) {
    st.attract += dt;
    const t = st.attract, tall = core.view.tall, sway = Math.sin(t * 0.045), rise = Math.sin(t * 0.038 + 1);
    if (tall) { cam.position.set(-50 + sway * 22, SEA + 96 + rise * 12, -110 + Math.cos(t * 0.033) * 18); at.set(-20, SEA + 214, -830); cam.fov = 58; }
    else { cam.position.set(-90 + sway * 32, SEA + 84 + rise * 12, -190 + Math.cos(t * 0.033) * 26); at.set(-26, SEA + 206, -830); cam.fov = 46; }
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    G.aside();
  }

  return {
    id: 'c12', own, targets, st, kit, C, rings, burners, brakes, stacks, calm, en, birds, gate, light: 'sunrise', help: 1.2, windMarks: 1, pause: 0.7, get cut() { return st.phase === 'calm' ? { n: calm.cut, seconds: calm.r } : { n: en.cut, seconds: en.r }; },
    get danger() { return st.danger; }, get stage() { return st.phase; },
    count(s) {
      const p = st.phase;
      s.targets = p === 'fires' ? FIRES.need : p === 'deep' ? HUNT.need : p === 'rings' ? 3 : 1;
      s.targetsLeft = p === 'fires' ? FIRES.need - st.out : p === 'deep' ? HUNT.need - st.down : p === 'rings' ? spun() : st.end >= 0 ? 0 : 1;
    },
    wind: (w) => 2.2 + Math.sin(w * 0.17 + 0.4) * 1.3 + Math.sin(w * 0.41) * 0.5, slowmo: () => lerp(1, 0.42, st.slow), pulse: (t) => st.phase === 'sun' && st.end < 0 ? G.beat(t) : 0, filmRate: () => S.cam === 'film' && st.phase === 'end' ? rate(en.r) : 1,
    story, aimTargets, hit, blocked, ride: (t) => t.kind === 'heart' ? LONG : t.kind === 'fire' && st.out === FIRES.need - 1 || t.kind === 'valve' && st.down === HUNT.need - 1 ? WIDE : t.kind === 'brake' && spun() === 1 ? BRAKE : null,
    move(w) {
      flying(w);
      pose(w);
      firesStep(w);
      deepStep(w);
      lightStep(w);
      birds.step(w);
      kit.step(w);
      moor.step(w);
      flags.step(S.wind);
      for (const b of bells) b.step(w);
    },
    begin(n) {
      Object.assign(st, { phase: ['fires', 'deep', 'rings', 'sun'][n], t: 0, danger: 0, slow: 0, end: -1, out: n ? FIRES.need : 0, vy: 0, down: n > 1 ? HUNT.need : 0, missed: 0, next: 0, late: 0, dive: n ? 99 : -1, deepT: 0, wait: 2.2, lurch: 0, leave: 0, open: 0, dark: 0, half: n > 1 ? 1 : 0, wetAt: null, light: null, at: null, shone: false, lastDown: 0 });
      Object.assign(en, { r: 0, t: 0, cut: -1, said: 0, burst: 0, hole: 0, wheel: null, crown: null });
      Object.assign(calm, { r: 0, cut: -1, said: 0, up: 0 });
      bits.length = 0;
      kit.clear();
      sea.clear();
      moor.reset();
      place.darken(0);
      place.hush = 0;
      place.valley?.show(0, HOLE);
      birds.on = false;
      place.bare = ['s1'];      // one of the rings will come to rest around this needle: nobody lives there today
      place.again = true;
      for (const k of ['n1', 'n2', 'n3', 'n4']) { if (!place.gone.has(k)) place.broken(k, true); place.pieces[k].forEach((q, i) => { q.mesh.visible = i === 0; }); }   // the ropes of c11 have pulled them down: only stumps are left
      for (const m of all) { m.userData.free = false; m.userData.lost = false; }
      C.set(...FAR);
      tilt.x = tilt.z = 0;
      burners.forEach((b, k) => { b.alive = !n; b.puff = k * 0.02; });
      rings.forEach((g) => Object.assign(g, { state: 'fast', a: g.i * 1.1, v: [FIRES.w, -0.20, 0.27][g.i] * (flip ? -1.2 : 1), amp: 0, gone: false }));
      for (const b of brakes) b.gone = false;
      for (const s of stacks) { s.state = 'off'; s.lean = 0; s.m.userData.lost = true; }
      if (n === 1) { C.y = SEA - 300; for (const m of all) m.userData.lost = true; for (let i = 0; i < 4; i++) { moor.list[i].loose = true; moor.ropes[i].gone = true; } }
      if (n > 1) {
        second();
        C.copy(sunAt(NEAR));
        for (let i = 0; i < 4; i++) { moor.list[i].loose = true; moor.ropes[i].gone = true; }
        for (const b of burners) b.m.userData.lost = true;
        place.darken(st.dark = 1);
        if (n > 2) { for (const g of rings) { g.state = 'swing'; g.t0 = S.w; g.amp = 1; g.v = 0; } G.loop('heart', 0.9); }
      } else dress();
      if (n < 3) G.stopLoop('heart', 0.1);
      for (const b of bells) b.reset(n > 0);
      pose(0);
      pose(0);
      moor.step(0);
    },
    remember() {},
    frame() {
      const t = S.focus, tall = core.view.tall, k = tall ? 1 : 0.8;
      if (st.phase === 'fires') return { y: G.gun.yawOf(C) * k, p: (tall ? 0.6 : 1.2) * RAD + (st.out >= FIRES.need ? G.gun.pitchOf(C) * 0.3 : 0) };
      if (st.phase === 'deep') return { y: (t && !t.hidden ? t.ay * 0.7 + (st.at ? G.gun.yawOf(st.at) * 0.3 : 0) : st.at ? G.gun.yawOf(st.at) : 0) * k, p: (tall ? -6.5 : -5) * RAD };
      return { y: G.gun.yawOf(C) * (tall ? 1 : 0.72), p: (tall ? 1.0 : 2.0) * RAD };
    },
    film(dt) { if (st.phase === 'calm') calmStep(dt); else { endStep(dt); endCam(en.r); } }, quiet: quietStep, attract, opening: { hero(t, P, K) { P.set(C.x - 128 + t * 12, C.y - 72 + t * 8, C.z + 186 - t * 6); K.copy(C); return core.view.tall ? 74 : 58; } },
    lamps(glow) {
      const w = S.w;
      if (st.half < 1 && !spike.userData.lost) {
        for (const b of burners) if (b.alive) { const k = (S.focus?.b === b ? 1.5 : 1) * (0.9 + 0.15 * Math.sin(w * 9 + b.k)); glow(V3.copy(b.p).setY(b.p.y + 5), 22, 6 * k, 2.4 * k, 0.6 * k, 8); }
        glow(V3.set(0, 150, 0).applyQuaternion(root).add(C), 16, 3.2, 1.8, 0.7, 6);
        glow(V3.set(0, 0, 0).applyQuaternion(root).add(C), 34, 3.0, 1.3, 0.4, 10);
      }
      for (const s of stacks) if (s.state === 'up' && s.hot && s.y > -60) { const k = (S.focus?.s === s ? 1.5 : 1.1) * (0.85 + 0.2 * Math.sin(w * 8)); glow(s.top, 20, 5.5 * k, 2.1 * k, 0.55 * k, 8); }
      if (st.half > 0 && !en.burst) {
        for (const b of brakes) if (b.g.state === 'fast' && !b.m.userData.lost && burning(b.g)) { const k = S.focus?.b === b ? 1.5 : 0.9; glow(b.p, 17, 5 * k, 1.8 * k, 0.45 * k, 7); }
        const beat = st.phase === 'sun' ? G.beat(S.t) : 0.3, o = st.open;
        glow(C, 44 + 26 * beat, 5.5 + 2 * beat, 2.0 + 0.8 * beat, 0.6, 16);
        const near = S.cam === 'flight' ? 0.22 * sstep(60, 420, cam.position.distanceTo(C)) : 1;   // beside the bullet it would drown everything
        if (o > 0.02) { glow(C, 80 + 130 * o, 9 * o * near, 6.0 * o * near, 3.2 * o * near, 30); glow(C, 30, 13 * o * near, 10 * o * near, 6 * o * near, 12); }   // the sun shines through
      }
    },
    look(visible) {
      for (const m of all) { const o = m.userData; visible(m, !o.lost, o.size * 1.6, 0.9 * o.size / 100); }
      for (const g of rings) if (g.m.visible && st.half > 0) g.m.geometry = g.m.userData.near;
    },
    shadowAt(out) {
      if (st.phase === 'deep') { const s = stacks.find((q) => q.state !== 'off'); if (s) { out.copy(s.top).y -= 34; return 60; } out.set(0, SEA, -700); return 60; }
      out.copy(C);
      return st.half > 0 ? 172 : 186;
    },
    sounds() {
      const near = st.phase === 'deep' ? 0.25 : keep.userData.lost && st.half < 1 ? 0 : st.half > 0 && !en.burst ? 0.75 : en.burst ? 0 : 0.5;
      return { ...place.sounds(), 'needles-crown': [near * (1 - (place.hush || 0)), st.half > 0 ? 0.72 : st.phase === 'deep' ? 0.6 : 1, G.pan(C) * 0.5] };
    },
    dispose() {
      for (const k of ['needles-crown', 'heart']) G.stopLoop(k, 0.3);
      place.bare = null;
      for (const k of ['n1', 'n2', 'n3', 'n4']) if (place.gone.has(k)) place.broken(k, false);
      kit.clear();
      sea.clear();
      place.darken(0);
      place.hush = 0;
      place.valley?.show(0, HOLE);
      own.dispose();
    },
  };
}
