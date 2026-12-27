// r9, Launch site: out of a sleeping town by the sea, over salt flats between great dishes that turn after the car, through the hall where rockets are put together, over the landing ship, under the crawler with a rocket on its back,
// through the trench of the old pad, past everybody who came to watch, and on the last 900 metres the rocket lifts off beside the road and flies ahead of us into the rising sun.
// r9/shape.js numbers of the road     r9/launch.js the clock and the way of the rocket     r9/land.js ground     r9/plan.js what stands where     r9/big.js dishes, the rocket     r9/fire.js flame, steam, smoke     r9/look.js GLSL
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin } from '../util.js';
import { MIRROR_UV } from '../shaders.js';
import { SHAPE, RULES, AT, CUT, PAD } from './r9/shape.js';
import { SURFACE, SIDE, PROP, SKY, LAND_VS, LAND_FS, BASE as FLAT } from './r9/look.js';
import { fill, RANGES, FLOODS } from './r9/plan.js';
import { floor, WALL } from './r9/land.js';
import { Dishes, Rocket } from './r9/big.js';
import { Launch } from './r9/launch.js';
import { Fire } from './r9/fire.js';
import { Life } from './r9/life.js';

export { SURFACE, SIDE, PROP, SKY };
const none = new V3(0, 0, 0);
const town = { uSkyTop: lin('#070d2c', 0.75), uSkyMid: lin('#12224e', 0.85), uSkyHor: lin('#2f4a78', 0.95), uSkySun: lin('#4a5488', 1.0), uSunCol: none, uCloudLit: new V3(0.22, 0.30, 0.52), uCloudAmb: lin('#2c2a5a', 0.30), uHazeA: lin('#2c4274', 0.55), uHazeB: lin('#54305e', 0.50), uAmb: lin('#3c4c8c', 0.72), density: 0.0016, height: 70, far: 0.55 };
const salt = { ...town, uSkyHor: lin('#3a6496', 1.0), uSkySun: lin('#5a7aa8', 1.0), uHazeA: lin('#355c92', 0.62), uHazeB: lin('#3c4a88', 0.60), uAmb: lin('#4468a4', 0.86), density: 0.0008, height: 60, far: 0.8 };
const hall = { ...salt, uAmb: lin('#a8b4c4', 1.05), uHazeA: lin('#7f8ea0', 0.70), uHazeB: lin('#8c94a0', 0.66), density: 0.0022, height: 120, far: 0.2 };
// before dawn: the sky stays deep, blue and violet, with one thin band of red where the sun will come (BAND in look.js); nothing may be brighter than the engines
const early = { uSkyTop: lin('#070f34', 0.85), uSkyMid: lin('#16265e', 0.95), uSkyHor: lin('#3a4886', 1.0), uSkySun: lin('#644a86', 1.05), uSunCol: none, uCloudLit: new V3(0.34, 0.20, 0.36), uCloudAmb: lin('#2c3470', 0.40), uHazeA: lin('#38508c', 0.62), uHazeB: lin('#54447c', 0.60), uAmb: lin('#4a5c9c', 0.86), density: 0.0010, height: 60, far: 0.85 };
const deep = { ...early, uAmb: lin('#50587c', 0.82), uHazeA: lin('#54444e', 0.60), uHazeB: lin('#443c5c', 0.58), density: 0.0026, far: 0.4 };
const violet = { ...early, uSkyTop: lin('#0a1240', 0.9), uSkyMid: lin('#22306e', 1.0), uSkyHor: lin('#414688', 1.0), uSkySun: lin('#5c4684', 1.05), uCloudLit: new V3(0.30, 0.13, 0.25), uHazeA: lin('#404c8a', 0.60), uHazeB: lin('#54447c', 0.58), uAmb: lin('#5460a0', 0.84), density: 0.0007 };
const red = { uSkyTop: lin('#122460', 0.95), uSkyMid: lin('#3c4c90', 1.0), uSkyHor: lin('#9a6088', 1.05), uSkySun: lin('#ff6c48', 1.45), uSunCol: new V3(2.6, 0.80, 0.34), uCloudLit: new V3(1.7, 0.44, 0.36), uCloudAmb: lin('#424a8c', 0.50), uHazeA: lin('#8a6490', 0.72), uHazeB: lin('#a0607e', 0.70), uAmb: lin('#5a68a8', 0.84), density: 0.0006, height: 80, far: 0.95 };
const sun = { uSkyTop: lin('#2c58a6', 1.0), uSkyMid: lin('#7f9cc8', 1.05), uSkyHor: lin('#f0a890', 1.15), uSkySun: lin('#ff9458', 1.5), uSunCol: new V3(4.8, 2.3, 0.95), uCloudLit: new V3(2.8, 1.15, 0.7), uCloudAmb: lin('#7484b4', 0.62), uHazeA: lin('#dca092', 0.90), uHazeB: lin('#b898ac', 0.86), uAmb: lin('#7c90c0', 0.88), density: 0.0005, height: 120, far: 1 };

const W = { walk: [[0, -0.05, 0], [0.02, 0.17, 1], [8.6, 0.24, 0], [8.7, -0.7, 0]], kerb: [[0.0, -0.05, 22], [0.02, 0.40, 22], [0.28, 0.44, 22], [0.32, -0.6, 22]], wall: [[0, -0.05, 20], [0.02, 0.5, 20], [0.32, WALL, 21], [1.5, WALL + 0.05, 21]], rail: [[0.0, -0.05, 22], [0.02, 0.22, 22], [0.5, 0.24, 22], [0.52, -1.4, 22]], bar: [[0.66, 0.90, 23], [0.66, 1.06, 23], [0.80, 1.06, 23], [0.80, 0.90, 23], [0.66, 0.90, 23]] };
const tones = (...c) => c.map((x) => lin(x)), PAPER = tones('#f4ead8', '#ff8a5a', '#7fd0d8', '#ffd070'), SALT = tones('#eef4fa', '#dfe8f2', '#ffffff', '#cfdcea'), SAND = tones('#d8bc8a', '#b89a62', '#e8d4a8', '#8f8a4a'), EMBER = tones('#ffb070', '#8a7a78', '#ffd8a8', '#6a5a5e'), GULL = tones('#a8b2c4', '#6c788c');
export const road = {
  ...SHAPE, ...RULES, seed: 90009, props: 'r9/site.bin', skies: ['r8/dawn.webp'], ranges: RANGES,
  asphalt: [[-356, AT.lip], [AT.land, AT.end - 10]],
  sides: [
    { from: -356, to: AT.town + 40, step: 6, profile: W.walk }, { from: AT.town + 40, to: AT.lip, step: 6, profile: W.kerb }, { from: AT.land, to: CUT.from - 1, step: 5, profile: W.kerb, side: CUT.side }, { from: AT.land, to: AT.trench - 2, step: 6, profile: W.kerb, side: -CUT.side }, { from: CUT.to + 1, to: AT.trench - 2, step: 5, profile: W.kerb, side: CUT.side },
    { from: AT.trench - 2, to: AT.trenchEnd + 2, step: 6, profile: W.wall }, { from: AT.trenchEnd + 2, to: AT.campEnd + 30, step: 5, profile: W.kerb }, { from: AT.campEnd + 30, to: AT.end - 10, step: 7, profile: W.rail }, { from: AT.campEnd + 30, to: AT.end - 10, step: 14, profile: W.bar },
  ],
  boards: [[352, 498, 1, 0.44], [884, 1056, 1, 0.44], [1144, 1316, -1, 0.44], [1394, 1526, 1, 0.44], [3196, 3344, 1, 0.44], [3664, 3846, -1, 0.44], [3934, 4126, 1, 0.44], [4204, 4356, -1, 0.44]],
  sounds: ['r4'], bed: 'wind', music: 'music-r4', splash: 'splash', dust: [0.62, 0.52, 0.40, 0.45], show: { s: 60, lat: 0.3 }, windows: [-1e4, -1e4], base: { from: -1e6, to: 1e6 }, weather: { fall: 0.5, streak: 1, width: 2.4, round: true, tint: [0.8, 0.9, 1.1] }, gaze: { az: 0, swing: 0.6, lift: 0.75 },
  // what whirls up behind the cars and flies up before them (life.js): paper in the town, salt on the flats, straw and sand in the dunes, embers after the engines
  life: { swirl: [[0, 0.09, 'paper', PAPER, 0.20, 0.8], [0.09, 0.32, 'snow', SALT, 0.08, 0.7], [0.32, 0.60, 'paper', PAPER, 0.16, 0.35], [0.60, 0.855, 'straw', SAND, 0.13, 0.9], [0.855, 1, 'ash', EMBER, 0.12, 1]], start: [[0.05, 7, GULL, 1.0], [0.17, 9, GULL, 0.9], [0.27, 8, GULL, 0.9], [0.67, 8, GULL, 1.0], [0.77, 7, GULL, 1.0]], cheer: ['#ff7a30', '#fff0d8', '#3ad6ff', '#ff4f7a'].map((c) => lin(c)) },
  light: {
    looks: [town, salt, hall, early, deep, violet, red, sun], keys: [[480, 0], [680, 1], [AT.hall - 10, 1], [AT.hall + 30, 2], [AT.hallEnd - 30, 2], [AT.hallEnd + 10, 3], [AT.trench - 60, 3], [AT.trench + 20, 4], [AT.trenchEnd - 30, 4], [AT.trenchEnd + 40, 5], [AT.steamEnd + 210, 5], [AT.finish - 40, 6], [AT.finish + 60, 6], [AT.finish + 760, 7]],
    night: [1900, 2420], dawn: [AT.steamEnd + 220, AT.finish + 700], moon: { heading: 0.54, up: 0.33 }, sun: { side: 0.0, height: [[4000, -0.06], [AT.finish - 310, -0.030], [AT.finish - 40, 0.013], [AT.finish + 500, 0.036]], rise: 0.05 },
    rain: [[0, 0]], wet: [[0, 0.62], [520, 0.62], [640, 0.42], [1720, 0.42], [1850, 0.75], [2110, 0.75], [2210, 0.35], [2460, 0.25], [2660, 0.12], [3340, 0.15], [3420, 0.8], [3600, 0.8], [3700, 0.25], [4600, 0.2], [4780, 0.5], [5710, 0.62]], exposure: [[0, 1.35], [560, 1.35], [700, 1.3], [1860, 1.25], [1920, 1.0], [2080, 1.0], [2150, 1.25], [3340, 1.15], [3460, 1.1], [3660, 1.2], [AT.fire, 1.2], [AT.fire + 60, 0.95], [AT.finish, 0.88], [AT.finish + 700, 0.76]],
  },
};
export const BASE = () => FLAT(MIRROR_UV);
export const build = (P) => fill(P);

const numbers = { uEng: { value: new THREE.Vector4() }, uEngRoad: { value: new THREE.Vector4() }, uCount: { value: 60 }, uSea: { value: 0 }, uBeat: { value: 0 }, uRise: { value: new V3(0, 1, 0) }, uBand: { value: 0 }, uCheer: { value: 0 }, uWakeUp: { value: 0 } };
export const uniforms = () => numbers;

export function more(place, { put, keep, material, long, shared }) {
  const { course, light } = place, own = place.mine = {}, U = { ...light.R, ...numbers, uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: place.signal, uFacade: { value: shared.facades[0] } };
  const g = long(floor(course), 480); own.land = put(g.g, material(LAND_VS, LAND_FS, U, { side: THREE.DoubleSide }), 5, false);
  const a = course.row(1000, {}), small = []; for (let i = 0; i < 15; i++) { const k = i - 7, b = k * 74, f = 210 + 40 * Math.abs(k); small.push([a.x + Math.cos(a.th + 0.5) * b + Math.sin(a.th + 0.5) * f * 1.0 - Math.cos(a.th) * 260, a.z + Math.sin(a.th + 0.5) * b - Math.cos(a.th + 0.5) * f - Math.sin(a.th) * 260, 13]); }
  own.dishes = new Dishes(place, { put, keep, material }, U, small.filter(([x, z]) => course.clear(x, z, 1000, 900) > 60)); own.launch = new Launch(course); own.rocket = new Rocket(place, { put, keep, material }, U); own.fire = new Fire(place, { put, keep, material }, U, own.launch); own.life = new Life(place, { put, keep, material }, U);
  { const p = new V3(), to = own.launch.footA.clone(); for (const [i, [a, l]] of FLOODS.entries()) { course.place(PAD.s + a, l, 0, p); place.beam(i, p.x, 21, p.z, to.clone().setY(40 + i * 22), 230, 16); } course.place(AT.basin - 14, -30, 0, p); to.copy(p); course.place(AT.basin + 22, -30, 0, to); place.beam(5, p.x, 4, p.z, to.setY(40), 70, 9); }
  own.arms = []; { const K = place.kits.by.arm; K?.items.forEach((q, i) => own.arms.push([K, i, q.yaw])); }
  own.tagged = ['rocket', 'tower', 'table', 'crawler'].flatMap((k) => place.kits.by[k].items.map((q, i) => (k === 'crawler' || q.tag === 1 ? [place.kits.by[k], i, q.lat, q.y - course.y(AT.crawler)] : null)).filter(Boolean));
  const see = place.window; place.window = function (cam, dir, planes, at, back, Q) { see.call(place, cam, dir, planes, at, back, Q); own.dishes.window(cam, dir, planes, at < AT.hall + 60, Q.stretch, light.R.uWet.value > 0.01); own.land.visible = at < AT.finish + 60; place.beams.visible = (at > AT.dunes && at < AT.pad) || at < 700 || (at > AT.hallEnd && at < AT.touch); };
}

const FIRE = new V3(1, 0.60, 0.27), GLOW = new V3(1.35, 0.46, 0.13), MILK = new V3(0.95, 0.46, 0.22);
/** What moves. Returns move(t: clock, h: seconds passed, s: metre of the car). */
export function alive(place) {
  const { course, light, cars, mine: M } = place, { U } = light, { launch: L, rocket, fire, dishes } = M, N = numbers, tint = new V3(), car = new V3(), sunDir = new V3(), e = new V3(), row = {}, axes = course.axes(AT.finish); let last = null, home = null, turn = 0, shake = 0, crawl = 0, born = 0, was = -1; const quiet = {};
  const loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    // behind the line the road repeats: what stands still in the world is moved along. And the replay jumps to moments of the race and home again: there the clock goes on as if nobody had left
    const wrapped = U.uWrap.value.x !== turn, past = last; turn = U.uWrap.value.x; L.wrap.set(U.uWrap.value.y, 0, U.uWrap.value.z);
    if (last === null || (!wrapped && Math.abs(s - last) > 60)) { if (last > AT.finish) home = [L.T, L.B, t]; if (s > AT.finish && home) { L.T = home[0] + t - home[2]; L.B = home[1] + t - home[2]; L.pose(); } else { L.reset(s); born = t; if (s < AT.salt) home = null; } } else L.step(h, s); last = s;
    N.uCount.value = Math.max(0, -L.T); N.uSea.value = sstep(AT.hall, AT.hallEnd, s); { const c = cars.uCars.value[0]; car.set(c.x, course.y(s), c.y); }
    // the sun of the sky stays where it is; the lamp of the world becomes the fire of the rocket, and goes back to the sun when the rocket is far
    sunDir.copy(U.uSun.value); N.uRise.value.copy(sunDir); N.uBand.value = sstep(AT.hallEnd, AT.trench, s) * (1 - 0.7 * sstep(AT.finish - 60, AT.finish + 400, s)); U.uCloudTurn.value = 0;
    const lit = L.lit, D = L.at.distanceTo(car), near = 1 / (1 + D * D / 420000), flick = 1 + 0.05 * Math.sin(t * 43) + 0.04 * Math.sin(t * 71 + 1), w = lit * flick * lerp(0.4, 1, sstep(2200, 500, D)), E = N.uEng.value; E.set(L.at.x - L.up.x * 12, L.at.y + 2 - L.up.y * 12, L.at.z - L.up.z * 12, w); if (!L.free && !L.ahead) E.y = L.at.y + 1;
    if (lit > 0.001) { e.set(E.x, E.y, E.z).sub(U.uCam.value).normalize(); const k = lit * near * 2.6, own = U.uSunCol.value.x / 6; U.uSun.value.copy(sunDir).multiplyScalar(own * 0.8 + 1e-4).addScaledVector(e, k).normalize(); U.uSunCol.value.addScaledVector(FIRE, 4.6 * k * flick); U.uAmb.value.multiplyScalar(1 - 0.34 * lit * near); }
    { const a = E.x - axes.x, b = E.z - axes.z, q = nearest(course, E, s, row); if (L.ahead) { q.s = AT.finish + a * axes.sin - b * axes.cos; q.lat = a * axes.cos + b * axes.sin; } N.uEngRoad.value.set(q.s, q.lat, Math.max(3, E.y - course.y(AT.pad)), lit * sstep(3, 10, E.y) * 0.95); }
    tint.setScalar(1.5 * (1 - 0.7 * sstep(AT.finish - 200, AT.finish + 300, s))); if (L.ahead) tint.multiplyScalar(0.25); rocket.set(L.at, L.up, L.side, tint, D, L.big); fire.move(t, s); dishes.move(t, h, car, 1.9); { course.row(s, row); M.life.move(t, h, s, (car.x - row.x) * Math.cos(row.th) + (car.z - row.z) * Math.sin(row.th), N, L); }
    // inside the wall of steam one sees nothing but glow
    { const k = sstep(AT.steam - 6, AT.steam + 26, s) * (1 - sstep(AT.steamEnd - 34, AT.steamEnd + 8, s)) * sstep(1.2, 2.2, L.T); if (k > 0) { U.uHaze.value.x = lerp(U.uHaze.value.x, 0.034, k); U.uHaze.value.y = lerp(U.uHaze.value.y, 60, k); U.uHaze.value.z *= 1 - k; const q = 0.5 + 0.5 * Math.sin((s - AT.steam) / (AT.steamEnd - AT.steam) * Math.PI); e.copy(MILK).lerp(GLOW, q); U.uHazeA.value.lerp(e, k); U.uHazeB.value.lerp(e, k * 0.9); U.uAmb.value.addScaledVector(GLOW, 0.5 * k); } }
    // the arms of the tower swing away before the engines light
    { const k = sstep(-5.5, -1.2, L.T); if (Math.abs(k - (M.swung ?? -1)) > 0.001) { M.swung = k; for (const [K, i, yaw] of M.arms) { K.items[i].yaw = yaw + 1.35 * k; place.kits.write(K, i); } } }
    // the crawler creeps; it is never further than the place where the road is straight
    if (s < AT.crawler + 60) { crawl = Math.min(AT.crawler + 60, AT.crawler - 30 + 1.1 * (t - born)); const p = e; for (const [K, i, lat, up] of M.tagged) { const q = K.items[i]; course.place(crawl, lat, 0, p); q.x = p.x; q.z = p.z; q.y = p.y + up; q.s = crawl; place.kits.write(K, i); } }
    // the ground shakes: under the crawler a little, beside the engines a lot. Only the camera feels it, never the wheel
    const roar = lit * (0.25 + 0.75 * sstep(700, 90, D)), tremble = Math.max(roar, 0.10 * Math.exp(-(((s - crawl) / 45) ** 2)));
    if (h > 0 && tremble > 0.02 && !place.calm) { shake -= h; if (shake < 0) { shake = 0.05; place.kick?.(0.10 * tremble * (0.5 + (place.fx ? place.fx.fx() : 0.5)), 0, 0); } }
    // what one hears: the deepest things of the storm, slowed down
    if (place.loop) { loop('storm-rumble', Math.min(1, roar * 1.0 + 0.30 * Math.exp(-(((s - crawl) / 60) ** 2))), lerp(0.55, 0.72, roar)); loop('storm-wind', roar * 0.9, 0.5); }
    if (h > 0 && past !== null) { const pass = (m) => past < m && s >= m && s - past < 30; if (L.T > 0 && was <= 0) { place.say?.('storm-thunder', { volume: 1, rate: 0.55 }); place.say?.('land', { volume: 0.9, rate: 0.45 }); if (!place.calm) place.kick?.(0.8, 0, 0); } if (pass(AT.steam)) place.say?.('splash', { volume: 0.7, rate: 0.5 }); if (pass(AT.steamEnd)) place.say?.('storm-breaker', { volume: 0.7, rate: 0.6 }); if (pass(AT.hall)) place.say?.('storm-tube', { volume: 0.5, rate: 0.7 }); } was = L.T;
  };
}
/** Metre and distance to the right of a point beside the last stretch. */
function nearest(course, p, s, row) { let m = clamp(s, AT.campEnd, AT.end - 100); for (let i = 0; i < 5; i++) { course.row(m, row); m = clamp(m + (p.x - row.x) * Math.sin(row.th) - (p.z - row.z) * Math.cos(row.th), AT.campEnd, AT.end - 100); } course.row(m, row); return { s: m, lat: (p.x - row.x) * Math.cos(row.th) + (p.z - row.z) * Math.sin(row.th) }; }
