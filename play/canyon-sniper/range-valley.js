// The range in the drowned valley: in both trials the player moves the water. t15 Ducks in a row: bath ducks as large as boats drift in the sun; a lever on the dam opens its sluice, and all of them line up and swim to it, faster and faster. In the stream they are worth more, and what goes through is gone.
// t16 The frog choir: at the blue hour paper frogs sit on lily pads and glow. A hit on a floating drum sends a ring over the lake, and every frog it reaches leaps; in the air it is worth three times as much.
import * as THREE from 'three';
import { GOLD, TAU, clamp, createRange, hex, sstep } from './range.js';
import { MAT, Shape, at } from './range-toys.js';
import { createSluices } from './sluices.js';
import { FULL, damZ } from './valley-lake.js';

// on a phone a duck is a finger's breadth wide in the glass: it needs half as many facets there, and it is drawn three times (picture, mirror, shadow)
let fine = 1; const less = (o) => ({ ...o, ...(o.n ? { n: Math.max(6, Math.round(o.n * fine)) } : {}), ...(o.steps ? { steps: Math.max(1, Math.round(o.steps * fine)) } : {}) });
class Toy extends Shape { turn(line, o = {}) { return super.turn(line, less(o)); } bar(points, r, o = {}) { return super.bar(points, r, less(o)); } }
const ball = (line, o) => new Toy().turn(line, { n: 20, steps: 3, ...o }), ROUND = [[0, -1], [0.55, -0.84], [0.92, -0.38], [0.98, 0.12], [0.72, 0.68], [0.36, 0.93], [0, 1]];
/** what a phone mirrors in the water: only what says so (valley-lake.js) */
const mirrored = (own) => { for (const m of own.group.children) if (m.isInstancedMesh) m.userData.mirror = true; };
/** what stands in the lake, and how wide one keeps away from it: [x, z, metres]. What floats there on other days is away meanwhile */
const towers = (place) => { place.built.swim(false); return place.stands.map((o) => [o.x, o.z, o.r + 9]); };
/** what a tower covers does not count: the ring must not lie on stone. [x, z, half its width, metres over the full lake]: church, town hall, chapel, mill */
const WALLS = [[-46, -398, 7, 46], [55, -459, 6.5, 24], [-142, -548, 6.5, 26], [106, -350, 6, 16]];
const covered = (EP, p) => { const x = p.x - EP.x, z = p.z - EP.z, l = x * x + z * z; return WALLS.some(([a, b, w, h]) => { const u = ((a - EP.x) * x + (b - EP.z) * z) / l; return u > 0 && u < 0.99 && Math.hypot(x * u - a + EP.x, z * u - b + EP.z) < w && EP.y + (p.y - EP.y) * u < FULL + h; }); };
/** a way through the water that goes around everything that stands there */
const around = (rocks, way) => { const l = way.getSpacedPoints(18); for (let n = 0; n < 2; n++) for (const p of l.slice(1, -2)) for (const [a, b, r] of rocks) { const dx = p.x - a, dz = p.z - b, d = Math.hypot(dx, dz); if (d < r) { const q = (r + 0.5) / Math.max(d, 0.1); p.x = a + dx * q; p.z = b + dz * q; } } return new THREE.CatmullRomCurve3(l, false, 'centripetal'); };

// ================================================================ t15 Ducks in a row
/** two units long, looks along +z, swims with its water line at y 0 */
const duckShape = (hat) => {
  const s = new Toy(), body = { mat: MAT.CLAY };
  s.put(ball(ROUND, body), at(0, 0.18, -0.06, null, 0, [0.80, 0.62, 1.10]));
  s.put(ball([[0.42, -0.3], [0.34, 0.1], [0.20, 0.5], [0.05, 0.78], [0, 0.80]], { ...body, n: 14 }), at(0, 0.42, -0.86, [1, 0, 0], -0.72, [1, 1, 0.55]));
  s.put(ball([[0.52, -0.42], [0.42, 0], [0.46, 0.30]], { ...body, n: 16 }), at(0, 0.72, 0.50, [1, 0, 0], 0.25)).put(ball(ROUND, body), at(0, 1.26, 0.66, null, 0, [0.52, 0.50, 0.55]));
  // the beak, a little open, laughs
  for (const [y, a, k] of [[1.24, 0.10, 1], [1.12, 0.42, 0.8]]) s.put(ball(ROUND, { mat: MAT.CLAY, tint: 1, n: 14, steps: 2 }), at(0, y, 1.22, [1, 0, 0], a, [0.30 * k, 0.075, 0.34 * k]));
  for (const e of [-1, 1]) {
    s.put(ball(ROUND, { mat: MAT.CLAY, shade: 0.03, n: 14, steps: 2 }), at(e * 0.35, 1.42, 1.00, null, 0, [0.125, 0.165, 0.14])); s.put(ball(ROUND, { mat: MAT.LIGHT, n: 8, steps: 2 }), at(e * 0.41, 1.50, 1.105, null, 0, 0.042));      // black beads with a spark in them
    s.put(ball(ROUND, { ...body, tint: (u, v) => (v < 0.34 ? 1 : 0), n: 14 }), at(e * 0.74, 0.34, -0.16, [0, 0, 1], e * -0.22, [0.17, 0.36, 0.66]));
  }
  if (hat) { s.put(new Toy().turn([[0.62, 0], [0.60, 0.04], [0.34, 0.07], [0.32, 0.40], [0.30, 0.44], [0, 0.45]], { n: 20, steps: 1, mat: MAT.CLAY, tint: 1 }), at(0, 1.66, 0.60, [1, 0, 0], -0.16)); s.put(ball(ROUND, { mat: MAT.GOLD, n: 10, steps: 2 }), at(0.24, 1.86, 0.86, null, 0, 0.12)); }
  else s.bar([[0, 1.72, 0.62], [0.02, 1.92, 0.54], [0.10, 1.98, 0.40]], (v) => 0.05 * (1 - 0.7 * v), { n: 6, steps: 3, mat: MAT.CLAY, tint: 1 });      // three hairs would be too many: one
  return s;
};
const PLUMS = [['#eda800', '#e0401a'], ['#f2b20a', '#d8381c'], ['#e89a00', '#e05414'], ['#f0b820', '#dc4020'], ['#f7f3e6', '#f08c28'], ['#5cc7d8', '#f0a030']].map((c) => c.map((h) => hex(h)));
export const createT15 = (G) => createRange(G, (k) => {
  fine = G.core.tier.name === 'high' ? 1 : 0.62;
  const { toys, fx, vec, place, st, own } = k, { lake } = place, YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1), XAX = vec(1, 0, 0), Q1 = new THREE.Quaternion(), V1 = vec(), V2 = vec(), P3 = vec(), HOLD = 10, N = 11, rocks = towers(place);
  const sluices = createSluices(G, { hold: HOLD }), { gates } = sluices;
  toys.kind('duck', duckShape(false), N); toys.kind('mother', duckShape(true), 2);
  const free = (x, z) => rocks.every(([a, b, r]) => Math.hypot(x - a, z - b) > r) && z > damZ(x) + 60, spot = (o) => { for (let i = 0; i < 40; i++) { const u = k.R(), z = -205 - 430 * u, x = (k.R() - 0.5) * (150 + 260 * u) - 6; if (free(x, z) && ducks.every((q) => q === o || q.gone > 0 || Math.hypot(q.x - x, q.z - z) > 30)) return [x, z]; } return [0, -240]; };
  /** a duck: drifts on a slow round (home, turning), is drawn along a way to the sluice, or glides out. Everything as a function of the time, so that the lead is right */
  const ducks = [], pose = { x: 0, z: 0 }, near = (o, T, out = pose) => {
    const t = o.t + T;
    if (o.st === 'drift') { const a = o.a + t * o.spin, r = 13; out.x = o.hx + Math.cos(a) * r * Math.min(1, t / 3); out.z = o.hz + Math.sin(a) * r * 0.7 * Math.min(1, t / 3); }
    else if (o.st === 'pull') { const l = Math.min(o.L, o.from + o.v0 * t + 0.5 * o.acc * t * t); o.way.getPointAt(clamp(l / o.L, 0, 1), P3); out.x = P3.x; out.z = P3.z; }
    else { const d = o.glide * (1 - Math.exp(-t * 0.8)) / 0.8; out.x = o.hx + o.dx * d; out.z = o.hz + o.dz * d; }
    return out;
  };
  for (let i = 0; i < N; i++) {
    const mum = i === 0, s = mum ? 5.6 : 4.3, h = toys.add(mum ? 'mother' : 'duck', { s }), o = { i, mum, s, h, st: 'drift', t: 0, gone: 0, up: 1, x: 0, z: 0, hx: 0, hz: 0, a: 0, spin: 0.2, yaw: 0, tilt: 0, way: null, L: 1, from: 0, v0: 0, acc: 0, glide: 0, dx: 0, dz: 0, v: 0, wake: 0 };
    o.t_ = k.target({ kind: 'duck', o, r: s * 0.80, view: s * 5.2, worth: mum ? 110 : 70, sound: 'range-glass', rate: 1.5, follow: (T, out) => { near(o, T); return out.set(pose.x, (T > 0.02 ? lake.level + lake.fall * Math.min(T, 1.2) : lake.at(pose.x, pose.z)) + o.s * 0.72, pose.z); } });
    ducks.push(o);
  }
  const reach = (o, st_) => { Object.assign(o, { st: st_, t: 0 }); };
  function drift(o) { near(o, 0); o.a = k.R() * TAU; o.hx = pose.x; o.hz = pose.z; o.spin = (k.R() < 0.5 ? -1 : 1) * (0.16 + 0.10 * k.R()); reach(o, 'drift'); }
  function appear(o) { const [x, z] = spot(o); Object.assign(o, { hx: x, hz: z, x, z, up: 0, gone: 0 }); const c = o.mum ? PLUMS[4] : PLUMS[o.i % 7 === 5 ? 5 : Math.floor(k.R() * 4)]; o.h.a = c[0]; o.h.b = c[1]; o.st = 'drift'; o.t = 0; drift(o); o.hx = x; o.hz = z; }
  /** a sluice is open: they line up, the nearest first, mother before all, and follow her */
  let goal = null;
  function pull(g) {
    goal = g; const m = g.o.mouth, l = ducks.filter((o) => !o.gone).sort((a, b) => (b.mum - a.mum) || Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z));
    G.play('horn', { volume: 0.12, rate: 3.0, pan: G.pan(V1.set(l[0]?.x || 0, FULL, l[0]?.z || 0)) });
    // one common lane down the middle of the lake: everybody swims to where it begins, then in line
    const D = vec(m.x * 0.72, FULL, -470), E_ = vec(m.x * 0.92, FULL, -640), M = vec(m.x, FULL, m.z + 9);
    l.forEach((o, n) => {
      const A = vec(o.x, FULL, o.z), ahead = o.z < -520, B = vec(Math.sin(o.yaw) * 16 + o.x, FULL, Math.cos(o.yaw) * 16 + o.z);
      const way = around(rocks, new THREE.CatmullRomCurve3(ahead ? [A, B, E_.clone().lerp(M, 0.45), M] : [A, B, D.clone().add(V1.set((n % 2 ? 7 : -7), 0, 0)), E_, M], false, 'centripetal')); way.arcLengthDivisions = 90;
      Object.assign(o, { way, L: way.getLength(), from: 0, v0: Math.max(4, o.v) }); o.acc = Math.max(1.6, 2 * (o.L * 0.92 - o.v0 * (HOLD + 1 + n * 0.55)) / (HOLD + 1 + n * 0.55) ** 2); reach(o, 'pull');
    });
  }
  function letGo() { goal = null; for (const o of ducks) if (o.st === 'pull' && !o.gone) { near(o, 0.05, V1); near(o, 0); const dx = V1.x - pose.x, dz = V1.z - pose.z, l = Math.hypot(dx, dz) || 1; Object.assign(o, { hx: pose.x, hz: pose.z, dx: dx / l, dz: dz / l, glide: Math.min(l / 0.05, 24) }); reach(o, 'glide'); } }
  // the golden one crosses in front of everybody, bow wave and all
  const gh = toys.add('mother', { a: GOLD, b: GOLD, mat: MAT.GOLD, s: 5.4, glow: 0.5, on: false }), gx = (t) => -118 + 25 * t, gz = (t) => -268 + 26 * Math.sin(t * 0.8), gold = { t: 0, on: false, stay: 10, target: k.target({ r: 4.4, view: 26, rank: 0, sound: 'bell', rate: 1.5, follow: (T, out) => out.set(gx(gold.t + T), lake.level + 4, gz(gold.t + T)) }), show() { this.on = true; this.t = 0; }, hide() { this.on = false; } };
  mirrored(own);
  const wash = (x, z, n, s) => { for (let i = 0; i < n; i++) fx.blow(x + (k.R() - 0.5) * 3, lake.level + 0.4, z + (k.R() - 0.5) * 3, (k.R() - 0.5) * s, 3 + k.R() * s, (k.R() - 0.5) * s, 0.9, 2.6, 1.1, [0.80, 0.88, 0.90], { alpha: 0.6, fall: 9 }); };
  return {
    targets: [...ducks.map((o) => o.t_), ...sluices.targets, gold.target], gold, hint: 'ducks', close: 60, slow: 0.7, low: 404,
    stage: { at: vec(0, 408, -360), r: 230 }, frame: [[0, -6.4], [0, -5]], wind: (w) => 1.1 + Math.sin(w * 0.16) * 0.7, spot: () => V2.set(0, 412, -260),
    poster: [{ from: [-30, 424, -120], look: [6, 414, -330], fov: 58, sway: 10 }, { from: [-44, 421, -128], look: [16, 414, -320], fov: 46, sway: 14 }],
    begin() { place.setLight('clear'); sluices.all(false, false); lake.set(FULL); goal = null; for (const o of ducks) { o.gone = 1; } for (const o of ducks) { appear(o); o.up = 1; o.t = 4; } },
    aim() {
      sluices.aim(!goal); for (const g of gates) { g.t.worth = 40; g.t.rank = 1.5 + g.i * 0.1; }
      for (const o of ducks) { const t = o.t_; t.on = !o.gone && o.up > 0.85 && o.z > damZ(o.x) + 14; if (!t.on) continue; t.follow(0, t.pos); t.hidden = covered(k.EP, t.pos); near(o, 0.1, V1); t.vel.set((V1.x - o.x) * 10, 0, (V1.z - o.z) * 10); t.rank = 1 + (o.st === 'pull' ? -0.25 : 0) + (o.mum ? -0.05 : 0); }
      const g = gold.target; g.on = gold.on; if (gold.on) { g.follow(0, g.pos); g.vel.set(25, 0, 21 * Math.cos(gold.t * 0.8)); }
    },
    step(w) {
      sluices.step(w); if (goal && !goal.o.goal) letGo();
      const time = st.w;
      for (const o of ducks) {
        const h = o.h; o.t += w; o.wake = Math.max(0, o.wake - w);
        if (o.gone) { h.on = false; if (o.gone > 0 && w > 0 && (o.gone -= w) <= 0) { o.gone = 0; appear(o); if (goal) reach(o, 'drift'); wash(o.x, o.z, 6, 7); G.play('range-up', { volume: 0.10, rate: 1.8 + 0.2 * k.R(), pan: G.pan(V1.set(o.x, FULL, o.z)) }); } continue; }
        const px = o.x, pz = o.z; near(o, 0); o.x = pose.x; o.z = pose.z; if (w > 0) o.v = Math.hypot(o.x - px, o.z - pz) / w;
        if (o.st === 'glide' && o.t > 4) drift(o);
        if (o.st === 'pull' && o.from + o.v0 * o.t + 0.5 * o.acc * o.t ** 2 > o.L - 2) { o.gone = 2.2 + k.R() * 1.5; wash(o.x, o.z, 14, 12); G.play('range-down', { volume: 0.16, rate: 1.6, delay: G.later(V1.set(o.x, FULL, o.z)) * 0.4, pan: G.pan(V1) }); h.on = false; continue; }
        // it pops up out of the water, bobs, leans into its way
        o.up = Math.min(1, o.up + w * 1.5); const e = 1 - (1 - o.up) ** 2, y = lake.at(o.x, o.z), near_ = Math.hypot(o.x - px, o.z - pz) > 1e-3 ? Math.atan2(o.x - px, o.z - pz) : o.yaw; let d = near_ - o.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); o.yaw += d * Math.min(1, w * (o.st === 'drift' ? 1.2 : 4)); o.tilt += (clamp(-d * 0.7, -0.35, 0.35) - o.tilt) * Math.min(1, w * 4);
        h.on = true; h.p.set(o.x, y + 0.28 * Math.sin(time * 1.9 + o.i * 2) - o.s * 2.1 * (1 - e) + o.s * 0.5 * Math.sin(Math.PI * e) * (o.up < 1 ? 1 : 0), o.z); h.q.setFromAxisAngle(YUP, o.yaw).multiply(Q1.setFromAxisAngle(XAX, -0.02 * Math.min(o.v, 14) + 0.06 * Math.sin(time * 1.7 + o.i))).multiply(Q1.setFromAxisAngle(ZAX, o.tilt + 0.05 * Math.sin(time * 1.3 + o.i * 3)));
        h.flash = Math.max(0, h.flash - w);
        if (o.v > 8 && w > 0 && k.R() < w * 1.1 * o.v) { V1.set((k.R() < 0.5 ? -1 : 1) * o.s * 0.8, 0, -o.s * 0.7).applyAxisAngle(YUP, o.yaw); fx.blow(o.x + V1.x, y + 0.3, o.z + V1.z, V1.x * 0.5, 1.6 + k.R() * 2, V1.z * 0.5, 0.5 + 0.5 * k.R(), 2.2 + 1.6 * k.R(), 0.8 + 0.7 * k.R(), [0.82, 0.90, 0.92], { alpha: 0.26, fall: 5 }); }
      }
      gold.t += w; gh.on = gold.on; if (gold.on) { const x = gx(gold.t), z = gz(gold.t); gh.p.set(x, lake.at(x, z), z); gh.q.setFromAxisAngle(YUP, Math.atan2(25, 21 * Math.cos(gold.t * 0.8))).multiply(Q1.setFromAxisAngle(ZAX, 0.14 * Math.sin(gold.t * 7))); if (w > 0) { toys.star(x - 5, gh.p.y + 5, z, -4, 2, 0, [2.6, 1.7, 0.4], 0.9, 0.35, 4); if (k.R() < 0.4) wash(x - 5, z, 1, 6); } }
    },
    hit(t) {
      if (t.gold) { gold.on = false; V1.copy(gh.p).y += 5; toys.peony(V1, [3.2, 2.1, 0.5], { n: 170, speed: 38, life: 2.3, w: 0.55, g: 6 }); toys.burst('scrap', V1, 26, { a: GOLD, m: MAT.GOLD, speed: 15, size: 1.5, life: 6 }); lake.ring(gh.p.x, gh.p.z, 1.8); k.cheer(V1, GOLD, 1.3); return; }
      if (t.kind === 'lever') { sluices.hit(t.g, t.pos); pull(t.g); toys.ring(t.pos, 3, 34, [0.5, 1.0, 0.7], 0.9); return; }
      const o = t.o, p = t.pos, c = o.h.a, wild = o.st === 'pull'; o.gone = 1.6 + k.R() * 1.4; o.h.on = false;
      toys.burst('scrap', p, 16, { a: c, b: o.h.b, m: MAT.CLAY, speed: 13, size: 1.3, life: 3.4 }); toys.peony(p, c.map((x) => 0.35 + x * 2.2), { n: 40, speed: 18, life: 1.2, w: 0.36, g: 7, second: [2.4, 2.4, 2.2] }); wash(o.x, o.z, 12, 11); lake.ring(o.x, o.z, 0.7); fx.flash(p.x, p.y, p.z, 60, [5, 4, 2]);
      G.play('horn', { volume: 0.10, rate: 3.3 + 0.4 * k.R(), pan: G.pan(p), delay: Math.min(0.8, G.later(p) * 0.4) });
      if (wild && k.running) { k.bonus('stream', Math.round(45 * k.times / 5) * 5); toys.ring(p, 2, 30, [0.5, 0.9, 1.0], 0.8); }
    },
    /** all of them come up at once, dance once around themselves, and every sluice opens */
    finale() { for (const g of gates) sluices.hit(g, g.t.pos); sluices.settle(9); ducks.forEach((o, i) => k.after(0.10 * i, () => { if (o.gone) appear(o); if (o.st === 'pull') drift(o); V1.set(o.x, lake.level + 9, o.z); toys.peony(V1, o.h.a.map((x) => 0.35 + x * 2.3), { n: 36, speed: 17, life: 1.5, w: 0.38, g: 5 }); wash(o.x, o.z, 5, 9); })); },
    look() {}, dispose() { sluices.all(false, false); lake.set(FULL); lake.flow(0, -850, 0); place.built.swim(true); },
  };
});

// ================================================================ t16 The frog choir
const LIMB = { n: 8, steps: 3, mat: MAT.PAPER, tint: 1 };
/** 2 wide, 1.5 high, sits on y 0 and looks along +z. leap: stretched out in the air */
const frogShape = (leap) => {
  const s = new Toy(), skin = { mat: MAT.PAPER, n: 22 };
  s.put(ball([[0, -1], [0.62, -0.86], [0.96, -0.42], [1.0, 0.0], [0.86, 0.44], [0.52, 0.80], [0, 0.94]], { ...skin, tint: (u, v) => (v < 0.42 && Math.sin(u * TAU) > 0.2 ? 1 : 0) }), at(0, 0.66, 0, [1, 0, 0], leap ? 0.5 : -0.22, leap ? [0.72, 0.56, 1.02] : [0.84, 0.62, 0.90]));
  // the wide mouth, eyes like lamps on top of the head
  s.bar([[-0.62, 0.86, 0.50], [-0.36, 0.76, 0.80], [0, 0.72, 0.92], [0.36, 0.76, 0.80], [0.62, 0.86, 0.50]], 0.045, { n: 6, steps: 4, mat: MAT.IRON, tint: 1, shade: 0.12 });
  for (const e of [-1, 1]) {
    s.put(ball(ROUND, { ...skin, n: 14 }), at(e * 0.42, 1.18, 0.44, null, 0, 0.27)); s.put(ball(ROUND, { mat: MAT.LIGHT, tint: 1, n: 12, steps: 2 }), at(e * 0.44, 1.22, 0.60, null, 0, [0.19, 0.19, 0.14])); s.put(ball(ROUND, { mat: MAT.IRON, tint: 1, shade: 0.04, n: 10, steps: 2 }), at(e * 0.445, 1.22, 0.715, null, 0, [0.12, 0.055, 0.05]));
    if (leap) { s.bar([[e * 0.55, 0.42, -0.55], [e * 1.02, 0.30, -1.05], [e * 0.72, 0.05, -1.75], [e * 0.86, 0.0, -2.35]], (v) => 0.23 - 0.13 * v, LIMB).bar([[e * 0.62, 0.50, 0.52], [e * 0.95, 0.42, 1.02], [e * 0.86, 0.62, 1.48]], (v) => 0.16 - 0.06 * v, LIMB); }
    else { s.put(ball(ROUND, { ...skin, tint: 1, n: 14 }), at(e * 0.80, 0.42, -0.30, [0, 0, 1], e * 0.25, [0.30, 0.44, 0.58])).bar([[e * 0.86, 0.16, -0.10], [e * 1.12, 0.07, 0.20], [e * 1.22, 0.06, 0.62]], (v) => 0.15 - 0.05 * v, LIMB).bar([[e * 0.56, 0.52, 0.52], [e * 0.72, 0.22, 0.74], [e * 0.66, 0.06, 1.02]], (v) => 0.14 - 0.05 * v, LIMB); }
  }
  return s;
};
/** a leaf like a dish with a notch, radius 1 */
const padShape = () => new Toy().grid(34, 5, (u, v) => { const a = 0.16 + u * (TAU - 0.32), r = v * (1 + 0.025 * Math.sin(a * 9)); return [Math.sin(a) * r, 0.02 + 0.075 * v ** 7 + 0.008 * Math.sin(a * 9) * v, Math.cos(a) * r]; }, { closed: false, mat: MAT.CLAY, tint: (u, v) => (Math.abs(((u * 9) % 1) - 0.5) > 0.44 || v > 0.94 ? 1 : 0), shade: (u, v) => 0.75 + 0.25 * v });
const lotusShape = () => { const s = new Toy(); for (const [n, r, t, h] of [[8, 0.62, 0.95, 0.9], [7, 0.44, 0.55, 1.0], [5, 0.22, 0.25, 0.9]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + n; s.put(new Toy().grid(4, 5, (u, v) => { const w = 0.26 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.94)) ** 0.8, x = (u * 2 - 1) * w; return [x, v * h, -0.35 * x * x / 0.07 * 0.2 + 0.14 * v * v]; }, { closed: false, mat: MAT.SILK, tint: (u, v) => (v < 0.2 ? 1 : 0) }), new THREE.Matrix4().makeRotationY(a).multiply(at(0, 0, r * 0.4, [1, 0, 0], t))); } return s.put(ball(ROUND, { mat: MAT.LIGHT, n: 10, steps: 2 }), at(0, 0.22, 0, null, 0, [0.16, 0.14, 0.16])); };
/** a kettledrum that floats: bowl of bronze, a skin lit from below, a lantern on a bow over it */
const drumShape = () => { const s = new Toy().turn([[0, -0.55], [0.5, -0.46], [0.88, -0.10], [1.0, 0.34], [1.06, 0.40], [1.06, 0.52], [0.98, 0.56]], { n: 30, steps: 3, mat: MAT.BRONZE, tint: (u, v) => (v > 0.42 && v < 0.62 && Math.sin(u * TAU * 8) > 0 ? 1 : 0) }).turn([[0.99, 0.55], [0.6, 0.585], [0, 0.60]], { n: 30, steps: 1, mat: MAT.PAPER }).turn([[1.02, -0.02], [1.34, 0.06], [1.38, 0.16], [1.04, 0.20]], { n: 30, steps: 2, mat: MAT.WOOD }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; s.put(ball(ROUND, { mat: MAT.GOLD, n: 9, steps: 2 }), at(Math.cos(a) * 1.07, 0.46, Math.sin(a) * 1.07, null, 0, 0.085)); } s.bar([[-1.05, 0.3, -0.5], [-0.7, 1.5, -0.55], [0, 1.95, -0.5], [0.7, 1.5, -0.55], [1.05, 0.3, -0.5]], 0.05, { n: 6, steps: 5, mat: MAT.BRONZE }); return s.put(ball([[0, -0.4], [0.24, -0.26], [0.30, 0], [0.22, 0.24], [0, 0.34]], { mat: MAT.PAPER, tint: 1, n: 14 }), at(0, 1.52, -0.5)); };
const SKIN = [['#7ee04a', '#eaf7a0'], ['#4fd39a', '#e6ffd0'], ['#b8e23c', '#fff3a8'], ['#46c8d6', '#d8fbff'], ['#f0b83a', '#fff2b8'], ['#e87ab0', '#ffe3ee']].map((c) => c.map((h) => hex(h))), NOTES = [0, 2, 4, 7, 9, 12, 14, 16];
export const createT16 = (G) => createRange(G, (k) => {
  fine = G.core.tier.name === 'high' ? 1 : 0.62;
  const { toys, fx, vec, place, st, own } = k, { lake } = place, YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1), XAX = vec(1, 0, 0), Q1 = new THREE.Quaternion(), V1 = vec(), V2 = vec(), rocks = towers(place), WAVE = 21, FAR_ = 190, AIR = 2.3;
  toys.kind('frog', frogShape(false), 13); toys.kind('leap', frogShape(true), 13); toys.kind('pad', padShape(), 24, { shadow: false }); toys.kind('lotus', lotusShape(), 9, { shadow: false }); toys.kind('drum', drumShape(), 3);
  const DRUMS = [[-64, -236], [58, -286], [-34, -372]], pads = [], ok = (x, z, r) => rocks.every(([a, b, q]) => Math.hypot(x - a, z - b) > q + 4) && DRUMS.every(([a, b]) => Math.hypot(x - a, z - b) > 21) && pads.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + r + 2.5);
  // leaves in loose groups; the larger ones carry a frog
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; for (let i = 0; i < 900 && pads.length < 24; i++) { const big = pads.length < 12, u = rnd(), z = -182 - 270 * u, x = (rnd() - 0.5) * (118 + 250 * u) - 4, r = big ? 7.2 + 1.6 * rnd() : 3.4 + 2 * rnd(); if (ok(x, z, big ? r + 9 : r)) pads.push({ x, z, r, a: rnd() * TAU, big }); }
  for (const p of pads) { p.h = toys.add('pad', { a: hex(rnd() < 0.5 ? '#2f8a4a' : '#3b7f3a'), b: hex('#8fd06a'), s: vec(p.r, p.r * 0.9, p.r), flash: 0.10 }); if (!p.big && rnd() < 0.62) p.flower = toys.add('lotus', { a: hex(rnd() < 0.6 ? '#f7a8c8' : '#fdf3e4'), b: hex('#ffe08a'), s: 3.0, glow: 0.7 }); }
  const drums = DRUMS.map(([x, z], i) => { const h = toys.add('drum', { a: hex('#f3dca8'), b: hex(['#c8402e', '#2e7fa8', '#d89a2a'][i]), s: 4.6, glow: 0.7 }), o = { i, x, z, h, dip: 0, v: 0, rest: 0 }; o.t_ = k.target({ kind: 'drum', drum: o, r: 5.0, view: 30, worth: 30, sound: 'range-gong', rate: 0.72 + 0.12 * i, follow: (T, out) => out.set(o.x, lake.level + 3.4, o.z) }); return o; });
  const homes = pads.filter((p) => p.big), frogs = homes.map((p, i) => { const s = 3.7, c = SKIN[i % 6], o = { i, p, s, c, st: 'sit', t: 0, gone: 0, wait: 0, side: 1, H: 16, yaw: 0, puff: 0, ring: null, sit: toys.add('frog', { a: c[0], b: c[1], s, glow: 0.5 }), fly: toys.add('leap', { a: c[0], b: c[1], s, glow: 1, on: false }) }; o.t_ = k.target({ kind: 'frog', o, r: s * 0.92, view: s * 6, worth: 50, sound: 'range-disc', rate: 0.9 + 0.07 * (i % 6), follow: (T, out) => where(o, T, out) }); return o; });
  /** the middle of the frog, T seconds from now: up and down again, a little to the side */
  function where(o, T, out) { const t = o.st === 'leap' ? o.t + T : o.st === 'call' && o.t + T > 0.75 ? o.t + T - 0.75 : -1, u = clamp(t / AIR, 0, 1), up = t < 0 || u >= 1 ? 0 : 4 * u * (1 - u); return out.set(o.p.x + o.side * 7 * Math.sin(Math.PI * u) * (t < 0 ? 0 : 1), lake.level + 0.6 + o.s * 0.72 + o.H * up, o.p.z); }
  const leap = (o, ring = null) => { if (o.st !== 'sit' && o.st !== 'call' || o.gone > 0) return; Object.assign(o, { st: 'leap', t: 0, side: k.R() < 0.5 ? -1 : 1, H: 17 + 8 * k.R(), ring }); const p = V1.set(o.p.x, lake.level, o.p.z); G.play('range-up', { volume: 0.09, rate: 1.5 + 0.08 * (o.i % 8), pan: G.pan(p) }); for (let i = 0; i < 5; i++) fx.blow(p.x + (k.R() - 0.5) * 9, lake.level + 0.4, p.z + (k.R() - 0.5) * 9, (k.R() - 0.5) * 6, 3 + k.R() * 5, (k.R() - 0.5) * 6, 0.7, 2.2, 1.0, [0.35, 0.50, 0.62], { alpha: 0.5, fall: 9 }); };
  const call = (o) => { Object.assign(o, { st: 'call', t: 0, side: k.R() < 0.5 ? -1 : 1, H: 17 + 8 * k.R(), ring: null }); G.play('range-gong', { volume: 0.05, rate: 2.2 * 2 ** (NOTES[o.i % 8] / 12), pan: G.pan(V1.set(o.p.x, FULL, o.p.z)) }); };
  /** a ring runs out over the lake. The lake draws it at the same speed (valley-lake.js) */
  const rings = [], spread = (x, z, size = 2.2) => { lake.ring(x, z, size); rings.push({ x, z, r: 0, n: 0, met: new Set() }); };
  let next = 1;
  // the golden frog: four long leaps right across the picture, from water to water
  const HOPS = [[-128, -300], [-66, -262], [4, -250], [70, -262], [132, -304]], gh = toys.add('leap', { a: GOLD, b: GOLD, mat: MAT.GOLD, s: 4.6, glow: 0.9, on: false }), goldAt = (t, out) => { const T1 = 1.9, n = Math.min(3, Math.max(0, Math.floor(t / T1))), u = clamp(t / T1 - n, 0, 1), a = HOPS[n], b = HOPS[n + 1]; return out.set(a[0] + (b[0] - a[0]) * u, FULL + 3 + 92 * u * (1 - u), a[1] + (b[1] - a[1]) * u); };
  const gold = { t: 0, on: false, was: -1, stay: 7.6, target: k.target({ r: 4.4, view: 30, rank: 0, sound: 'bell', rate: 1.4, follow: (T, out) => goldAt(gold.t + T, out) }), show() { this.on = true; this.t = 0; this.was = -1; }, hide() { this.on = false; } };
  mirrored(own);
  return {
    targets: [...frogs.map((o) => o.t_), ...drums.map((o) => o.t_), gold.target], gold, hint: 'frogs', close: 52, slow: 0.7, low: 404,
    stage: { at: vec(0, 408, -310), r: 190 }, frame: [[0, -7.4], [0, -6]], wind: (w) => 0.6 + Math.sin(w * 0.16) * 0.5, spot: () => V2.set(0, 412, -250),
    poster: [{ from: [-20, 422, -118], look: [2, 414, -290], fov: 60, sway: 9 }, { from: [-34, 419, -128], look: [8, 415, -280], fov: 48, sway: 12 }],
    begin() { place.setLight('lamps'); lake.set(FULL); rings.length = 0; next = 0.5; for (const o of frogs) { Object.assign(o, { st: 'sit', t: k.R() * 3, gone: 0, wait: 0, puff: 0, ring: null }); } for (const d of drums) Object.assign(d, { dip: 0, v: 0, rest: 0 }); },
    aim() {
      for (const o of frogs) { const t = o.t_, air = o.st === 'leap'; t.on = !(o.gone > 0) && (!air || o.t < AIR - 0.12); if (!t.on) continue; where(o, 0, t.pos); t.hidden = covered(k.EP, t.pos); where(o, 0.05, t.vel).sub(t.pos).multiplyScalar(20); t.worth = air ? 150 : 50; t.rank = air ? 1.06 + 0.15 * o.t : o.st === 'call' ? 1.0 : 1.04; }
      const flying = frogs.filter((o) => o.st === 'leap').length; for (const d of drums) { d.t_.on = d.rest <= 0; d.t_.follow(0, d.t_.pos); d.t_.rank = flying ? 1.6 : 1.12 + 0.05 * d.i; }
      const g = gold.target; g.on = gold.on; if (gold.on) { goldAt(gold.t, g.pos); goldAt(gold.t + 0.05, g.vel).sub(g.pos).multiplyScalar(20); }
    },
    step(w) {
      const time = st.w;
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.r += WAVE * w; for (const o of frogs) if (!r.met.has(o) && Math.hypot(o.p.x - r.x, o.p.z - r.z) < r.r) { r.met.add(o); leap(o, r); } if (r.r > FAR_) rings.splice(i, 1); }
      // now and then somebody sings by himself, puffs up, and goes
      if (w > 0 && st.phase !== 'over' && (next -= w) < 0) { next = 1.35 - 0.5 * k.gone + 0.5 * k.R(); const l = frogs.filter((o) => o.st === 'sit' && !(o.gone > 0) && o.t > 1.2); if (l.length) call(l[Math.floor(k.R() * l.length)]); }
      for (const p of pads) { const y = lake.at(p.x, p.z), dx = (lake.at(p.x + p.r, p.z) - y) / p.r, dz = (lake.at(p.x, p.z + p.r) - y) / p.r; p.h.p.set(p.x, y + 0.15, p.z); p.h.q.setFromAxisAngle(V1.set(dz, 0, -dx).lengthSq() > 1e-8 ? V1.normalize() : XAX, Math.min(0.3, Math.hypot(dx, dz) * 1.6)).multiply(Q1.setFromAxisAngle(YUP, p.a + 0.05 * Math.sin(time * 0.3 + p.a))); if (p.flower) { p.flower.p.set(p.x + p.r * 0.35, y + 0.5, p.z - p.r * 0.2); p.flower.q.copy(p.h.q); } }
      for (const o of frogs) {
        o.t += w; if (o.gone > 0) { o.sit.on = o.fly.on = false; if (w > 0 && (o.gone -= w) <= 0) { o.gone = 0; o.st = 'sit'; o.t = 0; o.puff = 1; o.c = SKIN[Math.floor(k.R() * 6)]; for (const h of [o.sit, o.fly]) { h.a = o.c[0]; h.b = o.c[1]; } } else continue; }
        const y = lake.at(o.p.x, o.p.z), air = o.st === 'leap'; if (o.st === 'call' && o.t > 0.75) leap(o);
        if (air && o.t >= AIR) { o.st = 'sit'; o.t = 0; o.puff = 0.6; G.play('fjord-splash', { volume: 0.05, rate: 1.7, pan: G.pan(o.sit.p) }); }
        o.puff = Math.max(0, o.puff - w * 1.8); const face = Math.atan2(k.EP.x - o.p.x, k.EP.z - o.p.z) + 0.5 * Math.sin(o.i * 2.7), blow = o.st === 'call' ? sstep(0, 0.55, o.t) : 0, breath = 0.03 * Math.sin(time * 2.6 + o.i * 2);
        o.sit.on = o.st !== 'leap'; o.fly.on = o.st === 'leap';
        if (o.sit.on) { const land = o.puff > 0 ? 0.24 * Math.sin(o.puff * 9) * o.puff : 0; (o.sit.s.isVector3 ? o.sit.s : o.sit.s = vec()).set(o.s * (1 + 0.16 * blow - land), o.s * (1 + 0.10 * blow + breath + land - 0.22 * sstep(0.60, 0.75, o.st === 'call' ? o.t : 0)), o.s * (1 + 0.16 * blow - land)); o.sit.p.set(o.p.x, y + 0.55, o.p.z); o.sit.q.setFromAxisAngle(YUP, face); o.sit.glow = 0.42 + 1.0 * blow + 0.10 * Math.sin(time * 2 + o.i); o.sit.flash = 0.05; }
        else { const u = o.t / AIR; where(o, 0, V1); o.fly.p.copy(V1).y -= o.s * 0.62; o.fly.q.setFromAxisAngle(YUP, face + o.side * 1.0).multiply(Q1.setFromAxisAngle(XAX, -0.95 + 1.9 * u)); o.fly.glow = 1.25; if (w > 0 && k.R() < 0.7) toys.star(V1.x, V1.y - 2, V1.z, 0, -2, 0, o.c[0].map((x) => 0.2 + x * 1.7), 0.7, 0.28, 3); }
      }
      for (const d of drums) { d.rest = Math.max(0, d.rest - w); d.v += (-d.dip * 60 - d.v * 5) * w; d.dip += d.v * w; const y = lake.at(d.x, d.z); d.h.p.set(d.x, y + 1.0 + d.dip, d.z); d.h.q.setFromAxisAngle(YUP, Math.atan2(k.EP.x - d.x, k.EP.z - d.z)).multiply(Q1.setFromAxisAngle(XAX, 0.10 + 0.04 * Math.sin(time * 1.1 + d.i * 2))); d.h.glow = 0.55 + 0.25 * Math.sin(time * 2.4 + d.i) + (d.rest > 0 ? -0.25 : 0.25); d.h.flash = Math.max(0.04, d.h.flash - w); }
      gold.t += w; gh.on = gold.on; if (gold.on) { goldAt(gold.t, gh.p); goldAt(gold.t + 0.05, V1).sub(gh.p); const u = (gold.t / 1.9) % 1, n = Math.floor(gold.t / 1.9); gh.q.setFromAxisAngle(YUP, Math.atan2(V1.x, V1.z)).multiply(Q1.setFromAxisAngle(XAX, -0.9 + 1.8 * u)); if (n !== gold.was) { gold.was = n; const [x, z] = HOPS[Math.min(4, n)]; for (let i = 0; i < 8; i++) fx.blow(x + (k.R() - 0.5) * 5, FULL + 0.5, z + (k.R() - 0.5) * 5, (k.R() - 0.5) * 9, 5 + k.R() * 8, (k.R() - 0.5) * 9, 0.9, 2.8, 1.2, [0.6, 0.6, 0.5], { alpha: 0.6, fall: 9 }); G.play('range-up', { volume: 0.16, rate: 1.2 + 0.12 * n, pan: G.pan(gh.p) }); } if (w > 0) toys.star(gh.p.x, gh.p.y, gh.p.z, 0, -3, 0, [2.6, 1.7, 0.4], 0.9, 0.35, 4); }
    },
    hit(t) {
      if (t.gold) { gold.on = false; toys.peony(gh.p, [3.2, 2.1, 0.5], { n: 170, speed: 40, life: 2.3, w: 0.55, g: 6 }); toys.burst('scrap', gh.p, 26, { a: GOLD, m: MAT.GOLD, speed: 16, size: 1.4, life: 6 }); k.cheer(gh.p, GOLD, 1.3); return; }
      if (t.kind === 'drum') { const d = t.drum; d.v = -26; d.rest = 5.5; d.h.flash = 0.8; spread(d.x, d.z); toys.ring(t.pos, 3, 40, [1.0, 0.7, 0.3], 1.0); G.play('range-gong', { volume: 0.45, rate: 0.42 + 0.05 * d.i, pan: G.pan(t.pos) }); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; toys.star(d.x + Math.cos(a) * 5, lake.level + 1, d.z + Math.sin(a) * 5, Math.cos(a) * 17, 7, Math.sin(a) * 17, [2.2, 1.5, 0.6], 1.0, 0.34, 9); } return; }
      const o = t.o, p = t.pos, air = o.st === 'leap', c = o.c[0], r = o.ring; o.gone = 1.8 + k.R() * 1.4; o.sit.on = o.fly.on = false;
      toys.peony(p, c.map((x) => 0.3 + x * 2.3), { n: air ? 70 : 34, speed: air ? 25 : 16, life: air ? 1.7 : 1.1, w: 0.40, g: 6, second: o.c[1].map((x) => x * 2.2) }); toys.burst('scrap', p, 12, { a: c, b: o.c[1], m: MAT.PAPER, glow: 0.8, speed: 12, size: 1.2, life: 3.2 }); fx.flash(p.x, p.y, p.z, 90, c.map((x) => 1 + x * 5));
      G.play('range-gong', { volume: 0.16, rate: 2.2 * 2 ** (NOTES[o.i % 8] / 12), pan: G.pan(p) });
      if (r && k.running) { r.n++; if (r.n > 1) k.bonus('leap', Math.round(40 * Math.min(4, r.n - 1) * k.times / 5) * 5); }
    },
    /** the last ring: from where it ended over the whole lake, and the choir leaps one after the other */
    finale(p) { for (const o of frogs) if (o.gone > 0) { o.gone = 0; o.st = 'sit'; } spread(p?.x ?? 0, clamp(p?.z ?? -260, -420, -190), 2.4); [0, 1, 2].forEach((i) => k.after(0.5 + i * 0.5, () => { const d = drums[i]; d.v = -22; d.h.flash = 0.8; V1.set(d.x, lake.level + 34 + 8 * i, d.z); toys.peony(V1, SKIN[(i * 2) % 6][0].map((x) => 0.3 + x * 2.5), { n: 90, speed: 25, life: 1.9, w: 0.42, g: 6 }); G.play('range-lantern', { volume: 0.3, rate: 0.9 + 0.12 * i, pan: G.pan(V1) }); })); },
    idle(dt) { if (k.R() < dt * 0.6) { const o = frogs[Math.floor(k.R() * frogs.length)]; if (o.st === 'sit') call(o); } },
    lamps(glow) { for (const o of frogs) if (!(o.gone > 0)) { const h = o.st === 'leap' ? o.fly : o.sit, g = 0.22 * h.glow; glow(V1.copy(h.p).setY(h.p.y + o.s * 0.8), 9, o.c[0][0] * g, o.c[0][1] * g, o.c[0][2] * g, 3); } for (const d of drums) glow(V1.set(d.x, d.h.p.y + 7, d.z), 7, 0.9 * d.h.glow, 0.5 * d.h.glow, 0.18 * d.h.glow, 3); },
    look() {}, dispose() { place.built.swim(true); },
  };
});
