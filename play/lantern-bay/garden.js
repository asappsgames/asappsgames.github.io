// Bay 8, the wheel garden: water wheels, clocks, hedges cut like snails and roses that climb, all in the last sun, which stands exactly behind a wheel as high as the tower. Its spokes throw turning beams over everything.
// New here are round gardens that turn by a quarter with all that stands on them (islands.js, garden-hand.js, island-look.js). When all lamps burn, every wheel runs, fountains rise, petals fly. After the last puzzle the great
// wheel stops, turns back, and lifts the sun out of the sea once more: one hour longer.
import { PLANS } from './plan.js';
import { MARKS } from './garden-marks.js';
import { gardenShaders } from './garden-shaders.js';
import { shaders } from './shaders.js';
import { makePanes } from './colour.js';
import { FLARE, MIST, MOTE, SOFT } from './fx.js';
import { TAU, clamp, damp, ease, lerp, lin, random, windows } from './tools.js';

const GLOW = lin('#d8ff9a'), GOLD = lin('#ffd894'), WARM = lin('#ffb35a'), SUN = lin('#ffa84e'), WATER = [0.80, 0.86, 0.74], PETAL = [lin('#ffc2cf'), lin('#fff0e0'), lin('#ff9fb4')], CHIME = [1, 5 / 4, 3 / 2, 2, 5 / 2, 3], MOST = 14, LANTERNS = 28;

export default {
  id: 'garden', plan: PLANS.garden, file: 'garden.bin', split: true, air: 'dusk', music: 'music-lagoon', moonlight: [-0.20, 0.46, -0.86],
  look: { // the sun goes down from the first puzzle to the last: gold, then amber, then rose; above it always rose and violet
    nights: [{ haze: [.250, .136, .054], mid: [.150, .078, .092], top: [.040, .036, .120] }, { haze: [.205, .098, .060], mid: [.110, .054, .100], top: [.026, .027, .100] }, { haze: [.158, .060, .088], mid: [.056, .042, .104], top: [.012, .019, .070] }],
    moon: [1.0, .60, .24], moonlit: [.80, .76, 1.0], beam: lin('#ffc978'), gold: GOLD, warm: WARM, asleep: [0.52, 0.86, 0.62], halves: [lin('#ffc08a'), lin('#ffdc94'), lin('#ffe9bd')], lamps: [lin('#ffc988'), lin('#ffbe74'), lin('#ffd093'), lin('#ffc57e')],
    spectrum: [[1, 0.35, 0.25], [1, 0.75, 0.2], [0.45, 1, 0.45], [0.25, 0.75, 1], [0.75, 0.4, 1]],
  },
  /** Night tide: the sun is gone, the moon has taken its place behind the wheel. Fireflies wake; the later it is, the more of them move together. */
  moods: { tide: { nights: [{ haze: [.088, .058, .098], mid: [.030, .040, .086], top: [.010, .015, .056] }, { haze: [.050, .048, .104], mid: [.019, .031, .080], top: [.008, .011, .048] }, { haze: [.034, .046, .092], mid: [.013, .029, .068], top: [.006, .010, .040] }, { haze: [.080, .056, .086], mid: [.028, .034, .076], top: [.010, .012, .050] }] } },
  lights: { punt: [1.22, 1.02, 0, 0.9] },
  shaders(look) { return gardenShaders(look, shaders(look)); },
  /** Two rows of soft hills, open where the sun goes down. */
  hills(THREE, keep) {
    const pos = [], k = [], idx = [], r = random(18); for (const [z, h, l] of [[-310, 17, 1], [-190, 10, 0.4]]) { const n = 100, w = -z * 2.3, o = pos.length / 3, ph = [r() * 9, r() * 9]; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, a = u * 1.5, gap = 0.12 + 0.88 * ease(Math.abs(a + 0.04) * 2.6 - 0.16), y = h * gap * (0.62 + 0.26 * Math.sin(a * 7 + ph[0]) + 0.14 * Math.sin(a * 17 + ph[1]) + 0.03 * Math.sin(a * 90)); pos.push(u * w, -2, z, u * w, Math.max(y, -1), z); k.push(l, l); if (i < n) idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3); } }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx); return g;
  },

  things(api, hear) {
    const { THREE, fx, bay, cam, painter, prop, models, materials: { wood } } = api, { U } = painter; U.uSpoke = { value: new THREE.Vector4(0, 1, 0, 1) }; U.uHub = { value: new THREE.Vector4(0, 14, -60, 13) };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), wheel = prop('wheel', wood, MOST), big = prop('wheel_big', wood, 1), panes = models.pane_glass ? makePanes(api, hear) : null, rnd = random(5);
    let night = false, late = 0, wheels = [], dials = [], jets = [], drift = [], swim = [], hub = [0, 14, -60, 13], creak = 6;
    const own = bay.own = { run: 1, spin: 0.055, angle: 0, lift: 0, height: 0, petals: 0, lamps: 0, sunset: 0, cogs: 0, known: 0 };                // run: how fast the small wheels turn. spin: the great one, radians a second. lift: 0..1 how far it has carried the sun. height: of the fountains
    const world = ([a, b, c, r = 1], x, z, turn, k) => [x + (a * Math.cos(turn) + c * Math.sin(turn)) * k, b * k, z + (c * Math.cos(turn) - a * Math.sin(turn)) * k, r * k];
    return {
      arrange(bay_, level) {
        panes?.arrange(); const { plan } = bay.lay; night = level.mood === 'tide'; late = night ? clamp(((+(/\d+$/.exec(level.id)?.[0] ?? 30)) - 20) / 20) : 0; hub = plan.wheel; U.uHub.value.set(...hub); wheels = []; dials = plan.still.flatMap(([model, x, z, turn, k = 1]) => (MARKS[model]?.dial || []).map((m) => world(m, x, z, turn, k))); const hang = (model, x, z, turn, k = 1, s = null) => { for (const m of MARKS[model]?.wheel || []) if (wheels.length < MOST) { const [wx, wy, wz, r] = world(m, x, z, turn, k); wheels.push({ x: wx, y: wy, z: wz, r, turn, s, a: rnd() * TAU, v: 0, way: rnd() < 0.5 ? 1 : -1, wet: model === 'mill' }); } };
        for (const [model, x, z, turn, k = 1] of plan.still) hang(model, x, z, turn, k); for (const e of bay.extras) hang(e.model, e.x, e.z, e.turn, e.size, e); wheel.count = wheels.length; big.count = 1;
        swim = bay.afloat.filter((f) => f.model === 'swan' && f.wait === -1);
        jets = [...plan.fountains.map(([x, z]) => ({ x, z, y: 0.1, high: 5.5 })), ...bay.lay.islands.map((o) => ({ x: o.x, z: o.z, y: 1.3, high: 3.4, isle: true }))]; drift = Array.from({ length: 70 }, (_, i) => ({ u: rnd(), v: rnd(), w: rnd(), c: PETAL[i % 3], s: 0.6 + rnd() * 0.8 }));
      },
      move(t, dt) {
        panes?.move(t, dt); const up = clamp(bay.up * 2 - 1), [hx, hy, hz, R] = hub, s = U.uSpoke.value; own.angle += own.spin * dt; own.sunset = damp(own.sunset, night ? 1 : 0, 0.8, dt);
        // the great wheel, and the sun exactly behind its hub (or on its rim, while it is being lifted)
        big.setMatrixAt(0, M.compose(P.set(hx, hy, hz), Q.setFromAxisAngle(Z, own.angle), S.set(R, R, 13))); big.instanceMatrix.needsUpdate = true; big.geometry.attributes.aInst.setXY(0, 0.05, 2); big.geometry.attributes.aInst.needsUpdate = true;
        const a = lerp(-1.9, 1.35, own.lift), k = ease(own.lift * 5), low = bay.dip ?? 0, sx = hx + k * R * 0.86 * Math.cos(Math.PI - a), sy = hy + low + k * R * 0.86 * Math.sin(a); P.set(sx, sy, hz).sub(cam.position).normalize(); bay.sky.uMoonAt = [P.x, P.y, P.z]; U.uMoonAt.value.copy(P); s.set(own.angle % TAU, damp(s.y, (1 - 0.45 * own.sunset) * (1 + 0.5 * own.lift), 1.5, dt), own.lift, damp(s.w, night ? 0 : lerp(1, 0.72, bay.night) + 0.28 * bay.night * own.lift, 1, dt));
        own.known = damp(own.known, night ? 1 : 0, 0.8, dt); const kept = Math.round(late * LANTERNS); for (let i = 0; i < LANTERNS; i++) if (i < own.lamps || (i < kept && own.known > 0.02)) { const b = own.angle + i * TAU / LANTERNS, x = hx + Math.cos(b) * R * 0.99, y = hy + Math.sin(b) * R * 0.99; const k = i < own.lamps ? 1 : 0.42 * own.known; fx.sprite(x, y, hz + 1.6, 1.3, GOLD, 2.4 * k, MOTE); fx.sprite(x, y, hz + 1.6, 4.2, WARM, 0.30 * k, SOFT); }                      // every puzzle of the night leaves one more lamp on the great wheel
        // the swans swim their round, the young ones between them, and draw rings into the water
        { const [cx, cz, rx, rz] = bay.lay.plan.swans; let b = t * 0.052; swim.forEach((f, i) => { const paddle = 0.02 * Math.sin(t * 2.1 + i), x = cx + rx * Math.cos(b), z = cz + rz * Math.sin(b); f.x = x; f.z = z; f.turn = -Math.atan2(rz * Math.cos(b), -rx * Math.sin(b)) + paddle; if (up === 1 && Math.floor(t * 0.8 + i * 0.37) !== Math.floor((t - dt) * 0.8 + i * 0.37)) fx.ripple(x, z, 0.10 + 0.12 * f.size, 0.3 * f.size, 0.7, 2.6); b -= (0.9 + 0.55 * f.size) / Math.hypot(rx * Math.sin(b), rz * Math.cos(b)); }); }
        // the small wheels: the water turns them, and light that passes close makes them hurry
        wheels.forEach((w, i) => {
          const sunk = w.s ? (w.s.wait >= 0 ? (1 - ease(clamp(bay.up * 1.75 - w.s.wait * 0.75))) * 5.5 : 0) : 0; w.v = damp(w.v, (0.42 + 0.9 * (own.run - 1)) * w.way / Math.sqrt(Math.max(0.6, w.r)), 1.2, dt); w.a += w.v * dt * 1.4; const c = Math.cos(w.turn), n = Math.sin(w.turn);
          wheel.setMatrixAt(i, M.compose(P.set(w.x, w.y - sunk, w.z), Q.setFromAxisAngle(Y, w.turn).multiply(Q2.setFromAxisAngle(Z, w.a)), S.setScalar(w.r))); wheel.geometry.attributes.aInst.setXY(i, 0.04, 2); if (sunk > 1 || up < 0.5) return;
          // drops that fall from the buckets on the side that comes up
          for (let j = 0; j < (w.wet ? 26 : 9); j++) { const u = (t * 0.95 + j * 0.618 + i * 0.3) % 1, b = 0.25 + 0.9 * ((j * 0.381) % 1), x0 = w.way * Math.cos(b) * w.r * 0.92, y0 = Math.sin(b) * w.r * 0.92, fall = 4.6 * u * u * Math.max(0.7, w.r * 0.55), y = w.y + y0 - fall, off = (((j * 0.77) % 1) - 0.5) * 0.36 * w.r; if (y < 0.05) continue; fx.sprite(w.x + c * x0 + n * off, y, w.z - n * x0 + c * off, 0.10 + 0.05 * w.r, WATER, (0.8 + 0.5 * U.uWake.value) * (1 - u * 0.6), MOTE); if (w.wet && j % 5 === 0) fx.sprite(w.x + c * x0, y, w.z - n * x0, 0.9 + u, WATER, 0.05 * (1 - u), MIST, (j * 0.2) % 1); }
          if (w.wet && Math.floor(t * 2.3 + i) !== Math.floor((t - dt) * 2.3 + i)) fx.ripple(w.x + c * w.way * w.r * 0.9, w.z - n * w.way * w.r * 0.9 + 0.4, 0.30, 0.2, 1.1, 1.8);
        }); wheel.instanceMatrix.needsUpdate = wheel.geometry.attributes.aInst.needsUpdate = true; if ((creak -= dt) < 0 && up === 1) { creak = 7 + rnd() * 9; hear.play('ratchet', { volume: 0.05, rate: 0.42 + 0.1 * rnd(), pan: -0.5 }); }
        for (const [x, y, z, r] of dials) { fx.sprite(x, y, z, 1.25 * r, GOLD, 0.34 + 0.16 * U.uWake.value, SOFT); fx.sprite(x, y, z, 2.6 * r, WARM, 0.10 + 0.10 * U.uWake.value, SOFT); }                      // somebody has lit the clock
        // fountains
        if (own.height > 0.02) jets.forEach((j, i) => { const h = j.high * own.height * (0.92 + 0.08 * Math.sin(t * 3 + i)) * (j.isle ? 0.8 : 1), n = Math.round(46 * Math.min(1, painter.tier.motes)); for (let q = 0; q < n; q++) { const o1 = (q * 0.7548776662) % 1, o2 = (q * 0.5698402910) % 1, u = (t * (0.52 + 0.10 * o2) + o1) % 1, b = q * 2.39996, w = 0.04 + u * h * (0.13 + 0.12 * o2), y = j.y + h * (4 * u * (1 - u)) * (0.72 + 0.28 * o2); fx.sprite(j.x + Math.cos(b) * w, y, j.z + Math.sin(b) * w, 0.13 + 0.12 * u, q % 3 ? WATER : GOLD, 1.25 * (1 - 0.6 * u), MOTE); } fx.sprite(j.x, j.y + h * 0.55, j.z, h * 0.75, WATER, 0.05 * own.height, SOFT); fx.spot(j.x, j.z, 5, 0.35 * own.height); if (Math.floor(t * 3 + i * 0.4) !== Math.floor((t - dt) * 3 + i * 0.4)) fx.ripple(j.x + (rnd() - 0.5) * 2, j.z + (rnd() - 0.5) * 2, 0.4, 0.2, 1.4, 1.8); });
        // petals on the wind, a few always, a cloud of them when all lamps burn
        const plan_ = bay.lay.plan, [mx, mz, mw, md] = plan_.map, many = 9 + 61 * own.petals; for (let i = 0; i < Math.min(drift.length, many); i++) { const p = drift[i], u = (p.u + t * 0.016 * p.s) % 1, fall = (p.w + t * 0.035 * p.s) % 1, x = mx + mw * u + 1.4 * Math.sin(t * 0.7 + i), y = 11 * (1 - fall) + 0.3, z = mz + md * (0.25 + 0.7 * p.v) + 1.2 * Math.cos(t * 0.53 + i * 1.7); fx.sprite(x, y, z, 0.15 * p.s, p.c, (0.75 + 0.35 * Math.sin(t * 4.1 * p.s + i)) * Math.min(1, fall * 8) * (0.55 + 0.6 * own.petals) * up, MOTE); }
        // at night: fireflies over lawns and water, and in the finish they draw great cogwheels into the sky that turn each other
        if (own.sunset > 0.05) { const g = own.cogs, cogs = plan_.cogs, n = Math.round((g > 0.01 ? 430 : 70 + 90 * late) * Math.min(1, painter.tier.motes)); for (let i = 0; i < n; i++) {
          const o1 = (i * 0.7548776662) % 1, o2 = (i * 0.5698402910) % 1, o3 = (i * 0.4301597) % 1, b = t * (0.35 + 0.3 * o3) + i * 2.1; let x = mx + mw * o1 + Math.sin(b) * 1.3, y = 0.9 + 2.6 * o3 + 0.8 * Math.sin(b * 1.7), z = -34 + 40 * o2 + Math.cos(b * 0.8) * 1.3, k = Math.max(0, Math.sin(t * (0.9 + o2) + i * 1.9)) ** 2;
          if (g > 0.01) { const c = cogs[1 + i % (cogs.length - 1)], m = Math.ceil(n / (cogs.length - 1)), q = Math.floor(i / (cogs.length - 1)) / m, a = c.way * t * 0.5 * (cogs[0].r / c.r) + (q < 0.74 ? q / 0.74 : q < 0.86 ? (q - 0.74) / 0.12 : Math.floor((q - 0.86) / 0.14 * 6) / 6) * TAU, teeth = Math.round(c.r * 1.05), r = q < 0.74 ? c.r * (1 + 0.13 * Math.tanh(5 * Math.sin((a - c.way * t * 0.5 * (cogs[0].r / c.r)) * teeth))) : q < 0.86 ? c.r * 0.30 : c.r * (0.30 + 0.56 * (((q - 0.86) * 73) % 1)), e = ease(g * 1.6 - 0.6 * o1); x = lerp(x, hx + c.x + Math.cos(a) * r, e); y = lerp(y, hy + c.y + Math.sin(a) * r, e); z = lerp(z, hz + 6, e); k = lerp(k, 1, e); }
          const far = lerp(1, 5.6, ease(g * 1.6 - 0.6 * o1)); fx.sprite(x, y, z, 0.11 * far, GLOW, 2.0 * k * own.sunset * up, MOTE); fx.sprite(x, y, z, 0.55 * far, GLOW, (0.13 - 0.105 * g) * k * own.sunset * up, SOFT); } }
        // midges in the light over the water
        for (let i = 0; i < 26; i++) { const b = t * (0.6 + 0.3 * Math.sin(i)) + i * 2.1, x = mx + mw * ((i * 0.618) % 1), z = -22 + 26 * ((i * 0.381) % 1), k = Math.max(0, Math.sin(t * 1.3 + i * 1.9)); fx.sprite(x + Math.sin(b) * 0.8, 1.4 + 0.7 * Math.sin(b * 1.7), z + Math.cos(b * 0.8) * 0.8, 0.07, GOLD, 1.4 * k * up, MOTE); }
      },
      dispose() { panes?.dispose?.(); U.uSpoke.value.set(0, 0, 0, 1); },
    };
  },

  /** All lamps burn: everything that can turn, turns. */
  reward({ U }, place, hear) {
    const { bay } = place, ear = random(31), passed = (at, t, dt) => t >= at && t - dt < at; let t = -1, full = false, tide = false, awake = 0;
    return {
      long: 16, prepare() {}, get time() { return t; }, begin(all, level) { t = 0; full = all; tide = level?.mood === 'tide'; },
      stop() { t = -1; const o = bay.own; if (o) Object.assign(o, { lift: 0, lamps: 0, spin: 0.055, cogs: 0 }); if (bay.sky0) bay.sky = { ...bay.sky0 }; },
      update(now, dt, calm) {
        const o = bay.own; if (!o) return; awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake;
        if (t < 0) { U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : bay.woke.play, calm ? 1.2 : 3.5, dt); o.run = damp(o.run, calm ? 1.7 : 1, 1, dt); o.height = damp(o.height, 0, 1.6, dt); o.petals = damp(o.petals, calm ? 0.35 : 0, 0.6, dt); o.spin = damp(o.spin, 0.055, 0.8, dt); return; }
        t += dt; U.uWin.value = windows(bay, t); if (passed(0.05, t, dt)) hear.loops({ music: 0.6, hum: 0.10 }, 2.5); if (passed(full ? 14 : 6, t, dt)) hear.loops({ music: 0.40, harbour: 0.35 }, 4);
        o.run = damp(o.run, full && t > 4.2 && t < 5.6 ? 0.2 : 3.4, 1.1, dt); o.petals = damp(o.petals, t > 1 ? 1 : 0, 0.6, dt); o.height = damp(o.height, t > 0.8 ? 1 : 0, 1.0, dt);
        for (let i = 0; i < (full ? 15 : 9); i++) if (passed(0.5 + (full ? 3.2 : 1.9) * (i / 14) ** 0.85, t, dt)) hear.play('window', { volume: 0.18 + 0.10 * ear(), rate: CHIME[i % CHIME.length] * (i > 8 ? 1.5 : 1), pan: -0.35 + 0.8 * ear() * (i / 14) });
        if (passed(0.75, t, dt)) hear.play('rise', { volume: 0.30, rate: 1.35 });                                          // the fountains
        for (let i = 0; i < (full ? 6 : 2); i++) if (passed(1.0 + i * (full ? 0.62 : 0.8), t, dt)) hear.play('lamp', { volume: 0.34, rate: 0.4865, pan: 0.3 });      // the clock strikes
        if (passed(full ? 6.0 : 1.2, t, dt)) hear.play('swell', { volume: full ? 0.55 : 0.32, rate: full ? 1 : 1.12 }); if (!full) { o.spin = damp(o.spin, 0.16, 0.8, dt); o.lamps = Math.floor(clamp((t - 1.0) / 2.0) * LANTERNS); return; }                      // the lamps run once round the great wheel
        if (tide) { // the end of the night: every firefly there is flies up, and together they are the clockwork of the world
          o.lamps = Math.floor(clamp((t - 1.2) / 3.4) * LANTERNS); o.spin = damp(o.spin, 0.24, 0.8, dt); o.cogs = clamp((t - 4.4) / 5); if (passed(4.4, t, dt)) hear.play('lanterns', { volume: 0.5, rate: 0.8 }); for (let i = 0; i < 12; i++) if (passed(7 + i * 0.5, t, dt)) hear.play('ratchet', { volume: 0.16, rate: 0.5 + 0.02 * (i % 2), pan: i % 2 ? 0.3 : -0.3 }); return;
        }
        // the great wheel lights its lamps one by one, stands still, and then runs backwards: it takes the sun out of the sea and carries it up
        o.lamps = Math.floor(clamp((t - 1.2) / 3.4) * LANTERNS); o.spin = damp(o.spin, t < 4.4 ? 0.10 : t < 5.6 ? 0 : -0.40 * (1 - ease((t - 13) / 2.4)) + 0.05 * ease((t - 14.5) / 2), 1.6, dt); if (passed(4.5, t, dt)) hear.play('dock', { volume: 0.5, rate: 0.45 }); if (passed(5.7, t, dt)) { hear.play('push', { volume: 0.5, rate: 0.5 }); hear.play('lanterns', { volume: 0.4, rate: 0.7 }); }
        o.lift = clamp((t - 5.8) / 8.4); const warm = ease((t - 6) / 7), gold = [[.340, .180, .062], [.215, .112, .092], [.060, .052, .130]]; ['uHaze', 'uMid', 'uTop'].forEach((n, i) => { bay.sky[n] = bay.sky0[n].map((v, j) => lerp(v, gold[i][j], warm)); });
      },
    };
  },
};
