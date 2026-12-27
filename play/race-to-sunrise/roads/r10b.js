// r10b, the second side of Midnight fair: "Winter fair". The same fair in snow under a dark blue sky: from the pier over the frozen sea, past the duck with its knitted hat, up the coaster that r10 rolls down, through mirrors and ghost train and out of the laughing mouth,
// up the frozen slide to the hub of the big wheel, and from there over a ski jump, 300 metres through hoops of light above the whole lit fair, down into the main street and out on the ice, through the giant tree of lights into the first sun.
//   r10b/shape.js numbers     r10b/snow.js r10's shaders with snow     r10b/plan.js what stands where     r10b/tree.js lights of the tree     everything else is r10's own (r10.js and roads/r10/)
// Metres here are the old ones (moon gate 92, pier 4150) and fall while the car drives; m() turns them into metres of this race.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin, TAU } from '../util.js';
import { MIRROR_UV } from '../shaders.js';
import * as SH from '../shaders.js';
import { backwards } from '../course.js';
import * as fair from './r10.js';
import { LAND_VS } from './r10/look.js';
import { RANGES as OLD } from './r10/plan.js';
import { MAZE } from './r10/plan.js';
import { floor } from './r10/land.js';
import { Rides } from './r10/rides.js';
import { Maze } from './r10/maze.js';
import { Life } from './r10/life.js';
import { Air } from './r10/air.js';
import { fill, RANGES, glows } from './r10b/plan.js';
import { SURFACE, SIDE, PROP, SKY, LAND_FS, BASE as ICE } from './r10b/snow.js';
import { Tree } from './r10b/tree.js';
import { AT, FROM, TO, T, STEP, PACE, POOLS, forward, live, slow, look, over, m } from './r10b/shape.js';

export { SURFACE, SIDE, PROP, SKY };
const none = new V3(0, 0, 0);
// ------------------------------------------------------------------ light: deep blue winter night, warm lamps, coloured shadows; then a band of rose over the ice, and the sun
const night = { uSkyTop: lin('#050c30', 0.85), uSkyMid: lin('#0c2058', 0.95), uSkyHor: lin('#2a4684', 1.0), uSkySun: lin('#4a4a8c', 1.0), uSunCol: none, uCloudLit: new V3(0.20, 0.30, 0.54), uCloudAmb: lin('#4a2c5c', 0.34), uHazeA: lin('#31549a', 0.56), uHazeB: lin('#7a4268', 0.54), uAmb: lin('#4668b8', 0.74), density: 0.0024, height: 60, far: 0.5 };
const high = { ...night, uHazeA: lin('#2c4e92', 0.52), uHazeB: lin('#5c3c74', 0.48), density: 0.0014, height: 40, far: 0.65 };
const mirrors = { ...night, uSkyHor: lin('#2a3c7a', 0.9), uAmb: lin('#5a66b0', 0.70), uHazeA: lin('#22346e', 0.50), uHazeB: lin('#4a2a62', 0.50), density: 0.0040, height: 60, far: 0.1 };
const ghost = { ...night, uAmb: lin('#5a3aa8', 0.62), uHazeA: lin('#30185c', 0.50), uHazeB: lin('#14484a', 0.50), density: 0.0055, height: 300, far: 0 };
const water = { ...night, uHazeA: lin('#2c6498', 0.56), uHazeB: lin('#5a4a88', 0.50), uAmb: lin('#4a78c0', 0.78), density: 0.0018 };
const blue = { uSkyTop: lin('#07113f', 0.95), uSkyMid: lin('#183078', 1.0), uSkyHor: lin('#6a5a9c', 1.0), uSkySun: lin('#c4707c', 1.1), uSunCol: none, uCloudLit: new V3(0.52, 0.32, 0.48), uCloudAmb: lin('#30387c', 0.40), uHazeA: lin('#3c54a0', 0.58), uHazeB: lin('#80588c', 0.54), uAmb: lin('#4662b4', 0.74), density: 0.0009, height: 60, far: 0.85 };
const rose = { uSkyTop: lin('#16307c', 1.0), uSkyMid: lin('#5a78bc', 1.05), uSkyHor: lin('#f0a89c', 1.1), uSkySun: lin('#ff9c7c', 1.3), uSunCol: none, uCloudLit: new V3(1.7, 0.72, 0.62), uCloudAmb: lin('#5a68a8', 0.50), uHazeA: lin('#a894bc', 0.76), uHazeB: lin('#d0949c', 0.72), uAmb: lin('#7c90cc', 0.84), density: 0.0008, height: 70, far: 0.92 };
const sun = { uSkyTop: lin('#2c5cac', 1.05), uSkyMid: lin('#8cacd8', 1.08), uSkyHor: lin('#ffd0ac', 1.2), uSkySun: lin('#ffb070', 1.55), uSunCol: new V3(4.8, 2.7, 1.3), uCloudLit: new V3(2.8, 1.45, 0.95), uCloudAmb: lin('#8098c8', 0.62), uHazeA: lin('#e8bca8', 0.92), uHazeB: lin('#c0b0c8', 0.86), uAmb: lin('#90a4d4', 0.86), density: 0.0005, height: 120, far: 1 };

const { sides } = fair.road, prof = (from) => sides.find((q) => q.from === from).profile, W = { street: prof(-356), deck: prof(486), slide: prof(AT.slide - 6), bank: prof(AT.slideEnd), ghost: prof(AT.mouth - 1), fence: prof(AT.ghostEnd + 2), maze: prof(AT.maze - 14), rails: sides.find((q) => q.from === AT.lift && q.side === 1).profile, pier: prof(AT.land > 4000 ? AT.land : 4095), bar: sides.at(-1).profile, ice: [[0, -0.1, 27], [0.3, 0.42, 27], [1.2, 0.62, 27], [2.6, 0.2, 27], [4.2, -1.0, 27]]                                                    /* banks of snow */, hill: [[0, -0.05, 26], [0.02, 0.42, 26], [0.34, 0.46, 26], [0.36, -1, 25]] };
const PIER = 4170, plain = { ...fair.road, ...forward, asphalt: [[FROM + 8, AT.land], [AT.lip, TO - 8]], sides: [
  { from: FROM + 10, to: AT.water, step: 8, profile: W.ice }, { from: AT.water, to: 470, step: 6, profile: W.street }, { from: 470, to: AT.land, step: 4, profile: W.hill }, { from: AT.lip, to: AT.slide - 6, step: 6, profile: W.deck }, { from: AT.slide - 6, to: AT.slideEnd, step: 5, profile: W.slide }, { from: AT.slideEnd, to: AT.mouth - 1, step: 5, profile: W.bank }, { from: AT.mouth - 1, to: AT.ghostEnd + 2, step: 5, profile: W.ghost }, { from: AT.ghostEnd + 2, to: AT.maze - 14, step: 6, profile: W.fence },
  { from: AT.maze - 14, to: AT.mazeEnd + 14, step: 7, profile: W.maze }, { from: AT.mazeEnd + 14, to: AT.lift, step: 6, profile: W.fence }, { from: AT.lift, to: AT.coasterEnd, step: 5, profile: W.deck, side: -1 }, { from: AT.lift, to: AT.coasterEnd, step: 5, profile: W.rails, side: 1 }, { from: AT.coasterEnd, to: 3950, step: 5, profile: W.deck }, { from: 3950, to: 4090, step: 7, profile: W.ice }, { from: 4090, to: PIER, step: 5, profile: W.deck }, { from: PIER, to: TO - 10, step: 8, profile: W.pier }, { from: PIER, to: TO - 10, step: 16, profile: W.bar },
] };
const tones = (...c) => c.map((x) => lin(x)), FLAKE = tones('#e6eefc', '#cfdcf4', '#ffffff', '#ffe6d0'), GULL = tones('#c4d0e8', '#6a789a'), DOVE = tones('#c8c4d8', '#6c6886');
export const road = backwards(plain, {
  id: 'r10b', seed: 100100, surface: 'ice', props: ['r10/fair.bin', 'r10b/winter.bin'], start: m(AT.start), finish: m(AT.finish), loop: { at: m(AT.loop), length: STEP }, live, slow, look, over, pace: PACE.map(([s, v]) => [m(s), v]).reverse(), sectors: [m(2990), m(1660)], pools: POOLS.map(([s, lat, l, w]) => [m(s), -lat, l, w]),
  jump: { lip: m(AT.lip), land: m(AT.land), touch: m(AT.touch), rise: 0.09, look: 1.6 }, boards: [[3392, 3192, 1, 1.12], [3742, 3572, -1, 1.12], [494, 352, -1, 0.40], [304, 156, 1, 0.40]].map(([a, b, sd, h]) => [m(a), m(b), -sd, h]), ranges: { ...OLD, ...RANGES }, show: { s: m(AT.start - 20), lat: 0.3 }, windows: [-1e4, -1e4], base: { from: -1e6, to: 1e6 },
  sounds: ['r7', 'r4'], bed: 'r7-bed', music: 'music-r7', splash: 'splash', dust: [0.72, 0.80, 0.95, 0.35], weather: { fall: 1.1, width: 1.7, round: true, tint: [1.0, 1.05, 1.2] }, gaze: { az: 0, swing: 0.5, lift: 0.8 }, coat: { soil: null, snow: [[0, 1, 0.30]] },
  life: { swirl: [[0, 0.44, 'snow', FLAKE, 0.11, 1], [0.44, 0.60, 'petal', tones('#7a4aff', '#3ad68a', '#c05aff', '#2a9a8a'), 0.10, 0.2], [0.60, 1, 'snow', FLAKE, 0.11, 1]], start: [[0.05, 7, GULL, 1.0], [0.17, 7, GULL, 1.0], [0.42, 6, DOVE, 0.62], [0.70, 7, DOVE, 0.62], [0.865, 9, DOVE, 0.62], [0.95, 7, GULL, 1.0]], cheer: tones('#ff4f5a', '#ffd34a', '#7ac8ff', '#fff0d8') },
  light: {
    looks: [night, high, mirrors, ghost, water, blue, rose, sun], keys: [[m(3900), 0], [m(3600), 1], [m(2560), 1], [m(2470), 2], [m(2190), 2], [m(2100), 3], [m(1700), 3], [m(1610), 4], [m(1260), 4.25], [m(980), 5], [m(500), 5.05], [m(180), 5.5], [m(-60), 6], [m(-420), 6.4], [m(-560), 7]],
    night: [m(1300), m(700)], dawn: [m(300), m(-700)], moon: { heading: 3.75, up: 0.34 }, sun: { side: 0.0, height: [[m(300), -0.05], [m(-200), -0.026], [m(-560), 0.016], [m(-1100), 0.04]], rise: 0.05 },
    rain: [[m(5200), 0.55], [m(2480), 0.5], [m(2440), 0.35], [m(2110), 0.3], [m(2085), 0], [m(1662), 0], [m(1640), 0.5], [m(900), 0.4], [m(500), 0.35], [m(-200), 0.2], [m(-600), 0.12]], wet: [[m(5200), 0.55], [m(2470), 0.5], [m(2440), 0.9], [m(2190), 0.9], [m(2090), 0.4], [m(1650), 0.5], [m(1262), 0.8], [m(985), 0.7], [m(860), 0.5], [m(500), 0.6], [m(-100), 0.7], [m(-600), 0.75]], exposure: [[m(5200), 1.25], [m(2200), 1.22], [m(2080), 1.35], [m(1700), 1.35], [m(1600), 1.2], [m(900), 1.2], [m(520), 1.2], [m(300), 1.06], [m(-300), 0.92], [m(-600), 0.82]],
  },
});
export const BASE = () => ICE(MIRROR_UV);
export const build = (P) => fill(P);

const numbers = Object.fromEntries(Object.entries(fair.uniforms()).map(([k, { value }]) => [k, { value: value.clone ? value.clone() : value }]));
export const uniforms = () => numbers;
/** r10's own things look at the road the way it was built. */
const asBuilt = (place) => Object.create(place, { course: { value: place.plain } });
/** The sleigh swings round its axle: its own corner program, the kit's own numbers. */
const SWING = '{ float q = .95 * sin(uTime * 1.25 + iC.a * 20.), ct = cos(q), st = sin(q); p.xy = vec2(p.x * ct - p.y * st, p.y * ct + p.x * st); n.xy = vec2(n.x * ct - n.y * st, n.y * ct + n.x * st); }';
const swinging = () => { const a = 'vec3 p = position * iB.xyz, n = normalize(normal / iB.xyz + 1e-5);'; if (!SH.PROP_VS.includes(a)) throw new Error('r10b: PROP_VS has changed'); return SH.PROP_VS.replace(a, a + ' ' + SWING); };

export function more(place, { put, keep, material, long, shared }) {
  const old = asBuilt(place), { plain: course, light, kits } = place, own = place.mine = {}, U = { ...light.R, ...numbers, uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: place.signal, uFacade: { value: shared.facades[0] } }, tools = { put, keep, material }, g = own.floor = floor(course); keep(g.g);
  own.land = put(g.g, material(LAND_VS, LAND_FS, { ...U, uGlows: { value: Array.from({ length: 24 }, (_, i) => new V3(...(glows[i] || [1e6, 1e6, 1]))) } }, { side: THREE.DoubleSide }), 5, false); own.rides = new Rides(old, tools, U, true); own.maze = new Maze(place, tools, U, { from: T - AT.mazeEnd, to: T - AT.maze, mirrors: MAZE.mirrors.map((s) => T - s).reverse(), light: true }); own.life = new Life(old, tools, U, own.rides, true); own.air = new Air(old, tools, U); own.tree = new Tree(place, tools, U);
  own.wheelSnow = 0; { const K = kits.by.sleigh, vs = material(swinging(), SH.propFS(PROP), U, { side: THREE.DoubleSide }); K.near.m.material = vs; }
  const fly = place.course.fly; { const K = kits.by.hoop; K.items.forEach((q, i) => { const s = T - q.tag; q.y = fly.h(s) + 1.4; q.base = q.y; kits.write(K, i); }); const B = kits.by.bigballoon; B.items.forEach((q, i) => { if (q.tag === undefined) return; q.y = fly.h(T - q.tag) + 22; q.base = q.y; kits.write(B, i); }); }
  own.skaters = kits.by.skater.items.map((q, i) => (Array.isArray(q.tag) ? { q, i, tag: q.tag } : null)).filter(Boolean); for (const o of own.skaters) { const [s, l] = o.tag, y = o.tag[4]; course.place(s, l, 0, o.at = new V3()); o.at.y = y ?? kits.by.rink.items.reduce((b, k) => (Math.abs(k.s - s) < 2 ? k.y + 0.05 : b), 3); }
  const see = place.window; place.window = function (cam, dir, planes, at, back, Q) { see.call(place, cam, dir, planes, at, back, Q); const s = T - at, under = s > AT.mouth + 130 && s < AT.ghostEnd - 60; rowsTo(own.floor, s - 620 * Math.max(1, Q.stretch * 0.8), s + back + 8); own.land.visible = !under && s < 3960; if (under) this.sky.visible = this.base.visible = own.life.dots.visible = false; own.maze.window(cam, dir, planes, at, Q.stretch < 0.7 ? 2 : Q.stretch < 1 ? 4 : 6); place.beams.visible = !under && (s > AT.maze && s < 4300 || s < 1300 && s > 300); };
}
/** Draws only the rows of the land between old metres a and b. */
function rowsTo({ g, rows }, a, b) { const find = (s) => { let lo = 0, hi = rows.length; while (lo < hi) { const k = (lo + hi) >> 1; if (rows[k][0] < s) lo = k + 1; else hi = k; } return lo; }, i = Math.max(0, find(a) - 1), j = find(b), from = rows[Math.min(i, rows.length - 1)][1], to = j >= rows.length ? g.index.count : rows[j][1]; g.setDrawRange(from, Math.max(0, to - from)); }

/** What moves. Returns move(t: clock, h: seconds passed, s: OLD metre of the car). */
export function alive(place) {
  const { plain: course, light, cars, mine: M, kits } = place, { U } = light, { rides, maze, life, air, tree } = M, N = numbers, row = {}, wrap = new V3(); let last = null, turn = 0, v = 0; const quiet = {}, loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    const wrapped = U.uWrap.value.x !== turn, past = last, jump = last === null || (!wrapped && Math.abs(s - last) > 60); turn = U.uWrap.value.x; wrap.copy(U.uWrap.value); if (!jump && h > 0 && !wrapped) v = clamp((last - s) / h, 0, 110); last = s;
    const c = cars.uCars.value[0]; course.row(s, row); const lat = (c.x - row.x) * Math.cos(row.th) + (c.y - row.z) * Math.sin(row.th); N.uCarAtW.value.set(c.x, row.y, c.y); U.uCloudTurn.value = 0; N.uSpin.value = (t * (place.calm ? 0.03 : 0.16)) % 1; N.uOut.value = 0.25 * sstep(-200, -800, s); N.uBand.value = sstep(1250, 500, s) * (1 - 0.7 * sstep(-450, -900, s)); N.uFlash.value.w = 0;
    rides.move(t, h, s, N); maze.move(t, h, T - s, -lat, v, jump || past === null ? null : T - past, place.say); life.move(t, h, s, lat, N); air.move(t, s, row.y, rides.turn.value, wrap, true); { const many = s > AT.ghostEnd + 60 ? 0.42 : s > AT.mouth - 20 ? 0 : 0.42; air.many.value.x = many; air.paper.visible = many > 0; } tree.move(t, s, wrap); { const w = maze.twin; N.uTwin.value.set(w ? -w[0] : 0, w ? T - w[1] : 0, w ? 1 : 0, 0); }
    { const k = Math.exp(-(((s - AT.wheel) / 26) ** 2)); if (k > 0.01) { const a = place.calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 9), b = place.calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 9 + s * 0.12 + 2); U.uAmb.value.x += k * (0.6 * a + 0.5 * b); U.uAmb.value.y += k * (0.34 * a + 0.08 * b); U.uAmb.value.z += k * (0.14 * a + 0.24 * b); } }
    // skaters of tin run their circles
    { const K = kits.by.skater; for (const { q, i, tag, at } of M.skaters) { if (tag[0] - s > 60 || s - tag[0] > 420) continue; const [, , R, k] = tag, a = k * TAU + t * (0.32 + 0.12 * Math.sin(k * 40)) * (place.calm ? 0.5 : 1), w = R * (1 + 0.12 * Math.sin(a * 3 + k * 9)); q.x = at.x + Math.cos(a) * w; q.z = at.z + Math.sin(a) * w; q.y = at.y; q.base = at.y; q.yaw = a + Math.PI / 2 + 0.25 * Math.sin(t * 2.4 + k * 20); kits.write(K, i); } }
    if (place.loop) { const wood = sstep(AT.coasterEnd + 20, AT.coasterEnd, s) * (1 - sstep(AT.lift + 20, AT.lift, s)) + sstep(AT.slide + 4, AT.slide - 10, s) * (1 - sstep(AT.lip + 4, AT.lip, s)), go = clamp(v / 60, 0, 1.2); loop('storm-planks', 0.30 * wood * go, 0.7 + 0.4 * go); loop('storm-wind', 0.55 * sstep(AT.lip, AT.lip - 40, s) * (1 - sstep(AT.touch + 40, AT.touch, s)), 0.9); loop('r7-cobble', 0.25 * go * sstep(470, 440, s) * (1 - sstep(-60, -100, s)), 0.8 + 0.3 * go); }
  };
}
