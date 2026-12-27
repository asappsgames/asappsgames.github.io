// What the desert does to the race: dust devils that wander over the last straight. Runs in the fixed steps of race.js (road.live) and only looks at the clock of the race, so every run meets the same ones at any frame rate.
// The drifts of sand on the road are "pools" (see r2.js): race.js itself takes the grip away there.
import { clamp } from '../../util.js';

/** s: metre, wide: how far it wanders to both sides, pace and phase of its walk, spin: which way it throws a car. */
export const DEVILS = [{ s: 4720, wide: 5.6, pace: 0.62, phase: 0.4, spin: 1 }, { s: 5010, wide: 6.2, pace: 0.50, phase: 2.9, spin: -1 }, { s: 5330, wide: 6.4, pace: 0.66, phase: 4.6, spin: 1 }, { s: 5640, wide: 6.0, pace: 0.54, phase: 1.6, spin: -1 }];
export const REACH = 2.5;
export const devilLat = (d, t) => d.wide * Math.sin(t * d.pace + d.phase);
/** The push after a clean short cut: seconds, metres a second. */
export const GUST = [2.6, 11];
/** The clock the pictures follow, the race itself, and how deep the player's car is inside a whirl (0..1). */
export const NOW = { t: 0, race: null, whirl: 0 };

/** The rules for a road with these devils (r2b has its own). cut: metre where the prize of the short cut waits, or null. */
export const desert = (DEVILS) => function live(race, h) {
  const S = race.me, t = race.phase === 'grid' ? -race.wait : race.time + (race.after || 0); if (race.phase === 'grid') race.wasIn = race.gust = 0; NOW.t = t; NOW.race = race; NOW.whirl = Math.max(0, NOW.whirl - h * 2.5); if (race.phase !== 'race') return;
  // Clean through the gallery: the tank is nearly always full there, so the prize is speed. The wind that is pressed through the slit pushes the car on for a moment
  if (race.wasIn && !S.cut && S.s > race.road.cuts[0].to - 1 && !S.cutHit) { race.gust = GUST[0]; race.on('kick', 0.35, 0); } race.wasIn = S.cut; if (race.gust > 0) { race.gust -= h; S.boost = Math.max(S.boost, GUST[1]); }
  for (const d of DEVILS) {
    if (S.s > d.s - 14 && S.s < d.s + 14) { const k = clamp(1.25 - Math.hypot((S.s - d.s) * 0.45, S.lat - devilLat(d, t)) / REACH, 0, 1); if (k > 0) { S.latV += d.spin * 34 * k * h; S.aqua = Math.max(S.aqua, 0.8 * k); S.v -= S.v * 0.30 * k * h; NOW.whirl = Math.max(NOW.whirl, k); } }
    for (const r of race.rivals) { const far = d.s - r.s; if (far > -6 && far < 90) { const at = devilLat(d, t + far / Math.max(r.v, 30)); if (Math.abs(r.want - at) < REACH + 1.3) { r.want = at + (at > 0 ? -1 : 1) * (REACH + 1.7); r.think = Math.max(r.think, 0.25); } } }
  }
};
export const live = desert(DEVILS);
