// r8b, the second side of Rain forest: the plain numbers. The same forest, driven out of it: from the treetops under the moon down round the giant, over the gorge of the glow-worms, through the storm in the hall,
// the hollow trunk, the ford, the hollow of the fireflies and the first grey bends to the village, and out on the great river into the sun.
// All metres in roads/r8b/ and in r8's own files are the old ones (village 0, treetops 5000), and they fall while the car drives; m() turns them into metres of this race.
import { keyed } from '../../util.js';
import { AT as OLD, CUT as LOG, SHAPE as F } from '../r8/shape.js';

export const FROM = -3200, TO = 5900, m = (s) => FROM + TO - s;
/** The endless stretch at the end is the same every STEP metres. */
export const STEP = 168;
/** lip: here the bridge breaks off; land: here it goes on, on the other side of the gorge; fall: here a giant comes down over the road; shore: here the forest ends; water: from here on the road runs over the river. */
export const AT = { ...OLD, start: 5300, gate: 5248, lip: OLD.land, land: OLD.lip, touch: 3184, fall: 2672, shore: -52, water: -96, finish: -640, loop: -1880 };
/** The hollow trunk again: from this side one drives into its broken end, at CUT.to. */
export const CUT = { ...LOG, open: 100, bonus: 1 };

/** Beside the hollow trunk the bends lie elsewhere than on the way in, so that it is fair from this side: the road bends right on the way to it (that carries a car to the left, where the trunk lies), is straight at its mouth, and bends away beside it; behind it the wall has closed before the next bend. */
const BENDS = [[1964, 2084, 1 / 163], [2150, 2262, -1 / 230], [2330, 2420, -1 / 330], [2470, 2660, 1 / 226]];
const g = (a, b) => F.grades.filter(([s]) => s >= a && s <= b);
export const forward = {
  from: FROM, to: TO, y0: 0, start: 0, finish: 0, shore: AT.shore, cuts: [CUT], bends: [...F.bends.filter(([a]) => ![1970, 2180, 2430].includes(a)), ...BENDS].sort((a, b) => a[0] - b[0]),
  // the ramp has moved to the other side of the gorge; the village lies as high as it lay, so everything else does too
  grades: [[FROM, 0], ...g(300, 3070), [3170, 0.030], [3226, 0.034], [3240, 0.012], [3362, 0.012], [3370, -0.165], [3394, -0.150], [3420, -0.050], [3470, 0], ...g(3610, 5800), [TO, 0]],
  widths: [[FROM, 6.2], [-150, 6.2], [-60, 8.6], [20, 9.6], ...F.widths.filter(([s]) => s >= 250 && s < 2100), [2140, 7.0], [2300, 7.0], [2410, 8.8], ...F.widths.filter(([s]) => s >= 2480 && s < 8000), [TO, 8.8]],
  jump: { lip: AT.land, land: AT.lip, touch: AT.lip + 40, rise: 0.1, sharp: [3216, 3420] },
};

/** What a middling car holds, m/s: like r8's, but the braking lies on the other side of every bend. */
export const PACE = [[FROM, 78], [-300, 78], [60, 72], [330, 64], [540, 56], [1000, 53], [1250, 56], [1330, 62], [1790, 65], [1880, 58], [1960, 57], [2110, 55], [2320, 57], [2430, 62], [2700, 61], [2900, 60], [3080, 66], [3230, 76], [3440, 77], [3560, 68], [3640, 52], [3660, 46], [4030, 45], [4090, 58], [4220, 74], [4700, 77], [TO, 78]];
// how slippery it is (0 asphalt, 1 standing water), and how quick the rivals are against the pace
const LOOSE = [[AT.ford - 9, 0], [AT.ford + 6, 0.88], [AT.fordEnd - 6, 0.88], [AT.fordEnd + 9, 0], [3600, 0], [3680, 0.16], [4030, 0.16], [4090, 0]], FIELD = [[FROM, 1.02], [600, 1.025], [1300, 1.016], [3560, 1.02], [3640, 1.075], [4050, 1.075], [4200, 1.01], [TO, 1.01]];
/** Runs in every step of race.js before the cars move. */
export function live(race, h) {
  const S = race.me, s = m(S.s), loose = S.air ? 0 : keyed(LOOSE, s) * (1 - (race.car.drive.loose || 0)); if (loose > S.aqua) S.aqua = loose; if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;
  if (s < AT.fordEnd + 4 && s + S.v * h >= AT.fordEnd + 4 && race.phase === 'race' && S.v > 24) race.on('splash', Math.min(1, Math.max(0.3, S.v / 80)));                      // the ford is no puddle one could drive round, so it is not in POOLS
  for (const r of race.rivals) if (r.err < 0.5) { const q = m(r.s); r.err = keyed(PACE, q) * (1 - keyed(FIELD, q) * (r.i < 2 ? 0.98 : 1)); }
}
/** Time stretches while the giant falls. (Over the gorge race.js does it.) */
export const slow = (race) => { const d = m(race.me.s) - AT.fall; return race.me.v < 34 || d < -26 || d > 104 ? 1 : 1 - 0.52 * Math.min(1, (104 - d) / 26) * Math.min(1, (d + 26) / 26); };
/** Puddles, the ford, wet leaves on the planks [old metre, old side, length, width]. */
export const POOLS = [[3930, 4.6, 24, 6], [3790, -3.6, 26, 5.5], [2826, 3.4, 24, 6], [1150, 3.4, 24, 6], [930, -3.4, 26, 6], [716, 3.4, 26, 6]];
