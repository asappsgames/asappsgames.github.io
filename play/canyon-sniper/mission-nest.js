// c8, the nest. Dusk over the same lake. A great comb hangs in the giant tree, and its small machines fly like one creature.
// 1 leaders: four bands sweep through the ravine, and each follows one white light. Find it, hit it, and the whole band goes out. Now and then a band comes for the rifle.
// 2 locks: the rest lies like a veil around the nest and catches every bullet. The old stone lamps call it away: ring one, and while the swarm is there the four locks are free.
// 3 serpent: the swarm winds through the ravine as one long serpent with three bright knots. They follow each other on the same way: wait at one place. A cut takes away everything behind it.
// 4 bird: the nest is loose, and the swarm stands up as one giant bird. Its heart shows only while its wings are high.
// Files: ravine/nest.bin (make_nest.py), ravine/digger.bin (what is left of the digger of c7).
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { SMOKE, SPRAY, STONE } from './fx.js';
import { SHORT } from './flight.js';
import { TIP, createMachine } from './digger.js';
import { BELLS } from './ravine.js';
import { BAND, BIRD, DEAD, FALL, FLOAT, LURE, SHELL, createSwarm } from './swarm.js';

const HANG = [116, 487, -469], SPEED = 27, DIVE = 8.5, COME = 27, PATIENCE = 78, COIL = 34, ROUNDS = 58;   // where the nest hangs; metres a second of a band; seconds until a band reaches the rifle; seconds the bird needs; seconds until the nest is ready without being asked; metres a second of the serpent; seconds until it strikes
const STEAM = [0.55, 0.58, 0.57];

export function createNest(G, { nest: pack, digger: wreck }) {
  const { S, fx, core, metals, play, R, cam } = G, own = core.scope(), place = G.place, { hill, road, waters, jungle, ground } = place, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const V3 = vec(), V4 = vec(), A1 = vec(), B1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), ONE = vec(1, 1, 1), info = pack.js;
  own.pack(pack);
  own.pack(wreck);
  const st = { phase: '', t: 0, danger: 0, slow: 0, attract: 0, fallen: -1, dive: 0, away: 0, cover: 0, called: 0, late: 0, uses: [0, 0, 0], cool: [0, 0, 0], open: 0, k: 0, passed: 0 }, FLIP = !!G.level.flip, HEARS = () => G.hand?.noise ?? 1;   // a quiet rifle is noticed later

  // ================================================================ palettes: dark bronze for the nest
  const plain = metals.metal(own, {}), kit = plain.uniforms.uKit.value.map((m) => m.clone()), paint = (i, hex, metal, rough) => { const c = new THREE.Color(hex); kit[i].set(c.r, metal, 0, c.g, rough, 0, c.b, 0, 0); };
  paint(2, '#3b2a1a', 0.35, 0.40); paint(10, '#1c1512', 0, 0.6); paint(11, '#e8dfc6', 0, 0.35); paint(9, '#8a5a30', 0.9, 0.42);
  const uKit = { value: kit };
  plain.uniforms.uKit = uKit;
  const beeMat = metals.metal(own, {});
  beeMat.uniforms.uKit = uKit;

  // ================================================================ the nest: a skeleton that hangs and swings
  const nest = metals.skeleton(own, pack, ['nest', 'nest_far'], info.pieces, {});
  nest.mat.uniforms.uKit = uKit;
  nest.mat.uniforms.uSand.value = 0.15;
  own.shadowOf(nest.caster(pack.geo.nest_far));
  nest.meshes.forEach((m, i) => { const f = m.onBeforeRender; m.onBeforeRender = (r, s, eye) => { f(); m.geometry.setDrawRange(0, eye === cam ? (m.userData.main ? Infinity : 0) : i ? Infinity : 0); }; });   // the mirror of the lake shows the plain one
  const id = {};
  info.pieces.forEach((p, i) => { if (p) id[p.name] = i; });
  const N = { p: vec(...HANG), q: new THREE.Quaternion(), sx: 0, sz: 0, vx: 0, vz: 0, drop: 0, v: vec(), w: vec(), claw: [], loose: [] }, CLAWS = info.claws.map((p) => vec(...p)), HEART = vec(...info.heart), CENTRE = vec(0, -36, 0);
  const inNest = (p, out) => out.copy(p).applyMatrix4(nest.root);
  function nestStand(w) {
    if (!N.falling) {
      const h = Math.min(w, 0.05);
      N.vx += (-N.sx * 1.1 - N.vx * 0.28 + S.wind * 0.0012) * h; N.vz += (-N.sz * 1.1 - N.vz * 0.28) * h;
      N.sx += N.vx * h; N.sz += N.vz * h;
      N.q.setFromEuler(E3.set(N.sz, Math.sin(S.w * 0.11) * 0.05, N.sx, 'YXZ'));
      N.p.set(HANG[0], HANG[1] - N.drop, HANG[2]);
    }
    nest.root.compose(N.p, N.q, ONE);
    for (let k = 0; k < 5; k++) { const a = (k * 72 + 18) * RAD; Q1.setFromAxisAngle(V3.set(Math.sin(a), 0, -Math.cos(a)), -st.open * 1.25); nest.bone(id['petal' + k], V4.set(Math.cos(a), 0.5, Math.sin(a)).multiplyScalar(st.open * 7), Q1); }
    for (const o of N.loose) nest.bone(o.i, o.p, o.q);
  }
  /** a piece lets go: it falls away from the nest (in the nest's own space) */
  function letGo(name, v) { N.loose.push({ i: id[name], p: vec(), q: new THREE.Quaternion(), v: v.clone(), w: vec(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).multiplyScalar(1.6) }); }
  function looseStep(w) {
    for (const o of N.loose) { o.v.y -= 9.81 * w; o.p.addScaledVector(o.v, w); const s = o.w.length(); o.q.premultiply(Q1.setFromAxisAngle(V3.copy(o.w).divideScalar(s), s * w)); if (o.p.y < -900) o.v.set(0, 0, 0); }
  }

  // ================================================================ the swarm and its leaders
  const swarm = createSwarm(G, own, pack, { mat: beeMat, waters });
  const loop = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => vec(...p)), true, 'centripetal'); c.arcLengthDivisions = 240; return { c, L: c.getLength() }; };
  const LOOPS = [
    loop([[-40, 330, -520], [60, 390, -600], [190, 380, -760], [70, 350, -930], [-130, 320, -900], [-210, 280, -700]]),
    loop([[30, 440, -350], [170, 420, -400], [250, 380, -620], [120, 340, -720], [-30, 380, -560]]),
    loop([[-70, 410, -380], [-200, 350, -500], [-250, 300, -690], [-110, 330, -780], [10, 400, -590]]),
    loop([[0, 300, -470], [110, 330, -560], [150, 420, -700], [20, 450, -820], [-120, 400, -720], [-90, 320, -560]])
  ];
  const OVER = [vec(-3, 455.5, -16), vec(1, 471, 26), vec(70, 520, -40)];
  const PAST = 128, behind = (o, ago, out) => { const n = o.past.length, q = Math.min(ago * 30, n - 3), a = q | 0, f = q - a; return out.copy(o.past[(o.head - a + 2 * n) % n]).lerp(o.past[(o.head - a - 1 + 2 * n) % n], f); };   // where something was so many seconds ago
  const leaders = LOOPS.map((lp, i) => {
    const m = metals.machine(own, pack, 'leader', plain), past = Array.from({ length: PAST }, () => vec());
    Object.assign(m.userData, { i, lp, t: i * 9 + 3, dive: -1, from: vec(), alive: true, pos: vec(), vel: vec(), q: new THREE.Quaternion(), sand: 0.05, past, head: 0, acc: 0, heat: 1.2 });
    swarm.lead[i].at = (ago, out) => behind(m.userData, ago, out);
    return m;
  });
  /** where a leader is, T seconds from now */
  function leaderAt(o, T, out) {
    const t = o.t + T;
    o.lp.c.getPointAt(((t * SPEED / o.lp.L) % 1 + 1) % 1, out);
    out.y += Math.sin(t * 0.9 + o.i) * 7;
    if (o.dive < 0) return out;
    const k = (o.dive + T) / DIVE;
    if (k < 1) { const e = sstep(0, 0.45, k), u = clamp(k, 0, 1); V4.copy(o.from).lerp(OVER[0], u ** 1.25); V4.x += Math.sin(u * Math.PI) * (o.i - 1) * 46; V4.y += Math.sin(u * Math.PI) * 26; return out.lerp(V4, e); }
    const j = k - 1;
    if (j < 0.16) return out.copy(OVER[0]).lerp(OVER[1], j / 0.16);
    return out.lerp(V4.copy(OVER[1]).lerp(OVER[2], sstep(0.16, 0.5, j)), 1 - sstep(0.3, 0.75, j));
  }
  const remember = (o, w) => { for (o.acc += w; o.acc >= 1 / 30; o.acc -= 1 / 30) { o.head = (o.head + 1) % o.past.length; o.past[o.head].copy(o.pos); } };
  // ---------------------------------------------------------------- the serpent: one way for all, three knots on it. The way never leads behind the great tree
  const WAY = loop([[70, 380, -430], [20, 440, -560], [-80, 500, -680], [-200, 430, -700], [-240, 350, -560], [-160, 400, -400], [-70, 446, -250], [20, 466, -190], [96, 440, -270], [86, 396, -370], [20, 330, -480], [-80, 300, -600], [-20, 360, -660], [60, 420, -630]]), KNOTS = [1.5, 3.4, 5.6], snake = { t: 0, acc: 0, head: 0, past: Array.from({ length: 256 }, () => vec()), pos: vec(), knots: [] };
  swarm.lead[swarm.SNAKE].at = (ago, out) => behind(snake, ago, out);
  const wayAt = (t, out) => WAY.c.getPointAt(((t * COIL / WAY.L) % 1 + 1) % 1, out);
  function snakeStart() { for (const m of leaders) G.deaths.whole(m);
    snake.t = 0; snake.acc = 0; snake.head = 255;
    for (let k = 0; k < 256; k++) wayAt(-(255 - k) / 30, snake.past[k]);
    snake.knots = [true, true, true];
    swarm.line(true);
    swarm.fill(BAND, (i, out) => inNest(V3.set((R() - 0.5) * 20, -46 - R() * 14, (R() - 0.5) * 20), out), (i) => swarm.mode[i] === DEAD || swarm.mode[i] >= FALL);
    swarm.order(BAND);
  }
  function snakeStep(w) { snake.t += w; wayAt(snake.t, snake.pos); snake.pos.y += Math.sin(snake.t * 1.3) * 5; remember(snake, w); leaders.forEach((m, k) => { if (k < 3 && snake.knots[k]) { const o = m.userData; behind(snake, KNOTS[k], o.pos); behind(snake, KNOTS[k] - 0.12, V3); Q2.setFromUnitVectors(V4.set(0, 0, -1), V3.sub(o.pos).normalize()); o.q.slerp(Q2, 1 - Math.exp(-7 * w)); metals.put(m, o.pos, o.q, 7.5); } }); }
  const knots = () => snake.knots.reduce((n, k) => n + (k ? 1 : 0), 0);
  function leadersStep(w) {
    for (const m of leaders) {
      const o = m.userData;
      if (!o.alive) continue;
      o.t += w * (1 + 0.16 * (LOOPS.length - banding()));   // the fewer are left, the wilder they fly
      if (o.dive >= 0) {
        const was = o.dive;
        o.dive += w;
        if (was < DIVE * 0.985 && o.dive >= DIVE * 0.985) sweep();
        if (o.dive > DIVE * 1.76) o.dive = -1;
      }
      V3.copy(o.pos);
      leaderAt(o, 0, o.pos);
      if (w > 0) o.vel.copy(o.pos).sub(V3).divideScalar(w);
      Q2.setFromUnitVectors(V3.set(0, 0, -1), V4.copy(o.vel).normalize());
      o.q.slerp(Q2, 1 - Math.exp(-7 * w));
      metals.put(m, o.pos, o.q, 6.4);
      remember(o, w);
    }
  }
  const banding = () => leaders.reduce((n, m) => n + (m.userData.alive ? 1 : 0), 0);
  /** a band sweeps over the ledge */
  function sweep() {
    if (!S.play || st.phase !== 'leaders') return;
    st.passed++;
    S.breath = 0;
    G.kick(-6, 8);
    G.penalty('buzzed');
    play('swarm', { volume: 0.9, rate: 1.6 });
    if (st.passed >= 4) lose('swarm');
  }

  // ================================================================ stone lamps
  const spotOf = (x, z) => vec(x, ground(x, z) + 0.6, z), front = hill.world(vec(...hillFront(48.5, 24)), vec());
  function hillFront(out, side) { const f = [-0.9656, -0.2603]; return [f[0] * out - f[1] * side, 208, -92 + f[1] * out + f[0] * side]; }
  const LAMPS = [road.at(150, 6, road.y, vec()), spotOf(-322, -520), front], lamps = LAMPS.map((p, k) => {
    const m = metals.machine(own, pack, 'lamp', plain);
    Object.assign(m.userData, { pos: p, sand: 0, seed: k * 0.3, heat: 0.25, light: 0, crystal: p.clone().add(vec(0, 9.4 * 1.25, 0)) });
    metals.put(m, p, Q1.setFromAxisAngle(YUP, k * 1.1), 1.25);
    return m;
  });
  // what is left of the digger: its drill stands in the shallow water like a monument
  const M = createMachine(G, own, wreck, road), drillAt = core.view.tall ? vec(-62, 13, -545) : vec(-20, 13, -560);
  {
    M.reset(0);
    for (const p of M.info.pieces) if (p && p.name !== 'drill') M.D.gone.add(p.name);
    M.D.held = true;
    const g = { p: vec(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, 0.35, 0, 'YXZ')) };
    g.p.copy(drillAt).sub(V3.set(0, M.info.axis, -TIP + 4).applyQuaternion(g.q));
    Object.assign(M.groups, { hull: g, front: g, drill: g, tail: g, back: g });
    M.D.spin = 0.4;
    M.stand();
    M.ship.mat.uniforms.uHeat.value = 0.05;
    M.ship.mat.uniforms.uSand.value = 1.2;
  }

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const tLead = leaders.map((m, k) => target({ kind: 'leader', m, r: 4.0, view: 22, rank: 1 + k * 0.1, rate: 1.3, slow: 1.0, worth: 170, follow: (T, out) => leaderAt(m.userData, T, out) }));
  const tLamp = lamps.map((m, k) => target({ kind: 'lamp', k, m, r: 2.6, view: 22, rank: 1 + k * 0.1, rate: 1.0, slow: 0.8, worth: 40, sound: 'disc' }));
  const tClaw = CLAWS.map((p, k) => target({ kind: 'lock', k, r: 2.7, view: 20, rank: 3 + k * 0.1, rate: 0.9, slow: 0.7, worth: 130, guard: () => st.cover > 0.30 }));
  const tKnot = KNOTS.map((l, k) => target({ kind: 'knot', k, r: 4.2, view: 24, rank: 1 + (FLIP ? k : 2 - k) * 0.1, rate: 1.2, slow: 0.9, worth: 130, follow: (T, out) => behind(snake, Math.max(0, l - T), out) }));
  const tHeart = target({ kind: 'queen', r: 6.0, view: 44, rank: 0.5, ring: 0.8, slow: 1.2, worth: 250, guard: (T) => openAt(T) < 0.45, follow: (T, out) => birdAt(st.k + T / COME, out) });
  // golden bells: where the digger came out of the wall, on a pillar beside the great fall, and somebody has hung one on the head of the sleeping hill
  const bells = [BELLS.tunnel, BELLS.falls, hill.world(vec(0, 228.4, -246), vec()).toArray()].map((p, i) => G.bell(own, p, i)), targets = [...tLead, ...tLamp, ...tClaw, ...tKnot, tHeart, ...bells.map((b) => b.target)];
  const locks = () => tClaw.reduce((n, t) => n + (N.claw[t.k] ? 1 : 0), 0);
  function aimTargets() {
    const ph = st.phase, away = st.cover < 0.30;
    for (const t of tLead) { const o = t.m.userData; t.on = S.play && ph === 'leaders' && o.alive && !(o.dive > DIVE * 0.94) && st.t > 0.6; t.pos.copy(o.pos); t.vel.copy(o.vel); t.rank = o.dive >= 0 ? 0.5 : 1 + t.m.userData.i * 0.1; }
    for (const t of tLamp) { t.on = S.play && ph === 'locks' && st.t > 1.6 && st.cool[t.k] <= 0 && locks() > 0; t.pos.copy(t.m.userData.crystal); t.rank = away ? 4 + t.k * 0.1 : 1 + t.k * 0.1 + st.uses[t.k]; }
    for (const t of tClaw) { t.on = S.play && ph === 'locks' && st.t > 1.6 && !!N.claw[t.k]; inNest(CLAWS[t.k], t.pos); t.rank = away ? 0.5 + t.k * 0.1 : 6 + t.k * 0.1; }
    for (const t of tKnot) { t.on = S.play && ph === 'serpent' && snake.knots[t.k] && st.t > 4.5; behind(snake, KNOTS[t.k], t.pos); behind(snake, KNOTS[t.k] - 0.1, t.vel).sub(t.pos).multiplyScalar(10); }
    tHeart.on = S.play && ph === 'bird' && st.k > 0.10 && st.k < 0.985;
    tHeart.pos.copy(swarm.bird.p);
    tHeart.vel.copy(B.v);
  }

  // ================================================================ the giant bird
  const FLIGHT = new THREE.CatmullRomCurve3([[116, 440, -469], [120, 520, -560], [10, 540, -720], [-170, 470, -760], [-210, 400, -610], [-110, 410, -480], [-20, 436, -400], [6, 446, -300], [4, 450, -190], [0, 452, -70]].map((p) => vec(...p)), false, 'centripetal'), B = { v: vec(), q: new THREE.Quaternion(), flap: 0 }, BEAT = 2.7;
  const birdAt = (k, out) => FLIGHT.getPoint(clamp(k, 0, 1) ** 0.92, out), openOf = (flap) => sstep(0.05, 0.75, Math.sin(flap)), openAt = (T) => openOf(B.flap + T * TAU / BEAT);
  function birdStep(w) {
    const b = swarm.bird;
    B.flap += w * TAU / BEAT;
    birdAt(st.k, b.p);
    birdAt(st.k + 0.012, V3).sub(b.p);
    if (V3.lengthSq() < 1e-4) V3.set(0, 0, 1);
    B.v.copy(V3).multiplyScalar(1 / (0.012 * COME));
    const yaw = Math.atan2(-V3.x, -V3.z), pitch = Math.asin(clamp(V3.y / V3.length(), -0.5, 0.5)) * 0.7;
    birdAt(st.k + 0.05, V4).sub(b.p);
    const turn = Math.atan2(V3.x * V4.z - V3.z * V4.x, V3.x * V4.x + V3.z * V4.z);
    // it rears up as it comes: then one sees the whole spread of its wings
    Q1.setFromEuler(E3.set(pitch + lerp(0.42, 1.02, sstep(0.36, 0.62, st.k)), yaw, clamp(-turn * 1.4, -0.7, 0.7), 'YXZ'));
    B.q.slerp(Q1, 1 - Math.exp(-2.4 * w));
    b.q.copy(B.q);
    b.p.y += Math.sin(B.flap + 0.6) * -5;
    b.flap = B.flap;
    b.open = openOf(B.flap);
    b.span = 104 * sstep(0, 0.12, st.k) + 12;
  }

  // ================================================================ hits
  const flashAt = (p, r, c) => fx.flash(p.x, p.y, p.z, r, c), AMBER = [9, 4.0, 0.9], COLD = [3, 7.5, 9];
  // How they end (deaths.js). A band: like rain, like a firework, like a fountain, or its lights go out one after the other; its leader may fly on burning for a while. A claw: it breaks, a spring jumps out of it, it
  // flies up, or it swings the whole nest
  const BANDS = { heart: ['rain', 'shell'], side: ['comet'], top: ['fountain'], low: ['fade'] }, CLAW = { heart: ['break', 'spring'], side: ['swing'], top: ['cork'], low: ['break'] };
  function hitLeader(m, dir, t) {
    const o = m.userData, p = o.pos.clone(), dived = o.dive > DIVE * 0.4;
    o.alive = false;
    fx.burst(p, V4.copy(o.vel).multiplyScalar(0.4).clone(), { n: 90, speed: 40, size: 0.10, fire: 9, scale: 1.4, dark: 4, cold: 1 });
    fx.debris([1, 1, 5], 16, p, V4.copy(o.vel).multiplyScalar(0.4).clone(), 22, 1.0, 9);
    flashAt(p, 130, [8, 7, 5]);
    fx.shock(p, 0.016);
    // the whole band loses its will: a chain of a few hundred
    const D = G.deaths, way = D.way('band', BANDS, t), n = swarm.end(way, (i) => swarm.band[i] === o.i && swarm.mode[i] === BAND, p);
    if (way === 'comet' || way === 'fade') D.part(m, { v: o.vel.clone().multiplyScalar(way === 'comet' ? 0.9 : 0.4), g: way === 'comet' ? 4 : 9.81, r: 2, trail: way === 'comet' ? 'fire' : 'thin', k0: 1.1, burns: 6, land: (b, hard, wet) => { if (!wet) D.pop(b.p, V3.set(0, 6, 0), 1); D.end(b); } });
    else D.brass(p, o.vel, 3, 1.2);
    if (way === 'shell') D.peony(p, o.vel, { n: 120, speed: 46, w: 0.16, cold: 1 });
    G.emit('bonus', { kind: 'chain', n, points: 0 });
    G.bonus('chain', 1);
    if (dived) G.bonus('extra', 1);
    play('burst', { volume: 0.7, rate: 1.4, delay: G.later(p) * 0.4, pan: G.pan(p) });
    play('rain', { volume: 0.8, rate: 1.1, delay: 0.7, pan: G.pan(p) });
  }
  function hitLamp(t) {
    const o = t.m.userData, k = t.k;
    o.light = 1;
    st.uses[k]++;
    st.cool[k] = 15;
    st.called = 0;
    st.lamp = k;
    swarm.lure.copy(o.crystal);
    swarm.order(LURE);
    const c = o.crystal;
    flashAt(c, 90, COLD);
    fx.shock(c, 0.014);
    for (let i = 0; i < 50; i++) { const a = R() * TAU, s = 6 + R() * 16; fx.spark(c.x, c.y, c.z, Math.cos(a) * s, 4 + R() * 16, Math.sin(a) * s, 0.8 + R(), 0.09, 1); }
    waters.ring(c.x, c.z, 0.5, 50);
    play('disc', { volume: 0.55, rate: [1.5, 1.7, 1.34][k], delay: G.later(c) * 0.4, pan: G.pan(c) });
    G.hintDone('lure');
    G.hint('locks');
  }
  function hitLock(t) {
    const p = t.pos.clone();
    N.claw[t.k] = false;
    const D = G.deaths, way = D.way('claw', CLAW, t);
    letGo('claw' + t.k, V3.set(CLAWS[t.k].x * (way === 'cork' ? 0.3 : 0.7), way === 'cork' ? 34 : 9, CLAWS[t.k].z * 0.7));
    if (way === 'spring') { D.spring(p, vec(CLAWS[t.k].x * 1.2, 0, 14), 3.2); D.brass(p, vec(0, 10, 4), 4, 1.3); }
    else if (way === 'cork') D.jet(() => p, vec(0, 1, 0.2), { sec: 1.6, k: 1.3 });
    else if (way === 'swing') { N.vx += CLAWS[t.k].x * 0.022; N.vz += -CLAWS[t.k].z * 0.018; play('cable', { volume: 0.7, rate: 0.75, pan: G.pan(p) }); D.fling('ring', p, vec(CLAWS[t.k].x * 1.4, 12, 9), { k: 2.2, bounce: 0.5 }); }
    fx.burst(p, vec(0, 4, 6), { n: 110, speed: 40, size: 0.13, fire: 7, scale: 0.95, dark: 0 });
    fx.debris([1, 2, 1], 18, p, vec(0, 6, 8), 22, 1.2, 10);
    flashAt(p, 100, AMBER);
    N.vx += CLAWS[t.k].x * 0.010; N.vz += -CLAWS[t.k].z * 0.008;
    play('burst', { volume: 0.9, rate: 0.95, delay: G.later(p) * 0.5, pan: G.pan(p) });
    play('groan', { volume: 0.6, rate: 1.25, delay: 0.3, pan: G.pan(p) });
    if (locks() === 3) G.hintDone('locks');
  }
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    if (t.kind === 'leader') return hitLeader(t.m, dir, t);
    if (t.kind === 'lamp') return hitLamp(t);
    if (t.kind === 'lock') return hitLock(t);
    if (t.kind === 'knot') {
      // a cut: everything behind the knot falls, with the knots that are in it
      const p = t.pos.clone(), l = KNOTS[t.k];
      for (let k = t.k; k < 3; k++) if (snake.knots[k]) { snake.knots[k] = false; if (k > t.k) { G.bonus('chain', 1); flashAt(behind(snake, KNOTS[k], A1), 80, [8, 7, 5]); } }
      fx.burst(p, vec(), { n: 90, speed: 44, size: 0.10, fire: 9, scale: 1.4, dark: 3, cold: 1 });
      fx.shock(p, 0.018);
      flashAt(p, 130, [8, 7, 5]);
      swarm.end(G.deaths.way('band', BANDS, t), (i) => swarm.mode[i] === BAND && swarm.late[i] > l - 0.25, p);
      play('burst', { volume: 0.7, rate: 1.4, delay: G.later(p) * 0.4, pan: G.pan(p) });
      play('rain', { volume: 0.8, rate: 1.0, delay: 0.7, pan: G.pan(p) });
      return;
    }
    endBird();
  }
  /** the veil has caught the bullet */
  function blocked(t, dir, p) {
    let n = 5;
    swarm.drop((i) => n > 0 && Math.hypot(swarm.p[i * 3] - p.x, swarm.p[i * 3 + 1] - p.y, swarm.p[i * 3 + 2] - p.z) < 16 && n-- > 0, p, 16);
    fx.burst(p, V3.copy(dir).multiplyScalar(-6).clone(), { n: 40, speed: 26, size: 0.08, fire: 3, scale: 0.8, dark: 2 });
    flashAt(p, 40, AMBER);
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; }, calm = () => !G.flight.fl.on && G.flight.fl.after < 0;
  function story(dt) {
    st.t += dt;
    st.slow = damp(st.slow, st.phase === 'bird' && st.fallen < 0 && st.k > 0.5 ? 1 : 0, 2, dt);
    if (!S.play) return;
    const flow = dt * S.flow, ph = st.phase;
    if (ph === 'leaders') {
      if (st.t > 1.0) G.hint('leader');
      if (banding() < 3) G.hintDone('leader');
      st.dive += flow * HEARS();
      st.danger = clamp(Math.max(st.passed / 4, ...leaders.map((m) => m.userData.alive && m.userData.dive > 0 && m.userData.dive < DIVE ? 0.25 + 0.6 * m.userData.dive / DIVE : 0)), 0, 1);
      if (st.dive > 14 && banding()) {
        st.dive = 3 + 2 * (LOOPS.length - banding());
        const o = leaders.map((m) => m.userData).filter((q) => q.alive && q.dive < 0).sort((a, b) => a.pos.distanceTo(G.gun.EP) - b.pos.distanceTo(G.gun.EP))[0];
        if (o) { o.dive = 0; o.from.copy(o.pos); play('swarm', { volume: 0.4, rate: 1.25, pan: G.pan(o.pos) }); G.hint(G.gun.inp.mouse ? 'breath' : 'cancel'); }
      }
      if (!banding() && calm() && st.t > 1) {
        go('locks');
        G.checkpoint(1);
        G.hintDone('breath'); G.hintDone('cancel');
        G.hint('lure');
        pour();
        st.late = 0;
      }
    } else if (ph === 'locks') {
      st.open = damp(st.open, st.t < 4 ? 1 : 0.15, 1.6, dt);
      st.late += flow * HEARS();
      st.danger = clamp(st.late / PATIENCE, 0, 1);
      for (let k = 0; k < 3; k++) st.cool[k] = Math.max(0, st.cool[k] - flow);
      if (st.called >= 0) {
        st.called += flow;
        const far = swarm.lure.distanceTo(V3.set(...HANG)), stay = far / 74 + (FLIP ? 1.6 : 2.3) * 0.86 ** (st.uses[st.lamp] - 1);
        if (st.called > stay) { st.called = -1; swarm.order(SHELL); }
      }
      if (st.late > PATIENCE) return lose('swarm');
      if (!locks() && calm()) {
        go('serpent');
        G.checkpoint(2);
        G.hintDone('locks');
        G.hint('serpent');
        st.late = 0;
        fallLoose();
        snakeStart();
      }
    } else if (ph === 'serpent') {
      st.late += flow;
      st.danger = clamp(st.late / ROUNDS, 0, 1);
      if (knots() < 3) G.hintDone('serpent');
      if (st.late > ROUNDS) return lose('swarm');
      if (!knots() && calm()) {
        go('bird');
        G.checkpoint(3);
        G.hint('heart');
        rise();
      }
    } else if (ph === 'bird') {
      st.k += flow / COME;
      st.danger = clamp(st.k, 0, 1);
      if (st.k >= 1) { G.stopLoop('heart', 1); lose('swarm'); }
    }
  }
  /** the nest opens and everything that is left pours out of it */
  function pour() {
    swarm.fill(SHELL, (i, out) => inNest(V3.set((R() - 0.5) * 12, -50 - R() * 14, (R() - 0.5) * 12), out), (i) => swarm.mode[i] === DEAD || swarm.mode[i] >= FALL);
    st.called = -1;
    play('swarm', { volume: 0.8, rate: 0.9, pan: 0.3 });
    play('groan', { volume: 0.4, rate: 1.4 });
  }
  /** all four locks are gone: the last cable takes the weight */
  function fallLoose() { N.want = 15; N.vx += 0.10; play('cable', { volume: 0.8, rate: 0.8 }); play('groan', { volume: 0.7, rate: 1.1 }); }
  /** the swarm stands up */
  function rise() {
    swarm.line(false);
    swarm.fill(BIRD, (i, out) => inNest(V3.set((R() - 0.5) * 20, -46 - R() * 14, (R() - 0.5) * 20), out), (i) => swarm.mode[i] === DEAD || swarm.mode[i] >= FALL);
    swarm.order(BIRD);
    st.k = 0;
    B.flap = 0;
    birdAt(0, swarm.bird.p);
    play('wake', { volume: 0.6, rate: 1.5 });
    G.loop('heart', 0.8);
  }
  function lose(why) {
    if (st.phase === 'lost') return;
    go('lost');
    for (const m of leaders) if (m.userData.alive) { m.userData.dive = Math.max(m.userData.dive, DIVE * 0.5); }
    if (banding()) swarm.order(BAND, (i) => leaders[swarm.band[i]].userData.alive);
    else if (why === 'bullets') swarm.order(SHELL);
    else { swarm.lure.set(0, 452, -14); swarm.order(LURE); }
    play('swarm', { volume: 1, rate: 1.3 });
    G.fail(why);
  }

  // ================================================================ the end: the stars fall
  const wk = { real: 0, t: 0, cut: -1, said: 0, base: vec(), to: vec(), R: 0, tail: 0 }, look = vec(), T = { chain: 2.8, hit: 0 };
  function endBird() {
    S.cam = 'film';
    S.play = false;
    go('stars');
    G.finish();
    st.fallen = 0;
    Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0, R: 0, tail: 0 });
    wk.base.copy(cam.position);
    wk.to.copy(swarm.bird.p);
    G.stopLoop('heart', 0.3);
    const p = wk.to;
    fx.shock(p, 0.04);
    fx.flash(p.x, p.y, p.z, 240, [12, 9, 5], 0.28);
    fx.burst(p, V3.copy(B.v).multiplyScalar(0.3).clone(), { n: 180, speed: 70, size: 0.16, fire: 12, scale: 2.2, dark: 0 });
    for (let i = 0; i < 80; i++) { const a = R() * TAU, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), s = 30 + R() * 50; fx.spark(p.x, p.y, p.z, Math.cos(a) * q * s, u * s + 8, Math.sin(a) * q * s, 1.4 + R() * 1.6, 0.16, 1); }
    play('disc', { volume: 0.8, rate: 1.25 });
    play('burst', { volume: 1, rate: 0.6, delay: 0.05 });
    play('rain', { volume: 1, rate: 0.85, delay: 0.8 });
  }
  const rate = (r) => r < 1.1 ? lerp(0.10, 0.34, r / 1.1) : lerp(0.34, 1, sstep(1.1, 2.1, r));
  const cue = (n, t, f) => { if (wk.said === n && wk.t >= t) { wk.said++; f(); } };
  function film(dt) {
    const r = wk.real += dt, w = dt * rate(r), t = st.fallen = wk.t += w;
    // the light of the heart runs outwards; whom it reaches turns white and falls
    wk.R += w * (34 + 46 * t);
    swarm.uTone.value = damp(swarm.uTone.value, 1, 2.2, w);
    swarm.drop((i) => { const k = i * 3; return Math.hypot(swarm.p[k] - wk.to.x, swarm.p[k + 1] - wk.to.y, swarm.p[k + 2] - wk.to.z) < wk.R * (0.7 + 0.3 * ((i * 0.37) % 1)); }, wk.to, 26);
    let n = 0;
    cue(n++, 0.9, () => { place.startle(-40, 240, -600); });
    cue(n++, T.chain, () => { play('cable', { volume: 0.9, rate: 0.7 }); N.falling = true; N.v.set(-11.5, 2, -4.6); N.w.set(0.10, 0.22, 0.13); jungle.uRing.value.set(HANG[0] + 60, HANG[2] + 20, 30, 0.2); inNest(V3.set(0, 0, 0), A1); fx.burst(A1, vec(), { n: 60, speed: 30, fire: 4, scale: 1, dark: 2 }); });
    if (N.falling) nestFall(w);
    filmCam(r, t, dt);
    if (T.hit && t > T.hit + 1.9) {
      S.cam = 'quiet';
      go('quiet');
      qt.t = 0;
      S.kick = S.kickV = 0;
    }
  }
  function nestFall(w) {
    if (N.wet) {
      N.p.y -= w * 6 * Math.exp(-(wk.t - T.hit) * 0.3);
      N.sink = (N.sink || 0) + w;
      const k = Math.max(0, 1 - N.sink / 9);
      nest.mat.uniforms.uHeat.value = 1.4 * k;
      if (N.sink < 5) fx.flash(N.p.x - 6, 6, N.p.z, 190, [7.5 * k * k, 3.6 * k * k, 0.9 * k * k]);   // the comb still shines under the water
      return;
    }
    N.v.y -= 15.5 * w;
    N.p.addScaledVector(N.v, w);
    const s = N.w.length();
    N.q.premultiply(Q1.setFromAxisAngle(V3.copy(N.w).divideScalar(s), s * w));
    if ((wk.tail -= w) < 0) {
      wk.tail = 0.045;
      inNest(V3.set((R() - 0.5) * 26, -10 - R() * 44, (R() - 0.5) * 26), A1);
      fx.blow(A1.x, A1.y, A1.z, N.v.x * 0.3, N.v.y * 0.3, N.v.z * 0.3, 4 + R() * 3, 6, 3.4, SMOKE, { heat: 1.0, rise: 4, alpha: 0.85 });
      for (let i = 0; i < 4; i++) fx.spark(A1.x, A1.y, A1.z, N.v.x * 0.6 + (R() - 0.5) * 26, N.v.y * 0.5 + (R() - 0.5) * 20, N.v.z * 0.6 + (R() - 0.5) * 26, 1.2 + R() * 1.4, 0.14);
      if (R() < 0.4) fx.scrap(R() < 0.6 ? 1 : 2, A1.x, A1.y, A1.z, N.v.x * 0.8 + (R() - 0.5) * 16, N.v.y * 0.8, N.v.z * 0.8 + (R() - 0.5) * 16, 0.8 + R() * 1.6, 9);
    }
    if (N.p.y < 52) {
      N.wet = true;
      T.hit = wk.t;
      const x = N.p.x - 6, z = N.p.z;
      waters.splash(x, z, 1.35);
      waters.column(x, z, 1.4);
      fx.flash(x, 14, z, 260, [13, 6.4, 1.6], 0.3);
      fx.shock(V3.set(x, 10, z), 0.034);
      for (const n of ['petal0', 'petal2', 'petal3', 'tier5', 'tier0', 'crown']) letGo(n, V3.set((R() - 0.5) * 36, 22 + R() * 26, (R() - 0.5) * 36));
      fx.debris([1, 2, 1], 40, V3.set(x, 12, z).clone(), vec(0, 30, 0), 34, 2.4, 9);
      play('wave', { volume: 1, rate: 0.95 });
      play('crash', { volume: 1, rate: 0.6 });
      play('disc', { volume: 0.4, rate: 0.7, delay: 0.4 });
      G.kick(5, 1.5);
      place.startle(x, 40, z);
    }
  }
  function filmCam(r, t, dt) {
    const P = cam.position, tall = core.view.tall;
    let fov = 50, shake = 0.04, n = 0;
    if (t < 2.6) {
      // the bird comes apart from its heart to the tips of its wings
      const e = sstep(0, 2.6, t);
      B1.copy(wk.to).sub(G.gun.EP).setY(0).normalize();
      P.copy(wk.base).lerp(V3.copy(wk.to).addScaledVector(B1, -(tall ? 168 : 128)).add(V4.set(B1.z * 60, -34, -B1.x * 60)), sstep(0, 1, Math.min(1, e * 1.4)));
      look.copy(wk.to).add(V3.set(0, -26 * e, 0));
      fov = lerp(50, tall ? 72 : 62, e);
      shake = r < 0.35 ? 0.6 : 0.05;
    } else if (!T.hit && t < 6.6) {
      // from the lake: it rains stars, and high up the nest lets go
      n = 1;
      const e = sstep(2.6, 6.6, t);
      P.set(-46 + 5 * e, 5.5 + 2.5 * e, -404);
      // the middle of the falling lights, then more and more the nest
      swarm.middle(A1, wk.to);
      inNest(CENTRE, B1);
      look.lerp(A1.lerp(B1, tall ? sstep(0.60, 0.76, e) * 0.9 : lerp(0.30, 0.62, e)), wk.cut === 1 ? 1 - Math.exp(-3 * dt) : 1);
      fov = tall ? 84 : 70;
    } else if (S.cam === 'film') {
      // beside its way down, and at the place where it goes in
      n = 2;
      P.set(tall ? -42 : -50, 15, tall ? -404 : -412);
      inNest(CENTRE, A1);
      A1.y = Math.max(A1.y, 30);
      look.lerp(A1, wk.cut === 2 ? 1 - Math.exp(-9 * dt) : 1);
      fov = tall ? 70 : 60;
      shake = 0.05 + (T.hit ? 0.9 * Math.exp(-(t - T.hit) * 1.8) : 0);
    }
    if (n !== wk.cut) { wk.cut = n; S.kick = S.kickV = 0; jungle.again(); }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.25;
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = fov;
  }
  const qt = { t: 0, l: 0 };
  function quiet(dt) {
    // the lights drift on the lake and go out one by one; the hill opens one eye, looks, and sleeps on
    const t = qt.t += dt, tall = core.view.tall;
    wk.t += dt;
    st.fallen = wk.t;
    swarm.uTone.value = 1;
    if (N.falling) nestFall(dt);
    // some of them lift off again, one after the other, and carry their light up along the dark walls
    if (t > 0.8 && (qt.l -= dt) < 0) { qt.l = 0.11; swarm.lift(t < 26 ? 2 : 1); }
    const e = sstep(0, 12, t), wink = sstep(3.2, 4.4, t) * (1 - sstep(8.4, 10.5, t));
    if (t < 12) hill.set({ up: [0.16 + 1.0 * wink, 0.16], low: 0.02 + 0.3 * wink, eye: 0.06 + 0.8 * wink, glow: 0.25 * wink, gx: 0.3 * wink, pupil: 0.5 });
    const b = Math.sin(t * 0.1) * sstep(6, 16, t);
    // the camera stays by the water, which is full of small lights now, and rises slowly
    if (tall) cam.position.set(lerp(-42, -14, e) + b * 3, 15 + 112 * e, lerp(-404, -352, e));
    else cam.position.set(lerp(-50, 34, e) + b * 3, 15 + 27 * e, lerp(-412, -392, e));
    look.lerp(V3.set(tall ? 12 : lerp(14, -26, e), 44 + (tall ? 74 : 20) * e, tall ? -640 : -620), 1 - Math.exp(-1.2 * dt));
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = tall ? 74 : 60;
    if (t > 1.1) G.end();
  }

  // ================================================================ the last ride: through the lights into the heart
  const LONG = {
    film: true, slow: 0.05, arc: 3, side: 0.8, rate: 0.8, follow: true, aim: (out) => out.copy(swarm.bird.p),
    keys: (d) => [[0, 40], [0.7, 44], [1.15, 70], [1.7, Math.max(90, d * 0.42)], [2.3, Math.max(110, d - 90)], [2.9, d - 44], [3.7, d - 12], [4.3, d]],
    cams: [[0, -2.5, 0.30, 1.9, 40], [0.7, -2.6, 0.55, 0.6, 44], [1.2, -1.0, 0.62, -4.6, 68], [2.3, 0.9, 0.5, -4.8, 66], [3.2, -0.9, 0.3, -5.0, 60], [4.3, 0.4, 0.5, -6.6, 54]]
  };

  // ================================================================ before the game: the bands play around the nest in the last light
  const at = vec();
  function attract(dt) {
    st.attract += dt;
    const t = st.attract, sway = Math.sin(t * 0.05), up = Math.sin(t * 0.041 + 1);
    if (core.view.tall) {
      cam.position.set(-46 + sway * 24, 398 + up * 9, -120 + Math.cos(t * 0.037) * 16);
      at.set(66, 400, -520);
      cam.fov = 58;
    } else {
      cam.position.set(-96 + sway * 34, 392 + up * 10, -176 + Math.cos(t * 0.037) * 22);
      at.set(52, 392, -540);
      cam.fov = 48;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    G.aside();
  }

  return {
    id: 'c8', own, targets, st, N, snake, wk, swarm, leaders, light: 'dusk', help: 1.12, windMarks: 0, pause: 0.7, bells,
    get cut() { return { n: wk.cut, seconds: wk.real }; },
    get danger() { return st.danger; },
    get stage() { return st.phase; },
    count(s) {
      const p = st.phase;
      s.targets = p === 'serpent' ? 3 : p === 'bird' || st.fallen >= 0 ? 1 : 4;
      s.targetsLeft = st.fallen >= 0 ? 0 : p === 'locks' ? locks() : p === 'serpent' ? knots() : p === 'bird' ? 1 : banding();
    },
    wind: (w) => -1.4 + Math.sin(w * 0.19) * 1.2, slowmo: () => lerp(1, 0.6, st.slow), pulse: (t) => st.phase === 'bird' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, blocked, story, aimTargets,
    ride: (t) => t.kind === 'queen' ? LONG : t.kind === 'leader' && banding() === 1 && t.dist > 220 || t.kind === 'lock' && locks() === 1 ? SHORT : null,
    ready: (t) => t.kind !== 'lock' || st.cover < 0.30,
    move(w) {
      leadersStep(w);
      if (st.phase === 'serpent') snakeStep(w);
      swarm.nest.set(N.p.x, N.p.y, N.p.z);
      if (st.phase === 'bird' || st.phase === 'stars') { if (st.fallen < 0) birdStep(w); }
      swarm.step(w, S.w);
      if (st.phase === 'locks') {
        // how much of the swarm is at home
        let a = 0, n = 0;
        for (let i = 0, c = swarm.count(); i < c; i += 3) { if (swarm.mode[i] === DEAD || swarm.mode[i] >= FALL) continue; n++; const k = i * 3; if (Math.hypot(swarm.p[k] - N.p.x, swarm.p[k + 1] - N.p.y + 34, swarm.p[k + 2] - N.p.z) < 62) a++; }
        st.cover = n ? a / n : 0;
      }
      if (N.want) { N.dv = (N.dv || 0) + ((N.want - N.drop) * 9 - (N.dv || 0) * 2.2) * w; N.drop += N.dv * w; }
      looseStep(w);
      nestStand(w);
      for (const m of lamps) { const o = m.userData; o.light = damp(o.light, st.called >= 0 && st.lamp === lamps.indexOf(m) ? 0.9 : 0, st.called >= 0 ? 5 : 1.2, w); o.heat = 0.25 + 1.5 * o.light; }
      for (const b of bells) b.step(w);
    },
    begin(n) {
      Object.assign(st, { phase: ['leaders', 'locks', 'serpent', 'bird'][n], t: 0, danger: 0, slow: 0, fallen: -1, dive: 0, cover: 1, called: -1, late: 0, open: 0, k: 0, passed: n ? st.passed : 0, lamp: 0 });
      st.uses.fill(0); st.cool.fill(0);
      T.hit = 0;
      hill.reset({ up: 0.16, low: 0.02, eye: 0.05 });
      waters.reset();
      jungle.uRing.value.w = 0;
      road.cut(1e4, true);
      hill.bare(6, 0, 64, -44, 11);   // nothing grows in front of the bell
      Object.assign(N, { sx: 0, sz: 0, vx: 0.02, vz: 0.01, drop: n > 1 ? 15 : 0, want: n > 1 ? 15 : 0, dv: 0, falling: false, wet: false, sink: 0, claw: [n < 2, n < 2, n < 2, n < 2] });
      N.loose.length = 0;
      nest.reset();
      nest.mat.uniforms.uHeat.value = 1;
      if (n > 1) for (let k = 0; k < 4; k++) { letGo('claw' + k, V3.set(0, 0, 0)); N.loose[k].p.y = -2000; }
      swarm.uTone.value = 0;
      core.U.uBounce.value.copy(place.light.colours.uBounce);
      leaders.forEach((m, i) => {
        const o = m.userData;
        Object.assign(o, { alive: !n, dive: -1, t: i * 9 + 3 });
        leaderAt(o, 0, o.pos);
        for (let k = 0; k < PAST; k++) leaderAt(o, -((PAST - k) / 30), o.past[k]);
        o.head = PAST - 1;
      });
      nestStand(0);
      swarm.kill();
      swarm.line(false);
      snake.knots = [];
      if (!n) swarm.fill(BAND, (i, out) => i % 9 ? swarm.lead[swarm.band[i]].at(0.2 + 2.8 * ((i * 0.618) % 1), out).add(V4.set((R() - 0.5) * 16, (R() - 0.5) * 12, (R() - 0.5) * 16)) : out.set(HANG[0] + (R() - 0.5) * 50, HANG[1] - R() * 60, HANG[2] + (R() - 0.5) * 50));
      if (!n) swarm.order(SHELL, (i) => i % 9 === 0);
      if (n === 1) pour();
      if (n === 2) snakeStart();
      if (n === 3) rise();
      for (const b of bells) b.reset(n > 0);
    },
    remember() {},
    frame() {
      const t = S.focus, tall = core.view.tall;
      if (t && t.kind === 'leader') return { y: lerp(t.ay, 2 * RAD, tall ? 0.15 : 0.5), p: lerp(t.ap, -7 * RAD, 0.4) };
      if (st.phase === 'serpent') { behind(snake, 2.5, V3); return { y: clamp(G.gun.yawOf(V3), -0.42, 0.42) * (tall ? 0.8 : 0.4), p: clamp(G.gun.pitchOf(V3), -0.25, 0.1) * 0.5 - 3 * RAD }; }
      if (st.phase === 'bird') return { y: G.gun.yawOf(swarm.bird.p) * (tall ? 0.9 : 0.6), p: G.gun.pitchOf(swarm.bird.p) * 0.6 - 3 * RAD };
      if (st.phase === 'locks' && t && t.kind === 'lamp' && tall) return { y: lerp(t.ay, 12 * RAD, 0.45), p: -8 * RAD };
      return { y: (tall ? 11 : 4) * RAD, p: -6 * RAD };
    },
    film, quiet, attract, opening: { hero(t, P, K) { P.set(HANG[0] - 66 + t * 7, HANG[1] - 48 + t * 5, HANG[2] + 118 - t * 6); K.set(HANG[0] - 4, HANG[1] - 28, HANG[2]); return core.view.tall ? 68 : 52; } },
    lamps(glow) {
      for (const m of leaders) { const o = m.userData; if (o.alive) { const k = 1 + 0.25 * Math.sin(S.w * 11 + o.i); glow(o.pos, 7.5, 2.8 * k, 2.9 * k, 2.6 * k, 2); } }
      if (st.phase === 'serpent') { snake.knots.forEach((k, i) => { if (k) { const c = S.sc > 0.5 ? 0.42 : 1; glow(behind(snake, KNOTS[i], A1), (17 + 3 * Math.sin(S.w * 9 + i)) * (S.sc > 0.5 ? 0.7 : 1), 1.7 * c, 3.0 * c, 3.4 * c, 12); }; }); for (const e of [-1, 1]) { behind(snake, 0.12, A1); behind(snake, 0.02, B1); V3.copy(B1).sub(A1).cross(YUP).normalize(); glow(B1.addScaledVector(V3, e * 5).add(V4.set(0, 4, 0)), 8, 4.2, 0.6, 0.08, 10); } }
      if (!N.wet) { inNest(HEART, A1); glow(A1, 26 + 12 * st.open, 1.9 + st.open, 0.75, 0.10, 8); if (st.phase === 'locks' && st.cover < 0.3) for (const t of tClaw) if (N.claw[t.k]) glow(t.pos, 5, 3.2, 1.0, 0.12, 4); }
      for (const m of lamps) { const o = m.userData, k = 0.35 + 1.6 * o.light + (st.phase === 'locks' && st.cool[lamps.indexOf(m)] <= 0 ? 0.35 + 0.3 * Math.sin(S.w * 4) : 0); glow(o.crystal, 7 + 20 * o.light, 0.7 * k, 1.9 * k, 2.3 * k, 3); }
      if (st.phase === 'bird' && st.fallen < 0) { const b = swarm.bird, k = 0.5 + 1.6 * b.open + 0.5 * G.beat(S.t); glow(b.p, 15 + 9 * b.open, 3.4 * k, 1.5 * k, 0.5 * k, 6); }
      if (N.wet) { const k = Math.max(0, 1 - (N.sink || 0) / 9); glow(V3.set(N.p.x - 6, 3, N.p.z), 60, 1.6 * k, 0.75 * k, 0.15 * k, 6); }
      if (hill.pose.eye > 0.2) { hill.eyeAt(0, V3); glow(V3, 26, 1.1 * hill.pose.eye, 0.6 * hill.pose.eye, 0.12, 10); }
    },
    look(visible) {
      if (S.cam === 'quiet') { const k = sstep(0, 7, qt.t), c = place.light.colours; core.U.uAmbSky.value.multiplyScalar(1 + 0.75 * k); core.U.uAmbLow.value.multiplyScalar(1 + 2.2 * k); core.U.uBounce.value.copy(c.uBounce).add(V3.set(0.62, 0.36, 0.13).multiplyScalar(k)); }   // so many small lights light the whole valley
      const g = G.gun.glass(), px = core.U.uPix.value * core.view.DPR / core.tier.near;
      swarm.draw(g);
      const see = core.seen(V3.copy(N.p).add(V4.set(0, -34, 0)), 60, g), near = N.p.distanceTo(cam.position) * px < 0.40;
      const [fine, far] = nest.meshes;
      fine.visible = fine.userData.main = see && near; far.userData.main = see && !near; far.visible = far.userData.main || near && core.tier.mirror > 0;
      M.look(core.seen(drillAt, 40, g), drillAt.distanceTo(cam.position) * px < 0.12);
      leaders.forEach((m, k) => visible(m, m.userData.alive || st.phase === 'serpent' && !!snake.knots[k], 6, 0.10));
      for (const m of lamps) visible(m, true, 14, 0.10);
      for (const b of bells) visible(b.mesh, true, 3, 0);
    },
    shadowAt(out) {
      if (st.phase === 'bird' || st.fallen >= 0) { out.copy(N.p).y -= 36; return 60; }
      const t = S.focus;
      if (t?.kind === 'lamp' && S.sc > 0.5) { out.copy(t.pos); return 20; }
      out.copy(N.p).y -= 30;
      return 60;
    },
    sounds() {
      const eye = S.cam === 'eye', dive = Math.max(0, ...leaders.map((m) => m.userData.alive && m.userData.dive > 0 && m.userData.dive < DIVE ? m.userData.dive / DIVE : 0)), n = swarm.alive() / swarm.count(), from = st.phase === 'bird' ? swarm.bird.p : st.phase === 'serpent' ? snake.pos : N.p;
      return { music: [0], 'music-ravine': [0.42], jungle: [0.30, 0.92], swarm: [st.fallen >= 0 ? 0 : n * (eye ? 0.30 + 0.55 * dive ** 2 + (st.phase === 'bird' ? 0.5 * st.k : st.phase === 'serpent' ? 0.30 : 0) : 0.28), 0.85 + 0.35 * dive + (st.phase === 'bird' ? 0.25 * swarm.bird.open : 0), G.pan(from)] };
    },
    dispose() {
      for (const k of ['swarm', 'jungle', 'music-ravine', 'music']) G.stopLoop(k, 0.4);   // the music of the canyon starts again by itself
      own.dispose();
    },
  };
}
