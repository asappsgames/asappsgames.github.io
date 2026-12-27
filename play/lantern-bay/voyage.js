// The voyage to a bay that has just opened: the camera rises over the bay one knows, behind the horizon something shines in the colours of the new one, one flies into that light, and comes down out of the sky of the
// new bay while its lamps wake one after the other. game.js flies it (unveil); here is what it looks like: the light on the horizon, the mist of light in between (drawn by painter.js), and the way of the camera.
import { MOTE, SOFT } from './fx.js';
import { TAU, clamp, ease, lerp, lin } from './tools.js';

export const RISE = 1.9, FALL = 3.2, SHUT = 0.7;                                      // seconds: up and into the light, down into the new bay, and how long the mist needs to close
/** What shines behind the horizon. low, high: colour of the light, below and above. curtain: how much it hangs in folds like a northern light. sparks: lights that rise with it. mist: three colours of the mist, dark to bright, as on the screen. */
const LIGHTS = {
  harbour: { low: '#ffb35c', high: '#3f86a8', curtain: 0.1, sparks: '#ffd48a', mist: ['#0c2237', '#3b7f97', '#ffe3ad'] },
  sound: { low: '#3dffb0', high: '#8a5cff', curtain: 1, sparks: '#c8f4ff', mist: ['#0b2146', '#2aa58c', '#d9fff0'] },
  lagoon: { low: '#ff5f9c', high: '#9a3fae', curtain: 0.15, sparks: '#ffc2d8', mist: ['#371038', '#c24a83', '#ffe4ea'] },
  isle: { low: '#ff5a1f', high: '#a01f38', curtain: 0.1, sparks: '#ffb45a', mist: ['#2a0c18', '#d5502b', '#ffdca4'] },
  sky: { low: '#ffb066', high: '#c07fd0', curtain: 0, sparks: '#fff0c8', mist: ['#5b4b88', '#e59a72', '#fff5de'] },
  deep: { low: '#35f0d8', high: '#1766b8', curtain: 0.6, sparks: '#b8fff2', mist: ['#04303f', '#1c9a9a', '#cffff5'] },
  grotto: { low: '#3fe4e6', high: '#4b48b4', curtain: 0.35, sparks: '#a8fff6', mist: ['#0a0f2e', '#2f6f9c', '#dcf6ff'] },
  garden: { low: '#ffc04a', high: '#6fa85a', curtain: 0, sparks: '#fff2b8', mist: ['#24381c', '#c9963a', '#fff3c4'] },
  festival: { low: '#ffa24c', high: '#8c3f98', curtain: 0.1, sparks: '#ffe6b0', mist: ['#26103c', '#c4603c', '#ffe9c2'] },
};
/** Their later chapters, at night. */
const NIGHTS = {
  harbour: { low: '#8fc8dc', high: '#2a5674', curtain: 0.1, sparks: '#dff4ff', mist: ['#060f20', '#2b5876', '#c6e6f2'] },
  sound: { low: '#7f8dff', high: '#4a2fae', curtain: 0.8, sparks: '#e6ecff', mist: ['#081430', '#3d52b0', '#d6deff'] },
  lagoon: { low: '#2fe6cf', high: '#1d4f96', curtain: 0.4, sparks: '#b6fff4', mist: ['#0f1030', '#1c8088', '#b4fff2'] },
  isle: { low: '#ff3f2a', high: '#8a1440', curtain: 0.1, sparks: '#ff9a5a', mist: ['#1d0714', '#a8263a', '#ffc094'] },
  sky: { low: '#9fb4ff', high: '#2a3a86', curtain: 0, sparks: '#f0f4ff', mist: ['#0e1532', '#40549a', '#e4ecff'] },
  deep: { low: '#7a6aff', high: '#1a2a96', curtain: 0.6, sparks: '#d8ccff', mist: ['#050a28', '#3d42ac', '#cdc0ff'] },
  grotto: { low: '#22d6c0', high: '#141a58', curtain: 0.35, sparks: '#8ffbe6', mist: ['#03101c', '#126a78', '#b2fff0'] },
  garden: { low: '#b98cff', high: '#3a2a78', curtain: 0.1, sparks: '#d8ff9a', mist: ['#140c2a', '#6a4fa8', '#e6f6c8'] },
  festival: { low: '#8fa6ff', high: '#2a2f80', curtain: 0.1, sparks: '#ffd9a0', mist: ['#070b22', '#3b4a96', '#e2e8ff'] },
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** The light of one bay. night: its later chapter. */
export function lightOf(bay, night) { const all = night ? NIGHTS : LIGHTS, l = all[bay] || all.harbour; return { low: lin(l.low), high: lin(l.high), sparks: lin(l.sparks), curtain: l.curtain, mist: l.mist.map(hex) }; }

/** The light behind the horizon of the old bay, k: 0 to 1. x: over which part of the horizon it stands. thin: how much of it a sky can take (the black sun of the isle must stay black). */
export function dawn(fx, light, k, t, x, thin = 1) {
  if (k <= 0) return; const { low, high, sparks, curtain } = light, z = -420, wide = 230;
  const calm = (1 - 0.62 * curtain) * thin; fx.sprite(x, 8, z, 330 * k, low, 0.42 * k * calm, SOFT); fx.sprite(x, 2, z, 150 * k, low, 0.75 * k * calm, SOFT); fx.sprite(x, 90, z, 520 * k, high, 0.26 * k * (1 - 0.3 * curtain) * thin, SOFT);
  if (curtain) for (let i = 0; i < 54; i++) { // folds that sway, bright at their foot
    const u = i / 53 * 2 - 1, fold = 0.12 + 0.88 * Math.abs(Math.sin(i * 0.61 + 2.1 * Math.sin(u * 3.1 + t * 0.5) + t * 0.8)) ** 3, a = u * wide + 26 * Math.sin(u * 5 + t * 0.9), foot = 14 + 17 * Math.sin(u * 4.4 + t * 0.6) + 6 * Math.sin(u * 13), tall = (95 + 75 * fold) * k, b = curtain * k * fold * (1 - 0.5 * u * u);
    for (let j = 0; j < 9; j++) { const v = j / 8; fx.sprite(x + a + 12 * Math.sin(v * 2.6 + t + u * 6), foot + tall * v, z + 4, lerp(17, 30, v), low.map((c, n) => lerp(c, high[n], ease(v * 1.2))), (j ? 0.42 : 0.62) * b * (1 - v) ** 0.8, SOFT); }
  }
  for (let i = 0; i < 60; i++) { const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1), r2 = Math.abs(Math.sin(i * 78.233) * 12543.123 % 1), p = (t * (0.10 + 0.12 * r) + r2) % 1; fx.sprite(x + (r - 0.5) * 2 * wide * (0.3 + 0.7 * p), 4 + 130 * p * k, z + 10, 2.2 + 2.6 * r2, sparks, 2.4 * k * Math.sin(Math.PI * p) * (0.6 + 0.4 * Math.sin(t * 6 + i)), MOTE); }
}

/** Where the camera is on its way up, k: 0 to 1. from: where it began. top: how high the tower of this bay is. Slowly at first, then faster and faster over the roof towards the light. */
export function rising(from, k, top, x) {
  const a = ease(k), b = clamp(k) ** 2.6; return { ...from, x: lerp(from.x, x * 0.35, a * 0.6), y: lerp(from.y, Math.max(from.y + 6, top + 9), a), z: from.z - 34 * b - 5 * a, pitch: lerp(from.pitch, 0.075, ease(k * 1.15)), yaw: lerp(from.yaw, 0, a), f: from.f * lerp(1, 0.92, b) };
}
/** And down: from the sky of the new bay to the place where it always stands (to). */
export function falling(to, k) { const a = 1 - (1 - clamp(k)) ** 3; return { ...to, y: lerp(to.y + 13, to.y, a), z: lerp(to.z + 9, to.z, a), pitch: lerp(to.pitch + 0.30, to.pitch, ease(k * 1.08)) }; }
