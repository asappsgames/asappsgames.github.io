// The range in the storm fjord. t05 Glass on the swell: glowing glass floats ride on the waves; the far ones show only while a wave lifts them. t06 Storm flares: flares hang under parachutes over the black water; the brighter one still burns, the more it is worth.
import * as THREE from 'three';
import { GOLD, TAU, clamp, createRange, hex, sstep } from './range.js';
import { MAT, Shape, at } from './range-toys.js';
import { createFjordKit } from './fjord-kit.js';
import { SEA } from './fjord-sea.js';

/** a blown ball of glass in a net of rope, with a knot on top; one metre in radius */
const floatShape = () => {
  const s = new Shape().grid(28, 16, (u, v) => { const a = u * TAU, b = (v - 0.5) * Math.PI, r = Math.cos(b); return [Math.cos(a) * r, Math.sin(b), Math.sin(a) * r]; }, { mat: MAT.GLASS });
  const on = (a, b, r = 1.03) => [Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, Math.sin(a) * Math.cos(b) * r];
  for (let i = 0; i < 6; i++) for (const d of [-1, 1]) { const p = []; for (let j = 0; j <= 6; j++) p.push(on(i / 6 * TAU + d * j * 0.26, -1.45 + j * 0.483)); s.bar(p, 0.032, { n: 4, steps: 2, mat: MAT.WOOD }); }
  s.turn([[0.30, 0.92], [0.34, 1.0], [0.20, 1.10], [0.10, 1.12]], { n: 12, steps: 2, mat: MAT.WOOD });
  return s.bar([[0, 1.05, 0], [0.16, 1.34, 0], [0, 1.52, 0], [-0.16, 1.34, 0], [0, 1.08, 0]], 0.05, { n: 5, steps: 3, mat: MAT.WOOD });
};
const SEAGLASS = ['#2fe0c0', '#4fb8ff', '#ffb23a', '#b07cff', '#7dff9a', '#ff6f8f'].map((h) => hex(h));
/** what both trials need of the storm: its waves, its lightning, its gulls */
const storm = (k) => { const { place, G } = k, kit = createFjordKit(G, k.own), { swell } = place; return { kit, swell, begin() { swell.t = k.S.w; for (const r of swell.rings) r.set(0, 0, 0, 0); kit.clear(); place.rags(7); place.mist = 0; place.dawn = 0; place.storm.S.auto = true; place.storm.wet = 0.7; }, step(w) { swell.t = k.S.w; kit.step(w); } }; };

// ================================================================ t05
// x, z: near ones ride in full view, far ones hide in the troughs
const PLACES = [[-70, -420], [36, -452], [104, -540], [-34, -590], [-128, -640], [70, -690], [-58, -772], [22, -850], [118, -880], [-108, -930], [-14, -1010], [58, -560], [-96, -520]];
export const createT05 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place } = k, sea = storm(k), { swell, kit } = sea, V1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), L = { x: 0, z: 0 };
  toys.kind('float', floatShape(), 13);
  const make = (gold) => ({ gold, h: toys.add('float', { on: false, b: hex('#4a3a28'), seed: k.R() }), on: false, t: 0, x: 0, z: 0, r: 4, c: 0, dive: 1, drift: 0, lay: 0, spot: -1, sway: 0 });
  const floats = Array.from({ length: 9 }, () => make(false)), g = make(true), all = [...floats, g];
  g.h.mat = -1; g.h.a = GOLD; g.r = 4.2; g.h.s = 4.2;
  /** a float is heavy: it rides a little lower than the wave, and comes up from below when it is new */
  const y = (o, T = 0) => SEA + swell.at(o.x + (o.gold ? 13 * T : 0), o.z, swell.t + T) + o.r * 0.28 - o.r * 3.2 * o.dive;
  for (const o of all) {
    o.t_ = k.target({ kind: 'float', o, r: 4.2, view: 25, worth: 80, rank: o.gold ? 0 : 1, sound: 'range-glass', follow: (T, out) => out.set(o.x + (o.gold ? 13 * T : 0), y(o, T), o.z),
      guard: (T) => swell.hides(V1.set(o.x, y(o, T), o.z), k.EP, T, o.r * 0.5), wait: (T) => swell.hides(V1.set(o.x, y(o, T), o.z), k.EP, T, o.r * 0.2) });
  }
  let next = 0;
  function appear(o, slow = true) {
    const used = new Set(floats.filter((q) => q.on).map((q) => q.spot)), free = PLACES.map((_, i) => i).filter((i) => !used.has(i)), i = free[Math.floor(k.R() * free.length)], [x, z] = PLACES[i];
    Object.assign(o, { on: true, spot: i, x: x + (k.R() - 0.5) * 22, z: z + (k.R() - 0.5) * 24, r: 3.7 + k.R() * 1.2 + clamp((-z - 600) / 500, 0, 1) * 1.6, c: Math.floor(k.R() * 6), dive: slow ? 1 : 0, t: 0, lay: k.R() * TAU });
    o.h.s = o.r; o.h.a = SEAGLASS[o.c]; o.t_.r = o.r * 0.95; o.t_.worth = 80 + Math.round(clamp((-o.z - 640) / 300, 0, 1) * 50);
  }
  /** it breaks: glass, spray, and its light runs out over the water */
  function smash(o, big = 1) {
    const c = o.gold ? GOLD : SEAGLASS[o.c], p = o.h.p; o.on = false; o.h.on = false; o.lost = 0;
    toys.burst('shard', p, 26, { a: c, m: MAT.GLASS, speed: 19 * big, size: 1.5, r: o.r * 0.6, glow: 0.9, life: 3.2, up: 0.7 });
    toys.peony(p, c.map((x) => 0.3 + x * 2.8), { n: 46 * big, speed: 20 * big, life: 1.4, w: 0.34, g: 9, second: [2.2, 2.4, 2.4] });
    toys.ring(p, 3, 36 * big, c.map((x) => x * 0.8), 1.1);
    fx.flash(p.x, p.y + 4, p.z, 90, c.map((x) => x * 7));
    place.splash(V1.copy(p), 1.5 * big);
    glows.push({ p: vec(p.x, SEA + 1, p.z), t: 0, c, k: big });
  }
  const glows = [];
  return {
    targets: all.map((o) => o.t_), hint: 'lift', close: 80, slow: 0.6,
    gold: { target: g.t_, stay: 10, show() { Object.assign(g, { on: true, t: 0, dive: 1, x: -92, z: -500 - k.R() * 60 }); }, hide(now) { if (now) g.on = false; else g.sink = true; } },
    stage: { at: vec(0, SEA + 6, -660), r: 240 }, spot: () => vec(0, SEA + 12, -520), frame: [[0, -7.5], [2, -6]], wind: (w) => 2.8 + Math.sin(w * 0.21 + 0.4) * 1.4 + Math.sin(w * 0.53) * 0.4,
    poster: [{ from: [-6, 392, -330], look: [6, 382, -620], fov: 60, sway: 12 }, { from: [20, 388, -350], look: [0, 380, -640], fov: 46, sway: 18 }],
    begin() { sea.begin(); glows.length = 0; g.on = false; g.sink = false; next = 0; for (const o of floats) o.on = false; for (const o of floats) appear(o, false); },
    aim() { for (const o of all) { const t = o.t_; t.on = o.on && o.dive < 0.25; if (!t.on) continue; t.pos.copy(o.h.p); t.follow(0.05, t.vel).sub(t.pos).multiplyScalar(20); const hid = t.wait(0.1); if (!o.gold) t.rank = (hid ? 1.7 : 1) - clamp((-o.z - 500) / 2500, 0, 0.2); } },
    step(w) {
      sea.step(w);
      for (const o of all) {
        if (!o.on) { o.lost = (o.lost ?? 9) + w; if (!o.gold && o.lost > 1.6 && k.st.phase !== 'over') appear(o); o.h.on = false; continue; }
        o.t += w; o.dive = o.sink ? Math.min(1, o.dive + w * 0.7) : Math.max(0, o.dive - w * 0.75);
        if (o.sink && o.dive >= 1) { o.on = o.sink = false; continue; }
        if (o.gold) o.x += 13 * w;
        swell.lean(o.x, o.z, L); o.h.on = true; o.h.p.set(o.x, y(o), o.z);
        o.h.q.setFromUnitVectors(YUP, V1.set(-L.x * 1.3, 1, -L.z * 1.3).normalize()).multiply(Q1.setFromAxisAngle(YUP, o.lay + o.t * 0.15));
        o.h.glow = (o.gold ? 2.6 : 1.35) * (0.86 + 0.14 * Math.sin(o.t * 2.1 + o.lay)) * (1 - 0.6 * o.dive);
        if (w > 0 && (o.dive > 0.05 && o.dive < 0.9 || o.gold) && k.R() < w * 9) fx.blow(o.x + (k.R() - 0.5) * 5, SEA + swell.at(o.x, o.z), o.z + (k.R() - 0.5) * 5, 0, 2, 0, 1.2, 2.4, 1.1, [0.36, 0.42, 0.44], { heat: -0.6, alpha: 0.5, fall: 3 });
      }
      for (const q of glows) q.t += w; while (glows.length && glows[0].t > 4) glows.shift();
    },
    hit(t) { smash(t.o, t.gold ? 1.6 : 1); if (t.gold) toys.peony(t.pos, [3.2, 2.1, 0.5], { n: 150, speed: 36, life: 2.3, w: 0.5, g: 7 }); },
    blocked(t) { place.splash(V1.copy(t.aim), 1); },
    /** they all come up around the last place, and go one after the other */
    finale(p) {
      floats.forEach((o, i) => { const a = i * 2.4 + 0.6, d = 14 + i * 5.5; Object.assign(o, { on: true, t: 0, dive: 0.7, sink: false, x: p.x + Math.cos(a) * d * 1.25, z: p.z + Math.sin(a) * d + 6, c: i % 6, r: 4.2 }); o.h.s = o.r; o.h.a = SEAGLASS[o.c]; k.after(0.9 + i * 0.24, () => { smash(o, 1.35); kit.column(o.x, o.z, 0.42); G.play('range-glass', { volume: 0.4, rate: 0.8 + i * 0.06, pan: G.pan(o.h.p) }); }); });
      k.after(1.0, () => place.storm.strike({ at: [p.x * 0.5 - 180, -1500], power: 0.8 }));
    },
    idle(dt) { const o = floats[Math.floor(k.R() * 9)]; if (o.on && o.dive === 0 && k.R() < dt * 0.35) smash(o); },
    lamps() {
      for (const o of all) if (o.on && o.dive < 0.9) { const c = o.gold ? GOLD : SEAGLASS[o.c], b = o.h.glow * 0.62; kit.lamp(o.h.p, o.r * 2.6, c[0] * b, c[1] * b, c[2] * b, { power: 1.1, pull: 5 }); }
      for (const q of glows) { const f = q.k * 1.5 * (1 - q.t / 4) ** 2, s = 5 + q.t * 9; q.p.y = SEA + swell.at(q.p.x, q.p.z) + 0.6; place.sea.lamp(q.p, s, q.c[0] * f, q.c[1] * f, q.c[2] * f, 1.4); }
    },
  };
});

// ================================================================ t06
/** a parachute of twelve panels with its lines; the opening is at 0, the flare hangs 3.2 below. One metre is a fifth of the canopy */
const chuteShape = () => {
  const s = new Shape().turn([[1.0, 0], [1.02, 0.10], [0.93, 0.42], [0.70, 0.72], [0.36, 0.92], [0.10, 0.97], [0.07, 0.97]], { n: 48, steps: 3, mat: MAT.SILK, lobes: 12, deep: 0.10, sharp: 2, tint: (u) => Math.floor(u * 12) & 1, sway: (u, v) => v < 0.1 ? 0.06 : 0 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; s.bar([[Math.cos(a), 0.02, Math.sin(a)], [Math.cos(a) * 0.05, -2.0, Math.sin(a) * 0.05]], 0.012, { n: 3, steps: 1, mat: MAT.WOOD }); }
  return s;
};
const torchShape = () => new Shape().turn([[0, -1.1], [0.42, -1.05], [0.46, -0.2], [0.46, 0.7], [0.30, 0.95], [0, 1.0]], { n: 14, steps: 2, mat: MAT.IRON }).turn([[0.46, -1.08], [0.60, -1.3], [0.36, -1.9], [0, -2.5]], { n: 12, mat: MAT.LIGHT });
const FLARES = [['#ff3420', '#f4e6d0'], ['#34ff6a', '#e9e4d6'], ['#ffd23a', '#c8442c'], ['#5aa8ff', '#f4e6d0'], ['#ff5ad0', '#f0ead8']].map((a) => a.map((h) => hex(h))), BURN = 8.5;
export const createT06 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place } = k, sea = storm(k), { swell, kit } = sea, V1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1), SZ = 8.2;
  toys.kind('chute', chuteShape(), 8);
  toys.kind('torch', torchShape(), 8);
  const make = (i, gold) => ({ i, gold, c: toys.add('chute', { on: false, s: SZ }), h: toys.add('torch', { on: false, a: [1, 1, 1], s: 1.9 }), on: false, t: -1, p0: vec(), top: vec(), k: 0, ph: i * 1.7, trail: 0, heat: 0 });
  const flares = Array.from({ length: 6 }, (_, i) => make(i, false)), g = make(6, true), all = [...flares, g], UP = 1.5;   // UP: seconds of the climb
  /** how bright: full right after it opens, then less and less; it flickers before it dies */
  const bright = (o) => o.t < UP ? 0.25 : o.gold ? 1 : clamp(1 - (o.t - UP) / BURN, 0, 1) ** 0.85;
  const where = (o, t, out) => { const e = t < UP ? 1 - (1 - t / UP) ** 2.2 : 1, d = Math.max(0, t - UP); return out.set(o.p0.x + (o.top.x - o.p0.x) * e + d * (1.6 + k.S.wind * 0.5) + Math.sin(d * 0.9 + o.ph) * 5, o.p0.y + (o.top.y - o.p0.y) * e - d * 6.4 + 1.2 * Math.sin(d * 1.8), o.top.z + Math.cos(d * 0.7 + o.ph) * 4); };
  for (const o of all) o.t_ = k.target({ kind: 'flare', o, rank: o.gold ? 0 : 1, r: 3.4, view: 23, worth: 100, sound: 'range-lantern', follow: (T, out) => where(o, o.t + T, out) });
  let wait = 0, n = 0;
  function fire(o, x, top, z) { Object.assign(o, { on: true, t: 0, k: Math.floor(k.R() * 5), trail: 0, heat: 0 }); o.p0.set(x * 0.6, SEA + 1, z); o.top.set(x, top, z); const [a, b] = FLARES[o.k]; o.h.a = o.gold ? [1, 0.75, 0.3] : a; o.c.a = o.gold ? GOLD : b; o.c.b = o.gold ? hex('#fff2cc') : a.map((q) => q * 0.75); place.splash(V1.copy(o.p0), 0.8); G.play('range-throw', { volume: 0.35, rate: 1.5, pan: G.pan(o.p0), delay: 0.2 }); }
  function burst(o, big = 1) {
    const p = V1.copy(o.h.p), c = o.gold ? GOLD : FLARES[o.k][0], b = bright(o); o.on = false;
    toys.peony(p, c.map((x) => 0.3 + x * 3.4), { n: (60 + 60 * b) * big, speed: (26 + 16 * b) * big, life: 2.1, w: 0.5, g: 6, second: [3, 2.6, 2.0] });
    toys.burst('scrap', vec(o.c.p.x, o.c.p.y + 3, o.c.p.z), 12, { a: o.c.a, b: o.c.b, m: MAT.SILK, speed: 9, size: 3.2, r: 5, life: 5 });
    toys.ring(p, 3, 44 * big, c.map((x) => x * 0.8), 1.1);
    fx.flash(p.x, p.y, p.z, 260, c.map((x) => x * 11));
    for (let i = 0; i < 5; i++) fx.blow(p.x, p.y, p.z, (k.R() - 0.5) * 9, 1, (k.R() - 0.5) * 9, 3, 6, 3.4, [0.12, 0.13, 0.15], { alpha: 0.5, drag: 1.4 });
  }
  return {
    targets: all.map((o) => o.t_), hint: 'flare', close: 120, slow: 0.55, low: 440,
    gold: { target: g.t_, stay: 9, show() { fire(g, k.R() * 60 - 30, 560, -560); }, hide(now) { if (now) g.on = false; } },
    stage: { at: vec(0, 440, -600), r: 260 }, spot: () => vec(0, 470, -600), frame: [[0, 1.5], [2, 1.5]], wind: (w) => 2.6 + Math.sin(w * 0.23) * 1.5,
    poster: [{ from: [10, 404, -260], look: [-4, 474, -620], fov: 62, sway: 14 }, { from: [30, 398, -250], look: [4, 462, -620], fov: 50, sway: 18 }],
    begin() { sea.begin(); for (const o of all) o.on = false; wait = 0; n = 0; },
    aim() { for (const o of all) { const t = o.t_; t.on = o.on && o.t > UP * 0.7 && bright(o) > 0.04; if (!t.on) continue; where(o, o.t, t.pos); where(o, o.t + 0.05, t.vel).sub(t.pos).multiplyScalar(20); const b = bright(o); t.worth = 30 + Math.round(170 * b); if (!o.gold) t.rank = 1.5 - b * 0.5; } },
    step(w) {
      sea.step(w);
      if (k.st.phase !== 'over' && w > 0 && (wait -= w) < 0) { const o = flares.find((q) => !q.on); wait = o ? 2.7 - k.gone * 0.8 : 0.4; if (o) { const s = n++ % 4; fire(o, [-90, 60, -20, 110][s] + (k.R() - 0.5) * 50, 480 + k.R() * 70, -470 - k.R() * 270); } }
      for (const o of all) {
        o.h.on = o.on; o.c.on = o.on && o.t > UP; if (!o.on) continue;
        o.t += w; where(o, o.t, o.h.p); const b = bright(o), open = sstep(UP, UP + 0.5, o.t), sw = 0.14 * Math.sin((o.t - UP) * 1.5 + o.ph);
        o.c.q.setFromAxisAngle(ZAX, sw).multiply(Q1.setFromAxisAngle(YUP, o.t * 0.25)); o.h.q.copy(o.c.q);
        o.c.p.set(0, SZ * 2.05 + 1.5, 0).applyQuaternion(o.c.q).add(o.h.p); o.c.s = (o.cs ||= vec()).set(SZ * (0.25 + 0.75 * open), SZ * (1.6 - 0.6 * open), SZ * (0.25 + 0.75 * open));
        const fl = b < 0.3 ? 0.65 + 0.35 * Math.sin(o.t * 37) * Math.sin(o.t * 23) : 0.94 + 0.06 * Math.sin(o.t * 31);
        o.heat = b * fl; o.h.glow = 1 + 9 * o.heat; o.c.glow = 0.55 * o.heat;
        const a = o.h.a;
        if (w > 0 && (o.trail -= w) < 0) { o.trail = o.t < UP ? 0.025 : 0.06; if (o.t < UP) fx.blow(o.h.p.x, o.h.p.y - 2, o.h.p.z, 0, -5, 0, 1.6, 1.6, 2.4, [0.20 + a[0] * 0.2, 0.19 + a[1] * 0.2, 0.19 + a[2] * 0.2], { alpha: 0.55, drag: 1 }); toys.star(o.h.p.x, o.h.p.y - 3, o.h.p.z, (k.R() - 0.5) * 7, -6 - k.R() * 9, (k.R() - 0.5) * 7, a.map((q) => (0.4 + q * 2.6) * (0.3 + 0.7 * b)), 0.8 + k.R() * (o.gold ? 1.4 : 0.5), 0.30, 9); }
        if (o.t > UP + BURN + 0.6 && !o.gold || o.t > UP && o.h.p.y < SEA + 3 || o.gold && o.t > 9.6)   // (while it climbs it may still be behind a wave)
          { o.on = false; if (o.h.p.y < SEA + 30) place.splash(V1.copy(o.h.p).setY(SEA), 0.6); }
      }
    },
    hit(t) { burst(t.o, t.gold ? 1.7 : 1); },
    finale(p) { flares.filter((o) => o.on && o.t > UP).forEach((o, i) => k.after(0.2 + i * 0.25, () => { if (o.on) burst(o, 1.2); })); for (let i = 0; i < 7; i++) k.after(0.15 + i * 0.27, () => { const a = i * 2.4, q = vec(p.x + Math.cos(a) * (24 + i * 7), p.y + Math.sin(a) * 24 + 14, p.z + (i % 3 - 1) * 30), c = FLARES[i % 5][0]; toys.peony(q, c.map((x) => 0.3 + x * 3.4), { n: 100, speed: 40, life: 2.4, w: 0.5, g: 5, second: [3, 2.6, 2] }); toys.ring(q, 3, 36, c.map((x) => x * 0.8), 1); fx.flash(q.x, q.y, q.z, 280, c.map((x) => x * 11)); G.play('range-lantern', { volume: 0.4, rate: 0.7 + i * 0.05, pan: G.pan(q) }); }); k.after(1.0, () => place.storm.strike({ at: [-120, -1500], power: 1 })); },
    idle(dt) { const o = flares[Math.floor(k.R() * 6)]; if (o.on && o.t > UP + 2 && k.R() < dt * 0.9) burst(o); },
    lamps() { for (const o of all) if (o.on) { const a = o.h.a, b = o.heat * (o.gold ? 3.2 : 2.6); V1.copy(o.h.p); V1.y -= 3; kit.lamp(V1, 9 + 9 * o.heat, a[0] * b + b * 0.25, a[1] * b + b * 0.18, a[2] * b + b * 0.14, { power: 3.2, pull: 6 }); } },
  };
});
