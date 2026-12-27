// r2, Red canyon: a desert highway at 4:25 in the morning. An armoured train races you to a slit in the rock, a horseshoe between hanging walls, a tunnel through the mountain,
// a stone viaduct with a hole in it and the train below, then bends between towers of rock while the first light comes down their sides, until the last bend turns you into the sun.
// This file: the shape of the road, its walls, its light. roads/r2/: land.js (ground), plan.js (what stands where), glsl.js (all shaders), life.js (puts it together, moves it), train.js, dust.js,
// live.js (what the desert does to the race), sounds.js.
import { V3, lin } from '../util.js';
import * as life from './r2/life.js';
import { live } from './r2/live.js';

// the places of the course, in metres
export const AT = { narrows: 1160, kettle: 1490, tunnel: 2050, out: 2430, lip: 3000, land: 3246, touch: 3296, rim: 3400, finish: 6060 }, PLAIN = -6.6, FLOOR = -152;
export const CUT = { from: 1508, to: 1690, side: 1, gap: 1.1, width: 5.9, open: 84, bonus: 1.0 };

const night = {
  uSkyTop: lin('#040817', 0.75), uSkyMid: lin('#0a1130', 0.80), uSkyHor: lin('#1a2852', 0.85), uSkySun: lin('#2a4a6c', 0.95), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0, 0, 0), uCloudAmb: new V3(0, 0, 0),
  uHazeA: lin('#1c2c60', 0.55), uHazeB: lin('#2c2450', 0.50), uAmb: lin('#5a68b8', 0.75), density: 0.00085, height: 60, far: 0.72,
};
const storm = { ...night, uHazeA: lin('#a8663a', 0.24), uHazeB: lin('#8a4a30', 0.22), uAmb: lin('#7a6078', 0.70), density: 0.0082, height: 26, far: 0.08 };
const slit = { ...night, uHazeA: lin('#5a3a4c', 0.26), uHazeB: lin('#7a4630', 0.24), uAmb: lin('#5c60a4', 0.70), density: 0.0034, height: 34, far: 0.15 };
const hole = { ...night, uHazeA: lin('#c87434', 0.16), uHazeB: lin('#b05a28', 0.15), uAmb: lin('#7a5648', 0.50), density: 0.0030, height: 900, far: 0 };
const blue = {
  uSkyTop: lin('#0a1a4c', 0.75), uSkyMid: lin('#1d3a7c', 0.85), uSkyHor: lin('#4a6a9c', 0.80), uSkySun: lin('#ff9a68', 0.62), uSunCol: new V3(0.10, 0.04, 0.02), uCloudLit: new V3(0.9, 0.24, 0.16), uCloudAmb: lin('#3a4a90', 0.45),
  uHazeA: lin('#3a5290', 0.55), uHazeB: lin('#54508c', 0.55), uAmb: lin('#5670bc', 1.0), density: 0.00040, height: 150, far: 0.80,
};
const rose = {
  uSkyTop: lin('#1c3678', 0.85), uSkyMid: lin('#5a62a8', 0.95), uSkyHor: lin('#a07c98', 0.90), uSkySun: lin('#ff9a50', 1.15), uSunCol: new V3(0.5, 0.17, 0.06), uCloudLit: new V3(2.4, 0.70, 0.34), uCloudAmb: lin('#5a5a9c', 0.52),
  uHazeA: lin('#8a6a94', 0.70), uHazeB: lin('#7a6498', 0.66), uAmb: lin('#7478b8', 1.1), density: 0.00034, height: 150, far: 0.95,
};
const gold = {
  uSkyTop: lin('#34589c', 0.95), uSkyMid: lin('#9a86ac', 1.0), uSkyHor: lin('#e09a7c', 1.0), uSkySun: lin('#ffa648', 1.75), uSunCol: new V3(4.2, 1.75, 0.58), uCloudLit: new V3(3.3, 1.25, 0.52), uCloudAmb: lin('#7a70a4', 0.60),
  uHazeA: lin('#c88a78', 0.92), uHazeB: lin('#a87c8c', 0.85), uAmb: lin('#8c84b4', 1.15), density: 0.00036, height: 120, far: 1,
};
const sun = {
  uSkyTop: lin('#4474b8', 1.0), uSkyMid: lin('#a894b8', 1.1), uSkyHor: lin('#f0ac84', 1.1), uSkySun: lin('#ffb04c', 2.0), uSunCol: new V3(5.8, 2.85, 1.05), uCloudLit: new V3(3.8, 1.7, 0.8), uCloudAmb: lin('#8a7cb0', 0.64),
  uHazeA: lin('#dc9478', 1.0), uHazeB: lin('#bc8890', 0.92), uAmb: lin('#988cb8', 1.2), density: 0.00034, height: 130, far: 1,
};

export const road = {
  id: 'r2', seed: 20262, props: 'r2/canyon.bin', skies: ['r2/milky.webp', 'r2/cliff.webp', 'r2/sand.webp', 'r2/dawn.webp'], from: -420, to: 9000, start: 38, finish: AT.finish, loop: { at: 8232, length: 168 },
  // the shape. bends: from, to, 1 / radius (right is +)
  bends: [[240, 500, 1 / 460], [600, 930, -1 / 460], [1190, 1290, 1 / 140], [1320, 1430, -1 / 125], [1490, 1740, 1 / 112], [1790, 1910, -1 / 130], [2120, 2320, -1 / 700], [2500, 2780, -1 / 430], [3480, 3660, 1 / 170], [3710, 3870, -1 / 150], [3920, 4100, 1 / 160], [4190, 4550, 1 / 240], [4840, 5060, -1 / 900], [5100, 5320, 1 / 900]],
  grades: [[-420, 0], [200, 0], [330, 0.030], [470, 0.030], [560, -0.028], [720, -0.028], [800, 0], [1700, 0.004], [1800, 0.026], [2060, 0.026], [2160, 0], [2430, 0], [2900, 0.002], [2945, 0.004], [2986, 0.145], [3002, 0.15], [3010, -0.05], [3240, -0.05], [3260, -0.064], [3330, -0.056], [3430, 0], [3520, 0.008], [3680, 0.008], [3840, -0.006], [4050, 0.008], [4300, 0.002], [4560, 0], [4700, 0], [4840, -0.012], [5100, 0.012], [5400, 0], [9000, 0]],
  widths: [[-420, 10], [1100, 10], [1190, 7.8], [1505, 7.8], [1575, 8.8], [1660, 8.8], [1780, 7.8], [2430, 8], [2940, 8.2], [3000, 8.6], [3246, 10.4], [3440, 9.2], [4500, 9.0], [4700, 9.6], [9000, 9.6]],
  banking: [[AT.tunnel, 1], [AT.tunnel + 2, 0.3], [AT.out, 0.3], [AT.out + 60, 1]],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.15, sharp: [2950, 3250] },
  cuts: [CUT],
  pools: [[560, 5.2, 36, 7], [980, -4.8, 40, 8], [1376, 3.4, 24, 5], [3560, -4.6, 40, 7], [3800, 4.4, 40, 7], [4030, -4.2, 40, 7], [4760, 4.6, 46, 8], [5080, -5.0, 46, 8]],   // here: drifts of sand. They take the grip and slow you down
  pace: [[0, 67], [1080, 67], [1180, 53], [1470, 53], [1500, 50.5], [1730, 51], [1800, 53.5], [1920, 56], [2100, 70], [2450, 76], [2960, 79], [3296, 78], [3460, 66], [3680, 59.5], [4150, 60.5], [4260, 65], [4560, 70], [4760, 77], [9000, 77]],
  sectors: [1920, 3450],
  asphalt: [[-416, AT.lip], [AT.land, 8990]], sides: [{ from: -416, to: -410, step: 6, profile: [[0, -9, 0], [0, -8, 0]] }], boards: [],                                      // walls and rails: land.js
  studsTo: -1e5, windows: [9e5, 9e5], facing: [[0, 6]], show: { s: 100, lat: 0 }, ranges: { halo: 640 },
  dust: [0.62, 0.40, 0.17, 0.02], bed: 'canyon-bed', music: 'music-canyon', splash: 'canyon-drift', live,
  light: {
    looks: [night, storm, slit, hole, blue, rose, gold, sun], keys: [[900, 0], [1090, 1], [1180, 1], [1290, 2], [AT.tunnel - 8, 2], [AT.tunnel + 26, 3], [AT.out - 36, 3], [AT.out + 6, 4], [3060, 4.2], [3500, 5], [4300, 5.35], [4900, 6], [5800, 7]],
    tunnel: [AT.tunnel, AT.out], night: [2600, 4500], dawn: [4350, 5500], sun: { side: 0.03, height: [[2430, -0.035], [4300, -0.004], [4900, 0.018], [AT.finish, 0.056]], rise: 0.026 },
    rain: [[0, 0]], wet: [[0, 0]], exposure: [[0, 1.5], [AT.tunnel - 10, 1.5], [AT.tunnel + 30, 1.3], [AT.out - 40, 1.3], [AT.out + 10, 1.45], [3400, 1.25], [4500, 1.05], [5600, 0.92]],
  },
};
export const build = (plan) => life.build(plan, { AT, CUT, PLAIN, FLOOR, road });
export const { more, alive, uniforms } = life;
