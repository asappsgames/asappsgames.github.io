// r5, Northern lake: the night the northern lights came down. Out of a fishing village onto black ice, past the bell tower of a drowned village whose lamps still burn below you, through the cleft of a glacier and
// a cave of blue light, over the great ice that breaks behind you, up a slab that lifts itself, through curtains of light, and into a cold blue morning whose sun wears a ring.
// This file: light and air. roads/r5/: shape.js (course, crack, rules), plan.js (what stands where, banks, cave), glsl.js (all shaders), life.js (puts it together, moves it), sounds.js.
import { V3, lin } from '../util.js';
import { AT, CUT, SHAPE, RULES, live } from './r5/shape.js';
import * as life from './r5/life.js';
import { PROP } from './r5/glsl.js';

const none = new V3(), night = {
  uSkyTop: lin('#050b24', 0.75), uSkyMid: lin('#0a1a40', 0.80), uSkyHor: lin('#143058', 0.80), uSkySun: lin('#16405c', 0.85), uSunCol: none, uCloudLit: none, uCloudAmb: none,
  uHazeA: lin('#1c4a78', 0.50), uHazeB: lin('#33407c', 0.46), uAmb: lin('#4a68b0', 0.34), density: 0.00125, height: 42, far: 0.62,
};
const village = { ...night, uHazeA: lin('#3a4a72', 0.50), uHazeB: lin('#5a4a5c', 0.42), uAmb: lin('#5468a8', 0.42), density: 0.0022, height: 30, far: 0.42 }, front = { ...night, uHazeA: lin('#1c5c98', 0.52), uHazeB: lin('#2a4c98', 0.50), uAmb: lin('#4a78c0', 0.36), density: 0.0021, height: 34, far: 0.35 };
const cave = { ...night, uHazeA: lin('#1c86b8', 0.34), uHazeB: lin('#4a58c0', 0.32), uAmb: lin('#2c78a8', 0.42), density: 0.0026, height: 900, far: 0 };
const wide = { ...night, uSkyTop: lin('#040920', 0.70), uSkyMid: lin('#08163a', 0.76), uSkyHor: lin('#10305a', 0.80), uHazeA: lin('#17506c', 0.46), uHazeB: lin('#34387c', 0.44), density: 0.00080, height: 36, far: 0.70 };
const blue = {
  uSkyTop: lin('#0c2660', 0.80), uSkyMid: lin('#1c4c94', 0.88), uSkyHor: lin('#4a86b8', 0.86), uSkySun: lin('#8fc0dc', 0.80), uSunCol: new V3(0.08, 0.06, 0.05), uCloudLit: lin('#e8b4c0', 0.7), uCloudAmb: lin('#4a6ab0', 0.4),
  uHazeA: lin('#3a74a8', 0.56), uHazeB: lin('#4a6cac', 0.54), uAmb: lin('#5c8ccc', 0.92), density: 0.00085, height: 40, far: 0.80,
};
const rose = {
  uSkyTop: lin('#1f4c98', 0.92), uSkyMid: lin('#5c8cc4', 0.98), uSkyHor: lin('#c4b4c8', 0.94), uSkySun: lin('#ffd0b4', 1.05), uSunCol: new V3(0.9, 0.50, 0.32), uCloudLit: lin('#ffb8b0', 1.5), uCloudAmb: lin('#7088c0', 0.5),
  uHazeA: lin('#9aa8c8', 0.80), uHazeB: lin('#8c9cc8', 0.76), uAmb: lin('#84a4d8', 1.05), density: 0.00075, height: 34, far: 0.95,
};
const day = {
  uSkyTop: lin('#2f68b4', 1.0), uSkyMid: lin('#84b8e0', 1.08), uSkyHor: lin('#f0dcd4', 1.08), uSkySun: lin('#ffdcac', 1.6), uSunCol: new V3(4.6, 3.2, 1.95), uCloudLit: lin('#ffd8c4', 2.2), uCloudAmb: lin('#90a8d4', 0.6),
  uHazeA: lin('#d8ccd4', 1.0), uHazeB: lin('#b8c4dc', 0.96), uAmb: lin('#9cb8e0', 1.12), density: 0.00070, height: 30, far: 1,
};

export const road = {
  id: 'r5', seed: 20265, surface: 'ice', props: 'r5/lake.bin', skies: ['r5/ice.webp', 'r5/deep.webp'], ...SHAPE, ...RULES, live,
  asphalt: [[-376, AT.lip], [AT.land, AT.end - 6]], sides: [{ from: -376, to: -370, step: 6, profile: [[0, -9, 0], [0, -8, 0]] }], boards: [],                                                          // banks and walls: r5/plan.js
  studsTo: -1e5, windows: [9e5, 9e5], facing: [[0, 6], [AT.front, 6], [AT.front + 40, 2.5], [AT.cave, 1.4], [AT.out, 1.4], [AT.out + 20, 9]], show: { s: 128, lat: 0.4 }, attract: { s: 118, lat: -1.6 },
  ranges: { cabin: 620, boathouse: 620, rack: 170, boat: 420, lamp: 460, tower: 1100, ridgeroof: 420, tent: 640, twig: 460, flag: 380, sled: 160, snowman: 150, ridgeA: 620, ridgeB: 560, seracA: 760, seracB: 760, seracC: 760, mouth: 1500, isleA: 1500, isleB: 900, pine: 1100, pineB: 1000, floe: 900, arch: 1800, startgate: 700, nose: 420, sign: 420, icelamp: 420, halo: 640 },
  weather: { fall: 0.5, width: 1.6, round: true, tint: [0.85, 1.0, 1.15] }, dust: [0.60, 0.68, 0.80, 0.8], bed: 'lake-bed', music: 'music-r5', splash: 'lake-slip',
  light: {
    looks: [village, night, front, cave, wide, blue, rose, day], keys: [[190, 0], [380, 1], [1480, 1], [1640, 2], [AT.cave - 14, 2], [AT.cave + 26, 3], [AT.out - 36, 3], [AT.out + 10, 4], [3640, 4], [3960, 4.45], [4300, 5], [4860, 6], [5300, 6.5], [5900, 7]],
    tunnel: [AT.cave, AT.out], night: [4000, 4900], dawn: [4700, 5800], sun: { side: 0.045, height: [[4600, -0.03], [5000, 0.004], [5300, 0.030], [AT.finish, 0.072]], rise: 0.035 },
    rain: [[190, 0.30], [330, 0.12], [2150, 0.10], [AT.cave, 0], [AT.out, 0], [2900, 0.10], [4000, 0.12], [5000, 0.55]], wet: [[0, 1]], exposure: [[0, 1.62], [AT.cave - 10, 1.62], [AT.cave + 30, 1.30], [AT.out - 40, 1.30], [AT.out + 10, 1.62], [3950, 1.5], [4500, 1.28], [5200, 1.02], [5900, 0.90]],
  },
};
export { PROP };
export const { build, more, alive, uniforms } = life;
