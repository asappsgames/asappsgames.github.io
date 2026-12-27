// w2, the long watch in the storm fjord. The lamp is the lighthouse on its skerry. Lamp ships without a soul on board run at it over the swell: the furnace of each shows only while a wave lifts it.
// From the fifth wave on chains of mines drift in: one good shot runs through all of them, if the next one rides high. From the fifteenth wave on fast skiffs leap from crest to crest.
// Every tenth wave the great mine comes: four eyes around its middle, it turns slowly, and three of them have to be put out. Then it goes up, and takes along what floats near it.
// Files: those of the place, fjord/ships.bin, watch/watch.bin.
import * as THREE from 'three';
import { createEnds } from './fjord-ends.js';
import { RAD, TAU, clamp, damp, lerp, sstep } from './core.js';
import { SEA } from './fjord-sea.js';
import { SOOT, SPRAY, createFjordKit } from './fjord-kit.js';
import { createWatch, gather } from './watch.js';

const SAIL = 9.4, DRIFT = 7.2, LEAP = 27;            // metres a second at the beginning: ships, mines, skiffs
const FUSE = 0.5, HIGH = -0.5, STEP = 17, LINKS = 4;   // seconds until the fire is at the next mine; how high that one must ride; metres between two; mines in a chain
// ways over the water to the skerry: x, z. The first three are for ships and mines, seen from the side; the last two for skiffs
const LANES = [
  [[226, -868], [120, -806], [16, -716], [-58, -626]], [[292, -652], [150, -634], [36, -612], [-54, -594]], [[262, -452], [150, -532], [44, -556], [-50, -578]],
  [[92, -1040], [36, -900], [92, -782], [-6, -690], [-58, -622]], [[210, -400], [96, -470], [150, -560], [30, -548], [-50, -584]],
];
// on a phone the picture is narrow: there everything comes round the headland in the back, so that the lighthouse and those who want to reach it are in one picture
const NARROW = [
  [[226, -868], [122, -812], [22, -724], [-58, -630]], [[214, -858], [104, -776], [18, -668], [-52, -598]], [[232, -876], [104, -866], [-14, -784], [-66, -656]],
  [[92, -1040], [36, -900], [92, -782], [-6, -690], [-58, -622]], [[222, -866], [128, -800], [150, -700], [48, -640], [-50, -592]],
];
const v = (x, y, z) => new THREE.Vector3(x, y, z);

export function createWatchFjord(G, { ships, watch }) {
  const { S, fx, metals, core, play, R } = G, own = core.scope(), place = G.place, { swell, sea, storm } = place, kit = createFjordKit(G, own), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), EP = G.gun.EP;
  own.pack(ships);
  const V1 = vec(), V2 = vec(), V3 = vec(), A1 = vec(), B1 = vec(), Q1 = new THREE.Quaternion(), E3 = new THREE.Euler(), M4 = new THREE.Matrix4(), ONE = vec(1, 1, 1);
  const hull = metals.metal(own, { PLATES: 1, CUT: 1 }), plain = metals.metal(own, { CUT: 1 }), info = ships.js, HEART = vec(...info.heart), LAMP = vec(...info.mast), water = (x, z) => SEA + swell.at(x, z);
  const [wideLanes, narrowLanes] = [LANES, NARROW].map((all) => all.map((l) => { const c = new THREE.CatmullRomCurve3(l.map(([x, z]) => vec(x, 0, z)), false, 'centripetal'); return { c, L: c.getLength() }; })), lanes = wideLanes, pick = (i) => (core.view.tall ? narrowLanes : wideLanes)[i];
  const along = (l, s, out) => l.c.getPointAt(clamp(s / l.L, 0, 1), out), way = (l, s) => { along(l, s + 4, V3); along(l, s - 4, V2); return Math.atan2(-(V3.x - V2.x), -(V3.z - V2.z)); };
  const list = [], target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const hidden = (p, vel, T, lift) => swell.hides(A1.copy(p).addScaledVector(vel, T), EP, T, lift);
  const drop = (a) => { a.on = false; const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); };

  // ================================================================ the lamp ships
  const fleet = Array.from({ length: 5 }, (_, i) => {
    const bow = metals.machine(own, ships, 'shipbow', hull), stern = metals.machine(own, ships, 'shipstern', hull);
    for (const m of [bow, stern]) Object.assign(m.userData, { pos: vec(0, -900, 0), flash: 0.045, sand: 0.05, seed: 0.13 + i * 0.23 });
    const a = { kind: 'ship', i, bow, stern, body: { x: 0, z: 0, yaw: 0, len: 54, beam: 15, stiff: 0.85, spring: 3.4, damp: 2.0 }, heart: null, at: vec(), lamp: vec(), pos: vec(), wrecks: null, fire: 0, busy: false, on: false, s: 0, v: 0, lane: lanes[0], side: 1, warned: false, puff: 0, from: vec(), seen: 0 };
    a.eta = () => (a.lane.L - a.s) / Math.max(a.v, 1);
    a.heart = target({ kind: 'lampship', a, r: 3.0, view: 17, rate: 0.75, slow: 1.1, worth: 90, guard: (T) => hidden(a.at, a.body.vel || V1.set(0, 0, 0), T, 1.4) });
    return a;
  });
  // ================================================================ chains of mines
  const mineMesh = {};
  for (const k of ['near', 'far']) {
    const g = ships.geo[k === 'near' ? 'mine' : 'mine_far'], m = new THREE.InstancedMesh(g, plain, 3 * LINKS);
    own.keep(m);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.onBeforeRender = () => { const u = plain.uniforms; u.uQ.value.copy(g.userData.q); u.uUs.value = g.userData.us; u.uSand.value = 0.05; u.uHeat.value = 1.2; plain.uniformsNeedUpdate = true; };
    m.count = 0;
    mineMesh[k] = own.add(m);
  }
  const strings = Array.from({ length: 3 }, (_, i) => {
    const a = { kind: 'mines', i, busy: false, on: false, s: 0, v: 0, lane: lanes[0], pos: vec(), warned: false, run: 0, heart: null };
    a.mines = Array.from({ length: LINKS }, (_, k) => ({ a, k, alive: false, pos: vec(), vel: vec(), q: new THREE.Quaternion(), eye: vec(), left: vec(), right: vec(), high: 0, off: vec() }));
    a.first = () => a.mines.find((m) => m.alive);
    a.eta = () => { const m = a.first(); return m ? (a.lane.L - (a.s - m.k * STEP)) / Math.max(a.v, 1) : 99; };
    a.targets = a.mines.map((m) => target({ kind: 'mine', a, m, r: 3.1, view: 20, rate: 0.6, slow: 1.1, worth: 45, guard: (T) => hidden(m.pos, m.vel, T, 1.2) || S.auto && !runs(m, T) }));
    a.heart = a.targets[0];
    return a;
  });
  const links = kit.chains(strings.flatMap((a) => a.mines.slice(1).map((m, k) => ({ from: a.mines[k].left, to: m.right, a: a.mines[k], b: m, sag: 4 }))), 0.34), fires = [];
  /** would the fire run on from here? (only the pilot of the tests asks) */
  const runs = (m, T) => { const next = m.a.mines.slice(m.k + 1).filter((q) => q.alive); if (!next.length || m.a.eta() < 9) return true; return swell.at(next[0].pos.x, next[0].pos.z, swell.t + T + FUSE) > HIGH + 0.4; };
  // ================================================================ skiffs
  const skiffs = Array.from({ length: 4 }, (_, i) => {
    const m = metals.machine(own, ships, 'skimmer', plain), a = { kind: 'skiff', i, m, busy: false, on: false, s: 0, v: 0, lane: lanes[3], pos: vec(0, -900, 0), vel: vec(), q: new THREE.Quaternion(), y: 0, vy: 0, h: 0, air: 0, yaw: 0, roll: 0, pitch: 0, wreck: null, wet: false, warned: false };
    Object.assign(m.userData, { pos: a.pos, flash: 0.06, sand: 0.03, seed: 0.2 + i * 0.2 });
    a.eta = () => (a.lane.L - a.s) / Math.max(a.v, 1);
    a.heart = target({ kind: 'skimmer', a, r: 3.8, view: 17, rate: 1.2, worth: 120, guard: (T) => hidden(V1.copy(a.pos).setY(a.pos.y + 1.5), a.vel, T, 0.8) });
    return a;
  });
  // ================================================================ the great mine
  const BIG = 1.75, whale = { kind: 'whale', busy: false, on: false, m: metals.machine(own, ships, 'mother', hull), body: { x: 0, z: 0, yaw: 0, len: 24, beam: 24, stiff: 0.6, spring: 2.2, damp: 1.6 }, s: 0, v: 0, lane: lanes[0], pos: vec(0, -900, 0), turn: 0, spin: 0.34, eyes: Array.from({ length: 4 }, (_, k) => ({ k, alive: true, at: vec(), vel: vec(), a: k * Math.PI / 2 + 0.35 })), warned: false, t: 0 };
  Object.assign(whale.m.userData, { pos: whale.pos, flash: 0.05, sand: 0.05, seed: 0.4 });
  whale.eta = () => (whale.lane.L - whale.s) / Math.max(whale.v, 0.5);
  /** how far an eye has turned to the rifle: 1 = it looks at it */
  const turned = (e, T) => { const a = e.a - whale.turn - whale.spin * T - whale.body.yaw, d = Math.hypot(EP.x - whale.pos.x, EP.z - whale.pos.z); return (Math.cos(a) * (EP.x - whale.pos.x) + Math.sin(a) * (EP.z - whale.pos.z)) / d; };
  whale.targets = whale.eyes.map((e) => target({ kind: 'eye', a: whale, e, r: 2.7, view: 26, rate: 0.8, slow: 0.9, worth: 90, guard: (T) => turned(e, T) < 0.42 || hidden(e.at, e.vel, T, 1.0) }));
  whale.heart = whale.targets[0];
  const targets = [...fleet.map((a) => a.heart), ...strings.flatMap((a) => a.targets), ...skiffs.map((a) => a.heart), ...whale.targets];

  // ================================================================ coming
  const pools = { ship: fleet, mines: strings, skiff: skiffs, whale: [whale] }, free = (k) => pools[k].some((a) => !a.busy);
  /** o: { kind, v, lane } */
  function spawn(o) {
    const a = pools[o.kind].find((q) => !q.busy);
    o = { ...o, v: o.v * (pick(o.lane).L / wideLanes[o.lane].L) };      // the ways on a phone are longer, but nobody gets more time
    Object.assign(a, { busy: true, on: true, warned: false, s: 0, lane: pick(o.lane) });
    for (const m of [a.stern, a.m]) if (m) G.deaths.whole(m);
    list.push(a);
    if (a.kind === 'ship') {
      Object.assign(a, { v: SAIL * o.v, wrecks: null, fire: 0 });
      along(a.lane, 0, V1);
      const yaw = way(a.lane, 6);
      Object.assign(a.body, { x: V1.x, z: V1.z, yaw });
      kit.settle(a.body);
      shipStand(a, 0);
    } else if (a.kind === 'mines') { a.v = DRIFT * o.v; a.run = 0; a.s = 0; for (const m of a.mines) { m.alive = true; m.high = 0; m.lit = -1; m.off.set((R() - 0.5) * 5, 0, (R() - 0.5) * 7); } }
    else if (a.kind === 'skiff') Object.assign(a, { v: LEAP * o.v, vy: 0, air: 0, h: 0, wreck: null, wet: false, y: SEA, yaw: way(a.lane, 6) });
    else { Object.assign(a, { v: DRIFT * 0.86 * o.v, spin: 0.34, t: 0 }); for (const e of a.eyes) e.alive = true; along(a.lane, 0, V1); Object.assign(a.body, { x: V1.x, z: V1.z, yaw: 0 }); kit.settle(a.body); }
    return a;
  }
  const boom = (p, volume, rate) => play('fjord-mine', { volume, rate, delay: Math.min(G.later(p) * 0.55, 1.4), pan: G.pan(p) });
  // ================================================================ going
  const ends = createEnds(G, kit, 0.45);
  function kill(a, dir = V3.copy(a.pos).sub(G.gun.EP).normalize().clone(), t = null) {
    if (!a.on) return;
    drop(a);
    if (a.kind === 'ship') return sinkShip(a, dir, t);
    if (a.kind === 'mines') { a.mines.forEach((m, i) => { if (m.alive) { m.alive = false; kit.column(m.pos.x, m.pos.z, 1.3, { fire: i ? 0 : 1 }); } }); boom(a.pos, 0.8, 0.9); a.busy = false; return; }
    if (a.kind === 'skiff') return wreckSkiff(a, dir, t);
    burstWhale(a);
  }
  function sinkShip(a, dir, t) {
    const p = a.at.clone(), { q, pos, vel } = a.body, end = (z) => V3.set(0, 1, z).applyQuaternion(q).add(pos);
    fx.burst(p, V2.set(0, 6, 4), { n: 110, speed: 46, size: 0.15, fire: 14, scale: 2.8, dark: 4 });
    fx.debris([5, 0, 1, 2], 26, p, V2.set(0, 8, 8), 27, 1.4, 12);
    fx.flash(p.x, p.y + 3, p.z, 130, [11, 5, 1.7], 0.06);
    kit.column(p.x, p.z + 3, 0.7);
    kit.light(V1.copy(p).setY(p.y + 4), 10, [9, 3.8, 1.0], 2, 0.9);
    play('burst', { volume: 1, rate: 0.72, delay: G.later(p) * 0.5, pan: G.pan(p) });
    play('groan', { volume: 0.55, rate: 1.2, delay: 0.6, pan: G.pan(p) });
    ends.ship(a, p, t, dir);
    a.fire = 6;
    kit.burn(p.x, p.z + 4, 7, 8);
  }
  function wreckSkiff(a, dir, t) {
    const p = a.pos;
    fx.burst(p, V1.copy(a.vel).multiplyScalar(0.5).add(A1.set(0, 8, 0)), { n: 100, speed: 40, size: 0.12, fire: 14, scale: 1.8, dark: 6 });
    fx.debris([5, 1, 2], 20, p, V2.copy(a.vel).multiplyScalar(0.7), 22, 1.0, 9);
    fx.flash(p.x, p.y, p.z, 90, [10, 4.8, 1.7], 0.05);
    play('burst', { volume: 0.9, rate: 1.1, delay: G.later(p) * 0.5, pan: G.pan(p) });
    ends.skiff(a, t, dir);
  }
  function burstWhale(a) {
    const p = a.pos, { x, z } = a.body;
    fx.shock(p, 0.045);
    fx.burst(V1.copy(p).setY(p.y + 4), V2.set(0, 22, 6), { n: 220, speed: 66, size: 0.28, fire: 34, scale: 5.2, dark: 14 });
    fx.debris([5, 0, 1, 2], 60, p, V2.set(0, 24, 10), 46, 2.2, 14);
    fx.flash(x, p.y + 20, z, 520, [16, 8, 3], 0.4);
    kit.column(x, z + 3, 8, { fire: 0 });
    kit.column(x - 20, z + 10, 3, { fire: 0 }); kit.column(x + 20, z + 12, 3.4, { fire: 0 });
    kit.light(V1.set(x, p.y + 26, z), 34, [15, 6.2, 1.7], 3, 2.0);
    for (let i = 0; i < 4; i++) kit.burn(x + (R() - 0.5) * 70, z + 12 + (R() - 0.5) * 40, 6 + R() * 6, 10 + R() * 6);
    swell.rings[0].set(x, z, 8, 11);
    boom(p, 1, 0.55);
    play('burst', { volume: 1, rate: 0.55, delay: 0.15 });
    G.kick(4, 2);
    a.busy = false;
    p.y = -900;
    // whatever floats near it goes along
    let n = 0;
    for (const o of [...list]) if (Math.hypot(o.pos.x - x, o.pos.z - z) < 120) { kill(o); S.hits++; n++; }
    if (n) G.bonus('chain', n);
  }
  /** one mine goes up; the fire goes on to its neighbours */
  function blast(m, chained, t = null) {
    if (!m.alive) return false;
    m.alive = false;
    const a = m.a, p = m.pos;
    ends.mine(m, t, chained);
    boom(p, chained ? 0.75 : 0.95, 0.86 + R() * 0.24);
    G.kick(0.9, (R() - 0.5) * 0.8);
    for (const d of [1, -1]) { const n = a.mines[m.k + d]; if (n?.alive) fires.push({ from: p.clone(), to: n, t: 0, p: vec() }); }
    if (chained) { a.run++; G.bonus('chain', a.run); S.hits++; G.points('hits', 35); if (a.run > 1) G.hintDone('chain'); }
    if (a.mines.some((q) => q.alive)) return false;
    drop(a);
    a.busy = false;
    return true;
  }
  function hit(t, dir) {
    const a = t.a;
    if (t.m) { a.run = 0; const all = blast(t.m, false, t); return all ? a : null; }
    if (t.e) {
      t.e.alive = false;
      const p = t.e.at, left = whale.eyes.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
      fx.burst(p, V1.set(0, 6, 6), { n: 100, speed: 40, size: 0.13, fire: 12, scale: 1.7, dark: 3 });
      fx.flash(p.x, p.y, p.z, 110, [11, 5, 1.6], 0.05);
      play('burst', { volume: 0.9, rate: 0.9, delay: G.later(p) * 0.5, pan: G.pan(p) });
      if (left > 1) { whale.spin *= -1.45; whale.v *= 1.14; play('groan', { volume: 0.6, rate: 0.9 }); return null; }
      G.hintDone('eyes');
      G.bonus('extra', 2);
      kill(a);
      return a;
    }
    if (a.kind === 'ship') G.hintDone('swell'); else G.hintDone('lead');
    kill(a, dir, t);
    return a;
  }
  function blocked(t, dir, p) { V3.copy(p).addScaledVector(dir, t.e ? -3 : -14); if (t.e && turned(t.e, 0) < 0.42) { fx.flash(p.x, p.y, p.z, 50, [6, 4, 2]); return; } place.splash(V3.setY(water(V3.x, V3.z)), 1.2); }

  // ================================================================ one step
  function shipStand(a, w) {
    const b = a.body;
    kit.float(b, w);
    a.side = Math.cos(b.yaw - Math.PI / 2) > 0 ? 1 : -1;
    for (const m of [a.bow, a.stern]) { m.userData.pos.copy(b.pos); m.userData.heat = 1 + 0.25 * Math.sin(S.w * 5 + a.i * 2) + (S.focus?.a === a ? 0.35 * (1 + Math.sin(S.w * 8)) : 0); metals.put(m, b.pos, b.q); }
    a.at.set(HEART.x * a.side, HEART.y, HEART.z).applyQuaternion(b.q).add(b.pos);
    a.lamp.copy(LAMP).applyQuaternion(b.q).add(b.pos);
    a.pos.copy(b.pos);
  }
  function shipStep(a, w, pace, strike) {
    if (!a.busy) return;
    const b = a.body;
    if (a.wrecks) {
      let deep = 0;
      for (const [i, k] of a.wrecks.entries()) {
        if (k.p.y < SEA - 46) { deep++; (i ? a.stern : a.bow).userData.pos.y = -900; continue; }
        if (k.t > 11) k.end = 2.6;
        if (!i || k !== a.wrecks[0]) kit.sink(k, w);
        const m = i ? a.stern : a.bow;
        m.userData.pos.copy(k.p);
        m.userData.heat = Math.max(0.12, 1 - k.t * 0.16);
        metals.put(m, V3.set(0, -1, -k.z).applyQuaternion(k.q).add(k.p), k.q);
        if (i && a.dark_) a.lamp.set(0, -900, 0);
        else if (i) a.lamp.copy(LAMP).add(V1.set(0, -1, -k.z)).applyQuaternion(k.q).add(k.p);
        if (w > 0 && k.under > 0.55 && k.p.y > SEA - 26 && R() < w * 9) fx.blow(k.p.x + (R() - 0.5) * 16, water(k.p.x, k.p.z), k.p.z + (R() - 0.5) * 16, 0, 4 + R() * 5, 0, 1.6, 3.4, 1.4, SPRAY, { fall: 7, alpha: 0.8, heat: -0.5 });
      }
      if (deep > 1) { a.busy = false; a.wrecks = null; return; }
      a.fire -= w;
      if (a.fire > 0 && w > 0 && (a.puff -= w) < 0) { a.puff = 0.12; const k = a.wrecks[R() < 0.5 ? 0 : 1]; V3.set((R() - 0.5) * 8, 4, k.z > 0 ? -12 : 12).applyQuaternion(k.q).add(k.p); if (V3.y > water(V3.x, V3.z)) fx.blow(V3.x, V3.y, V3.z, S.wind * 0.5, 6 + R() * 4, 0, 2.6, 6.0, 4.0, SOOT, { heat: 1.1, rise: 7, alpha: 1 }); }
      return;
    }
    a.s += a.v * pace * w;
    along(a.lane, a.s, V1);
    b.x = V1.x; b.z = V1.z;
    const y = way(a.lane, a.s), d = Math.atan2(Math.sin(y - b.yaw), Math.cos(y - b.yaw));
    b.yaw += d * (1 - Math.exp(-0.8 * w)) + Math.sin(S.w * 0.5 + a.i * 2) * 0.05 * w;
    shipStand(a, w);
    if (a.on && a.s > a.lane.L - 22) { strike(a); kill(a); }
  }
  function minesStep(w, pace, strike) {
    let n = 0;
    for (const a of strings) {
      if (!a.busy) continue;
      a.s += a.v * pace * w;
      for (const m of a.mines) {
        if (!m.alive) continue;
        along(a.lane, Math.max(0, a.s - m.k * STEP), V1);
        if (a.s < m.k * STEP) { along(a.lane, 6, V2).sub(V1).setY(0).normalize(); V1.addScaledVector(V2, a.s - m.k * STEP); }   // the last ones are still behind the beginning of the way
        const x = V1.x + m.off.x, z = V1.z + m.off.z, h = swell.at(x, z), y = SEA + h * 0.96 + 0.7;
        if (w > 0) { m.vel.set((x - m.pos.x) / w, (y - m.pos.y) / w, (z - m.pos.z) / w); if (m.vel.lengthSq() > 900) m.vel.set(0, 0, 0); }
        m.pos.set(x, y, z);
        swell.lean(x, z, V3, 6);
        m.q.setFromEuler(E3.set(Math.atan(V3.z) * 0.8 + Math.sin(S.w * 1.3 + m.k) * 0.09, m.k * 0.7 + Math.sin(S.w * 0.3 + m.k) * 0.3, -Math.atan(V3.x) * 0.8, 'YXZ'));
        m.eye.set(0, 3.4, 0).applyQuaternion(m.q).add(m.pos);
        m.left.set(0, 0, 0).add(m.pos); m.right.set(0, 0, 0).add(m.pos);
        m.high = damp(m.high, h > HIGH ? 1 : 0, 9, w);
        M4.compose(m.pos, m.q, ONE);
        mineMesh.near.setMatrixAt(n, M4); mineMesh.far.setMatrixAt(n++, M4);
      }
      const f = a.first();
      if (f) a.pos.copy(f.pos);
      if (f && a.on && a.s - f.k * STEP > a.lane.L - 12) { strike(a); kill(a); }
    }
    ends.leapStep(w, (m) => { if (n < mineMesh.near.instanceMatrix.count) { mineMesh.near.setMatrixAt(n, m); mineMesh.far.setMatrixAt(n++, m); } });
    for (const k in mineMesh) { mineMesh[k].count = n; mineMesh[k].instanceMatrix.needsUpdate = true; }
    for (const c of links.list) c.gone = !(c.a.alive && c.b.alive);
    links.step();
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i];
      f.t += w;
      const k = Math.min(1, f.t / FUSE);
      f.p.lerpVectors(f.from, f.to.pos, k);
      f.p.y = Math.max(water(f.p.x, f.p.z) + 0.5, f.p.y - 8 * k * (1 - k));
      if (w > 0) for (let j = 0; j < 3; j++) fx.spark(f.p.x, f.p.y, f.p.z, (R() - 0.5) * 9, 4 + R() * 8, (R() - 0.5) * 9, 0.35 + R() * 0.35, 0.07);
      if (k < 1) continue;
      fires.splice(i, 1);
      if (!f.to.alive) continue;
      if (swell.at(f.to.pos.x, f.to.pos.z) > HIGH) blast(f.to, true);
      else { for (let j = 0; j < 7; j++) fx.blow(f.p.x + (R() - 0.5) * 3, f.p.y, f.p.z, 0, 3 + R() * 3, 0, 0.9, 2.2, 1.3, SPRAY, { heat: -0.6, alpha: 0.7, rise: 3 }); play('fjord-steam', { volume: 0.25, rate: 1.5, delay: 0.3, pan: G.pan(f.p) }); }
    }
  }
  function skiffStep(a, w, pace, strike) {
    if (!a.busy) return;
    if (a.wreck) {
      const b = a.wreck;
      if (b.p.y < SEA - 34) { a.busy = false; a.wreck = null; a.pos.y = -900; return; }
      ends.skiffStep(a, w);
      a.pos.copy(b.p);
      a.m.userData.heat = 0.2;
      metals.put(a.m, b.p, b.q);
      if (!a.wet && b.p.y < water(b.p.x, b.p.z) + 1) { a.wet = true; kit.column(b.p.x, b.p.z, 0.5); play('fjord-splash', { volume: 0.7, delay: G.later(b.p) * 0.5, pan: G.pan(b.p) }); }
      if (w > 0 && R() < w * 14 && b.under < 0.6) fx.blow(b.p.x, b.p.y, b.p.z, b.v.x * 0.3, 3, b.v.z * 0.3, 1.5, 3.4, 2.6, SOOT, { heat: 0.8, rise: 5 });
      return;
    }
    if (w <= 0) return;
    a.s += a.v * pace * w;
    along(a.lane, a.s, V1);
    const x = V1.x, z = V1.z, h = SEA + swell.at(x, z) + 1.7;
    if (!a.h) { a.h = h; a.y = h; a.pos.set(x, h, z); }
    a.vy -= 11 * w; a.y += a.vy * w;
    const up = (h - a.h) / w;
    a.h = h;
    if (a.y < h) {
      // on the water: it follows the wave, and flies off the top of it
      if (a.air > 0.35) { place.splash(A1.set(x, h - 1.5, z), 1.3); kit.stir(x, z, 4, 0.8, 1.6, 5); }
      a.y = h; a.vy = Math.max(a.vy, clamp(up * 1.12, -8, 13)); a.air = 0;
      if (R() < 0.8) for (let i = 0; i < 2; i++) fx.spark(x + (R() - 0.5) * 6, h - 0.8, z + 3, (R() - 0.5) * 16, 4 + R() * 7, 6 + R() * 8, 0.5 + R() * 0.4, 0.13, 2);
      if (R() < 0.35) fx.blow(x + (R() - 0.5) * 5, h - 1, z - 4, 0, 3 + R() * 3, -4, 1.0, 3.6, 1.1, SPRAY, { fall: 5, alpha: 0.6, heat: -0.6 });
    } else a.air += w;
    V2.copy(a.pos); a.pos.set(x, a.y, z); a.vel.copy(a.pos).sub(V2).divideScalar(w);
    const yaw = way(a.lane, a.s), turn = Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) / w;
    a.yaw = yaw;
    a.roll = damp(a.roll, clamp(turn * 0.55, -0.7, 0.7), 5, w); a.pitch = damp(a.pitch, clamp(a.vy * 0.03, -0.35, 0.4), 6, w);
    a.q.setFromEuler(E3.set(a.pitch, a.yaw, a.roll, 'YXZ'));
    a.m.userData.heat = 1.2;
    metals.put(a.m, a.pos, a.q);
    if (a.on && a.s > a.lane.L - 12) { strike(a); kill(a); }
  }
  function whaleStep(w, pace, strike) {
    const a = whale, b = a.body;
    if (!a.busy) return;
    a.s += a.v * pace * w; a.t += w;
    a.turn += a.spin * w;
    along(a.lane, a.s, V1);
    b.x = V1.x; b.z = V1.z;
    kit.float(b, w);
    a.pos.copy(b.pos).setY(b.pos.y + 1.5 * BIG);
    Q1.setFromAxisAngle(V2.set(0, 1, 0), a.turn).premultiply(b.q);
    metals.put(a.m, a.pos, Q1, BIG);
    a.m.userData.heat = 0.10;
    for (const e of a.eyes) { V3.copy(e.at); e.at.set(Math.cos(e.a) * 7.4, 0, Math.sin(e.a) * 7.4).multiplyScalar(BIG).applyQuaternion(Q1).add(a.pos); if (w > 0 && a.t > 0.1) e.vel.copy(e.at).sub(V3).divideScalar(w); else e.vel.set(0, 0, 0); }
    if (w > 0 && R() < w * 5) kit.stir(b.x, b.z, 11, 0.7, 3, 3);
    if (a.on && a.s > a.lane.L - 16) { strike(a); kill(a); }
  }
  function step(w, pace, strike) {
    swell.t = S.w;
    if (swell.rings[0].w > 0.05) { swell.rings[0].z += 33 * w; swell.rings[0].w *= Math.exp(-0.30 * w); } else swell.rings[0].w = 0;
    for (const a of fleet) shipStep(a, w, pace, strike);
    minesStep(w, pace, strike);
    for (const a of skiffs) skiffStep(a, w, pace, strike);
    whaleStep(w, pace, strike);
    kit.step(w);
  }

  // ================================================================ which wave brings what
  const quick = (n) => 0.88 + 0.12 * sstep(1, 7, n) + 0.048 * Math.min(n - 1, 12) + 0.045 * clamp(n - 13, 0, 24);
  function waves(n, r) {
    const out = [], v_ = quick(n), put = (kind, at, o = {}) => out.push({ kind, at, v: v_ * (0.94 + 0.12 * r()), lane: kind === 'skiff' ? 3 + Math.floor(r() * 2) : kind === 'mines' ? 1 + Math.floor(r() * 2) : Math.floor(r() * 3), ...o });
    if (n === 1) { put('ship', 0.2, { lane: 2 }); return out; }
    if (n === 2) { put('ship', 0.2, { lane: 1 }); put('ship', 7, { lane: 2 }); return out; }
    if (n === 3) { put('ship', 0.2, { lane: 2 }); put('ship', 6, { lane: 0 }); put('ship', 11, { lane: 1 }); return out; }
    if (n === 4) { put('ship', 0.2, { lane: 0 }); put('ship', 5, { lane: 2 }); put('ship', 9, { lane: 1 }); put('ship', 14, { lane: 2 }); return out; }
    if (n === 5) { put('mines', 0.2, { lane: 1 }); put('ship', 8, { lane: 2 }); put('mines', 13, { lane: 2 }); return out; }
    const boss = n % 10 === 0, many = Math.round(1.9 + n * 0.42 + 0.45 * Math.max(0, n - 11) + 0.5 * Math.max(0, n - 16)), gap = Math.max(1.4, 5.4 - n * 0.22), fast = n >= 15 ? 0.34 : 0;
    let at = 0.2;
    if (boss) { put('whale', 0.2, { lane: n % 20 === 0 ? 0 : 1 }); at = 7; }
    if (n === 15) { put('skiff', 0.2, { lane: 3 }); put('skiff', 5, { lane: 4 }); at = 9; }
    for (let i = out.length; i < many; i++) { const q = r(); put(q < fast ? 'skiff' : q < fast + 0.30 ? 'mines' : 'ship', at); at += gap * (0.75 + 0.6 * r()); }
    return out;
  }
  const hint = (n) => ({ 1: 'swell', 5: 'chain', 10: 'eyes', 15: 'lead' })[n];

  // ================================================================ the lamp, the light of the night
  const T = place.tower, tall = () => core.view.tall, night = { n: 0, d: 0, k: 1, moon: 0, up: false }, light = storm.light, SIDE = v(-0.70, 0.50, -0.52).normalize(),
    MOON = { sky: v(0.100, 0.172, 0.236), horizon: v(0.075, 0.120, 0.158), near: v(0.030, 0.056, 0.074), far: v(0.062, 0.098, 0.128), low: v(0.022, 0.038, 0.048), disc: v(0.40, 0.50, 0.64), sun: v(1.45, 1.85, 2.30), glow: v(0.060, 0.085, 0.115) };
  storm.light = () => {
    storm.beam.power = 0.86 * clamp(night.k, 0, 1.2); storm.beam.p.y = T.y + 24.9 * TALL;
    light();
    const show = S.cam === 'show', n = show ? 0 : night.n * (1 - night.d), U = core.U, u = storm.uniforms;
    u.uNight.value = n;
    if (storm.S.swap) { night.up = false; return; }
    // the red light goes out, and when it is dark another one comes down through a hole in the clouds on the left: moonlight from one side, with edges on rock, water and trees
    const up = !show && night.moon > 0;
    if (up !== night.up || up && core.sun.distanceToSquared(SIDE) > 1e-6) { night.up = up; core.sun.copy(up ? SIDE : u.uSun0.value); core.shadow.stale = true; }
    if (up) U.uSunCol.value.copy(MOON.sun).multiplyScalar(night.moon); else U.uSunCol.value.multiplyScalar(1 - n * (1 - night.d));
    if (n < 0.001) return;
    U.uGlow.value.lerp(MOON.glow, n); u.uSunRed.value.lerp(MOON.disc, n);      // in the gap stands the moon itself
    U.uAmbLow.value.lerp(MOON.low, n);
    U.uAmbSky.value.lerp(MOON.sky, n * 0.8); U.uHorizon.value.lerp(MOON.horizon, n * 0.9); U.uHazeNear.value.lerp(MOON.near, n * 0.7); U.uHazeFar.value.lerp(MOON.far, n * 0.7);
  };
  // here the lighthouse is the hero of the picture: for this watch it is built taller
  const TALL = 1.7, house = place.own.group.children.filter((m) => m.userData.near === place.shore.geo.lighthouse || m.userData.near === place.shore.geo.lantern), grown = (k) => { for (const m of house) { metals.put(m, T, Q1.setFromAxisAngle(V1.set(0, 1, 0), 0.5), k); m.userData.pos.y = T.y + 15 * k; } core.shadow.stale = true; };
  grown(TALL);
  const W = {
    id: 'w2', own, light: 'storm', help: 1.14, lamp: { at: T.clone(), size: 1, turn: 0.22, model: false, flame: [0, 24.9 * TALL, 0], glare: 1, crown: vec(T.x, T.y + 21 * TALL - 23.6 * 2.1, T.z), crownSize: 2.1, sand: 0.05 }, gifts: [vec(-104, 446, -404), vec(-26, 449, -412)], giftSize: 1.55,
    cams: { from: vec(0.30, 0, 0.954).normalize(), far: 150, up: 8, high: -2, turn: 0.45, aside: vec(0, 0, 0) }, list, targets, waves, hint, free, spawn, hit, blocked, kill, step,
    wind: (w) => 3.0 + Math.sin(w * 0.21 + 0.4) * 1.5 + Math.sin(w * 0.53) * 0.5,
    aim(on) {
      for (const a of fleet) { const t = a.heart; t.on = on && a.on && !a.wrecks; if (!t.on) continue; t.pos.copy(a.at); t.vel.copy(a.body.vel); t.rank = 0.5 + Math.min(a.eta(), 60) * 0.05; }
      for (const a of strings) { const f = a.first(); a.targets.forEach((t, k) => { const m = a.mines[k]; t.on = on && a.on && m.alive && a.s > 4; if (!t.on) return; t.pos.copy(m.pos); t.vel.copy(m.vel); t.rank = 0.5 + Math.min(a.eta(), 60) * 0.05 + (m === f ? 0 : 0.6 + 0.1 * k); }); a.heart = a.targets[f?.k ?? 0]; }
      for (const a of skiffs) { const t = a.heart; t.on = on && a.on && !a.wreck && a.s > 12; if (!t.on) continue; t.pos.copy(a.pos).y += 1.2; t.vel.copy(a.vel); t.rank = 0.5 + Math.min(a.eta(), 60) * 0.05; }
      let best = null;
      for (const t of whale.targets) { t.on = on && whale.on && t.e.alive; if (!t.on) continue; t.pos.copy(t.e.at); t.vel.copy(t.e.vel); const k = turned(t.e, 0.4); t.hidden = k < 0.30; t.rank = 0.5 + Math.min(whale.eta(), 60) * 0.05 + (1 - k) * 0.4; if (!best || k > best.k) best = { k, t }; }
      if (best) whale.heart = best.t;
    },
    sky(n, dawn, st) {
      night.n = sstep(0.04, 0.22, n) * (1 - 0.25 * sstep(0.88, 1, n)); night.d = dawn; night.k = st.lit;
      night.moon = sstep(0.23, 0.36, n) * (1 - sstep(0.02, 0.18, dawn));
      place.dawn = dawn; storm.wet = 0.7 * (1 - 0.85 * dawn); storm.slit = lerp(1, 0.6, night.n * (1 - dawn));
      place.lighthouse(st.lit > 0.06);
      gather(G, 0.75 * night.n * (1 - dawn) + 0.15, place.light.exposure * (1 + 0.24 * night.n * (1 - dawn)));
    },
    lamps(glow, st) {
      const w = S.w;
      for (const a of fleet) {
        if (!a.busy) continue;
        const deep = a.wrecks ? clamp(1 - a.wrecks[1].t / 14, 0, 1) : 1;
        if (!deep) continue;
        const f = a.wrecks ? deep * (Math.sin(w * 31) > -0.6 ? 1 : 0.35) : 0.9 + 0.1 * Math.sin(w * 7 + a.i * 3);
        kit.lamp(a.lamp, 6.5, 3.6 * f, 2.3 * f, 0.95 * f, { power: 1.5, pull: 3 });
        if (!a.wrecks) { if (!swell.hides(a.at, G.cam.position, 0, 0.6)) kit.lamp(a.at, 5.4, 3.6 * (S.focus?.a === a ? 1.35 : 1), 0.95, 0.16, { power: 0.8, pull: 2 }); sea.wake(a.body.x, a.body.z, 13, 0.7); }
      }
      for (const a of strings) for (const m of a.mines) if (m.alive) { const k = 0.35 + 1.4 * m.high; glow(m.eye, 2.8 + 1.7 * m.high, 3.0 * k, 0.75 * k, 0.12 * k, 2.5); if (m === a.first()) kit.lamp(m.eye, 3, 2.4 * m.high, 0.7 * m.high, 0.1, { power: 0.7 }); }
      for (const a of skiffs) if (a.busy && !a.wreck) { kit.lamp(V1.set(0, 2, -5.6).applyQuaternion(a.q).add(a.pos), 3.8, 3.6, 1.1, 0.2, { power: 0.8 }); glow(V1.set(0, 1.2, 7).applyQuaternion(a.q).add(a.pos), 3.8, 3.2, 1.1, 0.2, 1); V1.set(0, 0, 11).applyQuaternion(a.q).add(a.pos); sea.wake(V1.x, V1.z, 7, a.air > 0.1 ? 0.35 : 1); }
      if (whale.busy) for (const e of whale.eyes) if (e.alive) { const k = clamp(turned(e, 0) * 2 + 0.3, 0, 1); if (k > 0.02) kit.lamp(e.at, 8.5, 3.6 * k, 0.95 * k, 0.14 * k, { power: 1.2, pull: 3 }); }
      for (const g of M.bulbs) if (g.on > 0.3) sea.lamp(g.glass, 3, 2.2 * g.on, 1.0 * g.on, 0.25 * g.on, 0.6);
      kit.show();
    },
    look(visible, st) {
      for (const m of house) m.userData.heat = st.lit > 0.06 ? 1.8 * Math.min(1, st.lit) : 0.002;
      for (const a of fleet) for (const m of [a.bow, a.stern]) visible(m, a.busy && m.userData.pos.y > SEA - 60, 32, 0.16);
      for (const a of skiffs) visible(a.m, a.busy && a.pos.y > SEA - 40, 10, 0.05);
      const px = core.U.uPix.value * core.view.DPR / core.tier.near, near = 620 * px < 0.075;
      mineMesh.near.visible = near && mineMesh.near.count > 0; mineMesh.far.visible = !near && mineMesh.far.count > 0;
      links.mesh.visible = mineMesh.near.count > 1;
      visible(whale.m, whale.busy, 14, 0.12);
    },
    sounds() { const s = skiffs.find((q) => q.on); return { ...place.sounds(), 'fjord-skim': [s ? clamp(260 / Math.max(s.pos.distanceTo(G.cam.position), 60), 0, 1) * 0.8 : 0, s && s.air > 0.2 ? 1.25 : 1, s ? G.pan(s.pos) : 0] }; },
    shadowAt(out) { const t = S.focus; if (t?.on && S.sc > 0.5) { out.copy(t.pos); return t.kind === 'skimmer' ? 14 : 36; } if (S.cam !== 'eye') { out.copy(T).y += 14; return 60; } out.set(20, SEA + 10, -640); return 190; },
    frame() {
      const t = S.focus, y = G.gun.yawOf(T);
      if (tall()) return { y: t?.on ? clamp(lerp(0, t.ay, 0.22), y + 8 * RAD, y + 12 * RAD) : y + 10.5 * RAD, p: -6.2 * RAD };      // the lighthouse stays at the left edge of the picture, whatever happens
      if (t?.on) return { y: lerp(t.ay, y, 0.50), p: -5.0 * RAD };
      return { y: y + 9 * RAD, p: -4.8 * RAD };
    },
    attract() {
      if (!att.on) { att.on = true; W.reset(); att.on = true; for (const [i, l, s] of [[0, 0, 120], [1, 1, 60]]) { spawn({ kind: 'ship', v: 0.4, lane: l }); fleet[i].s = s; } }
      for (const a of fleet) if (a.busy && a.s > a.lane.L * 0.72) { a.s = 0; along(a.lane, 0, V1); Object.assign(a.body, { x: V1.x, z: V1.z, yaw: way(a.lane, 6) }); kit.settle(a.body); }
    },
    /** the light is out. Rain and black water; a flash shows the dark tower once more */
    dark(t) {
      if (t > 0.9 && dk.n === 0) { dk.n = 1; storm.strike({ at: [T.x + 260, -1500], power: 1 }); }
      if (t > 6.5 && dk.n === 1) { dk.n = 2; storm.strike({ at: [T.x - 160, -1700], power: 0.8 }); }
    },
    reset() {
      list.length = 0; att.on = false; dk.n = 0; fires.length = 0;
      swell.t = S.w;
      for (const r of swell.rings) r.set(0, 0, 0, 0);
      kit.clear();
      place.rags(9); place.dawn = 0; place.mist = 0;
      storm.S.auto = true; storm.wet = 0.7;
      ends.clear();
      for (const a of fleet) { Object.assign(a, { busy: false, on: false, wrecks: null }); a.bow.userData.pos.y = a.stern.userData.pos.y = -900; }
      for (const a of strings) { a.busy = a.on = false; for (const m of a.mines) m.alive = false; }
      for (const a of skiffs) { Object.assign(a, { busy: false, on: false, wreck: null }); a.pos.y = -900; }
      whale.busy = whale.on = false; whale.pos.y = -900;
      minesStep(0, 1, () => {});
      place.lighthouse(true);
    },
    dispose() { grown(1); storm.light = light; storm.slit = 1; storm.uniforms.uNight.value = 0; place.dawn = 0; place.lighthouse(false); },
  }, att = { on: false }, dk = { n: 0 };
  const M = createWatch(G, watch, W);
  return Object.assign(M, { fleet, strings, skiffs, whale });
}
