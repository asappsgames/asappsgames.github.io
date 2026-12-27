// What lives in the clockwork city (life.js, critters.js). Nobody here is of flesh: brass pigeons that fly up at every stroke, an iron cat on a ridge who watches them, three chimney sweeps who dance on the beat, a lamplighter on stilts along the canal,
// an airship with a sign of lamps, and the tin traveller, who is late for something. Only through the glass one sees what they are up to.
import { bird } from './beasts.js';
import { SKIN } from './critters.js';
import { traveller } from './finds.js';
import { clamp, damp, sstep } from './core.js';
import { tin } from './tin.js';
import { CANAL, EYE, street } from './city-map.js';

const { WET, METAL, GLOW } = SKIN, BRASS = '#d0a048', IRON = '#4a5260', DARK = '#2a2d36', TEAL = '#3f8f7c', CREAM = '#e9dfc6', AMBER = '#ffb84a', TAU = Math.PI * 2, wrap = (a) => a - TAU * Math.round(a / TAU);

/** sits and looks on; its tail keeps time. One metre high */
const cat = (c) => {
  c.joint('look', 1, [0, 0.62, 0.06]).joint('head', 0, [0, 0.66, 0.08], 'look').joint('tail', 1, [0, 0.08, -0.20]).joint('tip', 0, [0.09, 0.20, -0.72], 'tail').joint('wink', 3, [-0.056, 0.780, 0.185], 'head').joint('key', 2, [0, 0.38, -0.2]);
  const M = { m: METAL }, C = [IRON, DARK];
  c.tube([{ at: [0, 0.03, -0.10], r: [0.13, 0.14], c: C, j: null }, { at: [0, 0.09, -0.10], r: [0.175, 0.18] }, { at: [0, 0.22, -0.07], r: [0.185, 0.185] }, { at: [0, 0.40, -0.01], r: [0.150, 0.155] }, { at: [0, 0.55, 0.05], r: [0.110, 0.115] }, { at: [0, 0.67, 0.08], r: [0.080, 0.085] }], { n: 12, steps: 2, ...M });
  for (const [y, z, r] of [[0.30, -0.045, 0.178], [0.575, 0.055, 0.112]]) c.tube([{ at: [0, y - 0.014, z], r: r, c: BRASS, j: null }, { at: [0, y - 0.012, z], r: r + 0.012 }, { at: [0, y + 0.012, z], r: r + 0.010 }, { at: [0, y + 0.014, z], r: r - 0.004 }], { n: 12, steps: 1, ...M });
  c.tube([{ at: [0.070, 0.44, 0.09], r: 0.045, c: C, j: null }, { at: [0.078, 0.22, 0.14], r: 0.036 }, { at: [0.078, 0.05, 0.155], r: 0.034 }, { at: [0.078, 0.025, 0.20], r: [0.042, 0.026], c: BRASS }, { at: [0.078, 0.02, 0.235], r: [0.028, 0.014] }], { n: 7, steps: 2, mirror: true, ...M });
  c.ball([0.135, 0.15, 0.0], [0.085, 0.125, 0.155], IRON, { n: 9, mirror: true, ...M });
  c.tube([{ at: [0, 0.785, -0.055], r: 0.05, c: C, j: 'head' }, { at: [0, 0.79, 0.02], r: [0.125, 0.112] }, { at: [0, 0.785, 0.10], r: [0.140, 0.122] }, { at: [0, 0.765, 0.17], r: [0.108, 0.088] }, { at: [0, 0.742, 0.225], r: [0.058, 0.040], c: [BRASS, IRON] }, { at: [0, 0.742, 0.240], r: 0.02 }], { n: 12, steps: 2, ...M });
  c.tube([{ at: [0.080, 0.865, 0.05], r: [0.050, 0.022], c: IRON, j: 'head' }, { at: [0.098, 0.930, 0.045], r: [0.032, 0.014], c: BRASS }, { at: [0.112, 1.0, 0.04], r: 0.003 }], { n: 7, steps: 2, mirror: true, ...M });
  c.ball([0.056, 0.802, 0.186], [0.036, 0.041, 0.030], '#b8ff7a', { n: 8, j: 'head', m: GLOW, axis: [0, 0, 1] }).ball([-0.056, 0.802, 0.186], [0.036, 0.041, 0.030], '#b8ff7a', { n: 7, j: 'wink', m: GLOW, axis: [0, 0, 1] });
  for (const e of [-1, 0, 1]) c.tube([{ at: [0.05, 0.748 + e * 0.012, 0.215], r: 0.004, c: BRASS, j: 'head' }, { at: [0.20, 0.755 + e * 0.045, 0.20], r: 0.002 }], { n: 3, steps: 1, mirror: true, ...M });
  c.tube([{ at: [0, 0.07, -0.22], r: 0.036, c: C, j: 'tail' }, { at: [0.05, 0.05, -0.42], r: 0.034 }, { at: [0.10, 0.09, -0.62], r: 0.031, c: BRASS }, { at: [0.09, 0.22, -0.74], r: 0.028, c: C, j: 'tip', w: 0.7 }, { at: [0.06, 0.40, -0.72], r: 0.024, w: 1 }, { at: [0.05, 0.47, -0.65], r: 0.010, c: BRASS }], { n: 6, steps: 3, ...M });
  c.tube([{ at: [0, 0.38, -0.15], r: 0.018, c: BRASS, j: 'key' }, { at: [0, 0.38, -0.27], r: 0.016 }], { n: 5, steps: 1, ...M }).ball([0.055, 0.38, -0.28], [0.052, 0.038, 0.012], BRASS, { n: 7, j: 'key', axis: [1, 0, 0], mirror: true, ...M });
};
/** a kettle on two legs with a top hat and a brush longer than itself */
const sweep = (c) => {
  c.joint('look', 1, [0, 0.56, 0]).joint('hat', 0, [0, 0.80, -0.1], 'look').joint('brush', 0, [0, 0.45, 0.16]).joint('l', 0, [0.09, 0.20, 0]).joint('r', 0, [-0.09, 0.20, 0]).pairs({ l: 'r' });
  const M = { m: METAL };
  c.tube([{ at: [0, 0.17, 0], r: 0.08, c: DARK, j: null }, { at: [0, 0.19, 0], r: 0.17 }, { at: [0, 0.34, 0], r: 0.185 }, { at: [0, 0.355, 0], r: 0.192, c: BRASS }, { at: [0, 0.385, 0], r: 0.19 }, { at: [0, 0.40, 0], r: 0.175, c: IRON }, { at: [0, 0.52, 0], r: 0.12 }, { at: [0, 0.55, 0], r: 0.05 }], { n: 11, steps: 1, ...M });
  c.ball([0, 0.68, 0], [0.135, 0.125, 0.130], BRASS, { n: 11, j: 'look', ...M }).ball([0.052, 0.69, 0.115], [0.030, 0.030, 0.018], AMBER, { n: 7, j: 'look', m: GLOW, axis: [0, 0, 1], mirror: true });
  c.tube([{ at: [0, 0.775, 0], r: 0.185, c: DARK, j: 'hat' }, { at: [0, 0.79, 0], r: 0.185 }, { at: [0, 0.795, 0], r: 0.105 }, { at: [0, 0.83, 0], r: 0.106, c: '#b0452e' }, { at: [0, 0.86, 0], r: 0.106, c: DARK }, { at: [0, 1.03, 0], r: 0.120 }, { at: [0, 1.035, 0], r: 0.02 }], { n: 11, steps: 1, ...M });
  c.tube([{ at: [0.09, 0.20, 0], r: 0.03, c: DARK, j: 'l' }, { at: [0.10, 0.04, 0], r: 0.028 }, { at: [0.10, 0.02, 0.05], r: [0.045, 0.022], c: BRASS }, { at: [0.10, 0.015, 0.10], r: 0.02 }], { n: 6, steps: 1, mirror: true, ...M });
  c.tube([{ at: [0.15, 0.48, 0.02], r: 0.028, c: IRON, j: null }, { at: [0.15, 0.42, 0.13], r: 0.024 }, { at: [0.03, 0.45, 0.17], r: 0.028, c: BRASS }], { n: 6, steps: 2, mirror: true, ...M });
  c.tube([{ at: [0, -0.02, 0.17], r: 0.013, c: '#8a6238', j: 'brush' }, { at: [0, 1.42, 0.17], r: 0.012 }], { n: 5, steps: 1 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, x = Math.cos(a), z = Math.sin(a); c.sheet([{ pts: [[x * 0.02 - z * 0.02, 1.40, 0.17 + z * 0.02 + x * 0.02], [x * 0.02 + z * 0.02, 1.40, 0.17 + z * 0.02 - x * 0.02]], c: DARK, j: 'brush' }, { pts: [[x * 0.24 - z * 0.05, 1.47, 0.17 + z * 0.24 + x * 0.05], [x * 0.24 + z * 0.05, 1.47, 0.17 + z * 0.24 - x * 0.05]], c: '#17161a' }]); }
};
/** nine metres of lamplighter */
const lighter = (c) => {
  c.joint('a', 0, [0.5, 6.2, 0]).joint('b', 0, [-0.5, 6.2, 0]).joint('look', 1, [0, 7.7, 0]).joint('pole', 0, [-0.85, 7.1, 0.2]).pairs({ a: 'b' });
  const M = { m: METAL };
  c.tube([{ at: [0, 5.9, 0], r: 0.3, c: DARK, j: null }, { at: [0, 6.0, 0], r: 0.68 }, { at: [0, 6.7, 0], r: 0.74, c: TEAL }, { at: [0, 6.75, 0], r: 0.78, c: BRASS }, { at: [0, 6.95, 0], r: 0.76 }, { at: [0, 7.0, 0], r: 0.68, c: TEAL }, { at: [0, 7.6, 0], r: 0.34 }], { n: 10, steps: 1, ...M });
  c.ball([0, 8.1, 0], 0.48, BRASS, { n: 10, j: 'look', ...M }).ball([0.18, 8.15, 0.42], [0.11, 0.11, 0.06], AMBER, { n: 7, j: 'look', m: GLOW, axis: [0, 0, 1], mirror: true }).tube([{ at: [0, 8.42, 0], r: 0.62, c: DARK, j: 'look' }, { at: [0, 8.50, 0], r: 0.60 }, { at: [0, 9.1, 0], r: 0.04 }], { n: 10, steps: 1, ...M });
  c.tube([{ at: [0.5, 6.2, 0], r: 0.14, c: DARK, j: 'a' }, { at: [0.5, 5.6, 0], r: 0.16, c: BRASS }, { at: [0.5, 5.4, 0], r: 0.09, c: '#6b4a30' }, { at: [0.5, 0.25, 0], r: 0.08 }, { at: [0.5, 0.0, 0], r: 0.16, c: DARK }], { n: 6, steps: 1, mirror: true, ...M });
  c.tube([{ at: [-0.62, 7.25, 0], r: 0.13, c: IRON, j: 'pole' }, { at: [-0.85, 7.0, 0.35], r: 0.12, c: BRASS }], { n: 6, steps: 1, ...M }).tube([{ at: [-0.85, 5.4, -0.2], r: 0.06, c: '#6b4a30', j: 'pole' }, { at: [-0.85, 9.6, 1.4], r: 0.05 }], { n: 5, steps: 1 }).ball([-0.85, 9.9, 1.52], [0.26, 0.34, 0.26], AMBER, { n: 8, j: 'pole', m: GLOW });
};
/** sixty metres long. On its side a picture made of lamps: the moon and a star at midnight, a crown when the king is out */
const airship = (c) => {
  c.joint('prop', 2, [0, -8.8, -7]).joint('moon', 3, [8, 0, 0]).joint('crown', 3, [8, 0, 0]);
  const M = { m: METAL }, R = [[-30, 0.4], [-28.5, 1.6], [-22, 4.6], [-12, 7.1], [0, 8.0], [10, 7.6], [20, 5.6], [27, 2.6], [30, 0.3]], rad = (z) => { for (let i = 1; i < R.length; i++) if (z <= R[i][0]) { const k = (z - R[i - 1][0]) / (R[i][0] - R[i - 1][0]); return R[i - 1][1] + (R[i][1] - R[i - 1][1]) * k; } return 0; };
  c.tube(R.map(([z, r], i) => ({ at: [0, 0, z], r, c: i % 2 ? ['#54606e', '#3a3340'] : ['#465160', '#5a4632'], ...(i ? {} : { j: null }) })), { n: 16, steps: 2, ...M });
  for (const z of [-20, -10, 2, 14]) c.tube([{ at: [0, 0, z - 0.25], r: rad(z), c: BRASS, j: null }, { at: [0, 0, z - 0.2], r: rad(z) + 0.18 }, { at: [0, 0, z + 0.2], r: rad(z) + 0.18 }, { at: [0, 0, z + 0.25], r: rad(z) }], { n: 16, steps: 1, ...M });
  for (const [x, y] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) c.sheet([{ pts: [[x * 2, y * 2, -29], [x * 4, y * 4, -20]], c: TEAL, j: null }, { pts: [[x * 9, y * 9, -33], [x * 8.4, y * 8.4, -25]], c: BRASS }], M);
  c.tube([{ at: [0, -9.2, -8], r: [0.9, 0.7], c: BRASS, j: null }, { at: [0, -9.3, -6], r: [1.7, 1.4], c: [DARK, BRASS] }, { at: [0, -9.3, 6], r: [1.7, 1.4] }, { at: [0, -9.0, 9], r: [0.8, 0.6] }], { n: 9, steps: 1, sq: 4, ...M });
  for (let i = 0; i < 6; i++) c.ball([1.55, -9.1, -4.8 + i * 2], [0.24, 0.42, 0.55], AMBER, { n: 5, m: GLOW, mirror: true });
  for (const z of [-5, 5]) c.tube([{ at: [1.0, -8.2, z], r: 0.12, c: DARK, j: null }, { at: [2.4, -6.6, z], r: 0.12 }], { n: 4, steps: 1, mirror: true, ...M });
  for (const a of [0, 1.571, 3.142, 4.712]) { const x = Math.cos(a), y = Math.sin(a); c.sheet([{ pts: [[x * 0.2 - y * 0.2, -8.8 + y * 0.2 + x * 0.2, -9], [x * 0.2 + y * 0.2, -8.8 + y * 0.2 - x * 0.2, -9.2]], c: BRASS, j: 'prop' }, { pts: [[x * 2.8 - y * 0.35, -8.8 + y * 2.8 + x * 0.35, -9], [x * 2.8 + y * 0.35, -8.8 + y * 2.8 - x * 0.35, -9.3]], c: BRASS }], M); }
  for (const z of [-30.2, 30.2]) c.ball([0, 0, z], 0.7, z > 0 ? '#ff5a3a' : '#9ae0ff', { n: 6, m: GLOW });
  const dots = (list, j, col) => { for (const s of [1, -1]) for (const [z, y] of list) { const x = (Math.sqrt(Math.max(rad(z) ** 2 - y * y, 0)) + 0.35) * s, e = 0.36, w = (Z, Y) => [x, y + Y * e, (z + Z * e) * 1]; c.sheet([{ pts: [w(-1, 0), w(0, 1)], c: col, j }, { pts: [w(0, -1), w(1, 0)], c: col }], { m: GLOW }); } };
  const arc = (z0, y0, r, a, b, n) => Array.from({ length: n }, (_, i) => { const t = (a + (b - a) * i / (n - 1)) * Math.PI / 180; return [z0 + Math.cos(t) * r, y0 + Math.sin(t) * r]; });
  dots([...arc(-6, 0.4, 5.0, 55, 305, 20), ...arc(-3.2, 0.4, 4.3, 77, 283, 15), ...Array.from({ length: 20 }, (_, i) => { const k = i / 4, n = Math.floor(k), f = k - n, p = (m) => { const t = Math.PI / 2 + m * Math.PI / 2.5 * 2; return [8 + Math.cos(t) * 3.4, 0.6 + Math.sin(t) * 3.4]; }, a = p(n), b = p(n + 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; })], 'moon', '#ffe7a8');
  const P = [[-9, 3.4], [-6.6, -0.6], [-3.4, 3.8], [0, -0.4], [3.4, 3.8], [6.6, -0.6], [9, 3.4], [7.8, -4.2], [-7.8, -4.2], [-9, 3.4]]; dots(P.slice(1).flatMap((b, i) => { const a = P[i], n = i === 7 ? 9 : 5; return Array.from({ length: n }, (_, q) => [a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n]); }), 'crown', '#ff9a4a');
};
/** what the traveller has with him tonight: an alarm clock as large as himself, and a cup of oil */
const late = (c) => {
  const Z = { m: METAL, axis: [0, 0, 1] };
  c.tube([{ at: [0.56, 0.36, -0.12], r: 0.06, c: BRASS, j: 'more' }, { at: [0.56, 0.36, -0.10], r: 0.27 }, { at: [0.56, 0.36, 0.06], r: 0.29 }, { at: [0.56, 0.36, 0.08], r: 0.26 }], { n: 14, steps: 1, m: METAL, side: [1, 0, 0] }).ball([0.56, 0.36, 0.075], [0.245, 0.245, 0.02], CREAM, { n: 14, j: 'more', ...Z });
  for (const s of [-1, 1]) c.ball([0.56 + s * 0.17, 0.66, -0.02], [0.10, 0.08, 0.10], BRASS, { n: 8, j: 'more', m: METAL }).tube([{ at: [0.56 + s * 0.13, 0.14, 0], r: 0.02, c: BRASS, j: 'more' }, { at: [0.56 + s * 0.20, 0.0, 0], r: 0.025 }], { n: 5, steps: 1, m: METAL });
  c.tube([{ at: [0.56, 0.36, 0.105], r: 0.014, c: DARK, j: 'more' }, { at: [0.555, 0.55, 0.105], r: 0.006 }], { n: 4, steps: 1 }).tube([{ at: [0.56, 0.36, 0.105], r: 0.016, c: DARK, j: 'more' }, { at: [0.49, 0.48, 0.105], r: 0.009 }], { n: 4, steps: 1 }).ball([0.56, 0.36, 0.11], 0.022, '#b0452e', { n: 6, j: 'more', m: METAL });
  c.tube([{ at: [-0.235, 0.30, 0.05], r: 0.045, c: TEAL, j: 'prop' }, { at: [-0.235, 0.41, 0.05], r: 0.055 }, { at: [-0.235, 0.41, 0.05], r: 0.03, c: DARK }], { n: 8, steps: 1, m: METAL });
};

export const SHAPES = { pigeon: bird({ top: '#a8834a', under: '#6f7a86', wing: '#8d9099', wingUnder: '#c29a52', tips: '#3b3a40', beak: '#e8b45a', head: '#3f8f7c', crown: '#3f8f7c', span: 0.46, chord: 0.19, long: 0.36, fat: 1.45, fingers: 0.25, legs: 0.05, legCol: '#d0a048', tail: 0.15, bill: 0.035, m: METAL }), cat, sweep, lighter, airship, tin: traveller(late) };
void WET;

/** plan: the houses (city-map.js); clear(p): can the rifle see it?; midnight(): which of the two nights; beat(): the clock everything keeps time by */
export function cityLife({ houses }, { clear, midnight, beat }) {
  // ridges that the rifle sees when it looks straight at the clock or the hill; who sits where was chosen by hand, the houses only tell how high
  const R = houses.filter((h) => h.ridge && h.dist < 620).map((h) => { const [a, b] = h.ridge; return { h, a, b, m: a.map((v, i) => (v + b[i]) / 2), used: false }; }).filter((r) => clear(r.m));
  const at = (x, z) => { const r = R.filter((q) => !q.used).sort((p, q) => Math.hypot(p.m[0] - x, p.m[2] - z) - Math.hypot(q.m[0] - x, q.m[2] - z))[0]; if (r) r.used = true; return r; };
  const on = (r, k, up = 0) => [r.a[0] + (r.b[0] - r.a[0]) * k, r.a[1] + (r.b[1] - r.a[1]) * k + 0.35 + up, r.a[2] + (r.b[2] - r.a[2]) * k], along = (r) => Math.atan2(r.b[0] - r.a[0], r.b[2] - r.a[2]);
  const seats = (r, n) => Array.from({ length: n }, (_, i) => on(r, 0.10 + 0.8 * (i + 0.5) / n));
  const p1 = at(-104, -373), pc = at(-109, -410), ps = at(-113, -443), p2 = at(118, -493), pt = at(-137, -384);
  const finds = [], birds = [];
  for (const [r, n] of [[p1, 11], [p2, 9]]) if (r) birds.push({ kind: 'pigeon', n, home: r.m, seats: seats(r, n), ring: 34, up: 20, flat: 0.8, pace: 13, beat: 3.6, glide: 0.3, size: 5.2 });
  if (pc) finds.push({ id: 'city-cat', kind: 'cat', at: on(pc, 0.62), turn: along(pc), size: 6.6, r: 1.2, mid: 0.5, step(o, w, life) {
    // its tail beats time; it looks after the birds, and after whoever looks at it. Then one eye closes
    const { a, n } = o, b = beat(), prey = life.flocks[0], EP = life.G.gun.EP, sees = o.seen > 0.9, to = sees ? EP : prey ? prey.wild > 0.1 ? prey.at : prey.home : EP, bang = life.heard < 2.5;
    o.lk = damp(o.lk || 0, clamp(wrap(Math.atan2(to.x - o.p.x, to.z - o.p.z) - o.turn), -1.5, 1.5), sees || bang ? 9 : 2.4, w); a[n.look] = o.lk;
    a[n.head] = damp(a[n.head], sees ? -0.10 : bang ? -0.25 : 0.12 + 0.08 * Math.sin(o.t * 0.4), 5, w); a[n.tail] = 0.42 * Math.sin(Math.PI * b); a[n.tip] = 0.30 * Math.sin(Math.PI * b - 0.9); a[n.key] = o.t * 1.2;
    const blink = o.seen > 2.0 && o.seen < 2.5; a[n.wink] = damp(a[n.wink], blink ? 0.06 : 1, 24, w); o.nod = bang ? 0.05 : 0;
  } });
  if (ps) for (let i = 0; i < 3; i++) finds.push({ ...(i === 1 ? { id: 'city-sweeps' } : {}), kind: 'sweep', at: on(ps, 0.26 + 0.24 * i), size: 5.4, r: 1.0, mid: 0.6, seed: 0.2 + 0.3 * i, turn: Math.atan2(EYE[0] - ps.m[0], EYE[2] - ps.m[2]), step(o, w, life) {
    // step, step, hop, turn: three sweeps on one roof, all on the beat. When it bangs they hold their hats
    const { a, n } = o, b = beat(), u = ((b % 4) + 4) % 4, k = u % 1, y0 = o.y0 ??= o.p.y, t0 = o.t0 ??= o.turn, scared = life.heard < 2.2 ? 1 : 0; o.fear = damp(o.fear || 0, scared, scared ? 12 : 2, w);
    const go = 1 - o.fear, lean = (u < 1 ? -1 : u < 2 ? 1 : 0) * Math.sin(Math.PI * k), hop = u >= 2 && u < 3 ? Math.sin(Math.PI * k) : 0.12 * Math.sin(Math.PI * k);
    o.p.y = y0 + hop * 2.0 * go; o.roll = lean * 0.24 * go; o.turn = t0 + (u >= 3 ? TAU * sstep(0, 0.85, k) : 0) * go; a[n.l] = lean * 0.7 * go; a[n.r] = -lean * 0.7 * go; a[n.brush] = (0.30 + 0.22 * Math.sin(Math.PI * b)) * go; a[n.hat] = -0.75 * (o.seen > 0.8 ? sstep(0.8, 1.2, o.seen) * (0.6 + 0.4 * Math.sin(o.t * 5)) : 0) * go + 0.12 * o.fear; a[n.look] = 0.3 * lean;
  } });
  if (pt) finds.push({ id: 'city-traveller', waves: true, kind: 'tin', at: on(pt, 0.4, -0.25), turn: Math.atan2(EYE[0] - pt.m[0], EYE[2] - pt.m[2]) + 0.5, size: 3.4, r: 1.2, mid: 0.5, step(o, w, life) {
    // he waits for something to ring. When it does he spills his oil
    const r = o.t % 26, rings = r > 22 && r < 24.5; tin(o, w, life, { ll: -1.45, lr: -1.40, lk: 1.25 + 0.2 * Math.sin(o.t * 1.4), lq: 1.25 + 0.2 * Math.sin(o.t * 1.4 + 2), al: -0.5, ae: -0.5, ar: -0.65 - 0.35 * sstep(12, 13, o.t % 19) * sstep(16, 15, o.t % 19), ax: -0.8, prop: 1.4 }); o.a[o.n.more] = rings ? 0.09 * Math.sin(o.t * 60) : 0; if (rings) { o.a[o.n.look] = 0.9; o.roll += 0.05 * Math.sin(o.t * 40); }
  } });
  // along the quay and back again
  const quay = (s, q) => [s * CANAL.dir[0] - q * CANAL.dir[1], s * CANAL.dir[1] + q * CANAL.dir[0]];
  finds.push({ kind: 'lighter', at: [0, 0, 0], size: 1.25, r: 6, mid: 5, step(o, w) {
    const { a, n } = o, L = 330, s = (o.s = (o.s ?? 40) + w * 2.6) % (2 * L), back = s > L, m = 165 + (back ? 2 * L - s : s), [x, z] = quay(m, -(CANAL.half + 8.5)), wait = Math.abs((o.s % 26) - 13) < 2.2 ? 1 : 0;
    o.p.set(x, street(x, z), z); if (wait) o.s -= w * 2.35; o.turn = damp(o.turn, back ? Math.atan2(-CANAL.dir[0], -CANAL.dir[1]) : Math.atan2(CANAL.dir[0], CANAL.dir[1]) , 2, w); const g = Math.sin(o.s * 1.15) * (1 - wait * 0.9); a[n.a] = 0.24 * g; a[n.b] = -0.24 * g; a[n.pole] = 0.12 - 0.5 * wait; a[n.look] = wait ? 0.8 : 0.25 * Math.sin(o.t * 0.6); o.roll = 0.03 * g;
  } });
  finds.push({ kind: 'airship', far: true, at: [-520, 596, -1080], size: 1.25, r: 32, mid: 0, turn: Math.PI / 2, step(o, w, life) {
    const { a, n } = o; o.p.x += (5.5 + 1.2 * Math.sin(o.t * 0.1)) * w; if (o.p.x > 1050) o.p.x = -1050; o.p.y = 596 + 6 * Math.sin(o.t * 0.21); o.nod = 0.02 * Math.sin(o.t * 0.33); o.roll = 0.015 * Math.sin(o.t * 0.5 + life.wind); a[n.prop] = o.t * 7;
    const m = midnight(), blink = Math.sin(o.t * 2.1) > -0.86 ? 1 : 0.001; a[n.moon] = m ? blink : 0.001; a[n.crown] = m ? 0.001 : blink;
  } });
  return { shapes: SHAPES, seed: 23, kinds: { pigeon: 22, cat: 1, sweep: 3, tin: 1, lighter: 1, airship: 1 }, birds, finds };
}
