// The free camera of the photo mode: goes round the car with a finger, comes closer with two. It never leaves the road, never goes into a wall, a car or the ground:
// from the car outwards it looks how far the way is free (reach), stays before that, and opens the lens instead, so that the car keeps its size.
import { V3, clamp, lerp, sstep, damp } from './util.js';

const NEAR = 3.3, FAR = 13, TELE = Math.tan(3.5 * Math.PI / 180), WIDE = Math.tan(39 * Math.PI / 180), D = new V3(), P = new V3(), row = {}, lane = {};

export class PhotoCam {
  constructor(calm) { this.calm = calm; this.shot = { eye: new V3(), aim: new V3(), fov: 40, k: 1 }; this.on = false; this.pivot = new V3(); this.first = new V3(); }
  /** eye, aim, fov: where the camera is now; pivot: the middle of the car. scene: { course, s (metre of the car), hero, others: [cars], blocks(p): true when something else is there }. */
  open(eye, aim, fov, pivot, scene) {
    this.on = true; this.scene = scene; this.pivot.copy(pivot); this.first.copy(aim); this.t = 0; D.subVectors(eye, pivot); this.dist = this.far = clamp(D.length(), NEAR, FAR); this.az = this.azTo = Math.atan2(D.x, D.z); this.el = this.elTo = Math.asin(clamp(D.y / Math.max(D.length(), 0.1), -0.2, 1)); this.tan = this.tanTo = Math.tan(fov * Math.PI / 360); this.real = D.length(); this.s = scene.s; this.update(0);
  }
  close() { this.on = false; this.scene = null; }
  /** Pixels, like a finger that takes hold of the picture. size: the shorter side of the screen in pixels. */
  move(dx, dy, size) { const k = 1 / (0.30 * size); this.azTo -= dx * k; this.elTo = clamp(this.elTo + dy * k, -0.05, 1.35); }
  /** The middle becomes k times as large: first by going there, then with the lens. */
  zoom(k) { if (!(k > 0)) return; const d = clamp(this.far / k, NEAR, FAR); this.tanTo = clamp(this.tanTo / (k * d / this.far), TELE, WIDE); this.far = d; }
  /** How far the way is free from the car in a direction, at most `most` metres. */
  reach(dir, most) {
    const { course, hero, others, blocks } = this.scene, up = hero.shape, inside = (q, long, broad, high) => { const x = P.x - q.at.x, z = P.z - q.at.z, l = Math.hypot(q.fw.x, q.fw.z) || 1, a = (x * q.fw.x + z * q.fw.z) / l, b = (x * -q.fw.z + z * q.fw.x) / l; return Math.abs(a) < long && Math.abs(b) < broad && P.y > q.at.y - 0.3 && P.y < q.at.y + high; }; let s = this.scene.s, out = false, last = 0;                    // 0: there is not even room beside the car
    for (let d = 0.4; d <= most; d += 0.2) {
      P.copy(this.pivot).addScaledVector(dir, d); if (!out) { if (inside(hero, up.long / 2 + 0.45, up.broad / 2 + 0.4, up.top + 0.3)) continue; out = true; }
      let r, lat = 0; for (let i = 0; i < 2; i++) { r = course.row(s, row); const x = P.x - r.x, z = P.z - r.z; s += x * Math.sin(r.th) - z * Math.cos(r.th); } r = course.row(s, row); lat = (P.x - r.x) * Math.cos(r.th) + (P.z - r.z) * Math.sin(r.th); this.s = s;
      const air = course.inAir(s), L = course.lane(s, lat, lane); if (air ? Math.abs(lat) > course.hw(s) + 4 : lat < L.lo + 0.35 || lat > L.hi - 0.35 || P.y < r.y - lat * Math.sin(r.bank) + 0.24) break; const t = course.road.light.tunnel; if (t && s > t[0] && s < t[1] && P.y > r.y + 5) break;
      if (others.some((q) => q.at && q.fw && inside(q, 2.75, 1.45, 1.6)) || blocks?.(P)) break; last = d;
    }
    return last;
  }
  update(dt) {
    const k = this.calm ? 1 : 1 - Math.exp(-16 * dt), { shot } = this; this.t += dt; this.az += (this.azTo - this.az) * k; this.el += (this.elTo - this.el) * k; this.tan += (this.tanTo - this.tan) * k; this.dist += (this.far - this.dist) * k;
    const c = Math.cos(this.el); D.set(Math.sin(this.az) * c, Math.sin(this.el), Math.cos(this.az) * c); let free = this.reach(D, this.dist + 0.3), up = 0; while (!free && up < 1.4 - this.el) { up += 0.12; const e = this.el + up, q = Math.cos(e); D.set(Math.sin(this.az) * q, Math.sin(e), Math.cos(this.az) * q); free = this.reach(D, this.dist + 0.3); }                   // no room on this side: over the roof
    const goal = Math.max(1.6, Math.min(this.dist, free - 0.05)); this.real = goal < this.real ? goal : damp(this.real, goal, 9, dt || 1); shot.eye.copy(this.pivot).addScaledVector(D, this.real);
    const m = this.calm ? 1 : sstep(0, 0.6, this.t); shot.aim.copy(this.first).lerp(this.pivot, m); shot.fov = Math.atan(clamp(this.tan * lerp(1, this.dist / this.real, m), TELE, 1.05)) * 360 / Math.PI;
  }
}
