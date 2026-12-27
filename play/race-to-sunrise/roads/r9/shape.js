// The shape of r9, Launch site, as plain numbers: where it bends, climbs, narrows and flies, and where the great things stand. The land is made from the same numbers when the road loads (land.js).
import { keyed, sstep } from '../../util.js';

// the places of the course, in metres
export const AT = {
  town: 470,                                                      // the last house of the sleeping town
  salt: 560, saltEnd: 1750,                                       // salt flats under a film of water, with the great dishes
  hall: 1880, hallEnd: 2100,                                      // the assembly hall: in through one door, out through the other
  lip: 2220, land: 2376, touch: 2422, basin: 2298,                // over the basin with the landing ship
  way: 2480, stage: 2640, stageEnd: 2780, crawler: 2990, wayEnd: 3180,   // the way of the crawler: beside it an old stage lies on its cradle, then one drives under the crawler itself
  trench: 3400, trenchEnd: 3610,                                  // through the hill of the old pad
  dunes: 3660, camp: 3960, campEnd: 4620,                         // dunes, and everybody who came to watch
  fire: 4815, pad: 5080, finish: 5710,                            // here the engines start; the pad; the line
  steam: 5058, steamEnd: 5180, rise: 6110,                        // the wall of steam one drives through; beside this place the rocket climbs when one comes out of it
  loop: 7060, end: 8210,
};
/** The way through the empty stage that lies on its cradle: round, narrow, clean through it fills most of the nitro. */
export const CUT = { from: AT.stage, to: AT.stageEnd, side: -1, gap: 1.8, width: 6.0, open: 125, bonus: 0.75 };
/** The great dishes: metre, metres to the right, radius of the dish. The first two are the ones the road goes round. */
export const DISHES = [[700, -92, 34], [985, 74, 38], [1245, -78, 38], [1470, 96, 34], [1665, -92, 36]];
/** The pad of the rocket: metre and metres to the right of the road. */
export const PAD = { s: AT.pad, lat: 48 };

/** Where the camera looks up at the rocket: metres the aim rises, metres it goes to the right, degrees the lens opens (road.look in camera.js). */
const look = (s) => { if (s < AT.fire - 10 || s > AT.finish) return null; const up = sstep(AT.fire + 20, AT.fire + 130, s) * (1 - sstep(AT.steam - 10, AT.steam + 50, s)), far = 0.45 * sstep(AT.steamEnd, AT.steamEnd + 120, s) * (1 - sstep(AT.finish - 60, AT.finish, s)); return [2.0 * up + far, 1.5 * up, 9 * up]; };

export const SHAPE = {
  id: 'r9', look, from: -360, to: AT.end, start: 40, finish: AT.finish, loop: { at: AT.loop, length: 168 }, y0: 1.6,
  // bends: from, to, 1 / radius (right is +)
  bends: [[-330, -110, 1 / 420], [140, 290, 1 / 165], [350, 500, -1 / 155], [610, 790, 1 / 270], [880, 1060, -1 / 165], [1140, 1320, 1 / 160], [1390, 1530, -1 / 230], [2460, 2604, 1 / 235], [3190, 3350, -1 / 165],
    [3660, 3850, 1 / 150], [3930, 4130, -1 / 142], [4200, 4360, 1 / 185], [4830, 4975, -1 / 460]],
  grades: [[-400, 0], [2140, 0], [2180, 0.09], [2208, 0.15], [2224, 0.15], [2232, 0], [2370, 0], [2388, -0.030], [2490, -0.024], [2560, 0], [3350, 0], [3382, -0.012], [3580, -0.012], [3630, 0.030], [3720, 0.030], [3800, -0.022], [3920, 0.020], [4020, 0.018], [4150, -0.028], [4280, -0.020], [4430, 0], [8360, 0]],
  widths: [[-400, 9.4], [520, 9.4], [620, 9.0], [1720, 9.0], [1850, 9.8], [2120, 9.8], [2220, 8.4], [2376, 10.2], [2500, 9.6], [2540, 8.8], [2600, 7.2], [2780, 7.2], [2850, 8.6], [2900, 8.8], [3080, 8.8], [3200, 9.6], [3380, 8.6], [3610, 8.6], [3720, 9.4], [4600, 9.4], [4780, 9.8], [5320, 9.4], [8360, 9.4]],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.15, look: 0.8, sharp: [2145, 2382], sea: [AT.lip + 6, AT.land - 8] },
  cuts: [CUT],
};

// how quick the rivals are against the pace, and how slippery it is: a film of water lies on the salt here and there (0 asphalt, 1 standing water)
const LOOSE = [[860, 0], [900, 0.10], [1330, 0.10], [1380, 0]], FIELD = [[0, 1.01], [1000, 1.015], [3160, 1.015], [4760, 1.01], [8360, 1.01]];
/** Runs in every step of race.js before the cars move. */
function live(race, h) {
  const S = race.me, loose = S.air ? 0 : keyed(LOOSE, S.s) * (1 - (race.car.drive.loose || 0)); if (loose > S.aqua) S.aqua = loose;
  if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;                                           // whoever hits the rim of the stage slides off it, he does not stick
  for (const r of race.rivals) if (r.err < 0.5) r.err = keyed(RULES.pace, r.s) * (1 - keyed(FIELD, r.s) * (r.i < 2 ? 0.98 : 1));
}
/** How it drives. pace: what a middling car holds, m/s. */
export const RULES = {
  pace: [[0, 61], [130, 61], [300, 56], [500, 55], [620, 65], [800, 66], [900, 57], [1320, 56], [1420, 62], [1720, 68], [1880, 74], [2140, 76], [2220, 78], [2390, 78], [2460, 70], [2540, 60], [2650, 60], [2800, 70], [2840, 72], [3120, 71], [3220, 57], [3360, 58], [3420, 68], [3600, 68], [3690, 55], [3860, 53], [4120, 52], [4220, 57], [4380, 62], [4740, 73], [5060, 78], [5710, 80], [8360, 77]],
  sectors: [AT.hall, AT.trench], live,
  pools: [[668, -3.6, 26, 6], [1096, 3.8, 24, 6], [1352, -3.8, 26, 6], [3490, 3.4, 26, 6], [3890, 3.6, 24, 6]],
};
