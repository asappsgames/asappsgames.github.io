// r6, Fire mountain: away from the mountain along a river of lava, back towards it through its bombs, up its foot, through a tube into the crater, over a bridge of cooling lava
// under arches of fire, behind a falling curtain, down into the first light, round a hot spring and home over the plain of the geysers, with the mountain straight ahead. It answers at the line.
//   r6/shape.js numbers of the road     r6/live.js what the mountain does to the race     r6/land.js ground and springs     r6/crater.js crater, lake, river     r6/fire.js arches, bombs, embers     r6/peak.js the mountain, its cloud, all steam     r6/glsl.js own materials     r6/sounds.js
// The first half of this file is plain numbers (walls, light), the second says what stands where and moves it.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin, rng } from '../util.js';
import { shape, AT, CUT } from './r6/shape.js';
import { BOMBS, FLY, NOW, live, slow, pools, since } from './r6/live.js';
import { Land, buildLand, RIVER, SCARP } from './r6/land.js';
import { buildCrater } from './r6/crater.js';
import { buildFire, ARCHES } from './r6/fire.js';
import { buildPeak } from './r6/peak.js';
import { Life, numbers, geyser, STEP, TALL } from './r6/life.js';
export { SURFACE, SIDE, PROP, SKY, BASE } from './r6/glsl.js';

const C = { lava: lin('#ff5a14'), deep: lin('#ff3206'), gold: lin('#ff9a3a'), cold: lin('#5fd8ff'), ice: lin('#9fe6ff'), white: lin('#e8f0ff'), rose: lin('#ff9a8a'), one: new V3(1, 1, 1) }, PLAIN = 5292;

// ------------------------------------------------------------------ light
const night = {
  uSkyTop: lin('#070516', 0.8), uSkyMid: lin('#150f33', 0.8), uSkyHor: lin('#34122c', 0.62), uSkySun: lin('#34122c', 0.66), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.08, 0.07, 0.15), uCloudAmb: lin('#54264e', 0.30),
  uHazeA: lin('#3a1420', 0.42), uHazeB: lin('#1a1436', 0.40), uAmb: lin('#443a78', 0.62), density: 0.00038, height: 90, far: 0.62,
};
const crater = { ...night, uSkyHor: lin('#7a2410', 0.85), uSkySun: lin('#7a2410', 0.9), uCloudAmb: lin('#a83c22', 0.42), uHazeA: lin('#7a2608', 0.62), uHazeB: lin('#5a1812', 0.60), uAmb: lin('#4c3560', 0.58), density: 0.0011, height: 120, far: 0.25 };
const first = {                                                  // the sun is not up yet, but the high clouds already see it
  uSkyTop: lin('#141a4c', 0.95), uSkyMid: lin('#4a3a78', 0.95), uSkyHor: lin('#b0647c', 0.85), uSkySun: lin('#ff6a3c', 1.4), uSunCol: new V3(2.6, 0.95, 0.52), uCloudLit: new V3(3.0, 0.95, 0.85), uCloudAmb: lin('#6a4c88', 0.52),
  uHazeA: lin('#8a587c', 0.80), uHazeB: lin('#6c5c92', 0.78), uAmb: lin('#6c66a4', 0.98), density: 0.00042, height: 170, far: 0.75,
};
const red = {
  uSkyTop: lin('#22347e', 0.95), uSkyMid: lin('#84588e', 1.0), uSkyHor: lin('#dc8478', 0.98), uSkySun: lin('#ff5426', 1.95), uSunCol: new V3(6.2, 2.15, 0.80), uCloudLit: new V3(4.2, 1.35, 0.90), uCloudAmb: lin('#6a5088', 0.60),
  uHazeA: lin('#c87a78', 0.95), uHazeB: lin('#a2769a', 0.92), uAmb: lin('#8478ac', 0.96), density: 0.00034, height: 190, far: 0.95,
};

// ------------------------------------------------------------------ walls. Profiles: [metres out, height, material of the piece that follows], materials from 20 on in glsl.js
const BERM = [[0, -0.2, 20], [0.05, 0.20, 20], [0.22, 0.34, 20], [0.75, 0.30, 20], [1.5, -0.4, 0]], WALL = [[0, -0.2, 26], [0.05, 0.52, 26], [0.14, 0.62, 26], [0.52, 0.62, 26], [0.58, 0.50, 26], [0.64, -1.4, 0]], ROCK = [[0, -0.2, 22], [0.10, 0.45, 22], [0.35, 0.85, 22], [0.95, 0.98, 22], [1.6, 0.5, 22], [2.0, -0.6, 0]], SINTER = [[0, -0.2, 27], [0.04, 0.15, 27], [0.14, 0.21, 27], [0.9, 0.19, 27], [2.0, -0.55, 0]], ARROWS = [[0.55, 1.20, 21], [0.55, 2.04, 0]];
const TUBE = [[0, -0.3, 23], [0.55, 0.75, 23], [0.42, 1.0, 23], [1.05, 2.5, 23], [1.0, 3.2, 23], [0.72, 3.45, 23], [0.45, 4.9, 23], [-0.75, 6.4, 23], [-2.8, 7.6, 23], [-5.4, 8.3, 23], [-8.45, 8.6, 0]], RIM = [[0, -0.05, 25], [0.30, 0.13, 25], [0.75, 0.06, 25], [1.15, -0.75, 25], [0.55, -2.4, 25], [-1.5, -3.7, 25], [-8.5, -4.2, 0]];
const BACK = [[0, -0.2, 28], [0.35, 0.9, 28], [1.35, 2.4, 28], [1.2, 3.2, 28], [1.75, 5.6, 28], [0.9, 8.0, 28], [-2.2, 9.7, 28], [-8.1, 10.3, 0]], ROOF = [[5.6, 13.2, 28], [4.6, 11.4, 28], [2.6, 10.3, 28], [-1.0, 9.9, 28], [-4.5, 10.2, 28], [-8.1, 10.3, 0]], LEDGE = [[0, -0.2, 22], [0.08, 0.36, 22], [0.35, 0.58, 22], [1.1, 0.52, 22], [2.5, 0.1, 22], [3.1, -2.2, 0]], FALL = [[4.05, 11.6, 24], [4.35, 4.0, 24], [5.4, -5, 24], [7.4, -13, 24], [8.2, -22, 0]];
const POUR = [[SCARP[2] - 9.2, SCARP[3] + 0.5, 30], [SCARP[2] - 10.6, SCARP[3] * 0.72, 30], [SCARP[2] - 11.4, -1.4, 0]];                     // over the scarp behind the river (the road is 10 m wide to each side there)
const both = (from, to, step, profile) => ({ from, to, step, profile }), one = (side, from, to, step, profile, more) => ({ from, to, step, profile, side, ...more }), c0 = CUT.from - CUT.open, c1 = CUT.to + CUT.open;
const arrows = [[1684, 1776, -1, ARROWS], [2134, 2252, -1, ARROWS], [4600, 5104, 1, [[0.35, 0.42, 29], [0.35, 1.06, 0]]]].map(([a, b, sd, p]) => one(sd, a, b, 4, p));

export const road = {
  id: 'r6', seed: 20266, props: 'r6/fire.bin', skies: ['r6/ash.webp', 'r6/rose.webp', 'r6/crust.webp', 'r6/mount.webp', 'r6/plume.webp'], ...shape, pools, live, slow, surface: 'ash', bed: 'fire-bed', music: 'music-r6', splash: 'fire-hiss',
  facing: [[-420, 1.4]], gaze: { az: 0.085, swing: 0.35, lift: 0.50 }, studsTo: -1e4, windows: [9e5, 9e5], show: { s: 60, lat: 0.4 }, dust: [0.30, 0.22, 0.17, 0.16], tail: 0.03, mist: 0.30,
  asphalt: [[-416, 8780]],
  sides: [
    one(-1, -416, 360, 6, WALL), one(1, -416, 1644, 6, BERM), one(-1, 360, 1644, 6, BERM), one(-1, 1644, c0, 5, ROCK), one(1, 1644, 2310, 5, ROCK), one(-1, c1, 2310, 5, ROCK), one(-1, c0, c1, 3, ROCK), one(-1, CUT.from, CUT.to, 3, [[0.02, -0.1, 22], [0.06, 0.70, 22], [0.18, 1.35, 22], [0.45, 1.62, 22], [0.70, 1.55, 22], [0.90, 0.8, 22], [0.98, -0.1, 0]], { inner: true }),
    both(2306, 2722, 4, TUBE), both(2716, 3192, 4, RIM), one(1, 3186, 3566, 4, BACK), one(-1, 3186, 3566, 4, ROOF), one(-1, 3186, 3566, 4, LEDGE), one(-1, 3214, 3558, 4, FALL),
    one(1, SCARP[0] + 26, SCARP[1] - 26, 5, POUR), both(3566, 3720, 5, ROCK), both(3720, 4480, 6, BERM), one(-1, 4480, 5270, 6, BERM), one(1, 4480, 5270, 6, [[0, -0.2, 27], [0.04, 0.12, 27], [0.14, 0.17, 27], [0.6, 0.12, 27], [1.6, -0.9, 0]]), both(5270, 8780, 6, SINTER), ...arrows,
  ],
  ranges: { post: 420, bankA: 330, bankB: 330, bankC: 330, cliffA: 520, cliffB: 520, cliffC: 520, slabsA: 300, slabsB: 300, boulders: 240, hornito: 620, church: 1600, drownedA: 700, drownedB: 700, charredA: 380, charredB: 380, arch: 900, mouth: 1300, icicles: 160, pillarA: 420, pillarB: 420, hutA: 640, hutB: 700, obslamp: 460, warnpost: 420, cone: 520, vent: 360, redbush: 230, glassarch: 1500, firegate: 520, mast: 1300, dish: 700, cutend: 420 },
  light: {
    looks: [night, crater, first, red], keys: [[2640, 0], [2740, 1], [3480, 1], [3660, 1.5], [3860, 2], [4500, 2.25], [5000, 2.85], [5300, 3]], night: [-1e5, -9e4], dawn: [3640, 4700], tunnel: [AT.tunnel + 20, AT.crater],
    sun: { side: 0.080, height: [[3500, -0.05], [4000, 0.02], [4800, 0.075], [5900, 0.098]], rise: 0.030 },
    rain: [[0, 0]], wet: [[0, 0], [4760, 0], [5000, 0.75], [5300, 1]], exposure: [[2250, 1.5], [2330, 1.35], [2660, 1.30], [2780, 1.10], [3560, 1.12], [3760, 1.35], [4500, 1.18], [5200, 1.02]], warm: [[0, 0.15], [3600, 0.1]],
  },
};

// ------------------------------------------------------------------ what stands where
let land = null, vents = [];
/** Fills the plan: see plan.js. */
export function build(P) {
  const { course } = P, r = P.r, on = (kind, s, lat, h, o) => P.on(kind, s, lat, h, { col: C.one, ...o }), light = P.light.bind(P), halo = P.halo.bind(P), hw = (s) => course.hw(s), y = (s) => course.y(s); land = new Land(course); vents = [];
  const at = (s, lat) => { const a = course.row(s, {}); return { a, x: a.x + Math.cos(a.th) * lat, z: a.z + Math.sin(a.th) * lat }; }, ground = (s, lat) => { const q = at(s, lat); return land.height(q.x, q.z, s, lat); }, spot = (kind, s, lat, o = {}) => { const q = at(s, lat), h = o.y ?? ground(s, lat) + (o.up || 0); return P.add(kind, { x: q.x, z: q.z, base: q.a.y, s, lat, street: 0.7, col: C.one, ...o, y: h, yaw: q.a.th + (o.yaw || 0) }); };
  const steam = (s, lat, H, k = {}) => { const q = at(s, lat); vents.push({ s, x: q.x, y: (k.y ?? ground(s, lat)) + (k.up || 0), z: q.z, H, wide: k.wide || 0.7, seed: 0.05 + r() * 0.9, full: k.full || 0.9, speed: k.speed || 0.9, fire: k.fire ?? 0.8, white: k.white ?? 0.35, soft: k.soft ?? 0.8, base: q.a.y }); }, inPool = (s, lat) => { const q = at(s, lat); return land.springs.some((S) => Math.hypot(q.x - S.x, q.z - S.z) < S.r + 5); }, flip = (sd) => ({ yaw: sd > 0 ? 0 : Math.PI, dir: sd });

  // --- the river of lava lights everything beside it
  for (let s = RIVER.from + 8; s < RIVER.to - 40; s += 9) { const lat = land.river(s), a = Math.abs(lat); if (a < 60) light(s, clamp(lat, -14, 14), 0.4, C.lava, a < 13 ? 4.0 : 8.5 * Math.exp(-(a - 13) / 24), 8, 2.4); }
  for (let s = 740; s < 850; s += 12) for (const sd of [-1, 1]) on('post', s, sd * (hw(s) + 0.45), 0.28, { col: C.ice, dir: sd });

  // --- the observatory at the start, on the left: people who listen to the mountain
  const paints = [lin('#b03a22'), lin('#2f6f86'), lin('#c9a03a'), lin('#d8d4c8')]; let k = 0; for (let s = -396; s < 330; k++) {
    const big = k % 3 === 1, L = big ? 12 : 9, mid = s + L / 2, lat = -(hw(mid) + 3.6 + r() * 1.6); spot(big ? 'hutB' : 'hutA', mid, lat, { ...flip(-1), col: paints[k % 4], street: 1.0 }); light(mid, -9.8, 2.2, C.gold, 2.2, L * 0.5, 1.2); light(mid + 2, -10, 2.6, C.cold, 1.0, 2, 0.8); s += L + 7 + r() * 16; if (k % 3 === 2) { spot('dish', s + 1, -(hw(s) + 7.5), { ...flip(-1), yaw: Math.PI + r() - 0.5 }); s += 12; }
  }
  for (let s = -404, i = 0; s < 330; s += 31, i++) { const sd = i % 2 ? 1 : -1, lat = sd * (hw(s) + (sd < 0 ? 0.85 : 0.6)); on('obslamp', s, lat, sd < 0 ? 0.5 : 0.25, { ...flip(sd), col: C.ice }); light(s, lat - sd * 2.3, 6.6, C.ice, 4.2, 1.6, 0.7, 2); light(s, lat - sd * 1.8, 0.3, C.ice, 1.8, 3.5, 1); halo(s, lat - sd * 2.3, 6.55, C.ice, 2.1, 0.30); }
  for (const [s, lat] of [[-340, -30], [-90, -34], [176, -31]]) { spot('mast', s, lat, {}); const q = at(s, lat); halo(s, lat, 27.5, C.deep, 3, 0.25); void q; }
  on('firegate', road.start + 52, 0, 0, { sx: (hw(90) + 1.3) / 11.6, col: C.gold }); for (const sd of [-1, 1]) { light(road.start + 52, sd * 10, 4.0, C.gold, 5, 1.2, 1.5); halo(road.start + 51.4, sd * (hw(90) - 0.2), 4.4, C.gold, 2.6, 0.45); } light(road.start + 52, 0, 6.6, C.gold, 2.0, 1, 4, 2);

  // --- black fields: broken crust, chimneys of spatter, burned trees; banks of clinker close to the road where there is no river
  for (let s = -400; s < 1650; s += 10.5) for (const sd of [-1, 1]) {
    const rv = land.river(s); if (sd > 0 && s > SCARP[0] && s < SCARP[1]) continue; const wet = rv !== null && Math.sign(rv) === sd && Math.abs(rv) < 60, e = hw(s); if (sd < 0 && s < 345) continue; if (s > 725 && s < 865) continue; if (r() < (wet ? 0.45 : 0.12)) continue;
    const kind = r() < 0.5 ? 'bankA' : r() < 0.5 ? 'bankB' : 'bankC', off = wet ? Math.abs(rv) + RIVER.width + 5 : e + 2.6 + r() * 3.5; if (wet && off > 45) continue; spot(kind, s, sd * off, { ...flip(sd), yaw: (sd > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.4, up: -0.25, sy: 0.55 + r() * (wet ? 0.5 : 0.75), sx: 1 + r() * 0.5, sz: 1.06 });
  }
  for (let s = SCARP[0] + 12, i = 0; s < SCARP[1] - 8; s += 11.6, i++) { const h = SCARP[3] * land.scarp(s); if (h < 2) continue; spot(['cliffA', 'cliffC', 'cliffB'][i % 3], s, SCARP[2], { y: y(s) - 1.4, sy: (h + 1.2 + r() * 4.2) / 12, sx: 1.1, sz: 1.09 + 0.12 * (SCARP[2] / 300), street: 0.2 }); if (i % 3 === 0) light(s, 14, 6, C.lava, 2.4, 6, 3); }
  const free = (s, lat) => { const rv = land.river(s); return !(rv !== null && Math.abs(lat - rv) < RIVER.width + 4) && Math.abs(lat) > hw(s) + 4; };
  for (let i = 0; i < 210; i++) { const s = lerp(-380, 2290, r()), sd = r() < 0.5 ? -1 : 1, lat = sd * (course.edge(s, sd) + 6 + r() * r() * 60); if (!free(s, lat) || (s < 340 && lat < 0 && lat > -34)) continue; spot(P.pick(['slabsA', 'slabsB', 'boulders', 'boulders']), s, lat, { yaw: r() * 6, up: -0.1, sx: 0.9 + r() * 0.9, sy: 0.8 + r() * 0.8, sz: 0.9 + r() * 0.9 }); }
  for (let i = 0; i < 120; i++) { const s = lerp(420, 2260, r()), sd = r() < 0.5 ? -1 : 1, lat = sd * (course.edge(s, sd) + 4.5 + r() * r() * 46); if (!free(s, lat)) continue; spot(r() < 0.5 ? 'charredA' : 'charredB', s, lat, { yaw: r() * 6, up: -0.2, sx: 0.8 + r() * 0.6, sy: 0.8 + r() * 0.7, sz: 0.8 + r() * 0.6 }); }
  for (const [s, lat, q] of [[-150, 58, 1.3], [90, 52, 1.1], [330, 47, 1.7], [240, 60, 1.3], [430, 50, 1.4], [560, 47, 1.8], [505, 56, 1.0], [610, -20, 1.2], [905, 20, 1.3], [1010, -44, 1.1], [1130, 24, 1.0], [1260, -21, 1.4], [1385, 30, 1.2], [1500, -27, 1.0], [1610, 19, 1.3], [1760, 24, 1.1], [2040, 28, 1.2], [2215, -20, 1.1]]) { spot('hornito', s, lat, { yaw: r() * 6, sx: q, sy: q, sz: q, street: 0.3 }); halo(s, lat, ground(s, lat) - y(s) + 4.4 * q, C.lava, 3.4 * q, 0.42); if (Math.abs(lat) < 24) light(s, clamp(lat, -14, 14), 3, C.lava, 1.8, 3, 2); steam(s, lat, 13 * q, { up: 4 * q, fire: 1.3, white: 0.1, full: 0.85 }); }

  // --- the village the lava took: a tower, a few roofs
  { const q = spot('church', 1062, -40, { yaw: 0.35, up: 0.4 }); q.street = 0.2; } for (const [s, lat, a, kind] of [[1000, -29, 0.3, 'drownedA'], [1030, -63, 1.2, 'drownedB'], [1098, -27, -0.5, 'drownedB'], [1125, -52, 0.8, 'drownedA'], [1150, -30, 2.0, 'drownedA'], [955, 30, 0.6, 'drownedB'], [985, 46, 2.2, 'drownedA'], [1078, 33, 1.0, 'drownedB']]) spot(kind, s, lat, { yaw: a, up: 0.15, col: paints[(s + 3) % 4 | 0].clone().multiplyScalar(0.55), street: 0.2 });

  // --- posts with a cold light along the whole dark part: they tell where the road goes, and their blue makes the fire redder
  for (let s = 344, i = 0; s < 2300; s += s > 1640 ? 13 : 24, i++) for (const sd of s > 1640 ? [-1, 1] : i % 2 ? [-1] : [1]) { if (sd < 0 && s > c0 - 8 && s < c1 + 8) { if (s > CUT.from + 6 && s < CUT.to - 4) { on('post', s, -(hw(s) + CUT.gap / 2), 1.5, { col: C.ice, dir: 1, sy: 0.7 }); halo(s, -(hw(s) + CUT.gap / 2), 2.32, C.ice, 0.7, 0.35); } continue; } const e = course.edge(s, sd) + (s > 1640 ? 0.62 : 0.5); on('post', s, sd * e, s > 1640 ? 0.8 : 0.28, { col: C.ice, dir: sd }); light(s, sd * (e - 0.6), 0.9, C.ice, 0.9, 0.6, 0.5); halo(s, sd * e, s > 1640 ? 1.9 : 1.4, C.ice, 0.8, 0.34); }
  for (const b of BOMBS) { const q = on('cinder', b.s, b.lat, 0, { yaw: b.s, street: 0 }); q.s = null; q.from = b.s - 700; q.to = b.s + 80; q.y = -400; q.r = 3; }
  BOMBS.forEach((b, i) => { if (b.drip) return; for (const [d, sd] of i % 2 ? [[-78, 1], [-44, -1]] : [[-78, -1], [-44, 1]]) { on('warnpost', b.s + d, sd * (hw(b.s) + 1.7), 0.1, { col: C.gold, seed: (i + 0.5) / 6 }); light(b.s + d, sd * 9.8, 3.7, C.gold, 0.9, 0.5, 0.4); } });

  // --- up the foot of the mountain: cuttings, one natural arch, the short cut with its roof
  const cliffs = ['cliffA', 'cliffB', 'cliffC']; let last = 0; const pick = () => { let q = Math.floor(r() * 3); if (q === last) q = (q + 1) % 3; last = q; return cliffs[q]; };
  for (let s = 1652; s < 2300; s += 11.6) for (const sd of [1, -1]) { const e = course.edge(s, sd), rise = ground(s, sd * (e + 11)) - y(s); if (rise > 2.2) on(pick(), s, sd * (e + 1.9 + r() * 0.8), -0.4, { ...flip(sd), col: C.one, sy: clamp((rise + 1.4 + r() * 1.6) / 12, 0.22, 1.5), sx: 1 + r() * 0.4, sz: 1.04, street: 0.9 }); else if (r() < 0.7) spot(r() < 0.5 ? 'bankC' : 'boulders', s, sd * (e + 2.6), { ...flip(sd), up: -0.3, sy: 0.5 + r() * 0.3, sz: 1.05 }); }
  on('arch', 1580, 0, -0.3, { sx: 1.06, sy: 1.05, sz: 1.4, r: 30, street: 0.5 }); { const m = (CUT.from + CUT.to) / 2; for (const s of [CUT.from + 18, m, CUT.to - 18]) on('arch', s, -(hw(s) + CUT.gap + CUT.width / 2), 0, { sx: 0.40, sy: 0.72, sz: s === m ? 2.4 : 1.2, r: 20, street: 0.8 }); on('cutend', CUT.from - 1, -(hw(CUT.from) + CUT.gap / 2), 0, { col: C.gold, street: 1 }); light(CUT.from - 1, -(hw(CUT.from) + 0.8), 0.9, C.gold, 2.6, 1, 1); }
  for (let s = 1690; s < 2300; s += 22) { const sd = r() < 0.5 ? -1 : 1; light(s, sd * 12, 0, C.lava, 1.3 + r() * 1.3, 5, 1.5); }

  // --- the tube and the crater
  on('mouth', 2312, 0, -0.2, { r: 40, street: 0.5, sx: 0.98 }); on('mouth', 2716, 0, -0.2, { yaw: Math.PI, r: 40, street: 0.2, from: 2640 }); for (let s = 2728; s < 3182; s += 6.6) for (const sd of [-1, 1]) if (r() < 0.86) on(r() < 0.6 ? 'slabsA' : 'slabsB', s, sd * (hw(s) + 1.0 + r() * 0.5), -0.55, { yaw: r() * 6, sx: 0.55 + r() * 0.3, sy: 0.75 + r() * 0.75, sz: 0.7 + r() * 0.3, street: 0.3 }); on('mouth', 3189, 0, -0.2, { r: 40, street: 0.2, sx: 1.0, sy: 1.12 });
  for (let s = 2324; s < 2716; s += 13) { const sd = r() < 0.5 ? -1 : 1; light(s, sd * 11, r() * 5, C.deep, 1.6 + r() * 1.6, 4, 1.6); if (r() < 0.6) light(s + 6, 0, 8, C.lava, 0.9, 3, 5, 2); }
  for (let s = 2704; s < 3200; s += 8) for (const sd of [-1, 1]) light(s, sd * 12, -1.5, C.lava, 4.6, 6, 3.4); for (const q of ARCHES) light(q.s, 0, 9, C.gold, 3.2, 5, 9, 2);
  for (let s = 3222, i = 0; s < 3562; s += 24, i++) { on(i % 2 ? 'pillarA' : 'pillarB', s, -(hw(s) + 2.0), 0, { ...flip(-1), yaw: r() * 6, sy: 1.0, sx: 0.9 + r() * 0.3, sz: 1 + r() * 0.5, street: 0.7 }); }
  for (let s = 3200; s < 3564; s += 9.5) { on('icicles', s, -(hw(s) - 2.4 + r() * 2.5), 10.0, { yaw: r() * 0.4, sy: 0.8 + r() * 0.8, street: 0.7 }); if (r() < 0.6) on('icicles', s + 4, hw(s) - 1.5, 9.4, { yaw: Math.PI + r() * 0.4, sy: 0.7 + r() * 0.6, street: 0.7 }); } for (let s = 3204; s < 3562; s += 4) if (Math.abs((s - 3222 + 240) % 24 - 12) < 10.5) light(s, -13, 3.5, C.lava, 6.0, 3.4, 5.5);                       // the pillars throw shadows
  for (let s = 3216; s < 3562; s += 7) { light(s, -7, 9.5, C.lava, 2.4, 3.5, 4, 2); light(s, 12.5, 3, C.lava, 1.2, 4, 4); }

  // --- down into the light: notch, coloured hills, sulphur, steam, the first plants
  for (let s = 3574; s < 3720; s += 11.6) for (const sd of [1, -1]) { const rise = ground(s, sd * (hw(s) + 11)) - y(s); if (rise > 1.6) on(pick(), s, sd * (hw(s) + 2.0 + r() * 0.8), -0.4, { ...flip(sd), col: C.one, sy: clamp((rise + 1.2 + r()) / 12, 0.2, 1.3), sx: 1 + r() * 0.4, sz: 1.04, street: 0.8 }); }
  for (let i = 0; i < 150; i++) { const s = lerp(3730, 5130, r()), sd = r() < 0.5 ? -1 : 1, lat = sd * (hw(s) + 3.2 + r() * r() * 50); if (inPool(s, lat)) continue; const kind = r() < 0.30 ? 'vent' : r() < 0.7 ? 'redbush' : 'boulders', q = kind === 'boulders' ? 0.8 + r() * 0.8 : 1 + r() * 0.8; spot(kind, s, lat, { yaw: r() * 6, up: -0.1, sx: q, sy: q, sz: q, street: 0.3 }); if (kind === 'vent' && r() < 0.7) steam(s, lat, 8 + r() * 12, { up: 0.6, fire: 0, white: 0.9, full: 0.9 }); }
  for (let i = 0; i < 110; i++) { const s = lerp(4000, 5400, r()), sd = r() < 0.5 ? -1 : 1, lat = sd * (hw(Math.min(s, 5200)) + 2.6 + r() * r() * (s > PLAIN ? 14 : 30)); if (s > 5300 || inPool(s, lat)) continue; spot('redbush', s, lat, { yaw: r() * 6, up: -0.08, sx: 1 + r() * 0.9, sy: 0.9 + r() * 0.8, sz: 1 + r() * 0.9, street: 0.3 }); }
  for (const [s, lat, H] of [[3790, -34, 34], [3910, 30, 26], [4060, -46, 40], [4200, 36, 30], [4330, -30, 34], [4470, 44, 38], [4600, -36, 30], [4700, -44, 30], [4950, -60, 34]]) steam(s, lat, H, {  fire: 0, white: 1, soft: 1, wide: 0.8, full: 0.8, speed: 0.6 });
  for (const [a, f, H] of [[0.4, 0.55, 44], [1.7, 0.72, 52], [2.9, 0.40, 60], [4.1, 0.80, 46], [5.2, 0.62, 56]]) { const S = land.spring; vents.push({ s: 4740 + a * 30, x: S.x + Math.cos(a) * S.r * f, y: S.y, z: S.z + Math.sin(a) * S.r * f, H, wide: 0.85, seed: 0.1 + a * 0.14, full: 0.75, speed: 0.5, fire: 0, white: 1, soft: 1, base: S.y }); }
  for (let s = 3740, i = 0; s < PLAIN - 20; s += 26, i++) { const sd = i % 2 ? -1 : 1; on('post', s, sd * (hw(s) + 0.5), 0.28, { col: C.ice, dir: sd }); halo(s, sd * (hw(s) + 0.5), 1.4, C.ice, 0.7, 0.16); }

  land.cones = [];
  // --- the plain of the geysers: a cone every 84 metres, left and right in turn; everything here comes back every 168 metres
  for (let s = PLAIN, i = 0; s < 8780; s += STEP, i++) { const q = geyser(i), yy = s < 5330 ? ground(s, q.lat) - y(s) : -0.95; land.cones.push(y(s) + yy); on('cone', s, q.lat, yy, { yaw: i % 2 * 2.1, col: C.one, street: 0.2, sx: q.k, sy: q.k, sz: q.k }); for (const [d, sd] of [[21, 1], [63, -1]]) { on('post', s + d, sd * (hw(s) + 0.6), 0.15, { col: C.ice, dir: sd }); halo(s + d, sd * (hw(s) + 0.6), 1.28, C.ice, 0.6, 0.12); on('boulders', s + d + 11, sd * (hw(s) + 9.5), -1.0, { yaw: i % 2, sx: 0.9, sy: 0.8, sz: 1.2, street: 0.2 }); on('redbush', s + d + 12, sd * (hw(s) + 9.0), -0.5, { yaw: i % 2, sx: 1.3, sy: 1.2, sz: 1.3 }); } }
  on('glassarch', AT.finish - 6, 0, -0.1, { col: C.gold, street: 0.4, r: 40, sx: (hw(AT.finish) + 2.0) / 12.4 }); for (const sd of [-1, 1]) { light(AT.finish - 6, sd * 10, 5.4, C.gold, 5, 1, 1.4); halo(AT.finish - 6.4, sd * 9.2, 5.6, C.gold, 2.4, 0.30); }
}

// ------------------------------------------------------------------ what moves
export const uniforms = () => numbers(BOMBS.length);
export function more(place, tools) {
  const { course } = place, t = { ...tools, ADD: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, OVER: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } }, a = course.row(2955, {});
  place.landscape = land; land.peak = { x: a.x + Math.sin(a.th) * 1420, z: a.z - Math.cos(a.th) * 1420 }; place.peak = buildPeak(place, t); buildLand(place, t); place.crater = buildCrater(place, t); place.fire = buildFire(place, t); place.vents = vents; vents = [];
}

/** Returns move(t, h, s): t clock, h seconds passed, s metre of the car. */
export function alive(place) {
  const { course, U, light, crater: W, vents } = place, L = light.U, sky = light.skies, loop = (n, v, k) => place.loop?.(n, v, k), a = {}, base = land.peak, g0 = course.row(road.start, {}), end = course.row(5120, {}), Fth = course.th(road.finish), A = new Life(place, { NOW, bombs: BOMBS, since, fly: FLY, plain: PLAIN, cones: land.cones, vents });
  // behind the gallery the road runs so close that its foot would lie over it: there it steps back, while nobody looks
  const out0 = course.row(3700, {}), far0 = Math.hypot(base.x - out0.x, base.z - out0.z), away = { x: (base.x - out0.x) / far0 * 1100, z: (base.z - out0.z) / far0 * 1100 }, start = { x: g0.x + Math.sin(g0.th + Math.PI + 0.25) * 4200, z: g0.z - Math.cos(g0.th + Math.PI + 0.25) * 4200 };
  // the side with most lava looks at the road
  const from = [g0, course.row(2955, {}), end].map((q) => [q.x, q.z]), turned = (s, x, z) => { const q = s > 4200 ? from[2] : from[1], a = Math.atan2(q[1] - z, q[0] - x); if (s >= 320) return a + 2.0; const b = Math.atan2(from[0][1] - z, from[0][0] - x); return b + 2.0 + (((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * sstep(50, 320, s); };

  return (t, h, s) => {
    A.tick(t, h, s); const { racing, race } = A;
    // --- light of the night and of the morning
    const dawn = sstep(3560, 4300, s); U.uShow.value.set(1 - 0.94 * sstep(3500, 4000, s), dawn, sstep(3600, 4000, s)); L.uClouds.value = sky[s > 3400 ? 1 : 0];

    // --- the mountain: behind the grid at the start, straight ahead of the bridge, straight ahead again at the end. It only moves while nobody can see it.
    const E = A.answer(AT.finish), thrown = A.thrown(); let x, z; if (s < 4200) { const k = sstep(50, 320, s); x = lerp(start.x, base.x, k); z = lerp(start.z, base.z, k); const back = sstep(3240, 3480, s); x += away.x * back; z += away.z * back; } else { const q = s < 5120 ? end : course.row(s, a), n = light.R.uScreen.value, wide = sstep(0.7, 1.35, n.x / n.y), D = lerp(lerp(3700, 3450, sstep(5120, 5820, s)) + 700 * sstep(1, 9, Math.max(0, E)), lerp(2900, 2550, sstep(5120, 5820, s)), wide), th = Fth - lerp(0.052, 0.098, wide); x = q.x + Math.sin(th) * D; z = q.z - Math.cos(th) * D; }
    const power = A.breath * (1 - 0.35 * dawn) + sstep(1500, 3000, s) * (1 - dawn) * 0.35 + thrown * 0.5 + A.out * 1.5 + (s > 5300 && E < 0 ? 0.25 * sstep(5300, 5800, s) : 0), low = s > 4500 ? course.y(Math.min(s, 5800)) : 0;
    A.mountain(x, z, turned(s, x, z), power, low, thrown, 1 - 0.3 * dawn * (1 - A.out)); A.lightning(1 - 0.4 * dawn); A.clouds({ x, y: 318 * TALL, z, H: lerp(620, 1450, sstep(0.1, 9, E)), base: s > 4500 ? 2.3 : 0 });

    // --- lava
    W.near(s); place.pool.visible = s > 3900 && s < 5900; A.lava((1 - sstep(3500, 3700, s)) * (L.uTun.value > 0.5 ? 0.35 : 1)); A.thunder();
    // --- what belongs to one stretch: the river, the tube, the crust under the wheels, the curtain; and one hint
    { const go = racing ? 1 : 0, v = race?.me.v || 0, rv = land.river(s), river = rv === null ? 0 : clamp(1.15 - Math.abs(rv) / 44, 0, 1) * (1 - sstep(980, 1100, s)), lake = sstep(2690, 2760, s) * (1 - sstep(3560, 3640, s)), wall = sstep(3200, 3250, s) * (1 - sstep(3540, 3580, s)); loop('fire-lava', go * Math.max(river * 0.55, lake * 0.6 + wall * 0.35), 0.9 + wall * 0.25); loop('fire-tube', go * sstep(2300, 2340, s) * (1 - sstep(2690, 2730, s)) * 0.6, 0.8 + v * 0.004); loop('fire-crust', go * sstep(2716, 2740, s) * (1 - sstep(3176, 3192, s)) * clamp(v / 80, 0, 1) * 0.6, 0.6 + v * 0.006); }
    if (racing && race.phase === 'race' && s < AT.finish) { if (s > 880 && s < 980) place.hint?.('bombs'); else if (s > 1060 && s < 1120) place.hintDone?.('bombs'); }
    A.done();
  };
}
