// r7b, the second side of Old town: the night of lanterns. From the end of the mole towards the lit town, along the boats, up the great stairway (this time one has to climb it), over the roofs with the harbour below,
// a leap across the market in full light while hundreds of paper lanterns rise, round the church square, through the covered passage and the needle's eye, and up the street of the palaces, where the sun stands in the gate.
// The same models, shaders and pictures as r7; a course, a plan, light and rules of its own. roads/r7b/: shape.js (numbers), plan.js (what stands where), town.js (hill, hollow, hills), live.js (rules), script.js (light, lanterns, sounds along the way).
import * as life from './r7/life.js';
import { STEP } from './r7/live.js';
import { AT, BENDS, GRADES, WIDTHS, PACE, POOLS, CUT, LOOP, TO, TOP, SECTORS } from './r7b/shape.js';
import { live } from './r7b/live.js';
import { fill } from './r7b/plan.js';
import { SCRIPT, FIRE, LOOKS, KEYS, shows, walls, rough, hear, more as extra, frame } from './r7b/script.js';

export const road = {
  id: 'r7b', seed: 71717, props: ['r7/town.bin', 'r7/night.bin'], skies: ['r7/cobble.webp', 'r7/slab.webp', 'r7/wall.webp', 'r7/sky.webp'], from: -420, to: TO, start: 38, finish: AT.finish, loop: LOOP, y0: TOP, bends: BENDS, grades: GRADES, widths: WIDTHS, pace: PACE, pools: POOLS, cuts: [CUT],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.125, sharp: [AT.lip - 50, AT.land + 6] }, banking: [[0, 0.3], [AT.quay3, 0.3], [AT.nets, 0.6], [AT.arch, 0.6], [AT.gate, 1]], sectors: SECTORS, surface: 'stone',
  asphalt: [[-416, AT.lip], [AT.land, TO - 10]], sides: [{ from: -416, to: -410, step: 6, profile: [[0, -9, 0], [0, -8, 0]] }], boards: [], studsTo: -1e5, windows: [0, AT.arch], facing: [[0, 5]], show: { s: 92, lat: 0 }, ranges: { halo: 420 },
  dust: [0.42, 0.36, 0.28, 0.01], mist: 0.4, tail: 0.05, bed: 'r7-bed', music: 'music-r7', splash: 'r7-splash', sounds: ['r7', 'r7b'], live,
  light: {
    looks: LOOKS, keys: KEYS, tunnel: [AT.tunnel, AT.out], night: [AT.roofs3, AT.under + 40], dawn: [AT.quietTurn, AT.arch + 160], sun: { side: -0.06, height: [[AT.quiet, -0.03], [AT.palace, 0.022], [AT.palace + 120, 0.040], [AT.arch, 0.046], [AT.gate + 150, 0.040], [AT.finish, 0.070]], rise: 0.03 }, moon: { heading: -0.20, up: 0.30 },
    rain: [[0, 0]], wet: [[0, 0]], exposure: [[0, 1.5], [AT.top, 1.5], [AT.ramp, 1.4], [AT.square, 1.35], [AT.tunnel + 20, 1.35], [AT.out - 30, 1.35], [AT.out + 10, 1.4], [AT.quiet, 1.35], [AT.palace + 40, 1.12], [AT.arch, 0.98], [AT.gate + 120, 0.92], [AT.finish, 0.86]],
  },
};
const zones = {
  up: true, band: AT.arch, slabs: [[-420, AT.quay3Turn + 6], [AT.stairs - 14, AT.stairs + 6], [AT.top - 14, AT.top + 6], [AT.ramp + 24, AT.lip + 2], [AT.land - 2, AT.porch + 16], [AT.palace + 12, TO]], stairs: [AT.stairs + 6, AT.top - 8], step: STEP, start: 38, finish: AT.finish, pools: POOLS, quay: -1000, ramp: [AT.lip - 34, AT.lip + 1], roof: [CUT.from, CUT.to, CUT.side],
};
export const build = (plan) => life.build(plan, road, { AT, CUT, fill, script: SCRIPT, fire: FIRE, stairs: [AT.stairs + 6, AT.top - 8], shafts: AT.quiet, shore: AT.quay + 60, zones, shows, walls, rough, hear, more: extra, frame });
export const { more, alive, uniforms } = life;
