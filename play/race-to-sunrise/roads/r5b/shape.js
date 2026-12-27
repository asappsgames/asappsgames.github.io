// r5b, the second side of Northern lake: the plain numbers. The same lake, driven home: from the far end through the islands, over a bridge of ice between two open waters, up inside the glacier and out of its wall,
// through the cleft, over the black ice above the drowned village, past the fishing village and out between the icebergs into the sun.
// All metres in roads/r5b/ and in r5's own files are the old ones (fishing village 0, islands 4500), and they fall while the car drives; m() turns them into metres of this race. The lake lies at height 0.
import { AT as OLD, CUT as CLEFT, TOWER, SHAPE as F } from '../r5/shape.js';

export const FROM = -3900, TO = 6500, m = (s) => FROM + TO - s;
export const AT = { ...OLD, start: 5560, lip: 2196, land: 1904, touch: 1880, clear: 1500, clearEnd: 950, berg: -440, finish: -452, loop: -2660, top: 20 };
/** The cleft again, with a longer way in: from this side one comes from a landing. */
export const CUT = { ...CLEFT, open: 104 };
export { TOWER };

/** Bare black ice in the lanes: takes the grip. [metre, lat, length, width], old side. */
export const FLAGGED = [[5110, 4.6, 44, 7.5], [4600, -3.4, 28, 6.2], [4080, 4.6, 46, 8], [3120, -4.6, 46, 8], [1836, 4.0, 26, 5.6], [742, 4.8, 44, 7.5], [420, -4.8, 40, 7]];

export const forward = {
  ...F, from: FROM, to: TO, y0: 0, start: 0, finish: 0, loop: { at: 0, length: 168 }, hill: -290, cuts: [CUT], pools: FLAGGED,
  bends: [[300, 540, 1 / 540], [672, 792, -1 / 224], [850, 1000, 1 / 380], [1030, 1290, -1 / 300], [1330, 1480, 1 / 330], [1590, 1770, -1 / 152], [2300, 2480, 1 / 560], [2560, 2770, -1 / 500], [3000, 3180, -1 / 1000], [3230, 3420, 1 / 900], [4260, 4430, 1 / 182], [4486, 4650, -1 / 170], [4700, 4850, 1 / 188], [4980, 5170, -1 / 224]],
  grades: [[FROM, 0], [-420, 0], [-395, 0.0208], [-323, 0.0208], [-295, 0], [110, 0], [135, -0.021], [205, -0.021], [235, 0], [1897, 0], [1905, 0.0723], [2189, 0.0723], [2194, -0.09], [2222, -0.09], [2262, -0.0285], [2796, -0.0285], [2840, 0], [TO, 0]],
  widths: [[FROM, 9.4], [-560, 9.4], [-470, 8.6], [-400, 8.8], [-330, 9.6], [180, 9.6], [320, 10.2], [860, 10.2], [960, 9.6], [1500, 9.6], [1590, 8.2], [1790, 8.4], [1880, 11.0], [1904, 11.0], [2190, 8.6], [2860, 8.4], [3000, 9.8], [3560, 9.8], [3620, 8.8], [3850, 8.8], [3920, 9.8], [4220, 9.4], [4900, 9.2], [5300, 9.8], [TO, 9.8]],
  jump: { lip: AT.land, land: AT.lip, touch: AT.lip + 20, rise: 0.1, sharp: [1890, 2240] },
  pace: [[FROM, 79], [-200, 79], [200, 74], [630, 73], [690, 60.5], [780, 60.5], [850, 69], [900, 66], [980, 63], [1490, 62], [1560, 60], [1610, 54], [1780, 55], [1870, 72], [2196, 78], [2300, 75], [2840, 73], [2960, 78], [4180, 77], [4270, 59.5], [4860, 60], [4930, 66], [4990, 60.5], [5160, 61], [5250, 72], [5350, 78], [TO, 78]],
  sectors: [AT.land, AT.out],
};
