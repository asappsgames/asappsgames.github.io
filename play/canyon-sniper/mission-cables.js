// c11, the cable run. They cross from needle to needle, always one rope nearer.
// First rope: gondolas glide down on burning grips; without its grip a car is gone. Second rope: armoured cars that no bullet hurts, pulled up by a tub of stone that comes down on the twin rope: let the tub fall, and the armour races back into its own station.
// Third rope: a gondola as big as a ship. The bolt of its cable burns behind the spokes of a turning wheel. When it breaks, the ship swings through the clouds like a pendulum, and the needles that only the ropes kept upright fall one after the other.
// File: needles/cars.bin (dev/canyon-sniper/needles/make_cars.py). Tools shared with c12: needles-kit.js.
import * as THREE from 'three';
import { RAD, TAU, clamp, damp, lerp, sstep } from './core.js';
import { SEA } from './needles-sea.js';
import { CLOUD, LACQUER, SOOT, createNeedlesKit, lit } from './needles-kit.js';
import { createBanners, createCrew } from './cables-dress.js';

const HUB = 13, RIM = 22;                      // middle of the wheel and height of the rope over the platform of a station
const FIRST = { n: 5, v: 9.0, gap: 0.20, from: 0.12 }, PAIR = { n: 3, v: 10.5, back: -3.4 }, SHIP = { v: 6.6, from: 0.07, to: 0.86 };
const CAR = 1.6, TUB = 1.5, WAGON = 1.35;       // how much bigger than their models they are built: one has to find them at twelve hundred metres
const BODY = -8.4;                             // the middle of a gondola under the rope, in its model
const SPOKES = 6, PINS = [[5.0, 0, -1.25], [-5.0, 0, -1.25]];      // the two bolts, seen from the middle of the wheel, behind the spokes
const WIDE = {
  vary: true,
  keys: (D) => [[0, 40], [0.22, 56], [0.9, D * 0.78], [1.25, D * 0.94], [1.7, D]], slow: 0.14, arc: 1.6, side: 0, after: 1.5, rate: 1.1,
  cams: [[0, 1.5, 0.5, -3.6, 54], [0.8, -0.9, 0.7, -4.6, 70], [1.25, -2.4, 1.6, -11, 58], [1.7, -6.5, 4.5, -30, 48]]
};

export function createCables(G, { cars }) {
  const { S, fx, metals, core, play, R, cam } = G, own = core.scope(), place = G.place, { sea, needles } = place, kit = createNeedlesKit(G, own, LACQUER), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), EP = G.gun.EP;
  own.pack(cars);
  const flip = !!G.level.flip, paint = lit(kit.paint({ CUT: 1 }), 0.32), hull = lit(kit.paint({ PLATES: 1 }), 0.24), V3 = vec(), V4 = vec(), A1 = vec(), B1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), YAX = vec(0, 1, 0), ZAX = vec(0, 0, 1), XAX = vec(1, 0, 0);
  const all = [], make = (name, mat, k, seed = 0) => {
    const m = metals.machine(own, cars, name, mat);
    Object.assign(m.userData, { pos: vec(), sand: 0.05, seed, size: k, lost: true });
    all.push(m);
    return m;
  };

  // ================================================================ the heads of the lines
  const heads = {};
  ['n1', 'n2', 'n3', 'n4'].forEach((n, i) => {
    const [x, z, , top] = needles[n], yaw = Math.atan2(-x, -z), q = new THREE.Quaternion().setFromAxisAngle(YAX, yaw), house = make('station', paint, 17, i * 0.3), wheel = make('wheel', paint, 9.5, i * 0.2), hub = vec(x, top + HUB, z);
    house.userData.lost = wheel.userData.lost = false;
    house.userData.pos.set(x, top + 6, z);
    wheel.userData.pos.copy(hub);
    // a tower of lamps on the side where no rope comes in
    const tower = make('tower', paint, 11, i * 0.37), at = vec(i & 1 ? 11 : -11, 0, -6.2).applyQuaternion(q).add(vec(x, top, z));
    tower.userData.lost = false;
    tower.userData.pos.copy(at).y += 8;
    heads[n] = { n, x, z, top, q, yaw, house, wheel, tower, side: at, hub, rope: vec(x, top + RIM, z), a: i * 0.4, spin: 0.42 * (i & 1 ? -1 : 1), burn: 0, base: vec(x, top, z), gone: false };
  });
  const bolts = PINS.map((p, k) => ({ k, p, m: make('pin', paint, 3, k), q: new THREE.Quaternion().setFromAxisAngle(YAX, 0), alive: true }));

  // ================================================================ the ropes. The second line has two, side by side
  const side = (a, b, d) => { V3.copy(b).sub(a).setY(0).normalize(); return [vec(-V3.z * d, 0, V3.x * d).add(a), vec(-V3.z * d, 0, V3.x * d).add(b)]; }, r1 = heads.n1.rope, r2 = heads.n2.rope, r3 = heads.n3.rope, r4 = heads.n4.rope;
  const [u0, u1] = side(r2, r3, 3.8), [d0, d1] = side(r2, r3, -3.8), far = needles.s2, near = needles.s3;
  const set = kit.lines([
    { a: r1, b: r2, sag: 9, thick: 0.17 }, { a: u0, b: u1, sag: 7, thick: 0.17 }, { a: d0, b: d1, sag: 7, thick: 0.15 }, { a: r3, b: r4, sag: 8, thick: 0.30 },
    // lines that only carry flags: from the massifs to the heads
    { a: vec(far[0] + 26, 512, far[1] + 10), b: vec(0, 18.4, 0).add(heads.n3.side), sag: 13, thick: 0.10 }, { a: vec(near[0] - 40, 505, near[1] - 10), b: vec(0, 18.4, 0).add(heads.n2.side), sag: 12, thick: 0.10 },
    // and one that belongs to the village: it hangs low before everything, from the left needle beside the rifle to the right one
    { a: vec(-120.1, 399.2, -262.2), b: vec(227.6, 443.6, -189.6), sag: 24, thick: 0.10 }      // made fast on the very tips; seven metres under the bell on the right one
  ]), [L1, UP, DOWN, MAIN, F1, F2, F3] = set.list;
  const flags = kit.pennants([{ line: F1, n: 26, from: 0.03, to: 0.97, rope: set.ropes[4] }, { line: F2, n: 26, from: 0.03, to: 0.97, rope: set.ropes[5] }], { tints: [[0.95, 0.84, 0.62], [0.86, 0.09, 0.05], [0.95, 0.58, 0.12], [0.86, 0.09, 0.05]] }), cloths = kit.pennants([{ line: F3, n: core.tier.many < 0.8 ? 34 : 50, from: 0.02, to: 0.95, rope: set.ropes[6] }], { square: true, size: 1.5, tints: [[0.10, 0.28, 0.72], [0.92, 0.90, 0.86], [0.80, 0.07, 0.05], [0.10, 0.50, 0.20], [0.95, 0.66, 0.08]] });

  // ================================================================ what crosses
  const gondolas = Array.from({ length: FIRST.n }, (_, k) => ({ k, m: make('car', paint, 14, k * 0.27), s: 0, v: FIRST.v, w: 1.0, state: 'wait', q: new THREE.Quaternion(), p: vec(), t: 0 }));
  const pairs = Array.from({ length: PAIR.n }, (_, k) => ({ k, m: make('wagon', hull, 14, k * 0.31), tub: make('tub', paint, 11, k * 0.17), s: 0, v: PAIR.v, state: 'wait', q: new THREE.Quaternion(), p: vec(), qt: new THREE.Quaternion(), pt: vec(), up: { s: 0, w: 2.4, v: 0 }, down: { s: 1, w: 1.5, v: 0 }, t: 0 }));
  const ark = { m: make('ark', hull, 32, 0.6), s: SHIP.from, load: { s: 0, w: 5.5, v: 0 }, q: new THREE.Quaternion(), p: vec(), state: 'wait' };
  const wreck = { base: ark.p, q: ark.q, gone: true }, banners = createBanners(own), crew = createCrew(G, own, cars, kit.paint(), { ...heads, ark: wreck }, [
    { n: 'n1', job: 'look', at: [-5, 12.6], yaw: 0.2 }, { n: 'n1', job: 'walk', at: [0, 12.8], yaw: 0.5 }, { n: 'n2', job: 'crank', at: [-7.6, 2.6], yaw: 1.4 }, { n: 'n2', job: 'walk', at: [0, 12.8], yaw: 0 }, { n: 'n2', job: 'oil', at: [4.2, 3.9], yaw: 3.3 }, { n: 'n2', job: 'look', at: [6.4, 12.0], yaw: 0.3 },
    { n: 'n3', job: 'look', at: [-6.6, 12.0], yaw: 0.2 }, { n: 'n3', job: 'walk', at: [0, 12.8], yaw: 0.4 }, { n: 'n3', job: 'crank', at: [7.8, 2.6], yaw: -1.4 }, { n: 'n3', job: 'oil', at: [-3.4, 3.9], yaw: 2.9 }, { n: 'n4', job: 'walk', at: [0, 12.8], yaw: -0.3 }, { n: 'n4', job: 'look', at: [-6.6, 12.0], yaw: -0.4 }, { n: 'n4', job: 'crank', at: [7.8, 2.6], yaw: -1.4 }, { n: 'n4', job: 'fish', at: [6.4, 13.0], yaw: 0.35, y: -0.5 },
    // the last picture: they sit on what is left of the ship and fish in the clouds
    { n: 'ark', job: 'fish', at: [-2.4, 18.6], y: -15.5, yaw: -1.45, k: 1.35 }, { n: 'ark', job: 'fish', at: [-2.6, 11.0], y: -15.1, yaw: -1.75, k: 1.35 }, { n: 'ark', job: 'look', at: [-0.6, -20.5], y: -15.2, yaw: -1.3, k: 1.35 }
  ]);
  const st = { phase: '', t: 0, danger: 0, slow: 0, attract: 0, end: -1, crossed: 0, next: 0, wreck: 0, flare: -1 };

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 2, ...o });
  const tGrip = gondolas.map((c) => target({ kind: 'grip', c, r: 3.2, view: 25, rate: 0.9, worth: 100, follow: (T, out) => L1.at(clamp(c.s + c.v * T / L1.L, 0, 1), out, T).setY(out.y + 0.4) }));
  const tHook = pairs.map((c) => target({ kind: 'hook', c, r: 2.7, view: 23, rate: 1.05, worth: 130, follow: (T, out) => DOWN.at(clamp(1 - c.s - c.v * T / UP.L, 0, 1), out, T).setY(out.y - 0.5) }));
  const tArmour = pairs.map((c) => target({ kind: 'armour', c, r: 6.5, view: 20, hidden: true, guard: () => true }));
  // the cabin of a gondola only rings, like the armour: what counts is the brake on the rope
  const tCabin = gondolas.map((c) => target({ kind: 'armour', c, r: 6.0, view: 20, hidden: true, guard: () => true }));
  const tPin = bolts.map((b) => target({ kind: 'pin', b, r: 2.0, view: 19, slow: 1.7, worth: 160, rank: 1 + b.k * 0.2, guard: (T) => spoke(b, T) }));
  const bells = place.bells.c11.map((p, i) => G.bell(own, p, i)), targets = [...tGrip, ...tHook, ...tPin, ...tArmour, ...tCabin, ...bells.map((b) => b.target)];
  /** does a spoke cover the bolt T seconds from now? */
  function spoke(b, T) {
    const a = ((b.k ? Math.PI : 0) - heads.n3.a - heads.n3.spin * T) / TAU * SPOKES, f = Math.abs(a - Math.round(a));   // 0: a spoke lies on it, 0.5: the middle of a gap
    return f < 0.235;
  }
  function aimTargets() {
    const p = st.phase;
    for (const t of tGrip) { t.on = S.play && t.c.state === 'on' && t.c.s > 0.045 && t.c.s < 0.955; L1.at(clamp(t.c.s, 0, 1), t.pos).y += 0.4; t.rank = 1 + (1 - t.c.s) * 0.6; }
    for (const t of tHook) { t.on = S.play && t.c.state === 'on' && t.c.s > 0.05 && t.c.s < 0.95; DOWN.at(clamp(1 - t.c.s, 0, 1), t.pos).y -= 0.5; t.rank = 1 + t.c.k * 0.3; }
    for (const t of tArmour) { t.on = S.play && t.c.state === 'on'; t.pos.copy(t.c.p).y -= 9.4 * WAGON; }
    for (const t of tCabin) { t.on = S.play && t.c.state === 'on' && t.c.s > 0.012; t.pos.copy(t.c.p).y += BODY * CAR; }
    for (const t of tPin) { t.on = S.play && p === 'wheel' && t.b.alive && st.t > 0.8; pinAt(t.b, t.pos); }
  }
  const pinAt = (b, out) => out.set(...b.p).applyQuaternion(heads.n3.q).add(heads.n3.hub);

  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    crew.bang();
    if (t.kind === 'grip') return dropCar(t.c, t, dir);
    if (t.kind === 'hook') return dropTub(t.c, t, dir);
    if (t.kind === 'pin') return bolts.some((b) => b.alive && b !== t.b) ? slip(t.b) : startEnd(t.b);
  }
  function blocked(t, dir, p) {
    for (let i = 0; i < 22; i++) fx.spark(p.x, p.y, p.z, -dir.x * 14 + (R() - 0.5) * 26, 5 + R() * 13, -dir.z * 14 + (R() - 0.5) * 26, 0.4 + R() * 0.5, 0.07);
    play('clang', { volume: 0.55, rate: t.kind === 'armour' ? 0.9 : 1.3, delay: G.later(p) * 0.45, pan: G.pan(p) });
    if (t.kind === 'armour') G.hint(t.c.tub ? 'weight' : 'grip');
  }
  const boom = (p, k) => {
    fx.burst(p, V4.set(0, 3, 6).clone(), { n: 70 * k, speed: 30, size: 0.12, fire: Math.round(7 * k), scale: 1.1 * k, dark: 2 });
    fx.debris([5, 1, 2], 10 * k, p, V4.set(0, 5, 6), 18, 0.8 * k, 9);
    fx.flash(p.x, p.y, p.z, 80 * k, [9, 4.4, 1.6], 0.04 * k);
  };
  // How they end (deaths.js). A gondola: it drops, breaks in two, hangs by one hook for a while, runs back down its rope, or opens its floor first. A tub: it drops, turns over and pours out what is in it, or goes up in a flower
  const CAR_ = { heart: ['drop', 'half'], side: ['hang'], top: ['runaway'], low: ['floor'] }, TUB_ = { heart: ['drop', 'pour'], side: ['pour'], top: ['drop'], low: ['bang'] };
  /** still in the air: p is where it hangs, f tells after how many seconds it falls */
  function dropCar(c, t, dir) {
    c.state = 'gone';
    L1.release(c.load);
    const p = L1.at(c.s, vec());
    boom(p, 1);
    V3.copy(L1.dir).multiplyScalar(c.v * 0.7);
    const D = G.deaths, way = D.way('gondola', CAR_, t), s = D.side(t), fly = V3.setY(1.5).clone(), fall = (q = c.q, v = fly, w = V4.set((R() - 0.5) * 0.5, (R() - 0.5) * 0.7, 0.35 * (R() < 0.5 ? -1 : 1)), at = c.p) => kit.fall(c.m, at, q, v, w, 1.3, { hang: -BODY * CAR, scale: CAR });
    if (way === 'half') {
      const b = D.tear(c.m, [0, 0.15, 1], -0.6, { rag: 2.0, hot: 1.5 });
      fall(c.q, fly.clone().add(vec(0, 4, -6)), vec(0.9, 0.2, 0.3));
      D.part(b, { c: [0, -8, 3.2], v: fly.clone().add(vec(4 * s, 8, 6)), w: vec(-1.4, 0.3, 0.8 * s), r: 4, heavy: 1.4, trail: 'fire', k0: 1.5 });
      D.brass(V4.copy(c.p).setY(c.p.y - 13).clone(), fly, 4, 1.4);
    } else if (way === 'hang' || way === 'runaway') {
      // held by one hook: it tips over and swings; or without its brake back down the rope, faster and faster, with a tail of sparks
      let u = 0, go_ = c.v * 0.3, at_ = c.s, a = 0, av = 1.6 * s; const p2 = vec(), q2 = new THREE.Quaternion(), last = way === 'hang' ? 1.5 : 2.2;
      c.m.userData.lost = false;
      c.each = (w) => {
        u += w;
        if (way === 'runaway') { go_ -= 34 * w; at_ = Math.max(0.03, at_ + go_ * w / L1.L); for (let i = 0; i < 4; i++) fx.spark(p2.x, p2.y + 0.5, p2.z, L1.dir.x * 9 + (R() - 0.5) * 12, 2 + R() * 9, L1.dir.z * 9 + (R() - 0.5) * 12, 0.7, 0.10); }
        L1.at(at_, p2);
        av += (-(a - (way === 'hang' ? 0.95 * s : 0)) * 7 - av * 0.5) * w; a += av * w;
        lean(L1.dir, a, way === 'hang' ? 0.35 : clamp(-go_ * 0.012, 0, 0.5), q2);
        metals.put(c.m, p2, q2, CAR);
        c.m.userData.pos.copy(p2).y += 0.8 * BODY * CAR;
        if (u < last && at_ > 0.035) return;
        c.each = null;
        boom(p2, way === 'hang' ? 0.6 : 1.6);
        play('needles-rope', { volume: 0.7, rate: 1.3, pan: G.pan(p2) });
        fall(q2, V3.copy(L1.dir).multiplyScalar(way === 'hang' ? 0 : go_ * 0.7).add(V4.set(0, 2, 4)).clone(), vec(0.4, 0.5 * s, av * 0.5), p2);
      };
    } else if (way === 'floor') {
      // what is in it goes first: lanterns, cogs, a wheel
      const under = V4.copy(c.p).setY(c.p.y - 12.6 * CAR).clone();
      for (let i = 0; i < 9; i++) D.after(0.05 + i * 0.06, () => D.fling(['lamp', 'cog', 'bottle', 'lamp', 'wheel'][i % 5], under, fly.clone().add(vec((R() - 0.5) * 11, 3 + R() * 6, (R() - 0.5) * 9)), { k: 1.1 + R() * 0.7, life: 9, ...(i % 5 === 0 || i % 5 === 3 ? { glow: { r: 3.4, c: [3.0, 1.1, 0.2], end: 8 } } : {}) }));
      if (D.joke(0.4)) D.chute(under, vec(0, 4, 0), 3.4);
      fall(c.q, fly.clone().add(vec(0, 7, 0)), vec(0.3, 0.2, 1.1 * s));
    } else fall();
    play('needles-rope', { volume: 0.9, rate: 1.05 + R() * 0.15, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('burst', { volume: 0.7, rate: 1.1, delay: G.later(p) * 0.45, pan: G.pan(p) });
    if (S.hitT < 2.5 && S.hits > 0 && st.lastDrop && S.t - st.lastDrop < 4) G.bonus('chain', 1);
    st.lastDrop = S.t;
  }
  function dropTub(c, t, dir) {
    // the balance is gone: the tub falls, and the armour it held runs back
    c.state = 'back';
    DOWN.release(c.down);
    const p = DOWN.at(1 - c.s, vec());
    boom(p, 0.9);
    const D = G.deaths, way = D.way('tub', TUB_, t), s = D.side(t), tubFalls = (up = 0, w = V4.set(0.3 * (R() - 0.5), 0, 0.5)) => kit.fall(c.tub, c.pt, c.qt, V3.copy(DOWN.dir).multiplyScalar(-c.v * 0.6).add(vec(0, up, 0)), w, 1.4, { hang: 8.4 * TUB, scale: TUB, fire: 0.25, smoke: way === 'bang' });
    if (way === 'pour') {
      tubFalls(3, vec(0.2, 0.1, 1.9 * s));
      const from = V4.copy(c.pt).setY(c.pt.y - 7 * TUB).clone();
      for (let i = 0; i < 26; i++) D.after(i * 0.035, () => fx.scrap(3 + (i & 1), from.x + (R() - 0.5) * 6, from.y - i * 0.5, from.z + (R() - 0.5) * 6, (R() - 0.5) * 11 + 5 * s, R() * 6, (R() - 0.5) * 11, 1.2 + R() * 2.0, 8));
      for (let i = 0; i < 3; i++) D.fling('cog', from, vec((R() - 0.5) * 18, 9, (R() - 0.5) * 18), { k: 1.6, life: 8 });
    } else if (way === 'bang') { tubFalls(13, vec(1.3, 0.4, 0.8 * s)); D.after(0.75, () => { const q = c.tub.userData.pos.clone(); D.flower(q, vec(0, 4, 0), 110); D.pop(q, vec(0, 6, 0), 1.8); }); }
    else tubFalls();
    play('needles-rope', { volume: 1, rate: 0.85, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('groan', { volume: 0.8, rate: 1.1, delay: 0.5, pan: G.pan(c.p) });
    c.far = c.s;
    if (c.s > 0.5) G.bonus('chain', 1);
  }
  /** the armoured car is home again, much too fast */
  function crash(c) {
    c.state = 'gone';
    UP.release(c.up);
    const h = heads.n2, p = V4.copy(h.rope).setY(h.rope.y - 8).clone();
    st.wreck++;
    h.burn = Math.min(1.4, h.burn + 0.55);
    h.shake = 1;
    fx.shock(p, 0.03);
    boom(p, 2.6);
    fx.debris([5, 0, 1, 2, 3], 26, p, V3.set(-6, 9, 14), 26, 1.7, 11);
    play('burst', { volume: 1, rate: 0.6, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('crash', { volume: 0.9, rate: 0.75, delay: G.later(p) * 0.45 + 0.1, pan: G.pan(p) });
    G.kick(3, 2.5);
    kit.fall(c.m, c.p, c.q, V3.set(4 + R() * 5, 6, 9), V4.set(0.4, 0.3, -0.8), 2.2, { hang: 9.4 * WAGON, scale: WAGON });
    if (st.wreck === PAIR.n) breakHead(h, 0.7);
  }
  /** a station leaves its needle */
  function breakHead(h, delay = 0) { h.leave = delay; }

  // ================================================================ in motion
  const lean = (dir, roll, pitch, out) => out.setFromAxisAngle(YAX, Math.atan2(dir.x, dir.z)).multiply(Q1.setFromAxisAngle(ZAX, roll)).multiply(Q2.setFromAxisAngle(XAX, pitch));
  function headsStep(w) {
    for (const n in heads) {
      const h = heads[n];
      if (h.gone) continue;
      h.a += h.spin * w;
      h.shake = damp(h.shake || 0, 0, 1.4, w);
      const j = h.shake * 0.35;
      A1.set(h.x + Math.sin(S.w * 31) * j, h.top, h.z);
      if (!h.fallen) {
        metals.put(h.house, A1, h.q);
        metals.put(h.tower, V3.copy(h.side).setX(h.side.x + Math.sin(S.w * 27 + 1) * j), h.q);
        if (w > 0 && S.cam !== 'quiet' && R() < w * 1.5 * core.tier.many) { V3.set(5.4, 13, -8.4).applyQuaternion(h.q).add(h.base); fx.blow(V3.x, V3.y, V3.z, S.wind * 0.7 + (R() - 0.5), 2.6 + R(), 0, 1.0 + R() * 0.5, 1.5, 4.5 + R() * 2, [0.50, 0.47, 0.60], { heat: -0.9, rise: 1.2, drag: 0.3, alpha: 0.42 }); }   // somebody is cooking
        metals.put(h.wheel, V3.copy(h.hub).setX(h.hub.x + Math.sin(S.w * 31) * j), Q1.copy(h.q).multiply(Q2.setFromAxisAngle(ZAX, h.a)));
      }
      if (h.leave != null && (h.leave -= w) < 0) {
        h.leave = null;
        h.fallen = h.gone = true;
        boom(V4.copy(h.hub), 3);
        towerFalls(h);
        kit.fall(h.house, h.base, h.q, V3.set(h.x > 0 ? -5 : 5, 4, 10), V4.set(0.25, 0.1, h.x > 0 ? 0.3 : -0.3), 3.2, { hang: -3 });
        kit.fall(h.wheel, h.hub, h.wheel.quaternion.setFromRotationMatrix(h.wheel.matrix), V3.set(h.x > 0 ? -14 : 14, 9, 16), V4.set(0, 0.2, h.x > 0 ? 1.6 : -1.6), 1.6, { hang: 0, fire: 0 });
      }
      if (h.burn > 0 && w > 0 && R() < w * 16 * Math.min(1, h.burn)) fx.blow(h.x + (R() - 0.5) * 12, h.top + 5 + R() * 7, h.z + (R() - 0.5) * 8, S.wind * 0.8, 6 + R() * 5, 0, 2.4 + R() * 1.5, 5, 3, SOOT, { heat: 1.35, rise: 7, alpha: 0.9 });
    }
    for (const b of bolts) {
      const o = b.m.userData;
      o.lost = !b.alive || heads.n3.house.userData.lost;
      metals.put(b.m, pinAt(b, o.pos), b.k ? heads.n3.q : Q1.copy(heads.n3.q).multiply(Q2.setFromAxisAngle(ZAX, Math.PI)));
      o.heat = 1.3 + 0.5 * Math.sin(S.w * 6 + b.k * 2);
    }
  }
  function carsStep(w) {
    for (const c of gondolas) {
      if (c.each) c.each(w);
      if (c.state !== 'on') continue;
      c.t += w;
      c.s += c.v * w / L1.L;
      c.load.s = clamp(c.s, 0, 1);
      L1.at(clamp(c.s, 0.002, 0.998), c.p);
      lean(L1.dir, 0.12 * Math.sin(c.t * 1.05 + c.k * 1.7) + S.wind * 0.010, 0.06 + 0.055 * Math.sin(c.t * 0.8 + c.k * 2), c.q);   // it swings from the rope; the brake on the rope stays where it is
      metals.put(c.m, c.p, c.q, CAR);
      c.m.userData.pos.copy(c.p).y += 0.8 * BODY * CAR;
      c.m.userData.lost = c.s < 0.012;
      if (w > 0 && R() < w * 7) fx.spark(c.p.x, c.p.y + 0.6, c.p.z, -L1.dir.x * 3 + (R() - 0.5) * 4, 1 + R() * 3, (R() - 0.5) * 4, 0.5 + R() * 0.5, 0.05);
      if (c.s >= 0.975) { c.state = 'gone'; c.m.userData.lost = true; L1.release(c.load); crossed('n2'); }
    }
    for (const c of pairs) {
      if (c.state !== 'on' && c.state !== 'back') continue;
      c.t += w;
      if (c.state === 'back') c.v += PAIR.back * w * (1 + 0.6 * Math.max(0, -c.v / 20));
      c.s += c.v * w / UP.L;
      c.up.s = clamp(c.s, 0, 1);
      UP.at(clamp(c.s, 0.002, 0.998), c.p);
      lean(UP.dir, 0.05 * Math.sin(c.t * 0.9 + c.k), -0.05 + clamp(c.v * 0.006, -0.25, 0.1), c.q);
      metals.put(c.m, c.p, c.q, WAGON);
      c.m.userData.pos.copy(c.p).y -= 7 * WAGON;
      c.m.userData.lost = c.s < 0.02;
      if (c.state === 'on') {
        c.down.s = clamp(1 - c.s, 0, 1);
        DOWN.at(clamp(1 - c.s, 0.002, 0.998), c.pt);
        lean(DOWN.dir, 0.10 * Math.sin(c.t * 1.2 + c.k + 2), 0.02 + 0.05 * Math.sin(c.t * 0.9), c.qt);
        metals.put(c.tub, c.pt, c.qt, TUB);
        c.tub.userData.pos.copy(c.pt).y -= 5 * TUB;
        c.tub.userData.lost = c.s < 0.03 || c.s > 0.97;
        if (c.s >= 0.97) { c.state = 'gone'; c.m.userData.lost = c.tub.userData.lost = true; UP.release(c.up); DOWN.release(c.down); crossed('n3'); }
      } else {
        if (w > 0 && R() < w * 40) fx.spark(c.p.x, c.p.y + 0.5, c.p.z, (R() - 0.5) * 9, 2 + R() * 6, (R() - 0.5) * 9, 0.6 + R() * 0.5, 0.09);
        if (c.s <= 0.03) crash(c);
      }
    }
    if (ark.state === 'on' && st.end < 0) {   // in the film it goes its own way
      ark.s += SHIP.v * w / MAIN.L;
      ark.load.s = clamp(ark.s, 0, 1);
      arkPose();
    }
  }
  function arkPose() {
    // it hangs from two carriages: its length lies along the rope between them
    MAIN.at(clamp(ark.s - 14.5 / MAIN.L, 0, 1), A1);
    MAIN.at(clamp(ark.s + 14.5 / MAIN.L, 0, 1), B1);
    ark.p.lerpVectors(A1, B1, 0.5);
    V3.copy(B1).sub(A1).normalize();
    lean(V3, 0.018 * Math.sin(S.w * 0.6), -Math.asin(clamp(V3.y, -0.5, 0.5)), ark.q);
    metals.put(ark.m, ark.p, ark.q);
    ark.m.userData.pos.copy(ark.p).y -= 20;
    ark.m.userData.lost = ark.s < 0.02;
  }
  /** one of them got through. Two are too many */
  function crossed(n) {
    if (!S.play) return;
    st.crossed++;
    G.penalty('crossed');
    play('horn', { volume: 0.7, rate: 1.25, pan: G.pan(heads[n].base) });
    flare(heads[n]);
    if (st.crossed >= 2) lose();
  }
  function towerFalls(h) { crew.leave(h.n); kit.fall(h.tower, h.side, h.q, V3.set((R() - 0.5) * 8, 3, 6), V4.set(0.35, 0.2, 0.5 * (h.side.x < h.x ? 1 : -1)), 1.5, { hang: -8, fire: 0.4, smoke: false }); }
  function flare(h) { st.flare = 0; st.from = h; }
  function flareStep(w) {
    if (st.flare < 0 || (st.flare += w) > 3.4) return void (st.flare = -1);
    const t = st.flare, h = st.from, x = h.x + 3 * t, y = h.top + 14 + 62 * t - 11 * t * t;
    fx.lamp(V3.set(x, y, h.z), 16, 9, 1.2, 0.8, 8);
    if (w > 0) for (let i = 0; i < 2; i++) fx.spark(x, y, h.z, (R() - 0.5) * 5, -4 - R() * 6, (R() - 0.5) * 5, 1.0 + R() * 0.6, 0.12);
    fx.flash(x, y, h.z, 190, [2.6, 0.35, 0.25]);
  }
  function lose() {
    go('lost');
    G.stopLoop('heart', 0.5);
    st.look = heads[ark.state === 'on' ? 'n4' : 'n3'];
    for (const n of ['n4', 'n3', 'n2']) if (!heads[n].gone) heads[n].spin *= 2.2;
    play('horn', { volume: 0.9, rate: 0.8, delay: 0.2 });
    play('horn', { volume: 0.6, rate: 1.0, delay: 0.9 });
    flare(st.look);
    G.fail('crossed');
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; }, quietNow = () => !G.flight.fl.on && G.flight.fl.after < 0, ORDER = flip ? ['weights', 'cars', 'wheel'] : ['cars', 'weights', 'wheel'];
  function sendCars() {
    gondolas.forEach((c, k) => { c.state = 'on'; c.each = null; c.s = (flip ? 0.02 : FIRST.from) - (k ? k * FIRST.gap - (k > 1 ? 0.06 : 0) : 0) * 0.62; c.v = FIRST.v * (flip ? 1.18 : 1); c.t = k; c.load = { s: 0, w: c.w, v: c.v }; L1.loads.push(c.load); });
  }
  function sendPair() {
    const c = pairs[st.next++];
    Object.assign(c, { state: 'on', s: 0.0, v: PAIR.v * (1 + 0.08 * c.k) * (flip ? 1.1 : 1), t: 0 });
    Object.assign(c.up, { s: 0, v: c.v });
    Object.assign(c.down, { s: 1, v: -c.v });
    UP.loads.push(c.up);
    DOWN.loads.push(c.down);
  }
  const running = (l) => l.reduce((n, c) => n + (c.state === 'on' || c.state === 'wait' && l === gondolas ? 1 : 0), 0), leftPairs = () => pairs.reduce((n, c) => n + (c.state === 'on' || c.state === 'wait' ? 1 : 0), 0);
  function begin_(p) {
    go(p);
    if (p === 'cars') sendCars();
    if (p === 'weights') sendPair();
    if (p === 'wheel') {
      ark.state = 'on';
      ark.s = SHIP.from;
      if (!MAIN.loads.includes(ark.load)) MAIN.loads.push(ark.load);
      play('horn', { volume: 0.9, rate: 0.42, pan: G.pan(heads.n3.base) });
      G.loop('heart', 0.8);
      G.hint('bolts');
    }
  }
  function next() {
    const i = ORDER.indexOf(st.phase) + 1;
    G.checkpoint(i);
    begin_(ORDER[i]);
  }
  function story(dt) {
    st.t += dt;
    st.slow = damp(st.slow, st.phase === 'wheel' && st.end < 0 && ark.s > 0.12 ? 1 : 0, 2.2, dt);
    if (st.phase === 'lost' && S.cam === 'eye') { V3.copy(st.look.hub).y += 24; S.turnTo = { y: G.gun.yawOf(V3), p: G.gun.pitchOf(V3), t: 0 }; }
    if (!S.play) return;
    if (st.phase === 'cars') {
      if (st.t > 1) G.hint('grip');
      const on = gondolas.filter((c) => c.state === 'on');
      if (on.length < FIRST.n) G.hintDone('grip');
      st.danger = clamp(on.reduce((m, c) => Math.max(m, c.s), 0), 0, 1) * 0.7 + st.crossed * 0.15;
      if (!on.length && quietNow() && S.hitT > 1.6) next();
    } else if (st.phase === 'weights') {
      if (st.t > 1.2) G.hint('weight');
      const on = pairs.filter((c) => c.state === 'on'), back = pairs.some((c) => c.state === 'back');
      if (st.wreck) G.hintDone('weight');
      st.danger = clamp(on.reduce((m, c) => Math.max(m, c.s), 0), 0, 1) * 0.8 + st.crossed * 0.15;
      if (st.next < PAIR.n && (!on.length && !back && st.t > 1 && quietNow() || on.some((c) => c.k === st.next - 1 && c.s > 0.62))) sendPair();
      else if (st.next === PAIR.n && !on.length && !back && quietNow() && S.hitT > 1.6) next();
    } else if (st.phase === 'wheel') {
      st.danger = clamp((ark.s - SHIP.from) / (SHIP.to - SHIP.from), 0, 1);
      if (ark.s > SHIP.to) lose();
    }
  }

  // ================================================================ the end of the lines
  const en = { r: 0, t: 0, cut: -1, base: vec(), to: vec(), said: 0, P0: vec(), P4: vec(), L: 1, tip: 0, a: 0, v: 0, s: 0, under: false, hit: false, plane: vec(), glow: null, eye: vec(), lookT: -9 }, look = vec();
  /** the first bolt: the cable jumps out of its fork by some metres, and the ship drops with a jerk that shakes the whole line */
  function slip(b) {
    b.alive = false;
    const p = pinAt(b, vec());
    boom(p, 1.5);
    fx.shock(p, 0.02);
    play('needles-rope', { volume: 1, rate: 0.75, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('groan', { volume: 1, rate: 0.7, delay: 0.5, pan: G.pan(ark.p) });
    MAIN.waves.push({ s: ark.s, w: -4.5, t0: MAIN.t });
    st.slack = 1;
    heads.n3.shake = 0.8;
    heads.n3.spin *= -1.12;   // the wheel is thrown round: now the gaps come from the other side
    G.kick(2.5, 2);
  }
  function startEnd(b) {
    b.alive = false;
    S.cam = 'film';
    S.play = false;
    G.finish();
    go('end');
    Object.assign(en, { r: 0, t: 0, cut: -1, said: 0, under: false, hit: false, v: 0, glow: null, jump: false, wreck: false });
    en.base.copy(cam.position);
    en.to.copy(G.flight.fl.to);
    G.stopLoop('heart', 0.4);
    st.end = 0;
    const h = heads.n3, p = en.to.clone();
    fx.shock(p, 0.03);
    boom(p, 1.0);
    // the cable is free at this end: it whips away. The ship now hangs from the last needle alone
    MAIN.loose = true;
    set.cut(3, 'from', 1.6);
    en.P4.copy(heads.n4.rope);
    en.P0.copy(ark.p);
    en.tip = 0;
    en.low = SEA + 40;
    en.L = ark.p.distanceTo(en.P4);
    en.plane.copy(ark.p).sub(en.P4).setY(0).normalize();
    en.a = 0;   // how much of its way it has gone
    h.spin = -3.2;
    play('needles-rope', { volume: 1, rate: 0.6 });
    play('cable', { volume: 1, rate: 0.6 });
    play('clang', { volume: 0.9, rate: 0.5 });
  }
  // The film has 13 seconds: the cable jumps out and the ship falls (until `ship`), it ploughs through the clouds into the last needle, that needle comes down (`tower`: so many seconds after the blow), and all the others at once (`far`, two and a half
  // seconds), then what is left of the ship (`calm`), and on it the card
  const CUT = { ship: 1.9, tower: 1.0, far: 3.5, calm: 6.1, card: 1.6 };
  const rate = (r) => lerp(0.12, 1, sstep(0.3, 1.3, r));
  function endStep(dt) {
    const r = en.r += dt, w = dt * rate(r), t = en.t += w;
    st.end = t;
    // it hangs from the last needle alone now: it swings down, and the clouds take it up to its windows. So it ploughs on, straight at the needle that holds it
    if (!en.jump && r >= CUT.ship) {
      // the cut hides the long way: from here it always needs the same three seconds
      const rem = Math.min(265, en.L * (1 - en.a));
      Object.assign(en, { jump: true, jumpAt: t, a: 1 - rem / en.L, tip: 0.22, low: clamp(sea.at(lerp(en.P0.x, en.P4.x, 1 - rem / en.L), lerp(en.P0.z, en.P4.z, 1 - rem / en.L)), SEA - 6, SEA + 34) + 36 });
      en.speed = Math.max(rem - 49, 12) / 2.75;
      en.wide = clamp((en.L - 110) / 130, 0, 1);      // 0: it was almost there when the cable broke, then it falls from the height of the rope, straight against the foot of the needle
      en.fresh = true;
    }
    if (!en.hit) {
      en.v = en.jump ? en.speed : en.v + 13 * w;
      en.a += en.v * w / en.L;
      const u = en.a, dive = en.jump ? lerp(0.70 * en.wide, 1, sstep(0, lerp(1.9, 0.95, en.wide), t - en.jumpAt)) : Math.sin(clamp(u / 0.52, 0, 1) * Math.PI / 2), x = lerp(en.P0.x, en.P4.x, u), z = lerp(en.P0.z, en.P4.z, u), low = en.low = damp(en.low, clamp(sea.at(x, z), SEA - 6, SEA + 34) + 36, 2.2, w), y = lerp(en.P0.y, low, dive) + 3 * Math.sin(t * 2.1) * dive;
      const slope = en.fresh ? -0.24 : (y - ark.p.y) / Math.max(0.01, Math.hypot(x - ark.p.x, z - ark.p.z));
      en.fresh = false;
      ark.p.set(x, y, z);
      Q1.setFromAxisAngle(YAX, Math.atan2(-en.plane.x, -en.plane.z));
      en.tip = damp(en.tip, w > 0 ? -Math.atan(clamp(slope, -0.9, 0.3)) - 0.10 * dive : en.tip, 5, w);
      ark.q.copy(Q1).multiply(Q2.setFromAxisAngle(XAX, en.tip)).multiply(Q2.setFromAxisAngle(ZAX, 0.13 * Math.sin(t * 1.9) * (0.4 + dive)));
      metals.put(ark.m, ark.p, ark.q);
      ark.m.userData.pos.copy(ark.p).y -= 20;
      set.ropes[3].from.copy(ark.p);
      set.ropes[3].len = ark.p.distanceTo(en.P4) * 1.03 / (set.ropes[3].p.length - 1);
      if (dive > 0.90 && w > 0) {
        if (!en.under) {
          en.under = true;
          kit.plunge(x, z, lerp(2.4, 6, en.wide), { fire: 0 });
          play('needles-plunge', { volume: 1, rate: 0.55 });
          en.glow = sea.glow(V3.set(x, SEA - 6, z), 58, [3.4, 1.6, 0.6]);
          G.kick(4, 2);
        }
        en.glow.p.set(x, SEA - 6, z);
        // the bow throws the clouds aside in two long waves
        const f = -en.plane.x, g = -en.plane.z;
        sea.swell(0, x + f * 40, z + g * 40, 26, 13);
        sea.swell(1, x - f * 40, z - g * 40, 24, -34);
        if ((en.ring = (en.ring || 0) - w) < 0) { en.ring = 0.45; sea.ring(x - f * 10, z - g * 10, 13, 46, 4, 20); }
        for (let i = 0; i < (2.4 * core.tier.many + 1) * clamp(en.v / 60, 0.15, 1); i++) { const a = R() < 0.5 ? -1 : 1, s = 8 + R() * 6; fx.blow(x + f * (24 - R() * 46) - g * a * s, y - 30 + R() * 4, z + g * (24 - R() * 46) + f * a * s, en.v * f * 0.30 - g * a * (14 + R() * 12), 5 + R() * 9, en.v * g * 0.30 + f * a * (14 + R() * 12), 3 + R() * 3, 8, 1.6 + R() * 0.7, CLOUD, { heat: -1, drag: 1.2, fall: 7, alpha: 0.42 }); }
      }
      if (u > 1 - Math.min(0.5, 49 / en.L)) smash();      // the bow is there
    }
    else if (ark.state === 'sinks' && w > 0) {
      const q = t - en.hitAt, f = -en.plane.x, g = -en.plane.z;
      en.v *= Math.exp(-7 * w);
      en.fall = (en.fall || 0) + 13 * w;
      ark.p.x += f * en.v * w; ark.p.z += g * en.v * w; ark.p.y -= (q > 0.25 ? en.fall : 0) * w;
      en.tip = damp(en.tip, 0.34, 1.6, w);
      ark.q.setFromAxisAngle(YAX, Math.atan2(f, g)).multiply(Q2.setFromAxisAngle(XAX, en.tip)).multiply(Q2.setFromAxisAngle(ZAX, 0.30 * sstep(0, 1.6, q)));
      metals.put(ark.m, ark.p, ark.q);
      ark.m.userData.pos.copy(ark.p).y -= 20;
      ark.m.userData.heat = 1.6 + Math.sin(q * 40) * 0.5;
      for (let i = 0; i < 2; i++) if (R() < 0.6) { V3.set((R() - 0.5) * 8, -22 + R() * 10, (R() - 0.3) * 40).applyQuaternion(ark.q).add(ark.p); fx.blow(V3.x, V3.y, V3.z, -f * 5 + (R() - 0.5) * 6, 8 + R() * 9, -g * 5 + (R() - 0.5) * 6, 3 + R() * 2.4, 6, 1.6 + R(), SOOT, { heat: 1.7, rise: 7, drag: 0.6, alpha: 0.85 }); fx.spark(V3.x, V3.y, V3.z, (R() - 0.5) * 30, 6 + R() * 20, (R() - 0.5) * 30, 0.9, 0.12); }
      if (ark.p.y < SEA - 4 || q > 3.4) { ark.state = 'gone'; ark.m.userData.lost = true; }
    }
    if (en.said === 0 && t > 0.42) { en.said = 1; breakHead(heads.n3, 0.08); }
    if (en.hit) {
      const q = t - en.hitAt;
      if (en.said === 1 && q > 0.3) { en.said = 2; heads.n4.fallen = heads.n4.gone = true; fallHead(heads.n4); kit.topple('n4', dirTo('n4', 'n3'), { push: 0.15 }); }
      if (en.said === 2 && q > CUT.far - 1.25) { en.said = 3; pull('n3', 'n4', 0.15); pull('n2', 'n3', 0.13); pull('n1', 'n2', 0.17); }
    }
  }
  const dirTo = (a, b) => [heads[b].x - heads[a].x, heads[b].z - heads[a].z];
  /** the falling neighbour drags the next one after it */
  const TIED = { n1: [[0, 'from']], n2: [[0, 'to'], [1, 'from'], [2, 'from'], [5, 'to']], n3: [[1, 'to'], [2, 'to'], [4, 'to']] };   // which end of which rope is made fast on it
  function pull(n, to, push) {
    const h = heads[n];
    if (!h.gone) { h.fallen = h.gone = true; fallHead(h); }
    for (const [i, end] of TIED[n]) { set.list[i].loose = true; set.cut(i, end, 1.2); }
    kit.topple(n, dirTo(n, to), { push, big: 2.1 });
  }
  function fallHead(h) {
    boom(V4.copy(h.hub), 2.2);
    towerFalls(h);
    kit.fall(h.house, h.base, h.q, V3.set((R() - 0.5) * 6, 2, 8), V4.set(0.2, 0.1, 0.3 * (R() < 0.5 ? -1 : 1)), 3, { hang: -3, fire: 0.8 });
    kit.fall(h.wheel, h.hub, h.wheel.quaternion.setFromRotationMatrix(h.wheel.matrix), V3.set((R() - 0.5) * 20, 7, 12), V4.set(0, 0.2, 1.4), 1.6, { hang: 0, fire: 0 });
  }
  function smash() {
    const h = heads.n4;
    en.hit = true;
    en.hitAt = en.t;
    ark.state = 'sinks';
    en.fall = 0;
    if (en.glow) sea.out(en.glow);
    const bow = V4.set(0, -20, 25).applyQuaternion(ark.q).add(ark.p).clone();
    boom(bow, 3.4);
    G.deaths.after(0.22, () => boom(bow.clone().add(vec(-8, 9, 8)), 2.4));
    G.deaths.after(0.5, () => { boom(bow.clone().add(vec(6, 22, 10)), 2.0); fx.debris([5, 0, 1, 2], 30, bow, vec(-10, 18, 22), 30, 1.8, 10); });
    sea.swell(0, 0, 0, 1, 0);
    sea.swell(1, 0, 0, 1, 0);
    sea.glow(V3.set(h.x - 10, SEA - 22, h.z + 6), 105, [4.6, 1.75, 0.45], 4.2, { grow: 20 });
    sea.glow(V3.set(h.x + 20, SEA - 30, h.z - 10), 95, [2.6, 0.62, 0.22], 11, { flicker: 0.5 });
    sea.ring(h.x, h.z, 34, 90, 8, 20);
    fx.flash(h.x, SEA + 30, h.z + 20, 300, [7, 3.2, 1.2], 0.05);
    fx.shock(V3.set(h.x, SEA + 10, h.z), 0.035);
    for (let i = 0; i < 18; i++) { const a = R() * TAU; fx.blow(h.x + Math.cos(a) * 30, SEA + 2, h.z + Math.sin(a) * 30, Math.cos(a) * 24, 14 + R() * 20, Math.sin(a) * 24, 9 + R() * 5, 12, 2.4 + R(), i & 1 ? CLOUD : [0.30, 0.26, 0.32], { heat: i & 1 ? -0.8 : 1.1 * R(), rise: 3, drag: 0.8, alpha: 0.62 }); }
    set.ropes[3].cutA = true;
    set.cut(3, 'to', 1);
    play('needles-below', { volume: 1, rate: 0.6 });
    play('burst', { volume: 1, rate: 0.5 });
    G.kick(9, 6);
    h.shake = 4;
  }
  // ---------------------------------------------------------------- the cameras of it
  function endCam(r, t) {
    const P = cam.position, tall = core.view.tall, h3 = heads.n3, h4 = heads.n4;
    let n = 0, fov = 50, shake = 0.02;
    const q = en.hit ? t - en.hitAt : -1;
    if (r < CUT.ship) {
      // beside the wheel: the cable jumps out, the ship begins to fall away
      const a = sstep(0, 1.1, r);
      A1.set(h3.x - 34, h3.top + 25, h3.z + 62);
      P.copy(en.base).lerp(A1, a);
      look.copy(en.to).lerp(V3.copy(ark.p).setY(ark.p.y - 14), sstep(0.6, 1.8, r) * lerp(1, 0.05, clamp((ark.p.distanceTo(h3.hub) - 100) / 130, 0, 1)));      // a ship that is already far away is not worth the look: then the wheel house stays in the picture, it is next
      fov = lerp(48, tall ? 70 : 54, a);
      if (r < 0.3) shake = 0.6;
    } else if (q < CUT.tower) {
      // low over the clouds: it comes down like a pendulum and ploughs towards the last needle
      n = 1;
      const e = sstep(-0.6, 5.2, t - en.jumpAt);
      P.set(lerp(-34, 44, e), SEA + lerp(74, 48, sstep(0, 2.4, t - en.jumpAt)), lerp(-392, -262, e) + (tall ? 30 : 0));
      const f = en.hit ? sstep(0, 0.8, q) : 0;
      look.set(lerp(ark.p.x, h4.x - 12, f), lerp(clamp(ark.p.y - 16, SEA + 14, 460), SEA + 62, f), lerp(ark.p.z, h4.z, f));
      if (t - en.lookT > 0.5 || en.cut !== 1) en.eye.copy(look); else look.copy(en.eye.lerp(look, 1 - Math.exp(-5 * G.dt)));
      en.lookT = t;
      fov = tall ? 66 : 46;
      if (q > 0) shake = 1.6 * Math.exp(-q * 2.2) + 0.1;
      else if (en.under) shake = 0.25;
    } else if (q < CUT.far) {
      // under the last needle: it leans, breaks, and goes
      n = 2;
      P.set(h4.x - 78, SEA + 40, h4.z + 128);
      look.set(h4.x - 6 - 7 * (q - CUT.tower), h4.top - 34 - 19 * (q - CUT.tower), h4.z - 6);
      fov = tall ? 72 : 56;
      shake = 0.12;
    } else {
      // from the ledge of the rifle: all the others at once
      n = 3;
      const e = sstep(CUT.far, CUT.calm + 1, q);
      P.set(lerp(20, 8, e), lerp(446, 438, e), lerp(-34, -58, e));
      look.set(tall ? -26 : -34, tall ? 392 : 396, -760);
      fov = tall ? 74 : 37;
      shake = 0.35;
    }
    if (n !== en.cut) { en.cut = n; S.kick = S.kickV = 0; }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.03;
    cam.up.set(G.reduced ? 0 : Math.sin(S.t * 0.5) * 0.015, 1, 0);
    cam.lookAt(look);
    cam.fov = fov;
    if (q > CUT.calm) { S.cam = 'quiet'; go('quiet'); qt.t = 0; strand(); }
  }
  /** what is left: the ship lies in the clouds like in a harbour, stern under, half its lamps still burning, and a wheel of the lines still turns. The crew has found something to do */
  const qt = { t: 0 };
  const LIES = { at: vec(24, SEA + 4, -316), yaw: 1.12, pitch: -0.23, roll: 0.17 }, WHEEL = vec(-40, SEA + 5, -372);
  function strand() {
    en.wreck = true;
    sea.clear();
    wreck.gone = false;
    ark.m.userData.lost = false;
    ark.m.userData.cut = null;
    const h = heads.n4.wheel.userData;
    for (let i = kit.falling.length - 1; i >= 0; i--) if (kit.falling[i].m === heads.n4.wheel) kit.falling.splice(i, 1);
    h.lost = false;
    h.pos.copy(WHEEL);
    en.glow = sea.glow(V3.copy(LIES.at).setY(SEA - 14), 52, [3.0, 1.25, 0.42], 0, { flicker: 0.12 });
    sea.calm(4, -276, 230, 8);
    crew.afloat([[60, -286], [-16, -322], [80, -334], [-34, -300], [40, -264]]);
  }
  function wreckStep(w) {
    const t = qt.t, bob = 1.1 * Math.sin(t * 0.62) + 0.4 * Math.sin(t * 1.13);
    ark.q.setFromAxisAngle(YAX, LIES.yaw).multiply(Q1.setFromAxisAngle(ZAX, LIES.roll + 0.022 * Math.sin(t * 0.5))).multiply(Q2.setFromAxisAngle(XAX, LIES.pitch + 0.018 * Math.sin(t * 0.62 + 1)));
    sea.calm(4, -276, 230, 8);      // a harbour: no waves that stand between it and us, whenever the last bolt breaks
    ark.p.set(0, 22, 0).applyQuaternion(ark.q).add(LIES.at);
    ark.p.y += bob;
    metals.put(ark.m, ark.p, ark.q);
    ark.m.userData.pos.copy(LIES.at);
    ark.m.userData.heat = 0.75 + 0.25 * Math.sin(t * 2.1) * Math.sin(t * 5.3 + 1) - 0.45 * (Math.sin(t * 0.9 + 2) > 0.93 ? 1 : 0);
    metals.put(heads.n4.wheel, WHEEL, Q1.setFromAxisAngle(YAX, 0.42).multiply(Q2.setFromAxisAngle(ZAX, -t * 0.35)), 1.25);
    if (w <= 0) return;
    if (R() < w * 5) { V3.set((R() - 0.5) * 9, -20 + R() * 4, -18 - R() * 9).applyQuaternion(ark.q).add(ark.p); fx.blow(V3.x, V3.y, V3.z, S.wind * 0.6, 3 + R() * 3, 0, 2.2 + R() * 1.6, 2.6, 4 + R() * 2, [0.86, 0.72, 0.74], { heat: -0.9, rise: 1.6, drag: 0.4, alpha: 0.42 }); }
    if (R() < w * 2.2) { V3.set(0, -8.4, 0).applyQuaternion(ark.q).add(ark.p); fx.blow(V3.x, V3.y, V3.z, S.wind, 4 + R() * 2, 0, 1.3, 2.4, 6, [0.40, 0.36, 0.48], { heat: -0.7, rise: 2.4, drag: 0.3, alpha: 0.5 }); }
    if (R() < w * 3) { V3.set(-6, -19 + R() * 3, -14 + R() * 6).applyQuaternion(ark.q).add(ark.p); for (let i = 0; i < 5; i++) fx.spark(V3.x, V3.y, V3.z, -3 + (R() - 0.5) * 7, 3 + R() * 7, 4 + R() * 5, 0.6 + R() * 0.6, 0.06); }
  }
  /** the picture behind the card. Far behind the ship something very large stands before the horizon */
  function quietStep(dt) {
    const t = qt.t += dt, tall = core.view.tall, e = sstep(0, 22, t);
    en.t += dt;
    wreckStep(dt);
    const y = LIES.at.y + 2;
    if (tall) { cam.position.set(lerp(-14, -4, e), y + lerp(27, 32, e), lerp(-172, -182, e)); look.set(20, y + 14, -316); cam.fov = 56; }
    else { cam.position.set(lerp(-26, -8, e), y + lerp(25, 30, e), lerp(-198, -208, e)); look.set(19, y + 14, -316); cam.fov = 44; }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    place.omen = damp(place.omen || 0, 1, 0.5, dt);
    if (t > 2.4 && !qt.horn) { qt.horn = true; play('horn', { volume: 0.35, rate: 0.3 }); }
    if (t > CUT.card) G.end();
  }

  // ================================================================ flags behind everything that moves
  const stream = (m, q, x, y, z, k, d, len, wide, look, seed) => banners.put(A1.set(x, y, z).multiplyScalar(k).applyQuaternion(q).add(m), d, len, wide, look, seed);
  function dress() {
    const g = S.wind * 0.05;
    for (const c of gondolas) if (!c.m.userData.lost && (c.state === 'on' || c.state === 'show')) { const l = c.state === 'show' && c.k < 2 ? UP : L1; B1.copy(l.dir).multiplyScalar(-1).add(V3.set(g, -0.10, 0.12)).normalize(); stream(c.p, c.q, 0, -3.3, -4.9, CAR, B1, 15, 3.6, 0, c.k * 0.31); }
    for (const c of pairs) if (!c.m.userData.lost && (c.state === 'on' || c.state === 'back')) { B1.copy(UP.dir).multiplyScalar(-Math.sign(c.v)).add(V3.set(g, -0.05, 0.1)).normalize(); stream(c.p, c.q, 0, -5.2, -5.4 * Math.sign(c.v), WAGON, B1, 13, 3.0, 1, c.k * 0.31); }
    if (!ark.m.userData.lost && (!en.hit || en.wreck || ark.state === 'sinks')) for (const e of [-1, 1]) { B1.set(0.8 + g, 0.02, 0.45).normalize(); stream(ark.p, ark.q, 0, -7.4, e * 7, 1, B1, 9, 2.8, 0, e * 0.2 + 0.5); stream(ark.p, ark.q, 0, -15.0, e * 30.6, 1, B1, 12, 3.4, 1, e * 0.3 + 0.4); }
    for (const n in heads) { const h = heads[n]; if (h.gone) continue; B1.set(0.9 + g, 0.04, 0.38).normalize(); stream(h.base, h.q, 0, 22.4, -2.05, 1, B1, 14, 4.0, 0, h.a0 ||= h.top * 0.013); }
    banners.done();
  }

  // ================================================================ the last ride: along the cable, over the ship, between the spokes
  const LONG = {
    film: true, slow: 0.03, arc: 3, side: -1.0, rate: 0.75, blink: [2.9, 3.25], follow: true, aim: (out) => pinAt(bolts.find((b) => b.alive) || bolts[1], out), keys: (D) => [[0, 40], [0.85, 44.5], [1.35, 74], [2.0, D * 0.36], [2.6, D * 0.55], [3.3, D * 0.80], [4.0, D - 44], [4.7, D - 14], [5.6, D]], cams: [
      [0, 2.5, 0.25, 1.9, 40], [0.8, 2.7, 0.5, 0.7, 42], [1.4, 1.0, 0.6, -4.6, 66], [2.3, -1.6, 0.5, -4.2, 60], [3.0, -0.6, 0.8, -4.8, 70], [4.0, 0.7, 0.5, -5.0, 60], [4.8, 0.8, 0.3, -5.4, 48], [5.6, 0.5, 0.4, -6.4, 46]
    ]
  };

  // ================================================================ before the game: the lines in the first light, cars that come and go, for ever
  const at = vec();
  function attract(dt) {
    st.attract += dt;
    const t = st.attract, tall = core.view.tall, sway = Math.sin(t * 0.05), rise = Math.sin(t * 0.041 + 1);
    // the great ship hangs in the middle of the near line and hardly moves; gondolas come and go around it
    ark.state = 'show';
    ark.s = 0.52 + 0.035 * Math.sin(t * 0.05);
    if (!MAIN.loads.includes(ark.load)) MAIN.loads.push(ark.load);
    ark.load.s = ark.s;
    arkPose();
    for (const c of gondolas) {
      const line = c.k < 2 ? UP : L1;
      c.state = 'show';
      c.s = ((t * 0.011 + c.k * 0.37) % 1) * 0.94 + 0.03;
      c.t = t + c.k * 2;
      line.at(c.s, c.p);
      lean(line.dir, 0.12 * Math.sin(c.t * 1.05 + c.k * 1.7), 0.06 + 0.05 * Math.sin(c.t * 0.8 + c.k * 2), c.q);
      metals.put(c.m, c.p, c.q, CAR);
      c.m.userData.pos.copy(c.p).y += 0.8 * BODY * CAR;
      c.m.userData.lost = c.s < 0.04 || c.s > 0.96;
    }
    if (tall) { cam.position.set(-52 + sway * 14, SEA + 92 + rise * 8, -300 + Math.cos(t * 0.036) * 14); at.set(-14, SEA + 134, -700); cam.fov = 60; }
    else { cam.position.set(-104 + sway * 20, SEA + 88 + rise * 9, -318 + Math.cos(t * 0.036) * 18); at.set(-22, SEA + 128, -640); cam.fov = 50; }
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    G.aside();
  }

  return {
    id: 'c11', own, targets, st, kit, heads, gondolas, pairs, ark, en, light: 'dawn', help: 1.22, windMarks: 1, pause: 0.7, get cut() { return { n: en.cut, seconds: en.r }; },
    get danger() { return st.danger; }, get stage() { return st.phase; },
    count(s) {
      const p = st.phase;
      s.targets = p === 'cars' ? FIRST.n : p === 'weights' ? PAIR.n : 2;
      s.targetsLeft = p === 'cars' ? running(gondolas) : p === 'weights' ? leftPairs() : st.end >= 0 ? 0 : bolts.filter((b) => b.alive).length;
    },
    wind: (w) => 2.6 + Math.sin(w * 0.19 + 1.2) * 1.3 + Math.sin(w * 0.47) * 0.5, slowmo: () => lerp(1, 0.45, st.slow), pulse: (t) => st.phase === 'wheel' && st.end < 0 ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(en.r) : 1,
    story, aimTargets, hit, blocked, ride: (t) => t.kind === 'pin' && bolts.filter((b) => b.alive).length === 1 ? LONG : t.kind === 'grip' && running(gondolas) === 1 || t.kind === 'hook' && leftPairs() === 1 ? WIDE : null,
    move(w) {
      headsStep(w);
      carsStep(w);
      flareStep(w);
      kit.step(w);
      set.step(w);
      flags.step(S.wind);
      cloths.step(S.wind);
      crew.step(w);
      dress();
      for (const b of bells) b.step(w);
    },
    begin(n) {
      const p = ORDER[n], done = (k) => ORDER.indexOf(k) < n;
      Object.assign(st, { phase: p, t: 0, danger: 0, slow: 0, end: -1, crossed: 0, next: done('weights') ? PAIR.n : 0, wreck: done('weights') ? PAIR.n : 0, flare: -1, lastDrop: 0 });
      Object.assign(en, { r: 0, t: 0, cut: -1, hit: false, under: false, jump: false, wreck: false });
      wreck.gone = true;
      ark.m.userData.heat = 1;
      qt.horn = false;
      place.omen = 0;
      kit.clear();
      sea.clear();
      set.reset();
      crew.reset();
      for (const k of ['n1', 'n2', 'n3', 'n4']) {
        const h = heads[k];
        if (place.gone.has(k)) place.broken(k, false);
        Object.assign(h, { gone: false, fallen: false, leave: null, burn: 0, shake: 0, spin: 0.42 * (h.n === 'n2' || h.n === 'n4' ? -1 : 1) });
        h.house.userData.lost = h.wheel.userData.lost = h.tower.userData.lost = false;
        h.tower.userData.pos.copy(h.side).y += 8;
        h.house.userData.pos.set(h.x, h.top + 6, h.z);
        h.wheel.userData.pos.copy(h.hub);
      }
      if (done('weights')) { heads.n2.gone = heads.n2.fallen = true; heads.n2.house.userData.lost = heads.n2.wheel.userData.lost = heads.n2.tower.userData.lost = true; heads.n2.burn = 0; }
      for (const c of gondolas) { c.state = done('cars') ? 'gone' : 'wait'; c.m.userData.lost = true; }
      for (const c of pairs) { c.state = done('weights') ? 'gone' : 'wait'; c.m.userData.lost = c.tub.userData.lost = true; }
      ark.state = 'wait';
      ark.s = 0;
      ark.m.userData.lost = true;
      for (const b of bolts) b.alive = true;
      st.slack = 0;
      for (const b of bells) b.reset(n > 0);
      begin_(p);
      if (p !== 'wheel') G.stopLoop('heart', 0.1);
      headsStep(0);
      carsStep(0);
      set.step(0);
    },
    remember() {},
    frame() {
      const t = S.focus, tall = core.view.tall;
      if (t && !t.hidden) return { y: t.ay * (tall ? 0.9 : 0.6), p: Math.min(t.ap, 0) * 0.7 - (tall ? 3.2 : 2.2) * RAD };
      return { y: 0, p: (tall ? -3.4 : -2.6) * RAD };
    },
    film(dt) { endStep(dt); endCam(en.r, en.t); }, quiet: quietStep, attract, opening: {
      // beside the first gondola, or beside the wheel from which the first armoured car comes
      hero(t, P, K) {
        const tall = core.view.tall;
        if (flip) { K.copy(heads.n2.hub).y -= 5; P.copy(K).add(V3.set(-34 + 4 * t, 7 - t, (tall ? 78 : 62) - 3 * t)); return tall ? 58 : 46; }
        K.copy(gondolas[0].p).y -= 12;
        P.copy(K).add(V3.set((tall ? 14 : 24) - 3 * t, 1 + 1.5 * t, (tall ? 52 : 42) - 2 * t));
        K.x -= tall ? 2 : 7;
        return tall ? 56 : 46;
      } },
    lamps(glow) {
      const w = S.w, warm = (p, s, k) => glow(p, s, 2.6 * k, 1.35 * k, 0.5 * k, 4);
      for (const c of gondolas) if (c.state === 'on' || c.state === 'show') { const k = S.focus?.c === c ? 1.5 : 1; glow(V3.copy(c.p).setY(c.p.y + 0.3), 9, 4.4 * k, 1.5 * k, 0.35 * k, 6); glow(V3.copy(c.p).setY(c.p.y + BODY * CAR), 22, 0.55, 0.22, 0.06, 9); }
      for (const c of pairs) if (c.state === 'on') { const k = (S.focus?.c === c ? 1.5 : 1) * (0.9 + 0.2 * Math.sin(w * 6)); glow(V3.copy(c.pt).setY(c.pt.y - 0.5), 9, 4.6 * k, 1.6 * k, 0.4 * k, 6); }
      for (const n in heads) { const h = heads[n]; if (h.gone) continue; for (const s of [-12.1, 12.1]) warm(V3.set(s, 4.9, 6.5).applyQuaternion(h.q).add(h.base), 5, 0.8); warm(V3.set(0, 21.6, -2).applyQuaternion(h.q).add(h.base), 6, 0.9); }
      if (ark.state === 'on' || ark.state === 'show' || st.end >= 0 && !en.hit || en.wreck) for (const s of en.wreck ? [31] : [-31, 31]) warm(V3.set(0, -16.6, s).applyQuaternion(ark.q).add(ark.p), 9, 1.2);
      if (st.phase === 'wheel' && st.end < 0) for (const b of bolts) if (b.alive) { const k = 0.8 + 0.7 * G.beat(S.t) + (spoke(b, 0) ? -0.45 : 0.3); glow(pinAt(b, V3), 7, 4.6 * k, 1.5 * k, 0.35 * k, 5); }
    },
    look(visible) {
      for (const m of all) { const o = m.userData; visible(m, !o.lost, o.size * 1.5, (m === ark.m && S.cam !== 'eye' ? 0.16 : 0.05) * o.size / 9); }
      crew.look(G.gun.glass());
    },
    shadowAt(out) {
      if (en.wreck) { out.copy(LIES.at); return 74; }
      if (S.cam === 'film') { out.copy(en.hit ? heads.n4.base : ark.p); return 150; }
      if (st.phase === 'wheel') { out.lerpVectors(ark.p, heads.n3.base, 0.5).y -= 20; return 130; }
      const t = S.focus;
      if (t?.c) { out.copy(t.pos).y -= 8; return 46; }
      out.copy(heads.n3.base);
      return 60;
    },
    sounds() {
      const near = running(gondolas) + pairs.filter((c) => c.state === 'on').length;
      return { ...place.sounds(), 'needles-wheels': [clamp(0.12 * near + (ark.state === 'on' ? 0.34 : 0), 0, 0.5), ark.state === 'on' ? 0.62 : 1, S.focus ? G.pan(S.focus.pos) * 0.6 : 0] };
    },
    dispose() {
      for (const k of ['needles-wheels', 'heart']) G.stopLoop(k, 0.3);
      for (const k of ['n1', 'n2', 'n3', 'n4']) if (place.gone.has(k)) place.broken(k, false);
      kit.clear();
      sea.clear();
      place.omen = 0;
      own.dispose();
    },
  };
}
