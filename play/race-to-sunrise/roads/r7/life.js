// Puts Old town together and keeps it alive: own meshes and materials, headlights that reach the walls, the light of the morning, washing, boats, doves, shafts of sun, dust.
import * as THREE from 'three';
import * as G from './glsl.js';
import { SKY_VS, CARS } from '../../shaders.js';
import { V3, TAU, clamp, lerp, sstep, damp, keyed, rng } from '../../util.js';
import { fill } from './plan.js';
import { AT, CUT, POOLS } from './shape.js';
import { STEP, NOW } from './live.js';                                                                                                                                                          // the numbers of r7; another road through a town hands in its own (see build)

const TWO = { side: THREE.DoubleSide }, ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, OVER = { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor }, STARS = 2600, PUFFS = 120;
// the light of the morning, by metres of the road: [metre, value]
const SCRIPT = {
  sun: [[AT.out - 40, 0], [AT.square + 30, 0.55], [AT.alley, 0.75], [AT.lip, 1]], high: [[AT.out, 66], [AT.square + 20, 58], [AT.alley, 52], [AT.lip, 46], [AT.lip + 90, 6], [AT.touch, -20]], slope: [[AT.square, 0.34], [AT.touch, 0.36], [AT.foot, 0.44], [AT.quay, 0.32], [AT.mole, 0.12]],
  lit: [[AT.needle, 1], [AT.out, 0.95], [AT.alley, 0.7], [AT.touch, 0.42], [AT.quay, 0.22], [AT.mole, 0.10]], cloud: [[AT.needle, 0.0], [AT.out - 60, 0.5], [AT.square, 1]], disc: [[AT.lip - 60, 0], [AT.lip, 1]], dust: [[AT.lip, 0.2], [AT.foot, 1], [AT.quay, 0.7], [AT.mole, 0]],
};
const FIRE = [[AT.square, new V3(4.2, 1.25, 0.46)], [AT.lip, new V3(5.0, 1.75, 0.58)], [AT.touch, new V3(4.0, 1.5, 0.50)], [AT.quay, new V3(4.2, 1.95, 0.76)], [AT.finish, new V3(4.6, 2.1, 0.80)]], mix3 = (K, x, o) => { let i = 1; while (i < K.length - 1 && x > K[i][0]) i++; return o.copy(K[i - 1][1]).lerp(K[i][1], clamp((x - K[i - 1][0]) / (K[i][0] - K[i - 1][0]), 0, 1)); };
let scene;

/** What r7 is made of. The second side (r7b) brings its own: fill, AT, CUT, script, fire, zones of the street, stairs, shows (what can be seen from metre s), hear (sounds and hints), shafts (metre from which sun falls through the alleys), shore (a metre at the quay), more and frame (own meshes, and what moves them). */
const R7 = (road) => ({
  AT, CUT, fill, script: SCRIPT, fire: FIRE, stairs: [AT.touch + 2, AT.foot - 16], shafts: AT.foot - 10, shore: AT.quay + 200,
  zones: { slabs: [[12, 114], [AT.market - 8, AT.portico + 8], [AT.out - 4, AT.alley + 2], [AT.alley + 46, AT.lip + 2], [AT.land - 2, AT.touch + 3], [AT.foot - 16, AT.foot + 6], [AT.quay - 10, road.to]], stairs: [AT.touch + 2, AT.foot - 16], step: STEP, start: road.start, finish: road.finish, pools: POOLS, quay: AT.quay - 20, ramp: [AT.lip - 34, AT.lip + 1] },
  shows: (s) => ({ sea: s > AT.alley - 30, far: s > AT.alley - 60, hills: s < 330, reach: s > AT.square ? 1500 : 640 }),
  walls: (s) => (s < AT.alley + 40 || (s > AT.foot && s < AT.quay - 20) ? 1 : 0), rough: (s) => (s > AT.quay ? 0.5 : 1),
  hear: (place, s, by) => { if (by(AT.out - 30) || by(AT.squareTurn + 40) || by(AT.alley + 20)) place.say('r7-bell', { volume: 0.8, rate: 1 }); if (by(AT.quay + 30) || by(AT.mole + 80)) place.say('r7-gulls', { volume: 0.5 }); if (s > AT.quiet && s < AT.needleTurn) { if (by(AT.needle - 60)) place.hint?.('narrow'); if (by(AT.needle + 60)) place.hintDone?.('narrow'); } },
});
export function build(plan, road, own = {}) { scene = { ...R7(road), ...own }; plan.town = scene.fill(plan, { AT: scene.AT, CUT: scene.CUT, road }); }
export const uniforms = () => { const v = (value) => ({ value }), four = (n) => Array.from({ length: n }, () => new THREE.Vector4()); return { uTown: v(null), uTownK: v(new THREE.Vector4()), uSlab: v(null), uMason: v(null), uCobble: v(null), uSunK: v(new THREE.Vector4(0.3, 90, 0, 60)), uLampAt: v(four(G.LAMPS)), uLampTo: v(four(G.LAMPS)), uFireCol: v(new V3()), uSkyLight: v(new V3()), uLantern: v(new V3(1.0, 0.50, 0.17)), uLit: v(1), uWind: v(0) }; };

export const RANGE = { gate: 500, wallrun: 500, church: 420, tower: 1100, lamp: 190, post: 260, startgate: 200, finishgate: 700, lighthouse: 2600, tree: 320, pine: 2400, cypress: 900, arch: 260, archhouse: 280, narrow: 240, fountain: 260, line1: 170, line2: 170, line3: 170, flags: 190, bulb: 170, lion: 200, balus: 170, terrace: 320, chimney1: 420, chimney2: 420, dovecote: 340, boat_a: 420, boat_b: 520, mooring: 300, crane: 400, sail: 9000, buoy: 500, colonnade: 230, noseend: 230, pipe: 90, boxes: 100, sign1: 120, sign2: 120, sign3: 120, awn: 170, win_a: 260, win_b: 260, win_c: 260, balc: 260, win_s: 130, win_r: 200, ring: 90, cat1: 90, cat2: 90, cat3: 90, arrow: 240, pennant: 300, chapel: 900, stilts: 1500, netrack: 220, vinerow: 260, farm: 1100, pergola: 320, bowl: 230, cypress2: 1000 };

/** Own meshes and materials: see place.js. */
export function more(place, { put, keep, material, long, uniforms: U, plan }) {
  const { light, props, plain: course } = place, own = plan.town, { AT, zones } = scene, K = own.mason, mat = (vs, fs, more = {}, opt = {}) => material(vs, fs, { ...U, ...more }, opt), T = place.town = { own, fire: new V3() }, set = (k, v) => { U[k].value = place.U[k].value = v; };
  // pictures: loaded as if they were skies, used as what they are
  const [cobble, slab, wall, sky] = light.skies; for (const t of [cobble, slab, wall]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; } set('uCobble', cobble); set('uSlab', slab); set('uMason', wall); light.skies = [sky, sky];
  set('uTown', keep(K.sky.texture())); U.uTownK.value.set(K.sky.S0, 0.5, K.sky.n, 0);

  // the street, and everything the mason built
  place.asphalt.material = mat('in vec2 aR; in float aW; out vec3 vP, vN, vR; void main() { vP = position; vN = normal; vR = vec3(aR, aW); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', G.roadFS(zones), place.cars, TWO); place.asphalt.renderOrder = 3.4;
  const stone = mat(G.WALLS_VS, G.WALLS_FS); T.walls = put(long(K.heap.mesh(), 640).g, stone, 3, false); T.reach = place.long.at(-1);
  const land = mat('#define FARLAND\n' + G.WALLS_VS, G.WALLS_FS); T.far = put(keep(own.far.mesh.g), land, 5, false); T.hills = put(keep(own.hills.mesh.g), land, 5, false); place.walls.visible = false;

  // pieces
  const piece = mat(G.PIECE_VS, G.PIECE_FS, { uSignal: place.signal }), net = mat(G.PIECE_VS, '#define NET\n' + G.PIECE_FS, { uSignal: place.signal }), missing = [];             // only nets have holes: 'discard' would cost every other piece its speed
  for (const kind in plan.list) { const K = place.kits.by[kind]; if (!K) { missing.push(kind); continue; } for (const b of [K.near, K.far, K.mir]) if (b) b.m.material = /^(stilts|netrack)/.test(kind) ? net : piece; K.near.m.userData.mirror = false; K.range = RANGE[kind] ?? 150; K.farFrom = /^(tree|pine|boat|stall|cypress2)/.test(kind) ? 100 : 40; K.near.m.renderOrder = 2; if (K.mir) K.mir.m.visible = false; } for (const K of place.kits.all) K.items.forEach((q, i) => { if (q.real !== undefined) { K.D[i * 16 + 12] = q.real; K.S[i * 8 + 3] += 170; } }); if (missing.length) console.log('r7: no body for', missing.join(' '));

  // sky, stars, sea
  T.sky = { uDawnK: { value: new THREE.Vector4(0, 0, 0.8, 1) }, uDisc3: { value: new V3() } }; place.sky.material = mat(SKY_VS, G.SKY_FS, T.sky, { side: THREE.DoubleSide, depthWrite: false }); place.sky.userData.mirror = false;
  const r = rng(77), P = [], S = [], tones = [[0.62, 0.75, 1.25], [0.85, 0.92, 1.1], [1, 1, 1], [1.15, 0.95, 0.70], [1.25, 0.72, 0.45]]; while (P.length < STARS * 3) { const z = 0.01 + 0.99 * r(), a = r() * TAU, w = Math.sqrt(1 - z * z), m = Math.pow(r(), 7), k = (0.20 + 0.5 * r() * r() + 2.4 * m) * 0.8, t = tones[Math.floor(r() * 5)]; P.push(w * Math.cos(a), z, w * Math.sin(a)); S.push(0.85 + 0.55 * r() + 3.2 * m, t[0] * k, t[1] * k, t[2] * k); }
  const sg = keep(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('aStar', new THREE.Float32BufferAttribute(S, 4)); T.px = { value: 1.6 }; const stars = T.stars = new THREE.Points(sg, mat(G.STAR_VS, G.STAR_FS, { uPx: T.px }, { ...ADD, depthTest: true })); stars.frustumCulled = false; stars.matrixAutoUpdate = false; stars.renderOrder = 9.5; stars.userData.mirror = false; place.world.scene.add(stars); place.meshes.push(stars);
  const q = course.row(scene.shore, {}), shore = new THREE.Vector4(q.x, q.z, -Math.cos(q.th) * -1, -Math.sin(q.th) * -1); T.sea = put(keep(new THREE.CircleGeometry(8600, 60).rotateX(-Math.PI / 2)), mat('out vec3 vP; void main() { vP = position + vec3(uCam.x, 0., uCam.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); vH = 1.; }', G.SEA_FS, { uShore: { value: shore }, uShoreLit: (T.glint = { value: new THREE.Vector4() }) }, TWO), 6, false);

  // doves
  const many = (geo, n, names) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); for (const [k, w] of names) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = n; return g; };
  if (own.doves.length) { const D = own.doves, g = many(props.geo.dove, D.length, [['iA', 4], ['iB', 4]]), A = g.attributes.iA.array, B = g.attributes.iB.array, q = rng(31); D.forEach(([x, y, z, s, late], i) => { A.set([x, y, z, 0], i * 4); B.set([q() + (late ? 2 : 0), q(), q(), q()], i * 4); }); const out = course.row(AT.lip + 40, {}); T.flight = { value: new THREE.Vector4(-1, 0, 0, 0) }; T.doves = put(g, mat(G.DOVE_VS, G.DOVE_FS, { uFlight: T.flight, uTower: { value: new THREE.Vector4(own.swirl[0], own.towerY, own.swirl[1], 1) }, uSea: { value: new V3(Math.sin(out.th), 0, -Math.cos(out.th)) } }, TWO), 2.5, false); T.leave = new Float32Array(D.length); T.flown = 0; T.t0 = 1e9; }

  // light that falls through the alleys, and soft balls of dust and steam
  const box = keep(new THREE.PlaneGeometry(1, 1)), L = own.shafts.filter((a) => a.s > scene.shafts), n = L.length * 3; { const g = many(box, n, [['iA', 4], ['iB', 4], ['iC', 3]]); T.shafts = { list: L, g, m: put(g, mat(G.SHAFT_VS, G.SHAFT_FS, {}, { ...ADD, side: THREE.DoubleSide }), 13, false) }; }
  T.air = new Air(many(box, PUFFS, [['iA', 4], ['iB', 4], ['iC', 4]]), PUFFS); T.airM = put(T.air.g, mat(G.PUFF_VS, G.PUFF_FS, {}, OVER), 14, false); scene.more?.(place, { put, keep, mat, many, course, own, props });
}

/** Soft balls: a few, big, sorted from far to near. */
class Air {
  constructor(g, n) { this.g = g; this.n = n; this.list = []; this.r = rng(5); }
  puff(x, y, z, vx, vy, vz, size, grow, life, cr, cg, cb, a, floor) { if (this.list.length >= this.n) this.list.shift(); this.list.push({ x, y, z, vx, vy, vz, size, grow, life, t: 0, c: [cr, cg, cb, a], floor, rot: this.r() * 6, s: this.r(), w: this.r() }); }
  shift(dx, dz) { for (const p of this.list) { p.x += dx; p.z += dz; } }
  flush(h, eye, fw) {
    const L = this.list; for (const p of L) { p.t += h; const k = Math.exp(-1.6 * h); p.vx *= k; p.vy *= k; p.vz *= k; p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h; p.d = (p.x - eye.x) * fw.x + (p.z - eye.z) * fw.z; } for (let i = L.length; i--;) if (L[i].t > L[i].life) L.splice(i, 1); L.sort((a, b) => b.d - a.d);
    const A = this.g.attributes.iA, B = this.g.attributes.iB, C = this.g.attributes.iC; L.forEach((p, i) => { const u = p.t / p.life; A.setXYZW(i, p.x, p.y, p.z, p.size + p.grow * Math.sqrt(u)); B.setXYZW(i, p.c[0], p.c[1], p.c[2], p.c[3] * Math.min(1, u * 8) * (1 - u) ** 1.3); C.setXYZW(i, p.rot + u, p.floor, p.s, p.w); }); this.g.instanceCount = L.length; A.needsUpdate = B.needsUpdate = C.needsUpdate = L.length > 0;
  }
}

/** Every frame: t clock, h seconds passed, s metre of the car. */
export function alive(place) {
  const T = place.town, { light, plain: course, road } = place, { U } = light, u = place.U, { own, air } = T, now = scene, { AT, script: SCRIPT, fire: FIRE, stairs: [up0, up1] } = scene, K = own.mason, D = K.sky, P = new V3(), eye = U.uCam.value, ahead = new V3(0, 0, -1), who = [], row = {}, RGB = [0, 0, 0], moved = { m: 0, x: 0, z: 0 }, cars = place.cars.uCars.value, W = place.cars.uCarK.value, old = Array.from({ length: CARS }, () => ({ x: 0, z: 0, v: 0 })), heard = { s: 0 }; let was = null, sunny = 0, jolt = 0;
  const find = (x, z, s) => { for (let i = 0; i < 3; i++) { const r = course.row(s, row), a = (x - r.x) * Math.sin(r.th) - (z - r.z) * Math.cos(r.th); row.l = (x - r.x) * Math.cos(r.th) + (z - r.z) * Math.sin(r.th); s += a / clamp(1 - r.kap * row.l, 0.5, 2); if (Math.abs(a) < 0.2) break; } row.s = s; return row; };
  /** The same shadows as in the shader, for the paint of the cars. */
  const sunAt = (s, l, y) => { const S = u.uSunK.value; if (S.z < 0.01) return 0; const up = sstep(S.w - 4, S.w + 4, y), i = D.col(s), o = (D.n * 4 + i) * 4, w = (D.n * 3 + i) * 4, X = U.uSunXZ.value, a = X.x * D.D[o + 1] + X.y * D.D[o], b = X.x * D.D[o] - X.y * D.D[o + 1], sd = a < 0 ? -1 : 1, way = Math.min(((a < 0 ? D.D[w + 2] : D.D[w + 3]) - l * sd) / Math.max(Math.abs(a), 0.015), S.y), top = D.D[(D.n * 3 + D.col(s + way * b)) * 4 + (a < 0 ? 0 : 1)] - way * S.x; return sstep(top - 0.4, top + 0.4, y) * up * S.z; };
  T.sunAt = sunAt;

  return (t, h, s) => {
    const w0 = U.uWrap.value, dx = moved.x - w0.y, dz = moved.z - w0.z; if (dx || dz) { moved.x = w0.y; moved.z = w0.z; if (w0.x > moved.m) { air.shift(dx, dz); for (const o of old) { o.x += dx; o.z += dz; } was = s; } } moved.m = w0.x; if (was !== null && Math.abs(s - was) > 120) { air.list.length = 0; T.t0 = 1e9; } was = s;
    const me = NOW.race?.me, S = u.uSunK.value, dawn = U.uDawn.value, night = U.uStars.value; S.set(keyed(SCRIPT.slope, s), 90, keyed(SCRIPT.sun, s) * (1 - U.uTun.value), keyed(SCRIPT.high, s)); mix3(FIRE, s, u.uFireCol.value); u.uLit.value = keyed(SCRIPT.lit, s); u.uWind.value = 0.3 + 0.7 * dawn; u.uSkyLight.value.set(0.030, 0.045, 0.092).multiplyScalar(night).add(P.copy(U.uSkyMid.value).multiplyScalar(0.15 + 0.06 * dawn));
    T.sky.uDawnK.value.set(0, keyed(SCRIPT.cloud, s), lerp(0.7, 1, dawn), 1); T.sky.uDisc3.value.copy(U.uSunCol.value).multiplyScalar(1.7 * keyed(SCRIPT.disc, s)); T.px.value = clamp(light.R.uScreen.value.y / 900, 1, 2.6);
    T.stars.visible = night > 0.01 && U.uTun.value < 0.9; { const see = now.shows(s); T.sea.visible = see.sea; T.far.visible = see.far; T.hills.visible = see.hills; T.reach[1] = see.reach; }
    P.set(cars[0].x - eye.x, 0, cars[0].y - eye.z); if (P.lengthSq() > 0.01) ahead.copy(P.normalize());

    // headlights: the player and the two others nearest to the camera; dust behind wheels where the ground is dry and the light can show it
    who.length = 0; const hero = cars[0]; for (let i = 0; i < CARS; i++) {
      const c = cars[i], k = W[i], o = old[i]; if (c.y < -9000 || i === CARS - 1) { o.x = 1e6; continue; } const f = find(c.x, c.y, i ? s + (c.x - hero.x) * hero.z - (c.y - hero.y) * hero.w : s), cs = f.s, l = f.l, y = course.inAir(cs) ? course.fly.h(cs) : course.y(cs), dx = c.z, dz = -c.w, v = h > 0 && o.x < 1e5 ? Math.hypot(c.x - o.x, c.y - o.z) / h : 0; o.v = v < 160 ? damp(o.v, v, 12, h) : o.v; o.x = c.x; o.z = c.y;
      const d = Math.hypot(c.x - eye.x, c.y - eye.z), sl = (course.y(cs + 14) - course.y(cs)) / 14; who.push([i ? d + 6 : 0, c.x + dx * 2.1, y + 0.68, c.y + dz * 2.1, dx, sl - 0.03, dz, i ? k.z * 3.6 : k.z * 1.9]);
      if (!i) { const lit = sunAt(cs, l, y + 0.8); sunny = damp(sunny, lit, 14, h || 0.016); const F = u.uFireCol.value, g = 0.075 * sunny; U.uAmb.value.x += F.x * g; U.uAmb.value.y += F.y * g; U.uAmb.value.z += F.z * g; }
      if (h > 0 && k.x < 0.5 && o.v > 9 && d < 90) { const many = (i ? 9 : 12) * h * (0.5 + 0.5 * U.uFine.value) * clamp(o.v / 45, 0.2, 1.2), lit = sunAt(cs, l, y + 0.6), am = U.uAmb.value, F = u.uFireCol.value; let n = Math.floor(many + air.r()); while (n-- > 0) { const sd = air.r() < 0.5 ? -1 : 1; place.ground.at(cs, l, RGB); air.puff(c.x - dx * 1.7 - dz * sd * 0.84, y + 0.15, c.y - dz * 1.7 + dx * sd * 0.84, dx * o.v * 0.3 - dz * sd * 0.8, 0.5 + air.r(), dz * o.v * 0.3 + dx * sd * 0.8, 0.5 + air.r() * 0.6, 1.6 + air.r(), 0.9 + air.r() * 0.8, 0.6 * (am.x + RGB[0] * 0.3 + F.x * 0.18 * lit + 0.02), 0.55 * (am.y + RGB[1] * 0.3 + F.y * 0.18 * lit + 0.018), 0.48 * (am.z + RGB[2] * 0.3 + F.z * 0.18 * lit + 0.016), 0.20, y - 0.1); } }
    }
    who.sort((a, b) => a[0] - b[0]); for (let i = 0; i < G.LAMPS; i++) { const q = who[i], A = u.uLampAt.value[i], B = u.uLampTo.value[i]; if (!q) { A.w = 0; continue; } A.set(q[1], q[2], q[3], q[7]); const n = Math.hypot(q[4], q[5], q[6]); B.set(q[4] / n, q[5] / n, q[6] / n, 0); }

    // the doves: every one leaves when the first car comes near, the rest go with the bell. The clock of the race decides, so every run is the same
    if (T.doves) { const F = T.flight.value, clock = NOW.t; if (s < AT.under2 || s > AT.quay + 60) { F.y = s < AT.quay ? 0 : 0; if (s < AT.under2) { T.flown = 0; T.t0 = 1e9; } } if (s > AT.under2 && s < AT.quay) { F.y = 1; const A = T.doves.geometry.attributes.iA, L = own.doves; 
      if (T.t0 > 1e8 && s > AT.out + 4) { T.t0 = clock; for (let i = 0; i < L.length; i++) { const far = clamp((L[i][3] - AT.squareTurn + 30) / 46, 0, 2), b = i * 0.618 % 1; A.array[i * 4 + 3] = L[i][4] ? 1e4 : 0.15 + far * 0.75 + b * b * 1.1; } T.late = false; A.needsUpdate = true; if (place.say && h > 0) place.say('r7-doves', { volume: 0.8 }); } if (T.t0 < 1e8 && !T.late && s > AT.lip - 26) { T.late = true; for (let i = 0; i < L.length; i++) if (L[i][4]) A.array[i * 4 + 3] = clock - T.t0 + Math.max(0, L[i][3] - AT.lip - 8) / 74 + (i * 0.618 % 1) * 0.5; A.needsUpdate = true; if (place.say && h > 0) place.say('r7-doves', { volume: 0.5, rate: 1.1 }); }
      F.x = T.t0 > 1e8 ? -1 : clock - T.t0; F.z = S.z * sstep(S.w - 30, S.w - 6, eye.y + 14); } T.doves.visible = F.y > 0.5 && F.x < 30; }

    // shafts of sun through the alleys. Their way follows the light: from the roof on the sunny side down to the stones on the other
    { const X = U.uSunXZ.value, k = keyed(SCRIPT.dust, s) * S.z; T.shafts.m.visible = k > 0.02; if (k > 0.02) { const A = T.shafts.g.attributes, { list } = T.shafts; let n = 0; for (const q of list) { if (q.s < s - 20 || q.s > s + 190) continue; const o = (D.n * 4 + D.col(q.s)) * 4, a = X.x * D.D[o + 1] + X.y * D.D[o], b = X.x * D.D[o] - X.y * D.D[o + 1]; if (Math.sign(a) !== q.sd || Math.abs(a) < 0.25) continue; const wl = course.edge(q.s, q.sd) + 0.4, reach = Math.min(2 * wl / Math.abs(a), 40), p = K.spot(q.s, q.sd * wl); for (let i = 0; i < 3; i++) { A.iA.setXYZW(n, p[0], p[2], -X.x, -X.y); A.iB.setXYZW(n, reach, reach * S.x + 0.6, q.wide * Math.abs(a), 0.10 * k); A.iC.setXYZ(n, p[1], 3.4, (i - 1) * 0.36); n++; } } T.shafts.g.instanceCount = n; for (const k2 of ['iA', 'iB', 'iC']) A[k2].needsUpdate = true; if (!n) T.shafts.m.visible = false; } }
    now.frame?.(place, { t, h, s, eye, ahead, me, lit: u.uLit.value }); air.flush(h, eye, ahead);

    // what one hears: stones, walls close by, stairs, bell
    const L = place.loop; if (L) { const say = (n, v, r = 1) => { if (v > 0.01 || heard[n]) L(n, v, r); heard[n] = v > 0.01; }, v = clamp((me?.v || 0) / 45, 0, 1.3), run = s > 39 && me && !me.air ? v : 0, stairs = s > up0 - 2 && s < up1 ? 1 : 0, hw = course.hw(s), close = clamp((7 - hw) / 3.5, 0, 1) * now.walls(s); say('r7-cobble', 0.42 * run * (1 - stairs) * now.rough(s), 0.75 + 0.35 * v); say('r7-stairs', 0.75 * run * stairs, 0.8 + 0.3 * v); say('r7-walls', 0.5 * run * Math.max(close, U.uTun.value), 0.8 + 0.3 * v); }
    if (h > 0 && me && !me.air && s > up0 && s < up1) { jolt += (me.v || 0) * h; if (jolt > 9.5) { jolt = 0; place.kick?.(0.10, air.r() - 0.5); } }                                  // the steps
    if (h > 0 && place.say) { const by = (m) => heard.s < m && s >= m && s - heard.s < 30; now.hear(place, s, by); } heard.s = s;
  };
}
