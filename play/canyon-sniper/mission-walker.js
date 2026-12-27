// c6, the walker. What the dock was building has woken up: a machine as tall as the cliffs, with a lighthouse for a head, wades up the fjord. After every part the rain hides it, and the next lightning shows it much nearer.
// Four seals keep its steam in (far away, they swing with its walk). Two knees come out of the water only while a leg is lifted. Three latches hold the shutters over its heart, and it keeps a hand in front of them.
// Then the heart lies open, at the height of the eye, while the other hand goes up to strike. It falls against the cliff, and its hand comes down on the ledge.
// Files: fjord/walker.bin (make_walker.py), fjord/crag.bin (make_crag.py). walker-rig.js finds the joints. Nobody helps in this mission: no light pull on the aim.
import * as THREE from 'three';
import { RAD, TAU, clamp, damp, lerp, sstep } from './core.js';
import { track } from './flight.js';
import { SEA } from './fjord-sea.js';
import { SOOT, SPRAY, WIDE, createFjordKit } from './fjord-kit.js';
import { BED, createRig } from './walker-rig.js';

// every part: where it stands when the lightning shows it, how far it may come, how fast it wades, how thick the rain is
const PARTS = {
  seals: { from: -1180, to: -900, speed: 7.4, mist: 0.20, x: -78, n: 0 }, knees: { from: -770, to: -560, speed: 6.6, mist: 0.10, x: -34, n: 1 }, shutters: { from: -450, to: -322, speed: 4.4, mist: 0.05, x: -14, n: 2 }, heart: { from: -214, to: -190, speed: 0.7, mist: 0.02, x: 4, n: 3 }
};
const STRIKE = 25;   // seconds of the world until the raised hand comes down
const VEIL = 1.7, SHOW = 2.5;   // seconds until the rain has hidden it; until the lightning

export function createWalker(G, { walker, crag }) {
  const { S, fx, metals, core, play, R, cam } = G, own = core.scope(), place = G.place, { swell, sea, storm } = place, kit = createFjordKit(G, own), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  // the hard shot begins with the knees, far out in the last light, and it is the seals that come nearer
  const flip = !!G.level.flip, ORDER = flip ? ['knees', 'seals', 'shutters', 'heart'] : ['seals', 'knees', 'shutters', 'heart'], PART = flip ? { ...PARTS, seals: PARTS.knees, knees: PARTS.seals } : PARTS, after = (p) => ORDER[PART[p].n + 1];
  own.pack(walker);
  own.pack(crag);
  // the ledge once more, twenty times finer: the camera stands beside the rifle in the end
  const ledge = place.rock(own, crag.geo.crag);
  const V3 = vec(), V4 = vec(), A1 = vec(), B1 = vec(), C1 = vec(), Q1 = new THREE.Quaternion(), EP = G.gun.EP, info = walker.js, plain = metals.metal(own, {});
  const W = createRig(core, metals, own, walker), HEART = vec(...info.heart), LAMP = vec(...info.lamp), LATCH = info.latches.map((p) => vec(...p)), PALM = vec(...info.pieces[W.id.palmr].m);
  const water = (x, z) => SEA + swell.at(x, z);
  const st = { phase: '', t: 0, danger: 0, slow: 0, attract: 0, fall: -1, next: '', shown: false, late: 0, mist: 0, blind: 0, lampOn: 1, saved: null, roar: 0, steps: 0, seen: false };

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, was: vec(), ...o });
  const seals = ['l', 'r'].flatMap((s, i) => [0, 1].map((k) => ({ s, k, name: 'seal' + s + k, on: k ? 'pelvis' : 'pad' + s, at: vec(...info.seals[i][k]), alive: true, jet: 0 })));
  const knees = ['l', 'r'].map((s) => ({ s, name: 'cap' + s, at: vec(info.knee[0] * (s === 'l' ? 1 : -1), info.knee[1], info.knee[2]), alive: true, jet: 0 }));
  const shut = LATCH.map((at, k) => ({ k, name: 'petal' + k, at, alive: true }));
  const tSeal = seals.map((q, k) => target({ kind: 'seal', q, r: 3.7, view: 27, rank: 1 + k * 0.05, rate: 0.8, slow: 1.3, worth: 90 }));
  const tKnee = knees.map((q, k) => target({ kind: 'knee', q, r: 4.0, view: 21, rank: 1 + k * 0.05, rate: 0.6, slow: 1.1, worth: 130, guard: (T) => drowned(q, T) }));
  const tShut = shut.map((q, k) => target({ kind: 'shutter', q, r: 2.5, view: 15, rank: 1 + k * 0.05, rate: 0.9, slow: 1.2, worth: 110, guard: (T) => shielded(tShut[k], T) }));
  const tHeart = target({ kind: 'heart', r: 6.0, view: 11.5, rank: 0.5, ring: 0.6, slow: 1.6, worth: 250 });
  // nobody tells: the light can be put out, and then it stands and gropes about
  const tLamp = target({ kind: 'lamp', r: 5.5, view: 24, hidden: true, rate: 1.1, worth: 150 });
  const ledges = place.ledges, pick = (f) => { const l = [...ledges].sort((a, b) => f(a) - f(b))[0]; return [l[0], l[1] + 3.9, l[2]]; };
  // bells: on a ledge of the left wall, on the stump of the lighthouse, and one that the giant itself carries on its belt
  const bells = [pick((p) => (p[0] > -60 ? 1e6 : 0) + Math.hypot(p[0], p[2] + 520)), [place.tower.x + 3.1, place.tower.y + 21.4, place.tower.z + 2.2], [0, 400, -1200]].map((p, i) => G.bell(own, p, i));
  for (const i of [1, 2]) bells[i].frame.visible = bells[i].frame.userData.caster.visible = false;
  const BELT = vec(13, 97, 21.5), targets = [...tSeal, ...tKnee, ...tShut, tHeart, tLamp, ...bells.map((b) => b.target)];
  const count_ = (l) => l.reduce((n, q) => n + (q.alive ? 1 : 0), 0);

  /** where a point of the machine will be: it knows its own walk, so this is honest */
  function follow(t, on, at) {
    W.point(on, at, t.pos);
    if (G.dt > 0 && S.ts > 0.03 && t.seen) {
      V3.copy(t.pos).sub(t.was).multiplyScalar(1 / Math.max(G.dt * S.ts, 1e-4));
      if (V3.lengthSq() < 4000) t.vel.lerp(V3, 0.4);
    } else t.vel.set(0, 0, 0);
    t.was.copy(t.pos);
    t.seen = true;
  }
  let lastMove = -1;
  function aimTargets() {
    const p = st.phase, fresh = S.w !== lastMove;
    const set = (t, on, piece, at) => {
      t.on = S.play && on;
      if (!t.on) t.seen = false;
      else if (fresh || !t.seen) follow(t, piece, at);
    };
    for (const t of tSeal) set(t, p === 'seals' && t.q.alive && st.t > 0.4, t.q.on, t.q.at);
    for (const t of tKnee) {
      set(t, p === 'knees' && t.q.alive && st.t > 0.4, 'shin' + t.q.s, t.q.at);
      // deep under water the ring waits just below the surface, where the knee will come up
      if (!t.on || !fresh) continue;
      t.q.y = t.pos.y;
      t.q.vy = t.vel.y;
      // honest: no ring lies on empty water. What one sees of a knee down there is a light that comes up with the leg
      { const up = !drowned(t.q, 0); t.ring = damp(t.ring ?? 0, up ? 0.9 : 0, up ? 12 : 9, Math.max(G.dt * S.ts, 0)); }
      if (t.pos.y < SEA - 5) {
        t.pos.y = SEA - 5;
        t.vel.y = Math.max(t.vel.y, 0);
      }
    }
    for (const t of tShut) set(t, p === 'shutters' && t.q.alive && st.t > 0.4, 'chest', t.q.at);
    set(tHeart, p === 'heart' && st.t > 0.6, 'chest', HEART);
    set(tLamp, (p === 'seals' || p === 'knees' || p === 'shutters') && st.blind <= 0 && !st.dark, 'lens', LAMP);
    lastMove = S.w;
  }
  /** is the knee under water, or behind a wave? */
  function drowned(q, T) {
    const t = tKnee[q.s === 'l' ? 0 : 1];
    A1.copy(t.pos).addScaledVector(t.vel, T).setY((q.y ?? t.pos.y) + (q.vy ?? t.vel.y) * T);
    return A1.y < SEA + swell.at(A1.x, A1.z, swell.t + T) + 1.2 || swell.hides(A1, EP, T, 1.4);
  }
  // the hand it holds before its heart: rods along the forearm, the palm and the fingers
  const RODS = [['farml', 'palml', 12], ['palml', 'f2al', 10.5], ['f1al', 'f1bl', 2.6], ['f2al', 'f2bl', 2.7], ['f3al', 'f3bl', 2.6], ['f4al', 'f4bl', 2.3]];
  function shielded(t, T) {
    A1.copy(t.pos).addScaledVector(t.vel, T);
    const d = V3.copy(A1).sub(EP), l = d.length();
    d.divideScalar(l);
    for (const [a, b, r] of RODS) {
      // the last bones run on to the fingertip
      const ja = W.J[a], jb = W.J[b], p = B1.copy(ja.p).applyMatrix4(W.root), u = C1.copy(jb.p).applyMatrix4(W.root).sub(p);
      const n = V4.crossVectors(d, u), m = n.length();
      if (m < 1e-3) continue;
      p.sub(EP);
      const dist = Math.abs(p.dot(n)) / m, du = d.dot(u), k = (d.dot(p) * du - u.dot(p)) / (u.lengthSq() - du * du);
      if (dist < r && k > -0.05 && k < (a[0] === 'f' && a !== 'farml' ? 1.9 : 1.05)) return true;
    }
    return false;
  }

  // ================================================================ hits
  const loose = [];   // pieces on their own way down
  function tearOff(name, push, spin) {
    const j = W.J[name], b = { name, p: vec(), q: new THREE.Quaternion(), v: push.clone(), w: spin.clone(), wet: false };
    W.middle(name, b.p, b.q);
    j.free = b;
    loose.push(b);
  }
  const boom = (p, scale, light, { side = 0, dark = 4, n = 110 } = {}) => {
    fx.burst(p, V4.set(side, 4, 8).clone(), { n, speed: 48, size: 0.17, fire: Math.round(12 * Math.sqrt(scale)), scale, dark });
    fx.debris([5, 0, 1, 2], 26, p, V4.set(0, 4, 10), 30, 1.3 * Math.sqrt(scale), 12);
    fx.flash(p.x, p.y, p.z, 90 + 60 * scale, light || [10, 4.8, 1.7], 0.05);
  };
  const roar = (volume = 0.8, rate = 1, delay = 0) => play('fjord-roar', { volume, rate, delay });
  // How its parts end (deaths.js). A seal: it flies off, or up like the cork of a bottle; beside it the hose whips about, below burning oil runs into the sea. A knee: it cracks, or its rods shoot out, or its cogs
  // rain down. A plate of the breast: it whirls away, or comes for the rifle and just misses it, or hangs by one hinge for a while
  const SEAL = { heart: ['valve', 'cork'], side: ['hose'], top: ['cork'], low: ['oil'] }, KNEE = { heart: ['crack', 'rods'], side: ['cogs'], top: ['rods'], low: ['geyser'] }, PLATE = { heart: ['whirl', 'over'], side: ['hang'], top: ['over'], low: ['hang'] };
  function hitSeal(q, dir, t) {
    q.alive = false;
    const p = W.point(q.on, q.at, vec()), D = G.deaths, way = D.way('seal', SEAL, t), at = () => W.point(q.on, q.at, C1), s1 = q.s === 'l' ? 1 : -1;
    boom(p, way === 'valve' ? 2.6 : 1.7);
    tearOff(q.name, way === 'cork' ? V3.set(s1 * 3, 46, 20) : V3.set(s1 * 9, 10, 34), way === 'cork' ? V4.set(9, 0, 1) : V4.set(3, 1, 2));
    if (way === 'cork') { D.rocket(p, vec(s1 * 4, 12, 8), { k: 2.4, a: 58, t: 1.1 }); D.jet(at, vec(s1 * 0.2, 1, 0.3), { sec: 3, k: 2.2, speed: 44 }); }
    else if (way === 'hose') { D.jet(at, (u, o) => o.set(Math.sin(u * 9) * 0.9 + s1 * 0.4, Math.cos(u * 7.3) * 0.7, 0.8), { sec: 4, k: 2.0, speed: 38 }); if (D.joke(0.4)) D.spring(p, vec(s1 * 9, 0, 14), 3.4); }
    else if (way === 'oil') { for (let i = 0; i < 26; i++) D.after(0.12 * i, () => { const o = at(); for (let k = 0; k < 3; k++) fx.spark(o.x + (R() - 0.5) * 4, o.y, o.z + 3, (R() - 0.5) * 5, -6 - R() * 8, 5 + R() * 5, 2.2, 0.26); fx.blow(o.x, o.y - 3, o.z + 3, s1 * 2, -14, 5, 1.5, 2.6, 1.3, SOOT, { heat: 2.0, fall: 9, alpha: 0.95 }); }); kit.burn(p.x, p.z + 14, 8, 8); }
    play('burst', { volume: 0.9, rate: 0.75, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('fjord-steam', { volume: 0.9, rate: q.k ? 0.85 : 1, delay: G.later(p) * 0.45 + 0.1, pan: G.pan(p) });
    roar(0.55, 1.1, 0.5);
    // it jerks to that side; an arm without steam hangs, a hip without steam drags
    W.stumbleV += q.k ? 1.1 : 0.5;
    W.tiltG += q.s === 'l' ? -0.05 : 0.05;
    if (q.k) W.pace *= 0.86;
    else W.arms[q.s].limp = 1;
  }
  function hitKnee(q, dir, t) {
    q.alive = false;
    const p = W.point('shin' + q.s, q.at, vec()), D = G.deaths, way = D.way('knee', KNEE, t), s1 = q.s === 'l' ? 1 : -1, at = () => W.point('shin' + q.s, q.at, C1);
    boom(p, way === 'crack' ? 3.4 : 2.6);
    if (way === 'rods') for (let k = 0; k < 4; k++) { const f = D.fling('bottle', p, vec(s1 * (6 + 9 * k), 26 + R() * 10, 30 - k * 8), { k: 4.2, r: 2.4, heavy: 1.4, life: 9 }); D.trail(() => !f.over && !f.wet && f.p, { how: k & 1 ? 'thin' : 'fire', sec: 3, k: 1.6 }); }
    else if (way === 'cogs') { for (let k = 0; k < 7; k++) D.fling('cog', p, vec((R() - 0.5) * 34 + s1 * 8, 16 + R() * 18, 10 + R() * 18), { k: 2.2 + R() * 1.8, life: 9 }); D.peony(p, vec(0, 8, 6), { n: 120, speed: 38, w: 0.2 }); }
    else if (way === 'geyser') { D.jet(at, vec(s1 * 0.5, 0.5, 0.9), { sec: 3.4, k: 2.8, speed: 46 }); D.after(0.5, () => { const o = at(); kit.column(o.x + s1 * 9, o.z + 14, 2.6, { high: 1.2 }); }); }
    kit.column(p.x, p.z + 8, 2.4);
    tearOff(q.name, V3.set((q.s === 'l' ? 1 : -1) * 7, 17, 26), V4.set(2.6, 0.6, 1.0));
    W.legs[q.s].broken = 1;
    W.stumbleV += 2.9;
    W.tiltG += q.s === 'l' ? -0.09 : 0.09;
    W.pace *= 0.8;
    play('burst', { volume: 1, rate: 0.62, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('groan', { volume: 0.9, rate: 0.7, delay: 0.5 });
    roar(0.9, 0.9, 0.7);
    st.splash = 0.9;
  }
  function hitShutter(q, dir, t) {
    q.alive = false;
    const p = W.point('chest', q.at, vec()), a = (90 + 120 * q.k) * RAD;
    boom(p, 1.7, [16, 7.6, 2.6], { side: Math.cos(a) * 26, dark: 1, n: 190 });   // more sparks than smoke, and away from its neighbours: they are the next to be hit
    const D = G.deaths, way = D.way('petal', PLATE, t);
    if (way === 'over') {
      // it comes flying, larger and larger, and goes by over one's head
      const T = 2.3, v = V3.copy(EP).sub(p).divideScalar(T); v.y += 4.905 * T + 13 / T; v.x += (Math.cos(a) > 0 ? 16 : -16) / T;
      tearOff(q.name, v, V4.set(5, 1.5, 0.6));
      D.after(T * 0.86, () => { play('cable', { volume: 0.55, rate: 0.6 }); G.kick(-1.2, 2); });
    } else {
      tearOff(q.name, V3.set(Math.cos(a) * 14, Math.sin(a) * 12 + 9, 30), V4.set(-Math.sin(a) * 3, Math.cos(a) * 3, 1.4));
      if (way === 'hang') { const b = loose.at(-1); b.hang = 1.7; b.t = 0; play('groan', { volume: 0.5, rate: 1.7, delay: 0.4 }); }
    }
    play('burst', { volume: 1, rate: 0.7, delay: G.later(p) * 0.45, pan: G.pan(p) });
    play('clang', { volume: 0.8, rate: 0.5, delay: 0.15 });
    roar(0.85, 1.0, 0.4);
    W.stumbleV += 0.8;
    W.bend -= 0.10;
  }
  /** its light goes out for a while: it stops, and both hands go to its head */
  function hitLamp(p) {
    st.blind = 7.5;
    boom(p, 2.2, [12, 10, 7]);
    for (let i = 0; i < 60; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 60, R() * 34, 10 + R() * 40, 1 + R() * 1.4, 0.10);
    play('burst', { volume: 0.8, rate: 1.25, delay: G.later(p) * 0.4 });
    play('fjord-steam', { volume: 0.7, rate: 1.2, delay: G.later(p) * 0.4 });
    roar(1, 1.2, 0.3);
    G.bonus('extra', 2);
  }
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    if (t.kind === 'seal') return hitSeal(t.q, dir, t);
    if (t.kind === 'knee') return hitKnee(t.q, dir, t);
    if (t.kind === 'shutter') return hitShutter(t.q, dir, t);
    if (t.kind === 'lamp') return hitLamp(t.pos.clone());
    startFall();
  }
  function blocked(t, dir, p) {
    if (t.kind === 'knee') {
      V3.copy(p).addScaledVector(dir, -10);
      place.splash(V3.setY(water(V3.x, V3.z)), 1.6);
      return;
    }
    // the hand took it
    V3.copy(p).addScaledVector(dir, -16);
    fx.burst(V3, V4.set(0, 2, 6).clone(), { n: 50, speed: 26, size: 0.08, fire: 2, scale: 0.8, dark: 1 });
    fx.flash(V3.x, V3.y, V3.z, 40, [6, 4, 2]);
  }

  // ================================================================ the walk
  function gait(w) {
    const p = st.phase, P = PART[p], walking = P && p !== 'veil';
    W.coreSpin = p === 'heart' ? 2.4 : 1.1;
    W.walk = walking ? P.speed : 0;
    if (st.blind > 0) W.walk = 0;
    const was = [W.phaseOf('l'), W.phaseOf('r')];
    armGoals(w);
    W.sea = 0;
    W.y = SEA;
    W.step(w);
    ['l', 'r'].forEach((s, i) => {
      const now = W.phaseOf(s), f = W.J['foot' + s], k = W.J['shin' + s];
      A1.copy(f.p).applyMatrix4(W.root);
      B1.copy(k.p).applyMatrix4(W.root);
      const near = 1 - clamp((-A1.z - 150) / 1100, 0, 1);
      if (w > 0 && now < was[i] - 0.5 && W.speed > 1) {
        // a foot comes down: the sea jumps, the ledge trembles
        st.steps++;
        const x = lerp(A1.x, B1.x, 0.8), z = lerp(A1.z, B1.z, 0.8);
        kit.column(x, z + 9, 1.6);
        kit.stir(x, z, 16, 0.8, 5, 5);
        const r = swell.rings[st.steps % 2];
        r.set(x, z, 12, 4.2);
        play('fjord-step', { volume: 0.25 + 0.75 * near, rate: 0.95 + R() * 0.1, delay: G.later(A1) * 0.4, pan: G.pan(A1) });
        G.kick(0.4 + 2.4 * near * near, (R() - 0.5) * near);
      }
      // water runs off a leg that comes up
      const up = W.legs[s].lift;
      if (w > 0 && up > 0.10 && (st['drip' + s] = (st['drip' + s] || 0) - w) < 0) {
        st['drip' + s] = 0.05;
        for (let j = 0; j < 2; j++) fx.blow(B1.x + (R() - 0.5) * 17, B1.y - 2 - R() * 16, B1.z + (R() - 0.2) * 14, (R() - 0.5) * 3, -2, W.speed + R() * 3, 2.0 + R() * 1.6, 4.4, 1.5, SPRAY, { fall: 9, alpha: 0.75, heat: -0.6 });
        fx.spark(B1.x + (R() - 0.5) * 16, B1.y - R() * 10, B1.z + 8, (R() - 0.5) * 5, -2, 6, 1.1, 0.35, 2);
      }
    });
    for (const r of swell.rings) if (r.w) {
      r.z += 27 * w;
      r.w *= Math.exp(-0.34 * w);
      if (r.w < 0.15) r.w = 0;
    }
  }
  function armGoals(w) {
    const { l, r } = W.arms, ph = W.phase * TAU, go = clamp(W.speed / 8, 0, 1), t = S.w;
    if (st.fall >= 0) return;
    for (const [s, a] of [['l', l], ['r', r]]) {
      const side = s === 'l' ? 1 : -1, sw = Math.cos(ph) * side * go * (a.limp ? 0.35 : 1);
      a.rate = 2.2;
      a.goal.set(side * (68 + 3 * Math.sin(t * 0.5 + side)), 92 + 6 * Math.abs(sw) - (a.limp ? 5 : 0), 14 + sw * 30);
      a.fg.set(side * 0.10, -1, 0.12 + sw * 0.35);
      a.ng.set(-side, 0, 0.15);
      a.curlG = a.limp ? 0.15 : 0.45 + 0.15 * Math.sin(t * 0.7 + side);
      a.spreadG = 0;
      a.pole.set(side * 0.7, -0.2, -0.75);
    }
    if (st.blind > 0) {
      for (const [s, a] of [['l', l], ['r', r]]) {
        const side = s === 'l' ? 1 : -1;
        a.rate = 2.8;
        a.goal.set(side * 34 + 5 * Math.sin(t * 3 + side), 192 + 5 * Math.sin(t * 2.3), 42);
        a.fg.set(-side * 0.25, 1, -0.15);
        a.ng.set(-side * 0.8, 0, -0.6);
        a.curlG = 0.5 + 0.3 * Math.sin(t * 4);
        a.pole.set(side, -0.6, 0.2);
      }
      return;
    }
    if (st.phase === 'shutters' || st.next === 'shutters' && st.shown) {
      // the left hand goes to and fro before the heart; it lingers a little on every side
      const x = Math.sin(t * 0.62), e = Math.sign(x) * Math.abs(x) ** 0.7;
      l.rate = 2.6;
      l.goal.set(45 + 28 * e, 156 + 6 * Math.sin(t * 0.41), 54);
      l.fg.set(-1, 0.16 + 0.12 * Math.sin(t * 0.5), 0.05);
      l.ng.set(0.05, 0.05, -1);
      l.curlG = 0.10;
      l.spreadG = 0.8;
      l.pole.set(0.9, -0.75, 0.1);
    }
    if (st.phase === 'heart' || st.next === 'heart' && st.shown) {
      // one hand holds on to the wall, the other comes for the rifle, open, slowly
      const k = sstep(0, STRIKE, st.late);
      r.rate = 1.5;
      r.goal.set(-68 + 32 * k, 150 + 28 * k + 2.5 * Math.sin(t * 1.1), 70 + 38 * k);
      r.fg.set(0.14, 0.85, 0.50 + 0.25 * k);
      r.ng.set(0.22, -0.50, 0.84);
      r.curlG = 0.34 - 0.16 * k + 0.05 * Math.sin(t * 1.7);
      r.spreadG = 1.0;
      r.pole.set(-1, -0.55, -0.3);
      l.rate = 1.5;
      l.goal.set(92, 112 + 3 * Math.sin(t * 0.6), 40);
      l.fg.set(0.35, 0.65, 0.65);
      l.ng.set(-0.2, -0.75, 0.65);
      l.curlG = 0.55;
      l.spreadG = 0.8;
      l.pole.set(1, -0.5, -0.3);
    }
  }
  function posture() {
    // it looks for the rifle, and the nearer it is the more it leans over
    const p = st.phase, near = p === 'heart' ? 1 : p === 'shutters' ? 0.4 : 0, t = S.w;
    W.leanG = 0.03 + 0.05 * near;
    W.bendG = 0.02 + 0.11 * near + 0.015 * Math.sin(t * 0.6);
    W.headYG = st.blind > 0 ? 0.35 * Math.sin(t * 2.1) : 0.16 * Math.sin(t * 0.33) * (1 - near);
    W.headPG = st.blind > 0 ? 0.2 : 0.02 + 0.30 * near;
    W.twistG = 0.05 * Math.sin(t * 0.37) * (1 - near);
  }
  function partsStep(w) {
    for (let i = loose.length - 1; i >= 0; i--) {
      const b = loose[i];
      if (b.hang > 0) {
        // by one hinge: it stays where the machine is, swings, and lets go
        b.hang -= w; b.t += w;
        const j = W.J[b.name]; j.free = null; W.middle(b.name, b.p, b.q); j.free = b;
        const u = Math.sin(b.t * 6.5) * 0.35 + Math.min(1, b.t * 3) * 0.75;
        b.q.premultiply(Q1.setFromAxisAngle(V3.set(0, 0, 1), u)); b.p.y -= 5 * Math.min(1, b.t * 3); b.p.z += 3;
        if (b.hang <= 0) { b.v.set(b.v.x * 0.4, 1, 14); G.deaths.pop(b.p, V3.set(0, 2, 6), 1); }
        continue;
      }
      b.v.y -= 9.81 * w * (b.wet ? 0.25 : 1);
      b.v.multiplyScalar(Math.exp(-(b.wet ? 1.6 : 0.04) * w));
      b.p.addScaledVector(b.v, w);
      if (b.p.z > 40) b.p.y = -999;
      const l = b.w.length();
      if (l > 1e-3) b.q.premultiply(Q1.setFromAxisAngle(V3.copy(b.w).multiplyScalar(1 / l), l * w)).normalize();
      if (w > 0 && !b.wet && R() < w * 16) {
        if (b.name?.startsWith('petal')) for (let i = 0; i < 3; i++) fx.spark(b.p.x, b.p.y, b.p.z, b.v.x * 0.4 + (R() - 0.5) * 8, b.v.y * 0.4, b.v.z * 0.4 + (R() - 0.5) * 8, 0.8 + R() * 0.6, 0.13);   // it flies past the latches that are left: sparks hide nothing
        else fx.blow(b.p.x, b.p.y, b.p.z, b.v.x * 0.3, b.v.y * 0.3, b.v.z * 0.3, 1.8, 4.0, 2.6, SOOT, { heat: 0.8, rise: 3 });
      }
      if (!b.wet && b.p.y < water(b.p.x, b.p.z)) {
        b.wet = true;
        kit.column(b.p.x, b.p.z, b.name[0] === 's' ? 1.1 : 2.6);
        play('fjord-splash', { volume: 0.8, rate: b.name[0] === 's' ? 1.2 : 0.85, delay: G.later(b.p) * 0.4, pan: G.pan(b.p) });
      }
      if (b.p.y < SEA - 45) {
        W.J[b.name].hide = true;
        W.J[b.name].free = null;
        loose.splice(i, 1);
      }
    }
  }
  /** steam from the holes of the seals, smoke from the chimneys, embers from the open chest */
  function breath(w) {
    if (w <= 0) return;
    for (const q of seals) if (!q.alive && (q.jet -= w) < 0) {
      q.jet = 0.075;
      W.point(q.on, q.at, A1);
      const side = q.s === 'l' ? 1 : -1;
      fx.blow(A1.x, A1.y, A1.z + 2, side * (6 + R() * 5), 4 + R() * 4, 16 + R() * 9, 1.8, 8.5, 1.9, [0.34, 0.38, 0.40], { heat: -0.35, drag: 1.7, rise: 4, alpha: 0.62 });
    }
    for (const q of knees) if (!q.alive && (q.jet -= w) < 0) {
      q.jet = 0.09;
      W.point('shin' + q.s, q.at, A1);
      if (A1.y > water(A1.x, A1.z)) {
        fx.blow(A1.x, A1.y, A1.z, (R() - 0.5) * 6, 5, 7, 2.6, 6.5, 2.6, SOOT, { heat: 1.0, rise: 6 });
        fx.spark(A1.x, A1.y, A1.z, (R() - 0.5) * 20, R() * 14, 8 + R() * 12, 0.9, 0.13);
      }
    }
    if ((st.smoke = (st.smoke || 0) - w) < 0 && st.fall < 5) {
      st.smoke = 0.13;
      const c = info.chimneys[Math.floor(R() * 4)];
      W.point('chest', A1.set(...c), B1);
      const far = clamp(-B1.z / 900, 0, 1);
      fx.blow(B1.x, B1.y, B1.z, S.wind * 0.6, 12 + R() * 5, -2, 3.6, 7.5 + 2 * far, 4.6, SOOT, { heat: 0.55, rise: 8, drag: 0.7, alpha: 0.95 });
    }
    const open = 3 - count_(shut);
    if (open && (st.ember = (st.ember || 0) - w) < 0) {
      st.ember = 0.11 / open;
      W.point('chest', V3.copy(HEART).add(V4.set((R() - 0.5) * 12, (R() - 0.5) * 12, 2)), A1);
      fx.spark(A1.x, A1.y, A1.z, (R() - 0.5) * 12, 3 + R() * 12, 6 + R() * 16, 1.0 + R(), 0.12);
    }
  }

  // ================================================================ the light in its head
  function beamStep(w) {
    const b = storm.beam;
    st.blind = Math.max(0, st.blind - w);
    const want = st.phase === 'veil' && !st.shown || st.blind > 0 || st.dark ? 0 : 1, fl = st.fall >= 0 ? lampDying() : 1;
    st.lampOn = damp(st.lampOn, want, want ? 5 : 9, Math.max(w, 1e-3));
    b.on = true;
    W.point('lens', LAMP, b.p);
    if (st.phase === 'heart' || st.phase === 'shutters' && st.t > 1) {
      // it has found the ledge: the light rests a little over the rifle
      b.goal = b.goal || vec();
      b.goal.set(4 * Math.sin(S.w * 0.7), EP.y + 7 + 4 * Math.sin(S.w * 0.43), 0).sub(b.p).normalize();
      b.d.lerp(b.goal, 1 - Math.exp(-1.6 * w)).normalize();
    } else if (st.fall < 0) b.d.set(Math.sin(W.lensTurn), -0.055, Math.cos(W.lensTurn)).normalize();
    if (st.fall >= 0) b.d.set(0, 0, 1).applyQuaternion(W.turn('head', Q1));
    b.power = st.lampOn * fl * 1.15;
    b.show = S.cam === 'flight' ? 0.10 : 1.25;   // beside a bullet the cone of light would stand before the lens like a horn
    b.half = 4.6 * RAD;
    b.near = 6;
    b.c.set(3.6, 3.0, 2.0);
  }
  const lampDying = () => {
    const t = st.fall;
    if (t < 2.6) return 1;
    if (t > 12.5) return 0.10 * Math.max(0, 1 - (t - 12.5) / 8);
    return clamp(1.1 - t * 0.07, 0.25, 1) * (Math.sin(t * 23) + Math.sin(t * 37) > -0.5 ? 1 : 0.15);
  };

  // ================================================================ the story
  const go = (p) => {
    st.phase = p;
    st.t = 0;
  }, quietNow = () => !G.flight.fl.on && G.flight.fl.after < 0;
  /** the rain closes; behind it the giant comes nearer than anybody would like */
  function veil(next) {
    go('veil');
    st.next = next;
    st.shown = false;
    storm.S.next = 6;   // no chance flash may show the empty water
    play('fjord-gust', { volume: 0.8 });
  }
  function stand(part) {
    const P = PART[part];
    Object.assign(W, { x: P.x, z: P.from, yaw: Math.atan2(-P.x, -P.from) * 0.5, stumble: 0, stumbleV: 0, crouch: 0, phase: part === 'heart' ? 0 : 0.30, speed: P.speed });
    st.late = 0;
    if (part === 'heart') W.speed = 0;
  }
  // it closes, and begins to tear a moment before the lightning: the giant stands dark in the bright rain
  const mistWant = () => st.phase === 'veil' ? (st.t < VEIL + 0.25 ? 1.05 : PART[st.next].mist + 0.12) : (PART[st.phase]?.mist ?? 0.05);
  function story(dt) {
    st.t += dt;
    st.slow = damp(st.slow, st.phase === 'heart' && st.fall < 0 ? 1 : 0, 3, dt);
    st.mist = damp(st.mist, mistWant(), st.phase === 'veil' ? st.t < VEIL + 0.25 ? 2.8 : 2.0 : 1.1, dt);
    place.mist = st.mist;
    storm.wet = lerp(0.62, 1, sstep(0.1, 0.8, st.mist)) * (st.fall > 9 ? sstep(20, 11, st.fall) : 1);
    if (st.phase === 'veil') {
      if (!st.shown && st.t > VEIL) stand(st.next);
      if (!st.shown && st.t > SHOW) {
        // the lightning shows it
        st.shown = true;
        const n = PART[st.next].n;
        storm.strike({ at: [n % 2 ? 300 : -330, W.z - 330], power: 1.1 });
        roar(1, 0.95 - n * 0.06, 0.25);
        G.kick(1.5 + n, 0);
      }
      if (S.play && st.t > SHOW + 0.9) {
        go(st.next);
        G.checkpoint(PART[st.phase].n);
        st.next = '';
        if (st.phase === 'knees') G.hint('knees');
        if (st.phase === 'seals') G.hint('sway');
        if (st.phase === 'shutters') G.hint('hand');
        if (st.phase === 'heart') {
          G.hint('last');
          G.loop('heart', 0.9);
        }
      }
      return;
    }
    if (!S.play) return;
    const P = PART[st.phase], flow = dt * S.flow;
    if (!P) return;
    st.danger = clamp((P.n + (W.z - P.from) / (P.to - P.from)) / 4, 0, 1) * (0.55 + 0.45 * sstep(0.6, 1, (W.z - P.from) / (P.to - P.from)));
    if (st.phase === 'seals') {
      if (st.t > 0.8) G.hint('sway');
      if (count_(seals) < 3) G.hintDone('sway');
      if (!count_(seals) && quietNow() && S.hitT > 1.1) veil(after('seals'));
    } else if (st.phase === 'knees') {
      if (flip && st.t > 0.8) G.hint('knees');
      if (count_(knees) < 2) G.hintDone('knees');
      if (!count_(knees) && quietNow() && S.hitT > 1.9) veil(after('knees'));
    } else if (st.phase === 'shutters') {
      if (count_(shut) < 3) G.hintDone('hand');
      if (!count_(shut) && quietNow() && S.hitT > 1.4) veil(after('shutters'));
    } else if (st.phase === 'heart') {
      st.late += flow;
      st.danger = clamp(0.55 + 0.45 * st.late / STRIKE, 0, 1);
    }
    if (st.phase === 'heart' ? st.late > STRIKE : W.z > P.to) caught();
  }
  /** too late: the hand comes over the ledge, and it is dark */
  function caught() {
    G.stopLoop('heart', 0.5);
    go('lost');
    st.reach = 0;
    st.slammed = false;
    if (W.z < -260) stand('heart');
    storm.strike({ at: [-200, -420], power: 1 });
    roar(1, 0.8);
    play('horn', { volume: 0.6, rate: 0.5, delay: 0.3 });
    G.fail('reached');
  }
  function reachOver(w) {
    // one last long step, and the hand comes down on the ledge, over the rifle and over you
    if (!st.reach) st.from = W.z;
    st.reach += w;
    const a = W.arms.r, k = sstep(0, 1.45, st.reach), d = k * k * k;
    W.z = lerp(st.from, Math.max(st.from, -112), sstep(0, 1.3, st.reach));
    a.rate = 9;
    a.world = (a.world || vec()).set(lerp(-58, -5, k), SEA + lerp(178, 99, d), lerp(W.z + 12, -21, k));
    a.fg.set(0.05, lerp(0.9, 0.25, k), 1);
    a.ng.set(0, -1, lerp(0.1, 0.5, k));
    a.curlG = lerp(0.1, 0.45, d);
    W.bendG = 0.42 * k;
    if (S.cam === 'eye') {
      V3.copy(W.point('palmr', PALM, A1));
      S.turnTo = { y: clamp(G.gun.yawOf(V3), -0.5, 0.3), p: clamp(G.gun.pitchOf(V3) - 0.04, -0.1, 0.46), t: 0 };
    }
    if (st.reach > 1.35 && !st.slammed) {
      st.slammed = true;
      G.kick(-16, 14);
      for (let i = 0; i < 22; i++) place.stone(EP.x + (R() - 0.5) * 14, EP.y - 1, EP.z - 4 - R() * 6, (R() - 0.5) * 9, 4 + R() * 9, (R() - 0.6) * 9, 0.10 + R() * 0.34, 6);
      play('fjord-slam', { volume: 1 });
    }
  }

  // ================================================================ the fall
  const wk = { r: 0, cut: -1, base: vec(), to: vec(), hit: false, slam: false, dive: 0, z0: 0, x0: 0 }, look = vec(), HANDW = vec(), AT = {};
  // the script: seconds of the world -> how it stands. fall: degrees it has tipped forwards around its soles; lean, bend, head: of its back and neck; dx: to the side
  const K = [
    // t, fall, lean, bend, head, side, crouch
    [0, 0, 0.08, 0.13, 0.32, 0, 0], [0.5, -2, -0.10, -0.24, -0.45, 0, 2], [1.5, -3, -0.12, -0.20, -0.55, -4, 4], [2.6, 0, 0.06, 0.12, 0.10, 5, 9], [3.6, 1, 0.10, 0.20, 0.42, 3, 12], [4.7, 3, 0.10, 0.20, 0.50, 0, 13], [5.6, 9, 0.08, 0.16, 0.30, 0, 14], [6.6, 24, 0.02, 0.06, 0.02, 0, 15], [7.55, 42.5, -0.02, -0.02, -0.10, 0, 15], [7.95, 46, -0.02, -0.06, 0.16, 0, 15], [8.6, 43.5, -0.02, 0.0, 0.02, 0, 15], [10.5, 44.8, -0.02, 0.02, -0.12, 0, 16], [13, 45.4, -0.02, 0.03, -0.12, 0, 16], [19, 46, -0.02, 0.03, 0.05, 0, 16], [32, 46.4, -0.02, 0.03, 0.12, 0, 17]
  ];
  // the hands, in the world: [t, x, y over the sea, z, blend from its own goal 0..1]
  function startFall() {
    S.cam = 'film';
    S.play = false;
    go('fall');
    G.finish();
    st.fall = 0;
    Object.assign(wk, { r: 0, t: 0, cut: -1, hit: false, slam: false, fire: 0, x0: W.x, z0: W.z });
    wk.base.copy(cam.position);
    wk.to.copy(G.flight.fl.to);
    storm.S.auto = false;
    G.stopLoop('heart', 0.3);
    const p = wk.to;
    fx.shock(p, 0.04);
    fx.burst(p, V4.set(0, 4, 26).clone(), { n: 220, speed: 62, size: 0.22, fire: 30, scale: 4.2, dark: 10 });
    fx.debris([5, 0, 1, 2], 60, p, V4.set(0, 6, 30), 40, 1.8, 14);
    fx.flash(p.x, p.y, p.z + 14, 260, [14, 6.6, 2.2], 0.6);
    play('clang', { volume: 1, rate: 0.5 });
    play('burst', { volume: 1, rate: 0.5, delay: 0.05 });
    roar(1, 0.72, 0.4);
  }
  const rate = (r) => r < 1.1 ? lerp(0.05, 0.22, sstep(0, 1.1, r)) : lerp(0.30, 1.12, sstep(1.1, 2.1, r));
  function fallStep(dt) {
    wk.r += dt;
    const w = dt * rate(wk.r);
    st.fall += w;
    fallPose(w);
    fallCam(wk.r, st.fall);
    if (st.fall > 12.6) {
      for (let i = 0; i < 54; i++) fallPose(1 / 30, st.fall += 1 / 30);   // what lies between two pictures is not told
      S.cam = 'quiet';
      go('quiet');
      place.dry = true;   // no mirror for the strip of storm water behind the hand: one does not see it, and it draws the whole fjord twice
      qt.t = 0;
      S.kick = S.kickV = 0;
    }
  }
  // where the wrist lies when the hand has the ledge: below the edge, the palm against the rock, the fingers bent over it; the rifle stands between forefinger and thumb
  const HOLD = vec(-17.5, 433.8, -21.5), HOLD_F = vec(0.02, 0.80, 0.60).normalize(), HOLD_N = vec(0.02, -0.60, 0.80).normalize(), GRASP = [[0.60, 0.44], [0.54, 0.52], [0.60, 0.48], [0.68, 0.50], [0.35, 0.55]], OPEN = [[0.05, 0.12], [0.02, 0.10], [0.05, 0.14], [0.10, 0.18], [0.0, 0.1]], bend = GRASP.map(() => [0, 0]);
  function fallPose(w) {
    W.coreSpin = 5 * Math.exp(-st.fall * 0.3);
    const t = st.fall, g = (c) => track(K, t, c), { l, r } = W.arms;
    W.walk = 0;
    W.x = lerp(wk.x0, 22, sstep(2, 7, t));   // a little to the side: the last sun has to come over its shoulder
    W.z = lerp(wk.z0, -206, sstep(0.5, 6, t));
    W.y = SEA;
    W.fall.setFromAxisAngle(V3.set(1, 0, 0), g(1) * RAD);
    // the soles stay where they are: it tips around them
    Object.assign(W, { leanG: g(2), bendG: g(3), headPG: g(4), side: g(5), crouchG: g(6), twistG: 0.06 * Math.sin(t * 0.9) * sstep(5, 3, t), headYG: 0 });
    // first the arms fly open, then both hands go to the hole in the chest, then one reaches for the ledge and the other for the wall
    const open = sstep(0, 0.5, t) * sstep(1.9, 1.2, t), hold = sstep(1.3, 2.2, t) * sstep(5.2, 4.4, t), out = sstep(4.6, 6.4, t);
    for (const [s, a] of [['l', l], ['r', r]]) {
      const side = s === 'l' ? 1 : -1;
      a.rate = 5;
      a.goal.set(side * (66 + 40 * open - 44 * hold), 104 + 84 * open + 50 * hold + 60 * out, 14 + 4 * open + 38 * hold + 60 * out);
      a.fg.set(side * (0.1 + 0.9 * open - 0.8 * hold), -1 + 1.5 * open + 1.4 * hold + 1.4 * out, 0.1 + 0.3 * hold + 0.9 * out);
      a.ng.set(-side * (1 - hold), -0.8 * out, 0.4 * open - 1 * hold);
      a.curlG = 0.4 - 0.3 * open + 0.4 * hold - 0.2 * out;
      a.spreadG = open + 0.6 * out;
      a.pole.set(side, -0.3, -0.3 + 0.2 * out);
    }
    // the right hand: up, over the edge, and down
    if (t > 5.0) {
      const u = sstep(5.0, 7.5, t), d = sstep(7.35, 7.95, t), slip = 1.1 * sstep(8.5, 11.5, t);
      A1.set(-52, 222, 50).sub(W.J.chest.c).applyQuaternion(W.J.chest.q).add(W.J.chest.p);          // where it comes from: beside the head
      A1.applyMatrix4(W.root);
      B1.set(HOLD.x - 3, HOLD.y + 50, HOLD.z - 20);
      r.world = (r.world || vec()).copy(A1).lerp(B1, u).lerp(C1.copy(HOLD).setZ(HOLD.z - slip).setY(HOLD.y - slip * 0.5), d * d);
      r.fg.copy(V3.set(0.05, 0.45, 0.9)).lerp(HOLD_F, d);
      r.ng.copy(V3.set(0.05, -0.9, 0.45)).lerp(HOLD_N, d);
      r.f.copy(r.fg).normalize();
      r.n.copy(r.ng).normalize();
      const g_ = sstep(7.70, 8.02, t) * (1 + 0.10 * sstep(8.4, 10.5, t));
      bend.forEach((b, i) => { b[0] = lerp(OPEN[i][0], GRASP[i][0], g_); b[1] = lerp(OPEN[i][1], GRASP[i][1], g_); });
      r.curls = bend;
      r.spread = 0.45;
      r.pole.set(-0.8, -0.2, -0.5);
    } else r.world = r.curls = null;
    if (t > 5.4) {
      const u = sstep(5.4, 7.7, t);
      A1.set(58, 206, 48).sub(W.J.chest.c).applyQuaternion(W.J.chest.q).add(W.J.chest.p).applyMatrix4(W.root);
      l.world = (l.world || vec()).copy(A1).lerp(B1.set(92, SEA + 62, -36), u);
      l.fg.set(-0.1, 0.8, 0.6);
      l.ng.set(-0.1, -0.5, 0.85);
      l.curlG = 0.35;
      l.pole.set(1, -0.3, -0.4);
    } else l.world = null;
    W.step(w);
    if (w <= 0) return;
    // fire from the chest and the neck, then only smoke
    if ((wk.fire -= w) < 0) {
      wk.fire = 0.05;
      const k = clamp(1.2 - t / 13, 0, 1);
      W.point('chest', V3.copy(HEART).add(V4.set((R() - 0.5) * 14, (R() - 0.5) * 14, 0)), A1);
      if (k > 0.1) fx.blow(A1.x, A1.y, A1.z, S.wind * 0.4, 6 + R() * 7, 6 + R() * 8, 4.2, 9, 3.6, SOOT, { heat: 1.35 * k, rise: 9, alpha: 1 });
      for (let i = 0; i < 3; i++) fx.spark(A1.x, A1.y, A1.z, (R() - 0.5) * 30, R() * 26, 8 + R() * 26, 1 + R(), 0.17);
      if (t > 2.4 && t < 9 && R() < 0.6) {
        W.point(R() < 0.5 ? 'head' : 'belly', V3.set((R() - 0.5) * 20, R() < 0.5 ? 202 : 134, 16), A1);
        fx.blow(A1.x, A1.y, A1.z, 0, 7, 4, 2.8, 7, 3.2, SOOT, { heat: 1.1 * k, rise: 8, alpha: 1 });
      }
    }
    if (!wk.groan && t > 4.2) {
      wk.groan = true;
      play('groan', { volume: 1, rate: 0.55 });
      play('fjord-fall', { volume: 1, delay: 0.5 });
    }
    // the chest meets the wall under the ledge
    if (!wk.hit && t > 7.5) {
      wk.hit = true;
      G.kick(-9, 6);
      play('crash', { volume: 1, rate: 0.55 });
      swell.rings[0].set(W.x, W.z + 60, 20, 13);
      for (let i = 0; i < 5; i++) kit.column(-60 + i * 30 + R() * 10, -70 - R() * 60, 2.6);
      W.point('chest', V3.set(0, 180, 24), A1);
      for (let i = 0; i < 26; i++) place.stone(-10 + (R() - 0.5) * 90, 430 + R() * 16, -26 - R() * 8, (R() - 0.5) * 20, 5 + R() * 15, -5 - R() * 14, 0.8 + R() * 2.0, 9);
    }
    if (!wk.slam && t > 7.86) {
      wk.slam = true;
      slam();
    }
    if (t > 8 && t < 11 && R() < w * 16) {
      // stone grinds under the fingers
      const f = ['f1', 'f2', 'f3', 'f4'][Math.floor(R() * 4)];
      W.point(f + 'br', V3.set(...info.pieces[W.id[f + 'br']].m), A1);
      fx.blow(A1.x, A1.y - 1, A1.z, (R() - 0.5) * 3, 1.5, -2, 0.5, 1.8, 1.5, [0.10, 0.11, 0.12], { heat: -0.8, alpha: 0.7 });
      place.stone(A1.x, A1.y, A1.z, (R() - 0.5) * 5, 2 + R() * 4, -2 - R() * 4, 0.10 + R() * 0.22, 6);
    }
  }
  function slam() {
    G.kick(-15, 11);
    play('fjord-slam', { volume: 1 });
    fx.flash(-8, 458, -4, 40, [2.4, 2.2, 1.8]);
    for (let i = 0; i < 46; i++) {
      const x = -13 + (R() - 0.5) * 22, z = (R() - 0.5) * 14;
      if (i < 40) place.stone(x, 452.5, z, (R() - 0.5) * 13, 5 + R() * 11, (R() - 0.35) * 12, 0.12 + R() * R() * 0.85, 9);
    }
    for (let i = 0; i < 22; i++) {
      const a = R() * TAU, s = 4 + R() * 8;
      fx.blow(-11 + Math.cos(a) * 9, 451, -1 + Math.sin(a) * 6, Math.cos(a) * s, 2 + R() * 4, Math.sin(a) * s, 1.1 + R(), 3.6, 2.4, i % 3 ? [0.13, 0.14, 0.15] : SPRAY, { heat: -0.8, alpha: 0.7, drag: 1.4 });
    }
    for (let i = 0; i < 60; i++) fx.spark(-9 + (R() - 0.5) * 20, 452, (R() - 0.5) * 12, (R() - 0.5) * 18, 5 + R() * 13, (R() - 0.5) * 18, 0.7 + R() * 0.8, 0.05, 2);
  }
  function fallCam(r, t) {
    const P = cam.position, tall = core.view.tall;
    let n = 0, fov = 52, shake = 0.02;
    if (t < 4.3) {
      // back from the hole in its chest until the whole giant stands in the picture
      const a = sstep(0, 1.6, r), b = sstep(1.0, 4.7, r);
      P.copy(wk.base).lerp(V3.set(-34, 440, -96), a).lerp(V4.set(tall ? -26 : -58, tall ? 392 : 400, tall ? -14 : -40), b);
      look.copy(wk.to).lerp(V3.set(W.x, SEA + 118, W.z), sstep(0.5, 2.7, r));
      fov = lerp(50, tall ? 74 : 62, b);
      if (r < 0.25) shake = 0.7;
    } else if (t < 7.05) {
      // on the ledge, small, looking up: it tips over
      n = 1;
      const q = sstep(4.3, 7.0, t);
      P.set(5.5, 455.5, 9);
      W.point('head', LAMP, A1);
      look.set(lerp(W.x, A1.x * 0.7, 0.6), lerp(SEA + 150, A1.y, 0.75), A1.z);
      look.lerp(V3.set(-4, 470, -40), q * 0.35);
      fov = tall ? 78 : 66;
      shake = 0.05 + 0.10 * q;
    } else {
      // the hand comes down beside the rifle
      n = 2;
      const q = t - 7.05;
      P.set(5.6 - q * 0.05, 457.6 + q * 0.10, 15.4 + q * 0.12);
      look.set(-6.5, 455.6 - 2.4 * sstep(0.7, 3, q), -8);
      if (q < 0.9) look.y += 15 * sstep(0.8, 0, q);
      fov = tall ? 76 : 62;
      shake = 0.05 + 0.9 * Math.exp(-Math.max(0, t - 7.86) * 1.6) * (t > 7.86 ? 1 : 0);
    }
    if (n !== wk.cut) {
      wk.cut = n;
      S.kick = S.kickV = 0;
      if (n === 1) storm.strike({ at: [-330, -520], power: 1 });
    }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.03;
    cam.up.set(G.reduced ? 0 : Math.sin(S.t * 0.5) * 0.02, 1, 0);
    cam.lookAt(look);
    cam.fov = fov * (tall ? 1 : 0.92);
  }
  // after it: the rain stops, the cloud tears open, the last sun lies on the hand
  const qt = { t: 0 };
  function quietStep(dt) {
    const t = qt.t += dt, tall = core.view.tall, e = sstep(-1.5, 7.5, t), far = 1 - Math.exp(-Math.max(0, t - 5) * 0.03), sway = Math.sin(t * 0.12);
    st.fall += dt;
    fallPose(dt);
    place.dawn = damp(place.dawn || 0, 1, 0.9, dt);
    // a cold light from the left, as if the cloud had a second hole there: without it the giant would lie black on black
    { const k = sstep(0, 1.6, t); fx.flash(HOLD.x - 70, HOLD.y + 56, HOLD.z - 62, 200, [2.9 * k, 5.2 * k, 7.6 * k]); }
    // from beside the rifle the picture rises, slowly, until the whole hand lies there, the fire goes out in the chest, and the sun stands behind it all
    if (tall) {
      cam.position.set(lerp(-9, -17, e) + sway * 0.4, SEA + lerp(94, 102, e) + 1.5 * far, lerp(27, 43.5, e) + 1.5 * far);   // no farther: behind the slabs the ledge is bare
      look.set(lerp(-9, -14, e), SEA + lerp(88, 93, e), -34);
    } else {
      cam.position.set(lerp(1, -10, e) + sway * 0.6, SEA + lerp(94, 106, e) + 3 * far, lerp(27, 48, e) + 5 * far);
      look.set(-2, SEA + lerp(87, 84.5, e), -30);
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = tall ? 71 : 46;
    if (t > 1.2) G.end();
  }

  // ================================================================ the last ride: into the fire
  const LONG = {
    film: true, slow: 0.03, arc: 2.5, side: 1.0, rate: 0.8, blink: [2.42, 2.80], follow: true, aim: (out) => W.point('chest', HEART, out), keys: (D) => [[0, 40], [0.8, 44], [1.3, 60], [1.8, 88], [2.4, 104], [2.8, D - 62], [3.3, D - 34], [4.2, D - 12], [4.9, D]], cams: [
      [0, 2.5, 0.22, 2.1, 40], [0.8, 2.7, 0.45, 0.9, 42], [1.3, 1.1, 0.62, -4.6, 62], [2.4, -0.9, 0.35, -4.8, 60], [2.8, -0.9, 0.7, -4.6, 70], [3.4, -1.0, 0.35, -5.0, 58], [4.2, -0.75, 0.42, -5.4, 52], [4.9, 0.4, 0.5, -6.4, 50]
    ], /* the light of the shot in the glass would lie over the dark like fog */ events: [[0, () => { G.FX.uLight.value.w *= 0.12; }], [0.9, () => storm.strike({ at: [240, -620], power: 0.9 })]]
  };

  // ================================================================ before the game: it stands far out in the last light and turns its lamp, for ever
  const at = vec();
  function attract(dt) {
    st.attract += dt;
    const t = st.attract, tall = core.view.tall, sway = Math.sin(t * 0.05), rise = Math.sin(t * 0.041 + 1);
    // it stands in front of the sun and looks about; only its lamp goes round
    W.x = tall ? -80 : -116;
    W.z = -800;
    W.yaw = 0.05;
    W.phase = 0.30;
    W.speed = 0;
    if (tall) {
      cam.position.set(-20 + sway * 14, SEA + 56 + rise * 8, -120 + Math.cos(t * 0.036) * 16);
      at.set(-56, SEA + 84, -640);
      cam.fov = 56;
    } else {
      cam.position.set(-62 + sway * 26, SEA + 44 + rise * 9, -160 + Math.cos(t * 0.036) * 22);
      at.set(-24, SEA + 74, -640);
      cam.fov = 42;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    G.aside();
  }

  function lamps(glow) {
    const b = storm.beam, f = S.focus, pulse = 0.5 + 0.5 * Math.sin(S.w * 6), mist = 1 - 0.55 * st.mist;
    if (b.power > 0.02) {
      const k = b.power * mist, face = sstep(0.90, 0.998, V3.copy(cam.position).sub(b.p).normalize().dot(b.d));
      glow(b.p, 23 + 15 * face, (1.6 + 1.5 * face) * k, (1.32 + 1.25 * face) * k, (0.85 + 0.8 * face) * k, 12);
      sea.lamp(b.p, 9, 3.4 * k, 2.8 * k, 1.8 * k, 5);
    }
    for (const q of knees) W.mark(q.name, q.alive && st.phase === 'knees' ? 1 : 0);
    if (st.phase !== 'veil' || st.shown) {
      for (const t of tSeal) if (t.q.alive) glow(W.point(t.q.on, t.q.at, A1), 9, 2.4 * mist * (f === t ? 1.5 : 1), 0.6 * mist, 0.09, 6);
      for (const t of tKnee) if (t.q.alive && st.phase === 'knees') {
        W.point('shin' + t.q.s, t.q.at, A1);
        const top = water(A1.x, A1.z), left = (top - A1.y) / Math.max(t.vel.y, 0.5);      // seconds until it comes out
        if (A1.y > top) kit.lamp(A1, 10, 3.0 * (0.8 + 0.4 * pulse), 0.8, 0.12, { power: 1.4, pull: 5 });
        else if (left < 1.5) { const k = sstep(1.5, 0.7, left); sea.lamp(A1.setY(Math.max(A1.y, top - 7)), 3.0, 18 * k, 5.6 * k, 0.6 * k, 3.4); }
      }
      for (const t of tShut) if (t.q.alive && st.phase === 'shutters') glow(W.point('chest', t.q.at, A1), 6.5, 3.2 * (0.75 + 0.5 * pulse), 0.8, 0.12, 4);
      const open = (3 - count_(shut)) / 3;
      if (open > 0 && st.fall < 12) {
        const k = open * (st.phase === 'heart' ? 0.8 + 0.7 * G.beat(S.t) : 0.7) * (st.fall > 0 ? clamp(1.6 - st.fall / 8, 0, 1.6) : 1);
        W.point('chest', V3.copy(HEART).add(V4.set(0, 0, 6)), A1);
        // a soft light around it, thin enough to see the rings of fire inside
        const near = S.sc > 0.5 || S.cam === 'flight' ? 0.34 : 1;
        glow(A1, 22, 0.75 * k * near, 0.17 * k * near, 0.022 * k * near, 8);
        sea.lamp(A1, 14, 4.2 * k, 1.1 * k, 0.2 * k, 3);
      }
    }
    // white water around its legs
    for (const s of ['l', 'r']) {
      A1.copy(W.J['shin' + s].p).applyMatrix4(W.root);
      sea.wake(A1.x, A1.z, 17, st.phase === 'veil' && !st.shown ? 0 : 0.8);
    }
    kit.show();
  }

  return {
    id: 'c6', face: (out) => W.point('head', LAMP, out), own, targets, st, W, wk, seals, knees, shut, light: 'storm', help: 1, windMarks: 1, pause: 0.75, bells, get cut() {
      return { n: wk.cut, seconds: wk.r };
    }, get danger() {
      return st.danger;
    }, get stage() {
      return st.phase;
    }, count(s) {
      const p = st.phase === 'veil' ? st.next : st.phase, l = p === 'seals' ? seals : p === 'knees' ? knees : p === 'shutters' ? shut : null;
      s.targets = l ? l.length : 1;
      s.targetsLeft = l ? count_(l) : st.fall >= 0 ? 0 : 1;
    }, wind: (w) => 3.8 + Math.sin(w * 0.18 + 0.6) * 1.8 + Math.sin(w * 0.49) * 0.6, slowmo: () => lerp(1, 0.40, st.slow), pulse: (t) => st.phase === 'heart' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.r) : 1, hit, blocked, story, aimTargets,
    ride: (t) => t.kind === 'heart' ? LONG : t.kind === 'seal' && count_(seals) === 1 || t.kind === 'knee' && count_(knees) === 1 || t.kind === 'shutter' && count_(shut) === 1 ? WIDE : null, move(w) {
      swell.t = S.w;
      if (st.fall < 0) {
        posture();
        gait(w);
        if (st.phase === 'lost') reachOver(w);
      }
      partsStep(w);
      breath(w);
      beamStep(w);
      kit.step(w);
      const b = bells[2];
      W.point('pelvis', BELT, b.mesh.userData.pos);
      b.target.pos.copy(b.mesh.userData.pos).y -= 1.1;
      b.target.vel.set(0, 0, W.speed);
      for (const q of bells) q.step(w);
      if (st.splash > 0 && (st.splash -= w) <= 0) {
        // it catches itself with a hand
        W.point('palml', V3.set(...info.pieces[W.id.palml].m), A1);
        kit.column(A1.x + 10, A1.z + 20, 3.2);
        play('fjord-splash', { volume: 1, rate: 0.7, delay: 0.3 });
      }
    }, begin(n) {
      const part = ORDER[n];
      Object.assign(st, { phase: part, t: 0, danger: 0, slow: 0, fall: -1, next: '', shown: true, late: 0, mist: PART[part].mist, blind: 0, dark: false, lampOn: 1, steps: 0, splash: 0, reach: 0, slammed: false });
      wk.groan = false;
      swell.t = S.w;
      for (const r of swell.rings) r.set(0, 0, 0, 0);
      kit.clear();
      place.rags(9);
      loose.length = 0;
      W.reset();
      storm.S.auto = true;
      place.dawn = 0;
      place.dry = false;
      place.mist = st.mist;
      for (const [p, l] of [['seals', seals], ['knees', knees], ['shutters', shut]]) for (const q of l) {
        const k = PART[p].n + 1;
        q.alive = n < k;
        q.jet = 0;
        if (n >= k) W.J[q.name].hide = true;
      }
      for (const q of knees) W.legs[q.s].broken = q.alive ? 0 : 1;
      if (n > PART.seals.n) for (const s of ['l', 'r']) W.arms[s].limp = 1;
      stand(part);
      W.pace = 1;
      if (n === 3) G.loop('heart', 0.9);
      W.walk = PART[part].speed;
      W.step(0);
      for (let i = 0; i < 40; i++) {
        posture();
        armGoals(0.1);
        W.walk = 0;
        W.step(0.1);
      }
      W.z = PART[part].from;
      W.x = PART[part].x;
      W.pose();
      place.lighthouse(false);
      storm.beam.on = true;
      for (const b of bells) b.reset(n > 0);
      for (const t of targets) t.seen = false;
    }, remember() {}, frame() {
      const tall = core.view.tall, p = st.phase === 'veil' ? st.next : st.phase, y = G.gun.yawOf(V3.set(W.x, 0, W.z));
      const pitch = [-3.6, -2.4, 0.2, 4.2][PART[p]?.n] ?? 3;
      return { y: y * 0.8 + (tall ? 0.6 : 3.4) * RAD, p: (pitch + (tall ? -0.6 : 0.6)) * RAD };
    }, film: fallStep, quiet: quietStep, attract, opening: { hero(t, P, K) { W.point('head', LAMP, K); P.set(K.x + 62 - t * 8, SEA + 20 + t * 5, K.z + 176 - t * 10); P.y = Math.max(P.y, water(P.x, P.z) + 6); K.y -= 18; return core.view.tall ? 70 : 56; } }, lamps, look() {
      const d = V3.set(W.x, SEA + 100, W.z).distanceTo(cam.position), px = core.U.uPix.value * core.view.DPR / core.tier.near, see = st.fall > 5 || core.seen(V3, 160, G.gun.glass()), near = st.fall > 0 || d * px < 0.42, m = W.body.meshes;   // once it falls, its hand is beside the lens however far its feet are
      if (S.cam === 'quiet' || S.cam === 'film' && wk.cut > 0) G.rifle.show(true);   // it lies where it was, small beside the hand
      place.slab(st.fall < 4.3 || S.cam === 'eye');   // the stone at arm's length makes room for the real one
      ledge.visible = st.fall > 3 || cam.position.distanceTo(EP) > 3 && cam.position.distanceTo(EP) < 60;
      const hidden = st.phase === 'veil' && !st.shown && st.t > VEIL - 0.1;
      m[0].visible = m[1].visible = m[2].visible = see && near && !hidden;
      m[3].visible = see && !near && !hidden;
      for (const b of bells) for (const q of [b.mesh]) {
        q.visible = core.seen(q.userData.pos, 3, G.gun.glass()) && !(b === bells[2] && hidden);
        q.geometry = q.userData.pos.distanceTo(cam.position) * px < 0.1 ? q.userData.near : q.userData.far;
        q.userData.caster.visible = false;
      }
    }, shadowAt(out) {
      if (st.fall >= 6) {
        out.set(-2, 452, -14);
        return 34;
      }
      out.set(W.x, SEA + 105, W.z);
      return 150;
    }, sounds() {
      const d = clamp(500 / Math.max(-W.z, 150), 0.25, 1);
      return { ...place.sounds(), 'fjord-giant': [st.fall >= 0 ? Math.max(0, 0.4 - st.fall * 0.05) : 0.55 * d * (st.phase === 'veil' && !st.shown ? 0.4 : 1), 1, G.pan(V3.set(W.x, 0, W.z))] };
    }, dispose() {
      storm.beam.on = false;
      place.dawn = place.mist = 0;
      place.dry = false;
      own.dispose();
    },
  };
}
