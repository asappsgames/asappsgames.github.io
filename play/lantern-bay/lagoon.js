// Bay 3, the lotus lagoon: a warm evening just after sunset. The lamps are great lotus flowers that open when light finds them, roots glow in the water,
// fireflies come to every flower that is awake, and mirrors ride on rafts (rafts.js). Behind everything sleeps one flower as large as an island.
// In the night tide (l21 to l40) there is no moon: the sea itself glows wherever the wind touches it, and after the last puzzle a carp made of light swims through (great-koi.js).
import { PLANS } from './plan.js';
import { FLARE, MIST, MOTE, SOFT } from './fx.js';
import { lagoonShaders } from './lagoon-shaders.js';
import { makeLotus, unfold } from './lotus.js';
import { makeRaftLook } from './raft-look.js';
import { makeKoi } from './koi.js';
import { makeGreatKoi } from './great-koi.js';
import { toRope } from './rafts.js';
import { BEAM_NOTES } from './sounds.js';
import { TAU, clamp, damp, ease, lerp, lin, random, windows } from './tools.js';

const GOLD = lin('#ffd48a'), WARM = lin('#ffab4d'), VEIN = [0.16, 0.92, 0.74], FLY = [0.80, 1.0, 0.30], ROSE = lin('#ff8fa8'), POLLEN = lin('#ffc46b');
const FLIES = { low: 44, medium: 84, high: 150 }, SWARM = 1.7, SMALL = 150, APART = 6 /* metres from a lamp to the next flower that is awake to be seen */;          // SWARM: how many times more fireflies the night tide has

/** A tile of many small leaves: red how bright, green and blue which way each half of a leaf faces. Trees are wrapped in it. */
function leafPicture(THREE) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = random(9); g.fillStyle = 'rgb(28,128,128)'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 1500; i++) {
    const deep = i / 1500, x = r() * N, y = r() * N, a = r() * TAU, l = 22 + r() * 22, w = l * (0.26 + r() * 0.12), tone = 50 + deep * 120 + r() * 60;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox < -50 || x + ox > N + 50 || y + oy < -50 || y + oy > N + 50) continue;
      g.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x + ox, y + oy);
      for (const s of [-1, 1]) { const nx = 128 - Math.sin(a) * s * 90, ny = 128 + Math.cos(a) * s * 90, k = tone * (s > 0 ? 1.0 : 0.82); g.fillStyle = `rgb(${k | 0},${nx | 0},${ny | 0})`; g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(-l * 0.05, s * w, l / 2, 0); g.fill(); }
      g.fillStyle = `rgba(${Math.min(255, tone * 1.25) | 0},128,128,.8)`; g.fillRect(-l / 2, -0.6, l * 0.95, 1.2); }
  }
  g.setTransform(1, 0, 0, 1, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

/** Broad soft rays that stand over the great flower: five tall cards, brightest at the foot, with dust drifting up in them. */
function makeRays({ THREE, scene, mat, keep, live }) {
  const n = 7, g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; g.setAttribute('iRay', live(n, 4));
  const m = new THREE.Mesh(g, mat(`attribute vec4 iRay; uniform float uTime, uRay; uniform vec3 uRayAt; varying vec2 vQ; varying float vK; varying vec3 vP;
    void main() { float h = position.y, lean = iRay.x + .05 * sin(uTime * .21 + iRay.w); vQ = position.xy; vK = iRay.z * (.75 + .25 * sin(uTime * .5 + iRay.w * 3.)); vec3 side = normalize(vec3(cameraPosition.z - uRayAt.z, 0., uRayAt.x - cameraPosition.x)); vP = uRayAt + side * (lean * h * 46. + position.x * (1.2 + h * iRay.y)) + vec3(0., h * 46., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
  `uniform float uTime, uRay, uClip; uniform sampler2D uNoise; varying vec2 vQ; varying float vK; varying vec3 vP;
    void main() { if (vP.y < uClip) discard; float e = 1. - abs(vQ.x), n = texture2D(uNoise, vec2(vQ.x * .11 + vK, vP.y * .012 - uTime * .018)).r * .8 + texture2D(uNoise, vec2(vQ.x * .3, vP.y * .035 - uTime * .04)).g * .5; float a = e * e * (3. - 2. * e) * pow(1. - vQ.y, 1.6) * smoothstep(0., .06, vQ.y) * (.45 + n); gl_FragColor = vec4(mix(vec3(1., .50, .36), vec3(1., .30, .48), vQ.y) * a * vK * uRay, 1.); }`,
  { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), n);
  const U = m.material.uniforms; U.uRay = { value: 0 }; U.uRayAt = { value: new THREE.Vector3() }; const r = random(4); for (let i = 0; i < n; i++) g.attributes.iRay.setXYZW(i, (i / (n - 1) - 0.5) * 0.95 + (r() - 0.5) * 0.08, 4 + r() * 5, 0.10 + r() * 0.12, r() * 9);
  m.renderOrder = 10.5; m.frustumCulled = false; m.visible = false; scene.add(m); return { move(q) { U.uRay.value = q.rays || 0; U.uRayAt.value.set(q.x, q.size * 0.45, q.z); m.visible = U.uRay.value > 0.01; } };
}

export default {
  dry: ['mirror_pinion', 'raft_stand'], id: 'lagoon', plan: PLANS.lagoon, file: 'lagoon.bin', split: true, air: 'dusk', music: 'music-lagoon', moonlight: [-0.30, 0.34, -0.89],
  look: {
    // from the first puzzle to the last the evening goes: fire at the horizon, then rose and violet, then deep night with stars
    nights: [{ haze: [.430, .112, .118], mid: [.150, .026, .120], top: [.036, .015, .112] }, { haze: [.300, .068, .125], mid: [.096, .020, .120], top: [.025, .013, .096] }, { haze: [.135, .036, .130], mid: [.046, .014, .102], top: [.015, .010, .074] }, { haze: [.048, .023, .108], mid: [.020, .012, .078], top: [.009, .008, .054] }],
    moon: [1.10, .40, .34], vein: VEIN, crescent: [-0.115, 0.074],
    beam: WARM, gold: GOLD, warm: WARM, asleep: [0.95, 0.34, 0.52], halves: [lin('#ff8f86'), lin('#ffbd5c'), lin('#ffd9a8')], lamps: [lin('#ff9e74', 0.8), lin('#ff8f7a', 0.8), lin('#ffa46a', 0.8), lin('#ff9a80', 0.8)],
    spectrum: [[1, 0.25, 0.2], [1, 0.65, 0.15], [0.4, 1, 0.45], [0.2, 0.7, 1], [0.7, 0.35, 1]],
  },
  lights: { canoe: [0, 1.08, 1.99, 0.75], bowl: [0, 0.32, 0, 0.55] },
  shaders: lagoonShaders,
  moods: { tide: { nights: [{ haze: [.026, .040, .098], mid: [.013, .017, .070], top: [.007, .009, .046] }, { haze: [.016, .040, .082], mid: [.009, .016, .058], top: [.005, .008, .038] }, { haze: [.020, .034, .074], mid: [.010, .014, .054], top: [.005, .007, .034] }, { haze: [.034, .044, .092], mid: [.015, .020, .064], top: [.008, .010, .042] }] } },

  /** Three rows of steep round mountains, the kind that stand alone, with low forest between them. */
  hills(THREE, keep) {
    const pos = [], k = [], idx = [], r = random(23);
    for (const [z, h, l, count, low] of [[-430, 74, 1, 17, 0.36], [-300, 50, 0.5, 13, 0.16], [-190, 27, 0, 11, 0.10]]) {
      const n = 420, w = -z * 2.1, o = pos.length / 3, tops = Array.from({ length: count }, (_, i) => ({ c: (i + 0.2 + r() * 0.6) / count * 2 - 1, w: 0.022 + r() * 0.040, h: (0.35 + r() * 0.65) })), ph = [r() * 9, r() * 9];
      for (let i = 0; i <= n; i++) {
        const u = i / n * 2 - 1, x = u * w; let y = low + 0.03 * Math.sin(u * 61 + ph[0]) + 0.02 * Math.sin(u * 143 + ph[1]);
        for (const t of tops) { const d = Math.abs(u - t.c - 0.006 * Math.sin(u * 70 + t.h * 9)) / t.w; if (d < 1) y = Math.max(y, t.h * (1 - d ** 2.2) ** 0.8 + 0.018 * Math.sin(u * 230 + t.c * 40) + 0.010 * Math.sin(u * 510)); }
        const open = l === 1 ? 0.72 + 0.28 * ease(Math.abs(u + 0.02) * 4 - 0.2) : 0.12 + 0.88 * ease(Math.abs(u + 0.02) * (6 - l * 3) - 0.35); y *= h * open; pos.push(x, -2, z, x, Math.max(y, -1), z); k.push(l, l); if (i < n) idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3);
      }
    }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx); return g;
  },

  /** Everything that only this bay has. */
  things(api) {
    const { painter, fx, bay, cam, sink, look, hear } = api, { U } = painter, sight = new api.THREE.Frustum(), ball = new api.THREE.Sphere(), rnd = random(31); U.uDusk ||= { value: 0 }; U.uWave ||= { value: new api.THREE.Vector4(0, 0, 0, 0) }; U.uDeep ||= { value: 0 }; U.uLeaves = { value: api.keep(leafPicture(api.THREE)) };
    const lamps = makeLotus(api, 4, [[0, 6], [0.5, 8], [1, 9]], 6, 9, 3, { LAMP: 1 }), small = makeLotus(api, SMALL, [[0, 5], [1, 7]], 2, 5, 7, { DULL: 1 }), giant = makeLotus(api, 1, [[0, 8], [0.36, 10], [0.7, 12], [1, 13]], 8, 12, 11), rafts = makeRaftLook(api, (x, y, z) => { let best = 0; for (let j = 0; j < beams; j++) { const o = j * 7, ax = seen[o], ay = seen[o + 1], az = seen[o + 2], ux = seen[o + 3] - ax, uy = seen[o + 4] - ay, uz = seen[o + 5] - az, k = clamp(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz + 1e-6)), d = Math.hypot(ax + ux * k - x, ay + uy * k - y, az + uz * k - z); if (k > 0 && k < 1 && d < 0.5) best = Math.max(best, Math.min(1, seen[o + 6])); } return best; });
    const core = api.many(api.geometry(api.models.lamp_globe, { aInst: api.live(1, 2) }), api.mat(api.G.SOLID_VERT, api.G.GLOBE_FRAG, {}, { INST: 1 }), 1), M = new api.THREE.Matrix4(); core.count = 1; const rays = makeRays(api), koi = makeKoi(api), king = makeGreatKoi(api);
    // which beams were drawn in this frame, for the small flowers under them: ax, ay, az, bx, by, bz, power
    const seen = new Float32Array(28 * 7), { beam, begin } = fx; let beams = 0; fx.begin = () => { beams = 0; begin(); }; fx.beam = (ax, ay, az, bx, by, bz, tint, power, tail, head, width) => { if (beams < 28 && head > tail) { const o = 7 * beams++; seen[o] = ax; seen[o + 1] = ay; seen[o + 2] = az; seen[o + 3] = bx; seen[o + 4] = by; seen[o + 5] = bz; seen[o + 6] = power; } beam(ax, ay, az, bx, by, bz, tint, power * own.shine, tail, head, width); };
    const own = bay.lagoon = { shine: 1, wave: -1, from: [0, 0], calm: 0, stir: 0, giant: { x: 0, z: 0, size: 8, open: 0, vel: 0, want: 0.02, light: 0.0 }, flowers: [], flies: [], gather: 0, tide: false, gale: 0, king };

    /** Small flowers wait on open water: beside leaves, near the things of the puzzle, never where something stands or a raft has to pass. */
    function scatter(level) {
      const { lay } = bay, { plan, things } = lay, r = random((level.seed || 1) * 131 + (lay.kind === 'wide' ? 7 : 0)), land = api.survey(lay.kind), most = lay.kind === 'wide' ? 56 : 36, all = !level.full ? Math.round(most * 1.7) : lay.kind === 'wide' ? SMALL : 104, out = own.flowers; out.length = 0;
      const clear = (x, z, d) => things.every((t) => Math.hypot(t.x - x, t.z - z) > (t.kind === 'lamp' ? (out.length < most ? APART / t.size : 1.15) : 2.1) * t.size) && out.every((f) => Math.hypot(f.x - x, f.z - z) > d) && !lay.rafts.some((q) => toRope(q, x, z) < 2.0) && lay.rafts.every((q) => q.spots.every((p) => Math.hypot(p.x - x, p.z - z) > 2.2 * p.size)) && land.near(x, z, 0.35) < -0.4;
      const add = (x, z, size) => out.push({ hidden: out.length >= most, up: 0, x, z, size, turn: r() * TAU, hue: r(), open: 0, vel: 0, want: 0, light: 0, lean: (r() - 0.5) * 0.25, late: r(), ph: r() * TAU });
      const lamps_ = things.filter((t) => t.kind === 'lamp').flatMap((t) => [t, t, t]), hosts = [...(bay.extras || []).filter((e) => /pads|leafs/.test(e.model)).flatMap((e) => [e, e])];
      const beside = (list) => { for (const h of list) for (let k = 0; k < 8; k++) { const a = r() * TAU, d = (h.kind ? 1.35 + r() * 0.9 : 0.7 + r() * 1.3) * (h.size || 1), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; if (clear(x, z, 0.85)) { add(x, z, 0.20 + 0.16 * r() ** 2); break; } } }; beside(hosts);
      const [mx, mz, mw, md] = plan.map; for (let k = 0; k < 2600 && out.length < all; k++) { const x = mx + 4 + r() * (mw - 8), z = mz + 8 + r() * (md - 14); if (clear(x, z, out.length < most ? 2.2 : 1.35)) { add(x, z, (0.24 + 0.24 * r() ** 2) * (out.length < most ? 1 : 1.55)); if (r() < 0.6) for (let q = 0; q < 6; q++) { const a = r() * TAU, d = 0.7 + r() * 0.5; if (clear(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.6)) { add(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.17 + 0.10 * r()); break; } } } }
      if (out.length < most) out.push(...Array.from({ length: most - out.length }, () => ({ x: 1e4, z: 1e4, size: 0.2, hidden: true, up: 0, late: 1, open: 0, vel: 0, want: 0, light: 0, turn: 0, hue: 0, lean: 0, ph: 0 }))); beside(lamps_); out.length = Math.min(out.length, SMALL);                // those beside the lamps come up only in the finish
      // fireflies live near roots and leaves; some of them know which flower they will visit
      own.flies.length = 0; const homes = [...plan.still.filter(([m]) => /headland|mangrove|steps|tower/.test(m)).flatMap(([m, x, z]) => [[x, z, m === 'headland' ? 6 : 3.4], [x, z, m === 'headland' ? 6 : 3.4]]), ...(bay.extras || []).filter((e) => /mangrove|leafs|ruin/.test(e.model)).map((e) => [e.x, e.z, 1.8]), ...things.map((t) => [t.x, t.z, 2.2])];
      for (let i = 0; i < FLIES.high * (own.tide ? SWARM : 1); i++) { const h = homes[i % homes.length], a = r() * TAU, d = Math.sqrt(r()) * h[2]; own.flies.push({ x: h[0] + Math.cos(a) * d, y: 0.7 + r() * 3.2, z: h[1] + Math.sin(a) * d, ph: r() * 40, v: 0.5 + r() * 0.7, w: 0.5 + r() * 1.3, lamp: i % 5 < 2 ? Math.floor(r() * 4) : -1, orbit: r(), near: 0, bright: 0.6 + r() * 0.6 }); }
    }

    return {
      dry: [koi.mesh, small.mesh],                                                 // what lies flat on the water or under it has no picture in it: phones save the drawing
      arrange(_, level) {
        const { lay } = bay, g = lay.plan.giant, G_ = own.giant; own.tide = level.mood === 'tide'; own.gale = own.tide ? 0.22 + 0.30 * Math.sin(Math.PI * Math.min(1, bay.night * 1.05)) : 0; U.uWind.value = own.gale; U.uDeep.value = own.tide ? 0.75 + 0.35 * bay.night : 0; U.uDusk.value = own.tide ? 1 : bay.night; G_.x = g[0]; G_.z = g[1]; G_.size = g[2]; own.lampSprings = bay.lamps.map(() => ({ open: 0, vel: 0 })); scatter(level); lamps.count = bay.lamps.length; small.count = own.flowers.length; giant.count = 1; rafts.arrange();
        const land = api.survey(lay.kind); koi.arrange(level.seed || 1, (x, z, d) => lay.things.every((t) => Math.hypot(t.x - x, t.z - z) > d + 1.5 * t.size) && (bay.extras || []).every((e) => Math.hypot(e.x - x, e.z - z) > d + 0.5 * e.r) && land.near(x, z, d) < -0.4);
      },
      move(t, dt) {
        rafts.move(t, dt); koi.move(t, dt); const quality = painter.tier.motes < 0.8 ? 'low' : painter.tier.motes > 1.2 ? 'high' : 'medium';
        bay.lamps.forEach((l, i) => { if (l.awake && !own.lampSprings[i].heard && own.wave < 0) hear?.play('bloom', { volume: 0.34, rate: 0.96 + 0.09 * i, pan: hear.pan(l.x, l.y, l.z) }); own.lampSprings[i].heard = l.awake; const b = own.lampSprings[i], open = unfold(b, l.awake ? 1 : l.glow * 0.35, dt, 13, 4.6), y = l.y - sink(l), e = ease(l.glow); lamps.put(i, l.x, y + 0.02 * Math.sin(t * 0.9 + i * 2), l.z, l.size * 1.12, i * 1.3 + 0.4, open, 0.10 + 1.25 * e + 0.9 * l.flash * e, i * 0.29 % 1, 0.05 * Math.sin(t * 0.7 + i)); }); lamps.done();
        // small flowers: open where a beam passes over them, close again behind it; the wave of the finish opens them all. Only those in the picture are drawn
        let shown = 0; sight.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); own.flowers.forEach((f, i) => {
          const met = own.wave >= 0 && Math.hypot(f.x - own.from[0], f.z - own.from[1]) + f.late * 2.5 < own.wave; if (met && !f.woken) { if (i % 3 === 0) fx.ripple(f.x, f.z, 0.42, 0.15, 1.3, 2.0); f.light = 1.8; } f.woken = met;
          f.up = damp(f.up, f.hidden && !f.woken ? 0 : 1, f.hidden ? 1.6 : 9, dt); if (f.up < 0.02) return;
          let want = own.calm * (0.45 + 0.55 * f.late), light = own.calm * 0.35; for (let j = 0; j < beams; j++) { const o = j * 7, bx = seen[o], bz = seen[o + 2], ux = seen[o + 3] - bx, uz = seen[o + 5] - bz, l = ux * ux + uz * uz, k = clamp(((f.x - bx) * ux + (f.z - bz) * uz) / Math.max(l, 1e-6)); if (seen[o + 1] + (seen[o + 4] - seen[o + 1]) * k > 7) continue; const d = Math.hypot(f.x - bx - ux * k, f.z - bz - uz * k), q = clamp(1.6 - d * 0.62) * Math.min(1, seen[o + 6]); if (q > want) want = q; light = Math.max(light, q * 0.7); }
          if (met) { want = 1; light = Math.max(light, 0.80); }
          unfold(f, want, dt, 7, 3.6); f.light = damp(f.light, light, 3, dt); const y = 0.17 * f.size / 0.3 + 0.012 * Math.sin(t * 0.8 + f.ph), sunk = clamp((1 - bay.up) * 1.6 - f.late * 0.4); ball.center.set(f.x, 0, f.z); ball.radius = f.size * 2 + 0.8; if (!sight.intersectsSphere(ball)) return;
          small.put(shown++, f.x, y + f.size * 0.42 - sunk * 1.5 - (1 - f.up) * f.size * 1.6, f.z, f.size * (f.hidden ? 1 : lerp(0.55, 1, Math.max(own.gather, clamp(f.open * 1.4)))), f.turn, f.open, f.light, f.hue, f.lean, i);
          if (f.light > 0.06 && f.open > 0.2) { fx.sprite(f.x, y + f.size * 0.5, f.z, f.size * 3.4, ROSE, 0.12 * f.light, SOFT); if (i < 30) fx.spot(f.x, f.z, 2.6, 0.22 * f.light); }
        }); small.count = shown; small.done();
        // the great one breathes in its sleep
        const q = own.giant; unfold(q, q.want, dt, q.stiff || 1.6, q.damping || 2.2); giant.put(0, q.x, q.size * 0.52 + 0.06 * Math.sin(t * 0.5), q.z, q.size, 0.35, q.open + 0.012 * Math.sin(t * 0.6), q.light * 1.25 + 0.05 + 0.03 * Math.sin(t * 0.9), 0.15); giant.done();
        core.setMatrixAt(0, M.makeScale(q.size, q.size * 0.8, q.size).setPosition(q.x, q.size * 0.40, q.z)); core.instanceMatrix.needsUpdate = true; core.geometry.attributes.aInst.setXY(0, clamp(q.light * 1.2, 0, 1.5), 0); core.geometry.attributes.aInst.needsUpdate = true; core.visible = q.open > 0.12; rays.move(q, t);
        const g = 0.10 + 0.05 * Math.sin(t * 0.9) + q.light; fx.sprite(q.x, q.size * 0.55, q.z, q.size * (1.7 + q.open), ROSE, 0.10 * g, SOFT);

        const n = Math.min(own.flies.length, Math.round(FLIES[quality] * (own.tide ? SWARM : 1))); for (let i = 0; i < n; i++) {
          const f = own.flies[i], l = f.lamp >= 0 ? bay.lamps[f.lamp % Math.max(1, bay.lamps.length)] : null; f.near = damp(f.near, l && l.awake ? 1 : 0, 0.7 + f.orbit * 0.5, dt); const a = t * f.v + f.ph; let x = f.x + Math.sin(a * 0.71) * 1.1 + Math.sin(a * 0.29 + 2) * 0.9, y = f.y + Math.sin(a * 0.53 + f.ph) * 0.55, z = f.z + Math.cos(a * 0.61 + 1) * 1.1 + Math.sin(a * 0.23) * 0.8;
          if (f.near > 0.01) { const e = ease(f.near), o = a * (0.9 + f.orbit * 0.6) * (i % 2 ? 1 : -1), rr = (1.25 + f.orbit * 0.9) * l.size; x = lerp(x, l.x + Math.cos(o) * rr, e); y = lerp(y, l.y + (0.35 + 0.5 * Math.sin(a * 0.8)) * l.size, e); z = lerp(z, l.z + Math.sin(o) * rr, e); }
          y += own.gather * (1.5 + 5 * f.orbit) * (0.6 + 0.4 * Math.sin(a * 0.4)); const p = Math.sin(t * f.w * 2.1 + f.ph * 3), on = clamp(p * 1.8 + 0.35) ** 2, k = (0.10 + on * f.bright) * (0.75 + 0.5 * own.gather); if (y < 0.2) continue;
          fx.sprite(x, y, z, 0.17, f.near > 0.5 ? POLLEN : FLY, 1.7 * k, MOTE); fx.sprite(x, y, z, 0.55, f.near > 0.5 ? POLLEN : FLY, 0.10 * k, SOFT); if (i < 12) fx.spot(x, z, 1.8, 0.07 * k);
        }
      },
      dispose() { U.uDeep.value = U.uWind.value = 0; },
    };
  },

  /** The reward: a wave runs out from the tower, every flower it meets opens, fireflies rise. After the last puzzle it wakes the great one. */
  reward({ U }, place, hear) {
    const { bay, fx } = place, own = bay.lagoon, rnd = random(20), ear = random(77); let t = -1, full = false, awake = 0, late = 0; const pollen = []; const passed = (at, now, dt) => now >= at && now - dt < at;      // late: seconds that the great flower waits, because the carp comes first
    /** What the finish sounds like: small lights wake one after the other, a wave of light, flowers, and the music swells. */
    function listen(dt) {
      if (passed(0.05, t, dt)) hear.loops({ music: 0.6, hum: 0.10 }, 2.5); const n = full ? 15 : 8; for (let i = 0; i < n; i++) if (passed(0.5 + (full ? 3.4 : 1.6) * (i / n) ** 0.85, t, dt)) hear.play('window', { volume: 0.16 + 0.10 * ear(), rate: BEAM_NOTES[1 + i % 6] * (i > 7 ? 1.5 : 1), pan: -0.4 + 0.8 * ear() });
      if (passed(0.35, t, dt)) hear.play('wave', { volume: full ? 0.5 : 0.36, rate: full ? 0.92 : 1.12 }); if (passed(0.9, t, dt)) hear.play('bloom', { volume: 0.4, rate: 0.9 }); if (full && late && passed(1.4, t, dt)) hear.play('king', { volume: 0.6 }); if (full && passed(2.2 + late, t, dt)) hear.play('great', { volume: 0.62, pan: hear.pan(own.giant.x, 6, own.giant.z) });
      if (passed(full ? 7.6 : 1.1, t, dt)) hear.play('swell', { volume: full ? 0.55 : 0.32, rate: full ? 1 : 1.12 }); if (passed(full ? 12 : 6, t, dt)) hear.loops({ music: 0.40, harbour: 0.35 }, 4);
    }
    function shower(x, y, z, spread, up, size) { if (pollen.length < 420) pollen.push({ x: x + (rnd() - 0.5) * spread, y, z: z + (rnd() - 0.5) * spread, vx: (rnd() - 0.5) * 0.5, vy: up * (0.6 + 0.8 * rnd()), vz: (rnd() - 0.5) * 0.5, age: 0, life: 3 + rnd() * 3.5, ph: rnd() * 9, size: size * (0.7 + 0.6 * rnd()) }); }
    return {
      prepare() {}, get time() { return t; },
      begin(all) { t = 0; full = all; late = all && own.tide ? 6.0 : 0; if (late) own.king.begin(); own.from = [bay.last.x, bay.last.z]; own.wave = 0; },
      stop() { t = -1; late = 0; own.king.stop(); own.wave = -1; U.uWave.value.w = 0; own.shine = 1; pollen.length = 0; Object.assign(own.giant, { want: 0.02, stiff: 2.4, damping: 2.6, glow: 0, rays: 0 }); },
      update(now, dt, calm) {
        own.king.move(now, dt, late > 0 && t > 1.3); if (own.king.out && rnd() < dt * 16) { const k = own.king.at, a = k.z + 3.14 + (rnd() - 0.5) * 1.2, d = rnd() * 8; shower(k.x + Math.cos(a) * d, 0.3, k.y + Math.sin(a) * d, 2.4, 0.9, 0.12); }
        awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake; own.calm = damp(own.calm, calm ? 1 : 0, 1.2, dt); own.gather = damp(own.gather, t > 0.3 ? 1 : 0, t > 0 ? 0.6 : 1.5, dt); const g = own.giant; g.light = damp(g.light, (g.glow || 0) + (calm ? 0.24 : 0), 1.8, dt);
        if (t < 0) { U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : bay.woke.play, calm ? 1.2 : 3.5, dt); if (calm) g.want = 0.13; }
        else {
          t += dt; U.uWin.value = windows(bay, t); listen(dt); own.wave = Math.max(0, t - 0.35) * (full ? 14 : 24); own.shine = 1 - 0.62 * ease((t - (full ? 1.5 : 2.5)) / 4);                // the beams step back, now the flowers shine
          U.uWave.value.set(own.from[0], own.from[1], own.wave, (full ? 1 : 0.75) * ease((t - 0.35) / 0.5) * (1 - ease((own.wave - 46) / 26)));          // a front of light runs over the water
          for (const l of bay.lamps) if (rnd() < dt * 9 * Math.exp(-t * 0.25)) shower(l.x, l.y + 0.2, l.z, 0.7, 1.3, 0.13);
          if (full) {
            const s = t - late; if (s > 1.6 && s < 3.2) { g.glow = 0.45 * ease((s - 1.6) / 1.4); g.want = 0.06 + 0.02 * Math.sin(s * 14); } if (s >= 3.2) { g.glow = 0.45 + 0.75 * ease((s - 3.2) / 2.5); g.want = 1; g.stiff = 1.1; g.damping = 1.7; }
            if (passed(3.2 + late, t, dt)) for (let k = 0; k < 4; k++) fx.ripple(g.x, g.z, 1.3, 4 + k, 5.5, 4.5, k * 0.45);
            if (s > 3.6) { const k = ease((s - 3.6) / 2) * (0.60 + 0.40 * Math.exp(-(s - 6) * 0.12)); g.rays = k; for (let i = 0; i < 3; i++) if (rnd() < dt * 38 * k) shower(g.x, g.size * 0.6, g.z, g.size * 0.8, 3.4, 0.34); fx.sprite(g.x, g.size * 0.6, g.z, g.size * 3.4, WARM, 0.22 * k, SOFT); fx.sprite(g.x, g.size * 0.55, g.z, g.size * 2.4, GOLD, 0.55 * k, FLARE, 0.03); fx.spot(g.x, g.z, 24, 1.5 * k); }
          }
        }
        for (let i = pollen.length - 1; i >= 0; i--) { const p = pollen[i]; p.age += dt; if (p.age > p.life) { pollen.splice(i, 1); continue; } p.vy = damp(p.vy, 0.35, 0.8, dt); p.x += (p.vx + Math.sin(p.age * 1.3 + p.ph) * 0.35) * dt; p.y += p.vy * dt; p.z += (p.vz + Math.cos(p.age * 1.1 + p.ph) * 0.35) * dt; const k = ease(p.age / 0.3) * (1 - p.age / p.life) * (0.55 + 0.45 * Math.sin(p.age * 5 + p.ph * 3)); fx.sprite(p.x, p.y, p.z, p.size, POLLEN, 1.6 * k, MOTE); }
      },
    };
  },
};
