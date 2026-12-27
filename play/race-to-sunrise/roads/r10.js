// r10, Midnight fair: a fun fair by the sea, all lamps lit, nobody there but machines. Through the open hub of the big wheel 41 metres up, down the water slide into the pond, through a tunnel shaped like a heart,
// into the laughing mouth of the ghost train, through a maze of mirrors in which we come towards ourselves, up the chain of the wooden coaster and down, over the great duck, and out on the pier, where the lamps go out one by one, under fireworks, into the sun.
// r10/shape.js numbers of the road     r10/land.js ground     r10/plan.js what stands where     r10/rides.js what turns     r10/maze.js mirrors     r10/sky.js fireworks     r10/life.js ghosts, train, lamps     r10/look.js GLSL
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin } from '../util.js';
import { MIRROR_UV } from '../shaders.js';
import { SHAPE, RULES, AT } from './r10/shape.js';
import { SURFACE, SIDE, PROP, SKY, LAND_VS, LAND_FS, BASE as SEA } from './r10/look.js';
import { fill, RANGES } from './r10/plan.js';
import { floor } from './r10/land.js';
import { Rides } from './r10/rides.js';
import { Maze } from './r10/maze.js';
import { Fireworks } from './r10/sky.js';
import { Life } from './r10/life.js';
import { Air } from './r10/air.js';

export { SURFACE, SIDE, PROP, SKY };
const none = new V3(0, 0, 0);
const night = { uSkyTop: lin('#030d22', 0.8), uSkyMid: lin('#08283f', 0.9), uSkyHor: lin('#1a5060', 1.0), uSkySun: lin('#2a5a68', 1.0), uSunCol: none, uCloudLit: new V3(0.13, 0.24, 0.30), uCloudAmb: lin('#5a3040', 0.34), uHazeA: lin('#1d4c5c', 0.52), uHazeB: lin('#5e3040', 0.50), uAmb: lin('#37608a', 0.62), density: 0.0015, height: 60, far: 0.55 };
const high = { ...night, uSkyHor: lin('#1f5c6c', 1.05), uHazeA: lin('#1c4a5c', 0.50), uHazeB: lin('#4a3048', 0.46), density: 0.0009, height: 40, far: 0.7 };
const water = { ...night, uHazeA: lin('#1c5c74', 0.56), uHazeB: lin('#4a3a60', 0.50), uAmb: lin('#3a70a0', 0.72), density: 0.0016 };
const ghost = { ...night, uAmb: lin('#5a3aa8', 0.62), uHazeA: lin('#30185c', 0.50), uHazeB: lin('#14484a', 0.50), density: 0.0055, height: 300, far: 0 };
const mirrors = { ...night, uSkyHor: lin('#2a3c66', 0.9), uAmb: lin('#5a5a90', 0.66), uHazeA: lin('#1c2348', 0.50), uHazeB: lin('#3a2048', 0.50), density: 0.0040, height: 60, far: 0.1 };
const grey = { uSkyTop: lin('#071a3c', 0.9), uSkyMid: lin('#14486a', 0.95), uSkyHor: lin('#3f8088', 1.05), uSkySun: lin('#8a7a72', 1.1), uSunCol: none, uCloudLit: new V3(0.30, 0.30, 0.34), uCloudAmb: lin('#3a4058', 0.40), uHazeA: lin('#2f6474', 0.60), uHazeB: lin('#6a4a50', 0.56), uAmb: lin('#4a7898', 0.74), density: 0.0010, height: 50, far: 0.8 };
const early = { uSkyTop: lin('#0a2e58', 0.95), uSkyMid: lin('#22708c', 1.0), uSkyHor: lin('#7ab0a4', 1.1), uSkySun: lin('#ffa070', 1.25), uSunCol: none, uCloudLit: new V3(0.85, 0.42, 0.36), uCloudAmb: lin('#3f6c84', 0.48), uHazeA: lin('#5a929a', 0.72), uHazeB: lin('#a8807c', 0.68), uAmb: lin('#5c90a8', 0.84), density: 0.0007, height: 70, far: 0.92 };
const first = { uSkyTop: lin('#1a5684', 1.0), uSkyMid: lin('#4aa2ac', 1.05), uSkyHor: lin('#e0bc98', 1.15), uSkySun: lin('#ff8c50', 1.5), uSunCol: new V3(3.4, 1.35, 0.55), uCloudLit: new V3(2.2, 0.85, 0.50), uCloudAmb: lin('#5c94a4', 0.55), uHazeA: lin('#c0a896', 0.84), uHazeB: lin('#d09a80', 0.80), uAmb: lin('#74a4b4', 0.86), density: 0.0006, height: 90, far: 1 };
const sun = { uSkyTop: lin('#2f86b0', 1.05), uSkyMid: lin('#7cc4c8', 1.1), uSkyHor: lin('#ffd0a4', 1.2), uSkySun: lin('#ffae6a', 1.5), uSunCol: new V3(4.9, 2.7, 1.25), uCloudLit: new V3(2.9, 1.45, 0.9), uCloudAmb: lin('#86b8c0', 0.66), uHazeA: lin('#e8c4a0', 0.94), uHazeB: lin('#d8b4a0', 0.88), uAmb: lin('#8cb8c4', 0.92), density: 0.0005, height: 120, far: 1 };

const W = {                                                       // cross sections beside the road (materials: SIDE in look.js)
  street: [[0, -0.05, 26], [0.02, 0.26, 26], [0.34, 0.28, 0], [4.4, 0.30, 0], [4.42, -0.6, 0]], deck: [[0, -0.05, 20], [0.04, 0.55, 20], [0.10, 1.05, 20], [0.24, 1.08, 20], [0.28, 0.5, 25], [0.30, -1.1, 25], [-9.4, -1.2, 25]], rails: [[0, -0.05, 20], [0.04, 0.55, 20], [0.10, 1.05, 20], [0.24, 1.08, 20], [0.28, 0.06, 25], [3.3, 0.06, 25], [3.32, -1.1, 25], [-9.4, -1.2, 25]],
  slide: [[0, -0.02, 21], [0.5, 0.35, 21], [1.1, 1.1, 21], [1.45, 2.2, 21], [1.5, 2.36, 21], [1.7, 2.3, 25], [1.5, -1.2, 25], [-9.4, -1.4, 25]], bank: [[0, -0.05, 26], [0.02, 0.42, 26], [0.34, 0.46, 26], [0.36, -4, 25]], ghost: [[0, -0.05, 22], [0.3, 3, 22], [0.2, 5.2, 22], [-1.8, 7.4, 23], [-5, 8.6, 23], [-9.2, 9, 23]], fence: [[0, -0.05, 20], [0.04, 0.55, 20], [0.10, 1.05, 20], [0.24, 1.08, 20], [0.30, -0.5, 25]],
  maze: [[0, -0.05, 24], [0.05, 0.26, 24], [0.32, 0.30, 24], [0.34, -0.3, 24]], pier: [[0, -0.05, 26], [0.02, 0.30, 26], [0.30, 0.32, 26], [0.31, 0.14, 25], [3.6, 0.14, 25], [3.62, -0.8, 25], [-9.6, -1.0, 25]], bar: [[3.40, 0.86, 24], [3.40, 0.98, 24], [3.50, 0.98, 24], [3.50, 0.86, 24], [3.40, 0.86, 24]],
};
const tones = (...c) => c.map((x) => lin(x)), PAPER = tones('#fff0d8', '#ff4f6a', '#3ad6c4', '#ffc24a'), CORN = tones('#fff4dc', '#ffe6b0', '#fff9ee', '#f6d890'), DROPS = tones('#c8f0f4', '#8ad8e4', '#e8fcff', '#a0e0ea'), SPARK = tones('#ffd890', '#ff9a50', '#fff0c8', '#ff6a8a'), GULL = tones('#c4ccd8', '#76869a'), DOVE = tones('#a8a4b4', '#5c586c');
export const road = {
  ...SHAPE, ...RULES, seed: 100010, props: 'r10/fair.bin', skies: ['r8/dawn.webp'], ranges: RANGES, asphalt: [[-356, AT.lip], [AT.land, AT.end - 10]],
  sides: [
    { from: -356, to: 486, step: 6, profile: W.street }, { from: 486, to: AT.slide - 6, step: 6, profile: W.deck }, { from: AT.slide - 6, to: AT.slideEnd, step: 5, profile: W.slide }, { from: AT.slideEnd, to: AT.mouth - 1, step: 5, profile: W.bank }, { from: AT.mouth - 1, to: AT.ghostEnd + 2, step: 5, profile: W.ghost }, { from: AT.ghostEnd + 2, to: AT.maze - 14, step: 6, profile: W.fence },
    { from: AT.maze - 14, to: AT.mazeEnd + 14, step: 7, profile: W.maze }, { from: AT.mazeEnd + 14, to: AT.lift, step: 6, profile: W.fence }, { from: AT.lift, to: AT.coasterEnd, step: 5, profile: W.deck, side: -1 }, { from: AT.lift, to: AT.coasterEnd, step: 5, profile: W.rails, side: 1 }, { from: AT.coasterEnd, to: AT.lip, step: 5, profile: W.deck }, { from: AT.land, to: AT.end - 10, step: 8, profile: W.pier }, { from: AT.land, to: AT.end - 10, step: 16, profile: W.bar },
  ],
  boards: [[156, 304, 1, 0.40], [352, 494, -1, 0.40], [3192, 3392, 1, 1.12], [3572, 3742, -1, 1.12]],
  sounds: ['r7', 'r4'], bed: 'r7-bed', music: 'music-r7', splash: 'splash', dust: [0.42, 0.40, 0.42, 0.10], show: { s: 60, lat: 0.3 }, windows: [-1e4, -1e4], base: { from: -1e6, to: 1e6 }, weather: { fall: 0.5, streak: 1, width: 2, round: true, tint: [1.1, 0.9, 0.7] }, gaze: { az: 0, swing: 0.5, lift: 0.8 }, coat: { soil: '#8a7a68', dust: [[0, 0.09, 0.5], [0.24, 0.68, 0.3], [0.72, 1, 0.2]] },
  // what whirls up behind the cars and flies up before them (life.js): tickets and paper in the street, popcorn under the coaster, drops on the slide, sparks on the pier
  life: { swirl: [[0, 0.10, 'paper', PAPER, 0.20, 1], [0.10, 0.165, 'snow', CORN, 0.10, 0.6], [0.165, 0.24, 'snow', DROPS, 0.09, 1], [0.24, 0.285, 'petal', tones('#ff5a90', '#ff9ab8', '#ffd0dc', '#e83a70'), 0.12, 1], [0.285, 0.375, 'petal', tones('#7a4aff', '#3ad68a', '#c05aff', '#2a9a8a'), 0.10, 0.25], [0.375, 0.44, 'snow', SPARK, 0.07, 0.7], [0.44, 0.69, 'snow', CORN, 0.10, 0.9], [0.72, 1, 'paper', PAPER, 0.14, 0.7]], start: [[0.045, 8, DOVE, 0.62], [0.265, 7, GULL, 1.0], [0.415, 6, DOVE, 0.62], [0.755, 8, GULL, 1.0], [0.88, 8, GULL, 1.0]], pace: [0.74, 0.92, 7, GULL, 1.6, 1, 7], cheer: tones('#ff4f6a', '#ffd34a', '#3ad6c4', '#fff0d8') },
  light: {
    looks: [night, high, water, ghost, mirrors, grey, early, first, sun], keys: [[470, 0], [720, 1], [980, 1], [1150, 2], [AT.mouth - 40, 2], [AT.mouth + 40, 3], [AT.ghostEnd - 40, 3], [AT.ghostEnd + 50, 4], [AT.mazeEnd, 4], [AT.lift + 90, 4.8], [AT.crest, 5], [AT.coasterEnd, 5.12], [AT.dark, 5.3], [5060, 5.85], [AT.finish - 330, 6.2], [AT.finish - 20, 7], [AT.finish + 60, 7], [AT.finish + 800, 8]],
    night: [3700, 3900], dawn: [AT.dark + 400, AT.finish + 700], moon: { heading: 0.66, up: 0.34 }, sun: { side: 0.0, height: [[4000, -0.06], [AT.finish - 330, -0.028], [AT.finish - 40, 0.012], [AT.finish + 500, 0.036]], rise: 0.05 },
    rain: [[0, 0]], wet: [[0, 0.80], [500, 0.80], [560, 0.85], [980, 0.80], [1000, 0.95], [1330, 0.95], [1420, 0.6], [AT.mouth, 0.5], [AT.ghostEnd, 0.4], [AT.maze, 0.9], [AT.mazeEnd, 0.9], [AT.lift, 0.35], [AT.coasterEnd, 0.35], [AT.pier, 0.6], [AT.finish, 0.62]], exposure: [[0, 1.22], [560, 1.25], [1640, 1.25], [1700, 1.35], [2080, 1.35], [2180, 1.2], [2800, 1.2], [3900, 1.12], [AT.dark, 1.0], [AT.finish, 0.86], [AT.finish + 700, 0.74]],
  },
};
export const BASE = () => SEA(MIRROR_UV);
export const build = (P) => fill(P);

const numbers = { uOut: { value: 0 }, uBell: { value: 0 }, uLaugh: { value: 0 }, uFlash: { value: new THREE.Vector4() }, uCarAtW: { value: new V3() }, uBand: { value: 0 }, uTwin: { value: new THREE.Vector4() }, uSpin: { value: 0 } };
export const uniforms = () => numbers;

export function more(place, { put, keep, material, long, shared }) {
  const { course, light } = place, own = place.mine = {}, U = { ...light.R, ...numbers, uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: place.signal, uFacade: { value: shared.facades[0] } }, tools = { put, keep, material };
  const g = long(floor(course), 620); own.land = put(g.g, material(LAND_VS, LAND_FS, U, { side: THREE.DoubleSide }), 5, false); own.rides = new Rides(place, tools, U); own.maze = new Maze(place, tools, U); own.fire = new Fireworks(place, tools, U); own.life = new Life(place, tools, U, own.rides); own.air = new Air(place, tools, U);
  const see = place.window; place.window = function (cam, dir, planes, at, back, Q) { see.call(place, cam, dir, planes, at, back, Q); const under = at > AT.mouth + 60 && at < AT.ghostEnd - 130; own.land.visible = !under && at < AT.pier + 40; if (under) { own.life.dots.visible = false; own.fire.m.visible = false; this.sky.visible = this.base.visible = false; } own.fire.few(Q.stretch < 0.8); own.maze.window(cam, dir, planes, at, Q.stretch < 0.7 ? 2 : Q.stretch < 1 ? 4 : 6); place.beams.visible = !under && (at < AT.slideEnd || (at > AT.mazeEnd && at < AT.pier)); };
}

/** What moves. Returns move(t: clock, h: seconds passed, s: metre of the car). */
export function alive(place) {
  const { course, light, cars, mine: M } = place, { U } = light, { rides, maze, fire, life, air } = M, N = numbers, row = {}, wrap = new V3(); let last = null, turn = 0, ended = null, was = 0, v = 0; const quiet = {};
  const loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    const wrapped = U.uWrap.value.x !== turn, past = last, jump = last === null || (!wrapped && Math.abs(s - last) > 60); turn = U.uWrap.value.x; wrap.copy(U.uWrap.value); if (jump) fire.jump(t, s); if (!jump && h > 0 && !wrapped) v = clamp((s - last) / h, 0, 110); last = s;
    if (s < AT.finish) ended = null; else if (ended === null) ended = jump ? t - 20 : t; const after = ended === null ? 0 : Math.max(0, t - ended);
    const c = cars.uCars.value[0]; course.row(s, row); const lat = (c.x - row.x) * Math.cos(row.th) + (c.y - row.z) * Math.sin(row.th); N.uCarAtW.value.set(c.x, row.y, c.y); U.uCloudTurn.value = 0; { const M = U.uMoon.value, k = sstep(AT.lift, 3640, s); if (k > 0) { const e = lerp(0.34, -0.12, k); M.set(Math.sin(0.66) * Math.cos(e), Math.sin(e), -Math.cos(0.66) * Math.cos(e), M.w); } }                                        // the moon sets while we ride the coaster
    N.uSpin.value = (t * (place.calm ? 0.03 : 0.16)) % 1;
    N.uOut.value = clamp((s - AT.dark - 120) / (AT.finish - AT.dark - 180), 0, 1); N.uBand.value = sstep(AT.lift, AT.pier, s) * (1 - 0.75 * sstep(AT.finish - 80, AT.finish + 420, s));
    rides.move(t, h, s, N); maze.move(t, h, s, lat, v, jump ? null : past, place.say); fire.move(t, h, s, N, wrap, after); life.move(t, h, s, lat, N); air.move(t, s, row.y, rides.turn.value, wrap);
    // the light of the wheel sweeps over the car while we pass through
    { const k = Math.exp(-(((s - AT.wheel) / 26) ** 2)); if (k > 0.01) { const a = place.calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 9), b = place.calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 9 + s * 0.12 + 2); U.uAmb.value.x += k * (0.75 * a + 0.6 * b); U.uAmb.value.y += k * (0.42 * a + 0.10 * b); U.uAmb.value.z += k * (0.17 * a + 0.28 * b); } }
    { const w = maze.twin; N.uTwin.value.set(w ? w[0] : 0, w ? w[1] : 0, w ? 1 : 0, 0); }
    // what one hears: planks, water, the wind on top of the coaster
    if (place.loop) { const wood = sstep(486, 520, s) * (1 - sstep(AT.slide - 10, AT.slide + 10, s)) + sstep(AT.lift, AT.lift + 20, s) * (1 - sstep(AT.lip - 4, AT.lip, s)) + sstep(AT.touch, AT.touch + 10, s) * (1 - sstep(AT.finish + 200, AT.finish + 500, s)), go = clamp(v / 60, 0, 1.2); loop('storm-planks', 0.34 * wood * go, 0.7 + 0.4 * go); loop('storm-tube', 0.5 * sstep(AT.slide, AT.slide + 30, s) * (1 - sstep(AT.slideEnd - 10, AT.pond + 20, s)) + 0.22 * sstep(AT.mouth, AT.mouth + 40, s) * (1 - sstep(AT.ghostEnd - 40, AT.ghostEnd, s)), s < 1500 ? 1.15 : 0.6); loop('r7-cobble', 0.35 * go * (1 - sstep(470, 500, s)), 0.8 + 0.3 * go); }
    was = s;
  };
}
