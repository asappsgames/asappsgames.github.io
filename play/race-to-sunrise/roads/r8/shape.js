// The shape of r8, Rain forest, as plain numbers: where it bends, climbs, narrows and flies. The land around it is made from the same numbers when the road loads (land.js).
import { keyed } from '../../util.js';

// the places of the course, in metres
export const AT = { gate: 330, leaner: 742, spring: 985, hut: 1160, fire: 1300, fireEnd: 1830, ford: 1870, fordEnd: 1926, log: 2150, hall: 2400, hallEnd: 3060, rim: 3128, river: 3299, lip: 3230, land: 3368, touch: 3414, far: 3470, tree: 3640, treeEnd: 4044, crown: 4120, finish: 5450, loop: 6800, end: 7950 };
// the way through the fallen giant: a hollow trunk, round and narrow; clean through it fills the nitro
export const CUT = { from: 2150, to: 2290, side: 1, gap: 2.4, width: 5.8, open: 84, bonus: 0.75 };
// the giant the road winds around: radius of the road's middle, radius of the trunk
export const GIANT = { r: 51, trunk: 25 };

export const SHAPE = {
  id: 'r8', from: -360, to: AT.end, start: 38, finish: AT.finish, loop: { at: AT.loop, length: 168 },
  // bends: from, to, 1 / radius (right is +)
  bends: [[-330, -90, 1 / 340], [380, 540, 1 / 190], [610, 790, -1 / 150], [850, 1010, 1 / 140], [1080, 1230, -1 / 160], [1330, 1560, 1 / 300], [1620, 1790, -1 / 270], [1970, 2110, 1 / 190], [2180, 2340, -1 / 210], [2430, 2640, 1 / 250], [2720, 2900, -1 / 165], [2960, 3070, 1 / 300],
    [AT.tree, AT.treeEnd, -1 / GIANT.r], [4210, 4410, 1 / 420], [4490, 4690, -1 / 380]],
  grades: [[-400, 0], [300, 0], [430, 0.022], [600, 0.030], [760, -0.010], [900, -0.030], [1040, 0], [1190, 0.026], [1330, -0.022], [1500, -0.034], [1700, -0.022], [1830, -0.055], [1872, 0], [1926, 0], [1975, 0.060], [2100, 0.030], [2330, 0.002], [2600, 0.016], [2900, 0.022], [3070, 0.030], [3170, 0.040], [3212, 0.145], [3232, 0.15], [3240, -0.05], [3364, -0.05], [3384, -0.072], [3440, -0.066], [3520, 0], [3610, 0.012], [3660, 0.072], [4030, 0.072], [4080, 0.046], [4210, 0.030], [4340, 0], [8000, 0]],
  widths: [[-400, 9.6], [250, 9.6], [340, 8.2], [1280, 8.6], [1500, 9.0], [1840, 9.4], [1960, 9.4], [2080, 8.4], [2360, 8.6], [2480, 9.4], [3060, 9.0], [3130, 8.0], [3230, 8.6], [3368, 10.0], [3560, 9.2], [3660, 9.6], [4040, 9.4], [4130, 8.8], [8000, 8.8]],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.15, look: 1.2, sharp: [AT.lip - 50, AT.land + 4], sea: [1e9, 1e9 + 1] },
  cuts: [CUT],
};

// how slippery it is (0 asphalt, 1 standing water), and how quick the rivals are against the pace: the long way round the giant costs them more than a player who slides it
const LOOSE = [[AT.ford - 9, 0], [AT.ford + 6, 0.88], [AT.fordEnd - 6, 0.88], [AT.fordEnd + 9, 0], [3600, 0], [3680, 0.16], [4030, 0.16], [4090, 0]], FIELD = [[0, 1.01], [600, 1.02], [1300, 1.01], [3560, 1.02], [3640, 1.08], [4050, 1.08], [4200, 1.015], [8000, 1.015]];
/** Runs in every step of race.js before the cars move. Wet planks answer a little late; the rivals know this road. */
function live(race, h) {
  const S = race.me, loose = S.air ? 0 : keyed(LOOSE, S.s) * (1 - (race.car.drive.loose || 0)); if (loose > S.aqua) S.aqua = loose;
  if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;                                           // whoever hits the end of the trunk slides off it, he does not stick
  if (S.s < AT.ford - 4 && S.s + S.v * h >= AT.ford - 4 && race.phase === 'race' && S.v > 24) race.on('splash', Math.min(1, Math.max(0.3, S.v / 80)));                      // the ford is no puddle one could drive round, so it is not in pools: whoever steers round puddles went into the wall there
  for (const r of race.rivals) if (r.err < 0.5) r.err = keyed(RULES.pace, r.s) * (1 - keyed(FIELD, r.s) * (r.i < 2 ? 0.98 : 1));
}

/** How it drives. pace: what a middling car holds, m/s. pools: puddles, wet leaves on the planks [metre, lat, length, width]. */
export const RULES = {
  pace: [[0, 61], [380, 61], [590, 55], [1060, 53], [1250, 57], [1340, 64], [1790, 65], [1870, 57], [1960, 56], [2130, 55], [2320, 58], [2430, 65], [2700, 61], [2900, 59], [3080, 67], [3230, 77], [3420, 77], [3560, 68], [3645, 45], [4030, 45], [4090, 60], [4220, 74], [4700, 77], [5450, 79], [8000, 77]],
  sectors: [AT.ford, AT.tree], live,
  pools: [[700, 3.4, 28, 6], [946, -3.6, 26, 6], [1176, 3.2, 24, 6], [2860, 3.6, 24, 6], [3772, -5.0, 26, 5.5], [3900, 3.6, 24, 6.5]],
};
