// c2, the sky barge. The last hour of the same day, over what is left of the viaduct. A freight airship as long as the bridge was has come to lift the wrecked engine out of the gorge.
// Four winches hold it: cut it loose. Four ring fans carry it: shoot the glowing valve behind the blades, in the gap. Then it hangs on its last mast, and one shot into its heart breaks its back.
// Files: barge.bin (make_barge.py), fall.bin (the fall, fall.py), train.bin (the engine on the hook, the hunters), wreck.bin (how the viaduct lies). New in this mission: wind that has to be read.
import * as THREE from 'three';
import { RAD, clamp, damp, lerp, sstep } from './core.js';
import { createTumbler, loosen, openFilm } from './bodies.js';
import { DUST, GREY, SMOKE, SPRAY, STONE } from './fx.js';
import { SHORT } from './flight.js';
import { createDrones } from './drones.js';
import { createRopes } from './ropes.js';
import { createWave } from './water.js';
import { createFirst } from './first.js';

// on the left shelf, on the stone pillar, on the far red mesa, on the railway shelf to the right
const WINCH = [[-382, 317, -544], [-155, 376.8, -695], [-590, 533, -1014], [338, 318.6, -600]];
// where their cables are made fast on the barge
const TIED = [[0, -5, 118], [0, -40, 34], [-12, -12, 88], [0, -40, -58]];
// where it lies at its moorings
const REST = { p: [104, 546, -600], pitch: 0, roll: 0 }, YAW = -120 * RAD;
const ALARM = 85, STRAIN = 62, LAST = 26, HUNT = 12.5;   // seconds: until it has torn itself loose; until four fans have pulled the mast over; until the last cable parts; a hunter on its way

export function createBarge(G, { barge, fall, train, wreck, viaduct: bridge }) {
  const { S, fx, metals, core, play, R, cam } = G, own = core.scope(), place = G.place, tumble = createTumbler(G), info = barge.js,
    vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const V3 = vec(), V4 = vec(), A1 = vec(), B1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), QI = new THREE.Quaternion(),
    E3 = new THREE.Euler(), ONE = vec(1, 1, 1), ZAX = vec(0, 0, 1);
  const film = openFilm(fall, () => [0, 0, 0]), POSE = fall.js.pose, MAST = vec(...fall.js.mast), MH = fall.js.mastHeight,
    bodies = film.bodies, N = info.pieces.length, id = {};
  info.pieces.forEach((p, i) => { if (p) id[p.name] = i; });

  // ================================================================ the barge: one skeleton of pieces, near and far
  const ship = metals.skeleton(own, barge, ['hull', 'parts', 'legs', 'hull_far', 'parts_far', 'legs_far', 'inside'], info.pieces, { PLATES: 1 }),
    { root } = ship;
  ship.mat.uniforms.uSand.value = 0.25;
  own.shadowOf(ship.caster(barge.geo.hull_far));
  own.shadowOf(ship.caster(barge.geo.parts_far));
  own.shadowOf(ship.caster(barge.geo.legs_far));
  const B = {
    p: vec(...REST.p), v: vec(), pitch: 0, yaw: 0, roll: 0, wp: 0, wy: 0, wr: 0, q: new THREE.Quaternion(),
    goal: { p: vec(...REST.p), pitch: 0, yaw: 0, roll: 0 }
  };
  const toWorld = (local, out) => out.copy(local).applyMatrix4(root);
  const pods = info.pods.map((p, k) => ({
    k, at: vec(...p), alive: true, spin: k * 1.3, speed: 0.4, turn: 0, fire: 0, blade: { p: vec(), v: vec(), t: 0 }, q: new THREE.Quaternion(), face: new THREE.Quaternion(), pos: vec(), valve: vec()
  })), VALVE = vec(...info.valve), HEART = vec(...info.heart[0]);

  // ================================================================ winches, the mast, the engine on its hook, cables
  const mat = metals.metal(own, { MOVES: 1, CUT: 1 }), plain = metals.metal(own, {});
  const winches = WINCH.map(([x, y, z], k) => {
    const m = metals.machine(own, barge, 'winch', mat), w = metals.machine(own, barge, 'winchwreck', plain), at = vec(x, y, z),
      q = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), Math.atan2(-x, -z));
    for (const o of [m, w]) {
      o.userData.pos = at;
      o.userData.sand = 0.8;
      o.userData.seed = k * 0.3;
      metals.put(o, at, q);
    }
    return { k, m, w, at, q, alive: true, drum: at.clone().add(vec(0, 7, 0)), smoke: 0, lamp: vec(0, 4.3, 5.2).applyQuaternion(q).add(at) };
  });
  const mast = metals.machine(own, barge, 'mast', plain), engine = metals.machine(own, train, 'engine', mat),
    hook = metals.machine(own, barge, 'hook', plain);
  mast.userData.pos = MAST.clone();
  Object.assign(engine.userData, { pos: vec(), sand: 1.1, heat: 0.10, seed: 0.5 });
  hook.userData.pos = vec();
  const tie = TIED.map((p) => ({ local: vec(...p), at: vec() })), tow = { local: vec(...info.tow), at: vec() }, head = vec(),
    drums = [vec(0, -47, -18), vec(0, -47, 12)].map((local) => ({ local, at: vec() })), hookTop = [vec(), vec()], slings = [vec(), vec()],
    hookLow = vec();
  const cables = createRopes(own, [
    ...winches.map((w, k) => ({ from: w.drum, to: tie[k].at, slack: 1.012, thick: 0.34 })), { from: head, to: tow.at, slack: 1.004, thick: 0.62 },
    { from: drums[0].at, to: hookTop[0], slack: 1.002, thick: 0.30 }, { from: drums[1].at, to: hookTop[1], slack: 1.002, thick: 0.30 },
    { from: hookLow, to: slings[0], slack: 1.002, thick: 0.30 }, { from: hookLow, to: slings[1], slack: 1.002, thick: 0.30 }
  ]);
  const TOWROPE = 4, load = { p: vec(), v: vec(), q: new THREE.Quaternion(), on: true, body: null, wet: false };
  const wave = createWave(G, own),
    flags = G.flags(own, [...WINCH.map(([x, y, z]) => [x + 12, y - 0.6, z + 4, 1.15]), [-270, 317.4, -600, 1.1], [352, 319.7, -640, 1.1]]);

  const come = (pts) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => vec(...p)));
    return (t, d, out) => c.getPoint(clamp(t / HUNT, 0, 1) ** 1.1, out);
  };
  const drones = createDrones(G, own, train, mat, [{
    kind: 'hunter', life: HUNT, path: come([
      [90, 500, -585], [20, 450, -520], [70, 420, -420], [-26, 446, -310], [22, 470, -200], [-9, 463, -80], [4, 461, -15], [10, 480, 90]
    ])
  }, {
    kind: 'hunter', life: HUNT,
    path: come([[130, 500, -590], [190, 460, -500], [90, 480, -400], [54, 440, -290], [-20, 462, -190], [12, 470, -70], [-3, 461, -15], [-10, 480, 90]])
  }]);

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const tWinch = winches.map((w, k) => target({ kind: 'winch', w, r: 1.75, view: 13, rank: 1 + k * 0.1, rate: 0.9 }));
  const tPod = pods.map((p, k) => target({
    kind: 'pod', pod: p, r: 1.95, view: 19, rank: 1 + k * 0.1, rate: 0.75, slow: 1.3, guard: (T) => covered(p, T)
  }));
  const tHook = target({ kind: 'hook', r: 2.6, hidden: true, rate: 0.8 }),
    tHeart = target({ kind: 'heart', r: 4.0, view: 30, rank: 0.5, ring: 0.75, slow: 1.6 });
  const bells = [[-284, 321.4, -602], place.footbridge(24).map((v, i) => v + (i === 1 ? 3.9 : 0)), [526, 546.8, -868]].map((p, i) => G.bell(own, p, i)),
    targets = [...drones.targets, ...tWinch, ...tPod, tHook, tHeart, ...bells.map((b) => b.target)];
  /** is a blade in front of the valve, T seconds of the world from now? Three blades, each 56 degrees wide where the valve sits */
  function covered(p, T) {
    const a = p.spin + p.speed * T + Math.PI / 2, third = Math.PI * 2 / 3, x = ((a % third) + third) % third;
    return Math.min(x, third - x) < 29 * RAD;
  }
  // As a hard shot the lamps take turns: only one winch is awake at a time, the far one first, and after a while the light moves on. Two hunters are there from the second winch on
  const flip = !!G.level.flip, TURN = [2, 0, 3, 1], WAKE = 8.5;
  const awake = (w) => !flip || w.k === st.lit;
  function lampStep(dt) {
    if (!flip || st.phase !== 'moor') return;
    if ((st.wake -= dt) > 0 && winches[st.lit]?.alive) return;
    for (let i = 0; i < 4; i++) { st.turn = (st.turn + 1) % 4; if (winches[TURN[st.turn]].alive) break; }
    st.lit = TURN[st.turn];
    st.wake = WAKE;
  }
  // somebody who has never won this: he is shown the winches, begins with the one in front of him, and the wind rises only after his second hit
  const nov = () => !!G.novice && !G.level.isHard, first = createFirst(G, own), ease = () => nov() ? 1.5 + 0.3 * Math.min(G.fails || 0, 2) : 1;
  const st = { gust: 0, lit: -1, turn: -1, wake: 0, phase: '', t: 0, alarm: 0, alert: false, strain: 0, danger: 0, slow: 0, fallen: -1, hunted: false, groan: 0, attract: 0, late: 0 };
  const moored = () => winches.reduce((n, w) => n + (w.alive ? 1 : 0), 0), flying = () => pods.reduce((n, p) => n + (p.alive ? 1 : 0), 0);

  function aimTargets() {
    const ph = st.phase;
    drones.aim();
    for (const t of tWinch) {
      t.on = S.play && t.w.alive && ph === 'moor' && awake(t.w);
      t.pos.copy(t.w.lamp);
    }
    for (const t of tPod) {
      t.on = S.play && t.pod.alive && ph === 'fans' && t.pod.turn > 0.85;
      t.pos.copy(t.pod.valve);
      t.vel.copy(B.v);
    }
    tHook.on = S.play && load.on && ph !== 'heart';
    tHook.pos.copy(hook.userData.pos);
    tHook.vel.copy(load.v);
    tHeart.on = S.play && ph === 'heart' && st.t > 0.9;
    toWorld(HEART, tHeart.pos);
    tHeart.vel.copy(B.v);
  }

  // ================================================================ hits
  const boom = (p, v, scale, light = [9, 4.4, 1.6]) => {
    fx.burst(p, v, { n: 90, speed: 44, size: 0.14, fire: Math.round(13 * Math.sqrt(scale)), scale, dark: 8 });
    fx.debris([0, 1, 2, 5], 24, p, v, 26, 1.1 * Math.sqrt(scale), 12);
    fx.flash(p.x, p.y, p.z, 60 + 50 * scale, light);
  };
  // How a winch ends (deaths.js). In the middle: it bursts, or the ship tears it out of the rock and carries it off. Beside it: the drum jumps off its axle and rolls away. The lamp above: it topples over the
  // edge. Below, at the brake: the cable runs out faster and faster, until its end comes
  const WAYS_W = { heart: ['blast', 'haul'], side: ['drum'], top: ['topple'], low: ['runaway'] };
  function hitWinch(w, t, dir) {
    w.alive = false;
    alarm();
    const D = G.deaths, way = D.way('winch', WAYS_W, t), s = D.side(t), m = w.m, p = V3.copy(w.at).add(V4.set(0, 5, 0)).clone(), right = vec(-dir.z, 0, dir.x).normalize(), edge = V4.copy(G.gun.EP).sub(w.at).setY(0).normalize().clone();   // edge: towards the gorge
    const blast = (k = 2) => { boom(p, vec(0, 5, 0), k); fx.dust(p.x, w.at.y, p.z, 7, 4.4); for (let i = 0; i < 6; i++) fx.scrap(4, p.x, p.y, p.z, (R() - 0.5) * 24, 9 + R() * 14, (R() - 0.5) * 24, 1 + R() * 1.8, 10); play('burst', { volume: 0.9, rate: 0.9, delay: G.later(p) * 0.55, pan: G.pan(p) }); };
    const loose = (kick = 1.5) => { cables.cut(w.k, 'from', kick); play('cable', { volume: 0.9, rate: 0.9 + R() * 0.2, delay: 0.12, pan: G.pan(p) }); };
    const thump = (b, hard) => { if (hard > 9 && !b.told) { b.told = true; D.pop(b.p, V4.set(0, 6, 0), 1.8); } };
    w.keep = false;
    if (way === 'blast') {
      blast();
      loose();
      const b = D.tear(m, [0, 1, 0.1], 2.5, { rag: 2.2, hot: 1.5 });
      w.hide = true;      // what is left of it below is the wreck
      D.part(b, { c: [0, 7.5, 0], v: vec(0, 25, 0).addScaledVector(edge, 9).addScaledVector(right, (R() - 0.5) * 12), w: vec((R() - 0.5) * 2, R() * 2, 2.4 * s), box: vec(4.5, 4, 4), how: { hot: true, inertia: 14 }, trail: 'fire', k0: 1.6, burns: 4, land: thump });
    } else if (way === 'haul') {
      boom(p, vec(0, 5, 0), 1.0);
      play('groan', { volume: 0.8, rate: 1.3, pan: G.pan(p) });
      const to = tie[w.k].at;
      D.trail(() => w.drum, { how: 'sparks', sec: 1.2, k: 3, every: 0.03 });
      fx.dust(p.x, w.at.y, p.z, 6, 4);
      D.part(m, { c: [0, 4, 0], v: vec(0, 3, 0), w: vec(0, 0.6 * s, 0), r: 5, heavy: 2, g: 9.81, bounce: 0.2, trail: 'thin', land: thump, each(b, dt) {
        if (b.t < 2.1) { V4.copy(to).sub(b.p).normalize(); b.v.addScaledVector(V4, 34 * dt).multiplyScalar(Math.exp(-0.5 * dt)); b.w.z += 0.9 * s * dt; w.drum.copy(b.p); }
        else if (!b.cut_) { b.cut_ = true; loose(1.2); D.pop(b.p, b.v, 1.2); b.trail = 'fire'; }
        if (b.p.y - w.at.y < 9 && b.t < 1) for (let i = 0; i < 2; i++) fx.spark(b.p.x, w.at.y + 0.5, b.p.z, (R() - 0.5) * 24, R() * 14, (R() - 0.5) * 24, 0.5, 0.10);
      } });
    } else if (way === 'drum') {
      blast(1.2);
      loose();
      const drum = D.fling('wheel', V4.copy(p).setY(p.y + 4), vec(0, 13, 0).addScaledVector(right, 13 * s).addScaledVector(edge, 5), { k: 3.6, w: vec(edge.x, 0, edge.z).multiplyScalar(-6 * s), heavy: 1.6, bounce: 0.42, life: 16 });
      D.trail(() => !drum.over && drum.p, { how: 'thin', sec: 4, k: 1.6 });
      D.fling('ring', p, vec(0, 18, 0).addScaledVector(right, 7 * s).addScaledVector(edge, 9), { k: 2.4, bounce: 0.5 });
      if (D.joke(0.3)) D.spring(p, vec(edge.x * 9, 0, edge.z * 9), 3);
    } else if (way === 'topple') {
      boom(V4.copy(p).setY(p.y + 6), vec(0, 8, 0), 0.9);
      loose();
      play('groan', { volume: 0.8, rate: 1.2, pan: G.pan(p) });
      const over = vec(edge.z, 0, -edge.x);
      D.part(m, { c: [0, 3.5, 0], v: vec(0, 4, 0).addScaledVector(edge, 5.5), w: over.clone().multiplyScalar(0.75), box: vec(4.6, 8, 4.2), how: { inertia: 34 }, trail: 'thin', k0: 1.6, land: thump });
      fx.dust(p.x, w.at.y, p.z, 6, 4);
    } else {
      // the brake is gone
      w.keep = true;
      boom(p, vec(0, 5, 0), 0.8);
      play('cable', { volume: 0.7, rate: 0.55, pan: G.pan(p) });
      D.trail(() => w.drum, { how: 'sparks', sec: 1.35, k: 5, every: 0.018 });
      D.trail(() => w.drum, { how: 'steam', sec: 1.35, k: 2.2 });
      cables.cut(w.k, 'from', 0.35);
      D.after(1.35, () => { w.keep = false; w.hide = true; blast(2.4); D.brass(p, vec(0, 8, 0), 5, 1.6); D.flower(p, vec(0, 14, 0), 90); play('cable', { volume: 0.9, rate: 1.1, pan: G.pan(p) }); });
    }
    // that corner is free: it swings up and away from where the cable pulled
    const l = tie[w.k].local;
    B.wp -= l.z * 0.00075;
    B.wr += (l.x || (w.at.x < B.p.x ? -8 : 8)) * 0.004;
    B.wy += (w.at.x < B.p.x ? 1 : -1) * 0.018;
    V3.copy(B.p).sub(w.at).normalize();
    B.v.addScaledVector(V3, 5.5);
    if (moored()) play('groan', { volume: 0.4, rate: 1.15, delay: 0.5 });
  }
  // How a fan ends. In the middle: its blades fly on without it, or the whole ring breaks off its arm. Beside it: the blades run into the ring. Above: nothing brakes it any more
  const WAYS_P = { heart: ['blade', 'drop'], side: ['choke'], top: ['runaway'], low: ['drop'] };
  const throwBlade = (p, v) => { p.blade.t = 0.0001; p.blade.v.copy(v).applyQuaternion(Q1.copy(B.q).invert()); };
  function hitPod(t, dir) {
    const D = G.deaths, p = t.pod, at = p.pos.clone(), way = D.way('pod', WAYS_P, t), s = D.side(t), right = vec(-dir.z, 0, dir.x).normalize();
    p.alive = false;
    p.fire = 1;
    boom(at, V4.copy(B.v).addScaledVector(dir, 6).clone(), way === 'blade' ? 3.0 : 2.0, [12, 6, 2.2]);
    if (way === 'blade') throwBlade(p, vec(0, 15, 0).addScaledVector(dir, 16));
    else if (way === 'drop') { p.drop = { p: vec(), v: vec(0, 3, 0).add(B.v).applyQuaternion(Q1.copy(B.q).invert()), a: 0, w: (0.7 + R() * 0.6) * s, wet: false }; D.brass(at, B.v, 3, 1.6); }
    else if (way === 'choke') {
      // the blades are gone in one blow: three long pieces and a rain of teeth
      p.blade.t = 0.0001; p.blade.p.set(0, -4000, 0); p.blade.v.set(0, 0, 0);
      for (let i = 0; i < 5; i++) fx.scrap(i % 3, at.x, at.y, at.z, (R() - 0.5) * 60 + right.x * 14 * s, 8 + R() * 26, (R() - 0.5) * 60 + 12, 4.2 + R() * 2, 12);
      D.brass(at, vec(0, 6, 0), 6, 1.5);
      D.peony(at, vec(0, 4, 0), { n: 110, speed: 40, w: 0.16 });
    } else {
      p.run = 1.25;
      play('horn', { volume: 0.25, rate: 2.1, pan: G.pan(at) });
      D.after(1.25, () => { if (p.alive) return; D.pop(p.pos, B.v, 3); throwBlade(p, vec(0, 34, 0).addScaledVector(dir, -20).addScaledVector(right, 6 * s)); play('cable', { volume: 0.8, rate: 0.75, pan: G.pan(p.pos) }); });
    }
    play('burst', { volume: 1, rate: 0.75, delay: G.later(at) * 0.5, pan: G.pan(at) });
    play('groan', { volume: 0.7, rate: 0.95, delay: 0.4 });
    B.wp += Math.sign(p.at.z) * 0.030;
    B.wr += Math.sign(p.at.x) * -0.045;
    B.v.y -= 6;
    for (const o of pods) if (o.alive) o.speed += 0.35;   // the others have to work harder
  }
  function drop() {
    // the engine goes back to where it came from
    load.on = false;
    const e = engine.userData;
    for (const i of [5, 6]) cables.cut(i, 'to', 1.4);
    for (const i of [7, 8]) cables.cut(i, 'from', 0.6);
    load.body = loosen(V3.copy(e.pos).add(V4.set(0, 5, 0).applyQuaternion(load.q)), load.v, load.q, vec(0.25, 0.05, -0.12));
    load.wet = false;
    const p = hook.userData.pos;
    fx.burst(p, vec(), { n: 60, speed: 30, fire: 7, scale: 1.4, dark: 3 });
    fx.flash(p.x, p.y, p.z, 70, [8, 4, 1.4]);
    play('cable', { volume: 1, rate: 0.8 });
    B.v.y += 9;
    B.wp += 0.02;
    alarm();
    G.bonus('extra', 2);
  }
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    if (t.kind === 'hunter') return drones.hit(t, dir);
    if (t.kind === 'winch') return hitWinch(t.w, t, dir);
    if (t.kind === 'pod') return hitPod(t, dir);
    if (t.kind === 'hook') return drop();
    startFall();
  }
  function alarm() {
    if (st.alert) return;
    st.alert = true;
    play('horn', { volume: 0.55, rate: 0.62 });
    play('horn', { volume: 0.4, rate: 0.6, delay: 2.4 });
  }

  // ================================================================ how it hangs, sways and strains
  function shipStep(w) {
    const g = B.goal, t = S.w, wind = S.wind;
    if (w > 0) {
      // springs towards where it wants to lie, slow and heavy
      const h = Math.min(w, 0.05);
      B.v.addScaledVector(V3.copy(g.p).sub(B.p), 0.30 * h).multiplyScalar(Math.exp(-0.42 * h));
      B.v.x += wind * 0.05 * h;
      B.p.addScaledVector(B.v, h);
      for (const [a, v] of [['pitch', 'wp'], ['yaw', 'wy'], ['roll', 'wr']]) {
        B[v] += (g[a] - B[a]) * 0.34 * h;
        B[v] *= Math.exp(-0.38 * h);
        B[a] += B[v] * h;
      }
    }
    const calm = st.phase === 'heart' ? 0.4 : 1;
    B.q.setFromEuler(E3.set(
      B.pitch + Math.sin(t * 0.31) * 0.007 * calm, YAW + B.yaw + Math.sin(t * 0.17 + 1) * 0.010 * calm,
      B.roll + Math.sin(t * 0.43 + 2) * 0.010 * calm, 'YXZ'
    ));
    root.compose(V4.set(B.p.x, B.p.y + Math.sin(t * 0.37) * 1.2 * calm, B.p.z), B.q, ONE);
    for (const o of [...tie, ...drums, tow]) toWorld(o.local, o.at);
    podsStep(w);
    mastStep();
    loadStep(w);
    cables.step(w);
  }
  function podsStep(w) {
    QI.copy(B.q).invert();
    for (const p of pods) {
      const want = st.phase === 'fans' || st.phase === 'heart' || st.phase === 'fall' ? 1 : 0;
      if (p.alive || !want) p.turn = damp(p.turn, want, 0.9, w);
      toWorld(p.at, p.pos);
      V3.copy(G.gun.EP).sub(p.pos).normalize().applyQuaternion(QI);
      p.face.setFromEuler(E3.set(Math.asin(clamp(V3.y, -1, 1)), Math.atan2(-V3.x, -V3.z), 0, 'YXZ'));
      p.q.identity().slerp(p.face, sstep(0, 1, p.turn));
      if (!p.alive) p.q.multiply(Q1.setFromEuler(E3.set(0.28 * Math.min(1, p.blade.t), 0, 0.12 * Math.min(1, p.blade.t))));
      if (p.run > 0) { p.run -= w; p.speed += 26 * w; if (R() < w * 60) { V3.set((R() - 0.5) * 12, (R() - 0.5) * 12, 2).applyQuaternion(p.q).add(p.at).applyMatrix4(root); fx.spark(V3.x, V3.y, V3.z, (R() - 0.5) * 30, R() * 22, 10 + R() * 12, 0.7, 0.14); } }
      p.spin += p.speed * w;
      const run = st.phase === 'fans' ? 1 : 0.35;
      if (p.alive) p.speed = damp(p.speed, run * (1.55 + (4 - flying()) * 0.32), 0.5, w);
      if (p.drop) {
        const d = p.drop;
        d.a += d.w * w;
        d.v.add(V3.set(0, -9.81 * w, 0).applyQuaternion(QI));
        d.p.addScaledVector(d.v, w);
        p.q.premultiply(Q1.setFromAxisAngle(V3.set(0.8, 0.2, 0.55).normalize(), d.a));
        toWorld(V3.copy(d.p).add(p.at), V4);
        if (!d.wet && V4.y < Math.max(4, G.place.ground(V4.x, V4.z))) { d.wet = true; if (G.deaths.wet(V4) != null) { G.deaths.splash(V4.x, 3, V4.z, 3.2); wave.start(V4.x, V4.z, 0.25); } else fx.dust(V4.x, V4.y, V4.z, 14, 9); G.deaths.pop(V4.clone(), V3.set(0, 10, 0), 3); G.thud('crash', V4, 0.8, 0.85); d.v.set(0, 0, 0); d.p.y = -4000; }
      }
      A1.set(0, 0, 0);
      if (p.drop) A1.copy(p.drop.p);
      ship.bone(id['ring' + p.k], A1, p.q);
      Q2.copy(p.q).multiply(Q1.setFromAxisAngle(ZAX, p.spin));
      B1.copy(A1);
      if (p.blade.t) {
        const b = p.blade;
        b.t += w;
        b.v.add(V3.set(0, -9.81 * w, 0).applyQuaternion(QI));
        b.p.addScaledVector(b.v, w);
        B1.copy(b.p);
      }
      ship.bone(id['fan' + p.k], B1, Q2);
      toWorld(V3.copy(VALVE).applyQuaternion(p.q).add(p.at), p.valve);
      if (!p.alive && (p.fire -= w) < 0) {
        p.fire = 0.07;
        V3.set((R() - 0.5) * 8, (R() - 0.5) * 8, 3).applyQuaternion(p.q).add(p.at);
        if (p.drop && p.drop.p.y > -900) V3.add(p.drop.p);
        V3.applyMatrix4(root);
        fx.blow(V3.x, V3.y, V3.z, B.v.x * 0.4 + (R() - 0.5) * 3, 5 + R() * 4, B.v.z * 0.4, 2.8, 7.5, 5.2, SMOKE, { heat: 1.15, rise: 7, drag: 0.8, alpha: 1 });
        if (R() < 0.4) for (let i = 0; i < 2; i++) fx.spark(V3.x, V3.y, V3.z, (R() - 0.5) * 16, R() * 12, (R() - 0.5) * 16, 1 + R(), 0.10);
      }
    }
  }
  function mastStep() {
    // it leans towards the barge, the more the longer the fans pull
    if (st.fallen >= 0) return;
    const lean = st.strain * 0.20 + (st.phase === 'fans' ? Math.sin(S.w * 5.1) * 0.004 * st.strain : 0);
    V3.copy(tow.at).sub(MAST).setY(0).normalize();
    Q1.setFromAxisAngle(V4.set(V3.z, 0, -V3.x), lean);
    metals.put(mast, MAST, Q1);
    head.set(0, MH + 2, 0).applyQuaternion(Q1).add(MAST);
  }
  const GRAB = vec(0, 13.5, 0), AWAY = vec(9, 7, -13);
  function loadStep(w) {
    // the engine under its hook: a pendulum of ninety tonnes
    const e = engine.userData;
    if (load.on) {
      V3.set(0, -47, -3).applyMatrix4(root);
      const L = 52;
      if (w > 0) {
        load.v.y -= 9.81 * w;
        load.v.x += S.wind * 0.10 * w;
        load.v.multiplyScalar(Math.exp(-0.05 * w));
        load.p.addScaledVector(load.v, w);
      }
      V4.copy(load.p).sub(V3);
      const d = V4.length() || 1;
      V4.divideScalar(d);
      load.p.copy(V3).addScaledVector(V4, L);
      const out = load.v.dot(V4);
      load.v.addScaledVector(V4, -out);
      if (w > 0) load.v.addScaledVector(B.v, 0.2 * w);
      Q2.setFromEuler(E3.set(-6 * RAD, YAW + 14 * RAD + B.yaw + Math.sin(S.w * 0.21) * 0.07, 0, 'YXZ'));
      Q1.setFromUnitVectors(A1.set(0, -1, 0), V4);
      load.q.copy(Q1).multiply(Q2);
      hook.userData.pos.copy(load.p);
      metals.put(hook, load.p, Q1.multiply(Q2));
      e.pos.copy(GRAB).negate().applyQuaternion(load.q).add(load.p);
      metals.put(engine, e.pos, load.q);
      hookTop[0].set(0, 1.6, -2).applyQuaternion(load.q).add(load.p);
      hookTop[1].set(0, 1.6, 2).applyQuaternion(load.q).add(load.p);
      hookLow.set(0, -4, 0).applyQuaternion(load.q).add(load.p);
      slings[0].set(0, 9.8, -13).applyQuaternion(load.q).add(e.pos);
      slings[1].set(0, 11.5, 15).applyQuaternion(load.q).add(e.pos);
    } else if (load.body && st.fallen < 0) {
      const b = load.body;
      tumble(b, FALL_BOX, w, { heavy: 1.4, inertia: 120 });
      e.pos.set(0, -5, 0).applyQuaternion(b.q).add(b.p);
      metals.put(engine, e.pos, b.q);
      hookLow.copy(slings[0]);
      hook.userData.pos.copy(b.p).add(V3.set(0, 9, 0));
      metals.put(hook, hook.userData.pos, b.q);
      if (!load.wet && b.p.y < 9) {
        load.wet = true;
        b.v.multiplyScalar(0.12);
        b.w.multiplyScalar(0.3);
        wave.start(b.p.x, b.p.z, 0.45);
        G.thud('crash', b.p, 1, 0.7);
        G.kick(1.5, 0.6);
      }
      if (load.wet) {
        b.v.multiplyScalar(Math.exp(-3 * w));
        if (b.p.y < 3) b.rest = 9;
      }
    }
  }
  const FALL_BOX = vec(3.7, 5.2, 19);
  function winchStep(w) {
    for (const o of winches) {
      o.m.userData.heat = damp(o.m.userData.heat, awake(o) || st.phase === 'attract' ? 1 : 0.10, 8, w);
      if (o.alive || (o.smoke -= w) > 0) continue;
      o.smoke = 0.13;
      V3.set((R() - 0.5) * 6, 3, (R() - 0.5) * 4).add(o.at);
      fx.blow(V3.x, V3.y, V3.z, S.wind * 0.6, 5, 0, 1.8, 4.6, 5.0, SMOKE, { heat: 0.75, rise: 5, alpha: 0.95 });
    }
  }

  // ================================================================ the story
  const go = (p) => {
    st.phase = p;
    st.t = 0;
  }, quietNow = () => !G.flight.fl.on && G.flight.fl.after < 0;
  /** what a newcomer is told and shown, one thing at a time */
  function guide(dt) {
    const t = S.focus, ph = st.phase, some = S.play && t?.on;
    first.step(dt);
    first.show(some ? t : null);
    if (!S.play || ph !== 'moor') return;
    const gust = moored() < 3;
    st.gust = damp(st.gust, gust ? 1 : 0, 0.5, dt);
    if (st.t > 0.3) G.hint('winch');
    if (gust && st.gust > 0.25 && S.sc < 0.1 && quietNow()) G.hint('gust');
    if (moored() < 4) G.hintDone('winch');
    if (moored() < 2) G.hintDone('gust');
  }
  function story(dt) {
    st.t += dt;
    if (nov()) guide(dt);
    st.slow = damp(st.slow, st.phase === 'heart' && st.fallen < 0 ? 1 : 0, 3, dt);
    if (!S.play) return;
    const flow = dt * S.flow;
    if (st.phase === 'moor') {
      lampStep(flow);
      if (flip && !st.hunted && moored() < 3 && quietNow()) {
        st.hunted = true;
        drones.launch(0);
        drones.launch(1, 3.2);
        play('horn', { volume: 0.22, rate: 1.7 });
      }
      if (!nov() && st.t > 1.0) G.hint('wind');
      if (S.hits > 1) G.hintDone('wind');
      if (st.t > 40 * ease()) alarm();
      /* it does not wait for ever */ if (st.alert) st.alarm += flow * (0.4 + 0.6 * G.hand.noise);
      st.danger = clamp(st.alarm / ALARM / ease(), 0, 1);
      if (st.danger >= 1) {
        gone('escaped');
        return;
      }
      if (!moored() && quietNow() && !drones.alive('hunter')) {
        go('fans');
        G.checkpoint(1);
        G.hintDone('wind');
        G.hintDone('winch');
        G.hintDone('gust');
        G.hint('blades');
        st.strain = 0.02;
        Object.assign(B.goal, { pitch: -0.03, roll: 0.02 });
        B.goal.p.set(96, 552, -606);
        play('horn', { volume: 0.5, rate: 0.7 });
        G.loop('fans', 0.02);
      }
    } else if (st.phase === 'fans') {
      // it pulls at its last mast, and the mast gives way
      const n = flying();
      if (n < 4) G.hintDone('blades');
      if (st.t > 3) st.strain = Math.min(1, st.strain + flow * n / 4 / STRAIN / ease());
      st.danger = st.strain;
      B.goal.p.set(96 - 16 * st.strain, 552 - (4 - n) * 7, -606 - 8 * st.strain);
      B.goal.roll = pods.reduce((s, p) => s + (p.alive ? 0 : -Math.sign(p.at.x) * 0.045), 0.01);
      B.goal.pitch = pods.reduce((s, p) => s + (p.alive ? 0 : Math.sign(p.at.z) * 0.035), -0.02);
      if ((st.groan -= dt) < 0) {
        st.groan = 9 + R() * 5;
        play('groan', { volume: 0.25 + 0.4 * st.strain, rate: 1.2 - 0.2 * st.strain, pan: 0.5 });
        fx.dust(MAST.x, MAST.y, MAST.z, 4, 4);
      }
      if (!st.hunted && n < 3 && st.t > 4 && quietNow()) {
        st.hunted = true;
        drones.launch(0);
        drones.launch(1, 3.2);
        play('horn', { volume: 0.22, rate: 1.7 });
        G.hint(nov() ? 'come' : G.gun.inp.mouse ? 'breath' : 'cancel');
      }
      if (st.strain >= 1) {
        gone('escaped');
        return;
      }
      if (!n && !drones.alive('hunter') && quietNow()) {
        go('heart');
        G.checkpoint(2);
        G.hintDone('breath');
        G.hintDone('cancel');
        G.hintDone('come');
        G.hint('last');
        B.goal.p.set(...POSE.p);
        B.goal.pitch = POSE.pitch * RAD;
        B.goal.roll = POSE.roll * RAD;
        B.goal.yaw = 0;
        G.loop('heart', 0.8);
        play('groan', { volume: 0.9, rate: 0.75 });
      }
    } else if (st.phase === 'heart') {
      st.strain = damp(st.strain, 0.55, 0.4, dt);
      st.late += flow / ease();
      st.danger = clamp(0.45 + 0.55 * st.late / LAST, 0, 1);
      if (st.late > LAST) {
        G.stopLoop('heart', 1);
        gone('escaped');
      }
    }
  }
  /** too late: the last cable parts and it drifts off with what it came for */
  function gone(why) {
    go('lost');
    for (const w of winches) if (w.alive) {
      cables.cut(w.k, 'to', 1.2);
    }
    cables.cut(TOWROPE, 'to', 2);
    play('cable', { volume: 1, rate: 0.7 });
    play('horn', { volume: 0.7, rate: 0.6, delay: 0.5 });
    B.goal.p.set(B.p.x + 60, B.p.y + 46, B.p.z - 80);
    B.v.set(5, 6, -7);
    G.fail(why);
  }

  // ================================================================ the fall
  const wk = { real: 0, t: 0, hit: 0, cut: -1, base: vec(), to: vec(), dp: vec(), quake: 0, smoke: 0, rub: 0, wash: false, two: false, slide: false, eng: vec() },
    FP = vec(), FQ = new THREE.Quaternion(), look = vec(), old = Array.from({ length: bodies }, () => vec()),
    now = Array.from({ length: bodies }, () => vec()), pose0 = new THREE.Matrix4();
  pose0.compose(vec(...POSE.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(POSE.pitch * RAD, YAW, POSE.roll * RAD, 'YXZ')), ONE);
  const centre = info.pieces.map((p) => p ? vec(...p.c) : vec());
  function startFall() {
    S.cam = 'film';
    S.play = false;
    go('fall');
    G.finish();
    st.fallen = 0;
    Object.assign(wk, { real: 0, t: 0, hit: 0, cut: -1, quake: 0, wash: false, two: false, slide: false, leap: 0 });
    wk.base.copy(cam.position);
    wk.to.copy(G.flight.fl.to);
    G.stopLoop('heart', 0.4);
    G.stopLoop('fans', 1.5);
    const p = wk.to;
    fx.shock(p, 0.030);
    play('clang', { volume: 0.8, rate: 0.65 });
    play('burst', { volume: 1, rate: 0.55, delay: 0.05 });
    fx.burst(p, vec(-6, 4, 14), { n: 160, speed: 50, size: 0.17, fire: 22, scale: 3.6, dark: 10 });
    fx.debris([5, 0, 1, 2], 48, p, vec(-6, 6, 18), 36, 2.0, 15);
    fx.flash(p.x, p.y, p.z, 190, [9, 4.2, 1.5], 0.45);
    wk.eng.copy(engine.userData.pos);
    wk.eq = engine.matrix.clone();
    if (load.on) for (const i of [5, 6]) cables.cut(i, 'to', 1);
  }
  /** metres from the camera to the nearest band of the hull */
  const nearestBand = () => { let d = 1e9; for (let k = 0; k < 9; k++) d = Math.min(d, now[id['bay' + k] - 1].distanceTo(cam.position)); return d; };
  const rate = (r) => r < 1.1 ? lerp(0.05, 0.14, r / 1.1) : lerp(0.14, 1.18, sstep(1.1, 2.2, r));
  const CUTS = [4.3, 9.1, 13.6], LEAP = [0.4, 2.4];   // s after the hit: two cuts and the last picture; and how much of the world each cut leaves out
  function fallStep(dt) {
    const r = wk.real += dt, w = dt * rate(r) + (wk.leap < 2 && r > CUTS[wk.leap] ? LEAP[wk.leap++] : 0), t0 = wk.t, t = st.fallen = wk.t = Math.min(film.end, wk.t + w);
    pose(t, w);
    if (t > fall.js.cable[1] && !wk.torn) {
      wk.torn = true;
      fx.dust(MAST.x, MAST.y, MAST.z, 12, 11, 1.4);
      fx.debris([4, 4, 2], 22, MAST, vec(-8, 14, 4), 22, 2.2);
      play('groan', { volume: 0.8, rate: 0.8 });
    }
    if (t > fall.js.cable[2] && !cables.ropes[TOWROPE].cutB) {
      cables.cut(TOWROPE, 'to', 2);
      play('cable', { volume: 0.7, rate: 0.75 });
    }
    // fire along the torn edges, smoke behind everything that burns
    if ((wk.smoke -= w) < 0 && t < 15) {
      wk.smoke = 0.032;
      const k = [4, 5, 4, 5, 3, 6][Math.floor(R() * 6)], b = 'bay' + k, a = R() * Math.PI * 2, end = k > 4 ? -1 : 1;
      piece(id[b], V3.set(Math.cos(a) * 24, Math.sin(a) * 22, end * 13), A1);
      const v = V4.copy(now[id[b] - 1]).sub(old[id[b] - 1]).multiplyScalar(w > 0 ? 1 / w : 0);
      fx.blow(A1.x, A1.y, A1.z, v.x * 0.35, v.y * 0.35 + 6, v.z * 0.35, 6.5, 12, 4.8, SMOKE, { heat: 1.25, rise: 9, drag: 0.7, alpha: 1 });
      for (let i = 0; i < 3; i++) fx.spark(A1.x, A1.y, A1.z, v.x + (R() - 0.5) * 34, v.y + R() * 26, v.z + (R() - 0.5) * 34, 1.2 + R(), 0.22);
      if (R() < 0.35) fx.scrap(
        [5, 0, 2, 1][Math.floor(R() * 4)], A1.x, A1.y, A1.z, v.x * 0.8 + (R() - 0.5) * 30, v.y * 0.7 + R() * 18, v.z * 0.8 + (R() - 0.5) * 30,
        1.6 + R() * 2.6, 10
      );
    }
    // where the hull grinds along the wall
    if ((wk.rub -= w) < 0 && t > 9.8) {
      wk.rub = 0.05;
      for (const k of [0, 1, 2, 3, 4]) {
        const p = now[id['bay' + k] - 1], g = place.ground(p.x, p.z), v = p.distanceTo(old[id['bay' + k] - 1]) / Math.max(w, 1e-4);
        if (p.y - g > 46 || g < 6 || v < 4 || R() < 0.4) continue;
        fx.blow(
          p.x + (R() - 0.5) * 26, g + 3, p.z + 14 + R() * 14, -4 + (R() - 0.5) * 9, 7 + R() * 9, 4 + R() * 8, 7 + R() * 5, 10, 4.4,
          R() < 0.4 ? STONE : DUST, { heat: -0.8, alpha: 0.85, drag: 0.7 }
        );
        if (R() < 0.7) for (let i = 0; i < 7; i++) fx.spark(p.x + (R() - 0.5) * 30, g + 4, p.z + 16, -10 + (R() - 0.5) * 30, 4 + R() * 16, 6 + R() * 22, 0.8 + R(), 0.18);
        if (R() < 0.5) fx.scrap(4, p.x, g + 5, p.z + 20, -8 + (R() - 0.5) * 20, 6 + R() * 14, 6 + R() * 12, 1.4 + R() * 3.4, 9);
      }
    }
    for (; wk.hit < fall.js.land.length && fall.js.land[wk.hit][0] <= t; wk.hit++) {
      const [, x, y, z, v, b] = fall.js.land[wk.hit], g = place.ground(x, z), big = b < 10;
      if (g < 5 && y < 90) {
        if (!wk.wash) {
          wk.wash = true;
          wave.start(76, -636, 1);
          play('wave', { volume: 1 });
          play('crash', { volume: 1, rate: 0.6 });
          G.kick(4, 1.5);
        } else if (big && !wk.two && t > 13.5) {
          wk.two = true;
          wave.again(x, z, 0.8);
          play('crash', { volume: 0.9, rate: 0.7 });
          G.kick(3, -1);
        } else if (big) wave.crown(x, z, 0.35);
        continue;
      }
      fx.dust(x, Math.max(g, 2), z, big ? 9 : 4, 8 + v * 0.35, 1.3);
      for (let i = 0; i < (big ? 7 : 3); i++) fx.scrap(
        4, x + (R() - 0.5) * 24, g + 5, z + (R() - 0.5) * 24, (R() - 0.5) * 26, 9 + R() * 18, (R() - 0.2) * 24, 1.5 + R() * 3.5, 9
      );
      if (big && wk.quake <= 0) {
        wk.quake = 0.5;
        G.kick(2, R() - 0.5);
        play('crash', { volume: 0.8, rate: 0.62 + R() * 0.2 });
        if (!wk.slide) {
          wk.slide = true;
          play('slide', { volume: 0.9 });
        }
      }
    }
    wk.quake -= dt;
    if (t0 < 0.4 && t >= 0.4) play('groan', { volume: 1, rate: 0.7 });
    if (t0 < 1.9 && t >= 1.9) {
      play('groan', { volume: 1, rate: 0.55 });
      play('burst', { volume: 0.7, rate: 0.6 });
    }
    fallCam(r, t);
    if (r > CUTS[2]) {
      S.cam = 'quiet';
      go('quiet');
      qt.t = 0;
      S.kick = S.kickV = 0;
    }
  }
  /** a point of piece i (given in the space of the barge, from the middle of the piece) in the world */
  const piece = (i, local, out) => {
    const b = ship.at(i), q = ship.turn(i);
    return out.copy(local).applyQuaternion(Q1.set(q.x, q.y, q.z, q.w)).add(centre[i]).add(V4.set(b.x, b.y, b.z)).applyMatrix4(root);
  };
  function pose(t, w) {
    const k = 1 - sstep(0, 1.6, t);
    FP.copy(B.p).sub(V3.set(...POSE.p)).multiplyScalar(k);
    root.copy(pose0);
    root.elements[12] += FP.x;
    root.elements[13] += FP.y;
    root.elements[14] += FP.z;   // the film starts from one pose; what it hung differently fades out
    for (let i = 1; i < N; i++) {
      film.get(i - 1, t, A1, FQ);
      const name = info.pieces[i].name;
      if (/^(ring|fan)/.test(name)) {
        const p = pods[+name.at(-1)];
        FQ.multiply(name[0] === 'r' ? p.q : Q2.copy(p.q).multiply(Q1.setFromAxisAngle(ZAX, p.spin)));
        if (name[0] === 'f') A1.add(p.blade.p);
      }
      ship.bone(i, A1, FQ);
      old[i - 1].copy(now[i - 1]);
      now[i - 1].copy(centre[i]).add(A1).applyMatrix4(root);
    }
    film.get(N - 1, t, FP, FQ);
    metals.put(mast, mast.userData.pos.copy(FP).add(MAST).sub(V3.set(0, MH / 2, 0).applyQuaternion(FQ)), FQ);
    head.set(0, MH + 2, 0).applyMatrix4(mast.matrix);
    piece(id.bay0, V3.copy(tow.local).sub(centre[id.bay0]), tow.at);
    if (load.on || !load.body) {
      film.get(N, t, FP, FQ);
      const e = engine.userData;
      V3.set(0, -5, 0).applyQuaternion(FQ).add(FP);
      const f = sstep(0, 1.2, t);
      e.pos.lerpVectors(wk.eng, V3, f);
      Q1.setFromRotationMatrix(wk.eq);
      metals.put(engine, e.pos, Q1.slerp(FQ, f));
      hook.userData.pos.copy(e.pos).add(V3.set(0, 14, 0).applyQuaternion(Q1));
      metals.put(hook, hook.userData.pos, Q1);
      hookLow.set(0, -4, 0).applyQuaternion(Q1).add(hook.userData.pos);
      slings[0].set(0, 9.8, -13).applyQuaternion(Q1).add(e.pos);
      slings[1].set(0, 11.5, 15).applyQuaternion(Q1).add(e.pos);
    }
    for (const o of drums) piece(id.deck1, V3.copy(o.local).sub(centre[id.deck1]), o.at);
    tie.forEach((o, i) => piece(id[['bay8', 'deck1', 'bay7', 'deck0'][i]], V3.copy(o.local).sub(centre[id[['bay8', 'deck1', 'bay7', 'deck0'][i]]]), o.at));
    cables.step(w);
    wave.step(w);
  }
  function fallCam(r, t) {
    const P = cam.position, tall = core.view.tall;
    let fov = 56, shake = sstep(0.1, 1, t) * 0.12, n = 0;
    if (r < CUTS[0]) {
      const a = sstep(0, 1.3, r), b = sstep(1.1, 4.3, r);
      P.copy(wk.base).lerp(V3.set(66, 462, -500), a).lerp(V4.set(tall ? -34 : -20, 440 - 26 * b, tall ? -300 : -440), b);
      look.copy(wk.to).lerp(V3.set(122, 500 - 26 * b - 60 * sstep(2.6, 4.3, r), -600), sstep(0.8, 2.5, r));
      fov = lerp(52, tall ? 64 : 58, b);
      if (r < 0.2) shake = 0.6;
    } else if (r < CUTS[1]) {
      // from the shelf across the gorge: the walls stand on both sides, the halves come down between them
      n = 1;
      const q = r - CUTS[0], e = q / 4.8;
      P.set(tall ? -70 : -96, (tall ? 380 : 352) - 128 * e, tall ? -190 : -372);
      V3.copy(now[id.bay2 - 1]).lerp(now[id.bay6 - 1], 0.42);
      V3.y -= 18 * (1 - e);
      look.lerp(V3, wk.cut === 1 ? 0.09 : 1);
      fov = tall ? 60 : 50;
    } else {
      // low over the river, further down: the wave comes up the gorge and goes by underneath
      n = 2;
      const q = r - CUTS[1] + 0.6, e = sstep(0, 6.2, q);
      P.set(-104 + 6 * e, 24 + 50 * sstep(1.5, 5.0, q), -376 + 8 * e);
      look.set(66 - 20 * e, 58 - 14 * e, -620 + 30 * e);
      fov = tall ? 58 : 48;
      shake = 0.10 + 0.55 * Math.exp(-((q - 4.0) ** 2) * 0.8);
    }
    if (n !== wk.cut) {
      wk.cut = n;
      S.kick = S.kickV = 0;
    }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.3;
    cam.up.set(G.reduced ? 0 : Math.sin(S.t * 0.5) * 0.02, 1, 0);
    cam.lookAt(look);
    cam.fov = fov * (tall ? 1 : 0.86);
  }
  // after it: the water runs off, gold high on the wall, a rainbow in the spray over what is left
  const qt = { t: 0, m: 0 };
  function quietStep(dt) {
    const t = qt.t += dt;
    wk.t = Math.min(film.end, wk.t + dt);
    pose(wk.t, dt);
    if ((qt.m -= dt) < 0) {
      qt.m = 0.30;
      const k = R();
      fx.blow(
        10 + R() * 170, 10 + R() * 60, -540 - R() * 200, 2 + R() * 3, 3 + R() * 4, (R() - 0.5) * 3, 20 + R() * 16, 3.5, 11,
        k < 0.75 ? SPRAY : GREY, { heat: -1, alpha: 0.26, drag: 0.1 }
      );
      if (k > 0.7) fx.blow(120 + R() * 60, 120 + R() * 60, -590, 2, 7, 0, 9, 7, 7, SMOKE, { heat: 0.9, rise: 6, alpha: 0.95 });
    }
    const e = sstep(0, 12, t), tall = core.view.tall, b = Math.sin(t * 0.12) * 1.2 * sstep(6, 16, t);
    if (tall) cam.position.set(-104 - e * 30 + b, 82 + e * 44, -350 + e * 46);
    else cam.position.set(-98 - e * 26 + b, 74 + e * 34, -368 + e * 26);
    look.set(tall ? 62 : 80, 62 + e * 16, -560);
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = tall ? 58 : 47;
    if (t > 1.0) G.end();
  }

  // ================================================================ the last ride: out over the gorge, under the hanging engine, into the furnace
  const LONG = {
    film: true, slow: 0.02, arc: 7, side: 1.2, rate: 0.7, blink: [3.30, 3.72], follow: true, aim: (out) => toWorld(HEART, out),
    keys: (D) => [
      [0, 40], [0.85, 44.5], [1.35, 72], [1.9, 190], [2.25, 214], [2.75, 224], [3.1, 262], [3.6, D - 190], [4.0, D - 96], [4.4, D - 40],
      [5.4, D - 11], [6.1, D]
    ],
    cams: [
      [0, -2.5, 0.30, 1.9, 40], [0.8, -2.7, 0.55, 0.7, 42], [1.4, -1.0, 0.62, -4.6, 66], [2.2, 0.9, -0.25, -4.8, 58], [2.7, 1.1, -0.1, -4.8, 56],
      [3.1, 0.4, 0.75, -4.6, 72], [4.0, -0.9, 0.7, -4.6, 72], [4.5, -1.0, 0.35, -5.0, 56], [5.4, -0.75, 0.42, -5.4, 50], [6.1, 0.4, 0.5, -6.4, 50]
    ],
    events: [[1.8, () => play('eagle', { volume: 0.7, rate: 0.8 })]]
  };

  // ================================================================ before the game: it lies at its moorings in the last light, for ever
  const at = vec();
  function attract(dt) {
    st.attract += dt;
    const t = st.attract, tall = core.view.tall, sway = Math.sin(t * 0.06), rise = Math.sin(t * 0.047 + 1);
    if (tall) {
      cam.position.set(-86 + sway * 34, 474 + rise * 10, -58 + Math.cos(t * 0.041) * 24);
      at.set(92, 516, -604);
      cam.fov = 56;
    } else {
      cam.position.set(-128 + sway * 46, 482 + rise * 15, -196 + Math.cos(t * 0.041) * 34);
      at.set(84, 512, -606);
      cam.fov = 44;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    G.aside();
  }
  function setBridge() {
    for (let k = 0; k < wreck.js.order.length; k++) {
      old_.get(11 + k, old_.end, FP, FQ);
      place.span.bone(wreck.js.order[k], FP, FQ);
    }
    place.settle();
  }
  const old_ = openFilm(wreck, (b) => b < 11 ? [0, 0, 0] : bridge.js.pieces[wreck.js.order[b - 11]].c);

  return { id: 'c2', parts: (name, out) => piece(id[name], V3.set(0, 0, 0), out), own, targets, st, B, pods, winches, load, wave, light: 'gold', help: 1.12, get windMarks() { return nov() && st.phase === 'moor' && st.gust < 0.2 ? 0 : 1; }, pause: 0.8, first, bells, get cut() {
    return { n: wk.cut, seconds: wk.real };
  },
    get danger() {
    return st.danger;
  },
    get stage() {
    return st.phase;
  },
  count(s) {
    const p = st.phase;
    if (p === 'moor') {
      s.targets = 4;
      s.targetsLeft = moored();
    } else if (p === 'fans') {
      s.targets = 4;
      s.targetsLeft = flying();
    } else {
      s.targets = 1;
      s.targetsLeft = st.fallen >= 0 ? 0 : 1;
    }
  },
  wind: (w) => nov() ? 0.4 + (st.phase === 'moor' ? st.gust : 1) * (3.0 + Math.sin(w * 0.16 + 0.4) * 0.9) : 5.2 + Math.sin(w * 0.16 + 0.4) * 1.9 + Math.sin(w * 0.47) * 0.5, slowmo: () => lerp(1, 0.36, st.slow), pulse: (t) => st.phase === 'heart' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, story, aimTargets, ride: (t) => t.kind === 'heart' ? LONG : t.kind === 'winch' && moored() === 1 || t.kind === 'pod' && flying() === 1 || t.kind === 'hunter' && drones.alive('hunter') === 1 && t.dist > 200 ? SHORT : null, ready: (t) => t.kind !== 'hunter' || t.dist < 520, move(w) {
    if (st.fallen < 0) {
      shipStep(w);
      wave.step(w);
    }
    drones.step(w);
    winchStep(w);
    flags.step(w, S.wind);
    for (const b of bells) b.step(w);
    if (st.phase === 'lost') B.goal.p.addScaledVector(AWAY, w);
  },
  begin(n) {
    Object.assign(st, {
      phase: ['moor', 'fans', 'heart'][n], t: 0, alarm: 0, alert: n > 0, strain: n ? 0.02 : 0, danger: 0, slow: 0, fallen: -1, hunted: n > 1 || flip && n > 0, lit: -1, turn: -1, wake: 0,
      late: 0, groan: 5, gust: 0
    });
    first.reset();
    // the winch in front of him first, the far one last
    tWinch.forEach((t, k) => { t.rank = 1 + (nov() ? [2, 0, 3, 1][k] : k) * 0.1; });
    wk.torn = false;
    ship.reset();
    wave.reset();
    setBridge();
    Object.assign(B, { pitch: 0, yaw: 0, roll: 0, wp: 0, wy: 0, wr: 0 });
    B.v.set(0, 0, 0);
    B.p.set(...REST.p);
    B.goal.p.set(...REST.p);
    Object.assign(B.goal, { pitch: 0, yaw: 0, roll: 0 });
    for (const w of winches) { w.alive = !n; w.keep = w.hide = false; w.drum.copy(w.at).setY(w.at.y + 7); }
    for (const p of pods) {
      Object.assign(p, { alive: n < 2, turn: n ? 1 : 0, speed: 0.5, fire: 0, drop: null, run: 0 });
      p.blade.t = n > 1 ? 30 : 0;
      p.blade.p.set(0, n > 1 ? -4000 : 0, 0);
      p.blade.v.set(0, 0, 0);
    }
    if (n === 2) {
      B.p.set(...POSE.p);
      B.pitch = POSE.pitch * RAD;
      B.roll = POSE.roll * RAD;
      Object.assign(B.goal, { pitch: B.pitch, roll: B.roll });
      B.goal.p.copy(B.p);
      st.strain = 0.5;
      G.loop('heart', 0.8);
    }
    load.on = n ? (st.keep ?? true) : true;
    load.body = null;
    load.v.set(0, 0, 0);
    load.p.set(B.p.x, B.p.y - 99, B.p.z);
    drones.set(0, 'wait');
    drones.set(1, 'wait');
    for (const b of bells) b.reset(n > 0);
    shipStep(0);
    cables.reset();
    if (n) for (const w of winches) {
      cables.cut(w.k, 'from', 0);
      cables.ropes[w.k].gone = true;
    }
    if (!load.on) {
      for (let i = 5; i < 9; i++) cables.ropes[i].gone = true;
      engine.userData.pos.set(0, -900, 0);
      hook.userData.pos.set(0, -900, 0);
    }
    place.eagles.forEach((m, i) => {
      m.userData.ring = [[-60, 470, -300, 66], [30, 486, -420, 78], [-190, 480, -560, 70]][i];
      m.userData.s = 3.0 - i * 0.35;
    });
  },
  remember() {
    st.keep = load.on;
  },
  frame() {
    const t = S.focus, tall = core.view.tall;
    if (t && t.kind === 'hunter') return { y: t.ay * 0.85, p: t.ap - 3 * RAD };
    if (st.phase === 'moor' && t) return { y: lerp(t.ay, 9.5 * RAD, tall ? (nov() ? st.t < 1.2 ? 0.6 : 0.12 : S.hits ? 0.35 : 1) : nov() ? 0.3 : 0.72), p: -3.4 * RAD };
    return { y: (tall ? 9 : 10) * RAD, p: (st.phase === 'heart' ? -3.5 : -1.5) * RAD };
  },
  film: fallStep, quiet: quietStep, attract, opening: { hero(t, P, K) { P.set(24 + t * 9, 448 + t * 5, (core.view.tall ? -372 : -470) + t * 6); K.copy(B.p).add(V3.set(0, 2, 0)); return core.view.tall ? 82 : 58; } }, get bow() {
    return S.cam === 'quiet' ? sstep(0.5, 6, qt.t) : 0;
  },
  lamps(glow) {
    const tw = 0.75 + 0.25 * Math.sin(S.w * 5), f = S.focus;
    drones.lamps(glow);
    for (const w of winches) if (w.alive) {
      const k = awake(w) || S.cam === 'attract' || S.cam === 'show' ? tw : 0.10;
      glow(w.lamp, 3.4, 3.2 * k, 0.7 * k, 0.09, 4);
    }
    for (const p of pods) if (p.alive && st.phase !== 'attract') {
      const open = covered(p, 0) ? 0.12 : 1;
      glow(p.valve, 4.2, 3.0 * open, 0.7 * open, 0.09, 6);
    }
    if (st.phase === 'heart' && f) {
      const b = 1.4 + 1.5 * G.beat(S.t);
      glow(tHeart.pos, 10, 2.4 * b, 0.6 * b, 0.08, 8);
    }
    if (st.fallen < 0 || st.fallen < 9) {
      V3.set(0, -3, -138);
      if (st.fallen >= 0) piece(id.bay0, V3.sub(centre[id.bay0]), A1);
      else toWorld(V3, A1);
      glow(A1, 13, 1.9, 0.62, 0.10, 6);
    }
  },
  look(visible) {
    const px = core.U.uPix.value / core.tier.near, d = V3.set(...(st.fallen < 0 ? B.p.toArray() : POSE.p)).distanceTo(cam.position),
      see = st.fallen >= 0 || core.seen(B.p, 175, G.gun.glass()), near = st.fallen >= 0 || d * px < (S.cam === 'attract' ? 0.75 : 0.38);
    // on a phone the small things of a falling barge are smaller than a pixel from further away: plain ones there
    const thrifty = core.tier.near <= 1, close = near && !(thrifty && st.fallen > 0 && nearestBand() * px > 0.15), fine = [near, close, close && !(thrifty && st.fallen > 5)];
    ship.meshes.forEach((m, i) => { m.visible = see && (i === 6 ? st.fallen > 0 : (i < 3) === fine[i % 3]); });
    for (const w of winches) {
      visible(w.m, w.alive || w.keep, 12, 0.10);
      visible(w.w, !w.alive && !w.keep, 12, 0);
    }
    visible(mast, true, 95, 0.22);
    visible(engine, engine.userData.pos.y > -300, 24, 0.17);
    visible(hook, hook.userData.pos.y > -300, 8, 0);
    drones.look(visible);
    for (const b of bells) visible(b.mesh, true, 3, 0);
  },
  shadowAt(out) {
    if (st.fallen >= 0) {
      out.copy(st.fallen < 5 ? B.p : V3.set(110, 190, -600));
      return 230;
    }
    const t = S.focus;
    if (t?.on && (S.sc > 0.5 || S.cam === 'flight') && t.pos.distanceTo(B.p) > 170) {
      out.copy(t.pos);
      return t.kind === 'hunter' ? 9 : 24;
    }
    out.copy(B.p);
    return 185;
  },
  sounds() {
    const n = flying(), up = st.phase === 'fans' ? 1 : 0.35;
    return { fans: [st.fallen >= 0 || S.cam === 'film' ? 0 : 0.42 * up * (0.3 + n / 5) * (S.sc > 0.5 ? 1.2 : 0.8), 0.8 + 0.12 * (4 - n), 0.1], rotor: drones.sound() };
  },
  dispose() {
    own.dispose();
  }, };
}
