// Today's bullet: one small target, one bullet, all the time in the world. Everything about a day follows from its date, so it is the same for everybody. No three.js here:
// dev/canyon-sniper/daily.mjs reads this file too and proves for 1,100 days that the target can be seen and hit. daily-spots.js holds the places where something can stand, hang or fly (made by the same script).
// A place joins in with an entry in daily-spots.js and, if it wants targets of its own, with kinds in KINDS and their looks in mission-daily.js.
import { SPOTS } from './daily-spots.js';

export const EYE = [0, 452.382, 0];
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** seeded numbers, 0..1 */
export const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** the number of a day; any other text gets a number too */
export const dayNumber = (text) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text); return m ? Math.round(Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5) : hash(String(text)) % 1e6; };

/**
 * What a target is and how it moves. on: which list of spots. r: radius in metres that counts. make(r(), spot): the numbers of this day.
 * at(p, t, out): where the middle of the target is at t seconds of the world. p: the plan of the day, p.x, p.y, p.z its foot; p.k: how much bigger it is built (far targets are)
 */
export const KINDS = {
  // a weather vane: a sun of copper at the end of a long arrow, turning slowly
  vane: { on: 'land', r: 0.85, make: (r) => ({ turn: (r() < 0.5 ? -1 : 1) * TAU / (9 + r() * 8), arm: 2.7, high: 8.6, from: r() * TAU }), at: (p, t, out) => { const a = p.from + p.turn * t, R = p.arm * p.k; out[0] = p.x + Math.cos(a) * R; out[1] = p.y + p.high * p.k; out[2] = p.z + Math.sin(a) * R; } },
  // a wind pump: the wheel runs, and on its tail a small sun swings with the wind
  pump: { on: 'land', r: 0.85, make: (r) => ({ swing: 0.35 + r() * 0.5, pace: TAU / (7 + r() * 6), arm: 3.9, high: 10.4, from: r() * TAU }), at: (p, t, out) => { const a = p.way + Math.sin(p.from + p.pace * t) * p.swing, R = p.arm * p.k; out[0] = p.x + Math.cos(a) * R; out[1] = p.y + p.high * p.k; out[2] = p.z + Math.sin(a) * R; } },
  // a golden bell that travels on a wire between two masts, and swings
  bell: { on: 'wire', r: 1.0, make: (r) => ({ reach: 5 + r() * 4, pace: TAU / (13 + r() * 9), from: r() * TAU, rock: 0.16 + r() * 0.2, beat: TAU / (2.6 + r()) }), at: (p, t, out) => { const s = Math.sin(p.from + p.pace * t) * p.reach, w = Math.sin(p.beat * t) * p.rock, sag = 0.7 * (1 - (s / 14) ** 2); out[0] = p.x + p.rx * (s + Math.sin(w) * 1.15 * p.k); out[1] = p.y - sag - Math.cos(w) * 1.15 * p.k; out[2] = p.z + p.rz * (s + Math.sin(w) * 1.15 * p.k); } },
  // a lamp on a buoy in the river: it rises and falls and leans
  buoy: { on: 'river', r: 0.95, make: (r) => ({ rise: 0.7 + r() * 0.6, pace: TAU / (4.2 + r() * 2.4), lean: 0.12 + r() * 0.12, roll: TAU / (5.5 + r() * 3), high: 4.3 }), at: (p, t, out) => { const a = Math.sin(p.roll * t) * p.lean; out[0] = p.x + Math.sin(a) * p.high * p.k; out[1] = p.y + Math.sin(p.pace * t) * p.rise + Math.cos(a) * p.high * p.k; out[2] = p.z + Math.cos(p.roll * 0.7 * t) * p.lean * 1.6; } },
  // a trolley that rolls to and fro on the railway with a round sign
  cart: { on: 'track', r: 1.05, make: (r) => ({ reach: 14 + r() * 16, pace: TAU / (22 + r() * 16), from: r() * TAU, high: 4.6 }), at: (p, t, out) => { const s = Math.sin(p.from + p.pace * t) * p.reach, L = p.line, q = clamp((s - L[0][0]) / (L.at(-1)[0] - L[0][0]) * (L.length - 1), 0, L.length - 1.001), i = q | 0, f = q - i; out[0] = L[i][1] + (L[i + 1][1] - L[i][1]) * f; out[1] = p.y + p.high * p.k; out[2] = L[i][2] + (L[i + 1][2] - L[i][2]) * f; } },
  // a small balloon with a lantern under it
  balloon: { on: 'air', r: 0.9, make: (r) => ({ wide: 5 + r() * 7, tall: 2 + r() * 3, pace: TAU / (17 + r() * 12), from: r() * TAU }), at: (p, t, out) => { const s = Math.sin(p.from + p.pace * t) * p.wide; out[0] = p.x + p.rx * s; out[1] = p.y + Math.sin(p.pace * 1.7 * t) * p.tall; out[2] = p.z + p.rz * s; } },
  // one of the flying sentries, lost in thought: it draws an eight in the air
  drone: { on: 'air', r: 1.7, make: (r) => ({ wide: 7 + r() * 8, tall: 3 + r() * 3, pace: TAU / (13 + r() * 8), from: r() * TAU }), at: (p, t, out) => { const a = p.from + p.pace * t, s = Math.sin(a) * p.wide; out[0] = p.x + p.rx * s; out[1] = p.y + Math.sin(a * 2) * p.tall; out[2] = p.z + p.rz * s + Math.cos(a) * 3; } },
};

const memory = {};
/** which spot a day gets: every one comes round once before any of them comes again */
function turnOf(place, n) {
  const list = SPOTS[place].spots, L = list.length, round = Math.floor(n / L), key = place + round;
  if (!memory[key]) { const r = dice(round * 7919 + L), a = [...list.keys()]; for (let i = L - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } memory[key] = a; }
  return list[memory[key][((n % L) + L) % L]];
}

/** the plan of a day: { place, light, kind, x, y, z, k, r, dist, view, wind: { base, gust, pace }, ... } */
export function planOf(text) {
  const n = dayNumber(text), r = dice(n * 2654435 + 17), names = Object.keys(SPOTS), place = names[((n % names.length) + names.length) % names.length], P = SPOTS[place], spot = turnOf(place, Math.floor(n / names.length));
  const kinds = P.kinds[spot.on], kind = kinds[Math.floor(r() * kinds.length)], K = KINDS[kind], dx = spot.x - EYE[0], dz = spot.z - EYE[2], flat = Math.hypot(dx, dz), dist = Math.hypot(flat, spot.y - EYE[1]);
  const k = clamp(dist * 0.00098 / K.r, 1, 1.9);                                  // far away it is built bigger: small, but never a needle
  const p = { day: text, n, place, ...spot, light: spot.light[Math.floor(r() * spot.light.length)], kind, k, r: K.r * k, dist, rx: -dz / flat, rz: dx / flat, way: Math.atan2(dz, dx) + (r() < 0.5 ? 1 : -1) * (0.7 + r() * 0.8), ...K.make(r, spot) };
  // the wind may push the bullet far, but the mark for it always stays well inside the glass
  const push = (dist / 880) ** 2, most = Math.min(7, 10 / push), base = most * (0.25 + 0.6 * r());
  p.wind = { base: base * (r() < 0.5 ? -1 : 1), gust: most * 0.13 * (0.5 + r()), pace: TAU / (11 + r() * 8) };
  p.view = Math.max(10 * k, push * (base + p.wind.gust * 1.2) * 1.45, 4.9 * push * 1.5);
  return p;
}
export const windOf = (p, t) => p.wind.base + Math.sin(p.wind.pace * t) * p.wind.gust;
export const targetAt = (p, t, out = [0, 0, 0]) => { KINDS[p.kind].at(p, t, out); return out; };

/** 0..1000. off: metres from the middle. A hit is worth 500, up to 300 for the middle, up to 200 for the distance; a miss up to 300 for coming close */
export function scoreOf(p, off, hit) {
  if (!hit) return Math.round(300 * Math.exp(-Math.max(0, off - p.r) / 5));
  return Math.round(500 + 300 * clamp(1 - off / (p.r * 1.25), 0, 1) + 200 * clamp((p.dist - 300) / 1050, 0, 1));
}
/** the rings: only how close to the middle, so that every day can bring three. off as in scoreOf */
export const starsOf = (p, off, hit) => { const u = off / (p.r * 1.25); return !hit ? 0 : u <= 0.30 ? 3 : u <= 0.62 ? 2 : 1; };
