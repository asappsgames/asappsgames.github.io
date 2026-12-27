// The shape of r6b as plain numbers: Fire mountain driven from the inside out, on a course of its own in metres of its own. A hall in the rock, the crater with a great fountain in its middle, once round it and down to the lake,
// out through a tube, a leap from the side of the mountain into the night, the black fields and the river, back towards the mountain when the first light touches it, and one long turn away from it to the springs.
const RING = 720, END = RING + 556, LIP = END + 580, L = LIP + 250;
/** hall, mouth: where the road comes out into the crater; ring, ringEnd: round the rock in its middle; shore: end of the crater at the level of the lake; land, touch: where the leap ends; bank: beside the river; back: the bend that turns to the mountain; huts; turn, turnEnd: the last bend; plain, water: the springs */
export const AT = { mouth: 466, ring: RING, ringEnd: END, shore: END + 238, lip: LIP, land: L, touch: L + 50, field: L + 70, bank: L + 700, bankEnd: L + 1210, back: L + 1310, facing: L + 1640, huts: L + 1700, turn: L + 2160, turnEnd: L + 3030, plain: L + 3150, water: L + 3190, finish: L + 3700 };
/** The risky line: over the skin of the river, on the outside. */
export const CUT = { from: AT.bank + 170, to: AT.bank + 400, side: -1, gap: 1.0, width: 7.4, open: 58, bonus: 0.70 };
export const LOOP = { length: 168, at: 7740 }, TO = 8800;
/** The crater: how far its wall stands from its middle, and how high the rock in the middle is (over the plain). */
export const WIDE = 290, TOP = 128;
const R = AT.ring, B = AT.bank;
export const shape = {
  y0: 110.6, from: -420, to: TO, start: 38, finish: AT.finish, loop: LOOP, cuts: [CUT], pools: [],
  bends: [[70, 330, 1 / 620], [AT.mouth + 90, R - 24, -1 / 92], [R, R + 190, 1 / 98], [R + 190, R + 385, 1 / 112], [R + 385, AT.ringEnd, 1 / 128], [AT.shore + 60, AT.shore + 230, -1 / 520], [L + 110, L + 330, -1 / 520], [L + 420, L + 640, 1 / 480], [B + 40, B + 480, 1 / 400], [AT.back, AT.back + 350, 1 / 150], [AT.huts + 40, AT.huts + 190, -1 / 560], [AT.huts + 250, AT.huts + 400, 1 / 560], [AT.turn, AT.turnEnd, -1 / 308]],
  grades: [[-420, 0], [AT.mouth - 40, 0], [AT.mouth + 40, -0.071], [AT.ringEnd - 60, -0.071], [AT.ringEnd + 20, 0], [AT.shore + 40, 0], [AT.shore + 90, -0.012], [LIP - 70, -0.004], [LIP - 16, 0.140], [LIP + 2, 0.145], [LIP + 10, -0.055], [L - 10, -0.055], [L + 10, -0.070], [L + 120, -0.050], [L + 460, -0.020], [B, -0.006], [B + 520, -0.004], [AT.back, 0.012], [AT.huts, 0.016], [AT.turn - 60, 0.010], [AT.turn + 60, -0.018], [AT.turnEnd - 60, -0.030], [AT.plain, 0], [TO, 0]],
  widths: [[-420, 10], [AT.mouth - 60, 9.6], [AT.mouth + 40, 8.6], [R, 8.6], [R + 60, 9.0], [AT.ringEnd, 9.0], [AT.shore, 8.4], [LIP - 60, 8.2], [LIP, 8.6], [L, 10.4], [L + 200, 9.4], [B, 9.4], [AT.back, 9.0], [AT.huts, 9.2], [AT.turn, 9.0], [AT.turnEnd, 9.4], [AT.plain + 60, 10], [TO, 10]],
  pace: [[0, 66], [AT.mouth, 68], [AT.mouth + 90, 58], [R, 55], [AT.ringEnd - 60, 58], [AT.ringEnd + 80, 71], [AT.shore + 60, 74], [LIP - 40, 79], [L + 50, 78], [L + 300, 75], [B - 40, 72], [B + 60, 68], [B + 480, 69], [AT.back - 40, 62], [AT.back + 30, 54], [AT.back + 350, 57], [AT.huts, 70], [AT.turn - 60, 72], [AT.turn + 60, 68], [AT.turnEnd - 60, 69], [AT.plain, 76], [TO, 78]],
  sectors: [AT.shore, AT.back], jump: { lip: LIP, land: L, touch: L + 50, rise: 0.145, sharp: [LIP - 50, L + 4] }, banking: [[R - 60, 1], [R, 1.5], [AT.ringEnd, 1.5], [AT.ringEnd + 60, 1]],
};
