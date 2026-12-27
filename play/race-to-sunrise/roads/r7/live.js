// What the old town does to the race. Runs in the fixed steps of race.js (road.live) and only looks at the race itself, so every run is the same at any frame rate.
//   Polished stones: twelve corners in a row would fill the tank without end, so a slide pays less here than on asphalt and the tank fills by itself a little faster (keys and touch come out alike), and the five others, who know these streets, take them faster (field: one number for each of them, in the order of garage.js; the last two are slow enough for a beginner).
//   The kerb: the last metre before a wall holds the car back sideways. In streets this narrow every bend would end in a wall otherwise, most of all with keys.
//   Cobbles and stairs shake the car (only what one sees and hears, not where it goes).
import { clamp } from '../../util.js';
import { AT } from './shape.js';

export const RULE = { boost: 4.6, fill: 0.26, feed: 0.022, field: [1.022, 1.018, 1.045, 1.074, 1.088], kerb: 13 };
export const NOW = { race: null, t: 0 }, lane = {};
/** Steps of the great stairway: metres from edge to edge. */
export const STEP = 1.05;

/** The rules of a town of stone. stairs: [from, to]; smooth(s): how rough the ground is; RULE as above. */
export const town = ({ stairs: [a0, b0], rough, RULE }) => function live(race, h) {
  NOW.race = race; NOW.t = race.phase === 'grid' ? -race.wait : race.time + (race.after || 0); const S = race.me; if (race.phase === 'grid') return;
  if (race.phase === 'race') {
    if (S.boost > RULE.boost) S.boost = RULE.boost; if (S.drift) S.nitro = Math.max(0, S.nitro - h * race.car.drive.tank * S.bend * (1 - RULE.fill)); S.nitro = Math.min(1, S.nitro + h * RULE.feed);
    if (!S.air) { const L = race.course.lane(S.s, S.lat, lane), sd = S.latV > 0 ? 1 : -1, room = (sd > 0 ? L.hi - S.lat : S.lat - L.lo) - 1.25; if (room < 1 && Math.abs(S.latV) > 1.2) S.latV *= Math.max(0, 1 - RULE.kerb * (1 - Math.max(room, 0)) * h); }
    if (!race.rookie) for (const r of race.rivals) r.ease = RULE.field[r.i]; else if (race.level === 1) { race.level = 1.05; for (const r of race.rivals) r.who = { ...r.who, pace: r.who.pace * RULE.field[r.i], bends: r.who.bends * RULE.field[r.i] }; }                                // in somebody's first races `ease` belongs to the race itself (EASY in race.js), so the same strength goes into the drivers
  }
  // the body trembles over the stones, and drops from step to step
  if (!S.air) { const v = clamp(S.v / 45, 0, 1.4), stairs = S.s > a0 && S.s < b0 ? 1 : 0, w = stairs ? Math.sin(S.s / STEP * 6.2831853) : Math.sin(S.s * 5.1) * 0.6 + Math.sin(S.s * 8.3 + 1) * 0.4; S.hvV += w * v * (stairs ? 2.6 : rough(S.s)) * h; if (stairs) S.pitchV += Math.sin(S.s * 0.61) * 0.22 * v * h; }
};
export const live = town({ stairs: [AT.touch + 2, AT.foot - 16], rough: (s) => (s > AT.quay + 20 ? 0.35 : 0.8), RULE });
