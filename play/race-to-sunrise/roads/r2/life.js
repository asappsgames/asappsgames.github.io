// Puts the red canyon together and keeps it alive: own meshes and materials, headlights that reach the rock, the light that comes down the cliffs, train, dust, stars.
import * as THREE from 'three';
import * as G from './glsl.js';
import { SKY_VS, CARS } from '../../shaders.js';
import { V3, TAU, clamp, lerp, sstep, damp, keyed, rng } from '../../util.js';
import { fill } from './plan.js';
import { landMesh, trackLat } from './land.js';
import { Air } from './dust.js';
import { Train, SET } from './train.js';
import { DEVILS, devilLat, NOW } from './live.js';

const TWO = { side: THREE.DoubleSide }, ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, STARS = 4200;
// the light of the morning, by metres of the road: [metre, value]
const SCRIPT = {
  line: [[2300, 120], [2430, 92], [3000, 60], [3300, 44], [3800, 30], [4300, 16], [4640, 7], [4960, -3], [5300, -12]],   // above this height the rock stands in the sun
  soft: [[2300, 10], [4300, 6], [4900, 5]], sunlit: [[2320, 0], [2430, 0.75], [3400, 1]], venus: [[2300, 0], [2700, 0.45], [3500, 0.85], [4400, 0.45], [5200, 0.1]], cloud: [[2100, 0], [2440, 0.35], [3400, 0.85], [4600, 1]], milky: [[1100, 1], [2100, 1], [3200, 0.5], [4200, 0.1]],
  storm: [[880, 0.10], [1060, 0.95], [1190, 0.95], [1300, 0.22], [2050, 0.10], [2060, 0], [2430, 0], [3480, 0.02], [3640, 0.26], [4500, 0.24], [5000, 0.12]], wind: [[900, 5], [1080, 13], [1200, 13], [1320, 3], [3300, 4], [3500, 7], [5000, 4]], disc: [[4100, 0], [4500, 0.5], [5000, 1]],
};
const FIRE = [[2430, new V3(3.2, 0.62, 0.20)], [3300, new V3(4.6, 1.15, 0.34)], [4300, new V3(5.4, 1.75, 0.55)], [5000, new V3(5.8, 2.35, 0.82)], [5900, new V3(6.0, 2.9, 1.10)]];
let at; const mix3 = (K, x, o) => { let i = 1; while (i < K.length - 1 && x > K[i][0]) i++; return o.copy(K[i - 1][1]).lerp(K[i][1], clamp((x - K[i - 1][0]) / (K[i][0] - K[i - 1][0]), 0, 1)); };

/** numbers: AT, CUT, PLAIN, FLOOR, road. The second side of this road (r2b) also brings its own fill, land, Train, script, fire, devils, shows (what can be seen from metre s) and hear (sounds by metre). */
export function build(plan, numbers) { at = { fill, land: landMesh, Train, SET, script: SCRIPT, fire: FIRE, devils: DEVILS, shows: (s, { AT }) => ({ plain: !(s > AT.narrows + 60 && s < AT.out - 40), floor: s > AT.out - 160 && s < 4900 }), ...numbers }; plan.canyon = at.fill(plan, numbers); }
export const uniforms = () => { const v = (value) => ({ value }), four = (n) => Array.from({ length: n }, () => new THREE.Vector4()); return { uCliff: v(null), uSand: v(null), uLampAt: v(four(G.LAMPS)), uLampTo: v(four(G.LAMPS)), uTrain: v(new THREE.Vector4()), uTrainCol: v(new V3(3.4, 1.15, 0.26)), uFire: v(new THREE.Vector4(200, 8, 0, 0)), uFireCol: v(new V3()), uStarCol: v(new V3()), uDust: v(0) }; };

/** Own meshes and materials: see place.js. */
export function more(place, { put, keep, material, long, uniforms: U, shared, plan }) {
  const { light, props, plain: course } = place, { AT, CUT, PLAIN, FLOOR, road, SET } = at, mat = (vs, fs, more = {}, opt = {}) => material(vs, fs, { ...U, ...more }, opt), C = place.canyon = { fire: new V3(), G: plan.canyon.G };
  // pictures: loaded as if they were skies, used as what they are
  const [milky, cliff, sand] = light.skies; for (const t of [cliff, sand]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; } milky.wrapS = THREE.RepeatWrapping; U.uCliff.value = place.U.uCliff.value = cliff; U.uSand.value = place.U.uSand.value = sand; light.skies = [light.skies[3], light.skies[3]];

  // the road, and everything long
  place.asphalt.material = mat('in vec2 aR; in float aW; out vec3 vP, vN, vR; void main() { vP = position; vN = normal; vR = vec3(aR, aW); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', G.roadFS({ start: road.start, finish: road.finish, pools: road.pools, ramp: [AT.lip - 34, AT.lip + 1], extra: at.paint }), place.cars, TWO);
  const land = long(at.land(course, AT, CUT, PLAIN), 1300); put(land.g, mat(G.LONG_VS, G.LONG_FS(AT.tunnel), {}, TWO), 3, false);

  // rock and things: every kind one draw call (two with its simple body for the distance)
  const rock = mat(G.ROCK_VS, G.ROCK_FS, {}, TWO), R = C.roll = { uRoll: { value: 0 }, uSignal: place.signal, uGlowK: { value: 1 } }, thing = mat(G.THING_VS, G.THING_FS, R, TWO), own = plan.own, missing = [];
  for (const [kind] of SET) (own[kind] ||= []).push({ x: 0, y: -900, z: 0, yaw: 0, sx: 1, sy: 1, sz: 1, base: 0, col: new V3(1, 1, 1), seed: (own[kind].length * 0.37) % 1, s: null, lat: 999, dir: 0, street: 0, r: 14 });
  for (const kind in own) {
    const g = props.geo[kind]; if (!g) { missing.push(kind); continue; } const isRock = ROCKS.test(kind), big = isRock && !/bould|shelf|stack/.test(kind); for (const q of own[kind]) if (q.s === null && q.lat === 0) q.lat = 999;
    place.kits.add(kind, g, isRock ? rock : thing, own[kind], { range: RANGE[kind] ?? (big ? 1500 : isRock ? 560 : 420), order: isRock ? 2 : 1, mirror: false, wet: 0, far: props.geo[kind + '_far'], farFrom: isRock ? (/butte|mesa|gate/.test(kind) ? 1100 : /needle|fin/.test(kind) ? 420 : big ? 170 : 90) : 110 });
  }
  if (missing.length) console.log('r2: no body for', missing.join(' '));
  for (const K of place.kits.all) if (K.mir) K.mir.m.visible = false;
  // what stands inside the tunnel must not be hidden with the world outside: it is filed under the metre of the way out, its light under its own
  for (const kind in own) { const K = place.kits.by[kind]; if (!K) continue; K.items.forEach((q, i) => { if (q.real !== undefined) { K.D[i * 16 + 12] = q.real; } }); }

  // the plain and the bottom of the gorge
  const flat = (y, fs, geo, order) => put(keep(geo), mat(`uniform float uY; out vec3 vP; void main() { vP = position + vec3(${geo.userData.follow ? 'uCam.x, uY, uCam.z' : '0., uY, 0.'}); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); vH = 1.; }`, fs, { uY: { value: y } }, TWO), order, false);
  const disc = new THREE.CircleGeometry(8600, 60).rotateX(-Math.PI / 2); disc.userData.follow = true; C.plain = flat(PLAIN, G.plainFS(C.G), disc, 6);
  const { gp } = plan.canyon, corner = [[-620, -2600], [-620, 760], [620, -2600], [620, 760]].map(([a, b]) => gp(a, b)), fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(corner.flatMap(([x, z]) => [x, 0, z]), 3)); fg.setIndex([0, 1, 2, 1, 3, 2]); C.floor = flat(FLOOR, G.floorFS(C.G), fg, 5);

  // the night: Milky Way, single stars, dawn
  const dir = (az, el) => new V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)), A = dir(-2.74, 0.40), B = dir(0.16, 0.62), n = new V3().crossVectors(A, B).normalize(), X = new V3().crossVectors(n, A), gal = new THREE.Matrix3().set(X.x, X.y, X.z, n.x, n.y, n.z, A.x, A.y, A.z);
  C.sky = { uMilky: { value: milky }, uGal: { value: gal }, uDawnK: { value: new THREE.Vector4(0, 0, 0.8, 1) }, uDisc3: { value: new V3() }, uFarFire: { value: new V3() } }; place.sky.material = mat(SKY_VS, G.SKY_FS, C.sky, { side: THREE.DoubleSide, depthWrite: false }); place.sky.userData.mirror = false;
  const r = rng(77), P = [], S = [], inv = gal.clone().transpose(), q = new V3(), tones = [[0.62, 0.75, 1.25], [0.85, 0.92, 1.1], [1, 1, 1], [1.15, 0.95, 0.70], [1.25, 0.72, 0.45]];
  for (let i = 0; P.length < STARS * 3 && i < STARS * 5; i++) { if (r() < 0.52) { const l = (r() - 0.5) * TAU, b = (r() + r() + r() - 1.5) * 0.30; q.set(Math.sin(l) * Math.cos(b), Math.sin(b), Math.cos(l) * Math.cos(b)).applyMatrix3(inv); } else { const z = r() * 2 - 1, a = r() * TAU, w = Math.sqrt(1 - z * z); q.set(w * Math.cos(a), z, w * Math.sin(a)); } if (q.y < 0.01) continue; const m = Math.pow(r(), 7), size = 0.85 + 0.55 * r() + 3.4 * m, k = (0.22 + 0.55 * r() * r() + 2.6 * m) * 0.9, t = tones[Math.floor(r() * 5)]; P.push(q.x, q.y, q.z); S.push(size, t[0] * k, t[1] * k, t[2] * k); }
  const sg = keep(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('aStar', new THREE.Float32BufferAttribute(S, 4)); C.px = { value: 1.6 }; const stars = C.stars = new THREE.Points(sg, mat(G.STAR_VS, G.STAR_FS, { uPx: C.px }, { ...ADD, depthTest: true })); stars.frustumCulled = false; stars.matrixAutoUpdate = false; stars.renderOrder = 9.5; stars.userData.mirror = false; place.world.scene.add(stars); place.meshes.push(stars);

  C.air = new Air({ put, keep, material: (vs, fs, u, o) => mat(vs, fs, u, o) }); C.train = new at.Train(place, C.air, AT, Object.fromEntries(SET.map(([k]) => [k, place.kits.by[k] && { items: place.kits.by[k].items, write: (i) => { const K = place.kits.by[k]; place.kits.write(K, i); K.D[i * 16 + 12] = C.train.head; } }])));
}
const ROCKS = /^(wall|rim|shelf|fin|needle|stack|butte|mesa|bould|arch|gate|mouth)/, RANGE = { gate: 2600, arch: 700, mouth: 900, pole: 460, hook: 420, hang: 360, lamp: 520, cactus: 330, cactus2: 280, agave: 160, bush: 200, grass: 120, post: 330, marker: 260, board: 380, span: 1500, broken: 700, ramp: 700, truss: 1500, tower: 1500, obelisk: 1200, startgate: 500, house: 700, pumps: 600, sunsign: 900, watertower: 700, windmill: 600, truck: 400, frame: 560, ringstone: 500 };

/** Every frame: t clock, h seconds passed, s metre of the car. */
export function alive(place) {
  const C = place.canyon, { light, plain: course } = place, { U } = light, u = place.U, { AT, script: SCRIPT, fire: FIRE, devils: DEVILS } = at, scene = at, { air, train } = C, P = new V3(), eye = U.uCam.value, last = new V3(), eyeV = new V3(), ahead = new V3(0, 0, -1), wind = new V3(), lit = new V3(), who = [], row = {}; const heard = { s: 0, head: 0 }, moved = { m: 0, x: 0, z: 0 }; let was = null, blow = 0; const cars = place.cars.uCars.value, K = place.cars.uCarK.value, old = Array.from({ length: CARS }, () => ({ x: 0, z: 0, v: 0, s: 0 }));
  /** metre and lat of a point near metre s */
  const find = (x, z, s) => { for (let i = 0; i < 3; i++) { const r = course.row(s, row), a = (x - r.x) * Math.sin(r.th) - (z - r.z) * Math.cos(r.th), l = (x - r.x) * Math.cos(r.th) + (z - r.z) * Math.sin(r.th); s += a / clamp(1 - r.kap * l, 0.5, 2); if (Math.abs(a) < 0.2) { row.l = l; break; } row.l = l; } row.s = s; return row; };
  const roadY = (s, l) => (course.inAir(s) ? course.fly.h(s) : course.y(s) - l * Math.sin(course.row(s, {}).bank)), sandAt = (s, l) => { let k = 0.16 + 0.75 * sstep(course.hw(s) - 3.4, course.hw(s) - 1.2, Math.abs(l)); for (const p of place.road.pools) { const a = (s - p[0]) / (p[2] / 2), b = (l - p[1]) / (p[3] / 2 + 0.7); if (a * a + b * b < 1) k = 1.6; } return k; };

  return (t, h, s) => {
    // the endless end of the road: the world was moved back by some metres, what is in the air moves with it. Any other jump is a new start
    const w0 = U.uWrap.value, dx = moved.x - w0.y, dz = moved.z - w0.z; if (dx || dz) { moved.x = w0.y; moved.z = w0.z; if (w0.x > moved.m) { air.shift(dx, dz); last.x += dx; last.z += dz; for (const o of old) { o.x += dx; o.z += dz; } was = s; } } moved.m = w0.x; if (was !== null && Math.abs(s - was) > 120) air.clear(); was = s; const night = U.uStars.value, W = u.uFire.value;
    // the script of the morning
    W.set(keyed(SCRIPT.line, s), keyed(SCRIPT.soft, s), keyed(SCRIPT.sunlit, s), 0); mix3(FIRE, s, u.uFireCol.value); C.fire.copy(u.uFireCol.value).multiplyScalar(W.z * sstep(W.x - 6, W.x + 6, course.y(s) + 6) * (1 - U.uTun.value)); u.uStarCol.value.set(0.036, 0.052, 0.112).multiplyScalar(night * 1.0 + 0.4 * (1 - night) * (1 - U.uDawn.value));
    { const T = u.uTrain.value, near = T.w * sstep(60, 16, Math.abs(T.z)) * sstep(T.x - 20, T.x + 10, s) * sstep(T.y + 40, T.y, s) * (0.8 + 0.2 * Math.sin(t * 23) * Math.sin(t * 7.3)); U.uAmb.value.x += 0.34 * near; U.uAmb.value.y += 0.12 * near; U.uAmb.value.z += 0.02 * near; }                                 // the fire of the train on the paint of the cars
    const storm = keyed(SCRIPT.storm, s) * (1 - U.uTun.value), w = keyed(SCRIPT.wind, s), th = course.th(s) + 1.25; wind.set(Math.sin(th) * w, 0, -Math.cos(th) * w); u.uDust.value = clamp(0.25 + storm, 0, 1); C.sky.uDawnK.value.set(keyed(SCRIPT.venus, s), keyed(SCRIPT.cloud, s), lerp(0.8, 1, U.uDawn.value), keyed(SCRIPT.milky, s)); C.sky.uDisc3.value.copy(U.uSunCol.value).multiplyScalar(1.6 * keyed(SCRIPT.disc, s)).add(P.set(1.6, 0.5, 0.1).multiplyScalar(keyed(SCRIPT.disc, s) * (1 - U.uDawn.value))); C.sky.uFarFire.value.copy(u.uFireCol.value).multiplyScalar(0.060 * W.z); C.px.value = clamp(light.R.uScreen.value.y / 900, 1, 2.6);
    { const see = scene.shows(s, scene); C.plain.visible = see.plain; C.floor.visible = see.floor; } C.stars.visible = night > 0.01 && U.uTun.value < 0.9;

    // the camera, from its own track
    eyeV.subVectors(eye, last).multiplyScalar(h > 0 ? 1 / h : 0); if (eyeV.length() > 220) eyeV.set(0, 0, 0); last.copy(eye);
    P.set(cars[0].x - eye.x, 0, cars[0].y - eye.z); if (P.lengthSq() > 0.01) ahead.copy(P.normalize());

    // headlights: the player and the two others that are nearest to the camera, for rock and things; glows of all lamps in the dusty air; sand behind the wheels
    who.length = 0; const beams = (0.05 + 0.34 * storm + 0.05 * (s > AT.narrows && s < AT.tunnel ? 1 : 0)) * (1 - U.uDawn.value), hero = cars[0], thick = clamp(0.35 + storm * 1.2, 0, 1.3), dawn = U.uDawn.value;
    for (let i = 0; i < CARS; i++) {
      const c = cars[i], k = K[i], o = old[i]; if (c.y < -9000 || i === CARS - 1) { o.x = 1e6; continue; } const f = find(c.x, c.y, i ? s + (c.x - hero.x) * hero.z - (c.y - hero.y) * hero.w : s), cs = f.s, l = f.l, y = roadY(cs, l), dx = c.z, dz = -c.w; const v = h > 0 && o.x < 1e5 ? Math.hypot(c.x - o.x, c.y - o.z) / h : 0; o.v = v < 160 ? damp(o.v, v, 12, h) : o.v; o.x = c.x; o.z = c.y;
      const d = Math.hypot(c.x - eye.x, c.y - eye.z), sl = (course.y(cs + 14) - course.y(cs)) / 14; who.push([i ? d + 6 : 0, c.x + dx * 2.1, y + 0.68, c.y + dz * 2.1, dx, sl - 0.045, dz, i ? k.z * 5.2 : k.z * 2.6]);
      const tail = k.y * (i ? 1 : 0.5) * (1 - 0.6 * dawn); if (d > 5) { if (d > 7) air.glow(c.x - dx * 2.4, y + 0.75, c.y - dz * 2.4, 2.6 + 1.6 * thick, 1.0 * tail * thick, 0.05 * tail * thick, 0.02 * tail * thick, 0.006); if ((c.x - eye.x) * dx + (c.y - eye.z) * dz < 0) for (const e of [-0.62, 0.62]) air.glow(c.x + dx * 2.5 - dz * e, y + 0.62, c.y + dz * 2.5 + dx * e, i ? 1.8 : 0.7, 0.8 * k.z, 0.64 * k.z, 0.46 * k.z, 0.004); }
      if (k.x < 0.5 && k.z > 0.02 && d < 170 && (c.x - eye.x) * ahead.x + (c.y - eye.z) * ahead.z > 2) { // a cone the camera sits in would only be a grey veil
        const air_ = k.z * beams * (i ? 2.0 : 0.62); for (const e of [-0.62, 0.62]) air.beam(c.x + dx * 2.2 - dz * e, y + 0.62, c.y + dz * 2.2 + dx * e, dx - dz * e * 0.05, sl - 0.012, dz + dx * e * 0.05, 30, 4.6, air_); }
      if (h > 0 && k.x < 0.5 && o.v > 9 && d < 150) { // sand from the rear wheels, in the light of what stands around it
        const many = (i ? 34 : 46) * h * (0.5 + 0.5 * U.uFine.value) * clamp(o.v / 50, 0.2, 1.2), sa = sandAt(cs, l); let n = Math.floor(many + air.fx()); while (n-- > 0) {
          const sd = air.fx() < 0.5 ? -1 : 1, a = sd * (0.5 + air.fx() * (1.2 + 4.2 * Math.max(0, sa - 1))), rx = -dz, rz = dx, kv = 0.34 + 0.2 * air.fx(), up = 0.7 + air.fx() * (1.4 + 4.2 * Math.max(0, sa - 0.9)), am = U.uAmb.value, st = u.uStarCol.value, fi = C.fire, tr = u.uTrain.value.w * 0.05; place.ground.at(cs, l, RGB);
          const lr = am.x * 1.1 + am.z * 0.35 + st.z * 0.5 + RGB[0] * 0.5 + 0.17 * tail + tr + fi.x * 0.26 + (i ? 0.05 : 0.02), lg = am.y * 1.0 + am.z * 0.25 + st.z * 0.4 + RGB[1] * 0.5 + 0.030 * tail + tr * 0.4 + fi.y * 0.26 + (i ? 0.04 : 0.016), lb = am.z * 0.75 + st.z * 0.4 + RGB[2] * 0.5 + tr * 0.1 + fi.z * 0.26 + (i ? 0.03 : 0.012);
          air.puff(c.x - dx * 1.7 + rx * sd * 0.84, y + 0.15, c.y - dz * 1.7 + rz * sd * 0.84, dx * o.v * kv + rx * a, up, dz * o.v * kv + rz * a, 0.7 + air.fx() * 0.9 + sa * 0.3, 0.25, 1.5 + o.v * 0.012 + sa * 1.1 + air.fx(), 0.95 * lr, 0.62 * lg, 0.40 * lb, clamp(0.20 + 0.34 * sa, 0, 0.75) * (i ? 1 : 0.62), y - 0.1, 0.5, 2.4);
        }
      }
    }
    who.sort((a, b) => a[0] - b[0]); for (let i = 0; i < G.LAMPS; i++) { const q = who[i], A = u.uLampAt.value[i], B = u.uLampTo.value[i]; if (!q) { A.w = 0; continue; } A.set(q[1], q[2], q[3], q[7]); const n = Math.hypot(q[4], q[5], q[6]); B.set(q[4] / n, q[5] / n, q[6] / n, 0); }

    // sheets of dust that the wind drives over the road
    blow += h * (storm > 0.3 ? 9 : storm > 0.15 ? 4 : 0) * (0.5 + 0.5 * U.uFine.value); while (blow > 1) { blow -= 1; const d = 30 + air.fx() * 130, q = course.place(s + d, (air.fx() - 0.62) * 46, 0, P), am = U.uAmb.value, k = 1.7, fi = C.fire; air.puff(q.x, q.y + 1 + air.fx() * 5, q.z, wind.x, 0, wind.z, 3.2 + air.fx() * 1.6, 7, 13 + air.fx() * 6, 0.20 * storm + am.x * k + fi.x * 0.10, 0.10 * storm + am.y * k * 0.7 + fi.y * 0.08, 0.055 * storm + am.z * k * 0.5 + fi.z * 0.07, 0.20 + 0.22 * storm, q.y - 0.5, 0, 0.4); }

    // dust devils: columns of sand that turn, gold where the sun reaches them
    let whirl = 0; for (const d of DEVILS) { const far = d.s - s; if (far < -30 || far > 520) continue; const lat = devilLat(d, NOW.t), q = course.place(d.s, lat, 0, P), am = U.uAmb.value, fi = u.uFireCol.value, many = U.uFine.value > 0.5 ? 26 : 16; whirl = Math.max(whirl, Math.exp(-Math.abs(far) / 40));
      for (let i = 0; i < many; i++) { const k = i / many, up = 0.3 + 17 * Math.pow(k, 1.25), wide = 0.45 + 2.5 * k * k + 0.4 * Math.exp(-k * 9), a = t * (5.2 - 2.4 * k) * d.spin + i * 2.4, sway = 0.9 * k * Math.sin(t * 0.9 + k * 4 + d.phase), lit = (0.75 + 0.45 * Math.sin(a + 1)) * (1.1 - 0.4 * k); air.still(q.x + Math.cos(a) * wide + sway, q.y + up, q.z + Math.sin(a) * wide + sway * 0.6, 0.8 + 1.5 * k + 0.9 * Math.exp(-k * 9), 0.30 * am.x + fi.x * 0.30 * lit, 0.22 * am.y + fi.y * 0.27 * lit, 0.14 * am.z + fi.z * 0.22 * lit, 0.80 * (1 - k * 0.62), a * 0.8 + i, q.y - 0.4); } }

    // the train
    const mode = train.update(t, h, s, u.uTrain.value); C.roll.uRoll.value = train.roll; C.roll.uGlowK.value = 1 - 0.35 * dawn; const a = train.at, f = train.fw; place.beams.visible = train.shown && dawn < 0.6; if (train.shown) { P.set(a.x + f.x * 90, a.y - 2, a.z + f.z * 90); place.beam(0, a.x + f.x * 12.4, a.y + 3.15, a.z + f.z * 12.4, P, 95, 9); air.glow(a.x + f.x * 12.8, a.y + 3.15, a.z + f.z * 12.8, 7, 2.6, 2.1, 1.5, 0.0012); if (mode === 'side') for (let i = 0; i < 4; i++) air.glow(a.x - f.x * (45 + i * 30), a.y + 2.4, a.z - f.z * (45 + i * 30), 9, 0.16, 0.05, 0.010, 0.002); }
    // what one hears of all this
    const L = place.loop, me = NOW.race?.me; if (L) { const say = (n, v, r = 1) => { if (v > 0.01 || heard[n]) L(n, v, r); heard[n] = v > 0.01; }, near = train.shown ? Math.exp(-Math.max(0, Math.min(...[0, 60, 120].map((b) => Math.hypot(a.x - f.x * b - eye.x, a.z - f.z * b - eye.z, a.y - eye.y))) - 14) / 42) : 0, v = clamp((me?.v || 0) / 60, 0, 1.3), run = s > 39 && me && !me.air ? v : 0;
      say('canyon-train', 0.62 * near, 0.9 + train.v * 0.003); say('canyon-storm', 0.55 * clamp(storm * 1.1 - 0.15, 0, 1)); say('canyon-sand', 0.50 * run * clamp((me ? sandAt(s, me.lat) : 0) - 0.45, 0, 1), 0.8 + 0.3 * v); say('canyon-echo', 0.42 * U.uTun.value * run, 0.8 + 0.25 * v); say('canyon-gallery', me?.cut ? 0.45 * run : 0, 0.8 + 0.3 * v); say('canyon-devil', 0.5 * whirl * (s > 39 ? 1 : 0), 0.9 + 0.3 * NOW.whirl); }
    if (h > 0 && !scene.hear && s < 1100) { if (s > 830 && s < 900) place.hint?.('sand'); else if (s > 1000) place.hintDone?.('sand'); }                                                                       // the second drift: the first quiet moment to explain it
    if (scene.hear) scene.hear(place, { t, h, s, was: heard.s, me, whirl, C }); else if (h > 0 && place.say) { const by = (m) => heard.s < m && s >= m && s - heard.s < 30; if (by(330) || by(2600)) place.say('canyon-whistle', { volume: 0.55, rate: by(330) ? 1 : 0.94 }); if (by(AT.lip - 34)) place.say('canyon-planks', { volume: 0.7 }); if (by(AT.finish + 70)) place.say('canyon-eagle', { volume: 0.45 }); if (s < 39 && train.head > -200 && heard.head <= -200) place.say('canyon-whistle', { volume: 0.22, rate: 0.9 }); } heard.s = s; heard.head = train.head;
    lit.set(0.30, 0.18, 0.10).multiplyScalar(0.35 + storm * 0.5).addScaledVector(U.uAmb.value, 0.8).addScaledVector(C.fire, 0.12); air.flush(h, eye, ahead, eyeV, wind, storm * (place.calm ? 0.3 : 0.9), lit);                                                              // fewer flying grains for people who asked for less motion
  };
}
const RGB = [0, 0, 0];
