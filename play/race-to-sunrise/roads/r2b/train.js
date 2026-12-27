// The armoured train of r2b: it comes out of the rock beside the end of the slit, takes the lead, and one catches it up on the plain. Nine of its wagons are flat: they are the deck one may drive over (CUT in shape.js).
// The train stands where the metre of the player wants it, so the deck is always under the wheels while he is on it.
import { clamp, lerp, sstep, keyed, damp } from '../../util.js';
import { Train } from '../r2/train.js';
import { AT, CUT, BESIDE } from './shape.js';

const FLATS = 9, GAP = 19.3; export const DECK = 1.30, SET = [['engine', 12], ['tender', 31.5], ...Array.from({ length: FLATS }, (_, i) => ['flat', 47.8 + i * GAP]), ['guard', 47.8 + FLATS * GAP - 0.6]], TAIL = 47.8 + (FLATS - 1) * GAP + 9;   // metres from the front of the engine to the end of the last flat wagon
/** How far the front of the engine is ahead of the player. From 150 m before the passage until 150 m after it the player must have planks under him: from the last wagon to the first. */
const LEAD = [[AT.exit - 90, 60], [AT.exit + 20, 96], [AT.exit + 200, 235], [CUT.from - 235, TAIL + 6], [CUT.from - 150, TAIL - 16], [CUT.to + 152, 54], [CUT.to + 310, -34], [CUT.to + 570, -150], [AT.finish - 420, -60], [AT.finish, 60]];

/** Where the railway runs: metres to the right of the road, or null inside the rock. Beside the passage the deck lies exactly in the lane behind the gap. */
export const LANE = -(BESIDE + CUT.gap + CUT.width / 2);
export const trackLat = (s) => (s < AT.exit - 10 ? null : lerp(lerp(-33, LANE, sstep(AT.exit + 40, CUT.from - 225, s)), -46, sstep(CUT.to + 225, CUT.to + 610, s)));
/** Height of the rails over the road: in a cutting along the passage. */
export const trackDown = (s) => lerp(-0.12, -DECK + 0.02, sstep(CUT.from - 270, CUT.from - 205, s) * (1 - sstep(CUT.to + 205, CUT.to + 270, s)));

export class TrainB extends Train {
  constructor(place, air, _, kits) { super(place, air, { ...AT, lip: AT.lip }, kits, SET); this.head = AT.exit - 400; }
  update(t, h, s, out) {
    const course = this.place.plain, eye = this.place.light.U.uCam.value, vs = h > 0 ? clamp((s - this.was) / h, 0, 120) : 0; this.was = s; out.set(0, 0, 0, 0); this.shown = s > AT.exit - 100; const old = this.head; let from = 1e9, to = -1e9;
    if (this.shown) this.head = s + keyed(LEAD, s) + (s > AT.finish ? Math.min(150, (s - AT.finish) * 0.10) : 0); else this.head = AT.exit - 400; const jump = Math.abs(this.head - old) > 60; this.v = damp(this.v, h > 0 && !jump ? clamp((this.head - old) / h, 0, 110) : vs * 0.7, 3, h); this.roll = (this.roll + (jump ? 0 : this.head - old)) % 4000; if (jump) this.smoke = -0.2;
    for (let i = 0; i < SET.length; i++) {
      const k = this.K[i]; if (!k) continue; const q = k.K.items[k.i], u = this.head - SET[i][1], lt = this.shown ? trackLat(u) : null;
      if (lt === null || u < AT.exit - 4) q.y = -900; else { const r = course.row(u, this.row), l2 = trackLat(u + 4); q.x = r.x + Math.cos(r.th) * lt; q.z = r.z + Math.sin(r.th) * lt; const sway = this.v / 60; q.y = r.y + trackDown(u) + (Math.sin(t * 7.1 + i * 2.3) * 0.016 + Math.sin(t * 3.3 + i) * 0.012) * sway; q.yaw = r.th + Math.atan2(l2 - lt, 4 * (1 - r.kap * lt)) + Math.sin(t * 2.7 + i * 1.9) * 0.0045 * sway; q.base = r.y; q.dir = 0; q.lat = 999; from = Math.min(from, u - 9); to = Math.max(to, u + 9); }
      q.s = s + (Math.hypot(q.x - eye.x, q.z - eye.z) > 240 ? 400 : i * 0.1); k.K.write?.(k.i); if (!i) { this.at.set(q.x, q.y, q.z); this.fw.set(Math.sin(q.yaw), 0, -Math.cos(q.yaw)); if (q.y < -800) this.shown = false; }
    }
    if (to > from) out.set(from, to, trackLat(clamp(s, Math.max(from, AT.exit), to)) ?? LANE, 0.8); if (this.shown) this.steam(h); return 'side';
  }
}
