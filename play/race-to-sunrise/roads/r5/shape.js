// The shape of Northern lake: from a fishing village down onto the ice, round the tower of a drowned village, along the front of a glacier and through it,
// over the great ice that breaks behind you, up a slab that lifts itself, through the northern lights, and into a cold blue morning.
import { clamp, sstep } from '../../util.js';

/** The places of the course, in metres. The lake lies at height 0. */
export const AT = { shore: 210, tower: 1236, front: 1540, cave: 2200, out: 2850, crack: 2868, slab: 3540, lip: 3598, land: 3872, touch: 3922, isles: 4230, finish: 5960, loop: 7940, end: 8760 };
export const CUT = { from: 1602, to: 1772, side: -1, gap: 1.7, width: 5.7, open: 76, bonus: 0.60 };
/** Where the bell tower stands: beside metre TOWER.s, TOWER.lat to the left, in the arms of a bend. */
export const TOWER = { s: 1236, lat: -34 };

export const SHAPE = {
  from: -380, to: AT.end, start: 38, finish: AT.finish, y0: 2.05, loop: { at: AT.loop, length: 168 },
  bends: [[300, 540, 1 / 540], [610, 880, -1 / 430], [985, 1100, 1 / 165], [1150, 1338, -1 / 138], [1392, 1510, 1 / 172], [1590, 1762, -1 / 142], [1816, 1938, 1 / 146], [1985, 2100, -1 / 150], [2260, 2470, 1 / 540], [2560, 2770, -1 / 500], [3000, 3180, -1 / 1000], [3230, 3420, 1 / 900],
    [4260, 4430, 1 / 180], [4486, 4650, -1 / 168], [4700, 4850, 1 / 190], [4930, 5210, -1 / 330]],
  grades: [[-400, 0], [110, 0], [135, -0.021], [205, -0.021], [235, 0], [3536, 0], [3548, 0.05], [3570, 0.135], [3600, 0.155], [3606, -0.0267], [3866, -0.0267], [3870, 0], [AT.end, 0]],
  widths: [[-400, 9.6], [180, 9.6], [320, 10.2], [900, 10.2], [1000, 8.6], [1520, 8.6], [1600, 8.2], [2180, 8.0], [2860, 8.2], [3000, 9.8], [3500, 9.8], [3570, 8.8], [3600, 8.8], [3872, 11.2], [4220, 9.6], [4900, 9.2], [5300, 9.8], [AT.end, 9.8]],
  banking: [[0, 0], [1, 0]],                                       // the lake is flat, and so is the road on it
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.155, sharp: [3528, 3876], sea: [AT.lip - 3, AT.land - 60] },
  cuts: [CUT],
};

/* ---- the crack. It starts behind you and runs faster than you do. */
/** Where the great crack lies across the road at metre s. The same line is drawn in glsl.js (crackAt). */
export const crackLat = (s) => 4.6 * Math.sin((s - 2960) * 0.0118 + 0.5) + 1.9 * Math.sin((s - 2960) * 0.0305 + 1.1);
/** Places where it gapes: [metre, length, width of the open water]. One reads them early: steam stands over them and the ice around them glows. */
export const GAPES = [[3108, 34, 5.0], [3226, 38, 5.4], [3338, 36, 5.4], [3446, 40, 5.6]];

/** What takes the grip on this road: bare black ice under flags, then open water in the crack. [metre, lat, length, width] */
const FLAGGED = [[470, 5.0, 40, 7], [742, -4.8, 44, 7.5], [1452, 3.2, 26, 5.6], [2140, -3.0, 26, 5.4], [4078, -4.8, 46, 8], [4560, 3.8, 28, 6.4], [4790, -3.6, 28, 6.4], [5420, 4.8, 50, 8]];
export const POOLS = [...FLAGGED, ...GAPES.map(([s, len, w]) => [s, crackLat(s), len, w])], ICE = FLAGGED.length;

export const RULES = {
  pools: POOLS,
  pace: [[0, 65], [250, 67], [900, 66], [990, 55], [1160, 53], [1350, 54.5], [1520, 56], [1600, 52], [1770, 52.5], [1830, 53.5], [2110, 55], [2230, 68], [2840, 73], [2980, 77], [3560, 79], [3922, 78], [4180, 72], [4280, 58.5], [4860, 60], [4950, 66], [5200, 71], [5340, 78], [AT.end, 78]],
  sectors: [AT.cave, AT.touch],
};

/** Where the crack has got to. The pictures read it, the race only its open places. s: metre of its tip, up: 0..1, how far the slab has risen. */
export const NOW = { tip: 0, up: 0, n: 0 };
/** Every step of the race. Ice: the car answers a little later and slides a little longer everywhere, except where snow lies on it. */
export function live(race, h) {
  const S = race.me, first = race.rivals.reduce((m, r) => Math.max(m, r.s), S.s); NOW.n++; if (race.phase === 'grid') { NOW.tip = 0; NOW.up = 0; return; }
  const loose = S.air || S.s < AT.shore ? 0 : S.s > AT.cave && S.s < AT.out ? 0.05 : 0.10; if (S.aqua < loose) S.aqua = loose;
  NOW.tip = S.s < AT.crack + 10 ? 0 : clamp(AT.crack + (S.s - AT.crack - 10) * 2.6, AT.crack, AT.lip + 6);           // it bursts out of the cave beside the car and runs ahead: every open place has torn at least 130 m before the car comes
  if (race.phase === 'race' && !S.air) for (const [s, len, w] of GAPES) if (Math.abs(S.s - s) < len / 2 && Math.abs(S.lat - crackLat(S.s)) < w / 2 + 0.4) S.v -= S.v * 0.26 * h;                                // water holds a car back
  NOW.up = sstep(AT.slab - 330, AT.slab - 190, first);
}
