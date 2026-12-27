// The opening of a road: a flight over its most beautiful place, up into a cloud, and out of it down to the grid behind the car.
// The two places lie kilometres and hours apart. What hides that is the cloud (uVeil in picture.js): while it covers everything the camera changes its place, and the light goes back from the morning to the night.
// openings.js says for each road what is seen. No pictures in here, only numbers: camera.js lets the camera go from eye and aim to its place behind the car while k goes from 1 to 0.
import { V3, clamp, lerp, sstep } from './util.js';

const OVER = 2.45, DOWN = 1.45, SHORT = 1.2, CLOUD = 0.42, L = [0, 0, 0];

export class Flight {
  constructor() { this.eye = new V3(); this.aim = new V3(); this.on = false; this.k = 0; this.s = 0; this.veil = 0; this.scout = null; }
  /** shot: see openings.js. full: with the flight over the place; otherwise only out of the cloud and down. wide: 0 on a tall phone, 1 on a wide screen. */
  open(course, shot, full, wide = 1) { this.tall = 1 - wide; this.course = course; this.shot = shot; this.full = full; this.t = 0; this.on = true; this.up = full ? OVER : 0; this.total = this.up + (full ? DOWN : SHORT); this.there = full; this.jumped = false; this.update(0); }
  close() { this.on = false; this.k = 0; this.veil = 0; }
  #at(q, out) { return this.course.place(q[0], q[1], q[2], out); }
  /** One picture later. Afterwards: eye, aim, fov, k (how much of the camera is the flight's), s (metre of the road below), veil (0..1: how thick the cloud), deep (0..1: how far through it), jumped (true once: the camera has changed its place), rush (speed blur). Returns false when the camera stands behind the car. */
  update(dt) {
    if (this.scout) { const [a, b, fov] = this.scout; this.#at(a, this.eye); this.#at(b, this.aim); this.fov = fov; this.k = 1; this.s = a[0]; this.veil = 0; this.there = true; this.rush = 0; return true; }
    this.t += dt; const { t, up, shot, course } = this, road = course.road, was = this.there; this.there = t < up; this.jumped = was && !this.there; this.veil = this.there ? sstep(up - CLOUD, up - 0.02, t) : 1 - sstep(up, up + CLOUD * 1.1, t); this.deep = clamp((t - up + CLOUD) / (CLOUD * 2.15), 0, 1);
    if (this.there) { // slowly and evenly over the place; at the end the nose goes up into the cloud
      const u = clamp(t / up, 0, 1), e = u + 0.12 * Math.sin(u * Math.PI) * (1 - u), q = (a, b) => { for (let i = 0; i < 3; i++) L[i] = lerp(a[i], b[i], e); return L; }; this.#at(q(shot.eye[0], shot.eye[1]), this.eye); this.s = L[0]; q(shot.aim[0], shot.aim[1]); L[1] += (shot.tall || 0) * this.tall; this.#at(L, this.aim); this.fov = shot.fov; const c = sstep(up - 0.75, up, t); this.eye.y += 16 * c * c; this.aim.y += 26 * c * c; this.k = 1; this.rush = 0;
    } else { // down behind the car: quick at first, then softly into its place
      const u = clamp((t - up) / (this.total - up), 0, 1), k = Math.pow(1 - u, 2.6), [back, high, side = 0] = shot.down || [34, 30]; this.#at([road.start - back + 10 * u, side, high * (1 - 0.35 * u)], this.eye); this.#at([road.start + 26, side * 0.4, lerp(3, 1.2, u)], this.aim); this.fov = 58; this.s = road.start - back; this.k = k; this.rush = 0.55 * Math.sin(Math.min(1, u * 1.6) * Math.PI) * (u < 0.62 ? 1 : 0);
    }
    return t < this.total;
  }
}
