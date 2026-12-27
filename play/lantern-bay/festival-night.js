// What nobody expects: the end of the last night. Through all twenty puzzles a dark disc with a cool ring has hung in the sky, like a lamp that waits. Now the feast holds its breath, the tower turns its light away from the puzzle and out to sea,
// and far out on the black water a lighthouse catches it: that of the very first bay. It sends it on to the next, and so it goes through all eight bays, each in its own colour and each a step higher in the scale. The last one sends it
// straight up, and it lights the moon. Then the eye comes home over the great wheel, everything shines in moonlight, and down at the water the whole procession passes by.
import { FLARE, MOTE, RING, SOFT } from './fx.js';
import { TAU, clamp, damp, ease, lerp, lin, random } from './tools.js';
import { lightOf } from './voyage.js';

const BAYS = ['harbour', 'sound', 'lagoon', 'isle', 'sky', 'deep', 'grotto', 'garden'], SCALE = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 15 / 8, 2], GOLD = lin('#ffd48a'), WHITE = lin('#fff3dc'), SAIL = [lin('#ffcf7a'), lin('#ff7a5c'), lin('#6fe6d2'), lin('#ff9ab0')], { sin, cos, PI, min, max, abs, exp } = Math;
/** Seconds: when the light leaves the tower, when it reaches the first lighthouse, from one to the next, when the last one sends it up, when the moon burns, when the eye turns home, when the procession sets off, when it draws back, the end. */
const OUT = 2.0, FIRST = 4.2, STEP = 1.15, UP = 13.2, MOON = 14.9, HOME = 18.2, PARADE = 17.0, BACK = 38, END = 43;
/** Where the lighthouses stand: how far to the side (-1..1 of what one sees there) and how far from the eye. The last one stands under the moon. */
const AT = [[-0.60, 84], [0.52, 104], [-0.36, 124], [0.60, 152], [-0.64, 190], [0.30, 226], [0.72, 282], [0, 352]];
const line = (a, b, n) => Array.from({ length: n }, (_, i) => [lerp(a[0], b[0], (i + 0.5) / n), lerp(a[1], b[1], (i + 0.5) / n)]), arc = (x, y, r, a, b, n, s = 1) => Array.from({ length: n }, (_, i) => { const w = lerp(a, b, n > 1 ? i / (n - 1) : 0); return [x + r * cos(w), y + r * sin(w) * s]; });
/** The signs of the eight bays, drawn with points of light over their lighthouses: roofs, a snow star, a lotus, the mountain, a balloon, a jellyfish, a shell, the wheel. In units of their own size, x to the right, y up from the foot. t: seconds. */
const SIGNS = {
  harbour: () => [...line([-1, 0], [-1, .5], 3), ...line([-1, .5], [-.62, .95], 4), ...line([-.62, .95], [-.25, .5], 4), ...line([-.25, .5], [.25, 1.25], 6), ...line([.25, 1.25], [.72, .5], 6), ...line([.72, .5], [.72, 0], 3), [-.62, .4, 2], [.25, .55, 2]],
  sound: (t) => Array.from({ length: 6 }, (_, k) => { const a = PI / 6 + k * PI / 3 + t * .12, p = (r, d) => [cos(a) * r - sin(a) * d, .85 + sin(a) * r + cos(a) * d]; return [p(.2, 0), p(.4, 0), p(.6, 0), p(.8, 0), p(1, 0), p(.78, .2), p(.78, -.2), p(.5, .15), p(.5, -.15)]; }).flat(),
  lagoon: (t) => [-1, -.5, 0, .5, 1].flatMap((k) => { const a = PI / 2 - k * 1.05 * (.9 + .1 * sin(t * .8)), l = 1.3 - .25 * abs(k); return Array.from({ length: 9 }, (_, i) => { const u = i / 8, w = .24 * sin(PI * u), s = i % 2 ? 1 : -1; return [cos(a) * l * u - sin(a) * w * s, sin(a) * l * u + cos(a) * w * s + .05]; }); }),
  isle: (t) => [...line([-1.05, 0], [-.22, .85], 8), ...line([1.05, 0], [.22, .85], 8), ...Array.from({ length: 16 }, (_, i) => { const u = (i * .618 + t * .55) % 1, d = ((i * .381) % 1 - .5) * 1.7; return [d * u, .85 + 1.7 * u - 1.5 * u * u, 2.2 * (1 - u)]; })],
  sky: (t) => [...arc(0, 1.05 + .05 * sin(t), .62, -.95, PI + .95, 18, 1.05), ...arc(0, 1.05 + .05 * sin(t), .24, -.7 * PI, .7 * PI, 0), ...line([-.36, .52], [-.16, .1], 3), ...line([.36, .52], [.16, .1], 3), [-.1, 0], [.1, 0], [0, 1.05], [0, 1.35], [0, .75]],
  deep: (t) => [...arc(0, .85, .72, 0, PI, 13, .9 + .06 * sin(t * 2)), ...line([-.72, .85], [.72, .85], 7), ...[-.5, -.17, .17, .5].flatMap((x, k) => Array.from({ length: 5 }, (_, i) => [x + .10 * sin(t * 2 + i * .9 + k), .7 - .17 * i, 1.2 - .2 * i]))],
  grotto: () => [...arc(0, .1, 1.15, .12 * PI, .88 * PI, 15), ...[.2, .35, .5, .65, .8].flatMap((k) => line([0, .1], [cos(k * PI) * 1.05, .1 + sin(k * PI) * 1.05], 5)), [-.22, 0], [.22, 0], [0, 0]],
  garden: (t) => [...arc(0, 1, .95, t * .35, t * .35 + TAU * 19 / 20, 20), ...[0, 1, 2, 3].flatMap((k) => { const a = t * .35 + k * PI / 4; return [-.7, -.4, .4, .7].map((r) => [r * cos(a), 1 + r * sin(a), .8]); }), [0, 1, 2]],
};

export function festivalNight(place, hear) {
  const { bay, fx, THREE, U, cam, models, painter } = place, own = bay.own, rnd = random(44), passed = (at, t, dt) => t >= at && t - dt < at; let lights = null, moonAt = null, coast = null, yaw = 0, unseen = 0, jump = 0; void rnd;
  // long thin rays that are as wide on the screen near by as far away: a beam of the game fades after thirty metres
  const N = 9, live = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }, A = live(4), B = live(4), C = live(4), g = place.keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', A); g.setAttribute('iB', B); g.setAttribute('iC', C); g.instanceCount = 0;
  const rays = place.mesh(g, place.mat('attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec4 vC; varying float vL; void main() { vec4 a = projectionMatrix * viewMatrix * vec4(iA.xyz, 1.), b = projectionMatrix * viewMatrix * vec4(iB.xyz, 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.) + 1e-6), n = vec2(-d.y, d.x) * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.); vec4 p = mix(a, b, position.x); p.xy += n * position.y * .026 * iA.w * p.w; vQ = position.xy; vC = iC; vL = iB.w; gl_Position = p; }',
    'uniform float uTime; varying vec2 vQ; varying vec4 vC; varying float vL; void main() { float d = abs(vQ.y), k = exp(-d * d * 60.) * 1.5 + exp(-d * 5.) * .34 * (1. - d), run = .88 + .12 * sin(vQ.x * 60. - uTime * 9.); gl_FragColor = vec4(mix(vC.rgb, vec3(1., .96, .88), exp(-d * d * 90.) * .7) * k * run * vC.a, 0.); }', { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide }), 11.5); rays.visible = false;
  const ray = (i, a, b, k, head, c, w = 1) => { const e = head < 1 ? a.map((v, n) => lerp(v, b[n], head)) : b; A.setXYZW(i, ...a, w); B.setXYZW(i, ...e, 1); C.setXYZW(i, ...c, k); };
  // the eight lighthouses out there: the one of the harbour, eight times, small and far
  const far = place.prop(models.light_dim ? 'light_dim' : models.light_low ? 'light_low' : 'light', place.wood, 8), M = new THREE.Matrix4(), TX = 7.4 - 7.4, TY = 15.6; far.count = 0;

  /** One bay out there: its lamp, and its sign over it. k: how awake. draw: how much of the sign is drawn. sign_: how brightly it shines: only the newest burns, the others wait for the moon. */
  function show(name, l, k, draw, t, c, sign_) {
    const [x, y, z] = l, d = l.away, s = d / 90, r = (bay.lay.kind === 'tall' ? 5.6 : 6.6) * s ** 0.92, sign = SIGNS[name](t), n = sign.length, foot = y + 3.6 * s ** 0.5; fx.sprite(x, y, z, 7 * s, c, 1.25 * k, FLARE, 0.03); fx.sprite(x, y, z, 6 * s, c, 0.42 * k, SOFT); fx.sprite(x, y, z, 1.7 * s, WHITE, 3 * k, MOTE);
    for (let i = 0; i < n; i++) { const [u, v, b = 1] = sign[i], on = clamp(draw * (n + 5) - i) / 1, tw = 0.85 + 0.15 * sin(t * 3 + i * 2.4); if (on > 0) fx.sprite(x + u * r, foot + v * r, z, 0.95 * s * (1 + 0.8 * (1 - on)), name === 'sky' ? SAIL[i % 4] : c, 2.1 * b ** 0.5 * on * k * sign_ * tw, MOTE); } fx.sprite(x, foot + 0.8 * r, z, 3.2 * r, c, 0.05 * k * draw * sign_, SOFT);
  }
  /** Where the eye is out over the sea: it looks half way towards the moon. */
  const outside = (pose) => { const tall = bay.lay.kind === 'tall'; return { ...pose, x: 0, y: tall ? 50 : 40, z: -104, yaw, pitch: tall ? -0.075 : -0.07 }; }, mixed = (a, b, k) => { const o = { ...b }; for (const n of ['x', 'y', 'z', 'pitch', 'yaw', 'f']) o[n] = lerp(a[n] || 0, b[n] || 0, k); return o; };

  /** The eye beside the procession steps aside until no piece of the puzzle stands large in the picture: how far. */
  let stepped = null; const aside = () => {
    const { lay } = bay; if (stepped?.lay === lay) return stepped.x; const [x0, , z0] = lay.plan.near, half = 1 / cam.projectionMatrix.elements[0] / lay.plan.near[5]; let best = null; for (const d of [0, -1, 1, -2, 2, -3, 3, 4, -4]) { let bad = 0.02 * abs(d); for (const q of bay.things) { const far = z0 - q.z; if (far < 0.5 || far > 18) continue; const off = (q.x - x0 - d) / far / half; bad += max(0, 1.15 - abs(off)) * q.size / far; } if (!best || bad < best.bad - 1e-6) best = { lay, x: d, bad }; } stepped = best; return best.x;
  };
  return {
    LONG: END, mixed,
    /** Low over the water, where the procession passes. t: seconds, for a very slow walk. */
    near(pose, t) { const [x, y, z, yaw_, pitch, lens] = bay.lay.plan.near; return { ...pose, x: x + aside() + 0.10 * t, y: y - 0.03 * t, z, yaw: yaw_, pitch, f: pose.f * lens }; },
    begin() {
      const [mx, , mz] = moonAt = [...bay.sky0.uMoonAt], turn = Math.atan2(-mx, -mz); yaw = turn * (bay.lay.kind === 'tall' ? 0.72 : 0.5); unseen = jump = 0; coast ||= place.coast; const e = outside({}), half = 1 / cam.projectionMatrix.elements[0], cy = cos(yaw), sy = sin(yaw); lights = AT.map(([u, d], i) => { const side = i === 7 ? Math.tan(yaw - turn) * d : u * half * d; return Object.assign([e.x + side * cy - d * sy, TY, e.z - side * sy - d * cy], { lit: 0, away: d, drawn: 0 }); });
      lights.forEach((l, i) => { M.makeRotationY(0.6 * sin(i * 2.4)); M.setPosition(l[0] - TX, 0, l[2]); far.setMatrixAt(i, M); far.geometry.attributes.aInst.setXY(i, 0, 0); }); far.instanceMatrix.needsUpdate = far.geometry.attributes.aInst.needsUpdate = true;
    },
    stop() { rays.visible = false; far.count = 0; if (coast) coast.visible = true; if (bay.sky0) bay.sky = { ...bay.sky0 }; },
    eye(t, pose) {
      unseen = 0; const cut = place.still < 1, sea = outside(pose), over = { ...sea, x: lerp(pose.x, 0, 0.5), y: 41, z: -30, pitch: -0.20, yaw: yaw * 0.5 }, down = this.near(pose, t - 26), go = cut ? +(t > 2.6) : clamp((t - 1.5) / 5.2), bend = (home, k) => mixed(mixed(home, over, ease(clamp(k * 1.5))), mixed(over, sea, ease(k)), ease(k));
      if (t < HOME) { const p = bend(pose, go); if (t > UP - 0.4) p.pitch += 0.075 * ease((t - UP + 0.4) / 2.0); return p; }
      sea.pitch += 0.075; return cut ? (t < HOME + 1.5 ? sea : t < BACK + 2 ? down : pose) : mixed(bend(down, 1 - clamp((t - HOME) / 7.6)), pose, ease((t - BACK) / 4.4));
    },
    update(t, dt) {
      if (++unseen > 2 && t + jump < HOME + 8) { jump = HOME + 8 - t; own.moon = 1; hear.loops({ music: 0.62, harbour: 0.30, hum: 0 }, 1.5); hear.play('lamp', { volume: 0.6, rate: 0.973 / 2 }); hear.play('open', { volume: 0.5, rate: 0.7 }); } t += jump;                      // somebody was in a hurry: the moon burns, everybody is under way
      const src = [bay.source.x, bay.source.y, bay.source.z], hush = ease((t - 0.9) / 1.4) * (1 - ease((t - MOON) / 3)), tint = (i) => lightOf(BAYS[i]).low, away = t > 3.4 && t < HOME + 5.5; rays.visible = t > OUT && t < HOME + 6; g.instanceCount = N; coast.visible = t < 1.6 || t > HOME + 5; far.count = away ? 8 : 0;
      if (passed(0.05, t, dt)) { hear.loops({ music: 0.5, hum: 0.05 }, 1.0); hear.play('rumble', { volume: 0.22, rate: 1.05 }); } if (passed(0.9, t, dt)) { hear.loops({ music: 0.02, harbour: 0.16, hum: 0 }, 1.6);  } if (passed(OUT, t, dt)) hear.play('swell', { volume: 0.35, rate: 0.75 });
      U.uWin.value = lerp(1.05, 0.10, hush); own.strings = 60 * (1 - 0.92 * hush); own.want = 20; own.dim = hush; own.joy = damp(own.joy, t > HOME + 1 ? 1 : t > MOON ? 0.6 : 0, 1.4, dt); own.pass = max(0, t - PARADE); own.spin = damp(own.spin, t > HOME ? 0.12 : 0.02, 0.8, dt); own.film = t;
      // the tower, then from one to the next
      for (let i = 0; i < N; i++) {
        const from = i ? lights[i - 1] : src, leave = i ? (i < 8 ? FIRST + (i - 1) * STEP + 0.12 : UP) : OUT, arrive = i < 8 ? FIRST + i * STEP : MOON; let to = i < 8 ? lights[i] : null; if (!to) { const d = bay.sky.uMoonAt; to = [cam.position.x + d[0] * 540, cam.position.y + d[1] * 540, cam.position.z + d[2] * 540]; }
        const k = clamp((t - leave) / (arrive - leave)), gone = t < leave ? 0 : 1 - ease((t - HOME - 1.0) / 3); let aim = to; if (!i && k < 1) { const a = ease(k / 0.7); aim = [lerp(src[0] - 60, to[0], a), lerp(src[1] - 3, to[1], a), lerp(src[2] + 20, to[2], a)]; } ray(i, from, aim, gone * (i === 8 ? 1.5 : 1.0), i === 8 || i ? ease(k) : clamp(k * 1.6), i ? tint(i - 1) : GOLD, i === 8 ? 1.5 : 1);
        if (i < 8 && passed(arrive, t, dt)) { const pan = clamp((to[0] + sin(yaw) * AT[i][1]) / 60, -0.7, 0.7); hear.play('lamp', { volume: 0.55, rate: 0.973 * SCALE[i] / 2 * 1.5, pan }); hear.play('window', { volume: 0.25, rate: SCALE[i], pan }); }
      } for (const a of [A, B, C]) a.needsUpdate = true;
      if (away) { const inst = far.geometry.attributes.aInst; lights.forEach((l, i) => { const at = FIRST + i * STEP; l.lit = damp(l.lit, t > at ? 1 : 0, 5, dt); l.drawn = clamp((t - at) / 1.5); const flash = t > at ? exp(-(t - at) * 1.6) : 0, hit = t > MOON ? exp(-(t - MOON) * 1.2) : 0; inst.setX(i, 0.10 * l.lit + 0.5 * flash); if (l.lit > 0.01) show(BAYS[i], l, l.lit * (1 + 1.3 * flash + 0.8 * hit) * (1 - ease((t - HOME - 2.5) / 3)), l.drawn, t + i, tint(i), 0.42 + 0.58 * max(1 - ease((t - at - 1.9) / 1.2), t > MOON ? ease((t - MOON) / 0.5) : 0)); }); inst.needsUpdate = true; }
      // the moon is a lamp
      if (passed(UP, t, dt)) hear.play('rise', { volume: 0.5, rate: 0.8 }); if (passed(UP + 0.9, t, dt)) hear.loops({ harbour: 0.03 }, 0.5); const lit = t < MOON ? 0 : ease((t - MOON) / 0.7), rise = ease((t - MOON) / 12), up = moonAt[1] + 0.05 * rise, len = Math.hypot(moonAt[0], up, moonAt[2]), d = [moonAt[0] / len, up / len, moonAt[2] / len]; bay.sky.uMoonAt = d; own.moon = lit;
      if (passed(MOON, t, dt)) { place.flash?.(0.8); hear.play('lamp', { volume: 0.9, rate: 0.973 / 2 }); hear.play('lamp', { volume: 0.5, rate: 0.973 }); hear.play('open', { volume: 0.7, rate: 0.7 }); hear.play('glow-wave', { volume: 0.6, rate: 0.8 }); hear.loops({ music: 0.62, harbour: 0.30 }, 3.5); } if (passed(MOON + 0.5, t, dt)) hear.play('swell', { volume: 0.6 });
      if (t > MOON) { const a = t - MOON, m = [cam.position.x + d[0] * 380, cam.position.y + d[1] * 380, cam.position.z + d[2] * 380], hit = exp(-a * 1.5), up_ = new THREE.Vector3(...d); void up_; fx.sprite(...m, 90 + 50 * hit, WHITE, 0.10 + 0.9 * hit, SOFT); fx.sprite(...m, 150, WHITE, 0.10 + 1.5 * hit, FLARE, 0.03); for (let i = 0; i < 26; i++) { const w = i * TAU / 26, u = ease(a / 2.6) , r = 24 + (60 + 22 * ((i * 7) % 5) / 4) * u; if (a < 3.4) fx.sprite(m[0] + r * cos(w), m[1] + r * sin(w), m[2], 7 * (1 - a / 3.4) + 1.5, WHITE, 1.7 * (1 - a / 3.4), MOTE); } }
      const cool = lerp(1, 1.75, lit); bay.sky.uHaze = bay.sky0.uHaze.map((v, i) => v * cool + [0, 0.010, 0.020][i] * lit); bay.sky.uMid = bay.sky0.uMid.map((v) => v * cool); bay.sky.uTop = bay.sky0.uTop.map((v) => v * cool);
      // everybody lets a lantern rise
      if (t > HOME + 5) for (let i = 0; i < 54; i++) { const at = (i * 0.618) % 1, age = t - HOME - 5 - 16 * at; if (age < 0) continue; const wide = bay.lay.kind === 'wide' ? 1.9 : 1, x = ((i * 0.381) % 1 - 0.5) * 52 * wide + 1.4 * sin(t * 0.3 + i), z = -30 - 46 * ((i * 0.755) % 1), y = 2 + 1.25 * age + 0.3 * sin(t * 0.7 + i * 2), k = min(1, age / 1.5) * clamp((46 - y) / 12); fx.sprite(x, y, z, 0.95, i % 5 ? GOLD : SAIL[1], 2.0 * k, MOTE); fx.sprite(x, y, z, 3.2, GOLD, 0.13 * k, SOFT); if (y < 5) fx.spot(x, z, 4, 0.35 * k); }
      if (passed(HOME + 0.8, t, dt)) hear.play('horn', { volume: 0.35 }); if (passed(HOME + 7, t, dt)) hear.play('whale', { volume: 0.4 }); if (passed(BACK - 1, t, dt)) hear.play('horn', { volume: 0.25, rate: 1.12 }); void RING; void painter;
    },
  };
}
