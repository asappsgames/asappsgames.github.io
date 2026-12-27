// The festival of lights on the map: same form as the harbour in plan.js (read the explanations there). Plain numbers, used by the game and by the maker.
// rows: where the animals of the procession wait: [x, z, x, how many]. route: their way, [x, z] from its beginning to its end and then round again. march: from: at which corner of the way they join it, head: how many metres behind that corner the head of the dragon
// waits (the dragon lies on the way itself), dragon, gap: metres from one part of it to the next and from one animal to the next, size, speed. near: the eye beside it in the films [x, y, z, yaw, pitch, how long the lens]. strings: ropes with lanterns [x, y, z, x, y, z, how deep they hang, lanterns]. wheel: [x, height of the hub, z, radius]: like a halo behind the stage. airships: [x, y, z, turn, size]. balloons: [x, y, z, size].
// On a phone every world has a place of its own, to be known at one glance: huts and lotus tower on the left, one above the other, the scallop with the wheel in the middle, lighthouse and mountain on the right, a striped balloon in the sky.
const PIECES = {
  isles: { mirror: ['deck_a', 'deck_b', 'deck_c'], other: ['deck_d', 'deck_e'], tree: 'deck_p' }, fore: 'near',
  loose: [['lampions', 1.1, 4.2, 0.9, 0.7, 1, 2], ['kiosk', 1.5, 3.7, 1.5, 0.6, 1, 1], ['bales', 1.3, 1.3, 1.1, 0, 1, 2], ['pots', 1.1, 0.5, 1.1, 0, 2, 4]],                 // few: the feast is round about, the water one plays on stays dark and quiet
  floats: [],
};
export const FESTIVAL = {
  pieces: PIECES,
  tall: {
    source: [7.4, 15.5, -34], roof: 18.4, pitch: -0.325, fov: 50,
    still: [['huts', -13.2, -44, 0.30, 0.80], ['light', 7.4, -34, 0], ['lotus', -14.6, -61, 0.2, 1.22], ['shellstage', -1.4, -55, 0.05, 1.12], ['wheelpier', -1.8, -88, 0], ['barge', 20.6, -64, -0.2, 1.9], ['quay', -27, -44, 0.5]],
    water: [[-5.5, -27.5], [3.2, -27], [6.5, -25.5], [11.5, -24], [11, -12], [8.6, 0], [7, 15.5], [-7, 15.5], [-7.8, -5], [-3.6, -8.4], [-3.8, -21]],
    size: [1.42, 0.95], moon: [[-0.17, 0.10], [-0.17, 0.07]], map: [-28, -50, 56, 76], end: [7, 2.0, 0.06], endFull: [14, 2.0, 0.12], wheel: [-1.8, 15.6, -88, 14.0],
    attract: { pitch: -0.19, yaw: 0.02, swing: 0.07, fov: 46, see: [[-9, 8, -15], [12.5, 2, -30], [7.5, 18.5, -34], [3, 0, -7], [-5, 0, -7]], water: [-7, -28, 11, -7] },
    boats: [], airships: [[15, 28, -76, -0.7, 0.7]], balloons: [[-9.6, 17.5, -58, 2.1], [15.6, 20.5, -66, 1.7]],
    rows: [[-9.4, -38, 0, 6], [-8.6, -42.3, 0.6, 5], [-9.2, -46.6, 0.4, 5]], route: [[40, -56], [6, -48.5], [1.4, -42], [-0.6, -34.2], [-11.5, -34], [-24, -35.5], [-90, -44]], march: { from: 3, dragon: 3.9, gap: 4.7, size: 0.72, speed: 4.2, head: 10.6 }, near: [-3.6, 6.6, -14.5, 0.03, 0.02, 0.76],
    strings: [[7.4, 16.6, -33.2, -14.6, 18.6, -60, 4.4, 18], [-14.6, 17.4, -59.6, -13.4, 7.6, -45, 1.8, 8], [7.4, 16.2, -33, 19.6, 11.4, -63, 2.4, 12], [-11, 5.2, -54, 8, 5.2, -54, 1.2, 8]],
    mist: [[-4, -110, 60, 6], [30, -95, 40, 5], [-34, -84, 34, 4.5], [6, -66, 26, 2.6], [-14, -44, 14, 1.8], [15, -28, 12, 1.4], [-4, -32, 9, 1.0], [3, -12, 8, 0.8], [7, 6.4, 5, 0.6]],
  },
  wide: {
    source: [13.5, 15.5, -32], roof: 18.4, pitch: -0.235, fov: 39,
    still: [['huts', -20, -23, 0.42, 0.92], ['light', 13.5, -32, -0.12], ['lotus', -29.5, -46, 0.3], ['shellstage', -6, -57, 0.1, 1.3], ['wheelpier', -7.4, -92, 0], ['barge', 32, -31, -0.4, 1.15], ['quay', -42, -26, 0.7]],
    water: [[-7, -27], [4, -28], [16, -24], [23, -13], [21, 0], [17, 12], [-17, 12], [-22, 0], [-21, -11], [-8.5, -13]],
    show: [[-20, 8, -22]],
    size: [1.40, 1.0], moon: [[-0.27, 0.085], [-0.27, 0.07]], map: [-42, -50, 84, 76], end: [6, 1.6, 0.04], endFull: [12, 1.6, 0.09], wheel: [-7.4, 16.0, -92, 15.0],
    attract: { pitch: -0.165, yaw: -0.09, swing: 0.06, fov: 37, see: [[-8, 6, -22], [21, 2, -30], [13.5, 18.5, -32], [2, 0, -5], [19, 0, -5]], water: [-7, -28, 24, -4] },
    boats: [], airships: [[8, 27, -84, 0.2, 0.8], [46, 25, -80, -0.6, 0.8]], balloons: [[-20, 19, -62, 2.2], [26, 20, -64, 2.2], [40, 13.5, -58, 1.6]],
    rows: [[-12.4, -38.4, 3.4, 6], [-11, -43, 4.4, 5], [-12.6, -47.6, 3.6, 5]], route: [[64, -56], [12, -49], [5.4, -42], [2.4, -34], [-11, -33.8], [-32, -36], [-120, -46]], march: { from: 3, dragon: 4.3, gap: 5.2, size: 0.82, speed: 5, head: 13 }, near: [-6, 5.6, -13, 0.03, -0.012, 0.9],
    strings: [[13.5, 16.6, -31.2, -29.5, 14.5, -45, 4.4, 18], [-29.5, 13.5, -44.6, -21, 8.4, -24, 1.6, 8], [13.5, 16.2, -31, 32, 6.9, -31, 2.2, 10], [-17, 6.4, -56, 5, 6.4, -56, 1.4, 8]],
    mist: [[-4, -110, 60, 6], [40, -95, 40, 5], [-44, -84, 34, 4.5], [6, -66, 26, 2.6], [-22, -40, 14, 1.8], [28, -34, 14, 1.6], [-4, -31, 12, 1.1], [3, -12, 12, 0.8], [-14, -2, 10, 0.7], [15, 2, 10, 0.7]],
  },
};
// Short phones: the tower would take a third of the height, so it is smaller there, and everything one touches is larger (beam: HIGH in plan.js).
FESTIVAL.short = { ...FESTIVAL.tall, beam: 3.5, source: [7.4, 12.71, -34], roof: 15.2, size: [1.58, 1.04], still: FESTIVAL.tall.still.map((s) => (s[0] === 'light' ? [...s, 0.82] : s)) };
