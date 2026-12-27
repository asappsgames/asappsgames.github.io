// What moves in the storm: the two wild mills and the giant one with its wheels, barrels that roll down the lane, the sheep that build a gate, the harvesters asleep and the last one that swims home, the dog, geese, the dark lanterns.
// The bodies and their joints are those of r12 (Lively). All metres are the old ones: they fall while the car drives, so s - q.s is how far a thing lies ahead.
import { V3, TAU, clamp, damp, keyed, lerp, sstep } from '../../util.js';
import { Lively, JOINT as OLD } from '../r12/lively.js';
import { PROP } from './storm.js';
import { AT, ROLL, T, sailAt, told } from './shape.js';
import { FLOCK } from './plan.js';

const O = [0, 0, 0];
/** r12's joints, and those of the new bodies (joint, pivots, range, mirrored, simple body from, one side, own uniforms). */
export const JOINT = { ...OLD, tree: [12, O, O, 420, 110, 84], willow: [0, O, O, 460, 200, 220], poplar: [12, O, O, 560, 130, 70], dozer: [11, O, O, 240, 30, 70, false, { uDoze: { value: 1 } }], roller: [3, O, O, 260, 90], gear: [3, O, O, 330, 40], crownwheel: [13, O, O, 330, 20], tinlamp: [2, O, O, 420, 60], nave: [0, O, O, 420, 60], navefront: [0, O, O, 1000, 60], sails: [2, O, O, 1700, 400] };

export class Live extends Lively {
  constructor(place, tools, U, lists) {
    super(place, tools, U, lists, JOINT, PROP); const { by } = this; this.sheep = by.sheep.items; this.build = this.sheep.map((q, i) => (q.build ? i : -1)).filter((i) => i >= 0); this.leap = this.sheep.map((q, i) => (q.leap !== undefined ? i : -1)).filter((i) => i >= 0); for (const i of this.build) { const q = this.sheep[i]; q.home = { s: q.s, lat: q.lat, yaw: q.yaw }; } this.kick = ROLL.map(() => 0); this.gust = 0; this.was = null;
    this.halos = []; const H = place.kits.by.halo; H.items.forEach((q, i) => { if (q.s > AT.village - 24 && q.s < AT.villageEnd + 26) this.halos.push([q, i, q.sx]); }); this.out = null;
  }
  /** s, v: old metre of the car and its speed; race: time of the race; lat: metres of the car to the right in old metres. N: the numbers of the shaders. */
  update(t, h, s, v, race, lat, jump, N) {
    this.carS.value = T - s; const { by, place } = this, calm = place.calm; this.chaff.visible = false; for (const r of this.rings) r.w = 0;
    // sails: those over the road keep to the clock of the race. The giant one turns slowly, its wheels quickly
    if (s < 5400) by.sails.items.forEach((q, i) => { const d = s - q.s; if (d > 1700 || d < -60) return; q.seed = q.mill !== undefined ? sailAt(q.mill, race) : t * (calm ? 0.25 : q.big ? 0.62 : 1.1) * q.dir + q.x; q.seed %= TAU; this.write('sails', i); });
    if (s < 1560 && s > 1100) { const w = t * (calm ? 0.5 : 1.7); by.gear.items.forEach((q, i) => { q.seed = (w * q.turn) % TAU; this.write('gear', i); }); by.crownwheel.items.forEach((q, i) => { q.seed = (w * 0.94) % TAU; this.write('crownwheel', i); }); }
    if (by.mwheel && s > 3900 && s < 4300) by.mwheel.items.forEach((q, i) => { q.seed = (-t * (calm ? 0.4 : 1.15)) % TAU; this.write('mwheel', i); });
    if (s > 2400 && s < 2860) this.#flock(t, h, s, v, lat, jump);
    if (s > 1640 && s < 2520) this.#barrels(t, h, s, jump);
    if (s > 2500 && s < 3780) this.#whales(t, h, s, v, jump, N);
    if (s < 760) this.#geese(t, s); else if (this.gone !== false) { by.goose.items.forEach((q, i) => { q.y = -90; q.s = s; this.write('goose', i); }); } this.gone = s < 760 ? undefined : false;
    // the lanterns of the village go out one after the other, from the first houses on, and faster than we drive
    { const out = s > AT.villageEnd + 100 ? 1e4 : s < AT.village - 40 ? AT.village - 20 : s - keyed([[1640, 60], [1760, 110], [1960, 96], [2180, 34], [2320, -30]], s); N.uOut.value = out; if (this.out !== out) { const K = place.kits.by.halo; for (const [q, i, size] of this.halos) { const k = q.s < out || q.s < AT.village - 8 ? size : 0.001; if (q.sx !== k) { q.sx = k; place.kits.write(K, i); } } this.out = out; } }
    by.tinlamp.items.forEach((q, i) => { q.seed = (calm ? 0.1 : 0.34) * Math.sin(t * 2.3) + 0.12 * Math.sin(t * 5.1); this.write('tinlamp', i); });
  }
  /** The flock: twenty stand across the road, their eyes in our light; then they hop onto each other's backs, left and right, and twelve leap from one pyramid to the other over our heads. */
  #flock(t, h, s, v, lat, jump) {
    const { course, p, sheep } = this, H = AT.herd, d = s - H, th = course.th(H), calm = this.place.calm;
    for (const i of this.build) { const q = sheep[i], b = q.build, o = q.home, from = 136 - 40 * b.k, u = clamp((from - d) / 34, 0, 1), e = u * u * (3 - 2 * u), l = lerp(o.lat, b.lat, e), m = lerp(o.s, b.s, e); course.place(m, l, 0, p); const base = p.y; q.x = p.x; q.z = p.z; q.y = lerp(base + 0.02, course.y(H) + b.up, e) + (2.2 + 2.6 * b.up / 5) * 4 * u * (1 - u) + (u === 0 || u === 1 ? 0.05 * Math.abs(Math.sin(t * 5 + q.seed * 9)) : 0); q.yaw = th + Math.PI / 2 + (u === 1 ? 0.12 * Math.sin(t * 2 + q.seed * 20) : 0.5 * (q.seed - 0.5)); q.lat = l; q.base = base; this.write('sheep', i); }
    const on = sstep(150, 100, d), wide = course.hw(H) + 0.2 + FLOCK.wide * 1.5, top = FLOCK.rows.length * FLOCK.high - 0.2; for (const i of this.leap) { const q = sheep[i], a = (t * (calm ? 0.16 : 0.27) + q.leap) % 1, left = q.leap * 12 % 2 < 1 ? 1 : -1, x = lerp(-wide, wide, a) * left, y = top + 3.4 * 4 * a * (1 - a); course.place(H, 0, 0, p); q.x = p.x + Math.cos(th) * x + Math.sin(th) * 0.9 * left; q.z = p.z + Math.sin(th) * x - Math.cos(th) * 0.9 * left; q.y = on < 0.02 ? -60 : p.y + y - 9 * (1 - on); q.yaw = th + (left > 0 ? Math.PI : 0); q.s = H; q.lat = x; q.base = p.y; this.write('sheep', i); }
    const dog = this.by.dog?.items[0]; if (dog) { const m = clamp(s - 17 - 3 * Math.sin(t * 0.9), 2420, 2700), l = course.hw(m) + 1.5; course.place(m, l, 0.06 + 0.16 * Math.abs(Math.sin(t * 13)), p); dog.x = p.x; dog.y = p.y; dog.z = p.z; dog.yaw = course.th(m) + Math.PI; dog.s = m; dog.lat = l; this.write('dog', 0); }
    if (h > 0 && !jump && d > -30 && d < 190 && v > 12) { this.bells -= h; if (this.bells < 0) { this.bells = 0.13 + 0.16 * ((t * 7.3) % 1); this.place.say?.('r7-bell', { volume: 0.10 + 0.07 * ((t * 3.1) % 1), rate: 3.4 + 1.9 * ((t * 5.7) % 1), pan: ((t * 2.3) % 1) * 1.6 - 0.8 }); } }
  }
  /** Barrels come down the lane towards us, a good four metres for every ten of ours, and hop on the stones. Whoever is hit rolls away to the side. */
  #barrels(t, h, s, jump) {
    const { course, p, by } = this, calm = this.place.calm; by.roller.items.forEach((q, i) => {
      const n = q.roll, [at, right] = ROLL[n], d = s - at; if (d > 330 || d < -60) return; const m = at - d * 0.42, k = told.hit[n] && d < 0 && Math.abs(told.lat - right) < 2.3 ? 1 : 0; this.kick[n] = jump ? 0 : damp(this.kick[n], k, 6, h); const l = -right - this.kick[n] * Math.sign(right - (told.lat ?? 0) || 1) * 5; course.place(m, l + (calm ? 0 : 0.35 * Math.sin(m * 0.11 + n)), 0, p); const roll = m / 1.2, hop = 0.42 * Math.abs(Math.sin(m * 0.19 + n * 2)) ** 3 + this.kick[n] * 1.6; q.x = p.x; q.y = p.y + 1.20 + hop; q.z = p.z; q.base = p.y; q.s = m; q.lat = l; q.seed = (-roll) % TAU; q.yaw = course.th(m) + 0.10 * Math.sin(m * 0.07 + n * 3); this.write('roller', i); });
  }
  #geese(t, s) {                                                   // a wedge of geese that goes with us towards the sun, under the black lid
    const { course, p, by } = this, k = sstep(700, 380, s) * (1 - 0.45 * sstep(-300, -700, s)); by.goose.items.forEach((q, i) => { const arm = (i % 2 ? 1 : -1) * Math.ceil(i / 2), m = s - lerp(-60, 92, k) + Math.abs(arm) * 3.8 - 5 * Math.sin(t * 0.3), l = 12 - 9 * Math.sin(t * 0.17) + arm * 3.1; course.place(m, 0, 0, p); const th = course.th(m); q.x = p.x + Math.cos(th) * l; q.z = p.z + Math.sin(th) * l; q.y = p.y + 20 + 1.4 * Math.sin(t * 0.6 + i) + 4 * Math.sin(t * 0.21); q.yaw = th + Math.PI; q.s = m; q.base = p.y; this.write('goose', i); });
  }
  /** In the barn one of the sleepers blows chaff at every breath. Outside the last one swims home beside us; its lamp lies on the road before us. */
  #whales(t, h, s, v, jump, N) {
    const { course, p, src, vel, place } = this, W = this.by.whale.items[0]; this.chaff.visible = true; for (const q of src) q.w = 0;
    if (s > AT.barn - 40) { const z = this.by.dozer.items.find((q) => q.s < 3662 && q.s > 3658 && q.lat > 0), th = course.th(z.s), puff = Math.max(0, Math.sin(t * 2.1)) ** 2; src[0].set(z.x + Math.sin(th) * 5, z.y + 8.2, z.z - Math.cos(th) * 5, puff); vel[0].set(0, 0, 0, 0); if (h > 0 && !jump && this.breath !== undefined && Math.sin(t * 2.1) > 0 && Math.sin(this.breath * 2.1) <= 0) place.say?.('storm-rumble', { volume: 0.4, rate: 1.7, pan: -0.4 }); this.breath = t; }
    const u = clamp((3520 - s) / 700, 0, 1), dive = sstep(0, 0.07, u) * (1 - sstep(0.93, 1, u)); W.sx = W.sy = W.sz = 1.3; if (dive <= 0) { W.y = -80; this.write('whale', 0); this.lamp = 0; place.beams.visible = false; return; }
    const m = s - 46 - 9 * Math.sin(u * 5.2), l = -(course.hw(m) + 5.6 + 1.6 * Math.sin(u * 7)), w = Math.sin(t * 0.95); course.place(m, 0, 0, p); const th = course.th(m), fx = -Math.sin(th), fz = Math.cos(th), y = p.y - 0.9 + 1.4 * w - 10 * (1 - dive); W.x = p.x + Math.cos(th) * l; W.z = p.z + Math.sin(th) * l; W.y = y; W.yaw = th + Math.PI - 0.08 * Math.cos(u * 7); W.seed = 0.10 * Math.cos(t * 0.95); W.s = m; W.base = p.y; this.write('whale', 0);
    src[1].set(W.x + fx * 5.2, W.y + 8.8, W.z + fz * 5.2, dive * sstep(-0.1, 0.7, w)); vel[1].set(fx * v, 0, fz * v, 0);
    // the lamp on its forehead, and its light on the road
    const a = m - 24, to = this.to ||= new V3(); course.place(a, 1.5 * Math.sin(t * 0.7), 0.2, to); const hx = W.x + fx * 13.5, hy = W.y + 8.4, hz = W.z + fz * 13.5; place.beam(0, hx, hy, hz, to, Math.hypot(to.x - hx, to.y - hy, to.z - hz) * 1.05, 5.5); place.beams.visible = dive > 0.5; this.lamp = dive; N.uBurn.value[0].set(to.x, to.y + 4.5, to.z, 2.6 * dive); N.uBurn.value[1].set(hx, hy + 1, hz, 0.8 * dive);
  }
}
