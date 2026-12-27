// The flying sentries: brass lanterns between two ducted rotors. Some watch, some come for the rifle. Used by more than one mission. Model: 'sentry' in train.bin.
import * as THREE from 'three';
import { clamp, damp } from './core.js';
import { SAND } from './fx.js';

// How they end (deaths.js): the middle has three ends that take turns, a hit beside it takes off that rotor, the cap above lets the steam out, below hangs the lantern
const WAYS = { heart: ['burst', 'stone', 'cook'], side: ['spin'], top: ['rocket'], low: ['lamp'] };

/** list: [{ kind: 'sentry' | 'hunter', path(t, dodge, out), life }]; a hunter reaches the rifle after `life` seconds of its own time */ export function createDrones(G, own, pack, mat, list) {
  const { S, fx, metals, play, R } = G, V3 = new THREE.Vector3(), V4 = new THREE.Vector3(),
    E3 = new THREE.Euler(), vec = () => new THREE.Vector3();
  const items = list.map((d, i) => {
    const m = metals.machine(own, pack, 'sentry', mat);
    Object.assign(m.userData, {
      i, ...d, sand: 0.12, seed: i * 0.31, state: 'wait', pos: vec(), vel: vec(), spin: vec(), rot: new THREE.Quaternion(), t: 0, smoke: 0,
      bank: 0, dodge: 0, over: false
    });
    return m;
  });
  const targets = items.map((m, i) => {
    const o = m.userData;
    return {
      kind: o.kind, m, r: 3.4, view: 11.5, rank: o.kind === 'hunter' ? 0 : i, on: false, pos: vec(), vel: vec(), aim: vec(), sound: 'clang',
      rate: 1.15, follow: (T, out) => o.path(o.t + T * pace(o), o.dodge, out)
    };
  });
  // a quiet rifle: whoever comes for it takes longer to find it, and the others are less alarmed
  const pace = (o) => o.kind === 'hunter' ? 0.55 + 0.45 * Math.min(1, G.hand.noise) : 1;
  const alive = (kind) => items.reduce((n, m) => n + (m.userData.state === 'on' && (!kind || m.userData.kind === kind) ? 1 : 0), 0);
  return { items, targets, alive, aim() {
    for (const t of targets) {
      const o = t.m.userData;
      t.on = S.play && o.state === 'on' && (o.kind === 'sentry' || o.t > 0.8);
      t.pos.copy(o.pos);
      t.vel.copy(o.vel);
    }
  }, /** sends drone i on its way, `late` seconds from now */ launch(i, late = 0) {
    G.deaths.whole(items[i]);
    Object.assign(items[i].userData, { state: 'on', t: -late, over: false, flash: 0, vel: vec(), bank: 0 });
    items[i].userData.path(0, 0, items[i].userData.pos);
  },
  set(i, state) {
    const o = items[i].userData;
    G.deaths.whole(items[i]);
    Object.assign(o, { state, t: 0, flash: 0, dodge: 0, over: false, bank: 0, heat: 1 });
    o.path(0, 0, o.pos);
  },
  hit(t, dir) {
    const o = t.m.userData, p = o.pos;
    o.vel.multiplyScalar(0.7).addScaledVector(dir, 11);
    fx.flash(p.x, p.y, p.z, 60, [9, 4.6, 1.6]);
    play('burst', { volume: 0.75, rate: 1.25, delay: Math.min(G.later(p), 1.2), pan: G.pan(p) });
    down(t, dir, G.deaths.way('drone', WAYS, t));
    for (const m of items) if (m.userData.kind === 'sentry') m.userData.dodge = Math.min(1, m.userData.dodge + 0.5 * G.hand.noise);
  },
  step(dt) {
    for (const m of items) {
      const o = m.userData;
      if (o.state !== 'on') continue;
      {
        const p = V3.copy(o.pos);
        o.t += dt * pace(o);
        o.path(Math.max(o.t, 0), o.dodge, o.pos);
        if (dt > 0 && o.t > dt * 2) o.vel.copy(o.pos).sub(p).multiplyScalar(1 / dt);
        else o.vel.set(0, 0, 0);
        o.bank = damp(o.bank, clamp(o.vel.x * 0.022, -0.5, 0.5), 3, dt);
        E3.set(Math.sin(o.t * 1.1) * 0.05 - 0.05, Math.atan2(o.pos.x, o.pos.z) + Math.sin(o.t * 0.45 + o.i) * 0.35 + o.bank * 0.6, o.bank, 'YXZ');
        o.rot.setFromEuler(E3);
        o.heat = 0.9 + 0.25 * Math.sin(S.w * 5 + o.i);
        if (o.kind === 'hunter' && o.t > o.life) o.state = 'gone';
        else if (o.kind === 'hunter' && !o.over && o.t > o.life * 0.885) {
          o.over = true;
          buzz();
        }
      }
      metals.put(m, o.pos, o.rot);
    }
  },
  lamps(glow) {
    const tw = 0.8 + 0.2 * Math.sin(S.w * 6);
    for (const m of items) {
      const o = m.userData;
      if (o.state === 'on') glow(o.pos, 2.6, 2.6 * tw, 0.55 * tw, 0.08, 3);
    }
  },
  look(visible) {
    for (const m of items) {
      const s = m.userData.state;
      visible(m, s === 'on', 5, 0.10);
    }
  },
  sound() {
    const s = items.find((m) => m.userData.state === 'on');
    return [s && S.cam === 'eye' ? 0.30 * (S.sc > 0.5 ? 1 : 0.35) * 300 / Math.max(s.userData.pos.distanceTo(G.gun.EP), 60) : 0, 1, s ? G.pan(s.userData.pos) : 0];
  }, };
  function down(t, dir, way) {
    const D = G.deaths, m = t.m, o = m.userData, p = o.pos, v = o.vel, right = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), s = D.side(t), X = V3.set(1, 0, 0).applyQuaternion(o.rot).dot(right) > 0 ? s : -s;   // X: that side in the space of the model
    const to = (r, up, on = 0) => v.clone().multiplyScalar(0.8).addScaledVector(right, r).addScaledVector(dir, on).setY(v.y * 0.5 + up), turn = (x, y, z) => V4.set(x, y, z), small = (n, k = 0.7) => fx.debris([0, 1, 2], n, p, to(0, 4, 5), 17, k, 9);
    const crash = (k) => (b, hard, wet) => { if (!wet) { D.pop(b.p, V4.set(0, 6, 0), k); fx.dust(b.p.x, b.p.y - 1, b.p.z, 7, 4.5); fx.debris([0, 1, 2], 7, b.p, V4.set(0, 8, 0), 13, 0.7, 7); } D.end(b); };
    o.state = 'dead';
    o.heat = 1.4;
    /** apart in the air. What stands beside it goes along */
    const burst = (k = 1) => {
      const cut = (R() - 0.5) * 1.2, b = D.tear(m, [1, 0.25, 0], cut, { rag: 1.4, hot: 1.6 }), far = V3.set(1, 0, 0).applyQuaternion(o.rot).dot(right) > 0 ? 1 : -1;
      fx.burst(p, v, { n: 70, speed: 34, size: 0.075, fire: 9, scale: 1.05, dark: 2 });
      D.peony(p, V4.copy(v).multiplyScalar(0.5), { n: 60 * k, speed: 30 });
      small(12);
      D.part(m, { c: [-2.7, 0, 0], v: to(-far * (9 + R() * 5), 6 + R() * 6, 4), w: turn(R() * 3, 2, -far * (4 + R() * 4)), trail: 'fire', k0: 1, land: crash(0.6) });
      D.part(b, { c: [2.7, 0, 0], v: to(far * (9 + R() * 5), 9 + R() * 6, 4), w: turn(-R() * 3, 2, far * (4 + R() * 4)), trail: 'fire', k0: 1, land: crash(0.6) });
      D.brass(p, v, 3);
      if (D.joke()) D.chute(p, v);
      for (const q of targets) { const u = q.m.userData; if (q !== t && u.state === 'on' && u.pos.distanceTo(p) < 15) { D.arc(p, u.pos); S.hits++; G.bonus('chain', 1); down(q, dir, 'cook'); } }
    };
    if (way === 'burst') burst();
    else if (way === 'stone') {
      // nothing burns: every light goes out, it hangs there for a moment as if it had to think, and drops. Only on the ground it remembers that it had a boiler
      o.heat = 0.02;
      small(6, 0.5);
      for (let i = 0; i < 30; i++) fx.spark(p.x, p.y, p.z, v.x + (R() - 0.5) * 24, R() * 16, v.z + (R() - 0.5) * 24, 0.5 + R() * 0.6, 0.06);
      play('cable', { volume: 0.25, rate: 1.9, pan: G.pan(p) });
      D.part(m, { v: to(0, 1, 1).multiplyScalar(0.35), w: turn(0.15, 0.7, 0.35 * s), g: 0, bounce: 0.42, heavy: 0.9, r: 2.2, life: 12, each(b) { if (b.t > 0.5) { b.g = 9.81; b.drag = 0.02; } }, land(b, hard, wet) {
        if (wet || b.once) return;
        b.once = true;
        D.after(1.15, () => { if (b.over) return; D.pop(b.p, V4.set(0, 7, 0), 2); D.brass(b.p, V4.set(0, 6, 0), 4); fx.dust(b.p.x, b.p.y - 2, b.p.z, 9, 5); D.end(b); });
      } });
    } else if (way === 'cook') {
      // it burns and will not believe it: it sinks, shaking, with one bang after the other, each bigger
      small(12);
      fx.burst(p, v, { n: 50, speed: 24, size: 0.07, fire: 8, scale: 0.9, dark: 3 });
      const b = D.part(m, { v: to(0, 2, 6), w: turn(0.2, 1.6 * s, 0.3), g: 3.0, drag: 0.7, trail: 'fire', k0: 1.15, burns: 9, cool: false, land: crash(1.6), each(b, w) { b.v.x += Math.sin(b.t * 9) * 26 * w; b.v.y += Math.sin(b.t * 13) * 20 * w; b.w.z = Math.sin(b.t * 11) * 2.4; o.heat = 1.2 + Math.sin(b.t * 30) * 0.9; } });
      [0.55, 1.05, 1.5].forEach((at, i) => D.after(at, () => { if (b.over) return; if (i < 2) { D.pop(b.p, b.v, 0.5 + 0.4 * i); b.v.y += 5; b.w.y *= -1.5; } else { D.end(b); v.copy(b.v); o.rot.copy(b.q); burst(1.3); } }));
    } else if (way === 'spin') {
      // that rotor flies off like a plate one throws, and hums; the rest screws itself into the ground
      const b = D.tear(m, [X, 0, 0], 1.55, { rag: 0.7, hot: 1.3 });
      small(9);
      fx.burst(V4.copy(right).multiplyScalar(s * 2.4).add(p), v, { n: 60, speed: 26, size: 0.07, fire: 5, scale: 0.8, dark: 1 });
      D.part(b, { c: [X * 3.1, 0, 0], v: to(s * (13 + R() * 5), 9, 9), w: turn(0.4, 24 * s, 0.3), sail: 2.4, drag: 0.10, trail: 'thin', bounce: 0.45, heavy: 0.4, r: 1.1, pitch: 1.4 });
      const x0 = v.x * 0.6 + dir.x * 5, z0 = v.z * 0.6 + dir.z * 5, a = R() * 6.28;
      D.part(m, { c: [-X * 1.0, 0, 0], v: to(0, 3, 5), w: turn(0, 9 * s, 0), g: 6.5, trail: 'fire', k0: 0.9, burns: 9, cool: false, land: crash(1.5), each(b) { const k = Math.min(1, b.t * 1.4); b.v.x = x0 + Math.cos(a + b.t * 5.2 * s) * 15 * k; b.v.z = z0 + Math.sin(a + b.t * 5.2 * s) * 15 * k; b.v.y = Math.max(b.v.y, -17); b.w.set(0.8 * Math.cos(b.t * 5), 9 * s, 0.8 * Math.sin(b.t * 5)); o.heat = 0.9 + 0.8 * Math.sin(b.t * 24); } });
    } else if (way === 'rocket') {
      // the cap is off: up it goes, whistling, and becomes a flower
      small(6, 0.5);
      play('horn', { volume: 0.22, rate: 2.7, pan: G.pan(p) });
      D.part(m, { v: to(s * 2, 7, 3), w: turn(0, 11 * s, 0.6), cool: false, thrust: { a: 88, t: 0.95, wob: 9 + R() * 4, end(b) {
        D.flower(b.p, b.v, 130);
        D.brass(b.p, V4.copy(b.v).multiplyScalar(0.2), 4);
        D.fling('ring', b.p, new THREE.Vector3(-12, 6, 4), { k: 1.6, sail: 1.6, w: V4.set(0.3, 18, 0) });
        D.fling('ring', b.p, new THREE.Vector3(12, 8, 2), { k: 1.6, sail: 2.0, w: V4.set(0.3, -18, 0) });
        if (D.joke(0.3)) D.chute(b.p, b.v);
        D.end(b);
      } } });
    } else {
      // the lantern falls out and goes on shining; the rest, suddenly light, jumps up, turns over and does not know what to do upside down
      const b = D.tear(m, [0, -1, 0], 0.7, { rag: 0.4, hot: 1.2 });
      small(7);
      D.part(b, { c: [0, -1.8, 0], v: to(0, -1, 5), w: turn(1.2, 0.5, 1.5), cool: false, r: 1.3, bounce: 0.35, heavy: 0.5, tone: 'bell', pitch: 1.5, life: 14, glow: { r: 4.4, c: [3.4, 1.4, 0.22], end: 11 } });
      D.part(m, { v: to(0, 15, 3), w: turn(0, 0.6, 2.5 * s), g: 7.5, trail: 'thin', each(b) { if (b.t > 1.25) { b.w.z *= 0.96; b.v.x += Math.sin(b.t * 17) * 0.8; } if (b.t > 2 && !b.off_) { b.off_ = true; b.trail = 'fire'; b.g = 9.81; D.pop(b.p, b.v, 0.6); } }, land: crash(1.3) });
    }
  }
  /** one that got through sweeps over the ledge */
  function buzz() {
    G.kick(-6, 9);
    S.breath = 0;
    G.penalty('buzzed');
    play('rotor', { volume: 0.9, rate: 1.5 });
    for (let i = 0; i < 12; i++) fx.blow((R() - 0.5) * 3, 452, -1 - R() * 3, (R() - 0.5) * 6, 2 + R() * 2, 7, 0.5, 1.8, 1.6, SAND, { heat: -0.8, alpha: 0.6 });
  }
}
