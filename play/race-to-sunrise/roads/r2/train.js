// The armoured train: where it runs, its fire, its smoke. It has a line beside the road (plan.js, trackLat) and one across the gorge, under the hole in the viaduct.
import { V3, clamp, lerp, sstep, keyed, damp } from '../../util.js';
import { trackLat } from './land.js';

export const SET = [['engine', 12], ['tender', 31.5], ['armour', 48.5], ['tank', 67.5], ['armour', 86.5], ['armour', 105.5], ['tank', 124.5], ['armour', 143.5], ['guard', 162]], LENGTH = 171;      // kind, metres from the front of the engine to its middle
const BESIDE = [[38, -330], [270, -60], [430, 85], [620, 145], [780, 178], [960, 205], [1100, 222]], FAREWELL = [[4900, -240], [5300, -60], [5700, 40], [6060, 78]], C = { s: 3123, turn: -0.74, deck: -25 };

/** The line across the gorge: a point below the hole in the viaduct, height of the rails, heading. */
export const crossing = (course, AT) => { const r = course.row(C.s, {}); return { x: r.x, z: r.z, y: course.y(AT.lip - 60) + C.deck, th: r.th + C.turn }; };

export class Train {
  /** kits: Kits of the place; items were added by life.js */
  constructor(place, air, AT, kits, set = SET) { this.place = place; this.air = air; this.AT = AT; this.set = set; this.K = set.map(([kind], i) => { const K = kits[kind]; return K ? { K, i: set.slice(0, i).filter((x) => x[0] === kind).length } : null; }); this.line = crossing(place.plain, AT); this.head = -250; this.v = 30; this.roll = 0; this.was = 38; this.p = new V3(); this.smoke = 0; this.row = {}; this.at = new V3(); this.fw = new V3(); }
  /** Place and heading of a point on the line across the gorge, u metres past the crossing. */
  cross(u, o) { const { x, z, y, th } = this.line; return o.set(x + Math.sin(th) * u, y, z - Math.cos(th) * u); }

  /** Returns what the shaders need: where along the road its light falls. s: metre of the car. */
  update(t, h, s, out) {
    const { AT, place: { plain: course } } = this, eye = this.place.light.U.uCam.value, racing = s > 40, screen = this.place.light.R.uScreen.value, tall = screen.y > screen.x ? 45 : 0; let mode = 'side', head = this.head; if (s < this.was - 200 && s < 60) { this.head = head = -330; } const vs = h > 0 ? clamp((s - this.was) / h, 0, 120) : 0; this.was = s; out.set(0, 0, 0, 0);
    if (s < 1900) { if (!racing) { this.v = damp(this.v, 30, 1, h); if (head > AT.narrows + LENGTH + 40) head = -420; } else { const D = s + keyed(BESIDE, s) + tall * sstep(300, 520, s); if (head > s + 420 && head > AT.narrows + LENGTH) head = s - 330; this.v = damp(this.v, clamp(vs + (D - head) * 0.55, 14, 118), 3, h); } head += this.v * h; }
    else if (s < 3900) { mode = 'cross'; const goal = 96 + (s - C.s) * 0.72; this.v = 55; head = goal; } else if (s < 4890) { mode = 'cross'; head = (s - 4050) * 1.15 - 420; this.v = 40; } else { mode = 'side'; head = s + keyed(FAREWELL, s) + tall * 0.6 + (s > AT.finish ? Math.min(60, (s - AT.finish) * 0.05) : 0); this.v = damp(this.v, vs, 2, h); }
    const jump = Math.abs(head - this.head) > 60; this.roll = (this.roll + (head - this.head)) % 4000; if (jump) this.smoke = -0.2; this.head = head; let from = 1e9, to = -1e9, lat = 0;
    for (let i = 0; i < SET.length; i++) {
      const k = this.K[i]; if (!k) continue; const q = k.K.items[k.i], u = head - SET[i][1];
      if (mode === 'side') { const inside = s < 1900 ? u < AT.narrows + 14 && u > -416 : true, lt = trackLat(u, AT), l2 = trackLat(u + 4, AT); if (!inside || lt === null) { q.y = -900; } else { const r = course.row(u, this.row), x = r.x + Math.cos(r.th) * lt, z = r.z + Math.sin(r.th) * lt, low = sstep(30, 110, Math.abs(lt)); q.x = x; q.z = z; q.y = r.y * (1 - 0.6 * low) - 1.04 * low + 0.27; q.yaw = r.th + Math.atan2((l2 - lt), 4 * (1 - r.kap * lt)); q.base = r.y; q.dir = 0; from = Math.min(from, u - 9); to = Math.max(to, u + (i ? 9 : 12)); lat = lt; } }
      else { this.cross(u, this.p); q.x = this.p.x; q.y = this.p.y; q.z = this.p.z; q.yaw = this.line.th; q.base = this.p.y; q.lat = 999; q.dir = 0; if (Math.abs(u) > 640) q.y = -900; }
      q.s = s + (Math.hypot(q.x - eye.x, q.z - eye.z) > 240 ? 400 : i * 0.1); k.K.write?.(k.i); if (!i) { this.at.set(q.x, q.y, q.z); this.fw.set(Math.sin(q.yaw), 0, -Math.cos(q.yaw)); this.shown = q.y > -800; }
    }
    if (to > from) out.set(from, to, trackLat(clamp(s, from, to), AT) ?? lat, 1);
    // smoke that rolls back over the wagons: lit from below by the fire, from the side by the first sun
    if (this.shown && Math.hypot(this.at.x - place_(this.place).x, this.at.z - place_(this.place).z) < 900) this.steam(h);
    return mode;
  }
  steam(h) {
    const { air, at, fw, place } = this, U = place.light.U, sun = place.canyon.fire, { fx } = air; this.smoke += h * (U.uFine.value > 0.5 ? 13 : 8); while (this.smoke > 1) { this.smoke -= 1; const b = (fx() < 0.5 ? -8.2 : -6.9), A = (U.uAmb.value.x + U.uAmb.value.y + U.uAmb.value.z) / 3, k = 0.30 + 0.25 * fx(), v = this.v; air.puff(at.x - fw.x * b, at.y + 5.6, at.z - fw.z * b, fw.x * v * 0.55 + (fx() - 0.5) * 2, 5 + fx() * 3, fw.z * v * 0.55 + (fx() - 0.5) * 2, 3.4 + fx() * 1.6, 0.8, 7.5 + fx() * 3.5, k * (0.70 + A * 1.2) + sun.x * 0.16, k * (0.34 + A * 1.1) + sun.y * 0.16, k * (0.20 + A * 1.3) + sun.z * 0.17, 0.62, -999, 1.2, 1.5); }
  }
}
const place_ = (p) => p.light.U.uCam.value;
