// What lives in the drowned valley (life.js, critters.js): belted cows on the meadows, swallows over the water, swans that glide between the towers, a stork's nest in the crown of a drowned tree, trout that jump.
// And what one finds only through the glass: the tin traveller in a bathtub, a cat on a pole in the middle of the lake, and, when the lake is empty, somebody in a boat on the grass who is as surprised as we are. All of it rises and falls with the lake.
import { BEASTS, bird, legs } from './beasts.js';
import { TAU, clamp, damp, lerp, sstep } from './core.js';
import { SKIN } from './critters.js';
import { nest, traveller } from './finds.js';
import { tin } from './tin.js';

const { FUR, WET, HORN, METAL, GLOW } = SKIN;
const RIGHT = { x: 271, z: -414, c: 1.9, n: 20, y: 418.34, s: 0.0946, d: 'YWt1fYWNlZ2mrrbAytXf6vT+AABdZ3F6goqSmqOrtL7I093o8vwAAFdhbHV+ho6Wn6evt8LN1+Lt9wAAUlxmb3iBipOaoqmwu8bR3Ofy/ABLVmFqc3yFjZWco6u0v8rW4ez2/0VRW2Rtdn+Hj5adpa24xM/Z5PD5PkpWX2hxeoKJkJifp7K9x9Dc6fM2Q1BZYmt0e4KKkZmgqrS+yNTg7S47SVRdZm51e4KJkZihq7XAzNjlJjRBTldhaG51e4GJkJmjrLfDz90fLTpIUltiaG50e4GIkZukrrrG1BgmM0BNVVxiaW50eoCJk5ylsL3LEiAtOkdPVl1jaW90eoKLlJ6ntMIOGiczQElQV15kaW91fIWPmKKsuQsUIS45QkpRWF9la3F4gImSnKawCBEbKDE6QkpRWWFmbXR6g42XoasFDhchKjI6Q0tTW2Jpb3Z+h5GbpQMMFRwkLDU9RUxUXGNrcniCjJagAQsTGSAnMDc/Rk5WXWVsc3yGkJsACBAXHSQqMjlASFBXXmdveIGLlaqqqqoKqqqqqgqqqqqqCqqqqqoqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=' };
const LEFT = { x: -309, z: -354, c: 1.9, n: 20, y: 420.36, s: 0.0935, d: '8+je08m9saSXiHprXlBDNysfEwfz6d/Uyr6xpJaHeWpdT0I1KR0RBfPp39XKvbCjlIZ4aVxOQDMnGw8D8uje08i7r6GThXdoWk0/MSUZDQHy593SxrqtoJKEdmdZTD0vIxcLAPHm29HFuKudkIN0ZlhKOy4jGAwB8eba0MO1qJuOgHNlV0k7LyQYDQPx5dnOwLOmmIt+cWRWSTwwJBkPBPHl2cy/saOWiXxvYlVJPDAlGxAF8eTYzL6wo5WIe25iVUk8MSYcEQbx5NjLvbCilId6bmFVST0xJxwRBvHk18q9r6GUh3puYVZLPzImGg8E8OPWybyvoZOGem5kWExBNCcbDwPw4tXIu66gk4Z7cGZbT0I1KRwQBPLj1ce6raCSh31zaV5RRTgrHxMH9OXWyLutoJSKf3VrYFRIOy8iFgr259jKvLCkmIyCeG1jV0s/MiYaDvjp2s3AtKickIV6cGZaTkI1KR0R++3e0sW4rKCViX5yaF1RRTgsIRT/8OPWyr2wpJmNgnZrYFRIPDAkF6qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=' };

// ================================================================ shapes
const cow = (c) => {
  const K = ['#1d1a1c', '#2a2527'], W = ['#efe9dc', '#ddd4c2'], N = '#2a2224';
  c.joint('neck', 0, [0, 1.12, 0.58]).joint('look', 1, [0, 1.20, 0.74], 'neck').joint('head', 0, [0, 1.32, 0.98], 'look').joint('ear', 0, [0, 1.42, 0.98], 'head').joint('horn', 3, [0, 1.46, 1.00], 'head').joint('tail', 0, [0, 1.26, -0.90]);
  c.tube([
    { at: [0, 1.10, -0.96], r: [0.10, 0.14], c: K, j: null }, { at: [0, 1.07, -0.88], r: [0.24, 0.27] }, { at: [0, 1.05, -0.62], r: [0.31, 0.33] }, { at: [0, 1.02, -0.30], r: [0.345, 0.36], c: K }, { at: [0, 1.01, -0.27], r: [0.35, 0.365], c: W }, { at: [0, 1.00, 0.02], r: [0.36, 0.375], c: W }, { at: [0, 1.01, 0.18], r: [0.345, 0.37], c: W }, { at: [0, 1.01, 0.21], r: [0.34, 0.37], c: K },
    { at: [0, 1.04, 0.48], r: [0.28, 0.35], j: 'neck', w: 0.1 }, { at: [0, 1.14, 0.72], r: [0.19, 0.29], j: 'neck', w: 0.7 }, { at: [0, 1.26, 0.90], r: [0.15, 0.22], j: 'look', w: 0.8 }, { at: [0, 1.35, 1.01], r: [0.145, 0.165], j: 'head', w: 0.6 }, { at: [0, 1.33, 1.13], r: [0.125, 0.135], w: 1 }, { at: [0, 1.24, 1.30], r: [0.090, 0.10] }, { at: [0, 1.17, 1.42], r: [0.092, 0.085], c: '#a48d86' }, { at: [0, 1.14, 1.47], r: [0.05, 0.045], c: '#8a706a' },
  ], { n: 12, steps: 2 });
  c.ball([0.118, 1.36, 1.12], 0.020, '#0e0b0b', { n: 5, j: 'head', m: WET, mirror: true });
  c.tube([{ at: [0.12, 1.42, 1.00], r: [0.03, 0.05], c: K, j: 'ear' }, { at: [0.25, 1.41, 0.97], r: [0.02, 0.065] }, { at: [0.33, 1.38, 0.96], r: [0.005, 0.01] }], { n: 6, steps: 2, mirror: true, side: [0, 0, 1] });
  c.tube([{ at: [0.075, 1.47, 1.01], r: 0.032, c: '#cbbb98', j: 'horn' }, { at: [0.17, 1.53, 1.02], r: 0.026 }, { at: [0.21, 1.62, 1.03], r: 0.006, c: '#3b332c' }], { n: 6, steps: 2, mirror: true, m: HORN });
  // a bell on a red strap
  c.tube([{ at: [0, 1.36, 0.80], r: [0.02, 0.035], c: '#b5382a', j: 'look' }, { at: [0.17, 1.22, 0.84], r: [0.015, 0.035] }, { at: [0, 1.00, 0.90], r: [0.02, 0.035] }, { at: [-0.17, 1.22, 0.84], r: [0.015, 0.035] }, { at: [0, 1.36, 0.80], r: [0.02, 0.035] }], { n: 5, steps: 2, side: [0, 0, 1] });
  c.tube([{ at: [0, 1.00, 0.92], r: 0.03, c: '#e2b04a', j: 'look' }, { at: [0, 0.95, 0.92], r: 0.058 }, { at: [0, 0.86, 0.92], r: 0.072 }, { at: [0, 0.855, 0.92], r: 0.02 }], { n: 8, steps: 1, m: METAL });
  c.tube([{ at: [0, 1.25, -0.92], r: 0.035, c: K, j: 'tail', w: 0.3 }, { at: [0, 0.95, -1.00], r: 0.020, w: 1 }, { at: [0, 0.62, -0.98], r: 0.022 }, { at: [0, 0.48, -0.97], r: 0.045, c: N }, { at: [0, 0.36, -0.96], r: 0.01 }], { n: 6, steps: 2 });
  c.ball([0, 0.70, -0.44], [0.13, 0.09, 0.15], '#d8a99c', { n: 7 });
  legs(c, { front: { x: 0.19, h: [0.95, 0.46], k: [0.52, 0.47], f: [0.13, 0.46], t: [0, 0.48], r: [0.16, 0.070, 0.050, 0.066] }, back: { x: 0.20, h: [1.00, -0.62], k: [0.56, -0.72], f: [0.13, -0.66], t: [0, -0.63], r: [0.23, 0.078, 0.052, 0.066] }, col: [K[0], K[1], K[1]] });
};
const swan = (c) => {
  const W = ['#fbfaf6', '#e9e8e4'];
  c.joint('neck', 0, [0, 0.34, 0.36]).joint('mid', 0, [0, 0.62, 0.54], 'neck').joint('look', 1, [0, 0.88, 0.45], 'mid').joint('head', 0, [0, 0.90, 0.47], 'look').joint('wing', 2, [0.16, 0.34, 0]).joint('wingr', 2, [-0.16, 0.34, 0]).pairs({ wing: 'wingr' });
  c.tube([{ at: [0, 0.44, -0.72], r: [0.03, 0.02], c: W, j: null }, { at: [0, 0.34, -0.56], r: [0.12, 0.09] }, { at: [0, 0.22, -0.28], r: [0.23, 0.20] }, { at: [0, 0.20, 0.04], r: [0.27, 0.23] }, { at: [0, 0.24, 0.28], r: [0.20, 0.19] }, { at: [0, 0.38, 0.45], r: [0.095, 0.105], j: 'neck', w: 0.7 }, { at: [0, 0.56, 0.54], r: 0.060, w: 1 }, { at: [0, 0.75, 0.50], r: 0.052, j: 'mid', w: 1 }, { at: [0, 0.89, 0.44], r: 0.055, j: 'look', w: 0.8 }, { at: [0, 0.945, 0.50], r: [0.058, 0.062], j: 'head', w: 0.8 }, { at: [0, 0.925, 0.575], r: 0.040, w: 1 }], { n: 10, steps: 2, m: SKIN.FEATHER });
  c.tube([{ at: [0, 0.925, 0.565], r: [0.032, 0.034], c: '#e8762a', j: 'head' }, { at: [0, 0.895, 0.64], r: [0.026, 0.018] }, { at: [0, 0.872, 0.70], r: [0.020, 0.010], c: '#2b2220' }], { n: 7, steps: 2, m: HORN }).ball([0, 0.955, 0.572], [0.018, 0.020, 0.024], '#17120f', { n: 6, j: 'head', m: WET }).ball([0.042, 0.952, 0.535], 0.009, '#0d0b0b', { n: 5, j: 'head', m: WET, mirror: true });
  c.tube([{ at: [0.13, 0.36, 0.24], r: [0.05, 0.12], c: W, j: 'wing' }, { at: [0.19, 0.42, -0.02], r: [0.07, 0.17] }, { at: [0.15, 0.46, -0.34], r: [0.05, 0.14] }, { at: [0.05, 0.47, -0.66], r: [0.012, 0.035] }], { n: 8, steps: 2, mirror: true, m: SKIN.FEATHER });
};
const trout = (c) => {
  c.joint('bend', 1, [0, 0, 0.02]).joint('fin', 1, [0, 0, -0.24], 'bend').joint('mouth', 3, [0, -0.012, 0.31]);
  const C = ['#5c6a34', '#ecd9a6'];
  c.tube([{ at: [0, 0.01, -0.28], r: [0.014, 0.026], c: C, j: 'bend', w: 1 }, { at: [0, 0.01, -0.18], r: [0.030, 0.045] }, { at: [0, 0.01, -0.04], r: [0.052, 0.078], c: ['#6d6f38', '#e79a6c'], w: 0.4 }, { at: [0, 0.01, 0.12], r: [0.060, 0.086], c: C, j: null }, { at: [0, 0.01, 0.27], r: [0.045, 0.058] }, { at: [0, 0.005, 0.33], r: [0.016, 0.022] }], { n: 9, steps: 2, m: WET });
  c.ball([0.040, 0.030, 0.262], [0.012, 0.022, 0.022], '#f6efd8', { n: 7, m: WET, axis: [1, 0, 0], mirror: true }).ball([0.050, 0.030, 0.264], [0.006, 0.013, 0.013], '#0b0a0a', { n: 6, m: WET, axis: [1, 0, 0], mirror: true });
  c.sheet([-1, -0.4, 0.4, 1].map((s) => ({ pts: [[0, 0.01 + s * 0.02, -0.26], [0, 0.01 + s * 0.07, -0.34], [0, 0.01 + s * 0.11, -0.42 + 0.06 * (1 - Math.abs(s))]], c: ['#8a7a3c', '#c0562f'], j: 'fin' })), { m: WET });
  c.sheet([0, 0.5, 1].map((s) => ({ pts: [[0, 0.085 - 0.01 * s, 0.06 - s * 0.12], [0, 0.145 - 0.045 * s, 0.02 - s * 0.14]], c: ['#6a6a34', '#b0522e'], j: null })), { m: WET });
  c.sheet([0, 0.5, 1].map((s) => ({ pts: [[0.045, -0.03, 0.17 - s * 0.05], [0.11, -0.075 + 0.01 * s, 0.12 - s * 0.07]], c: ['#b87a3c', '#d0692f'], j: null })), { m: WET, mirror: true });
  // a mouth that opens: a ring that grows
  c.tube([{ at: [0, -0.004, 0.325], r: 0.030, c: '#f0b89a', j: 'mouth' }, { at: [0, -0.004, 0.345], r: 0.034 }, { at: [0, -0.004, 0.343], r: 0.020, c: '#4a1f1a' }, { at: [0, -0.004, 0.325], r: 0.012, c: '#2a100d' }], { n: 9, steps: 1, m: WET });
};
/** sits; the tail hangs down */
const cat = (c) => {
  const K = ['#d98a3c', '#f4e6cf'], D = '#b9682a';
  c.joint('look', 1, [0, 0.36, 0.06]).joint('head', 0, [0, 0.37, 0.07], 'look').joint('ear', 0, [0, 0.47, 0.06], 'head').joint('tail', 0, [0, 0.05, -0.17]).joint('tip', 0, [0, -0.13, -0.27], 'tail').joint('paw', 0, [0.045, 0.24, 0.10]);
  c.tube([{ at: [0, 0.03, -0.17], r: [0.05, 0.04], c: K, j: null }, { at: [0, 0.09, -0.10], r: [0.115, 0.10] }, { at: [0, 0.19, -0.02], r: [0.095, 0.095] }, { at: [0, 0.29, 0.045], r: [0.070, 0.075] }, { at: [0, 0.355, 0.065], r: [0.052, 0.055], j: 'look', w: 0.5 }], { n: 10, steps: 2 });
  c.ball([0, 0.415, 0.090], [0.075, 0.066, 0.070], K, { n: 10, j: 'head', axis: [0, 0, 1] }).ball([0, 0.395, 0.150], [0.034, 0.024, 0.026], '#f7ecd8', { n: 7, j: 'head', axis: [0, 0, 1] }).ball([0, 0.408, 0.172], 0.009, '#c4706a', { n: 5, j: 'head', m: WET });
  c.ball([0.032, 0.432, 0.143], [0.014, 0.016, 0.008], '#8cf06a', { n: 6, j: 'head', m: GLOW, axis: [0, 0, 1], mirror: true });
  c.tube([{ at: [0.045, 0.455, 0.075], r: [0.034, 0.016], c: [D, '#e7b9a4'], j: 'ear' }, { at: [0.060, 0.500, 0.070], r: [0.018, 0.010] }, { at: [0.066, 0.530, 0.068], r: 0.002 }], { n: 6, steps: 1, mirror: true });
  c.tube([{ at: [-0.045, 0.24, 0.09], r: 0.032, c: K, j: null }, { at: [-0.045, 0.10, 0.115], r: 0.024 }, { at: [-0.045, 0.02, 0.12], r: 0.024, c: '#f4e6cf' }, { at: [-0.045, 0.015, 0.165], r: [0.026, 0.016] }], { n: 7, steps: 2 });
  c.tube([{ at: [0.045, 0.24, 0.09], r: 0.032, c: K, j: 'paw', w: 0.3 }, { at: [0.045, 0.10, 0.115], r: 0.024, w: 1 }, { at: [0.045, 0.02, 0.12], r: 0.024, c: '#f4e6cf' }, { at: [0.045, 0.015, 0.165], r: [0.026, 0.016] }], { n: 7, steps: 2 });
  c.ball([0.085, 0.055, -0.03], [0.045, 0.055, 0.095], K, { n: 7, mirror: true, axis: [0, 0, 1] });
  c.tube([{ at: [0, 0.05, -0.17], r: 0.028, c: K, j: 'tail', w: 0.4 }, { at: [0, -0.02, -0.25], r: 0.026, w: 1 }, { at: [0, -0.16, -0.28], r: 0.024, c: [D, D], j: 'tip' }, { at: [0, -0.30, -0.27], r: 0.020, c: K }, { at: [0, -0.36, -0.24], r: 0.008, c: [D, D] }], { n: 7, steps: 2 });
};
/** a tub of white enamel with lion's feet, an oar in his hand, a yellow duck on the rim */
const tub = (c) => {
  const E = '#e9e5d9', I = '#ccd4d4';
  c.tube([{ at: [0, 0.02, 0.20], r: [0.24, 0.52], c: E, j: null }, { at: [0, 0.06, 0.20], r: [0.33, 0.66] }, { at: [0, 0.28, 0.20], r: [0.40, 0.76] }, { at: [0, 0.50, 0.20], r: [0.44, 0.82] }, { at: [0, 0.535, 0.20], r: [0.475, 0.855], c: '#f2eee2' }, { at: [0, 0.545, 0.20], r: [0.45, 0.83] }, { at: [0, 0.50, 0.20], r: [0.41, 0.79], c: I }, { at: [0, 0.34, 0.20], r: [0.36, 0.72], c: '#9ed0d0' }, { at: [0, 0.335, 0.20], r: [0.04, 0.08], c: '#8cc4c6' }], { n: 18, steps: 1, m: WET });
  for (const z of [-0.36, 0.76]) c.ball([0.27, 0.0, z], [0.06, 0.07, 0.07], '#d0a048', { n: 7, m: METAL, mirror: true });
  c.tube([{ at: [0, 0.52, 1.00], r: 0.022, c: '#c9ccd0' }, { at: [0, 0.74, 1.01], r: 0.020 }, { at: [0, 0.80, 0.94], r: 0.022 }, { at: [0, 0.76, 0.88], r: 0.026 }], { n: 7, steps: 2, m: METAL }).ball([0.07, 0.70, 1.01], [0.045, 0.018, 0.018], '#d0a048', { n: 6, m: METAL, axis: [1, 0, 0], mirror: true });
  c.ball([-0.36, 0.60, 0.62], [0.050, 0.042, 0.065], '#f4c22e', { n: 8, m: WET, axis: [0, 0, 1] }).ball([-0.36, 0.665, 0.655], 0.033, '#f4c22e', { n: 7, m: WET }).ball([-0.36, 0.660, 0.693], [0.016, 0.008, 0.018], '#e8622a', { n: 5, m: WET, axis: [0, 0, 1] });
  for (const [x, y, z, r] of [[0.20, 0.36, 0.55, 0.09], [-0.10, 0.37, 0.72, 0.11], [0.12, 0.37, 0.80, 0.08], [-0.22, 0.36, 0.40, 0.07], [0.05, 0.40, 0.62, 0.08]]) c.ball([x, y, z], r, '#ffffff', { n: 7 });
  c.tube([{ at: [-0.235, 0.36, 0.05], r: 0.020, c: '#b08850', j: 'prop' }, { at: [-0.235, -0.02, 0.05], r: 0.018 }, { at: [-0.235, -0.42, 0.05], r: 0.018 }, { at: [-0.235, -0.48, 0.05], r: [0.06, 0.014], c: '#c4452e' }, { at: [-0.235, -0.78, 0.05], r: [0.075, 0.010] }], { n: 7, steps: 1 }).tube([{ at: [-0.235, 0.36, 0.05], r: 0.020, c: '#b08850', j: 'prop' }, { at: [-0.235, 0.66, 0.05], r: 0.018 }], { n: 6, steps: 1 });
};
export const SHAPES = {
  cow, swan, trout, cat, nest, tin: traveller(tub), swallow: BEASTS.swallow,
  stork: bird({ top: '#f4f2ec', under: '#faf8f2', wing: '#f1eee6', wingUnder: '#efece4', tips: '#191a1e', head: '#faf8f2', crown: '#faf8f2', beak: '#d8412c', span: 0.95, chord: 0.26, long: 0.60, fingers: 0.9, neck: 0.42, legs: 0.55, legCol: '#d8412c', bill: 0.17, tail: 0.10 }),
};

// ================================================================ what they do
export const valleyLife = (lake, { night, basin, pole }) => {
  const wrap = (a) => a - TAU * Math.round(a / TAU);
  /** something that floats: on the water, or on the floor when there is none left under it */
  const float = (o, w, deep) => { const y = lake.at(o.p.x, o.p.z), g = lake.floor(o.p.x, o.p.z), dry = g > y - deep * o.size; o.p.y = dry ? g : y - deep * o.size; o.dry = damp(o.dry || 0, dry ? 1 : 0, 3, w); return dry; };
  const ripple = (o, life, k) => { if (life.R() < k) lake.ring(o.p.x, o.p.z, 0.10); };
  /** a swan goes round and round between the towers, slowly, and stops now and then */
  const glide = (path, pace) => (o, w, life) => {
    const { a, n } = o, L = path.length, was = o.s ?? (o.s = life.R() * L), rest = Math.sin(o.t * 0.13 + o.seed * 9) > 0.55, fright = life.heard < 2.5 && life.last.distanceTo(o.p) < 60;
    o.v = damp(o.v || 0, fright ? 5 : rest ? 0.05 : pace, 0.8, w); const i = Math.floor(o.s) % L, A = path[i], Z = path[(i + 1) % L], d = Math.hypot(Z[0] - A[0], Z[1] - A[1]); o.s = (was + o.v * w / d) % L; const at = (s) => { const q = ((s % L) + L) % L, k = Math.floor(q), f = q - k, p = (j) => path[((k + j) % L + L) % L], b = (m) => 0.5 * (2 * p(0)[m] + (p(1)[m] - p(-1)[m]) * f + (2 * p(-1)[m] - 5 * p(0)[m] + 4 * p(1)[m] - p(2)[m]) * f * f + (3 * p(0)[m] - p(-1)[m] - 3 * p(1)[m] + p(2)[m]) * f * f * f); return [b(0), b(1)]; };
    const [x, z] = at(o.s), [x2, z2] = at(o.s + 0.06); o.p.x = x; o.p.z = z; o.turn += clamp(wrap(Math.atan2(x2 - x, z2 - z) - o.turn), -1.2 * w, 1.2 * w); float(o, w, 0.13);
    const dip = rest && Math.sin(o.t * 0.4 + o.seed * 5) > 0.1 && !fright ? 1 : 0; o.dip = damp(o.dip || 0, dip, 2, w); o.up = damp(o.up || 0, fright ? 1 : 0, 6, w);
    a[n.neck] = 0.06 * Math.sin(o.t * 0.8) + 1.35 * o.dip - 0.15 * o.up; a[n.mid] = 1.0 * o.dip; a[n.look] = (1 - o.dip) * 0.7 * Math.sin(o.t * 0.33 + o.seed * 7); a[n.head] = 0.4 * o.dip + 0.1 * Math.sin(o.t * 1.1); a[n.wing] = 0.10 + 0.5 * o.up * (1 + Math.sin(o.t * 14)); a[n.wingr] = -a[n.wing];
    o.nod = 0.02 * Math.sin(o.t * 1.4) - 0.10 * o.dry; ripple(o, life, w * 0.5 * (0.3 + o.v));
  };
  const leap = (o, w, life) => {
    // out of the water, a turn in the air, and back
    const { a, n } = o; o.wait = (o.wait ?? 3 + 6 * o.seed) - w; o.k = 0; if (o.wait > 0) return; const u = o.j ?? 0;
    if (!u) { const R = life.R; o.x0 = -40 + 90 * R(); o.z0 = -190 - 110 * R(); o.dir = R() * TAU; o.big = 0.8 + R() * 0.5; if (lake.floor(o.x0, o.z0) > lake.level - 4) { o.wait = 2; return; } lake.ring(o.x0, o.z0, 0.25); life.G.fx.blow(o.x0, lake.level, o.z0, 0, 4, 0, 0.8, 2, 0.8, [0.5, 0.58, 0.6], { alpha: 0.6, fall: 7 }); }
    o.j = u + w / 1.15; if (o.j >= 1) { o.j = 0; o.wait = 4 + 9 * life.R(); const x = o.p.x, z = o.p.z; lake.ring(x, z, 0.35); for (let i = 0; i < 3; i++) life.G.fx.blow(x + life.R() - 0.5, lake.level, z, 0, 3 + 3 * life.R(), 0, 0.8, 2.2, 0.9, [0.5, 0.58, 0.6], { alpha: 0.6, fall: 7 }); return; }
    const k = o.j; o.k = 1; o.turn = o.dir; o.p.set(o.x0 + Math.sin(o.dir) * 6 * k, lake.level + 4 * 3.4 * o.big * k * (1 - k) - 0.3, o.z0 + Math.cos(o.dir) * 6 * k); o.nod = lerp(-1.1, 1.15, k); o.roll = 0.6 * Math.sin(k * 6); a[n.bend] = 0.7 * Math.sin(k * 26); a[n.fin] = 0.6 * Math.sin(k * 26 - 1); a[n.mouth] = 0.4;
  };
  return {
    shapes: SHAPES, seed: 77, lift: 0.10, kinds: { cow: 9, swan: 4, trout: 3, cat: 1, nest: 1, tin: 1, swallow: 12, stork: 2 },
    herds: [{ kind: 'cow', way: 'cow', map: RIGHT, n: 5, size: 2.0, males: 0, young: 1 }, { kind: 'cow', way: 'cow', map: LEFT, n: 4, size: 2.0, males: 0, young: 1 }],
    birds: [
      { kind: 'swallow', n: 11, home: [0, 414, -250], ring: 85, up: 9, flat: 0.7, pace: 17, beat: 5.5, glide: 0.6, size: 4.2 },
      { kind: 'stork', n: 2, home: [-140, 440, -360], seats: [[-145.4, 412.5, -371.2, 0.9], [-151.5, 411.8, -408, 0.4]], ring: 60, up: 22, pace: 11, beat: 1.7, glide: 0.75, size: 2.5, stand: -0.05 },
    ],
    finds: [
      { id: 'valley-traveller', waves: true, kind: 'tin', at: [66, 408, -236], turn: -0.2, size: 2.3, r: 2.4, mid: 0.8, step(o, w, life) {
        const dry = float(o, w, 0.30), row = dry ? 0 : 1, s = o.t * 1.7; o.p.x = 66 + 16 * Math.sin(o.t * 0.05); o.p.z = -236 + 9 * Math.sin(o.t * 0.071 + 1); o.turn = -0.25 + 0.5 * Math.sin(o.t * 0.05 + 1.2);
        tin(o, w, life, { ll: -1.42, lr: -1.42, lk: 0.25, lq: 0.25, al: -1.15 + 0.1 * Math.sin(o.t * 0.7), ae: -0.5, ar: -0.75 + 0.35 * Math.sin(s) * row, ax: -0.5 + 0.2 * Math.cos(s) * row, prop: 1.0 + 0.3 * Math.sin(s + 0.8) * row });
        // aground he sits askew, and rows all the same after a while
        o.nod = 0.03 * Math.sin(o.t * 1.2) * row + 0.10 * o.dry; o.roll = 0.05 * Math.sin(o.t * 0.9) * row + 0.17 * o.dry; ripple(o, life, w * 0.6 * row);
      } },
      { id: 'valley-cat', kind: 'cat', at: pole, size: 3.4, r: 1.3, mid: 0.3, turn: 0.2, step(o, w, life) {
        const { a, n } = o, EP = life.G.gun.EP, to = clamp(wrap(Math.atan2(EP.x - o.p.x, EP.z - o.p.z) - o.turn), -1.3, 1.3), bang = life.heard < 1.4, sees = o.seen > 0.5 || bang, wash = !sees && Math.sin(o.t * 0.21) > 0.25 ? 1 : 0; o.w = damp(o.w || 0, wash, 3, w);
        o.look = damp(o.look || 0, sees ? to : 0.9 * Math.sin(o.t * 0.27) * (1 - o.w), 5, w); a[n.look] = o.look; a[n.head] = lerp(sees ? -0.10 : 0.12 + 0.08 * Math.sin(o.t * 0.5), 0.55 + 0.18 * Math.sin(o.t * 8), o.w); a[n.paw] = -(1.75 + 0.22 * Math.sin(o.t * 8)) * o.w; a[n.ear] = bang ? 0.8 : 0.1 * Math.sin(o.t * 3.1) ** 9; a[n.tail] = 0.12 * Math.sin(o.t * 0.9); a[n.tip] = 0.35 * Math.sin(o.t * 1.3 + 0.6) + (bang ? 0.5 * Math.sin(o.t * 30) : 0);
      } },
      { kind: 'nest', at: [-145.4, 411.6, -371.4], size: 2.6, r: 2, step(o, w, life) { const { a, n } = o; for (let i = 1; i < 4; i++) { a[n['n' + i]] = 0.18 * Math.sin(o.t * 1.7 + i * 2) - 0.1; a[n['b' + i]] = Math.max(0.001, Math.sin(o.t * 0.8 + i * 1.3) > 0.2 ? 0.55 + 0.45 * Math.abs(Math.sin(o.t * 7 + i)) : 0.05); } } },
      // stands on its tail in a boat when the lake has gone, mouth open, and spits a small fountain
      { id: 'valley-fish', kind: 'trout', at: basin, size: 5.2, r: 1.8, mid: 0.0, turn: 0.1, step(o, w, life) {
        const { a, n } = o, dry = lake.level < basin[1] - 0.6, EP = life.G.gun.EP; o.rise = damp(o.rise || 0, dry ? 1 : 0, 2.5, w); o.k = o.rise > 0.03 ? 1 : 0; if (!o.k) return; const to = Math.atan2(EP.x - o.p.x, EP.z - o.p.z), sees = o.seen > 0.6;
        o.turn = o.turn + clamp(wrap((sees ? to : to + 1.3 * Math.sin(o.t * 0.4)) - o.turn), -2 * w, 2 * w); o.nod = -1.2 + 0.35 * (sees ? 1 : 0); o.p.y = basin[1] - 2.2 * (1 - o.rise) + 0.12 * Math.sin(o.t * 2.2); a[n.bend] = 0.25 * Math.sin(o.t * 3); a[n.fin] = 0.5 * Math.sin(o.t * 3.4); const gulp = Math.max(0, Math.sin(o.t * 2.4)); a[n.mouth] = sees ? 1.15 : 0.25 + 0.75 * gulp;
        if (o.t % 7 < 1.2 && !sees && life.R() < w * 40 && life.inView(o.p, 6)) life.G.fx.blow(o.p.x + Math.sin(o.turn) * 0.7, o.p.y + 1.9, o.p.z + Math.cos(o.turn) * 0.7, Math.sin(o.turn) * 1.6, 6, Math.cos(o.turn) * 1.6, 0.18, 0.5, 0.9, [0.6, 0.7, 0.74], { alpha: 0.7, fall: 12 });
      } },
      { kind: 'swan', at: [0, 408, -280], size: 3.0, r: 1.6, mid: 0.5, step: glide([[-20, -262], [30, -250], [70, -290], [40, -322], [-10, -334], [-60, -318], [-70, -280]], 1.7) },
      { kind: 'swan', at: [0, 408, -280], size: 3.0, r: 1.6, mid: 0.5, step: glide([[-34, -256], [10, -238], [58, -262], [64, -306], [10, -318], [-50, -300]], 1.6) },
      { kind: 'swan', at: [0, 408, -280], size: 2.8, r: 1.6, mid: 0.5, step: glide([[-104, -470], [-90, -520], [-30, -548], [40, -560], [96, -520], [60, -546], [-40, -566], [-110, -520]], 1.8) },
      ...[0, 1, 2].map(() => ({ kind: 'trout', at: [0, 380, -230], size: 3.6, r: 0.8, step: leap })),
    ],
    struck(p, slope, life) { if (slope > 0.9 && p.y > lake.level + 6) life.slide(p, { rgb: [0.32, 0.31, 0.28], stone: 3, big: 1.8, long: 2.2 }); },
    /** at night there are no swallows, but something else over the meadows */
    step(life) { const { fx } = life.G; if (!night()) return; const t = life.time; for (let i = 0; i < 9; i++) { const s = i & 1 ? 1 : -1, x = s * (206 + 14 * (i % 4)) + 9 * Math.sin(t * 0.31 + i * 2), z = -200 - 38 * i + 9 * Math.cos(t * 0.27 + i), k = Math.max(0, Math.sin(t * 1.3 + i * 2.6)) ** 2; if (k > 0.05 && life.inView(life.tmp.set(x, life.ground(x, z) + 3 + 2 * Math.sin(t * 0.7 + i), z), 3)) fx.lamp(life.tmp, 0.9, 0.9 * k, 1.5 * k, 0.35 * k, 1); } },
  };
};
