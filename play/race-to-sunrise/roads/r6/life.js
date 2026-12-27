// What moves on both sides of Fire mountain: the clock, the mountain with its breath, its lightning and its answer at the line, clouds and geysers, bombs with their sounds. The roads say where things stand and when they show.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, rng } from '../../util.js';

/** A geyser stands every STEP metres beside the last straight, left and right in turn; every second one is the same, so the endless road fits together. */
export const STEP = 84;
export const geyser = (i) => (((i % 2) + 2) % 2 ? { lat: 30, k: 1.25, H: 38 } : { lat: -27, k: 1.1, H: 46 });
/** How much taller the mountain stands than its model. */
export const TALL = 1.28;

export class Life {
  /** set: { NOW, bombs, since(i, t), fly, plain: metre of the first geyser, cones: height of each cone, vents } */
  constructor(place, set) {
    this.place = place; this.set = set; this.r = rng(7); this.ages = new Map(); this.cam = new V3(); this.steps = set.NOW.n; this.lastS = 0; this.lastT = 0; this.clock = 0; this.flash = -9; this.nextFlash = 3; this.broke = -1; this.heat = 0; this.fell = set.bombs.map(() => 9); this.cinder = place.kits.by.cinder; this.q = {};
  }
  say(n, o) { this.place.say?.(n, o); }
  /** Called first in every picture. back: seconds jumped back mean a new race. */
  tick(t, h, s) {
    const { NOW } = this.set, { U, light, course, calm } = this.place; this.racing = NOW.n !== this.steps; this.steps = NOW.n; this.now = this.racing ? NOW.t : t; this.race = NOW.race; this.after = this.racing && this.race.phase === 'after'; this.h = h; this.s = s; this.dt = this.racing ? Math.max(0, this.now - this.lastT) : h; this.lastT = this.now; this.clock += Math.min(this.dt, 0.1); U.uNow.value = this.clock % 3600; this.calm = calm ? 0.35 : 1;
    if (s < this.lastS - 400 || s < 60) { this.ages.clear(); this.broke = -1; this.fresh = true; } else { this.fresh = false; if (s < this.lastS - 100) { const m = new Map(); for (const [k, v] of this.ages) m.set(k - 2, v); this.ages = m; } }
    U.uWayAt.value = s - 12; U.uWay.value.set(course.th(s - 12), course.th(s + 33), course.th(s + 78), course.th(s + 168)); this.cam.copy(light.U.uCam.value);
  }
  /** The mountain breaks out when the car crosses the line. E: seconds since then or -1, out: how strong (0..1). */
  answer(finish, kick = 1.5) {
    if (this.after && this.broke < 0 && this.s >= finish) { this.broke = this.clock; this.say('fire-erupt', { volume: 1 }); this.place.kick?.(kick * this.calm); } this.E = this.broke < 0 ? -1 : this.clock - this.broke; this.out = this.E < 0 ? 0 : sstep(0, 1.6, this.E) * (1 - 0.45 * sstep(14, 40, this.E)); this.breath = 0.80 + 0.12 * Math.sin(this.clock * 0.61) + 0.08 * Math.sin(this.clock * 1.7 + 1); return this.E;
  }
  /** 1 while a bomb has just been thrown that will land ahead. */
  thrown() { const { bombs, since, fly } = this.set; let k = 0; if (this.racing) for (let i = 0; i < bombs.length; i++) { const d = since(i, this.now); if (!bombs[i].drip && Math.abs(bombs[i].s - 200 - this.s) < 460 && d < -fly + 0.9) k = Math.max(k, 1 - (d + fly) / 0.9); } return k; }
  /** Puts the mountain at x, z, turned by yaw. power: how bright its lava burns. ground: height of the mirror. bright: 1 by night, less by day. */
  mountain(x, z, yaw, power, ground, thrown, bright) {
    const { U, light, peak: K, fire: F, calm } = this.place, { out, E, clock } = this, L = light.U; this.heat += (power - this.heat) * Math.min(1, this.h * 6); this.power = power; U.uHill.value.set(x, z, this.heat, E); K.U.uPeak.value.set(x, -2, z, yaw); K.U.uPeakT.value.set(1, TALL, ground, out); void calm;
    const J = F.U.uJet.value, v = F.U.uJetV.value, k = F.U.uJetK.value, up = [48 + 14 * thrown + 48 * out, 40 + 66 * out, 34 + 82 * out], y = 350 * TALL; F.crown(E, x, y, z); if (E > 0) { const b = Math.exp(-E * 1.6) * this.calm; L.uAmb.value.x += 1.5 * b; L.uAmb.value.y += 0.5 * b; L.uAmb.value.z += 0.12 * b; }
    for (let i = 0; i < 3; i++) { const n = F.SLOT.peak + i; J[n].set(x + (i - 1) * 16, y, z + (i - 1) * 9, E < 0 || i === 0 ? 40 + clock % 900 : E > 0.05 * i ? 12 + clock % 900 : -9); v[n].set((i - 1) * 7 * (0.3 + out), up[i], (1 - i) * 4, Math.min(12, up[i] / 9.8 * 2.15)); k[n].set(0.30 + 0.12 * out, 4.2 + 3.2 * out, 1e9, (i === 0 || out > 0.02 ? 1 : 0.7) * (0.9 + 0.7 * out) * bright); }
  }
  /** No mountain in the picture: the road runs inside it. x, z: where the fire of the crater stands, power: how bright it lights the sky. */
  inside(x, z, power) { const { U, fire: F } = this.place; this.power = power; this.heat = power; U.uHill.value.set(x, z, power, -9); F.crown(-1); for (let i = 0; i < 3; i++) F.U.uJet.value[F.SLOT.peak + i].w = -9; }
  /** Lightning in its cloud. dim: weaker by day. */
  lightning(dim = 1) {
    const { r, clock, out } = this, f = this.place.peak.U.uFlash.value; if (clock > this.nextFlash) { this.flash = clock; const seed = r(); this.nextFlash = clock + (out > 0.3 ? 0.7 + r() * 1.3 : 3.6 + r() * 5.5); f.set(0, seed, 0.34 + r() * 0.34, 0.42 + r() * 0.30); }
    const fl = clock - this.flash; f.x = (fl < 0.6 ? Math.exp(-fl * 11) + (fl > 0.12 ? 0.8 * Math.exp(-(fl - 0.12) * 8) : 0) : 0) * this.calm * (0.9 + out) * dim;
  }
  /** All clouds of one picture. big: { x, y, z, H, base } the cloud of the mountain or null. */
  clouds(big) {
    const { place, set, cam, s, out, E, power = 1, dt, h, racing, now } = this, { peak: K, course, kits, U, fire: F } = place, { bombs, since, vents, plain, cones } = set, a = this.q; void F; K.begin(); if (big) K.add(big.x, big.y, big.z, big.H, 0.727 * (1 + 0.12 * sstep(1, 12, E)), 0, E < 0 ? 0.86 : 0.86 + 0.14 * sstep(0, 4, E), 0.34 + 0.45 * out, 0.55 + 0.30 * power + 1.0 * out, 0, 0.10, big.base, cam);
    for (let i = 0; i < bombs.length; i++) { const b = bombs[i], d = since(i, now), w = U.uBomb.value[i], q = this.cinder.items[i]; if (b.drip) continue; const hot = racing && d > 0 && d < 4.6 && Math.abs(b.s - s) < 600; q.y = hot ? q.base + 0.35 - Math.max(0, d - 3.4) * 1.6 : -400; q.sx = q.sy = q.sz = 1 - 0.12 * Math.min(d, 3); kits.write(this.cinder, i); if (hot) K.add(w.x, q.base, w.y, 7 + d * 5, 0.75, 0.21 + i * 0.09, sstep(0, 0.35, d) * (1 - sstep(3.0, 4.6, d)), 2.6, 3.4 * Math.exp(-d * 0.5), 0.05, 0.9, q.base, cam); }
    for (const q of vents) if (q.s > s - 30 && q.s < s + 520) K.add(q.x, q.y, q.z, q.H, q.wide, q.seed, q.full * sstep(520, 400, q.s - s) * sstep(-30, 0, q.s - s), q.speed, q.fire * (0.7 + 0.3 * power), q.white, q.soft, q.base, cam);
    const behind = this.after && set.lookBack ? 520 : 40; if (s > plain - 420) for (let i = Math.max(0, Math.floor((s - behind - plain) / STEP)); i <= (s + 460 - plain) / STEP; i++) {
      const m = plain + i * STEP, G = geyser(i); let age = this.ages.get(i) ?? -1; if (age < 0 && m - s < (this.after ? 96 : 190) && m - s > 0) { age = 0; if (m > plain + 100 && racing) this.say('fire-geyser', { volume: 0.5, pan: Math.sign(G.lat) * 0.5, rate: 0.94 + this.r() * 0.12 }); } if (age >= 0) { age += dt || h; this.ages.set(i, age); } const q = course.row(m, a), gx = q.x + Math.cos(q.th) * G.lat, gz = q.z + Math.sin(q.th) * G.lat, up = age < 0 ? 0.10 : 0.10 + 0.90 * sstep(0, 1.5, age) * (1 - 0.55 * sstep(6, 13, age)); K.add(gx, cones[i] + 1.25, gz, G.H * (0.35 + 0.65 * up), 0.55 + 0.25 * up, 0.13 + 0.31 * (i % 2 ? 1 : 0), 0.22 + 0.78 * up, 1.5, 0, 1, 0.42, q.y, cam);
    } K.end();
  }
  /** Ropes, bombs, drops and ash. ash: how much of it is in the air. */
  lava(ash) { const { place, set, clock, h, s, now, cam, racing, race } = this, { fire: F } = place; F.move(clock, h, s, (i) => set.since(i, now), cam, racing && race.slow ? race.slow : 1); F.ashM.visible = ash > 0.004; F.U.uAsh.value = ash; F.dropM.visible = true; }
  /** The whistle and the blow of a bomb. */
  thunder() {
    const { set, now, s, calm, r, fell } = this; if (!this.racing) return; for (let i = 0; i < set.bombs.length; i++) { const d = set.since(i, now), b = set.bombs[i]; if (!b.drip && fell[i] < -1.55 && d >= -1.55 && Math.abs(b.s - 40 - s) < 260) this.say('fire-bomb', { volume: clamp(1 - Math.abs(b.s - s) / 330, 0.15, 0.95), rate: 0.94 + r() * 0.12, pan: b.lat * 0.06 }); if (!b.drip && fell[i] < 0 && d >= 0 && Math.abs(b.s - s) < 160) this.place.kick?.(0.55 * calm * (1 - Math.abs(b.s - s) / 160), 0); fell[i] = d; }
  }
  done() { this.lastS = this.s; }
}
/** Numbers every shader of this mountain shares; bombs: how many. */
export const numbers = (bombs) => ({
  uCrust: { value: null }, uHill: { value: new THREE.Vector4(0, 0, 0.8, -9) }, uPitA: { value: new THREE.Vector4() }, uPitB: { value: new THREE.Vector4() }, uPitC: { value: new THREE.Vector4() }, uShow: { value: new V3(1, 0, 0) }, uWay: { value: new THREE.Vector4() }, uWayAt: { value: 0 }, uNow: { value: 0 },
  uBomb: { value: Array.from({ length: bombs }, () => new THREE.Vector4(0, 0, -9, 2)) }, uBombR: { value: Array.from({ length: bombs }, () => new THREE.Vector4()) },
});
export { lerp };
