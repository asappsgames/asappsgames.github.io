// c3, the white pass. Six armoured walkers cross under the hanging glacier. Bullets bounce off them: the pass itself is the weapon. Icicles over the gallery, two leaning seracs, the old lantern bridge,
// and in the end the block that holds the whole front of the glacier: one shot, and the pass is closed for good.
// Files: walker.bin, stone.bin, slide.bin (how the front comes down, gorge/slide.py), ice.bin of the place. New in this mission: a shot has to be early, because what falls needs its time.
import * as THREE from 'three';
import { RAD, clamp, damp, lerp, rng, sstep } from './core.js';
import { openFilm } from './bodies.js';
import { SMOKE } from './fx.js';
import { POWDER } from './snow.js';
import { createHanging, createShards } from './ice.js';
import { BACK, HALF, createWalkers } from './walkers.js';
import { createBridge } from './bridge.js';
import { createTower } from './tower.js';
import { createAvalanche } from './avalanche.js';
import { createBanners } from './cables-dress.js';

const N = 6, MOTHER = 5, FIRST = 116, GAP = 60;   // walkers; the last one is the big one; where the first stands at the start, distance between them
const WALK = 5.3, HURRY = 6.6, RUN = 16;       // metres a second
const HOUR = [0.20, 0.62, 1];                    // how far the sun is up in each part (place.rise): the village still has its lamps on when the walkers come, and the glacier breaks in full light
const FRONT = 432, KEY = 548;                     // along the road: from here on one walks under the glacier; the block that holds it
const SPOTS = [146, 180, 213, 246, 279, 310], WEDGES = [[474, 24], [622, 33]];   // icicles over the road; the two wedges of ice that hold the front: along the road, metres over its lower edge

export function createPass(G, { walker, stone, slide, ice, eye }) {
  const { S, fx, metals, core, play, R, cam, place } = G, own = core.scope(), { roadAt, RY, GATE } = place, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = vec(), V2 = vec(), A1 = vec(), D1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0);
  const shards = createShards(G, own), walkers = createWalkers(G, own, walker, shards, N), W = walkers.items, mother = W[MOTHER];
  mother.size = 1.5;
  const under = (s) => { const u = ice.js.under, i = clamp(Math.round((s - u.s0) / u.step), 0, u.y.length - 1); return u.y[i]; }, over = (s) => { const u = ice.js.over, i = clamp(Math.round((s - u.s0) / u.step), 0, u.y.length - 1); return u.y[i]; };
  const hang = createHanging(G, own, ice.geo, shards, [
    ...SPOTS.map((s, i) => ({ kind: 'icicle', model: 'icicle' + i % 3, s, q: 3.5, y: under(s) + 2.2, turn: i * 1.9, size: 0.80 + 0.10 * (i % 2) })),
    { kind: 'serac', model: 'serac0', s: 163, q: 13, y: over(163) - 1.5, turn: 0.2, size: 1.0 }, { kind: 'serac', model: 'serac1', s: 294, q: 13, y: over(294) - 1.5, turn: -0.3, size: 1.06 }
  ]), bridge = createBridge(G, own, stone, shards), tower = createTower(G, own, { ice, eye }), slideOf = openFilm(slide, (b) => ice.js.pieces.front[b + 1].c), front = place.front, flow = createAvalanche(G, own, shards);

  // ================================================================ what can be shot
  const flip = !!G.level.flip;   // the hard shot turns the order round: the caravan is further on, first the ice towers and the bridge, then the icicles for those behind
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  /** seconds of the world until something that is shot now, with the bullet T seconds on its way, comes down on a back */
  const falls = (t, T) => T + (t.o ? hang.fallTime(t.o, RY + BACK) : bridge.FALL);
  /** where walker w will be in d seconds */
  const ahead = (w, d) => w.halt > 0 ? w.s + w.v * 0.2 + w.want * Math.max(0, d - w.halt - 0.4) : w.s + (w.v * 0.35 + w.want * 0.65) * d;
  /** when is the next good moment for t? 0 = now, 1e3 = never */
  function moment(t, T) {
    let best = 1e3;
    const d = falls(t, T), half = t.o ? (t.o.kind === 'serac' ? 15 : 8.5) : 21;
    for (const w of W) {
      if (w.state !== 'walk' || w === mother) continue;
      const x = t.s - ahead(w, d);
      if (x < -half) continue;
      best = Math.min(best, x < half ? 0 : (x - half) / Math.max(w.want, 1));
    }
    return best;
  }
  const tIce = hang.items.map((o) => target({ kind: o.kind, o, s: o.s, r: o.kind === 'serac' ? 4.2 : 2.7, view: o.kind === 'serac' ? 46 : 38, worth: o.kind === 'serac' ? 130 : 90, rate: 1.5, wait: (T) => moment(tIce[o.i], T) > 0 })),
    tKey = target({ kind: 'arch', s: bridge.S, r: 2.7, view: 40, worth: 150, rate: 0.9, wait: (T) => moment(tKey, T) > 0 }),
    tHeart = target({ kind: 'keystone', r: 4.0, view: 34, rank: 0.5, ring: 0.8, slow: 1.7, worth: 200, rate: 0.7 }),
    wedges = WEDGES.map(([s, up]) => ({ s, on: true, p: roadAt(s, -5.5, under(s) + up, vec()) })), tWedge = wedges.map((g) => target({ kind: 'wedge', g, r: 3.4, view: 30, rank: 1, worth: 100, rate: 1.4 })),
    tArmour = W.map((w) => target({ kind: 'armour', w, r: 8.5, hidden: true, guard: () => true }));
  const bells = [[-318.5, 0, -905], [-196, 0, -238], [214, 0, -668]].map((p, i) => G.bell(own, ice.js.bells?.c3[i] || [p[0], place.ground(p[0], p[2]) + 3.9, p[2]], i)), targets = [...tIce, tKey, ...tWedge, tHeart, ...bells.map((b) => b.target), ...tArmour];
  const spot = (s, q) => { const p = roadAt(s, q, RY, vec()); return [p.x, p.y - 0.4, p.z, 1.15]; }, flags = G.flags(own, [spot(64, -17), spot(222, -18), spot(334, -18), spot(412, -18), spot(690, -18)]);
  const gate = metals.machine(own, stone, 'gate', metals.metal(own, {}));
  {
    const p = roadAt(GATE - 1, 0, RY, vec(), D1);
    gate.userData.pos = p.clone();
    metals.put(gate, p, Q1.setFromAxisAngle(YUP, Math.atan2(-D1.x, -D1.z)).clone());
  }

  // a flag on every back: it streams where the wind goes, so one sees them march from the other side of the gorge
  const stream = createBanners(own, N), hour = (k) => { st.hour = k; place.rise(k); };
  const LINE = (i) => (flip ? 262 : FIRST) - i * GAP, st = { phase: '', t: 0, slow: 0, danger: 0, down: 0, got: 0, attract: 0, thud: 0, late: 0, slide: -1, keep: null, slip: [], hour: 1 }, KEYP = vec();
  const herd = () => W.reduce((n, w) => n + (w !== mother && w.state === 'walk' ? 1 : 0), 0), left = () => Math.max(0, (st.phase === 'gallery' ? 3 : 5) - st.down);
  roadAt(KEY, -4.5, under(KEY) + 9, KEYP);
  tHeart.pos.copy(KEYP);

  function aimTargets() {
    const go = S.play && (st.phase === 'gallery' || st.phase === 'bridge');
    for (const t of tIce) {
      t.on = go && t.o.state === 'on' && ((t.o.kind === 'icicle') !== flip || st.phase === 'bridge');
      t.pos.copy(t.o.at);
      if (t.o.kind === 'icicle') t.pos.y -= 4.5;
      else t.pos.y += 0.5;
    }
    tKey.on = go && (flip || st.phase === 'bridge') && !bridge.st.down;
    tKey.pos.copy(bridge.KEY);
    // the one whose moment comes next is the one to look at
    for (const t of [...tIce, tKey]) { t.next = t.on ? moment(t, 0.5) : 1e3; t.rank = 1 + Math.min(t.next, 40) * 0.05 + (t.next > 500 ? 3 : 0); t.ring = t.on && moment(t, G.gun.airTime(t.dist || 700)) === 0 ? 1 : 0.34; }
    for (const t of tWedge) { t.on = S.play && st.phase === 'glacier' && t.g.on && st.t > 0.8; t.pos.copy(t.g.p); }
    tHeart.on = S.play && st.phase === 'glacier' && mother.s > FRONT - 6 && !wedges.some((g) => g.on);
    for (const t of tArmour) {
      t.on = S.play && t.w.state === 'walk' && t.w.pos.y > 0;
      t.pos.copy(t.w.pos).setY(RY + 13);
      t.vel.copy(t.w.vel);
    }
  }

  // ================================================================ hits
  /** who stands within `half` metres of s? They all get it */
  function crush(s, half, how, push) {
    let n = 0, tricked = 0;
    for (const w of W) {
      if (w.state !== 'walk' || Math.abs(w.s - s) > half + HALF * 0.55) continue;
      if (w === mother) { walkers.halt(w); continue; }   // the big one shakes it off
      if (w.halt > 0) tricked++;
      if (walkers.kill(w, how, push)) n++;
    }
    st.down += n;
    if (n > 1) G.bonus('chain', n - 1);
    if (n && tricked) G.bonus('extra', 1);   // it was made to stop there
    return n;
  }
  const land = (o, first) => { const big = o.kind === 'serac', n = crush(o.s, big ? 13 : 7.5, big ? 'crushed' : 'pierced', big ? 1.35 : 1); if (!first && big) for (const w of W) if (w.state === 'walk' && Math.abs(w.s - o.s) < 34) walkers.halt(w); return n > 0; };
  function hit(t, dirB) {
    if (t.bell) return t.bell.ring(dirB);
    if (t.o) return hang.cut(t.o, dirB);
    if (t.kind === 'arch') { bridge.fall(dirB); return; }
    if (t.kind === 'wedge') { crackFront(t.g, dirB, t); return; }
    startSlide();
  }
  /** a wedge bursts: the front shudders, clefts open in it, ice and powder come down */
  const WEDGE = { heart: ['burst', 'spill'], side: ['spill'], top: ['powder'], low: ['spring'] };      // the ice of the front: it bursts, pours out in blocks, sends down its snow, or lets out the water behind it
  function crackFront(g, dirB, t) {
    g.on = false;
    const D = G.deaths, way = D.way('wedge', WEDGE, t), at = g.p.clone(), out = V1.copy(dirB).multiplyScalar(-1).setY(0).normalize().clone();
    if (way === 'spill') for (let i = 0; i < 22; i++) D.after(0.12 + i * 0.07, () => { for (let k = 0; k < 2; k++) shards.shard(at.x + (R() - 0.5) * 7, at.y + (R() - 0.5) * 5, at.z + (R() - 0.5) * 4, out.x * (7 + R() * 9), 2 + R() * 4, out.z * (7 + R() * 9), 1.2 + R() * 2.2, 9); });
    else if (way === 'powder') for (let i = 0; i < 16; i++) D.after(i * 0.09, () => { for (let k = 0; k < 3; k++) fx.blow(at.x + (R() - 0.5) * 36, at.y + 26 + R() * 14, at.z + (R() - 0.5) * 12, out.x * 7, -13 - R() * 8, out.z * 7, 6, 11, 3.4, POWDER, { heat: -0.6, drag: 0.6, alpha: 0.85 }); });
    else if (way === 'spring') { D.jet(() => at, (u, o) => o.set(out.x * 0.9, 0.25, out.z * 0.9), { sec: 3.4, k: 1.7, speed: 34 }); for (let i = 0; i < 60; i++) D.after(i * 0.045, () => { for (let k = 0; k < 3; k++) fx.spark(at.x, at.y, at.z, out.x * (22 + R() * 14) + (R() - 0.5) * 7, 6 + R() * 6, out.z * (22 + R() * 14) + (R() - 0.5) * 7, 1.6, 0.13, 2); }); }
    const n = wedges.reduce((k, o) => k + (o.on ? 0 : 1), 0);
    shards.burst(g.p, V1.copy(dirB).multiplyScalar(-9).setY(2), 22, 17, 1.7, 10);
    fx.flash(g.p.x, g.p.y, g.p.z + 8, 110, [1.6, 5, 6.2]);
    for (let i = 0; i < 26 * core.tier.many; i++) { roadAt(g.s + (R() - 0.5) * 74, -5 - R() * 5, under(g.s) + R() * 110, V1); fx.blow(V1.x, V1.y, V1.z, (R() - 0.5) * 6, -5 - R() * 9, 3 + R() * 5, 4 + R() * 3, 8, 4.2, POWDER, { heat: -0.6, drag: 0.6, alpha: 0.8 }); }
    play('gorge-crack', { volume: 1, rate: 0.75, pan: G.pan(g.p) });
    play('gorge-groan', { volume: 0.8, rate: 1.05, delay: 0.3 });
    G.kick(1.4, 0.4);
    settleCracks(n);
  }
  /** n wedges gone: how far the blocks of the front have slipped */
  function settleCracks(n) {
    if (!n) return;
    if (!front.mesh.visible) front.loosen(true);
    const r = rng(6);
    for (let i = 1; i < front.n; i++) { const c = front.pieces[i].c, k = n * (0.35 + r() * 0.75); Q1.setFromAxisAngle(V1.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), (r() - 0.5) * 0.030 * n); front.bone(i, V2.set((r() - 0.5) * k, -k * 0.7, r() * k * 1.3), Q1); st.slip[i] = V2.clone(); }
  }
  function blocked(t, dirB, p) {
    walkers.halt(t.w);
    for (let i = 0; i < 24; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 44 - dirB.x * 12, R() * 26, (R() - 0.5) * 44 - dirB.z * 12, 0.4 + R() * 0.7, 0.07);
    fx.flash(p.x, p.y, p.z + 4, 40, [6, 4, 2]);
    G.hint('world', true);
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; }, calm = () => !G.flight.fl.on && G.flight.fl.after < 0;
  function story(dt) {
    st.t += dt;
    st.slow = damp(st.slow, st.phase === 'glacier' && tHeart.on && st.slide < 0 ? 1 : 0, 3, dt);
    if (!S.play) return;
    for (const w of W) if (w.state === 'walk' && w.s > GATE - 4) { w.state = 'gone'; if (w === mother) { lost(); return; } st.got++; play('horn', { volume: 0.3, rate: 1.5 }); if (st.got > 2) { lost(); return; } }
    const lead = W.reduce((s, w) => (w.state === 'walk' ? Math.max(s, w.s) : s), -999);
    st.danger = clamp((Math.max(lead, mother.s) - 260) / (GATE - 260), 0, 1) * (st.phase === 'glacier' ? 1 : 0.8);
    if (st.phase === 'gallery') {
      if (st.t > 1.2) G.hint('world', true);
      if (st.down > 0) G.hintDone('world');
      const dry = !hang.items.some((o) => (o.kind === 'icicle') !== flip && o.state === 'on' && moment(tIce[o.i], 0.5) < 900) && !(flip && (bridge.st.busy || !bridge.st.down && moment(tKey, 0.5) < 900));
      if ((st.down >= 3 || dry && !hang.items.some((o) => o.state === 'crack' || o.state === 'low') || lead > (flip ? 440 : 350)) && calm()) {
        go('bridge');
        G.checkpoint(1);
        G.hintDone('world');
        G.hint(G.gun.inp.mouse ? 'breath' : 'cancel');
        play('horn', { volume: 0.5, rate: 0.72 });
        for (const w of W) w.want = HURRY;
      }
    } else if (st.phase === 'bridge') {
      const none = !tIce.concat(tKey).some((t) => t.on && t.next < 900) && !bridge.st.busy && !hang.items.some((o) => o.state === 'crack' || o.state === 'low');
      if ((!herd() || mother.s > FRONT - 40 || none) && calm()) {
        go('glacier');
        G.checkpoint(2);
        G.hintDone('breath');
        G.hintDone('cancel');
        play('horn', { volume: 0.7, rate: 0.55 });
        for (const w of W) w.want = HURRY;
        mother.want = RUN;
      }
    } else if (st.phase === 'glacier') {
      // it runs for the gate; under the glacier the world holds its breath
      mother.want = mother.s < FRONT - 30 ? RUN : 9.5;
      if (mother.v > 12 && (st.thud -= dt) < 0) { st.thud = 0.36; G.kick(0.22, (R() - 0.5) * 0.5); G.thud('gorge-step', mother.pos, 0.55, 0.74); }
      if (tHeart.on && !st.late) { st.late = 1; G.hint('last'); G.loop('heart', 0.8); play('gorge-groan', { volume: 0.8 }); }
      for (let i = 0; i < 4; i++) place.snow.curtain(8 + i, roadAt(470 + i * 46, -2, under(470 + i * 46) + 2, V1), 62, 8, tHeart.on ? 0.9 : 0.35);
    }
    if (S.focus?.o && st.down > 0) G.hint('early');      // first that one shoots at the ice at all, then how
  }
  function lost() {
    go('lost');
    G.stopLoop('heart', 1);
    play('horn', { volume: 0.7, rate: 0.6 });
    G.fail('escaped');
  }

  // ================================================================ the finish: the glacier lets go
  const wk = { real: 0, t: 0, cut: -1, hit: 0, base: vec(), to: vec(), quake: 0, crack: 0, roar: 0, sweep: 0 }, look = vec(), FP = vec(), FQ = new THREE.Quaternion(), lens_ = vec();
  function startSlide() {
    S.cam = 'film';
    S.play = false;
    go('fall');
    G.finish();
    st.slide = 0;
    Object.assign(wk, { real: 0, t: 0, cut: -1, hit: 0, quake: 0, crack: 0, roar: 0, sweep: 0, leap: 0 });
    wk.base.copy(cam.position);
    wk.to.copy(KEYP);
    G.stopLoop('heart', 0.4);
    front.loosen(true);
    flow.start();
    for (let i = 0; i < 14; i++) place.snow.curtain(i, V1.set(0, -500, 0), 1, 1, 0);
    fx.shock(KEYP, 0.03);
    fx.flash(KEYP.x, KEYP.y, KEYP.z + 10, 150, [2, 6, 7.5], 0.3);
    shards.burst(KEYP, vec(-6, 2, 14), 26, 26, 2.2, 10);
    for (let i = 0; i < 24; i++) fx.blow(KEYP.x, KEYP.y, KEYP.z, (R() - 0.5) * 26, (R() - 0.3) * 16, R() * 24, 4, 9, 3.4, POWDER, { heat: -0.6, drag: 1.4, alpha: 0.9 });
    play('gorge-crack', { volume: 1, rate: 0.6 });
    play('gorge-groan', { volume: 1, rate: 0.8, delay: 0.25 });
    for (const w of W) if (w.state === 'walk') { w.want = 12; w.halt = 0; }
  }
  /** what becomes of a block after its film: one that is still falling falls on; one that came to rest on a ledge of the wall, where it looks as if it hung in the air, tips over a little later; what lies on the road stays */
  const LATE = Array.from({ length: front.n }, (_, i) => {
    if (!i) return null;
    const p = vec(), q = new THREE.Quaternion(), end = slideOf.end, d = 0.15;
    slideOf.get(i - 1, end - d, p, q);
    slideOf.get(i - 1, end, FP, FQ);
    const v = FP.clone().sub(p).divideScalar(d), y = FP.y + front.pieces[i].c[1], o = { t: end, v, tip: false, axis: vec(1, 0.2, -0.3).normalize(), w: 0.9 };
    q.invert().premultiply(FQ);
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    if (v.length() > 3) { const a = Math.acos(Math.min(1, q.w)); if (a > 1e-3) { o.axis.set(q.x, q.y, q.z).normalize(); o.w = a * 2 / d; } return o; }
    return y > 24 && y < RY - 14 ? Object.assign(o, { t: end + 0.4 + i * 0.37 % 1.6, tip: true, v: v.set(-3, 0, 13) }) : null;
  });
  function blockAt(i, t) {
    slideOf.get(i - 1, Math.min(t, slideOf.end), FP, FQ);
    const o = LATE[i], e = o ? t - o.t : 0;
    if (e <= 0) return;
    const f = !o.tip ? e : e < 1 ? e * e * e / 3 : e - 2 / 3;   // it tips over the edge first, then it is only weight
    FP.addScaledVector(o.v, f);
    FP.y -= 4.9 * f * f;
    FQ.premultiply(Q1.setFromAxisAngle(o.axis, o.w * f));
  }
  const CUTS = [4.2, 7.7, 11.9], LEAP = [0, 1.1], GRAVE = { s: 556, q: -6, up: 10 };   // s after the hit: two cuts and the last picture; how much of the world each cut leaves out; where the big one lies in the end
  const rate = (r) => r < 1.6 ? lerp(0.10, 0.30, r / 1.6) : lerp(0.30, r > CUTS[1] ? 1.15 : 1.0, sstep(1.6, 2.7, r));
  function slideStep(dt) {
    const r = wk.real += dt, w = dt * rate(r) + (wk.leap < 2 && r > CUTS[wk.leap] ? LEAP[wk.leap++] : 0), t0 = wk.t, t = st.slide = wk.t = wk.t + w;
    for (let i = 1; i < front.n; i++) { blockAt(i, t); if (st.slip[i]) FP.addScaledVector(st.slip[i], 1 - sstep(0, 1.5, t)); front.bone(i, FP, FQ); }
    // powder and splinters where the blocks tear away from each other and where they strike
    slide.js.letgo.forEach((q, i) => {
      if (q <= t0 || q > t) return;
      front.at(i + 1, V1);
      for (let k = 0; k < 5 * core.tier.many; k++) fx.blow(V1.x + (R() - 0.5) * 22, V1.y + (R() - 0.5) * 24, V1.z + 12 + R() * 8, (R() - 0.5) * 12, -2 - R() * 5, 5 + R() * 9, 5, 8, 3.6, POWDER, { heat: -0.6, drag: 0.7, alpha: 0.85 });
      shards.burst(V1.setZ(V1.z + 12), V2.set(-2, 2, 7), 5, 13, 1.9, 10);
    });
    for (; wk.hit < slideOf.hits.length && slideOf.hits[wk.hit].t <= t; wk.hit++) {
      const h = slideOf.hits[wk.hit], g = Math.max(place.ground(h.x, h.z), 2);
      if (fx.count < core.tier.puffs * 0.8) for (let k = 0; k < 6 * core.tier.many; k++) { const a = R() * 6.28; fx.blow(h.x + Math.cos(a) * 14, g + 4, h.z + Math.sin(a) * 14, Math.cos(a) * 20, 9 + R() * 14, Math.sin(a) * 20, 10, 13, 4.5, POWDER, { heat: -0.7, drag: 0.8, alpha: 0.9 }); }
      shards.burst(V1.set(h.x, g + 6, h.z), V2.set(-3, 9, 5), 6, 24, 3.0, 9);
      if (wk.quake <= 0) { wk.quake = 0.4; G.kick(1.6, R() - 0.5); play('gorge-shatter', { volume: 0.7, rate: 0.55 + R() * 0.2, pan: clamp((h.x - cam.position.x) / 260, -0.8, 0.8) }); }
    }
    wk.quake -= dt;
    if (!wk.roar && t > 0.45) { wk.roar = 1; play('gorge-avalanche', { volume: 1, fadeIn: 0.5 }); }
    flow.step(w, t);
    // it takes everything that walks
    for (const o of W) if (o.state === 'walk' && t > flow.reaches(o.s) + 0.25) { walkers.kill(o, 'swept', 1.7); if (o !== mother) st.down++; }
    slideCam(r, t);
    if (r > CUTS[2]) { S.cam = 'quiet'; go('quiet'); qt.t = 0; S.kick = S.kickV = 0; bury(); clearAir(); place.dry = true; place.bare = false; }   // the river is a thin strip far below: no mirror for it, that would draw the whole gorge twice
  }
  function slideCam(r, t) {
    const P = cam.position, tall = core.view.tall;
    let fov = 56, shake = sstep(0.2, 2.5, t) * 0.14, n;
    if (r < CUTS[0]) {
      // the crack runs through the front; the camera falls back before it
      n = 0;
      const a = sstep(0, 1.5, r), b = sstep(1.3, 4.2, r);
      roadAt(lerp(516, 470, b), lerp(-130, tall ? -270 : -248, b), lerp(470, 446, b), V1);
      P.copy(wk.base).lerp(V1, a);
      roadAt(lerp(KEY, 566, b), 0, lerp(KEYP.y, tall ? 474 : 492, sstep(0.5, 2.5, r)), V2);
      look.copy(wk.to).lerp(V2, sstep(0.4, 2.2, r));
      fov = lerp(48, tall ? 66 : 60, b);
      if (r < 0.2) shake = 0.5;
    } else if (r < CUTS[1]) {
      // on the road before the gate: it comes running, and behind it the mountain
      n = 1;
      if (wk.cut !== 1 && mother.state === 'walk') { walkers.set(MOTHER, Math.max(mother.s, GATE - 128), 12); mother.want = 14; }   // nobody saw how far it had come
      const q = r - CUTS[0], m = mother.state === 'walk' ? mother.s : wk.mark || GATE - 60;
      wk.mark = m;
      roadAt(GATE - 9 - q * 1.2, tall ? -7 : -13.5, RY + 6.5 + q * 0.9, P);
      roadAt(m - 26, -2, RY + (tall ? 31 : 25), V2);
      look.lerp(V2, wk.cut === 1 ? 0.10 : 1);
      fov = tall ? 64 : 52;
      shake = 0.10 + 0.5 * sstep(1.4, 3.6, q);
    } else {
      // from down in the cauldron: it goes over the edge, four hundred metres down, bursts on the river and comes for the camera
      n = 2;
      const q = (r - CUTS[1]) * 1.3, e = sstep(0, 6.2, q);
      P.set((tall ? -150 : -186) + 14 * e, (tall ? 214 : 196) + 22 * e, (tall ? -150 : -226) + 16 * e);
      look.set(tall ? 70 : 84, (tall ? 205 : 214) - 44 * sstep(0.8, 4.5, q), -566);
      fov = tall ? 74 : 72;
      shake = 0.10 + 0.25 * sstep(2, 5, q);
    }
    place.dry = place.bare = n === 1;
    if (n !== wk.cut) { wk.cut = n; S.kick = S.kickV = 0; }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.3;
    cam.up.set(G.reduced ? 0 : Math.sin(S.t * 0.5) * 0.02, 1, 0);
    cam.lookAt(look);
    cam.fov = fov * (tall ? 1 : 0.9);
  }
  // after it, and behind the card: the big one sticks head first in what was the glacier, its lantern still swings, and behind it the sun has come up over the gorge and the village. Then, far off, something wakes up
  function bury() { front.show(false); roadAt(GRAVE.s, GRAVE.q, RY + GRAVE.up, V1, V2); walkers.lie(MOTHER, V1, Q1.setFromEuler(E_.set(-0.22, Math.atan2(-V2.x, -V2.z) - 0.7, -1.2, 'YXZ'))); }
  const E_ = new THREE.Euler();
  /** a cut: hundreds of billows as big as houses are still in the air down there, and here the camera would stand in the middle of them (that alone cost more than the whole picture). Only a few thin ones stay */
  function clearAir() { fx.clear(); shards.clear(); for (let i = 0; i < 9; i++) { roadAt(440 + i * 14, 14 - R() * 40, RY + 14 + R() * 26, V1); fx.blow(V1.x, V1.y, V1.z, 2, 1 + R(), 0, 11 + R() * 9, 1.6, 6 + R() * 5, POWDER, { heat: -0.8, alpha: 0.26, drag: 0.1 }); } }
  const qt = { t: 0, m: 0, woke: 0 };
  function quietStep(dt) {
    const t = qt.t += dt, tall = core.view.tall;
    wk.t += dt;
    for (let i = 1; i < front.n; i++) { blockAt(i, wk.t); front.bone(i, FP, FQ); }
    flow.settle(dt, t);
    if ((qt.m -= dt) < 0) { qt.m = 1.1; roadAt(450 + R() * 90, 12 - R() * 30, RY + 16 + R() * 28, V1); fx.blow(V1.x, V1.y, V1.z, 2 + R() * 3, 1 + R() * 2, (R() - 0.5) * 3, 13 + R() * 10, 1.8, 8, POWDER, { heat: -0.8, alpha: 0.20, drag: 0.1 }); }
    // close to the big one; the lamp in its face goes on and off, slower and slower
    const e = sstep(0, 14, t), b = Math.sin(t * 0.12) * 1.0 * sstep(6, 16, t);
    if (tall) { roadAt(666 + 12 * e, -30 - 1.5 * e + b, RY + 21 + 4 * e, cam.position); roadAt(GRAVE.s, -14, RY + 30, look); cam.fov = 60; }
    else { roadAt(640 + 12 * e, -40 - 1.5 * e + b, RY + 25 + 5.5 * e, cam.position); roadAt(GRAVE.s, -6, RY + 21, look); cam.fov = 42; }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    // and then a light goes over it, from far away, again and again
    const s = (t - 5) % 9;
    if (t > 5 && s < 2.6) { const k = Math.sin(Math.PI * s / 2.6); roadAt(GRAVE.s - 55 + s * 44, -34, RY + 44, V1); fx.flash(V1.x, V1.y, V1.z, 62, [2.2 * k, 5.0 * k, 6.4 * k]); }
    // the eye opens
    tower.st.power = damp(tower.st.power, t > 4.2 ? 0.85 : 0, 1.4, dt);
    if (t > 4.2 && !qt.woke) { qt.woke = 1; play('gorge-wake', { volume: 0.7 }); }
    tower.st.head = 2.5 - sstep(4.6, 17, t) * 2.9;
    tower.st.flare = 2.3;   // against the morning it needs more
    if (t > 1.0) G.end();
  }

  // ================================================================ the last ride: over the river, along the row of lanterns, into the blue
  const LONG = {
    film: true, slow: 0.03, arc: 8, side: 1.2, rate: 0.7, aim: (out) => out.copy(KEYP), keys: (D) => [[0, 40], [0.85, 44.5], [1.35, 76], [1.9, 210], [2.3, 236], [2.8, 250], [3.2, 300], [3.7, D - 150], [4.2, D - 60], [5.2, D - 10], [5.9, D]],
    cams: [[0, -2.5, 0.30, 1.9, 40], [0.8, -2.7, 0.55, 0.7, 42], [1.4, -1.0, 0.62, -4.6, 66], [2.3, 0.9, -0.15, -4.8, 58], [2.8, 1.1, 0.1, -4.8, 56], [3.2, 0.4, 0.75, -4.6, 72], [4.2, -0.9, 0.6, -4.8, 66], [4.8, -1.0, 0.35, -5.2, 54], [5.4, -0.75, 0.42, -5.6, 50], [5.9, 0.4, 0.5, -6.6, 50]], events: [[1.9, () => play('gorge-groan', { volume: 0.5, rate: 1.2 })]]
  };

  // ================================================================ before the game: they walk, for ever
  function attract(dt) {
    st.attract += dt;
    place.dry = place.bare = false;
    if (!st.led) { st.led = true; W.forEach((w, i) => walkers.set(i, LINE(i) + 236, 4.2)); }   // the first ones already under the bridge
    const t = st.attract, tall = core.view.tall, sway = Math.sin(t * 0.06), rise = Math.sin(t * 0.047 + 1);
    for (const w of W) { w.want = 4.2; if (w.s > GATE - 6) walkers.set(w.i, Math.min(...W.map((o) => o.s)) - 58, 4.2); }
    if (tall) { cam.position.set(-74 + sway * 16, 432 + rise * 8, -330 + Math.cos(t * 0.045) * 16); look.set(-52 + sway * 8, 448, -760); cam.fov = 58; }
    else { cam.position.set(-86 + sway * 30, 436 + rise * 10, -330 + Math.cos(t * 0.045) * 24); look.set(18 + sway * 14, 452, -700); cam.fov = 44; }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    G.aside();
  }

  return {
    id: 'c3', own, targets, st, walkers, hang, bridge, tower, flow, light: 'dawn', help: 1.05, windMarks: 1, pause: 0.7, bells, get cut() { return { n: wk.cut, seconds: wk.real }; }, get danger() { return st.danger; }, get stage() { return st.phase; },
    count(s) {
      if (st.phase === 'glacier' || st.slide >= 0) { s.targets = 3; s.targetsLeft = st.slide >= 0 ? 0 : 1 + wedges.reduce((n, g) => n + (g.on ? 1 : 0), 0); }
      else { s.targets = 5; s.targetsLeft = Math.max(0, 5 - st.down); }
    },
    wind: (w) => 2.6 + Math.sin(w * 0.17 + 0.4) * 1.2 + Math.sin(w * 0.43) * 0.4, slowmo: () => lerp(1, 0.40, st.slow), pulse: (t) => st.phase === 'glacier' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, blocked, story, aimTargets,
    ride: (t) => t.kind === 'keystone' ? LONG : null,
    /** worth looking at now? A good player does not lie behind the scope for a walker that is still far away */
    ready: (t) => t.kind === 'keystone' || t.kind === 'wedge' || t.next < 4.5,
    move(w) {
      if (S.cam !== 'film' && S.cam !== 'quiet') hour(damp(st.hour, HOUR[st.phase === 'bridge' ? 1 : st.phase === 'glacier' ? 2 : st.phase === 'gallery' ? 0 : 1], 0.35, w)); else hour(damp(st.hour, 1, 0.8, w));
      for (const o of W) if (o.state === 'walk' && o.pos.y > 0) { const k = o.size; stream.put(V1.set(0, 27.5, 9).multiplyScalar(k).applyQuaternion(o.q).add(o.pos), V2.copy(o.dir).multiplyScalar(-1).add(A1.set(S.wind * 0.05, 0.05, 0.25)).normalize(), 15 * k, 4.2 * k, 0, o.i * 0.31); }
      stream.done();
      if (S.cam !== 'film' && S.cam !== 'quiet') hang.step(w, () => RY + BACK, land);
      walkers.step(w, st.phase === 'bridge' ? 46 : 52);
      bridge.step(w, crush, walkers);
      shards.step(w);
      flags.step(w, S.wind);
      tower.step(w);
      for (const b of bells) b.step(w);
      if (st.phase === 'gallery' || st.phase === 'bridge' || st.phase === 'attract') hang.items.forEach((o, i) => { if (i < 8) place.snow.curtain(i, V1.copy(o.at).setY(o.kind === 'icicle' ? o.low + 8 : o.at.y), o.at.y - RY - 4, 2.6, o.state === 'on' && st.phase !== 'attract' ? (o.kind === 'serac' ? 0 : tIce[i].ring === 1 ? 1 : 0.55) : 0); });
    },
    begin(n) {
      place.dry = place.bare = false;
      hour(HOUR[n]);
      Object.assign(st, { phase: ['gallery', 'bridge', 'glacier'][n], t: 0, slow: 0, danger: 0, down: n ? st.keep?.down ?? 3 * n : 0, got: n ? st.keep?.got ?? 0 : 0, late: 0, slide: -1, led: false });
      const k = n && st.keep;
      W.forEach((w, i) => walkers.set(i, k ? k.s[i] : n ? Math.max(LINE(i), 60 + (MOTHER - i) * 44) : LINE(i), n ? HURRY : WALK, k ? k.state[i] : n && i < (n > 1 ? 5 : 3) ? 'gone' : 'walk'));
      hang.reset((o) => k ? k.ice[o.i] : n > 1);
      bridge.reset(k ? k.bridge : n > 1);
      shards.clear();
      flow.reset();
      front.reset();
      front.show(true);
      front.loosen(false);
      st.slip = [];
      for (const g of wedges) g.on = true;
      tower.reset();
      for (let i = 0; i < 14; i++) place.snow.curtain(i, V1.set(0, -500, 0), 1, 1, 0);
      for (const b of bells) b.reset(n > 0);
      if (n === 2) for (const w of W) if (w.state === 'walk') w.want = w === mother ? RUN : HURRY;
      aimTargets();
    },
    remember() { st.keep = { s: W.map((w) => w.s), state: W.map((w) => (w.state === 'walk' ? 'walk' : 'gone')), ice: hang.items.map((o) => o.state !== 'on'), bridge: bridge.st.down, down: st.down, got: st.got }; },
    frame() {
      const t = S.focus, tall = core.view.tall;
      if (st.phase === 'glacier') return { y: lerp(G.gun.yawOf(mother.pos), G.gun.yawOf(t?.on ? t.pos : KEYP), tall ? 0.72 : 0.55), p: (tall ? 0 : 1.2) * RAD };
      if (t?.on) return { y: lerp(t.ay, (tall ? 14 : 3) * RAD, tall ? 0.20 : 0.55), p: tall ? t.ap - 5 * RAD : -1.6 * RAD };
      return { y: (tall ? -6 : 1) * RAD, p: -1.8 * RAD };
    },
    film: slideStep, quiet: quietStep, attract, opening: { hero(t, P, K) { const s = W[0].s, tall = core.view.tall; roadAt(s + (tall ? 62 : 52) + t * 3, tall ? -9 : -13, RY + 6 + t * 1.2, P); roadAt(s + 18, 0, RY + 14, K); return tall ? 64 : 52; } },
    lamps(glow) {
      walkers.lamps(glow);
      bridge.lamps(glow);
      tower.aim();
      const p = S.focus;
      for (const t of tIce) if (t.on && t === p && t.ring === 1) glow(t.pos, 3.4, 0.5, 1.3, 1.6, 3);
      for (const t of tWedge) if (t.on) { const b = 0.75 + 0.25 * Math.sin(S.w * 6 + t.g.s); glow(t.g.p, 6, 0.35 * b, 1.35 * b, 1.7 * b, 7); }
      if (tHeart.on && S.cam !== 'flight') glow(KEYP, 9, 0.4 + 0.5 * G.beat(S.t), 1.3 + G.beat(S.t), 1.7 + 1.2 * G.beat(S.t), 9);
      const a = roadAt(GATE - 2, 0, RY + 12, V1); glow(a, 11, 1.5, 0.55, 0.12, 12);
      const L = place.L; L.uInner.value.set(KEYP.x, KEYP.y + 6, KEYP.z - 6, tHeart.on || st.slide >= 0 ? 58 : 30);
      L.uInnerC.value.set(0.25, 0.9, 1.15).multiplyScalar(st.slide >= 0 ? Math.max(0, 1.7 - wk.t * 0.9) : tHeart.on ? (S.cam === 'flight' ? 0.7 : 1.1 + 0.9 * G.beat(S.t)) : 0.35);
    },
    look(visible) {
      walkers.look();
      hang.look();
      bridge.look();
      tower.look(S.cam === 'quiet' ? 0.1 : 0.55);   // behind the card it stands at the very edge
      front.see(st.slide >= 0 || core.seen(V1.set(130, 520, -610), 165, G.gun.glass()));
      visible(gate, true, 34, 0.2);
      for (const b of bells) visible(b.mesh, true, 3, 0);
    },
    shadowAt(out) {
      if (S.cam === 'quiet') { roadAt(GRAVE.s, GRAVE.q, RY + GRAVE.up, out); return 46; }
      if (st.slide >= 0) { roadAt(540, -30, 430, out); return 190; }
      const t = S.focus;
      if (t?.on && S.sc > 0.5) { out.copy(t.pos).setY(RY + 30); return 52; }
      const lead = W.find((w) => w.state === 'walk') || mother;
      roadAt(clamp(lead.s - 90, 60, 560), 0, RY + 10, out);
      return 170;
    },
    sounds() {
      const n = walkers.alive(), d = walkers.near();
      return { ...place.sounds(), 'gorge-march': [S.cam === 'film' ? 0 : n ? clamp(620 / d, 0, 1) * 0.30 * Math.min(1, 0.4 + n * 0.14) * (S.sc > 0.5 ? 1.15 : 0.8) : 0, st.phase === 'gallery' ? 0.92 : 1.06, 0.2] };
    },
    dispose() {
      place.dry = place.bare = false;
      G.stopLoop('gorge-march', 0.2);
      place.noLanterns();
      tower.dispose();
      flow.dispose();
      own.dispose();
    }
  };
}
