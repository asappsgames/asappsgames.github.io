// The range in the clockwork city. t13 Cuckoo!: little clock houses on the roofs; on the beat of the city their doors fly open and a tin bird comes out for a few beats, and who shoots on the beat gets more.
// t14 The tin theatre: under a paper airship hangs a stage with three rows of tin figures behind painted waves, as at a fair; a hit lays one down, and when a whole row lies, it stands up again with new ones, faster.
import * as THREE from 'three';
import { GOLD, TAU, clamp, createRange, hex, sstep } from './range.js';
import { MAT, Shape, at } from './range-toys.js';
import { RAILS } from './city-map.js';

// ================================================================ tools for flat and square things
/** a box: middle [x, y, z], size [x, y, z] */
const slab = (s, [x, y, z], [a, b, c], o = {}) => {
  const p = { closed: false, ...o }, A = a / 2, B = b / 2, C = c / 2;
  s.grid(1, 1, (u, v) => [x + (u * 2 - 1) * A, y + (v * 2 - 1) * B, z + C], { ...p, flip: true }).grid(1, 1, (u, v) => [x + (u * 2 - 1) * A, y + (v * 2 - 1) * B, z - C], p);
  s.grid(1, 1, (u, v) => [x + A, y + (v * 2 - 1) * B, z + (u * 2 - 1) * C], p).grid(1, 1, (u, v) => [x - A, y + (v * 2 - 1) * B, z + (u * 2 - 1) * C], { ...p, flip: true });
  s.grid(1, 1, (u, v) => [x + (u * 2 - 1) * A, y + B, z + (v * 2 - 1) * C], p).grid(1, 1, (u, v) => [x + (u * 2 - 1) * A, y - B, z + (v * 2 - 1) * C], { ...p, flip: true });
  return s;
};
/** a soft closed line through points */
const soft = (pts, n = 3) => { const m = pts.length, out = []; for (let i = 0; i < m; i++) { const [a, b, c, d] = [0, 1, 2, 3].map((k) => pts[(i + k - 1 + m) % m]); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } return out; };
/** cut out of sheet metal: the outline [[x, y] ...] as thick as `thick`, its front at z */
const sheet = (s, line, { z = 0, thick = 0.1, mat = MAT.CLAY, tint = 0, shade = 1, rim = tint, both = true } = {}) => {
  const V = line.map(([x, y]) => new THREE.Vector2(x, y)); if (THREE.ShapeUtils.isClockWise(V)) V.reverse();
  const tri = THREE.ShapeUtils.triangulateShape(V, []), put = (x, y, w, nx, ny, nz, t, sh) => { s.P.push(x, y, w); s.N.push(nx, ny, nz); s.U.push(x * 0.5 + 0.5, y * 0.5); s.C.push(sh * 255, mat, t * 255, 0); return s.P.length / 3 - 1; };
  for (const side of both ? [1, -1] : [1]) { const b = s.P.length / 3; for (const p of V) put(p.x, p.y, side > 0 ? z : z - thick, 0, 0, side, tint, shade); for (const [i, j, k] of tri) side > 0 ? s.I.push(b + i, b + j, b + k) : s.I.push(b + i, b + k, b + j); }
  for (let i = 0; i < V.length; i++) { const p = V[i], q = V[(i + 1) % V.length], l = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = (q.y - p.y) / l, ny = -(q.x - p.x) / l, b = put(p.x, p.y, z, nx, ny, 0, rim, 0.8); put(q.x, q.y, z, nx, ny, 0, rim, 0.8); put(p.x, p.y, z - thick, nx, ny, 0, rim, 0.6); put(q.x, q.y, z - thick, nx, ny, 0, rim, 0.6); s.I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  return s;
};
const middle = (line) => line.reduce((a, p) => [a[0] + p[0] / line.length, a[1] + p[1] / line.length], [0, 0]);
/** the same outline a little smaller: the painted field inside the border */
const inner = (line, k = 0.84, [cx, cy] = middle(line)) => line.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
const disc = (s, x, y, z, r, { back = false, ...o } = {}) => s.put(new Shape().turn([[r, -0.03], [r, 0.03], [r * 0.7, 0.05], [0, 0.055]], { n: 18, steps: 1, flip: true, ...o }), at(x, y, z, [1, 0, 0], back ? -Math.PI / 2 : Math.PI / 2));

// ================================================================ t13 Cuckoo!
/** the house, about 2.6 high, its door in the middle of the front (z = 0.62): walls of wood, a steep roof with snow on it, a lit dial under the gable, a post it stands on */
const houseShape = () => {
  const s = new Shape(), wall = { mat: MAT.WOOD }, trim = { mat: MAT.WOOD, tint: 1 };
  slab(s, [0, 0, 0], [1.7, 1.7, 1.1], wall);
  sheet(s, [[-0.85, 0.85], [0.85, 0.85], [0, 1.75]], { z: 0.55, thick: 1.1, mat: MAT.WOOD });
  for (const e of [-1, 1]) { const r = new Shape(); slab(r, [0, 0, 0], [1.72, 0.12, 1.62], { mat: MAT.CLAY, tint: 1 }); slab(r, [0, 0.10, 0.02], [1.60, 0.09, 1.50], { mat: MAT.CLAY, shade: 1 }); s.put(r, at(e * 0.62, 1.32, 0.06, [0, 0, 1], -e * 0.815)); }
  // carved boards: along the gable, at the corners, a row of leaves under the eaves
  for (const e of [-1, 1]) { const r = new Shape(); slab(r, [0, 0, 0], [1.66, 0.13, 0.08], trim); s.put(r, at(e * 0.56, 1.24, 0.86, [0, 0, 1], -e * 0.815)); slab(s, [e * 0.80, 0, 0.56], [0.14, 1.72, 0.10], trim); for (let i = 0; i < 4; i++) disc(s, e * (0.22 + i * 0.17), 1.44 - i * 0.18, 0.92, 0.07, { mat: MAT.GOLD }); }
  slab(s, [0, -0.88, 0.10], [1.95, 0.14, 1.42], trim);
  // the frame of the round door, and the dark behind it
  s.put(new Shape().turn([[0.50, -0.05], [0.62, 0.02], [0.60, 0.09], [0.50, 0.08], [0.46, 0.0]], { n: 30, steps: 2, mat: MAT.BRONZE, flip: true }), at(0, -0.10, 0.58, [1, 0, 0], Math.PI / 2));
  disc(s, 0, -0.10, 0.545, 0.50, { mat: MAT.IRON, tint: 1, shade: 0.15 });
  // the dial with its twelve strokes and two hands
  disc(s, 0, 0.98, 0.58, 0.31, { mat: MAT.PAPER }); s.put(new Shape().turn([[0.30, -0.04], [0.36, 0.0], [0.34, 0.06], [0.30, 0.04]], { n: 26, steps: 1, mat: MAT.BRONZE, flip: true }), at(0, 0.98, 0.60, [1, 0, 0], Math.PI / 2));
  for (const [a, l, w] of [[0.5, 0.17, 0.045], [2.3, 0.25, 0.032]]) s.bar([[0, 0.98, 0.65], [Math.sin(a) * l, 0.98 + Math.cos(a) * l, 0.65]], w, { n: 5, steps: 1, mat: MAT.IRON, tint: 1, shade: 0.2 });
  s.bar([[0, -0.95, 0], [0, -3.2, 0]], 0.26, { n: 10, steps: 1, mat: MAT.WOOD });
  for (const e of [-1, 1]) s.bar([[0, -1.9, 0], [e * 0.72, -0.95, 0]], 0.09, { n: 6, steps: 1, mat: MAT.WOOD });
  return s;
};
/** one half of the door: turns around x = 0, reaches to x = 0.5 */
const leafShape = () => sheet(new Shape(), Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / 12; return [Math.cos(a) * 0.49, Math.sin(a) * 0.49]; }), { thick: 0.06, mat: MAT.WOOD, tint: 1 });
/** a pendulum: hangs from 0 down to -1.5 */
const bobShape = () => { const s = new Shape().bar([[0, 0, 0], [0, -1.15, 0]], 0.032, { n: 6, steps: 1, mat: MAT.BRONZE }); return disc(s, 0, -1.28, 0, 0.27, { mat: MAT.GOLD }); };
/** the bird on its rod, one unit from tail to beak: looks along +z */
const birdShape = () => {
  const s = new Shape(), body = new Shape().turn([[0, -0.52], [0.13, -0.46], [0.27, -0.22], [0.30, 0.02], [0.24, 0.24], [0.13, 0.36], [0, 0.40]], { n: 18, steps: 3, mat: MAT.CLAY, tint: (u, v) => Math.sin(u * TAU) > 0.45 && v > 0.12 && v < 0.8 ? 1 : 0 });      // breast in the second colour
  s.put(body, at(0, 0, 0, [1, 0, 0], Math.PI / 2 - 0.35));
  s.put(new Shape().turn([[0, -0.24], [0.17, -0.17], [0.235, 0], [0.18, 0.16], [0, 0.23]], { n: 16, steps: 3, mat: MAT.CLAY }), at(0, 0.24, 0.40));
  s.put(new Shape().turn([[0.085, 0], [0.05, 0.13], [0, 0.26]], { n: 9, steps: 2, mat: MAT.GOLD, flip: false }), at(0, 0.22, 0.60, [1, 0, 0], Math.PI / 2));
  for (const e of [-1, 1]) { disc(s, 0, 0, 0, 0.001); s.put(new Shape().turn([[0, -0.06], [0.055, -0.03], [0.06, 0.02], [0, 0.06]], { n: 9, steps: 1, mat: MAT.IRON, tint: 1, shade: 0.1 }), at(e * 0.15, 0.31, 0.54));
    // wings of sheet metal, half open
    const w = new Shape(); sheet(w, soft([[0, 0.10], [0.30, 0.20], [0.66, 0.10], [0.74, -0.06], [0.44, -0.20], [0.10, -0.20]], 2), { thick: 0.04, mat: MAT.CLAY, tint: 1 }); s.put(w, new THREE.Matrix4().makeRotationY(-e * 0.45 + (e < 0 ? Math.PI : 0)).multiply(at(0, 0, 0, [1, 0, 0], -1.05)).setPosition(e * 0.20, 0.10, -0.02)); }
  { const t = new Shape(); sheet(t, [[-0.10, 0], [0.10, 0], [0.22, 0.44], [0, 0.38], [-0.22, 0.44]], { thick: 0.04, mat: MAT.CLAY, tint: 1 }); s.put(t, at(0, 0.02, -0.38, [1, 0, 0], -1.2)); }
  s.bar([[0, -0.20, 0], [0, -0.42, 0.02], [0, -0.46, -0.30]], 0.045, { n: 6, steps: 2, mat: MAT.BRONZE });
  return s;
};
/** the scissors that push it out: from 0 to 1 along z */
const armShape = () => { const s = new Shape(); for (let i = 0; i < 4; i++) for (const e of [-1, 1]) s.bar([[0.03 * e, -0.16 * e, i / 4], [0.03 * e, 0.16 * e, (i + 1) / 4]], 0.028, { n: 5, steps: 1, mat: MAT.STEEL }); return s; };

const BEAT = 1.5, PAINT = [['#d8402f', '#f3d9a4'], ['#1f8f8a', '#f6c65b'], ['#3f62c4', '#f4e7d0'], ['#e08a24', '#fbe6b8'], ['#8b3fa6', '#f7b7c6'], ['#3f9a4c', '#f9e08a']].map((c) => c.map((h) => hex(h)));
export const createT13 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place, st } = k, YUP = vec(0, 1, 0), XAX = vec(1, 0, 0), ZAX = vec(0, 0, 1), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V1 = vec(), V2 = vec();
  // where they stand: ridges the rifle can see, near ones and far ones, none close beside another as one sees them
  const spots = (() => {
    const free = (p) => { for (let t = 0.12; t < 0.985; t += 0.015) if (place.ground(p[0] * t, p[2] * t) > k.EP.y + (p[1] - k.EP.y) * t + 0.4) return false; return true; };
    // no rail in front of a house, or one shoots at the rail
    const seen = (x, y, z) => { const d = Math.hypot(x, z); return [Math.atan2(x, -z), Math.atan2(y - k.EP.y, d), d]; }, rails = Object.values(RAILS).flatMap((r) => Array.from({ length: Math.floor(r.len / 5) }, (_, i) => { const q = r.at(i * 5); return seen(q[0], q[1], q[2]); })).filter((q) => q[2] < 660 && Math.abs(q[0]) < 0.6);
    const clear = (p, s) => { const lo = Math.atan2(p.y + 1.7 * s - k.EP.y, p.d) - 5 / p.d, hi = Math.atan2(p.y + 4.7 * s - k.EP.y, p.d) + 9 / p.d; return rails.every(([a, e, d]) => d > p.d - 4 || Math.abs(a - p.a) > 1.2 * s / p.d + 0.012 || e < lo || e > hi); };
    const all = place.plan.houses.filter((h) => h.ridge).map((h) => { const [x, y, z] = h.ridge[0].map((v, i) => (v + h.ridge[1][i]) / 2), d = Math.hypot(x, z); return { x, y, z, d, a: Math.atan2(x, -z), e: Math.atan2(y - k.EP.y, d) }; }).filter((p) => p.d > 215 && p.d < 640 && p.a > -0.40 && p.a < 0.46);
    const out = [], far = (p) => out.every((q) => Math.hypot(p.a - q.a, (p.e - q.e) * 1.3) > 0.105);
    for (const [near, most, n] of [[215, 300, 4], [300, 420, 5], [420, 640, 5]]) { let m = 0; for (const p of all.filter((q) => q.d >= near && q.d < most).sort((a, b) => Math.sin(a.x * 12.9 + a.z * 7.3) - Math.sin(b.x * 12.9 + b.z * 7.3))) { if (m >= n) break; const s = 5.4 + p.d / 105; if (far(p) && clear(p, s) && free([p.x, p.y + 3 * s, p.z]) && free([p.x, p.y + 1.2 * s, p.z])) { out.push({ ...p, s }); m++; } } }
    return out;
  })();
  toys.kind('house', houseShape(), 12); toys.kind('leaf', leafShape(), 24, { shadow: false }); toys.kind('bob', bobShape(), 12, { shadow: false }); toys.kind('bird', birdShape(), 20); toys.kind('arm', armShape(), 12, { shadow: false });
  const houses = spots.map((p, i) => {
    const s = p.s, c = vec(p.x, p.y + 3.0 * s, p.z), q = new THREE.Quaternion().setFromAxisAngle(YUP, Math.atan2(k.EP.x - p.x, k.EP.z - p.z) + (i % 3 - 1) * 0.16), dirZ = ZAX.clone().applyQuaternion(q), [a, b] = PAINT[i % 6];
    const h = toys.add('house', { a: hex(['#8a5a35', '#9b6a3c', '#75492c'][i % 3]), b: hex(['#e9d6ae', '#c9452e', '#2f7f7a'][i % 3]), s, glow: 0.9 }); h.p.copy(c); h.q.copy(q);
    const o = { i, s, c, q, dirZ, h, state: 'in', t: 0, stay: 3, out: 0, shut: 1, rung: 9, wait: 0, col: i, door: vec(0, -0.10, 0.62).multiplyScalar(s).applyQuaternion(q).add(c), bird: toys.add('bird', { a, b, s: s * 0.92, on: false }), arm: toys.add('arm', { on: false, s: 1 }), bob: toys.add('bob', { s: s * 0.95 }), leaves: [-1, 1].map((e) => toys.add('leaf', { a: h.a, b: h.b, s })), hang: vec(0, -0.95, 0.50).multiplyScalar(s).applyQuaternion(q).add(c) };
    o.t_ = k.target({ kind: 'cuckoo', o, r: s * 0.55, view: s * 3.1, worth: 90, sound: 'range-disc', rate: 1.35 });
    return o;
  });
  // a hit bird takes off for good, whirling
  const loose = Array.from({ length: 6 }, () => ({ h: toys.add('bird', { on: false }), v: vec(), t: 9, spin: 0 }));
  // the golden one has left its house and flies along over the roofs
  const gh = toys.add('bird', { a: GOLD, b: GOLD, mat: MAT.GOLD, s: 6.5, glow: 0.8, on: false }), goldAt = (t, out) => out.set(-150 + 31 * t, 418 + 13 * Math.sin(t * 1.1) - 0.25 * (t - 4.6) ** 2, -430 - 26 * Math.sin(t * 0.55));
  const gold = { target: k.target({ r: 3.6, view: 22, rank: 0, sound: 'bell', rate: 1.5, follow: (T, out) => goldAt(gold.t + T, out) }), stay: 9.5, t: 0, on: false, show() { this.on = true; this.t = 0; }, hide() { this.on = false; } };
  let beat = -1, asked = 0;
  const beats = () => st.w / BEAT, call = (o, v = 0.10) => { const pan = G.pan(o.c), delay = Math.min(0.9, G.later(o.c)); G.play('range-up', { volume: v, rate: 1.26, pan, delay }); G.play('range-up', { volume: v, rate: 1.0, pan, delay: delay + 0.24 }); };
  const pop = (o, stay) => { Object.assign(o, { state: 'out', t: 0, stay, wait: 0 }); const c = PAINT[(o.col = o.col + 1) % 6]; o.bird.a = c[0]; o.bird.b = c[1]; o.h.flash = 0.5; call(o); };
  const isOut = (o) => o.state === 'out' && o.t < o.stay;
  /** a new beat of the city */
  function onBeat(n) {
    place.puff?.();
    G.play('bolt', { volume: st.phase === 'over' ? 0 : n % 4 ? 0.07 : 0.13, rate: n % 4 ? 2.5 : 1.9 });
    if (st.phase === 'over') return;
    const busy = houses.filter(isOut).length, want = st.phase === 'run' ? 3.4 + 1.6 * k.gone : 3, ready = houses.filter((o) => o.state === 'in' && o.wait <= 0);
    asked += (want - busy) * 0.55;
    // now and then two at once, like an answer
    for (let i = 0; i < (n % 4 === 3 ? 2 : 1) && asked > 0.3 && ready.length; i++) { const o = ready.splice(Math.floor(k.R() * ready.length), 1)[0]; pop(o, 5.2 - 1.9 * k.gone + 0.5 * k.R()); asked -= 1; }
    asked = clamp(asked, -0.5, 1.5);
  }
  const outOf = (o) => { const u = o.t * BEAT, back = (o.t - o.stay) * BEAT; const a = u < 0.34 ? 1.70158 : 0, x = Math.min(1, u / 0.34), y = 1 + (a + 1) * (x - 1) ** 3 + a * (x - 1) ** 2; return back > 0 ? Math.max(0, 1 - back / 0.28) : Math.max(0, y); };
  return {
    targets: [...houses.map((o) => o.t_), gold.target], gold, hint: 'cuckoo', close: 46, slow: 0.6,
    stage: { at: vec(20, 330, -390), r: 260 }, frame: [[1, -11], [2, -9]], wind: (w) => 0.9 + Math.sin(w * 0.17) * 0.6, spot: () => houses[0].c,
    poster: [{ from: [houses[1].c.x * 0.80, houses[1].c.y + 14, houses[1].c.z * 0.80], look: houses[1].c.toArray(), fov: 58, sway: 6 }, { from: [houses[4].c.x * 0.84, houses[4].c.y + 12, houses[4].c.z * 0.84], look: houses[4].c.toArray(), fov: 48, sway: 8 }],
    begin() { place.setLight?.('midnight'); place.beat = beats; beat = Math.floor(beats()); asked = 0; for (const o of houses) Object.assign(o, { state: 'in', t: 0, out: 0, shut: 1, rung: 9, wait: 0 }); for (const l of loose) { l.t = 9; l.h.on = false; } },
    aim() {
      for (const o of houses) { const t = o.t_; t.on = o.state === 'out' && o.t * BEAT > 0.20 && o.t < o.stay; t.pos.copy(o.bird.p).addScaledVector(YUP, o.s * 0.10); t.rank = 1 + Math.max(0, o.stay - o.t) * 0.05; }
      gold.target.on = gold.on; if (gold.on) { goldAt(gold.t, gold.target.pos); goldAt(gold.t + 0.05, gold.target.vel).sub(gold.target.pos).multiplyScalar(20); }
    },
    step(w) {
      const n = Math.floor(beats()); if (w > 0 && n !== beat) { beat = n; onBeat(n); }
      const sway = Math.sin(beats() * Math.PI);
      for (const o of houses) {
        o.rung += w; o.wait = Math.max(0, o.wait - w);
        if (o.state === 'out') { o.t += w / BEAT; if ((o.t - o.stay) * BEAT > 0.34) { o.state = 'in'; o.wait = 1.2; } }
        o.out = o.state === 'out' ? outOf(o) : o.state === 'hit' ? Math.max(0, 1 - (o.rung - 0.5) / 0.5) : 0;
        if (o.state === 'hit' && o.rung > 1.0) { o.state = 'in'; o.wait = 1.4; }
        const near = o.state === 'out' && o.stay - o.t < 0.55, open = Math.min(1, o.out * 2.2) * (near && o.t < o.stay ? 0.80 + 0.12 * Math.sin(o.t * 40) : 1);      // just before it goes in the doors begin to rattle
        const shake = Math.exp(-o.rung * 3.2) * Math.sin(o.rung * 34) * 0.10;
        o.h.q.copy(o.q).multiply(Q1.setFromAxisAngle(ZAX, shake)); o.h.flash = Math.max(o.state === 'out' ? 0.30 : 0.12, o.h.flash - w * 1.6); o.h.glow = 0.75 + 0.35 * Math.max(0, 1 - ((beats() % 1) * 3)) + (o.state === 'out' ? 0.4 : 0);
        o.leaves.forEach((l, j) => { const e = j ? 1 : -1; l.p.set(e * 0.50, -0.10, 0.66).multiplyScalar(o.s).applyQuaternion(o.h.q).add(o.c); l.q.copy(o.h.q).multiply(Q1.setFromAxisAngle(YUP, e * 2.25 * open + (e > 0 ? Math.PI : 0))); });
        // the bird bows on every beat while it is out
        const bow = Math.max(0, 1 - (beats() % 1) * 2.6), reach = o.out * 0.95 * o.s;
        o.bird.on = o.state === 'out' && o.out > 0.03; o.arm.on = o.out > 0.05 && o.state !== 'in';
        o.bird.p.copy(o.door).addScaledVector(o.dirZ, reach - 0.25 * o.s); o.bird.q.copy(o.h.q).multiply(Q1.setFromAxisAngle(XAX, 0.42 * bow * (o.t > 0.3 ? 1 : 0) - 0.05)); o.bird.glow = 0.12; o.bird.flash = 0.35 + 0.35 * bow;
        o.arm.p.copy(o.door).addScaledVector(o.dirZ, -0.5 * o.s).addScaledVector(YUP, -0.40 * o.s); o.arm.q.copy(o.h.q); (o.arm.s.isVector3 ? o.arm.s : o.arm.s = vec()).set(o.s, o.s, Math.max(0.1, reach));
        o.bob.p.copy(o.hang); o.bob.q.copy(o.q).multiply(Q2.setFromAxisAngle(ZAX, 0.42 * sway * (o.i & 1 ? 1 : -1)));
      }
      for (const l of loose) if (l.h.on) { l.t += w; l.v.y -= 13 * w; l.h.p.addScaledVector(l.v, w); l.h.q.premultiply(Q1.setFromAxisAngle(V1.set(0.4, 1, 0.3).normalize(), l.spin * w)); if (w > 0 && k.R() < 0.5) toys.star(l.h.p.x, l.h.p.y, l.h.p.z, 0, -2, 0, [2.2, 1.4, 0.5], 0.7, 0.3, 3); if (l.t > 2.4) l.h.on = false; }
      gold.t += w; gh.on = gold.on;
      if (gold.on) { goldAt(gold.t, gh.p); goldAt(gold.t + 0.1, V1).sub(gh.p).normalize(); gh.q.setFromUnitVectors(ZAX, V1).multiply(Q1.setFromAxisAngle(ZAX, 0.35 * Math.sin(gold.t * 9))); if (w > 0) toys.star(gh.p.x, gh.p.y, gh.p.z, 0, -3, 0, [2.6, 1.7, 0.4], 0.9, 0.35, 4); }
    },
    hit(t, dir, d) {
      if (t.gold) { gold.on = false; toys.peony(gh.p, [3.2, 2.1, 0.5], { n: 170, speed: 40, life: 2.3, w: 0.55, g: 6 }); toys.burst('scrap', gh.p, 26, { a: GOLD, m: MAT.GOLD, speed: 16, size: 1.4, life: 6 }); k.cheer(gh.p, GOLD, 1.3); return; }
      const o = t.o, p = o.bird.p, l = loose.reduce((a, b) => (a.t > b.t ? a : b));
      Object.assign(o, { state: 'hit', rung: 0 }); o.h.flash = 1;
      Object.assign(l.h, { on: true, a: o.bird.a, b: o.bird.b, s: o.bird.s, flash: 0.6 }); l.h.p.copy(p); l.h.q.copy(o.bird.q); l.t = 0; l.spin = 9 + k.R() * 7; l.v.set((k.R() - 0.5) * 16, 15 + k.R() * 7, (k.R() - 0.5) * 8);
      toys.burst('scrap', p, 14, { a: o.bird.a, b: o.bird.b, m: MAT.PAPER, speed: 11, size: 1.2 + o.s * 0.12, life: 3.4 });
      toys.peony(p, o.bird.a.map((x) => 0.4 + x * 2.4), { n: 40, speed: 19, life: 1.3, w: 0.36, g: 7, second: [2.6, 2.2, 1.4] });
      fx.flash(p.x, p.y, p.z, 70, [6, 4, 1.8]);
      // on the beat? Judged when the shot was fired, not when it arrived
      const f = (st.w - (st.phase === 'run' ? G.gun.airTime(d || 300) : 0)) / BEAT, off = Math.abs(f - Math.round(f)) * BEAT;
      if (k.running && off < 0.24) { k.bonus('beat', Math.round(60 * k.times / 5) * 5); toys.ring(p, 2, 46, [1.0, 0.8, 0.35], 1.0); toys.ring(p, 2, 30, [0.9, 0.9, 1.1], 0.7); G.play('bell', { volume: 0.20, rate: 1.9, pan: G.pan(p) }); }
    },
    /** all of them once more, one after the other, from the last hit outwards */
    finale(p) { houses.forEach((o) => k.after(0.05 + o.c.distanceTo(p) / 420, () => { o.state = 'in'; pop(o, 3); })); },
    idle(dt) { for (const o of houses) if (o.state === 'in' && k.R() < dt * 0.10) pop(o, 3); },
    lamps(glow) { for (const o of houses) glow(V2.set(0, 0.98, 0.8).multiplyScalar(o.s).applyQuaternion(o.h.q).add(o.c), o.s * 0.5, 0.9, 0.55, 0.2, 2); for (const o of houses) if (o.out > 0.15) glow(V2.copy(o.door).addScaledVector(o.dirZ, 0.1), o.s * 1.15, 1.7 * o.out, 0.85 * o.out, 0.25 * o.out, 3); },
    look() { houses.filter((o) => o.out > 0.15).slice(0, 6).forEach((o, i) => place.spot?.(i, V2.copy(o.door).addScaledVector(o.dirZ, o.s * 1.6), 26, 1.6, 0.95, 0.4)); },
    dispose() { place.beat = null; },
  };
});

// ================================================================ t14 The tin theatre
const circle = (x, y, r, n = 22, from = 0, to = TAU) => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * i / (to - from >= TAU - 1e-6 ? n : n - 1); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/** outlines of the figures: feet at 0, about two high */
const LINES = {
  duck: soft([[-1.12, 1.02], [-0.80, 0.66], [-0.35, 0.66], [0.02, 0.80], [0.18, 1.04], [0.14, 1.32], [0.32, 1.60], [0.62, 1.64], [0.84, 1.46], [1.20, 1.38], [1.20, 1.24], [0.86, 1.18], [0.78, 0.98], [0.88, 0.66], [0.72, 0.30], [0.34, 0.08], [-0.30, 0.05], [-0.80, 0.26]], 3),
  fish: soft([[-1.20, 1.62], [-0.78, 1.10], [-0.30, 1.52], [0.22, 1.66], [0.70, 1.46], [1.10, 1.0], [0.72, 0.52], [0.20, 0.34], [-0.30, 0.48], [-0.78, 0.86], [-1.20, 0.36], [-1.02, 1.0]], 3),
  cat: soft([[-0.55, 0.04], [-0.62, 0.50], [-0.40, 1.02], [-0.36, 1.36], [-0.44, 1.92], [-0.16, 1.66], [0.16, 1.66], [0.44, 1.92], [0.36, 1.36], [0.40, 1.02], [0.62, 0.50], [0.58, 0.06], [0.92, 0.10], [1.10, 0.52], [0.98, 0.94], [1.16, 0.98], [1.32, 0.50], [1.06, -0.02], [0.40, 0.0], [-0.2, 0.0]], 2),
  moon: [...circle(0.12, 1.0, 0.98, 20, 0.72, TAU - 0.72), ...circle(0.52, 1.0, 0.74, 16, TAU - 1.02, 1.02).reverse().reverse()],
  star: Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * TAU / 10, r = i & 1 ? 0.46 : 1.08; return [Math.cos(a) * r, 1.0 + Math.sin(a) * r]; }),
};
/** a figure of tin: a border in the second colour, the painted field in the first, an eye, and a foot that holds it on its belt */
// painted on both sides, since the middle row runs the other way
const figure = (name) => {
  const s = new Shape(), l = LINES[name]; sheet(s, l, { thick: 0.10, mat: MAT.CLAY, tint: 1 });
  if (name === 'star') sheet(s, inner(l, 0.72, [0, 1]), { z: 0.03, thick: 0.16, mat: MAT.CLAY }); else if (name === 'moon') sheet(s, l.map(([x, y]) => { const c = [-0.30, 1.0], dx = x - c[0], dy = y - c[1]; return [c[0] + dx * 0.86, c[1] + dy * 0.86]; }), { z: 0.03, thick: 0.16, mat: MAT.CLAY }); else sheet(s, inner(l, 0.86), { z: 0.03, thick: 0.16, mat: MAT.CLAY });
  const eye = { duck: [[0.56, 1.42]], fish: [[0.62, 1.12]], cat: [[-0.15, 1.38], [0.15, 1.38]], moon: [[-0.34, 1.24]], star: [[-0.20, 1.10], [0.20, 1.10]] }[name];
  for (const [x, y] of eye) { for (const back of [false, true]) { disc(s, x, y, back ? -0.16 : 0.06, 0.095, { mat: MAT.CLAY, tint: 1, back }); disc(s, x + 0.02, y, back ? -0.19 : 0.09, 0.05, { mat: MAT.IRON, tint: 1, shade: 0.05, back }); } }
  if (name === 'duck') { const w = new Shape(); sheet(w, soft([[-0.55, 0.62], [0.0, 0.66], [0.34, 0.50], [0.10, 0.26], [-0.36, 0.28]], 3), { z: 0.08, thick: 0.26, mat: MAT.CLAY, tint: 1 }); s.put(w); }
  if (name === 'cat') for (const e of [-1, 1]) for (let i = 0; i < 2; i++) s.bar([[e * 0.10, 1.22 - i * 0.03, 0.07], [e * 0.42, 1.27 - i * 0.12, 0.10]], 0.014, { n: 4, steps: 1, mat: MAT.CLAY, tint: 1 });
  slab(s, [0, -0.05, -0.05], [0.5, 0.14, 0.22], { mat: MAT.STEEL });
  return s;
};
const W2 = 46, H2 = 27;      // half the width and half the height of the opening
/** the painted front of the theatre: frame, pillars, a shell with a face of the moon, floor, back wall; unit: a metre */
const stageShape = () => {
  const s = new Shape(), wood = { mat: MAT.CLAY }, goldy = { mat: MAT.GOLD };
  // the back wall: night with stars, bent a little
  s.grid(10, 5, (u, v) => [(u * 2 - 1) * (W2 + 7), (v * 2 - 1) * (H2 + 4) + 1, -13.5 - 1.5 * Math.cos((u - 0.5) * 3)], { closed: false, mat: MAT.CLAY, tint: 0, shade: 0.75, flip: true });
  // floor, front board, beams
  slab(s, [0, -H2 - 2.2, -5], [W2 * 2 + 22, 2.6, 19], wood); slab(s, [0, -H2 - 1.0, 5.0], [W2 * 2 + 24, 7.2, 1.2], { mat: MAT.CLAY, tint: 1 }); slab(s, [0, H2 + 4.4, -4.5], [W2 * 2 + 18, 2.4, 18], wood);
  for (const e of [-1, 1]) {
    s.put(new Shape().turn([[0, -4.2], [2.6, -3.2], [4.2, 0], [3.0, 3.0], [0.9, 4.0], [0.6, 6.4], [0, 7.4]], { n: 18, steps: 3, mat: MAT.GOLD }), at(e * (W2 + 6.2), H2 + 9.5, 2.4));
  }
  // the arch above, a wave of boards, and the shell in the middle
  { const top = []; for (let i = 0; i <= 28; i++) { const x = (i / 14 - 1) * (W2 + 6); top.push([x, H2 + 4 + 4.5 * Math.cos(x / (W2 + 6) * Math.PI / 2) + 1.1 * Math.abs(Math.sin(i * 1.12))]); } const low = []; for (let i = 28; i >= 0; i--) { const x = (i / 14 - 1) * (W2 + 6); low.push([x, H2 - 1.5 - 1.6 * Math.abs(Math.cos(i * Math.PI / 4))]); } sheet(s, [...top, ...low], { z: 4.4, thick: 1.0, mat: MAT.CLAY, tint: 1 }); }
  for (let i = 0; i < 9; i++) { const a = Math.PI * (0.10 + 0.80 * i / 8), r = 11; s.bar([[0, H2 + 6, 5.2], [Math.cos(a) * r * 0.6, H2 + 6 + Math.sin(a) * r * 0.62, 5.8], [Math.cos(a) * r, H2 + 6 + Math.sin(a) * r, 5.0]], (v) => 0.5 + 1.0 * v, { n: 7, steps: 3, ...goldy }); }
  return s;
};
/** what shines on it: stars on the back wall, striped pillars, lamps of paper along the board, the face of the moon in the shell */
const frontShape = () => {
  const s = new Shape();
  for (let i = 0; i < 34; i++) { const x = Math.sin(i * 12.9) * (W2 - 3), y = -2 + 24 * Math.abs(Math.sin(i * 7.7 + 1)), r = 0.35 + 0.5 * Math.abs(Math.sin(i * 3.1)); sheet(s, LINES.star.map(([a, b]) => [x + a * r, y + (b - 1) * r]), { z: -12.0, thick: 0.05, mat: MAT.LIGHT, both: false }); }
  for (let i = 0; i < 13; i++) { disc(s, (i - 6) * 8.4, -H2 - 1.0, 5.75, 2.1, { mat: i & 1 ? MAT.GOLD : MAT.PAPER }); s.put(new Shape().turn([[2.0, -0.2], [2.5, 0], [2.0, 0.3]], { n: 18, steps: 1, mat: MAT.GOLD, flip: true }), at((i - 6) * 8.4, -H2 - 1.0, 5.75, [1, 0, 0], Math.PI / 2)); }
  for (const e of [-1, 1]) {
    s.put(new Shape().turn([[4.9, -33], [4.9, -29], [3.6, -27.5]], { n: 20, steps: 2, mat: MAT.CLAY }), at(e * (W2 + 6.2), 0, 2.4)).put(new Shape().turn([[3.1, 21.8], [4.4, 24], [5.2, 25], [5.2, 28]], { n: 20, steps: 2, mat: MAT.CLAY }), at(e * (W2 + 6.2), 0, 2.4));
    s.put(new Shape().turn(Array.from({ length: 41 }, (_, i) => [3.0 + 0.6 * Math.max(0, 1 - i / 9) ** 2, -27.5 + 49.3 * i / 40]), { n: 28, steps: 1, mat: MAT.CLAY, tint: (u, v) => 0.5 + 0.5 * Math.sin(u * TAU * 2 + v * 30) }), at(e * (W2 + 6.2), 0, 2.4));
    for (const y of [-27.8, 22.4]) s.put(new Shape().turn([[3.4, -0.9], [4.5, 0], [3.4, 0.9]], { n: 18, steps: 2, mat: MAT.GOLD }), at(e * (W2 + 6.2), y, 2.4));
  }
  disc(s, 0, H2 + 7.5, 7.0, 4.6, { mat: MAT.PAPER });
  for (const e of [-1, 1]) { disc(s, e * 1.6, H2 + 8.5, 7.3, 0.55, { mat: MAT.IRON, shade: 0.08 }); s.bar([[e * 1.0, H2 + 9.9, 7.3], [e * 1.7, H2 + 10.2, 7.3], [e * 2.3, H2 + 9.8, 7.3]], 0.16, { n: 5, steps: 2, mat: MAT.IRON, shade: 0.08 }); }
  s.bar([[-1.9, H2 + 6.2, 7.3], [-0.9, H2 + 5.3, 7.3], [0.9, H2 + 5.3, 7.3], [1.9, H2 + 6.2, 7.3]], 0.24, { n: 6, steps: 4, mat: MAT.CLAY, tint: 1 });
  return s;
};
/** a board of painted waves, moves to and fro before a row */
const wavesShape = () => { const top = []; for (let i = 0; i <= 60; i++) { const x = (i / 30 - 1) * (W2 + 5), c = (i % 5) / 5; top.push([x, 1.0 + 2.7 * Math.sin(Math.PI * c) ** 0.8 * (c < 0.62 ? 1 : 0.55)]); } const s = sheet(new Shape(), [...top, [W2 + 5, -7], [-W2 - 5, -7]], { thick: 0.35, mat: MAT.CLAY, tint: 0, rim: 1 }); for (let i = 0; i < 12; i++) s.bar(Array.from({ length: 5 }, (_, j) => { const a = 2.6 - j * 0.9, r = 1.05 - j * 0.16; return [(-1 + (i + 0.5) / 6) * (W2 + 5) - 1 + Math.cos(a) * r, 1.6 + Math.sin(a) * r, 0.15]; }), 0.18, { n: 5, steps: 2, mat: MAT.CLAY, tint: 1 }); return s; };
/** a curtain with deep folds: hangs from 0 down to -1, reaches from 0 to 1; its hem sways */
const curtainShape = () => new Shape().grid(26, 8, (u, v) => { const f = u * TAU * 6; return [u + 0.012 * Math.sin(f * 2), -v, 0.045 * Math.sin(f) * (0.7 + 0.5 * v)]; }, { closed: false, mat: MAT.SILK, tint: (u, v) => (v > 0.93 ? 1 : 0), shade: (u) => 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(u * TAU * 6)), sway: (u, v) => v * v * 0.012 });
/** the airship of paper that carries it all, lit from inside: one long, lies along x */
const airshipShape = () => { const s = new Shape().put(new Shape().turn([[0, -0.5], [0.055, -0.47], [0.115, -0.36], [0.142, -0.12], [0.142, 0.10], [0.115, 0.34], [0.06, 0.46], [0, 0.5]], { n: 32, steps: 5, mat: MAT.PAPER, tint: (u) => (Math.floor(u * 16) & 1 ? 1 : 0), lobes: 16, deep: 0.05 }), at(0, 0, 0, [0, 0, 1], Math.PI / 2)); for (const a of [0, 1, 2, 3]) { const f = new Shape(); sheet(f, [[-0.50, 0.03], [-0.36, 0.09], [-0.40, 0.22], [-0.54, 0.24]], { thick: 0.006, mat: MAT.SILK, tint: 1 }); s.put(f, at(0, 0, 0, [1, 0, 0], a * Math.PI / 2 + Math.PI / 4)); } return s; };

const N = 6, GAP = 17.5, LEN = N * GAP;      // figures in a row, metres between them, once around
const ROWS = [{ y: -21.5, z: 1.4, s: 6.0, v: 7.0, dir: 1, worth: 60, kinds: ['duck', 'cat', 'fish'] }, { y: -7.5, z: -3.2, s: 5.2, v: 10.0, dir: -1, worth: 90, kinds: ['fish', 'moon', 'duck'] }, { y: 5.5, z: -7.6, s: 4.4, v: 13.5, dir: 1, worth: 130, kinds: ['star', 'cat', 'moon'] }];
const TIN = { duck: ['#f5c02e', '#b2541a'], fish: ['#ff7d4e', '#7a2440'], cat: ['#a79cf0', '#3a2a66'], moon: ['#f4e6b0', '#8c5c22'], star: ['#f7d24a', '#b34a2a'] };
export const createT14 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place, st } = k, C = vec(-58, 470, -520), YAW = Math.atan2(k.EP.x - C.x, k.EP.z - C.z), QS = new THREE.Quaternion(), XAX = vec(1, 0, 0), YUP = vec(0, 1, 0), ZAX = vec(0, 0, 1), Q1 = new THREE.Quaternion(), V1 = vec(), off = vec();
  // it hangs in the wind: a slow swing that everything on it shares. where(x, y, z, w): a place on the stage, w seconds of the world
  const lean = (w) => 0.018 * Math.sin(w * 0.55), bob = (w) => 1.6 * Math.sin(w * 0.42);
  const where = (x, y, z, w, out) => { const a = lean(w), c = Math.cos(a), s = Math.sin(a), Y = y - 46, X = x * c - Y * s, Z = z; const yy = x * s + Y * c + 46; return out.set(C.x + X * Math.cos(YAW) + Z * Math.sin(YAW), C.y + yy + bob(w), C.z - X * Math.sin(YAW) + Z * Math.cos(YAW)); };
  const turnOf = (w, out) => out.setFromAxisAngle(YUP, YAW).multiply(Q1.setFromAxisAngle(ZAX, lean(w)));
  toys.kind('stage', stageShape(), 1); toys.kind('front', frontShape(), 1); toys.kind('waves', wavesShape(), 3); toys.kind('curtain', curtainShape(), 3); toys.kind('airship', airshipShape(), 1); toys.kind('bulb', new Shape().turn([[0, -0.7], [0.55, -0.5], [0.72, 0], [0.5, 0.5], [0, 0.72]], { n: 10, steps: 2, mat: MAT.LIGHT }), 24, { shadow: false });
  for (const n in LINES) toys.kind('f' + n, figure(n), n === 'duck' ? 13 : 12);
  const stage = toys.add('stage', { a: hex('#1c2f5c'), b: hex('#b8382f'), glow: 1.1, flash: 0.14 }), front = toys.add('front', { a: hex('#f3dcae'), b: hex('#c93a30'), glow: 1.5, flash: 0.16 }), ship = toys.add('airship', { a: hex('#f2dca4'), b: hex('#d2583a'), s: 150, glow: 0.85 });
  const waves = ROWS.map((r, i) => toys.add('waves', { a: hex(['#1f7f8c', '#2c6f9c', '#3b5fa4'][i]), b: hex('#dff0ee'), flash: 0.16 }));
  const cloth = [-1, 1].map((e) => ({ e, h: toys.add('curtain', { a: hex('#a5202c'), b: hex('#e8b23c'), s: vec(12, 60, 10), flash: 0.12 }), k: 0 })), val = toys.add('curtain', { a: hex('#8c1a28'), b: hex('#e8b23c'), s: vec(2 * W2 + 4, 8.5, 8), flash: 0.12 });
  const bulbs = Array.from({ length: 22 }, (_, i) => ({ i, h: toys.add('bulb', { a: [1.0, 0.72, 0.36], glow: 2.2, s: i < 12 ? 1.0 : 0.8 }) }));
  const ropes = Array.from({ length: 6 }, () => [vec(), vec()]); ropes.forEach(([a, b]) => toys.line(a, b, { r: 0.22, col: [0.20, 0.15, 0.10] }));
  const rows = ROWS.map((R, i) => ({ ...R, i, run: 0, scene: 0, down: 0, wait: 0, quick: 1, list: [] }));
  for (const r of rows) for (let j = 0; j < N; j++) {
    const o = { r, j, fall: 0, v: 0, lies: false, up: 1, all: {} };
    for (const n in LINES) if (r.kinds.includes(n)) o.all[n] = toys.add('f' + n, { a: hex(TIN[n][0]), b: hex(TIN[n][1]), s: r.s, on: false });
    o.t_ = k.target({ kind: 'tin', o, r: r.s * 0.80, view: r.s * 4.2, worth: r.worth, sound: 'range-gong', rate: 5.2 + r.i * 0.9, follow: (T, out) => spot(o, st.w + T, T, out) });
    r.list.push(o);
  }
  const speed = (r) => r.v * r.quick * (1 + 0.25 * k.gone), xOf = (o, T = 0) => { const x = o.r.run + o.r.dir * speed(o.r) * T + o.j * GAP; return ((x % LEN) + LEN) % LEN - LEN / 2; };
  function spot(o, w, T, out) { return where(xOf(o, T), o.r.y + o.r.s * 1.0, o.r.z, w, out); }
  // the golden duck walks along the edge of the stage, in front of the footlights
  const gh = toys.add('fduck', { a: GOLD, b: GOLD, mat: MAT.GOLD, s: 5.4, glow: 0.7, on: false }), gx = (t) => -W2 - 4 + 8.6 * t, gold = { t: 0, on: false, stay: 11, target: k.target({ r: 4.2, view: 24, rank: 0, sound: 'bell', rate: 1.4, follow: (T, out) => where(gx(gold.t + T), H2 + 14.5 + Math.abs(Math.sin((gold.t + T) * 4)) * 0.8 + 4.6, 5, st.w + T, out) }), show() { this.on = true; this.t = 0; }, hide() { this.on = false; } };
  /** a row stands up again, with other figures */
  function rise(r) { r.scene++; r.down = 0; r.quick *= 1.16; for (const o of r.list) { o.lies = false; o.v = 0; } G.play('range-throw', { volume: 0.35, rate: 1.4, pan: G.pan(C) }); }
  let shut = 0, bow = 0;
  return {
    targets: [...rows.flatMap((r) => r.list.map((o) => o.t_)), gold.target], gold, hint: 'theatre', close: 118, slow: 0.7, low: 462, high: 478,
    stage: { at: C.clone(), r: 110 }, frame: [[-6.2, 0.6], [-4, 0.4]], wind: (w) => 1.0 + Math.sin(w * 0.15) * 0.7, spot: () => C,
    poster: [{ from: [-30, 462, -330], look: [-58, 476, -520], fov: 64, sway: 12 }, { from: [-96, 456, -372], look: [-56, 474, -520], fov: 54, sway: 14 }],
    begin() { place.setLight?.('embers'); shut = 1; bow = 0; for (const r of rows) { Object.assign(r, { run: k.R() * LEN, scene: 0, down: 0, wait: 0, quick: 1 }); for (const o of r.list) Object.assign(o, { fall: 0, v: 0, lies: false }); } },
    aim() {
      for (const r of rows) for (const o of r.list) { const t = o.t_, x = xOf(o); t.on = !o.lies && o.fall < 0.25 && Math.abs(x) < W2 - 6 && shut < 0.3 && !(r.wait > 0); if (!t.on) continue; spot(o, st.w, 0, t.pos); spot(o, st.w + 0.05, 0.05, t.vel).sub(t.pos).multiplyScalar(20); t.rank = 1 + (x * r.dir > 0 ? 0.12 : 0) + (r.down ? -0.08 * r.down : 0); }
      const g = gold.target; g.on = gold.on; if (gold.on) { g.follow(0, g.pos); g.follow(0.05, g.vel).sub(g.pos).multiplyScalar(20); }
    },
    step(w) {
      const now = st.w; turnOf(now, QS);
      const over = st.phase === 'over';
      shut += ((over ? sstep(1.2, 3.0, bow) : 0) - shut) * (1 - Math.exp(-2.6 * w)); if (over) bow += w;
      where(0, 0, 0, now, stage.p); stage.q.copy(QS); front.p.copy(stage.p); front.q.copy(QS); where(0, H2 + 47, -4, now, ship.p); ship.q.copy(QS); ship.glow = 0.8 + 0.08 * Math.sin(now * 1.7);
      ropes.forEach(([a, b], i) => { const x = (i - 2.5) * 19; where(x, H2 + 6, i & 1 ? -10 : 3, now, a); where(x * 0.86, H2 + 30, i & 1 ? -9 : -1, now, b); });
      waves.forEach((h, i) => { const r = rows[i]; where(3.2 * Math.sin(now * 0.9 + i * 2), r.y - 0.4 + 0.5 * Math.sin(now * 1.3 + i), r.z + 2.0, now, h.p); h.q.copy(QS); });
      for (const c of cloth) { const wide = 11 + (W2 - 6) * shut; c.h.s.x = wide * c.e; where(-c.e * (W2 + 3.5) * -1 * -1, H2 + 1.5, 3.4, now, c.h.p); c.h.q.copy(QS); }
      cloth.forEach((c) => { where(c.e * (W2 + 3), H2 + 2, 3.4, now, c.h.p); c.h.s.set(-c.e * (11 + (W2 - 6) * shut), 58, 9); });
      where(-W2 - 2, H2 + 3, 4.0, now, val.p); val.q.copy(QS);
      for (const b of bulbs) { if (b.i < 12) where((b.i - 5.5) * 7.8, -H2 + 3.4, 6.0, now, b.h.p); else { const a = (b.i - 12) / 9; where((a * 2 - 1) * (W2 + 2), H2 + 6.4 + 4.5 * Math.cos((a * 2 - 1) * Math.PI / 2), 5.6, now, b.h.p); } b.h.glow = 1.8 + 1.3 * (Math.sin(now * 5 - b.i * 0.9) > 0.2 ? 1 : 0); }
      for (const r of rows) {
        r.run += r.dir * speed(r) * w;
        if (r.wait > 0 && (r.wait -= w) <= 0) rise(r);
        const name = r.kinds[r.scene % 3];
        for (const o of r.list) {
          // it falls backwards onto its belt and rattles; it stands up with a swing
          const goal = o.lies ? 1 : 0; o.v += ((goal - o.fall) * 150 - o.v * 13) * w; o.fall = clamp(o.fall + o.v * w, -0.12, 1.1);
          const x = xOf(o);
          for (const n in o.all) { const h = o.all[n]; h.on = n === name && Math.abs(x) < W2 + 4; if (!h.on) continue; where(x, r.y, r.z, now, h.p); h.q.copy(QS).multiply(Q1.setFromAxisAngle(XAX, -1.62 * o.fall + (over ? 0.34 * Math.max(0, Math.sin(bow * 3.4 - r.i * 0.5)) : 0))); if (r.dir < 0) h.q.multiply(Q1.setFromAxisAngle(YUP, Math.PI)); h.flash = Math.max(0.42, h.flash - w * 1.4); }
        }
      }
      gold.t += w; gh.on = gold.on; if (gold.on) { where(gx(gold.t), H2 + 14.5 + Math.abs(Math.sin(gold.t * 4)) * 0.8, 5, now, gh.p); gh.q.copy(QS).multiply(Q1.setFromAxisAngle(ZAX, 0.16 * Math.sin(gold.t * 8))); if (w > 0 && k.R() < 0.5) toys.star(gh.p.x, gh.p.y + 5, gh.p.z, 0, 2, 0, [2.6, 1.7, 0.4], 0.8, 0.35, 4); }
    },
    hit(t) {
      if (t.gold) { gold.on = false; V1.copy(gh.p).y += 5; toys.peony(V1, [3.2, 2.1, 0.5], { n: 170, speed: 38, life: 2.3, w: 0.55, g: 6 }); toys.burst('scrap', V1, 26, { a: GOLD, m: MAT.GOLD, speed: 15, size: 1.5, life: 6 }); k.cheer(V1, GOLD, 1.3); return; }
      const o = t.o, r = o.r, p = t.pos, c = hex(TIN[r.kinds[r.scene % 3]][0]);
      o.lies = true; o.v = 9; r.down++;
      for (const n in o.all) o.all[n].flash = 1.2;
      toys.burst('shard', p, 9, { a: c, m: MAT.CLAY, speed: 12, size: 0.9, r: 2, life: 3 }); toys.peony(p, c.map((x) => 0.4 + x * 2.2), { n: 26, speed: 15, life: 1.0, w: 0.34, g: 7 }); toys.ring(p, 2, 20, c.map((x) => x * 0.6), 0.7); fx.flash(p.x, p.y, p.z + 6, 46, [5, 3.6, 1.8]);
      if (r.down < N) return;
      // the whole row lies: a fanfare of light runs along it, and it comes back with something new
      r.wait = 1.1;
      if (k.running) k.bonus('row', Math.round((160 + 60 * r.i) * k.times / 5) * 5);
      G.play('range-gold', { volume: 0.7, rate: 1 + 0.12 * r.i }); G.play('horn', { volume: 0.10, rate: 2.2, pan: G.pan(C) });
      for (let i = 0; i < 12; i++) k.after(i * 0.05, () => { where((i / 5.5 - 1) * W2 * r.dir, r.y + 6, r.z + 3, st.w, V1); toys.peony(V1, [[2.8, 1.8, 0.5], [2.6, 0.8, 0.6], [0.8, 2.0, 2.4]][i % 3], { n: 14, speed: 12, life: 1.1, w: 0.36, g: 5 }); });
    },
    /** they all bow, the last lights go up on both sides, and the curtain closes */
    finale() { for (const r of rows) for (const o of r.list) o.lies = false; for (let i = 0; i < 8; i++) k.after(0.3 + i * 0.28, () => { where((i & 1 ? 1 : -1) * (W2 + 8), H2 + 16 + i * 1.5, 4, st.w, off); toys.peony(off, PEONY[i % 4], { n: 60, speed: 24, life: 1.7, w: 0.42, g: 6 }); G.play('range-lantern', { volume: 0.3, rate: 0.9 + 0.08 * i, pan: G.pan(off) }); }); },
    idle(dt) { shut = 0; if (k.R() < dt * 0.5) { const r = rows[Math.floor(k.R() * 3)], o = r.list[Math.floor(k.R() * N)]; if (!o.lies && r.down < 4) { o.lies = true; r.down++; k.after(2.5, () => { o.lies = false; r.down = Math.max(0, r.down - 1); }); } } },
    lamps(glow) { for (const b of bulbs) if (b.i % 2 === 0) glow(b.h.p, 2.4, 0.7 * b.h.glow * 0.5, 0.42 * b.h.glow * 0.5, 0.16, 1); },
    look() { for (let i = 0; i < 3; i++) place.spot?.(i, where((i - 1) * 32, -H2 + 6, 9, st.w, V1), 60, 2.2, 1.35, 0.6); },
  };
});
const PEONY = [[2.8, 1.8, 0.5], [2.6, 0.8, 0.6], [0.8, 2.0, 2.4], [1.6, 2.4, 0.9]];
