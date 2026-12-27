// r12, Harvest road: a warm late summer night in wine country, the last hour before the sun. Vines on terraces under an orange harvest moon, a roof of glowing grapes, mills whose sails sweep over the road, a village at its feast, a flock that parts,
// wheat that stands on the road and harvesters that leap over it like whales, a barn, a mill wheel, a ford, and the valley where forty balloons wake.
// r12/shape.js numbers of the road     r12/land.js ground     r12/plan.js what stands where     r12/lively.js what moves by itself     r12/wheat.js wheat that bends     r12/balloons.js balloons     r12/look.js GLSL
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin, keyed } from '../util.js';
import { MIRROR_UV } from '../shaders.js';
import { once } from '../files.js';
import { SHAPE, RULES, AT, told } from './r12/shape.js';
import { SURFACE, SIDE, PROP, SKY, LAND_VS, LAND_FS, BASE as RIVER } from './r12/look.js';
import { fill, RANGES } from './r12/plan.js';
import { floor, VALLEY } from './r12/land.js';
import { Lively, JOINT } from './r12/lively.js';
import { Wheat } from './r12/wheat.js';
import { Balloons } from './r12/balloons.js';
import { Mist } from './r12/mist.js';

export { SURFACE, SIDE, PROP, SKY };
export const pictures = { carpet: 'r12/carpet.webp' };
/** The carpet of flowers of the village, as the road needs it (r12b.js, too). */
export const carpet = (place, keep) => { const t = keep(once(new THREE.Texture(place.pictures.carpet))); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; return t; };
const none = new V3(0, 0, 0), moon = new V3(0.50, 0.30, 0.135);          // at night the light of the moon stands in the place of the sun
const night = { uSkyTop: lin('#0a0b2c', 0.85), uSkyMid: lin('#1c1746', 0.95), uSkyHor: lin('#4a3c6c', 0.95), uSkySun: lin('#8a4a40', 1.0), uSunCol: moon, uCloudLit: new V3(0.62, 0.36, 0.22), uCloudAmb: lin('#4a3a78', 0.36), uHazeA: lin('#2f3268', 0.52), uHazeB: lin('#4c3a60', 0.50), uAmb: lin('#454c92', 0.68), density: 0.0012, height: 60, far: 0.55 };
const grapes = { ...night, uSkyHor: lin('#6a3a78', 1.0), uSunCol: new V3(0.34, 0.20, 0.16), uHazeA: lin('#5a2e8c', 0.56), uHazeB: lin('#7a2e6a', 0.52), uAmb: lin('#6a44a8', 0.74), density: 0.0034, height: 40, far: 0.3 };
const ridge = { ...night, uSkyMid: lin('#1a1c50', 0.95), uHazeA: lin('#3a3264', 0.50), density: 0.0008, height: 50, far: 0.7 };
const feast = { ...night, uSkyHor: lin('#4a4a5c', 1.0), uSunCol: new V3(0.36, 0.25, 0.12), uHazeA: lin('#2c5a50', 0.52), uHazeB: lin('#6c5a30', 0.52), uAmb: lin('#4a5c78', 0.66), density: 0.0022, height: 40, far: 0.35 };
const hop = { ...night, uSkyHor: lin('#3a5a5c', 0.95), uSunCol: new V3(0.38, 0.28, 0.13), uHazeA: lin('#1f5a4c', 0.44), uHazeB: lin('#3c5a34', 0.44), uAmb: lin('#585e80', 0.74), density: 0.0030, height: 40, far: 0.35 };
const field = { ...night, uSkyTop: lin('#0c1036', 0.9), uSkyMid: lin('#262256', 1.0), uSkyHor: lin('#74485a', 1.05), uSunCol: new V3(0.70, 0.44, 0.19), uHazeA: lin('#4c3a60', 0.56), uHazeB: lin('#6a463c', 0.54), uAmb: lin('#54548e', 0.70), density: 0.0011, far: 0.6 };
const barn = { ...night, uAmb: lin('#7a5a3c', 0.46), uSunCol: none, uHazeA: lin('#6a4826', 0.50), uHazeB: lin('#5c3a20', 0.48), density: 0.0036, height: 200, far: 0.1 };
const blue = { uSkyTop: lin('#0c2250', 0.95), uSkyMid: lin('#1f5684', 1.0), uSkyHor: lin('#6a8aa4', 1.0), uSkySun: lin('#e08a80', 1.15), uSunCol: none, uCloudLit: new V3(0.85, 0.42, 0.44), uCloudAmb: lin('#3f6494', 0.52), uHazeA: lin('#3f7a9c', 0.66), uHazeB: lin('#5a7a9c', 0.64), uAmb: lin('#3f76a8', 0.80), density: 0.0034, height: 9, far: 0.6 };
const gate = { ...blue, uAmb: barn.uAmb, uHazeA: lin('#5c5448', 0.52), uHazeB: lin('#4c4a50', 0.50), density: 0.0026, height: 200, far: 0.3 };
const jade = { uSkyTop: lin('#0f3a62', 0.95), uSkyMid: lin('#2a8490', 1.0), uSkyHor: lin('#c0a48c', 1.05), uSkySun: lin('#ff9a78', 1.25), uSunCol: none, uCloudLit: new V3(1.25, 0.60, 0.50), uCloudAmb: lin('#3f8494', 0.52), uHazeA: lin('#5aa09c', 0.70), uHazeB: lin('#8c9a90', 0.68), uAmb: lin('#4a94a0', 0.80), density: 0.0020, height: 14, far: 0.75 };
const dusk = { ...jade, uSkyTop: lin('#0c2c58', 0.95), uSkyMid: lin('#1c6680', 0.95), uSkyHor: lin('#a07c80', 1.0), uSkySun: lin('#f0886a', 1.15), uCloudLit: new V3(0.95, 0.44, 0.40), uHazeA: lin('#33687e', 0.60), uHazeB: lin('#56707e', 0.58), uAmb: lin('#34688e', 0.66), density: 0.0011, height: 30, far: 0.7 };
const first = { uSkyTop: lin('#1f6494', 1.0), uSkyMid: lin('#5cbcb8', 1.05), uSkyHor: lin('#f4c090', 1.15), uSkySun: lin('#ff9450', 1.5), uSunCol: new V3(2.9, 1.25, 0.48), uCloudLit: new V3(2.4, 1.0, 0.64), uCloudAmb: lin('#6ca4ac', 0.56), uHazeA: lin('#d0ac90', 0.84), uHazeB: lin('#d8a07c', 0.80), uAmb: lin('#6ca4ac', 0.86), density: 0.0007, height: 60, far: 1 };
const sun = { uSkyTop: lin('#3490bc', 1.05), uSkyMid: lin('#8cd4c4', 1.1), uSkyHor: lin('#ffd49c', 1.2), uSkySun: lin('#ffb060', 1.5), uSunCol: new V3(4.7, 2.6, 1.15), uCloudLit: new V3(3.0, 1.55, 0.95), uCloudAmb: lin('#94b4bc', 0.66), uHazeA: lin('#ecc898', 0.94), uHazeB: lin('#dcb498', 0.88), uAmb: lin('#94b8bc', 0.92), density: 0.0005, height: 110, far: 1 };

const W = {                                                       // cross sections beside the road (materials: SIDE in look.js)
  wall: [[0, -0.05, 23], [0.03, 0.34, 23], [0.46, 0.36, 20], [0.50, -0.5, 20]], parapet: [[0, -0.05, 20], [0.06, 0.74, 20], [0.50, 0.78, 20], [0.66, -9, 20]], walk: [[0, -0.05, 23], [0.03, 0.17, 23], [0.34, 0.19, 20], [3.2, 0.24, 20], [3.3, -0.6, 20]], turf: [[0, -0.05, 22], [0.35, 0.20, 22], [1.0, 0.20, 22], [2.0, -0.25, 22]], low: [[0, -0.05, 22], [0.4, 0.10, 22], [1.1, 0.08, 22], [1.4, -0.4, 22]], beam: [[0, -0.05, 21], [0.05, 0.42, 21], [0.34, 0.44, 21], [0.36, -0.4, 21]],
  rail: [[0, -0.05, 21], [0.05, 0.86, 21], [0.24, 0.90, 21], [0.30, -1.0, 25], [0.2, -8, 25]], stones: [[0, -0.3, 20], [0.28, 0.26, 20], [0.80, 0.28, 20], [1.15, -1.4, 20]], bank: [[0, -0.05, 22], [0.35, 0.16, 22], [1.9, 0.14, 22], [3.4, -0.75, 22]], arrows: [[0.52, 0.42, 24], [0.56, 1.26, 24]],
};
const tones = (...c) => c.map((x) => lin(x)), VINE = tones('#8a9a34', '#c9852a', '#a83a22', '#5f7f2a'), PETALS = tones('#e6d2a0', '#d98a1c', '#7a3aa0', '#c43a6a'), CHAFF = tones('#dcb868', '#c49a4c', '#ecd28e', '#a87c38'), DEW = tones('#dfe9ea', '#c4d3d6', '#f2f6f4', '#b2c4c8'), CROW = tones('#17171d', '#08080b'), FINCH = tones('#8a5a34', '#3a2a22'), DOVE = tones('#a9adb8', '#565b6a'), PARTRIDGE = tones('#9a7048', '#4a3424'), SWALLOW = tones('#26304e', '#e8ddd0');
export const road = {
  ...SHAPE, ...RULES, seed: 120012, props: 'r12/harvest.bin', skies: ['r12/sky.webp'], ranges: RANGES, asphalt: [[-356, AT.lip], [AT.land, AT.end - 10]],
  sides: [
    { from: -356, to: 886, step: 6, profile: W.wall }, { from: 886, to: 1640, step: 6, profile: W.parapet }, { from: 1640, to: 2236, step: 6, profile: W.walk }, { from: 2236, to: 2800, step: 6, profile: W.turf }, { from: 2800, to: AT.barn - 4, step: 7, profile: W.low }, { from: AT.barn - 4, to: AT.barnEnd + 4, step: 7, profile: W.beam }, { from: AT.barnEnd + 4, to: AT.lip, step: 5, profile: W.rail }, { from: AT.land, to: AT.fordEnd + 8, step: 6, profile: W.stones }, { from: AT.fordEnd + 8, to: VALLEY + 20, step: 7, profile: W.turf }, { from: VALLEY + 20, to: AT.end - 10, step: 7, profile: W.bank },
    ...[[160, 320, -1], [856, 984, 1], [1368, 1532, -1], [1884, 2076, -1], [2710, 2790, 1], [4281, 4449, 1], [4533, 4706, -1]].map(([from, to, side]) => ({ from, to, step: 5, profile: W.arrows, side })),
  ].sort((a, b) => a.from - b.from),
  boards: [], sounds: ['r7', 'r4'], bed: 'r7-bed', music: 'music-r7', splash: 'splash', dust: [0.60, 0.47, 0.28, 0.35], show: { s: 60, lat: 0.3 }, windows: [-1e4, -1e4], base: { from: 3640, to: 4460 }, weather: { fall: 0.35, streak: 1, width: 2, round: true, tint: [1.5, 1.0, 0.45] }, gaze: { az: 0, swing: 0.6, lift: 0.9 }, coat: { soil: '#b89a62', dust: [[0, 0.24, 0.3], [0.24, 0.62, 0.6], [0.70, 1, 0.3]] },
  life: { swirl: [[0, 0.27, 'leaf', VINE, 0.15, 0.9], [0.27, 0.36, 'petal', PETALS, 0.085, 1], [0.36, 0.45, 'leaf', VINE, 0.13, 0.5], [0.45, 0.62, 'straw', CHAFF, 0.17, 1], [0.62, 0.70, 'petal', DEW, 0.07, 0.4], [0.70, 1, 'straw', CHAFF, 0.15, 0.8]], start: [[0.035, 8, FINCH, 0.42], [0.155, 6, DOVE, 0.62], [0.32, 9, DOVE, 0.62], [0.485, 8, CROW, 0.95], [0.585, 7, PARTRIDGE, 0.6], [0.735, 8, FINCH, 0.42], [0.86, 8, PARTRIDGE, 0.6]], pace: [0.70, 0.765, 9, SWALLOW, 0.6, -1, 5], cheer: tones('#ffb03a', '#ff6a4a', '#ffe08a', '#c8e070') },
  light: {
    looks: [night, grapes, night, ridge, feast, hop, field, barn, gate, blue, jade, dusk, first, sun], keys: [[290, 0], [350, 1], [540, 1], [610, 2], [830, 2], [960, 3], [1560, 3], [1680, 4], [2200, 4], [2270, 5], [2430, 5], [2520, 6], [AT.barn - 10, 6], [AT.barn + 26, 7], [AT.barn + 50, 7], [AT.barn + 66, 8], [AT.barnEnd - 6, 8], [AT.barnEnd + 24, 9], [4230, 9], [4330, 10], [4660, 10], [AT.crest - 20, 11], [5060, 11], [5560, 11.9], [AT.finish - 120, 12], [AT.finish + 40, 12.05], [AT.finish + 700, 13]],
    night: [AT.barn + 44, AT.barn + 64], dawn: [AT.barn + 60, AT.finish + 500], sun: { side: 0.0, height: [[4000, -0.07], [5200, -0.045], [AT.finish - 330, -0.022], [AT.finish - 40, 0.014], [AT.finish + 500, 0.040]], rise: 0.05 },
    rain: [[0, 0]], wet: [[0, 0.62], [860, 0.6], [900, 0.35], [1630, 0.35], [1660, 0.72], [2230, 0.72], [2270, 0.3], [2700, 0.25], [2790, 0], [AT.barnEnd, 0], [3780, 0.5], [AT.lip, 0.5], [AT.land, 0.95], [AT.fordEnd, 0.95], [4300, 0.72], [VALLEY, 0.82], [AT.finish, 0.82]], exposure: [[0, 1.30], [860, 1.30], [1640, 1.25], [1700, 1.18], [2220, 1.18], [2300, 1.32], [AT.barn, 1.35], [AT.barn + 40, 1.12], [AT.barnEnd - 6, 1.10], [AT.barnEnd + 40, 1.04], [4400, 1.02], [5060, 1.10], [AT.finish, 0.86], [AT.finish + 700, 0.74]],
  },
};
export const BASE = () => RIVER(MIRROR_UV);
export function build(P) { fill(P); P.lively = {}; for (const k in JOINT) if (P.list[k]) { P.lively[k] = P.list[k]; delete P.list[k]; } }

/** Where the moon stands (heading): it wanders with us, always a little to the side of the road, and nobody sees it move. */
const MOON = [[1650, 0.575], [2200, 1.50], [2640, 1.60], [2900, 1.44], [3090, 1.40], [3300, 1.40], [3500, 1.75]];
const v4 = () => new THREE.Vector4(), numbers = { uBow: { value: v4() }, uRing: { value: [v4(), v4(), v4()] }, uBurn: { value: [v4(), v4()] }, uHead: { value: v4() }, uCarAtW: { value: new V3() }, uSail: { value: new V3() }, uBreeze: { value: new THREE.Vector2(0.8, -0.6) }, uFlare: { value: 0 }, uTrail: { value: null }, uCarpet: { value: null }, uStrewn: { value: 0 }, uTrack: { value: 0 }, uTrackS: { value: 0 }, uBreezeRoad: { value: new THREE.Vector2(0, -1) }, uMoonUp: { value: 1 }, uMoonAt: { value: new V3(0, 0.2, -1) }, uBand: { value: 0 } };
export const uniforms = () => numbers;

export function more(place, { put, keep, material, long, shared, plan }) {
  numbers.uCarpet.value = carpet(place, keep); const { course, light } = place, own = place.mine = {}, U = { ...light.R, ...numbers, uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: place.signal, uFacade: { value: shared.facades[0] } }, tools = { put, keep, material };
  const g = long(floor(course), 1300); own.land = put(g.g, material(LAND_VS, LAND_FS, U, { side: THREE.DoubleSide }), 5, false); own.lively = new Lively(place, tools, U, plan.lively); own.wheat = new Wheat(place, tools, U); own.balloons = new Balloons(place, tools, U); own.mist = new Mist(place, tools, U, [[3780, 4250, 34, 0.75, 5.5], [4250, 4700, 18, 0.42, 4.5], [4900, 5700, 16, 0.30, 5]]); own.doors = place.kits.by.barndoor.items.map((q, i) => ({ q, i, yaw: q.yaw })).filter((o) => o.q.hinge);
  const see = place.window; place.window = function (cam, dir, planes, at, back, Q) { see.call(place, cam, dir, planes, at, back, Q); own.wheat.window(cam, dir, planes, at, back, Q); own.balloons.split = Q.stretch < 0.8 ? 70 : Q.stretch < 1 ? 105 : 400; own.lively.chaff.geometry.instanceCount = Math.round(own.lively.chaffs * (Q.stretch < 0.8 ? 0.45 : Q.stretch < 1 ? 0.75 : 1)); };
}

/** What moves. Returns move(t: clock, h: seconds passed, s: metre of the car). */
export function alive(place) {
  const { course, light, cars, mine: M } = place, { U } = light, N = numbers, row = {}, list = [], sunXZ = U.uSunXZ.value.clone(), quiet = {}, end = course.th(AT.finish); let last = null, turn = 0, ended = null, v = 0, race = 0, beat = 0;
  const loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    const wrapped = U.uWrap.value.x !== turn, jump = last === null || (!wrapped && Math.abs(s - last) > 60); turn = U.uWrap.value.x; if (!jump && h > 0 && !wrapped) v = clamp((s - last) / h, 0, 110); last = s; if (s < AT.finish) ended = null; else if (ended === null) ended = jump ? t - 20 : t; const after = ended === null ? 0 : Math.max(0, t - ended);
    const C = cars.uCars.value, c = C[0]; course.row(s, row); const lat = (c.x - row.x) * Math.cos(row.th) + (c.y - row.z) * Math.sin(row.th); N.uCarAtW.value.set(c.x, row.y, c.y); N.uHead.value.set(c.z, -c.w, (1 - 0.8 * U.uDawn.value) * (h >= 0 ? 1.15 : 0), 0); N.uBreezeRoad.value.set(Math.sin(row.th), -Math.cos(row.th)); N.uBreeze.value.set(Math.sin(row.th + 1.0), -Math.cos(row.th + 1.0));
    // the harvest moon: before us over the vines and behind the mills; while the roofs of the village hide it, it moves on, and stands before us again over the sea of wheat. In the barn night turns into morning
    { const az = keyed(MOON, s), up = s < 1700 ? lerp(0.285, 0.20, sstep(150, 1000, s)) : lerp(0.20, 0.235, sstep(1720, 2180, s)), dark = s < AT.barn + 54; N.uMoonAt.value.set(Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)); N.uMoonUp.value = dark ? 1 : 0; if (dark) { U.uSun.value.copy(N.uMoonAt.value); U.uSunXZ.value.set(Math.sin(az), -Math.cos(az)); } else U.uSunXZ.value.copy(sunXZ); }
    N.uBand.value = sstep(AT.barnEnd - 40, 4300, s) * (1 - 0.7 * sstep(AT.finish - 80, AT.finish + 420, s));
    // the wind before the car: rings that run away from it, weak in the night field, strong in the valley
    beat += h * (place.calm ? 0.5 : 1.25) * clamp(v / 70, 0, 1.2); N.uBow.value.set(c.x, c.y, clamp(v / 60, 0, 1) * (place.calm ? 0.35 : 1) * (s < 4000 ? 0.42 : 1), beat % 1);
    // the cars, for the lanes in the wheat
    const near = Math.max(1, Math.min(C.length, cars.uNear.value | 0)); list.length = 0; list.push({ s, lat }); for (let i = 1; i < C.length; i++) { const q = C[i], dx = q.x - row.x, dz = q.y - row.z; if (q.y < -9000 || Math.abs(dx) + Math.abs(dz) > 260) continue; let m = s + dx * Math.sin(row.th) - dz * Math.cos(row.th); course.row(m, told.row); m += (q.x - told.row.x) * Math.sin(told.row.th) - (q.y - told.row.z) * Math.cos(told.row.th); course.row(m, told.row); list.push({ s: m, lat: (q.x - told.row.x) * Math.cos(told.row.th) + (q.y - told.row.z) * Math.sin(told.row.th) }); }
    race = told.time !== null && told.time !== told.was ? told.time : race + h; told.was = told.time; M.lively.move(t, h, s, v, race, list, jump, N); M.wheat.press(h, s, list, jump); M.balloons.move(t, h, s, U.uWrap.value.x, after); M.mist.move(s); M.mist.colour.value.copy(U.uHazeA.value).multiplyScalar(0.9); N.uFlare.value = M.balloons.flare * (0.93 + 0.07 * Math.sin(t * 11));
    { const k = N.uFlare.value; U.uAmb.value.x += 0.20 * k; U.uAmb.value.y += 0.09 * k; U.uAmb.value.z += 0.025 * k; }
    // the far gate of the barn opens just before us
    if (s > AT.barn - 300 && s < AT.barnEnd + 120) for (const o of M.doors) { const k = sstep(AT.barnEnd - 74, AT.barnEnd - 26, s); o.q.yaw = o.yaw + o.q.hinge * -1.92 * k; place.kits.write(place.kits.by.barndoor, o.i); }
    N.uTrack.value = lat; N.uTrackS.value = 0; N.uStrewn.value = 0;
    if (h > 0 && told.mill) { const { gap, side } = told.mill; told.mill = null; place.say?.(gap > 0 ? 'pass' : 'bump', { volume: gap > 0 ? 0.55 : 0.6, rate: gap > 0 ? 0.62 : 0.55, pan: side * 0.4 }); place.kick?.(gap > 0 ? 0.25 : 0.7, side); }
    if (place.loop) { const go = clamp(v / 60, 0, 1.2), wood = sstep(AT.barn - 6, AT.barn + 4, s) * (1 - sstep(AT.lip - 4, AT.lip, s)); loop('storm-planks', 0.32 * wood * go, 0.75 + 0.4 * go); loop('r7-cobble', 0.35 * go * (sstep(1636, 1650, s) - sstep(2230, 2246, s)) + 0.18 * go * (1 - sstep(860, 900, s)), 0.8 + 0.3 * go); loop('storm-tube', 0.42 * go * (sstep(AT.ford - 4, AT.ford + 6, s) - sstep(AT.fordEnd - 4, AT.fordEnd + 10, s)), 1.2); loop('r7-walls', 0.30 * go * (sstep(AT.wheat + 14, AT.wheat + 50, s) - sstep(AT.wheatEnd - 40, AT.wheatEnd, s)), 1.5); }
  };
}
