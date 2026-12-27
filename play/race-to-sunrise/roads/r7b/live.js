// The rules of r7b: those of the old town (r7/live.js) with its own stairs, and the way over the roofs, which is open to all and pays with speed.
import { town, NOW, STEP } from '../r7/live.js';
import { AT, CUT } from './shape.js';
import { clamp } from '../../util.js';

const LEAD_IN = 62;                                                // metres before the fork where the help begins
export const RULE = { boost: 4.6, fill: 0.26, feed: 0.022, field: [1.022, 1.018, 1.045, 1.063, 1.073], kerb: 13, gust: [2.4, 8] };
const stones = town({ stairs: [AT.stairs + 6, AT.top - 8], rough: (s) => (s < AT.quay3Turn ? 0.35 : s > AT.arch + 20 ? 0.12 : 0.8), RULE });
export { NOW, STEP };
export function live(race, h) {
  if (race.phase === 'grid') race.wasIn = race.gust = race.fork = 0; const S = race.me; stones(race, h); if (race.phase !== 'race') return;
  // the fork forgives, as on r2b: whoever would run into the end of the low wall is drawn gently to the side he steers to, onto the roofs or past them. a: metres outside the edge of the street
  if (!S.air && S.s > CUT.from - LEAD_IN && S.s < CUT.from + 1) {
    const sd = CUT.side, hw = race.course.hw(CUT.from), a = S.lat * sd - hw, left = Math.max(CUT.from - S.s, 2) / Math.max(S.v, 20), then = a + S.latV * sd * left * 0.8, lo = -1.4, hi = CUT.gap + 1.45, st = S.steer * sd; if (then > lo && then < hi) { if (!race.fork) race.fork = st > 0.12 || (st > -0.12 && then > (lo + hi) / 2) ? 1 : -1; const goal = race.fork > 0 ? hi + 0.3 : lo - 0.3; S.latV += clamp(((goal - a) / left) * sd - S.latV, -26, 26) * Math.min(1, 9 * h); }
  } else race.fork = 0;
  // clean over the roofs: a push (the tank is often full there)
  if (race.wasIn && !S.cut && S.s > CUT.to - 1 && !S.cutHit) { race.gust = RULE.gust[0]; race.on('kick', 0.3, 0); } race.wasIn = S.cut; if (race.gust > 0) { race.gust -= h; S.boost = Math.max(S.boost, RULE.gust[1]); }
  // from roof to roof: a plank, a small drop
  if (S.cut && !S.air) { const j = ((S.s - CUT.from) % 21) < 1.2 ? 1 : 0; S.hvV += j * 9 * h; S.pitchV += j * 0.8 * h; }
}
