// How the body of a car lives while it drives: the ground shakes it, the joints of a bridge knock, a slide swings it, the nitro lifts its nose. Only for the eye: the race (race.js) knows nothing of it.
import { clamp, damp, sstep, TAU } from './util.js';
import { LEVELS } from './levels.js';

/** How rough a road is (surface in levels.js). A road may say it itself: road.ride = { rough: 1.5, joints: [[from, to, every, how hard]] }, metres. */
const ROUGH = { wet: 1, concrete: 0.9, sand: 1.15, snow: 0.7, ice: 0.5, ash: 1.25, stone: 1.9, planks: 2, wood: 1.8, moss: 1.3, earth: 1.4 };
/** Where the road is laid in pieces: bridges, piers, slabs of concrete. The metres are those of the race. */
const JOINTS = {
  r1: [[3830, 1e5, 24]], r1b: [[-4000, -1630, 24]], r3: [[4880, 1e5, 24]], r3b: [[-4000, -1886, 24]], r4: [[3640, 4660, 24]], r4b: [[-2060, -1040, 24]], r9: [[-1e4, 1e5, 24, 0.45]], r9b: [[-1e4, 1e5, 24, 0.45]], r10: [[500, 900, 12, 0.6], [2560, 3860, 12, 0.7], [4150, 1e5, 24, 0.9]], r10b: [[-1e4, -1540, 24, 0.9], [-1260, 40, 12, 0.7]],
};
const bump = (u) => (u >= 0 && u < 1 ? Math.sin(Math.PI * u) * (1 - 0.35 * u) : 0);

export class Ride {
  /** heft: drive.heft of the car. Big ones move slower and further, small ones quicker. */
  constructor(heft = 1) { this.m = clamp(heft, 0.5, 3); this.slow = this.m ** -0.22; this.t = 0; this.slide = 0; this.way = 1; this.phase = 0; this.nose = 0; this.rough = 1; this.o = { y: 0, roll: 0, pitch: 0, yaw: 0, wing: 0, knock: 0 }; }
  #use(road) { this.road = road; const q = road.ride || {}; this.goal = this.rough = q.rough ?? ROUGH[road.surface || LEVELS.find((l) => l.id === road.id)?.surface] ?? 1; this.joints = q.joints || JOINTS[road.id] || []; }
  /** n: blended numbers of the race, S: the rest of the car's state, h: seconds. calm: fewer movements. on: the camera sits on the car. Returns metres and radians to be added to the pose. */
  step(road, n, S, h, air, calm, on) {
    if (road !== this.road) this.#use(road); const o = this.o, v = n.v, f = this.slow; this.t = (this.t + h) % 3600; const t = this.t * TAU * f, k = Math.min(1.25, (v / 75) ** 2) * (air ? 0 : 1) * (calm ? 0.25 : 1), a = k * this.rough;
    o.y = a * (0.022 * Math.sin(t * 2.3) + 0.011 * Math.sin(t * 1.37 + 2) + 0.009 * this.m ** -0.3 * Math.sin(t * 7 + 1.1)); o.roll = a * 0.0095 * (Math.sin(t * 1.7 + 0.6) + 0.5 * Math.sin(t * 4.1)); o.pitch = a * 0.0050 * Math.sin(t * 2.9 + 2.2); o.yaw = 0;
    // joints: first the front wheels, then the rear ones, 2.5 m later
    o.knock = 0; if (!air && v > 15) for (const [from, to, every, hard = 1] of this.joints) if (n.s > from && n.s < to) { const d = (n.s - from) % every, w = v * 0.09, front = bump(d / w), rear = bump(((d - 2.5 + every) % every) / w), q = hard * sstep(15, 45, v) * this.m ** -0.25 * (calm ? 0.3 : 1); o.y += 0.026 * q * (front + rear) * 0.62; o.pitch += 0.014 * q * (front - rear); o.knock = q * front; }
    // the slide: the tail swings, the body leans outwards
    const drift = S.drift || 0; if (drift) this.way = drift; this.slide = damp(this.slide, drift && !air ? 1 : 0, drift ? 5 : 7, h); if (this.slide > 0.002) { this.phase = drift || this.phase ? (this.phase + h * TAU * 1.6 * f) % TAU : 0; const s = Math.sin(this.phase); o.yaw = calm ? 0 : this.slide * 0.052 * s * (on ? 0.2 : 1); o.roll -= this.slide * this.way * (calm ? 0.018 : 0.030 + 0.009 * Math.sin(this.phase * 2 + 0.8)); } else this.phase = 0;
    // the nitro
    const b = S.burn ? (S.burnT || 0) : -1; this.nose = damp(this.nose, b < 0 ? 0 : 1 - 0.55 * sstep(0.5, 1.2, b), b < 0 ? 5 : 16, h); o.pitch += this.nose * (calm ? 0.010 : 0.024);
    o.wing = 0.008 * k * sstep(67, 73, v) * Math.sin(this.t * TAU * 19); return o;
  }
}
