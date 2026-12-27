// r9b, the second side of Launch site: "Homecoming". The rocket of r9 is gone; now everything that went up comes home while we drive back into the town: falling stars over the misty coast, the booster that lands on its ship while we fly over it,
// a dark hall whose lamps go on with us, the capsule that burns across the sky over the salt in the first rose light, the town in gold, and a parachute as wide as a church that has sunk onto the road before the finish: one drives through its silk into the sun.
//   r9b/shape.js numbers     r9b/home.js booster, capsule, falling stars     r9b/silk.js parachutes     r9b/plan.js what is left of r9's things and what is new     everything else is r9's own (r9.js and roads/r9/)
// Metres here are the old ones (town 0, pad 5080) and fall while the car drives; m() turns them into metres of this race. The things of r9 keep their old metres to the end; only the lamps on the road are looked up turned round (lampsAt).
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, damp, lin, glf } from '../util.js';
import { MIRROR_UV } from '../shaders.js';
import { backwards } from '../course.js';
import * as launch from './r9.js';
import * as LOOK from './r9/look.js';
import { RANGES } from './r9/plan.js';
import { floor } from './r9/land.js';
import { Dishes } from './r9/big.js';
import { Life } from './r9/life.js';
import { SAUCER } from './r9/plan.js';
import { fill } from './r9b/plan.js';
import { Home, TOUCH } from './r9b/home.js';
import { AT, CUT, FROM, TO, T, STEP, PACE, POOLS, forward, live, slow, look, m } from './r9b/shape.js';

const none = new V3(0, 0, 0), W = { kerb: [[0.0, -0.05, 22], [0.02, 0.40, 22], [0.28, 0.44, 22], [0.32, -0.6, 22]], wall: launch.road.sides.find((q) => q.from === AT.trench - 2).profile, walk: launch.road.sides[0].profile, rail: [[0.0, -0.05, 22], [0.02, 0.22, 22], [0.5, 0.24, 22], [0.52, -1.7, 22]], bar: launch.road.sides.at(-1).profile };
// ------------------------------------------------------------------ light: a clear night with mist on the ground, then the salt in a rose dawn, the town in the first gold
const mist = { uSkyTop: lin('#050d2a', 0.8), uSkyMid: lin('#0e2450', 0.9), uSkyHor: lin('#2c5a7c', 0.95), uSkySun: lin('#406488', 1.0), uSunCol: none, uCloudLit: new V3(0.24, 0.34, 0.50), uCloudAmb: lin('#26345e', 0.30), uHazeA: lin('#3c6c8c', 0.62), uHazeB: lin('#4a5890', 0.58), uAmb: lin('#4c6ea8', 0.80), density: 0.0130, height: 7, far: 0.45 };
const deep = { ...mist, uAmb: lin('#50587c', 0.80), uHazeA: lin('#54444e', 0.56), uHazeB: lin('#443c5c', 0.54), density: 0.0026, height: 60, far: 0.4 };
const coast = { ...mist, density: 0.0016, height: 40, far: 0.7, uSkyHor: lin('#386a88', 1.0) };
const hall = { ...coast, uAmb: lin('#6c7c94', 0.72), uHazeA: lin('#566478', 0.50), uHazeB: lin('#606878', 0.48), density: 0.0022, height: 120, far: 0.2 };
const rose = { uSkyTop: lin('#24307a', 0.95), uSkyMid: lin('#7a5ca4', 1.0), uSkyHor: lin('#f08ea0', 1.05), uSkySun: lin('#ffa088', 1.2), uSunCol: none, uCloudLit: new V3(1.5, 0.52, 0.55), uCloudAmb: lin('#5a4a90', 0.46), uHazeA: lin('#c884a4', 0.72), uHazeB: lin('#a878b0', 0.70), uAmb: lin('#9a7eb8', 0.88), density: 0.0007, height: 60, far: 0.9 };
const gold = { uSkyTop: lin('#3a5a9c', 1.0), uSkyMid: lin('#a892b4', 1.05), uSkyHor: lin('#ffb898', 1.12), uSkySun: lin('#ffa468', 1.35), uSunCol: new V3(0.5, 0.25, 0.12), uCloudLit: new V3(2.3, 0.95, 0.62), uCloudAmb: lin('#7a70a4', 0.52), uHazeA: lin('#e0a48c', 0.82), uHazeB: lin('#c098a8', 0.78), uAmb: lin('#a898b8', 0.92), density: 0.0008, height: 70, far: 0.95 };
const sun = { uSkyTop: lin('#3c78b8', 1.05), uSkyMid: lin('#a4b8d0', 1.08), uSkyHor: lin('#ffcf9c', 1.2), uSkySun: lin('#ffb45c', 1.6), uSunCol: new V3(5.0, 2.7, 1.15), uCloudLit: new V3(3.0, 1.5, 0.85), uCloudAmb: lin('#8c96bc', 0.64), uHazeA: lin('#f0be94', 0.94), uHazeB: lin('#ccb0b4', 0.88), uAmb: lin('#94a4c4', 0.92), density: 0.0005, height: 120, far: 1 };
const FRONT = [CUT.from - 1, CUT.to + 1];
const sides = [
  { from: FROM + 10, to: AT.water, step: 14, profile: W.rail }, { from: FROM + 10, to: AT.water, step: 14, profile: W.bar }, { from: AT.water, to: AT.town + 40, step: 6, profile: W.walk }, { from: AT.town + 40, to: AT.land, step: 6, profile: W.kerb }, { from: AT.lip, to: FRONT[0], step: 5, profile: W.kerb, side: CUT.side }, { from: AT.lip, to: AT.trench - 2, step: 6, profile: W.kerb, side: -CUT.side }, { from: FRONT[1], to: AT.trench - 2, step: 5, profile: W.kerb, side: CUT.side },
  { from: AT.trench - 2, to: AT.trenchEnd + 2, step: 6, profile: W.wall }, { from: AT.trenchEnd + 2, to: AT.campEnd + 30, step: 5, profile: W.kerb }, { from: AT.campEnd + 30, to: TO - 10, step: 7, profile: W.rail }, { from: AT.campEnd + 30, to: TO - 10, step: 14, profile: W.bar },
];
const plain = { ...launch.road, ...forward, asphalt: [[FROM + 8, AT.land], [AT.lip, TO - 8]], sides }, tones = (...c) => c.map((x) => lin(x)), STAR = tones('#ffd8a8', '#8a7a78', '#bcd8f0', '#6a5a5e'), SALT = tones('#ffe4ea', '#f0c8d4', '#ffffff', '#e8d0e0'), PAPER = tones('#f4ead8', '#ff8a5a', '#7fd0d8', '#ffd070'), SAND = tones('#d8bc8a', '#b89a62', '#e8d4a8', '#8f8a4a'), GULL = tones('#e4d8dc', '#8a7488'), FLAMINGO = tones('#ff9aa8', '#3a2430');
export const road = backwards(plain, {
  id: 'r9b', seed: 90909, props: ['r9/site.bin', 'r9b/home.bin'], start: m(AT.start), finish: m(AT.finish), loop: { at: m(AT.loop), length: STEP }, live, slow, look, over: null, pace: PACE.map(([s, v]) => [m(s), v]).reverse(), sectors: [m(3400), m(1880)], pools: POOLS.map(([s, lat, l, w]) => [m(s), -lat, l, w]),
  jump: { lip: m(AT.lip), land: m(AT.land), touch: m(AT.touch), rise: 0.15, look: 0.8 }, boards: [[4356, 4204, -1], [4126, 3934, 1], [3846, 3664, -1], [3344, 3196, 1], [1526, 1394, 1], [1316, 1144, -1], [1056, 884, 1], [498, 352, 1], [286, 144, -1]].map(([a, b, sd]) => [m(a), m(b), -sd, 0.44]), ranges: { ...RANGES, buoy: 420, ship: 1500, booster: 1500 },
  show: { s: m(AT.start - 20), lat: 0.3 }, windows: [-1e4, -1e4], base: { from: -1e6, to: 1e6 }, sounds: ['r4'], bed: 'wind', music: 'music-r4', gaze: { az: 0, swing: 0.5, lift: 0.8 }, coat: { soil: '#b8a890', dust: [[0, 0.30, 0.7], [0.62, 0.90, 0.35]] },
  life: { swirl: [[0, 0.12, 'ash', STAR, 0.12, 0.8], [0.12, 0.34, 'straw', SAND, 0.13, 0.9], [0.34, 0.60, 'paper', PAPER, 0.16, 0.35], [0.60, 0.835, 'snow', SALT, 0.08, 0.8], [0.835, 0.925, 'paper', PAPER, 0.20, 1], [0.925, 1, 'petal', tones('#ff7a3a', '#fff0dc', '#ffb070', '#ff5a2a'), 0.12, 0.8]], start: [[0.10, 8, GULL, 1.0], [0.25, 7, GULL, 1.0], [0.70, 9, FLAMINGO, 1.3], [0.79, 9, FLAMINGO, 1.3], [0.935, 8, GULL, 1.0]], pace: [0.62, 0.80, 9, FLAMINGO, 2.0, 1, 8], cheer: tones('#ff7a30', '#fff0d8', '#3ad6ff', '#ff4f7a') },
  light: {
    looks: [mist, deep, coast, hall, rose, gold, sun], keys: [[m(3700), 0], [m(3600), 1], [m(3430), 1], [m(3340), 2], [m(2130), 2], [m(2070), 3], [m(1920), 3], [m(1850), 3.55], [m(1500), 4], [m(720), 4.12], [m(420), 5], [m(-60), 5.12], [m(-230), 5.7], [m(-400), 6]],
    night: [m(1840), m(1500)], dawn: [m(1100), m(-500)], moon: { heading: 4.10, up: 0.26 }, sun: { side: 0.0, height: [[m(700), -0.05], [m(100), -0.018], [m(-300), 0.022], [m(-430), 0.034], [m(-900), 0.05]], rise: 0.05 },
    rain: [[0, 0]], wet: [[m(5400), 0.62], [m(4700), 0.5], [m(4500), 0.25], [m(3700), 0.2], [m(3600), 0.8], [m(3400), 0.8], [m(3300), 0.2], [m(2500), 0.2], [m(2110), 0.75], [m(1880), 0.75], [m(1720), 0.5], [m(560), 0.5], [m(460), 0.62], [m(-60), 0.62], [m(-200), 0.66]], exposure: [[m(5400), 1.32], [m(3700), 1.32], [m(3600), 1.2], [m(3420), 1.2], [m(3300), 1.3], [m(2420), 1.25], [m(2300), 1.15], [m(2120), 1.2], [m(2060), 1.1], [m(1890), 1.05], [m(1800), 1.1], [m(700), 1.0], [m(300), 0.94], [m(-300), 0.86], [m(-430), 0.82]],
  },
});

// ------------------------------------------------------------------ shaders: those of r9. They go on counting in old metres; only what the lamps throw on the road is looked up turned round
const swap = (code, a, b) => { if (!code.includes(a)) throw new Error('r9b: shader text of r9 has changed: ' + a.slice(0, 50)); return code.replaceAll(a, b); }, TT = glf(T), OWN = 'uniform float uHallAt;\n';     // uHallAt: metre (of this race) up to which the lamps of the hall are on
export const SURFACE = OWN + swap(swap(swap(swap(swap(LOOK.SURFACE, 'void surface(', 'void first('), 'step(s, 92.) + step(5710., s) * step(s, 5715.4)', `step(${glf(AT.gate)}, s) + step(${glf(AT.finish - 5.4)}, s) * step(s, ${glf(AT.finish)})`), ', salt = ', `, sea_ = 1. - smoothstep(${glf(AT.water - 3)}, ${glf(AT.water)}, s), salt = `), 'float slab = max(max(salt, last), max(deck, max(way, hall)))', 'last = max(last, sea_); town *= 1. - sea_; float slab = max(max(salt, last), max(deck, max(way, hall)))'), 'alb = mix(alb, fl, hall);', `alb = mix(alb, fl * mix(.10, 1., smoothstep(6., -8., ${TT} - s - uHallAt)), hall);`)
  + `\nvoid surface(vec2 q, float s, float l, float hw, float D, vec4 n0, vec4 n1, vec4 n2, vec4 n3, inout vec3 alb, inout float pud, inout float mk, inout vec2 g) { first(q, ${TT} - s, -l, hw, D, n0, n1, n2, n3, alb, pud, mk, g); }`;
export const SIDE = swap(LOOK.SIDE, 'void sideMore(', 'void first(') + `\nvoid sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g) { first(m, ${TT} - s, -l, h, v, V, N, D, n, n2, G, alb, g); }`;
export const PROP = OWN + swap(swap(LOOK.PROP, 'g += alb * vec3(.95, .98, 1.05) * wash * 1.35 * wake', `float on_ = smoothstep(8., -10., vR.x - uHallAt), fl_ = 1. + .7 * smoothstep(-30., -4., vR.x - uHallAt); g += alb * vec3(.95, .98, 1.05) * wash * 1.35 * wake * mix(.05, fl_, on_)`), '  else if (m == 71) {', /* glsl */`  else if (m == 80) { alb = mix(vec3(.80, .80, .78), vec3(.20, .13, .09), smoothstep(.75, -.75, k.y + (n.r - .5) * .9)); gloss = 1.4; g += alb * vC * .14; }
  else if (m == 81) { alb = vec3(.09, .06, .045) * (.7 + .6 * n.r); g += vec3(5., 1.5, .35) * min(uEng.w * 1.6, 1.) * step(.5, uCapHot); gloss = .4; }
  else if (m == 82) { alb = vec3(.92, .28, .03) * (.85 + .2 * n.r); gloss = 1.6; g += alb * .10; }
  else if (m == 71) {`)
  .replace('(.18 + .55 * uWakeUp)', '(.18 + .55 * uWakeUp) * (1. - .75 * uDawn)').replace('void propMore(', 'uniform float uCapHot;\nvoid propMore(');
// what the launch has left high up in the night: a cloud like a giant jellyfish, lit by the sun that is still far below the edge of the sea. PLUME: the direction it stands in
const PLUME = [-0.441, 0.342, 0.830];
export const SKY = 'uniform float uPlume;\n' + LOOK.SKY.replace('  if (uEng.w > .002) { vec3 e = normalize(uEng.xyz - uCam);', /* glsl */`  if (uPlume > .01) { const vec3 Z = vec3(${PLUME.map((v) => v.toFixed(4)).join(', ')}); vec3 X = normalize(cross(Z, vec3(0., 1., 0.))), Y = cross(X, Z); vec2 q = vec2(dot(d, X), dot(d, Y)) / .27; float r = length(q * vec2(1., q.y > 0. ? 1. : .82)); if (dot(d, Z) > .2 && r < 2.6) { float n = texture(uNoise, q * .23 + uTime * .0016).r, n2 = texture(uNoise, q * .61 - uTime * .0024).r, a = atan(q.x, q.y), w = r + (n - .5) * .34;
    float bell = smoothstep(1.06, .30, w) * smoothstep(-1.05, .10, q.y + .25 * n), rim = smoothstep(.17, .0, abs(w - .94)) * smoothstep(-.75, .35, q.y), shell = .55 + .45 * sin(w * 21. - uTime * .22 + n2 * 4.), ray = .55 + .45 * sin(a * 17. + n * 9.); float bend = q.x + .30 * (q.y - .1) * (q.y - .1) * sign(1.) + (n2 - .5) * .10, tail = exp(-pow(bend / (.045 + .05 * n), 2.)) * smoothstep(.12, -.10, q.y) * smoothstep(-2.1, -.7, q.y);
    vec3 cloud = mix(vec3(.22, .62, .95), vec3(.75, .95, 1.), exp(-r * r * 5.)) * bell * (.12 + .42 * shell * ray + 1.2 * exp(-r * r * 26.)) + mix(vec3(.45, .85, 1.), vec3(1., .62, .40), smoothstep(.2, -.7, q.y)) * (rim * (.45 + .75 * n2) + tail * 1.0); c += cloud * uPlume * (1. - .55 * cover) * smoothstep(-.01, .06, d.y); } }
  if (uEng.w > .002) { vec3 e = normalize(uEng.xyz - uCam);`), BASE = () => LOOK.BASE(MIRROR_UV);
const LAND = 'vec3 lampsAt(float s, float l) { return groundAt(' + TT + ' - s, -l); }\n' + swap(LOOK.LAND_FS, 'groundAt(', 'lampsAt(');
if (!SKY.includes('uPlume > .01')) throw new Error('r9b: the sky of r9 has changed');
export const build = (P) => fill(P);

const numbers = Object.fromEntries(Object.entries(launch.uniforms()).map(([k, { value }]) => [k, { value: value.clone ? value.clone() : value }])); Object.assign(numbers, { uHallAt: { value: -1e5 }, uCapHot: { value: 0 }, uPlume: { value: 0 } }); numbers.uCount.value = 0;                      // the clocks beside the road count the seconds to the landing of the booster
export const uniforms = () => numbers;
/** r9's own things look at the road the way it was built. */
const asBuilt = (place) => Object.create(place, { course: { value: place.plain } });

export function more(place, { put, keep, material, long, shared }) {
  const old = asBuilt(place), { plain: course } = place, { light } = place, own = place.mine = {}, U = { ...light.R, ...numbers, uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: place.signal, uFacade: { value: shared.facades[0] } }, tools = { put, keep, material }, g = floor(course); g.rows = g.rows.map(([s, i]) => [s, i]); own.floor = g; keep(g.g);
  own.land = put(g.g, material(LOOK.LAND_VS, LAND, U, { side: THREE.DoubleSide }), 5, false); const a = course.row(1000, {}), small = []; for (let i = 0; i < 15; i++) { const k = i - 7, b = k * 74, f = 210 + 40 * Math.abs(k); small.push([a.x + Math.cos(a.th + 0.5) * b + Math.sin(a.th + 0.5) * f - Math.cos(a.th) * 260, a.z + Math.sin(a.th + 0.5) * b - Math.cos(a.th + 0.5) * f - Math.sin(a.th) * 260, 13]); }
  own.dishes = new Dishes(old, tools, U, small.filter(([x, z]) => course.clear(x, z, 1000, 900) > 60)); own.home = new Home(place, tools, U); own.life = new Life(old, tools, U); own.arms = []; { const K = place.kits.by.arm; K?.items.forEach((q, i) => { q.yaw += 1.35; place.kits.write(K, i); }); }
  const see = place.window; place.window = function (cam, dir, planes, at, back, Q) { see.call(place, cam, dir, planes, at, back, Q); const s = T - at; rowsTo(own.floor, s - 520 * Math.max(1, Q.stretch * 0.8), s + back + 8); own.dishes.window(cam, dir, planes, s < AT.hall + 120 && s > 40, Q.stretch, light.R.uWet.value > 0.01); own.land.visible = s > AT.shore - 60; place.beams.visible = (s < AT.saltEnd + 60 && s > 500) || s > AT.pad - 260; };
}
/** Draws only the rows of the land between old metres a and b. */
function rowsTo({ g, rows }, a, b) { const find = (s) => { let lo = 0, hi = rows.length; while (lo < hi) { const k = (lo + hi) >> 1; if (rows[k][0] < s) lo = k + 1; else hi = k; } return lo; }, i = Math.max(0, find(a) - 1), j = find(b), from = rows[Math.min(i, rows.length - 1)][1], to = j >= rows.length ? g.index.count : rows[j][1]; g.setDrawRange(from, Math.max(0, to - from)); }

const FIRE = new V3(1, 0.60, 0.27);
/** What moves. Returns move(t: clock, h: seconds passed, s: OLD metre of the car). */
export function alive(place) {
  const { plain: course, light, cars, mine: M } = place, { U } = light, { home, dishes, life } = M, N = numbers, car = new V3(), sunDir = new V3(), e = new V3(), p = new V3(), row = {}; let last = null, ended = null, shake = 0, turn = 0; const quiet = {}, loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    const wrapped = U.uWrap.value.x !== turn, past = last, jump = last === null || (!wrapped && Math.abs(s - last) > 60); turn = U.uWrap.value.x; last = s; if (s > AT.finish) ended = null; else if (ended === null) ended = jump ? t - 30 : t; const after = ended === null ? 0 : Math.max(0.001, t - ended), over = s; { const c = cars.uCars.value[0]; car.set(c.x, course.y(s), c.y); }
    home.move(t, over, after, U.uWrap.value, place.calm); N.uCount.value = Math.max(0, (s - TOUCH) / 72); N.uPlume.value = sstep(2700, 3700, s) * 0.95; N.uCapHot.value = s < 1780 && s > 900 ? 1 : 0; N.uHallAt.value = T - s + 46; N.uSea.value = Math.max(sstep(AT.hall, AT.hallEnd, s), 1 - sstep(120, 330, s)); N.uCheer.value = Math.max(sstep(3700, 3900, s), 1 - sstep(300, 700, s)); U.uCloudTurn.value = 0;
    sunDir.copy(U.uSun.value); N.uRise.value.copy(sunDir); N.uBand.value = sstep(1500, 500, s) * (1 - 0.8 * sstep(0, -420, s)) * 0.55; home.silk.u.uSilkSun.value.set(1.0, 0.62, 0.36).multiplyScalar(0.25 + 0.75 * sstep(60, -200, s));
    // the fire of what comes down is the lamp of the world as long as it burns (as in r9)
    const E = N.uEng.value, D = home.eng.distanceTo(car), lit = home.lit * (1 + 0.05 * Math.sin(t * 43) + 0.04 * Math.sin(t * 71 + 1)), near = 1 / (1 + D * D / 420000); E.set(home.eng.x, Math.max(3, home.eng.y), home.eng.z, lit); if (lit > 0.001) { e.set(E.x, E.y, E.z).sub(U.uCam.value).normalize(); const k = lit * near * 2.6, own = U.uSunCol.value.x / 6; U.uSun.value.copy(sunDir).multiplyScalar(own * 0.8 + 1e-4).addScaledVector(e, k).normalize(); U.uSunCol.value.addScaledVector(FIRE, 4.6 * k); U.uAmb.value.multiplyScalar(1 - 0.30 * lit * near); }
    { course.row(s, row); const a = E.x - row.x, b = E.z - row.z; N.uEngRoad.value.set(s + a * Math.sin(row.th) - b * Math.cos(row.th), a * Math.cos(row.th) + b * Math.sin(row.th), Math.max(3, E.y - row.y), lit * sstep(3, 10, E.y) * 0.9); }
    // the dishes turn after the capsule, each sends it a beam
    if (s < AT.hall + 200 && s > 30) { const c = home.cap; dishes.move(t, h, e.set(1e6, 0, 1e6), Math.atan2(c.x - car.x, -(c.z - car.z))); if (place.beams.visible) for (let i = 0; i < 5; i++) { const d = dishes.list[i]; p.copy(c); place.beam(i, d.x, d.r * 0.9, d.z, p, 420 * sstep(1700, 1500, s), 5); } }
    else if (s > AT.pad - 260) for (let i = 0; i < 5; i++) { const a = course.place(AT.pad + [-60, -40, 40, 60, 0][i], [30, 78, 30, 78, 100][i], 0, e); p.set(a.x + 60 * Math.sin(t * 0.17 + i * 2), 260, a.z + 60 * Math.cos(t * 0.13 + i)); place.beam(i, a.x, 13, a.z, p, 260, 15); }
    // the saucer: it wakes, lifts off and goes with us to the finish
    { const S = life.saucer, q = S.q, c = place.kits; if (s < 900 || jump) { const up = sstep(SAUCER.s + 230, SAUCER.s + 60, s), go = sstep(SAUCER.s + 40, SAUCER.s - 110, s); N.uWakeUp.value = up; q.yaw = t * (0.05 + 1.5 * up); course.place(SAUCER.s, SAUCER.lat, 0, p); const x0 = p.x, z0 = p.z, y0 = S.y + up * (10 + 0.7 * Math.sin(t * 1.3)); if (go > 0) { const f = after > 0 ? s - 70 : Math.max(s - 92, AT.finish - 110); course.place(f, -26 - 6 * Math.sin(t * 0.5), 0, p); q.x = lerp(x0, p.x, go); q.z = lerp(z0, p.z, go); q.y = lerp(y0, p.y + 19 + 2 * Math.sin(t * 1.1), go); q.s = lerp(SAUCER.s, f, go); } else { q.x = x0; q.z = z0; q.y = y0; q.s = SAUCER.s; } c.write(S.K, S.i); } life.lamps.visible = N.uCheer.value > 0.01; }
    // the crawler creeps towards us, and stops where the road is straight
    if (M.tagged === undefined) M.tagged = ['rocket', 'tower', 'table', 'crawler'].flatMap((k) => place.kits.by[k].items.map((q, i) => (k === 'crawler' || q.tag === 1 ? [place.kits.by[k], i, q.lat, q.y - course.y(AT.crawler)] : null)).filter(Boolean)); if (s > AT.crawler - 60 && s < 3700) { const at = clamp(2968 + (3700 - s) * 0.05, 2966, 3040); for (const [K, i, lat, y] of M.tagged) { const q = K.items[i]; course.place(at, lat, 0, p); q.x = p.x; q.z = p.z; q.y = p.y + y; q.s = at; place.kits.write(K, i); } }
    // the ground shakes when the booster comes down; what one hears are the deepest things of the storm
    const roar = home.lit * (s > 1900 ? 0.25 + 0.75 * sstep(700, 90, D) : 0.18); if (h > 0 && roar > 0.05 && !place.calm) { shake -= h; if (shake < 0) { shake = 0.05; place.kick?.(0.07 * roar, 0, 0); } }
    if (place.loop) { loop('storm-rumble', Math.min(1, roar * 1.1), 0.6); loop('storm-wind', Math.max(roar * 0.7, 0.35 * sstep(AT.silk + 20, AT.silk, s) * (1 - sstep(AT.silkEnd, AT.silkEnd - 20, s))), 0.6); }
    if (h > 0 && past !== null && !jump) { const pass = (q) => past > q && s <= q; if (pass(TOUCH)) { place.say?.('land', { volume: 0.8, rate: 0.5 }); if (!place.calm) place.kick?.(0.5, 0, 0); } if (pass(TOUCH + 76 * 3.6)) place.say?.('storm-thunder', { volume: 0.8, rate: 0.6 }); if (pass(1300)) place.say?.('storm-thunder', { volume: 0.5, rate: 0.5 }); if (pass(840)) place.say?.('splash', { volume: 0.5, rate: 0.5 }); if (pass(AT.silk)) place.say?.('storm-tube', { volume: 0.4, rate: 1.1 }); }
  };
}
