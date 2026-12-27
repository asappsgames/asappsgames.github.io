// The launch as plain numbers: its clocks, and from them where the rocket is, how it leans, how bright its fire is. No pictures in here: fire.js draws it, look.js lets its light run over everything.
// It belongs to the player: the engines light when he passes AT.fire, so the last car on the road sees the start too. It has two parts, and a wall of steam between them:
//   1. on the pad, close beside the road: fire, a moment held down, it lifts off while one drives past and looks up at it. T: seconds since the engines lit (below 0: the countdown)
//   2. one comes out of the steam: it climbs ahead on a pillar of fire, behind the line, before the first sun. B: seconds since then
// The steam hides that it has flown ahead of us in that second. Both clocks follow the car a little, so that a slow driver sees the same as a quick one.
import { V3, clamp, lerp, sstep } from '../../util.js';
import { AT, PAD } from './shape.js';

export const SCALE = 1.35, HOLD = 1.4, TOP = 13;                 // the rocket is this much larger than its model; seconds it is held down while the engines run up; height of the pad
const PUSH = 15, OVER = PAD.s + 20, PACE = 80;                   // how it climbs from the pad, m/s2; metre at which the second part begins; the speed both clocks reckon with

export class Launch {
  /** course: the road (in its own metres). */
  constructor(course) {
    const at = (s, lat, y) => { const p = course.place(s, lat, 0, new V3()); p.y = y; return p; }, th = course.th(PAD.s); this.down = new V3(Math.sin(th), 0, -Math.cos(th)); this.side = new V3(Math.cos(th), 0, Math.sin(th));
    this.footA = at(PAD.s, PAD.lat, TOP); this.footB = at(AT.rise, 46, 0); this.wrap = new V3(); this.at = new V3(); this.up = new V3(0, 1, 0); this.reset(0);
  }
  /** Seconds until somebody who drives like most arrives at the place where it starts. */
  left(s) { return Math.max(0, (AT.fire - s) / 66); }
  /** As it would be if somebody had driven here at the usual speed: also for the replay, which jumps to any metre. */
  reset(s) { this.T = s < AT.fire ? -this.left(s) : (s - AT.fire) / PACE + 0.001; this.B = s > OVER ? (s - OVER) / PACE : -1; this.pose(); }
  /** h: seconds, s: metre of the player. */
  step(h, s) {
    if (this.T <= 0) this.T = s >= AT.fire ? 0.001 : -this.left(s); const keep = (t, due) => t + h * (s > AT.finish ? 1 : clamp(1 - (t - due) * 0.6, 0.4, 1.7));
    if (this.T > 0) { this.T = keep(this.T, (s - AT.fire) / PACE); if (this.B >= 0) this.B = keep(this.B, (s - OVER) / PACE); else if (s > OVER && this.T > HOLD) this.B = 0; } this.pose();
  }
  /** Where the engines are, t seconds after lift-off (climb), t seconds into the second part (rise). */
  climb(t, out) { return out.copy(this.footA).setY(TOP + PUSH * Math.max(0, t) ** 2 / 2); }
  rise(t, out) { return out.copy(this.footB).sub(this.wrap).addScaledVector(this.down, 2 * t + 0.9 * t * t + 9 * Math.max(0, t - 8) ** 2).setY(t < 9 ? 3 + 5.2 * t + 0.95 * t * t : 126.75 + 22.3 * (t - 9)); }                       // BALL_VS in fire.js goes the same way
  pose() {
    const { T, B } = this; this.ahead = B >= 0; if (this.ahead) { this.rise(B, this.at); this.up.set(0, 1, 0).addScaledVector(this.down, 0.10 + 0.22 * sstep(2, 14, B)).normalize(); } else { this.climb(T - HOLD, this.at); this.up.set(0, 1, 0); }
    this.big = SCALE * (this.ahead ? 1.2 : 1); this.free = T > HOLD; this.high = this.at.y - (this.ahead ? 0 : TOP);
    this.lit = T <= 0 ? 0 : sstep(0, 0.35, T) * lerp(0.6, 1, sstep(0.5, HOLD, T)) * (this.ahead ? sstep(0, 0.9, B) : 1);
  }
}
