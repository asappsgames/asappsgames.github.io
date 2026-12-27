// The wheel garden on the map: same form as the harbour in plan.js (read the explanations there). Plain numbers, used by the game and by the maker.
// swans: where the swans swim with their young, [x, z of the middle, half length, half width].
// wheel: the great wheel in front of the sun, [x, height of its hub, z, radius]. The sun always stands behind the hub, wherever the camera is (garden.js). fountains: where water rises in the finish (x, z). cogs: the cogwheels of fireflies at the end of the night, measured from the hub.
const PIECES = {
  isles: { mirror: ['bed_a', 'bed_b', 'bed_c'], other: ['bed_d', 'bed_e'], tree: 'bed_p' }, fore: 'near',
  loose: [['cypress', 1.5, 7.4, 0.9, 0.7, 2, 4], ['spiral', 1.5, 5.4, 1.0, 0.8, 3, 4], ['bower', 2.6, 3.9, 2.0, 0, 1, 2], ['hedge', 2.2, 1.7, 2.0, 0, 2, 3], ['mill_small', 1.7, 2.3, 1.3, 0, 2, 3], ['urn', 1.0, 1.9, 0.8, 0, 2, 3], ['iris', 1.3, 1.5, 1.0, 0, 3, 5], ['pads', 1.5, 0.3, 1.5, 0, 4, 7]],
  floats: [['punt', 1.8, 1.2, 1.3, 0, 1, 2], ['swan', 1.0, 1.4, 0.8, 0, 2, 3]],
};

export const GARDEN = {
  pieces: PIECES,
  tall: {
    source: [7.5, 15.5, -34], roof: 18.6, pitch: -0.315, fov: 50,
    still: [['mill', -11.6, -14.6, 0.05], ['clock', 7.5, -34, 0], ['pier', -6.5, -62, 0], ['terrace', 24, -40, -0.35], ['terrace', -27, -44, 0.4], ['grove', 15.5, -17, -0.3], ['grove', -24, -28, 0.6]],
    water: [[-5.5, -27.5], [3.2, -27], [6.5, -25.5], [11.5, -24], [11, -12], [8.6, 0], [7, 15.5], [-7, 15.5], [-7.8, -5], [-3.2, -8.4], [-3.4, -21]],
    size: [1.42, 0.95], moon: [[-0.075, 0.018], [-0.075, 0.006]], map: [-28, -50, 56, 76], end: [7, 2.0, 0.06], endFull: [15, 1.5, 0.150], wheel: [-6.5, 14.2, -62, 13.0], cogs: [{ x: 0, y: 0, r: 14.5, way: 1 }, { x: 13.5, y: 17.5, r: 7.0, way: -1 }, { x: -7, y: 21.5, r: 7.6, way: -1 }], fountains: [[-4.5, -33], [1.5, -37], [12.5, -29], [-9.8, -26]],
    attract: { pitch: -0.19, yaw: 0.02, swing: 0.07, fov: 46, see: [[-9, 8, -15], [12.5, 2, -30], [7.5, 18.5, -34], [3, 0, -7], [-5, 0, -7]], water: [-7, -28, 11, -7] },
    boats: [['punt', -7.2, -4.4, 1.35], ['swan', 3.4, -29.5, 2.4], ['swan', 1.6, -30.6, 2.9, 0, 0.42], ['swan', 0.6, -30.6, 2.9, 0, 0.38], ['swan', -0.4, -30.6, 2.9, 0, 0.42], ['swan', -1.6, -30.6, 2.9, 0, 0.95]], swans: [-4.6, -31, 6.4, 2.6],
    mist: [[-4, -110, 60, 6], [30, -95, 40, 5], [-34, -84, 34, 4.5], [6, -62, 26, 2.6], [-14, -44, 14, 1.8], [15, -28, 12, 1.4], [-4, -32, 9, 1.0], [3, -12, 8, 0.8], [7, 6.4, 5, 0.6]],
  },
  wide: {
    source: [13.5, 15.5, -32], roof: 18.6, pitch: -0.235, fov: 39,
    still: [['mill', -15.5, -21, 0.24], ['clock', 13.5, -32, -0.12], ['pier', -1.5, -66, 0], ['terrace', -38, -27, 0.45], ['terrace', 37, -33, -0.4], ['grove', 26.5, -17, -0.5], ['grove', -27.5, -11.5, 0.7], ['grove', 27, -47, 0.3]],
    water: [[-7, -27], [4, -28], [16, -24], [23, -13], [21, 0], [17, 12], [-17, 12], [-22, 0], [-21, -11], [-8.5, -13]],
    show: [[-19.5, 7, -21]],
    size: [1.40, 1.0], moon: [[-0.02, 0.016], [-0.02, 0.006]], map: [-42, -50, 84, 76], end: [6, 1.6, 0.04], endFull: [12, 1.0, 0.100], wheel: [-1.5, 14.2, -66, 13.5], cogs: [{ x: 0, y: 0, r: 15, way: 1 }, { x: 24.5, y: 7, r: 9.6, way: -1 }, { x: -23, y: 9, r: 9, way: -1 }, { x: 43, y: 13, r: 9.6, way: 1 }, { x: -41, y: 6, r: 9.4, way: 1 }], fountains: [[-3, -34], [4, -38], [21, -27], [-9.5, -30], [27, -30]],
    attract: { pitch: -0.165, yaw: -0.09, swing: 0.06, fov: 37, see: [[-8, 6, -22], [21, 2, -30], [13.5, 18.5, -32], [2, 0, -5], [19, 0, -5]], water: [-7, -28, 24, -4] },
    boats: [['punt', -10.2, -11.6, 1.1], ['swan', 8.4, -26.6, 2.6], ['swan', 6.4, -27.6, 2.9, 0, 0.42], ['swan', 5.4, -27.6, 2.9, 0, 0.38], ['swan', 4.4, -27.6, 2.9, 0, 0.42], ['swan', 3.4, -27.6, 2.9, 0, 0.95], ['punt', 23.5, -9.5, 2.0]], swans: [-2, -31.5, 11, 3],
    mist: [[-4, -110, 60, 6], [40, -95, 40, 5], [-44, -84, 34, 4.5], [6, -62, 26, 2.6], [-22, -40, 14, 1.8], [28, -34, 14, 1.6], [-4, -31, 12, 1.1], [3, -12, 12, 0.8], [-14, -2, 10, 0.7], [15, 2, 10, 0.7]],
  },
};

// Short phones: the tower would take a third of the height, so it is smaller there, and everything one touches is larger (beam: HIGH in plan.js).
GARDEN.short = { ...GARDEN.tall, beam: 3.5, source: [7.5, 12.71, -34], roof: 15.3, size: [1.58, 1.04], still: GARDEN.tall.still.map((s) => (s[0] === 'clock' ? [...s, 0.82] : s)) };
