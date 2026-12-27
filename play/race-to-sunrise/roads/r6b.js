// r6b, the second side of Fire mountain: from the inside out. It starts in a hall deep in the rock where the mountain wakes up, comes out into the crater, runs straight at the great fountain, once around it and down to the lake,
// through a tube and with one leap out of the mountain's side into the night. Over the black fields and the skin of the river it turns back when the first light touches the peak, and then away from it for good, to the springs. At the line it breaks out behind you.
// The same models, pictures, shaders and moving parts as r6 (roads/r6/); a course, crater, land, rules and light script of its own.
//   r6b/shape.js numbers of the road     r6b/live.js bombs and the river's skin     r6b/land.js ground outside     r6b/crater.js the crater from the inside
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin } from '../util.js';
import { shape, AT, CUT, TOP } from './r6b/shape.js';
import { BOMBS, FLY, NOW, live, pools, since } from './r6b/live.js';
import { Outside, buildLand, RIVER, SCARP } from './r6b/land.js';
import { buildCrater } from './r6b/crater.js';
import { buildFire } from './r6/fire.js';
import { buildPeak } from './r6/peak.js';
import { Life, numbers, geyser, STEP, TALL } from './r6/life.js';
import { surfaceOf, SIDE as WALLS } from './r6/glsl.js';
export { PROP, SKY, BASE } from './r6/glsl.js';

const C = { lava: lin('#ff5a14'), deep: lin('#ff3206'), gold: lin('#ff9a3a'), cold: lin('#5fd8ff'), ice: lin('#9fe6ff'), one: new V3(1, 1, 1) }, PLAIN = AT.plain + 28, SURF = -34;                 // SURF: the falling lava that closes the hall behind the grid

// ------------------------------------------------------------------ own materials
/** Cooling crust: the way over the lake, and the short cut over the river. */
export const SURFACE = surfaceOf(`max(smoothstep(${AT.ringEnd + 6}., ${AT.ringEnd + 18}., s + (n1.r - .5) * 9.) * smoothstep(${AT.shore - 4}., ${AT.shore - 14}., s + (n1.g - .5) * 9.), step(l, -hw - .4) * smoothstep(${CUT.from - 26}., ${CUT.from - 8}., s + (n1.r - .5) * 8.) * smoothstep(${CUT.to + 26}., ${CUT.to + 8}., s + (n1.g - .5) * 8.))`,
  '(l < -hw - .4 ? smoothstep(2.6, 3.9, abs(l + hw + 4.7) + (n1.r - .5) * 1.0) : smoothstep(hw - 1.6, hw - .1, al + (n1.r - .5) * 1.4))');
/** 31 the hall: rock with cracks that light up one after the other, a wave of glow runs through it again and again. 32 a gutter of lava along its foot. */
export const SIDE = WALLS.replace('  if (m == 30) {', /* glsl */`  if (m == 32) { float fl = s - uNow * 5.; vec4 a = texture(uCrust, vec2(fl / 9., v / 4.)); float b = texture(uNoise, vec2(fl / 21., v / 5.)).r; g = hot(.98 - .60 * smoothstep(.10, .60, a.g + (b - .5) * .8)) + vec3(1., .16, .02) * .3; alb = vec3(.02); return; }
  if (m == 31) {
    vec4 c = texture(uCrust, w / 21.), f = texture(uCrust, w.yx / 5.3 + .2); vec2 o = vec2(s / 71., h / 31.); float z = texture(uNoise, o).r, run = fract((s - uNow * 105.) / 330.), wave = smoothstep(1., .93, run) * exp(-(1. - run) * 0.) * smoothstep(.55, 1., run), heat = smoothstep(.36, .62, z + .12 * smoothstep(7., 0., h)), glow = heat * (.55 + 1.1 * wave) * uShow.x;
    float ledge = smoothstep(.0, .12, abs(fract(h / 3.7 + .05 * z) - .5)); alb = mix(vec3(.012, .011, .014), vec3(.050, .040, .040), c.r * .7 + f.r * .4) * mix(1.5, .8, ledge) * mix(.35, 1., smoothstep(0., .2, f.g)) * (.35 + .9 * smoothstep(.30, .70, texture(uNoise, w / 47.).r));
    g = hot(smoothstep(.095 * glow + .012, .0, c.g) * (.36 + .46 * glow)) * step(.05, glow) + vec3(.85, .135, .013) * exp(-c.g * 10.) * glow * .42; sheen = .55;
  } else
  if (m == 30) {`);

// ------------------------------------------------------------------ light
const hall = {
  uSkyTop: lin('#050308', 0.5), uSkyMid: lin('#0b0610', 0.5), uSkyHor: lin('#2a0c08', 0.6), uSkySun: lin('#2a0c08', 0.6), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.04, 0.03, 0.04), uCloudAmb: lin('#3a1410', 0.2),
  uHazeA: lin('#6a2010', 0.40), uHazeB: lin('#3c1420', 0.36), uAmb: lin('#40325a', 0.55), density: 0.0013, height: 160, far: 0.10,
};
const crater = {
  uSkyTop: lin('#070516', 0.8), uSkyMid: lin('#1a0f2c', 0.8), uSkyHor: lin('#7a2410', 0.80), uSkySun: lin('#7a2410', 0.85), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.10, 0.07, 0.12), uCloudAmb: lin('#a83c22', 0.42),
  uHazeA: lin('#7a2608', 0.62), uHazeB: lin('#5a1812', 0.60), uAmb: lin('#4c3560', 0.58), density: 0.0009, height: 140, far: 0.25,
};
const night = {
  uSkyTop: lin('#070516', 0.8), uSkyMid: lin('#150f33', 0.8), uSkyHor: lin('#2c1436', 0.66), uSkySun: lin('#3c2040', 0.80), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.14, 0.11, 0.24), uCloudAmb: lin('#3a2454', 0.34),
  uHazeA: lin('#321626', 0.44), uHazeB: lin('#1a1638', 0.44), uAmb: lin('#443c7c', 0.66), density: 0.00036, height: 90, far: 0.66,
};
const first = {                                                  // the peak has the sun already, the road not yet
  uSkyTop: lin('#141a4c', 0.95), uSkyMid: lin('#46407e', 0.95), uSkyHor: lin('#a86a86', 0.88), uSkySun: lin('#ff7a4c', 1.45), uSunCol: new V3(3.6, 1.25, 0.66), uCloudLit: new V3(3.0, 1.05, 0.95), uCloudAmb: lin('#66508c', 0.55),
  uHazeA: lin('#82608a', 0.82), uHazeB: lin('#68609a', 0.80), uAmb: lin('#6a6aa8', 1.0), density: 0.00036, height: 180, far: 0.78,
};
const gold = {
  uSkyTop: lin('#2a4a92', 0.95), uSkyMid: lin('#8a6a9c', 1.02), uSkyHor: lin('#e89a80', 1.0), uSkySun: lin('#ff6a2e', 2.0), uSunCol: new V3(6.6, 2.55, 0.95), uCloudLit: new V3(4.3, 1.65, 1.05), uCloudAmb: lin('#6e5c90', 0.60),
  uHazeA: lin('#d08a7c', 0.96), uHazeB: lin('#a880a0', 0.93), uAmb: lin('#8880b4', 0.98), density: 0.00032, height: 190, far: 0.95,
};

// ------------------------------------------------------------------ walls: [metres out, height, material of the piece that follows]
const HALL = [[0, -0.3, 22], [0.12, 0.34, 22], [0.5, 0.42, 22], [0.85, 0.10, 22], [1.05, -0.35, 32], [3.3, -0.35, 22], [3.5, 0.6, 31], [4.3, 1.9, 31], [5.6, 4.4, 31], [6.1, 7.5, 31], [5.4, 10.6, 31], [3.2, 13.6, 31], [-0.6, 15.9, 31], [-5.0, 17.2, 31], [-10.1, 17.7, 0]];
const RIM = [[0, -0.05, 25], [0.30, 0.13, 25], [0.75, 0.06, 25], [1.15, -0.75, 25], [0.55, -2.4, 25], [-1.5, -3.7, 25], [-8.7, -4.2, 0]], INNER = [[0, -0.25, 28], [0.35, 0.7, 28], [0.9, 2.4, 28], [1.0, 4.6, 28], [2.6, 5.4, 28], [3.4, 9.6, 28], [6.4, 11.2, 28], [8.4, 15.2, 28], [13.4, 17.6, 0]], DROP = [[0, -0.1, 22], [0.25, 0.36, 22], [0.85, 0.42, 22], [1.6, -0.6, 22], [2.6, -5, 22], [6.4, -9, 22], [8.6, -18, 22], [13.6, -26, 22], [16.4, -40, 22], [22, -52, 0]];
const TUBE = [[0, -0.3, 23], [0.55, 0.75, 23], [0.42, 1.0, 23], [1.05, 2.5, 23], [1.0, 3.2, 23], [0.72, 3.45, 23], [0.45, 4.9, 23], [-0.75, 6.4, 23], [-2.8, 7.6, 23], [-5.4, 8.3, 23], [-8.65, 8.6, 0]], BERM = [[0, -0.2, 20], [0.05, 0.20, 20], [0.22, 0.34, 20], [0.75, 0.30, 20], [1.5, -0.4, 0]], WALL = [[0, -0.2, 26], [0.05, 0.52, 26], [0.14, 0.62, 26], [0.52, 0.62, 26], [0.58, 0.50, 26], [0.64, -1.4, 0]];
const SINTER = [[0, -0.2, 27], [0.04, 0.15, 27], [0.14, 0.21, 27], [0.9, 0.19, 27], [2.0, -0.55, 0]], SKIN = [[0, -0.05, 25], [0.35, 0.24, 25], [0.85, 0.14, 25], [1.6, -1.3, 0]], RIDGE = [[0.02, -0.1, 22], [0.08, 0.42, 22], [0.38, 0.74, 22], [0.72, 0.66, 22], [0.92, 0.3, 22], [0.98, -0.1, 0]], BOARDS = [[0.55, 1.20, 21], [0.55, 2.04, 0]], LOW = [[0.35, 0.42, 29], [0.35, 1.06, 0]];
const POUR = [[SCARP[2] - 8.6, SCARP[3] + 0.5, 30], [SCARP[2] - 10.2, SCARP[3] * 0.72, 30], [SCARP[2] - 11.2, -1.4, 0]], both = (from, to, step, profile) => ({ from, to, step, profile }), one = (side, from, to, step, profile, more) => ({ from, to, step, profile, side, ...more }), c0 = CUT.from - CUT.open, c1 = CUT.to + CUT.open;

export const road = {
  id: 'r6b', seed: 20662, props: 'r6/fire.bin', skies: ['r6/ash.webp', 'r6/rose.webp', 'r6/crust.webp', 'r6/mount.webp', 'r6/plume.webp'], ...shape, pools, live, surface: 'ash', bed: 'fire-bed', music: 'music-r6', splash: 'fire-hiss', sounds: ['r6'],
  facing: [[-420, 5], [AT.mouth, 1.4]], gaze: { az: 3.20, swing: 0.40, lift: 0.30 }, studsTo: -1e4, windows: [9e5, 9e5], show: { s: 60, lat: 0.4 }, dust: [0.30, 0.22, 0.17, 0.16], tail: 0.03, mist: 0.30,
  asphalt: [[-416, AT.lip], [AT.land, shape.to - 10]],
  sides: [
    both(-416, AT.mouth, 6, HALL), both(AT.mouth - 6, AT.ring - 48, 4, RIM), one(1, AT.ring - 50, AT.ring - 10, 4, RIM), one(-1, AT.ring - 50, AT.ringEnd + 6, 5, DROP), one(1, AT.ring - 14, AT.ringEnd + 4, 5, INNER), both(AT.ringEnd + 2, AT.shore + 4, 4, RIM), both(AT.shore - 4, AT.lip - 2, 4, TUBE), both(AT.land, AT.land + 60, 4, RIM),
    one(1, AT.land + 60, AT.huts, 6, BERM), one(-1, AT.land + 60, c0, 6, BERM), one(-1, c0, c1, 3, SKIN), one(-1, CUT.from, CUT.to, 3, RIDGE, { inner: true }), one(-1, c1, AT.huts, 6, BERM), one(-1, SCARP[0] + 26, SCARP[1] - 26, 5, POUR, { inner: true }),
    both(AT.huts, AT.turn - 40, 6, WALL), both(AT.turn - 40, AT.plain - 24, 5, BERM), both(AT.plain - 24, 8780, 6, SINTER), one(-1, AT.back + 24, AT.back + 330, 4, BOARDS), one(1, AT.turn + 50, AT.turnEnd - 10, 4, LOW),
  ],
  ranges: { post: 420, bankA: 330, bankB: 330, bankC: 330, cliffA: 520, cliffB: 520, cliffC: 520, slabsA: 300, slabsB: 300, boulders: 240, hornito: 620, church: 1600, drownedA: 700, drownedB: 700, charredA: 380, charredB: 380, arch: 900, mouth: 1300, icicles: 200, pillarA: 420, pillarB: 420, hutA: 640, hutB: 700, obslamp: 460, warnpost: 420, cone: 520, vent: 360, redbush: 230, glassarch: 1500, firegate: 520, mast: 1300, dish: 700, cutend: 420 },
  light: {
    looks: [hall, crater, night, first, gold], keys: [[AT.mouth - 130, 0], [AT.mouth + 10, 1], [AT.shore, 1], [AT.shore + 180, 2], [AT.bankEnd - 60, 2], [AT.back + 120, 2.45], [AT.facing + 40, 3], [AT.turn, 3.25], [AT.turnEnd - 60, 4]], night: [-1e5, -9e4], dawn: [AT.back, AT.turn + 200], tunnel: [AT.shore + 22, AT.lip - 14],
    sun: { side: 0.060, height: [[AT.back, -0.03], [AT.facing, 0.030], [AT.turn, 0.050], [AT.finish, 0.080]], rise: 0.030 },
    rain: [[0, 0]], wet: [[0, 0], [AT.turn + 260, 0], [AT.turnEnd - 60, 0.75], [AT.plain + 40, 1]], exposure: [[AT.mouth - 100, 1.32], [AT.mouth + 60, 1.12], [AT.shore, 1.12], [AT.shore + 100, 1.30], [AT.lip, 1.5], [AT.back, 1.5], [AT.facing, 1.32], [AT.turn, 1.16], [AT.plain, 1.0]], warm: [[0, 0.2], [AT.back, 0.1]],
  },
};

// ------------------------------------------------------------------ what stands where
let land = null, vents = [];
/** Fills the plan: see plan.js. */
export function build(P) {
  const { course } = P, r = P.r, on = (kind, s, lat, h, o) => P.on(kind, s, lat, h, { col: C.one, ...o }), light = P.light.bind(P), halo = P.halo.bind(P), hw = (s) => course.hw(s), y = (s) => course.y(s); land = new Outside(course); vents = [];
  const at = (s, lat) => { const a = course.row(s, {}); return { a, x: a.x + Math.cos(a.th) * lat, z: a.z + Math.sin(a.th) * lat }; }, ground = (s, lat) => { const q = at(s, lat); return land.height(q.x, q.z, s, lat); }, spot = (kind, s, lat, o = {}) => { const q = at(s, lat), h = o.y ?? ground(s, lat) + (o.up || 0); return P.add(kind, { x: q.x, z: q.z, base: q.a.y, s, lat, street: 0.7, col: C.one, ...o, y: h, yaw: q.a.th + (o.yaw || 0) }); }, flip = (sd) => ({ yaw: sd > 0 ? 0 : Math.PI, dir: sd });
  const steam = (s, lat, H, k = {}) => { const q = at(s, lat); vents.push({ s, x: q.x, y: (k.y ?? ground(s, lat)) + (k.up || 0), z: q.z, H, wide: k.wide || 0.7, seed: 0.05 + r() * 0.9, full: k.full || 0.9, speed: k.speed || 0.9, fire: k.fire ?? 0.8, white: k.white ?? 0.35, soft: k.soft ?? 0.8, base: q.a.y }); }, edge = (s, sd) => course.edge(s, sd);

  // --- the hall: gutters of lava along both walls light it, cold lamps show the way, stones hang from its roof
  for (let s = -408; s < AT.mouth - 8; s += 8) for (const sd of [-1, 1]) light(s, sd * 12.2, -0.4, C.lava, 3.4, 8, 1.7); for (let s = -404, i = 0; s < AT.mouth - 10; s += 21, i++) { for (const sd of [-1, 1]) { on('post', s, sd * (hw(s) + 0.42), 0.34, { col: C.ice, dir: sd }); light(s, sd * (hw(s) - 0.2), 1.2, C.ice, 1.1, 0.6, 0.6); halo(s, sd * (hw(s) + 0.42), 1.46, C.ice, 0.8, 0.34); } light(s + 9, (r() - 0.5) * 12, 9, C.deep, 1.6 + r(), 4, 7, 2); }
  for (let s = -396; s < AT.mouth - 12; s += 9) { on('icicles', s, (r() - 0.5) * 13, 16.2, { yaw: r() * 6, sx: 1.4, sy: 1.4 + r() * 1.9, sz: 1.2, street: 0.6 }); if (r() < 0.55) { const sd = r() < 0.5 ? -1 : 1; on('boulders', s + 4, sd * (hw(s) + 4.6), 0.4, { yaw: r() * 6, sx: 0.7, sy: 0.9 + r() * 0.6, sz: 0.8 }); } }
  for (const [s, sd] of [[-120, -1], [-86, 1], [-4, -1], [118, 1], [206, -1], [292, 1], [372, -1]]) on(r() < 0.5 ? 'pillarA' : 'pillarB', s, sd * (hw(s) + 4.2), -0.4, { yaw: r() * 6, sx: 1.25, sy: 1.62, sz: 1.35, street: 0.8 });
  on('firegate', road.start + 52, 0, 0, { sx: (hw(90) + 0.9) / 11.6, col: C.gold }); for (const sd of [-1, 1]) { light(road.start + 52, sd * 10, 4.0, C.gold, 5, 1.2, 1.5); halo(road.start + 51.4, sd * (hw(90) - 0.5), 4.4, C.gold, 2.6, 0.45); } for (let s = -400; s < 60; s += 7) { const k = Math.exp(-Math.max(0, s - SURF) / 34); light(s, -11, 6, C.lava, 7 * k, 7.5, 7); light(s, 11, 6, C.lava, 7 * k, 7.5, 7); light(s, 0, 9, C.lava, 6 * k, 7.5, 9, 2); }

  // --- the crater: a bridge of rock in, the ledge round the fountain, the skin of the lake out
  on('mouth', AT.mouth + 2, 0, -0.2, { yaw: Math.PI, r: 40, street: 0.2 }); on('mouth', AT.shore - 1, 0, -0.2, { r: 40, street: 0.3, sx: 0.98 }); on('mouth', AT.lip - 3, 0, -0.4, { yaw: Math.PI, r: 40, street: 0.2, from: AT.lip - 260 });
  for (const [d, lat] of [[-30, 3.5], [-22, 9], [-36, 6]]) on('boulders', AT.ring + d, hw(AT.ring) + lat, -0.6, { yaw: d, sx: 1.7, sy: 1.6, sz: 1.7, street: 0.6 });                       // the nose of the rock
  for (let s = AT.mouth + 12; s < AT.shore - 8; s += 6.6) for (const sd of [-1, 1]) { const ring = s > AT.ring - 52 && s < AT.ringEnd + 8; if (ring ? sd > 0 || r() < 0.35 : r() < 0.14) continue; on(r() < 0.6 ? 'slabsA' : 'slabsB', s, sd * (hw(s) + 1.0 + r() * 0.5), -0.55, { yaw: r() * 6, sx: 0.5 + r() * 0.3, sy: 0.7 + r() * 0.7, sz: 0.65 + r() * 0.3, street: 0.4 }); }
  for (let s = AT.mouth + 6; s < AT.shore; s += 8) { const ring = s > AT.ring - 50 && s < AT.ringEnd; light(s, -12.5, -1, C.lava, ring ? 5.6 : 4.8, 6, ring ? 5 : 3.4); if (!ring) light(s, 12.5, -1, C.lava, 4.8, 6, 3.4); else { light(s, 11.5, 3, C.deep, 1.4 + r() * 1.4, 4, 3); if (r() < 0.6) light(s, 0, 9, C.gold, 2.6, 5, 9, 2); } }
  for (let s = AT.ring - 30, i = 0; s < AT.ringEnd; s += 15, i++) { on('post', s, -(hw(s) + 0.55), 0.38, { col: C.ice, dir: -1 }); light(s, -(hw(s) - 0.2), 1.3, C.ice, 0.9, 0.6, 0.5); halo(s, -(hw(s) + 0.55), 1.5, C.ice, 0.8, 0.34); } for (let s = AT.shore + 34; s < AT.lip - 6; s += 13) { light(s, (r() < 0.5 ? -1 : 1) * 11, r() * 5, C.deep, 1.8 + r() * 1.7, 4, 1.6); if (r() < 0.6) light(s + 6, 0, 8, C.lava, 1.0, 3, 5, 2); }

  // --- the black fields under the mountain: crust, chimneys, burned trees, the drowned village
  const free = (s, lat, m = 4) => { const rv = land.river(s); return !(rv !== null && Math.abs(lat - rv) < RIVER.width + m) && Math.abs(lat) > hw(s) + 4; }, FIELD = AT.land + 34, kinds = ['bankA', 'bankC', 'bankB', 'bankA', 'bankC'];
  for (let s = FIELD, k = 0; s < AT.back - 20; s += 10.5, k++) for (const sd of [-1, 1]) { const rv = land.river(s), near = rv !== null && sd < 0; if (near && s > SCARP[0] - 10 && s < SCARP[1]) continue; const off = near ? Math.abs(rv) + RIVER.width + 5 : edge(s, sd) + 2.6 + r() * 3.6; if (r() < (near ? 0.4 : 0.14) || off > 48) continue; spot(kinds[(k + (sd > 0 ? 2 : 0)) % 5], s, sd * off, { ...flip(sd), yaw: (sd > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.4, up: -0.25, sy: 0.5 + r() * 0.7, sx: 1 + r() * 0.5, sz: 1.06 }); }
  for (let i = 0; i < 120; i++) { const s = lerp(FIELD - 10, AT.back + 60, r()), sd = r() < 0.5 ? -1 : 1, lat = sd * (edge(s, sd) + 6 + r() * r() * 60); if (free(s, lat)) spot(P.pick(['slabsA', 'slabsB', 'boulders', 'boulders']), s, lat, { yaw: r() * 6, up: -0.1, sx: 0.9 + r() * 0.9, sy: 0.8 + r() * 0.8, sz: 0.9 + r() * 0.9 }); }
  for (let i = 0; i < 90; i++) { const s = lerp(FIELD + 20, AT.huts, r()), sd = r() < 0.5 ? -1 : 1, lat = sd * (edge(s, sd) + 4.5 + r() * r() * 46); if (free(s, lat)) spot(r() < 0.5 ? 'charredA' : 'charredB', s, lat, { yaw: r() * 6, up: -0.2, sx: 0.8 + r() * 0.6, sy: 0.8 + r() * 0.7, sz: 0.8 + r() * 0.6 }); }
  for (const [d, lat, q] of [[60, 24, 1.4], [120, -30, 1.2], [205, 44, 1.6], [290, -22, 1.1], [390, 30, 1.3], [480, -42, 1.5], [560, 21, 1.0], [640, 38, 1.4], [820, 22, 1.2], [960, 34, 1.5], [1090, 21, 1.1], [1200, 40, 1.4]]) { const s = AT.touch + d; if (!free(s, lat, 2)) continue; spot('hornito', s, lat, { yaw: r() * 6, sx: q, sy: q, sz: q, street: 0.3 }); halo(s, lat, ground(s, lat) - y(s) + 4.4 * q, C.lava, 3.4 * q, 0.42); if (Math.abs(lat) < 26) light(s, clamp(lat, -14, 14), 3, C.lava, 1.8, 3, 2); steam(s, lat, 13 * q, { up: 4 * q, fire: 1.3, white: 0.1, full: 0.85 }); }
  const paints = [lin('#b03a22'), lin('#2f6f86'), lin('#c9a03a'), lin('#d8d4c8')], V = AT.touch + 330; { const q = spot('church', V + 60, 42, { yaw: -0.4, up: 0.4 }); q.street = 0.2; } [[0, 30, 0.3, 'drownedA'], [26, 62, 1.2, 'drownedB'], [98, 28, -0.5, 'drownedB'], [124, 54, 0.8, 'drownedA'], [150, 31, 2.0, 'drownedA'], [-40, -31, 0.6, 'drownedB'], [-10, -48, 2.2, 'drownedA'], [70, -34, 1.0, 'drownedB']].forEach(([d, lat, a, kind], i) => spot(kind, V + d, lat, { yaw: a, up: 0.15, col: paints[i % 4].clone().multiplyScalar(0.55), street: 0.2 }));
  for (let s = AT.land + 8, i = 0; s < AT.huts - 6; s += s < AT.touch + 60 ? 9 : 23, i++) for (const sd of s < AT.touch + 60 ? [-1, 1] : i % 2 ? [-1] : [1]) { if (sd < 0 && s > c0 - 4 && s < c1 + 4) { if (s > CUT.from + 6 && s < CUT.to - 4) { on('post', s, -(hw(s) + CUT.gap / 2), 0.6, { col: C.ice, dir: 1, sy: 0.7 }); halo(s, -(hw(s) + CUT.gap / 2), 1.42, C.ice, 0.7, 0.35); } continue; } const e = edge(s, sd) + 0.5; on('post', s, sd * e, 0.28, { col: C.ice, dir: sd }); light(s, sd * (e - 0.6), 0.9, C.ice, 0.9, 0.6, 0.5); halo(s, sd * e, 1.4, C.ice, 0.8, 0.34); }
  BOMBS.forEach((b, i) => { if (b.drip) return; for (const [d, sd] of i % 2 ? [[-78, 1], [-44, -1]] : [[-78, -1], [-44, 1]]) { on('warnpost', b.s + d, sd * (hw(b.s) + 1.7), 0.1, { col: C.gold, seed: (i + 0.5) / 6 }); light(b.s + d, sd * 9.8, 3.7, C.gold, 0.9, 0.5, 0.4); } }); for (const b of BOMBS) { const q = on('cinder', b.s, b.lat, 0, { yaw: b.s, street: 0 }); q.s = null; q.from = b.s - 700; q.to = b.s + 80; q.y = -400; q.r = 3; }

  // --- the river, the wall behind it, and the blunt end of the ridge between road and skin
  for (let s = RIVER.from + 8; s < RIVER.to - 20; s += 9) { const lat = land.river(s), a = Math.abs(lat); if (a < 60) light(s, clamp(lat, -14, 14), 0.4, C.lava, 8.5 * Math.exp(-Math.max(0, a - 13) / 24), 8, 2.4); }
  for (let s = SCARP[0] + 12, i = 0; s < SCARP[1] - 8; s += 11.6, i++) { const h = SCARP[3] * land.scarp(s); if (h < 2) continue; spot(['cliffA', 'cliffC', 'cliffB'][i % 3], s, -SCARP[2], { ...flip(-1), y: y(s) - 1.4, sy: (h + 1.2 + r() * 4.2) / 12, sx: 1.1, sz: 1.20, street: 0.2 }); }
  on('cutend', CUT.from - 1, -(hw(CUT.from) + CUT.gap / 2), 0, { col: C.gold, street: 1 }); light(CUT.from - 1, -(hw(CUT.from) + 0.8), 0.9, C.gold, 2.6, 1, 1); for (const b of BOMBS) if (b.up) { on('hornito', b.s, b.lat - Math.sign(b.lat) * 0, -3.9, { sx: 0.5, sy: 0.86, sz: 0.5, street: 0.4 }); light(b.s, -14, 0.4, C.gold, 3, 3, 2); }
  for (const [s, k] of [[AT.bank - 60, 1.06], [AT.bankEnd + 40, 1.0]]) on('arch', s, 0, -0.3, { sx: k, sy: k, sz: 1.4, r: 30, street: 0.5 });

  // --- the observatory: they have watched all night, and now the light comes to the peak in front of them
  for (let s = AT.huts + 6, k = 0; s < AT.turn - 70; k++) { const sd = k % 2 ? 1 : -1, big = k % 3 === 1, len = big ? 12 : 9, mid = s + len / 2; spot(big ? 'hutB' : 'hutA', mid, sd * (hw(mid) + 5 + r() * 2), { ...flip(sd), col: paints[k % 4], street: 0.9 }); light(mid, sd * 9.8, 2.2, C.gold, 2.0, len * 0.5, 1.2); s += len + 16 + r() * 18; if (k % 4 === 2) { spot('dish', s, -sd * (hw(s) + 8), { ...flip(-sd), yaw: (sd > 0 ? Math.PI : 0) + r() - 0.5 }); s += 9; } } for (const [d, lat] of [[60, 30], [240, -33], [380, 31]]) { spot('mast', AT.huts + d, lat); halo(AT.huts + d, lat, 27.5, C.deep, 3, 0.25); }
  for (let s = AT.huts + 10, i = 0; s < AT.turn - 40; s += 34, i++) { const sd = i % 2 ? 1 : -1, lat = sd * (hw(s) + 0.85); on('obslamp', s, lat, 0.5, { ...flip(sd), col: C.ice }); light(s, lat - sd * 2.3, 6.6, C.ice, 3.4, 1.6, 0.7, 2); halo(s, lat - sd * 2.3, 6.55, C.ice, 2.0, 0.24); }

  // --- coloured hills, sulphur, first plants
  for (let i = 0; i < 170; i++) { const s = lerp(AT.back + 40, AT.plain, r()), sd = r() < 0.5 ? -1 : 1, lat = sd * (hw(s) + 3.2 + r() * r() * 50), kind = r() < 0.26 ? 'vent' : r() < 0.72 ? 'redbush' : 'boulders', q = kind === 'boulders' ? 0.8 + r() * 0.8 : 1 + r() * 0.8; if ((s > AT.huts - 20 && s < AT.turn - 40 && Math.abs(lat) < 24) || !free(s, lat)) continue; spot(kind, s, lat, { yaw: r() * 6, up: -0.1, sx: q, sy: q, sz: q, street: 0.3 }); if (kind === 'vent' && r() < 0.7) steam(s, lat, 8 + r() * 12, { up: 0.6, fire: 0, white: 0.9, full: 0.9 }); }
  for (const [s, lat, H] of [[AT.back + 200, 40, 30], [AT.facing + 30, -38, 34], [AT.facing + 150, 46, 30], [AT.huts + 300, 40, 26], [AT.turn + 90, 44, 34], [AT.turn + 230, 60, 40], [AT.turn + 360, 48, 34], [AT.turnEnd - 20, 66, 38], [AT.turnEnd + 40, -44, 30]]) steam(s, lat, H, { fire: 0, white: 1, soft: 1, wide: 0.8, full: 0.8, speed: 0.6 });
  for (let s = AT.turn - 20, i = 0; s < AT.plain - 20; s += 26, i++) { const sd = i % 2 ? -1 : 1; on('post', s, sd * (hw(s) + 0.5), 0.28, { col: C.ice, dir: sd }); halo(s, sd * (hw(s) + 0.5), 1.4, C.ice, 0.7, 0.16); }

  // --- the springs: a cone every 84 metres, left and right in turn; everything here comes back every 168 metres
  land.cones = []; for (let s = PLAIN, i = 0; s < 8780; s += STEP, i++) { const q = geyser(i), yy = s < AT.water + 14 ? ground(s, q.lat) - y(s) : -0.95; land.cones.push(y(s) + yy); on('cone', s, q.lat, yy, { yaw: i % 2 * 2.1, street: 0.2, sx: q.k, sy: q.k, sz: q.k }); for (const [d, sd] of [[21, 1], [63, -1]]) { on('post', s + d, sd * (hw(s) + 0.6), 0.15, { col: C.ice, dir: sd }); halo(s + d, sd * (hw(s) + 0.6), 1.28, C.ice, 0.6, 0.12); on('boulders', s + d + 11, sd * (hw(s) + 9.5), -1.0, { yaw: i % 2, sx: 0.9, sy: 0.8, sz: 1.2, street: 0.2 }); on('redbush', s + d + 12, sd * (hw(s) + 9.0), -0.5, { yaw: i % 2, sx: 1.3, sy: 1.2, sz: 1.3 }); } }
  on('glassarch', AT.finish - 6, 0, -0.1, { col: C.gold, street: 0.4, r: 40, sx: (hw(AT.finish) + 2.0) / 12.4 }); for (const sd of [-1, 1]) { light(AT.finish - 6, sd * 10, 5.4, C.gold, 5, 1, 1.4); halo(AT.finish - 6.4, sd * 9.2, 5.6, C.gold, 2.4, 0.30); }
}

// ------------------------------------------------------------------ what moves
export const uniforms = () => numbers(BOMBS.length);
export function more(place, tools) {
  const { course } = place, t = { ...tools, ADD: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, OVER: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } };
  place.landscape = land; place.peak = buildPeak(place, t); buildLand(place, t); place.crater = buildCrater(place, t);
  // the great fountain: three ropes straight up, eleven that fall into the lake on all sides, over the ledge
  const { x, z } = land.C, top = [x, TOP - 2, z], arches = Array.from({ length: 11 }, (_, i) => { const a = i / 11 * Math.PI * 2 + 0.2, far = 168 + (i * 7 % 5) * 9; return { from: top, to: [x + Math.cos(a) * far, land.lake - 1, z + Math.sin(a) * far], high: 34 + (i * 3 % 4) * 7, thick: 2.3 }; }), mid = (AT.ring + AT.ringEnd) / 2, inside = (s) => s > AT.mouth - 420 && s < AT.shore + 30;
  place.fire = buildFire(place, t, { arches, fountains: [[mid, 112, 84, TOP - 3], [mid, 108, 60, TOP - 3], [mid, 116, 66, TOP - 3]], bombs: BOMBS, fly: FLY, ropes: inside, lit: (i, s) => inside(s) }); place.vents = vents; vents = [];
  { // falling lava closes the hall behind the grid: a sheet across the road in the material of the curtain
    const g = new THREE.PlaneGeometry(1, 1, 16, 12), n = g.attributes.position.count, R = new Float32Array(n * 4), M = new Float32Array(n).fill(24), q = course.row(SURF, {}), p = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < n; i++) { const lat = p.getX(i) * 33, h = (p.getY(i) + 0.5) * 19 - 0.8, back = 2.2 * Math.cos(lat * 0.19) + 0.8 * Math.sin(lat * 0.9); R.set([lat, lat, h, 0], i * 4); p.setXYZ(i, q.x + Math.cos(q.th) * lat - Math.sin(q.th) * back, q.y + h, q.z + Math.sin(q.th) * lat + Math.cos(q.th) * back); N.setXYZ(i, Math.sin(q.th), 0, -Math.cos(q.th)); }
    g.setAttribute('aR', new THREE.BufferAttribute(R, 4)); g.setAttribute('aM', new THREE.BufferAttribute(M, 1)); place.surf = tools.put(tools.keep(g), place.walls?.material, 5.4, false);
  }
}

/** Returns move(t, h, s): t clock, h seconds passed, s metre of the car. */
export function alive(place) {
  const { course, U, light, crater: W, vents, peak: K } = place, L = light.U, sky = light.skies, loop = (n, v, k) => place.loop?.(n, v, k), a = {}, { C: O, peak, finish } = land, A = new Life(place, { NOW, bombs: BOMBS, since, fly: FLY, plain: PLAIN, cones: land.cones, vents, lookBack: true });
  // the side with most lava looks at the road
  const h0 = course.row(AT.huts, {}), yaw0 = Math.atan2(h0.z - peak.z, h0.x - peak.x) + 2.0, away = finish.th + Math.PI - 0.07, yaw1 = Math.atan2(Math.cos(away), -Math.sin(away)) + 2.0; let woke = false;

  return (t, h, s) => {
    A.tick(t, h, s); const { racing, race } = A, inside = s < AT.shore + 120, dawn = sstep(AT.back + 40, AT.turn, s); if (A.fresh) woke = false;
    U.uShow.value.set(1 - 0.94 * sstep(AT.back - 20, AT.facing + 40, s), dawn, sstep(AT.back + 20, AT.facing + 40, s)); L.uClouds.value = sky[s > AT.shore + 150 ? 1 : 0];
    // --- the mountain: from the inside a fountain in the crater, from the outside a peak. In the last bend, while it is out of the picture, it goes to its place behind the finish; there it stays as far behind as it was, so the endless road never leaves it
    const E = A.answer(AT.finish, 1.9), thrown = A.thrown(); K.hill.visible = s > AT.bankEnd; if (inside) { const deep = sstep(AT.mouth - 160, AT.mouth, s); A.inside(O.x, O.z, 0.45 + 1.0 * deep); K.U.uFlash.value.x = 0; A.clouds(s > AT.mouth - 420 && s < AT.shore + 20 ? { x: O.x, y: TOP + 2, z: O.z, H: 330, base: 0 } : null); }
    else {
      let { x, z } = peak; const late = s > AT.turn + 380; if (late) { const q = s > AT.finish ? course.row(s, a) : finish, n = light.R.uScreen.value, wide = sstep(0.7, 1.35, n.x / n.y), D = lerp(3500, 2500, wide) + 300 * sstep(2, 30, Math.max(0, E)); x = q.x + Math.sin(away) * D; z = q.z - Math.cos(away) * D; }
      const power = A.breath * (1 - 0.35 * dawn) + 0.2 * (1 - dawn) + thrown * 0.5 + A.out * 1.6; A.mountain(x, z, late ? yaw1 : yaw0, power, s > AT.turn ? course.y(Math.min(s, AT.finish)) : 0, thrown, 1 - 0.3 * dawn * (1 - A.out)); A.lightning(1 - 0.4 * dawn); A.clouds({ x, y: 318 * TALL, z, H: lerp(620, 1450, sstep(0.1, 9, E)), base: s > AT.turn ? 2.3 : 0 });
    }
    // --- lava. When the light turns green the mountain wakes up: a blow, and the hall shakes
    W.near(s); place.surf.visible = s < 420; place.country.visible = s > AT.shore + 60; A.lava((s < AT.mouth - 40 ? 0.7 : 1) * (1 - sstep(AT.back - 40, AT.facing, s)) * (L.uTun.value > 0.5 ? 0.3 : 1)); A.thunder(); if (racing && !woke && race.phase === 'race') { woke = true; place.say?.('fire-erupt', { volume: 0.55, rate: 0.8 }); place.kick?.(0.8 * A.calm); }
    // --- what belongs to one stretch, and one hint
    { const go = racing ? 1 : 0, v = race?.me.v || 0, rv = land.river(s), river = rv === null || s < AT.land ? 0 : clamp(1.15 - Math.abs(rv) / 44, 0, 1), pit = sstep(AT.mouth - 120, AT.mouth, s) * (1 - sstep(AT.shore - 20, AT.shore + 60, s)), roof = 1 - sstep(AT.mouth - 20, AT.mouth + 40, s) + sstep(AT.shore, AT.shore + 40, s) * (1 - sstep(AT.lip - 30, AT.lip, s)), skin = Math.max(sstep(AT.ringEnd, AT.ringEnd + 24, s) * (1 - sstep(AT.shore - 24, AT.shore, s)), race?.me.cut ? 1 : 0); loop('fire-lava', go * Math.max(river * 0.55, pit * 0.9, roof * 0.3 * (s < AT.mouth ? 1 : 0)), 0.9 + pit * 0.2); loop('fire-tube', go * roof * 0.55, 0.75 + v * 0.004); loop('fire-crust', go * skin * clamp(v / 80, 0, 1) * 0.6, 0.6 + v * 0.006); }
    if (racing && race.phase === 'race' && s < AT.finish) { if (s > CUT.from - 330 && s < CUT.from - 200) place.hint?.('crust'); else if (s > CUT.from - 20 && s < CUT.from + 60) place.hintDone?.('crust'); }
    A.done();
  };
}
