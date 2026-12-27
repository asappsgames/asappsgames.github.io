// The range in the salt chasm. t09 Further and further: a steel disc on the plain; every hit puts the next one further away, a miss brings it nearer. t10 The bottle chain: a balloon over the hole without a bottom pulls an endless chain of glowing bottles out of the dark; the longer the row of hits, the faster it runs.
import * as THREE from 'three';
import { GOLD, TAU, clamp, createRange, damp, hex, sstep } from './range.js';
import { MAT, Shape, at } from './range-toys.js';

const SALT_ = [1.45, 1.42, 1.40];

// ================================================================ t09
/** a disc of steel on an axle between two feet: painted rings, one metre in radius, its middle at 0, the ground at -1.75. The feet are a toy of their own */
const plateShape = () => {
  const s = new Shape(), d = new Shape();
  d.turn([[0, 0.07], [0.17, 0.07], [0.18, 0.06], [0.94, 0.06], [1.0, 0.03], [1.0, -0.03], [0.94, -0.06]], { n: 48, steps: 3, mat: MAT.CLAY, flip: true, tint: (u, v) => { const r = v < 0.17 ? 0 : v < 0.5 ? 0.18 + (v - 0.333) / 0.167 * 0.76 : 1; return r < 0.2 || r > 0.44 && r < 0.70 ? 1 : 0; } });
  d.turn([[0.94, -0.06], [0.5, -0.06], [0, -0.06]], { n: 32, steps: 2, mat: MAT.STEEL, flip: true });
  s.put(d, at(0, 0, 0, [1, 0, 0], Math.PI / 2));
  return s.bar([[-1.16, 0, 0], [1.16, 0, 0]], 0.05, { n: 8, steps: 1, mat: MAT.STEEL });
};
const feetShape = () => {
  const s = new Shape();
  for (const x of [-1.14, 1.14]) { s.bar([[x, 0.12, 0], [x, -1.75, -0.55]], 0.055, { n: 6, steps: 1, mat: MAT.IRON }).bar([[x, 0.12, 0], [x, -1.75, 0.55]], 0.055, { n: 6, steps: 1, mat: MAT.IRON }); s.turn([[0.10, -0.10], [0.13, 0], [0.10, 0.10]], { n: 10, steps: 2, mat: MAT.BRONZE }); }
  s.bar([[-1.14, -1.3, 0], [1.14, -1.3, 0]], 0.04, { n: 5, steps: 1, mat: MAT.IRON }).bar([[1.14, 0, 0], [1.14, 2.3, 0]], 0.03, { n: 5, steps: 1, mat: MAT.WOOD });
  return s.grid(3, 8, (u, v) => [1.14 + v * 1.15, 2.26 - u * 0.62 * (1 - v * 0.35) - v * 0.12, 0], { closed: false, mat: MAT.SILK, tint: (u) => u > 0.3 && u < 0.7 ? 1 : 0, sway: (u, v) => v * 0.34 });
};
// how far, and how far to the side (degrees): the middle ones stand beside the hole
const STEPS = [[440, -4], [495, 5], [555, -5], [640, 19], [740, -21], [850, 15], [960, -17], [1070, 5], [1210, -5], [1370, 6], [1550, -2], [1740, 3]];
export const createT09 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place } = k, V1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), XAX = vec(1, 0, 0), SALT = place.SALT;
  toys.kind('plate', plateShape(), 8); toys.kind('feet', feetShape(), 8);
  const red = hex('#e0341f'), white = hex('#f6efe2'), make = (gold) => ({ gold, h: toys.add('plate', { on: false, a: gold ? GOLD : white, b: gold ? [1, 0.82, 0.4] : red, mat: gold ? MAT.GOLD : -1 }), f: toys.add('feet', { on: false, a: hex('#5a5f68'), b: red }), on: false, up: 0, t: 0, x: 0, z: 0, r: 4, spin: 0, turn: 0, yaw: 0, fall: -1, n: 0 });
  const plates = Array.from({ length: 5 }, () => make(false)), g = make(true), all = [...plates, g];
  let step = 0, now = null, best = 0;
  for (const o of all) o.t_ = k.target({ kind: 'plate', o, rank: o.gold ? 0 : 1, r: 4, view: 20, worth: 90, sound: 'range-gong', rate: 2.2, follow: (T, out) => mid(o, T, out) });
  const mid = (o, T, out) => out.set(o.x + (o.gold ? o.vx * T : 0), SALT + o.r * 1.75 * (o.up * 2 - 1) + (1 - o.up) * o.r * 0.2, o.z);
  function raise(o, i, side = 0) {
    const [d, y] = STEPS[i], a = (y + side + (k.R() - 0.5) * 3) * Math.PI / 180, r = 4.4 + d * 0.0020;
    Object.assign(o, { on: true, up: 0, t: 0, x: Math.sin(a) * d, z: -Math.cos(a) * d, r, spin: 0, turn: 0, fall: -1, n: i, puff: 0 }); o.yaw = Math.atan2(-o.x, -o.z); o.h.s = o.f.s = r; o.t_.r = r * 0.98; o.t_.view = r * 5.6;
    G.play('range-throw', { volume: 0.25, rate: 1.4, delay: 0.1 });
  }
  const salt = (x, y, z, n, k1, life = 2.4) => { for (let i = 0; i < n; i++) { const a = k.R() * TAU; fx.blow(x + Math.cos(a) * k1, y + k.R() * 2, z + Math.sin(a) * k1, Math.cos(a) * 5 * k1 * 0.4, 3 + k.R() * 6, Math.sin(a) * 5 * k1 * 0.4, 1.6 + k1 * 0.3, 3 + k1 * 0.6, life * (1 + 0.4 * k.R()), SALT_, { heat: -0.7, alpha: 0.75, drag: 1.3, fall: 2 }); } };
  return {
    targets: all.map((o) => o.t_), hint: 'far', close: 46, slow: 0.45,
    gold: { target: g.t_, stay: 9, show() { raise(g, 2, 0); g.x = -200; g.z = -500; g.r = 4.4; g.h.s = g.f.s = 4.4; g.vx = 46; g.t_.r = 4.3; }, hide(n) { if (n) g.on = false; else g.fall = 0; } },
    get stage() { return { at: now ? V1.set(now.x, SALT + 4, now.z) : V1.set(0, SALT, -300), r: 60 }; }, spot: () => vec(-30, SALT + 6, -440), frame: [[-4, -22], [-2, -19]],
    wind: (w) => 3.2 + Math.sin(w * 0.13) * 2.2 + Math.sin(w * 0.41) * 0.6,
    poster: [{ from: [-14, 258, -350], look: [-26, 240, -450], fov: 56, sway: 8 }, { from: [-62, 250, -366], look: [-16, 241, -450], fov: 46, sway: 12 }],
    begin() { for (const o of all) o.on = false; step = 0; best = 0; now = plates[0]; raise(now, 0); now.up = 1; },
    /** a miss: the next one stands one step nearer */
    miss() { if (!now || now.fall >= 0) return; now.fall = 0; step = Math.max(0, step - 1); now = plates.find((o) => !o.on) || now; raise(now, step); },
    aim() { for (const o of all) { const t = o.t_; t.on = o.on && o.up > 0.9 && o.fall < 0 && (o === now || o.gold); if (!t.on) continue; mid(o, 0, t.pos); t.vel.set(o.gold ? o.vx : 0, 0, 0); } },
    step(w) {
      for (const o of all) {
        o.h.on = o.f.on = o.on; if (!o.on) continue;
        o.t += w;
        if (o.fall >= 0) { o.fall += w; o.up = 1 - sstep(o.gold ? 0.1 : 1.0, o.gold ? 0.8 : 1.8, o.fall); if (o.fall > (o.gold ? 0.8 : 1.8)) { o.on = false; continue; } } else o.up = Math.min(1, sstep(0.05, 0.55, o.t) * 1.06);
        if (o.fall < 0 && !o.puff && o.t > 0.08 && w > 0) { o.puff = 1; const d = Math.hypot(o.x, o.z), b = 1 + o.r * 1.5 / d; salt(o.x * b, SALT + 1, o.z * b, 8, o.r * 0.8, 1.1); }
        if (o.gold) { o.x += o.vx * w; if ((o.dust = (o.dust || 0) - w) < 0 && w > 0) { o.dust = 0.05; fx.blow(o.x - 4, SALT + 1, o.z, -3, 2, 0, 1.6, 4, 2, SALT_, { heat: -0.7, alpha: 0.6, drag: 1.2 }); toys.star(o.x, SALT + o.r * 1.5, o.z, -9, 4 * k.R(), 3, [2.6, 1.8, 0.5], 1, 0.3, 6); } }
        // struck, it whirls about its axle until the air has stopped it
        o.spin *= Math.exp(-0.75 * w); o.turn += o.spin * w; if (o.spin < 1.2 && o.spin > 0 && o.fall < 0) o.turn = damp(o.turn, Math.round(o.turn / Math.PI) * Math.PI, 3, w);
        mid(o, 0, o.h.p); o.f.p.copy(o.h.p); o.f.q.setFromAxisAngle(YUP, o.gold ? 0 : o.yaw); o.h.q.copy(o.f.q).multiply(Q1.setFromAxisAngle(XAX, o.turn + 0.03 * Math.sin(o.t * 2))); o.h.flash *= Math.exp(-3 * w);
      }
    },
    hit(t) {
      const o = t.o, p = V1.copy(o.h.p), c = o.gold ? GOLD : [1, 0.62, 0.3]; o.spin = 46; o.h.flash = 1.4; o.fall = 0;
      for (let i = 0; i < 40; i++) fx.spark(p.x, p.y, p.z + 0.5, (k.R() - 0.5) * 30, k.R() * 20, 4 + k.R() * 18, 0.5 + k.R() * 0.8, 0.07);
      toys.ring(p, o.r, o.r * 8, c.map((x) => x * 0.7), 1.2, { thick: 0.04 }); fx.flash(p.x, p.y, p.z + 4, 50, c.map((x) => x * 6)); salt(p.x, SALT + 1, p.z, 10, o.r);
      if (o.gold) { toys.peony(p, [3.2, 2.1, 0.5], { n: 150, speed: 34, life: 2.2, w: 0.5 }); return; }
      step = Math.min(STEPS.length - 1, step + 1); if (step > best) { best = step; if (step === 5 || step === 8 || step === 11) { k.bonus('far', step * 20); toys.peony(p, [2.6, 1.7, 0.45], { n: 70, speed: 26, life: 1.6, w: 0.4 }); } }
      now = plates.find((q) => !q.on) || plates.find((q) => q !== o); raise(now, step);
    },
    /** a whole row stands up on both sides, whirling, one after the other */
    finale(p) { const ax = vec(p.x, 0, p.z).normalize(), a = now; a.fall = a.fall < 0 ? 0 : a.fall; plates.forEach((o, i) => k.after(0.05 + i * 0.28, () => { const s = [0, -1, 1, -2, 2][i] * 17; Object.assign(o, { on: true, up: 0, t: 0, x: p.x - ax.z * s, z: p.z + ax.x * s + Math.abs(s) * 0.2, r: 4.4, fall: -1, spin: 0, turn: 0, puff: 0 }); o.yaw = Math.atan2(-o.x, -o.z); o.h.s = o.f.s = o.r; k.after(0.62, () => { o.spin = 40; o.h.flash = 1.4; toys.ring(o.h.p, 4, 30, [0.8, 0.5, 0.24], 1.1); toys.peony(o.h.p, [2.6, 1.7, 0.45], { n: 40, speed: 20, life: 1.4, w: 0.35 }); G.play('range-gong', { volume: 0.4, rate: 1.7 + i * 0.22, pan: G.pan(o.h.p) }); }); })); },
    idle(dt) { if ((this.next = (this.next ?? 1.5) - dt) < 0) { this.next = 2.6; for (const [i, o] of plates.entries()) if (!o.on && i < 3) { raise(o, 0); o.x = -40 + i * 17; o.z = -440 - i * 7; o.yaw = Math.atan2(-o.x, -o.z); } const o = plates[Math.floor(k.R() * 3)]; if (o.on) { o.spin = 40; o.h.flash = 1.3; toys.ring(o.h.p, 4, 26, [0.8, 0.5, 0.24], 1.1); } } },
  };
});

// ================================================================ t10
/** bottles hanging by the neck, light inside; one metre is a third of their height. kind: round, slim, jug */
const bottleShape = (kind) => {
  const L = [[[0, -2.4], [0.70, -2.32], [1.10, -1.90], [1.16, -1.45], [0.90, -0.95], [0.36, -0.60], [0.25, -0.30], [0.25, 0.28]], [[0, -2.5], [0.56, -2.46], [0.66, -2.2], [0.66, -1.2], [0.60, -0.90], [0.28, -0.50], [0.21, -0.10], [0.21, 0.36]], [[0, -2.3], [0.80, -2.24], [0.96, -1.9], [0.88, -1.5], [0.98, -1.1], [0.78, -0.72], [0.34, -0.48], [0.28, -0.10], [0.28, 0.24]]][kind], top = L.at(-1);
  const s = new Shape().turn(L, { n: 26, steps: 4, mat: MAT.GLASS, tint: (u, v) => v > 0.36 && v < 0.52 && Math.abs(u - 0.25) < 0.13 ? 1 : 0 });
  s.turn([[top[0] + 0.02, top[1] - 0.12], [top[0] + 0.09, top[1] - 0.05], [top[0] + 0.02, top[1] + 0.02]], { n: 14, steps: 2, mat: MAT.GLASS }).turn([[top[0] - 0.02, top[1] - 0.05], [top[0] - 0.01, top[1] + 0.26], [0, top[1] + 0.28]], { n: 12, steps: 1, mat: MAT.WOOD });
  return s.bar([[0, top[1] + 0.2, 0], [0, 1.05, 0]], 0.05, { n: 5, steps: 1, mat: MAT.WOOD });
};
/** the balloon that carries it all: sixteen panels, a skirt, a ring of rope; one metre in radius, its mouth at -1.35 */
const skyShape = () => new Shape()
  .turn([[0.20, -1.34], [0.34, -1.12], [0.66, -0.70], [0.94, -0.18], [1.0, 0.26], [0.84, 0.70], [0.48, 0.98], [0.14, 1.07], [0, 1.08]], { n: 96, steps: 4, mat: MAT.SILK, lobes: 16, deep: 0.05, sharp: 0.7, tint: (u, v) => Math.floor(u * 16) & 1 ? v > 0.46 && v < 0.54 ? 0 : 1 : v > 0.46 && v < 0.54 ? 1 : 0 })
  .turn([[0.21, -1.50], [0.235, -1.42], [0.20, -1.34]], { n: 32, steps: 2, mat: MAT.SILK, tint: 1 }).turn([[0.16, -1.53], [0.19, -1.50], [0.16, -1.47]], { n: 20, steps: 2, mat: MAT.BRONZE });
/** the wheel over which the chain runs; one metre in radius, axle along z */
const wheelShape = () => {
  const s = new Shape(), w = new Shape().turn([[0.90, -0.10], [1.06, -0.13], [1.0, 0], [1.06, 0.13], [0.90, 0.10], [0.88, 0], [0.90, -0.10]], { n: 40, steps: 1, mat: MAT.BRONZE }).turn([[0, -0.2], [0.16, -0.19], [0.20, 0], [0.16, 0.19], [0, 0.2]], { n: 16, steps: 2, mat: MAT.BRONZE });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; w.bar([[Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], [Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92]], 0.045, { n: 6, steps: 1, mat: MAT.WOOD }); }
  return s.put(w, at(0, 0, 0, [1, 0, 0], Math.PI / 2));
};
const BOTTLE = ['#25d8a8', '#3fa0ff', '#ff8a2a', '#c45cff', '#e8f06a', '#ff5470'].map((h) => hex(h)), RW = 13, DEEP = 214, EACH = 23.2;
export const createT10 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place } = k, H = place.HOLE, V1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1), W0 = vec(H.x, 384, H.z + 30), LEN = 2 * DEEP + Math.PI * RW, N = Math.round(LEN / EACH), PITCH = LEN / N;
  for (let i = 0; i < 3; i++) toys.kind('bottle' + i, bottleShape(i), 9);
  toys.kind('sky', skyShape(), 1); toys.kind('wheel', wheelShape(), 1);
  const sky = toys.add('sky', { a: hex('#ffb52e'), b: hex('#b3243c'), s: 40, glow: 0.4 }), wheel = toys.add('wheel', { a: hex('#e8a850'), b: hex('#7a5638'), s: RW }), hub = vec(), eyes = [vec(), vec(), vec(), vec()];
  eyes.forEach((e) => toys.line(e, hub, { r: 0.16 }));
  const left = [vec(), vec()], right = [vec(), vec()]; toys.line(left[0], left[1], { r: 0.20 }); toys.line(right[0], right[1], { r: 0.20 });
  const arc = Array.from({ length: 7 }, () => vec()); for (let i = 1; i < 7; i++) toys.line(arc[i - 1], arc[i], { r: 0.20 });
  let run = 0, v = 8, lift = 0, liftV = 0, free = false, puff = 0;
  const hubAt = (w, out) => out.set(W0.x + Math.sin(w * 0.23) * 9, W0.y + Math.sin(w * 0.37 + 1) * 4 + lift, W0.z + Math.cos(w * 0.19) * 6);
  /** the chain: s metres from the deep on the left, up, over the wheel, down on the right */
  const chain = (s, w, out) => { hubAt(w, out); s = ((s % LEN) + LEN) % LEN; if (s < DEEP) return out.set(out.x - RW, out.y - DEEP + s, out.z); if (s > DEEP + Math.PI * RW) return out.set(out.x + RW, out.y - (s - DEEP - Math.PI * RW), out.z); const a = (s - DEEP) / RW; return out.set(out.x - Math.cos(a) * RW, out.y + Math.sin(a) * RW, out.z); };
  const bottles = Array.from({ length: N }, (_, i) => { const o = { i, h: toys.add('bottle' + i % 3, { a: BOTTLE[i % 6], b: hex('#efe2c4'), glow: 0.8 }), c: i % 6, on: true, gold: false, sw: 0, swv: 0, seen: 0, top: vec() }; o.t_ = k.target({ kind: 'bottle', o, r: 3.5, view: 24, worth: 85, sound: 'range-glass', rate: 1, follow: (T, out) => { chain(o.i * PITCH + run + v * T, k.st.w + T, out); out.y -= 4.6; return out; } }); return o; });
  let golden = null;
  function smash(o, big = 1) {
    const p = V1.copy(o.h.p).setY(o.h.p.y - 4.4), c = o.gold ? GOLD : BOTTLE[o.c]; o.on = o.h.on = false;
    toys.burst('shard', p, 30 * big, { a: c, b: c.map((x) => 0.4 + x * 0.6), m: MAT.GLASS, speed: 16 * big, size: 1.35, r: 2, glow: 1.1, life: 5, up: 0.4 });
    toys.peony(p, c.map((x) => 0.3 + x * 2.9), { n: 50 * big, speed: 20 * big, life: 1.6, w: 0.34, g: 8, second: [2.4, 2.4, 2.6] }); toys.ring(p, 2, 30 * big, c.map((x) => x * 0.8), 1.0); fx.flash(p.x, p.y, p.z, 100, c.map((x) => x * 7));
    for (const q of bottles) if (q !== o && q.on && q.h.p.distanceTo(o.h.p) < 60) q.swv += (q.h.p.x > o.h.p.x ? 1 : -1) * 0.8;      // the neighbours swing
  }
  return {
    targets: bottles.map((o) => o.t_), hint: 'pace', close: 125, slow: 0.6, low: 372,
    gold: { target: k.target({ r: 3.6 }), stay: 11, show() { golden = bottles.filter((o) => { const s = ((o.i * PITCH + run) % LEN + LEN) % LEN; return s < DEEP * 0.42; }).sort((a, b) => b.h.p.y - a.h.p.y)[0]; if (golden) { golden.on = golden.gold = golden.t_.gold = true; golden.t_.kind = 'gold'; } }, hide() { if (golden) { golden.gold = golden.t_.gold = false; golden.t_.kind = 'bottle'; golden.h.mat = -1; } golden = null; } },
    stage: { at: vec(H.x, 330, H.z + 30), r: 130 }, spot: () => vec(H.x, 346, H.z + 30), frame: [[-2, -5.6], [0, -4.2]], wind: (w) => 1.2 + Math.sin(w * 0.16) * 1.0,
    poster: [{ from: [-50, 356, -440], look: [-28, 372, H.z + 30], fov: 60, sway: 12 }, { from: [-90, 346, -480], look: [-20, 372, H.z + 30], fov: 50, sway: 18 }],
    begin() { this.gold.hide(); run = k.R() * 40; v = 8; lift = liftV = 0; free = false; for (const o of bottles) Object.assign(o, { on: true, sw: 0, swv: 0 }); place.glow = 0.25; },
    aim() { const rim = place.SALT - 4; for (const o of bottles) { const t = o.t_; t.on = o.on && o.h.p.y - 7 > rim - 26; if (!t.on) continue; t.pos.copy(o.h.p).y -= 4.6; t.follow(0.05, t.vel).sub(t.pos).multiplyScalar(20); t.rank = o.gold ? 0 : 1; } },
    step(w) {
      // the pace: a little more with every hit in a row, and back to a walk after a miss
      const want = free ? 3 : k.st.phase === 'run' ? Math.min(26, 8 + 1.35 * k.st.streak) : 7; v = damp(v, want, want > v ? 1.6 : 2.6, w); run += v * w;
      if (free) { liftV = Math.min(30, liftV + 7 * w); lift += liftV * w; }
      hubAt(k.st.w, hub); wheel.p.copy(hub); wheel.q.setFromAxisAngle(ZAX, -run / RW);
      sky.p.copy(hub).y += 40 * 1.5 + 19; sky.q.setFromAxisAngle(ZAX, 0.03 * Math.sin(k.st.w * 0.5)).multiply(Q1.setFromAxisAngle(YUP, k.st.w * 0.04));
      eyes.forEach((e, i) => e.set(Math.cos(i * 1.571) * 6.6, -40 * 1.5, Math.sin(i * 1.571) * 6.6).applyQuaternion(sky.q).add(sky.p));
      // the flame above the wheel breathes with the pace
      if ((puff -= w) < 0 && w > 0) puff = free ? 0.5 : Math.max(0.5, 2.6 - v * 0.08); const fl = puff > (free ? 0.1 : 0.7) ? 0.25 : 1; sky.glow = damp(sky.glow, 0.25 + 0.55 * fl + v * 0.012, 5, w); this.fl = damp(this.fl || 0, fl, 9, w);
      left[0].set(hub.x - RW, hub.y, hub.z); left[1].set(hub.x - RW, hub.y - DEEP, hub.z); right[0].set(hub.x + RW, hub.y, hub.z); right[1].set(hub.x + RW, hub.y - DEEP, hub.z); arc.forEach((p, i) => { const a = i / 6 * Math.PI; p.set(hub.x - Math.cos(a) * RW, hub.y + Math.sin(a) * RW, hub.z); });
      for (const o of bottles) {
        const s = ((o.i * PITCH + run) % LEN + LEN) % LEN; if (s < o.was - LEN / 2 && !free) { o.on = true; if (o.gold) k.G.mission?.trial.gold.hide(); } o.was = s;       // down in the dark somebody hangs up a new one
        chain(s, k.st.w, o.h.p); o.h.on = o.on && o.h.p.y > place.SALT - 170; o.swv += (-o.sw * 7 - o.swv * 0.7) * w; o.sw += o.swv * w;
        o.h.q.setFromAxisAngle(ZAX, o.sw + 0.05 * Math.sin(k.st.w * 1.7 + o.i)).multiply(Q1.setFromAxisAngle(YUP, o.i + k.st.w * 0.3)); o.h.s = 3.1; o.h.a = o.gold ? GOLD : BOTTLE[o.c]; o.h.glow = (o.gold ? 2.4 : 0.85) + 0.12 * Math.sin(k.st.w * 2.3 + o.i * 2);
        if (o.gold && o.h.on && w > 0 && k.R() < w * 26) toys.star(o.h.p.x + (k.R() - 0.5) * 5, o.h.p.y - 4, o.h.p.z + 3, 0, -3, 0, [2.6, 1.8, 0.5], 1.1, 0.3, 4);
      }
      place.glow = damp(place.glow, 0.22 + v * 0.018, 2, w);
    },
    hit(t) { const o = t.o, g = o.gold; smash(o, g ? 1.6 : 1); if (g) { toys.peony(t.pos, [3.2, 2.1, 0.5], { n: 170, speed: 40, life: 2.3, w: 0.55 }); this.gold.hide(); } },
    /** the balloon breaks loose and carries the bottles up into the evening; one by one they burst */
    finale() { free = true; liftV = 4; bottles.filter((o) => o.on && o.h.p.y > place.SALT - 40).sort((a, b) => a.h.p.y - b.h.p.y).forEach((o, i) => k.after(0.5 + i * 0.26, () => { if (!o.on) return; smash(o, 1.15); G.play('range-glass', { volume: 0.4, rate: 0.75 + i * 0.05, pan: G.pan(o.h.p) }); })); },
    idle(dt) { const o = bottles[Math.floor(k.R() * N)]; if (o.on && o.h.on && o.h.p.y > place.SALT + 10 && k.R() < dt * 0.9) smash(o); },
    lamps(glow) { for (const o of bottles) if (o.h.on) { const c = o.gold ? GOLD : BOTTLE[o.c], b = o.h.glow * 0.52; V1.copy(o.h.p).y -= 4.4; glow(V1, 7.2, c[0] * b, c[1] * b, c[2] * b, 4); } const f = (this.fl || 0) * 0.9 + 0.15; glow(V1.copy(hub).setY(hub.y + 15), 9, 3.6 * f, 1.7 * f, 0.5 * f, 5); },
    dispose() { place.glow = 0; },
  };
});
