// r8, Rain forest: from a village on a dark river through warm rain, fireflies and a hollow trunk to the giant tree, round it and up, out over the crowns into the sun.
// The shape of the road is in r8/shape.js, the land around it is made from that shape in r8/land.js, r8/plan.js says what stands where. This file: light, walls, what is drawn, what moves and is heard.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, damp, lin, keyed } from '../util.js';
import { SHAPE, RULES, AT, CUT, GIANT } from './r8/shape.js';
import { Herd, Cheap } from './r8/herd.js';
import { Wonders } from './r8/wonders.js';
import { once } from '../files.js';
import { windowTo } from '../meshes.js';
import { WALL, SURFACE, SIDE } from './r8/ground.js';
import { fill, BODIES } from './r8/plan.js';
import * as LAND from './r8/land.js';
import * as LOOK from './r8/look.js';

export const pictures = { sea: 'r8/crowns.webp' };

const rain = { uSkyTop: lin('#0a1a24', 0.7), uSkyMid: lin('#123038', 0.8), uSkyHor: lin('#1f4a48', 0.85), uSkySun: lin('#1f4a48', 0.85), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0.16, 0.26, 0.30), uCloudAmb: lin('#1c3a40', 0.3), uHazeA: lin('#246456', 0.50), uHazeB: lin('#205266', 0.50), uAmb: lin('#44868a', 1.02), density: 0.0054, height: 60, far: 0 };
const flies = { ...rain, uSkyTop: lin('#081a1c', 0.6), uHazeA: lin('#1c5238', 0.36), uHazeB: lin('#184a48', 0.36), uAmb: lin('#2c6654', 0.66), density: 0.0062 };
const ford = { ...rain, uHazeA: lin('#2c7068', 0.62), uHazeB: lin('#2a6478', 0.62), uAmb: lin('#4a8a92', 0.95), density: 0.0064 };
const hall = { uSkyTop: lin('#4c8a70', 0.62), uSkyMid: lin('#6f9a62', 0.42), uSkyHor: lin('#7d8a4a', 0.30), uSkySun: lin('#c8b060', 0.55), uSunCol: new V3(5.2, 3.7, 1.75), uCloudLit: new V3(1.2, 1.0, 0.7), uCloudAmb: lin('#7a9a90', 0.6), uHazeA: lin('#7fa86a', 0.60), uHazeB: lin('#6aa088', 0.56), uAmb: lin('#6fa886', 0.80), density: 0.0060, height: 46, far: 0 };
const gorge = { uSkyTop: lin('#3f8aa8', 1.0), uSkyMid: lin('#8fc0b4', 1.1), uSkyHor: lin('#ffd9a0', 1.15), uSkySun: lin('#ffca70', 1.9), uSunCol: new V3(5.2, 3.3, 1.35), uCloudLit: new V3(3.0, 1.9, 1.0), uCloudAmb: lin('#7fa6b0', 0.65), uHazeA: lin('#c8c48e', 0.80), uHazeB: lin('#9cc4b0', 0.76), uAmb: lin('#8ab4b0', 1.0), density: 0.0024, height: 60, far: 0.4 };
const giant = { ...gorge, uSunCol: new V3(5.4, 3.3, 1.3), uHazeA: lin('#b4b478', 0.70), uHazeB: lin('#8cb494', 0.66), uAmb: lin('#7aa890', 0.92), density: 0.0040, far: 0.2 };
const crowns = { uSkyTop: lin('#3a86b0', 1.0), uSkyMid: lin('#96c4bc', 1.12), uSkyHor: lin('#ffd59a', 1.2), uSkySun: lin('#ffbe5c', 2.1), uSunCol: new V3(5.8, 3.3, 1.2), uCloudLit: new V3(3.6, 2.1, 1.0), uCloudAmb: lin('#86a8b4', 0.65), uHazeA: lin('#ecc890', 0.94), uHazeB: lin('#b4ccb4', 0.88), uAmb: lin('#92b4b8', 1.02), density: 0.00052, height: 240, far: 0.8 };
const sun = { ...crowns, uSkyTop: lin('#4a94c0', 1.05), uSkyHor: lin('#ffdca0', 1.3), uSkySun: lin('#ffc858', 2.5), uSunCol: new V3(6.6, 4.0, 1.5), uHazeA: lin('#ffdc9c', 1.0), density: 0.00046 };

export const road = {
  ...SHAPE, ...RULES, seed: 88008, props: 'r8/forest.bin', skies: ['r8/dawn.webp'],
  asphalt: [[-356, AT.lip], [AT.land, AT.end - 10]],
  sides: [
    { from: -356, to: AT.ford - 16, step: 4, profile: WALL.log }, { from: AT.fordEnd + 16, to: CUT.from - 4, step: 4, profile: WALL.log, side: -1 }, { from: AT.fordEnd + 16, to: CUT.from - CUT.open, step: 4, profile: WALL.log, side: 1 }, { from: CUT.from - CUT.open, to: CUT.from - 1, step: 4, profile: WALL.log, side: 1 }, { from: CUT.from - 4, to: CUT.to + CUT.open, step: 4, profile: WALL.log, side: -1 }, { from: CUT.to + 1, to: CUT.to + CUT.open, step: 4, profile: WALL.log, side: 1 }, { from: CUT.to + CUT.open, to: AT.rim - 6, step: 4, profile: WALL.log },
    ...[[AT.rim - 6, AT.lip], [AT.land, AT.end - 10]].flatMap(([from, to]) => [WALL.beam, WALL.rail, WALL.edge].map((profile) => ({ from, to, step: 6, profile }))),
  ],
  bed: 'jungle-bed', music: 'music-r8', splash: 'splash', dust: [0.42, 0.30, 0.16, 0.5], boards: [], show: { s: 60, lat: 0.5 }, windows: [-1e4, -1e4], weather: { fall: 9, streak: 1.05, width: 1.05, tint: [0.9, 1.1, 1.0] },
  light: {
    looks: [rain, flies, ford, hall, gorge, giant, crowns, sun], keys: [[1180, 0], [1330, 1], [1790, 1], [1880, 2], [2340, 2], [2620, 3], [3050, 3], [3160, 4], [3480, 4], [3640, 5], [3960, 5], [4110, 6], [4800, 6.4], [5450, 7]],
    night: [-1e4, -9e3], bolts: [4.6, 11.8, 17.4, 31, 44, 58], dawn: [2380, 4300], sun: { side: 0.09, height: [[2380, 0.62], [3060, 0.50], [3240, 0.26], [3560, 0.17], [4040, 0.085], [4300, 0.050], [5450, 0.062]], rise: 0.03 },
    rain: [[0, 0.9], [330, 0.9], [420, 0.6], [1130, 0.6], [1300, 0]], wet: [[0, 1], [1200, 1], [1500, 0.72], [1960, 0.9], [2180, 0.55], [2420, 0.3], [2560, 0], [4280, 0], [4520, 0.42], [5450, 0.55]], exposure: [[0, 1.45], [1200, 1.45], [1400, 1.5], [1900, 1.4], [2400, 1.3], [2700, 1.05], [3160, 0.95], [3600, 1.0], [4100, 0.95], [5450, 0.88]],
  },
};
const FLY = [[1180, 0], [1340, 1], [1800, 1], [1900, 0.25], [2200, 0.12], [2420, 0]], ROOF = [[-400, 0.75], [0, 0.62], [230, 0.62], [330, 1], [AT.rim - 70, 1], [AT.rim + 10, 0], [AT.crown, 0]], OPEN = [[AT.rim - 40, 0], [AT.rim + 20, 1], [AT.far + 20, 1], [AT.tree + 20, 0.35], [AT.treeEnd - 60, 0.4], [AT.crown, 1]], DUST = [[[0, 0.10], [1200, 0.12], [2500, 0.40], [3100, 0.46], [4300, 0.50]], [[0, 0.16], [1200, 0.17], [2500, 0.32], [3100, 0.36], [4300, 0.40]], [[0, 0.15], [1200, 0.13], [2500, 0.18], [3100, 0.22], [4300, 0.26]], [[0, 0.7], [2400, 0.6], [2700, 0.9], [3100, 0.35], [8000, 0.30]]];

const numbers = { heads: { uHeadP: { value: Array.from({ length: LOOK.LAMPS }, () => new THREE.Vector4()) }, uHeadD: { value: Array.from({ length: LOOK.LAMPS }, () => new THREE.Vector4(0, 0, -1, 0)) }, uRay: { value: new V3(0, 1, 0) }, uOpen: { value: 0 }, uFly: { value: 0 }, uBack: { value: 1 } }, sky: { uRoof: { value: 1 }, uRoofLit: { value: 0 }, uRoofAt: { value: new V3() } } };
/** For the way back (r8b.js): what was loaded here and the numbers its shaders share. */
export const inside = { numbers, SOLID: () => SOLID, DUST: () => DUST, looks: { rain, flies, ford, hall, gorge, giant, crowns, sun } };
export { SURFACE, SIDE };
export const SKY = LOOK.SKY;
export const uniforms = () => ({ ...numbers.heads, ...numbers.sky });
const SOLID = new Set(['giant', 'titan', 'fig', 'slim', 'rock', 'log', 'post', 'chev', 'hut', 'nest', 'landing', 'bent', 'brace', 'rootplate', 'ropebridge', 'croc', 'hang', 'shelf']);
let stock = null;                                                // what stands beside the road, by kind: filled by build, turned into draw calls by more
export function build(P) { fill(P); stock = P.list; P.list = {}; }

/** The road's own program without what `low` leaves out. */
const LESS = [                                                   // [text of roadFS in ../shaders.js, what stands there instead]. r8b/same.mjs says when a text is gone; then the road only costs a little more
  ['if (D < 14.) rp += rings(q * 3.9 + 7.3, uTime * 1.9 + .4) * smoothstep(14., 9., D);', ''],                                             // one layer of rain drops instead of two
  ['vec2 u0 = mirrorBack(vP, uv), off', 'vec2 u0 = uWet > .004 ? mirrorBack(vP, uv) : uv, off'],                                             // a dry road looks nothing up in the mirror
  ['vec3 m0 = texture(uM0, u0 + off * .55).rgb, m1 = texture(uM1, uv + off * 1.6).rgb, m2 = texture(uM2, uv + off * 1.6 + vec2(0., .012)).rgb;', 'vec3 m0 = vec3(0.), m1 = m0, m2 = m0; if (uWet > .004) { m1 = texture(uM1, uv + off * 1.6).rgb; m2 = texture(uM2, uv + off * 1.6 + vec2(0., .012)).rgb; m0 = pud > .02 ? texture(uM0, u0 + off * .55).rgb : m1; }'],
];
export const smallRoad = (place, keep) => { const { glslVersion, vertexShader, fragmentShader, uniforms, side } = place.asphalt.material; return keep(new THREE.ShaderMaterial({ glslVersion, vertexShader, fragmentShader: LESS.reduce((c, [a, b]) => c.replace(a, b), fragmentShader), uniforms, side, defines: { LOW: 1 } })); };
export const less = LESS.map(([a]) => a);
export function more(place, { put, keep, material, shared }) {
  const { course, light } = place, own = place.mine = {}, last = course.axes(AT.finish), T = { ...numbers.heads, uRoof: numbers.sky.uRoof, uRooms: { value: shared.rooms }, uSignal: place.signal, uSea: { value: null }, uSeaY: { value: course.y(4700) - 7.0 }, uHeart: { value: new THREE.Vector2(LAND.heart(course).x, LAND.heart(course).z) }, uAxis: { value: new THREE.Vector4(last.x, last.z, last.sin, -last.cos) } }, TWO = { side: THREE.DoubleSide };
  const land = material(LOOK.LAND_VS, LOOK.LAND_FS, T, TWO), wood = material(LOOK.TRUNK_VS, LOOK.TRUNK_FS, T, TWO), floor = own.floor = LAND.floor(course, keep); own.land = put(floor.g, land, 5, false); const LOW = { LOW: 1 }, cheap = own.cheap = new Cheap(light), small = { land: material(LOOK.LAND_VS, LOOK.LAND_FS, T, TWO, LOW), wood: material(LOOK.TRUNK_VS, LOOK.TRUNK_FS, T, TWO, LOW), thing: material(LOOK.THING_VS, LOOK.THING_FS, T, TWO, LOW), solid: material(LOOK.THING_VS, LOOK.THING_FS, T, {}, LOW), leaf: material(LOOK.LEAF_VS, LOOK.LEAF_FS, T, TWO, LOW), trunk: material(LOOK.LEAF_VS, LOOK.LEAF_FS, T, {}, { LOW: 1, WOOD: 1 }) };
  { const g = LAND.clearing(course, keep); own.clearing = put(g.g, land, 5.1, false); } { const g = LAND.giant(course, keep), l = LAND.limbMesh(course, keep); own.giant = put(g.g, wood, 3, false); own.limbs = put(l.g, wood, 3, false); } { const g = LAND.gorge(course, keep); own.gorge = put(g.g, material(LOOK.TRUNK_VS, LOOK.ROCK_FS, T, TWO), 3, false); } { const g = LAND.trunk(course, keep); own.trunk = put(g.g, wood, 2, true); }
  own.waters = LAND.waters(course, keep).map((w) => ({ ...w, m: put(w.g, material(LOOK.WATER_VS, LOOK.WATER_FS, { ...T, uFlow: { value: new THREE.Vector4(...w.flow) } }, TWO), 6, false) }));
  const herd = own.herd = new Herd(put, keep), thing = material(LOOK.THING_VS, LOOK.THING_FS, T, TWO), solid = material(LOOK.THING_VS, LOOK.THING_FS, T), quad = keep(new THREE.PlaneGeometry(2, 2)); quad.boundingSphere = new THREE.Sphere(new V3(), 1);
  for (const k in stock) if (k !== 'glow') { const [bodies, wet, show = null] = BODIES[k]; const K = herd.add(k, bodies.map(([n, to]) => [place.props.geo[n], to]), SOLID.has(k) ? solid : thing, stock[k], { wet, show }); for (const b of K?.bodies || []) cheap.pair(b.m, LOOK.LEAFY.has(k) ? small.leaf : LOOK.WOODY.has(k) ? small.trunk : SOLID.has(k) ? small.solid : small.thing); }      // only leaves are drawn from both sides, that costs
  herd.add('glow', [[quad, 560]], material(LOOK.GLOW_VS, LOOK.GLOW_FS, {}, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), stock.glow, { order: 12, wet: 150 }); stock = null;
  const sea = keep(once(new THREE.Texture(place.pictures.sea))); sea.wrapS = sea.wrapT = THREE.RepeatWrapping; sea.flipY = false; sea.anisotropy = 4; sea.needsUpdate = true; const wonders = own.wonders = new Wonders(place, { put, keep, material }, T, sea);
  cheap.pair(own.land, small.land); cheap.pair(own.clearing, small.land); cheap.pair(own.giant, small.wood); cheap.pair(own.limbs, small.wood); cheap.pair(place.asphalt, smallRoad(place, keep)); cheap.set();
  // the game asks the place what the camera can see: everything here answers too
  const see = place.window; place.window = function (cam, dir, planes, at, back, Q) {
    see.call(place, cam, dir, planes, at, back, Q); cheap.set(); herd.cull(cam.position, dir, planes, at, { ...Q, wet: light.R.uWet.value > 0.01 }); const z = Math.min(1.25, Q.stretch); windowTo(floor, at - (back > 100 ? 400 : 60), at + 420 * z); own.land.visible = at < AT.tree + 160; own.clearing.visible = own.giant.visible = own.limbs.visible = at > AT.hall + 200 && at < 4700; own.gorge.visible = at > AT.rim - 160 && at < AT.far + 60; own.trunk.visible = at > CUT.from - 420 && at < CUT.to + 60; for (const w of own.waters) w.m.visible = at > w.show[0] && at < w.show[1]; wonders.window(cam, dir, planes, at, Q);
  };
}

/** What moves. Returns move(t: clock, h: seconds passed, s: metre of the car). */
export function alive(place) {
  const { course, light, cars } = place, { U } = light, H = numbers.heads, K = numbers.sky, { wonders } = place.mine, where = new Float64Array(7).fill(-1), row = {}, F = new V3(), az = light.az; let lastS = 0, lit = 0; const quiet = {};
  /** The metre of a car the shaders know only by its place: it is looked for near the last one. */
  const find = (i, x, z, s) => { const near = (m) => { course.row(m, row); return (row.x - x) ** 2 + (row.z - z) ** 2; }; let m = where[i] < 0 ? s : where[i], best = near(m); for (const step of best > 900 ? [40, 12, 4, 1] : [4, 1]) for (let k = 0; k < 40; k++) { const a = near(m + step), b = near(m - step); if (a < best && a <= b) { best = a; m += step; } else if (b < best) { best = b; m -= step; } else break; } where[i] = m; return best; };
  const loop = (name, k, rate) => { if (k > 0.005 || quiet[name]) place.loop?.(name, k, rate); quiet[name] = k > 0.005; };
  return (t, h, s) => {
    U.uHaze.value.x *= Math.exp(Math.max(U.uCam.value.y, 0) * 0.55 / U.uHaze.value.y);                                                   // the haze of the game thins out with height above the sea; here it climbs along
    const list = []; for (let i = 0; i < 6; i++) { const c = cars.uCars.value[i], k = cars.uCarK.value[i].z; if (c.y < -9000 || k < 0.02) { where[i] = -1; continue; } find(i, c.x, c.y, s); const d = where[i] - s; if (i === 0 || (d > -20 && d < 420)) list.push([i ? Math.abs(d) + 5 : 0, i, k]); }
    list.sort((a, b) => a[0] - b[0]); for (let j = 0; j < LOOK.LAMPS; j++) { const P = H.uHeadP.value[j], D = H.uHeadD.value[j]; if (j >= list.length) { P.w = 0; continue; } const [, i, k] = list[j], c = cars.uCars.value[i]; course.row(where[i] + 2, row); F.set(c.z, row.gr, -c.w).normalize(); P.set(c.x + F.x * 2.1, course.y(where[i]) + 0.7, c.y + F.z * 2.1, k * (i ? 1.6 : 1) * (1 - sstep(2900, 3120, s)));                       // in the morning nobody sees them
      D.set(F.x, F.y - 0.012, F.z, 0); }
    const el = lerp(0.60, Math.max(Math.asin(U.uSun.value.y), 0.03), sstep(AT.rim - 60, AT.crown, s)), up = Math.max(el, keyed([[AT.rim, 0.55], [AT.tree, 0.42], [AT.treeEnd - 80, 0.30], [AT.crown, 0.05], [8000, 0.05]], s)); H.uRay.value.set(Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up));   // under the leaves the sun seems to stand higher than it does
    H.uFly.value = keyed(FLY, s); H.uOpen.value = keyed(OPEN, s); K.uRoof.value = keyed(ROOF, s); K.uRoofLit.value = sstep(AT.hall - 40, AT.hall + 260, s); K.uRoofAt.value.set(course.y(Math.min(s + 20, AT.tree)) + (s > AT.tree - 100 ? 34 * sstep(AT.tree - 100, AT.treeEnd, s) : 0), 0, 0);
    // the car: shade under the leaves, a flash of sun in every beam it crosses
    { const roof = sstep(2380, 2560, s) * (1 - sstep(AT.rim - 40, AT.rim + 4, s)) + sstep(AT.far + 60, AT.tree, s) * (1 - sstep(AT.treeEnd - 150, AT.treeEnd - 20, s)) * 0.7; let near = 0; if (roof > 0.01) { if (s < AT.rim) { for (const b of wonders.beamsAt) { const d = Math.abs(b - s); if (d < 9) near = Math.max(near, 1 - sstep(3, 9, d)); } if (place.calm) near = 0.35; } else near = 0.45 + 0.35 * Math.sin(s / 17) * Math.sin(s / 7.3 + 1); } lit = h > 0 ? damp(lit, near, 11, h) : near; const k = lerp(1, 0.14 + 0.86 * lit, roof); U.uSunCol.value.multiplyScalar(k); H.uBack.value = 1 / k; }
    wonders.update(t, h, s); for (let k = 0; k < 4; k++) road.dust[k] = keyed(DUST[k], s);
    const v = clamp(h > 0 ? (s - lastS) / h / 60 : 0, 0, 1.3), on = course.inAir(s) ? 0 : v; if (place.loop) {
      const wood = (s > AT.rim - 6 && !course.inAir(s) ? 1 : 0) * lerp(1, 0.5, sstep(AT.crown, AT.crown + 300, s)); loop('jungle-planks', wood * on * 0.42, 0.72 + 0.36 * v); loop('jungle-fire', H.uFly.value * (s < 1900 ? 0.40 : 0), 1); const c = cars.uCars.value[0]; course.row(s, row); const l = (c.x - row.x) * Math.cos(row.th) + (c.y - row.z) * Math.sin(row.th); loop('jungle-trunk', s > CUT.from && s < CUT.to && l * CUT.side > course.hw(s) + 0.5 ? 0.55 * on : 0, 0.85 + 0.25 * v); loop('jungle-fall', Math.max(Math.exp(-Math.abs(s - AT.river) / 110) * 0.5, Math.exp(-Math.abs(s - AT.spring) / 26) * 0.28), 1); loop('jungle-dawn', sstep(2700, 3200, s) * 0.42, 1); }
    if (h > 0) { const pass = (m) => lastS < m && s >= m && s - lastS < 30; if (pass(AT.ford)) { place.say?.('jungle-ford', { volume: 0.85 }); if (!place.calm) place.kick?.(0.5, 0, 0); } if (pass(AT.lip - 24)) place.say?.('jungle-crack', { volume: 0.7 }); if (pass(AT.lip + 6)) place.say?.('jungle-macaws', { volume: 0.75 }); if (pass(AT.treeEnd + 10)) place.say?.('jungle-out', { volume: 0.6 }); if (s > CUT.from - 230 && s < CUT.from - 190) place.hint?.('trunk'); else if (s > CUT.from && s < CUT.from + 60) place.hintDone?.('trunk'); lastS = s; }
  };
}
