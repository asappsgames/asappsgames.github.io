// Small numbers helpers used all over the game.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** Moves a towards b, the same way at any frame rate. */
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
/** '#rrggbb' -> linear light. */
export const lin = (hex, k = 1) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * k);
/** Seeded random numbers: the same seed always gives the same bay. */
export function random(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** How far the windows of a bay are awake in a finish, t seconds after the last lamp. A wave of light wakes them, from that lamp outwards (uWoke, game.js); when it has run over the whole bay they simply all burn. */
export const windows = (bay, t) => (t < 4.8 ? bay.woke.play : 1.05);
