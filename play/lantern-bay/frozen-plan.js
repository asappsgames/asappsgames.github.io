// The frozen sound on the map: same form as the harbour in plan.js (read the explanations there). Plain numbers, used by the game and by the maker.
// bear: where the Great Bear walks at the end of the night tide (frozen-storm.js): x, height of her feet, z, size.
// low: spare height goes to the sky (view.js); it also lifts the eye, so things stand clear of each other although we look so flat.
// Two walls of ice stand like an open gate at the back; the lights hang in the gap between them, and the beacon stands in front of the right one.
const PIECES = {
  isles: { mirror: ['floe_a', 'floe_b', 'floe_c'], other: ['floe_d', 'floe_e'], tree: 'floe_p' }, fore: 'near',
  loose: [['grove', 3.4, 6.2, 2.9, 1.7, 2, 3], ['pinnacle', 1.9, 5.0, 1.6, 1.0, 2, 4], ['slabs', 1.7, 1.3, 1.6, 0, 4, 6], ['chunks', 1.5, 0.8, 1.5, 0, 4, 6], ['pancakes', 1.3, 0.1, 1.2, 0, 4, 6], ['snowlamp', 0.9, 1.2, 0.6, 0, 3, 5], ['hole', 1.3, 1.1, 1.0, 0, 2, 3]],
  floats: [['boat', 2.4, 3.6, 1.4, 0.3, 1, 1], ['floe', 1.9, 1.3, 1.6, 0, 3, 4]],
};

export const SOUND = {
  pieces: PIECES,
  tall: {
    source: [7.4, 15.5, -35], roof: 19.5, pitch: -0.262, fov: 54, low: 0.92,
    still: [['village', -11.4, -16.5, 0.10], ['light', 7.4, -35, 0], ['wall_a', -26, -54, 0.62], ['wall_b', 28, -60, -0.62], ['shore', 17.5, -20, 0.2], ['shore', -25, -30, 0.5]],
    water: [[-4.8, -28], [3.0, -27.5], [6.5, -26], [11.5, -24], [11, -12], [8.6, 0], [7, 15.5], [-7, 15.5], [-7.8, -5], [-4.4, -10], [-3.6, -21]],
    size: [1.42, 0.95], moon: [[-0.2, 0.3], [-0.2, 0.3]], map: [-28, -50, 56, 76], end: [6, 1.0, 0.085], bear: [-3, 32, -235, 4.9],
    attract: { pitch: -0.17, yaw: 0.02, swing: 0.07, fov: 52, see: [[-9, 8, -16], [12.5, 2, -30], [7.4, 19.5, -35], [3, 0, -5], [-5, 0, -5]], water: [-6, -28, 11, -4] },
    boats: [['boat', -6.9, -6.4, 1.2]],
    mist: [[0, -150, 80, 9], [-26, -44, 16, 3.0], [26, -48, 18, 3.2], [4, -62, 24, 3.4], [-4, -31, 9, 1.2], [3, -13, 8, 0.9], [7, 5, 5, 0.7]],
  },
  wide: {
    source: [13.5, 15.5, -33], roof: 19.5, pitch: -0.185, fov: 45, low: 0.95, large: { pitch: -0.20, fov: 43.5, low: 0.93 },
    still: [['village', -16.5, -20, 0.26], ['light', 13.5, -33, -0.1], ['wall_a', -38, -52, 0.45], ['wall_b', 42, -57, -0.52], ['gate', 31, -25, -0.4], ['shore', -36, -14, 0.5], ['shore', 25.5, -24, -0.2]],
    water: [[-7.5, -27], [4, -28], [16, -25], [22, -15], [21, 0], [17, 12], [-17, 12], [-22, 0], [-21, -10], [-9.5, -12.5]],
    show: [[-20.5, 7.5, -22]],
    size: [1.40, 1.0], moon: [[-0.2, 0.3], [-0.2, 0.3]], map: [-42, -50, 84, 76], end: [7, 0.2, 0.085], bear: [8, 27, -235, 5.4],
    attract: { pitch: -0.13, yaw: -0.09, swing: 0.06, fov: 41, see: [[-8, 6, -22], [21, 2, -30], [13.5, 19.5, -33], [2, 0, -5], [19, 0, -5]], water: [-7, -28, 24, -4] },
    boats: [['boat', -10.6, -10.2, 1.1]],
    mist: [[0, -150, 120, 9], [-38, -42, 20, 3.0], [40, -44, 22, 3.2], [2, -62, 30, 3.6], [-4, -31, 12, 1.2], [6, -13, 12, 0.9], [-14, -2, 10, 0.8], [18, 2, 9, 0.8]],
  },
};

// Short phones: the beacon would take a third of the height, so it is smaller there, and everything one touches is larger (beam: HIGH in plan.js).
SOUND.short = { ...SOUND.tall, pitch: -0.30, fov: 56, beam: 3.5, source: [7.4, 12.71, -35], roof: 16, size: [1.58, 1.04], still: SOUND.tall.still.map((s) => (s[0] === 'light' ? [...s, 0.82] : s)) };
