// The range in the red canyon. t01 The great gongs: bronze gongs swing on a rope across the gorge; shoot where they turn and stand still for a blink. t02 Clay and colour: clay discs full of powder, thrown in pairs into the evening.
import * as THREE from 'three';
import { GOLD, TAU, clamp, createRange, damp, hex, sstep } from './range.js';
import { MAT, Shape, at } from './range-toys.js';

/** a gong, facing +z, one metre in radius: boss, beaten plate, rolled rim, two eyes for the ropes */
export const gongShape = (n = 40) => {
  const s = new Shape(), face = new Shape(), engraved = (u, v) => { const r = v; return r > 0.80 && r < 0.88 || r > 0.30 && r < 0.62 && Math.abs(Math.sin(u * TAU * 6)) > 0.3 + (r - 0.30) * 2.1 ? 1 : 0; };   // a sun of enamel, and a band at the rim
  face.turn([[0, 0.17], [0.07, 0.165], [0.15, 0.13], [0.205, 0.05]], { n, mat: MAT.BRONZE, flip: true });
  face.turn([[0.205, 0.05], [0.24, 0.022], [0.32, 0.03], [0.55, 0.045], [0.74, 0.035], [0.80, 0.005], [0.84, 0.03], [0.94, 0.02], [1.0, -0.03], [1.0, -0.12], [0.95, -0.17]], { n: 72, steps: 3, mat: MAT.BRONZE, tint: engraved, shade: (u, v) => v < 0.12 || Math.abs(v - 0.5) < 0.06 ? 0.45 : 1, flip: true });
  face.turn([[0.95, -0.17], [0.90, -0.10], [0.70, -0.03], [0.3, -0.03], [0, -0.03]], { n: 24, steps: 2, mat: MAT.BRONZE, shade: 0.6, flip: true });
  s.put(face, at(0, 0, 0, [1, 0, 0], Math.PI / 2));
  for (const a of [-0.62, 0.62]) s.bar([[Math.sin(a) * 0.90, Math.cos(a) * 0.90, -0.05], [Math.sin(a) * 1.02, Math.cos(a) * 1.02, 0.06], [Math.sin(a) * 1.10, Math.cos(a) * 1.10, -0.05]], 0.035, { n: 6, mat: MAT.BRONZE });
  // two long ribbons of silk
  for (const [x, l, a] of [[-0.24, 2.0, 0.1], [0.20, 2.6, -0.12]]) s.grid(1, 9, (u, v) => [x + (u - 0.5) * 0.26 * (1 - v * 0.25) + a * v, -0.94 - v * l + (v > 0.99 ? (u > 0.5 ? 0.16 : 0) : 0), -0.06], { closed: false, mat: MAT.SILK, sway: (u, v) => v * v * 0.5, tint: 0.6 });
  return s;
};
/** a tall post of timber with a cross-piece and pennants; its foot is at 0 */
const postShape = () => {
  const s = new Shape();
  s.bar([[-3.4, -6, 0], [-0.4, 25, 0]], (v) => 0.85 - 0.3 * v, { n: 8, steps: 3, mat: MAT.WOOD }).bar([[3.4, -6, 0], [0.4, 25, 0]], (v) => 0.85 - 0.3 * v, { n: 8, steps: 3, mat: MAT.WOOD }).bar([[0, -6, -6], [0, 24, -0.6]], (v) => 0.7 - 0.25 * v, { n: 7, steps: 3, mat: MAT.WOOD });
  for (const [y, w] of [[5, 3.0], [12, 2.2], [19, 1.4]]) s.bar([[-w, y, 0], [w, y + 0.4, 0]], 0.4, { n: 6, steps: 1, mat: MAT.WOOD });
  s.bar([[0, 24, 0], [0, 27.5, 0]], 1.25, { n: 10, steps: 1, mat: MAT.BRONZE });
  for (let i = 0; i < 5; i++) s.grid(1, 4, (u, v) => [0.3 + v * 3.4, 23.4 - i * 2.1 - u * 1.5 * (1 - v) - v * 0.75 - v * v * 0.8, 0.5 * Math.sin(v * 5 + i)], { closed: false, mat: MAT.SILK, tint: i & 1, sway: (u, v) => v * 0.3 });
  return s;
};

// ================================================================ t01
const GONGS = [[-168, 17, 6.8], [-106, 37, 9.2], [-44, 53, 10.8], [26, 30, 7.6], [92, 49, 9.6], [160, 22, 5.8]];   // where on the rope, length of its own ropes, radius
export const createT01 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place } = k, Z = -700, A = vec(-404, 0, Z), B = vec(432, 0, Z - 6), SAG = 74, Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1), V1 = vec();
  A.y = place.ground(A.x, A.z) + 26; B.y = place.ground(B.x, B.z) + 26;
  const rope = (x, out) => { const t = (x - A.x) / (B.x - A.x); return out.set(x, A.y + (B.y - A.y) * t - SAG * 4 * t * (1 - t), A.z + (B.z - A.z) * t); };
  toys.kind('gong', gongShape(), 7);
  toys.kind('post', postShape(), 2);
  for (const [p, s] of [[A, 1], [B, -1]]) { const h = toys.add('post', { a: hex('#6d4a30'), b: hex('#c8402c'), s: 1 }); h.p.set(p.x, p.y - 26, p.z); h.q.setFromAxisAngle(YUP, s * 0.3); }
  const bronze = hex('#f2b75c'), gongs = GONGS.map(([x, L, r], i) => {
    const h = toys.add('gong', { a: i % 2 ? hex('#e59a45') : bronze, b: hex(i % 2 ? '#17857c' : '#0e6f8c'), s: r }), hang = rope(x, vec()), eyes = [vec(), vec()], o = { i, x, L, r, h, hang, eyes, dir: 1, chime: 0, w: Math.sqrt(9.81 / L), amp: 0.42 + 0.10 * ((i * 7) % 4) / 3, ph: i * 1.9, rung: 9, spin: 0, live: true, waves: 0 };
    eyes.forEach((e) => toys.line(hang, e, { r: 0.14 }));
    // where it is in T seconds: a true pendulum, so the lead is honest
    o.t = k.target({ kind: 'gong', o, r: r * 0.86, view: r * 2.9, worth: Math.round(150 - r * 6.4), sound: 'range-gong', rate: 9.2 / r, follow: (T, out) => place_(o, k.st.w + T, out) });
    return o;
  });
  const swing = (o, w) => o.amp * Math.sin(o.w * w + o.ph), place_ = (o, w, out) => { const a = swing(o, w); return out.set(o.hang.x + Math.sin(a) * (o.L + o.r), o.hang.y - Math.cos(a) * (o.L + o.r), o.hang.z); };
  { // the great rope, from post to post over all the hanging points
    const pts = [A, ...GONGS.map(([x]) => x).sort((a, b) => a - b).map((x) => rope(x, vec())), B];
    for (let i = 1; i < pts.length; i++) toys.line(pts[i - 1], pts[i], { r: 0.34, sag: i === 1 || i === pts.length - 1 ? SAG * 0.075 : 0.4 });
  }
  // the golden one rides along the rope on a wheel
  const gh = toys.add('gong', { a: GOLD, mat: MAT.GOLD, s: 3.4, glow: 0.7, on: false }), ge = [vec(), vec()], gtop = vec(), gl = ge.map((e) => toys.line(gtop, e, { r: 0.1, on: false })), gt = k.target({ r: 3.0, view: 13, rank: 0, sound: 'bell', rate: 1.4, follow: (T, out) => goldAt(gold.t + T, out) });
  const goldAt = (t, out) => { rope(-250 + t * 62, out); out.y -= 17 + 1.2 * Math.sin(t * 3); return out; };
  const gold = { target: gt, stay: 8, t: 0, on: false, show() { this.on = true; this.t = 0; }, hide() { this.on = false; } };
  const pose = (o, w) => {
    const a = swing(o, w);
    place_(o, w, o.h.p);
    o.h.q.setFromAxisAngle(ZAX, a);
    Q2.setFromAxisAngle(YUP, o.spin);
    o.h.q.multiply(Q2);
    o.eyes.forEach((e, j) => e.set((j ? 1 : -1) * 0.62 * o.r, 0.92 * o.r, 0).applyQuaternion(o.h.q).add(o.h.p));
  };
  let next = 1;
  function ring(o) {
    const p = o.h.p, r = () => k.R() - 0.5;
    Object.assign(o, { rung: 0, live: false, waves: 0, chime: 0, dir: k.R() < 0.5 ? -1 : 1 });
    for (let i = 0; i < 26; i++) fx.spark(p.x + r() * o.r, p.y + r() * o.r, p.z + 1, r() * 24, k.R() * 16, 6 + k.R() * 14, 0.5 + k.R() * 0.7, 0.08);
    // years of red dust fall out of it
    for (let i = 0; i < 7; i++) fx.blow(p.x + r() * o.r * 1.6, p.y - o.r * 0.5 * k.R(), p.z, r() * 7, -1 - k.R() * 3, 3 + k.R() * 4, o.r * 0.3, o.r * 0.55, 2.4, [0.42, 0.27, 0.17], { heat: -0.8, alpha: 0.55, drag: 1.2, fall: 1.4 });
    fx.flash(p.x, p.y, p.z + 8, 70, [5, 3.1, 1.2]);
    fx.shock(p, 0.008);
    if (!k.S.play) G.play('range-gong', { volume: 0.5, rate: 9.2 / o.r, delay: Math.min(1, G.later(p)), pan: G.pan(p) });
  }
  return {
    targets: [...gongs.map((o) => o.t), gt], gold, hint: 'gong', close: 74,
    stage: { at: vec(0, 360, Z), r: 215 }, frame: [[0, -6.6], [2, -5.5]], wind: (w) => 1.6 + Math.sin(w * 0.21) * 1.2,
    poster: [{ from: [-34, 398, -470], look: [4, 366, -700], fov: 62 }, { from: [-120, 392, -512], look: [4, 368, -704], fov: 46 }],
    begin() { for (const o of gongs) { o.rung = 9; o.live = true; o.chime = 0; o.ph = o.i * 1.9 + k.R() * 2; o.spin = 0; o.h.flash = 0; } },
    step(w) {
      for (const o of gongs) {
        o.rung += w;
        if (o.chime > 0 && (o.chime -= w) <= 0) ring(o);
        if (!o.live && o.rung > 4.2) { o.live = true; toys.ring(o.h.p, o.r, o.r * 1.8, [0.30, 0.22, 0.10], 0.7); }
        // it rings: spins about its ropes, shines, and sends out rings one can see
        o.spin = o.rung < 7 ? TAU * o.dir * (1 - Math.exp(-o.rung * 1.05)) + 0.7 * o.dir * Math.sin(o.rung * 3.1) * Math.exp(-o.rung * 0.8) : 0;
        o.h.flash = 1.5 * Math.exp(-o.rung * 1.7) * (0.75 + 0.25 * Math.sin(o.rung * 60));
        if (o.rung < 1.6 && o.waves < 3 && o.rung > o.waves * 0.42) { o.waves++; toys.ring(o.h.p, o.r, o.r * (4 + o.waves * 1.3), [0.75 / o.waves, 0.48 / o.waves, 0.18 / o.waves], 1.7, { thick: 0.035 }); }
        pose(o, k.st.w);
      }
      gold.t += w;
      gh.on = gold.on; gl.forEach((l) => { l.on = gold.on; });
      if (gold.on) { goldAt(gold.t, gh.p); gh.q.setFromAxisAngle(YUP, gold.t * 2.2); rope(gh.p.x, gtop); ge.forEach((e, j) => e.set((j ? 1 : -1) * 2.1, 3.1, 0).applyQuaternion(gh.q).add(gh.p)); }
    },
    hit(t, dir) {
      if (t.gold) { gold.on = false; toys.peony(gh.p, [3.2, 2.1, 0.5], { n: 150, speed: 34, life: 2.2, w: 0.5, g: 7 }); toys.burst('scrap', gh.p, 40, { a: GOLD, m: MAT.GOLD, speed: 16, size: 1.3, life: 6 }); k.cheer(gh.p, GOLD, 1.4); return; }
      ring(t.o);
      G.play('range-gong', { volume: 0.5, rate: 4.6 / t.o.r, delay: 0.02 });
    },
    aim() {
      for (const o of gongs) { const { t } = o; t.on = o.live; place_(o, k.st.w, t.pos); place_(o, k.st.w + 0.05, t.vel).sub(t.pos).multiplyScalar(20); }
      gt.on = gold.on; goldAt(gold.t, gt.pos); goldAt(gold.t + 0.05, gt.vel).sub(gt.pos).multiplyScalar(20);
    },
    /** all of them once more, from the left to the right */
    finale(p) { for (const o of gongs) o.chime = 0.05 + Math.abs(o.x - p.x) / 300; },
    /** before the game now and then one rings by itself */
    idle(dt) { if ((next -= dt) < 0) { next = 2.4 + k.R() * 1.8; const o = gongs[Math.floor(k.R() * gongs.length)]; if (o.live) ring(o); } },
  };
});

// ================================================================ t02
/** a clay disc like a shallow bowl, one metre in radius, with painted bands */
const discShape = () => new Shape()
  .turn([[0, 0.34], [0.30, 0.335], [0.50, 0.29], [0.62, 0.20], [0.80, 0.13], [0.93, 0.05], [1, -0.05], [0.97, -0.12], [0.90, -0.10]], { n: 36, mat: MAT.CLAY, flip: true, tint: (u, v) => v > 0.10 && v < 0.24 || v > 0.55 && v < 0.70 ? 1 : 0 })
  .turn([[0.90, -0.10], [0.76, 0.05], [0.50, 0.18], [0, 0.22]], { n: 24, mat: MAT.CLAY, flip: true, shade: 0.55 });
/** the machine that throws: a timber cradle with an arm; the arm is a toy of its own */
const cradleShape = () => {
  const s = new Shape(), bar = (a, b, r) => s.bar([a, b], r, { n: 6, steps: 1, mat: MAT.WOOD });
  for (const z of [-3, 3]) { bar([-7, 0, z], [6, 0, z], 0.6); bar([-5, 0, z], [0, 8, z], 0.5); bar([5, 0, z], [0, 8, z], 0.5); }
  bar([-6, 0.4, -3.6], [-6, 0.4, 3.6], 0.5); bar([5, 0.4, -3.6], [5, 0.4, 3.6], 0.5);
  return s.bar([[0, 8, -3.8], [0, 8, 3.8]], 0.7, { n: 10, steps: 1, mat: MAT.IRON });
};
const armShape = () => new Shape().bar([[0, -4, 0], [0, 13, 0]], (v) => 0.7 - v * 0.25, { n: 7, steps: 1, mat: MAT.WOOD }).turn([[1.2, -6.4], [2.0, -5.4], [2.0, -4.0], [1.0, -3.2]], { n: 10, mat: MAT.IRON }).bar([[-1.6, 13, 0], [1.6, 13, 0]], 0.4, { n: 6, steps: 1, mat: MAT.WOOD });
const POWDER = ['#12a5a0', '#ef4d4d', '#ffb11f', '#7a4fd6', '#39b54a', '#ff6fa8'].map((h) => hex(h)), LAZY = 0.5, AIR = 10 * LAZY * LAZY;   // clay discs in slow air: the same arcs, but somebody who swings the rifle along by hand can keep up

export const createT02 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place } = k, V1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), XAX = vec(1, 0, 0), ZAX = vec(0, 0, 1);
  toys.kind('disc', discShape(), 14);
  toys.kind('cradle', cradleShape(), 2);
  toys.kind('arm', armShape(), 2);
  const wood = hex('#7a5638'), LAUNCH = [[-408, -690, 1], [418, -690, -1]].map(([x, z, s]) => {
    const y = place.ground(x, z), c = toys.add('cradle', { a: wood }), a = toys.add('arm', { a: wood });
    c.p.set(x, y, z); c.q.setFromAxisAngle(YUP, s > 0 ? 0 : Math.PI); a.p.set(x, y + 8, z);
    return { at: vec(x, y + 21, z), s, arm: a, t: 9 };
  });
  /** where a disc is t seconds after the throw: thrown, never steered */
  const fly = (d, t, out) => out.set(d.p0.x + d.v0.x * t, d.p0.y + d.v0.y * t - 0.5 * AIR * t * t, d.p0.z + d.v0.z * t);
  const discs = Array.from({ length: 12 }, (_, i) => {
    const h = toys.add('disc', { on: false, a: hex('#f3e4c4'), s: 6.8 }), d = { i, h, on: false, t: 0, p0: vec(), v0: vec(), c: 0, pair: null, gold: false, smoke: 0, tilt: 0 };
    d.t_ = k.target({ kind: 'disc', d, r: 6.0, view: 30, worth: 100, sound: 'range-disc', follow: (T, out) => fly(d, d.t + T, out) });
    return d;
  });
  const gd = toys.add('disc', { on: false, mat: MAT.GOLD, a: GOLD, s: 4.8, glow: 1 }), golden = { i: 99, h: gd, on: false, t: 0, p0: vec(), v0: vec(), c: 2, gold: true, smoke: 0, tilt: 0 };
  golden.t_ = k.target({ d: golden, r: 4.4, view: 26, rank: 0, sound: 'range-disc', rate: 1.25, follow: (T, out) => fly(golden, golden.t + T, out) });
  const all = [...discs, golden];
  let wait = 1, n = 0, pairs = 0;
  function launch(d, from, { up = 46, to = 0, depth = 0, late = 0, c = 0, pair = null } = {}) {
    up *= LAZY;
    const L = LAUNCH[from], T = 2 * up / AIR;
    Object.assign(d, { on: true, t: -late / LAZY, c, pair, smoke: 0, tilt: (k.R() - 0.5) * 0.5, from });
    d.p0.copy(L.at);
    d.v0.set((to - L.at.x) / T, up, depth / T);
    if (d.gold) return;
    d.h.b = POWDER[c];
  }
  /** two at once, in five ways */
  function pull() {
    const free = discs.filter((d) => !d.on); if (free.length < 2) return;
    const [a, b] = free, c = Math.floor(k.R() * 6), e = (c + 2 + Math.floor(k.R() * 3)) % 6, pair = { left: 2, id: pairs++ }, way = n < 2 ? n : Math.floor(k.R() * 5), late = Math.max(0.12, 0.34 - k.gone * 0.2), u = 45 + k.R() * 7, s = k.R() < 0.5 ? 0 : 1;
    n++;
    if (way === 0) { launch(a, 0, { up: u, to: 210, c, pair }); launch(b, 1, { up: u + 3, to: -190, c: e, pair, late }); }            // they cross
    else if (way === 1) { launch(a, s, { up: u + 2, to: s ? -150 : 150, c, pair }); launch(b, s, { up: u - 5, to: s ? -230 : 230, c: e, pair, late: 0.5 }); }   // one after the other
    else if (way === 2) { launch(a, 0, { up: u + 9, to: 60, depth: 90, c, pair }); launch(b, 1, { up: u - 6, to: -60, depth: -60, c: e, pair, late: 0.2 }); }    // one high and near, one low and far
    else if (way === 3) { launch(a, 0, { up: u, to: 20, depth: 40, c, pair }); launch(b, 1, { up: u, to: -20, depth: 40, c, pair }); }                          // they meet in the middle
    else { launch(a, s, { up: u + 5, to: s ? -90 : 90, depth: 120, c, pair }); launch(b, s, { up: u + 5, to: s ? -40 : 40, depth: 120, c: e, pair, late: 0.35 }); }
  }
  /** the disc bursts into its colour */
  function pop(d, big = 1) {
    const p = V1.copy(d.h.p), c = d.gold ? [1.0, 0.72, 0.22] : POWDER[d.c], w = c.map((x) => x * 0.62 + 0.05);
    d.on = false;
    const v = vec(d.v0.x, d.v0.y - AIR * d.t, d.v0.z);
    for (let i = 0; i < 17 * big; i++) { const a = k.R() * TAU, y = k.R() * 2 - 1, r = Math.sqrt(1 - y * y), s = (6 + k.R() * 15) * big; fx.blow(p.x, p.y, p.z, Math.cos(a) * r * s + v.x * 0.35, y * s + v.y * 0.3, Math.sin(a) * r * s, 2.6 * big, 7.5 * big, 4.2 + k.R() * 2, w, { heat: -0.35, alpha: 0.95, drag: 1.9, fall: 0.5 }); }
    toys.burst('shard', p, 22, { a: d.gold ? GOLD : hex('#e8d9bd'), b: c, m: d.gold ? MAT.GOLD : MAT.CLAY, speed: 17, v: v.multiplyScalar(0.7), size: 1.5, r: 3, life: 5 });
    toys.ring(p, 3, 34 * big, c.map((x) => x * 0.7), 1.1);
    fx.flash(p.x, p.y, p.z, 60, c.map((x) => x * 5));
  }
  return {
    targets: [...discs.map((d) => d.t_), golden.t_], hint: 'pair', close: 150, slow: 0.5,
    gold: { target: golden.t_, stay: 15, show() { launch(golden, k.R() < 0.5 ? 0 : 1, { up: 57, to: k.R() * 40 - 20, depth: 60 }); }, hide(now) { if (now) golden.on = false; } },
    stage: { at: vec(0, 440, -640), r: 330 }, frame: [[0, 0.5], [3, 0.5]], wind: (w) => 2.0 + Math.sin(w * 0.17 + 1) * 1.4,
    spot: () => vec(0, 470, -640),
    poster: [{ from: [20, 446, -210], look: [-10, 506, -690], fov: 60, sway: 20 }, { from: [40, 440, -230], look: [10, 500, -690], fov: 48, sway: 26 }],
    begin() { for (const d of all) { d.on = false; } n = 0; wait = 0.6; for (const L of LAUNCH) L.t = 9; },
    aim() { for (const d of all) { const t = d.t_; t.on = d.on && d.t > 0.7 && d.h.p.y > place.ground(d.h.p.x, d.h.p.z) + 40; if (!d.on) continue; fly(d, d.t, t.pos); t.vel.set(d.v0.x, d.v0.y - AIR * d.t, d.v0.z); if (!d.gold) t.rank = 1 + (d.t < 2 ? 0.2 : 0) - d.t * 0.02; } },
    step(w) {
      // the next pair as soon as the air is nearly empty, sooner and sooner. Nobody shoots yet: they fly all the same
      if (k.st.phase !== 'over' && w > 0) { wait -= w; const up = discs.reduce((m, d) => m + (d.on ? 1 : 0), 0); if (wait < 0 && up < 4 || up === 0 && wait < 3) { pull(); wait = 5.4 - 1.5 * k.gone; } }
      for (const L of LAUNCH) { L.t += w; const a = L.t < 0.16 ? 1.5 - 2.7 * sstep(0, 0.16, L.t) : -1.2 + 2.7 * sstep(0.5, 2.2, L.t); L.arm.q.setFromAxisAngle(ZAX, a * L.s); }
      for (const d of all) {
        d.h.on = d.on && d.t >= 0;
        if (!d.on) continue;
        const was = d.t; d.t += w;
        if (d.t < 0) continue;
        if (was < 0 || was === 0 && w > 0) { const L = LAUNCH[d.from ?? 0]; L.t = 0; for (let i = 0; i < 6; i++) fx.blow(L.at.x, L.at.y - 14, L.at.z, (k.R() - 0.5) * 12, 2 + k.R() * 4, (k.R() - 0.5) * 12, 3, 5, 2.2, [0.42, 0.29, 0.18], { heat: -0.8, alpha: 0.5, drag: 1.4 }); if (k.S.cam !== 'attract') G.play('range-throw', { volume: 0.4, pan: G.pan(L.at), delay: G.later(L.at) * 0.5 }); }
        fly(d, d.t, d.h.p);
        d.h.q.setFromAxisAngle(ZAX, d.tilt + 0.5 * Math.sin(d.t * 0.9) - d.v0.x * 0.006).multiply(Q1.setFromAxisAngle(XAX, 0.72)).multiply(Q1.setFromAxisAngle(YUP, d.t * 7));
        if ((d.smoke -= w) < 0 && w > 0) { d.smoke = 0.085; const c = d.gold ? [0.9, 0.62, 0.2] : POWDER[d.c].map((x) => x * 0.6 + 0.05); fx.blow(d.h.p.x, d.h.p.y, d.h.p.z, d.v0.x * 0.06, 0, 0, 3.0, 2.0, 2.8, c, { heat: -0.4, alpha: 0.75, drag: 1.6 }); if (d.gold) toys.star(d.h.p.x, d.h.p.y, d.h.p.z, k.R() * 8 - 4, k.R() * 8, k.R() * 8 - 4, [2.6, 1.7, 0.4], 0.9, 0.35, 6); }
        // nobody hit it: it breaks on the rock, and its colour stays there as a small cloud
        if (d.t > 2 && d.h.p.y < place.ground(d.h.p.x, d.h.p.z) + 2) { const c = d.gold ? [0.9, 0.62, 0.2] : POWDER[d.c].map((x) => x * 0.55 + 0.05); d.on = false; for (let i = 0; i < 6; i++) fx.blow(d.h.p.x, d.h.p.y + 1, d.h.p.z, (k.R() - 0.5) * 9, 2 + k.R() * 4, (k.R() - 0.5) * 9, 2.4, 4, 3, c, { heat: -0.4, alpha: 0.8, drag: 1.5 }); toys.burst('shard', d.h.p, 8, { a: hex('#e8d9bd'), b: c, speed: 7, size: 1.3 }); }
      }
    },
    hit(t) {
      const d = t.d; pop(d, d.gold ? 1.5 : 1);
      if (d.gold) return toys.peony(d.h.p, [3.2, 2.1, 0.5], { n: 170, speed: 40, life: 2.2, w: 0.55, g: 7 });
      if (d.pair && --d.pair.left === 0) { k.bonus('double', 150); toys.ring(d.h.p, 6, 90, [1.1, 0.8, 0.35], 1.4); toys.peony(d.h.p, POWDER[d.c].map((x) => 0.3 + x * 2.6), { n: 80, speed: 44, life: 1.6, w: 0.5, second: [2.6, 2.0, 1.0] }); }
    },
    /** a last bunch of flowers around the place of the last hit */
    finale(p) { discs.forEach((d, i) => { if (i > 7) return; d.on = false; const a = i / 8 * TAU, q = d.fin = vec(p.x + Math.cos(a) * (18 + i * 4), p.y + Math.sin(a) * (14 + i * 3) + 4, p.z + (i % 3 - 1) * 20); k.after(0.12 + i * 0.17, () => { d.c = i % 6; d.v0.set(0, 0, 0); d.p0.copy(q); d.t = 0; d.h.p.copy(q); pop(d, 1.1); G.play('range-disc', { volume: 0.4, rate: 0.9 + i * 0.05, pan: G.pan(q) }); }); }); },
    idle(dt) { for (const d of discs) if (d.on && d.t > 2.8 && d.h.p.y > 455 && k.R() < dt * 0.9) pop(d); },
  };
});
