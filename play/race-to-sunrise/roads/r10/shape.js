// The shape of r10, Midnight fair, as plain numbers: where it bends, climbs, narrows and flies, and where the rides stand. The road goes up and down more than any other: to the hub of the big wheel, down the water slide, up the lift of the wooden coaster and down again.
import { keyed, sstep } from '../../util.js';

// the places of the course, in metres
export const AT = {
  gate: 92, street: 470,                                          // the street of the fair: stalls, carousel, teacups
  climb: 500, wheel: 900,                                         // up a wooden ramp, and through the open hub of the big wheel, 61 metres above the sea
  slide: 985, slideEnd: 1262, pond: 1292,                         // down the water slide into the pond
  love: 1410, loveEnd: 1550,                                      // the tunnel of love beside the road
  mouth: 1660, ghostEnd: 2090,                                    // the ghost train: in through a laughing mouth
  maze: 2190, mazeEnd: 2450,                                      // the mirrors
  lift: 2560, crest: 2836, dip: 2990, coasterEnd: 3860,           // the wooden coaster
  lip: 3935, land: 4095, touch: 4140, duck: 4012,                 // the leap over the basin with the duck
  pier: 4150, dark: 4560, finish: 5700,                           // the pier; from here on the lamps go out
  loop: 7050, end: 8200,
};
/** The tunnel of love: a passage in the shape of a heart, on the outside of the bend before it. Clean through it fills most of the nitro. */
export const CUT = { from: AT.love, to: AT.loveEnd, side: -1, gap: 1.8, width: 6.0, open: 125, bonus: 0.75 };
/** The big wheel: radius to the gondolas, radius of the open hub, height of its middle above the road, how many gondolas. */
export const WHEEL = { r: 57, hub: 12.4, up: 3.4, n: 20 };

/** Where the camera looks up a little: at the wheel, and at the laughing mouth (road.look in camera.js). */
const look = (s) => { const a = sstep(620, 760, s) * (1 - sstep(840, 905, s)), b = sstep(1560, 1610, s) * (1 - sstep(1640, 1665, s)); return a + b > 0.001 ? [0.9 * a + 0.8 * b, 0, 4 * a + 3 * b] : null; };
/** 0..1: the camera rises and looks down where the road falls away: at the top of the slide and of the coaster. */
const over = (s) => 0.55 * sstep(AT.slide - 18, AT.slide + 22, s) * (1 - sstep(AT.slide + 60, AT.slide + 130, s)) + 0.75 * sstep(AT.crest - 14, AT.crest + 18, s) * (1 - sstep(AT.crest + 50, AT.crest + 105, s));

export const SHAPE = {
  id: 'r10', look, over, from: -360, to: AT.end, start: 40, finish: AT.finish, loop: { at: AT.loop, length: 168 }, y0: 3,
  // bends: from, to, 1 / radius (right is +)
  bends: [[-330, -110, 1 / 420], [150, 300, -1 / 165], [350, 490, 1 / 158], [600, 740, 1 / 330], [1010, 1130, 1 / 150], [1150, 1262, -1 / 155], [1312, 1396, 1 / 215], [1720, 1850, -1 / 190], [1900, 2030, 1 / 185], [2076, 2150, -1 / 300], [2470, 2540, 1 / 260],
    [3190, 3390, -1 / 150], [3570, 3740, 1 / 158], [4180, 4360, 1 / 330], [4420, 4560, -1 / 360]],
  grades: [[-400, 0], [70, 0], [120, 0.022], [190, 0.022], [240, -0.022], [320, -0.022], [370, 0.012], [450, 0.012], [480, 0.02], [540, 0.160], [828, 0.160], [878, 0.02], [960, 0.005], [990, -0.05], [1024, -0.268], [1194, -0.268], [1240, -0.05], [1268, 0], [1640, 0], [1700, 0.045], [1770, 0.045], [1830, -0.045], [1900, -0.045], [1960, 0.03], [2020, 0], [2560, 0],
    [2600, 0.165], [2795, 0.165], [2826, 0.02], [2846, 0], [2868, -0.20], [2890, -0.365], [2958, -0.365], [2988, -0.06], [3012, 0.10], [3040, 0.185], [3082, 0.185], [3108, 0], [3134, -0.17], [3176, -0.17], [3206, 0], [3260, 0.055], [3360, 0.055], [3400, 0.0], [3424, -0.14], [3462, -0.14], [3488, 0.05], [3512, 0.165], [3548, 0.165], [3574, 0], [3600, -0.13], [3650, -0.13], [3690, -0.03], [3760, 0], [3868, 0], [3890, 0.09], [3916, 0.15], [3938, 0.15], [3946, 0], [4090, 0], [4112, -0.05], [4250, -0.05], [4330, 0], [8400, 0]],
  widths: [[-400, 8.2], [490, 8.2], [560, 8.8], [860, 8.8], [980, 8.8], [1020, 8.4], [1250, 8.6], [1300, 9.4], [1350, 8.8], [1396, 7.2], [1552, 7.2], [1620, 9.0], [1660, 8.6], [2090, 8.6], [2160, 9.0], [2200, 8.6], [2450, 8.6], [2540, 9.2], [2580, 8.4], [2830, 8.4], [2980, 8.6], [3190, 9.6], [3400, 9.6], [3480, 8.8], [3570, 9.4], [3760, 9.2], [3930, 8.4], [4095, 10.2], [4260, 9.4], [8400, 9.4]],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.15, look: 0.9, sharp: [3866, 4102], sea: [AT.lip + 6, AT.land - 8] },
  cuts: [CUT],
};

// how slippery it is (0 asphalt, 1 standing water): water runs down the slide; wet wood of the pier. And how quick the rivals are against the pace
const LOOSE = [[985, 0], [1030, 0.26], [1240, 0.26], [1262, 0.5], [1300, 0.4], [1330, 0], [4140, 0], [4170, 0.06], [4600, 0.06], [4640, 0]], FIELD = [[0, 1.01], [1000, 1.012], [1300, 1.03], [1400, 1.012], [3100, 1.02], [3800, 1.02], [4200, 1.01], [8400, 1.01]];
/** Runs in every step of race.js before the cars move. */
function live(race, h) {
  const S = race.me, loose = S.air ? 0 : keyed(LOOSE, S.s) * (1 - (race.car.drive.loose || 0)); if (loose > S.aqua) S.aqua = loose;
  if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;                                           // whoever hits the edge of the heart slides off it, he does not stick
  if (S.s < AT.pond - 14 && S.s + S.v * h >= AT.pond - 14 && race.phase === 'race' && S.v > 24) race.on('splash', Math.min(1, Math.max(0.5, S.v / 70)));                      // everybody ends in the pond: it is no puddle one could drive round
  for (const r of race.rivals) if (r.err < 0.5) r.err = keyed(RULES.pace, r.s) * (1 - keyed(FIELD, r.s) * (r.i < 2 ? 0.98 : 1));
}
/** Time runs slower for a moment where we come towards ourselves in the first mirror (race.js; not with fewer movements). */
const slow = (race) => { const S = race.me, m = AT.maze + 65; if (S.s < m - 34 || S.s > m + 7 || race.phase !== 'race') return 1; return 1 - 0.62 * sstep(m - 34, m - 26, S.s) * (1 - sstep(m + 1, m + 7, S.s)); };
/** How it drives. pace: what a middling car holds, m/s. */
export const RULES = {
  pace: [[0, 61], [140, 61], [300, 56], [490, 56], [560, 62], [800, 62], [980, 66], [1030, 60], [1150, 57], [1262, 58], [1320, 62], [1400, 60], [1560, 66], [1660, 68], [1740, 61], [2030, 60], [2100, 66], [2190, 72], [2460, 72], [2540, 66], [2620, 60], [2800, 58], [2850, 62], [2960, 84], [3060, 76], [3110, 72], [3180, 72], [3230, 57], [3380, 56], [3460, 68], [3540, 64], [3600, 60], [3730, 57], [3800, 68], [3940, 76], [4110, 77], [4200, 70], [4560, 71], [4700, 77], [5700, 80], [8400, 78]],
  sectors: [AT.mouth, AT.crest], live, slow,
  pools: [[330, -3.6, 24, 6], [1340, 3.6, 24, 6], [4440, 3.8, 26, 6], [4720, -3.6, 26, 6]],
};
