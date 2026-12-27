// r5b, the second side of Northern lake: driven home. It starts at the far end under a burning sky, winds through the islands, crosses a bridge of ice between two open waters, climbs inside the glacier and shoots out of its wall;
// then through the cleft and onto ice as clear as glass: the streets of the drowned village lie lit below, and the old one of the lake swims through them. Past the fishing village the road runs out onto the frozen sea,
// where the sun burns through an iceberg, and through the hole in it.
//   r5b/shape.js numbers     r5b/live.js rules     r5b/deep.js the drowned village and the old one     r5b/sounds.js     everything else is r5's own (r5.js and roads/r5/)
// Metres here are the old ones (fishing village 0, islands 4500) and fall while the car drives; m() turns them into metres of this race.
import * as THREE from 'three';
import { V3, clamp, keyed, sstep, lin } from '../util.js';
import { backwards } from '../course.js';
import { ADD } from '../place.js';
import * as lake from './r5.js';
import * as G from './r5/glsl.js';
import * as ground from './r5/plan.js';
import { AT as OLD, NOW } from './r5/shape.js';
import { FROM, TO, AT, CUT, FLAGGED, forward, m } from './r5b/shape.js';
import { live, slow, over } from './r5b/live.js';
import { buildDeep, clearAt } from './r5b/deep.js';
import { berg } from './r5b/berg.js';

const { C } = ground, OUT = TO - 60 , WIDE = 15;                                         // WIDE: half the bridge of ice between the two waters
// ------------------------------------------------------------------ light
const [, night, , cave, wide, blue] = lake.road.light.looks;
const burn = { ...wide, uSkyTop: lin('#050820', 0.72), uSkyMid: lin('#0c1238', 0.78), uSkyHor: lin('#1c2c58', 0.80), uHazeA: lin('#1c5068', 0.46), uHazeB: lin('#4a2c5c', 0.44) };                                          // the great night: a touch of red in it
const clear = { ...night, uSkyMid: lin('#0c2450', 0.82), uSkyHor: lin('#28507e', 0.80), uSkySun: lin('#5c7ca4', 0.85), uHazeA: lin('#1c4a74', 0.44), uHazeB: lin('#2c4478', 0.42), uAmb: lin('#4a70b0', 0.40), density: 0.00085, height: 36, far: 0.70 };       // over the drowned village: the first grey in the south
const peach = {
  uSkyTop: lin('#24509c', 0.92), uSkyMid: lin('#6a88c0', 0.98), uSkyHor: lin('#e0aca4', 0.98), uSkySun: lin('#ffb084', 1.25), uSunCol: new V3(1.2, 0.56, 0.30), uCloudLit: lin('#ffa898', 1.7), uCloudAmb: lin('#7484bc', 0.5),
  uHazeA: lin('#c49cac', 0.80), uHazeB: lin('#9c94c0', 0.76), uAmb: lin('#8c9cd4', 1.0), density: 0.00080, height: 34, far: 0.95,
};
const gold = {
  uSkyTop: lin('#3a74c0', 1.0), uSkyMid: lin('#94b8e0', 1.08), uSkyHor: lin('#ffd0a4', 1.12), uSkySun: lin('#ffc070', 1.9), uSunCol: new V3(5.6, 3.1, 1.30), uCloudLit: lin('#ffd0a8', 2.4), uCloudAmb: lin('#90a4d4', 0.6),
  uHazeA: lin('#f0c4a8', 1.0), uHazeB: lin('#c8b4d0', 0.95), uAmb: lin('#a0b0dc', 1.08), density: 0.00062, height: 30, far: 1,
};

export const road = backwards({ ...lake.road, ...forward, asphalt: [[FROM + 6, AT.land], [AT.lip, TO - 6]], sides: [{ from: FROM + 6, to: FROM + 12, step: 6, profile: [[0, -9, 0], [0, -8, 0]] }], facing: [[0, 6]] }, {
  id: 'r5b', seed: 60523, surface: 'ice', others: 0.985, props: 'r5/lake.bin', sounds: ['r5', 'r5b'], live, slow, over, start: m(AT.start), finish: m(AT.finish), loop: { at: m(AT.loop), length: 168 }, pools: FLAGGED.map(([s, lat, l, w]) => [m(s), -lat, l, w]),
  jump: { lip: m(AT.lip), land: m(AT.land), touch: m(AT.touch), rise: 0.09, sea: [m(AT.lip) - 3, m(AT.land) - 40], look: 0.8 }, facing: [[m(TO), 9], [m(OLD.out + 20), 9], [m(OLD.out), 1.4], [m(AT.lip + 20), 1.4], [m(AT.lip), 9], [m(1800), 4], [m(1560), 9]], studsTo: -1e6, windows: [9e5, 9e5], show: { s: m(5440), lat: 0.4 }, attract: { s: m(5500), lat: 1.6 },
  bed: 'lake-bed', music: 'music-r5b', splash: 'lake-slip', dust: lake.road.dust, weather: lake.road.weather, ranges: { ...lake.road.ranges, mouth: 1800 },
  light: {
    looks: [burn, wide, cave, night, clear, blue, peach, gold], keys: [[m(5000), 0], [m(4200), 0.6], [m(3300), 1], [m(OLD.out + 14), 1], [m(OLD.out - 26), 2], [m(AT.lip + 40), 2], [m(AT.lip - 6), 3], [m(1700), 3], [m(1540), 4], [m(1000), 4.15], [m(700), 5], [m(330), 6], [m(-60), 6.6], [m(-440), 7]],
    tunnel: [m(OLD.out), m(AT.lip)], night: [m(1000), m(420)], dawn: [m(800), m(-280)], sun: { side: 0.0, height: [[m(480), -0.04], [m(260), -0.004], [m(0), 0.022], [m(-460), 0.052]], rise: 0.035 },
    rain: [[m(5300), 0.12], [m(3000), 0.12], [m(OLD.out), 0], [m(AT.lip), 0], [m(1900), 0.14], [m(1560), 0.04], [m(950), 0.06], [m(700), 0.3], [m(0), 0.5]], wet: [[0, 1]], exposure: [[m(5500), 1.62], [m(OLD.out + 10), 1.62], [m(OLD.out - 40), 1.30], [m(AT.lip + 40), 1.30], [m(AT.lip - 10), 1.62], [m(1560), 1.66], [m(960), 1.60], [m(600), 1.34], [m(200), 1.08], [m(-440), 0.90]],
  },
});

// ------------------------------------------------------------------ what stands where
const sun = Math.PI;                                              // the direction of the last straight, seen from the plan's own axes
export function build(P) {
  const { course, r } = P, on = P.on.bind(P), light = P.light.bind(P), halo = P.halo.bind(P), hw = (s) => course.hw(s);
  ground.build(P, { first: -262, gate: [AT.start - 52, Math.PI], arch: [AT.start + 34, Math.PI], to: OUT, flagged: FLAGGED, bends: forward.bends.filter(([, b]) => b < 1700 || b > 1900), slab: false, free: [940, 1520], foot: 1846, mouth: AT.top + 0.5, wide: WIDE + 2, ring: { x: -1500, z: -5600, sun, from: [900, 200, -440, -1500, AT.loop, 2600, 4300, 5700], clear: true } });
  const at = (kind, s, lat, o = {}) => { const a = course.row(s, {}); return P.add(kind, { x: a.x + Math.cos(a.th) * lat, y: -0.1, z: a.z + Math.sin(a.th) * lat, base: 0, s, lat: clamp(lat, -16, 16), street: 0.3, col: C.ice, ...o, yaw: a.th + (o.yaw || 0) }); };

  // --- the wall of the glacier the car shoots out of: ice left and right of the hole and below it, broken pieces on the water in front
  const ser = ['seracA', 'seracB', 'seracC']; for (let k = -5; k <= 5; k++) for (const row of [0, 1]) { const lat = k * 27 + row * 13, low = Math.abs(lat) < 34; if (low && row) continue; at(ser[(k + 6 + row) % 3], AT.lip + (low ? 5.5 : 3 + row * 16) , lat, { yaw: -Math.PI / 2, sx: 1, sy: low ? (Math.abs(lat) < 14 ? 0.52 : 0.66) : 1.15 + 0.35 * row + r() * 0.25, sz: 1.05, y: -0.4, r: 34, col: r() < 0.35 ? C.teal.clone().lerp(C.ice, 0.45) : C.ice }); }
  for (let k = -5; k <= 5; k++) for (const row of [0, 1]) { const lat = k * 27 + (k > 0 ? -4 : 4) + row * 12; if (Math.abs(lat) < 24) continue; at(ser[(k + 7 + row) % 3], OLD.out + 2 - row * 15, lat, { yaw: Math.PI / 2, sy: 0.95 + 0.4 * row + r() * 0.3, y: -0.4, r: 34, col: r() < 0.5 ? C.violet.clone().lerp(C.ice, 0.6) : C.ice }); }                                           // the same wall from behind, where the road goes in
  for (let i = 0; i < 54; i++) { const a = 10 + r() * 270, b = (r() - 0.5) * 230, k = 1.2 + 5 * r() * r(); if (a > 250 && Math.abs(b) < 26) continue; at('floe', AT.lip - a, b, { y: 0.02, yaw: r() * 6, sx: k, sz: k * (0.7 + r() * 0.5), street: 0, lat: 40 }); }
  for (const sd of [-1, 1]) for (const d of [4, 12]) { light(AT.lip + d, sd * (hw(AT.lip) + 0.4), 1.2, C.amber, 4, 1, 1); on('icelamp', AT.lip + d, sd * (hw(AT.lip) - 0.2), 0, { col: C.amber }); halo(AT.lip + d, sd * (hw(AT.lip) - 0.2), 0.7, C.amber, 2.4, 0.5); }
  { const e = CUT.to + 0.4, l = -(hw(CUT.to) + CUT.gap / 2); on('nose', e, l, 0, { col: C.ice, sx: 1.05, yaw: Math.PI }); light(e + 2, l, 1.6, C.amber, 5, 1, 1); halo(e + 2.1, l, 1.3, C.amber, 2.6, 0.4); for (const s of [CUT.to + 40, CUT.to + 16]) { const q = -(course.edge(s, -1) + 0.7); on('flag', s, q, 0.3, { col: C.teal, yaw: 1.4, seed: r() }); light(s, q, 1.4, C.amber, 3, 1, 1); halo(s, q, 1.5, C.amber, 1.8, 0.35); } }

  // --- the frozen sea: the iceberg with the hole, others left and right; from the loop on everything the same every 168 m
  at('mouth', AT.berg, 0, { yaw: Math.PI, col: lin('#6fd0ff', 0.7), sx: 0.92, sy: 1.0, sz: 1, y: -0.3, r: 90, street: 0.4 }); light(AT.berg + 8, 0, 6, C.warm, 7, 4, 14, 2);
  P.bergs = [[], [], []]; const block = (s, lat, k, tall, i) => { const a = course.row(s, {}), q = { seed: ((i * 0.37) % 1), dir: 1, s, lat: clamp(lat, -16, 16), x: a.x + Math.cos(a.th) * lat, z: a.z + Math.sin(a.th) * lat, y: -0.4, base: 0, yaw: a.th + i * 1.31, sx: k, sy: k * tall, sz: k, street: 0, col: C.ice, r: 34 * k }; P.bergs[i % 3].push(q); };
  for (const [s, lat, k, tall, i] of [[-520, 74, 0.80, 0.9, 0], [-560, -66, 0.72, 1.1, 1], [-690, 60, 0.62, 1.2, 2], [-770, -96, 1.25, 1.0, 3], [-860, 116, 1.5, 1.0, 4], [-980, -52, 0.50, 1.1, 5], [-1080, 62, 0.75, 1.3, 6], [-1200, -118, 1.7, 0.9, 7], [-1290, 52, 0.45, 1.0, 8], [-1390, -64, 0.8, 1.1, 9], [-1500, 124, 1.6, 1.1, 10], [-1610, -56, 0.55, 1.3, 11], [-1730, 66, 0.8, 0.9, 12]]) block(s, lat, k, tall, i);
  for (let q = 0; q < 12; q++) for (const [d, lat, k, tall, i] of [[18, 60, 0.62, 1.0, 0], [66, -68, 0.80, 1.2, 1], [112, 128, 1.5, 1.0, 2], [146, -140, 1.6, 1.1, 4]]) { const s = -1840 - q * 168 - d; if (s > FROM + 20) block(s, lat, k, tall, i); }
  for (let s = -466, i = 0; s > FROM + 20; s -= 28, i++) for (const sd of [-1, 1]) { const l = sd * (hw(s) + 0.9); on('icelamp', s, l, 0.35, { col: C.amber, yaw: (i % 6) + sd }); light(s, l, 0.7, C.amber, 2.2, 0.8, 0.8); halo(s, l, 0.8, C.amber, 1.7, 0.22); }
}

// ------------------------------------------------------------------ shaders: those of r5 with metres and sides turned round, and with a window in the ice
const T = (FROM + TO).toFixed(1), swap = (code, a, b, all) => { const n = code.split(a).length - 1; if (!n || (n > 1 && !all)) throw new Error(`r5b: ${n} times in the shaders of r5: ${a.slice(0, 60)}`); return code.replaceAll(a, b); }, chain = (code, ...L) => L.reduce((c, [a, b, all]) => swap(c, a, b, all), code);
const PANE = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };                                                 // clear ice lets through what was drawn below it
const roadFS = (spots, { start, finish }) => { let c = G.roadFS({ start: start, finish: finish }), i = c.indexOf('{ vec2 t = (w + b * 6.2 - uTower.xy)'), j = c.indexOf('\n', i); c = c.slice(0, i) + c.slice(j);
  c = chain(c, ['float s = vR.x, l = vR.y, hw = vR.z;', `float s = ${T} - vR.x, l = -vR.y, hw = vR.z;`], ['s + uWrap.x', 's - uWrap.x', true], ['groundAt(s, l)', 'groundAt(vR.x, vR.y)'], ['st = s - ', 'st = vR.x - '], ['float gs = fract((s - ', 'float gs = fract((vR.x - '], ['float fin = s - ', 'float fin = vR.x - '], ['void main() {', `${clearAt(spots)}void main() {`],
    ['s + (n1.r - .5) * 26.);', 's + (n1.r - .5) * 26.); land *= smoothstep(-345., -290., s); float pane = clearAt(w);'],
    ['  sn = sat(sn + mk * .9);', '  sn *= 1. - .985 * pane; white *= 1. - .62 * pane; skid *= 1. - .7 * pane; sn = sat(sn + mk * .9);'], ['float Fr = .055 + .945 * pow(1. - nv, 3.4),', 'float Fr = (.055 - .025 * pane) + .945 * pow(1. - nv, 3.4 + 1.4 * pane),'], ['o = vec4(sane(col), 1.);', 'float through = pane * (1. - sn) * (1. - sat(white * .55)) * (1. - sat(Fr * 1.05)) * .97; o = vec4(sane(col), 1. - through);']);
  return c.replace(/if \(s > (-?[\d.]+) && s < (-?[\d.]+)\) \{ float g = abs\(abs\(l\)/, 'if (vR.x > $1 && vR.x < $2) { float g = abs(abs(l)'); };
const lakeFS = (gap, spots, hole, sea) => { let c = G.lakeFS(gap), i = c.indexOf('{ vec2 t = (w + b * 6.2 - uTower.xy)'), j = c.indexOf('\n', i); c = c.slice(0, i) + c.slice(j); const f = (n) => n.toFixed(4), ax = (q, a, b) => `float ${a} = dot(w - vec2(${f(q.x)}, ${f(q.z)}), vec2(${f(-q.sin)}, ${f(q.cos)})), ${b} = dot(w - vec2(${f(q.x)}, ${f(q.z)}), vec2(${f(q.cos)}, ${f(q.sin)}));`;
  return chain(c, ['void main() {', `${clearAt(spots)}void main() {`], ['  vec2 uv = gl_FragCoord.xy / uScreen;', `  lead = min(lead, abs(fb) - ${WIDE.toFixed(1)} - (n1.r - .4) * 5.); float pane = clearAt(w);
  { ${ax(hole, 'ga', 'gb')} float q = min(min(ga + 3., 262. - ga + (n3.r - .5) * 60. + (n2.r - .5) * 12. + (n1.r - .5) * 4.), 128. - abs(gb) + (n3.r - .5) * 90. + (n1.r - .5) * 5.); if (abs(gb) < 30.) q = min(q, 276. - ga); lead = max(lead, q); }                  /* below the wall of the glacier */
  { ${ax(sea, 'ha', 'hb')} lead = max(lead, min(ha - 60., abs(hb) - 34. - (n3.r - .5) * 26. - (n2.r - .5) * 12. - (n1.r - .5) * 3.)); }                                                                                /* the sea beyond the iceberg */
  vec2 uv = gl_FragCoord.xy / uScreen;`], ['snow = max(snow, rim * .8 * n1.r);', 'snow = max(snow, rim * .8 * n1.r) * (1. - .97 * pane);'], ['far = smoothstep(260., 900., D); snow = mix(snow, .52, far);', 'far = smoothstep(260., 900., D); snow = mix(snow, .52, far * (1. - pane)); white *= 1. - .62 * pane; through = pane * (1. - snow);'], ['float F = .055 + .945 * pow(1. - nv, 3.4);', 'float F = (.055 - .025 * pane) + .945 * pow(1. - nv, 3.4 + 1.4 * pane);'], ['vec3 col;', 'vec3 col; float through = 0.;'], ['col = mix(ice + mir * F * uWet * (1. - .55 * far), sc + mir * F * .05, snow);', 'through *= (1. - sat(white * .55)) * (1. - sat(F * 1.05)) * .97; col = mix(ice + mir * F * uWet * (1. - .55 * far), sc + mir * F * .05, snow);'], ['o = vec4(sane(col), 1.);', 'o = vec4(sane(col), 1. - through);']); };
const flat = (code) => swap(code, 'if (aR.x > ', 'if (false && aR.x > '), LONG_FS = chain(G.LONG_FS, ['groundAt(vR.x, clamp(vR.y, -16., 16.))', `groundAt(${T} - vR.x, clamp(-vR.y, -16., 16.))`], ['vR.x + uWrap.x', 'vR.x - uWrap.x']);
/** Icebergs (62, and by day the ice of r5's models, 51): white ice with a few deep blue veins, snow on its back, and the low sun inside it. */
const BERG = /* glsl */`
void iceberg(vec2 w, vec3 V, vec3 N, float nz, float n1, float seed, inout vec3 alb, inout vec3 g, inout float lies) {
  float nv = sat(dot(N, V)), fine = texture(uNoise, w / 7.7 + vP.y * .11).r, big = texture(uNoise, vec2(w.x + w.y, vP.y * 1.7) / 97. + seed).r, lay_ = dot(vP, normalize(vec3(sin(seed * 40.) * .4, 1., cos(seed * 40.) * .35))) + 9. * (texture(uNoise, w / 71.).r - .5) + .25 * n1, band = smoothstep(.50, .74, texture(uNoise, vec2(lay_ * .031 + seed, seed * 3.1)).r) * .9, foot = smoothstep(3.6, .2, vP.y + n1 * 1.4);
  vec3 body = mix(vec3(.46, .70, .80), vec3(.045, .30, .48), max(band, foot * .8)) * (.60 + .35 * fine + .25 * big); lies = smoothstep(.46, .72, N.y + (nz - .5) * .3); float back_ = pow(sat(dot(-V, uSun) * .5 + .5), 4.), thin = (.26 + .74 * pow(1. - nv, 1.4)) * (.45 + 1.1 * smoothstep(.30, .75, big * .6 + fine * .4));
  vec3 lit = mix(vec3(.050, .34, .44), vec3(1.05, .56, .26), smoothstep(.30, 1.1, back_ * thin) * .7) * mix(1., .60, band); alb = body; g = (lit * uSunCol * back_ * thin * .42 * uDawn + mix(vec3(.030, .16, .20), vec3(.010, .10, .17), band) * uAmb) * (1. - lies * .8);
}
void propMore(`;
export const PROP = chain(G.PROP, ['\nvoid propMore(', `\n${BERG.trimStart()}`], ['  if (white) { lies = 1.;', `  else if (m == 62) { iceberg(w, V, N, nz, n1.r, seed, alb, g, lies); gloss = .8; }
  if (m == 51 && uDawn > .05) { vec3 a2 = alb, g2 = g; float l2 = lies; iceberg(w, V, N, nz, n1.r, .37, a2, g2, l2); float day = smoothstep(.05, .5, uDawn); alb = mix(alb, a2, day); g = mix(g, g2, day); lies = mix(lies, l2, day); }
  if (white) { lies = 1.;`]);
/** The morning here has a tall pillar of light instead of r5's ring. az: the seam of the noise lies behind the player (the sun stands exactly in the south). */
const SKY_FS = chain(G.SKY_FS, ['az = atan(d.x, -d.z)', 'az = atan(-d.x, d.z)'], ['hue * ring * .105 + dogc * dog * .60', 'hue * ring * .022 + dogc * dog * .10'], ['(pillar * .16 + core * .10)', '(pillar * .42 + core * .12)'], ['exp(-abs(q.y) * 7.5) * .55', 'exp(-abs(q.y) * 3.6) * .55']);
const SKY_VS = 'out vec3 vD; void main() { vD = position; vec3 p = position; if (uMir > .5) p.y = -p.y; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.); if (uMir > .5) c.y = -c.y; gl_Position = c.xyww; gl_Position.z = c.w * .99999; vH = 1.; }';

// ------------------------------------------------------------------ its own materials, and what moves
const v = (value) => ({ value }), vec4 = (n) => Array.from({ length: n }, () => new THREE.Vector4()), HERD = 26;
const N = { uNorth: v(1), uDance: v(0), uRace: v(0), uTip: v(0), uUp: v(0), uAurA: v(lin('#2cffb0', 0.92)), uAurB: v(lin('#b43cff', 1.0)), uAurC: v(lin('#ff3c5c', 1.15)), uHeadP: v(vec4(G.LAMPS)), uHeadD: v(vec4(G.LAMPS)), uIce: v(null), uDeep: v(null), uTower: v(new THREE.Vector4(1e6, 1e6, 1, 0)), uLip: v(new THREE.Vector4()), uPulse: v(0), uStride: v(0) };
export const uniforms = () => N;
/** How strong the northern lights burn and how wildly they dance, by old metre. */
const NORTH = [[-300, 0], [330, 0.05], [700, 0.35], [950, 0.62], [1500, 0.85], [1880, 1.25], [2196, 1.6], [2400, 0.8], [2860, 1.0], [3000, 1.55], [3900, 1.65], [4300, 1.25], [5000, 1.1], [6000, 1.15]], RACE = [[1500, 0.1], [2196, 0.7], [2860, 0.5], [3100, 1], [3900, 1], [4300, 0.4], [5600, 0.3]];

export function more(place, { put, keep, material, long, uniforms: U, plan: P }) {
  const { light, plain: course, props } = place, own = place.lake = {}, mat = (vs, fs, more_ = {}, opt = {}) => material(vs, fs, { ...U, ...more_ }, opt), TWO = { side: THREE.DoubleSide };
  const [ice, deep] = light.skies; for (const t of [ice, deep]) { t.wrapS = t.wrapT = t === ice ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 6; t.needsUpdate = true; } N.uIce.value = ice; N.uDeep.value = deep;
  const spots = [980, 1236, 1475].map((s) => { const a = course.row(s, {}); return [a.x, a.z]; }), hole = course.axes(AT.lip), sea = course.axes(AT.berg);
  place.asphalt.material = mat(flat(G.ROAD_VS), roadFS(spots, place.road), place.cars, { ...TWO, ...PANE }); place.sky.material = mat(SKY_VS, SKY_FS, {}, { ...TWO, depthWrite: false });
  own.disc = put(keep(new THREE.CircleGeometry(8800, 64).rotateX(-Math.PI / 2)), mat(G.LAKE_VS, lakeFS(course.axes(OLD.lip), spots, hole, sea), {}, { ...TWO, ...PANE, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 60 }), 6, false);
  const strips = long(turned(ground.banks(course, { first: -400, slab: false, foot: 1852, berms: [[466, 930], [1530, 1590, 1], [1530, OLD.front, -1], [1590, 1872, 1], [OLD.out + 2, 3560], [3900, TO - 20], [FROM + 12, -330]] })), 1300); own.banks = put(strips.g, mat(flat(G.LONG_VS), LONG_FS, {}, TWO), 1);
  // far curtains of light, all round the camera; more of them, and lower, than on the way out
  const n = 200, pos = new Float32Array((n + 1) * 6), ix = []; for (let i = 0; i <= n; i++) { pos.set([i / n, 0, 0, i / n, 1, 0], i * 6); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix); const A = [], B = [], K = [];
  for (const [az, half, dist, ph, hem, high, fold, pow] of [[1.55, 1700, 1250, 0.6, 170, 1000, 210, 1.05], [2.15, 1500, 1400, 2.6, 210, 1100, 190, 0.95], [2.75, 1600, 1500, 4.9, 190, 980, 200, 1.0], [0.75, 1700, 1700, 1.9, 260, 1300, 230, 0.8], [3.5, 1700, 2000, 5.6, 300, 1500, 260, 0.62], [-0.4, 1500, 1500, 3.7, 220, 1000, 190, 0.8], [-1.7, 1600, 1500, 0.1, 220, 1000, 190, 0.8]]) { A.push(az, half, dist, ph); B.push(hem, high, fold, pow); K.push(0, 0); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(K), 2)); g.instanceCount = 7; own.curtains = put(g, mat(G.CURTAIN_VS, G.CURTAIN_FS, {}, { ...ADD, side: THREE.DoubleSide }), 9.5);
  P.bergs.forEach((list, i) => place.kits.add('berg' + i, keep(berg(31 + i * 17)), place.kits.by.mouth.near.m.material, list, { range: 1700, order: 2, wet: 900 }));
  own.deep = buildDeep(place, { put, keep, material, uniforms: U });
  // the herd that runs with you, by night this time, on the great ice
  const src = props.geo.deer, d = keep(new THREE.InstancedBufferGeometry()); d.index = src.index; for (const k in src.attributes) d.setAttribute(k, src.attributes[k]); own.deerA = new THREE.InstancedBufferAttribute(new Float32Array(HERD * 4), 4).setUsage(THREE.DynamicDrawUsage); const E = new Float32Array(HERD * 3), rnd = P.r; own.herd = []; for (let i = 0; i < HERD; i++) { const lead = i / HERD; own.herd.push({ ds: 46 - lead * 88 + (rnd() - 0.5) * 9, lat: 17 + rnd() * 13 + lead * 6, w: rnd() * 6 }); E.set([0.92 + rnd() * 0.3, rnd(), rnd()], i * 3); }
  d.setAttribute('iA', own.deerA); d.setAttribute('iB', new THREE.InstancedBufferAttribute(E, 3)); d.instanceCount = HERD; own.deer = put(d, mat(G.DEER_VS, G.DEER_FS), 2); own.deer.visible = false; own.row = {}; own.was = 1e5;
}
/** A long mesh is drawn from row to row; its rows count in old metres and have to grow in the new ones. */
function turned(o) { const { rows, g } = o, I = g.index.array, n = rows.length, out = [], J = new I.constructor(I.length); let k = 0; for (let i = n - 1; i >= 0; i--) { out.push([m(rows[i][0]), k]); const a = rows[i][1], b = i + 1 < n ? rows[i + 1][1] : I.length; J.set(I.subarray(a, b), k); k += b - a; } g.setIndex(new THREE.BufferAttribute(J, 1)); return { ...o, rows: out }; }

/** Every frame. s: old metre of the car. */
export function alive(place) {
  const { light, cars } = place, course = place.plain, own = place.lake, U = light.U, aur = new V3(), done = new Set(); let dance = 0, stepped = 0;
  for (let i = 0; i < 16; i++) place.birds.push({ x: 0, y: 0, z: 0, yaw: 0, size: 0.9 + 0.4 * ((i * 0.37) % 1), phase: (i * 0.618) % 1 });
  const once = (name, s, from, f) => { if (s < from && s > from - 60 && !done.has(name)) { done.add(name); f(); } };
  return (t, h, s) => {
    const north = keyed(NORTH, s), race = keyed(RACE, s), was = own.was, racing = NOW.n !== stepped; stepped = NOW.n; dance += h * (1 + 2.2 * race); N.uDance.value = dance; N.uRace.value = race; N.uNorth.value = north; N.uPulse.value += h * 1.6; N.uStride.value += h * 11.5; if (s > AT.start - 30) done.clear();
    const inside = U.uTun.value; aur.copy(N.uAurA.value).multiplyScalar(0.58).addScaledVector(N.uAurB.value, 0.30 + 0.16 * Math.sin(dance * 0.21)).addScaledVector(N.uAurC.value, 0.10); U.uAmb.value.addScaledVector(aur, 0.030 * north * (1 - inside)); U.uSkyMid.value.addScaledVector(aur, 0.030 * north * (1 - inside)); U.uSkyTop.value.addScaledVector(aur, 0.020 * north * (1 - inside));
    // head lamps, from the numbers the road has anyway
    const near = cars.uNear.value, y = course.y(s) + 0.66; for (let i = 0; i < G.LAMPS; i++) { const c = cars.uCars.value[i], k = cars.uCarK.value[i], p = N.uHeadP.value[i], d = N.uHeadD.value[i]; p.set(c.x + c.z * 1.9, y, c.y - c.w * 1.9, i < near ? k.z * (i ? 0.7 : 0.95) * (1 - 0.8 * U.uDawn.value) : 0); d.set(c.z, -0.035, -c.w, 0); }
    own.curtains.visible = north > 0.004 && inside < 0.5;
    // the village below
    { const a = course.row(s, own.row), c = cars.uCars.value[0], lat = (c.x - a.x) * Math.cos(a.th) + (c.y - a.z) * Math.sin(a.th); own.deep.pose(s, lat, t, cars.uCarK.value[0].z); }
    // reindeer on the great ice: they start when you come, and you overtake them
    own.deer.visible = s < 4260 && s > 3870; if (s > 2900 && s < 4260) { if (was >= 4260 || own.run === undefined || s > was + 50) own.run = 3870; own.run -= h * 24; own.deer.visible = true; const D = own.deerA; for (let i = 0; i < HERD; i++) { const q = own.herd[i], e = own.run - q.ds, a = course.row(e, own.row), lat = -(q.lat + Math.sin(t * 0.5 + q.w) * 1.2); D.setXYZW(i, a.x + Math.cos(a.th) * lat, 0, a.z + Math.sin(a.th) * lat, a.th + Math.PI + Math.sin(t * 0.5 + q.w) * 0.06); } D.needsUpdate = true; }
    // birds over the frozen sea
    place.flock.visible = s < 120; if (place.flock.visible) for (let i = 0; i < place.birds.length; i++) { const b = place.birds[i], arm = (i % 2 ? 1 : -1) * Math.ceil(i / 2), e = s - 90 - Math.sin(t * 0.13) * 26 + Math.abs(arm) * 3.4 + Math.sin(t * 0.7 + i) * 0.8, lat = 24 + Math.sin(t * 0.17) * 15 + arm * 3.1, q = course.row(e, own.row); b.x = q.x + Math.cos(q.th) * lat; b.z = q.z + Math.sin(q.th) * lat; b.y = 17 + Math.sin(t * 0.31) * 3 + Math.sin(t * 0.9 + i * 0.8) * 0.5; b.yaw = q.th + Math.PI + Math.cos(t * 0.17) * 0.12; }
    // what is heard
    const L = place.loop, say = (n, o) => place.say?.(n, o); if (L) { const go = h > 0 ? 1 : 0.3; L('lake-cave', 0.5 * inside); L('deep-bed', 0.6 * go * sstep(1540, 1440, s) * sstep(930, 1010, s)); L('berg-bed', 0.5 * sstep(60, -420, s)); L('lake-deer', own.deer.visible ? 0.5 * Math.exp(-Math.abs(own.run - s) / 60) : 0); }
    if (racing && h > 0 && s > AT.finish) { for (const q of [5380, 4100, 3250, 1580]) once(q, s, q, () => say('lake-ice', { volume: 0.5, rate: 0.9 + 0.2 * ((q * 0.618) % 1) })); once('lights', s, 3560, () => say('lake-lights', { volume: 0.55 })); once('leap', s, AT.lip + 6, () => { say('glacier-leap', { volume: 0.9 }); place.kick?.(0.8); }); once('bells', s, 1470, () => say('deep-bells', { volume: 0.7 })); once('bells2', s, 1090, () => say('deep-bells', { volume: 0.45, rate: 0.94 })); once('old', s, 1330, () => say('deep-old-one', { volume: 0.8 })); once('berg', s, AT.berg + 14, () => place.kick?.(0.5)); }
    own.was = s;
  };
}
/** For dev/race-to-sunrise/r5b/texts.mjs: does every replacement still find its place. */
export const texts = () => { const a = { x: 0, z: 0, sin: 0, cos: 1 }, p = [[0, 0], [1, 1], [2, 2]]; return [roadFS(p, road), lakeFS(a, p, a, a), flat(G.ROAD_VS), flat(G.LONG_VS), LONG_FS, PROP, SKY_FS]; };
