// r4, Storm coast: the plain numbers of the road (shape, speed, danger). No pictures in here.
// A horseshoe round a stormy bay with the lighthouse in its middle, a causeway under a giant wave, up a headland, over the hanging bridge,
// then one long turn that brings the sun into the picture, and out over the tidal flats.
export const AT = {
  wall: 330, coves: 940, gallery: 1700, galleryEnd: 2230, causeway: 2470, wave: 2600, waveEnd: 2880, climb: 3030, bridge: 3640, bridgeEnd: 4660, turn: 4700, turnEnd: 5400, wreck: 5820, finish: 5880,
};
export const CUT = { from: 1128, to: 1298, side: -1, gap: 1.0, width: 6.2, open: 42, bonus: 0.60 };

/** The lighthouse: beside the climb, on the inside of its long left bend, and straight ahead from the causeway. */
export const LIGHT = { s: 3275, lat: -74 };

export const shape = {
  from: -420, to: 8800, start: 38, finish: AT.finish, loop: { at: 7800, length: 168 },
  bends: [[-330, -90, 1 / 800], [110, 640, -1 / 330], [690, 880, 1 / 600], [960, 1060, 1 / 150], [1100, 1320, -1 / 126], [1350, 1460, 1 / 145], [1490, 1640, -1 / 165], [1720, 2220, -1 / 430], [2270, 2440, -1 / 520],
    [3040, 3160, 1 / 150], [3190, 3350, -1 / 140], [3380, 3510, 1 / 150], [3530, 3610, -1 / 220], [3760, 4560, 1 / 3000], [4700, 5400, 1 / 250]],
  grades: [[-420, 0.17], [-406, 0.17], [-404, 0], [330, 0], [400, 0.024], [600, 0.024], [680, -0.003], [860, -0.003], [960, -0.0005], [1640, 0], [1700, 0.044], [2020, 0.044], [2090, 0], [2150, -0.0653], [2420, -0.0653], [2500, 0], [2960, 0], [3060, 0.074], [3560, 0.074], [3630, 0.0],
    [3650, -0.090], [3820, 0], [3985, 0.090], [4005, -0.090], [4160, 0], [4315, 0.090], [4335, -0.090], [4490, 0], [4650, 0.09], [4690, 0], [4760, -0.0687], [5340, -0.0687], [5450, 0], [8800, 0]],
  widths: [[-420, 9.6], [300, 9.6], [420, 9.2], [900, 9.2], [980, 8.0], [1660, 8.0], [1740, 8.6], [2240, 8.6], [2480, 9.2], [3000, 9.2], [3060, 8.0], [3580, 8.0], [3650, 7.6], [4650, 7.6], [4740, 9.4], [5400, 9.4], [5500, 10.4], [8800, 10.4]],
  pools: [], cuts: [CUT],
  pace: [[0, 66], [880, 67], [970, 53], [1640, 54.5], [1740, 65], [2080, 67], [2200, 72], [2480, 78], [2980, 77], [3060, 55], [3580, 57], [3700, 76], [4620, 79], [4720, 67], [5380, 68], [5480, 78], [8800, 78]],
  sectors: [1690, 3630],
};
