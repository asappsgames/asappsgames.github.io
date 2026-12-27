// How machines end: every one in its own way, by where and how it was hit. The missions say what happens to theirs (WAYS in each file), here are the means: a machine torn in two with a glowing edge, wheels and
// rings that roll on, lanterns that fall, bottles that go up like rockets, small second bangs, lightning, and now and then a joke.
// way() picks the ending: the middle of the ring has several that take turns, the left, the right, the top and the bottom each have their own, so that one learns what a shot does. Nothing here changes who is
// hit, what counts or when; unknown kinds simply get nothing. Sounds: only the common ones, at other speeds.
import * as THREE from 'three';
import { TAU, clamp, damp, sstep } from './core.js';
import { SMOKE, SPRAY, DUST } from './fx.js';
import { createTumbler } from './bodies.js';

const SHAPE = { ring: 0, wheel: 1, cog: 2, lamp: 3, spring: 4, bottle: 5, chute: 6 }, EACH = 10, MOST = 30;
const STEAM = [0.42, 0.45, 0.47], SNOW = [0.62, 0.68, 0.76], CLOUD = [0.92, 0.72, 0.74], SALTY = [0.60, 0.555, 0.55];

export function createDeaths(G) {
  const { S, core, fx, metals, R } = G, base = core.base, V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), S1 = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a) => (R() - 0.5) * 2 * a;
  const play = (name, p, volume, rate = 1, delay = 0) => G.play(name, { volume, rate, delay: delay + Math.min(G.later(p) * 0.5, 1.4), pan: G.pan(p) });

  // ================================================================ where it was hit
  const last = { t: null, x: 0, y: 0, close: 1, dist: 0, at: -9 }, turn = new Map(), was = new Map();
  let now = 0, joked = false;
  /** the game says it for every hit, just before the mission hears of it. hole: in the ring, x to the right, y down, 1 = on the ring */
  function mark(t, dist, close, hole) { Object.assign(last, { t, dist, close: close ?? 0, x: hole?.[0] || 0, y: hole?.[1] || 0, at: S.t }); }
  /** heart, left, right, top or low, as one saw it in the glass. '' for one that goes with a chain */
  function spot(t) {
    if (last.t !== t || S.t - last.at > 0.3) return '';
    if (last.close < 0.42) return 'heart';
    return Math.abs(last.x) > Math.abs(last.y) ? (last.x < 0 ? 'left' : 'right') : last.y < 0 ? 'top' : 'low';
  }
  /** table: { heart: [...], side or left and right: [...], top: [...], low: [...] }. The same place gives the same kind of end; where there are several they take turns, never the same twice */
  function way(key, table, t) {
    if (D.force) return D.force;
    const s = spot(t), all = [...new Set(Object.values(table).flat())], list = !s ? all : table[s] || (s === 'left' || s === 'right') && table.side || table.heart || all, k = key + s;
    if (!turn.has(k)) turn.set(k, Math.floor(R() * list.length));
    let n = turn.get(k);
    if (list.length > 1 && list[n % list.length] === was.get(key)) n++;
    turn.set(k, n + 1);
    was.set(key, list[n % list.length]);
    return list[n % list.length];
  }
  /** -1 or 1: the side it was hit on, in the world: to the right as one looks is +1 */
  const side = (t) => spot(t) ? (last.x < 0 ? -1 : 1) : R() < 0.5 ? -1 : 1;
  /** now and then, at most once in a run and never among the first hits */
  function joke(odds = 0.16) {
    if (D.fun === true) return true;
    if (joked || S.hits < 3 || D.force || R() > odds) return false;
    return joked = true;
  }

  // ================================================================ later, in the time of the world
  const queue = [];
  const after = (sec, f) => { queue.push({ t: now + sec, f }); };

  // ================================================================ the ground, and what lies on it
  const place = () => G.place, WATER = { canyon: 3, ravine: 1.3, city: 225 };
  /** the height of water or cloud under p, or null where something can lie still */
  function wet(p) {
    const P = place(), y = WATER[P.id];
    if (P.lake) { const h = P.lake.at?.(p.x, p.z) ?? P.lake.level; return (P.solid || P.ground)(p.x, p.z) < h ? h : null; }      // a place whose water rises and falls
    if (y != null) return P.ground(p.x, p.z) < y + 1.5 ? y : null;
    if (P.id === 'fjord') { const h = P.SEA + clamp(P.swell?.at(p.x, p.z) || 0, -6, 6); return P.ground(p.x, p.z) < h + 3 ? h : null; }
    if (P.id === 'needles') return P.ground(p.x, p.z) < P.SEA + 8 ? P.SEA + 2 : null;
    return null;
  }
  function splash(x, y, z, k = 1) {
    const id = place().id, n = Math.ceil(9 * k * core.tier.many);
    if (id === 'needles') { for (let i = 0; i < n; i++) fx.blow(x + rnd(3 * k), y + 2, z + rnd(3 * k), rnd(4 * k), 5 + R() * 6 * k, rnd(4 * k), 2.6 * k, 5 * k, 2.4, CLOUD, { heat: -0.9, drag: 1.1, alpha: 0.5 }); return; }
    for (let i = 0; i < n; i++) fx.blow(x + rnd(1.6 * k), y, z + rnd(1.6 * k), rnd(4 * k), (6 + R() * 9) * Math.sqrt(k), rnd(4 * k), 1.0 * k, 2.6 * k, 1.5, SPRAY, { fall: 10, alpha: 0.8, heat: -0.6, drag: 0.4 });
    for (let i = 0; i < 16 * k; i++) { const a = R() * TAU, s = (2 + R() * 7) * Math.sqrt(k); fx.spark(x, y + 0.4, z, Math.cos(a) * s, (7 + R() * 11) * Math.sqrt(k), Math.sin(a) * s, 0.8 + R() * 0.8, 0.09, 2); }
  }
  /** the ground feels it: a ring of dust, snow or spray, if it is near enough below. r: how far it runs */
  function skirt(p, r = 12) {
    const g = place().ground(p.x, p.z), w = wet(p), y = w ?? g; if (p.y - y > r * 1.5 || y < -200) return;
    fx.skirt(p.x, y, p.z, r, w != null ? SPRAY : dirt(), w != null);
  }
  const dirt = () => ({ gorge: SNOW, chasm: SALTY, needles: SALTY })[place().id] || DUST;

  // ================================================================ sights
  /** a small second bang */
  function pop(p, v = V3.set(0, 0, 0), k = 1, { cold = 0, loud = 1, dark = 1 } = {}) {
    fx.burst(p, v, { n: 46 * k, speed: 26 * Math.sqrt(k), size: 0.09 * Math.sqrt(k), fire: Math.ceil(5 * k), scale: 0.9 * Math.sqrt(k), dark: Math.round(2 * dark * k), cold });
    fx.flash(p.x, p.y, p.z, 40 + 34 * k, cold ? [4, 8, 9] : [9, 4.6, 1.6]);
    play('burst', p, 0.5 * loud * Math.min(1.4, Math.sqrt(k)), 1.55 / k ** 0.25);
  }
  /** a flower of sparks, all as fast as each other: the shape a firework has */
  function peony(p, v, { n = 90, speed = 26, cold = 0, life = 1.3, w = 0.09 } = {}) {
    n *= core.tier.many;
    for (let i = 0; i < n; i++) {
      const u = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, q = Math.sqrt(1 - u * u), s = speed * (0.92 + R() * 0.16);
      fx.spark(p.x, p.y, p.z, v.x + Math.cos(a) * q * s, v.y + u * s + 3, v.z + Math.sin(a) * q * s, life * (0.7 + R() * 0.5), w, cold);
    }
  }
  /** lightning from a to b */
  function arc(a, b, { n = 22, w = 0.12, wild = 0.16 } = {}) {
    const l = a.distanceTo(b), P = V1.copy(a), J = V2;
    for (let i = 1; i <= n; i++) {
      J.lerpVectors(a, b, i / n); const f = Math.sin(Math.PI * i / n) * l * wild; J.x += rnd(f); J.y += rnd(f); J.z += rnd(f);
      for (let k = 0; k < 3; k++) { const u = k / 3; fx.spark(P.x + (J.x - P.x) * u, P.y + (J.y - P.y) * u, P.z + (J.z - P.z) * u, (J.x - P.x) * 1.5, (J.y - P.y) * 1.5 + 1, (J.z - P.z) * 1.5, 0.12 + R() * 0.16, w, 1); }
      P.copy(J);
    }
    fx.flash(b.x, b.y, b.z, 70, [3, 8, 10]);
  }
  /** what something leaves behind on its way */
  function smoke(p, v, how, k) {
    if (how === 'steam') { fx.blow(p.x, p.y, p.z, v.x * 0.25 + rnd(1.5), v.y * 0.2, v.z * 0.25 + rnd(1.5), 0.8 * k, 3.2 * k, 1.7, STEAM, { heat: -0.5, rise: 3, drag: 1.4, alpha: 0.7 }); return; }
    if (how !== 'sparks') fx.blow(p.x, p.y, p.z, v.x * 0.25, v.y * 0.25, v.z * 0.25, (how === 'thin' ? 0.55 : 1.15) * k, (how === 'thin' ? 1.3 : 2.3) * k, how === 'fire' ? 2.0 : 3.2, SMOKE, { heat: how === 'fire' ? 1.7 : how === 'thin' ? 0.15 : 0.7, rise: 2, drag: 1.4, alpha: how === 'thin' ? 0.6 : 0.95 });
    if (how === 'thin') return;
    for (let i = 0; i < 2; i++) fx.spark(p.x, p.y, p.z, v.x * 0.6 + rnd(6 * k), v.y * 0.5 + R() * 7, v.z * 0.6 + rnd(6 * k), 0.6 + R() * 0.7, 0.05 * Math.sqrt(k));
  }
  /** something that moves by itself leaves a trail for a while. at: () => its place */
  const trails = [];
  function trail(at, { how = 'smoke', sec = 2, k = 1, every = 0.06 } = {}) { if (!at()) return; trails.push({ at, how, k, every, t: 0, end: now + sec, p: vec().copy(at()), v: vec() }); }

  /** a hole that hisses: steam (or fire) shoots out at at() in the direction dir, a vector or a function of the time that fills one */
  function jet(at, dir, { sec = 2.5, k = 1, fire = false, speed = 26 } = {}) { const p = at(); if (p) trails.push({ at, how: fire ? 'fire' : 'steam', k, every: 0.032, t: 0, end: now + sec, from: now, sec, p: p.clone(), v: vec(), dir, fire, speed }); }

  // ================================================================ small things of our own: rings, wheels, cogs, lanterns, springs, bottles, a parachute
  const insts = (() => {
    const parts = [], add = (g, mat, tint = 0.5, turn_ = null, at = null) => { if (turn_) g.applyQuaternion(Q1.setFromEuler(new THREE.Euler(...turn_))); if (at) g.translate(...at); parts.push([g.index ? g.toNonIndexed() : g, mat, tint]); };
    const pack = () => {
      const n = parts.reduce((k, [g]) => k + g.attributes.position.count, 0), A = new Int16Array(n * 4), N = new Int8Array(n * 4), C = new Uint8Array(n * 4); let j = 0;
      for (const [g, mat, tint] of parts) { const p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < p.count; i++, j++) { const m = typeof mat === 'function' ? mat(i) : mat; A.set([p.getX(i) * 32000, p.getY(i) * 32000, p.getZ(i) * 32000], j * 4); N.set([q.getX(i) * 127, q.getY(i) * 127, q.getZ(i) * 127, 0], j * 4); C.set([235, m * 16 + 8, tint * 255, 0], j * 4); } g.dispose(); }
      parts.length = 0;
      const o = base.keep(new THREE.BufferGeometry());
      o.setAttribute('position', new THREE.BufferAttribute(A, 4, true)); o.setAttribute('aN', new THREE.BufferAttribute(N, 4, true)); o.setAttribute('aC', new THREE.BufferAttribute(C, 4, true));
      return o;
    };
    const T = THREE, geos = [];
    // the duct of a rotor with its blades. Its axis is z, like that of everything that rolls
    add(new T.TorusGeometry(0.86, 0.12, 7, 26), 1); for (let i = 0; i < 3; i++) add(new T.BoxGeometry(1.6, 0.16, 0.03), 0, 0.6, [0.35, 0, i * TAU / 6]); add(new T.CylinderGeometry(0.17, 0.17, 0.26, 10), 1, 0.5, [Math.PI / 2, 0, 0]); geos.push(pack());
    // a wheel with a rim and spokes
    add(new T.TorusGeometry(0.88, 0.10, 6, 26), 0, 0.7); for (let i = 0; i < 4; i++) add(new T.BoxGeometry(1.7, 0.13, 0.08), 0, 0.35, [0, 0, i * TAU / 8]); add(new T.CylinderGeometry(0.22, 0.22, 0.34, 10), 1, 0.5, [Math.PI / 2, 0, 0]); geos.push(pack());
    // a cog wheel
    add(new T.TorusGeometry(0.62, 0.15, 5, 20), 1, 0.6); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; add(new T.BoxGeometry(0.22, 0.20, 0.20), 1, 0.6, [0, 0, a], [Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0]); } for (let i = 0; i < 2; i++) add(new T.BoxGeometry(1.2, 0.13, 0.12), 1, 0.4, [0, 0, i * TAU / 4]); geos.push(pack());
    // a lantern: a cage of brass around a light
    add(new T.IcosahedronGeometry(0.42, 1), 5, 0.9); for (let i = 0; i < 3; i++) add(new T.TorusGeometry(0.56, 0.05, 4, 16), 1, 0.5, [0, i * TAU / 6, 0]); add(new T.TorusGeometry(0.50, 0.08, 5, 16), 1, 0.5, [Math.PI / 2, 0, 0], [0, -0.42, 0]); add(new T.ConeGeometry(0.42, 0.36, 10), 1, 0.4, null, [0, 0.72, 0]); geos.push(pack());
    // a spring
    { class Coil extends T.Curve { getPoint(t, o = vec()) { const a = t * TAU * 5.5; return o.set(Math.cos(a) * 0.34, (t - 0.5) * 1.7, Math.sin(a) * 0.34); } } add(new T.TubeGeometry(new Coil(), 84, 0.055, 5), 7, 0.6); geos.push(pack()); }
    // a bottle of steam
    add(new T.CylinderGeometry(0.30, 0.30, 1.2, 12), 9, 0.5); add(new T.SphereGeometry(0.30, 12, 5, 0, TAU, 0, Math.PI / 2), 9, 0.5, null, [0, 0.6, 0]); add(new T.CylinderGeometry(0.13, 0.20, 0.24, 8), 1, 0.4, null, [0, -0.70, 0]); add(new T.TorusGeometry(0.31, 0.04, 4, 14), 1, 0.4, [Math.PI / 2, 0, 0], [0, 0.25, 0]); geos.push(pack());
    // a parachute with a small lantern under it
    { const g = new T.SphereGeometry(0.96, 16, 5, 0, TAU, 0, 1.2).toNonIndexed(); g.scale(1, 0.72, 1); g.translate(0, 0.28, 0); const p = g.attributes.position; add(g, (i) => { const k = i - i % 3, x = p.getX(k) + p.getX(k + 1) + p.getX(k + 2), z = p.getZ(k) + p.getZ(k + 1) + p.getZ(k + 2); return Math.floor((Math.atan2(z, x) / TAU + 1) * 8) & 1 ? 11 : 2; }, 0.7);
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6, A = vec(Math.cos(a) * 0.88, 0.54, Math.sin(a) * 0.88), B = vec(0, -0.76, 0), l = A.distanceTo(B), b = new T.BoxGeometry(0.012, l, 0.012); b.applyQuaternion(Q1.setFromUnitVectors(UP, V1.copy(A).sub(B).normalize())); b.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); add(b, 14, 0.2); }
      add(new T.IcosahedronGeometry(0.11, 1), 5, 0.9, null, [0, -0.87, 0]); add(new T.ConeGeometry(0.13, 0.09, 8), 1, 0.4, null, [0, -0.75, 0]); geos.push(pack()); }
    const mat = metals.metal(base, { SCRAP: 1 });
    mat.uniforms.uSand.value = 0.2;
    return geos.map((g) => { const m = new THREE.InstancedMesh(g, mat, EACH); base.keep(m); base.add(m); m.frustumCulled = false; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.onBeforeRender = () => { mat.uniforms.uQ.value.set(0, 0, 0, 1); mat.uniformsNeedUpdate = true; }; return m; });
  })();

  // ================================================================ everything that falls by itself
  const tumble = createTumbler(G);
  const bodies = [], torn = new Set(), homes = new Map();      // homes: how a machine stood before it was ours; after "Try again" it stands there again
  let mine = null, twins = [];
  const gone = (o) => { if (!o.over) { o.over = true; o.off?.(); } };
  /** o: { kind (one of SHAPE) or m (a machine's mesh), p, q, v, w, r: how high it lies (or box: Vector3, half its size, for something big), k: size, c: its middle in its own space, g, drag, trail, life, bounce, heavy, glow, thrust, chute, land(o, hard) } */
  function body(o) {
    if (bodies.length >= MOST) gone(bodies.shift());
    const b = { r: 1, k: 1, g: 9.81, drag: 0.06, life: 14, bounce: 0.28, heavy: 0.6, puff: 0, loud: 0, hits: 0, rest: 0, t: 0, spin: 0, roll: false, tilt: 0, ...o, p: o.p.clone(), v: o.v.clone(), w: (o.w || V1.set(rnd(4), rnd(4), rnd(4))).clone(), q: (o.q || Q1.identity()).clone() };
    if (b.m) {
      const u = b.m.userData;
      if (!homes.has(b.m)) homes.set(b.m, { pos: u.pos, m: b.m.matrix.clone(), heat: u.heat });
      u.pos = b.p.clone();      // its place may be shared with something that stays where it is
    }
    bodies.push(b);
    return b;
  }
  /** throws one of the small things: fling('wheel', p, v, { k: size, w: spin, ... }) */
  const fling = (kind, p, v, o = {}) => body({ kind, p, v, r: (kind === 'chute' ? 0.9 : kind === 'spring' ? 0.5 : kind === 'lamp' ? 0.55 : 0.95) * (o.k || 1), q: Q2.set(rnd(1), rnd(1), rnd(1), rnd(1)).normalize(), ...o });
  /** tears a machine in two. n: [x, y, z] across which plane, in the space of the model, at: how far from its middle. Returns the mesh of the other half (what lies beyond), standing where the first one stands */
  const turns = (g) => {
    // which way round its triangles go: 1 if their front is outside. Looked up once for each model, from the volume they enclose
    if (g.userData.turns) return g.userData.turns;
    const p = g.attributes.position, I = g.index?.array; let v = 0;
    if (I) for (let i = 0; i < I.length; i += 3) { V1.fromBufferAttribute(p, I[i]); V2.fromBufferAttribute(p, I[i + 1]); V3.fromBufferAttribute(p, I[i + 2]); v += V1.dot(V2.cross(V3)); }
    return g.userData.turns = v < 0 ? -1 : 1;
  };
  function tear(m, n, at = 0, { rag = 0.8, hot = 1 } = {}) {
    const own = G.mission.own;
    if (mine !== own) { mine = own; twins = []; }
    let b = twins.find((q) => q.userData.free && q.material === m.material);
    if (!b) { b = metals.twin(own, m); twins.push(b); }
    const a = m.userData, u = b.userData, N = vec(...n).normalize();
    Object.assign(u, { near: a.near, far: a.far, roll: a.roll, heat: a.heat, sand: a.sand, seed: a.seed, flash: 0, free: false, pos: vec() });
    a.cut = { n: N, w: at, rag, side: 1, hot, turn: turns(a.near) };
    u.cut = { ...a.cut, side: -1 };
    torn.add(m);
    b.matrix.copy(m.matrix);
    b.matrixWorld.copy(m.matrix);
    u.pos.setFromMatrixPosition(m.matrix);
    return b;
  }
  /** in one piece again: whoever uses a machine a second time says so */
  function whole(m) {
    const h = homes.get(m), u = m.userData;
    u.cut = null;
    torn.delete(m);
    if (!h) return;
    homes.delete(m);
    if (h.pos) u.pos = h.pos;
    u.heat = h.heat;
    m.matrix.copy(h.m);
    m.matrixWorld.copy(h.m);
    for (const b of bodies) if (b.m === m) gone(b);
  }
  /** a machine, or one half of it, falls from where it stands. c: [x, y, z] the middle of what falls, in the space of the model */
  function part(m, { c = [0, 0, 0], ...o }) {
    m.matrix.decompose(V1, Q1, S1);
    const size = S1.x || 1, C = vec(...c), p = V2.copy(C).multiplyScalar(size).applyQuaternion(Q1).add(V1).clone(), u = m.userData;
    if (torn.has(m) || u.cut) o.off ||= () => { if (u.cut?.side === -1) u.free = true; };
    return body({ m, p, q: Q1.clone(), C, k: size, r: 1.5, ...o });
  }
  function stepBody(b, w) {
    b.t += w;
    if (b.wet) { b.v.multiplyScalar(Math.exp(-2.6 * w)); b.v.y -= 2.2 * w; b.p.addScaledVector(b.v, w); b.life -= w; if (b.p.y < b.wet - 3 * b.r - 4 || b.life < 0) gone(b); turnIt(b, w * 0.4); return; }
    // flying
    const th = b.thrust;
    if (th && b.t < th.t) {
      const k = b.t * th.wob; V1.set(Math.sin(k) * 0.42, 1, Math.cos(k * 0.83) * 0.42).normalize();
      b.v.addScaledVector(V1, th.a * w); b.v.multiplyScalar(Math.exp(-1.1 * w));
      if ((th.puff = (th.puff || 0) - w) < 0) { th.puff = 0.028; V2.copy(V1).multiplyScalar(-1); fx.blow(b.p.x + V2.x * b.r, b.p.y + V2.y * b.r, b.p.z + V2.z * b.r, V2.x * 16 + b.v.x * 0.2, V2.y * 16 + b.v.y * 0.2, V2.z * 16 + b.v.z * 0.2, 0.7 * b.r, 2.6, 1.5, STEAM, { heat: 0.7, drag: 1.6, alpha: 0.8 }); for (let i = 0; i < 3; i++) fx.spark(b.p.x, b.p.y - b.r, b.p.z, rnd(6), -14 - R() * 16, rnd(6), 0.4 + R() * 0.5, 0.08); }
    } else {
      if (th && !th.over) { th.over = true; th.end?.(b); if (b.over) return; }
      b.v.y -= b.g * w;
    }
    if (b.sail && b.t < b.sail) b.v.y += b.g * 0.80 * w;      // a disc that spins flat carries itself for a while
    if (b.chute) {
      const f = b.down ? 0 : sstep(0, 0.7, b.t);
      b.v.x = damp(b.v.x, S.wind * 0.55 + Math.sin(b.t * 0.9) * 1.6, 1.4 * f, w); b.v.z = damp(b.v.z, Math.cos(b.t * 0.7) * 1.2, 1.4 * f, w); b.v.y = damp(b.v.y, -5.2, 3.2 * f, w);
      b.q.setFromAxisAngle(V1.set(0, 0, 1), Math.sin(b.t * 1.7) * 0.26).multiply(Q1.setFromAxisAngle(UP, b.t * 0.5));
    } else b.v.multiplyScalar(Math.exp(-b.drag * w));
    b.each?.(b, w);
    if (b.over) return;
    if (b.box) {
      // something as big as a wagon: a box with corners against the ground (bodies.js)
      const hard = tumble(b, b.box, w, b.how), water = wet(b.p);
      if (hard > 6) b.land?.(b, hard, false);
      if (!b.over && b.trail && b.rest < 0.4 && (b.puff -= w) < 0) { b.puff = 0.06; smoke(b.p, b.v, b.trail, b.k0 || 2); if (b.t > (b.burns || 6)) b.trail = null; }
      if (!b.over && water != null && b.p.y < water + b.box.y * 0.6 && !b.swum) { b.swum = true; splash(b.p.x, water, b.p.z, 2.6); G.thud('crash', b.p, 0.35, 1.2); b.v.multiplyScalar(0.3); }
      if (b.p.y < -90) gone(b);
      return;
    }
    b.p.addScaledVector(b.v, w);
    if (!b.roll && !b.chute) turnIt(b, w);
    if (b.trail && !b.rest && (b.puff -= w) < 0) { b.puff = 0.055; smoke(b.p, b.v, b.trail, b.k0 || Math.min(2, b.r * 0.7)); if (b.t > (b.burns || 6)) b.trail = b.trail === 'thin' ? null : 'thin'; }
    const g = place().ground(b.p.x, b.p.z);
    if (b.p.y < -80 || (g < -200 && b.p.y < 0)) { gone(b); return; }
    const water = b.p.y < 420 || place().id === 'fjord' ? wet(b.p) : null;
    if (water != null && b.p.y < water + b.r * 0.3) {
      b.wet = water || 0.01; b.life = 4; b.trail = null; b.sail = 0;
      splash(b.p.x, water, b.p.z, clamp(b.r * 0.6, 0.35, 2.2));
      if (place().id === 'fjord') play('fjord-splash', b.p, 0.35, 1.3); if (b.glow) b.glow.end = b.t + 1.2;
      b.land?.(b, -b.v.y, true);
      b.v.multiplyScalar(0.25);
      return;
    }
    const low = b.p.y - b.r - g;
    if (low < 0 && low > -26 - b.r) touch(b, g, w);
    else if (low <= -26 - b.r) { b.life -= w * 4; }      // inside a wall: let it go
    else if (b.roll && low > 0.7) { b.roll = false; b.w.copy(V1.set(-b.v.z, 0, b.v.x).normalize()).multiplyScalar(-b.v.length() / b.r); }
    if (b.rest > 0) { b.life -= w * 1; }
    if ((b.life -= w) < 0) gone(b);
  }
  const turnIt = (b, w) => { const l = b.w.length(); if (l > 1e-3) b.q.premultiply(Q1.setFromAxisAngle(V1.copy(b.w).multiplyScalar(1 / l), l * w)).normalize(); };
  function touch(b, g, w) {
    const P = place(), gx = (P.ground(b.p.x + 3, b.p.z) - P.ground(b.p.x - 3, b.p.z)) / 6, gz = (P.ground(b.p.x, b.p.z + 3) - P.ground(b.p.x, b.p.z - 3)) / 6, N = V3.set(-gx, 1, -gz).normalize(), vn = b.v.dot(N);
    b.p.y = Math.max(b.p.y, g + b.r * (b.flat ? 0.25 : 1));
    if (vn < 0) {
      const hard = -vn;
      b.v.addScaledVector(N, -vn * (1 + b.bounce));
      if (hard > 3 && now > b.loud) {
        b.loud = now + 0.22; b.hits++;
        fx.dust(b.p.x, g, b.p.z, Math.ceil(clamp(hard * 0.16 * b.r, 1, 6)), clamp(0.5 * b.r + hard * 0.03, 0.6, 5) * (b.heavy + 0.4), 1, dirt());
        for (let i = 0; i < 6 * core.tier.many; i++) fx.spark(b.p.x, g + 0.4, b.p.z, b.v.x * 0.5 + rnd(9), 3 + R() * hard * 0.6, b.v.z * 0.5 + rnd(9), 0.4 + R() * 0.6, 0.06);
        if (b.hits < 5) play(b.heavy > 1 ? 'crash' : b.tone || 'clang', b.p, clamp(hard * 0.018, 0.08, 0.45) * (b.heavy > 1 ? 1 : 0.8), b.heavy > 1 ? 1.35 : (b.pitch || 1.0) * (0.75 + R() * 0.3) * (1 + 0.12 * b.hits));
        b.land?.(b, hard, false);
        if (b.over) return;
      }
      if (b.chute) { b.down = true; b.chute = false; b.v.set(0, 0, 0); b.g = 0; b.rest = 0.01; b.sag = 0.001; play('bell', b.p, 0.10, 1.9); return; }
    }
    if ((b.kind === 'ring' || b.kind === 'wheel' || b.kind === 'cog') && !b.flat) { rollIt(b, gx, gz, w); return; }
    // friction, and it begins to roll the way it goes
    b.v.x -= gx * 4.5 * w; b.v.z -= gz * 4.5 * w;
    const f = Math.exp(-(1.1 + 1.6 * (1 - Math.min(1, b.v.length() / 9))) * w), u = Math.hypot(b.v.x, b.v.z);
    b.v.x *= f; b.v.z *= f;
    V1.set(b.v.z, 0, -b.v.x).divideScalar(b.r);
    b.w.lerp(V1, 1 - Math.exp(-6 * w));
    if (u < 0.7 && Math.abs(b.v.y) < 1.6) { b.rest += w; b.w.multiplyScalar(Math.exp(-5 * w)); } else b.rest = 0;
  }
  /** a wheel on the ground runs on, downhill faster and faster; when it is slow it staggers and lies down like a coin */
  function rollIt(b, gx, gz, w) {
    b.roll = true;
    b.v.x -= gx * 6.2 * w; b.v.z -= gz * 6.2 * w;
    const u = Math.hypot(b.v.x, b.v.z);
    b.v.x *= Math.exp(-0.16 * w); b.v.z *= Math.exp(-0.16 * w);
    b.spin += u / b.r * w;
    if (u > 0.4) b.head = Math.atan2(b.v.z, b.v.x);
    if (u < 2.4 || b.tilt > 0.02 || b.t > 9) {
      b.tilt = Math.min(1, b.tilt + w * (0.35 + 1.1 * b.tilt));
      b.v.x *= Math.exp(-1.6 * w); b.v.z *= Math.exp(-1.6 * w);
      b.head = (b.head || 0) + w * 6 * b.tilt * (1 - b.tilt);
      if (b.tilt > 0.25 && !b.sang) { b.sang = true; let t = 0; for (let i = 0; i < 6; i++) { play('casing', b.p, 0.20 - i * 0.02, 0.55 + i * 0.06, t); t += 0.30 * 0.72 ** i; } }
      if (b.tilt >= 1) { b.flat = true; b.w.set(0, 0, 0); b.v.set(0, 0, 0); b.rest = 0.01; }
    } else if (u > 9 && R() < w * 20) fx.spark(b.p.x, b.p.y - b.r, b.p.z, -b.v.x * 0.2 + rnd(3), 2 + R() * 4, -b.v.z * 0.2 + rnd(3), 0.4, 0.05);
    const h = b.head || 0, lean = b.tilt * Math.PI / 2 + Math.sin(b.t * 9) * 0.10 * (1 - b.tilt);
    b.q.setFromAxisAngle(V1.set(Math.cos(h), 0, Math.sin(h)), lean).multiply(Q1.setFromUnitVectors(ZAX, V2.set(-Math.sin(h), 0, Math.cos(h)))).multiply(Q2.setFromAxisAngle(ZAX, b.spin));
    b.p.y = place().ground(b.p.x, b.p.z) + b.r * Math.max(0.16, Math.cos(lean));
  }

  // ================================================================ jokes, and things one sees often enough to know them
  /** a small parachute with a lantern that goes on blinking */
  const chute = (p, v, k = 3) => fling('chute', p, V1.copy(v).multiplyScalar(0.3).setY(9), { k, chute: true, r: 0.9 * k, life: 26, glow: { r: 1.9, c: [2.6, 1.0, 0.16], blink: 1, at: -0.87 * k, end: 24 } });
  /** a spring jumps out and hops away */
  const spring = (p, v, k = 1.5) => { fling('spring', p, V1.copy(v).multiplyScalar(0.3).setY(17), { k, bounce: 0.72, tone: 'casing', pitch: 0.6, w: V2.set(rnd(9), 0, rnd(9)) }); };
  /** goes up whistling and bursts into a flower */
  function rocket(p, v, { k = 1.6, t = 1.0, a = 52, cold = 0, n = 110 } = {}) {
    play('horn', p, 0.16, 2.9);
    return fling('bottle', p, v, { k, r: k * 0.8, q: Q2.identity(), w: V2.set(0, 0, 0), life: 9, thrust: { a, t, wob: 7 + R() * 4, end(b) { flower(b.p, b.v, n, cold); gone(b); } } });
  }
  function flower(p, v, n = 110, cold = 0) { V1.copy(v).multiplyScalar(0.25); peony(p, V1.clone(), { n, speed: 27, life: 1.5, w: 0.13, cold }); peony(p, V1.clone(), { n: n * 0.4, speed: 13, life: 1.9, w: 0.10, cold: cold ? 0 : 1 }); fx.flash(p.x, p.y, p.z, 120, cold ? [5, 9, 10] : [11, 7.4, 2.4]); play('burst', p, 0.55, 1.45); }
  /** brass comes down like rain: cogs, and a few rings that roll away */
  function brass(p, v, n = 3, k = 0.9) { for (let i = 0; i < n; i++) fling(i % 3 === 2 ? 'ring' : 'cog', p, V1.copy(v).multiplyScalar(0.5).add(V2.set(rnd(14), 8 + R() * 10, rnd(14))), { k: k * (0.7 + R() * 0.6), life: 9 }); }

  function step(w) {
    if (w <= 0) return;
    now += w;
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].t <= now) queue.splice(i, 1)[0].f();
    for (let i = trails.length - 1; i >= 0; i--) {
      const o = trails[i], p = o.at();
      if (now > o.end || !p) { trails.splice(i, 1); continue; }
      o.v.copy(p).sub(o.p).multiplyScalar(1 / w); o.p.copy(p);
      if (o.dir) {
        if ((o.t -= w) > 0) continue;
        o.t = o.every;
        const u = (now - o.from) / o.sec, d = typeof o.dir === 'function' ? o.dir(now - o.from, V3) : V3.copy(o.dir), s = o.speed * (1 - 0.75 * u), k = o.k * (1 - 0.4 * u);
        fx.blow(p.x, p.y, p.z, d.x * s + rnd(2), d.y * s + rnd(2), d.z * s + rnd(2), 0.8 * k, 4.4 * k, o.fire ? 0.9 : 1.5, o.fire ? SMOKE : STEAM, { heat: o.fire ? 2.1 : -0.5, rise: 5, drag: 1.5, alpha: 0.72 });
        if (o.fire) fx.spark(p.x, p.y, p.z, d.x * s * 1.4 + rnd(5), d.y * s * 1.4 + rnd(5), d.z * s * 1.4 + rnd(5), 0.8, 0.09 * Math.sqrt(k));
        continue;
      }
      if ((o.t -= w) < 0 && o.v.lengthSq() < 4e4) { o.t = o.every; smoke(p, o.v, o.how, o.k); }
    }
    for (let i = bodies.length - 1; i >= 0; i--) { const b = bodies[i]; if (!b.over) stepBody(b, w); if (b.over) bodies.splice(i, 1); }
    for (const b of bodies) if (b.m) {
      const u = b.m.userData;
      if (u.cut) u.cut.hot = damp(u.cut.hot, 0.06, 0.5, w);
      if (b.cool !== false) u.heat = damp(u.heat, b.ember ?? 0.05, 0.9, w);
      V1.copy(b.C).multiplyScalar(-b.k).applyQuaternion(b.q).add(b.p);
      if (b.life < 1.2 && !b.wet) V1.y -= (1.2 - b.life) * b.r * 2.4;      // what has lain long enough sinks into the ground
      metals.put(b.m, V1, b.q, b.k);
      u.pos.copy(b.p);
    }
  }
  /** what is seen of it. visible: as the missions call it */
  function look(visible) {
    for (const b of bodies) if (b.m) visible(b.m, !b.over && b.p.y > -900, b.r * 2 + 4, 0.10);
    for (const q of twins) if (q.userData.free) q.visible = q.userData.caster.visible = false;
    if (G.again) return;
    insts.forEach((m, s) => {
      let n = 0;
      for (const b of bodies) {
        if (b.kind == null || SHAPE[b.kind] !== s || n >= EACH) continue;
        const k = b.k * clamp(b.life * 2, 1e-3, 1) * (b.chute || b.down ? sstep(-0.1, 0.5, b.t) : 1);
        if (b.down) b.sag = Math.min(1, b.sag + 0.02);
        m.setMatrixAt(n++, M1.compose(b.p, b.q, S1.set(k, b.down ? k * (1 - 0.75 * b.sag) : k, k)));
      }
      m.count = n;
      m.visible = n > 0;
      if (n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; }
    });
  }
  /** lanterns that fall go on shining for a while */
  function lamps(glow) {
    for (const b of bodies) {
      const g = b.glow;
      if (!g || b.t > g.end) continue;
      const f = (g.blink ? (Math.sin(b.t * 7) > 0 ? 1 : 0.12) : 0.8 + 0.2 * Math.sin(b.t * 17)) * clamp((g.end - b.t) * 1.2, 0, 1);
      glow(V1.copy(b.p).setY(b.p.y + (g.at || 0)), g.r, g.c[0] * f, g.c[1] * f, g.c[2] * f, 2);
    }
  }
  function clear() {
    queue.length = trails.length = 0;
    for (const b of bodies) gone(b);
    bodies.length = 0;
    for (const m of [...homes.keys(), ...torn]) whole(m);
    if (mine !== G.mission?.own) twins = [];
    for (const q of twins) q.userData.free = true;
    joked = false;
    last.t = null;
  }
  const D = { mark, spot, way, side, joke, after, trail, skirt, pop, peony, arc, jet, splash, wet, fling, tear, whole, part, body, chute, spring, rocket, flower, brass, step, look, lamps, clear, end: gone, bodies, last, /** for tests: this ending and no other; jokes always */ force: '', fun: false };
  return D;
}
