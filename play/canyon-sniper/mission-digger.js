// c7, the digger. A tunnel machine has broken out of the left wall and eats its way along the ridge towards the temple hill.
// 1 stride: it moves like a caterpillar. Only while it is stretched its three rams can be hit: read the rhythm.
// 2 mortars: it throws charges at the temple in high arcs: hit them in the air, or in the tube before they fly. For every tube it loses the others answer with a salvo.
// 3 moles: four small climbers run up the great stair to silence the golden disc. Whoever falls, falls down the stair and takes along what is below him.
// 4 disc: it drills into the brow of the hill. No bullet can stop it now, but the disc can still be rung, and the hill answers.
// Files: ravine/digger.bin (make_digger.py). The place brings the hill, the road and the lake.
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { SMOKE, SPRAY, STONE } from './fx.js';
import { SHORT, track } from './flight.js';
import { EARTH, K, TIP, createMachine } from './digger.js';
import { BELLS } from './ravine.js';

const INSIDE = -98, START = -14, RUSH = 17, LAST = 27, FLY = 12.5, SINK = 1.4, OPEN = 5.8;   // where the drill is in its tunnel; where it is after it has broken through; speed of its last run; seconds until it is through the brow; seconds a charge is in the air; half of the pull on it: the kegs have small burners and float a little; when an open tube fires
const LEAVES = [0.10, 0.17, 0.05], STEAM = [0.55, 0.58, 0.57], SILT = [0.30, 0.24, 0.16];

export function createDigger(G, { digger: pack }) {
  const { S, fx, core, metals, play, R, cam } = G, own = core.scope(), place = G.place, { hill, road, waters, jungle } = place, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const V3 = vec(), V4 = vec(), A1 = vec(), B1 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler();
  own.pack(pack);
  const M = createMachine(G, own, pack, road), { D } = M, plain = metals.metal(own, {});
  plain.uniforms.uKit = M.uKit;
  const st = { phase: '', t: 0, danger: 0, slow: 0, attract: 0, harm: 0, next: 0, wait: 0, late: 0, fallen: -1, stall: 0, hum: 0, broke: 0, shots: 0, salvo: [] }, HARM = 5, FLIP = !!G.level.flip;   // HARM: hits the temple can take
  const REACH = road.reach, DISC = vec(), disc0 = hill.discAt(vec()).clone();

  // ================================================================ charges
  const charges = Array.from({ length: 4 }, () => {
    const m = metals.machine(own, pack, 'charge', plain);
    Object.assign(m.userData, { pos: vec(0, -900, 0), vel: vec(), sand: 0.1, state: 'gone', t: 0, trail: 0, q: new THREE.Quaternion(), from: vec(), v0: vec(), aim: vec(), fly: FLY, sink: SINK });
    return m;
  });
  // where they come down: four places of the temple, in the space of the hill
  const MARKS = [[-34, 236, -112], [-8, 246, -128], [-40, 222, -66], [8, 252, -92]].map((p) => hill.world(vec(...p), vec()));
  const flying = () => charges.reduce((n, m) => n + (m.userData.state === 'fly' ? 1 : 0), 0);
  const arc = (o, t, out) => out.copy(o.from).addScaledVector(o.v0, t).add(V4.set(0, -o.sink * t * t, 0));
  function launch(k) {
    const m = charges.find((q) => q.userData.state === 'gone' && !G.deaths.bodies.some((b) => b.m === q)) || charges.find((q) => q.userData.state === 'gone');
    if (!m) return;
    G.deaths.whole(m);
    const o = m.userData;
    M.world(D.H, V3.copy(M.TUBES[k]).addScaledVector(M.TD, 13.5 * K), o.from);
    o.aim.copy(MARKS[st.shots++ % 4]);
    // the same arc for everybody, but slower for hands that only have arrow keys
    o.fly = FLY * (G.gun.inp.keyed && !G.gun.inp.locked ? 1.4 : 1);
    o.sink = SINK * (FLY / o.fly) ** 2;
    o.v0.copy(o.aim).sub(o.from).divideScalar(o.fly);
    o.v0.y += o.sink * o.fly;
    Object.assign(o, { state: 'fly', t: 0, trail: 0, heat: 1.6 });
    o.pos.copy(o.from);
    fx.burst(o.from, V3.copy(o.v0).multiplyScalar(0.3), { n: 40, speed: 26, fire: 6, scale: 1.3, dark: 4 });
    fx.flash(o.from.x, o.from.y, o.from.z, 70, [8, 4, 1.4]);
    play('mortar', { volume: 0.9, rate: 0.95 + R() * 0.1, delay: G.later(o.from) * 0.5, pan: G.pan(o.from) });
    D.shake = 3;
  }
  function chargesStep(w) {
    for (const m of charges) {
      const o = m.userData;
      if (o.state !== 'fly') continue;
      o.t += w;
      arc(o, o.t, o.pos);
      o.vel.copy(o.v0).y -= 2 * o.sink * o.t;
      Q1.setFromUnitVectors(V3.set(0, 0, -1), V4.copy(o.vel).normalize());
      o.q.copy(Q1).multiply(Q2.setFromAxisAngle(V3.set(0, 0, 1), o.t * 3));
      metals.put(m, o.pos, o.q, 1.4);
      if ((o.trail -= w) < 0) {
        o.trail = 0.06;
        fx.blow(o.pos.x, o.pos.y, o.pos.z, 0, 1, 0, 1.3, 1.5, 3.4, SMOKE, { heat: 0.9, rise: 1.5, alpha: 0.75 });
        fx.spark(o.pos.x, o.pos.y, o.pos.z, o.vel.x * 0.4 + (R() - 0.5) * 9, o.vel.y * 0.4, o.vel.z * 0.4 + (R() - 0.5) * 9, 0.7, 0.09);
      }
      if (o.t >= o.fly) land(o);
    }
  }
  /** one came through: the temple is hit */
  function land(o) {
    o.state = 'gone';
    st.harm++;
    boom(o.pos, vec(0, 6, 0), 2.6);
    fx.debris([3, 3, 4], 26, o.pos, vec(-8, 14, 4), 24, 2.0, 9);
    fx.dust(o.pos.x, o.pos.y, o.pos.z, 9, 6, 1, STONE);
    play('crash', { volume: 0.8, rate: 0.85, delay: G.later(o.pos) * 0.5, pan: G.pan(o.pos) });
    G.kick(1.6, R() - 0.5);
    G.penalty('temple');
    hill.strike(0.12);
    if (st.harm >= HARM) lose('temple');
  }

  // ================================================================ moles: they climb the long stair, then the steps of the temple
  const STAIR = [...hill.stair.filter((p) => p[0] > 68).reverse(), [66, 206.5], [20, 254]], WATER = STAIR[0][0], DOWN = 107, UP = 21, FR = hill.front;   // [metres in front of the disc, height], from the water up. DOWN: here they come out of the ground; further down the foreleg of the hill hides the stair
  /** the point of the stair r metres in front of the disc */
  function stairAt(r, out) {
    let i = 0;
    while (i < STAIR.length - 2 && STAIR[i + 1][0] > r) i++;
    const [r0, y0] = STAIR[i], [r1, y1] = STAIR[i + 1], f = (r - r0) / (r1 - r0);
    return hill.world(out.set(FR.x * r + hill.temple.x, y0 + (y1 - y0) * f, FR.z * r + hill.temple.z), out);
  }
  const moleMat = metals.metal(own, { MOVES: 1 });
  moleMat.uniforms.uKit = M.uKit;
  const moles = Array.from({ length: FLIP ? 5 : 4 }, (_, i) => {
    const m = metals.machine(own, pack, 'mole', moleMat);
    Object.assign(m.userData, { i, pos: vec(0, -900, 0), vel: vec(), q: new THREE.Quaternion(), state: 'gone', r: DOWN, v: 0, stop: 0, turn: 0, sand: 0.4, seed: i * 0.2, smoke: 0, wait: 0, hop: 0 });
    return m;
  });
  const PACE = 5.4, STOPS = [94, 84, 72, 58, 42], climbing = () => moles.reduce((n, m) => n + (m.userData.state === 'wait' || m.userData.state === 'climb' || m.userData.state === 'saw' ? 1 : 0), 0);
  function molesStep(w) {
    for (const m of moles) {
      const o = m.userData;
      if (o.state === 'gone') continue;
      if (o.state === 'wait') {
        if ((o.wait -= w) > 0) continue;
        o.state = 'climb'; o.r = DOWN; o.stop = 0; o.next = o.i % 2;
        stairAt(DOWN, V3);
        fx.dust(V3.x, V3.y, V3.z, 7, 3.6, 1.4, EARTH);
        fx.debris([4, 4, 3], 18, V3.clone(), vec(-6, 14, 8), 14, 1.4, 6);
        play('crash', { volume: 0.5, rate: 1.5, delay: G.later(V3) * 0.5, pan: G.pan(V3) });
      }
      if (o.state === 'climb') {
        if (o.stop > 0) o.stop -= w;
        else {
          o.r -= PACE * w; o.roll = (o.roll || 0) + PACE * w / 2.2;
          if (o.next < STOPS.length && o.r < STOPS[o.next]) { o.next += 2; o.stop = 0.7 + 0.5 * R(); }   // it listens for a moment
          if (o.r <= UP) { o.state = 'saw'; o.t = 0; }
        }
      } else if (o.state === 'saw') {
        o.t += w;
        if (R() < w * 30) { hill.discAt(V4); fx.spark(V4.x + (R() - 0.5) * 8, V4.y - 12, V4.z, (R() - 0.5) * 20, R() * 16, 6 + R() * 14, 0.7, 0.09); }
        if (o.t > 3) { st.harm += 2; hill.strike(0.5); G.penalty('temple'); play('cable', { volume: 0.6, rate: 1.2 }); topple(o, 3); if (st.harm >= HARM) lose('temple'); }
      } else {   // down the stair, faster and faster
        o.v += (17 - o.v * 0.10) * w; o.r += o.v * w; o.turn -= o.v * w * (o.how === 'wheel' ? 0.42 : o.how === 'sledge' ? 0.03 : 0.24); o.hop = o.how === 'sledge' ? 0.5 : Math.abs(Math.sin(o.turn * 1.1)) * (o.how === 'wheel' ? 1.4 : 3.2);
        if (o.up) { o.high = Math.max(0, (o.high || 0) + o.up * w); o.up -= 22 * w; if (o.high <= 0 && o.up < 0) { o.up = 0; G.deaths.pop(o.pos, V4.set(0, 8, 4), 1.8); fx.dust(o.pos.x, o.pos.y - 3, o.pos.z, 6, 3, 1, EARTH); o.v += 7; } o.hop += o.high; }
        if (o.how === 'sledge') for (let i = 0; i < 2; i++) fx.spark(o.pos.x + (R() - 0.5) * 5, o.pos.y - 3, o.pos.z, (R() - 0.5) * 12, 3 + R() * 9, (R() - 0.5) * 12, 0.6, 0.08);
        for (const n of moles) { const q = n.userData; if (q !== o && q.state === 'climb' && Math.abs(q.r - o.r) < 6) { topple(q, o.v * 0.7); G.bonus('chain', 1); boom(q.pos, vec(0, 8, 8), 1.2); } }
        if ((o.smoke -= w) < 0) { o.smoke = 0.12; fx.blow(o.pos.x, o.pos.y, o.pos.z, -5, 5, 0, 1.3, 2.4, 1.2, SMOKE, { heat: 0.9, rise: 5, alpha: 0.6 }); if (R() < 0.5) fx.scrap(3, o.pos.x, o.pos.y, o.pos.z, (R() - 0.5) * 12, 8, 8, 0.7 + R(), 6); }
        if (o.r > WATER) { o.state = 'gone'; const p = o.pos; boom(p, vec(0, 12, 6), 1.8); waters.crown(p.x - 14, p.z + 10, 0.5); G.thud('crash', p, 0.6, 1.1); continue; }
      }
      stairAt(o.r, V3); stairAt(o.r - 2, A1);
      A1.sub(V3).normalize();   // up the stair
      o.vel.copy(A1).multiplyScalar(o.state === 'climb' && o.stop <= 0 ? PACE : 0);
      o.q.setFromEuler(E3.set(Math.asin(A1.y), Math.atan2(-A1.x, -A1.z), 0, 'YXZ'));
      if (o.state === 'fall') { o.q.multiply(Q2.setFromAxisAngle(V4.set(1, 0, 0), o.turn)); if (o.how === 'sledge') o.q.multiply(Q2.setFromAxisAngle(V4.set(0, 0, 1), Math.min(Math.PI, o.v * 0.35))).multiply(Q2.setFromAxisAngle(V4.set(0, 1, 0), o.r * 0.22)); }
      V3.y += o.hop + (o.state === 'climb' && o.stop <= 0 ? Math.abs(Math.sin(o.r * 1.9)) * 0.5 : 0);
      o.pos.copy(V3).add(V4.set(0, 3.4, 0));
      metals.put(m, V3, o.q, 1.45);
    }
  }
  function topple(o, v) { o.state = 'fall'; o.v = v; o.turn = 0; o.heat = 0.3; o.how = ''; o.up = o.high = 0; }

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const tRam = [0, 1, 2].map((k) => target({ kind: 'ram', k, r: 3.4, view: 30, rank: 1 + (FLIP ? 2 - k : k) * 0.1, rate: 0.85, slow: 1.2, worth: 110, guard: (T) => M.openIn(T) * 18 < 10.4, follow: (T, out) => out.copy(tRam[k].pos) }));
  const tTube = [0, 1, 2].map((k) => target({ kind: 'mortar', k, r: 4.6, view: 30, rank: 1 + k * 0.01, rate: 0.7, slow: 0.7, worth: 150, guard: (T) => !(k === st.next && st.wait + T > 1.5 && st.wait + T < OPEN) }));
  const tCharge = charges.map((m) => target({ kind: 'charge', m, r: 5.0, view: 34, rank: 0, rate: 1.2, slow: 0.9, worth: 120, follow: (T, out) => arc(m.userData, m.userData.t + T, out) }));
  const tDisc = target({ kind: 'disc', r: 7.5, view: 36, rank: 0.5, ring: 0.8, slow: 1.6, worth: 250, sound: 'disc', rate: 1 }), tPin = target({ kind: 'pin', r: 3.2, hidden: true, worth: 120 });
  const tMole = moles.map((m) => target({ kind: 'mole', m, r: 3.8, view: 26, rank: 1, rate: 1.1, slow: 0.8, worth: 90, follow: (T, out) => m.userData.stop > T || m.userData.state !== 'climb' ? out.copy(m.userData.pos) : stairAt(m.userData.r - PACE * T, out).add(V4.set(0, 3.4, 0)) }));
  // golden bells: on the pillar to the left, on the broken shrine of the temple, at the foot of the giant tree
  const bells = [BELLS.pillar, hill.world(V3.set(34, 34.5, -30).applyAxisAngle(YUP, Math.atan2(-FR.x, -FR.z)).add(hill.temple), V3).toArray(), BELLS.tree].map((p, i) => G.bell(own, p, i));
  const targets = [...tCharge, ...tRam, ...tTube, ...tMole, tDisc, tPin, ...bells.map((b) => b.target)];
  const rams = () => tRam.reduce((n, t) => n + (D.gone.has('ram' + t.k) ? 0 : 1), 0), tubes = () => [0, 1, 2].reduce((n, k) => n + (D.gone.has('tube' + k) ? 0 : 1), 0);

  function aimTargets() {
    const ph = st.phase;
    for (const t of tRam) {
      t.on = S.play && ph === 'stride' && !D.gone.has('ram' + t.k) && st.t > (st.broke === 1 ? 1.1 : 0);   // the dust of the wall settles first
      M.world(D.H, M.RAMS[t.k], t.pos);
    }
    for (const t of tTube) {
      t.on = S.play && ph === 'mortars' && !D.gone.has('tube' + t.k) && t.k === st.next && st.wait > 0.2 && st.wait < OPEN;
      M.world(D.H, V3.copy(M.TUBES[t.k]).addScaledVector(M.TD, 11.5 * K), t.pos);
    }
    for (const t of tCharge) {
      const o = t.m.userData;
      t.on = S.play && o.state === 'fly' && o.t > 0.35;
      t.rank = -o.t * 0.002;   // the one that will come down first
      t.view = G.gun.inp.keyed && !G.gun.inp.locked ? 58 : 34;   // who aims with the arrows alone gets a wider view of what flies
      t.pos.copy(o.pos);
      t.vel.copy(o.vel);
    }
    for (const t of tMole) {
      const o = t.m.userData;
      t.on = S.play && ph === 'moles' && (o.state === 'climb' && o.r < DOWN - 6 || o.state === 'saw');   // out of the dust it came up in
      t.pos.copy(o.pos); t.vel.copy(o.vel);
      t.rank = 1 + o.r * 0.002;   // the one highest up is the most urgent, and the best to hit
    }
    tDisc.on = S.play && ph === 'disc' && st.t > 1.2;
    hill.discAt(tDisc.pos);
    tPin.on = S.play && D.chute && ph !== 'burst';
    M.world(D.H, V3.set(-4 * K, M.info.axis - 5, 47 * K), tPin.pos);
  }

  // ================================================================ hits
  const boom = (p, v, scale, light = [9, 4.4, 1.6]) => {
    fx.burst(p, v, { n: 90, speed: 42, size: 0.15, fire: Math.round(13 * Math.sqrt(scale)), scale, dark: 8 });
    fx.debris([0, 1, 2], 22, p, v, 26, 1.1 * Math.sqrt(scale), 12);
    fx.flash(p.x, p.y, p.z, 60 + 50 * scale, light);
  };
  // How its parts end (deaths.js). A ram: it bursts, or its piston leaves it like a shot; beside it the line whips about, below the oil burns. A mortar: it bursts, or what is loaded in it goes up in all directions; beside
  // it the whole tube comes off. A charge in the air: it bursts, or goes out and is heard of again under water, or whirls about, or bursts into many. A mole: it rolls, slides on its back, goes off like a wheel, or jumps
  const RAM = { heart: ['burst', 'piston'], side: ['hose'], top: ['piston'], low: ['oil'] }, TUBE = { heart: ['burst', 'salute'], side: ['tube'], top: ['salute'], low: ['tube'] }, CHARGE = { heart: ['burst', 'dud'], side: ['whirl'], top: ['many'], low: ['dud'] }, MOLE = { heart: ['roll', 'jump'], side: ['sledge'], top: ['jump'], low: ['wheel'] };
  function hitRam(t, dir) {
    const p = t.pos.clone(), X = G.deaths, way = X.way('ram', RAM, t), at = () => M.world(D.H, M.RAMS[t.k], A1);
    if (way === 'piston') { const f = X.fling('bottle', p, vec(14, 16, 58), { k: 5.2, r: 2, heavy: 1.5, w: vec(9, 1, 0), life: 9 }); X.trail(() => !f.over && !f.wet && f.p, { how: 'steam', sec: 2.4, k: 2 }); play('cable', { volume: 0.6, rate: 0.6, pan: G.pan(p) }); }
    else if (way === 'hose') X.jet(at, (u, o) => o.set(Math.sin(u * 10) * 0.9, 0.3 + Math.cos(u * 7) * 0.7, 0.7), { sec: 3.4, k: 1.6, speed: 36 });
    else if (way === 'oil') X.jet(at, vec(0.1, -0.5, 0.6), { sec: 3, k: 1.7, speed: 18, fire: true });
    D.gone.add('ram' + t.k);
    // short and bright: smoke must not hide the next ram for long
    fx.burst(p, V4.set(8, 8, 22).clone(), { n: 130, speed: 50, size: 0.17, fire: 7, scale: 0.85, dark: 0 });
    fx.debris([0, 1, 2], 22, p, vec(8, 8, 22), 28, 1.4, 12);
    fx.flash(p.x, p.y, p.z, 150, [9, 4.4, 1.6]);
    for (let i = 0; i < 6; i++) fx.blow(p.x, p.y, p.z, -14 - R() * 16, 8 + R() * 14, -8 + R() * 10, 1.6, 6, 1.1 + R() * 0.5, STEAM, { rise: 8, drag: 0.6, alpha: 0.6, heat: -0.6 });
    play('burst', { volume: 0.95, rate: 0.85, delay: G.later(p) * 0.5, pan: G.pan(p) });
    play('groan', { volume: 0.55, rate: 1.1, delay: 0.35 });
    const n = rams();
    D.period = [11.2, 9.0, 8.3, 7.8][n];
    D.reach = [0.45, 0.86, 0.94, 1][n];
    D.droop = [0.05, 0.030, 0.014, 0][n];
    D.lean += 0.006;
    D.shake = 4;
    hill.strike(0.06);
    hum(0.5);
  }
  function hitTube(t) {
    const k = t.k, p = t.pos.clone(), X = G.deaths, way = X.way('mortar', TUBE, t);
    if (way === 'salute') for (let i = 0; i < 6; i++) X.after(0.12 + i * 0.2, () => X.rocket(p, vec(Math.cos(i * 2.4) * 22, 14, 6 + Math.sin(i * 2.4) * 14), { k: 2.2, a: 46, t: 0.8 + R() * 0.5, cold: i & 1 }));
    else if (way === 'tube') { const f = X.fling('bottle', p, vec(-6, 24, 22), { k: 8, r: 3.4, heavy: 2, w: vec(2.2, 0.4, 1.4), life: 12, bounce: 0.3 }); X.trail(() => !f.over && !f.wet && f.p, { how: 'fire', sec: 3.5, k: 2.6 }); }
    D.gone.add('tube' + k);
    boom(p, vec(2, 16, 8), 3.6, [12, 6, 2.2]);
    fx.debris([0, 1, 2], 26, p, vec(0, 22, 8), 30, 2.4, 12);
    fx.shock(p, 0.02);
    play('burst', { volume: 1, rate: 0.7, delay: G.later(p) * 0.5, pan: G.pan(p) });
    play('groan', { volume: 0.7, rate: 0.9, delay: 0.4 });
    for (const q of charges) if (q.userData.state === 'fly' && q.userData.pos.distanceTo(p) < 90) { G.bonus('chain', 1); burstCharge(q.userData, vec(0, 8, 0)); }
    D.shake = 6;
    D.droop += 0.008;
    nextTube();
    salvo(tubes() > 1 ? 2 : 1, 1.4);   // the others answer
    hum(0.6);
  }
  function burstCharge(o, v) {
    o.state = 'gone';
    boom(o.pos, V4.copy(o.vel).multiplyScalar(0.5).add(v).clone(), 2.6, [12, 6.4, 2.4]);
    fx.shock(o.pos, 0.016);
    play('burst', { volume: 0.9, rate: 1.05, delay: G.later(o.pos) * 0.5, pan: G.pan(o.pos) });
  }
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    if (t.kind === 'ram') return hitRam(t, dir);
    if (t.kind === 'mortar') return hitTube(t);
    if (t.kind === 'charge') {
      const o = t.m.userData, X = G.deaths, way = X.way('charge', CHARGE, t), p = o.pos.clone();
      if (o.t < 2.8) G.bonus('extra', 1);   // caught early: the machine feels it
      if (way === 'dud') {
        o.state = 'gone'; o.heat = 0.05;
        fx.debris([1, 2], 8, p, o.vel, 14, 0.7, 7);
        play('clang', { volume: 0.7, rate: 0.8, pan: G.pan(p) });
        X.part(t.m, { v: o.vel.clone().multiplyScalar(0.55), w: vec(5, 1, 3), r: 2.4, heavy: 1.2, bounce: 0.35, trail: 'thin', land(b, hard, wet) { if (b.once) return; b.once = true; X.after(wet ? 0.9 : 0.6, () => { if (wet) { X.splash(b.p.x, 1.5, b.p.z, 4.2); waters.crown(b.p.x, b.p.z, 0.7); } X.pop(V4.copy(b.p).setY(Math.max(b.p.y, 3)).clone(), vec(0, 12, 0), 2.4); X.end(b); }); } });
      } else if (way === 'whirl') {
        o.state = 'gone';
        const a0 = R() * 6;
        X.part(t.m, { v: o.vel.clone().multiplyScalar(0.4), w: vec(0, 14, 3), g: 2, r: 2.4, cool: false, trail: 'fire', burns: 5, k0: 1.3, each(b) { b.v.x = o.vel.x * 0.3 + Math.cos(a0 + b.t * 9) * 26; b.v.z = o.vel.z * 0.3 + Math.sin(a0 + b.t * 9) * 26; b.v.y = 6 + Math.sin(b.t * 6) * 9; if (b.t > 1.3) { X.flower(b.p, vec(0, 4, 0), 110); X.pop(b.p, vec(0, 4, 0), 2.4); X.end(b); } } });
        play('horn', { volume: 0.2, rate: 2.8, pan: G.pan(p) });
      } else {
        burstCharge(o, V4.copy(dir).multiplyScalar(8));
        if (way === 'many') for (let i = 0; i < 7; i++) { const f = X.fling('bottle', p, vec(Math.cos(i * 0.9) * 24, 10 + R() * 10, Math.sin(i * 0.9) * 24), { k: 1.6, life: 5 }); X.trail(() => !f.over && f.p, { how: 'fire', sec: 0.9, k: 0.8 }); X.after(0.55 + 0.09 * i, () => { if (!f.over) { X.pop(f.p, f.v, 0.9); X.end(f); } }); }
      }
      for (const q of charges) if (q.userData.state === 'fly' && q.userData.pos.distanceTo(o.pos) < 34) { G.bonus('chain', 1); burstCharge(q.userData, vec(0, 6, 0)); }
      return;
    }
    if (t.kind === 'pin') return chute();
    if (t.kind === 'mole') {
      const p = t.pos.clone(), X = G.deaths, way = X.way('mole', MOLE, t);
      topple(t.m.userData, way === 'wheel' ? 9 : way === 'jump' ? 1 : 4);
      t.m.userData.how = way;
      if (way === 'jump') { t.m.userData.up = 21; X.jet(() => t.m.userData.state === 'fall' && t.m.userData.pos, vec(0, -1, 0), { sec: 1.0, k: 1.4 }); if (X.joke(0.35)) X.chute(p, vec(0, 12, 0), 3.4); }
      if (way === 'wheel') X.fling('wheel', p, V4.copy(t.m.userData.vel).multiplyScalar(-1.5).add(vec(0, 9, 5)), { k: 2.4, bounce: 0.5, heavy: 1.1, life: 13 });
      fx.burst(p, vec(0, 8, 6), { n: 100, speed: 38, size: 0.14, fire: 5, scale: 0.8, dark: 0 });
      fx.debris([0, 1, 2], 16, p, vec(0, 8, 6), 22, 1.0, 9);
      fx.flash(p.x, p.y, p.z, 90, [9, 4.4, 1.6]);
      play('burst', { volume: 0.7, rate: 1.2, delay: G.later(p) * 0.5, pan: G.pan(p) });
      return;
    }
    wakeHill();
  }
  function chute() {
    // the chute breaks off: its own earth buries the hind shoes, and it has to dig itself free
    D.chute = false;
    st.stall = 7;
    const p = tPin.pos.clone();
    boom(p, vec(0, 6, 10), 1.6);
    fx.dust(p.x, road.y, p.z, 14, 9, 1, EARTH);
    fx.debris([4, 4, 0], 30, p, vec(-6, 9, 4), 16, 1.8, 9);
    play('crash', { volume: 0.9, rate: 0.9, delay: G.later(p) * 0.5 });
    G.bonus('extra', 2);
  }
  /** a bullet on closed armour */
  function blocked(t, dir, p) {
    for (let i = 0; i < 14; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 30, R() * 24, (R() - 0.2) * 30, 0.5 + R() * 0.7, 0.09);
    fx.scrap(1, p.x, p.y, p.z, (R() - 0.5) * 10, 12, 10, 0.8, 6);
  }
  /** the hill hums when something hurts the machine: a hint of what is to come */
  function hum(k) {
    st.hum = Math.max(st.hum, k);
    play('disc', { volume: 0.10 * k, rate: 0.5, delay: 1.2 });
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; }, calm = () => !G.flight.fl.on && G.flight.fl.after < 0;
  function nextTube() {
    st.wait = -1.1;
    for (let i = 0; i < 3; i++) { st.next = (st.next + (FLIP ? 2 : 1)) % 3; if (!D.gone.has('tube' + st.next)) return; }
  }
  /** n charges, one after the other. first: seconds until the first one flies */
  function salvo(n, first) {
    st.salvo.length = 0;
    if (tubes()) for (let i = 0; i < n; i++) st.salvo.push(first + i * 4.5);
    st.wait = Math.min(st.wait, -0.8);
  }
  function story(dt) {
    st.t += dt;
    st.slow = damp(st.slow, st.phase === 'disc' && st.fallen < 0 ? 1 : 0, 3, dt);
    if (!S.play) return;
    const flow = dt * S.flow, ph = st.phase, far = sstep(START, REACH, D.s), hurt = st.harm / HARM;
    if (ph === 'stride') {
      if (st.t > 1.2) G.hint('stride');
      if (rams() < 3) G.hintDone('stride');
      if (st.t > 1.2) st.broke = 2;
      st.danger = far;
      if (D.s >= REACH - 3) return lose('temple');
      if (!rams() && calm()) {
        go('mortars');
        G.checkpoint(1);
        st.next = 2;
        nextTube();
        salvo(2, 1.6);
        play('horn', { volume: 0.5, rate: 0.75 });
        G.hint('arc');
      }
    } else if (ph === 'mortars') {
      if (S.hits > 4) G.hintDone('arc');
      st.danger = Math.max(far, hurt);
      if (D.s >= REACH - 3) return lose('temple');
      for (let i = st.salvo.length - 1; i >= 0; i--) if ((st.salvo[i] -= flow) <= 0) { st.salvo.splice(i, 1); const k = [0, 1, 2].filter((q) => !D.gone.has('tube' + q)); if (k.length) launch(k[st.shots % k.length]); }
      if (tubes()) {
        if (st.wait > 0.2 || !flying() && !st.salvo.length) st.wait += flow;   // it loads when the sky is empty: first defend, then attack
        if (st.wait > 0.2) G.hint('tube');
        if (st.wait >= OPEN) { launch(st.next); nextTube(); }
      } else if (!flying() && calm()) {
        go('moles');
        G.checkpoint(2);
        G.hintDone('arc'); G.hintDone('tube');
        G.hint('moles');
        sendMoles();
      }
    } else if (ph === 'moles') {
      const top = Math.min(DOWN, ...moles.map((m) => m.userData.state === 'climb' || m.userData.state === 'saw' ? m.userData.r : DOWN));
      st.danger = Math.max(hurt, 0.25 + 0.65 * (1 - (top - UP) / (DOWN - UP)));
      if (climbing() < moles.length) G.hintDone('moles');
      if (!climbing() && calm()) {
        go('disc');
        G.checkpoint(3);
        st.late = 0;
        play('horn', { volume: 0.65, rate: 0.6 });
        G.loop('heart', 0.8);
      }
    } else if (ph === 'disc') {
      if (st.t > 1.2) G.hint('disc');
      if (D.s >= REACH) st.late += flow;
      st.danger = clamp(0.35 + 0.65 * st.late / LAST, 0, 1);
      if (st.late > LAST) { G.stopLoop('heart', 1); lose('temple'); }
    }
  }
  function sendMoles() {
    for (const m of moles) Object.assign(m.userData, { state: 'wait', wait: 1.2 + m.userData.i * (FLIP ? 2.2 : 2.7), v: 0, turn: 0, hop: 0, heat: 1.2 });
    play('horn', { volume: 0.35, rate: 1.4 });
  }
  /** too late: it is through */
  function lose(why) {
    if (st.phase === 'lost') return;
    go('lost');
    const p = hill.world(V3.set(0, 170, -300), V4).clone();
    fx.dust(p.x, p.y, p.z, 8, 7, 1.2, STONE);
    fx.debris([3, 4, 3], 40, p, vec(-10, 12, 10), 26, 3.0, 9);
    play('collapse', { volume: 0.8, rate: 1.2 });
    play('horn', { volume: 0.6, rate: 0.7, delay: 0.6 });
    G.fail(why);
  }

  // ================================================================ the machine at work
  let drillLoud = 0;
  function machineStep(w) {
    const ph = st.phase, dead = st.fallen >= 0;
    D.shake = damp(D.shake, ph === 'disc' ? 2.4 : ph === 'attract' ? 0.2 : 1, 1.6, w);
    let want = 1;
    if (ph === 'attract') { want = 0.12; M.stand(); }
    else if (ph === 'burst') {
      // out of the wall
      D.s = Math.min(START, D.s + w * (D.s < -74 ? 40 : 34 * sstep(START + 6, START - 30, D.s) + 3));
      if (!st.broke && D.s > -86) { st.broke = 1; breakOut(); }
      if (D.s >= START) { go('stride'); D.phase = 0.92; }
    } else if (ph === 'stride' || ph === 'lost' && rams()) {
      if (st.stall > 0) { st.stall -= w; want = 0.3; if (R() < w * 9) fx.blow(D.H.p.x - 30, road.y + 3, D.H.p.z - 20, (R() - 0.5) * 8, 9, 6, 5, 6, 2.6, EARTH, { heat: -0.8, alpha: 0.85 }); }
      else if (M.stride(w)) step();
    } else if (ph === 'mortars' || ph === 'moles') {
      D.speed = st.stall > 0 ? 0.001 : ph === 'moles' ? 0.4 : 0.62; st.stall = Math.max(0, st.stall - w);
      if (M.stride(w)) step();
      for (let k = 0; k < 3; k++) D.lid[k] = damp(D.lid[k], ph === 'mortars' && k === st.next && st.wait > 1.2 && !D.gone.has('tube' + k) ? 1 : 0, 9, w);
      const k = st.next;
      if (ph === 'mortars' && st.wait > 0.2 && st.wait < 1.5 && R() < w * 14) { M.world(D.H, V3.copy(M.TUBES[k]).addScaledVector(M.TD, 13 * K), V4); fx.blow(V4.x, V4.y, V4.z, -8 + (R() - 0.5) * 6, 9 + R() * 6, -8 + (R() - 0.5) * 6, 0.8, 2.6, 0.8, STEAM, { heat: -0.6, alpha: 0.5, rise: 8 }); }
    } else if (ph === 'disc' && !dead) {
      // no rams, no mortars: it throws itself at the hill
      want = 1.7;
      D.e = damp(D.e, 0, 2, w);
      D.phase = (D.phase + w * 0.75) % 1;
      if (D.s < REACH) { D.s = Math.min(REACH, D.s + w * RUSH * sstep(0.2, 1.4, st.t)); if (R() < w * 8) step(0.4); }
      else drillIn(w);
    }
    D.turn = damp(D.turn, want, 1.5, w);
    D.spin -= w * D.turn * 1.9;
    if (!dead) M.stand();
    if (!dead && ph !== 'attract' && ph !== 'burst') {
      const eats = ph === 'disc' ? 0 : D.phase < 0.44 && st.stall <= 0 ? 1 : 0.12;
      if (eats > 0.2 || R() < 0.1) M.chew(w, eats);
      M.smoke(w, ph === 'disc' ? 1.5 : 0.7 + 0.3 * eats, ph !== 'disc');
      for (let k = 0; k < 3; k++) if (D.gone.has('ram' + k) && R() < w * 3.2) { M.world(D.H, M.RAMS[k], V3); fx.blow(V3.x, V3.y, V3.z, -9, 5, -5, 1.2, 2.4, 1.8, SMOKE, { heat: 0.8, rise: 5, alpha: 0.6 }); }
      for (let k = 0; k < 3; k++) if (D.gone.has('tube' + k) && R() < w * 3.2) { M.world(D.H, M.TUBES[k], V3); fx.blow(V3.x, V3.y, V3.z, -9, 7, -6, 1.6, 3.4, 2.2, SMOKE, { heat: 1.0, rise: 7, alpha: 0.7 }); }
    }
    if (!dead) { road.cut(D.s - 1.5); road.step(w, D.s); }
    drillLoud = damp(drillLoud, ph === 'attract' ? 0.12 : ph === 'burst' ? 1 : D.turn * 0.55, 3, w);
  }
  function step(k = 1) {
    // a pair of shoes comes down
    M.world(D.H, V3.set(26, 0, D.phase < 0.6 ? -54 : 14), V4);
    fx.dust(V4.x, road.y, V4.z, 5 * k, 3.4 * k, 1, EARTH);
    if (k === 1) play('stride', { volume: 0.55, rate: 0.92 + R() * 0.16, delay: G.later(V4) * 0.6, pan: G.pan(V4) });
    D.shake = Math.max(D.shake, 2.4 * k);
  }
  function breakOut() {
    const p = road.at(-76, 0, road.y + 32, V3).clone(), v = vec(road.dir.x * 26, 6, road.dir.z * 26);
    fx.debris([4, 4, 3, 4], 80, p, v, 40, 1.05, 10);
    fx.debris([4, 4], 8, p, v, 34, 4.0, 6);
    fx.dust(p.x - road.dir.x * 14, p.y - 14, p.z - road.dir.z * 14, 16, 10, 1, STONE);
    for (let i = 0; i < 26; i++) fx.blow(p.x + (R() - 0.5) * 44, p.y + (R() - 0.5) * 44, p.z + (R() - 0.5) * 30, v.x * R() * 1.3, (R() - 0.3) * 18, v.z * R() * 1.3 + 6, 7 + R() * 6, 10, 2.2 + R() * 1.6, STONE, { heat: -0.8, alpha: 0.9, drag: 0.9 });
    play('collapse', { volume: 0.7, rate: 1.35 });
    play('crash', { volume: 1, rate: 0.8 });
    place.startle(p.x, p.y, p.z);
    G.kick(3, 1);
  }
  const brow = vec();
  function drillIn(w) {
    // sparks and glowing stone where it bites
    M.world(D.F, V3.set(0, M.info.axis, -TIP - 6), brow);
    hill.uHot.value.set(brow.x, brow.y, brow.z, 36 + 18 * clamp(st.late / LAST, 0, 1));
    if ((st.spray = (st.spray || 0) - w) > 0) return;
    st.spray = 0.04;
    const a = R() * TAU, r = 8 + R() * 21;
    M.world(D.F, V3.set(Math.cos(a) * r, M.info.axis + Math.sin(a) * r, -TIP - 1), V4);
    for (let i = 0; i < 3; i++) fx.spark(V4.x, V4.y, V4.z, -road.dir.x * (10 + R() * 34) + (R() - 0.5) * 30, 6 + R() * 26, 6 + R() * 34, 0.8 + R() * 1.1, 0.14);
    if (R() < 0.5) fx.blow(V4.x, V4.y, V4.z, -8 + R() * 6, 6 + R() * 8, 8 + R() * 8, 4, 7, 2.8, STONE, { heat: 0.35, alpha: 0.85, drag: 0.9 });
    if (R() < 0.25) fx.scrap(3, V4.x, V4.y, V4.z, -10 * R(), 8 + R() * 14, 8 + R() * 16, 1 + R() * 1.6, 6);
  }

  // ================================================================ the hill answers
  const wk = { real: 0, t: 0, cut: -1, base: vec(), to: vec(), said: 0, grip: null, back: null, front: null, spit: null, q0: new THREE.Quaternion(), run: 0, look: vec(), tear: 0 }, look = vec(), FACE = hill.world(vec(0, 172, -268), vec());
  // every moment of the film, in seconds of the world after the disc was struck
  const T = { ring: 0, stop: 1.3, glow: 2.2, crack: 3.5, eyes: 4.9, see: 6.1, flee: 6.5, rise: 7.0, high: 10.6, strike: 11.4, bite: 11.95, lift: 13.6, chew: 14.2, spit: 16.4, down: 18.0, rest: 22.5 };
  // the head: [time, x, y, z (metres from where it sleeps), yaw, pitch, roll, mouth]
  const HEAD = [
    [0, 0, 0, 0, 0, 0, 0, 0], [T.rise, 0, 0, 0, 0, 0, 0, 0], [8.6, 0, 34, -8, 0, 0.10, 0.03, 0.02], [T.high, 14, 92, -16, -0.10, -0.50, -0.04, 0.30], [T.strike, 16, 98, -4, -0.14, -0.62, -0.05, 0.66], [T.bite - 0.10, 34, 18, -62, -0.24, -0.46, 0.02, 0.62], [T.bite, 34, 14, -64, -0.24, -0.44, 0.03, 0.16],
    [12.7, 33, 17, -60, -0.22, -0.34, 0.08, 0.20], [T.lift, 8, 74, -30, 0.18, 0.06, 0.10, 0.22], [T.chew, 6, 80, -28, 0.20, 0.10, -0.06, 0.30], [14.7, 6, 78, -28, 0.22, 0.08, 0.05, 0.10], [15.2, 5, 80, -28, 0.26, 0.10, -0.05, 0.28], [15.7, 4, 78, -28, 0.30, 0.08, 0.02, 0.06], [T.spit - 0.25, 2, 86, -20, 0.50, 0.22, 0, 0.10], [T.spit, -4, 80, -40, 0.62, 0.10, 0, 0.62], [17.0, -2, 78, -34, 0.60, 0.04, 0, 0.30], [T.down, 0, 70, -22, 0.55, -0.02, 0, 0.04], [20.4, 0, 24, -10, 0.24, 0.0, 0, 0], [T.rest, 0, 0, 0, 0, 0, 0, 0], [60, 0, 0, 0, 0, 0, 0, 0]
  ];
  const LIDS = [[0, 0, 0], [T.crack, 0, 0], [T.crack + 0.5, 0.20, 0.03], [T.eyes - 0.2, 0.24, 0.04], [T.eyes + 0.8, 1.30, 0.46], [T.strike, 1.10, 0.40], [T.bite, 0.55, 0.30], [T.lift, 1.20, 0.42], [T.down + 0.5, 1.15, 0.42], [18.9, 0.05, 0.02], [19.2, 1.1, 0.40], [21.6, 0.9, 0.30], [23.6, 0.30, 0.05], [26, 0.16, 0.02], [60, 0.16, 0.02]];
  const BODY_ = [[0, 0], [T.rise - 0.4, 0], [9.2, 0.09], [T.strike, 0.10], [T.bite, 0.062], [T.lift, 0.085], [T.down, 0.075], [T.rest, 0], [60, 0]];
  const biteAt = vec(20, 172, -334);   // where the machine is caught, in the space of the hill
  function wakeHill() {
    S.cam = 'film';
    S.play = false;
    go('wake');
    G.finish();
    st.fallen = 0;
    Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0, grip: null, back: null, front: null, spit: null, run: 0, tear: 0, ring: 0, leap: 0, s0: D.s });
    wk.base.copy(cam.position);
    wk.to.copy(tDisc.pos);
    G.stopLoop('heart', 0.4);
    hill.strike(1.4);
    hill.uGoldAt.value.set(FACE.x, FACE.y, FACE.z, 0);
    fx.shock(wk.to, 0.04);
    fx.flash(wk.to.x, wk.to.y, wk.to.z, 150, [10, 6.4, 2.0], 0.4);
    for (let i = 0; i < 70; i++) { const a = R() * TAU, s = 14 + R() * 34; fx.spark(wk.to.x, wk.to.y, wk.to.z, Math.cos(a) * s, R() * 34 - 6, Math.sin(a) * s, 0.9 + R() * 1.3, 0.12); }
    play('disc', { volume: 1, rate: 1 });
    play('disc', { volume: 0.6, rate: 0.5, delay: 0.1 });
    waters.ring(wk.to.x, wk.to.z, 0.8, 62);
  }
  const rate = (r) => r < 0.7 ? lerp(0.12, 0.34, r / 0.7) : r < 1.4 ? lerp(0.34, 1, sstep(0.7, 1.4, r)) : wk.t > T.bite - 0.05 && wk.t < T.bite + 0.22 ? 0.22 : wk.t < 3 || wk.t > T.bite ? 1 : 1.22;
  const LEAPS = [[1.8, 3.15], [6.1, 7.7], [10.1, 10.7], [12.62, 15.0]];   // moments of the world that lie between two pictures and are not told: from, to
  function leap(to) { while (wk.t < to - 1e-3) { const w = Math.min(1 / 30, to - wk.t); wk.t += w; pose(wk.t); machineFilm(wk.t, w); } }
  const cue = (n, t, f) => { if (wk.said === n && wk.t >= t) { wk.said++; f(); } };
  function film(dt) {
    const r = wk.real += dt, w = dt * rate(r);
    if (wk.leap < LEAPS.length && wk.t >= LEAPS[wk.leap][0]) leap(LEAPS[wk.leap++][1]);
    const t = wk.t += w;
    st.fallen = t;
    // the note runs through the leaves
    jungle.uRing.value.set(wk.to.x, wk.to.z, 78 * t, t < 9 ? 0.32 * Math.exp(-t * 0.22) : 0);
    hill.uGoldAt.value.w = Math.max(0, (t - T.glow) * 46);
    pose(t);
    machineFilm(t, w);
    let n = 0;
    cue(n++, 0.7, () => { place.startle(20, 210, -700); play('eagle', { volume: 0.4, rate: 1.3, delay: 0.4 }); });
    cue(n++, T.stop, () => { play('groan', { volume: 0.5, rate: 1.3 }); });
    cue(n++, T.glow, () => { hill.wake(); play('wake', { volume: 1 }); });
    cue(n++, T.crack, () => { crumble(1); G.kick(0.8, 0.2); });
    cue(n++, T.eyes, () => { crumble(2); play('disc', { volume: 0.30, rate: 0.36 }); fx.flash(FACE.x, FACE.y + 20, FACE.z, 120, [5, 3, 0.8]); for (const o of hill.riders) if (o.b === hill.HEAD && o.kind > 5) o.off = true; });
    cue(n++, T.flee, () => { play('horn', { volume: 0.55, rate: 1.5 }); play('horn', { volume: 0.45, rate: 1.62, delay: 0.5 }); });
    cue(n++, T.rise, () => { play('collapse', { volume: 0.8, rate: 0.85 }); G.kick(1.6, 0.5); });
    cue(n++, 7.8, () => { const p = hill.world(V3.set(-120, 0, -150), V4); waters.splash(p.x, p.z, 0.55); play('wave', { volume: 0.7, rate: 1.1 }); });
    cue(n++, T.strike + 0.1, () => { play('flight', { volume: 0.35, rate: 1.7 }); });
    cue(n++, T.bite - 0.04, bite);
    cue(n++, 12.6, () => { tearOff(); });
    cue(n++, 14.7, () => crunch(1));
    cue(n++, 15.7, () => crunch(1.4));
    cue(n++, T.spit, spit);
    cue(n++, 17.0, () => smokeRing());
    cue(n++, T.rest - 0.4, () => { G.kick(1.4, 0.4); play('crash', { volume: 0.6, rate: 0.55 }); const p = hill.world(V3.set(-60, 130, -230), V4); fx.dust(p.x, p.y, p.z, 7, 5, 1, SILT); waters.ring(p.x, p.z + 40, 0.7, 40); });
    shed(t, w);
    filmCam(r, t, dt);
    if (t > 16.6) {
      S.cam = 'quiet';
      go('quiet');
      qt.t = 0;
      S.kick = S.kickV = 0;
    }
  }
  /** everything the hill does at time t */
  function pose(t) {
    const h = (c) => track(HEAD, t, c), awake = sstep(T.glow, T.eyes, t) * (1 - 0.94 * sstep(20, 27, t)), flicker = 1 + 0.10 * Math.sin(t * 9) * sstep(8, 5, t), tilt = track(BODY_, t);
    const seen = V3.copy(D.H.p).applyMatrix4(hill.back), at = sstep(T.see, T.see + 0.5, t) * (1 - sstep(T.lift, T.lift + 0.8, t)), you = sstep(T.down - 1.2, T.down, t) * (1 - sstep(21, 23, t));
    hill.set({
      tilt, rise: tilt * 150, hx: h(1), hy: h(2), hz: h(3), yaw: h(4), pitch: h(5), roll: h(6), mouth: h(7), up: track(LIDS, t), low: track(LIDS, t, 2),
      gx: -0.46 * at * 0.6 + 0.10 * Math.sin(t * 1.7) * at + 0.25 * you, gy: -0.16 * at + 0.10 * you, pupil: lerp(lerp(0.95, 0.12, sstep(T.eyes + 0.5, T.see + 0.2, t)), 0.55, sstep(T.lift, T.down, t)), eye: awake * flicker, glow: awake * (0.75 + 0.35 * sstep(T.rise, T.high, t)),
    });
  }
  /** earth and leaves that fall from it. k: how much */
  function crumble(k) {
    for (const s of [0, 1]) {
      hill.eyeAt(s, A1);
      for (let i = 0; i < 14 * k; i++) {
        const x = A1.x + (R() - 0.5) * 34, y = A1.y + 13 + R() * 8, z = A1.z + (R() - 0.5) * 30;
        if (i % 3 === 0) fx.blow(x, y, z, (R() - 0.7) * 6, -5 - R() * 7, (R() - 0.4) * 7, 1.4 + R() * 1.4, 2.4, 1.6 + R() * 0.8, R() < 0.4 ? LEAVES : SILT, { heat: -0.8, alpha: 0.7, fall: 9, drag: 0.5 });
        fx.scrap(i % 3 ? 4 : 3, x, y, z, (R() - 0.6) * 7, -1, (R() - 0.4) * 8, 0.5 + R() * 1.0, 6);
      }
    }
    fx.dust(FACE.x, FACE.y - 24, FACE.z, 8 * k, 6, 1, SILT);
  }
  /** water, earth and leaves that run off while it moves */
  function shed(t, w) {
    if (t < T.crack || t > T.rest + 1 || (wk.tear -= w) > 0) return;
    const big = sstep(T.rise, T.rise + 0.6, t) * (1 - sstep(14, 21, t));
    wk.tear = lerp(0.16, 0.030, big);
    const b = R() < 0.45 ? hill.HEAD : 2 + Math.floor(R() * 4), a = Math.PI * (0.2 + R() * 1.6), r = b === hill.HEAD ? 40 : 46;
    hill.at(b, V3.set(Math.cos(a) * r, Math.sin(a) * r * 0.7, -R() * (b === hill.HEAD ? 100 : 36)), A1);
    const wet = R() < 0.55 && big > 0.3;
    fx.blow(A1.x, A1.y, A1.z, (R() - 0.5) * 5, -5 - R() * 6, (R() - 0.3) * 7, 3 + R() * 3.4, 5, 2.6 + R(), wet ? SPRAY : R() < 0.4 ? LEAVES : SILT, { heat: -0.75, alpha: 0.7, fall: 9, drag: 0.5 });
    if (wet) for (let i = 0; i < 3; i++) fx.spark(A1.x, A1.y, A1.z, (R() - 0.5) * 8, -4, (R() - 0.5) * 8, 1.6 + R(), 0.35, 2);
    else if (R() < 0.6) fx.scrap(R() < 0.5 ? 3 : 4, A1.x, A1.y, A1.z, (R() - 0.5) * 8, -2, (R() - 0.2) * 9, 0.6 + R() * 0.9, 7);
    if (big > 0.5 && R() < 0.3) { hill.at(1, V3.set(-128 + R() * 20, 52, -160 + R() * 120), A1); fx.blow(A1.x, A1.y, A1.z, -2, -8, 5, 6, 8, 3.4, SPRAY, { heat: -0.7, alpha: 0.75, fall: 10 }); }
  }
  // ---------------------------------------------------------------- the machine: it stops, sees, flees, is caught, comes apart
  const FRONT_BITS = ['shield', 'drill', 'shoeFR', 'shoeFL'], gripP = vec(), gripQ = new THREE.Quaternion(), CATCH = vec(0, 32, 11);
  function machineFilm(t, w) {
    if (!wk.grip) {
      // before the bite: on the road
      const flee = sstep(T.flee, T.flee + 1.2, t);
      D.turn = damp(D.turn, t < T.stop ? 1.4 : t < T.flee ? 0.05 : -2.2, 3, w);
      D.spin -= w * D.turn * 1.9;
      hill.uHot.value.w = Math.max(0, hill.uHot.value.w - w * 14);
      wk.run = damp(wk.run, flee * 11, 1.6, w);
      D.s -= wk.run * w;
      D.phase = (D.phase + w * (0.1 + wk.run * 0.12)) % 1;
      D.shake = 1 + flee * 3;
      M.stand();
      if (flee > 0.2 && R() < w * 16) { M.world(D.H, V3.set((R() - 0.5) * 60, 2, 26 + R() * 28), A1); fx.blow(A1.x, A1.y, A1.z, road.dir.x * 14, 5, road.dir.z * 14, 4, 7, 2.4, EARTH, { heat: -0.8, alpha: 0.85, drag: 1 }); }
      if (t < T.high - 1.6) M.smoke(w, 1 + flee, false);   // later the camera looks over its back
      return;
    }
    // in the beak: the hull hangs across the mouth
    hill.at(hill.HEAD, wk.hold, A1);
    Q1.copy(hillQ(hill.HEAD)).multiply(wk.turn);
    const limp = sstep(T.bite, T.bite + 0.8, t);
    gripQ.copy(Q1);
    gripP.copy(A1).sub(V3.copy(CATCH).applyQuaternion(gripQ));
    D.held = true;
    D.H.p.copy(gripP); D.H.q.copy(gripQ);
    M.groups.hull = D.H;
    // the front half hangs from the lower lip and swings, until it is torn off; the hind half falls when it is lifted
    if (!wk.front) {
      wk.swing = (wk.swing || 0) + (-(wk.dang || 0) * 7 - (wk.swing || 0) * 0.9) * w + limp * Math.sin(t * 5) * w * 0.8;
      wk.dang = (wk.dang || 0) + wk.swing * w;
      const g = M.groups.front;
      g.q.copy(gripQ).multiply(Q2.setFromAxisAngle(V3.set(1, 0, 0), -limp * 0.42 - wk.dang * 0.5));
      V4.set(0, 8, -19);
      g.p.copy(V4).applyQuaternion(gripQ).add(gripP).sub(V3.copy(V4).applyQuaternion(g.q));
    }
    M.groups.drill = wk.spit ? wk.spit.g : M.groups.front;
    if (wk.front) fallPart(wk.front, w);
    if (wk.back) fallPart(wk.back, w);
    if (wk.spit) spitStep(w);
    M.stand();
    if (R() < w * 20 && t < 17) { A1.copy(gripP).add(V3.copy(CATCH).applyQuaternion(gripQ)); fx.blow(A1.x + (R() - 0.5) * 30, A1.y, A1.z + (R() - 0.5) * 20, (R() - 0.5) * 8, 8, 4, 3, 7, 3.4, SMOKE, { heat: 1.1, rise: 8, alpha: 0.95 }); }
  }
  const hillQ = (b) => Q2.setFromRotationMatrix(hill.root).multiply(hill.Q[b]);
  /** a torn off part flies in an arc into the lake and goes down. b: { g: group, p, v, q, w, mid } */
  function fallPart(b, w) {
    if (!b.wet) {
      b.v.y -= 9.81 * w;
      b.p.addScaledVector(b.v, w);
      const s = b.w.length();
      b.q.premultiply(Q1.setFromAxisAngle(V3.copy(b.w).divideScalar(s), s * w));
      if ((b.smoke = (b.smoke || 0) - w) < 0) { b.smoke = 0.07; fx.blow(b.p.x, b.p.y, b.p.z, b.v.x * 0.3, b.v.y * 0.3 + 2, b.v.z * 0.3, 5, 6, 3.2, SMOKE, { heat: 0.8, rise: 4, alpha: 0.9 }); }
      if (b.p.y < 4) {
        b.wet = true;
        waters.splash(b.p.x, b.p.z, b.size);
        waters.column(b.p.x, b.p.z, b.size * 0.8);
        G.thud('crash', b.p, 0.9, 0.7);
        play('wave', { volume: 0.5, rate: 1.4 });
        G.kick(1.4, 0.4);
      }
    } else if (b.p.y > -60) { b.p.y -= w * 9; b.q.premultiply(Q1.setFromAxisAngle(V3.set(1, 0, 0), w * 0.16)); }
    b.g.q.copy(b.q);
    b.g.p.copy(b.p).sub(V3.copy(b.mid).applyQuaternion(b.q));
  }
  /** a part of group g lets go; it will come down at `to` after `secs` seconds */
  const loose = (mid, g, to, secs, w, size) => { const p = mid.clone().applyQuaternion(g.q).add(g.p), v = to.clone().sub(p).divideScalar(secs); v.y += 4.905 * secs; return { g: { p: g.p.clone(), q: g.q.clone() }, mid, p, v, q: g.q.clone(), w, size, wet: false }; };
  function bite() {
    // where the hull lies in the space of the head at this moment, so that it goes with the head from now on
    M.world(D.H, CATCH, A1);
    const b = hill.HEAD;
    wk.hold = A1.clone().applyMatrix4(hill.back).sub(hill.P[b]).applyQuaternion(Q1.copy(hill.Q[b]).invert());
    wk.hold.lerp(V3.set(4, -26, -92), 0.75);
    wk.turn = hillQ(b).clone().invert().multiply(D.H.q);
    wk.grip = true;
    wk.dang = wk.swing = 0;
    M.groups.front = { p: D.F.p.clone(), q: D.F.q.clone() };
    M.groups.tail = M.groups.back = D.H;
    crunch(2.2);
    fx.shock(A1, 0.035);
    fx.dust(A1.x, road.y, A1.z, 20, 12, 1, EARTH);
    fx.debris([4, 0, 1, 2], 60, A1, vec(0, 16, 10), 34, 2.8, 9);
    play('crunch', { volume: 1, rate: 0.9 });
    play('burst', { volume: 0.9, rate: 0.6, delay: 0.1 });
    G.kick(6, 2);
    place.startle(A1.x, A1.y, A1.z);
  }
  function crunch(k) {
    M.world(D.H, CATCH, A1);
    fx.burst(A1, vec(0, 8, 10), { n: 110, speed: 46, size: 0.17, fire: 12 * k, scale: 1.6 * k, dark: 6 });
    fx.debris([0, 1, 2], 18 * k, A1, vec(0, 6, 12), 24, 1.7, 9);
    fx.flash(A1.x, A1.y, A1.z, 120 * k, [12, 5.6, 1.8], k > 2 ? 0.3 : 0);
    if (k < 2) { play('crunch', { volume: 0.8, rate: 1.05 + R() * 0.15 }); G.kick(1.6, (R() - 0.5) * 2); }
    // fire shows between the lips, smoke comes out of the nose
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { hill.at(hill.HEAD, V3.set(s * 9, 6, -132), A1); hill.at(hill.HEAD, V3.set(s * 26, -14, -190), B1); B1.sub(A1).normalize(); fx.blow(A1.x, A1.y, A1.z, B1.x * (12 + i * 5), B1.y * (12 + i * 5) + 3, B1.z * (12 + i * 5), 2.4, 7, 2.6, SMOKE, { heat: 0.8, rise: 5, alpha: 0.9, drag: 1.1 }); }
  }
  function tearOff() {
    // the hind half breaks off and rolls down the ridge into the lake
    const g = D.H;
    wk.back = loose(vec(0, 30, 46), g, vec(-34, 0, -510), 4.4, vec(0.5, 0.25, -0.6), 0.75);
    M.groups.tail = M.groups.back = wk.back.g;
    M.world(g, V3.set(0, 31, 16), A1);
    fx.burst(A1, vec(0, 6, 12), { n: 90, speed: 44, fire: 14, scale: 3.0, dark: 9 });
    play('groan', { volume: 0.9, rate: 1.1 });
  }
  function spit() {
    // the drill is the last thing it does not like
    const g = M.groups.front, p = hill.at(hill.HEAD, V3.set(0, -26, -128), A1).clone();
    wk.spit = { g: { p: vec(), q: new THREE.Quaternion() }, p, v: vec(), a: 0, skip: 0, wet: false, q: new THREE.Quaternion() };
    // onto the meadow before its own chin, where it stands in the last picture
    const to = vec(-90, 0, -642), fly = 1.7;
    to.y = (wk.spit.low = place.ground(to.x, to.z) + 17) + 3;
    wk.spit.v.copy(to).sub(p).divideScalar(fly);
    wk.spit.v.y += 4.905 * fly;
    wk.front = loose(vec(0, 31, -49), g, vec(52, 0, -532), 4.0, vec(-0.7, 0.4, 0.6), 0.55);
    M.groups.front = wk.front.g;
    D.gone.add('hullA'); for (const n of ['ram0', 'ram1', 'ram2', 'rams', 'tube0', 'tube1', 'tube2']) D.gone.add(n);
    for (let i = 0; i < 16; i++) fx.blow(p.x, p.y, p.z, wk.spit.v.x * (0.3 + R() * 0.6), 6 + R() * 12, wk.spit.v.z * (0.3 + R() * 0.6), 3, 9, 2.6, i % 3 ? SMOKE : SPRAY, { heat: i % 3 ? 1.2 : -0.6, rise: 4, alpha: 0.9 });
    play('crunch', { volume: 0.7, rate: 1.5 });
    play('burst', { volume: 0.6, rate: 1.1 });
  }
  function spitStep(w) {
    const o = wk.spit;
    if (!o.wet) {
      o.v.y -= 9.81 * w;
      o.p.addScaledVector(o.v, w);
      o.a += w * 6.5;
      if (R() < w * 26) fx.blow(o.p.x, o.p.y, o.p.z, o.v.x * 0.2, 2, o.v.z * 0.2, 3, 3, 2.4, SMOKE, { heat: 0.6, alpha: 0.7 });
      if (o.p.y < o.low && o.v.y < 0) {
        if (o.skip++ < 1) { o.v.y *= -0.42; o.v.x *= 0.12; o.v.z *= 0.12; fx.dust(o.p.x, o.low - 14, o.p.z, 8, 5, 1, EARTH); fx.debris([4, 3, 4], 30, V3.copy(o.p).setY(o.low - 14).clone(), vec(0, 14, 6), 22, 1.6, 9); play('crash', { volume: 0.8, rate: 0.6 }); G.kick(2, 0.5); }   // it jumps once
        else { o.wet = true; fx.dust(o.p.x, o.low - 14, o.p.z, 7, 4.5, 1, EARTH); play('crash', { volume: 0.7, rate: 0.75 }); G.kick(1.6, -0.6); o.v.set(0, 0, 0); }
      }
    } else {
      // it settles upright in the soft ground, like a monument
      o.p.y = damp(o.p.y, o.low - 6, 1.1, w);
      o.a = damp(o.a, Math.ceil(o.a / TAU) * TAU, 1.5, w);
    }
    Q1.setFromEuler(E3.set(o.wet ? damp(0.2, 0.14, 1, w) : 0.5 + Math.sin(o.a * 0.4) * 0.3, o.wet ? 2.55 : 0.35 + o.a * 0.35, 0, 'YXZ'));   // its face towards the last picture
    o.q.slerp(Q1, 1 - Math.exp(-(o.wet ? 1.6 : 9) * w));
    o.g.q.copy(o.q).multiply(Q2.setFromAxisAngle(V3.set(0, 0, 1), o.a));
    o.g.p.copy(o.p).sub(V3.set(0, M.info.axis, -TIP + 4).applyQuaternion(o.g.q));
  }
  function smokeRing() {
    // satisfied
    hill.at(hill.HEAD, V3.set(0, -20, -132), A1); hill.at(hill.HEAD, V3.set(0, -14, -160), B1); B1.sub(A1).normalize();
    const s = vec().crossVectors(B1, YUP).normalize(), u = vec().crossVectors(s, B1);
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, c = Math.cos(a), z = Math.sin(a); fx.blow(A1.x + (s.x * c + u.x * z) * 7, A1.y + (s.y * c + u.y * z) * 7, A1.z + (s.z * c + u.z * z) * 7, B1.x * 15 + (s.x * c + u.x * z) * 6, B1.y * 15 + (s.y * c + u.y * z) * 6 + 2, B1.z * 15 + (s.z * c + u.z * z) * 6, 3.0, 2.6, 5.0, SMOKE, { alpha: 0.85, drag: 0.12, rise: 0.8 }); }
    play('breath', { volume: 0.6, rate: 0.5 });
  }

  // ================================================================ the cameras of the film
  function filmCam(r, t, dt) {
    const P = cam.position, tall = core.view.tall;
    let fov = 50, shake = 0.05, n = 0;
    if (t < T.crack - 0.4) {
      // from the disc back over the lake, while its note runs through the trees
      const e = sstep(0, T.crack - 0.4, t);
      P.copy(wk.base).lerp(V3.set(tall ? -90 : -150, 372, tall ? -470 : -480), sstep(0, 1, Math.min(1, e * 1.3)));
      look.copy(wk.to).lerp(V3.set(tall ? 4 : -60, tall ? 222 : 214, -735), sstep(0.25, 1, e));
      fov = lerp(48, tall ? 62 : 54, e);
      shake = r < 0.3 ? 0.5 : 0.04;
    } else if (t < T.rise + 0.5) {
      // beside the beak: the machine comes in from the left, the wall it drills into has an eye, and the eye is as big as a house
      n = 1;
      const e = (t - T.crack + 0.4) / (T.rise + 0.9 - T.crack), push = sstep(0, 1, e);
      hill.world(V3.set((tall ? -176 : -112) + 12 * push, (tall ? 200 : 184) - 4 * push, (tall ? -462 : -396) + 20 * push), P);
      hill.world(V3.set(tall ? -20 : 0, (tall ? 180 : 172) + 6 * push, tall ? -308 : -304), look);
      fov = tall ? 58 - 4 * push : 50 - 5 * push;
      shake = 0.05 + 0.10 * sstep(T.eyes, T.eyes + 0.4, t);
    } else if (t > T.high - 0.5 && t < T.bite + 0.75) {
      // over the back of the machine: it runs away towards us, and the head comes down on it
      n = 3;
      const b = sstep(T.strike, T.bite, t);
      M.world(D.H, V3.set(tall ? -14 : -50, tall ? 134 : 110, tall ? 118 : 106), A1);
      P.copy(wk.cut === 3 ? P.lerp(A1, 0.02) : A1);
      hill.at(hill.HEAD, V3.set(0, -8, -80), A1);
      look.lerp(V3.set(A1.x, lerp(A1.y, 196, 0.35), A1.z), wk.cut === 3 ? 1 - Math.exp(-6 * dt) : 1);
      fov = (tall ? 62 : 50) - 5 * b;
      shake = 0.08 + 1.1 * Math.exp(-(((t - T.bite - 0.1) / 0.25) ** 2));
    } else if (t < T.lift + 0.4) {
      // from the lake: it gets up, and later it lifts what it has caught
      n = t < T.strike ? 2 : 4;
      const e = sstep(T.rise + 0.5, T.strike, t);
      if (n === 2) P.set(tall ? -150 : -186, (tall ? 104 : 98) - 10 * e, tall ? -416 : -444);
      else P.set(tall ? -206 : -214, 132, tall ? -470 : -500);
      hill.at(hill.HEAD, V3.set(0, 0, -70), A1);
      look.lerp(V3.set(-130, 206, -705).lerp(A1, n === 2 ? 0.55 : 0.8), wk.cut === n ? 1 - Math.exp(-5 * dt) : 1);
      fov = n === 2 ? (tall ? 62 : 43) : tall ? 62 : 50;
      shake = 0.10;
    } else {
      // close to its head: it chews, it spits, and then it looks at you
      n = 5;
      const e = sstep(T.lift + 0.5, T.down, t), k = sstep(T.down, 20.2, t);
      P.set((tall ? -236 : -262) + 18 * e - 20 * k, 226 - 6 * e - 30 * k, (tall ? -512 : -540) - 8 * e + 26 * k);
      hill.at(hill.HEAD, V3.set(0, 6, -60), A1);
      look.lerp(A1.lerp(wk.spit && !wk.spit.wet && t < 17.6 ? wk.spit.p : A1, 0.38), wk.cut === 5 ? 1 - Math.exp(-4 * dt) : 1);
      fov = (tall ? 60 : 46);
      shake = 0.06;
    }
    if (n !== wk.cut) { wk.cut = n; S.kick = S.kickV = 0; jungle.again(); }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.25;
    cam.up.set(G.reduced ? 0 : Math.sin(S.t * 0.5) * 0.015, 1, 0);
    cam.lookAt(look);
    cam.fov = fov;
  }
  // after it: the hill lies down again. Mist closes over the lake, birds come back
  const qt = { t: 0 };
  function quiet(dt) {
    const t = qt.t += dt, tall = core.view.tall;
    wk.t += dt;
    st.fallen = wk.t;
    pose(wk.t);
    machineFilm(wk.t, dt);
    shed(wk.t, dt);
    if (wk.said === 14 && wk.t > 17.0) { wk.said++; smokeRing(); }
    if (wk.said === 15 && wk.t > T.rest - 0.4) { wk.said++; G.kick(1.4, 0.4); play('crash', { volume: 0.6, rate: 0.55 }); const p = hill.world(V3.set(-60, 130, -230), V4); fx.dust(p.x, p.y, p.z, 7, 5, 1, SILT); waters.ring(p.x, p.z + 40, 0.7, 40); }
    if (wk.t > T.rest + 0.6 && hill.awake) hill.settle();
    const e = sstep(0, 11, t), b = Math.sin(t * 0.10) * sstep(6, 16, t);
    if (tall) cam.position.set(-256 + 40 * e + b * 4, 196 - 54 * e, -486 + 96 * e);
    else cam.position.set(-282 + 50 * e + b * 6, 196 - 66 * e, -514 + 96 * e);
    look.lerp(V3.set(tall ? -96 : -40, lerp(222, 178, e), -720), 1 - Math.exp(-1.6 * dt));
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = tall ? 60 : 47;
    if (t > 1.6) G.end();
  }

  // ================================================================ the last ride: over the lake, past the machine, up the stair into the gold
  const LONG = {
    film: true, slow: 0.05, arc: 9, side: 1.2, rate: 0.72, aim: (out) => hill.discAt(out),
    keys: (d) => [[0, 40], [0.85, 45], [1.35, 80], [1.9, 230], [2.4, 262], [3.0, 280], [3.5, d - 230], [4.0, d - 110], [4.5, d - 52], [5.3, d - 34], [6.2, d - 1]],
    cams: [[0, -2.5, 0.30, 1.9, 40], [0.8, -2.7, 0.55, 0.7, 42], [1.4, -1.0, 0.62, -4.6, 66], [2.4, 1.0, -0.2, -4.8, 58], [3.0, 1.2, 0.0, -4.8, 58], [3.5, 0.4, 0.8, -OPEN, 70], [4.4, -0.9, 0.7, -4.8, 64], [5.3, -1.6, 0.8, -9, 52], [6.2, -3.4, 2.2, -27, 56]],
    events: [[2.0, () => { place.startle(-20, 260, -470); }]]
  };

  // ================================================================ before the game: it waits at the mouth of its tunnel, and the hill sleeps in the mist
  const at = vec();
  function attract(dt) {
    st.attract += dt;
    const t = st.attract, sway = Math.sin(t * 0.055), rise = Math.sin(t * 0.043 + 1);
    if (core.view.tall) {
      cam.position.set(-70 + sway * 26, 388 + rise * 10, -196 + Math.cos(t * 0.037) * 16);
      at.set(-46, 228, -760);
      cam.fov = 56;
    } else {
      cam.position.set(-120 + sway * 36, 372 + rise * 12, -262 + Math.cos(t * 0.037) * 22);
      at.set(-34, 232, -770);
      cam.fov = 46;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    G.aside();
  }

  return {
    id: 'c7', own, targets, st, D, M, wk, charges, light: 'morning', help: 1.15, windMarks: 0, pause: 0.7, bells, T, HEAD,
    get cut() { return { n: wk.cut, seconds: wk.real }; },
    get danger() { return st.danger; },
    get stage() { return st.phase === 'burst' ? 'stride' : st.phase; },
    count(s) {
      const p = st.phase;
      s.targets = p === 'disc' || st.fallen >= 0 ? 1 : p === 'moles' ? moles.length : 3;
      s.targetsLeft = st.fallen >= 0 ? 0 : p === 'disc' ? 1 : p === 'moles' ? climbing() : p === 'mortars' ? tubes() : rams();
    },
    wind: (w) => 1.6 + Math.sin(w * 0.21) * 1.1, slowmo: () => lerp(1, 0.45, st.slow), pulse: (t) => st.phase === 'disc' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, blocked, story, aimTargets,
    ride: (t) => t.kind === 'disc' ? LONG : t.kind === 'ram' && rams() === 1 || t.kind === 'mortar' && tubes() === 1 || t.kind === 'mole' && climbing() === 1 ? SHORT : null,
    move(w) {
      if (st.fallen < 0) machineStep(w);
      chargesStep(w);
      molesStep(w);
      st.hum = damp(st.hum, 0, 0.7, w);
      if (st.fallen < 0) hill.uGoldAt.value.w = st.hum > 0.02 ? 90 : 0;
      if (st.fallen < 0 && Math.abs(hill.pose.glow - st.hum * 0.35) > 0.004) hill.set({ glow: st.hum * 0.35 });
      for (const b of bells) b.step(w);
    },
    begin(n) {
      Object.assign(st, { phase: ['burst', 'mortars', 'moles', 'disc'][n], t: 0, danger: 0, slow: 0, harm: n ? st.keepHarm || 0 : 0, next: 2, wait: -1.1, late: 0, fallen: -1, stall: 0, hum: 0, broke: 0, shots: 0 });
      st.salvo.length = 0;
      hill.reset();
      waters.reset();
      jungle.uRing.value.w = 0;
      M.reset(n === 0 ? INSIDE : n === 1 ? st.keepS1 || 84 : st['keepS' + n] || 84 + 20 * n);
      if (n) { for (let k = 0; k < 3; k++) D.gone.add('ram' + k); D.period = 11.2; D.reach = 0.45; D.droop = 0.05; }
      if (n > 1) for (let k = 0; k < 3; k++) D.gone.add('tube' + k);
      if (n === 1) { nextTube(); salvo(2, 2.4); }
      for (const m of moles) m.userData.state = 'gone';
      if (n === 2) sendMoles();
      if (n === 3) G.loop('heart', 0.8);
      D.chute = n ? st.keepChute ?? true : true;
      for (const m of charges) m.userData.state = 'gone';
      for (const b of bells) b.reset(n > 0);
      road.cut(D.s - 1.5, true);
      M.stand();
      wk.grip = wk.back = wk.front = wk.spit = null;
      wk.said = 0;
    },
    remember(n) { st['keepS' + n] = D.s; st.keepChute = D.chute; st.keepHarm = Math.min(st.harm, 2); },
    frame() {
      const t = S.focus, tall = core.view.tall;
      if (st.phase === 'disc') return { y: (tall ? -3.5 : -4) * RAD, p: -15 * RAD };
      if (t && t.kind === 'charge') return { y: lerp(t.ay, -6 * RAD, 0.4), p: lerp(t.ap, -14 * RAD, 0.5) };
      if (st.phase === 'moles') return { y: (tall ? 5 : 7) * RAD, p: -20 * RAD };
      const y = G.gun.yawOf(V3.copy(D.H.p).setY(170));
      return { y: tall ? lerp(y, -8 * RAD, 0.35) : -6 * RAD, p: (tall ? -15 : -13) * RAD };
    },
    film, quiet, attract, opening: { hero(t, P, K) { M.world(D.F, V3.set(0, M.info.axis, -TIP), K); P.copy(K).addScaledVector(road.dir, 74 - t * 6); P.x -= 6; P.z += 34; P.y = Math.max(K.y + 16 + t * 3, place.ground(P.x, P.z) + 9); return core.view.tall ? 70 : 54; } },
    lamps(glow) {
      const f = S.focus, tw = 0.8 + 0.2 * Math.sin(S.w * 7);
      if (st.fallen < T.bite) {
        for (let k = 0; k < 5; k++) { const a = (54 + 18 * k) * RAD; M.world(D.F, V3.set(Math.cos(a) * 32.4, M.info.axis + Math.sin(a) * 32.4, -69), V4); glow(V4, 5.6, 2.6 * tw, 1.0 * tw, 0.22, 6); }
        if (st.phase === 'stride') for (const t of tRam) if (t.on && !t.guard(0)) glow(t.pos, 5, 3.0, 0.65, 0.08, 5);
        if (st.phase === 'mortars' && st.wait > 0.2 && !D.gone.has('tube' + st.next)) { const k = clamp((st.wait - 0.2) / 1.3, 0.15, 1) * (st.wait < 1.5 ? 0.5 + 0.5 * Math.sin(S.w * 18) : 1); M.world(D.H, V3.copy(M.TUBES[st.next]).addScaledVector(M.TD, 13.5 * K), V4); glow(V4, 6.5, 3.6 * k, 0.9 * k, 0.12, 5); }
      }
      for (const m of charges) if (m.userData.state === 'fly') glow(m.userData.pos, 6, 3.6, 1.1, 0.16, 3);
      for (const m of moles) { const o = m.userData; if (o.state === 'climb' || o.state === 'saw') glow(o.pos, 3.6, 3.2 * tw, 0.8 * tw, 0.12, 6); }
      if (st.phase === 'disc' && f) { const b = 1.0 + 1.1 * G.beat(S.t); glow(tDisc.pos, 17, 1.5 * b, 0.95 * b, 0.22, 8); }
      if (st.fallen >= 0 && hill.pose.eye > 0.05) for (const s of [0, 1]) { hill.eyeAt(s, V3); const k = hill.pose.eye * sstep(0.1, 0.9, hill.pose.up); glow(V3, 34, 1.5 * k, 0.85 * k, 0.16, 12); }
    },
    look(visible) {
      const d = D.H.p.distanceTo(cam.position), px = core.U.uPix.value * core.view.DPR / core.tier.near, see = st.fallen >= 0 || core.seen(D.H.p, 104, G.gun.glass());
      M.look(see, d * px < 0.42);
      for (const m of charges) visible(m, m.userData.state === 'fly', 5, 0.05);
      for (const m of moles) visible(m, m.userData.state !== 'gone' && m.userData.state !== 'wait', 9, 0.05);
      for (const b of bells) visible(b.mesh, true, 3, 0);
    },
    shadowAt(out) {
      if (st.fallen >= 0) { hill.world(V3.set(0, 150, -210), out); return st.fallen < T.crack ? 130 : 260; }
      const t = S.focus;
      if (t?.kind === 'charge' && t.on && S.sc > 0.5) { out.copy(t.pos); return 12; }
      if (st.phase === 'moles' && t?.on) { out.copy(t.pos); return 34; }
      out.copy(D.H.p).y += 28;
      return 108;
    },
    sounds() {
      const c = S.cam === 'eye', g = S.sc > 0.5 ? 1.3 : 0.9;
      return { music: [0], 'music-ravine': [0.42], jungle: [c ? 0.42 / g : 0.34, 1], drill: [st.fallen > T.stop && (st.fallen < T.flee || st.fallen > T.bite) ? 0 : drillLoud * 0.75 * g * (st.fallen >= 0 ? 0.6 : 1), 0.8 + 0.25 * Math.min(Math.abs(D.turn), 1.6), G.pan(D.H.p)] };
    },
    dispose() {
      for (const k of ['drill', 'jungle', 'music-ravine', 'music']) G.stopLoop(k, 0.4);   // the music of the canyon starts again by itself
      own.dispose();
    },
  };
}
