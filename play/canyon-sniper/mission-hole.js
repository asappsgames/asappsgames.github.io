// c10, the hole. A drill tower hangs on four chains over the bottomless hole and drills for the light at its bottom. First the moths that keep watch; each one that falls lights the walls on its way down.
// Then the counterweights: the clasp of each shows only at the top of its way, and out of the deep moths bring new weights. When three are gone a chain breaks, the tower swings, and its heart shows under the deck.
// Files: chasm/tower.bin (dev/canyon-sniper/chasm/make_tower.py).
import * as THREE from 'three';
import { TAU, RAD, clamp, damp, lerp, sstep } from './core.js';
import { HOLE, SALT } from './chasm-land.js';
import { PERIOD, createTower } from './chasm-tower.js';
import { SHORT } from './flight.js';

const OPEN = 0.172;   // seconds until the drill is through; how far the deck must swing up before the heart shows (radians)
export function createHole(G, { tower: pack }) {
  const { S, fx, core, play, R, cam, place } = G, own = core.scope(), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V3 = vec(), V4 = vec(), A1 = vec(), Q1 = new THREE.Quaternion(), ZERO = vec();
  own.pack(pack); fx.lane.deep = 0.98; fx.lane.wide = 1.8;
  const T = createTower(G, own, pack), { D, deck, low, high, heart, weights, moths, spare } = T, flip = !!G.level.flip, ARRIVE = 14.5, WAY = flip ? 20 : 21.5, LIMIT = flip ? 220 : 185, L = place.L;
  T.reset(flip ? [2, 0, 3, 1] : [0, 2, 1, 3], flip ? 5.9 : PERIOD);

  // ---------------------------------------------------------------- the ways of the moths
  const round = (i) => { const a0 = [0.9, 2.3, 3.9, 5.4][i], r = [112, 92, 128, 104][i], y = [96, 142, 118, 70][i], v = [0.105, -0.13, 0.092, -0.115][i]; return (t, out) => { const a = a0 + v * t; return out.set(HOLE.x + Math.cos(a) * r * (1 + 0.10 * Math.sin(t * 0.31 + i)), SALT + y + Math.sin(t * 0.52 + i * 2) * 15, HOLE.z + Math.sin(a) * r); }; };
  /** out of the deep with a new weight, in a spiral, to the guide it belongs in */
  const bring = (k, s) => { const m = weights[k], end = vec(HOLE.x + m.x, D.p.y + 52 + 9.5, HOLE.z + m.z + 13); return (t, out) => { const u = clamp(t / ARRIVE, 0, 1), h = sstep(0.8, 1, u), e = 1 - (1 - u) ** 1.7, a = s * 2.2 + (1 - e) * 4.4 * s, r = 92 * (1 - sstep(0.35, 1, e)); return out.set(lerp(HOLE.x + 20 * s, end.x, sstep(0.3, 1, e)) + Math.cos(a) * r, lerp(SALT - 250, end.y, e) + Math.sin(u * Math.PI) * 26 * sstep(0.5, 1, u) + h * Math.sin(t * 1.9) * 1.6, lerp(HOLE.z + 40, end.z, sstep(0.3, 1, e)) + Math.sin(a) * r * 0.75); }; };
  const away = (m) => { const p = m.userData.p.clone(), v = m.userData.v.clone(); return (t, out) => out.set(p.x + v.x * t + (p.x > HOLE.x ? 1 : -1) * t * t * 1.4, p.y + 7 * t - t * t * 2.3, p.z + v.z * t + t * t * 1.6); };

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const tMoth = moths.map((m, i) => target({ kind: 'moth', m, i, r: 3.6, view: 17, rate: 1.2, worth: 90, slow: 1.2, follow: (t, out) => { const o = m.userData; return o.path ? o.path(o.t + t, out) : out.copy(o.p); } }));
  const tClasp = weights.map((m, i) => target({ kind: 'clasp', m, i, r: 2.4, view: 19, rank: 1 + [0.2, 0, 0.1, 0.3][i], rate: 0.75, worth: 130, slow: 1.2, guard: (t) => T.covered(i, t), follow: (t, out) => T.clasp(i, t, out) }));
  const tLock = [2, 3].map((i) => target({ kind: 'lock', i, r: 2.7, view: 26, rank: 1 + i * 0.1, rate: 0.8, worth: 150, slow: 1.3, follow: (t, out) => out.copy(T.heads[i]) }));
  const tHeart = target({ kind: 'heart', r: 4.0, view: 30, rank: 0, slow: 1.5, worth: 220, rate: 0.6, guard: (t) => D.tx + T.tiltAt(t) < OPEN, follow: (t, out) => T.heartAt(t, out) });
  // golden bells: on a ledge inside the hole, at the foot of a pylon, on the hat of a mushroom
  const bells = [[-135.6, 200, -967.5], [T.heads[1].x - 15, SALT + 3.9, T.heads[1].z + 12], [650, 338, -630.5]].map((p, i) => G.bell(own, p, i));
  const flags = G.flags(own, [[T.heads[0].x + 14, SALT, T.heads[0].z + 14, 1.3], [T.heads[1].x + 13, SALT, T.heads[1].z + 16, 1.3], [90, SALT, -470, 1.3], [-300, SALT, -560, 1.4], [330, SALT, -700, 1.5]]);
  const targets = [...tMoth, ...tClasp, ...tLock, tHeart, ...bells.map((b) => b.target)];
  const st = { phase: '', t: 0, danger: 0, slow: 0, attract: 0, late: 0, down: 0, end: -1, fire: 0, next: -1, goal: -1, bringer: null, dark: 0, runs: 0 };
  const flying = () => moths.slice(0, 4).reduce((n, m) => n + (m.userData.state === 'on' ? 1 : 0), 0), clear = () => !G.flight.fl.on && G.flight.fl.after < 0;

  function aimTargets() {
    const p = st.phase;
    for (const t of tMoth) { const o = t.m.userData; t.on = S.play && o.state === 'on' && !o.leaving; t.pos.copy(o.p); t.vel.copy(o.v); t.hidden = t.on && (o.p.y < SALT - 30 || t.i < 4 && behind(o.p)); t.rank = o.load ? 0 : t.i >= 4 ? 0.5 : 1 + t.i * 0.1; }
    for (const t of tClasp) { const o = t.m.userData; t.on = S.play && p === 'weights' && o.state === 'on' && o.hook >= 1; if (!t.on) continue; T.clasp(t.i, 0, t.pos); T.clasp(t.i, 0.02, t.vel).sub(t.pos).multiplyScalar(50); t.hidden = D.rest > 0.5; }
    for (const t of tLock) { t.on = S.play && p === 'chains' && T.chains[t.i].a && T.chains[t.i].b; t.pos.copy(T.heads[t.i]); }
    tHeart.on = S.play && p === 'swing' && D.swing > 0.8; if (tHeart.on) { T.heartAt(0, tHeart.pos); T.heartAt(0.02, tHeart.vel).sub(tHeart.pos).multiplyScalar(50); }
  }
  /** is the derrick between the rifle and a point? */
  const behind = (p) => { const E = G.gun.EP, k = (HOLE.z - E.z) / (p.z - E.z); if (k >= 1 || k < 0) return false; const x = E.x + (p.x - E.x) * k - D.p.x, y = E.y + (p.y - E.y) * k - D.p.y; return y < 156 && Math.abs(x) < 21 - y * 0.09; };

  // ================================================================ hits
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    const p = t.pos.clone();
    if (t.kind === 'moth') { const load = t.m.userData.load; T.shoot(t.m, dir, t); play('burst', { volume: 0.7, rate: 1.1, delay: G.later(p) * 0.5, pan: G.pan(p) }); if (load) { G.bonus('extra', 1); G.hintDone('moth'); } if (t.m === st.bringer) st.bringer = null; return; }
    if (t.kind === 'clasp') {
      fx.burst(p, V3.set(0, 4, 0), { n: 70, speed: 34, size: 0.10, fire: 7, scale: 1.7, dark: 0 }); fx.debris([0, 1, 2], 14, p, V3.set(0, 6, 8), 18, 0.9, 9); fx.flash(p.x, p.y, p.z, 80, [10, 6, 2.4]); T.cut(t.i); G.thud('chasm-weight', p, 0.9, 1); G.kick(1.5, t.m.x > 0 ? 1 : -1);
      const D = G.deaths, way = D.way('clasp', { heart: ['falls', 'rings'], side: ['swings'], top: ['rings'], low: ['sparks'] }, t), o = t.m.userData, s = D.side(t);
      if (way === 'swings') { o.v.set(-dir.z * 13 * s, 3, dir.x * 13 * s); o.w.set(0.3, 0.5, 1.6 * s); play('cable', { volume: 0.7, rate: 0.7, pan: G.pan(p) }); }
      else if (way === 'rings') { for (let i = 0; i < 6; i++) D.fling('ring', p, vec(Math.cos(i * 1.05) * 11, 12 + i * 2, Math.sin(i * 1.05) * 11), { k: 1.7, bounce: 0.5, life: 9 }); play('bell', { volume: 0.4, rate: 0.5, pan: G.pan(p) }); }
      else if (way === 'sparks') D.trail(() => o.state === 'fall' && o.p, { how: 'fire', sec: 3.5, k: 3.4 });
      // the others go down and wait, until a new one has come out of the deep, or its moth has been shot
      if (T.missing() < 3) { st.next = flip ? 0.8 : 1.5; st.goal = t.i; D.rest = 1; } return;
    }
    if (t.kind === 'lock') {
      const D = G.deaths, way = D.way('chain', { heart: ['snaps', 'links'], side: ['links'], top: ['steam'], low: ['links'] }, t);
      if (way === 'links') for (let i = 0; i < 7; i++) D.fling('ring', p, vec((R() - 0.5) * 30, 12 + R() * 16, (R() - 0.5) * 30), { k: 2.0 + R(), heavy: 1.2, bounce: 0.45, life: 11 });
      else if (way === 'steam') { D.jet(() => p, vec(0.3, 0.9, 0.3), { sec: 3.4, k: 2.4, speed: 42 }); D.rocket(p, vec(0, 10, 0), { k: 2.2, t: 1.2 }); }
      fx.debris([0, 1, 2], 16, p, V3.set(0, 4, 10), 20, 1.0, 9); T.snap(t.i, 'a'); play('cable', { volume: 0.9, rate: 0.7 }); play('groan', { volume: 1, rate: 0.85 }); G.kick(5, t.i === 2 ? -4 : 4); st.want += 0.5; return; }
    startEnd();
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; };
  function story(dt) {
    st.t += dt; const flow = dt * S.flow; st.slow = damp(st.slow, st.phase === 'swing' && st.end < 0 && D.swing > 0.7 ? 1 : 0, 3, dt);
    if (!S.play) return;
    if (st.phase === 'moths') {
      st.danger = st.t < 70 ? 0.2 * st.t / 70 : clamp(0.2 + 0.8 * (st.t - 70) / 70, 0, 1); if (st.danger >= 1) return lose(); if (st.t > 1.5) G.hint('lead'); if (flying() < 4) G.hintDone('lead');
      if (!flying() && clear() && (st.late += dt) > 1.0) { st.late = 0; go('weights'); G.checkpoint(1); play('horn', { volume: 0.5, rate: 0.7 }); }
      return;
    }
    st.down += flow; st.danger = clamp(0.2 + 0.8 * st.down / LIMIT, 0, 1); if (st.down > LIMIT) return lose();
    if (st.phase === 'weights') {
      if (st.t > 1.2) G.hint('window'); if (T.missing()) G.hintDone('window');
      if (st.next > 0 && (st.next -= flow) <= 0) {
        const i = 4 + st.runs % 3, s = weights[st.goal].x > 0 ? 1 : -1; st.runs++; st.next = -1; st.bringer = T.send(i, bring(st.goal, s), spare); st.bringer.userData.leaving = false; play('chasm-deep', { volume: 0.35, rate: 1.4 }); G.hint('moth');
        // the second time another moth flies with it and draws the eye away
        if (T.missing() > 1) { const k = 4 + st.runs % 3, way = bring(st.goal, -s), m = T.send(k, (t, out) => { way(Math.min(t, ARRIVE * 0.8), out); const u = Math.max(0, t - ARRIVE * 0.8); out.x -= s * u * 9; out.y += 16 + u * 5; return out; }); m.userData.leaving = false; }
      }
      const m = st.bringer; if (m && m.userData.state === 'on' && m.userData.t >= WAY && !m.userData.leaving) { const o = m.userData; o.leaving = true; o.load = null; spare.userData.state = 'gone'; T.hookUp(st.goal); const p = away(m); o.path = p; o.t = 0; st.bringer = null; play('clang', { volume: 0.6, rate: 0.6 }); }
      if (D.rest && !st.bringer && st.next < 0) D.rest = 0; for (const q of moths) if (q.userData.state === 'on' && !q.userData.load && !q.userData.leaving && q.userData.t > ARRIVE + 6 && q !== m) { q.userData.leaving = true; q.userData.path = away(q); q.userData.t = 0; }
      if (T.missing() >= 3 && clear() && (st.late += dt) > 0.5) { st.late = 0; homeward(); go('chains'); G.checkpoint(2); G.kick(5, -5); play('groan', { volume: 1, rate: 0.8 }); }
    } else if (st.phase === 'chains') { D.swing = damp(D.swing, st.want, 1.1, flow); if (st.want >= 1 && clear() && (st.late += dt) > 0.6) { st.late = 0; go('swing'); G.hint('swing'); }
    } else if (st.phase === 'swing') { D.swing = damp(D.swing, 1, 1.1, flow); if (!st.beat) { st.beat = true; G.loop('heart', 0.8); } }
    for (const m of moths) if (m.userData.leaving && m.userData.t > 7) m.userData.state = 'gone';
  }
  /** three weights are gone: whatever still flies turns back */
  function homeward() { st.next = -1; D.rest = 0; for (const m of moths) if (m.userData.state === 'on') { m.userData.leaving = true; if (m.userData.load) { T.drop(m.userData.load, ZERO); m.userData.load = null; } m.userData.path = away(m); m.userData.t = 0; } st.bringer = null; }
  function lose() { go('lost'); G.stopLoop('heart', 1); play('horn', { volume: 0.7, rate: 0.5 }); st.through = 1; G.fail('through'); }

  // ================================================================ the end: down and down and down
  const wk = { real: 0, t: 0, cut: -1, said: 0, hits: 0, L: 0, split: false, eye: vec(), quiet: 0 }, look = vec(), once = (n, f) => { if (wk.said === n) { wk.said++; f(); } }, OFF = vec(), HOLD = vec();
  function startEnd() {
    S.cam = 'film'; S.play = false; G.finish(); go('fall'); G.stopLoop('heart', 0.3); G.stopLoop('chasm-drill', 1.2); st.end = 0; Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0, hits: 0, split: false, held: true, dark: 0, deep: 0 });
    const p = T.heartAt(0, V3).clone(); heart.userData.gone = true; fx.burst(p, V4.set(0, -4, 0), { n: 180, speed: 60, size: 0.14, fire: 30, scale: 4.6, dark: 8 }); fx.flash(p.x, p.y, p.z, 260, [22, 11, 3.6]); fx.debris([0, 1, 2], 30, p, V4.set(0, -6, 6), 34, 1.8, 9); st.fire = 1; play('burst', { volume: 1, rate: 0.7 }); play('groan', { volume: 1, rate: 0.6, delay: 0.5 }); G.kick(8, 5);
  }
  const rate = (r) => r < 1.0 ? 0.42 : r < 1.5 ? lerp(0.42, 1, (r - 1.0) / 0.5) : wk.under ? 1.5 : 1.25;
  const bang = (p, k) => { wk.hits++; const big = k * (wk.hits < 3 ? 1.5 : 1); fx.burst(p, V4.set((HOLE.x - p.x) * 0.05, 8, (HOLE.z - p.z) * 0.05), { n: 70, speed: 44, size: 0.16, fire: 9, scale: 4.2 * big, dark: 5 }); fx.dust(p.x, p.y, p.z, 26 * big, 9, 2.4); fx.flash(p.x, p.y, p.z, 200, [14 * big, 6.5 * big, 2 * big]); fx.debris([4, 3, 0], 16, p, V4.set((HOLE.x - p.x) * 0.08, 7, (HOLE.z - p.z) * 0.08), 26, 3.0, 9); G.kick(5 * big, (R() - 0.5) * 6 * big); G.thud('crash', p, 0.8 * big, 0.6 + R() * 0.2); };
  function endStep(w) {
    const t = wk.t += w, o = deck.userData; st.end = t;
    if (t > 0.9) once(0, () => T.snap(1, 'b')); if (t > 1.35) once(1, () => { T.release(); o.w.set(-0.05, 0, -0.06); OFF.set(...T.hooks[0]); wk.L = T.heads[0].distanceTo(T.deckAt(T.hooks[0], V3)); });
    if (D.free) {
      if (wk.held) {
        // it still hangs on one chain: a pendulum with the head of the pylon as its hinge
        o.v.y -= 9.81 * w; o.p.addScaledVector(o.v, w); const l = o.w.length(); o.q.premultiply(Q1.setFromAxisAngle(V3.copy(o.w).divideScalar(l), l * w)); o.w.x -= 0.10 * w; o.w.z -= 0.13 * w;
        HOLD.copy(OFF).applyQuaternion(o.q).add(o.p); V3.copy(HOLD).sub(T.heads[0]); const d = V3.length(); if (d > wk.L) { V3.divideScalar(d); o.p.addScaledVector(V3, wk.L - d); const vn = o.v.dot(V3); if (vn > 0) o.v.addScaledVector(V3, -vn); }
        D.p.copy(o.p); D.q.copy(o.q); D.root.compose(D.p, D.q, V4.set(1, 1, 1)); if (t > 3.9) { wk.held = false; T.snap(0, 'a'); once(2, () => play('chasm-fall', { volume: 1 })); }
      } else { T.tumble(o, w, 46, (p, k) => { if (!wk.split) { wk.split = true; T.split(); G.kick(12, 8); } bang(p, k); }, 0.030); D.p.copy(o.p); D.q.copy(o.q); D.root.compose(D.p, D.q, V4.set(1, 1, 1)); }
      for (const m of [low, high]) if (m.userData.alone) T.tumble(m.userData, w, m === low ? 26 : 16, bang, 0.036);
      if ((wk.smoke = (wk.smoke || 0) - w) < 0 && o.p.y > SALT - 620) { wk.smoke = 0.045; const k = o.p.y > SALT - 60 ? 1 : 1.5; V3.set((R() - 0.5) * 60, -8 + R() * 10, (R() - 0.5) * 60).applyQuaternion(o.q).add(o.p); fx.blow(V3.x, V3.y, V3.z, o.v.x * 0.3, o.v.y * 0.35 + 4, o.v.z * 0.3, 5 * k, 11 * k, 2.6, [0.16, 0.13, 0.12], { heat: 1.5, rise: 5, drag: 1.0, alpha: 0.9 }); for (let i = 0; i < 4; i++) fx.spark(V3.x, V3.y, V3.z, o.v.x * 0.5 + (R() - 0.5) * 30, o.v.y * 0.5 + R() * 24, o.v.z * 0.5 + (R() - 0.5) * 30, 1 + R() * 1.5, 0.3, 1); }
    }
    for (const m of weights) if (D.free && m.userData.state === 'on') T.drop(m, o.v);
    T.step(w);
  }
  /** the moths of the deep are free: they rise out of the light in a wide spiral */
  function free() { for (let i = 0; i < moths.length; i++) { const a0 = i * 0.93, r = 46 + (i * 37) % 60, v = 0.5 + (i % 3) * 0.08; T.send(i, (t, out) => out.set(HOLE.x + Math.cos(a0 + t * v) * (r + t * 1.6), SALT - 330 - i * 26 + t * (30 - i * 1.2), HOLE.z + Math.sin(a0 + t * v) * (r + t * 1.6))); } }
  const depth = () => SALT - deck.userData.p.y;
  function film(dt) {
    const r = wk.real += dt, w = dt * rate(r); endStep(w); const o = deck.userData, tall = core.view.tall; let fov = 52, cut = 0;
    if (r < 2.6) { cut = 1; const k = r / 2.6; cam.position.set(HOLE.x - 74 - k * 8, SALT - 16 + k * 10, HOLE.z + 128 + k * 10); look.set(HOLE.x - 2, SALT + 4 + k * 24, HOLE.z - 4); fov = tall ? 74 : 60; }
    else if (!wk.under && depth() < 60) { cut = 2; const k = r - 2.6; cam.position.set(HOLE.x - 74 + k * 4, SALT + 34 + k * 4, HOLE.z + 262 - k * 5); V3.copy(D.p).add(V4.set(0, 42 - k * 8, 0)); look.lerp(V3, wk.cut === 2 ? 1 - Math.exp(-dt * 3.5) : 1); fov = tall ? 70 : 54; }
    else if ((wk.down = (wk.down || 0) + dt) < 4.4) {
      cut = 3; wk.under = true; if (wk.cut !== 3) wk.eye.set(HOLE.x - 46, SALT + 150, HOLE.z + 74); const to = clamp(o.p.y + 175, SALT - 205, SALT + 150); wk.eye.y = damp(wk.eye.y, to, 1.3, dt); wk.eye.x = damp(wk.eye.x, HOLE.x - 12, 0.3, dt); wk.eye.z = damp(wk.eye.z, HOLE.z + 22, 0.3, dt); cam.position.copy(wk.eye); V3.copy(o.p); V3.y = Math.min(V3.y, wk.eye.y - 60); look.lerp(V3, wk.cut === 3 ? 1 - Math.exp(-dt * 4) : 1); fov = tall ? 72 : 60; if (wk.down > 3.4 && !wk.deep) { wk.deep = 1; play('chasm-deep', { volume: 0.8 }); }
    } else {
      // silence. Then something far below answers, and the salt begins to sing
      cut = 4; if (wk.cut !== 4) { wk.up = 0; play('chasm-wake', { volume: 1 }); } if (wk.cut !== 4) free(); const k = wk.up += dt, e = sstep(0.5, 3.6, k); place.glow = lerp(0.02, 1.25, sstep(0.1, 2.6, k)); cam.position.copy(wk.eye).add(V3.set(Math.sin(k * 0.12) * 14, -k * 3, 0)); const el = lerp(-78, 66, e) * RAD, az = 0.5 + e * 0.5; look.set(cam.position.x + Math.sin(az) * Math.cos(el) * 100, cam.position.y + Math.sin(el) * 100, cam.position.z - Math.cos(az) * Math.cos(el) * 100); fov = tall ? 78 : 66;
      if (k > 3.8) { S.cam = 'quiet'; qt.t = 0; go('quiet'); }
    }
    wk.cut = cut; cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = fov;
    if (!G.reduced && cut < 4 && wk.t > 0.1) { const k = 0.003 * (cut === 3 ? sstep(700, 100, depth()) : 1); cam.rotation.x += Math.sin(r * 61) * k; cam.rotation.y += Math.sin(r * 73 + 1) * k; }
  }
  const qt = { t: 0, m: 0 };
  function quiet(dt) {
    // over the edge, high above: the hole shines like an eye, and the plain around it is dark blue
    const t = qt.t += dt, tall = core.view.tall, a = 1.9 + t * 0.035, k = sstep(0, 9, t); T.step(dt); place.glow = 1.25 + 0.25 * Math.sin(t * 0.8);
    // what is left of the tower: a slow thread of smoke that stands in the light
    if ((qt.m -= dt) < 0) { qt.m = 0.14; fx.blow(HOLE.x + (R() - 0.5) * 26, SALT - 170 + R() * 30, HOLE.z + (R() - 0.5) * 26, 2.5, 26 + R() * 8, 0, 12 + R() * 6, 6, 9, [0.13, 0.15, 0.19], { heat: -0.3, rise: 7, drag: 0.10, alpha: 0.62 }); }
    cam.position.set(HOLE.x + Math.cos(a) * lerp(300, 390, k), SALT + lerp(150, 215, k), HOLE.z + Math.sin(a) * lerp(300, 390, k)); look.set(HOLE.x, SALT - 34, HOLE.z);
    cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = tall ? 64 : 50; if (t > 1.0) G.end();
  }
  function attract(dt) {
    st.attract += dt; const t = st.attract, tall = core.view.tall; if (!flying()) for (let i = 0; i < 4; i++) T.send(i, round(i)); place.glow = 0.34 + 0.10 * Math.sin(t * 0.5);
    const a = 1.62 + Math.sin(t * 0.045) * 0.34, r = tall ? 380 : 330; cam.position.set(HOLE.x + Math.cos(a) * r, SALT + (tall ? 92 : 78) + Math.sin(t * 0.07) * 10, HOLE.z + Math.sin(a) * r); look.set(HOLE.x, SALT + (tall ? 34 : 48), HOLE.z); cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = tall ? 60 : 48; G.aside(0.36);
  }

  function move(w) {
    if (S.cam !== 'film' && S.cam !== 'quiet') { const f = T.step(w); st.lamp = f; }
    // one fire at a time lights the walls: the tower when it falls, else a moth that burns on its way down
    const f = st.end >= 0 ? D.free || st.end > 0 ? deck.userData : null : st.lamp, k = st.end >= 0 ? (0.8 + 0.2 * Math.sin(S.w * 23)) * sstep(840, 560, depth()) * Math.min(1, st.end * 3) : f ? 0.55 : 0; st.glare = damp(st.glare || 0, k, f ? 9 : 3, w);
    if (f) L.uFire.value.set(...(st.end >= 0 ? (D.free ? deck.userData.p : D.p) : f.p).toArray(), st.end >= 0 ? 74 : 46); if (st.end >= 0) L.uFire.value.y += D.free ? 14 : -14; L.uFireC.value.set(9.5, 3.9, 1.15).multiplyScalar(st.glare * (st.end >= 0 ? 1.1 : 1));
    for (const b of bells) b.step(w); flags.step(w, S.wind);
    if (st.end < 0 && S.cam !== 'attract') place.glow = 0.05 + 0.20 * st.danger + (st.through ? (st.through = Math.min(3, st.through + w)) * 0.35 : 0);
  }

  const LONG = {
    film: true, slow: 0.02, arc: 5, side: 0.8, rate: 0.78, follow: true, aim: (out) => T.heartAt(0, out),
    keys: (d) => [[0, 60], [0.8, 66], [1.3, 110], [1.9, d * 0.34], [2.5, d * 0.52], [3.0, d * 0.60], [3.7, d - 84], [4.5, d - 22], [5.2, d - 7], [5.8, d]], cams: [[0, -2.3, 0.4, 1.7, 42], [0.8, -2.5, 0.6, 0.4, 44], [1.4, -1.0, 0.62, -4.6, 64], [2.5, 0.8, 0.4, -4.8, 60], [3.1, 1.2, 0.35, -4.8, 56], [3.8, -0.9, -0.3, -4.8, 64], [4.6, -1.0, -0.5, -5.2, 50], [5.8, 0.4, -0.3, -6.4, 48]]
  };
  return {
    id: 'c10', HOLE, SALT, own, targets, st, T, light: 'dusk', help: 1.12, windMarks: 1, pause: 0.7, bells, get cut() { return { n: wk.cut, seconds: wk.real, depth: depth() }; }, get danger() { return st.danger; }, get stage() { return st.phase; },
    count(s) { const p = st.phase; if (p === 'moths') { s.targets = 4; s.targetsLeft = flying(); } else if (p === 'weights') { s.targets = 3; s.targetsLeft = Math.max(0, 3 - T.missing()); } else if (p === 'chains') { s.targets = 2; s.targetsLeft = tLock.reduce((k, t) => k + (T.chains[t.i].a && T.chains[t.i].b ? 1 : 0), 0); } else { s.targets = 1; s.targetsLeft = st.end >= 0 ? 0 : 1; } },
    wind: (w) => 2.1 + Math.sin(w * 0.19 + 1.5) * 1.2 + Math.sin(w * 0.5) * 0.3, slowmo: () => lerp(1, 0.55, st.slow), pulse: (t) => st.phase === 'swing' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, story, aimTargets, move,
    ride: (t) => t.kind === 'heart' ? LONG : t.kind === 'moth' && t.i < 4 && flying() === 1 || t.kind === 'clasp' && T.missing() === 2 ? SHORT : null,
    blocked() { G.hint(st.phase === 'swing' ? 'swing' : 'window'); },
    begin(n) {
      Object.assign(st, { phase: ['moths', 'weights', 'chains'][n], t: 0, danger: 0, slow: 0, late: 0, down: 0, end: -1, runs: 0, want: 0, next: -1, goal: -1, bringer: null, beat: false, through: 0, lamp: null, glare: 0 }); Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0, hits: 0, split: false, under: false, deep: 0, down: 0, up: 0 });
      T.reset(flip ? [2, 0, 3, 1] : [0, 2, 1, 3], flip ? 5.9 : PERIOD); for (const m of moths) m.userData.leaving = false; if (n === 0) for (let i = 0; i < 4; i++) T.send(i, round(i));
      if (n === 2) { for (const i of [0, 1, 3]) weights[i].userData.state = 'gone'; D.tx = 0.048; }
      for (const b of bells) b.reset(n > 0); place.glow = 0.05; move(0); aimTargets();
    },
    remember() {},
    frame() { const t = S.focus, home = -12.5 * RAD; if (t?.on && !t.hidden) return { y: clamp(t.ay * 0.75, -0.35, 0.35), p: lerp(home, t.ap - 1.5 * RAD, 0.4) }; return { y: -0.02, p: home }; },
    film, quiet, attract, opening: { hero(t, P, K) { P.set(HOLE.x - 58 + t * 8, SALT - 66 + t * 22, HOLE.z + 108 - t * 4); T.deckAt([0, 26, 0], K); return core.view.tall ? 78 : 60; } },
    lamps(glow) {
      const tw = 0.85 + 0.15 * Math.sin(S.w * 5);
      for (const m of moths) { const o = m.userData; if (o.state === 'on') glow(V3.set(0, 0, 1.6).applyMatrix4(m.matrix), 4.2, 2.6 * tw, 1.05 * tw, 0.22, 5); }
      if (st.end < 0) { const b = 0.6 + 0.4 * Math.sin(S.w * 1.6); glow(T.deckAt(G.mission ? [0, 164, 0] : [0, 164, 0], V3), 6, 2.0 * b, 0.9 * b, 0.25 * b, 7); const g = 1.0 + 0.5 * G.beat(S.t); glow(T.heartAt(0, V3), 13, 1.9 * g, 0.62 * g, 0.10, 12); for (const i of [0, 1, 2, 3]) glow(V3.copy(T.heads[i]).setY(T.heads[i].y + 6.5), 3, 1.3 * tw, 0.55 * tw, 0.14, 4); }
      if (st.phase === 'chains') for (const t of tLock) if (t.on) glow(t.pos, 5, 2.7 * tw, 0.95 * tw, 0.14, 5);
      if (st.phase === 'weights') for (const t of tClasp) if (t.on && !T.covered(t.i, 0)) glow(t.pos, 3.4, 2.5 * tw, 0.85 * tw, 0.12, 4);
    },
    look(visible) { T.look(visible); },
    shadowAt(out) { if (S.focus?.on && (S.sc > 0.5 || S.cam === 'flight')) { out.copy(S.focus.pos); return 75; } out.set(HOLE.x, SALT + 60, HOLE.z); return 150; },
    sounds() { const n = clamp(500 / Math.hypot(cam.position.x - HOLE.x, cam.position.y - SALT, cam.position.z - HOLE.z), 0.4, 1), m = moths.find((q) => q.userData.state === 'on'); return { ...place.sounds(), 'chasm-drill': [st.end >= 0 ? 0 : 0.55 * n * (S.sc > 0.5 ? 1.2 : 1), flip ? 1.1 : 1, 0], rotor: [m && st.end < 0 ? 0.10 * (S.sc > 0.5 ? 1.6 : 1) : 0, 0.6, m ? G.pan(m.userData.p) : 0] }; },
    dispose() { fx.lane.deep = fx.lane.wide = undefined; L.uFire.value.set(0, -9999, 0, 60); L.uFireC.value.set(0, 0, 0); place.glow = 0; for (const k of ['chasm-drill', 'rotor']) G.stopLoop(k, 0.4); own.dispose(); },
  };
}
