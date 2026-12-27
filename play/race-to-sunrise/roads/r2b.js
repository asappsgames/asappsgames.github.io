// r2b, the second side of Red canyon: the way home. It starts by night under the great arch, winds between towers of rock that only the headlights find, leaps over the gorge through a gate of stone, and runs through tunnel and horseshoe
// into the slit in the rock. There, at the very end, stands the sun. Outside the train runs beside the road: whoever dares drives over its flat wagons. The last stop is the finish.
// The same models, shaders and pictures as r2; a course, light script and rules of its own. roads/r2b/: shape.js (numbers), plan.js (what stands where), land.js (ground, cutting), train.js (the train one can drive on), live.js (rules), script.js (light and sounds along the way).
import * as THREE from 'three';
import { V3, lin } from '../util.js';
import * as life from './r2/life.js';
import { AT, CUT, BENDS, GRADES, WIDTHS, PACE, POOLS, DEVILS, SECTORS, LOOP, TO, PLAIN, FLOOR } from './r2b/shape.js';
import { live } from './r2b/live.js';
import { fill } from './r2b/plan.js';
import { landMesh } from './r2b/land.js';
import { TrainB, SET } from './r2b/train.js';
import { SCRIPT, FIRE, LOOKS, KEYS, shows, hear, roadGeometry } from './r2b/script.js';

export const road = {
  id: 'r2b', seed: 30271, props: ['r2/canyon.bin', 'r2/deck.bin'], skies: ['r2/milky.webp', 'r2/cliff.webp', 'r2/sand.webp', 'r2/dawn.webp'], from: -420, to: TO, start: 38, finish: AT.finish, loop: LOOP, bends: BENDS, grades: GRADES, widths: WIDTHS, pace: PACE, pools: POOLS, cuts: [CUT],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.15, sharp: [AT.lip - 50, AT.land + 4] }, banking: [[AT.tunnel, 1], [AT.tunnel + 2, 0.3], [AT.hole, 0.3], [AT.hole + 50, 1]], sectors: SECTORS, surface: 'sand',
  asphalt: [[-416, AT.lip], [AT.land, TO - 10]], sides: [{ from: -416, to: -410, step: 6, profile: [[0, -9, 0], [0, -8, 0]] }], boards: [], studsTo: -1e5, windows: [9e5, 9e5], facing: [[0, 6]], show: { s: 100, lat: 0 }, ranges: { halo: 640 },
  dust: [0.62, 0.40, 0.17, 0.02], bed: 'canyon-bed', music: 'music-canyon', splash: 'canyon-drift', sounds: ['r2', 'r2b'], live,
  light: {
    looks: LOOKS, keys: KEYS, tunnel: [AT.tunnel, AT.hole], night: [AT.lip - 260, AT.hole + 200], dawn: [AT.slit, AT.exit + 400], sun: { side: 0.015, height: [[AT.hole, -0.03], [AT.slit + 200, 0.004], [AT.slit + 340, 0.040], [AT.exit, 0.046], [AT.exit + 300, 0.050], [AT.finish, 0.066]], rise: 0.026 },
    rain: [[0, 0]], wet: [[0, 0]], exposure: [[0, 1.5], [AT.out, 1.5], [AT.tunnel - 10, 1.45], [AT.tunnel + 30, 1.3], [AT.hole - 40, 1.3], [AT.hole + 10, 1.4], [AT.slit + 120, 1.3], [AT.exit - 60, 1.0], [AT.exit + 200, 1.0], [AT.finish, 0.92]],
  },
};
export const build = (plan) => life.build(plan, { AT: { ...AT, narrows: AT.hole }, CUT, PLAIN, FLOOR, road, fill, land: landMesh, Train: TrainB, SET, script: SCRIPT, fire: FIRE, devils: DEVILS, shows, hear });
export function more(place, kit) { // the asphalt ends at the edge of the main road where the train runs beside it
  life.more(place, kit); const m = roadGeometry(place.plain); kit.keep(m.g); place.long[0][0] = m; place.asphalt.geometry = m.g;
}
export const { alive, uniforms } = life;
