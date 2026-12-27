// The shape of r11, Tiny garden, as plain numbers: where it bends, climbs, narrows and flies, and where the great things stand. One metre here is one centimetre of the garden.
import { keyed, sstep, clamp, lerp } from '../../util.js';

// the places of the course, in metres
export const AT = {
  terrace: 430, lawn: 550,                                        // the edge of the terrace; here the plank reaches the lawn
  grass: 560, clock: 800, snail: 1236, grassEnd: 1480,            // blades like towers, a dandelion clock outside the second bend, the snail
  ring: 1500, ringEnd: 2160,                                      // the fairy ring: under the caps of the mushrooms
  tools: 2180, pots: 2296, potsEnd: 2420, hose: 2490, hoseEnd: 2620, toolsEnd: 2660,   // three flower pots in a row, the hose beside the road
  ruler: 2700, lip: 2790, basin: 2868, land: 2946, touch: 2992,   // off the ruler, over the pond
  blocks: 2946, train: 3060, trainEnd: 3240, toysEnd: 3350,       // building blocks, the roofs of the toy train, down over a picture book
  quilt: 3390, tail: 3464, flank: 3500, ears: 3666, turn: 3795, turnEnd: 4034, face: 4142, paws: 4250, quiltEnd: 4440,   // the blanket of the cat: under her tail, along her back, round, towards her face and under her chin, past her paws
  beds: 4480, cloth: 4800, finish: 5540,                          // tulips; the table cloth; the line
  loop: 6890, end: 8040,
};
/** The way through the garden hose: round, narrow, clean through it fills most of the nitro. */
export const CUT = { from: AT.hose, to: AT.hoseEnd, side: -1, gap: 1.8, width: 6.0, open: 120, bonus: 0.75 };
/** The three flower pots one drives through: metre of the rim, length, radius at the rim and at the broken end. */
export const POTS = [[AT.pots, 36, 14.2, 11.6], [AT.pots + 43, 36, 14.6, 11.8], [AT.pots + 86, 38, 14.2, 11.6]];

/** Where the camera looks: at the cat (road.look in camera.js: metres the aim rises, metres to the right, degrees the lens opens). From the roofs of the train to the right, where she lies far away in the moonlight; along her back a little up; round the bend towards her face, until she is over us. */
const look = (s) => { if (s < AT.train - 60 || s > AT.face + 40) return null; if (s < AT.tail - 60) { const far = sstep(AT.train - 60, AT.train + 30, s) * (1 - sstep(AT.toysEnd - 60, AT.tail - 60, s)); return [0.5 * far, 2.1 * far, -2 * far]; } const back = sstep(AT.tail - 60, AT.flank, s) * (1 - sstep(AT.ears - 40, AT.ears + 60, s)), face = sstep(AT.turnEnd - 90, AT.turnEnd - 40, s) * (1 - sstep(AT.face - 36, AT.face + 16, s)), near = sstep(AT.turnEnd, AT.face - 30, s); return [1.6 * back + (1.2 + 1.5 * near) * face, 2.7 * back + (2.5 - 0.5 * near) * face, 4 * back + 5 * face]; };

export const SHAPE = {
  id: 'r11', look, from: -360, to: AT.end, start: 40, finish: AT.finish, loop: { at: AT.loop, length: 168 }, y0: 12,
  // bends: from, to, 1 / radius (right is +)
  bends: [[-330, -110, 1 / 420], [150, 290, 1 / 170], [600, 750, -1 / 165], [830, 1000, 1 / 155], [1050, 1130, -1 / 300], [1330, 1470, 1 / 175], [1530, 1780, -1 / 190], [1850, 2100, 1 / 180], [2170, 2262, -1 / 210],
    [3070, 3230, 1 / 620], [AT.turn, AT.turnEnd, 1 / 70], [AT.face - 10, AT.face + 60, -1 / 300], [4240, 4420, -1 / 130], [4510, 4660, 1 / 190], [4720, 4850, -1 / 240], [4920, 5010, 1 / 420]],
  grades: [[-400, 0], [430, 0], [452, -0.10], [520, -0.10], [560, 0], [640, 0.02], [760, 0.02], [820, -0.022], [940, -0.022], [1000, 0], [1500, 0], [1580, 0.018], [1720, 0.018], [1800, -0.018], [1940, -0.018], [2020, 0], [2700, 0], [2736, 0.09], [2776, 0.15], [2794, 0.15], [2802, 0], [2940, 0], [2962, -0.02], [3000, -0.004], [3050, 0], [3246, 0], [3262, -0.085], [3338, -0.085], [3356, 0], [8300, 0]],
  widths: [[-400, 9.4], [440, 9.4], [540, 8.8], [1080, 8.8], [1180, 12.6], [1290, 12.6], [1380, 9.0], [2100, 9.2], [2270, 8.4], [2430, 8.2], [2470, 7.2], [2630, 7.2], [2700, 8.4], [2800, 8.4], [2946, 10.2], [3040, 9.0], [3250, 9.0], [3340, 9.4], [8300, 9.4]],
  jump: { lip: AT.lip, land: AT.land, touch: AT.touch, rise: 0.15, look: 0.9, sharp: [2698, 2952], sea: [AT.lip + 6, AT.land - 8] },
  cuts: [CUT],
};

/* ------------------------------------------------------------------ the snail */
/** Where the snail is and how it lies: it crosses from right to left, slowly, and is at the same place whenever the player comes: a little right of the middle, so there is a wide way past its nose and a narrow one behind it. s: metre of the player. */
export const SNAIL = { s: AT.snail, long: 4.9, wide: 2.3 };
export const snailLat = (s) => 7.4 - 4.0 * clamp((s - 640) / (AT.snail - 640), 0, 1.3);

/* ------------------------------------------------------------------ dew on the road */
/** Drops that lie on the road: [metre, metres to the right, radius]. They stand in short rows on the line a good driver takes, so a row is a small present for a clean bend. */
/** The shining track the snail has left: it came along the road, so one sees it long before the snail. Metres to the right of its middle at metre s; end: where the snail is now. (look.js draws the same line) */
export const SLIME = { from: AT.snail - 150, wide: 2.0 };
export const slimeLat = (s, end) => { const t = clamp((s - SLIME.from) / (AT.snail - SLIME.from), 0, 1), k = t * t * (3 - 2 * t); return lerp(11.4, end + 4.6, k) + 2.2 * Math.sin(t * 9.4) * (1 - k * 0.6); };

export const DEW = (() => { const L = [], row = (a, n, step, f, r = 1.0) => { for (let i = 0; i < n; i++) L.push([a + i * step, f(i / Math.max(1, n - 1)), r * (0.85 + 0.3 * ((i * 7 + a) % 5) / 4)]); };
  row(585, 4, 15, (t) => -2 + 1.0 * t); row(676, 4, 14, (t) => -4.6 - 1.0 * Math.sin(t * 3.14)); row(866, 5, 14, (t) => 4.4 + 1.2 * Math.sin(t * 3.14)); row(1024, 4, 15, (t) => -1 - 3 * t); row(1128, 4, 13, (t) => -3.6 - 3.0 * t, 1.1); row(1290, 4, 14, (t) => -6.0 + 5.0 * t); row(1376, 5, 14, (t) => 4.2 + 1.0 * Math.sin(t * 3.14));
  row(1590, 5, 15, (t) => -4.4 - 1.0 * Math.sin(t * 3.14)); row(1806, 3, 14, (t) => -1 + 3 * t); row(1916, 5, 15, (t) => 4.4 + 1.2 * Math.sin(t * 3.14));
  row(4560, 4, 15, (t) => 4.0 + 0.8 * Math.sin(t * 3.14)); row(4760, 4, 15, (t) => -3.6 - Math.sin(t * 3.14)); return L; })();
/** What the race tells the pictures: which drops have burst (metre of the car that did it), when the snail was touched. */
export const NOW = { n: 0, race: null, gone: new Uint8Array(DEW.length), burst: [], bump: 0, bumpSide: 0 };

// how quick the rivals are against the pace; how much nitro a drop of dew gives
const FIELD = [[0, 1.018], [1000, 1.022], [3500, 1.026], [4600, 1.024], [8300, 1.01]], TANK = 0.022;
/** Runs in every step of race.js before the cars move. */
function live(race, h) {
  const S = race.me; NOW.n++; NOW.race = race; if (race.phase === 'grid') { RULES.pools[0][1] = snailLat(0); NOW.gone.fill(0); NOW.burst.length = 0; NOW.bump = 0; return; } NOW.bump = Math.max(0, NOW.bump - h * 1.2);
  if (S.noseT > 0 && S.noseHit && S.latV) S.lat += Math.sign(S.latV) * 10 * h;                                           // whoever hits the end of the hose slides off it, he does not stick
  for (const r of race.rivals) if (r.err < 0.5) r.err = keyed(RULES.pace, r.s) * (1 - keyed(FIELD, r.s) * (r.i < 2 ? 0.98 : 1));
  if (race.phase !== 'race') return;
  // dew: whoever drives through a drop bursts it; the player gets a sip of nitro for it
  for (let i = 0; i < DEW.length; i++) if (!NOW.gone[i]) { const d = DEW[i]; if (Math.abs(S.s - d[0]) < 2.4 && Math.abs(S.lat - d[1]) < d[2] + 0.95) { NOW.gone[i] = 1; NOW.burst.push(i); S.nitro = Math.min(1, S.nitro + TANK); continue; } for (const r of race.rivals) if (Math.abs(r.s - d[0]) < 2.4 && Math.abs(r.lat - d[1]) < d[2] + 0.95) { NOW.gone[i] = 2; NOW.burst.push(i); break; } }
  // (the first pool is the snail itself, for the drivers of the game: they steer round standing water, too. Nobody can reach it)
  RULES.pools[0][1] = snailLat(S.s);
  // its track is as smooth as ice
  if (S.s > SLIME.from && S.s < AT.snail + 3 && !S.air && Math.abs(S.lat - slimeLat(S.s, snailLat(S.s))) < SLIME.wide + 0.5) { const k = 0.7 * (1 - 0.6 * (race.car.drive.loose || 0)); if (S.aqua < k) S.aqua = k; }
  // the snail: an ellipse nobody gets through. Whoever touches it slides off round its foot and loses some speed; the snail does not even notice
  const lat = snailLat(S.s), a = (S.s - SNAIL.s) / (SNAIL.wide + 2.2), b = (S.lat - lat) / (SNAIL.long + 0.95), q = a * a + b * b;
  if (q < 1) { const sd = S.lat >= lat ? 1 : -1, edge = lat + sd * (SNAIL.long + 0.95) * Math.sqrt(1 - a * a); if (!NOW.bump) { S.v *= race.rookie ? 0.88 : 0.80; S.drift = 0; race.hits++; race.on('wall', -sd, 7); } NOW.bump = 1; NOW.bumpSide = sd; S.lat += clamp(edge - S.lat, -26 * h, 26 * h); S.latV = sd * Math.max(5, S.latV * sd); }
  // like the walls of the road it pushes softly before one touches it: whoever would run into it is drawn a little to the side where he is, and can still steer against it
  else if (S.s > SNAIL.s - 105 && S.s < SNAIL.s) { const then = S.lat + S.latV * 0.45, out = SNAIL.long + 2.0 - Math.abs(then - lat); if (out > 0) S.latV += (then > lat + 2.4 ? 1 : -1) * Math.min(36, 10 + out * 9) * h; }
  for (const r of race.rivals) { const far = SNAIL.s - r.s; if (far > -6 && far < 150) { const at = snailLat(Math.max(S.s, r.s)), room = SNAIL.long + 2.1; if (Math.abs(r.want - at) < room) { const sd = r.lat > at + 2.5 && at + room < race.course.hw(SNAIL.s) - 1.4 ? 1 : -1; r.want = at + sd * (room + (sd < 0 && r.i % 2 ? 3.2 : 0)); r.think = Math.max(r.think, 0.3); } } }
}
/** Time runs a little slower while the eye opens and looks after us (race.js; not with fewer movements). */
const slow = (race) => { const s = race.me.s; return race.phase !== 'race' || race.me.v < 34 ? 1 : 1 - 0.45 * sstep(AT.turnEnd - 24, AT.turnEnd + 8, s) * (1 - sstep(AT.face - 34, AT.face, s)); };
/** How it drives. pace: what a middling car holds, m/s. */
export const RULES = {
  pace: [[0, 61], [130, 61], [300, 57], [440, 64], [560, 66], [620, 58], [760, 56], [1000, 56], [1080, 63], [1200, 66], [1300, 64], [1350, 58], [1480, 58], [1530, 59], [1780, 59], [1880, 58], [2100, 58], [2200, 60], [2280, 64], [2440, 64], [2500, 60], [2620, 61], [2720, 73], [2800, 78], [2960, 78], [3040, 72], [3240, 72], [3350, 74], [3690, 73], [3780, 58], [3820, 46], [4020, 46], [4060, 53], [4130, 60], [4230, 60], [4290, 55], [4420, 56], [4520, 63], [4640, 62], [4720, 66], [4850, 70], [5050, 78], [5540, 82], [8300, 78]],
  sectors: [AT.ringEnd, AT.quilt], live, slow,
  pools: [[AT.snail, 3.4, 5, 10.6], [352, 3.4, 24, 6], [1748, 3.4, 22, 6], [2222, 3.2, 20, 5]],
};
