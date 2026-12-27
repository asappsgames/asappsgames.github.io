// The moment at the line: whoever is first drives into it between cannons that fire one pair after the other, sparks and paper in the colours of his car.
// One draw, made with the game (so that no program is translated at the line), seen only for these seconds. Everything is worked out from the number of the piece and the time since its cannon fired.
import * as THREE from 'three';
import { material } from './place.js';
import { PAPER_FS } from './podium.js';
import { V3, clamp } from './util.js';

const PAIRS = 11, FIRST = 9, APART = 15, EARLY = 46, MANY = 1100, P = new V3(), R = new V3(), U = new V3(), F = new V3();
const VS = /* glsl */`uniform vec4 uAt[${PAIRS}]; uniform vec3 uRt[${PAIRS}], uPaper[6]; uniform float uWide; out vec3 vC; out float vF; void main() {
  float i = float(gl_InstanceID), a = h11(i * 1.71 + .3), b = h11(i * 2.33 + 9.1), c = h11(i * 3.17 + 4.7), d = h11(i * 5.39 + 2.2), e = h11(i * 7.7 + .9); int n = int(mod(i, float(${PAIRS})));
  vec4 O = uAt[n]; vec3 X = uRt[n], Z = vec3(-X.z, 0., X.x) * -1.; float t = O.w - a * .16, sd = b < .5 ? -1. : 1., k = 1.9, on = step(0., t); t = max(t, 0.); float g = (1. - exp(-k * t)) / k;
  vec3 v = X * (-sd * (1. + uWide * 2.6 * d)) + Z * (2. + 12. * e) + vec3(0., 5. + 9. * c, 0.), q = O.xyz + X * sd * uWide + vec3(0., .6, 0.) + v * g; q.y -= 2.3 / k * (t - g) * 1.6;
  q += X * sin(t * 2.1 + a * 6.28) * .30 + Z * cos(t * 1.7 + b * 6.28) * .26; on *= smoothstep(O.y + .02, O.y + .12, q.y); float w = t * (4. + 7. * c) + a * 6.28, y = t * (1.4 + 2.6 * d) + b * 6.28; vec3 A = vec3(cos(y), 0., sin(y)), B = vec3(-sin(y) * sin(w), cos(w), cos(y) * sin(w)); vec2 s = position.xy * vec2(.115, .068) * (.75 + .8 * a) * on;
  vec3 W = q + A * s.x + B * s.y; vF = .30 + .70 * abs(dot(cross(A, B), normalize(uCam - W))); vC = uPaper[int(h11(i * 9.13 + 1.) * 6.)]; vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.); }`;

export class Finish {
  constructor(world, light, effects) {
    const v = (value) => ({ value }), q = new THREE.PlaneGeometry(2, 2), g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; for (const k in q.attributes) g.setAttribute(k, q.attributes[k]); g.instanceCount = MANY; this.world = world; this.effects = effects;
    this.u = { uAt: v(Array.from({ length: PAIRS }, () => new THREE.Vector4(0, -99, 0, -1))), uRt: v(Array.from({ length: PAIRS }, () => new V3(1, 0, 0))), uPaper: v(Array.from({ length: 6 }, () => new V3())), uWide: v(8) }; this.m = material(light, VS, PAPER_FS, this.u, { side: THREE.DoubleSide }); this.mesh = world.put(g, this.m, 3, false); this.mesh.visible = false; this.on = false;
  }
  /** The car has crossed the line as the first. */
  open(place, hero) {
    const { u } = this, c = place.course, f = place.road.finish, a = hero.u.uPaint.value, b = hero.u.uPaint2.value, L = u.uPaper.value, most = Math.max(a.x, a.y, a.z, 0.02), vivid = (o, x, k) => o.set(x.x * k + 0.02, x.y * k + 0.02, x.z * k + 0.02); this.c = c; this.at = f; this.on = this.mesh.visible = true; u.uWide.value = clamp(c.hw(f + 20) - 0.8, 4, 9.4);
    vivid(L[0], a, 0.9 / most); vivid(L[1], a, 0.6 / most); vivid(L[2], b, 0.8 / Math.max(b.x, b.y, b.z, 0.02)); L[3].set(0.95, 0.90, 0.80); L[4].set(1.0, 0.58, 0.10); L[5].set(1.0, 0.72, 0.28);
    for (let i = 0; i < PAIRS; i++) { c.place(f + FIRST + i * APART, 0, 0, P, R, U, F); u.uAt.value[i].set(P.x, P.y, P.z, -1); u.uRt.value[i].copy(R).setY(0).normalize(); }
  }
  /** h: seconds of the game (slow in slow motion). s: metre of the car. */
  update(h, s) {
    if (!this.on) return; const { u, effects } = this, A = u.uAt.value; let live = 0; for (let i = 0; i < PAIRS; i++) {
      const a = A[i], at = this.at + FIRST + i * APART; if (a.w >= 0) a.w += h; else if (s > at - EARLY) { a.w = Math.max(0.0001, (s - at + EARLY) / 75); /* the first ones went off while the car was still under the gate */ for (const sd of [-1, 1]) this.#burst(at, sd * u.uWide.value, sd, effects); } if (a.w >= 0 && a.w < 0.16) for (const sd of [-1, 1]) { const k = 1 - a.w / 0.16, X = u.uRt.value[i], w = sd * u.uWide.value; effects.flare(a.x + X.x * w, a.y + 0.9, a.z + X.z * w, 0.7 + 1.5 * (1 - k), 2.6 * k, 1.7 * k, 0.8 * k); } if (a.w < 9) live++; }
    if (!live) this.close();
  }
  #burst(s, lat, sd, E) { const { fx } = E; this.c.place(s, lat, 0.7, P, R, U, F); for (let i = 0; i < 20; i++) { const a = fx() * fx() * 9; E.spark(P.x, P.y, P.z, -R.x * sd * a + F.x * (4 + fx() * 14), 7 + fx() * 11, -R.z * sd * a + F.z * (4 + fx() * 14), 0.7 + fx() * 0.9, P.y - 0.7, 0.020 + fx() * 0.022); } }
  close() { this.on = this.mesh.visible = false; for (const a of this.u.uAt.value) a.w = -1; }
  dispose() { this.world.take(this.mesh); this.g.dispose(); this.m.dispose(); }
}
