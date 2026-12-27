// The range in the sky needles. t11 Greedy bubbles: horns of brass blow soap bubbles out of the clouds; the bigger one gets, the more it is worth, until it bursts by itself. t12 The paper dragon: it winds through the needles, and when it flies straight at the rifle one bullet goes through all of it.
import * as THREE from 'three';
import { GOLD, TAU, clamp, createRange, damp, hex, lerp, sstep } from './range.js';
import { MAT, Shape, at } from './range-toys.js';
import { PREMUL } from './fx.js';

// ================================================================ t11
/** a horn as old gramophones had: a wide flower of brass, a bent pipe that comes up out of the clouds. Its mouth is at 0 and looks along +z, one metre wide */
const hornShape = () => {
  const s = new Shape(), f = new Shape();
  f.turn([[0.10, -1.5], [0.13, -1.15], [0.20, -0.75], [0.34, -0.38], [0.58, -0.12], [0.86, -0.01], [1.0, 0.0]], { n: 48, steps: 3, mat: MAT.BRONZE, lobes: 12, deep: 0.05, tint: (u, v) => v > 0.86 && v < 0.95 ? 1 : 0 });
  f.turn([[1.0, 0.0], [0.84, -0.05], [0.55, -0.17], [0.30, -0.42], [0.16, -0.78], [0.08, -1.2]], { n: 40, steps: 3, mat: MAT.BRONZE, lobes: 12, deep: 0.05, shade: (u, v) => 1 - 0.75 * v });
  s.put(f, at(0, 0, 0, [1, 0, 0], Math.PI / 2));
  s.bar([[0, 0, -1.4], [0, -0.05, -1.8], [0, -0.45, -2.15], [0, -1.2, -2.2], [0, -4, -2.2], [0, -9, -2.2]], (v) => 0.105 + v * 0.06, { n: 14, steps: 5, mat: MAT.BRONZE });
  for (const y of [-1.6, -2.9, -4.4]) s.put(new Shape().turn([[0.14, y - 0.07], [0.21, y], [0.14, y + 0.07]], { n: 16, steps: 2, mat: MAT.BRONZE, tint: 1 }), at(0, 0, -2.2));
  return s;
};
/** a soap film: nearly nothing, but on it swim all colours; the sun shines through, the sky stands in it twice */
const BUBBLE_FS = /* glsl */`
    uniform sampler2D uSky; in vec3 vP, vN, vL; flat in vec4 vA;   // vA: how thick the film still is 1..0, seed, wobble, light
    vec3 film(float t) { return .5 + .5 * cos(6.2832 * (t * vec3(1., 1.22, 1.52) + vec3(0., .33, .67))); }
    void main() {
      vec3 V = normalize(uCam - vP), N = normalize(vN); float f = abs(dot(N, V)), rim = pow(1. - f, 2.6), swirl = texture(uNoise, vL.xy * .22 + vec2(vA.y, uTime * .035)).r * 1.3 + texture(uNoise, vL.zy * .47 - uTime * .05 + vA.y).r * .6;
      float th = (1.1 + vL.y * .55) * (.55 + .75 * vA.x) + swirl + .9 * (1. - f); vec3 c = film(th * 1.35) * (.35 + .65 * vA.x);
      vec3 r = reflect(-V, N), sky = skyGrad(normalize(vec3(r.x, abs(r.y) + .02, r.z))), H = normalize(V + uSun), r2 = reflect(-V, -N);
      float gl = pow(max(dot(N, H), 0.), 240.) * 7. + pow(max(dot(-N, H), 0.), 160.) * 2.5, through = pow(max(dot(-V, uSun), 0.), 5.);
      c = c * c * (1.35 - .35 * c);   // strong colours, or it would be lost before the bright clouds
      vec3 col = c * (uAmbSky * .8 + uHorizon * .5 + uSunCol * .10) * (.16 + 1.5 * rim) + sky * (.03 + .30 * rim) + uSunCol * gl + c * uSunCol * through * (.05 + .35 * rim) + c * vA.w; float a = clamp(.20 + .30 * (1. - vA.x) + .75 * rim, 0., .94);
      o = vec4(haze(col, vP) * smoothstep(0., .02, a), a);
    }
  `;
const HORNS = [[-128, 358, -560, 0.34], [-52, 378, -700, 0.12], [34, 352, -520, -0.06], [96, 384, -640, -0.24], [-14, 402, -860, 0.02]];   // x, height of the mouth, z, turn
export const createT11 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place, own, core } = k, V1 = vec(), Q1 = new THREE.Quaternion(), YUP = vec(0, 1, 0), M4 = new THREE.Matrix4(), S3 = vec();
  toys.kind('horn', hornShape(), 5);
  const horns = HORNS.map(([x, y, z, a], i) => { const h = toys.add('horn', { a: hex('#f3b95e'), b: hex('#7a2f55'), s: 10.5 }); h.p.set(x, y, z); h.q.setFromAxisAngle(YUP, a).multiply(Q1.setFromAxisAngle(vec(1, 0, 0), -0.42)); return { i, h, mouth: vec(x, y, z), out: vec(0, 0.41, 0.91).applyAxisAngle(YUP, a), wait: i * 0.9, b: null }; });
  // the films are one draw of their own: they need no order, because they hardly cover anything
  const MAXB = 26, geo = own.keep(new THREE.SphereGeometry(1, 32, 20)), aA = new THREE.InstancedBufferAttribute(new Float32Array(MAXB * 4), 4), mesh = own.keep(new THREE.InstancedMesh(geo, own.shader({ ...PREMUL, side: THREE.DoubleSide, vertexShader: `
    in vec4 aA; out vec3 vP, vN, vL; flat out vec4 vA;
    void main() { vec3 p = position; float t = uTime * 5.2 + aA.y * 30.; p *= 1. + aA.z * (.09 * sin(t + p.y * 4.) + .07 * sin(t * 1.37 + p.x * 5.)); vL = position; vA = aA; vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz; vN = mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }
  `, fragmentShader: BUBBLE_FS }), MAXB));
  aA.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aA', aA); mesh.count = 0; own.add(mesh, 9);
  const big = Array.from({ length: 5 }, (_, i) => ({ i, on: false, r: 1, t: 0, life: 7, p: vec(), seed: i * 0.21 + 0.1, wob: 0, gold: false, end: 13 })), small = Array.from({ length: 18 }, (_, i) => ({ on: false, r: 1, t: 0, p: vec(), v: vec(), seed: i * 0.057, wob: 0.2 }));
  /** how big after t seconds, and where its middle is: the film hangs on the mouth of the horn until the end */
  const size = (b, t) => 1.6 + (b.end - 1.6) * clamp(t / b.life, 0, 1) ** 1.15, middle = (b, t, out) => { const r = size(b, t), h = horns[b.i]; return out.copy(h.mouth).addScaledVector(h.out, r * 0.93 - 0.4).add(S3.set(Math.sin(k.st.w * 1.3 + b.i) * r * 0.03, 0, 0)); };
  for (const b of big) b.t_ = k.target({ kind: 'bubble', b, r: 4, view: 34, sound: 'range-pop', follow: (T, out) => middle(b, b.t + T, out) });
  let golden = null;
  function blow(h) { const b = big[h.i]; Object.assign(b, { on: true, t: 0, life: 5.6 + k.R() * 3.4, end: 13.5 + k.R() * 2.5, gold: false, wob: 0, r: 1.6 }); b.t_.gold = false; b.t_.kind = 'bubble'; }
  function pop(b, hit) {
    const p = V1.copy(b.p), r = b.r, n = r / 14; b.on = false; horns[b.i].wait = 1.1 + k.R() * 0.9;
    toys.ring(p, r * 0.9, r * (hit ? 3.2 : 1.7), b.gold ? [1.1, 0.75, 0.25] : [0.75, 0.62, 0.85], 0.9, { thick: 0.045 });
    const cols = [[2.4, 1.0, 1.9], [0.9, 1.9, 2.6], [2.6, 2.0, 0.8], [1.2, 2.5, 1.5]];
    if (hit) for (let i = 0; i < 30 + 90 * n; i++) { const y = k.R() * 2 - 1, a = k.R() * TAU, c = Math.sqrt(1 - y * y), s = 5 + 16 * k.R(); toys.star(p.x + Math.cos(a) * c * r, p.y + y * r, p.z + Math.sin(a) * c * r, Math.cos(a) * c * s, y * s, Math.sin(a) * c * s, b.gold ? [3, 2, 0.5] : cols[i & 3], 0.8 + k.R() * 0.9, 0.34, 7, 1.4); }
    for (let i = 0; i < (hit ? 4 + 9 * n : 5); i++) { const a = k.R() * TAU, y = k.R() * 2 - 1; fx.blow(p.x + Math.cos(a) * r * 0.8, p.y + y * r * 0.8, p.z + Math.sin(a) * r * 0.8, Math.cos(a) * 5, y * 5 - 1, Math.sin(a) * 5, 1.4 + n, 2.6, 1.2, [0.95, 0.80, 0.88], { heat: -0.8, alpha: 0.35, fall: 5, drag: 1.2 }); }
    // a big one leaves children behind
    for (let i = 0; i < Math.round(1 + 5 * n); i++) { const q = small.find((x) => !x.on); if (!q) break; Object.assign(q, { on: true, t: 0, r: 0.8 + k.R() * 1.6 }); q.p.set(p.x + (k.R() - 0.5) * r, p.y + (k.R() - 0.5) * r, p.z + (k.R() - 0.5) * r); q.v.set((k.R() - 0.5) * 7, 2 + k.R() * 4, (k.R() - 0.5) * 7); }
    if (hit) fx.flash(p.x, p.y, p.z, 90, b.gold ? [8, 5, 1.6] : [4, 3, 4.4]);
  }
  return {
    targets: big.map((b) => b.t_), hint: 'greed', close: 120, slow: 0.6,
    gold: { target: k.target({ r: 4 }), stay: 9, show() { const h = horns[2 + Math.floor(k.R() * 2)], b = big[h.i]; if (!b.on) blow(h); golden = b; b.gold = b.t_.gold = true; b.t_.kind = 'gold'; b.life = Math.max(b.life, b.t + 6); }, hide() { if (golden) { golden.gold = golden.t_.gold = false; golden.t_.kind = 'bubble'; } golden = null; } },
    stage: { at: vec(0, 372, -640), r: 190 }, spot: () => vec(0, 392, -620), frame: [[-1, -5], [2, -4]], wind: (w) => 1.0 + Math.sin(w * 0.15) * 0.9,
    poster: [{ from: [4, 366, -330], look: [-10, 384, -640], fov: 60, sway: 10 }, { from: [-40, 360, -340], look: [6, 384, -640], fov: 50, sway: 16 }],
    begin() { this.gold.hide(); for (const b of big) b.on = false; for (const q of small) q.on = false; horns.forEach((h, i) => { h.wait = [0.2, 1.8, 0, 3.1, 1.0][i] + k.R() * 0.4; }); },
    aim() { for (const b of big) { const t = b.t_; t.on = b.on && b.r > 2.4; if (!t.on) continue; t.pos.copy(b.p); t.follow(0.05, t.vel).sub(t.pos).multiplyScalar(20); t.r = Math.max(2.6, b.r * 0.92); t.view = 18 + b.r * 1.6; const n = clamp((b.r - 1.6) / 13, 0, 1); t.worth = 20 + Math.round(280 * n * n); t.rank = b.gold ? 0 : 1.4 - n * 0.4; t.rate = 1.7 - n; } },
    /** a good player waits until it is worth it, but not until the film shivers */
    ready: (t) => t.gold || t.b.r > 7.5 || !big.some((b) => b.on && b.r > 5),
    step(w) {
      for (const h of horns) { const b = big[h.i]; if (!b.on && k.st.phase !== 'over' && w > 0 && (h.wait -= w) < 0) blow(h); h.h.s = 10.5 * (1 + 0.02 * Math.sin(k.st.w * 9 + h.i) * (b.on ? 1 : 0)); }
      for (const b of big) { if (!b.on) continue; b.t += w; b.r = size(b, b.t); middle(b, b.t, b.p); b.wob = 0.25 + 1.5 * sstep(b.life - 1.5, b.life, b.t); if (b.t >= b.life) { const g = b.gold; pop(b, false); if (g) this.gold.hide(); if (k.S.play) G.play('range-pop', { volume: 0.25, rate: 0.6, pan: G.pan(b.p) }); } }
      for (const q of small) { if (!q.on) continue; q.t += w; q.v.multiplyScalar(Math.exp(-0.7 * w)); q.v.y += 0.7 * w; q.v.x += k.S.wind * 0.12 * w; q.p.addScaledVector(q.v, w); if (q.t > 7 + q.seed * 6) q.on = false; }
    },
    hit(t) { const b = t.b, g = b.gold; pop(b, true); if (g) { this.gold.hide(); toys.peony(t.pos, [3.2, 2.1, 0.5], { n: 170, speed: 42, life: 2.3, w: 0.55 }); } },
    /** every horn blows one last great bubble at once */
    finale(p) { big.forEach((b, i) => { Object.assign(b, { on: true, t: 0, life: 1.25 + i * 0.22, end: 15, gold: false }); k.after(1.2 + i * 0.21, () => { if (b.on) { pop(b, true); G.play('range-pop', { volume: 0.45, rate: 0.6 + i * 0.09, pan: G.pan(b.p) }); } }); }); for (let i = 0; i < 7; i++) k.after(0.4 + i * 0.3, () => { const a = i * 2.4; toys.peony(vec(p.x + Math.cos(a) * 34, p.y + 16 + Math.sin(a) * 22, p.z + Math.sin(a * 2) * 20), [[2.4, 1.0, 1.9], [0.9, 1.9, 2.6], [2.6, 2.0, 0.8]][i % 3], { n: 60, speed: 26, life: 1.8, w: 0.4, g: 4 }); }); },
    idle(dt) { for (const b of big) if (b.on && b.t > b.life * 0.8 && k.R() < dt * 0.5) pop(b, true); },
    look() {
      let n = 0; const m = mesh.instanceMatrix.array, a = aA.array;
      for (const b of [...big, ...small]) { if (!b.on || n >= MAXB) continue; const s = b.end ? b.r : b.r * Math.min(1, b.t * 4) * sstep(7.6 + b.seed * 6, 6.5 + b.seed * 6, b.t); M4.makeScale(s, s, s).setPosition(b.p).toArray(m, n * 16); a[n * 4] = b.end ? 1 - 0.8 * clamp(b.t / b.life, 0, 1) : 0.7; a[n * 4 + 1] = b.seed; a[n * 4 + 2] = b.wob; a[n * 4 + 3] = b.gold ? 0.9 : 0; n++; }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = aA.needsUpdate = true;
    },
    lamps(glow) { if (golden?.on) glow(golden.p, golden.r * 2.2, 1.2, 0.8, 0.24, golden.r); },
  };
});

// ================================================================ t12
/** one ring of the dragon: a drum of paper over ribs, a frill of silk behind it, a comb on its back. It looks along +z, one metre in radius */
const ringShape = () => {
  const s = new Shape(), b = new Shape().turn([[0.80, -0.95], [0.97, -0.62], [1.0, -0.1], [0.96, 0.42], [0.84, 0.80]], { n: 28, steps: 4, mat: MAT.PAPER, tint: (u, v) => { const a = (u * 9 + (v > 0.5 ? 0.5 : 0)) % 1 - 0.5, c = (v * 2) % 1; return a * a * 4 + (c - 0.1) * (c - 0.1) < 0.36 && a * a * 4 + (c - 0.1) * (c - 0.1) > 0.20 ? 1 : 0; } });
  b.grid(36, 3, (u, v) => { const a = u * TAU, r = 0.92 + v * 0.42 + 0.07 * v * Math.sin(a * 12); return [Math.cos(a) * r, -0.72 - v * 0.62, Math.sin(a) * r]; }, { mat: MAT.SILK, tint: 1, sway: (u, v) => v * 0.10 });
  s.put(b, at(0, 0, 0, [1, 0, 0], Math.PI / 2));
  for (let i = 0; i < 3; i++) s.grid(1, 3, (u, v) => [0.0 + (u - 0.5) * 0.03, 0.90 + v * 0.55 * (1 - i * 0.12), 0.55 - i * 0.5 - v * 0.42 + (u - 0.5) * 0.4 * (1 - v)], { closed: false, mat: MAT.SILK, tint: 1 });
  return s;
};
const headShape = () => {
  const s = new Shape(), b = new Shape();
  b.turn([[0.80, -0.9], [1.05, -0.45], [1.0, 0.1], [0.78, 0.5], [0.66, 1.0], [0.62, 1.45], [0.40, 1.75], [0, 1.82]], { n: 28, steps: 4, mat: MAT.PAPER, tint: (u, v) => v > 0.86 ? 1 : 0 });
  s.put(b, at(0, 0.12, 0, [1, 0, 0], Math.PI / 2, [1.05, 1, 0.82]));
  s.grid(12, 6, (u, v) => { const a = Math.PI + (u - 0.5) * 2.5, r = 0.66 * (1 - v * 0.35); return [Math.sin(a) * r, -0.40 + Math.cos(a) * r * 0.42 - v * 0.16, 0.25 + v * 1.45]; }, { closed: false, mat: MAT.PAPER, tint: 1 });                                       // lower jaw
  for (const x of [-1, 1]) {
    s.put(new Shape().grid(14, 8, (u, v) => { const a = u * TAU, c = (v - 0.5) * Math.PI; return [Math.cos(a) * Math.cos(c), Math.sin(c), Math.sin(a) * Math.cos(c)]; }, { mat: MAT.LIGHT, tint: 1 }), at(x * 0.52, 0.72, 0.52, null, 0, 0.20)).put(new Shape().grid(10, 6, (u, v) => { const a = u * TAU, c = (v - 0.5) * Math.PI; return [Math.cos(a) * Math.cos(c), Math.sin(c), Math.sin(a) * Math.cos(c)]; }, { mat: MAT.IRON }), at(x * 0.57, 0.74, 0.70, null, 0, 0.085));
    s.bar([[x * 0.36, 0.86, -0.1], [x * 0.55, 1.35, -0.5], [x * 0.5, 1.72, -1.15], [x * 0.72, 2.0, -1.5]], (v) => 0.10 * (1 - v * 0.8), { n: 7, steps: 4, mat: MAT.BRONZE }).bar([[x * 0.52, 1.28, -0.45], [x * 0.85, 1.5, -0.6]], (v) => 0.06 * (1 - v * 0.8), { n: 6, steps: 3, mat: MAT.BRONZE });
    s.grid(1, 10, (u, v) => [x * (0.52 + v * 1.0), -0.02 - v * 0.8 + (u - 0.5) * 0.07, 1.5 - v * 2.6], { closed: false, mat: MAT.SILK, tint: 1, sway: (u, v) => v * 0.6 });      // whiskers
  }
  for (let i = 0; i < 9; i++) { const a = -1.9 + i * 0.475; s.grid(1, 6, (u, v) => { const q = a + (u - 0.5) * 0.42 * (1 - v), r = 0.92 + v * 0.85; return [Math.sin(q) * r, 0.12 + Math.cos(q) * r * 0.95, -0.62 - v * 0.9]; }, { closed: false, mat: MAT.SILK, tint: 1, sway: (u, v) => v * 0.22 }); }   // mane
  return s;
};
const tailShape = () => { const s = new Shape(), b = new Shape().turn([[0.10, -2.1], [0.34, -1.3], [0.62, -0.5], [0.80, 0.4], [0.80, 0.8]], { n: 20, steps: 4, mat: MAT.PAPER }); s.put(b, at(0, 0, 0, [1, 0, 0], Math.PI / 2)); for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; s.grid(1, 8, (u, v) => [Math.sin(a) * v * 1.1 + (u - 0.5) * 0.24 * (1 - v * 0.6), Math.cos(a) * v * 0.6, -2.0 - v * 2.2], { closed: false, mat: MAT.SILK, tint: 1, sway: (u, v) => v * 0.7 }); } return s; };
const SKIN = [['#ff3b2a', '#ffcf3a'], ['#18b7a6', '#fff0c8'], ['#8a4dff', '#ff9ecb'], ['#ff8a1e', '#ffffff']].map((a) => a.map((h) => hex(h))), RINGS = 11, LINK = 13, FAT = 7.6;
// its way: past the rifle, round behind the needles, and three times straight at it or away from it along the line of sight. d: metres from the eye, yaw and pitch in degrees
const eyeRay = (d, y, p) => { const a = y * Math.PI / 180, b = p * Math.PI / 180; return [Math.sin(a) * Math.cos(b) * d, 452 + Math.sin(b) * d, -Math.cos(a) * Math.cos(b) * d]; };
const WAY = [[960, 6, 1.2], [850, 6, 1.2], [740, 6, 1.2], [630, 6, 1.2], [520, 6, 1.2], [450, 2, 4.4], [470, -8, 6.0], [560, -15, 2.0], [690, -13, -3.6], [790, -5, -3.6], [860, 1, -1.6], [780, -2, 0.6], [670, -2, 0.6], [560, -2, 0.6], [460, -2, 0.6], [400, 2, -2.6], [440, 10, -4.4], [560, 15, -1.0], [660, 12, 4.4], [640, 3, 6.4], [560, -5, 5.0], [500, -9, 1.0], [560, -8, -2.2], [650, -8, -2.2], [740, -8, -2.2], [840, -8, -2.2], [930, -6, -0.6], [990, 0, 1.0]].map((q) => eyeRay(...q));
export const createT12 = (G) => createRange(G, (k) => {
  const { toys, fx, vec, place } = k, way = new THREE.CatmullRomCurve3(WAY.map((p) => vec(...p)), true, 'catmullrom', 0.5), LEN = way.getLength(), V1 = vec(), V2 = vec(), M = new THREE.Matrix4(), YUP = vec(0, 1, 0), D1 = vec(), D2 = vec();
  way.arcLengthDivisions = 600; way.updateArcLengths();
  toys.kind('dhead', headShape(), 2); toys.kind('dring', ringShape(), RINGS + 1); toys.kind('dtail', tailShape(), 1);
  const parts = Array.from({ length: RINGS + 2 }, (_, i) => { const kind = i === 0 ? 'head' : i === RINGS + 1 ? 'tail' : 'ring', o = { i, kind, h: toys.add('d' + kind, { s: kind === 'head' ? FAT * 1.12 : FAT * (1 - 0.35 * (i / RINGS) ** 2), glow: 0.35 }), on: true, slot: i, was: i, p: vec(), gold: false }; o.t_ = k.target({ kind: kind === 'head' ? 'dragon' : 'ring', o, r: o.h.s * 0.98, view: 34, worth: kind === 'head' ? 160 : 70, sound: 'range-lantern', follow: (T, out) => spot(o, T, out) }); return o; });
  let s0 = 0, v = 36, skin = 0, gone = 0, golden = null, flee = 0;
  /** the way of the whole body: a snake follows its own head. s: metres along the loop */
  const on = (s, out) => { way.getPointAt((((s % LEN) + LEN) % LEN) / LEN, out); const w = s * 0.055; out.y += Math.sin(w) * 2.2; out.x += Math.cos(w * 0.7) * 1.4; return out; }, spot = (o, T, out) => on(s0 + v * T - o.was * LINK, out);
  /** the metre of the way that lies nearest to a point */
  const near = (p) => { let best = 0, d0 = 1e12; const q = Array.isArray(p) ? vec(...p) : p; for (let s = 0; s < LEN; s += 8) { on(s, V1); const d = V1.distanceToSquared(q); if (d < d0) { d0 = d; best = s; } } return best; };
  function dress(n) { skin = n % SKIN.length; const [a, b] = SKIN[skin]; for (const o of parts) { Object.assign(o, { on: true, slot: o.i, was: o.i, gold: false }); o.h.a = a; o.h.b = b; o.h.mat = -1; } }
  function burst(o, first) {
    const p = V1.copy(o.h.p), [a, b] = o.gold ? [GOLD, [1, 0.9, 0.6]] : SKIN[skin]; o.on = o.h.on = false;
    toys.burst('scrap', p, o.kind === 'head' ? 46 : 20, { a, b, m: MAT.PAPER, speed: 19, size: 2.4, r: 4, life: 6, glow: 0.25 }); toys.peony(p, a.map((x) => 0.3 + x * 2.8), { n: o.kind === 'head' ? 120 : 44, speed: o.kind === 'head' ? 38 : 24, life: 1.6, w: 0.42, g: 6, second: b.map((x) => x * 2.6) });
    toys.ring(p, 4, o.kind === 'head' ? 60 : 30, a.map((x) => x * 0.7), 1.0); fx.flash(p.x, p.y, p.z, 100, a.map((x) => x * 6)); if (!first) G.play('range-lantern', { volume: 0.4, rate: 0.9 + k.R() * 0.4, pan: G.pan(p) });
  }
  /** who else lies in the way of a bullet that goes through q? From near to far */
  const inLine = (q, T = 0) => { D1.copy(T ? spot(q, T, V2) : q.p).sub(k.EP).normalize(); return parts.filter((o) => { if (!o.on || o === q) return false; D2.copy(T ? spot(o, T, V2) : o.p).sub(k.EP); const d = D2.length(), c = D2.dot(D1); return c > 0 && Math.sqrt(Math.max(0, d * d - c * c)) < o.h.s * 0.92; }).sort((a, b) => a.p.distanceToSquared(k.EP) - b.p.distanceToSquared(k.EP)); };
  return {
    targets: parts.map((o) => o.t_), hint: 'line', close: 130, slow: 0.6,
    gold: { target: k.target({ r: 4 }), stay: 12, show() { const l = parts.filter((o) => o.on && o.kind === 'ring'); golden = l[Math.floor(l.length / 2)] || parts[0]; golden.gold = golden.t_.gold = true; golden.t_.kind = 'gold'; golden.h.mat = MAT.GOLD; golden.h.a = GOLD; }, hide() { if (golden) { golden.gold = golden.t_.gold = false; golden.t_.kind = golden.kind; if (golden.on) { golden.h.mat = -1; golden.h.a = SKIN[skin][0]; } } golden = null; } },
    stage: { at: vec(0, 455, -640), r: 330 }, spot: () => vec(0, 470, -560), frame: [[1, 0.5], [2, 0.5]], wind: (w) => 1.4 + Math.sin(w * 0.19) * 1.2,
    poster: [{ from: [30, 470, -250], look: [0, 462, -620], fov: 60, sway: 14 }, { from: [60, 466, -240], look: [10, 462, -620], fov: 52, sway: 20 }],
    begin() { this.gold.hide(); s0 = near(WAY[17]) + 20; v = 36; gone = 0; flee = 0; dress(Math.floor(k.R() * 4)); },
    aim() { for (const o of parts) { const t = o.t_; t.on = o.on; if (!o.on) continue; t.pos.copy(o.p); t.follow(0.05, t.vel).sub(t.pos).multiplyScalar(20); const n = inLine(o).length; t.rank = o.gold ? 0.6 : 1.5 - Math.min(n, 6) * 0.13; t.ring = n > 2 ? 1 : 0.45; } },
    step(w) {
      v = damp(v, k.st.phase === 'over' ? 17 : 36 + 10 * k.gone + 16 * flee, k.st.phase === 'over' ? 6 : 1.2, w); flee = Math.max(0, flee - w * 0.35); s0 += v * w;
      // whoever lost his neighbour closes up
      let n = 0; for (const o of parts) if (o.on) o.slot = n++;
      for (const o of parts) { if (!o.on) { o.h.on = false; continue; } o.was = damp(o.was, o.slot, 2.2, w); spot(o, 0, o.p); on(s0 - o.was * LINK + 2, V1); on(s0 - o.was * LINK - 2, V2); M.lookAt(V1, V2, YUP); o.h.on = true; o.h.p.copy(o.p); o.h.q.setFromRotationMatrix(M); o.h.glow = (o.i ? 0.42 : 0.62) + 0.10 * Math.sin(k.st.w * 3 - o.i * 0.7); if (o.gold && w > 0 && k.R() < w * 30) toys.star(o.p.x + (k.R() - 0.5) * 12, o.p.y + (k.R() - 0.5) * 12, o.p.z, 0, -2, 0, [2.6, 1.8, 0.5], 1.1, 0.34, 3); }
      // all of it is gone: the next one comes from far away
      if (n === 0 && k.st.phase !== 'over' && w > 0 && (gone += w) > 1.4) { gone = 0; dress(skin + 1); s0 = LEN - 40; if (golden) this.gold.hide(); }
    },
    hit(t) {
      const o = t.o, more = inLine(o), g = o.gold || more.some((q) => q.gold); flee = 1; burst(o, true);
      more.forEach((q, i) => k.after(0.05 + i * 0.07, () => { if (q.on) burst(q, false); })); if (more.length) { k.bonus('line', Math.round(more.length * 70 * k.times / 5) * 5); if (more.length > 2) toys.ring(o.p, 8, 100, [1.1, 0.8, 0.35], 1.3); }
      if (g && golden) { if (!o.gold) k.gotGold(); toys.peony(golden.p, [3.2, 2.1, 0.5], { n: 170, speed: 42, life: 2.3, w: 0.55 }); this.gold.hide(); }
    },
    /** one last dragon loops around the place of the last hit and goes up in fireworks from tail to head */
    finale(p) { if (golden) this.gold.hide(); dress(skin + 1); s0 = near(p) + 46; [...parts].reverse().forEach((o, i) => k.after(0.9 + i * 0.19, () => { if (o.on) burst(o, false); })); },
    idle(dt) { if ((this.next = (this.next ?? 3) - dt) < 0) { this.next = 1.7; const l = parts.filter((o) => o.on); if (l.length) burst(l[l.length - 1], true); } },
    lamps(glow) { const h = parts[0]; if (h.on) for (const x of [-1, 1]) { V1.set(x * FAT * 0.6, FAT * 0.82, FAT * 0.7).applyQuaternion(h.h.q).add(h.p); glow(V1, 3.6, 1.2, 0.85, 0.3, 3); } if (golden?.on) glow(golden.p, 14, 1.5, 1.0, 0.3, 7); },
  };
});
