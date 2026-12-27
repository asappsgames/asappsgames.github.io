// r4b, the second side of Storm coast: the same bay, driven home. It starts by moonlight between the ribs of the old ship, climbs the island into the storm, leaps over the gap where the wind has torn the hanging bridge,
// runs down past the lighthouse and through the eye of a waterspout on the causeway, then gallery, old mole and sea wall with the waves coming from the right in the first light,
// through the village and out on the long pier, where the fishing fleet sails into the sun beside you.
//   r4b/shape.js numbers     r4b/live.js waves, spout, wind     r4b/spout.js the waterspout     r4b/sounds.js     everything else is r4's own (r4.js and roads/r4/)
// Metres here are the old ones (village 0, tidal road 5500) and fall while the car drives; m() turns them into metres of this race.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, lin, rng } from '../util.js';
import { backwards } from '../course.js';
import { MIRROR_UV } from '../shaders.js';
import * as storm from './r4.js';
import { buildLand } from './r4/land.js';
import { buildSea, JETS } from './r4/sea.js';
import { buildLamp } from './r4/lamp.js';
import { NOW, since, gust } from './r4/live.js';
import { LIGHT } from './r4/shape.js';
import { FROM, TO, AT, CUT, forward, m } from './r4b/shape.js';
import { BREAKERS, live, slow, pools } from './r4b/live.js';
import { buildSpout } from './r4b/spout.js';

const C = { lamp: lin('#ffc27a'), amber: lin('#ff9a3a'), red: lin('#ff4a28'), white: lin('#e8f0ff'), one: new V3(1, 1, 1) }, PIERS = [AT.bridge + 10, 3995, 4325, AT.bridgeEnd], OUT = TO - 100, SHIP = AT.start - 26, GATE = AT.start - 52;
const LAND = { end: -444, box: [-2250, -5760, 172, 206] };

// ------------------------------------------------------------------ light
const old = storm.road.light.looks, dark = old[0], under = old[1];
const moon = {                                                   // before the storm: silver on the wet sand
  uSkyTop: lin('#050c22', 0.75), uSkyMid: lin('#12264e', 0.85), uSkyHor: lin('#3f6a92', 0.80), uSkySun: lin('#a8c4e8', 0.85), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.80, 0.95, 1.20), uCloudAmb: lin('#2c4478', 0.42),
  uHazeA: lin('#2c5078', 0.55), uHazeB: lin('#34508a', 0.52), uAmb: lin('#4a6cac', 0.72), density: 0.00042, height: 60, far: 0.75,
};
const crack = { ...under, uSkyMid: lin('#1c2c48', 0.9), uSkyHor: lin('#4a5a7c', 0.95), uSkySun: lin('#ff8a6a', 0.95), uCloudLit: new V3(1.15, 0.46, 0.44), uCloudAmb: lin('#3c4a74', 0.55), uHazeA: lin('#3a4c6c', 0.80), uHazeB: lin('#54486c', 0.76), uAmb: lin('#4c5e8a', 0.95), density: 0.00070, height: 150, far: 0.75 };      // the first red under the edge of the clouds
const rose = {
  uSkyTop: lin('#22345e', 0.88), uSkyMid: lin('#5a648e', 0.98), uSkyHor: lin('#c88e96', 1.0), uSkySun: lin('#ff9458', 1.5), uSunCol: new V3(1.6, 0.60, 0.26), uCloudLit: new V3(3.0, 1.12, 0.72), uCloudAmb: lin('#58608e', 0.58),
  uHazeA: lin('#94748a', 0.90), uHazeB: lin('#7a7096', 0.86), uAmb: lin('#727ea8', 0.95), density: 0.00055, height: 170, far: 0.92,
};
const gold = {
  uSkyTop: lin('#2f66a6', 1.0), uSkyMid: lin('#86a6c8', 1.08), uSkyHor: lin('#f0bc94', 1.10), uSkySun: lin('#ffb660', 2.0), uSunCol: new V3(5.4, 2.8, 1.08), uCloudLit: new V3(3.6, 1.75, 0.92), uCloudAmb: lin('#6a78a4', 0.64),
  uHazeA: lin('#dca688', 1.0), uHazeB: lin('#b89ca6', 0.95), uAmb: lin('#8c9cc4', 1.0), density: 0.00034, height: 170, far: 1,
};

// ------------------------------------------------------------------ walls: those of r4, with a hole in the bridge, and the pier
const PIER = [[0, -0.2, 27], [0.04, 0.26, 27], [0.13, 0.33, 27], [1.15, 0.33, 27], [1.3, 0.20, 27], [2.1, -1.3, 27], [3.0, -3.4, 0]], ARROWS = [[0.55, 1.20, 21], [0.55, 2.04, 0]], RED = (mole) => (mole ? [[0.02, 0.30, 28], [0.03, 0.41, 28], [0.12, 0.42, 0]] : [[0.02, 0.48, 28], [0.03, 0.60, 28], [0.12, 0.62, 0]]);
const boards = [[960, 1080, -1], [1112, 1318, 1], [1370, 1470, -1], [1506, 1652, 1], [3042, 3154, -1], [3198, 3352, 1], [3392, 3504, -1], [5110, 5390, -1]];
const sides = [
  ...storm.road.sides.filter((r) => r.profile[0][2] !== 28 && !(r.profile[0][2] === 21) && r.from < 5400).flatMap((r) => (r.from === AT.bridge && r.to > AT.bridgeEnd ? [{ ...r, to: AT.land }, { ...r, from: AT.lip }] : [r.from === -416 ? { ...r, from: AT.pier } : r])),
  { from: 5460, to: TO - 20, step: 6, profile: storm.road.sides.find((r) => r.from === 5460).profile }, { from: FROM + 6, to: AT.pier, step: 7, profile: PIER },
  ...boards.map(([a, b, side]) => ({ from: a, to: b, step: 4, profile: ARROWS, side })), ...BREAKERS.map((b) => ({ from: b.s - b.half - 14, to: b.s + b.half + 24, step: 3.2, profile: RED(b.mole), side: -1 })),
];
const plain = { ...storm.road, ...forward, jump: { lip: AT.land, land: AT.lip, touch: AT.lip + 20, rise: 0.1, sharp: [3950, 4370] }, asphalt: [[FROM + 6, AT.land], [AT.lip, TO - 20]], sides, facing: [[0, 1.4]] };

export const road = backwards(plain, {
  id: 'r4b', seed: 40512, props: ['r4/storm.bin', 'r4/pier.bin'], sounds: ['r4', 'r4b'], start: m(AT.start), finish: m(AT.finish), loop: { at: m(-2700), length: 168 }, pools, live, slow, bed: 'storm-bed', music: 'music-r4b',
  jump: { lip: m(AT.lip), land: m(AT.land), touch: m(AT.touch), rise: 0.15 }, facing: [[m(TO), 1.4], [m(400), 1.4], [m(330), 3.4]], studsTo: -1e6, windows: [9e5, 9e5], show: { s: m(5420), lat: 0.4 }, attract: { s: m(5500), lat: 0 },
  ranges: { ...storm.road.ranges, sloopA: 1500, sloopB: 1500, wallA: 540, wallB: 540, wallC: 540, wallD: 540, stepsA: 280, stepsB: 280, pine: 300, gorse: 220, hang: 700, beacon: 2200 },
  light: {
    looks: [moon, dark, under, crack, rose, gold], keys: [[m(5380), 0], [m(4780), 1], [m(3620), 1], [m(3100), 1.35], [m(2240), 2], [m(1760), 2.3], [m(1560), 3], [m(1000), 3.4], [m(420), 4], [m(-60), 4.7], [m(-440), 5]],
    night: [m(2230), m(1800)], dawn: [m(1100), m(-150)], moon: { heading: Math.PI, up: 0.115 }, sun: { side: 0, height: [[m(640), -0.05], [m(420), -0.006], [m(120), 0.016], [m(-300), 0.044], [m(-470), 0.052]], rise: 0.034 },
    rain: [[m(5250), 0], [m(4900), 0.5], [m(4640), 1], [m(2236), 1], [m(2222), 0.05], [m(1712), 0.05], [m(1696), 0.9], [m(1000), 0.5], [m(500), 0]], wet: [[0, 1]],
    exposure: [[m(5500), 1.55], [m(4700), 1.6], [m(2250), 1.6], [m(2215), 1.45], [m(1730), 1.42], [m(1690), 1.5], [m(1000), 1.32], [m(420), 1.10], [m(-100), 0.98], [m(-470), 0.92]], warm: [[m(1700), 0], [m(400), 0.15]],
  },
});

// ------------------------------------------------------------------ what stands where
let land = null;
export function build(P) {
  land = storm.build(P, { land: LAND, gate: [GATE, Math.PI], breakers: BREAKERS, back: true, gap: [AT.land, AT.lip], to: OUT, wreck: SHIP });
  const { course, r } = P, on = P.on.bind(P), light = P.light.bind(P), halo = P.halo.bind(P), hw = (s) => course.hw(s), y = (s) => course.y(s);

  // --- the torn bridge: one great rope still holds, its hangers swing free; the other has snapped and hangs from both towers. The deck hangs down from its edges
  { const rope = lin('#c8a070', 7), [a, b] = [PIERS[1], PIERS[2]], H = 21.5, top = (s) => lerp(y(a), y(b), (s - a) / (b - a)) + H, up = (s) => { const t = (s - a) / (b - a) * 2 - 1; return lerp(y(4160) - 7, top(s), t * t) - y(s); }, n = 26;
    for (let k = 0; k < n; k++) { const s0 = lerp(a, b, k / n), s1 = lerp(a, b, (k + 1) / n); P.wire([s0, -9, up(s0)], [s1, -9, up(s1)], 0, 0.21, rope, 1); P.wire([s0, -8.9, up(s0) + 0.55], [s1, -8.9, up(s1) + 0.55], 0, 0.12, rope, 1); }
    for (let s = a + 8, k = 0; s < b - 6; s += 6.4, k++) { const len = 5 + r() * 13, w = r() * 2.4 - 1.2; P.wire([s, -9, up(s)], [s + w, -9 + r() * 1.6 - 0.5, up(s) - len], 0, 0.042, rope, 2); if (k % 4 === 1) { on('bulb', s + w, -9, up(s) - len, { street: -1, col: C.lamp }); halo(s + w, -9, up(s) - len - 0.6, C.lamp, 1.7, 0.30); } }
    for (const [s, dir] of [[a, 1], [b, -1]]) { let q = [s, 9, H]; for (const [d, lat, h] of [[3, 9.3, 14], [5, 9.8, 5], [6, 10.2, -6], [5, 10.6, -17], [7, 10.9, -27]]) { const p = [s + d * dir, lat, h]; P.wire(q, p, 0.3, 0.20, rope, 2); q = p; } for (let k = 0; k < 6; k++) P.wire([s + dir * (3 + k * 0.6), 9.5, 12 - k * 4], [s + dir * (6 + k * 2 + r() * 2), 9 + r() * 3, 5 - k * 5], 0.4, 0.042, rope, 2); }
    for (const [s, yaw] of [[AT.lip - 0.4, Math.PI], [AT.land + 0.4, 0]]) { on('hang', s, 0, -0.15, { yaw, col: C.one, street: 0.2, r: 30 }); for (const sd of [-1, 1]) { halo(s, sd * 7.9, 1.5, C.red, 1.5, 0.5); on('bulb', s, sd * 7.9, 2.0, { street: -1, col: C.lamp }); light(s, sd * 7.6, 1.5, C.red, 3.2, 1.0, 0.8); } } }

  { const s = CUT.to + 1, lat = -(hw(s) + CUT.gap / 2); on('cutend', s, lat, 0, { col: C.amber, street: 1, yaw: Math.PI }); light(s, lat + 0.2, 0.9, C.amber, 2.6, 1, 1); }                                                                        // the blunt end of the wall between road and mole, seen from this side

  // --- the pier: stones, a lamp every 28 m, everything the same every 168 m, so the last stretch can repeat for ever
  for (let s = AT.pier - 8, i = 0; s > FROM + 40; s -= 14, i++) for (const sd of [-1, 1]) { const u = ((i % 12) * 0.618 + (sd > 0 ? 0.31 : 0)) % 1; on(u < 0.5 ? 'stepsA' : 'stepsB', s, sd * (hw(s) + 2.6), -2.0, { yaw: sd > 0 ? 0 : Math.PI, dir: sd, col: C.one, sy: 0.36 + 0.12 * u, sx: 0.85, sz: 1.25, street: 0.3 }); }
  for (let s = AT.pier - 20, i = 0; s > FROM + 40; s -= 28, i++) for (const sd of [-1, 1]) { on('walllamp', s, sd * (hw(s) + 0.6), 0.32, { col: C.lamp, dir: sd, street: 0.5, sx: 1.4, sy: 1.5, sz: 1.4 }); light(s, sd * (hw(s) + 0.2), 1.0, C.lamp, 2.0, 0.6, 0.4); halo(s, sd * (hw(s) + 0.6), 1.15, C.lamp, 1.1, 0.24); if (i % 6 === (sd > 0 ? 2 : 5)) on('gearA', s - 9, sd * (hw(s) + 0.95), 0.32, { yaw: Math.PI / 2, col: C.one, sx: 0.7, sy: 0.8, sz: 0.7 }); }
  { // the finish: the two harbour lights, a string of festival lamps between them
    const s = AT.finish, lamps = [lin('#2fe0b4'), C.red]; [-1, 1].forEach((sd, i) => { const a = course.row(s, {}), lat = sd * (hw(s) + 7.4); P.add('beacon', { x: a.x + Math.cos(a.th) * lat, z: a.z + Math.sin(a.th) * lat, y: 0.7, yaw: a.th, base: a.y, s, lat, col: C.one, street: 0.3, sx: 1.25, sy: 1.25, sz: 1.25, r: 20 }); halo(s, lat, 10.6, lamps[i], 5.5, 0.5); light(s, sd * (hw(s) - 0.4), 6, lamps[i], 6, 1.4, 5); });
    for (const [d, h, sag] of [[-1.5, 10.4, 1.5], [1.5, 9.2, 1.9]]) { const at = P.wire([s + d, -(hw(s) + 6), h], [s + d, hw(s) + 6, h], sag, 0.02, C.white, 10), five = [C.red, C.amber, lin('#2fe0b4'), lin('#ffd9a0'), lin('#4a9cff')]; for (let k = 1; k < 20; k++) { const q = at(k / 20), c = five[k % 5]; on('glow', q.s, q.lat, q.h, { col: c, street: -1, sx: 1.5, sy: 1.5, sz: 1.5 }); if (k % 2) halo(q.s, q.lat, q.h - 0.35, c, 0.9, 0.2); } } light(s, 0, 8, lin('#ffd9a0'), 9, 2, 16, 2); }

  // --- the fleet that leaves with you: alive() moves them
  const paint = [lin('#2f6f86'), lin('#8a3a2c'), lin('#3f6b46'), lin('#d8cfc0'), lin('#4a4f7a')]; for (let i = 0; i < 20; i++) P.add(i % 5 === 2 || i % 5 === 4 ? 'sloopB' : 'sloopA', { x: 0, y: 0, z: 0, base: 0, s: -200 - i * 90, lat: 30, street: 0, col: paint[i % 5], fleet: i, sx: 1.25 + (i % 3) * 0.10, sy: 1.25 + ((i * 7) % 5) * 0.06, sz: 1.25 + (i % 3) * 0.10 });
}

// ------------------------------------------------------------------ shaders: those of r4. Metres and sides reach them turned round, so their lists (planks, waves) stay the old ones
const T = (FROM + TO).toFixed(1), glsl = (s) => { if (!s) throw new Error('r4b: shader text of r4 has changed'); return s; }, swap = (code, a, b) => glsl(code.includes(a) && code.replaceAll(a, b));
export const SURFACE = swap(storm.SURFACE, 'void surface(', 'void first(') + `\nvoid surface(vec2 q, float s, float l, float hw, float D, vec4 n0, vec4 n1, vec4 n2, vec4 n3, inout vec3 alb, inout float pud, inout float mk, inout vec2 g) { first(q, ${T} - s, -l, hw, D, n0, n1, n2, n3, alb, pud, mk, g); }`;
export const SIDE = swap(storm.SIDE, 'void sideMore(', 'void first(') + `\nvoid sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g) { first(m, m == 21 ? s : ${T} - s, -l, h, v, V, N, D, n, n2, G, alb, g); }`;
export const PROP = storm.PROP;
/** The rainbow of r4 is a moonbow here: pale, opposite the moon, in front of the storm. */
export const SKY = swap(storm.SKY, 'c += (bow * .50 + bow2 * .09', 'bow = mix(bow, vec3(dot(bow, vec3(.34)) * vec3(.80, .92, 1.15)), .62); c += (bow * .62 + bow2 * .03');
const back = `vec3 lampsAt(float s, float l) { return groundAt(${T} - s, -l); }\n`;
const edit = (name, code) => {
  if (name === 'lip' || name === 'jet') return back + swap(code, 'groundAt(uBreak', 'lampsAt(uBreak'); if (name === 'lip water') return swap(code, 'col = haze(col, vec3(0.), vP);', 'col += vec3(.75, .70, .66) * uSunCol * (.05 + .55 * pow(sat(dot(-V, uSun)), 4.)) * (.3 + 1.1 * n3.r) + mix(uSkyHor, uSkySun, .5) * uDawn * .10 * (.3 + n2.r); col = haze(col * mix(vec3(1.), vec3(1.18, .90, .80), uDawn), vec3(0.), vP);'); if (name !== 'water') return code;                       // the low sun shines through a falling wave
 
  // the calm sea beside the pier holds the boats, the pier's lamps and the whole sky
  return swap(swap(code, 'uniform float uRoadMir;', `uniform float uRoadMir, uCalm;\n${MIRROR_UV}`), '  col = haze(col, vec3(0.), vP);', `  if (uCalm > .01) {
    vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; vec2 sh = (N.xz + (n3.ba - .5) * .20) * vec2(.09, .20) / (1. + D * .012); vec3 mir = texture(uM0, mirrorBack(vP, uv) + sh).rgb * .75 + texture(uM1, uv + sh * 1.6).rgb * .25; float c = uCalm * smoothstep(1500., 500., D) * (1. - foam), f2 = .06 + .94 * pow(1. - sat(V.y), 4.4);
    vec3 r2 = reflect(-V, normalize(vec3(N.x * .5, 1., N.z * .5))); float sp = max(dot(r2, uSun), 0.); col = mix(col, mir * f2 + vec3(.006, .030, .038) * (uAmb * 1.5 + uSunCol * .12) * (1. - f2) + uSunCol * (pow(sp, 900.) * 2.2 + pow(sp, 90.) * .16) * (.4 + 1.2 * n3.r), c);
  }
  col = haze(col, vec3(0.), vP);`);
};

export const uniforms = () => ({ ...storm.uniforms(), uBreak: { value: BREAKERS.map((b) => new THREE.Vector4(b.s, b.half, b.lat + b.wide / 2, 3)) }, uCalm: { value: 0 } });
export function more(place, tools) {
  const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor }, t = { ...tools, ADD: { ...blend, blendDst: THREE.OneFactor }, OVER: { ...blend, blendDst: THREE.OneMinusSrcAlphaFactor }, long: (mesh, reach) => tools.long(turned(mesh), reach) }, here = { course: place.plain, landscape: land };
  for (const k of ['wallA', 'wallB', 'wallC', 'wallD']) place.kits.by[k].farFrom = 84;                                                                   // on the headland rock stands on both sides
  buildLand(here, t); place.water = buildSea(here, t, { breakers: BREAKERS, wave: false, edit, back: true }); place.lamp = buildLamp(here, t, land.light); place.spout = buildSpout(place, t);
}
/** A long mesh is drawn from row to row; its rows count in old metres and have to grow in the new ones. */
function turned(o) {
  const { rows, g } = o, I = g.index.array, n = rows.length, out = [], J = new I.constructor(I.length); let k = 0; for (let i = n - 1; i >= 0; i--) { out.push([m(rows[i][0]), k]); const a = rows[i][1], b = i + 1 < n ? rows[i + 1][1] : I.length; J.set(I.subarray(a, b), k); k += b - a; } g.setIndex(new THREE.BufferAttribute(J, 1)); return { ...o, rows: out };
}

/** Lightning on the way: metre, where it strikes seen from the car (radians, right is +), how far away, strength. */
const STRIKES = [[5470, 0.42, 2600, 0.7], [5180, -0.30, 2300, 0.8], [4930, -0.42, 2000, 0.9], [4720, 0.16, 1900, 1.0], [4560, -0.20, 1700, 0.9], [4330, 0.10, 1300, 1.3], [4120, -0.24, 1500, 1.0], [3900, 0.22, 1800, 0.8], [3640, -0.18, 1700, 0.9], [3400, 0.40, 1500, 1.0], [3120, 0.14, 1600, 0.9], [2900, 0.30, 1200, 1.1], [2735, 0.05, 900, 1.2], [2480, -0.20, 1600, 0.8], [2160, 0.60, 1300, 1.1], [1960, 0.52, 1500, 0.9], [1790, 0.40, 1500, 0.8], [1520, 0.34, 2200, 0.7], [1040, 0.55, 2700, 0.45]];
const beat = (t) => (t < 0 || t > 1.1 ? 0 : Math.exp(-t * 9) + (t > 0.17 ? 0.8 * Math.exp(-(t - 0.17) * 5) : 0));

/** Returns move(t, h, s): t clock, h seconds passed, s old metre of the car. */
export function alive(place) {
  const { kits, U, light, water: W, lamp: Lh, spout } = place, course = place.plain, r = rng(19), L = light.U, say = (n, o) => place.say?.(n, o), loop = (n, v, k) => place.loop?.(n, v, k), { fishboat, buoy } = kits.by, p = new V3(), a = {}, jets = W.uJet.value, jetD = W.uJetD.value, first = BREAKERS.length; let steps = NOW.n, lastS = 1e5, bolt = -9, boltK = 1, next = 5, at = 0;
  const age = new Float32Array(JETS).fill(-9), wait = new Float32Array(JETS).map((_, i) => i * 0.23), swayed = fishboat.items.map((q) => ({ y: q.y, yaw: q.yaw, d: r() * 6 })), done = new Set();
  const way = (i) => (i % 3 === 2 ? 60 + r() * 110 : 9 + r() * 24);                                                                                         // two of three sail close to the pier
  const fleet = ['sloopA', 'sloopB'].flatMap((k) => kits.by[k].items.map((q) => ({ q, K: kits.by[k], i: kits.by[k].items.indexOf(q), m: 330 - q.fleet * 54 - r() * 30, side: q.fleet % 2 ? 1 : -1, lat: way(q.fleet), v: 5 + r() * 3.5, d: r() * 6, k: 1, size: [q.sx, q.sy, q.sz] })));
  for (let i = 0; i < 20; i++) place.birds.push({ x: 0, y: 0, z: 0, yaw: 0, size: 0.8 + 0.5 * ((i * 0.37) % 1), phase: (i * 0.618) % 1 });
  const strike = (t, from, bearing, far, k) => { const q = course.row(from, a), th = q.th + Math.PI + bearing; U.uStrike.value.set(q.x + Math.sin(th) * far, q.z - Math.cos(th) * far, 0, r() * 5); bolt = t; boltK = k; say(far < 1250 ? 'storm-thunder' : r() < 0.5 ? 'storm-rumble' : 'storm-thunder', { volume: clamp(1.1 - far / 2600, 0.25, 0.95) * k * 0.8, delay: 0.12 + far / 2600, rate: 0.9 + r() * 0.2, pan: clamp(bearing, -0.6, 0.6) }); if (far < 1250) place.kick?.(0.25 * k); };
  const jetAt = (i, x, y, z, dx, dz, half, k) => { jets[i].set(x, y, z, 0); jetD[i].set(dx, dz, half, k); age[i] = 0; }, jet = (i, s, lat, up, half, k, side) => { const q = course.row(s, a); jetAt(i, q.x + Math.cos(q.th) * lat, up, q.z + Math.sin(q.th) * lat, Math.sin(q.th) * side, -Math.cos(q.th) * side, half, k); };
  const once = (name, s, from, f) => { if (s < from && s > from - 60 && !done.has(name)) { done.add(name); f(); } };

  return (t, h, s) => {
    const racing = NOW.n !== steps, now = racing ? NOW.t : t; steps = NOW.n; const calm = place.calm ? 0.25 : 1, rough = sstep(5420, 4960, s) * sstep(-120, 900, s), jump = s - lastS;
    if (s > AT.start - 30) done.clear(); if (jump > 100 && jump < 260 && s < AT.finish) for (const b of fleet) b.m += jump;                      // the endless last stretch went back by one length
    // --- lightning
    if (racing) { for (const [q, b, far, k] of STRIKES) if (lastS > q && s <= q && q - s < 30) strike(t, q, b, far, k); } else if (s > 2300 && t > next) { next = t + 6 + r() * 7; strike(t, s, (r() - 0.5) * 1.1, 2300 + r() * 700, 0.5 + r() * 0.35); } lastS = s;
    const b = beat(t - bolt) * boltK * calm; U.uStrike.value.z = b; L.uAmb.value.x += b * 0.13; L.uAmb.value.y += b * 0.17; L.uAmb.value.z += b * 0.28;
    // --- the lighthouse; its lamp goes out in the morning
    const turn = (t * 0.34) % (Math.PI * 2), beam = 1 - 0.92 * sstep(1300, 500, s); U.uHouse.value.set(land.light.x, land.light.z, turn, beam); course.place(s, 0, 1, p); const hit = Lh.pose(turn, beam, p); L.uAmb.value.x += hit * 0.34; L.uAmb.value.y += hit * 0.28; L.uAmb.value.z += hit * 0.18;
    // --- moonbow, storm, tide, calm sea
    U.uShow.value.set(0.26 * sstep(5000, 4720, s) * sstep(3560, 3900, s), rough, sstep(4560, 4800, s)); U.uCalm.value = sstep(300, -250, s);
    // --- waves over the road
    for (let i = 0; i < first; i++) {
      const d = since(i, now, BREAKERS), q = BREAKERS[i], near = Math.abs(q.s - s) < 420; U.uBreak.value[i].w = near ? d : 9; U.uWarn.value[i] = d > -2.2 && d < 1.3 ? 1 : 0; W.uLip.value[i].w = near ? d : -9; if (near) { const l = W.uLip.value[i], e = W.uLipD.value[i]; jets[i].set(l.x, l.y - 1.2, l.z, d); jetD[i].set(e.x, e.y, e.z, 1.15); } else jets[i].w = -9;
      if (near && d >= 0 && d - h < 0 && h > 0) say('storm-breaker', { volume: clamp(1 - Math.abs(q.s - s) / 260, 0.1, 0.95), rate: 0.92 + r() * 0.16, pan: 0.4 });
    }
    W.near(s);
    // --- the waterspout, spray round its foot
    spout.pose(s, t); const dist = Math.abs(s - AT.spout), close = dist < 700 && spout.mesh.visible;
    for (let i = first; i < JETS; i++) {
      if (age[i] >= 0) { age[i] += h; jets[i].w = age[i]; if (age[i] > (close ? 1.5 : 2.7)) { age[i] = -9; jets[i].w = -9; wait[i] = close ? 0.02 : r() * 1.1 * (1.2 - rough * 0.4); } continue; } wait[i] -= h; if (wait[i] > 0 || rough < 0.05) continue;
      if (close && i % 4 !== 3) { const q = r() * 6.283, R = 10 + r() * 6; jetAt(i, spout.x + Math.cos(q) * R, 0.2, spout.z + Math.sin(q) * R, -Math.sin(q), Math.cos(q), 6, 0.42 + r() * 0.4); } else if (s < 2440 && s > 360) { const q = s - 14 - r() * r() * 190; if (q < 350) continue; const e = course.edge(q, -1), hh = course.y(q); jet(i, q, -(e + (hh > 9 ? 9 : 4) + r() * 7), Math.max(0, hh - 9), 6 + r() * 9, (hh > 9 ? 1.05 : 0.55) + r() * 0.5, 1); }
      else if (s > 2440 && s < 3060) { const q = s - 14 - r() * 150, sd = r() < 0.5 ? -1 : 1; jet(i, Math.max(q, 2460), sd * (14 + r() * 5), 0, 6 + r() * 6, 0.45 + r() * 0.45, -sd); } else if (s > 3600 && s < 4640) { if (gust(now, s) > 0.12) { const q = s - 10 - r() * 60; if (q > AT.land - 6 && q < AT.lip + 6) continue; jet(i, q, 10 + r() * 3, course.y(q) - 2.2, 12, 0.42 + r() * 0.2, -1); wait[i] = 0; } else wait[i] = 0.15; } else wait[i] = 0.5;
    }
    // --- sounds of one stretch each
    if (racing) {
      const v = NOW.race?.me.v || 0, air = NOW.race?.me.air, deck = sstep(AT.bridgeEnd, AT.bridgeEnd - 14, s) * sstep(AT.bridge, AT.bridge + 14, s) * (air ? 0 : 1), g = gust(now, s);
      loop('storm-planks', deck * clamp(v / 80, 0, 1) * 0.5, 0.6 + v * 0.006); loop('storm-wind', Math.max(sstep(AT.bridgeEnd, AT.bridgeEnd - 14, s) * sstep(AT.bridge, AT.bridge + 14, s) * (0.18 + 0.5 * g), air ? 0.6 : 0), air ? 1.15 : 0.9 + 0.2 * g); loop('spout-roar', dist < 520 ? 0.85 * (1 - dist / 520) ** 1.6 : 0, 1); loop('pier-bed', 0.5 * sstep(150, -350, s), 1);
      if (s > AT.finish) { once('horn', s, 5380, () => say('storm-horn', { volume: 0.45 })); once('torn', s, 4590, () => say('bridge-torn', { volume: 0.7 })); once('spout', s, AT.spout + 42, () => { say('spout-through', { volume: 0.95 }); place.kick?.(0.9); }); once('out', s, AT.spout - 16, () => place.kick?.(0.7)); once('wave', s, 2790, () => place.hint?.('wave')); once('wave2', s, 2480, () => place.hintDone?.('wave')); once('gulls', s, 260, () => say('storm-gulls', { volume: 0.5 })); once('bells', s, 40, () => say('fleet-bells', { volume: 0.6 })); }
    } else { loop('spout-roar', 0, 1); if (s > AT.finish) loop('pier-bed', 0, 1); }
    // --- what floats
    if (s < 3000) for (let i = 0; i < buoy.n; i++) { const q = buoy.items[i]; q.y = Math.sin(t * 0.95 + q.d) * 1.5 * lerp(0.3, 1, rough) + Math.sin(t * 1.7 + q.d * 3) * 0.4 + 0.7; q.yaw = Math.sin(t * 0.6 + q.d) * 0.5; kits.write(buoy, i); }
    if (s < 900) for (let i = 0; i < swayed.length; i++) { const q = fishboat.items[i], w = swayed[i]; if (q.tip) continue; q.y = w.y + Math.sin(t * 1.1 + w.d) * 0.14 + Math.sin(t * 0.7 + w.d * 2) * 0.10; q.yaw = w.yaw + Math.sin(t * 0.5 + w.d) * 0.05; kits.write(fishboat, i); }
    if (s < 1500 || at < 2) { at++; for (const b of fleet) { // the fleet: under sail in one direction with the car; whoever has fallen behind is met again further out
      b.m -= b.v * h; if (b.m > s + 150 && s < 100) { b.m = s - 940 - r() * 70; b.lat = way(b.q.fleet); b.k = 0; } b.k = Math.min(1, b.k + h / 5); const side = b.m > AT.pier - 70 ? -1 : b.side, q = course.row(b.m, a), lat = side * (course.hw(b.m) + (b.m > AT.pier ? 26 : 6) + b.lat) + Math.sin(t * 0.11 + b.d) * 3, o = b.q;
      o.x = q.x + Math.cos(q.th) * lat; o.z = q.z + Math.sin(q.th) * lat; o.y = Math.sin(t * 1.0 + b.d) * 0.16 + Math.sin(t * 0.63 + b.d * 2) * 0.12; o.yaw = q.th + Math.PI + Math.sin(t * 0.21 + b.d) * 0.10; o.s = b.m; o.lat = clamp(lat, -16, 16); const k = 0.05 + 0.95 * b.k; o.sx = b.size[0] * k; o.sy = b.size[1] * k; o.sz = b.size[2] * k; kits.write(b.K, b.i); } }
    place.flock.visible = s < 520; if (place.flock.visible) for (let i = 0; i < place.birds.length; i++) { const q = place.birds[i], e = s - 46 - (i % 4) * 26 - Math.sin(t * 0.17 + i * 1.7) * 30, lat = (i % 2 ? 1 : -1) * (15 + (i * 7) % 34) + Math.sin(t * 0.43 + i * 2.1) * 8; course.place(e, 0, 0, p); const th = course.th(e) + Math.PI; q.x = p.x + Math.cos(th) * lat; q.z = p.z + Math.sin(th) * lat; q.y = p.y + 6 + (i * 5) % 17 + Math.sin(t * 0.8 + i) * 1.8; q.yaw = th + Math.cos(t * 0.43 + i * 2.1) * 0.35; }
  };
}
export { CUT, LIGHT };
