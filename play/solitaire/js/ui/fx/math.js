/**
 * The celebration engine's maths — the app's lib/ui/celebrations/fx_math.dart,
 * itself ported 1:1 from the approved mockups (engine.js). A celebration is a
 * pure function of its clock t (ms), so these helpers are pure too, and the
 * seeded generator is the mockups' mulberry32, bit for bit: a celebration lays
 * out exactly as it does in the app.
 */

export const TAU = Math.PI * 2;
export const D2R = Math.PI / 180;

/** @param {number} v */
export const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** @param {number} a @param {number} b @param {number} t */
export const lerp = (a, b, t) => a + (b - a) * t;
/** 0→1 as t goes from a to a + d. */
export const seg = (t, a, d) => c01((t - a) / d);
/** 0→1→0 over u in 0..1. */
export const bump = (u) => Math.sin(Math.PI * c01(u));

/** The mockups' easing set (`E.*`). */
export const E = {
  inQ: (t) => t * t,
  outQ: (t) => 1 - (1 - t) * (1 - t),
  ioQ: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  inC: (t) => t * t * t,
  outC: (t) => 1 - (1 - t) ** 3,
  ioC: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outQuart: (t) => 1 - (1 - t) ** 4,
};

/** A decaying wobble 0 → ±1 → 0; ts in seconds. */
export const wob = (ts, f = 3, decay = 6) => (ts <= 0 ? 0 : Math.sin(TAU * f * ts) * Math.exp(-decay * ts));

/**
 * The mockups' seeded generator (mulberry32).
 * @param {number} seed
 * @returns {() => number} uniform in [0, 1)
 */
export function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ballistic flight with linear drag k (1/s) and gravity g (pt/s²).
 * @param {{x:number,y:number,vx:number,vy:number,k:number,g:number}} p
 * @param {number} age seconds
 * @returns {[number, number]}
 */
export function bal(p, age) {
  if (p.k < 1e-4) return [p.x + p.vx * age, p.y + p.vy * age + 0.5 * p.g * age * age];
  const e = 1 - Math.exp(-p.k * age), vt = p.g / p.k;
  return [p.x + (p.vx / p.k) * e, p.y + ((p.vy - vt) / p.k) * e + vt * age];
}
