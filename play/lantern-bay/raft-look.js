// How rafts, ropes and moorings look, for any bay whose model file has `raft`, `raft_stand` and `mooring`. A bay calls makeRaftLook(api) in its things() and passes on arrange and move.
// The rope says where a raft can go, the glowing rings on the water where it can stop. The state of every raft (place, speed, sway) comes from raft-hand.js, in mirror.raft.
import { FLARE, MOTE, RING, SOFT } from './fx.js';
import { clamp, damp, lerp } from './tools.js';

const MOST = 6, STOPS = 16, BEADS = 150;

/** shines(x, y, z): how strong a beam passes through this point, 0 to 1. */
export function makeRaftLook(api, shines = () => 0) {
  const { THREE, bay, fx, look, sink, prop, many, live, keep, geos, mirrorParts, brassMat: wood } = api, V3 = THREE.Vector3, M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new V3(), S = new V3(), Y = new V3(0, 1, 0), A = new V3();
  const deck = prop('raft', wood, MOST), stand = prop('raft_stand', wood, MOST), post = prop('mooring', wood, STOPS * 2);
  // the rope is a row of small floats of cork; three sides more than enough at this size
  const g = keep(new THREE.IcosahedronGeometry(1, 1)), n = g.attributes.position.count, col = new Uint8Array(n * 4), mt = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { col.set([232, 190, 132, 255], i * 4); mt.set([0, 60, 0, 0], i * 4); }
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mt, 4, true)); g.setAttribute('aInst', live(BEADS, 2)); g.deleteAttribute('uv'); geos.push(g); const beads = many(g, wood, BEADS);
  let ropes = [];

  return {
    /** Called when a puzzle is put on the water. */
    arrange() {
      ropes = bay.lay.rafts.map((rope) => { const a = rope.a.along - 1.5 * rope.a.size, b = rope.b.along + 1.5 * rope.b.size, count = Math.min(Math.floor(BEADS / Math.max(1, bay.lay.rafts.length)), Math.round((b - a) / 0.42)); return { rope, a, b, count, glow: rope.spots.map(() => 0), caught: rope.spots.map(() => 0) }; });
      deck.count = stand.count = ropes.length; post.count = ropes.reduce((s, r) => s + r.rope.spots.length * 2, 0); beads.count = ropes.reduce((s, r) => s + r.count, 0);
    },
    move(t, dt) {
      let p = 0, b = 0;
      ropes.forEach(({ rope, a, b: end, count, glow, caught }, k) => {
        const m = bay.mirrors[rope.mirror], r = m.raft; if (!r) return; const zero = rope.spots[0], yaw = Math.atan2(-rope.uz, rope.ux), down = sink(m), s = m.size, hot = Math.max(r.hover, m.chosen) * 0.32 + (r.held ? 0.18 : 0) + m.touch * 0.12;
        // deck: bobs on the water, leans along the rope when it sets off, rolls a little by itself
        const bob = 0.030 * Math.sin(t * 1.05 + k * 2) + r.dip * 0.5 - down, roll = 0.016 * Math.sin(t * 0.8 + k * 1.7), lean = r.sway + 0.010 * Math.sin(t * 0.63 + k);
        Q.setFromAxisAngle(Y, yaw).multiply(Q2.setFromAxisAngle(A.set(0, 0, 1), -lean)).multiply(Q2.setFromAxisAngle(A.set(1, 0, 0), roll)); M2.compose(P.set(m.x, bob, m.z), Q, S.setScalar(1));
        deck.setMatrixAt(k, M.copy(M2).scale(S.set(s, s, s))); const low = 0.30 * s, high = m.y - 1.76 * s; stand.setMatrixAt(k, M.copy(M2).multiply(T.makeTranslation(0, low, 0)).scale(S.set(s, Math.max(0.02, high - low + 0.05), s)));
        deck.geometry.attributes.aInst.setXY(k, hot * 0.38, 0); stand.geometry.attributes.aInst.setXY(k, hot * 0.3, 0);
        // what stands on the deck rocks with it
        M.copy(M2).multiply(T.makeRotationY(-yaw)).multiply(T.makeTranslation(-m.x, down, -m.z)); for (const o of mirrorParts) { o.getMatrixAt(m.n, T); o.setMatrixAt(m.n, T.premultiply(M)); }
        // moorings: two posts, a light on top, a ring on the water
        rope.spots.forEach((q, i) => {
          const here = Math.abs(r.s - q.along) < 0.9 * q.size, call = r.call === i, want = call ? 1 : here ? (r.lamp || 0) : r.held ? 0.75 : Math.max(r.hover, m.chosen) * 0.6; glow[i] = damp(glow[i], want, 10, dt); const e = glow[i], y = -down;
          for (const side of [-1, 1]) { const x = q.x - rope.uz * side * 1.95 * q.size, z = q.z + rope.ux * side * 1.95 * q.size; post.setMatrixAt(p, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw + side * 0.3), S.setScalar(q.size))); post.geometry.attributes.aInst.setXY(p++, 0.25 * e, here || e > 0.15 ? -1 : 2); if (y > -0.5) { fx.sprite(x, y + 1.42 * q.size, z, (0.55 + 0.4 * e) * q.size, look.warm, 0.16 + 0.55 * e, SOFT); if (e > 0.1 || here) fx.spot(x, z, 1.8, 0.10 + 0.3 * e); } }
          if (!here && y > -0.5) { const beat = 0.5 + 0.5 * Math.sin(t * 1.5 + i * 1.3 + k); fx.sprite(q.x, 0.06, q.z, (1.42 + 0.05 * beat) * q.size, look.gold, 0.15 + 0.09 * beat + 0.75 * e, RING); fx.sprite(q.x, 0.06, q.z, 0.66 * q.size, look.gold, 0.07 + 0.35 * e, RING); fx.spot(q.x, q.z, 2.6 * q.size, 0.05 + 0.32 * e);
            // sparks climb from the ring to the height of the beams, where the middle of the mirror would be; when a beam passes there, the place lights up: a raft would catch it
            const c = caught[i] = damp(caught[i], shines(q.x, q.y, q.z), 6, dt), hot = Math.max(e, c); for (let n = 0; n < 7; n++) { const u = (t * 0.13 + n / 7 + i * 0.37 + k * 0.19) % 1, a = n * 2.4 + t * 0.5, w = 0.34 * q.size * (1 - u) ** 1.5; fx.sprite(q.x + Math.cos(a) * w, 0.1 + u * (q.y - 0.1), q.z + Math.sin(a) * w, (0.10 + 0.05 * hot) * q.size, look.gold, Math.sin(3.14 * Math.min(1, u * 1.1)) * (0.45 + 1.5 * hot), MOTE); }
            fx.sprite(q.x, q.y, q.z, (0.75 + 0.45 * hot) * q.size, look.warm, 0.09 + 0.05 * beat + 0.45 * hot, SOFT); if (hot > 0.05) fx.sprite(q.x, q.y, q.z, 1.25 * q.size, look.gold, 0.55 * hot * (0.8 + 0.2 * beat), FLARE, 0.05); }
        });
        r.lamp = damp(r.lamp || 0, 0, 2.2, dt);
        for (let i = 0; i < count; i++) { // the floats part for the raft and nod on its waves
          const u = lerp(a, end, count > 1 ? i / (count - 1) : 0), near = Math.abs(u - r.s) / s, x = zero.x + rope.ux * u, z = zero.z + rope.uz * u, y = 0.02 + 0.018 * Math.sin(t * 1.4 + u * 1.9) + 0.05 * clamp(Math.abs(r.v) * 0.25) * Math.sin(t * 9 - near * 3) * Math.exp(-near * 0.6) - down;
          beads.setMatrixAt(b, M.compose(P.set(x, near < 1.35 ? -0.4 - down : y, z), Q.identity(), S.setScalar((i % 4 ? 0.052 : 0.092) * s))); g.attributes.aInst.setXY(b++, Math.max(r.hover, m.chosen, r.held ? 1 : 0) * 0.45, 0);
        }
        if (r.held || Math.abs(r.v) > 1.5) fx.sprite(m.x, 0.3, m.z, 2.4 * s, look.warm, 0.05 + 0.10 * r.hover, SOFT);
      });
      for (const o of [deck, stand, post, beads]) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aInst.needsUpdate = true; }
    },
  };
}
