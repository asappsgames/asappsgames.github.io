// c5, the minefield. A heavy swell in the last red light. Three lamp ships without a soul on board guard a field of chained mines, and behind it a floating dock builds the hand of something enormous.
// New in this mission: rise and fall. The furnace of a ship lies at the waterline: it shows when a wave lifts it. A mine passes its fire on to the next one only while that one rides high,
// and the waves run along the chains: shot at the right moment, one bullet clears five. In the end the crane swings its great mine over the deck, and one shot opens the clamp.
// Files: fjord/ships.bin (make_ships.py). The end of the dock is not a film: the two halves flood and go down by themselves (sink() in fjord-kit.js), only what lets go when is written here.
import * as THREE from 'three';
import { RAD, TAU, clamp, damp, lerp, sstep } from './core.js';
import { SHORT } from './flight.js';
import { createEnds } from './fjord-ends.js';
import { SEA } from './fjord-sea.js';
import { SOOT, SPRAY, WIDE, createFjordKit } from './fjord-kit.js';

// where the lamp ships keep watch: x, z, which way they look, how far they drift to and fro
const WATCH = [[-46, -418, 88, 16], [58, -566, -84, 20], [-22, -722, 96, 24]];
// the two chains, from left to right as the waves run
const CHAIN = [[-72, -52, -32, -12, 8], [44, 64, 84, 104, 124]], MINE_Z = -646, KNOT = [26, -662];
const FUSE = 0.5, HIGH = -0.5;   // seconds of the world until the fire is at the next mine; how high a mine must ride to take it (metres over the calm sea)
const DOCK = { x: -34, z: -880, yaw: 10 }, HUNT = 17;   // the dock; seconds a skimmer needs to the foot of the cliff
const LAST = 40;   // seconds until the crane has its mine in the water

export function createMines(G, { ships }) {
  const { S, fx, metals, core, play, R, cam } = G, own = core.scope(), place = G.place, { swell, sea, storm } = place, kit = createFjordKit(G, own), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  own.pack(ships);
  const V3 = vec(), V4 = vec(), A1 = vec(), B1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), M4 = new THREE.Matrix4(), ONE = vec(1, 1, 1), UP = vec(0, 1, 0), ZAX = vec(0, 0, 1);
  const hull = metals.metal(own, { PLATES: 1, CUT: 1 }), plain = metals.metal(own, { CUT: 1 }), info = ships.js, HEART = vec(...info.heart), LAMP = vec(...info.mast);
  const water = (x, z) => SEA + swell.at(x, z);

  // ================================================================ the lamp ships: two halves that belong together until a bullet finds the furnace
  const fleet = WATCH.map(([x, z, yaw, drift], k) => {
    const bow = metals.machine(own, ships, 'shipbow', hull), stern = metals.machine(own, ships, 'shipstern', hull);
    for (const m of [bow, stern]) Object.assign(m.userData, { pos: vec(), sand: 0.05, seed: 0.13 + k * 0.29 });
    return { k, x0: x, z0: z, yaw0: yaw * RAD, drift, bow, stern, side: Math.cos((yaw - 90) * RAD) > 0 ? 1 : -1, alive: true, body: { x, z, yaw: yaw * RAD, len: 54, beam: 15, stiff: 0.85, spring: 3.4, damp: 2.0 }, heart: vec(), lamp: vec(), wrecks: null, fire: 0, dark: 1 };
  });
  // ================================================================ the mines
  const mineMesh = { near: null, far: null };
  for (const k of ['near', 'far']) {
    const g = ships.geo[k === 'near' ? 'mine' : 'mine_far'], m = new THREE.InstancedMesh(g, plain, 10);
    own.keep(m);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.onBeforeRender = () => {
      const u = plain.uniforms;
      u.uQ.value.copy(g.userData.q);
      u.uUs.value = g.userData.us;
      Object.assign(u.uSand, { value: 0.05 });
      Object.assign(u.uHeat, { value: 1.2 });
      plain.uniformsNeedUpdate = true;
    };
    mineMesh[k] = own.add(m);
  }
  const mineShadow = own.shadowOf(core.shadow.caster(ships.geo.mine_far));
  mineShadow.visible = false;
  const mines = CHAIN.flatMap((xs, c) => xs.map((x, i) => ({ c, i, k: c * 5 + i, x, z: MINE_Z + Math.abs(x) * -0.12 + (c ? 4 : 0), alive: true, y: 0, vy: 0, pos: vec(), eye: vec(), q: new THREE.Quaternion(), left: vec(), right: vec(), high: 0, lit: -1, vel: vec() })));
  const chainOf = (c) => mines.filter((m) => m.c === c), knot = { pos: vec(), alive: true };
  const moor = [vec(), vec()];
  const links = kit.chains([
    ...[0, 1].flatMap((c) => chainOf(c).slice(1).map((m, i) => ({ from: chainOf(c)[i].right, to: m.left, a: chainOf(c)[i], b: m, sag: 4.5 }))),
    { from: chainOf(0)[4].right, to: knot.pos, a: chainOf(0)[4], b: knot, sag: 4 }, { from: knot.pos, to: chainOf(1)[0].left, a: knot, b: chainOf(1)[0], sag: 4 },
    { from: moor[0], to: chainOf(0)[0].left, a: chainOf(0)[0], b: chainOf(0)[0], sag: 7 }, { from: chainOf(1)[4].right, to: moor[1], a: chainOf(1)[4], b: chainOf(1)[4], sag: 7 }
  ], 0.34);
  const fires = [];   // fire on its way along a chain: { from, to, t }

  // ================================================================ the dock with its crane, and the great mine on the hook
  const pieces = info.pieces, D = info.dockScale ?? 1, id = {};   // D: the numbers below are those of the drawing
  pieces.forEach((p, i) => { if (p) id[p.name] = i; });
  const dockMat = metals.skeleton(own, ships, ['dock', 'dockfine', 'dock_far'], pieces, { PLATES: 1 }), dock = {
    ...dockMat, body: { x: DOCK.x, z: DOCK.z, yaw: DOCK.yaw * RAD, len: 70, beam: 225, stiff: 0.42, spring: 0.9, damp: 1.1 }, m: new THREE.Matrix4(), lurch: 0, lurchV: 0
  };
  dockMat.mat.uniforms.uSand.value = 0.04;
  own.shadowOf(dockMat.caster(ships.geo.dock_far));
  const TROLLEY = vec(...info.trolley), mother = metals.machine(own, ships, 'mother', hull), clamp_ = metals.machine(own, ships, 'clamp', plain);
  for (const m of [mother, clamp_]) Object.assign(m.userData, { pos: vec(), sand: 0.04, seed: 0.4 });
  const hang = { rope: 38, a: 0, va: 0, b: 0, vb: 0, on: true, p: vec(), v: vec(), q: new THREE.Quaternion(), spin: 0, top: vec() };
  const cable = [0, 1].map(() => ({ from: vec(), to: vec(), sag: 0 })), cables = kit.chains(cable, 0.22);
  const toDock = (local, out) => out.copy(local).applyMatrix4(dock.m);
  // what can stand between the eye and the clamp: the fingers of the hand and the tower of the crane, as rods [a, b, radius] in the space of the dock
  const RODS = [];
  {
    const c = (n) => vec(...pieces[id[n]].c), h = (n) => pieces[id[n]].h, grow = (n, r) => {
      const p = c(n), l = h(n)[1];
      RODS.push([vec(p.x, p.y - l, p.z), vec(p.x, p.y + l, p.z), r]);
    };
    for (const f of ['f1', 'f2', 'f3', 'f4']) for (const s of ['a', 'b']) grow('h_' + f + s, 2.5 * D);
    grow('h_palm', 9.5 * D);
    RODS.push([vec(46 * D, 24 * D, -20 * D), vec(46 * D, 72 * D, -20 * D), 6.4 * D]);
  }
  /** where the clamp will be T seconds from now, as well as it can be told */
  const clampAt = (T, out) => {
    const w0 = 0.52, a = hang.a * Math.cos(w0 * T) + hang.va / w0 * Math.sin(w0 * T), L = hang.rope;
    return toDock(V4.copy(TROLLEY).add(A1.set(Math.sin(a) * L, -Math.cos(a) * L, 0)), out);
  };
  /** is a finger or the crane in front of it? */
  function covered(T) {
    clampAt(T, B1);
    const E = G.gun.EP, d = V3.copy(B1).sub(E), L = d.length();
    d.divideScalar(L);
    for (const [a, b, r] of RODS) {
      // distance between the line of sight and a rod
      const p = toDock(a, A1), u = toDock(b, V4).sub(p), n = Math.abs(u.dot(Q3.crossVectors(d, u).normalize())), w = p.sub(E), c = Q3.crossVectors(d, u), l = c.length();
      if (l < 1e-4) continue;
      const dist = Math.abs(w.dot(c)) / l, t = (V3.dot(u) * V3.dot(w) - u.dot(w)) / (u.lengthSq() - V3.dot(u) ** 2);
      if (dist < r && t > -0.02 && t < 1.02 && n < 1e9) return true;
    }
    return false;
  }
  const Q3 = vec();

  // ================================================================ the skimmers: they leap from wave to wave
  const skim = [0, 1].map((k) => {
    const m = metals.machine(own, ships, 'skimmer', plain);
    Object.assign(m.userData, { pos: vec(0, -900, 0), vel: vec(), sand: 0.03, seed: 0.2 + k * 0.4 });
    return { k, m, state: 'wait', t: 0, y: 0, vy: 0, pos: m.userData.pos, vel: m.userData.vel, q: new THREE.Quaternion(), roll: 0, pitch: 0, yaw: 0, air: false, over: false, wreck: null };
  });
  const COURSE = [[[-128, -850], [-150, -700], [-60, -560], [40, -470], [-40, -340], [30, -220], [-14, -110], [0, -44]], [[150, -850], [170, -690], [70, -590], [-50, -480], [60, -360], [-20, -240], [22, -130], [6, -44]]].map((l) => new THREE.CatmullRomCurve3(l.map(([x, z]) => vec(x, 0, z))));

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const EP = G.gun.EP;
  const tHeart = fleet.map((s, k) => target({ kind: 'lampship', s, r: 2.7, view: 14, wide: 3.6, rank: 1 + k * 0.1, rate: 0.75, slow: 1.25, worth: 90, guard: (T) => hidden(s.heart, s.body.vel, T, 1.4) }));
  const tMine = mines.map((m) => target({ kind: 'mine', m, r: 3.0, view: 20, rate: 0.6, slow: 1.2, worth: 70, guard: (T) => hidden(m.pos, m.vel, T, 1.2) || (S.auto && !runs(m, T)) }));
  const tKnot = target({ kind: 'mine', r: 2.2, view: 16, hidden: true, rate: 0.5, worth: 120 });
  const tSkim = skim.map((s) => target({ kind: 'skimmer', s, r: 3.4, view: 15, rank: 0, rate: 1.2, worth: 120, guard: (T) => hidden(V4.copy(s.pos).setY(s.pos.y + 1.5), s.vel, T, 0.8) }));
  const tClamp = target({ kind: 'clamp', worth: 200, r: 3.0, view: 26, rank: 0.5, ring: 0.8, slow: 1.7, guard: (T) => covered(T), follow: (T, out) => clampAt(T, out) });
  /** a ledge on the wall that the rifle can see: side 1 right, -1 left; the bell hangs four metres over it */
  const ledge = (side) => {
    const l = place.ledges.filter((p) => p[0] * side > 60).sort((a, b) => Math.hypot(a[0], a[2] + 700) - Math.hypot(b[0], b[2] + 700))[0];
    return [l[0], l[1] + 3.9, l[2]];
  };
  // bells: under the gallery of the lighthouse, in the frame of a bell buoy, on a ledge of the right-hand wall
  const buoyBell = metals.machine(own, place.shore, 'bellbuoy', plain), bellFloat = { x: 128, z: -412, yaw: 0.4, len: 9, beam: 9, stiff: 1.1, spring: 9, damp: 2.4 };
  Object.assign(buoyBell.userData, { pos: vec(), sand: 0.05, seed: 0.6 });
  const bells = [[place.tower.x + 3.1, place.tower.y + 21.4, place.tower.z + 2.2], [128, SEA + 4, -412], ledge(1)].map((p, i) => G.bell(own, p, i));
  for (const i of [0, 1]) bells[i].frame.visible = bells[i].frame.userData.caster.visible = false;
  const targets = [...tSkim, ...tHeart, ...tMine, tKnot, tClamp, ...bells.map((b) => b.target)];
  /** does a wave stand in front of it when the bullet arrives? */
  function hidden(p, v, T, lift) {
    A1.copy(p).addScaledVector(v, T);
    return swell.hides(A1, EP, T, lift);
  }
  const rides = (m, T) => swell.at(m.x, m.z, swell.t + T);
  /** would the fire run from here to the end of the chain? (only the pilot of the tests asks) */
  function runs(m, T) {
    if (st.t > 26) return false;
    const c = chainOf(m.c);
    let t = T, n = 0;
    for (let i = m.i + 1; i < 5; i++) {
      if (!c[i].alive) continue;
      t += FUSE;
      if (rides(c[i], t) < HIGH + 0.4) return n > 2 && st.t > 14;
      n++;
    }
    return m.i === 0 || !c[0].alive;
  }
  const st = { phase: '', t: 0, alert: 0, danger: 0, slow: 0, attract: 0, end: -1, sent: 0, chains: 0, late: 0, horn: 0, saved: null, dark: 0 };
  const afloat = () => fleet.reduce((n, s) => n + (s.alive ? 1 : 0), 0), left = () => mines.reduce((n, m) => n + (m.alive ? 1 : 0), 0), racing = () => skim.reduce((n, s) => n + (s.state === 'on' ? 1 : 0), 0);

  function aimTargets() {
    const ph = st.phase;
    fleet.forEach((s, k) => {
      const t = tHeart[k];
      t.on = S.play && s.alive && (ph === 'lamps' || ph === 'mines');
      t.pos.copy(s.heart);
      t.vel.copy(s.body.vel || V3.set(0, 0, 0));
    });
    mines.forEach((m, k) => {
      const t = tMine[k], c = chainOf(m.c);
      t.on = S.play && m.alive && m.lit < 0 && ph === 'mines';
      t.pos.copy(m.pos);
      t.vel.copy(m.vel);
      // the first of a chain is the one to look at: from there the fire runs with the waves
      const first = c.find((q) => q.alive);
      t.rank = 1 + (m === first ? 0 : 0.4) + m.c * 0.05;
    });
    tKnot.on = S.play && ph === 'mines' && knot.alive;
    tKnot.pos.copy(knot.pos);
    skim.forEach((s, k) => {
      tSkim[k].on = S.play && s.state === 'on' && s.t > 0.8;
      tSkim[k].pos.copy(s.pos).y += 1.2;
      tSkim[k].vel.copy(s.vel);
    });
    tClamp.on = S.play && ph === 'dock' && st.t > 0.7 && hang.on;
    tClamp.pos.copy(hang.p);
  }

  // ================================================================ hits
  const boomAt = (p, volume, rate) => play('fjord-mine', { volume, rate, delay: Math.min(G.later(p) * 0.55, 1.4), pan: G.pan(p) });
  const ends = createEnds(G, kit);
  function hitShip(s, dir, t) {
    s.alive = false;
    const p = s.heart.clone();
    fx.burst(p, V4.set(0, 6, 4).clone(), { n: 110, speed: 46, size: 0.15, fire: 14, scale: 2.8, dark: 4 });
    fx.debris([5, 0, 1, 2], 26, p, V4.set(0, 8, 8), 27, 1.4, 12);
    fx.flash(p.x, p.y + 3, p.z, 130, [11, 5, 1.7], 0.08);
    kit.column(p.x, p.z + 3, 0.7);
    kit.light(V4.copy(p).setY(p.y + 4), 10, [9, 3.8, 1.0], 2, 0.9);
    play('burst', { volume: 1, rate: 0.72, delay: G.later(p) * 0.5, pan: G.pan(p) });
    play('groan', { volume: 0.55, rate: 1.2, delay: 0.6, pan: G.pan(p) });
    ends.ship(s, p, t, dir);
    s.fire = 7;
    kit.burn(p.x, p.z + 4, 8, 9);
  }
  /** a mine goes up; the fire goes on to its neighbours */
  function blast(m, chained, t = null) {
    if (!m.alive) return;
    m.alive = false;
    m.lit = -1;
    const p = m.pos;
    ends.mine(m, t, chained);
    boomAt(p, chained ? 0.75 : 0.95, 0.86 + R() * 0.24);
    G.kick(0.9, (R() - 0.5) * 0.8);
    const c = chainOf(m.c);
    for (const d of [1, -1]) {
      const n = c[m.i + d];
      if (n?.alive && n.lit < 0) fires.push({ from: m, to: n, t: 0, p: vec() });
    }
    if (chained) {
      st.run++;
      G.bonus('chain', st.run);
      S.hits++;
      G.points('hits', 35);
      G.emit('hit', { kind: 'mine', distance: Math.round(p.distanceTo(EP)), points: 35, clean: false });
    }
    if (!c.some((q) => q.alive)) chainGone(m.c);
  }
  /** the last mine of a chain takes a mooring of the dock with it */
  function chainGone(c) {
    st.chains++;
    const p = moor[c];
    fx.burst(p, V4.set(0, 8, 6).clone(), { n: 60, speed: 34, fire: 9, scale: 2.2, dark: 5 });
    fx.flash(p.x, p.y, p.z, 110, [9, 4, 1.4]);
    dock.lurchV += c ? 0.05 : -0.05;
    hang.va += c ? -0.16 : 0.16;
    play('groan', { volume: 0.8, rate: 0.9, delay: 0.5 });
    storm.strike({ at: [c ? 330 : -260, -1500], power: 0.9 });
  }
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    st.run = 0;
    if (t.kind === 'lampship') return hitShip(t.s, dir, t);
    if (t.kind === 'skimmer') return hitSkimmer(t.s, dir, t);
    if (t === tKnot) {
      // the iron buoy where both chains meet: nobody tells, but it lights them both
      knot.alive = false;
      kit.column(knot.pos.x, knot.pos.z, 0.9, { fire: 1 });
      boomAt(knot.pos, 0.8, 1.2);
      G.bonus('extra', 1);
      for (const m of [chainOf(0)[4], chainOf(1)[0]]) if (m.alive) fires.push({ from: knot, to: m, t: 0, p: vec(), sure: true });
      return;
    }
    if (t.kind === 'mine') {
      blast(t.m, false, t);
      return;
    }
    startEnd();
  }
  /** the wave took the bullet, or a finger did */
  function blocked(t, dir, p) {
    if (t.kind === 'clamp') return;
    V3.copy(p).addScaledVector(dir, -14);
    place.splash(V3.setY(water(V3.x, V3.z)), 1.2);
  }
  function hitSkimmer(s, dir, t) {
    s.state = 'wreck';
    const p = s.pos;
    fx.burst(p, V4.copy(s.vel).multiplyScalar(0.5).add(A1.set(0, 8, 0)).clone(), { n: 100, speed: 40, size: 0.12, fire: 14, scale: 1.8, dark: 6 });
    fx.debris([5, 1, 2], 20, p, V4.copy(s.vel).multiplyScalar(0.7), 22, 1.0, 9);
    fx.flash(p.x, p.y, p.z, 90, [10, 4.8, 1.7], 0.06);
    play('burst', { volume: 0.9, rate: 1.1, delay: G.later(p) * 0.5, pan: G.pan(p) });
    ends.skiff(s, t, dir);
  }

  // ================================================================ everything that floats
  function fleetStep(w) {
    for (const s of fleet) {
      const b = s.body;
      if (s.alive) {
        const t = S.w * 0.11 + s.k * 2.1;
        b.x = s.x0 + Math.sin(t) * s.drift;
        b.z = s.z0 + Math.cos(t * 0.7) * 8;
        b.yaw = s.yaw0 + Math.sin(t * 0.8 + 1) * 7 * RAD;
        kit.float(b, w);
        for (const m of [s.bow, s.stern]) {
          m.userData.pos.copy(b.pos);
          m.userData.heat = 1 + 0.25 * Math.sin(S.w * 5 + s.k * 2) + (S.focus?.s === s ? 0.35 * (1 + Math.sin(S.w * 8)) : 0);
          metals.put(m, b.pos, b.q);
        }
        s.heart.set(HEART.x * s.side, HEART.y, HEART.z).applyQuaternion(b.q).add(b.pos);
        s.lamp.copy(LAMP).applyQuaternion(b.q).add(b.pos);
      } else if (s.wrecks) {
        for (const [i, k] of s.wrecks.entries()) {
          if (k.p.y < SEA - 70) continue;
          if (!i || k !== s.wrecks[0]) kit.sink(k, w);
          const m = i ? s.stern : s.bow;
          m.userData.pos.copy(k.p);
          m.userData.heat = Math.max(0.12, 1 - k.t * 0.12);
          metals.put(m, V3.set(0, -1, -k.z).applyQuaternion(k.q).add(k.p), k.q);
          if (i && s.dark_) s.lamp.set(0, -900, 0);
          else if (i) s.lamp.copy(LAMP).add(V4.set(0, -1, -k.z)).applyQuaternion(k.q).add(k.p);
          // the sea boils where air comes out
          if (w > 0 && k.under > 0.55 && k.p.y > SEA - 26 && R() < w * 9) fx.blow(k.p.x + (R() - 0.5) * 16, water(k.p.x, k.p.z), k.p.z + (R() - 0.5) * 16, 0, 4 + R() * 5, 0, 1.6, 3.4, 1.4, SPRAY, { fall: 7, alpha: 0.8, heat: -0.5 });
        }
        s.fire -= w;
        if (s.fire > 0 && w > 0 && (s.puff = (s.puff || 0) - w) < 0) {
          s.puff = 0.12;
          const k = s.wrecks[R() < 0.5 ? 0 : 1];
          V3.set((R() - 0.5) * 8, 4, k.z > 0 ? -12 : 12).applyQuaternion(k.q).add(k.p);
          if (V3.y > water(V3.x, V3.z)) fx.blow(V3.x, V3.y, V3.z, S.wind * 0.5, 6 + R() * 4, 0, 2.6, 6.0, 4.4, SOOT, { heat: 1.1, rise: 7, alpha: 1 });
        }
      }
    }
  }
  function minesStep(w) {
    for (const m of mines) {
      if (!m.alive) continue;
      const h = swell.at(m.x, m.z), y = h * 0.96 + 0.7;
      if (w > 0) {
        const v = (y - m.y) / w;
        m.vel.set(0, clamp(v, -14, 14), 0);
      }
      m.y = y;
      m.pos.set(m.x, SEA + y, m.z);
      swell.lean(m.x, m.z, V3, 6);
      m.q.setFromEuler(E3.set(Math.atan(V3.z) * 0.8 + Math.sin(S.w * 1.3 + m.k) * 0.09, m.k * 0.7 + Math.sin(S.w * 0.3 + m.k) * 0.3, -Math.atan(V3.x) * 0.8 + Math.sin(S.w * 1.1 + m.k * 2) * 0.09, 'YXZ'));
      m.eye.set(0, 3.4, 0).applyQuaternion(m.q).add(m.pos);
      m.left.set(-3, 0, 0).add(m.pos);
      m.right.set(3, 0, 0).add(m.pos);
      m.high = damp(m.high, h > HIGH ? 1 : 0, 9, w);
      if (m.lit >= 0 && (m.lit -= w) < 0) blast(m, true);
    }
    knot.pos.set(KNOT[0], knot.alive ? water(...KNOT) + 0.4 : -900, KNOT[1]);
    let n = 0;
    for (const m of mines) if (m.alive) {
      M4.compose(m.pos, m.q, ONE);
      mineMesh.near.setMatrixAt(n, M4);
      mineMesh.far.setMatrixAt(n++, M4);
    }
    ends.leapStep(w, (m) => { if (n < 10) { mineMesh.near.setMatrixAt(n, m); mineMesh.far.setMatrixAt(n++, m); } });
    mineMesh.near.count = mineMesh.far.count = n;
    mineMesh.near.instanceMatrix.needsUpdate = mineMesh.far.instanceMatrix.needsUpdate = true;
    for (const c of links.list) c.gone = !(c.a.alive && c.b.alive);
    links.step();
    // fire runs along the chain; a mine that lies in the trough drowns it
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i];
      f.t += w;
      const k = Math.min(1, f.t / FUSE), a = f.from.pos.y < 0 ? V3.set(...KNOT).setZ(KNOT[1]).setY(SEA) : f.from.pos;
      f.p.lerpVectors(a, f.to.pos, k);
      f.p.y = Math.max(water(f.p.x, f.p.z) + 0.5, f.p.y - 2 * 4 * k * (1 - k));
      if (w > 0) for (let j = 0; j < 3; j++) fx.spark(f.p.x, f.p.y, f.p.z, (R() - 0.5) * 9, 4 + R() * 8, (R() - 0.5) * 9, 0.35 + R() * 0.35, 0.07);
      if (k < 1) continue;
      fires.splice(i, 1);
      if (!f.to.alive) continue;
      if (f.sure || swell.at(f.to.x, f.to.z) > HIGH) blast(f.to, true);
      else {
        for (let j = 0; j < 7; j++) fx.blow(f.p.x + (R() - 0.5) * 3, f.p.y, f.p.z, 0, 3 + R() * 3, 0, 0.9, 2.2, 1.3, SPRAY, { heat: -0.6, alpha: 0.7, rise: 3 });
        play('fjord-steam', { volume: 0.25, rate: 1.5, delay: 0.3, pan: G.pan(f.p) });
      }
    }
  }
  function skimStep(w) {
    for (const s of skim) {
      if (s.state === 'wreck') {
        const b = s.wreck;
        if (b.p.y < SEA - 40) {
          s.state = 'gone';
          continue;
        }
        ends.skiffStep(s, w);
        s.pos.copy(b.p);
        s.m.userData.heat = 0.2;
        metals.put(s.m, b.p, b.q);
        if (!s.wet && b.p.y < water(b.p.x, b.p.z) + 1) {
          s.wet = true;
          kit.column(b.p.x, b.p.z, 0.5);
          play('fjord-splash', { volume: 0.7, delay: G.later(b.p) * 0.5, pan: G.pan(b.p) });
        }
        if (w > 0 && R() < w * 14 && b.under < 0.6) fx.blow(b.p.x, b.p.y, b.p.z, b.v.x * 0.3, 3, b.v.z * 0.3, 1.5, 3.4, 2.6, SOOT, { heat: 0.8, rise: 5 });
        continue;
      }
      if (s.state !== 'on' || w <= 0) {
        if (s.state !== 'on') s.pos.y = -900;
        continue;
      }
      s.t += w * (s.t > 0 ? 0.55 + 0.45 * Math.min(1, G.hand.noise) : 1);   // a quiet rifle: they need longer to find where the shots come from
      if (s.t < 0) continue;
      const c = COURSE[s.k], k = clamp(s.t / HUNT, 0, 1), p = c.getPoint(k, V3), n = c.getPoint(Math.min(1, k + 0.012), V4), h = SEA + swell.at(p.x, p.z) + 1.7, was = s.pos.clone();
      if (s.t - w < 0) s.y = h;
      s.vy -= 11 * w;
      s.y += s.vy * w;
      const up = (h - s.h) / w || 0;
      s.h = h;
      if (s.y < h) {
        // on the water: it follows the wave, and flies off the top of it
        if (s.air > 0.35) {
          fx.R() < 1 && place.splash(A1.set(p.x, h - 1.5, p.z), 1.3);
          kit.stir(p.x, p.z, 4, 0.8, 1.6, 5);
        }
        s.y = h;
        s.vy = Math.max(s.vy, clamp(up * 1.12, -8, 13));
        s.air = 0;
        if (R() < 0.8) for (let i = 0; i < 2; i++) fx.spark(p.x + (R() - 0.5) * 6, h - 0.8, p.z + 3, (R() - 0.5) * 16, 4 + R() * 7, 6 + R() * 8, 0.5 + R() * 0.4, 0.13, 2);
        if (R() < 0.35) fx.blow(p.x + (R() - 0.5) * 5, h - 1, p.z - 4, 0, 3 + R() * 3, -4, 1.0, 3.6, 1.1, SPRAY, { fall: 5, alpha: 0.6, heat: -0.6 });
      } else s.air += w;
      s.pos.set(p.x, s.y, p.z);
      if (s.t > w * 2) s.vel.copy(s.pos).sub(was).multiplyScalar(1 / w);
      const dx = n.x - p.x, dz = n.z - p.z, yaw = Math.atan2(-dx, -dz), turn = Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)) / Math.max(w, 1e-4);
      s.yaw = yaw;
      s.roll = damp(s.roll, clamp(turn * 0.55, -0.7, 0.7), 5, w);
      s.pitch = damp(s.pitch, clamp(s.vy * 0.03, -0.35, 0.4), 6, w);
      s.q.setFromEuler(E3.set(s.pitch, s.yaw, s.roll, 'YXZ'));
      s.m.userData.heat = 1.2;
      metals.put(s.m, s.pos, s.q);
      if (k >= 1) ram(s);
    }
  }
  /** one that got through runs into the foot of the cliff */
  function ram(s) {
    s.state = 'gone';
    kit.column(s.pos.x, s.pos.z, 2.2, { fire: 1.4 });
    for (let i = 0; i < 14; i++) fx.blow((R() - 0.5) * 22, SEA + 30 + R() * 34, -26 - R() * 10, (R() - 0.5) * 5, 15 + R() * 10, 4, 4, 8, 2.4, SPRAY, { fall: 11, alpha: 0.7, heat: -0.5 });
    fx.flash(0, SEA + 40, -40, 90, [9, 4.4, 1.6], 0.12);
    play('burst', { volume: 1, rate: 0.8 });
    G.kick(-7, 9);
    S.breath = 0;
    G.penalty('rammed');
  }

  // ================================================================ the dock on its moorings, the crane with its load
  const dq = new THREE.Quaternion(), dp = vec();
  function dockStep(w) {
    const b = dock.body;
    if (w > 0) {
      dock.lurchV += (-dock.lurch * 0.25 - dock.lurchV * 0.35) * w;
      dock.lurch += dock.lurchV * w;
    }
    b.x = DOCK.x + Math.sin(S.w * 0.13) * 2 + dock.lurch * 60;
    b.yaw = DOCK.yaw * RAD + dock.lurch * 0.9;
    // it lies across the waves: its long side is x, so what float() calls beam is its length
    kit.float(b, w);
    dock.m.compose(b.pos, b.q, ONE);
    dock.root.copy(dock.m);
    toDock(V3.set(-94, 3, 28).multiplyScalar(D), moor[0]);
    toDock(V3.set(94, 3, 28).multiplyScalar(D), moor[1]);
    hangStep(w);
  }
  function hangStep(w) {
    if (!hang.on) return;
    if (w > 0) {
      // a pendulum of two hundred tonnes, pushed by the roll of the dock
      const w0 = 0.52, want = st.phase === 'dock' ? 0.36 : 0.12, amp = Math.hypot(hang.a, hang.va / w0);
      hang.va += (-w0 * w0 * hang.a + (want - amp) * 0.25 * Math.sign(hang.va || 1) * w0) * w;
      hang.a += hang.va * w;
      hang.vb += (-w0 * w0 * hang.b - dock.body.vp * 0.4 - hang.vb * 0.1) * w;
      hang.b += hang.vb * w;
    }
    toDock(TROLLEY, hang.top);
    const was = V3.copy(hang.p);
    toDock(V4.copy(TROLLEY).add(A1.set(Math.sin(hang.a) * hang.rope, -Math.cos(hang.a) * hang.rope, Math.sin(hang.b) * hang.rope * 0.5)), hang.p);
    if (w > 0) hang.v.copy(hang.p).sub(was).multiplyScalar(1 / w);
    hang.q.setFromEuler(E3.set(hang.b * 0.6, dock.body.yaw + Math.sin(S.w * 0.17) * 0.2, hang.a, 'YXZ'));
    clamp_.userData.pos.copy(hang.p);
    metals.put(clamp_, hang.p, hang.q);
    mother.userData.pos.copy(V3.set(0, -10.6, 0).applyQuaternion(hang.q).add(hang.p));
    metals.put(mother, mother.userData.pos, hang.q);
    cable.forEach((c, i) => {
      toDock(V4.copy(TROLLEY).add(A1.set(0, -1, i ? 1.6 : -1.6)), c.from);
      c.to.set(0, 3.0, i ? 0.5 : -0.5).applyQuaternion(hang.q).add(hang.p);
    });
    cables.step();
  }

  // ================================================================ the story
  const go = (p) => {
    st.phase = p;
    st.t = 0;
  }, quietNow = () => !G.flight.fl.on && G.flight.fl.after < 0;
  function hunt() {
    for (const s of skim) Object.assign(s, { state: 'on', t: -s.k * 3.4, vy: 0, air: 0, h: 0, over: false });
    st.sent = 2;
    play('horn', { volume: 0.25, rate: 1.7 });
    G.hint(G.gun.inp.mouse ? 'breath' : 'cancel');
  }
  const hunted = () => { st.danger = Math.max(st.danger, 0.8 * skim.reduce((m, s) => (s.state === 'on' ? Math.max(m, s.t / HUNT) : m), 0)); };
  // the hard shot: the hunters come out from among the lamp ships, as soon as the first has gone down
  const flip = !!G.level.flip;
  function story(dt) {
    st.t += dt;
    st.slow = damp(st.slow, st.phase === 'dock' && st.end < 0 ? 1 : 0, 3, dt);
    if (!S.play) return;
    const flow = dt * S.flow;
    // so many bullets and no more (`bullets` in levels.js; the frame counts them): that is what the chains are for
    st.danger = clamp(1 - (S.stock ?? 99) / 8, 0, 1) * 0.6;
    if (st.phase === 'lamps') {
      if (st.t > 1.0) G.hint('swell');
      if (S.hits > 0) G.hintDone('swell');
      if (flip) {
        if (st.sent < 2 && (afloat() < fleet.length || st.t > 14) && quietNow()) hunt();
        hunted();
      }
      if (!afloat() && quietNow() && !(flip && (racing() || st.sent < 2))) {
        G.hintDone('breath');
        G.hintDone('cancel');
        go('mines');
        G.checkpoint(1);
        G.hintDone('swell');
        G.hint('chain');
        play('horn', { volume: 0.5, rate: 0.72 });
      }
    } else if (st.phase === 'mines') {
      if (left() < 9) G.hintDone('chain');
      // half of the field is gone: two hunters come over the waves
      if (st.sent < 2 && (left() < 6 || st.t > 34) && quietNow() && !fires.length) {
        hunt();
      }
      hunted();
      if (!left() && !fires.length && !racing() && quietNow() && st.sent) {
        go('dock');
        G.checkpoint(2);
        G.hintDone('breath');
        G.hintDone('cancel');
        G.hint('last');
        G.loop('heart', 0.8);
        play('groan', { volume: 0.8, rate: 0.8 });
      } else if (!left() && !st.sent) st.t = 99;
    } else if (st.phase === 'dock') {
      st.late += flow;
      hang.rope = 38 + 11 * sstep(LAST * 0.55, LAST, st.late);
      st.danger = clamp(0.35 + 0.65 * st.late / LAST, 0, 1);
      if (st.late > LAST) {
        G.stopLoop('heart', 1);
        go('lost');
        launch();
        play('horn', { volume: 0.8, rate: 0.55 });
        G.fail('launched');
      }
    }
  }

  // ================================================================ too late: the crane throws its mine into the sea, and it comes, faster than any ship, to the cliff under the rifle
  const COME = [[0.55, -34, -806, 2.0], [0.92, -30, -610, 1.0], [1.20, -24, -440, 1.15], [1.44, -17, -300, 1.3], [1.65, -10, -195, 1.5], [1.84, -4, -118, 1.7]], BLOW = 2.02, run = { t: 0, n: 0, from: vec(), at: vec(), eye: vec() };
  function launch() {
    run.t = run.n = 0;
    run.from.copy(mother.userData.pos);
    hang.on = false;
    play('cable', { volume: 0.9, rate: 0.8 });
    play('clang', { volume: 0.7, rate: 0.6 });
  }
  function comes(w) {
    const t = run.t += w, [t0, x0, z0] = COME[0];
    if (t < t0) {
      const u = t / t0;
      V3.set(x0, SEA - 4, z0);
      run.at.lerpVectors(run.from, V3, u).y += 26 * u * (1 - u);
      mother.userData.pos.copy(run.at);
      metals.put(mother, run.at, hang.q);
    } else if (!run.n) {
      mother.userData.pos.y = SEA - 60;
      metals.put(mother, mother.userData.pos, hang.q);
    }
    while (run.n < COME.length && t > COME[run.n][0]) {
      const [, x, z, k] = COME[run.n++];
      kit.column(x, z, k, { high: run.n === 1 ? 1.4 : 1 });
      kit.stir(x, z, 16 * k, 1, 9, 5);
      play('fjord-splash', { volume: 0.35 + 0.1 * run.n, rate: 1.1 - 0.08 * run.n });
    }
    if (run.n === COME.length && t > BLOW) {
      run.n++;
      for (const x of [-26, 0, 24]) kit.column(x, -66 - Math.abs(x) * 0.3, 2.4, { fire: x ? 0 : 1, high: x ? 1.2 : 1.7 });
      fx.flash(0, SEA + 30, -46, 150, [13, 6.4, 2.4], 0.3);
      play('fjord-mine', { volume: 1 });
      play('burst', { volume: 1, rate: 0.6 });
      G.kick(-15, 13);
    }
    // the eye follows it, all the way down to the foot of the cliff
    if (t < t0) V3.copy(run.at);
    else {
      const last = COME.length - 1, a = COME[clamp(run.n - 1, 0, last)], b = COME[Math.min(run.n, last)], u = b === a ? 1 : sstep(a[0], b[0], t);
      V3.set(lerp(a[1], b[1], u), SEA + 12 + 34 * sstep(1.4, BLOW, t), lerp(a[2], b[2], u));
    }
    run.eye.copy(V3);
    if (S.cam === 'eye') S.turnTo = { y: G.gun.yawOf(V3), p: Math.max(G.gun.pitchOf(V3), -0.42), t: 0 };
  }

  // ================================================================ the end of the dock
  const en = { r: 0, t: 0, cut: -1, base: vec(), to: vec(), L: null, R: null, loose: [], fell: false, blown: false, said: 0, boil: 0, drown: null }, look = vec();
  const HALF = { L: ['pont0', 'pont1', 'pont2', 'nw0', 'nw1', 'nw2', 'fw0', 'fw1', 'fw2', 'house0', 'boiler'], R: ['pont3', 'pont4', 'pont5', 'nw3', 'nw4', 'nw5', 'fw3', 'fw4', 'fw5', 'house1', 'tow0'] };
  const HAND = ['h_palm', 'h_f1a', 'h_f1b', 'h_f2a', 'h_f2b', 'h_f3a', 'h_f3b', 'h_f4a', 'h_f4b', 'h_tha', 'h_thb'], CRANE = ['tow1', 'cab', 'jib0', 'jib1', 'jib2', 'weight', 'peak', 'trolley'];
  const mid = (n) => vec(...pieces[id[n]].c);
  /** a group of pieces that moves as one: at rest its middle is c (space of the dock) */
  const group = (names, c) => ({ names: names.filter((n) => id[n]), c: c.clone(), p: vec(), q: new THREE.Quaternion() });
  const gL = group(HALF.L, vec(-48 * D, 6 * D, 0)), gR = group(HALF.R, vec(48 * D, 6 * D, 0)), gH = group(HAND, mid('h_palm')), gC = group(CRANE, vec(46 * D, 60 * D, -25 * D)), gS = group(['scaffold'], mid('scaffold'));
  const startQ = new THREE.Quaternion(), startP = vec(), inv = new THREE.Quaternion();
  /** writes a group that stands at p, q in the world into the bones (the root stays where the dock was at the last shot) */
  function place_(g, except) {
    for (const n of g.names) {
      if (except?.has(n)) continue;
      const i = id[n], c = pieces[i].c;
      V3.set(c[0] - g.c.x, c[1] - g.c.y, c[2] - g.c.z).applyQuaternion(g.q).add(g.p);          // middle of the piece in the world
      V3.sub(startP).applyQuaternion(inv).sub(V4.set(...c));                                       // as a move in the space of the dock
      dock.bone(i, V3, Q2.copy(inv).multiply(g.q));
    }
  }
  const atRest = (g) => {
    g.p.copy(g.c).applyQuaternion(startQ).add(startP);
    g.q.copy(startQ);
  };
  function startEnd() {
    S.cam = 'film';
    S.play = false;
    go('end');
    G.finish();
    st.end = 0;
    Object.assign(en, { r: 0, t: 0, rAt: 0, cut: -1, fell: false, blown: false, said: 0, boil: 0, leap: 0, L: null, R: null, crane: null, hand: null });
    en.loose.length = 0;
    en.gone = new Set();
    en.base.copy(cam.position);
    en.to.copy(G.flight.fl.to);
    G.stopLoop('heart', 0.4);
    startQ.copy(dock.body.q);
    startP.copy(dock.body.pos);
    inv.copy(startQ).invert();
    for (const g of [gL, gR, gH, gC, gS]) atRest(g);
    // the clamp flies open
    hang.on = false;
    hang.fp = mother.userData.pos.clone();
    hang.fv = hang.v.clone().multiplyScalar(0.7);
    const p = hang.p;
    fx.shock(p, 0.026);
    fx.burst(p, V4.set(0, 4, 10).clone(), { n: 120, speed: 34, size: 0.10, fire: 6, scale: 1.3, dark: 2 });
    fx.debris([1, 2], 16, p, V4.set(0, 6, 12), 18, 0.7, 10);
    fx.flash(p.x, p.y, p.z, 70, [9, 4.6, 1.6], 0.12);
    play('clang', { volume: 0.9, rate: 0.6 });
    play('cable', { volume: 0.9, rate: 0.8 });
    storm.S.auto = false;
  }
  /** speed of the world: slow while the mine falls, almost still at the blow, then nearly as it is */
  const rate = (r) => !en.fell ? lerp(0.16, 1.0, sstep(0.2, 1.3, r)) : lerp(0.22, 1.10, sstep(0.05, 1.1, r - en.rAt));
  const CUTS = [4.0, 8.2];   // s after the blow: the crane comes down; the hand is the last to go (the picture behind the card)
  /** the sea goes on during a cut: what lies between two pictures is not told */
  const leap = (s) => { for (let i = 0; i < s * 30; i++) { en.t += 1 / 30; wrecksStep(1 / 30, en.t - en.at); } };
  function endStep(dt) {
    const r = en.r += dt, w = dt * rate(r);
    if (en.fell && !en.leap && r - en.rAt > CUTS[0]) { en.leap = 1; leap(0.8); }
    const t = en.t += w;
    st.end = t;
    if (!en.fell) {
      // it drops
      hang.fv.y -= 9.81 * w;
      hang.fp.addScaledVector(hang.fv, w);
      Q1.setFromAxisAngle(V3.set(0.3, 0.2, 1).normalize(), 0.10 * w);
      hang.q.premultiply(Q1);
      mother.userData.pos.copy(hang.fp);
      metals.put(mother, hang.fp, hang.q);
      hang.p.y += 5 * w * Math.exp(-t);
      metals.put(clamp_, hang.p, hang.q);
      cable.forEach((c, i) => c.to.set(0, 3, i ? 0.5 : -0.5).add(hang.p));
      cables.step();
      const deck = V3.set(5 * D, 3.2 * D, -18 * D).applyQuaternion(startQ).add(startP).y;
      if (hang.fp.y - 6.6 < deck) explode();
    } else {
      wrecksStep(w, t - en.at);
    }
    endCam(r);
    if (en.fell && r - en.rAt > CUTS[1]) {
      leap(1.4);
      S.cam = 'quiet';
      go('quiet');
      qt.t = 0;
      S.kick = S.kickV = 0;
    }
  }
  function explode() {
    en.fell = true;
    en.at = en.t;
    en.rAt = en.r;
    const p = hang.fp, x = p.x, z = p.z;
    mother.userData.pos.y = -900;
    fx.shock(p, 0.05);
    fx.burst(V3.copy(p).setY(p.y + 4).clone(), V4.set(0, 26, 6).clone(), { n: 260, speed: 74, size: 0.30, fire: 46, scale: 7.5, dark: 22 });
    fx.debris([5, 0, 1, 2], 90, p, V4.set(0, 26, 10), 52, 2.6, 16);
    fx.flash(x, p.y + 24, z, 700, [17, 8.6, 3.2], 0.95);
    kit.column(x, z + 4, 17, { fire: 0 });
    kit.column(x - 34, z + 14, 4.5, { fire: 0 });
    kit.column(x + 30, z + 16, 5.5, { fire: 0 });
    kit.light(V4.set(x, p.y + 40, z), 46, [16, 6.5, 1.8], 3, 2.4);
    for (let i = 0; i < 7; i++) kit.burn(x + (R() - 0.5) * 120, z + 20 + (R() - 0.5) * 60, 7 + R() * 8, 13 + R() * 9);
    swell.rings[0].set(x, z, 10, 15);
    play('fjord-mine', { volume: 1, rate: 0.55 });
    play('burst', { volume: 1, rate: 0.5, delay: 0.1 });
    play('fjord-break', { volume: 1, delay: 0.5 });
    G.kick(7, 3);
    // the back is broken: both halves are thrown up a little, then their torn ends fill
    const lift = (g, s) => kit.wreck(g.p, g.q, V3.set(-s * 1.5, 9.5, 0), V4.set(0, 0.012 * s, 0.13 * s), A1.set(47 * D, 9 * D, 29 * D), { rho: 0.60, end: 1.32, flood: 13 + (s > 0 ? 3 : 0), heavy: B1.set(s > 0 ? -44 * D : 44 * D, 0, 8 * D), inertia: 0.75 });
    en.L = lift(gL, -1);
    en.R = lift(gR, 1);
    en.crane = { a: 0, v: 0, on: true };
    en.hand = { p: gH.p.clone(), slide: 0 };
  }
  const HINGE = vec(46 * D, 42 * D, -25 * D);   // where the tower of the crane gives way
  function wrecksStep(w, t) {
    kit.sink(en.L, w);
    kit.sink(en.R, w);
    gL.p.copy(en.L.p);
    gL.q.copy(en.L.q);
    gR.p.copy(en.R.p);
    gR.q.copy(en.R.q);
    swell.rings[0].z = 10 + 33 * t;
    swell.rings[0].w = 15 * Math.exp(-t * 0.045) * sstep(0, 0.8, t);
    // the crane stands on the right half until its foot buckles; then it falls towards the break, over the hand
    const c = en.crane;
    if (c.on) {
      const lean = V3.set(0, 1, 0).applyQuaternion(gR.q).applyQuaternion(inv).x;
      if (t > 1.1) c.v += (0.10 * Math.sin(c.a) + 0.030 + Math.max(0, -lean) * 0.10) * w * (1 - 0.0 * c.a);
      c.a += c.v * w;
      gC.q.copy(gR.q).multiply(Q1.setFromAxisAngle(ZAX, c.a)).multiply(Q2.setFromAxisAngle(V4.set(1, 0, 0), c.a * 0.22));
      V3.copy(HINGE).sub(gR.c).applyQuaternion(gR.q).add(gR.p);
      gC.p.copy(gC.c).sub(HINGE).applyQuaternion(gC.q).add(V3);
      if (gC.p.y < SEA + 14 || c.a > 1.75) {
        c.on = false;
        c.body = kit.wreck(gC.p, gC.q, V4.set(-9, -10, 5), V3.set(0.05, 0.02, 0.10), A1.set(34 * D, 14 * D, 7 * D), { rho: 1.0, end: 2.0, flood: 2.5, heavy: B1.set(-10, 0, 0) });
        for (let i = 0; i < 4; i++) kit.column(gC.p.x - 50 + i * 26, gC.p.z + 6, 1.8);
        play('fjord-splash', { volume: 1, rate: 0.6 });
        G.kick(3.5, -2);
      }
    } else {
      kit.sink(c.body, w);
      gC.p.copy(c.body.p);
      gC.q.copy(c.body.q);
    }
    // the hand slides down the broken deck, still upright, and goes under last, fingers first to the sky
    const h = en.hand, s = sstep(1.4, 7.5, t), base = V3.copy(gH.c).sub(gL.c).applyQuaternion(gL.q).add(gL.p);
    const deep = 33 * s + 1.7 * Math.max(0, t - 5.5) * (1 - 0.80 * sstep(7.5, 10.5, t));
    A1.set(gH.c.x + 15 * s, gH.c.y - deep, gH.c.z + 13 * s).applyQuaternion(startQ).add(startP);
    gH.p.lerpVectors(base, A1, sstep(0.7, 2.6, t));
    gH.p.y += swell.at(gH.p.x, gH.p.z) * 0.35 * s;
    gH.q.copy(startQ).multiply(Q1.setFromEuler(E3.set(0.13 * s, 0.35 * s, -0.20 * s + 0.05 * Math.sin(t * 0.8))));
    gH.q.slerp(gL.q, (1 - sstep(0.4, 2.4, t)) * 0.8);
    gS.p.copy(gS.c).sub(gL.c).applyQuaternion(gL.q).add(gL.p);
    gS.p.y -= 9 * sstep(1.5, 5, t) + Math.max(0, t - 5) * 3;
    gS.p.z += 10 * sstep(1, 5, t);
    gS.q.copy(gL.q).multiply(Q1.setFromAxisAngle(ZAX, 0.7 * sstep(1, 6, t)));
    for (const g of [gL, gR, gC, gH, gS]) place_(g);
    // fire and smoke from the break, water over the falling decks
    if (w > 0 && (en.boil -= w) < 0) {
      en.boil = 0.045;
      const side = R() < 0.5 ? gL : gR, e = (side === gL ? 46 : -46) * D;
      V3.set(e, (4 + R() * 12) * D, (R() - 0.5) * 50 * D).applyQuaternion(side.q).add(side.p);
      const y = water(V3.x, V3.z);
      if (V3.y > y && t < 12 && R() < 0.62) {
        // the wind carries it off to the sea, so that what falls behind it can be seen
        fx.blow(V3.x, V3.y, V3.z, S.wind * 1.5, 7 + R() * 9, -13 - R() * 8, 4.2 + R() * 3, 8.5, 3.9, SOOT, { heat: 1.45, rise: 9, drag: 0.35, alpha: 0.95 });
        for (let i = 0; i < 3; i++) fx.spark(V3.x, V3.y, V3.z, (R() - 0.5) * 30, 8 + R() * 24, (R() - 0.5) * 30, 1.2 + R(), 0.2);
      } else if (V3.y <= y + 4 && t < 10 && R() < 0.5) fx.blow(V3.x, y, V3.z, (R() - 0.5) * 6, 9 + R() * 10, (R() - 0.5) * 6, 3, 6, 1.7, SPRAY, { fall: 10, alpha: 0.6, heat: -0.7 });
      if (R() < 0.35 && t < 9) fx.scrap([5, 0, 1, 2][Math.floor(R() * 4)], V3.x, Math.max(V3.y, y) + 3, V3.z, (R() - 0.5) * 24, 10 + R() * 16, (R() - 0.5) * 24, 1.4 + R() * 2.4, 9);
      if (t > 1 && R() < 0.5) kit.stir(V3.x, V3.z, 15, 1, 5, 6);
    }
  }
  function endCam(r) {
    const P = cam.position, tall = core.view.tall, X0 = startP.x, Z0 = startP.z;
    let n = 0, fov = 50, shake = 0.02;
    const q = en.fell ? r - en.rAt : -1;   // seconds since the blow
    if (q < 0.10) {
      // beside the falling mine: the deck comes up
      const a = sstep(0, 0.8, r), d = hang.fp || en.to;
      A1.set(X0 + 40, SEA + 60 - 14 * sstep(0.6, 3, r), Z0 + 78);
      P.copy(en.base).lerp(A1, a);
      look.copy(en.to).lerp(V3.set(d.x, Math.max(d.y, SEA + 12) + 3, d.z), sstep(0.2, 1.0, r));
      fov = lerp(50, tall ? 62 : 52, a);
      if (en.fell) shake = 0.8;
    } else if (q < CUTS[0]) {
      // from the front, low over the sea: the column stands higher than the crane, the back breaks
      n = 1;
      P.set(X0 + (tall ? 76 : 104) - q * 5, SEA + 25 + q * 1.5, Z0 + (tall ? 330 : 262) - q * 5);   // the skerry with the lighthouse stays behind the camera
      look.set(X0 + 4, SEA + (tall ? 78 : 60) - q * 5, Z0);
      fov = tall ? 60 : 50;
      shake = 1.0 * Math.exp(-q * 0.9) + 0.05;
    } else {
      // the crane comes down against the red slit
      n = 2;
      const k = (q - CUTS[0]) * 1.12;
      P.set(X0 - 34 + k * 3, SEA + 17 + k * 1.8, Z0 + (tall ? 225 : 192) - k * 5);
      look.set(X0 + 24 - k * 6, SEA + 70 - k * 10, Z0 - 16);
      fov = tall ? 64 : 54;
      shake = 0.08;
    }
    if (n !== en.cut) {
      en.cut = n;
      S.kick = S.kickV = 0;
      if (n === 2) storm.strike({ at: [-420, -1700], power: 1 });
    }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.25;
    P.y = Math.max(P.y, water(P.x, P.z) + 4);
    cam.up.set(G.reduced ? 0 : Math.sin(S.t * 0.5) * 0.02, 1, 0);
    cam.lookAt(look);
    cam.fov = fov * (tall ? 1 : 0.9);
  }
  // after it: rain on black water, the fingers of the hand, lamps that go on burning under the sea
  const qt = { t: 0 };
  function quietStep(dt) {
    const t = qt.t += dt, tall = core.view.tall, e = sstep(0, 14, t);
    en.t += dt;
    wrecksStep(dt, en.t - en.at);
    if (t > 5 && !storm.S.auto) storm.S.auto = true;
    const far = tall ? 1.4 : 1;
    cam.position.set(gH.p.x - (44 + 12 * e) * far + Math.sin(t * 0.11) * 2, SEA + 17 + 12 * e, gH.p.z + (74 + 16 * e) * far);
    cam.position.y = Math.max(cam.position.y, water(cam.position.x, cam.position.z) + 6);
    look.set(gH.p.x + (tall ? 2 : 12), SEA + 11 - 2 * e, gH.p.z - 6);
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = tall ? 54 : 42;
    if (t > 1.3) G.end();
  }

  // ================================================================ the last ride: down through the hanging rain, a bolt stands up beside the bullet
  const LONG = {
    film: true, slow: 0.02, arc: 6, side: 1.4, rate: 0.7, blink: [3.30, 3.70], follow: true, aim: (out) => out.copy(hang.p), keys: (D) => [
      [0, 40], [0.85, 44.5], [1.35, 72], [1.9, 200], [2.25, 232], [2.85, 244], [3.1, 290], [3.6, D - 190], [4.0, D - 96], [4.4, D - 40], [5.4, D - 11], [6.1, D]
    ], cams: [
      [0, -2.5, 0.30, 1.9, 40], [0.8, -2.7, 0.55, 0.7, 42], [1.4, -1.0, 0.62, -4.6, 66], [2.2, 1.2, 0.35, -4.6, 60], [2.8, 1.7, 0.55, -3.6, 58], [3.1, 0.4, 0.75, -4.6, 72], [4.0, -0.9, 0.7, -4.6, 72], [4.5, -1.0, 0.35, -5.0, 56], [5.4, -0.75, 0.42, -5.4, 50],
      [6.1, 0.4, 0.5, -6.4, 50]
    ], /* the light of the shot in the glass would lie over the dark like fog */ events: [[0, () => { G.FX.uLight.value.w *= 0.12; }], [2.3, () => storm.strike({ at: [-190, -1150], power: 1 })]]
  };

  // ================================================================ before the game: the dock in the last light, the ships ride at anchor, for ever
  const at = vec();
  function attract(dt) {
    st.attract += dt;
    const t = st.attract, tall = core.view.tall, sway = Math.sin(t * 0.06), rise = Math.sin(t * 0.047 + 1);
    if (tall) {
      cam.position.set(-22 + sway * 20, SEA + 52 + rise * 8, -196 + Math.cos(t * 0.041) * 18);
      at.set(-20, SEA + 40, -880);
      cam.fov = 54;
    } else {
      cam.position.set(-58 + sway * 34, SEA + 40 + rise * 9, -262 + Math.cos(t * 0.041) * 24);
      at.set(-16, SEA + 42, -880);
      cam.fov = 42;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    G.aside();
  }

  // ================================================================ what the frame asks for
  function lamps(glow) {
    const near = (s) => S.focus?.s === s, w = S.w;
    // lamps under water go on burning for a while
    for (const s of fleet) {
      const deep = s.alive ? 1 : s.wrecks ? clamp(1 - s.wrecks[1].t / 26, 0, 1) : 0;
      if (!deep) continue;
      const f = s.alive ? 0.9 + 0.1 * Math.sin(w * 7 + s.k * 3) : deep * (Math.sin(w * 31) > -0.6 ? 1 : 0.35);
      kit.lamp(s.lamp, 6.5, 3.6 * f, 2.3 * f, 0.95 * f, { power: 1.5, pull: 3 });
      if (s.alive && !swell.hides(s.heart, cam.position, 0, 0.6)) kit.lamp(s.heart, 5, 3.6 * (near(s) ? 1.35 : 1), 0.95, 0.16, { power: 0.8, pull: 2 });
    }
    for (const m of mines) if (m.alive) {
      const h = st.phase === 'mines' ? m.high : 0.35, k = (0.25 + 1.5 * h) * (m.lit >= 0 ? 2 : 1);
      glow(m.eye, 2.6 + 1.6 * h, 3.0 * k, 0.75 * k, 0.12 * k, 2.5);
    }
    if (st.phase === 'mines' && S.focus?.m) kit.lamp(S.focus.m.eye, 3.0, 2.6 * S.focus.m.high, 0.7 * S.focus.m.high, 0.1, { power: 0.7 });
    if (knot.alive) glow(V3.copy(knot.pos).setY(knot.pos.y + 2), 1.4, 0.5, 0.9, 0.7, 1.5);
    for (const s of skim) if (s.state === 'on' && s.t > 0) {
      kit.lamp(V3.set(0, 2, -5.6).applyQuaternion(s.q).add(s.pos), 3.4, 3.6, 1.1, 0.2, { power: 0.8 });
      glow(V3.set(0, 1.2, 7).applyQuaternion(s.q).add(s.pos), 3.6, 3.2, 1.1, 0.2, 1);
      V3.set(0, 0, 11).applyQuaternion(s.q).add(s.pos);
      sea.wake(V3.x, V3.z, 7, s.air > 0.1 ? 0.35 : 1);
    }
    if (st.end < 0 || !en.fell) {
      for (const [x, y, z, k] of [[-90, 28, -25, 1], [-34, 28, -25, 1], [24, 28, -25, 1], [88, 28, -25, 1], [46, 100, -25, 1.5]]) kit.lamp(toDock(V3.set(x, y, z).multiplyScalar(D), A1), 5 * k, 2.7, 1.55, 0.62, { power: 1, pull: 4, wet: k > 1 ? 0 : 0.8 });
      kit.lamp(toDock(V3.set(-58, 8, 20).multiplyScalar(D), A1), 7, 2.6, 0.7, 0.12, { power: 0.9, pull: 3 });
    } else for (const [g, x, y, z] of [[gL, -40, 22, -25], [gL, 8, 22, -25], [gR, -24, 22, -25], [gR, 40, 22, -25]]) {
      const k = clamp(1.25 - (en.t - en.at) / 40, 0, 1) * (Math.sin(w * 27 + x) > -0.7 ? 1 : 0.3);
      kit.lamp(V3.set(x, y, z).multiplyScalar(D).applyQuaternion(g.q).add(g.p), 6, 2.9 * k, 1.8 * k, 0.8 * k, { power: 1.6, pull: 4 });
    }
    if (st.phase === 'dock' && hang.on) {
      const b = (covered(0) ? 0.35 : 1) * (1.3 + 1.2 * G.beat(S.t));
      glow(hang.p, 7, 2.6 * b, 0.65 * b, 0.10, 5);
    }
    kit.show();
    for (const s of fleet) if (s.alive) sea.wake(s.body.x, s.body.z, 13, 0.55);
  }
  const all = [...fleet.flatMap((s) => [s.bow, s.stern]), ...skim.map((s) => s.m)];
  return {
    id: 'c5', chase: () => run.eye, own, targets, st, fleet, mines, skim, dock, hang, en, light: 'storm', help: 1.06, windMarks: 1, pause: 0.8, bells, get cut() {
      return { n: en.cut, seconds: en.r };
    }, get danger() {
      return st.danger;
    }, get stage() {
      return st.phase;
    }, count(s) {
      const p = st.phase;
      if (p === 'lamps') {
        s.targets = 3;
        s.targetsLeft = afloat();
      } else if (p === 'mines') {
        s.targets = left() || !racing() ? 10 : 2;
        s.targetsLeft = left() || racing();
      } else {
        s.targets = 1;
        s.targetsLeft = st.end >= 0 ? 0 : 1;
      }
    }, wind: (w) => 3.4 + Math.sin(w * 0.21 + 0.4) * 1.5 + Math.sin(w * 0.53) * 0.5, slowmo: () => lerp(1, 0.42, st.slow), pulse: (t) => st.phase === 'dock' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(en.r) : 1, hit, blocked, story, aimTargets, ride: (t) => t.kind === 'clamp' ? LONG : t.kind === 'lampship' && afloat() === 1 ? WIDE : t.kind === 'skimmer' && racing() === 1 && left() === 0 && t.dist > 200 ? SHORT : null,
    ready: (t) => t.kind !== 'skimmer' || t.dist < 640, move(w) {
      swell.t = S.w;
      fleetStep(w);
      minesStep(w);
      skimStep(w);
      if (st.end < 0) dockStep(w);
      if (st.phase === 'lost') comes(w);
      kit.step(w);
      kit.float(bellFloat, w);
      metals.put(buoyBell, bellFloat.pos, bellFloat.q);
      buoyBell.userData.pos.copy(bellFloat.pos);
      const b = bells[1];
      b.mesh.userData.pos.set(0, 5.0, 0).applyQuaternion(bellFloat.q).add(bellFloat.pos);
      b.target.pos.copy(b.mesh.userData.pos).y -= 1.1;
      b.target.vel.copy(bellFloat.vel);
      for (const q of bells) q.step(w);
    }, begin(n) {
      Object.assign(st, { phase: ['lamps', 'mines', 'dock'][n], t: 0, alert: 0, danger: 0, slow: 0, end: -1, sent: n > (flip ? 0 : 1) ? 2 : 0, chains: n > 1 ? 2 : 0, late: 0, run: 0 });
      swell.t = S.w;
      for (const r of swell.rings) r.set(0, 0, 0, 0);
      kit.clear();
      place.rags(9);
      fires.length = 0;
      storm.S.auto = true;
      storm.wet = 0.7;
      ends.clear();
      for (const s of fleet) {
        Object.assign(s, { alive: n === 0, wrecks: null, fire: 0 });
        kit.settle(Object.assign(s.body, { x: s.x0, z: s.z0, yaw: s.yaw0 }));
        if (n) s.bow.userData.pos.y = s.stern.userData.pos.y = -900;
      }
      for (const m of mines) Object.assign(m, { alive: n < 2, lit: -1, high: 0 });
      knot.alive = n < 2;
      for (const s of skim) Object.assign(s, { state: 'wait', t: 0, wreck: null });
      Object.assign(dock, { lurch: 0, lurchV: 0 });
      Object.assign(hang, { on: true, rope: 38, a: n > 1 ? 0.33 : 0.08, va: 0, b: 0, vb: 0 });
      dock.reset();
      kit.settle(dock.body);
      kit.settle(bellFloat);
      for (const b of bells) b.reset(n > 0);
      if (n === 2) G.loop('heart', 0.8);
      place.lighthouse?.(true);
    }, /** fire still runs along a chain: do not call it lost yet */ get patient() {
      return fires.length > 0 || S.hitT < 1.2;
    }, /** at a checkpoint there are always enough bullets to go on */ remember(n) {
      if (S.stock != null) S.stock = Math.max(S.stock, [0, 16, 6][n]);
    }, frame() {
      const t = S.focus, tall = core.view.tall;
      if (t && t.kind === 'skimmer') return { y: t.ay * 0.85, p: Math.min(t.ap + 4 * RAD, -3 * RAD) };
      if (t && st.phase === 'lamps') return { y: t.ay * (tall ? 0.8 : 0.5), p: (tall ? -6.5 : -4.6) * RAD };
      if (t && st.phase === 'mines') return { y: t.ay * (tall ? 0.85 : 0.5), p: (tall ? -5.2 : -4.2) * RAD };
      return { y: (tall ? 1 : 3) * RAD, p: (tall ? -4.4 : -3.6) * RAD };
    }, film: endStep, quiet: quietStep, attract, opening: { hero(t, P, K) { const p = dock.body.pos; P.set(p.x + 58 - t * 7, SEA + 24 + t * 4, p.z + 178 - t * 8); P.y = Math.max(P.y, water(P.x, P.z) + 6); K.set(p.x, SEA + 40, p.z); return core.view.tall ? 66 : 50; } }, lamps, look(visible) {
      const glass = G.gun.glass();
      for (const s of fleet) for (const m of [s.bow, s.stern]) visible(m, m.userData.pos.y > SEA - 60, 32, 0.16);
      for (const s of skim) visible(s.m, s.pos.y > SEA - 40, 10, 0.05);
      const px = core.U.uPix.value * core.view.DPR / core.tier.near, near = MINE_Z * -px < 0.075;
      mineMesh.near.visible = near && mineMesh.near.count > 0;
      mineMesh.far.visible = !near && mineMesh.far.count > 0;
      const see = core.seen(V3.set(DOCK.x, SEA + 45, DOCK.z), 155, glass), d = V3.distanceTo(cam.position) * px, close = d < 0.42;
      dock.meshes[0].visible = see && close;
      dock.meshes[1].visible = see && close && (st.end < 0 || en.r < 11);
      dock.meshes[2].visible = see && !close;
      visible(mother, mother.userData.pos.y > SEA - 5, 10, 0.12);
      visible(clamp_, st.end < 0 || en.r < 3, 5, 0);
      visible(buoyBell, true, 6, 0);
      cables.mesh.visible = st.end < 0 || en.r < 3.6;
      links.mesh.visible = left() > 0;
      for (const b of bells) visible(b.mesh, true, 3, 0);
    }, shadowAt(out) {
      if (st.end >= 0) {
        out.copy(startP).y += 30;
        return 190;
      }
      const t = S.focus;
      if (t?.on && (S.sc > 0.5 || S.cam === 'flight') && t.kind !== 'clamp') {
        out.copy(t.pos);
        return t.kind === 'skimmer' ? 12 : 34;
      }
      if (st.phase === 'dock' || S.cam === 'attract') {
        out.set(DOCK.x, SEA + 40, DOCK.z);
        return 125;
      }
      out.set(0, SEA + 10, -600);
      return 170;
    }, sounds() {
      const s = skim.find((q) => q.state === 'on' && q.t > 0);
      return {
        ...place.sounds(), 'fjord-skim': [s ? clamp(260 / Math.max(s.pos.distanceTo(cam.position), 60), 0, 1) * 0.8 : 0, s && s.air > 0.2 ? 1.25 : 1, s ? G.pan(s.pos) : 0]
      };
    }, dispose() {
      place.lighthouse?.(false);
      own.dispose();
    }, all
  };
}
