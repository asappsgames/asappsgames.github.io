// r1, Neon harbour: a wet boulevard at night, a lantern market with a passage under its arcades, a climb between towers, a tunnel,
// the jump over the harbour and the long bridge into a sun that rises from the open sea.
// The first half is plain numbers (the shape of the road, its walls, its light), the second half says what stands beside it.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin } from '../util.js';
import { MIRROR_UV } from '../shaders.js';

export const NEON = { cyan: lin('#19d8ff'), magenta: lin('#ff2a93'), amber: lin('#ffa02e'), white: lin('#cfe6ff'), violet: lin('#8a5bff'), teal: lin('#1fffc9'), red: lin('#ff3a24'), jade: lin('#2be28a') };
// the places of the course, in metres
export const AT = { market: 985, climb: 1650, tunnel: 2790, out: 3480, lip: 3540, land: 3816, touch: 3872, finish: 5480 }, PYLONS = [4190, 4960];
export const CUT = { from: 1206, to: 1372, side: -1, gap: 1.0, width: 5.2, open: 34, bonus: 0.60 };

export const night = {
  uSkyTop: lin('#050a26', 0.5), uSkyMid: lin('#0b1440', 0.62), uSkyHor: lin('#1c2f66', 0.82), uSkySun: lin('#2a2f66', 0.80), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.22, 0.32, 0.64), uCloudAmb: lin('#6a3fb0', 0.26),
  uHazeA: lin('#1590b4', 0.52), uHazeB: lin('#a22c8e', 0.42), uAmb: lin('#2b3a80', 0.55), density: 0.0026, height: 62, far: 0.10,
};
export const blue = {
  uSkyTop: lin('#061648', 0.75), uSkyMid: lin('#0e3a94', 0.80), uSkyHor: lin('#2468b0', 0.80), uSkySun: lin('#ff8a62', 0.40), uSunCol: new V3(0.12, 0.045, 0.03), uCloudLit: new V3(0.20, 0.055, 0.09), uCloudAmb: lin('#28489c', 0.40),
  uHazeA: lin('#1c4a9c', 0.50), uHazeB: lin('#30489c', 0.50), uAmb: lin('#2c56b0', 0.70), density: 0.00042, height: 170, far: 0.75,
};

export const road = {
  id: 'r1', seed: 20261, props: 'harbour.bin', skies: ['moon.webp', 'clouds.webp'], from: -360, to: 8300, start: 38, finish: AT.finish, loop: { at: 7560, length: 168 },                       // after the finish the last 168 m repeat without end: everything there comes back every 12, 24 or 28 m
  // the shape. bends: from, to, 1 / radius (right is +)
  bends: [[300, 560, 1 / 640], [560, 860, -1 / 560], [1010, 1130, 1 / 150], [1170, 1390, -1 / 125], [1440, 1590, 1 / 140], [1790, 1910, 1 / 170], [1950, 2290, -1 / 150], [2330, 2500, 1 / 145], [2540, 2660, -1 / 160], [2690, 2770, 1 / 220], [2900, 3120, 1 / 760], [3180, 3400, -1 / 760]],
  grades: [[-400, 0], [1650, 0], [1730, 0.07], [2660, 0.07], [2760, 0], [2820, -0.01], [3330, -0.01], [3400, 0], [3485, 0.005], [3525, 0.145], [3542, 0.15], [3550, -0.05], [3810, -0.05], [3830, -0.075], [3900, -0.07], [4040, 0.004], [4310, 0.012], [4600, 0], [5000, -0.012], [5480, -0.006], [5650, -0.020], [6900, -0.020], [7000, 0]],
  widths: [[-400, 10.4], [930, 10.4], [1020, 8.2], [1600, 8.2], [1700, 7.9], [2780, 7.9], [3480, 8.0], [3540, 8.6], [3816, 10.0], [4060, 9.2], [8000, 9.2]],
  banking: [[AT.tunnel, 1], [AT.tunnel + 2, 0.3]],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.15, sharp: [3490, 3820], sea: [AT.lip - 14, AT.land - 70] },
  cuts: [CUT],
  pools: [[486, 4.6, 34, 7], [742, -4.2, 38, 8], [1512, -3.0, 22, 6], [2214, -3.8, 34, 5.5], [2420, 3.6, 26, 5]],   // standing water: metre, lat, length, width. It lifts a fast car off its tyres for a moment
  pace: [[0, 64], [900, 64], [1010, 52.5], [1590, 53.5], [1740, 55.5], [2680, 57.5], [2860, 73], [3450, 79], [3890, 79], [4100, 74], [8000, 74]],                   // the speed a middling car holds, m/s
  sectors: [1650, AT.out], facing: [[1640, 4.5], [1660, 1.1]],                                                      // facing: how far behind the kerb the lit walls stand (the paint mirrors them)
  // the walls
  asphalt: [[-356, AT.lip], [AT.land, 8290]],
  sides: [
    { from: -356, to: 1660, step: 6, profile: 'walk', side: 1 }, { from: -356, to: CUT.from - CUT.open, step: 6, profile: 'walk', side: -1 }, { from: CUT.to + CUT.open, to: 1660, step: 6, profile: 'walk', side: -1 },
    { from: CUT.from - CUT.open, to: CUT.to + CUT.open, step: 3, profile: [[0, -0.05, 0], [0, 0.14, 1], [0.35, 0.16, 8], [0.35, 4.5, 0], [0.9, 4.6, 0]], side: -1 },                                     // the shops of the passage
    { from: CUT.from, to: CUT.to, step: 3, profile: [[0.02, 0, 0], [0.12, 0.42, 2], [0.14, 0.56, 0], [0.2, 0.82, 0], [0.8, 0.82, 0], [0.86, 0.56, 2], [0.88, 0.42, 0], [0.98, 0, 0]], side: -1, inner: true },     // the low wall between road and passage
    { from: CUT.from, to: CUT.to, step: 3, profile: [[0.98, 4.5, 9], [6.6, 4.5, 0]], side: -1, inner: true },                                                                                              // and its wooden ceiling
    { from: 1660, to: AT.tunnel, step: 4, profile: 'rail' }, { from: AT.tunnel, to: AT.out, step: 7, profile: 'tube' }, { from: AT.out, to: AT.lip, step: 4, profile: 'rail' }, { from: AT.land, to: 8290, step: 6, profile: 'edge' },
  ],
  boards: [[1016, 1130, -1, 1.2], [1180, 1392, 1, 1.2], [1446, 1590, -1, 1.2], [1794, 1908, -1, 1.18], [1956, 2284, 1, 1.18], [2334, 2496, -1, 1.18], [2544, 2658, 1, 1.18]],
  studsTo: AT.lip - 10,
  show: { s: 262, lat: 0.5 }, attract: { s: 118, lat: -1.6 },                                                       // where the car stands in the car picker and behind the start screen
  light: {
    looks: [night,
      { ...night, uHazeA: lin('#c8581e', 0.36), uHazeB: lin('#b0304a', 0.38), uAmb: lin('#4a3270', 0.62), uCloudAmb: lin('#a0406a', 0.26), density: 0.0036, height: 40, far: 0.06 },                          // market: warm smoke
      { ...night, uHazeA: lin('#1486b8', 0.46), uHazeB: lin('#7a34a8', 0.44), density: 0.0019, height: 90, far: 0.22 },                                                                                      // climb: clearer the higher you get
      { ...blue, uHazeA: lin('#ff9a3c', 0.30), uHazeB: lin('#ff7a26', 0.28), uAmb: lin('#7a4020', 0.40), density: 0.0020, height: 900, far: 0 },                                                              // tunnel
      blue,
      { uSkyTop: lin('#2c4a92', 0.95), uSkyMid: lin('#7a6cb0', 1.05), uSkyHor: lin('#c07c9c', 0.95), uSkySun: lin('#ff9248', 1.45), uSunCol: new V3(2.8, 1.05, 0.34), uCloudLit: new V3(2.7, 0.98, 0.50), uCloudAmb: lin('#6a62a8', 0.55), uHazeA: lin('#a87aa8', 0.80), uHazeB: lin('#8870b0', 0.75), uAmb: lin('#7c78b8', 0.85), density: 0.00034, height: 170, far: 1 },       // dawn
      { uSkyTop: lin('#3a62b0', 1.0), uSkyMid: lin('#8f86c4', 1.1), uSkyHor: lin('#e8a090', 1.1), uSkySun: lin('#ffa850', 1.95), uSunCol: new V3(5.4, 2.55, 0.92), uCloudLit: new V3(3.6, 1.55, 0.74), uCloudAmb: lin('#7e74b4', 0.62), uHazeA: lin('#d08c84', 1.0), uHazeB: lin('#b08098', 0.9), uAmb: lin('#9088bc', 0.95), density: 0.00030, height: 190, far: 1 }],             // sun
    keys: [[940, 0], [1040, 1], [1590, 1], [1760, 2], [AT.tunnel - 8, 2], [AT.tunnel + 26, 3], [AT.out - 36, 3], [AT.out + 6, 4], [3830, 4.12], [4260, 4.85], [4640, 5], [5520, 6]],
    tunnel: [AT.tunnel, AT.out], night: [AT.tunnel + 200, AT.tunnel + 300], dawn: [3860, 5100], bolts: [1.35, 8.6, 19.3, 26.4, 45.2], moon: { heading: -0.10, up: 0.318 },
    sun: { side: 0.115, height: [[3450, -0.035], [3900, -0.012], [4320, 0.012], [5480, 0.060]], rise: 0.030 },
    rain: [[AT.tunnel - 14, 1], [AT.tunnel + 2, 0], [AT.out - 4, 0], [AT.out + 2, 0.32], [3560, 0.3], [4050, 0]], wet: [[AT.tunnel, 1], [AT.tunnel + 60, 0.62], [AT.out - 40, 0.62], [AT.out, 1]],
    exposure: [[940, 1.42], [1040, 1.34], [1590, 1.34], [1720, 1.42], [AT.tunnel - 10, 1.42], [AT.tunnel + 30, 1.12], [AT.out - 50, 1.12], [AT.out + 10, 1.5], [4080, 1.22], [4640, 0.98], [5700, 0.92]], warm: [[940, 0], [1040, 0.35], [1590, 0.35], [1720, 0]],
  },
  // town from the air until the bay is reached (the tunnel hides the change)
  windows: [-360, 2790], base: { from: 1750 },
};

const bank = (a, b) => 215 + 120 * sstep(60, 900, a) + 2600 * sstep(1150, 3600, a) + 20 * Math.sin(a * 0.013 + (b > 0 ? 1.7 : 0));                                  // half the width of the harbour, metres out from the jump

/** Fills the plan: see plan.js. The second side of the road (r1b.js) hands in its own places: gate: [metre, turn] of the start lights, finish: metre of the finish gate (null: none), back: true when it is driven the other way. */
export function build(P, { gate = [road.start + 52, 0], finish = AT.finish, back = false } = {}) {
  const { course } = P, r = P.r, face = back ? -1 : 1, last = Math.min(8280, course.road.to - 20), { on, light, halo } = { on: P.on.bind(P), light: P.light.bind(P), halo: P.halo.bind(P) }, hw = (s) => course.hw(s), inCut = (s, sd, more) => sd === CUT.side && s > CUT.from - CUT.open - more && s < CUT.to + CUT.open + more;
  const mixed = [NEON.cyan, NEON.magenta, NEON.cyan, NEON.magenta, NEON.amber, NEON.violet, NEON.teal, NEON.white], lit = [NEON.amber, NEON.red, NEON.amber, NEON.jade, NEON.magenta, NEON.amber], warm = lin('#ffb46a');

  // --- the street wall: five kinds of house blocks, never the same twice in a row
  const blocks = [['blockA', 22, 13.5], ['blockB', 26, 11.5], ['blockC', 24, 15], ['blockD', 24, 10.5], ['blockE', 22, 14.5]];
  for (const sd of [-1, 1]) {
    let s = -335 + (sd > 0 ? 7 : 0), last = 4;
    while (s < 1642) {
      let k = Math.floor(r() * 5); if (k === last) k = (k + 1 + Math.floor(r() * 3)) % 5; last = k; const [kind, len, top] = blocks[k], mid = s + len / 2, market = mid > AT.market; if (inCut(mid, sd, 13)) { s += 6; last = k; continue; }
      const lat = sd * (hw(mid) + (market ? 3.2 : 5.0)), col = P.pick(market ? lit : mixed), yaw = sd > 0 ? 0 : Math.PI; on(kind, mid, lat, 0, { yaw, dir: sd, col, street: 1.2 });
      light(mid, lat, 2.2, warm.clone().lerp(col, 0.3), market ? 2.2 : 1.8, len * 0.8, 3.0); light(mid, lat - sd * 1.5, 4.5, col, 2.0, len * 0.9, 0.35); halo(mid, lat - sd * 0.6, 2.2, warm, 5.5, 0.05);
      const signs = 1 + (r() < 0.55 ? 1 : 0); for (let i = 0; i < signs; i++) { // signs that stand out from the wall on brackets
        const c2 = P.pick(market ? lit : mixed), w = 1.25 + r() * 0.75, tall = w * 4, at = s + 2 + (i + r() * 0.8) * (len - 4) / signs, h = lerp(5.6, 8.2, r()); on('sign', at, lat - sd * (0.55 + w / 2), h + tall / 2, { sx: w, sy: tall, sz: Math.floor(r() * 16), col: c2, sign: 1 }); light(at, lat - sd * 1.5, h + tall / 2, c2, 4.4, 2.0, tall); halo(at, lat - sd * 1.6, h + tall / 2, c2, tall * 0.75, 0.10);
      }
      if (r() < 0.5 && kind !== 'blockE') { const c2 = P.pick(market ? lit : mixed), w = lerp(5.5, 8, r()); on('sign', mid + (r() - 0.5) * 5, lat - sd * 0.3, top - 1.9, { sx: w, sy: w / 4, sz: 16 + Math.floor(r() * 8), col: c2, yaw: sd > 0 ? Math.PI / 2 : -Math.PI / 2, sign: 1 }); light(mid, lat, top - 1.9, c2, 3.2, w, w / 4); }
      // what stands in front of it
      const kerb = sd * (hw(mid) + (market ? 1.5 : 2.6)), sets = ['setA', 'setB', 'setC', 'setD'], n = market ? 1 : 2; for (let i = 0; i < n; i++) { const at = s + 4 + (i + r() * 0.7) * (len - 6) / n, set = market ? P.pick(['setA', 'setB', 'setB', 'setD']) : P.pick(sets), out = set === 'setA' ? lat - sd * 0.75 : kerb; if (market && set === 'setA' && Math.abs(kerb) < hw(mid) + 1.2) continue; on(set, at, out, 0.17, { yaw, dir: sd, col: P.pick(mixed) }); if (set === 'setA') { light(at, out, 1.2, NEON.white, 1.1, 1.6, 1.6); halo(at, out - sd * 0.5, 1.2, NEON.white, 2.0, 0.07); } if (set === 'setC') light(at, out, 2.0, NEON.white, 1.6, 3, 1.8); }
      if (r() < 0.3) { on('vent', s + 1.4, lat - sd * 1.6, 0.2, { yaw: r() * 6, col: NEON.amber }); P.steam.push([s + 1.4, lat - sd * 1.6, 2.1]); }
      s += len + (r() < 0.16 ? 5 : 0.4);
    }
  }
  for (const [s, lat] of [[64, 6.2], [150, -4.6], [214, 5.6], [292, -6.4], [366, -5.2], [505, 5.0], [640, -2.6], [742, 5.4], [838, -4.8], [1060, 3.5], [1330, 4.2], [1560, -3.4]]) P.steam.push([s, lat, 0.05]);                // warm covers in the road

  // --- lamps that lean over the boulevard, trees between them, and the masts and wires of the tram
  for (let s = -320, i = 0; s < 960; s += 17, i++) {
    const sd = i % 2 ? 1 : -1, lat = sd * (hw(s) + 0.9), col = sd > 0 ? NEON.magenta : NEON.cyan; on('lamp', s, lat, 0.16, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col }); const l2 = lat - sd * 3.4; light(s, l2, 9, lin('#d8e8ff'), 3.4, 1.6, 0.5, 2); light(s, lat, 3.4, col, 0.9, 0.3, 3); halo(s, l2, 8.9, lin('#bcd6ff'), 3.4, 0.20);
    if (i % 2 === 0) on('tree', s + 8.5, -sd * (hw(s) + 1.7), 0.16, { yaw: r() * 6, sx: 0.9 + r() * 0.3, sy: 0.85 + r() * 0.35, sz: 0.9 + r() * 0.3, col: warm });
  }
  const metal = lin('#8a94a8'), W = NEON.white.clone().multiplyScalar(0.6);
  for (let s = -330; s < 965; s += 34) {
    for (const sd of [-1, 1]) on('mast', s + 4, sd * (hw(s + 4) + 1.3), 0.16, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: metal }); P.wire([s + 4, -hw(s) - 1.3, 7.7], [s + 4, hw(s) + 1.3, 7.7], 0.55, 0.022, W, 6);
    if (s < 930) for (const l of [-3.4, -2.9, 2.9, 3.4]) P.wire([s + 4, l, 7.0], [s + 38, l, 7.0], 0.16, 0.016, W, 4);
  }

  // --- the market: strings of paper lanterns from house to house
  for (let s = AT.market + 6, i = 0; s < 1645; s += 12.5, i++) {
    const a = -(hw(s) + (inCut(s, -1, 0) ? 0.6 : 3.0)), b = hw(s) + 3.0, h0 = 6.4 + r() * 1.4, h1 = 6.4 + r() * 1.4, at = P.wire([s, a, h0], [s + (r() - 0.5) * 5, b, h1], 1.0, 0.018, W, 8), n = 6;
    for (let k = 1; k < n; k++) { const q = at(k / n), big = 0.8 + r() * 0.45; on('lantern', q.s, q.lat, q.h, { sx: big, sy: big, sz: big, col: P.pick(lit), street: -1, yaw: r() * 6 }); if (k % 2) halo(q.s, q.lat, q.h - 0.4, lin('#ff9a45'), 1.9, 0.13); } light(s, 0, 5.6, lin('#ff9a48'), 4.2, 1.5, 9, 2);
  }
  for (let s = CUT.from + 3; s < CUT.to; s += 8) { // the arcade houses over the passage
    on('arcade', s + 1, -(hw(s) + 0.5), 0, { yaw: Math.PI, dir: -1, col: P.pick(lit), street: 1.2 }); light(s, -(hw(s) + 3.4), 4.1, lin('#ffab58'), 5.0, 2, 3, 0); halo(s, -(hw(s) + 3.4), 3.7, lin('#ffab58'), 1.8, 0.16); on('lantern', s, -(hw(s) + 3.4), 4.35, { col: NEON.amber, street: -1 });
  }
  const nose = back ? CUT.to : CUT.from; on('cushion', nose - 0.6 * face, -(hw(nose) + 0.5), 0, { col: NEON.amber, yaw: back ? Math.PI : 0 }); light(nose, -(hw(nose) + 0.5), 0.8, NEON.amber, 2.5, 1, 1); on('gantry', nose - 40 * face, 0, 0, { sx: (hw(nose) + 2.6) / 14.2, col: NEON.amber }); on('sign', nose - 40.7 * face, -hw(nose) * 0.66, 8.75, { sx: 2.5, sy: 2.5, sz: 24, col: NEON.amber, sign: 1, yaw: 0 });

  // --- the climb: lamps on the barrier, signs over the road
  for (let s = 1690, i = 0; s < AT.tunnel - 6; s += 24, i++) { const sd = i % 2 ? 1 : -1, lat = sd * (hw(s) + 0.5); on('lamp', s, lat, 0.4, { sy: 0.92, yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: sd > 0 ? NEON.magenta : NEON.cyan }); const l2 = lat - sd * 3.4; light(s, l2, 9, lin('#ffd9a8'), 3.8, 1.6, 0.5, 2); halo(s, l2, 8.6, lin('#ffcf9a'), 3.4, 0.20); }
  for (let s = 1665; s < AT.tunnel; s += 5) { light(s, hw(s), 0.8, NEON.magenta, 0.85, 5, 0.16); light(s, -hw(s), 0.8, NEON.cyan, 0.85, 5, 0.16); }
  for (const s of [196, 452, 760, 1720, 2060, 2310, 2520]) {
    const w = hw(s), k = (w + 2.6) / 14.2; on('gantry', s, 0, 0, { sx: k, col: s < 960 ? NEON.white : NEON.amber });
    for (let i = -1; i <= 1; i++) { const col = i ? NEON.cyan : NEON.amber; on('sign', s - 0.75 * face, i * w * 0.62, 8.75, { sx: 2.5, sy: 2.5, sz: 24 + Math.floor(r() * 8), col, sign: 1 }); light(s, i * w * 0.62, 8.8, col, 2.6, 1, 2.4, 2); }
  }
  on('startgate', gate[0], 0, 0, { sx: (hw(gate[0]) + 1.6) / 12, col: NEON.white, yaw: gate[1] });

  // --- towers: three rows beside the road, then the rest of the town
  const kinds = ['tower1', 'tower2', 'tower3', 'tower4', 'tower5', 'tower6'], bay = course.axes(AT.lip);
  const tower = (x, z, w, d, h, yaw, s, lat, near, more = {}) => { P.claim(x, z, Math.max(w, d)); const g = near ? course.place(s, clamp(lat, -12, 12), 0, P.p).y : 0; return P.add(P.pick(kinds), { x, y: -2, z, sx: w, sy: h, sz: d, yaw, col: P.pick(mixed), s, lat, base: g, street: near ? 0.55 : 0, ...more }); };
  for (const sd of [-1, 1]) for (let row = 0; row < 3; row++) for (let s = -335 + row * 13 + (sd > 0 ? 9 : 0); s < AT.tunnel - 24; s += [31, 44, 58][row] * (0.85 + r() * 0.4)) {
    const climb = s > 1640, a = course.row(s, {}), w = lerp(20, 34, r()) + row * 5, d = lerp(20, 32, r()) + row * 5, off = (climb ? a.hw + 9 + (sd < 0 ? 9 : 0) : a.hw + 16) + [0, 46, 104][row] + w / 2 + r() * 6, lat = sd * off, x = a.x + Math.cos(a.th) * lat, z = a.z + Math.sin(a.th) * lat;
    if (course.clear(x, z, s, 620) < Math.hypot(w, d) / 2 + a.hw + (climb ? (sd < 0 ? 15 : 5) : 14) || !P.fits(x, z, Math.max(w, d))) continue; const h = climb ? a.y + lerp(24, 120, r() * r()) + row * 34 : lerp(46, 120, r()) + row * 42; tower(x, z, w, d, h, a.th, s, lat, row === 0);
    if (row === 0 && r() < 0.8) {
      const col = P.pick(mixed), big = r() < 0.45, sw = big ? lerp(8, 13, r()) : lerp(2.4, 3.6, r()), sh = big ? sw : sw * 4, k = big ? 27 + Math.floor(r() * 5) : Math.floor(r() * 16), hh = climb ? lerp(6, 20, r()) : lerp(20, 40, r()), q = on('sign', s, lat - sd * (w / 2 + 0.4 + (big ? 0 : sw / 2)), hh + sh / 2, { sx: sw, sy: sh, sz: k, col, yaw: big ? (sd > 0 ? Math.PI / 2 : -Math.PI / 2) : 0, sign: 1 });
      if (climb && course.clear(q.x, q.z, s) < a.hw + 3.5) { P.list.sign.pop(); continue; } light(s, lat, hh + sh / 2, col, big ? 9 : 5, big ? sw : 2, sh); halo(s, lat - sd * (w / 2 + 2), hh + sh / 2, col, sh * 0.8, 0.07);
    }
  }
  for (let i = 0; i < 3000; i++) { // anywhere within half a kilometre of the course, but not on it and not in the bay
    const s = lerp(-340, 3080, r()), a = course.row(s, {}), lat = (r() < 0.5 ? -1 : 1) * lerp(70, 520, Math.pow(r(), 0.8)), x = a.x + Math.cos(a.th) * lat, z = a.z + Math.sin(a.th) * lat, w = lerp(22, 48, r()), d = lerp(22, 46, r()); if (course.clear(x, z, s, 900) < 62 || !P.fits(x, z, Math.max(w, d) * 1.1)) continue;
    const ax = x - bay.x, az = z - bay.z; if (bay.sin * ax - bay.cos * az > -30) continue; tower(x, z, w, d, lerp(50, 210, r() * r()) + Math.abs(lat) * 0.10, a.th + Math.round(r() * 2) * 0.3, s, lat, false);
  }

  // --- the harbour: a skyline on both shores that opens to the sea, docks, ships, islands on the horizon
  const out = { from: AT.tunnel + 250 }; let shore = 0;
  for (let i = 0; i < 1500 && shore < 380; i++) {
    const sd = r() < 0.5 ? -1 : 1, a = lerp(70, 1750, Math.pow(r(), 0.9)), b = sd * (bank(a, sd) + 30 + Math.pow(r(), 1.5) * 360), [x, z] = bay.at(a, b), w = lerp(24, 52, r()), d = lerp(24, 48, r()); if (!P.fits(x, z, Math.max(w, d))) continue;
    const peak = Math.exp(-(((a - 700) / 420) ** 2)) * (sd < 0 ? 1 : 0.6) + 0.25; shore++; tower(x, z, w, d, lerp(26, 80, r()) + peak * lerp(30, 210, r() * r()), bay.th + (r() - 0.5) * 0.4, null, 0, false, out);
  }
  for (const [a, b, h] of [[255, -105, 0.5], [520, 150, -2.75], [820, -190, 0.25], [1180, 205, 0.2], [1560, -240, -2.9], [2300, 420, 0.4]]) { const [x, z] = bay.at(a, b); P.add('ship', { x, y: 0, z, yaw: bay.th + h, base: 0, col: P.pick(mixed), ...out }); }
  for (const [a, b, h] of [[118, -22, 0.35], [205, 62, -0.5], [335, -52, 2.5], [470, 24, -2.7], [700, 84, 0.2], [1900, -120, 2.9]]) { const [x, z] = bay.at(a, b); P.add('boat', { x, y: 0, z, yaw: bay.th + h, base: 0, col: P.pick([NEON.cyan, NEON.amber, NEON.magenta]), ...out }); }
  for (const [a, sd] of [[150, -1], [235, -1], [330, -1], [210, 1], [420, 1], [640, 1], [900, -1]]) { const [x, z] = bay.at(a, sd * (bank(a, sd) + 12)); P.add('crane', { x, y: 0, z, yaw: bay.th + (sd < 0 ? Math.PI : 0) + 0.1, base: 0, col: NEON.amber, ...out }); }
  for (const [a, b, w, h, d] of [[3300, -1500, 520, 90, 300], [4700, -900, 700, 130, 380], [5600, 1900, 900, 170, 460], [4100, 1500, 420, 60, 260], [7000, -2300, 1300, 240, 600], [7600, 900, 620, 80, 300]]) { const [x, z] = bay.at(a, b); P.add('isle', { x, y: -2, z, sx: w, sy: h, sz: d, yaw: a, base: 0, col: NEON.jade, ...out, from: AT.out - 40 }); }

  // --- rails: one line crosses the boulevard, one climbs beside the road
  {
    const s = 545, a = course.row(s, {}), at = (lat) => ({ x: a.x + Math.cos(a.th) * lat, z: a.z + Math.sin(a.th) * lat, yaw: a.th + Math.PI / 2, base: 0, s, col: NEON.amber, street: 0.6 });
    for (let k = -9; k <= 9; k++) P.add(Math.abs(k * 20) < 19 ? 'span' : 'viaduct', { ...at(k * 20), y: 13.6 }); for (const sd of [-1, 1]) P.add('viaduct', { ...at(sd * 16), y: 13.55 }); light(s, 0, 12.8, NEON.amber, 1.6, 4, 24, 2);
  }
  for (let s = 1760; s < 2740; s += 19.4) { const a = course.row(s, {}), lat = -(a.hw + 9.5); P.add('viaduct', { x: a.x + Math.cos(a.th) * lat, y: a.y + 3.2, z: a.z + Math.sin(a.th) * lat, yaw: a.th, base: a.y, s, lat, col: NEON.teal, street: 0.5 }); }
  for (const [s, turn] of [[AT.tunnel, 0], [AT.out, Math.PI]]) { const a = course.row(s, {}); P.add('portal', { x: a.x, y: a.y, z: a.z, yaw: a.th + turn, base: turn ? 0 : a.y, s, col: turn ? NEON.cyan : NEON.amber, street: 0.8, r: 180 }); }
  for (let s = AT.tunnel + 4; s < AT.out - 4; s += 14) for (const sd of [-1, 1]) { light(s, sd * 6.4, 6.0, lin('#ff9a34'), 8.5, 8, 0.6, 2); light(s, sd * 9, 5.4, lin('#ff9a34'), 5, 8, 0.6); }

  // --- the bridge
  const deck = (s) => course.y(s), [p0, p1] = PYLONS, first = AT.land - 14, end = 5424, top = 124, cable = (s) => { if (s > p0 && s < p1) { const t = (s - p0) / (p1 - p0) * 2 - 1; return 7 + (top - 7) * t * t; } const t = s <= p0 ? (p0 - s) / (p0 - first) : (s - p1) / (end - p1); return lerp(top, -3, t) - 32 * t * (1 - t); }, steel = lin('#ffd2a0');
  for (const s of PYLONS) on('pylon', s, 0, 0, { r: 150, col: lin('#ffd2a0', 1.2), street: 0.5 });
  for (const sd of [-1, 1]) {
    for (let s = first; s < end; s += 14) { const n = Math.min(s + 14, end); P.wire([s, sd * 13.3, cable(s)], [n, sd * 13.3, cable(n)], 0, 0.42, steel, 1); }
    for (let s = AT.land + 2; s < end; s += 13.6) if (Math.abs(s - p0) > 7 && Math.abs(s - p1) > 7 && cable(s) > 1) P.wire([s, sd * 13.3, 0], [s, sd * 13.3, cable(s)], 0, 0.065, steel, 2);
    for (let s = AT.land + 24; s < last; s += 28) { light(s, sd * 10, 0.5, lin('#ffc48a'), 1.5, 1.4, 0.4); halo(s + 3.9, sd * (hw(s) + 0.1), 0.42, lin('#ffcf9e'), 1.1, 0.16); }
  }
  if (finish !== null) { on('gate', finish, 0, 0, { col: lin('#ffd9a0', 1.5), r: 20 }); light(finish, 0, 11, lin('#ffe2b8'), 16, 2, 20, 2); for (const sd of [-1, 1]) light(finish, sd * 12, 5, lin('#ffd9a0'), 9, 2, 10); }

  // --- things that move: drones with search lights, two trains, sea birds
  for (const [s, lat, h] of [[250, -7, 24], [660, 9, 27], [1900, -13, 26], [2200, 14, 24], [2560, -6, 25]]) P.add('drone', { x: 0, y: 0, z: 0, sx: 1.4, sy: 1.4, sz: 1.4, base: deck(s), col: NEON.white, s, lat, h, street: 0.1, r: 4 });
  for (let i = 0; i < 12; i++) P.add('train', { x: 0, y: 0, z: 0, col: i < 6 ? NEON.amber : NEON.teal, s: i < 6 ? 545 : 2200, street: 0.4, r: 14, k: i % 6, line: i < 6 ? 0 : 1 });
}

/** Moves what lives beside the road. place: Place in place.js. Returns move(t, h, s): t clock, h seconds passed, s metre of the car. */
export function alive(place) {
  const { plain: course, kits, U } = place, c = course.row(545, {}), W = [new V3(), new V3()], { train, drone, boat, ship } = kits.by, boats = U.uBoats.value, bay = course.axes(AT.lip);
  for (let i = 0; i < 18; i++) place.birds.push({ x: 0, y: 0, z: 0, yaw: 0, size: 0.75 + 0.4 * ((i * 0.37) % 1), phase: (i * 0.618) % 1 });
  return (t, h, s) => {
    for (let i = 0; train && s < AT.tunnel && i < train.n; i++) {
      const q = train.items[i];
      if (q.line === 0) { const lat = ((t * 24 + 380) % 560) - 230 - q.k * 21.4; q.x = c.x + Math.cos(c.th) * lat; q.z = c.z + Math.sin(c.th) * lat; q.y = 13.75; q.yaw = c.th + Math.PI / 2; q.lat = clamp(lat, -14, 14); }
      else { const at = clamp(1764 + ((t * 38 + 700) % 1500) - q.k * 21.4, 1764, 2724), a = course.row(at, W[0].row ||= {}), lat = -(a.hw + 9.5); q.s = 2200; q.x = a.x + Math.cos(a.th) * lat; q.z = a.z + Math.sin(a.th) * lat; q.y = a.y + 3.35; q.yaw = a.th; q.lat = -14; q.base = a.y; } kits.write(train, i);
    }
    place.beams.visible = s < AT.tunnel - 100; for (let i = 0; drone && i < drone.n && s < AT.tunnel; i++) {
      const q = drone.items[i], p = t * 0.6 + i * 2; course.place(q.s + Math.sin(p * 0.7) * 8, q.lat + Math.sin(p) * 4, 0, W[0]); q.x = W[0].x; q.z = W[0].z; q.y = q.base + q.h + Math.sin(p * 1.7) * 0.8; q.yaw = Math.sin(p * 0.4) * 0.6; kits.write(drone, i);
      course.place(q.s + Math.sin(p * 0.9) * 16, q.lat * 0.4 + Math.sin(p * 1.3 + i) * 9, 0, W[1]); place.beam(i, q.x, q.y - 0.4, q.z, W[1], q.h + 6, 4.2);
    }
    if (s > AT.tunnel) {
      for (let i = 0; boat && i < boat.n; i++) { const q = boat.items[i]; q.x += Math.sin(q.yaw) * 7 * h; q.z -= Math.cos(q.yaw) * 7 * h; q.y = Math.sin(t * 0.9 + i * 2) * 0.12; kits.write(boat, i); boats[i].set(q.x, q.z, Math.sin(q.yaw), -Math.cos(q.yaw)); }
      for (let i = 0; ship && i < ship.n; i++) { const q = ship.items[i]; q.x += Math.sin(q.yaw) * 1.6 * h; q.z -= Math.cos(q.yaw) * 1.6 * h; q.y = Math.sin(t * 0.5 + i) * 0.25; kits.write(ship, i); }
    }
    // gulls that keep pace beside the bridge for a while, then fall back
    const y = course.y(s); for (let i = 0; i < place.birds.length; i++) { const b = place.birds[i], ring = i % 3, a = s - AT.lip + 60 + ring * 45 + Math.sin(t * 0.21 + i * 1.7) * 40, side = (i % 2 ? 1 : -1) * (17 + (i * 7) % 26) + Math.sin(t * 0.5 + i * 2.1) * 6, [x, z] = bay.at(a, side); b.yaw = bay.th + Math.cos(t * 0.5 + i * 2.1) * 0.25; b.x = x; b.z = z; b.y = y + 5 + (i * 5) % 15 + Math.sin(t * 0.8 + i) * 1.6; }
    place.flock.visible = s > AT.land + 60;
  };
}
export const uniforms = () => ({ uBoats: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 1e6, 0, 1)) } });

/** The ground of the whole place, drawn on one big disc at sea level: water inside the bay, streets seen from above around it. more: GLSL for a third kind of ground, 'else if (...) { col = ... }' (r1b.js). */
export const BASE = (course, more = '') => { const b = course.axes(AT.lip), f = (n) => { const s = String(+n.toFixed(5)); return /[.e]/.test(s) ? s : s + '.'; }; return /* glsl */`
in vec3 vP; out vec4 o; uniform vec4 uBoats[6]; uniform float uSeaMir; uniform sampler2D uM0, uM1, uM2; uniform vec2 uScreen;
${MIRROR_UV}
float bank(float a, float b) { return 215. + 120. * smoothstep(60., 900., a) + 2600. * smoothstep(1150., 3600., a) + 20. * sin(a * .013 + (b > 0. ? 1.7 : 0.)); }
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec2 w = vP.xz + uWrap.yz, r = w - vec2(${f(b.x)}, ${f(b.z)}); float a = dot(r, vec2(${f(b.sin)}, ${f(-b.cos)})), b = dot(r, vec2(${f(b.cos)}, ${f(b.sin)})), in_ = min(a - 34., bank(a, b) - abs(b)); vec3 col, glow = vec3(0.);
  if (in_ > 0.) {                                                 // water: long swell, short ripples, the lit shore in it
    vec4 n1 = texture(uNoise, w / 31. + uTime * .012), n2 = texture(uNoise, w.yx / 97. - uTime * .006), n3 = texture(uNoise, w / 8. - uTime * .03); float k = exp(-D * .0016); vec2 g = ((n1.ba - .5) * .55 + (n2.ba - .5) * .7 + (n3.ba - .5) * .35 * k) * mix(.22, .5, k);
    vec3 N = normalize(vec3(g.x, 1., g.y)), R = reflect(-V, N); R.y = abs(R.y) + .01; R = normalize(R); float F = .03 + .97 * pow(1. - sat(dot(N, V)), 5.); vec4 cl = cloudAt(R); vec3 sk = mix(skyBase(R), uCloudLit * cl.r * cl.r * 1.6 + uCloudAmb * (.15 + cl.g), cl.b * .8);
    // where no mirror picture exists, the far shore is drawn as long shivering strokes of light
    vec3 e = vec3(R.x, 0., R.z) / max(length(R.xz), .01); float az = atan(e.x, -e.z) * 130., stroke = smoothstep(.62, 1., h11(floor(az))) * smoothstep(.13, .0, R.y) * (.4 + .6 * n3.r) * smoothstep(1900., 900., a);
    vec3 city = mix(vec3(1.4, .72, .3), mix(vec3(.2, .9, 1.4), vec3(1.4, .2, .7), step(.5, h11(floor(az) + 7.))), step(.86, h11(floor(az) + 3.))) * stroke * .75 * (1. - .7 * uDawn);
    vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; vec3 mm = mix(texture(uM1, uv + g * .10).rgb, texture(uM0, mirrorBack(vP, uv) + g * .07).rgb, .4) * 1.1; sk = mix(sk + city, mm, uSeaMir); col = sk * mix(F, 1., .10) + mix(vec3(.004, .012, .030), vec3(.02, .05, .09), uDawn) + uAmb * .02;
    for (int i = 0; i < 6; i++) { vec2 e = vP.xz - uBoats[i].xy; if (dot(e, e) > 26000.) continue; vec2 d = uBoats[i].zw; float al = -dot(e, d), ac = abs(dot(e, vec2(-d.y, d.x))); if (al < 0. || al > 150.) continue; float t = al / 150., w1 = 1.5 + al * .20, foam = smoothstep(2.2 + t * 3., 0., abs(ac - w1)) * .9 + smoothstep(3. + t * 5., 0., ac) * .7; col += (uAmb * .5 + uSunCol * .12 + vec3(.25, .30, .38)) * foam * (1. - t) * (1. - t) * smoothstep(.25, .7, n3.r) * .55; }
    float sp = max(dot(R, uSun), 0.), glint = smoothstep(.72, .95, texture(uNoise, w / 5. + uTime * .05).r + n3.r * .35); col += uSunCol * (pow(sp, 900.) * 5. + pow(sp, 90.) * .16 + pow(sp, 26.) * glint * .32 * smoothstep(900., 120., D));                            // the road of the sun on the sea
  } ${more} else {                                                 // town floor seen from above: streets as threads of light, traffic as moving beads
    vec2 q = vec2(a, b) / 46., f = fract(q), id = floor(q), w = abs(f - .5); float st = max(smoothstep(.44, .47, w.x), smoothstep(.44, .47, w.y)); vec3 bc = vec3(0.);
    { float x = w.y > w.x ? b : a, ln = w.y > w.x ? id.x : id.y, t = fract((w.y > w.x ? q.x : q.y) * 2.6 + (h11(ln) > .5 ? 1. : -1.) * uTime * .25 + h11(ln * 3.)), c = smoothstep(.09, .02, abs(t - .5)); bc = (h11(ln + floor(t)) > .5 ? vec3(2.2, 1.9, 1.5) : vec3(2., .15, .1)) * c * st; }
    vec3 zone = mix(vec3(.10, .55, .75), vec3(.8, .16, .55), smoothstep(.35, .65, texture(uNoise, vP.xz / 900.).r)); vec4 n = texture(uNoise, vP.xz / 60.); col = vec3(.02, .022, .03) * (uAmb * 1.2);
    float up_ = smoothstep(150., 900., D); glow = (zone * .5 + vec3(.9, .45, .14) * .7) * st * (.5 + n.r) * mix(.22, 1., up_) + bc * mix(.6, 1.1, up_) + zone * .03 + vec3(1.1, .6, .25) * smoothstep(.72, .80, h21(floor(vP.xz / 5.))) * .10 * up_ * (1. - st); glow *= 1. - .75 * uDawn; glow += vec3(2.4, 1.2, .45) * smoothstep(2.6, 0., abs(in_ + 5.)) * smoothstep(.12, .0, abs(fract((a + b) / 21.) - .5) - .04) * 2.2 * (1. - .7 * uDawn);
  }
  col = haze(col, glow, vP); o = vec4(sane(col), 1.);
}`; };
