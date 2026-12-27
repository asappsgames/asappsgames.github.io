// c13, the midnight clock. The clock tower of the city wakes a quarter before twelve, tears its feet out of the ground and walks to the lamp works. Everything in it keeps time, and so must whoever shoots.
// 1 wheels: three round shutters open in turn, one, two, three, rest; behind each burns the hub of a great wheel.
// 2 weights: it walks. Two weights go up and down at its sides, a third one under its belly; a clasp shows where a weight turns.
// 3 pendulum: it stands over the works and strikes twelve; with every stroke a ring of the city goes dark. The heart of the pendulum is free only at the ends of its swing.
// Files: city/clock.bin (make_clock.py). How the clock moves: clock.js.
import * as THREE from 'three';
import { RAD, clamp, damp, lerp, sstep } from './core.js';
import { SPRAY, STONE } from './fx.js';
import { SHORT } from './flight.js';
import { createTumbler } from './bodies.js';
import { BEAT, STEP, STOREYS, createClockwork } from './clock.js';
import { CANAL, STEPS, WATER, footAt, street } from './city-map.js';

const FREE = 40, STROKES_ = 12;       // beats until the feet are free; strokes until it is too late
export function createClock(G, { clock: pack }) {
  const { S, fx, core, metals, play, R, cam } = G, own = core.scope(), place = G.place, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V3 = vec(), V4 = vec(), A1 = vec(), Q1 = new THREE.Quaternion(), ZAX = vec(0, 0, 1), FLIP = !!G.level.flip, STROKES = FLIP ? 9 : STROKES_;
  own.pack(pack);
  const K = createClockwork(G, own, pack), { C, info } = K, tumble = createTumbler(G), st = { phase: '', t: 0, danger: 0, slow: 0, fallen: -1, said: -1, stroke: 0, from: 0, late: 0, reach: 1600, want: 1600, q: 0 };
  const bpm = () => (FLIP ? 1.3 : 1) / BEAT * C.rate;

  // ================================================================ what can be hit
  const T = (kind, k, o) => ({ kind, k, on: false, pos: vec(), vel: vec(), aim: vec(), rank: 0, ...o });
  const HUB = info.wheels.map(([x, y, z]) => vec(x, y, z + 2)), tWheel = HUB.map((_, k) => T('wheel', k, { r: 2.7, view: 17, worth: 140, guard: (t) => K.openAt(k, C.b + t * bpm()) < 0.55 }));
  // a weight is hit in its catch: a brass frame where the clasp stands still for a beat. The catch is where one aims, the beat says when
  const CATCH = [vec(-35, 214, 5), vec(35, 214, 5), vec(0, 58, 7)], tWeight = [0, 1, 2].map((k) => T('weight', k, { r: k < 2 ? 3.0 : 3.8, view: k < 2 ? 20 : 26, worth: 150, guard: (t) => K.free(k, C.b + t * bpm()) < 0.5 }));
  // the pendulum too: two arms catch it at the ends of its swing, right on the even bars, left between them
  const REST = [1, -1].map((e) => { const [x, y, z] = info.pivot, a = e * info.amp; return vec(x + Math.sin(a) * info.rod, y - Math.cos(a) * info.rod, z + 2.4); }), tHeart = REST.map((_, k) => T('heart', k, { r: 4.2, view: 28, worth: 220, guard: (t) => K.side(C.b + t * bpm()) !== k }));
  const heartAt = (b, out) => { const a = K.swing(b), [x, y, z] = info.pivot, r = info.rod; return K.world(V3.set(x + Math.sin(a) * r, y - Math.cos(a) * r, z + 2.4), out); };
  own.bellMat = place.streetlit(metals.metal(own, {}), 1.4);
  const BELLS = [place.perch(-138, -618), (() => { const m = 455, x = CANAL.dir[0] * m, z = CANAL.dir[1] * m; return [x, street(x, z) + 0.4 + 4.6 + 3.9, z]; })(), place.perch(255, -676)];      // on a ridge left of the clock, on the third bridge of the canal, on the right flank of the hill
  const bells = BELLS.map((p, i) => G.bell(own, p, i)), targets = [...tWheel, ...tWeight, ...tHeart, ...bells.map((b) => b.target)];
  const wheels = () => C.wheel.reduce((n, w) => n + (w ? 1 : 0), 0), weights = () => C.weight.reduce((n, w) => n + (w ? 1 : 0), 0), side = () => (C.weight[0] ? 1 : 0) + (C.weight[1] ? 1 : 0);
  function aimTargets() {
    const p = st.phase;
    for (const t of tWheel) { t.on = p === 'wheels' && C.wheel[t.k]; if (t.on) { K.world(HUB[t.k], t.pos, t.k < 2 ? 1 : 2); t.rank = K.wait(t.k, C.b) * 0.02; } }
    for (const t of tWeight) { t.on = p === 'weights' && C.weight[t.k] && (t.k < 2 || !side()); if (t.on) { K.world(CATCH[t.k], t.pos); t.rank = K.until(t.k, C.b) * 0.02; } }
    for (const t of tHeart) { t.on = p === 'pendulum' && C.shells > 0 && C.arms > 0.9; if (t.on) { K.world(REST[t.k], t.pos); t.rank = K.due(t.k, C.b) * 0.03; } }
  }

  // ================================================================ things that fall: wheels, weights, doors, all over the roofs
  const loose = [];
  /** o.pre(piece, w): what it does before it falls; as long as it says true the piece is not yet free */
  function letGo(name, v, w, half, o = {}) { const i = K.id[name], a = K.tower.at(i), q = K.tower.turn(i), c = info.pieces[i].c, m = { i, c: vec(...c), p: vec(a.x + c[0], a.y + c[1], a.z + c[2]), q: new THREE.Quaternion(q.x, q.y, q.z, q.w), v, w, half, rest: 0, t: 0, ...o }; C.gone.add(name); loose.push(m); return m; }
  function looseStep(w) {
    for (const o of loose) {
      o.t += w;
      if (o.pre) { if (!o.pre(o, w)) { o.pre = null; o.t = 0; } }
      else if (!o.wet) {
        const hard = tumble(o, o.half, Math.min(w, 0.03), { inertia: Math.max(40, o.half.lengthSq() / 3) });
        if (hard > 6 && o.t - (o.last || 0) > 0.25) { o.last = o.t; const k = Math.min(hard / 26, 1); play('crash', { volume: 0.35 + 0.5 * k, rate: 1.25 - 0.3 * k + R() * 0.1, delay: G.later(o.p) * 0.6, pan: G.pan(o.p) }); fx.dust(o.p.x, o.p.y - o.half.y, o.p.z, 5 * k, 3, 1, STONE); fx.debris([0, 3, 3], 14 * k, o.p, vec(0, 8, 0), 12, 0.8, 7); }
        if (o.p.y < WATER + 3) { o.wet = true; fx.dust(o.p.x, WATER, o.p.z, 9, 6, 2, SPRAY); play('wave', { volume: 0.5, rate: 1.5, delay: G.later(o.p) * 0.6 }); }
      } else o.p.y = Math.max(WATER - 30, o.p.y - w * 5);
      K.tower.bone(o.i, V4.copy(o.p).sub(o.c), o.q);
    }
  }
  const boom = (p, k = 1, v = vec(0, 8, 14)) => { fx.burst(p, v, { n: 150 * k, speed: 40, size: 0.18, fire: 9, scale: 1.3 * k, dark: 3 }); fx.flash(p.x, p.y, p.z, 130 * k, [10, 5, 1.8]); fx.shock(p, 0.02 * k); fx.debris([0, 1, 2], 40 * k, p, v, 22, 1.2, 9); };
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    const p = t.pos.clone();
    st.slow = 0;
    if (t.kind === 'wheel') {
      const k = t.k, D = G.deaths, way = D.way('wheel', { heart: ['leap', 'race'], side: ['door'], top: ['through'], low: ['race', 'leap'] }, t), e = k === 1 ? 1 : -1, r = info.wheels[k], st_ = k < 2 ? 1 : 2, piece = 'wheel' + k, half = vec(6.2, 6.2, 1); C.wheel[k] = false; C.door[k] = 1; jolt(1);
      if (way === 'race') {
        // nothing holds it any more: it runs faster and faster in its window, spits sparks, and then it is gone, on its rim
        let u = 0, a = C.spin * e; play('groan', { volume: 0.5, rate: 2.0 });
        letGo(piece, vec(e * 24, 9, 13), vec(0, 0, -e * 5), half, { pre(o, w) { u += w; a += (4 + 42 * u) * w * e; K.world(V3.set(...r), o.p, st_); o.q.copy(C.q).multiply(Q1.setFromAxisAngle(ZAX, a)); for (let i = 0; i < 4; i++) { const b = R() * 6.283, x = Math.cos(b), y = Math.sin(b); fx.spark(o.p.x + x * 6, o.p.y + y * 6, o.p.z + 1, -y * e * 24 * u, x * e * 24 * u, 5 + R() * 9, 0.5 + R() * 0.5, 0.10); } if (u < 0.95) return true; boom(o.p.clone(), 1.1); play('burst', { volume: 0.8, rate: 1.1 }); return false; } });
        D.after(0.95, () => D.brass(K.world(V3.set(...r), V4, st_).clone(), vec(e * 10, 4, 14), 5, 2.2));
      } else if (way === 'through') {
        // its axle is gone: down it goes inside the tower, from floor to floor, one sees it through every window, and out at the bottom
        let u = 0; const y0 = r[1], n = Math.ceil((y0 - 96) / 15); boom(p, 0.6);
        for (let i = 1; i <= n; i++) D.after(i * 0.17, () => { K.world(V3.set((R() - 0.5) * 14, y0 - i * 15, 23), A1, 1); fx.flash(A1.x, A1.y, A1.z, 70, [10, 5, 1.6]); for (let j = 0; j < 12; j++) fx.spark(A1.x + (R() - 0.5) * 18, A1.y, A1.z, (R() - 0.5) * 16, R() * 10, 8 + R() * 14, 0.5 + R() * 0.5, 0.10); play('clang', { volume: 0.5, rate: 0.7 + i * 0.05 }); jolt(0.8); });
        letGo(piece, vec(e * 3, -10, 12), vec(3, 0, e), half, { pre(o, w) { u += w; K.world(V3.set(0, 80, 6), o.p); if (u < n * 0.17 + 0.1) { o.p.y = -5000; return true; } fx.dust(o.p.x, o.p.y, o.p.z, 8, 5, 1, STONE); play('crash', { volume: 0.7, rate: 0.9 }); return false; } });
      } else {
        letGo(piece, vec(e * 7, 9, 26), vec(7, 0, -e * 3), half); boom(p);
        // hit at its rim it takes one leaf of its door along, and that sails down like a tray
        if (way === 'door') { const s_ = D.side(t); letGo(`door${k}${s_ < 0 ? 'l' : 'r'}`, vec(s_ * 15, 13, 17), vec(1.2, 4.5 * s_, 0.6), vec(3.2, 6.6, 0.5)); D.brass(p, vec(s_ * 8, 6, 12), 4, 1.8); play('clang', { volume: 0.7, rate: 0.6 }); }
      }
      play('burst', { volume: 0.9, rate: 1.0, delay: G.later(p) * 0.5, pan: G.pan(p) }); play('groan', { volume: 0.45, rate: 1.5, delay: 0.3 });
      note(k, 0.5, 0.6);
      return;
    }
    if (t.kind === 'weight') {
      const k = t.k, D = G.deaths, way = D.way('weight', { heart: ['drop', 'swing'], side: ['swing'], top: ['up'], low: ['spill'] }, t), e = k === 2 ? D.side(t) : k ? 1 : -1, piece = 'weight' + k, half = vec(k < 2 ? 4 : 8, k < 2 ? 8 : 10, k < 2 ? 4 : 8); C.weight[k] = false;
      if (way === 'swing') {
        // one side of the catch still holds: it swings out like a fist, back against the tower, and only then it falls
        let u = 0; const from = vec(), hang = vec(); K.world(CATCH[k], hang);
        letGo(piece, vec(e * 16, 3, 7), vec(0, 0, e * 1.1), half, { pre(o, w) { if (!u) from.copy(o.p).sub(K.world(CATCH[k], hang)); u += w; const a = e * 1.05 * Math.sin(Math.min(u / 1.5, 1) * Math.PI * 1.5) * (u < 1 ? 1 : 0.75); K.world(CATCH[k], hang); o.q.copy(C.q).multiply(Q1.setFromAxisAngle(ZAX, a)); o.p.copy(from).applyAxisAngle(ZAX, a).add(hang); if (R() < w * 30) fx.spark(hang.x, hang.y, hang.z, (R() - 0.5) * 12, 4 + R() * 8, 4 + R() * 8, 0.6, 0.09); if (u < 1.0) return true; jolt(2); boom(hang.clone(), 0.5); play('crash', { volume: 0.7, rate: 0.9, delay: G.later(hang) * 0.4 }); return false; } });
      } else if (way === 'up') {
        // the chain runs backwards: up it goes, over the wheel and over the roof, and nobody knows where it comes down
        letGo(piece, vec(e * 11, k < 2 ? 62 : 40, 9), vec(1.2, 0.4, e * 2.2), half); D.trail(() => { const o = loose.find((q) => q.i === K.id[piece]); return o && !o.wet ? o.p : null; }, { how: 'fire', sec: 2.4, k: 2 }); play('flight', { volume: 0.5, rate: 1.3 });
      } else {
        letGo(piece, vec((R() - 0.5) * 3, k < 2 ? 1 : -4, 3), vec(0.2, 0, (R() - 0.5) * 0.6), half);
        // its bottom falls out, and one sees what a clock is heavy with
        if (way === 'spill') { const q = p.clone(); q.y -= k < 2 ? 14 : 8; for (let i = 0; i < 11; i++) D.after(i * 0.07, () => D.fling(['cog', 'wheel', 'cog', 'ring', 'spring'][i % 5], q, vec((R() - 0.5) * 15, 2 + R() * 7, 4 + R() * 9), { k: 1.5 + R() * 1.3, life: 10 })); }
      }
      boom(p, 0.8); jolt(k < 2 ? 1.4 : 2.2); C.limp = Math.min(1, C.limp + 0.5);
      play('cable', { volume: 0.9, delay: G.later(p) * 0.4, pan: G.pan(p) }); play('groan', { volume: 0.6, rate: 1.1, delay: 0.4 });
      return;
    }
    C.shells--;
    boom(p, 1.2); jolt(1.2);
    // each cap breaks in another way: into pieces, into a flower of sparks, or its rings fly off and roll away over the roofs
    if (C.shells) { const D = G.deaths, way = D.way('heart', { heart: ['break', 'flower'], side: ['rings'], top: ['flower'], low: ['rings'] }, t); if (way === 'flower') D.flower(p, vec(0, 6, 14), 90); else if (way === 'rings') for (const e of [-1, 0, 1]) D.fling(e ? 'ring' : 'wheel', p, vec(e * 13, 9 + R() * 5, 15), { k: 3.4, life: 11 }); else D.brass(p, vec(0, 5, 16), 7, 2.4); }
    if (C.shells) { C.rate = [1, 1.32, 1.16, 1][C.shells]; play('range-glass', { volume: 0.7, rate: 0.7 }); play('burst', { volume: 0.9, rate: 1.15, delay: G.later(p) * 0.5 }); G.bonus('extra', 1); return; }
    finish(p, dir);
  }
  const jolt = (k) => { st.shake = Math.max(st.shake || 0, k); };
  function blocked(t, dir, p) {
    for (let i = 0; i < 14; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 30, R() * 24, (R() - 0.2) * 30, 0.5 + R() * 0.7, 0.09);
    fx.scrap(1, p.x, p.y, p.z, (R() - 0.5) * 10, 12, 10, 0.8, 6);
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; st.from = C.b; }, calm = () => !G.flight.fl.on && G.flight.fl.after < 0;
  /** every shutter has a tone of its own; together they are a chord */
  const note = (k, volume = 0.3, rate = 1) => play('range-up', { volume, rate: rate * [1, 1.26, 1.5][k], delay: 0.1, pan: 0 });
  function story(dt) {
    st.t += dt;
    if (!S.play) return;
    const p = st.phase, beats = C.b - st.from;
    if (p === 'wheels') {
      if (st.t > 0.8) G.hint('beat', true);
      if (wheels() < 3) G.hintDone('beat');
      st.danger = clamp(C.n > 0 ? 0.4 + 0.6 * C.n / STEPS : 0.4 * C.b / FREE, 0, 1);
      if (!wheels() && calm()) { go('weights'); G.checkpoint(1); G.hint('weights', true); play('horn', { volume: 0.5, rate: 0.6 }); }
      else if (C.n >= STEPS) lose('lamps');
    } else if (p === 'weights') {
      if (weights() < 3) G.hintDone('weights');
      st.danger = clamp(0.2 + 0.8 * C.n / STEPS, 0, 1);
      if (!weights() && calm()) { go('run'); play('horn', { volume: 0.6, rate: 0.5 }); }
      else if (C.n >= STEPS) lose('lamps');
    } else if (p === 'run') {
      if (S.sc === 0 && S.bullets < G.hand.clip && S.reload < 0 && !G.gun.shot.on) G.gun.key('reload', true);      // nothing to hit now: the rifle is loaded
      if (C.n >= STEPS && beats > 1) { strike(); }
    } else if (p === 'pendulum') {
      if (beats > 1) G.hint('pendulum', true);
      if (C.shells < 3) G.hintDone('pendulum');
      st.danger = clamp(0.25 + 0.75 * st.stroke / STROKES, 0, 1);
      if (st.stroke > STROKES) lose('midnight');
    }
  }
  function strike() {
    // it stands. From here on the twelve strokes count
    C.b = Math.ceil(C.b / 4) * 4 - 1.2; go('pendulum'); st.stroke = 0; st.amp = info.amp; C.n = STEPS + 0.5;
    G.checkpoint(2);
  }
  function lose(why) {
    if (st.phase === 'lost') return;
    go('lost'); st.want = -200;
    play('horn', { volume: 0.7, rate: 0.55 }); play('collapse', { volume: 0.5, rate: 1.4 });
    G.fail(why);
  }

  // ================================================================ the clock at work
  let was = 0;
  function onBeat(b) {
    // the tick is what everybody plays by: heard, seen in the pendulum, felt in the step
    const p = st.phase, bar = ((b % 4) + 4) % 4, live = p !== 'attract' && st.fallen < 0;
    if (S.cam !== 'film') place.puff();
    if (live) play('bolt', { volume: S.cam === 'eye' ? 0.20 : 0.12, rate: bar ? 0.62 : 0.5, pan: 0 });
    if (p === 'wheels') { const k = C.order[bar]; if (k != null && C.wheel[k]) note(k, 0.26); }
    if (p === 'pendulum' && bar === 0) {
      st.stroke++;
      if (st.stroke <= STROKES) {
        const q = K.world(V3.set(0, 330, 0), A1); play('range-gong', { volume: 0.9, rate: 0.55, delay: 0.1 }); fx.shock(q, 0.02); C.tollV = 1; place.toll();
        st.want = lerp(1500, 70, (st.stroke / STROKES) ** 0.8);
      }
    }
  }
  function thud(i) { const [s, f] = [[-1, -1], [1, -1], [-1, 1], [1, 1]][i], [x, z] = footAt(Math.round(C.n), s, f), y = street(x, z); fx.dust(x, y, z, 8, 7, 1, STONE); play('crash', { volume: 0.55, rate: 0.62 + R() * 0.06, delay: G.later(V3.set(x, y, z)) * 0.5, pan: G.pan(V3) }); G.kick(0.35, 0.15); if (i < 2) place.shake(V4.set(x, y, z), 0.3); }
  function machine(w) {
    const p = st.phase, db = w * bpm();
    C.b += db;
    if (Math.floor(C.b) !== was) { was = Math.floor(C.b); onBeat(was); }
    C.spin += w * 0.5; if (p === 'wheels' || p === 'weights' || p === 'run') C.hour = Math.min(12 - STROKES / 60, C.hour + w * 0.0009); else if (p === 'pendulum') C.hour = damp(C.hour, 12 - Math.max(STROKES - st.stroke, 0) / 60, 6, w);
    for (let k = 0; k < 3; k++) if (C.wheel[k]) C.door[k] = p === 'wheels' ? K.openAt(k, C.b) : 0;
    // feet: one after the other tears itself out of the ground, then it walks
    if (p === 'wheels' && C.n <= 0) for (let i = 0; i < 4; i++) if (!C.torn[i] && C.b > FREE * (i + 1) / 4 - 0.1) { C.torn[i] = 1; const f = K.foot(i, 0, V3).clone(); fx.dust(f.x, f.y, f.z, 14, 8, 1.4, STONE); fx.debris([3, 4, 3], 40, f, vec(0, 16, 4), 18, 1.6, 9); play('collapse', { volume: 0.45, rate: 1.7, delay: G.later(f) * 0.5 }); jolt(1.5); }
    const walk = p === 'weights' || p === 'wheels' && C.b > FREE ? 1 / STEP : p === 'run' ? 1.15 : 0;
    if (walk && C.n < STEPS) { const n0 = Math.floor(C.n); C.n = Math.min(STEPS, C.n + db * walk); if (Math.floor(C.n) !== n0) { const a = (Math.floor(C.n) - 1) & 1; for (let i = 0; i < 4; i++) if ((i === 0 || i === 3 ? 0 : 1) === a) thud(i); crossing(); } }
    C.amp = damp(C.amp, p === 'pendulum' ? st.amp : p === 'run' ? 0.36 : st.fallen >= 0 ? 0 : 0.14, 0.9, w);
    C.catch = damp(C.catch, p === 'pendulum' ? 1 : 0, 2.5, w); C.arms = damp(C.arms, p === 'pendulum' || p === 'run' && C.n > STEPS - 3 ? 1.001 : 0, 2.2, w); if (C.arms > 1) C.arms = 1;
    // shaken by hits
    st.shake = damp(st.shake || 0, 0, 1.6, w); if (st.fallen < 0) { C.lean = 0.018 * st.shake * Math.sin(S.w * 9); C.tip = 0.012 * st.shake * Math.sin(S.w * 7 + 1); }
    if (C.tollV) { C.tollT = (C.tollT || 0) + w; C.toll = 0.34 * Math.sin(C.tollT * 3.2) * Math.exp(-C.tollT * 0.5); if (C.tollT > 6) C.tollV = C.tollT = 0; }
    st.reach = damp(st.reach, st.want, st.phase === 'quiet' ? 0.7 : 1.4, w); place.reach = st.reach;
  }
  /** the old bridge of the high rail stands in its way */
  let broken = false;
  function crossing() { if (broken || C.n < 8) return; broken = true; place.breakBridge?.(); const p = V3.set(C.x, 262, C.z).clone(); boom(p, 1.6); fx.debris([0, 0, 1, 0], 60, p, vec(4, 6, 16), 26, 2.4, 10); play('crash', { volume: 1, rate: 0.8 }); }

  // ================================================================ the end: the heart flies off through the moon, the giant staggers, goes to its knees, and its dial goes on shining at one minute to twelve
  const wk = { real: 0, t: 0, cut: 0, at: vec(), e: 1, said: 0, through: vec(), eye: vec() }, qt = { t: 0 }, look = vec(), eye = vec(), MOONWARD = vec();
  const TT = { moon: 1.15, slow: 1.5, stagger: 1.8, front: 4.4, hind: 5.8, last: 7.7, rest: 9.8 };      // seconds of the world after the hit
  function finish(p) {
    S.cam = 'film'; S.play = false; go('end'); G.finish(); st.fallen = 0; Object.assign(wk, { h0: C.hour, real: 0, t: 0, cut: 0, said: 0, e: Math.sin(K.swing(C.b)) > 0 ? 1 : -1 }); wk.at.copy(p);
    C.gone.add('shell2'); wk.rod = letGo('rod', vec(wk.e * 26, 34, -10), vec(0, 0, wk.e * 1.5), vec(6, 50, 2)); wk.bob = vec(0, info.pivot[1] - info.rod, info.pivot[2]).sub(wk.rod.c);
    // where the hole in the bob will be when the world almost stands still: the camera waits there, in one line with the moon
    MOONWARD.copy(place.L.uMoon.value); const g = { p: wk.rod.p.clone(), q: wk.rod.q.clone(), v: wk.rod.v.clone(), w: wk.rod.w.clone() }; for (let i = 0; i < TT.moon * 60; i++) { g.v.y -= 9.81 / 60; g.p.addScaledVector(g.v, 1 / 60); g.w.multiplyScalar(Math.exp(-0.25 / 60)); const a = g.w.length(); g.q.premultiply(Q1.setFromAxisAngle(V3.copy(g.w).divideScalar(a), a / 60)); } wk.through.copy(wk.bob).applyQuaternion(g.q).add(g.p);
    play('cable', { volume: 1 }); play('groan', { volume: 0.9, rate: 0.8 }); place.startle(p);
  }
  const cue = (n, t, f) => { if (wk.said === n && wk.t >= t) { wk.said++; f(); } };
  const thump = (z, k) => { for (const e of [-1, 1]) { K.world(V3.set(e * 66, 4, z), A1); const y = street(A1.x, A1.z); fx.dust(A1.x, y, A1.z, 18 * k, 13, 0.9, STONE); fx.debris([3, 4, 3], 30 * k, A1.setY(y + 2), vec(0, 14, 6), 20, 1.6, 9); } play('crash', { volume: 1, rate: 0.5 }); play('collapse', { volume: 0.7, rate: 1.2 }); G.kick(2.4 * k, 0.9); place.shake(A1, 1.6 * k); };
  function film(dt) {
    const w = dt * filmRate(), t = wk.t += w; wk.real += dt; st.fallen = t;
    const front = sstep(TT.front - 0.9, TT.front, t) ** 1.6, hind = sstep(TT.hind - 1.0, TT.hind, t) ** 1.6, rest = sstep(TT.last - 1.4, TT.last, t);
    // staggering: a step without a beat, each swing slower than the one before
    const sway = Math.exp(-Math.max(t - TT.stagger, 0) * 0.32) * sstep(0.2, 1.6, t) * (1 - front * 0.75);
    C.lean = 0.085 * sway * Math.sin((t - 0.4) * 1.9) * -wk.e; C.kneel = Math.max(front, hind);
    C.tip = 0.150 * front * (1 - hind * 0.92) + 0.030 * rest + 0.012 * Math.sin(t * 3.1) * (1 - rest) * front; C.sag = 38 * front + 38 * hind + 4 * rest;
    // the hands race, try to reach twelve, and stay where they are
    const run = clamp((t - 0.6) / 3.4, 0, 1); C.hour = t < 4 ? wk.h0 + (1 - (1 - run) ** 3) * (3 - (wk.h0 - 11) + 59 / 60 - 1 + 0) % 12 : 11 + 59 / 60 + (t > TT.rest - 1.6 ? 0.0052 * Math.max(0, Math.sin((t - TT.rest + 1.6) * 3.6)) * Math.exp(-(t - TT.rest + 1.6) * 0.9) : 0);
    C.toll = 0.30 * Math.sin(t * 2.7) * Math.exp(-t * 0.16); C.arms = 1 - sstep(1.0, 3.2, t) * 0.55;
    let n = 0;
    cue(n++, 0.9, () => play('range-gong', { volume: 0.7, rate: 0.7 }));
    cue(n++, 2.0, () => { play('range-gong', { volume: 0.6, rate: 0.5 }); play('groan', { volume: 1, rate: 0.62 }); });
    cue(n++, 3.1, () => play('range-gong', { volume: 0.5, rate: 0.62 }));
    cue(n++, TT.front - 0.1, () => thump(54, 1)); cue(n++, TT.hind - 0.1, () => thump(-54, 0.9));
    cue(n++, TT.last, () => { fx.dust(C.x, street(C.x, C.z), C.z, 40, 20, 1, STONE); play('crash', { volume: 0.8, rate: 0.42 }); G.kick(1.4, 0.4); st.want = 1500; });
    cue(n++, TT.last + 0.6, () => { for (const k of [0, 1, 2]) { K.world(V3.set(info.wheels[k][0], info.wheels[k][1], 24), A1, 1); for (let i = 0; i < 10; i++) fx.blow(A1.x, A1.y, A1.z, (R() - 0.5) * 6, 2 + R() * 4, 12 + R() * 10, 3, 8, 3, [0.62, 0.64, 0.68], { alpha: 0.7, rise: 4 }); } play('slide', { volume: 0.4, rate: 1.8 }); });
    cue(n++, TT.rest, () => play('range-gong', { volume: 0.8, rate: 0.42 }));
    filmCam(t);
    if (t > TT.rest + 0.4) { S.cam = 'quiet'; go('quiet'); qt.t = 0; S.kick = S.kickV = 0; C.hour = 11 + 59 / 60; }
  }
  /** four pictures: the heart in the moon, the stagger, the knees seen from the street, the dial */
  function filmCam(t) {
    const tall = core.view.tall; cam.up.set(0, 1, 0);
    if (t < 1.65) {      // right before the moon, looking along its light
      wk.cut = 0; cam.position.copy(wk.through).addScaledVector(MOONWARD, -138); look.copy(wk.through); cam.fov = (tall ? 34 : 24) - 5 * sstep(0, TT.moon, t);
    } else if (t < TT.front - 0.7) {
      wk.cut = 1; const u = t - 1.65; cam.position.set(C.x - 215 + u * 12, 330 + u * 8, C.z + 245); K.world(V3.set(0, 236, 0), look, 2); cam.fov = tall ? 66 : 46;
    } else if (t < TT.last + 0.5) {      // down in the street, where it comes down
      wk.cut = 2; const u = t - TT.front; cam.position.set(-60 + u * 2, 262 + Math.max(0, u) * 3, -330 + u * 2); K.world(V3.set(0, 200, 0), look, 1); look.y = lerp(look.y, 330, 0.62); cam.fov = tall ? 74 : 58;
    } else { wk.cut = 3; const u = t - TT.last; K.world(V3.set(0, 282, 26), look, 3); cam.position.copy(look).add(V3.set(-96 + u * 6, 14, 118 - u * 7)); cam.fov = tall ? 48 : 36; }
    const s = G.reduced ? 0 : Math.min(1, Math.abs(S.kick) * 0.35); cam.position.x += Math.sin(t * 71) * s; cam.position.y += Math.sin(t * 83 + 1) * s; cam.lookAt(look);
  }
  const filmRate = () => S.cam === 'film' ? (wk.t < 1.65 ? 0.15 + 0.85 * sstep(0.03, 0.42, Math.abs(wk.t - TT.moon)) : 1) : 1;
  /** the moon stands behind the dial once more, and the lamps come back street by street */
  function quiet(dt) {
    qt.t += dt; const u = qt.t; K.world(V3.set(0, 282, 25), look, 3); const D = 285 - 40 * sstep(0, 14, u); cam.position.copy(look).addScaledVector(MOONWARD.copy(place.L.uMoon.value), -D); cam.position.x += Math.sin(u * 0.10) * 2.5; cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = core.view.tall ? 56 : 40;
    if (u > 1.2) G.end();
  }
  function attract(dt) { st.t += dt; const a = Math.sin(st.t * 0.05); cam.position.set(-26 + a * 10, 436, -150); cam.up.set(0, 1, 0); cam.lookAt(look.set(-100, 452, -772)); cam.fov = core.view.tall ? 54 : 44; G.aside(); }

  return {
    id: 'c13', own, targets, st, K, C, wk, light: 'midnight', help: 1.2, windMarks: 0, pause: 0.7, bells,
    get cut() { return { n: wk.cut, seconds: wk.real }; }, get danger() { return st.danger; }, get stage() { return st.phase === 'run' ? 'pendulum' : st.phase; },
    count(s) { const p = st.phase; s.targets = 3; s.targetsLeft = st.fallen >= 0 ? 0 : p === 'wheels' ? wheels() : p === 'weights' ? weights() : C.shells; },
    wind: (w) => -1.1 + Math.sin(w * 0.17) * 1.0, slowmo: () => 1, pulse: () => 0, filmRate, hit, blocked, story, aimTargets,
    ride: (t) => t.kind === 'wheel' && wheels() === 1 || t.kind === 'weight' && weights() === 1 ? SHORT : null,
    /** which target the autoplay pilot takes: only what is about to open */
    pick: () => targets.filter((t) => t.on && !t.hidden).sort((a, b) => a.rank - b.rank)[0],
    move(w) { machine(w); K.stand(); looseStep(w); for (const b of bells) b.step(w); },
    begin(n) {
      K.reset(); loose.length = 0; broken = n > 1; if (n < 2) place.mendBridge?.(); else place.breakBridge?.(true);
      Object.assign(st, { phase: ['wheels', 'weights', 'pendulum'][n], t: 0, danger: 0, fallen: -1, stroke: 0, from: 0, reach: 1600, want: 1600, shake: 0, amp: info.amp });
      C.order = FLIP ? [2, 0, -1, 1] : [0, 1, 2]; C.hold = FLIP ? 0.72 : 1; C.hour = [11.75, 11.78, 12 - STROKES / 60][n]; C.b = [-3.4, 0, -1.2][n]; was = Math.floor(C.b);
      if (n) C.wheel.fill(false); if (n > 1) { C.weight.fill(false); C.n = STEPS + 0.5; C.limp = 1; C.amp = info.amp; C.catch = 1; C.arms = 0.4; } if (n) C.torn.fill(1);
      place.reach = 1600; place.beat = () => C.b; K.stand();
      for (const b of bells) b.reset(n > 0);
    },
    remember() {},
    frame() { const tall = core.view.tall, y = G.gun.yawOf(V3.set(C.x, 400, C.z)), p = st.phase; return { y: y * (tall ? 1 : 0.7) + (tall ? 0.03 : 0.05), p: (p === 'pendulum' ? -4 : p === 'weights' ? -2.5 : -0.5) * RAD }; },
    film, quiet, attract, opening: { get from() { K.world(V3.set(0, 282, 25), look, 3); wk.eye.copy(look).addScaledVector(place.L.uMoon.value, -74 - 20 * sstep(0, 1.9, S.it)); return wk.eye.toArray(); }, get look() { return K.world(V3.set(0, 282, 25), look, 3).toArray(); } },
    lamps(glow) {
      const p = st.phase, c = S.sc > 0.5 ? 0.6 : 1;
      // three lamps count in: amber, and when it is open all three are white
      const row = (at, left, open) => { for (let j = 0; j < 3; j++) { const lit = open || left <= 3 - j; if (!lit) continue; const q = at(j); open ? glow(q, 4.2, 2.6 * c, 3.0 * c, 2.8 * c, 2) : glow(q, 3.6, 3.0 * c, 1.15 * c, 0.16 * c, 2); } };
      if (p === 'wheels') for (let k = 0; k < 3; k++) if (C.wheel[k]) row((j) => K.world(V3.set(...info.lamps[k][j]), A1, k < 2 ? 1 : 2), K.wait(k, C.b), K.openAt(k, C.b) > 0.3);
      if (p === 'weights') for (let k = 0; k < 3; k++) if (C.weight[k] && (k < 2 || !side())) row((j) => K.world(k < 2 ? V3.set((k ? 35 : -35) + (j - 1) * 3.4, 221.4 - Math.abs(j - 1) * 0.8, 6) : V3.set((j - 1) * 4.4, 68.6 + (1 - Math.abs(j - 1)), 7), A1), K.until(k, C.b), K.free(k, C.b) > 0.5);
      if (p === 'pendulum' && C.arms > 0.9) for (const e of [0, 1]) row((j) => K.world(V3.copy(REST[e]).add(V4.set((j - 1) * 5, 18 - Math.abs(j - 1), 0)), A1), K.due(e, C.b), K.side(C.b) === e);
      if (p === 'pendulum' || p === 'run') { heartAt(C.b, A1); const k = K.side(C.b) >= 0 ? 1 : 0.4; glow(A1, 15, 3.0 * k * c, 0.8 * k * c, 0.12 * k, 6); }
      if (!C.gone.has('spire')) { K.world(V3.set(0, 427, 0), A1, 5); glow(A1, 10, 1.6, 0.5, 0.08, 4); }
    },
    look(visible) {
      const p = st.phase, w = (i, at, k, reach, c) => place.spot(i, K.world(at, A1, k), reach, 2.6 * c, 1.7 * c, 0.85 * c), off = (i) => place.spot(i, A1.set(0, -9999, 0), 1, 0, 0, 0);
      for (let i = 0; i < 6; i++) off(i);
      if (p === 'pendulum' || p === 'run' || st.fallen >= 0) { for (const e of [0, 1]) if (C.arms > 0.5) w(e, V4.copy(REST[e]).add(V3.set(0, 17, 16)), 0, 60, 0.9); heartAt(C.b, A1); if (C.shells) place.spot(2, A1.add(V3.set(0, 0, 9)), 46, 3.0, 1.3, 0.4); w(3, V4.set(0, 152, 62), 0, 90, 0.5); w(4, V4.set(0, 250, 70), 2, 120, 0.35); }
      else { info.wheels.forEach(([x, y], k) => { w(k, V4.set(x, y + 4.5, 21.5), k < 2 ? 1 : 2, 24, 0.9); }); for (const k of [0, 1]) w(3 + k, V4.set(k ? 35 : -35, 226, 18), 0, 46, p === 'weights' ? 1.0 : 0.5); w(5, side() || p !== 'weights' ? V4.set(0, 150, 66) : V4.set(0, 72, 26), 0, side() || p !== 'weights' ? 86 : 44, 0.7); }
      K.look(G.gun.glass()); for (const b of bells) visible(b.mesh, true, 3, 0); },
    shadowAt(out) { K.world(V3.set(0, 210, 0), out); return 150; },
    sounds: () => ({}),
    dispose() { place.beat = null; own.dispose(); },
  };
}

