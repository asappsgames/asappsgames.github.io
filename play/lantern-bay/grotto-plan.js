// The Echo grotto on the map: same form as the harbour in plan.js (read the explanations there). Plain numbers, used by the game and by the maker.
// hole: the opening in the back of the roof (x, y, z, half width, half height). vault: height of the roof over the middle, half width and depth of the cave. hang: stalactites placed by hand (x, y of the tip, z, length, thickness).
// drips: where drops fall into the water (x, z). shafts: moonlight from the hole (where it lands x, y, z, half width there; where in the hole it comes through, -1..1; how strong). pools: where moonlight lies on rock and water (x, z, how wide, how strong). All for grotto-roof.js.
// low: spare height goes to the roof (view.js); it also lifts the eye, so things stand clear of each other although we look so flat.
const PIECES = {
  isles: { mirror: ['stump_a', 'stump_b', 'stump_c'], other: ['stump_d', 'stump_e'], tree: 'stump_p' }, fore: 'near',
  loose: [['mites', 3.2, 6.6, 2.6, 1.7, 2, 3], ['needle', 1.8, 5.0, 1.3, 0.8, 2, 4], ['gours', 2.0, 0.4, 1.9, 0, 4, 6], ['cobbles', 1.5, 0.7, 1.4, 0, 3, 5], ['geode', 1.5, 1.3, 1.3, 0, 2, 4], ['nest', 1.2, 0.5, 1.1, 0, 2, 3], ['ferny', 1.4, 1.6, 1.2, 0, 2, 3]],
  floats: [['boat', 1.7, 1.1, 1.2, 0, 1, 2]],
};

export const GROTTO = {
  pieces: PIECES,
  tall: {
    source: [7.4, 15.5, -35], roof: 18.2, pitch: -0.255, fov: 54, low: 0.92,
    still: [['terraces', -11.6, -16.5, 0.10], ['spire', 7.4, -35, 0], ['pillar_a', -21, -50, 0.3], ['pillar_b', 22, -56, -0.4], ['shore', 18, -20.5, -0.2], ['shore', -25, -31, 0.6]],
    water: [[-4.8, -28], [3.0, -27.5], [6.5, -26], [11.5, -24], [11, -12], [8.6, 0], [7, 15.5], [-7, 15.5], [-7.8, -5], [-4.4, -10], [-3.6, -21]],
    size: [1.42, 0.95], moon: [[-0.10, 0.55], [-0.02, 0.62]], map: [-28, -50, 56, 76], end: [6, 0.6, 0.10], endFull: [5, 2.0, 0.185], hole: [-4.5, 28.8, -80, 10.5, 8.2], vault: [46, 46, 62], drips: [[-9.6, -13.2], [2.4, -31.5], [5.4, -31.2], [-3.4, -36], [10.4, -18], [-1.2, -4], [3.2, 6]], pools: [[6.5, -33, 9, 1.15], [-1, -45, 9, 0.8], [-9, -17, 9, 0.45]],
    shafts: [[8.2, 12, -34, 3.2, 0.1, 0.1, 0.95], [5.0, 0, -33, 3.0, -0.3, -0.2, 0.40], [-2.5, 0, -46, 3.6, -0.1, 0.2, 0.55], [1.5, 0, -41, 2.4, 0.4, 0, 0.42], [-9, 3, -20, 3.0, -0.6, 0.3, 0.30]],
    hang: [[-10.5, 24.5, -28, 20, 1.5], [12.8, 25.5, -27, 18, 1.3], [-14, 21, -38, 22, 1.9], [16.5, 22, -44, 20, 1.8], [-7.6, 29.5, -33, 14, 0.9], [9.6, 30.5, -36, 13, 0.8], [13.5, 28, -52, 16, 1.2], [-17, 27, -56, 16, 1.3], [6.2, 34, -46, 9, 0.7], [18, 31, -62, 14, 1.2]],
    attract: { pitch: -0.195, yaw: 0.02, swing: 0.07, fov: 54, see: [[-9, 8, -16], [12.5, 2, -30], [7.4, 18.5, -35], [3, 0, -5], [-5, 0, -5]], water: [-6, -28, 11, -4] },
    boats: [['boat', -5.9, -8.6, 0.5]],
    mist: [[0, -110, 60, 7], [-22, -58, 18, 3.4], [22, -62, 18, 3.4], [2, -44, 16, 2.6], [-4, -31, 9, 1.2], [3, -13, 8, 0.9], [7, 5, 5, 0.7]],
  },
  wide: {
    source: [13.5, 15.5, -33], roof: 18.2, pitch: -0.185, fov: 45, low: 0.95, large: { pitch: -0.20, fov: 43.5, low: 0.93 },
    still: [['terraces', -16, -20, 0.26], ['spire', 13.5, -33, -0.1], ['pillar_a', -33, -46, 0.4], ['pillar_b', 38, -52, -0.5], ['arch', 31.5, -25, -0.45], ['shore', -36.5, -14, 0.5], ['pillar_b', 27, -71, 0.8]],
    water: [[-7.5, -27], [4, -28], [16, -25], [22, -15], [21, 0], [17, 12], [-17, 12], [-22, 0], [-21, -10], [-9.5, -12.5]],
    show: [[-20.5, 8.5, -26]],
    size: [1.40, 1.0], moon: [[-0.14, 0.50], [0.02, 0.56]], map: [-42, -50, 84, 76], end: [7, 0.2, 0.09], endFull: [7, 1.6, 0.125], hole: [-10, 25.5, -80, 17, 9], vault: [44, 82, 62], drips: [[-14.5, -14.6], [8, -30], [11.6, -28.6], [-3, -36], [20, -16], [-4, -2], [12, 5], [-19, 4]], pools: [[12.5, -31, 10, 1.15], [-6, -44, 12, 0.8], [-13, -20, 10, 0.5]],
    shafts: [[14.2, 12, -32, 3.4, 0.4, 0.1, 0.95], [10.5, 0, -30, 3.2, 0.1, -0.2, 0.40], [-2, 0, -46, 4.4, 0, 0.2, 0.55], [4, 0, -40, 3.0, 0.5, 0, 0.42], [-14, 4, -24, 3.4, -0.6, 0.2, 0.42], [-24, 2, -40, 3.6, -0.8, 0, 0.28]],
    hang: [[-27, 18, -26, 24, 1.9], [30, 17, -24, 24, 1.8], [-20.5, 22.5, -31, 20, 1.3], [24, 22, -31, 19, 1.2], [36, 20, -42, 22, 2.2], [-39, 19, -44, 22, 2.1], [18.5, 25, -44, 16, 1.1], [28, 25, -56, 16, 1.4], [44, 22, -58, 18, 1.8], [-46, 23, -58, 18, 1.7], [24, 27, -50, 13, 0.9]],
    attract: { pitch: -0.135, yaw: -0.09, swing: 0.06, fov: 42, see: [[-8, 6, -22], [21, 2, -30], [13.5, 18.5, -33], [2, 0, -5], [19, 0, -5]], water: [-7, -28, 24, -4] },
    boats: [['boat', -9.4, -12.6, 0.8]],
    mist: [[0, -110, 100, 7], [-36, -50, 22, 3.2], [40, -52, 24, 3.4], [6, -46, 22, 2.8], [-4, -31, 12, 1.2], [6, -13, 12, 0.9], [-14, -2, 10, 0.8], [18, 2, 9, 0.8]],
  },
};

// Short phones: the tower would take a third of the height, so it is smaller there, and everything one touches is larger (beam: HIGH in plan.js).
GROTTO.short = { ...GROTTO.tall, pitch: -0.295, fov: 56, beam: 3.5, source: [7.4, 12.71, -35], roof: 15, size: [1.58, 1.04], still: GROTTO.tall.still.map((s) => (s[0] === 'spire' ? [...s, 0.82] : s)) };
