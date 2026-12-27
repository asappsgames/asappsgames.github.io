// Small maths used everywhere in the game. No state in here.
import * as THREE from 'three';

export const TAU = Math.PI * 2, V3 = THREE.Vector3;
export const { clamp, lerp } = THREE.MathUtils;
/** 0 below a, 1 above b, eased in between. */
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Moves a towards b, the same way whatever the frame rate. */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const wrap = (a) => a - TAU * Math.round(a / TAU);
/** Seeded random numbers: the same seed gives the same row of numbers. */
export const rng = (seed) => {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
/** A colour as light (linear numbers), times a strength. */
export const lin = (hex, gain = 1) => { const c = new THREE.Color(hex); return new V3(c.r * gain, c.g * gain, c.b * gain); };
/** A spring that never explodes. o[x] is the position, o[v] its speed. */
export function spring(o, x, v, goal, freq, ratio, dt) {
  const w = freq * TAU, f = 1 + 2 * dt * ratio * w, a = dt * w * w, b = dt * a, d = 1 / (f + b), at = o[x];
  o[x] = (f * at + dt * o[v] + b * goal) * d; o[v] = (o[v] + a * (goal - at)) * d;
}
/** Straight lines through [[x, y], ...]. */
export function keyed(K, x) {
  if (x <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (x < K[i][0]) return lerp(K[i - 1][1], K[i][1], (x - K[i - 1][0]) / (K[i][0] - K[i - 1][0]));
  return K[K.length - 1][1];
}
/** A number as GLSL text. */
export const glf = (n) => { const s = String(+n.toFixed(6)); return /[.e]/.test(s) ? s : s + '.'; };
