// The range: short trials without a story. The clock starts with the first shot, hits in a row are worth more and more, a miss ends the row. Nobody loses: when the time is over the camera takes a slow look at the last hit, and that is the end.
// This file is the frame that all trials share (clock, points, streak, golden target, end). A trial is a small object, made by the module of its place: range-canyon.js, range-gorge.js ... See dev/canyon-sniper/NOTES-range.md.
// Toys (gongs, lanterns, bottles, ropes, stars) come from range-toys.js, sounds from range-sounds.js.
import * as THREE from 'three';
import { RAD, TAU, clamp, damp, lerp, rng, sstep } from './core.js';
import { createToys } from './range-toys.js';

export const GOLD = [1, 0.69, 0.21], STEP = 0.2, MOST = 3;   // every hit in a row makes the next one worth a fifth more, up to three times as much
const GOLDEN = 400, FAR = [300, 900], FAST = 26;            // points of the golden target; metres where distance begins to pay and how many until it pays double; metres a second (across) that pay double

/** the ride with the bullet to the golden target: short, and the clock stands still */
const RIDE = {
  keys: (D) => [[0, 40], [0.22, 56], [0.85, D * 0.78], [1.2, D * 0.95], [1.55, D]], slow: 0.10, arc: 1.6, side: 0, after: 1.1, rate: 1.15, follow: true,
  cams: [[0, 1.5, 0.5, -3.6, 54], [0.75, -0.9, 0.7, -4.6, 70], [1.2, -1.6, 0.8, -7.5, 52], [1.55, -5.5, 2.6, -26, 48]],
};

let turn = 0;   // every try is a little different, and every one can be played again by the tests

/** the place as if nobody had ever fought there: what its missions break or move is whole and still again */
function whole(place) {
  place.span?.reset?.(); place.loosen?.(false); place.uGap?.value.set(0, 0);                                                     // canyon: the viaduct, the river
  place.eagles?.forEach((m, i) => { m.userData.ring = [-60 + i * 46, 500 + i * 14, -560 - i * 60, 70 + i * 16]; });
  if (place.front) { place.front.reset(); place.front.show(true); place.front.loosen(false); place.uHole.value.z = 0; place.duck = 0; place.dry = false; for (let i = 0; i < 14; i++) place.snow.curtain(i, new THREE.Vector3(0, -500, 0), 1, 1, 0); }   // gorge: the glacier, the hole in the ice
  if (place.broken) { for (const n of [...place.gone]) place.broken(n, false); place.darken(0); place.hush = place.omen = place.shade = 0; place.sea.clear(); place.valley.show(0, new THREE.Vector3(70, 0, -620)); }   // needles: all of them stand, the clouds are closed
  place.hill?.reset?.(); place.road?.cut?.(-999, true); place.waters?.reset?.();                                                // ravine: the hill asleep, all trees standing
}

/** make(kit) -> the trial */
export function createRange(G, make) {
  const { S, fx, core, play, cam, level, R: _ } = G, own = core.scope(), toys = createToys(G, own), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), EP = G.gun.EP, D1 = vec(), V1 = vec(), look = vec(), base = vec();
  const st = { phase: 'wait', t: 0, left: level.seconds, streak: 0, best: 0, points: 0, astray: 0, last: vec(), lastOn: false, over: 0, attract: 0, gold: 0, goldAt: 9, goldOut: 0, goldGot: false, up: 0, done: false, w: 0 };
  let rand = rng(1), later = [];
  const kit = {
    G, own, toys, fx, S, st, vec, EP, place: G.place, cam, core,
    R: () => rand(), play,
    /** does something in s seconds of the world; forgotten when the trial begins anew */
    after: (s, f) => { later.push([s, f]); }, tall: () => core.view.tall,
    /** a target: moves by vel, or tells where it will be by follow(T, out). */
    target: (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, view: 22, kind: 'toy', rank: 1, rate: 1, ...o }),
    /** all the light a hit makes: a ring of sound, sparks of gold, a flash on the rock */
    cheer(p, rgb = GOLD, k = 1) { toys.ring(p, 2 * k, 30 * k, rgb.map((x) => x * 0.55), 1.0); fx.flash(p.x, p.y, p.z, 46 * k, rgb.map((x) => x * 4)); },
    /** extra points for something that several hits did together */
    bonus(kind, n) { st.points += n; G.points('style', n); G.emit('bonus', { kind, n: st.streak, points: n }); },
    /** the golden one was hit together with another: that counts as well */
    gotGold() { if (st.goldGot) return; st.goldGot = true; st.points += GOLDEN; G.points('hits', GOLDEN); G.emit('bonus', { kind: 'gold', n: st.streak, points: GOLDEN }); play('range-gold', { volume: 0.9 }); },
    get times() { return Math.min(MOST, 1 + STEP * Math.max(0, st.streak - 1)); },
    get running() { return st.phase === 'run'; },
    /** how much of the time is gone, 0..1 */
    get gone() { return 1 - st.left / level.seconds; },
  };
  G.ctx.sound.need?.('range');
  const X = make(kit), targets = X.targets, gold = X.gold || null;
  if (gold) Object.assign(gold.target, { gold: true, kind: 'gold' });

  // ================================================================ points
  function score(t, d, close, hole) {
    S.hits++;
    st.streak++;
    st.best = Math.max(st.best, st.streak);
    S.longest = Math.max(S.longest, d);
    S.holes.push(hole);
    D1.copy(t.pos).sub(EP).normalize();
    const across = V1.copy(t.vel).addScaledVector(D1, -t.vel.dot(D1)).length(), worth = t.worth ?? 100, clean = close < 0.35;
    const plain = t.gold ? GOLDEN : (worth * (1 + clamp((d - FAR[0]) / FAR[1], 0, 1) + clamp(across / FAST, 0, 1)) + (clean ? 20 : 0)) * kit.times, n = Math.round(plain / 5) * 5;
    st.points += n;
    G.points('hits', n);
    st.last.copy(t.aim);
    st.lastOn = true;
    G.emit('hit', { kind: t.kind, distance: Math.round(d), points: n, clean, streak: st.streak, times: +kit.times.toFixed(1), gold: !!t.gold });
    if (st.streak === 1) G.hintDone(X.hint);
  }
  // Every toy ends in its own way (each trial has its burst), and on top of that one of these, by where it was hit (deaths.js): the middle: nothing, a second flower out of the first, or a wheel of sparks; beside it: what
  // is left whizzes away in curls like a balloon one lets go; above: it goes up once more; below: it comes down as golden rain. After the chord of a good row now and then a small parachute
  const ENDS = { heart: ['plain', 'twice', 'wheel'], side: ['whizz'], top: ['rocket'], low: ['willow'] }, HUES = [[2.6, 1.7, 0.45], [2.4, 0.9, 1.5], [0.9, 1.9, 2.6], [1.3, 2.4, 1.1]];
  let hue = 0;
  function flourish(t) {
    const { R } = G, D = G.deaths, way = D.way('toy', ENDS, t), p = t.pos.clone(), s = D.side(t), c = HUES[hue++ % 4], many = core.tier.many;
    if (way === 'twice') D.after(0.32, () => { toys.peony(vec(p.x, p.y + 4, p.z), c, { n: 60, speed: 17, life: 1.5, w: 0.34 }); toys.ring(p, 3, 26, c.map((x) => x * 0.5), 0.8); G.play('range-lantern', { volume: 0.16, rate: 1.7, pan: G.pan(p) }); });
    else if (way === 'wheel') for (let i = 0; i < 24; i++) D.after(i * 0.035, () => { for (let k = 0; k < 4 * many; k++) { const a = i * 0.42 * s + k * TAU / 4; toys.star(p.x + Math.cos(a) * 3, p.y + Math.sin(a) * 3, p.z, -Math.sin(a) * 19 * s, Math.cos(a) * 19 * s, 0, c, 0.6, 0.36, 5); } });
    else if (way === 'willow') for (let i = 0; i < 46 * many; i++) { const a = R() * TAU, u = 5 + R() * 11; toys.star(p.x, p.y, p.z, Math.cos(a) * u, 6 + R() * 12, Math.sin(a) * u, [2.6, 1.5, 0.35], 2.2 + R() * 1.2, 0.30, 9); }
    else if (way === 'rocket') { for (let i = 0; i < 12; i++) D.after(i * 0.045, () => toys.star(p.x, p.y + i * i * 0.22, p.z, 0, -5, 0, c, 0.7, 0.4, 2)); D.after(0.56, () => { const q = vec(p.x, p.y + 33, p.z); toys.peony(q, c, { n: 90, speed: 24, life: 1.7, w: 0.4 }); fx.flash(q.x, q.y, q.z, 120, c.map((x) => x * 3)); G.play('range-lantern', { volume: 0.22, rate: 1.35, pan: G.pan(q) }); }); }
    else if (way === 'whizz') { const q = p.clone(); let a = R() * TAU; G.play('horn', { volume: 0.07, rate: 3.4, pan: G.pan(p) }); for (let i = 0; i < 34; i++) D.after(i * 0.03, () => { a += (0.35 + 0.5 * Math.sin(i * 0.7)) * s; const v = 34 - i * 0.6; q.x += Math.cos(a) * v * 0.03 + s * 0.35; q.y += Math.sin(a) * v * 0.03 + 0.25; toys.star(q.x, q.y, q.z, -Math.cos(a) * 9, -Math.sin(a) * 9, 0, c, 0.55, 0.34, 3); }); }
    if (st.streak > 6 && D.joke(0.1)) D.chute(p, vec(0, 9, 0), 4);
  }
  function hit(t, dir, d) {
    const golden = t.gold;      // the trial may take the gold off it at once
    X.hit(t, dir, d);
    flourish(t);
    if (golden) { st.goldGot = true; st.goldOut = 0; G.kick(1.4, 0.4); play('range-gold', { volume: 0.9 }); }
    // the row grows: a tone that climbs, and a few golden stars
    const n = st.streak;
    if (n > 1) play('range-up', { volume: Math.min(0.55, 0.22 + n * 0.03), rate: 2 ** (Math.min(n - 2, 14) / 12), delay: 0.12 });
    if (n === 5 || n === 10 || n === 15 || n === 20) { toys.peony(t.pos, [2.6, 1.7, 0.45], { n: 46 + n * 2, speed: 22 + n, life: 1.5, w: 0.4 }); toys.ring(t.pos, 4, 60, [1.0, 0.7, 0.25], 1.3); }
  }
  /** the row is over */
  function missed() {
    if (st.phase === 'run') X.miss?.();
    if (!st.streak) return;
    if (st.streak > 2) play('range-down', { volume: 0.35 });
    st.streak = 0;
  }

  // ================================================================ the clock
  const calm = () => !G.flight.fl.on && G.flight.fl.after < 0 && !G.gun.shot.on;
  function story(dt) {
    st.t += dt;
    if (st.astray && !G.gun.shot.on) { st.astray = 0; missed(); }
    if (!S.play) return;
    if (st.t > 0.5) G.hint(X.hint);
    if (st.phase === 'wait' && S.shots > 0) { st.phase = 'run'; X.go?.(); }
    if (st.phase !== 'run') return;
    if (S.cam === 'eye') st.left = Math.max(0, st.left - dt);      // while one rides with the golden bullet it stands still
    if (gold && !st.goldGot) {
      if (!st.gold && kit.gone > st.goldAt) { st.gold = 1; st.goldOut = gold.stay || 7; gold.show(); play('range-gold', { volume: 0.35, rate: 1.5 }); }
      if (st.gold === 1 && (st.goldOut -= S.cam === 'eye' ? dt : 0) <= 0) { st.gold = 2; gold.hide(); }
    }
    X.story?.(dt);
    if (st.left <= 0 && calm() && S.hitT > 0.35) finish();
  }
  function finish() {
    st.phase = 'over';
    st.over = 0;
    S.play = false;
    S.won = stars() > 0;
    G.decide();
    G.gun.drop();
    play('range-over', { volume: 0.8 });
    G.emit('over', { score: st.points });
  }
  const stars = () => level.marks.reduce((n, m) => n + (st.points >= m ? 1 : 0), 0);

  // ================================================================ the last look: slowly up to where the last hit was, and there everything that is left rings and bursts once more
  const fin = { t: 0, cut: 0, to: vec(), side: 1, said: false, spot: vec() };
  function startLook() {
    S.cam = 'film';
    S.won = stars() > 0;
    Object.assign(fin, { t: 0, cut: 0, said: false });
    base.copy(cam.position);
    fin.spot.copy(st.lastOn ? st.last : X.spot?.() || X.stage.at);
    if (X.low) fin.spot.y = Math.max(fin.spot.y, X.low); if (X.high) fin.spot.y = Math.min(fin.spot.y, X.high);      // a trial whose sky is worth more than its ground
    const d = D1.copy(fin.spot).sub(EP).length(), near = clamp((X.close || 90) * (core.view.tall ? 1.25 : 1), 40, d * 0.6);
    D1.divideScalar(d);
    fin.side = fin.spot.x > 0 ? -1 : 1;
    // back along the line of sight: that way is surely free
    fin.to.copy(fin.spot).addScaledVector(D1, -near).add(V1.set(-D1.z, 0, D1.x).multiplyScalar(fin.side * near * 0.16)).add(V1.set(0, near * 0.10, 0));
    fin.to.y = Math.max(fin.to.y, G.place.ground(fin.to.x, fin.to.z) + 14);
    look.copy(base).addScaledVector(D1, 200);
  }
  function lookOn(dt, t) {
    const e = sstep(0, 2.4, t), j = G.reduced ? 0 : 0.05, a = t * 0.045 * fin.side;
    V1.copy(fin.to).sub(fin.spot);
    const c = Math.cos(a), s = Math.sin(a), x = V1.x * c - V1.z * s, z = V1.x * s + V1.z * c;
    cam.position.copy(base).lerp(V1.set(fin.spot.x + x, fin.to.y + t * 0.5, fin.spot.z + z), e);
    cam.position.x += Math.sin(S.t * 1.7) * j * 4;
    look.lerp(fin.spot, 1 - Math.exp(-dt * 5));
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = lerp(core.view.tall ? 60 : 50, core.view.tall ? 56 : 44, e);
  }
  function film(dt) {
    const t = fin.t += dt;
    lookOn(dt, t);
    if (!fin.said && t > 0.9) { fin.said = true; X.finale(fin.spot); }
    if (t > 4.3) { fin.cut = 1; S.cam = 'quiet'; }
  }
  function quiet(dt) {
    const t = fin.t += dt;
    lookOn(dt, t);
    if (t > 4.7) G.end();
  }

  return {
    id: level.id, own, targets, st, trial: X, toys, light: level.light, help: X.help ?? 1.15, windMarks: 1, pause: 0.45, keepsTime: true,
    get cut() { return { n: fin.cut, seconds: fin.t }; }, get danger() { return 0; }, get stage() { return st.phase; },
    score, hit, story, wind: X.wind || (() => 1), slowmo: () => 1, pulse: () => 0, filmRate: () => lerp(1, X.slow ?? 0.42, sstep(0.2, 1.2, fin.t)), film, quiet,
    /** the bullet meets nothing: the row ends when it lands */
    astray() { st.astray = 1; },
    blocked(t) { X.blocked?.(t); missed(); },
    ghosted() { missed(); },
    ride: (t) => t.gold && G.gun.EP.distanceTo(t.aim) > 220 ? RIDE : null,
    ready: (t) => X.ready ? X.ready(t) : true,
    count(s) { s.targets = 0; s.targetsLeft = 0; s.timeLeft = st.left; s.streak = st.streak; },
    result: () => ({ won: stars() > 0, stars: stars(), score: st.points, hits: S.hits, shots: S.shots, bestStreak: st.best, longest: Math.round(S.longest), marks: level.marks, gold: st.goldGot, reason: '', next: stars() < 3 ? { ring: stars() + 1, kind: 'points', now: st.points, want: level.marks[stars()] } : null }),
    aimTargets() { X.aim(); if (!S.play) for (const t of targets) t.on = false; },
    move(w) {
      st.w += w;
      if (st.phase === 'over' && S.cam === 'eye' && (st.over += w) > 0.55) startLook();
      for (const l of later) if ((l[0] -= w) <= 0) { l[1](); l[1] = null; }
      later = later.filter((l) => l[1]);
      X.step(w);
      toys.step(w);
    },
    begin() {
      later = [];
      rand = rng(977 + 131 * turn++);
      Object.assign(st, { phase: 'wait', t: 0, left: level.seconds, streak: 0, best: 0, points: 0, astray: 0, lastOn: false, over: 0, gold: 0, goldAt: 0.28 + rand() * 0.34, goldOut: 0, goldGot: false });
      Object.assign(fin, { t: 0, cut: 0, said: false });
      toys.clear();
      if (gold) gold.hide(true);
      whole(G.place);
      X.begin();
      X.step(0);
    },
    frame: () => { const f = X.frame[core.view.tall ? 0 : 1]; return { y: f[0] * RAD, p: f[1] * RAD }; },
    attract(dt) {
      const t = st.attract += dt, a = X.poster[core.view.tall ? 0 : 1], s = Math.sin(t * 0.06), c = Math.cos(t * 0.047);
      X.idle?.(dt, t);
      cam.position.set(a.from[0] + s * (a.sway ?? 14), a.from[1] + c * 5, a.from[2] + c * (a.sway ?? 14) * 0.6);
      look.set(...a.look);
      cam.fov = a.fov;
      cam.up.set(0, 1, 0);
      cam.lookAt(look);
      G.aside();
    },
    opening: { from: X.poster[0].from, look: X.poster[0].look },
    lamps(glow) { X.lamps?.(glow); if (gold && st.gold === 1 && gold.target.on) glow(gold.target.pos, (gold.target.r || 3) * 2.4, 1.5, 1.0, 0.28, 5); },
    look() { toys.flush(); X.look?.(); },
    shadowAt(out) { out.copy(X.stage.at); return X.stage.r; },
    sounds: () => ({ ...(G.place.sounds?.() || {}), ...(X.sounds?.() || {}) }),
    dispose() { X.dispose?.(); own.dispose(); },
  };
}

// ================================================================ small helpers for the trials
export { RAD, TAU, clamp, damp, lerp, sstep };
/** a colour from '#rrggbb', as light */
export const hex = (h, k = 1) => { const c = new THREE.Color(h); return [c.r * k, c.g * k, c.b * k]; };
