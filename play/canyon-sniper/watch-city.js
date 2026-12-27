// w4, the long watch over the clockwork city, from midnight to the morning. The great lamp on the hill lights every street: with each small lamp that is lost the dark comes closer, ring by ring. The machines of the king want to put it out.
// Outriders climb the winding rail: across the front of the hill, out of sight behind it (quicker), and once more on the summit, where they stop and shoot soot into the flame.
// From the fifth wave on small airships carry a candle snuffer as large as a house. Its brass lock is the heart; hit, the snuffer falls and the ship shoots up into the sky.
// From the fifteenth wave sweeps with a top hat hop over the roofs on a spring. They stand still for a moment on every ridge.
// Every tenth wave an armoured car comes the long way round the hill, three times past the front: first its plates, then its gun, then its boilers.
// Files: those of the place, city/king.bin (rider, wagon, armour, gun), watch/watch.bin, watch/city.bin (dev/canyon-sniper/watch/make_watch_city.py).
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { SMOKE } from './fx.js';
import { BIG, HILL, KING, RAILS, hillAngle, onHill } from './city-map.js';
import { LIGHTS } from './city.js';
import { createWatch, gather, mixLight } from './watch.js';

const RIDE = 25, HURRY = 2.5, FLY = 23, ROLL = 50, SIT = 1.25;                         // metres a second of outrider, airship and car at the beginning; how much quicker they are behind the hill, where there is nothing to be shot; seconds a sweep stands on a roof
const AIM_ = 2.4, BOLT = 1.0, LOWER = 3.4, BRUSH = 2.3;                   // seconds: an outrider aims, his soot flies; a snuffer comes down; a sweep brushes
const SHIP = 1.6, CONE = 2.1, SWEEP = 1.75;                               // how much larger than drawn
const v = (x, y, z) => new THREE.Vector3(x, y, z), STEAM = [0.62, 0.64, 0.68], SOOTY = [0.030, 0.030, 0.036];
const MID = LIGHTS.midnight, EMB = LIGHTS.embers;
// the deepest hour: the moon has gone behind the smoke, only the lamps are left
const DARK = {
  exposure: 1.06, sat: 1.06, cool: v(0.90, 0.97, 1.14), warm: v(1.07, 1.0, 0.92),
  colours: {
    uSunCol: v(0.20, 0.28, 0.46), uAmbSky: v(0.072, 0.108, 0.215), uBounce: v(0.17, 0.12, 0.10), uAmbLow: v(0.045, 0.042, 0.060), uZenith: v(0.0015, 0.0035, 0.016), uMidSky: v(0.0045, 0.012, 0.045), uHorizon: v(0.026, 0.052, 0.120),
    uHazeNear: v(0.0045, 0.012, 0.040), uHazeFar: v(0.024, 0.047, 0.100), uGlow: v(0.10, 0.12, 0.16),
  },
};

export function createWatchCity(G, { king: pack, watch, city: more }) {
  const { S, fx, core, metals, play, R, cam } = G, own = core.scope(), place = G.place, D = G.deaths, U = core.U, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const V1 = vec(), V2 = vec(), V3 = vec(), V4 = vec(), A1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), XA = vec(1, 0, 0), ZA = vec(0, 0, 1), HIDE = vec(0, -5000, 0), a6 = [];
  own.pack(pack); own.pack(more);
  const paint = (o) => { const m = place.streetlit(metals.metal(own, { CUT: 1 }), 1.2); m.uniforms.uKit = metals.kitWith(o); return m; };
  const livery = paint({ 2: ['#a04a26', 0.35, 0.38], 10: ['#30343b', 0.5, 0.42], 0: ['#8d939c', 0.9, 0.35], 1: ['#e0ae54', 1, 0.26] }), plum = paint({ 2: ['#7d2738', 0.15, 0.34], 10: ['#262b33', 0.5, 0.42], 1: ['#e0ae54', 1, 0.26], 9: ['#b9703a', 1, 0.34], 12: ['#0b0b0d', 0, 0.8] }),
    black = paint({ 10: ['#39414e', 0.55, 0.36], 12: ['#17181d', 0, 0.62], 9: ['#c23a24', 0, 0.55], 1: ['#e0ae54', 1, 0.26], 3: ['#7a5230', 0, 0.6] }), iron = paint({ 2: ['#343b43', 0.6, 0.42], 10: ['#1a1e23', 0.5, 0.44], 1: ['#b98436', 1, 0.28] });
  const LIGHT = vec(HILL.x, HILL.top + 94, HILL.z), TOP = HILL.top - 1, FRONT = vec(G.gun.EP.x - HILL.x, 0, G.gun.EP.z - HILL.z).normalize();
  const list = [], ends = [], target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o }), hide = (m) => { m.userData.pos.copy(HIDE); };
  const drop = (a) => { a.on = false; const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); };
  /** one of our machines: it knows its place for the picture; loose: something else moves it now (deaths.js) */
  const machine = (from, name, mat, o = {}) => { const m = metals.machine(own, from, name, mat); Object.assign(m.userData, { pos: HIDE.clone(), sand: 0, seed: R(), loose: false, ...o }); return m; };
  const put = (m, p, q, s) => { if (m.userData.loose) return; m.userData.pos.copy(p); metals.put(m, p, q, s); };
  /** the same, longer or shorter: springs and chains */
  const pull = (m, p, q, s, long) => { if (m.userData.loose) return; m.userData.pos.copy(p); m.matrix.compose(p, q, A1.set(s, long, s)); m.matrixWorld.copy(m.matrix); };
  const at_ = (m, x, y, z, out) => out.set(x, y, z).applyMatrix4(m.matrix);

  // ================================================================ the rail: up the hill, and once around the summit to the front of the lamp
  const CL = RAILS.climb, SU = RAILS.summit, TURN = (() => { let a = 90, was = null; return CL.P.map((p) => { const h = hillAngle(p[0], p[2]) / RAD; if (was != null) a += ((h - was + 540) % 360) - 180; was = h; return a; }); })(), climbAt = (deg) => CL.S[Math.max(0, TURN.findIndex((a) => a >= deg))];
  const STOP = CL.len + SU.len * 58 / 360, FROM = climbAt(628), LONG = climbAt(268);
  const rail = (s, p, q) => { const [x, y, z, dx, dy, dz] = s < CL.len ? CL.at(s, a6) : SU.at(s - CL.len, a6); p.set(x, y, z); if (q) q.setFromEuler(E3.set(-Math.asin(clamp(dy, -1, 1)), Math.atan2(dx, dz), 0, 'YXZ')); return p; };
  const seen = (p) => Math.abs(hillAngle(p.x, p.z)) < 1.62;
  /** seconds from metre s of the rail to its end, at v metres a second */
  const BACK = [[460, 620], [820, 980]].map((k) => k.map(climbAt)), hurry = (s) => BACK.some(([a, b]) => s > a && s < b) ? HURRY : 1, along = (s, v) => { let d = Math.max(0, STOP - s); for (const [a, b] of BACK) d -= Math.max(0, b - Math.max(s, a)) * (1 - 1 / HURRY); return d / Math.max(v, 1); };
  /** the drum of the water tower and the cabin of the crane stand before the rail: who is right behind them cannot be shot. Half their width, their lower and their upper edge over the rail they stand on (make_props.py) */
  const POSTS = [['tower', 16.5, 23, 62], ['crane', 8, 45, 63]].map(([n, r, lo, hi]) => { const [x, y, z] = RAILS[n].at(RAILS[n].len / 2), d = Math.hypot(x, z); return { a: Math.atan2(x, -z), d, w: r / d, lo: (y + lo - G.gun.EP.y) / d, hi: (y + hi - G.gun.EP.y) / d }; });
  const behind = (p) => { const d = Math.hypot(p.x, p.z), a = Math.atan2(p.x, -p.z), e = (p.y - G.gun.EP.y) / d; return POSTS.some((q) => d > q.d + 6 && Math.abs(a - q.a) < q.w && e > q.lo && e < q.hi); };
  /** whoever is ahead on the rail is in the way */
  const runners = () => [...riders, ...cars], ahead = (a) => { let best = null; for (const b of runners()) if (b !== a && b.on && b.s > a.s && (!best || b.s < best.s)) best = b; return best; };
  /** soot on its way from a muzzle to the flame. k 0..1 */
  const lob = (from, k, out) => { out.lerpVectors(from, LIGHT, k); out.y += 9 * Math.sin(Math.PI * k); return out; };
  function soot(a, w) { lob(a.from, a.shot / BOLT, a.ball); for (let i = 0; i < 2; i++) fx.blow(a.ball.x + (R() - 0.5) * 2, a.ball.y + (R() - 0.5) * 2, a.ball.z + (R() - 0.5) * 2, 0, 1, 0, 1.5, 2.6, 1.1, SOOTY, { alpha: 0.95, rise: 1, heat: 0.5 }); if (R() < w * 60) fx.spark(a.ball.x, a.ball.y, a.ball.z, (R() - 0.5) * 9, R() * 6, (R() - 0.5) * 9, 0.4 + R() * 0.3, 0.09); }
  const puffOut = (a) => { if (a.shot >= 0) { fx.burst(a.ball, V1.set(0, 0, 0), { n: 30, speed: 16, size: 0.08, fire: 2, scale: 0.7, dark: 4 }); a.shot = -1; } };

  // ================================================================ outriders
  const riders = Array.from({ length: 8 }, (_, i) => {
    const m = machine(pack, 'rider', livery), a = { kind: 'rider', i, ms: [m], m, on: false, busy: false, gen: 0, s: 0, v: 0, pace: 1, pos: vec(0, -900, 0), q: new THREE.Quaternion(), vel: vec(), aim: 0, shot: -1, from: vec(), ball: vec(), warned: false, ended: 0 };
    a.eta = () => a.shot >= 0 ? BOLT - a.shot : along(a.s, a.v * a.pace) + AIM_ - a.aim + BOLT;
    a.heart = target({ kind: 'outrider', a, r: 3.7, view: 22, worth: 90, rate: 1.2, follow: (T, out) => { rail(Math.min(STOP, a.s + a.now * T), out); out.y += 4.2 * BIG; return out; } });
    a.now = 0;
    return a;
  });
  function riderStep(a, w, pace, strike) {
    if (!a.on) return;
    a.pace = pace;
    const next = ahead(a), gap = next ? next.s - a.s - (next.kind === 'car' ? 36 : 15) : 1e3, want = a.s >= STOP ? 0 : Math.min(a.v * pace * hurry(a.s), Math.max(0, gap) * 2.2);
    a.now = damp(a.now, want, 5, w); a.s = Math.min(STOP, a.s + a.now * w);
    rail(a.s, a.pos, a.q);
    a.vel.set(0, 0, 1).applyQuaternion(a.q).multiplyScalar(a.now);
    if (a.s >= STOP - 0.5) {
      // he stands up in his saddle, swings his lantern once around, and lets go
      a.aim += w;
      const k = a.aim / AIM_; a.q.multiply(Q1.setFromAxisAngle(XA, -0.22 * sstep(0, 0.5, k) + 0.34 * sstep(0.88, 1, k)));
      if (a.aim >= AIM_ && a.shot < 0) { a.shot = 0; a.aim = AIM_; metals.put(a.m, a.pos, a.q, BIG); at_(a.m, 0.7, 8.9, 2.6, a.from); fx.flash(a.from.x, a.from.y, a.from.z, 40, [7, 3, 0.8]); play('horn', { volume: 0.28, rate: 2.3, pan: G.pan(a.pos) }); }
      if (a.shot >= 0) { a.shot += w; soot(a, w); if (a.shot >= BOLT) { a.shot = -1; strike(a); kill(a); return; } }
    } else if (R() < w * 22 && seen(a.pos)) { V1.set(R() < 0.5 ? -1.4 : 1.4, 0.3, -1.6).multiplyScalar(BIG).applyQuaternion(a.q).add(a.pos); fx.spark(V1.x, V1.y, V1.z, -a.vel.x * 0.4 + (R() - 0.5) * 8, 2 + R() * 5, -a.vel.z * 0.4 + (R() - 0.5) * 8, 0.5 + R() * 0.6, 0.08); }
    put(a.m, a.pos, a.q, BIG);
  }

  // ================================================================ airships with a snuffer
  const LOOP = 9.6 * SHIP, HANG = TOP + 122 + LOOP + 30, OVER = vec(HILL.x, HANG, HILL.z + 1);      // where it stands when it lets the snuffer down
  const LANES = [
    [[640, 520, -430], [500, 590, -560], [370, 560, -650], [270, 592, -740]], [[-420, 560, -560], [-250, 610, -660], [-90, 575, -720], [60, 590, -770]], [[520, 640, -1160], [420, 600, -980], [300, 560, -850], [240, 585, -800]],
    [[-160, 640, -1180], [-60, 610, -1040], [40, 570, -900], [110, 586, -820]], [[430, 470, -330], [330, 500, -470], [250, 560, -600], [205, 588, -720]],
  ].map((pts) => { const c = new THREE.CatmullRomCurve3([...pts, OVER.toArray()].map((p) => vec(...p)), false, 'centripetal'); c.arcLengthDivisions = 160; return { c, L: c.getLength() }; });
  const lane = (l, s, out) => l.c.getPointAt(clamp(s / l.L, 0, 1), out);
  const ships = Array.from({ length: 5 }, (_, i) => {
    const m = machine(more, 'snuffer', plum), bell = machine(more, 'bell', plum), chain = machine(more, 'chain', plum), a = { kind: 'snuffer', i, ms: [m, bell, chain], m, bell, chain, on: false, busy: false, gen: 0, s: 0, v: 0, pace: 1, lane: LANES[0], pos: vec(0, -900, 0), at: vec(), q: new THREE.Quaternion(), vel: vec(), bq: new THREE.Quaternion(), low: 0, sway: 0, swayV: 0, warned: false, ended: 0, ph: i * 1.9 };
    a.eta = () => Math.max(0, a.lane.L - a.s) / Math.max(a.v * a.pace, 1) + LOWER * (1 - a.low);
    const where = (s, t, out) => { lane(a.lane, s, out); out.y += Math.sin(t * 1.1 + a.ph) * 2.2; out.x += Math.sin(t * 0.7 + a.ph * 2) * 2.4 * sstep(a.lane.L, a.lane.L - 60, s); return out; };
    a.where = where;
    a.heart = target({ kind: 'snuffer', a, r: 3.9, view: 30, worth: 110, rate: 1.0, follow: (T, out) => { where(Math.min(a.lane.L, a.s + a.now * T), S.w + T, out); return out.add(a.at); } });
    a.now = 0;
    return a;
  });
  function shipStep(a, w, pace, strike) {
    if (!a.on) return;
    a.pace = pace;
    // only one of them can stand over the lamp
    const busy = ships.some((b) => b !== a && b.on && b.s > a.s && b.s > b.lane.L - 70), end = busy ? a.lane.L - 74 : a.lane.L, left = end - a.s, want = Math.min(a.v * pace, Math.max(0, left) * 0.9 + (left > 0.2 ? 1.2 : 0));
    a.now = damp(a.now, want, 2.4, w); a.s = Math.min(end, a.s + a.now * w);
    V3.copy(a.pos); a.where(a.s, S.w, a.pos); if (w > 0) a.vel.copy(a.pos).sub(V3).divideScalar(w);
    lane(a.lane, Math.min(a.lane.L - 1, a.s), V1); lane(a.lane, Math.min(a.lane.L, a.s + 9), V2).sub(V1);
    if (a.s < a.lane.L - 4 && V2.lengthSq() > 1) { Q1.setFromEuler(E3.set(-Math.asin(clamp(V2.y / V2.length(), -0.6, 0.6)) * 0.6, Math.atan2(V2.x, V2.z), 0, 'YXZ')); a.q.slerp(Q1, 1 - Math.exp(-2.2 * w)); }
    else if (a.s >= a.lane.L - 4) { a.q.slerp(Q1.setFromAxisAngle(YUP, Math.atan2(FRONT.x, FRONT.z) + 0.5 * Math.sin(S.w * 0.5 + a.ph)), 1 - Math.exp(-1.2 * w)); }      // over the lamp it turns its face to the rifle
    put(a.m, a.pos, a.q, SHIP);
    a.at.set(0, -7.9, 0.4).multiplyScalar(SHIP).applyQuaternion(a.q);
    if (a.s > a.lane.L - 2.5) {
      if (!a.low) play('cable', { volume: 0.35, rate: 1.7, pan: G.pan(a.pos) });
      a.low = Math.min(1, a.low + w / LOWER);
      if (a.low >= 1) { strike(a); kill(a); return; }
    }
    // the snuffer hangs like the clapper of a bell
    a.swayV += (-a.sway * 2.6 - a.swayV * 0.5 + Math.sin(S.w * 1.4 + a.ph) * 0.10 + (want - a.now) * 0.03) * w; a.sway = clamp(a.sway + a.swayV * w, -0.35, 0.35);
    a.bq.copy(a.q).multiply(Q1.setFromAxisAngle(XA, a.sway * (1 - 0.8 * a.low))).multiply(Q2.setFromAxisAngle(ZA, a.sway * 0.5));
    const long = 0.5 + 30 * sstep(0, 1, a.low); at_(a.m, 0, -9.3, 0.4, V1); pull(a.chain, V1, a.bq, 1.5, long); V2.set(0, -long, 0).applyQuaternion(a.bq).add(V1); put(a.bell, V2, a.bq, CONE);
    if (R() < w * 9) { at_(a.m, 0, -4.4, -4.9, V1); fx.blow(V1.x, V1.y, V1.z, -a.vel.x * 0.1, 1.4, -a.vel.z * 0.1, 0.7, 2.0, 1.8, SMOKE, { alpha: 0.5, rise: 2 }); }
  }

  // ================================================================ sweeps on a spring
  const RIDGE = (() => {
    const free = (x, y, z) => { for (let t = 0.12; t < 0.985; t += 0.018) if (place.ground(x * t, z * t) > G.gun.EP.y + (y - G.gun.EP.y) * t + 0.4) return false; return true; };
    return place.plan.houses.filter((h) => h.ridge && h.dist > 260 && h.dist < 860 && Math.abs(Math.atan2(h.x, -h.z)) < 0.66 && Math.hypot(h.x - HILL.x, h.z - HILL.z) < 520).map((h) => h.ridge[0].map((q, i) => (q + h.ridge[1][i]) / 2)).filter((p) => free(p[0], p[1] + 3, p[2]) && free(p[0], p[1] + 14, p[2])).map((p) => ({ x: p[0], y: p[1], z: p[2], e: Math.hypot(p[0] - HILL.x, p[2] - HILL.z), a: hillAngle(p[0], p[2]) }));
  })();
  /** over the roofs from a place to the lamp: ridge after ridge that the rifle can see, then the roof of the hall, then the gallery */
  const WAYS = [[-150, -500], [330, -430], [30, -400], [-190, -640], [440, -560], [150, -390]].map(([x, z], n) => {
    const by = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), out = [RIDGE.reduce((a, b) => (by(a, { x, z }) < by(b, { x, z }) ? a : b))], end = clamp(hillAngle(x, z), -0.8, 0.8) * 0.6;
    for (let i = 0; i < 16 && out.at(-1).e > 74; i++) { const p = out.at(-1); let best = null, m = 1e9; for (const q of RIDGE) { const l = by(p, q); if (l < 30 || l > 82 || q.e > p.e - 14 || Math.abs(q.a) > 1.2) continue; const c = q.e + Math.abs(l - 58) * 0.4 + Math.abs(q.a - end) * 26 + 7 * Math.sin(q.x * 3.1 + n * 2); if (c < m) { m = c; best = q; } } if (!best) break; out.push(best); }
    const hall = onHill(25, end), rim = onHill(10.6, end + 0.25 * (n % 3 - 1));
    return [...out.map((p) => vec(p.x, p.y + 0.2, p.z)), vec(hall[0], TOP + 23.4, hall[1]), vec(rim[0], TOP + 86.2, rim[1])];
  });
  const hop = (p, q) => 0.95 + p.distanceTo(q) / 80;
  const sweeps = Array.from({ length: 6 }, (_, i) => {
    const m = machine(more, 'sweep', black), leg = machine(more, 'coil', black), a = { kind: 'sweep', i, ms: [m, leg], m, leg, on: false, busy: false, gen: 0, s: 0, v: 1, pace: 1, way: WAYS[0], all: 1, pos: vec(0, -900, 0), foot: vec(), q: new THREE.Quaternion(), vel: vec(), st: { k: 0, u: 0, air: false }, long: 2.6, brush: 0, warned: false, ended: 0, was: 0 };
    /** where its foot is after so many seconds on the way */
    a.at = (t, out, st) => {
      const W = a.way; for (let k = 0; k < W.length; k++) {
        if (t < SIT || k === W.length - 1) { if (st) Object.assign(st, { k, u: t, air: false, left: SIT - t }); return out.copy(W[k]); }
        t -= SIT; const h = hop(W[k], W[k + 1]);
        if (t < h) { const u = t / h, p = W[k], q = W[k + 1], l = Math.hypot(p.x - q.x, p.z - q.z); out.lerpVectors(p, q, u); out.y += (7 + 0.16 * l + 0.25 * Math.max(0, q.y - p.y)) * 4 * u * (1 - u); if (st) Object.assign(st, { k, u, air: true, h }); return out; }
        t -= h;
      }
      return out;
    };
    a.rate = () => a.v * a.pace;
    a.eta = () => Math.max(0, a.all - a.s) / Math.max(a.rate(), 0.1) + BRUSH - a.brush;
    a.heart = target({ kind: 'sweep', a, r: 3.9, view: 26, worth: 130, rate: 1.4, follow: (T, out) => { a.at(a.s + a.rate() * T, out); out.y += (a.long + 2.5) * SWEEP; return out; }, wait: (T) => { a.at(a.s + a.rate() * T, V4, tmp); return tmp.air; } });
    return a;
  }), tmp = {};
  function sweepStep(a, w, pace, strike) {
    if (!a.on) return;
    a.pace = pace; a.s += a.rate() * w;
    const s = a.st, air = s.air, end = a.s >= a.all;
    V3.copy(a.foot); a.at(a.s, a.foot, s); if (w > 0) a.vel.copy(a.foot).sub(V3).divideScalar(w);
    if (air && !s.air) { fx.dust(a.foot.x, a.foot.y, a.foot.z, 5, 2.2, 1.2, [0.42, 0.46, 0.55]); if (S.sc > 0.4 || R() < 0.5) play('casing', { volume: 0.20, rate: 0.62 + R() * 0.12, delay: Math.min(0.8, G.later(a.foot) * 0.4), pan: G.pan(a.foot) }); }
    else if (!air && s.air) play('range-up', { volume: 0.12, rate: 1.7 + R() * 0.2, delay: Math.min(0.8, G.later(a.foot) * 0.4), pan: G.pan(a.foot) });
    // the spring gives way when he lands, he crouches, and off he goes
    const t = s.u; a.long = s.air ? lerp(3.7, 2.2, sstep(0, 0.5, t)) + 1.2 * sstep(0.7, 1, t) : 2.6 - 1.6 * Math.exp(-4.2 * t) * Math.cos(t * 12) - (end ? 0 : 1.5 * sstep(0.40, 0.08, s.left));
    const next = a.way[Math.min(s.k + 1, a.way.length - 1)], look = end ? Math.atan2(LIGHT.x - a.foot.x, LIGHT.z - a.foot.z) : Math.atan2(next.x - a.foot.x, next.z - a.foot.z);
    const face = Math.atan2(FRONT.x, FRONT.z), turn = end ? look : lerp(face, face + Math.atan2(Math.sin(look - face), Math.cos(look - face)), 0.35);      // half towards the rifle, so that one sees his stove
    let lean = s.air ? 0.42 * Math.cos(Math.PI * s.u) : 0.05 * Math.sin(S.w * 5 + a.i), roll = 0;
    if (end) { a.brush += w; roll = 0.30 * Math.sin(a.brush * 13); lean = 0.24; if (R() < w * 26) { at_(a.m, 3.4, 11.8, -2.2, V1); fx.blow(V1.x, V1.y, V1.z, (R() - 0.5) * 8, 1, (R() - 0.5) * 8, 1.4, 3.2, 1.7, SOOTY, { alpha: 0.9, rise: 1 }); } if (a.brush >= BRUSH) { strike(a); kill(a); return; } }
    Q1.setFromEuler(E3.set(lean, turn, roll, 'YXZ')); a.q.slerp(Q1, 1 - Math.exp(-9 * w));
    a.pos.set(0, a.long * SWEEP, 0).applyQuaternion(a.q).add(a.foot);
    put(a.m, a.pos, a.q, SWEEP); pull(a.leg, a.pos, a.q, SWEEP, a.long * SWEEP);
  }

  // ================================================================ the armoured car
  const cars = [0, 1].map((i) => {
    const wagon = machine(pack, 'wagon', iron), armour = machine(pack, 'armour', iron), gun = machine(pack, 'gun', iron), nose = machine(more, 'nose', iron), a = { kind: 'car', i, ms: [wagon, armour, gun, nose], wagon, armour, gun, nose, on: false, busy: false, gen: 0, s: 0, v: 0, pace: 1, pos: vec(0, -900, 0), q: new THREE.Quaternion(), gq: new THREE.Quaternion(), vel: vec(), hits: 3, aim: 0, shot: -1, from: vec(), ball: vec(), off: vec(), quick: 1, warned: false, ended: 0, shy: 0 };
    a.eta = () => a.shot >= 0 ? BOLT - a.shot : along(a.s, a.v * a.quick * a.pace) + 2.8 - a.aim + BOLT;
    a.heart = target({ kind: 'plates', a, r: 5.6, view: 40, worth: 100, rate: 0.8, follow: (T, out) => { rail(Math.min(STOP, a.s + a.now * T), out, Q2); return out.add(V4.copy(a.off).applyQuaternion(Q2)); } });
    a.now = 0;
    return a;
  });
  const NAMES = [null, 'boilers', 'turret', 'plates'], SPOT = { plates: [4.0, 4.4, 0], turret: [0, 12.4, 0.6], boilers: [2.4, 5.4, 0] };
  function carStep(a, w, pace, strike) {
    if (!a.on) return;
    a.pace = pace; a.shy = Math.max(0, a.shy - w);
    const next = ahead(a), gap = next ? next.s - a.s - 50 : 1e3, want = a.s >= STOP ? 0 : Math.min(a.v * a.quick * pace * hurry(a.s), Math.max(0, gap) * 1.6);
    a.now = damp(a.now, want, 3, w); a.s = Math.min(STOP, a.s + a.now * w);
    rail(a.s, a.pos, a.q); a.vel.set(0, 0, 1).applyQuaternion(a.q).multiplyScalar(a.now);
    if (a.shy > 0) a.q.multiply(Q1.setFromAxisAngle(ZA, 0.10 * Math.sin(a.shy * 26) * a.shy));
    V1.copy(G.gun.EP).sub(a.pos); V2.set(1, 0, 0).applyQuaternion(a.q); const e = V1.dot(V2) > 0 ? 1 : -1, o = SPOT[NAMES[a.hits]] || SPOT.boilers; a.off.set(o[0] * e, o[1], o[2]).multiplyScalar(KING); a.heart.kind = NAMES[a.hits] || 'boilers'; a.heart.r = a.hits === 2 ? 5.0 : 5.6;
    for (const m of [a.wagon, a.nose, a.armour]) put(m, a.pos, a.q, KING);
    // the turret looks about, and at the end up to the lamp
    V3.set(0, 10.6, 0).multiplyScalar(KING).applyQuaternion(a.q).add(a.pos);
    if (a.s >= STOP - 0.5) { V1.copy(LIGHT).sub(V3).normalize(); Q1.setFromUnitVectors(ZA, V1); a.gq.slerp(Q1, 1 - Math.exp(-2.4 * w)); } else { Q1.setFromAxisAngle(YUP, 0.7 * Math.sin(S.w * 0.8 + a.i)); a.gq.slerp(Q2.copy(a.q).multiply(Q1), 1 - Math.exp(-3 * w)); }
    put(a.gun, V3, a.gq, KING);
    if (a.s >= STOP - 0.5) {
      a.aim += w;
      if (a.aim >= 2.8 && a.shot < 0) { a.aim = 2.8; a.shot = 0; if (a.hits > 1) a.from.set(0, 2.1, 6.4).multiplyScalar(KING).applyQuaternion(a.gq).add(V3); else at_(a.nose, 0, 11, 11, a.from); fx.flash(a.from.x, a.from.y, a.from.z, 70, [9, 4.5, 1.4]); play('burst', { volume: 0.8, rate: 0.9, pan: G.pan(a.pos) }); }
      if (a.shot >= 0) { a.shot += w; soot(a, w); if (a.shot >= BOLT) { a.shot = -1; strike(a); kill(a); return; } }
    }
    if (seen(a.pos)) for (let i = Math.floor(w * 30 + R()); i > 0; i--) { V1.set((R() < 0.5 ? -1 : 1) * 1.15, 0.4, (R() - 0.5) * 18).multiplyScalar(KING).applyQuaternion(a.q).add(a.pos); fx.spark(V1.x, V1.y, V1.z, -a.vel.x * 0.25 + (R() - 0.5) * 12, 2 + R() * 6, -a.vel.z * 0.25 + (R() - 0.5) * 12, 0.7 + R(), 0.10); }
    if (R() < w * 14) { at_(a.nose, R() < 0.5 ? 2.2 : -2.2, 12, 9.6, V1); fx.blow(V1.x, V1.y, V1.z, (R() - 0.5) * 3, 6, (R() - 0.5) * 3, 1.3, 4.0, 2.2, SMOKE, { alpha: 0.7, rise: 5, heat: 0.6 }); }
  }

  // ================================================================ coming
  const POOL = { rider: riders, snuffer: ships, sweep: sweeps, car: cars }, free = (kind) => POOL[kind].some((a) => !a.on);
  /** o: { kind, v, lane, hits } */
  function spawn(o) {
    const pool = POOL[o.kind], a = pool.find((b) => !b.busy) || pool.filter((b) => !b.on).sort((p, q) => p.ended - q.ended)[0];
    a.gen++;
    for (const m of a.ms) { D.whole(m); Object.assign(m.userData, { loose: false, heat: 1 }); m.userData.cut = null; }
    Object.assign(a, { busy: true, on: true, warned: false, aim: 0, shot: -1, s: 0 });
    if (a.kind === 'rider') { Object.assign(a, { s: FROM, v: RIDE * o.v, now: RIDE * o.v }); rail(a.s, a.pos, a.q); }
    if (a.kind === 'car') { Object.assign(a, { s: LONG, v: ROLL * o.v ** 0.6, quick: 1, hits: o.hits || 3, shy: 0 }); a.now = a.v; rail(a.s, a.pos, a.q); a.gq.copy(a.q); play('horn', { volume: 0.5, rate: 0.75 }); }
    if (a.kind === 'snuffer') { Object.assign(a, { lane: LANES[o.lane % LANES.length], v: FLY * o.v, low: 0, sway: 0, swayV: 0 }); a.now = a.v; a.where(0, S.w, a.pos); lane(a.lane, 9, V2).sub(lane(a.lane, 0, V1)); a.q.setFromAxisAngle(YUP, Math.atan2(V2.x, V2.z)); play('range-up', { volume: 0.2, rate: 0.6, pan: G.pan(a.pos) }); }
    if (a.kind === 'sweep') { const W = WAYS[o.lane % WAYS.length]; Object.assign(a, { way: W, v: o.v ** 0.8, brush: 0, all: W.reduce((s, p, k) => (k ? s + hop(W[k - 1], p) + SIT : 0), 0) }); a.at(0, a.foot, a.st); a.q.setFromAxisAngle(YUP, Math.atan2(FRONT.x, FRONT.z)); }
    list.push(a);
    return a;
  }

  // ================================================================ going
  const boom = (p, k = 1, vel = V4.set(0, 8, 8)) => { fx.burst(p, vel, { n: 120 * k, speed: 36, size: 0.15, fire: 8, scale: 1.1 * k, dark: 3 }); fx.flash(p.x, p.y, p.z, 110 * k, [10, 5, 1.8]); fx.debris([0, 1, 2], 26 * k, p, vel, 20, 1.0, 9); };
  const bang = (p, volume = 0.8, rate = 1.2) => play('burst', { volume, rate, delay: G.later(p) * 0.5, pan: G.pan(p) });
  /** for something that goes on moving for a while after the hit. f(w, seconds so far) -> false when it is over */
  const later = (a, f) => { const gen = a.gen; let q = 0; ends.push((w) => { if (a.gen !== gen) return false; q += w; return f(w, q) !== false; }); };
  const loose = (m, o) => { m.userData.loose = true; return D.part(m, { ...o, off: () => { if (m.userData.loose) { m.userData.loose = false; m.userData.pos = HIDE.clone(); } } }); };
  function kill(a, dir = null, t = null) {
    if (!a.on) return;
    drop(a); puffOut(a);
    a.ended = S.w; a.warned = false;
    ({ rider: riderEnds, snuffer: shipEnds, sweep: sweepEnds, car: carEnds })[a.kind](a, t, D.side(t), a.gen);
    const gen = a.gen; D.after(9, () => { if (a.gen === gen) a.busy = false; });
  }
  function riderEnds(a, t, e) {
    const m = a.m, p = V1.copy(a.pos).setY(a.pos.y + 4.2 * BIG).clone(), how = D.way('w4rider', { heart: ['blast', 'half'], side: ['edge'], top: ['lantern'], low: ['wheel'] }, t), f = vec(0, 0, 1).applyQuaternion(a.q);
    boom(p, how === 'lantern' ? 0.35 : 0.7); bang(p, 0.7, 1.3);
    if (how === 'half') { const b = D.tear(m, [0.15, 1, 0], 3.6, { rag: 0.5, hot: 1.2 }); loose(m, { c: [0, 1.2, 0], v: f.clone().multiplyScalar(9).setY(5), w: vec(2, 0.4, 1), r: 2.4 }); D.part(b, { c: [0, 5.6, 0.3], v: vec(e * 7, 17, 9), w: vec(3, 1, -2 * e), r: 2.2, trail: 'thin', burns: 0.7 }); D.brass(p, vec(0, 5, 8), 3, 1.4); }
    else if (how === 'lantern') {
      // his lantern goes up like a rocket, and he rolls home without it, backwards and shaking his fist
      D.rocket(at_(m, 0.7, 8.9, 2.6, V2).clone(), vec(0, 12, 2), { k: 2.2, t: 1.1 }); let u = 2, s = a.s;
      later(a, (w, q) => { u = Math.min(30, u + 17 * w); s -= u * w; rail(s, a.pos, a.q); a.q.multiply(Q1.setFromAxisAngle(XA, 0.10 * Math.sin(q * 17))); put(m, a.pos, a.q, BIG); if (q < 2.0) return true; boom(V1.copy(a.pos).setY(a.pos.y + 5).clone(), 0.5); loose(m, { c: [0, 3, 0], v: vec(e * 9, 9, 10), w: vec(2, 0.4, -2 * e), r: 3, trail: 'thin', burns: 0.7 }); return false; });
    } else if (how === 'wheel') { D.fling('wheel', a.pos.clone().setY(a.pos.y + 2), f.clone().multiplyScalar(16).setY(8), { k: 1.9, life: 12 }); D.fling('wheel', a.pos.clone().setY(a.pos.y + 2), vec(e * 9, 7, 12), { k: 1.9, life: 12 }); loose(m, { c: [0, 3.6, 0], v: f.clone().multiplyScalar(17).setY(6), w: f.clone().cross(YUP).multiplyScalar(-3.4), r: 3.2, trail: 'fire', burns: 0.8 }); }
    else loose(m, { c: [0, 3.6, 0], v: how === 'edge' ? vec(e * 13, 7, 9) : vec((R() - 0.5) * 8, 13, 14), w: how === 'edge' ? vec(0.6, 0.5, -3.2 * e) : vec(3, 1, 2), r: 3.4, trail: 'thin', burns: 0.7 });
  }
  function shipEnds(a, t, e) {
    const { m, bell, chain } = a, p = V1.copy(a.pos).add(a.at).clone(), how = D.way('w4ship', { heart: ['free', 'gong'], side: ['whirl'], top: ['half'], low: ['gong'] }, t);
    hide(chain); chain.userData.loose = false; fx.burst(p, V2.set(0, 4, 6), { n: 70, speed: 30, size: 0.12, fire: 4, scale: 0.8, dark: 1 }); fx.flash(p.x, p.y, p.z, 90, [9, 5, 1.8]); play('clang', { volume: 0.8, rate: 0.8, delay: G.later(p) * 0.4, pan: G.pan(p) }); play('cable', { volume: 0.4, rate: 1.5, delay: G.later(p) * 0.4 });
    // the snuffer falls: it turns over, strikes a roof and rings like the largest bell of the city
    let rung = 0; loose(bell, { c: [0, -7, 0], v: vec(e * 2, -2, 3), w: vec(0.9 + R(), 0.3, -0.7 * e), r: 8.5, heavy: 1.6, bounce: 0.34, life: 11, land: (b, hard) => { if (rung++ < 3) { play('range-gong', { volume: Math.min(0.8, 0.25 + hard * 0.02), rate: 0.55 + 0.07 * rung, delay: G.later(b.p) * 0.5, pan: G.pan(b.p) }); place.shake?.(b.p, 1); fx.dust(b.p.x, b.p.y - 6, b.p.z, 12, 6, 2, [0.42, 0.46, 0.55]); } } });
    if (how === 'half') { const b = D.tear(m, [0.2, 0, 1], 0.2, { rag: 1.1, hot: 1 }); bang(p, 0.8, 1.1); boom(a.pos.clone(), 0.8); loose(m, { c: [0, 0, 3.4], v: vec(e * 9, 8, 8), w: vec(1.6, 1, -1.4 * e), r: 5, trail: 'fire', burns: 1.4 }); D.part(b, { c: [0, 0, -3.4], v: vec(-e * 8, 13, 2), w: vec(-1.2, 1.5, e), r: 5, trail: 'fire', burns: 1.4 }); D.brass(p, vec(0, 5, 6), 3, 1.4); return; }
    bang(p, 0.45, 1.6);
    if (how === 'whirl') {
      // a hole in its side: it chases its own tail like a toy balloon that was let go
      const c = a.pos.clone(), y0 = Math.atan2(FRONT.x, FRONT.z), spun = { done: false }, gen = a.gen; play('horn', { volume: 0.18, rate: 2.6, delay: 0.1, pan: G.pan(p) }); D.jet(() => (a.gen !== gen || spun.done ? null : at_(m, 3.8 * e, 1, 0, V3)), (s, out) => out.set(e, 0.1, 0).applyQuaternion(a.q), { sec: 3, k: 1.6 });
      later(a, (w, q) => { const ang = q * (3.2 + 2.2 * q), r = 8 + 13 * q; a.pos.set(c.x + Math.sin(ang) * r * e, c.y + 9 * q + 5 * Math.sin(q * 7), c.z + (1 - Math.cos(ang)) * r * 0.6); a.q.setFromEuler(E3.set(0.4 * Math.sin(q * 5), y0 + ang * e, 0.5 * e, 'YXZ')); put(m, a.pos, a.q, SHIP * (1 - 0.10 * q)); if (q < 2.9) return true; spun.done = true; boom(a.pos.clone(), 0.7); bang(a.pos, 0.5, 1.5); D.flower(a.pos.clone(), vec(), 90); if (D.joke(0.3)) D.chute(a.pos.clone(), vec(), 3); loose(m, { c: [0, 0, 0], v: vec(e * 6, 2, 4), w: vec(1, 2, e), r: 5, trail: 'thin', burns: 2 }); return false; });
      return;
    }
    // without the weight it shoots up like a cork, tail first, and somewhere among the stars it bursts
    let u = 4; const y = Math.atan2(V2.set(0, 0, 1).applyQuaternion(a.q).x, V2.z);
    later(a, (w, q) => { u = Math.min(74, u + 46 * w); a.pos.y += u * w; a.pos.x += Math.sin(q * 6) * 6 * w; a.q.setFromEuler(E3.set(0.9 * sstep(0, 0.8, q) + 0.2 * Math.sin(q * 9), y + q * q * 1.6 * e, 0, 'YXZ')); put(m, a.pos, a.q, SHIP); if (R() < w * 40) fx.blow(a.pos.x, a.pos.y - 9, a.pos.z, (R() - 0.5) * 3, -4, (R() - 0.5) * 3, 0.8, 2.6, 1.6, STEAM, { alpha: 0.6, rise: 0 }); if (q < 2.4) return true; const f = a.pos.clone(); D.flower(f, vec(), 120, how === 'gong' ? 1 : 0); bang(f, 0.5, 1.5); D.brass(f, vec(0, 4, 0), 2, 1.2); hide(m); return false; });
  }
  function sweepEnds(a, t, e) {
    const { m, leg } = a, p = V1.set(0, 2.5 * SWEEP, 0).applyQuaternion(a.q).add(a.pos).clone(), how = D.way('w4sweep', { heart: ['cloud', 'half'], side: ['spring'], top: ['hat'], low: ['legless'] }, t), dark = (n, k) => { for (let i = 0; i < n; i++) fx.blow(p.x, p.y, p.z, (R() - 0.5) * 20, (R() - 0.3) * 14, (R() - 0.5) * 20, 1.8 * k, 5.5 * k, 2.6, SOOTY, { alpha: 0.95, rise: 2, drag: 1.4 }); };
    bang(p, 0.7, 1.35); fx.flash(p.x, p.y, p.z, 80, [9, 4.6, 1.6]);
    if (how === 'spring') {
      // the spring has a will of its own: higher and higher, sideways over the roofs and out of the picture
      const c = a.foot.clone(); let n = 0, u = 0; boom(p, 0.3); play('range-up', { volume: 0.3, rate: 1.9 });
      later(a, (w) => { u += w / (0.72 + 0.12 * n); if (u >= 1) { u -= 1; n++; c.x += e * (22 + 10 * n); c.z += 10; c.y = place.ground(c.x, c.z); play('casing', { volume: 0.25, rate: 0.7 - 0.05 * n, pan: G.pan(c) }); fx.dust(c.x, c.y, c.z, 4, 2, 1, [0.42, 0.46, 0.55]); if (n > 3) { p.copy(a.pos); boom(p.clone(), 0.5); dark(10, 0.8); hide(leg); loose(m, { c: [0, 3, 0], v: vec(e * 12, 15, 5), w: vec(3, 1, -4 * e), r: 3.4, trail: 'thin', burns: 1 }); return false; } } const x = c.x + e * (22 + 10 * (n + 1)) * u, z = c.z + 10 * u, y0 = c.y, y1 = place.ground(c.x + e * (22 + 10 * (n + 1)), c.z + 10); a.foot.set(x, lerp(y0, y1, u) + (16 + 9 * n + 0.32 * Math.max(0, y0 - y1)) * 4 * u * (1 - u), z); a.long = 1.4 + 3 * Math.sin(Math.PI * u); a.q.setFromEuler(E3.set(0.3, Math.atan2(e, 0.4), 0.7 * Math.sin(u * TAU) * e, 'YXZ')); a.pos.set(0, a.long * SWEEP, 0).applyQuaternion(a.q).add(a.foot); put(m, a.pos, a.q, SWEEP); pull(leg, a.pos, a.q, SWEEP, a.long * SWEEP); return true; });
      return;
    }
    hide(leg); D.fling('spring', a.foot.clone().setY(a.foot.y + 3), vec(e * 4, 21, 6), { k: 2.6, bounce: 0.7, tone: 'casing', pitch: 0.6 });
    if (how === 'cloud') { dark(26, 1.5); boom(p, 0.35); D.brass(p, vec(0, 8, 6), 4, 1.3); hide(m); if (D.joke(0.4)) D.chute(p, vec(0, 6, 4), 3.4); return; }
    boom(p, 0.55); dark(8, 0.9);
    if (how === 'half' || how === 'hat') { const b = D.tear(m, how === 'hat' ? [0, 1, 0.1] : [0.2, 1, 0], how === 'hat' ? 6.6 : 4.6, { rag: 0.4, hot: 1.1 }); loose(m, { c: [0, 2.4, 0], v: vec(-e * 4, 4, 7), w: vec(1.6, 0.4, e), r: 3.2 }); D.part(b, { c: [0, how === 'hat' ? 8.6 : 7.4, 0], v: vec(e * 5, how === 'hat' ? 25 : 17, 5), w: vec(how === 'hat' ? 0.6 : 3, 5, -2 * e), r: 2.4, g: how === 'hat' ? 6 : 9.81, trail: 'thin', burns: 0.8 }); return; }
    loose(m, { c: [0, 2.6, 0], v: vec(e * 3, 3, 9), w: vec(0.8, 2.2 * e, 0.2), r: 3.4 });      // without a leg he sits down and slides off the roof
  }
  function carEnds(a, t, e) {
    const { wagon, armour, gun, nose } = a, p = V1.copy(a.pos).setY(a.pos.y + 9).clone(), f = vec(0, 0, 1).applyQuaternion(a.q), how = D.way('w4car', { heart: ['boilers', 'half'], side: ['back'], top: ['half'], low: ['edge'] }, t);
    if (a.hits > 1) loose(gun, { c: [0, 1.5, 0], v: vec(e * 6, 22, 9), w: vec(2, 1, -2 * e), r: 4.4, heavy: 1.2, trail: 'thin' });
    if (a.hits > 2) shell(a, e);
    boom(p, 1.5); bang(p, 1, 0.85); play('groan', { volume: 0.6, rate: 1.3, delay: 0.3 }); fx.shock(p, 0.022); G.kick(1.4, 0.5);
    const wreck = (m, vel, w) => loose(m, { c: [0, 5, m === nose ? 12 : 0], v: vel, w, r: 7, box: m === nose ? vec(6, 7, 5) : vec(4.7, 6, 18), life: 9, trail: 'fire', burns: 2.4, k0: 2.2 });
    if (how === 'back') {
      // its wheels lock, let go, and it runs down the hill backwards, faster and faster, until the rail bends and it does not
      let u = -a.now * 0.4, s = a.s; play('train', { volume: 0.3, rate: 1.5 });
      later(a, (w, q) => { u = Math.max(-78, u - 34 * w); s += u * w; rail(s, a.pos, a.q); a.q.multiply(Q1.setFromAxisAngle(ZA, 0.10 * Math.sin(q * 15))); for (const m of [wagon, nose]) put(m, a.pos, a.q, KING); for (let i = 0; i < 5; i++) { V2.set((R() < 0.5 ? -1 : 1) * 2, 0.8, (R() - 0.5) * 32).applyQuaternion(a.q).add(a.pos); fx.spark(V2.x, V2.y, V2.z, (R() - 0.5) * 18, 3 + R() * 9, 6 + R() * 14, 0.7 + R() * 0.7, 0.11); } if (q < 2.6 && seen(a.pos)) return true; const g = vec(0, 0, -1).applyQuaternion(a.q); boom(V2.copy(a.pos).setY(a.pos.y + 8).clone(), 1.3); bang(a.pos, 1, 0.8); wreck(wagon, g.multiplyScalar(26).add(vec(0, 9, 14)), vec(1, 0.3, 1.4)); wreck(nose, vec(e * 9, 17, 16), vec(2, 1, -e)); D.brass(a.pos, vec(0, 9, 12), 4, 1.8); return false; });
      return;
    }
    if (how === 'boilers') { for (let i = 0; i < 3; i++) D.after(0.16 + i * 0.24, () => { V3.set(0, 6, (i - 1) * 6.4).multiplyScalar(KING).applyQuaternion(a.q).add(a.pos); const c = V3.clone(); boom(c, 0.9, vec(0, 12, 6)); bang(c, 0.8, 1.0 + 0.16 * i); for (let k = 0; k < 9; k++) fx.blow(c.x, c.y, c.z, (R() - 0.5) * 18, 10 + R() * 14, (R() - 0.5) * 18, 3, 8, 2.6, STEAM, { alpha: 0.9, rise: 8 }); if (i === 2) { wreck(wagon, vec(e * 4, 15, 15), vec(1.2, 0.4, -0.8 * e)); wreck(nose, f.clone().multiplyScalar(18).setY(13), vec(1.4, 1, 0.6)); D.brass(c, vec(0, 9, 10), 5, 1.8); } }); return; }
    if (how === 'half') { const b = D.tear(wagon, [0.1, 0, 1], 0, { rag: 1.0, hot: 1.4 }); loose(wagon, { c: [0, 5, 5.5], v: f.clone().multiplyScalar(12).add(vec(0, 12, 11)), w: vec(1.4, 0.6, -0.6 * e), r: 7, trail: 'fire', burns: 2.2, k0: 2 }); D.part(b, { c: [0, 5, -5.5], v: f.clone().multiplyScalar(-11).add(vec(0, 9, 13)), w: vec(-1.3, 0.5, e), r: 7, trail: 'fire', burns: 2.2, k0: 2 }); wreck(nose, f.clone().multiplyScalar(20).setY(10), vec(1, 1, 1)); return; }
    wreck(wagon, vec(e * 3, 7, 18), vec(1.5, 0.2, 0)); wreck(nose, f.clone().multiplyScalar(9).add(vec(0, 9, 17)), vec(1.6, 0.4, 0.3)); D.brass(p, vec(0, 7, 10), 3, 1.6);
  }
  /** the plates burst off, both sides and the roof */
  function shell(a, e) { const p = V1.copy(a.pos).setY(a.pos.y + 10).clone(); loose(a.armour, { c: [0, 6, 0], v: vec(e * 5, 13, 17), w: vec(1.3, 0.4 * e, 0.9), r: 7, box: vec(5.3, 6.4, 14.8), life: 9 }); boom(p, 1); for (let i = 0; i < 12; i++) fx.blow(p.x + (R() - 0.5) * 16, p.y, p.z + (R() - 0.5) * 6, (R() - 0.5) * 14, 8 + R() * 10, 6 + R() * 8, 3, 7, 2.2, STEAM, { alpha: 0.9, rise: 7 }); }
  function hit(t, dir) {
    const a = t.a;
    if (a.kind === 'car' && --a.hits > 0) {
      const p = t.pos.clone(), e = D.side(t); a.shy = 1; a.quick *= 1.10;
      if (a.hits === 2) { shell(a, e); bang(p, 0.9, 1.0); play('crash', { volume: 0.7, rate: 1.1, delay: 0.1 }); } else { loose(a.gun, { c: [0, 1.5, 0], v: vec(e * 8, 24, 12), w: vec(3, 1, -2 * e), r: 4.4, heavy: 1.2, trail: 'fire', burns: 1.2 }); boom(p, 0.9); bang(p, 0.9, 1.15); play('clang', { volume: 0.9, rate: 0.6 }); D.brass(p, vec(0, 8, 8), 3, 1.5); }
      fx.shock(p, 0.016); G.bonus('extra', 1);
      return null;
    }
    G.hintDone({ rider: 'outrider', snuffer: 'snuffer', sweep: 'hop', car: 'plates' }[a.kind]);
    if (a.kind === 'car') G.bonus('extra', 2);
    kill(a, dir, t);
    return a;
  }
  function blocked(t, dir, p) { for (let i = 0; i < 14; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 30, R() * 24, (R() - 0.2) * 30, 0.5 + R() * 0.7, 0.09); }

  // ================================================================ one step
  function step(w, pace, strike) {
    for (const a of riders) riderStep(a, w, pace, strike);
    for (const a of cars) carStep(a, w, pace, strike);
    for (const a of ships) shipStep(a, w, pace, strike);
    for (const a of sweeps) sweepStep(a, w, pace, strike);
    for (let i = ends.length - 1; i >= 0; i--) if (w > 0 && !ends[i](w)) ends.splice(i, 1);
  }

  // ================================================================ which wave brings what
  const quick = (n) => 0.88 + 0.12 * sstep(1, 7, n) + 0.036 * Math.min(n - 1, 12) + 0.040 * clamp(n - 13, 0, 24);
  function waves(n, r) {
    const out = [], v_ = quick(n), put_ = (kind, at, o = {}) => out.push({ kind, at, v: v_ * (0.94 + 0.12 * r()), lane: Math.floor(r() * 30), ...o });
    if (n === 1) { put_('rider', 0.2); return out; }
    if (n === 2) { put_('rider', 0.2); put_('rider', 6); return out; }
    if (n === 3) { put_('rider', 0.2); put_('rider', 4.5); put_('rider', 9.5); return out; }
    if (n === 4) { put_('rider', 0.2); put_('rider', 1.6); put_('rider', 8); put_('rider', 9.4); return out; }
    if (n === 5) { put_('snuffer', 0.2, { lane: 0 }); put_('rider', 7); put_('snuffer', 12, { lane: 1 }); return out; }
    const boss = n % 10 === 0, many = Math.round(2.0 + n * 0.46 + 0.5 * Math.max(0, n - 11) + 0.55 * Math.max(0, n - 16)), gap = Math.max(1.1, 5.0 - n * 0.21), hops = n >= 15 ? 0.34 : 0;
    let at = 0.2;
    if (boss) { put_('car', 0.2, { hits: 3, big: true }); at = 9; if (n > 10) { put_('car', 9, { hits: 3, big: true }); at = 15; } }
    if (n === 15) { put_('sweep', 0.2, { lane: 2 }); put_('sweep', 6, { lane: 1 }); at = 11; }
    for (let i = out.length; i < many; i++) { const q = r(); put_(q < hops ? 'sweep' : q < hops + 0.32 ? 'snuffer' : 'rider', at); at += gap * (0.75 + 0.6 * r()); }
    return out;
  }
  const hint = (n) => ({ 1: 'outrider', 5: 'snuffer', 10: 'plates', 15: 'hop' })[n];

  // ================================================================ the lamp, the streets, the night
  const L = place.L, dark0 = L.uDark.value.clone(), lampM = place.things.find((m) => m.userData.pos.x === HILL.x && m.userData.pos.z === HILL.z), tall = () => core.view.tall, ALL = 2600, city = { reach: ALL, up: 0 };
  const DAWN = 0.47;
  // the glass of the great lamp is dark by itself: when it goes out it is out
  const stone = place.streetlit(metals.metal(own, {}), 1.5), was = lampM.userData, wide = was.r, tower = metals.machine(own, { geo: { beacon: was.near, beacon_far: was.far } }, 'beacon', stone); stone.uniforms.uKit = metals.kitWith({ 2: ['#2c5a50', 0.25, 0.46], 10: ['#171c22', 0.5, 0.44], 8: ['#565c68', 0, 0.82], 1: ['#b98436', 1, 0.3], 12: ['#08090c', 0, 0.8], 5: ['#1c1a1c', 0.2, 0.18] });
  Object.assign(tower.userData, { pos: was.pos, sand: 0 }); tower.matrix.copy(lampM.matrix); tower.matrixWorld.copy(lampM.matrix); was.r = -1e6;      // the tower of the place is not drawn meanwhile, but it still throws its shadow
  const W = {
    id: 'w4', own, light: 'midnight', help: 1.14, lamp: { at: LIGHT.clone(), size: 1.5, turn: Math.atan2(FRONT.x, FRONT.z), model: false, flame: [0, 0, 0], glare: 0.9, crown: vec(HILL.x, TOP + 80.5 - 23.6 * 2, HILL.z), crownSize: 2, sand: 0.05 }, gifts: [vec(42, 450, -410), vec(133, 453, -400)], giftSize: 1.55,
    cams: { from: vec(FRONT.x * 0.88 + 0.36, 0, FRONT.z * 0.93).normalize(), far: 175, up: 26, high: -20, turn: 0.35 }, list, targets: [...riders, ...ships, ...sweeps, ...cars].map((a) => a.heart), waves, hint, free, spawn, hit, blocked, kill, step,
    wind: (w) => 1.6 + Math.sin(w * 0.19 + 0.4) * 1.1 + Math.sin(w * 0.47) * 0.3, ready: (t) => t.kind !== 'sweep' || !t.wait(G.gun.airTime(t.dist || 700)),
    aim(on) {
      const rank = (a) => 0.5 + Math.min(a.eta(), 60) * 0.05;
      for (const a of riders) { const t = a.heart; t.on = on && a.on && seen(a.pos); if (!t.on) continue; t.pos.copy(a.pos).y += 4.2 * BIG; t.vel.copy(a.vel); t.rank = rank(a); t.on = !behind(t.pos); }
      for (const a of ships) { const t = a.heart; t.on = on && a.on && a.s > 8; if (!t.on) continue; t.pos.copy(a.pos).add(a.at); t.vel.copy(a.vel); t.rank = rank(a); }
      for (const a of sweeps) { const t = a.heart; t.on = on && a.on; if (!t.on) continue; t.pos.copy(a.foot).y += (a.long + 2.5) * SWEEP; t.vel.copy(a.vel); t.rank = rank(a) + (a.st.air ? 0.25 : 0); }
      for (const a of cars) { const t = a.heart; t.on = on && a.on && seen(a.pos); if (!t.on) continue; t.pos.copy(a.off).applyQuaternion(a.q).add(a.pos); t.vel.copy(a.vel); t.rank = rank(a) - 0.2; t.on = !behind(t.pos); }
    },
    sky(night, dawn, st) {
      // midnight goes down into the darkest hour. The white moon sets behind the roofs, and hours later another side of the sky gets it back: before the morning it rises behind the hill, as red as copper
      const late = night > DAWN, base = late ? EMB : MID, n = late ? 1 - sstep(0.50, 0.82, night) : sstep(0.05, 0.40, night), moon = late ? sstep(0.50, 0.68, night) : 1 - sstep(0.30, 0.45, night), high = late ? sstep(0.49, 0.74, night) : 1 - sstep(0.10, 0.43, night);
      if (late !== (place.light === EMB)) place.setLight(late ? 'embers' : 'midnight');
      // who is awake in the windows, and how the far houses look, goes over slowly: a change at one moment would be seen in every street
      { const k = sstep(DAWN - 0.16, DAWN + 0.16, night), a = MID, b = EMB; L.uAwake.value.set(lerp(a.awake[0], b.awake[0], k), lerp(a.awake[1], b.awake[1], k), lerp(a.far, b.far, k), lerp(a.line, b.line, k)); }
      if (dawn > 0) place.dawn(sstep(0, 1, dawn)); else { mixLight(G, base, DARK, n); U.uSunCol.value.multiplyScalar(0.25 + 0.75 * moon); }
      { const e = lerp(-5.5 * RAD, Math.asin(base.moon.y), high), f = Math.cos(e) / Math.hypot(base.moon.x, base.moon.z); L.uMoon.value.set(base.moon.x * f, Math.sin(e), base.moon.z * f); }
      // its colour fades only when it is out of sight (a moon without light would be a hole in the sky)
      L.uMoonC.value.copy(base.moonC).lerp(V1.set(1.0, 0.62, 0.34), late ? 0 : 0.55 * (1 - high)).multiplyScalar(high > 0.12 ? 1 - 0.12 * dawn : high / 0.12); L.uStars.value = lerp(base.stars, 0.8, n) * (1 - dawn); L.uIce.value = late ? 1 - n : 0; L.uSoot.value = lerp(late ? EMB.soot : MID.soot, 0.79, n);
      gather(G, 0.30 + 0.25 * n, dawn > 0 ? EMB.exposure : lerp(base.exposure, DARK.exposure, n));
      // how far its light reaches: every small lamp that is gone takes a ring of streets with it, and at the end all of them. Then, one after another, people put candles into their windows
      const want = st.phase === 'dark' ? (city.up > 0 ? 700 : -160) : st.lives >= 3 ? ALL : st.lives === 2 ? 860 : st.lives === 1 ? 470 : 90;
      city.reach = city.up > 0 ? lerp(-60, 760, city.up) : damp(city.reach > 1450 && want < 1450 ? 1450 : city.reach, want, want > city.reach ? 0.5 : 1.5, G.dt || 0.016);
      place.reach = city.reach - (st.dip > 0 && st.phase !== 'dark' && city.reach < 1450 ? st.dip * 90 : 0);
      tower.userData.heat = 0.002 + 1.25 * clamp(st.lit, 0, 1.2) * (0.94 + 0.06 * Math.sin(S.w * 9));
    },
    lamps(glow) {
      const c = G.gun.glass() ? 0.55 : 1;      // through the glass one wants to see the machine, not only its light
      for (const a of riders) if (a.on) { at_(a.m, 0.7, 8.9, 2.6, V1); const b = 1 + 2 * (a.aim / AIM_); glow(V1, 6.5 * (1 + 0.3 * b), 3.4 * c * b, 0.55 * c * b, 0.07, 3); }
      for (const a of ships) if (a.on) { V1.copy(a.pos).add(a.at); const b = 0.85 + 0.15 * Math.sin(S.w * 6 + a.i); glow(V1, 8.5, 3.2 * c * b, 1.35 * c * b, 0.28 * b, 4); for (const e of [-1, 1]) { at_(a.m, 2.2 * e, 0.9, 5.4, V1); V2.copy(cam.position).sub(V1); V3.set(0, 0, 1).applyQuaternion(a.q); if (V2.dot(V3) > 0) glow(V1, 4.4, 2.6 * c, 0.8 * c, 0.14, 2); } }
      for (const a of sweeps) if (a.on) { at_(a.m, 0, 2.4, 2.6, V1); glow(V1, 6.8, 3.2 * c, 1.1 * c, 0.20, 3); }
      for (const a of cars) if (a.on) { at_(a.nose, 0, 7, 13.4, V1); glow(V1, 15, 3.2 * c, 1.5 * c, 0.5 * c, 8); if (a.hits < 3) { at_(a.wagon, 0, 5.4, 0, V1); glow(V1, 20, 1.3 * c, 0.4 * c, 0.06, 4); } }
      for (const a of [...riders, ...cars]) if (a.shot >= 0) glow(a.ball, 5, 2.4, 0.8, 0.12, 2);
    },
    look(visible) {
      visible(tower, true, wide, 0.12); tower.userData.caster.visible = false;
      for (const a of riders) visible(a.m, a.on || a.busy, 12, 0.04);
      for (const a of ships) { visible(a.m, a.on || a.busy, 16, 0.05); visible(a.bell, a.on || a.busy, 28, 0.06); visible(a.chain, a.on, 34, 0.04); }
      for (const a of sweeps) { visible(a.m, a.on || a.busy, 26, 0.045); visible(a.leg, a.on || a.busy && !a.m.userData.loose, 9, 0.045); }
      for (const a of cars) { visible(a.wagon, a.on || a.busy, 26, 0.05); visible(a.nose, a.on || a.busy, 34, 0.05); visible(a.armour, a.on || a.busy, 26, 0.05); visible(a.gun, a.on || a.busy, 14, 0.05); }
      // six lamps shine on whatever is closest to the flame, from the side of the rifle: nothing one aims at is a black shape
      const near = list.length > 6 ? [...list].sort((a, b) => a.eta() - b.eta()) : list; for (let i = 0; i < 6; i++) { const a = near[i]; if (!a) { place.spot(i, HIDE, 1, 0, 0, 0); continue; } V1.copy(a.kind === 'sweep' ? a.pos : a.heart.pos); V2.copy(G.gun.EP).sub(V1).setY(0).normalize(); const big = a.kind === 'car' || a.kind === 'snuffer'; place.spot(i, V3.copy(V1).addScaledVector(V2, big ? 30 : 17).setY(V1.y + (big ? 17 : 11)), big ? 92 : 46, big ? 3.4 : 4.0, big ? 2.6 : 2.9, big ? 1.8 : 1.9); }
    },
    sounds() {
      const c = cars.find((a) => a.on), a = c || riders.filter((q) => q.on && seen(q.pos)).sort((p, q) => p.eta() - q.eta())[0], k = S.cam === 'film' || S.cam === 'quiet' ? 0 : c ? (seen(c.pos) ? 0.45 : 0.2) : a ? 0.16 : 0;
      return { train: [k, c ? 0.85 : 1.5, a ? G.pan(a.pos) : 0] };
    },
    shadowAt(out) { const t = S.focus; if (t?.on && S.sc > 0.5) { out.copy(t.pos); return 60; } out.set(HILL.x, HILL.top + 20, HILL.z); return 130; },
    frame() {
      const t = S.focus, y = G.gun.yawOf(LIGHT), p = G.gun.pitchOf(LIGHT);
      if (t?.on) return { y: lerp(t.ay, y, tall() ? 0.40 : 0.55), p: lerp(t.ap, p, tall() ? 0.50 : 0.55) - (tall() ? 5.6 : 2) * RAD };
      return { y: y - (tall() ? 0 : 4) * RAD, p: p - (tall() ? 5 : 4.5) * RAD };
    },
    attract() {
      if (!att.on) { W.reset(); att.on = true; for (const [i, s] of [[0, climbAt(690)], [1, climbAt(676)], [2, climbAt(745)]]) { spawn({ kind: 'rider', v: 0.5, lane: 0 }); riders[i].s = s; } spawn({ kind: 'snuffer', v: 0.45, lane: 0 }); ships[0].s = 230; list.length = 0; }
      for (const a of riders) if (a.on && a.s > STOP - 12) a.s = FROM;
      for (const a of ships) if (a.on && a.s > a.lane.L * 0.78) a.v = -Math.abs(a.v) * 0.6; else if (a.on && a.s < 90) a.v = Math.abs(a.v) || 12;
    },
    /** the great lamp is out and the city black, ring after ring. Then a few windows light up at the foot of the hill, and more, and more: every one of them has put a candle there */
    dark(t, dt, look) {
      city.up = sstep(3.2, 15, t);
      if (t > 3.2 && !dk.sang) { dk.sang = true; play('watch-done', { volume: 0.55, rate: 0.8 }); }
      const e = sstep(1.0, 9, t); cam.position.addScaledVector(V1.copy(cam.position).sub(LIGHT), (tall() ? 1.0 : 0.85) * e); cam.position.y += 40 * e; look.lerp(V2.set(HILL.x - 20, 330, HILL.z + 260), 0.24 * e);
    },
    reset() {
      list.length = 0; ends.length = 0; att.on = false; dk.sang = false; Object.assign(city, { reach: ALL, up: 0 });
      if (place.light !== MID) place.setLight('midnight');
      place.dawn(0); place.reach = ALL; L.uDark.value.x = HILL.x; L.uDark.value.y = HILL.z; L.uDark.value.w = 70;
      for (const a of [...riders, ...ships, ...sweeps, ...cars]) { a.gen++; a.on = a.busy = false; a.pos.y = -900; for (const m of a.ms) { D.whole(m); m.userData.loose = false; m.userData.cut = null; hide(m); } }
    },
    dispose() { L.uDark.value.copy(dark0); was.r = wide; place.dawn(0); L.uIce.value = place.light.ice || 0; L.uStars.value = place.light.stars; L.uSoot.value = place.light.soot; L.uMoonC.value.copy(place.light.moonC); L.uMoon.value.copy(place.light.moon); for (let i = 0; i < 6; i++) place.spot(i, HIDE, 1, 0, 0, 0); G.stopLoop('train', 0.4); },
  }, att = { on: false }, dk = { sang: false };
  const M = createWatch(G, watch, W);
  return Object.assign(M, { riders, ships, sweeps, cars, ways: WAYS, lanes: LANES });
}
