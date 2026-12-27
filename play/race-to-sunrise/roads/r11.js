// r11, Tiny garden: the cars are as small as beetles. From the back door over the terrace, through grass like towers, round a snail, under glowing mushrooms, through flower pots and the garden hose, off a ruler over the pond, over the roofs of a toy train,
// round a hill that breathes and has a face, and over the breakfast cloth into a sun that rises behind a glass of lemonade. One metre of the game is one centimetre of the garden.
// r11/shape.js numbers of the road, the snail, the dew     r11/land.js ground     r11/plan.js what stands where     r11/look.js GLSL     r11/life.js small life     r11/cat.js the cat     r11/glass.js the lemonade
import * as THREE from 'three';
import { V3, clamp, sstep, lin } from '../util.js';
import { MIRROR_UV, propFS } from '../shaders.js';
import { SHAPE, RULES, AT, CUT } from './r11/shape.js';
import { SURFACE, SIDE, PROP, SKY, LAND_VS, LAND_FS, QUILT_VS, QUILT_FS, LIVE_VS, BASE as FLAT, treeLine } from './r11/look.js';
import { fill, living, HANG, RANGES } from './r11/plan.js';
import { floor, quilt } from './r11/land.js';
import { Life } from './r11/life.js';
import { Cat } from './r11/cat.js';
import { Glass } from './r11/glass.js';
import { slim, slimSides, stretches } from './r11/lean.js';

export { SURFACE, SIDE, PROP, SKY };
const none = new V3(0, 0, 0);
const night = { uSkyTop: lin('#050b28', 0.8), uSkyMid: lin('#0e1d48', 0.9), uSkyHor: lin('#28467c', 0.95), uSkySun: lin('#3a5a8c', 0.95), uSunCol: none, uCloudLit: new V3(0.24, 0.32, 0.54), uCloudAmb: lin('#242a5a', 0.30), uHazeA: lin('#2a4478', 0.52), uHazeB: lin('#3e3468', 0.50), uAmb: lin('#3c4e90', 0.66), density: 0.0016, height: 90, far: 0.5 };
const lawn = { ...night, uSkyHor: lin('#1f5068', 0.95), uHazeA: lin('#1c5260', 0.50), uHazeB: lin('#23406e', 0.52), uAmb: lin('#30567c', 0.66), density: 0.0034, height: 60, far: 0.35 };
const ring = { ...night, uSkyHor: lin('#2a3a78', 0.9), uHazeA: lin('#1a5a74', 0.50), uHazeB: lin('#48307c', 0.52), uAmb: lin('#34467e', 0.58), density: 0.0040, height: 44, far: 0.25 };
const tools = { ...night, uSkyHor: lin('#33507e', 0.95), uAmb: lin('#465c92', 0.72), density: 0.0022, height: 70 };
const pond = { ...night, uSkyTop: lin('#071034', 0.85), uSkyMid: lin('#152a60', 0.95), uSkyHor: lin('#3a6096', 1.0), uHazeA: lin('#345c8c', 0.58), uHazeB: lin('#4a4684', 0.56), uAmb: lin('#4a649e', 0.78), density: 0.0013, height: 70, far: 0.7 };
const hour = { uSkyTop: lin('#0c1846', 0.9), uSkyMid: lin('#2a3a7c', 1.0), uSkyHor: lin('#6a5c98', 1.0), uSkySun: lin('#c06a86', 1.1), uSunCol: none, uCloudLit: new V3(0.60, 0.26, 0.34), uCloudAmb: lin('#343c7c', 0.45), uHazeA: lin('#54609c', 0.60), uHazeB: lin('#7a5688', 0.60), uAmb: lin('#5a68a4', 0.82), density: 0.0010, height: 80, far: 0.75 };
const rose = { uSkyTop: lin('#20397c', 0.95), uSkyMid: lin('#6a6cae', 1.0), uSkyHor: lin('#e08c90', 1.05), uSkySun: lin('#ff9060', 1.4), uSunCol: new V3(1.7, 0.70, 0.34), uCloudLit: new V3(1.9, 0.70, 0.55), uCloudAmb: lin('#5c60a0', 0.5), uHazeA: lin('#c08298', 0.76), uHazeB: lin('#a074a0', 0.74), uAmb: lin('#7678b0', 0.86), density: 0.0010, height: 80, far: 0.95 };
const sun = { uSkyTop: lin('#3a6ab4', 1.0), uSkyMid: lin('#9ab0d0', 1.05), uSkyHor: lin('#ffc094', 1.15), uSkySun: lin('#ffae58', 1.6), uSunCol: new V3(5.0, 2.7, 1.05), uCloudLit: new V3(3.0, 1.45, 0.8), uCloudAmb: lin('#8088b4', 0.62), uHazeA: lin('#ecb08c', 0.92), uHazeB: lin('#cc9ca4', 0.88), uAmb: lin('#8894bc', 0.88), density: 0.0006, height: 120, far: 1 };

const round = (r, m, n = 8, x = r, y = r * 0.86) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI + 0.5 - (i / n) * (Math.PI + 1.0); return [x + Math.cos(a) * r, y + Math.sin(a) * r, m]; }), HEX = Array.from({ length: 6 }, (_, i) => { const a = Math.PI + 0.35 - i * Math.PI / 3 * 0.9; return [0.62 + Math.cos(a) * 0.62, 0.50 + Math.sin(a) * 0.62, 20]; });
const W = { pencil: HEX, twine: round(0.42, 21), log: round(0.85, 22, 7), brick: [[0.0, -0.1, 23], [0.04, 1.25, 23], [0.2, 1.4, 23], [2.2, 1.4, 23], [2.4, -0.4, 23]], plank: [[0, -0.1, 24], [0.02, 0.5, 24], [0.5, 0.52, 24], [0.55, -12, 24]], wagon: [[0.0, -0.1, 25], [0.04, 0.7, 25], [0.42, 0.72, 25], [0.55, -0.3, 25], [0.6, -9.6, 25]], wool: round(0.52, 26), tape: [[0.95, 0.75, 27], [0.99, 2.85, 27], [1.03, 2.85, 27], [1.07, 0.75, 27]], straw: round(0.60, 28), block: [[0, -0.1, 29], [0.02, 0.8, 29], [0.7, 0.82, 29], [0.75, -11, 29]], stone: [[0, -0.1, 30], [0.02, 0.5, 30], [1.6, 0.5, 30], [1.7, -13, 30]] };
const tape = (from, to, side) => ({ from, to, step: 4, profile: W.tape, side }), tones = (...c) => c.map((x) => lin(x)), PETAL = tones('#fff2f6', '#ffd0e0', '#ffffff', '#f6e2ff'), LEAF = tones('#6f8f2c', '#a7b43a', '#46702a', '#c49a3e'), SPORE = tones('#6af0ea', '#b088ff', '#c8fff8', '#e0d0ff'), TULIP = tones('#ff6a48', '#ffc04a', '#ff86a8', '#fff0dc'), MOTH = tones('#c8bca8', '#7a6c60'), WHITE = tones('#fff4d8', '#d8b070');
export const road = {
  ...SHAPE, ...RULES, seed: 11011, props: 'r11/garden.bin', skies: ['r8/dawn.webp'], ranges: RANGES,
  asphalt: [[-356, AT.lip], [AT.land, AT.end - 10]],
  sides: [
    { from: -356, to: AT.terrace + 4, step: 7, profile: W.pencil }, { from: AT.terrace + 4, to: AT.lawn + 2, step: 6, profile: W.plank }, { from: AT.lawn + 2, to: AT.ring - 4, step: 5, profile: W.twine }, { from: AT.ring - 4, to: AT.tools - 6, step: 5, profile: W.log },
    { from: AT.tools - 6, to: CUT.from - 1, step: 7, profile: W.brick, side: CUT.side }, { from: AT.tools - 6, to: AT.ruler - 2, step: 7, profile: W.brick, side: -CUT.side }, { from: CUT.to + 1, to: AT.ruler - 2, step: 7, profile: W.brick, side: CUT.side }, { from: CUT.from, to: CUT.to, step: 10, profile: [[0, -0.1, 23], [0.03, 1.3, 23], [0.9, 1.4, 23], [1.75, 1.3, 23], [1.8, -0.1, 23]], side: CUT.side, inner: true },
    { from: AT.ruler - 2, to: AT.lip, step: 5, profile: W.plank }, { from: AT.land, to: AT.train - 1, step: 6.5, profile: W.block }, { from: AT.train - 1, to: AT.trainEnd + 4, step: 5, profile: W.wagon }, { from: AT.trainEnd + 4, to: AT.quilt - 12, step: 6, profile: W.block }, { from: AT.quilt - 12, to: AT.quiltEnd + 6, step: 5, profile: W.wool }, { from: AT.quiltEnd + 6, to: AT.cloth - 38, step: 5, profile: W.twine }, { from: AT.cloth - 38, to: AT.end - 10, step: 6, profile: W.straw },
    tape(148, 296, -1), tape(598, 752, 1), tape(828, 1002, -1), tape(1328, 1472, -1), tape(1528, 1782, 1), tape(1848, 2102, -1), tape(AT.turn - 6, AT.turnEnd - 14, -1), tape(4236, 4420, 1), tape(4508, 4662, -1),
  ].sort((a, b) => a.from - b.from),
  sounds: ['r8'], bed: 'jungle-bed', music: 'music-r8', splash: 'splash', dust: [0.40, 0.34, 0.24, 0.35], show: { s: 60, lat: 0.3 }, windows: [-1e4, -1e4], base: { from: -1e6, to: 1e6 }, weather: { fall: 0.25, streak: 1, width: 1.8, round: true, tint: [0.75, 0.95, 0.85] }, gaze: { az: 0, swing: 0.6, lift: 0.75 }, coat: { soil: [0.10, 0.085, 0.05], dust: 0.15, snow: 0 },
  // what whirls up behind the cars and flies up before them (life.js): petals on the terrace, leaves of grass, spores, fluff of the blanket, petals of the tulips; the birds are moths
  life: { swirl: [[0, 0.09, 'petal', PETAL, 0.20, 0.6], [0.09, 0.26, 'leaf', LEAF, 0.20, 0.7], [0.26, 0.38, 'snow', SPORE, 0.09, 0.8], [0.38, 0.60, 'leaf', LEAF, 0.18, 0.45], [0.60, 0.81, 'snow', PETAL, 0.07, 0.35], [0.81, 1, 'petal', TULIP, 0.24, 1]], start: [[0.03, 7, MOTH, 0.9], [0.15, 8, MOTH, 0.8], [0.31, 8, SPORE, 0.7], [0.91, 7, WHITE, 0.6]], cheer: ['#ffb43a', '#fff0d8', '#ff5a4a', '#8adf5a'].map((c) => lin(c)) },
  light: {
    looks: [night, lawn, ring, tools, pond, hour, rose, sun], keys: [[AT.terrace, 0], [AT.lawn + 60, 1], [AT.ring - 60, 1], [AT.ring + 60, 2], [AT.ringEnd - 60, 2], [AT.ringEnd + 90, 3], [AT.ruler - 60, 3], [AT.lip - 10, 4], [AT.toysEnd, 4], [AT.turn, 5], [AT.face + 40, 5], [AT.quiltEnd - 20, 6], [AT.finish - 440, 6], [AT.finish - 60, 7]],
    night: [AT.paws, AT.quiltEnd + 60], dawn: [AT.quiltEnd - 60, AT.finish - 80], moon: { heading: 1.97, up: 0.235 }, sun: { side: 0, height: [[AT.paws, -0.06], [AT.cloth, -0.02], [AT.finish - 430, 0.046], [AT.finish - 130, 0.125], [AT.finish + 400, 0.135]], rise: 0.05 },
    rain: [[0, 0]], wet: [[0, 0.55], [420, 0.55], [470, 0.3], [560, 0.62], [1460, 0.62], [1540, 0.5], [2160, 0.5], [2220, 0.42], [2660, 0.42], [2720, 0.3], [3060, 0.35], [3330, 0.3], [3390, 0], [AT.quiltEnd, 0], [AT.beds, 0.25], [AT.cloth - 60, 0.2], [AT.cloth, 0.10], [AT.finish, 0.10]], exposure: [[0, 1.4], [440, 1.4], [560, 1.45], [1480, 1.4], [1560, 1.25], [2140, 1.25], [2220, 1.35], [3300, 1.35], [AT.turn, 1.4], [AT.face, 1.35], [AT.quiltEnd, 1.05], [AT.finish - 300, 0.92], [AT.finish, 0.84], [AT.finish + 700, 0.78]],
  },
};
let middle = [0, 0]; export const BASE = (course) => { const p = course.place(AT.basin, 0, 0, new V3()); middle = [p.x, p.z]; return FLAT(MIRROR_UV, middle); };
export const build = (P) => fill(P);

/** The line of the trees round the horizon as a strip of 4096 x 1 points. */
const trees = () => { const { data, width } = treeLine(), H = Uint16Array.from(data, (x) => THREE.DataUtils.toHalfFloat(x)), t = new THREE.DataTexture(H, width, 1, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
const numbers = { uCarS: { value: 0 }, uPurr: { value: 0 }, uGlow_: { value: new THREE.Vector4() }, uLemon: { value: new V3() }, uSnail: { value: 9 }, uHorn: { value: 0 }, uOpenSky: { value: 1 }, uOpen: { value: 0 }, uRing: { value: new V3() }, uClear: { value: 0 }, uBehind: { value: 0 }, uTrees: { value: trees() } };
export const uniforms = () => numbers;

/** The vertex program of the snail: it pulls its horns in. */
const SNAIL_VS = 'uniform float uHorn;\n' + LIVE_VS.replace('  vP = w;', '  if (aKey.x < -.72 && aKey.y > .01 && aMat > 63.5 && aMat < 71.5) { vec3 b = vec3(-4.9, 3.5, sign(p.z) * .55) * iB.xyz; p = b + (p - b) * (1. - .86 * uHorn); w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; } else if (aMat < 64.5) w.y += .07 * sin(position.x * 2.6 + uTime * 1.6) * smoothstep(3., .5, p.y);\n  vP = w;');
export function more(place, { put, keep, material, long, shared }) {
  const { course, light, kits, props } = place, own = place.mine = {}, U = { ...light.R, ...numbers, uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: place.signal, uFacade: { value: shared.facades[0] } }, TWO = { side: THREE.DoubleSide };
  const g = long(floor(course), 420); own.land = put(g.g, material(LAND_VS, LAND_FS, U, TWO), 5, false); own.quilt = put(keep(quilt(course)), material(QUILT_VS, QUILT_FS, U, TWO), 5, false);
  // plants that bend, tulips that open, wings, fish, the snail: the same materials with a livelier vertex program
  const skin = (vs, options, defines) => material(vs, propFS(PROP), U, options, { ROOMS: 1, ...defines }), leafy = skin(LIVE_VS, TWO, { PLANT: 1 }), KIND = { tulip: skin(LIVE_VS, TWO, { PLANT: 1, TULIP: 1 }), firefly: skin(LIVE_VS, TWO, { WING: '24.' }), moth: skin(LIVE_VS, TWO, { WING: '9.' }), hang: skin(LIVE_VS, TWO, { HANG: 1 }), koi: skin(LIVE_VS, TWO, { FISH: 1 }) };
  for (const k in living) kits.add(k, props.geo[k], (HANG.includes(k) ? KIND.hang : KIND[k]) || leafy, living[k], { range: RANGES[k] ?? 300, order: k.startsWith('tuft') ? 2.5 : 2, wet: k.startsWith('tuft') || k === 'daisy' ? 90 : k.startsWith('shroom') || k === 'physalis' ? 150 : 60, far: props.geo[k + '_far'], farFrom: 130 });
  { const r = course.row(AT.snail, {}); kits.add('snail', props.geo.snail, skin(SNAIL_VS, {}, {}), [{ x: r.x, y: r.y, z: r.z, base: r.y, yaw: r.th, sx: 0.92, sy: 0.92, sz: 0.92, col: new V3(0.5, 0.4, 0.3), seed: 0.4, s: AT.snail, lat: 0, dir: 1, street: 1, r: 10 }], { range: 420, wet: 120 }); }
  own.life = new Life(place, { put, keep, material }, U, skin(LIVE_VS, {}, {})); own.cat = new Cat(place, { put, keep, material }, U, props.extras); own.glass = new Glass(place, { put, keep, material }, U);
  slim(place, keep); slimSides(place, keep); const parts = stretches(place, { put, keep }, { name: 'surface', groups: [[0, 1], [1, 3], [3, 5], [5, 8]], cuts: [1030, 2450, 3180] }), see = place.window; place.window = function (cam, dir, planes, at, back, Q) { see.call(place, cam, dir, planes, at, back, Q); parts(at); own.quilt.visible = at > AT.train - 200 && at < AT.quiltEnd + 60; own.cat.share(Q.stretch > 1 ? 1 : Q.close < 0.45 ? 0.5 : 0.8, at); };
}

/** What moves. Returns move(t: clock, h: seconds passed, s: metre of the car). */
export function alive(place) {
  const { course, light, cars, mine: M } = place, { U } = light, N = numbers, car = new V3(); let past = null, purr = 0; const quiet = {};
  const loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    { const c = cars.uCars.value[0]; car.set(c.x, course.y(s), c.y); } N.uCarS.value = s; const dawn = U.uDawn.value;
    N.uGlow_.value.set(sstep(AT.ring - 260, AT.ring - 20, s) * (1 - sstep(AT.ringEnd + 60, AT.ringEnd + 200, s)), sstep(AT.lip + 60, AT.train + 10, s) * (0.92 + 0.08 * Math.sin(t * 23)), 1 - sstep(300, 700, s), 1);
    N.uOpenSky.value = s > AT.tools ? 1 : 0.8; N.uOpen.value = sstep(AT.quiltEnd - 60, AT.beds, s); N.uBehind.value = sstep(AT.lip, AT.train, s) * (1 - sstep(AT.ears, AT.turn, s)); N.uClear.value = sstep(AT.quiltEnd, AT.cloth, s);
    N.uPurr.value = M.cat.move(t, h, s, car, sstep(AT.turn, AT.paws, s) * (1 - U.uDawn.value) * 0.8); M.life.move(t, h, s, N); M.glass.move(s, U.uSun.value, clamp(U.uSunCol.value.x / 4, 0, 1.2), N.uLemon.value);
    if (!place.loop) return;
    // what one hears: the night of the forest, its fireflies, planks, a wooden tube. The purring is the plank bridge, very slow, louder with every breath in
    const near = sstep(AT.quilt - 40, AT.flank + 20, s) * (1 - sstep(AT.paws + 40, AT.quiltEnd, s)), D = M.cat.head.distanceTo(car); purr = near * (0.30 + 0.70 * N.uPurr.value) * (0.45 + 0.75 * Math.exp(-D / 90)); loop('jungle-planks', Math.max(purr * 0.9, ((s > AT.terrace + 4 && s < AT.lawn) || (s > AT.ruler && s < AT.lip) || (s > AT.train && s < AT.trainEnd) || (s > AT.quiltEnd + 8 && s < AT.cloth - 40)) ? 0.42 : 0), purr > 0.02 ? 0.36 + 0.05 * N.uPurr.value : 1.0); loop('jungle-fire', 0.42 * sstep(AT.ring - 100, AT.ring + 60, s) * (1 - sstep(AT.ringEnd, AT.ringEnd + 120, s)) + 0.12 * sstep(AT.lawn, AT.lawn + 80, s) * (1 - sstep(AT.ring - 60, AT.ring + 60, s)), 0.8);
    const tube = [[AT.pots, AT.potsEnd]].some(([a, b]) => s > a - 4 && s < b) ? 0.6 : 0; loop('jungle-trunk', tube, 1.15); loop('jungle-dawn', 0.55 * sstep(AT.quiltEnd, AT.cloth, s), 1.1);
    if (h > 0 && past !== null) { const pass = (m) => past < m && s >= m && s - past < 30; if (pass(AT.clock - 10)) place.say?.('jungle-out', { volume: 0.40, rate: 1.5 }); if (pass(AT.lip + 100)) place.say?.('jungle-ford', { volume: 0.32, rate: 1.35 }); if (pass(AT.quiltEnd)) place.say?.('jungle-out', { volume: 0.55, rate: 1.0 }); } past = s;
  };
}
