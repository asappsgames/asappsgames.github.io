// c15, the dam. Three parts, and in all of them the lake is the weapon.
// 1 "birds": iron woodpeckers hang on ropes before the dam and hammer; each blow makes the crack longer. The shackle on the back holds the rope. From the third on a shield covers it, except while the bird hammers.
// 2 "toads": the four sluices are torn open, the lake runs out, the village comes up. Toads hop along the old road with charges; nothing gets through their backs. A lever that is hit shuts its sluice for a while, and
//   the lake rises by a quarter. Over their pipes: then they turn over, and the lamp in the belly is open.
// 3 "auger": the other way round. The sluices are shut, a lever opens one for a while and the lake falls. When the auger is over the roofs, over the bank or over the road at that moment, it runs aground, stands on its
//   nose and shows its keel. Three hearts behind a turning ring. At last it charges at the dam: the golden weight opens the great gate, and the lake takes it over the crest.
// Files: valley/machines.bin (dev/canyon-sniper/valley/make_machines.py); the machines and how they move are in dam-machines.js.
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { WATERY, createDamMachines } from './dam-machines.js';
import { SHORT } from './flight.js';
import { FULL } from './valley-lake.js';
import { createSluices } from './sluices.js';
import { createBreach } from './valley-breach.js';

const HOLD = 12.5;      // seconds a lever holds before it goes back
export function createDam(G, { machines: pack }) {
  const { S, fx, core, play, R, cam, place } = G, own = core.scope(), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V = vec(), V2 = vec(), A1 = vec(), { lake, built } = place, K = built.dam;
  const M = createDamMachines(G, own, pack), { birds, toads, auger } = M, st = { phase: 'attract', t: 0, danger: 0, slow: 0, crack: 0, blown: 0, sunk: 0, late: 0, end: -1, attract: 0, pull: 0, bored: 0, clear: 0 };
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o }), clear = () => !G.flight.fl.on && G.flight.fl.after < 0, later = (p) => G.later(p) * 0.45;

  // the hard shot: levers fall back sooner, only one woodpecker without a shield, the toads close behind each other, a quicker auger
  const FLIP = !!G.level.flip, sluices = createSluices(G, { hold: FLIP ? 11 : HOLD, later }), { gates, opened, settle } = sluices, allGates = sluices.all;

  // ================================================================ what can be shot
  const tBird = birds.map((b, k) => target({ kind: 'shackle', b, r: 2.4, view: 19, rank: 1 + k * 0.1, rate: 1.15, worth: 100, slow: 1.3, guard: (T) => b.armed && b.cover > 0.45 && !(b.st === 'swing' && b.t + T > b.dur + 0.15) || b.armed && b.st === 'hammer' && b.t + T > 1.6 + 0.25 * (b.i % 3) }));
  const tLever = sluices.targets;
  const tBelly = toads.map((t, k) => target({ kind: 'belly', t, r: 2.6, view: 20, rank: 0.6 + k * 0.1, rate: 0.8, worth: 170, slow: 1.4 }));
  const tHeart = auger.hearts.map((h, k) => target({ kind: 'heart', h, r: 1.75, view: 20.2, rank: 0.4 + k * 0.05, rate: 0.7, worth: 190, ring: 0.8, slow: 1.6, guard: (T) => !M.open(h, T) }));
  const tWeight = target({ kind: 'weight', r: 5.4, view: 34, rank: 0.3, rate: 0.6, worth: 260, ring: 0.8, slow: 1.6, sound: 'bell' });
  // golden bells: on a ledge at the left, at the right end of the gallery, and on the village square, where only an empty lake shows it
  const BELLS = [place.shelf(-276, -224), built.bellOn(25.6), [-16, lake.floor(-16, -440) + 3.9, -440]], bells = BELLS.map((p, i) => G.bell(own, p, i)), wetBells = () => { for (const b of bells) if (b.target.pos.y < lake.level + 0.4) b.target.on = false; };
  const targets = [...tBird, ...tLever, ...tBelly, ...tHeart, tWeight, ...bells.map((b) => b.target)];
  function aimTargets() {
    const p = st.phase, play_ = S.play;
    for (const t of tBird) { t.on = play_ && p === 'birds' && t.b.on && (t.b.st === 'hammer' || t.b.st === 'swing'); if (t.on) { V.copy(t.pos); t.b.at(M.info.bird.eye, t.pos); if (t.was) t.vel.copy(t.pos).sub(V).multiplyScalar(1 / Math.max(S.dw || 1 / 60, 1e-3)).clampLength(0, 26); t.was = true; } else t.was = false; }
    sluices.aim(play_ && (p === 'toads' || p === 'auger'));
    for (const t of tBelly) { t.on = play_ && t.t.on && t.t.st === 'float' && t.t.t > 0.7 && !t.t.dead; if (t.on) { t.t.at([0, -0.2, -0.4], t.pos); t.vel.set(0.5, 0, 0); } }
    for (const t of tHeart) { t.on = play_ && p === 'auger' && auger.on && auger.st === 'stuck' && auger.t > 0.9 && !t.h.off; if (t.on) auger.at([t.h.at[0], t.h.at[1] - 1.1, t.h.at[2]], t.pos); }
    tWeight.on = play_ && p === 'auger' && auger.st === 'mad'; tWeight.pos.copy(built.weight.at).setY(K.top - 0.5);
  }

  // ================================================================ hits
  const chips = (p, v, k = 1) => { fx.burst(p, v, { n: 50, speed: 26 * Math.sqrt(k), size: 0.09, fire: Math.round(4 * k), scale: 0.9 * k, dark: Math.round(k) }); fx.debris([0, 1, 2], 14, p, v, 18, 0.8 * k, 9); fx.flash(p.x, p.y, p.z, 50 * k, [9, 5, 1.8]); };
  const PECKER = { heart: ['stone', 'wings', 'skip'], side: ['wings'], top: ['skip'], low: ['stone'] }, TOAD = { heart: ['fizz', 'rocket'], side: ['spin'], top: ['rocket'], low: ['fizz'] };
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    const p = t.pos.clone(), D = G.deaths;
    if (t.kind === 'shackle') {
      const b = t.b, way = D ? D.way('pecker', PECKER, t) : 'stone'; chips(p, V.set(0, 0, 0), 0.9); M.drop(b, way, D ? D.side(t) : 1); play('cable', { volume: 0.8, rate: 1.1, delay: later(p), pan: G.pan(p) });
      if (way === 'wings') D?.trail(() => b.st === 'fall' ? V2.copy(b.p) : null, { how: 'smoke', sec: 6, k: 0.8 });
      if (birds.some((q) => q.on && q.st === 'fall' && q !== b)) G.bonus('chain', 1);
      return;
    }
    if (t.kind === 'lever') {
      sluices.hit(t.g, p); G.hintDone(st.phase === 'toads' ? 'flood' : 'plug');
      return;
    }
    if (t.kind === 'belly') {
      const T = t.t, way = D ? D.way('toad', TOAD, t) : 'fizz'; T.dead = true; st.sunk++; G.hintDone('belly'); chips(p, V.set(0, 9, 0), 1.0); G.kick(3, 1); play('burst', { volume: 0.9, delay: later(p), pan: G.pan(p) });
      const drowned = toads.filter((q) => q.dead && S.w - (q.diedAt ?? -99) < 9).length; T.diedAt = S.w; if (drowned) G.bonus('chain', drowned);
      if (way === 'rocket') { T.st = 'flies'; T.v = vec((R() - 0.5) * 8, 46, -12); T.w_ = 2.4; D?.trail(() => T.st === 'flies' ? V2.copy(T.p) : null, { how: 'fire', sec: 5, k: 2 }); }
      else if (way === 'spin') { T.st = 'flies'; T.v = vec((D ? D.side(t) : 1) * 24, 13, 4); T.w_ = 7; T.skips = 2; }
      else { T.st = 'sunk'; T.t = 0; D?.jet(() => T.st === 'sunk' ? V2.copy(T.p).setY(T.p.y + 3) : null, vec(0.2, 1, 0), { sec: 1.2, k: 1.4, speed: 34 }); }
      D?.after(way === 'rocket' ? 0.1 : 0.4, () => { const q = V2.copy(T.p); chips(q.clone(), V.set(0, 14, 0), 1.2); place.splash(q, 2.2); });
      return;
    }
    if (t.kind === 'heart') {
      t.h.off = true; st.slowT = 0; chips(p, V.set(0, 0, 6), 1.1); G.kick(3.5, -1); play('burst', { volume: 1, rate: 0.9, delay: later(p) }); play('groan', { volume: 0.8, rate: 0.7, delay: later(p) + 0.2 }); G.deaths?.jet(() => auger.on ? auger.at(t.h.at, V2) : null, vec(t.h.at[0] < 0 ? -1 : 1, 0.7, -0.3), { sec: 1.3, k: 1.1, fire: true });      /* to the side: the other hearts must stay in sight */ auger.lasts = Math.max(auger.lasts, auger.t + 2.2);
      const left = auger.hearts.filter((h) => !h.off).length; auger.speed = [27, 26, 23.5, 21][left] + (FLIP ? 3 : 0);
      if (!left) { G.deaths?.after(1.4, () => { auger.go = true; }); st.mad = 2.6; }
      return;
    }
    if (t.kind === 'weight') startEnd();
  }
  // a toad that is thrown: once it has hit the water often enough it stays there
  function flies(w) {
    for (const T of toads) if (T.on && T.st === 'flies') { T.v.y -= 14 * w; T.p.addScaledVector(T.v, w); T.pitch += T.w_ * w; T.roll += T.w_ * 0.4 * w; M.toadPose(T, w); if (T.p.y < lake.level && T.v.y < 0) { place.splash(V.copy(T.p), 3); play('wave', { volume: 0.9, delay: later(T.p), pan: G.pan(T.p) }); if (T.skips-- > 0) { T.v.y = 12; T.v.x *= 0.7; } else { T.st = 'sunk'; T.t = 0; } } }
  }
  /** wood, stone and brass turn a bullet away. When it was the back of a toad, somebody says what is open instead */
  function blocked() {}

  // ================================================================ what they do to the dam
  M.crack = (b) => { st.crack = Math.min(1, st.crack + 0.0021); };
  M.fuse = (t) => {
    // five seconds at the door, then its charge goes off: everybody can still flood it
    if (t.t < 5.2) { if (Math.floor(t.t * 4) !== Math.floor((t.t - 1 / 60) * 4)) fx.flash(t.p.x, t.p.y + 12, t.p.z, 26, [9, 2, 0.6]); return; }
    const p = V2.copy(t.p).setY(t.p.y + 9).clone(); st.blown++; fx.burst(p, V.set(0, 4, 6), { n: 120, speed: 46, size: 0.14, fire: 14, scale: 2.4, dark: 8 }); fx.debris([3, 2], 18, p, V.set(0, 5, 16), 26, 1.6, 10); fx.flash(p.x, p.y, p.z, 260, [12, 6, 2]); fx.shock(p, 0.7); G.kick(9, 4); play('burst', { volume: 1, rate: 0.7, delay: later(p) }); place.splash(p.setY(lake.level), 4); st.crack = Math.min(1, st.crack + 0.36);
    t.st = 'wake'; t.t = 0; t.s = 0; t.on = true;      // the next one is already on its way
  };
  M.bore = (w, p) => { st.crack = Math.min(1, st.crack + 0.034 * w); st.bored += w; for (let i = 0; i < 3; i++) if (R() < w * 40) fx.spark(p.x + (R() - 0.5) * 9, p.y + (R() - 0.5) * 9, p.z + 2, (R() - 0.5) * 46, R() * 30, 14 + R() * 32, 0.7 + R() * 0.9, 0.15); if (R() < w * 26) { fx.blow(p.x + (R() - 0.5) * 10, p.y + (R() - 0.5) * 8, p.z + 3, (R() - 0.5) * 12, 3 + R() * 6, 8 + R() * 10, 2, 5, 2, [0.36, 0.35, 0.32], { alpha: 0.7 }); fx.scrap(3, p.x, p.y, p.z + 2, (R() - 0.5) * 34, 6 + R() * 16, 12 + R() * 22, 1.0 + R() * 1.6, 6); if (R() < 0.3) lake.ring(p.x + (R() - 0.5) * 60, p.z + 20 + R() * 40, 0.4); } if (Math.floor(st.bored * 5) !== Math.floor((st.bored - w) * 5)) { G.kick(0.5, 0); place.voice.say('valley-peck', { volume: 0.5, rate: 0.6 + R() * 0.2, delay: later(p) }); } };
  M.aground = (q) => { G.kick(3, 2); place.voice.say('valley-aground', { volume: 1, delay: later(auger.p) }); G.hintDone('plug'); G.hint('keel'); for (let i = 0; i < 16; i++) fx.blow(auger.p.x + (R() - 0.5) * 34, q.y, auger.p.z + (R() - 0.5) * 34, (R() - 0.5) * 10, 3 + R() * 9, (R() - 0.5) * 10, 2.4, 6, 2.6, q.id === 'roofs' ? [0.22, 0.13, 0.10] : [0.17, 0.17, 0.12], { alpha: 0.8 }); fx.debris([3, 4], 16, V.set(auger.p.x, q.y, auger.p.z), V2.set(0, 6, 0), 20, 1.4, 9); };

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; st.late = 0; };
  const alive = () => birds.filter((b) => b.on && (b.st === 'hammer' || b.st === 'swing')).length;
  function startBirds() { birds.forEach((b, i) => { Object.assign(b, { on: true, st: 'swing', t: -0.2 * i, dur: 1.6, side: 1.4, sideTo: 0, armed: FLIP ? i !== 2 : i % 5 === 1 || i === 3 || i === 4, cover: 1 }); M.hang(b); }); }
  function startToads(quick) { allGates(false, true); lake.set(quick ? 392 : FULL); gates.forEach((g, i) => { g.pop = quick ? 0.1 : 0.5 + i * 0.55; }); toads.forEach((t, i) => Object.assign(t, { on: false, st: 'off', dead: false, s: i === 0 ? 34 : 0, wait: (quick ? 5 : 10.5) + i * (FLIP ? 6.8 : 8.5) })); }
  function startAuger() { allGates(false, false); if (lake.level < FULL - 1) lake.to(FULL, 6); Object.assign(auger, { on: true, st: 'come', way: M.comes, s: 0, t: 0, speed: FLIP ? 24 : 21, v: 14, tip: 0, yaw: -Math.PI / 2 }); M.comes.c.getPointAt(0, auger.p); auger.p.y = lake.level; }
  function story(dt) {
    st.t += dt; const flow = dt * S.flow;
    st.slow = damp(st.slow, st.phase === 'auger' && (auger.st === 'stuck' || auger.st === 'mad' && auger.p.z < -640) || st.phase === 'toads' && toads.some((t) => t.st === 'float') ? 1 : 0, 3, dt);
    built.uni.uCrack.value = damp(built.uni.uCrack.value, st.crack, 3, dt);
    if (!S.play) return;
    if (st.phase === 'birds') {
      if (st.t > 1.4) G.hint('shackle'); if (alive() < 5) G.hintDone('shackle'); st.danger = clamp(st.crack / 0.94, 0, 1); if (st.crack >= 0.95) return lose('crack');
      M.loud = birds.find((b) => b.st === 'hammer')?.i ?? 0;
      if (!alive() && clear() && (st.late += dt) > 1.6) { go('toads'); st.crack = Math.min(st.crack, 0.42); G.checkpoint(1); startToads(); play('horn', { volume: 0.7, rate: 0.7 }); }
    } else if (st.phase === 'toads') {
      gates.forEach((g) => { if (g.pop > 0 && (g.pop -= dt) <= 0) { g.pop = 0; g.o.set(true); settle(9); const p = g.o.mouth; lake.ring(p.x, p.z, 1.8); lake.flow(p.x, p.z + 6, 1); fx.burst(V.copy(p).setY(lake.level + 3).clone(), V2.set(0, 6, 9), { n: 60, speed: 30, size: 0.1, fire: 7, scale: 1.5, dark: 3 }); G.kick(3, 1); play('burst', { volume: 0.6, rate: 0.9, delay: later(p) }); place.voice.say('valley-gush', { volume: 0.7, delay: later(p) + 0.1, pan: G.pan(p) }); } });
      for (const t of toads) if (!t.on && !t.dead && (t.wait -= flow) < 0 && lake.level < 389) { Object.assign(t, { on: true, st: 'wake', t: 0, under: 0, roll: 0, pitch: 0 }); place.voice.say('valley-toad', { volume: 0.5, rate: 0.85, delay: later(t.p) }); }
      const out = toads.filter((t) => t.on && !t.dead), far = out.reduce((m, t) => Math.max(m, t.s / M.LEN), 0); if (out.some((t) => t.s > 60 && (t.st === 'sit' || t.st === 'hop')) && !gates.some((g) => g.hold > 0)) G.hint('flood'); if (toads.some((t) => t.st === 'float' && !t.dead)) G.hint('belly');
      st.danger = clamp(st.blown * 0.4 + far * 0.55, 0, 1); if (st.blown >= 2) return lose('blown');
      if (st.sunk >= 3 && clear() && !toads.some((t) => t.st === 'flies') && (st.late += dt) > 2.0) { go('auger'); G.checkpoint(2); startAuger(); play('horn', { volume: 0.9, rate: 0.5 }); }
    } else if (st.phase === 'auger') {
      if (st.t > 5 && auger.st === 'round') G.hint('plug'); st.danger = clamp(0.15 + st.crack * 0.85, 0, 1); if (st.crack >= 1) return lose('crack');
      if (st.mad > 0 && auger.st !== 'stuck' && (st.mad -= dt) <= 0 || st.mad > 0 && (st.mad -= dt) < -2) { st.mad = 0; mad(); }
      if (auger.st === 'mad') { if (!st.beat) { st.beat = true; G.loop('heart', 0.8); } G.hint('gold'); st.danger = clamp(0.5 + 0.5 * auger.s / M.run.L, 0, 1); if (auger.p.z < -838) return lose('rammed'); }
    }
  }
  /** no heart left: straight at the dam, whatever the water does */
  function mad() { gates.forEach((g) => { g.hold = 0; g.o.set(false); }); settle(5); Object.assign(auger, { st: 'mad', t: 0, speed: 27, s: 0 }); let best = 1e9; for (let s = 0; s < M.run.L; s += 6) { M.run.c.getPointAt(s / M.run.L, V); const d = Math.hypot(V.x - auger.p.x, V.z - auger.p.z); if (d < best && V.z > -690) { best = d; auger.s = s; } } play('horn', { volume: 1, rate: 0.42 }); }
  function lose(why) { go('lost'); G.stopLoop('heart', 1); G.fail(why); }

  // ================================================================ lost: the crack runs through the wall, a cut into the gorge behind it, and the lake comes at us (losses.js calls this)
  const breach = createBreach(G, own, { built, lake }), gone = { t: 0, said: 0 };
  function lostShot(lost) {
    if (!lost) go('lost');      /* only the bullets are gone: then the machines win all the same */ const T0 = 1.12, on = (n, f) => { if (gone.said === n) { gone.said++; f(); } }, near = breach.at(-88, 440, 0), out = breach.mouth, into = breach.into, shake = G.losses.st; Object.assign(gone, { t: 0, said: 0 });
    const shot = (t, P, L) => {
      const tall = core.view.tall;
      if (t < T0) {
        on(0, () => { play('groan', { volume: 1, rate: 0.5 }); for (const g of gates) g.hold = 0; }); st.crack = Math.max(st.crack, 0.5 + 0.5 * sstep(0.25, 0.9, t)); built.uni.uCrack.value = Math.max(built.uni.uCrack.value, st.crack);
        if (t > 0.45) on(1, () => { play('crash', { volume: 1, rate: 0.6 }); fx.debris([3, 3], 18, V.copy(near), V2.set(4, 4, 20), 20, 2, 8); for (let i = 0; i < 16; i++) fx.blow(near.x + (R() - 0.5) * 44, near.y + (R() - 0.5) * 60, near.z + 4, (R() - 0.5) * 8, 4, 12 + R() * 14, 3, 9, 1.6, [0.40, 0.39, 0.36], { alpha: 0.75 }); });
        shake.shake = 1.5 * sstep(0.35, 0.95, t); P.set(near.x + (tall ? 34 : 58), near.y + 16, near.z + (tall ? 176 : 146) - 16 * t); L.set(near.x + 6, near.y + 4, near.z); return tall ? 60 : 50;
      }
      on(1, () => {}); on(2, () => { breach.start(); play('burst', { volume: 1, rate: 0.55 }); play('crash', { volume: 1, rate: 0.5 }); place.voice.say('valley-over', { volume: 1 }); place.voice.say('valley-gush', { volume: 1, rate: 0.7, delay: 0.2 }); }); if (t > 1.9) on(3, () => play('wave', { volume: 1, rate: 0.6 }));
      if (t > 2.45) { on(4, () => breach.pours()); const u = breach.st.t - 9; P.copy(out).addScaledVector(into, tall ? 350 : 232).setY(446).add(V.set(into.z * 44, 0, into.x * -44)); P.y += 0.8 * u; L.copy(out).setY(tall ? 462 : 462); shake.shake = 0.5 * Math.exp(-u); return tall ? 74 : 60; }
      const d = tall ? 196 : 176; P.copy(out).addScaledVector(into, d).setY(438).add(V.set(into.z * 26, 0, -into.x * 26)); L.copy(out).setY(tall ? 470 : 458); shake.shake = t < 1.5 ? 1.2 : 0.4 + 1.0 * sstep(1.9, 2.5, t) * sstep(3.2, 2.7, t); return tall ? 74 : 60;
    };
    shot.end = () => { breach.stop(); gone.said = 9; }; return shot;
  }

  // ================================================================ the end: over the crest, with the lake
  const spill = createSpill(own, K, lake), wk = { real: 0, t: 0, cut: -1, said: 0, eye: vec() }, look = vec(), once = (n, f) => { if (wk.said === n) { wk.said++; f(); } };
  function startEnd() {
    S.cam = 'film'; S.play = false; G.finish(); go('over'); st.end = 0; G.stopLoop('heart', 0.3); Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0 }); built.weight.fall = 0; built.weight.v = 0;
    // for the film it stands where the pull of the gate has it already
    auger.st = 'over'; auger.p.set(0, lake.level, Math.min(auger.p.z, -762)); if (auger.p.z < -790) auger.p.z = -790; auger.yaw = 0; auger.v = 22; auger.vy = 0; auger.pitch = 0; auger.tip = 0; wk.z = auger.p.z; if (lake.level < 404) { lake.set(405); auger.p.y = 405; }      /* the cut hides it: over the crest only goes a full lake */ chips(built.weight.at.clone(), V.set(0, 0, 4), 2); play('cable', { volume: 1, rate: 0.7 });
  }
  const rate = (r) => r < 0.9 ? 0.6 : 1, SILL = -871;
  function endStep(w) {
    const t = wk.t += w, W_ = built.weight, A = auger; st.end = t;
    // the weight falls on its lever, the great gate sinks into its bed, the lake leans towards it
    W_.v = (W_.v || 0) + 16 * w; W_.fall = Math.min(74, W_.fall + W_.v * w); if (W_.fall >= 74) once(1, () => { place.splash(V.set(0, lake.level, -864), 4); G.kick(6, 3); play('wave', { volume: 1, rate: 0.7 }); }); if (t > 0.05) once(0, () => play('groan', { volume: 1, rate: 0.55 }));
    built.drum.goal = t > 0.7 ? 1 : 0; st.pull = sstep(0.8, 3, t) * (1 - sstep(14, 20, t)); lake.flow(0, -856, st.pull * 1.4); spill.k = st.pull; if (t > 1.2 && lake.goal > 402) lake.to(401.5, 14);
    if (A.on) {
      const pull = sstep(1, 4, t); A.v = damp(A.v, 18 + 24 * pull, 1.4, w); A.t += w;
      if (A.p.z > SILL) { A.p.z -= A.v * w; A.p.x = damp(A.p.x, 0, 1.2, w); A.p.y = lake.at(A.p.x, A.p.z) - 2.6 * sstep(-800, SILL, A.p.z); A.yaw = damp(A.yaw, 0.10 * Math.sin(t * 1.3), 2, w); A.pitch = damp(A.pitch, -0.05 * pull, 2, w); }
      else { const over = SILL - A.p.z; if (!A.vy && over < 26) { A.p.z -= A.v * 0.72 * w; A.p.y = damp(A.p.y, lake.level - 3 - over * 0.12, 4, w); A.pitch = damp(A.pitch, -0.42 * sstep(4, 26, over), 3, w); } else { A.vy -= 16 * w; A.p.y += A.vy * w; A.p.z -= 15 * w; A.pitch -= 0.48 * w; A.bank = damp(A.bank, 0.4, 0.6, w); once(3, () => { place.voice.say('valley-over', { volume: 1 }); G.kick(5, -3); }); } once(2, () => { G.kick(7, 4); play('crash', { volume: 1, rate: 0.6 }); fx.debris([2, 0], 16, V.copy(A.p), V2.set(0, 8, -12), 22, 1.4, 9); }); }
      if (A.p.y < 306) { A.on = false; once(4, () => { play('burst', { volume: 0.9, rate: 0.5, delay: 0.15 }); G.kick(8, 2); }); for (let i = 0; i < 26; i++) fx.blow(A.p.x + (R() - 0.5) * 40, 306 + R() * 12, A.p.z + (R() - 0.5) * 40, (R() - 0.5) * 22, 22 + R() * 34, (R() - 0.5) * 22, 8, 16, 5 + R() * 3, [0.60, 0.66, 0.68], { alpha: 0.7, fall: 6, drag: 0.5 }); }
      if (R() < w * 30 && A.p.z < -800 && A.vy === 0) for (const s of [-15, 15]) { A.at([s, 0, -20 + R() * 40], V); fx.blow(V.x, V.y + 1, V.z, s * 0.4, 5 + R() * 8, -10, 2.2, 6, 1.7, WATERY, { alpha: 0.7, fall: 7 }); }
      M.augerPose(w);
    }
  }
  function film(dt) {
    const r = wk.real += dt, w = dt * rate(r), A = auger, tall = core.view.tall; endStep(w); let fov = 50, cut;
    if (r < 1.7) { cut = 1; cam.position.set(34, K.top - 10, -806); look.set(0, K.top - 14 - Math.min(built.weight.fall, 56) * 0.9, -864); fov = tall ? 64 : 50; }
    else if (A.on && A.p.z > SILL + 8) { cut = 2; const u = Math.min(r - 1.7, 6); cam.position.set(tall ? 132 : 96, tall ? 431 : 421 - u * 0.9, -782 - u * 3); look.lerp(V.set(A.p.x + 4, A.p.y + (tall ? 4 : 12), Math.max(A.p.z - 10, -858)), wk.cut === 2 ? 1 - Math.exp(-dt * 7) : 1); fov = tall ? 76 : 46; }
    else if (A.on) { cut = 3; cam.position.set(-52, 344, -1010); look.lerp(V.copy(A.p).setY(Math.max(A.p.y + 4, 330)), wk.cut === 3 ? 1 - Math.exp(-dt * 6) : 1); fov = tall ? 66 : 52; }
    else { cut = 3; fov = tall ? 66 : 52; wk.after = (wk.after || 0) + dt; if (wk.after > 0.75) { S.cam = 'quiet'; qt.t = 0; qt.fov = tall ? 66 : 56; cam.position.set(-70, 470, -560); look.set(0, 424, -880); fov = qt.fov; } }      // it is gone in the mist, a fountain comes up; then over the wall again, and there the rain stops
    wk.cut = cut; cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = fov;
    if (!G.reduced && cut > 1 && cut < 4) { const k = 0.0035; cam.rotation.x += Math.sin(r * 61) * k; cam.rotation.y += Math.sin(r * 73 + 1) * k; }
  }
  const qt = { t: 0, fov: 50 }, qp = vec(), ql = vec();
  function quiet(dt) {
    // the rain stops, the lid tears open, and there it stands
    const t = qt.t += dt, e = sstep(0.1, 5, t), tall = core.view.tall; if (t <= dt) { qp.copy(cam.position); ql.set(0, 0, -200).applyQuaternion(cam.quaternion).add(cam.position); }
    endStep(dt); st.clear = sstep(0.3, 5.0, t); place.blend('rain', 'clear', st.clear); place.sky_.uBow.value = sstep(0.55, 1, st.clear); if (t > 0.5) once(4, () => {}); if (t > 2.6 && !wk.rang) { wk.rang = true; built.ring(1); place.voice.say('valley-bell', { volume: 0.8 }); }
    const a = Math.sin(t * 0.05) * 14; cam.position.copy(qp).lerp(V.set(-104 + a, 446, -170), e); look.copy(ql).lerp(V.set(tall ? 30 : 60, tall ? 462 : 452, -880), sstep(0.1, 4.2, t)); cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = lerp(qt.fov, tall ? 62 : 50, e); if (t > 3.2 && !wk.told) { wk.told = true; G.end(); } G.aside(0.30);
  }
  function attract(dt) {
    st.attract += dt; const t = st.attract, tall = core.view.tall, a = Math.sin(t * 0.045);
    if (!birds.some((b) => b.on) && st.phase === 'attract') startBirds();
    // low over the water, past the church, towards the dam and back
    cam.position.set(-128 + a * 34, 424 + Math.sin(t * 0.06) * 5, -196 - a * 60); look.set(tall ? -10 : 34, tall ? 432 : 438, -620); cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = tall ? 60 : 46; G.aside(0.34);
  }

  // the first second: a woodpecker swings in on its rope, right past us, and strikes
  const opening = {
    on: false, hold: 1.25,
    begin(quick) { const b = birds[1]; opening.on = true; if (!quick) Object.assign(b, { st: 'swing', t: 0.62, dur: 1.15, side: 3.2, sideTo: 0.2 }); },
    end() { if (opening.on) st.crack = 0; opening.on = false; },      /* the blows of the first seconds do not count */
    hero(t, P, L) { const tall = core.view.tall, b = birds[1]; built.on(b.a + 1.6, b.p.y + 8.5, tall ? 37 : 31, P); P.x -= 2.0 * t; L.copy(b.p); L.y += tall ? 4 : 3; if (t < 0.5) L.x += 4 * (0.5 - t); return tall ? 60 : 52; },
  };

  const mission = {
    id: 'c15', own, targets, st, machines: M, gates, light: 'rain', help: 1.15, windMarks: 1, pause: 0.7, bells, blocked, get cut() { return { n: wk.cut, seconds: wk.real }; }, get danger() { return st.danger; }, get stage() { return st.phase; }, get bow() { return st.clear; },
    count(s) { const p = st.phase; if (p === 'birds') { s.targets = 5; s.targetsLeft = alive(); } else if (p === 'toads') { s.targets = 3; s.targetsLeft = 3 - Math.min(3, st.sunk); } else { s.targets = 4; s.targetsLeft = st.end >= 0 ? 0 : 1 + auger.hearts.filter((h) => !h.off).length; } },
    wind: (w) => 2.6 + Math.sin(w * 0.19 + 0.5) * 1.4 + Math.sin(w * 0.51) * 0.5, slowmo: () => lerp(1, 0.5, st.slow), pulse: (t) => st.phase === 'auger' && auger.st === 'mad' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, story, aimTargets, lostShot,
    move(w) { S.dw = w; if (S.cam !== 'film' && S.cam !== 'quiet') { M.step(w); flies(w); sluices.pulling = st.pull > 0.01; sluices.step(w); for (const b of bells) b.step(w); wetBells(); spill.k = damp(spill.k, 0, 2, w); breach.step(w); } else { M.step(0); for (const b of birds) b.on = false; } spill.step(w); },
    /** the good player: a toad on the road wants two levers, the auger over the roofs one, over the bank two, over the road four */
    pick() {
      const f = S.focus, p = st.phase, up = [...tBelly, ...tHeart, tWeight].find((t) => t.on); if (up) return up; if (p === 'birds') return tBird.filter((t) => t.on).sort((a, b) => (a.b.armed ? 1 : 0) - (b.b.armed ? 1 : 0))[0] || f;
      const free = tLever.filter((t) => t.on); if (p === 'toads') { const n = toads.filter((t) => t.on && !t.dead && t.s > 82 && t.s < M.LEN - 40 && (t.st === 'sit' || t.st === 'hop')).length; return n && opened() > 2 ? free[0] : null; }
      const q = p === 'auger' && auger.st === 'round' && next(); return q && opened() < q.need ? free[0] : null;
    },
    ride: (t) => t.kind === 'shackle' && alive() === 1 || t.kind === 'heart' && auger.hearts.filter((h) => !h.off).length === 1 || t.kind === 'weight' ? SHORT : null, ready: (t) => t.kind !== 'lever' || t === mission.pick(),
    begin(n) {
      Object.assign(st, { phase: ['birds', 'toads', 'auger'][n], t: 0, danger: 0, slow: 0, crack: n ? 0.3 : 0, blown: 0, sunk: 0, late: 0, end: -1, mad: 0, pull: 0, bored: 0, clear: 0, beat: false }); Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0, after: 0, rang: false, told: false }); M.reset(); for (const b of bells) b.reset(n > 0); spill.k = 0; built.drum.goal = built.drum.open = 0; built.weight.fall = built.weight.v = 0; built.uni.uCrack.value = st.crack; lake.flow(0, -850, 0);
      allGates(false, false); lake.set(FULL); if (n === 0) startBirds(); if (n === 1) startToads(true); if (n === 2) startAuger(); place.setLight('rain'); M.step(0); aimTargets();
    },
    remember() {},
    frame() { const t = S.focus, home = -3.5 * RAD; if (t?.on) return { y: t.ay * 0.8, p: lerp(home, t.ap - 2 * RAD, 0.5) }; if (st.phase === 'auger' && auger.on) return { y: G.gun.yawOf(auger.p) * 0.8, p: home }; return { y: 0, p: home }; },
    film, quiet, attract, opening,
    lamps(glow) {
      const tw = 0.8 + 0.2 * Math.sin(S.w * 6);
      if (st.phase === 'birds' || st.phase === 'attract') for (const b of birds) if (b.on && b.st !== 'sink') { const k = b.armed ? 1 - 0.8 * b.cover : 1; glow(b.at(M.info.bird.eye, V), 3, 2.3 * tw * k, 0.8 * tw * k, 0.1, 4); if (!G.gun.glass()) glow(b.at([0, 5, 1], V), 9, 0.75, 0.10, 0.04, 2); }
      for (const t of toads) if (t.on) { if (!t.dead && !G.gun.glass()) glow(t.at([0, 5, 2], V), 13, 0.62, 0.24, 0.03, 2); if (t.st === 'float' && !t.dead) glow(t.at([0, -0.4, -0.4], V), 4.4, 2.6 * tw, 0.9 * tw, 0.12, 4); else if (!t.dead) glow(t.at([0, M.PIPE, -1], V), 2.3, 0.2, 1.2 * tw, 1.6 * tw, 3); if (t.st === 'door') glow(t.at([0, 12, 3.2], V), 7, 3 * (Math.sin(t.t * (6 + t.t * 4)) > 0 ? 1 : 0.1), 0.5, 0.1, 4); }
      if (auger.on && st.end < 0) { if (auger.st === 'stuck') for (const h of auger.hearts) if (!h.off) { const k = M.open(h) ? 1.4 : 0.35; glow(auger.at([h.at[0], h.at[1] - 1.2, h.at[2]], V), 4, 2.6 * k, 0.8 * k, 0.1, 4); } if (auger.st === 'mad') { const b = 1.2 + 1.4 * G.beat(S.t); glow(V.copy(tWeight.pos), 13, 2.0 * b, 1.4 * b, 0.45 * b, 8); } }
    },
    look(visible) { M.look(visible); spill.look(); for (const b of bells) visible(b.mesh, true, 3, 0); },
    shadowAt(out) { if (st.phase === 'auger' && auger.on) { out.copy(auger.p); return 56; } if (st.phase === 'toads') { const t = toads.find((q) => q.on && !q.dead); if (t) { out.copy(t.p); return 60; } } if (st.phase === 'birds' || st.phase === 'attract') { out.set(0, 450, -860); return 190; } out.set(0, 400, -460); return 160; },
    sounds: () => ({ ...place.sounds(), ...place.voice.loops({ 'valley-auger': [auger.on && st.phase !== 'attract' ? clamp(1 - auger.p.distanceTo(G.gun.EP) / 1500, 0.25, 0.8) * (auger.st === 'stuck' ? 0.5 : 0.75) : 0, auger.st === 'mad' ? 1.35 : 1, auger.on ? G.pan(auger.p) : 0] }) }), dispose() { breach.stop(); built.uni.uCrack.value = 0; built.drum.goal = built.drum.open = 0; built.weight.fall = 0; allGates(false, false); lake.flow(0, -850, 0); M.dispose(); own.dispose(); },
  };
  /** the shallows it comes to next, and whether it is time to pull the plug there. Only for the good player and for tests (`wait`) */
  const next = () => { for (const q of M.SHALLOWS) if (!q.used && q.id !== 'road') { const d = ahead(q); if (d > -8 && d < (q.id === 'roofs' ? 150 : 200)) return { q, d, need: q.id === 'roofs' ? 1 : 2 }; } return null; };
  for (const t of tLever) t.wait = () => { if (st.phase !== 'auger') return false; const n = next(); return !n || n.d > (n.need === 1 ? 82 : opened() ? 105 : 150); };
  const ahead = (q) => { let best = 1e9; const L = M.round.L; for (let d = -30; d < 210; d += 4) { M.round.c.getPointAt((((auger.s + d) / L) % 1 + 1) % 1, V); const l = Math.hypot((V.x - q.x) / (q.wide || q.r), (V.z - q.z) / q.r); if (l < 0.8) return d; } return best; };
  return mission;
}

/** the sheet of water that goes over the spillway: from the edge down into the mist. k: how much */
function createSpill(own, K, lake) {
  const P = [], A = [], I = [], cols = 12, rows = 30, prof = [[2, 0], [-6, -0.5], [-14, -3], [-24, -14], [-34, -42], [-42, -90], [-48, -150]], a0 = Math.asin(25.4 / K.rad);
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const t = i / rows * (prof.length - 1), k = Math.min(prof.length - 2, Math.floor(t)), f = t - k, d = prof[k][0] + (prof[k + 1][0] - prof[k][0]) * f, y = prof[k][1] + (prof[k + 1][1] - prof[k][1]) * f, a = (j / cols * 2 - 1) * a0; P.push(Math.sin(a) * (K.rad + d), y, K.cz + Math.cos(a) * (K.rad + d)); A.push(i / rows, j / cols * 2 - 1, -y); if (i < rows && j < cols) { const q = i * (cols + 1) + j; I.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1); } }
  const g = own.keep(new THREE.BufferGeometry()), uK = { value: 0 }; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I);
  const m = own.add(new THREE.Mesh(g, own.shader({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uK }, vertexShader: 'in vec3 aF; uniform float uK; out vec3 vF, vP; void main() { vF = aF; vP = position + vec3(0., uLake.x + .3 - 2.4 * smoothstep(0., .2, aF.x), 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: /* glsl */`
    uniform float uK; in vec3 vF, vP;
    void main() {
      float s = sqrt(vF.z + 2.) * 11., x = vF.y * 25., a = texture(uNoise, vec2(x / 23., s / 90. - uTime * .62)).r, b = texture(uNoise, vec2(x / 7.1 + .3, s / 47. - uTime * .95)).r, c = texture(uNoise, vec2(x / 2.6, s / 21. - uTime * 1.7)).r, th = a * .42 + b * .36 + c * .22, thin = smoothstep(.1, 1., vF.x);
      float k = smoothstep(.62 - uK * .55 + thin * .22, .72 - uK * .50 + thin * .26, th + .22) * smoothstep(1., .9, abs(vF.y)) * smoothstep(1., .82, vF.x) * smoothstep(.02, .2, uK), body = smoothstep(.40, .66, th);
      vec3 col = mix(vec3(.10, .26, .25), vec3(.80, .88, .88), max(body, thin * .7)) * (uAmbSky * 1.25 + uSunCol * .30 * uSunRay.w); o = vec4(haze(col, vP), k * .96);
    }`
  })), 7);
  return { k: 0, step() { uK.value = this.k; }, look() { m.visible = this.k > 0.02; } };
}
