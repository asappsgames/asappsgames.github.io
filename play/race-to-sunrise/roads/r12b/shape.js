// The shape of r12b, "Last harvest", as plain numbers: Harvest road driven home in an autumn storm. From the valley of the balloons over the crest, through the flood, through barn, wheat, flock and village, through a giant mill and up the terraces into the light.
// All metres in roads/r12b/ and in r12's own files are the old ones (vines 40, valley 4930), and they fall while the car drives; m() turns them into metres of this race.
import { clamp, keyed, sstep } from '../../util.js';
import { AT as OLD, CUT as BARRELS, MILL, SHAPE as F } from '../r12/shape.js';

export const FROM = -3700, TO = 6300, T = FROM + TO, m = (s) => T - s;
/** The endless stretch at the end is the same every STEP metres. */
export const STEP = 168;
/** lip: end of the ramp out of the flood, land: here the road begins again, touch: here the wheels are down. gate: start. hall: the giant mill, from its door (hallIn) to its way out (hallOut). herd: the gate of sheep. dark: here, between the closed gates of the giant mill, the night sky is taken for the morning one. */
export const AT = { ...OLD, start: 5560, gate: 5508, lip: 4078, land: 3950, touch: 3925, hallIn: 1186, hall: 1171, hallOut: 1156, herd: 2560, dark: 1178, crown: 1954, finish: -420, loop: -1770 };
/** The great barrels again: from this side one drives in at CUT.to. */
export const CUT = { ...BARRELS, open: 125, bonus: 0.9 };
/** The two mills whose sails sweep over the road here: [old metre, side in the direction of driving]. They turn like mad. */
export const MILLS = [[1310, -1], [1030, -1]], SPIN = 0.21;
/** Angle of the sails of mill i at a time of the race, as the driver sees them. */
export const sailAt = (i, t) => (t * SPIN + i * 0.13) * Math.PI * 2 * (i % 2 ? -1 : 1);
/** Gusts: [old metre where it meets the car, the side it comes from (-1 left, 1 right, in the direction of driving), strength]. One sees them coming: a pale wave through wheat, grass and leaves. */
export const GUSTS = [[5290, 1, 1], [5010, -1, 0.9], [4620, 1, 0.9], [3440, -1, 1], [3225, 1, 1.15], [3010, -1, 1.15], [2850, 1, 1], [1420, -1, 1], [1095, 1, 1.1], [870, -1, 0.9], [120, 1, 0.8]];
/** Barrels that roll down the lane: [old metre where they meet the car, metres to the right in the direction of driving]. */
export const ROLL = [[2168, 4.6], [2092, -4.4], [2010, 3.2], [1886, -3.4], [1822, 4.8], [1752, -4.8], [1704, 0.4]];

const g = (a, b) => F.grades.filter(([s]) => s >= a && s <= b);
export const forward = {
  from: FROM, to: TO, y0: 104.5, start: 0, finish: 0, cuts: [CUT], storm: { pads: MILLS.map(([s, side]) => [s - 5, -side]), hall: AT.hall },
  bends: F.bends.filter(([a]) => a > 0 && a < 5000),
  // the terraces go up here where r12 goes up, too: the hill is another one. Behind the ford a ramp, over the wheel the road goes down to the barn
  grades: [[FROM, 0], [-330, 0], [-240, -0.030], [-90, -0.062], [300, -0.074], [560, -0.060], [800, -0.030], [890, 0], ...g(1010, 3700), [3738, 0], [3800, -0.030], [3870, -0.040], [3920, -0.030], [3950, -0.010], [3954, 0.036], [4072, 0.036], [4077, -0.135], [4108, -0.135], [4128, -0.080], [4156, 0], ...g(4240, 5190), [TO, 0]],
  widths: [[FROM, 9.6], [-60, 9.6], [60, 8.6], ...F.widths.filter(([s]) => s >= 560 && s <= 1000), [1118, 9.0], [1148, 8.3], [1194, 8.3], [1226, 9.1], ...F.widths.filter(([s]) => s >= 1400 && s <= 3800), [3930, 11.0], [3956, 11.0], [4076, 9.0], [4130, 10.5], ...F.widths.filter(([s]) => s >= 4240 && s <= 5000), [TO, 9.6]],
  jump: { lip: AT.land, land: AT.lip, touch: AT.lip + 40, rise: 0.1, sharp: [3942, 4090] },
};
/** What a middling car holds, m/s: the braking lies on the other side of every bend. */
export const PACE = [[FROM, 80], [-430, 83], [120, 80], [200, 70], [330, 67], [440, 73], [640, 75], [820, 72], [870, 67], [990, 66], [1080, 77], [1340, 77], [1390, 69], [1540, 68], [1640, 76], [1800, 75], [1900, 66], [2080, 65], [2170, 75], [2320, 77], [2660, 78], [2740, 69], [2880, 68], [2990, 78], [3300, 78], [3340, 69], [3480, 69], [3600, 78], [3780, 78], [3930, 76], [4080, 76], [4240, 74], [4310, 68], [4460, 67], [4540, 68], [4720, 69], [4820, 79], [5000, 82], [TO, 78]];
// how slippery it is (0 asphalt, 1 standing water): the flood of the ford, wet leaves under the poplars. And how quick the rivals are against the pace
const LOOSE = [[-420, 0.05], [100, 0.05], [160, 0], [4122, 0], [4140, 0.34], [4232, 0.34], [4252, 0], [TO, 0]], FIELD = [[FROM, 1.004], [TO, 1.004]];
/** What the race tells the picture (r12b.js, alive): the clock the sails keep to, what has just happened, how high the car's roof is. gust: how hard the wind pushes now, -1 to 1 (to the right is +). */
export const told = { time: null, mill: null, cask: null, gust: 0, roof: 1.12, row: {}, hit: {} };
/** How hard a gust pushes d metres after it has met the car: in within a car's length, gone after eighty metres. */
export const blow = (d) => sstep(-8, 8, d) * (1 - sstep(34, 84, d));
/** Runs in every step of race.js before the cars move. */
export function live(race, h) {
  const S = race.me, s = m(S.s), racing = race.phase === 'race', fit = race.car.fit; told.lat = S.lat; told.time = race.phase === 'grid' ? -Math.max(0, race.wait) : race.time; if (race.time === 0) told.hit = {}; told.roof = fit?.roof?.[0] ?? Math.max(1.15, (fit?.tip?.[1] ?? 1) + 0.12);
  const loose = S.air ? 0 : keyed(LOOSE, s) * (1 - (race.car.drive.loose || 0)); if (loose > S.aqua) S.aqua = loose; if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;
  // the wind. A newcomer in his first races feels less of it
  told.gust = 0; if (racing && !S.air) for (const [at, side, k] of GUSTS) { const d = at - s; if (d < -8 || d > 84) continue; const p = blow(d) * k * -side; told.gust = p; S.latV += p * (race.rookie ? 5 : 9.5) * h; } if (racing) for (const r of race.rivals) for (const [at, side, k] of GUSTS) { const d = at - m(r.s); if (d > -8 && d < 84) r.latV += blow(d) * k * -side * 5 * h; }
  if (racing && s > AT.ford && m(S.s + S.v * h) <= AT.fordEnd && s > AT.fordEnd && S.v > 24) race.on('splash', 1);
  // the mills: through between two sails, and their wind pushes the car (nitro); brushed by the cloth, it holds the car back a little
  if (racing) MILLS.forEach(([at, side], i) => { if (s > at && s - S.v * h <= at) { const gap = sweep(i, race.time, S.lat); told.mill = { gap, side }; if (gap <= 0) S.v *= 0.90; else if (gap < 9) S.nitro = Math.min(1, S.nitro + 0.16); } });
  if (racing) ROLL.forEach(([at, lat], i) => { if (told.hit[i] || !(s > at && s - S.v * h <= at)) return; const d = Math.abs(S.lat - lat); told.hit[i] = true; if (d < 2.3) { S.v *= 0.90; S.latV += Math.sign(S.lat - lat || 1) * 3.2; told.cask = { i, hit: true }; } else if (d < 3.8) { S.nitro = Math.min(1, S.nitro + 0.05); told.cask = { i, hit: false }; } });
  for (const r of race.rivals) if (r.err < 0.5) { const q = m(r.s); r.err = keyed(PACE, q) * (1 - keyed(FIELD, q)); }
}
/** What the sails do to a car that passes: metres between its roof and the nearest cloth; below 0 it is brushed. Everything as the driver sees it. */
export function sweep(i, time, lat) {
  const a = sailAt(i, time), x = lat - MILLS[i][1] * MILL.lat, y = 0.9 - MILL.up, r = Math.hypot(x, y), b = Math.atan2(y, x); if (r > MILL.r) return 9;
  let d = 9; for (let k = 0; k < 4; k++) { let e = b - a - k * Math.PI / 2; e = Math.atan2(Math.sin(e), Math.cos(e)); d = Math.min(d, Math.abs(e * r - MILL.wide / 2) - MILL.wide / 2 - 0.9); } return d;
}
/** Time runs slower for a moment under the arch of sheep, and in the giant mill between its wheels (race.js; not with fewer movements). */
export const slow = (race) => { const s = m(race.me.s); if (race.phase !== 'race' || race.me.v < 30) return 1; const z = (a, b, k) => 1 - k * sstep(a + 22, a, s) * (1 - sstep(b, b - 22, s)); return Math.min(z(AT.herd + 40, AT.herd + 4, 0.48), z(AT.hallIn + 6, AT.hallOut + 4, 0.42)); };
const bump = (s, a, b, c, d) => sstep(a, b, s) * (1 - sstep(c, d, s));
/** Where the camera looks (new metres): up at the balloons on their ropes, up at the arch of sheep, at the mills, up into the giant mill, and up at the end into leaves, crown and light. */
export const look = (q) => { const s = m(q), a = bump(-s, -5600, -5540, -5060, -4960), b = bump(-s, -2660, -2620, -2572, -2550), c = Math.max(bump(-s, -1440, -1400, -1330, -1300), bump(-s, -1130, -1100, -1050, -1020)), d = bump(-s, -1290, -1230, -1165, -1140), e = bump(-s, -20, 60, 360, 420), k = a + b + c + d + e; return k > 0.001 ? [1.0 * a + 1.9 * b + 1.7 * c + 2.8 * d + 1.5 * e, 0, 5 * a + 6 * b + 6 * c + 8 * d + 6 * e] : null; };
/** 0..1: the camera rises where the road falls away: on the crest above the meadow, and on the ramp out of the flood. */
export const over = (q) => { const s = m(q); return 0.45 * bump(-s, -4830, -4790, -4720, -4640); };
export const POOLS = [[5180, 3.6, 24, 6], [4400, -3.8, 26, 6], [2700, 3.8, 24, 6], [600, -3.8, 22, 6]];
export const inside = (s, a, b) => s > a && s < b, near = (s, a, w) => clamp(1 - Math.abs(s - a) / w, 0, 1);
