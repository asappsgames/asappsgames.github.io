// The armoured walkers of the pass: six legs each, moved by true steps (a foot stays where it stands until its turn comes), a lantern that swings, and what becomes of them when ice, stone or snow comes down.
// Model: walker.bin (dev/canyon-sniper/gorge/make_walker.py). Bullets do not hurt them; one that is hit stops for a moment and ducks.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, sstep } from './core.js';
import { SMOKE } from './fx.js';
import { POWDER } from './snow.js';
import { snowy } from './ice.js';
import { SIGNAL, vivid } from './village-kit.js';

const STRIDE = 11.5, STAND = 0.64, LIFT = 2.7, HALT = 2.3;   // metres a foot travels, share of the time it stands, how high it is lifted, seconds a walker stands still after a hit
export const SIZE = 1.3, BACK = 30.0, HALF = 19.0;   // how big one is built, height of its back over the road, half its length

export function createWalkers(G, own, pack, shards, count) {
  const { core, place, metals, fx, play, R, S } = G, { RY } = place, V = () => new THREE.Vector3(), V1 = V(), V2 = V(), V3 = V(), V4 = V(), P1 = V(), dir = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), QI = new THREE.Quaternion(), M1 = new THREE.Matrix4(), MI = new THREE.Matrix4(), E1 = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), YUP = new THREE.Vector3(0, 1, 0), ZERO = V(), QU = new THREE.Quaternion();
  const { pieces, legs } = pack.js, id = {};
  own.pack(pack);
  pieces.forEach((p, i) => { if (p) id[p.name] = i; });
  const LEGS = legs.map((l, k) => {
    const h = V().set(...l.h), kn = V().set(...l.k), a = V().set(...l.a);
    return { h, k: kn, a, d1: kn.clone().sub(h).normalize(), d2: a.clone().sub(kn).normalize(), L1: h.distanceTo(kn), L2: kn.distanceTo(a), side: k & 1 ? 1 : -1, i: k >> 1, ph: ((k & 1) ^ (k >> 1 & 1) ? 0.5 : 0) + (k >> 1) * 0.045, ids: [id['thigh' + k], id['shin' + k], id['foot' + k]] };
  });
  const c = pieces.map((p) => p ? V().set(...p.c) : V()), CROOK = V().set(0, 27.6, -17.9);

  const items = Array.from({ length: count }, (_, i) => {
    const sk = metals.skeleton(own, pack, ['walker', 'walker_far'], pieces, {});
    snowy(sk.mat);
    // a red back with ivory flanks: from seven hundred metres it has to stand out against blue rock
    sk.mat.uniforms.uKit = metals.kitWith({ ...SIGNAL, 11: SIGNAL[2], 2: SIGNAL[11] });
    vivid(sk.mat, 0.30, 0.62);
    for (const m of sk.meshes) m.renderOrder = -1;      // before the snow behind them: when the slope breaks they fill half the picture, and whatever they cover need not be shaded (0.6 ms)
    sk.mat.uniforms.uSand.value = 0.36;
    sk.mat.uniforms.uSeed.value = i * 0.29;
    const caster = own.shadowOf(sk.caster(pack.geo.walker_far));
    return { i, sk, caster, s: 0, v: 0, want: 0, state: 'wait', t: 0, pos: V(), q: new THREE.Quaternion(), vel: V(), duck: 0, halt: 0, heat: 1, flash: 0, steps: LEGS.map(() => 0), swing: 0, swingV: 0, body: null, smoke: 0, pops: [], seed: i * 1.7, drop: 0, lean: 0, late: 0, dir: V(), size: SIZE };
  });

  // ---------------------------------------------------------------- one leg
  const curl = V();
  /** foot: place of the ankle in the space of the body */
  function leg(o, L, foot) {
    V1.copy(foot).sub(L.h);
    let d = V1.length();
    const most = (L.L1 + L.L2) * 0.985;
    if (d > most) { V1.multiplyScalar(most / d); d = most; }
    d = Math.max(d, 5.2);
    V1.normalize();
    // the knee stands up and out
    V2.set(L.side * 0.62, 1, (L.k.z - L.h.z) * 0.10).addScaledVector(V1, -V2.dot(V1)).normalize();
    const a = (L.L1 * L.L1 - L.L2 * L.L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(L.L1 * L.L1 - a * a, 0.01));
    V3.copy(L.h).addScaledVector(V1, a).addScaledVector(V2, h);   // knee
    V4.copy(L.h).addScaledVector(V1, d);                            // ankle
    const set = (n, rest, from, to, d0) => {
      Q1.setFromUnitVectors(d0, P1.copy(to).sub(from).normalize());
      P1.copy(c[n]).sub(rest).applyQuaternion(Q1).add(from).sub(c[n]);
      o.sk.bone(n, P1, Q1);
    };
    set(L.ids[0], L.h, L.h, V3, L.d1);
    set(L.ids[1], L.k, V3, V4, L.d2);
    Q1.copy(QI).slerp(QU, o.body ? 1 : 0);   // the sole stays flat on the snow
    P1.copy(c[L.ids[2]]).sub(L.a).applyQuaternion(Q1).add(V4).sub(c[L.ids[2]]);
    o.sk.bone(L.ids[2], P1, Q1);
  }
  /** where foot k stands or swings when the walker has come s metres far: along the road, and how high */
  const footAt = (L, s, out) => {
    const x = s / STRIDE + L.ph, n = Math.floor(x), f = x - n, home = -L.a.z;
    let at = (n - L.ph + STAND / 2) * STRIDE, up = 0;
    if (f > STAND) { const k = (f - STAND) / (1 - STAND); at += STRIDE * sstep(0, 1, k); up = Math.sin(Math.PI * Math.min(1, k * 1.08)) * LIFT * (1 - 0.35 * k); }
    out.along = at + home;
    out.up = Math.max(0, up);
    out.n = n;
    return out;
  }, FA = { along: 0, up: 0, n: 0 };

  function pose(o) {
    const { sk, q } = o, r = sk.root, mv = o.v > 0.2 ? 1 : 0, ph = o.s / STRIDE * TAU;
    if (o.body) {
      // it falls: the legs draw in, what is loose flies its own way
      r.compose(V1.copy(o.pos), q, ONE.setScalar(o.size));
      LEGS.forEach((L, k) => { const e = Math.min(1, o.t * 0.7), w = Math.sin(o.t * (2.3 + k * 0.4) + k * 2) * (o.state === 'lie' ? 2.6 * Math.exp(-o.t * 0.25) : 1.6); curl.set(L.a.x * lerp(1, 0.62, e), lerp(o.legY ?? 2.3, 6.5 + w, e), L.a.z * lerp(1, 0.75, e) + w); leg(o, L, curl); });
    } else {
      place.roadAt(o.s, 0, RY, o.pos, dir);
      o.dir.copy(dir);
      const bob = mv * Math.abs(Math.sin(ph)) * 0.42;
      Q2.setFromEuler(E1.set(mv * Math.sin(ph * 2 + 0.6) * 0.012 + o.drop * 0.05, Math.atan2(-dir.x, -dir.z) + (o.whirl || 0), mv * Math.sin(ph) * 0.020 + o.lean, 'YXZ'));
      q.copy(Q2);
      o.pos.y += (bob - o.duck * 2.6 - o.drop * 5.2) * o.size;
      r.compose(o.pos, q, ONE.setScalar(o.size));
      MI.copy(r).invert();
      QI.copy(q).invert();
      QI.multiply(Q1.setFromAxisAngle(YUP, Math.atan2(-dir.x, -dir.z)));
      LEGS.forEach((L, k) => {
        footAt(L, o.s / o.size, FA);
        if (FA.n !== o.steps[k]) { if (o.steps[k] && o.state !== 'wait' && S.w > 0.2) landed(o, L, FA.along * o.size); o.steps[k] = FA.n; }
        if (o.whirl) { curl.set(L.a.x, L.a.y + 2 + 2.4 * Math.sin(o.t * 13 + k * 2.1), L.a.z); leg(o, L, curl); return; }      // it hops round on all four
        place.roadAt(FA.along * o.size, -L.a.x * o.size, RY + (L.a.y + FA.up) * o.size, V2);
        leg(o, L, V2.applyMatrix4(MI));
      });
    }
    // shell: the plates close over each other when it ducks, and rattle when it is hit
    for (let k = 0; k < 5; k++) { const e = o.duck * (k - 2) * -0.34, j = o.flash * 0.25 * Math.sin(o.t * 61 + k * 2); sk.bone(id['plate' + k], P1.set(0, -o.duck * 0.25 * Math.abs(k - 2) + j, e), QU); }
    sk.bone(id.head, P1.set(0, -o.duck * 1.6, o.duck * 2.2), Q1.setFromAxisAngle(V1.set(1, 0, 0), Math.sin(ph * 2) * 0.03 * mv));
    sk.bone(id.belly, ZERO, QU);
    sk.bone(id.crook, ZERO, QU);
    Q1.setFromEuler(E1.set(o.swing, 0, o.swing * 0.5 + Math.sin(o.t * 1.7 + o.seed) * 0.06, 'XYZ'));
    P1.copy(c[id.lantern]).sub(CROOK).applyQuaternion(Q1).add(CROOK).sub(c[id.lantern]);
    sk.bone(id.lantern, P1, Q1);
    for (const p of o.pops) sk.bone(p.n, p.p, p.q);
  }
  function landed(o, L, along) {
    place.roadAt(along, -L.a.x * o.size, RY, V1);
    if (R() < 0.75 * core.tier.many) for (let i = 0; i < 2; i++) { const a = R() * TAU; fx.blow(V1.x + Math.cos(a) * 2.6, V1.y + 0.5, V1.z + Math.sin(a) * 2.6, Math.cos(a) * 5, 1.6 + R() * 2, Math.sin(a) * 5, 1.5, 3.2, 1.7 + R(), POWDER, { heat: -0.7, drag: 1.6, alpha: 0.65 }); }
    if (L.i === 1 && L.side > 0 && S.cam !== 'film') G.thud('gorge-step', V1, 0.30, 0.86 + o.i * 0.03 + R() * 0.06);
  }

  // ---------------------------------------------------------------- what can happen to one
  /** a bullet bounces off: it stands still for a moment and draws its shell together */
  function halt(o) {
    if (o.state !== 'walk') return;
    o.halt = HALT;
    o.flash = 1;
  }
  /** ice, stone or snow has got it. how: 'pierced' | 'crushed' | 'swept' */
  function kill(o, how, push = 1) {
    if (o.state !== 'walk') return false;
    Object.assign(o, { state: 'hit', t: 0, how, push, flash: 1, late: how === 'swept' ? 0.05 : how === 'crushed' ? 0.28 : 0.55, end: how === 'swept' ? '' : G.deaths.way('walker', how === 'crushed' ? CRUSHED : PIERCED, null), whirl: 0, whirlV: 0, told: 0 });
    ended(o);
    V1.copy(o.pos).setY(RY + 15 * o.size);
    fx.burst(V1, V2.set(0, 8, 0), { n: 120, speed: 44, size: 0.15, fire: 15, scale: 3.1, dark: 9 });
    fx.flash(V1.x, V1.y + 6, V1.z, 120, [11, 5, 1.8]);
    fx.shock(V1, 0.010);
    // the snow on the road jumps up in a ring, and what hit it flies in pieces
    for (let i = 0; i < 18 * core.tier.many; i++) { const a = i * 0.7 + R(); fx.blow(V1.x + Math.cos(a) * 15, RY + 1.5, V1.z + Math.sin(a) * 15, Math.cos(a) * (15 + R() * 9), 4 + R() * 6, Math.sin(a) * (15 + R() * 9), 4, 9, 2.8 + R(), POWDER, { heat: -0.7, drag: 1.3, alpha: 0.85 }); }
    if (how === 'pierced') shards.burst(V3.copy(V1).setY(V1.y + 12), V2.set(0, 9, 0), 24, 24, 2.1, 9);
    fx.debris([1, 2, 0, 5], 16, V1, V2, 24, 1.2, 10);
    for (let i = 0; i < 12; i++) fx.blow(V1.x + (R() - 0.5) * 14, V1.y + R() * 6, V1.z + (R() - 0.5) * 14, (R() - 0.5) * 14, 7 + R() * 9, (R() - 0.5) * 14, 2.5, 6, 3.2, [0.5, 0.52, 0.55], { heat: 0, drag: 1.2, rise: 6, alpha: 0.75 });
    // two plates jump off
    for (const n of how === 'swept' ? [1] : [1 + Math.floor(R() * 2), 3]) o.pops.push({ n: id['plate' + n], p: V(), q: new THREE.Quaternion(), v: V().set((R() - 0.5) * 9, 15 + R() * 9, (R() - 0.5) * 12), w: V().set((R() - 0.5) * 5, (R() - 0.5) * 3, (R() - 0.5) * 5) });
    play('burst', { volume: 0.9, rate: 0.8 + R() * 0.15, delay: G.later(V1) * 0.5, pan: G.pan(V1) });
    play('groan', { volume: 0.5, rate: 1.35, delay: 0.3 });
    return true;
  }
  // How one ends (deaths.js): over the edge at once; or it sits down first and its boiler thinks it over; or steam from its side turns it round and round; or its head flies off and the rest runs on;
  // under a block it is pressed flat, and its plates jump off one after the other like lids
  const PIERCED = { heart: ['over', 'sit', 'dance', 'head'] }, CRUSHED = { heart: ['flat', 'over', 'sit'] };
  const throwOff = (o, name, v, w) => o.pops.push({ n: id[name], p: V(), q: new THREE.Quaternion(), v, w });
  function ended(o) {
    const D = G.deaths, at = () => V().copy(o.pos).setY(o.pos.y + 13 * o.size), still = () => o.state === 'hit';
    if (o.end === 'sit') {
      o.late = 1.9;
      // the lantern comes off its crook and rolls away along the road, still burning
      throwOff(o, 'lantern', V().set(0, -4000, 0), V().set(0, 0.01, 0));
      D.fling('lamp', at().addScaledVector(o.dir, 17 * o.size), V().copy(o.dir).multiplyScalar(9).setY(4), { k: 1.9, bounce: 0.35, tone: 'bell', pitch: 1.4, life: 12, glow: { r: 5.5, c: [2.9, 1.1, 0.18], end: 10 } });
      D.trail(() => still() ? at() : null, { how: 'steam', sec: 1.8, k: 2.6, every: 0.03 });
      D.after(1.45, () => { if (still()) play('groan', { volume: 0.4, rate: 1.7, pan: G.pan(o.pos) }); });
      D.after(1.85, () => { if (still()) { D.pop(at(), V().set(0, 12, 0), 3.2); o.push = 1.15; } });
    } else if (o.end === 'dance') {
      o.late = 1.7;
      o.whirlV = (R() < 0.5 ? -1 : 1) * 1.2;
      play('horn', { volume: 0.18, rate: 2.4, pan: G.pan(o.pos) });
      D.trail(() => still() ? at().addScaledVector(V1.set(Math.cos(o.whirl * 1.0 + 1), 0, Math.sin(o.whirl + 1)), 9) : null, { how: 'steam', sec: 1.7, k: 2.8, every: 0.022 });
    } else if (o.end === 'head') {
      o.late = 1.25;
      throwOff(o, 'head', V().set((R() - 0.5) * 8, 27, -4), V().set(-6, 1, 1));
      D.peony(at(), V().set(0, 8, 0), { n: 60, speed: 22, w: 0.12 });
      D.trail(() => still() ? at() : null, { how: 'fire', sec: 1.3, k: 2.2 });
    } else if (o.end === 'flat') {
      o.late = 1.5;
      for (let k = 0; k < 5; k++) D.after(0.35 + k * 0.17, () => { if (!still()) return; if (!o.pops.some((p) => p.n === id['plate' + k])) throwOff(o, 'plate' + k, V().set((R() - 0.5) * 10, 19 + R() * 7, (R() - 0.5) * 8), V().set((R() - 0.5) * 7, (R() - 0.5) * 4, (R() - 0.5) * 7)); play('clang', { volume: 0.35, rate: 0.7 + k * 0.12, pan: G.pan(o.pos) }); });
    }
  }
  function topple(o) {
    // over the edge: a push to the outer side, then it is only weight
    o.body = { v: V(), w: V(), rest: 0, late: 0 };
    V1.set(-o.dir.z, 0, o.dir.x);   // to its right: the open side
    o.body.v.copy(V1).multiplyScalar((9.5 + R() * 3) * o.push).addScaledVector(o.dir, o.v * 0.5 + (R() - 0.5) * 4).setY(4.5 * o.push);
    o.body.w.copy(o.dir).multiplyScalar(0.75 + R() * 0.35).addScaledVector(YUP, (R() - 0.5) * 0.8).addScaledVector(V1, (R() - 0.5) * 0.5);
    o.legY = 2.3 + o.drop * 5;
    o.state = 'fall';
    o.t = 0;
  }
  const corners = [[-8, 0, -14], [8, 0, -14], [-8, 0, 14], [8, 0, 14], [-7, 20, -9], [7, 20, -9], [-7, 21, 11], [7, 21, 11], [0, 23, 2], [0, 3, 0]].map((p) => V().set(...p));
  function fall(o, w) {
    // a rigid body of ten points against the height of the ground
    const b = o.body, h = w / 2;
    let hard = 0;
    for (let k = 0; k < 2 && w > 0; k++) {
      b.v.y -= 9.81 * h;
      o.pos.addScaledVector(b.v, h);
      const l = b.w.length();
      if (l > 1e-4) {
        // it turns around its middle, not around its feet
        Q1.setFromAxisAngle(V1.copy(b.w).multiplyScalar(1 / l), l * h);
        V2.set(0, 11 * o.size, 0).applyQuaternion(o.q);
        o.pos.add(V2);
        o.q.premultiply(Q1).normalize();
        o.pos.sub(V2.set(0, 11 * o.size, 0).applyQuaternion(o.q));
      }
      V4.set(0, 11 * o.size, 0).applyQuaternion(o.q).add(o.pos);
      for (const p of corners) {
        V1.copy(p).multiplyScalar(o.size).applyQuaternion(o.q).add(o.pos);
        const g = place.ground(V1.x, V1.z), d = g - V1.y;
        if (d <= 0 || d > 40) continue;
        V2.set(place.ground(V1.x - 5, V1.z) - place.ground(V1.x + 5, V1.z), 10, place.ground(V1.x, V1.z - 5) - place.ground(V1.x, V1.z + 5)).normalize();
        P1.copy(V1).sub(V4);
        V3.crossVectors(b.w, P1).add(b.v);
        const vn = V3.dot(V2);
        o.pos.addScaledVector(V2, Math.min(d * V2.y, 1.4) * 0.4);
        if (vn >= 0) continue;
        hard = Math.max(hard, -vn);
        V1.copy(V2).multiplyScalar(-vn * 1.2).addScaledVector(V3.addScaledVector(V2, -vn), -0.12);
        b.v.addScaledVector(V1, 0.34);
        b.w.addScaledVector(V3.crossVectors(P1, V1), 0.34 / 95);
      }
      if (b.w.length() > 3.2) b.w.setLength(3.2);
    }
    b.late -= w;
    if (hard > 7 && b.late <= 0) {
      b.late = 0.35;
      V1.copy(V4);
      for (let i = 0; i < 9 * core.tier.many; i++) { const a = R() * TAU; fx.blow(V1.x + Math.cos(a) * 8, V1.y - 6, V1.z + Math.sin(a) * 8, Math.cos(a) * 12, 4 + R() * 6, Math.sin(a) * 12, 4.5, 8, 3.2, POWDER, { heat: -0.7, drag: 1.1, alpha: 0.85 }); }
      fx.debris([1, 2, 0], 6, V1, b.v, 14, 1.0, 8);
      for (let i = 0; i < 14; i++) fx.spark(V1.x + (R() - 0.5) * 14, V1.y - 6, V1.z + (R() - 0.5) * 14, b.v.x * 0.5 + (R() - 0.5) * 26, 5 + R() * 14, b.v.z * 0.5 + (R() - 0.5) * 26, 0.7 + R(), 0.12);
      shards.burst(V1, V2.set(0, 3, 0), 5, 12, 1.3, 8);
      G.thud('crash', V1, 0.55, 0.85 + R() * 0.25);
    }
    if ((o.smoke -= w) < 0) {
      o.smoke = 0.08;
      fx.blow(V4.x, V4.y, V4.z, b.v.x * 0.3, b.v.y * 0.3 + 3, b.v.z * 0.3, 3.2, 6.5, 3.4, SMOKE, { heat: 0.9, rise: 4, alpha: 0.95 });
      for (let i = 0; i < 2; i++) fx.spark(V4.x, V4.y, V4.z, b.v.x * 0.6 + (R() - 0.5) * 22, b.v.y * 0.5 + R() * 14, b.v.z * 0.6 + (R() - 0.5) * 22, 0.8 + R(), 0.11);
    }
    if (V4.y < 7) {
      // through the ice of the river
      o.state = 'gone';
      V1.set(V4.x, 3, V4.z);
      fx.burst(V1, V2.set(0, 12, 0), { n: 40, speed: 40, size: 0.2, fire: 7, scale: 3.5, dark: 4 });
      for (let i = 0; i < 22 * core.tier.many; i++) { const a = R() * TAU, s = 10 + R() * 22; fx.blow(V1.x + Math.cos(a) * 9, 3, V1.z + Math.sin(a) * 9, Math.cos(a) * s, 9 + R() * 20, Math.sin(a) * s, 7, 12, 4.5, POWDER, { heat: -0.7, drag: 0.8, alpha: 0.9, fall: 4 }); }
      shards.burst(V1, V2.set(0, 16, 0), 18, 22, 2.4, 9);
      fx.flash(V1.x, 12, V1.z, 120, [7, 3.4, 1.3]);
      G.thud('gorge-shatter', V1, 0.9, 0.7);
      G.thud('crash', V1, 0.7, 0.7);
      G.kick(0.8, 0.3);
    }
  }

  return {
    items, kill, halt, HALT,
    alive: () => items.reduce((n, o) => n + (o.state === 'walk' ? 1 : 0), 0),
    /** walker i at s metres, walking with speed v */
    set(i, s, v, state = 'walk') {
      const o = items[i];
      Object.assign(o, { s, v, want: v, state, t: 0, duck: 0, halt: 0, flash: 0, body: null, pops: [], drop: 0, lean: 0, smoke: 0, swing: 0, swingV: 0, how: '', end: '', whirl: 0, whirlV: 0 });
      o.sk.reset();
      LEGS.forEach((L, k) => { o.steps[k] = footAt(L, s / o.size, FA).n; });
      if (state !== 'gone') pose(o);
    },
    /** the snow has left it here: on its back, the legs still move a little, the lantern swings. at: the middle of its body in the world, q: how it lies */
    lie(i, at, q) {
      const o = items[i];
      this.set(i, o.s, 0, 'gone');
      Object.assign(o, { state: 'lie', t: 0, body: {}, legY: 2.3 });
      o.q.copy(q);
      o.pos.copy(at).sub(V1.set(0, 13 * o.size, 0).applyQuaternion(q));
      pose(o);
    },
    /** gap: how close the next one may come to the one in front of it */
    step(w, gap = 48) {
      let front = 1e9;
      for (const o of [...items].sort((a, b) => b.s - a.s)) {
        if (o.state === 'gone' || o.state === 'wait') continue;
        o.t += w;
        o.flash = damp(o.flash, 0, 5, w);
        for (const p of o.pops) { p.v.y -= 9.81 * w; p.p.addScaledVector(p.v, w); const l = p.w.length(); p.q.premultiply(Q1.setFromAxisAngle(V1.copy(p.w).multiplyScalar(1 / l), l * w)); if (p.p.y < -26) { p.p.y = -4000; p.v.set(0, 0, 0); } }
        if (o.state === 'walk') {
          o.halt = Math.max(0, o.halt - w);
          const room = front - o.s, stop = o.halt > 0 || room < gap, v0 = o.v;
          o.v = damp(o.v, stop ? 0 : o.want * clamp((room - gap) / 14 + 0.25, 0.25, 1), stop ? 5 : 1.6, w);
          o.duck = damp(o.duck, o.halt > 0.35 ? 1 : 0, o.halt > 0.35 ? 9 : 2.2, w);
          o.s += o.v * w;
          front = o.s;
          if (w > 0) { o.swingV += (-(o.v - v0) / w * 0.16 - o.swing * 7 - o.swingV * 0.7) * w; o.swing += o.swingV * w; }
          o.vel.copy(o.dir).multiplyScalar(o.v);
        } else if (o.state === 'hit') {
          o.v = damp(o.v, o.end === 'head' && o.t < 1 ? 12 : 0, 6, w);
          o.s += o.v * w;
          const low = o.end === 'flat' ? 1.75 : o.end === 'sit' ? 1.35 : o.end === 'dance' ? 0.15 : o.end === 'head' ? 0.25 : 1;
          o.drop = o.end === 'sit' ? low * (o.t < 0.5 ? 0.55 * sstep(0, 0.35, o.t) : 0.55 + 0.45 * sstep(0.75, 1.05, o.t)) : Math.min(low, o.drop + w / (o.end === 'flat' ? 0.10 : 0.42));
          if (o.end === 'dance') { o.whirlV += Math.sign(o.whirlV) * 9 * w; o.whirl += o.whirlV * w; }
          o.lean = -sstep(0.1, 0.9, o.t) * 0.22;
          if (o.t > o.late) topple(o);
        } else if (o.state === 'fall') fall(o, w);
        else if (o.state === 'lie') o.swing = 0.55 * Math.sin(o.t * 2.1) * Math.exp(-o.t * 0.12);
        o.sk.mat.uniforms.uHeat.value = o.state === 'walk' ? 0.95 + 0.2 * Math.sin(S.w * 5 + o.seed) : o.state === 'lie' ? 0.12 + 0.75 * Math.max(0, Math.sin(o.t * 2.6)) * Math.exp(-o.t * 0.10) : Math.max(0.15, 0.8 - o.t * 0.5);
        o.sk.mat.uniforms.uFlash.value = o.flash * (o.how === 'swept' ? 0 : 0.4);
        if (o.state !== 'gone') pose(o);
      }
    },
    lamps(glow) {
      for (const o of items) {
        const lies = o.state === 'lie';
        if (o.state !== 'walk' && !lies) { place.lantern(o.i, V1.set(0, -9999, 0), 0); continue; }
        const tw = (0.85 + 0.15 * Math.sin(S.w * 6 + o.seed)) * (lies && Math.sin(o.t * 23) + Math.sin(o.t * 9.1) > 1.1 ? 0.25 : 1), r = o.sk.root, b = o.sk.at(id.lantern);
        glow(V1.set(c[id.lantern].x + b.x, c[id.lantern].y + b.y, c[id.lantern].z + b.z).applyMatrix4(r), 7.5, 2.9 * tw, 1.0 * tw, 0.17, 4);
        place.lantern(o.i, V1, tw * (1 - o.duck * 0.4));
        if (!lies) glow(V1.set(0, 10.5, -22.5).applyMatrix4(r), 3.0, 2.2, 0.5, 0.07, 3);
      }
    },
    look() {
      const glass = G.gun.glass(), px = core.U.uPix.value * core.view.DPR / core.tier.near;
      for (const o of items) {
        const there = o.state !== 'gone' && o.state !== 'wait', see = there && core.seen(V1.copy(o.pos).add(V2.set(0, 15, 0)), 34, glass), near = see && V1.distanceTo(G.cam.position) * px < 0.16;
        o.sk.meshes[0].visible = near;
        o.sk.meshes[1].visible = see && !near;
        o.caster.visible = there;
      }
    },
    /** steps heard from the ledge: how near the nearest one is */
    near: () => items.reduce((d, o) => (o.state === 'walk' ? Math.min(d, o.pos.distanceTo(G.gun.EP)) : d), 1e9)
  };
}
