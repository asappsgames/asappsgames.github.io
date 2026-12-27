// c16, the kraken. The blue hour: under the still water the lamps of the drowned village burn, and something eats them, one after the other. That is the clock of this mission: when the last one is out, it is lost.
// Eight arms, eight tricks; each is a moving thing that stands in front of the joint, never a rule one has to know. Order (FIGHTS): lantern, bell, | saw, thief, | twins (two), thrower, | anchor, | head. | = checkpoint, and there is a breath before each.
// anchor and head want the water low: the levers on the dam (sluices.js) open for a while and fall shut again.
// How arms and head look and move: kraken.js. Models: valley/kraken.bin.
import * as THREE from 'three';
import { TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { WATERY } from './dam-machines.js';
import { SHORT } from './flight.js';
import { createKraken } from './kraken.js';
import { createSluices } from './sluices.js';
import { FULL } from './valley-lake.js';

const FIGHTS = ['lantern', 'bell', 'saw', 'thief', 'twins', 'thrower', 'anchor', 'head'], CHECKS = [0, 2, 4, 6, 7], INK = [0.012, 0.010, 0.020], BELL = 3.6, HELLO = 4.4, LAMP_ = 2.1;      // how much larger the church bell; seconds in which the first arm comes up before the rifle and has a look at us
export function createKrakenMission(G, { kraken: pack }) {
  const { S, fx, core, play, R, cam, place } = G, own = core.scope(), vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V = vec(), V2 = vec(), D1 = vec(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S3 = vec(1, 1, 1), ZAX = vec(0, 0, 1), XAX = vec(1, 0, 0), E = new THREE.Euler();
  const { lake, built } = place, K = createKraken(G, own, pack), { head } = K, EYE = G.gun.EP, later = (p) => G.later(p) * 0.45, FLIP = !!G.level.flip, sluices = createSluices(G, { hold: FLIP ? 10.8 : 13.5, later });      // the hard shot (FLIP): everything a little quicker, the lamps go out sooner
  const st = { phase: 'attract', t: 0, danger: 0, slow: 0, f: 0, ft: 0, rest: 0, light: 1, late: 0, heal: 0, end: -1, attract: 0, down: 0, ink: 0, round: 0 }, clear = () => !G.flight.fl.on && G.flight.fl.after < 0;
  const target = (o) => ({ on: false, pos: vec(), vel: vec(), aim: vec(), r: 2.5, ...o });
  const toEye = (p, out = D1) => out.copy(EYE).sub(p).normalize(), right = (p, out) => out.set(EYE.z - p.z, 0, p.x - EYE.x).normalize();

  // ================================================================ the beam of the lamp that the first arm holds
  const beam = (() => {
    const P = [], I = [], n = 28; for (let i = 0; i <= n; i++) for (let j = 0; j < 9; j++) { P.push(i / n, j / 8, 0); if (i < n && j < 8) { const a = i * 9 + j; I.push(a, a + 9, a + 1, a + 1, a + 9, a + 10); } }
    const g = own.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const uAt = { value: new THREE.Vector4() }, uDir = { value: vec(0, 0, 1) };
    const m = own.add(new THREE.Mesh(g, own.shader({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uAt, uDir }, vertexShader: 'uniform vec4 uAt; uniform vec3 uDir; out vec3 vP, vN; out float vT; void main() { vec3 r = normalize(cross(uDir, vec3(.01, 1., 0.))), u = cross(r, uDir); float a = position.x * 6.2832, t = position.y * position.y; vec3 e = r * cos(a) + u * sin(a); vP = uAt.xyz + uDir * (1. + t * 210.) + e * (2.2 + t * 34.); vN = e; vT = t; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: 'uniform vec4 uAt; uniform vec3 uDir; in vec3 vP, vN; in float vT; void main() { vec3 V = normalize(vP - uCam); float e = pow(abs(dot(V, vN)), 1.6) * (1. - smoothstep(.72, .97, abs(dot(V, uDir)))), n = .55 + .9 * texture(uNoise, vP.xz / 47. + vP.y / 60. - uTime * .02).r; o = vec4(vec3(1.0, .74, .36) * e * n * uAt.w * (1. - vT) * (1. - vT) * .16, 0.); }' })), 8);
    m.frustumCulled = false; return { m, uAt, uDir };
  })();

  // ================================================================ the arms and their tricks. act(T): once per step in the time of the world; w: that step
  // Everything here was first played with arms a third as large and further away. They came nearer and grew, but what one has to hit is through the glass exactly as large as before: `lens` (metres) = 3.1 x distance now / distance then, and it sways as little
  const A = {
    lantern: K.arm({ up: 140, u: 0.79, thick: 9.0, thin: 3.0, lens: 1.35, sway: 0.7 }), bell: K.arm({ up: 120, u: 0.77, thick: 6.8, thin: 2.4, lens: 2.8, sway: 1.4 }), saw: K.arm({ up: 134, u: 0.78, thick: 8.0, thin: 2.6, lens: 1.75, sway: 0.85 }), thief: K.arm({ up: 70, u: 0.68, thick: 5.4, thin: 2.0, lens: 1.55, sway: 0.8 }),
    twin0: K.arm({ up: 150, u: 0.55, thick: 6.8, thin: 2.6, lens: 1.9, sway: 0.3 }), twin1: K.arm({ up: 150, u: 0.80, thick: 6.8, thin: 2.6, lens: 1.9, sway: 0.3 }), thrower: K.arm({ up: 128, u: 0.78, thick: 9.0, thin: 3.0, lens: 1.95, sway: 0.9 }), anchor: K.arm({ up: 126, u: 0.962, thick: 8.4, thin: 2.8, lens: 3.1, knob: 0.5, sway: 1.2 }),
  };
  const wave = [0, 1, 2, 3].map((i) => K.arm({ bare: true, up: 92 + 22 * (i & 1), u: 0.5, thick: 7.4, thin: 2.4, sway: 9, pace: 1.3, side: i & 1 ? 1 : -1 }));      // round the head, only to look at
  const tJoint = {}; for (const n in A) tJoint[n] = target({ kind: 'joint', n, a: A[n], r: A[n].lens, view: A[n].lens * 8.4, rank: 0.5, rate: 0.9, worth: 150, slow: 1.3 });
  const tHeart = head.hearts.map((h, k) => target({ kind: 'heart', h, r: 3.6, view: 34, rank: 0.4 + k * 0.05, rate: 0.7, worth: 240, ring: 0.8, slow: 1.4 }));
  const boats = K.boats.map((m, i) => ({ m, i, on: false, t: 0, from: vec(), to: vec(), p: vec(), v: vec(), spin: 0, wet: 0 })), tBoat = boats.map((b, i) => target({ kind: 'boat', b, r: 3.6, view: 26, rank: 0.2 + i * 0.05, rate: 1.0, worth: 90, slow: 0.7 }));
  const tBell = target({ kind: 'ding', r: 6.0, view: 34, rank: 3, rate: 0.8, worth: 20, sound: 'bell' });
  // golden bells: on a ledge at the right, on the beam over the great gate, on the bank behind the mill, which is dry only when two sluices stand open
  const BELLS = [place.shelf(290, -250), built.bellOn(1.5, -4.5, 10.1), (() => { let x = 150; while (x < 262 && lake.floor(x, -318) < 397.5) x += 2; return [x, lake.floor(x, -318) + 3.9, -318]; })()], bells = BELLS.map((p, i) => G.bell(own, p, i)), wetBells = () => { for (const b of bells) if (b.target.pos.y < lake.level + 0.4) b.target.on = false; };
  const targets = [...Object.values(tJoint), ...tHeart, ...tBoat, tBell, ...sluices.targets, ...bells.map((b) => b.target)];
  const base = (a, x, z, tip, back) => { a.base.set(x, 0, z); a.on = true; a.tip.copy(tip); a.back.copy(back); a.heat = 1; };
  /** T seconds from now, how much of the way there. Each arm comes up in about two seconds */
  const rise = (a, w, secs = 2.2) => { if (a.way) return a.e; const was = a.e; a.e = Math.min(1, a.e + w / secs); if (was < 0.12 && a.e >= 0.12) { V.set(a.base.x + 5 * a.side, lake.level, a.base.z + 2); a.wet = 1; const m = a.up / 58; place.splash(V, 2.4 * m); lake.ring(a.base.x, a.base.z, 1.2 * Math.min(m, 2)); G.kick(1.6 * m, 0); play('wave', { volume: 0.5, rate: 1.0, delay: later(V), pan: G.pan(V) }); place.voice.say('valley-arm', { volume: 0.7, rate: 0.92 + R() * 0.2, delay: later(V), pan: G.pan(V) }); } return a.e; };
  const bubbles = (x, z, w, k = 1) => { if (R() < w * 26 * k) { const a = R() * TAU, r = 3 + R() * 9; fx.blow(x + Math.cos(a) * r, lake.level + 0.3, z + Math.sin(a) * r, 0, 1.6 + R() * 2, 0, 1.0, 2.6, 0.9, WATERY, { alpha: 0.7 }); } if (R() < w * 1.6 * k) lake.ring(x + (R() - 0.5) * 4, z + (R() - 0.5) * 4, 0.35); };
  const SPOT = { lantern: [15, -138], bell: [-86, -334], saw: [56, -212], thief: [[-34, -152], [38, -168], [-12, -226], [60, -248], [-62, -236]], twins: [-4, -304], thrower: [-42, -176], anchor: [10, -424] };
  const tip = vec(), back = vec(), F = {
    lantern: {
      arms: ['lantern'], hint: 'kLamp', at: () => SPOT.lantern,
      /** how far the lamp stands before the joint: 0 away, 1 it looks at us */
      look(t) { t -= HELLO; if (t < 0) return 1; const P = 6.6, c = (((t - 0.2) % P) + P) % P; return t < 2 ? 1 : sstep(0, 0.5, c) * sstep(3.1, 2.6, c); },
      act(T, w) {
        const a = A.lantern, k = F.lantern.look(T), t = T - HELLO, n = Math.floor((t - 0.2) / 6.6), s = n & 1 ? 1 : -1, p = a.eye; right(p, V2);
        tip.copy(p).addScaledVector(toEye(p), 13).add(V.set(0, 0.5, 0)); V.copy(p).addScaledVector(V2, 27 * s).add(D1.set(0, 17 + 3 * Math.sin(T), 6)); tip.lerp(V, 1 - k); back.set(-7 * s * (1 - k), 62, -22);
        // the first thing it does: out of the water right below us, high over the ledge, down again, and it looks at who sits there
        const near = t < 0 ? sstep(1.5, 2.3, T) * sstep(0, -0.8, t) : 0; if (T < 1.5) tip.set(a.base.x + 14, FULL + 118, a.base.z + 26);
        if (near > 0) { tip.lerp(V.set(3 + 7 * Math.sin((T - 2) * 2.1), 463 + 2.5 * Math.sin(T * 3.1), -50), near); back.lerp(V.set(4, 46, -34), near); if (!st.hello && T > 2.6) { st.hello = true; place.voice.say('valley-moan', { volume: 0.9, rate: 1.25 }); G.kick(3, 1); } }
        a.tip.lerp(tip, 1 - Math.exp(-(t < 0 ? 4 : 9) * w)); a.back.lerp(back, 1 - Math.exp(-5 * w)); st.lamp = damp(st.lamp ?? 0, k, 8, w);
        // the lamp looks along the shore and then at us
        V.set(s * 0.9, -0.25 + 0.12 * Math.sin(T * 1.3), 0.35 + 0.3 * Math.sin(T * 0.7)).normalize().lerp(toEye(a.tip), st.lamp).normalize(); st.dir.copy(V);
      },
      guard: (T) => F.lantern.look(st.ft + T) > 0.30,
    },
    bell: {
      arms: ['bell'], hint: 'kBell', at: () => SPOT.bell, phi: 0, v: 0, w: 0, stun: 0,
      act(T, w) {
        const a = A.bell, f = F.bell; if (a.way) return; f.stun = Math.max(0, f.stun - w); if (f.stun > 0) f.phi = damp(f.phi, 0.72 * f.dir, 5, w); else { f.clock += w; f.phi = damp(f.phi, 0.62 * Math.sin(f.clock * 1.75), 12, w); }
        const p = a.eye; right(p, V2); V.copy(p).addScaledVector(toEye(p), 11); V.y += 32.5; tip.copy(V).addScaledVector(V2, Math.sin(f.phi) * 26); tip.y -= Math.cos(f.phi) * 26; a.tip.lerp(tip, 1 - Math.exp(-14 * w)); a.back.copy(V).sub(tip).multiplyScalar(0.9).add(D1.set(0, 9, -12));
        // it hangs from the tip
        E.set(0, a.yaw = Math.atan2(EYE.x - p.x, EYE.z - p.z), 0); Q.setFromEuler(E).multiply(Q2.setFromAxisAngle(ZAX, f.phi + 0.2 * Math.cos(f.clock * 1.75))); bellAt(a.tip, Q, BELL);
      },
      guard: (T) => { const f = F.bell; if (f.stun > T) return false; return Math.abs(32 * Math.sin(0.62 * Math.sin((f.clock + T) * 1.75))) < 9.2; },
    },
    saw: {
      arms: ['saw'], hint: 'kSaw', at: () => SPOT.saw, R: 9.2,
      turn: (t) => (t * 0.55 - 0.18 / 0.7 * Math.cos(t * 0.7)) * (FLIP ? 1.28 : 1),      // slow enough: a gap stays before the joint for more than a second
      act(T, w) { const a = A.saw, p = a.eye; right(p, V2); a.tip.copy(p).addScaledVector(toEye(p), 7).addScaledVector(V2, F.saw.R); a.back.set(9, 58, -18); },
      /** degrees between the joint and the middle of the nearest gap */
      gap: (t) => { const q = (Math.PI - F.saw.turn(t)) * 180 / Math.PI - 60; return Math.abs(((q % 120) + 180) % 120 - 60); },
      guard: (T) => F.saw.gap(st.ft + T) > 20,
    },
    thief: {
      arms: ['thief'], hint: 'kThief', at: () => SPOT.thief[F.thief.n], n: 0, c: 0, st: 'under',
      act(T, w) {
        const a = A.thief, f = F.thief; f.c += w; const [x, z] = SPOT.thief[f.n];
        if (f.st === 'under') { bubbles(x, z, w, 2); if (f.c > 1.5) { f.st = 'up'; f.c = 0; a.e = 0; a.on = true; a.side = f.n & 1 ? 1 : -1; } }
        else if (f.st === 'up') { base(a, x, z, tip.set(x + 17 * a.side + 3 * Math.sin(T * 2), FULL + 32 + 4 * Math.sin(T * 1.6), z + 16), back.set(-6 * a.side, 34, -8)); rise(a, w, 0.8); if (f.c > (FLIP ? 3.8 : 4.6)) { f.st = 'dive'; f.c = 0; st.light -= 0.075; play('clang', { volume: 0.4, rate: 2.2, delay: later(a.joint), pan: G.pan(a.joint) }); } }
        else { a.e = Math.max(0, a.e - w * 1.5); if (a.e <= 0) { a.on = false; f.st = 'under'; f.c = 0; let n; do n = Math.floor(R() * 5); while (n === f.n); f.n = n; } }
      },
      open: () => F.thief.st === 'up' && A.thief.e > 0.8,
    },
    twins: {
      arms: ['twin0', 'twin1'], hint: 'kTwins', at: () => SPOT.twins, turn: 0,
      act(T, w) {
        const f = F.twins, [x, z] = SPOT.twins, hurt = st.heal > 0; if (!hurt) f.turn += w * 0.62; [A.twin0, A.twin1].forEach((a, i) => { if (a.way) return; a.twist = { r: 12.5, turns: 2, at: f.turn + i * Math.PI }; a.sway = 0.3; });
        if (hurt) {
          // the other one puts it together again, with sparks
          const a = A.twin0.heat < 0.5 ? A.twin0 : A.twin1, b = a === A.twin0 ? A.twin1 : A.twin0; if (R() < w * 50) fx.spark(a.joint.x, a.joint.y, a.joint.z + 1.5, (R() - 0.5) * 12, R() * 9, 3 + R() * 7, 0.5, 0.06); if (R() < w * 9) fx.flash(a.joint.x, a.joint.y, a.joint.z + 2, 22, [3, 6, 9]);
          st.heal -= w; if (st.heal <= 0 && !b.way) { a.heat = 1; tJoint[a === A.twin0 ? 'twin0' : 'twin1'].hurt = false; play('clang', { volume: 0.5, rate: 1.9, delay: later(a.joint) }); G.emit?.('healed', {}); }
        }
      },
      front: (T) => Math.sin(F.twins.turn + (st.heal > 0 ? 0 : T * 0.62)),
      guard: (T) => F.twins.front(T) < 0.15,
    },
    thrower: {
      arms: ['thrower'], hint: 'kThrow', at: () => SPOT.thrower, st: 'fetch', c: 0, b: null,
      act(T, w) {
        const a = A.thrower, f = F.thrower, p = a.eye, B = a.base, was = f.c; f.c += w; right(p, V2);
        if (f.st === 'fetch') { tip.set(B.x + 30, lake.level - 7 + 18 * sstep(1.1, 1.7, f.c), B.z + 18); back.set(-5, 44, -10); if (f.c > 0.9 && was <= 0.9) { f.b = boats.find((b) => !b.on); if (f.b) Object.assign(f.b, { held: true, on: true, t: 0, wet: 0 }); place.splash(V.set(a.tip.x, lake.level, a.tip.z), 1.6); } if (f.c > 1.7) { f.st = 'hold'; f.c = 0; } }
        else if (f.st === 'hold') { tip.copy(p).addScaledVector(toEye(p), 13).add(V.set(0, 2.6, 0)); back.set(11, 54, -22); if (f.c > 2.1) { f.st = 'swing'; f.c = 0; play('groan', { volume: 0.6, rate: 1.6, delay: later(p), pan: G.pan(p) }); } }
        else if (f.st === 'swing') { const k = sstep(0, 0.65, f.c); tip.set(B.x - 26, FULL + 128, B.z - 46).lerp(V.set(B.x + 12, FULL + 96, B.z + 58), sstep(0.62, 0.95, f.c)); back.set(0, 6 - 8 * k, -32 + 56 * (1 - sstep(0.62, 0.95, f.c))); if (f.c > 0.86 && was <= 0.86) release(f.b, a); if (f.c > 1.0) { f.st = 'open'; f.c = 0; } }
        else { tip.set(B.x + 30 + 4 * Math.sin(T), FULL + 66, B.z + 60); back.set(-6, 22, -42); if (f.c > 3.2) { f.st = 'fetch'; f.c = 0; } }
        a.tip.lerp(tip, 1 - Math.exp(-(f.st === 'swing' ? 16 : 7) * w)); a.back.lerp(back, 1 - Math.exp(-(f.st === 'swing' ? 16 : 5) * w));
        if (f.b?.held) { f.b.p.copy(a.tip).add(V.set(0, -2.4, 0)); f.b.spin = 0; }
      },
      open: () => F.thrower.st === 'open' || F.thrower.st === 'fetch', /* only while the boat is really before it */ guard: (T) => { const f = F.thrower, t = f.c + T; return f.st === 'hold' ? t > 0.32 && t < 2.1 + 0.28 : f.st === 'swing' ? t < 0.28 : f.st === 'fetch' && t > 1.7 + 0.32; },
    },
    anchor: {
      arms: ['anchor'], hint: 'kAnchor', at: () => SPOT.anchor,
      act(T, w) { const a = A.anchor, k = sstep(1.0, 3.2, T); V.copy(tower(FULL + 40)).add(D1.set(6.5, 0, 0)); K.chain.on = a.e > 0.9 && !a.way; tip.set(a.base.x + 9, FULL + 74 + 3 * Math.sin(T * 1.1), a.base.z + 14); a.tip.lerp(tip, 1 - Math.exp(-4 * w)); a.back.set(8, 38, -9); K.chain.a.copy(a.tip); K.chain.b.copy(V); K.chain.slack = lerp(9, 0.6, k) + 0.4 * Math.sin(T * 5); if (!a.way) built.tilt.v = damp(built.tilt.v, 0.030 * k + 0.055 * clamp(T / 60, 0, 1) + 0.004 * Math.sin(T * 2.1), 1.5, w); },
      open: () => A.anchor.eye.y > lake.level + 0.8,
    },
  };
  const tower = (y) => { const [cx, , cz] = built.info.church, h = y - 383; return V.set(cx + Math.sin(built.tilt.v) * h, 383 + Math.cos(built.tilt.v) * h, cz); };
  const bellM = built.bell, bellAt = (p, q, s) => { bellM.userData.free = true; built.move(bellM, p, q, S3.set(s, s, s)); }, home = { on: false, t: 0, p: vec(), q: new THREE.Quaternion() };

  // ================================================================ boats in the air
  function release(b, a) { if (!b) return; b.held = false; b.t = 0; b.on = true; b.from.copy(b.p.copy(a.tip)); b.to.set(EYE.x + (R() - 0.5) * 7, EYE.y - 1, EYE.z - 15); b.secs = FLIP ? 2.6 : 2.9; play('horn', { volume: 0.25, rate: 2.1, delay: later(a.tip) }); }
  const boatAt = (b, t, out) => { const k = t / b.secs; out.lerpVectors(b.from, b.to, k); out.y += 4 * 24 * k * (1 - k); return out; };
  function boatStep(w) {
    for (const b of boats) {
      if (!b.on) continue;
      if (b.sink) { b.wet += w; b.v.y -= b.p.y > lake.level ? 9.8 * w : 0; if (b.p.y <= lake.level && !b.hitWater) { b.hitWater = true; place.splash(V.copy(b.p), 1.6); b.v.set(0, -1.5, 0); } b.p.addScaledVector(b.v, w); if (b.wet > 6) b.on = b.sink = b.hitWater = false; continue; }
      if (b.held) continue;
      b.t += w; boatAt(b, b.t, b.p); b.spin += w * 2.3;
      if (b.t >= b.secs) { b.on = false; st.light -= 0.10; G.kick(8, 3); play('crash', { volume: 0.9 }); play('burst', { volume: 0.6 }); fx.burst(b.p, V.set(0, 6, 10), { n: 90, speed: 22, size: 0.10, fire: 7, scale: 0.9, dark: 3 }); fx.debris([4, 4, 0], 26, b.p, V.set(0, 9, 8), 14, 0.7, 9); fx.flash(b.p.x, b.p.y, b.p.z, 60, [10, 5, 2]); }
    }
  }

  // ================================================================ the head
  const HEADS = [[2, -336], [-92, -318], [70, -300]];
  // it stands on the floor of the lake. Its belly is bare when the water is lower than this
  const REST = 397, aground = () => lake.level < REST - 0.6;
  function headGo(i) { const [x, z] = HEADS[i % 3]; Object.assign(head, { on: true, st: 'come', t: 0, want: 0, yaw: Math.atan2(EYE.x - x, EYE.z - z) }); head.p.set(x, lake.level - 150, z); { const d = Math.hypot(x, z, 40), then = [400, 447, 376][i % 3]; head.heart = 1.5 * d / then; for (const t of tHeart) { t.r = 3.6 * d / then; t.view = 34 * d / then; } } wave.forEach((a, k) => { const an = (k * 90 + 40) * Math.PI / 180, ax = x + Math.cos(an) * 64, az = z + Math.sin(an) * 46; a.side = Math.cos(an) > 0 ? 1 : -1; a.way = ''; a.wild = 0; a.fell = 0; a.e = 0; a.cut = false; base(a, ax, az, V.set(ax + 30 * a.side, FULL + 56 + 18 * (k & 1), az + 20), V2.set(6 * a.side, 34, -8)); a.heat = 0; }); }
  function headAct(w) {
    const h = head; if (!h.on) return; const y = REST;
    if (h.st === 'come') { h.p.y = damp(h.p.y, y, 2.1, w); bubbles(h.p.x, h.p.z + 30, w, 3); if (h.t > 0.35 && !h.said) { h.said = true; for (const x of [-26, 0, 26]) place.splash(V.set(h.p.x + x, lake.level, h.p.z + 32 - Math.abs(x) * 0.4), 5); lake.ring(h.p.x, h.p.z, 2.2); G.kick(5, 2); place.voice.say('valley-moan', { volume: 1, delay: later(h.p) }); play('wave', { volume: 1, rate: 0.7, delay: later(h.p) }); if (K.hat.mode === 'home') { K.hat.throw('worn', 2.4, () => { play('clang', { volume: 0.7, rate: 0.7, delay: later(h.p) }); G.kick(1, 0); }); fx.debris([3, 3, 2], 20, V.copy(K.hatHome.p), V2.set(0, 8, 6), 14, 1, 9); fx.dust(V.x, V.y, V.z, 9, 4, 2); play('crash', { volume: 0.8, rate: 0.8, delay: later(V) }); } } if (h.t > 2.8) { h.st = 'calm'; h.t = 0; h.said = false; } }
    else if (h.st === 'calm' || h.st === 'gasp') {
      h.p.y = damp(h.p.y, y + (h.st === 'calm' ? 0.5 * Math.sin(S.w * 1.1) : 0), 2.2, w); h.roll = damp(h.roll, h.st === 'gasp' ? 0.09 * Math.sin(S.w * 2.3) : 0, 3, w); h.lean = damp(h.lean, h.st === 'gasp' ? -0.10 : 0, 2, w);
      if (h.st === 'calm' && aground()) { h.st = 'gasp'; h.t = 0; h.want = 1; place.voice.say('valley-aground', { volume: 0.6, rate: 1.2, delay: later(h.p), pan: G.pan(h.p) }); G.kick(1.5, 0); G.hintDone('kHead'); }
      if (h.st === 'gasp') { if (R() < w * 9) fx.blow(h.p.x + (R() - 0.5) * 40, lake.level + 2, h.p.z + 44, (R() - 0.5) * 4, 3, 6, 1.0, 4, 1.6, WATERY, { alpha: 0.5 }); if (!aground()) { h.st = 'calm'; h.t = 0; h.want = 0; } }
    } else if (h.st === 'dive') { h.p.y -= (6 + 52 * sstep(0.8, 2.2, h.t)) * w; h.out = damp(h.out, 0, 2, w); if (h.t < 0.9) h.p.x += Math.sin(h.t * 40) * 3 * w; if (h.t > 3.4) { st.round++; headGo(st.round); } }
    for (const a of wave) if (a.on && !a.way) { a.tip.x += Math.sin(S.w * 1.1 + a.ph) * 4 * w; if (h.st === 'dive') a.e = Math.max(0, a.e - w * 0.5); else rise(a, w, 2.6); }
  }
  /** black over the water. Only the lamps down there still show where it went */
  const ink = (p) => { st.ink = 1; lake.uInk.value.set(p.x, p.z + 14, 26, 1); place.voice.say('valley-ink', { volume: 0.9, delay: later(p), pan: G.pan(p) }); for (let i = 0; i < 16; i++) { const a = R() * TAU, s = 6 + R() * 16; fx.blow(p.x + Math.cos(a) * 26, lake.level + 2, p.z + 24 + Math.sin(a) * 20, Math.cos(a) * s, 9 + R() * 14, Math.sin(a) * s, 5, 13, 2.8 + R(), INK, { alpha: 0.85, fall: 8, drag: 0.6 }); } };

  // ================================================================ aiming
  function aimTargets() {
    const on = S.play && st.phase === 'fight', f = FIGHTS[st.f], now = F[f];
    for (const n in tJoint) { const t = tJoint[n], a = A[n]; t.on = on && !!now && now.arms.includes(n) && a.on && !a.way && a.e > 0.96 && !t.hurt && (f !== 'thief' || now.open()) && (f !== 'lantern' || st.ft > HELLO) && (f !== 'anchor' || now.open()) && (f !== 'thrower' || true); if (t.on) { V.copy(t.pos); t.pos.copy(a.eye); if (t.was) t.vel.copy(t.pos).sub(V).multiplyScalar(1 / Math.max(S.dw || 1 / 60, 1e-3)).clampLength(0, 14); t.was = true; } else t.was = false; }
    for (const t of tHeart) { t.on = on && f === 'head' && head.st === 'gasp' && head.open > 0.75 && !t.h.off; if (t.on) { V.copy(t.pos); t.pos.copy(t.h.p); if (t.was) t.vel.copy(t.pos).sub(V).multiplyScalar(1 / Math.max(S.dw || 1 / 60, 1e-3)).clampLength(0, 14); t.was = true; } else t.was = false; }
    for (const t of tBoat) { const b = t.b; t.on = S.play && b.on && !b.held && !b.sink && b.t > 0.3 && b.t < b.secs - 0.25; if (t.on) { t.pos.copy(b.p); boatAt(b, b.t + 0.05, V); t.vel.copy(V).sub(b.p).multiplyScalar(20); } }
    tBell.on = on && f === 'bell' && !A.bell.way && A.bell.e > 0.96; if (tBell.on) tBell.pos.copy(A.bell.tip).add(V.set(Math.sin(F.bell.phi) * 6.5, -Math.cos(F.bell.phi) * 6.5, 0));
    sluices.aim(on && (f === 'anchor' && !A.anchor.way || f === 'head' && head.st !== 'gasp' && head.st !== 'dive'));
  }

  // ================================================================ hits
  const chips = (p, v, k = 1) => { fx.burst(p, v, { n: 60, speed: 26 * Math.sqrt(k), size: 0.10, fire: Math.round(4 * k), scale: 0.9 * k, dark: Math.round(k) }); fx.debris([0, 1, 2], 14, p, v, 18, 0.8 * k, 9); fx.flash(p.x, p.y, p.z, 20 * k, [5, 2.6, 0.9]); };
  const WAYS = { heart: ['pearls', 'candle', 'tree'], side: ['whip', 'tree'], top: ['candle', 'pearls'], low: ['tree', 'whip'] };
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    const p = t.pos.clone(), D = G.deaths;
    if (t.kind === 'lever') { sluices.hit(t.g, p); return; }
    if (t.kind === 'ding') { const f = F.bell; f.stun = 3.4; f.dir = Math.sin(f.phi) >= 0 ? 1 : -1; f.phi += 0.2 * f.dir; G.kick(1, 0); G.hintDone('kBell'); return; }
    if (t.kind === 'boat') { const b = t.b; b.on = false; chips(p, V.set(0, 2, 10), 1.8); fx.debris([4, 4, 4], 24, p, V.set(0, 4, 14), 16, 1.1, 9); play('burst', { volume: 0.8, rate: 1.2, delay: later(p) }); if (S.sc > 0.5) G.bonus('chain', 1); return; }
    if (t.kind === 'heart') {
      t.h.off = true; chips(p, V.set(0, 4, 8), 2.6); G.kick(5, 2); head.out = 1.6; play('burst', { volume: 1, rate: 0.8, delay: later(p) }); place.voice.say('valley-moan', { volume: 1, rate: 1.1, delay: later(p) + 0.15 }); st.light = Math.min(1, st.light + 0.16);
      if (head.hearts.every((h) => h.off)) return startEnd();
      D?.jet(() => head.on ? V2.copy(t.h.p) : null, vec(0, 0.3, 1), { sec: 2.2, k: 2, speed: 26 }); head.st = 'dive'; head.t = 0; head.want = 0; head.said = false; for (const g of sluices.gates) sluices.turn(g, false, false); D?.after(0.5, () => ink(head.p)); return;
    }
    // a joint
    const a = t.a, n = t.n, side = D ? D.side(t) : 1; chips(p, V.set(0, 0, 0), 1.5 * Math.min(1, t.r / 2.6)); G.kick(2, 1); play('burst', { volume: 0.8, rate: 1.1, delay: later(p), pan: G.pan(p) });
    if (n === 'twin0' || n === 'twin1') {
      const other = A[n === 'twin0' ? 'twin1' : 'twin0'], to = tJoint[n === 'twin0' ? 'twin1' : 'twin0'];
      if (!to.hurt) { t.hurt = true; a.heat = 0.05; st.heal = FLIP ? 4.5 : 5.5; place.voice.say('valley-moan', { volume: 0.5, rate: 1.5, delay: later(p) }); return; }
      t.hurt = false; to.hurt = false; st.heal = 0; G.bonus('chain', 2); K.kill(a, 'pearls', side); D?.after(0.5, () => K.kill(other, 'tree', -side)); over('twins'); return;
    }
    const way = n === 'anchor' ? 'whip' : D ? D.way('kraken', WAYS, t) : 'pearls'; K.kill(a, way, side); if (way !== 'pearls') place.voice.say('valley-moan', { volume: 0.8, rate: way === 'tree' ? 1.0 : way === 'candle' ? 1.7 : 1.35, delay: later(p) + 0.1, pan: G.pan(p) });
    if (n === 'lantern') { st.lampFalls = { p: a.tip.clone(), v: vec(side * 3, 2, 3) }; }
    if (n === 'bell') { home.on = true; home.t = 0; home.p.copy(a.tip); home.q.copy(bellM.q); }
    if (n === 'saw') { st.sawFalls = { p: K.saw.userData.pos.clone(), v: vec(-side * 14, 9, 12), a: F.saw.turn(st.ft), skips: 2 }; }
    if (n === 'thrower') { const b = F.thrower.b; if (b?.held) Object.assign(b, { held: false, sink: true, wet: 0, v: vec(3, 2, 2), hitWater: false }); }
    if (n === 'anchor') { K.chain.on = false; fx.debris([0, 0, 0], 26, V.lerpVectors(K.chain.a, K.chain.b, 0.5), V2.set(0, 0, 4), 16, 1.0, 9); play('cable', { volume: 1, rate: 0.8, delay: later(p) }); D?.after(0.9, () => { built.ring(1.2); place.voice.say('valley-bell', { volume: 0.7 }); }); }
    over(n);
  }
  /** the fight is won. st.rest: a breath, the lake smooths out, some lamps come back */
  function over(n) { st.won = n; st.rest = 0.001; st.late = 0; G.hintDone(F[n].hint); }

  // ================================================================ what falls after an arm
  function falls(w) {
    const L = st.lampFalls; if (L) { if (L.p.y > lake.level - 1) { L.v.y -= 9.8 * w; if (L.p.y < lake.level + 1 && !L.wet) { L.wet = true; place.splash(V.copy(L.p), 2.2); play('wave', { volume: 0.6, rate: 1.2, delay: later(L.p) }); L.v.multiplyScalar(0.12); } } else if (L.p.y > lake.floor(L.p.x, L.p.z) + 3) L.v.y = damp(L.v.y, -3, 2, w); else L.v.set(0, 0, 0); L.p.addScaledVector(L.v, w); }
    const s = st.sawFalls; if (s) { s.a += w * 9; s.v.y -= 11 * w; s.p.addScaledVector(s.v, w); if (s.p.y < lake.level && s.v.y < 0) { if (s.skips-- > 0) { s.v.y = 10; s.v.multiplyScalar(0.8); place.splash(V.copy(s.p), 2); play('clang', { volume: 0.5, rate: 0.9, delay: later(s.p) }); lake.ring(s.p.x, s.p.z, 0.9); } else { place.splash(V.copy(s.p), 2.6); st.sawFalls = null; } } }
    if (home.on) {
      // the bell flies home into its tower
      home.t += w; const k = clamp(home.t / 1.7, 0, 1), h = tower(383 + 41.8); V2.copy(home.p).lerp(h, k); V2.y += 4 * 16 * k * (1 - k); bellAt(V2, Q.copy(home.q).slerp(Q2.setFromAxisAngle(YUP, 0.12), k), lerp(BELL, 1, k));
      if (k >= 1) { home.on = false; bellM.userData.free = false; built.ring(1.5); place.voice.say('valley-bell', { volume: 1, delay: later(h) }); play('clang', { volume: 0.5, rate: 0.7, delay: later(h) }); }
    }
  }

  // ================================================================ the story
  const go = (p) => { st.phase = p; st.t = 0; st.late = 0; };
  function startFight(i, quick) {
    st.f = i; st.ft = 0; st.heal = 0; st.won = ''; st.rest = 0; st.down = quick ? 0.6 : 0; const n = FIGHTS[i]; go('fight');
    for (const t of Object.values(tJoint)) t.hurt = false;
    if (n === 'head') { st.round = 0; headGo(0); return; }
    const f = F[n]; for (const k of f.arms) Object.assign(A[k], { on: false, e: 0, way: '', wild: 0, fell: 0, fv: 0, beads: null, cut: false, heat: 1, side: 1 });
    if (n === 'thief') { Object.assign(f, { st: 'under', c: 0.6, n: 1 }); return; }
    const [x, z] = f.at(); if (n === 'twins') f.turn = 0.4; if (n === 'bell') Object.assign(f, { clock: 0, phi: 0, stun: 0, dir: 1 }); if (n === 'thrower') Object.assign(f, { st: 'fetch', c: -1.2, b: null });
    f.arms.forEach((k, j) => base(A[k], x + (n === 'twins' ? (j ? 7 : -7) : 0), z, V.set(x + (n === 'twins' ? (j ? 16 : -16) : 20), FULL + (n === 'twins' ? 128 : 92), z + 16), V2.set(n === 'twins' ? 0 : -5, n === 'twins' ? 28 : 50, -10)));
  }
  function fight(w) {
    const n = FIGHTS[st.f], f = F[n], won = !!st.won;
    if (n !== 'head') {
      if (!won) { st.ft += w; if (n !== 'thief') for (const k of f.arms) rise(A[k], w); }
      f.act(st.ft, won ? 0 : w);
    } else { st.ft += w; headAct(w); }
  }
  function story(dt) {
    st.t += dt; if (!S.play) return;
    const n = FIGHTS[st.f], a = n === 'head' ? null : A[F[n].arms[0]];
    st.slow = damp(st.slow, st.phase === 'fight' && (st.heal > 0 || head.st === 'gasp' || n === 'anchor' && F.anchor.open() && !a.way) ? 1 : 0, 3, dt);
    if (st.phase === 'fight') {
      if (!st.won) {
        // it eats the lamps. The first seconds of every fight are free
        if (st.ft > (n === 'lantern' ? HELLO + 3 : 4)) st.light -= dt * S.flow * (n === 'head' ? 0.0075 : (FLIP ? 0.0080 : 0.0066));
        if (n === 'head' ? head.st === 'calm' && head.t > 1 : st.ft > (n === 'lantern' ? HELLO : 2.6)) G.hint(n === 'head' ? 'kHead' : F[n].hint);
      } else if ((clear() || st.rest > 2) && (st.rest += dt) > 0) {
        // a breath
        st.light = Math.min(1, st.light + dt * 0.035); const next = st.f + 1; if (st.rest > 2.6) { const s = FIGHTS[next] === 'head' ? HEADS[0] : F[FIGHTS[next]].at(); bubbles(s[0], s[1], dt, 2.2 * sstep(2.6, 4.6, st.rest)); }
        if (st.rest > (CHECKS.includes(next) ? 5.6 : 4.6)) { const c = CHECKS.indexOf(next); if (c > 0) { G.checkpoint(c); play('horn', { volume: 0.5, rate: 0.55 }); } sluices.all(false, false); startFight(next); }
      }
      st.danger = clamp(1 - st.light * 1.08, 0, 1); if (st.light <= 0) return lose('dark');
      if (st.light < 0.24 && !st.beat) { st.beat = true; G.loop('heart', 0.7); } else if (st.light > 0.34 && st.beat) { st.beat = false; G.stopLoop('heart', 1); }
    }
  }
  function lose(why) { go('lost'); G.stopLoop('heart', 1); G.fail(why); }

  // ================================================================ the first second: right under the surface an eye opens and looks at us; then back to the ledge, where the first arm comes up
  const EYE_AT = [-20, -158], wakes = { on: false, t: 0 };
  const opening = {
    hold: 1.15,
    begin(quick) { if (quick) return; Object.assign(wakes, { on: true, t: 0 }); Object.assign(head, { on: true, st: 'wakes', t: 0, open: 0, want: 0, eyes: 0, glow: 0, out: 0, lean: 0, roll: -0.62, yaw: 1.13 }); },
    end() { if (wakes.on) { wakes.on = false; if (head.st === 'wakes') head.on = false; } },
    hero(t, P, L) { const tall = core.view.tall, [x, z] = EYE_AT; P.set(x + 9 - 2 * t, lake.level + 17 - 1.5 * t, z + (tall ? 44 : 38) - 2 * t); L.set(x, lake.level - 1, z - 2); return tall ? 62 : 50; },
  };
  function wakeStep(w) {
    const h = head, t = wakes.t += w, [x, z] = EYE_AT; if (h.st !== 'wakes') { wakes.on = false; return; }
    // the left eye of the head lies at this place, a few metres under water, and looks up at us; when the camera is on its way home it sinks
    h.eyes = damp(h.eyes, t < 0.28 || t > 0.72 && t < 0.84 ? 0 : 1.7, t < 0.28 ? 9 : 24, w); h.q.setFromEuler(E.set(h.lean, h.yaw, h.roll, 'YXZ')); V.set(-16.8, 14.5, 7.8).multiplyScalar(head.size).applyQuaternion(h.q); h.p.set(x - V.x, lake.level - 4.5 - 46 * sstep(1.2, 2.7, t) - V.y, z - V.z);
    if (t > 0.3 && !wakes.said) { wakes.said = true; place.voice.say('valley-moan', { volume: 0.7, rate: 1.0 }); lake.ring(x, z, 1.0); } if (t > 0.3) bubbles(x + 9, z + 4, w, 1.2); if (t > 2.8) { wakes.on = false; h.on = false; }
  }

  // ================================================================ lost: the last lamp goes out, and in the dark two eyes open, one on each side of the church tower (losses.js calls this)
  const night = { on: false, t: 0, said: 0, r: 0, e: 0, x: 0, z: 0 }, EXP = G.post.FX.uExp;
  function nightStep(w) {
    const n = night, h = head; n.t += w; const t = n.t, on = (k, f) => { if (n.said === k) { n.said++; f(); } };
    // the arms sink; what is left of the light draws together round the church, and goes out
    if (t > 0.3) on(0, () => { for (const a of K.arms) if (!a.way) a.on = false; K.chain.on = false; st.lampFalls = null; for (const b of boats) b.on = false; if (h.on) { h.on = false; } K.hat.mode = 'worn'; Object.assign(h, { on: true, st: 'lost', t: 0, open: 0, want: 0, eyes: 0, glow: 0, out: 0, lean: 0.05, roll: 0.07, yaw: 0 }); h.p.set(n.x + 5, -400, n.z - 70); K.lit = 0; built.lampsOut = true; lake.uInk.value.set(0, 0, 0, 0); });
    n.r = lerp(25, -3, sstep(0.62, 1.30, t)) + (t < 1.3 && t > 0.5 ? 3.5 * Math.sin(t * 47) * Math.sin(t * 31) : 0); if (t > 1.28) on(1, () => play('clang', { volume: 0.5, rate: 0.45 }));
    EXP.value = 1.10 * (lerp(1, 0.13, sstep(0.50, 1.30, t)) + 0.44 * sstep(1.75, 3.0, t)); K.lit = sstep(1.9, 3.0, t);
    if (t > 1.62) on(2, () => { G.kick(3, 1); place.voice.say('valley-moan', { volume: 1, rate: 0.62 }); play('burst', { volume: 0.5, rate: 0.45 }); lake.ring(h.p.x, h.p.z + 30, 2.2); });
    // open, and wide open; then from time to time a blink, both or only one
    const c = (t - 1.62) % 4.6, blink = t > 4 && c > 0 && c < 0.24; n.e = damp(n.e, t < 1.62 || blink ? 0 : 1.55 + 0.35 * Math.sin(t * 2.2), t < 1.62 ? 9 : 26, w); h.eyes = n.e;
    // it comes nearer and bends down to us
    h.p.z = n.z - 70 + 15 * sstep(1.7, 3.6, t); h.lean = 0.05 + 0.11 * sstep(1.8, 3.4, t); h.p.y = (t < 1.4 ? -400 : lake.level - 7) + 5 * sstep(1.6, 3.2, t) + 1.2 * Math.sin(t * 0.9);      /* nobody sees it come: it rises where it is darkest */
    if (R() < w * 14 && t > 1.7) fx.blow(h.p.x + (R() - 0.5) * 80, lake.level + 0.4, h.p.z + 26 + R() * 10, 0, 1 + R() * 2, 0, 1.4, 5, 1.6, WATERY, { alpha: 0.4 });
  }
  function lostShot(lost) {
    if (!lost) go('lost');      /* only the bullets are gone: then it eats the last lamps all the same */ const [x, , z] = built.info.church; Object.assign(night, { on: true, t: 0, said: 0, r: 25, e: 0, x, z });
    const shot = (t, P, L) => { const tall = core.view.tall, k = sstep(1.55, 3.2, t); P.set(x + (tall ? 5 : 9), lake.level + 3.2, z + (tall ? 134 : 104) - 5 * t); L.set(x + 2, lake.level + (tall ? 21 : 22) + 7 * k, z - 20); G.losses.st.shake = t > 1.62 ? 1.1 * Math.exp(-(t - 1.62) * 2.6) : 0; return tall ? 74 : 60; };
    shot.low = 2.6; shot.end = () => { night.on = false; head.on = false; EXP.value = 1.10; K.lit = 1; built.lampsOut = false; }; return shot;
  }

  // ================================================================ the end: it lets go of everything
  const wk = { real: 0, t: 0, cut: -1, said: 0 }, look = vec(), once = (n, f) => { if (wk.said === n) { wk.said++; f(); } };
  function startEnd() {
    S.cam = 'film'; S.play = false; G.finish(); go('over'); st.end = 0; st.beat = false; G.stopLoop('heart', 0.3); Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0 }); head.st = 'over'; head.t = 0; for (const b of boats) if (!b.sink) b.on = false;
    wk.x = head.p.x; wk.z = head.p.z; wk.y = 397; sluices.all(false, false); lake.to(FULL, 9);
  }
  const rate = (r) => r < 1.8 ? 0.45 : 1;
  function endStep(w) {
    const t = wk.t += w, h = head; st.end = t;
    if (h.on) {
      h.out = t < 1.3 ? damp(h.out, 2.6, 3, w) : damp(h.out, 0, 1.4, w); h.eyes = damp(h.eyes, t > 1.1 ? 0 : 1.5, 4, w); h.want = t > 1.2 ? 1.0 : 0.4 + 0.5 * Math.abs(Math.sin(t * 14)); h.roll = damp(h.roll, t > 2 ? 0.24 : 0.12 * Math.sin(t * 21), 4, w); const sink = sstep(1.9, 7.0, t); h.yaw += sink * 3.0 * w; h.p.y = lerp(REST, lake.level - 150, sstep(2.0, 6.8, t)); h.p.x = lerp(wk.x, wk.x * 0.7, sink);
      if (t > 0.9) once(0, () => { G.kick(6, 3); place.voice.say('valley-moan', { volume: 1, rate: 0.75 }); for (const a of wave) if (a.on) { a.way = ''; K.kill(a, R() < 0.5 ? 'tree' : 'pearls', a.side); } for (let i = 0; i < 24; i++) { V.set(h.p.x + (R() - 0.5) * 50, h.p.y + R() * 46, h.p.z + 34 * R()); fx.spark(V.x, V.y, V.z, (R() - 0.5) * 30, R() * 22, 5 + R() * 18, 1.1, 0.10); } });
      if (t > 3.8) once(1, () => { K.hat.mode = 'swims'; K.hat.v.set(-1.5, 0, 3); K.hat.w = 0.2; place.splash(V.copy(K.hat.p).setY(lake.level), 3); play('wave', { volume: 1, rate: 0.8 }); });
      lake.flow(h.p.x, h.p.z, 2.4 * sstep(2.1, 4.0, t) * sstep(8.4, 6.7, t), 1.6); if (h.p.y < lake.level - 146) h.on = false;
    }
    if (t > 6.95) once(2, () => { K.hat.throw('home', 1.9, () => { const H = K.hatHome; play('bell', { volume: 0.9, rate: 1.1 }); play('crash', { volume: 0.4, rate: 1.3 }); fx.dust(H.p.x, H.p.y, H.p.z, 8, 4, 1.5); G.kick(2, 0); }); place.splash(V.copy(K.hat.p).setY(lake.level), 5); play('burst', { volume: 0.7, rate: 0.7 }); play('wave', { volume: 1, rate: 1.1 }); G.kick(4, 2); lake.flow(0, -850, 0); });
    // the lamps come on again, from the church outwards
    if (t > 8.7) st.light = Math.min(1.05, st.light + w * 0.34); if (t > 9.1) once(3, () => { built.ring(1); place.voice.say('valley-bell', { volume: 0.8 }); });
  }
  function film(dt) {
    const r = wk.real += dt, w = dt * rate(r), tall = core.view.tall; endStep(w); const t = wk.t; let fov = 50, cut;
    if (t < 2.0) { cut = 1; cam.position.set(wk.x - 34 + t * 8, wk.y + 26, wk.z + (tall ? 172 : 132)); look.set(wk.x, wk.y + (tall ? 52 : 44), wk.z); fov = tall ? 62 : 52; }
    else if (t < 6.7) { cut = 2; const a = (t - 2.0) * 0.12; cam.position.set(wk.x - 46 + a * 50, FULL + 138 - a * 20, wk.z + 168); look.set(wk.x * 0.86, FULL - 2, wk.z); fov = tall ? 62 : 46; }
    else { cut = 3; const H = K.hatHome.p; cam.position.set(H.x + 62, FULL + 15, H.z + 88); V.copy(K.hat.p); look.lerp(V, wk.cut === 3 ? 1 - Math.exp(-dt * 5) : 1); fov = tall ? 64 : 50; if (t > 9.75) { S.cam = 'quiet'; qt.t = 0; qt.fov = fov; } }
    wk.cut = cut; cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = fov;
    if (!G.reduced && cut === 1) { const k = 0.006 * Math.exp(-t); cam.rotation.x += Math.sin(r * 61) * k; cam.rotation.y += Math.sin(r * 73 + 1) * k; }
  }
  const qt = { t: 0, fov: 50 }, qp = vec(), ql = vec();
  function quiet(dt) {
    const t = qt.t += dt, e = sstep(0.1, 5.5, t), tall = core.view.tall; if (t <= dt) { qp.copy(cam.position); ql.copy(look); }
    endStep(dt); const a = Math.sin(t * 0.05) * 14; cam.position.copy(qp).lerp(V.set(-96 + a, 470, -150), e); look.copy(ql).lerp(V.set(tall ? 20 : 44, tall ? 418 : 412, -640), sstep(0.1, 4.6, t)); cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = lerp(qt.fov, tall ? 62 : 50, e); if (t > 4.0 && !wk.told) { wk.told = true; G.end(); } G.aside(0.30);
  }
  function attract(dt) {
    st.attract += dt; const t = st.attract, tall = core.view.tall, a = Math.sin(t * 0.045); st.light = 0.75 + 0.25 * Math.sin(t * 0.2);
    // it plays with the towers
    if (!st.shown) { st.shown = true; [[-104, -292, 1], [16, -372, 1], [112, -470, -1], [-30, -540, -1], [52, -600, 1]].forEach(([x, z, s], i) => { const b = [A.lantern, A.bell, A.saw, A.twin0, A.twin1][i]; Object.assign(b, { side: s, e: 1, way: '', twist: null, sway: 7 }); base(b, x, z, V.set(x + 34 * s, FULL + 58 + 16 * (i & 1), z + 20), V2.set(-6 * s, 40, -8)); }); }
    cam.position.set(-128 + a * 34, 424 + Math.sin(t * 0.06) * 5, -196 - a * 60); look.set(tall ? -10 : 30, tall ? 430 : 434, -560); cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = tall ? 60 : 46; G.aside(0.34);
  }

  const dark = () => { if (night.on) { lake.uDark.value.set(night.x, night.z - 4, night.r); K.lamps = clamp(night.r / 25, 0, 1) * 0.3; return; } lake.uDark.value.set(-20, -430, st.phase === 'attract' || st.light >= 1 ? lerp(8, 235, clamp(st.light, 0, 1)) + (st.light >= 1.04 ? 400 : 0) : lerp(8, 235, clamp(st.light, 0, 1))); K.lamps = st.light; };
  const active = () => FIGHTS[st.f];
  const mission = {
    id: 'c16', own, targets, st, K, F, A, light: 'lamps', help: 1.15, windMarks: 0, pause: 0.7, bells, gates: sluices.gates, get cut() { return { n: wk.cut, seconds: wk.real }; }, get danger() { return st.danger; }, get stage() { return st.phase; },
    watch: () => ({ fight: st.phase + ' ' + active() + (st.won ? ' won' : ''), head: head.on ? head.st + st.round : '-', light: Math.round(st.light * 10) / 10 }),
    count(s) { s.targets = 11; const gone = [0, 1, 2, 3, 4, 6, 7, 8][st.f] + (st.won ? (st.won === 'twins' ? 2 : 1) : 0) + head.hearts.filter((h) => h.off).length; s.targetsLeft = Math.max(0, 11 - gone); },
    wind: (w) => 1.0 + Math.sin(w * 0.21) * 0.7, slowmo: () => lerp(1, 0.55, st.slow), pulse: (t) => st.beat ? G.beat(t) : 0, filmRate: () => S.cam === 'film' ? rate(wk.real) : 1, hit, story, aimTargets, lostShot,
    move(w) { S.dw = w; if (S.cam === 'film' || S.cam === 'quiet') { K.step(w); boatStep(w); falls(w); } else { if (st.phase === 'fight') fight(w); K.step(w); falls(w); boatStep(w); sluices.step(w); } for (const b of bells) b.step(w); wetBells(); if (st.ink > 0) { const u = lake.uInk.value; st.ink = Math.max(0, st.ink - w * 0.13); u.z = Math.min(190, u.z + 44 * w * st.ink); u.w = sstep(0, 0.4, st.ink); } if (st.phase !== 'fight' || active() !== 'anchor' || st.won) built.tilt.v = damp(built.tilt.v, 0, 2.4, w); if (night.on) nightStep(w); if (wakes.on) wakeStep(w); dark(); },
    /** the good player */
    pick() {
      const n = active(), up = [...tBoat, ...tHeart].find((t) => t.on); if (up) return up; if (st.phase !== 'fight' || st.won) return null; const lever = sluices.targets.find((t) => t.on);
      if (n === 'head') return head.st === 'calm' && head.t > 0.6 && sluices.opened() < 2 ? lever : null; if (n === 'anchor' && !tJoint.anchor.on) return st.ft > 3 && sluices.opened() < 2 ? lever : null;
      const list = F[n].arms.map((k) => tJoint[k]).filter((t) => t.on); return list[0] || null;
    },
    ready: (t) => t === mission.pick() || t.kind === 'joint' && active() === 'twins',      /* either of the two, whichever stands in the glass */
    ride: (t) => t.kind === 'joint' && (t.n === 'thief' || t.n === 'thrower' || t.n === 'anchor' || t.n === 'bell') || t.kind === 'heart' && head.hearts.filter((h) => !h.off).length === 1 ? SHORT : null,
    begin(n) {
      wakes.on = wakes.said = false; const i = CHECKS[n]; K.reset(); for (const b of bells) b.reset(n > 0); Object.assign(st, { phase: 'fight', t: 0, danger: 0, slow: 0, light: n ? 0.85 : 1, heal: 0, end: -1, rest: 0, won: '', ink: 0, beat: false, lampFalls: null, sawFalls: null, lamp: 0, dir: vec(1, 0, 0), shown: false, hello: false }); Object.assign(wk, { real: 0, t: 0, cut: -1, said: 0, told: false }); home.on = false; bellM.userData.free = false; built.tilt.v = 0; for (const b of boats) Object.assign(b, { on: false, held: false, sink: false, hitWater: false });
      lake.uInk.value.set(0, 0, 0, 0); lake.flow(0, -850, 0); sluices.all(false, false); lake.set(FULL); place.setLight('lamps'); startFight(i, true); K.step(0); dark(); aimTargets();
    },
    remember() {},
    frame() { const t = S.focus, home_ = -3.5 * Math.PI / 180; if (t?.on) return { y: t.ay * 0.8, p: lerp(home_, t.ap - 2 * Math.PI / 180, 0.5) }; const n = active(), p = n === 'head' ? HEADS[st.round % 3] : F[n].at(); return { y: G.gun.yawOf(V.set(p[0], 420, p[1])) * 0.8, p: home_ }; },
    film, quiet, attract, opening,
    lamps(glow) {
      const tw = 0.8 + 0.2 * Math.sin(S.w * 6);
      for (const a of K.arms) if (a.on && a.heat > 0.02 && a.e > 0.4) { const open = a.eye.y > lake.level - 14; if (!open || a.bare) continue; const k = a.heat * (a.eye.y > lake.level ? 1 : 0.35); glow(V.copy(a.eye).addScaledVector(toEye(a.eye), 0.6), a.lens * 1.5, 2.6 * tw * k, 0.85 * tw * k, 0.12 * k, 4); lake.lamp(a.eye.x, a.eye.y, a.eye.z, 2.2 * k, 0.6 * k, 0.08 * k, a.lens * 1.6); }
      const L = st.lampFalls, a = A.lantern; if (st.phase === 'fight' && active() === 'lantern' && !a.way && a.e > 0.5) { const k = st.lamp; glow(V.copy(a.tip).addScaledVector(st.dir, 2), 11 + 11 * k, (1.5 + 1.1 * k), (1.05 + 0.8 * k), (0.42 + 0.38 * k), 7 + 6 * k); lake.lamp(a.tip.x, a.tip.y, a.tip.z, 2.4 + 2 * k, 1.7 + 1.4 * k, 0.7 + 0.6 * k, 9); } if (L) { const k = L.p.y > lake.level ? 1 : 0.55; glow(V.copy(L.p).add(D1.set(0, L.wet ? 3 : 0, 3)), 8, 1.5 * k, 1.05 * k, 0.45 * k, 6); }
      if (active() === 'thief' && A.thief.on && !A.thief.way) glow(V.set(A.thief.pts[0], A.thief.pts[1] + 1, A.thief.pts[2] + 1), 3.6, 1.9, 1.05, 0.38, 3);
      if (head.on) { const k = head.eyes; for (const s of [-1, 1]) { glow(night.on ? V.set(s * 17.2, 14.5, 11).applyMatrix4(head.root) : V.set(s * 16.8, 14.5, 7.8).applyMatrix4(head.root), night.on ? 21 : 10, 0.5 * k, 1.7 * k, 2.0 * k, 4); if (night.on && k > 0.05) lake.lamp(V.x, V.y, V.z, 0.8 * k, 2.6 * k, 3.1 * k, 9); } if (head.open > 0.3) for (const h of head.hearts) if (!h.off) glow(V.copy(h.p).addScaledVector(toEye(h.p), 3), 3.3 * head.heart, 2.4 * head.open * tw, 0.7 * head.open * tw, 0.1, 4); if (head.out > 0.1) glow(V.set(0, 5, 14).applyMatrix4(head.root), 40, 3 * head.out, 1.3 * head.out, 0.3 * head.out, 8); }
      for (const b of boats) if (b.on && !b.sink) glow(V.copy(b.p).add(D1.set(0, 1.4, 0)), 2.4, 2.2, 0.9, 0.2, 3);
    },
    look(visible) {
      // what they hold
      const a = A.lantern, L = st.lampFalls; if (st.phase === 'fight' && active() === 'lantern' && a.on && !a.way && a.e > 0.2 && st.dir) { K.set(K.lamp, a.tip, Q.setFromUnitVectors(ZAX, st.dir), LAMP_); K.lamp.userData.heat = 1.4; } else if (L) { K.set(K.lamp, L.p, Q.setFromEuler(E.set(S.w * (L.wet ? 0 : 3) + 0.9, 0.4, 0)), LAMP_); K.lamp.userData.heat = 1.0; } else K.lamp.userData.on = false;
      beam.m.visible = !L && K.lamp.userData.on; if (beam.m.visible) { beam.uAt.value.set(a.tip.x, a.tip.y, a.tip.z, 1 - 0.55 * st.lamp); beam.uDir.value.copy(st.dir); }
      const s = A.saw, z = st.sawFalls; if (st.phase === 'fight' && active() === 'saw' && s.on && !s.way && s.e > 0.2) { V.copy(s.eye); Q.setFromUnitVectors(ZAX, toEye(V)).multiply(Q2.setFromAxisAngle(ZAX, F.saw.turn(st.ft))); K.set(K.saw, s.tip, Q, 2.15); } else if (z) K.set(K.saw, z.p, Q.setFromEuler(E.set(1.45, z.a, 0, 'YXZ')), 2.15); else K.saw.userData.on = false;
      const c = A.anchor; if (st.phase === 'fight' && active() === 'anchor' && c.on && !c.way && c.e > 0.6) K.set(K.clamp, c.tip, Q.setFromAxisAngle(ZAX, 1.1), 2.8); else K.clamp.userData.on = false;
      boats.forEach((b) => { if (b.on) K.set(b.m, b.p, Q.setFromEuler(E.set(b.held ? 0.3 : b.spin, b.held ? A.thrower.ph : b.spin * 0.7, b.held ? 0.2 : b.spin * 0.4)), 2.3); else b.m.userData.on = false; });
      K.look(visible); for (const b of bells) visible(b.mesh, true, 3, 0);
    },
    shadowAt(out) { if (head.on) { out.copy(head.p); return 60; } out.set(0, 420, -400); return 160; },
    sounds: () => place.sounds(), dispose() { night.on = false; built.lampsOut = false; bellM.userData.free = false; built.tilt.v = 0; lake.uDark.value.set(0, -430, 1e4); lake.uInk.value.set(0, 0, 0, 0); sluices.all(false, false); lake.flow(0, -850, 0); K.reset(); K.dispose(); own.dispose(); },
  };
  st.dir = vec(1, 0, 0);
  return mission;
}
