// Where the still land of each bay stands, how the camera looks at it, and where puzzles may stand. Plain numbers, shared by game and maker.
// Every bay is laid out twice: `tall` for upright screens, `wide` for the rest. `short` (optional) changes some numbers of `tall` for phones whose browser
// leaves little height (that is most of them): a smaller tower and larger things. Puzzles stand where they stand in `tall`. x to the right, z towards the viewer, water at y = 0.
//
// show: more places that must be in the picture. source: the light in the tower. still: [model, x, z, turn, size]. pitch, fov (degrees, upright): how the camera looks; view.js finds its place.
// water: outline of the water where a puzzle may stand. size: how large things are, far and near. moon: where it stands in the sky for the first and for the last puzzle; never in the upper middle, where the lamps of the puzzle are counted.
// attract: the slow shot behind the menus: what it must show, and the water (x, z to x, z) for its arrangement.
// map: the part seen from above by the light and ripple maps (x, z, width, depth). mist: banks (x, z, half width, height). whale: where it comes up.
import { LAGOON } from './lagoon-plan.js';
import { emberPlan } from './ember-plan.js';

import { SOUND } from './frozen-plan.js';
import { SKY } from './sky-plan.js';
import { DEEP } from './deep-plan.js';
import { GARDEN } from './garden-plan.js';
import { FESTIVAL } from './festival-plan.js';
import { GROTTO } from './grotto-plan.js';
export const BEAM = 3, HIGH = 3.5;                                                  // height of every beam above the water; HIGH where things are larger (short phones, small puzzles on wide screens)

// pieces: what dress.js puts round a puzzle in this bay. isles: models under mirrors, under other things, and one with a tree at its left.
//   loose: [model, room it needs on the water, height, half its width in the picture, how far it stops light at beam height, how many on tall, on wide]; high ones frame the picture.
//   floats: the same, and they rock on the water. fore: heavy piece for the two lower corners.
const HARBOUR_PIECES = {
  isles: { mirror: ['isle_a', 'isle_b', 'isle_c'], other: ['isle_d', 'isle_e'], tree: 'isle_p' }, fore: 'fore',
  loose: [['knoll', 3.6, 6.4, 3.2, 1.9, 2, 3], ['stack', 1.9, 5.2, 1.6, 1.0, 3, 4], ['rocks_a', 1.7, 1.3, 1.6, 0, 5, 7], ['rocks_b', 1.5, 0.8, 1.5, 0, 4, 6], ['lilies', 1.3, 0.1, 1.2, 0, 5, 7],
    ['ruin', 2.6, 2.4, 2.1, 0, 1, 1], ['posts', 2.4, 1.7, 2.1, 0, 1, 2], ['wreck', 1.7, 1.1, 1.4, 0, 1, 1], ['heron', 1.2, 1.7, 0.8, 0, 1, 2]],
  floats: [['cutter', 2.4, 3.6, 1.4, 0.3, 1, 2], ['rowboat', 1.7, 1.1, 1.2, 0, 2, 3], ['buoy', 0.9, 1.0, 0.5, 0, 2, 3]],
};

export const PLANS = {
  harbour: {
    pieces: HARBOUR_PIECES,
    tall: {
      source: [7.5, 15.5, -34], roof: 18.4, pitch: -0.325, fov: 50,
      still: [['village', -11.6, -14.4, 0.04], ['light', 7.5, -34, 0], ['stacks', -17.5, -47, 0], ['stacks', 21, -46, 2.2], ['knoll', 15.5, -17, 0.4], ['headland', 27, -28, -0.5], ['headland', -26, -30, 0.4]],
      water: [[-5.5, -27.5], [3.2, -27], [6.5, -25.5], [11.5, -24], [11, -12], [8.6, 0], [7, 15.5], [-7, 15.5], [-7.8, -5], [-3.2, -8.4], [-3.4, -21]],
      size: [1.42, 0.95], moon: [[-0.128, 0.026], [-0.110, 0.050]], map: [-28, -50, 56, 76], whale: [1.6, -46], end: [7, 2.2, 0.05],
      attract: { pitch: -0.20, yaw: 0.03, swing: 0.08, fov: 44, see: [[-9, 8, -15], [12.5, 2, -30], [7.5, 18.5, -34], [3, 0, -7], [-5, 0, -7]], water: [-7, -28, 11, -7] },
      boats: [['cutter', -7.4, -4.6, 1.45], ['rowboat', -11.6, -4.6, 0.3], ['rowboat', 3.9, -25.6, 1.1]],
      mist: [[-4, -110, 60, 6], [30, -95, 40, 5], [-34, -84, 34, 4.5], [6, -62, 26, 3], [-14, -40, 14, 2], [15, -26, 12, 1.8], [-4, -30.5, 9, 1.2], [3, -12, 8, 1.1], [-3, -1.6, 6.5, 0.9], [7, 6.4, 5, 0.8], [-6, 11.4, 4, 0.7]],
    },
    wide: {
      source: [13.5, 15.5, -32], roof: 18.4, pitch: -0.240, fov: 39,
      still: [['village', -15.5, -21, 0.26], ['light', 13.5, -32, -0.12], ['headland', -37, -20, 0.42], ['archland', 34, -17, -0.35], ['stacks', -13, -58, 0], ['stacks', 40, -52, 2.0], ['knoll', 24.5, -26, 0.8],
        ['knoll', -25.3, -25.6, 2.3, 1.34], ['knoll', -23.6, -18.6, 5.0, 1.04], ['knoll', -21.7, -12.4, 0.5, 0.84], ['stack', -20.7, -7.9, 1.1, 0.95]],                       // the village ends in a cut there: it stands at the foot of a hill

      water: [[-7, -27], [4, -28], [16, -24], [23, -13], [21, 0], [17, 12], [-17, 12], [-22, 0], [-21, -11], [-8.5, -13]],
      show: [[-19.5, 7, -21]],
      size: [1.40, 1.0], moon: [[-0.36, 0.030], [-0.140, 0.048]], map: [-42, -50, 84, 76], whale: [5, -45], end: [6, 1.6, 0.03],
      attract: { pitch: -0.17, yaw: -0.10, swing: 0.07, fov: 36, see: [[-8, 6, -22], [21, 2, -30], [13.5, 18.5, -32], [2, 0, -5], [19, 0, -5]], water: [-7, -28, 24, -4] },
      boats: [['cutter', -10.4, -11.4, 1.2], ['rowboat', -15.4, -10.4, 0.5], ['rowboat', 9.6, -24.2, 1.0], ['cutter', -29, -13, 2.2]],
      mist: [[-4, -110, 60, 6], [40, -95, 40, 5], [-44, -84, 34, 4.5], [6, -62, 26, 3], [-22, -40, 14, 2], [28, -34, 14, 1.8], [-4, -30.5, 12, 1.3], [3, -12, 12, 1.1], [-14, -2, 10, 0.9], [15, 2, 10, 0.9], [-34, -8, 12, 1.4], [32, -6, 12, 1.4]],
    },
  },
};

{ // short phones: the tower takes a third of the height, so it is smaller there, and everything one touches is larger
  const { tall } = PLANS.harbour; PLANS.harbour.short = { ...tall, beam: HIGH, source: [7.5, 12.7, -34], roof: 15.1, size: [1.58, 1.04], still: tall.still.map((s) => (s[0] === 'light' ? [...s, 0.82] : s)) };
}

PLANS.sound = SOUND;
PLANS.lagoon = LAGOON;
PLANS.isle = emberPlan;
PLANS.sky = SKY;
PLANS.deep = DEEP;
PLANS.garden = GARDEN;
PLANS.festival = FESTIVAL;
PLANS.grotto = GROTTO;

/** The numbers for a bay on one kind of screen: 'tall', 'short' or 'wide'. */
export const planOf = (place, kind) => PLANS[place][kind] || PLANS[place].tall;
