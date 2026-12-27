// The shape of r2b as plain numbers: the canyon driven home. The same places as r2 in the opposite order, on a course of their own, in metres of their own:
// the great arch by night, the towers of rock, a leap over the gorge through a gate of stone, the viaduct, the tunnel, the horseshoe, and at the end of the slit in the rock stands the sun. Then the train, and the last stop.
export const PLAIN = -6.6, FLOOR = -152;
const LIP = 1930, out = LIP + 760;
/** towers: first bend between the rocks. out, rim: where the gorge begins and ends (names as in r2). kettle: the horseshoe. narrows: the slit, exit: its end. */
export const AT = { towers: 960, out: LIP - 128, lip: LIP, land: LIP + 246, touch: LIP + 296, rim: out - 10, tunnel: out + 16, hole: out + 330, kettle: out + 372, narrows: out + 336, slit: out + 690, exit: out + 1290, board: out + 1760, leave: out + 2030, stop: out + 3010, finish: out + 3120 };
/** The way over the train: the passage of the race is the deck of its wagons. */
export const BESIDE = 7.4;                                            // half width of the road beside the train
export const CUT = { from: AT.board, to: AT.leave, side: -1, gap: 1.2, width: 4.8, open: 170, bonus: 0.2 };
export const LOOP = { length: 168, at: Math.ceil((AT.finish + 1500) / 168) * 168 }, TO = LOOP.at + 930;

const K = AT.kettle, S = AT.slit, X = AT.exit;
export const BENDS = [[260, 540, -1 / 430], [630, 890, 1 / 400], [990, 1150, 1 / 165], [1200, 1370, -1 / 150], [1425, 1595, 1 / 160], [LIP + 330, LIP + 590, 1 / 460], [AT.tunnel + 90, AT.tunnel + 260, 1 / 640],
  [K, K + 262, -1 / 112], [K + 300, K + 392, 1 / 128], [S + 40, S + 150, -1 / 135], [S + 200, S + 281, 1 / 126], [X + 110, X + 320, 1 / 560], [AT.leave + 150, AT.leave + 360, -1 / 560], [AT.leave + 480, AT.leave + 620, 1 / 900], [AT.leave + 690, AT.leave + 830, -1 / 900]];
export const GRADES = [[-420, 0], [600, 0], [700, 0.022], [1620, 0.025], [1720, 0], [LIP - 55, 0.004], [LIP - 14, 0.145], [LIP + 2, 0.15], [LIP + 10, -0.05], [LIP + 240, -0.05], [LIP + 260, -0.064], [LIP + 330, -0.056], [LIP + 430, 0], [AT.tunnel, 0], [AT.tunnel + 40, 0.012], [K, 0.012], [K + 200, -0.012], [S, -0.012], [S + 120, 0.006], [X - 60, 0.006], [X + 50, -0.044], [X + 330, -0.044], [X + 420, 0], [TO, 0]];
export const WIDTHS = [[-420, 10], [920, 10], [1000, 9.0], [1620, 9.0], [AT.out - 20, 8.4], [LIP - 60, 8.2], [LIP, 8.6], [LIP + 246, 10.4], [LIP + 440, 8.6], [AT.tunnel, 8.2], [K - 10, 7.9], [K + 90, 8.7], [K + 230, 8.7], [S - 40, 7.6], [X - 40, 7.6], [X + 90, 9.4], [AT.board - 190, BESIDE], [AT.leave + 190, BESIDE], [AT.leave + 300, 9.8], [TO, 9.6]];
export const PACE = [[0, 67], [880, 67], [990, 59], [1620, 59.5], [1710, 67], [LIP - 40, 79], [LIP + 296, 78], [LIP + 420, 73], [AT.tunnel, 70], [K - 60, 63], [K, 50.5], [K + 250, 51], [K + 300, 53], [S + 30, 54], [S + 300, 55], [S + 420, 66], [X, 70], [AT.board - 230, 70], [AT.board - 130, 61], [AT.leave - 40, 62], [AT.leave + 60, 70], [AT.leave + 500, 75], [TO, 75]];
/** Drifts of sand: [s, lat, length, width]. */
export const POOLS = [[480, 5.2, 38, 7], [830, -5.0, 40, 8], [1175, -4.6, 40, 7], [1400, 4.4, 40, 7], [1650, -4.2, 40, 7], [K + 282, 3.4, 26, 5], [X + 70, -4.6, 44, 8], [X + 260, 4.8, 44, 8], [AT.leave + 440, 4.8, 44, 8], [AT.leave + 760, -4.8, 44, 8]];
/** Whirls of sand (see r2/live.js). Only in the morning: by night nobody would see them in time. */
export const DEVILS = [{ s: AT.exit + 250, wide: 6.2, pace: 0.60, phase: 1.2, spin: 1 }, { s: AT.leave + 250, wide: 6.0, pace: 0.58, phase: 0.4, spin: 1 }, { s: AT.leave + 600, wide: 6.2, pace: 0.52, phase: 2.2, spin: -1 }];
export const SECTORS = [AT.out - 60, AT.slit];
