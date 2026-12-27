// The animals: rings of numbers for Clay (critters.js). They look along +z and stand on y = 0, in metres as in nature; life.js draws them half as large again or twice as large, or nobody would find them.
// Joints of everything on four legs: neck (nods), look (turns), head (nods), ear, horn (size), tail (nods), wag (turns), fl fk fr fq (front left leg, its knee, front right leg, its knee), bl bk br bq (behind)
import { SKIN } from './critters.js';

const { FEATHER, WET, HORN, CLOTH } = SKIN;
const mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** four legs: h hip, k knee, f fetlock, t toe: [height, along]; x: distance from the middle; r: radii at hip, knee, fetlock, toe */
export function legs(c, { front, back, col, hoof = '#2b2320', foot = 1 }) {
  c.joint('fl', 0, [front.x, front.h[0], front.h[1]]).joint('fk', 0, [front.x, front.k[0], front.k[1]], 'fl').joint('fr', 0, [-front.x, front.h[0], front.h[1]]).joint('fq', 0, [-front.x, front.k[0], front.k[1]], 'fr');
  c.joint('bl', 0, [back.x, back.h[0], back.h[1]]).joint('bk', 0, [back.x, back.k[0], back.k[1]], 'bl').joint('br', 0, [-back.x, back.h[0], back.h[1]]).joint('bq', 0, [-back.x, back.k[0], back.k[1]], 'br');
  c.pairs({ fl: 'fr', fk: 'fq', bl: 'br', bk: 'bq' });
  for (const [o, a, b] of [[front, 'fl', 'fk'], [back, 'bl', 'bk']]) {
    const at = (p, dx = 0) => [o.x + dx, p[0], p[1]], [r0, r1, r2, r3] = o.r, [c0, c1, c2] = o.c || col;
    c.tube([
      { at: at([o.h[0] + r0 * 0.5, o.h[1]], -r0 * 0.35), r: [r0 * 0.55, r0 * 0.9], c: c0, j: a, w: 0.45 }, { at: at(mid(o.h, o.k, 0.3)), r: [r0 * 0.72, r0], c: c0, j: a, w: 1 }, { at: at(mid(o.h, o.k, 0.8)), r: r1 * 1.15, c: c1, j: a, w: 1 },
      { at: at(o.k), r: r1, c: c1, j: b, w: 0.5 }, { at: at(mid(o.k, o.f, 0.35)), r: r2 * 1.15, c: c1, j: b, w: 1 }, { at: at(o.f), r: r2, c: c2, j: b, w: 1 }, { at: at([r3 * 1.1, o.t[1] - r3 * 0.2]), r: [r3, r3 * 1.15], c: hoof, j: b, w: 1 }, { at: at([0.004, o.t[1] + r3 * 0.25 * foot]), r: [r3 * 0.95, r3 * 1.3], c: hoof, j: b, w: 1 },
    ], { n: 7, steps: 2 });
  }
}

/** sheep and goats of the rocks. horn: 'curl' (a whole turn beside the ear), 'arch' (a sabre over the back), 'spike' */
export const goat = ({ coat, under, rump = under, face, legCol, horn = 'curl', hornCol = '#a8895c', beard = false, thick = 1 }) => (c) => {
  c.joint('neck', 0, [0, 0.82, 0.36]).joint('look', 1, [0, 0.90, 0.42], 'neck').joint('head', 0, [0, 1.22, 0.62], 'look').joint('ear', 0, [0, 1.27, 0.62], 'head').joint('horn', 3, [0, 1.31, 0.66], 'head').joint('tail', 0, [0, 0.90, -0.60]);
  const t = thick, C = [coat, under];
  c.tube([
    { at: [0, 0.80, -0.645], r: [0.05, 0.06], c: rump, j: null }, { at: [0, 0.79, -0.60], r: [0.135 * t, 0.16 * t], c: rump }, { at: [0, 0.78, -0.47], r: [0.20 * t, 0.225 * t], c: [coat, rump] }, { at: [0, 0.755, -0.20], r: [0.225 * t, 0.245 * t], c: C },
    { at: [0, 0.735, 0.10], r: [0.235 * t, 0.275 * t], c: C }, { at: [0, 0.77, 0.34], r: [0.19 * t, 0.27 * t], c: C, j: 'neck', w: 0.12 }, { at: [0, 0.93, 0.48], r: [0.125 * t, 0.205 * t], c: C, j: 'neck', w: 0.7 }, { at: [0, 1.08, 0.57], r: [0.092 * t, 0.15 * t], c: [coat, coat], j: 'look', w: 0.8 },
    { at: [0, 1.22, 0.635], r: [0.088, 0.115], c: [coat, coat], j: 'head', w: 0.6 }, { at: [0, 1.245, 0.72], r: [0.083, 0.10], c: [face, coat], j: 'head', w: 1 }, { at: [0, 1.20, 0.83], r: [0.060, 0.076], c: face }, { at: [0, 1.125, 0.945], r: [0.046, 0.054], c: under }, { at: [0, 1.085, 0.985], r: [0.030, 0.034], c: '#4a3b36' }, { at: [0, 1.07, 0.995], r: 0.012, c: '#3a2d2a' },
  ], { n: 12, steps: 2 });
  c.ball([0.080, 1.262, 0.745], 0.017, '#17110f', { n: 5, j: 'head', m: WET, mirror: true });
  c.tube([{ at: [0.07, 1.285, 0.645], r: [0.022, 0.034], c: [coat, under], j: 'ear' }, { at: [0.15, 1.29, 0.615], r: [0.014, 0.040] }, { at: [0.215, 1.275, 0.60], r: [0.004, 0.008] }], { n: 6, steps: 2, mirror: true, side: [0, 0, 1] });
  const H = {
    curl: [[0.045, 1.30, 0.70, 0.050], [0.075, 1.41, 0.62, 0.056], [0.145, 1.43, 0.50, 0.054], [0.215, 1.33, 0.42, 0.048], [0.255, 1.19, 0.45, 0.041], [0.265, 1.09, 0.56, 0.033], [0.275, 1.10, 0.68, 0.023], [0.300, 1.18, 0.745, 0.008]],
    arch: [[0.040, 1.31, 0.70, 0.040], [0.055, 1.46, 0.67, 0.042], [0.085, 1.61, 0.56, 0.037], [0.125, 1.67, 0.38, 0.030], [0.165, 1.61, 0.20, 0.021], [0.190, 1.50, 0.08, 0.007]],
    spike: [[0.035, 1.32, 0.70, 0.022], [0.045, 1.43, 0.68, 0.017], [0.055, 1.52, 0.63, 0.005]],
  }[horn];
  c.tube(H.map(([x, y, z, r], i) => ({ at: [x, y, z], r: [r * 0.8, r * 1.15], c: i ? hornCol : '#5e4a34', j: 'horn' })), { n: 7, steps: 2, mirror: true, m: HORN });
  if (beard) c.tube([{ at: [0, 1.10, 0.86], r: [0.022, 0.030], c: legCol[0], j: 'head' }, { at: [0, 1.00, 0.86], r: 0.020 }, { at: [0, 0.92, 0.845], r: 0.003 }], { n: 5, steps: 2, side: [0, 0, 1] });
  c.tube([{ at: [0, 0.90, -0.59], r: [0.035, 0.028], c: [coat, rump], j: 'tail', w: 0.3 }, { at: [0, 0.86, -0.68], r: [0.032, 0.022], w: 1 }, { at: [0, 0.79, -0.71], r: 0.006 }], { n: 6, steps: 2 });
  legs(c, { front: { x: 0.105 * t, h: [0.70, 0.33], k: [0.385, 0.345], f: [0.085, 0.325], t: [0, 0.345], r: [0.105, 0.042, 0.026, 0.034] }, back: { x: 0.115 * t, h: [0.74, -0.44], k: [0.385, -0.50], f: [0.085, -0.445], t: [0, -0.42], r: [0.155, 0.045, 0.027, 0.034] }, col: legCol });
};

/** a fox: long, low, all tail */
export const fox = ({ coat, under, sock, tip }) => (c) => {
  c.joint('neck', 0, [0, 0.36, 0.20]).joint('look', 1, [0, 0.38, 0.22], 'neck').joint('head', 0, [0, 0.46, 0.30], 'look').joint('ear', 0, [0, 0.52, 0.31], 'head').joint('tail', 0, [0, 0.37, -0.28]).joint('wag', 1, [0, 0.36, -0.34], 'tail').joint('tip', 0, [0, 0.33, -0.52], 'wag');
  const C = [coat, under];
  c.tube([
    { at: [0, 0.35, -0.30], r: [0.03, 0.04], c: C, j: null }, { at: [0, 0.345, -0.26], r: [0.065, 0.078], c: C }, { at: [0, 0.335, -0.10], r: [0.078, 0.088] }, { at: [0, 0.325, 0.08], r: [0.082, 0.102] }, { at: [0, 0.345, 0.20], r: [0.070, 0.100], j: 'neck', w: 0.2 }, { at: [0, 0.41, 0.265], r: [0.062, 0.088], j: 'look', w: 0.7 },
    { at: [0, 0.462, 0.32], r: [0.066, 0.066], j: 'head', w: 0.8 }, { at: [0, 0.465, 0.375], r: [0.058, 0.054], w: 1 }, { at: [0, 0.445, 0.425], r: [0.030, 0.030] }, { at: [0, 0.430, 0.485], r: [0.017, 0.018] }, { at: [0, 0.428, 0.500], r: 0.010, c: '#1a1413' },
  ], { n: 11, steps: 2 });
  c.ball([0.040, 0.482, 0.395], 0.0095, '#17110f', { n: 5, j: 'head', m: WET, mirror: true });
  c.tube([{ at: [0.038, 0.505, 0.325], r: [0.028, 0.012], c: [coat, under], j: 'ear' }, { at: [0.046, 0.555, 0.318], r: [0.019, 0.008] }, { at: [0.050, 0.600, 0.312], r: 0.002, c: '#2a201c' }], { n: 6, steps: 2, mirror: true });
  c.tube([{ at: [0, 0.365, -0.27], r: 0.026, c: C, j: 'tail', w: 0.4 }, { at: [0, 0.350, -0.37], r: [0.048, 0.050], j: 'wag', w: 0.6 }, { at: [0, 0.325, -0.50], r: [0.066, 0.064], w: 1 }, { at: [0, 0.30, -0.62], r: [0.056, 0.052], c: [tip, tip], j: 'tip', w: 1 }, { at: [0, 0.285, -0.72], r: 0.008, c: tip }], { n: 9, steps: 3 });
  legs(c, { front: { x: 0.045, h: [0.30, 0.17], k: [0.165, 0.165], f: [0.035, 0.170], t: [0, 0.19], r: [0.045, 0.019, 0.014, 0.018] }, back: { x: 0.050, h: [0.32, -0.20], k: [0.160, -0.255], f: [0.035, -0.225], t: [0, -0.205], r: [0.066, 0.020, 0.014, 0.018] }, col: [coat, sock, sock], hoof: sock });
};

/** a small ape with a long tail; it sits, walks, hangs */
export const monkey = ({ coat, under, face, crown = coat }) => (c) => {
  c.joint('neck', 0, [0, 0.38, 0.16]).joint('look', 1, [0, 0.42, 0.20], 'neck').joint('head', 0, [0, 0.45, 0.23], 'look').joint('tail', 0, [0, 0.36, -0.20]).joint('wag', 1, [0, 0.36, -0.22], 'tail').joint('tip', 0, [0, 0.42, -0.50], 'wag');
  const C = [coat, under];
  c.tube([{ at: [0, 0.33, -0.235], r: 0.03, c: C, j: null }, { at: [0, 0.33, -0.20], r: [0.070, 0.075] }, { at: [0, 0.335, -0.05], r: [0.072, 0.080] }, { at: [0, 0.355, 0.09], r: [0.080, 0.090] }, { at: [0, 0.395, 0.17], r: [0.055, 0.060], j: 'neck', w: 0.6 }, { at: [0, 0.43, 0.205], r: [0.042, 0.045], j: 'look', w: 0.8 }], { n: 10, steps: 2 });
  c.tube([{ at: [0, 0.475, 0.155], r: 0.02, c: crown, j: 'head' }, { at: [0, 0.478, 0.180], r: [0.058, 0.060], c: crown }, { at: [0, 0.473, 0.225], r: [0.071, 0.074], c: [crown, coat] }, { at: [0, 0.465, 0.268], r: [0.058, 0.060], c: [crown, face] }, { at: [0, 0.452, 0.292], r: [0.040, 0.038], c: face }, { at: [0, 0.440, 0.318], r: [0.027, 0.022], c: face }, { at: [0, 0.438, 0.328], r: 0.008, c: '#3a2a26' }], { n: 10, steps: 2 });
  c.ball([0.026, 0.478, 0.288], 0.0115, '#140e0c', { n: 5, j: 'head', m: WET, mirror: true }).ball([0.074, 0.476, 0.222], [0.012, 0.025, 0.020], face, { n: 6, j: 'head', mirror: true });
  c.tube([{ at: [0, 0.355, -0.20], r: 0.022, c: coat, j: 'tail', w: 0.4 }, { at: [0, 0.37, -0.32], r: 0.018, j: 'wag' }, { at: [0, 0.42, -0.46], r: 0.017 }, { at: [0, 0.54, -0.58], r: 0.016, j: 'tip', w: 0.7 }, { at: [0, 0.68, -0.60], r: 0.016, w: 1 }, { at: [0, 0.78, -0.53], r: 0.015 }, { at: [0, 0.79, -0.44], r: 0.014 }, { at: [0, 0.73, -0.41], r: 0.012, c: crown }], { n: 6, steps: 3 });
  legs(c, { front: { x: 0.062, h: [0.36, 0.11], k: [0.19, 0.095], f: [0.035, 0.125], t: [0, 0.155], r: [0.038, 0.024, 0.017, 0.021] }, back: { x: 0.062, h: [0.33, -0.17], k: [0.185, -0.11], f: [0.035, -0.17], t: [0, -0.145], r: [0.055, 0.028, 0.018, 0.022] }, col: [coat, coat, face], hoof: face, foot: 2 });
};

/** stands up like a post and looks around */
export const meerkat = (c) => {
  c.joint('neck', 0, [0, 0.42, 0.01]).joint('look', 1, [0, 0.45, 0.01], 'neck').joint('head', 0, [0, 0.49, 0.015], 'look').joint('arm', 0, [0, 0.38, 0.03]).joint('tail', 0, [0, 0.07, -0.05]);
  const C = ['#a98a62', '#d9c6a0'];
  c.tube([{ at: [0, 0.035, -0.01], r: [0.05, 0.045], c: C, j: null, w: 1 }, { at: [0, 0.10, 0.0], r: [0.066, 0.064] }, { at: [0, 0.22, 0.005], r: [0.056, 0.052] }, { at: [0, 0.34, 0.01], r: [0.048, 0.043] }, { at: [0, 0.42, 0.01], r: [0.034, 0.033], j: 'neck', w: 0.5 }, { at: [0, 0.465, 0.01], r: [0.031, 0.030], j: 'look', w: 0.8 }], { n: 9, steps: 2, side: [1, 0, 0] });
  c.tube([{ at: [0, 0.50, -0.045], r: 0.01, c: C, j: 'head' }, { at: [0, 0.503, -0.025], r: [0.036, 0.034] }, { at: [0, 0.500, 0.015], r: [0.042, 0.038] }, { at: [0, 0.492, 0.045], r: [0.027, 0.024] }, { at: [0, 0.482, 0.085], r: [0.011, 0.010] }, { at: [0, 0.481, 0.095], r: 0.005, c: '#241a16' }], { n: 9, steps: 2 });
  c.ball([0.026, 0.505, 0.030], [0.014, 0.017, 0.012], '#2a1f1a', { n: 6, j: 'head', mirror: true }).ball([0.042, 0.500, -0.012], [0.006, 0.013, 0.012], '#2f241e', { n: 5, j: 'head', mirror: true });
  c.tube([{ at: [0.040, 0.375, 0.02], r: 0.017, c: C, j: 'arm' }, { at: [0.047, 0.30, 0.045], r: 0.013 }, { at: [0.022, 0.255, 0.075], r: 0.010 }, { at: [0.012, 0.245, 0.082], r: 0.005, c: '#5a4636' }], { n: 6, steps: 2, mirror: true });
  c.tube([{ at: [0.040, 0.09, 0.0], r: 0.038, c: C, j: null }, { at: [0.048, 0.035, 0.025], r: 0.024 }, { at: [0.048, 0.012, 0.075], r: [0.016, 0.011] }, { at: [0.048, 0.010, 0.092], r: 0.004 }], { n: 6, steps: 2, mirror: true });
  c.tube([{ at: [0, 0.06, -0.05], r: 0.018, c: C, j: 'tail' }, { at: [0, 0.025, -0.13], r: 0.014 }, { at: [0, 0.018, -0.23], r: 0.010 }, { at: [0, 0.018, -0.31], r: 0.004, c: '#3a2c24' }], { n: 6, steps: 2 });
};

/** a seal on land and in the water. arch: head and tail up */
export const seal = ({ coat = '#6d6a68', under = '#a9a49c', dark = '#3b3a3c' } = {}) => (c) => {
  c.joint('neck', 0, [0, 0.22, 0.36]).joint('look', 1, [0, 0.24, 0.42], 'neck').joint('head', 0, [0, 0.28, 0.60], 'look').joint('tail', 0, [0, 0.16, -0.42]).joint('fin', 0, [0, 0.10, -0.78], 'tail').joint('l', 2, [0.19, 0.13, 0.26]).joint('r', 2, [-0.19, 0.13, 0.26]).pairs({ l: 'r' });
  const C = [coat, under];
  c.tube([
    { at: [0, 0.10, -0.92], r: [0.03, 0.02], c: C, j: 'fin', w: 0.4 }, { at: [0, 0.115, -0.80], r: [0.075, 0.062], j: 'tail', w: 1 }, { at: [0, 0.155, -0.55], r: [0.145, 0.125], j: 'tail', w: 0.7 }, { at: [0, 0.195, -0.22], r: [0.215, 0.185], j: null }, { at: [0, 0.205, 0.10], r: [0.225, 0.195] }, { at: [0, 0.215, 0.36], r: [0.170, 0.160], j: 'neck', w: 0.4 },
    { at: [0, 0.255, 0.54], r: [0.112, 0.112], j: 'look', w: 0.8 }, { at: [0, 0.285, 0.68], r: [0.100, 0.098], j: 'head', w: 0.8 }, { at: [0, 0.282, 0.765], r: [0.076, 0.070], w: 1 }, { at: [0, 0.264, 0.825], r: [0.050, 0.042], c: [coat, '#c9c2b4'] }, { at: [0, 0.262, 0.848], r: 0.014, c: '#141213' },
  ], { n: 13, steps: 2, m: WET });
  c.ball([0.060, 0.315, 0.765], 0.0185, '#0b0a0c', { n: 6, j: 'head', m: WET, mirror: true });
  c.tube([{ at: [0.175, 0.13, 0.27], r: [0.055, 0.024], c: [coat, dark], j: 'l', w: 0.5 }, { at: [0.27, 0.075, 0.22], r: [0.062, 0.016], w: 1 }, { at: [0.36, 0.025, 0.13], r: [0.048, 0.010], c: dark }, { at: [0.40, 0.012, 0.07], r: [0.014, 0.004] }], { n: 7, steps: 2, mirror: true, m: WET, side: [0, 0, 1] });
  c.tube([{ at: [0.03, 0.10, -0.88], r: [0.030, 0.022], c: dark, j: 'fin' }, { at: [0.075, 0.09, -1.02], r: [0.052, 0.012] }, { at: [0.125, 0.085, -1.15], r: [0.060, 0.006] }, { at: [0.135, 0.085, -1.19], r: [0.040, 0.003] }], { n: 7, steps: 2, mirror: true, m: WET });
};

/** walks upright, slides on its belly */
export const penguin = (c) => {
  c.joint('look', 1, [0, 0.62, 0]).joint('head', 0, [0, 0.64, 0], 'look').joint('l', 2, [0.13, 0.52, 0]).joint('r', 2, [-0.13, 0.52, 0]).joint('a', 0, [0.07, 0.10, 0]).joint('b', 0, [-0.07, 0.10, 0]).pairs({ l: 'r', a: 'b' });
  const D = '#1d2430', W = '#f1efe8', body = { c: [W, D] };      // the ring's "up" is the front of somebody who stands
  c.tube([{ at: [0, 0.05, -0.02], r: [0.07, 0.07], ...body, j: null }, { at: [0, 0.10, -0.01], r: [0.125, 0.12] }, { at: [0, 0.26, 0.0], r: [0.150, 0.145] }, { at: [0, 0.42, 0.0], r: [0.135, 0.125] }, { at: [0, 0.54, 0.0], r: [0.098, 0.090] }, { at: [0, 0.62, 0.0], r: [0.072, 0.070], c: ['#e8b64a', D], j: 'look', w: 0.6 }, { at: [0, 0.69, 0.005], r: [0.074, 0.076], c: D, w: 1 }, { at: [0, 0.755, 0.0], r: [0.055, 0.058] }, { at: [0, 0.785, 0.0], r: 0.014 }], { n: 12, steps: 2, side: [-1, 0, 0], belly: 0.1 });
  c.tube([{ at: [0, 0.705, 0.06], r: [0.026, 0.024], c: D, j: 'head' }, { at: [0, 0.700, 0.115], r: [0.016, 0.014], c: ['#2a2a30', '#e08a3a'] }, { at: [0, 0.690, 0.165], r: 0.004 }], { n: 6, steps: 2, m: HORN });
  c.ball([0.052, 0.722, 0.045], 0.011, '#f4efe2', { n: 5, j: 'head', mirror: true }).ball([0.066, 0.690, 0.012], [0.012, 0.032, 0.022], '#eeb040', { n: 6, j: 'head', mirror: true });
  c.tube([{ at: [0.115, 0.52, 0.0], r: [0.045, 0.018], c: [D, W], j: 'l', w: 0.4 }, { at: [0.165, 0.40, 0.0], r: [0.050, 0.013], c: [D, W], w: 1 }, { at: [0.185, 0.27, -0.005], r: [0.036, 0.009] }, { at: [0.185, 0.215, -0.01], r: [0.010, 0.004] }], { n: 7, steps: 2, mirror: true, side: [0, 0, 1] });
  c.tube([{ at: [0.065, 0.075, 0.0], r: 0.030, c: D, j: 'a' }, { at: [0.070, 0.028, 0.02], r: [0.034, 0.022], c: '#3a2d28' }, { at: [0.076, 0.014, 0.085], r: [0.048, 0.013] }, { at: [0.080, 0.010, 0.125], r: [0.036, 0.006] }], { n: 7, steps: 2, mirror: true });
  c.tube([{ at: [0, 0.075, -0.09], r: [0.045, 0.028], c: D, j: null }, { at: [0, 0.03, -0.165], r: [0.022, 0.008] }], { n: 6, steps: 2 });
};

/** Birds. Joints: open (0 folded .. 1 spread), l lt r rt (wing and its outer half, left and right), sweep, neck, look, tail (nods), legs (0 drawn in .. 1), foot (nods).
 *  span: one wing; chord: its depth; fingers: how torn its edge is; neck: how long; legs: how long */
export const bird = ({ top, under, wing = top, wingUnder = under, tips = '#22201f', beak = '#d9962e', head = top, crown = head, span = 0.75, chord = 0.20, long = 0.42, fat = 1, fingers = 0.3, neck = 0, legs = 0.09, legCol = beak, tail = 0.16, fork = 0, hook = 0, bill = 0.05, m = FEATHER }) => (c) => {
  const L = long, r = 0.075 * fat * L / 0.42, y0 = legs + r * 0.8, sy = y0 + r * 0.55, sz = L * 0.16, sx = r * 0.55;
  c.joint('open', 3, [sx, sy, sz]).joint('l', 2, [sx, sy, sz], 'open').joint('lt', 2, [sx + span * 0.42, sy, sz], 'l').joint('openr', 3, [-sx, sy, sz]).joint('r', 2, [-sx, sy, sz], 'openr').joint('rt', 2, [-sx - span * 0.42, sy, sz], 'r').pairs({ open: 'openr', l: 'r', lt: 'rt' });
  c.joint('neck', 0, [0, y0 + r * 0.3, L * 0.36]).joint('look', 1, [0, y0 + r * 0.5 + neck * 0.8, L * 0.42 + neck * 0.25], 'neck').joint('tail', 0, [0, y0 + r * 0.2, -L * 0.42]).joint('legs', 3, [0, y0 - r * 0.4, -L * 0.06]).joint('foot', 0, [0, y0 - r * 0.4, -L * 0.06], 'legs').joint('fold', 3, [0, y0 + r * 0.4, 0]);
  const C = [top, under], hy = y0 + r * 0.75 + neck, hz = L * 0.50 + neck * 0.32, q = L / 0.42;
  const N = neck > 0.1 ? [{ at: [0, y0 + r * 0.45 + neck * 0.22, L * 0.47 + neck * 0.18], r: r * 0.36, c: C, j: 'neck', w: 0.9 }, { at: [0, y0 + r * 0.5 + neck * 0.60, L * 0.42 + neck * 0.10], r: r * 0.27, w: 1 }, { at: [0, hy - r * 0.35, hz - r * 0.55], r: r * 0.29, j: 'look', w: 0.7 }] : [{ at: [0, y0 + r * 0.45, L * 0.40], r: r * 0.72, c: C, j: 'neck', w: 0.7 }];
  c.tube([{ at: [0, y0 + r * 0.25, -L * 0.50], r: r * 0.22, c: C, j: null }, { at: [0, y0 + r * 0.12, -L * 0.36], r: [r * 0.62, r * 0.52] }, { at: [0, y0, -L * 0.08], r: [r * 0.98, r * 0.95] }, { at: [0, y0 + r * 0.06, L * 0.18], r: [r, r * 1.02] }, { at: [0, y0 + r * 0.25, L * 0.33], r: [r * 0.78, r * 0.82], j: 'neck', w: 0.3 }, ...N,
    { at: [0, hy, hz], r: [r * 0.52, r * 0.55], c: [crown, head], j: 'look', w: 1 }, { at: [0, hy + r * 0.02, hz + r * 0.42], r: [r * 0.42, r * 0.44], c: [crown, head] }, { at: [0, hy - r * 0.06, hz + r * 0.80], r: r * 0.16, c: [crown, head] }], { n: 9, steps: 2, m });
  c.tube([{ at: [0, hy - r * 0.02, hz + r * 0.62], r: [r * 0.20, r * 0.24], c: beak, j: 'look' }, { at: [0, hy - r * 0.05, hz + r * 0.7 + bill * 0.5 * q], r: [r * 0.13, r * 0.18] }, { at: [0, hy - r * 0.10 - hook * bill * q, hz + r * 0.7 + bill * q * (1 - hook * 0.35)], r: r * 0.03, c: hook ? '#2b2724' : beak }], { n: 6, steps: 2, m: HORN });
  c.ball([r * 0.40, hy + r * 0.10, hz + r * 0.40], r * 0.10, '#0f0d0d', { n: 5, j: 'look', m: WET, mirror: true });
  // the spread wing: rows from the shoulder to the last finger; the edge behind is torn between them
  const K = 11, rows = [];
  for (let i = 0; i <= K; i++) {
    const s = i / K, x = sx + s * span, lead = sz + L * 0.10 * Math.sin(s * 2.4) - span * 0.34 * s * s, w = chord * (0.95 + 0.25 * Math.sin(s * 3.1)) * (1 - 0.55 * s ** 3) * (s > 0.99 ? 0.25 : 1), torn = s > 0.45 ? fingers * chord * (i % 2 ? 0.55 : 0) * (s - 0.3) : fingers * chord * (i % 2 ? 0.10 : 0), y = sy + 0.02 * Math.sin(s * 3.1);
    const inner = s <= 0.42;
    rows.push({ pts: [[x, y - 0.004, lead], [x, y + 0.035 * chord / 0.2 * (1 - s), lead - w * 0.35], [x, y - 0.008, lead - w + torn]], c: [wing, s > 0.78 ? tips : wing, s > 0.30 ? tips : wingUnder], j: inner ? 'l' : 'lt', w: inner ? 1 : Math.min(1, (s - 0.42) / 0.14) });
  }
  c.sheet(rows, { m, mirror: true });
  // folded: two smooth shells on its sides; they shrink into the body when the wings open
  c.tube([{ at: [r * 0.70, y0 + r * 0.45, L * 0.24], r: [r * 0.10, r * 0.30], c: wing, j: 'fold' }, { at: [r * 0.86, y0 + r * 0.28, L * 0.02], r: [r * 0.22, r * 0.66] }, { at: [r * 0.62, y0 + r * 0.22, -L * 0.30], r: [r * 0.16, r * 0.42], c: [wing, tips] }, { at: [r * 0.22, y0 + r * 0.16, -L * 0.62], r: [r * 0.05, r * 0.10], c: tips }], { n: 7, steps: 2, m, mirror: true });
  const T = tail * q, tw = fork ? 0.32 : 0.30;
  c.sheet([-1, -0.5, 0, 0.5, 1].map((s) => ({ pts: [[s * r * 0.25, y0 + r * 0.32, -L * 0.40], [s * T * tw * 0.7, y0 + r * 0.24, -L * 0.42 - T * 0.55], [s * T * tw * (fork ? 1.5 : 1), y0 + r * 0.18, -L * 0.42 - T * (1 - (fork ? -0.55 * Math.abs(s) + 0.2 : 0.22 * s * s))]], c: [top, wing, tips], j: 'tail' })), { m });
  if (legs) c.tube([{ at: [r * 0.38, y0 - r * 0.35, -L * 0.06], r: r * 0.22, c: [under, under], j: 'foot' }, { at: [r * 0.38, y0 - r * 0.95 - legs * 0.10, -L * 0.05], r: Math.max(0.006, r * 0.09), c: legCol }, { at: [r * 0.38, legs * 0.45, -L * 0.02 - legs * 0.05], r: Math.max(0.0055, r * 0.075) }, { at: [r * 0.38, 0.014, 0], r: Math.max(0.0055, r * 0.075) }, { at: [r * 0.42, 0.006, L * 0.12], r: [r * 0.24, 0.006] }], { n: 5, steps: 2, m: HORN, mirror: true });
};

/** Two wings like leaves, for the light among the trees */
export const butterfly = ({ a, b }) => (c) => {
  c.joint('l', 2, [0.004, 0.03, 0]).joint('r', 2, [-0.004, 0.03, 0]).pairs({ l: 'r' });
  c.tube([{ at: [0, 0.03, -0.05], r: 0.004, c: '#241c1a', j: null }, { at: [0, 0.03, 0], r: 0.008 }, { at: [0, 0.03, 0.045], r: 0.005 }], { n: 4, steps: 1 });
  c.sheet([{ pts: [[0.004, 0.03, 0.03], [0.004, 0.03, 0], [0.004, 0.03, -0.03]], c: [a, b, a], j: 'l' }, { pts: [[0.06, 0.032, 0.065], [0.055, 0.032, 0.005], [0.05, 0.03, -0.06]], c: [a, b, a] }, { pts: [[0.105, 0.032, 0.075], [0.075, 0.032, 0.012], [0.07, 0.03, -0.078]], c: ['#241c1a', a, '#241c1a'] }], { m: CLOTH, mirror: true });
};

const G = {
  bighorn: goat({ coat: '#8a6142', under: '#e9dcc4', rump: '#f3ead9', face: '#8f6a4c', legCol: ['#6b4a33', '#5b3f2d', '#e4d6bd'], horn: 'curl' }),
  ibex: goat({ coat: '#7d6a55', under: '#cfc0a6', face: '#6a5745', legCol: ['#5c4a3a', '#3f332a', '#4a3c30'], horn: 'arch', hornCol: '#6f5f4b', beard: true }),
  // whiter than snow in the light, blue in the shade
  snowgoat: goat({ coat: '#efe9da', under: '#dcd3c0', face: '#eae2d0', legCol: ['#e6dfce', '#d9d0bd', '#cfc6b3'], horn: 'spike', hornCol: '#2e2a29', beard: true, thick: 1.14 }),
  fox: fox({ coat: '#c4622b', under: '#f2e6d4', sock: '#2b1f1b', tip: '#f6eee2' }), icefox: fox({ coat: '#e9e7e2', under: '#d4d3d0', sock: '#dfddd8', tip: '#c9c8c6' }),
  monkey: monkey({ coat: '#6e4c30', under: '#c9a574', face: '#d2a882', crown: '#4b3222' }), goldmonkey: monkey({ coat: '#d9912c', under: '#f3d28c', face: '#7aa0c4', crown: '#e8a93a' }),
  meerkat, seal: seal({ coat: '#c3bcae', under: '#e6dfcf', dark: '#8b8478' }), sealpup: seal({ coat: '#d8d3c6', under: '#efeadd', dark: '#8f8a80' }), penguin,
  swallow: bird({ top: '#1f2a44', under: '#e9dccb', wing: '#1b2236', wingUnder: '#4a4f5e', tips: '#151823', head: '#8c3b22', crown: '#1f2a44', beak: '#1b1a1e', span: 0.17, chord: 0.055, long: 0.15, legs: 0.01, tail: 0.16, fork: 1, fingers: 0, bill: 0.02 }),
  raven: bird({ top: '#1b1c22', under: '#17181d', wing: '#1a1b22', wingUnder: '#2a2c36', tips: '#101116', beak: '#17161a', span: 0.60, chord: 0.21, long: 0.40, fingers: 1, legs: 0.07, bill: 0.07, hook: 0.3 }),
  gull: bird({ top: '#c9ced4', under: '#f7f5f0', wing: '#a9b1bb', wingUnder: '#eceae4', tips: '#26282d', head: '#fbf9f4', crown: '#fbf9f4', beak: '#e8b02e', span: 0.66, chord: 0.15, long: 0.40, fingers: 0.2, legs: 0.10, legCol: '#d99a86', bill: 0.055, hook: 0.25 }),
  puffin: bird({ top: '#1c1d24', under: '#f3f1ea', wing: '#1f2028', wingUnder: '#8f8f94', tips: '#15161b', head: '#f1efe8', crown: '#1c1d24', beak: '#e4572a', span: 0.27, chord: 0.085, long: 0.24, fat: 1.25, fingers: 0, legs: 0.06, legCol: '#e8792c', bill: 0.045, tail: 0.10 }),
  parrot: bird({ top: '#c8261f', under: '#d8352a', wing: '#1f58b8', wingUnder: '#c8261f', tips: '#1b3f96', head: '#d12a21', crown: '#d12a21', beak: '#efe5d2', span: 0.46, chord: 0.15, long: 0.36, fingers: 0.5, legs: 0.05, bill: 0.05, hook: 1, tail: 0.62 }),
  greenparrot: bird({ top: '#3c9a34', under: '#8cc63a', wing: '#2f8a3a', wingUnder: '#e2c234', tips: '#1c5a8c', head: '#52a83a', crown: '#e0452c', beak: '#3a3532', span: 0.36, chord: 0.12, long: 0.28, fingers: 0.4, legs: 0.04, bill: 0.04, hook: 1, tail: 0.40 }),
  crane: bird({ top: '#eceae6', under: '#f7f5f1', wing: '#efede9', wingUnder: '#f2f0ec', tips: '#1f2024', head: '#26262b', crown: '#c3352a', beak: '#6b6656', span: 1.05, chord: 0.27, long: 0.62, fingers: 0.9, neck: 0.52, legs: 0.62, legCol: '#39363a', bill: 0.10, tail: 0.13 }),
  flamingo: bird({ top: '#f2a79c', under: '#f6bdb0', wing: '#ee7f72', wingUnder: '#e2574c', tips: '#1f1c20', head: '#f6b9ac', crown: '#f6b9ac', beak: '#33292b', span: 0.62, chord: 0.17, long: 0.46, fingers: 0.3, neck: 0.62, legs: 0.68, legCol: '#e88478', bill: 0.06, hook: 1, tail: 0.09 }),
  bluefly: butterfly({ a: '#1d63d8', b: '#5fc0ff' }), sunfly: butterfly({ a: '#f08a1f', b: '#ffd45a' }),
};
export { G as BEASTS };
