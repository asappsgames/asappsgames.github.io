// The ground of r2b: sand on both sides of its own course, the near bank of the gorge that falls away under the viaduct, walls, tunnel, and the cutting in which the train runs beside the road.
import { V3, clamp, lerp, sstep } from '../../util.js';
import { Skins, lumps, wallAlong, tube, GUARD, LOW, PARAPET, RAIL } from '../r2/land.js';
import { AT, CUT, PLAIN } from './shape.js';
import { trackLat, trackDown, LANE } from './train.js';

const TRENCH = [CUT.from - 268, CUT.to + 268], open = (s) => sstep(TRENCH[0], TRENCH[0] + 60, s) * (1 - sstep(TRENCH[1] - 60, TRENCH[1], s));   // how deep the cutting is, 0..1
/** Metres outside the edge of the road where the sand begins: beyond the cutting on the left. */
export const beyond = (course, s) => -LANE + 3.6 - course.edge(s, -1);

export function landMesh(course) {
  const K = new Skins(), row = {}, at = (s, lat, y, h, v, o) => { const r = course.row(s, row); return [r.x + Math.cos(r.th) * lat, y, r.z + Math.sin(r.th) * lat, lat, h, v, o]; }, edgeY = (s, lat) => { const r = course.row(s, row); return r.y - lat * Math.sin(r.bank); }, wall = (...a) => wallAlong(K, course, ...a);
  const slitAt = (s) => sstep(AT.hole - 34, AT.hole - 8, s) * (1 - sstep(AT.exit - 6, AT.exit + 34, s));
  /** height of the sand at d metres outside the edge of the road */
  const sand = (s, sd, d) => {
    const e = course.edge(s, sd), lat = sd * (e + d), y0 = edgeY(s, sd * e), road = course.y(s), narrow = slitAt(s), end = sstep(AT.leave + 400, AT.finish, s);
    let h = -0.10 - 0.34 * sstep(0.4, 2.6, d) + 0.85 * sstep(3, 13, d) * (0.45 + lumps(s, lat, 7, 17, 3)) + 0.22 * lumps(s, lat, 24, 5, 5) * sstep(1.5, 5, d) + 2.6 * sstep(18, 60, d) * (0.5 + lumps(s, lat, 3, 60, 9)) * (1 - 0.35 * end) * (1 - narrow);
    h += narrow * (0.25 * sstep(1, 4, d) + 1.5 * sstep(4, 12, d)); let y = lerp(y0, road, sstep(1, 12, d)) + h; const t = trackLat(s); if (t !== null && sd < 0) y = lerp(y, road + trackDown(s) - 0.35, sstep(6.5, 3.2, Math.abs(lat - t)) * (1 - open(s)));
    y = lerp(y, PLAIN - 0.5 + 0.8 * lumps(s, lat, 3, 60, 9), sstep(52, 150, d) * (1 - narrow)); return s > AT.out - 2 ? (s < AT.rim ? y - 26 * ((s - AT.out + 2) / 34) ** 1.3 : y) : y;                                            // at the near bank of the gorge the sand runs down over the edge of the rock
  };
  const COLS = [-0.7, 0.35, 1.2, 2.6, 4.6, 7, 10, 13.5, 18, 24, 32, 43, 58, 78, 105, 140, 190];
  const strip = (from, to, step, reach, sides = [-1, 1], base = 0) => { for (const sd of sides) K.add(from, to, step, 0, sd < 0, (s) => { let k = 0; for (let q = -60; q <= 60; q += 20) k = Math.max(k, course.kap(s + q) * sd); const most = Math.min(reach, k > 1e-4 ? 0.72 / k - course.edge(s, sd) : 1e9), b = typeof base === 'function' ? base(s) : base; return COLS.map((c) => { const d = b + (c > 0 ? c * Math.min(1, most / 190 + (1 - most / 190) * sstep(30, 0, c) * (most > 40 ? 1 : 0)) : c), m = s > AT.out - 2 && s < AT.rim ? lerp(s, AT.out - 2, sstep(40, 130, d)) : s, y = sand(m, sd, d), e = course.edge(m, sd); return at(m, sd * (e + d), y, y - course.y(m), d, 1); }); }); };
  strip(-416, AT.out - 2, 6, 190); strip(AT.out - 2, AT.out + 32, 4.3, 190); strip(AT.hole - 8, AT.exit - 4, 4, 17); strip(AT.exit - 4, TRENCH[0], 5, 190); strip(TRENCH[0], TRENCH[1], 6, 190, [1]); strip(TRENCH[0], TRENCH[1], 6, 190, [-1], (s) => Math.max(beyond(course, s), 0.1)); strip(TRENCH[1], course.road.to - 12, 6, 190);

  // the railway: ballast and two rails; along the passage it lies in a cutting with walls of stone
  K.add(AT.exit - 6, course.road.to - 12, 6, 5, false, (s) => { const t = trackLat(Math.max(s, AT.exit - 5)), y = course.y(s) + trackDown(s) - 0.27; return RAIL.map(([x, h]) => at(s, t + x, y + h, y + h - course.y(s), x)); });
  K.add(TRENCH[0], TRENCH[1], 5, 2, false, (s) => { const D = 1.75 * open(s), e = course.hw(s), a = -(e + 0.10), w = LANE - 3.5, y = course.y(s), P = [[w - 0.5, 0.06], [w, 0.04, 0.9], [w + 0.05, -D, 0.55], [w + 1.4, -D - 0.03, 0.6], [a - 0.35, -D - 0.03, 0.5], [a - 0.05, -D, 0.5], [a, -0.02, 0.9]]; let v = 0; return P.map(([l, h, o = 1], i) => { if (i) v += Math.hypot(l - P[i - 1][0], h - P[i - 1][1]); return at(s, l, y + h, h, v, o); }); });

  // what keeps a car on the road
  wall(-416, AT.out - 6, 6, 0, 3, GUARD); wall(AT.out - 6, AT.lip - 1, 5, 0, 2, PARAPET); wall(AT.land + 1, AT.tunnel - 2, 5, 0, 2, PARAPET); wall(AT.hole - 2, AT.exit + 10, 5, 0, 2, LOW); wall(AT.exit + 10, course.road.to - 12, 6, 1, 3, GUARD); wall(AT.exit + 10, CUT.from - CUT.open, 6, -1, 3, GUARD); wall(CUT.to + CUT.open, course.road.to - 12, 6, -1, 3, GUARD); wall(CUT.from + 3, CUT.to, 3, -1, 3, GUARD, true);
  // the tunnel, with a hall in its middle
  tube(K, course, AT.tunnel, AT.hole, (s) => 1 + 0.5 * sstep(AT.tunnel + 90, AT.tunnel + 125, s) * (1 - sstep(AT.hole - 120, AT.hole - 85, s)));
  return K.mesh();
}
