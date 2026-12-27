// r3b, the second side of Cloud pass: the plain numbers. The same mountain, driven down: from the bridge above the moonlit clouds over the gap into the snow, behind the waterfall, through the village on the night of the lanterns,
// down the hairpins and out of the valley into flooded rice terraces that hold the first sun.
// All metres in roads/r3b/ and in r3's own files are the old ones (inn 100, bridge 5400), and they fall while the car drives; m() turns them into metres of this race.
import { keyed } from '../../util.js';
import { Course } from '../../course.js';
import { AT as OLD, CUT as CAVE, SHAPE as F, RULES } from '../r3/shape.js';

export const FROM = -2900, TO = 5900, m = (s) => FROM + TO - s;
/** lip: here the crest ends; land: here the road goes on, 6 m higher; fog: the cloud one sinks through; avenue: old cedars close the valley; fields: here the terraces begin. */
export const AT = { ...OLD, start: 5230, gate: 5178, lip: 4165, land: 4000, touch: 3952, galleryEnd: 3920, fog: 1640, avenue: -170, fields: -400, finish: -620, loop: -1790 };
/** The passage behind the water again. From this side its blunt end is met at CUT.to. */
export const CUT = { ...CAVE };
/** The endless straight at the end is the same every STEP metres (and level from one step before AT.loop on). */
export const STEP = 168;

const keep = F.grades.filter(([s]) => s >= 120 && s <= 4002), RAMP = [[4164, -0.165], [4182, -0.150], [4200, -0.075], [4245, -0.07]];
const shape = (hang) => ({
  from: FROM, to: TO, start: 0, finish: 0, bends: F.bends, widths: [[FROM, 6.4], [-400, 6.4], [-250, 8.0], [-60, 8.4], [120, 9.4], ...F.widths.filter(([s]) => s > 200 && s < 8000), [TO, 9.2]], cuts: [CUT],
  grades: [[FROM, 0], [AT.loop + STEP + 40, 0], [AT.loop + STEP + 240, 0.010], [-760, 0.010], [-560, 0.022], [-400, 0.022], [-330, 0], ...keep, [4010, hang], [4160, hang], ...RAMP, ...F.grades.filter(([s]) => s > 4245 && s < TO)],
  jump: { lip: AT.land, land: AT.lip, touch: AT.lip + 40, rise: 0.1, sharp: [3950, 4210] },
});
/** The mountain is carved: beyond the ramp the road must be as high as it was, so the slope of the air under the flight makes up for the ramp. And the old start line has to lie where it lay. */
const old = new Course({ ...F, ...RULES }), free = new Course(shape(-0.05)), hang = -0.05 + ((old.y(4260) - old.y(4006)) - (free.y(4260) - free.y(4006))) / 154, th0 = old.th(0) - free.th(0), near = new Course({ ...shape(hang), th0 }), was = old.row(0, {}), is = near.row(0, {});
export const forward = { ...shape(hang), x0: was.x - is.x, y0: was.y - is.y, z0: was.z - is.z, th0 };

/** What a middling car holds, m/s: like r3's, but the braking lies on the other side of every bend. */
export const PACE = [[FROM, 78], [-420, 78], [300, 68], [470, 63], [690, 60], [790, 46], [800, 42], [930, 41], [985, 52], [1045, 50], [1090, 41], [1210, 41], [1260, 50], [1315, 50], [1370, 42], [1510, 42], [1580, 50], [1680, 57], [1850, 57], [2330, 57], [2450, 57], [2530, 52], [2620, 52], [2700, 55], [3000, 57], [3150, 55], [3200, 46], [3330, 45], [3385, 51], [3440, 50], [3460, 47], [3580, 47], [3650, 58], [3720, 70], [3950, 75], [4330, 78], [TO, 78]];
// how loose the snow is (0 asphalt, 1 standing water), and how quick the rivals are against the pace: hairpins cost them more than the player
const LOOSE = [[2890, 0], [3030, 0.44], [3688, 0.44], [3720, 0.10], [3918, 0.10], [3990, 0.18], [4001, 0]], FIELD = [[FROM, 1.047], [300, 1.047], [780, 1.118], [1560, 1.118], [1700, 1.047], [3150, 1.045], [3190, 1.11], [3620, 1.11], [3750, 1.03], [TO, 1.015]];
/** Runs in every step of race.js before the cars move. */
export function live(race, h) {
  const S = race.me, s = m(S.s), loose = S.air ? 0 : keyed(LOOSE, s); if (loose > S.aqua) S.aqua = loose; if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;
  for (const r of race.rivals) if (r.err < 0.5) { const q = m(r.s); r.err = keyed(PACE, q) * (1 - keyed(FIELD, q) * (r.i < 2 ? 0.98 : 1)); }
}
/** Drifts of snow and, by the fall, standing water [old metre, old side, length, width]: on the inner side of the way down. */
export const POOLS = [[3470, 3.6, 24, 6.5], [3360, -4.4, 24, 6.5], [3226, -4.2, 26, 6.5], [3090, 4.4, 22, 6], [2650, 3.6, 26, 6]];
