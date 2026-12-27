// The clock tower of mission c13: how it stands, walks, keeps time and comes apart. What the player has to do with it is in mission-clock.js. Model: city/clock.bin (dev/canyon-sniper/city/make_clock.py).
// Everything moves by one number: C.b, the beats since the beginning. Whatever wants to know where something will be asks for a beat, now or later.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, sstep } from './core.js';
import { STEPS, footAt, street, wayAt } from './city-map.js';

export const BEAT = 1.5, STEP = 2;       // seconds of a beat; beats of a step
const LEGS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
export const STOREYS = ['body', 'shaft0', 'shaft1', 'head', 'belfry', 'spire'], TOPS = [168, 209.5, 250, 314, 348, 424], FEET = [86, 168, 209.5, 250, 314, 348];

export function createClockwork(G, own, pack) {
  const { metals, core, S, cam } = G, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), A = vec(), B = vec(), D = vec(), H = vec(), F = vec(), KN = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), XA = vec(1, 0, 0), ZA = vec(0, 0, 1), info = pack.js, id = {};
  info.pieces.forEach((p, i) => { if (p) id[p.name] = i; });
  const tower = metals.skeleton(own, pack, ['clock', 'clock_far'], info.pieces, { PLATES: 1 });
  tower.mat.uniforms.uKit = metals.kitWith({ 2: ['#2c5a50', 0.25, 0.46], 10: ['#141a20', 0.55, 0.42], 8: ['#4b515c', 0, 0.82], 11: ['#cfc6ae', 0, 0.35], 1: ['#b98436', 1, 0.28], 12: ['#05060a', 0, 0.7] });
  tower.mat.uniforms.uSand.value = 0;
  G.place.streetlit(tower.mat, 1.6, { blocks: [2.1, 4.6] });
  own.shadowOf(tower.caster(pack.geo.clock_far));

  // ---------------------------------------------------------------- the glass of the dial: milk glass before the moon, with the shadows of slow wheels behind it
  const [DY, DR] = info.dial, glassMat = own.shader({
    side: THREE.DoubleSide, uniforms: { uM: { value: new THREE.Matrix4() }, uMoonD: { value: vec(0, 0, -1) }, uMoonC: { value: vec(1, 1, 1) }, uMoonR: { value: 0.03 }, uLamp: { value: 1 }, uTurn: { value: 0 } },
    vertexShader: `uniform mat4 uM; out vec2 vQ; out vec3 vP; void main() { vQ = position.xy; vec4 w = uM * vec4(position.xy * ${DR.toFixed(1)}, position.z, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
    uniform vec3 uMoonD, uMoonC; uniform float uMoonR, uLamp, uTurn; in vec2 vQ; in vec3 vP;
    float cog(vec2 p, float r, float n, float a) { float d = length(p), t = atan(p.y, p.x) + a, k = r * (1. + .07 * smoothstep(-.3, .3, cos(t * n))); float body = smoothstep(.012, -.012, d - k) * smoothstep(-.012, .012, d - r * .78), sp = smoothstep(.02, -.02, abs(sin(t * 2.5)) * d - .035) * step(d, r * .8), hub = smoothstep(.012, -.012, d - r * .2); return max(body, max(sp, hub)); }
    void main() {
      vec3 e = vP - uCam, d = normalize(e); float c = acos(clamp(dot(d, uMoonD), -1., 1.)), r = length(vQ);
      // the moon behind milk glass: its edge is soft, its light runs through the whole pane
      float disc = smoothstep(uMoonR * 1.12, uMoonR * .86, c), halo = exp(-max(c - uMoonR * .8, 0.) * 30.);
      vec3 a = normalize(cross(uMoonD, vec3(0., 1., 0.))), b = cross(a, uMoonD); vec2 m = vec2(dot(d, a), dot(d, b)) / uMoonR; float sea = smoothstep(.44, .62, texture(uNoise, m * .16 + .37).r);
      vec3 col = uMoonC * (disc * (1.55 - .30 * sea) + halo * .42) + vec3(1.0, .60, .24) * uLamp * (.42 - .16 * r) + uAmbSky * .35;
      float w = max(cog(vQ - vec2(-.24, -.10), .42, 26., uTurn), max(cog(vQ - vec2(.36, .24), .27, 17., -uTurn * 1.55 + .2), cog(vQ - vec2(.16, -.50), .21, 13., uTurn * 2.)));
      col *= 1. - .34 * w; float pane = texture(uNoise, vQ * .7).r; col *= .90 + .2 * pane; col *= smoothstep(1.02, .93, r) * .4 + .6;
      o = vec4(haze(col, vP), 1.);
    }` });
  const disc = new THREE.Mesh(own.keep(new THREE.CircleGeometry(1, 48)), glassMat); disc.frustumCulled = false; own.add(disc); disc.geometry.translate(0, 0, 0);

  const C = {
    b: 0, rate: 1, n: 0, x: 0, y: 0, z: 0, yaw: 0, q: new THREE.Quaternion(), p: vec(), sag: 0, lean: 0, tip: 0, limp: 0, amp: 0.14, hub: [1, 1, 1], door: [0, 0, 0], wheel: [true, true, true], weight: [true, true, true], shells: 3, spin: 0, hour: 0, torn: [0, 0, 0, 0], catch: 0, arms: 0, drop: STOREYS.map(() => 0), gone: new Set(), rodOff: 0, order: [0, 1, 2], hold: 1, wide: 1,
    dark: 0, dead: false, kneel: 0,
  };
  const HIP = info.hip, KNEE = info.knee, FOOT = info.foot, L1 = Math.hypot(KNEE[0] - HIP[0], KNEE[1] - HIP[1], KNEE[2] - HIP[2]), L2 = Math.hypot(FOOT[0] - KNEE[0], FOOT[1] - KNEE[1], FOOT[2] - KNEE[2]);
  const HIDE = vec(0, -5000, 0), ZERO = new THREE.Quaternion();
  /** puts a piece where the tower has it. off: moved in the space of the tower; turn: turned around a point of it */
  function bone(name, off = null, turn = null, about = null) {
    const i = id[name], c = info.pieces[i].c;
    if (C.gone.has(name)) return tower.bone(i, HIDE, ZERO);
    A.set(...c);
    if (turn) { A.sub(about).applyQuaternion(turn).add(about); Q2.copy(C.q).multiply(turn); } else Q2.copy(C.q);
    if (off) A.add(off);
    A.applyQuaternion(C.q).add(C.p);
    tower.bone(i, A.sub(B.set(...c)), Q2);
  }
  /** a point of the tower in the world. k: which storey carries it */
  const world = (p, out, k = 0) => out.copy(p).setY(p.y - C.drop[k]).applyQuaternion(C.q).add(C.p);

  // ---------------------------------------------------------------- time: where everything is at beat b
  /** how far shutter k is open: three lamps count in, then it stands open for a beat, once in every bar */
  const slot = (k) => C.order.indexOf(k), openAt = (k, b) => { const t = ((b - slot(k)) % 4 + 4) % 4, h = C.hold; return t < h ? sstep(0, 0.14, t) * (1 - sstep(h - 0.12, h, t)) : 0; };
  /** beats until shutter k opens next (0 while it is open) */
  const wait = (k, b) => { const t = ((b - slot(k)) % 4 + 4) % 4; return t < C.hold * 0.7 ? 0 : 4 - t; };
  /** the way a clockwork moves: it stands for a beat, goes for a beat, stands for a beat, goes back. u in beats, 0..4 -> 1 .. -1. When it arrives it trembles a little */
  const mod = (x, m) => ((x % m) + m) % m, jump = (u) => u < 1 ? 1 + 0.012 * Math.exp(-u * 5) * Math.sin(u * 40) : u < 2 ? Math.cos(Math.PI * (u - 1)) : u < 3 ? -1 - 0.012 * Math.exp(-(u - 2) * 5) * Math.sin((u - 2) * 40) : -Math.cos(Math.PI * (u - 3));
  /** the weights: 0 left, 1 right go up and down in turn; 2 the great one comes down out of the belly on a longer beat, because the tower limps by then. -> how high the clasp is, over the feet */
  const LONG = 5, at_ = (k, b) => k < 2 ? mod(b + 2 * k, 4) : mod(b, LONG) * 4 / LONG, high = (k, b) => k < 2 ? 168 + 46 * jump(at_(k, b)) : 90 - 32 * jump(at_(2, b));
  /** 0..1: how free the clasp is: while the weight stands at that end */
  const free = (k, b) => { const u = at_(k, b); return u < 1 ? 1 : u > 3.82 ? 0.3 : 0; };
  /** beats until clasp k stands free next (0: now) */
  const until = (k, b) => { const u = at_(k, b); return u < 0.8 ? 0 : (4 - u) * (k < 2 ? 1 : LONG / 4); };
  /** the pendulum. As long as it only keeps time it swings as every pendulum does; when it strikes it stands at both ends (C.catch) */
  const swing = (b) => C.amp * lerp(Math.cos(Math.PI * b / 2), jump(mod(b, 4)), C.catch), side = (b) => { const u = mod(b, 4); return u < 0.98 ? 0 : u >= 2 && u < 2.98 ? 1 : -1; }, due = (k, b) => { const u = mod(b - 2 * k, 4); return u < 0.8 ? 0 : 4 - u; };      // which arm holds it now: 0 right, 1 left, -1 none; beats until arm k holds it

  // ---------------------------------------------------------------- walking
  /** where the foot of leg i stands at step n; a pair goes forward while the other one holds */
  const f0 = vec(), f1 = vec();
  function foot(i, n, out) {
    const [side, fore] = LEGS[i], pair = (side * fore > 0 ? 0 : 1), k = Math.floor(n), u = n - k, moving = (k & 1) === pair && n < STEPS + 1 && n > 0, at = (m, o) => { const [x, z] = footAt(Math.min(m, STEPS), side, fore); return o.set(x, street(x, z), z); };
    if (!moving) { const held = (k & 1) === pair ? k - 1 : k; return at(Math.max(held, 0), out); }
    at(Math.max(k - 1, 0), f0); at(k + 1, f1);
    const e = sstep(0.16, 0.92, u);
    out.copy(f0).lerp(f1, e); out.y += Math.sin(Math.PI * clamp((u - 0.12) / 0.80, 0, 1)) * (f0.distanceTo(f1) > 1 ? 17 : 5);
    return out;
  }
  const middle = (n) => wayAt(clamp((n - 0.5) / STEPS, 0, 1));
  function stand() {
    // the body hangs between its feet, a little lower while it walks, and sways to the side that carries
    const n = C.n, [x, z] = middle(n), go = sstep(0, 1, n) , u = n % 2 - 1, sway = Math.sin(Math.PI * n) * go;
    C.x = x; C.z = z;
    let y = 0; for (let i = 0; i < 4; i++) { foot(i, Math.floor(n), F); y += F.y / 4; }
    C.y = C.y ? damp(C.y, y, 3, G.dt || 0) : y;
    C.yaw = Math.atan2(-x, -z);       // it always looks at the rifle
    C.p.set(x, C.y - 5.5 * go - 2.2 * go * Math.abs(Math.sin(Math.PI * n)) - C.sag, z);
    C.q.setFromEuler(E3.set(C.tip + 0.010 * go * Math.sin(TAU * n), C.yaw, -0.016 * sway + C.lean + C.limp * 0.030 * Math.sin(Math.PI * n + 0.6), 'YXZ'));
    void u;
    for (let i = 0; i < 6; i++) bone(STOREYS[i], D.set(0, -C.drop[i], 0));
    const bell = D.set(0, -C.drop[4], 0); bone('bell', bell, Q1.setFromAxisAngle(ZA, C.toll || 0), H.set(0, 345, 0));
    // the hands: they point to where they should, in little jumps
    const m = C.hour, tick = Math.floor(m * 60) / 60, over = Math.exp(-((m * 60) % 1) * 9) * Math.cos(((m * 60) % 1) * 40) * 0.006;
    bone('hour', D.set(0, -C.drop[3], 0), Q1.setFromAxisAngle(ZA, -TAU * (tick / 12)), H.set(0, DY, 0)); bone('minute', D.set(0, -C.drop[3], 0), Q1.setFromAxisAngle(ZA, -TAU * (tick % 1) - over), H.set(0, DY, 0));
    // shutters and wheels
    info.wheels.forEach(([wx, wy, wz], k) => {
      const s = wy < 209 ? 1 : 2, o = C.door[k] * 7.4, d = -C.drop[s];
      bone(`door${k}l`, D.set(-o, d, 0)); bone(`door${k}r`, D.set(o, d, 0));
      if (C.wheel[k]) bone(`wheel${k}`, D.set(0, d, 0), Q1.setFromAxisAngle(ZA, (k & 1 ? -1 : 1) * C.spin), H.set(wx, wy, 0)); else tower.bone(id[`wheel${k}`], HIDE, ZERO);
    });
    for (let k = 0; k < 3; k++) {
      const h = high(k, C.b), rest = k < 2 ? 200 : 84;
      if (C.weight[k]) bone(`weight${k}`, D.set(0, h - rest, 0)); else tower.bone(id[`weight${k}`], HIDE, ZERO);
      if (C.weight[k] && k < 2) bone(`chain${k}`, D.set(0, Math.min(0, h - rest), 0)); else tower.bone(id[`chain${k}`], HIDE, ZERO);
    }
    // the pendulum
    H.set(...info.pivot); Q1.setFromAxisAngle(ZA, swing(C.b) + C.rodOff); const rod = Q1.clone();
    bone('rod', null, rod, H.clone());
    for (let k = 0; k < 3; k++) if (k >= 3 - C.shells) bone(`shell${k}`, null, rod, H.set(...info.pivot)); else tower.bone(id[`shell${k}`], HIDE, ZERO);
    // the two arms that catch the pendulum when it strikes; until then they lie folded against the body
    for (const e of [0, 1]) { H.set((e ? 1 : -1) * info.arm[0], info.arm[1], info.arm[2]); bone('arm' + e, null, Q1.setFromAxisAngle(ZA, (e ? -1 : 1) * 1.12 * (1 - C.arms)), H.clone()); }
    // legs: hip and foot are given, the knee goes where it must
    for (let i = 0; i < 4; i++) {
      const [side, fore] = LEGS[i]; H.set(side * HIP[0], HIP[1], fore * HIP[2]); foot(i, n, F); F.y += FOOT[1];
      if (C.torn[i] < 1) F.y -= 0;
      const r0 = B.set(side * (KNEE[0] - HIP[0]), KNEE[1] - HIP[1], fore * (KNEE[2] - HIP[2])).applyQuaternion(C.q).normalize().clone(), r1 = B.set(side * (FOOT[0] - KNEE[0]), FOOT[1] - KNEE[1], fore * (FOOT[2] - KNEE[2])).applyQuaternion(C.q).normalize().clone();
      const hip = world(H, A, 0).clone(), d = B.copy(F).sub(hip), L = clamp(d.length(), 20, L1 + L2 - 0.4), dir = d.normalize().clone(), a = (L1 * L1 - L2 * L2 + L * L) / (2 * L), h = Math.sqrt(Math.max(L1 * L1 - a * a, 0));
      const out = D.set(side * 0.72, 0.10 * C.kneel, fore * 0.70).applyQuaternion(C.q); out.addScaledVector(dir, -out.dot(dir)).normalize();
      KN.copy(hip).addScaledVector(dir, a).addScaledVector(out, h); const end = hip.clone().addScaledVector(dir, L);
      const limb = (name, rest, from, to, r) => { const k = id[name], c = B.set(...info.pieces[k].c).clone(), q = Q2.setFromUnitVectors(r, to.clone().sub(from).normalize()).multiply(C.q).clone(), p = c.clone().sub(rest).applyQuaternion(q).add(from); tower.bone(k, p.sub(c), q); };
      if (C.gone.has('legs')) { for (const s of ['thigh', 'shin', 'foot']) tower.bone(id[s + i], HIDE, ZERO); continue; }
      limb('thigh' + i, H.clone(), hip, KN, r0); limb('shin' + i, vec(side * KNEE[0], KNEE[1], fore * KNEE[2]), KN, end, r1);
      const k = id['foot' + i], c = vec(...info.pieces[k].c), rest = vec(side * FOOT[0], FOOT[1], fore * FOOT[2]), yq = Q2.setFromAxisAngle(H.set(0, 1, 0), C.yaw).clone(); tower.bone(k, c.clone().sub(rest).applyQuaternion(yq).add(end).sub(c), yq);
    }
    glassMat.uniforms.uM.value.compose(world(A.set(0, DY, 25.0), D, 3), C.q, H.set(1, 1, 1));
    glassMat.uniforms.uTurn.value = Math.floor(C.b) * 0.12 + 0.12 * sstep(0, 0.25, C.b % 1);
  }
  const place = G.place;
  return {
    C, tower, info, id, stand, world, foot, openAt, wait, slot, high, free, until, swing, side, due, bone, middle, glass: glassMat.uniforms, disc,
    reset() {
      Object.assign(C, { b: 0, rate: 1, n: 0, y: 0, sag: 0, lean: 0, tip: 0, limp: 0, amp: 0.14, shells: 3, spin: 0, rodOff: 0, dead: false, toll: 0, kneel: 0, catch: 0, arms: 0 });
      C.door.fill(0); C.wheel.fill(true); C.weight.fill(true); C.torn.fill(0); C.drop.fill(0); C.gone.clear();
      tower.reset(); tower.mat.uniforms.uHeat.value = 1;
    },
    /** what is in the picture, and how fine */
    look(glass) {
      const L = place.L; glassMat.uniforms.uMoonD.value.copy(L.uMoon.value); glassMat.uniforms.uMoonC.value.copy(L.uMoonC.value); glassMat.uniforms.uMoonR.value = L.uMoonR.value;
      const see = core.seen(A.copy(C.p).add(B.set(0, 220, 0)), 230, glass), near = C.p.distanceTo(cam.position) * core.U.uPix.value * core.view.DPR < 0.42 * core.tier.near;
      tower.meshes[0].visible = see && near; tower.meshes[1].visible = see && !near; disc.visible = see;
    },
  };
}
