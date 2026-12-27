// Where everything hangs in the sky harbour, and how the camera looks at it. Same form as the harbour in plan.js, which explains every entry. "Water" is open air here: y = 0 is only the
// height that everything is measured from, the clouds lie at SEA.
// New here: endFull (how the camera draws back in the long finish: here it climbs and looks down), boats may have a height and a size: [model, x, z, turn, y, size]. ROTORS, VANES: where wind wheels sit on a model: [x, y, z, turn, size].
export const SEA = -6.4;

export const ROTORS = { mill: [[0, 5.0, 1.12, 0, 1]], tower: [[-1.55, 9.0, 0.95, -0.42, 0.62]], town: [[4.6, 7.32, -1.10, 0.25, 1.08]] };
/** Whatever is pointed, where the cold fire of the night tide sits (sky-night.js): [x, y, z] on the model. */
export const TIPS = { tower: [[0.02, 17.9, -0.39]], town: [[4.6, 8.05, -1.7], [-2.14, 7.6, -2.42], [1.32, 6.6, 1.69], [-5.02, 6.08, -0.29]], mill: [[0, 6.0, 0]], mast: [[0, 4.02, 0]], arch: [[0.15, 3.24, -0.18]] };
export const VANES = { vanes: [[-0.75, 1.75, 0.10, 0.15, 1], [0.05, 2.25, -0.25, 0, 1.25], [0.80, 1.60, 0.20, -0.2, 0.9]] };

const SKY_PIECES = {
  isles: { mirror: ['hover_a', 'hover_b', 'hover_c'], other: ['hover_d', 'hover_e'] }, fore: 'fore',
  loose: [['mill', 3.4, 7.2, 2.6, 1.2, 1, 2], ['orchard', 3.1, 5.6, 2.6, 1.3, 1, 2], ['mast', 1.9, 4.0, 1.4, 0.3, 1, 2], ['arch', 2.2, 3.1, 1.7, 1.2, 1, 1], ['vanes', 1.9, 2.4, 1.5, 0.2, 2, 3], ['crag_a', 1.6, 1.2, 1.3, 0, 2, 5], ['crag_b', 1.6, 0.6, 1.3, 0, 3, 5]],
  floats: [['airship', 2.7, 2.3, 1.1, 0, 1, 2], ['skiff', 2.1, 2.1, 0.9, 0, 1, 2]],
};

export const SKY = {
  pieces: SKY_PIECES,
  tall: {
    source: [7.2, 14.0, -33.4], roof: 19, pitch: -0.325, fov: 50,
    still: [['tower', 7.2, -33, 0], ['town', -11.8, -17.5, 0.22], ['headland', -24, -34, 0.35], ['headland', 22.5, -24, -0.50], ['stacks', -17, -70, 0.2], ['stacks', 26, -66, 2.6], ['mill', 15.4, -12.8, -0.3]],
    water: [[-5.5, -27.5], [1.6, -27], [4.4, -25.5], [11.0, -23.5], [10.8, -12], [8.6, 0], [7, 15.5], [-7, 15.5], [-7.8, -4], [-4.6, -8.2], [-4.4, -21]],
    size: [1.42, 0.95], moon: [[-0.115, -0.030], [-0.115, -0.012]], map: [-28, -50, 56, 76], end: [7, 3.0, -0.02], endFull: [17, 12, -0.035],
    attract: { pitch: -0.21, yaw: 0.03, swing: 0.08, fov: 44, see: [[-9, 8, -16], [12.5, 2, -30], [7.2, 18.4, -33.4], [3, 0, -8], [-5, 0, -8]], water: [-7, -28, 11, -7] },
    boats: [['airship', -8.0, -9.0, 0.6, 2.0, 1.25], ['skiff', -13.8, -8.2, -0.5, 1.6, 1.2], ['airship', 2.7, -29.6, 1.0, 4.6, 1.1]],
    mist: [[0, -400, 1, 0.1]],
  },
  wide: {
    source: [13.2, 14.0, -31.4], roof: 19, pitch: -0.240, fov: 39,
    still: [['tower', 13.2, -31, -0.08], ['town', -17.0, -21.5, 0.26], ['headland', -38.5, -25, 0.42], ['headland', 35, -20, -0.42], ['stacks', -14, -76, 0.1], ['stacks', 42, -68, 2.4], ['mill', 24.8, -25.5, -0.35]],
    water: [[-9, -27], [4, -28], [13.0, -24.5], [22.5, -15], [21, 0], [17, 12], [-17, 12], [-22, 0], [-21, -9.5], [-9.5, -12.5]],
    show: [[-20.5, 7, -22]],
    size: [1.40, 1.0], moon: [[-0.16, -0.030], [-0.16, -0.012]], map: [-42, -50, 84, 76], end: [6, 2.2, -0.01], endFull: [13, 10, -0.045],
    attract: { pitch: -0.17, yaw: -0.10, swing: 0.07, fov: 36, see: [[-8, 6, -22], [21, 2, -30], [13.2, 18.4, -31.4], [2, 0, -5], [19, 0, -5]], water: [-7, -28, 24, -4] },
    boats: [['airship', -13.2, -12.4, 0.5, 2.0, 1.3], ['skiff', -19.2, -11.6, -0.5, 1.6, 1.25], ['airship', 8.0, -29.0, 0.9, 4.6, 1.15], ['skiff', 29.5, -11, 2.2, 0.6, 1.1]],
    mist: [[0, -400, 1, 0.1]],
  },
};
{ // short phones: a smaller tower, larger things (HIGH in plan.js, which imports this file)
  const { tall } = SKY; SKY.short = { ...tall, beam: 3.5, source: [7.2, 11.48, -33.33], roof: 16, size: [1.58, 1.04], still: tall.still.map((s) => (s[0] === 'tower' ? [...s, 0.82] : s)) };
}
