// What the mountain does to the race: glowing bombs that fall on the road, lava that drips through the roof of the short cut, time that stretches under the arches of fire.
// Runs in the fixed steps of race.js (road.live, road.slow) and only looks at the clock of the race, so every run meets the same mountain at any frame rate.
import { lerp, sstep } from '../../util.js';
import { AT } from './shape.js';

/** DRAUGHT: metres a second that the short cut adds for a clean driver. Seconds between two bombs at the same place, seconds one is in the air, seconds its fire keeps the road closed. */
export const DRAUGHT = 10, PERIOD = 7.6, FLY = 2.7, BURN = 3.3;
/** s, lat: where it hits, half: half the length of the fire, wide: its width, at: the second of the first hit. A good player sees each one come down 90 to 150 m ahead. drip: lava from the roof of the short cut. */
export const BOMBS = [
  { s: 1052, half: 6.0, lat: 4.6, wide: 5.2, at: 14.2 }, { s: 1176, half: 6.0, lat: -4.4, wide: 5.2, at: 15.8 }, { s: 1296, half: 6.5, lat: 1.2, wide: 5.6, at: 17.4 }, { s: 1412, half: 6.0, lat: -5.0, wide: 5.2, at: 18.9 }, { s: 1536, half: 6.0, lat: 4.8, wide: 5.2, at: 20.5 },
  { s: 1986, half: 5.0, lat: -12.4, wide: 4.4, at: 25.5, drip: true },
];
const modulo = (a, n) => a - n * Math.floor(a / n);

/** The clock the pictures follow. n counts the steps, so the pictures know whether a race is running at all. */
export const NOW = { t: -3, n: 0, race: null };

/** The rules of a road: bombs, and how much its short cut carries a clean driver. bombs with drip: true belong to the short cut only, rivals never go there. */
export function rules({ bombs: BOMBS, draught }) {
  /** Seconds since bomb i hit the road, from -FLY (it is in the air) to PERIOD - FLY. */
  const since = (i, t) => modulo(t - BOMBS[i].at + FLY, PERIOD) - FLY, burns = (i, t) => { const d = since(i, t); return d > -0.12 && d < (BOMBS[i].drip ? 2.4 : BURN); };
  const live = (race, h) => {
    const S = race.me, { rivals, road } = race, t = race.phase === 'grid' ? -race.wait : race.phase === 'after' ? race.time + race.after : race.time; NOW.t = t; NOW.n++; NOW.race = race; if (race.phase === 'grid') { road.pools.forEach((p) => { p[0] = 1e9; }); return; }
    if (S.cut && !S.cutHit && race.phase === 'race') S.boost = Math.max(S.boost, draught);                                                            // hot air blows through the short cut and carries a car that touches nothing
    for (let i = 0; i < BOMBS.length; i++) { // to the cars a fire is a pool that is only there while it burns: whoever gets there in time finds a free road
      const b = BOMBS[i], eta = Math.max(0, b.s - b.half - S.s) / Math.max(S.v, 30), now = S.s > b.s - 150 && S.s < b.s + b.half + 2 && burns(i, t + eta), p = road.pools[i]; p[0] = now ? b.s : 1e9;
      for (const r of rivals) { // rivals see it, too, and pass on the wider side
        const d = b.s - r.s; if (b.drip || d < -b.half || d > 90 || !burns(i, t + Math.max(0, d - b.half) / Math.max(r.v, 30))) continue; const half = b.wide / 2 + 1.7, sd = r.lat > b.lat + (b.lat > 0 ? 1.2 : -1.2) ? 1 : -1, hw = race.course.hw(r.s) - 1.4, a = b.lat + sd * half, keep = Math.abs(a) > hw ? b.lat - sd * half : a; if (Math.abs(r.want - b.lat) < half) { r.want = keep; r.think = Math.max(r.think, 0.3); }
        if (Math.abs(d) < b.half && Math.abs(r.lat - b.lat) < b.wide / 2 - 0.4 && burns(i, t)) r.err = Math.max(r.err, 3);
      }
    }
  };
  /** The places of the pools that race.js reads: moved here by live(). */
  return { since, live, pools: BOMBS.map((b) => [1e9, b.lat, b.half * 2, b.wide]) };
}
export const { since, live, pools } = rules({ bombs: BOMBS, draught: DRAUGHT });
/** Time goes slower in the middle of the bridge, where the arches of fire stand over the road. */
export const slow = (race) => { const s = race.me.s; return s > AT.bridge && s < AT.bridgeEnd && race.me.v > 40 ? lerp(1, 0.52, sstep(AT.bridge + 96, AT.bridge + 132, s) * (1 - sstep(AT.bridge + 240, AT.bridge + 290, s))) : 1; };
