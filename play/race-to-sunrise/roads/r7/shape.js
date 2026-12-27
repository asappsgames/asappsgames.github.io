// The shape of Old town as plain numbers: streets as a walk of straights and corners, so that a corner can be moved without counting metres by hand.
// Metres of the road: s. Right is +. Everything else (houses, lamps, light) asks this file where things are.

const WALK = [                                                   // [name, metres straight, then degrees (right +), radius of the corner]
  ['gate', 268, 90, 58],                                          // from the town gate down the street of the palaces
  ['long', 104, -90, 56], ['arches', 96, -90, 54], ['oven', 66, 90, 56],                                                 // lanes with washing lines and arches
  ['market', 60, 34, 96], ['market2', 26, -68, 92], ['market3', 26, 34, 96],                                            // round the stalls
  ['portico', 74, 90, 66],                                        // the arcade: the short cut runs under it
  ['quiet', 92, -90, 55], ['needle', 128, 90, 55],                 // the street where only one fits through
  ['under', 86, 24, 210], ['under2', 60, -24, 210],                 // the covered passage
  ['square', 74, -90, 84],                                        // the church square
  ['alley', 0, 0, 0],
];
const AFTER = [['stairs', 0, -90, 58], ['lower', 88, 90, 56], ['nets', 66, 90, 58], ['quay', 150, 12, 260], ['quay2', 60, -12, 260], ['quay3', 90, -90, 66], ['mole', 180, -9, 420], ['mole2', 70, 9, 420]];

const bends = [], at = {}; let s = 0;
const walk = (L) => { for (const [name, straight, deg, r] of L) { at[name] = s; s += straight; if (deg) { const len = Math.abs(deg) * Math.PI / 180 * r; at[name + 'Turn'] = s; bends.push([s, s + len, Math.sign(deg) / r]); s += len; } } };
walk(WALK); const lip = Math.round(s + 104), land = lip + 150, touch = lip + 176, foot = touch + 196; at.alley = s; s = foot; walk(AFTER); at.moleOut = s; const finish = Math.round((at.mole + 520) / 2) * 2;

/** Names of places: a street begins at its name and ends in the corner `<name>Turn`. */
export const AT = { ...at, lip, land, touch, foot, finish, tunnel: Math.round(at.under + 16), out: Math.round(at.square - 8) };
export const BENDS = bends;
/** The endless end: from the finish on the mole is straight and flat and everything beside it comes back every 168 m. */
export const LOOP = { length: 168, at: Math.ceil((finish + 1100) / 168) * 168 };
export const TO = LOOP.at + 940;

const p = AT.porticoTurn, len = 90 * Math.PI / 180 * 66;
export const CUT = { from: Math.round(p - 12), to: Math.round(p + len + 6), side: 1, gap: 0.95, width: 5.0, open: 46, bonus: 0.2 };

// height: the town climbs down from the gate to the sea, with two rises that hide what comes
export const TOP = 60.7, SEA = 0;
export const GRADES = [[-420, 0], [60, 0], [120, -0.045], [AT.gateTurn, -0.045], [AT.long + 20, 0.035], [AT.longTurn, 0.035], [AT.arches + 30, -0.05], [AT.archesTurn, -0.05], [AT.oven + 20, 0.02], [AT.market, 0.0], [AT.portico, 0], [AT.portico + 40, -0.03], [AT.quiet, -0.03], [AT.quiet + 40, 0.045], [AT.quietTurn, 0.045], [AT.needle + 30, -0.055], [AT.needleTurn - 10, -0.055], [AT.under, -0.02], [AT.out - 30, 0.0],
  [AT.square, 0.0], [AT.alley, 0.0], [AT.alley + 20, 0.012], [lip - 52, 0.012], [lip - 34, 0.115], [lip + 2, 0.12], [lip + 10, -0.06], [land - 4, -0.06], [land, -0.03], [touch - 8, -0.135], [touch + 4, -0.15], [foot - 44, -0.15], [foot - 14, 0], [AT.lower, -0.004], [AT.lowerTurn, -0.03], [AT.nets, -0.03], [AT.netsTurn, -0.008], [AT.quay, 0], [AT.quay3Turn, 0], [TO, 0]];
export const WIDTHS = [[-420, 6.2], [14, 6.2], [34, 7.4], [70, 7.0], [140, 5.0], [AT.gateTurn - 12, 5.0], [AT.gateTurn + 10, 5.3], [AT.long, 5.3], [AT.long + 16, 4.15], [AT.longTurn - 12, 4.15], [AT.longTurn + 14, 5.1], [AT.arches - 4, 5.1], [AT.arches + 14, 4.1], [AT.archesTurn - 10, 4.1], [AT.archesTurn + 14, 5.0], [AT.oven, 5.0], [AT.oven + 12, 4.1], [AT.ovenTurn - 10, 4.1], [AT.ovenTurn + 14, 5.4],
  [AT.market, 6.6], [AT.market + 30, 7.4], [AT.portico, 6.8], [AT.portico + 26, 5.0], [AT.quiet, 5.0], [AT.quiet + 20, 4.1], [AT.quietTurn - 10, 4.1], [AT.quietTurn + 14, 5.1], [AT.needle, 4.9], [AT.needle + 26, 3.2], [AT.needle + 56, 2.5], [AT.needleTurn - 34, 2.5], [AT.needleTurn - 8, 4.8], [AT.under - 4, 5.1], [AT.under + 20, 4.6], [AT.out - 10, 5.0], [AT.square + 20, 7.8], [AT.alley - 20, 7.8], [AT.alley + 16, 5.6], [lip - 40, 5.8],
  [lip, 6.6], [land, 9.0], [touch + 20, 8.0], [foot - 40, 7.0], [foot, 6.0], [AT.lower - 6, 5.6], [AT.lower + 14, 4.2], [AT.lowerTurn - 10, 4.2], [AT.lowerTurn + 14, 5.2], [AT.nets, 5.0], [AT.nets + 14, 4.15], [AT.netsTurn - 10, 4.3], [AT.netsTurn + 16, 5.8], [AT.quay + 10, 6.6], [AT.quay3Turn, 6.6], [AT.mole, 6.0], [AT.mole + 60, 5.8], [TO, 5.8]];
/** What a middling car holds, m/s. */
const pace = [[0, 58], [AT.gateTurn - 40, 58], [AT.gateTurn + 4, 43], [AT.long - 12, 43], [AT.long + 40, 51], [AT.longTurn - 34, 51], [AT.longTurn + 4, 42.5], [AT.arches - 12, 42.5], [AT.arches + 40, 50], [AT.archesTurn - 32, 50], [AT.archesTurn + 4, 42.5], [AT.oven - 10, 42.5], [AT.oven + 26, 47], [AT.ovenTurn - 26, 47], [AT.ovenTurn + 4, 43], [AT.market - 10, 44], [AT.market + 30, 52], [AT.market3Turn, 52], [AT.portico + 20, 55], [AT.porticoTurn - 34, 55], [AT.porticoTurn + 4, 45], [AT.quiet - 10, 45], [AT.quiet + 36, 51], [AT.quietTurn - 32, 51], [AT.quietTurn + 4, 42.5], [AT.needle - 10, 43],
  [AT.needle + 40, 53], [AT.needleTurn - 34, 53], [AT.needleTurn + 4, 42.5], [AT.under - 10, 43], [AT.under + 50, 60], [AT.out - 20, 62], [AT.squareTurn, 56], [AT.squareTurn + 30, 50], [AT.alley - 20, 52], [AT.alley + 20, 62], [lip, 66], [touch, 66], [foot - 60, 62], [foot - 10, 48], [foot + 10, 43], [AT.lower - 10, 43], [AT.lower + 34, 51], [AT.lowerTurn - 32, 51], [AT.lowerTurn + 4, 43], [AT.nets - 10, 43], [AT.nets + 26, 48], [AT.netsTurn - 26, 48], [AT.netsTurn + 4, 44], [AT.quay - 10, 46], [AT.quay + 60, 64], [AT.quay3Turn - 44, 66], [AT.quay3Turn + 4, 47], [AT.mole - 14, 48], [AT.mole + 70, 68], [AT.mole + 200, 72], [TO, 72]];
export const PACE = pace.map(([m, v]) => [m, v * 0.85]);
/** Wet stones: where the market is washed down, at the well, where the fishermen empty their tubs. [s, lat, length, width] */
export const POOLS = [[AT.long + 58, -2.6, 15, 3.6], [AT.market + 58, 4.6, 22, 5], [AT.market3 + 18, -4.4, 22, 5], [AT.under + 96, 2.8, 14, 3.4], [AT.lower + 50, -2.5, 14, 3.6], [AT.quay + 96, 4.2, 24, 5], [AT.quay2 + 42, -4.4, 24, 5]];
