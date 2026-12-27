// The range in the ice gorge. t03 Morning bells: eight bells of ice hang under the glacier; the one that glows is next, and a tune comes out of it. t04 Night of lanterns: paper lanterns rise out of the dark; one that bursts lights its neighbours.
import * as THREE from 'three';
import { GOLD, TAU, clamp, createRange, hex, sstep } from './range.js';
import { MAT, Shape, at } from './range-toys.js';
import { createTower } from './tower.js';
import { POWDER } from './snow.js';

/** a bell, one metre in radius at its lip, hanging from 0 downwards */
export const bellShape = (mat = MAT.ICE) => {
  const s = new Shape();
  s.turn([[1.02, -2.16], [1.0, -2.05], [0.90, -1.86], [0.72, -1.50], [0.60, -1.10], [0.54, -0.72], [0.46, -0.44], [0.30, -0.27], [0.10, -0.20], [0, -0.19]], { n: 28, mat, tint: (u, v) => v > 0.20 && v < 0.24 || v > 0.62 && v < 0.65 ? 1 : 0 });
  s.turn([[0, -0.32], [0.24, -0.38], [0.42, -0.62], [0.52, -1.10], [0.64, -1.50], [0.84, -1.90], [1.02, -2.16]], { n: 24, steps: 2, mat, shade: (u, v) => 0.35 + 0.4 * v });
  for (const a of [0, 1]) s.bar([[-0.22 + 0.44 * a, -0.24, 0], [-0.16 + 0.32 * a, 0.06, 0], [0, 0.18, 0]], 0.055, { n: 6, steps: 3, mat: MAT.IRON });
  return s.bar([[0, -0.4, 0], [0, -1.75, 0]], 0.05, { n: 5, steps: 1, mat: MAT.IRON }).turn([[0, -2.06], [0.17, -1.98], [0.21, -1.84], [0.13, -1.70], [0, -1.66]], { n: 12, mat: MAT.IRON });
};

// ================================================================ t03. Notes in half tones over the lowest; the tunes are ours, five notes to the octave, so nothing can sound wrong
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16], TUNES = [[0, 2, 3, 4], [5, 4, 3, 2], [3, 4, 5, 7, 6], [5, 3, 4, 2, 1], [0, 3, 5, 4, 7, 5], [7, 6, 5, 3, 4, 5]], TINT = ['#3fb7ff', '#4aa0ff', '#6f8cff', '#a07cff', '#d977f0', '#ff7fb4', '#ff9a72', '#ffc24d'].map((h) => hex(h));
export const createT03 = (G, { ice, eye }) => createRange(G, (k) => {
  const { toys, fx, vec, place, own } = k, { roadAt } = place, tower = createTower(G, own, { ice, eye }), V1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1);
  const under = (s) => { const u = ice.js.under, i = clamp(Math.round((s - u.s0) / u.step), 0, u.y.length - 1); return u.y[i]; }, rate = (i) => 2 ** (NOTES[i] / 12);
  toys.kind('bell', bellShape(), 9);
  const bells = NOTES.map((_, i) => {
    const s = 444 + i * 27.5, top = roadAt(s, -7.5, under(s) + 5, vec()), r = (7.4 - i * 0.30) * (G.core.view.tall ? 1.24 : 1), L = 15 + 7 * Math.sin(i * 0.9 + 0.4), o = { i, top, r, L, hang: vec(), ring: 9, amp: 0.05, ph: i * 1.3, w: Math.sqrt(9.81 / (L + r)), glow: 0, want: 0, h: toys.add('bell', { a: hex('#c4ecff'), b: TINT[i].map((x) => x * 1.2), s: r }) };
    toys.line(top, o.hang, { r: 0.12, col: [0.10, 0.12, 0.15] });
    o.yaw = Math.atan2(k.EP.x - top.x, k.EP.z - top.z);
    o.t = k.target({ kind: 'bell', o, r: r * 1.12, view: r * 4.4, worth: 90 + i * 8, sound: 'bell', rate: rate(i) * 0.75, guard: () => now() !== i, follow: (T, out) => mid(o, k.st.w + T, out) });
    return o;
  });
  const lean = (o, w) => o.amp * Math.sin(o.w * w + o.ph), hung = (o, w, out) => { const a = lean(o, w); return out.set(Math.sin(a) * o.L, -Math.cos(a) * o.L, 0).applyAxisAngle(YUP, o.yaw).add(o.top); }, mid = (o, w, out) => { hung(o, w, out); out.y -= o.r * 1.15; return out; };
  let tune = 0, note = 0, play = 0, playT = 0, callT = 0;
  const phone = () => G.core.view.tall;      // small screen: the bell to hit also sends out rings, and the others show their colour
  const now = () => play > 0 ? -1 : TUNES[tune % TUNES.length][note];
  // the golden bell comes down on a long chain in front of the glacier
  const gtop = roadAt(566, -34, 560, vec()), ghang = vec(), gh = toys.add('bell', { on: false, mat: MAT.GOLD, a: GOLD, b: GOLD, s: 3.2, glow: 1 }), gl = toys.line(gtop, ghang, { r: 0.1, on: false });
  const goldAt = (t, out) => out.set(gtop.x + Math.sin(t * 1.1) * 26, 452 - 74 * sstep(0, 1.6, t) + 90 * sstep(6.6, 8.2, t), gtop.z + 4);
  const gold = { t: 0, on: false, stay: 8, target: k.target({ r: 3.6, view: 15, rank: 0, sound: 'bell', rate: 2.2, follow: (T, out) => { goldAt(gold.t + T, out); out.y -= 3.6; return out; } }), show() { this.on = true; this.t = 0; }, hide() { this.on = false; } };

  function strike(o, loud = 0.6, big = 1) {
    o.ring = 0; o.amp = Math.min(0.42, o.amp + 0.22 * big); o.h.flash = 1.2;
    const c = TINT[o.i], p = mid(o, k.st.w, V1);
    toys.ring(p, o.r, o.r * (5 + 3 * big), c.map((x) => x * 0.9), 1.5, { thick: 0.04 });
    fx.flash(p.x, p.y, p.z + 8, 54, c.map((x) => x * 2.4));
    for (let i = 0; i < 14 * big; i++) toys.star(p.x + (k.R() - 0.5) * o.r, p.y - o.r * 0.6, p.z + (k.R() - 0.5) * o.r, (k.R() - 0.5) * 9, 3 - k.R() * 9, (k.R() - 0.5) * 9, c.map((x) => 0.4 + x * 2.4), 0.9 + k.R(), 0.28, 5);
    // fine snow trickles from the edge of the ice above it
    for (let i = 0; i < 4; i++) fx.blow(o.top.x + (k.R() - 0.5) * 9, o.top.y - k.R() * 5, o.top.z + 3, 0, -4 - k.R() * 4, 1, 1.8, 2.6, 2.6, POWDER, { heat: -0.7, alpha: 0.6, fall: 1.5, drag: 0.7 });
    if (loud) G.play('bell', { volume: loud, rate: rate(o.i) * 0.75, delay: Math.min(0.5, G.later(p) * 0.3), pan: G.pan(p) });
  }
  return {
    targets: [...bells.map((o) => o.t), gold.target], gold, hint: 'tune', close: 95, slow: 0.7,
    stage: { at: roadAt(545, -6, 425, vec()), r: 150 }, frame: [[9, -3.4], [8, -2.6]], wind: (w) => 1.2 + Math.sin(w * 0.19 + 2) * 1.0,
    poster: [{ from: [16, 408, -395], look: [96, 436, -640], fov: 60, sway: 10 }, { from: [-30, 412, -330], look: [92, 440, -640], fov: 46, sway: 16 }],
    begin() { tune = note = play = 0; playT = 0; tower.reset(); for (const o of bells) Object.assign(o, { ring: 9, amp: 0.05, ph: o.i * 1.3 + k.R(), glow: 0 }); },
    aim() {
      const n = now();
      for (const o of bells) { const t = o.t; t.on = true; t.hidden = o.i !== n; t.rank = o.i === n ? 1 : 3; mid(o, k.st.w, t.pos); mid(o, k.st.w + 0.05, t.vel).sub(t.pos).multiplyScalar(20); }
      const g = gold.target; g.on = gold.on && gold.t > 0.6 && gold.t < 7.4; goldAt(gold.t, g.pos); g.pos.y -= 3.6; goldAt(gold.t + 0.05, g.vel); g.vel.y -= 3.6; g.vel.sub(g.pos).multiplyScalar(20);
    },
    step(w) {
      const n = now(), T = TUNES[tune % TUNES.length], next = play > 0 ? -1 : T[note + 1] ?? -1, beat = 0.72 + 0.28 * Math.sin(k.st.w * 6);
      // the tune is complete: it plays itself once more, quickly, and the light runs with it
      if (play > 0 && (playT -= w) < 0) { const i = T.length - play; strike(bells[T[i]], 0.5, 0.5); playT = 0.21; if (--play === 0) { tune++; note = 0; } }
      for (const o of bells) {
        o.ring += w; o.amp = 0.05 + (o.amp - 0.05) * Math.exp(-0.45 * w) ;
        o.want = o.i === n ? 1.5 * beat : o.i === next ? 0.46 : phone() ? 0.26 : 0.12;
        o.glow += (o.want + 2.2 * Math.exp(-o.ring * 2.0) - o.glow) * (1 - Math.exp(-9 * w));
        hung(o, k.st.w, o.hang); o.h.p.copy(o.hang);
        o.h.q.setFromAxisAngle(YUP, o.yaw).multiply(Q2.setFromAxisAngle(ZAX, lean(o, k.st.w) * 1.3));
        o.h.glow = o.glow; const c = TINT[o.i], m = clamp(o.glow * 0.9, 0, 1); o.h.a = [0.52 + (c[0] - 0.52) * m, 0.82 + (c[1] - 0.82) * m, 1.0 + (c[2] - 1.0) * m];
        o.h.flash *= Math.exp(-4 * w);
      }
      if (phone() && n >= 0 && (callT -= w) < 0) { callT = 1.2; const o = bells[n]; toys.ring(mid(o, k.st.w, V1), o.r * 1.1, o.r * 3.4, TINT[n].map((x) => x * 0.8), 1.0, { thick: 0.07 }); }
      gold.t += w; gh.on = gl.on = gold.on;
      if (gold.on) { goldAt(gold.t, gh.p); ghang.copy(gh.p); gh.q.setFromAxisAngle(YUP, gold.t * 0.8).multiply(Q1.setFromAxisAngle(ZAX, 0.16 * Math.sin(gold.t * 3))); if (gold.t > 8.3) gold.on = false; }
      tower.step(w);
    },
    hit(t) {
      if (t.gold) { const p = gold.target.pos; gold.on = false; toys.peony(p, [3.2, 2.1, 0.5], { n: 150, speed: 34, life: 2.2, w: 0.5 }); toys.burst('shard', p, 26, { a: GOLD, m: MAT.GOLD, speed: 18, size: 1.1 }); k.cheer(p, GOLD, 1.3); return; }
      strike(t.o, 0);
      if (++note >= TUNES[tune % TUNES.length].length) { play = note; playT = 0.55; k.bonus('tune', 60 * note); }
    },
    /** the wrong one: it sounds, but the row is over */
    blocked(t) { if (t.o) strike(t.o, 0.35, 0.3); },
    finale() { [0, 1, 2, 3, 4, 5, 6, 7, 5, 6, 7].forEach((i, n) => k.after(n * 0.13, () => strike(bells[i], 0.5, n > 7 ? 1.6 : 0.8))); },
    idle(dt) { if ((playT -= dt) < 0) { playT = 0.75; strike(bells[TUNES[tune % 6][note % TUNES[tune % 6].length]], 0, 0.5); if (++note >= TUNES[tune % 6].length) { note = 0; tune++; playT = 1.8; } } },
    lamps(glow) { tower.aim(); const n = now(); for (const o of bells) if (o.glow > 0.12) { const c = TINT[o.i], g = Math.min(o.glow, 2.6) * (o.i === n ? 1.7 : 0.7); glow(mid(o, k.st.w, V1), o.r * (o.i === n ? 4.6 : 3.0), c[0] * g, c[1] * g, c[2] * g, 5); } },
    look() { tower.look(0.5); },
    dispose() { tower.dispose(); },
  };
});

// ================================================================ t04
/** a paper lantern, one metre in radius: ribs, two rings of wood, a tassel. kind: round, tall or a drop */
const lanternShape = (kind) => {
  const s = new Shape(), line = [[[0.36, -0.86], [0.70, -0.68], [0.95, -0.30], [1.0, 0.05], [0.92, 0.38], [0.66, 0.70], [0.34, 0.86]], [[0.48, -1.35], [0.66, -1.20], [0.74, -0.7], [0.76, 0], [0.74, 0.7], [0.66, 1.20], [0.48, 1.35]], [[0.22, -1.10], [0.52, -0.86], [0.90, -0.30], [1.0, 0.16], [0.86, 0.60], [0.50, 0.90], [0.26, 1.0]]][kind], lo = line[0], hi = line.at(-1), y = (v) => v;
  s.turn(line, { n: 24, steps: 4, mat: MAT.PAPER, lobes: kind === 1 ? 6 : 8, deep: 0.05, tint: (u, v) => { const a = (u * 4) % 1 - 0.5, b = (v - 0.5) * 1.5; return a * a * 5 + b * b < 0.16 && a * a * 5 + b * b > 0.07 ? 1 : 0; } });
  for (const [r, h] of [lo, hi]) s.turn([[r + 0.02, h - 0.05], [r + 0.06, h], [r + 0.02, h + 0.05]], { n: 16, steps: 1, mat: MAT.WOOD });
  s.turn([[0, lo[1] + 0.05], [0.12, lo[1] + 0.12], [0.13, lo[1] + 0.26], [0.05, lo[1] + 0.42], [0, lo[1] + 0.46]], { n: 8, mat: MAT.LIGHT });
  for (let i = 0; i < 3; i++) s.grid(1, 4, (u, v) => { const a = i * 2.1; return [Math.cos(a) * 0.07 + (u - 0.5) * 0.09, lo[1] - 0.05 - v * 0.85, Math.sin(a) * 0.07]; }, { closed: false, mat: MAT.SILK, tint: 1, sway: (u, v) => v * 0.25 });
  return s.bar([[-lo[0], lo[1], 0], [lo[0], lo[1], 0]], 0.03, { n: 4, steps: 1, mat: MAT.WOOD });
};
const PAPER = ['#ff4a2e', '#ff8a24', '#ffc044', '#ff5f8f', '#38c6b4', '#8b6bff'].map((h) => hex(h)), NEAR = 52;
export const createT04 = (G) => createRange(G, (k) => {
  const { toys, fx, vec } = k, Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1), V1 = vec(), MAXN = 36;
  for (let i = 0; i < 3; i++) toys.kind('lantern' + i, lanternShape(i), 16, { shadow: false });
  const all = Array.from({ length: MAXN }, (_, i) => { const h = toys.add('lantern' + i % 3, { on: false, b: hex('#2a1408'), glow: 2 }), o = { i, h, on: false, c: 0, t: 0, x: 0, y: 0, z: 0, up: 6, ph: 0, fuse: -1, top: 560, r: 3.6 }; o.t_ = k.target({ kind: 'lantern', o, r: 3.7, view: 27, worth: 80, sound: 'range-lantern', follow: (T, out) => where(o, o.t + T, out) }); return o; });
  const g = { h: toys.add('lantern2', { on: false, a: GOLD, b: hex('#8a2a10'), glow: 3, s: 6.4 }), on: false, t: 0, x: 0, z: 0, y: 60, up: 24, ph: 0, top: 640, r: 5, c: 2, gold: true, fuse: -1 };
  g.t_ = k.target({ o: g, r: 6.2, view: 28, rank: 0, sound: 'range-lantern', rate: 0.8, follow: (T, out) => where(g, g.t + T, out) });
  /** warm air carries it up, the wind of the gorge pushes it about */
  const where = (o, t, out) => out.set(o.x + Math.sin(t * 0.42 + o.ph) * 9 + t * 0.9, o.y + o.up * t, o.z + Math.cos(t * 0.35 + o.ph * 1.7) * 7);
  let wait = 0, n = 0, chain = 0;
  function rise(x, z, y, up, c, ph) { const o = all.find((q) => !q.on); if (!o) return null; Object.assign(o, { on: true, x, z, y, up, c, ph, t: 0, fuse: -1, top: 545 + k.R() * 50 }); o.r = 4.3 + k.R() * 1.3; o.h.s = o.r; o.h.a = PAPER[c]; o.t_.r = o.r * 1.05; return o; }
  /** a group that rises together: a ring, a flight of stairs, a bunch, or one alone */
  function group(y0 = 150) {
    const way = n++ % 5, x = -96 + k.R() * 150 - 30, z = -400 - k.R() * 130, c = Math.floor(k.R() * 6), up = 9.5 + k.R() * 3.5 + k.gone * 4 /* slow enough for keys and a trackpad */, m = [6, 5, 4, 1, 7][way];
    for (let i = 0; i < m; i++) { const a = i / m * TAU, d = [[Math.cos(a) * 30, Math.sin(a) * 26], [i * 30 - 60, i * 22 - 44], [(k.R() - 0.5) * 50, (k.R() - 0.5) * 44], [0, 0], [Math.sin(a) * 36 * (1 + 0.3 * Math.cos(a)), Math.cos(a) * 34]][way]; rise(x + d[0], z + (k.R() - 0.5) * 16, y0 + d[1], up, i % 3 === 2 ? (c + 1) % 6 : c, x * 0.1 + i * 0.12); }
  }
  /** it bursts, and whoever hangs near catches fire a moment later */
  function burst(o, first) {
    const p = V1.copy(o.h.p), c = o.gold ? GOLD : PAPER[o.c], hot = c.map((x) => 0.25 + x * 3.0);
    o.on = false; o.fuse = -1;
    toys.peony(p, hot, { n: o.gold ? 190 : 74, speed: o.gold ? 46 : 27 + k.R() * 10, life: o.gold ? 2.6 : 1.9, w: 0.42, g: 4.5, second: [2.8, 2.2, 1.2] });
    toys.burst('scrap', p, 7, { a: c, m: MAT.PAPER, speed: 9, size: 1.5, life: 3.4, glow: 0.9 });
    toys.ring(p, 2, 24, c.map((x) => x * 0.7), 0.8);
    fx.flash(p.x, p.y, p.z, 150, c.map((x) => x * 7));
    for (let i = 0; i < 3; i++) fx.blow(p.x, p.y, p.z, (k.R() - 0.5) * 5, 2, (k.R() - 0.5) * 5, 3, 5, 3, [0.20, 0.20, 0.25], { alpha: 0.35, heat: -0.5, drag: 1.5 });
    if (!first) { if (k.running) { chain++; k.bonus('spark', Math.round(40 * k.times / 5) * 5); } G.play('range-lantern', { volume: 0.42, rate: 0.9 + k.R() * 0.4, pan: G.pan(p) }); }
    for (const q of all) if (q.on && q.fuse < 0) { const d = q.h.p.distanceTo(p); if (d < NEAR) q.fuse = 0.22 + d / 110; }
  }
  return {
    targets: [...all.map((o) => o.t_), g.t_], hint: 'spark', close: 150, slow: 0.6, low: 452,
    gold: { target: g.t_, stay: 10, show() { Object.assign(g, { on: true, t: 0, x: -30 + k.R() * 60 - 20, z: -430, y: 230 }); }, hide(now) { if (now) g.on = false; } },
    stage: { at: vec(-30, 380, -470), r: 230 }, spot: () => vec(-30, 440, -470), frame: [[-4, -4], [-3, -3]], wind: (w) => 0.9 + Math.sin(w * 0.15) * 0.7,
    poster: [{ from: [30, 440, -120], look: [-36, 430, -470], fov: 62, sway: 14 }, { from: [50, 446, -110], look: [-24, 436, -470], fov: 50, sway: 20 }],
    begin() { for (const o of all) o.on = false; g.on = false; n = Math.floor(k.R() * 5); wait = 2.6; chain = 0; for (let i = 0; i < 5; i++) group(170 + i * 62); },
    aim() { for (const o of [...all, g]) { const t = o.t_; t.on = o.on && o.fuse < 0 && o.h.p.y > 250; if (!t.on) continue; where(o, o.t, t.pos); where(o, o.t + 0.05, t.vel).sub(t.pos).multiplyScalar(20); if (!o.gold) { let m = 0; for (const q of all) if (q !== o && q.on && q.h.p.distanceToSquared(o.h.p) < NEAR * NEAR) m++; t.rank = 1.4 - m * 0.09 + Math.max(0, 330 - o.h.p.y) * 0.004; } } },
    step(w) {
      if (k.st.phase !== 'over' && w > 0 && (wait -= w) < 0) { wait = 3.6 - k.gone * 0.9; group(); }
      for (const o of [...all, g]) {
        o.h.on = o.on; if (!o.on) continue;
        o.t += w; where(o, o.t, o.h.p);
        const out = sstep(o.top - 60, o.top, o.h.p.y);        // high up the flame dies
        o.h.glow = (o.gold ? 3.4 : 2.5) * (1 - 0.9 * out) * (o.fuse > 0 ? 1.8 + Math.sin(o.t * 50) * 0.5 : 1); o.h.show = 1 - out * 0.98;
        o.h.q.setFromAxisAngle(YUP, o.t * 0.3 + o.ph).multiply(Q1.setFromAxisAngle(ZAX, 0.10 * Math.sin(o.t * 1.1 + o.ph)));
        if (o.gold && w > 0) toys.star(o.h.p.x, o.h.p.y - 5, o.h.p.z, (k.R() - 0.5) * 6, -4, (k.R() - 0.5) * 6, [2.4, 1.6, 0.4], 1.1, 0.3, 3);
        if (o.fuse > 0 && (o.fuse -= w) <= 0) burst(o, false);
        else if (o.h.p.y > o.top) o.on = false;
      }
    },
    hit(t) { chain = 0; burst(t.o, true); },
    /** the whole sky at once */
    finale(p) { all.filter((o) => o.on).slice(0, 10).forEach((o, i) => k.after(0.25 + i * 0.16, () => { if (o.on) burst(o, false); })); for (let i = 0; i < 9; i++) k.after(0.1 + i * 0.22, () => { const a = i * 2.4, q = vec(p.x + Math.cos(a) * (26 + i * 5), p.y + Math.sin(a) * 26 + 12, p.z + (i % 3 - 1) * 26), c = PAPER[i % 6]; toys.peony(q, c.map((x) => 0.3 + x * 3.2), { n: 95, speed: 36, life: 2.3, w: 0.5, g: 4.5, second: [2.8, 2.2, 1.2] }); toys.ring(q, 2, 30, c.map((x) => x * 0.7), 0.9); fx.flash(q.x, q.y, q.z, 170, c.map((x) => x * 7)); G.play('range-lantern', { volume: 0.4, rate: 0.75 + i * 0.05, pan: G.pan(q) }); }); },
    idle(dt) { const o = all[Math.floor(k.R() * MAXN)]; if (o.on && o.h.p.y > 380 && k.R() < dt * 9) burst(o, true); },
    lamps(glow) { for (const o of [...all, g]) if (o.on) { const c = o.gold ? GOLD : PAPER[o.c], b = o.h.glow * (o.gold ? 0.5 : 0.30) * (0.9 + 0.1 * Math.sin(o.t * 11 + o.ph * 9)); glow(o.h.p, o.r * 2.7, c[0] * b, c[1] * b * 0.9, c[2] * b * 0.8, 4); } },
  };
});
