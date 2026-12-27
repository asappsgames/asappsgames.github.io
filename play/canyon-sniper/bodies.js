// Heavy things that fall. Two ways: a film that was simulated once and always looks the same (the big finishes), and a small rigid body against the height of the ground (everything the player cuts loose).
import * as THREE from 'three';
import { clamp } from './core.js';
import { DUST, SMOKE } from './fx.js';

/** opens a film made by dev/canyon-sniper/wreck.py or fall.py: every body's place and turn, some twenty times a second. home(b): where body b belongs, for the list of hard landings */
export function openFilm(pack, home) {
  const { frames: F, fps } = pack.js, n = pack.js.bodies ?? pack.js.cars + pack.js.order.length, B = pack.data.film.a, half = B.length / 2,
    D = new Int16Array(half);
  for (let c = 0; c < n * 7; c++) for (let f = 0, v = 0; f < F; f++) {
    const i = c * F + f;
    v = (v + (B[i] | (B[half + i] << 8))) & 65535;
    D[i] = v;
  }
  const hits = [];
  for (let b = 0; b < n; b++) {
    // a landing is a fall that is suddenly over
    const y = b * 7 * F + F, x = b * 7 * F;
    let last = -99;
    for (let f = 4; f < F - 3; f++) {
      const v0 = (D[y + f] - D[y + f - 3]) / 50 * fps / 3, v1 = (D[y + f + 3] - D[y + f]) / 50 * fps / 3;
      if (v0 < -16 && v1 - v0 > 15 && f - last > 14) {
        last = f;
        const c = home(b);
        hits.push({
          t: f / fps, x: D[x + f] / 50 + c[0], y: D[y + f] / 50 + c[1], z: D[x + 2 * F + f] / 50 + c[2], v: v1 - v0, body: b
        });
      }
    }
  }
  hits.sort((a, b) => a.t - b.t);
  return { hits, bodies: n, end: (F - 1) / fps, js: pack.js, get(b, t, p, q) {
    const x = clamp(t * fps, 0, F - 1.001), i = x | 0, f = x - i, o = b * 7 * F + i, g = (c) => {
      const a = D[o + c * F];
      return a + (D[o + c * F + 1] - a) * f;
    };
    p.set(g(0) / 50, g(1) / 50, g(2) / 50);
    q.set(g(3), g(4), g(5), g(6)).normalize();
  }, };
}

/** steps one falling box. b: { p, v, q, w, rest, smoke, late }, half: half size, up: how far its own origin lies under its middle */
export function createTumbler(G) {
  const { fx, R } = G, V4 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), N = new THREE.Vector3(), RV = new THREE.Vector3(),
    PV = new THREE.Vector3(), JV = new THREE.Vector3(), corner = new THREE.Vector3();
  return function tumble(b, half, dt, { hot = false, inertia = 62, heavy = 1 } = {}) {
    if (b.rest > 1.5) return 0;
    const ground = G.place.ground, h = dt / 2;
    let hard = 0;
    for (let s = 0; s < 2; s++) {
      b.v.y -= 9.81 * h;
      b.p.addScaledVector(b.v, h);
      const w = b.w.length();
      if (w > 1e-4) b.q.premultiply(Q1.setFromAxisAngle(V4.copy(b.w).multiplyScalar(1 / w), w * h)).normalize();
      for (let i = 0; i < 12; i++) {
        corner.set(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, half.z * (Math.floor(i / 4) - 1));
        RV.copy(corner).applyQuaternion(b.q);
        const x = b.p.x + RV.x, y = b.p.y + RV.y, z = b.p.z + RV.z, dy = ground(x, z) - y;
        if (dy <= 0 || dy > 30) continue;
        N.set(ground(x - 5, z) - ground(x + 5, z), 10, ground(x, z - 5) - ground(x, z + 5)).normalize();
        PV.crossVectors(b.w, RV).add(b.v);
        const vn = PV.dot(N);
        b.p.addScaledVector(N, Math.min(dy * N.y, 1.2) * 0.4);
        if (vn >= 0) continue;
        hard = Math.max(hard, -vn);
        JV.copy(N).multiplyScalar(-vn * 1.22);
        PV.addScaledVector(N, -vn);
        const vt = PV.length();
        if (vt > 0.01) JV.addScaledVector(PV, -Math.min(0.5 * -vn * 1.22 + 0.02, vt * 0.35) / vt);
        b.v.addScaledVector(JV, 0.34);
        JV.crossVectors(RV, V4.copy(JV));
        b.w.addScaledVector(JV, 0.34 / inertia);
      }
      b.w.multiplyScalar(Math.exp(-0.25 * h));
      if (b.w.length() > 5) b.w.setLength(5);
    }
    const g = ground(b.p.x, b.p.z);
    b.rest = b.v.length() < 1.6 ? (b.rest || 0) + dt : 0;
    b.smoke = (b.smoke || 0) - dt;
    b.late = (b.late || 0) - dt;
    if (hard > 8 && b.late <= 0) {
      b.late = 0.35;
      fx.dust(b.p.x, g, b.p.z, 6, (4 + hard * 0.12) * heavy);
      for (let i = 0; i < 12; i++) fx.spark(
        b.p.x + (R() - 0.5) * 14 * heavy, b.p.y - 3, b.p.z + (R() - 0.5) * 14 * heavy, b.v.x * 0.6 + (R() - 0.5) * 24, 6 + R() * 14,
        b.v.z * 0.6 + (R() - 0.5) * 24, 0.8 + R(), 0.12
      );
      for (let i = 0; i < 6; i++) fx.scrap(
        i < 3 ? i : 4, b.p.x, b.p.y, b.p.z, b.v.x * 0.5 + (R() - 0.5) * 18, 6 + R() * 12, b.v.z * 0.5 + (R() - 0.5) * 18, 0.6 + R() * 1.3, 8
      );
      if (hard > 26) G.thud('crash', b.p, 0.5, 0.8 + R() * 0.3);
    }
    if (b.smoke <= 0 && !b.rest) {
      b.smoke = 0.09;
      fx.blow(b.p.x, b.p.y, b.p.z, b.v.x * 0.3, b.v.y * 0.3 + 2, b.v.z * 0.3, 2.6 * heavy, 5.5, 3.2, SMOKE, { heat: hot ? 0.7 : 0.1, rise: 3 });
      if (b.v.length() > 10 && b.p.y - g < 9) fx.blow(b.p.x, b.p.y - 4, b.p.z, b.v.x * 0.35, 2, b.v.z * 0.35, 4.5, 6.5, 3.4, DUST, { heat: -0.8, alpha: 0.8 });
    }
    return hard;
  };
}
/** a fresh falling body from a machine that is still in one piece */
export const loosen = (p, v, q, w) => ({ p: p.clone(), v: v.clone(), q: q.clone(), w: w.clone(), rest: 0, smoke: 0, late: 0 });
