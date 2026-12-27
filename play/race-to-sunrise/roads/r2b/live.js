// The rules of r2b, in the fixed steps of the race: whirls of sand (r2/live.js), and the train. Its deck is only there for the player: the others know better and stay on the road.
import { desert, NOW } from '../r2/live.js';
import { AT, CUT, DEVILS } from './shape.js';
import { clamp } from '../../util.js';

const sand = desert(DEVILS), LEAD_IN = 62;                          // metres before the fork where the help begins
export { NOW };
export function live(race, h) {
  sand(race, h); const S = race.me; for (const r of race.rivals) if (r.s > CUT.from - 250 && r.s < CUT.to + 10 && (r.lat < 0 ? -r.lat : 0) > race.course.hw(r.s) - 2.4) { r.want = -race.course.hw(r.s) + 3.2; r.think = Math.max(r.think, 0.3); } else if (r.s > CUT.from - 250 && r.s < CUT.to && r.who.habit === 'leader') { r.want = clamp(r.want, -2, 5); r.think = Math.max(r.think, 0.3); }
  // the fork forgives: whoever would run into the buffer is drawn gently to the side he steers to, onto the train or past it. a: metres outside the edge of the main road
  if (race.phase === 'race' && !S.air && S.s > CUT.from - LEAD_IN && S.s < CUT.from + 1) {
    const hw = race.course.hw(CUT.from), a = -S.lat - hw, left = Math.max(CUT.from - S.s, 2) / Math.max(S.v, 20), then = a - S.latV * left * 0.8, lo = -1.4, hi = CUT.gap + 1.45; if (then > lo && then < hi) { if (!race.fork) race.fork = S.steer < -0.12 || (S.steer < 0.12 && then > (lo + hi) / 2) ? 1 : -1; const goal = race.fork > 0 ? hi + 0.3 : lo - 0.3; S.latV += clamp((a - goal) / left - S.latV, -26, 26) * Math.min(1, 9 * h); }
  } else race.fork = 0;
  // on the wagons: the planks drum, and at every coupling there is a jolt
  if (S.cut && race.phase === 'race') { const w = Math.sin(S.s * 4.1), joint = Math.abs(((S.s * 0.38 + race.time * 9) % 19) - 9.5) > 9.1 ? 1 : 0; S.hvV += (w * 0.9 + joint * 5) * h; S.pitchV += joint * 0.9 * h; }
}
