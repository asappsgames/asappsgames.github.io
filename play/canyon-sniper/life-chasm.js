// What lives around the salt chasm (life.js, critters.js): flamingos that wade in the pool and fly up, meerkats that stand up out of the salt and are gone when it bangs. And what one finds only through the glass:
// the tin traveller at a game of chess with a meerkat (whenever one looks away and back somebody has moved), a crab with crystals on its back, an island on the horizon that is not there. The plain is flat, so no maps are needed.
import { BEASTS } from './beasts.js';
import { SALT } from './chasm-land.js';
import { TAU, damp, sstep } from './core.js';
import { board, chair, crab, crust, king, knight, mirage, pawn, sunshade, traveller } from './finds.js';
import { tin } from './tin.js';

export const SHAPES = { flamingo: BEASTS.flamingo, meerkat: BEASTS.meerkat, tin: traveller((c) => { chair()(c); sunshade()(c); }), board, pawn, king, knight, crab, mirage, crust };

// the game: [kind, black, column, row] and the moves that are made one after the other, for ever: [which piece, column, row]. In the end everything goes back the same way
const PIECES = [['king', 0, 4, 0], ['king', 0, 2, 2], ['knight', 0, 5, 2], ['knight', 0, 2, 3], ['pawn', 0, 0, 1], ['pawn', 0, 3, 3], ['pawn', 0, 5, 1], ['pawn', 0, 6, 1], ['king', 1, 4, 7], ['king', 1, 3, 5], ['knight', 1, 2, 5], ['knight', 1, 6, 5], ['pawn', 1, 0, 6], ['pawn', 1, 4, 4], ['pawn', 1, 6, 6], ['pawn', 1, 7, 6]];
const THERE = [[2, 6, 4], [11, 7, 3], [5, 3, 4], [10, 1, 3], [1, 5, 5], [8, 5, 7], [3, 4, 2], [13, 4, 3], [6, 5, 3], [9, 6, 2]];

export const chasmLife = (lights, wind = {}) => {
  const at = PIECES.map(([, , x, y]) => [x, y]), log = [];
  let ply = 0;
  const move = () => {
    if (ply < THERE.length) { const [i, x, y] = THERE[ply++]; log.push([i, ...at[i]]); at[i] = [x, y]; } else { const [i, x, y] = log.pop(); at[i] = [x, y]; if (!log.length) ply = 0; }
  };
  return {
    shapes: SHAPES, lights, seed: 53, kinds: { flamingo: 17, meerkat: 10, tin: 1, board: 1, pawn: 10, king: 4, knight: 4, crab: 1, mirage: 1, crust: 24 },
    herds: [{ kind: 'meerkat', way: 'meerkat', map: { x: 40, z: -352, y: SALT, flat: 11 }, n: 8, size: 3.4, males: 8, shy: 70 }],
    birds: [{ kind: 'flamingo', n: 15, on: { x: -178, z: -432, y: SALT, flat: 22 }, home: [-178, 262, -432], ring: 95, up: 26, flat: 0.8, pace: 15, beat: 2.2, glide: 0.1, size: 3.3, wade: true, stand: 0, dip: 2.3, dangle: 0.95, reach: 1.15 }],
    finds: [
      { id: 'chasm-traveller', waves: true, kind: 'tin', at: [-103.4, SALT, -343], turn: Math.PI / 2, size: 2.3, r: 2.2, mid: 0.8, spot: [0.7, 0.6], step(o, w, life) {
        const mine = ply % 2 === 0;
        tin(o, w, life, { ll: -1.25, lr: -1.35, lk: 0.55, lq: 0.75, al: -0.5, ae: -0.5, ar: mine ? -1.0 : -0.5, ax: mine ? -2.0 : -0.6 });      // his turn: chin in hand
        if (!o.greets) o.a[o.n.head] = damp(o.a[o.n.head], 0.32, 3, w);
      } },
      { id: 'chasm-chess', kind: 'board', at: [-98, SALT, -343], turn: 0, size: 2.1, r: 1.8, mid: 0.2, step(o, w) { if (o.unseen > 2 && o.looks > (o.done || 0)) { o.done = o.looks; move(); } o.nodding = damp(o.nodding || 0, ply % 2 ? 1 : 0, 3, w); }, more(o, cr, life) {
        const s = o.size, zero = [];
        at.forEach(([x, y], i) => { const [k, black] = PIECES[i]; cr.add(k, o.p.x + (y - 3.5) * 0.3 * s, o.p.y + 0.07 * s, o.p.z + (x - 3.5) * 0.3 * s, s * 0.92, black ? -Math.PI / 2 : Math.PI / 2, 0, 0, black ? -20 : 0.2, zero); });
        const n = cr.kinds.meerkat.names, a = o.cat ||= cr.kinds.meerkat.zero.slice(), hear = life.shots && life.heard < 3;
        a[n.neck] = 0.15 + 0.25 * o.nodding; a[n.head] = 0.15 + 0.35 * o.nodding + 0.05 * Math.sin(life.time * 1.3); a[n.look] = hear ? 1.4 : 0.35 * Math.sin(life.time * 0.35); a[n.arm] = -0.5 * o.nodding;
        cr.add('meerkat', o.p.x + 1.75 * s, o.p.y, o.p.z + 0.1, 3.6, -Math.PI / 2, 0, 0, 0.6, a);
        cr.spot(o.p.x + 1.75 * s, o.p.y, o.p.z + 0.1, 0.5, 0.4, 0);
      } },
      // goes sideways, stops, waves; looked at for long it sinks into the salt until only the crystals show
      { id: 'chasm-crab', kind: 'crab', at: [-28, SALT, -352], size: 3.6, r: 0.8, mid: 0.2, spot: [0.35, 0.4], step(o, w, life) {
        const { a, n } = o, hide = o.seen > 1.8 || life.shots && life.heard < 4;
        o.sink = damp(o.sink || 0, hide ? 1 : 0, hide ? 5 : 1.4, w);
        const go = o.sink < 0.1 && o.t % 7 < 4.2 ? 1 : 0;
        o.go = damp(o.go || 0, go, 6, w);
        if (o.t % 7 < w) o.way = (o.p.x > -18 ? -1 : o.p.x < -44 ? 1 : life.R() < 0.5 ? -1 : 1);
        o.turn = 0.25 * Math.sin(o.t * 0.2);
        const v = (o.way || 1) * 1.5 * o.go;
        o.p.x += Math.cos(o.turn) * v * w; o.p.z += -Math.sin(o.turn) * v * w;
        const s = Math.sin(o.t * 15) * 0.42 * o.go;
        a[n.a] = s; a[n.b] = -s; a[n.a2] = s; a[n.b2] = -s;
        a[n.cl] = -0.25 - 0.55 * Math.max(0, Math.sin(o.t * 2.3)) * (1 - o.go); a[n.cr] = -0.25 - 0.55 * Math.max(0, Math.sin(o.t * 2.3 + 2)) * (1 - o.go);
        a[n.eyes] = 1 - o.sink * 0.9;
        o.p.y = SALT - 0.24 * o.size * o.sink + Math.abs(s) * 0.05 * o.size;
      } },
      // from far away as clear as day. The closer one looks the lower it sinks
      { id: 'chasm-mirage', kind: 'mirage', far: true, at: [-420, SALT + 175, -3300], size: 230, r: 1.05, mid: 0, step(o, w, life) {
        const g = life.G.gun.glass() * 57.3, k = g ? sstep(1.0, 2.6, g) : 1;
        o.k_ = damp(o.k_ ?? 1, k, 1.6, w);
        o.k = o.k_ > 0.02 ? 1 : 0;
        o.p.y = SALT + 175 - (1 - o.k_) * 330 + 5 * Math.sin(o.t * 0.7);
        o.nod = 0.02 * Math.sin(o.t * 0.9); o.roll = 0.012 * Math.sin(o.t * 0.6);
      } },
    ],
    step(life, w) { life.whirl(wind, w, { from: [-330, -470], to: [260, -560], high: 30, every: 34, lasts: 18, rgb: [0.62, 0.58, 0.56], soft: 0.42 }); },
    struck(p, slope, life) { if (p.y > SALT - 4) life.shed('crust', p, 16, { wide: 0.8, up: 10, out: 6, size: 3.2, lasts: 3.5, heavy: true }); if (slope > 0.6) life.slide(p, { stone: 3, big: 2, long: 2.4 }); },
    falls: [[-30, SALT, -1002], [90, SALT, -965], [-150, SALT, -968]], fall: { stone: 3, big: 3.4, long: 4, soft: 0.7 },
    light: { glare: { over: 230, uSunCol: [0.98, 0.80, 0.62], uAmbSky: [0.94, 0.94, 1.02], uHorizon: [1.05, 0.88, 0.78], uMidSky: [0.98, 0.94, 0.98], uHazeFar: [1.04, 0.90, 0.84] } },
  };
};
