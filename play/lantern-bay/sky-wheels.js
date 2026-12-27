// Wind wheels: large ones with cloth sails on mills, tower and crane, small pinwheels on sticks. The wind always turns them a little; light is wind to the small ones: a beam that passes close
// makes them fly round and throw sparks. The gust of the finish takes them all.
import { FLARE, MOTE } from './fx.js';
import { ROTORS, VANES } from './sky-plan.js';
import { TAU, damp, random } from './tools.js';

export function makeWheels(api, near) {
  const { THREE, prop, bay, fx, look, hear, materials: { wood } } = api, big = prop('rotor', wood, 8), small = prop('vane', wood, 24), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), rnd = random(12), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1); let wheels = [], quiet = 0;                       // quiet: seconds until a wheel may be heard again
  const add = (out, table, model, x, z, turn, size, wait) => { for (const [a, b, c, yaw, k] of table[model] || []) { const co = Math.cos(turn), si = Math.sin(turn); out.push({ x: x + (a * co + c * si) * size, y: b * size, z: z + (c * co - a * si) * size, yaw: turn + yaw, size: k * size, wait }); } };
  return {
    arrange(level) {
      const r = random((level.seed || 1) * 17 + 5), a = [], b = []; for (const [m, x, z, turn, size = 1] of bay.lay.plan.still) { add(a, ROTORS, m, x, z, turn, size, null); add(b, VANES, m, x, z, turn, size, null); } for (const e of bay.extras) { add(a, ROTORS, e.model, e.x, e.z, e.turn, e.size, e); add(b, VANES, e.model, e.x, e.z, e.turn, e.size, e); }
      wheels = [...a.slice(0, 8).map((w, i) => ({ ...w, mesh: big, i, idle: 0.42 + 0.25 * r(), most: 2.6 })), ...b.slice(0, 24).map((w, i) => ({ ...w, mesh: small, i, idle: 0.9 + 0.9 * r(), most: 15 }))]; for (const w of wheels) { w.angle = r() * TAU; w.speed = w.idle; w.lit = 0; } big.count = Math.min(8, a.length); small.count = Math.min(24, b.length);
    },
    /** gust(x, z): 0..1, how hard the wind of the finish blows here. sunk(e): how far a loose piece is still under the clouds. */
    move(t, dt, gust, sunk) {
      quiet -= dt; for (const w of wheels) {
        const low = w.wait ? sunk(w.wait) : 0, wind = gust(w.x, w.z), k = w.mesh === small ? near(w.x, w.y, w.z) : 0; const was = w.lit; w.lit = damp(w.lit, k, 5, dt); if (was < 0.4 && w.lit >= 0.4 && quiet < 0 && bay.up === 1) { quiet = 1.5; hear?.play('whirr', { volume: 0.20, rate: 0.94 + 0.16 * rnd(), pan: hear.pan(w.x, w.y, w.z) }); } const want = w.idle * (0.75 + 0.35 * Math.sin(t * 0.37 + w.x)) + w.most * Math.max(k, wind); w.speed = damp(w.speed, want, want > w.speed ? 2.6 : 0.7, dt); w.angle -= w.speed * dt;
        Q.setFromAxisAngle(Y, w.yaw).multiply(Q2.setFromAxisAngle(Z, w.angle)); w.mesh.setMatrixAt(w.i, M.compose(P.set(w.x, w.y - low, w.z), Q, S.setScalar(w.size))); w.mesh.geometry.attributes.aInst.setXY(w.i, 0.30 * w.lit, 2);
        if (w.mesh === small && w.lit > 0.05 && low < 0.1) { const e = w.lit; fx.sprite(w.x, w.y, w.z + 0.15, 0.95 * w.size, look.gold, 0.30 * e, FLARE, (t * 0.4) % 1 * 0.9); for (let n = 0; n < 3; n++) { const a = w.angle * 0.5 + n * 2.09; fx.sprite(w.x + Math.cos(a) * 0.52 * w.size, w.y + Math.sin(a) * 0.52 * w.size, w.z + 0.1, 0.16, look.gold, 1.2 * e, MOTE); } if (rnd() < dt * 5 * e) fx.spark(w.x, w.y, w.z, (rnd() - 0.2) * 1.6, 0.4 + rnd(), rnd() * 0.8, 1.2, 0.08, look.gold, 0.1, 0.8); }
      }
      for (const o of [big, small]) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aInst.needsUpdate = true; }
    },
  };
}
