// Bay 2, the frozen sound: deep winter, a sea of black ice, walls of blue ice with light inside, huts on stilts, seals, and above it all the northern lights.
// New here are coloured panes (colour.js). When all lamps burn, each sends a pillar of light into the sky, as lamps do in very cold air, and the lights up there
// take on their colours, brighten and dance; after the last puzzle for a long time.
import { PLANS } from './plan.js';
import { MARKS } from './frozen-marks.js';
import { frozenShaders } from './frozen-shaders.js';
import { shaders } from './shaders.js';
import { CAST, makePanes } from './colour.js';
import { makeStorm } from './frozen-storm.js';
import { MIST, MOTE, SOFT } from './fx.js';
import { TAU, clamp, damp, ease, lerp, lin, random, windows } from './tools.js';

const GOLD = lin('#ffe0ae'), WARM = lin('#ffb260'), SMOKE = [0.34, 0.42, 0.56], FROST = [0.62, 0.86, 1.0];
const NOTES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];                                       // playback rates: steps of D major
// The lights as they are when nobody calls them: body, veil, lower hem. Quiet green on the first evening, then more violet, and towards the end of the night a rose hem.
const NIGHTS = [{ a: [0.055, 0.74, 0.36], b: [0.22, 0.20, 0.82], c: [0.36, 0.72, 0.38] }, { a: [0.07, 0.86, 0.33], b: [0.42, 0.14, 0.95], c: [0.50, 0.80, 0.34] }, { a: [0.045, 0.72, 0.52], b: [0.70, 0.13, 0.84], c: [1.0, 0.36, 0.58] }], SEALS = 7;
const calmAt = (night) => { const k = clamp(night) * 1.999, i = Math.floor(k), mix = (n) => NIGHTS[i][n].map((v, j) => lerp(v, NIGHTS[i + 1][n][j], k - i)); return { a: mix('a'), b: mix('b'), c: mix('c') }; };

export default {
  id: 'sound', plan: PLANS.sound, file: 'sound.bin', split: true, moonlight: [-0.42, 0.66, -0.62], air: 'frost',
  look: {
    nights: [{ haze: [.026, .066, .140], mid: [.012, .033, .102], top: [.005, .011, .050] }, { haze: [.017, .040, .108], mid: [.008, .016, .068], top: [.004, .005, .032] }, { haze: [.036, .034, .112], mid: [.017, .014, .078], top: [.008, .005, .040] }],
    moon: [.20, .40, .42], core: [1, 0.95, 0.82],
    beam: lin('#ffd49a'), gold: GOLD, warm: WARM, asleep: [0.45, 0.72, 0.95], halves: [lin('#ffcf9a'), lin('#ffe0b0'), lin('#ffebd0')], lamps: [lin('#ffc27a'), lin('#ffb868'), lin('#ffc584'), lin('#ffbe72')],
    spectrum: [[1, 0.25, 0.3], [1, 0.75, 0.25], [0.35, 1, 0.55], [0.2, 0.65, 1], [0.7, 0.35, 1]],
  },
  /** The night tide: later at night, bluer, and a snow storm that comes and goes. */
  moods: { tide: { nights: [{ haze: [.022, .046, .108], mid: [.010, .020, .070], top: [.004, .006, .034] }, { haze: [.030, .050, .096], mid: [.015, .026, .064], top: [.006, .009, .032] }, { haze: [.020, .038, .104], mid: [.010, .018, .072], top: [.005, .006, .036] }, { haze: [.030, .046, .098], mid: [.015, .024, .066], top: [.006, .008, .034] }] } },
  lights: { boat: [0.03, 3.2, 0.5, 1.0] },
  shaders: frozenShaders,

  /** Snowy mountains on the far shore, lower in the middle where the sound opens. aK carries how much light a slope gets, +10 for the far range. */
  hills(THREE, keep) {
    const r = random(31), T = Float32Array.from({ length: 64 * 64 }, r), pos = [], k = [], idx = [];
    const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j), at = (p, q) => T[(p & 63) + (q & 63) * 64]; return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); };
    const ridge = (x, y) => { let s = 0, a = 0.56, f = 1; for (let o = 0; o < 5; o++, a *= 0.47, f *= 2.07) s += a * (1 - Math.abs(2 * n2(x * f + o * 9.7, y * f + o * 3.1) - 1)) ** 1.6; return s; };
    for (const [near, deep, high, l, seed] of [[-300, 110, 62, 0, 0], [-430, 120, 104, 1, 31]]) {
      const W = 620 + 180 * l, NX = 150, NZ = 11, o = pos.length / 3, h = (x, z) => { const u = (near - z) / deep, a = Math.abs(x - 6) / -near; return high * (0.30 + 0.70 * ease(a * (2.7 - 0.5 * l) - 0.12)) * ridge(x * 0.0135 + seed, z * 0.0135) * ease(u * 1.7) * (1 - 0.65 * ease(u * 1.6 - 0.6)) * (0.55 + 0.65 * n2(x * 0.0061 + seed, 3.3)); };
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
        const x = (i / NX * 2 - 1) * W, z = near - deep * j / NZ, e = 2.2, y = h(x, z), dx = (h(x + e, z) - h(x - e, z)) / (2 * e), dz = (h(x, z + e) - h(x, z - e)) / (2 * e), q = 1 / Math.hypot(dx, 1, dz);
        pos.push(x, y - 1.5, z); k.push(clamp((dx * 0.72 + 0.42 - dz * 0.35) * q) * 0.98 + l * 10); if (i < NX && j < NZ) { const p = o + j * (NX + 1) + i; idx.push(p, p + 1, p + NX + 1, p + 1, p + NX + 2, p + NX + 1); }
      }
    }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx); return g;
  },

  /** What only this bay has: panes, the lights in the sky, seals, smoke, small flames, frost in the air. */
  things(api, hear) {
    const { THREE, painter, fx, bay, sink, mat, mesh, keep, live, many, geometry, models, G } = api, { U } = painter, V3 = THREE.Vector3, rnd = random(5), panes = makePanes(api, hear), storm = bay.storm = makeStorm(api, hear);
    Object.assign(U, { uDance: { value: 40 }, uNorth: { value: 1 }, uCave: { value: 1 }, uBeacon: { value: bay.source }, uBeam: { value: 1 }, uRace: { value: 0 }, uRun: { value: new THREE.Vector4() }, uAurA: { value: new V3(...NIGHTS[1].a) }, uAurB: { value: new V3(...NIGHTS[1].b) }, uAurC: { value: new V3(...NIGHTS[1].c) }, uPlates: { value: null } });
    let night = 0.6;                                                                // from puzzle to puzzle the lights grow stronger and change their colours
    /** The lights: what they should be is set by the reward, here they get there. */
    const north = bay.north = { power: 1, speed: 1, cave: 1, ...NIGHTS[1], crown: 0, wave: 0, calm() { U.uRun.value.w = 0; Object.assign(north, { power: 1, speed: 1, cave: 1, crown: 0, wave: 0, ...calmAt(night) }); } };

    // plates of ice: worked out once
    const plates = keep(painter.rt(1024, 1024, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 })), pass = painter.screen(G.PLATES_FRAG, { uNoise: U.uNoise }); painter.pass(pass, plates); painter.renderer.setRenderTarget(null); U.uPlates.value = plates.texture;

    // ribbons: [middle, half width, distance, phase], [lower hem, height, depth of the folds, strength]
    const RIBBONS = [[[14, 270, 330, 0.3], [27, 92, 46, 0.95]], [[-50, 350, 420, 2.1], [44, 125, 62, 0.62]], [[60, 230, 270, 4.4], [50, 84, 34, 0.42]], [[0, 300, 300, 1.2], [70, 150, 60, 0]]], STEPS = 240, strip = [], join = [];
    for (let i = 0; i <= STEPS; i++) { strip.push(i / STEPS, 0, 0, i / STEPS, 1, 0); if (i < STEPS) join.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    const g = keep(new THREE.InstancedBufferGeometry()), iB = live(RIBBONS.length, 4); g.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3)); g.setIndex(join); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(RIBBONS.flatMap((r) => r[0])), 4)); RIBBONS.forEach((r, i) => iB.setXYZW(i, ...r[1])); g.setAttribute('iB', iB); g.instanceCount = RIBBONS.length;
    mesh(g, mat(G.NORTH_VERT, G.NORTH_FRAG, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide }), 7.2);

    // seals: they lie on the floes, breathe, look round, and lift their heads when a lamp wakes
    const sealVert = G.SOLID_VERT.replace('mat4 m = modelMatrix;', SEAL + 'mat4 m = modelMatrix;'), herd = ['seal', 'pup'].map((k) => many(geometry(models[k], { aInst: live(SEALS, 2) }), mat(sealVert, G.SOLID_FRAG, {}, { INST: 1 }), SEALS)), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new V3(), S = new V3(), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
    let seals = [], flames = [], smoke = [], holes = [], comet = null, sky = 9; const puffs = [];
    function arrange(bay_, level) {
      const { extras, afloat } = bay;
      night = +(/^s(\d+)$/.exec(level.id)?.[1] ?? 12) / 20; if (night > 1) night -= 1; storm.arrange(level); panes.arrange(); north.calm(); const spots = (list, kind) => list.flatMap(([model, x, z, turn, k = 1, y = 0]) => (MARKS[model]?.[kind] || []).map(([a, b, c]) => [x + (a * Math.cos(turn) + c * Math.sin(turn)) * k, y + b * k, z + (c * Math.cos(turn) - a * Math.sin(turn)) * k])), still = bay.lay.plan.still;
      flames = [...spots(still, 'flame'), ...extras.filter((e) => e.model === 'snowlamp').map((e) => [e.x, 0.45 * e.size, e.z, e])]; smoke = spots(still, 'smoke');
      holes = extras.filter((e) => e.model === 'hole').map((e, i) => ({ x: e.x, z: e.z, size: e.size, up: 0, age: 0, stay: 0, wait: 2 + rnd() * 4 + i * 3, turn: 0, look: 0, ph: i * 2.3 }));
      seals = []; for (const f of afloat) if (f.model === 'floe') { const n = seals.length; const facing = () => -Math.PI / 2 + (rnd() - 0.5) * 2.8 - f.turn; seals.push({ on: f, x: 0, z: 0, turn: facing(), size: 0.92 + rnd() * 0.16, pup: false }); if (n % 2 === 1) seals.push({ on: f, x: 0.35, z: 0.62, turn: facing(), size: 0.55, pup: true }); }          // more often than not they look our way
      seals.length = Math.min(seals.length, SEALS); seals.forEach((s, i) => Object.assign(s, { up: 0.1, look: 0, wantUp: 0.1, wantLook: 0, next: rnd() * 3, ph: i * 1.7 }));
    }
    function moveSeals(t, dt) {
      const count = [0, 0]; for (const s of seals) {
        if (!s.on.m) continue; s.next -= dt; const wake = bay.lamps.find((l) => l.flash > 0.5), sing = north.power > 1.6;
        if (wake && !sing) { P.set(wake.x - s.on.x, 0, wake.z - s.on.z); s.wantUp = 0.9; s.wantLook = clamp(Math.sin(Math.atan2(-P.z, P.x) - s.on.turn - s.turn) * 1.2, -1, 1); s.next = 2.5; }
        else if (sing) { s.wantUp = 0.75 + 0.35 * Math.sin(t * 1.1 + s.ph); s.wantLook = 0.5 * Math.sin(t * 0.5 + s.ph * 2); } else if (s.next < 0) { s.next = 2 + rnd() * 5; s.wantUp = rnd() < 0.45 ? 0.05 : 0.2 + rnd() * 0.5; s.wantLook = rnd() * 1.8 - 0.9; }
        s.up = damp(s.up, s.wantUp, 2.6, dt); s.look = damp(s.look, s.wantLook, 2.2, dt); const k = s.pup ? 1 : 0, o = herd[k], i = count[k]++; M4.compose(P.set(s.x, 0.37, s.z), Q.setFromAxisAngle(Y, s.turn), S.setScalar(s.size)); o.setMatrixAt(i, M5.multiplyMatrices(s.on.m, M4)); o.geometry.attributes.aInst.setXY(i, s.up, s.look);
        if (sing && Math.sin(t * 1.1 + s.ph) > 0.75) { P.set(1.0, 1.25, 0).applyMatrix4(M5); fx.sprite(P.x, P.y + 0.3, P.z, 0.8, SMOKE, 0.10, MIST, s.ph % 1); }
      }
      // at the breathing holes one comes up, looks round, and is gone again
      for (const h of holes) {
        if ((h.wait -= dt) < 0 && !h.stay && bay.up === 1) { h.stay = 4 + rnd() * 4; h.age = 0; h.turn = -Math.PI / 2 + (rnd() - 0.5) * 1.5; fx.ripple(h.x, h.z, 0.7, 0.1, 0.9, 1.6); if (rnd() < 0.3) hear.play('seal', { volume: 0.12, pan: hear.pan(h.x, 1, h.z) }); }
        if (h.stay) { h.age += dt; if (bay.lamps.some((l) => l.flash > 0.5)) h.stay = Math.max(h.stay, h.age + 2.5); const go = h.age > h.stay; h.up = damp(h.up, go ? 0 : 1, go ? 4 : 3, dt); if (go && h.up < 0.03) { h.stay = 0; h.wait = 7 + rnd() * 12; fx.ripple(h.x, h.z, 0.5, 0.1, 0.9, 1.6); } }
        if (h.up < 0.03 || count[0] >= SEALS) continue; const i = count[0]++, o = herd[0], y = lerp(-1.9, -0.50, ease(h.up)) + 0.03 * Math.sin(t * 1.9 + h.ph); Q.setFromAxisAngle(Y, h.turn + Math.sin(t * 0.55 + h.ph) * 0.5); Q2.setFromAxisAngle(Z, 1.12);
        o.setMatrixAt(i, M4.compose(P.set(h.x, y * 0.95 * h.size + 0.25, h.z), Q.multiply(Q2), S.setScalar(0.95 * h.size))); o.geometry.attributes.aInst.setXY(i, -0.95, Math.sin(t * 0.8 + h.ph) * 0.6);
      }
      herd.forEach((o, k) => { o.count = count[k]; o.instanceMatrix.needsUpdate = o.geometry.attributes.aInst.needsUpdate = true; });
    }

    const dust = Array.from({ length: 150 }, () => ({ x: rnd(), y: rnd(), z: rnd(), a: rnd() * TAU, k: rnd() })), tint = [0, 0, 0];
    return {
      arrange,
      move(t, dt) {
        const go = (was, to) => damp(was, to, to < was ? 3.6 : 1.2, dt), ease_ = (u, to) => u.value.set(go(u.value.x, to[0]), go(u.value.y, to[1]), go(u.value.z, to[2]));      // a colour leaves faster than the next one comes: from green to rose through the dark, not through orange
        ease_(U.uAurA, north.a); ease_(U.uAurB, north.b); ease_(U.uAurC, north.c); U.uNorth.value = damp(U.uNorth.value, north.power * (0.78 + 0.36 * night) * (1 - 0.72 * U.uSnow.value) * (1 + 0.10 * Math.sin(t * 0.21)), 1.1, dt); U.uCave.value = damp(U.uCave.value, north.cave * (1 + 0.12 * Math.sin(t * 0.27)), 1.2, dt); north.now = damp(north.now ?? 1, north.speed, 1.0, dt); U.uDance.value += dt * north.now;
        U.uRace.value = damp(U.uRace.value, north.wave, 1.4, dt); iB.setW(3, damp(iB.getW(3), north.crown, 0.9, dt)); iB.needsUpdate = true;
        panes.move(t, dt); storm.move(t, dt); moveSeals(t, dt); const { up } = bay, { motes } = painter.tier;
        for (let i = 0; i < flames.length; i++) { const [x, y, z, loose] = flames[i], f = 0.85 + 0.10 * Math.sin(t * 6.1 + i * 3) * Math.sin(t * 2.3 + i), k = loose ? ease(up * 2 - 0.6) : 1; fx.sprite(x, y, z, loose ? 1.5 : 0.95, WARM, 0.26 * f * k, SOFT); fx.spot(x, z, 4.6, (y < 4.4 ? 0.62 : 0.8) * f * k); }
        for (let i = 0; i < smoke.length; i++) for (let j = 0; j < 6; j++) { const a = (t * 0.055 + j / 6 + i * 0.31) % 1, [x, y, z] = smoke[i], k = ease(a * 8) * (1 - a) ** 1.4; fx.sprite(x + Math.sin(a * 5 + i + t * 0.2) * 0.35 * a + a * 0.5, y + a * 4.6, z, 0.34 + a * 1.3, SMOKE, 0.10 * k, MIST, (i * 0.37 + j * 0.13) % 1); }
        // now and then a star falls
        if ((sky -= dt) < 0) { sky = 14 + rnd() * 26; comet = { x: rnd() * 160 - 60, y: 78 + rnd() * 26, z: -285, dx: (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 0.3), age: 0 }; }
        if (comet) { const c = comet, a = (c.age += dt) / 0.9; if (a >= 1) comet = null; else fx.beam(c.x, c.y, c.z, c.x + c.dx * 62, c.y - 26, c.z, FROST, 0.55 * Math.sin(a * Math.PI), Math.max(0, a * 80 - 22), a * 68, 0.30); }
        // what comes up breaks through the ice: splinters fly, snow dust hangs in the air for a moment
        for (const q of bay.things) { const deep = sink(q); if (deep > 3.4) q.broke = false; else if (!q.broke && deep < 2.3) { q.broke = true; if (up < 1) { for (let i = 0; i < 26; i++) { const a = rnd() * TAU, v = 1.0 + rnd() * 2.6; fx.spark(q.x + Math.cos(a) * 1.3 * q.size, 0.15, q.z + Math.sin(a) * 1.3 * q.size, Math.cos(a) * v, 2.4 + rnd() * 4.2, Math.sin(a) * v, 0.5 + rnd() * 0.6, 0.022 + rnd() ** 2 * 0.055, FROST, 9); } puffs.push({ x: q.x, z: q.z, size: q.size, age: 0, ph: rnd() }); } } }
        for (let i = puffs.length - 1; i >= 0; i--) { const q = puffs[i], a = (q.age += dt) / 1.3; if (a > 1) { puffs.splice(i, 1); continue; } for (let j = 0; j < 5; j++) { const b = j * 1.257 + q.ph * 6; fx.sprite(q.x + Math.cos(b) * (1.0 + a * 1.1) * q.size, 0.35 + a * 0.7, q.z + Math.sin(b) * (1.0 + a * 1.1) * q.size, (0.7 + a * 1.1) * q.size, SMOKE, 0.16 * ease(a * 6) * (1 - a) ** 1.5, MIST, (q.ph + j * 0.17) % 1); } }
        // diamond dust: tiny crystals sink through the air and flash
        const c = U.uAurA.value; tint[0] = 0.6 + c.x * 0.4; tint[1] = 0.7 + c.y * 0.3; tint[2] = 0.9; const p = bay.lay.plan.map; for (let i = 0, n = dust.length * Math.min(1, motes * 0.7); i < n; i++) { const d = dust[i], y = (d.y * 13 - t * (0.10 + 0.14 * d.k)) % 13, tw = Math.max(0, Math.sin(t * (0.8 + d.k * 1.6) + d.a)) ** 12; if (tw > 0.02) fx.sprite(lerp(p[0] * 0.6, (p[0] + p[2]) * 0.6, d.x) + Math.sin(t * 0.2 + d.a) * 0.6, (y + 13) % 13 + 0.3, lerp(-30, 14, d.z), 0.10 + 0.05 * d.k, tint, 0.9 * tw, MOTE); }
      },
      dispose() { panes.dispose?.(); storm.dispose(); },
    };
  },

  /** All lamps burn. */
  reward({ THREE, U }, place, hear) {
    const { fx, bay } = place, ear = random(77), passed = (at, now, dt) => now >= at && now - dt < at; let t = -1, full = false, bears = false, awake = 0, calls = []; const hub = { x: 0, z: 0 };
    /** The colours that the lamps send up: their own dyes; plain ones leave the green and violet of the night. */
    function answer() {
      const dyes = bay.lamps.map((l) => l.value).filter(Boolean), pick = (i, d) => (dyes.length ? CAST[dyes[i % dyes.length]].map((x) => x * 1.05) : d); const { north } = bay; north.a = dyes.length === 1 ? north.a : pick(0, north.a); north.b = pick(1, north.b); north.c = [1.0, 0.30, 0.62];
    }
    return {
      prepare() {},
      begin(all, level) { t = 0; full = all; bears = all && level?.mood === 'tide'; hub.x = bay.last.x; hub.z = bay.last.z; calls = bay.lamps.map((l, i) => ({ l, at: 0.35 + i * (all ? 0.55 : 0.22) })); answer(); },
      stop() { t = -1; calls = []; bears = false; bay.north?.calm(); bay.storm?.rest(); },
      get time() { return t; },
      update(now, dt, calm) {
        const { north } = bay; awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake;
        if (t < 0) { U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : bay.woke.play, calm ? 1.2 : 3.5, dt); if (calm && north) { north.power = 1.25; north.cave = 1.35; } return; }
        t += dt; if (passed(0.05, t, dt)) hear.loops?.({ music: 0.6, hum: 0.10 }, 2.5); if (passed(full ? 12 : 6, t, dt)) hear.loops?.({ music: 0.40, harbour: 0.35 }, 4); U.uWin.value = windows(bay, t); 
        for (let i = 0; i < (full ? 15 : 8); i++) if (passed(0.55 + (full ? 3.2 : 1.9) * (i / 14) ** 0.85, t, dt)) hear.play('window', { volume: 0.18 + 0.10 * ear(), rate: NOTES[i % NOTES.length] * (i > 7 ? 2 : 1), pan: -0.35 + 0.8 * ear() * (i / 14) });
        for (const c of calls) if (passed(c.at, t, dt)) hear.play('pillar', { volume: full ? 0.42 : 0.30, rate: NOTES[c.l.n * 2 % NOTES.length], pan: hear.pan(c.l.x, c.l.y, c.l.z) });
        if (passed(full ? 2.0 : 0.9, t, dt)) hear.play('aurora', { volume: full ? 0.6 : 0.34, rate: full ? 1 : 1.12 }); if (full && passed(7.4, t, dt)) hear.play('swell', { volume: 0.5 }); if (passed(full ? 5.2 : 3.4, t, dt)) hear.play('seal', { volume: 0.22, pan: 0.3 });
        // the storm holds its breath while the lights answer. After the last puzzle of the night tide it is over for good: the flakes stop in the air, turn to light, fly up, and the Great Bear walks across the sky with her cub
        if (bay.storm?.on) { const w = bay.storm.want; w.hush = bears ? ease((t - 0.7) / 1.2) : ease((t - 0.2) / 0.9) * (1 - ease((t - 6.5) / 3)); if (bears) { if (passed(0.8, t, dt)) hear.play('hush', { volume: 0.5 }); if (passed(5.8, t, dt)) hear.play('great-bear', { volume: 0.55 }); w.form = clamp((t - 2.0) / 4.6); w.walk = 1 - ease((t - 13.5) / 2.5); w.x = -46 + 46 * ease((t - 3.5) / 11.5); w.bow = ease((t - 15.2) / 1.6) * (0.75 + 0.25 * Math.sin(t * 0.35)); } }
        // the lights answer: they flare up, then in the long finish they dance for as long as anybody looks
        const flare = Math.exp(-Math.max(0, t - 1.3) * 0.7); north.power = full ? lerp(1, 2.0, ease((t - 1.0) / 2.4)) - 0.45 * ease((t - 10) / 6) : 1.45 + 0.75 * flare * ease(t / 0.8); north.speed = full ? lerp(1, 11, ease((t - 1.6) / 2)) - 6 * ease((t - 10) / 6) : 2.2 + 6 * flare; north.cave = 1.4 + (full ? 1.3 : 0.7) * ease((t - 0.6) / 1.5) + 0.4 * Math.sin(t * 1.7) * flare; north.wave = full ? ease((t - 2.2) / 2) - 0.55 * ease((t - 12) / 6) : 0.55 * flare; north.crown = full ? 0.95 * ease((t - 3.2) / 3) - 0.5 * ease((t - 11) / 6) : 0;
        { const last = full ? 4 : 1, n = Math.min(last - 1, Math.floor(Math.max(0, t - 0.5) / 2.3)), a = t - 0.5 - n * 2.3; U.uRun.value.set(hub.x, hub.z, a * 26, a > 0 && a < 2.6 ? (full ? 1.5 : 1.1) * ease(a / 0.2) * (1 - ease((a - 1.4) / 1.2)) : 0); }
        // in the long finish the sky goes through all it has: the colours of the lamps, then green and rose, at last green and violet with a rose hem
        if (full && passed(5.4, t, dt)) { north.a = [0.06, 0.92, 0.40]; north.b = [1.0, 0.07, 0.30]; } if (full && passed(8.6, t, dt)) { north.a = [0.05, 0.86, 0.50]; north.b = [0.56, 0.13, 1.0]; }
        for (const c of calls) { // pillars of light
          const a = t - c.at; if (a < 0) continue; const { l } = c, up = 44 * ease(a / 1.1) ** 1.5, k = ease(a / 0.35) * (full ? 0.75 + 0.25 * Math.exp(-a * 0.4) : 0.42 + 0.58 * Math.exp(-a * 0.55)) * (0.92 + 0.08 * Math.sin(t * 2.3 + l.n * 2)), y = l.y + 0.8 * l.size;
          fx.beam(l.x, y, l.z, l.x, y + 44, l.z, l.value ? l.tint : GOLD, 0.40 * k, 0, up, 1.0); fx.beam(l.x, y, l.z, l.x, y + 44, l.z, l.value ? l.tint : GOLD, 0.14 * k, 0, up, 3.2);
          for (let i = 0; i < 9; i++) { const h = Math.abs(Math.sin((i + 1) * 78.233 + l.n * 12.9) * 43758.5453 % 1), u = (h * 26 + t * (1.2 + 2.2 * h)) % 26; if (u < up) fx.sprite(l.x + Math.sin(i * 5.1 + t * 0.4) * 0.35, y + u, l.z + Math.cos(i * 3.7) * 0.3, 0.16, FROST, 1.4 * k * (1 - u / 26) * Math.max(0, Math.sin(t * 5 + i * 2)) ** 3, MOTE); }
        }
      },
    };
  },
};

/** Vertex shader of the seals. aInst.x: how high the head is lifted, aInst.y: which way it looks (-1..1). */
const SEAL = /* glsl */`
  { float x0 = p.x, chest = smoothstep(-.15, .95, x0), head = smoothstep(.52, .92, x0), tail = smoothstep(-.70, -1.25, x0), at = float(gl_InstanceID) * 1.7;
    p.yz *= 1. + .022 * sin(uTime * 1.5 + at) * smoothstep(1.0, .1, abs(x0 + .1)); p.y += tail * (.05 + .10 * max(0., sin(uTime * .9 + at) * sin(uTime * 2.7 + at) - .25));
    float a = aInst.y * .85 * head, ca = cos(a), sa = sin(a); p.xz = vec2(.55, 0.) + mat2(ca, -sa, sa, ca) * (p.xz - vec2(.55, 0.)); n.xz = mat2(ca, -sa, sa, ca) * n.xz;
    a = aInst.x * .80 * chest; ca = cos(a); sa = sin(a); p.xy = vec2(-.05, .2) + mat2(ca, sa, -sa, ca) * (p.xy - vec2(-.05, .2)); n.xy = mat2(ca, sa, -sa, ca) * n.xy; }
  `;
