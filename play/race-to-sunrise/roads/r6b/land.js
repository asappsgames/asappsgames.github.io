// r6b: the ground outside the mountain. Black field with a ravine of lava under the leap, the river beside the road, coloured hills in the first light, the springs at the end. Meshes and shaders are those of r6 (../r6/land.js).
import { clamp, lerp, sstep, keyed } from '../../util.js';
import { AT, WIDE } from './shape.js';
import { Ground, landParts, fbm, SHALLOWS } from '../r6/land.js';

/** Two rivers of lava: one lies across the way under the leap, one keeps the road company. side: metres to the side of the road's middle. drop: metres under the road. */
export const RAVINE = { from: AT.lip - 60, to: AT.land + 2, width: 17, drop: 33, side: [[AT.lip - 60, -250], [AT.lip + 60, -100], [AT.lip + 184, 0], [AT.land + 2, 60]] };      // it crosses late: from the air one sees the ground 90 metres ahead and further, not the ground below
export const RIVER = { from: AT.bank - 190, to: AT.back + 110, width: 10.5, side: [[AT.bank - 190, -130], [AT.bank - 30, -34], [AT.bank + 60, -27.5], [AT.bank + 470, -27.5], [AT.back - 40, -31], [AT.back + 110, -95]] };
/** the scarp on the far side of the river, lava pours down over it: from, to, metres to the left, height */
export const SCARP = [AT.bank + 60, AT.bank + 560, 42, 12.5];
/** height of the country by metre, away from the road */
const COUNTRY = [[AT.lip, 44], [AT.field, 41], [AT.bank, 26], [AT.back, 23], [AT.huts, 29], [AT.turn, 32], [AT.turnEnd, 14], [8800, 11]];

export class Outside extends Ground {
  constructor(course) {
    super(course); const m = course.row((AT.ring + AT.ringEnd) / 2, {}); this.C = { x: m.x + Math.cos(m.th) * 112, z: m.z + Math.sin(m.th) * 112 }; this.lake = course.y(AT.ringEnd + 60) - 7.5; this.rows = this.rows.filter((r) => r[0] > AT.lip - 40);
    const f = course.row(AT.finish, {}); const e = course.row(AT.huts + 60, {}), th = e.th + 0.05; this.peak = { x: e.x + Math.sin(th) * 1950, z: e.z - Math.cos(th) * 1950 }; this.finish = { x: f.x, z: f.z, th: f.th };                                                                                        // the mountain seen from outside: straight ahead where the road turns back, behind you at the end
  }
  /** The shoulder of the mountain over the hall where the race starts: its height at this place, and how far up its side it is (0 foot, 1 top). The leap goes out of its side. */
  flank(x, z, o = this.f ||= {}) {
    const q = this.hall ||= Array.from({ length: 9 }, (_, i) => { const r = this.course.row(lerp(-400, AT.mouth, i / 8), {}); return [r.x, r.z]; }); let m = 1e9; for (let i = 0; i < 8; i++) { const [ax, az] = q[i], ex = q[i + 1][0] - ax, ez = q[i + 1][1] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1); m = Math.min(m, Math.hypot(x - ax - ex * t, z - az - ez * t)); }
    const n = fbm(x / 60 + 7, z / 60, 3), k = sstep(158, 40, m + 26 * n * sstep(30, 90, m)); o.k = k; o.h = lerp(34, 139 + 9 * n, k) + 9 * Math.max(0, fbm(x / 21, z / 21 + 5, 2)) * k * (1 - k) * 4; return o;
  }
  /** Metres to the wall of the crater, less than 0 inside. */
  pit(x, z) { const dx = x - this.C.x, dz = z - this.C.z, a = Math.atan2(dz, dx); return Math.hypot(dx, dz) - WIDE - 13 * fbm(Math.cos(a) * 2.6 + 5, Math.sin(a) * 2.6 + 2, 3); }
  river(s) { return s > RIVER.from && s < RIVER.to ? keyed(RIVER.side, s) + 2.2 * Math.sin(s / 39) * sstep(RIVER.from, AT.bank, s) : s > RAVINE.from && s < RAVINE.to ? keyed(RAVINE.side, s) : null; }
  scarp(s) { return sstep(SCARP[0], SCARP[0] + 60, s) * sstep(SCARP[1], SCARP[1] - 60, s); }
  height(x, z, s, lat) {
    const { course } = this, hw = course.hw(s), y = course.y(clamp(s, 0, 8790)), t = Math.abs(lat) - hw, rough = fbm(x / 7, z / 7, 3), mid = fbm(x / 34, z / 34, 3), big = fbm(x / 170, z / 170, 4), after = sstep(AT.back - 60, AT.facing, s), ridge = 1 - Math.abs(fbm(x / 52 + 3, z / 52, 3)) * 2.2;
    let h; const wide = keyed(COUNTRY, s) + big * lerp(8, 12, after) + mid * 3 + Math.max(0, ridge) ** 3 * 4.5 * (1 - after);
    if (s < AT.land + 4) { // under the leap: a ravine from side to side
      const rv = this.river(s) ?? 999, e = Math.abs(lat - rv), over = sstep(AT.lip + 6, AT.lip + 30, s) * sstep(AT.land - 3, AT.land - 26, s); h = lerp(y - 0.6, y - 26 + mid * 5 + rough * 1.5 + 10 * sstep(20, 70, e), over); h = Math.max(h, lat < 0 ? this.flank(x, z).h * sstep(10, 40, t) : 0); h = lerp(h, y - 39, sstep(31, 18, e) * over); if (s < AT.lip + 6) h = Math.max(y - 0.6 + sstep(2, 26, t) * (14 + mid * 6), lat < 0 ? this.flank(x, z).h * sstep(6, 40, t) : 0); return h;
    }
    h = lerp(y - 0.35, wide, sstep(3, 3 + lerp(46, 54, after), t)) + rough * 0.9 * sstep(1.5, 9, t) + Math.max(0, mid) * 2.2 * sstep(4, 12, t) + Math.max(0, ridge - 0.45) * 3.4 * sstep(6, 16, t) * (1 - after);
    if (after > 0) h += after * (Math.max(0, fbm(x / 215 + 3, z / 215 + 8, 4) + 0.20) * 118 * sstep(30, 230, t) + 5 * sstep(16, 60, t)) * (s > AT.turn ? lerp(1, lat > 0 ? 0.85 : 0.25, sstep(AT.turn, AT.turnEnd, s)) : lat > 0 ? 0.45 : 0.9) * sstep(AT.finish + 300, AT.plain, s);      // painted hills; low where the mountain has to be seen
    if (s > AT.turnEnd) { h = lerp(h, y - 0.55 + rough * 0.3 * sstep(4, 14, t) + mid * sstep(20, 60, t) + 13 * sstep(150, 420, t) * (0.6 + 0.8 * big), sstep(AT.turnEnd + 40, AT.plain + 40, s)); const g = sstep(AT.water - 30, AT.water + 26, s) * sstep(SHALLOWS.wide + 6, SHALLOWS.wide - 12, t); if (g > 0) h = lerp(h, y - 0.35 - 0.62 * sstep(0.9, 2.6, t) - 1.3 * sstep(5, 14, t) + rough * 0.05, g); }
    const rv = this.river(s); if (rv !== null) { // the bed of the river. Where the short cut runs over its skin the bank comes close
      const e = Math.abs(lat - rv), w = RIVER.width + 1.6 * fbm(s / 17, rv, 2); h = lerp(h, y - 0.55, sstep(w + 16, w + 4, e) * sstep(1, 5, t)); h = lerp(h, y - 4.2, sstep(w + 2.6, w - 0.6, e)); h += 0.34 * Math.exp(-(((e - w - 2.9) / 1.6) ** 2)) * (t > 1.5 ? 1 : 0) + (Math.abs(lat) > Math.abs(rv) ? 1.5 * sstep(w + 3, w + 8, e) : 0); if (lat < -30 && s > SCARP[0] && s < SCARP[1]) h += SCARP[3] * this.scarp(s) * sstep(SCARP[2] + 1, SCARP[2] + 5, -lat); const ex = course.edge(s, -1) - hw; if (ex > 0.5 && lat < 0) h = Math.min(h, y - 0.3 - 4 * sstep(ex, ex + 2, t)); }
    if (s < AT.field + 420 && lat < 0) h = Math.max(h, this.flank(x, z).h * sstep(10, 40, t)); return h;
  }
  /** Lava that runs down the shoulder of the mountain, 0..1. */
  streams(x, z) { const { k } = this.flank(x, z); if (k < 0.02) return 0; const u = z / 84 + 0.5 * fbm(x / 50, z / 50 + 3, 2), d = Math.abs(u - Math.floor(u) - 0.5); return -0.25 * k + 1.5 * Math.exp(-((d / 0.15) ** 2)) * sstep(0.02, 0.2, k); }
  heat(x, z, s, lat) {
    if (s > AT.back - 60) return -clamp(sstep(AT.back, AT.facing + 40, s) * (0.6 + 0.5 * fbm(x / 120, z / 120, 3)) + (s > AT.turnEnd ? 0.4 : 0) + 0.02, 0.02, 1); const rv = this.river(s), n = fbm(x / 60, z / 60, 3), a = (rv === null ? 0 : 0.75 * Math.exp(-Math.max(0, Math.abs(lat - rv) - 8) / 16)) + (s < AT.field + 420 && lat < 0 ? this.streams(x, z) : 0); return clamp(0.36 + 0.55 * n + a, 0.03, 1);
  }
}

export function buildLand(place, tools) {
  const { course } = place, make = landParts(place, tools, { spring: 99000, plain: AT.plain - 40 }); make.strip([[AT.lip - 4, 8780]]);
  { // the bottom of the ravine, where no road is
    const P = [], A = [], I = [], C = [-9, -5.4, -1.8, 1.8, 5.4, 9], n = 44, land = place.landscape, o = {}; for (let i = 0; i <= n; i++) { const s = lerp(AT.lip - 2, AT.land + 2, i / n), r = course.row(s, o); C.forEach((lat, j) => { const x = r.x + Math.cos(r.th) * lat, z = r.z + Math.sin(r.th) * lat; P.push(x, Math.min(land.height(x, z, s, lat), r.y - (i > 1 && i < n - 1 ? 6 : 1.2)), z); A.push(r.y, s, lat, land.heat(x, z, s, lat)); if (i < n && j < 5) { const a = i * 6 + j; I.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); } }); }
    const g = new tools.THREE.BufferGeometry(); g.setAttribute('position', new tools.THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aG', new tools.THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeVertexNormals(); place.ravine = tools.put(tools.keep(g), place.ground3d.material, 3, false);
  }
  const tube = Array.from({ length: 12 }, (_, i) => { const r = course.row(lerp(AT.shore - 60, AT.lip, i / 11), {}); return [r.x, r.z]; }); make.country((h, x, z, s, lat, t) => { const far = Math.hypot(x - place.landscape.C.x, z - place.landscape.C.z); if (s < AT.lip + 2 || far < WIDE + 170) { const f = place.landscape.flank(x, z); return far < WIDE + 70 || f.k < 0.03 || lat > 0 || tube.some(([a, b]) => Math.hypot(x - a, z - b) < 46) ? -6 : f.h; } if (t < 86) h -= lerp(3.4, 0.4, sstep(22, 86, t)) + (t < 24 ? 5 * sstep(24, 10, t) : 0); if (s < AT.land + 30) h -= 6; if (s > AT.water - 20 && t < SHALLOWS.wide + 14) h = Math.min(h, course.y(clamp(s, 0, 8780)) - 3); return h; }, AT.lip, AT.finish + 700);
  make.shallows(AT.water);
}
