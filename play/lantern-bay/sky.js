// Bay 5, the sky harbour: the hour before sunrise, high above the clouds. Islands hang in the air, everything else is moved by the wind: wheels, flags, small airships at their piers, birds.
// The lamps are silk balloons (balloon.js), some mirrors are joined by a rope and turn together (pairs.js). Beams throw their light down on the clouds. After the last puzzle the clouds open,
// and one sees what has been below all the time: the whole world of the game, with its lights.
import { PLANS } from './plan.js';
import { SEA } from './sky-plan.js';
import { FLARE, MOTE, SOFT } from './fx.js';
import { skyShaders } from './sky-shaders.js';
import { makeClouds } from './sky-clouds.js';
import { makeBalloons } from './balloon.js';
import { makeWheels } from './sky-wheels.js';
import { makePairLook } from './pair-look.js';
import { makeFlock } from './flock.js';
import { makeStorm } from './sky-night.js';
import { makeGuests } from './guests.js';
import { makeFinale } from './sky-finale.js';
import { unfold } from './lotus.js';
import { BEAM_NOTES } from './sounds.js';
import { TAU, clamp, damp, ease, lerp, lin, random, windows } from './tools.js';

const GOLD = lin('#ffd48a'), WARM = lin('#ffab4d'), PETAL = lin('#ffc2c4'), DUST = lin('#8fb7c9', 0.55), SEED = lin('#fff0d0'), FAR = lin('#dff4ff');
const BELOW = [-330, -640, 660, 150];                                               // the land under the clouds: left edge, far edge, how wide, how deep below us
/** The lighthouse of the first puzzle, down there. */
const LIGHTHOUSE = [-42, -300];

// ───────────────────────── pictures ─────────────────────────
const TURNED = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
/** Does this browser turn a picture round when asked? Older ones (Safari before 17) may not listen: they get an ordinary picture, and the graphics chip turns it (flipY where the texture is made). */
const turns = async () => { try { const d = new ImageData(1, 2), g = document.createElement('canvas').getContext('2d'); d.data.set([255, 0, 0, 255, 0, 0, 255, 255]); g.drawImage(await createImageBitmap(d, TURNED), 0, 0); return g.getImageData(0, 0, 1, 1).data[2] > 128; } catch { return false; } };
const plain = async (b) => { const i = new Image(), url = URL.createObjectURL(b); try { i.src = url; await i.decode(); return i; } finally { URL.revokeObjectURL(url); } };
const picture = (name) => fetch(new URL(`./assets/${name}`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.blob(); }).then(async (b) => ((await turns()) ? createImageBitmap(b, TURNED) : plain(b)));
let clouds = null, world = null;
/** Called by game.js instead of a plain import: the clouds have to be there before the bay opens. */
export async function load() { clouds ||= await picture('sky-clouds.webp'); return { default: kit }; }

/** A tile of many small blossoms: red how bright, green and blue which way a petal faces. The crowns of the trees are wrapped in it. */
function blossomPicture(THREE) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = random(19); g.fillStyle = 'rgb(70,128,128)'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 900; i++) {
    const x = r() * N, y = r() * N, a = r() * TAU, l = 9 + r() * 9, tone = 96 + i / 900 * 95 + r() * 50;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox < -30 || x + ox > N + 30 || y + oy < -30 || y + oy > N + 30) continue;
      for (let k = 0; k < 5; k++) { const b = a + k * TAU / 5, px = x + ox + Math.cos(b) * l * 0.62, py = y + oy + Math.sin(b) * l * 0.62; g.fillStyle = `rgb(${tone | 0},${128 + Math.cos(b) * 70 | 0},${128 + Math.sin(b) * 70 | 0})`; g.beginPath(); g.ellipse(px, py, l * 0.55, l * 0.36, b, 0, TAU); g.fill(); }
      g.fillStyle = `rgb(${tone * 0.62 | 0},128,128)`; g.beginPath(); g.arc(x + ox, y + oy, l * 0.20, 0, TAU); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

const kit = {
  id: 'sky', plan: PLANS.sky, file: 'sky.bin', split: true, air: 'morning', music: 'music-sky', moonlight: [-0.20, 0.30, -0.93], sea: SEA, reflect: false,
  look: {
    // from the first puzzle to the last the morning comes: blue with a first pink line, rose, peach, and at last the gold that is only a minute away from the sun
    nights: [{ haze: [.400, .135, .125], mid: [.092, .068, .172], top: [.013, .031, .116] }, { haze: [.540, .200, .145], mid: [.126, .092, .200], top: [.019, .048, .150] }, { haze: [.660, .285, .160], mid: [.165, .125, .226], top: [.026, .070, .186] }, { haze: [.780, .375, .190], mid: [.210, .165, .252], top: [.036, .096, .226] }],
    moon: [1.02, .42, .34],
    beam: WARM, gold: GOLD, warm: WARM, asleep: [0.75, 0.62, 1.0], halves: [lin('#ff8f86'), lin('#ffbd5c'), lin('#ffd9a8')], lamps: [lin('#ffa860', 0.8), lin('#ffb072', 0.8), lin('#ffa258', 0.8), lin('#ffac6c', 0.8)],
    spectrum: [[1, 0.25, 0.2], [1, 0.65, 0.15], [0.4, 1, 0.45], [0.2, 0.7, 1], [0.7, 0.35, 1]],
  },
  // the night tide: a last rose light in k21, then petrol green along the edge of the world and slate violet clouds. It darkens with the storm and is clear again at the end
  moods: { tide: { moon: { tall: [[0.10, -0.030], [-0.10, -0.030]], wide: [[0.14, -0.030], [-0.14, -0.030]] }, nights: [{ haze: [.170, .098, .112], mid: [.050, .042, .098], top: [.011, .015, .056] }, { haze: [.052, .074, .100], mid: [.022, .028, .074], top: [.007, .010, .042] }, { haze: [.036, .080, .084], mid: [.016, .028, .066], top: [.005, .010, .038] }, { haze: [.044, .052, .092], mid: [.020, .020, .064], top: [.006, .007, .034] }, { haze: [.044, .100, .104], mid: [.017, .038, .078], top: [.006, .012, .044] }] } },
  lights: { airship: [0, 0.76, 1.12, 0.7], skiff: [0, 0.76, 0.90, 0.6] },
  shaders: skyShaders,

  /** Far peaks that stand in the clouds like islands in a sea. */
  hills(THREE, keep) {
    const pos = [], k = [], idx = [], r = random(41);
    for (const [z, h, l, count] of [[-470, 66, 1, 9], [-330, 44, 0.35, 6]]) {
      const n = 420, w = -z * 2.0, o = pos.length / 3, tops = Array.from({ length: count }, (_, i) => ({ c: (i + 0.15 + r() * 0.7) / count * 2 - 1, w: 0.05 + r() * 0.09, h: 0.40 + r() * 0.60 })), ph = [r() * 9, r() * 9];
      for (let i = 0; i <= n; i++) {
        const u = i / n * 2 - 1, x = u * w; let y = -0.4; for (const t of tops) { const d = Math.abs(u - t.c) / t.w; if (d < 1.6) y = Math.max(y, t.h * (1 - d) * (1 - 0.25 * d) + 0.030 * Math.sin(u * 190 + t.c * 40) + 0.022 * Math.sin(u * 431 + ph[0]) + 0.012 * Math.sin(u * 990 + ph[1])); }
        y *= h * (0.55 + 0.45 * ease(Math.abs(u + 0.06) * 5 - 0.2)); pos.push(x, -12, z, x, Math.max(y, -11), z); k.push(l, l); if (i < n) idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3);
      }
    }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx); return g;
  },

  /** Everything that only this bay has. */
  things(api) {
    const { THREE, painter, fx, bay, sink, hear } = api, { U } = painter, rnd = random(31), V4 = THREE.Vector4; U.uDusk ||= { value: 0 }; U.uWave ||= { value: new V4() }; U.uOpen ||= { value: new V4() }; U.uLeaves = { value: api.keep(blossomPicture(THREE)) }; U.uWind.value = 0.42; U.uDawn.value = 0; U.uOpen.value.set(0, 0, 0, 0);
    const blank = api.keep(new THREE.DataTexture(new Uint8Array([40, 60, 90, 0]), 1, 1)); blank.needsUpdate = true; U.uBelow = { value: blank }; U.uBelowAt = { value: new V4(...BELOW) }; let down = null;
    const sea = makeClouds(api, clouds), lamps = makeBalloons(api), little = bay.little = makeBalloons(api, 18, 24, 8) /* those that rise in the finish (wake.js) */, rope = makePairLook(api), wheels = makeWheels(api, near), flock = makeFlock(api), storm = makeStorm(api), guests = makeGuests(api), finale = makeFinale({ ...api, below: BELOW[3] }, guests); let burning = 0;
    // which beams were drawn in this frame, for the small wheels beside them: ax, ay, az, bx, by, bz, power
    const seen = new Float32Array(28 * 7), { beam, begin } = fx; let beams = 0; fx.begin = () => { beams = 0; begin(); }; fx.far = beam; fx.beam = (ax, ay, az, bx, by, bz, tint, power, tail, head, width, dye) => { if (beams < 28 && head > tail) { const o = 7 * beams++; seen[o] = ax; seen[o + 1] = ay; seen[o + 2] = az; seen[o + 3] = bx; seen[o + 4] = by; seen[o + 5] = bz; seen[o + 6] = power; } beam(ax, ay, az, bx, by, bz, tint, power * own.shine, tail, head, width, dye); };
    /** How close the nearest beam passes: 1 at it, 0 from three metres on. */
    function near(x, y, z) { let best = 0; for (let j = 0; j < beams; j++) { const o = j * 7, ax = seen[o], ay = seen[o + 1], az = seen[o + 2], ux = seen[o + 3] - ax, uy = seen[o + 4] - ay, uz = seen[o + 5] - az, k = clamp(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz + 1e-6)), d = Math.hypot(ax + ux * k - x, ay + uy * k - y, az + uz * k - z); best = Math.max(best, clamp(1.35 - d * 0.42) * Math.min(1, seen[o + 6])); } return best; }
    const own = bay.morning = { shine: 1, wave: -1, joy: 0, petals: [], from: [0, 0] }, gust = (x, z) => { if (own.wave < 0) return 0; const d = own.wave - Math.hypot(x - own.from[0], z - own.from[1]); return d < 0 ? 0 : 0.35 + 0.65 * Math.exp(-d * 0.05); };

    /** By day a sleeping balloon would look like a merry-go-round: cool light shines through its cloth, so that one sees which things here are lamps (the core and the ring come from place.js). -> light in the cloth */
    const pilot = (l, e, t) => (sink(l) > 1.5 ? 0 : 0.62 * (1 - 0.6 * U.uDark.value) * (1 - ease(e * 3)) * (1 - l.shiver) * (0.88 + 0.12 * Math.sin(t * 1.3 + l.n * 1.7)));
    return {
      arrange(_, level) {
        bay.afloat.forEach((f, i) => { f.tone = (i + (level.seed || 1)) % 4; });                    // no two airships beside each other wear the same silk
        const { lay } = bay, wide = lay.kind === 'wide'; sea.arrange(wide, level.seed || 1, level.mood === 'tide'); storm.arrange(level); guests.arrange(!!level.full && storm.on, new URL('./assets/sky-guests.bin', import.meta.url)); burning = 0; Object.assign(own, { storm, guests, finale, calm: 0, row: 0, all: false }); own.springs = bay.lamps.map((l) => ({ open: 0, vel: 0, heard: false, silk: (l.n + (level.seed || 1)) % 4 })); lamps.count = bay.lamps.length; little.count = 0; rope.arrange(); wheels.arrange(level); flock.arrange(level.seed || 1, wide, storm.on);
        // blossom petals on the wind: they come from the trees and cross the picture slowly
        const r = random((level.seed || 1) * 7 + 3), [mx, mz, mw, md] = lay.plan.map; own.petals = Array.from({ length: 90 }, () => ({ x: mx + r() * mw, y: 0.5 + r() * 9, z: mz + 10 + r() * (md - 10), v: 0.5 + r() * 0.8, ph: r() * TAU, w: 0.6 + r() * 1.2, size: 0.10 + 0.07 * r() })); own.span = [mx, mw];
        if (level.full && !world) picture('sky-below.webp').then((p) => { world = p; }).catch(() => {}); U.uDusk.value = storm.on ? 0.5 : bay.night; U.uWind.value = storm.on ? 0.42 + 0.5 * storm.force : 0.42;
      },
      move(t, dt) {
        if (world && !down) { down = api.keep(new THREE.Texture(world)); down.flipY = world instanceof Image; down.colorSpace = THREE.NoColorSpace; down.generateMipmaps = true; down.minFilter = THREE.LinearMipmapLinearFilter; down.anisotropy = 8; down.needsUpdate = true; U.uBelow.value = down; }
        storm.move(t, dt, own.calm); rope.move(t, dt); wheels.move(t, dt, gust, (e) => (1 - ease(clamp(bay.up * 1.75 - e.wait * 0.75))) * (5.5 - SEA)); flock.move(t, dt, own.joy);
        bay.lamps.forEach((l, i) => { const b = own.springs[i], e = ease(l.glow); if (l.awake && !b.heard && own.wave < 0) hear?.play('fill', { volume: 0.40, rate: 0.96 + 0.07 * i, pan: hear.pan(l.x, l.y, l.z) }); b.heard = l.awake; const full = unfold(b, l.awake ? 1 : l.glow * 0.30, dt, 15, 4.4); lamps.put(i, l.x, l.y - sink(l), l.z, l.size, full, 0.05 + 1.05 * e + 0.8 * l.flash * e + pilot(l, e, t), b.silk, l.value ? l.tint : null); }); lamps.done();
        { const n = bay.lamps.filter((l) => l.awake).length; if (n > burning) guests.cheer(); burning = n; } guests.move(t, dt, own.row, own.all);
        const n = Math.round(own.petals.length * clamp(painter.tier.motes, 0.4, 1)), [x0, w] = own.span; for (let i = 0; i < n; i++) { const p = own.petals[i], g = gust(p.x, p.z); p.x += dt * (p.v * (1 + 2.4 * storm.force) + 7 * g); if (p.x > x0 + w) p.x -= w; const a = t * p.w + p.ph; fx.sprite(p.x + 0.4 * Math.sin(a * 0.7), p.y + 0.9 * Math.sin(a * 0.43) - 0.3 * Math.sin(a), p.z, p.size * (0.75 + 0.35 * Math.sin(a * 2.3)), storm.on ? DUST : PETAL, 0.42 + 0.35 * g, MOTE); }
      },
      dispose() { storm.dispose(); U.uWind.value = 0; U.uDawn.value = 0; U.uOpen.value.set(0, 0, 0, 0); U.uWave.value.w = 0; },
    };
  },

  /** The reward: a gust of morning wind runs out from the tower, with light in it; every wheel turns, birds go up, an airship casts off. After the last puzzle the clouds open and the sun comes up. */
  reward({ U }, place, hear) {
    const { bay, fx } = place, own = bay.morning, rnd = random(20), ear = random(77), seeds = [], ships = []; let t = -1, full = false, awake = 0, dawn = 0, open = 0; const passed = (at, dt) => t >= at && t - dt < at;
    function listen(dt) {
      if (own.storm.on && full) return listenLast(dt);
      if (passed(0.05, dt)) hear.loops({ music: 0.6, hum: 0.10 }, 2.5); if (passed(0.30, dt)) hear.play('gust', { volume: full ? 0.55 : 0.42, rate: full ? 0.92 : 1.08 }); if (passed(0.8, dt) && !own.storm.on) hear.play('birds', { volume: 0.32, pan: 0.2 });
      const n = full ? 15 : 8; for (let i = 0; i < n; i++) if (passed(0.5 + (full ? 3.4 : 1.6) * (i / n) ** 0.85, dt)) hear.play('window', { volume: 0.15 + 0.10 * ear(), rate: BEAM_NOTES[1 + i % 6] * (i > 7 ? 1.5 : 1), pan: -0.4 + 0.8 * ear() });
      if (passed(full ? 1.9 : 1.6, dt)) hear.play('horn', { volume: full ? 0.36 : 0.26, pan: -0.3 }); if (full && passed(2.0, dt)) hear.play('open', { volume: 0.62 }); if (full && passed(8.6, dt)) hear.play('horn', { volume: 0.22, rate: 1.26, pan: 0.4 }); if (passed(full ? 7.2 : 1.1, dt)) hear.play('swell', { volume: full ? 0.55 : 0.32, rate: full ? 1 : 1.12 }); if (passed(full ? 12 : 6, dt)) hear.loops({ music: 0.40, harbour: 0.35 }, 4);
    }
    /** The very last finish has its own order of sounds: quiet first, then six answers (sky-finale.js). */
    function listenLast(dt) {
      const { JOIN, LONG } = own.finale; if (passed(0.05, dt)) hear.loops({ music: 0.30, hum: 0.05 }, 2.5); if (passed(0.30, dt)) hear.play('gust', { volume: 0.50, rate: 0.85 }); if (passed(1.6, dt)) hear.play('open', { volume: 0.55 }); for (let i = 0; i < 15; i++) if (passed(0.5 + 3.4 * (i / 15) ** 0.85, dt)) hear.play('window', { volume: 0.12 + 0.08 * ear(), rate: BEAM_NOTES[1 + i % 6], pan: -0.4 + 0.8 * ear() });
      if (passed(JOIN + 1.0, dt)) hear.play('horn', { volume: 0.30, pan: -0.35 }); if (passed(JOIN + 1.9, dt)) hear.play('horn', { volume: 0.24, rate: 1.26, pan: 0.4 }); if (passed(JOIN + 2.7, dt)) hear.play('horn', { volume: 0.20, rate: 1.498, pan: 0 }); if (passed(LONG - 2, dt)) hear.loops({ music: 0.45, harbour: 0.30 }, 5);
    }
    /** Airships that lie at a pier cast off one after the other and sail away over the clouds; when the puzzle goes on they are back. */
    function cast(all) { bay.afloat.forEach((f) => { f.home ||= [f.x, f.y || 0, f.z, f.turn]; }); const list = bay.afloat.filter((f) => f.wait < 0); ships.length = 0; list.slice(0, all ? 9 : 1).forEach((f, i) => ships.push({ f, at: (all ? 1.6 : 1.0) + i * 0.8, side: i % 2 ? 1 : -1, v: 0 })); }
    function home() { for (const f of bay.afloat) if (f.home) { [f.x, f.y, f.z, f.turn] = f.home; f.home = null; } ships.length = 0; }
    return {
      prepare() { home(); }, get time() { return t; }, get long() { return own.storm?.on && full ? own.finale.LONG : 11; },
      begin(all) { t = 0; full = all; own.from = [bay.last.x, bay.last.z]; own.wave = 0; cast(all && !own.storm.on); },
      stop() { t = -1; own.wave = -1; U.uWave.value.w = 0; own.shine = 1; own.row = 0; own.all = false; own.finale.stop(); seeds.length = 0; home(); },
      update(now, dt, calm) {
        awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake; own.joy = damp(own.joy, t > 0.6 ? 1 : 0, t > 0 ? 1.2 : 0.8, dt); const night = own.storm.on, last = night && full; own.calm = damp(own.calm, t > 0.2 ? (full ? 1 : 0.7) : 0, t > 0 ? 1.4 : 0.6, dt); own.row = last && t > 2.0 ? (t > own.finale.LONG ? 2 : 1) : 0; own.all = last && t > own.finale.JOIN; dawn = damp(dawn, full && !night && t > 3.4 ? clamp((t - 3.4) / 5.5) : 0, t < 0 ? 2.2 : 3, dt); U.uDawn.value = dawn < 0.002 ? 0 : dawn;
        const want = full && t > 1.5 ? 4 + 120 * ease((t - 1.5) / 8.5) : 0; open = t < 0 ? damp(open, 0, 2.5, dt) : want; const src = bay.source; U.uOpen.value.set(lerp(src.x, 0, 0.6), src.z + 20, open < 0.3 ? 0 : open, clamp(open / 14));
        if (t < 0) U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : bay.woke.play, calm ? 1.2 : 3.5, dt);
        else {
          t += dt; U.uWin.value = windows(bay, t); listen(dt); own.wave = last && t > own.finale.JOIN ? (t - own.finale.JOIN) * 26 : Math.max(0, t - 0.35) * (full ? 17 : 24); own.shine = 1 - (full ? 0.55 : 0.35) * ease((t - 2.2) / 4);
          U.uWave.value.set(own.from[0], own.from[1], own.wave, (full ? 1 : 0.85) * ease((t - 0.35) / 0.5) * (night && !last ? 0.7 : 1) * (1 - ease((own.wave - 52) / 30)));
          for (const s of ships) { const u = t - s.at; if (u < 0) continue; const { f } = s; s.v = damp(s.v, 2.4, 0.5, dt); f.turn += s.side * 0.11 * dt * Math.min(1, u); f.y += (0.32 * Math.min(1, u * 0.5) + 0.25 * Math.min(1, u / 5)) * dt * 1.6; f.x += Math.sin(f.turn) * s.v * dt; f.z += Math.cos(f.turn) * s.v * dt; }
          // seeds of light on the wind: they start where a lamp hangs and follow the gust
          for (const l of bay.lamps) if (rnd() < dt * 10 * Math.exp(-t * 0.22) && seeds.length < 260) seeds.push({ x: l.x, y: l.y + 0.7, z: l.z, vx: 0.8 + rnd() * 1.4, vy: 0.5 + rnd() * 0.8, vz: (rnd() - 0.5) * 1.2, age: 0, life: 3 + rnd() * 3, ph: rnd() * 9, size: 0.12 + 0.07 * rnd() });
          if (last) own.finale.update(t, dt, passed);
          if (full && !night && t > 5.0) { // down there somebody answers: the lighthouse of the very first puzzle sends its light up to us. (A beam fades after some thirty metres, so this one is made of many.)
            const k = ease((t - 5.0) / 1.2), [x, z] = LIGHTHOUSE, y = -BELOW[3] + 4, dx = src.x - x, dy = src.y - y, dz = src.z - z, parts = 9, far = clamp((t - 5.6) / 1.5) * parts; fx.sprite(x, y, z, 30, FAR, 1.7 * k, FLARE, 0.03); fx.sprite(x, y, z, 24, WARM, 0.6 * k, SOFT);
            const long = Math.hypot(dx, dy, dz) / parts; for (let i = 0; i < parts && i < far; i++) fx.far(x + dx * i / parts, y + dy * i / parts, z + dz * i / parts, x + dx * (i + 1) / parts, y + dy * (i + 1) / parts, z + dz * (i + 1) / parts, FAR, 0.60, 0, long * Math.min(1, far - i)); if (passed(7.1, dt)) { for (let i = 0; i < 40; i++) { const a = rnd() * TAU, v = 1 + rnd() * 3; fx.spark(src.x, src.y, src.z, Math.cos(a) * v, 1 + rnd() * 2.5, Math.sin(a) * v, 1.2 + rnd() * 1.2, 0.12, GOLD, 1.2, 0.8); } } if (t > 7.1) fx.sprite(src.x, src.y, src.z, 7, GOLD, 0.9, FLARE, 0.06); }
        }
        for (let i = seeds.length - 1; i >= 0; i--) { const p = seeds[i]; p.age += dt; if (p.age > p.life) { seeds[i] = seeds.at(-1); seeds.pop(); continue; } p.vx = damp(p.vx, 2.2, 0.6, dt); p.x += p.vx * dt; p.y += (p.vy + 0.5 * Math.sin(p.age * 2.1 + p.ph)) * dt; p.z += p.vz * dt; const k = ease(p.age / 0.3) * (1 - p.age / p.life) * (0.6 + 0.4 * Math.sin(p.age * 5 + p.ph)); fx.sprite(p.x, p.y, p.z, p.size, SEED, 1.7 * k, MOTE); fx.sprite(p.x, p.y, p.z, p.size * 3, WARM, 0.08 * k, SOFT); }
      },
    };
  },
};
export default kit;
