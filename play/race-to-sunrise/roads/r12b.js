// r12b, the second side of Harvest road: "Last harvest". The last night of the harvest, in autumn, and a storm comes in. From the valley, where the balloons are hauled down and one tears loose, through the flood, through the barn where the harvesters sleep, through wheat in the wind,
// through a gate of sheep and a village whose lanterns go out one after the other, right through a giant mill, and up between poplars into the light under a black lid of cloud.
//   r12b/shape.js numbers     r12b/storm.js r12's shaders in the storm     r12b/plan.js what stands where     r12b/balloons.js balloons and the owl     r12b/live.js what moves     r12b/gale.js the wind     everything else is r12's own
// Metres here are the old ones (vines 40, valley 4930) and fall while the car drives; m() turns them into metres of this race.
import * as THREE from 'three';
import { V3, clamp, sstep, lin, keyed } from '../util.js';
import { MIRROR_UV } from '../shaders.js';
import { backwards } from '../course.js';
import * as harvest from './r12.js';
import { floor, VALLEY } from './r12/land.js';
import { Wheat } from './r12/wheat.js';
import { Mist } from './r12/mist.js';
import { fill, RANGES } from './r12b/plan.js';
import { SURFACE, SIDE, PROP, SKY, LAND_VS, LAND_FS, FIELD, BASE as FLOOD } from './r12b/storm.js';
import { AT, FROM, TO, T, STEP, PACE, POOLS, forward, live, slow, look, over, told, m } from './r12b/shape.js';
import { Live, JOINT } from './r12b/live.js';
import { Tied } from './r12b/balloons.js';
import { Gale } from './r12b/gale.js';

export { SURFACE, SIDE, PROP, SKY };
export const { pictures } = harvest;
const none = new V3(0, 0, 0), moon = new V3(0.30, 0.40, 0.50);          // in the dark the light of the moon stands in the place of the sun
// ------------------------------------------------------------------ light: a petrol night with a pale moon; slate and amber in the village; first grey on the ridge; behind the giant mill the morning under a black lid
const night = { uSkyTop: lin('#061521', 0.9), uSkyMid: lin('#0f3444', 1.0), uSkyHor: lin('#2f6068', 1.0), uSkySun: lin('#3f6a70', 1.0), uSunCol: moon, uCloudLit: new V3(0.34, 0.44, 0.52), uCloudAmb: lin('#28485a', 0.42), uHazeA: lin('#24505c', 0.54), uHazeB: lin('#38485e', 0.52), uAmb: lin('#3f6a80', 0.72), density: 0.0013, height: 60, far: 0.6 };
const grass = { ...night, uSkyHor: lin('#3a6a64', 1.0), uHazeA: lin('#2c5c58', 0.52), uHazeB: lin('#4c4a50', 0.50), uAmb: lin('#4a6c78', 0.72), density: 0.0022, height: 40, far: 0.4 };
const flood = { ...night, uSunCol: new V3(0.34, 0.46, 0.54), uHazeA: lin('#2f6c72', 0.62), uHazeB: lin('#3c5c70', 0.58), uAmb: lin('#3f7482', 0.80), density: 0.0036, height: 12, far: 0.5 };
const barn = { ...night, uAmb: lin('#6a4c38', 0.44), uSunCol: none, uHazeA: lin('#5c3c22', 0.48), uHazeB: lin('#4c301c', 0.46), density: 0.0034, height: 200, far: 0.1 };
const field = { ...night, uSkyTop: lin('#081c30', 0.95), uSkyMid: lin('#1c4456', 1.05), uSkyHor: lin('#6a8480', 1.05), uSunCol: new V3(0.62, 0.72, 0.78), uHazeA: lin('#3a5f68', 0.58), uHazeB: lin('#5a5c62', 0.56), uAmb: lin('#4a7086', 0.76), density: 0.0011, far: 0.65 };
const flock = { ...night, uSkyMid: lin('#142c50', 1.0), uSkyHor: lin('#3c5684', 1.0), uSunCol: new V3(0.36, 0.44, 0.58), uHazeA: lin('#28446e', 0.54), uHazeB: lin('#4a4468', 0.52), uAmb: lin('#4a6494', 0.76), density: 0.0024, height: 40, far: 0.4 };
const village = { ...night, uSkyTop: lin('#080d20', 0.9), uSkyMid: lin('#1a2444', 0.95), uSkyHor: lin('#3c4058', 0.95), uSunCol: new V3(0.26, 0.32, 0.42), uHazeA: lin('#28304e', 0.48), uHazeB: lin('#4a3a48', 0.48), uAmb: lin('#424e74', 0.66), density: 0.0026, height: 40, far: 0.3 };
const ridge = { ...night, uSkyTop: lin('#10283c', 0.95), uSkyMid: lin('#2f5866', 1.05), uSkyHor: lin('#a08c84', 1.05), uSkySun: lin('#b08a78', 1.1), uSunCol: new V3(0.26, 0.34, 0.40), uCloudLit: new V3(0.17, 0.18, 0.20), uCloudAmb: lin('#4c5a64', 0.40), uHazeA: lin('#3f606a', 0.58), uHazeB: lin('#6a5c60', 0.56), uAmb: lin('#4c7282', 0.76), density: 0.0011, height: 50, far: 0.75 };
const inside = { ...ridge, uAmb: lin('#7a5a40', 0.52), uSunCol: none, uHazeA: lin('#6a4826', 0.50), uHazeB: lin('#5c3a20', 0.48), density: 0.0024, height: 200, far: 0.1 };
const slate = { uSkyTop: lin('#1c4256', 1.0), uSkyMid: lin('#5c9096', 1.05), uSkyHor: lin('#f4bc7c', 1.15), uSkySun: lin('#ff9a48', 1.45), uSunCol: none, uCloudLit: new V3(1.5, 0.72, 0.42), uCloudAmb: lin('#4a6c78', 0.52), uHazeA: lin('#4c7480', 0.60), uHazeB: lin('#7c8080', 0.60), uAmb: lin('#568296', 0.84), density: 0.0014, height: 40, far: 0.8 };
const copper = { ...slate, uSkyHor: lin('#ffc078', 1.2), uHazeA: lin('#6c7478', 0.60), uHazeB: lin('#98785c', 0.58), uAmb: lin('#5c8092', 0.84), density: 0.0024, height: 40, far: 0.6 };
const first = { uSkyTop: lin('#2a607c', 1.0), uSkyMid: lin('#86b4b0', 1.1), uSkyHor: lin('#ffd090', 1.2), uSkySun: lin('#ffa650', 1.6), uSunCol: new V3(2.3, 1.30, 0.58), uCloudLit: new V3(2.4, 1.2, 0.64), uCloudAmb: lin('#5c7c88', 0.56), uHazeA: lin('#8a9c9c', 0.74), uHazeB: lin('#b8a07c', 0.72), uAmb: lin('#6088a0', 0.86), density: 0.0008, height: 60, far: 1 };
const sun = { uSkyTop: lin('#3a7c9c', 1.05), uSkyMid: lin('#a4ccc0', 1.12), uSkyHor: lin('#ffe2a8', 1.25), uSkySun: lin('#ffc468', 1.65), uSunCol: new V3(4.7, 2.95, 1.42), uCloudLit: new V3(3.2, 1.8, 1.0), uCloudAmb: lin('#7c98a4', 0.60), uHazeA: lin('#c8bc98', 0.84), uHazeB: lin('#d8b888', 0.80), uAmb: lin('#6a94b0', 0.88), density: 0.0006, height: 90, far: 1 };

const { sides } = harvest.road, prof = (from) => sides.find((q) => q.from === from).profile, W = { wall: prof(-356), parapet: prof(886), walk: prof(1640), turf: prof(2236), low: prof(2800), beam: prof(AT.barn - 4), rail: prof(AT.barnEnd + 4), bank: prof(VALLEY + 20), arrows: prof(160), stones: sides.find((q) => q.profile[0][1] === -0.3).profile, lime: [[0, -0.05, 26], [0.05, 1.5, 26], [0.30, 1.54, 26]] };
const plain = { ...harvest.road, ...forward, asphalt: [[FROM + 8, AT.land], [AT.lip, TO - 8]], sides: [
  { from: FROM + 10, to: 40, step: 8, profile: W.bank }, { from: 40, to: 886, step: 6, profile: W.wall }, { from: 886, to: AT.hallOut - 1, step: 6, profile: W.parapet }, { from: AT.hallOut - 1, to: AT.hallIn + 1, step: 8, profile: W.lime }, { from: AT.hallIn + 1, to: 1640, step: 6, profile: W.parapet }, { from: 1640, to: 2236, step: 6, profile: W.walk }, { from: 2236, to: 2800, step: 6, profile: W.turf }, { from: 2800, to: AT.barn - 4, step: 7, profile: W.low }, { from: AT.barn - 4, to: AT.barnEnd + 4, step: 7, profile: W.beam }, { from: AT.barnEnd + 4, to: AT.land, step: 5, profile: W.rail }, { from: AT.lip, to: 4160, step: 5, profile: W.rail }, { from: 4160, to: AT.fordEnd + 8, step: 6, profile: W.stones }, { from: AT.fordEnd + 8, to: VALLEY + 20, step: 7, profile: W.turf }, { from: VALLEY + 20, to: TO - 10, step: 7, profile: W.bank },
  ...[[160, 320, -1], [856, 984, 1], [1368, 1532, -1], [1884, 2076, -1], [2710, 2790, 1], [4281, 4449, 1], [4533, 4706, -1]].map(([from, to, side]) => ({ from, to, step: 5, profile: W.arrows, side })),
].sort((a, b) => a.from - b.from) };
/** Old metre, look, how far on to the next one. light.js walks through its looks one after the other, so a look that comes twice stands in the list twice. */
const SKIES = [], KEYS = [[4860, night], [4740, grass], [4320, grass], [4230, flood], [3860, flood], [3770, night], [AT.barnEnd + 6, night], [AT.barnEnd - 16, barn], [AT.barn + 24, barn], [AT.barn - 14, field], [2860, field], [2760, flock], [2300, flock], [2220, village], [1680, village], [1560, ridge], [1196, ridge], [1182, inside], [1168, inside], [1146, slate], [860, slate], [740, copper], [400, copper], [230, first], [-120, first, 0.1], [-440, sun]].map(([s, look, on = 0]) => { if (SKIES.at(-1) !== look) SKIES.push(look); return [m(s), SKIES.length - 1 + on]; });
const tones = (...c) => c.map((x) => lin(x)), LEAF = tones('#c8401c', '#e08a24', '#f0b83c', '#8a3a18'), CHAFF = tones('#cfc09a', '#b09c74', '#e4d8b4', '#8c7a58'), CROW = tones('#17171d', '#08080b'), FINCH = tones('#8a5a34', '#3a2a22'), PARTRIDGE = tones('#9a7048', '#4a3424');
export const road = backwards(plain, {
  id: 'r12b', seed: 120120, props: ['r12/harvest.bin', 'r12b/autumn.bin'], skies: ['moon.webp', 'clouds.webp'], start: m(AT.start), finish: m(AT.finish), loop: { at: m(AT.loop), length: STEP }, live, slow, look, over, pace: PACE.map(([s, v]) => [m(s), v]).reverse(), sectors: [m(3560), m(1954)], pools: POOLS.map(([s, lat, l, w]) => [m(s), -lat, l, w]),
  jump: { lip: m(AT.lip), land: m(AT.land), touch: m(AT.touch), rise: 0.13, look: 0.9, sea: [m(AT.lip) + 6, m(AT.land) - 6] }, boards: [], ranges: RANGES, show: { s: m(AT.start - 20), lat: 0.3 }, windows: [-1e4, -1e4], base: { from: m(4470), to: m(3640) },
  sounds: ['r7', 'r4'], bed: 'r7-bed', music: 'music-r7', splash: 'splash', dust: [0.50, 0.34, 0.18, 0.30], weather: { fall: 0.5, streak: 1, width: 2, round: true, tint: [1.3, 0.8, 0.4] }, gaze: { az: 0, swing: 0.6, lift: 0.9 }, coat: { soil: '#7a5a3a', dust: [[0.24, 0.62, 0.35]] },
  life: { swirl: [[0, 0.24, 'leaf', LEAF, 0.17, 0.8], [0.33, 0.50, 'straw', CHAFF, 0.17, 1], [0.50, 1, 'leaf', LEAF, 0.18, 1]], start: [[0.12, 8, CROW, 0.95], [0.21, 8, FINCH, 0.42], [0.41, 8, CROW, 0.95], [0.80, 9, FINCH, 0.42], [0.90, 8, PARTRIDGE, 0.6]], cheer: tones('#ffb03a', '#ff5a2a', '#ffe08a', '#c83a1c') },
  light: {
    looks: SKIES, keys: KEYS,
    night: [m(AT.dark + 4), m(AT.dark - 4)], dawn: [m(AT.dark), m(-500)], moon: { heading: 4.2, up: 0.34 }, sun: { side: 0.0, height: [[m(1100), -0.05], [m(200), -0.03], [m(-60), -0.004], [m(-380), 0.030], [m(-1000), 0.062]], rise: 0.04 },
    rain: [[0, 0]], wet: [[m(5600), 0.7], [m(4860), 0.7], [m(4300), 0.62], [m(4240), 0.95], [m(AT.lip), 0.9], [m(AT.land), 0.7], [m(AT.barnEnd + 4), 0.4], [m(AT.barnEnd - 4), 0], [m(2800), 0], [m(2740), 0.4], [m(2260), 0.45], [m(2230), 0.85], [m(1660), 0.85], [m(1600), 0.6], [m(AT.hallIn), 0.4], [m(AT.hallOut), 0.4], [m(880), 0.55], [m(200), 0.6], [m(-420), 0.78]], exposure: [[m(5600), 1.36], [m(4300), 1.34], [m(AT.barnEnd), 1.3], [m(AT.barnEnd - 30), 1.12], [m(AT.barn), 1.12], [m(AT.barn - 40), 1.36], [m(2300), 1.34], [m(2200), 1.26], [m(1640), 1.26], [m(1560), 1.30], [m(AT.hallIn), 1.2], [m(AT.hallOut), 1.02], [m(860), 1.05], [m(330), 1.05], [m(-200), 0.92], [m(-460), 0.78], [m(-1200), 0.72]],
  },
});
export const BASE = () => FLOOD(MIRROR_UV);
export function build(P) { fill(P); P.lively = {}; for (const k in JOINT) if (P.list[k]) { P.lively[k] = P.list[k]; delete P.list[k]; } }

const copy = (x) => (Array.isArray(x) ? x.map((y) => y.clone()) : x?.clone ? x.clone() : x), v4 = () => new THREE.Vector4(), v2 = () => new THREE.Vector2();
const numbers = { ...Object.fromEntries(Object.entries(harvest.uniforms()).map(([k, { value }]) => [k, { value: k === 'uTrail' || k === 'uCarpet' ? null : copy(value) }])), uFront: { value: [v4(), v4()] }, uGale: { value: v2() }, uOut: { value: 1e4 }, uDoze: { value: 0 }, uScud: { value: v4() }, uLid: { value: new V3() }, uDrift: { value: new V3() }, uMoved: { value: new V3() }, uHow: { value: new V3(1, 0, 1) } };
export const uniforms = () => numbers;
/** r12's own things look at the road the way it was built. */
const asBuilt = (place) => Object.create(place, { course: { value: place.plain } });
/** Where the moon stands (heading): it wanders with us, always a little to the side of the road, and nobody sees it move. */
const MOON = [[1190, 3.36], [1450, 3.5], [1650, 3.95], [1900, 4.0], [2250, 4.22], [2560, 4.30], [2800, 4.15], [3200, 4.12], [3450, 4.35], [3700, 4.70], [4262, 4.55], [4800, 4.40], [5600, 4.20]];

export function more(place, { put, keep, material, shared, plan }) {
  numbers.uCarpet.value = harvest.carpet(place, keep); const { plain: course, light, props, kits } = place, own = place.mine = {}, old = asBuilt(place), U = { ...light.R, ...numbers, uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: place.signal, uFacade: { value: shared.facades[0] } }, tools = { put, keep, material }; props.geo.dozer = props.geo.whale; props.geo.dozer_far = props.geo.whale_far;
  const g = own.floor = floor(course, FROM + 12, TO - 12); keep(g.g); own.land = put(g.g, material(LAND_VS, LAND_FS, U, { side: THREE.DoubleSide }), 5, false); own.lively = new Live(old, tools, U, plan.lively); own.wheat = new Wheat(old, tools, U, true, FIELD); own.balloons = new Tied(old, tools, U); own.gale = new Gale(old, tools, U); own.mist = new Mist(old, tools, U, [[3780, 4250, 34, 0.7, 5], [4250, 4700, 16, 0.34, 4]]);
  own.doors = kits.by.barndoor.items.map((q, i) => ({ q, i, yaw: q.yaw, at: q.mill ? AT.hallOut : AT.barn })).filter((o) => o.q.hinge);
  const see = place.window; place.window = function (cam, dir, planes, at, back, Q) { see.call(place, cam, dir, planes, at, back, Q); const s = T - at; rowsTo(own.floor, s - 1300 * Math.max(1, Q.stretch * 0.8), s + back + 10); own.wheat.window(cam, dir, planes, s, back, Q); own.balloons.split = Q.stretch < 0.8 ? 90 : Q.stretch < 1 ? 150 : 400; own.lively.chaff.geometry.instanceCount = Math.round(own.lively.chaffs * (Q.stretch < 0.8 ? 0.45 : Q.stretch < 1 ? 0.75 : 1)); own.gale.share(Q.stretch); };
}
/** Draws only the rows of the land between old metres a and b. */
function rowsTo({ g, rows }, a, b) { const find = (s) => { let lo = 0, hi = rows.length; while (lo < hi) { const k = (lo + hi) >> 1; if (rows[k][0] < s) lo = k + 1; else hi = k; } return lo; }, i = Math.max(0, find(a) - 1), j = find(b), from = rows[Math.min(i, rows.length - 1)][1], to = j >= rows.length ? g.index.count : rows[j][1]; g.setDrawRange(from, Math.max(0, to - from)); }

/** What moves. Returns move(t: clock, h: seconds passed, s: OLD metre of the car). */
export function alive(place) {
  const { plain: course, light, cars, mine: M, kits } = place, { U } = light, N = numbers, row = {}, list = [], sunXZ = U.uSunXZ.value.clone(), quiet = {}; let last = null, turn = 0, v = 0, race = 0, beat = 0, blown = 0;
  const loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    const wrapped = U.uWrap.value.x !== turn, past = last, jump = last === null || (!wrapped && Math.abs(s - last) > 60); turn = U.uWrap.value.x; if (!jump && h > 0 && !wrapped) v = clamp((last - s) / h, 0, 110); last = s;
    const C = cars.uCars.value, c = C[0]; course.row(s, row); const lat = (c.x - row.x) * Math.cos(row.th) + (c.y - row.z) * Math.sin(row.th); N.uCarAtW.value.set(c.x, row.y, c.y); N.uHead.value.set(c.z, -c.w, (1 - 0.8 * U.uDawn.value) * (h >= 0 ? 1.15 : 0), 0); N.uBreezeRoad.value.set(-Math.sin(row.th), Math.cos(row.th));
    // the pale moon. In the giant mill, between its closed gates, night turns into morning
    { const az = keyed(MOON, s), up = 0.30, dark = s > AT.dark; N.uMoonUp.value = 0; if (dark) { const x = Math.sin(az) * Math.cos(up), y = Math.sin(up), z = -Math.cos(az) * Math.cos(up); N.uMoonAt.value.set(x, y, z); U.uSun.value.set(x, y, z); U.uSunXZ.value.set(Math.sin(az), -Math.cos(az)); U.uMoon.value.set(x, y, z, 1); U.uCloudTurn.value = az - light.az; } else { U.uSunXZ.value.copy(sunXZ); U.uMoon.value.w = 0; } U.uStars.value *= 0.5; }
    N.uBand.value = 0.55 * sstep(AT.hallOut, 700, s) * (1 - 0.7 * sstep(AT.finish + 80, AT.finish - 420, s)); beat += h * (place.calm ? 0.5 : 1.25) * clamp(v / 70, 0, 1.2); N.uBow.value.set(c.x, c.y, clamp(v / 60, 0, 1) * (place.calm ? 0.35 : 1) * 0.42, beat % 1);
    // the cars, for the lanes in the wheat
    const near = Math.max(1, Math.min(C.length, cars.uNear.value | 0)); list.length = 0; list.push({ s, lat }); if (s > 2700 && s < 3700) for (let i = 1; i < C.length; i++) { const q = C[i], dx = q.x - row.x, dz = q.y - row.z; if (i >= near || q.y < -9000 || Math.abs(dx) + Math.abs(dz) > 260) continue; let a = s + dx * Math.sin(row.th) - dz * Math.cos(row.th); const r = told.row; course.row(a, r); a += (q.x - r.x) * Math.sin(r.th) - (q.y - r.z) * Math.cos(r.th); course.row(a, r); list.push({ s: a, lat: (q.x - r.x) * Math.cos(r.th) + (q.y - r.z) * Math.sin(r.th) }); }
    race = told.time !== null && told.time !== told.was ? told.time : race + h; told.was = told.time; M.gale.move(t, h, s, N, U.uWrap.value); M.lively.update(t, h, s, v, race, lat, jump, N); M.wheat.press(h, s, list, jump); { const a = N.uBurn.value[0].clone(), b = N.uBurn.value[1].clone(), swim = s < 3780 && s > 2500; M.balloons.move(t, h, s, U.uWrap.value.x, M.gale); if (swim) { N.uBurn.value[0].copy(a); N.uBurn.value[1].copy(b); } }
    M.mist.m.visible = s > 3720 && s < 4900; M.mist.colour.value.copy(U.uHazeA.value).multiplyScalar(0.95); N.uFlare.value = M.balloons.flare * (0.93 + 0.07 * Math.sin(t * 11)); { const k = N.uFlare.value; U.uAmb.value.x += 0.17 * k; U.uAmb.value.y += 0.08 * k; U.uAmb.value.z += 0.025 * k; }
    // the far gate of the barn opens just before us; the one of the giant mill is torn open by the wind in the last moment
    if ((s < AT.barn + 300 && s > AT.barn - 200) || (s < AT.hallIn + 260 && s > AT.hallOut - 200)) for (const o of M.doors) { const mill = o.at === AT.hallOut, k = mill ? sstep(AT.dark + 1, AT.dark - 15, s) : sstep(AT.barn + 78, AT.barn + 28, s); o.q.yaw = o.yaw + o.q.hinge * (mill ? 2.1 : 1.92) * k; kits.write(kits.by.barndoor, o.i); }
    N.uTrack.value = lat; N.uTrackS.value = 0; N.uStrewn.value = 0;
    if (h > 0) {
      if (told.mill) { const { gap, side } = told.mill; told.mill = null; place.say?.(gap > 0 ? 'pass' : 'bump', { volume: gap > 0 ? 0.55 : 0.6, rate: gap > 0 ? 0.62 : 0.55, pan: side * 0.4 }); place.kick?.(gap > 0 ? 0.25 : 0.7, side); }
      if (told.cask) { const { i, hit } = told.cask; told.cask = null; place.say?.(hit ? 'bump' : 'pass', { volume: hit ? 0.7 : 0.35, rate: hit ? 0.9 : 1.3 }); if (hit) place.kick?.(0.7, i % 2 ? 1 : -1); }
      const g = Math.abs(told.gust); if (g > 0.35 && blown <= 0.35) { place.say?.('storm-swell', { volume: 0.5, rate: 1.25, pan: -Math.sign(told.gust) * 0.5 }); place.kick?.(place.calm ? 0 : 0.35, Math.sign(told.gust)); } blown = g;
      if (!jump && past !== null && !wrapped) { const pass = (q) => past > q && s <= q; if (pass(5512)) { place.say?.('storm-planks', { volume: 0.5, rate: 1.9 }); place.say?.('nitro', { volume: 0.4, rate: 0.45, delay: 0.25 }); } if (pass(2024)) place.say?.('r7-bell', { volume: 0.30, rate: 0.9 }); if (pass(AT.dark)) { place.say?.('bump', { volume: 0.6, rate: 0.45 }); place.say?.('storm-swell', { volume: 0.55, rate: 0.9 }); place.kick?.(place.calm ? 0 : 0.5, 1); } }
    }
    if (place.loop) { const go = clamp(v / 60, 0, 1.2), wood = sstep(AT.barnEnd + 6, AT.barnEnd - 4, s) * (1 - sstep(AT.barn + 4, AT.barn - 6, s)) + (s > AT.lip && s < 4152 ? 1 : 0), hall = sstep(AT.hallIn + 60, AT.hallIn, s) * (1 - sstep(AT.hallOut, AT.hallOut - 60, s)); loop('storm-wind', (0.24 + 0.34 * Math.abs(told.gust)) * (1 - 0.6 * wood) * (1 - 0.5 * hall), 0.95); loop('storm-planks', 0.32 * wood * go, 0.75 + 0.4 * go); loop('storm-rumble', 0.55 * hall, 1.25); loop('r7-cobble', 0.35 * go * (sstep(2246, 2230, s) - sstep(1650, 1636, s)), 0.8 + 0.3 * go); loop('storm-tube', 0.42 * go * (sstep(AT.fordEnd + 10, AT.fordEnd - 4, s) - sstep(4160, 4150, s)), 1.2); loop('r7-walls', 0.30 * go * (sstep(AT.wheatEnd, AT.wheatEnd - 40, s) - sstep(AT.wheat + 50, AT.wheat + 14, s)), 1.5); }
  };
}
