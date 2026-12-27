// The camera: a weight on a spring. Every shot is seven numbers around the car:
//   az (0 behind, pi in front), dist, h (metres up), ahead and lookH (what it looks at), side, fov.
// A tall phone and a wide screen get their own numbers (this.wide slides from 0 to 1), and the lens is shifted so that the subject stands in the free part of the screen (setSafe).
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, damp, spring, wrap } from './util.js';

const KEYS = ['az', 'dist', 'h', 'ahead', 'lookH', 'side', 'fov'], RIGHT = new V3(), UP = new V3(), AHEAD = new V3(), P = new V3(), DIR = new V3(), SIDE = new V3(), TOP = new V3(), row = {}, lane = {};
export const VIEWS = ['behind', 'close', 'bonnet'];
// one row per view: [on a phone, on a wide screen]
const CHASE = { behind: { dist: [6.35, 5.75], h: [2.05, 1.46], fov: [60, 45], off: [0, 0.62] }, close: { dist: [4.75, 4.45], h: [1.52, 1.18], fov: [64, 50], off: [0, 0.5] }, bonnet: { dist: [5.2, 5.0], h: [1.7, 1.4], fov: [70, 58], off: [0, 0] } };

const AIR = 0.055, SOON = 0.15, PLAIN = { dist: [0, 0], h: [0, 0] }, GAZE = { az: -0.10, swing: 1 };                          // AIR: the part of an upright picture that stays free on both sides of the car, a little more than the 4 % that must be. SOON: seconds. GAZE: where the camera looks after the finish (az 0 ahead; about pi: back over the car, then it first comes close and turns afterwards) and how far it swings; a road with something to see there has its own (road.gaze), with lift: metres it looks higher while the results cover a phone

export class Rig {
  constructor(calm) {
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.22, 9000); this.cam.matrixAutoUpdate = false; this.calm = calm; this.eye = new V3(); this.aim = new V3(); this.last = new V3(); this.vel = new V3(); this.dir = new V3(0, 0, -1); this.planes = [new V3(), new V3()]; this.up = new V3(); this.right = new V3();
    this.C = {}; for (const k of KEYS) this.C[k] = 0; this.g = {}; this.a = {}; this.k = { x: 0, xV: 0, y: 0, yV: 0, z: 0, zV: 0 }; this.view = 0; this.bon = 0; this.safe = { top: 0, right: 0, bottom: 0, left: 0 }; this.lens = { x: 0, y: 0 }; this.bonEye = new V3(); this.bonAim = new V3(); this.t = 0; this.breath = 0; this.still = new V3(); this.cut();
  }
  /** The next frame starts from its goal instead of gliding there. */
  cut() { this.fresh = true; this.shove = this.burst = 0; this.slack = this.open = this.pan = this.beside = 0; this.held = { slack: 0, open: 0, pan: 0, beside: 0, lo: null, hi: null, over: null }; this.gap = [-9, 9]; this.roll = 0; this.lat = 0; this.pitch = 0; this.push = 0; this.eyeLat = 0; this.dodge = 0; this.rise = 0; this.lift = 0; this.cut_ = false; Object.assign(this.k, { x: 0, xV: 0, y: 0, yV: 0, z: 0, zV: 0 }); }
  resize(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; this.wide = sstep(0.55, 1.5, w / h); }
  kick(k, side = 0, wobble = 0) { if (this.calm) k *= 0.15; const q = this.k; q.xV += side * k * 0.5 + wobble * k * 0.4; q.yV -= k * 0.75; q.zV += side * k * 0.05 + wobble * k * 0.05; }
  shift(dx, dz) { for (const v of [this.eye, this.last, this.still]) { v.x += dx; v.z += dz; } }
  /** One of VIEWS by its name; returns the one that is on. */
  setView(name) { const i = VIEWS.indexOf(name); if (i >= 0) this.view = i; return VIEWS[this.view]; }
  nextView() { this.view = (this.view + 1) % VIEWS.length; return VIEWS[this.view]; }

  #two([phone, wide]) { return lerp(phone, wide, this.wide); }
  /** The free part of the screen (in the garage also without the title at the top): its middle (0..1 from the top left) and its size. */
  #free() { const { safe: s, w, h } = this, x0 = clamp(s.left / w, 0, 0.6), x1 = 1 - clamp(s.right / w, 0, 0.6), y0 = Math.max(clamp(s.top / h, 0, 0.6), this.head || 0), y1 = 1 - clamp(s.bottom / h, 0, 0.6); return this.f = Object.assign(this.f || {}, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(0.25, x1 - x0), h: Math.max(0.25, y1 - y0) }); }
  /** Opens the lens until something of this width and height (metres) fits into the free part. */
  #fit(fov, dist, width, height) { const f = this.#free(), t = Math.tan(fov * Math.PI / 360), need = Math.max(width / 2 / dist / (this.cam.aspect * f.w), height / 2 / dist / f.h); return Math.atan(Math.max(t, need)) * 360 / Math.PI; }

  /** The same for others: the angle that shows this width and height at a distance, at least `least`. */
  fit(least, dist, width, height) { return this.#fit(least, dist, width, height); }

  /* ------------------------------------------------ the shots */
  /** A high or a very long car asks for its own place of the camera: cam: { dist: [phone, wide], h: [phone, wide] } in garage.js, added to the numbers above. */
  chase(S, n, slope) {
    const v = CHASE[VIEWS[this.view]], own = this.own_, sp = clamp(n.v / 95, 0, 1.1), g = this.g; g.az = 0; g.dist = this.#two(v.dist) + this.#two(own.dist) + sp * lerp(0.75, 0.55, this.wide) + this.push * 0.8; g.h = this.#two(v.h) + this.#two(own.h) + sp * 0.05; g.ahead = lerp(9.5, 12, this.wide); g.lookH = lerp(0.95, 1.12, this.wide); g.side = 0; g.fov = this.#two(v.fov) + lerp(13, 11, this.wide) * sstep(0.2, 1, sp) + this.push * 9; return g;
  }
  /** look (road.jump.look, 0 when a road does not say): how much more the camera rises and looks down into what lies under the jump. */
  flight(S, n, fly, look = 0) { // over the water the camera swings out and shows the car, the harbour and the way down
    const g = this.chase(S, n), u = clamp((n.s - fly.lip) / (fly.touch - fly.lip), 0, 1), k = Math.sin(Math.min(1, u * 1.15) * Math.PI), w = this.wide; g.az = lerp(0.52, -0.16, sstep(0.25, 0.95, u)) * k * (1 + 0.6 * w); g.dist += lerp(1.9, 2.3, w) * k; g.h += lerp(1.3, 0.9, w) * k + 0.2; g.ahead = lerp(9.5, lerp(1.4, 3.0, w), k); g.lookH = lerp(0.95, lerp(1.40, 1.0, w), k); g.side = lerp(-0.75, 0.9, w) * k; g.fov += lerp(6, 3, w); if (look) { g.h += look * k; g.lookH -= look * 0.35 * k; g.fov += look * 4 * k; } return g;
  }
  /** The car on the grid, seen from the front: used behind the start screen, and as the first second of a race. t: seconds, slow. */
  grid(t) { const g = this.a, w = this.wide, a = Math.sin(t * 0.075), b = Math.sin(t * 0.052 + 1.3); g.az = lerp(2.80, 2.66, w) + 0.30 * a; g.dist = lerp(8.4, 7.4, w) + 0.8 * b; g.h = lerp(0.78, 0.74, w) + 0.30 * Math.sin(t * 0.061 + 0.4); g.ahead = 0.1; g.lookH = lerp(0.80, 0.62, w); g.side = 0; g.fov = this.#fit(lerp(38, 33, w), g.dist, 4.7, 2.6); return g; }
  /** The garage. v: shot of turntable.js, which glides by itself; here only the lens is opened until everything fits. */
  table(v) { const g = this.a; g.az = v.az; g.dist = v.dist; g.h = v.h; g.ahead = v.ahead; g.lookH = v.lookH; g.side = v.side; g.fov = this.#fit(12, v.far, v.wide, v.tall); return g; }
  /** Over the line, about two seconds: the camera drops to the road and swings beside the car, on the side from which car and sun are both in the picture. t: seconds since the line. */
  line(t, sun, th) {
    const g = this.l ||= {}, k = sstep(0, 0.75, t); if (t < 0.1 || !this.sunny) this.sunny = wrap(Math.atan2(sun.x, -sun.z) - th) <= 0 ? 1 : -1;
    g.az = this.sunny * this.#two([0.31, 0.68]) * k; g.dist = lerp(6, this.#two([8.2, 8.5]), sstep(0, 1.6, t)); g.h = lerp(1.3, 0.72, k); g.ahead = lerp(6, this.#two([2.0, 4.2]), k); g.lookH = lerp(1.0, this.#two([1.75, 1.35]), k); g.side = 0; g.fov = this.#two([62, 52]); return g;
  }
  /** After the line: the camera lets the car go a little and drifts round it, always with the sun in the picture. */
  home(t) { const g = this.a, w = this.wide, m = sstep(0, 6, t), low = sstep(0.3, 0.5, this.safe.bottom / this.h) * (1 - w);                    // low: the results cover the lower half of a phone, so the car stands higher and a little smaller
     g.az = (this.gaze.az + this.gaze.swing * lerp(0.13, 0.24, w) * Math.sin(t * 0.085 - 0.5)) * (Math.abs(this.gaze.az) > 1.5 ? sstep(2.6, 8, t) : m); g.dist = lerp(6.2, lerp(8.6, 8.2, w), m) + 0.8 * Math.sin(t * 0.06) * m; g.h = lerp(1.5, lerp(1.25, 1.0, w) + 0.35 * Math.sin(t * 0.07 + 2), m); g.ahead = Math.abs(this.gaze.az) > 1.5 ? lerp(9, 0.1, sstep(0, 3, t)) : lerp(9, lerp(1.2, 3.0, w), m); g.lookH = lerp(1.0, lerp(1.9, 1.35, w) - (0.62 - (this.gaze.lift || 0)) * low, m); g.side = 0; g.fov = lerp(this.#two([62, 50]), this.#fit(lerp(50, 38, w), g.dist, 3.4 + 0.5 * low, 2.4), m); return g; }
  blend(a, b, t) { const o = this.b ||= {}; for (const k of KEYS) o[k] = lerp(a[k], b[k], t); if (Math.abs(a.az - b.az) > 1.5) o.ahead = lerp(a.ahead, b.ahead, sstep(0.62, 1, t)); return o; }                            // on a big swing keep the car in the middle until the end

  /** ctx: { dt, course, S (state of the car), n (its blended numbers), hero, mode: 'grid' | 'race' | 'after' | 'table' | 'attract', open: 0..1 (how far the opening has turned into the chase), after, clock } */
  update(ctx) {
    const { dt, course, S, n, hero, mode } = ctx, C = this.C; this.own_ = hero.spec.cam || PLAIN; this.size = hero.shape; this.breath = damp(this.breath, 0, 4, dt); const fresh = this.fresh, car = hero.at, r0 = course.row(n.s, row), th = r0.th, slope = S.air ? course.fly.slope(n.s) * 0.55 : r0.gr, racing = mode === 'race'; this.t += dt; this.push = damp(this.push, S.burn && racing ? 1 : 0, 3.2, dt); this.#shove(S, racing, dt); let g, rate = 7;
    this.head = mode === 'table' ? lerp(0.085, 0.10, this.wide) : 0; if (mode === 'table') { g = this.table(ctx.shot); rate = 0; } else if (mode === 'attract') { g = this.grid(ctx.clock); rate = 1.6; } else if (mode === 'after') { this.gaze = ctx.course.road.gaze || GAZE; g = this.blend(this.chase(S, n), this.home(ctx.after), sstep(0.2, 5, ctx.after)); rate = 2.4; const t = ctx.after, k = this.calm || !ctx.sun || Math.abs(this.gaze.az) > 1.5 ? 0 : 1 - sstep(1.9, 4.6, t); if (k > 0) { g = this.blend(g, this.line(t, ctx.sun, th), k); rate = lerp(2.4, 7, k); } }
    else if (ctx.open < 1) { g = this.blend(this.grid(ctx.clock), this.chase(S, n), ctx.open); rate = 0; } else if (S.air) { g = this.flight(S, n, course.fly, course.road.jump.look); rate = 3.4; } else { g = this.chase(S, n); const k = racing && ctx.course.road.over ? ctx.course.road.over(n.s) * (this.calm ? 0.5 : 1) : 0; if (k > 0) { g.h += k * this.#two([4.6, 3.7]); g.dist += k * this.#two([1.6, 1.2]); g.ahead -= k * this.#two([6.4, 7.0]); g.lookH -= k * 0.9; g.fov += k * 3; rate = 2.6; } const q = racing && !this.calm ? course.road.look?.(n.s) : null; if (q) { g.lookH += q[0]; g.side += q[1]; g.fov += q[2]; rate = 3; } }                                           // road.over(metre), 0..1: the camera rises and looks down, because there is something to see below the road. road.look(metre): null or [metres the aim goes up, to the right, degrees the lens opens], for something to see beside the road
    for (const k of KEYS) C[k] = rate && !fresh ? damp(C[k], g[k], k === 'fov' ? Math.min(rate, 3.4) : k === 'dist' ? Math.min(rate, 3.0) : rate, dt) : g[k];
    // the heading follows the road, a little late; a slide turns the view slightly into the corner
    const live = racing || mode === 'grid', yaw = th + (live ? n.psi * 0.16 + Math.atan2(n.latV, Math.max(n.v, 20)) * 0.35 + clamp(course.kap(n.s + 16) * 7, -lerp(0.06, 0.13, this.wide), lerp(0.06, 0.13, this.wide)) : 0); this.yaw = fresh ? yaw : this.yaw + wrap(yaw - this.yaw) * (1 - Math.exp(-(live ? 6.5 : 1.6) * dt)); this.pitch = fresh ? slope : damp(this.pitch, slope, S.air ? 2.4 : this.calm ? 3.2 : 5.5, dt);
    const reach = lerp(1.0, 1.9, this.wide), v = CHASE[VIEWS[this.view]], bend = clamp(course.kap(n.s + 30) * 260, -1, 1), off = this.#two(v.off) * (bend ? -bend : -1) * ctx.open; let want = racing ? clamp(off - (n.latV * 0.055 + n.psi * 0.95), -reach, reach) : 0; for (const q of ctx.rivals) { const d = q.now.s - n.s, e = q.now.lat - n.lat; if (d > -15 && d < 1 && e * want > 0 && Math.abs(e) < 6) want *= -0.4; }                 // lean away from a car that comes up on that side
    this.lat = fresh ? 0 : damp(this.lat, want, 4, dt);          // the car leaves the middle of a wide picture
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), a = Math.atan(this.pitch), pc = Math.cos(a), ps = Math.sin(a), ca = Math.cos(C.az), sa = Math.sin(C.az), { eye, aim, k: q } = this; AHEAD.set(s * pc, ps, -c * pc); RIGHT.set(c, 0, s); this.lift = damp(this.lift || 0, S.air ? 0.35 : 0, 3, dt);
    const far = C.dist * (1 + this.slack) + (this.shove || 0); eye.copy(car).addScaledVector(AHEAD, -ca * far).addScaledVector(RIGHT, sa * C.dist + this.lat); eye.y += C.h + this.lift; if (mode === 'table') eye.addScaledVector(AHEAD, C.ahead).addScaledVector(RIGHT, C.side);
    if (mode !== 'attract' && mode !== 'table') { this.dt = dt; this.#inside(course, n.s - Math.cos(this.yaw - th) * ca * far, S, ctx.rivals); }
    spring(q, 'x', 'xV', 0, 3.6, 0.32, dt); spring(q, 'y', 'yV', 0, 3.4, 0.34, dt); spring(q, 'z', 'zV', 0, 2.6, 0.4, dt);
    const sp = clamp(n.v / 95, 0, 1.1), rough = this.calm || !racing ? 0 : sp * sp * 0.011 * (S.air ? 0.15 : 1) + (S.burn ? 0.010 : 0) + S.scrape * 0.014 + S.aqua * 0.010, t = this.t, nx = Math.sin(t * 31.7) * 0.6 + Math.sin(t * 53.1 + 1) * 0.4, ny = Math.sin(t * 37.3 + 2) * 0.6 + Math.sin(t * 61.7) * 0.4;
    aim.copy(car).addScaledVector(AHEAD, C.ahead).addScaledVector(RIGHT, C.side + this.lat * lerp(0.35, 0.55, this.wide)); aim.y += C.lookH; this.#frame(hero, racing && !S.air, dt); const wob = (nx * rough + q.x * 0.30) * C.dist * 0.4; aim.x += wob * RIGHT.x; aim.z += wob * RIGHT.z; aim.y += (ny * rough + q.y * 0.32) * C.dist * 0.30; eye.y += q.y * 0.07;
    this.wider = (racing ? this.burst || 0 : 0) + this.open; if (ctx.fly) { const { eye: e, aim: a, k, fov } = ctx.fly; eye.lerp(e, k); aim.lerp(a, k); this.wider = (fov - C.fov) * k; }                       // the flight at the opening ends in this very place
    this.#bonnet(ctx, nx * rough, ny * rough); this.roll = damp(this.roll, this.calm || !racing ? 0 : clamp(-course.kap(n.s) * n.v * 0.10 - n.psi * 0.045, -0.07, 0.07), 4, dt); this.#aim(this.roll + q.z * 0.05 + nx * rough * 0.12, dt, fresh); this.fresh = false;
  }
  /** The nitro fires: in the first tenth of a second the car jumps away from the camera and the lens opens, then the camera comes after it, a little too far, and settles. Not with fewer movements. */
  #shove(S, racing, dt) {
    const t = S.burn && racing && !this.calm ? S.burnT : -1, far = t < 0 ? 0 : t < 0.12 ? sstep(0, 0.12, t) : Math.exp(-(t - 0.12) * 3.4) * Math.cos((t - 0.12) * 4.3), open = t < 0 ? 0 : t < 0.15 ? sstep(0, 0.15, t) : Math.exp(-(t - 0.15) * 3.0);
    this.shove = damp(this.shove || 0, far * 1.6, t < 0 ? 5 : 40, dt); this.burst = damp(this.burst || 0, open * 11, t < 0 ? 5 : 40, dt); if (t >= 0 && t < 0.05 && !this.hitT) { this.hitT = 1; this.k.xV += 0.10; this.k.yV -= 0.22; } else if (t < 0) this.hitT = 0;
  }
  /** Upright screens are narrow: in a slide the car stands across the picture, and its tail or its nose left it. The camera falls back (at most 12 %; if that is not enough, more than 35 degrees across, the lens opens by up to 8 degrees), goes sideways with the car (as far as walls allow; the view keeps its direction), and turns after it only by what is
   *  then still missing, until the whole outline (hero.shape.hull) has 4 % of air. Each of them waits behind two filters, quick to begin and slow to let go: the small swings of a slide do not swing the picture, and one does not feel its end. On wide screens nothing happens. */
  #frame(hero, on, dt) {
    const { eye, aim, held: h } = this, up = on ? 1 - sstep(0.85, 1.1, this.cam.aspect) : 0; let lo = -9, hi = 9, a = -9, b = 9, over = 0; DIR.subVectors(aim, eye).normalize(); SIDE.set(-DIR.z, 0, DIR.x).normalize();
    if (up > 0) {
      TOP.crossVectors(SIDE, DIR); const c = Math.cos(this.roll), s = Math.sin(this.roll), tan = (d) => Math.tan(d * Math.PI / 360) * this.cam.aspect, half = tan(this.C.fov + this.open), mid = this.lens.x * half, L = half * (1 - 2 * AIR); let x0 = 9, x1 = -9, z0 = 1, z1 = 1;
      for (const q of hero.shape.hull) { hero.point(q[0], q[1], q[2], P).sub(eye); const z = Math.max(1, P.dot(DIR)), x = (P.dot(SIDE) * c + P.dot(TOP) * s) / z + mid; if (x < x0) { x0 = x; z0 = z; } if (x > x1) { x1 = x; z1 = z; } }
      lo = (x1 - L) * z1; hi = (x0 + L) * z0; if (h.lo !== null && dt > 0) { const l = lo, r = hi; lo += clamp((lo - h.lo) / dt * SOON, 0, 0.9); hi += clamp((hi - h.hi) / dt * SOON, -0.9, 0); h.lo = l; h.hi = r; } else { h.lo = lo; h.hi = hi; }                 // metres: between lo and hi the whole car is in the picture; SOON looks a little ahead
      over = (x1 - x0) / (2 * L) * (1 + this.slack) * half / tan(this.C.fov); { const o = over; if (h.over !== null && dt > 0) over += clamp((over - h.over) / dt * 0.18, 0, 0.3); h.over = o; } if (lo > hi) lo = hi = (lo + hi) / 2; const d = clamp(clamp(h.beside, lo, hi), ...this.gap); a = x1 - d / z1 - L; b = x0 - d / z0 + L; if (a > b) a = b = (a + b) / 2; lo *= up; hi *= up; a *= up; b *= up;
    } else h.lo = h.hi = h.over = null;
    this.#soft('slack', clamp(over - 0.84, 0, 0.12) * up, 9, dt); this.#soft('open', clamp((over / 1.12 - 0.94) * 51, 0, 8) * up, 9, dt); this.#soft('beside', lo, hi, dt); this.#soft('pan', a, b, dt); const d = clamp(this.beside, ...this.gap); if (d) { eye.addScaledVector(SIDE, d); aim.addScaledVector(SIDE, d); this.eyeLat += d; }
    if (Math.abs(this.pan) > 1e-5) aim.addScaledVector(SIDE, this.pan * Math.hypot(aim.x - eye.x, aim.z - eye.z));
  }
  /** Glides to a value between lo and hi, the one nearest to nothing: quickly when it has to, slowly when it may. */
  #soft(k, lo, hi, dt) { const h = this.held, v = h[k], must = v < lo || v > hi; h[k] = damp(v, must ? clamp(v, lo, hi) : clamp(0, lo, hi), must ? 20 : 2.4, dt); this[k] = damp(this[k], h[k], 12, dt); }
  /** Stays above the road, between the walls, and under the ceiling of the passage and the tunnel. */
  #inside(course, cs, S, rivals) {
    const r = course.row(cs, row), { eye } = this, dx = eye.x - r.x, dz = eye.z - r.z, c = course.road.cuts?.[0]; const l0 = dx * Math.cos(r.th) + dz * Math.sin(r.th); let l = l0;
    // it goes the same way as the car: through the short cut, or past it
    if (!c || cs < c.from - 40 || cs > c.to) this.cut_ = false; else if (S.s < c.to) this.cut_ = !!S.cut || (S.s < c.from && S.lat * c.side > course.hw(S.s) + 0.3); const L = course.lane(cs, this.cut_ ? c.side * 99 : c && cs > c.from ? 0 : l, lane); if (this.cut_ && cs <= c.from && cs > c.from - 14) { const a = course.hw(cs) + c.gap, b = a + c.width; L.lo = c.side > 0 ? a : -b; L.hi = c.side > 0 ? b : -a; }
    let near = 0; for (const q of rivals) { const d = q.now.s - cs, e = l - q.now.lat; if (d > -4.5 && d < 4.5 && Math.abs(e) < 3) l += (e < 0 ? -1 : 1) * (3 - Math.abs(e)) * (1 - Math.abs(d) / 6); near = Math.max(near, sstep(4.2, 2.2, Math.hypot(d * 0.7, l - q.now.lat)) * 0.8); }                                            // and never sits in another car
    const air = course.inAir(cs), m = Math.min(0.9, (L.hi - L.lo) * 0.2); const goal = (air ? l : clamp(l, L.lo + m, L.hi - m)) - l0, at = l0 + (this.dodge = this.fresh ? goal : damp(this.dodge, goal, 12, this.dt));
    eye.x += Math.cos(r.th) * (at - l0); eye.z += Math.sin(r.th) * (at - l0); this.eyeLat = at; this.gap[0] = air ? -9 : Math.min(0, L.lo + m - at); this.gap[1] = air ? 9 : Math.max(0, L.hi - m - at); if (air) { this.rise = damp(this.rise || 0, near, 10, this.dt); eye.y += this.rise; return; } this.rise = damp(this.rise || 0, near, 10, this.dt); eye.y += this.rise; eye.y = Math.max(eye.y, r.y - at * Math.sin(r.bank) + 0.55); const t = course.road.light.tunnel; if (t && cs > t[0] && cs < t[1]) eye.y = Math.min(eye.y, r.y + 5.2); if (this.cut_) eye.y = Math.min(eye.y, r.y + 3.7);
  }
  /** The view from the bonnet: the camera climbs over the roof into its seat. */
  #bonnet({ dt, hero, n, S, mode, course }, nx, ny) {
    this.bon = damp(this.bon, VIEWS[this.view] === 'bonnet' && mode === 'race' ? 1 : 0, 7, dt); if (this.bon < 0.004) return; const [h, z] = hero.x.eye, m = this.bon, over = Math.sin(m * Math.PI) * 1.1; hero.point(0, h, -z, this.bonEye); hero.point(nx * 1.2 + this.k.x * 0.1 + n.wheel * 1.4, h - 0.62 + ny * 1.2 + this.k.y * 0.3 + (S.air ? 0.4 : 0), -z - 12, this.bonAim);
    this.eye.lerp(this.bonEye, m); this.eye.y += over; this.aim.lerp(this.bonAim, m); this.#clear(course, n.s + z * m - this.C.dist * (1 - m), n.lat);
  }
  /** The bonnet is a metre ahead of the car: when the car hits the blunt end between road and passage, its camera would already stand inside the wall. */
  #clear(course, s, lat) { if (course.inAir(s)) return; const r = course.row(s, row), { lo, hi } = course.lane(s, lat, lane), L = course.lane(s + 1.5, lat, lane), e = this.eye, c = Math.cos(r.th), k = Math.sin(r.th), l = (e.x - r.x) * c + (e.z - r.z) * k, d = clamp(l, Math.max(lo, L.lo) + 0.4, Math.min(hi, L.hi) - 0.4) - l; this.eyeLat = l + d; e.x += c * d; e.z += k * d; }
  /** Exactly here, now: for pictures of a world that stands still. safe: null, or the free area for this picture only. */
  stand({ eye, aim, fov }, safe) { const own = this.safe; this.safe = safe || { top: 0, right: 0, bottom: 0, left: 0 }; this.head = 0; this.eye.copy(eye); this.aim.copy(aim); this.breath = 0; this.wider = fov - this.C.fov; this.#aim(0, 0, true); this.safe = own; }
  /** Everything stand() changes, and back again. */
  keep() { const { eye, aim, still, last, vel } = this; return { v: [eye, aim, still, last, vel].map((q) => q.clone()), x: this.lens.x, y: this.lens.y, breath: this.breath, wider: this.wider, rolled: this.rolled, head: this.head, fresh: this.fresh }; }
  back(k) { [this.eye, this.aim, this.still].forEach((q, i) => q.copy(k.v[i])); this.lens.x = k.x; this.lens.y = k.y; this.wider = k.wider; this.head = k.head; this.breath = 0; this.#aim(k.rolled || 0, 0, false); this.breath = k.breath; [this.eye, this.aim, this.still, this.last, this.vel].forEach((q, i) => q.copy(k.v[i])); this.rolled = k.rolled; this.fresh = k.fresh; }
  /** Pause: the world stands still, the camera floats a hand's breadth. */
  hold(dt) { this.t += dt; this.breath = damp(this.breath, this.calm ? 0 : 1, 1.5, dt); this.eye.copy(this.still); this.#aim(this.rolled, dt, false); this.vel.set(0, 0, 0); }
  #aim(roll, dt, fresh) {
    this.still.copy(this.eye); this.rolled = roll; if (this.breath > 0.002) { const b = this.breath, t = this.t; this.eye.addScaledVector(this.right, Math.sin(t * 0.45) * 0.16 * b); this.eye.y += Math.sin(t * 0.33 + 1) * 0.07 * b; }
    const { cam, eye, aim, dir, up, right, last, vel } = this; dir.subVectors(aim, eye).normalize(); RIGHT.set(-dir.z, 0, dir.x).normalize(); UP.crossVectors(RIGHT, dir); const cr = Math.cos(roll), sr = Math.sin(roll); right.copy(RIGHT).multiplyScalar(cr).addScaledVector(UP, sr); up.copy(UP).multiplyScalar(cr).addScaledVector(RIGHT, -sr);
    cam.matrix.set(right.x, up.x, -dir.x, eye.x, right.y, up.y, -dir.y, eye.y, right.z, up.z, -dir.z, eye.z, 0, 0, 0, 1); cam.position.copy(eye); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert(); cam.fov = this.C.fov + (this.wider || 0); cam.updateProjectionMatrix();
    const f = this.#free(), sx = (f.x - 0.5) * 2, sy = (0.5 - f.y) * 2, k = fresh ? 1 : 1 - Math.exp(-(this.safe.bottom > this.h * 0.3 ? 6 : 3) * dt), e = cam.projectionMatrix.elements; this.lens.x += (sx - this.lens.x) * k; this.lens.y += (sy - this.lens.y) * k; e[8] = -this.lens.x; e[9] = -this.lens.y; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    for (const [i, sg] of [[0, 1], [1, -1]]) this.planes[i].copy(right).multiplyScalar(sg * e[0]).addScaledVector(dir, 1 + sg * this.lens.x).normalize();                                    // the left and right edges of what it sees
    if (!fresh && dt > 0) { vel.subVectors(eye, last).multiplyScalar(1 / dt); if (vel.length() > 220) vel.set(0, 0, 0); } else vel.set(0, 0, 0); last.copy(eye);
  }
  /** Screen place (0..1, y up) of a point in the world, written into out. Returns false when it lies behind. */
  project(p, out) { const front = P.subVectors(p, this.eye).dot(this.dir) > 0; P.copy(p).applyMatrix4(this.cam.matrixWorldInverse).applyMatrix4(this.cam.projectionMatrix); out.set(P.x * 0.5 + 0.5, P.y * 0.5 + 0.5); return front; }
}
