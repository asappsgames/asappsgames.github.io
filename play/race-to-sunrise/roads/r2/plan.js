// What stands where in the red canyon. Fills plan.own (kind -> things, names of the bodies in rocks.bin and things.bin) and the lists of lamps, glows and wires of plan.js.
import { V3, TAU, clamp, lerp, sstep, lin } from '../../util.js';
import { gorgeOf, rimAt, trackLat } from './land.js';
import { crossing } from './train.js';

export const WARM = lin('#ff9d42'), PALE = lin('#ffd9a6'), RED = lin('#ff3a1c'), WHITE = new V3(1, 1, 1);
export const WALLS = ['wallA', 'wallB', 'wallC', 'wallD', 'wallE', 'wallF'];

/** The helpers every road through this rock uses (r2, r2b): things in metres of the road, rows of cliffs, free standing rocks that keep away from the asphalt, the rims of the gorge. */
export function tools(P, { AT, PLAIN, FLOOR, road }) {
  const { course, r } = P, own = P.own = {}, row = {}, p = new V3(), hw = (s) => course.hw(s), edge = (s, sd) => course.edge(s, sd), between = (a, b) => a + (b - a) * r(), pick = (a) => a[Math.floor(r() * a.length) % a.length], some = (n) => r() < n;
  const add = (kind, o) => { const q = { yaw: 0, sx: 1, sy: 1, sz: 1, seed: r(), s: null, lat: 0, dir: 1, street: 0, base: 0, col: WHITE, ...o }; (own[kind] ||= []).push(q); return q; };
  /** Something in metres of the road. y: world height (left out: h metres above the road). */
  const on = (kind, s, lat, h, o = {}) => { const a = course.row(s, row), e = clamp(lat, -a.hw - 4, a.hw + 4), base = a.y - e * Math.sin(a.bank); return add(kind, { x: a.x + Math.cos(a.th) * lat, z: a.z + Math.sin(a.th) * lat, y: base + h, base, s, lat, ...o, yaw: a.th + (o.yaw || 0) }); };
  const light = P.light.bind(P), halo = P.halo.bind(P);

  /* ------------------------------------------------ rock */
  const LEN = { shelf: 26, shelf2: 30 }; let last = '';
  /** A row of wall pieces along one side. off: metres outside the edge (number or function). */
  const wallRow = (from, to, sd, off, { kinds = WALLS, k = 1, tall = 1, sink = 0, gap = 0, lap = 1, skip } = {}) => {
    for (let s = from; s < to;) {
      let kind = pick(kinds); if (kind === last && kinds.length > 1) kind = pick(kinds.filter((x) => x !== last)); last = kind; const len = (LEN[kind] || 36) * k, o = typeof off === 'function' ? off(s) : off, a = course.row(s, row), lat0 = sd * (edge(s, sd) + o), ds = len / clamp(1 - a.kap * lat0, 0.35, 2.5), m = s + ds / 2; s += ds * (lap + gap * r()); if (skip?.(m)) continue;
      const lat = sd * (edge(m, sd) + (typeof off === 'function' ? off(m) : off)), kap = course.kap(m), lean = Math.atan((edge(m + len * 0.4, sd) - edge(m - len * 0.4, sd)) / (len * 0.8)) * sd; on(kind, m, lat, -sink, { yaw: (sd > 0 ? 0 : Math.PI) + lean, dir: sd, sx: k, sy: k * tall * between(0.92, 1.1), sz: k * (some(0.5) ? -1 : 1), street: sd * clamp(kap / clamp(1 - kap * lat, 0.3, 3), -0.012, 0.012), col: new V3(between(0.92, 1.08), 0, k) });
    }
  };
  /** A cliff that looks at the driver, across the road. */
  const front = (s, a, b, { k = 1, sink = 0, face = 1 } = {}) => { const len = 36 * k; for (let x = a + len / 2; x < b; x += len * 0.97) on(pick(Math.abs(x) < 90 ? WALLS.filter((w) => w !== 'wallE') : WALLS), s + between(-2, 2) * k + (Math.abs(x) < 40 ? 2 : 0), x, -sink, { yaw: face > 0 ? -Math.PI / 2 : Math.PI / 2, dir: 0, sx: k, sy: k * between(0.9, 1.12), sz: k * (some(0.5) ? -1 : 1), col: new V3(between(0.94, 1.06), 0, k) }); };
  /** How far a free standing rock reaches at its foot; none may come near the road, wherever that runs. */
  const FOOT = { butte1: 146, butte2: 112, mesa: 330, needle: 11, fin: 16, stack: 8 }, fit = (kind, x, z, k) => { const f = FOOT[kind]; if (!f) return k; let c = 1e9; for (let s = road.from; s < road.to; s += 24) { const a = course.row(s, row); if (s > AT.out + 10 && s < AT.rim - 10 && kind !== 'mesa') continue; c = Math.min(c, Math.hypot(a.x - x, a.z - z) - a.hw); } return Math.min(k, (c - 11) / f); };
  const free = (kind, s, lat, k, o = {}) => { const a0 = course.row(s, row), x0 = a0.x + Math.cos(a0.th) * lat, z0 = a0.z + Math.sin(a0.th) * lat; k = fit(kind, x0, z0, k); if (k < 0.2) return null; const { h = -1.2, ...more } = o; return on(kind, s, lat, h, { yaw: r() * TAU, sx: k, sy: k * between(0.9, 1.12), sz: k, dir: 0, col: new V3(between(0.92, 1.1), 0, k), ...more }); };
  const stones = (s, lat, n, big) => { for (let i = 0; i < n; i++) { const k = big * between(0.35, 1.1) * (i ? 0.7 : 1); free(pick(['bould1', 'bould2', 'bould3', 'bould4']), s + between(-1, 1) * big * 2.2, lat + Math.sign(lat) * between(-0.2, 1) * big * 1.6, k, { h: -0.25 * k - 0.25, col: new V3(between(0.8, 1.1), 0, k * 0.4) }); } };
  const rim = (G, gp, side, b0, b1, from, to, top = null) => { // walks along the rim and sets one big piece after the other
    let b = b0; while (b < b1) { const len = 124 * 0.84; let c = b, d = 0; const A = rimAt(G, side, b); while (d < len && c < b1 + 200) { c += 4; d = Math.hypot(rimAt(G, side, c) - A, c - b); } const B = rimAt(G, side, Math.min(c, G.head - 2)), m = (b + c) / 2, a = (A + B) / 2, [x, z] = gp(a, m), [x0, z0] = gp(A, b), [x1, z1] = gp(B, c), yaw = Math.atan2(z1 - z0, x1 - x0) + (side ? -1 : 1) * Math.PI / 2; b = c;
      let kind = pick(['rimA', 'rimB', 'rimC']); if (kind === last) kind = pick(['rimA', 'rimB', 'rimC'].filter((x) => x !== last)); last = kind; add(kind, { x, y: FLOOR - 3, z, yaw, sx: 1, sy: ((top ? top(x, z) : PLAIN + (course.clear(x, z, side ? AT.rim : AT.out, 160) < 76 ? -5 : 3)) - FLOOR + 3) / 146 * between(0.99, 1.02), sz: some(0.5) ? -1 : 1, col: new V3(between(0.94, 1.06), 0, 2.4), from, to, dir: 0 }); } };
  return { own, row, p, hw, edge, between, pick, some, add, on, light, halo, wallRow, front, fit, free, stones, rim };
}

export function fill(P, numbers) {
  const { AT, CUT, PLAIN, FLOOR, road } = numbers, { course, r } = P, { own, row, hw, edge, between, pick, some, add, on, light, halo, wallRow, front, fit, free, stones, rim } = tools(P, numbers);

  // the wide canyon before the narrows: ledges close by, cliffs behind them, openings towards the stars
  wallRow(-400, AT.narrows - 30, 1, (s) => 15 + 9 * Math.sin(s * 0.013) + 5 * Math.sin(s * 0.041), { kinds: ['shelf', 'shelf2', 'shelf'], gap: 1.2, skip: (s) => s > -20 && s < 130 });
  wallRow(-330, AT.narrows - 40, 1, (s) => 62 + 26 * Math.sin(s * 0.006 + 1), { k: 1.7, sink: 3, gap: 0.5 }); wallRow(-60, AT.narrows - 60, -1, (s) => 74 + 24 * Math.sin(s * 0.0071), { k: 1.75, sink: 3, gap: 0.45, skip: (s) => s < 210 });
  wallRow(330, AT.narrows - 90, -1, (s) => 24 + 5 * Math.sin(s * 0.03), { kinds: ['shelf', 'shelf2'], gap: 2.6 });
  for (const [s, lat, k] of [[214, 19, 0.75], [398, 17, 0.62], [520, -39, 0.8], [735, -40, 0.7], [742, 21, 0.55], [905, 18, 0.8], [1040, 19, 0.9]]) free(some(0.6) ? 'fin' : 'needle', s, lat, k, { yaw: course.th(s) + between(-0.3, 0.3) });
  for (const [s, lat, k] of [[92, 21, 0.9], [330, 24, 1.1], [612, 16.5, 0.8], [690, 19, 1.0], [1010, -38, 1.1]]) free('stack', s, lat, k);

  // the narrows: a cliff across the land with a slit in it, two walls so close that they hang over the road, arches between them
  front(AT.narrows + 12, 14.6, 334, { k: 1.35, sink: 2 }); front(AT.narrows + 12, -345, -84, { k: 1.35, sink: 2 }); front(AT.narrows + 12, -33, -12, { k: 0.58, sink: 1 });
  on('mouth', AT.narrows + 8, trackLat(AT.narrows, AT), -0.8, { sx: 0.86, sy: 0.95, sz: 0.86, dir: 0, col: new V3(1, 0, 0.9) });                                             // where the railway goes into the rock
  on('dark', AT.narrows + 8, trackLat(AT.narrows, AT), -0.8, {});
  for (const sd of [-1, 1]) wallRow(AT.narrows + 14, AT.tunnel - 6, sd, (s) => 2.5 + (sd < 0 ? 1.2 * sstep(AT.kettle - 20, AT.kettle + 40, s) * (1 - sstep(1700, 1760, s)) : 0.7 * sstep(CUT.to - 10, CUT.to + 10, s) * (1 - sstep(CUT.to + CUT.open, CUT.to + CUT.open + 20, s)) + 0.6 * sstep(CUT.from - 70, CUT.from - 50, s) * (1 - sstep(CUT.from - 12, CUT.from, s))), { sink: 0.3, tall: 1.05, lap: 0.92, kinds: ['wallA', 'wallB', 'wallC', 'wallD', 'wallF'] });
  on('arch', 1306, 0, -0.6, { sx: 1.02, sy: 1.0, sz: 1.3, dir: 0, col: new V3(1, 0, 1) }); on('arch', 1866, 0, -0.6, { yaw: Math.PI, sx: 0.98, sy: 0.92, sz: 1.5, dir: 0, col: new V3(1.05, 0, 1) });
  for (let s = AT.narrows + 40; s < AT.tunnel - 10; s += between(15, 30)) { const sd = some(0.5) ? 1 : -1; stones(s, sd * (edge(s, sd) + 2.0), 2 + Math.floor(r() * 3), between(0.5, 1.1)); }

  // both mouths of the tunnel, and the mountain it runs through
  on('mouth', AT.tunnel + 1, 0, -0.4, { dir: 0, col: new V3(1, 0, 1) }); on('mouth', AT.out - 1, 0, -0.4, { yaw: Math.PI, dir: 0, col: new V3(1.04, 0, 1) });

  for (const [a, b] of [[27, 420], [-420, -27]]) front(AT.out - 4, a, b, { k: 1.35, sink: 16, face: -1 });

  // the gorge: both rims, and towers of rock that stand in it
  const G = gorgeOf(course, AT), gp = (a, b) => [G.x + G.sin * a + G.cos * b, G.z - G.cos * a + G.sin * b], K = 1;
  rim(G, gp, 0, -1750, 690, 2060, 4900); rim(G, gp, 1, -1750, 690, 2060, 4900);
  for (const [s, lat, kind, k, tall] of [[2520, -62, 'needle', 3.3, 1.22], [2560, 74, 'fin', 3.6, 1.35], [2655, -96, 'butte2', 1.0, 1.28], [2716, 50, 'needle', 3.0, 1.18], [2830, -58, 'fin', 3.4, 1.30], [2905, 150, 'butte1', 1.05, 1.42], [3150, -128, 'needle', 3.6, 1.30], [3190, 66, 'fin', 3.3, 1.42], [3330, -120, 'butte2', 1.1, 1.45], [2460, 150, 'butte1', 0.8, 1.35], [2960, -230, 'butte1', 1.3, 1.30], [2620, 300, 'butte2', 1.4, 1.2], [3080, -420, 'butte2', 1.5, 1.4], [2760, -640, 'butte1', 1.6, 1.3]]) { const a = course.row(s, row), x = a.x + Math.cos(a.th) * lat, z = a.z + Math.sin(a.th) * lat; add(kind, { x, z, y: FLOOR - 2, yaw: r() * TAU, sx: k, sy: k * tall, sz: k, col: new V3(1, 0, k), from: 2060, to: 4900, dir: 0 }); }

  // the high desert behind it: rock on the inside of every bend, table mountains that catch the first light
  const inside = [[3570, 1], [3790, -1], [4010, 1]]; for (const [m, sd] of inside) { wallRow(m - 74, m + 74, sd, 7.5, { kinds: ['shelf2', 'shelf', 'shelf2'], k: 1.05 }); wallRow(m - 60, m + 80, sd, 34, { k: 1.15, gap: 0.3, sink: 2 }); free('fin', m + 4, sd * 27, 0.95, { yaw: course.th(m) }); stones(m - 20, -sd * (hw(m) + 6), 4, 1.6); }
  wallRow(4170, 4420, -1, 11, { kinds: ['shelf', 'shelf2'], gap: 0.8 }); wallRow(4150, 4500, -1, 52, { k: 1.6, gap: 0.4, sink: 3 });
  for (const [s, lat, kind, k] of [[3440, 88, 'butte2', 0.62], [3500, -120, 'butte1', 0.72], [3640, -170, 'butte2', 0.85], [3700, 130, 'butte1', 0.62], [3860, 150, 'butte2', 0.7], [3930, -110, 'butte1', 0.66], [4090, -210, 'butte1', 0.9], [4320, -190, 'butte2', 0.8], [4640, 74, 'needle', 0.9], [4585, -52, 'fin', 1.0], [4700, -150, 'butte2', 0.55], [4860, 132, 'butte1', 0.5], [4990, -96, 'needle', 1.1], [5230, -210, 'butte1', 0.7], [5380, 160, 'butte2', 0.52], [5560, -120, 'fin', 1.3]]) free(kind, s, lat, k, { h: PLAIN - course.y(s) - 2 });

  // the arch at the finish, and the two table mountains the sun comes up between
  on('gate', AT.finish + 6, 3, -1.6, { yaw: 0.06, sx: 1, sy: 1, sz: 1, dir: 0, col: new V3(1.05, 0, 2.4), r: 90 });
  const end = course.axes(AT.finish), far = (a, b, kind, k, tall, from, yaw = r() * TAU) => { const [x, z] = end.at(a, b); k = fit(kind, x, z, k); if (k < 0.2) return; add(kind, { x, y: PLAIN - 4, z, yaw, sx: k, sy: k * tall, sz: k, col: new V3(1, 0, k), from, dir: 0 }); };
  far(5600, -1180, 'mesa', 3.0, 1.15, 4300, end.th + 0.3); far(6100, 1330, 'mesa', 2.8, 1.30, 4300, end.th - 0.35); far(5200, -330, 'butte2', 1.9, 1.25, 4300); far(4700, 640, 'butte2', 1.5, 1.35, 4300);
  for (const [a, b, kind, k] of [[1500, -760, 'butte1', 1.4], [1900, 900, 'butte2', 1.6], [2600, -1500, 'mesa', 1.5], [3200, 1700, 'mesa', 1.8], [3300, -620, 'butte2', 1.3], [900, 560, 'butte1', 1.0], [700, -420, 'butte2', 0.9], [4300, -2600, 'mesa', 2.4], [4500, 2900, 'mesa', 2.6]]) far(a, b, kind, k, 1.1, 4300);
  const begin = course.axes(0); for (const [a, b, kind, k0] of [[-620, -260, 'butte1', 1.0], [-760, -520, 'butte2', 1.25], [-1250, -900, 'mesa', 1.3], [-900, 90, 'butte2', 1.0], [-1900, -350, 'mesa', 1.7], [-420, -330, 'needle', 1.6], [-1500, 700, 'mesa', 1.5], [250, -620, 'butte1', 1.2], [900, -900, 'mesa', 1.4], [1500, 800, 'mesa', 1.5], [700, 640, 'butte2', 1.3]]) { const [x, z] = begin.at(a, b), k = fit(kind, x, z, k0); if (k > 0.2) add(kind, { x, y: PLAIN - 4, z, yaw: r() * TAU, sx: k, sy: k * 1.15, sz: k, col: new V3(1, 0, k), to: 1500, dir: 0 }); }
  const mid = course.axes(3900); for (const [a, b, kind, k0] of [[420, 620, 'mesa', 0.9], [900, -300, 'mesa', 1.1], [1300, 500, 'butte1', 1.6], [700, -900, 'mesa', 1.2], [-200, -560, 'butte1', 1.3], [1700, -900, 'mesa', 1.6], [-700, -900, 'mesa', 1.4]]) { const [x, z] = mid.at(a, b), k = fit(kind, x, z, k0); if (k < 0.3) continue; add(kind, { x, y: PLAIN - 4, z, yaw: r() * TAU, sx: k, sy: k * 1.2, sz: k, col: new V3(1, 0, k), from: 2060, to: 5200, dir: 0 }); }

  /* ------------------------------------------------ what people built */
  const plain1 = (kind, s, lat, o = {}) => on(kind, s, lat, o.h ?? -0.3, { dir: Math.sign(lat) || 1, ...o }), side = (sd) => ({ yaw: sd > 0 ? 0 : Math.PI, dir: sd });
  // the last stop: a house of mud brick, two pumps under a roof, a sign one sees from the other end of the plain
  on('house', -4, -27, -0.4, { ...side(-1) }); on('pumps', 12, -16.4, -0.35, { ...side(-1), col: lin('#8c2f1c', 0.8) }); on('sunsign', -22, -15.4, -0.5, {}); on('watertower', -44, -33, -0.5, { yaw: 0.5, col: lin('#7a3a22', 0.7) }); on('windmill', 40, -33, -0.5, { yaw: 0.6, col: lin('#8a8478', 0.6) }); on('truck', 16, -29, -0.35, { yaw: 1.9, col: lin('#2f7f88', 0.5) }); on('crates', -14, -20, -0.35, { yaw: 0.4 });
  for (const y of [-5, 0, 5]) light(12 + y, -14.8, 4.0, PALE, 5.2, 3, 1.2, 0); light(-4, -18.5, 2.6, WARM, 5.0, 13, 2.4); light(-22, -13.4, 11, WARM, 5.5, 1, 5.5); halo(-22, -15.4, 11.2, WARM, 11, 0.10); halo(12, -16.4, 4.0, PALE, 7, 0.10); halo(-4, -21, 2.6, WARM, 8, 0.05);
  on('startgate', road.start + 52, 0, -0.1, { sx: (hw(90) + 2) / 12 }); for (const x of [-10.4, -5.8, 5.8, 10.4]) { light(road.start + 52, x, 5.8, WARM, 3.2, 1, 1, 2); light(road.start + 18, x * 0.8, 7.5, PALE, 3.4, 26, 1.5, 2); halo(road.start + 51.6, x, 6.0, WARM, 2.6, 0.18); }

  // telegraph poles and their wires: what one feels the speed by
  const wires = (from, to, step, lat) => { for (let s = from; s <= to; s += step) { plain1('pole', s, lat(s), { h: -0.6, yaw: between(-0.05, 0.05), sy: between(0.97, 1.03) }); if (s + step <= to) for (const [x, h] of [[-1.1, 8.1], [-0.55, 8.1], [0.55, 8.1], [1.1, 7.3], [-1.1, 7.3]]) P.wire([s, lat(s) + x, h], [s + step, lat(s + step) + x, h], 0.75, 0.016, new V3(0.5, 0.5, 0.6), 4); } };
  wires(-399, 1113, 42, (s) => edge(s, 1) + 6.4); wires(5040, 8988, 42, (s) => -(edge(s, -1) + 7.5));
  for (let s = -396; s < AT.narrows - 10; s += 24) for (const sd of [-1, 1]) on('marker', s, sd * (edge(s, sd) + 0.75), -0.1, { col: sd > 0 ? lin('#ff7a1c', 1.4) : lin('#fff0d8', 1.1) }); for (let s = AT.rim + 24; s < 8980; s += s > 5600 ? 28 : 24) for (const sd of [-1, 1]) on('marker', s >= 5600 ? 5600 + Math.round((s - 5600) / 28) * 28 : s, sd * (edge(s, sd) + 0.75 + (s > 4640 ? 0.4 : 0)), 0.1, { col: sd > 0 ? lin('#ff7a1c', 1.4) : lin('#fff0d8', 1.1) });
  // boards outside the bends
  for (const [a, b, k] of road.bends) if (Math.abs(k) > 0.0035) for (let s = a - 6; s < b - 8; s += 10.5) { const sd = -Math.sign(k), nar = s < AT.tunnel; on('board', s, sd * (edge(s, sd) + (nar ? 1.25 : 1.5)), nar ? 0.25 : 0.05, { ...side(sd) }); }

  // the narrows: lanterns on iron arms, the gallery with its posts, a cart nobody fetched
  for (let s = AT.narrows + 24, i = 0; s < AT.tunnel - 8; s += 21, i++) { const sd = i % 2 ? 1 : -1; if (sd === CUT.side && s > CUT.from - 6 && s < CUT.to + 6) continue; const lat = sd * (edge(s, sd) + 0.45); on('hook', s, lat, 5.1, { ...side(sd) }); light(s, lat, 4.4, WARM, 5.4, 1.2, 1.0); halo(s, lat, 4.6, WARM, 3.0, 0.20); }
  const cs = CUT.side, gap = (s) => cs * (hw(s) + CUT.gap); for (let s = CUT.from + 2; s < CUT.to; s += 6) on('post', s, cs * hw(s), 0, { ...side(cs) }); for (let s = CUT.from + 5; s < CUT.to; s += 12) { const lat = gap(s) + cs * 2.6; on('hang', s, lat, 4.3, { street: 1 }); light(s, lat, 3.8, WARM, 6.5, 1.5, 1.5, cs > 0 ? 1 : 0); halo(s, lat, 3.8, WARM, 2.4, 0.22); }
  on('prow', CUT.from - 0.2, cs * (hw(CUT.from) + CUT.gap / 2), 0, { ...(cs > 0 ? {} : {}) }); light(CUT.from - 1, cs * (hw(CUT.from) + 1), 3.8, WARM, 4, 1, 1.6); halo(CUT.from - 1.4, cs * (hw(CUT.from) + 1.4), 4.0, WARM, 3.4, 0.16);
  for (const [s, k, kind] of [[CUT.from - 22, 1.5, 'crates'], [CUT.to + 14, 2.1, 'cart'], [1240, 1.2, 'crates'], [1780, 1.3, 'cart'], [1975, 1.2, 'crates']]) { const sd = cs; on(kind, s, sd * (edge(s, sd) + k), 0.35, { ...side(sd), col: lin('#7a4026', 0.7) }); }

  // the tunnel: dressed stone around both mouths, a timber set with two lanterns every 14 m
  on('ringstone', AT.tunnel - 0.8, 0, -0.1, {}); on('ringstone', AT.out + 0.8, 0, -0.1, { yaw: Math.PI }); for (const sd of [-1, 1]) for (const s of [AT.tunnel - 3, AT.out + 3]) { light(s, sd * 8, 5.8, WARM, 6, 1, 1.2); halo(s, sd * 8.0, 5.7, WARM, 3.4, 0.22); }
  for (let s = AT.tunnel + 10; s < AT.out - 4; s += 14) { on('frame', s, 0, 0, { real: s, s: AT.out + 1 }); for (const sd of [-1, 1]) { light(s, sd * 4.6, 6.0, PALE, 5.4, 1.4, 1.2, 2); light(s, sd * 8.6, 4.8, PALE, 2.6, 2, 2.4); } }

  // the viaduct: a pier every 30 m, a lantern on the parapet over each arch, torn stone where it ends, planks up to the edge
  for (let s = AT.out + 15; s < AT.lip; s += 30) on('span', s, 0, 0, {}); for (let s = AT.land + 15; s < AT.rim + 8; s += 30) on('span', s, 0, -0.4, {});
  for (let s = AT.out + 30; s < AT.lip - 20; s += 30) for (const sd of [-1, 1]) { on('lamp', s, sd * (hw(s) + 0.4), 1.0, {}); light(s, sd * (hw(s) + 0.4), 2.9, PALE, 3.0, 0.9, 0.9); halo(s, sd * (hw(s) + 0.4), 2.9, WARM, 2.2, 0.20); } for (let s = AT.land + 30; s < AT.rim; s += 30) for (const sd of [-1, 1]) { on('lamp', s, sd * (hw(s) + 0.4), 1.0, {}); light(s, sd * (hw(s) + 0.4), 2.9, PALE, 2.6, 0.9, 0.9); halo(s, sd * (hw(s) + 0.4), 2.9, WARM, 2.2, 0.16); }
  on('broken', AT.lip - 0.4, 0, 0, {}); on('broken', AT.land + 0.4, 0, 0, { yaw: Math.PI }); { const q = on('ramp', AT.lip - 0.6, 0, 0, {}); q.y = course.y(AT.lip - 34.5); } for (const [s, h] of [[AT.out + 9, 1], [AT.rim + 4, 1]]) for (const sd of [-1, 1]) { on('obelisk', s, sd * (hw(s) + 3.4), -1.4, { sy: h }); light(s, sd * (hw(s) + 3), 14, WARM, 4, 1, 1); halo(s, sd * (hw(s) + 3.4), 14.6, WARM, 3.6, 0.20); }
  // the railway under the hole
  { const L = crossing(course, AT), rust = lin('#5a2416', 0.9); for (let u = -650, i = 0; u <= 650; u += 26, i++) { const x = L.x + Math.sin(L.th) * u, z = L.z - Math.cos(L.th) * u, a = G.sin * (x - G.x) - G.cos * (z - G.z), b = G.cos * (x - G.x) + G.sin * (z - G.z); if (a < rimAt(G, 0, b) - 24 || a > rimAt(G, 1, b) + 24) continue; const o = { x, y: L.y, z, yaw: L.th, base: L.y, col: rust, from: 2060, to: 4900, lat: 999, dir: 0, r: 20 }; add('truss', { ...o, seed: 0.37 }); if (i % 2 === 0) add('tower', { ...o, x: x + Math.sin(L.th) * 13, z: z - Math.cos(L.th) * 13, seed: 0.61, r: 160 }); } }

  // the finish: two pillars and a string of lanterns under the great arch
  { const s = AT.finish; for (const sd of [-1, 1]) { on('obelisk', s, sd * (hw(s) + 3.0), -0.8, { sy: 0.72 }); light(s, sd * (hw(s) + 2.6), 10, WARM, 9, 1.2, 2); halo(s, sd * (hw(s) + 3.0), 10.7, WARM, 4, 0.2); } const w = P.wire([s, -(hw(s) + 3.0), 9.6], [s, hw(s) + 3.0, 9.6], 1.6, 0.03, new V3(0.6, 0.5, 0.4), 10); for (let i = 1; i < 10; i++) { const q = w(i / 10); on('hang', s, q.lat, q.h + 0.05, { street: 1, sx: 1.2, sy: 1.2, sz: 1.2 }); } light(s, 0, 8.4, WARM, 12, 2, 18, 2); }

  /* ------------------------------------------------ plants. After metre 5712 they come back every 168 m, like everything there */
  const far_ = (s) => { const t = trackLat(s, AT); return t === null ? 0 : t; }, grow = (kind, from, to, step, near, wide, size, o = {}) => { for (let s = from; s < to; s += step * between(0.4, 1.6)) { const sd = some(0.5) ? 1 : -1, lat = sd * (edge(s, sd) + near + wide * r() * r()); if (Math.abs(lat - far_(s)) < 4.5) continue; const k = size * between(0.7, 1.25), e = Math.abs(lat) - edge(s, sd), list = s >= 5712 ? Array.from({ length: Math.floor((8990 - s) / 168) + 1 }, (_, i) => s + i * 168) : [s], yaw = r() * TAU, q = { sx: k, sy: k * between(0.85, 1.2), sz: k, ...o }; for (const m of list) on(kind, m, lat, -0.35 - 0.12 * Math.min(1, e / 3), { ...q, yaw }); } };
  for (const [a, b, m] of [[-400, AT.narrows - 16, 1], [AT.rim + 20, 4640, 1], [4640, 5712, 1.2], [5712, 5880, 1.2]]) { grow('grass', a, b, 5 * m, 1.3, 14, 1.0); grow('bush', a, b, 12 * m, 2.6, 30, 1.0); grow('agave', a, b, 34 * m, 2.2, 14, 0.9); grow('cactus', a, b, 62 * m, 5, 46, 0.95); grow('cactus2', a, b, 74 * m, 3.4, 30, 0.95); }
  for (const [s, lat] of [[24, -12.6], [-34, -13.4], [-70, 13], [66, 13.4]]) on('cactus', s, lat, -0.4, { yaw: s, sx: 1.05, sy: 1.1, sz: 1.05 }); for (let s = 5712; s < 5880; s += 21) { const sd = some(0.5) ? 1 : -1, lat = sd * between(16, 60), k = between(0.6, 1.6); if (Math.abs(lat - far_(s)) < 6) continue; for (let m = s; m < 8990; m += 168) on(pick(['bould1', 'bould3']), m, lat, -0.6, { yaw: s, sx: k, sy: k, sz: k, dir: 0, seed: (s * 0.13) % 1, col: new V3(1, 0, k * 0.4) }); }
  return { G, gp };
}
