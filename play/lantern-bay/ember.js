// Bay 4, Ember isle: an island of glassblowers at low tide. Black sand, rivers of lava, a moon that is only a ring.
// When all lamps burn, the glassblowers let glass balloons rise, each with a flame of its own. After the last puzzle the mountain itself
// takes a deep breath, and instead of fire it blows bubbles, like the greatest glassblower of them all.
import { emberPlan } from './ember-plan.js';
import { emberShaders } from './ember-shaders.js';
import { emberThings } from './ember-things.js';
import { FLARE, MIST, MOTE, SOFT } from './fx.js';
import { TAU, clamp, damp, ease, lerp, lin, random, windows } from './tools.js';

const GOLD = lin('#ffd48a'), WARM = lin('#ffb45e'), HOT = lin('#ff9a3c'), BALLOONS = 40, QUICK = 12 /* so many hurry in the finish: harbour.js */, BUBBLES = 46, GLASS = [lin('#58d7c8'), lin('#ffb04a'), lin('#b98af0'), lin('#a4e070'), lin('#ff8fa0')];

// Glass that is hardly there: a rim, a sheen that wanders, a flame in the middle.
const BALLOON_FRAG = (common) => common + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst;
void main() {
  if (vP.y < uClip) discard; vec3 N = unit(vN), V = normalize(cameraPosition - vP); float f = graze(N, V, 2.2), k = vInst.x, h = vInst.y; vec3 tint = .5 + .5 * cos(6.2831 * (h + vec3(.02, .36, .68)));
  tint = h < .2 ? vec3(.10, .66, .58) : h < .4 ? vec3(1., .44, .07) : h < .6 ? vec3(.48, .25, .86) : h < .8 ? vec3(.36, .74, .17) : vec3(1., .27, .35);
  float low = length(vec3(vObj.x, vObj.y + .30, vObj.z)); vec3 c = tint * (.10 + 1.05 * f) + vec3(1., .62, .24) * exp(-dot(N.xy - vec2(0., -.25), N.xy - vec2(0., -.25)) * 6.) * .95 * (1. - f) + tint * .22 * smoothstep(1.2, .2, low);
  c += vec3(1., .95, .9) * pow(max(dot(N, normalize(vec3(-.5, .7, .5))), 0.), 60.) * .9; gl_FragColor = vec4(c * k, 1.);
}`;
// A soap bubble: colours of thin film that flow down and thin out at the top.
const BUBBLE_FRAG = (common) => common + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst;
void main() {
  if (vP.y < uClip) discard; vec3 N = unit(vN), V = normalize(cameraPosition - vP); float nv = abs(dot(N, V)), f = graze(N, V, 1.7), t = uTime * .06 + vInst.y * 9.;
  float n = texture2D(uNoise, vObj.xy * .23 + vec2(t * .3, -t)).r * .6 + texture2D(uNoise, vObj.zy * .5 + vec2(t, t * .5)).g * .5, film = (1.35 + .8 * n - .55 * vObj.y) * (.55 + .45 * nv);
  vec3 rain = .5 + .5 * cos(6.2831 * (film * vec3(1.0, 1.28, 1.62) + vec3(0., .10, .25))); rain = mix(vec3(dot(rain, vec3(.33))), rain, 1.25);
  vec3 r = reflect(-V, N), c = rain * (.05 + .95 * f) * .85 + skyBase(vec3(r.x, abs(r.y), r.z)) * f * .8; c += vec3(1., .92, .85) * (pow(max(dot(N, normalize(vec3(-.45, .72, .52))), 0.), 90.) * 1.6 + pow(max(dot(N, normalize(vec3(.5, -.6, .6))), 0.), 40.) * .35) + vec3(1., .3, .08) * .10 * smoothstep(.2, -1., N.y);
  gl_FragColor = vec4(c * vInst.x, 1.);
}`;

export default {
  id: 'isle', plan: emberPlan, file: 'isle.bin', split: true, air: 'ember', music: 'music-isle', moonlight: [-0.42, 0.55, -0.72], shaders: emberShaders, things: emberThings,
  look: {
    nights: [{ haze: [.040, .021, .060], mid: [.022, .014, .060], top: [.009, .009, .044] }, { haze: [.030, .013, .042], mid: [.013, .008, .040], top: [.005, .005, .028] }, { haze: [.062, .022, .040], mid: [.024, .011, .044], top: [.009, .007, .032] }],
    moon: [.92, .66, .74],
    beam: lin('#ffc27a'), gold: GOLD, warm: WARM, asleep: [0.24, 0.92, 0.86], halves: [lin('#ff9fb4'), lin('#ffd873'), lin('#ffe9c4')], lamps: [lin('#ffc488'), lin('#ffb877'), lin('#ffc27a'), lin('#ffd090')],
    spectrum: [[1, 0.25, 0.2], [1, 0.65, 0.15], [0.4, 1, 0.45], [0.2, 0.7, 1], [0.7, 0.35, 1]],
  },
  lights: { rowboat: [0, 0.8, 1.0, 0.8] },
  /** Night tide: the lava stands high, embers fly, lightning lives in the smoke (ember-night.js). The moon stays covered until the rain has come. */
  moods: { flood: {
    nights: [{ haze: [.044, .017, .040], mid: [.017, .010, .042], top: [.006, .005, .026] }, { haze: [.056, .017, .020], mid: [.017, .007, .024], top: [.004, .003, .015] }, { haze: [.062, .015, .010], mid: [.014, .005, .015], top: [.003, .002, .010] }, { haze: [.046, .015, .022], mid: [.014, .007, .026], top: [.004, .004, .017] }, { haze: [.036, .018, .040], mid: [.013, .010, .040], top: [.005, .005, .026] }],
    moon: { tall: [[-.012, .040], [-.026, .034]], wide: [[.415, .066], [.395, .056]] },
  } },
  /** Two rows of low broken land. */
  hills(THREE, keep) {
    const pos = [], k = [], idx = [], r = random(21);
    for (const [z, h, l] of [[-330, 15, 1], [-245, 8, 0.4]]) { const n = 130, w = -z * 2.3, o = pos.length / 3, ph = [r() * 9, r() * 9, r() * 9]; for (let i = 0; i <= n; i++) { const a = (i / n * 2 - 1) * 1.53, y = h * (0.35 + 0.65 * ease(Math.abs(a - 0.1) * 2.2)) * (0.55 + 0.30 * Math.sin(a * 11 + ph[0]) + 0.20 * Math.abs(Math.sin(a * 27 + ph[1])) + 0.09 * Math.sin(a * 61 + ph[2])); pos.push((i / n * 2 - 1) * w, -2, z, (i / n * 2 - 1) * w, Math.max(y, -1), z); k.push(l, l); if (i < n) idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3); } }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx); return g;
  },

  reward({ THREE, U }, place, hear) {
    const { fx, bay, models, G } = place, rnd = random(33), ear = random(78), V3 = THREE.Vector3, M = new THREE.Matrix4(), T0 = new THREE.Matrix4().makeScale(0, 0, 0), Q = new THREE.Quaternion(), P = new V3(), S = new V3(), Z = new V3(0, 0, 1), common = G.SKY_FRAG.slice(0, G.SKY_FRAG.indexOf('varying vec3 vP;'));
    const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, crowd = (n, frag, order, model = models.bubble_low || models.bubble) => { const o = place.many(place.geometry(model, { aInst: place.live(n, 2) }), place.mat(G.SOLID_VERT, frag(common), add, { INST: 1 }), n, order); o.count = 0; return o; };
    const balloons = crowd(BALLOONS, BALLOON_FRAG, 9), bubbles = crowd(BUBBLES, BUBBLE_FRAG, 9.5), great = crowd(1, BUBBLE_FRAG, 9.4, models.bubble), glass = Array.from({ length: BALLOONS }, () => ({})), blown = Array.from({ length: BUBBLES }, () => ({})); let t = -1, full = false, awake = 0, mountain = null;
    const passed = (at, now, dt) => now >= at && now - dt < at, course = (p, a) => [p.x + Math.sin(a * 0.42 + p.ph) * 0.5 + a * 0.05, p.y + p.up * (a < 2 ? a * a / 4 + a * 0.2 : a - 1 + 0.4), p.z + Math.cos(a * 0.37 + p.ph) * 0.4 - a * 0.05];
    /** Balloons start at the kilns and anywhere on the sand, but only where the whole flight hides neither a thing nor a beam. */
    function prepare() {
      const { plan } = bay.lay, v = plan.still[0], homes = [[-0.6, 3.4], [3.6, 2.9], [-4.6, 3.2], [1, -2.4], [6, 3]].map(([a, b]) => [v[1] + a, v[2] + b, 2.4]), [mx, mz, mw, md] = plan.map; mountain = plan.still.find((s) => s[0] === 'volcano');
      glass.forEach((p, i) => { for (let k = 0; k < 60; k++) { const quick = i < QUICK && k < 40, l = quick && i % 2 ? bay.lamps[(i >> 1) % bay.lamps.length] : null, tall = bay.lay.kind === 'tall', h = l ? [l.x, l.z, 5] : i % 5 < 2 && k < 25 && !quick ? homes[Math.floor(rnd() * homes.length)] : null; Object.assign(p, { quick, x: quick && !l ? (tall ? 0 : 2) + (rnd() - 0.5) * (tall ? 13 : 38) : h ? h[0] + (rnd() - 0.5) * h[2] : bay.lay.kind === 'tall' ? 2 + (rnd() - 0.5) * 26 : mx + 4 + rnd() * (mw - 8), z: quick && !l ? (i % 4 ? -22 : 3) + (rnd() - 0.5) * 18 : h ? h[1] + (rnd() - 0.5) * h[2] : mz + 4 + rnd() * (md - 14), y: 1.4 + rnd() * 0.8, born: i < QUICK ? 1.1 + i * 0.09 : 0.45 + (i % 9) * 0.15 + Math.floor(i / 9) * 0.8 + rnd() * 0.5, up: (0.50 + rnd() * 0.36) * (i < QUICK ? 1.7 : 1), size: 0.24 + rnd() * 0.24, ph: rnd() * 9, hue: rnd(), out: false }); for (let a = 0.2; a < (quick ? 5.5 : 26) && !p.out && bay.hides; a += 1) p.out = bay.hides(...course(p, a), 1.15 * p.size); if (!p.out) break; } });
      const s = bay.source; blown.forEach((b, i) => { // the first one is meant for the tower
        if (!i) { Object.assign(b, { born: 5.6, fly: 5.2, to: [s.x, s.y + 0.6, s.z], size: 5.4, stay: 9, ph: 0 }); return; }
        const a = rnd() * TAU, r = 6 + rnd() * 26; Object.assign(b, { born: 6.6 + i * 0.17 + rnd() * 0.4, fly: 5 + rnd() * 3, to: [mx + mw / 2 + Math.cos(a) * r * 1.2, 5 + rnd() * 11, mz + md * 0.42 + Math.sin(a) * r * 0.8], size: 0.45 + rnd() ** 2 * 1.9, stay: 8 + rnd() * 16, ph: rnd() * 9 });
      });
    }
    function fly(now, few, dt) {
      balloons.count = BALLOONS; glass.forEach((p, i) => {
        const a = few ? (now + p.ph * 4 + i * 3.1) % 34 : (now - p.born) % 34, on = p.out || (few && (i + 1) % 5 < 2) ? 0 : ease(a / 0.9); if (a <= 0 || !on) { balloons.setMatrixAt(i, M.makeScale(0, 0, 0)); return; }
        const [x, y, z] = course(p, a), far = (1 - ease((y - 17) / 8)) * (1 - ease(p.quick && !few ? (a - 4.4) / 1.6 : (a - 28) / 5)), flick = 0.9 + 0.1 * Math.sin(a * 7 + p.ph), c = GLASS[Math.floor(p.hue * 4.999)]; balloons.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Z, Math.sin(a * 0.8 + p.ph) * 0.12), S.set(p.size * on, p.size * on * 1.12, p.size * on))); balloons.geometry.attributes.aInst.setXY(i, on * far * flick, p.hue);
        fx.sprite(x, y - p.size * 0.25, z, 3.6 * p.size, c, 0.16 * on * far, SOFT); fx.sprite(x, y - p.size * 0.3, z, 0.9 * p.size, GOLD, 1.5 * on * far * flick, MOTE); if (i < 22) fx.spot(x, z, 4, 0.20 * on * far * Math.exp(-Math.max(y - 2, 0) * 0.22));
      }); balloons.instanceMatrix.needsUpdate = true; balloons.geometry.attributes.aInst.needsUpdate = true;
    }
    /** Bubble 0 is the great one, a finer model of its own. */
    function stand(i, where, glow = 0, tone = 0) { const o = i ? bubbles : great; o.setMatrixAt(i, where); if (!i) bubbles.setMatrixAt(0, T0); o.geometry.attributes.aInst.setXY(i, glow, tone); }
    /** The mountain holds its breath, everything goes dim, and then it blows. */
    function blow(dt) {
      const fire = t < 1 ? 1.2 : t < 4.2 ? lerp(1.2, 2.3, ease((t - 1) / 3.2)) : t < 5.3 ? lerp(2.3, 0.02, ease((t - 4.2) / 0.3)) : t < 6.3 ? lerp(0.02, 2.2, ease((t - 5.3) / 0.7)) : lerp(2.2, 1.4, ease((t - 6.3) / 3)); place.extra.heat = fire;
      if (passed(1.0, t, dt)) hear.play('rumble', { volume: 0.7 }); if (passed(5.35, t, dt)) hear.play('blow', { volume: 0.7 });
      const [, mx, mz, , k] = mountain, crater = [mx, 34 * k, mz]; if (t > 5.3 && t < 7.5) for (let i = 0; i < 3; i++) { const a = rnd() * TAU, r = 9 + (t - 5.3) * 13; fx.sprite(crater[0] + Math.cos(a) * r * 0.55, crater[1] + 5 + (t - 5.3) * 9, crater[2] + Math.sin(a) * r * 0.3, 6 + (t - 5.3) * 4, HOT, 0.10 * (1 - ease((t - 5.6) / 1.9)), MIST, rnd()); }
      bubbles.count = BUBBLES; great.count = 1; blown.forEach((b, i) => {
        const a = t - b.born, round = b.fly + b.stay + 6, age = i && a > 0 ? a % (b.fly + b.stay + (i % 5)) : a, first = a < round; if (a <= 0) { stand(i, M.makeScale(0, 0, 0)); return; }
        const p = clamp(age / b.fly), far = 1 - (1 - p) ** 2.4, grow = ease(age / (i ? 0.7 : 2.0)), hold = i ? 0 : ease(clamp(1 - age / 2)), at = i && !first ? 1 : far, pop = age - b.fly - b.stay; let size = b.size * grow * (i ? lerp(2.6, 1, far) : lerp(1.7, 1, far));
        if (pop > 0) { if (pop < dt * 1.5) burst(b, i); stand(i, M.makeScale(0, 0, 0)); return; }
        const w = Math.sin(age * 1.1 + b.ph), x = lerp(crater[0], b.to[0], at) + w * 0.8 * at, y = lerp(crater[1] + size * 0.8, b.to[1], at) + 9 * Math.sin(Math.PI * at) * (i ? 0.7 : 1) + 0.6 * Math.sin(age * 0.7 + b.ph) - hold, z = lerp(crater[2], b.to[2], at), wob = 0.045 * Math.sin(age * 3.1 + b.ph) * (1.6 - far); b.x = x; b.y = y; b.z = z; b.r = size;
        stand(i, M.compose(P.set(x, y, z), Q.identity(), S.set(size * (1 + wob), size * (1 - wob), size * (1 + wob))), (i ? 0.75 : 1) * grow * (i && !first ? ease(age) : 1), b.ph); fx.sprite(x - size * 0.42, y + size * 0.5, z + size * 0.5, size * 0.42, [1, 0.94, 0.86], 0.5 * grow, FLARE, 0.02);
      }); for (const o of [bubbles, great]) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aInst.needsUpdate = true; }
    }
    function burst(b, i) { const n = i ? 14 : 150; if (b.x === undefined) return; hear.play('bubble', { volume: i ? 0.22 : 0.6, rate: i ? 0.8 + ear() * 0.8 : 0.6, pan: hear.pan(b.x, b.y, b.z) }); for (let k = 0; k < n; k++) { const u = rnd() * 2 - 1, a = rnd() * TAU, r = Math.sqrt(1 - u * u); fx.spark(b.x + r * Math.cos(a) * b.r, b.y + u * b.r, b.z + r * Math.sin(a) * b.r, Math.cos(a) * r * 1.2, u * 1.2 + 0.4, Math.sin(a) * r * 1.2, 1.2 + rnd() * (i ? 0.8 : 2.4), i ? 0.06 : 0.13, GLASS[k % 5], i ? 0.8 : 1.6, 0.8); } }

    return {
      prepare, begin(all) { t = 0; full = all; prepare(); const { night } = place.extra; if (night.on) night.begin(all); if (!all) hear.play('glass', { volume: 0.4, delay: 0.5 }); }, stop() { t = -1; balloons.count = bubbles.count = great.count = 0; if (place.extra) { place.extra.heat = 0; place.extra.night.rest(); } }, get time() { return t; },
      update(now, dt, calm) {
        awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake;
        if (t >= 0) { t += dt; U.uWin.value = windows(bay, t); hear.reward(t, dt, full, passed, ear); fly(full && place.extra.night.on ? t - 11 : t, false, dt); if (place.extra.night.on) place.extra.heat = 0; else if (full) blow(dt); else place.extra.heat = 1.45; }
        else { U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : bay.woke.play, calm ? 1.2 : 3.5, dt); if (calm) fly(now, true, dt); else balloons.count = 0; }
      },
    };
  },
};
