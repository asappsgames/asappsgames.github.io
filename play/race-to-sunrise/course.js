// The shape of one road. A road file gives bends, slopes and widths; this turns them into a table with one row every 2 m
// and answers every question about "where": s = metres along the road, lat = metres to the right of its middle, h = metres above it.
import { clamp, lerp, keyed, sstep } from './util.js';

const DS = 2, COLUMNS = ['kap', 'x', 'y', 'z', 'th', 'gr', 'bank', 'hw', 'exL', 'exR'];

export class Course {
  constructor(road) {
    this.road = road; this.S0 = road.from; this.N = Math.ceil((road.to - road.from) / DS) + 1; this.length = (this.N - 1) * DS;
    const { N, S0 } = this, T = this.T = {}; for (const k of COLUMNS) T[k] = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const s = S0 + i * DS; for (let n = 0; n < road.bends.length; n++) { const b = road.bends[n]; if (s >= b[0] && s < b[1]) T.kap[i] = b[2]; }                    // counted, not `of`: here and below that is 100,000 little arrays less for every road
      T.gr[i] = keyed(road.grades, s); T.hw[i] = keyed(road.widths, s);
      for (let n = 0; n < (road.cuts?.length || 0); n++) { const c = road.cuts[n], w = (c.gap + c.width) * sstep(c.from - c.open, c.from, s) * (1 - sstep(c.to, c.to + c.open, s)); T[c.side > 0 ? 'exR' : 'exL'][i] = w; }
    }
    // soften the corners of every line, but keep the ramp of a jump as sharp as it was drawn
    const raw = T.gr.slice(), sharp = road.jump?.sharp; this.#blur(T.kap, 9); this.#blur(T.gr, 6);
    if (sharp) for (let i = 0; i < N; i++) { const s = S0 + i * DS; if (s > sharp[0] && s < sharp[1]) T.gr[i] = raw[i]; }
    T.y[0] = road.y0 || 0; T.x[0] = road.x0 || 0; T.z[0] = road.z0 || 0; T.th[0] = road.th0 || 0; for (let i = 1; i < N; i++) {
      T.th[i] = T.th[i - 1] + (T.kap[i] + T.kap[i - 1]) / 2 * DS; const a = Math.atan(T.gr[i]), c = Math.cos(a);
      T.x[i] = T.x[i - 1] + Math.sin(T.th[i]) * c * DS; T.z[i] = T.z[i - 1] - Math.cos(T.th[i]) * c * DS; T.y[i] = T.y[i - 1] + Math.sin(a) * DS;
    }
    for (let i = 0; i < N; i++) T.bank[i] = clamp(T.kap[i] * 11, -0.09, 0.09) * (road.banking ? keyed(road.banking, S0 + i * DS) : 1);
    this.#blur(T.bank, 5); this.#blur(T.hw, 8);
    this.tmp = {}; this.fly = road.jump ? Course.flight(this, road.jump) : null;
  }
  #blur(a, r) {
    const n = a.length;
    for (let pass = 0; pass < 2; pass++) { const b = a.slice(); let sum = 0; for (let i = -r; i <= r; i++) sum += b[clamp(i, 0, n - 1)]; for (let i = 0; i < n; i++) { a[i] = sum / (2 * r + 1); sum += b[Math.min(i + r + 1, n - 1)] - b[Math.max(i - r, 0)]; } }
  }
  /** The flight is one parabola from the lip to the landing, so every car makes it whatever its speed. */
  static flight(c, { lip, touch, rise }) {
    const y0 = c.y(lip), L = touch - lip, k = (rise * L - (c.y(touch) - y0)) / (L * L);
    return { lip, touch, h: (s) => { const d = s - lip; return y0 + rise * d - k * d * d; }, slope: (s) => rise - 2 * k * (s - lip) };
  }
  /** The same road from the other end. road: its data in the new metres (see backwards() below). A metre s becomes turn - s. */
  get turn() { return this.S0 * 2 + this.length; }
  reversed(road) {
    const c = Object.create(Course.prototype), T = {}; c.road = road; c.S0 = this.S0; c.N = this.N; c.length = this.length; c.tmp = {}; for (const k of COLUMNS) T[k] = this.T[k].slice().reverse();
    for (let i = 0; i < c.N; i++) { T.kap[i] *= -1; T.gr[i] *= -1; T.bank[i] *= -1; T.th[i] += Math.PI; } [T.exL, T.exR] = [T.exR, T.exL]; c.T = T; c.fly = road.jump ? Course.flight(c, road.jump) : null; return c;
  }
  inAir(s) { return this.fly !== null && s > this.fly.lip && s < this.fly.touch; }

  /** One column of the table at a metre, blended. */
  value(a, s) { const f = clamp((s - this.S0) / DS, 0, this.N - 1.001), i = f | 0; return a[i] + (a[i + 1] - a[i]) * (f - i); }
  hw(s) { return this.value(this.T.hw, s); }
  y(s) { return this.value(this.T.y, s); }
  th(s) { return this.value(this.T.th, s); }
  kap(s) { return this.T.kap[clamp((s - this.S0) / DS, 0, this.N - 1) | 0]; }
  /** Where the outer wall stands on one side (a short cut pushes it out). */
  edge(s, side) { return this.hw(s) + this.value(side > 0 ? this.T.exR : this.T.exL, s); }
  /** One row of the table, blended, written into o. */
  row(s, o) { const f = clamp((s - this.S0) / DS, 0, this.N - 1.001), i = f | 0, t = f - i, T = this.T; for (let n = 0; n < COLUMNS.length; n++) { const k = COLUMNS[n], a = T[k]; o[k] = a[i] + (a[i + 1] - a[i]) * t; } return o; }

  /** World place of a point beside or above the road. Also writes the axes right, up and forward when asked for. */
  place(s, lat, h, out, R, U, F) {
    const r = this.row(s, this.tmp), st = Math.sin(r.th), ct = Math.cos(r.th), p = Math.atan(r.gr), cp = Math.cos(p), sp = Math.sin(p), cb = Math.cos(r.bank), sb = Math.sin(r.bank);
    const fx = st * cp, fy = sp, fz = -ct * cp, rx = ct * cb, ry = -sb, rz = st * cb, ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    out.set(r.x + rx * lat + ux * h, r.y + ry * lat + uy * h, r.z + rz * lat + uz * h); if (R) { R.set(rx, ry, rz); U.set(ux, uy, uz); F.set(fx, fy, fz); } return out;
  }
  /** The free stretch between two walls where a car at this place can be: o.lo and o.hi, and o.cut when it is inside a short cut. */
  lane(s, lat, o) {
    const hw = this.hw(s); o.lo = -this.edge(s, -1); o.hi = this.edge(s, 1); o.cut = null;
    for (const c of this.road.cuts || []) if (s > c.from && s < c.to) {
      const inside = lat * c.side > hw + c.gap / 2; if (inside) o.cut = c;
      if (c.side > 0) { if (inside) o.lo = hw + c.gap; else o.hi = hw; } else if (inside) o.hi = -hw - c.gap; else o.lo = -hw;
    }
    return o;
  }
  /** Distance from a point to the middle of the road, looking at rows between s - reach and s + reach. */
  clear(x, z, s, reach = 260) {
    const T = this.T, i0 = Math.max(0, ((s - reach - this.S0) / DS) | 0), i1 = Math.min(this.N - 1, ((s + reach - this.S0) / DS) | 0); let m = 1e9;
    for (let i = i0; i <= i1; i += 4) { const d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (d < m) m = d; } return Math.sqrt(m);
  }
  /** Axes that belong to one spot of the road: a = forward from there, b = to the right. */
  axes(s) { const r = this.row(s, {}), sn = Math.sin(r.th), cs = Math.cos(r.th); return { x: r.x, z: r.z, sin: sn, cos: cs, th: r.th, at: (a, b) => [r.x + sn * a + cs * b, r.z - cs * a + sn * b] }; }
}

/** A road file's numbers for driving it the other way round. road: the original. own: what is different, in the NEW metres: at least id, start, finish, loop and light; usually pace, sectors, jump, show, seed.
 *  The shape (bends, slopes, widths) stays that of forward; hand in a changed forward road when the way back needs other slopes (a jump that only works one way). */
export function backwards(road, own) {
  const t = road.from * 2 + Math.ceil((road.to - road.from) / DS) * DS, line = (K) => K?.map(([s, v]) => [t - s, v]).reverse();
  return { ...road, forward: road, jump: null, bends: road.bends.map(([a, b, k]) => [t - b, t - a, -k]).reverse(), pools: road.pools?.map(([s, lat, l, w]) => [t - s, -lat, l, w]), cuts: road.cuts?.map((c) => ({ ...c, from: t - c.to, to: t - c.from, side: -c.side })), pace: line(road.pace), facing: line(road.facing), sectors: road.sectors.map((s) => t - s).reverse(),
    asphalt: road.asphalt.map(([a, b]) => [t - b, t - a]).reverse(), sides: road.sides.map((r) => ({ ...r, from: t - r.to, to: t - r.from, side: r.side ? -r.side : undefined })), boards: road.boards?.map(([a, b, sd, h]) => [t - b, t - a, -sd, h]).reverse(), studsTo: 1e6, windows: [t - road.windows[1], t - road.windows[0]], base: { from: t - (road.base?.to ?? 1e9), to: t - (road.base?.from ?? -1e9) }, ...own };
}
