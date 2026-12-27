// What the storm does to the race on the way back: waves that come over the wall on the right, the pull of the waterspout, gusts on the torn bridge.
// Like ../r4/live.js it runs in the fixed steps of race.js and only looks at the clock and at the metre of the car, so every run meets the same storm. Lists count in old metres, race.js in new ones.
import { lerp, sstep } from '../../util.js';
import { NOW, FALL, since, gust } from '../r4/live.js';
import { AT, m } from './shape.js';

/** As in r4: metre, half its length, strip of road (lat and wide, old side), second of the first strike. In the order the car meets them; the shaders know six. */
export const BREAKERS = [
  { s: 2530, half: 19, lat: -4.8, wide: 10.2, at: 1.9 }, { s: 1572, half: 16, lat: -4.4, wide: 8.4, at: 2.1 }, { s: 1206, half: 17, lat: -10.5, wide: 10.5, at: 1.5, mole: true },
  { s: 806, half: 18, lat: -4.6, wide: 10.4, at: 1.6 }, { s: 632, half: 18, lat: -4.6, wide: 10.4, at: 3.8 }, { s: 452, half: 17, lat: -5.2, wide: 9.6, at: 5.9 },
];
export const pools = BREAKERS.map((b) => [1e9, -b.lat, b.half * 2, b.wide]);
const falls = (i, t) => { const d = since(i, t, BREAKERS); return d > FALL[0] && d < FALL[1]; };

/** Where the waterspout stands beside the road when the car is at old metre s: metres to the right of the car's way (it comes in from the bay, crosses the causeway just as you get there, and walks on). */
export const spoutLat = (s) => { const d = s - AT.spout; return d > 0 ? 330 * (1 - Math.exp(-d / 760)) : d * 0.42; };
/** Its pull, in m/s2 to the right: first towards it, then after it. */
const pull = (s) => { const u = (s - AT.spout) / 62; return Math.abs(u) > 3 ? 0 : 27 * u * Math.exp(-u * u * 1.5); };

export function live(race, h) {
  const S = race.me, { rivals, road } = race, t = race.phase === 'grid' ? -race.wait : race.phase === 'after' ? race.time + race.after : race.time, s = m(S.s); NOW.t = t; NOW.n++; NOW.race = race; if (race.phase === 'grid') { road.pools.forEach((p) => { p[0] = 1e9; }); return; }
  for (let i = 0; i < BREAKERS.length; i++) {
    const b = BREAKERS[i], eta = Math.max(0, s - b.s - b.half) / Math.max(S.v, 30), now = s < b.s + b.half + 90 && s > b.s - b.half && falls(i, t + eta), p = road.pools[i], edge = -b.lat - b.wide / 2; p[0] = now ? m(b.s) : 1e9;                         // edge: where its strip begins, seen from the left
    for (const r of rivals) { const d = m(r.s) - b.s; if (d < -b.half || d > 95) continue; if (falls(i, t + Math.max(0, d - b.half) / Math.max(r.v, 30))) { const keep = edge - 2.0; if (!b.mole && r.want > keep) { r.want = keep; r.think = Math.max(r.think, 0.25); } } if (Math.abs(d) < b.half && falls(i, t) && r.lat > edge) r.err = Math.max(r.err, 2.5); }
    if (now && Math.abs(s - b.s) < b.half && S.lat > edge - 0.7 && race.phase === 'race') { S.v -= S.v * 0.30 * h; if (S.lat < race.course.hw(S.s)) S.latV -= 9 * h; }
  }
  if (race.phase !== 'race') return; const w = pull(s), g = S.air ? 0 : gust(t, s); if (w) { S.latV += w * h; if (Math.abs(s - AT.spout) < 26) S.v -= S.v * 0.16 * h; } if (g) S.latV += g * 9 * h; if (S.air && Math.abs(S.lat) > 4.8) S.latV -= Math.sign(S.lat) * (Math.abs(S.lat) - 4.8) * 14 * h;                   // over the gap everybody is led towards the gate, which is narrow
  for (const r of rivals) { const q = pull(m(r.s)); if (q) r.latV += q * 0.35 * h; }
}
/** Time stretches in the eye of the spout. (Over the gap of the bridge race.js does it.) */
export const slow = (race) => { const d = m(race.me.s) - AT.spout; return race.me.v > 40 ? lerp(1, 0.42, sstep(58, 30, d) * sstep(-46, -20, d)) : 1; };
