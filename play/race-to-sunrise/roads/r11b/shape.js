// r11b, the second side of Tiny garden: "After the rain", as plain numbers. The same garden driven the other way: from the breakfast cloth through rain and night, once round before the feet of the cat, who is awake, over the pond, and when the rain has stopped through steaming moss and grass home:
// through the lit door into the kitchen, up a ramp of books onto the window sill, and out through the window into the sun.
// All metres in roads/r11b/ and in r11's own files are the old ones (terrace 40, breakfast 5000), and they fall while the car drives; m() turns them into metres of this race.
import { keyed, sstep, clamp } from '../../util.js';
import { AT as OLD, CUT as HOSE, SHAPE as F } from '../r11/shape.js';

export const FROM = -3200, TO = 5900, T = FROM + TO, m = (s) => T - s;
/** The endless stretch at the end is the same every STEP metres. */
export const STEP = 168;
/** lip: here one leaves the building blocks, land: the ruler begins, touch: here the wheels are down again. door: the lit door of the house, books, booksEnd: the ramp in the kitchen, sill: the board under the window, finish: the window itself. dry: here the last drop falls. */
export const AT = { ...OLD, start: 5120, gate: 5068, lip: 2946, land: 2790, touch: 2752, dry: 2860, door: 24, books: -126, booksEnd: -396, open: -360, sill: -410, finish: -540, loop: -1890, worms: [1390, 1068, 716], race: OLD.snail, bow: 3910 };
/** The garden hose again: from this side one drives in at CUT.to. */
export const CUT = { ...HOSE, open: 120, bonus: 0.75 };
/** Height of the kitchen floor and how far the ramp climbs. */
export const HOME = { floor: 12, rise: 45, wide: 330, long: [-560, 24], high: 330, rows: [[-556, -336, -1], [-264, -34, -1], [-556, -326, 1]] };

const g = (a, b) => F.grades.filter(([s]) => s >= a && s <= b), w = (a, b) => F.widths.filter(([s]) => s >= a && s <= b);
export const forward = {
  from: FROM, to: TO, y0: 56.3, start: 0, finish: 0, cuts: [CUT],
  bends: F.bends.filter(([a]) => a > 0), banking: [[3760, 1], [3800, 1.5], [4030, 1.5], [4070, 1]],
  // sill, books down to the floor, terrace, plank, lawn, mushrooms, tools as they were; the ruler is the slope one lands on; from the roofs of the train the blocks climb to the lip
  grades: [[FROM, 0], [-404, 0], [-384, -0.1667], [-138, -0.1667], [-112, 0], ...g(430, 2700), [2716, 0.03], [2750, 0.135], [2792, 0.150], [2800, 0.052], [2938, 0.052], [2946, -0.12], [2984, -0.12], [3010, -0.02], [3034, 0], ...g(3246, 3356), [TO, 0]],
  widths: [[FROM, 9.4], [-420, 9.4], [-380, 9.0], [-130, 9.0], [-60, 9.4], [440, 9.4], ...w(540, 2700), [2800, 10.0], [2946, 8.6], [3040, 9.0], ...w(3250, 3340), [TO, 9.4]],
  jump: { lip: AT.land, land: AT.lip, touch: AT.lip + 40, rise: 0.1, sharp: [2744, 2986] },
};
/** What a middling car holds, m/s: the braking lies on the other side of every bend. */
export const PACE = [[FROM, 78], [-560, 82], [-300, 79], [-60, 76], [130, 68], [200, 58], [300, 58], [370, 64], [560, 65], [600, 58], [750, 57], [810, 59], [1000, 57], [1090, 63], [1300, 66], [1350, 59], [1480, 58], [1560, 60], [1780, 59], [1880, 59], [2100, 58], [2180, 60], [2280, 63], [2440, 64], [2500, 60], [2620, 61], [2700, 72], [2790, 77], [2946, 77], [3040, 73], [3350, 74], [3740, 72], [3796, 50], [3830, 46], [4030, 47], [4070, 60], [4180, 64], [4250, 57], [4420, 57], [4500, 62], [4660, 61], [4730, 66], [4850, 68], [5000, 75], [5200, 74], [TO, 60]];
/** Puddles like lakes: [old metre, old metres to the right, how long, how wide]. After the rain they lie there still. */
export const LAKES = [[5010, 3.6, 46, 8.5], [4866, -4.0, 40, 8], [4590, 3.4, 38, 8], [4470, -3.8, 34, 7.5], [4196, -3.9, 40, 8], [3700, 3.9, 44, 8], [3546, -3.8, 40, 8], [3292, 3.7, 34, 8], [2662, -3.4, 30, 7], [2216, 3.4, 30, 7.5], [1916, -3.6, 40, 8], [1690, 3.6, 38, 8], [1466, -3.4, 32, 7.5], [1168, 5.6, 30, 7], [902, 3.5, 36, 7.5], [676, -3.6, 34, 7.5], [386, 3.7, 40, 8.5], [226, -3.6, 34, 8]];

/* ------------------------------------------------------------------ two snails that race along the road, one drives between them */
export const RACE = { s: AT.race, long: 4.9, wide: 2.2, lat: [-6.6, 6.6] };
/** Metres the two are ahead of each other: now this one, now that one. s: old metre of the player. */
export const lead = (s, i) => (i ? 1 : -1) * 3.2 * Math.sin((s - RACE.s) / 210) - clamp((RACE.s + 700 - s) / 700, 0, 1.4) * 4;
export const NOW = { race: null, n: 0, bump: 0, was: 0, calm: false };

/** Where her paws come down, both ahead of us and just outside the bend. up: old metre of the car when she lifts it, hit: when it is down, off: when she takes it back. */
export const STRIKE = [{ paw: 'FL', x: 105.9, y: 285, up: 4066, hit: 3993, off: 3964 }, { paw: 'FR', x: 37.4, y: 286, up: 3982, hit: 3937, off: 3916 }];

// how slippery it is (0 asphalt, 1 standing water): wet cloth, wet wool, wet moss as long as it rains. And how quick the rivals are against the pace
const LOOSE = [[FROM, 0], [60, 0], [420, 0.03], [1500, 0.05], [2160, 0.05], [2700, 0.02], [3400, 0.05], [4460, 0.05], [TO, 0.04]], FIELD = [[FROM, 1.012], [900, 1.018], [3400, 1.02], [4400, 1.02], [TO, 1.014]];
/** Runs in every step of race.js before the cars move. */
export function live(race, h) {
  const S = race.me, s = m(S.s), loose = S.air ? 0 : keyed(LOOSE, s) * (1 - (race.car.drive.loose || 0)); NOW.race = race; NOW.n++; if (loose > S.aqua) S.aqua = loose; if (race.phase === 'grid') { NOW.bump = 0; return; } NOW.bump = Math.max(0, NOW.bump - h * 1.2);
  if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;
  if (!NOW.calm) for (const q of STRIKE) if (NOW.was > q.hit - 11 && s <= q.hit - 11 && !S.air) { S.hvV += 1.05; S.pitchV += 0.34; S.rollV -= 0.25; } NOW.was = s;                // the wave in the blanket lifts the car
  for (const r of race.rivals) if (r.err < 0.5) { const q = m(r.s); r.err = keyed(PACE, q) * (1 - keyed(FIELD, q) * (r.i < 2 ? 0.98 : 1)); } if (race.phase !== 'race') return;
  // the snails: two long ellipses. Between them there is room for everybody; whoever touches one slides off
  const lat = -S.lat; for (let i = 0; i < 2; i++) {
    const at = RACE.lat[i], along = s - (RACE.s - lead(s, i)), a = along / (RACE.long + 2.2), b = (lat - at) / (RACE.wide + 0.95), q = a * a + b * b, sd = at > 0 ? -1 : 1;
    if (q < 1) { const side = Math.abs(lat) > Math.abs(at) + 0.6 ? -sd : sd, edge = at + side * (RACE.wide + 0.95) * Math.sqrt(1 - a * a); if (!NOW.bump) { S.v *= race.rookie ? 0.90 : 0.84; S.drift = 0; race.hits++; race.on('wall', side, 6); } NOW.bump = 1; S.lat -= clamp(edge - lat, -26 * h, 26 * h); S.latV = -side * Math.max(5, -S.latV * side); }
    else if (along > 0 && along < 95) { const then = lat - S.latV * 0.45, out = RACE.wide + 1.5 - Math.abs(then - at); if (out > 0) S.latV += (Math.abs(then) > Math.abs(at) + 1.4 ? 1 : -1) * Math.sign(-at) * -1 * Math.min(30, 8 + out * 9) * h * -1; }
  }
  for (const r of race.rivals) { const q = m(r.s) - RACE.s; if (q > -8 && q < 150 && Math.abs(r.want) > 2.6) { r.want = Math.sign(r.want) * (r.i % 2 ? 2.4 : 0.8); r.think = Math.max(r.think, 0.3); } }
}

/** Time runs slower where she reaches over the road, and while she leaps (race.js; not with fewer movements). */
export const slow = (race) => { const s = m(race.me.s); if (race.phase !== 'race' || race.me.v < 34) return 1; const a = Math.max(...STRIKE.map((q) => sstep(q.hit + 12, q.hit + 2, s) * (1 - sstep(q.hit - 12, q.hit - 26, s)))), b = sstep(3784, 3772, s) * (1 - sstep(3744, 3730, s)); return 1 - 0.34 * a - 0.52 * b; };
/** Where the camera looks (metres of this race): at the cat while we come towards her and round before her feet, after her when she leaps; up in the kitchen, up at the window. */
export const look = (q) => { const s = m(q), far = sstep(4330, 4240, s) * (1 - sstep(4060, 4020, s)), near = sstep(4060, 4020, s) * (1 - sstep(3900, 3860, s)), leap = sstep(3850, 3815, s) * (1 - sstep(3570, 3520, s)), sill = sstep(-300, -390, s) * (1 - sstep(-500, -540, s)), k = far + near + leap + sill; return k > 0.001 ? [1.1 * far + 2.3 * near + 2.2 * leap + 0.8 * sill, (-0.9 - 2.3 * sstep(4200, 4070, s)) * far + (-3.2 + 4.4 * sstep(4030, 3990, s)) * near + (-2.9 + 5.9 * sstep(3782, 3722, s)) * leap, 3 * far + 7 * near + 8 * leap + 3 * sill] : null; };
