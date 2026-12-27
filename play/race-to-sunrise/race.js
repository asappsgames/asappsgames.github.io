// The race itself, without a single picture: the player's car, five rivals, walls, slides, nitro, places and times.
// It runs in fixed steps of 1/120 s and only uses its own seeded numbers, so the same input gives the same race at any frame rate.
// Whatever others want to show or play arrives through on(name, ...) (see game.js).
import { clamp, lerp, sstep, damp, spring, keyed, rng } from './util.js';
import { CARS, RIVALS } from './garage.js';
import { LEVELS } from './levels.js';

export const TIGHT = 0.4;                                                                                                                                       // seconds: closer than that at the line is a photo finish
export const STEP = 1 / 120, SHOWN = ['s', 'lat', 'v', 'latV', 'psi', 'pitch', 'roll', 'hv', 'spin', 'wheel', 'wing', 'tilt'];   // what is blended between two steps for the picture
const HALF = 1.08, GEARS = [0, 17, 29, 42, 56, 71, 99, 120], KMH = 3.6 * 1.06, NEAR_CAR = 4.75;
const SOFT = ['sand', 'snow', 'ice', 'ash', 'gravel', 'earth', 'mud'];                                                                                        // surfaces (levels.js) on which a car with drive.loose feels at home: up to 2.4 % more pace
/** For somebody who has never played (the first two races): three of the five rivals lose time where nobody sees it, so that a slow driver finds them again one after the other and ends in the middle of the field instead of alone at the back.
 *  back: metres each of them will be behind at the line. It only counts for somebody slow, it only ever makes a rival slower, and only while it is out of sight; in view everybody drives at a steady pace. Walls cost a little less, too.
 *  Company: the next car ahead never gets out of sight; for somebody who steers the last one lets itself be passed in the first seconds. Whoever only watches drives himself round the bends, a little slower, and gains nothing. */
const EASY = { sprinter: 170, blocker: 110, brave: 45 }, SIGHT = 115, QUICK = 1.028;                 // QUICK: how much faster than the road's own pace a good driver is; newcomers reach 1.00 to 1.025
export const kmh = (v) => v * KMH;

const body = () => ({ s: 0, lat: 0, v: 0, latV: 0, psi: 0, psiV: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, hv: 0, hvV: 0, spin: 0, wheel: 0, wing: 0, tilt: 0, brake: 0, burn: 0, air: false, now: {}, old: {} });

export class Race {
  /** cast: whose speed each rival has today (the cup), so that they do not finish in the same order every time.  solo: no rivals. seed: small differences between the rivals' choices. rookie: somebody's first races, see EASY. foe: number of the player's own rival, who greets him on the grid. steady: for days whose task is close passes. Nobody changes his line while the player is near, nobody blocks, whoever comes past drives by at arm's length, and there is always somebody to overtake (see #parade): a pass can be planned. */
  constructor(course, carId, { solo = false, seed = 7, rookie = false, cast, foe = -1, steady = false } = {}, on = () => {}) { this.rookie = rookie; this.foe = foe; this.steady = steady; this.course = course; this.road = course.road; this.level = 1; this.car = CARS[carId]; this.home = 1 + (SOFT.includes(this.road.surface || LEVELS.find((l) => l.id === this.road.id)?.surface) ? 0.024 * (this.car.drive.loose || 0) : 0); this.solo = solo; this.seed = seed; this.on = on; this.me = body(); this.rivals = solo ? [] : RIVALS.map((r, i) => Object.assign(body(), { i, who: cast ? { ...RIVALS[cast[i]], habit: r.habit, tint: r.tint } : r, kind: 'rival' })); this.L = {}; this.reset(3); }

  /** wait: seconds from now to the green light. */
  reset(wait) {
    const S = this.me, { road, rivals } = this; this.rnd = rng(this.seed); this.phase = 'grid'; this.wait = wait; this.lights = 0; this.time = 0; this.after = 0; this.place = this.of = rivals.length + 1; this.slow = 1; this.sectors = []; this.near = 0; this.driftM = 0; this.top = 0; this.hits = 0; this.wrong = false; this.par = 1; this.mean = this.pulse = 40; this.hands = -99; this.guest = null; this.duel = false; this.first = 0; this.out = null; this.touched = -99; this.hunter = null; this.huntT = 0; this.close = 0; this.trail = []; this.sum = 0; this.snail = this.drag = 0; this.lonely = this.stuck = 0; this.mark = road.start;
    Object.assign(S, { s: road.start, lat: this.solo ? 0 : -3.2, v: 0, latV: 0, psi: 0, psiV: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, hv: 0, hvV: 0, spin: 0, wheel: 0, wing: 0, tilt: 0, brake: 0, burn: 0, burnT: 0, air: false, airT: 0, landT: 99, drift: 0, driftT: 0, driftLen: 0, bend: 0, cool: 0, nitro: this.rookie ? 0.5 : 0.30, boost: 0, slip: 0, slipOf: -1, scrape: 0, scrapeSd: 1, acc: 0, gear: 0, shift: 0, rpm: 0.3, pop: 0, hot: 0, heat: 0, aqua: 0, pool: -1, cut: 0, cutHit: false, noseHit: false, noseT: 0, steer: 0, fast: 0, away: 0 });
    for (const r of rivals) Object.assign(r, { tune: 0, s: road.start + 8 * (r.i + 1), lat: r.i % 2 ? -3.2 : 3.2, v: 0, latV: 0, want: r.i % 2 ? -3.2 : 3.2, think: 1 + this.rnd() * 2, psi: 0, roll: 0, pitch: 0, wheel: 0, spin: this.rnd() * 6, brake: 0, burn: 0, nitro: 2 + r.i, boost: 0, air: false, land: 0, hit: 0, err: 0, slide: 0, nerves: 0, blocks: 3, blockT: 0, taste: this.rnd() - 0.5, side: undefined, closest: 9, ease: 1, way: 0, shake: 0, sign: null, signT: 0, flash: 0, silent: 0, letT: 0, besideT: 0, wide: [], duel: 0, swaps: 0 });
    this.hush = 0; this.wetAt = road.light?.wet || [[0, 0]]; for (const r of rivals) if (r.who.habit === 'brave') r.wide = this.#slips();
    this.keep(); this.show(1);
  }
  keep() { const f = (o) => { for (let i = 0; i < SHOWN.length; i++) o.old[SHOWN[i]] = o[SHOWN[i]]; }; f(this.me); for (const r of this.rivals) f(r); }
  /** Blends the last two steps into .now, a: 0..1. */
  show(a) { const f = (o) => { for (let i = 0; i < SHOWN.length; i++) { const k = SHOWN[i]; o.now[k] = o.old[k] + (o[k] - o.old[k]) * a; } }; f(this.me); for (const r of this.rivals) f(r); }
  /** Nobody has touched anything for six seconds: then nobody waits for him, either. */
  get idle() { return this.time > 6 && this.time - Math.max(0, this.touched) > 6; }
  /** Seconds to the nearest of the others, before or behind. */
  gap() { let d = 99; for (const r of this.rivals) d = Math.min(d, Math.abs(r.s - this.me.s) / Math.max(r.v, 30)); return d; }
  /** The one with whom the player fought most in this race: { who: number, met: how often the two changed places }, or null. */
  get rival() { let b = null, m = 5; for (const r of this.rivals) { const q = r.duel + r.swaps * 3; if (q > m) { m = q; b = r; } } return b && { who: b.i, met: Math.max(1, b.swaps) }; }
  get progress() { return clamp((this.me.s - this.road.start) / (this.road.finish - this.road.start), 0, 1); }

  /** ctl: { steer, quick, brake, fire }. calm: no slow motion. */
  step(ctl, calm) {
    this.keep(); const S = this.me, fly = this.course.fly; let slow = calm ? 1 : this.road.slow?.(this) ?? 1, quick = 9;
    if (!calm && this.phase === 'race' && S.s > this.road.finish - S.v * 0.34 && this.gap() < TIGHT) slow = 0.34; if (this.snail > 0) { this.snail -= STEP; slow = 0.085; quick = 26; }                                             // a photo finish: time stretches before the line, and nearly stands on it (snail: seconds, set by game.js)
    if (this.drag > 0) { this.drag -= STEP; slow = 0.35; quick = 26; }                                             // over the line: drag, seconds, set by game.js
    if (S.air && !calm) { const u = clamp((S.s - fly.lip) / (fly.touch - fly.lip), 0, 1); slow = lerp(1, 0.44, sstep(0.03, 0.16, u) * (1 - sstep(0.80, 0.97, u))); } this.slow = damp(this.slow, slow, quick, STEP); const h = STEP * this.slow;                // time stretches over the water
    if (this.phase === 'grid') {
      this.wait -= STEP; const lights = this.wait > 0 ? clamp(3 - Math.floor(this.wait / 0.62), 0, 3) : 4; if (lights !== this.lights) { this.lights = lights; this.on(lights === 4 ? 'go' : 'light', lights); } if (this.wait <= 0) { this.phase = 'race'; S.pop = 0.2; }
    }
    this.road.live?.(this, h); this.#drive(h, ctl); if (this.phase === 'race') { if (this.steady) this.#parade(h); else { if (this.rookie) this.#easy(h); this.#hunt(h); } } for (const r of this.rivals) this.#rival(r, h); this.#contacts(); this.#standing(h); return h;
  }

  /* ---------------------------------------------------------------- the player's car */
  #drive(h, { steer, quick, brake, fire, key = 0 }) {
    const S = this.me, { course, road } = this, D = this.car.drive, racing = this.phase === 'race', after = this.phase === 'after', fly = course.inAir(S.s), k = course.kap(S.s), pace = this.home * keyed(road.pace, S.s) * lerp(D.top, D.bend, sstep(0.0025, 0.0055, Math.abs(k))); let acc = 0; S.steer = steer; S.shift = Math.max(0, S.shift - h); S.pop = Math.max(0, S.pop - h);
    if (racing || after) {
      if (racing) this.time += h; if (racing && (Math.abs(steer) > 0.05 || S.drift || fire || brake > 0.2)) this.touched = this.time; if (after) [steer, quick, brake, fire] = this.#rollOut(h);
      const L = course.lane(S.s, S.lat, this.L), mid = (L.lo + L.hi) / 2, half = (L.hi - L.lo) / 2, narrow = half < 4;
      // --- the slide: starts with a hard turn, ends when the wheel comes back
      S.cool = Math.max(0, S.cool - h); if (racing && !fly && !S.drift && quick && S.v > 34 && !S.cool && !narrow && !(S.scrape > 0 && Math.sign(steer) === S.scrapeSd)) { S.drift = Math.sign(steer) || 1; S.driftT = 0; S.driftLen = 0; S.tail = 0; this.on('slide'); }
      if (S.drift) {
        S.driftT += h; S.driftLen += S.v * h; this.driftM += S.v * h; const letGo = Math.sign(steer) !== S.drift || Math.abs(steer) < 0.26; S.tail = letGo ? S.tail + h : 0;
        if (S.tail > D.slide.tail || fly || !racing || S.v < 26) { if (S.driftT > 0.45 && racing) { S.boost = Math.min(12, (2 + S.driftT * 4.6) * S.bend); if (S.boost > 3) { S.pop = 0.22; this.on('kick', 0.35, 0); } this.on('slideEnd', S.driftLen); } S.drift = 0; S.cool = 0.35; }
      }
      S.bend = S.drift ? damp(S.bend, clamp(k * S.drift * 190, 0.08, 1), 5, h) : damp(S.bend, 0.3, 2, h);                                                         // a slide only pays where the road bends
      // a key knows only all or nothing: where the road turns its way, a held key follows the bend and eases off towards the inner wall, as a thumb would do. On a straight it is as raw as ever
      if (key && !fly && (!S.drift || S.drift === key) && k * key > 0.0015) { const sl = S.drift ? D.slide : D, room = half - (S.drift ? 3.3 : narrow ? 1.6 : 2.2) - (S.lat - mid) * key, turn = k * key * S.v * S.v * (S.drift ? 0.72 : 0.9) / sl.nerve; steer = lerp(steer, key * (S.drift ? clamp((turn + clamp(room * 0.9, -2, 3.5)) / sl.side, -0.3, 1) : Math.min(Math.abs(steer), Math.max(0, (turn + room * 2.5) / sl.side))), sstep(0.0015, 0.004, k * key)); }
      // --- standing water lifts the tyres
      let pool = -1; if (!fly && road.pools) for (let i = 0; i < road.pools.length; i++) { const p = road.pools[i], a = (S.s - p[0]) / (p[2] / 2), b = (S.lat - p[1]) / (p[3] / 2 + 0.7); if (a * a + b * b < 1) pool = i; } if (pool >= 0 && S.pool !== pool && S.v > 24) this.on('splash', clamp(S.v / 80, 0.3, 1)); S.pool = pool; S.aqua = damp(S.aqua, pool >= 0 && S.v > 24 ? 1 - (D.loose || 0) : 0, pool >= 0 ? 16 : 5, h);
      // --- forward
      let goal = pace + S.boost + S.slip * 5.5 - (S.drift ? lerp(D.slide.cost[0], D.slide.cost[1], S.bend) : 0) - S.aqua * 5; if (after) goal = this.cruise;
      // nobody at the wheel: whoever lets bend after bend go by without steering at all is driven, but carefully, until the last of the others is well ahead. The first touch of the wheel ends it, so nobody who steers, however badly, ever meets it
      if (Math.abs(steer) > 0.05 || S.drift) S.away = 0; else if (racing && !this.rookie && Math.abs(k) > 0.0025) S.away += h; if (this.rookie && racing && this.idle) goal *= Math.abs(k) > 0.0025 ? 0.94 : 0.965; if (S.away > 3.5 && racing) { let last = 1e4; for (const r of this.rivals) last = Math.min(last, r.s - S.s); goal *= 1 - 0.06 * sstep(3.5, 5, S.away) * sstep(150, 50, last); }
      if (fire && S.nitro > 0.12 && !S.burn && racing) { S.burn = 1; S.burnT = 0; this.on('nitro'); } if (S.burn) { S.burnT += h; S.nitro -= h * 0.33; goal += D.push * lerp(1, 0.96, sstep(0.4, 0.9, S.burnT)); if (S.nitro <= 0 || !racing || brake > 0.6) { S.nitro = Math.max(0, S.nitro); S.burn = 0; S.pop = 0.3; } }
      if (racing) { const was = S.nitro; S.nitro = clamp(S.nitro + h * (S.drift ? D.tank * S.bend : 0.024) + h * S.slip * 0.10, 0, 1); if (S.nitro >= 0.5 && was < 0.5) this.on('charged'); } if (brake > 0.5) goal = Math.min(goal, 28); else if (brake > 0) goal *= 0.9;
      const d = goal - S.v; acc = d > 0 ? Math.min(D.pull * (1 - S.v / 112), d * (S.burn ? 2.0 : 1.15)) : Math.max(d * (brake > 0.5 ? 1.6 : 0.55), -34);
      // the nitro begins with a shove: about 35 km/h in the first half second, then the engine rests for a moment, so that a road takes as long as with an even push (dev/race-to-sunrise/cars2/times.mjs)
      if (S.burn && S.burnT < 0.5 && d > -5) acc = Math.max(acc, 0) + D.push * 0.8 * (1 - sstep(0.26, 0.5, S.burnT)); else if (S.burn && acc > 0) acc *= lerp(0.2, 1, sstep(0.6, 1.8, S.burnT)); if (fly) acc *= 0.15; if (after) acc = clamp(d * 0.35, -9, 6);
      S.v = Math.max(0, S.v + acc * h); S.boost = damp(S.boost, 0, 0.75, h); S.brake = damp(S.brake, brake > 0.5 ? 1 : S.drift && S.driftT < 0.3 ? 0.6 : brake * 0.6, 12, h);
      S.s += S.v * h * Math.cos(S.psi * 0.12) / clamp(1 - k * S.lat, 0.82, 1.22); if (racing) this.top = Math.max(this.top, S.v);                             // the inside of a bend is shorter
      // --- sideways
      const grip = 1 - 0.72 * S.aqua, nerve = (S.drift ? D.slide.nerve : D.nerve) * grip, idle = Math.abs(steer) < 0.05, fast = clamp(S.v / 30, 0, 1), push = -k * S.v * S.v * (S.drift ? 0.72 : 0.9) * (!idle ? 1 : this.rookie && this.time - this.hands > 1.5 ? 0.3 : 0.75) * grip, side = S.drift ? D.slide.side : D.side;
      if (!fly) { S.latV += ((steer * side * fast - S.latV) * nerve + push * fast) * h; const guard = narrow ? half * 0.42 : 2.3, off = S.lat - mid, room = half - guard - Math.abs(off); if (room < 0) S.latV += Math.sign(off) * room * (narrow ? 22 : idle && Math.abs(k) > 0.003 ? (this.rookie ? 9 : 3) : 14) * h; if (D.kind && room < 0 && S.latV * off > 0) S.latV -= S.latV * D.kind * clamp(-room, 0, 1) * h; }   // a small, quick car (drive.kind) takes speed off by itself before it meets a wall
      else { S.latV += (steer * 5 - S.latV) * 1.4 * h; if (Math.abs(S.lat) > 7.0) S.latV -= Math.sign(S.lat) * (Math.abs(S.lat) - 7.0) * 8 * h; }
      const from = S.s, wasIn = S.cut; S.lat += S.latV * h; S.scrape = Math.max(0, S.scrape - h * 7); if (!fly) this.#walls(h, brake);
      // --- the short cut: in without touching its walls pays nitro
      const c = L.cut; if (c && !wasIn) { S.cut = 1; S.cutHit = false; this.on('cut', true); } if (!c && wasIn) { S.cut = 0; if (from > this.road.cuts[0].to - 1 && !S.cutHit && racing) { S.nitro = Math.min(1, S.nitro + this.road.cuts[0].bonus); this.on('cut', false); } }
      // --- the lip, the air, the landing
      if (fly && !S.air) { S.air = true; S.airT = 0; S.hvV += 0.6; this.on('lip'); } if (S.air) S.airT += h; if (!fly && S.air) { S.air = false; S.landT = 0; S.hvV -= 1.7; S.pitchV -= 0.7; if (Math.abs(S.latV) < 3.2 && racing) { S.nitro = Math.min(1, S.nitro + 0.18); this.on('land', true); } else this.on('land', false); } S.landT += h;
    }
    this.#sit(h, steer, k, fly, after, acc);
  }
  /** The race is over for somebody who has not reached the line (see out): his car rolls into the sunrise behind the others. The time is what he would have needed at his own pace, so it can never be a best one. */
  end() {
    const S = this.me, { road } = this, from = this.out?.s ?? S.s, mean = clamp((from - road.start) / Math.max(this.time, 1), 18, 60) * 0.9; this.out ||= { s: from, still: false }; this.time += Math.max(0, road.finish - from) / mean; this.place = this.of; S.s = road.finish + 2; S.lat = 0; S.latV = 0; S.v = 46; S.psi = S.drift = S.burn = 0; S.air = false; S.scrape = S.aqua = 0;
    [...this.rivals].sort((a, b) => b.s - a.s).forEach((r, k, L) => { r.s = S.s + 16 + (L.length - 1 - k) * 13; r.v = 47; r.lat = k % 2 ? 3 : -3; r.latV = 0; r.want = r.lat; r.psi = r.slide = 0; r.air = false; }); this.phase = 'after'; this.after = 0; this.cruise = S.v; this.keep(); this.show(1); this.on('finish', this.place);
  }
  /** After the line: the car keeps rolling into the light, slower and slower, without end: the last stretch of road repeats. */
  #rollOut(h) {
    const S = this.me, { loop } = this.road; this.after += h; const t = this.after; this.cruise = t < 9 ? lerp(60, 34, sstep(0, 9, t)) : 11 + 23 * Math.exp(-(t - 9) / 42);
    if (S.s > loop.at) { S.s -= loop.length; S.old.s -= loop.length; for (const r of this.rivals) { r.s -= loop.length; r.old.s -= loop.length; } this.on('wrap', loop.length); }
    return [clamp((clamp(S.lat, -3.4, 3.4) * (1 - sstep(0, 6, t) * 0.5) - S.lat) * 0.10 - S.latV * 0.06, -0.4, 0.4), 0, 0, false];
  }
  #walls(h) {
    const S = this.me, L = this.course.lane(S.s, S.lat, this.L), c = this.road.cuts?.[0]; S.noseT = Math.max(0, S.noseT - h);
    if (c && S.s > c.from && S.s < c.from + S.v * h * 1.5 + 0.2 && !S.noseHit) { // the blunt end of the wall between road and passage
      const hw = this.course.hw(S.s), a = S.lat * c.side - hw, wide = this.car.drive.half || HALF, into = Math.min(a + wide, c.gap + wide - a); if (into > 0) { const sd = a > c.gap / 2 ? 1 : -1; S.noseHit = true; S.noseT = 0.3; S.latV = c.side * sd * 8; S.v *= this.rookie ? 0.82 : 0.72; S.drift = 0; S.cutHit = true; this.hits++; this.on('wall', -c.side * sd, 12); }
    } else if (S.noseHit && c && S.s > c.from + 20) S.noseHit = false;
    // after hitting the blunt end the car slides off to one side, it does not jump
    const out = (this.car.drive.half || HALF) + Math.abs(Math.sin(S.psi)) * (L.cut ? 0.2 : 0.75), sd = S.lat > (L.lo + L.hi) / 2 ? 1 : -1, over = sd > 0 ? S.lat - (L.hi - out) : L.lo + out - S.lat; if (over <= 0) return;
    const into = S.latV * sd; S.lat -= sd * (S.noseT > 0 ? Math.min(over, 11 * h) : over); if (into > 0) { if (into > 2.5) { S.v -= Math.min(7, into * 0.55) * (this.rookie ? 0.6 : 1); this.hits++; this.on('wall', sd, into); } S.latV = -into * sd * 0.28; } S.scrape = 1; S.scrapeSd = sd; S.v -= (this.rookie ? 5 : 8.5) * h; S.cutHit = true; if (S.drift === sd) { S.drift = 0; S.cool = 0.6; }
  }
  /** How the body sits on its springs: slide angle, squat and dive, roll, ride. Gears, heat and flaps too. */
  #sit(h, st, k, fly, after, acc) {
    const S = this.me, D = this.car.drive; S.acc = damp(S.acc, acc, 9, h); spring(S, 'psi', 'psiV', S.drift ? S.drift * D.slide.hold * (0.50 + 0.22 * Math.abs(st)) * clamp(S.driftT * 4, 0.3, 1) : S.aqua * 0.09 * Math.sin(S.s * 0.16), S.drift ? 1.55 : 1.9, S.drift ? 0.8 : 0.52, h);
    const slope = S.air ? this.course.fly.slope(S.s) : 0; spring(S, 'pitch', 'pitchV', S.air ? slope * 0.85 + 0.015 : clamp(S.acc, -34, 30) * 0.0020 + (S.burn ? 0.014 : 0), S.air ? 0.55 : 2.0, 0.42, h);
    const lean = -k * S.v * S.v * 0.35 + (S.drift ? -S.drift * 13 : 0) - st * S.v * 0.10; spring(S, 'roll', 'rollV', S.air ? S.latV * 0.014 : clamp(lean * 0.0027, -0.052, 0.052), 1.9, 0.38, h);
    const bump = S.air ? 0 : (Math.sin(S.s * 0.83) * 0.6 + Math.sin(S.s * 0.31 + 1) * 0.8) * 0.0035 * clamp(S.v / 50, 0, 1.3); spring(S, 'hv', 'hvV', S.air ? 0.07 : bump - Math.max(0, S.acc) * 0.0004 - S.aqua * 0.012, 2.4, 0.33, h); S.hv = clamp(S.hv, -0.075, 0.13); S.pitch = clamp(S.pitch, -0.30, 0.22);
    S.spin += S.v * h / 0.36; S.wheel = damp(S.wheel, S.drift ? -S.psi * 0.75 : st * 0.20 + k * 2.6, 14, h);
    const one = D.gearless, lo = one ? 0 : GEARS[S.gear], hi = one ? 108 : GEARS[S.gear + 1]; if (one) S.gear = 0; else if (S.v > hi * 0.985 && S.gear < 6) { S.gear++; S.shift = 0.16; S.pop = 0.13; S.pitchV -= 0.10; this.on('shift', S.gear); } else if (S.v < lo * 0.86 && S.gear > 0) S.gear--;
    const t = this.wait, goal = one ? 0.04 + 0.98 * clamp(S.v / hi, 0, 1) : this.phase === 'grid' ? 0.28 + 0.42 * Math.max(0, Math.sin(clamp((2.0 - t) * 3.4, 0, Math.PI))) + 0.52 * sstep(0.75, 0.1, t) : S.shift > 0 ? 0.5 : 0.50 + 0.50 * clamp((S.v - lo) / (hi - lo), 0, 1); S.rpm = damp(S.rpm, after ? 0.22 + S.v / 150 : S.air ? 1.02 : goal, 11, h);
    S.hot = damp(S.hot, S.brake * clamp(S.v / 30, 0, 1) + (S.drift ? 0.5 : 0), S.brake > 0.3 || S.drift ? 1.8 : 0.45, h); S.heat = damp(S.heat, S.burn ? 1 : 0.25 + S.rpm * 0.2, S.burn ? 3 : 0.5, h);
    S.wing = damp(S.wing, this.phase === 'grid' ? sstep(1.5, 0.9, t) * 0.6 : S.v > 26 || after ? 1 : 0.6, 3.4, h); S.tilt = damp(S.tilt, S.brake > 0.4 ? 0.62 : S.drift ? 0.20 : S.air ? -0.12 : 0.02, 7, h);
  }

  /* ---------------------------------------------------------------- the rivals: the same road, their own speed, their own habits. None of them waits for you. */
  /** The inside of the bend that comes, as a place across the road. */
  line(s) { let k = 0; for (let d = 10; d < 70; d += 12) k += this.course.kap(s + d); return clamp(k * 170, -1, 1) * (this.course.hw(s) - 3.2); }
  #speed(r) {
    if (r.tune) return r.tune - r.err;
    const w = r.who, h = w.habit, k = Math.abs(this.course.kap(r.s + (h === 'brave' ? 2 : 12))), p = clamp((r.s - this.road.start) / (this.road.finish - this.road.start), 0, 1); let f = lerp(w.pace, w.bends, sstep(0.003, 0.006, k)) + w.early * (1 - sstep(0.2, 0.36, p)) + w.late * sstep(0.7, 0.8, p);
    if (h === 'nervous') f += keyed(this.wetAt, r.s) > 0.6 ? -0.006 : 0.005; if (h === 'brave') f += 0.002;                                               // Jitter does not trust wet roads; Flare gets back what his wide bends cost him
    return (this.#pace(r) * f + r.burn * 15) * r.ease - r.err;
  }
  /** The road's own speed for the others. road.others: how quick they are here (1), for a road that gives a good driver little to win with. */
  #pace(r) { return keyed(this.road.pace, r.s) * (this.road.others || 1); }
  /** See EASY. par: how far the road's own pace would have come by now. */
  #easy(h) {
    const S = this.me; this.par += keyed(this.road.pace, S.s) * this.level * h; this.mean = damp(this.mean, S.v, 0.12, h); if (Math.abs(S.steer) > 0.05) this.hands = this.time;
    const next = this.time > 4 ? this.#company(h) : null; if (this.time < 9 || this.idle) return; const slow = sstep(1.0, 0.95, (S.s - this.road.start) / this.par), left = Math.max(900, this.road.finish - S.s);
    for (const r of this.rivals) { const back = EASY[r.who.habit], d = r.s - S.s; if (!back || r === next || d < SIGHT || r.s > this.road.finish) continue; const own = this.#pace(r) * (r.who.pace + r.who.bends) / 2 + 1.5, want = this.mean * (1 - (d + back) / left); r.ease = damp(r.ease, clamp(lerp(1, want / own, slow), 0.74, 1), 0.5, h); if (r.ease < 0.93) r.boost = 0; }
  }
  /** Nobody who steers drives alone: the last car lets itself be passed in the first seconds, the next one ahead waits out of sight, and when the road is empty one of those behind comes past. Whoever has been passed goes on at his own pace. The leader is the hare: in sight, but only quick drivers catch him (QUICK; they can win their first race). Nobody else is made faster than he is, except the one who comes past somebody slow or fights for the lead. Returns the car ahead. */
  #company(h) {
    const S = this.me, end = this.road.finish, ahead = (S.s - this.road.start) / this.par, slow = sstep(1.0, 0.96, ahead), to = (r, v, k, most = 1) => { r.ease = damp(r.ease, clamp(v / (this.#pace(r) * (r.who.pace + r.who.bends) / 2 + 1.5), 0.7, most), k, h); r.boost = 0; }; let next = null, last = null; this.pulse = damp(this.pulse, S.v, 0.5, h);
    for (const r of this.rivals) { if (r.s > S.s) { if (!next || r.s < next.s) next = r; } else { if (!last || r.s > last.s) last = r; if (r !== this.guest && S.s - r.s > 8) r.ease = damp(r.ease, 1, 0.3, h); } } const d = next ? next.s - S.s : 1e4;
    if (this.idle) { this.guest = null; for (const r of this.rivals) if (r.ease < 1) r.ease = damp(r.ease, 1, 0.9, h); return next; }                                   // who only watches sees a car ahead, but wins nothing
    if (this.guest && (this.guest.s - S.s > 25 || S.s - this.guest.s > 160 || S.s > end - 700)) this.guest = null; if (!this.guest && !this.hunter && last && d > 150 && S.s - last.s < 130 && S.s < end - 1000 && this.time > 12 && (slow > 0.3 || (!next && !this.duel && ahead < QUICK + 0.02 && this.time - this.first > 5))) { this.guest = last; if (!next) this.duel = true; } if (this.guest) to(this.guest, this.pulse + 7, 1.2, 1 + 0.12 * Math.max(slow, this.duel ? 0.6 : 0)); if (next) this.first = this.time;
    for (const r of this.rivals) if (r !== next && r !== this.guest && r.s - S.s > 180 && r.s < end) to(r, this.pulse - clamp((r.s - S.s - 170) * 0.08, 0, 14), 0.5);
    if (!next || next === this.guest || next.s > end) return next; const lead = next.who.habit === 'leader';
    if (lead && slow > 0.5 && S.s > end - 1500) next.ease = damp(next.ease, 1, 0.8, h); else if (lead && ahead < QUICK && d < 45) to(next, this.pulse + 4, 1.5, 1.2); else if (this.place === this.of && this.time < 45) to(next, this.pulse - 6, 1); else if (d > 105) to(next, this.pulse - clamp((d - 95) * 0.12, 3, 18), 0.9); else if (next.ease > 1.005 || (d > 30 && next.ease < 0.995)) to(next, this.pulse + (lead && ahead < QUICK ? 0.6 : -1.2), 0.6); return next;
  }
  /** Whoever leads is hunted, so that the finest part of the road is not the emptiest: one of the others (the player's own rival, if he is near) stays within reach, from 45 % of the road on he sits 14 m behind, and every ten seconds he comes up beside the player, shows his lamps, sounds his horn and falls back. On the last 900 m he shows what he has left: one time he lets go, one time he fights door to door, one time he attacks.
   *  He never wins by a trick: `most` is 2 % above what the player himself has made of the road in the last ten seconds, nitro and all; only to come up beside a player without nitro he may be 3.5 m/s quicker for a moment, never on the last 900 m. A nitro shakes him off, a wall lets him by. Whoever is new is never attacked. */
  #hunt(h) {
    const S = this.me, { road } = this, end = road.finish, mine = keyed(road.pace, S.s); this.sum += mine * h; const L = this.trail; if (!L.length || this.time - L.at(-1)[0] > 0.5) { L.push([this.time, S.s, this.sum]); if (L.length > 21) L.shift(); }
    let q = this.hunter; const asleep = this.time - Math.max(0, this.touched) > 14; if (q && (q.s > S.s + 2.5 || asleep)) { q.tune = 0; q.ease = 1; this.hunter = q = null; } if (this.time < 4 || asleep || this.solo) return; const p = (S.s - road.start) / (end - road.start), late = S.s > end - 900;
    if (!q) { if (this.place !== 1 || late) return; for (const r of this.rivals) if (r !== this.guest && (!q || r.s > q.s)) q = r; const own = this.rivals[this.foe]; if (own && S.s - own.s < 70) q = own; if (!q || q === this.guest) return; this.hunter = q; this.huntT = 0; this.close = 0; this.mood = this.rnd(); q.tune = q.v; }
    const gap = S.s - q.s, f = (S.s - L[0][1]) / Math.max(1, this.sum - L[0][2]), most = Math.max(1.02 * f * keyed(road.pace, q.s), late || S.burn ? 0 : S.v + 3.5), slip = !this.rookie && S.v < 0.76 * f * mine ? this.#pace(q) * q.who.bends * 0.97 : 0; /* the player has lost his speed: nobody waits for that */ let want = 24;
    if (late) want = this.mood < 0.45 ? 34 : this.rookie || this.mood < 0.78 ? 4 : -8; else if (p > 0.45) { this.huntT += h; want = 12; if (this.huntT > 5.5 && Math.abs(this.course.kap(S.s + S.v * 0.8)) < 0.0035) { want = 2.7; if (gap < 9 && this.close === 0) { this.close = 1; this.#signal(q, 'flash2'); } if (gap < 4) { this.close += h; if (this.close > 1.4) { this.#signal(q, 'honk'); this.huntT = 0; this.close = 0; } } if (this.huntT > 18) this.huntT = this.close = 0; } }
    const far = gap - want, v = Math.max(slip, clamp(S.v + Math.min(0, S.acc) * 0.8 + (far > 0 ? Math.min(far * 0.4, Math.sqrt(far * 7), 9) : Math.max(far * 0.9, -14)), 0, most)); q.tune = damp(q.tune, v, v < q.tune ? 14 : 3, h); q.boost = 0;
  }
  /** Days of close passes: those ahead drive a little slower than the player, one behind the other with room between them, those he has passed stay a little behind, and as soon as fewer than two are in front the next one of them comes by and lets himself be overtaken again. On the last metres everybody drives for himself. */
  #parade(h) {
    const S = this.me, end = this.road.finish, pace = keyed(this.road.pace, S.s); this.pulse = damp(this.pulse, clamp(S.v, pace * 0.72, pace * 1.12), 0.8, h); if (this.time < 3 || S.s > end - 350) { for (const r of this.rivals) r.tune = 0; return; }
    const L = (this.order ||= [...this.rivals]).sort((a, b) => a.s - b.s); let front = 0, back = 0; if (this.guest && this.guest.s - S.s > 20) this.guest = null; for (const r of L) if (r.s > S.s && r.s - S.s < 90) front++;
    const go = (r, v) => { r.tune = damp(r.tune || r.v, Math.max(v, 20), 2, h); r.boost = 0; };
    for (let i = L.length - 1; i >= 0; i--) { const r = L[i], d = S.s - r.s; if (d < 0) continue; if (!this.guest && front < 2 && d > 6 && d < 150) this.guest = r; if (r !== this.guest) go(r, this.pulse + clamp((d - 28 - 14 * back++) * 0.12, -6, 9)); }
    let n = 0; for (const r of L) { const d = r.s - S.s; if (d >= 0 && r !== this.guest) go(r, this.pulse - 5.5 - clamp((d - 30 - 26 * n++) * 0.08, -7, 12)); } if (this.guest) go(this.guest, this.pulse + 10);
  }
  /** Each of them has his own way:
   *  Dash (sprinter)  off like a shot and through every short cut; out of breath later, then he lets you by and waves with his lamps
   *  Bruno (blocker)  slides in front of you three times, then he gives up; honks when you are past
   *  Flare (brave)    brakes too late: once or twice in a race a sharp bend carries him out to the wall
   *  Jitter (nervous) unsure on wet roads, slips when you sit in his mirrors, beeps when you come beside him
   *  Regent (leader)  never makes a mistake, greets with his lamps whoever gets past him
   *  Signals change nothing in the race; they are told to on('signal', rival, how). */
  #signal(r, how) { if (this.time < r.silent || this.time < this.hush) return; r.silent = this.time + 5; this.hush = this.time + 1.4; r.sign = how; r.signT = 0; this.on('signal', r, how); }
  /** Something went wrong: he loses speed, the car swings, the brake lights flicker. */
  #mistake(r, cost, slide) { r.err = Math.max(r.err, cost); r.slide = slide; r.shake = 0.13; r.nitro = Math.max(r.nitro, 1.5); this.on('rivalSlip', r); }
  /** The sharp bends in which Flare will come out too wide in this race. */
  #slips() { const { road } = this, L = (road.bends || []).filter(([a, b, k]) => Math.abs(k) > 0.0052 && b - a > 60 && a > road.start + 500 && b < road.finish - 500); const out = []; for (let i = 0; i < 2 && L.length; i++) { const [q] = L.splice(this.rnd() * L.length | 0, 1); out.push({ at: q[0] + (q[1] - q[0]) * 0.45, side: -Math.sign(q[2]) }); } return out; }
  /** Lamps, wobbling, and what he wants to tell you. */
  #manners(r, h, gap, racing) {
    const S = this.me, w = r.who.habit, beside = Math.abs(r.lat - S.lat); r.shake = damp(r.shake, 0, 1.5, h);
    if (r.sign) { r.signT += h; const t = r.signT, f = { flash: t < 0.12, flash2: t % 0.26 < 0.13 && t < 0.5, flash3: t % 0.22 < 0.11 && t < 0.64, wave: t % 0.44 < 0.24 && t < 1.2, honk: t < 0.35, beep: t % 0.2 < 0.1 && t < 0.4 }[r.sign]; r.flash = damp(r.flash, f ? 1 : 0, f ? 60 : 22, h); if (t > 1.4) r.sign = null; } else r.flash = damp(r.flash, 0, 22, h); if (!racing) return;
    if (Math.abs(gap) < 14 && S.v > 30) r.duel += h; r.besideT = Math.abs(gap) < 3.6 && beside < 3.3 ? r.besideT + h : 0; if (w === 'nervous' && r.besideT > 0.7) this.#signal(r, 'beep');
    // letting one by: Dash when he is out of breath, Bruno when he has given up
    const p = (r.s - this.road.start) / (this.road.finish - this.road.start), tired = (w === 'sprinter' && p > 0.3) || (w === 'blocker' && r.blocks <= 0); r.letT = tired && gap < -4.5 && gap > -18 && beside < 3 && S.v > r.v - 2 ? r.letT + h : Math.max(0, r.letT - h); if (r.letT > 0.9) { r.letT = -9; const hw = this.course.hw(r.s), sd = Math.sign(r.lat - S.lat) || 1; if (!this.steady) { r.want = (hw - sd * S.lat > 5.2 ? sd : -sd) * (hw - 2.3); r.think = 2.4; } this.#signal(r, 'wave'); }                                                             // to the side he is on already, unless there is no room for him: never across the player's way
    if (r.wide.length && r.s > r.wide[0].at) { const q = r.wide.shift(); if (this.steady && Math.abs(gap) < 34) return; this.#mistake(r, 7, -q.side * 0.42); r.want = q.side * (this.course.hw(r.s) - 1.75); r.think = 1.3; }
  }
  #rival(r, h) {
    if (this.phase === 'grid') { if (this.foe === r.i && !r.sign && this.wait < 1.5 && !r.silent) { r.silent = 0.01; r.sign = 'flash2'; r.signT = 0; this.on('signal', r, 'flash2'); } if (r.sign) { r.signT += h; r.flash = damp(r.flash, r.signT % 0.26 < 0.13 && r.signT < 0.5 ? 1 : 0, 40, h); if (r.signT > 1.2) r.sign = null; } return; } const { course, road, me: S } = this, hw = course.hw(r.s), k = course.kap(r.s), fly = course.inAir(r.s), racing = this.phase === 'race', gap = S.s - r.s, w = r.who.habit; let goal = this.#speed(r); r.err = damp(r.err, 0, 0.8, h); r.hit = Math.max(0, r.hit - h); r.think -= h;
    if (r.s > road.finish) { const ahead = r.s > S.s; goal = racing ? Math.min(goal, 58) : Math.max(4, S.v + (ahead ? 5 + r.i * 1.5 : -4 - r.i) * Math.exp(-this.after / 12)); if (r.think < 0) { r.think = 2; r.want = (r.i % 2 ? 1 : -1) * (hw - 2.2); } }
    else {
      // nitro on open road
      r.nitro -= h; if (r.nitro < 0 && k * k < 4e-6 && !fly && r.v > 50) { r.nitro = 2.2 / r.who.nitro * (0.8 + 0.4 * this.rnd()); r.boost = 2.2; } r.boost = Math.max(0, (r.boost || 0) - h); r.burn = damp(r.burn, r.boost > 0 ? 1 : 0, 6, h);
      if (w === 'nervous' && racing && !this.steady) { r.nerves = gap < -4 && gap > -17 && Math.abs(r.lat - S.lat) < 3.2 ? r.nerves + h : Math.max(0, r.nerves - h * 0.6); if (r.nerves > 1.5) { r.nerves = -4; this.#mistake(r, 11, (this.rnd() < 0.5 ? -1 : 1) * 0.55); r.want = clamp(r.lat + Math.sign(r.slide) * 4, -hw + 1.7, hw - 1.7); r.think = 0.9; } }
      this.#manners(r, h, gap, racing);
      const near = this.steady && racing && Math.abs(gap) < 34; if (near && r.think < 0.1) { r.think = 0.1; if (gap <= 2.2) r.want = r.lat; }
      if (r.think < 0) {
        r.think = 0.9 + this.rnd() * 1.4; r.want = this.line(r.s + 10) * (w === 'brave' ? 0.95 : 0.75) + r.taste * 3.4; const c = road.cuts?.[0];
        if (c && w === 'sprinter' && r.s > c.from - 130 && r.s < c.to) { r.want = c.side * (hw + c.gap + c.width / 2); r.think = 0.2; }
        else if (w === 'blocker' && racing && !this.steady && gap < -5 && gap > -26 && r.blocks > 0) { r.want = S.lat; r.blockT += r.think; if (r.blockT > 3) { r.blockT = 0; r.blocks--; r.think = 2.5; r.want = -Math.sign(S.lat || 1) * (hw - 2.4); } }
        for (const p of road.pools || []) if (p[0] > r.s && p[0] - r.s < 90 && Math.abs(r.want - p[1]) < p[3] / 2 + 1.2) r.want = p[1] > 0 ? p[1] - p[3] / 2 - 1.6 : p[1] + p[3] / 2 + 1.6;
      }
      for (const o of this.rivals) if (o !== r && o.s > r.s && o.s - r.s < 13 && Math.abs(o.lat - r.want) < 2.5) r.want = o.lat + (o.lat > 0 ? -2.9 : 2.9);
      if (racing && gap > (r === this.hunter ? -4 : 2.2) && gap < 30) { // behind the player: it stays out of the camera, and passes only beside it. The guest (see #company) chooses one side and stays there as long as there is room, in a narrow street, too; right beside the player nobody changes sides
        const guest = r === this.guest || r === this.hunter || this.steady, apart = Math.abs(r.lat - S.lat), side = guest && r.way && (gap > 8 || apart < 1) && (r.way > 0 ? hw - S.lat : hw + S.lat) > 3.4 ? r.way : apart > (gap < 12 ? 1 : 2) ? Math.sign(r.lat - S.lat) : S.lat > 0 ? -1 : 1, room = side > 0 ? hw - S.lat : hw + S.lat, clear = apart >= (guest ? 2.15 : 4.0); r.way = guest ? side : 0; if (gap < 12 || r.v > S.v - 2) { r.want = S.lat + (guest || room > 5.8 || gap < 12 ? side : -side) * (this.steady || r === this.hunter ? 3.0 : 4.8); r.think = Math.max(r.think, 0.3); }
        const c = road.cuts?.[0]; if (c && S.s > c.from && S.s < c.to + 60) r.want = -c.side * (hw - 2.3);                                       // the player comes out of the passage: leave that side free
        if (!clear && gap > 7) goal = Math.min(goal, S.v + (gap - 17) * 0.7); else if (!clear && gap > 2.2) goal = Math.min(goal, S.v - 7);
      }
    }
    const d = goal - r.v; r.v = Math.max(0, r.v + clamp(d * 1.4, -22, (28.5 + (w === 'sprinter' ? 2.5 : 0)) * (1 - r.v / 112)) * h * (fly ? 0.2 : 1)); r.brake = damp(r.brake, d < -4 && r.s < road.finish ? 1 : 0, 9, h);
    const L = course.lane(r.s, r.lat, this.L); r.want = clamp(r.want, L.lo + 1.7, L.hi - 1.7); r.latV = damp(r.latV, clamp((r.want - r.lat) * 1.6, -7.5, 7.5), 3.6, h); r.lat = clamp(r.lat + r.latV * h, L.lo + 1.2, L.hi - 1.2); r.s += r.v * h / clamp(1 - k * r.lat, 0.82, 1.22);
    const bend = clamp(k * (w === 'brave' ? 120 : 95), -0.65, 0.65); r.slide = damp(r.slide, 0, 1.6, h); r.psi = damp(r.psi, (fly ? 0 : bend * clamp(r.v / 45, 0, 1)) + r.latV * 0.014 + r.slide + r.shake * Math.sin(this.time * 15 + r.i) + (w === 'nervous' && !fly && keyed(this.wetAt, r.s) > 0.6 ? 0.022 * Math.sin(this.time * 4.1) : 0), 4 + r.shake * 60, h); r.roll = damp(r.roll, clamp(k * r.v * r.v * 0.0013, -0.05, 0.05), 5, h); r.pitch = damp(r.pitch, fly ? course.fly.slope(r.s) : r.brake > 0.5 ? -0.02 : 0.012, fly ? 2 : 6, h);
    r.spin += r.v * h / 0.36; if (r.air && !fly) { r.land = 1; this.on('rivalLand', r); } r.air = fly; r.land = damp(r.land, 0, 5, h);
  }

  /** Cars that touch. The rival gives way more than the player, and nobody is pushed into a wall. */
  #contacts() {
    const S = this.me, R = this.rivals; for (let i = 0; i < R.length; i++) {
      const a = R[i]; for (let j = i + 1; j < R.length; j++) { const b = R[j], ds = b.s - a.s, dl = b.lat - a.lat; if (Math.abs(ds) < 4.9 && Math.abs(dl) < 2.2) { const p = (2.2 - Math.abs(dl)) * 0.5 * (dl >= 0 ? 1 : -1); a.lat -= p; b.lat += p; } }
      const ds = a.s - S.s, dl = a.lat - S.lat; if (this.phase === 'grid' || Math.abs(ds) > NEAR_CAR || Math.abs(dl) > 2.12) continue; const L = this.course.lane(S.s, S.lat, this.L), deep = 2.12 - Math.abs(dl), along = NEAR_CAR - Math.abs(ds), sd = dl >= 0 ? 1 : -1, heft = this.car.drive.heft; a.closest = -1;
      if (along < deep * 1.1 && Math.abs(dl) < 1.5) { // nose to tail
        const rel = ds > 0 ? S.v - a.v : a.v - S.v; if (ds > 0) { S.s -= along * 0.5; a.s += along * 0.5; if (rel > 0) { a.v += rel * 0.7; S.v -= rel * 0.55 / heft; } } else { a.s -= along; a.v = Math.min(a.v, S.v - 1); } this.#knock(a, 0, clamp(Math.abs(rel) / 14, 0.25, 1));
      } else { // side by side
        const wall = sd > 0 ? S.lat - L.lo : L.hi - S.lat, mine = wall < 2.6 ? 0 : 0.4 / heft; a.lat += sd * deep * (1 - mine); S.lat -= sd * deep * mine; const rel = Math.max(1.5, (S.latV - a.latV) * sd); a.latV += sd * rel * 0.75; S.latV -= sd * rel * (mine ? 0.45 / heft : 0.2); a.think = 0.7; a.want = a.lat + sd * 1.8; this.#knock(a, sd, clamp(rel / 9, 0.2, 1));
      }
    }
  }
  #knock(r, sd, k) { if (r.hit > 0) return; r.hit = 0.45; r.slide = sd * 0.22 * k; this.on('knock', r, sd, k); this.#signal(r, 'honk'); }

  /** Places, slipstream, close passes, sectors, the line. */
  #standing(h) {
    const S = this.me, { road } = this; let place = 1, slip = 0, of = -1; if (this.phase === 'grid') return;
    for (const r of this.rivals) {
      const d = r.s - S.s, dl = Math.abs(r.lat - S.lat); if (d > 0) place++; if (d > 5 && d < 34 && dl < 1.9 && S.v > 40 && !S.air) { const k = (1 - dl / 1.9) * sstep(34, 16, d); if (k > slip) { slip = k; of = r.i; } } if (this.phase !== 'race') continue;
      if (Math.abs(d) < 5) { if (r.closest === 9) r.from = Math.sign(d); if (r.closest >= 0) r.closest = Math.min(r.closest, dl); } else { if (r.closest > 0 && r.closest < (this.steady ? 3.4 : 3.0) && Math.abs(r.v - S.v) > 1.5 && S.v > 40) { const own = r.from > 0 && d < 0 && this.time - this.touched < 3; if (own) this.near++; S.nitro = Math.min(1, S.nitro + 0.07); this.on('near', r, own); } r.closest = 9; }                   // near counts how often the player got past somebody at arm's length, with his hands on the wheel (nobody has steered for three seconds: the car rolled past by itself); whoever comes past him closely only gives the gust and the little nitro
      if (Math.abs(d) < 3 && r.side !== undefined && r.side !== Math.sign(d) && Math.abs(r.v - S.v) > 0.5) { this.on('pass', r); r.swaps++; const h = r.who.habit; this.#signal(r, d < 0 ? { sprinter: 'flash', blocker: 'honk', brave: 'flash3', nervous: 'beep', leader: 'flash2' }[h] : h === 'brave' ? 'flash' : 'wave'); } if (Math.abs(d) < 6 || r.side === undefined) r.side = Math.sign(d) || 1;
    }
    S.slip = damp(S.slip, slip, 4, h); S.slipOf = of; if (this.phase !== 'race') return; if (slip > 0.3) S.latV += clamp(this.rivals[of].lat - S.lat, -1, 1) * 1.2 * h; if (place !== this.place) { const was = this.place; this.place = place; this.on('place', place, was); }
    // nobody has to drive on for ever: 25 seconds after the last of the others, or when the car has not got anywhere for 20 seconds
    this.lonely = this.rivals.length && this.rivals.every((r) => r.s > road.finish) ? this.lonely + h : 0; if (S.s - this.mark > 8) { this.mark = S.s; this.stuck = 0; } else this.stuck += h; if (!this.out && (this.lonely > 25 || this.stuck > 20) && S.s < road.finish - 60) { this.out = { s: S.s, still: this.stuck > 20 }; this.on('out'); }
    const n = this.sectors.length, marks = road.sectors; if (n < marks.length && S.s >= marks[n]) { this.sectors.push(this.time); this.on('sector', n, this.time); }
    if (S.s >= road.finish) { this.sectors.push(this.time); this.phase = 'after'; this.after = 0; this.cruise = S.v; S.drift = 0; S.burn = 0; this.on('finish', place); }
  }
}

/** Drives like a good player: for tests, trailers and posters only. dare: where the last nitro goes. */
export function goodDriver(race) {
  const S = race.me, { course, road } = race, hw = course.hw(S.s), c = road.cuts?.[0]; let want = race.line(S.s + 12), quick = 0, fire = false, through = false;
  if (c && S.s > c.from - 105 && S.s < c.to) { through = true; want = c.side * (hw + c.gap + c.width / 2); if (S.s < c.from - Math.max(40, c.open * 0.8)) want = c.side * (hw - 2.2); }
  if (!through) {
    for (const p of road.pools || []) if (p[0] > S.s - 8 && p[0] - S.s < 80 && Math.abs(want - p[1]) < p[3] / 2 + 1.4) want = p[1] > 0 ? p[1] - p[3] / 2 - 1.8 : p[1] + p[3] / 2 + 1.8;
    for (const r of race.rivals) { const d = r.s - S.s; if (d > 3 && d < 46 && S.v > r.v - 3 && Math.abs(r.lat - want) < 3.0) { const room = r.lat > 0 ? r.lat - 3.3 : r.lat + 3.3; want = Math.abs(room) < hw - 1.5 ? room : -Math.sign(r.lat) * 3; } if (Math.abs(d) < 6 && Math.abs(r.lat - S.lat) < 3.2) want = S.lat + (S.lat > r.lat ? 1.4 : -1.4); }
    want = clamp(want, -hw + 1.9, hw - 1.9);
  }
  const k = course.kap(S.s + 5), D = race.car.drive; let steer = clamp((want - S.lat) * 0.30 - S.latV * 0.085 + k * S.v * S.v * 0.9 / D.nerve / D.side * 0.8, -1, 1);
  if (!through) for (const [a, b, kb] of road.bends) if (Math.abs(kb) > 0.004 && S.s > a - 4 && S.s < b - 24) { const sd = Math.sign(kb); if (!S.drift) { steer = sd; quick = 1; } else steer = sd * clamp(0.62 + sd * (race.line(S.s) * 0.75 - S.lat) * 0.16 - sd * S.latV * 0.05, 0.38, 1); }
  const open = Math.abs(course.kap(S.s + 30)) < 0.003 && Math.abs(course.kap(S.s + 90)) < 0.004 && !course.inAir(S.s + 140); if (S.nitro > 0.55 && open && !through) fire = true; if (S.nitro > 0.2 && S.s > road.finish - 380 && S.s < road.finish - 60) fire = true;
  return { steer, quick, brake: 0, fire };
}
