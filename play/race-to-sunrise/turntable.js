// The garage: how the car turns on its table, where the camera stands for each tab of the menu, and what a finger or the mouse does with it. No pictures in here, only numbers; game.js poses the car with them and camera.js the lens.
//
// phi says from where one looks at the car, seen from above: 0 from behind, PI / 2 at its right side, PI from in front, -PI / 2 at its left side.
// The camera hardly moves along the road (AZ), the table turns: so the street behind the car stays the one that was chosen for it (road.show).
// Everything glides on springs without any overshoot. A new tab in the middle of a glide simply gives them another goal, so nothing ever jumps or stops short.
import { clamp, lerp, sstep, damp, wrap, TAU } from './util.js';

const { PI, sin, cos, abs, exp, atan2, max, min } = Math, SIDE = PI / 2, FULL = 0.17, REST = 5;                 // FULL: speed of the slow full turn, rad/s. REST: seconds without a touch until the view of the tab comes back
const KEYS = ['el', 'x', 'y', 'z', 'wide', 'tall', 'dist', 'key', 'roll', 'pool'];

/** One view per tab. c: the car's real size (shape() in bodies.js; metres, x right, y up, z back). Returns
 *  phi    the places to look from, the nearest one is taken; left out: the slow full turn    swing  how far it sways there
 *         (a car whose detail is hidden from there has its own numbers in garage.js: views)
 *  eye    height of the camera    x y z  the point of the car it looks at    wide tall  metres that have to be seen    dist  metres to that point    key  lamp beside the camera    roll  speed of the wheels, rad/s    burn  the flame burns    pool  the light under the car is turned up, the ring of the table down */
const VIEWS = {
  car: (c) => ({ eye: 1.02 + 0.10 * max(0, c.high - 1.2), z: c.mid, y: 0.10 + 0.42 * max(c.high, 1.15), wide: lerp(5.1, c.long + 0.55, 0.75), tall: max(2.1, c.high * 1.45), dist: 8.2, key: 0.10 }),
  paint: (c) => ({ ...VIEWS.car(c), key: 0.22 }),
  wheels: (c, room) => ({ phi: [SIDE, -SIDE], eye: 0.62, y: 0.40, z: room ? c.mid : c.wheels[0], wide: (room ? c.long + 0.2 : c.wheels[1] + 0.38) * 6.4 / (6.4 - c.broad / 2), // room: on a wide screen the whole car stands there, on a phone the two wheels
    tall: 1.55, dist: 6.4, key: 0.8, roll: 0.9 }),
  flame: (c) => ({ phi: abs(c.pipe[0]) > 0.15 ? [Math.sign(c.pipe[0]) * 0.62] : [0.62, -0.62], eye: c.pipe[1] + (c.pipe[3] ? 0.35 : 0.62), x: c.pipe[0] * 0.5, y: c.pipe[1] + (c.pipe[3] ? -0.35 : 0.12), z: c.pipe[2] + (c.pipe[3] ? 0.45 : -0.45), wide: c.pipe[3] ? 4.3 : 3.3 + 0.2 * max(0, c.high - 1.2), tall: c.pipe[3] ? 3.9 : 1.9, dist: 5.6, key: 0.12, burn: 1 }),
  plate: (c) => ({ phi: abs(c.plate[0]) > 0.15 ? [Math.sign(c.plate[0]) * 0.20] : [0.20, -0.20], eye: c.plate[1] + 0.34, x: c.plate[0] * 0.8, y: c.plate[1] + 0.06, z: c.plate[2], wide: 1.45, tall: 0.95, dist: 3.5, key: 0.35 }),
  glow: (c) => ({ phi: [SIDE + 0.42, -SIDE - 0.42, SIDE - 0.42, 0.42 - SIDE], eye: 0.92 + 0.3 * max(0, c.high - 1.2), y: 0.26 + 0.42 * max(0, c.high - 1.2), z: c.mid, wide: c.long * 0.93 + 0.45, tall: 1.9 + 1.2 * max(0, c.high - 1.2), dist: 7.2, key: 0, pool: 1 }),
  livery: (c) => ({ phi: [SIDE + 0.40, -SIDE - 0.40, SIDE - 0.40, 0.40 - SIDE], swing: 0.16, z: c.mid, eye: 1.25 + 0.15 * max(0, c.high - 1.2), y: 0.08 + 0.42 * max(c.high, 1.1), wide: c.long * 0.93 + 0.75, tall: max(1.9, c.high * 1.3), dist: 7.6, key: 0.42 }),
  roof: (c) => { const q = c.thing, k = q ? 0.86 : 1, sd = q && abs(q[0]) > 0.05 ? Math.sign(q[0]) : 0; return { phi: q && q[1] > 0.4 && sd ? [sd * 0.85] : [PI - 0.80, 0.80 - PI, 0.85, -0.85], eye: 2.35 + 0.75 * c.top, x: q ? q[0] * 0.4 : 0, z: q ? lerp(c.mid, q[1], 0.4) : c.mid, y: 0.12 + (q ? 0.60 : 0.52) * c.top, wide: (c.long * 0.74 + c.broad * 0.68 + 0.1) * k, tall: (c.top + 0.75) * k, dist: 7.4, key: 0.30 }; },
};
export const KINDS = Object.keys(VIEWS);

/** A spring that arrives without swinging over. o[x], o[x + 'V']: place and speed; w: how quick (it is there after about 6 / w seconds). */
const glide = (o, x, goal, w, dt) => { const v = x + 'V', y = o[x] - goal, c = o[v] + w * y, e = exp(-w * dt); o[x] = goal + (y + c * dt) * e; o[v] = (o[v] - w * c * dt) * e; };

export class Turntable {
  constructor(calm) { this.calm = calm; this.kind = 'car'; this.now = {}; this.turn = 0; this.az = 2.6; this.open(); }
  /** The garage opens: the first picture already stands. */
  open() { this.fresh = true; this.kind = 'car'; this.phi = 2.55; this.phiV = 0; this.lift = 0; this.liftV = 0; this.hand = null; this.free = 99; this.mine = false; this.quick = 9.5; this.arrow = this.tip = 0; this.whirl = 0; this.car = null; }
  /** Another tab: the table turns to its view on the shorter way. The same tab again (another part was put on): the view stays as it is, also when the player has turned the car. */
  look(kind) {
    if (!VIEWS[kind]) kind = 'car'; if (kind === this.kind && !this.fresh) { if (this.mine) this.free = 0; return false; } this.kind = kind; this.goal = null; this.mine = false; this.hand = null; this.free = 99; return true;
  }
  /** Something new was put on: the wheels show themselves with a quick turn. */
  flick() { if (this.kind === 'wheels') this.whirl = 7; }

  /** e: pointer event of kit/stage.js. px: how many pixels of the screen a metre of the car takes up. Returns true while a hand is on the car. */
  pointer(e, px) {
    if (e.type === 'down' && !this.hand && !(e.kind === 'mouse' && e.button > 0)) { this.hand = { id: e.id, x: e.px, y: e.py, v: 0, w: 0, gone: 0, moved: 0 }; return true; } const h = this.hand; if (!h || e.id !== h.id) return !!h;
    if (e.type === 'move') { const dx = e.px - h.x, dy = e.py - h.y; h.x = e.px; h.y = e.py; h.moved += abs(dx) + abs(dy); if (h.moved < 5) return true; this.#take(); const a = -dx / (px * 1.9), b = dy / (px * 4.2); this.phi += a; h.v += a; this.lift = clamp(this.lift + b, -0.9, 0.9); h.gone = 0; return true; }
    if (e.type === 'up') { this.hand = null; this.phiV = h.gone < 0.09 && !e.cancel ? clamp(h.w, -7, 7) : 0; }
    return false;
  }
  key(name, down) { const s = name === 'left' ? 1 : name === 'right' ? -1 : 0; if (!s) return; if (down) { this.#take(); this.arrow = s; } else if (this.arrow === s) this.arrow = 0; }
  /** A stick, held: how fast the car turns and tips, -1 to 1. */
  push(x, y) { if (x || y) this.#take(); this.arrow = -x; this.tip = y; }
  #take() { if (!this.mine) { this.mine = true; this.phiV = 0; this.liftV = 0; } this.free = 0; }

  /** One picture later. clock: slow time for the drift of the camera. c: size of the car that stands there (or comes). */
  update(dt, clock, c) {
    const v = { ...VIEWS[this.kind](c, this.room), ...c.own?.[this.kind] }, o = this.now, h = this.hand, calm = this.calm, fresh = this.fresh, still = !!v.phi; this.az = 2.6 + (calm ? 0 : 0.20 * sin(clock * 0.09));
    if (this.car && this.car !== c) this.quick = 5.5; this.car = c;
    // --- the way round
    if (still && this.goal === null) { let best = 9; for (const p of v.phi) { const d = wrap(p - this.phi); if (abs(d) < abs(best)) best = d; } this.goal = this.phi + (fresh ? wrap(v.phi[0] - this.phi) : best); this.quick = lerp(9.5, 6.8, min(1, abs(best) / PI)); }
    if (this.arrow) { this.free = 0; this.phiV = damp(this.phiV, this.arrow * 1.9, 9, dt); } if (this.tip) { this.free = 0; this.lift = clamp(this.lift + this.tip * 0.9 * dt, -0.9, 0.9); }
    if (h) { h.gone += dt; const now = dt > 0 ? h.v / dt : 0; h.w += (now - h.w) * (1 - exp(-22 * dt)); h.v = 0; if (h.moved >= 5) this.free = 0; }                                             // the speed of the hand, a little smoothed: with it the car goes on turning
    else if (this.mine) { this.phi += this.phiV * dt; this.phiV *= exp(-(this.arrow ? 0 : 2.3) * dt); this.free += dt; if (this.free > REST && !this.arrow) { this.mine = false; this.quick = 4.6; if (still) { this.phiV = 0; let best = 9; for (const p of v.phi) { const d = wrap(p - this.phi); if (abs(d) < abs(best)) best = d; } this.goal = this.phi + best; } } }
    if (!this.mine && !h) { if (still) { const sway = calm || !v.swing ? 0 : v.swing * sin(clock * 0.42); if (fresh) { this.phi = this.goal + sway; this.phiV = 0; } else glide(this, 'phi', this.goal + sway, this.quick, dt); } else { this.phiV = damp(this.phiV, FULL, 2.6, dt); this.phi += this.phiV * dt; } glide(this, 'lift', 0, 5, dt); }
    if (abs(this.phi) > TAU * 2) { const k = TAU * Math.round(this.phi / TAU); this.phi -= k; if (this.goal !== null) this.goal -= k; }
    // --- where the camera looks. Turned far away from its view, a detail lies behind the car: then the whole car comes back into the picture
    const off = still ? sstep(0.50, 1.35, abs(wrap(this.phi - this.goal))) : 0, all = off > 0 ? VIEWS.car(c) : null, g = this.want ||= {}; g.x = v.x || 0; g.y = v.y; g.z = v.z || 0; g.wide = v.wide; g.tall = v.tall; g.dist = v.dist; g.key = v.key; g.pool = v.pool || 0; g.roll = calm ? 0 : v.roll || 0; g.el = atan2(v.eye - v.y, v.dist) + (still || calm ? 0 : 0.036 * sin(clock * 0.055 + 1));
    if (all) { g.x *= 1 - off; g.y = lerp(g.y, all.y, off); g.z *= 1 - off; g.wide = lerp(g.wide, all.wide, off); g.tall = lerp(g.tall, all.tall, off); g.dist = lerp(g.dist, all.dist, off); }
    for (const k of KEYS) if (fresh) { o[k] = g[k]; o[k + 'V'] = 0; } else glide(o, k, g[k], k === 'key' || k === 'roll' || k === 'pool' ? 6 : this.quick, dt); this.fresh = false;
    this.whirl *= exp(-2.4 * dt); this.spin = o.roll + this.whirl * min(1, o.roll); this.burn = !!v.burn && off < 0.9; this.turn = this.phi - this.az;
    // --- the same in the numbers of camera.js: the point it looks at turns with the table
    const el = clamp(o.el + this.lift, atan2(0.24 - o.y, o.dist), 0.98), t = this.turn, s = this.shot ||= {}; s.az = this.az; s.dist = o.dist * cos(el); s.h = max(0.24, o.y + o.dist * sin(el)); s.lookH = o.y; s.ahead = -o.z * cos(t) - o.x * sin(t); s.side = -o.z * sin(t) + o.x * cos(t); s.wide = o.wide; s.tall = o.tall; s.far = o.dist;
    this.lift = clamp(this.lift, atan2(0.24 - o.y, o.dist) - o.el - 0.02, 1.0 - o.el);
  }
}
