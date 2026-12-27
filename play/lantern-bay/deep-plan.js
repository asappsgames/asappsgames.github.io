// The sunken city on the map: same form as the harbour in plan.js (read the explanations there). Plain numbers, used by the game and by the maker.
// y = 0 is the sand of the sea floor. moon: where the light comes through the surface, high above. Behind the tower lies a long low hill; what it is comes out after the last puzzle (deep.js, `head`).
const PIECES = {
  isles: { mirror: ['ruin_a', 'ruin_b', 'ruin_c'], other: ['ruin_d', 'ruin_e'], tree: 'ruin_p' }, fore: 'near',
  loose: [['thicket', 2.4, 7.4, 2.0, 0.9, 2, 4], ['pillars', 2.6, 5.4, 2.2, 1.7, 1, 2], ['gateway', 2.6, 3.8, 2.2, 1.9, 1, 1], ['statue', 1.5, 3.4, 1.0, 0.7, 1, 2], ['corals', 1.7, 1.8, 1.6, 0, 4, 6], ['jars', 1.6, 1.3, 1.4, 0, 2, 3], ['treasures', 1.4, 0.7, 1.2, 0, 2, 3], ['meadow', 1.6, 1.3, 1.6, 0, 5, 7]],
  floats: [],
};

export const DEEP = {
  pieces: PIECES,
  tall: {
    source: [7.4, 15.5, -35], roof: 18.2, pitch: -0.255, fov: 53, low: 0.92,
    still: [['city', -9.6, -18.5, 0.14], ['tower', 7.4, -35, 0], ['aqueduct', -13.5, -45, 0.42, 1.15], ['reef', 18, -21, -0.25], ['kelpwood', 15.5, -43, 0, 1.1], ['kelpwood', -21, -31, 1.3]],
    water: [[-4.6, -28], [3.0, -27.5], [6.5, -26], [11.5, -24], [11, -12], [8.6, 0], [7, 15.5], [-7, 15.5], [-7.8, -4], [-4.0, -8.6], [-3.6, -21]],
    size: [1.42, 0.95], moon: [[-0.42, 1.25], [-0.30, 1.25]], map: [-28, -50, 56, 76], end: [6, 1.2, 0.075],
    head: [-14, -62, 1.35, 9.4], shell: [0, -14, 30, 44],                                 // head: where her neck begins (x, z), her size, how high her eye comes. shell: middle and half width and depth of her back
    attract: { pitch: -0.16, yaw: 0.02, swing: 0.07, fov: 52, see: [[-9, 8, -16], [12.5, 2, -30], [7.4, 18.5, -35], [3, 0, -5], [-5, 0, -5]], water: [-6, -28, 11, -4] },
    boats: [], mist: [[0, -120, 70, 8], [-22, -58, 20, 4], [20, -60, 20, 4], [-2, -34, 10, 1.4]],
  },
  wide: {
    source: [13.5, 15.5, -33], roof: 18.2, pitch: -0.185, fov: 45, low: 0.95, large: { pitch: -0.20, fov: 43.5, low: 0.93 },
    still: [['city', -15.5, -20, 0.28], ['tower', 13.5, -33, -0.1], ['aqueduct', 33, -28, -0.45, 1.1], ['reef', -36, -15, 0.45], ['kelpwood', 25, -36, 0, 1.1], ['kelpwood', -29, -33, 0.7, 1.15], ['aqueduct', -20, -50, 0.30, 1.2], ['reef', 36, -11, -0.6]],
    water: [[-7.0, -27], [4, -28], [16, -25], [22, -15], [21, 0], [17, 12], [-17, 12], [-22, 0], [-21, -9.5], [-9.0, -11.5]],
    show: [[-19.5, 9.0, -28]],
    size: [1.40, 1.0], moon: [[-0.46, 1.05], [-0.34, 1.05]], map: [-42, -50, 84, 76], end: [7, 0.6, 0.075],
    head: [-22, -66, 1.95, 11.0], shell: [0, -14, 48, 46],
    attract: { pitch: -0.13, yaw: -0.09, swing: 0.06, fov: 41, see: [[-8, 6, -22], [21, 2, -30], [13.5, 18.5, -33], [2, 0, -5], [19, 0, -5]], water: [-7, -28, 24, -4] },
    boats: [], mist: [[0, -120, 110, 8], [-40, -50, 24, 4], [44, -54, 26, 4], [0, -40, 14, 1.6]],
  },
};

// Short phones: the tower would take a third of the height, so it is smaller there, and everything one touches is larger (beam: HIGH in plan.js).
DEEP.short = { ...DEEP.tall, pitch: -0.295, fov: 56, beam: 3.5, source: [7.4, 12.71, -35], roof: 15, size: [1.58, 1.04], still: DEEP.tall.still.map((s) => (s[0] === 'tower' ? [...s, 0.82] : s)) };
