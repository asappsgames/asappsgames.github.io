// What stands where along Launch site. Kinds are the bodies of models.py; those with *_far have a simple body for the distance.
import { V3, lin, lerp, clamp } from '../../util.js';
import { AT, CUT, PAD } from './shape.js';
import { POSTS } from './look.js';
import { floorAt, MOUND, WALL } from './land.js';
import { SCALE } from './launch.js';

export const WARM = lin('#ffb066'), WHITE = lin('#dfeaff'), CYAN = lin('#3ad6ff'), ROSE = lin('#ff4f7a'), MINT = lin('#4dffc0'), AMBER = lin('#ff8a2a'), ORANGE = lin('#ff6420');
/** Lamps round the pad: metres along the road, metres to the right, which way they look. */
/** The diner under the saucer: where it stands, how much larger than its model. */
export const SAUCER = { s: 232, lat: -40, k: 1.65 };
/** Lamps in the hands of those who watch: [x, y, z, number], filled by fill(), drawn by life.js. */
export const lamps = [];
export const FLOODS = [[-52, PAD.lat - 18, 2.6], [-46, PAD.lat + 30, 0.6], [46, PAD.lat - 18, 3.8], [42, PAD.lat + 40, 5.6]];
const FLOOD = new V3(0.95, 0.98, 1.05), HALLLIT = new V3(0.42, 0.46, 0.52);
/** metres at which the kinds are still drawn (times the stretch of the quality step). */
export const RANGES = { hall: 5200, tower: 9000, mast: 9000, ball: 2600, rocket: 3000, crawler: 2400, tank: 1800, motel: 900, diner: 1000, house: 700, station: 700, booster: 1200, ship: 1200, lamp: 620, palm: 620, flood: 1600, clock: 500, table: 9000, portal: 700, portal2: 700, quay: 700, pylon: 900, camper: 420, tent: 260, saucer: 900, oldcar: 260, boat: 520, sitter: 230, waver: 230, looker: 230, rover: 260, crab: 40, cat: 60, fence: 200, oats: 90, pool: 260, box: 160, sprinkler: 300, startgate: 900, finish: 1600, post: 260, stage: 700, arm: 1500 };

export function fill(P) {
  lamps.length = 0; const hand = (o, h = 1.55) => { lamps.push(o.x, o.y + h, o.z, P.r()); return o; };
  const { course } = P, r = P.r, hw = (s) => course.hw(s), edge = (s, sd) => course.edge(s, sd), yaw = (sd) => (sd > 0 ? 0 : Math.PI), on = (k, s, lat, h, o = {}) => P.on(k, s, lat, h, { col: WARM, ...o }), G = (s, lat) => floorAt(course, s, Math.sign(lat) || 1, Math.max(0, Math.abs(lat) - edge(s, Math.sign(lat) || 1))) - course.y(s);
  /** On the ground, d metres out from the edge of the road. */
  const stand = (k, s, sd, d, o = {}) => { const lat = sd * (edge(s, sd) + d); return on(k, s, lat, G(s, lat) + (o.up || 0), { dir: sd, street: Math.max(0, 1 - Math.max(0, d - 6) / 22), ...o, yaw: yaw(sd) + (o.yaw || 0), base: Math.abs(G(s, lat)) > 1 ? course.y(s) + G(s, lat) : undefined }); };
  const lamp = (s, sd, k = 1, col = WARM) => { const lat = sd * (hw(s) + 1.05); on('lamp', s, lat, -0.1, { yaw: yaw(sd), dir: sd, col }); P.light(s, lat - sd * 2.35, 7, col, 5.6 * k, 1.5, 0.6); P.halo(s, lat - sd * 2.35, 6.85, col, 2.6, 0.32 * k); };

  // --- the town: low, coloured, asleep; only its signs are awake
  for (let s = -320, i = 0; s < AT.town + 50; s += 33, i++) lamp(s, i % 2 ? 1 : -1, 1);
  const neon = [ROSE, CYAN, MINT, AMBER], lot = (k, s, sd, d, len, o = {}) => stand(k, s, sd, d + (k === 'house' ? 5 : 6), { seed: r(), ...o });
  for (const [k, s, sd, d] of [['motel', -250, 1, 6], ['house', -262, -1, 4], ['house', -236, -1, 5], ['house', -210, -1, 4], ['station', -168, 1, 8], ['house', -176, -1, 5], ['house', -150, -1, 4], ['house', -112, 1, 5], ['house', -86, 1, 4], ['motel', -40, 1, 7], ['house', -58, -1, 5], ['house', -32, -1, 4], ['house', -4, -1, 5], ['house', 22, 1, 5], ['house', 48, 1, 4], ['station', 66, -1, 9], ['motel', 118, -1, 8], ['house', 116, 1, 5], ['house', 158, 1, 4], ['house', 184, 1, 5], ['house', 212, 1, 4], ['house', 246, 1, 5], ['motel', 296, 1, 8], ['house', 296, -1, 4], ['house', 352, 1, 5], ['house', 326, -1, 5], ['house', 356, -1, 5], ['station', 392, -1, 9], ['house', 396, 1, 4], ['house', 424, 1, 5], ['motel', 452, 1, 6], ['house', 430, -1, 4], ['house', 458, -1, 5], ['house', 486, -1, 5]]) {
    const o = lot(k, s, sd, d, 0, { col: P.pick(neon), yaw: (r() - 0.5) * 0.12 }), lat = o.lat; P.light(s, lat - sd * 6, 2.4, k === 'house' ? WARM : o.col, k === 'house' ? 1.6 : 3.6, k === 'house' ? 5 : 11, 1.4); if (k === 'motel') { stand('pool', s + 25, sd, d + 4, { col: CYAN }); P.light(s + 25, sd * (edge(s, sd) + d + 4), 0.4, CYAN, 2.2, 4, 0.5); }
    if (k !== 'house') { const p = stand('pylon', s - 20, sd, 2.6, { col: o.col, seed: r(), yaw: Math.PI / 2 * sd }); P.light(s - 20, p.lat, 9, o.col, 6, 1.6, 3.5); P.halo(s - 20, p.lat, 13.6, o.col, 5.5, 0.22); }
  }
  // the one everybody remembers: a diner under a flying saucer, outside the first bend. When we come it wakes, lifts off and looks after us (r9.js)
  { const { s, lat, k } = SAUCER, o = { sx: k, sy: k, sz: k, col: CYAN, r: 24 }; on('diner', s, lat, 0, o); on('saucer', s, lat, 3.55 * k, { ...o, tag: 2 }); P.light(s, lat + 12, 2, WARM, 7, 16, 2.4); P.light(s, lat + 14, 7, CYAN, 5, 13, 2); P.halo(s, lat, 9, CYAN, 30, 0.07); for (const a of [-26, 27]) stand('pylon', s + a, -1, 3, { col: a < 0 ? CYAN : ROSE, seed: r(), yaw: -Math.PI / 2 }); }
  for (let s = -300; s < AT.town + 20; s += 19 + r() * 22) { const sd = r() < 0.5 ? -1 : 1; if (sd < 0 && Math.abs(s - SAUCER.s) < 32) continue; stand('oldcar', s, sd, 1.9, { yaw: (r() < 0.8 ? 0 : Math.PI) + (sd > 0 ? 0 : Math.PI), col: P.pick([ROSE, CYAN, MINT, AMBER, WHITE]).clone().multiplyScalar(0.8), seed: r(), up: 0.32 }); }
  for (let s = -330; s < AT.town + 90; s += 11 + r() * 13) { const sd = r() < 0.5 ? -1 : 1, b = 0.8 + r() * 0.5; stand('palm', s, sd, 2.4 + r() * 3 + (r() < 0.3 ? 12 : 0), { yaw: r() * 6.3, sx: b, sy: b, sz: b, seed: r() }); }
  stand('tank', 508, -1, 30, { col: ROSE, seed: 0.3 }); P.light(508, -40, 26, ROSE, 3, 3, 3); on('startgate', AT.gate ?? 92, 0, 0, { col: AMBER, sx: 1 }); for (const x of [-2.25, -0.75, 0.75, 2.25]) P.light(92, x, 7.8, AMBER, 1.4, 0.6, 0.6, 2); P.light(92, -10.4, 4.9, AMBER, 3, 0.5, 4); P.light(92, 10.4, 4.9, AMBER, 3, 0.5, 4);
  // strings of little lamps over the road
  for (const s of [-60, 200, 236, 410]) { P.wire([s, -hw(s) - 1, 7.6], [s + 3, hw(s) + 1, 7.6], 1.1, 0.02, WARM, 8); for (let i = 1; i < 10; i++) { const x = lerp(-hw(s) - 1, hw(s) + 1, i / 10), y = 7.6 - 1.1 * 4 * (i / 10) * (1 - i / 10); P.halo(s + 3 * i / 10, x, y - 0.12, i % 3 ? WARM : P.pick(neon), 0.62, 0.9); } P.light(s + 1.5, 0, 6.5, WARM, 3.2, 1, 0.6, 2); }

  // --- the salt: lamps far apart, clocks, a cat that sleeps on a warm box
  for (let s = AT.salt + 60, i = 0; s < AT.hall - 60; s += 56, i++) { const k = course.kap(s + 8), sd = Math.abs(k) > 0.0015 ? -Math.sign(k) : i % 2 ? 1 : -1; lamp(s, sd, 0.85, i % 3 === 1 ? CYAN : WARM); }
  const clock = (s, sd) => { const lat = sd * (edge(s, sd) + 5.4); on('clock', s, lat, 0, { yaw: Math.PI / 2, dir: sd }); P.light(s - 2, lat, 4.2, AMBER, 4.5, 1, 1.6); P.halo(s - 0.4, lat, 4.2, AMBER, 5.5, 0.12); }; for (const [s, sd] of [[560, 1], [1098, -1], [1820, 1], [2450, -1], [3200, -1], [3638, 1], [4170, -1], [4690, -1]]) clock(s, sd);
  { const s = 1190, lat = -(hw(s) + 2.0); on('box', s, lat, -0.1, { yaw: Math.PI }); on('cat', s, lat, 0.92, { col: lin('#c8692a'), yaw: 0.6 }); on('box', 804, hw(804) + 2, -0.1, {}); }

  // --- the assembly hall
  on('hall', (AT.hall + AT.hallEnd) / 2, 0, -0.06, { col: AMBER, r: 170 }); for (const [s, sd] of [[1942, -1], [1942, 1], [2038, 1]]) on('rocket', s, sd * 36, 6, { col: HALLLIT, seed: r(), r: 60 }), on('table', s, sd * 36, 6, { col: AMBER, r: 20 }); for (let s = AT.hall + 22; s < AT.hallEnd; s += 22) for (const sd of [-1, 1]) { P.light(s, sd * 11, 9, WHITE, 6.4, 5, 3); P.light(s + 11, sd * 4, 14, WHITE, 4.6, 5, 1, 2); }
  for (const s of [AT.hall - 6, AT.hallEnd + 6]) for (const sd of [-1, 1]) { P.light(s, sd * 13, 8, AMBER, 5, 1, 6); P.halo(s, sd * 14.4, 8, AMBER, 7, 0.10); } for (const sd of [-1, 1]) stand('flood', 2130, sd, 24, { yaw: Math.PI / 2 * -sd });
  for (let s = AT.saltEnd + 60, i = 0; s < AT.hall - 20; s += 30, i++) lamp(s, i % 2 ? 1 : -1, 0.8, WHITE);

  on('quay', AT.land + 4.4, 0, -0.35, { col: AMBER, r: 22, base: 0 }); on('quay', AT.lip - 4.4, 0, -0.35, { col: AMBER, r: 22, base: 0, yaw: Math.PI });
  for (let i = 0; i < 12; i++) { const s = AT.hall + 14 + i * 17, sd = i % 2 ? 1 : -1; on(i % 3 ? 'waver' : 'looker', s, sd * (hw(s) + 2 + r() * 3), 0, { yaw: yaw(sd) + (r() - 0.5), seed: r(), col: ORANGE }); }
  // --- the ship that brings them home, under the leap
  for (const [ds, lat, yaw_] of [[22, -30, 0.06], [40, 47, -0.2]]) { const s = AT.basin + ds, q = on('ship', s, lat, 0, { col: AMBER, yaw: yaw_, r: 56, street: 0 }); q.y = 2.6; q.base = 0; const b = on('booster', s, lat, 0, { col: new V3(4.6, 4.2, 3.7), r: 34, street: 0, yaw: 0.3 }); b.y = 2.7; b.base = 0; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, ss = s + Math.sin(a) * 19; P.halo(ss, lat + Math.cos(a) * 14, 3.6 - course.y(ss), i % 2 ? WHITE : AMBER, 9, 0.34); } }
  for (let s = AT.hallEnd + 24, i = 0; s < AT.lip - 4; s += 20, i++) lamp(s, i % 2 ? 1 : -1, 0.8, WHITE); for (const sd of [-1, 1]) { P.light(AT.lip - 6, sd * 8, 0.6, ROSE, 4, 0.6, 0.6); P.halo(AT.lip - 4, sd * (hw(AT.lip) + 0.4), 0.7, ROSE, 1.6, 0.5); }

  // --- the way of the crawler: it creeps along with a rocket on its back; before it an empty stage on its cradle
  for (let s = AT.land + 40, i = 0; s < AT.wayEnd + 160; s += 42, i++) { if (s > CUT.from - 30 && s < CUT.to + 40) { lamp(s, -CUT.side, 0.8, WHITE); continue; } if (s > 2860 && s < 3140) continue; const k = course.kap(s + 8); lamp(s, Math.abs(k) > 0.0015 ? -Math.sign(k) : i % 2 ? 1 : -1, 0.8, WHITE); }
  { const s = (CUT.from + CUT.to) / 2, mid = CUT.side * (hw(s) + CUT.gap + CUT.width / 2), nose = CUT.side * (hw(CUT.from) + CUT.gap / 2); on('stage', s, mid, 1.62, { col: ORANGE, r: 74, street: 0.7 }); for (let q = CUT.from + 10; q < CUT.to; q += 20) { P.light(q, mid - CUT.side * 3.2, 2, CYAN, 3.4, 1.2, 1.6); P.light(q, mid, 4.8, ORANGE, 2.6, 0.8, 0.6, 2); } on('cushion', CUT.from - 0.7, nose, 0, { col: AMBER }); P.light(CUT.from - 1, nose, 0.8, AMBER, 3, 1, 1); for (const d of [14, 28, 42]) { const q = CUT.from - d, l = CUT.side * (edge(q, CUT.side) + 0.5); P.light(q, l, 1, ORANGE, 2.8, 1, 1); P.halo(q, l, 0.5, ORANGE, 1.4, 0.5); } }
  on('crawler', AT.crawler, 0, 0, { col: AMBER, r: 46, street: 0.5 }); on('rocket', AT.crawler, -7, 19.4, { col: new V3(0.75, 0.70, 0.62), r: 62, tag: 1 }); on('tower', AT.crawler, 9, 19.4, { col: WHITE, r: 66, tag: 1 }); on('table', AT.crawler, -7, 19.4, { col: AMBER, r: 20, tag: 1 });

  // --- the trench under the old pad: one drives below the engines of a rocket
  for (const [s, back] of [[AT.trench - 1.5, 0], [AT.trenchEnd + 1.5, 1]]) for (const sd of [-1, 1]) { on(sd * (back ? -1 : 1) > 0 ? 'portal' : 'portal2', s, sd * (hw(s) + 1.9), -0.2, { col: AMBER, yaw: back ? Math.PI : 0, dir: sd, seed: r() }); P.light(s - (back ? -6 : 6), sd * 10, 7, AMBER, 6, 2, 5); P.halo(s + (back ? 3 : -3), sd * (hw(s) + 5), 11.4, AMBER, 7, 0.26); }
  { const s = (AT.trench + AT.trenchEnd) / 2; on('table', s, 0, WALL + 4.0, { col: AMBER, r: 22, sx: 1.05, sz: 1.05 }); on('rocket', s, 0, WALL + 5.4, { col: new V3(0.80, 0.76, 0.70), r: 62, street: 0.4 }); on('tower', s, 21, WALL, { col: WHITE, r: 66 }); for (const [a, l] of [[-34, -30], [34, -30], [-30, 34]]) on('flood', s + a, l, WALL, { yaw: l < 0 ? Math.PI : 0 }); for (let q = AT.trench + 10; q < AT.trenchEnd; q += 21) for (const sd of [-1, 1]) P.light(q, sd * 9, 6, lin('#ff3a18'), 3.0, 2, 2); for (const x of [-5, 5]) for (const d of [-9, 9]) P.light(s + d, x, 12, WHITE, 5.4, 3, 1, 2); for (const sd of [-1, 1]) for (const d of [-17, 17]) on('sprinkler', s + d, sd * (hw(s) + 3), WALL, {}); }

  // --- the dunes, and everybody who came to watch: chairs, tents, silver caravans, telescopes. All look at the rocket
  const pad = course.place(PAD.s, PAD.lat, 0, new V3()), look = (o) => { o.yaw = Math.atan2(pad.x - o.x, -(pad.z - o.z)) + Math.PI / 2; return o; };
  for (let s = AT.trenchEnd + 30, i = 0; s < AT.campEnd - 20; s += 48, i++) { const k = course.kap(s + 8); lamp(s, Math.abs(k) > 0.0015 ? -Math.sign(k) : i % 2 ? 1 : -1, 0.7); }
  for (let i = 0; i < 34; i++) { const s = AT.camp + 10 + (AT.campEnd - AT.camp - 20) * (i + r() * 0.8) / 34, d = 11 + 26 * r() ** 1.4; const q = stand(i % 3 ? 'camper' : 'tent', s, 1, d, { col: P.pick(neon), seed: r(), yaw: (r() - 0.5) * 1.4 }); if (i % 3) { P.halo(s, q.lat - 2, G(s, q.lat) + 2, WARM, 4, 0.12); P.light(s, q.lat - 4, 1.6, WARM, 3.2, 3, 1); } else P.light(s, q.lat - 2, 0.6, q.col, 2.6, 2.4, 0.6); }
  for (let i = 0; i < 7; i++) { const s = AT.camp + 45 + i * 92, d = 5 + r() * 5, lat = edge(s, 1) + d; P.light(s, lat - 1, 0.4, AMBER, 7, 2.2, 1); P.halo(s, lat, G(s, lat) + 0.7, AMBER, 5, 0.42); P.halo(s, lat, G(s, lat) + 0.45, lin('#ffd090'), 1.2, 1.6); }
  for (let i = 0; i < 130; i++) { const s = AT.camp - 30 + (AT.campEnd - AT.camp + 90) * (i + r()) / 130, k = r(); hand(look(stand(k < 0.62 ? 'sitter' : k < 0.86 ? 'waver' : 'looker', s, i % 4 ? 1 : -1, 2.2 + 8 * r() ** 1.5, { seed: r(), col: P.pick(neon) })), k < 0.62 ? 1.5 : 1.95); }
  for (let i = 0; i < 90; i++) { const s = AT.campEnd + 30 + 420 * (i + r()) / 90, sd = i % 5 < 3 ? -1 : 1, d = 2.6 + 9 * r() ** 1.4; if (sd > 0 && s > AT.fire + 130) continue; hand(look(stand(r() < 0.5 ? 'sitter' : 'waver', s, sd, d, { seed: r(), col: P.pick(neon) })), 1.7); }
  // little boats beside the last stretch, each with a lamp on its mast
  for (let i = 0; i < 54; i++) { const s = AT.steamEnd + 60 + (AT.finish + 330 - AT.steamEnd) * (i + r()) / 54, sd = i % 2 ? 1 : -1, d = 16 + 60 * r() ** 1.5; if (sd > 0 && s > AT.rise - 40) continue; const o = on('boat', s, sd * (hw(s) + d), 0, { col: P.pick([ROSE, CYAN, WHITE, ORANGE]).clone().multiplyScalar(0.7), seed: r(), yaw: r() * 6.3, base: 0, street: 0, sx: 1.25, sy: 1.25, sz: 1.25 }); o.y = 0.05; if (i % 2) lamps.push(o.x, 3.1, o.z, r()); }
  for (let i = 0; i < 9; i++) { const s = AT.camp + 20 + i * 48; P.wire([s, hw(s) + 3, 3.4 + G(s, hw(s) + 3)], [s + 30, hw(s) + 15, 3.6 + G(s + 30, hw(s) + 15)], 0.8, 0.015, WARM, 5); for (let j = 1; j < 9; j++) P.halo(s + 30 * j / 9, hw(s) + 3 + 12 * j / 9, 3.4 - 0.8 * 4 * (j / 9) * (1 - j / 9) + G(s + 30 * j / 9, hw(s) + 3 + 12 * j / 9), j % 2 ? WARM : P.pick(neon), 0.5, 0.8); }
  for (let i = 0; i < 260; i++) { const s = AT.trenchEnd + 60 + r() * (AT.campEnd - AT.trenchEnd - 40), sd = r() < 0.6 ? -1 : 1, d = 1.2 + 26 * r() ** 1.6, b = 0.8 + r() * 0.9; if (sd > 0 && s > AT.camp - 30 && d > 3) continue; stand('oats', s, sd, d, { yaw: r() * 6.3, sx: b, sy: b, sz: b, seed: r() }); }
  for (let s = AT.dunes + 40; s < AT.camp - 40; s += 14.2) stand('fence', s, -1, 5 + 2 * Math.sin(s / 40), { street: 0.6, yaw: Math.PI }); for (const s of [3780, 4065, 4310]) stand('crab', s, -1, 1.6, { yaw: r() * 6, seed: r() });

  // --- the pad: table, tower with its arms, three masts, balls full of cold, lamps all round
  { const s = PAD.s, up = MOUND.top - course.y(s); const z = { sx: SCALE, sy: SCALE, sz: SCALE }; on('table', s, PAD.lat, up - 0.4, { col: AMBER, r: 30, ...z }); on('tower', s, PAD.lat + 17 * SCALE, up - 0.4, { col: WHITE, r: 90, street: 0, ...z }); for (const y of [30, 48, 66, 80]) on('arm', s, PAD.lat + (17 - 5) * SCALE, up + y * SCALE, { col: AMBER, r: 16, street: 0, ...z }); for (const [a, l] of [[-50, PAD.lat + 34], [50, PAD.lat + 44], [-6, PAD.lat + 76]]) on('mast', s + a, l, G(s + a, l) - 0.4, { col: new V3(0.8, 0.78, 0.74), r: 90, street: 0, ...z });
    for (const [a, l] of [[-96, 92], [-132, 66]]) on('ball', s + a, l, G(s + a, l) - 0.3, { col: FLOOD, r: 14, street: 0, seed: r() }); for (const [a, l, y] of FLOODS) { on('flood', s + a, l, G(s + a, l), { yaw: y, street: 0 }); P.halo(s + a, l, G(s + a, l) + 18.6, WHITE, 16, 0.34); } }
  // the last stretch: posts of a railing and masts with lamps; what throws the running shadows (POSTS in look.js)
  for (let s = Math.ceil((AT.campEnd + 30) / POSTS.masts) * POSTS.masts; s < AT.end; s += POSTS.masts) for (const sd of [-1, 1]) { const lat = sd * (hw(s) + POSTS.mastOut); on('lamp', s, lat, 0, { yaw: yaw(sd), dir: sd, col: WARM, sy: POSTS.mastTall / 7.4 }); P.light(s, lat - sd * 2.35, 9, WARM, 3.6, 1.6, 0.6); P.halo(s, lat - sd * 2.35, 8.95, WARM, 2.2, 0.25); }
  for (let s = Math.ceil((AT.campEnd + 30) / POSTS.step) * POSTS.step; s < AT.end; s += POSTS.step) for (const sd of [-1, 1]) on('post', s, sd * (hw(s) + POSTS.out), 0, {});
  on('rover', 2700, 0, -9, { col: ORANGE, seed: 0.11, tag: 3 }); for (const [a, l] of [[-9, PAD.lat - 9], [7, PAD.lat - 11], [2, PAD.lat + 14]]) P.steam.push([PAD.s + a, l, 13]); for (let q = AT.trench + 18; q < AT.trenchEnd; q += 34) for (const sd of [-1, 1]) P.steam.push([q, sd * 7.6, 0.4]);
  on('finish', AT.finish + 2.7, 0, 0, { col: ORANGE, r: 24 }); for (const sd of [-1, 1]) P.light(AT.finish, sd * 11, 5, ORANGE, 5, 2, 5);
}
