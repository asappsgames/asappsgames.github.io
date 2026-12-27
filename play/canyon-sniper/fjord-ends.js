// How the ships of the storm fjord end (deaths.js), in mission c5 and in the long watch: what stands here only chooses how they go down; kit.sink() carries them.
import * as THREE from 'three';
import { SEA } from './fjord-sea.js';

// The middle: she breaks in two, or what she carries goes up first. Before or behind it: the water runs to that end and she stands on it like a candle. The mast above: it falls with its lamp. Below: she turns turtle
const SHIP = { heart: ['halves', 'magazine'], side: ['candle'], top: ['mast'], low: ['turtle'] };
// The skimmers. The middle: they turn over, or burst. Beside it: a wheel over the waves like a thrown stone. Above: up into the air. Below: the nose digs in, and the sea gives them back once more
const SKIFF = { heart: ['flip', 'burst'], side: ['skip'], top: ['loop'], low: ['dive'] };

/** haste: 1 as in the mission, less: they go down sooner (in the watch the next ones need the place) */
export function createEnds(G, kit, haste = 1) {
  const { S, fx, play, R } = G, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = vec(), V2 = vec(), Q1 = new THREE.Quaternion();
  const sea = (x, z) => SEA + G.place.swell.at(x, z);
  /** the ship s { body: { q, pos, vel }, bow, stern } was hit at p: gives s.wrecks, one for the bow and one for the stern, or twice the same */
  function ship(s, p, t, dir) {
    const D = G.deaths, way = D.way('lampship', SHIP, t), { q, pos, vel } = s.body, end = (z) => vec(0, 1, z).applyQuaternion(q).add(pos), fore = vec(0, 0, -1).applyQuaternion(q), right = vec(-dir.z, 0, dir.x);
    const halves = (up = 5.5, out = 5, f = 0) => [[-13, 13], [15, -13]].map(([z, h], i) => { const b = kit.wreck(end(z), q, V1.copy(vel).add(V2.set(0, up, i ? out : -out).applyQuaternion(q)), V2.set(i ? 0.02 * up : -0.02 * up, 0, (R() - 0.5) * 0.12).applyQuaternion(q), vec(7, 5, 13), { rho: 0.80, end: 1.42, flood: 7.5 - f + i * 2.5 + R() * 2, heavy: vec(0, 0, h), inertia: 1.3 }); b.z = z; return b; });
    const whole = (o) => { const b = kit.wreck(end(0), q, V1.copy(vel).add(V2.set(0, 3, 0)), V2.set(0, 0, 0), vec(7, 5, 27), { ...o, flood: o.flood * haste, end: o.end + 0.35 * (1 - haste) }); b.z = 0; return [b, b]; };
    s.wrecks = null;
    s.dark_ = false;
    if (way === 'halves') s.wrecks = halves();
    else if (way === 'magazine') {
      // one bang after the other runs through her, and then she jumps
      s.wrecks = whole({ rho: 0.80, end: 1.0, flood: 20, inertia: 1.2 });
      [[-22, 0.30], [18, 0.62], [-10, 0.90], [8, 1.12]].forEach(([z, at], i) => D.after(at, () => { if (!s.wrecks) return; const b = s.wrecks[0], P = V1.set((R() - 0.5) * 6, 6, z).applyQuaternion(b.q).add(b.p).clone(); D.pop(P, vec(0, 9, 0), 1.2 + 0.5 * i); b.v.y += 1.2; b.w.addScaledVector(fore, (i & 1 ? 1 : -1) * 0.10); }));
      D.after(1.55, () => {
        if (!s.wrecks) return;
        const b = s.wrecks[0], P = b.p.clone();
        Object.assign(s.body, { pos: b.p.clone(), q: b.q.clone() }); vel.copy(b.v);
        kit.column(P.x, P.z + 3, 2.4, { fire: 1 });
        fx.debris([5, 0, 1, 2], 34, P, V1.set(0, 18, 8), 34, 1.8, 13);
        play('fjord-mine', { volume: 1, rate: 0.85, delay: G.later(P) * 0.5, pan: G.pan(P) });
        G.kick(2, 1);
        D.brass(P, vec(0, 12, 0), 4, 1.8);
        if (D.joke(0.25)) D.chute(P, vec(0, 14, 0), 3.6);
        s.wrecks = [[-13, 13], [15, -13]].map(([z, h], i) => { const c = kit.wreck(vec(0, 0, z).applyQuaternion(b.q).add(P), b.q, vec(0, 12, i ? 11 : -11).applyQuaternion(b.q), V2.set(i ? 0.42 : -0.42, 0, (R() - 0.5) * 0.5).applyQuaternion(b.q), vec(7, 5, 13), { rho: 0.84, end: 1.5, flood: 5 + i * 2, heavy: vec(0, 0, h), inertia: 1.3 }); c.z = z; return c; });
      });
    } else if (way === 'candle') {
      const f = Math.sign(right.dot(fore)) * D.side(t) || 1;      // that end, bow or stern
      s.wrecks = whole({ rho: 0.80, end: 1.55, flood: 6.5, heavy: vec(0, 0, -30 * f), inertia: 0.75 });
      D.trail(() => s.wrecks ? V1.set((R() - 0.5) * 6, 5, 20 * f).applyQuaternion(s.wrecks[0].q).add(s.wrecks[0].p) : null, { how: 'steam', sec: 9, k: 3, every: 0.09 });
    } else if (way === 'mast') {
      s.wrecks = whole({ rho: 0.80, end: 1.3, flood: 13, heavy: vec(3, 0, 9), inertia: 1 });
      const b = D.tear(s.stern, [0, 1, 0], 13.5, { rag: 1.2, hot: 1.4 }), over = D.side(t);
      s.dark_ = true;
      D.part(b, { c: [0, 19, 8], v: vec(0, 5, 3).addScaledVector(right, 6 * over).add(vel), w: vec(-dir.x, 0, -dir.z).multiplyScalar(1.15 * over), r: 3, heavy: 1.2, trail: 'thin', life: 14, glow: { r: 7, c: [3.4, 2.1, 0.8], end: 6 } });
      play('cable', { volume: 0.6, rate: 0.8, pan: G.pan(p) });
    } else {
      s.wrecks = whole({ rho: 0.74, end: 1.22, flood: 15, heavy: vec(0, 0, 4), inertia: 0.8 });
      const b = s.wrecks[0], roll = D.side(t) * (right.dot(vec(1, 0, 0).applyQuaternion(q)) > 0 ? 1 : -1);
      // she leans over, slowly at first, until her red belly looks at the sky
      let a = 0; const turn = (last) => D.after(0.05, () => { if (!s.wrecks || s.wrecks[0] !== b) return; const k = Math.sin(Math.min(a, 3.0)); a += (0.10 + 1.25 * k) * 0.05; b.w.addScaledVector(V1.set(0, 0, -roll).applyQuaternion(b.q), (0.05 + 1.2 * k) * 0.13); if (a < 2.9 && last < 90) turn(last + 1); });
      turn(0);
      s.dark_ = true;
      D.trail(() => s.wrecks ? V1.set(0, -4, (R() - 0.5) * 40).applyQuaternion(s.wrecks[0].q).add(s.wrecks[0].p) : null, { how: 'steam', sec: 7, k: 2.4, every: 0.1 });
    }
    return way;
  }
  /** a skimmer s { pos, vel, q, m } */
  function skiff(s, t, dir) {
    const D = G.deaths, way = D.way('skimmer', SKIFF, t), p = s.pos, side = D.side(t), v = V1.copy(s.vel).multiplyScalar(0.8), ahead = vec(v.x, 0, v.z).normalize(), across = vec(-ahead.z, 0, ahead.x);
    const wreck = (vel, w, o = {}) => { s.wreck = kit.wreck(p, s.q, vel, w, vec(2.6, 1.6, 7.5), { rho: 0.9, end: 1.6, flood: 3.5, heavy: vec(0, 0, 4), ...o }); };
    s.wet = false;
    s.skips = 0;
    if (way === 'burst') {
      const b = D.tear(s.m, [0, 0, 1], 0.4, { rag: 1.6, hot: 1.5 });
      wreck(v.clone().add(vec(0, 12, 0)).addScaledVector(ahead, 6), across.clone().multiplyScalar(-4), { flood: 2 });
      D.part(b, { c: [0, 1, 4], v: v.clone().add(vec(0, 15, 0)).addScaledVector(across, 7 * side).addScaledVector(ahead, -5), w: vec((R() - 0.5) * 6, 3, 4), r: 2, trail: 'fire' });
      D.peony(p, V2.copy(v).multiplyScalar(0.4).setY(6), { n: 80, speed: 28 });
      D.brass(p, v, 3);
    } else if (way === 'skip') { wreck(v.clone().multiplyScalar(1.15).add(vec(0, 9, 0)), ahead.clone().multiplyScalar(7.5 * side), { inertia: 0.6 }); s.skips = 4; }
    else if (way === 'loop') {
      wreck(v.clone().multiplyScalar(0.55).add(vec(0, 21, 0)), across.clone().multiplyScalar(5.2), { inertia: 0.6 });
      play('horn', { volume: 0.16, rate: 2.6, pan: G.pan(p) });
      D.trail(() => s.wreck?.p, { how: 'steam', sec: 1.6, k: 1.8, every: 0.03 });
      D.after(1.55, () => { if (s.wreck) { D.pop(s.wreck.p, s.wreck.v, 1.6); if (D.joke(0.3)) D.chute(s.wreck.p, vec(0, 8, 0)); } });
    } else if (way === 'dive') {
      wreck(v.clone().multiplyScalar(0.9).add(vec(0, 3, 0)), across.clone().multiplyScalar(-6.5), { rho: 1.5, end: 0.55, flood: 1.7, inertia: 0.5 });      // heavy first, then light: the sea spits it out again
      D.after(3.4, () => { const b = s.wreck; if (b) { b.rho0 = 0.6; b.end = 2; b.t = 0; b.flood = 5; if (b.p.y > SEA - 12) kit.column(b.p.x, b.p.z, 0.6); } });
    } else wreck(v.clone().add(vec(0, 9, 0)), vec((R() - 0.5) * 3, 1.5, 6 * side));
    return way;
  }
  /** one step of a skimmer's wreck: skipping first, then kit.sink() */
  function skiffStep(s, w) {
    const b = s.wreck;
    if (!s.skips || w <= 0) return kit.sink(b, w);
    b.t += w;
    b.v.y -= 9.81 * w;
    b.p.addScaledVector(b.v, w);
    const l = b.w.length();
    b.q.premultiply(Q1.setFromAxisAngle(V1.copy(b.w).multiplyScalar(1 / l), l * w)).normalize();
    const y = sea(b.p.x, b.p.z) + 1.4;
    if (b.p.y < y && b.v.y < 0) {
      s.skips--;
      b.p.y = y;
      b.v.y = s.skips ? 4.5 + 2.1 * s.skips : 2;
      b.v.x *= 0.82; b.v.z *= 0.82;
      kit.column(b.p.x, b.p.z, 0.22 + 0.10 * s.skips);
      play('fjord-splash', { volume: 0.4, rate: 1.25 + 0.12 * (4 - s.skips), delay: G.later(b.p) * 0.5, pan: G.pan(b.p) });
      if (!s.skips) b.t = 0;
    }
    return b;
  }
  // The mines. The middle: the column, or a ring of water and fire. Above: they jump out of the sea and burst up there. Beside it: their horns fly off first
  const MINE = { heart: ['column', 'ring'], side: ['horns'], top: ['leap'], low: ['column'] };
  /** m { pos, q } goes up */
  function mine(m, t, chained) {
    const D = G.deaths, way = D.way('mine', MINE, t), p = m.pos.clone();
    if (way === 'leap') {
      const l = { p: p.clone(), v: 27, q: m.q.clone(), t: 0 };
      leaps.push(l);
      kit.column(p.x, p.z, 0.8);
      D.after(1.05, () => { const i = leaps.indexOf(l), q = l.p; if (i < 0) return; leaps.splice(i, 1); D.pop(q, vec(0, 8, 0), 3.4); D.flower(q, vec(0, 6, 0), chained ? 70 : 130); kit.light(q, 12, [9, 3.9, 1.1], 2.2, 0.75); fx.debris([2, 1], 9, q, V1.set(0, 10, 5), 26, 0.9, 7); });
      return;
    }
    kit.column(p.x, p.z, way === 'ring' ? 1.1 : 1.7, { fire: 1, high: way === 'ring' ? 0.7 : 1.35 });
    if (way === 'ring') for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; D.after(0.18 + (k % 2) * 0.10, () => { const x = p.x + Math.cos(a) * 15, z = p.z + Math.sin(a) * 15; for (let i = 0; i < 3; i++) fx.blow(x, sea(x, z) + 1, z, Math.cos(a) * 9, 15 + R() * 6, Math.sin(a) * 9, 1.8, 4.2, 1.9, [0.52, 0.57, 0.60], { fall: 11, alpha: 0.8, heat: -0.5 }); fx.spark(x, sea(x, z) + 1, z, Math.cos(a) * 14, 20, Math.sin(a) * 14, 1.6, 0.18, 2); }); }
    if (way === 'horns') { for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, q = vec(Math.cos(a) * 14, 22 + R() * 10, Math.sin(a) * 14), f = D.fling(k % 3 ? 'cog' : 'bottle', p, q, { k: 1.3, life: 6 }); if (k < 4) D.trail(() => !f.over && !f.wet && f.p, { how: 'fire', sec: 1.6, k: 0.8 }); } }
    fx.debris([2, 1], 9, p, V1.set(0, 14, 5), 26, 0.9, 7);
  }
  const leaps = [], M = new THREE.Matrix4(), ONE = vec(1, 1, 1);
  /** those that are in the air just now: put(matrix) draws one */
  function leapStep(w, put) { for (const l of leaps) { l.t += w; l.v -= 9.81 * w; l.p.y += l.v * w; l.q.premultiply(Q1.setFromAxisAngle(V1.set(0.3, 0.2, 1).normalize(), 5 * w)); put(M.compose(l.p, l.q, ONE)); } }
  return { ship, skiff, skiffStep, mine, leapStep, clear() { leaps.length = 0; } };
}
