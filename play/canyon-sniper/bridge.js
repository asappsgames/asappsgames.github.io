// The old stone bridge over the pass, hung with lanterns. Its keystone carries the great lantern: shoot that, and the arch comes down on whoever walks below. Model: stone.bin (dev/canyon-sniper/gorge/make_stone.py), built from the stones it breaks into.
import * as THREE from 'three';
import { TAU } from './core.js';
import { STONE } from './fx.js';
import { POWDER } from './snow.js';
import { snowy } from './ice.js';

const S_AT = 368, FALL = 2.05, REACH = 18;   // where it crosses the road; seconds from the hit until the stones reach a back; how far along the road they strike

export function createBridge(G, own, stone, shards) {
  const { core, place, metals, fx, R, play } = G, { RY } = place, V = (...a) => new THREE.Vector3(...a), V1 = V(), V2 = V(), Q1 = new THREE.Quaternion(), { pieces } = stone.js, dir = V();
  own.pack(stone);
  const sk = metals.skeleton(own, stone, ['bridge', 'bridge_far'], pieces, { STONEWORK: 1 }), { root } = sk, id = {};
  pieces.forEach((p, i) => { if (p) id[p.name] = i; });
  // the same masonry as in the canyon, but of grey stone
  const kit = sk.mat.uniforms.uKit.value.map((m) => m.clone());
  kit[8].set(0.235, 0, 0, 0.245, 0.86, 0, 0.275, 0, 0);
  sk.mat.uniforms.uKit = { value: kit };
  snowy(sk.mat);
  sk.mat.uniforms.uSand.value = 0.9;
  const lies = own.shadowOf(sk.caster(stone.geo.bridge_far), 'still'), moves = own.shadowOf(sk.caster(stone.geo.bridge_far));
  moves.visible = false;
  const at = place.roadAt(S_AT, 0, RY + 5, V(), dir);
  root.compose(at, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(dir.x, dir.z)), V(1, 1, 1));
  const KEY = V(...stone.js.key).applyMatrix4(root), GREAT = V(...stone.js.great).applyMatrix4(root), LAMPS = stone.js.lamps.map((p) => V(...p).applyMatrix4(root)), KX = stone.js.key[0];
  const st = { down: false, busy: false, t: 0, struck: false }, parts = pieces.map((p, i) => p && !p.name.startsWith('foot') ? { i, name: p.name, c: V(...p.c), h: p.h, p: V(), v: V(), q: new THREE.Quaternion(), w: V(), wait: 0, rest: false, big: !p.name.startsWith('lamp') } : null).filter(Boolean);
  const inv = new THREE.Matrix4().copy(root).invert();

  return {
    S: S_AT, FALL, KEY, st, sk,
    fall(dirB) {
      if (st.down) return;
      Object.assign(st, { down: true, busy: true, t: 0, struck: false });
      lies.visible = false;
      moves.visible = true;
      core.shadow.stale = true;
      for (const o of parts) {
        const d = o.c.x - KX;
        Object.assign(o, { rest: false, wait: 0.10 + Math.abs(d) * 0.021 + R() * 0.05 + (o.big ? 0 : 0.12) });
        o.v.set(-d * 0.10 + (R() - 0.5) * 2, 0.5, (R() - 0.5) * 9);
        o.w.set((R() - 0.5) * 1.5, (R() - 0.5) * 0.8, -Math.sign(d) * (0.35 + R() * 0.5));
      }
      fx.burst(KEY, V1.copy(dirB).multiplyScalar(6), { n: 60, speed: 26, fire: 8, scale: 1.6, dark: 4 });
      fx.flash(KEY.x, KEY.y, KEY.z, 70, [8, 4, 1.4]);
      fx.debris([3, 3, 1], 16, KEY, V1, 18, 0.9);
      play('burst', { volume: 0.8, rate: 1.1, delay: 0.1, pan: G.pan(KEY) });
      play('collapse', { volume: 0.55, rate: 1.35, delay: 0.3, pan: G.pan(KEY) });
    },
    step(w, crush) {
      if (!st.busy || w <= 0) return;
      st.t += w;
      let moving = 0;
      for (const o of parts) {
        if (o.rest || (o.wait -= w) > 0) { if (!o.rest) moving++; continue; }
        moving++;
        o.v.y -= 12.5 * w;
        o.p.addScaledVector(o.v, w);
        const l = o.w.length();
        if (l > 1e-3) o.q.premultiply(Q1.setFromAxisAngle(V1.copy(o.w).multiplyScalar(1 / l), l * w));
        V1.copy(o.c).add(o.p).applyMatrix4(root);
        const g = Math.max(place.ground(V1.x, V1.z), V1.y > RY - 6 && o.c.x + o.p.x > -23 ? RY : -99), r = Math.min(o.h[0], o.h[1]) * 0.55;
        if (V1.y < g + r && V1.y > g - 30 && o.v.y < 0) {
          const hard = -o.v.y;
          o.p.y += g + r - V1.y;
          o.v.y *= -0.18;
          o.v.x = o.v.x * 0.5 - (o.c.x + o.p.x < -16 ? 3 : 0);
          o.v.z *= 0.5;
          o.w.multiplyScalar(0.45);
          if (hard > 8) {
            for (let k = 0; k < (o.big ? 9 : 2) * core.tier.many; k++) { const a = R() * TAU; fx.blow(V1.x + Math.cos(a) * 5, g + 1, V1.z + Math.sin(a) * 5, Math.cos(a) * 14, 4 + R() * 8, Math.sin(a) * 14, 5, 9, 3.8, k % 3 ? POWDER : STONE, { heat: -0.7, drag: 1.1, alpha: 0.85 }); }
            if (o.big) { fx.debris([3], 4, V1, V2.set(0, 4, 0), 13, 1.5, 9); G.thud('crash', V1, 0.35, 0.8 + R() * 0.3); G.kick(0.35, R() - 0.5); }
          }
          if (o.v.length() < 1.6) o.rest = true;
        }
        if (V1.y < 2) { o.rest = true; o.p.y = -4000; }
        if (V2.set(0, 0, 0) && R() < 0.10 * core.tier.many && o.big) fx.blow(V1.x, V1.y, V1.z, o.v.x * 0.3, o.v.y * 0.3, 0, 2.6, 4, 2.4, STONE, { heat: -0.8, alpha: 0.5, drag: 1 });
        sk.bone(o.i, o.p, o.q);
      }
      if (!st.struck && st.t > FALL - 0.5) { st.struck = true; crush(S_AT, REACH, 'crushed', 1.2); }
      if (!moving || st.t > 9) { st.busy = false; moves.visible = false; lies.visible = true; core.shadow.stale = true; }
    },
    lamps(glow) {
      const tw = (k) => 0.8 + 0.2 * Math.sin(G.S.w * (5 + k) + k * 2);
      LAMPS.forEach((p, k) => { if (!st.down) glow(p, 3.2, 1.7 * tw(k), 0.62 * tw(k), 0.10, 2); });
      if (!st.down) glow(GREAT, 6.5, 2.7 * tw(4), 0.95 * tw(4), 0.15, 5);
      place.lantern(6, GREAT, st.down ? 0 : 0.9 * tw(4));
      place.lantern(7, V2.copy(LAMPS[0]).lerp(LAMPS[3], 0.5), st.down ? 0 : 0.8 * tw(1));
    },
    look() {
      const glass = G.gun.glass(), see = core.seen(V1.copy(at).setY(RY + 34), 44, glass), near = see && V1.distanceTo(G.cam.position) * core.U.uPix.value * core.view.DPR / core.tier.near < 0.28;
      sk.meshes[0].visible = near;
      sk.meshes[1].visible = see && !near;
    },
    reset(gone) {
      Object.assign(st, { down: !!gone, busy: false, t: 0, struck: false });
      sk.reset();
      for (const o of parts) { o.p.set(0, 0, 0); o.v.set(0, 0, 0); o.q.identity(); o.rest = true; if (gone) { o.p.y = -4000; sk.bone(o.i, o.p, o.q); } }
      lies.visible = true;
      moves.visible = false;
    }
  };
}
