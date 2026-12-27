// The long watch: one lamp in the night, and machines that want to put it out. They come in waves, each a little more than the one before. It ends when the lamp is dark.
// This file is the frame that all three watches share: the lamp and its small lamps (one for each life), the waves, the calm between them, the two paper lanterns after every fifth wave, the night that goes by, the end.
// What comes, from where and how it dies is written in watch-gorge.js, watch-fjord.js and watch-ravine.js; each hands a `world` to createWatch() (see the list there). Models: watch/watch.bin (dev/canyon-sniper/watch/make_watch.py).
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rng, sstep } from './core.js';
import { SMOKE } from './fx.js';

export const SUNRISE = 20;                        // after this wave the sun comes up
const FIRST = 3.4, CALM = 6, HANG = 14, MOST = 5;   // seconds before the first wave, between two, how long the paper lanterns wait; small lamps at most
/** what a paper lantern gives: its colour (the page may use the same), how often it may come */
export const GIFTS = {
  life: { tint: [2.6, 0.62, 0.50], most: 99 },    // one more small lamp
  bolt: { tint: [2.5, 1.45, 0.34], most: 3 },     // the rifle is quicker
  clip: { tint: [2.3, 1.75, 0.70], most: 2 },     // two more bullets in it
  slow: { tint: [0.66, 0.92, 2.4], most: 3 },     // they come slower
  burst: { tint: [2.7, 0.98, 0.22], most: 2 },    // what is hit takes along what stands near
  ward: { tint: [0.62, 2.0, 1.15], most: 2 },     // once in every wave the lamp throws one back
};

/** goes between two tables of light (LIGHTS of a place): colours and grade */
export function mixLight(G, a, b, k) {
  const { U } = G.core, F = G.FX;
  for (const c in a.colours) U[c].value.lerpVectors(a.colours[c], b.colours[c] || a.colours[c], k);
  F.uExp.value = lerp(a.exposure, b.exposure, k);
  F.uSat.value = lerp(a.sat, b.sat, k);
  F.uCool.value.lerpVectors(a.cool, b.cool, k);
  F.uWarm.value.lerpVectors(a.warm, b.warm, k);
}

/** big lenses gather light: in the night one sees more through the scope than with the bare eye. k: how much of it. exposure: of the place, if nobody else sets it for every picture */
export function gather(G, k, exposure = 0) {
  if (exposure) G.FX.uExp.value = exposure;
  if (!G.gun.glass() || k <= 0) return;
  const { U } = G.core;
  U.uAmbSky.value.multiplyScalar(1 + 1.5 * k); U.uAmbLow.value.multiplyScalar(1 + 2.6 * k); U.uBounce.value.multiplyScalar(1 + 1.6 * k); U.uSunCol.value.multiplyScalar(1 + 0.7 * k);
  U.uHazeNear.value.multiplyScalar(1 + 0.8 * k);
  G.FX.uExp.value *= 1 + 0.14 * k;
}

/**
 * world: { id, light, own, lamp: { at, size, turn, model }, gifts: [place, place], cams,
 *   waves(n, r) -> [{ kind, at, ... }] what comes and after how many seconds, hint(n) -> key or null,
 *   free(kind) is there a machine of this kind waiting? spawn(o) -> { kind, eta() seconds until it is at the lamp, on, pos },
 *   list: those that come just now, targets, aim(), hit(t, dir) -> the one that was destroyed or null, kill(one), blocked(t, dir, p),
 *   step(w, pace, strike), sky(night, dawn, st), lamps(glow), look(visible), sounds(), shadowAt(out), frame(st), attract(dt), dark(t, dt), reset(), dispose() }
 */
export function createWatch(G, pack, world) {
  const { S, fx, core, metals, play, R, cam } = G, { own } = world, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = vec(), V2 = vec(), V3 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), info = pack.js;
  own.pack(pack);
  const place = G.place, L = world.lamp, size = L.size ?? 1, turnQ = new THREE.Quaternion().setFromAxisAngle(YUP, L.turn ?? Math.atan2(G.gun.EP.x - L.at.x, G.gun.EP.z - L.at.z));
  const st = { phase: '', t: 0, wave: 0, lives: 3, calm: 0, queue: [], total: 0, night: 0, dawn: 0, danger: 0, lit: 1, dip: 0, up: {}, pace: 1, wards: 0, hurtAt: -9, clean: true, runs: 0, attract: 0, r: rng(1), offer: [], took: '', dark: 0, best: 0 };
  const FLAME = vec(...(L.flame || info.flame)).multiplyScalar(size).applyQuaternion(turnQ).add(L.at);

  // ================================================================ the lamp
  const metal = metals.metal(own, {});
  L.dress?.(metal);
  const parts = [];
  const stand = (name, at, scale = size, seed = 0.3) => { const m = metals.machine(own, pack, name, metal); Object.assign(m.userData, { pos: at.clone(), sand: L.sand ?? 0.6, seed, reach: 30 * scale }); metals.put(m, at, turnQ, scale); parts.push(m); return m; };
  if (L.model !== false) stand('beacon', L.at);
  const crownAt = L.crown || L.at, crownSize = L.crownSize ?? size;
  stand('crown', crownAt, crownSize);
  const bulbs = info.hooks.map((h, i) => { const at = vec(...h).multiplyScalar(crownSize).applyQuaternion(turnQ).add(crownAt), m = stand('bulb', at, crownSize, i * 0.17); m.userData.reach = 4 * crownSize; return { m, at, on: 0, want: 0, q: new THREE.Quaternion(), swing: i * 1.3, v: 0, glass: vec() }; });
  // a flame with a will of its own; the paper lanterns carry small ones
  const flameMat = own.shader({
    uniforms: { uQ: { value: pack.geo.fire.userData.q }, uAt: { value: new THREE.Vector4(0, 0, 0, 1) }, uK: { value: new THREE.Vector4(1, 0, 0, 0) } }, vertexShader: /* glsl */`
    uniform vec4 uQ, uAt, uK; in vec4 aN; out vec3 vN, vP; out float vH;
    void main() {
      vec3 p = position * uQ.w + uQ.xyz; float h = p.y / 6.6, t = uTime * 1.9 + uK.y; vH = h;
      p.xz *= 1. + .16 * sin(t * 6.1 + h * 5.) * h; p.x += (sin(t * 3.7 - h * 3.4) * .9 + sin(t * 9.1 - h * 7.) * .34) * h * h + uK.z * h * h * 1.6; p.z += cos(t * 4.3 - h * 3.) * .7 * h * h; p.y *= (.88 + .16 * sin(t * 5.3) * sin(t * 2.1)) * (.25 + .75 * uK.x);
      vP = uAt.xyz + p * uAt.w * (.35 + .65 * uK.x); vN = normalize(aN.xyz); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform vec4 uK; in vec3 vN, vP; in float vH;
    void main() { float f = abs(dot(normalize(vN), normalize(uCam - vP))), core_ = smoothstep(.25, .95, f) * smoothstep(1.05, .10, vH); vec3 c = mix(vec3(3.6, .72, .07), vec3(7.5, 4.4, 1.35), core_); c = mix(c, vec3(.5, .9, 2.2), smoothstep(.16, .0, vH) * .6); o = vec4(c * (.30 + .70 * uK.x), 1.); }
  `
  });
  const flames = [];
  const flame = (at, scale) => { const m = own.add(new THREE.Mesh(pack.geo.fire, flameMat)), o = { m, at, scale, k: 1, lean: 0, seed: flames.length * 2.7 }; m.matrixAutoUpdate = false; m.onBeforeRender = () => { flameMat.uniforms.uAt.value.set(o.at.x, o.at.y, o.at.z, o.scale); flameMat.uniforms.uK.value.set(o.k, o.seed, o.lean, 0); flameMat.uniformsNeedUpdate = true; }; flames.push(o); return o; };
  const fire = L.model !== false ? flame(FLAME, size) : null;

  // ================================================================ the two paper lanterns
  const paperMat = own.shader({
    side: THREE.DoubleSide, uniforms: { uQ: { value: pack.geo.paper.userData.q }, uM: { value: new THREE.Matrix4() }, uTint: { value: vec() } }, vertexShader: 'uniform vec4 uQ; uniform mat4 uM; in vec4 aN; out vec3 vP, vN, vL; void main() { vL = position * uQ.w + uQ.xyz; vP = (uM * vec4(vL, 1.)).xyz; vN = mat3(uM) * aN.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: /* glsl */`
    uniform vec3 uTint; in vec3 vP, vN, vL;
    void main() {
      vec3 N = normalize(vN), V = normalize(uCam - vP); float f = abs(dot(N, V)), a = atan(vL.x, vL.z), rib = smoothstep(.10, .02, abs(fract(a * 12. / 6.2832) - .5) ), fib = texture(uNoise, vec2(a * .9, vL.y * .09)).r, low = exp(-(vL.y + 6.) * .13);
      vec3 c = uTint * (.20 + 1.15 * low) * (.62 + .5 * fib) * (.55 + .45 * f) * (1. - .30 * rib); c += vec3(.62, .56, .44) * (uAmbSky * .5 + uSunCol * max(dot(N, uSun), 0.) * .3);
      o = vec4(haze(c, vP), 1.);
    }
  `
  });
  const gifts = world.gifts.map((home, k) => {
    const basket = metals.machine(own, pack, 'gift', metal), paper = own.add(new THREE.Mesh(pack.geo.paper, paperMat)), g = { k, home, basket, paper, sign: null, kind: '', state: 'off', t: 0, p: home.clone(), v: vec(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), glow: 0, tint: vec(), size: world.giftSize ?? 1, fire: null };
    basket.userData.pos = g.p; basket.userData.sand = 0;
    paper.matrixAutoUpdate = false;
    paper.onBeforeRender = () => { paperMat.uniforms.uM.value.copy(g.m); paperMat.uniforms.uTint.value.copy(g.tint).multiplyScalar(g.glow); paperMat.uniformsNeedUpdate = true; };
    g.fire = flame(vec(), 0.36 * g.size);
    g.target = { kind: 'gift', g, on: false, pos: g.p, vel: g.v, aim: vec(), r: 6.2 * g.size, view: 26 * g.size, rank: 0.2, worth: 0, sound: 'watch-gift', rate: 1, slow: 0.7 };
    return g;
  });
  const signs = Object.fromEntries(Object.keys(GIFTS).map((k) => { const m = metals.machine(own, pack, 'sign_' + k, metal); Object.assign(m.userData, { pos: vec(0, -900, 0), sand: 0 }); return [k, m]; }));
  /** what may be offered now: a small lamp whenever one is missing, and something else */
  function offer() {
    const r = st.r, pool = Object.keys(GIFTS).filter((k) => k !== 'life' && (st.up[k] || 0) < GIFTS[k].most), pick = () => pool.splice(Math.floor(r() * pool.length), 1)[0] || 'life', a = st.lives < 3 || !pool.length ? 'life' : pick(), b = pool.length ? pick() : a === 'life' ? null : 'life', two = r() < 0.5 && b ? [b, a] : [a, b];   // when nothing else is left only one rises
    gifts.forEach((g, i) => { if (!two[i]) return; Object.assign(g, { kind: two[i], state: 'rise', t: -i * 0.5, glow: 0, sign: signs[two[i]] }); g.tint.set(...GIFTS[two[i]].tint); g.p.copy(g.home); });
    st.offer = two;
    st.took = '';
    go('gift');
    play('watch-gift', { volume: 0.5, rate: 0.8 });
    G.emit('offer', { left: two[0], right: two[1], seconds: HANG });
    G.hint('gift');
  }
  function take(g, dir) {
    st.took = g.kind;
    st.up[g.kind] = (st.up[g.kind] || 0) + 1;
    g.state = 'taken'; g.t = 0;
    for (const o of gifts) if (o !== g && o.state !== 'off') { o.state = 'away'; o.t = 0; }
    const c = g.tint, p = g.p;
    fx.flash(p.x, p.y, p.z, 120, [c.x * 3, c.y * 3, c.z * 3]);
    fx.shock(p, 0.012);
    for (let i = 0; i < 70; i++) { const a = R() * TAU, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), s = 8 + R() * 22; fx.spark(p.x, p.y, p.z, Math.cos(a) * q * s, u * s + 4, Math.sin(a) * q * s, 0.8 + R() * 1.4, 0.10, g.kind === 'slow' ? 1 : 0); }
    apply(g.kind);
    G.hintDone('gift');
    G.emit('gift', { kind: g.kind, n: st.up[g.kind] });
  }
  // the numbers of the rifle belong to the armoury: what a lantern changes is taken back at the next beginning
  const hand = G.hand, given = {};
  const change = (k, f) => { const now = f(hand[k]); given[k] = { was: given[k] && given[k].now === hand[k] ? given[k].was : hand[k], now }; hand[k] = now; };
  const giveBack = () => { for (const k in given) { if (hand[k] === given[k].now) hand[k] = given[k].was; delete given[k]; } };
  function apply(kind) {
    if (kind === 'life') { st.lives = Math.min(MOST, st.lives + 1); G.emit('lamp', { lives: st.lives }); }
    if (kind === 'bolt') { change('bolt', (v) => v * 0.76); change('reload', (v) => v * 0.78); change('raise', (v) => v * 0.9); }
    if (kind === 'clip') { change('clip', (v) => v + 2); S.bulletsMax = hand.clip; }
    if (kind === 'slow') st.pace *= 0.92;
    if (kind === 'ward') st.wards = Math.max(st.wards, st.up.ward);
    G.rifle.handle?.(hand);
  }
  function giftsStep(w) {
    for (const g of gifts) {
      if (g.state === 'off') continue;
      g.t += w;
      const t = g.t, h = g.home, s = S.w * 0.7 + g.k * 2;
      V1.copy(g.p);
      if (g.state === 'rise') { const e = 1 - (1 - clamp(t / 2.6, 0, 1)) ** 3; g.p.set(h.x + Math.sin(s) * 1.6, lerp(h.y - 74, h.y, e) + Math.sin(s * 1.3) * 1.2, h.z + Math.cos(s * 0.8) * 1.4); g.glow = sstep(0, 1.2, t); if (st.phase !== 'gift') { g.state = 'away'; g.t = 0; } }
      else if (g.state === 'away') { g.p.y += (3 + 16 * sstep(0, 3, t)) * w; g.p.x += (g.k ? 7 : -7) * w; g.glow = sstep(9, 5, t); if (t > 9) g.state = 'off'; }
      else if (g.state === 'taken') {
        // it burns up, and its light flies over to the lamp
        g.glow = 2.6 * (1 - sstep(0, 0.7, t)) + 0.05;
        if (t < 1.1) for (let i = 0; i < 3; i++) { V2.copy(FLAME).sub(g.p); const a = 0.9 + R() * 0.5; fx.spark(g.p.x + (R() - 0.5) * 7, g.p.y + (R() - 0.5) * 9, g.p.z + (R() - 0.5) * 7, V2.x / a, V2.y / a + 4.9 * a, V2.z / a, a, 0.15, g.kind === 'slow' ? 1 : 0); }
        if (t > 0.9 && !g.sent) { g.sent = true; st.dip = -0.9; const c = g.tint; fx.flash(FLAME.x, FLAME.y, FLAME.z, 150 * size, [c.x * 3, c.y * 3, c.z * 3]); play('watch-gift', { volume: 0.4, rate: 1.5 }); }
        if (t > 1.2) { g.state = 'off'; g.sent = false; }
      }
      if (w > 0) g.v.copy(g.p).sub(V1).divideScalar(w);
      const face = Math.atan2(G.gun.EP.x - g.p.x, G.gun.EP.z - g.p.z), shrink = g.state === 'taken' ? 1 - sstep(0.1, 0.8, t) * 0.96 : 1;
      g.q.setFromEuler(E.set(Math.sin(s * 1.1) * 0.04, face + Math.sin(s * 0.5) * 0.16, Math.sin(s * 0.9) * 0.05 + S.wind * 0.004, 'YXZ'));
      metals.put(g.basket, g.p, g.q, g.size * shrink);
      g.m.copy(g.basket.matrix);
      g.fire.at.set(0, -7.1, 0).applyMatrix4(g.m); g.fire.k = Math.min(1, g.glow) * shrink;
      metals.put(g.sign, V2.set(0, 0.6, 5.9).applyMatrix4(g.m), g.q, g.size * shrink); g.sign.userData.pos.copy(V2);
      if (g.state === 'off') { g.p.y = -900; g.sign.userData.pos.y = -900; }
    }
  }
  const E = new THREE.Euler();

  // ================================================================ the waves
  const go = (p) => { st.phase = p; st.t = 0; };
  const left = () => st.queue.length + world.list.length;
  /** Whoever loses a lamp in the first three waves is new here: what comes next is slower, a little less of it, with more air between, and the bullet reaches a little wider. It wears off with every wave that is held. Nobody is told */
  function softer(list) {
    const e = st.ease;
    if (e < 0.05) return list;
    const keep = Math.max(1, Math.round(list.length * (1 - 0.28 * e))), some = list.filter((q) => q.big || q.kind === 'whale' || q.kind === 'bird');
    for (const q of list) if (some.length < keep && !some.includes(q)) some.push(q);
    return some.sort((a, b) => a.at - b.at).map((q, i) => ({ ...q, at: q.at * (1 + 0.5 * e), v: q.v * (1 - 0.17 * e) }));
  }
  function wave(n) {
    st.wave = n;
    go('wave');
    st.queue = softer(world.waves(n, st.r).sort((a, b) => a.at - b.at));
    st.total = st.queue.length;
    st.clean = true;
    st.wards = st.up.ward || 0;
    st.offer = [];
    const boss = n % 10 === 0;
    play('watch-horn', { volume: boss ? 0.8 : 0.45, rate: boss ? 0.72 : 1 });
    G.emit('wave', { n, boss, fresh: n % 10 === 5, count: st.total });
    st.tip = world.hint(n);
  }
  function done() {
    G.points('hits', 40 + 12 * st.wave);
    if (st.clean) st.ease = Math.max(0, st.ease - 0.35); else if (st.wave <= 3) st.ease = Math.min(1.8, st.ease + 1);
    if (st.clean) G.bonus('clean', 1);
    st.best = st.wave;
    G.emit('waveDone', { n: st.wave, lives: st.lives, clean: st.clean });
    play('watch-done', { volume: 0.5, rate: 1 + 0.02 * Math.min(st.wave, 12) });
    st.dip = -0.5;
    if (st.wave === SUNRISE) { go('dawn'); G.emit('dawn', { n: st.wave }); st.lives = Math.max(st.lives, 3); G.emit('lamp', { lives: st.lives }); return; }
    if (st.wave % 5 === 0) offer(); else { go('calm'); st.calm = CALM; }
  }
  /** one of them has reached the lamp */
  function strike(a) {
    if (!S.play) return;
    if (st.wards > 0) {
      // the light throws it back
      st.wards--;
      const c = GIFTS.ward.tint;
      fx.flash(FLAME.x, FLAME.y, FLAME.z, 170 * size, [c[0] * 4, c[1] * 4, c[2] * 4]);
      fx.shock(FLAME, 0.03);
      for (let i = 0; i < 90; i++) { const b = i / 90 * TAU, s = 34 + R() * 26; fx.spark(FLAME.x, FLAME.y - 4, FLAME.z, Math.cos(b) * s, R() * 6, Math.sin(b) * s, 0.7 + R() * 0.5, 0.16, 1); }
      play('watch-gift', { volume: 0.8, rate: 0.6 });
      world.kill(a, null);
      G.emit('ward', { left: st.wards });
      return;
    }
    st.lives--;
    st.clean = false;
    st.hurtAt = S.t;
    st.dip = 1;
    const b = bulbs[st.lives], p = b?.at || FLAME;
    if (b) for (let i = 0; i < 40; i++) fx.spark(p.x, p.y - 2, p.z, (R() - 0.5) * 24, R() * 14, (R() - 0.5) * 24, 0.6 + R() * 0.9, 0.09);
    fx.flash(FLAME.x, FLAME.y - 8, FLAME.z, 150 * size, [9, 3.6, 1.0], 0.05);
    fx.shock(FLAME, 0.018);
    G.kick(-3, 4 * (R() - 0.5));
    play('burst', { volume: 0.8, rate: 0.9, pan: G.pan(FLAME) });
    play('watch-hurt', { volume: 0.7 });
    G.emit('hurt', { kind: 'lamp', lives: Math.max(st.lives, 0) });
    if (st.lives <= 0) lose();
  }
  function wavesStep(w) {
    if (!S.play) return;
    st.t += w;
    if (st.phase === 'wave') {
      // while the rifle comes up after a reload it covers the middle of a phone: nobody new comes in those two seconds, and nothing is explained
      if (S.reload >= 0 && !world.list.length) return;
      if (st.tip && st.t > 0.4) { G.hint(st.tip); st.tip = null; }
      for (const q of st.queue) q.at -= w;
      while (st.queue.length && st.queue[0].at <= 0 && world.free(st.queue[0].kind)) world.spawn(st.queue.shift());
      // nobody left and the next one still far: it comes at once
      if (st.queue.length && !world.list.length && st.queue[0].at > 1.5) { const d = st.queue[0].at - 1.5; for (const q of st.queue) q.at -= d; }
      if (!left() && calm()) done();
    } else if (st.phase === 'calm') {
      st.calm = Math.max(0, st.calm - w);
      // a good watchman fills his rifle in the calm: so that is over before the next ones come
      if (S.bullets < hand.clip && S.reload < 0 && st.t > 0.7 && S.sc === 0) G.gun.key('reload', true);
      if (S.reload >= 0) st.calm = Math.max(st.calm, 0.6);
      if (!st.calm) wave(st.wave + 1);
    } else if (st.phase === 'gift') {
      if (st.took ? st.t > 0.3 : st.t > HANG) { if (!st.took) for (const g of gifts) { g.state = 'away'; g.t = 0; } go('calm'); st.calm = 4; st.offer = []; G.hintDone('gift'); }
    } else if (st.phase === 'dawn') { if (st.t > 13) offer(); }
    st.danger = 0;
    for (const a of world.list) {
      const e = a.eta();
      st.danger = Math.max(st.danger, sstep(14, 2, e));
      if (e < 7 && !a.warned) { a.warned = true; play('watch-near', { volume: 0.5, pan: G.pan(a.pos), rate: 0.95 + R() * 0.1 }); G.emit('near', { kind: a.kind }); }
    }
  }
  const calm = () => !G.flight.fl.on && G.flight.fl.after < 0;
  function hit(t, dir) {
    if (t.g) return take(t.g, dir);
    const one = world.hit(t, dir);
    if (!one) return;
    if (st.up.burst) {
      // the star: what stands near goes along
      const reach = 34 + 22 * st.up.burst;
      let n = 0;
      for (const o of [...world.list]) if (o !== one && o.pos.distanceTo(one.pos) < reach && n < st.up.burst) { n++; fx.burst(o.pos, V1.set(0, 6, 0), { n: 40, speed: 30, fire: 4, scale: 1.2, dark: 2 }); world.kill(o, dir); S.hits++; G.points('hits', 40); }
      if (n) G.bonus('chain', n);
    }
  }

  // ================================================================ how bright it burns
  const PAN = vec();
  function lampStep(w, dt) {
    const alive = st.phase !== 'dark', want = alive ? 0.62 + 0.38 * Math.min(st.lives, 3) / 3 : 0;
    st.dip = damp(st.dip, 0, st.dip > 0 ? 1.1 : 1.6, w);
    st.lit = damp(st.lit, clamp(want - Math.max(0, st.dip) * (0.5 + 0.5 * Math.sin(S.t * 31)) * 0.7 + Math.max(0, -st.dip) * 0.35, 0, 1.3), alive ? 7 : 2.2, w || dt);
    bulbs.forEach((b, i) => {
      b.want = alive && i < st.lives ? 1 : 0;
      b.on = damp(b.on, b.want, b.want ? 3 : 9, w || dt);
      // they swing in the wind, and more when the lamp was struck
      b.v += (-b.swing * 5 - b.v * 0.35 + (S.wind * 0.012 + Math.sin(S.w * 1.7 + i * 2) * 0.05) + Math.max(0, st.dip) * Math.sin(S.w * 9 + i) * 1.4) * w;
      b.swing = clamp(b.swing + b.v * w, -0.5, 0.5);
      b.q.setFromAxisAngle(V3.set(0, 0, 1), b.swing).premultiply(turnQ);
      metals.put(b.m, b.at, b.q, crownSize);
      b.m.userData.heat = 0.002 + 1.25 * b.on * (0.9 + 0.1 * Math.sin(S.w * 7 + i * 3));
      b.glass.set(0, -2.7 * crownSize, 0).applyQuaternion(b.q).add(b.at);
    });
    for (const m of parts) if (m.userData.near === pack.geo.beacon) m.userData.heat = 0.002 + 1.15 * Math.min(1, st.lit);
    if (fire) { fire.k = st.lit; fire.lean = S.wind * 0.03; }
    st.warm = st.lit * (0.92 + 0.05 * Math.sin(S.w * 8.3) + 0.03 * Math.sin(S.w * 19));
  }

  // ================================================================ the night goes by
  function skyStep(dt) {
    const want = clamp((st.wave - 1 + (st.phase === 'wave' ? 0.4 : 1)) / (SUNRISE - 1), 0, 1);
    st.night = damp(st.night, S.cam === 'attract' ? 0.42 : want, S.cam === 'attract' ? 99 : 0.45, dt);
    if (st.phase === 'dawn' || st.wave > SUNRISE || st.wave === SUNRISE && /gift|calm/.test(st.phase)) st.dawn = Math.min(1, st.dawn + dt / 13);
    st.dark = damp(st.dark, st.phase === 'dark' ? 1 : 0, st.phase === 'dark' ? 0.8 : 99, dt);
  }

  // ================================================================ the end: the lamp goes out
  const wk = { real: 0, n: 0, out: false }, from = vec(), look = vec(), fromLook = vec(), end = vec();
  function lose() {
    S.play = false;
    S.reason = 'lamp';
    G.decide();
    S.cam = 'film';
    st.queue.length = 0;
    st.offer = [];
    for (const g of gifts) if (g.state !== 'off') { g.state = 'away'; g.t = 0; }
    go('lost');
    G.gun.drop();
    Object.assign(wk, { real: 0, n: 0, out: false });
    G.stopLoop('heart', 0.5);
  }
  function film(dt) {
    const r = wk.real += dt, tall = core.view.tall, C = world.cams;
    if (r <= dt * 1.5) { from.copy(cam.position); fromLook.set(0, 0, -300).applyQuaternion(cam.quaternion).add(from); wk.fov = cam.fov; }
    const e = sstep(0, 2.8, r), D = (tall ? C.far * 1.35 : C.far);
    end.copy(FLAME).addScaledVector(C.from, D); end.y += C.up;
    cam.position.lerpVectors(from, end, e);
    cam.position.y += Math.sin(Math.PI * e) * 12;
    look.lerpVectors(fromLook, V1.copy(FLAME).setY(FLAME.y + (C.high ?? 4) * e), sstep(0, 0.55, e));
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = lerp(wk.fov, tall ? 52 : 40, e);
    // it flickers, once more it flares up, then there is only a thread of smoke
    if (r < 2.3) st.dip = Math.max(st.dip, 0.55 + 0.4 * Math.sin(r * 5));
    if (r > 2.3 && !wk.out) { wk.out = true; go('dark'); play('watch-out', { volume: 0.9 }); for (let i = 0; i < 30; i++) fx.spark(FLAME.x, FLAME.y, FLAME.z, (R() - 0.5) * 8, 3 + R() * 9, (R() - 0.5) * 8, 1 + R() * 1.8, 0.07); }
    smoke(dt);
    if (r > 3.9) { S.cam = 'quiet'; qt.t = 0; qt.a = 0; S.kick = S.kickV = 0; }
  }
  const qt = { t: 0, a: 0, s: 0 };
  function smoke(dt) { if (wk.out && (qt.s -= dt) < 0) { qt.s = 0.16; fx.blow(FLAME.x, FLAME.y + 2, FLAME.z, S.wind * 0.4, 4.5, 0, 0.9 * size, 2.1 * size, 4.2, SMOKE, { heat: -0.4, rise: 3, alpha: 0.5, drag: 0.3 }); } }
  function quiet(dt) {
    const t = qt.t += dt, tall = core.view.tall, C = world.cams, D = (tall ? C.far * 1.35 : C.far) * (1 + 0.10 * sstep(0, 14, t));
    smoke(dt);
    end.copy(C.from).applyAxisAngle(YUP, Math.sin(t * 0.07) * 0.35);
    cam.position.copy(FLAME).addScaledVector(end, D); cam.position.y += C.up + 5 * sstep(0, 12, t);
    look.copy(FLAME); look.y += C.high ?? 4;
    cam.up.set(0, 1, 0);
    cam.fov = tall ? 52 : 40;
    world.dark?.(t, dt, look);          // something in the place answers
    cam.lookAt(look);
    if (t > 1.2) G.end();
  }
  /** before the game: the lamp burns, and far away they are on their way */
  function attract(dt) {
    st.attract += dt;
    const a = st.attract, tall = core.view.tall, C = world.cams;
    world.attract(dt);
    end.copy(C.from).applyAxisAngle(YUP, (C.turn ?? 0.35) + Math.sin(a * 0.06) * 0.30);
    cam.position.copy(FLAME).addScaledVector(end, tall ? C.far * 1.5 : C.far * 1.12); cam.position.y += C.up + 6 + Math.sin(a * 0.09) * 5;
    look.copy(FLAME); look.y += tall ? -4 : (C.high ?? 4) - 6; look.add(C.aside || V1.set(0, 0, 0));
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = tall ? 56 : 42;
    G.aside();
  }

  return {
    id: world.id, own, st, world, light: world.light, get help() { return (world.help ?? 1.1) * (1 + 0.22 * st.ease) * (G.gun.inp.mouse && !S.auto ? 1.10 : 1); }, /* a thumb is drawn to the target, a mouse is not: it gets the wider reach */ windMarks: 1, pause: 0.45, bells: [], patient: true, targets: [...gifts.map((g) => g.target), ...world.targets], gifts, bulbs, FLAME, gift: offer, start: wave, strike,
    get cut() { return { n: wk.n, seconds: wk.real }; }, get danger() { return st.danger; }, get stage() { return st.phase; },
    count(s) { s.targets = st.total; s.targetsLeft = st.phase === 'wave' ? left() : 0; s.wave = st.wave; s.lives = Math.max(0, st.lives); s.livesMax = MOST; s.calm = st.phase === 'calm' ? st.calm : 0; s.offer = st.offer; s.night = st.night; },
    wind: world.wind || ((w) => 2.2 + Math.sin(w * 0.19 + 0.4) * 1.3 + Math.sin(w * 0.47) * 0.4), slowmo: () => 1, filmRate: () => 1, hit, blocked: (t, dir, p) => world.blocked(t, dir, p), ride: () => null, ready: (t) => t.kind === 'gift' || !world.ready || world.ready(t),
    aimTargets() { world.aim(S.play && st.phase !== 'dark'); for (const g of gifts) { g.target.on = S.play && st.phase === 'gift' && g.state === 'rise' && g.t > 1.6 && !st.took; } },
    story(dt) {
      if (S.play && st.wave < 1 && S.t > 0.6) G.hint('guard');
      if (st.wave > 1) G.hintDone('guard');
      skyStep(dt);
    },
    move(w) {
      if (S.paused) w = 0;                 // a pause may last an hour: nobody comes a step nearer
      wavesStep(w);
      world.step(w, st.pace, strike);
      lampStep(w, G.dt || w);
      giftsStep(w);
    },
    begin() {
      giveBack();
      G.rifle.handle?.(hand);
      Object.assign(st, { phase: 'calm', t: 0, wave: 0, best: 0, lives: 3, calm: FIRST, queue: [], total: 0, night: 0, dawn: 0, danger: 0, dip: 0, lit: 1, up: {}, pace: 1, wards: 0, offer: [], took: '', dark: 0, clean: true, hurtAt: -9, tip: null, ease: 0 });
      st.r = rng(9001 + 77 * st.runs++);
      S.bullets = S.bulletsMax = hand.clip;
      for (const g of gifts) { g.state = 'off'; g.p.y = -900; g.sent = false; if (g.sign) g.sign.userData.pos.y = -900; }
      wk.out = false; wk.real = 0;
      world.reset();
      lampStep(0.5, 0.5);
      world.aim(false);
    },
    frame() { const f = st.phase === 'gift' && gifts.some((g) => g.state === 'rise') ? null : world.frame(st); if (f) return f; V1.copy(gifts[0].p).add(gifts[1].p).multiplyScalar(0.5); return { y: G.gun.yawOf(V1), p: G.gun.pitchOf(V1) - 0.02 }; },
    film, quiet, attract, get opening() { const C = world.cams; V1.copy(FLAME).addScaledVector(C.from, C.far * 0.8); return { from: [V1.x, V1.y + C.up * 0.6, V1.z], look: [FLAME.x, FLAME.y, FLAME.z] }; },
    lamps(glow) {
      const k = st.warm ?? 1, near = G.gun.glass() ? 0.42 : 1;   // through the glass one wants to see the lamp, not its glare
      if (k > 0.02) glow(V1.copy(FLAME).setY(FLAME.y + (fire ? 2.4 * size : 0)), (15 + 9 * k) * size * near * (L.glare ?? 1), 3.4 * k, 1.75 * k, 0.55 * k, 7 * size);
      for (const b of bulbs) if (b.on > 0.02) glow(b.glass, 4.6 * crownSize, 2.7 * b.on, 1.15 * b.on, 0.26 * b.on, 3 * crownSize);
      for (const g of gifts) if (g.state !== 'off' && g.glow > 0.02) { const c = g.tint, q = Math.min(g.glow, 1.4) * 0.34; glow(g.p, 17 * g.size, c.x * q, c.y * q, c.z * q, -6); }
      world.lamps(glow, st);
    },
    look(visible) {
      if (S.cam !== 'show') world.sky(st.night, st.dawn, st);      // the armoury has a light of its own
      for (const m of parts) visible(m, true, m.userData.reach, m.userData.near === pack.geo.bulb ? 0.03 : 0.22);
      for (const g of gifts) { const on = g.state !== 'off'; visible(g.basket, on, 12, 0.05); g.paper.visible = on && core.seen(g.p, 9 * g.size, G.gun.glass()); g.fire.m.visible = g.paper.visible; }
      for (const k in signs) visible(signs[k], signs[k].userData.pos.y > -800, 5, 0);
      for (const g of gifts) if (g.state !== 'off' && g.sign) g.sign.visible = g.paper.visible;
      if (fire) fire.m.visible = st.lit > 0.015 && core.seen(FLAME, 9 * size, G.gun.glass());
      world.look(visible, st);
    },
    shadowAt: (out) => world.shadowAt(out, st), sounds: () => world.sounds(st),
    result: () => { const n = st.best, m = G.level.marks || [5, 12, 18], stars = m.reduce((k, v) => k + (n >= v ? 1 : 0), 0); return { won: stars > 0, stars, wave: n, reached: st.wave, hits: S.hits, shots: S.shots, longest: Math.round(S.longest), reason: 'lamp', dawn: n >= SUNRISE, next: stars < 3 ? { ring: stars + 1, kind: 'waves', now: n, want: m[stars] } : null }; },
    dispose() { giveBack(); G.rifle.handle?.(hand); world.dispose?.(); own.dispose(); },
  };
}
