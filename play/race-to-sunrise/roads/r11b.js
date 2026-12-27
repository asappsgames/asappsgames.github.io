// r11b, the second side of Tiny garden: "After the rain". It is the next night, and it pours. From the breakfast cloth, between tulips that have closed, towards two green eyes: the cat is awake, and she wants to play. Over the pond, there the last drop falls; the moon comes out, moss and grass steam,
// worms, frogs and beetles are on their way, two snails race each other; and home, through the open door into the kitchen, up a ramp of books onto the window sill and out through the window into the sun.
//   r11b/shape.js numbers     r11b/wet.js r11's shaders in the rain     r11b/plan.js what stands where     r11b/awake.js the cat     r11b/rain.js drops like cars     r11b/home.js kitchen and window     r11b/life.js small life     everything else is r11's own
// Metres here are the old ones (terrace 40, breakfast 5000) and fall while the car drives; m() turns them into metres of this race.
import * as THREE from 'three';
import { V3, clamp, sstep, lin } from '../util.js';
import { MIRROR_UV, propFS } from '../shaders.js';
import { backwards } from '../course.js';
import * as garden from './r11.js';
import { floor, floorAt, quilt } from './r11/land.js';
import { Glass } from './r11/glass.js';
import { slim, slimSides, stretches } from './r11/lean.js';
import { fill, living, MOVING, RANGES } from './r11b/plan.js';
import { SURFACE, SIDE, PROP, SKY, LAND_VS, LAND_FS, QUILT_VS, QUILT_FS, LIVE_VS, BASE as POND } from './r11b/wet.js';
import { AT, FROM, TO, T, STEP, PACE, LAKES, forward, live, slow, look, m, NOW } from './r11b/shape.js';
import { HANG } from './r11/plan.js';
import { Awake } from './r11b/awake.js';
import { Rain } from './r11b/rain.js';
import { Home } from './r11b/home.js';
import { Life } from './r11b/life.js';

export { SURFACE, SIDE, PROP, SKY };
const none = new V3(0, 0, 0), SUN = new V3(5.0, 2.7, 1.05);
// ------------------------------------------------------------------ light: a wet black-blue night with warm lamps; the clouds open over the pond; mist with the moon in it; a grey and rosy morning; the dim kitchen; the sun
const storm = { uSkyTop: lin('#050a1c', 0.9), uSkyMid: lin('#12223e', 1.0), uSkyHor: lin('#2a4664', 1.0), uSkySun: lin('#24364e', 0.95), uSunCol: none, uCloudLit: new V3(0.12, 0.17, 0.25), uCloudAmb: lin('#34506e', 0.60), uHazeA: lin('#22405c', 0.50), uHazeB: lin('#2e3254', 0.48), uAmb: lin('#4a6688', 0.86), density: 0.0021, height: 90, far: 0.5 };
const wool = { ...storm, uSkyMid: lin('#162848', 1.0), uSkyHor: lin('#38507a', 1.0), uHazeA: lin('#34547c', 0.62), uHazeB: lin('#4a4676', 0.60), uAmb: lin('#5670a0', 1.05), density: 0.0017 };
const clear = { uSkyTop: lin('#071034', 0.85), uSkyMid: lin('#152a60', 0.95), uSkyHor: lin('#3a6a94', 1.0), uSkySun: lin('#4a6a98', 1.0), uSunCol: none, uCloudLit: new V3(0.30, 0.40, 0.60), uCloudAmb: lin('#2a3464', 0.32), uHazeA: lin('#3a6a90', 0.60), uHazeB: lin('#4a5a90', 0.58), uAmb: lin('#4a6a9c', 0.80), density: 0.0024, height: 26, far: 0.6 };
const ring = { ...clear, uSkyHor: lin('#2c4a7c', 0.95), uHazeA: lin('#237088', 0.56), uHazeB: lin('#4c3c88', 0.56), uAmb: lin('#3a5284', 0.66), density: 0.0058, height: 20, far: 0.25 };
const steam = { uSkyTop: lin('#0c1c4c', 0.9), uSkyMid: lin('#2c4684', 1.0), uSkyHor: lin('#6a86a8', 1.0), uSkySun: lin('#9a8ea8', 1.0), uSunCol: none, uCloudLit: new V3(0.46, 0.40, 0.54), uCloudAmb: lin('#3c4a7c', 0.42), uHazeA: lin('#6a9098', 0.70), uHazeB: lin('#7a88a8', 0.68), uAmb: lin('#5a7c98', 0.84), density: 0.0062, height: 18, far: 0.5 };
const grey = { uSkyTop: lin('#24407c', 0.95), uSkyMid: lin('#6a7cb0', 1.0), uSkyHor: lin('#d8a0a4', 1.05), uSkySun: lin('#ffa884', 1.2), uSunCol: none, uCloudLit: new V3(1.25, 0.62, 0.56), uCloudAmb: lin('#5c689c', 0.50), uHazeA: lin('#a89cb0', 0.78), uHazeB: lin('#b898a4', 0.76), uAmb: lin('#7c86ac', 0.86), density: 0.0016, height: 40, far: 0.85 };
const inside = { ...grey, uSkyTop: lin('#3a6ab4', 1.0), uSkyMid: lin('#9ab0d0', 1.05), uSkyHor: lin('#ffc094', 1.15), uSkySun: lin('#ffae58', 1.6), uCloudLit: new V3(3.0, 1.45, 0.8), uCloudAmb: lin('#8088b4', 0.62), uHazeA: lin('#8c7c78', 0.50), uHazeB: lin('#8c7c78', 0.50), uAmb: lin('#5c5a66', 0.34), density: 0.0007, height: 400, far: 0 };
const sun = { ...inside, uSunCol: SUN, uHazeA: lin('#ecb08c', 0.92), uHazeB: lin('#cc9ca4', 0.88), uAmb: lin('#8894bc', 0.88), density: 0.0009, height: 46, far: 1 };

const { sides } = garden.road, prof = (from, side) => sides.find((q) => q.from === from && (side === undefined || q.side === side)).profile, A = garden.road, W = { pencil: prof(-356), plank: prof(434), twine: prof(552), log: prof(1496), brick: prof(2174, -1), nose: sides.find((q) => q.inner).profile, ruler: prof(2698), block: prof(2946), wagon: prof(3059), wool: prof(3378), straw: prof(4762), tape: sides.find((q) => q.profile[0][2] === 27).profile, wall: [[0, -0.05, 32], [0.02, 0.5, 32], [2.8, 0.55, 32], [2.9, -57, 32]], sill: [[0, -0.05, 31], [0.02, 0.4, 31], [0.5, 0.42, 31], [0.52, -1, 31]], books: [[0, -0.1, 29], [0.02, 0.8, 29], [0.7, 0.82, 29], [0.75, -48, 29]] };
const CUT = forward.cuts[0], tape = (from, to, side) => ({ from, to, step: 4, profile: W.tape, side }), plain = { ...A, ...forward, asphalt: [[FROM + 8, AT.land], [AT.lip, TO - 8]], sides: [
  { from: FROM + 10, to: AT.finish - 4, step: 12, profile: W.wall }, { from: AT.finish - 4, to: AT.booksEnd, step: 8, profile: W.sill }, { from: AT.booksEnd, to: AT.books, step: 6.5, profile: W.books }, { from: AT.books, to: AT.door, step: 10, profile: W.sill }, { from: AT.door, to: 434, step: 7, profile: W.pencil }, { from: 434, to: 552, step: 6, profile: W.plank }, { from: 552, to: 1496, step: 5, profile: W.twine }, { from: 1496, to: 2174, step: 5, profile: W.log },
  { from: 2174, to: CUT.from - 1, step: 7, profile: W.brick, side: CUT.side }, { from: 2174, to: 2698, step: 7, profile: W.brick, side: -CUT.side }, { from: CUT.to + 1, to: 2698, step: 7, profile: W.brick, side: CUT.side }, { from: CUT.from, to: CUT.to, step: 10, profile: W.nose, side: CUT.side, inner: true },
  { from: 2698, to: AT.land, step: 5, profile: W.ruler }, { from: AT.lip, to: 3059, step: 6.5, profile: W.block }, { from: 3059, to: 3244, step: 5, profile: W.wagon }, { from: 3244, to: 3378, step: 6, profile: W.block }, { from: 3378, to: 4446, step: 5, profile: W.wool }, { from: 4446, to: 4762, step: 5, profile: W.twine }, { from: 4762, to: TO - 10, step: 6, profile: W.straw },
  tape(148, 296, -1), tape(598, 752, 1), tape(828, 1002, -1), tape(1328, 1472, -1), tape(1528, 1782, 1), tape(1848, 2102, -1), tape(3789, 4020, -1), tape(4236, 4420, 1), tape(4508, 4662, -1), tape(4718, 4852, 1),
].sort((a, b) => a.from - b.from) };
const tones = (...c) => c.map((x) => lin(x)), LEAF = tones('#6f8f2c', '#a7b43a', '#46702a', '#c49a3e'), PETAL = tones('#ff6a48', '#ffc04a', '#ff86a8', '#fff0dc'), SPORE = tones('#6af0ea', '#b088ff', '#c8fff8', '#e0d0ff'), WOOL = tones('#c8d8e8', '#e8c070', '#8aa8c8', '#f0f4f8'), SWALLOW = tones('#26304e', '#e8ddd0');
export const road = backwards(plain, {
  id: 'r11b', seed: 110110, props: ['r11/garden.bin', 'r11b/rain.bin'], start: m(AT.start), finish: m(AT.finish), loop: { at: m(AT.loop), length: STEP }, live, slow, look, over: null, pace: PACE.map(([s, v]) => [m(s), v]).reverse(), sectors: [m(3350), m(AT.ring)], pools: LAKES.map(([s, lat, l, w]) => [m(s), -lat, l, w]),
  jump: { lip: m(AT.lip), land: m(AT.land), touch: m(AT.touch), rise: 0.12, look: 1.1 }, boards: [], ranges: { ...RANGES }, show: { s: m(AT.start - 20), lat: 0.3 }, windows: [-1e4, -1e4], base: { from: -1e6, to: 1e6 },
  sounds: ['r8', 'r4'], bed: 'jungle-bed', music: 'music-r8', splash: 'splash', dust: null, weather: { fall: 11, streak: 1.3, width: 1.2 }, gaze: { az: 0, swing: 0.6, lift: 0.8 }, coat: { soil: null, dust: 0, snow: 0 },
  life: { swirl: [[0, 0.17, 'petal', PETAL, 0.20, 0.5], [0.17, 0.32, 'snow', WOOL, 0.08, 0.3], [0.44, 0.54, 'leaf', LEAF, 0.18, 0.5], [0.54, 0.64, 'snow', SPORE, 0.09, 0.7], [0.64, 0.86, 'leaf', LEAF, 0.20, 0.7], [0.975, 1, 'petal', PETAL, 0.24, 0.9]], start: [[0.835, 8, SWALLOW, 0.8], [0.99, 9, SWALLOW, 0.8]], cheer: tones('#ffb43a', '#fff0d8', '#ff5a4a', '#8adf5a') },
  light: {
    looks: [storm, wool, clear, ring, steam, grey, inside, sun], keys: [[m(4520), 0], [m(4380), 1], [m(3080), 1], [m(2880), 2], [m(2240), 2], [m(2090), 3], [m(1580), 3], [m(1420), 4], [m(800), 4], [m(440), 5], [m(60), 5], [m(-10), 6], [m(-440), 6], [m(-560), 7]],
    night: [m(700), m(420)], dawn: [m(560), m(-560)], moon: { heading: 1.97, up: 0.30 }, sun: { side: 0.07, height: [[m(500), -0.06], [m(120), 0.02], [m(0), 0.115], [m(-540), 0.110]], rise: 0.05 },
    rain: [[m(5300), 1], [m(3300), 0.9], [m(2960), 0.7], [m(AT.dry), 0.45], [m(AT.dry - 60), 0]], wet: [[m(5200), 0.95], [m(2900), 0.95], [m(2200), 0.85], [m(1500), 0.8], [m(600), 0.75], [m(60), 0.65], [m(20), 0.4], [m(-120), 0.35], [m(-400), 0.25], [m(-520), 0.45], [m(-900), 0.6]], exposure: [[m(5200), 1.45], [m(4400), 1.4], [m(3000), 1.32], [m(2700), 1.25], [m(1560), 1.2], [m(700), 1.15], [m(100), 1.0], [m(-20), 1.15], [m(-300), 1.02], [m(-480), 0.90], [m(-620), 0.82]],
  },
});
export const BASE = (course) => { const p = course.place(AT.basin, 0, 0, new V3()); return POND(MIRROR_UV, [p.x, p.z]); };
export const build = (P) => fill(P);

const numbers = { ...Object.fromEntries(Object.entries(garden.uniforms()).map(([k, { value }]) => [k, { value: value.clone && !value.isTexture ? value.clone() : value }])), uStorm: { value: new THREE.Vector4() }, uHouse: { value: new THREE.Vector4() }, uSunIn: { value: new V3() }, uRoomAmb: { value: new V3() }, uLead: { value: new THREE.Vector2(1e4, 1e4) }, uBow: { value: 0 }, uLift: { value: 0 }, uWave: { value: new THREE.Vector4() }, uZap: { value: new THREE.Vector4(0, 1, 0, 0) }, uBend: { value: new THREE.Vector2() } };
export const uniforms = () => numbers;
/** r11's own things look at the road the way it was built. */
const asBuilt = (place) => Object.create(place, { course: { value: place.plain } });
const SNAIL = '  if (aKey.x < -.72 && aKey.y > .01 && aMat > 63.5 && aMat < 71.5) { vec3 b = vec3(-4.9, 3.5, sign(p.z) * .55) * iB.xyz; p = b + (p - b) * (1. - .86 * uHorn); w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; } else if (aMat < 64.5) w.y += .07 * sin(position.x * 2.6 + uTime * 2.6) * smoothstep(3., .5, p.y);\n  vP = w;';
/** A worm breathes along its body: where it is thick it is short. */
const WORM = '  { float t = aKey.y * 3.1416, q = sin(t * 7. - uTime * 2.2 + iC.a * 30.); p += n * q * .16; p.y += .5 * sin(uTime * .9 + iC.a * 40.) * sin(t * .5 + 1.57); p.z += .8 * sin(uTime * .7 + t * 2. + iC.a * 20.) * smoothstep(1., 9., p.y); w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; }\n  vP = w;';

/** The lace before the window: the morning moves it a little, and when we rush past it lifts. */
const CURTAIN = '  { float d = clamp(-position.y / 170., 0., 1.), q = d * d * (.6 + .4 * d), wv = sin(uTime * 1.7 + position.x * .09 - d * 5. + iA.x) * .5 + sin(uTime * 3.9 + position.x * .21 - d * 9.) * .22; p.z -= q * (9. + 5. * wv + uLift * (62. + 16. * wv)); p.y += q * uLift * 34.; w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; }\n  vP = w;';

export function more(place, { put, keep, material, shared }) {
  const old = asBuilt(place), { plain: course, light, kits, props } = place, own = place.mine = {}, U = { ...light.R, ...numbers, uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: place.signal, uFacade: { value: shared.facades[0] } }, TWO = { side: THREE.DoubleSide }, tools = { put, keep, material }, g = own.floor = floor(course, AT.door - 3, TO - 10); keep(g.g);
  own.land = put(g.g, material(LAND_VS, LAND_FS, U, TWO), 5, false); own.quilt = put(keep(quilt(course)), material(QUILT_VS, QUILT_FS, U, TWO), 5, false);
  const skin = (vs, options, defines) => material(vs, propFS(PROP), U, options, { ROOMS: 1, ...defines }), leafy = skin(LIVE_VS, TWO, { PLANT: 1 }), hang = skin(LIVE_VS, TWO, { HANG: 1 }), KIND = { tulip: skin(LIVE_VS, TWO, { PLANT: 1, TULIP: 1 }), firefly: skin(LIVE_VS, TWO, { WING: '24.' }), koi: skin(LIVE_VS, TWO, { FISH: 1 }), worm: skin(LIVE_VS.replace('  vP = w;', WORM), {}, {}), curtain: skin('uniform float uLift;\n' + LIVE_VS.replace('  vP = w;', CURTAIN), TWO, {}) };
  for (const k in living) { const how = MOVING[k]; kits.add(k, props.geo[k], how === 'hang' || HANG.includes(k) ? hang : how === 'worm' ? KIND.worm : how === 'curtain' ? KIND.curtain : KIND[k] || leafy, living[k], { range: RANGES[k] ?? 300, order: k.startsWith('tuft') ? 2.5 : 2, wet: k.startsWith('tuft') || k === 'daisy' ? 90 : k.startsWith('shroom') || k === 'physalis' ? 150 : 60, far: props.geo[k + '_far'], farFrom: 130 }); }
  { const r = course.row(AT.snail, {}), one = (seed) => ({ x: r.x, y: r.y, z: r.z, base: r.y, yaw: r.th, sx: 0.92, sy: 0.92, sz: 0.92, col: new V3(0.5, 0.4, 0.3), seed, s: AT.snail, lat: 0, dir: 1, street: 1, r: 14 }); kits.add('snail', props.geo.snail, skin('uniform float uHorn;\n' + LIVE_VS.replace('  vP = w;', SNAIL), {}, {}), [one(0.4), one(0.7)], { range: 460, wet: 120 }); }
  own.home = new Home(place, tools, U); own.cat = new Awake(place, tools, U, props.extras.cat); own.rain = new Rain(place, tools, U, (s, l) => floorAt(course, s, Math.sign(l) || 1, Math.max(0, Math.abs(l) - course.edge(s, Math.sign(l) || 1)))); own.life = new Life(place, tools, U); own.glass = new Glass(old, tools, U);
  slim(place, keep); slimSides(place, keep); const parts = stretches(place, { put, keep }, { name: 'first', groups: [[0, 1], [1, 2], [2, 4], [4, 6], [6, 9]], cuts: [290, 1030, 2450, 3180], old: (s) => T - s }), see = place.window; place.window = function (cam, dir, planes, at, back, Q) { see.call(place, cam, dir, planes, at, back, Q); parts(at); const s = T - at; rowsTo(own.floor, s - 420 * Math.max(1, Q.stretch * 0.8), s + back + 8); own.land.visible = s > AT.door - 8; own.quilt.visible = s > 3180 && s < 4640; own.home.show(s); own.cat.share(Q.stretch > 1 ? 1 : Q.close < 0.45 ? 0.5 : 0.8, s); own.life.lamps.visible = s > 500; if (this.base) this.base.visible = s > 60 || s < AT.finish + 60; };
}
/** Draws only the rows of the land between old metres a and b. */
function rowsTo({ g, rows }, a, b) { const find = (s) => { let lo = 0, hi = rows.length; while (lo < hi) { const k = (lo + hi) >> 1; if (rows[k][0] < s) lo = k + 1; else hi = k; } return lo; }, i = Math.max(0, find(a) - 1), j = find(b), from = rows[Math.min(i, rows.length - 1)][1], to = j >= rows.length ? g.index.count : rows[j][1]; g.setDrawRange(from, Math.max(0, to - from)); }

/** Lightning: where it strikes, how bright, how far to the right of our way it stands (radians). The first one shows who sits there. */
const BOLTS = [[5010, 1.0, 0.05], [4700, 0.6, -0.3], [4300, 0.9, 0.12], [4001, 0.7, 0.35], [3764, 1.0, -0.06], [3590, 0.5, 0.3], [3130, 0.6, -0.2], [2934, 1.0, 0.16]];
/** What moves. Returns move(t: clock, h: seconds passed, s: OLD metre of the car). */
export function alive(place) {
  const { plain: course, light, cars, mine: M } = place, { U } = light, N = numbers, car = new V3(), row = {}; let last = null, turn = 0, v = 0, bolt = 9, power = 0; const quiet = {}, loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    const wrapped = U.uWrap.value.x !== turn, past = last, jump = last === null || (!wrapped && Math.abs(s - last) > 60); turn = U.uWrap.value.x; if (!jump && h > 0 && !wrapped) v = clamp((last - s) / h, 0, 110); last = s; { const c = cars.uCars.value[0]; course.row(s, row); car.set(c.x, row.y, c.y); } const lat = (car.x - row.x) * Math.cos(row.th) + (car.z - row.z) * Math.sin(row.th), calm = NOW.calm = !!place.calm;
    // the weather
    const hard = sstep(AT.dry - 30, AT.dry + 130, s), open = sstep(AT.dry + 90, AT.dry - 70, s); if (jump) bolt = 9; else for (const [b, k, a] of BOLTS) if (past > b && s <= b) { bolt = 0; power = k; N.uZap.value.set(-Math.sin(row.th + a), Math.cos(row.th + a), 0, b % 97 / 97); place.say?.('storm-thunder', { volume: 0.5 * k, rate: 0.85, delay: 0.5 }); } bolt += h; const flash = bolt < 1.2 ? power * (Math.exp(-bolt * 11) + (bolt > 0.15 ? 0.85 * Math.exp(-(bolt - 0.15) * 7) : 0)) * (calm ? 0.25 : 1) : 0, wet = s < AT.door ? 0 : 0.45 + 0.55 * sstep(400, AT.dry, s), room = sstep(AT.door + 6, AT.door - 30, s) * (1 - sstep(AT.finish + 90, AT.finish + 10, s));
    N.uZap.value.z = calm ? 0 : flash * 1.2; N.uStorm.value.set(wet, flash, hard, open * sstep(500, 900, s)); U.uBolt.value = Math.max(U.uBolt.value, flash * 0.8); U.uMoon.value.w *= open; U.uStars.value *= open; const day = sstep(260, -30, s); N.uSunIn.value.copy(SUN).multiplyScalar(s < 90 ? 1 : 0); N.uRoomAmb.value.set(0.38, 0.30, 0.26).multiplyScalar(room * (0.7 + 0.3 * day)); N.uLift.value = (calm ? 0.35 : 1) * sstep(-170, -360, s) * (1 - 0.75 * sstep(-560, -760, s)); N.uBow.value = 0.8 * sstep(AT.finish + 20, AT.finish - 60, s);
    N.uCarS.value = T - s; N.uGlow_.value.set(sstep(AT.ringEnd + 260, AT.ringEnd + 20, s) * (1 - sstep(AT.ring - 60, AT.ring - 200, s)), sstep(3500, 3250, s) * (0.92 + 0.08 * Math.sin(t * 23)) * (s > 2600 ? 1 : 0), sstep(1100, 500, s), 1); N.uOpenSky.value = 0.9; N.uOpen.value = s < AT.finish + 60 ? 1 : 0; N.uClear.value = sstep(500, 100, s); N.uBehind.value = 0; N.uLemon.value.set(0, 0, 1);
    M.rain.move(h, s, lat, v, s < AT.dry - 10 ? 0 : 0.15 + 0.85 * hard); M.cat.move(t, h, s, v, car, jump, sstep(4700, 4440, s) * (1 - sstep(3380, 3250, s)) * 0.8 + 0.2, wet, flash); M.life.move(t, h, s, N, 0.9 * open * sstep(300, 700, s)); M.glass.drink.visible = M.glass.shell.visible = s > 4900;
    if (!place.loop) return; loop('storm-rumble', 0.22 * hard, 0.8); loop('jungle-fire', 0.40 * sstep(AT.ringEnd + 100, AT.ringEnd - 60, s) * (1 - sstep(AT.ring, AT.ring - 120, s)), 0.8); loop('jungle-dawn', 0.45 * sstep(900, 300, s) * (1 - 0.6 * room), 1.05); loop('jungle-trunk', s < AT.potsEnd + 4 && s > AT.pots ? 0.6 : 0, 1.15); loop('jungle-planks', (s < 550 && s > 436) || (s < AT.land && s > AT.ruler) || (s < AT.trainEnd && s > AT.train) || (s > 4452 && s < 4760) || (s < AT.books && s > AT.booksEnd) ? 0.42 : 0, 1.0);
    if (h > 0 && past !== null && !jump) { const pass = (q) => past > q && s <= q; if (pass(AT.dry - 40)) place.say?.('jungle-out', { volume: 0.5, rate: 0.9 }); if (pass(AT.lip - 100)) place.say?.('jungle-ford', { volume: 0.32, rate: 1.35 }); if (pass(AT.finish + 60)) place.say?.('jungle-out', { volume: 0.6, rate: 1.1 }); }
  };
}
