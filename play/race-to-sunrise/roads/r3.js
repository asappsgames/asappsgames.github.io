// r3, Cloud pass: from a dark valley up through pines, lanterns, water and snow into the light above the clouds.
// The shape of the road is in r3/shape.js; the mountain around it is carved from that shape by dev/race-to-sunrise/r3/land.py. This file: light, walls, what stands beside the road, what moves.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin, keyed } from '../util.js';
import { SHAPE, RULES, AT, CUT, HEAD } from './r3/shape.js';
import { readLand } from './r3/files.js';
import { Herd, Round } from './r3/herd.js';
import { Wonders } from './r3/wonders.js';
import { once } from '../files.js';
import { windowTo } from '../meshes.js';
import { WALL, SURFACE, SIDE } from './r3/ground.js';
import * as LOOK from './r3/look.js';

const FILES = new URL('../assets/r3/', import.meta.url); let land = null;
/** Before the road is built, and when it stands: unpacked the mountain is 9 MB, and this module stays for ever. */
export const before = async () => { land ||= await readLand(new URL('land.bin', FILES)); }, after = () => { land = null; };
export const pictures = { sea: 'r3/sea.webp', peaks: 'r3/peaks.webp' };

const night = { uSkyTop: lin('#050d2a', 0.55), uSkyMid: lin('#0c2348', 0.72), uSkyHor: lin('#2b5272', 0.80), uSkySun: lin('#2b5272', 0.80), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.20, 0.30, 0.50), uCloudAmb: lin('#1c3050', 0.22), uHazeA: lin('#2f6a80', 0.54), uHazeB: lin('#2e5078', 0.54), uAmb: lin('#3a5fa4', 0.98), density: 0.0030, height: 36, far: 0.25 };
const village = { ...night, uHazeA: lin('#8a5a36', 0.42), uHazeB: lin('#56466a', 0.42), uAmb: lin('#4a4c80', 0.66), density: 0.0034 };
const gorge = { ...night, uHazeA: lin('#4a7c98', 0.52), uHazeB: lin('#3a5c86', 0.50), uAmb: lin('#365a98', 0.70), density: 0.0042, height: 48 };
const snow = { uSkyTop: lin('#1b2f66', 0.9), uSkyMid: lin('#3c5a98', 0.95), uSkyHor: lin('#6f88bc', 0.95), uSkySun: lin('#8a8cc0', 1.0), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.3, 0.36, 0.5), uCloudAmb: lin('#5a74ac', 0.6), uHazeA: lin('#5d7ab4', 0.80), uHazeB: lin('#6a78b4', 0.80), uAmb: lin('#5877c4', 1.35), density: 0.0062, height: 150, far: 0.3 };
const gallery = { ...snow, uAmb: lin('#3b5290', 0.70), uHazeA: lin('#8aa4d8', 0.62), uHazeB: lin('#8f9cd6', 0.62), density: 0.0030, height: 240, far: 0.1 };
const white = { ...snow, uHazeA: lin('#b4c4ea', 1.55), uHazeB: lin('#c4c0e8', 1.55), uAmb: lin('#8296d0', 1.5), density: 0.026, height: 300, far: 0 };
const dawn = { uSkyTop: lin('#2a4c9c', 0.95), uSkyMid: lin('#8478bc', 1.05), uSkyHor: lin('#dc9a9c', 1.05), uSkySun: lin('#ff9c58', 1.55), uSunCol: new V3(3.2, 1.35, 0.55), uCloudLit: new V3(2.8, 1.2, 0.7), uCloudAmb: lin('#7a70b4', 0.6), uHazeA: lin('#b488b0', 0.9), uHazeB: lin('#8f7cb8', 0.85), uAmb: lin('#7a7cc0', 0.95), density: 0.00030, height: 260, far: 1 };
const sun = { uSkyTop: lin('#3b66b8', 1.0), uSkyMid: lin('#988cc8', 1.1), uSkyHor: lin('#f0ab98', 1.15), uSkySun: lin('#ffb058', 2.0), uSunCol: new V3(5.6, 2.7, 1.0), uCloudLit: new V3(3.7, 1.7, 0.85), uCloudAmb: lin('#8a7cbc', 0.65), uHazeA: lin('#dc9a90', 1.0), uHazeB: lin('#b8889c', 0.95), uAmb: lin('#948cc2', 1.0), density: 0.00028, height: 300, far: 1 };

export const road = {
  ...SHAPE, ...RULES, seed: 31005, props: 'r3/pass.bin', skies: ['r3/night.webp', 'r3/dawn.webp'], loop: { at: AT.loop, length: 168 },
  asphalt: [[-356, AT.lip], [AT.land, AT.end - 10]],
  sides: [
    { from: -356, to: -8, step: 4, profile: WALL.stone }, { from: -8, to: 172, step: 4, profile: WALL.court, side: -1 }, { from: -8, to: 172, step: 4, profile: WALL.stone, side: 1 }, { from: 172, to: AT.village + 12, step: 4, profile: WALL.stone },
    { from: AT.village + 12, to: AT.villageEnd - 12, step: 4, profile: WALL.court }, { from: AT.villageEnd - 12, to: CUT.from - CUT.open, step: 4, profile: WALL.stone }, { from: CUT.from - CUT.open, to: CUT.to + CUT.open, step: 4, profile: WALL.stone, side: 1 },
    { from: CUT.from, to: CUT.to, step: 2, profile: WALL.basin, side: -1, inner: true }, { from: CUT.to + CUT.open, to: AT.snow + 60, step: 4, profile: WALL.stone }, { from: AT.snow + 60, to: AT.gallery - 6, step: 3, profile: WALL.plough },
    { from: AT.gallery - 6, to: AT.galleryEnd + 6, step: 4, profile: WALL.hill, side: -1 }, { from: AT.galleryEnd + 6, to: AT.lip, step: 3, profile: WALL.plough }, { from: AT.land, to: AT.viaduct - 6, step: 4, profile: WALL.stone }, { from: AT.viaduct - 6, to: AT.end - 10, step: 6, profile: WALL.parapet },
  ],
  bed: 'pass-bed', music: 'music-r3', splash: 'splash', dust: [0.24, 0.50, 0.53, 0.8], boards: [], show: { s: 60, lat: 0.5 }, windows: [-1e4, -1e4],
  light: {
    looks: [night, village, gorge, snow, gallery, white, dawn, sun], keys: [[1780, 0], [1900, 1], [2300, 1], [2420, 2], [2780, 2], [3060, 3], [3650, 3], [3706, 4], [3918, 4], [3962, 5], [4008, 5], [4046, 6], [4900, 6.6], [5400, 7]],
    night: [3990, 4030], dawn: [4000, 4900], moon: { heading: HEAD + Math.PI - 0.42, up: 0.33 }, sun: { side: 0.10, height: [[3900, -0.03], [4200, -0.008], [4900, 0.018], [5400, 0.055]], rise: 0.03 },
    rain: [[0, 0]], wet: [[0, 0.62], [2380, 0.62], [2520, 1], [2760, 1], [2860, 0.5], [2960, 0], [4120, 0], [4230, 0.55], [4880, 0.62], [5000, 0.85]], exposure: [[0, 1.5], [1800, 1.5], [1950, 1.4], [2400, 1.5], [3000, 1.22], [3690, 1.2], [3730, 1.45], [3920, 1.4], [3970, 1.05], [4030, 1.12], [4600, 1.0], [5500, 0.92]],
  },
};


const warm = lin('#ff9a44'), paperRed = lin('#ff6a3a'), PALE = lin('#fff2dc'), WHITE = new V3(1, 1, 1), ropeCol = lin('#c8a878', 0.5), CLOTHS = [lin('#1d3f8c'), lin('#a81e1c'), lin('#d08a1e'), lin('#1e7a70'), lin('#5a2a86')];
const DUST = [[[0, 0.07], [1850, 0.07], [1950, 0.24], [2300, 0.24], [2450, 0.07], [2900, 0.08], [3050, 0.50], [4000, 0.50], [4300, 0.50]], [[0, 0.48], [2900, 0.48], [3050, 0.60], [4000, 0.60], [4300, 0.50]], [[0, 0.46], [3000, 0.46], [3100, 0.42], [4300, 0.50]], [[0, 0.75], [2900, 0.75], [3050, 1.25], [3990, 1.25], [4250, 0.22]]];
let ropeway = [], stock = null;                                                // what stands beside the road, by kind: filled by build, turned into draw calls by more

/** Everything that stands beside the road. */
export function build(P) {
  const { course } = P, r = P.r, on = (k, s, lat, h, o) => P.on(k, s, lat, h, o), hw = (s) => course.hw(s), edge = (s, sd) => course.edge(s, sd), yawOf = (sd) => (sd > 0 ? 0 : Math.PI), glow = (s, lat, h, size, k, col = warm) => on('glow', s, lat, h, { sx: size, col: col.clone().multiplyScalar(k), street: 0 }), light = (...a) => P.light(...a);
  const lamp = (kind, s, lat, h, big = 1, k = 0.34) => { on(kind, s, lat, h, { sx: big, sy: big, sz: big, col: r() < 0.7 ? PALE : lin('#ffc890'), street: -1, yaw: r() * 6 }); glow(s, lat, h - 0.5 * big, 1.7 * big, k); };

  // --- a chain of lamps on the wall, the whole way up: you see where the road goes long before you are there
  for (let s = -330, i = 0; s < AT.gallery - 20; s += 24, i++) {
    if ((s > AT.village + 4 && s < AT.villageEnd - 4) || (s > CUT.from - 40 && s < CUT.to + 40) || (s > -8 && s < 170 && i % 2 === 0)) continue; const sd = i % 2 ? 1 : -1, lat = sd * (edge(s, sd) + 0.32), up = s > AT.snow + 60 ? 0.55 : 0.55;
    on('post', s, lat, up, { yaw: yawOf(sd), dir: sd, col: WHITE }); const l2 = lat - sd * 0.36; light(s, l2, 2.6, warm, 5.6, 0.7, 0.7); glow(s, l2, up + 2.15, 2.6, 0.42);
  }

  // --- the inn at the start line, its court on the left, the start gate
  for (const [kind, s, back] of [['tea', 84, 5.2], ['inn', 114, 6.4], ['store', 138, 7.6], ['farm', 56, 6.2], ['inn', 26, 6.6], ['store', 2, 7]]) { const l = -(edge(s, -1) + back); on(kind, s, l, 0.14, { yaw: Math.PI, dir: -1, col: CLOTHS[Math.floor(r() * 5)] }); light(s, l, 2.0, warm, 3.4, 10, 3.0); light(s, l + 1.5, 3.2, warm, 2.4, 9, 0.6); glow(s, l + 1, 2.0, 8, 0.05); }
  for (const s of [14, 42, 70, 98, 127, 152]) { const l = -(edge(s, -1) + 1.3); on('stonelamp', s, l, 0.14, { col: WHITE, yaw: 0.5 }); light(s, l, 1.5, warm, 2.4, 0.5, 0.5); glow(s, l, 1.65, 1.8, 0.35); }
  for (const [s, big] of [[12, 1.2], [99, 0.95], [160, 1.25]]) on('old', s, -(edge(s, -1) + 4.4), 0.1, { col: WHITE, yaw: s, sx: big, sy: big, sz: big }); on('barrels', 72, -(edge(72, -1) + 4.2), 0.15, { col: WHITE, yaw: 2 }); on('cart', 100, -(edge(100, -1) + 3.0), 0.15, { col: WHITE, yaw: 0.5 });
  on('startgate', road.start + 52, 0, 0, { sx: (hw(90) + 1.3) / 11.4, col: PALE, r: 16 }); light(90, 0, 5.0, warm, 7, 2, 14, 2); for (const x of [-7.5, 0, 7.5]) glow(89.7, x, 5.1, 3.4, x ? 0.22 : 0.12);
  for (let k = 0; k < 6; k++) { const s = 8 + k * 24; if (k !== 3) string([s, edge(s, 1) + 0.5, 5.6], [s + 5, -(edge(s, -1) + 4.6), 5.2], 8); }

  // --- a string of paper lanterns from side to side
  function string(a, b, n, sag = 1.0) { const at = P.wire(a, b, sag, 0.016, ropeCol, 8); for (let k = 1; k < n; k++) { const q = at(k / n); lamp(k % 3 === 1 ? 'long' : 'round', q.s, q.lat, q.h, 0.72 + r() * 0.38, 0.22); } light((a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2 - sag, warm, 5.4, 1.4, 10, 2); }
  for (const s of [8, 32, 56, 104, 128]) on('pole', s, edge(s, 1) + 0.5, -4.6, { col: WHITE });

  // --- the village: houses shoulder to shoulder on both sides, lanterns over the road
  const KIND = { farm: 11.4, inn: 17.6, tea: 11.6, store: 8.4 };
  for (const sd of [-1, 1]) {
    let s = AT.village + 22, last = ''; while (s < AT.villageEnd - 24) {
      let k; do k = P.pick(sd < 0 ? ['farm', 'farm', 'inn', 'tea', 'store'] : ['inn', 'tea', 'store', 'tea', 'inn']); while (k === last); last = k; const len = KIND[k], mid = s + len / 2, back = 2.3 + r() * 1.1, lat = sd * (edge(mid, sd) + back); if (Math.abs(mid - 2092) < 9) { s += 6; continue; }
      on(k, mid, lat, 0.14, { yaw: yawOf(sd), dir: sd, col: CLOTHS[Math.floor(r() * 5)] }); light(mid, lat, 1.9, warm, 3.6, len * 0.8, 2.6); light(mid, lat - sd * 0.8, 3.1, warm, 2.6, len * 0.8, 0.5); glow(mid, lat - sd * 0.4, 2.0, 7.5, 0.05);
      const side = P.pick(['stonelamp', 'barrels', 'cart', 'stonelamp', '']); if (side && len > 9) { const q = s + 1 + r() * 2, l = sd * (edge(q, sd) + 1.25); on(side, q, l, 0.14, { yaw: side === 'cart' ? r() * 0.6 : r() * 6, col: WHITE }); if (side === 'stonelamp') { light(q, l, 1.5, warm, 2.2, 0.5, 0.5); glow(q, l, 1.65, 1.8, 0.35); } }
      s += len + 0.8 + r() * 1.6;
    }
  }
  for (let s = AT.village + 26, i = 0; s < AT.villageEnd - 14; s += 14.5, i++) if (Math.abs(s - 2092) > 10) string([s, -(hw(s) + 2.4), 6.0 + r() * 1.0], [s + (r() - 0.5) * 7, hw(s) + 2.4, 6.0 + r() * 1.0], 7, 1.1);
  on('bridge', 2092, 0, 0, { sx: (hw(2092) + 2.0) / 10.2, col: PALE, r: 16 }); light(2092, 0, 5.2, warm, 7, 1.6, 12, 2); for (const x of [-6, 0, 6]) glow(2092, x, 5.4, 2.6, 0.25);
  for (const s of [AT.village + 4, AT.villageEnd - 4]) for (const sd of [-1, 1]) { on('stonelamp', s, sd * (edge(s, sd) + 1.1), 0.1, { sx: 1.35, sy: 1.35, sz: 1.35, col: WHITE, yaw: 0.5 }); light(s, sd * (edge(s, sd) + 1.1), 2.0, warm, 3.4, 0.6, 0.6); glow(s, sd * (edge(s, sd) + 1.1), 2.2, 2.6, 0.4); }
  { const s = AT.villageEnd + 2, l = edge(s, 1) + 6.5; on('wheel', s, l, 0.4, { col: WHITE, yaw: 0, street: 3, r: 4 }); on('store', s + 6, l + 3.2, 0, { yaw: 0, col: WHITE }); light(s, l - 3, 2, warm, 3, 1, 1); on('stonelamp', s - 4, l - 4.2, 0, { col: WHITE }); glow(s - 4, l - 4.2, 1.6, 1.8, 0.35); }      // the mill at the end of the village
  for (const h of land.things.houses) { // windows towards the valley, the building in the middle of the place that was dug for it
    const k = h.s % 5 < 2.4 ? 'farm' : h.s % 5 < 3.6 ? 'inn' : 'store', fx = Math.sin(h.a), fz = -Math.cos(h.a), o = { x: h.x + fx * 6, y: h.y, z: h.z + fz * 6, yaw: h.a + Math.PI / 2, s: h.s, lat: 60, base: h.y, street: 0, col: CLOTHS[Math.floor(r() * 5)] }; P.add(k, o); P.add('glow', { ...o, x: o.x + fx * 1.5, z: o.z + fz * 1.5, y: h.y + 2.6, sx: 9, col: warm.clone().multiplyScalar(0.10) }); }

  // --- every hairpin has a face of its own on its inner side: a tea house, an old pine hung with lamps, a hut; and a garland along the outer wall that shows the bend from the road below
  const corner = (s, sd, d) => [s, sd * (edge(s, sd) + d)], tag = (kind, s, sd, d, o = {}) => { const [m, l] = corner(s, sd, d); on(kind, m, l, -0.1, { yaw: yawOf(sd), dir: sd, col: WHITE, ...o }); }, stone = (s, sd, d) => { tag('stonelamp', s, sd, d); const [m, l] = corner(s, sd, d); light(m, l, 1.6, warm, 3.2, 0.6, 0.6); glow(m, l, 1.6, 2.0, 0.38); };
  tag('tea', 871, 1, 5.5, { col: CLOTHS[1] }); light(871, edge(871, 1) + 4, 2.0, warm, 5, 9, 2.4); glow(871, edge(871, 1) + 5, 2.2, 9, 0.07); for (const s of [853, 889]) stone(s, 1, 2.4); tag('barrels', 862, 1, 3.6); tag('old', 893, 1, 6.5, { yaw: 2, sx: 1.3, sy: 1.3, sz: 1.3 });
  tag('old', 1151, -1, 8, { yaw: 2.6, sx: 2.3, sy: 2.2, sz: 2.3 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 2.2 + (i % 3) * 1.5; lamp(i % 2 ? 'long' : 'round', 1151 + Math.cos(a) * q, -(edge(1151, -1) + 8 + Math.sin(a) * q), 7.4 - (i % 4) * 1.0, 1.0, 0.34); } light(1151, -(edge(1151, -1) + 7), 5, warm, 8, 5, 4); for (const s of [1137, 1145, 1157, 1165]) stone(s, -1, 2.2);
  tag('farm', 1441, 1, 7.5, { col: CLOTHS[0] }); light(1441, edge(1441, 1) + 6, 2.4, warm, 5, 9, 4); glow(1441, edge(1441, 1) + 7, 2.6, 10, 0.07); tag('cart', 1424, 1, 3.4, { yaw: 0.6 }); tag('barrels', 1456, 1, 3.8, { yaw: 2.4 }); for (const s of [1428, 1454]) stone(s, 1, 2.2);
  for (const [a, b, sd] of [[822, 922, -1], [1104, 1200, 1], [1386, 1496, -1]]) for (let s = a; s < b; s += 12.5) { on('pole', s, sd * (edge(s, sd) + 1.7), -7.0, { col: WHITE }); garland(s, s + 12.5, sd, 1.7); }
  function garland(a, b, sd, d) { const at = P.wire([a, sd * (edge(a, sd) + d), 3.7], [b, sd * (edge(b, sd) + d), 3.7], 0.55, 0.014, ropeCol, 5); for (let k = 0; k < 4; k++) { const q = at((k + 0.5) / 4); lamp(k % 2 ? 'long' : 'round', q.s, q.lat, q.h, 0.62, 0.20); } light((a + b) / 2, sd * (edge(a, sd) + d), 2.9, warm, 3.4, 11, 0.6); }

  // --- the cable car over the hairpins: masts, two ropes, seven cabins with light in them
  const M = land.things.masts, top = 24.3; for (const m of M) P.add('mast', { x: m.x, y: m.y, z: m.z, yaw: m.a, s: 700, lat: 60, base: m.y, col: WHITE, street: 0, sy: 1 });
  ropeway = M.slice(1).map((b, i) => { const a = M[i], L = Math.hypot(b.x - a.x, b.z - a.z); return { a, b, L, at: (t, side) => { const c = Math.cos(a.a), n = Math.sin(a.a); return [a.x + (b.x - a.x) * t + c * 3.3 * side, a.y + top + (b.y - a.y) * t - 0.045 * L * 4 * t * (1 - t), a.z + (b.z - a.z) * t + n * 3.3 * side]; } }; });
  for (const w of ropeway) for (const sd of [-1, 1]) { const n = 10; for (let i = 0; i < n; i++) P.wires.push({ s: 690, a: w.at(i / n, sd), b: w.at((i + 1) / n, sd), r: 0.035, base: w.a.y, col: ropeCol }); }
  for (let i = 0; i < 13; i++) { P.add('cabin', { x: 0, y: 0, z: 0, s: 700, lat: 60, base: 0, col: WHITE, street: 0, k: i / 13, r: 11, sx: 1.4, sy: 1.4, sz: 1.4 }); P.add('glow', { x: 0, y: 0, z: 0, s: 700, lat: 60, base: 0, street: 0, sx: 7, col: warm.clone().multiplyScalar(0.42), cabin: i, seed: 0 }); }

  // --- arrow boards outside the bends
  for (const [a, b, k] of road.bends) if (Math.abs(k) > 0.006 && a > 0) { const sd = k > 0 ? -1 : 1; for (let s = a - 4; s < b + 2; s += Math.abs(k) > 0.015 ? 7 : 10) { if ((sd < 0 && s > CUT.from - CUT.open && s < CUT.to + CUT.open) || (s > AT.village && s < AT.villageEnd)) continue; on('board', s, sd * (edge(s, sd) + 0.75), s > AT.snow + 60 ? 0.35 : 0, { yaw: yawOf(sd), dir: sd, col: WHITE }); light(s, sd * (edge(s, sd) + 0.6), 1.5, lin('#ffb040'), 1.5, 2.2, 0.5); } }
  for (let s = AT.snow + 72; s < AT.gallery - 10; s += 12) for (const sd of [-1, 1]) on('snowpole', s, sd * (edge(s, sd) + 0.9), 0.7, { col: WHITE, yaw: r() * 6 });

  // --- what grows and lies on the mountain
  const G = land.things, near = { x: 0 }; for (const t of G.trees) { const h = Math.abs(Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453) % 1; P.add(h < 0.62 ? 'pine' : 'fir', { x: t.x, y: t.y - 0.25, z: t.z, yaw: h * 40, sx: t.a * (0.9 + 0.25 * ((h * 7) % 1)), sy: t.a * (0.86 + 0.34 * ((h * 13) % 1)), sz: t.a * (0.9 + 0.25 * ((h * 7) % 1)), seed: (h * 29) % 1, s: t.s, lat: t.b < 22 ? 14 : 60, col: WHITE, base: course.y(t.s), street: 1 }); }
  for (const t of G.rocks) { if (t.s > AT.lip - 60 && (t.s < AT.touch + 25 || t.b > 7)) continue; const h = Math.abs(Math.sin(t.x * 3.17 + t.z * 7.1) * 4375.5) % 1; const big = t.s > 4000 ? t.a * 0.62 : t.a; P.add(h < 0.5 ? 'rockA' : 'rockB', { x: t.x, y: t.y - 0.3 * big, z: t.z, yaw: h * 60, sx: big, sy: big * 0.8, sz: big, seed: h, s: t.s, lat: t.b < 20 ? 14 : 60, col: WHITE, base: course.y(t.s) }); }
  for (const t of G.ferns) { const low = t.s > 4000 ? 0.55 : 1, h = Math.abs(Math.sin(t.x * 5.1 + t.z * 2.3) * 4375.5) % 1; P.add('fern', { x: t.x, y: t.y - 0.05, z: t.z, yaw: h * 60, sx: t.a * low, sy: t.a * low, sz: t.a * low, seed: h, s: t.s, lat: 11, col: WHITE, base: course.y(t.s) }); }
  // --- the way behind the water: pillars, lamps, the blunt end of the wall
  for (let s = CUT.from + 9, i = 0; s < CUT.to - 3; s += 13.2, i++) on('pier', s, -(hw(s) + CUT.gap * 0.5 + 0.25), 0, { col: WHITE, yaw: r() * 6, sx: 0.85 + r() * 0.25, sz: 1.0 + r() * 0.5, sy: 0.98 });
  for (let s = CUT.from + 4, i = 0; s < CUT.to; s += 9, i++) { const l = -(hw(s) + CUT.gap + CUT.width - 0.45); lamp(i % 2 ? 'long' : 'round', s, l, 4.4, 0.95, 0.42); light(s, l, 4.0, warm, 6.0, 1.4, 2.6, 0); }
  for (const [h, a, b] of [[6.4, 0.2, 7.6], [8.7, 1.4, 6.6]]) { const l = hw(CUT.from) + CUT.gap, at = P.wire([CUT.from - 1.7, -(l + a), h + 0.3], [CUT.from - 1.7, -(l + b), h + 0.3], 0.7, 0.016, ropeCol, 6); for (let k = 0; k < 5; k++) { const q = at((k + 0.5) / 5); lamp(k % 2 ? 'long' : 'round', q.s, q.lat, q.h, 1.05, 0.5); } }      // two garlands over the mouth of the passage: this way is open
  light(CUT.from - 3, -(hw(CUT.from) + CUT.gap + 4), 4.5, warm, 9, 3, 4); on('nose', CUT.from - 1.2, -(hw(CUT.from) + CUT.gap / 2), 0, { col: PALE }); light(CUT.from - 3, -(hw(CUT.from) + CUT.gap / 2), 2.0, warm, 4, 1, 1); for (const x of [-1.15, 1.15]) glow(CUT.from - 3.2, -(hw(CUT.from) + CUT.gap / 2) + x, 2.5, 1.7, 0.4);
  // --- the gallery: a bay every 8 m on the valley side, a lamp in each
  for (let s = AT.gallery + 4; s < AT.galleryEnd; s += 8) { on('bay', s, edge(s, 1), 0, { col: WHITE, dir: 1, r: 13 }); for (const q of [-2, 2]) light(s + q, edge(s, 1) - 0.1, 5.2, lin('#ffb060'), 3.6, 0.9, 0.3); glow(s, edge(s, 1) - 0.4, 5.1, 2.6, 0.18); light(s, edge(s, 1) + 2.5, 3.0, lin('#9dbcff'), 3.0, 6, 5, 1); }
  for (const s of [AT.galleryEnd + 14, AT.galleryEnd + 28, AT.galleryEnd + 42]) for (const sd of [-1, 1]) { on('post', s, sd * (edge(s, sd) + 0.6), 0.6, { yaw: yawOf(sd), dir: sd, col: WHITE }); light(s, sd * (edge(s, sd) + 0.3), 2.6, warm, 5, 0.7, 0.7); glow(s, sd * (edge(s, sd) + 0.24), 2.75, 2.6, 0.42); }
  for (const [s, k] of [[AT.gallery - 7, 1], [AT.galleryEnd + 5, 1], [AT.lip - 2, 0.9]]) for (const sd of [-1, 1]) if (sd > 0 || s > AT.gallery) on(sd > 0 ? 'rockA' : 'rockB', s, sd * (edge(s, sd) + 1.7), -0.5, { col: WHITE, yaw: r() * 6, sx: 2.0 * k, sy: 1.5 * k, sz: 1.9 * k });      // heaps of snow where the plough turned
  // --- the crest above the clouds, and the bridge into the sun
  for (let s = AT.land + 30, i = 0; s < AT.viaduct - 10; s += 24, i++) { const sd = i % 2 ? 1 : -1, l = sd * (edge(s, sd) + 0.32); on('post', s, l, 0.55, { yaw: yawOf(sd), dir: sd, col: WHITE }); light(s, l, 2.6, warm, 2.6, 0.7, 0.7); glow(s, l - sd * 0.36, 2.7, 2.4, 0.42); }
  for (const [s, sd, big, yaw] of [[4262, 1, 1.5, 0.3], [4345, -1, 1.3, 3.4], [4452, 1, 1.7, 0.2], [4520, 1, 1.2, 0.8], [4610, -1, 1.2, 2.9], [4702, 1, 1.6, 0.1], [4796, -1, 1.4, 3.3], [4300, -1, 1.7, 3.0], [4395, 1, 1.0, 0.6], [4486, -1, 1.1, 2.4], [4655, -1, 1.5, 3.5], [4745, 1, 1.1, 0.4], [4830, 1, 1.3, 0.2]]) on('old', s, sd * (edge(s, sd) + 4.5), -0.6, { col: WHITE, yaw: course.th(s) * 0 + yaw, sx: big, sy: big, sz: big });
  for (let s = AT.land + 42; s < AT.viaduct - 20; s += 36) for (const sd of [-1, 1]) if (r() < 0.7) { const q = s + r() * 14, l = sd * (edge(q, sd) + 1.6 + r() * 1.5); on('stonelamp', q, l, -0.15, { col: WHITE, yaw: r() * 3 }); glow(q, l, 1.4, 2.0, 0.4); }
  for (let s = AT.viaduct + 6 + 12; s < AT.end - 10; s += 24) { on('arch', s, 0, 0, { col: WHITE, r: 62 }); for (const sd of [-1, 1]) { const l = sd * (edge(s, sd) + 0.3); on('post', s, l, 0.86, { yaw: yawOf(sd), dir: sd, col: WHITE }); light(s, l, 2.9, warm, 2.2, 0.7, 0.7); glow(s, l - sd * 0.36, 3.0, 2.4, 0.40); } }
  for (let s = AT.viaduct + 30, i = 0; s < AT.finish + 200; s += 24, i++) for (const sd of [-1, 1]) { const l = sd * (edge(s, sd) + 0.35), far = s > AT.finish ? 1 : Math.min(1, 0.45 + i * 0.03); on('pole', s, l, 0, { col: WHITE, sy: far * 0.95 }); on('streamer', s, l, 10.2 * far * 0.95, { yaw: sd * 0.5 + 0.2, col: CLOTHS[(i * 2 + (sd > 0 ? 1 : 0)) % 5], sx: 1.15, sy: 1.15, sz: 1.15, street: 2, lat: 40, r: 11 }); }
  on('finish', AT.finish, 0, 0, { col: PALE, r: 16, sx: (hw(AT.finish) + 1.4) / 10.7 }); light(AT.finish, 0, 9, warm, 14, 2, 18, 2); for (const sd of [-1, 1]) light(AT.finish, sd * 10, 4, warm, 8, 2, 8); for (const x of [-8, -4, 0, 4, 8]) glow(AT.finish, x, 11.8 - Math.abs(x) * 0.35, 4.5, 0.16);
  for (let i = 0; i < 260; i++) { const a = r(), sd = r() < 0.5 ? -1 : 1; P.add('skylamp', { x: 0, y: 0, z: 0, seed: r(), col: WHITE, s: null, base: 0, street: -1, sx: 1.5, sy: 1.5, sz: 1.5, ahead: a * 1700, side: sd * (15 + r() ** 1.8 * 260), up: r() * 150 - 14, climb: 0.5 + r() * 0.9 }); }
  stock = P.list; P.list = {};
}

const uWhite = { value: 0 }, WHITEN = [[2930, 0], [3140, 0.42], [3690, 0.42], [3900, 0.55], [3968, 1], [4014, 1], [4052, 0]], numbers = { heads: { uHeadP: { value: Array.from({ length: LOOK.LAMPS }, () => new THREE.Vector4()) }, uHeadD: { value: Array.from({ length: LOOK.LAMPS }, () => new THREE.Vector4()) }, uMoonL: { value: new V3(0.36, 0.50, 0.86) } } };
/** Numbers the shared shaders need for SURFACE and SIDE. */
export const uniforms = () => { const { w, h, lit, open } = land.road, D = new Uint8Array(w * h * 2); for (let i = 0; i < w * h; i++) { D[i * 2] = lit[i]; D[i * 2 + 1] = open[i]; } const t = new THREE.DataTexture(rotate(D, w, h), h, w, THREE.RGFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { ...numbers.heads, uRoadL: { value: t }, uRoadAt: { value: new THREE.Vector2(SHAPE.from - 2, 1 / (h * 4)) }, uWhite }; };
function rotate(D, w, h) { const o = new Uint8Array(D.length); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { o[(i * h + j) * 2] = D[(j * w + i) * 2]; o[(i * h + j) * 2 + 1] = D[(j * w + i) * 2 + 1]; } return o; }
export { SURFACE, SIDE };
export const SKY = LOOK.SKY;

/* how fine each kind is drawn: [[body, up to metres], ...], how far it is mirrored */
const BODIES = {
  pine: [[['pine0', 40], ['pine1', 125], ['pine2', 520]], 70], fir: [[['fir0', 40], ['fir1', 125], ['fir2', 520]], 70], old: [[['old0', 90], ['old1', 700]], 120], fern: [[['fern', 62]], 0], rockA: [[['rockA0', 26], ['rockA1', 90], ['rockA2', 330]], 0], rockB: [[['rockB0', 26], ['rockB1', 90], ['rockB2', 330]], 0],
  round: [[['round0', 34], ['lamp1', 480]], 120], long: [[['long0', 34], ['lamp1', 480]], 120], post: [[['post0', 46], ['post1', 1100]], 160], stonelamp: [[['stonelamp', 260]], 60], farm: [[['farm0', 120], ['farm1', 2200]], 160], inn: [[['inn0', 120], ['inn1', 2200]], 160], tea: [[['tea0', 120], ['tea1', 1500]], 160], store: [[['store0', 110], ['store1', 2200]], 160],
  startgate: [[['startgate', 700]], 200], bridge: [[['bridge', 700]], 160], pole: [[['pole', 400]], 60], barrels: [[['barrels', 130]], 0], cart: [[['cart', 130]], 0], wheel: [[['wheel', 260]], 60], board: [[['board', 420]], 90], snowpole: [[['snowpole', 170]], 0], mast: [[['mast', 900]], 0], cabin: [[['cabin', 1300]], 0, [-1e6, 1750]], pier: [[['pier', 420]], 90], nose: [[['nose', 420]], 90], bay: [[['bay0', 60], ['bay1', 700]], 0], arch: [[['arch0', 80], ['arch1', 900]], 0, [AT.lip - 20, 1e6]], streamer: [[['streamer', 70], ['streamer1', 800]], 0, [AT.lip - 20, 1e6]], finish: [[['finish', 1500]], 60, [AT.lip - 20, 1e6]], skylamp: [[['skylamp', 60], ['skylamp1', 1500]], 0, [AT.lip - 20, 1e6]],
};

/** For the way back (r3b.js): what was loaded and laid out here. things() hands over the list that build() made. */
export const inside = { get land() { return land; }, BODIES, SOLID: () => SOLID, numbers, uWhite, DUST, looks: { night, village, gorge, snow, gallery, white, dawn, sun }, ropeway: () => ropeway, things: () => { const q = stock; stock = null; return q; } };

/** These are closed bodies and are drawn from one side only, which is cheaper. Houses, gates, lanterns, posts and the icicles of the gallery are open somewhere: one would look through them, most of all in the wet road. */
const SOLID = new Set(['stonelamp', 'rockA', 'rockB', 'snowpole', 'arch', 'pier', 'mast', 'barrels', 'cart']);
/** The mountain, and all things in own shaders. */
export function more(place, { put, keep, material, shared }) {
  keep(place.U.uRoadL.value);                                    // made in uniforms(), freed with the place
  const { course, light } = place, own = place.mine = {}, U = numbers.heads, row = {}, T = { ...U, uRooms: { value: shared.rooms }, uSignal: place.signal, uSea: { value: null }, uSeaUp: { value: 0 }, uSeaOn: { value: 0 }, uAxis: { value: new THREE.Vector4() }, uFar: { value: new THREE.Vector2() }, uPeaks: { value: null }, uFrame: { value: new THREE.Vector4() } }, last = course.axes(AT.finish); T.uAxis.value.set(last.x, last.z, last.sin, -last.cos); own.far2 = T.uFar.value; { const o = course.row(0, {}); T.uFrame.value.set(o.x, o.z, Math.cos(o.th), Math.sin(o.th)); const t = T.uPeaks.value = keep(once(new THREE.Texture(place.pictures.peaks))); t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; }
  for (const k of ['near', 'ground', 'far']) {
    const p = land.parts[k], g = keep(new THREE.BufferGeometry()), S = new Float32Array(p.n * 3); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(p.nor, 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(p.kind, 4, true)); g.setIndex(new THREE.BufferAttribute(p.index, 1));
    if (k !== 'far') for (let i = 0; i < p.n; i++) { course.row(p.s[i], row); S[i * 3] = p.s[i]; S[i * 3 + 1] = k === 'near' ? (p.pos[i * 3] - row.x) * Math.cos(row.th) + (p.pos[i * 3 + 2] - row.z) * Math.sin(row.th) : 99; S[i * 3 + 2] = row.y; } g.setAttribute('aS', new THREE.BufferAttribute(S, 3));
    const skin = material(LOOK.LAND_VS, LOOK.LAND_FS, T, {}, k === 'far' ? { FAR: 1 } : {}); own[k] = k === 'far' ? new Round(g, p, course.row(1500, row), (piece) => put(keep(piece), skin, 5, true)) : put(g, skin, 5, false);
    if (k === 'near') { const m = keep(new THREE.BufferGeometry()); for (const n in g.attributes) m.setAttribute(n, g.attributes[n]); m.setIndex(g.index); own.wetG = m; put(m, skin, 5, 'only'); }                 // what the wet road mirrors of it is only the next stretch
    if (k !== 'far') { const rows = []; let last = -1e9; for (let i = 0; i < p.index.length; i += 3) { const s = Math.min(p.s[p.index[i]], p.s[p.index[i + 1]], p.s[p.index[i + 2]]); if (s > last + 4) { rows.push([s, i]); last = s; } } own[k + 'Rows'] = { g, rows }; if (k === 'near') own.wetRows = { g: own.wetG, rows }; }
  }
  const herd = own.herd = new Herd(put, keep), thing = material(LOOK.THING_VS, LOOK.THING_FS, T, { side: THREE.DoubleSide }), solid = material(LOOK.THING_VS, LOOK.THING_FS, T), quad = keep(new THREE.PlaneGeometry(2, 2)); quad.boundingSphere = new THREE.Sphere(new V3(), 1);
  for (const k in stock) if (k !== 'glow') { const [bodies, wet, show = null] = BODIES[k]; herd.add(k, bodies.map(([n, to]) => [place.props.geo[n], to]), SOLID.has(k) ? solid : thing, stock[k], { wet, show, most: k === 'pine' || k === 'fir' ? 3200 : stock[k].length }); }
  herd.add('glow', [[quad, 620]], material(LOOK.GLOW_VS, LOOK.GLOW_FS, {}, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), stock.glow, { order: 12, wet: 160 }); stock = null;
  const sea = keep(once(new THREE.Texture(place.pictures.sea))); sea.wrapS = sea.wrapT = THREE.RepeatWrapping; sea.flipY = false; sea.anisotropy = 4; sea.needsUpdate = true; const wonders = own.wonders = new Wonders(place, { put, keep, material }, T, sea);
  // the game asks the place what the camera can see: the herd and the mountain answer too
  const see = place.window; place.window = function (cam, dir, planes, at, back, Q) {
    see.call(place, cam, dir, planes, at, back, Q); herd.cull(cam.position, dir, planes, at, { ...Q, wet: light.R.uWet.value > 0.01 }); const z = Math.min(1.25, Q.stretch), folds = (at > 840 && at < 1780) || (at > 3240 && at < 3440), behind = back > 100 ? 760 : folds ? 520 : 240; windowTo(own.nearRows, at - behind, at + 620 * z); windowTo(own.groundRows, at - behind - 60, at + 860 * z); windowTo(own.wetRows, at - 40, at + 170); own.far.cull(cam.position, dir, planes, own.far2, at >= AT.lip - 60);   // the peaks of the night, those of the morning
    wonders.window(cam, dir, planes, at, Q);
  };
}
/** What moves. Returns move(t: clock, h: seconds passed, s: metre of the car). */
export function alive(place) {
  const { course, light, cars } = place, { U } = light, H = numbers.heads, { wonders, herd } = place.mine, sky = herd.by.skylamp, cabins = herd.by.cabin, halos = herd.by.glow, ofCabin = halos.items.map((q, i) => [q.cabin, i]).filter((q) => q[0] !== undefined), wayLong = ropeway.reduce((n, w) => n + w.L, 0), end = course.axes(AT.finish), where = new Float64Array(7).fill(-1), row = {}, F = new V3(); let lastS = 0, lastFall = 0, lastSnow = 0, lastGa = 0;
  /** The metre of a car the shaders know only by its place: it is looked for near the last one. */
  const find = (i, x, z, s) => { const near = (m) => { course.row(m, row); return (row.x - x) ** 2 + (row.z - z) ** 2; }; let m = where[i] < 0 ? s : where[i], best = near(m); for (const step of best > 900 ? [40, 12, 4, 1] : [4, 1]) for (let k = 0; k < 40; k++) { const a = near(m + step), b = near(m - step); if (a < best && a <= b) { best = a; m += step; } else if (b < best) { best = b; m -= step; } else break; } where[i] = m; return best; };
  for (let i = 0; i < 13; i++) place.birds.push({ x: 0, y: 0, z: 0, yaw: 0, size: 2.0 + 0.25 * ((i * 0.37) % 1), phase: (i * 0.618) % 1 });
  return (t, h, s) => {
    U.uHaze.value.x *= Math.exp(Math.max(U.uCam.value.y, 0) * 0.55 / U.uHaze.value.y);                                                   // the haze of the game thins out with height above the sea; here it climbs along
    const list = []; for (let i = 0; i < 6; i++) { const c = cars.uCars.value[i], k = cars.uCarK.value[i].z; if (c.y < -9000 || k < 0.02) { where[i] = -1; continue; } find(i, c.x, c.y, s); const d = where[i] - s; if (i === 0 || (d > -20 && d < 420)) list.push([i ? Math.abs(d) + 5 : 0, i, k]); }
    list.sort((a, b) => a[0] - b[0]); for (let j = 0; j < LOOK.LAMPS; j++) { const P = H.uHeadP.value[j], D = H.uHeadD.value[j]; if (j >= list.length) { P.w = 0; continue; } const [, i, k] = list[j], c = cars.uCars.value[i]; course.row(where[i] + 2, row); F.set(c.z, row.gr, -c.w).normalize(); P.set(c.x + F.x * 2.1, course.y(where[i]) + 0.7, c.y + F.z * 2.1, k * (i ? 1.6 : 1)); D.set(F.x, F.y - 0.012, F.z, 0); }
    if (s < 1760) for (let i = 0; i < cabins.n; i++) { // up on one rope, down on the other
      const q = cabins.items[i], g = (q.k * 2 * wayLong + t * 6.5) % (2 * wayLong), side = g < wayLong ? 1 : -1; let d = side > 0 ? g : 2 * wayLong - g, k = 0; while (k < ropeway.length - 1 && d > ropeway[k].L) d -= ropeway[k++].L; const [x, y, z] = ropeway[k].at(d / ropeway[k].L, side); q.x = x; q.y = y; q.z = z; q.base = y - 40; q.yaw = ropeway[k].a.a + Math.sin(t * 0.7 + i) * 0.03; herd.write(cabins, i);
      const [, j] = ofCabin[i], o = halos.items[j]; o.x = x; o.y = y - 5.5; o.z = z; o.base = y - 40; herd.write(halos, j);
    }
    // paper lanterns rise over the clouds around the bridge; those the car has passed come back far ahead
    if (s > AT.lip) { const run = s - AT.finish + U.uWrap.value.x; for (let i = 0; i < sky.n; i++) { const q = sky.items[i], a = ((q.ahead - run + 200) % 1700 + 1700) % 1700 - 200 + (s - AT.finish), up = (q.up + q.climb * t + 14) % 170 - 14, w = Math.sin(t * 0.21 + q.seed * 40) * 3; q.x = end.x + end.sin * a + end.cos * (q.side + w); q.z = end.z - end.cos * a + end.sin * (q.side + w); q.y = LOOK.SEA.y + 12 + up; q.yaw = q.seed * 6 + t * 0.1; herd.write(sky, i); } }
    // cranes in a wedge keep the cars company above the clouds
    place.flock.visible = s > AT.land - 40; if (place.flock.visible) { const lead = s + 62 + 34 * Math.sin(t * 0.09 + 1), side = 30 + 8 * Math.sin(t * 0.13), m = Math.min(lead, AT.loop + 160); course.row(m, row); const sn = Math.sin(row.th), cs = Math.cos(row.th); for (let i = 0; i < place.birds.length; i++) { const b = place.birds[i], k = (i + 1) >> 1, a = lead - m - k * 4.6 + Math.sin(t * 0.7 + i) * 0.5, l = side + (i % 2 ? 1 : -1) * k * 3.4; b.x = row.x + cs * l + sn * a; b.z = row.z + sn * l - cs * a; b.y = row.y + 9 + k * 0.5 + Math.sin(t * 0.5 + i * 0.8) * 0.8 + 3 * Math.sin(t * 0.17); b.yaw = row.th; } }
    { const run = s - AT.finish + U.uWrap.value.x, seen = run < 1500 ? run : 1500 + 2300 * (1 - Math.exp((1500 - run) / 2300)), off = s - AT.finish - seen; if (s > AT.lip) place.mine.far2.set(end.sin * off, -end.cos * off); else place.mine.far2.set(0, 0); }                    // the peaks of the morning: after a while they keep their distance
    uWhite.value = keyed(WHITEN, s); wonders.update(t, h, s); for (let k = 0; k < 4; k++) road.dust[k] = keyed(DUST[k], s);                                                 // cold mist behind the wheels in the forest, white powder in the snow, a little gold dust above the clouds
    // what you hear of the place: water, snow under the tyres, pillars, chimes in the village
    const L = place.loop; if (L) { const fall = Math.exp(-Math.abs(s - AT.fall) / 75), v = clamp(h > 0 ? (s - lastS) / h / 60 : 0, 0, 1.3), on = course.inAir(s) ? 0 : v; if (fall > 0.01 || lastFall > 0.01) L('pass-fall', fall * (place.cars.uCars.value[0] && where[0] > CUT.from && where[0] < CUT.to ? 0.75 : 0.55)); lastFall = fall; const sn = sstep(AT.snow, AT.snow + 120, s) * (1 - sstep(AT.lip - 6, AT.lip, s)); if (sn > 0 || lastSnow > 0) L('pass-snow', sn * 0.42 * on, 0.75 + 0.3 * v); lastSnow = sn; const ga = sstep(AT.gallery - 5, AT.gallery + 5, s) * (1 - sstep(AT.galleryEnd - 5, AT.galleryEnd + 5, s)); if (ga > 0 || lastGa > 0) L('pass-gallery', ga * 0.40 * on, 0.8 + 0.25 * v); lastGa = ga; }
    if (h > 0) { for (const m of [AT.village + 40, 2100, 2240]) if (lastS < m && s >= m && s - lastS < 30) place.say?.('pass-chimes', { volume: 0.4, rate: 0.95 + (m % 7) * 0.02 }); for (const m of [4420, AT.finish + 60]) if (lastS < m && s >= m && s - lastS < 30) place.say?.('pass-cranes', { volume: 0.5, pan: 0.4 }); if (s > 2360 && s < 2400) place.hint?.('water'); else if (s > CUT.from && s < CUT.from + 60) place.hintDone?.('water'); road.splash = s > AT.snow ? 'pass-powder' : 'splash'; lastS = s; }                                                                          // drifts of snow do not splash
  };
}
