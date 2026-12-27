// Today's bullet: one small target somewhere in the place of the day, one bullet, no hurry. The camera flies with the bullet, whether it hits or not. What stands where, how it moves and what a shot is worth is in daily.js.
// Files: daily.bin (dev/canyon-sniper/make_daily.py), props.bin (the bell), train.bin only on days with a drone.
// Another place joins in with an entry in daily-spots.js. A new kind of target needs its motion in daily.js (KINDS) and its look here (BUILD).
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { loosen, createTumbler } from './bodies.js';
import { DUST, SPRAY } from './fx.js';
import { scoreOf, starsOf, targetAt, windOf } from './daily.js';

const REACH = 1.25;   // the target counts a little bigger than it is; gun.js uses the same number for `exact`
const GRID = 7.5;     // metres the real rock may stand above place.ground(), and a little more

export function createDaily(G, { daily, train }) {
  const { S, fx, metals, core, play, R, cam, place } = G, own = core.scope(), p = G.level.plan, tumble = createTumbler(G);
  const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V3 = vec(), V4 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), XAX = vec(1, 0, 0), ZAX = vec(0, 0, 1), HALF = vec(1.4, 1, 1.4), at3 = [0, 0, 0];
  own.pack(daily);
  const mat = metals.metal(own, {}), things = [], foot = vec(p.x, p.y, p.z), toEye = Math.atan2(G.gun.EP.x - p.x, G.gun.EP.z - p.z);   // so that a thing that looks along +z faces the rifle
  const thing = (name, pack = daily, reach = 12, m_ = mat) => {
    const m = metals.machine(own, pack, name, m_);
    Object.assign(m.userData, { pos: foot.clone(), sand: 0.35, seed: things.length * 0.37, reach: reach * p.k });
    things.push(m);
    return m;
  };
  const t = { kind: 'daily', on: false, pos: vec(), vel: vec(), aim: vec(), r: p.r, view: p.view, ring: 0.7, slow: 1.7, sound: 'bell', rate: 0.9 + 0.4 * (p.n % 5) / 5, follow: (T, out) => (targetAt(p, st.w + T, at3), out.fromArray(at3)) };
  const st = { phase: '', t: 0, w: 0, hit: -1, spin: 0, attract: p.n % 7, score: 0, off: 0, body: null, gone: 0, up: 0 };

  // ================================================================ the targets. Each gets step(w): w seconds of the world have passed; st.hit: seconds since the hit, -1 before
  const turnY = (m, x, y, z, a, tilt = 0) => metals.put(m, V3.set(x, y, z), Q1.setFromAxisAngle(YUP, a).multiply(Q2.setFromAxisAngle(ZAX, tilt)), p.k);
  const free = (w) => { st.spin = damp(st.spin, 0, 0.55, w); return st.spin; };
  const BUILD = {
    vane() {
      const post = thing('vane_post'), arrow = thing('vane_arrow', daily, 6);
      let extra = 0;
      turnY(post, p.x, p.y, p.z, p.from);
      return (w) => { extra += free(w) * w; turnY(arrow, p.x, p.y + p.high * p.k, p.z, -(p.from + p.turn * st.w) - extra, Math.sin(st.w * 9) * st.spin * 0.012); };
    },
    pump() {
      const tower = thing('pump_tower', daily, 9), tail = thing('pump_tail', daily, 6), wheel = thing('pump_wheel', daily, 4);
      let extra = 0, run = 0;
      turnY(tower, p.x, p.y, p.z, p.from);
      return (w) => {
        extra += free(w) * 0.4 * w;
        run += w * (0.7 + Math.abs(S.wind) * 0.22 + st.spin * 1.4);
        const a = -(p.way + Math.sin(p.from + p.pace * st.w) * p.swing) - extra, y = p.y + p.high * p.k;
        turnY(tail, p.x, y, p.z, a);
        V4.set(-0.95 * p.k, 0, 0).applyAxisAngle(YUP, a);
        metals.put(wheel, V4.add(V3.set(p.x, y, p.z)), Q1.setFromAxisAngle(YUP, a).multiply(Q2.setFromAxisAngle(XAX, run)), p.k);
      };
    },
    bell() {
      const right = vec(p.rx, 0, p.rz), a = Math.atan2(-p.rz, p.rx), wire = thing('wire', daily, 16), runner = thing('runner', daily, 3), bell = thing('bell', G.props, 4);
      bell.userData.sand = 0;
      for (const [s, h] of [[-1, p.a], [1, p.b]]) {
        const m = thing('mast10', daily, 14), len = -h;
        m.matrix.compose(V3.copy(right).multiplyScalar(14 * s).add(foot).setY(p.y + h), Q1.setFromAxisAngle(YUP, a), V4.set(1.1, len / 9.9, 1.1));
        m.matrixWorld.copy(m.matrix);
      }
      metals.put(wire, foot, Q1.setFromAxisAngle(YUP, a));
      return (w) => {
        free(w);
        const s = Math.sin(p.from + p.pace * st.w) * p.reach, sag = 0.7 * (1 - (s / 14) ** 2), rock = Math.sin(p.beat * st.w) * p.rock + Math.sin(st.w * 6.5) * st.spin * 0.055;
        V3.copy(right).multiplyScalar(s).add(foot);
        V3.y -= sag;
        metals.put(runner, V3, Q1.setFromAxisAngle(YUP, a), p.k * 0.9);
        metals.put(bell, V3.setY(V3.y - 0.12 * p.k), Q1.multiply(Q2.setFromAxisAngle(ZAX, rock)), p.k * 0.98);
      };
    },
    buoy() {
      const m = thing('buoy', daily, 7);
      let foam = 0;
      return (w) => {
        free(w);
        const roll = Math.sin(p.roll * st.w) * p.lean + Math.sin(st.w * 4.6) * st.spin * 0.05;
        m.userData.heat = st.hit < 0 ? 1.1 + 0.25 * Math.sin(st.w * 2.2) : Math.max(0, 1 - st.hit * 3) * 2;
        metals.put(m, V3.set(p.x, p.y + Math.sin(p.pace * st.w) * p.rise, p.z), Q1.setFromAxisAngle(YUP, 0.6).premultiply(Q2.setFromAxisAngle(ZAX, -roll)), p.k);
        if ((foam -= w) < 0) { foam = 0.5; fx.blow(p.x + (R() - 0.5) * 3, p.y + 0.4, p.z + (R() - 0.5) * 3, S.wind * 0.1, 0.3, 0, 0.7, 0.9, 1.6, SPRAY, { alpha: 0.35, heat: -0.7 }); }
      };
    },
    cart() {
      const cart = thing('cart', daily, 7), sign = thing('sign', daily, 3), A = vec(), B = vec(), C = [0, 0, 0];
      let extra = 0;
      return (w) => {
        extra += free(w) * 1.6 * w;
        targetAt(p, st.w, at3);
        targetAt({ ...p, from: p.from + 0.06 }, st.w, C);
        A.fromArray(at3);
        B.fromArray(C).sub(A).setY(0);
        const L = p.line, a = B.length() > 0.05 ? Math.atan2(-B.z, B.x) : Math.atan2(-(L.at(-1)[2] - L[0][2]), L.at(-1)[1] - L[0][1]);
        metals.put(cart, V3.set(A.x, p.y - 0.15, A.z), Q1.setFromAxisAngle(YUP, Math.cos(p.from + p.pace * st.w) < 0 ? a + Math.PI : a));
        metals.put(sign, A, Q1.setFromAxisAngle(YUP, toEye + extra), p.k);
      };
    },
    balloon() {
      const m = thing('balloon', daily, 14);
      let v = 0;
      return (w) => {
        targetAt(p, st.w, at3);
        if (st.hit >= 0) { v = damp(v, 7, 0.5, w); st.up += v * w; } else v = 0;      // its light is out, and up it goes
        m.userData.heat = st.hit < 0 ? 1 + 0.2 * Math.sin(st.w * 7) : 0.05;
        metals.put(m, V3.fromArray(at3).setY(at3[1] + st.up), Q1.setFromAxisAngle(YUP, st.w * 0.12).multiply(Q2.setFromAxisAngle(ZAX, S.wind * 0.012 + Math.sin(st.w * 0.9) * 0.03 + Math.sin(st.w * 8) * st.spin * 0.01)), p.k);
        free(w);
      };
    },
    drone() {
      own.pack(train);
      const m = thing('sentry', train, 6, metals.metal(own, { MOVES: 1 })), o = m.userData, was = vec();
      o.sand = 0.12;
      return (w) => {
        if (st.hit >= 0 && st.body) {
          if (st.gone) return;
          tumble(st.body, HALF, w);
          metals.put(m, st.body.p, st.body.q, p.k * 0.55);
          o.heat = 0.2;
          if (st.body.p.y < place.ground(st.body.p.x, st.body.p.z) + GRID) { st.gone = 1; fx.burst(st.body.p, V4.set(0, 6, 0), { n: 40, speed: 24, fire: 3, scale: 0.6, dark: 0 }); }
          return;
        }
        targetAt(p, st.w + 0.1, at3);
        was.fromArray(at3);
        targetAt(p, st.w, at3);
        const bank = clamp((was.x - at3[0]) * 0.22, -0.4, 0.4);
        metals.put(m, V3.fromArray(at3), Q1.setFromAxisAngle(YUP, toEye + Math.sin(st.w * 0.45) * 0.3 + bank).multiply(Q2.setFromAxisAngle(ZAX, bank)), p.k * 0.55);
        o.heat = 0.9 + 0.25 * Math.sin(st.w * 5);
      };
    },
  };
  const build = BUILD[p.kind](), pose = (w) => { build(w); for (const m of things) m.userData.pos.setFromMatrixPosition(m.matrix); };

  function aimTargets() {
    targetAt(p, st.w, at3);
    t.on = S.play && st.hit < 0;
    t.pos.fromArray(at3);
    targetAt(p, st.w + 0.05, at3);
    t.vel.fromArray(at3).sub(t.pos).multiplyScalar(20);
  }

  // ================================================================ the bullet arrives
  function hit(q, dir) {
    if (q.miss) return astrayEnd(q, dir);
    st.hit = 0;
    st.spin = (R() < 0.5 ? -1 : 1) * 11;
    const c = V4.copy(t.pos).clone(), s = p.k;
    for (let i = 0; i < 90; i++) { const a = R() * TAU, u = R() * 2 - 1, v = 5 + R() * 15, h = Math.sqrt(1 - u * u); fx.spark(c.x, c.y, c.z, Math.cos(a) * h * v + dir.x * 6, u * v + 5, Math.sin(a) * h * v + dir.z * 6, 0.9 + R() * 1.7, 0.05 + R() * 0.05); }
    fx.flash(c.x, c.y, c.z, 40 * s, [11, 7.4, 2.4]);
    fx.debris([0, 1], 9, c, V3.copy(dir).multiplyScalar(6), 11, 0.32 * s, 7);
    play('bell', { volume: 0.9, rate: t.rate });
    play('bell', { volume: 0.4, rate: t.rate * 1.5, delay: 0.16 });
    if (p.kind === 'drone' || p.kind === 'balloon') play('burst', { volume: 0.7, rate: 1.3 });
    if (p.kind === 'drone') {
      fx.burst(c, t.vel, { n: 90, speed: 30, size: 0.07, fire: 5, scale: 0.42, dark: 0 });
      st.body = loosen(c.clone(), t.vel.clone().addScaledVector(dir, 9).add(vec(0, 5, 0)), Q1.setFromAxisAngle(YUP, toEye), vec(3, 7, 2));
    }
    if (p.kind === 'buoy') for (let i = 0; i < 14; i++) fx.blow(c.x, p.y + 1, c.z, (R() - 0.5) * 12, 6 + R() * 9, (R() - 0.5) * 12, 1.2, 3.0, 1.6, SPRAY, { fall: 9, alpha: 0.8, heat: -0.6 });
    showEnd();
  }
  const wk = { real: 0, cut: 0, to: vec(), dir: vec(), miss: false, over: false };
  function showEnd() {
    S.cam = 'film';
    S.play = false;
    wk.real = 0;
    wk.cut++;
    S.won = true;                 // not G.finish(): nothing but the shot counts here
    G.decide();
    st.phase = 'hit';
  }
  function astrayEnd(q, dir) {
    // where it lands, now or a moment later: dust, or a splash
    const b = q.lands;
    if (b) {
      if (b.y < 5) for (let i = 0; i < 16; i++) fx.blow(b.x, Math.max(b.y, 1.5), b.z, (R() - 0.5) * 6, 9 + R() * 13, (R() - 0.5) * 6, 0.9, 2.2, 1.5, SPRAY, { fall: 11, alpha: 0.85, heat: -0.6 });
      else { fx.dust(b.x, b.y - 2, b.z, 9, 1.7, 2.0); fx.debris([3, 4], 12, b, V3.set(0, 7, 0), 10, 0.6, 6); }
      G.thud('clang', b, 0.25, 0.7);
    }
    wk.miss = true;
    wk.over = false;
    wk.to.copy(q.pos);
    wk.dir.copy(dir).setY(dir.y * 0.25).normalize();
    S.cam = 'film';
    S.play = false;
    S.reason = 'missed';
    G.decide();
    wk.real = 0;
    wk.cut++;
    st.phase = 'missed';
  }
  /** how far from the rock the eye has to stay */
  const lift = (v, h = GRID + 4) => { v.y = Math.max(v.y, place.ground(v.x, v.z) + h); return v; };
  const eye = vec(), look = vec(), back = vec();
  function around(q, r, a, h, dt, k = 1) {
    // around a point, on the side of the rifle, where the view is free
    back.set(Math.sin(toEye + a), 0, Math.cos(toEye + a));
    V3.copy(q).addScaledVector(back, r).setY(q.y + h);
    lift(eye.lerp(lift(V3), k));
    cam.position.copy(eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(look.lerp(q, k));
  }
  function film(dt) {
    const r = wk.real += dt, tall = core.view.tall;
    if (!wk.miss) {
      const b = V4.copy(t.pos);
      if (st.body) b.lerp(st.body.p, 0.75);
      b.y += st.up * 0.9;
      if (r < 0.05) { eye.copy(cam.position); look.copy(cam.position).add(V3.set(0, 0, -20).applyQuaternion(cam.quaternion)); }
      around(b, (tall ? 15 : 13) * p.k * (1 + 0.10 * r), 0.55 + r * 0.10, 3.2 + r * 0.7, dt, 1 - Math.exp(-dt * 2.6));
      cam.fov = tall ? 52 : 42;
      if (r > 3.4) quietly();
      return;
    }
    // it has gone by: a look at where it went, then at what it was meant for, still turning in the light
    if (r < 0.05) { eye.copy(cam.position); look.copy(wk.to); }
    const D = wk.to.distanceTo(t.pos), past = D < 90, u = past ? sstep(0.1, 1.5, r) : sstep(1.0, 2.7, r), k = 1 - Math.exp(-dt * 2.2);
    V3.copy(wk.to).addScaledVector(wk.dir, -16);
    V3.y += 6;
    V4.copy(t.pos).addScaledVector(back.set(Math.sin(toEye + 0.5), 0, Math.cos(toEye + 0.5)), 18 * p.k).setY(t.pos.y + 4);
    if (D > 240) {
      // too far for one glide, there may be a mountain between: a cut
      if (r > 1.9 && !wk.over) { wk.over = true; wk.cut++; eye.copy(lift(V4)); look.copy(t.pos); }
      if (wk.over) { eye.lerp(lift(V4), k); look.lerp(t.pos, k); } else { eye.lerp(lift(V3), k); look.lerp(wk.to, k); }
    } else {
      eye.lerp(lift(V3.lerp(V4, u)), k);
      look.lerp(V4.copy(wk.to).lerp(t.pos, u), k);
    }
    lift(eye);
    cam.position.copy(eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = lerp(cam.fov, tall ? 50 : 40, k);
    if (r > 4.4) quietly();
  }
  const qt = { t: 0 };
  function quietly() {
    S.cam = 'quiet';
    qt.t = 0;
    qt.a = Math.atan2(eye.x - t.pos.x, eye.z - t.pos.z) - toEye;
    qt.r = Math.hypot(eye.x - t.pos.x, eye.z - t.pos.z);
    qt.h = eye.y - t.pos.y;
    G.end();
  }
  function quiet(dt) {
    qt.t += dt;
    const e = 1 - Math.exp(-qt.t * 0.35), q = V4.copy(t.pos);
    if (st.body) q.lerp(foot, 0.6);
    q.y += Math.min(st.up, 60) * 0.8;
    around(q, lerp(qt.r, 21 * p.k, e), qt.a * (1 - e) + (0.55 + Math.sin(qt.t * 0.09) * 0.5) * e, lerp(qt.h, 5.5, e), dt, 1 - Math.exp(-dt * 3));
  }
  function attract(dt) {
    st.attract += dt;
    const a = st.attract, tall = core.view.tall;
    around(t.pos, (tall ? 27 : 22) * p.k, 0.35 + Math.sin(a * 0.075) * 0.55, 4.5 + Math.sin(a * 0.11) * 2, dt);
    cam.fov = tall ? 54 : 40;
    G.aside(0.36);
  }

  // ================================================================ the ride beside the bullet: always the long one, and it takes as long as the target needs to get where it was aimed
  const ride = (D, dist) => ({
    film: true, slow: G.gun.airTime(dist) / 4.4, arc: 2.6, side: 0, rate: 0.78, after: 0, keys: () => D < 320 ? [[0, D * 0.12], [0.8, D * 0.22], [1.9, D * 0.52], [2.9, D * 0.80], [4.4, D]] : [[0, 36], [0.55, 58], [1.1, 104], [1.9, D * 0.42], [2.6, D * 0.68], [3.15, D - 62], [4.4, D]],      // a wild shot may end right in front of the ledge
    cams: [[0, 1.5, 0.5, -3.6, 54], [0.9, -1.2, 0.5, -3.2, 46], [1.9, -0.9, 0.7, -4.8, 66], [2.7, 0.8, 0.6, -4.6, 70], [3.2, 1.0, 0.45, -5.2, 54], [4.4, -1.7, 1.0, -9.5, 44]],
    events: [[1.6, () => play('eagle', { volume: 0.4, rate: 0.85 })]],
  });

  return {
    id: 'daily', own, targets: [t], st, plan: p, light: p.light, help: 1, windMarks: 1, pause: 0.9, bells: [], patient: true, get cut() { return { n: wk.cut, seconds: wk.real }; }, danger: 0, get stage() { return st.phase; },
    count(s) { s.targets = 1; s.targetsLeft = st.hit < 0 ? 1 : 0; },
    wind: () => windOf(p, st.w), slowmo: () => 1, filmRate: () => S.cam !== 'film' ? 1 : lerp(0.22, 1, sstep(0.2, 1.4, wk.real)), hit, aimTargets, ride: () => ride(t.dist, t.dist), ready: () => S.t > 1.2,
    /** a shot that meets nothing is followed just the same. shot: { end, dist } */
    astray(shot) {
      const [y, q] = G.gun.errorTo(t), path = (s, out) => out.copy(G.gun.EP).addScaledVector(shot.dir, s).addScaledVector(V4.set(-shot.dir.z, 0, shot.dir.x).normalize(), G.gun.driftAt(s)).setY(G.gun.EP.y + shot.dir.y * s - G.gun.dropAt(s)), end = vec();
      // the grid of heights lies up to six metres below the real rock: the bullet has to stop before it goes under
      let stop = shot.dist;
      while (stop > 60 && path(stop, end).y < place.ground(end.x, end.z) + GRID) stop -= 1.5;
      const lands = shot.dist < 2500 ? end.clone() : null, far = Math.min(stop, t.dist + 40);
      // when it flies past, the camera stays with what it was meant for
      if (far < stop) path(far, end);
      st.off = Math.hypot(y, q) * t.dist;
      st.hole = [+(-y * t.dist / (p.r * REACH)).toFixed(2), +(q * t.dist / (p.r * REACH)).toFixed(2)];
      return { target: { kind: 'daily', miss: true, lands, pos: end, aim: end, vel: vec(), dist: far, r: 1 }, ride: ride(far, t.dist) };
    },
    /** what the shot is worth: only this counts, no style, no time */
    score(q, d, close, hole) {
      const won = !q.miss, off = won ? close * p.r * REACH : st.off;
      st.score = scoreOf(p, off, won);
      S.hits = won ? 1 : 0;
      S.longest = won ? p.dist : 0;
      S.holes.push(won ? hole : st.hole);
      G.points('hits', st.score);
      G.emit(won ? 'hit' : 'miss', { kind: 'daily', distance: Math.round(p.dist), points: st.score });
      st.off = off;
    },
    /** extra numbers for the page, and its own rule for the stars */
    result: () => ({ day: p.day, target: p.kind, distance: Math.round(p.dist), off: +st.off.toFixed(2), stars: starsOf(p, st.off, st.hit >= 0), next: null }),
    story(dt) {
      st.t += dt;
      if (st.phase === 'aim' && st.t > 1.2) G.hint('wind');
    },
    move(w) {
      st.w += w;
      if (st.hit >= 0) st.hit += w;
      pose(w);
    },
    begin() {
      Object.assign(st, { phase: 'aim', t: 0, w: (p.n % 97) * 1.7, hit: -1, spin: 0, score: 0, off: 0, body: null, gone: 0, up: 0, hole: null });
      wk.miss = false;
      place.span?.reset?.();                         // whatever another mission of this place has broken
      place.loosen?.(false);
      place.eagles?.forEach((m, i) => { m.userData.ring = [lerp(0, t.pos.x || p.x, 0.5) - 30 + i * 40, Math.max(470, p.y + 60), lerp(-200, p.z, 0.6), 60 + i * 14]; m.userData.s = 3 - i * 0.35; });
      for (const m of things) m.userData.heat = 1;
      pose(0);
      aimTargets();
    },
    /** the usual view over the canyon, turned just so far that the target is in it */
    frame() {
      const q = G.gun.pitchOf(t.pos), half = G.gun.fov * 0.33 * RAD;
      return { y: G.gun.yawOf(t.pos) * 0.9, p: clamp(-6 * RAD, q - half, q + half) };
    },
    film, quiet, attract,
    /** it begins at the target and flies back to the rifle, so that everybody has seen what to look for */
    get opening() { targetAt(p, st.w, at3); back.set(Math.sin(toEye + 0.35), 0, Math.cos(toEye + 0.35)); const e = lift(V3.fromArray(at3).addScaledVector(back, 17 * p.k).add(V4.set(0, 3, 0))); return { from: [e.x, e.y, e.z], look: [...at3] }; },
    lamps(glow) { if (st.hit < 0) { const k = 0.8 + 0.2 * Math.sin(st.w * 4); glow(t.pos, 2.4 * p.k, 2.4 * k, 1.1 * k, 0.24 * k, 3); } },
    look(visible) { for (const m of things) visible(m, !(m.userData.gone), m.userData.reach, 0.02); },
    shadowAt(out) { out.copy(t.pos); if (st.body) out.lerp(st.body.p, 0.8); return 26 * p.k; },
    sounds: () => G.place.sounds?.() || {},   // wind, water and music of the place
    dispose() { own.dispose(); },
  };
}
