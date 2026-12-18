/**
 * The card (or run) in the player's hand, in the Lively feel: it springs up
 * off the felt, trails the finger a touch on a spring, leans into a sideways
 * swipe, and each card further down a held run trails a little more, so the
 * run swings like a chain. Port of _LiftedDragFeedbackState
 * (lib/ui/widgets/card_pile_widget.dart:1396) and LiveDrag (live_drag.dart).
 *
 * Reduce Motion: a plain lift, no trail and no lean.
 */
import { LM, Curves } from './motion.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class Hand {
  /**
   * @param {{x:number,y:number}[]} from where each held card lies now
   * @param {{fan:number, tablet:boolean, calm:boolean}} o fan = the step between held cards
   */
  constructor(from, o) {
    this.n = from.length;
    this.fan = o.fan;
    this.calm = !!o.calm;
    this.liftTo = o.tablet ? LM.liftTablet : LM.lift;
    // the cards start where they lie and spring to the finger (the app's
    // feedback jumps there by the touch slop; a spring from the pile is smoother)
    this.pos = from.map((p) => ({ x: p.x, y: p.y }));
    this.vel = from.map(() => ({ x: 0, y: 0 }));
    this.g = { x: from[0].x, y: from[0].y };   // the Draggable's top-left: finger − grab
    this.anchor = null;                       // g on the previous frame
    this.age = 0;
    this.vx = 0;                              // px per ms, smoothed
    this.lean = 0;                            // radians
  }

  /** The finger moved: the held card's top-left should now be at (x, y). */
  to(x, y) { this.g = { x, y }; }

  /** Lift scale (an easeOutBack spring up over LM.liftIn). */
  get scale() {
    if (this.calm) return 1 + (this.liftTo - 1) * 0.5;
    const u = clamp(this.age / LM.liftIn, 0, 1);
    return 1 + (this.liftTo - 1) * Curves.easeOutBack(u);
  }

  /** Shadow of card i (the head casts the big one). */
  static liftOf(i) { return i === 0 ? 0.75 : 0.3; }

  /** Lean of card i: a held run swings, cards further down lean less. */
  leanOf(i) { return this.calm ? 0 : this.lean * clamp(1 - i * 0.12, 0, 1); }

  /**
   * Advance by dt ms. Returns false when nothing moved (finger still, springs
   * and lean at rest, lift done), so the caller can skip the redraw.
   */
  tick(dt) {
    dt = clamp(dt, 0, 48);
    this.age += dt;
    const g = this.g;
    const a = this.anchor;
    if (a && !this.calm && dt > 0) {
      this.vx += ((g.x - a.x) / dt - this.vx) * 0.35;
      // springs, in small steps so a long frame can't blow them up
      let left = dt;
      while (left > 0) {
        const h = Math.min(left, 8);
        left -= h;
        for (let i = 0; i < this.n; i++) {
          const tx = g.x, ty = g.y + i * this.fan;
          // each card lags a little more, up to the fourth: a long run stays a run
          const k = LM.followK / (1 + 0.5 * Math.min(i, 3));
          const p = this.pos[i], v = this.vel[i];
          v.x += ((tx - p.x) * k - v.x * LM.followD) * h;
          v.y += ((ty - p.y) * k - v.y * LM.followD) * h;
          p.x += v.x * h;
          p.y += v.y * h;
        }
      }
      const target = clamp(this.vx * LM.leanPerSpeed, -LM.leanMaxDeg, LM.leanMaxDeg) * Math.PI / 180;
      this.lean += (target - this.lean) * (1 - Math.exp(-dt / 70));
    } else if (this.calm) {
      for (let i = 0; i < this.n; i++) { this.pos[i].x = g.x; this.pos[i].y = g.y + i * this.fan; }
    }
    const moved = !a || Math.hypot(g.x - a.x, g.y - a.y) > 0.05;
    this.anchor = { x: g.x, y: g.y };
    const resting = !moved && this.age > LM.liftIn && Math.abs(this.lean) < 0.0005 &&
      this.vel.every((v) => Math.hypot(v.x, v.y) < 0.002) &&
      this.pos.every((p, i) => Math.hypot(p.x - g.x, p.y - (g.y + i * this.fan)) < 0.05);
    return !resting;
  }
}

/**
 * Release velocity in px/s from recent pointer samples (Flutter's
 * VelocityTracker: the last 100 ms, zero if the finger had stopped for 40 ms).
 * @param {{t:number,x:number,y:number}[]} samples oldest first
 */
export function velocityOf(samples, now) {
  const recent = samples.filter((s) => now - s.t <= 100);
  if (recent.length < 2) return { x: 0, y: 0 };
  const last = recent[recent.length - 1];
  if (now - last.t > 40) return { x: 0, y: 0 };
  // least squares slope of x(t) and y(t)
  const n = recent.length;
  let st = 0, sx = 0, sy = 0, stt = 0, stx = 0, sty = 0;
  for (const s of recent) {
    const t = s.t - last.t;
    st += t; sx += s.x; sy += s.y; stt += t * t; stx += t * s.x; sty += t * s.y;
  }
  const den = n * stt - st * st;
  if (Math.abs(den) < 1e-6) return { x: 0, y: 0 };
  return { x: ((n * stx - st * sx) / den) * 1000, y: ((n * sty - st * sy) / den) * 1000 };
}
