// What the storm does to the race: waves that break over the road, gusts on the hanging bridge, time that stretches inside the great wave.
// Runs in the fixed steps of race.js (road.live, road.slow) and only looks at the clock of the race, so every run meets the same storm at any frame rate.
import { clamp, lerp, sstep } from '../../util.js';
import { AT, CUT } from './shape.js';

/** Seconds between two waves at the same place. A wave falls on the road from FALL[0] to FALL[1] seconds after it has hit the wall. */
export const PERIOD = 6.4, FALL = [0.12, 1.30], RISE = 2.4;
/** s: metre, half: half its length along the road, lat and wide: the strip of road it covers (the right hand side stays free), at: the second of its first strike: a good player sees it fall from 80 to 150 m away. */
export const BREAKERS = [
  { s: 452, half: 17, lat: -5.2, wide: 9.6, at: 5.9 }, { s: 632, half: 18, lat: -4.6, wide: 10.4, at: 9.1 }, { s: 806, half: 18, lat: -4.6, wide: 10.4, at: 11.5 },
  { s: 1206, half: 17, lat: -10.5, wide: 10.5, at: 15.9, mole: true }, { s: 1572, half: 16, lat: -4.4, wide: 8.4, at: 24.1 }, { s: 2522, half: 19, lat: -4.8, wide: 10.2, at: 37.0 },
];
const modulo = (a, n) => a - n * Math.floor(a / n);
/** Seconds since wave i hit the wall, from -RISE (it is coming) to PERIOD - RISE. */
export const since = (i, t, list = BREAKERS) => { const d = modulo(t - list[i].at + RISE, PERIOD) - RISE; return d; };
const falls = (i, t) => { const d = since(i, t); return d > FALL[0] && d < FALL[1]; };

/** Wind on the hanging bridge, in m/s2 to the left: slow gusts, felt only between the first and the last tower. */
export const gust = (t, s) => { const on = sstep(AT.bridge + 30, AT.bridge + 90, s) * (1 - sstep(AT.bridgeEnd - 170, AT.bridgeEnd - 40, s)); if (!on) return 0; const w = Math.max(0, Math.sin(t * 1.15 + 0.6)) ** 2 * (0.75 + 0.25 * Math.sin(t * 0.43)); return on * w; };

/** The clock the pictures follow. n counts the steps, so the pictures know whether a race is running at all. */
export const NOW = { t: -3, n: 0, race: null };

export function live(race, h) {
  const S = race.me, { rivals, road } = race, t = race.phase === 'grid' ? -race.wait : race.phase === 'after' ? race.time + race.after : race.time; NOW.t = t; NOW.n++; NOW.race = race; if (race.phase === 'grid') { road.pools.forEach((p) => { p[0] = 1e9; }); return; }
  for (let i = 0; i < BREAKERS.length; i++) { // to the cars a falling wave is standing water that is only there while it falls: whoever gets there in time sees it as free road
    const b = BREAKERS[i], eta = Math.max(0, b.s - b.half - S.s) / Math.max(S.v, 30), now = S.s > b.s - b.half - 90 && S.s < b.s + b.half && falls(i, t + eta), p = road.pools[i]; p[0] = now ? b.s : 1e9;
    for (const r of rivals) { const d = b.s - r.s; if (d < -b.half || d > 95) continue; if (falls(i, t + Math.max(0, d - b.half) / Math.max(r.v, 30))) { const keep = b.lat + b.wide / 2 + 2.0; if (!b.mole && r.want < keep) { r.want = keep; r.think = Math.max(r.think, 0.25); } } if (Math.abs(d) < b.half && falls(i, t) && r.lat < b.lat + b.wide / 2) r.err = Math.max(r.err, 2.5); }
    if (now && Math.abs(S.s - b.s) < b.half && S.lat < b.lat + b.wide / 2 + 0.7 && race.phase === 'race') { S.v -= S.v * 0.30 * h; if (S.lat > -race.course.hw(S.s)) S.latV += 9 * h; }                  // the weight of the water
  }
  const g = gust(t, S.s); if (g > 0 && race.phase === 'race') { S.latV -= g * 11 * h; for (const r of rivals) r.latV -= g * 2 * h; }
}
/** Time goes slower while the car is deep inside the great wave. */
export const slow = (race) => { const s = race.me.s; return s > AT.wave && s < AT.waveEnd && race.me.v > 40 ? lerp(1, 0.46, sstep(AT.wave + 72, AT.wave + 104, s) * (1 - sstep(AT.waveEnd - 92, AT.waveEnd - 52, s))) : 1; };
/** The places of the pools that race.js reads: moved here by live(). */
export const pools = BREAKERS.map((b) => [1e9, b.lat, b.half * 2, b.wide]);
export const inCut = (s, more = 0) => s > CUT.from - CUT.open - more && s < CUT.to + CUT.open + more;
export { clamp };
