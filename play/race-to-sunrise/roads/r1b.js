// r1b, the second side of Neon harbour: the same town, driven the other way. It starts high on the bridge in a clear, moonlit night over a sea of fog, flies from the bridge
// into the mouth of the tunnel, comes down between the towers in the first blue light, crosses the market, leaves the town on a faster boulevard of its own
// and ends on a dam through flooded fields, where the sun comes up twice: above the poplars and in the water.
// Metres here are the old ones (as in harbour.js: town around 0, bridge around 4700), m() turns them into metres of this race.
import * as THREE from 'three';
import * as harbour from './harbour.js';
import { backwards } from '../course.js';
import { V3, clamp, lerp, sstep, lin } from '../util.js';

const { road: F, AT, night, blue } = harbour, FROM = -4200, TO = 6400, START = 4460, END = -1290, EDGE = -420, DAM = 1.5;
const m = (s) => FROM + TO - s;

const forward = {
  ...F, from: FROM, to: TO, y0: DAM, seed: 20417,
  // the old bends of the climb and the market; the boulevard is new (fast sweepers), and so is the way out
  bends: [[-1130, -900, -1 / 330], [-790, -580, 1 / 300], [70, 270, 1 / 330], [330, 560, -1 / 270], [640, 850, 1 / 290], ...F.bends.filter(([a]) => a > 1000)],
  grades: [[FROM, 0], [-560, 0], [-535, -0.0052], [-425, -0.0052], [-400, 0], [1650, 0], [1730, 0.05], [2660, 0.05], [2760, 0], [2820, -0.008], [3330, -0.008], [3400, 0], [3484, 0.01], [3500, 0.055], [3546, 0.07], [3552, 0.035], [3808, 0.035], [3813, -0.15], [3852, -0.14], [3900, -0.02], [4040, 0], [4310, 0.006], [4600, 0], [5000, -0.008], [TO, -0.008]],
  widths: [[FROM, 8.3], [-620, 8.3], [-430, 10.4], ...F.widths.slice(1)],
  jump: { lip: 3540, land: 3816, touch: 3872, rise: 0.15, sharp: [3470, 3866] },
  pools: [[4380, -3.4, 34, 7], [2560, 3.6, 28, 5.5], [2150, -3.4, 30, 5.5], [1500, 3.2, 24, 6], [800, -4.4, 36, 8], [430, 4.6, 36, 8], [-30, -4.2, 34, 8]],
  pace: [[FROM, 79], [-1240, 79], [-1100, 70], [-600, 70], [-480, 75], [-100, 74], [60, 67], [860, 67], [960, 58], [1010, 52.5], [1590, 53.5], [1740, 55.5], [2680, 57.5], [2860, 73], [3450, 79], [3890, 79], [4100, 74], [TO, 74]], sectors: [1650, 3480],
  asphalt: [[FROM + 6, AT.lip], [AT.land, TO - 10]],
  sides: [{ from: FROM + 6, to: EDGE, step: 6, profile: [[0, -0.05, 0], [0, 0.12, 1], [0.42, 0.13, 0], [0.44, 0.05, 20], [1.5, 0.0, 20], [2.3, -0.35, 20], [3.9, -1.45, 21], [5.2, -2.2, 0]] }, { from: EDGE, to: -356, step: 8, profile: 'walk' }, ...F.sides.map((r) => ({ ...r, to: Math.min(r.to, TO - 10) }))],
  boards: [[-1126, -904, 1, 1.0], [-786, -584, -1, 1.0], [336, 556, 1, 1.2], [76, 266, -1, 1.2], [646, 846, -1, 1.2], ...F.boards],
};

const looks = [
  { ...night, uSkyTop: lin('#040b2e', 0.62), uSkyMid: lin('#0c1c5c', 0.72), uSkyHor: lin('#284a9a', 0.80), uSkySun: lin('#2c3c90', 0.80), uCloudLit: new V3(0.34, 0.46, 0.86), uCloudAmb: lin('#3c4aa8', 0.22), uHazeA: lin('#2f62b4', 0.62), uHazeB: lin('#8a3f9e', 0.52), uAmb: lin('#4460b4', 1.05), density: 0.0052, height: 20, far: 0.35 },       // bridge: clear above, a sea of fog below
  { ...blue, uHazeA: lin('#ff9a3c', 0.30), uHazeB: lin('#ff7a26', 0.28), uAmb: lin('#7a4020', 0.40), density: 0.0020, height: 900, far: 0 },                                                                                                              // tunnel
  { ...blue, uSkyTop: lin('#08205c', 0.80), uSkyMid: lin('#1a4aa6', 0.85), uSkyHor: lin('#4a86c4', 0.85), uSkySun: lin('#e88a86', 0.50), uCloudLit: new V3(0.30, 0.11, 0.16), uCloudAmb: lin('#3a5cb0', 0.46), uHazeA: lin('#2a6cb0', 0.60), uHazeB: lin('#5a4cb0', 0.55), uAmb: lin('#3c66bc', 0.80), density: 0.0015, height: 60, far: 0.45 },                      // down between the towers: the first blue
  { ...blue, uSkyTop: lin('#123072', 0.85), uSkyMid: lin('#3a5cae', 0.90), uSkyHor: lin('#8a88b8', 0.85), uSkySun: lin('#ff9a78', 0.70), uSunCol: new V3(0.25, 0.09, 0.05), uCloudLit: new V3(0.62, 0.22, 0.24), uCloudAmb: lin('#5a62b0', 0.50), uHazeA: lin('#c8743a', 0.40), uHazeB: lin('#9a4a7a', 0.42), uAmb: lin('#5a62a8', 0.86), density: 0.0026, height: 40, far: 0.30 },   // market: lanterns under a pale sky
  { uSkyTop: lin('#2c4c96', 0.95), uSkyMid: lin('#7480bc', 1.0), uSkyHor: lin('#d49aa4', 0.98), uSkySun: lin('#ff9c60', 1.25), uSunCol: new V3(1.7, 0.66, 0.26), uCloudLit: new V3(2.0, 0.78, 0.52), uCloudAmb: lin('#6a70b4', 0.56), uHazeA: lin('#a884ae', 0.72), uHazeB: lin('#8078b4', 0.68), uAmb: lin('#7a80bc', 0.92), density: 0.0011, height: 70, far: 0.85 },                 // boulevard: pink over the roofs
  { uSkyTop: lin('#3a6cb4', 1.0), uSkyMid: lin('#8fa6cc', 1.05), uSkyHor: lin('#f0bc98', 1.05), uSkySun: lin('#ffae58', 1.7), uSunCol: new V3(3.9, 1.9, 0.72), uCloudLit: new V3(3.2, 1.55, 0.86), uCloudAmb: lin('#7c8cc0', 0.62), uHazeA: lin('#dca48c', 0.92), uHazeB: lin('#b49cb0', 0.86), uAmb: lin('#8c98c4', 1.0), density: 0.00085, height: 26, far: 1 },                        // out of town: mist on the water
  { uSkyTop: lin('#3f7cc4', 1.05), uSkyMid: lin('#9cc0d8', 1.12), uSkyHor: lin('#ffd2a0', 1.15), uSkySun: lin('#ffc060', 2.0), uSunCol: new V3(5.8, 3.2, 1.25), uCloudLit: new V3(3.9, 2.2, 1.15), uCloudAmb: lin('#8ca4cc', 0.66), uHazeA: lin('#ecc090', 1.0), uHazeB: lin('#c8b4a8', 0.95), uAmb: lin('#9cb0cc', 1.05), density: 0.00060, height: 24, far: 1 }];                             // gold

export const road = backwards(forward, {
  id: 'r1b', props: ['harbour.bin', 'r1b.bin'], start: m(START), finish: m(END), loop: { at: m(-3400), length: 168 }, facing: [[0, 1.1], [m(1660), 1.1], [m(1640), 4.5], [m(-340), 4.5], [m(-360), 30]],
  jump: { lip: m(3816), land: m(3540), touch: m(3494), rise: 0.15, sea: [m(3832), m(3610)] }, show: { s: m(4300), lat: 0.5 }, attract: { s: m(4400), lat: -1.6 }, ranges: { reed: 170, pole: 800, hut: 1000, dike: 900, poplar: 900, poplar_row: 2600, farm: 2600 }, base: { from: -1e9, to: 1e9, gap: [m(1640), m(120)] },
  bed: 'bridge-bed', music: 'music-r1b',
  light: {
    looks, keys: [[m(3500), 0], [m(3440), 1], [m(2840), 1], [m(2786), 2], [m(1800), 2.05], [m(1600), 3], [m(1040), 3], [m(900), 4], [m(-150), 4.35], [m(-450), 5], [m(-900), 5.4], [m(-1500), 6]],
    tunnel: [m(3480), m(2790)], night: [m(3300), m(3200)], dawn: [m(1000), m(-1000)], moon: { heading: 2.83, up: 0.235 }, sun: { side: 0.10, height: [[m(1000), -0.05], [m(-360), -0.006], [m(-800), 0.026], [m(-1290), 0.062]], rise: 0.045 },
    rain: [[0, 0], [1, 0]], wet: [[m(3490), 0.62], [m(3420), 0.45], [m(2830), 0.45], [m(2780), 1], [m(-300), 1], [m(-700), 0.6], [m(-1400), 0.5]],
    exposure: [[m(3500), 1.5], [m(3440), 1.12], [m(2840), 1.12], [m(2780), 1.42], [m(1600), 1.32], [m(1000), 1.3], [m(300), 1.12], [m(-500), 0.98], [m(-1300), 0.90]], warm: [[m(1600), 0], [m(1500), 0.3], [m(1000), 0.3], [m(900), 0.1]],
  },
});

/* ---------------------------------------------------------------- what stands beside it: the town of harbour.js, and the fields */
export function build(P) {
  harbour.build(P, { gate: [START - 52, Math.PI], finish: null, back: true });
  const { course, r } = P, on = P.on.bind(P), hw = (s) => course.hw(s), leaf = lin('#ffffff'), warm = lin('#ffc07a'), wood = lin('#c8b49a');
  // the edge of town: the rails cross the road, behind them the world opens
  { const s = -372, a = course.row(s, {}), at = (lat) => ({ x: a.x + Math.cos(a.th) * lat, z: a.z + Math.sin(a.th) * lat, yaw: a.th + Math.PI / 2, base: a.y, s, col: harbour.NEON.teal, street: 0.6 }); for (let k = -14; k <= 14; k++) P.add(Math.abs(k * 20) < 19 ? 'span' : 'viaduct', { ...at(k * 20), y: 14.4 }); for (const sd of [-1, 1]) P.add('viaduct', { ...at(sd * 16), y: 14.35 }); P.light(s, 0, 13, harbour.NEON.teal, 1.6, 4, 24, 2); }
  // the shore below the jump: low roofs between the quay and the mouth of the tunnel, a tall pier under the last piece of road, and lights that point at the way in
  { const bay = course.axes(AT.lip), town = ['tower1', 'tower2', 'tower3', 'tower4', 'tower5', 'tower6'], mixed = [harbour.NEON.cyan, harbour.NEON.magenta, harbour.NEON.amber, harbour.NEON.violet, harbour.NEON.teal], far = { from: AT.tunnel + 250 };
    { const [x, z] = bay.at(-31, 0); P.add('tower1', { x, y: -2, z, sx: 20, sy: 47.2, sz: 58, yaw: bay.th, base: 0, col: harbour.NEON.cyan, ...far }); P.claim(x, z, 40); } { const [x, z] = bay.at(-90, 0); P.claim(x, z, 90); }
    for (let i = 0; i < 9; i++) for (let k = -17; k <= 17; k++) for (let j = 0; j < 2; j++) { const a = 10 - i * 46 - r() * 6, b = k * 46 + (j ? 11 : -11), [x, z] = bay.at(a, b), w = lerp(15, 21, r()), d = lerp(16, 34, r()); if ((Math.abs(b) < 128 && a < -44) || !P.fits(x, z, w * 0.72)) continue; P.claim(x, z, w * 0.72); const tall = i === 0 ? lerp(7, 15, r()) : lerp(10, 26, r()) + Math.max(0, Math.abs(b) - 260) * 0.08 * r(); P.add(P.pick(town), { x, y: -2, z, sx: w, sy: tall, sz: d, yaw: bay.th, base: 0, col: P.pick(mixed), ...far }); }
    const s = AT.out + 3; for (const sd of [-1, 1]) { on('sign', s, sd * 19.5, 6.5, { sx: 4.6, sy: 18.4, sz: 3, col: harbour.NEON.cyan, sign: 1 }); on('sign', s, sd * 33, 25, { sx: 13, sy: 13, sz: 27, col: harbour.NEON.magenta, sign: 1 }); } on('sign', s, 0, 26, { sx: 30, sy: 7.5, sz: 20, col: harbour.NEON.amber, sign: 1 }); }
  // in the water: heights are measured from it, so everything stands on its own mirror picture
  const wet = (kind, s, lat, o = {}) => { const a = course.row(s, {}); return P.add(kind, { x: a.x + Math.cos(a.th) * lat, y: 0, z: a.z + Math.sin(a.th) * lat, base: 0, s, lat: clamp(lat, -16, 16), street: 0, col: leaf, ...o, yaw: a.th + (o.yaw || 0) }); };
  // poplars on both sides: every 28 m, so the endless last stretch can repeat
  for (let s = -476, i = 0; s > FROM + 60; s -= 28, i++) for (const sd of [-1, 1]) { const k = 0.86 + 0.30 * ((i * 0.618 + (sd > 0 ? 0.3 : 0)) % 1); const far = s < -3000 ? 0.95 + 0.12 * ((i % 6) / 6) : k; wet('poplar', s, sd * (hw(s) + 2.5), { y: 1.05, sx: far, sy: far * (1.0 + 0.1 * ((i % 3) - 1)), sz: far, yaw: (i % 6) * 1.1 + sd }); }
  // banks between the fields, reeds on them, poles of the old overland line on the left
  for (let s = -448, i = 0; s > FROM + 60; s -= 56, i++) {
    for (const sd of [-1, 1]) {
      const cross = 150; wet('dike', s, sd * (hw(s) + 3.4 + cross / 2), { yaw: Math.PI / 2, sz: cross, sx: 1.2 }); for (const [k, l] of [[0, 58], [1, 110], [2, 170]]) wet('dike', s - 28, sd * (hw(s) + 3.4 + l), { sz: 57, sx: 1.15 - k * 0.1 });
      for (let k = 0; k < 7; k++) { const u = (i % 3) * 7 + k, j = (u * 0.618 + (sd > 0 ? 0.37 : 0)) % 1, j2 = (u * 0.414 + 0.2) % 1, near = k < 4; wet('reed', s - (near ? (k * 13 + j * 6) : j * 4 - 2), sd * (hw(s) + (near ? 3.6 + j2 * 1.1 : 14 + (k - 4) * 18 + j2 * 12)), { sx: 0.8 + j * 0.6, sy: 0.8 + j2 * 0.7, sz: 0.8 + j * 0.6, yaw: u * 2.4 }); }
    }
    wet('pole', s + 14, hw(s) + 16, { yaw: 0, col: wood }); for (const x of [-1.0, -0.45, 0.45, 1.0]) for (const h of [9.0, 8.2]) if (h > 8.5 || Math.abs(x) > 0.5) P.wire([s + 14, hw(s) + 16 + x, h - course.y(s + 14)], [s - 42, hw(s - 42) + 16 + x, h - course.y(s - 42)], 1.1, 0.018, wood, 3);
  }
  for (const [s, lat, yaw] of [[-560, -34, 0.4], [-700, 58, 2.6], [-905, -62, 1.2], [-1040, 40, 3.4], [-1210, -30, 0.2], [-1370, 64, 2.2], [-1560, -48, 0.9], [-1790, 34, 3.0], [-2040, -70, 0.6], [-2330, 48, 2.4], [-2620, -38, 1.4], [-2900, 66, 2.9]]) { wet('hut', s, lat, { yaw, col: lin('#7a5a48') }); P.halo(s, lat, 3.2, warm, 2.6, 0.12); }
  for (const [s, lat, yaw] of [[-820, -230, 0.3], [-1500, 300, 2.7], [-2300, -330, 0.8], [-3000, 280, 2.4]]) wet('farm', s, lat, { yaw, col: lin('#6a4a42'), r: 30 });
  // rows of trees far out (from -3300 on the same every 168 m, like everything else there), and hills on the horizon with a gap for the sun
  for (const [l, a, b] of [[-196, -520, -1400], [214, -700, -2100], [-262, -1700, FROM], [330, -2300, FROM], [-420, -900, -2500], [470, -500, -1500], [-560, -2600, FROM]]) {
    const tree = (s, k, x, yaw) => wet('poplar_row', s, l + x, { y: 0.2, sx: k * 1.1, sy: k, sz: k * 1.1, yaw }), again = []; for (let s = -3300; s > -3458; s -= 11 + r() * 9) again.push([s, 0.8 + r() * 0.5, r() * 6, r() * 6]);
    for (let s = a; s > Math.max(b, -3290); s -= 11 + r() * 9) tree(s, 0.8 + r() * 0.5, r() * 6, r() * 6); if (b === FROM) for (let q = 0; q < 6; q++) for (const [s, k, x, yaw] of again) if (s - q * 168 > FROM + 40) tree(s - q * 168, k, x, yaw);
  }
  const out = course.axes(END); for (const [a, b, w, h, d] of [[-5200, -2300, 2600, 210, 700], [-6400, 1700, 2300, 260, 800], [-4300, 1500, 1500, 90, 500], [-6900, -900, 1500, 130, 500], [-7400, 3600, 2600, 330, 900], [-3600, -2600, 1400, 120, 600]]) { const [x, z] = out.at(a, b); P.add('isle', { x, y: -3, z, sx: w, sy: h, sz: d, yaw: a * 0.01, base: 0, col: harbour.NEON.jade, from: FROM, to: 900 }); }
  // the gate of light at the line
  on('gate', END, 0, 0, { col: lin('#ffe2b0', 1.5), r: 20, yaw: Math.PI }); P.light(END, 0, 11, lin('#ffe8c0'), 16, 2, 20, 2); for (const sd of [-1, 1]) P.light(END, sd * 12, 5, lin('#ffe0b0'), 9, 2, 10);
}

/** What moves: everything of the harbour, and over the fields a flight of white birds that keeps pace for a while. */
export function alive(place) {
  const town = harbour.alive(place), c = place.plain, row = {};
  let was = 0;
  return (t, h, s) => {
    place.loop?.('bridge-ropes', s > AT.land && h > 0 ? 0.16 : 0, 1); place.loop?.('fields-bed', 0.42 * sstep(-300, -900, s)); if (was > -860 && s <= -860 && h > 0) place.say?.('fields-birds', { volume: 0.5 }); was = s;
    town(t, h, s); if (s > EDGE - 40) return; place.flock.visible = true;
    for (let i = 0; i < place.birds.length; i++) { const b = place.birds[i], arm = (i % 2 ? 1 : -1) * Math.ceil(i / 2), a = s - 74 - Math.sin(t * 0.13) * 26 + Math.abs(arm) * 3.4 + Math.sin(t * 0.7 + i) * 0.8, lat = -26 + Math.sin(t * 0.17) * 15 + arm * 3.1, q = c.row(a, row); b.x = q.x + Math.cos(q.th) * lat; b.z = q.z + Math.sin(q.th) * lat; b.y = 15 + Math.sin(t * 0.31) * 3 + Math.sin(t * 0.9 + i * 0.8) * 0.5; b.yaw = q.th + Math.PI + Math.cos(t * 0.17) * 0.12; b.size = 1.25; }
  };
}
export const uniforms = harbour.uniforms;

/* ---------------------------------------------------------------- its ground: grass on the dam and the banks, fields under water */
const GRASS = /* glsl */`vec3 grass(vec2 q, float D, vec3 V) { vec4 a = texture(uNoise, q / 2.3), b = texture(uNoise, q / 13.); vec3 c = mix(vec3(.030, .072, .020), vec3(.135, .175, .045), a.r * .6 + b.g * .55); c = mix(c, vec3(.20, .165, .07), smoothstep(.62, .80, b.r) * .5); return c * (.55 + .8 * mix(a.g, .5, 1. - exp(-D * .05))); }`;
export const SIDE = /* glsl */`${GRASS}
void sideMore(int m, float s, float l, float h, float v, vec3 V, vec3 N, float D, vec4 n, vec4 n2, vec3 G, inout vec3 alb, inout vec3 g) {
  alb = grass(vec2(s, l), D, V); float wet = m == 21 ? smoothstep(-.8, -1.4, h) : 0.; alb = mix(alb, vec3(.03, .026, .018), wet * .8); g = alb * uSunCol * pow(sat(dot(-V, uSun)), 4.) * .55 * (1. - wet) + alb * uSunCol * .10 * sat(N.y);
}`;
export const PROP = /* glsl */`${GRASS}
void propMore(int m, vec2 k, vec2 f, vec3 V, vec3 N, float D, float seed, float wake, float nz, inout vec3 alb, inout vec3 g, inout float gloss) {
  alb = grass(vP.xz + uWrap.yz, D, V) * (.45 + .55 * smoothstep(.0, .3, vP.y)); g = alb * uSunCol * pow(sat(dot(-V, uSun)), 4.) * .5; gloss = .1;
}`;
export const BASE = (course) => { const e = course.axes(EDGE - 8), f = (n) => { const s = String(+n.toFixed(5)); return /[.e]/.test(s) ? s : s + '.'; }; return harbour.BASE(course, /* glsl */`
  else if (dot(w - vec2(${f(e.x)}, ${f(e.z)}), vec2(${f(-e.sin)}, ${f(e.cos)})) > 0.) {                       // flooded fields: the whole sky lies in them, broken by rows of young rice
    vec2 e = w - vec2(${f(e.x)}, ${f(e.z)}); float fa = dot(e, vec2(${f(-e.sin)}, ${f(e.cos)})), fb = dot(e, vec2(${f(e.cos)}, ${f(e.sin)})); vec2 q = vec2(fa / 56., fb / 54.), id = floor(q); float grown = step(.68, h21(id + 5.3)) * .80 + .05 + .15 * h21(id + 9.1), k = exp(-D * .010);
    vec4 n1 = texture(uNoise, w / 6.1 + uTime * .010), n2 = texture(uNoise, w.yx / 23. - uTime * .007), n3 = texture(uNoise, w / 71.); vec2 gg = ((n1.ba - .5) * .35 * k + (n2.ba - .5) * .45) * (.35 + .65 * smoothstep(.35, .7, n3.r)); float nv = max(V.y, 0.), F = .10 + .90 * pow(1. - nv, 3.);
    vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; vec2 sh = gg * vec2(.035, .10) / (1. + D * .010); vec3 mir = mix(texture(uM0, mirrorBack(vP, uv) + sh).rgb, texture(uM1, uv + sh * 2.).rgb, .22); col = mir * F * vec3(.97, .98, 1.) + mix(vec3(.010, .020, .022), vec3(.030, .040, .030), uDawn) * uAmb;
    float rows = abs(fract(fb / .9) - .5) * 2., tuft = smoothstep(.35, .75, texture(uNoise, w * vec2(.9, .9)).r), near = smoothstep(90., 25., D), blade = mix(.42, smoothstep(.75, .35, rows) * tuft, near) * grown, cover = sat(blade * mix(1., 1.35, pow(1. - nv, 6.))) * smoothstep(1500., 500., D) * .85;
    vec3 rice = mix(vec3(.060, .135, .030), vec3(.17, .24, .055), n1.r); col = mix(col, rice * (uAmb * .9 + uSunCol * (.10 + .55 * pow(sat(dot(-V, uSun)), 5.))), cover);
    float sp = max(dot(reflect(-V, normalize(vec3(gg.x * .5, 1., gg.y * .5))), uSun), 0.); col += uSunCol * (pow(sp, 700.) * 1.6 + pow(sp, 60.) * .07) * (1. - cover);
  }`); };
