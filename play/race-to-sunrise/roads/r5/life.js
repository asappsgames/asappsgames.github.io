// Puts Northern lake together and moves it: ice, sky and curtains of light with their own materials, head lamps, the crack, the slab, reindeer, and what is heard.
import * as THREE from 'three';
import { V3, clamp, keyed, sstep, lin } from '../../util.js';
import * as G from './glsl.js';
import * as plan from './plan.js';
import { AT, NOW, GAPES, crackLat } from './shape.js';
import { ADD } from '../../place.js';

export const build = plan.build;
const v = (value) => ({ value }), vec4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
/** One set of numbers for all materials of the lake. uDance: the clock of the northern lights. uTip, uUp: see NOW in shape.js. */
const N = { uNorth: v(1), uDance: v(0), uRace: v(0), uTip: v(0), uUp: v(1), uAurA: v(lin('#35ff98', 0.92)), uAurB: v(lin('#8a4dff', 1.05)), uAurC: v(lin('#ff5aa0', 0.9)), uHeadP: v(vec4(G.LAMPS)), uHeadD: v(vec4(G.LAMPS)), uIce: v(null), uDeep: v(null), uTower: v(new THREE.Vector4()), uLip: v(new THREE.Vector4()), uPulse: v(0), uStride: v(0) };
export const uniforms = () => N;

/** How strong the northern lights burn, and how wildly they dance, by metre. */
const NORTH = [[-300, 0.85], [300, 0.95], [1500, 0.95], [2150, 0.75], [AT.out, 1.05], [3100, 1.3], [3520, 1.65], [3900, 1.7], [4080, 1.15], [4500, 0.6], [4950, 0.22], [5300, 0]], RACE = [[1000, 0.12], [AT.out, 0.2], [3050, 0.6], [3500, 1], [3960, 1], [4200, 0.25]], CURTAINS = [74, 148, 222];
const HERD = 26;

export function more(place, { put, keep, material, long, uniforms: U, plan: P }) {
  const { light, plain: course, props } = place, own = place.lake = {}, mat = (vs, fs, more_ = {}, opt = {}) => material(vs, fs, { ...U, ...more_ }, opt), TWO = { side: THREE.DoubleSide };
  const [ice, deep] = light.skies; for (const t of [ice, deep]) { t.wrapS = t.wrapT = t === ice ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 6; t.needsUpdate = true; } N.uIce.value = ice; N.uDeep.value = deep;
  const gap = course.axes(AT.lip), T = P.tower, a = course.row(1236, {}); N.uLip.value.set(gap.x, gap.z, gap.sin, -gap.cos); N.uTower.value.set(T.x + Math.cos(a.th) * 16, T.z + Math.sin(a.th) * 16, Math.cos(a.th + 0.42), Math.sin(a.th + 0.42));
  place.asphalt.material = mat(G.ROAD_VS, G.roadFS(place.road), place.cars, TWO); place.sky.material = mat(SKY_VS, G.SKY_FS, {}, { side: THREE.DoubleSide, depthWrite: false });
  own.disc = put(keep(new THREE.CircleGeometry(8800, 64).rotateX(-Math.PI / 2)), mat(G.LAKE_VS, G.lakeFS(gap), {}, { ...TWO, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 60 }), 6, false);
  const strips = long(plan.banks(course), 1300); own.banks = put(strips.g, mat(G.LONG_VS, G.LONG_FS, {}, TWO), 1);
  // curtains: ribbons of 200 pieces, all in one draw. Seven hang far away round the camera, three stand in the way of the flight
  const n = 200, pos = new Float32Array((n + 1) * 6), ix = []; for (let i = 0; i <= n; i++) { pos.set([i / n, 0, 0, i / n, 1, 0], i * 6); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix); const A = [], B = [], K = [];
  for (const [az, half, dist, ph, hem, high, fold, pow] of [[0.15, 1500, 1250, 0.3, 190, 900, 170, 1.0], [-0.95, 1500, 1350, 2.1, 230, 1000, 190, 0.9], [-1.65, 1700, 1500, 4.4, 200, 1050, 210, 1.05], [-0.4, 1700, 2100, 5.2, 330, 1500, 260, 0.62], [-2.6, 1500, 1400, 1.2, 220, 950, 180, 0.85], [1.3, 1500, 1400, 3.3, 220, 950, 180, 0.8], [2.4, 1500, 1400, 6.1, 220, 950, 180, 0.8]]) { A.push(az, half, dist, ph); B.push(hem, high, fold, pow); K.push(0, 0); }
  for (const [i, m] of CURTAINS.entries()) { A.push(m, 120, 0, 1.7 + i * 2.3); B.push(-0.5, 78, 16, 0.80); K.push(1, 0); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(K), 2)); g.instanceCount = 10; own.curtains = put(g, mat(G.CURTAIN_VS, G.CURTAIN_FS, {}, { ...ADD, side: THREE.DoubleSide }), 9.5); own.strips = g;
  // a herd that runs with you for a while on the last straight
  const src = props.geo.deer, d = keep(new THREE.InstancedBufferGeometry()); d.index = src.index; for (const k in src.attributes) d.setAttribute(k, src.attributes[k]); own.deerA = new THREE.InstancedBufferAttribute(new Float32Array(HERD * 4), 4).setUsage(THREE.DynamicDrawUsage); const E = new Float32Array(HERD * 3), rnd = P.r; own.herd = []; for (let i = 0; i < HERD; i++) { const lead = i / HERD; own.herd.push({ ds: 46 - lead * 88 + (rnd() - 0.5) * 9, lat: 19 + rnd() * 15 + lead * 6, w: rnd() * 6 }); E.set([0.92 + rnd() * 0.3, rnd(), rnd()], i * 3); }
  d.setAttribute('iA', own.deerA); d.setAttribute('iB', new THREE.InstancedBufferAttribute(E, 3)); d.instanceCount = HERD; own.deer = put(d, mat(G.DEER_VS, G.DEER_FS), 2); own.deer.visible = false; own.row = {}; own.steam = place.steam.slice(); own.was = 0; own.burst = 0;
}
const SKY_VS = 'out vec3 vD; void main() { vD = position; vec3 p = position; if (uMir > .5) p.y = -p.y; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.); if (uMir > .5) c.y = -c.y; gl_Position = c.xyww; gl_Position.z = c.w * .99999; vH = 1.; }';

/** Every frame. s: metre of the car. */
export function alive(place) {
  const { course, light, cars } = place, own = place.lake, U = light.U, aur = new V3(); let dance = 0, stepped = 0;
  return (t, h, s) => {
    const north = keyed(NORTH, s), race = keyed(RACE, s), was = own.was; dance += h * (1 + 2.2 * race); own.burst *= Math.exp(-h * 2.6); N.uDance.value = dance; N.uRace.value = race; N.uNorth.value = north + own.burst * 0.8; N.uPulse.value += h * (1.6 + 0.02 * 0); N.uStride.value += h * 11.5;
    if (NOW.n === stepped) { NOW.tip = s > AT.crack ? AT.lip + 6 : 0; NOW.up = s > AT.slab - 330 ? 1 : 0; } stepped = NOW.n; N.uTip.value = NOW.tip; N.uUp.value = NOW.up;                                                             // no race runs (car picker, start screen): everything stands as after the crack
    // the northern lights are a lamp: they colour the night and everything in it
    const inside = U.uTun.value; aur.copy(N.uAurA.value).multiplyScalar(0.62).addScaledVector(N.uAurB.value, 0.38 + 0.2 * Math.sin(dance * 0.21)); U.uAmb.value.addScaledVector(aur, (0.030 * north + 0.5 * own.burst) * (1 - inside)); U.uSkyMid.value.addScaledVector(aur, 0.030 * north * (1 - inside)); U.uSkyTop.value.addScaledVector(aur, 0.020 * north * (1 - inside));
    // head lamps, from the numbers the road has anyway
    const near = cars.uNear.value, y = course.y(s) + 0.66; for (let i = 0; i < G.LAMPS; i++) { const c = cars.uCars.value[i], k = cars.uCarK.value[i], p = N.uHeadP.value[i], d = N.uHeadD.value[i]; p.set(c.x + c.z * 1.9, i ? 0.66 + course.y(s) : y, c.y - c.w * 1.9, i < near ? k.z * (i ? 0.7 : 0.95) * (1 - 0.8 * U.uDawn.value) : 0); d.set(c.z, -0.035, -c.w, 0); }
    // steam stands over the open places of the crack once it has torn them
    if (NOW.tip !== own.tip) { own.tip = NOW.tip; place.steam = own.steam.concat(GAPES.filter(([m]) => m < NOW.tip).flatMap(([m, len]) => [-0.3, 0, 0.3].map((q) => [m + q * len, crackLat(m + q * len), 0.1]))); }
    if (h > 0 && place.fx && NOW.tip > AT.crack && NOW.tip < AT.lip && s < AT.lip) { // splinters and snow fly where the crack runs
      const fx = place.fx, A = own.p ||= new V3(), B = [own.r ||= new V3(), own.u ||= new V3(), own.f ||= new V3()], q = fx.fx; for (let i = 0; i < 5; i++) { const m = NOW.tip - q() * 9; course.place(m, crackLat(m) + (q() - 0.5) * 1.2, 0.05, A, ...B); const f = B[2], R = B[0], v = 14 + q() * 30, a = (q() - 0.5) * 11; fx.spark(A.x, A.y, A.z, f.x * v + R.x * a, 4 + q() * 11, f.z * v + R.z * a, 0.8 + q() * 0.8, A.y, 0.014 + q() * 0.030, 1); if (i < 3) fx.puff(A.x, A.y, A.z, f.x * v * 0.6 + R.x * a * 0.5, 2 + q() * 5, f.z * v * 0.6 + R.z * a * 0.5, 0.7 + q() * 0.7, 0.3, 1.6 + q() * 1.4, 0.13 + 0.05 * north, 0.17 + 0.08 * north, 0.24, 0.30, A.y - 0.2); }
    }
    own.curtains.visible = north > 0.004 && inside < 0.5; own.strips.instanceCount = s > AT.out && s < AT.touch + 40 ? 10 : 7;
    if (h > 0) for (const m of CURTAINS) if (was < AT.lip + m && s >= AT.lip + m && s - was < 30) { own.burst = 1; place.kick?.(0.7, 0); if (m === CURTAINS[0]) place.say?.('lake-lights', { volume: 0.7 }); }
    // reindeer: they start when you come, and you overtake them
    own.deer.visible = s > 5050 && s < 6400; if (own.deer.visible) { if (was <= 5050 || own.run === undefined || s < was - 50) own.run = 5400; own.run += h * 21; const D = own.deerA; for (let i = 0; i < HERD; i++) { const q = own.herd[i], m = own.run + q.ds, a = course.row(m, own.row), lat = q.lat + Math.sin(t * 0.5 + q.w) * 1.2; D.setXYZW(i, a.x + Math.cos(a.th) * lat, 0, a.z + Math.sin(a.th) * lat, a.th + Math.sin(t * 0.5 + q.w) * 0.06); } D.needsUpdate = true; }
    // what is heard
    const L = place.loop; if (L) { L('lake-cave', 0.5 * inside); const near_ = s > AT.crack + 30 && s < AT.lip ? 1 : 0; L('lake-break', near_ * (h > 0 ? 0.62 : 0.2), 0.96 + 0.08 * Math.sin(t * 3)); const herd = own.deer.visible ? Math.exp(-Math.abs(own.run - s) / 60) : 0; L('lake-deer', 0.5 * herd); }
    if (h > 0 && s - was < 30) { if (was < AT.crack + 14 && s >= AT.crack + 14) { place.say?.('lake-crack', { volume: 0.9 }); place.kick?.(1.6, 0.4); } if (was < AT.slab - 250 && s >= AT.slab - 250) { place.say?.('lake-crack', { volume: 0.7, rate: 0.6 }); place.kick?.(0.9, 0); } for (const m of [420, 1010, 1450]) if (was < m && s >= m) place.say?.('lake-ice', { volume: 0.5, rate: 0.9 + 0.2 * ((m * 0.618) % 1) }); } own.was = s;
  };
}
