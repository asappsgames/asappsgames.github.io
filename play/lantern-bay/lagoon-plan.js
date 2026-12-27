// Where everything stands in the lotus lagoon, and how the camera looks at it. Same form as the harbour in plan.js, which explains every entry.
// New here: isles.lamp (what a lotus grows from), skirt (leaves that float round every lotus), giant (the great sleeping flower: x, z, size).
const LAGOON_PIECES = {
  isles: { mirror: ['stage_a', 'stage_b', 'stage_c'], other: ['stage_d', 'stage_e'], lamp: ['plant_a', 'plant_b', 'plant_c'] }, skirt: ['skirt_a', 'skirt_b'], fore: 'fore',
  loose: [['mangrove', 3.0, 5.8, 2.6, 1.0, 2, 4], ['ruin', 1.9, 3.4, 1.4, 0.9, 1, 2], ['leafs', 1.7, 2.0, 1.6, 0, 4, 7], ['blocks', 1.5, 0.9, 1.3, 0, 3, 5], ['pads', 1.7, 0.1, 1.6, 0, 6, 10]],
  floats: [['canoe', 2.4, 1.4, 1.1, 0, 1, 2], ['bowl', 0.6, 0.4, 0.4, 0, 5, 9]],
};

export const LAGOON = {
  pieces: LAGOON_PIECES,
  tall: {
    source: [7.2, 12.2, -33], roof: 17, pitch: -0.325, fov: 50,
    still: [['tower', 7.2, -33, 0], ['steps', -11.4, -16.5, 0.42], ['headland', -23, -30, 0.35], ['headland', 21.5, -23, -0.45], ['mangrove', 14.2, -12.5, 2.2], ['stacks', -19, -62, 0.3], ['stacks', 27, -60, 2.4], ['bigpads', -5.5, -54, 0]],
    giant: [-5.5, -54, 8.6],
    water: [[-5.5, -27.5], [2.4, -27], [5.5, -24.5], [11.5, -22], [10.6, -12], [8.6, 0], [7, 15.5], [-7, 15.5], [-7.8, -5], [-5.0, -9.4], [-4.4, -21]],
    size: [1.42, 0.95], moon: [[-0.10, -0.030], [-0.10, -0.075]], map: [-28, -50, 56, 76], end: [7, 2.2, 0.05],
    attract: { pitch: -0.29, yaw: 0.03, swing: 0.08, fov: 44, see: [[-8.5, 6, -18], [12, 2, -28], [7.2, 16.2, -33], [2, 0, -10], [-4, 0, -10]], water: [-7, -28, 11, -7] },
    boats: [['canoe', -6.6, -5.4, 1.1], ['bowl', 1.8, -26.5, 0], ['bowl', -3.4, -23.5, 1]],
    mist: [[-4, -120, 60, 4], [30, -100, 40, 4], [-34, -84, 34, 3.6], [6, -66, 26, 2.4], [-14, -42, 14, 1.6], [15, -28, 12, 1.4], [-4, -32, 9, 1.0], [3, -12, 8, 0.8], [7, 6.4, 5, 0.6]],
  },
  wide: {
    source: [13.0, 12.2, -31], roof: 17, pitch: -0.240, fov: 39,
    still: [['tower', 13.0, -31, 0.10], ['steps', -17.5, -20.5, 0.36], ['headland', -36, -22, 0.40], ['headland', 33, -19, -0.42], ['mangrove', 23.5, -24.5, 1.2], ['stacks', -22, -66, 0.2], ['stacks', 34, -64, 2.0], ['bigpads', -3.5, -58, 0]],
    giant: [-3.5, -58, 9.2],
    water: [[-10, -27], [4, -28], [14.5, -23.5], [23, -14], [21, 0], [17, 12], [-17, 12], [-22, 0], [-21, -10], [-11.5, -14]],
    show: [[-20.5, 6, -21]],
    size: [1.40, 1.0], moon: [[-0.13, -0.030], [-0.13, -0.075]], map: [-42, -50, 84, 76], end: [6, 1.6, 0.03],
    attract: { pitch: -0.17, yaw: -0.10, swing: 0.07, fov: 36, see: [[-8, 6, -22], [20, 2, -29], [13, 15.9, -31], [2, 0, -5], [19, 0, -5]], water: [-7, -28, 24, -4] },
    boats: [['canoe', -11.6, -9.4, 1.2], ['canoe', 27, -9, 2.0], ['bowl', 9.4, -24.5, 0], ['bowl', 7.2, -25.4, 1]],
    mist: [[-4, -120, 60, 4], [40, -100, 40, 4], [-44, -84, 34, 3.6], [6, -66, 26, 2.4], [-22, -42, 14, 1.6], [28, -36, 14, 1.4], [-4, -32, 12, 1.0], [3, -12, 12, 0.8], [-34, -8, 12, 1.0], [32, -6, 12, 1.0]],
  },
};
{ // short phones: a smaller tower, larger things
  const { tall } = LAGOON; LAGOON.short = { ...tall, source: [7.2, 10.0, -33], roof: 14, size: [1.58, 1.04], still: tall.still.map((s) => (s[0] === 'tower' ? [...s, 0.82] : s)) };
}
