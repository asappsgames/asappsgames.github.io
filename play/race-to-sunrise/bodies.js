// The cars as you see them: the player's car (many moving parts), the rivals (one draw call for all), the ghost (a car made of light).
import * as THREE from 'three';
import * as SH from './shaders.js';
import { material, ADD } from './place.js';
import { joined, sent } from './files.js';
import { V3, clamp, damp, lerp, sstep } from './util.js';
import { RIVALS } from './garage.js';
import { PAINTS, FLAMES, GLOWS, PLATES, LIVERIES, ROOFS } from './looks.js';
import { PARTS } from './parts.js';
import { Ride } from './ride.js';

const M = new THREE.Matrix4(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), RT = new V3(), UP = new V3(), FW = new V3(), RX = new V3();
const GLASS = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const WHEELS = [['f', false], ['f', true], ['r', false], ['r', true]];                                       // front and rear, each with its twin on the other side
const set = (o, m) => { o.matrix.copy(m); o.matrixWorld.copy(m); };

/** Where a car stands: axes of the road at (s, lat), turned by yaw. Writes m (matrix), at (place), fw (nose direction in the world). In the air the flight line takes the place of the road. */
function stand(course, s, lat, yaw, m, at, fw) {
  course.place(s, lat, 0, at, RT, UP, FW); const air = course.inAir(s); if (air) { const th = course.th(s); at.y = course.fly.h(s); FW.set(Math.sin(th), 0, -Math.cos(th)); UP.set(0, 1, 0); RT.set(-FW.z, 0, FW.x); }
  const c = Math.cos(yaw), n = Math.sin(yaw); RX.set(RT.x * c - FW.x * n, RT.y * c - FW.y * n, RT.z * c - FW.z * n); fw.set(FW.x * c + RT.x * n, FW.y * c + RT.y * n, FW.z * c + RT.z * n);
  m.set(RX.x, UP.x, -fw.x, at.x, RX.y, UP.y, -fw.y, at.y, RX.z, UP.z, -fw.z, at.z, 0, 0, 0, 1); return air;
}

/** The real size of a car, for the camera in the garage: metres, x right, y up, z back. wheels: their middle, and how far they reach together. pipe: middle of the exhausts, and whether they blow upwards. top: with what stands on the roof; thing: where that stands [right, back] (null: nothing). */
function shape(G, x) {
  const B = new THREE.Box3(); for (const k of ['hero', 'glass', 'wing', 'soft']) if (G[k]) { G[k].computeBoundingBox(); B.union(G[k].boundingBox); } const [, rf, zf] = x.wf, [, rr, zr] = x.wr, P = x.pipes || [[0, 0.4, B.max.z]], mean = (i) => P.reduce((n, p) => n + (p[i] || 0), 0) / P.length, q = [0, 0, 0]; let n = 0;
  const M = G.hero.attributes.aMat.array, V = G.hero.attributes.position.array; for (let i = 0; i < M.length; i++) if (M[i] === 18) { n++; for (let k = 0; k < 3; k++) q[k] += V[i * 3 + k]; } if (!n) q.splice(0, 3, 0, 0.45, B.max.z); else for (let k = 0; k < 3; k++) q[k] /= n;
  // hull: the outermost point of body and wheels in sixteen directions, seen from above; what the camera has to keep in an upright picture
  const best = new Float32Array(16).fill(-1e9), hull = Array.from({ length: 16 }, () => [0, 0, 0]), way = hull.map((_, k) => [Math.sin((k + 0.5) * Math.PI / 8), Math.cos((k + 0.5) * Math.PI / 8)]), out = (x, y, z) => { for (let k = 0; k < 16; k++) { const d = x * way[k][0] + z * way[k][1]; if (d > best[k]) { best[k] = d; hull[k][0] = x; hull[k][1] = y; hull[k][2] = z; } } };
  for (const name of ['hero', 'glass', 'wing', 'soft']) { const A = G[name]?.attributes.position; if (!A) continue; const Q = A.array, step = A.itemSize; for (let i = 0; i < Q.length; i += step) out(Q[i], Q[i + 1], Q[i + 2]); }
  for (const [wx, r, z] of [x.wf, x.wr]) for (const sd of [-1, 1]) for (const e of [-0.8, 0.8]) out(sd * (wx + 0.12), r, z + e * r);                                    // the wheels, as wide as a tyre
  return { hull, long: B.max.z - B.min.z, mid: (B.max.z + B.min.z) / 2, broad: Math.max(B.max.x, -B.min.x) * 2, high: B.max.y, top: B.max.y, wheels: [(zf - rf + zr + rr) / 2, zr - zf + rf + rr], pipe: [mean(0), mean(1), mean(2), mean(5) > 0.4], plate: q };
}
const DARK = new V3(), EMPTY = new THREE.DataTexture(new Uint8Array(4), 1, 1); EMPTY.needsUpdate = true;
/** Does this part of the garage fit this car? */
export const fits = (kind, id, car) => !PARTS[kind]?.find((x) => x.id === id)?.not?.includes(car);

export class HeroBody {
  /** spec: garage.js. glb: its model. lines: picture of its panel gaps. signs: the sign sheet (for the plate). */
  constructor(world, light, spec, glb, lines, signs, id = '') {
    this.id = id;
    this.world = world; this.eye = light.U.uCam; this.glb = glb; this.spec = spec; this.ride = new Ride(spec.drive.heft); const v = (value) => ({ value }), x = this.x = glb.extras, own = this.own = []; const mats = (n) => Array.from({ length: n }, () => new THREE.Matrix4()); this.parts = mats(20); this.spinAt = mats(4);
    const u = this.u = {
      uFrame: v(new THREE.Matrix3()), uCarAt: v(new V3()), uCarRoad: v(new V3()), uLines: v(lines), uLinesAt: v(new THREE.Vector4(x.len[0], x.len[1], 0, x.len[2])), uWidth: v(14), uBrake: v(0), uLamp: v(1), uNitro: v(0), uHeat: v(0), uHot: v(0), uWetCar: v(1), uFilm: v(new THREE.Vector4()), uSoil: v(new V3()), uShade: v(1), uKeep: v(0), uSpin: v(0), uStudio: v(0.3),
      uPaint: v(spec.paint.clone()), uPaintEdge: v(spec.edge.clone()), uPaint2: v(spec.paint2.clone()), uTrim: v(spec.trim), uCabin: v(spec.cabin), uDash: v(new V3(...(spec.dash || [-9, 0, 0]))), uStripe: v(new THREE.Vector4(...spec.stripe)), uSteel: v(spec.steel), uFlake: v(spec.flake), uMetal: v(spec.metal), uGlass: v(spec.glass || 0.78), uUnder: v(new V3()), uSigns: v(signs), uPlate: v(0), uPlateBack: v(new V3()), uPlateInk: v(new V3()), uSplit: v(new THREE.Vector4(0, 0, 0, -99)), uKey: v(new THREE.Vector4(0, 1, 0, 0)), uPart: v(this.parts), uWave: v(0), uSway: v(new THREE.Vector4(0, 0, 0, 1)), uShine: v(0), uLine: v(spec.line || 0.05), uSwirl: v(new THREE.Vector4(...(spec.swirl || [0, 0, 0]), 0)), uSpots: v(Array.from({ length: 6 }, (_, i) => new THREE.Vector4(...(spec.spots?.[i] || [0, -9, 0, 0])))), uLivery: v(EMPTY), uFitS: v(new THREE.Vector4()), uFitT: v(new THREE.Vector4(0, 1, 1, 0)), uSpinAt: v(this.spinAt),
    };
    const paint = material(light, SH.CAR_VS, SH.CAR_FS, u), glass = material(light, SH.CAR_VS, SH.CAR_FS, u, GLASS), blur = material(light, SH.SPIN_VS, SH.SPIN_FS, u, { ...GLASS, depthWrite: false, side: THREE.DoubleSide }), disc = new THREE.CircleGeometry(1, 40).rotateY(Math.PI / 2), H = this.H = {}, put = (g, m, o, mir) => { const q = world.put(g, m, o, mir); this.all.push(q); return q; }; this.all = []; own.push(paint, glass, blur, disc, lines);
    const G = glb.geo, list = [[G.hero, 0]]; if (G.wing) list.push([G.wing, 1]); if (G.struts) list.push([G.struts, 2]); if (G.soft) list.push([G.soft, 17]); if (x.cases) list.push([G.wing, 2, true], [G.leaf, 18], [G.leaf, 19, true]); WHEELS.forEach(([f, flip], i) => list.push([G['cal_' + f], 3 + i, flip], [G['disc_' + f], 3 + i, flip], [G['wheel_' + f], 7 + i, flip]));
    this.shape = shape(G, x); this.shape.own = spec.views; H.body = put(sent(joined(list)), paint, 0, false); for (const k of ['hero', 'wing', 'struts', 'soft', 'leaf', 'cal_f', 'cal_r', 'disc_f', 'disc_r', 'wheel_f', 'wheel_r']) delete G[k]; for (const k of ['glass', 'mirror', 'ghost']) if (G[k]) sent(G[k]);          // the parts live on in the one body
    H.faces = put(this.#faces(null), paint, 0, false); H.faces.visible = !!G.face_f; H.glass = put(G.glass, glass, 20, false); H.mirror = put(G.mirror, paint, 0, 'only'); const four = new THREE.InstancedBufferGeometry(); four.index = disc.index; for (const k in disc.attributes) four.setAttribute(k, disc.attributes[k]); four.instanceCount = 4; H.spin = put(four, blur, 3.5, false); own.push(four, H.body.geometry); H.roof = put(new THREE.BufferGeometry(), paint, 0, true); H.roof.visible = false; this.roofM = mats(2); this.turned = 0;
    this.bodyM = new THREE.Matrix4(); this.baseM = new THREE.Matrix4(); this.at = new V3(); this.fw = new V3(); this.shown = 0; this.face = null; this.inAir = false; this.visible = true; this.under = new V3(); this.bend = this.wave = this.gaze = this.shine = 0;
  }
  show(on) { this.visible = on; for (const o of this.all) o.visible = on && (o !== this.H.faces || !!this.glb.geo.face_f) && (o !== this.H.roof || !!this.top); }
  /** The four wheel faces as one body. face: one for all of them, null: the car's own. */
  #faces(face) { const G = this.glb.geo; this.faceG?.dispose(); return (this.faceG = G.face_f ? sent(joined(WHEELS.map(([f, flip], i) => [face || G['face_' + f], 11 + i, flip]))) : new THREE.BufferGeometry()); }
  /** look: { paint, wheels, flame, glow, plate, livery, roof }, ids of parts.js. parts: what game.js has fetched for it: faces (wheels.bin), sheet (picture of the pattern), roof (roof.bin). soft: colours glide there instead of jumping. */
  dress(look = {}, { faces = null, sheet = null, roof = null } = {}, soft = false) {
    this.look = look; this.#pattern(look.livery, sheet); this.#roof(look.roof, roof);
    const { u, spec, H } = this, p = PAINTS[look.paint] || spec, plate = PLATES[look.plate] || PLATES.moon; this.goal = { paint: p.paint, edge: p.edge, metal: p.metal, flake: p.flake, under: GLOWS[look.glow] || DARK, second: p.second || spec.paint2 }; if (!soft) this.tint(9); this.flame = FLAMES[look.flame] || spec.flame || null; u.uPlate.value = plate.sign; u.uPlateBack.value.copy(plate.back); u.uPlateInk.value.copy(plate.ink);
    const g = (look.wheels && faces?.geo[look.wheels]) || null, want = g && this.x.rim && this.glb.geo.face_f ? g : null; this.fitted = want ? this.x.rim : null; u.uSwirl.value.w = spec.swirl && !want ? 1 : 0; if (want !== this.face) { this.face = want; H.faces.geometry = this.#faces(want); }
  }
  #pattern(id, sheet) {
    const { u, spec, x } = this; if (spec.spots) u.uSpots.value[0].w = (id || 'none') === 'none' ? spec.spots[0][3] : 0; const L = fits('livery', id, this.id) ? LIVERIES[id] : null, f = spec.fit || {}, size = x.len[1] / 4.8, [a, b] = f.twin || [0.06, 0.20], [z0, y0, s = size] = f.side || [0, 0.52], [t0, across = 1, ts = size] = f.top || [0];
    if (L?.twin) u.uStripe.value.set(-b, -a, a, b); else if (L) u.uStripe.value.set(9, 9, 9, 9); else u.uStripe.value.fromArray(spec.stripe); const on = L?.sheet && sheet; u.uLivery.value = on ? sheet : EMPTY; const [nz = z0, ny = y0, nt = t0, ns = 1] = (L?.turn && f.number) || []; u.uFitS.value.set(L?.turn ? nz : z0, L?.turn ? ny : y0, L?.turn ? ns : s, on ? 1 : 0); u.uFitT.value.set(L?.turn ? nt : t0, L?.turn ? ns : across, L?.turn ? ns : ts, L?.turn ? 1 : 0);
  }
  #roof(id, model) {
    const { H, spec, u, roofM } = this, f = spec.fit || {}, R = model && fits('roof', id, this.id) ? ROOFS[id] : null; this.top = R && (R.tip ? f.tip : f.roof) ? R : null; if ((this.topId || 'none') === (this.top ? id : 'none')) return; this.topId = this.top ? id : 'none'; H.roof.geometry.dispose(); H.roof.visible = this.visible && !!this.top; this.shape.top = this.shape.high; this.shape.thing = null; if (!this.top) { H.roof.geometry = new THREE.BufferGeometry(); return; }
    H.roof.geometry = sent(joined([[model.geo[R.still], 15], ...(R.move ? [[model.geo[R.move], 16]] : [])])); u.uWave.value = R.how === 'wave' ? 1 : 0; if (R.tip) { const [px, py, pz] = f.tip; roofM[0].makeTranslation(px, py, -pz); } else { const [py, pz, tilt = 0, wide = 1] = f.roof; roofM[0].makeTranslation(0, py, -pz).multiply(M.makeRotationX(tilt)).multiply(M1.makeScale(wide, 1, 1)); } roofM[1].makeTranslation(...(model.extras[R.move] || [0, 0, 0])); { const g = model.geo[R.still]; g.computeBoundingBox(); this.shape.top = Math.max(this.shape.high, (R.tip ? f.tip[1] : f.roof[0]) + g.boundingBox.max.y); this.shape.thing = R.tip ? [f.tip[0], -f.tip[2]] : [0, -f.roof[1]]; }
  }
  /** Moves the colours towards what dress() asked for. */
  tint(dt) { const { u, goal: g } = this; if (!g) return; const k = Math.min(1, dt * 7); u.uPaint.value.lerp(g.paint, k); u.uPaintEdge.value.lerp(g.edge, k); this.under.lerp(g.under, k); u.uPaint2.value.lerp(g.second, k); u.uMetal.value += (g.metal - u.uMetal.value) * k; u.uFlake.value += (g.flake - u.uFlake.value) * k; }
  /** n: blended numbers of the race (race.js SHOWN); n.lift: metres above the road, on the stages of podium.js. S: the rest of the car's state. turn: extra heading (turntable). */
  pose(course, n, S, h, turn = 0) {
    const { H, u, bodyM, baseM, x } = this, r = this.ride.step(course.road, n, S, h, course.inAir(n.s), this.calm, this.at.distanceTo(this.eye.value) < 2.6), yaw = n.psi + r.yaw + Math.atan2(n.latV, Math.max(n.v, 12)) * 0.9 + turn + (x.whirl ? this.#twirl(n, h) : 0), air = this.inAir = stand(course, n.s, n.lat, yaw, baseM, this.at, this.fw), lift = n.lift || 0; if (lift) { this.at.y += lift; baseM.elements[13] += lift; } u.uFrame.value.set(RT.x, UP.x, FW.x, RT.y, UP.y, FW.y, RT.z, UP.z, FW.z); u.uCarAt.value.copy(this.at); u.uCarRoad.value.set(n.lat, air ? 40 : lift, n.s);
    M.makeTranslation(0, n.hv + r.y, 0); bodyM.copy(baseM).multiply(M).multiply(M1.makeRotationX(n.pitch + r.pitch)).multiply(M2.makeRotationZ(-n.roll - r.roll)); const Q = this.parts; Q[0].copy(bodyM); Q[1].copy(bodyM); Q[2].copy(bodyM);
    if (x.wing) { const [px, py, pz] = x.wing; Q[2].multiply(M.makeTranslation(0, n.wing * x.lift + r.wing, 0)); Q[1].copy(Q[2]).multiply(M1.makeTranslation(px, py, pz)).multiply(x.spin ? M2.makeRotationZ(-(this.turning = ((this.turning || 0) + h * lerp(x.spin[0], x.spin[1], sstep(1, 60, n.v))) % 6.2831853)) : x.turn ? M2.makeRotationZ(-n.spin * x.turn) : M2.makeRotationX(-n.tilt)).multiply(M1.makeTranslation(-px, -py, -pz)); }
    this.#alive(n, S, h, Q); if (this.top) { Q[15].copy(bodyM).multiply(this.roofM[0]); Q[16].copy(Q[15]).multiply(this.roofM[1]); if (this.top.how === 'spin') { this.turned += h * Math.min(16, 1.2 + n.v * 0.5); Q[16].multiply(M.makeRotationZ(-this.turned)); } else if (this.top.how === 'wave') Q[16].multiply(M.makeRotationY(0.10 * Math.sin(this.turned += h * 5) + clamp(n.latV * 0.03, -0.4, 0.4))); }
    // wheels stay on the ground while the body moves; at speed the spokes turn slowly and a soft disc covers them
    const chassis = air || S.landT < 0.25 ? bodyM : baseM; this.shown = n.v < 22 ? n.spin : this.shown + h * 13; H.spin.visible = this.visible && n.v > 16;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, sd = i % 2 ? -1 : 1, w = front ? x.wf : x.wr, hub = Q[3 + i], wheel = Q[7 + i], face = Q[11 + i]; hub.copy(chassis).multiply(M.makeTranslation(sd * w[0], w[1] - (air ? 0.07 : 0), w[2])); if (front) hub.multiply(M.makeRotationY(-n.wheel)); wheel.copy(hub).multiply(M.makeRotationX(-this.shown)); face.copy(wheel);
      if (this.fitted) { const [r, o] = this.fitted[front ? 0 : 1]; face.multiply(M.makeTranslation(sd * o, 0, 0)).multiply(M.makeScale(r, r, r)); } this.spinAt[i].copy(hub).multiply(M.makeTranslation(sd * w[3], 0, 0)).multiply(M.makeScale(1, w[4] || w[1] - 0.083, w[4] || w[1] - 0.083));
    }
    u.uSpin.value = sstep(16, 40, n.v); this.full = S.nitro >= 0.999 ? Math.min(9, (this.full || 0) + h) : 0; u.uBrake.value = S.brake + (this.full > 0 && this.full < 1.7 && n.v > 4 ? (this.calm ? 0.12 : 0.55) * (0.5 - 0.5 * Math.cos(this.full * 11.1)) : 0); u.uNitro.value = Math.max(S.burn, S.pop > 0 ? 0.6 : 0); u.uHeat.value = S.heat; u.uHot.value = S.hot;
  }
  /** A slide that lasts turns the whole car (the model's extras: whirl) once round itself, the way it already leans. Only the picture: the race knows nothing of it. Not with fewer movements (calm), and not while the camera sits on the car: there only the cup turns. */
  #twirl(n, h) {
    const q = this.twist ||= { slid: 0, k: 1, way: 1 }, way = Math.abs(n.psi) > 0.24 && n.v > 26 ? Math.sign(n.psi) : 0; q.slid = way ? q.slid + h : 0; if (q.slid > 0.85 && q.slid - h <= 0.85 && q.k >= 1) { q.way = way; q.k = 0; } if (q.k >= 1) return 0;
    q.k = Math.min(1, q.k + h / 1.05); const k = q.k; return this.calm || this.at.distanceTo(this.eye.value) < 2.6 ? 0 : q.way * 6.2831853 * k * k * k * (k * (k * 6 - 15) + 10);
  }
  /** Turns part i about a point: first roll (about the length of the car), then up, then yaw. sd -1: the same on the other side. */
  #hinge(i, [px, py, pz], sd, yaw, up, roll) { this.parts[i].copy(this.bodyM).multiply(M.makeTranslation(sd * px, py, pz)).multiply(M.makeRotationY(sd * yaw)).multiply(M.makeRotationX(-up)).multiply(M.makeRotationZ(sd * roll)).multiply(M.makeTranslation(-sd * px, -py, -pz)); }
  /** cases: wing cases that swing open with the nitro and in the air, and two thin wings that unfold and beat. whirl: a cup that turns on its saucer. beat: a heart whose beat follows the speed; flap: the lid of its chimney (effects.js puffs with it). */
  #living(n, S, h, k, way) {
    const { x, u, parts: Q, bodyM } = this;
    if (x.cases) {
      const o = this.open ||= { k: 0, v: 0, nap: 0, beat: 0 }, goal = S.burn || (S.air && S.airT > 0.12) ? 1 : n.v < 4 ? 0.13 * Math.max(0, Math.sin((o.nap = (o.nap + h) % 62.8318) * 1.1)) ** 12 : 0, w = goal > 0.5 ? 13 : 10, d = goal > 0.5 ? 0.62 : 1; for (let i = 0; i < 2; i++) { o.v += ((goal - o.k) * w * w - 2 * d * w * o.v) * h / 2; o.k += o.v * h / 2; } if (!(Math.abs(o.k) < 2)) o.k = o.v = 0;
      const a = Math.max(0, o.k), b = sstep(0.30, 0.95, a), f = b * Math.sin((o.beat = (o.beat + h * 52) % 6.2831853)); for (const sd of [1, -1]) { this.#hinge(sd > 0 ? 1 : 2, x.cases[0], sd, 0.77 * a, 0.37 * a, 0.28 * a); this.#hinge(sd > 0 ? 18 : 19, x.cases[1], sd, 1.29 * b, 0.30 * b + 0.15 * f, 0.42 * b - 0.10 * f); }
    }
    if (x.whirl) { const q = this.twist, busy = q && q.k < 1 ? q.way * 3.2 : 0; this.spun = damp(this.spun || 0, way * 2.6 * k + busy + (n.v < 4 ? 0.22 : 0), 2.2, h); this.round = ((this.round || 0) + this.spun * h) % 6.2831853; this.#hinge(1, x.whirl, 1, this.round, 0, 0); Q[17].copy(Q[1]); }
    if (x.beat) {
      this.pulse = (this.pulse || 0) + h * (lerp(1.25, 5.2, k) + (S.burn ? 2.2 : 0)); const p = this.pulse % 1, one = (a, w) => Math.exp(-(((p - a) / w) ** 2)), b = this.beat = one(0.10, 0.075) + 0.62 * one(0.38, 0.09), [px, py, pz] = x.beat, s = 1 + b * (0.045 + 0.02 * k); Q[2].copy(bodyM).multiply(M.makeTranslation(px, py, pz)).multiply(M.makeScale(s, s, s)).multiply(M.makeTranslation(-px, -py, -pz)); u.uShine.value *= 0.55 + 0.75 * b;
      if (x.flap) { this.lid = Math.max(b * (0.35 + 0.45 * k), damp(this.lid || 0, 0.06 + 0.30 * k, 16, h)); const [fx, fy, fz] = x.flap; Q[1].copy(bodyM).multiply(M.makeTranslation(fx, fy, fz)).multiply(M.makeRotationZ(this.lid)).multiply(M.makeTranslation(-fx, -fy, -fz)); }
    }
  }
  /** What makes the later cars special (garage.js: sway, shine; the model's extras: look, and those of #living): soft parts that swing or swim, a light that grows with the speed, a periscope that looks where you steer. */
  #alive(n, S, h, Q) {
    const { u, spec, x, bodyM } = this, W = spec.sway, G = spec.shine, k = sstep(6, 88, n.v), way = clamp(n.wheel * 3.4 + (n.psi || 0) * 0.9, -1, 1); u.uUnder.value.copy(this.under); Q[17].copy(bodyM);
    if (W) { this.bend = damp(this.bend, way, W.quick || 5, h); this.wave += h * lerp(W.speed[0], W.speed[1], k); if (this.wave > 6283.185) this.wave -= 6283.185; u.uSway.value.set(this.bend * W.steer, lerp(W.wave[0], W.wave[1], k), this.wave, W.waves || 1); }
    if (G) { this.shine = damp(this.shine, lerp(G.slow, G.fast, k) + (S.burn ? G.burn || 0 : 0) + S.brake * (G.brake || 0), 4, h); u.uShine.value = this.shine; if (G.road) u.uUnder.value.addScaledVector(u.uPaint.value, this.shine * G.road); } else u.uShine.value = 0.25;
    if (x.cases || x.whirl || x.beat) this.#living(n, S, h, k, way);
    if (x.look) { const [px, py, pz, far = 1.1] = x.look; this.gaze = damp(this.gaze, n.v < 4 ? 0.9 * Math.sin((this.wave += h) * 0.7) : -way * far, 4, h); Q[2].copy(bodyM).multiply(M.makeTranslation(px, py, pz)).multiply(M1.makeRotationY(this.gaze)).multiply(M2.makeTranslation(-px, -py, -pz)); }
  }
  /** A point of the car (three axes: right, up, back) in the world. */
  point(x, y, z, out) { return out.set(x, y, z).applyMatrix4(this.bodyM); }
  dispose() { for (const o of this.all) this.world.take(o); for (const o of this.own) o.dispose(); this.faceG.dispose(); this.H.roof.geometry.dispose(); this.glb.dispose(); }
}

export class RivalBodies {
  constructor(world, light, glb, hero) {
    const n = this.n = RIVALS.length, held = (store, count) => Object.fromEntries(Object.entries(store).map(([k, a]) => [k, new THREE.InstancedBufferAttribute(new Float32Array(count * a.itemSize), a.itemSize)])), inst = (src, count, store) => { const g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); for (const [k, w] of [['iX', 4], ['iY', 4], ['iZ', 4], ['iS', 4], ['iT', 4], ['iH', 3]]) { store[k] ||= new THREE.InstancedBufferAttribute(new Float32Array(count * w), w).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, store[k]); } g.instanceCount = count; return g; };
    this.world = world; this.A = {}; this.B = {}; this.F = {}; this.geo = [inst(glb.geo.rival, n, this.A), inst(glb.geo.rmirror, n, this.A), inst(glb.geo.rwheel, n * 4, this.B), inst(glb.geo.rmirror, n, this.F)].map(sent); this.allA = held(this.A, n); this.allB = held(this.B, n * 4); this.at = []; this.glb = glb; this.wh = glb.extras; this.width = { value: 14 };
    this.mat = material(light, SH.CAR_VS, SH.CAR_FS, { ...hero.u, uWidth: this.width, uKeep: { value: 1 }, uKey: { value: new THREE.Vector4(0, 1, 0, 0) }, uUnder: { value: new V3() }, uMetal: { value: 1 }, uCabin: { value: new V3(0.03, 0.032, 0.04) }, uDash: { value: new V3(-9, 0, 0) }, uTrim: { value: new V3(0.80, 0.52, 0.17) }, uLine: { value: 0.05 }, uSteel: { value: 0 }, uFlake: { value: 1 }, uStudio: { value: 0.3 } }, {}, { RIVAL: 1 });
    this.all = [world.put(this.geo[0], this.mat, 0.5, false), world.put(this.geo[1], this.mat, 0.5, 'only'), world.put(this.geo[2], this.mat, 0.5, false), world.put(this.geo[3], this.mat, 0.5, false)];                        // the last one: the light body of the mirror for those who are far away
  }
  show(on) { for (const o of this.all) o.visible = on; }
  pose(course, rivals) {
    const { allA: A, allB: B, wh } = this; this.at.length = 0; const row = (at, i, m) => { at.iX.array[i * 4] = m[0]; at.iX.array[i * 4 + 1] = m[4]; at.iX.array[i * 4 + 2] = m[8]; at.iX.array[i * 4 + 3] = m[12]; at.iY.array[i * 4] = m[1]; at.iY.array[i * 4 + 1] = m[5]; at.iY.array[i * 4 + 2] = m[9]; at.iY.array[i * 4 + 3] = m[13]; at.iZ.array[i * 4] = m[2]; at.iZ.array[i * 4 + 1] = m[6]; at.iZ.array[i * 4 + 2] = m[10]; at.iZ.array[i * 4 + 3] = m[14]; };
    for (const r of rivals) {
      const n = r.now, o = r.i, t = r.who.tint, th = course.th(n.s); r.at ||= new V3(); r.fw ||= new V3(); r.rx ||= new V3(); const air = stand(course, n.s, n.lat, n.psi, M, r.at, r.fw), lift = n.lift || 0; if (lift) { r.at.y += lift; M.elements[13] += lift; } this.at[o] = r.at; r.rx.copy(RX); const road = air ? r.at.y - 40 : r.at.y - lift, chassis = M1.copy(M);
      M.multiply(M2.makeTranslation(0, r.land * -0.05 + (air ? 0 : 0.016 * Math.min(1.2, (n.v / 75) ** 2) * Math.sin(n.s * 0.19 + o * 2.1)), 0)).multiply(M2.makeRotationX(n.pitch)).multiply(M2.makeRotationZ(-n.roll)); row(A, o, M.elements);
      const extra = (at, i) => { at.iS.setXYZW(i, n.s, n.lat, o, Math.min(r.brake, 1.9) + 2 * Math.round((r.flash || 0) * 8)); at.iT.setXYZW(i, t.x, t.y, t.z, r.burn); at.iH.setXYZ(i, Math.sin(th), Math.cos(th), road); }; extra(A, o); let w = 0;
      for (const f of [wh.wf, wh.wr]) for (const sd of [1, -1]) { M2.makeTranslation(sd * f[0], f[1] - (air ? 0.07 : 0), f[2]).premultiply(air ? M : chassis); if (f === wh.wf) M2.multiply(M3.makeRotationY(clamp(-course.kap(n.s) * 2.6 + n.psi * 0.5, -0.4, 0.4))); if (sd < 0) M2.multiply(M3.makeRotationY(Math.PI)); M2.multiply(M3.makeRotationX(-(n.v < 22 ? n.spin : n.spin * 0.21) * sd)); row(B, o * 4 + w, M2.elements); extra(B, o * 4 + w); w++; }
    }
  }
  /** After the camera has moved: only the rivals it can see (with room to spare) go to the graphics chip. Most of the time that is one or two of the five. Those who are only some thirty pixels wide wear the light body. */
  seen(cam) {
    const { A, B, F, allA, allB, at, geo } = this, e = cam.matrixWorld.elements, tan = Math.tan(cam.fov * Math.PI / 360), wide = tan * cam.aspect * 1.3, D = this.deep ||= []; let n = 0, all = 0, far = 0;
    for (let i = 0; i < this.n; i++) { const p = at[i]; D[i] = -99; if (!p) continue; const x = p.x - e[12], y = p.y - e[13], z = p.z - e[14], deep = -(x * e[8] + y * e[9] + z * e[10]); if (deep < -8 || Math.abs(x * e[0] + y * e[1] + z * e[2]) > Math.max(deep, 0) * wide + 9) continue; D[i] = deep * tan; }
    const put = (to, from, i, k, m) => { for (const q in to) { const w = to[q].itemSize * m; for (let j = 0; j < w; j++) to[q].array[k * w + j] = from[q].array[i * w + j]; } };
    for (const near of [true, false]) for (let i = 0; i < this.n; i++) { if (D[i] < -50 || (D[i] < 28) !== near) continue; put(A, allA, i, all++, 1); if (near) put(B, allB, i, n++, 4); else put(F, allA, i, far++, 1); }                    // the near ones first: the wet road mirrors all of them
    geo[0].instanceCount = n; geo[1].instanceCount = all; geo[2].instanceCount = n * 4; geo[3].instanceCount = far; for (const k in A) A[k].needsUpdate = B[k].needsUpdate = F[k].needsUpdate = true;
  }
  dispose() { for (const o of this.all) this.world.take(o); this.mat.dispose(); for (const g of this.geo) g.dispose(); this.glb.dispose(); }
}
const M3 = new THREE.Matrix4();

export class GhostBody {
  constructor(world, light, geometry) {
    this.world = world; this.u = { uK: { value: 0 }, uTint: { value: new V3(0.45, 0.95, 1.5) } }; this.now = { s: 0, lat: 0, psi: 0, v: 0 }; this.at = new V3(0, -9999, 0); this.fw = new V3(0, 0, -1);
    this.depth = material(light, SH.GHOST_VS, SH.GHOST_FS, this.u, { colorWrite: false }); this.light = material(light, SH.GHOST_VS, SH.GHOST_FS, this.u, { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); this.meshes = [world.put(geometry, this.depth, 15.8, false), world.put(geometry, this.light, 15.9, false)]; this.m = new THREE.Matrix4();
  }
  /** near: distance to the camera and to the player's car: it fades before it is in the way. */
  pose(course, eye, me, dt, on) { const n = this.now; stand(course, n.s, n.lat, n.psi, this.m, this.at, this.fw); for (const o of this.meshes) set(o, this.m); const goal = on ? sstep(3.5, 9, this.at.distanceTo(eye)) * lerp(0.25, 1, sstep(1.5, 7, this.at.distanceTo(me))) : 0; this.u.uK.value += (goal - this.u.uK.value) * Math.min(1, dt * 5); const vis = this.u.uK.value > 0.01; this.meshes[0].visible = this.meshes[1].visible = vis; }
  dispose() { for (const o of this.meshes) this.world.take(o); this.depth.dispose(); this.light.dispose(); }
}
