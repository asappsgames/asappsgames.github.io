// The best moment of a race once more, from the roadside: shown behind the card at the end, where the car would otherwise only roll into the sunrise.
//   Tape    keeps where all cars were, twenty times a second (at most 1.3 MB, one block a minute, used again in the next race)
//   judge   what the race itself reports (jump, slide, overtaking, close pass) gets points; the best one is shown, or none
//   Film    plays it: me and rivals look like those of race.js to everybody who draws them, shot is where the camera stands (like the flight at the opening: eye, aim, fov, k)
import { V3, clamp, lerp, sstep } from './util.js';

const RATE = 20, ROWS = RATE * 60, LONGEST = 4;                                                       // samples a second, samples in a block, blocks
const NOW = ['s', 'lat', 'v', 'latV', 'psi', 'pitch', 'roll', 'hv', 'wheel', 'wing', 'tilt'], REST = ['brake', 'burn', 'burnT', 'pop', 'drift', 'landT', 'airT', 'scrape', 'scrapeSd', 'aqua', 'heat', 'hot', 'rpm'], THEM = ['s', 'lat', 'v', 'latV', 'psi', 'pitch', 'roll', 'brake', 'burn', 'land', 'flash'], HOLD = new Set(['drift', 'scrapeSd', 'burnT', 'landT', 'airT']);     // HOLD: not blended between two samples
const A = NOW.length, B = A + REST.length, PAINT = B + 5 * THEM.length, WIDE = PAINT + 3;                                                    // PAINT: what lies on the paint (coat.js)

export class Tape {
  constructor() { this.blocks = []; this.n = 0; this.moments = []; }
  reset() { this.n = 0; this.next = 0; this.moments.length = 0; }
  /** Call after every step of a race. */
  add(race, paint) {
    if (race.time < this.next || this.n >= ROWS * LONGEST) return; this.next += 1 / RATE; const b = this.n / ROWS | 0, q = (this.blocks[b] ||= new Float32Array(ROWS * WIDE)), S = race.me; let o = (this.n - b * ROWS) * WIDE; this.n++;
    for (const k of NOW) q[o++] = S[k]; for (const k of REST) q[o++] = +S[k] || 0; for (const r of race.rivals) for (const k of THEM) q[o++] = r[k] || 0; o = (this.n - 1 - b * ROWS) * WIDE + PAINT; q[o] = paint.x; q[o + 1] = paint.y; q[o + 2] = paint.z;
  }
  get end() { return Math.max(0, (this.n - 1) / RATE); }
  /** One number at a time: column c, blended; round: along a smooth curve. */
  read(t, c, how) {
    const f = clamp(t * RATE, 0, Math.max(0, this.n - 1.001)), i = f | 0, u = f - i, g = (j) => { j = clamp(j, 0, this.n - 1); return this.blocks[j / ROWS | 0][(j % ROWS) * WIDE + c]; }; if (how === 'hold') return g(i); const p1 = g(i), p2 = g(i + 1); if (how !== 'round') return p1 + (p2 - p1) * u;
    const p0 = g(i - 1), p3 = g(i + 2); return p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)));
  }
  /** Water, dust and snow on the paint at that moment, into a Vector4. */
  paint(t, out) { return out.set(this.read(t, PAINT), this.read(t, PAINT + 1), this.read(t, PAINT + 2), out.w); }
  s(t) { return this.read(t, 0, 'round'); }
  lat(t) { return this.read(t, 1, 'round'); }
  /** Where a rival was: metre, and place across the road. */
  rival(i, t) { return [this.read(t, B + i * THEM.length, 'round'), this.read(t, B + i * THEM.length + 1, 'round')]; }

  /** Something happened: kind 'pass' | 'near' | 'slide' | 'jump', at: seconds of the race (from, to: of a slide or a jump), points: how much it is worth (about 0 to 100), rival: number. */
  note(m) { if (this.moments.length < 200) this.moments.push(m); }
  /** The best moment, or null when nothing was worth showing. */
  best(least = 45) { let b = null; for (const m of this.moments) if (m.points >= least && m.at > 4 && m.at < this.end - 0.2 && (!b || m.points > b.points)) b = m; return b; }
}

const E = new V3(), Q = new V3(), K = new V3(), R = new V3(), U = new V3(), F = new V3(), DIR = new V3(), SIDE = new V3(), TOP = new V3(), C = new V3(), lane = {}, line = {}, AIR = 0.90, CAR = { long: 4.6, mid: 0, broad: 2.1, high: 1.2 };     // AIR: the part of the free screen the car may fill
export class Film {
  constructor(tape) {
    this.tape = tape; this.on = false; this.shot = { eye: new V3(), aim: new V3(), fov: 40, k: 1 }; this.spot = new V3(); this.slow = 1; this.phase = 'race'; this.near = 0;
    this.me = { now: {}, old: {}, slip: 0, slipOf: -1, steer: 0, scrape: 0 }; for (const k of NOW) this.me.now[k] = 0; this.me.now.spin = 0; this.rivals = [];
  }
  /** moment: of Tape.best(). place: the road and what stands on it (place.js). round: 0, 1, ... each shows it from other places. rig: camera.js, for its lens. */
  open(moment, place, rivals, rig, round) {
    const { tape } = this, { course } = place; this.kits = place.kits; const m = this.moment = moment, jump = m.kind === 'jump', slide = m.kind === 'slide'; this.course = course; this.rig = rig; this.round = round % 2; this.on = true; this.phase = 'race';
    this.rivals = rivals.map((r, i) => Object.assign(this.rivals[i] || { now: { spin: 0 } }, { i: r.i, who: r.who }));
    this.from = Math.max(0.2, jump ? m.from - 0.9 : slide ? Math.max(m.from - 0.5, m.to - 4.2) : m.at - 2.3); this.to = Math.min(tape.end, jump ? m.to + 0.9 : slide ? m.to + 0.5 : m.at + 1.5); this.t = this.from; this.shots = this.#plan(); this.i = -1; this.update(0);
  }
  close() { this.on = false; }
  /** How fast it plays: slower where it matters. */
  #pace(t) { const m = this.moment; if (m.kind === 'jump') return lerp(0.95, 0.46, sstep(m.from - 0.2, m.from + 0.15, t) * (1 - sstep(m.to - 0.1, m.to + 0.35, t))); if (m.kind === 'slide') return lerp(0.9, 0.6, sstep(m.from, m.from + 0.5, t)); return lerp(0.9, 0.42, sstep(m.at - 0.7, m.at - 0.2, t) * (1 - sstep(m.at + 0.35, m.at + 0.9, t))); }
  /** dt: seconds of the player. Returns false when it is over. this.h: seconds that passed in the race. */
  update(dt) {
    const { tape, me } = this; this.slow = this.#pace(this.t); this.h = dt * this.slow; this.t += this.h; const t = Math.min(this.t, this.to), n = me.now; let c = 0;
    for (const k of NOW) { n[k] = me[k] = tape.read(t, c, c < 2 ? 'round' : ''); c++; } for (const k of REST) { me[k] = tape.read(t, c, HOLD.has(k) ? 'hold' : ''); c++; } n.spin += n.v * this.h / 0.36; me.air = this.course.inAir(n.s);
    for (const r of this.rivals) { for (const k of THEM) { r[k] = tape.read(t, c, k === 's' || k === 'lat' ? 'round' : ''); if (k in n) r.now[k] = r[k]; c++; } r.now.spin += r.v * this.h / 0.36; } this.time = t;
    let i = this.shots.findIndex((s) => t < s.till); if (i < 0) i = this.shots.length - 1; this.cut = i !== this.i; this.i = i; this.shots[i].take(this.shot, t); return this.t < this.to;
  }

  /* ---------------------------------------------------------------- the places of the camera */
  /** When the player's car comes by a metre. */
  #when(s) { let a = this.from, b = this.to; for (let i = 0; i < 18; i++) { const t = (a + b) / 2; if (this.tape.s(t) < s) a = t; else b = t; } return (a + b) / 2; }
  /** How much room a place beside the road leaves to every car that comes by. */
  #room(s, lat) { let d = Math.abs(this.tape.lat(this.#when(s)) - lat); for (let i = 0; i < this.rivals.length; i++) for (let t = this.from - 1; t < this.to + 1; t += 0.05) { const [a, l] = this.tape.rival(i, t); if (Math.abs(a - s) < 3) d = Math.min(d, Math.abs(l - lat)); } return d; }
  /** How much of the time (0 to 1) another car stands in the way of a camera that goes with the car (ahead metres before it, side metres beside it), or the camera would even stand in it. */
  #crowd(ahead, side, a, b) { let n = 0, all = 0; for (let t = a; t < b; t += 0.08, all++) { const s = this.tape.s(t), l = this.tape.lat(t); for (let i = 0; i < this.rivals.length; i++) { const [x, y] = this.tape.rival(i, t), u = (x - s) / ahead, d = Math.abs(y - l - side * clamp(u, 0, 1)); if ((Math.abs(x - s - ahead) < 4.2 && d < 2.1) || (u > 0.15 && u < 1 && d < 1.9)) { n++; break; } } } return n / Math.max(1, all); }
  #fov(eye, aim, width, least, most = 74) { const d = Math.max(0.5, eye.distanceTo(aim)); return clamp(this.rig.fit(least, d, width, width * 0.46), least, most); }

  /** Where the eight corners of the car lie at a time, seen from eye towards aim, as tangents: [left, right, below, above]; null when it stands beside or behind the camera. */
  #span(eye, aim, t) {
    const { tape, course } = this, s = tape.s(t), Z = this.rig.size || CAR, yaw = tape.read(t, 4), c = Math.cos(yaw), n = Math.sin(yaw), y = this.#high(s); course.place(s, tape.lat(t), 0, K, R, U, F); if (y !== null) K.y = y; DIR.subVectors(aim, eye).normalize(); SIDE.set(-DIR.z, 0, DIR.x).normalize(); TOP.crossVectors(SIDE, DIR); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let i = 0; i < 8; i++) { const a = (i & 1 ? 0.5 : -0.5) * Z.broad, f = -Z.mid + (i & 4 ? 0.5 : -0.5) * Z.long; C.copy(K).addScaledVector(U, i & 2 ? Z.high : 0).addScaledVector(R, a * c + f * n).addScaledVector(F, f * c - a * n).sub(eye); const d = C.dot(DIR); if (d < 0.6) return null; const x = C.dot(SIDE) / d, q = C.dot(TOP) / d; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, q); y1 = Math.max(y1, q); } return [x0, x1, y0, y1];
  }
  /** The angle at which all of that fits into the free part of the screen. middle: as if the camera looked at the middle of the car. */
  #needs(q, middle) { const x = middle ? (q[1] - q[0]) / 2 : Math.max(-q[0], q[1]), y = middle ? (q[3] - q[2]) / 2 : Math.max(-q[2], q[3]); return this.rig.fit(1, 1, 2 * x / AIR, 2 * y / AIR); }
  /** Would the whole car fit, seen from there? */
  #fits(eye, t, most) { const { course, tape } = this, s = tape.s(t), y = this.#high(s); course.place(s, tape.lat(t), 0.5, Q); if (y !== null) Q.y = y + 0.5; const q = this.#span(eye, Q, t); return !!q && this.#needs(q, true) <= most; }
  /** Makes sure that the whole car stands in the free part of the screen, with a little air round it: the lens opens; if that is not enough, the camera looks more at the car and less at its rival; if that is not enough either, it steps back and up. */
  #whole(o, t, usual, most) {
    for (let k = 0; k < 4; k++) {
      const q = this.#span(o.eye, o.aim, t); if (q) { const f = this.#needs(q, false); if (f <= most) { o.fov = Math.max(usual, f); return; } const x = (q[0] + q[1]) / 2, y = (q[2] + q[3]) / 2, d = o.eye.distanceTo(o.aim), g = this.#needs(q, true); if (g <= most) { let a = 0, b = 1; for (let i = 0; i < 6; i++) { const m = (a + b) / 2, X = Math.max(-q[0] + x * m, q[1] - x * m), Y = Math.max(-q[2] + y * m, q[3] - y * m); if (this.rig.fit(1, 1, 2 * X / AIR, 2 * Y / AIR) <= most) b = m; else a = m; } o.aim.addScaledVector(SIDE, x * b * d).addScaledVector(TOP, y * b * d); o.fov = Math.max(usual, most); return; } }
      const g = q ? this.#needs(q, true) : 120, z = Math.min(1.7, Math.max(1.12, Math.tan(Math.min(g, 130) * Math.PI / 360) / Math.tan(most * Math.PI / 360) * 1.02)); C.subVectors(o.eye, K); C.multiplyScalar(z); o.eye.copy(K).add(C); o.eye.y += (z - 1) * 0.7; o.aim.lerp(Q.copy(K).addScaledVector(U, 0.5), 0.5);
    }
    o.fov = most;
  }
  /** Is the way free from a place beside the road to the car at a time? Only what lies between the two walls counts as free: beyond them stand houses and rocks. */
  #sees(s, lat, t) {
    const c = this.course, k = this.tape.s(t), d = s - k; if (Math.abs(d) < 10) return true; c.place(s, lat, 0, E); c.place(k, this.tape.lat(t), 0, Q); const dx = Q.x - E.x, dz = Q.z - E.z;
    for (let q = Math.min(s, k) + 4; q < Math.max(s, k) - 4; q += 6) { const r = c.row(q, line), fx = Math.sin(r.th), fz = -Math.cos(r.th), n = dx * fx + dz * fz; if (Math.abs(n) < 0.01) return false; const u = ((r.x - E.x) * fx + (r.z - E.z) * fz) / n, l = (E.x + dx * u - r.x) * -fz + (E.z + dz * u - r.z) * fx; if (u < 0 || u > 1) continue; if (!c.inAir(q) && Math.abs(l) > c.hw(q) + 0.1) return false; }
    return true;
  }
  /** Stands at the edge of the road and turns after the car. far: metres from the car's place at the time `at`; side: 1 right, -1 left, 0: where there is more room. Takes another place when the car would be hidden there; when it comes into sight late, the first shot begins later. */
  #still(at, far, side, h, till, least = 15) {
    const a = this.shotsFrom, b = Math.min(till, this.to); let best = -9, s = 0, lat = 0, seen = a; const most = this.#most(74); for (const [k, sd] of [1, 0.5, 0.1, 1.7, 2.6].flatMap((k) => [[k, side || 1], [k, -(side || 1)]])) {
      const q = this.tape.s(at) + far * k, l = sd * (this.course.hw(q) - 0.6); let n = 0, all = 0, from = b, fit = 0; const high = this.#room(q, l) < 1.9 ? Math.max(h, 2.5) : h; this.course.place(q, l, high, this.spot); for (let t = b; t >= a - 1e-6; t -= 0.12) { all++; if (this.#fits(this.spot, t, most)) fit++; if (this.#sees(q, l, t)) { n++; if (from - t < 0.2) from = t; } } const room = this.#room(q, l), g = n / all - (room < 1.9 ? 0.2 : 0) - (room < 1.35 ? 0.3 : 0) - 1.2 * (1 - sstep(0.62, 0.86, this.kits.room(this.course.place(q, l, h, E)))) + (side ? 0 : Math.min(0.06, room * 0.01)) - Math.abs(1 - k) * 0.12 - 1.1 * (1 - fit / all) - (sd === (side || sd) ? 0 : 0.05); if (g > best) { best = g; s = q; lat = l; seen = from; if (room < 1.9) h = Math.max(h, 2.5); }
    }
    if (best < 0.4) return this.#along(far < 0 ? -6.4 : 8, (side || 1) * 1.9, 0.85, till);                       // nowhere a good place: along with the car
    if (a === this.from && seen > a + 0.1 && b - seen > 0.5) this.from = this.t = this.shotsFrom = seen;
    return { till, take: (o, t) => { this.course.place(s, lat, h, o.eye); this.near = s; this.#look(t, o.aim); this.#whole(o, t, this.#fov(o.eye, o.aim, this.#broad(t), least), most); } };
  }
  /** Goes with the car: ahead metres before it (or behind, below 0), side metres beside it. */
  #along(ahead, side, h, till, turn = 0, least = 30) {
    const a = this.shotsFrom, most = this.#most(66); till = Math.min(till, this.to); { const z = this.#step(ahead, side, h, a, till, most); ahead *= z; side *= Math.min(z, 1.5); h += (z - 1) * 0.5; } let best = 9, way = [ahead, side]; for (const [k, q] of [[1, side], [1, -side], [0.72, side], [0.72, -side], [1.5, side], [1.5, -side], [1, -side * 2.4], [1, side * 2.4]]) { const c = this.#crowd(ahead * k, q, a, till); if (c < best - 0.08) { best = c; way = [ahead * k, q]; } } [ahead, side] = way; if (best > 0.25) h = Math.max(h, 2.7);
    return { till: till >= this.to ? 99 : till, take: (o, t) => {
      const u = (t - a) / Math.max(0.1, till - a), s = this.tape.s(t) + ahead * (1 - 0.18 * u), c = this.course, air = c.inAir(s) || c.inAir(this.me.now.s); let l = this.tape.lat(t) + side; if (!air) { const L = c.lane(s, l, lane), w = c.hw(s); l = clamp(l, Math.max(L.lo, L.cut ? -99 : -w) + 0.5, Math.min(L.hi, L.cut ? 99 : w) - 0.5); } c.place(s, l, h, o.eye); this.near = s;
      if (air) { const y = this.#high(this.me.now.s); if (y !== null) o.eye.y = y + h; } this.#look(t, o.aim, turn); this.#whole(o, t, this.#fov(o.eye, o.aim, air ? 6.4 : 4.8, least, 66), most);
    } };
  }
  /** How far the lens may open. An upright picture may open it further: across it still sees little. */
  #most(k) { return this.rig.cam.aspect < 0.8 ? 78 : k; }
  /** How many times further away a camera beside the car has to go, so that all of it fits. */
  #step(ahead, side, h, a, b, most) { for (let z = 1; z < 2.3; z += 0.14) { let ok = true; for (let t = a; t < b && ok; t += 0.25) { const s = this.tape.s(t); this.course.place(s + ahead * z * 0.86, this.tape.lat(t) + side * Math.min(z, 1.5), h + (z - 1) * 0.5, this.spot); const y = this.#high(s); if (y !== null) this.spot.y = y + h; ok = this.#fits(this.spot, t, most); } if (ok) return z; } return 2.3; }
  /** Height of the flight at a metre, null on the road. */
  #high(s) { const f = this.course.fly; return this.course.inAir(s) ? f.h(s) : null; }
  /** What the camera looks at: the car, and with it a rival who is close. turn: metres ahead of the car. */
  #look(t, out, turn = 0) {
    const c = this.course, n = this.me.now, y = this.#high(n.s); c.place(n.s + turn, n.lat, 0.55, out); if (y !== null) out.y = y + 0.55; const i = this.moment.rival; if (i === undefined || i === null || turn) return; const [s, l] = this.tape.rival(i, t), d = Math.abs(s - n.s), k = 0.42 * sstep(16, 5, d); if (k > 0) { c.place(s, l, 0.55, Q); const z = this.#high(s); if (z !== null) Q.y = z + 0.55; out.lerp(Q, k); }
  }
  #broad(t) { const i = this.moment.rival; if (i === undefined || i === null) return 6; const d = Math.abs(this.tape.rival(i, t)[0] - this.me.now.s); return 5.6 + 3.2 * sstep(16, 5, d); }

  #plan() {
    const m = this.moment, two = this.round === 1, side = two ? -1 : 1, list = [], add = (shot) => { this.shotsFrom = shot.till; list.push(shot); }; this.shotsFrom = this.from;
    if (m.kind === 'jump') { const mid = lerp(m.from, m.to, 0.42); if (!two) { add(this.#still(m.from, -3, 0, 0.7, m.from + 0.32)); add(this.#along(5.5, 5.2, 0.9, lerp(m.from, m.to, 0.72), 0, 34)); add(this.#still(m.to, 20, 0, 0.8, 99)); } else { add(this.#along(-7, 2.4, 1.5, mid, 6, 44)); add(this.#still(m.to, 12, 0, 0.7, 99)); } }
    else if (m.kind === 'slide') { const mid = lerp(this.from, this.to, 0.52), out = -(m.way || 1); if (!two) { add(this.#still(mid, 6, out, 0.8, mid + 0.25)); add(this.#along(7.5, out * 2.2, 0.75, 99)); } else { add(this.#along(-6.2, out * 2.2, 1.0, mid, 1.2, 44)); add(this.#still(this.to, -8, 0, 0.8, 99)); } }
    else if (!two) { add(this.#still(m.at, 9, 0, 0.75, m.at + 0.28)); add(this.#along(8.5, side * 1.8, 0.8, 99)); } else { add(this.#along(-6.6, side * 1.7, 1.15, m.at - 0.15, 2.5, 46)); add(this.#still(m.at, 26, 0, 0.9, 99)); }
    return list;
  }
}
