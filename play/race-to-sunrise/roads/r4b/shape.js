// r4b, the second side of Storm coast: the plain numbers. The same bay, driven the other way: from the tidal flats up the island, over the torn bridge, down past the lighthouse,
// through the foot of a waterspout, gallery, old mole and sea wall, home through the village and out on the long pier into the sun.
// All metres in roads/r4b/ and in r4's own files are the old ones (village 0, tidal road 5500), and they fall while the car drives; m() turns them into metres of this race.
import { AT as OLD, CUT as MOLE, shape as F } from '../r4/shape.js';

export const FROM = -4000, TO = 6600, m = (s) => FROM + TO - s;
export const AT = { ...OLD, start: 5540, lip: 4314, land: 4008, touch: 3984, spout: 2745, pier: -436, finish: -470 };
/** The old mole again, with a longer way in: from this side it lies on the inside of a bend. */
export const CUT = { ...MOLE, open: 84 };
export const forward = {
  from: FROM, to: TO, y0: 2.6, start: 0, finish: 0,
  // wider bends than on the way out: with the wind behind them they are taken in one sweep each
  bends: [[-430, -40, 1 / 700], [250, 640, -1 / 330], [690, 880, 1 / 600], [955, 1085, 1 / 190], [1105, 1288, -1 / 140], [1365, 1475, 1 / 190], [1500, 1660, -1 / 160], [1720, 2220, -1 / 430], [2270, 2440, -1 / 520], [3035, 3160, 1 / 180], [3190, 3360, -1 / 160], [3385, 3510, 1 / 180], [3530, 3610, -1 / 260], [4700, 5400, 1 / 250]],
  grades: [[FROM, 0], [330, 0], [400, 0.024], [600, 0.024], [680, -0.003], [860, -0.003], [960, -0.0005], [1640, 0], [1700, 0.044], [2020, 0.044], [2090, 0], [2150, -0.0653], [2420, -0.0653], [2500, 0], [2960, 0], [3060, 0.074], [3560, 0.074], [3630, 0.0],
    [3650, -0.090], [3820, 0], [3960, 0.105], [4006, 0.105], [4010, 0.02], [4312, 0.02], [4316, -0.150], [4362, -0.135], [4470, -0.03], [4530, 0.03], [4650, 0.09], [4690, 0], [4760, -0.0687], [5340, -0.0687], [5450, 0], [TO, 0]],
  widths: [[FROM, 8.6], [-470, 8.6], [-400, 9.6], ...F.widths.slice(1, -1), [TO, 10.4]],
  cuts: [CUT],
  pace: [[FROM, 79], [-300, 79], [120, 76], [330, 71], [640, 71], [900, 68], [985, 60], [1660, 60], [1740, 68], [2200, 70], [2460, 77], [2960, 76], [3060, 62], [3580, 62], [3700, 79], [4640, 79], [4720, 70], [5380, 70], [5480, 76], [TO, 76]],
  sectors: [1690, 3630],
};
