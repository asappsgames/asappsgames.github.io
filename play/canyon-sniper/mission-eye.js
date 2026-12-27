// c4, the eye. The blue hour, a day later: the pass is closed, but on its pillar of ice the great searchlight has woken up and looks for whoever did it. When its beam comes, lie still and stay off the scope.
// Between two sweeps: three locks behind turning rings of armour, and its moths, small scouts that fly along the wall with a lantern. Then it has nothing left but its eye, and turns it on you: the furnace behind the lens can only be seen when it looks straight at the rifle.
// Files: split.bin (how the pillar goes down, gorge/split.py), ice.bin and eye.bin of the place. New in this mission: patience. The light is the enemy.
import * as THREE from 'three';
import { RAD, clamp, damp, lerp, rng, sstep } from './core.js';
import { openFilm } from './bodies.js';
import { SMOKE } from './fx.js';
import { POWDER } from './snow.js';
import { createShards } from './ice.js';
import { createTower } from './tower.js';
import { createAvalanche } from './avalanche.js';
import { createDrones } from './drones.js';
import { SHORT } from './flight.js';
import { SIGNAL, createCones, vivid } from './village-kit.js';

const STARE = 1.25, BLIND = 7.5, FLY = 15;   // seconds: how long one may be seen before it knows; how long the last look takes; a moth on its way to the rifle
const wrap = (a) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

export function createEye(G, { split, ice, eye }) {
  const { S, fx, FX, core, play, R, cam, place } = G, own = core.scope(), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = vec(), V2 = vec(), V3 = vec(), { L } = place, EP = G.gun.EP;
  const shards = createShards(G, own), tower = createTower(G, own, { ice, eye }), T = tower.st, film = openFilm(split, (b) => b < split.js.ice ? ice.js.pieces.pillar[b + 1].c : [0, 0, 0]), snowed = createAvalanche(G, own, shards);
  // ---------------------------------------------------------------- the shaft of the crevasse under the tower
  const pit = (() => {
    const n = 64, m = 16, P = [], N = [], I = [], r = rng(5), jag = Array.from({ length: 400 }, () => r() - 0.5), [tx, tz] = place.tower;
    const at = (i, j) => { const a = i % n / n * Math.PI * 2, d = j / (m - 1), rad = 112 * (1 + 0.13 * Math.sin(3 * a + 1) + 0.08 * Math.sin(5 * a + 0.4) + 0.035 * Math.sin(11 * a)) * (1 - 0.36 * d ** 0.8) + jag[(i % n * 7 + j * 13) % 400] * (j ? 13 : 0); return [tx + Math.cos(a) * rad, 1.4 - d * 330, tz + Math.sin(a) * rad]; };
    for (let j = 0; j < m; j++) for (let i = 0; i <= n; i++) { P.push(...at(i, j)); if (i && j) { const q = j * (n + 1) + i; I.push(q - n - 2, q - 1, q - n - 1, q - n - 1, q - 1, q); } }
    const g = own.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    const mat = place.landMat({}, {}, 'out vec3 vP, vL, vU; out vec4 vN, vC; void main() { vP = vL = position; float d = -position.y / 330.; vN = vec4(normal, 0.); vC = vec4(mix(.62, .02, smoothstep(0., .55, d)), 0., .40, 1.); vU = vec3(0., .7, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }');
    mat.side = THREE.DoubleSide;
    const o = own.add(new THREE.Mesh(g, mat));
    o.visible = false;
    o.matrixAutoUpdate = false;
    return o;
  })();

  // three moths: they leave the tower one after the other and come along both walls, dipping and searching
  const come = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => vec(...p))); return (t, d, out) => { c.getPoint(clamp(t / FLY, 0, 1) ** 1.08, out); out.y += Math.sin(t * 1.9) * 3.2; return out; }; };
  const moths = createDrones(G, own, eye, vivid(G.metals.metal(own, { MOVES: 1, CUT: 1 }, { uKit: G.metals.kitWith(SIGNAL) }), 0.30, 0.6), [
    { kind: 'hunter', life: FLY, path: come([[-250, 520, -590], [-150, 470, -600], [-60, 430, -520], [10, 452, -400], [-24, 440, -270], [16, 466, -150], [-4, 462, -20], [10, 480, 90]]) },
    { kind: 'hunter', life: FLY, path: come([[-330, 520, -600], [-390, 470, -470], [-300, 440, -360], [-190, 470, -300], [-110, 446, -200], [-40, 470, -110], [4, 461, -15], [-10, 480, 90]]) },
    { kind: 'hunter', life: FLY, path: come([[-250, 540, -590], [-90, 500, -640], [60, 440, -560], [120, 420, -420], [60, 460, -280], [20, 444, -160], [-8, 463, -30], [10, 480, 90]]) }
  ]);

  // every moth sweeps the wall with a lamp of its own: from far away one sees the light first, then who carries it
  const cones = createCones(own, 3), mothLamps = () => { moths.items.forEach((m, i) => { const o = m.userData; if (o.state !== 'on') return; const a = S.w * 1.1 + i * 2.1; V1.set(Math.sin(a) * 0.75, -0.8 - 0.25 * Math.sin(a * 0.7), -0.35 + 0.5 * Math.cos(a * 0.8)).normalize(); cones.put(o.pos, V1, 74, 15, [0.80, 0.34, 0.09]); }); cones.done(); };

  // ================================================================ what can be shot
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 3, ...o });
  const tLock = T.rings.map((ring, k) => target({ kind: 'lock', k, ring_: ring, r: 2.5, view: 18, rank: 1 + k * 0.1, worth: 130, rate: 0.85, slow: 1.1, guard: (t) => tower.covered(k, t) })),
    tCore = target({ kind: 'eye', r: 3.9, view: 27, rank: 0.5, ring: 0.7, slow: 1.4, worth: 220, rate: 0.6, guard: () => T.iris < 0.6 });
  const spots = ice.js.bells.c4, bells = spots.map((p, i) => G.bell(own, p, i)), targets = [...moths.targets, ...tLock, tCore, ...bells.map((b) => b.target)];
  for (const t of moths.targets) Object.assign(t, { rank: 0.6, worth: 90 });
  const flags = G.flags(own, [[spots[0][0] + 14, spots[0][1] - 4.2, spots[0][2] - 6, 1.1], [-96, place.ground(-96, -50) + 1.5, -50, 1.1]]);
  const st = { phase: '', t: 0, u: 0, danger: 0, lit: 0, seen: 0, stare: 0, calm: 0, slow: 0, gaze: 0, attract: 0, keep: null, passes: 0, wasLit: false, dead: 0, found: 0, hum: 0 };
  const alive = () => T.rings.reduce((n, r) => n + (r.alive ? 1 : 0), 0);

  // ================================================================ where it looks. u is its own time: it stands still while the eye stares at something
  const flip = !!G.level.flip, TURN = flip ? 16.5 : 18.5, SIDE = flip ? -1 : 1, FLOCK = flip ? [[2, 0.8], [0, 5.8], [1, 11]] : [[0, 0.8], [1, 6.5], [2, 12.5]];   // TURN: seconds for one round of the beam. The hard shot: the light comes from the other side and sooner, the rings run backwards, the moths fly in another order
  const path = (phase, u) => SIDE * swing(phase, u);
  function swing(phase, u) {
    if (phase === 'locks') { const x = wrap(u / TURN * Math.PI * 2); return -(x - 0.72 * Math.sin(x)); }
    if (phase === 'hunt') { const x = 1.75 * Math.sin(u * 0.36 + 0.9) + 0.85 * Math.sin(u * 0.71 + 0.2); return x - 0.70 * Math.sin(x); }
    // the last time it comes in ever smaller swings, and stays
    return 1.35 * Math.exp(-u / 3.0) * Math.cos(u * 1.05) + 0.016 * Math.sin(u * 0.9);
  }
  const ON = 0.112;   // closer than this (radians) its light lies on the rifle
  /** seconds until the light is here; 0 = it is. 99 = not soon */
  function arrival() {
    if (st.phase === 'gaze') return 99;
    if (tower.off(EP) < tower.HALF * 1.25) return 0;
    for (let q = 0.1; q < 6; q += 0.15) if (Math.abs(path(st.phase, st.u + q)) < ON) return q;
    return 99;
  }
  const lit = () => tower.off(EP) < tower.HALF * 1.04 && T.power > 0.3;

  function aimTargets() {
    moths.aim();
    for (const t of tLock) { t.on = S.play && t.ring_.alive && (st.phase === 'locks' || st.phase === 'hunt'); tower.lock(t.k, t.pos); }
    tCore.on = S.play && st.phase === 'gaze' && Math.abs(T.head) < 0.14 && T.iris > 0.25;
    tower.heart(tCore.pos);
  }

  // ================================================================ hits
  // How a ring of the tower ends (deaths.js). In the middle: it jams, or it breaks loose first and runs round faster and faster. Beside it: it hangs askew. Above: steam from all its joints. Below: its teeth fall out
  const RING = { heart: ['jam', 'run'], side: ['askew'], top: ['steam'], low: ['teeth'] };
  function hit(t, dirB) {
    if (t.bell) return t.bell.ring(dirB);
    if (t.kind === 'eye') return startFall();
    if (t.kind === 'hunter') return moths.hit(t, dirB);
    const p = t.pos.clone(), n = alive();
    t.ring_.alive = false;
    const D = G.deaths, way = D.way('ring', RING, t), g = t.ring_, round = (a, r = 24) => V2.set(tower.AT.x + Math.cos(a) * r, p.y, tower.AT.z + Math.sin(a) * r);
    g.sag = 1; g.run = 0;
    if (way === 'run') {
      g.run = 1.6;
      play('horn', { volume: 0.2, rate: 2.2, pan: G.pan(p) });
      D.trail(() => g.run > 0 ? round(g.a * 1.0 + R() * 6.28).clone() : null, { how: 'sparks', sec: 1.7, k: 6, every: 0.016 });
      D.after(1.65, () => { D.pop(round(-1.2).clone(), vec(0, 4, 8), 2.6); play('clang', { volume: 0.9, rate: 0.45, pan: G.pan(p) }); G.kick(1.5, 0.6); });
    } else if (way === 'askew') { g.sag = 2.6; D.after(0.5, () => { shards.burst(round(1.6).clone(), V3.set(3, 0, 9), 20, 14, 2.2, 11); play('groan', { volume: 0.6, rate: 1.2, pan: G.pan(p) }); }); }
    else if (way === 'steam') for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3, o = round(a, 22).clone(); D.jet(() => o, vec(Math.cos(a), 0.35, Math.sin(a)), { sec: 2.6, k: 1.8, speed: 34 }); }
    else if (way === 'teeth') for (let i = 0; i < 10; i++) D.after(0.08 * i, () => { const a = 0.7 + i * 0.17; D.fling('cog', round(a, 26), vec(Math.cos(a) * 9, 3 + R() * 7, Math.sin(a) * 9 + 5), { k: 1.6 + R() * 1.4, life: 9 }); play('casing', { volume: 0.2, rate: 0.6 + i * 0.05, pan: G.pan(p) }); });
    fx.burst(p, V1.copy(dirB).multiplyScalar(-8), { n: 120, speed: 40, size: 0.13, fire: 13, scale: 2.4, dark: 8 });
    fx.flash(p.x, p.y, p.z, 120, [11, 5, 1.8]);
    fx.debris([1, 2, 5, 0], 26, p, V1, 26, 1.2, 12);
    for (let i = 0; i < 26 * core.tier.many; i++) { const a = R() * 6.28; fx.blow(tower.AT.x + Math.cos(a) * 46, 405 + R() * 24, tower.AT.z + Math.sin(a) * 46, Math.cos(a) * 9, -9 - R() * 12, Math.sin(a) * 9, 5, 9, 4.2, POWDER, { heat: -0.6, drag: 0.6, alpha: 0.8 }); }
    shards.burst(V2.set(tower.AT.x + 20, 414, tower.AT.z + 34), V3.set(6, 2, 12), 16, 16, 1.8, 11);
    play('burst', { volume: 1, rate: 0.75, delay: G.later(p) * 0.5, pan: G.pan(p) });
    play('groan', { volume: 0.75, rate: 0.9, delay: 0.4 });
    play('horn', { volume: 0.45, rate: 0.68, delay: 0.8 });
    // the others turn faster, and it has heard where the shot came from: the light comes at once
    for (const r of T.rings) if (r.alive) r.v *= 1.16;
    if (n > 1) { const a = arrival(); if (a > 3.6) for (let q = 0; q < TURN; q += 0.1) if (Math.abs(path(st.phase, st.u + q)) < ON) { st.u += Math.max(0, q - 3.4) * Math.min(1, G.hand.noise * 1.6 - 0.6); break; } }   // it hardly hears a quiet rifle
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; }, calm = () => !G.flight.fl.on && G.flight.fl.after < 0;
  function story(dt) {
    st.t += dt;
    st.slow = damp(st.slow, st.phase === 'gaze' && tCore.on && !st.dead ? 1 : 0, 3, dt);
    const flow = dt * (S.flow || 1), there = lit();
    st.lit = damp(st.lit, there ? 1 : 0, 9, dt);
    place.duck = damp(place.duck, S.play && S.sc < 0.1 && (there || arrival() < 0.5) ? 1 : 0, 7, dt);
    // the light throws its own shine on rifle and snow, and into the eye
    if (st.lit > 0.03 && S.cam === 'eye') {
      V1.copy(T.lens).sub(EP).normalize();
      fx.flash(EP.x + V1.x * 9, EP.y + 2.5, EP.z + V1.z * 9, 24, [5.5 * st.lit, 6.6 * st.lit, 7.0 * st.lit]);
      const k = (S.sc > 0.5 ? (st.phase === 'gaze' ? 0.05 : 0.34) : 0.09) * st.lit;
      FX.uLight.value.set(0.75, 0.92, 1.0, Math.max(FX.uLight.value.w * 0.8, k));
    }
    if (!S.play) return;
    if (there && !st.wasLit) { st.passes++; play('gorge-sweep', { volume: 0.7, rate: 0.95 + R() * 0.1 }); }
    if (!there && st.wasLit && st.phase !== 'gaze') { G.hintDone('hide'); }
    st.wasLit = there;
    if (st.phase === 'gaze') {
      st.seen = there ? st.seen + flow / BLIND : st.seen;
      st.danger = clamp(0.25 + 0.75 * st.seen, 0, 1);
    } else {
      // seen: only while the scope is up, or just after a shot
      const open = there && (S.sc > 0.25 || S.ready > 0.35);
      if (open) { st.seen += dt / STARE * (0.6 + 0.4 * Math.min(1, G.hand.noise)); st.calm = 0; if (!st.stare) { st.stare = 1; play('gorge-sweep', { volume: 0.9, rate: 0.6 }); G.emit('hurt', { kind: 'seen' }); } }
      else { st.calm += dt; st.seen = Math.max(0, st.seen - dt / 3.2); if (st.stare && st.calm > 1.15) st.stare = 0; }
      st.danger = clamp(st.seen, 0, 1);
      if (S.sc > 0.4 && arrival() < 1.6 || st.t > 0.8) G.hint('hide');
    }
    if (st.seen >= 1) { found(); return; }
    if (st.phase === 'locks') {
      if (alive() < 3) G.hintDone('hide');
      if (alive() < 2 && calm()) { go('hunt'); G.checkpoint(1); G.hint(G.gun.inp.mouse ? 'breath' : 'cancel'); st.u = 1.2; play('horn', { volume: 0.6, rate: 0.6 }); for (const [i, t] of FLOCK) moths.launch(i, t); }
    } else if (st.phase === 'hunt') {
      // one that got through has told where the rifle lies
      for (const m of moths.items) if (m.userData.over && !m.userData.told) { m.userData.told = true; st.seen = Math.min(0.85, st.seen + 0.4); }
      if (!alive() && !moths.alive() && calm()) { go('gaze'); G.checkpoint(2); G.hintDone('breath'); G.hintDone('cancel'); G.hint('last'); st.u = -1.6; st.seen = 0; G.loop('heart', 0.8); play('groan', { volume: 0.9, rate: 0.7 }); }
    }
  }
  function found() {
    go('lost');
    st.found = 1;
    G.stopLoop('heart', 0.6);
    play('horn', { volume: 0.8, rate: 0.9 });
    play('horn', { volume: 0.6, rate: 0.88, delay: 0.9 });
    G.fail('found');
  }
  function eyeStep(w) {
    if (st.phase === 'attract') return;
    if (!st.stare && st.phase !== 'lost') st.u += w;
    const want = st.phase === 'lost' ? 0 : st.stare ? 0 : path(st.phase, Math.max(st.u, 0)), d = wrap(want - T.head), most = (st.phase === 'gaze' ? 0.9 : st.stare ? 0.35 : 1.5) * w;
    T.head = wrap(T.head + clamp(d * (1 - Math.exp(-7 * w)), -most, most));
    T.pitch = (-6.7 + 2.4 * Math.sin(T.head) ** 2) * RAD;   // it looks a little higher where the pass is
    const open = st.phase === 'gaze' && Math.abs(T.head) < 0.16 ? 1 : 0;
    T.iris = damp(T.iris, open * (0.86 + 0.14 * Math.sin(S.w * 1.3)), open ? 1.8 : 3, w);
    T.power = damp(T.power, 1, 1.5, w);
    T.flare = 1 + 0.03 * Math.sin(S.w * 23) + (st.phase === 'gaze' ? 0.10 * Math.sin(S.w * 3.1) : 0);
    // the more is broken, the more light leaks into the ice below
    const n = 3 - alive();
    L.uInner.value.set(tower.AT.x, 408, tower.AT.z, 46 + n * 16);
    L.uInnerC.value.set(0.35, 0.95, 1.2).multiplyScalar((0.18 + n * 0.26) * (0.85 + 0.15 * Math.sin(S.w * 7)));
    if (st.phase === 'gaze' && R() < 0.35 * core.tier.many) { V1.set(tower.AT.x + (R() - 0.5) * 60, 440 + R() * 60, tower.AT.z - 14 - R() * 30); fx.blow(V1.x, V1.y, V1.z, 2, 5, -2, 2.2, 4, 4, SMOKE, { heat: R() < 0.4 ? 0.9 : 0.1, rise: 6, alpha: 0.8 }); }
    for (const r of T.rings) if (!r.alive && r.jam < 0.96 && w > 0) for (let i = 0; i < 3; i++) { const a = R() * 6.28; fx.spark(tower.AT.x + Math.cos(a) * 21, tower.lock(T.rings.indexOf(r), V1).y - 6, tower.AT.z + Math.sin(a) * 21, Math.cos(a) * 9, R() * 6, Math.sin(a) * 9, 0.8 + R(), 0.10); }
  }

  // ================================================================ the finish: the light goes out
  const wk = { real: 0, t: 0, cut: -1, base: vec(), to: vec(), hit: 0, quake: 0, dark: 0, roar: 0, spin: 0, open: 0, glass: 0 }, look = vec();
  function startFall() {
    S.cam = 'film';
    S.play = false;
    go('fall');
    G.finish();
    st.dead = 1;
    Object.assign(wk, { real: 0, t: 0, cut: -1, hit: 0, quake: 0, dark: 0, roar: 0, spin: 0, open: 0, glass: 0, leap: 0 });
    wk.base.copy(cam.position);
    wk.to.copy(T.lens);
    G.stopLoop('heart', 0.3);
    G.stopLoop('gorge-beam', 0.5);
    tower.loosen(true);
    const p = wk.to;
    fx.shock(p, 0.034);
    fx.flash(p.x, p.y, p.z, 190, [9, 11, 12], 0.5);
    fx.burst(p, V1.copy(T.dir).multiplyScalar(16), { n: 170, speed: 52, cold: 1, size: 0.15, fire: 0, dark: 0 });
    fx.burst(p, V1, { n: 60, speed: 40, size: 0.15, fire: 16, scale: 3.2, dark: 8 });
    shards.burst(p, V2.copy(T.dir).multiplyScalar(20), 40, 30, 1.3, 12);
    play('gorge-glass', { volume: 1 });
    play('burst', { volume: 0.9, rate: 0.6, delay: 0.1 });
  }
  const CUTS = [3.0, 7.6, 13.2], LEAP = [0, 0.9];   // s after the hit: two cuts and the last picture; and how much of the world each cut leaves out
  const rate = (r) => r < 1.1 ? lerp(0.08, 0.30, r / 1.1) : lerp(0.30, 1, sstep(1.1, 2.1, r));
  function fallStep(dt) {
    const r = wk.real += dt, w = dt * rate(r) + (wk.leap < 2 && r > CUTS[wk.leap] ? LEAP[wk.leap++] : 0), t0 = wk.t, t = wk.t += w;
    // out for a breath; then it comes back broken, whirls round, and burns in the ice while it sinks
    const out = 1 - sstep(0.02, 0.10, t) * (1 - sstep(0.62, 0.72, t)), flick = t < 5 ? 0.72 + 0.28 * Math.sign(Math.sin(t * 31) + Math.sin(t * 47) * 0.8) : 0.85 + 0.15 * Math.sin(t * 13);
    T.flare = out * flick * 1.35 * (1 - sstep(10.2, 13.4, t));
    T.head += w * (t < 0.6 ? 0.2 : lerp(2.6, 0.7, sstep(1, 7, t)));
    T.pitch = (-6 + 13 * Math.sin(t * 1.9) * sstep(0.6, 2, t)) * RAD;
    T.iris = 1;
    tower.uB.uTurn.value += w * 0.2;
    T.reach = 1500;
    tower.fallPose(film, t);
    // the crack of light runs down inside the pillar, then the glow follows the machine into the deep
    const down = sstep(0.7, split.js.open, t), y = t < split.js.open ? lerp(415, 60, down) : Math.max(-300, T.lens.y - 30);
    L.uInner.value.set(tower.AT.x, y, tower.AT.z, t < split.js.open ? 62 : 105);
    L.uInnerC.value.set(0.38, 1.0, 1.25).multiplyScalar((t < 0.6 ? 0.5 : 3.0) * (0.8 + 0.2 * flick) * (1 - sstep(11.0, 14.6, t)));
    if (t > split.js.open - 0.3 && !wk.open) { wk.open = 1; place.uHole.value.z = 1; pit.visible = true; play('collapse', { volume: 0.8, rate: 0.75 }); play('gorge-groan', { volume: 1, rate: 0.6 }); }
    if (t > 0.7 && t0 <= 0.7) { play('gorge-crack', { volume: 1, rate: 0.5 }); play('gorge-groan', { volume: 0.9, rate: 0.9 }); }
    if (t > 0.7 && t < split.js.open + 0.5 && R() < 60 * w) {
      const h = lerp(420, y, R()), s = R() < 0.5 ? -1 : 1;
      V1.set(tower.AT.x + (R() - 0.5) * 24, h, tower.AT.z + 34 + R() * 8);
      fx.blow(V1.x, V1.y, V1.z, s * (6 + R() * 8), -3, 9, 4, 8, 3.4, POWDER, { heat: -0.6, drag: 1, alpha: 0.75 });
      shards.shard(V1.x, V1.y, V1.z, s * (4 + R() * 12), 3 + R() * 6, 8 + R() * 9, 0.7 + R() * R() * 2.4, 8);
    }
    for (; wk.hit < film.hits.length && film.hits[wk.hit].t <= t; wk.hit++) {
      const h = film.hits[wk.hit];
      if (h.body >= split.js.ice || h.y > 60 || h.y < -12) continue;
      for (let k = 0; k < 3 * core.tier.many; k++) { const a = R() * 6.28; fx.blow(h.x + Math.cos(a) * 16, Math.max(h.y, 4), h.z + Math.sin(a) * 16, Math.cos(a) * 16, 14 + R() * 20, Math.sin(a) * 16, 11, 14, 5, POWDER, { heat: -0.7, drag: 0.6, alpha: 0.85 }); }
      if (wk.quake <= 0) { wk.quake = 0.45; G.kick(1.8, R() - 0.5); play('gorge-shatter', { volume: 0.75, rate: 0.5 + R() * 0.2 }); }
    }
    wk.quake -= dt;
    // powder that is thrown up around the hole; its throat stays open, so that one can follow the light down. The lamp shines on it from inside
    if (t > split.js.open + 0.8 && t < 13 && R() < core.tier.puffs / 100 * w * 60) { const a = R() * 6.28, q = 104 + R() * 34, o = 8 + R() * 18; fx.blow(tower.AT.x + Math.cos(a) * q, 1 + R() * 6, tower.AT.z + Math.sin(a) * q, Math.cos(a) * o, 13 + R() * 24 * (1 - sstep(8, 13, t)), Math.sin(a) * o, 9 + R() * 8, 12, 3.6 + R() * 1.6, POWDER, { heat: -0.6, drag: 0.6, alpha: 0.75 }); }
    if (t > 0.7 && T.flare > 0.05) { const k = T.flare * (t < split.js.open ? 0.5 : 1.15); fx.flash(T.lens.x, Math.max(T.lens.y, -60) + 6, T.lens.z, 250, [2.0 * k, 3.7 * k, 4.4 * k]); }
    fallCam(r, t);
    if (r > CUTS[2]) { S.cam = 'quiet'; go('quiet'); qt.t = 0; S.kick = S.kickV = 0; }
  }
  function fallCam(r, t) {
    const P = cam.position, tall = core.view.tall, C = tower.AT;
    let fov = 56, shake = sstep(0.1, 1, t) * 0.10, n;
    if (r < CUTS[0]) {
      // before the lens: it bursts, the light dies
      n = 0;
      const b = sstep(0, 3.0, r);
      V1.set(C.x + 118 - 20 * b, 528 + 6 * b, C.z + 92 + 34 * b);
      P.copy(wk.base).lerp(V1, sstep(0, 0.9, r));
      look.copy(wk.to).lerp(V2.set(C.x, 524, C.z), sstep(0.5, 2.6, r));
      fov = lerp(46, tall ? 70 : 62, b);
      if (r < 0.2) shake = 0.6;
    } else if (r < CUTS[1]) {
      // from the ice of the river: the whole tower, light running down through it
      n = 1;
      const q = (r - CUTS[0]) * 1.2, e = sstep(0, 5.6, q);
      P.set(C.x + (tall ? 232 : 262) - 14 * e, 34 + 26 * e, C.z + (tall ? 250 : 206));
      look.set(C.x + 4, lerp(tall ? 292 : 300, tall ? 170 : 150, sstep(1.8, 5.6, q)), C.z);
      fov = tall ? 82 : 78;
      shake = 0.12 + 0.35 * sstep(2, 5, q);
    } else {
      // beside it in the air: the camera follows the lamp down, until only its glow comes up out of the ice
      n = 2;
      const q = (r - CUTS[1]) * 1.15, e = sstep(0, 6.5, q);
      P.set(C.x + (tall ? 128 : 150) - 30 * e, lerp(330, 218, sstep(0, 5.0, q)), C.z + (tall ? 205 : 178) - 34 * e);
      V1.copy(T.lens).setY(Math.max(T.lens.y, -40));
      V1.lerp(V2.set(C.x + 4, 0, C.z + 4), sstep(2.6, 5.0, q));
      look.lerp(V1, wk.cut === 2 ? 0.10 : 1);
      fov = tall ? 68 : 62;
      shake = 0.16 * (1 - sstep(4, 6.5, q));
    }
    if (n !== wk.cut) { wk.cut = n; S.kick = S.kickV = 0; }
    const j = G.reduced ? 0 : shake;
    P.x += Math.sin(S.t * 37) * j;
    P.y += Math.sin(S.t * 43 + 1) * j + S.kick * 0.3;
    cam.up.set(G.reduced ? 0 : Math.sin(S.t * 0.5) * 0.02, 1, 0);
    cam.lookAt(look);
    cam.fov = fov * (tall ? 1 : 0.92);
  }
  // after it, and behind the card: the head of the tower lies at the edge of the hole on the ice, its light gropes over the river, weaker and weaker, and the ear rocks beside it like a plate. Penguins have come to look. Then the sun comes over the edge
  const qt = { t: 0, m: 0, a: 0 }, EAR = vec(), EQ = new THREE.Quaternion(), EW = new THREE.Quaternion(), EE = new THREE.Euler(), EARREST = [-Math.PI / 2, -0.41, 0], EARAT = [62, 9, -176];
  const LIES = vec(tower.AT.x - 14, 12.5, tower.AT.z - 150), REST = new THREE.Quaternion(), LOOKS = vec(-0.74, 0.20, 0.64).normalize(), HQ = new THREE.Quaternion();
  REST.setFromUnitVectors(V1.copy(EP).sub(tower.AT).setY(0).normalize(), LOOKS).premultiply(EQ.setFromAxisAngle(LOOKS, 0.62));
  const GUESTS = [[20, -118, 7.4, 0.6], [30, -124, 6.6, 0.9], [38, -117, 5.0, 0.3], [50, -127, 7.0, 1.0]].map(([x, z, k, turn]) => [tower.AT.x + x, 1.3, tower.AT.z + z, k, Math.atan2(LIES.x - tower.AT.x - x, LIES.z - tower.AT.z - z) + (turn - 0.7) * 0.5]);
  function quietStep(dt) {
    const t = qt.t += dt, tall = core.view.tall, e = sstep(0, 16, t), b = Math.sin(t * 0.12) * 1.2 * sstep(6, 16, t), C = tower.AT;
    if (t <= dt) { qt.a = 0; fx.clear(); place.life.guests = GUESTS; }      // a cut: what still smoked there belongs to another picture
    wk.t += dt;
    const beat = (0.16 + 0.84 * Math.max(0, Math.sin(t * 2.3 + 1.2)) ** 2) * (1 - sstep(7, 15, t)), flick = Math.sin(t * 31) + Math.sin(t * 47) * 0.8 > -1.2 ? 1 : 0.25;
    T.iris = 0.55; T.reach = 900;
    T.flare = 1.15 * beat * flick;
    tower.fallPose(film, wk.t);
    HQ.setFromAxisAngle(V1.set(0, 0, 1), 0.030 * Math.sin(t * 0.8)).multiply(EQ.setFromAxisAngle(V1.set(0, 1, 0), 0.05 * Math.sin(t * 0.37))).multiply(REST);
    tower.lieHead(LIES, HQ);
    L.uInner.value.set(C.x - 20, -60, C.z - 60, 190);
    L.uInnerC.value.set(0.38, 1.0, 1.25).multiplyScalar(0.85 * (0.6 + 0.4 * Math.sin(t * 0.9)) * (1 - 0.6 * sstep(8, 16, t)));
    fx.flash(T.lens.x + T.dir.x * 26, 26, T.lens.z + T.dir.z * 26, 150, [1.5 * T.flare, 2.6 * T.flare, 3.0 * T.flare]);
    // the ear rocks around its rim, lower and lower, quicker and quicker
    const lean = 0.40 * Math.exp(-t * 0.24);
    qt.a += dt * Math.min(16, 2.6 / Math.sqrt(lean + 0.02));
    EQ.setFromAxisAngle(V1.set(Math.cos(qt.a), 0, Math.sin(qt.a)), lean);
    tower.lay('dish', EAR.set(C.x + EARAT[0], EARAT[1] + 4 * Math.sin(lean), C.z + EARAT[2]), EQ.multiply(EW.setFromEuler(EE.set(...EARREST))));
    place.rise(sstep(1.0, 12.0, t) * 0.9);
    if ((qt.m -= dt) < 0) { qt.m = 0.8; const a = R() * 6.28, q = R() * 80; fx.blow(C.x + Math.cos(a) * q, 2 + R() * 10, C.z - 30 + Math.sin(a) * q * 0.6, 2, 5 + R() * 5, -2, 10 + R() * 8, 3, 7, POWDER, { heat: -0.8, alpha: 0.16, drag: 0.1 }); }
    if (R() < dt * 5) { V1.set(LIES.x + (R() - 0.5) * 20, 30 + R() * 10, LIES.z + 8); fx.blow(V1.x, V1.y, V1.z, 1.5, 6 + R() * 4, 0, 2.2, 3.2, 4.5, SMOKE, { heat: R() < 0.3 ? 0.8 : 0, rise: 4, alpha: 0.6 }); if (R() < 0.5) for (let i = 0; i < 6; i++) fx.spark(V1.x, V1.y, V1.z, (R() - 0.5) * 16, 4 + R() * 12, 4 + R() * 9, 0.7 + R() * 0.6, 0.09); }
    if (tall) { cam.position.set(C.x - 34 + b, 78 + e * 8, C.z + 66 + e * 6); look.set(C.x - 18, 26, C.z - 150); cam.fov = 58; }
    else { cam.position.set(C.x - 26 + b, 66 + e * 8, C.z + 34 + e * 6); look.set(C.x - 8, 27, C.z - 150); cam.fov = 48; }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    if (t > 1.0) G.end();
  }

  // ================================================================ the last ride: up the beam, into the eye
  const LONG = {
    film: true, slow: 0.03, arc: 4, side: 1.0, rate: 0.7, follow: true, aim: (out) => tower.heart(out),
    keys: (D) => [[0, 40], [0.85, 44.5], [1.35, 80], [1.9, 230], [2.4, 262], [2.9, 276], [3.3, 330], [3.8, D - 160], [4.3, D - 62], [5.3, D - 12], [6.0, D]],
    cams: [[0, -2.5, 0.30, 1.9, 40], [0.8, -2.7, 0.55, 0.7, 42], [1.4, -1.0, 0.62, -4.6, 66], [2.4, 0.9, -0.25, -4.8, 58], [2.9, 1.1, -0.1, -4.8, 56], [3.3, 0.4, 0.75, -4.6, 72], [4.3, -0.9, 0.7, -4.6, 70], [4.9, -1.0, 0.35, -5.0, 56], [5.5, -0.75, 0.42, -5.4, 50], [6.0, 0.4, 0.5, -6.4, 50]]
  };

  // ================================================================ before the game: it turns in the blue hour, for ever
  function attract(dt) {
    st.attract += dt;
    const t = st.attract, tall = core.view.tall, sway = Math.sin(t * 0.055), rise = Math.sin(t * 0.043 + 1);
    T.power = damp(T.power, 1, 1.2, dt);
    T.head = wrap(1.2 - t * 0.27);
    T.pitch = -5.5 * RAD;
    L.uInner.value.set(tower.AT.x, 408, tower.AT.z, 60);
    L.uInnerC.value.set(0.35, 0.95, 1.2).multiplyScalar(0.45);
    if (tall) { cam.position.set(28 + sway * 20, 452 + rise * 10, -92 + Math.cos(t * 0.04) * 16); look.set(tower.AT.x + 6, 470, tower.AT.z); cam.fov = 58; }
    else { cam.position.set(-20 + sway * 30, 462 + rise * 12, -110 + Math.cos(t * 0.04) * 20); look.set(tower.AT.x + 10, 462, tower.AT.z); cam.fov = 46; }
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    G.aside();
  }

  return {
    id: 'c4', own, targets, st, tower, light: 'blue', help: 1.0, windMarks: 1, pause: 0.5, bells, path, arrival, get cut() { return { n: wk.cut, seconds: wk.real }; }, get danger() { return st.danger; }, get stage() { return st.phase; },
    count(s) { if (st.phase === 'gaze' || st.dead) { s.targets = 1; s.targetsLeft = st.dead ? 0 : 1; } else if (st.phase === 'hunt') { s.targets = 4; s.targetsLeft = alive() + Math.min(3, moths.items.reduce((n, m) => n + (m.userData.state === 'on' || m.userData.state === 'wait' ? 1 : 0), 0)); } else { s.targets = 3; s.targetsLeft = alive(); } },
    wind: (w) => 1.5 + Math.sin(w * 0.13 + 2) * 0.9, slowmo: () => lerp(1, 0.42, st.slow), pulse: (t) => st.phase === 'gaze' ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, story, aimTargets,
    blocked(t, dirB, p) { fx.flash(p.x, p.y, p.z, 40, [5, 3.4, 2]); },
    ride: (t) => t.kind === 'eye' ? LONG : t.kind === 'hunter' && moths.alive() === 1 && t.dist > 200 ? SHORT : null,
    /** a good player only starts when there is time enough before the light comes back, and goes down when it comes */
    ready: (t) => t.kind === 'eye' ? T.iris > 0.4 : arrival() > 3.4 && !st.stare && (t.kind !== 'hunter' || t.dist < 560),
    hide: () => S.play && st.phase !== 'gaze' && arrival() < 0.85,
    move(w) {
      if (S.cam !== 'film' && S.cam !== 'quiet') { eyeStep(w); tower.step(w); }
      moths.step(w);
      mothLamps();
      shards.step(w);
      flags.step(w, S.wind);
      for (const b of bells) b.step(w);
    },
    begin(n) {
      Object.assign(st, { phase: ['locks', 'hunt', 'gaze'][n], t: 0, u: n === 0 ? TURN * 0.5 + 1.2 : n === 1 ? 1.2 : -1.6, danger: 0, lit: 0, seen: 0, stare: 0, calm: 9, slow: 0, passes: 0, wasLit: false, dead: 0, found: 0 });
      tower.reset();
      shards.clear();
      snowed.closed();
      pit.visible = false;
      place.duck = 0;
      place.life.guests = null;
      T.power = 1;
      T.head = path(st.phase, Math.max(st.u, 0));
      const k = n && st.keep;
      T.rings.forEach((r, i) => { const on = n === 0 || n === 1 && (k ? k[i] : i === 1); r.alive = on; if (flip) r.v *= -1.15; if (!on) { r.jam = 1; r.v = 0; } else if (n) r.v *= 1.3; });
      moths.items.forEach((m, i) => { m.userData.told = false; moths.set(i, 'wait'); });
      if (n === 1) for (const [i, t] of FLOCK) moths.launch(i, t + 0.8);
      if (n === 2) G.loop('heart', 0.8);
      for (let i = 0; i < 14; i++) place.snow.curtain(i, V1.set(0, -500, 0), 1, 1, 0);
      for (const b of bells) b.reset(n > 0);
      place.setLight('blue');
      FX.uExp.value = place.light.exposure;
      tower.pose();
      aimTargets();
    },
    remember(n) { if (n === 1) st.keep = T.rings.map((r) => r.alive); },
    frame() {
      const tall = core.view.tall, y = G.gun.yawOf(tower.AT);
      if (st.phase === 'gaze') return { y: y + (tall ? 0 : 5 * RAD), p: 3.4 * RAD };
      return { y: y + (tall ? 1.5 : 9) * RAD, p: (tall ? -5 : 0.5) * RAD };
    },
    film: fallStep, quiet: quietStep, attract, opening: { hero(t, P, K) { const C = tower.AT; P.set(C.x + 92 - t * 10, 520 + t * 7, C.z + 128 + t * 4); K.set(C.x, 522, C.z); return core.view.tall ? 64 : 50; } },
    lamps(glow) {
      moths.lamps(glow);
      const tw = 0.8 + 0.2 * Math.sin(S.w * 5);
      for (const t of tLock) if (t.ring_.alive && !T.fallen) { const open = tower.covered(t.k, 0) ? 0.10 : 1; glow(tower.lock(t.k, V1), 4.6, 3.0 * open * tw, 0.85 * open * tw, 0.10, 8); }
      if (!T.fallen) { glow(V1.set(0, 187, 8).applyMatrix4(tower.root), 5, 2.2 * tw, 0.5 * tw, 0.07, 3); if (T.iris > 0.3) glow(tower.heart(V1), 12, (2.0 + 1.4 * G.beat(S.t)) * T.iris, (0.55 + 0.4 * G.beat(S.t)) * T.iris, 0.07, 14); }
      // the lens, seen by whoever it looks at
      const p = T.power * T.flare, f = clamp(V1.copy(cam.position).sub(T.lens).normalize().dot(T.dir), 0, 1), k = (f ** 90 * 1.5 + f ** 8 * 0.35) * (S.cam === 'flight' ? 0.22 : S.sc > 0.5 ? 0.30 * (1 - T.iris) : 1) + 0.10 * (1 - T.iris);
      if (p > 0.02) glow(T.lens, 30 + 60 * f ** 60, 1.6 * k * p, 1.95 * k * p, 2.1 * k * p, 6);
    },
    look(visible) {
      tower.look(S.cam === 'film' ? 0.30 : S.cam === 'quiet' ? 3 : 0.62);
      moths.look(visible);
      for (const b of bells) visible(b.mesh, true, 3, 0);
    },
    shadowAt(out) { if (S.cam === 'quiet') { out.copy(LIES); return 90; } out.copy(tower.AT).setY(st.dead ? 220 : 470); return st.dead ? 260 : 130; },
    sounds() {
      const off = Math.abs(T.head), near = Math.exp(-((off / 0.5) ** 2));
      return { ...place.sounds(), 'gorge-beam': [S.cam === 'film' || st.dead ? 0 : (0.10 + 0.34 * near) * T.power, 0.85 + 0.25 * near, clamp(-T.head * 0.6, -0.8, 0.8)], rotor: moths.sound() };
    },
    dispose() {
      G.stopLoop('gorge-beam', 0.2);
      place.life.guests = null;
      place.duck = 0;
      place.uHole.value.z = 0;
      tower.dispose();
      place.front.show(true);
      own.dispose();
    }
  };
}
