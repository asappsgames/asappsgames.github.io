// w1, the long watch in the ice gorge at night. The lamp stands at the edge of the road, under the hanging glacier. Walkers come along the road from both sides: this time each one carries its heart in its lantern.
// From the fifth wave on climbers hang on the wall under the lamp, from the fifteenth some walkers carry a shield. Every tenth wave the big one comes; its lantern has to be hit three times.
// The icicles over the gallery still fall on whoever walks under them, and grow again after every fifth wave. The eye on its pillar sleeps, until the lamp is out.
// Files: those of the place, gorge/walker.bin, gorge/stone.bin, watch/watch.bin; watch-lanes.js (where one can climb).
import * as THREE from 'three';
import { RAD, clamp, damp, lerp, sstep } from './core.js';
import { SMOKE } from './fx.js';
import { POWDER } from './snow.js';
import { createHanging, createShards, snowy } from './ice.js';
import { BACK, HALF, createWalkers } from './walkers.js';
import { createBridge } from './bridge.js';
import { createTower } from './tower.js';
import { LIGHTS } from './gorge.js';
import { LANES } from './watch-lanes.js';
import { createWatch, gather } from './watch.js';

const AT = 455, EDGE = -17, STOP = 15;                                 // where the lamp stands along the road and beside its middle; how close a walker has to come
const FROM = [96, 2 * AT - 700], WALK = [11.4, 7.2], CLIMB = 5.6;       // where they start on both sides (the second counts from the other end); metres a second at the beginning
const HORN = [322, 361];      // metres along the road, measured from the rifle with rays
const SPOTS = [146, 180, 213, 246, 279, 310], N = [4, 3], CLIMBERS = 5;
// the deepest hour: hardly any light but the moon behind the clouds, northern light and lamps
const v = (x, y, z) => new THREE.Vector3(x, y, z), BLUE = LIGHTS.blue, NIGHT = {
  exposure: 1.10, sat: 1.08, cool: v(0.90, 0.98, 1.14), warm: v(1.04, 1.0, 0.95),
  colours: {
    uSunCol: v(0.44, 0.60, 0.88), uAmbSky: v(0.080, 0.136, 0.262), uBounce: v(0.100, 0.118, 0.170), uAmbLow: v(0.044, 0.068, 0.112), uZenith: v(0.006, 0.016, 0.055), uMidSky: v(0.016, 0.050, 0.120), uHorizon: v(0.060, 0.120, 0.205),
    uHazeNear: v(0.010, 0.030, 0.075), uHazeFar: v(0.045, 0.085, 0.165), uGlow: v(0.07, 0.10, 0.15)
  },
};

export function createWatchGorge(G, { walker, stone, ice, eye, watch }) {
  const { S, fx, metals, core, play, R } = G, own = core.scope(), place = G.place, { roadAt, RY } = place, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = vec(), V2 = vec(), V3 = vec(), D1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), ONE = vec(1, 1, 1), Z = vec(0, 0, 1), YUP = vec(0, 1, 0);
  const shards = createShards(G, own);
  // the same walkers twice: along the road, and along the same road from its other end
  const mirrored = Object.create(place, { roadAt: { value: (s, q, y, out, dir) => { roadAt(2 * AT - s, -q, y, out, dir); dir?.negate(); return out; } }, lantern: { value: (i, p, k) => place.lantern(i + N[0], p, k) } }), G2 = Object.create(G, { place: { value: mirrored } });
  const herds = [createWalkers(G, own, walker, shards, N[0]), createWalkers(G2, own, walker, shards, N[1])];
  const idLantern = walker.js.pieces.findIndex((p) => p?.name === 'lantern'), cLantern = vec(...walker.js.pieces[idLantern].c);
  const under = (s) => { const u = ice.js.under, i = clamp(Math.round((s - u.s0) / u.step), 0, u.y.length - 1); return u.y[i]; };
  const hang = createHanging(G, own, ice.geo, shards, SPOTS.map((s, i) => ({ kind: 'icicle', model: 'icicle' + i % 3, s, q: 3.5, y: under(s) + 2.2, turn: i * 1.9, size: 0.80 + 0.10 * (i % 2) }))), bridge = createBridge(G, own, stone, shards), tower = createTower(G, own, { ice, eye });
  const gate = metals.machine(own, stone, 'gate', metals.metal(own, {}));
  { const p = roadAt(place.GATE - 1, 0, RY, vec(), D1); gate.userData.pos = p.clone(); metals.put(gate, p, Q1.setFromAxisAngle(YUP, Math.atan2(-D1.x, -D1.z)).clone()); }

  // ================================================================ those that come
  const list = [], target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  own.pack(watch);
  const steel = snowy(metals.metal(own, {}));
  steel.uniforms.uKit = metals.kitWith({ 10: ['#d2c6a4', 0, 0.38], 0: ['#a33a26', 0.1, 0.40] });   // pale with a red boss: it has to be seen against dark rock
  /** a horn of rock stands before the road, right in front of the bridge: what walks behind it cannot be hit and is not shown */
  const behind = (a) => { const s = (a.side ? 2 * AT - a.o.s : a.o.s) + (a.side ? -1 : 1) * 17.9 * a.o.size; return s > HORN[0] && s < HORN[1]; };
  const crew = herds.flatMap((h, side) => h.items.map((o, i) => {
    const shield = metals.machine(own, watch, 'shield', steel);
    Object.assign(shield.userData, { pos: vec(0, -900, 0), sand: 0.7, flash: 0.045, seed: i * 0.3 + side * 0.17 });
    const a = { kind: 'walker', side, i, o, herd: h, pos: vec(), vel: vec(), busy: false, on: false, hits: 1, shield, guarded: 0, big: false, warned: false, fall: null, had: '', v: 0, hold: 0 };
    a.eta = () => Math.max(0, (AT - STOP * (a.big ? 1.4 : 1) - o.s) / Math.max(o.want * 0.96, 1) + o.halt);
    a.heart = target({ kind: 'crook', a, r: 2.9, view: 26, worth: 90, rate: 0.95, slow: 0.95, guard: () => a.hold > 0.1 || a.guarded > 0 || behind(a) });
    a.clasp = target({ kind: 'clasp', a, r: 1.7, view: 20, worth: 60, rate: 1.3, slow: 1.0, guard: () => behind(a) });
    a.shell = target({ kind: 'armour', a, r: 8.5, hidden: true, guard: () => true });
    return a;
  }));
  // ---------------------------------------------------------------- climbers
  const { pieces, shoulder, grip, heart: H0 } = watch.js, bone = {};
  pieces.forEach((p, i) => { if (p) bone[p.name] = i; });
  const lanes = LANES.map((pts) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => vec(p[0], p[1], p[2])), false, 'centripetal'); c.arcLengthDivisions = 160; return { c, L: c.getLength(), n: pts.map((p) => vec(p[3], p[4], p[5])) }; });
  const PALE = metals.kitWith({ 2: ['#c9bfa2', 0, 0.36], 0: ['#7d8790', 0.9, 0.35] });   // pale paint: a dark machine on a dark wall would only be two eyes
  const climbers = Array.from({ length: CLIMBERS }, (_, i) => {
    const sk = metals.skeleton(own, watch, ['climber', 'climber_far'], pieces, {});
    snowy(sk.mat);
    sk.mat.uniforms.uSand.value = 0.7;
    sk.mat.uniforms.uKit = PALE;
    sk.mat.uniforms.uFlash.value = 0.035;      // a little moon on its back
    sk.mat.uniforms.uSeed.value = i * 0.21;
    const caster = own.shadowOf(sk.caster(watch.geo.climber_far)), a = { kind: 'climber', i, sk, caster, pos: vec(), vel: vec(), busy: false, on: false, warned: false, s: 0, v: 0, lane: lanes[0], ph: 0, q: new THREE.Quaternion(), foot: vec(), fall: null, size: 1.55, jerk: 0, beat: -1, t: 0, off: 0 };
    a.eta = () => (a.lane.L - a.s) / Math.max(a.v, 0.5);
    a.heart = target({ kind: 'climber', a, r: 3.6, view: 24, worth: 70, rate: 1.25, slow: 0.9 });
    return a;
  });
  const targets = [...crew.flatMap((a) => [a.heart, a.clasp, a.shell]), ...climbers.map((a) => a.heart)];
  const tIce = hang.items.map((o) => target({ kind: 'icicle', o, r: 2.7, view: 38, worth: 40, rate: 1.5, rank: 4, wait: (T) => !below(o, T) }));
  targets.push(...tIce);
  /** will somebody stand under this icicle when it comes down, if it is shot now? */
  const below = (o, T) => { const d = T + hang.fallTime(o, RY + BACK); for (const a of crew) if (a.on && a.side === 0 && !a.big && Math.abs(a.o.s + a.o.v * d - o.s) < 9) return true; return false; };

  const free = (kind) => kind === 'climber' ? climbers.some((a) => !a.busy) : crew.some((a) => !a.busy && a.side === (kind === 'east' ? 1 : 0));
  /** o: { kind: 'west' | 'east' | 'climber', v, shield, big, lane } */
  function spawn(o) {
    if (o.kind === 'climber') {
      const a = climbers.find((c) => !c.busy);
      Object.assign(a, { busy: true, on: true, warned: false, s: 0, v: CLIMB * o.v, lane: lanes[o.lane % lanes.length], ph: R(), fall: null, jerk: 0, beat: -1, t: 0, off: (R() - 0.5) * 3 });
      a.sk.reset();
      climberPose(a, 0);
      list.push(a);
      return a;
    }
    const side = o.kind === 'east' ? 1 : 0, a = crew.find((c) => !c.busy && c.side === side);
    a.o.size = o.big ? 1.9 : 1.3;
    Object.assign(a, { busy: true, on: true, warned: false, big: !!o.big, hits: o.big ? 3 : 1, guarded: o.shield ? 1 : 0, fall: null, had: 'walk', v: WALK[side] * o.v * (o.big ? 0.62 : 1), hold: 0 });
    a.herd.set(a.i, FROM[side] - (o.big ? 22 : 0), a.v);
    a.o.sk.mat.uniforms.uSand.value = 1.25;
    Object.assign(a.shield.userData, { roll: 0, heat: 1.2 });
    list.push(a);
    lanternOf(a);
    return a;
  }
  const lanternOf = (a) => { const o = a.o, b = o.sk.at(idLantern); return a.heart.pos.set(cLantern.x + b.x, cLantern.y + b.y, cLantern.z + b.z).applyMatrix4(o.sk.root); };
  const drop = (a) => { a.on = false; const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); };
  function kill(a, dir, t = null) {
    if (!a.on) return;
    drop(a);
    if (a.kind === 'climber') {
      // it falls backwards; or holds on with one arm first; or slides down the wall on its belly; or its boiler throws it far out
      const D = G.deaths, way = D.way('climber', { heart: ['falls', 'leaps'], side: ['arm'], top: ['leaps'], low: ['slides'] }, t);
      a.how = way; a.sway = D.side(t);
      if (way === 'arm') D.after(1.5, () => { if (a.fall) { D.pop(a.pos, V1.set(0, 4, 8), 0.9); play('cable', { volume: 0.4, rate: 1.5, pan: G.pan(a.pos) }); } });
      if (way === 'leaps') D.jet(() => a.fall && a.fall.t < 1 ? a.pos : null, V1.copy(a.n).multiplyScalar(-1).setY(-0.5).clone(), { sec: 1, k: 1.5 });
      a.fall = { v: V1.copy(a.n).multiplyScalar(7 + R() * 4).add(V2.set((R() - 0.5) * 4, 5, 0)).clone(), w: vec(1.2 + R(), (R() - 0.5) * 2, (R() - 0.5) * 2), t: 0, puff: 0 };
      fx.burst(a.pos, V1.set(0, 7, 5), { n: 80, speed: 36, size: 0.12, fire: 9, scale: 1.6, dark: 4 });
      fx.debris([1, 2, 5], 12, a.pos, V1.set(0, 8, 8), 18, 0.9, 9);
      fx.flash(a.pos.x, a.pos.y, a.pos.z + 6, 80, [10, 4.4, 1.4]);
      play('burst', { volume: 0.7, rate: 1.25, delay: G.later(a.pos) * 0.5, pan: G.pan(a.pos) });
      return;
    }
    if (a.o.state === 'walk') a.herd.kill(a.o, a.big ? 'crushed' : 'pierced');
    if (a.guarded || a.shield.userData.pos.y > 0) loose(a);
  }
  /** the shield lets go */
  function loose(a) { a.guarded = 0; if (!a.drop) a.drop = { v: V1.set(-a.o.dir.z, 0, a.o.dir.x).multiplyScalar(a.side ? -6 : 6).add(V2.set(0, 5, 0)).addScaledVector(a.o.dir, a.o.v * 0.6).clone(), w: 1.4 + R() }; }
  // a bullet
  function hit(t, dir) {
    if (t.o) { hang.cut(t.o, dir); return null; }
    const a = t.a;
    if (t.kind === 'clasp') {
      loose(a);
      const p = t.pos;
      fx.burst(p, V1.set(0, 4, 6), { n: 60, speed: 26, size: 0.10, fire: 4, scale: 0.8, dark: 0 });
      play('clang', { volume: 0.9, rate: 0.7, delay: G.later(p) * 0.5, pan: G.pan(p) });
      a.herd.halt(a.o); a.o.halt = 1.1;
      G.hintDone('clasp');
      return null;
    }
    if (a.big && --a.hits > 0) {
      // the big one only ducks, and then it is in a hurry
      a.o.want = a.v = a.v * 1.18;
      a.herd.halt(a.o); a.o.halt = 1.7; a.hold = 1.9;
      const p = t.pos;
      fx.burst(p, V1.set(0, 6, 4), { n: 110, speed: 42, size: 0.15, fire: 12, scale: 1.8, dark: 4 });
      fx.flash(p.x, p.y, p.z, 110, [11, 5, 1.7]);
      fx.shock(p, 0.012);
      play('burst', { volume: 0.9, rate: 0.85, delay: G.later(p) * 0.5, pan: G.pan(p) });
      play('horn', { volume: 0.6, rate: 0.5 });
      return null;
    }
    if (a.big) { fx.shock(t.pos, 0.03); G.bonus('extra', 2); G.hintDone('triple'); }
    kill(a, dir, t);
    G.hintDone(a.kind === 'climber' ? 'climb' : 'crook');
    if (a.kind === 'climber') knock(a);
    return a;
  }
  /** a falling climber takes along whoever hangs below it on the same lane */
  function knock(a) { let n = 0; for (const b of [...list]) if (b.kind === 'climber' && b.lane === a.lane && b.s < a.s) { kill(b); S.hits++; n++; } if (n) G.bonus('chain', n); }
  function blocked(t, dir, p) {
    const a = t.a;
    fx.flash(p.x, p.y, p.z + 4, 40, [6, 4, 2]);
    if (!a) return;
    if (t.kind === 'armour' && a.o.state === 'walk') { a.herd.halt(a.o); a.o.halt = 0.7; }
    if (a.guarded) G.hint('clasp'); else if (t.kind === 'armour') G.hint('crook');
  }
  /** something fell on the road at s metres */
  function crush(s, half, how) {
    let n = 0;
    for (const a of [...list]) if (a.kind === 'walker' && Math.abs((a.side ? 2 * AT - a.o.s : a.o.s) - s) < half + HALF * 0.55) { if (a.big) { a.herd.halt(a.o); continue; } drop(a); a.herd.kill(a.o, how); if (a.shield.userData.pos.y > 0) loose(a); S.hits++; n++; }
    if (n > 1) G.bonus('chain', n - 1);
    if (n) G.hintDone('icicle');
    return n;
  }

  // ================================================================ one step
  const SIDE = vec();
  function step(w, pace, strike) {
    herds.forEach((h) => {
      for (const o of h.items) if (o.state === 'walk') o.want = crew.find((a) => a.o === o).v * pace;
      h.step(w, 44);
    });
    for (const a of crew) {
      const o = a.o, sh = a.shield.userData;
      a.hold = Math.max(0, a.hold - w);
      // from the other side the open edge is on its left: turn the fall round
      if (a.side && o.state === 'fall' && a.had !== 'fall' && o.body) { SIDE.set(-o.dir.z, 0, o.dir.x); const k = o.body.v.dot(SIDE); o.body.v.addScaledVector(SIDE, -2 * k); const r = o.body.w.dot(o.dir); o.body.w.addScaledVector(o.dir, -2 * r); }
      a.had = o.state;
      o.sk.mat.uniforms.uFlash.value = Math.max(o.sk.mat.uniforms.uFlash.value, 0.05);      // moon on its shell, so that one sees the whole machine and not only its lamps
      // one that lies on a ledge does not lie there for ever: its boiler goes up
      if (a.busy && o.state === 'fall' && o.t > 8.5) { V1.copy(o.pos).setY(o.pos.y + 9); fx.burst(V1, V2.set(0, 10, 0), { n: 70, speed: 40, size: 0.14, fire: 12, scale: 2.6, dark: 6 }); fx.debris([1, 2, 0, 5], 18, V1, V2, 22, 1.4, 8); fx.flash(V1.x, V1.y, V1.z, 90, [9, 4, 1.3]); G.thud('burst', V1, 0.5, 0.75); o.state = 'gone'; }
      if (a.busy && o.state === 'gone') a.busy = false;
      a.pos.copy(o.pos).setY(o.pos.y + 14 * o.size);
      a.vel.copy(o.vel);
      if (a.on && o.state === 'walk' && o.s > AT - STOP * (a.big ? 1.4 : 1)) { drop(a); reach(a); strike(a); }
      // the shield hangs in front of the lantern, on the side of the rifle
      if (a.guarded && o.state === 'walk') {
        lanternOf(a);
        SIDE.set(-o.dir.z, 0, o.dir.x).multiplyScalar(a.side ? -1 : 1);
        Q2.setFromUnitVectors(Z, SIDE).multiply(Q1.setFromAxisAngle(Z, Math.sin(o.s * 0.55) * 0.05));
        sh.pos.copy(a.heart.pos).addScaledVector(SIDE, 4.6).setY(a.heart.pos.y + 0.6);
        metals.put(a.shield, sh.pos, Q2, 1.15);
        a.clasp.pos.set(0, 6.4, 0.9).applyMatrix4(a.shield.matrix);
      } else if (a.drop) {
        a.drop.v.y -= 9.81 * w; sh.pos.addScaledVector(a.drop.v, w);
        a.shield.quaternion.setFromRotationMatrix(M1.extractRotation(a.shield.matrix)); a.shield.quaternion.multiply(Q1.setFromAxisAngle(V1.set(1, 0.3, 0.2).normalize(), a.drop.w * w));
        metals.put(a.shield, sh.pos, Q2.copy(a.shield.quaternion), 1.15);
        sh.heat = 0.1;
        const g = place.ground(sh.pos.x, sh.pos.z);
        if (sh.pos.y < g + 1) { if (a.drop.v.y < -9) { fx.dust(sh.pos.x, g, sh.pos.z, 7, 1.6, 1.2, POWDER); G.thud('clang', sh.pos, 0.35, 0.5); } a.drop.v.y *= -0.25; a.drop.v.x *= 0.8; a.drop.v.z *= 0.8; sh.pos.y = g + 1; a.drop.w *= 0.5; if (Math.abs(a.drop.v.y) < 2) { a.drop = null; sh.pos.y = -900; } }
      } else sh.pos.y = -900;
    }
    for (const a of climbers) climberStep(a, w, pace, strike);
    hang.step(w, () => RY + BACK, (o) => crush(o.s, 7.5, 'pierced') > 0);
    growStep(w);
    shards.step(w);
    tower.step(w);
  }
  /** it has come to the lamp: it throws itself against it */
  function reach(a) { if (a.o.state === 'walk') a.herd.kill(a.o, 'pierced', 1.2); if (a.shield.userData.pos.y > 0) loose(a); }
  const LIFT = 5.2;   // metres it pulls itself up with every grip
  function climberPose(a, w) {
    const L = a.lane, u = clamp(a.s / L.L, 0, 1), k = u * (L.n.length - 1), i = Math.min(k | 0, L.n.length - 2);
    L.c.getPointAt(u, a.foot);
    L.c.getPointAt(Math.min(1, u + 0.03), V2).sub(L.c.getPointAt(Math.max(0, u - 0.03), V1)).normalize();   // the way up
    a.n = (a.n || vec()).copy(L.n[i]).lerp(L.n[i + 1], k - i).normalize();
    V3.crossVectors(V2, a.n).normalize();                                                                  // to its right
    V2.crossVectors(a.n, V3).normalize();
    M1.makeBasis(V3, V2, a.n);
    Q1.setFromRotationMatrix(M1);
    if (w > 0) a.q.slerp(Q1, 1 - Math.exp(-5 * w)); else a.q.copy(Q1);
    a.foot.addScaledVector(V3, a.off).addScaledVector(a.n, 0.8);
    // hand over hand: one arm holds while the other reaches up
    const x = a.s / LIFT + a.ph, f = x - Math.floor(x), odd = Math.floor(x) & 1, roll = (odd ? 1 : -1) * 0.13 * Math.sin(Math.PI * f), sway = roll;
    a.sk.root.compose(a.foot, Q2.copy(a.q).multiply(Q1.setFromAxisAngle(Z, sway)), V1.setScalar(a.size));
    for (const [name, x0, mine] of [['armL', -1, odd === 0], ['armR', 1, odd === 1]]) {
      const c = pieces[bone[name]].c, up = mine ? sstep(0.05, 0.8, f) : 1 - f, slide = lerp(-LIFT * 0.52, LIFT * 0.42, up), lift = mine ? Math.sin(Math.PI * clamp(f / 0.8, 0, 1)) : 0;
      // the arm turns in its shoulder and slides a little, as if it grew longer
      Q1.setFromAxisAngle(Z, x0 * (0.10 + 0.22 * lift) - sway).multiply(Q2.setFromAxisAngle(V1.set(1, 0, 0), 0.35 * lift));
      V3.set(c[0] - shoulder[0] * x0, c[1] - shoulder[1], c[2] - shoulder[2]).applyQuaternion(Q1).add(V2.set(shoulder[0] * x0, shoulder[1] + slide * 0.55, shoulder[2])).sub(V1.set(...c));
      a.sk.bone(bone[name], V3, Q1);
    }
    for (const [name, mine] of [['legL', odd === 1], ['legR', odd === 0]]) a.sk.bone(bone[name], V3.set(0, mine ? 1.5 * sstep(0.1, 0.8, f) - 0.5 : 1.0 - 1.5 * f, 0), Q1.identity());
    if (Math.floor(x) !== a.beat) {
      // the hooks bite: chips of ice, a clank
      if (a.beat >= 0 && w > 0) { V1.set((odd ? -1 : 1) * 4, grip + 3, 0).applyMatrix4(a.sk.root); for (let j = 0; j < 7; j++) fx.spark(V1.x, V1.y, V1.z, (R() - 0.5) * 12, R() * 5, 3 + R() * 9, 0.4 + R() * 0.5, 0.08, R() < 0.6 ? 2 : 0); if (R() < 0.6) fx.blow(V1.x, V1.y, V1.z, 0, -3, 3, 1.2, 3, 1.6, POWDER, { heat: -0.7, alpha: 0.6, fall: 3 }); G.thud('watch-hook', V1, 0.20, 0.9 + R() * 0.2); }
      a.beat = Math.floor(x);
    }
  }
  const WAS = vec();
  function climberStep(a, w, pace, strike) {
    if (!a.busy) return;
    a.t += w;
    if (a.fall) {
      const b = a.fall, o = a.sk.root;
      b.t += w;
      if (a.how === 'arm' && b.t < 1.5) { b.ang = (b.ang || 0); b.angV = (b.angV || 0) + (-(b.ang - 0.9 * a.sway) * 9 - (b.angV || 0) * 0.7) * w; const d = b.angV * w; b.ang += d; a.q.premultiply(Q1.setFromAxisAngle(a.n, d)); b.v.set(0, 0, 0); a.pos.copy(a.foot); a.sk.root.compose(a.foot, a.q, V1.setScalar(a.size)); return; }
      if (a.how === 'arm' && !b.off) { b.off = true; b.v.copy(a.n).multiplyScalar(6).add(V2.set(0, 2, 0)); }
      if (a.how === 'leaps' && !b.off) { b.off = true; b.v.copy(a.n).multiplyScalar(24).add(V2.set(0, 13, 0)); b.w.x += 3; }
      if (a.how === 'slides' && b.t < 1.8) { b.v.y = Math.max(b.v.y, -30); b.v.addScaledVector(a.n, -b.v.dot(a.n)); b.w.set(0.001, 0, 0); for (let i = 0; i < 3; i++) fx.spark(a.foot.x + (R() - 0.5) * 8, a.foot.y + 8, a.foot.z, (R() - 0.5) * 12 + a.n.x * 8, 4 + R() * 8, (R() - 0.5) * 12 + a.n.z * 8, 0.6, 0.09); }
      else if (a.how === 'slides' && !b.off) { b.off = true; b.v.addScaledVector(a.n, 9); b.w.set(1.4, 0.3, 0.6); }
      b.v.y -= 9.81 * w; a.foot.addScaledVector(b.v, w); a.pos.copy(a.foot);
      const l = b.w.length(); a.q.premultiply(Q1.setFromAxisAngle(V1.copy(b.w).divideScalar(l), l * w));
      const g = place.ground(a.foot.x, a.foot.z);
      if (a.foot.y < g + 3 && b.v.y < 0) { b.hits = (b.hits || 0) + 1; if (b.hits < 5) { fx.dust(a.foot.x, g + 1, a.foot.z, 6, 1.8, 1.4, POWDER); G.thud('crash', a.foot, 0.28, 1.3 + R() * 0.3); } b.v.y = Math.abs(b.v.y) * 0.22; b.v.z += 5 + R() * 5; b.v.x += (R() - 0.5) * 6; a.foot.y = g + 3; b.w.multiplyScalar(0.8).x += 1; }
      if ((b.puff -= w) < 0) { b.puff = 0.09; fx.blow(a.foot.x, a.foot.y, a.foot.z, b.v.x * 0.3, b.v.y * 0.3 + 2, b.v.z * 0.3, 1.9, 4.2, 2.6, SMOKE, { heat: 0.9, rise: 4, alpha: 0.9 }); fx.spark(a.foot.x, a.foot.y, a.foot.z, b.v.x * 0.5 + (R() - 0.5) * 14, b.v.y * 0.5 + R() * 9, b.v.z * 0.5 + (R() - 0.5) * 14, 0.8, 0.10); }
      o.compose(a.foot, a.q, V1.setScalar(a.size));
      if (a.foot.y < 5 || b.t > 9) {
        if (a.foot.y < 30) { V1.set(a.foot.x, 3, a.foot.z); fx.burst(V1, V2.set(0, 9, 0), { n: 30, speed: 26, fire: 4, scale: 2, dark: 2 }); shards.burst(V1, V2.set(0, 12, 0), 8, 14, 1.7, 7); G.thud('gorge-shatter', V1, 0.4, 1.1); }
        a.busy = false; a.fall = null;
      }
      a.sk.mat.uniforms.uHeat.value = 0.2;
      return;
    }
    // it pulls, and rests: quick in the middle of every grip
    const x = a.s / LIFT + a.ph, f = x - Math.floor(x);
    a.s += a.v * pace * (0.45 + 1.1 * Math.sin(Math.PI * clamp(f, 0, 1))) * w / 1.15;
    WAS.copy(a.pos);
    climberPose(a, w);
    a.pos.set(H0[0], H0[1], H0[2]).applyMatrix4(a.sk.root);
    if (w > 0 && a.t > 0.1) a.vel.lerp(WAS.subVectors(a.pos, WAS).divideScalar(w), 0.25); else a.vel.copy(a.n).multiplyScalar(0);
    a.sk.mat.uniforms.uHeat.value = 1.15 + 0.3 * Math.sin(S.w * 6 + a.i * 2);
    if (a.on && a.s >= a.lane.L - 1) { drop(a); strike(a); a.on = true; kill(a); }
  }
  // icicles grow again
  const grow = { k: 1, full: SPOTS.map((_, i) => 0.80 + 0.10 * (i % 2)) };
  function regrow() { hang.reset(() => false); grow.k = 0; growStep(0); }
  function growStep(w) { if (grow.k >= 1) return; grow.k = Math.min(1, grow.k + w / 7); hang.items.forEach((o, i) => { if (o.state !== 'on') return; const k = grow.k, q = grow.full[i] * lerp(0.04, 1, k * (2 - k)); o.mesh.matrix.makeRotationY(o.yaw).scale(V1.setScalar(q)).setPosition(o.at); o.mesh.matrixWorld.copy(o.mesh.matrix); o.size = q; }); }

  // ================================================================ which wave brings what
  const quick = (n) => 0.86 + 0.14 * sstep(1, 7, n) + 0.060 * Math.min(n - 1, 12) + 0.045 * clamp(n - 13, 0, 24);
  function waves(n, r) {
    const out = [], v = quick(n), put = (kind, at, o = {}) => out.push({ kind, at, v: v * (0.94 + 0.12 * r()), lane: Math.floor(r() * 4), ...o });
    if (n === 1) { put('west', 0.2); return out; }
    if (n === 2) { put('west', 0.2); put('west', 7); return out; }
    if (n === 3) { put('west', 0.2); put('east', 5); put('west', 9); return out; }
    if (n === 4) { put('west', 0.2); put('east', 4); put('west', 7); put('west', 11); return out; }
    if (n === 5) { put('climber', 0.2, { lane: 1 }); put('climber', 5, { lane: 2 }); put('west', 9); put('climber', 13, { lane: 0 }); return out; }
    const boss = n % 10 === 0, many = Math.round(2.4 + n * 0.50 + 0.55 * Math.max(0, n - 10) + 0.6 * Math.max(0, n - 16)), gap = Math.max(1.0, 4.9 - n * 0.22), shields = n >= 15 ? Math.round((n - 11) / 4) : 0, climb = 0.30 + 0.14 * r();
    let at = 0.2, up = Math.floor(r() * 4), s = 0;
    if (boss) { put('west', 0.2, { big: true, v: v * 0.96 }); at = 6; }
    if (n === 15) { put('west', 0.2, { shield: true }); put('east', 7, { shield: true }); at = 13; s = 2; }
    for (let i = out.length; i < many; i++) {
      if (r() < climb) { put('climber', at, { lane: r() < 0.45 ? up : up = Math.floor(r() * 4) }); at += gap * (0.6 + 0.6 * r()); continue; }
      put(r() < 0.36 ? 'east' : 'west', at, { shield: s < shields && r() < 0.6 && ++s > 0 }); at += gap * (0.8 + 0.6 * r());
    }
    return out;
  }
  const hint = (n) => ({ 1: 'crook', 3: 'icicle', 5: 'climb', 10: 'triple', 15: 'clasp' })[n];

  const lampAt = roadAt(AT, EDGE, RY - 0.5, vec()), W = {
    id: 'w1', own, light: 'blue', help: 1.12, lamp: { at: lampAt, size: 1.5, dress: snowy, sand: 1.0 }, gifts: [vec(-46, 474, -420), vec(38, 478, -412)], giftSize: 1.6,
    cams: { from: vec(-0.10, 0, 0.995).normalize(), far: 175, up: 12, high: 6, turn: -0.30 }, list, targets, waves, hint, free, spawn, hit, blocked, kill, step,
    ready: (t) => t.o ? below(t.o, 0.4) : true,
    aim(play_) {
      for (const a of crew) {
        const o = a.o, there = play_ && a.on && o.state === 'walk' && a.o.s > FROM[a.side] + 3;
        a.heart.on = there; a.clasp.on = there && a.guarded > 0; a.shell.on = there;
        a.heart.hidden = a.guarded > 0 || behind(a); a.clasp.hidden = behind(a);
        if (!there) continue;
        lanternOf(a); a.heart.vel.copy(o.vel); a.clasp.vel.copy(o.vel); a.shell.vel.copy(o.vel); a.shell.pos.copy(o.pos).setY(o.pos.y + 14 * o.size);
        a.heart.r = a.big ? 3.7 : 2.9;
        a.heart.rank = a.clasp.rank = 0.5 + Math.min(a.eta(), 60) * 0.05;
      }
      for (const a of climbers) { const t = a.heart; t.on = play_ && a.on && !a.fall && a.t > 0.5; t.pos.copy(a.pos); t.vel.copy(a.vel); t.rank = 0.5 + Math.min(a.eta(), 60) * 0.05; }
      for (const t of tIce) { t.on = play_ && t.o.state === 'on' && grow.k >= 1; t.pos.copy(t.o.at); t.pos.y -= 4.5; t.good = t.on && below(t.o, G.gun.airTime(t.dist || 800)); t.ring = t.good ? 1 : 0.22; t.rank = t.good ? 3.4 : 9; t.hidden = !t.good; }
    },
    // ---------------------------------------------------------------- evening, night, morning
    sky(night, dawn, st) {
      const dusk = 0.42 * (1 - sstep(0.02, 0.24, night)), early = 0.16 * sstep(0.80, 1, night), deep = sstep(0.10, 0.45, night) * (1 - 0.55 * sstep(0.80, 1, night)) * (1 - sstep(0, 0.35, dawn)), k = Math.max(dusk, early, sstep(0, 1, dawn));
      place.rise(k);
      if (deep > 0.001) { for (const c in NIGHT.colours) core.U[c].value.lerp(NIGHT.colours[c], deep); const F = G.FX; F.uExp.value = lerp(F.uExp.value, NIGHT.exposure, deep); F.uCool.value.lerp(NIGHT.cool, deep); F.uSat.value = lerp(F.uSat.value, NIGHT.sat, deep); place.L.uTwi.value.multiplyScalar(1 - 0.75 * deep); }
      gather(G, 1.35 - 1.1 * sstep(0, 1, dawn) - 0.8 * dusk);
      if (G.gun.glass()) { core.U.uAmbLow.value.multiplyScalar(1 + 1.1 * deep); core.U.uBounce.value.multiplyScalar(1 + 0.9 * deep); G.FX.uSat.value = lerp(G.FX.uSat.value, 0.90, deep); }      // bare rock swallows light: without this it would be a black hole in the glass
      // the light of the lamp in the ice behind it, on the snow around it
      const w = st.warm ?? 1;
      place.L.uInner.value.set(lampAt.x + 6, RY + 52, lampAt.z - 40, 88);
      place.L.uInnerC.value.set(1.70, 0.42, 0.07).multiplyScalar(w * (1 - 0.75 * k));
      place.lantern(7, V1.set(lampAt.x - 4, RY + 30, lampAt.z + 6), w * 5.2);
    },
    lamps(glow, st) {
      herds.forEach((h) => h.lamps(glow));
      place.lantern(7, V1.set(lampAt.x - 4, RY + 30, lampAt.z + 6), (st.warm ?? 1) * 5.2);
      bridge.lamps(glow);
      tower.aim();
      for (const a of crew) if (a.guarded && a.on) glow(a.clasp.pos, 3.6, 3.0, 0.9, 0.16, 2);
      for (const a of climbers) if (a.busy && !a.fall) { const b = 0.8 + 0.2 * Math.sin(S.w * 7 + a.i); glow(a.pos, 6.6, 3.1 * b, 0.95 * b, 0.15, 4); }
      for (const t of tIce) if (t.good) glow(t.pos, 3.4, 0.5, 1.3, 1.6, 3);
      const p = roadAt(place.GATE - 2, 0, RY + 12, V1); glow(p, 11, 1.5, 0.55, 0.12, 12);
    },
    look(visible) {
      herds.forEach((h) => h.look());
      hang.look(); bridge.look(); tower.look();
      place.front.see(core.seen(V1.set(130, 520, -610), 165, G.gun.glass()));
      visible(gate, true, 34, 0.2);
      for (const a of crew) visible(a.shield, a.shield.userData.pos.y > -800, 10, 0.03);
      const px = core.U.uPix.value * core.view.DPR / core.tier.near, glass = G.gun.glass();
      for (const a of climbers) { const see = a.busy && core.seen(a.foot, 18, glass), near = see && a.foot.distanceTo(G.cam.position) * px < 0.09; a.sk.meshes[0].visible = near; a.sk.meshes[1].visible = see && !near; a.caster.visible = a.busy; }
    },
    sounds() { const n = herds[0].alive() + herds[1].alive(), d = Math.min(herds[0].near(), herds[1].near()); return { ...place.sounds(), 'gorge-march': [S.cam === 'film' || S.cam === 'quiet' ? 0 : n ? clamp(620 / d, 0, 1) * 0.30 * Math.min(1, 0.4 + n * 0.14) * (S.sc > 0.5 ? 1.15 : 0.8) : 0, 1, 0.1] }; },
    shadowAt(out, st) { const t = S.focus; if (t?.on && S.sc > 0.5) { out.copy(t.pos).setY(Math.max(t.pos.y, RY - 60) + 8); return t.kind === 'climber' ? 34 : 52; } if (S.cam !== 'eye') { out.copy(lampAt).setY(RY + 24); return 88; } roadAt(330, 0, RY + 10, out); return 190; },
    frame(st) {
      const t = S.focus, tall = core.view.tall, y = G.gun.yawOf(lampAt);
      if (t?.on && t.kind !== 'icicle') return { y: lerp(t.ay, y, tall ? 0.34 : 0.62) + (tall ? 0 : 1.5 * RAD), p: tall ? lerp(t.ap, -4.5 * RAD, 0.55) - 2 * RAD : -3.4 * RAD };
      return { y: y - (tall ? 5 : 3) * RAD, p: (tall ? -5.5 : -3.2) * RAD };
    },
    attract(dt) {
      const w = att; w.t -= dt;
      if (!w.on) { w.on = true; for (const a of crew) { a.busy = a.on = false; a.herd.set(a.i, 0, 0, 'gone'); } list.length = 0; for (const [i, s] of [[0, 330], [1, 262], [2, 190]]) { const a = crew[i]; a.busy = true; a.v = 3.4; a.o.size = 1.3; a.herd.set(a.i, s, 3.4); } }
      for (const a of crew) if (a.busy && a.o.state === 'walk' && a.o.s > AT - 46) { a.herd.set(a.i, 60, 3.4); }
    },
    /** the lamp is out. For a moment there is only starlight; then something wakes up on its pillar and looks for you */
    dark(t, dt, look) {
      tower.st.power = damp(tower.st.power, t > 1.0 ? 0.85 - 0.6 * M.st.dawn : 0, 1.6, dt);
      if (t > 1.0 && !dk.woke) { dk.woke = true; play('gorge-wake', { volume: 0.7 }); }
      tower.st.head = 2.3 - sstep(1.2, 5.5, t) * 0.92 - 0.75 * sstep(10, 22, t) + 0.10 * Math.sin(t * 0.5);      // first it finds the dark lamp, then it goes on looking
      tower.st.flare = 1.2;
      // back over the gorge, until the dark lamp and the pillar are in one picture (on a phone the look goes over to the pillar)
      const e = sstep(0.4, 6.5, t), tall = core.view.tall; G.cam.position.lerp(V1.set(tall ? -70 : -20, 470, tall ? -190 : -120), e); look.lerp(V2.set(tall ? -272 : -150, tall ? 432 : 420, -640), e); G.cam.fov = lerp(G.cam.fov, tall ? 56 : 44, e);
    },
    reset() {
      list.length = 0; att.on = false; dk.woke = false;
      for (const a of crew) { a.busy = a.on = false; a.guarded = 0; a.drop = null; a.herd.set(a.i, 0, 0, 'gone'); a.shield.userData.pos.y = -900; }
      for (const a of climbers) { a.busy = a.on = false; a.fall = null; }
      hang.reset(() => false); grow.k = 1;
      bridge.reset(false); shards.clear(); tower.reset();
      place.front.reset(); place.front.show(true); place.front.loosen(false);
      for (let i = 0; i < 14; i++) place.snow.curtain(i, V1.set(0, -500, 0), 1, 1, 0);
      place.dry = false;
    },
    dispose() { place.L.uInnerC.value.set(0, 0, 0); G.stopLoop('gorge-march', 0.2); place.noLanterns(); tower.dispose(); },
  }, att = { on: false, t: 0 }, dk = { woke: false };
  const M = createWatch(G, watch, W);
  // after every fifth wave the frost has done its work
  W.waves = (n, r) => { if (n > 1 && n % 5 === 1) regrow(); return waves(n, r); };
  return Object.assign(M, { crew, climbers, herds, hang, tower });
}
