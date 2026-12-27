// The small surprises that one finds only through the glass, as shapes for Clay (critters.js): the tin traveller, who sits somewhere in every place and has something else with him each time, and what else a place hides.
// The traveller's joints: look (turns), head (nods), al ae ar ax (left arm, its elbow, right arm, its elbow: nod), lift (left arm sideways), key (turns in his back), ll lk lr lq (legs, knees), prop (whatever he holds; nods with the right hand)
import { SKIN } from './critters.js';

const { FUR, WET, HORN, METAL, GLOW, CLOTH } = SKIN, TEAL = '#3f8f8a', DEEP = '#2c6a68', CREAM = '#e9dfc6', BRASS = '#d0a048', DARK = '#33302f', RED = '#c4452e';
const TAU = Math.PI * 2;

/** with: what he has brought. (clay) => more shapes; they may hang on the joints 'prop' (in the right hand), 'body' (null) or 'look' (his head) */
export const traveller = (extra) => (c) => {
  c.joint('look', 1, [0, 0.80, 0]).joint('head', 0, [0, 0.82, 0], 'look').joint('lift', 2, [0.215, 0.70, 0]).joint('al', 0, [0.215, 0.70, 0], 'lift').joint('ae', 0, [0.235, 0.52, 0], 'al').joint('ar', 0, [-0.215, 0.70, 0]).joint('ax', 0, [-0.235, 0.52, 0], 'ar').joint('prop', 0, [-0.235, 0.36, 0], 'ax');
  c.joint('key', 2, [0, 0.60, -0.17]).joint('ll', 0, [0.09, 0.40, 0]).joint('lk', 0, [0.09, 0.22, 0], 'll').joint('lr', 0, [-0.09, 0.40, 0]).joint('lq', 0, [-0.09, 0.22, 0], 'lr').joint('more', 1, [0, 0, 0]);
  const B = { m: METAL, sq: 5 };
  c.tube([{ at: [0, 0.385, 0], r: [0.10, 0.07], c: TEAL, j: null }, { at: [0, 0.392, 0], r: [0.165, 0.125] }, { at: [0, 0.425, 0], r: [0.180, 0.140] }, { at: [0, 0.440, 0], r: [0.183, 0.143], c: BRASS }, { at: [0, 0.470, 0], r: [0.183, 0.143], c: BRASS }, { at: [0, 0.485, 0], r: [0.180, 0.140], c: TEAL }, { at: [0, 0.70, 0], r: [0.180, 0.140] }, { at: [0, 0.748, 0], r: [0.158, 0.120] }, { at: [0, 0.756, 0], r: [0.09, 0.07] }], { ...B, n: 12, steps: 1 });
  // a window in his chest with a small warm light, two rivets
  c.ball([0, 0.60, 0.137], [0.066, 0.066, 0.016], BRASS, { n: 9, m: METAL, axis: [0, 0, 1] }).ball([0, 0.60, 0.148], [0.046, 0.046, 0.012], '#ffb84a', { n: 8, m: GLOW, axis: [0, 0, 1] }).ball([0.14, 0.71, 0.128], 0.012, BRASS, { n: 5, m: METAL, mirror: true });
  c.tube([{ at: [0, 0.75, 0], r: 0.055, c: DARK, j: 'look' }, { at: [0, 0.81, 0], r: 0.050 }], { n: 7, steps: 1, m: METAL });
  c.tube([{ at: [0, 0.805, 0], r: [0.08, 0.07], c: CREAM, j: 'head' }, { at: [0, 0.812, 0], r: [0.135, 0.115] }, { at: [0, 0.86, 0], r: [0.150, 0.128] }, { at: [0, 0.98, 0], r: [0.148, 0.126] }, { at: [0, 1.04, 0], r: [0.112, 0.096], c: TEAL }, { at: [0, 1.066, 0], r: [0.05, 0.045] }], { ...B, sq: 3.6, n: 12, steps: 1 });
  c.ball([0.060, 0.935, 0.120], [0.045, 0.045, 0.026], BRASS, { n: 9, j: 'head', m: METAL, axis: [0, 0, 1], mirror: true }).ball([0.060, 0.935, 0.136], [0.032, 0.032, 0.018], '#ffd98a', { n: 8, j: 'head', m: GLOW, axis: [0, 0, 1], mirror: true });
  c.tube([{ at: [-0.05, 0.858, 0.126], r: 0.009, c: DARK, j: 'head' }, { at: [0, 0.848, 0.131], r: 0.010 }, { at: [0.05, 0.858, 0.126], r: 0.009 }], { n: 5, steps: 2, side: [0, 0, 1], m: METAL });
  c.ball([0.155, 0.92, 0], [0.022, 0.040, 0.040], BRASS, { n: 7, j: 'head', m: METAL, axis: [1, 0, 0], mirror: true });
  c.tube([{ at: [0.04, 1.05, 0], r: 0.008, c: BRASS, j: 'head' }, { at: [0.05, 1.13, -0.005], r: 0.006 }, { at: [0.075, 1.19, -0.015], r: 0.005 }], { n: 5, steps: 2, m: METAL }).ball([0.080, 1.205, -0.017], 0.022, '#ff6a3a', { n: 6, j: 'head', m: GLOW });
  c.pairs({ al: 'ar', ae: 'ax', ll: 'lr', lk: 'lq' });
  c.ball([0.205, 0.70, 0], 0.040, BRASS, { n: 7, j: 'al', m: METAL, mirror: true });
  c.tube([{ at: [0.220, 0.69, 0], r: 0.024, c: DARK, j: 'al' }, { at: [0.235, 0.56, 0], r: 0.023 }, { at: [0.235, 0.50, 0], r: 0.026, c: BRASS, j: 'ae', w: 0.6 }, { at: [0.235, 0.42, 0.005], r: 0.034, c: TEAL, w: 1 }, { at: [0.235, 0.385, 0.005], r: 0.038 }, { at: [0.235, 0.375, 0.005], r: 0.020, c: DARK }], { n: 7, steps: 2, mirror: true, m: METAL });
  c.tube([{ at: [0.225, 0.385, 0.012], r: 0.016, c: DARK, j: 'ae' }, { at: [0.215, 0.345, 0.030], r: 0.014 }, { at: [0.228, 0.315, 0.026], r: 0.008 }], { n: 5, steps: 2, mirror: true, m: METAL });
  c.tube([{ at: [0.09, 0.40, 0], r: 0.030, c: DARK, j: 'll' }, { at: [0.09, 0.27, 0], r: 0.026 }, { at: [0.09, 0.21, 0], r: 0.029, c: BRASS, j: 'lk', w: 0.6 }, { at: [0.09, 0.10, 0], r: 0.036, c: TEAL, w: 1 }, { at: [0.09, 0.055, 0], r: 0.044, c: DEEP }], { n: 7, steps: 2, mirror: true, m: METAL });
  c.tube([{ at: [0.09, 0.030, -0.055], r: [0.04, 0.026], c: DEEP, j: 'lk' }, { at: [0.09, 0.034, 0.0], r: [0.056, 0.036] }, { at: [0.09, 0.030, 0.085], r: [0.054, 0.028], c: BRASS }, { at: [0.09, 0.024, 0.115], r: [0.030, 0.016] }], { n: 8, steps: 1, mirror: true, m: METAL, sq: 3 });
  c.tube([{ at: [0, 0.60, -0.14], r: 0.018, c: BRASS, j: 'key' }, { at: [0, 0.60, -0.235], r: 0.016 }], { n: 6, steps: 1, m: METAL }).ball([0.052, 0.60, -0.245], [0.050, 0.036, 0.012], BRASS, { n: 7, j: 'key', m: METAL, axis: [1, 0, 0], mirror: true });
  extra?.(c);
};

/** a fishing rod with its line; long: how far down the line hangs */
export const rod = (long = 9) => (c) => {
  c.tube([{ at: [-0.235, 0.33, -0.10], r: 0.016, c: '#6b4426', j: 'prop' }, { at: [-0.235, 0.36, 0.12], r: 0.015 }, { at: [-0.235, 0.52, 0.80], r: 0.011, c: '#b98a4c' }, { at: [-0.235, 0.66, 1.45], r: 0.007 }, { at: [-0.235, 0.68, 1.95], r: 0.004 }], { n: 5, steps: 3 });
  c.tube([{ at: [-0.235, 0.68, 1.95], r: 0.006, c: '#f2ede0', j: 'prop' }, { at: [-0.235, 0.68 - long * 0.5, 2.02], r: 0.006 }, { at: [-0.235, 0.68 - long, 2.0], r: 0.006 }], { n: 3, steps: 2 });
  c.ball([-0.235, 0.68 - long, 2.0], [0.05, 0.07, 0.05], RED, { n: 7, j: 'prop', m: WET });
  // what he has caught so far: an old boot
  c.tube([{ at: [0.46, 0.02, 0.05], r: [0.05, 0.02], c: '#4a3020', j: null }, { at: [0.46, 0.05, 0.02], r: [0.055, 0.045] }, { at: [0.46, 0.11, -0.03], r: [0.048, 0.045] }, { at: [0.46, 0.20, -0.04], r: [0.055, 0.052], c: '#5d3d28' }, { at: [0.46, 0.21, -0.04], r: [0.040, 0.038], c: '#1f1512' }], { n: 8, steps: 2 });
};
/** a big striped sunshade over a folding chair */
export const sunshade = (a = '#d8482f', b = '#f4ead2') => (c) => {
  const N = 16, top = [0.42, 2.05, -0.10];
  c.tube([{ at: [0.42, 0, -0.10], r: 0.022, c: '#e8dcc0', j: null }, { at: top, r: 0.020 }], { n: 6, steps: 1 });
  for (let i = 0; i < N; i++) { const s = (k, r, y) => [top[0] + Math.cos(k / N * TAU) * r, y, top[2] + Math.sin(k / N * TAU) * r]; c.sheet([{ pts: [s(i, 0.02, 2.10), s(i, 0.62, 1.94), s(i, 1.12, 1.62)], c: i % 2 ? a : b, j: null }, { pts: [s(i + 1, 0.02, 2.10), s(i + 1, 0.62, 1.94), s(i + 1, 1.12, 1.62)], c: i % 2 ? a : b }], { m: CLOTH }); }
};
export const chair = (a = '#2f7fb0', b = '#f4ead2') => (c) => {
  for (const x of [-0.26, 0.26]) c.tube([{ at: [x, 0.02, 0.42], r: 0.018, c: '#b98a4c', j: null }, { at: [x, 0.36, -0.06], r: 0.018 }, { at: [x, 0.92, -0.52], r: 0.018 }], { n: 5, steps: 1 }).tube([{ at: [x, 0.02, -0.42], r: 0.018, c: '#a87a40', j: null }, { at: [x, 0.40, 0.30], r: 0.018 }], { n: 5, steps: 1 });
  for (let i = 0; i < 4; i++) { const y = (k) => -0.25 + k * 0.125; c.sheet([{ pts: [[y(i), 0.37, 0.28], [y(i), 0.26, 0.02], [y(i), 0.52, -0.22], [y(i), 0.88, -0.50]], c: i % 2 ? a : b, j: null }, { pts: [[y(i + 1), 0.37, 0.28], [y(i + 1), 0.26, 0.02], [y(i + 1), 0.52, -0.22], [y(i + 1), 0.88, -0.50]], c: i % 2 ? a : b }], { m: CLOTH }); }
};
/** a red scarf and a woollen hat for the cold */
export const winter = (c) => {
  c.tube(Array.from({ length: 9 }, (_, i) => ({ at: [Math.cos(i / 8 * TAU) * 0.105, 0.785 + 0.012 * Math.sin(i * 2), Math.sin(i / 8 * TAU) * 0.095], r: [0.042, 0.032], c: RED, j: 'look' })), { n: 6, steps: 1 });
  c.tube([{ at: [0.07, 0.77, 0.10], r: [0.045, 0.018], c: RED, j: 'look' }, { at: [0.10, 0.62, 0.165], r: [0.050, 0.014] }, { at: [0.12, 0.48, 0.16], r: [0.046, 0.012], c: '#f2e6cf' }], { n: 6, steps: 2 });
  c.tube([{ at: [0, 1.00, 0], r: [0.165, 0.145], c: '#f2e6cf', j: 'head' }, { at: [0, 1.055, 0], r: [0.160, 0.140] }, { at: [0, 1.06, 0], r: [0.145, 0.125], c: RED }, { at: [0, 1.17, 0], r: [0.105, 0.092] }, { at: [0, 1.235, -0.01], r: [0.03, 0.03] }], { n: 10, steps: 2 }).ball([0, 1.255, -0.012], 0.048, '#f2e6cf', { n: 7, j: 'head' });
};
/** a yellow umbrella in the right hand */
export const umbrella = (a = '#f0b429', b = '#e28f1c') => (c) => {
  c.tube([{ at: [-0.235, 0.24, 0.02], r: 0.012, c: '#5a3a22', j: 'prop' }, { at: [-0.235, 1.62, 0.02], r: 0.010 }], { n: 5, steps: 1 });
  const N = 10, s = (k, r, y) => [-0.235 + Math.cos(k / N * TAU) * r, y, 0.02 + Math.sin(k / N * TAU) * r];
  for (let i = 0; i < N; i++) c.sheet([{ pts: [s(i, 0.01, 1.64), s(i, 0.36, 1.54), s(i, 0.64, 1.30)], c: i % 2 ? a : b, j: 'prop' }, { pts: [s(i + 1, 0.01, 1.64), s(i + 1, 0.36, 1.54), s(i + 1, 0.64, 1.30)], c: i % 2 ? a : b }], { m: CLOTH });
};

/** a balloon in patches of cloth with a basket. flame: its burner (size) */
export const balloon = (A = '#d8452c', B = '#f3d9a0', C = '#2f7f8c') => (c) => {
  c.joint('flame', 3, [0, 3.0, 0]);
  const N = 16, line = [[0.75, 4.2], [1.9, 5.4], [3.7, 7.6], [4.55, 10.0], [4.35, 12.2], [3.1, 14.0], [1.4, 15.0], [0.05, 15.25]];
  for (let i = 0; i < N; i++) { const at = (k, [r, y]) => [Math.cos(k / N * TAU) * r, y, Math.sin(k / N * TAU) * r]; for (let k = 0; k < line.length - 1; k++) { const col = k === 3 ? C : (i >> 1) % 2 ? A : B; c.sheet([{ pts: [at(i, line[k]), at(i + 0.5, line[k]), at(i + 1, line[k])], c: col, j: null }, { pts: [at(i, line[k + 1]), at(i + 0.5, line[k + 1]), at(i + 1, line[k + 1])], c: col }], { m: CLOTH }); } }
  c.tube([{ at: [0, 0, 0], r: 0.55, c: '#7a4f2a' }, { at: [0, 0.05, 0], r: 0.72, c: '#a87440' }, { at: [0, 1.05, 0], r: 0.80, c: '#b9824a' }, { at: [0, 1.12, 0], r: 0.86, c: '#6b4426' }, { at: [0, 1.13, 0], r: 0.66, c: '#3a2618' }], { n: 10, steps: 1, sq: 4 });
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) c.tube([{ at: [x * 0.55, 1.1, z * 0.55], r: 0.03, c: '#4a3a2a' }, { at: [x * 0.62, 4.3, z * 0.62], r: 0.03 }], { n: 4, steps: 1 });
  c.tube([{ at: [0, 2.7, 0], r: 0.16, c: BRASS }, { at: [0, 3.0, 0], r: 0.20 }], { n: 7, steps: 1, m: METAL }).tube([{ at: [0, 3.0, 0], r: 0.12, c: '#8ac4ff', j: 'flame' }, { at: [0, 3.5, 0], r: 0.24, c: '#ffd070' }, { at: [0, 4.4, 0], r: 0.13, c: '#ff8a2a' }, { at: [0, 4.9, 0], r: 0.01 }], { n: 7, steps: 2, m: GLOW });
};

/** the bones of a long-necked giant in the rock: lies in the plane of x and y, looks out along +z, 11 m long */
export const fossil = (c) => {
  const O = { m: HORN }, col = '#fbe6bd', old = '#dcbf8a', at = (t) => { const x = -5.4 + t * 10.6; return [x, t < 0.5 ? 0.5 * Math.sin(t * 3.4) + 0.25 : 0.75 + (t - 0.5) ** 1.5 * 6.4 * (1 - 0.25 * (t - 0.5)), 0]; };
  for (let i = 0; i <= 34; i++) { const t = i / 34, p = at(t), s = 0.075 + 0.17 * Math.exp(-(((t - 0.46) / 0.17) ** 2)) + (t > 0.62 ? 0.045 : 0); c.ball([p[0], p[1], 0], [s * 1.02, s * 0.95, s], i % 3 ? col : old, { n: 6, ...O }); c.tube([{ at: [p[0], p[1] + s * 0.6, 0], r: s * 0.34, c: col }, { at: [p[0] - 0.05, p[1] + s * 2.1, 0], r: s * 0.13 }], { n: 4, steps: 1, side: [0, 0, 1], ...O }); }
  for (let i = 0; i < 10; i++) { const t = 0.35 + i * 0.024, p = at(t), L = 1.75 * Math.sin((i + 1.6) / 12.5 * Math.PI) + 0.25; c.tube([{ at: [p[0], p[1], 0.05], r: 0.065, c: col }, { at: [p[0] + 0.16, p[1] - L * 0.35, 0.22], r: 0.060 }, { at: [p[0] + 0.10, p[1] - L * 0.80, 0.18], r: 0.048 }, { at: [p[0] - 0.12, p[1] - L * 1.08, 0.04], r: 0.022, c: old }], { n: 5, steps: 2, side: [0, 0, 1], ...O }); }
  for (const [t, dx, L] of [[0.335, -0.2, 2.5], [0.36, 0.5, 2.3], [0.60, 0.15, 2.2], [0.615, 0.75, 2.0]]) { const p = at(t); c.tube([{ at: [p[0], p[1] - 0.15, 0.08], r: 0.17, c: col }, { at: [p[0] + dx * 0.4, p[1] - L * 0.28, 0.12], r: 0.095 }, { at: [p[0] + dx, p[1] - L * 0.55, 0.12], r: 0.135 }, { at: [p[0] + dx * 0.7, p[1] - L * 0.78, 0.10], r: 0.075 }, { at: [p[0] + dx * 0.55, p[1] - L, 0.06], r: 0.115, c: old }], { n: 6, steps: 2, side: [0, 0, 1], ...O }); for (const k of [-1, 0, 1]) c.tube([{ at: [p[0] + dx * 0.55, p[1] - L, 0.06], r: 0.06, c: old }, { at: [p[0] + dx * 0.55 + k * 0.16 + 0.08, p[1] - L - 0.24, 0.06], r: 0.025 }], { n: 4, steps: 1, side: [0, 0, 1], ...O }); }
  const h = at(1);
  c.tube([{ at: [h[0] - 0.05, h[1] + 0.02, 0], r: 0.14, c: col }, { at: [h[0] + 0.20, h[1] + 0.08, 0.04], r: [0.24, 0.21] }, { at: [h[0] + 0.55, h[1] - 0.03, 0.05], r: [0.18, 0.15] }, { at: [h[0] + 0.88, h[1] - 0.16, 0.04], r: [0.11, 0.09], c: old }, { at: [h[0] + 0.95, h[1] - 0.19, 0.04], r: 0.03 }], { n: 8, steps: 2, side: [0, 0, 1], ...O });
  c.tube([{ at: [h[0] + 0.12, h[1] - 0.18, 0.04], r: 0.055, c: old }, { at: [h[0] + 0.50, h[1] - 0.36, 0.05], r: 0.065 }, { at: [h[0] + 0.84, h[1] - 0.40, 0.04], r: 0.03 }], { n: 5, steps: 2, side: [0, 0, 1], ...O }).ball([h[0] + 0.24, h[1] + 0.12, 0.215], [0.075, 0.075, 0.03], '#2a1c14', { n: 7 });
};

/** a mammoth deep in the ice: only a dark shape, flat, looks along +x. eye: size of a small light in its eye */
export const mammoth = (c) => {
  c.joint('eye', 3, [1.62, 2.30, 0.10]);
  const D = '#2f6a92', E = '#26587c', T = '#a9d3de', O = { m: FUR, side: [0, 0, 1] }, f = 0.10;      // f: how thick it is
  c.tube([{ at: [-1.75, 1.35, 0], r: [f * 0.4, 0.20], c: D, j: null }, { at: [-1.55, 1.75, 0], r: [f, 0.62] }, { at: [-0.75, 2.05, 0], r: [f, 0.86] }, { at: [0.20, 2.25, 0], r: [f, 0.98] }, { at: [0.85, 2.52, 0], r: [f, 0.84] }, { at: [1.25, 2.55, 0], r: [f, 0.62] }], { ...O, n: 10, steps: 2 });
  c.tube([{ at: [0.95, 2.62, 0.02], r: [f, 0.42], c: D }, { at: [1.45, 2.62, 0.02], r: [f, 0.66] }, { at: [1.82, 2.20, 0.02], r: [f, 0.40] }, { at: [2.02, 1.55, 0.02], r: [f * 0.8, 0.22] }, { at: [2.06, 0.85, 0.02], r: [f * 0.7, 0.16] }, { at: [2.22, 0.36, 0.02], r: [f * 0.6, 0.12] }, { at: [2.50, 0.30, 0.02], r: [f * 0.4, 0.06] }], { ...O, n: 8, steps: 2 });
  for (const [x, dx] of [[-1.35, -0.05], [-0.85, 0.12], [0.55, 0.05], [0.98, -0.10]]) c.tube([{ at: [x, 1.75, 0], r: [f, 0.36], c: D }, { at: [x + dx * 0.5, 0.90, 0], r: [f, 0.24], c: E }, { at: [x + dx, 0.20, 0], r: [f, 0.22] }, { at: [x + dx, 0.02, 0], r: [f, 0.25] }], { ...O, n: 6, steps: 2 });
  // long hair under the belly
  for (let i = 0; i < 11; i++) { const x = -1.35 + i * 0.24; c.tube([{ at: [x, 1.45, 0.02], r: [0.03, 0.13], c: E }, { at: [x - 0.05, 0.95 - 0.18 * Math.sin(i * 2.3), 0.02], r: [0.02, 0.05] }, { at: [x - 0.09, 0.70 - 0.2 * Math.sin(i * 2.3), 0.02], r: 0.008 }], { ...O, n: 4, steps: 1 }); }
  for (const [z, k] of [[0.10, 1], [0.03, 0.86]]) c.tube([{ at: [1.78, 1.95, z], r: 0.085, c: T }, { at: [2.15, 1.35, z], r: 0.085 }, { at: [2.72, 1.12 * k, z], r: 0.070 }, { at: [3.10, 1.45 * k, z], r: 0.045 }, { at: [3.02, 1.92 * k, z], r: 0.012 }], { m: WET, side: [0, 0, 1], n: 6, steps: 3 });
  c.ball([1.62, 2.30, 0.12], [0.055, 0.045, 0.03], '#ffcf6a', { n: 6, m: GLOW, j: 'eye' });
};

/** somebody large and white who does not want to be seen. Joints: look, head, al ae ar ax (arms), all: stands up out of the snow */
export const yeti = (c) => {
  c.joint('look', 1, [0, 1.95, 0]).joint('head', 0, [0, 2.0, 0], 'look').joint('al', 0, [0.52, 1.72, 0]).joint('ae', 0, [0.66, 1.15, 0.02], 'al').joint('ar', 0, [-0.52, 1.72, 0]).joint('ax', 0, [-0.66, 1.15, 0.02], 'ar').pairs({ al: 'ar', ae: 'ax' });
  const W = '#eef1f2', S = '#c3d0da', F = '#6f93ad', C = [W, S];
  c.tube([{ at: [0, 0.10, 0], r: [0.42, 0.36], c: S, j: null }, { at: [0, 0.55, 0], r: [0.56, 0.47], c: W }, { at: [0, 1.10, 0], r: [0.62, 0.50] }, { at: [0, 1.60, 0.02], r: [0.60, 0.44] }, { at: [0, 1.90, 0.04], r: [0.42, 0.34], j: 'look', w: 0.4 }, { at: [0, 2.05, 0.06], r: [0.30, 0.27], w: 0.8 }], { n: 14, steps: 3 });
  c.tube([{ at: [0, 1.95, 0.08], r: [0.24, 0.20], c: C, j: 'head' }, { at: [0, 2.12, 0.10], r: [0.36, 0.31] }, { at: [0, 2.32, 0.08], r: [0.35, 0.31] }, { at: [0, 2.50, 0.04], r: [0.24, 0.22] }, { at: [0, 2.60, 0.02], r: [0.10, 0.09] }, { at: [0.03, 2.72, 0.0], r: 0.02 }], { n: 12, steps: 2 });
  c.ball([0, 2.20, 0.31], [0.235, 0.20, 0.10], F, { n: 10, j: 'head', axis: [0, 0, 1] });
  c.ball([0.092, 2.27, 0.395], [0.070, 0.080, 0.035], '#fdf6df', { n: 9, j: 'head', m: WET, axis: [0, 0, 1], mirror: true }).ball([0.080, 2.265, 0.425], [0.028, 0.034, 0.014], '#161310', { n: 7, j: 'head', m: WET, axis: [0, 0, 1], mirror: true }).ball([0, 2.185, 0.415], [0.048, 0.034, 0.04], '#2f4657', { n: 7, j: 'head', m: WET });
  c.tube([{ at: [-0.085, 2.105, 0.392], r: 0.014, c: '#22333f', j: 'head' }, { at: [0, 2.085, 0.408], r: 0.016 }, { at: [0.085, 2.105, 0.392], r: 0.014 }], { n: 5, steps: 2, side: [0, 0, 1] });
  c.tube([{ at: [0.20, 2.44, 0.08], r: 0.052, c: '#4a4038', j: 'head' }, { at: [0.32, 2.56, 0.08], r: 0.040 }, { at: [0.36, 2.70, 0.10], r: 0.010 }], { n: 6, steps: 2, m: HORN, mirror: true });
  c.tube([{ at: [0.42, 1.78, 0], r: [0.20, 0.20], c: C, j: 'al', w: 0.5 }, { at: [0.60, 1.45, 0.0], r: [0.18, 0.19], w: 1 }, { at: [0.66, 1.15, 0.02], r: [0.165, 0.17], j: 'ae', w: 0.5 }, { at: [0.67, 0.80, 0.05], r: [0.17, 0.18], w: 1 }, { at: [0.66, 0.58, 0.08], r: [0.15, 0.13], c: [S, F] }, { at: [0.65, 0.42, 0.10], r: [0.12, 0.085], c: F }, { at: [0.65, 0.34, 0.11], r: 0.03 }], { n: 9, steps: 2, mirror: true });
};

/** three balls of snow, a pot for a hat, a carrot; stick arms */
export const snowman = (c) => {
  c.joint('look', 1, [0, 1.32, 0]).joint('l', 2, [0.32, 1.02, 0]).joint('r', 2, [-0.32, 1.02, 0]).pairs({ l: 'r' });
  const W = ['#f3f5f6', '#d6e0e8'];
  c.ball([0, 0.40, 0], [0.50, 0.44, 0.50], W, { n: 12 }).ball([0, 0.98, 0], [0.36, 0.33, 0.36], W, { n: 11 }).ball([0, 1.44, 0], [0.25, 0.235, 0.25], W, { n: 10, j: 'look' });
  c.tube([{ at: [0, 1.60, 0], r: 0.20, c: '#3a4148', j: 'look' }, { at: [0, 1.61, 0], r: 0.225 }, { at: [0, 1.86, 0], r: 0.215 }, { at: [0, 1.875, 0], r: 0.16 }], { n: 10, steps: 1, m: METAL }).tube([{ at: [-0.22, 1.72, 0], r: 0.018, c: '#24292e', j: 'look' }, { at: [-0.32, 1.76, 0], r: 0.018 }, { at: [-0.32, 1.84, 0], r: 0.018 }, { at: [-0.21, 1.84, 0], r: 0.016 }], { n: 5, steps: 2, m: METAL, mirror: true });
  c.tube([{ at: [0, 1.44, 0.22], r: 0.042, c: '#e8772a', j: 'look' }, { at: [0, 1.43, 0.36], r: 0.030 }, { at: [0, 1.41, 0.50], r: 0.005 }], { n: 7, steps: 1 }).ball([0.085, 1.52, 0.215], 0.028, '#15130f', { n: 6, j: 'look', m: WET, mirror: true });
  for (let i = -2; i <= 2; i++) c.ball([i * 0.05, 1.345 + i * i * 0.008, 0.215 - i * i * 0.006], 0.016, '#15130f', { n: 5, j: 'look' });
  for (const y of [0.86, 1.0, 1.13]) c.ball([0, y, 0.34 + (y === 1.0 ? 0.02 : 0)], 0.028, '#15130f', { n: 5 });
  c.tube([{ at: [0.30, 1.02, 0], r: 0.022, c: '#4a3524', j: 'l' }, { at: [0.55, 1.12, 0.04], r: 0.018 }, { at: [0.80, 1.30, 0.06], r: 0.012 }], { n: 5, steps: 1, mirror: true });
  for (const [x, y] of [[0.92, 1.34], [0.86, 1.44], [0.80, 1.44]]) c.tube([{ at: [0.76, 1.27, 0.055], r: 0.010, c: '#4a3524', j: 'l' }, { at: [x, y, 0.07], r: 0.006 }], { n: 4, steps: 1, mirror: true });
};

/** a small rowing boat around whoever sits in it, a lantern on its bow, oars laid in */
export const boat = (c) => {
  const K = 13, rows = [], wood = ['#8a5a30', '#6e4524'];
  for (let i = 0; i <= K; i++) {
    const t = i / K, z = -1.05 + t * 2.5, w = 0.56 * Math.sin(Math.PI * (0.16 + t * 0.80)) ** 0.75, up = 0.42 + 0.24 * (t - 0.4) ** 2 * 2.4, keel = -0.02 + 0.35 * Math.max(0, t - 0.72) ** 1.4 * 2.2;
    rows.push({ pts: [[-w, up, z], [-w * 0.93, up * 0.62 + keel * 0.4, z], [-w * 0.55, keel + 0.06, z], [0, keel, z], [w * 0.55, keel + 0.06, z], [w * 0.93, up * 0.62 + keel * 0.4, z], [w, up, z]], c: i % 2 ? ['#c9b28a', wood[0], wood[1], wood[1], wood[1], wood[0], '#c9b28a'] : ['#c9b28a', wood[1], wood[0], wood[1], wood[0], wood[1], '#c9b28a'], j: null });
  }
  c.sheet(rows, { m: FUR });
  for (const s of [-1, 1]) c.tube(rows.map((r) => ({ at: [r.pts[0][0] * s, r.pts[0][1] + 0.01, r.pts[0][2]], r: [0.026, 0.020], c: '#d8c39a' })), { n: 5, steps: 1 });
  c.tube([{ at: [-0.50, 0.36, -0.02], r: [0.02, 0.10], c: '#b08850' }, { at: [0.50, 0.36, -0.02], r: [0.02, 0.10] }], { n: 5, steps: 1, side: [0, 1, 0] });
  c.tube([{ at: [0.40, 0.47, -0.75], r: 0.018, c: '#d8c39a' }, { at: [0.46, 0.50, 0.95], r: 0.016 }, { at: [0.46, 0.50, 1.30], r: [0.05, 0.012] }], { n: 5, steps: 1 });
  c.tube([{ at: [0, 0.62, 1.44], r: 0.012, c: DARK }, { at: [0, 1.04, 1.50], r: 0.012 }, { at: [0, 1.10, 1.62], r: 0.010 }], { n: 5, steps: 2, m: METAL }).ball([0, 0.99, 1.63], [0.055, 0.075, 0.055], '#ffb648', { n: 7, m: GLOW }).ball([0, 1.075, 1.63], [0.065, 0.022, 0.065], DARK, { n: 7, m: METAL });
};
/** a pipe with an eye, out of the water. Joints: turn (looks around) */
export const periscope = (c) => {
  c.joint('turn', 1, [0, 0, 0]).joint('lid', 3, [0, 1.62, 0.17], 'turn');
  c.tube([{ at: [0, -1.2, 0], r: 0.13, c: '#4c5a4e', j: null }, { at: [0, 0.65, 0], r: 0.13 }, { at: [0, 0.66, 0], r: 0.155, c: BRASS }, { at: [0, 0.76, 0], r: 0.155 }, { at: [0, 0.77, 0], r: 0.12, c: '#4c5a4e' }], { n: 9, steps: 1, m: METAL });
  c.tube([{ at: [0, 0.75, 0], r: 0.115, c: '#5a6a5c', j: 'turn' }, { at: [0, 1.35, 0], r: 0.115 }, { at: [0, 1.58, 0.0], r: 0.13 }, { at: [0, 1.70, 0.10], r: 0.15 }, { at: [0, 1.66, 0.20], r: 0.165, c: BRASS }, { at: [0, 1.655, 0.23], r: 0.165 }, { at: [0, 1.655, 0.235], r: 0.12, c: DARK }], { n: 10, steps: 2, m: METAL });
  c.ball([0, 1.655, 0.225], [0.115, 0.115, 0.03], '#bfe8ff', { n: 9, m: GLOW, j: 'turn', axis: [0, 0, 1] }).ball([0, 1.655, 0.25], [0.045, 0.05, 0.02], '#10202a', { n: 7, m: WET, j: 'turn', axis: [0, 0, 1] });
  c.tube([{ at: [0.10, 1.0, 0], r: 0.02, c: BRASS, j: 'turn' }, { at: [0.42, 1.0, 0], r: 0.02 }], { n: 5, steps: 1, m: METAL, mirror: true });
};
/** the old one of the fjord: a neck, a head, three bows of its back behind it. Joints: neck, look, head, jaw */
export const serpent = (c) => {
  c.joint('neck', 0, [0, 0, 1.2]).joint('look', 1, [0, 2.0, 1.3], 'neck').joint('head', 0, [0, 3.0, 1.35], 'look').joint('jaw', 0, [0, 2.94, 1.42], 'head');
  const C = ['#2f5a4c', '#a7b892'];
  c.tube([{ at: [0, -1.2, 0.9], r: [0.46, 0.50], c: C, j: null }, { at: [0, 0.1, 1.15], r: [0.42, 0.44], j: 'neck', w: 0.2 }, { at: [0, 1.15, 1.25], r: [0.31, 0.33], w: 0.8 }, { at: [0, 2.05, 1.18], r: [0.25, 0.27], j: 'look', w: 0.7 }, { at: [0, 2.75, 1.22], r: [0.23, 0.25], w: 1 }, { at: [0, 3.08, 1.36], r: [0.25, 0.23], j: 'head', w: 0.8 }], { n: 11, steps: 3, m: WET });
  c.tube([{ at: [0, 3.06, 1.16], r: [0.16, 0.14], c: C, j: 'head' }, { at: [0, 3.14, 1.38], r: [0.29, 0.22] }, { at: [0, 3.08, 1.66], r: [0.23, 0.15] }, { at: [0, 3.02, 1.98], r: [0.19, 0.105] }, { at: [0, 2.99, 2.12], r: [0.08, 0.05] }], { n: 10, steps: 2, m: WET });
  c.tube([{ at: [0, 2.96, 1.40], r: [0.21, 0.07], c: ['#a7b892', '#a7b892'], j: 'jaw' }, { at: [0, 2.91, 1.72], r: [0.18, 0.055] }, { at: [0, 2.90, 2.02], r: [0.11, 0.035] }], { n: 8, steps: 2, m: WET });
  c.ball([0.185, 3.21, 1.56], [0.055, 0.075, 0.075], '#ffe27a', { n: 8, j: 'head', m: GLOW, mirror: true }).ball([0.222, 3.21, 1.59], [0.022, 0.055, 0.025], '#10130f', { n: 6, j: 'head', m: WET, mirror: true });
  c.tube([{ at: [0.13, 3.28, 1.30], r: 0.055, c: '#c9c49a', j: 'head' }, { at: [0.20, 3.46, 1.18], r: 0.038 }, { at: [0.19, 3.62, 1.02], r: 0.008 }], { n: 6, steps: 2, m: HORN, mirror: true });
  // the comb down its neck
  for (let i = 0; i < 9; i++) { const y = 0.2 + i * 0.32, w = y < 2 ? 0.2 + 0.4 * y : 1; c.tube([{ at: [0, y, 0.86 + 0.02 * i], r: [0.03, 0.09], c: '#7fa05a', j: y < 2 ? 'neck' : 'look', w: Math.min(1, w) }, { at: [0, y + 0.10, 0.66 + 0.035 * i], r: [0.014, 0.05] }, { at: [0, y + 0.16, 0.55 + 0.04 * i], r: 0.005 }], { n: 5, steps: 1, m: WET }); }
  for (const [z, h, r] of [[-1.6, 0.95, 0.52], [-4.0, 0.70, 0.44], [-6.1, 0.42, 0.32]]) c.tube([{ at: [0, -0.9, z + 1.15], r: r * 0.8, c: C, j: null }, { at: [0, h * 0.35, z + 0.62], r }, { at: [0, h, z], r }, { at: [0, h * 0.35, z - 0.62], r }, { at: [0, -0.9, z - 1.15], r: r * 0.8 }], { n: 9, steps: 3, m: WET }), c.tube([{ at: [0, h + r * 0.7, z + 0.2], r: [0.03, 0.14], c: '#7fa05a' }, { at: [0, h + r * 1.5, z - 0.1], r: [0.012, 0.06] }], { n: 5, steps: 1, m: WET });
};
/** a whale, 1 m long here (size = its length): joints: back (bends its tail down), fluke, l r (flippers) */
export const whale = ({ coat = '#16222c', under = '#d9dcd8' } = {}) => (c) => {
  c.joint('back', 0, [0, 0, -0.05]).joint('fluke', 0, [0, 0.005, -0.36], 'back').joint('l', 2, [0.09, -0.03, 0.16]).joint('r', 2, [-0.09, -0.03, 0.16]).pairs({ l: 'r' });
  const C = [coat, under];
  c.tube([{ at: [0, -0.012, 0.50], r: 0.010, c: C, j: null }, { at: [0, -0.005, 0.46], r: [0.050, 0.040] }, { at: [0, 0, 0.34], r: [0.088, 0.078] }, { at: [0, 0, 0.16], r: [0.104, 0.100] }, { at: [0, 0, -0.05], r: [0.090, 0.090], j: 'back', w: 0.3 }, { at: [0, 0.005, -0.22], r: [0.052, 0.058], w: 1 }, { at: [0, 0.008, -0.36], r: [0.024, 0.030], j: 'fluke', w: 0.5 }, { at: [0, 0.008, -0.43], r: [0.018, 0.012], w: 1 }], { n: 14, steps: 3, m: WET, belly: -0.35 });
  c.sheet([{ pts: [[0, 0.008, -0.40], [0, 0.012, -0.43], [0, 0.008, -0.455]], c: coat, j: 'fluke' }, { pts: [[0.07, 0.012, -0.415], [0.065, 0.016, -0.445], [0.06, 0.012, -0.475]], c: coat }, { pts: [[0.135, 0.018, -0.465], [0.12, 0.020, -0.485], [0.10, 0.018, -0.495]], c: coat }, { pts: [[0.160, 0.022, -0.515], [0.155, 0.022, -0.517], [0.150, 0.022, -0.519]], c: under }], { m: WET, mirror: true });
  c.sheet([{ pts: [[0.085, -0.03, 0.20], [0.090, -0.035, 0.17], [0.085, -0.03, 0.14]], c: [coat, under], j: 'l' }, { pts: [[0.17, -0.05, 0.17], [0.17, -0.055, 0.14], [0.165, -0.05, 0.11]], c: [coat, under] }, { pts: [[0.27, -0.07, 0.09], [0.265, -0.072, 0.075], [0.26, -0.07, 0.06]], c: [coat, under] }], { m: WET, mirror: true });
  c.tube([{ at: [0, 0.075, -0.10], r: [0.010, 0.030], c: coat, j: 'back', w: 0.5 }, { at: [0, 0.110, -0.135], r: [0.005, 0.014] }, { at: [0, 0.122, -0.155], r: 0.003 }], { n: 5, steps: 1, m: WET });
  c.ball([0.080, -0.012, 0.375], 0.006, '#0d0f10', { n: 5, m: WET, mirror: true });
};

/** a hammock between two bamboo posts, for the traveller in it; a coconut with a straw stands beside it */
export const hammock = (c) => {
  for (const s of [-1, 1]) c.tube([{ at: [0, 0, s * 1.35], r: 0.045, c: '#a9b45a', j: null }, { at: [0, 0.55, s * 1.42], r: 0.040 }, { at: [0, 0.56, s * 1.42], r: 0.050, c: '#7c8a3c' }, { at: [0, 0.60, s * 1.43], r: 0.040, c: '#a9b45a' }, { at: [0, 1.25, s * 1.52], r: 0.036 }], { n: 7, steps: 1 });
  const K = 10, rows = [];
  for (let i = 0; i <= K; i++) { const t = i / K, z = -1.15 + t * 2.3, sag = 0.86 - 0.60 * Math.sin(Math.PI * t) ** 0.8, w = 0.42 * Math.sin(Math.PI * (0.08 + 0.84 * t)) ** 0.5; rows.push({ pts: [[-w, sag + 0.24 * w, z], [-w * 0.5, sag, z], [0, sag - 0.04, z], [w * 0.5, sag, z], [w, sag + 0.24 * w, z]], c: ['#e8503a', '#f4e4bc', '#f0a53a', '#f4e4bc', '#2f9a94', '#f4e4bc'][i % 6], j: null }); }
  c.sheet(rows, { m: CLOTH });
  for (const s of [-1, 1]) for (const x of [-0.2, 0, 0.2]) c.tube([{ at: [x, 0.86, s * 1.14], r: 0.008, c: '#e8dcc0', j: null }, { at: [0, 1.12, s * 1.49], r: 0.008 }], { n: 3, steps: 1 });
  c.ball([0.72, 0.14, 0.25], [0.14, 0.13, 0.14], '#6b4a2c', { n: 9 }).ball([0.72, 0.265, 0.25], [0.085, 0.02, 0.085], '#f6f1e4', { n: 8 }).tube([{ at: [0.74, 0.2, 0.25], r: 0.010, c: RED }, { at: [0.79, 0.46, 0.22], r: 0.010 }, { at: [0.86, 0.50, 0.20], r: 0.010 }], { n: 5, steps: 1 });
};
/** a head of stone as tall as a hut, moss on its brow. Joints: lidl lidr (its eyelids: 0 open, 1 shut), glow (light behind them) */
export const idol = (c) => {
  c.joint('glow', 3, [0, 1.62, 0.44]).joint('lidl', 3, [0.24, 1.83, 0.50]).joint('lidr', 3, [-0.24, 1.83, 0.50]).pairs({ lidl: 'lidr' });
  const S = '#8d8f86', D = '#6c7068', M = '#5f8a35', O = { m: HORN, sq: 3.4 };
  c.tube([{ at: [0, -0.3, 0], r: [0.70, 0.58], c: D, j: null }, { at: [0, 0.35, 0.02], r: [0.66, 0.55], c: S }, { at: [0, 0.95, 0.02], r: [0.62, 0.52] }, { at: [0, 1.55, 0], r: [0.63, 0.50] }, { at: [0, 2.05, 0], r: [0.60, 0.48] }, { at: [0, 2.40, -0.03], r: [0.52, 0.42], c: [M, S] }, { at: [0, 2.58, -0.05], r: [0.34, 0.28], c: M }, { at: [0, 2.64, -0.05], r: 0.05 }], { ...O, n: 14, steps: 2 });
  c.tube([{ at: [-0.62, 1.98, 0.36], r: [0.06, 0.08], c: S }, { at: [-0.34, 2.0, 0.50], r: [0.11, 0.12], c: [M, S] }, { at: [0, 1.94, 0.53], r: [0.12, 0.12] }, { at: [0.34, 2.0, 0.50], r: [0.11, 0.12] }, { at: [0.62, 1.98, 0.36], r: [0.06, 0.08] }], { ...O, n: 8, steps: 2, side: [0, 0, 1] });
  c.tube([{ at: [0, 1.98, 0.48], r: [0.09, 0.10], c: S }, { at: [0, 1.62, 0.60], r: [0.12, 0.13] }, { at: [0, 1.28, 0.70], r: [0.19, 0.15] }, { at: [0, 1.14, 0.60], r: [0.16, 0.08], c: D }], { ...O, n: 9, steps: 2 });
  c.ball([0.24, 1.68, 0.44], [0.145, 0.125, 0.06], '#1c1f1b', { n: 9, axis: [0, 0, 1], mirror: true }).ball([0.24, 1.68, 0.475], [0.075, 0.080, 0.05], '#ffbe4a', { n: 9, j: 'glow', m: GLOW, axis: [0, 0, 1], mirror: true });
  c.sheet([{ pts: [[0.08, 1.84, 0.50], [0.08, 1.69, 0.545], [0.08, 1.53, 0.50]], c: S, j: 'lidl' }, { pts: [[0.24, 1.85, 0.515], [0.24, 1.69, 0.56], [0.24, 1.52, 0.515]], c: S }, { pts: [[0.40, 1.84, 0.46], [0.40, 1.69, 0.505], [0.40, 1.53, 0.46]], c: S }], { m: HORN, mirror: true });
  c.tube([{ at: [-0.34, 0.84, 0.46], r: [0.05, 0.05], c: D }, { at: [0, 0.80, 0.56], r: [0.09, 0.08], c: S }, { at: [0.34, 0.88, 0.46], r: [0.05, 0.05], c: D }], { ...O, n: 7, steps: 2, side: [0, 0, 1] }).tube([{ at: [-0.30, 0.68, 0.46], r: 0.05, c: S }, { at: [0, 0.62, 0.55], r: [0.09, 0.07] }, { at: [0.30, 0.70, 0.46], r: 0.05 }], { ...O, n: 7, steps: 2, side: [0, 0, 1] });
  c.tube([{ at: [0.64, 1.95, 0.02], r: [0.07, 0.15], c: S }, { at: [0.70, 1.50, 0.02], r: [0.08, 0.17] }, { at: [0.68, 0.98, 0.04], r: [0.09, 0.13] }, { at: [0.66, 0.80, 0.04], r: [0.03, 0.05], c: M }], { ...O, n: 7, steps: 2, mirror: true });
};
/** a chameleon as long as a man on its log; it takes any colour (seed over 10). Joints: el er (its eyes: turn), tongue (size), head (nods), tail (nods) */
export const chameleon = (c) => {
  c.joint('head', 0, [0, 0.62, 0.42]).joint('el', 1, [0.15, 0.76, 0.66], 'head').joint('er', 1, [-0.15, 0.76, 0.66], 'head').joint('tongue', 3, [0, 0.62, 0.92], 'head').joint('tail', 0, [0, 0.52, -0.48]).pairs({ el: 'er' });
  const C = ['#cfd6c4', '#eef0de'], O = { m: WET };
  c.tube([{ at: [-0.12, 0.10, -1.3], r: 0.09, c: '#5d4630', j: null }, { at: [0, 0.16, -0.5], r: 0.11, c: '#6e553a' }, { at: [0.03, 0.18, 0.4], r: 0.10 }, { at: [0.0, 0.26, 1.2], r: 0.07 }, { at: [0.06, 0.36, 1.6], r: 0.02 }], { n: 8, steps: 2 });
  c.tube([{ at: [0, 0.50, -0.56], r: [0.05, 0.07], c: C, j: null }, { at: [0, 0.55, -0.40], r: [0.10, 0.17] }, { at: [0, 0.62, -0.05], r: [0.145, 0.265] }, { at: [0, 0.61, 0.26], r: [0.125, 0.225] }, { at: [0, 0.62, 0.44], r: [0.10, 0.15], j: 'head', w: 0.5 }, { at: [0, 0.68, 0.58], r: [0.125, 0.165], w: 1 }, { at: [0, 0.68, 0.74], r: [0.105, 0.125] }, { at: [0, 0.63, 0.90], r: [0.060, 0.070] }, { at: [0, 0.61, 0.96], r: 0.02 }], { ...O, n: 12, steps: 2 });
  c.tube([{ at: [0, 0.76, 0.72], r: [0.05, 0.03], c: C, j: 'head' }, { at: [0, 0.92, 0.52], r: [0.035, 0.09] }, { at: [0, 1.06, 0.34], r: [0.02, 0.05] }, { at: [0, 1.09, 0.28], r: 0.006 }], { ...O, n: 7, steps: 2 });
  for (let i = 0; i < 9; i++) { const z = 0.34 - i * 0.10, y = 0.80 + 0.075 * Math.sin((i + 1) / 10 * Math.PI) - (i > 6 ? (i - 6) * 0.05 : 0); c.tube([{ at: [0, y, z], r: 0.028, c: C }, { at: [0, y + 0.07, z - 0.03], r: 0.005 }], { ...O, n: 5, steps: 1 }); }
  c.ball([0.135, 0.76, 0.67], [0.075, 0.085, 0.085], C, { ...O, n: 9, j: 'el', axis: [1, 0, 0], mirror: true }).ball([0.200, 0.76, 0.685], [0.022, 0.030, 0.030], '#12100e', { ...O, n: 6, j: 'el', axis: [1, 0, 0], mirror: true });
  const spiral = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 7.4, r = 0.27 * (1 - i / 14.5); spiral.push({ at: [0, 0.36 - Math.cos(a) * r + 0.0, -0.62 - Math.sin(a) * r], r: 0.052 * (1 - i / 15), c: C, j: 'tail', ...(i ? {} : { w: 0.6 }) }); } spiral[0].at = [0, 0.50, -0.52]; spiral[1].at = [0, 0.36, -0.80]; for (let i = 1; i < spiral.length; i++) spiral[i].w = 1;
  c.tube(spiral, { ...O, n: 6, steps: 2 });
  for (const z of [0.26, -0.32]) c.tube([{ at: [0.09, 0.50, z], r: 0.045, c: C, j: null }, { at: [0.21, 0.40, z + 0.05], r: 0.035 }, { at: [0.13, 0.27, z + 0.02], r: 0.032 }, { at: [0.08, 0.22, z + 0.02], r: [0.05, 0.03] }], { ...O, n: 6, steps: 2, mirror: true });
  c.tube([{ at: [0, 0.62, 0.92], r: 0.016, c: '#e88a94', j: 'tongue' }, { at: [0, 0.66, 1.7], r: 0.014 }, { at: [0, 0.70, 2.4], r: 0.014 }, { at: [0, 0.70, 2.5], r: 0.05 }, { at: [0, 0.70, 2.56], r: 0.03 }], { ...O, n: 6, steps: 1 });
};
/** a leaf that comes loose */
export const leaf = (a = '#7fae3a', b = '#3f7a24') => (c) => c.sheet([-1, -0.4, 0.4, 1].map((s) => ({ pts: [[-0.10 * (1 - s * s * 0.95), 0.02 * s, s * 0.24], [0, 0.03 * (1 - s * s), s * 0.24], [0.10 * (1 - s * s * 0.95), 0.02 * s, s * 0.24]], c: [a, b, a], j: null })), { m: CLOTH });
/** a feather */
export const feather = (a = '#f4f1ea') => leaf(a, a);

/** a board of eight by eight plates of salt and slate, 2.4 across, lying on the ground */
export const board = (c) => {
  c.tube([{ at: [0, 0.0, 0], r: 1.34, c: '#7a5a3a', j: null }, { at: [0, 0.05, 0], r: 1.34, c: '#8f6c46' }, { at: [0, 0.055, 0], r: 1.28 }], { n: 4 / c.q, steps: 1, sq: 30 });
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x = (i - 4) * 0.3, z = (j - 4) * 0.3, e = 0.008; c.sheet([{ pts: [[x + e, 0.07, z + e], [x + e, 0.07, z + 0.3 - e]], c: (i + j) % 2 ? '#f6f1e6' : '#33393f', j: null }, { pts: [[x + 0.3 - e, 0.07, z + e], [x + 0.3 - e, 0.07, z + 0.3 - e]], c: (i + j) % 2 ? '#f6f1e6' : '#33393f' }], { m: HORN }); }
};
const turned = (c, line, col = '#efe6d2') => c.tube(line.map(([r, y]) => ({ at: [0, y, 0], r, c: col })), { n: 9, steps: 1, m: WET });
export const pawn = (c) => { turned(c, [[0.10, 0], [0.105, 0.03], [0.075, 0.06], [0.040, 0.14], [0.034, 0.22], [0.060, 0.235], [0.036, 0.25]]); c.ball([0, 0.30, 0], 0.060, '#efe6d2', { n: 8, m: WET }); };
export const king = (c) => { turned(c, [[0.115, 0], [0.12, 0.035], [0.085, 0.07], [0.048, 0.18], [0.042, 0.34], [0.078, 0.36], [0.050, 0.385], [0.075, 0.50], [0.062, 0.515], [0.02, 0.55]]); c.tube([{ at: [0, 0.54, 0], r: 0.016, c: '#efe6d2' }, { at: [0, 0.64, 0], r: 0.016 }], { n: 5, steps: 1, m: WET }).tube([{ at: [-0.045, 0.60, 0], r: 0.014, c: '#efe6d2' }, { at: [0.045, 0.60, 0], r: 0.014 }], { n: 5, steps: 1, m: WET, side: [0, 0, 1] }); };
export const knight = (c) => { turned(c, [[0.105, 0], [0.11, 0.03], [0.08, 0.06], [0.055, 0.10]]); const C = '#efe6d2'; c.tube([{ at: [0, 0.09, -0.01], r: [0.045, 0.062], c: C }, { at: [0, 0.20, -0.035], r: [0.042, 0.066] }, { at: [0, 0.32, -0.02], r: [0.038, 0.056] }, { at: [0, 0.385, 0.03], r: [0.036, 0.048] }, { at: [0, 0.36, 0.10], r: [0.030, 0.034] }, { at: [0, 0.32, 0.15], r: [0.024, 0.024] }, { at: [0, 0.31, 0.165], r: 0.008 }], { n: 8, steps: 2, m: WET }); c.tube([{ at: [0.018, 0.41, -0.005], r: 0.014, c: C }, { at: [0.022, 0.47, -0.01], r: 0.003 }], { n: 4, steps: 1, m: WET, mirror: true }); };

/** a crab that carries a cluster of crystal on its back. Joints: a b (its legs in turns, roll), cl cr (claws, nod), eyes (size) */
export const crab = (c) => {
  c.joint('a', 2, [0.20, 0.16, 0]).joint('b', 2, [0.20, 0.16, 0]).joint('a2', 2, [-0.20, 0.16, 0]).joint('b2', 2, [-0.20, 0.16, 0]).joint('cl', 0, [0.17, 0.17, 0.16]).joint('cr', 0, [-0.17, 0.17, 0.16]).joint('eyes', 3, [0, 0.20, 0.18]).pairs({ a: 'a2', b: 'b2', cl: 'cr' });
  const S = ['#e8a08a', '#f6e2d2'], X = '#bfeef2', Y = '#8fd6e6';
  c.tube([{ at: [0, 0.17, -0.20], r: [0.10, 0.03], c: S, j: null }, { at: [0, 0.18, -0.13], r: [0.22, 0.075] }, { at: [0, 0.185, 0.02], r: [0.275, 0.095] }, { at: [0, 0.18, 0.14], r: [0.23, 0.075] }, { at: [0, 0.17, 0.20], r: [0.12, 0.035] }], { n: 12, steps: 2, m: WET });
  c.tube([{ at: [0.055, 0.21, 0.17], r: 0.012, c: S, j: 'eyes' }, { at: [0.065, 0.31, 0.20], r: 0.011 }], { n: 5, steps: 1, mirror: true, m: WET }).ball([0.066, 0.325, 0.205], 0.022, '#141012', { n: 6, j: 'eyes', m: WET, mirror: true });
  for (let i = 0; i < 4; i++) { const z = 0.12 - i * 0.095, f = (1.5 - i) * 0.05; c.tube([{ at: [0.20, 0.165, z], r: 0.026, c: S, j: i % 2 ? 'b' : 'a' }, { at: [0.36, 0.25, z + f], r: 0.022 }, { at: [0.48, 0.13, z + f * 2], r: 0.015 }, { at: [0.54, 0.01, z + f * 2.4], r: 0.004 }], { n: 5, steps: 2, mirror: true, m: WET }); }
  c.tube([{ at: [0.17, 0.17, 0.16], r: 0.030, c: S, j: 'cl' }, { at: [0.27, 0.20, 0.27], r: 0.028 }, { at: [0.22, 0.21, 0.37], r: [0.050, 0.062] }, { at: [0.15, 0.21, 0.45], r: [0.030, 0.040] }, { at: [0.10, 0.215, 0.50], r: 0.006 }], { n: 7, steps: 2, mirror: true, m: WET });
  c.tube([{ at: [0.25, 0.23, 0.38], r: 0.022, c: S, j: 'cl' }, { at: [0.20, 0.26, 0.46], r: 0.018 }, { at: [0.14, 0.24, 0.51], r: 0.004 }], { n: 5, steps: 1, mirror: true, m: WET });
  for (const [x, z, h, r, lx, lz] of [[0, -0.02, 0.46, 0.062, 0.02, -0.03], [0.10, -0.05, 0.30, 0.046, 0.12, -0.05], [-0.11, -0.03, 0.34, 0.050, -0.13, -0.02], [0.05, 0.08, 0.24, 0.040, 0.05, 0.09], [-0.06, 0.09, 0.20, 0.036, -0.07, 0.10], [0.02, -0.13, 0.26, 0.042, 0.01, -0.14]]) c.tube([{ at: [x, 0.22, z], r: r, c: Y }, { at: [x + lx * 0.7, 0.22 + h * 0.74, z + lz * 0.7], r: r * 0.95, c: X }, { at: [x + lx, 0.22 + h, z + lz], r: 0.004, c: '#ffffff' }], { n: 5, steps: 1, m: WET });
};

/** an island that is not there: palms, a hut, and all of it once more upside down. 2 wide */
export const mirage = (c) => {
  const P = '#6e9a56', T = '#a07a54', S = '#e6cf9e';
  for (const s of [1, -1]) {
    const at = (x, y, z) => [x, y * s, z], palm = (x, z, h, lean) => { c.tube([{ at: at(x, 0.05, z), r: 0.020, c: T, j: null }, { at: at(x + lean * 0.4, h * 0.55, z), r: 0.014 }, { at: at(x + lean, h, z), r: 0.011 }], { n: 5, steps: 2 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, X = Math.cos(a), Z = Math.sin(a), q = 0.20; c.sheet([0, 0.4, 0.75, 1].map((t) => ({ pts: [[x + lean + X * q * t - Z * 0.030 * (1 - t), (h + 0.055 * Math.sin(t * 2.4) - 0.10 * t * t) * s, z + Z * q * t + X * 0.030 * (1 - t)], [x + lean + X * q * t + Z * 0.030 * (1 - t), (h + 0.055 * Math.sin(t * 2.4) - 0.10 * t * t) * s, z + Z * q * t - X * 0.030 * (1 - t)]], c: P })), { m: CLOTH }); } };
    c.tube([{ at: at(-0.95, 0, 0), r: 0.005, c: S, j: null }, { at: at(-0.5, 0.01, 0), r: [0.16, 0.05] }, { at: at(0.05, 0.02, 0), r: [0.26, 0.09] }, { at: at(0.6, 0.01, 0), r: [0.15, 0.045] }, { at: at(0.98, 0, 0), r: 0.005 }], { n: 8, steps: 2, side: [0, 0, 1] });
    palm(-0.28, 0.02, 0.52, -0.13); palm(0.02, -0.05, 0.66, 0.08); palm(0.30, 0.04, 0.46, 0.14); palm(-0.52, 0, 0.34, -0.08);
    c.tube([{ at: at(0.52, 0.03, 0.02), r: [0.085, 0.07], c: '#c9a26a' }, { at: at(0.52, 0.14, 0.02), r: [0.085, 0.07] }, { at: at(0.52, 0.145, 0.02), r: [0.125, 0.11], c: '#a8803e' }, { at: at(0.52, 0.25, 0.02), r: 0.01 }], { n: 6, steps: 1 });
  }
};
/** a splinter of salt */
export const crust = (c) => c.tube([{ at: [0, -0.02, 0], r: [0.12, 0.09], c: '#f7f3ea' }, { at: [0, 0.02, 0], r: [0.10, 0.11], c: '#e4e6ea' }], { n: 5, steps: 1 });

/** a brass telescope on three legs, at the traveller's eye; a flag with a paw on it and a rucksack stand beside him */
export const telescope = (c) => {
  c.tube([{ at: [0.03, 1.02, 0.30], r: 0.030, c: DARK, j: null }, { at: [0.03, 1.02, 0.34], r: 0.046, c: BRASS }, { at: [0.03, 1.03, 0.62], r: 0.050 }, { at: [0.03, 1.03, 0.625], r: 0.066 }, { at: [0.03, 1.05, 1.02], r: 0.070, c: '#8a3b2a' }, { at: [0.03, 1.05, 1.03], r: 0.088, c: BRASS }, { at: [0.03, 1.055, 1.12], r: 0.090 }, { at: [0.03, 1.055, 1.125], r: 0.07, c: '#9fd6ee' }], { n: 10, steps: 1, m: METAL });
  for (const [x, z] of [[-0.24, 0.52], [0.30, 0.52], [0.03, 1.02]]) c.tube([{ at: [0.03, 1.0, 0.68], r: 0.016, c: '#8a5c34' }, { at: [x, 0, z], r: 0.014 }], { n: 5, steps: 1 });
  c.tube([{ at: [-0.62, 0, -0.1], r: 0.016, c: '#d8c39a' }, { at: [-0.62, 1.75, -0.1], r: 0.013 }], { n: 5, steps: 1 });
  c.sheet([0, 0.33, 0.66, 1].map((t) => ({ pts: [[-0.62 - t * 0.62, 1.72 - 0.03 * Math.sin(t * 5), -0.1 + 0.07 * Math.sin(t * 6)], [-0.62 - t * 0.62, 1.54, -0.1 + 0.07 * Math.sin(t * 6)], [-0.62 - t * 0.62, 1.34 - 0.03 * Math.sin(t * 5), -0.1 + 0.07 * Math.sin(t * 6)]], c: ['#e8503a', '#f4e4bc', '#e8503a'], j: null })), { m: CLOTH });
  c.tube([{ at: [0.56, 0.0, -0.12], r: [0.13, 0.10], c: '#6b7a3a' }, { at: [0.56, 0.05, -0.12], r: [0.17, 0.13] }, { at: [0.56, 0.38, -0.12], r: [0.16, 0.12] }, { at: [0.56, 0.48, -0.12], r: [0.09, 0.07] }], { n: 9, steps: 2, sq: 3 }).tube([{ at: [0.38, 0.53, -0.12], r: 0.06, c: '#c4452e' }, { at: [0.74, 0.53, -0.12], r: 0.06 }], { n: 8, steps: 1 });
};
/** a nest with three hungry children. Joints: n1 n2 n3 (necks, nod back when they beg), b1 b2 b3 (beaks: size of what is open) */
export const nest = (c) => {
  const W = ['#6e5236', '#8a6a44', '#5a432c'], N = 15;
  for (let k = 0; k < 3; k++) c.tube(Array.from({ length: N }, (_, i) => { const a = i / (N - 1) * TAU, r = 0.52 + 0.06 * Math.sin(i * 2.7 + k) + k * 0.03; return { at: [Math.cos(a) * r, 0.05 + k * 0.085 + 0.02 * Math.sin(i * 3.1), Math.sin(a) * r], r: 0.075, c: W[(i + k) % 3], j: null }; }), { n: 6, steps: 1, side: [0, 1, 0] });
  c.tube([{ at: [0, -0.02, 0], r: 0.50, c: W[2] }, { at: [0, 0.09, 0], r: 0.46 }, { at: [0, 0.10, 0], r: 0.05 }], { n: 12, steps: 1 });
  for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.52, b = a + 0.5; c.tube([{ at: [Math.cos(a) * r, 0.04 + (i % 4) * 0.07, Math.sin(a) * r], r: 0.014, c: W[i % 3] }, { at: [Math.cos(b) * (r + 0.22), 0.10 + (i % 5) * 0.06, Math.sin(b) * (r + 0.22)], r: 0.005 }], { n: 3, steps: 1 }); }
  [[-0.20, 0.02], [0.02, 0.10], [0.22, -0.02]].forEach(([x, z], i) => {
    const n = 'n' + (i + 1), b = 'b' + (i + 1), G_ = ['#cfc7bb', '#efe9dd'];
    c.joint(n, 0, [x, 0.20, z]).joint(b, 3, [x, 0.53, z + 0.06], n);
    c.ball([x, 0.17, z], [0.13, 0.12, 0.14], G_, { n: 8 });
    c.tube([{ at: [x, 0.22, z], r: 0.055, c: G_, j: n }, { at: [x, 0.40, z + 0.01], r: 0.040 }, { at: [x, 0.48, z + 0.02], r: 0.072 }, { at: [x, 0.55, z + 0.03], r: 0.062 }, { at: [x, 0.60, z + 0.03], r: 0.02 }], { n: 8, steps: 2 });
    c.ball([x + 0.045, 0.53, z + 0.065], 0.014, '#141012', { n: 5, j: n, m: WET }).ball([x - 0.045, 0.53, z + 0.065], 0.014, '#141012', { n: 5, j: n, m: WET });
    c.tube([{ at: [x, 0.51, z + 0.07], r: [0.030, 0.018], c: '#e8a02e', j: n }, { at: [x, 0.50, z + 0.15], r: 0.005 }], { n: 6, steps: 1, m: HORN });
    c.tube([{ at: [x, 0.53, z + 0.06], r: 0.018, c: '#e4572a', j: b }, { at: [x, 0.60, z + 0.13], r: [0.060, 0.055], c: '#f2b13a' }, { at: [x, 0.615, z + 0.14], r: [0.042, 0.038], c: '#d8402e' }], { n: 7, steps: 1, m: WET });
  });
};
/** somebody's kite, caught on a rock. Joints: all (leans), t1 t2 t3 t4 (its tail) */
export const kite = (c) => {
  c.joint('all', 0, [0, 0, 0]).joint('t1', 2, [0, 0.15, 0], 'all').joint('t2', 2, [0, -0.55, 0], 't1').joint('t3', 2, [0, -1.25, 0], 't2');
  const q = [[0, 1.9, 0], [0.72, 1.18, 0.05], [0, 0.10, 0], [-0.72, 1.18, 0.05], [0, 1.18, 0.10]];
  for (const [a, b, col] of [[0, 1, RED], [1, 2, '#f0b429'], [2, 3, RED], [3, 0, '#f0b429']]) c.sheet([{ pts: [q[4], q[a]], c: col, j: 'all' }, { pts: [q[4], q[b]], c: col }], { m: CLOTH });
  c.tube([{ at: [0, 1.9, 0.01], r: 0.016, c: '#6b4426', j: 'all' }, { at: [0, 0.1, 0.01], r: 0.016 }], { n: 4, steps: 1 }).tube([{ at: [-0.72, 1.18, 0.05], r: 0.014, c: '#6b4426', j: 'all' }, { at: [0.72, 1.18, 0.05], r: 0.014 }], { n: 4, steps: 1, side: [0, 0, 1] });
  c.tube([{ at: [0, 0.12, 0], r: 0.012, c: '#f4ead2', j: 't1' }, { at: [0, -0.55, 0], r: 0.012, j: 't2', w: 0 }, { at: [0, -1.25, 0], r: 0.012, j: 't3', w: 0 }, { at: [0, -1.95, 0], r: 0.010, w: 1 }], { n: 3, steps: 2 });
  for (let i = 0; i < 5; i++) { const y = -0.2 - i * 0.40, j = y > -0.55 ? 't1' : y > -1.25 ? 't2' : 't3', col = ['#2f9a94', '#f4ead2', RED, '#f0b429', '#2f9a94'][i]; for (const s of [-1, 1]) c.sheet([{ pts: [[0, y + 0.01, 0], [0, y - 0.01, 0]], c: col, j }, { pts: [[s * 0.19, y + 0.10, 0.02], [s * 0.19, y - 0.10, 0.02]], c: col }], { m: CLOTH }); }
};
