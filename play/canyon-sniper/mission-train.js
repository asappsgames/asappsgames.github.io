// c1, the armoured train. Three sentries watch the canyon; the train comes round the right-hand shelf with four power cells at its tail; two hunters come for the rifle while it is in its tunnel;
// then it crosses the viaduct, and one shot through the lattice into the heart of the engine brings everything down.
// Files: train.bin (make_train.py), wreck.bin (the fall, wreck.py), props.bin (make_props.py).
import * as THREE from 'three';
import { RAD, YUP, clamp, damp, lerp, sstep } from './core.js';
import { createTumbler, loosen, openFilm } from './bodies.js';
import { DUST, GREY, SAND, SMOKE, SPRAY, STONE } from './fx.js';
import { SHORT } from './flight.js';
import { createDrones } from './drones.js';
import { createFirst } from './first.js';

const NAMES = ['engine', 'guard', 'drum', 'guard', 'drum', 'guard', 'drum', 'cell', 'cell', 'cell', 'cell'];
const V_LINE = 42, V_BRIDGE = 23;   // metres a second on the shelf, and on the viaduct
const TUNNEL = [1235, 1490], HUNT = 13.5;   // where on the line the rock hides the train; seconds a hunter needs to reach the rifle
const Z = -1240, STEEL = [-114, 104];   // the viaduct; between these the heart can be hit

export function createTrain(G, { train, wreck, viaduct: bridge }) {
  const { S, fx, metals, core, play, R, cam } = G, own = core.scope(), place = G.place, { DECK } = place, tumble = createTumbler(G);
  const V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), A1 = new THREE.Vector3(), B1 = new THREE.Vector3(), Q1 = new THREE.Quaternion(),
    Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), UP5 = V3.clone().set(0, 4.6, 0), BOX = new THREE.Vector3(3.7, 4.5, 12.4);
  const mat = metals.metal(own, { MOVES: 1, CUT: 1 }),
    film = openFilm(wreck, (b) => b < 11 ? [0, DECK, Z] : bridge.js.pieces[wreck.js.order[b - 11]].c), ids = wreck.js.order,
    letgo = wreck.js.letgo;
  fx.lane.deep = 0.98;   // its own steam blows over the cells: before a target it gives way sooner than elsewhere
  fx.lane.wide = 1.6;
  const vec = () => new THREE.Vector3(), target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });

  // ================================================================ the machines
  const cars = NAMES.map((n, k) => {
    const m = metals.machine(own, train, n, mat), o = m.userData;
    Object.assign(o, {
      k, off: k ? 34.2 + (k - 1) * 26.8 : 0, bogie: k ? 8.4 : 11, seed: k * 0.37, state: 'on', pos: vec(), vel: vec(), cell: n === 'cell',
      live: false, body: null
    });
    return m;
  });
  const wheel = metals.machine(own, train, 'wheel', mat);
  Object.assign(wheel.userData, { sand: 1.1, seed: 0.2 });
  const paths = [[[-4, 262, -1230], [18, 290, -1090], [-20, 340, -900], [22, 382, -690], [-18, 432, -480], [14, 470, -300], [-8, 466, -140], [4, 463, -20], [10, 480, 90]], [
    [8, 266, -1230], [-22, 304, -1080], [24, 340, -880], [-26, 408, -700], [24, 450, -500], [-14, 456, -320], [10, 474, -150], [-3, 462, -20],
    [-10, 480, 90]
  ]].map((p) => new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v))));
  // three watch: the first hangs near and calm, the others weave, and swing wider once they have been warned (d); two hunters come up out of the gorge
  const come = (k) => (t, d, out) => paths[k].getPoint(clamp(t / HUNT, 0, 1) ** 1.12, out);
  // For somebody who has never played this (nov) the first one comes up out of the gorge while the camera flies to the ledge, and hangs right in front of him; the others weave less
  const nov = () => !!G.novice && !G.level.isHard, first = createFirst(G, own);
  const drones = createDrones(G, own, train, mat, [ {
    kind: 'sentry', path: (t, d, out) => {
      const e = (1 - clamp(t / 3.6, 0, 1)) ** 2.4;
      return nov() ? out.set(-7 - 40 * e + Math.sin(t * 0.5) * 1.6, 459 - 70 * e + Math.sin(t * 0.9) * 0.9, -150 - 170 * e) : out.set(-14 + Math.sin(t * 0.5) * 5, 477 + Math.sin(t * 0.9) * 2.2, -258);
    }
  }, { kind: 'sentry', path: (t, d, out) => out.set(48 + Math.sin(t * 0.42 + 1) * (9 + 9 * d), 441 + Math.sin(t * 0.8 + 2) * (3 + 3 * d), -392) }, { kind: 'sentry', path: (t, d, out) => out.set(
    -8 + Math.sin(t * 0.36 + 2.6) * (nov() ? 22 : 44 + 24 * d), 409 + Math.sin(t * 0.72) * 9, -545 + Math.cos(t * 0.36 + 2.6) * 26
  ) }, { kind: 'hunter', life: HUNT, path: come(0) }, { kind: 'hunter', life: HUNT, path: come(1) }, ]), sentries = drones.items;
  // the armoured lids over the heart: they close in turns as long as there are power cells to feed them
  const lids = [1, -1].map((side) => {
    const m = metals.machine(own, G.props, 'lid', mat);
    m.userData.side = side;
    return m;
  });
  const lidGap = (t) => {
    const n = cells();
    if (!n) return 1;
    const p = 1.5 + n * 0.55, x = (t % p) / p, open = (nov() ? 1.6 : 1.25) / p;
    return sstep(0, 0.10, x) * (1 - sstep(open, open + 0.10, x));
  };
  const cells = () => cars.reduce((n, m) => n + (m.userData.live ? 1 : 0), 0);

  // ================================================================ what can be shot
  const tCell = cars.slice(7).map((m, i) => target({ kind: 'cell', m, r: 3.2, view: 27, wide: 3.4, flat: true /* the rock behind it is made to be seen from the rifle: no camera beside it */, rank: 1 + i * 0.1, rate: 0.8 }));
  // nobody tells: the generator in front of the cells takes all four with it
  const tDrum = target({ kind: 'drum', flat: true, m: cars[6], r: 2.0, hidden: true, rate: 0.7 });
  const tCore = target({
    kind: 'core', m: cars[0], r: 2.6, view: 24, rank: 0.5, ring: 0.75, slow: 1.6, guard: (T) => lidGap(S.w + T) < 0.75
  });
  // on the stone pillar, on the rope bridge, at the far end of the viaduct
  const bells = [[-172, 372.3, -690], place.footbridge(-34).map((v, i) => v + (i === 1 ? 3.9 : 0)), [-275, 334.2, -1230.6]].map((p, i) => G.bell(own, p, i)),
    
  flags = G.flags(own, [
    [352, 319.7, -640], [338, 319.4, -905], [250, 318.9, -1216], [-196, 370.7, -690], [-270, 317.4, -600], [610, 319.2, -604]
  ].map((p) => [...p, 1.1]));
  const st = { phase: '', t: 0, head: 210, on: false, v: V_LINE, slow: 0, wreck: -1, late: 0, smokeT: 0, dustT: 0, smokeN: 0, dx: 0, danger: 0, whistle: 0, attract: 0, bare: 0, seen: 0 };

  function aimTargets() {
    drones.aim();
    for (const t of tCell) {
      const o = t.m.userData;
      t.on = S.play && o.live && o.state === 'on' && o.pos.y > 0 && !o.hidden && (st.phase === 'train' || st.phase === 'bridge');
      if (t.on) {
        t.pos.set(0, 6.25, 0).applyMatrix4(t.m.matrix);
        t.vel.copy(o.vel);
      }
    }
    {
      const o = cars[6].userData;
      tDrum.on = S.play && o.state === 'on' && o.pos.y > 0 && !o.hidden && st.phase === 'train';
      if (tDrum.on) {
        tDrum.pos.set(-3.0, 6.1, 6.4).applyMatrix4(cars[6].matrix);
        tDrum.vel.copy(o.vel);
      }
    }
    tCore.on = S.play && st.phase === 'bridge' && st.wreck < 0 && cars[0].userData.pos.x < STEEL[1] && cars[0].userData.pos.x > STEEL[0];
    if (tCore.on) {
      tCore.pos.set(-3.9, 7.55, 0).applyMatrix4(cars[0].matrix);
      tCore.vel.copy(cars[0].userData.vel).multiplyScalar(0);
      tCore.vel.copy(cars[0].userData.vel);
    }
  }

  // ================================================================ hits
  // How a wagon ends (deaths.js). In the middle: it is torn in two and its halves go over the edge, or the lightning in it jumps from one wagon to the next. At one end: it swings round and the others
  // run into it. From above: it leaps into the air. Below: its axles break, and the wheels run on alone
  const WAYS = { heart: ['torn', 'thunder'], side: ['swing'], top: ['leap'], low: ['axle'] }, HALF_BOX = new THREE.Vector3(3.6, 4.3, 6.4);
  /** wagon j leaves the rails. on: how fast still along them, out: to the open side, up, and how it turns */
  function derail(m, { on = 0.93, out = 11, up = 3, roll = 1, yaw = 0, nose = 0 } = {}) {
    const o = m.userData, side = V3.set(-1, 0, 0).transformDirection(m.matrix), along = A1.set(o.vel.x, 0, o.vel.z).normalize(), w = along.clone().multiplyScalar(roll * (1.0 + R() * 0.5)).addScaledVector(side, nose);
    w.y += yaw + (R() - 0.5) * 0.5;
    const b = o.body = loosen(V4.copy(o.pos).add(UP5), o.vel, Q1.setFromRotationMatrix(m.matrix), w);
    o.wait = 0;
    b.v.multiplyScalar(on).addScaledVector(side, out);
    b.v.y += up;
    return b;
  }
  /** wagon k goes, and everything behind it is cut loose */
  function cut(k, at, t) {
    const D = G.deaths, way = D.way('wagon', WAYS, t), m = cars[k], o = m.userData, v = V4.copy(o.vel).multiplyScalar(0.7).clone(), ahead = V3.copy(o.vel).setY(0).normalize().clone(), open_ = V3.set(-1, 0, 0).transformDirection(m.matrix).clone();
    fx.burst(at, v, { n: 90, speed: 52, cold: 1, size: 0.13, fire: 0, dark: 0 });
    fx.burst(at, v, { n: 70, speed: 44, size: 0.13, fire: way === 'thunder' || way === 'axle' ? 5 : 14, scale: way === 'torn' ? 3.0 : 2.2, dark: way === 'torn' ? 7 : 2 });
    fx.flash(at.x, at.y, at.z, 150, [5, 13, 16]);
    fx.debris([0, 1, 2], 28, at, v, 30, 1.6, 12);
    // the whole train answers: what is hit jumps, its neighbours are thrown to both sides
    cars.forEach((c, i) => { const d = Math.abs(i - k); if (d < 4) c.userData.jolt = { t: 0, up: [1.25, 0.5, 0.25, 0.12][d], lean: (d ? [0, 0.054, -0.034, 0.018][d] : 0.03) * (i < k ? 1 : -1) }; });
    let n = 0, chain = 0;
    for (let j = k; j < cars.length; j++) {
      const q = cars[j].userData;
      if (q.state !== 'on') continue;
      Object.assign(q, { state: 'loose', wait: 0, lag: 0, slow: 0, torn: false, body: null });
      n++;
      if (q.live) chain++;
      q.live = false;
      q.heat = j === k ? 0.12 : 0.5;
      if (j === k) q.flash = 1;
      // those behind stay on the rails until their turn comes
      const i = j - k, late = way === 'thunder' ? 0.30 * i : way === 'swing' ? 0.55 + 0.42 * i : way === 'torn' ? 0.42 * i : way === 'axle' ? 0.5 * i : 0;
      if (i && late) { q.wait = late; q.slow = way === 'thunder' ? 0.25 : 0.6; q.then = way; }
      else if (i) derail(cars[j], { on: 0.93 - 0.03 * i, out: 11 + 3 * i });
    }
    if (way === 'torn') {
      const b = D.tear(m, [0, 0.12, 1], 0.6, { rag: 3.4, hot: 1.5 }), up = (s) => o.vel.clone().multiplyScalar(0.80 + 0.12 * s).addScaledVector(open_, 9 + R() * 4).setY(13 + R() * 6), spin = (s) => V3.copy(open_).multiplyScalar(s * (0.9 + R() * 0.6)).addScaledVector(ahead, 0.8).clone();
      o.torn = true;
      o.flash = 0;
      D.part(m, { c: [0, 4.4, -6.6], v: up(1), w: spin(1), box: HALF_BOX, how: { hot: true, inertia: 26 }, trail: 'fire', k0: 2.4, burns: 5 });
      D.part(b, { c: [0, 4.4, 6.6], v: up(-1), w: spin(-1), box: HALF_BOX, how: { hot: true, inertia: 26 }, trail: 'fire', k0: 2.4, burns: 5 });
      D.brass(at, v, 4, 1.8);
    } else if (way === 'thunder') { o.wait = 0.45; o.slow = 0.1; o.then = 'thunder'; D.after(0.02, () => D.arc(at, V3.set(0, 9, -13).applyMatrix4(m.matrix).clone(), { w: 0.22 })); }
    else if (way === 'swing') { o.wait = 0.75; o.slow = 1.1; o.then = 'first'; o.swing = D.side(t); }
    else if (way === 'leap') {
      derail(m, { on: 0.9, out: 10, up: 27, roll: 0.5, nose: -1.5 });
      D.trail(() => o.body && o.body.p, { how: 'fire', sec: 2.4, k: 3 });
      D.peony(at, v, { n: 90, speed: 34, cold: 1, w: 0.2 });
    } else {
      o.wait = 0.55; o.slow = 1.3; o.then = 'axle';
      for (let i = 0; i < 4; i++) D.fling('wheel', V3.set(-2.4, 1.6, -9.5 + i * 6).applyMatrix4(m.matrix), V4.copy(o.vel).multiplyScalar(0.85 + 0.12 * i).addScaledVector(open_, 2 + i * 1.6).setY(5 + R() * 6), { k: 1.45, w: V3.copy(open_).multiplyScalar(9), life: 13, bounce: 0.4, heavy: 1.1 });
      D.trail(() => o.wait > 0 ? V3.set(-2.5, 0.6, -10).applyMatrix4(m.matrix) : null, { how: 'sparks', sec: 0.9, k: 3, every: 0.02 });
    }
    play('burst', { volume: 1, rate: 0.85, delay: G.later(at) * 0.55, pan: G.pan(at) });
    play('crash', { volume: 0.6, rate: 1.1, delay: 1.6 + G.later(at) });
    if (chain > 1) G.bonus('chain', chain - 1);
    return n;
  }
  /** the wait of one that was still on the rails is over */
  function offRails(m) {
    const o = m.userData, D = G.deaths, p = V4.copy(o.pos).add(UP5).clone(), next = cars[o.k + 1]?.userData;
    if (o.then === 'thunder') {
      // the charge goes over to the next one
      D.pop(p, o.vel, 2, { cold: 1, dark: 0 });
      derail(m, { on: 0.86, out: 14, up: 11, roll: 1.4, nose: (R() - 0.5) * 1.4 });
      if (next?.wait > 0) D.arc(p, V3.copy(next.pos).setY(next.pos.y + 7).clone(), { w: 0.24 });
      o.flash = 1;
    } else if (o.then === 'first') { derail(m, { on: 0.45, out: 13, up: 5, roll: 1.2, yaw: o.swing * 1.5 }); D.pop(p, o.vel, 1.5); }
    else if (o.then === 'swing') { derail(m, { on: 0.75, out: 7 + R() * 5, up: 9 + R() * 5, roll: 0.9, nose: -0.9, yaw: (R() - 0.5) * 1.6 }); fx.burst(p, o.vel, { n: 50, speed: 30, size: 0.13, fire: 5, scale: 1.8, dark: 2 }); G.thud('crash', p, 0.5, 1.1 + R() * 0.3); }
    else if (o.then === 'axle') { derail(m, { on: 0.55, out: 8 + R() * 3, up: 2, roll: 1.1, nose: 0.8 }); fx.dust(p.x, p.y - 5, p.z, 7, 5); G.thud('crash', p, 0.45, 1.0 + R() * 0.3); }
    else derail(m, { on: 0.85, out: 9 + R() * 5, up: 6 + R() * 6, nose: (R() - 0.5) * 1.6 });
  }
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    if (t.kind === 'sentry' || t.kind === 'hunter') return drones.hit(t, dir);
    if (t.kind === 'cell' || t.kind === 'drum') return cut(t.m.userData.k, t.pos, t);
    startWreck();
  }

  // ================================================================ machines in motion
  function trainStep(dt) {
    if (st.wreck >= 0) return;
    if (st.on) st.head += st.v * dt;
    for (const m of cars) {
      const o = m.userData;
      if (o.state === 'loose' && o.torn) continue;
      if (o.state === 'loose' && o.wait > 0) { o.v_ = Math.max(4, (o.v_ || st.v) * Math.exp(-o.slow * dt)); o.lag += (st.v - o.v_) * dt; if ((o.wait -= dt) <= 0) { offRails(m); continue; } }
      if (o.state === 'loose' && o.body) {
        tumble(o.body, BOX, dt, { hot: o.heat < 0.2 });
        o.pos.copy(o.body.p);
        metals.put(m, V3.copy(UP5).negate().applyQuaternion(o.body.q).add(o.body.p), o.body.q);
        o.flash = damp(o.flash, 0, 9, dt);
        continue;
      }
      if (o.state === 'gone') continue;
      const s = st.head - o.off - (o.lag || 0), was = V4.copy(o.pos);
      // before the bend, and behind the last cliff
      if (!st.on || s < 14 || s > place.LINE_L - 30) {
        o.pos.y = -999;
        continue;
      }
      place.lineAt(s + o.bogie, A1);
      place.lineAt(s - o.bogie, B1);
      const fx_ = A1.x - B1.x, fz = A1.z - B1.z;
      o.pos.set((A1.x + B1.x) / 2, DECK, (A1.z + B1.z) / 2);
      if (dt > 0) {
        if (was.y > 0) o.vel.lerp(V3.copy(o.pos).sub(was).multiplyScalar(1 / dt), 0.35);
        else o.vel.set(fx_, 0, fz).normalize().multiplyScalar(st.v);
      }
      o.roll = s;
      o.hidden = o.pos.z < -935 && o.pos.x > 290;
      E3.set(Math.sin(s * 0.11 + o.k) * 0.0022, Math.atan2(-fx_, -fz), Math.sin(s * 0.17 + o.k * 1.7) * 0.007, 'YXZ');
      let up = 0; if (o.jolt) { const j = o.jolt, t = j.t += dt; if (t > 0.9) o.jolt = null; else { const u = t / 0.40, b = (t - 0.40) / 0.24; up = j.up * (u < 1 ? 4 * u * (1 - u) : b < 1 ? 0.8 * b * (1 - b) : 0); E3.z += j.lean * (t < 0.12 ? Math.sin(t / 0.12 * Math.PI / 2) : Math.exp(-(t - 0.12) * 5) * Math.cos((t - 0.12) * 15)); } }
      metals.put(m, V3.copy(o.pos).add(V4.set(0, up + Math.abs(Math.sin(s * 0.13 + o.k)) * 0.03, 0)), Q1.setFromEuler(E3));
      o.heat = o.cell ? (o.live ? 0.85 + 0.25 * Math.sin(S.w * 7 + o.k) + (S.focus?.m === m ? 0.5 + 0.35 * Math.sin(S.w * 9) : 0) : 0.4) : o.k ? 1 : 1 + (st.phase === 'bridge' ? 0.9 + 0.5 * G.beat(S.t) : 0);
      o.flash = 0;
    }
    lidsStep();
    if (st.on && dt > 0) steam(dt);
  }
  function lidsStep() {
    const o = cars[0].userData, fl = G.flight.fl, ride = fl.on && fl.ride.film ? sstep(0, 0.8, fl.t) : 0,
      gap = o.state === 'on' && st.phase !== 'attract' && o.pos.y > 0 ? Math.max(lidGap(S.w), ride) : 1;
    for (const m of lids) {
      m.userData.gone = o.pos.y < 0 || st.wreck > 0.3;
      const y = 7.55 + m.userData.side * (gap * 1.62);
      A1.set(-3.72, y, 0).applyMatrix4(cars[0].matrix);
      Q1.setFromRotationMatrix(cars[0].matrix).multiply(Q2.setFromAxisAngle(A1.clone().set(1, 0, 0), m.userData.side > 0 ? 0 : Math.PI));
      metals.put(m, A1, Q1);
      m.userData.pos ||= vec();
      m.userData.pos.copy(A1);
    }
  }
  function steam(dt) {
    // three funnels, dust under the wheels, a few sparks from the rails
    const e = cars[0].userData, m = cars[0].matrix, inside = e.hidden || e.pos.y < 0;
    if (!inside && (st.smokeT -= dt) < 0) {
      st.smokeT = S.ts < 0.4 ? 0.035 : 0.06;
      const f = st.smokeN++ % 3;
      V3.set(0, 13.9, -10.0 + f * 3.4).applyMatrix4(m);
      fx.blow(V3.x, V3.y, V3.z, e.vel.x * 0.42, 11 + R() * 4, e.vel.z * 0.42, 2.3, 6.2, 4.6, f === 1 ? GREY : SMOKE, { heat: 0.30, rise: 5.5, drag: 0.9, alpha: 0.95 });
    }
    if ((st.dustT -= dt) < 0) {
      st.dustT = 0.075;
      const k = Math.floor(R() * 11), o = cars[k].userData;
      if (o.state !== 'on' || o.pos.y < 0 || o.hidden || (o.pos.z < -1200 && o.pos.x < 250)) return;
      const near = R() < 0.3;
      V3.set(near ? -4 : 4 + R() * 3, near ? -0.2 : 0.6, (R() - 0.5) * 24).applyMatrix4(cars[k].matrix);
      fx.blow(
        V3.x, V3.y, V3.z, o.vel.x * 0.22 + (R() - 0.5) * 4, near ? 0.8 : 3 + R() * 3, o.vel.z * 0.22 + (R() - 0.5) * 4, near ? 1.0 : 2.4,
        near ? 1.6 : 5.2, near ? 1.8 : 4.0, DUST, { heat: -0.8, alpha: near ? 0.6 : 0.8, drag: 1.0 }
      );
      if (R() < 0.35) for (let i = 0; i < 4; i++) fx.spark(
        V3.x, V3.y + 0.4, V3.z, o.vel.x * 0.6 + (R() - 0.5) * 8, 2 + R() * 5, o.vel.z * 0.6 + (R() - 0.5) * 8, 0.35 + R() * 0.3, 0.035
      );
    }
  }
  // ================================================================ the story
  const go = (p) => {
    st.phase = p;
    st.t = 0;
  };
  // As a hard shot it runs the other way round: first two hunters come out of the sun, then the train, and while it waits in the tunnel the three sentries rise, warned and restless
  const flip = !!G.level.flip, early = flip ? 'hunter' : 'sentry', late = flip ? 'sentry' : 'hunter', EARLY = flip ? 2 : 3, LATE = flip ? 3 : 2;
  const alive = () => drones.alive(early);
  const rise = () => [0, 1, 2].forEach((i) => { drones.launch(i, 0); drones.items[i].userData.dodge = 0.7; });
  function rollOut(head) {
    st.on = true;
    st.head = head;
    st.v = V_LINE;
    for (const m of cars) {
      const o = m.userData;
      if (o.state !== 'loose') {
        o.state = 'on';
        o.live = o.cell;
      }
      o.pos.y = -999;
    }
    G.loop('train', 0, 0.9);
  }
  /** the viaduct is crossed more slowly in front of a newcomer, and again more slowly when he has lost it once */
  const vBridge = () => nov() ? V_BRIDGE * (G.fails ? 0.62 : 0.8) : V_BRIDGE;
  /** what a newcomer is told and shown, one thing at a time, and only when it is needed */
  function guide(dt) {
    const t = S.focus, ph = st.phase, glass = S.sc > 0.9;
    first.step(dt);
    first.show(S.play && t?.on ? t : null);
    if (!S.play) return;
    if (ph === 'watch' && !S.hits) {
      st.seen = glass ? (st.seen || 0) + dt : Math.min(st.seen || 0, 0.3);
      if (st.t > 0.1) G.hint('first');
      if (st.seen > 0.35) G.hint('go');
      if (S.misses > 0 && !glass) G.hint('dot');
    } else if (ph === 'watch') { G.hintDone('first'); G.hintDone('hold'); G.hintDone('go'); G.hintDone('dot'); }
    else if (ph === 'train') {
      if (st.t > 0.5) G.hint('cell');
      if (cells() < 4) G.hintDone('cell');
    }
  }
  function story(dt) {
    st.t += dt;
    if (nov()) guide(dt);
    st.slow = damp(st.slow, st.phase === 'bridge' && st.wreck < 0 && cars[0].userData.pos.x < STEEL[1] + 4 ? 1 : 0, 3.2, dt);
    if (!S.play) return;
    if (st.phase === 'watch') {
      if (!nov() && st.t > 1.2) G.hint('aim');
      if (!nov() && S.shots > 0) {
        G.hintDone('aim');
        if (S.zoomed) G.hintDone('zoom');
        else if (alive() < EARLY) G.hint('zoom');
      }
      // it lets them know
      if (!st.whistle && (alive() <= 1 || st.t > 24)) {
        st.whistle = 1;
        play('horn', { volume: 0.5 });
      }
      if (flip && !st.sent && st.t > 1.4) {
        st.sent = true;
        drones.launch(3);
        drones.launch(4, 2.4);
        play('horn', { volume: 0.22, rate: 1.7 });
      }
      if ((!flip || st.sent) && !alive() && !G.flight.fl.on && G.flight.fl.after < 0 || st.t > (nov() && !S.hits ? 75 : 34)) {
        rollOut(210);
        go('train');
        G.hintDone('zoom');
        G.checkpoint(1);
        play('horn', { volume: 0.5, delay: 1.2 });
        if (!nov()) G.hint('lead');
      }
    } else if (st.phase === 'train') {
      if (cells() < 4) G.hintDone('lead');
      if (!cells()) st.v = damp(st.v, 96, 0.9, dt);
      st.danger = clamp((st.head - 210) / (TUNNEL[0] - 210), 0, 1) * 0.35;
      // without its cells there is nothing left to shoot at on it: while it runs for the tunnel, the hunters are already on their way
      if (st.head > TUNNEL[0] + 120 || !cells() && st.t > 1 && !G.flight.fl.on && G.flight.fl.after < 0 && (st.bare += dt) > 1.6) {
        go('hunt');
        G.hintDone('lead');
        G.hint(nov() ? 'come' : G.gun.inp.mouse ? 'breath' : 'cancel');
        play('horn', { volume: 0.22, rate: 1.7 });
        if (flip) rise();
        else {
          drones.launch(3);
          drones.launch(4, 2.6);
        }
      }
    } else if (st.phase === 'hunt') {
      // it waits inside; two hunters come for the rifle
      const left = drones.alive(late), wait = TUNNEL[0] + 170;
      st.danger = 0.35;
      st.v = left && st.head >= wait ? 0 : damp(st.v, cars[0].userData.hidden && !left ? 170 : 96, 1.4, dt);
      if (left) st.head = Math.min(st.head, wait);
      if (!left && !G.flight.fl.on && G.flight.fl.after < 0) {
        G.hintDone('breath');
        G.hintDone('cancel');
        G.hintDone('come');
        st.late += dt;
        // nobody sees it in there: it need not drive the whole way through the rock
        if (cars.every((m) => m.userData.state !== 'on' || m.userData.hidden)) st.head = Math.max(st.head, TUNNEL[1] + 80);
        if (st.head > TUNNEL[1] - 30) {
          go('bridge');
          G.checkpoint(2);
          G.hint(nov() ? 'core' : 'last');
          st.loopHeart = G.loop('heart', 0.8);
          play('horn', { volume: 0.5, rate: 0.9 });
        }
      }
    } else if (st.phase === 'bridge') {
      // right after a new start the engine stands nowhere yet: its old place, behind the bridge, must not count
      const x = cars[0].userData.pos.y > 0 ? cars[0].userData.pos.x : 260;
      // it comes out of the rock at full speed and slows down for the viaduct
      st.v = damp(st.v, lerp(vBridge(), 95, sstep(STEEL[1] - 6, STEEL[1] + 44, x)), x > STEEL[1] ? 5 : 3, dt * S.ts);
      st.danger = clamp(0.4 + 0.6 * (236 - x) / (236 - STEEL[0]), 0, 1);
      if (x < STEEL[0] - 6) {
        go('lost');
        st.v = V_BRIDGE;
        play('horn', { volume: 0.7, rate: 0.8 });
        G.stopLoop('heart', 1);
        G.fail('escaped');
      }
    }
  }

  // ================================================================ the fall
  const wk = { real: 0, t: 0, hit: 0, base: vec(), to: vec(), cut: -1, quake: 0, sm: 0, bd: 0, st: 0, roar: false }, FP = vec(),
    FQ = new THREE.Quaternion(), look = vec(), YAW90 = new THREE.Quaternion().setFromAxisAngle(YUP, Math.PI / 2);
  function startWreck() {
    S.cam = 'film';
    S.play = false;
    go('fall');
    G.finish();
    st.wreck = 0;
    Object.assign(wk, { real: 0, t: 0, hit: 0, cut: -1, quake: 0, roar: false, leap: 0 });
    wk.base.copy(cam.position);
    wk.to.copy(G.flight.fl.to);
    st.dx = cars[0].userData.pos.x - wreck.js.x0;
    const p = wk.to;
    fx.shock(p, 0.030);
    play('clang', { volume: 0.8, rate: 0.7 });
    play('burst', { volume: 1, rate: 0.62, delay: 0.05 });
    fx.burst(p, V4.set(-8, 2, 14), { n: 150, speed: 46, size: 0.15, fire: 20, scale: 2.4, dark: 12 });
    fx.debris([0, 1, 2], 44, p, V4.set(-6, 4, 18), 30, 1.5, 14);
    fx.flash(p.x, p.y, p.z, 130, [9, 4.2, 1.5], 0.45);
    place.loosen(true);
    G.stopLoop('train', 0.3);
    G.stopLoop('heart', 0.4);
  }
  function wreckPose(t) {
    for (let k = 0; k < 11; k++) {
      const m = cars[k], o = m.userData;
      if (o.state === 'loose' || o.state === 'gone') continue;
      o.state = 'fall';
      film.get(k, t, FP, FQ);
      FP.set(FP.x + st.dx * (1 - sstep(0, 3, t)), DECK + FP.y, Z + FP.z);
      o.old ||= vec();
      o.old.copy(o.pos);
      o.pos.copy(FP);
      metals.put(m, FP, FQ.multiply(YAW90));
    }
    ids.forEach((id, i) => { film.get(11 + i, t, FP, FQ); place.span.bone(id, FP, FQ); });
  }
  /** r: real seconds since the hit. The world creeps at first, then runs */
  const rate = (r) => r < 1.2 ? lerp(0.035, 0.07, r / 1.2) : lerp(0.07, 1.0, sstep(1.2, 2.05, r));
  const CUTS = [4.6, 8.0, 11.0], LEAP = [0.85, 0.4];   // s after the hit: two cuts and the last picture; and how much of the world each cut leaves out
  function wreckStep(dt) {
    const r = wk.real += dt, w = dt * rate(r) + (wk.leap < 2 && r > CUTS[wk.leap] ? LEAP[wk.leap++] : 0), t0 = wk.t, t = st.wreck = wk.t = Math.min(film.end, wk.t + w);
    wreckPose(t);
    lidsStep();
    const pieces = place.pieces, bone = place.span;
    for (const m of cars) {
      const o = m.userData;
      if (o.state !== 'fall') continue;
      if (w > 0) o.vel.copy(o.pos).sub(o.old).multiplyScalar(1 / w);
      o.roll += o.vel.length() * w * (t < 6 ? 1 : 0);
      o.heat = o.k ? Math.max(0.15, 1 - t * 0.25) : 1.5;
      o.flash = damp(o.flash, 0, 4, w);
      if (o.live && t > 6.5 + o.k * 0.22) {
        o.live = false;
        o.heat = 0.1;
        V3.set(0, 6, 0).applyMatrix4(m.matrix);
        fx.burst(V3, V4.set(0, 6, 4), { n: 26, speed: 40, cold: 1, size: 0.2, fire: 6, scale: 3.2, dark: 2 });
        fx.flash(V3.x, V3.y, V3.z, 170, [2.5, 6, 7.5]);
        play('burst', { volume: 0.5, rate: 0.9 });
      }
    }
    // joints that open
    letgo.forEach((q, i) => {
      if (q <= t0 || q > t) return;
      const [x, y, z] = pieces[ids[i]].c, stone = x > 112 || x < -118;
      if (stone || i % 2) fx.dust(x, y, z + 6, stone ? 6 : 2, stone ? 6.5 : 3, 0.3, stone ? STONE : GREY);
      for (let k = 0; k < (stone ? 9 : 2); k++) fx.scrap(
        stone ? 3 : 2, x + (R() - 0.5) * 14, y + (R() - 0.5) * 12, z + 6, (R() - 0.5) * 14, R() * 7, 2 + R() * 10,
        stone ? 0.9 + R() * R() * 3.4 : 0.9 + R() * 1.4, 12
      );
      if (!stone) for (let k = 0; k < 7; k++) fx.spark(x + (R() - 0.5) * 16, y, z + 6, (R() - 0.5) * 22, R() * 12, R() * 16, 0.9 + R(), 0.16);
    });
    // things that land
    for (; wk.hit < film.hits.length && film.hits[wk.hit].t <= t; wk.hit++) {
      const h = film.hits[wk.hit], car = h.body < 11 ? h.body : -1;
      if (car >= 0 && cars[car].userData.state !== 'fall') continue;
      const wet = h.y < 14 && Math.abs(h.x + 25) < 46, g = Math.max(h.y - 5, 0);
      if (fx.count < 330) fx.dust(h.x, g, h.z, car >= 0 ? 7 : 3, 10 + h.v * 0.20, wet ? 2.6 : 1.5, wet ? SPRAY : DUST);
      for (let i = 0; i < (h.v > 25 ? 6 : 3); i++) fx.scrap(
        3, h.x + (R() - 0.5) * 20, g + 3, h.z + (R() - 0.5) * 14, (R() - 0.5) * 24, 10 + R() * 20, (R() - 0.3) * 24, 1.0 + R() * 2.6, 9
      );
      if (wet) for (let i = 0; i < 14; i++) fx.spark(
        h.x + (R() - 0.5) * 16, 3, h.z + (R() - 0.5) * 16, (R() - 0.5) * 22, 16 + R() * 26, (R() - 0.5) * 22, 1.6 + R(), 0.30, 2
      );
      if (car === 0) {
        fx.burst(V4.set(h.x, g + 8, h.z).clone(), A1.set(0, 16, 6), { n: 60, speed: 60, size: 0.3, fire: 18, scale: 5.5, dark: 8 });
        fx.flash(h.x, g + 20, h.z, 260, [12, 5.5, 2]);
        G.kick(3, 1);
        play('crash', { volume: 1, rate: 0.7 });
      } else if (h.v > 34 && wk.quake <= 0) {
        wk.quake = 0.55;
        G.kick(0.9, R() - 0.5);
        play('crash', { volume: 0.55, rate: 0.8 + R() * 0.35, pan: clamp((h.x - cam.position.x) / 260, -0.8, 0.8) });
      }
    }
    wk.quake -= dt;
    if (t > 0.2 && !wk.roar) {
      wk.roar = true;
      play('collapse', { volume: 1, fadeIn: 0.4 });
      play('horn', { volume: 0.35, rate: 0.55 });
    }
    const e = cars[0].userData;
    if ((wk.sm -= w) < 0 && t < 8.5) {
      wk.sm = 0.07;
      V3.set(-3, 8, (R() - 0.5) * 9).applyMatrix4(cars[0].matrix);
      fx.blow(V3.x, V3.y, V3.z, e.vel.x * 0.35, e.vel.y * 0.35 + 5, e.vel.z * 0.35 + 2, 3.8, 8.5, 4.5, SMOKE, { heat: 1.15, rise: 6, alpha: 1 });
      for (let i = 0; i < 3; i++) fx.spark(V3.x, V3.y, V3.z, e.vel.x + (R() - 0.5) * 26, e.vel.y + R() * 24, e.vel.z + R() * 20, 1 + R(), 0.16);
    }
    if ((wk.bd -= w) < 0 && t > 4.2 && t < 12.5) {
      wk.bd = 0.09;
      const grow = sstep(4.2, 8.5, t);
      fx.blow(
        10 + (R() - 0.5) * 230, 8 + R() * 26, -1232 + (R() - 0.4) * 76, (R() - 0.5) * 9, (12 + R() * 22) * (0.5 + grow * 0.6), 3 + R() * 6,
        19 + grow * 10, 9, 7.5, R() < 0.35 ? STONE : DUST, { heat: -0.8, alpha: 0.86, drag: 0.30, rise: 2 }
      );
    }
    if ((wk.st -= w) < 0 && t > 3.7) {
      wk.st = 0.035;
      const i = Math.floor(R() * ids.length), c = pieces[ids[i]], b = bone.at(ids[i]);
      if (c.stone && letgo[i] < t && c.c[1] + b.y > 20) {
        fx.blow(
          c.c[0] + b.x + (R() - 0.5) * c.h[0], c.c[1] + b.y + c.h[1] * 0.6, c.c[2] + b.z + 3, (R() - 0.5) * 3, -6, 1 + R() * 3, 5 + R() * 4, 6.5,
          3.6, STONE, { heat: -0.8, alpha: 0.8, drag: 0.8 }
        );
        fx.scrap(
          3, c.c[0] + b.x + (R() - 0.5) * c.h[0] * 2, c.c[1] + b.y + (R() - 0.5) * c.h[1] * 2, c.c[2] + b.z + c.h[2], (R() - 0.5) * 9, R() * 5,
          R() * 8, 0.6 + R() * 1.8, 9
        );
      }
    }
    wreckCam(r, t);
    if (r > CUTS[2]) startQuiet();
  }
  function wreckCam(r, t) {
    const P = cam.position, tall = core.view.tall;
    let fov = 58, shake = sstep(0.2, 2, t) * 0.10;
    if (r < CUTS[0]) {
      const a = sstep(0, 1.4, r), b = sstep(1.2, 4.6, r);
      P.copy(wk.base).lerp(V3.set(4, 331.5, -1207), a);
      P.lerp(V4.set(58, 356, -1062), b);
      look.copy(wk.to).lerp(V3.set(-24, 306 - b * 16, Z), sstep(0.7, 3.6, r));
      fov = lerp(50, 62, b);
      if (r < 0.2) shake = 0.5;
    } else if (r < CUTS[1]) {
      const q = (r - CUTS[0]) * 1.1;
      P.set(-84 + q * 3.2, 104 - q * 2.5, -1128 + q * 2);
      look.set(26 - q * 5, 236 - q * 27, Z + 2);
      fov = 64;
    } else {
      const q = (r - CUTS[1]) * 1.1;
      P.set(-172 + q * 5, 398 + q * 1.5, -968 + q * 3);
      look.set(44, 186 - q * 9, Z);
      fov = 54;
    }
    const n = r < CUTS[0] ? 0 : r < CUTS[1] ? 1 : 2;
    if (n !== wk.cut) {
      wk.cut = n;
      S.kick = S.kickV = 0;
    }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.25;
    cam.up.set(G.reduced ? 0 : Math.sin(S.t * 0.5) * 0.02, 1, 0);
    cam.lookAt(look);
    cam.fov = fov * (tall ? 1 : 0.80);
  }
  // after it: the wreck in the river. The lamps of the engine flicker and go out; then each of its three funnels has one last puff
  const qt = { t: 0, m: 0, puff: 0 };
  function startQuiet() {
    S.cam = 'quiet';
    go('quiet');
    Object.assign(qt, { t: 0, m: 0, puff: 0 });
    S.kick = S.kickV = 0;
    place.eagles.forEach((m, i) => {
      m.userData.ring = [-70 + i * 34, 104 + i * 18, -1300 - i * 24, 40 + i * 10];
      m.userData.s = 3.4;
    });
  }
  function quietStep(dt) {
    const t = qt.t += dt, tall = core.view.tall, m = cars[0].matrix;
    wk.t = Math.min(film.end, wk.t + dt);
    wreckPose(wk.t);
    const on = t < 3.4 ? 0.85 + 0.15 * Math.sin(t * 11) : t < 5.0 ? (Math.sin(t * 43) + Math.sin(t * 71) > lerp(-1.0, 1.3, (t - 3.4) / 1.6) ? 1 : 0.06) : 0;
    cars[0].userData.heat = 0.10 + 1.5 * on;
    if ((qt.m -= dt) < 0) {   // steam where the hot boiler lies in the water
      qt.m = 0.13 + t * 0.02;
      V3.set(-5 - R() * 2, 3 + R() * 5, -12 + R() * 26).applyMatrix4(m);
      fx.blow(V3.x, Math.max(V3.y, 1), V3.z, 1.4, 3.6 + R() * 3, (R() - 0.5) * 2, 1.5, 3.4, 3.4, SPRAY, { heat: -0.7, rise: 2.5, alpha: 0.46, drag: 0.6 });
    }
    if (qt.puff < 3 && t > 5.7 + qt.puff * 0.42) {
      V3.set(0, 14.4, -10.0 + 3.4 * qt.puff++).applyMatrix4(m);
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; fx.blow(V3.x, V3.y, V3.z, Math.cos(a) * 3.4, 7.5, Math.sin(a) * 3.4, 0.7, 1.7, 2.6, GREY, { heat: -0.5, rise: 1.5, drag: 0.9, alpha: 0.8 }); }
      play('burst', { volume: 0.09, rate: 2.3 + qt.puff * 0.15 });
    }
    const e = sstep(0, 16, t), b = Math.sin(t * 0.13) * 0.8 * sstep(8, 20, t);
    if (tall) { cam.position.set(-91 - 3 * e + b, 7.5 + 4 * e, -1164 + 3 * e); look.set(-55, 4, -1193); cam.fov = 60; }
    else { cam.position.set(-88 - 4 * e + b, 7 + 4 * e, -1165 + 3 * e); look.set(-50, 5, -1192); cam.fov = 46; }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    if (t > 1.1) G.end();
  }

  // ================================================================ the rides: which hits the camera follows
  const LONG = {
    // through the canyon, past an eagle, between the struts, into the fire
       film: true, slow: 0.008, arc: 9, side: 1.6, rate: 0.7, blink: [3.62, 4.0], follow: true, aim: (out) => out.set(-3.9, 7.55, 0).applyMatrix4(cars[0].matrix), keys: (D) => [[0, 172], [0.85, 176.5], [1.35, 214], [1.9, 392], [2.2, 424], [2.8, 435], [3.05, 480], [3.62, 1010], [4.1, 1130], [4.5, D - 52], [5.5, D - 13], [6.3, D]], cams: [
         [0, -2.5, 0.30, 1.9, 40], [0.8, -2.7, 0.55, 0.7, 42], [1.4, -1.0, 0.62, -4.6, 66], [2.3, 0.7, 0.10, -4.8, 58], [2.7, 0.9, 0.25, -4.8, 56],
         [3.2, 0.4, 0.75, -4.6, 72], [4.1, -0.9, 0.7, -4.6, 72], [4.6, -1.0, 0.35, -5.0, 56], [5.5, -0.75, 0.42, -5.4, 50],
         [6.3, 0.4, 0.5, -6.4, 50]
       ], events: [[1.9, () => play('eagle', { volume: 0.7, rate: 0.8 })]], each(fl) {
      const q = 432, g = fl.t - 2.45;
      FP.copy(fl.from).lerp(fl.to, q / fl.D);
      FP.y += Math.sin(Math.PI * q / fl.D) * 9;
      FP.addScaledVector(fl.r, 3.1 + g * 1.2).addScaledVector(fl.u, 1.0 + g * 0.6).addScaledVector(fl.dir, 2.5 + 2.0 * g);
      place.poseEagle(0, FP, Math.atan2(-fl.dir.x, -fl.dir.z) + 0.9, 0.55, 1.55, fl.t * 4.6 + 1);
    },
  };

  // ================================================================ before the game: the train on its line, for ever
  const at = vec();
  function attract(dt) {
    st.attract += dt;
    const t = st.attract;
    if (!st.on) rollOut(1850);
    st.v = 21;
    if (st.head > place.LINE_L + 290) st.head = 1480;   // round and round, always a train on the viaduct
    const tall = core.view.tall, sway = Math.sin(t * 0.07), rise = Math.sin(t * 0.053 + 1);
    if (tall) {
      cam.position.set(-46 + sway * 26, 372 + rise * 16, -880 + Math.cos(t * 0.045) * 30);
      at.set(6 + sway * 8, 306, Z);
      cam.fov = 58;
    } else {
      cam.position.set(-96 + sway * 40, 352 + rise * 14, -930 + Math.cos(t * 0.045) * 34);
      at.set(-6 + sway * 10, 292, Z);
      cam.fov = 44;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    G.aside(0.36);
  }

  const targets = [...drones.targets, ...tCell, tDrum, tCore, ...bells.map((b) => b.target)];
  return {
    id: 'c1', own, first, targets, st, cars, sentries, light: 'noon', help: 1.35, windMarks: 0, pause: 0.9, bells,
    /** which camera of the finish is on, and for how long the finish has been running */
    get cut() {
      return { n: wk.cut, seconds: wk.real };
    },
    get danger() {
      return st.danger;
    },
    get stage() {
      return st.phase;
    },
    /** the row of rings on the page: how many in this part, how many remain */
    count(s) {
      const p = st.phase;
      if (p === 'watch') {
        s.targets = EARLY;
        s.targetsLeft = flip && !st.sent ? EARLY : alive();
      } else if (p === 'train') {
        s.targets = 4;
        s.targetsLeft = cells();
      } else if (p === 'hunt') {
        s.targets = LATE;
        s.targetsLeft = drones.alive(late);
      } else {
        s.targets = 1;
        s.targetsLeft = st.wreck >= 0 ? 0 : 1;
      }
    },
    // wind is something for those who hit already: a newcomer meets it in the second mission
    wind: (w) => nov() ? 0.4 : 2.4 + Math.sin(w * 0.19 + 0.6) * 1.1 + (st.phase === 'bridge' ? 0.6 : 0),
    /** speed of the world while the player looks: a held breath on the viaduct */
    slowmo: () => lerp(1, 0.34, st.slow), pulse: (t) => st.phase === 'bridge' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, story, aimTargets, ride: (t) => t.kind === 'core' ? LONG : t.bell || t.kind === 'drum' || t.kind === 'cell' ? null : (t.kind === 'sentry' ? drones.alive('sentry') === 1 : drones.alive('hunter') === 1 && t.dist > 200) ? SHORT : null, ready: (t) => t.kind === 'hunter' ? t.dist < 980 : t.kind === 'cell' ? t.dist < 1290 && Math.abs(t.ay) < 1.05 : true, move(w) {
      trainStep(w);
      drones.step(w);
      for (const b of bells) b.step(w);
      flags.step(w, S.wind);
    },
    /** back to the start (0), to the arrival of the train (1) or to the viaduct (2) */
    begin(n) {
      Object.assign(st, { phase: 'watch', t: 0, on: false, head: 210, v: V_LINE, slow: 0, wreck: -1, late: 0, whistle: 0, danger: 0, dx: 0, sent: false, bare: 0, seen: 0 });
      first.reset();
      place.span.reset();
      place.loosen(false);
      wheel.userData.pos = null;
      for (const m of cars) Object.assign(m.userData, { state: 'on', live: false, flash: 0, body: null, torn: false, wait: 0, lag: 0, v_: 0 }), (m.userData.pos.y = -999);
      for (let i = 0; i < 5; i++) drones.set(i, i > 2 || flip ? 'wait' : n ? 'gone' : 'on');
      place.eagles.forEach((m, i) => {
        m.userData.ring = [[-34, 474, -330, 62], [40, 470, -520, 84], [-70, 482, -640, 70]][i];
        m.userData.s = 3.0 - i * 0.35;
      });
      for (const b of bells) b.reset(n > 0);
      if (n === 1) {
        rollOut(210);
        go('train');
      }
      if (n === 2) {
        rollOut(TUNNEL[1] + 70);
        go('bridge');
        for (const m of cars) if (m.userData.cell && st.saved && !st.saved[m.userData.k]) Object.assign(m.userData, { state: 'gone', live: false });
        st.v = 95;
        G.loop('heart', 0.8);
      }
    },
    remember(n) {
      st.saved = cars.map((m) => m.userData.live);
    },
    frame() {
      // what a view that nobody turns looks at
      const t = S.focus, home = -7.2 * RAD, o = cars[0].userData;
      // a newcomer with a mouse begins looking at his first drone: his first click has it in the glass
      if (st.phase === 'watch' && !t && nov() && !core.view.tall && G.gun.inp.mouse) { V3.set(-7, 459, -150); return { y: G.gun.yawOf(V3), p: G.gun.pitchOf(V3) }; }
      if (st.phase === 'watch' && t) return { y: t.ay * 0.72, p: lerp(home, t.ap - 5.5 * RAD, 0.35) };
      if (st.phase === 'hunt' && t) return { y: t.ay * 0.85, p: lerp(home, t.ap - 3 * RAD, 0.6) };
      if (st.phase === 'train') return { y: t?.on && t.kind === 'cell' ? t.ay - 0.045 : o.hidden ? 0.10 : o.pos.y > 0 ? G.gun.yawOf(o.pos) * 0.9 : 0.9, p: -8.2 * RAD };
      if (st.phase === 'bridge') return { y: G.gun.yawOf(o.pos) * 0.8, p: -7.4 * RAD };
      return { y: core.view.tall ? 0.5 * RAD : 2.0 * RAD, p: home };
    },
    film: wreckStep, quiet: quietStep, attract, opening: {
      /** the engine comes out of its tunnel, lamps on; when one is back at the rifle it has not been there yet */
      begin(quick) { if (!quick && !st.on) { st.there = true; st.on = true; st.head = TUNNEL[1] + 90; st.v = 20; } },
      end() { if (!st.there) return; st.there = false; if (st.phase === 'watch') { st.on = false; st.head = 210; st.v = V_LINE; for (const m of cars) m.userData.pos.y = -999; } },
      hero(t, P, K) { place.lineAt(TUNNEL[1] + 138 - t * 3, P); P.y += 5 + t * 2; P.z += 17; place.lineAt(TUNNEL[1] + 84 + 20 * Math.min(t, 1.4), K); K.y += 7; return core.view.tall ? 64 : 50; }
    },
    /** lamps that can be seen from far away */
    lamps(glow) {
      drones.lamps(glow);
      const tw = 0.8 + 0.2 * Math.sin(S.w * 6);
      for (const m of cars) {
        const o = m.userData;
        if (o.live && o.state === 'on' && o.pos.y > 0 && !o.hidden) {
          const f = S.focus?.m === m ? 1.25 : 0.6;
          glow(V3.set(0, 6.25, 0).applyMatrix4(m.matrix), 7.5, 0.25 * f, 1.5 * f * tw, 1.9 * f * tw, 7);
        }
      }
      if (tCore.on && lidGap(S.w) > 0.6) glow(tCore.pos, 6, 2.6 + 1.6 * G.beat(S.t), 0.6 + 0.4 * G.beat(S.t), 0.08, 4);
    },
    /** which machines are in the picture, and which mesh they need. near: size on the screen from which detail counts */
    look(visible) {
      drones.look(visible);
      for (const m of cars) {
        const o = m.userData;
        visible(m, (o.state === 'loose' && !o.torn || o.state === 'fall' || (o.state === 'on' && o.pos.y > 0)) && o.pos.y > -100, 24, st.wreck >= 0 ? 0.13 : 0.17);
      }
      for (const m of lids) visible(m, !m.userData.gone && !!m.userData.pos, 4, 0);
      visible(wheel, S.cam === 'quiet' && !!wheel.userData.pos, 4, 0);
      for (const b of bells) visible(b.mesh, true, 3, 0);
    },
    /** what the small shadow map should follow: [place, half width] */
    shadowAt(out) {
      if (S.cam === 'quiet') { out.set(-50, 10, -1190); return 62; }
      if (st.wreck >= 0) {
        out.set(0, 170, Z);
        return 235;
      }
      if (S.focus?.on && (S.sc > 0.5 || S.cam === 'flight')) {
        out.copy(S.focus.pos);
        return S.focus.kind === 'sentry' || S.focus.kind === 'hunter' ? 9 : 62;
      }
      if (st.on && cars[5].userData.pos.y > 0) {
        out.copy(cars[5].userData.pos);
        return 175;
      }
      const s = sentries.find((m) => m.userData.state === 'on');
      out.copy(s ? s.userData.pos : V3.set(0, 300, -600));
      return 60;
    },
    /** loops: name -> [volume, rate, pan] */
    sounds() {
      const e = cars[4].userData, d = Math.max(200, e.pos.y > 0 ? e.pos.distanceTo(cam.position) : 1500);
      return { train: [
        st.wreck >= 0 || !st.on ? 0 : clamp(420 / d, 0, 1) * (cars[0].userData.hidden ? 0.5 : 1) * (S.sc > 0.5 ? 1 : 0.7), 0.95, G.pan(e.pos)
      ], rotor: drones.sound() };
    },
    dispose() {
      fx.lane.deep = fx.lane.wide = undefined;
      own.dispose();
    },
  };
}
