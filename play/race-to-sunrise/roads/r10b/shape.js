// r10b, the second side of Midnight fair: "Winter fair", as plain numbers. The same fair in snow, driven the other way: from the pier over the frozen sea, up what r10 drives down, through mirrors and ghost train, up the frozen slide to the hub of the big wheel,
// and from there over a ski jump, 300 metres through the air above the whole lit fair, into the main street.
// All metres in roads/r10b/ and in r10's own files are the old ones (moon gate 92, pier 4150), and they fall while the car drives; m() turns them into metres of this race.
import { keyed, sstep } from '../../util.js';
import { AT as OLD, CUT as HEART, SHAPE as F } from '../r10/shape.js';

export const FROM = -3300, TO = 5900, T = FROM + TO, m = (s) => T - s;
/** The endless stretch at the end is the same every STEP metres. */
export const STEP = 168;
/** ice: here the road runs over the frozen sea, beside the duck. lip: end of the ski jump, land: here the hill for landing begins, touch: here the wheels are down again. shore: end of the street, water: from here on ice again. tree: the giant tree of lights over the finish. */
export const AT = { ...OLD, start: 5130, gate: 5078, ice: 4066, iceEnd: 3974, lip: 838, land: 572, touch: 538, shore: -70, water: -110, finish: -590, loop: -1940 };
/** How much larger the tree over the finish is than its model (60 m). */
export const TREE = 1.45;
/** The tunnel of love again: from this side one drives in at CUT.to. */
export const CUT = { ...HEART, open: 125, bonus: 0.9 };

const g = (a, b) => F.grades.filter(([s]) => s >= a && s <= b);
export const forward = {
  from: FROM, to: TO, y0: 2.6, start: 0, finish: 0, cuts: [CUT], shore: AT.shore,
  // the ramp from the wheel is straight here, one flies over it. A bend out of the ghost train carries a car to the side of the heart
  bends: [...F.bends.filter(([a]) => a > 0 && a !== 600), [1566, 1644, 1 / 205]].sort((a, b) => a[0] - b[0]), banking: [[2990, 1], [3180, 2.1], [3760, 2.1], [3800, 1]],
  // street, the hill for landing, the ski jump with its lip, hub, slide ... and over the basin the road goes down to the ice
  grades: [[FROM, 0], [120, 0], [190, 0.012], [300, -0.004], [440, 0.010], [462, 0.02], [518, 0.330], [574, 0.340], [592, 0.118], [820, 0.118], [830, -0.10], [842, -0.10], [866, 0.0], [880, 0.02], ...g(955, 3868), [3890, -0.062], [3950, -0.062], [3980, 0], [4062, 0], [4092, 0.043], [4160, 0.043], [4196, 0], [TO, 0]],
  widths: [[FROM, 8.0], [-150, 8.0], [-60, 8.2], [400, 8.2], [500, 10.2], [600, 10.2], [838, 8.4], [900, 8.8], ...F.widths.filter(([s]) => s >= 980 && s <= 1350), [1396, 7.2], [1562, 7.2], [1626, 9.0], ...F.widths.filter(([s]) => s >= 1660 && s <= 3760), [3900, 9.0], [TO, 9.2]],
  jump: { lip: AT.land, land: AT.lip, touch: AT.lip + 40, rise: 0.1, sharp: [566, 870] },
};
/** What a middling car holds, m/s: the braking lies on the other side of every bend. */
export const PACE = [[FROM, 78], [-600, 80], [60, 74], [170, 58], [300, 57], [360, 58], [500, 62], [560, 76], [860, 76], [1000, 68], [1130, 60], [1250, 57], [1330, 60], [1440, 66], [1560, 62], [1640, 62], [1720, 64], [1840, 61], [2030, 61], [2170, 68], [2470, 70], [2540, 66], [2620, 70], [2836, 70], [2900, 62], [3010, 74], [3110, 70], [3190, 62], [3400, 57], [3560, 64], [3600, 58], [3740, 58], [3860, 70], [4200, 70], [4420, 66], [4580, 70], [4900, 74], [TO, 62]];
// how slippery it is (0 asphalt, 1 standing water): packed snow in the street, ice on the sea and on the slide. And how quick the rivals are against the pace
const LOOSE = [[-620, 0.06], [-120, 0.06], [-60, 0.03], [480, 0.03], [540, 0], [980, 0], [1030, 0.20], [1240, 0.20], [1300, 0.32], [1340, 0], [3860, 0], [3970, 0.16], [4070, 0.16], [4110, 0.02], [TO, 0.02]], FIELD = [[FROM, 1.01], [900, 1.012], [1300, 1.03], [1400, 1.012], [2800, 1.03], [3000, 1.03], [3200, 1.012], [TO, 1.01]];
/** Runs in every step of race.js before the cars move. */
export function live(race, h) {
  const S = race.me, s = m(S.s), loose = S.air ? 0 : keyed(LOOSE, s) * (1 - (race.car.drive.loose || 0)); if (loose > S.aqua) S.aqua = loose; if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;
  for (const r of race.rivals) if (r.err < 0.5) { const q = m(r.s); r.err = keyed(PACE, q) * (1 - keyed(FIELD, q) * (r.i < 2 ? 0.98 : 1)); }
}
/** The three mirrors, met the other way round: before the first one time runs slower for a moment. */
export const slow = (race) => { const s = m(race.me.s), a = 2411; return race.phase !== 'race' || race.me.v < 34 || s > a + 34 || s < a - 7 ? 1 : 1 - 0.62 * sstep(a + 34, a + 26, s) * (1 - sstep(a - 1, a - 7, s)); };
export const POOLS = [[4440, 3.8, 26, 6], [4720, -3.6, 26, 6], [330, -3.6, 24, 6]];
/** Where the camera looks (new metres): up to the wheel above the slide, up to the tree at the end. And where it rises and looks down: at the top of the coaster and at the ski jump. */
export const look = (q) => { const s = m(q), a = sstep(1290, 1200, s) * (1 - sstep(1010, 960, s)), c = sstep(-60, -180, s) * (1 - sstep(-480, -560, s)); return a + c > 0.001 ? [1.2 * a + 0.9 * c, 0, 5 * a + 4 * c] : null; };
export const over = (q) => { const s = m(q); return 0.6 * sstep(2838, 2806, s) * (1 - sstep(2770, 2700, s)); };
