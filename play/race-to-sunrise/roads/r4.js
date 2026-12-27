// r4, Storm coast: from a fishing village round a stormy bay, waves over the sea wall, a gallery in the cliff, a causeway under one giant wave, up past the lighthouse,
// over the hanging bridge while the storm breaks, and one long turn into the sun that comes in under the edge of the clouds.
//   r4/shape.js numbers of the road     r4/live.js what the storm does to the race     r4/land.js ground     r4/sea.js all water and spray     r4/glsl.js own materials, lightning, rainbow     r4/sounds.js
// The first half of this file is plain numbers (walls, light), the second says what stands where and moves it.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin, rng } from '../util.js';
import { shape, AT, CUT, LIGHT } from './r4/shape.js';
import { BREAKERS, NOW, live, slow, pools, since, gust } from './r4/live.js';
import { Land, buildLand } from './r4/land.js';
import { buildSea, JETS } from './r4/sea.js';
import { buildLamp } from './r4/lamp.js';
export { SURFACE, SIDE, PROP, SKY } from './r4/glsl.js';

const C = { warm: lin('#ffb060'), lamp: lin('#ffc27a'), amber: lin('#ff9a3a'), red: lin('#ff4a28'), white: lin('#e8f0ff'), sea: lin('#2a8a90'), one: new V3(1, 1, 1) }, PIERS = [AT.bridge + 10, 3995, 4325, AT.bridgeEnd];

// ------------------------------------------------------------------ light
const storm = {
  uSkyTop: lin('#03060c', 0.6), uSkyMid: lin('#0a1622', 0.8), uSkyHor: lin('#1f4644', 0.85), uSkySun: lin('#9cc08c', 1.05), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.50, 0.80, 0.70), uCloudAmb: lin('#1f3148', 0.40),
  uHazeA: lin('#17343c', 0.50), uHazeB: lin('#1c2c44', 0.48), uAmb: lin('#2f4c66', 0.60), density: 0.00055, height: 90, far: 0.70,
};
const under = { ...storm, uSkyHor: lin('#2a4a5e', 0.95), uSkySun: lin('#b89c6a', 1.1), uCloudLit: new V3(0.60, 0.62, 0.56), uCloudAmb: lin('#3c5670', 0.55), uHazeA: lin('#27505c', 0.75), uHazeB: lin('#2c4660', 0.72), uAmb: lin('#40607e', 0.95), density: 0.0008, height: 160, far: 0.6 };
const break_ = {                                                 // the sun has found the gap: gold from behind, a slate wall of storm ahead
  uSkyTop: lin('#26344e', 0.85), uSkyMid: lin('#33445e', 0.95), uSkyHor: lin('#4a7284', 1.05), uSkySun: lin('#ffab52', 1.7), uSunCol: new V3(6.4, 3.6, 1.5), uCloudLit: new V3(4.4, 2.7, 1.75), uCloudAmb: lin('#4a5a78', 0.55),
  uHazeA: lin('#54707e', 0.95), uHazeB: lin('#5c6f88', 0.92), uAmb: lin('#5f7699', 0.92), density: 0.00042, height: 190, far: 0.85,
};
const gold = {
  uSkyTop: lin('#2c5a92', 0.95), uSkyMid: lin('#6f8cb0', 1.05), uSkyHor: lin('#a4bcb6', 1.05), uSkySun: lin('#ffb458', 2.0), uSunCol: new V3(5.6, 2.9, 1.12), uCloudLit: new V3(3.1, 1.55, 0.80), uCloudAmb: lin('#5e6688', 0.62),
  uHazeA: lin('#c89c86', 1.0), uHazeB: lin('#a898a4', 0.95), uAmb: lin('#8494b4', 0.92), density: 0.00032, height: 190, far: 1,
};

// ------------------------------------------------------------------ walls. Profiles: [metres out, height, material of the piece that follows], materials from 20 on in glsl.js
const WALL = [[0, -0.2, 20], [0.05, 0.46, 20], [0.14, 0.57, 20], [0.50, 0.57, 20], [0.58, 0.44, 20], [0.62, -1.8, 0]], KERB = [[0, -0.2, 20], [0.03, 0.26, 20], [0.09, 0.32, 23], [0.7, 0.32, 0]], VERGE = [[0, -0.2, 20], [0.05, 0.42, 20], [0.14, 0.50, 20], [0.46, 0.50, 24], [2.9, 0.42, 24], [3.6, 0.0, 0]];
const EDGE = [[0, -0.2, 27], [0.04, 0.17, 27], [0.12, 0.22, 27], [0.85, 0.20, 27], [1.9, -0.55, 0]], PLANK = [[0, -0.2, 25], [0.02, 0.30, 25], [0.30, 0.32, 25], [0.34, -0.9, 0]], RAIL = [[0.10, 0.92, 25], [0.11, 1.12, 25], [0.22, 1.12, 25], [0.23, 0.92, 0]], ARROWS = [[0.55, 1.20, 21], [0.55, 2.04, 0]];
const both = (from, to, step, profile) => ({ from, to, step, profile }), one = (side, from, to, step, profile, more) => ({ from, to, step, profile, side, ...more }), c0 = CUT.from - CUT.open, c1 = CUT.to + CUT.open;
const arrows = [[966, 1056, -1], [1108, 1316, 1], [1356, 1456, -1], [1498, 1636, 1], [3046, 3154, -1], [3196, 3344, 1], [3386, 3504, -1], [4716, 4990, -1]].map(([a, b, sd]) => one(sd, a, b, 4, ARROWS));

export const road = {
  id: 'r4', seed: 20264, props: 'r4/storm.bin', skies: ['r4/edge.webp'], ...shape, pools, live, slow, bed: 'storm-bed', music: 'music-r4',
  facing: [[-420, 3.4], [330, 3.4], [400, 1.4]], studsTo: -1e4, windows: [9e5, 9e5], show: { s: 214, lat: 0.4 },
  asphalt: [[-416, 8780]],
  sides: [
    one(-1, -416, 336, 6, KERB), one(1, -416, 392, 6, [[0, -0.05, 23], [0.02, 0.15, 23], [0.3, 0.17, 26], [6.4, 0.24, 24], [17, 0.5, 0]]), one(-1, 336, c0, 6, WALL), one(1, 392, 1698, 6, VERGE), one(-1, c1, 1698, 6, WALL),
    one(-1, c0, c1, 3, [[0, -0.2, 20], [0.03, 0.30, 20], [0.10, 0.36, 23], [0.9, 0.34, 20], [1.0, -3.2, 0]]), one(-1, CUT.from, CUT.to, 3, [[0.02, -0.1, 20], [0.08, 0.80, 20], [0.18, 0.94, 20], [0.84, 0.94, 20], [0.93, 0.80, 20], [0.98, -0.1, 0]], { inner: true }),
    one(-1, 1698, 2234, 4, [[0, -0.2, 23], [0.03, 0.74, 23], [0.10, 0.82, 23], [0.42, 0.82, 23], [0.46, -1.0, 0]]), one(1, 2234, 2446, 5, VERGE), one(-1, 2234, 2446, 5, WALL),
    both(2446, 3036, 5, WALL), both(3036, AT.bridge, 4, WALL), both(AT.bridge, AT.bridgeEnd + 12, 6, PLANK), both(AT.bridge, AT.bridgeEnd + 12, 6, RAIL), one(-1, AT.bridgeEnd + 12, 5460, 5, WALL), one(1, AT.bridgeEnd + 12, 5460, 5, VERGE), both(5460, 8780, 6, EDGE), ...arrows, ...BREAKERS.map((b) => one(-1, b.s - b.half - 24, b.s + b.half + 14, 3.2, b.mole ? [[0.02, 0.30, 28], [0.03, 0.41, 28], [0.12, 0.42, 0]] : [[0.02, 0.48, 28], [0.03, 0.60, 28], [0.12, 0.62, 0]])),
  ],
  tail: 0.025, mist: 0.36, weather: { fall: 12, streak: 1.5, width: 1.1, tint: [0.95, 1.05, 1.12] }, ranges: { quaylamp: 460, walllamp: 420, glow: 420, buoy: 700, warnpost: 420, gearA: 240, gearB: 240, grass: 145, gorse: 260, tidepole: 900, bay: 700, wallA: 720, wallB: 720, wallC: 720, wallD: 720, stackP: 2200, ropegate: 2200, deck: 620, sheepA: 420, sheepB: 420, pine: 380, quay: 520, boulders: 300, stepsA: 330, stepsB: 330, stormgate: 500, wreck: 1500, bulb: 520, rowboat: 420, cutend: 420 },
  light: {
    looks: [storm, under, break_, { ...gold, uSunCol: new V3(5.2, 2.7, 1.05) }, gold], keys: [[2900, 0], [3480, 1], [3620, 1.08], [3900, 1.92], [4400, 2], [4700, 2.12], [4960, 2.62], [5240, 3], [6000, 4]], night: [-1e5, -9e4], dawn: [3600, 4700],
    sun: { side: 0.10, height: [[3500, -0.02], [3860, 0.050], [5000, 0.062], [5900, 0.072]], rise: 0.028 },
    rain: [[-420, 1], [1696, 1], [1712, 0.05], [2222, 0.05], [2240, 1], [AT.wave + 20, 1], [AT.wave + 50, 0.12], [AT.waveEnd - 40, 0.12], [AT.waveEnd, 1], [3560, 0.9], [4000, 0.55], [4700, 0.25], [5100, 0]], wet: [[0, 1]],
    exposure: [[1690, 1.62], [1730, 1.45], [2215, 1.45], [2260, 1.62], [3500, 1.5], [3900, 1.12], [4700, 1.05], [5500, 0.94]], warm: [[0, 0]],
  },
};

// ------------------------------------------------------------------ what stands where
let land = null;
/** Fills the plan: see plan.js. o: what the second side (r4b.js) wants otherwise. land: see Land. gate: [metre, turn] of the storm gate. breakers. back. gap: [from, to] where the bridge has lost its deck. to: last metre of the tidal road. wreck: metre of the old ship. */
export function build(P, o = {}) {
  const { course } = P, r = P.r, on = P.on.bind(P), light = P.light.bind(P), halo = P.halo.bind(P), hw = (s) => course.hw(s), y = (s) => course.y(s); land = new Land(course, o.land); const outer = o.to ?? 8780, ship = o.wreck ?? AT.finish - 24, waves = o.breakers || BREAKERS;
  const at = (s, lat) => { const a = course.row(s, {}); return { a, x: a.x + Math.cos(a.th) * lat, z: a.z + Math.sin(a.th) * lat }; }, ground = (s, lat) => { const q = at(s, lat); return land.height(q.x, q.z, s, lat); }, spot = (kind, s, lat, o = {}) => { const q = at(s, lat), h = o.y ?? ground(s, lat); return P.add(kind, { x: q.x, z: q.z, base: q.a.y, s, lat, street: 0.7, col: C.one, ...o, y: h, yaw: q.a.th + (o.yaw || 0) }); };

  // --- cliffs of basalt: pieces of 12 m wherever the land stands higher than the road; stones down to the water where it is low
  const walls = ['wallA', 'wallB', 'wallC', 'wallD']; let last = 0; const pickWall = () => { let k = Math.floor(r() * 4); if (k === last) k = (k + 1) % 4; last = k; return walls[k]; };
  for (let s = -408; s < 5470; s += 11.2) for (const sd of [1, -1]) {
    if ((s > 2440 && s < 2990) || (s > AT.bridge - 6 && s < AT.bridgeEnd + 30)) continue; const gal = s > 1690 && s < 2240, foot = s > 2450 ? 1.6 : sd > 0 ? (gal ? 5.0 : s < 200 ? 17 : s < 400 ? lerp(17, 2.4, sstep(200, 400, s)) : 2.4) : 1.6, e = course.edge(s, sd), rise = ground(s, sd * (e + foot + 9.5)) - y(s);
    if ((sd < 0 && s < 2450) || s > 4500) continue;
    if (rise > 2.4) on(pickWall(), s, sd * (e + foot), -0.4, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: C.one, sx: 0.95 + r() * 0.3, sy: (rise + 0.6 + r() * 1.2) / 12, sz: 1.02, street: 0.9, ...(gal && s < 2220 ? { to: 1714 } : {}) });                     // over the gallery: nobody sees them from inside
  }
  for (let s = 344; s < 2440; s += 11.4) { // the seaward side
    const e = course.edge(s, -1), h = y(s); if (h < 9.3) on(r() < 0.5 ? 'stepsA' : 'stepsB', s, -(e + 1.0), -0.2, { yaw: Math.PI, dir: -1, col: C.one, sy: Math.max(0.7, h / 4.2), sx: 0.95 + r() * 0.25, sz: 1.02, street: 0.5 }); else spot(pickWall(), s, -(e + 10.2), { y: -0.6, sy: (h - 0.8) / 12, sz: 1.02, street: 0.3 });
  }
  for (let s = 2456; s < 3000; s += 19) for (const sd of [1, -1]) on(r() < 0.5 ? 'stepsA' : 'stepsB', s, sd * (hw(s) + 0.9), -0.2, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: C.one, sy: 0.74, sx: 0.62, sz: 1.68, street: 0.5 });
  land.contour(3.5, 16.5, (x, z, nx, nz, s, lat) => { // and round the whole coast, where the road does not come near
    if (Math.abs(lat) < hw(s) + 17 && (lat < 0 || s > 2400 || Math.abs(lat) < hw(s) + 10)) return; if (s > 4500 && Math.abs(lat) < hw(s) + 44) return; const o = land.near(x - nx * 13, z - nz * 13), h = land.height(x - nx * 13, z - nz * 13, o.s, o.lat); if (h < 6) return;
    P.add(pickWall(), { x: x + nx * 3, y: -0.8, z: z + nz * 3, yaw: Math.atan2(-nz, -nx), base: 0, s, lat: clamp(lat, -40, 40), dir: 1, col: C.one, street: 0, sx: 1.35, sy: (h + 1.6 + r() * 2) / 12, sz: 1.5, r: Math.max(16, h) });
  });
  for (let i = 0; i < 90; i++) { const s = lerp(400, 5400, r()), sd = r() < 0.5 ? 1 : -1; if ((s > 1680 && s < 2250) || (s > 2440 && s < 3040) || (s > 3600 && s < 4740) || (sd < 0 && s < 2450)) continue; on('boulders', s, sd * (course.edge(s, sd) + 2.3 + r()), 0.25, { yaw: r() * 6, col: C.one, sx: 0.7 + r() * 0.5, sy: 0.7 + r() * 0.4, sz: 0.7 + r() * 0.5 }); }
  for (let s = 2238; s < 2440; s += 4.6) { on(r() < 0.4 ? 'boulders' : r() < 0.5 ? 'gorse' : 'grass', s, -(course.edge(s, -1) + 2.2 + r() * 3.4), -0.1, { yaw: r() * 6, col: C.one, sx: 0.9 + r() * 0.6, sy: 0.8 + r() * 0.5, sz: 0.9 + r() * 0.6, street: 0.5 }); }
  for (let s = 396; s < 5440; s += 5.5) for (const sd of [1, -1]) { if ((s > 1690 && s < 2240) || (s > 2440 && s < 3030) || (s > AT.bridge - 20 && s < AT.bridgeEnd + 20) || r() < 0.25) continue; const low = sd < 0 && s < 2450; const high = low && y(s) > 9.4; if (low && !high && r() < 0.5) continue; const lat = sd * (course.edge(s, sd) + (low ? 1.1 : 1.7) + r() * (s > 4600 || high ? 5.5 : 1.3)); on(r() < 0.22 && !low ? 'gorse' : 'grass', s, lat, low ? 0.0 : s > 3030 && sd < 0 ? 0.15 : 0.42, { yaw: sd > 0 ? r() * 0.6 - 0.3 : Math.PI + r() * 0.6, col: C.one, sx: 0.8 + r() * 0.5, sy: 0.7 + r() * 0.6, sz: 0.9 + r() * 0.3 }); }

  // --- out in the bay: stacks, a gate of rock, the light
  const far = { s: null, base: 0, street: 0, col: C.one }, sea = (kind, s, lat, o) => { const q = at(s, lat); P.add(kind, { ...far, x: q.x, z: q.z, y: 0, yaw: r() * 6, ...o }); };
  for (const [s, lat, k, b] of [[500, -88, 1.0], [560, -118, 0.7, 1], [760, -64, 0.62, 1], [905, -180, 1.25], [1330, -108, 1.05], [1390, -66, 0.6, 1], [1500, -210, 1.5], [1720, -120, 1.1, 1], [2010, -150, 1.3], [2560, 210, 1.35], [2620, 150, 0.9, 1], [2820, -230, 1.2], [3500, 190, 1.2], [3920, -160, 1.3], [4240, 210, 1.5], [4520, -230, 1.2, 1]]) sea(b ? 'stackB' : 'stackA', s, lat, { sx: k * 1.05, sy: k, sz: k * 1.05, to: s > 3300 ? 5300 : 3300 });
  for (const [s, off, k, b] of [[4770, 150, 1.25], [4830, 95, 1.05, 1], [4905, 210, 1.7], [4985, 120, 1.15], [5040, 90, 0.75, 1], [5130, 180, 1.4], [5215, 105, 0.8, 1], [5300, 230, 1.5], [5350, 130, 0.7]]) sea(b ? 'stackB' : 'stackA', s, -off, { sx: k * 1.05, sy: k * (s < 5000 ? 1.35 : 0.95), sz: k * 1.05, from: 4200, to: 6400 });
  sea('arch', 5080, -300, { yaw: at(5080, 0).a.th + 1.2, sx: 1.5, sy: 1.35, sz: 1.5, from: 4200, to: 6400 }); sea('arch', 1130, -205, { yaw: at(1130, 0).a.th + 0.9, to: 3000 }); sea('arch', 4060, 330, { yaw: at(4060, 0).a.th + 0.2, sx: 1.3, sy: 1.3, sz: 1.3, from: 3300, to: 5300 });
  P.add('lighthouse', { x: land.light.x, y: land.light.y, z: land.light.z, yaw: at(LIGHT.s, 0).a.th + Math.PI, base: y(2900), s: null, col: C.white, street: 0, from: 2300, to: 4200 }); P.add('lighthouseL', { x: land.light.x, y: land.light.y, z: land.light.z, yaw: at(LIGHT.s, 0).a.th + Math.PI, base: 3, s: null, col: C.white, street: 0, to: 2300 }); P.add('lighthouseL', { x: land.light.x, y: land.light.y, z: land.light.z, yaw: at(LIGHT.s, 0).a.th + Math.PI, base: 3, s: null, col: C.white, street: 0, from: 4200 });

  // --- the village: cottages on the right, the quay on the left
  const front = (s) => hw(s) + 4.6, houses = [['cottageA', 9.5], ['cottageB', 12.5], ['cottageC', 8.2], ['shed', 8.6]], paints = [lin('#2f6f86'), lin('#8a3a2c'), lin('#3f6b46'), lin('#8a6a2a'), lin('#4a4f7a')]; let k0 = 3;
  for (let s = -392; s < 346;) {
    let k = Math.floor(r() * 3.45); if (k === k0) k = (k + 1) % 3; k0 = k; const [kind, L] = houses[k], mid = s + L / 2, lat = front(mid) + r() * 0.8, col = P.pick(paints); on(kind, mid, lat, 0.18, { col, yaw: (r() - 0.5) * 0.08, street: 1.1, sy: 0.96 + r() * 0.12 });
    light(mid, lat, 1.7, C.warm, kind === 'shed' ? 3.0 : 2.3, L * 0.6, 1.3); light(mid - 0.6, lat - 1.4, 2.4, C.amber, 1.6, 0.8, 0.5); halo(mid + (kind === 'cottageB' ? 3.95 : kind === 'cottageC' ? 0.95 : 0.35), lat - 0.45, 2.45, C.amber, 1.7, kind === 'shed' ? 0 : 0.20);
    if (r() < 0.8) on(r() < 0.5 ? 'gearA' : 'gearB', mid + L / 2 + 1.6, lat + 0.3, 0.2, { col: P.pick(paints), yaw: (r() - 0.5) * 0.5 }); s += L + 1.6 + r() * 4;
  }
  for (let s = -396; s < 380; s += 15 + r() * 6) for (const row of [0, 1]) { const lat = front(s) + 21 + row * 17 + r() * 5, q = spot(P.pick(['cottageA', 'cottageB', 'cottageC']), s + row * 7, lat, { col: P.pick(paints), yaw: (r() - 0.5) * 0.5, street: 0 }); q.y -= 0.4; halo(s + row * 7, 14, 2, C.warm, 0.1, 0); }
  for (let s = -410; s < 334; s += 12) on('quay', s, -(hw(s) + 0.35), 0.05, { yaw: Math.PI, dir: -1, col: C.one, street: 0.6 });
  for (let s = -398, i = 0; s < 340; s += 27, i++) for (const sd of i % 2 ? [-1] : [-1, 1]) { const lat = sd * (hw(s) + (sd > 0 ? 2.2 : 0.75)); on('quaylamp', s, lat, 0.2, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: C.lamp }); light(s, lat - sd * 2.05, 5.9, C.lamp, 7.5, 1.4, 0.7, 2); light(s, lat, 5.6, C.lamp, 1.6, 0.8, 0.8); halo(s, lat - sd * 2.05, 5.95, C.lamp, 2.6, 0.34); }
  for (let s = -380; s < 330; s += 19 + r() * 14) on(r() < 0.6 ? 'gearA' : 'gearB', s, -(hw(s) + 1.0), 0.3, { yaw: Math.PI / 2 + (r() - 0.5) * 0.4, col: P.pick(paints), sx: 0.8, sz: 0.8, sy: 0.9 });
  const boats = [[-330, 6.2], [-262, 7.4], [-205, 5.6], [-150, 8.2], [-96, 5.8], [-52, 6.4], [6, 7.0], [58, 5.7], [96, 9.6], [150, 6.0], [205, 7.6], [262, 5.9], [310, 9.0], [-20, 15], [120, 19], [-180, 18]]; for (const [s, b] of boats) { const q = at(s, -(hw(s) + b)); P.add('fishboat', { x: q.x, y: 0, z: q.z, yaw: q.a.th + (r() - 0.5) * 0.5 + (r() < 0.3 ? Math.PI : 0), base: 0.4, s, lat: -14, col: P.pick(paints), street: 0.5, r: 7, sx: 1 + r() * 0.2, sy: 1.05, sz: 1 + r() * 0.2 }); halo(s, -13.5, 1.4, C.white, 0.9, 0.0); }
  for (let s = -372, i = 0; s < 330; s += 27, i++) { // strings of coloured lamps over the street: the festival nobody called off
    const a = -(hw(s) + 0.75), b = hw(s) + 3.4 + (i % 3), at = P.wire([s, a, 6.0], [s + (r() - 0.5) * 9, b, 5.3 + r() * 0.8], 0.75, 0.016, C.white, 8), n = 13, C4 = [C.red, C.amber, lin('#2fe0b4'), lin('#ffd9a0'), lin('#4a9cff')]; for (let k = 1; k < n; k++) { const q = at(k / n), c = C4[(k + i) % 5]; on('glow', q.s, q.lat, q.h, { col: c, street: -1, yaw: r() * 6, sx: 1.25, sy: 1.25, sz: 1.25 }); if (k % 2) { halo(q.s, q.lat, q.h - 0.3, c, 0.8, 0.16); light(q.s, q.lat, 5.2, c, 2.3, 0.5, 0.5, 2); } }
  }
  for (let s = 352, i = 0; s < 1690; s += 21, i++) { const e = course.edge(s, -1); if (s > c0 - 10 && s < c1 + 6 && s < CUT.from - 4) continue; on('walllamp', s, -(e + 0.32), s > c0 && s < c1 ? 0.35 : 0.56, { col: C.lamp, dir: -1, street: 0.4 }); light(s, -(e + 0.2), 1.0, C.lamp, 1.9, 0.5, 0.35); halo(s, -(e + 0.32), 1.1, C.lamp, 0.95, 0.30); }
  for (let s = 2462; s < 3030; s += 28) for (const sd of [-1, 1]) { on('walllamp', s, sd * (hw(s) + 0.32), 0.56, { col: C.lamp, dir: sd, street: 0.4 }); light(s, sd * (hw(s) + 0.2), 1.0, C.lamp, 1.9, 0.5, 0.35); halo(s, sd * (hw(s) + 0.32), 1.1, C.lamp, 0.95, 0.30); }
  for (const [s, b, k] of [[90, 30, 0], [262, 44, 1], [420, 34, 0], [575, 52, 1], [742, 38, 0], [930, 60, 1], [1100, 70, 0], [1420, 44, 1], [1650, 58, 0], [2540, 40, 1], [2700, 62, 0], [2880, 44, 1]]) { const q = at(s, -(hw(s) + b)), col = k ? C.red : lin('#2fe0b4'); P.add('buoy', { x: q.x, y: 0, z: q.z, base: 0, s, lat: -40, col, street: 0, r: 5, sx: 1.25, sy: 1.25, sz: 1.25, d: r() * 6 }); }
  const [gate, turned] = o.gate || [road.start + 52, 0]; on('stormgate', gate, 0, 0, { sx: (hw(o.gate ? gate : 90) + 1.3) / 11.6, col: C.red, yaw: turned }); light(gate, 0, 6.6, C.amber, 2.2, 1, 4, 2);
  { // the mole with the little light, behind the grid on the sea side
    const m = course.axes(-74), n = 3; for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const [x, z] = m.at(sd * 2.2, -(hw(-74) + 6 + i * 12)); P.add('quay', { x, z, y: 3.0, yaw: m.th + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), base: 0, s: -74, lat: -14, col: C.one, street: 0.2, r: 90 }); }
    const [x, z] = m.at(0, -(hw(-74) + n * 12 + 4)); P.add('beacon', { x, z, sx: 1.5, sy: 1.55, sz: 1.5, y: 0.6, yaw: m.th, base: 0, s: null, col: C.red, street: 0.1, to: 900 }); for (let i = 0; i < n; i += 2) { const [a, b] = m.at(0, -(hw(-74) + 6 + i * 11)); P.add('gearA', { x: a, z: b, y: 3.05, yaw: m.th + 1.5, base: 0, s: -74, lat: -14, col: paints[i % 5], street: 0.2, r: 90 }); }
  }

  // --- the coast road: warning posts before every wave, few lamps, pines that lean away from the sea
  waves.forEach((b, i) => { for (const [d, sd] of [[-62, 1], [-30, -1], [-6, 1]]) { const s = b.s + (o.back ? -d : d); if (b.mole && sd < 0) continue; on('warnpost', s, sd * (course.edge(s, sd) + 1.25), 0.3, { col: sd ? C.red : C.red, seed: (i + 0.5) / 6, yaw: 0 }); light(s, sd * 9.8, 3.7, C.amber, 0.9, 0.5, 0.4); } });
  for (let s = 420, i = 0; s < 3560; s += s > 1690 ? 46 : 62, i++) { if ((s > 1690 && s < 2250) || (s > 2570 && s < 2910)) continue; const sd = s < 2440 ? 1 : i % 2 ? 1 : -1, lat = sd * (course.edge(s, sd) + 1.0); on('quaylamp', s, lat, 0.3, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: C.lamp }); light(s, lat - sd * 2.05, 5.9, C.lamp, 8.5, 1.4, 0.7, 2); light(s, lat, 5.6, C.lamp, 1.8, 0.8, 0.8); halo(s, lat - sd * 2.05, 6.05, C.lamp, 2.9, 0.34); }
  for (let i = 0; i < 330; i++) { const s = i < 46 ? lerp(3080, 3640, r()) : lerp(380, 5420, r()), sd = s < 2440 ? 1 : r() < 0.5 ? 1 : -1; if ((s > 2430 && s < 3040) || (s > 3600 && s < 4700)) continue; const lat = sd * (course.edge(s, sd) + (s > 4700 && sd < 0 ? 3.5 + r() * 14 : 9 + r() * r() * 60)), h = ground(s, lat); if (h < 2.5 || h < y(s) - 6) continue; const q = spot('pine', s, lat, { yaw: r() * 0.8 - 0.4 + (s > 4500 ? 2 : 0), sx: 0.9 + r() * 0.7, sy: 0.8 + r() * 0.7, sz: 0.9 + r() * 0.7, street: 0.2 }); q.y -= 0.3; }
  for (const [s, sd] of [[CUT.from - 1, -1]]) { on('cutend', s, sd * (hw(s) + CUT.gap / 2), 0, { col: C.amber, street: 1 }); light(s, sd * (hw(s) + 0.8), 0.9, C.amber, 2.6, 1, 1); } for (let s = CUT.from + 10; s < CUT.to; s += 27) { const lat = -(hw(s) + CUT.gap / 2); on('quaylamp', s, lat, 0.7, { yaw: 0, dir: 1, col: C.lamp, sy: 0.7, sx: 1.4 }); light(s, lat - 2.6, 4.3, C.lamp, 4.0, 1.4, 0.7, 2); light(s, lat, 3.6, C.lamp, 1.2, 0.6, 0.8, 0); halo(s, lat - 2.85, 4.75, C.lamp, 2.2, 0.30); }

  for (const [s, lat, kind, a] of [[3528, 17, 'cottageC', 0.2], [3556, 21, 'cottageA', -0.15], [3498, -18, 'cottageA', 0.1]]) { const q = spot(kind, s, lat, { col: P.pick(paints), yaw: (lat < 0 ? Math.PI : 0) + a, dir: Math.sign(lat), street: 0.8 }); q.y -= 0.35; light(s, lat * 0.7, 2.0, C.warm, 2.6, 7, 1.4); halo(s, lat * 0.62, 2.5, C.amber, 1.6, 0.1); }                 // the people of the lighthouse

  // --- the gallery
  for (let s = AT.gallery + 4; s < AT.galleryEnd; s += 8.15) { on('bay', s, 0, 0, { col: C.amber, sx: (hw(s) + 0.05) / 8.6, street: 1, r: 14 }); light(s, 5.4, 5.45, lin('#ff9c48'), 5.6, 1.4, 0.7, 2); light(s, 8.8, 4.0, lin('#ff9c48'), 1.7, 1.6, 2.4); halo(s, 5.4, 5.30, lin('#ff9c48'), 2.2, 0.16); }

  // --- the hanging bridge: gates of sandstone on stacks of basalt, ropes, hangers, lanterns
  const rope = lin('#c8a070', 7), H = 21.5; for (const s of PIERS) { on('ropegate', s, 0, 0, { r: 34, col: C.lamp, street: 0.8 }); const q = at(s, 0); P.add('stackP', { x: q.x, y: 0, z: q.z, yaw: q.a.th + s, base: 0, s, lat: 0, col: C.one, street: 0, sy: (y(s) - 5) / 46, sx: 1.12, sz: 1.12, r: 40 }); for (const sd of [-1, 1]) for (const d of [-3.3, 3.3]) { light(s + d, sd * 9.3, 4.3, C.lamp, 2.4, 0.6, 0.6); halo(s + d, sd * 9.3 * hw(s) / 9.3, 4.25, C.lamp, 1.8, 0.26); } }
  for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
    if (o.gap && i === 1) continue;
    const a = PIERS[i], b = PIERS[i + 1], lat = sd * 9.0, up = (s) => { const t = (s - a) / (b - a) * 2 - 1, top = lerp(y(a), y(b), (s - a) / (b - a)) + H, low = y((a + b) / 2) + 2.2; return lerp(low, top, t * t) - y(s); }, n = 26; for (let k = 0; k < n; k++) { const s0 = lerp(a, b, k / n), s1 = lerp(a, b, (k + 1) / n); P.wire([s0, lat, up(s0)], [s1, lat, up(s1)], 0, 0.21, rope, 1); P.wire([s0, lat * 0.985, up(s0) + 0.55], [s1, lat * 0.985, up(s1) + 0.55], 0, 0.12, rope, 1); }
    for (let s = a + 7; s < b - 5; s += 6.4) { P.wire([s, sd * 8.05, 0.2], [s, lat, up(s)], 0, 0.042, rope, 1); } for (let s = a + 15, k = 0; s < b - 8; s += 26, k++) if ((k + (sd > 0 ? 1 : 0)) % 2) { on('bulb', s, sd * 8.0, 2.35, { street: -1, col: C.lamp, yaw: r() * 6 }); light(s, sd * 8, 1.9, C.lamp, 2.6, 0.7, 0.6); halo(s, sd * 8.0, 1.95, C.lamp, 1.5, 0.26); }
  }
  for (let s = AT.bridge + 16; s < AT.bridgeEnd - 6; s += 14) if (!o.gap || s < o.gap[0] - 7 || s > o.gap[1] + 7) on('deck', s, 0, o.gap ? -Math.max(0, Math.abs(y(s + 7) - y(s - 7)) / 2 - 0.35) : 0, { col: C.one, street: 0.1, sx: hw(s) / 7.6 });

  // --- the island of the long turn: grass, standing stones, sheep, one house with a light in the window
  for (const [s, lat, q] of [[4860, 30, 1.3], [5010, 66, 2.0], [5150, 34, 1.4], [5290, 52, 1.6]]) spot('stones', s, lat, { yaw: s, sx: q, sy: q * 1.15, sz: q }); for (let i = 0; i < 46; i++) { const s = lerp(4740, 5400, r()), lat = hw(s) + 7 + r() * 60, q = spot(r() < 0.55 ? 'sheepB' : 'sheepA', s, lat, { yaw: r() * 6.3, sx: 1.25, sy: 1.25, sz: 1.25 }); q.y -= 0.05; }
  { const q = spot('cottageA', 5072, 30, { col: paints[0], yaw: 0.2 }); q.y -= 0.5; }

  // --- the tidal road: poles with lanterns, huts for those who come too late, boats that wait for the water; the finish inside an old ship
  for (let s = 5488, i = 0; s < outer; s += 28, i++) for (const sd of [-1, 1]) { if (s > ship - 36 && s < ship + 34) continue; on('tidepole', s, sd * (hw(s) + 1.5), -0.3, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: C.red }); light(s, sd * (hw(s) + 0.9), 5.5, C.lamp, 1.7, 0.5, 0.6); halo(s, sd * (hw(s) + 0.88), 5.32, C.lamp, 1.3, 0.22); }
  for (let s = 5600; s < outer; s += 168) for (const sd of [-1, 1]) on('refuge', s + (sd > 0 ? 84 : 0), sd * 34, 0, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: sd > 0 ? lin('#8a3a2c') : lin('#2f6f86'), street: 0, y: 0.55 });
  for (const [s, lat, a] of [[5530, -30, 0.4], [5570, 41, 2.4], [5700, -52, 1.2], [5760, 27, -0.6], [5950, -40, 0.9], [6010, 58, 2.9], [6150, -26, 2.2], [6290, 36, 0.2], [6480, -61, 1.9], [6660, 30, -1.1], [6900, -38, 0.6]]) { if (s > outer) continue; const q = on('fishboat', s, lat, 0, { yaw: a, col: P.pick(paints), street: 0 }); q.y = 0.95; q.tip = 1; }
  for (const [s, lat, a] of [[5545, 22, 0.8], [5735, -27, 2.1], [5905, 24, -0.5], [6060, -22, 1.3], [6230, 21, 2.7], [6420, -25, 0.3], [6590, 23, 1.9]]) { if (s > outer) continue; const q = on('rowboat', s, lat, 0, { yaw: a, col: P.pick(paints), street: 0.3 }); q.y = 0.6; } for (const s of [-160, 24, 128, 246]) on('rowboat', s, -(hw(s) + 1.0), 0.32, { yaw: 0.05, col: P.pick(paints), sx: 0.72, sz: 0.9 });
  on('wreck', ship, 0, -0.1, { col: C.lamp, street: 0.7, r: 40, sx: (hw(ship + 24) + 1.6) / 11.4 }); for (let s = ship - 16; s <= ship + 24; s += 7) { light(s, 0, 10, C.lamp, 3.0, 1.2, 9, 2); for (const sd of [-1, 1]) light(s, sd * 11, 5, C.lamp, 1.7, 0.6, 6); } for (const sd of [-1, 1]) { light(ship + 24, sd * 10, 5.4, C.lamp, 6, 1, 1.4); halo(ship + 23.6, sd * 10.3, 5.6, C.lamp, 3.4, 0.30); }
  return land;
}

// ------------------------------------------------------------------ what moves
export const uniforms = () => ({
  uStrike: { value: new THREE.Vector4(0, 0, 0, 0) }, uHouse: { value: new THREE.Vector4(0, 0, 0, 1) }, uBreak: { value: BREAKERS.map((b) => new THREE.Vector4(b.s, b.half, b.lat + b.wide / 2, 3)) }, uWarn: { value: new Float32Array(BREAKERS.length) }, uShow: { value: new V3(0, 1, 0) },
  uMap: { value: null }, uMapAt: { value: new THREE.Vector4() }, uFlat: { value: new THREE.Vector4() },
});
export function more(place, tools) { place.landscape = land; const t = { ...tools, ADD: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, OVER: { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } }; buildLand(place, t); place.water = buildSea(place, t); place.lamp = buildLamp(place, t, land.light); }

/** Lightning on the way: metre, where it strikes seen from the road (radians, right is +), how far away, strength. */
const STRIKES = [[120, -0.12, 1700, 0.8], [372, -0.42, 1900, 1.1], [598, -0.10, 1500, 0.8], [930, 0.16, 1900, 0.9], [1318, -0.38, 1600, 1.1], [1560, 0.10, 1800, 0.8], [1802, -0.62, 1300, 1.2], [1985, -0.5, 1500, 0.9], [2140, -0.34, 1400, 1.1], [2318, 0.16, 1700, 1.2], [2512, 0.30, 1500, 0.9], [2716, 1.35, 900, 1.15], [2800, 1.2, 1100, 0.6], [2935, -0.10, 1500, 1.1], [3180, 0.22, 1900, 0.8], [3420, -0.16, 1800, 0.9], [3640, 0.13, 2200, 0.8], [3905, -0.12, 2600, 0.6]];
const beat = (t) => (t < 0 || t > 1.1 ? 0 : Math.exp(-t * 9) + (t > 0.17 ? 0.8 * Math.exp(-(t - 0.17) * 5) : 0));

/** Returns move(t, h, s): t clock, h seconds passed, s metre of the car. */
export function alive(place) {
  const { course, kits, U, light, water: W } = place, r = rng(7), L = light.U, say = (n, o) => place.say?.(n, o), loop = (n, v, k) => place.loop?.(n, v, k), { fishboat, buoy } = kits.by, p = new V3(), a = {}, jets = W.uJet.value, jetD = W.uJetD.value; let steps = NOW.n, lastS = 0, bolt = -9, boltK = 1, next = 4, wasIn = 0, spun = 0, horn = 0, gull = 0;
  const age = new Float32Array(JETS).fill(-9), wait = new Float32Array(JETS).map((_, i) => i * 0.23), swayed = fishboat.items.map((q) => ({ y: q.y, yaw: q.yaw, x: q.x, z: q.z, d: r() * 6 }));
  for (let i = 0; i < 20; i++) place.birds.push({ x: 0, y: 0, z: 0, yaw: 0, size: 0.8 + 0.5 * ((i * 0.37) % 1), phase: (i * 0.618) % 1 });
  const strike = (t, from, bearing, far, k) => { const q = course.row(from, a), th = q.th + bearing; U.uStrike.value.set(q.x + Math.sin(th) * far, q.z - Math.cos(th) * far, 0, r() * 5); bolt = t; boltK = k; say(far < 1250 ? 'storm-thunder' : r() < 0.5 ? 'storm-rumble' : 'storm-thunder', { volume: clamp(1.1 - far / 2600, 0.3, 0.95) * k * 0.8, delay: 0.12 + far / 2600, rate: 0.9 + r() * 0.2, pan: clamp(bearing, -0.6, 0.6) }); if (far < 1250) place.kick?.(0.25 * k); };
  const jet = (i, s, lat, up, half, k, side) => { const q = course.row(s, a), x = q.x + Math.cos(q.th) * lat, z = q.z + Math.sin(q.th) * lat; jets[i].set(x, up, z, 0); jetD[i].set(Math.sin(q.th) * side, -Math.cos(q.th) * side, half, k); age[i] = 0; };

  return (t, h, s) => {
    const racing = NOW.n !== steps, now = racing ? NOW.t : t; steps = NOW.n; const calm = place.calm ? 0.25 : 1, storm_ = 1 - sstep(4100, 4900, s), Lh = place.lamp;
    // --- lightning: at fixed places of the road, by the clock behind the start screen
    if (racing) { for (const [m, b, far, k] of STRIKES) if (lastS < m && s >= m && s - m < 30) strike(t, m, b, far, k); } else if (s < 3600 && t > next) { next = t + 5.5 + r() * 7; strike(t, s, Math.PI + 0.12 + r() * 0.5 * (r() < 0.7 ? 1 : -1), 1900 + r() * 900, 0.55 + r() * 0.4); } lastS = s;
    const b = beat(t - bolt) * boltK * calm; U.uStrike.value.z = b; L.uAmb.value.x += b * 0.13; L.uAmb.value.y += b * 0.17; L.uAmb.value.z += b * 0.28;
    // --- the lighthouse
    spun = (t * 0.34) % (Math.PI * 2); const beam = 1 - 0.9 * sstep(4200, 5000, s); U.uHouse.value.set(land.light.x, land.light.z, spun, beam); course.place(s, 0, 1, p); const hit = Lh.pose(spun, beam, p); L.uAmb.value.x += hit * 0.34; L.uAmb.value.y += hit * 0.28; L.uAmb.value.z += hit * 0.18;
    // --- rainbow, storm, tide
    U.uShow.value.set(sstep(3700, 4120, s) * (1 - sstep(4980, 5300, s)), storm_, sstep(4560, 4800, s));
    // --- waves over the road
    for (let i = 0; i < BREAKERS.length; i++) {
      const d = since(i, now), q = BREAKERS[i], near = Math.abs(q.s - s) < 420; U.uBreak.value[i].w = near ? d : 9; U.uWarn.value[i] = d > -2.2 && d < 1.3 ? 1 : 0; W.uLip.value[i].w = near ? d : -9; if (near) { const l = W.uLip.value[i], e = W.uLipD.value[i]; jets[i].set(l.x, l.y - 1.2, l.z, d); jetD[i].set(e.x, e.y, e.z, 1.15); } else jets[i].w = -9;
      if (near && d >= 0 && d - h < 0 && h > 0) say('storm-breaker', { volume: clamp(1 - Math.abs(q.s - s) / 260, 0.1, 0.95), rate: 0.92 + r() * 0.16, pan: -0.4 });
    }
    W.near(s);
    // --- spray at the shore: every fountain picks a new place ahead when the old one has fallen
    const x = s - AT.wave, tube = x > -30 && x < AT.waveEnd - AT.wave + 10; for (let i = BREAKERS.length; i < JETS; i++) {
      if (age[i] >= 0) { age[i] += h; jets[i].w = age[i]; if (age[i] > 2.7) { age[i] = -9; jets[i].w = -9; wait[i] = tube ? 0.02 : r() * 1.1 * (1.2 - storm_ * 0.4); } continue; } wait[i] -= h; if (wait[i] > 0 || storm_ < 0.05) continue;
      if (tube) jet(i, s + 6 + r() * 74, -(9.7 + r() * 1.2), course.y(s) - 0.4, 9, 0.34 + r() * 0.24, 1); else if (s < 2440) { const m = s + 14 + r() * r() * 190; if (m > 2440) continue; const e = course.edge(m, -1), hh = course.y(m); jet(i, m, -(e + (hh > 9 ? 9 : 4) + r() * 7), Math.max(0, hh - 9), 6 + r() * 9, (hh > 9 ? 1.05 : 0.55) + r() * 0.5, 1); }
      else if (s < 3060) { const m = s + 14 + r() * 150, sd = r() < 0.5 ? -1 : 1; jet(i, Math.min(m, 3040), sd * (14 + r() * 5), 0, 6 + r() * 6, 0.45 + r() * 0.45, -sd); } else if (s > 3600 && s < 4640) { if (gust(now, s) > 0.12) { const m = s + 10 + r() * 60; jet(i, m, 10 + r() * 3, course.y(m) - 2.2, 12, 0.42 + r() * 0.2, -1); wait[i] = 0; } else wait[i] = 0.15; } else wait[i] = 0.5;
    }
    // --- the great wave
    const B = W.uBig.value, on = s > 2185 && s < AT.waveEnd + 70; W.big.visible = on; if (on) { const n = light.R.uScreen.value; B.set(x, sstep(-820, -170, x), sstep(-250, -45, x), sstep(0.6, 1.4, n.x / n.y)); course.place(s, 0, 0.6, W.uTail.value); } if (racing) { if (wasIn < 1 && x > -330 && x < 0) { wasIn = 1; say('storm-swell', { volume: 0.9 }); } if (x < -400) wasIn = 0; if (wasIn === 1 && x > 0) { wasIn = 2; for (let i = BREAKERS.length; i < BREAKERS.length + 3; i++) jet(i, AT.wave + 6 + i * 2, (i - 7) * 6, course.y(s) - 0.5, 8, 0.7, i % 2 ? 1 : -1); say('storm-breaker', { volume: 0.7, rate: 0.85 }); place.kick?.(0.9); } if (wasIn === 2 && x > AT.waveEnd - AT.wave) { wasIn = 3; say('storm-breaker', { volume: 0.9, rate: 0.75 }); place.kick?.(1.1); } }
    // --- what belongs to one stretch: planks and ropes on the bridge, the roar inside the wave, gulls in the morning; and one hint
    { const go = racing ? 1 : 0, deck = go * sstep(AT.bridge, AT.bridge + 14, s) * (1 - sstep(AT.bridgeEnd - 14, AT.bridgeEnd, s)), v = NOW.race?.me.v || 0, g = gust(now, s); loop('storm-planks', deck * clamp(v / 80, 0, 1) * 0.5, 0.6 + v * 0.006); loop('storm-wind', deck * (0.16 + 0.5 * g), 0.9 + 0.2 * g); loop('storm-tube', go * sstep(-60, 20, x) * (1 - sstep(AT.waveEnd - AT.wave - 10, AT.waveEnd - AT.wave + 30, x)) * 0.8); }
    if (racing && s < AT.finish) { if (s > 318 && s < 380) place.hint?.('wave'); else if (s > 470 && s < 520) place.hintDone?.('wave'); if (s < 60) horn = gull = 0; if (!horn && s > 2290) { horn = 1; say('storm-horn', { volume: 0.55 }); } if (!gull && s > 4760) { gull = 1; say('storm-gulls', { volume: 0.5 }); } }
    // --- boats on the water rock, birds come with the light
    if (s < 3000) for (let i = 0; i < buoy.n; i++) { const q = buoy.items[i]; q.y = Math.sin(t * 0.95 + q.d) * 1.5 + Math.sin(t * 1.7 + q.d * 3) * 0.5 + 0.7; q.yaw = Math.sin(t * 0.6 + q.d) * 0.5; kits.write(buoy, i); }
    if (s < 760) for (let i = 0; i < swayed.length; i++) { const q = fishboat.items[i], w = swayed[i]; if (q.tip) continue; q.y = w.y + Math.sin(t * 1.25 + w.d) * 0.34 + Math.sin(t * 0.7 + w.d * 2) * 0.18; q.yaw = w.yaw + Math.sin(t * 0.5 + w.d) * 0.07; kits.write(fishboat, i); }
    place.flock.visible = s > 4300; if (place.flock.visible) for (let i = 0; i < place.birds.length; i++) { const q = place.birds[i], m = s + 40 + (i % 4) * 26 + Math.sin(t * 0.17 + i * 1.7) * 30, lat = (i % 2 ? 1 : -1) * (15 + (i * 7) % 34) + Math.sin(t * 0.43 + i * 2.1) * 8; course.place(m, 0, 0, p); const th = course.th(m); q.x = p.x + Math.cos(th) * lat; q.z = p.z + Math.sin(th) * lat; q.y = p.y + 5 + (i * 5) % 17 + Math.sin(t * 0.8 + i) * 1.8; q.yaw = th + Math.cos(t * 0.43 + i * 2.1) * 0.35; }
  };
}
