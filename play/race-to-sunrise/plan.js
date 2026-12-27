// What stands where along one road. A road file fills it (see roads/harbour.js); the game turns the lists into draw calls and light.
//   list     kind -> things (kits.js), kinds are the names of the bodies in the road's props file, plus 'sign'
//   lights   every lamp, sign and shop window: { s, lat, h, col, k (strength), len, tall, row: 0 left wall, 1 right wall, 2 over the road }. They light the asphalt and run over the paint.
//   halos    soft glows in the wet air; wires; steam covers
import { V3, clamp, rng } from './util.js';

export class Plan {
  constructor(course, seed) { this.course = course; this.r = rng(seed); this.list = {}; this.lights = []; this.halos = []; this.wires = []; this.steam = []; this.put = []; this.p = new V3(); }
  pick(a) { return a[Math.floor(this.r() * a.length) % a.length]; }
  between(a, b) { return a + (b - a) * this.r(); }
  add(kind, o) { const q = { yaw: 0, sx: 1, sy: 1, sz: 1, seed: this.r(), s: null, lat: 0, dir: 1, street: 0, ...o }; (this.list[kind] ||= []).push(q); return q; }
  /** Something that stands beside or over the road, turned with it. */
  on(kind, s, lat, h, o = {}) {
    const c = this.course, a = c.row(s, {}), lim = Math.max(a.hw + 6, 0); c.place(s, clamp(lat, -lim, lim), 0, this.p); const base = this.p.y;
    return this.add(kind, { x: a.x + Math.cos(a.th) * lat, y: base + h, z: a.z + Math.sin(a.th) * lat, base, s, lat, street: 1, ...o, yaw: a.th + (o.yaw || 0) });
  }
  light(s, lat, h, col, k, len, tall, row = lat < 0 ? 0 : 1) { this.lights.push({ s, lat, h, col, k, len, tall, row }); }
  halo(s, lat, h, col, size, k) { this.halos.push({ s, lat, h, col, size, k }); }
  /** A wire between two points of the road [s, lat, h], hanging through by sag metres. Returns the points on it. */
  wire(a, b, sag, r, col, parts = 5) {
    const at = (t) => { const s = a[0] + (b[0] - a[0]) * t, lat = a[1] + (b[1] - a[1]) * t, h = a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t), q = this.course.place(s, lat, 0, new V3()); return { s, lat, h, p: [q.x, q.y + h, q.z], base: q.y }; }, pts = []; for (let i = 0; i <= parts; i++) pts.push(at(i / parts));
    for (let i = 0; i < parts; i++) this.wires.push({ s: pts[i].s, a: pts[i].p, b: pts[i + 1].p, r, base: pts[i].base, col }); return at;
  }
  /** The road is driven the other way: the same things at the same places, but metres and sides are counted from the other end. (The things themselves: kits.js.) */
  turnRound(t) { for (const L of this.lights) { L.s = t - L.s; L.lat = -L.lat; if (L.row < 2) L.row = 1 - L.row; } for (const w of this.wires) w.s = t - w.s; this.steam = this.steam.map(([s, lat, up]) => [t - s, -lat, up]); }
  /** Room for a house of size q at x, z? */
  fits(x, z, q) { for (const o of this.put) if ((o[0] - x) ** 2 + (o[1] - z) ** 2 < ((o[2] + q) * 0.62) ** 2) return false; return true; }
  claim(x, z, q) { this.put.push([x, z, q]); }
}
