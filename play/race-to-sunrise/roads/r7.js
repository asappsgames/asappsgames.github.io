// r7, Old town: twenty to six in a town of stone above the sea. From the gate down through lanes where one hardly fits, under arches and washing, round the market, through a covered passage onto the church square:
// the bell strikes, two hundred doves go up, the street ends at a terrace, and the car leaps over the roofs into the first sun. Then down the great stairway and along the harbour, out onto the mole.
// This file: light and numbers. roads/r7/: shape.js (streets as numbers), live.js (rules and shaking), mason.js (houses), town.js (squares, terraces, lower town, capes), plan.js (what stands where), glsl.js (all shaders), life.js (puts it together, moves it), sounds.js.
import { V3, lin } from '../util.js';
import * as life from './r7/life.js';
import { AT, BENDS, GRADES, WIDTHS, PACE, POOLS, CUT, LOOP, TO, TOP } from './r7/shape.js';
import { live } from './r7/live.js';

const night = {
  uSkyTop: lin('#060a1e', 0.8), uSkyMid: lin('#0e1838', 0.85), uSkyHor: lin('#20305c', 0.9), uSkySun: lin('#34507c', 0.95), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0, 0, 0), uCloudAmb: lin('#1a2446', 0.3),
  uHazeA: lin('#22306a', 0.55), uHazeB: lin('#3a2a50', 0.5), uAmb: lin('#4a5cac', 0.62), density: 0.0016, height: 60, far: 0.55,
};
const lane = { ...night, uHazeA: lin('#3a3660', 0.42), uHazeB: lin('#5a3c3c', 0.36), uAmb: lin('#5058a0', 0.58), density: 0.0036, height: 30, far: 0.12 };
const early = { ...lane, uSkyTop: lin('#0d1840', 0.85), uSkyMid: lin('#20346e', 0.9), uSkyHor: lin('#44609a', 0.9), uSkySun: lin('#7c7a9c', 0.95), uAmb: lin('#5a6ab4', 0.74), uCloudAmb: lin('#2c3a70', 0.4) };
const under = { ...lane, uHazeA: lin('#a06a34', 0.14), uHazeB: lin('#8a5228', 0.13), uAmb: lin('#6a5650', 0.36), density: 0.003, height: 900, far: 0 };
const rose = {
  uSkyTop: lin('#24407e', 0.95), uSkyMid: lin('#6e74b4', 1.0), uSkyHor: lin('#c08aa0', 0.98), uSkySun: lin('#ffa060', 1.35), uSunCol: new V3(0.9, 0.32, 0.12), uCloudLit: new V3(2.6, 0.84, 0.42), uCloudAmb: lin('#6a68a8', 0.62),
  uHazeA: lin('#a07c9c', 0.72), uHazeB: lin('#8c74a0', 0.68), uAmb: lin('#8088c4', 1.16), density: 0.0009, height: 90, far: 0.85,
};
const first = {
  uSkyTop: lin('#3a64ac', 1.0), uSkyMid: lin('#98a0cc', 1.05), uSkyHor: lin('#f0b08c', 1.05), uSkySun: lin('#ffb052', 1.9), uSunCol: new V3(4.6, 2.0, 0.66), uCloudLit: new V3(3.5, 1.4, 0.62), uCloudAmb: lin('#8a86b8', 0.7),
  uHazeA: lin('#dca088', 0.95), uHazeB: lin('#c09498', 0.88), uAmb: lin('#8e92c4', 1.12), density: 0.00042, height: 120, far: 1,
};
const gold = {
  uSkyTop: lin('#3f78c0', 1.0), uSkyMid: lin('#9ab0d8', 1.02), uSkyHor: lin('#f0b884', 1.02), uSkySun: lin('#ffac48', 1.75), uSunCol: new V3(5.0, 2.35, 0.80), uCloudLit: new V3(3.7, 1.65, 0.74), uCloudAmb: lin('#a09cc0', 0.75),
  uHazeA: lin('#e0a47c', 0.86), uHazeB: lin('#c49a90', 0.82), uAmb: lin('#989cc8', 1.12), density: 0.00040, height: 120, far: 1,
};

export const road = {
  id: 'r7', seed: 70707, props: 'r7/town.bin', skies: ['r7/cobble.webp', 'r7/slab.webp', 'r7/wall.webp', 'r7/sky.webp'], from: -420, to: TO, start: 38, finish: AT.finish, loop: LOOP, y0: TOP, bends: BENDS, grades: GRADES, widths: WIDTHS, pace: PACE, pools: POOLS, cuts: [CUT],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.12, sharp: [AT.lip - 50, AT.land + 6] }, banking: [[0, 0.6], [AT.quay, 0.6], [AT.mole, 0.3]], sectors: [AT.quiet, AT.touch], surface: 'stone',
  asphalt: [[-416, AT.lip], [AT.land, TO - 10]], sides: [{ from: -416, to: -410, step: 6, profile: [[0, -9, 0], [0, -8, 0]] }], boards: [], studsTo: -1e5, windows: [0, AT.alley], facing: [[0, 5]], show: { s: 92, lat: 0 }, ranges: {},
  dust: [0.42, 0.36, 0.28, 0.01], mist: 0.45, tail: 0.05, bed: 'r7-bed', music: 'music-r7', splash: 'r7-splash', live,
  light: {
    looks: [night, lane, early, under, rose, first, gold], keys: [[0, 0], [100, 0], [260, 1], [AT.portico, 1.2], [AT.needle, 2], [AT.tunnel - 4, 2], [AT.tunnel + 26, 3], [AT.out - 44, 3], [AT.out + 6, 4], [AT.alley, 4.25], [AT.lip, 4.6], [AT.touch, 5], [AT.foot, 5.2], [AT.quay, 5.6], [AT.mole + 100, 6]],
    tunnel: [AT.tunnel, AT.out], night: [AT.tunnel - 60, AT.out - 20], dawn: [AT.square, AT.quay], sun: { side: -0.10, height: [[AT.square, -0.03], [AT.lip, -0.010], [AT.touch, 0.022], [AT.quay, 0.05], [AT.finish, 0.075]], rise: 0.03 }, moon: { heading: 3.2, up: 0.125 },
    rain: [[0, 0]], wet: [[0, 0]], exposure: [[0, 1.5], [AT.needle, 1.5], [AT.tunnel + 20, 1.35], [AT.out - 30, 1.35], [AT.out + 10, 1.4], [AT.lip, 1.15], [AT.touch + 20, 0.98], [AT.foot - 20, 1.0], [AT.foot + 40, 1.12], [AT.quay, 0.95], [AT.finish, 0.86]],
  },
};
export const build = (plan) => life.build(plan, road);
export const { more, alive, uniforms } = life;
