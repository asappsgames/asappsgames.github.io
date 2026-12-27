// The shape of r12, Harvest road, as plain numbers: wide bends over hills of vines, along a ridge of windmills, through a village at its feast, a flock, a sea of wheat, a barn, over a mill wheel into a ford, and down into the valley of the balloons. The quickest road of all.
import { keyed, sstep } from '../../util.js';

// the places of the course, in metres
export const AT = {
  gate: 92,                                                       // the start: vines on terraces, a gate of wine barrels
  pergola: 330, pergolaEnd: 546,                                  // a roof of vine leaves and glowing grapes over the road
  barrels: 640, barrelsEnd: 780,                                  // the great barrels beside the road (the short cut)
  mills: [1030, 1170, 1310],                                      // three mills on the ridge, their sails sweep over the road
  village: 1660, square: 1960, villageEnd: 2220,                  // the feast
  flock: 2470, flockEnd: 2650,                                    // here the sheep stand on the road
  wheat: 2790, breach: 3190, wheatEnd: 3560,                      // the sea of wheat; at breach a harvester leaps over the road
  barn: 3590, barnEnd: 3730,
  lip: 3950, land: 4070, touch: 4110, wheel: 4013,                // the leap over the mill wheel
  ford: 4116, fordEnd: 4236,
  crest: 4800, valley: 4930,                                      // the last crest: from here one sees the whole valley, and it lights up
  finish: 6060, loop: 7400, end: 8560,
};
/** The great barrels: five of them lie in a row on the outside of the bend, one drives through their bellies. Clean through fills most of the nitro. */
export const CUT = { from: AT.barrels, to: AT.barrelsEnd, side: -1, gap: 2.3, width: 6.0, open: 125, bonus: 0.75 };
/** Sails of a mill: where its hub stands (metres to the right, above the road), length of a sail, turns a second. They sweep over the road from the outside. */
export const MILL = { lat: 15.5, up: 12.5, r: 21, wide: 3.33, speed: 0.085, size: 1.28 };
/** Angle of the sails of mill i at a time of the race, in radians. One turn has four gaps. */
export const sailAt = (i, t) => (t * MILL.speed + i * 0.17) * Math.PI * 2 * (i % 2 ? -1 : 1);
export const millSide = (i) => (i % 2 ? -1 : 1);

/** Where the camera looks up a little: at the mills, at the harvest crown over the square, at the harvester that leaps, at the balloons (road.look in camera.js). */
const bump = (s, a, b, c, d) => sstep(a, b, s) * (1 - sstep(c, d, s));
const look = (s) => { const a = Math.max(bump(s, 900, 960, 1010, 1040), bump(s, 1060, 1100, 1150, 1180), bump(s, 1200, 1240, 1290, 1320)), b = bump(s, 1840, 1900, 1940, 1975), c = bump(s, AT.breach - 100, AT.breach - 50, AT.breach + 4, AT.breach + 40), d = bump(s, AT.valley + 90, AT.valley + 200, 5400, 5700); const e = bump(s, AT.crest - 50, AT.crest + 6, AT.valley + 60, AT.valley + 170), k = a + b + c + d + e; return k > 0.001 ? [2.0 * a + 0.7 * b + 3.2 * c + 1.3 * d + 2.7 * e, 0, 7 * a + 3 * b + 10 * c + 6 * d + 8 * e] : null; };
/** 0..1: the camera rises and looks down where the road falls away: from the ridge to the village, and on the last crest. */
const over = (s) => 0.35 * bump(s, 1420, 1470, 1540, 1620) + 0.5 * bump(s, AT.crest - 60, AT.crest - 4, AT.valley - 30, AT.valley + 90);

export const SHAPE = {
  id: 'r12', look, over, from: -360, to: AT.end, start: 40, finish: AT.finish, loop: { at: AT.loop, length: 168 }, y0: -19.95,                                                    // the river of the ford lies at height 0, everything else above it or out of sight of it
  // bends: from, to, 1 / radius (right is +). All of them wide
  bends: [[-340, -130, 1 / 460], [164, 316, 1 / 198], [380, 560, -1 / 300], [606, 800, 1 / 330], [861, 979, -1 / 198], [1372, 1527, 1 / 198], [1640, 1800, -1 / 380], [1888, 2072, 1 / 198], [2120, 2300, -1 / 360], [2340, 2470, 1 / 420], [2714, 2866, -1 / 198], [2960, 3120, 1 / 420], [3316, 3464, 1 / 198],
    [3750, 3880, -1 / 420], [4285, 4445, -1 / 198], [4537, 4702, 1 / 198], [4990, 5130, -1 / 820], [5190, 5400, 1 / 900]],
  grades: [[-400, 0.02], [80, 0.02], [160, 0.045], [560, 0.055], [760, 0.05], [830, 0.08], [960, 0.08], [1010, 0.01], [1340, 0.0], [1400, -0.03], [1460, -0.105], [1610, -0.105], [1690, -0.03], [1760, 0], [2220, 0], [2300, 0.035], [2420, 0.035], [2480, 0], [2650, 0], [2720, -0.05], [2830, -0.05], [2880, 0.03], [2960, 0.03], [3010, -0.03], [3090, -0.03], [3140, 0.02], [3220, 0.02], [3280, -0.03], [3400, -0.03], [3480, -0.02], [3570, 0],
    [3740, 0], [3790, -0.07], [3856, -0.07], [3886, 0], [3908, 0.10], [3922, 0.135], [3952, 0.135], [3958, -0.05], [4060, -0.05], [4096, -0.025], [4124, 0], [4240, 0], [4300, 0.06], [4460, 0.085], [4560, 0.115], [4740, 0.115], [4800, 0.0], [4860, -0.13], [5000, -0.13], [5110, -0.045], [5190, 0], [8800, 0]],
  widths: [[-400, 8.4], [560, 8.4], [640, 8.8], [840, 9.4], [1000, 9.0], [1400, 9.4], [1620, 8.6], [1700, 8.0], [2200, 8.0], [2320, 9.0], [2700, 9.4], [3000, 9.2], [3540, 8.8], [3590, 8.0], [3735, 8.0], [3800, 8.6], [3950, 8.4], [4066, 11.5], [4240, 11.5], [4300, 9.6], [5000, 9.6], [8800, 9.6]],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.135, look: 0.9, sharp: [3882, 4080], sea: [AT.lip + 6, AT.land - 6] },
  cuts: [CUT],
};

// how slippery it is (0 asphalt, 1 standing water): the shallow river of the ford. And how quick the rivals are against the pace
const LOOSE = [[4100, 0], [4112, 0.30], [4226, 0.30], [4250, 0]], FIELD = [[0, 1.004], [600, 1.003], [8800, 1.003]];
/** What the race tells the picture (r12.js, alive): the clock the sails keep to, that the car has just passed a mill, and how high its roof is (for the sheep that rides along). */
export const told = { time: null, mill: null, roof: 1.12, row: {} };
/** Runs in every step of race.js before the cars move. */
function live(race, h) {
  told.time = race.phase === 'grid' ? -Math.max(0, race.wait) : race.time; const fit = race.car.fit; told.roof = fit?.roof?.[0] ?? Math.max(1.15, (fit?.tip?.[1] ?? 1) + 0.12); const S = race.me, racing = race.phase === 'race', loose = S.air ? 0 : keyed(LOOSE, S.s) * (1 - (race.car.drive.loose || 0)); if (loose > S.aqua) S.aqua = loose;
  if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;                                           // whoever hits the edge of the barrel slides off it, he does not stick
  if (racing && S.s < AT.ford && S.s + S.v * h >= AT.ford && S.v > 24) race.on('splash', 1);
  // the mills: through between two sails, and their wind pushes the car (nitro); brushed by the cloth, it holds the car back a little
  if (racing) for (let i = 0; i < AT.mills.length; i++) { const m = AT.mills[i]; if (S.s < m && S.s + S.v * h >= m) { const gap = sweep(race, i, S.lat); told.mill = { gap, side: millSide(i) }; if (gap <= 0) S.v *= 0.90; else if (gap < 9) S.nitro = Math.min(1, S.nitro + 0.16); } }
  for (const r of race.rivals) if (r.err < 0.5) r.err = keyed(RULES.pace, r.s) * (1 - keyed(FIELD, r.s));
}
/** What the sails do to a car that passes: metres between its roof and the nearest cloth; below 0 it is brushed. */
export function sweep(race, i, lat) {
  const a = sailAt(i, race.time), x = lat - millSide(i) * MILL.lat, y = 0.9 - MILL.up, r = Math.hypot(x, y), b = Math.atan2(y, x); if (r > MILL.r) return 9;
  let d = 9; for (let k = 0; k < 4; k++) { let e = b - a - k * Math.PI / 2; e = Math.atan2(Math.sin(e), Math.cos(e)); d = Math.min(d, Math.abs(e * r - MILL.wide / 2) - MILL.wide / 2 - 0.9); } return d;
}
/** Time runs slower for a moment while the harvester goes over our heads, and on the last crest, while the light runs through the valley (race.js; not with fewer movements). */
const slow = (race) => { const s = race.me.s, m = AT.breach; if (race.phase !== 'race') return 1; if (s > m - 70 && s < m + 26) return 1 - 0.56 * sstep(m - 70, m - 54, s) * (1 - sstep(m + 8, m + 26, s)); if (s > AT.crest - 6 && s < AT.valley + 40) return 1 - 0.38 * sstep(AT.crest - 6, AT.crest + 14, s) * (1 - sstep(AT.valley, AT.valley + 40, s)); return 1; };
/** How it drives. pace: what a middling car holds, m/s. */
export const RULES = {
  pace: [[0, 66], [140, 66], [230, 65], [330, 67], [440, 72], [560, 74], [640, 74], [800, 73], [900, 66], [990, 68], [1080, 77], [1340, 78], [1420, 70], [1540, 68], [1620, 77], [1800, 75], [1900, 65], [2080, 65], [2160, 73], [2320, 76], [2660, 78], [2740, 69], [2880, 69], [2980, 77], [3260, 78], [3340, 69], [3480, 69], [3580, 77], [3760, 79], [3950, 80], [4110, 79], [4240, 74], [4300, 68], [4460, 68], [4540, 69], [4720, 71], [4820, 78], [5000, 81], [5400, 82], [6060, 85], [8800, 82]],
  sectors: [AT.square, AT.barnEnd], live, slow,
  pools: [[-60, -3.4, 22, 6], [590, 3.8, 22, 6], [2560, 0, 1, 0.1], [4800, -3.8, 24, 6]].filter((p) => p[2] > 2),
};
