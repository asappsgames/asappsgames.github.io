// Bay 9, the festival of lights: for one night all eight worlds have come to one harbour. The snowy huts lie beside the lotus tower, a barge has brought a piece of the ember isle, a scallop as high as a house is the stage, sky ships
// hang over it, and behind everything the great wheel turns. The floats of a procession wait on the water: animals of paper, dark at first. Every solved puzzle lights one more, and after the last one they all pass by.
// No piece is new here, but for the first time all of them stand in one puzzle: panes, crystals, whirls, shells, gates, ropes, rafts and turning gardens. The small guests of all chapters watch, each as near as its trust allows.
// At night there is no moon. A dark disc hangs in the sky with a cool ring round it, like a lamp that waits; what comes of it is told in festival-night.js.
import { PLANS } from './plan.js';
import { makePanes } from './colour.js';
import { festivalNight } from './festival-night.js';
import { festivalShaders } from './festival-shaders.js';
import { FLARE, MOTE, SOFT } from './fx.js';
import { stageOf } from './friends.js';
import { makeGates } from './gates.js';
import { makeLenses } from './lens.js';
import { makePairLook } from './pair-look.js';
import { makeChorus } from './parade.js';
import { makeRaftLook } from './raft-look.js';
import { shaders } from './shaders.js';
import { makeShells } from './shells.js';
import { TAU, clamp, damp, ease, lerp, lin, random, windows } from './tools.js';

const GOLD = lin('#ffd48a'), WARM = lin('#ffab4d'), HUES = [lin('#ffcf7a'), lin('#ff7a5c'), lin('#6fe6d2'), lin('#ffe9c0'), lin('#ff9ab0')], CHIME = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];
/** The floats in the order in which they are lit; the last four are the dragon. */
const FIGURES = ['whale', 'bear', 'lotus', 'phoenix', 'balloon', 'turtle', 'snail', 'clock', 'lotus', 'whale', 'phoenix', 'bear', 'turtle', 'balloon', 'clock', 'snail', 'tail', 'body', 'body', 'head'], FLOATS = FIGURES.length, DRAGON = 16;
export const GUESTS = ['harbour', 'sound', 'lagoon', 'isle', 'sky', 'deep', 'harbour-night', 'sound-night', 'lagoon-night', 'isle-night', 'sky-night', 'deep-night', 'grotto', 'grotto-night', 'garden', 'garden-night'];

export default {
  dry: ['mirror_pinion', 'airship', 'fig_balloon', 'mooring', 'raft_stand', 'pulley', 'whirl_ring', 'whirl_left', 'shell_foot', 'shell_fork', 'plate_hub', 'plate_stand', 'wheel_big'],          // what phones do not see again in the water: small things, and the great wheel, whose lights do it
  id: 'festival', plan: PLANS.festival, file: 'festival.bin', split: true, air: 'dusk', music: 'music-sky', moonlight: [-0.42, 0.60, -0.68],
  look: { // the blue hour, from the last red on the horizon to the first deep night
    nights: [{ haze: [.190, .062, .094], mid: [.058, .034, .140], top: [.012, .016, .100] }, { haze: [.112, .044, .106], mid: [.032, .028, .120], top: [.008, .011, .078] }, { haze: [.044, .036, .100], mid: [.016, .020, .092], top: [.006, .008, .058] }],
    moon: [.86, .94, .98], beam: lin('#ffc27a'), gold: GOLD, warm: WARM, asleep: [0.30, 0.86, 0.84], halves: [lin('#ff9f7a'), lin('#ffbd5c'), lin('#ffd9a8')], lamps: [lin('#ffb866'), lin('#ff9a5c'), lin('#ffc070'), lin('#ffae80')],
    spectrum: [[1, 0.25, 0.2], [1, 0.65, 0.15], [0.4, 1, 0.45], [0.2, 0.7, 1], [0.7, 0.35, 1]],
  },
  moods: { tide: { nights: [{ haze: [.020, .034, .070], mid: [.009, .015, .050], top: [.003, .005, .024] }, { haze: [.014, .030, .062], mid: [.007, .014, .044], top: [.003, .005, .022] }, { haze: [.012, .026, .056], mid: [.006, .012, .040], top: [.002, .004, .020] }] } },
  lights: {},
  shaders(look) { return festivalShaders(look, shaders(look)); },
  /** Low hills on both sides, open sea in the middle. */
  hills(THREE, keep) {
    const pos = [], k = [], idx = [], r = random(29); for (const [z, h, l] of [[-310, 18, 1], [-200, 9, 0.4]]) { const n = 110, w = -z * 2.3, o = pos.length / 3, ph = [r() * 9, r() * 9]; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, a = u * 1.5, gap = 0.10 + 0.90 * ease(Math.abs(a) * 2.4 - 0.2), y = h * gap * (0.60 + 0.28 * Math.sin(a * 8 + ph[0]) + 0.14 * Math.sin(a * 19 + ph[1]) + 0.03 * Math.sin(a * 80)); pos.push(u * w, -2, z, u * w, Math.max(y, -1), z); k.push(l, l); if (i < n) idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3); } }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx); return g;
  },

  things(api, hear) {
    const { THREE, fx, bay, cam, painter, prop, materials: { wood } } = api, { U } = painter; U.uMoonLit = { value: 1 };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), rnd = random(5), big = prop('wheel_big', wood, 1), ship = prop('airship', wood, 4), silk = prop('fig_balloon', wood, 4);
    const pieces = [makePanes(api, hear), makeLenses(api, hear), makeShells(api, hear), makeGates(api, hear), makeRaftLook(api), makePairLook(api)], floats = makeChorus(api, FIGURES.map((f) => ['floatbase', 'fig_' + f]), true), crowd = makeChorus(api, GUESTS.map((g) => ['guest_' + g]), false);
    let night = false, spots = [], seats = [], hops = GUESTS.map(() => 0);
    const own = bay.own = { lit: FIGURES.map(() => 0), want: 0, flash: FIGURES.map(() => 0), pass: 0, strings: 0, joy: 0, moon: 1, spin: 0.05, angle: 0, film: null, dim: 0, way: 100, join: 0 };           // want: how many floats burn. dim: 1 the feast holds its breath. way, join: metres of the whole way, and to the corner where the animals join it. pass: seconds since the procession has set off (0: it waits). moon: 1 lit, 0 dark
    /** A place s metres along a way: [x, z]. Round corners: the middle of three places. */
    const point = (route, s) => { let l = s; for (let i = 0; i < route.length - 1; i++) { const [a, b] = route[i], [c, d] = route[i + 1], n = Math.hypot(c - a, d - b); if (l <= n || i === route.length - 2) return [lerp(a, c, l / n), lerp(b, d, l / n)]; l -= n; } return route[0]; }, long = (route) => route.reduce((n, [x, z], i) => n + (i ? Math.hypot(x - route[i - 1][0], z - route[i - 1][1]) : 0), 0);
    /** The way of float i: the dragon lies on the way of the procession from the start, the animals wait in rows and join it one after the other, each from its own place. The way begins again where it ends, both far outside. */
    const RANK = FIGURES.map((_, i) => (i < DRAGON ? (i * 7 + 2) % DRAGON : -1)), spot = (rows, k) => { for (const [x0, z, x1, n] of rows) { if (k < n) return [lerp(x0, x1, n > 1 ? k / (n - 1) : 0.5), z + 0.5 * Math.sin(k * 2.3), -0.95 + 0.16 * Math.sin(k * 1.7 + z)]; k -= n; } return [0, -60, 0]; };
    const walk = (i, gone) => {
      const { route, rows, march: { from, head, gap, dragon } } = bay.lay.plan, k = RANK[i], s = gone + head - (k < 0 ? (FLOATS - 1 - i) * dragon : 3 * dragon + gap * (k + 1.3)), L = own.way, first = own.join, home = k < 0 ? null : spot(rows, k), [jx, jz] = route[from], far = home ? Math.hypot(home[0] - jx, home[1] - jz) : 0;
      if (home && s <= -far) return home; const at = (q) => { if (q < 0 && home) { const u = Math.min(1, -q / far); return [lerp(jx, home[0], u), lerp(jz, home[1], u)]; } const w = first + q; return point(route, w - L * Math.floor(w / L)); };
      const a = at(s - 2.2), b = at(s), c = at(s + 2.2), dx = c[0] - a[0], dz = c[1] - a[1], turn = Math.atan2(-dz, dx), k0 = home && s < 0 ? ease((s + far) / 3) : 1; let d = turn - (home ? home[2] : turn); d -= TAU * Math.round(d / TAU); return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, k0 < 1 ? home[2] + d * k0 : turn];
    };
    return {
      floats: () => spots, seats: () => seats, dry: [crowd.mesh].filter(Boolean),
      arrange(bay_, level) {
        const { plan } = bay.lay; night = level.mood === 'tide'; for (const p of pieces) p.arrange(level); big.count = 1; ship.count = plan.airships.length; silk.count = plan.balloons.length; U.uHeart.value.set(plan.still.find((s) => s[0] === 'shellstage')[1], 0, -50); own.way = long(plan.route); own.join = long(plan.route.slice(0, plan.march.from + 1)); spots = FIGURES.map((f, i) => [...walk(i, 0), 0.5]);
        // the guests: on the floor of the stage, on the bow of a float, or on the landing stages in the corners, as near as they trust us
        const near = bay.extras.filter((e) => e.model === 'near').flatMap((e) => [[-1.1, -0.6], [0.1, 0.5], [1.2, -0.7], [-0.3, -1.1], [1.0, 0.8]].map(([a, b]) => [e.x + a * e.size, 1.0 * e.size, e.z + b * e.size])); let n = 0; seats = GUESTS.map((g, i) => { const stage = stageOf(bay.trusts?.[g] | 0), [, x, z, , k = 1] = plan.still.find((s) => s[0] === 'shellstage'); if (stage > 2 && n < near.length) { const [a, b, c] = near[n++]; return { x: a, y: b, z: c, size: 1.05 }; } if (stage > 1 && spots[i]) return { float: i, size: 1.0 }; const a = (i / (GUESTS.length - 1) - 0.5) * 2.3; return { x: x + Math.sin(a) * 5.5 * k, y: 1.0 * k, z: z + (Math.cos(a) * 2.6 - (i % 2) * 1.1) * k, size: 2.1 }; });
      },
      move(t, dt) {
        for (const p of pieces) p.move(t, dt); const { plan } = bay.lay, up = ease(clamp(bay.up * 2 - 1)), [hx, hy, hz, R] = plan.wheel, s = U.uMoonLit; s.value = damp(s.value, !night ? 1 : own.film === null ? 0 : own.moon, 6, dt); own.angle += own.spin * dt;
        big.setMatrixAt(0, M.compose(P.set(hx, hy, hz), Q.setFromAxisAngle(Z, own.angle), S.set(R, R, 13))); big.instanceMatrix.needsUpdate = true; big.geometry.attributes.aInst.setXY(0, 0.05, 2); big.geometry.attributes.aInst.needsUpdate = true; for (let i = 0; i < 28; i++) { const b = own.angle + i * TAU / 28; fx.sprite(hx + Math.cos(b) * R * 0.99, hy + Math.sin(b) * R * 0.99, hz + 1.5, 1.4, HUES[i % 5], 1.7, MOTE); } fx.sprite(hx, hy, hz + 2, R * 2.1, WARM, 0.10, SOFT);
        plan.airships.forEach(([x, y, z, turn, k], i) => { ship.setMatrixAt(i, M.compose(P.set(x + 1.6 * Math.sin(t * 0.07 + i * 2), y + 0.5 * Math.sin(t * 0.4 + i), z), Q.setFromAxisAngle(Y, turn + 0.08 * Math.sin(t * 0.11 + i)), S.setScalar(k * 1.5))); fx.sprite(P.x, P.y - 0.9 * k, P.z, 1.8 * k, WARM, 0.6, SOFT); }); ship.instanceMatrix.needsUpdate = true;
        plan.balloons.forEach(([x, y, z, k], i) => { const a = 0.9 + 0.1 * Math.sin(t * 2.3 + i * 2) * Math.sin(t * 0.9 + i); silk.setMatrixAt(i, M.compose(P.set(x + 1.2 * Math.sin(t * 0.06 + i * 2.6), y + 0.7 * Math.sin(t * 0.23 + i), z), Q.setFromAxisAngle(Y, i + 0.1 * Math.sin(t * 0.1)), S.setScalar(k))); silk.geometry.attributes.aInst.setXY(i, 0, 0); fx.sprite(P.x, P.y + 2.2 * k, z + 1, 3.6 * k, WARM, 0.20 * a, SOFT); fx.sprite(P.x, P.y + 0.95 * k, z + 0.6 * k, 0.8 * k, GOLD, 0.9 * a, MOTE); }); silk.instanceMatrix.needsUpdate = silk.geometry.attributes.aInst.needsUpdate = true;
        // the procession
        const { size: big_, speed } = plan.march, gone = own.pass > 0 ? speed * (own.pass < 3 ? own.pass * own.pass / 6 : own.pass - 1.5) : 0; FIGURES.forEach((f, i) => {
          const [x, z, turn] = walk(i, gone), lit = i < own.want ? 1 : 0; own.lit[i] = damp(own.lit[i], lit, 2.2, dt); own.flash[i] = damp(own.flash[i], 0, 1.5, dt); const k = own.lit[i] * (1 + 1.6 * own.flash[i]) * (1 - 0.86 * own.dim), size = i >= DRAGON ? 0.84 * (big_ > 0.8 ? 1.1 : 1) : big_, y = 0.62 * size + 0.06 * Math.sin(t * 0.9 + i * 1.7);
          floats.put(i, x, y, z, turn, size, k, 0, 0.022 * Math.sin(t * 0.8 + i)); const p = spots[i]; p[0] = x; p[1] = z; p[2] = turn; p[3] = y; if (k > 0.02) { fx.sprite(x, y + 1.7 * size, z, 5.2 * size, WARM, 0.12 * k, SOFT); fx.spot(x, z, 5.5, 0.36 * k); } });
        // the guests
        GUESTS.forEach((g, i) => { const p = seats[i]; hops[i] = Math.max(0, hops[i] - dt * 1.6); if (own.joy > 0.2 && rnd() < dt * own.joy * 0.9) hops[i] = 1; const h = 0.45 * Math.sin(Math.PI * clamp(1 - hops[i])) * (hops[i] > 0 ? 1 : 0), q = p.float !== undefined ? spots[p.float] : null, bow = q ? 2.0 * plan.march.size : 0, x = q ? q[0] + Math.cos(q[2]) * bow : p.x, z = q ? q[1] - Math.sin(q[2]) * bow : p.z, y = q ? q[3] : p.y; crowd.put(i, x, y + h, z, Math.atan2(cam.position.x * 0.4 - x, cam.position.z * 0.4 - z) + 0.12 * Math.sin(t * 0.5 + i), p.size, own.joy * 0.3); });
        // ropes with lanterns between the towers: they wake with the puzzles of the night
        let n = 0; for (const [x0, y0, z0, x1, y1, z1, sag, many] of plan.strings) for (let i = 0; i < many; i++, n++) { const u = (i + 0.5) / many, x = lerp(x0, x1, u), y = lerp(y0, y1, u) - 4 * sag * u * (1 - u) + 0.08 * Math.sin(t * 1.3 + n), z = lerp(z0, z1, u), k = clamp(own.strings - n + 1) * (0.9 + 0.1 * Math.sin(t * 5 + n * 2)); fx.sprite(x, y, z, 0.62, HUES[n % 5], 0.35 + 2.1 * k, MOTE); if (k > 0.05) fx.sprite(x, y, z, 2.6, HUES[n % 5], 0.16 * k, SOFT); }
      },
      dispose() { U.uMoonLit.value = 1; for (const p of pieces) p.dispose?.(); },
    };
  },

  reward({ U }, place, hear) {
    const { bay, fx } = place, own = bay.own, ear = random(31), passed = (at, t, dt) => t >= at && t - dt < at, film = festivalNight(place, hear); let t = -1, full = false, tide = false, awake = 0, number = 0;
    /** A rocket bursts over the bay. */
    const burst = (x, y, z, c, n = 60, v = 8) => { for (let i = 0; i < n; i++) { const u = ear() * 2 - 1, a = ear() * TAU, r = Math.sqrt(1 - u * u), w = v * (0.85 + 0.3 * ear()); fx.spark(x, y, z, r * Math.cos(a) * w, u * w, r * Math.sin(a) * w, 1.3 + ear() * 0.9, 0.42, c, 2.2, 1.2); } fx.sprite(x, y, z, 16, c, 0.5, SOFT); };
    const rockets = (from, to, every) => { for (let at = from, i = 0; at < to; at += every, i++) { const { lay } = bay, wide = lay.kind === 'wide', x = (wide ? 44 : 20) * (((i * 0.618) % 1) - 0.5), y = 17 + 8 * ((i * 0.381) % 1), z = -48 - 12 * ((i * 0.27) % 1); if (passed(at, t, last)) { burst(x, y, z, HUES[i % 5]); hear.play('window', { volume: 0.22, rate: 0.5, pan: hear.pan(x, y, z) }); hear.play('glass', { volume: 0.10, rate: 1.4 + 0.3 * ear(), pan: hear.pan(x, y, z) }); } } }; let last = 0;
    return {
      get long() { return tide ? film.LONG : 24; }, short: 3.6, prepare() {}, get time() { return t; },
      begin(all, level) { t = 0; full = all; tide = level?.mood === 'tide'; number = +(/\d+/.exec(level?.id || '')?.[0] || 0); if (full && tide) film.begin(); },
      stop() { t = -1; Object.assign(own, { pass: 0, joy: 0, spin: 0.05, film: null, dim: 0 }); film.stop(); if (bay.sky0) bay.sky = { ...bay.sky0 }; },
      /** The films move the eye themselves (or cut, for people who do not like things to move). By day: down to the water, where the procession passes, and back again. */
      eye(pose) { return !full || t < 0 ? pose : tide ? film.eye(t, pose) : film.mixed(pose, film.near(pose, t - 5), place.still < 1 ? +(t > 3.5 && t < 21) : ease((t - 1.6) / 4.2) * (1 - ease((t - 19) / 4.5))); },
      update(now, dt, calm) {
        const [day = 0, dark = 0] = bay.solved || []; own.strings = calm || t >= 0 ? Math.max(own.strings, dark * 2) : dark * 2; if (t < 0) { own.want = day; own.strings = dark * 2; }
        awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake; if (t < 0) { U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : Math.max(0.52, bay.woke.play), calm ? 1.2 : 3.5, dt); own.joy = damp(own.joy, 0, 1, dt); return; }
        t += dt; last = dt; if (full && tide) { film.update(t, dt); return; } U.uWin.value = Math.max(0.52, windows(bay, t)); own.joy = damp(own.joy, t > 0.4 ? 1 : 0, 2, dt); if (passed(0.05, t, dt)) hear.loops({ music: 0.6, hum: 0.10 }, 2.5); if (passed(full ? 18 : 6, t, dt)) hear.loops({ music: 0.40, harbour: 0.35 }, 4);
        for (let i = 0; i < (full ? 15 : 8); i++) if (passed(0.5 + (full ? 3.2 : 1.9) * (i / 14) ** 0.85, t, dt)) hear.play('window', { volume: 0.18 + 0.10 * ear(), rate: CHIME[i % 6] * (i > 7 ? 1.5 : 1), pan: -0.35 + 0.8 * ear() * (i / 14) }); if (passed(0.9, t, dt)) hear.play('swell', { volume: full ? 0.55 : 0.32, rate: full ? 1 : 1.12 });
        // one more float is lit
        const n = tide ? -1 : number - 1; if (n >= 0 && passed(0.7, t, dt)) { own.want = Math.max(own.want, n + 1); own.flash[n] = 1; const s = place.extra.floats()[n]; if (s) { fx.ripple(s[0], s[1], 0.8, 2, 3, 3); for (let i = 0; i < 30; i++) { const a = ear() * TAU; fx.spark(s[0], 2, s[1], Math.cos(a) * 1.5, 2 + ear() * 3, Math.sin(a) * 1.5, 1 + ear(), 0.12, GOLD, 2); } } hear.play('open', { volume: 0.32, rate: 1.2 }); }
        if (!full) { rockets(1.2, 3.2, 0.75); return; }
        own.want = Math.max(own.want, Math.floor(clamp((t - 0.6) / 3) * FLOATS)); own.pass = Math.max(0, t - 4.3); own.spin = damp(own.spin, 0.12, 0.6, dt); rockets(4.6, 21, 0.9); if (passed(4.3, t, dt)) { hear.play('horn', { volume: 0.4 }); hear.play('push', { volume: 0.5, rate: 0.7 }); }
      },
    };
  },
};
