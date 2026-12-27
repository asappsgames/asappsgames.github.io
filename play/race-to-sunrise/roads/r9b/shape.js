// r9b, the second side of Launch site: "Homecoming", as plain numbers. The same coast, driven back into the town, while everything that went up comes home: the booster lands on its ship as we fly over it, the capsule falls as a ball of fire over the salt,
// and one of its parachutes sinks onto the road before the finish.
// All metres in roads/r9b/ and in r9's own files are the old ones (town 0, pad 5080), and they fall while the car drives; m() turns them into metres of this race.
import { keyed, sstep } from '../../util.js';
import { AT as OLD, CUT as STAGE, SHAPE as F } from '../r9/shape.js';

export const FROM = -3300, TO = 6250, T = FROM + TO, m = (s) => T - s;
/** The endless stretch at the end is the same every STEP metres. */
export const STEP = 168;
/** lip and land have changed places: one leaps from the side of the crawler to the hall. shore: here the town ends, water: from here on the road runs over the sea; silk: the parachute lies over the road between these two. */
export const AT = { ...OLD, start: 5320, gate: 5268, lip: OLD.land, land: OLD.lip, touch: 2174, shore: -46, water: -84, silk: -196, silkEnd: -276, finish: -430, loop: -1780 };
/** The empty stage again: from this side one drives in at CUT.to. */
export const CUT = { ...STAGE, open: 125, bonus: 0.9 };

// The road bends on the way to the stage so that it carries a car to its side (old left), is straight at its mouth and narrower there
const g = (a, b) => F.grades.filter(([s]) => s >= a && s <= b);
export const forward = {
  from: FROM, to: TO, y0: 1.6, start: 0, finish: 0, cuts: [CUT], shore: AT.shore, bends: [...F.bends.filter(([a]) => a > 0), [2824, 2936, 1 / 240]].sort((a, b) => a[0] - b[0]),
  // the ramp has moved to the other side of the basin; before and behind it the road lies as high as it lay
  grades: [[FROM, 0], [2096, 0], [2136, 0.045], [2196, 0.060], [2226, 0.040], [2236, 0.030], [2368, 0.030], [2378, -0.15], [2400, -0.15], [2424, -0.09], [2452, 0], [2482, 0.031], [2540, 0.031], [2572, 0], ...g(3000, 8000).filter(([s]) => s < TO), [TO, 0]],
  widths: [[FROM, 7.2], [-150, 7.2], [-60, 8.8], [0, 9.4], ...F.widths.filter(([s]) => s >= 520 && s <= 2120), [2176, 10.2], [2222, 10.2], [2376, 8.6], [2440, 9.0], [2540, 8.6], [2600, 7.2], [2790, 7.2], [2866, 8.8], ...F.widths.filter(([s]) => s >= 2900 && s < TO), [TO, 9.4]],
  jump: { lip: AT.land, land: AT.lip, touch: AT.lip + 40, rise: 0.1, sharp: [2222, 2430] },
};
/** What a middling car holds, m/s: like r9's, but the braking lies on the other side of every bend. */
export const PACE = [[FROM, 78], [-430, 80], [100, 74], [170, 60], [330, 56], [440, 57], [540, 68], [640, 66], [800, 60], [900, 57], [1300, 57], [1400, 63], [1560, 68], [1800, 74], [2100, 77], [2230, 78], [2380, 77], [2450, 68], [2560, 61], [2640, 62], [2800, 68], [2860, 66], [2960, 70], [3170, 66], [3220, 57], [3360, 59], [3440, 69], [3640, 66], [3720, 55], [3880, 53], [4120, 52], [4240, 58], [4400, 66], [4800, 74], [5300, 61], [TO, 61]];
// how slippery it is: a film of water lies on the salt here and there (0 asphalt, 1 standing water); spray lies on the causeway. And how quick the rivals are against the pace
const LOOSE = [[-460, 0], [-420, 0.05], [-120, 0.05], [-90, 0], [860, 0], [900, 0.10], [1330, 0.10], [1380, 0]], FIELD = [[FROM, 1.01], [600, 1.012], [1400, 1.016], [3160, 1.016], [4500, 1.012], [TO, 1.01]];
/** Runs in every step of race.js before the cars move. */
export function live(race, h) {
  const S = race.me, s = m(S.s), loose = S.air ? 0 : keyed(LOOSE, s) * (1 - (race.car.drive.loose || 0)); if (loose > S.aqua) S.aqua = loose; if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;
  for (const r of race.rivals) if (r.err < 0.5) { const q = m(r.s); r.err = keyed(PACE, q) * (1 - keyed(FIELD, q) * (r.i < 2 ? 0.98 : 1)); }
}
/** Time runs a little slower inside the silk (race.js itself does it over the basin). Not with fewer movements. */
export const slow = (race) => { const s = m(race.me.s); return race.phase !== 'race' || race.me.v < 34 ? 1 : 1 - 0.45 * sstep(AT.silk + 26, AT.silk + 4, s) * (1 - sstep(AT.silkEnd + 24, AT.silkEnd - 8, s)); };
/** Puddles [old metre, old side, length, width]. */
export const POOLS = [[4500, 3.4, 24, 6], [3890, 3.6, 24, 6], [3490, 3.4, 26, 6], [1352, -3.8, 26, 6], [1096, 3.8, 24, 6], [668, -3.6, 26, 6], [70, 3.4, 24, 6]];
/** Where the camera looks (road.look in camera.js, new metres): up to the booster before the leap, up to the capsule at the end. */
export const look = (q) => { const s = m(q), a = sstep(2660, 2560, s) * (1 - sstep(2420, 2384, s)), b = sstep(1700, 1560, s) * (1 - sstep(700, 560, s)), c = sstep(60, -20, s) * (1 - sstep(-130, -180, s)); return a + b + c > 0.001 ? [1.5 * a + 0.9 * b + 0.9 * c, 0, 5 * a + 4 * b + 4 * c] : null; };
