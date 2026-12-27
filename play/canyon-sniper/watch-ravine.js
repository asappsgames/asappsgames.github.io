// w3, the long watch in the jungle, from dusk to the morning. The lamp stands on the head of the sleeping hill, and small flying machines want its light. They come in bands like comets, and every band follows one white light: hit that, and all of it goes out.
// From the fifth wave on one long serpent winds down to the lamp, with three bright knots: a cut takes away everything behind it. From the fifteenth wave some bands carry a second light that is false; it blinks.
// Every tenth wave the swarm stands up as a giant bird. Its heart shows only while its wings are high, and it has to be hit twice.
// Files: those of the place, ravine/nest.bin, watch/watch.bin. The swarm itself is swarm.js, as in mission c8.
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { BAND, BIRD, DEAD, FALL, FLOAT, LURE, createSwarm } from './swarm.js';
import { LIGHTS } from './ravine.js';
import { createWatch, gather, mixLight } from './watch.js';

const FLY = 25, WIND = 27, COME = 30, SWIRL = 1.7;    // metres a second of a band and of the serpent at the beginning; seconds the bird needs; seconds a band circles around the lamp before it goes out
const KNOTS = [0.5, 2.6, 4.9];                       // how many seconds behind its head each knot of the serpent flies
const v = (x, y, z) => new THREE.Vector3(x, y, z);
// the deepest hour: the moon stands where the sun will come up, high on the left, and draws the edges of trees and rock
const NIGHT = {
  exposure: 1.14, sat: 0.76, cool: v(0.86, 0.97, 1.15), warm: v(0.98, 1.0, 1.0),
  colours: {
    uSunCol: v(0.92, 1.22, 1.72), uAmbSky: v(0.092, 0.152, 0.262), uBounce: v(0.15, 0.19, 0.24), uAmbLow: v(0.024, 0.048, 0.076), uZenith: v(0.012, 0.030, 0.082), uMidSky: v(0.036, 0.084, 0.170), uHorizon: v(0.140, 0.225, 0.310),
    uHazeNear: v(0.030, 0.080, 0.118), uHazeFar: v(0.120, 0.195, 0.270), uGlow: v(0.10, 0.14, 0.19),
  },
};

export function createWatchRavine(G, { nest: pack, watch }) {
  const { S, fx, core, metals, play, R, cam } = G, own = core.scope(), place = G.place, { hill, road, waters, jungle } = place, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const V1 = vec(), V2 = vec(), V3 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler();
  own.pack(pack);
  const plain = metals.metal(own, {}), beeMat = metals.metal(own, {});
  plain.uniforms.uKit = beeMat.uniforms.uKit = metals.kitWith({ 2: ['#3b2a1a', 0.35, 0.40], 10: ['#1c1512', 0, 0.6], 11: ['#e8dfc6', 0, 0.35], 9: ['#8a5a30', 0.9, 0.42] });
  const swarm = createSwarm(G, own, pack, { mat: beeMat, waters }), HEAD = hill.world(vec(0, 223.5, -240), vec()), SIZE = 1.25, LIGHT = vec(0, 32 * SIZE, 0).add(HEAD);
  const list = [], target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const drop = (a) => { a.on = false; const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); };
  // where they come from, and how they wind down to the lamp
  const LANES = [
    [[-520, 330, -760], [-380, 372, -640], [-240, 330, -560], [-120, 300, -640], [-40, 300, -760]], [[300, 470, -560], [190, 430, -470], [60, 390, -520], [-10, 330, -640], [-30, 290, -760]],
    [[-90, 470, -1180], [40, 440, -1020], [140, 390, -880], [60, 340, -720], [-30, 300, -720]], [[120, 520, -420], [0, 470, -390], [-120, 410, -460], [-190, 340, -620], [-170, 290, -760]],
    [[-470, 450, -980], [-330, 420, -860], [-260, 360, -700], [-180, 320, -620], [-60, 290, -700]],
  ].map((pts) => { const c = new THREE.CatmullRomCurve3([...pts, LIGHT.toArray()].map((p) => vec(...p)), false, 'centripetal'); c.arcLengthDivisions = 200; return { c, L: c.getLength() }; });
  const at = (l, s, out) => { if (s <= l.L) return l.c.getPointAt(clamp(s / l.L, 0, 1), out); const a = (s - l.L) / 17; return out.set(LIGHT.x + Math.cos(a) * 17 - 17, LIGHT.y + Math.sin(a * 0.7) * 5, LIGHT.z + Math.sin(a) * 17); };   // at the lamp it circles
  const PAST = 256, trail = () => ({ past: Array.from({ length: PAST }, () => vec()), head: 0, acc: 0 }), note = (o, p, w) => { for (o.acc += w; o.acc >= 1 / 30; o.acc -= 1 / 30) { o.head = (o.head + 1) % PAST; o.past[o.head].copy(p); } };
  const behind = (o, ago, out) => { const q = clamp(ago * 30, 0, PAST - 3), a = q | 0, f = q - a; return out.copy(o.past[(o.head - a + 2 * PAST) % PAST]).lerp(o.past[(o.head - a - 1 + 2 * PAST) % PAST], f); };

  // ================================================================ bands
  const SLOTS = [0, 1, 2, 3, 5, 6, 7, 8];
  while (swarm.lead.length < 9) swarm.lead.push({ at: null });
  const bands = SLOTS.map((slot, i) => {
    const m = metals.machine(own, pack, 'leader', plain), f = metals.machine(own, pack, 'leader', plain), a = { kind: 'band', i, slot, m, f, on: false, busy: false, s: 0, v: 0, lane: LANES[0], pos: m.userData.pos = vec(0, -900, 0), vel: vec(), q: new THREE.Quaternion(), fq: new THREE.Quaternion(), trail: trail(), ph: i * 1.7, swirl: 0, warned: false, two: false, fpos: f.userData.pos = vec(0, -900, 0), fon: false, blink: 1, weave: 1 };
    Object.assign(m.userData, { sand: 0.05, heat: 1.2, seed: i * 0.13 }); Object.assign(f.userData, { sand: 0.05, heat: 1.2, seed: i * 0.11 });
    swarm.lead[slot].at = (ago, out) => behind(a.trail, ago, out);
    a.where = (T, out) => { const s = a.s + a.v * T * a.pace; at(a.lane, s, out); const k = sstep(a.lane.L, a.lane.L - 160, s); out.y += Math.sin(s * 0.032 + a.ph) * 8 * k; out.x += Math.sin(s * 0.021 + a.ph * 2) * 7 * k; return out; };
    a.eta = () => Math.max(0, (a.lane.L - a.s) / Math.max(a.v * a.pace, 1)) + SWIRL - a.swirl;
    a.pace = 1;
    a.heart = target({ kind: 'leader', a, r: 4.3, view: 22, rate: 1.3, slow: 0.9, worth: 90, follow: (T, out) => a.where(T, out) });
    a.lie = target({ kind: 'decoy', a, r: 4.0, view: 22, rate: 1.5, worth: 10, hidden: true, follow: (T, out) => behind(a.trail, Math.max(0, 1.05 - T), out).add(V3.set(9, 6, 0)) });
    return a;
  });
  // ================================================================ the serpent
  const snake = { kind: 'serpent', on: false, busy: false, s: 0, v: 0, lane: LANES[0], pos: vec(), trail: trail(), knots: [], swirl: 0, warned: false, pace: 1, balls: KNOTS.map((_, k) => { const m = metals.machine(own, pack, 'leader', plain); Object.assign(m.userData, { pos: vec(0, -900, 0), q: new THREE.Quaternion(), sand: 0.05, heat: 1.3, seed: k * 0.3 }); return m; }) };
  swarm.lead[swarm.SNAKE].at = (ago, out) => behind(snake.trail, ago, out);
  snake.eta = () => Math.max(0, (snake.lane.L - snake.s) / Math.max(snake.v * snake.pace, 1)) + SWIRL - snake.swirl;
  snake.targets = KNOTS.map((l, k) => target({ kind: 'knot', a: snake, k, r: 4.4, view: 24, rate: 1.2, slow: 0.9, worth: 70, follow: (T, out) => behind(snake.trail, Math.max(0, l - T), out) }));
  snake.heart = snake.targets[0];
  // ================================================================ the giant bird
  const FLIGHT = new THREE.CatmullRomCurve3([[60, 330, -1060], [170, 420, -900], [150, 480, -640], [-20, 470, -500], [-210, 400, -560], [-250, 340, -700], [-170, 300, -800], LIGHT.toArray()].map((p) => vec(...p)), false, 'centripetal'), BEAT = 2.7;
  const bird = { kind: 'bird', on: false, busy: false, k: 0, v: 1, flap: 0, hits: 2, vel: vec(), q: new THREE.Quaternion(), pos: swarm.bird.p, pace: 1, warned: false, shy: 0 };
  const birdAt = (k, out) => FLIGHT.getPoint(clamp(k, 0, 1) ** 0.95, out), openOf = (flap) => sstep(0.05, 0.75, Math.sin(flap));
  bird.eta = () => (1 - bird.k) * COME / (bird.v * bird.pace);
  bird.heart = target({ kind: 'queen', a: bird, r: 6.4, view: 44, rate: 0.8, worth: 150, ring: 0.8, slow: 1.1, guard: (T) => openOf(bird.flap + T * TAU / BEAT) < 0.45 || bird.shy > 0, follow: (T, out) => birdAt(bird.k + T * bird.v * bird.pace / COME, out) });
  const targets = [...bands.flatMap((a) => [a.heart, a.lie]), ...snake.targets, bird.heart];

  // ================================================================ coming
  /** n small ones that have nothing to do get a will: where they start, and whom they follow */
  function call(n, mode, slot, from, spread) {
    const c = swarm.count(), free_ = [];
    for (let i = 0; i < c; i++) if (swarm.mode[i] === DEAD) free_.push(i);
    if (free_.length < n) for (let i = 0; i < c && free_.length < n; i++) if (swarm.mode[i] >= FLOAT) free_.push(i);   // those that lie on the lake are the oldest
    if (free_.length < n) for (let i = 0; i < c && free_.length < n; i++) if (swarm.mode[i] === FALL) free_.push(i);
    const mine = new Set(free_.slice(0, n));
    swarm.fill(mode, (i, out) => { from(i, out); out.x += (R() - 0.5) * spread; out.y += (R() - 0.5) * spread * 0.7; out.z += (R() - 0.5) * spread; }, (i) => mine.has(i));
    for (const i of mine) swarm.band[i] = slot;
  }
  const free = (kind) => kind === 'serpent' ? !snake.busy : kind === 'bird' ? !bird.busy : bands.some((a) => !a.busy);
  const share = (k) => Math.round(swarm.count() * k);
  /** o: { kind, v, lane, two } */
  function spawn(o) {
    if (o.kind === 'bird') {
      Object.assign(bird, { busy: true, on: true, k: 0, v: o.v ** 0.5, flap: 0, hits: o.hits, warned: false, shy: 0 });
      birdAt(0, swarm.bird.p);
      call(share(0.50), BIRD, 0, (i, out) => out.copy(swarm.bird.p), 60);
      play('wake', { volume: 0.5, rate: 1.5 });
      list.push(bird);
      return bird;
    }
    const a = o.kind === 'serpent' ? snake : bands.find((b) => !b.busy), t = a.trail;
    Object.assign(a, { busy: true, on: true, warned: false, s: 0, swirl: 0, lane: LANES[o.lane % LANES.length], v: (a === snake ? WIND : FLY) * o.v, two: !!o.two, fon: !!o.two });
    // it has been flying for a while already: so nobody sees them begin
    at(a.lane, 0, V1); at(a.lane, 8, V2).sub(V1).normalize();
    for (let k = 0; k < PAST; k++) { const back_ = (PAST - 1 - k) / 30 * a.v; t.past[k].copy(V1).addScaledVector(V2, -back_); t.past[k].y += back_ * 0.05; }
    t.head = PAST - 1; t.acc = 0;
    a.pos.copy(V1);
    if (a === snake) { a.knots = [true, true, true]; call(share(0.30), BAND, swarm.SNAKE, (i, out) => behind(t, swarm.late[i], out), 14); }
    else call(share(0.115), BAND, a.slot, (i, out) => behind(t, 0.2 + 2.6 * ((i * 0.618) % 1), out), 18);
    play('swarm', { volume: 0.35, rate: a === snake ? 0.9 : 1.2, pan: G.pan(a.pos) });
    list.push(a);
    return a;
  }

  // ================================================================ going
  const flash = (p, r, c) => fx.flash(p.x, p.y, p.z, r, c), WHITE = [8, 7, 5];
  const BANDS = { heart: ['rain', 'shell'], side: ['comet'], top: ['fountain'], low: ['fade'] };      // how a band ends: mission-nest.js, swarm.js
  function kill(a, dir, t = null) {
    if (!a.on) return;
    drop(a);
    const p = (a === bird ? swarm.bird.p : a.pos).clone();
    if (a === bird) { swarm.drop((i) => swarm.mode[i] === BIRD, p, 26); fx.shock(p, 0.035); fx.burst(p, vec(), { n: 160, speed: 64, size: 0.15, fire: 11, scale: 2.0, dark: 0 }); flash(p, 220, [12, 9, 5]); play('disc', { volume: 0.5, rate: 1.4 }); a.busy = false; }
    else {
      const slot = a === snake ? swarm.SNAKE : a.slot;
      swarm.end(G.deaths.way('band', BANDS, t), (i) => swarm.band[i] === slot && swarm.mode[i] < FALL, p);
      fx.burst(p, V1.copy(a.vel || V1.set(0, 0, 0)).multiplyScalar(0.4), { n: 90, speed: 40, size: 0.10, fire: 9, scale: 1.4, dark: 3, cold: 1 });
      flash(p, 130, WHITE); fx.shock(p, 0.014);
      a.busy = false; a.fon = false;
      if (a === snake) a.knots = [];
    }
    play('burst', { volume: 0.7, rate: 1.4, delay: G.later(p) * 0.4, pan: G.pan(p) });
    play('rain', { volume: 0.7, rate: 1.15, delay: 0.6, pan: G.pan(p) });
  }
  function hit(t, dir) {
    const a = t.a;
    if (t.kind === 'decoy') { a.fon = false; const p = t.pos; fx.burst(p, vec(), { n: 40, speed: 26, size: 0.08, fire: 4, scale: 0.8, dark: 1, cold: 1 }); play('clang', { volume: 0.5, rate: 1.6 }); G.hint('false'); return null; }
    if (a === snake) {
      // a cut: everything behind the knot falls, with the knots that are in it
      const p = t.pos.clone(), l = KNOTS[t.k];
      let n = 0;
      for (let k = t.k; k < 3; k++) if (a.knots[k]) { a.knots[k] = false; if (k > t.k) { n++; flash(behind(a.trail, KNOTS[k], V2), 80, WHITE); } }
      if (n) G.bonus('chain', n);
      fx.burst(p, vec(), { n: 90, speed: 44, size: 0.10, fire: 9, scale: 1.4, dark: 3, cold: 1 }); fx.shock(p, 0.016); flash(p, 130, WHITE);
      swarm.end(G.deaths.way('band', BANDS, t), (i) => swarm.band[i] === swarm.SNAKE && swarm.mode[i] === BAND && swarm.late[i] > l - 0.25, p);
      G.hintDone('serpent');
      if (a.knots.some((k) => k)) { play('burst', { volume: 0.7, rate: 1.4, delay: G.later(p) * 0.4, pan: G.pan(p) }); play('rain', { volume: 0.6, rate: 1.1, delay: 0.6, pan: G.pan(p) }); return null; }
      kill(a);
      return a;
    }
    if (a === bird && --bird.hits > 0) {
      // it closes, loses a part of itself, and beats its wings faster
      const p = swarm.bird.p.clone();
      let n = 0;
      swarm.drop((i) => swarm.mode[i] === BIRD && (n++ % 3 === 0), p, 24);
      bird.shy = 1.6; bird.v *= 1.12;
      fx.burst(p, vec(), { n: 120, speed: 54, size: 0.13, fire: 9, scale: 1.7, dark: 0 }); flash(p, 170, [10, 7.5, 4]); fx.shock(p, 0.022);
      play('burst', { volume: 0.9, rate: 0.8, delay: G.later(p) * 0.4, pan: G.pan(p) }); play('rain', { volume: 0.8, rate: 1.0, delay: 0.6 });
      return null;
    }
    if (a === bird) { G.bonus('extra', 2); G.hintDone('heart'); } else { G.hintDone('leader'); if (a.two) G.hintDone('false'); }
    kill(a, dir, t);
    return a;
  }
  /** a wing was in the way */
  function blocked(t, dir, p) { let n = 6; swarm.drop((i) => n > 0 && swarm.mode[i] === BIRD && Math.hypot(swarm.p[i * 3] - p.x, swarm.p[i * 3 + 1] - p.y, swarm.p[i * 3 + 2] - p.z) < 18 && n-- > 0, p, 16); fx.burst(p, V1.copy(dir).multiplyScalar(-6), { n: 40, speed: 26, size: 0.08, fire: 3, scale: 0.8, dark: 2 }); flash(p, 40, [9, 4, 0.9]); }

  // ================================================================ one step
  function bandStep(a, w, pace, strike) {
    if (!a.busy) return;
    a.pace = pace;
    a.s += a.v * pace * w;
    V3.copy(a.pos);
    a.where(0, a.pos);
    if (w > 0) { a.vel.copy(a.pos).sub(V3).divideScalar(w); note(a.trail, a.pos, w); }
    if (a.vel.lengthSq() > 1) { Q2.setFromUnitVectors(V1.set(0, 0, -1), V2.copy(a.vel).normalize()); a.q.slerp(Q2, 1 - Math.exp(-7 * w)); }
    metals.put(a.m, a.pos, a.q, 6.4);
    if (a.fon) {
      behind(a.trail, 1.05, a.fpos).add(V1.set(9, 6, 0));
      a.fq.copy(a.q);
      metals.put(a.f, a.fpos, a.fq, 5.6);
      a.blink = Math.sin(S.w * 9 + a.i) * Math.sin(S.w * 3.7 + a.i * 2) > 0.05 ? 1 : 0.05;
    } else a.fpos.y = -900;
    if (a.on && a.s > a.lane.L) { a.swirl += w; if (a.swirl > SWIRL) { strike(a); kill(a); } }
    if (!a.busy) a.pos.y = a.fpos.y = -900;
  }
  function snakeStep(w, pace, strike) {
    const a = snake;
    if (!a.busy) { for (const m of a.balls) m.userData.pos.y = -900; return; }
    a.pace = pace;
    a.s += a.v * pace * w;
    at(a.lane, a.s, a.pos);
    const k = sstep(a.lane.L, a.lane.L - 180, a.s);
    a.pos.y += Math.sin(a.s * 0.045) * 13 * k; a.pos.x += Math.sin(a.s * 0.030) * 16 * k;
    if (w > 0) note(a.trail, a.pos, w);
    a.balls.forEach((m, i) => {
      const o = m.userData;
      if (!a.knots[i]) { o.pos.y = -900; return; }
      behind(a.trail, KNOTS[i], o.pos); behind(a.trail, KNOTS[i] - 0.12, V3);
      if (V3.sub(o.pos).lengthSq() > 1e-3) { Q2.setFromUnitVectors(V1.set(0, 0, -1), V3.normalize()); o.q.slerp(Q2, 1 - Math.exp(-7 * w)); }
      metals.put(m, o.pos, o.q, 7.5);
    });
    if (a.on && a.s > a.lane.L) { a.swirl += w; if (a.swirl > SWIRL) { strike(a); kill(a); } }
  }
  function birdStep(w, pace, strike) {
    const a = bird, b = swarm.bird;
    if (!a.busy) return;
    a.pace = pace; a.shy = Math.max(0, a.shy - w);
    a.k += w * a.v * pace / COME;
    a.flap += w * TAU / BEAT;
    birdAt(a.k, b.p);
    birdAt(a.k + 0.012, V3).sub(b.p);
    if (V3.lengthSq() < 1e-4) V3.set(0, 0, 1);
    a.vel.copy(V3).multiplyScalar(a.v * pace / (0.012 * COME));
    const yaw = Math.atan2(-V3.x, -V3.z), pitch = Math.asin(clamp(V3.y / V3.length(), -0.5, 0.5)) * 0.7;
    birdAt(a.k + 0.05, V1).sub(b.p);
    const turn = Math.atan2(V3.x * V1.z - V3.z * V1.x, V3.x * V1.x + V3.z * V1.z);
    // it rears up, so that one sees the whole spread of its wings from the rifle
    Q1.setFromEuler(E3.set(pitch + 0.72, yaw, clamp(-turn * 1.4, -0.7, 0.7), 'YXZ'));
    a.q.slerp(Q1, 1 - Math.exp(-2.4 * w));
    b.q.copy(a.q);
    b.p.y += Math.sin(a.flap + 0.6) * -5;
    b.flap = a.flap; b.open = a.shy > 0 ? 0 : openOf(a.flap); b.span = 92 * sstep(0, 0.12, a.k) + 12;
    if (a.on && a.k >= 1) { strike(a); kill(a); }
  }
  function step(w, pace, strike) {
    for (const a of bands) bandStep(a, w, pace, strike);
    snakeStep(w, pace, strike);
    birdStep(w, pace, strike);
    swarm.lure.copy(LIGHT);
    swarm.step(w, S.w);
  }

  // ================================================================ which wave brings what
  const quick = (n) => 0.88 + 0.12 * sstep(1, 7, n) + 0.040 * Math.min(n - 1, 12) + 0.040 * clamp(n - 13, 0, 24);
  function waves(n, r) {
    const out = [], v_ = quick(n), put = (kind, at_, o = {}) => out.push({ kind, at: at_, v: v_ * (0.94 + 0.12 * r()), lane: Math.floor(r() * 5), ...o });
    if (n === 1) { put('band', 0.2, { lane: 3 }); return out; }
    if (n === 2) { put('band', 0.2, { lane: 1 }); put('band', 7, { lane: 0 }); return out; }
    if (n === 3) { put('band', 0.2, { lane: 2 }); put('band', 5, { lane: 3 }); put('band', 10, { lane: 1 }); return out; }
    if (n === 4) { put('band', 0.2, { lane: 0 }); put('band', 4, { lane: 1 }); put('band', 8, { lane: 3 }); put('band', 12, { lane: 4 }); return out; }
    if (n === 5) { put('serpent', 0.2, { lane: 3 }); put('band', 9, { lane: 1 }); put('band', 13, { lane: 0 }); return out; }
    const boss = n % 10 === 0, many = Math.round(2.2 + n * 0.50 + 0.55 * Math.max(0, n - 11) + 0.6 * Math.max(0, n - 16)), gap = Math.max(1.0, 4.8 - n * 0.21), lies = n >= 15 ? 0.45 : 0;
    let at_ = 0.2, snakes = n > 5 && r() < 0.55 || n % 5 === 0 && !boss ? 1 + (n > 14 && r() < 0.5 ? 1 : 0) : 0;
    if (boss) { put('bird', 0.2, { hits: n > 10 ? 3 : 2 }); at_ = 7; snakes = 0; }
    if (n === 15) { put('band', 0.2, { two: true, lane: 3 }); put('band', 5, { two: true, lane: 1 }); at_ = 9; }
    for (let i = out.length; i < many; i++) { if (snakes && r() < 0.3) { snakes--; i++; put('serpent', at_); at_ += gap * 1.6; continue; } put('band', at_, { two: r() < lies }); at_ += gap * (0.75 + 0.6 * r()); }
    return out;
  }
  const hint = (n) => ({ 1: 'leader', 5: 'serpent', 10: 'heart', 15: 'false' })[n];

  // ================================================================ dusk, night, morning
  const DUSK = LIGHTS.dusk, MORNING = LIGHTS.morning, tall = () => core.view.tall;
  const W = {
    id: 'w3', own, light: 'dusk', help: 1.14, lamp: { at: HEAD, size: SIZE, sand: 0.35 }, gifts: [vec(-112, 424, -408), vec(-30, 428, -422)], giftSize: 1.6,
    cams: { from: vec(-0.12, 0, 0.993).normalize(), far: 170, up: 6, high: -10, turn: 0.15 }, list, targets, waves, hint, free, spawn, hit, blocked, kill, step,
    aim(on) {
      for (const a of bands) { a.heart.on = on && a.on && a.s > 6; if (a.heart.on) { a.heart.pos.copy(a.pos); a.heart.vel.copy(a.vel); a.heart.rank = 0.5 + Math.min(a.eta(), 60) * 0.05; } a.lie.on = on && a.on && a.fon && a.s > 6; if (a.lie.on) { a.lie.pos.copy(a.fpos); a.lie.vel.copy(a.vel); } }
      snake.targets.forEach((t, k) => { t.on = on && snake.on && !!snake.knots[k] && snake.s > 6; if (!t.on) return; behind(snake.trail, KNOTS[k], t.pos); behind(snake.trail, Math.max(0, KNOTS[k] - 0.1), t.vel).sub(t.pos).multiplyScalar(10); t.rank = 0.5 + Math.min(snake.eta(), 60) * 0.05 + k * 0.15; });
      snake.heart = snake.targets[Math.max(0, snake.knots.findIndex((k) => k))] || snake.targets[0];
      const t = bird.heart; t.on = on && bird.on && bird.k > 0.06; t.pos.copy(swarm.bird.p); t.vel.copy(bird.vel); t.rank = 0.5 + Math.min(bird.eta(), 60) * 0.05;
    },
    sky(night, dawn, st) {
      // the evening light goes out; in the dark moment after it the shadows turn round, and the moon comes up where in the morning the sun will stand
      const late = night > 0.215;
      if (late !== (place.light === MORNING)) place.setLight(late ? 'morning' : 'dusk');
      const n = late ? 1 - sstep(0, 1, dawn) : sstep(0.03, 0.20, night), base = late ? MORNING : DUSK, U = core.U, moon = sstep(0.22, 0.34, night);
      mixLight(G, base, NIGHT, n);
      if (late) U.uSunCol.value.multiplyScalar(moon); else U.uSunCol.value.copy(base.colours.uSunCol).multiplyScalar((1 - n) ** 1.5);
      jungle.uFresh.value = 1;
      waters.uMist.value = lerp(waters.uMist.value, 0.55 * (G.gun.glass() ? 0.4 : 1), n); waters.uBeam.value *= late ? lerp(1, 0.55 * moon, n) : 1 - n;      // shafts of moonlight stand in the mist
      if (late) place.light.shaft.multiplyScalar(lerp(1, 0.35, n));
      place.stars?.(n * (late && dawn > 0 ? 0.6 : 1));
      gather(G, 0.35 + 0.65 * n, lerp(base.exposure, NIGHT.exposure, n));
      if (G.gun.glass()) { U.uAmbLow.value.multiplyScalar(1 + 0.6 * n); G.FX.uSat.value = lerp(G.FX.uSat.value, 0.86, n); }
    },
    lamps(glow) {
      const g = G.gun.glass() ? 0.55 : 1;      // through the glass one wants to see the machine, not only its light
      for (const a of bands) if (a.busy) { const b = 0.9 + 0.1 * Math.sin(S.w * 13 + a.i); glow(V1.set(0, 0, 2.4).applyQuaternion(a.q).add(a.pos), 9.5 * g, 3.4 * b, 3.1 * b, 2.5 * b, 3); if (a.fon) glow(a.fpos, 7.5 * g, 2.7 * a.blink, 2.6 * a.blink, 2.4 * a.blink, 3); }
      if (snake.busy) snake.balls.forEach((m, k) => { if (snake.knots[k]) { const b = 0.9 + 0.1 * Math.sin(S.w * 11 + k * 2); glow(m.userData.pos, 11 * g, 3.5 * b, 3.1 * b, 2.4 * b, 3); } });
      if (bird.busy) { const o = swarm.bird.open, b = o * (1.1 + 0.35 * Math.sin(S.w * 9)); if (b > 0.03) glow(swarm.bird.p, 21, 4.2 * b, 2.1 * b, 0.6 * b, 9); }
    },
    look(visible) {
      swarm.draw(G.gun.glass());
      for (const a of bands) { visible(a.m, a.busy, 6, 0.10); visible(a.f, a.busy && a.fon, 6, 0.10); }
      for (const [k, m] of snake.balls.entries()) visible(m, snake.busy && !!snake.knots[k], 6, 0.10);
    },
    sounds() {
      const eye = S.cam === 'eye', near = list.reduce((m, a) => Math.min(m, a.eta()), 99), k = sstep(16, 2, near), n = swarm.alive() / swarm.count(), a = list.find((q) => q.eta() === near);
      return { music: [0], 'music-ravine': [0.42], jungle: [0.30, 0.92], swarm: [S.cam === 'film' || S.cam === 'quiet' ? 0 : Math.min(0.7, n * 0.9) * (eye ? 0.30 + 0.45 * k : 0.28), 0.85 + 0.35 * k, a ? G.pan(a.pos) : 0] };
    },
    shadowAt(out) { const t = S.focus; if (t?.on && S.sc > 0.5) { out.copy(t.pos); return 60; } out.copy(HEAD).y += 26; return 80; },
    frame() {
      const t = S.focus, y = G.gun.yawOf(LIGHT), p = G.gun.pitchOf(LIGHT);
      if (t?.on) return { y: lerp(t.ay, y, tall() ? 0.32 : 0.52), p: lerp(t.ap, p, tall() ? 0.62 : 0.55) - (tall() ? 6.6 : 0) * RAD };      // on a phone the lamp stays above the rifle
      return { y: y + (tall() ? 1 : 5) * RAD, p: p + (tall() ? 1.5 : 5.5) * RAD };
    },
    attract() {
      if (!att.on) { W.reset(); att.on = true; for (const [i, l, s] of [[0, 3, 200], [1, 1, 60]]) { spawn({ kind: 'band', v: 0.7, lane: l }); bands[i].s = s; } list.length = 0; }
      for (const a of bands) if (a.busy && a.s > a.lane.L * 0.86) a.v *= -1; else if (a.busy && a.s < 20) a.v = Math.abs(a.v);
    },
    /** the lamp is out. The hill opens one eye, looks where the light has gone, and sleeps on */
    dark(t, dt, look) {
      const wink = sstep(1.0, 2.4, t) * (1 - sstep(9, 12, t));
      if (wink > 0 && !dk.woke) { dk.woke = true; play('wake', { volume: 0.7, rate: 0.9 }); }
      if (t < 13) hill.set({ up: [0.16 + 1.0 * wink, 0.16], low: 0.02 + 0.3 * wink, eye: 0.06 + 0.8 * wink, glow: 0.25 * wink, gx: 0.3 * Math.sin(t * 0.6) * wink, pupil: 0.5 });
      hill.eyeAt(0, V1);
      // back, until the dark lamp and the eye are in one picture
      const e = sstep(0.6, 4.6, t); G.cam.position.sub(LIGHT).multiplyScalar(1 + (tall() ? 0.18 : 0.30) * e).add(LIGHT); G.cam.position.y += 6 * e; look.lerp(V2.copy(V1).lerp(LIGHT, tall() ? 0.50 : 0.56), e);
    },
    reset() {
      list.length = 0; att.on = false; dk.woke = false;
      if (place.light !== DUSK) place.setLight('dusk');
      hill.reset({ up: 0.16, low: 0.02, eye: 0.05 });
      hill.bare(6, 0, 64, -40, 24);      // nothing grows where the lamp stands
      waters.reset(); jungle.uRing.value.w = 0; road.cut(1e4, true);
      swarm.kill(); swarm.uTone.value = 0;
      for (const a of bands) { a.busy = a.on = a.fon = false; a.pos.y = a.fpos.y = -900; }
      snake.busy = snake.on = false; snake.knots = []; bird.busy = bird.on = false;
    },
    dispose() { place.stars?.(0); for (const k of ['swarm', 'jungle', 'music-ravine', 'music']) G.stopLoop(k, 0.4); },
  }, att = { on: false }, dk = { woke: false };
  const M = createWatch(G, watch, W);
  return Object.assign(M, { bands, snake, bird, swarm });
}
