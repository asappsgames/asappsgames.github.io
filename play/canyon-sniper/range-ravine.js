// The range in the jungle ravine. t07 Into the sunbeams: balloons rise through the shafts of the morning sun; while the light is on one it is worth three times as much. t08 Fruit and drums: fruit hangs from the giant tree, drums ride past below; cut the stalk so that it lands on one.
import * as THREE from 'three';
import { GOLD, TAU, clamp, createRange, hex, sstep } from './range.js';
import { MAT, Shape, at } from './range-toys.js';

// ================================================================ t07
/** a balloon with its knot and a string that waves; one metre in radius */
const balloonShape = () => {
  const s = new Shape().turn([[0.05, -1.24], [0.12, -1.16], [0.40, -0.98], [0.74, -0.62], [0.96, -0.12], [0.98, 0.34], [0.78, 0.76], [0.42, 1.0], [0, 1.08]], { n: 30, steps: 4, mat: MAT.RUBBER });
  s.turn([[0.16, -1.34], [0.05, -1.25], [0.05, -1.22]], { n: 10, steps: 2, mat: MAT.RUBBER });
  for (const t of [0, 1]) s.grid(1, 12, (u, v) => { const w = (u - 0.5) * 0.045; return [t ? 0 : w, -1.3 - v * 2.7, t ? w : 0]; }, { closed: false, mat: MAT.SILK, tint: 1, sway: (u, v) => v * v * 0.55 });
  return s;
};
const BRIGHT = ['#ff3b30', '#ff9f1a', '#ffe14a', '#2ec4ff', '#ff5fa2', '#9b5cff', '#ffffff'].map((h) => hex(h));
// the shafts of sun of the place (ravine.js): where each comes down, half its width
const BEAMS = [[-330, 150, -930, 30], [-270, 120, -900, 22], [-215, 90, -960, 26], [-130, 120, -900, 32], [-60, 190, -860, 22], [20, 250, -800, 22], [70, 60, -590, 40], [190, 170, -640, 30], [-150, 12, -545, 26], [-20, 330, -480, 20]];
export const createT07 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place, core } = k, V1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1), sun = vec();
  toys.kind('balloon', balloonShape(), 16, { shadow: false });
  const all = Array.from({ length: 14 }, (_, i) => { const h = toys.add('balloon', { on: false, b: [0.9, 0.9, 0.85] }), o = { i, h, on: false, t: 0, c: 0, r: 6, C: vec(), tc: 5, up: 11, drift: 0, ph: 0, lit: 0 }; o.t_ = k.target({ kind: 'balloon', o, r: 6, view: 32, worth: 50, sound: 'range-pop', follow: (T, out) => where(o, o.t + T, out) }); return o; });
  const g = { gold: true, h: toys.add('balloon', { on: false, mat: MAT.GOLD, a: GOLD, b: GOLD, glow: 1, s: 6 }), on: false, t: 0, r: 6, C: vec(), tc: 4, up: 13, drift: 3, ph: 0, lit: 1 };
  g.t_ = k.target({ o: g, r: 6, view: 32, rank: 0, sound: 'range-pop', rate: 0.8, follow: (T, out) => where(g, g.t + T, out) });
  const where = (o, t, out) => out.set(o.C.x + (t - o.tc) * o.drift + Math.sin(t * 0.8 + o.ph) * 4, o.C.y + (t - o.tc) * o.up, o.C.z + Math.cos(t * 0.6 + o.ph) * 3);
  /** 0..1: how much sun is on it */
  const lit = (p) => { let m = 0; for (const [x, y, z, w] of BEAMS) { const dx = p.x - x, dy = p.y - y, dz = p.z - z, s = dx * sun.x + dy * sun.y + dz * sun.z; if (s < 0 || s > 430) continue; const d = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - s * s)); m = Math.max(m, 1 - sstep(w * 0.8, w * 1.12, d)); } return m; };
  let wait = 0, last = -1;
  function rise(o, early = 0) {
    let b; do { b = Math.floor(k.R() * BEAMS.length); } while (b === last || b === 0); last = b;
    const [x, y, z] = BEAMS[b], q = 90 + k.R() * 210; sun.copy(core.sun);
    Object.assign(o, { on: true, t: early, c: Math.floor(k.R() * 7), r: 5.4 + k.R() * 1.8, tc: 4.5 + k.R() * 2, up: 11 + k.R() * 3 + k.gone * 4, drift: (k.R() - 0.35) * 5, ph: k.R() * TAU, lit: 0 });
    o.C.set(x + sun.x * q, y + sun.y * q, z + sun.z * q); o.h.s = o.r; o.h.a = BRIGHT[o.c]; o.t_.r = o.r * 1.02;
  }
  function pop(o, big = 1) {
    const p = V1.copy(o.h.p), c = o.gold ? GOLD : BRIGHT[o.c], l = o.lit > 0.5; o.on = o.h.on = false;
    toys.burst('scrap', p, 26 * big, { a: c, b: BRIGHT[(o.c + 2) % 7], m: MAT.PAPER, speed: 17 * big, size: 2.0, r: 3, life: 7, glow: l ? 0.35 : 0 });
    toys.burst('scrap', p, 6, { a: c, m: MAT.RUBBER, speed: 26, size: 2.6, r: 5, life: 2.5 });
    toys.ring(p, 4, (l ? 46 : 26) * big, (l ? [1.0, 0.85, 0.45] : c).map((x) => x * 0.6), 0.9);
    if (l) { toys.peony(p, [2.6, 2.1, 1.0], { n: 44 * big, speed: 22, life: 1.3, w: 0.4, g: 5 }); fx.flash(p.x, p.y, p.z, 90, [5, 4, 2]); }
    if (k.R() < 0.6) place.startle(p.x, p.y, p.z);
  }
  return {
    targets: [...all.map((o) => o.t_), g.t_], hint: 'beam', close: 130, slow: 0.6,
    gold: { target: g.t_, stay: 10, show() { Object.assign(g, { on: true, t: 0, c: 1, ph: 1 }); g.C.set(-30 + k.R() * 70, 300, -640); }, hide(now) { if (now) g.on = false; } },
    stage: { at: vec(-60, 330, -800), r: 330 }, spot: () => vec(-60, 340, -820), frame: [[-6, -6], [-3, -5]], wind: (w) => 1.4 + Math.sin(w * 0.2) * 1.1,
    poster: [{ from: [-20, 386, -260], look: [-104, 336, -900], fov: 58, sway: 12 }, { from: [0, 396, -230], look: [-70, 336, -900], fov: 50, sway: 18 }],
    begin() { sun.copy(core.sun); for (const o of all) o.on = false; g.on = false; wait = 0; for (let i = 0; i < 7; i++) rise(all[i], 0.5 + i * 0.8); },
    aim() { for (const o of [...all, g]) { const t = o.t_; t.on = o.on && o.t > 0.8 && o.h.p.y > place.ground(o.h.p.x, o.h.p.z) + 14; if (!t.on) continue; where(o, o.t, t.pos); t.vel.set(o.drift, o.up, 0); if (!o.gold) { t.worth = o.lit > 0.5 ? 150 : 50; t.rank = o.lit > 0.5 ? 1 : 1.7; t.ring = o.lit > 0.5 ? 1 : 0.4; } } },
    step(w) {
      if (k.st.phase !== 'over' && w > 0 && (wait -= w) < 0) { wait = 1.5 - k.gone * 0.4; const o = all.find((q) => !q.on); if (o) rise(o); }
      for (const o of [...all, g]) {
        o.h.on = o.on; if (!o.on) continue;
        o.t += w; where(o, o.t, o.h.p); o.lit = o.gold ? 1 : lit(o.h.p);
        o.h.glow = o.gold ? 1.3 : o.lit * (1.25 + 0.15 * Math.sin(o.t * 5)); o.h.show = Math.min(1, o.t * 1.6);
        o.h.q.setFromAxisAngle(ZAX, -k.S.wind * 0.02 + 0.07 * Math.sin(o.t * 1.3 + o.ph)).multiply(Q1.setFromAxisAngle(YUP, o.t * 0.4 + o.ph));
        if (w > 0 && (o.lit > 0.5 && k.R() < w * 7 || o.gold && k.R() < w * 30)) toys.star(o.h.p.x + (k.R() - 0.5) * 14, o.h.p.y + (k.R() - 0.5) * 14, o.h.p.z + (k.R() - 0.5) * 8, 0, 1.5, 0, [2.0, 1.6, 0.8], 1.2, 0.28, 0.6);
        if (o.h.p.y > 545) o.on = false;
      }
    },
    hit(t) { pop(t.o, t.gold ? 1.5 : 1); if (t.gold) toys.peony(t.pos, [3.2, 2.1, 0.5], { n: 170, speed: 40, life: 2.3, w: 0.55, g: 6 }); },
    /** a whole bunch is let go around the last place, and pops from below upwards */
    finale(p) { all.forEach((o, i) => { const a = i * 2.4, d = 10 + i * 3.6; Object.assign(o, { on: true, t: 0.4, c: i % 7, r: 5, tc: 0.4, up: 10 + (i % 4) * 2, drift: 0, ph: i }); o.h.s = o.r; o.h.a = BRIGHT[o.c]; o.C.set(p.x + Math.cos(a) * d * 1.3, p.y - 22 + Math.sin(a) * d * 0.7, p.z + Math.sin(a) * 16); k.after(1.0 + i * 0.16, () => { if (!o.on) return; o.lit = 1; pop(o, 1.1); G.play('range-pop', { volume: 0.4, rate: 0.8 + i * 0.05, pan: G.pan(o.h.p) }); }); }); },
    idle(dt) { const o = all[Math.floor(k.R() * 14)]; if (o.on && o.lit > 0.7 && k.R() < dt * 0.8) pop(o); },
    lamps(glow) { for (const o of all) if (o.on && o.lit > 0.1) { const c = BRIGHT[o.c]; glow(o.h.p, o.r * 2.1, (0.5 + c[0]) * 0.34 * o.lit, (0.42 + c[1]) * 0.34 * o.lit, (0.22 + c[2]) * 0.34 * o.lit, 5); } },
  };
});

// ================================================================ t08
/** a barrel drum lying on its back, skin up, in red lacquer with brass; one metre in radius, the skin at height 0 */
const drumShape = () => {
  const s = new Shape();
  s.turn([[0.80, -1.30], [0.97, -1.05], [1.05, -0.65], [0.97, -0.24], [0.84, 0.0]], { n: 32, steps: 4, mat: MAT.CLAY, tint: (u, v) => v > 0.40 && v < 0.60 ? 1 : 0 });
  s.turn([[0.90, -0.12], [0.93, -0.05], [0.90, 0.02], [0.84, 0.03]], { n: 32, steps: 2, mat: MAT.BRONZE }).turn([[0.86, 0.01], [0.5, 0.0], [0, 0.0]], { n: 32, steps: 2, mat: MAT.PAPER, flip: true, tint: (u, v) => v > 0.30 && v < 0.42 || v > 0.80 ? 1 : 0 });
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; s.put(new Shape().turn([[0.035, -0.02], [0.03, 0.02], [0, 0.035]], { n: 6, steps: 1, mat: MAT.BRONZE }), at(Math.cos(a) * 0.945, -0.17, Math.sin(a) * 0.945)); }
  return s;
};
const fruitShape = (kind) => {
  const s = new Shape();
  if (kind === 0) s.turn([[0, -1.25], [0.40, -1.12], [0.74, -0.70], [0.82, -0.20], [0.62, 0.36], [0.36, 0.78], [0.20, 0.98], [0, 1.02]], { n: 22, mat: MAT.FRUIT, lobes: 5, deep: 0.07 });
  else { // a dragon fruit with its green tongues
    s.turn([[0, -1.02], [0.44, -0.92], [0.80, -0.45], [0.88, 0.05], [0.72, 0.55], [0.36, 0.88], [0, 0.96]], { n: 22, mat: MAT.FRUIT });
    for (let i = 0; i < 18; i++) { const a = i * 2.4, y = -0.7 + i * 0.09, r = 0.86 * Math.sqrt(Math.max(0.05, 1 - y * y)); s.grid(2, 3, (u, v) => { const w = (u - 0.5) * 0.34 * (1 - v), q = r + v * 0.26; return [Math.cos(a) * q - Math.sin(a) * w, y + v * 0.42, Math.sin(a) * q + Math.cos(a) * w]; }, { closed: false, mat: MAT.SILK, tint: 1 }); }
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.6; s.grid(2, 4, (u, v) => { const w = (u - 0.5) * 0.5 * Math.sin(Math.PI * Math.min(1, v + 0.12)), q = 0.1 + v * 0.95; return [Math.cos(a) * q - Math.sin(a) * w, 1.02 + 0.32 * Math.sin(v * 2.6), Math.sin(a) * q + Math.cos(a) * w]; }, { closed: false, mat: MAT.SILK, tint: 1 }); }
  return s;
};
const knotShape = () => new Shape().turn([[0.30, -0.9], [0.62, -0.62], [0.66, -0.2], [0.50, 0.06], [0.66, 0.30], [0.58, 0.68], [0.26, 0.92]], { n: 14, mat: MAT.SILK, lobes: 7, deep: 0.12 }).grid(1, 6, (u, v) => [0.5 + (u - 0.5) * 0.34, -0.1 - v * 2.2, 0.3], { closed: false, mat: MAT.SILK, sway: (u, v) => v * 0.4 });
// along the bare part of the bough: x, y, z of its underside
const BOUGH = (x) => { const P = [[50, 486, -489], [96, 490, -477], [154, 477, -455], [212, 440, -431]]; let i = 0; while (i < 2 && x > P[i + 1][0]) i++; const f = clamp((x - P[i][0]) / (P[i + 1][0] - P[i][0]), 0, 1); return [x, P[i][1] + (P[i + 1][1] - P[i][1]) * f, P[i][2] + (P[i + 1][2] - P[i][2]) * f]; };
const FALL = 11.5, V_DRUM = 11.5, GAP = 60, SKIN = 377, HANGS = [[66, 50], [92, 62], [118, 46], [144, 58], [170, 40]];
export const createT08 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place } = k, V1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1);
  toys.kind('drum', drumShape(), 12); toys.kind('fruit0', fruitShape(0), 9); toys.kind('fruit1', fruitShape(1), 9); toys.kind('knot', knotShape(), 7);
  // the line the drums ride on: from the wall on the left to the trunk of the giant tree, so that it runs right under the fruit
  const A = vec(-430, 420, -560), B = vec(240, 402, -434), SAG = 12, rope = (x, out) => { const t = (x - A.x) / (B.x - A.x); return out.set(x, A.y + (B.y - A.y) * t - SAG * 4 * t * (1 - t), A.z + (B.z - A.z) * t); };
  { const n = 8; let p = A; for (let i = 1; i <= n; i++) { const q = i === n ? B : rope(A.x + (B.x - A.x) * i / n, vec()); toys.line(p, q, { r: 0.22 }); p = q; } }
  const drums = Array.from({ length: 11 }, (_, i) => { const h = toys.add('drum', { a: hex('#b3201c'), b: hex('#1c1210'), s: 6.6 }), top = vec(), o = { i, h, top, hit: 9, dip: 0, eyes: [vec(), vec(), vec()] }; o.eyes.forEach((e) => toys.line(top, e, { r: 0.10 })); return o; }), LEN = GAP * drums.length;
  /** x of drum i at world time w: they go round and round, from the left into the tree */
  const drumX = (i, w) => -420 + (((i * GAP + w * V_DRUM) % LEN) + LEN) % LEN;
  const vines = HANGS.map(([x, L], i) => {
    const [bx, by, bz] = BOUGH(x), top = vec(bx, by, bz), o = { i, top, L, knot: vec(), end: vec(), kind: i & 1, on: true, grow: 1, ph: i * 1.4, w: Math.sqrt(9.81 / L), amp: 0.035, h: toys.add('fruit' + (i & 1), { a: hex(i & 1 ? '#c4146a' : '#6da52a'), b: hex(i & 1 ? '#f0408c' : '#ffa62a'), s: 3.5 }), n: toys.add('knot', { a: hex('#e8452c'), b: hex('#e8452c'), s: 1.9 }) };
    toys.line(top, o.knot, { r: 0.13, col: [0.10, 0.13, 0.05] }); o.l2 = toys.line(o.knot, o.end, { r: 0.11, col: [0.10, 0.13, 0.05] });
    o.t_ = k.target({ kind: 'stalk', o, r: 2.1, view: 25, worth: 60, sound: 'range-disc', rate: 1.5, follow: (T, out) => knotAt(o, k.st.w + T, out), wait: (T) => !meets(o, T) });
    return o;
  });
  const lean = (o, w) => o.amp * Math.sin(o.w * w + o.ph), knotAt = (o, w, out) => { const a = lean(o, w); return out.set(o.top.x + Math.sin(a) * o.L, o.top.y - Math.cos(a) * o.L * o.grow, o.top.z); };
  const drop = (o) => Math.sqrt(2 * Math.max(4, o.top.y - o.L - 6.5 - SKIN) / FALL);
  /** cut T seconds from now, does it land on a drum? */
  const meets = (o, T) => { const w = k.st.w + T, x = knotAt(o, w, V1).x, t = w + drop(o); return drums.some((d) => Math.abs(drumX(d.i, t) - x) < 5.2); };
  const loose = [];   // fruit on its way down
  const gv = { top: vec(...BOUGH(132)), knot: vec(), end: vec(), on: false, t: 0, h: toys.add('fruit1', { on: false, mat: -1, a: GOLD, b: [1, 0.86, 0.45], s: 3.4, glow: 0.5 }) }, gl = toys.line(gv.top, gv.end, { r: 0.13, col: [0.10, 0.13, 0.05], on: false });
  const goldAt = (t, out) => out.set(gv.top.x + Math.sin(t * 1.3) * 20, gv.top.y - 30 - 38 * sstep(0, 1.2, t) + 70 * sstep(7.2, 8.6, t), gv.top.z + 6);
  const gold = { stay: 8.4, target: k.target({ r: 3.4, view: 22, rank: 0, sound: 'range-disc', rate: 1.2, follow: (T, out) => goldAt(gv.t + T, out) }), show() { gv.on = true; gv.t = 0; }, hide() { gv.on = false; } };
  const pool = Array.from({ length: 8 }, (_, i) => { const h = toys.add('fruit' + (i & 1), { on: false }); h.kind = i & 1; return h; });
  /** the stalk is cut: the fruit falls, and a new one grows */
  function cut(o) {
    o.on = false; o.gone = 0; let f = pool.find((h) => !h.on && h.kind === o.kind); if (!f) return;
    f.on = true; f.a = o.h.a; f.b = o.h.b; f.s = 3.5; f.p.copy(o.h.p); f.q.copy(o.h.q); loose.push({ h: f, v: 0, kind: o.kind, past: false });
    toys.burst('scrap', o.knot, 10, { a: hex('#e8452c'), m: MAT.SILK, speed: 9, size: 1.2, life: 4 }); for (let i = 0; i < 10; i++) fx.spark(o.knot.x, o.knot.y, o.knot.z, (k.R() - 0.5) * 16, k.R() * 9, k.R() * 14, 0.4 + k.R() * 0.4, 0.06);
  }
  const juice = (kind) => kind ? [0.75, 0.10, 0.38] : [0.95, 0.52, 0.12];
  function splat(p, kind, big = 1) {
    const c = juice(kind);
    for (let i = 0; i < 9 * big; i++) fx.blow(p.x, p.y + 1, p.z, (k.R() - 0.5) * 17, 5 + k.R() * 10, (k.R() - 0.5) * 17, 1.5, 3.0, 1.7 + k.R(), c, { heat: -0.4, alpha: 0.9, fall: 9, drag: 0.7 });
    toys.burst('shard', p, 15 * big, { a: c, b: kind ? [0.95, 0.9, 0.9] : [0.35, 0.55, 0.12], m: MAT.FRUIT, speed: 13, size: 1.5, life: 3.5, up: 1.0 });
  }
  return {
    targets: [...vines.map((o) => o.t_), gold.target], gold, hint: 'stalk', close: 105, slow: 0.7, high: 392,
    stage: { at: vec(110, 410, -470), r: 150 }, spot: () => vec(110, 396, -470), frame: [[13.5, -3.6], [10, -3.4]], wind: (w) => 1.0 + Math.sin(w * 0.18) * 0.9,
    poster: [{ from: [40, 404, -280], look: [104, 420, -480], fov: 60, sway: 10 }, { from: [10, 406, -270], look: [92, 418, -480], fov: 50, sway: 14 }],
    begin() { loose.length = 0; for (const h of pool) h.on = false; for (const o of vines) { o.on = true; o.grow = 1; o.h.on = o.n.on = true; } for (const d of drums) d.hit = 9; },
    aim() {
      for (const o of vines) { const t = o.t_; t.on = o.on && o.grow > 0.98; if (!t.on) continue; knotAt(o, k.st.w, t.pos); knotAt(o, k.st.w + 0.05, t.vel).sub(t.pos).multiplyScalar(20); const go = meets(o, G.gun.airTime(t.dist || 480)); t.ring = go ? 1 : 0.34; let soon = 9; if (!go) for (let q = 0.3; q < 5; q += 0.4) if (meets(o, q)) { soon = q; break; } t.rank = go ? 1 : 1.2 + soon * 0.12; }
      const g = gold.target; g.on = gv.on && gv.t > 0.5; goldAt(gv.t, g.pos); goldAt(gv.t + 0.05, g.vel).sub(g.pos).multiplyScalar(20);
    },
    ready: (t) => t.gold || t.rank < 1.42,
    step(w) {
      for (const d of drums) {
        const x = drumX(d.i, k.st.w); d.hit += w; d.dip = 2.4 * Math.exp(-d.hit * 1.6) * Math.sin(d.hit * 9);
        rope(x, d.top); d.h.p.set(x, SKIN - d.dip, d.top.z); d.h.on = x < 226; d.h.q.setFromAxisAngle(ZAX, 0.05 * Math.sin(k.st.w * 1.2 + d.i) + 0.08 * Math.exp(-d.hit) * Math.sin(d.hit * 7)); d.h.flash = Math.exp(-d.hit * 3) * 0.8;
        d.eyes.forEach((e, j) => e.set(Math.cos(j * 2.09) * 6.0, -0.4, Math.sin(j * 2.09) * 6.0).applyQuaternion(d.h.q).add(d.h.p)); if (!d.h.on) { d.top.y = -900; d.eyes.forEach((e) => { e.y = -900; }); }
      }
      for (const o of vines) {
        if (!o.on) { o.gone += w; if (o.gone > 2.2) { o.on = true; o.grow = 0.12; } }
        else if (o.grow < 1) o.grow = Math.min(1, o.grow + w * 0.9);
        knotAt(o, k.st.w, o.knot); o.end.copy(o.knot).y -= 4.2 * o.grow;
        o.n.on = o.h.on = o.on; o.l2.on = o.on;
        o.n.p.copy(o.knot); o.n.glow = o.t_.ring === 1 && k.S.play ? 0.55 : 0; o.h.s = 3.5 * (0.15 + 0.85 * o.grow); o.h.p.copy(o.end).y -= 3.4 * o.grow; o.h.q.setFromAxisAngle(ZAX, lean(o, k.st.w) * 1.5).multiply(Q1.setFromAxisAngle(YUP, o.ph + Math.sin(k.st.w * 0.5 + o.ph) * 0.4));
      }
      for (let i = loose.length - 1; i >= 0; i--) {
        const f = loose[i]; f.v += FALL * w; f.h.p.y -= f.v * w; f.h.q.multiply(Q1.setFromAxisAngle(ZAX, w * 1.4));
        const d = f.h.p.y - 3 < SKIN && !f.past ? drums.find((q) => q.h.on && Math.abs(q.h.p.x - f.h.p.x) < 6.4) : null;
        if (d) { // on the drum
          d.hit = 0; const p = V1.set(f.h.p.x, SKIN + 1, d.h.p.z); splat(p, f.kind, 1.2); G.play('range-drum', { volume: 0.9, rate: 0.9 + k.R() * 0.2, pan: G.pan(p), delay: 0.05 });
          for (let q = 0; q < 3; q++) k.after(q * 0.13, () => toys.ring(vec(d.h.p.x, SKIN + 1.5, d.h.p.z), 5, 26 + q * 9, [0.9 / (q + 1), 0.55 / (q + 1), 0.22 / (q + 1)], 1.2, { q: FLAT, thick: 0.05 }));
          toys.burst('scrap', p, 26, { a: hex('#ff8fb4'), b: hex('#ffe08a'), m: MAT.PAPER, speed: 15, size: 1.4, life: 6, up: 1.1 }); fx.flash(p.x, p.y + 5, p.z, 60, [5, 2.6, 1.2]);
          if (k.running || k.st.phase === 'run') k.bonus('drum', Math.round(120 * k.times / 5) * 5);
          f.h.on = false; loose.splice(i, 1); continue;
        }
        if (f.h.p.y < SKIN - 8) f.past = true;
        const gy = place.ground(f.h.p.x, f.h.p.z) + 8; if (f.h.p.y < gy || f.h.p.y < 8) { splat(V1.copy(f.h.p), f.kind); place.startle(f.h.p.x, f.h.p.y, f.h.p.z); f.h.on = false; loose.splice(i, 1); }
      }
      gv.t += w; gv.h.on = gl.on = gv.on; if (gv.on) { goldAt(gv.t, gv.h.p); gv.end.copy(gv.h.p).y += 3.6; gv.h.q.setFromAxisAngle(YUP, gv.t * 1.5); if (w > 0 && k.R() < w * 25) toys.star(gv.h.p.x + (k.R() - 0.5) * 8, gv.h.p.y, gv.h.p.z + 3, 0, -2, 0, [2.6, 1.8, 0.5], 1, 0.3, 4); if (gv.t > 8.8) gv.on = false; }
    },
    hit(t) {
      if (t.gold) { const p = gold.target.pos; gv.on = false; toys.peony(p, [3.2, 2.1, 0.5], { n: 150, speed: 36, life: 2.2, w: 0.5 }); toys.burst('shard', p, 24, { a: GOLD, m: MAT.GOLD, speed: 17, size: 1.2 }); k.cheer(p, GOLD, 1.3); return; }
      cut(t.o);
    },
    /** every fruit comes down, every drum sounds */
    finale() { vines.forEach((o, i) => k.after(0.1 + i * 0.12, () => { if (o.on) cut(o); })); for (let i = 0; i < 10; i++) k.after(0.6 + i * 0.27, () => { const near = drums.filter((d) => d.h.on && d.h.p.x > 0); if (!near.length) return; const d = near[i % near.length], p = vec(d.h.p.x, SKIN + 1, d.h.p.z); d.hit = 0; splat(p, i & 1, 1); toys.ring(p, 5, 34, [0.8, 0.45, 0.2], 1.2, { q: FLAT }); toys.burst('scrap', p, 22, { a: hex('#ff8fb4'), b: hex('#ffe08a'), m: MAT.PAPER, speed: 17, size: 1.4, life: 6, up: 1.2 }); G.play('range-drum', { volume: 0.5, rate: 0.8 + (i % 4) * 0.12, pan: G.pan(p) }); }); },
    idle(dt) { const o = vines[Math.floor(k.R() * 5)]; if (o.on && o.grow >= 1 && k.R() < dt * 2.2 && meets(o, 0)) cut(o); },
    lamps(glow) { for (const o of vines) if (o.on && o.t_.ring === 1 && k.S.play) glow(o.knot, 4.4, 0.75, 0.30, 0.14, 4); },
  };
});
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
