// The machines of c15 and how they move: iron woodpeckers on ropes that hammer at the dam, toads that breathe through a pipe and hop along the old road, the auger, a drill as big as a church on two hulls.
// Every one of them lives by the height of the lake (valley-lake.js). Models: valley/machines.bin (dev/canyon-sniper/valley/make_machines.py). Who is hit and what counts is in mission-dam.js.
import * as THREE from 'three';
import { TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { createRopes } from './ropes.js';
import { FULL, damZ } from './valley-lake.js';

const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ONE = vec(1, 1, 1), XAX = vec(1, 0, 0), ZAX = vec(0, 0, 1), RED = { 2: ['#dc2a14', 0.15, 0.40] }, ORANGE = { 2: ['#ff7d12', 0.1, 0.42], 10: ['#a8380c', 0.2, 0.42] }, SHIP = 1.35;      // SHIP: how much larger the auger is than its model
export const WATERY = [0.52, 0.60, 0.63];

export function createDamMachines(G, own, pack) {
  const { core, metals, fx, R, S, place, play } = G, { lake, built } = place, J = pack.js, V = vec(), V2 = vec(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), E = new THREE.Euler();
  own.pack(pack);
  // in the grey of the storm the machines are what shines: they take more light from the sky than anything else, and it is warm
  const lit = { uAmbSky: { value: vec() } }, mat = metals.metal(own, { CUT: 1 }, { uKit: metals.kitWith(RED), ...lit }), toadMat = metals.metal(own, { CUT: 1 }, { uKit: metals.kitWith(ORANGE), ...lit }), all = [];
  /** a machine out of parts that hang on one root. add(name, [x, y, z], { reach }) -> mesh; pose(mesh, x, y, z, turn) in the space of the root */
  const rig = (o = {}) => {
    const r = { on: false, root: new THREE.Matrix4(), p: vec(), q: new THREE.Quaternion(), parts: [], heat: 1, ...o };
    r.add = (name, at = [0, 0, 0], reach = 6) => { const m = metals.machine(own, pack, name, o.mat || mat); Object.assign(m.userData, { local: new THREE.Matrix4().makeTranslation(...at), home: at, pos: vec(), sand: 0.12, seed: R(), reach, free: false }); r.parts.push(m); return m; };
    r.pose = (m, x, y, z, q) => m.userData.local.compose(V.set(x, y, z), q, ONE);
    r.turn = (m, q) => m.userData.local.compose(V.set(...m.userData.home), q, ONE);
    r.at = (v, out) => out.set(...v).applyMatrix4(r.root);
    r.set = () => { r.root.compose(r.p, r.q, r.size || ONE); for (const m of r.parts) { if (m.userData.free) continue; m.matrix.multiplyMatrices(r.root, m.userData.local); m.matrixWorld.copy(m.matrix); m.userData.pos.setFromMatrixPosition(m.matrix); m.userData.heat = r.heat; } };
    all.push(r);
    return r;
  };
  const spray = (p, k = 1) => place.splash(V2.copy(p), k), later = (p) => G.later(p) * 0.4;

  // ================================================================ woodpeckers. a: angle on the dam, len: length of the rope
  const CRANE = [-13.5, -5.6, 6.6, 13.5, 21.4], cranes = built.cranes;
  const birds = CRANE.map((a, i) => {
    const b = rig({ i, a, kind: 'bird', len: 27 + (i * 7) % 12, from: vec(), to: vec(), side: 0, sideTo: 0, out: 0, st: 'off', t: 0, nod: 0, cover: 0, armed: false, v: vec(), w: vec(), hits: 0 });
    b.body = b.add('bird', [0, 0, 0], 8); b.head = b.add('bird_head', J.bird.head, 6); b.wings = [b.add('bird_wing', J.bird.wing, 6), b.add('bird_wing2', [-J.bird.wing[0], J.bird.wing[1], J.bird.wing[2]], 6)]; b.shield = b.add('bird_shield', [0, 4.9, 1.9], 3);
    return b;
  });
  // what is too small for the mirror and for a shadow
  const trifles = [...birds.flatMap((b) => [b.head, ...b.wings, b.shield])]; for (const m of trifles) { m.userData.top = 0; lake.sunk.push(m); }
  for (const b of birds) for (const m of [b.head, ...b.wings, b.shield]) m.userData.caster.removeFromParent();
  const ropes = createRopes(own, birds.map((b) => ({ from: b.from, to: b.to, slack: 1.0, thick: 0.28 })), { links: 14 });
  /** where bird b hangs, T seconds from now: its place on the wall and how far it has swung off */
  function hang(b, T = 0) {
    const t = b.t + T, S_ = b.st === 'swing' ? sstep(0, 1, t / b.dur) : 1, side = lerp(b.side, b.sideTo, S_), out = b.st === 'swing' ? Math.sin(Math.PI * clamp(t / b.dur, 0, 1)) * 11 : 0, a = b.a + side, len = b.len;
    built.on(a, built.dam.top + 5.4 - len - 5.7, 4.6 + out + 1.2 * Math.sin(b.i + 1), b.p); b.yaw = a * Math.PI / 180; b.lean = out * 0.045; b.tilt = b.st === 'swing' ? (b.sideTo - b.side) * -0.035 * Math.sin(Math.PI * clamp(t / b.dur, 0, 1)) : 0; return b.p;
  }
  const pose = (b) => { b.q.setFromEuler(E.set(b.lean, b.yaw, b.tilt, 'YXZ')); b.turn(b.head, Q.setFromAxisAngle(XAX, b.nod)); const f = b.flap || 0; b.turn(b.wings[0], Q.setFromAxisAngle(ZAX, f)); b.turn(b.wings[1], Q.setFromAxisAngle(ZAX, -f)); const c = b.armed ? b.cover : 0; b.pose(b.shield, lerp(-2.3, 0, c), lerp(4.4, 4.9, c), lerp(1.2, 2.05, c), Q.setFromAxisAngle(YUP, (1 - c) * -1.1)); b.set(); };
  function birdStep(b, w) {
    if (!b.on) return;
    b.t += w;
    if (b.st === 'hammer') {
      // six blows, then it swings somewhere else. crack() hears of every blow
      const n = b.t * 4.6, k = n - Math.floor(n), beat = Math.floor(n); hang(b); b.nod = 0.16 - 0.75 * Math.sin(Math.min(k * 1.9, 1) * Math.PI) * (n < 7 ? 1 : 0); b.lean += b.nod * -0.03;
      if (beat !== b.beat && beat > 0 && n < 8) { b.beat = beat; const p = b.at(J.bird.beak, V); machines.crack?.(b, p); if (R() < 0.8) { for (let i = 0; i < 5; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 9, 2 + R() * 7, 3 + R() * 9, 0.4 + R() * 0.4, 0.05); fx.blow(p.x, p.y, p.z, (R() - 0.5) * 3, 1, 3, 0.7, 2, 1.1, [0.40, 0.39, 0.36], { alpha: 0.5 }); if (R() < 0.35) fx.scrap(3, p.x, p.y, p.z, (R() - 0.5) * 5, 2, 4 + R() * 3, 0.5, 4); } if (b.i === machines.loud) place.voice.say('valley-peck', { volume: 0.28, rate: 0.9 + 0.1 * b.i, delay: later(b.p), pan: G.pan(b.p) }); }
      b.cover = damp(b.cover, 0, 12, w);
      if (b.t > 1.55 + 0.25 * (b.i % 3)) { b.st = 'swing'; b.t = 0; b.beat = 0; b.side = b.sideTo; b.sideTo = clamp((R() - 0.5) * 3.4, -1.7, 1.7); if (Math.abs(b.sideTo - b.side) < 0.7) b.sideTo = -b.side || 1.1; b.dur = 1.7 + R() * 0.5; }
    } else if (b.st === 'swing') { hang(b); b.nod = damp(b.nod, -0.2, 6, w); b.cover = damp(b.cover, 1, 10, w); if (b.t > b.dur) { b.st = 'hammer'; b.t = 0; b.beat = 0; b.side = b.sideTo; } }
    else if (b.st === 'fall') {
      // cut loose. how: 'stone' straight down, 'wings' it tries to fly, 'skip' it swings by its last thread first
      if (b.how === 'wings') { b.flap = 1.15 + 0.7 * Math.sin(b.t * 21); b.v.y += (-9.8 + 8.6 * Math.max(0, 1 - b.t / 4.2)) * w; b.turnY = damp(b.turnY || 0, 1.3 * b.way, 1.2, w); V.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)); b.v.x += (V.x * 24 - b.v.x) * w * 0.9; b.v.z += (V.z * 24 - b.v.z) * w * 0.9; b.yaw += b.turnY * w; b.tilt = damp(b.tilt, b.way * -0.6 + 0.2 * Math.sin(b.t * 9), 3, w); b.lean = damp(b.lean, 0.9, 2, w); b.nod = 0.4 * Math.sin(b.t * 17); }
      else { b.v.y -= 9.81 * w; b.lean += b.w.x * w; b.tilt += b.w.z * w; b.flap = damp(b.flap || 0, 1.4, 3, w); }
      b.p.addScaledVector(b.v, w);
      if (b.p.y < lake.at(b.p.x, b.p.z) - 1) { b.st = 'sink'; b.t = 0; spray(b.p, 2.2); G.kick(1.4, 0); play('wave', { volume: 0.8, rate: 1.0, delay: later(b.p), pan: G.pan(b.p) }); b.v.multiplyScalar(0.12); }
    } else if (b.st === 'sink') { b.p.addScaledVector(b.v, w); b.p.y -= 2.6 * w; b.lean += 0.25 * w; b.heat = Math.max(0, 1 - b.t * 0.7); if (R() < w * 5 && b.t < 5) fx.blow(b.p.x + (R() - 0.5) * 3, lake.level + 0.3, b.p.z + (R() - 0.5) * 3, 0, 2, 0, 0.5, 1.4, 0.8, WATERY, { alpha: 0.6 }); if (b.t > 7) b.on = false; }
    pose(b);
    // the rope: from the end of the arm to the shackle
    const k = b.a * Math.PI / 180; b.from.copy(built.on(b.a, built.dam.top + 4.7, 13.7)); if (b.st !== 'fall' && b.st !== 'sink') b.at(J.bird.hang, b.to);
  }

  // ================================================================ toads. s: metres along the old road
  const W = place.street, LEN = W.length / 3 * 3 - 6, N = W.length / 3;
  const road = (s, out) => { const u = clamp(s / 3, 0, N - 1.01), i = u | 0, f = u - i; out.set(lerp(W[i * 3], W[i * 3 + 3], f) / 20, lerp(W[i * 3 + 1], W[i * 3 + 4], f) / 20, lerp(W[i * 3 + 2], W[i * 3 + 5], f) / 20); out.yaw = Math.atan2(-(W[i * 3 + 3] - W[i * 3]), -(W[i * 3 + 5] - W[i * 3 + 2])); return out; };
  const HOP = 13, PIPE = 10.2, REFUGE = vec(56, 404.6, -466), toads = [0, 1, 2].map((i) => {
    const t = rig({ i, kind: 'toad', mat: toadMat, s: 0, from: 0, st: 'off', t: 0, yaw: 0, up: 0, under: 0, roll: 0, vy: 0, tuck: 0, jaw: 0, dead: false, high: vec() });
    t.body = t.add('toad', [0, 0, 0], 10); t.arms = [t.add('toad_arm', J.toad.arm, 5), t.add('toad_arm2', [-J.toad.arm[0], J.toad.arm[1], J.toad.arm[2]], 5)]; t.legs = [t.add('toad_leg', J.toad.leg, 6), t.add('toad_leg2', [-J.toad.leg[0], J.toad.leg[1], J.toad.leg[2]], 6)];
    t.pipe = t.add('toad_pipe', [0, 2.7, -1], 9); t.charge = t.add('charge', J.toad.charge, 5); t.belly = t.add('toad_belly', J.toad.belly, 5);
    for (const m of [...t.arms, ...t.legs, t.pipe, t.belly, t.charge]) { m.userData.top = 0; lake.sunk.push(m); trifles.push(m); }
    return t;
  });
  /** how high its breath stands over the ground it sits on */
  const breath = (t) => t.p.y + PIPE;
  function toadPose(t, w) {
    const air = t.st === 'hop' ? Math.sin(Math.PI * clamp(t.t / t.dur, 0, 1)) : 0, sit = t.st === 'float' ? 0.5 + 0.35 * Math.sin(t.t * 3) : 0, l = air * 1.25 + sit;
    t.tuck = damp(t.tuck, l, 14, w || 1);
    for (const [k, m] of t.legs.entries()) t.turn(m, Q.setFromAxisAngle(XAX, t.tuck * 1.05).multiply(Q2.setFromAxisAngle(ZAX, (k ? 1 : -1) * t.tuck * 0.25)));
    for (const [k, m] of t.arms.entries()) t.turn(m, Q.setFromAxisAngle(XAX, -t.tuck * 0.8 + (t.st === 'float' ? 0.5 * Math.sin(t.t * 5 + k * 2) : 0)));
    t.q.setFromEuler(E.set((t.st === 'hop' ? 0.34 * Math.cos(Math.PI * clamp(t.t / t.dur, 0, 1)) : 0) + (t.pitch || 0), t.yaw, t.roll, 'YXZ')); t.set();
  }
  const thump = (t, k) => { const y = t.p.y, wet = lake.level > y - 0.4; G.kick(0.35 * k, 0); for (let i = 0; i < 5 * core.tier.many + 1; i++) fx.blow(t.p.x + (R() - 0.5) * 8, y + 0.5, t.p.z + (R() - 0.5) * 9, (R() - 0.5) * 9, 2 + R() * (wet ? 8 : 3), (R() - 0.5) * 9, 1.0, 3, 1.5, wet ? WATERY : [0.20, 0.20, 0.15], { alpha: 0.6, fall: wet ? 8 : 1, drag: 1 }); if (k > 1 || R() < 0.4) place.voice.say('valley-toad', { volume: 0.22, rate: 0.95 + 0.1 * t.i, delay: later(t.p) + 0.2, pan: G.pan(t.p) }); play('crash', { volume: 0.10, rate: 0.8 + 0.08 * t.i, delay: later(t.p), pan: G.pan(t.p) }); };
  function toadStep(t, w) {
    if (!t.on) return;
    t.t += w; const y = lake.at(t.p.x, t.p.z), P = V;
    if (t.st === 'wake') { road(t.s, P); t.p.set(P.x, lerp(P.y - 11, P.y, sstep(0, 2.4, t.t)), P.z); t.yaw = P.yaw; t.heat = sstep(0.4, 2, t.t); if (R() < w * 14) fx.blow(t.p.x + (R() - 0.5) * 12, P.y, t.p.z + (R() - 0.5) * 12, 0, 3, 0, 1.2, 3, 1.6, [0.17, 0.17, 0.12], { alpha: 0.7, fall: 3 }); if (t.t > 2.6) { t.st = 'sit'; t.t = 0; } }
    else if (t.st === 'sit' || t.st === 'hop') {
      if (t.st === 'hop') {
        const k = clamp(t.t / t.dur, 0, 1); road(lerp(t.from, t.goal, k), P); t.s = lerp(t.from, t.goal, k); t.p.copy(P).setY(P.y + Math.sin(Math.PI * k) * 5.4); t.yaw += clamp(P.yaw - t.yaw, -2 * w, 2 * w);
        if (k >= 1) { t.st = 'sit'; t.t = 0; t.p.y = P.y; thump(t, 1); }
      } else {
        // it waits before deep water: it only goes where its breath stays dry
        road(t.s, P); t.p.copy(P); const next = road(Math.min(t.s + HOP, LEN), V2), ok = next.y + PIPE > lake.level + 0.6 || lake.fall < -0.5; t.jaw = Math.max(0, Math.sin(S.w * 2 + t.i)) ** 6;
        if (t.s >= LEN - 1) { t.st = 'door'; t.t = 0; } else if (t.t > 0.75 + 0.12 * t.i && ok) { t.st = 'hop'; t.t = 0; t.from = t.s; t.goal = Math.min(t.s + HOP, LEN); t.dur = 0.95; }
        // water up to its shoulders while it is still in the village: up to the roof of the town hall
        else if (lake.level > P.y + 6 && t.s < 62 && lake.level < breath(t)) { t.st = 'climb'; t.t = 0; t.high.copy(t.p); t.perch = vec(REFUGE.x - 7 + t.i * 7, REFUGE.y, REFUGE.z + (t.i - 1) * 2); }
      }
      if (t.st !== 'climb') { t.under = y > breath(t) ? t.under + w : Math.max(0, t.under - w); if (t.under > 0.15 && R() < w * 16) fx.blow(t.p.x + (R() - 0.5) * 2, y + 0.3, t.p.z + (R() - 0.5) * 2, 0, 3, 0, 0.6, 1.8, 0.8, WATERY, { alpha: 0.75 }); if (t.under > 1.0) turnOver(t); }
    } else if (t.st === 'climb' || t.st === 'down') {
      const k = sstep(0, 1, t.t / 1.5), a = t.st === 'climb' ? t.high : t.perch, b = t.st === 'climb' ? t.perch : t.high; t.p.lerpVectors(a, b, k); t.p.y += Math.sin(Math.PI * k) * 14; if (t.t > 1.5) { thump(t, 2); t.st = t.st === 'climb' ? 'roof' : 'sit'; t.t = 0; if (t.st === 'roof') place.voice.say('valley-toad', { volume: 0.4, delay: later(t.p) }); }
    } else if (t.st === 'roof') { t.p.copy(t.perch); if (lake.level < 389.5 && t.t > 1.5 + t.i) { t.st = 'down'; t.t = 0; } }
    else if (t.st === 'float') {
      // on its back, the lamp in its belly to the sky; after a while it finds its feet again
      t.roll = damp(t.roll, Math.PI, 3.2, w); const up = y + 1.9 + 0.35 * Math.sin(t.t * 1.7); t.p.y = damp(t.p.y, up, 2.6, w); t.yaw += 0.10 * w; t.p.x += 0.5 * w; t.pitch = 0.10 * Math.sin(t.t * 1.3);
      if (t.t > t.lasts || lake.level < t.p.y - 9) { t.st = 'right'; t.t = 0; }
    } else if (t.st === 'right') { t.roll = damp(t.roll, 0, 4, w); road(t.s, P); t.p.lerp(P, 1 - Math.exp(-2.2 * w)); t.pitch = 0; if (t.t > 1.6) { t.p.copy(P); t.roll = 0; t.st = 'sit'; t.t = 0; t.under = 0; t.yaw = P.yaw; } }
    else if (t.st === 'door') { road(LEN, P); t.p.copy(P); t.yaw = P.yaw; machines.fuse?.(t); }
    else if (t.st === 'sunk') { t.p.y -= 2.4 * w; t.pitch += 0.12 * w; t.heat = Math.max(0, t.heat - w); if (t.t > 7) t.on = false; }
    toadPose(t, w);
  }
  function turnOver(t) { t.st = 'float'; t.t = 0; t.under = 0; t.lasts = 9.5; place.voice.say('valley-toad', { volume: 0.6, rate: 0.8, delay: later(t.p), pan: G.pan(t.p) }); for (let i = 0; i < 9; i++) fx.blow(t.p.x + (R() - 0.5) * 9, lake.level + 0.4, t.p.z + (R() - 0.5) * 9, (R() - 0.5) * 3, 3 + R() * 5, (R() - 0.5) * 3, 1.2, 3, 1.4, WATERY, { alpha: 0.7, fall: 6 }); lake.ring(t.p.x, t.p.z, 0.8); }

  // ================================================================ the auger
  const LOOP = [[-425, -650], [-330, -648], [-262, -636], [-204, -582], [-196, -500], [-176, -410], [-128, -336], [-64, -300], [-14, -320], [4, -384], [2, -450], [-2, -520], [-4, -600], [-2, -700], [0, -786], [-10, -812], [-60, -806], [-140, -776], [-214, -722]], RUN = [[4, -384], [2, -450], [-2, -520], [-3, -600], [-1, -700], [0, -800], [0, -880]];
  const curve = (pts, closed) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => vec(x, 0, z)), closed, 'centripetal'); c.arcLengthDivisions = 400; return { c, L: c.getLength() }; };
  // the first point is the mouth of the side valley: it comes from there once and then goes round and round through the others
  const comes = curve(LOOP.slice(0, 4), false), round = curve(LOOP.slice(2), true);
  /** where a hull can sit down: x, z, how far around, height, name. used: flattened by it already */
  const SHALLOWS = [{ id: 'roofs', x: 4, z: -446, r: 42, y: 398.6 }, { id: 'bank', x: -262, z: -636, r: 42, y: 391.4 }, { id: 'road', x: -2, z: -690, r: 105, y: 380.2, wide: 24 }];
  const A = rig({ kind: 'auger', size: vec(SHIP, SHIP, SHIP), st: 'off', t: 0, s: 0, v: 0, yaw: 0, spin: 0, ring: 0, tip: 0, hearts: [], way: null, bank: 0, shake: 0 });
  A.hull = A.add('auger', [0, 0, 0], 34); A.drill = A.add('auger_drill', J.auger.drill, 14); A.eye = A.add('auger_ring', J.auger.ring, 6); A.hearts = J.auger.hearts.map((h, i) => ({ m: A.add('auger_heart', h, 3), at: h, small: true, a: Math.atan2(h[2] - 2, h[0]), off: false }));
  const DRAFT = 3.3 * SHIP, SPIN = 1.25, depthAt = (x, z) => { let y = lake.floor(x, z); for (const q of SHALLOWS) if (!q.used && Math.hypot((x - q.x) / (q.wide || q.r), (z - q.z) / q.r) < 1) y = Math.max(y, q.y); return lake.level - DRAFT - y; };
  const under = (x, z) => SHALLOWS.find((q) => !q.used && Math.hypot((x - q.x) / (q.wide || q.r), (z - q.z) / q.r) < 1);
  const onWay = (w, s, out) => { const u = w === round ? ((s / w.L) % 1 + 1) % 1 : clamp(s / w.L, 0, 1); w.c.getPointAt(u, out); w.c.getTangentAt(u, V2); out.yaw = Math.atan2(-V2.x, -V2.z); return out; };
  /** is the gap of the ring before heart h, T seconds of the world from now? */
  const open = (h, T = 0) => { const a = ((A.ring + SPIN * T - h.a) % TAU + TAU) % TAU; return Math.min(a, TAU - a) < 0.62; };
  function augerStep(w) {
    if (!A.on) return;
    A.t += w; const P = V, y = lake.at(A.p.x, A.p.z); A.ring += (A.st === 'stuck' ? SPIN : 0.5) * w; A.spin += (A.st === 'stuck' ? 9 : 2.2 + A.v * 0.12) * w;
    if (A.st === 'come' || A.st === 'round') {
      // it brakes for water that is too shallow, but slowly, as ships do: what lies less than some sixty metres before it when the lake falls, it runs onto. If it has stopped in time it waits, and blows its horn
      const dry = (m) => { onWay(A.way, A.s + m, P); return depthAt(P.x, P.z) < 0.4; }, want = (dry(85) || dry(50)) && depthAt(A.p.x, A.p.z) > 0.2 ? 0 : A.speed; A.wait = want ? 0 : (A.wait || 0) + w; if (A.wait > 2.5) { A.wait = -4; play('horn', { volume: 0.4, rate: 0.6, delay: later(A.p) }); }
      const was = A.yaw; A.v = damp(A.v, want, want ? 0.8 : 0.35, w); if (!want && A.v < 2) A.v = 0; A.s += A.v * w; onWay(A.way, A.s, P); A.p.x = P.x; A.p.z = P.z; A.yaw += clamp(Math.atan2(Math.sin(P.yaw - A.yaw), Math.cos(P.yaw - A.yaw)), -0.5 * w, 0.5 * w); A.bank = damp(A.bank, clamp((A.yaw - was) / (w || 1) * 0.35, -0.12, 0.12), 2, w);
      if (A.st === 'come' && A.s > A.way.L - 2) { A.way = round; A.s = 0; A.st = 'round'; }
      A.p.y = damp(A.p.y, y, 5, w); A.tip = damp(A.tip, 0, 2.5, w);
      const q = under(A.p.x, A.p.z); if (q && depthAt(A.p.x, A.p.z) < 0) { A.st = 'stuck'; A.t = 0; A.q0 = q; A.lasts = 11; machines.aground?.(q); }
      // at the foot of the dam it drills
      if (A.st === 'round' && Math.hypot(A.p.x, A.p.z + 806) < 22) { A.st = 'drill'; A.t = 0; }
    } else if (A.st === 'drill') { A.v = damp(A.v, 0, 3, w); A.p.y = damp(A.p.y, y, 5, w); const k = sstep(0, 1.4, A.t) * sstep(7.2, 6.0, A.t); A.p.z = -806 - 5 * k; A.p.x = damp(A.p.x, 0, 1, w); A.yaw = damp(A.yaw, 0, 3, w); A.spin += 10 * k * w; if (k > 0.8) machines.bore?.(w, A.at([0, 8, -42], V)); if (A.t > 7.4) { A.st = 'round'; A.t = 0; A.s += 30; } }
    else if (A.st === 'stuck') {
      // it stands on its nose (or lies on its side): the belly to the rifle
      A.v = damp(A.v, 0, 5, w); A.tip = damp(A.tip, 1.16, 1.5, w); A.shake = 0.02 * Math.sin(A.t * 23) * Math.exp(-(A.t % 1.7) * 2); const across = Math.abs(Math.sin(A.yaw)), h = A.q0.y + lerp(24, 15, across) * SHIP; A.p.y = damp(A.p.y, h, 1.7, w);
      // its drill goes on in roofs and stone: sparks and tiles fly round its nose
      if (A.t > 0.8 && w > 0) { A.at([0, 0, -40], V); const y0 = Math.max(V.y, lake.level); for (let i = 0; i < 3; i++) if (R() < w * 34) fx.spark(V.x + (R() - 0.5) * 9, y0 + 1, V.z + (R() - 0.5) * 9, (R() - 0.5) * 44, 8 + R() * 26, (R() - 0.5) * 30 + 8, 0.7 + R() * 0.8, 0.13); if (R() < w * 11) { fx.scrap(R() < 0.6 ? 4 : 3, V.x + (R() - 0.5) * 8, y0 + 1, V.z + 4, (R() - 0.5) * 30, 12 + R() * 16, (R() - 0.3) * 20, 0.8 + R() * 1.3, 6); if (R() < 0.35) lake.ring(V.x + (R() - 0.5) * 34, V.z + (R() - 0.5) * 34, 0.3); } if (R() < w * 7) fx.blow(V.x + (R() - 0.5) * 12, y0, V.z + 3, (R() - 0.5) * 9, 6 + R() * 6, 4, 1.6, 5, 1.0, WATERY, { alpha: 0.45, fall: 8 }); }
      if (A.t > A.lasts && lake.level - DRAFT > A.q0.y - 1 || A.t > A.lasts + 9 || A.go) { A.go = false; A.st = 'free'; A.t = 0; A.q0.used = true; machines.afloat?.(); }
    } else if (A.st === 'free') { A.tip = damp(A.tip, 0, 1.6, w); A.p.y = damp(A.p.y, y, 1.5, w); if (A.t > 2.2) { A.st = 'round'; A.t = 0; A.v = 4; } }
    else if (A.st === 'mad') { onWay(run, A.s, P); A.v = damp(A.v, A.speed, 0.9, w); A.s += A.v * w; const k = 1 - Math.exp(-1.4 * w); A.p.x += (P.x - A.p.x) * k; A.p.z += (P.z - A.p.z) * k; A.yaw += clamp(Math.atan2(Math.sin(P.yaw - A.yaw), Math.cos(P.yaw - A.yaw)), -0.9 * w, 0.9 * w); A.p.y = damp(A.p.y, y, 5, w); A.tip = damp(A.tip, 0, 2.5, w); }
    augerPose(w);
  }
  const run = curve(RUN, false);
  function augerPose(w = 0) {
    A.q.setFromAxisAngle(XAX, -A.tip + (A.shake || 0) * (A.st === 'stuck' ? 1 : 0) + (A.pitch || 0)).multiply(Q2.setFromEuler(E.set(0.012 * Math.sin(S.w * 0.9), A.yaw, A.bank + 0.018 * Math.sin(S.w * 0.7 + 1), 'YXZ')));
    A.turn(A.drill, Q.setFromAxisAngle(ZAX, A.spin)); A.turn(A.eye, Q.setFromAxisAngle(YUP, -A.ring)); for (const h of A.hearts) h.m.userData.local.makeScale(0.92 / SHIP, 0.92 / SHIP, 0.92 / SHIP).setPosition(...h.at); A.set(); for (const h of A.hearts) h.m.userData.heat = h.off ? 0 : A.st === 'stuck' ? 1.2 : 0.5;
    if (w > 0 && A.on && A.st !== 'over') {
      // smoke from two funnels, and the wave it pushes. When it charges the wind takes the smoke away: nobody may lose the golden weight behind it
      A.puff = (A.puff || 0) - w; if (A.puff < 0) { const mad = A.st === 'mad'; A.puff = mad ? 0.11 : 0.15; for (const f of J.auger.funnels) { A.at(f, V); fx.blow(V.x, V.y, V.z, mad ? 13 : 1.5, mad ? 1.5 : 6 + R() * 3, mad ? 9 : 0, 1.9, mad ? 4 : 5, mad ? 1.3 : 3.2, [0.13, 0.12, 0.12], { rise: mad ? 0 : 2.5, drag: 0.5, alpha: 0.7, heat: mad ? 0.7 : 0.15 }); } }
      if (A.v > 5 && (A.wake = (A.wake || 0) - w) < 0) { A.wake = 0.11; for (const s of [-13.5, 13.5]) { A.at([s, 0, -24], V); fx.blow(V.x, lake.level + 0.5, V.z, (R() - 0.5) * 5, 2.5 + R() * 3, (R() - 0.5) * 5, 1.3, 4, 1.3, WATERY, { alpha: 0.55, fall: 6 }); } if (R() < 0.10) lake.ring(A.p.x, A.p.z, 0.5); }
    }
  }

  const machines = {
    birds, toads, auger: A, ropes, cranes, road, breath, LEN, PIPE, SHALLOWS, open, turnOver, run, comes, round, augerPose, toadPose, info: J, all, loud: 0,
    crack: null, fuse: null, bore: null, aground: null, afloat: null,
    /** lets bird b go. how: stone, wings, skip. way: -1 or 1 */
    drop(b, how, way) { b.st = 'fall'; b.t = 0; b.how = how; b.way = way; b.v.set(Math.sin(b.yaw) * (how === 'skip' ? 13 : 5) + way * 2, how === 'wings' ? 3 : 1, Math.cos(b.yaw) * (how === 'skip' ? 13 : 5)); b.w.set(how === 'skip' ? 2.6 : 0.5, 0, way * (how === 'skip' ? 0.6 : 1.4)); b.turnY = 0; ropes.cut(b.i, 'to', 1.4); },
    step(w) { for (const b of birds) birdStep(b, w); if (birds.some((b) => b.on) || machines.slack > 0) { machines.slack = birds.some((b) => b.on) ? 3 : machines.slack - w; ropes.step(w); } for (const t of toads) toadStep(t, w); augerStep(w); },
    look(visible) {
      lit.uAmbSky.value.copy(core.U.uAmbSky.value).multiplyScalar(1.55); lit.uAmbSky.value.x += 0.30; lit.uAmbSky.value.y += 0.16; lit.uAmbSky.value.z += 0.05;
      ropes.mesh.visible = birds.some((b) => b.on);
      const bare = core.view.W * core.view.DPR < 1600 && S.cam === 'eye' && !G.gun.glass();      // so far away on a phone a bird is ten dots high: its body is enough
      for (const b of birds) for (const m of b.parts) visible(m, b.on && (m !== b.shield || b.armed) && (m === b.body || !bare), m.userData.reach, 0.11);
      for (const t of toads) for (const m of t.parts) visible(m, t.on, m.userData.reach, 0.12);
      for (const m of A.parts) visible(m, A.on, m.userData.reach, m === A.hull ? 0.15 : 0.11);
    },
    reset() { ropes.reset(); for (const b of birds) Object.assign(b, { on: false, st: 'off', t: 0, flap: 0, side: 0, sideTo: 0, heat: 1, cover: 0, armed: false, tilt: 0, beat: 0 }); for (const t of toads) Object.assign(t, { on: false, st: 'off', t: 0, s: 0, roll: 0, pitch: 0, under: 0, heat: 1, dead: false }); for (const q of SHALLOWS) q.used = false; Object.assign(A, { on: false, st: 'off', t: 0, tip: 0, v: 0, pitch: 0, q0: null, go: false, bank: 0, heat: 1 }); for (const h of A.hearts) h.off = false; },
    hang: (b, T) => { hang(b, T); return b.p; }, pose, dispose() { lake.sunk = lake.sunk.filter((m) => !trifles.includes(m)); },
  };
  return machines;
}
