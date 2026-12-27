// The shape of r3, Cloud pass, as plain numbers: where it bends, climbs, narrows and flies. Read by roads/r3.js (the game) and by dev/race-to-sunrise/r3/shape.mjs,
// which hands it to the script that carves the mountain (make_land.py). After any change here the mountain has to be carved again: see dev/race-to-sunrise/NOTES-r3.md.

import { keyed } from '../../util.js';

// the places of the course, in metres
export const AT = { inn: 96, forest: 330, hair1: 800, hair2: 1085, hair3: 1365, village: 1850, villageEnd: 2330, fall: 2652, snow: 2900, hair4: 3190, hair5: 3455, gallery: 3690, galleryEnd: 3950, lip: 4000, land: 4165, touch: 4215, viaduct: 4880, finish: 5400, loop: 6700, end: 7900 };
// the way behind the waterfall: narrow, dark and wet; clean through it fills the nitro
export const CUT = { from: 2580, to: 2726, side: -1, gap: 2.1, width: 5.8, open: 84, bonus: 0.75 };

/** Heading of the road at the start line: the first bend, behind it, turns it by this much. */
export const HEAD = -270 / 330;

export const SHAPE = {
  id: 'r3', from: -360, to: AT.end, start: 38, finish: AT.finish,
  // bends: from, to, 1 / radius (right is +)
  bends: [[-340, -70, -1 / 330], [300, 470, 1 / 500], [520, 680, -1 / 250], [800, 942, 1 / 46], [1085, 1217, -1 / 44], [1365, 1516, 1 / 48], [1580, 1670, 1 / 260], [1700, 1840, -1 / 190], [1960, 2080, 1 / 170], [2130, 2260, -1 / 160], [2360, 2490, -1 / 165], [2598, 2778, 1 / 150],
    [2826, 3012, -1 / 135], [3056, 3140, 1 / 220], [3190, 3335, -1 / 58], [3455, 3587, 1 / 56], [3720, 3940, -1 / 900], [4330, 4530, 1 / 620], [4590, 4790, -1 / 560]],
  grades: [[-400, 0.0], [120, 0.0], [420, 0.02], [700, 0.075], [1600, 0.085], [1860, 0.03], [2330, 0.03], [2460, 0.055], [2800, 0.055], [2960, 0.075], [3620, 0.080], [3720, 0.035], [3944, 0.035], [3986, 0.145], [4002, 0.15], [4010, -0.05], [4160, -0.05], [4180, -0.075], [4245, -0.07], [4330, -0.004], [4600, 0.012], [4860, -0.012], [5400, -0.006], [5600, -0.012], [6400, -0.012], [6500, 0]],
  widths: [[-400, 9.4], [330, 9.4], [430, 8.4], [740, 8.4], [800, 9.2], [1520, 9.2], [1640, 8.2], [1850, 7.6], [2330, 7.6], [2440, 8.2], [2880, 8.2], [3140, 9.4], [3620, 9.4], [3700, 8.2], [3950, 8.2], [4000, 8.6], [4165, 10.0], [4330, 9.2], [8000, 9.2]],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.15, sharp: [AT.lip - 50, AT.land + 4], sea: [1e9, 1e9 + 1] },
  cuts: [CUT],
};

// how loose the snow is (0 asphalt, 1 standing water), and how quick the rivals are against the pace: hairpins cost them more than the player, who brakes late and boosts out
const LOOSE = [[2890, 0], [3030, 0.44], [3688, 0.44], [3720, 0.10], [3955, 0.10], [3975, 0]], FIELD = [[0, 1.01], [700, 1.035], [780, 1.10], [1560, 1.10], [1700, 1.025], [3150, 1.03], [3190, 1.10], [3620, 1.10], [3750, 1.025], [8000, 1.025]];
/** Runs in every step of race.js before the cars move. Snow answers late and slides long; the rivals drive this road as people who know it. */
function live(race, h) {
  const S = race.me, loose = S.air ? 0 : keyed(LOOSE, S.s); if (loose > S.aqua) S.aqua = loose;
  if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;                                           // the wall by the water is thicker than on other roads: a car that hits its end slides off it quicker
  for (const r of race.rivals) if (r.err < 0.5) r.err = keyed(RULES.pace, r.s) * (1 - keyed(FIELD, r.s) * (r.i < 2 ? 0.98 : 1));
}

/** How it drives. pace: what a middling car holds, m/s. pools: drifts of snow and, by the fall, standing water [metre, lat, length, width]. */
export const RULES = {
  pace: [[0, 62], [520, 62], [690, 58], [780, 41], [945, 41], [985, 50], [1040, 50], [1080, 40], [1220, 40], [1255, 50], [1310, 50], [1360, 42], [1520, 43], [1600, 57], [1840, 56], [2330, 55], [2450, 56], [2530, 51], [2600, 52], [2690, 55], [2760, 55], [3000, 55], [3150, 54], [3190, 45], [3340, 45], [3390, 50], [3440, 47], [3590, 47], [3680, 64], [3900, 74], [4215, 76], [4330, 78], [8000, 76]],
  sectors: [AT.village, AT.gallery], live,
  pools: [[2648, 3.4, 26, 6], [3112, -4.6, 22, 6], [3262, 4.4, 26, 7], [3398, -4.2, 24, 6.5], [3524, 4.8, 24, 6.5]],
};
