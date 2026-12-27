// Lantern Bay: turn old mirrors until one beam of light wakes every lamp of a sleeping bay.
//
// Who does what:
//   rules.js     the puzzle itself, pure                 levels.js    the puzzles (written by dev/lantern-bay/make-levels.mjs)
//   plan.js      where the land stands, how we look      view.js      puzzle -> world -> screen, the camera
//   dress.js     islets, rocks, boats round a puzzle     land.js      where land is, what stops stray light
//   place.js     one bay with all that moves in it       harbour.js   colours and reward of bay 1
//   light.js     the living beam                         fx.js        sprites, glows, rings
//   painter.js   how a frame is painted                  shade.js     shadows, once per puzzle
//   game.js      (here) the contract with the page, the flow of a game, hands and keys
import { LEVELS, PLACES, SHOWS } from './levels.js';
import { advice, goalOf, starsFor, steps, trace, turnsOf, wayOf } from './rules.js';
import { dailyLessons, dailyLevel, dailySpot } from './daily.js';
import { aim, closer, frame, hiding, kindOf, layOut, lightAngle, lookAngle, mirrorAngle, toScreen, touchArea } from './view.js';
import { addTwins, fetchBay, fetchTwins } from './models.js';
import { makePainter } from './painter.js';
import { openPlace } from './place.js';
import { makeRaftHand } from './raft-hand.js';
import { eitherHand, makeGardenHand } from './garden-hand.js';
import { makePairHand } from './pair-hand.js';
import { FLY, makeGuide } from './guide.js';
import { makePhoto } from './photo.js';
import { makeWake } from './wake.js';
import { makeFriend, stageOf } from './friends.js';
import { makeMemory } from './remember.js';
import { FALL, RISE, SHUT, dawn, falling, lightOf, rising } from './voyage.js';
import { BEAM_NOTES, LAMP_NOTES } from './sounds.js';
import { BELL, makeTones } from './tones.js';
import { TAU, clamp, damp, ease, lerp, random } from './tools.js';
export { SOUNDS } from './sounds.js';

/** Pieces and the bay whose sounds they use, wherever they stand. */
const LENT = { panes: 'sound', rafts: 'lagoon', gates: 'isle', pairs: 'sky', islands: 'lagoon', lenses: 'deep', shells: 'grotto' };
/** Bays without sounds of their own: whose they borrow, besides those of their pieces. */
const BORROWS = { garden: ['lagoon'], festival: ['sky', 'lagoon', 'isle'] };
const KITS = { harbour: () => import('./harbour.js'), sound: () => import('./frozen.js'), lagoon: () => import('./lagoon.js'), isle: () => import('./ember.js'), sky: () => import('./sky.js').then((m) => m.load()), deep: () => import('./deep.js'), grotto: () => import('./grotto.js'), garden: () => import('./garden.js'), festival: () => import('./festival.js') }, STEP = TAU / 16;                                          // KITS: one module per bay, loaded when it is first played. STEP: one step of a mirror; its light turns twice as far
const OPENING = 2.7, SWAP = 0.7, BRISK = { all: 1.3, swap: 0.35, hands: 0.8 }, WAVE = 25;                                                    // seconds: the whole opening, and when the old islets have gone under. BRISK: the same from one puzzle to the next, and from when on one can play while the last pieces still rise
const mod8 = (n) => ((n % 8) + 8) % 8, BY_HAND = /^(turn|back|raft|across|island)$/;                 // hints that say it differently for fingers, mouse and keys (words.js)

export async function create(ctx) {
  const { THREE, canvas, assets, sound, reducedMotion } = ctx, emit = ctx.emit || (() => {});
  const painter = makePainter({ THREE, canvas, quality: ctx.quality }), { U } = painter;
  let W = ctx.width, H = ctx.height, D = ctx.dpr, safe = { top: 0, right: 0, bottom: 0, left: 0 }, wantSafe = { ...safe }, place = null, reward = null, level = null, daily = null, lay = null, turns = [], history = [], shown = null;
  let t = 0, clock = 0, phase = 'empty', paused = false, slow = 1, auto = false, autoWait = 0, dead = false, inputKind = ctx.touch ? 'touch' : 'mouse', lesson = null, idle = 0, flare = 0, finished = 0, ended = false, fast = 1, seconds = 0, lessons = [], toLearn = [], lull = 0, nudged = false;
  const state = { phase, level: null, turns: 0, taps: 0, best: 0, stars: 3, lampsLit: 0, lamps: [], canUndo: false, hints: 0, selected: -1 };   // lamps: one true or false per lamp, always in the same order. turns: how far everything stands from where it began (turnsOf), this is what counts. taps: every step the player has made and not taken back, only to see who is lost
  /** What somebody has done in a puzzle that is not solved, as an array of plain numbers: whoever keeps it and gives it back in load(id, { memory }) finds mirrors, rafts, hints and undo as they were. null: nothing done yet, or solved. After quit() it can still be read. */
  Object.defineProperty(state, 'memory', { enumerable: false, get: () => (phase === 'play' || (phase === 'opening' && !after) ? note() : memo || left) });
  const note = () => (state.taps || state.hints ? [1, keyOf(level), state.hints, state.taps, Math.round(seconds), turns.slice(), rafts.spots.slice(), history.slice(-80).map((h) => (h.raft === undefined ? [h.i, h.from, h.cost] : [h.i, h.from, h.cost, h.raft]))] : null);
  /** Tells whether a memory is about this puzzle: the pieces and how they stood at the start. The view may have changed. */
  const keyOf = (l) => { let h = 7; for (const c of JSON.stringify(['mirrors', 'prisms', 'lamps', 'panes', 'gates', 'pairs', 'lenses', 'rafts', 'shells', 'islands', 'gears'].map((k) => l[k] || 0))) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  let memo = null, left = null;                                                      // memo: waits for the next start(). left: of the puzzle that was just left
  const go = (p) => { phase = state.phase = p; clock = 0; };

  // ───────────────────────── sound ─────────────────────────
  const tones = makeTones(sound), ear = random(77), at = new THREE.Vector3(), pan = (x, y, z) => clamp(at.set(x, y, z).project(place.cam).x * 0.6, -0.7, 0.7), loops = {}; let reached = -1, prismAt = -9, prismWas = false;
  let air = 'harbour';                                                                // which sound is the air of this bay (kit.air); its loop is always called 'harbour' here
  const level_ = { harbour: 0.45, music: 0.45, hum: 0.08 };                         // how loud the loops should be right now
  function setLoops(v, glide = 2) { Object.assign(level_, v); for (const k in v) loops[k]?.set({ volume: paused ? 0 : v[k] }, glide); }
  function startLoops() { if (loops.music) return; for (const k of ['harbour', 'music', 'hum']) loops[k] = sound.play(k === 'harbour' ? air : k === 'music' ? tune : k, { volume: paused ? 0 : level_[k], loop: true, fadeIn: 2 }); }
  let tune = 'music';                                                               // the music of this bay (kit.music), once its file is there
  const needs = (bay) => [bay, ...(BORROWS[bay] || [])].forEach((set) => sound.need?.(set));
  function changeTune(name = 'music') { if (name !== 'music' && !sound.log && !sound.info?.[name]) name = 'music'; if (name === tune) return; tune = name; sound.only?.(name, 'music'); /* only the music of this bay stays in the memory: a puzzle with pieces of five bays would open five */ if (!loops.music) return; loops.music.stop(2.5); loops.music = sound.play(tune, { volume: paused ? 0 : level_.music, loop: true, fadeIn: 3 }); }
  function changeAir(name = 'harbour') { if (name === air) return; air = name; if (!loops.harbour) return; loops.harbour.stop(1.5); loops.harbour = sound.play(air, { volume: paused ? 0 : level_.harbour, loop: true, fadeIn: 2 }); }
  const hear = {
    play: (name, o) => sound.play(name, o), pan, loops: setLoops,
    /** A loop that only one bay or one kind of weather has: asked for with its loudness, every frame if you like. */
    loop(name, volume, glide = 2) { if (!loops.music) return; if (!loops[name]) { if (volume > 0.01) { level_[name] = volume; loops[name] = sound.play(name, { volume: paused ? 0 : volume, loop: true, fadeIn: glide }); } } else if (Math.abs(level_[name] - volume) > 0.01) setLoops({ [name]: volume }, glide); },
    reward(s, dt, full, passed, r) {
      if (passed(0.05, s, dt)) setLoops({ music: 0.6, hum: 0.10 }, 2.5);
      for (let i = 0; i < (full ? 15 : 9); i++) if (passed(0.45 + (full ? 3.2 : 1.9) * (i / 14) ** 0.85, s, dt)) sound.play('window', { volume: 0.20 + 0.10 * r(), rate: BEAM_NOTES[1 + i % 6] * (i > 8 ? 1.5 : 1), pan: -0.35 + 0.8 * r() * (i / 14) - 0.15 * r() });
      for (const [when, rate, p] of full ? [[0.75, 1, -0.3], [2.0, 1.12, 0.3], [3.2, 0.92, 0]] : [[0.6, 1, -0.2]]) if (passed(when, s, dt)) sound.play('lanterns', { volume: 0.38, rate, pan: p });
      if (passed(full ? 7.6 : 1.0, s, dt)) sound.play('swell', { volume: full ? 0.55 : 0.34, rate: full ? 1 : 1.12 }); if (passed(full ? 12 : 6, s, dt)) setLoops({ music: 0.40, harbour: 0.35 }, 4);
    },
  };
  /** The hum climbs one step for every mirror and prism that the light has reached. */
  function hearLight(dt) {
    tones.update(dt); if (phase === 'play' || phase === 'opening' || trip) for (const m of place.bay.mirrors) { // a mirror on which light comes to rest, not one that it only sweeps over
      if (m.incoming === null) { m.shone = 0; if ((m.dark = (m.dark || 0) + dt) > 0.25) m.rang = false; continue; } m.dark = 0; m.shone = (m.shone || 0) + dt; if (m.rang || m.shone < 0.08) continue; m.rang = true;
      tones.land(m.steps, pan(m.x, m.y, m.z), place.id === 'isle', trip ? 0.18 : 0.28); m.liftV -= 1.5; m.tilt -= 0.09; m.touch = Math.max(m.touch, 0.35); const { fx, look: { gold } } = place, out = m.kind === 'shell' ? lookAngle(lay, m) : 2 * m.angle - m.incoming + TAU / 2, s = m.size; fx.ripple(m.x, m.z, 0.24, 1.6 * s, 1.7, 2.2);
      for (let i = 0; i < 7; i++) { const a = out + (ear() - 0.5) * 1.5, v = 1.0 + ear() * 2.2; fx.spark(m.x + (ear() - 0.5) * 0.6 * s, m.y + (ear() - 0.5) * 0.8 * s, m.z, Math.cos(a) * v, (ear() - 0.2) * 1.5, Math.sin(a) * v, 0.35 + ear() * 0.35, 0.05 + ear() * 0.05, gold, 3); }
    }
    let n = 0, prism = false; for (const q of place.bay.things) if (q.kind !== 'lamp' && q.incoming !== null) { n++; if (q.kind === 'prism') prism = q; }
    if (n !== reached) { reached = n; loops.hum?.set({ rate: BEAM_NOTES[Math.min(n, BEAM_NOTES.length - 1)], volume: paused ? 0 : level_.hum = phase === 'play' ? 0.07 + 0.02 * Math.min(n, 6) : 0.06 }, 0.35); }
    if (prism && !prismWas && t - prismAt > 1.2 && phase === 'play') { prismAt = t; sound.play('prism', { volume: 0.5, pan: pan(prism.x, prism.y, prism.z) }); } prismWas = !!prism;
  }

  // ───────────────────────── loading ─────────────────────────
  const parts = {};
  /** Reads one daily puzzle; the list comes in parts. */
  async function readDaily(date) {
    const { index, part, row } = dailySpot(date), file = (parts[part] ||= fetch(`${assets}daily/${part}.json`).then((r) => { if (!r.ok) throw new Error('daily: ' + r.status); return r.json(); }).catch((e) => { delete parts[part]; throw e; }));
    return dailyLevel((await file)[row], index);
  }
  /** Which half of the models this picture quality draws. */
  const half = () => (painter.tier.low ? 'low' : 'full');
  /** The quality has changed: fetch the other half in peace, then exchange, but never in the middle of an opening or a finish. */
  async function fetchHalf() {
    const here = place, h = half(); if (!here || !here.models.halves || here.models.halves.has(h)) return; const kit = (await KITS[here.id]()).default, more = await fetchTwins(assets + kit.file, h).catch(() => null);
    while (!dead && place === here && (/opening|finish/.test(phase) || after || grab || trip)) await new Promise((r) => setTimeout(r, 400)); if (!more || dead || place !== here || here.models.halves.has(h)) return;
    addTwins(here.models, more, h); here.grow(); arrange(shown, here.bay.up);
  }
  /** The bay leaves the memory, and with it the sounds that only it has. */
  function close() { tones.hush(); friend?.dispose(); friend = null; reward?.stop(); place?.dispose(); place = null; shown = null; for (const k in loops) if (!/^(harbour|music|hum)$/.test(k)) { loops[k].stop(1.2); delete loops[k]; delete level_[k]; } }
  function openBay(id, kit, models) { place = openPlace({ painter, models, place: kit, hear }); place.id = id; place.flash = blink; place.still = still; guide.attach(); reward = kit.reward(painter, place, hear); friend = makeFriend(place, hear, assets); wake = makeWake(place, painter); memory = makeMemory(place, hear); remember(true); }
  /** How many puzzles of every chapter are solved: so many small lights and windows of the bay stay lit. */
  let memory = null, solvedOf = {}; const remember = (sudden) => { if (place) memory.set(solvedOf[place.id] || 0, solvedOf[place.id + '-night'] || 0, sudden); }, setLit = (l) => { solvedOf = { ...l }; remember(!place || phase === 'empty'); };
  let guestsOf = {};                                                                // how many puzzles of every chapter are solved perfectly: at the festival all guests are there (festival.js)
  let friend = null, wake = null, trust = 0;                                                     // friend: the small guest of this chapter (friends.js). trust: how many other puzzles of the chapter are solved perfectly
  async function load(id, options = {}) {
    trip = null; endTour(); noPhoto(); const next = options.daily ? await readDaily(options.daily) : LEVELS.find((l) => l.id === id); if (!next) throw new Error('no such level: ' + id); hour = next.mood || ''; if (options.lit) solvedOf = { ...options.lit }; if (options.guests) guestsOf = { ...options.guests };
    const bay = next.bay || next.place; needs(bay); if (next.place !== bay) sound.need?.(next.place); for (const piece in LENT) if (next[piece]?.length) sound.need?.(LENT[piece]); if (place?.id !== bay) {
      const kit = (await KITS[bay]()).default; changeAir(kit.air); changeTune(kit.music); close(); phase = 'empty';
      const coming = fetchBay(assets + kit.file, kit.split, half(), (k) => emit('progress', k * 0.9)); sound.after?.(coming); const models = await coming; if (dead) return;                          // the sounds wait until the models are here
      openBay(bay, kit, models); arrange(show(), 1); painter.resize(W, H, D); look(attractPose()); await place.warm(); if (dead) return; emit('place', { id: bay });
    }
    if (phase === 'play' || phase === 'opening') { release(); after = null; go('wait'); } ended = true;                    // the old puzzle stays in the picture, but it is over
    level = next; if (options.lit) remember(false); trust = options.trust | 0; left = null; memo = options.memory?.[0] === 1 && options.memory[1] === keyOf(next) && options.memory[5]?.length === next.mirrors.length ? options.memory : null; daily = options.daily || null; lessons = daily ? dailyLessons(level, options.met) : level.teach ? [level.teach] : []; Object.assign(state, { level: level.id, best: level.best, turns: 0, taps: 0, hints: 0, stars: 3, lampsLit: 0, canUndo: false }); state.lamps.length = 0; for (let i = 0; i < level.lamps.length; i++) state.lamps.push(false); emit('progress', 1);
  }

  const nightOf = (l) => { const all = PLACES.find((p) => p.id === l.place)?.levels || [], i = all.indexOf(l.id); return l.night ?? (i >= 0 ? i / Math.max(1, all.length - 1) : l.id === 'show' ? 0.3 : (l.seed * 0.618) % 1); };   // the night goes on from puzzle to puzzle
  const show = () => { const l = SHOWS[place.id][W < H ? 'tall' : 'wide']; return !hour ? l : (l[hour] ||= { ...l, mood: hour }); };                                 // the arrangement behind the menus
  let hour = '';                                                                    // the mood behind the menus: '' the usual one, else that of a night chapter that was just opened
  /** Puts a level on the water. */
  function arrange(what, up) {
    const kind = kindOf(W, H), changed = shown !== what, old = changed ? null : keepsake(); shown = what; if (changed) turns = what.mirrors.map((m) => m[2]);
    const l = layOut(what, kind), clear = friend.arrange(what === level && !daily ? level.place : '', trust, l, closer(l, frame(l, W, H, wantSafe), W, H, wantSafe), wantSafe); place.bay.trusts = guestsOf; place.arrange(what, kind, turns, up, nightOf(what), clear, memory.boat(l)); lay = place.bay.lay; closing = { ...lay, plan: { ...lay.plan, show: null, pitch: lay.plan.pitch + lay.lift } }; rafts.arrange(changed); joined.arrange(); place.bay.hides = what.id === 'show' ? hiding(lay, [attractPose()], beams()) : null; reward.prepare(); if (phase === 'play') friend.ready(); if (old) putBack(old);
  }
  /** The tablet was turned, or the finer half of the models has come: the same puzzle is put on the water again. The hint that stands, burning lamps and the mirror chosen by keys must be there afterwards. */
  function keepsake() { const { bay, wish } = place, on = wish.mirror && wish.left > 1, r = on && wish.mirror.raft && wish.mirror.spot !== undefined ? wish.mirror : null; return { lamps: bay.lamps.map((l) => [l.glow, l.awake]), hint: !on ? null : r ? { raft: r.raft.k, spot: r.spot, turn: wish.turn } : { mirror: wish.mirror.n, raw: wish.turn + wish.mirror.spin } }; }
  function putBack({ lamps, hint: h }) {
    const { bay, wish } = place; bay.lamps.forEach((l, i) => { [l.glow, l.awake] = lamps[i]; }); others.clear(); guide.drop(); select(state.selected); if (phase !== 'attract') for (let k = 0; k < 4; k++) place.light.shine(4); /* the light is there already: nothing goes out and on again */ if (/finish|over/.test(phase)) place.light.over(); if (!h) return;
    if (h.raft !== undefined) rafts.hint(h); else { const m = bay.mirrors[h.mirror], turn = mod8(h.raw - m.spin); Object.assign(wish, { mirror: m, turn, angle: mirrorAngle(lay, turn), left: 99 }); } wish.wait = 0; wish.glow = 1;
  }
  /** Every beam of the puzzle as it stands now, from end to end. The finish keeps its lanterns away from them. */
  function beams() {
    const { things, source, reach } = place.bay, at = (q) => [q.x, q.y, q.z]; return [[at(source), at(things[0])], ...trace(lay.puzzle, physical()).rays.map(([i, d, hit]) => { const q = things[i], a = lightAngle(lay, d), far = Math.min(60, reach(q.x, q.z, a)); return [at(q), hit >= 0 ? at(things[hit]) : [q.x + Math.cos(a) * far, q.y, q.z + Math.sin(a) * far]]; })];
  }


  // ───────────────────────── the camera ─────────────────────────
  let closing = null;                                                               // the puzzle as the closing shot sees it: as near as the light allows, the village may lie behind the words
  let eye = null, from = null, blend = 1, blendTime = 1;                            // eye: where the camera is now
  const still = reducedMotion ? 0.3 : 1;
  function look(p) { eye = p; const { cam } = place; cam.position.set(p.x, p.y, p.z); cam.rotation.set(p.pitch, p.yaw, 0, 'YXZ'); cam.fov = 2 * Math.atan(H / 2 / p.f) * 360 / TAU; cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  const mix = (a, b, k) => { const o = { w: W, h: H }; for (const n of ['x', 'y', 'z', 'pitch', 'yaw', 'f']) o[n] = lerp(a[n], b[n], k); return o; };
  const glide = (time) => { from = { ...eye }; blend = 0; blendTime = time; };
  /** Playing: everything in view, nearly still, so that a finger always lands where it aims. */
  function playPose() { const p = { ...closer(lay, frame(lay, W, H, safe), W, H, safe) }; p.x += Math.sin(t * 0.115) * 0.10 * still; p.y += Math.sin(t * 0.083 + 1) * 0.06 * still; return p; }
  /** The part of the screen that title and buttons leave free: the upper half on a phone, the right side on a wide screen. */
  const besideWords = (low = 0.45) => (lay.kind === 'tall' ? { top: Math.max(safe.top, H * 0.05), right: safe.right, bottom: Math.max(safe.bottom, H * low), left: safe.left } : { top: Math.max(safe.top, H * 0.05), right: Math.max(safe.right, W * 0.02), bottom: Math.max(safe.bottom, H * 0.07), left: Math.max(safe.left, W * 0.42) });
  /** Behind the menus: a slow swing round the bay. */
  function attractPose() { const shot = lay.plan.attract; return aim(shot.see, { pitch: shot.pitch + Math.sin(t * 0.031 + 1) * 0.018 * still, yaw: shot.yaw + Math.sin(t * 0.045) * shot.swing * still, fov: shot.fov }, W, H, besideWords()); }
  /** Solved: draw back a little; for the long finish so far that the open sea behind the bay comes into view. */
  function finishPose() {
    if (level.first) { // the very first puzzle: the eye goes to the village, to see everybody wake
      const [, vx, vz] = lay.plan.still[0], [sx, sy, sz] = lay.plan.source, see = [[vx - 6, 10.5, vz], [vx + 6.5, 9, vz], [vx, 0, vz + 7], [sx - 1.7, sy + 0.9, sz], [sx + 1.7, sy, sz], ...lay.things.flatMap((q) => [[q.x - 1.3 * q.size, q.y, q.z], [q.x + 1.3 * q.size, q.y, q.z], [q.x, 0, q.z + 1]])]; return mix(playPose(), aim(see, lay.plan, W, H, safe), ease((t - finished - 0.7) / 3.4));
    }
    const { full } = level, k = ease((t - finished - (full ? 0.9 : 0.3)) / (full ? 8.5 : 5)) * (full ? 1 : 0.45), p = playPose(), [back, up, tilt] = (full && lay.plan.endFull) || lay.plan.end; p.z += back * k; p.y += up * k; p.pitch += tilt * k; return p; }
  /** The closing shot, for as long as it takes: the whole shining bay beside the words (on a phone they begin at three fifths of the height), swinging very slowly. */
  function overPose() { const a = (t - finished) * 0.05, p = frame(closing, W, H, besideWords(0.40), Math.sin(a) * 0.05 * still); p.y += Math.sin(a * 1.3) * 0.5 * still; return p; }
  function moveCamera(dt) {
    for (const k in safe) safe[k] = Math.abs(wantSafe[k] - safe[k]) < 0.5 ? wantSafe[k] : damp(safe[k], wantSafe[k], 3, dt);       // the display may come and go: the picture moves over gently
    let p = phase === 'unveil' ? rising(trip.from, trip.t / RISE, lay.plan.roof || lay.plan.source[1] + 3, trip.x) : trip?.stage === 'down' ? falling(attractPose(), trip.t / FALL) : phase === 'attract' ? attractPose() : phase === 'finish' ? (reward.eye?.(finishPose()) || finishPose()) : phase === 'over' ? overPose() : playPose();
    if (blend < 1) { blend = Math.min(1, blend + dt / blendTime); p = mix(from, p, ease(blend)); } const n = !reducedMotion && place.bay.nudge; look(n ? { ...p, x: p.x + n[0], y: p.y + n[1], pitch: p.pitch + n[2] } : p); if (!place.bay.moving) place.trim();         // nudge: a bay may shake or rock the picture a little
  }

  // ───────────────────────── to a bay that has opened ─────────────────────────
  let trip = null, veil = 0;                                                         // trip: the voyage that is under way (voyage.js). veil: how thick the mist of light is
  /** Flies from the bay one sees to another chapter and shows it waking. -> a promise: done when the camera stands there, as behind the menus. A tap, a key or skip() hurries it. If the new bay cannot be fetched, everything is as before and the promise fails. */
  function unveil(id) {
    if (trip) return trip.done; const spot = PLACES.find((p) => p.id === id); if (!spot || !place || !eye) return Promise.reject(new Error('no voyage to ' + id)); const bay = spot.bay || id, mood = LEVELS.find((l) => l.id === spot.levels[0])?.mood || '';
    release(); after = null; select(-1); lesson = null; memo = left = null; place.wish.left = 0; blend = 1; const one = trip = { id, bay, mood, light: lightOf(bay, !!spot.bay), t: 0, age: 0, stage: 'up', from: { ...eye }, x: eye.x * 0.4, fast: reducedMotion, lit: 0 }; one.closed = new Promise((ok) => { one.shut = ok; }); one.landed = new Promise((ok) => { one.land = ok; });
    startLoops(); setLoops({ music: 0.3, hum: 0 }, 1.5); sound.play('lanterns', { volume: 0.45, rate: 0.8 }); sound.play('swell', { volume: 0.5, delay: 0.2 }); go('unveil'); return one.done = travel(one);
  }
  const gone = (one) => { if (dead || trip !== one) throw new Error('the voyage was broken off'); };
  async function travel(one) {
    try {
      let kit, models; if (place.id !== one.bay) { needs(one.bay); kit = (await KITS[one.bay]()).default; const coming = fetchBay(assets + kit.file, kit.split, half()); sound.after?.(coming.catch(() => {})); coming.catch(() => {}); models = await coming; gone(one); } if (one.id !== one.bay) sound.need?.(one.id);
      await one.closed; gone(one); hour = one.mood; if (models) { changeAir(kit.air); changeTune(kit.music); close(); openBay(one.bay, kit, models); painter.resize(W, H, D); } else reward.stop(); arrange(show(), 0); look(falling(attractPose(), 0)); await place.warm(); gone(one);
      Object.assign(one, { stage: 'down', t: 0 }); setLoops({ music: 0.5, harbour: 0.4, hum: 0.05 }); sound.play('rise', { volume: 0.4, delay: 0.3 }); go('attract'); if (models) emit('place', { id: one.bay }); emit('unveil', { place: one.id }); await one.landed; gone(one); trip = null; emit('unveiled', { place: one.id });
    } catch (e) { if (trip === one) { trip = null; if (place) attract(); } throw e; }
  }
  /** Every puzzle is solved: from bay to bay, all of them awake, and at the end home to the harbour, where the whale comes. It goes on until skip(), quit() or load(); hands are free for the card over it. -> a promise: done at home, or when it was ended. */
  function finale() {
    if (tour) return tour.done; const days = PLACES.filter((p) => !p.bay).map((p) => p.id), k = days.indexOf(place?.id), way = [...days.slice(k + 1), ...days.slice(0, k + 1)].filter((id) => id !== 'harbour').concat('harbour'), one = tour = { rest: 0, ok: null };
    const card = `${assets}all-${W < H ? 'tall' : 'wide'}.webp`; if (postcard?.of !== card) new THREE.TextureLoader().loadAsync(card).then((t) => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; postcard?.t.dispose(); postcard = { of: card, t }; }).catch(() => {});
    return one.done = (async () => { for (const id of way) { try { await unveil(id); } catch (e) { if (dead || tour !== one) return; } if (tour !== one) return; if (id !== 'harbour') await new Promise((ok) => { one.rest = STAY; one.ok = ok; }); if (tour !== one) return; } if (place?.id === 'harbour') reward.begin(true, {}); })();
  }
  const STAY = 3.4; let tour = null, postcard = null;                                 // STAY: seconds in every bay before it goes on. postcard: the picture of all bays (dev/lantern-bay/postcard.mjs)
  function endTour() { if (!tour) return; const { ok } = tour; tour = null; ok?.(); }
  /** One moment of the voyage. dt: real seconds. */
  function fly(dt) {
    if (tour?.ok && !trip && (tour.rest -= dt) <= 0) { const { ok } = tour; tour.ok = null; ok(); } const one = trip; if (!one) { if (veil) { veil = Math.max(0, veil - dt / 0.35); painter.setVeil(veil); } return; } one.age += dt; one.t += dt * (one.fast ? 4 : 1);
    if (one.stage === 'up') { veil = Math.max(veil, ease((one.t - RISE + SHUT) / SHUT)); if (one.t >= RISE) { veil = 1; one.stage = 'through'; one.shut(); } }
    else if (one.stage === 'down') { veil = 1 - ease(one.t / 0.9); if (one.t >= FALL) { place.lift(1); one.land(); one.stage = 'there'; } }
    painter.setVeil(veil, one.light.mist, one.light.curtain, one.age);
  }

  // ───────────────────────── the flow of a game ─────────────────────────
  function attract() {
    noPhoto(); endTour(); if (trip) { hurry(); return; } if (!place) return; left = state.memory; after = null; if (shown !== show()) { if (phase === 'empty') arrange(show(), 1); else after = () => arrange(show(), 0); } release(); reward.stop(); if (eye) glide(2.6); go('attract'); select(-1); lesson = null; startLoops(); setLoops({ music: 0.5, harbour: 0.4, hum: 0.05 }); canvas.style.cursor = '';
  }
  let after = null;                                                                 // what comes up when the old islets have gone under
  function start() {
    if (!level) return; brisk = /finish|over/.test(phase) && !!shown && shown !== level && !daily && shown.id !== 'show' && shown.place === level.place; early.length = 0; place.bay.brisk = brisk; reward.stop(); release(); ended = false; fast = 1; startLoops(); setLoops({ music: 0.42, harbour: 0.45 });
    after = () => fresh(0); left = null; if (eye) glide(brisk ? BRISK.all - 0.15 : OPENING - 0.2); go('opening'); sound.play('rise', { volume: 0.5, delay: brisk ? BRISK.swap * 0.6 : SWAP * 0.8 }); if (reducedMotion) fast = 1.6;
  }
  /** The loaded level as it is at the beginning, or as somebody has left it. */
  function fresh(up) { shown = null; arrange(level, up); clean(); recall(); }
  function recall() {
    if (!memo) return; const [, , hints, taps, time, was, spots, past] = memo; memo = null; turns = was.map(mod8); rafts.recall(spots); place.bay.mirrors.forEach((m, i) => { m.angle = m.goal = mirrorAngle(lay, turns[i] - m.spin); });
    history = past.map(([i, from, cost, raft]) => (raft === undefined ? { i, from, cost } : { i, from, cost, raft })); seconds = time; nudged = time > 75; Object.assign(state, { hints, taps }); count(); resumed = true;
  }
  let resumed = false;
  /** Back to the first position of the loaded level, without a break. */
  function clean() { turns = level.mirrors.map((m) => m[2]); history = []; seconds = 0; Object.assign(state, { turns: 0, taps: 0, hints: 0, stars: 3, canUndo: false }); lesson = null; idle = 0; nudged = false; place.wish.mirror = null; rafts.reset(); guide.reset(); }
  function restart() {
    if (!level || !place) return; reward.stop(); release(); ended = false; memo = left = null; if (shown !== level) arrange(level, 1); if (phase === 'finish' || phase === 'over') glide(0.28); else blend = 1;
    tones.hush(); clean(); place.light.again(); place.bay.mirrors.forEach((m, i) => { point(m, i, 0); m.liftV += 2; m.touch = 0.7; }); place.bay.lamps.forEach((l) => { l.on = l.awake = false; }); place.lift(1); after = null; sound.play('ratchet', { volume: 0.5, rate: 0.8 }); go('play'); ready();
  }
  function ready() { friend.ready(); emit('ready', { level: level.id, resumed }); resumed = false; toLearn = lessons.slice(); if (toLearn.length) teach(toLearn.shift()); }
  const teach = (key) => { lesson = { key, age: 0 }; emit('hint', { key, kind: inputKind }); };
  const mouse = { x: null, y: 0, far: 0 }, moved = (e) => { if (e.type !== 'hover') return 0; if (mouse.x !== null) mouse.far += Math.hypot(e.px - mouse.x, e.py - mouse.y); mouse.x = e.px; mouse.y = e.py; return mouse.far; };          // how far the mouse has gone since the last key
  /** What the player uses now: 'touch', 'mouse' or 'keys'. A sentence that is on the screen and has another wording for it is said again. */
  function input(kind) { mouse.far = 0; if (kind === inputKind) return; inputKind = kind; if (lesson && BY_HAND.test(lesson.key)) emit('hint', { key: lesson.key, kind }); }
  const learned = (...keys) => { if (lesson && keys.includes(lesson.key)) { emit('hintDone', { key: lesson.key }); lesson = null; lull = 1.4; } };
  function win() {
    go('finish'); finished = t; release(); select(-1); place.wish.left = 0; flare = 0; for (const l of place.bay.lamps) l.flash = 1; painter.setFlash(1); flash = 1; place.light.runBack(); for (const m of place.bay.mirrors) if (m.incoming !== null) tones.land(m.steps, pan(m.x, m.y, m.z), place.id === 'isle', 0.22, 0.85 * (1 - m.far / Math.max(1, place.light.longest))); tones.chord(0.86); place.bay.hides = hiding(lay, [playPose(), overPose()], beams()); reward.begin(!!level.full, level); wake.begin(); if (lesson) learned(lesson.key);
    result = { level: level.id, daily, won: true, stars: starsFor(state.turns, level.best, state.hints), turns: state.turns, best: level.best, hints: state.hints, full: !!level.full, seconds: Math.round(seconds) }; friend.finish(result.stars === 3); emit('won', result); if (result.stars === 3 && friend.id && stageOf(trust + 1) > stageOf(trust)) emit('guest', { id: friend.id, stage: stageOf(trust + 1) });      // nothing can change any more: whoever leaves now has solved it
  }
  let result = null;
  /** The finish is over, or somebody has seen enough: the closing shot and the card. What the bay is still doing goes on behind it. */
  function finish(early = false) { if (ended) return; ended = true; go('over'); glide(early ? 2.2 : 4.5); emit('end', result); }
  let flash = 0; const blink = (k) => { flash = Math.max(flash, k); };

  // ───────────────────────── turning mirrors ─────────────────────────
  const physical = () => turns.map((n, i) => mod8(n - (i ? 0 : lay.spin)));         // the first mirror stands turned by the spin of the composition
  /** Lets mirror i swing to its position, `by` steps away or the nearest way. Both faces are alike, so half a turn is no turn. */
  function point(m, i, by) { m.goal += by * STEP; const d = mirrorAngle(lay, turns[i] - m.spin) + (m.lean || 0) - m.goal; m.goal += Math.atan2(Math.sin(d * 2), Math.cos(d * 2)) / 2; m.held = false; }
  function clunk(m, volume = 0.7) {
    sound.play('ratchet', { volume, rate: 0.96 + 0.09 * ear(), pan: pan(m.x, m.y, m.z) }); m.liftV += 3.4; m.touch = 1; const { fx, look: { gold } } = place, s = m.size;
    fx.ripple(m.x, m.z, 0.42, 1.9 * s, 2.0, 2.6); fx.ripple(m.x, m.z, 0.26, 1.9 * s, 1.5, 2.6, 0.16);
    for (let i = 0; i < 14; i++) { const a = ear() * TAU, v = 1.4 + ear() * 2.6; fx.spark(m.x + Math.cos(a) * 0.75 * s, m.y - 1.0 * s + ear() * 0.3, m.z + Math.sin(a) * 0.75 * s, Math.cos(a) * v, 1.2 + ear() * 2.8, Math.sin(a) * v, 0.45 + ear() * 0.5, 0.07 + ear() * 0.07, gold, 7); }
  }
  /** The player turns mirror i by some steps. */
  function turn(i, by, how) {
    const m = place.bay.mirrors[i], cost = steps(0, by); if (phase !== 'play' || solved()) { nod(m); return; }                // solved is solved: a finger that taps on too fast spoils nothing
    if (!cost) { point(m, i, 0); return; }                                          // turned all the way round, or let go where it stood
    history.push({ i, from: turns[i], cost }); turns[i] = mod8(turns[i] + by); point(m, i, m.held ? 0 : by); joined.turn(i, by); clunk(m); state.taps += cost; idle = 0; friend.see(m); learned('turn'); if (m.kind === 'shell') learned('look'); if (by < 0 || how === 'drag') learned('drag', 'back', m.raft ? 'across' : 'drag'); if (state.taps > 2) learned('decoy'); if (place.wish.mirror === m) place.wish.left = Math.min(place.wish.left, steps(mod8(turns[i] - m.spin), place.wish.turn) ? 99 : 0.15); if (place.wish.mirror === m && place.wish.left < 1) learned('ghost'); count(); guide.turned(i, place.wish.mirror === m && place.wish.left < 1);
  }
  const solved = () => phase === 'play' && trace(lay.puzzle, physical()).lit === lay.puzzle.all;
  const nod = (m) => { m.vel = Math.min(m.vel + 0.9, 0.9); m.liftV += 3; m.touch = 0.8; sound.play('ratchet', { volume: 0.3, rate: 0.82 + 0.09 * ear(), pan: pan(m.x, m.y, m.z) }); };
  function undo() { if (phase !== 'play' || !history.length || solved()) return false; release(); const h = history.pop(); if (rafts.undo(h)) { idle = 0; count(); return true; } const m = place.bay.mirrors[h.i], by = mod8(h.from - turns[h.i]); turns[h.i] = h.from; point(m, h.i, by > 4 ? by - 8 : by); joined.turn(h.i, by > 4 ? by - 8 : by); clunk(m, 0.45); state.taps -= h.cost; idle = 0; count(); return true; }
  function count() { state.canUndo = history.length > 0; state.turns = turnsOf(lay.puzzle, physical()); state.stars = starsFor(state.turns, level.best, state.hints); }
  /** Shows the next mirror that stands wrong, and how it should stand. Costs a star, unless the last hint has not been followed yet. bulb: { x, y } where the button is, in CSS pixels; a spark flies from there to the mirror. */
  function hint(bulb) {
    if (phase !== 'play') return false; const a = advice(lay.puzzle, physical()); if (!a) return false; const isle = a.island !== undefined, m = isle ? rafts.target(a) : place.bay.mirrors[a.mirror], { wish } = place, move = isle || a.raft !== undefined, again = move ? rafts.hint(a) : wish.mirror === m && wish.turn === a.turn && wish.left > 0;
    if (!again) { state.hints++; count(); } if (!move) Object.assign(wish, { mirror: m, turn: a.turn, angle: mirrorAngle(lay, a.turn), left: 99 }); if (isle) wish.mirror = null; wish.wait = reducedMotion || (again && wish.glow > 0.5) ? 0 : move ? FLY * 2 : FLY; guide.point(bulb && Number.isFinite(bulb.x + bulb.y) ? [bulb.x, bulb.y] : bulbAt(), m, move ? wish.mirror : null); sound.play('hint', { volume: 0.5, pan: pan(m.x, m.y, m.z) }); learned('stuck'); idle = 0; emit('hinted', { mirror: a.mirror, hints: state.hints }); if (!told && !move) { told = true; teach('ghost'); } return true;
  }
  /** Where the bulb usually is: right of the middle of the lower edge, in the part that the buttons cover. */
  const bulbAt = () => { const low = Math.max(wantSafe.bottom, 60); return W >= H ? [W / 2 + low * 1.41, H - low * 0.69] : [W / 2 + low * 0.93, H - low * 0.5]; };
  let told = false;                                                                 // has the image of light been explained?
  /** The same for somebody who is lost, unasked and for nothing (guide.js). */
  function image(a) { if (a.raft !== undefined || a.island !== undefined) return; const m = place.bay.mirrors[a.mirror]; Object.assign(place.wish, { mirror: m, turn: a.turn, angle: mirrorAngle(lay, a.turn), left: 99, wait: 0 }); sound.play('hint', { volume: 0.35, pan: pan(m.x, m.y, m.z) }); told = true; teach('ghost'); }
  const guide = makeGuide({ THREE: painter.THREE, get place() { return place; }, get phase() { return phase; }, get order() { return level && level.place === 'harbour' && level.id !== 'daily' ? orderOf(level) : -1; }, advise: () => advice(lay.puzzle, physical()), image, sound, pan, calm: reducedMotion, get lesson() { return lesson?.key; }, back() { const g = goalOf(lay.puzzle), now = physical(); return g ? place.bay.mirrors.find((m) => mod8(g.turns[m.n] - now[m.n]) > 4) : null; }, get eye() { return eye; }, focus: painter.setFocus });
  /** The way light comes to a thing that stands still, or would come: from the lit neighbour, else from the nearest mirror in line with it. */
  function arriving(p) {
    if (p.incoming !== null) return p.incoming; const { hits, things } = lay.puzzle; let best = null, score = 1e9; for (let i = 0; i < things.length; i++) for (let d = 0; d < 8; d++) if (hits[i * 8 + d] === p.i) { const q = place.bay.things[i], far = Math.hypot(q.x - p.x, q.z - p.z) + (q.incoming !== null ? 0 : 500) + (q.kind === 'mirror' ? 0 : 200); if (far < score) { score = far; best = d; } }
    return best === null ? -TAU / 4 : lightAngle(lay, best);
  }
  const orderOf = (l) => { const i = PLACES.find((p) => p.id === 'harbour').levels.indexOf(l.id); return i < 12 ? i : -1; };

  // ───────────────────────── hands ─────────────────────────
  let grab = null;
  /** Mirrors on rafts have hands of their own (raft-hand.js); every hook here does nothing in a puzzle without rafts. */
  const hands = { get place() { return place; }, get lay() { return lay; }, get eye() { return eye; }, get phase() { return phase; }, get history() { return history; }, get turns() { return turns; }, state, board, sound, pan, ear, turn, point, pick, hover, select, count, learned, busy: () => !!grab, cursor: (c) => { canvas.style.cursor = c; } };
  /** Rafts lie elsewhere or gardens have turned: from now on another board counts (rafts.js). part: 'rafts' or 'islands', spots: how all of that kind stand. */
  const joint = {}; function board(part, spots) { joint[part] = spots; const f = lay.puzzle.fleet, of = (name) => (joint[name]?.length === f[name].length ? joint[name] : f[name].map(() => 0)); lay.puzzle = f.board(f.at ? [...of('rafts'), ...of('islands')] : spots); }
  /** Turning islands have theirs in garden-hand.js. */
  const rafts = eitherHand(makeGardenHand(hands), makeRaftHand(hands), () => lay?.puzzle.fleet);
  /** Mirrors on one rope turn together (pair-hand.js); nothing happens here in a puzzle without pairs. */
  const joined = makePairHand({ get place() { return place; }, get lay() { return lay; }, get turns() { return turns; }, sound, pan, ear, point, learned });
  function pick(px, py, room) {
    let best = null, score = 1;
    for (const m of place.bay.mirrors) { const a = touchArea(eye, m), size = Math.max(room, a.r * 1.12), k = clamp((py - a.y) / Math.max(1, a.foot - a.y)), s = Math.hypot(px - a.x, py - lerp(a.y, a.foot, k)) / size; if (s < score) { score = s; best = m; } } return best;
  }
  /** A second thumb on another mirror, while the first still rests on one, is a tap of its own. -> true when the event was for it */
  const others = new Map();
  function second(e) {
    if (others.has(e.id)) { const o = others.get(e.id); if (e.type === 'up') { others.delete(e.id); turn(o.m.n, 1, 'tap'); } else if (e.type === 'move' && Math.hypot(e.px - o.x, e.py - o.y) > 26) others.delete(e.id); return true; }
    const held = grab ? { id: grab.id, m: grab.m } : rafts.holds; if (e.type !== 'down' || !held || e.id === held.id || e.kind === 'mouse') return false; const m = pick(e.px, e.py, 34); if (m && m !== held.m && phase === 'play' && !solved() && !lay.puzzle.mates?.[held.m.n].some(([q]) => q === m.n)) { others.set(e.id, { m, x: e.px, y: e.py }); m.touch = Math.max(m.touch, 0.6); } return true;
  }
  /** A tap on something that cannot be turned: it shows what it does with light. The lamp of the tower blinks. Everything else is water. */
  function ask(e) {
    let best = null, score = 1; for (const q of place.bay.things) { if (q.kind === 'mirror') continue; const a = touchArea(eye, q), s = Math.hypot(e.px - a.x, e.py - clamp(e.py, a.y, a.foot)) / Math.max(q.kind === 'lamp' ? 30 : 26, a.r); if (s < score) { score = s; best = q; } }
    const f = friend.touch(eye); if (f && !best && Math.hypot(e.px - f.x, e.py - f.y) < Math.max(26, f.r * 1.15)) { friend.tap(); return; }
    if (best && best.kind === 'gate') { guide.gate(best); return; } if (best && best.kind !== 'lamp') { guide.crystal(best, arriving(best)); return; }
    const o = place.bay.source, [x, y, far] = toScreen(eye, o.x, o.y, o.z); if (!best && Math.hypot(e.px - x, e.py - y) < Math.max(30, 1.6 * eye.f / far)) { flare = 0.9; sound.play('window', { volume: 0.16, rate: 0.75, pan: pan(o.x, o.y, o.z) }); guide.missed(); return; }
    splash(e); const gate = best && !best.awake && place.bay.things.find((q) => q.kind === 'gate' && place.bay.lamps[q.value] === best); if (gate) guide.gate(gate, true); else guide.missed(best);
  }
  /** Lets go without turning: the mirror swings back. */
  function release() { others.clear(); rafts.release(); if (grab) { const { m } = grab; grab = null; point(m, m.n, 0); } }
  function hover(m) { for (const q of place.bay.mirrors) q.hover = q === m ? 1 : 0; canvas.style.cursor = m ? 'pointer' : ''; }
  function select(i) { state.selected = i; if (place) place.bay.mirrors.forEach((m, n) => { m.chosen = n === i ? 1 : 0; }); }
  /** No dead taps: the water answers. */
  function splash(e) { const c = place.cam, p = at.set(e.x * 2 - 1, 1 - e.y * 2, 0.5).unproject(c).sub(c.position), k = (place.sea - c.position.y) / p.y; if (!(k > 0 && k < 120)) return; p.multiplyScalar(k).add(c.position); sound.play('surface', { volume: 0.10, rate: 2.2, pan: clamp(e.x * 1.2 - 0.6, -0.7, 0.7) }); place.fx.ripple(p.x, p.z, 0.5, 0.1, 1.8, 2.8); place.fx.ripple(p.x, p.z, 0.3, 0.05, 1.4, 2.8, 0.18); }

  function pointer(e) {
    if (trip) { if (e.type === 'down') skip(); return; } if (!place || paused || !eye) return; if (e.kind && (e.type === 'down' || inputKind !== 'keys' || moved(e) > 150)) input(e.kind === 'mouse' ? 'mouse' : 'touch');       // a mouse that is only pushed aside does not end playing with the keys
    if (e.type === 'down' && phase === 'opening' && brisk && !after) { const m = pick(e.px, e.py, e.kind === 'mouse' ? 24 : 34); if (m) { early.push([m.n, e.button === 2 ? -1 : 1]); m.touch = 1; return; } }        // it has not even come up, but it is meant
    if (e.type === 'down' && skip()) return; const playing = phase === 'play';
    if (e.cancel) { release(); return; }                                                          // the phone took the finger away (home swipe, a call): nothing turns
    if (second(e) || rafts.pointer(e)) return;
    if (e.type === 'hover') { if (!grab) hover(playing ? pick(e.px, e.py, 24) : null); return; } if (e.type === 'leave') { hover(null); return; }
    if (e.type === 'down') {
      if (phase === 'attract' || grab) return; select(-1); const m = pick(e.px, e.py, e.kind === 'mouse' ? 24 : 34); if (!m) { if (playing && !solved()) ask(e); else splash(e); return; }
      if (e.button === 2) { turn(m.n, -1, 'click'); return; } if (e.button) return; if (!playing || solved()) { nod(m); return; } guide.held();
      grab = { id: e.id, m, x: e.px, y: e.py, from: m.goal, moved: false, notch: 0, reach: clamp(touchArea(eye, m).r, 48, 84) * (m.kind === 'shell' ? 1.6 : 1) }; m.touch = Math.max(m.touch, 0.6); m.lift = -0.03; return;
    }
    if (!grab || e.id !== grab.id) return; const { m } = grab, dx = e.px - grab.x;
    if (e.type === 'move') {
      if (!grab.moved && Math.abs(dx) < 8) return; if (!grab.moved) { grab.moved = true; grab.x += Math.sign(dx) * 8; m.held = true; if (e.kind === 'mouse') canvas.style.cursor = 'grabbing'; }
      m.goal = grab.from - (e.px - grab.x) / grab.reach; const n = Math.round((m.goal - grab.from) / STEP); if (n !== grab.notch) { grab.notch = n; sound.play('ratchet', { volume: 0.22, rate: 1.35 + 0.1 * ear(), pan: pan(m.x, m.y, m.z) }); m.liftV += 0.8; }      // the front of the disc follows the finger
    }
    if (e.type === 'up') { const g = grab; grab = null; if (g.moved) { turn(m.n, g.notch || (Math.abs(dx) > 14 ? -Math.sign(dx) : 0), 'drag'); m.held = false; }         /* a short pull is meant as one step */ else turn(m.n, 1, 'tap'); if (e.kind === 'mouse') hover(pick(e.px, e.py, 24)); }
  }

  function key(name, down, shift) {
    if (/left|right|up|down|next|action|enter/.test(name)) input('keys');              // also a key that is let go, a key behind the menus and the one that hurries the opening: all of them say who is playing
    if (trip) { if (down) skip(); return; } if (!down || !place || paused) return; if ((phase === 'opening' || /action|enter/.test(name)) && skip()) return; if (phase === 'attract') return;
    if (name === 'undo') { undo(); return; } if (name === 'hint') { hint(); return; } if (name === 'reload') { restart(); return; } if (phase !== 'play') return; const { mirrors } = place.bay;
    if (state.selected < 0) { if (/left|right|up|down|next|action|enter/.test(name)) { hover(null); select(advice(lay.puzzle, physical())?.mirror === 0 ? 0 : wayOf(lay.puzzle, physical()).at(-1)); } return; }        // the first key only shows where you are
    if (rafts.key(name)) return;
    if (name === 'left') turn(state.selected, -1, 'key'); else if (name === 'right' || name === 'action' || name === 'enter') turn(state.selected, 1, 'key');
    else if (name === 'up' || name === 'down' || name === 'next') { // from the far mirrors to the near ones and round again
      const order = mirrors.slice().sort((a, b) => a.z - b.z || a.x - b.x).map((m) => m.n), i = order.indexOf(state.selected), by = name === 'up' || (name === 'next' && shift) ? -1 : 1; select(order[(i + by + order.length) % order.length]); sound.play('window', { volume: 0.16, rate: 1.5 });
    }
  }
  /** The rest of the voyage in a moment. */
  function hurry() { trip.fast = true; if (trip.stage === 'down') trip.t = Math.max(trip.t, FALL - 1.4); }
  /** Any touch or key hurries the opening along. In the finish a tap goes to the card, but not in the first 0.4 seconds, in which somebody may still be tapping at the puzzle. now: without waiting (the pause or the back button). */
  function skip(now = false) { if (tour && !now) return false; endTour(); if (trip) { hurry(); return true; } if (phase === 'opening') { fast = 9; return true; } if (phase === 'finish' && (now || t - finished > 0.4)) { finish(true); return true; } return false; }

  // ───────────────────────── every frame ─────────────────────────
  let brisk = false; const early = [];                                               // brisk: this puzzle follows another of the same chapter. early: taps on mirrors that were still rising: [mirror, steps]
  function opening(dt) {
    const { all, swap, hands } = brisk ? BRISK : { all: OPENING, swap: SWAP, hands: OPENING };
    dt *= fast; if (fast > 2 && blend < 1) blend = Math.min(1, blend + dt / blendTime);
    if (after) { place.lift(Math.max(0, place.bay.up - dt / swap * 1.05)); if (clock >= swap || place.bay.up <= 0) { const f = after; after = null; f(); clock = Math.max(clock, swap); } } else place.lift(Math.min(1, place.bay.up + dt / (all - swap - (brisk ? 0 : 0.5))));
    clock += dt; if (clock >= hands && !after && (brisk || place.bay.up >= 1)) { fast = 1; go('play'); ready(); for (const [i, by] of early.splice(0)) turn(i, by, 'tap'); }
  }
  /** While somebody only looks and thinks, phones draw the reflection every other picture (painter.js). Not while a mirror, a raft, a garden or a shell moves, a beam or a lamp changes, a finger is down or the camera travels, and not for six tenths of a second after that. */
  let quiet = 0, where = 0; function rests(real) {
    const { bay, light } = place, now = bay.mirrors.reduce((n, m) => n + m.x + 1.7 * m.z + 2.3 * m.angle, 0), still_ = Math.abs(now - where) < 0.0004; where = now;
    const yes = phase === 'play' && !paused && !trip && blend >= 1 && bay.up === 1 && !grab && !rafts.holds && rafts.still && still_ && flash < 0.01 && !light.busy && !guide.busy && (rafts.garden?.list || []).every((g) => g.nod < 0 && Math.abs(g.dipV) < 0.04) && rafts.list.every((r) => Math.abs(r.dipV || 0) < 0.04 && Math.abs(r.swayV || 0) < 0.04) && bay.mirrors.every((m) => !m.held && Math.abs(m.vel) < 0.02 && Math.abs(m.liftV) < 0.02) && bay.lamps.every((l) => l.flash < 0.02 && (l.glow === 0 || l.glow === 1));
    quiet = yes ? quiet + real : 0; place.rest = quiet > 0.6;
  }
  function update(real) {
    if (place) place.rest = false; if (photo.on) { photo.step(real); return; } if (!paused) fly(real); if (!place || trip?.stage === 'through') return; slow = damp(slow, paused ? 0.07 : 1, 9, real); const dt = real * slow; t += dt; U.uTime.value = t; place.fx.begin(); flash = damp(flash, 0, 2.2, dt); painter.setFlash(flash);
    if (phase === 'opening') opening(dt); else { clock += dt; if (phase === 'play' && place.bay.up < 1) place.lift(Math.min(1, place.bay.up + dt / (BRISK.all - BRISK.swap))); if (trip?.stage === 'down') { if (place.bay.up < 1) place.lift(Math.min(1, trip.t / 1.1)); } else if (phase === 'attract' && (after || place.bay.up < 1)) { if (after) { place.lift(Math.max(0, place.bay.up - dt / SWAP)); if (place.bay.up <= 0) { const f = after; after = null; f(); } } else place.lift(Math.min(1, place.bay.up + dt / 1.6)); } }
    if (phase === 'play' && !paused) { seconds += dt; idle += dt; if (auto) play(dt); const lost = guide.order < 0 && !state.hints && ((idle > 40 && state.taps > level.best + 2) || (!nudged && ((seconds > 75 && state.taps > level.best * 2 + 6 && idle > 1.5) || (state.taps > level.best * 2 + 30 && idle > 0.25))));
      if (lesson) { lesson.age += dt; if (lost && lesson.key !== 'stuck') { toLearn.unshift(lesson.key); idle = -80; nudged = true; teach('stuck'); } else if (lesson.key === 'stuck' && lesson.age > 14 && toLearn.length) learned('stuck'); } /* also somebody who does not understand the lesson hears of the bulb; afterwards the lesson comes again */ else if (toLearn.length) { if ((lull -= dt) < 0) { const key = toLearn.shift(); if (key !== 'prism' || !place.bay.prisms.some((p) => p.on)) teach(key); } } else if (lost) { idle = -80; nudged = true; teach('stuck'); } }
    const { bay, light, wish } = place; if (wish.mirror) wish.px = touchArea(eye, wish.mirror).r; const shining = (phase !== 'opening' || clock > OPENING - 0.75) && !(trip?.stage === 'down' && trip.t < 1); rafts.update(dt); joined.follow(); guide.update(dt); light.shine(dt, shining && bay.up > 0.98);
    place.moveMirrors(t, dt); const done = phase === 'finish' || phase === 'over' || phase === 'unveil';
    const lit = place.moveLamps(t, dt, done, (l, n) => { if (phase === 'attract' && !trip) return; if (!done && !trip) emit('lamp', { lit: n, lamps: bay.lamps.length }); sound.play('lamp', { volume: 0.7, rate: BELL * LAMP_NOTES[Math.min(n, 4) - 1], pan: pan(l.x, l.y, l.z) }); flash = Math.max(flash, 0.6); friend.lamp(l); place.bay.late = l.n; learned('through', 'colour', 'again', 'mix'); });
    const ours = shown === level && phase !== 'attract'; state.lampsLit = ours ? lit : 0; for (let i = 0; i < state.lamps.length; i++) state.lamps[i] = ours && bay.lamps[i].awake; if (phase === 'play' && bay.prisms.some((p) => p.on)) learned('prism'); if (/^(gate|order)$/.test(lesson?.key) && phase === 'play' && bay.things.some((q) => q.kind === 'gate' && q.open > 0.6)) learned('gate', 'order'); if (lesson?.key === 'lens' && phase === 'play' && bay.things.some((q) => q.kind === 'lens' && q.on)) learned('lens'); if (/^(shell|mouth)$/.test(lesson?.key) && phase === 'play' && bay.things.some((q) => q.kind === 'shell' && q.carry > 0.9)) learned('shell', 'mouth');
    if (phase === 'play' && lit === bay.lamps.length && !grab && rafts.still && bay.mirrors.every((m) => Math.abs(m.goal - m.angle) < 0.012 && Math.abs(m.vel) < 0.12) && trace(lay.puzzle, physical()).lit === lay.puzzle.all) win();
    if (phase === 'finish') { if (light.home && !flare) flare = 1; if (t - finished > (level.full ? reward.long || 11 : level.first ? 6.2 : reward.short || 3.4)) finish(); } if (flare > 0.001) flare = damp(flare, 0, 1.6, dt); else if (phase !== 'finish') flare = 0; if (wish.left <= 0 && wish.glow < 0.02) wish.mirror = null;
    U.uWoke.value.set(bay.last.x, bay.last.z, /finish|over/.test(phase) ? (t - finished - 0.5) * WAVE : -99, 0); reward.update(t, dt, phase === 'attract'); wake.move(/finish|over/.test(phase) ? t - finished : -1); if (phase === 'unveil') dawn(place.fx, trip.light, ease((trip.t - 0.1) / 1.3), trip.age, trip.x, place.id === 'isle' ? 0.3 : 1); light.draw(t, painter.tier.motes); place.moveRest(t, dt, flare); rafts.draw(t, dt); friend.move(t, dt, phase === 'play' && bay.up === 1); memory.move(t, dt, phase !== 'attract'); place.fx.update(dt); place.fx.end(); hearLight(dt); moveCamera(dt); rests(real);
  }
  /** A good player, for tests and trailers: always the next mirror that stands wrong, the short way round. */
  function play(dt) { autoWait -= dt; if (autoWait > 0) return; const a = advice(lay.puzzle, physical()); if (!a) return; if (a.raft !== undefined || a.island !== undefined) { if (a.raft !== undefined) rafts.move(a.raft, a.spot); else rafts.turn(a.island, a.spot); autoWait = 1.5; return; } const by = mod8(a.turn - physical()[a.mirror]); turn(a.mirror, by > 4 ? -1 : 1, 'auto'); autoWait = steps(0, by) > 1 ? 0.42 : 0.95; }

  const photo = makePhoto({ get place() { return place; }, get eye() { return eye; }, get lay() { return lay; }, look });
  let turned = false;                                                               // the window has changed while the photo mode was on: the bay is laid out for it afterwards
  function noPhoto() { photo.set(false); if (turned) { turned = false; resize(W, H, D); } }
  function resize(w, h, d) {
    W = w; H = h; D = d; painter.resize(w, h, d); if (photo.on) { turned = true; photo.lens(w, h); return; } Object.assign(safe, wantSafe); if (!place) return;
    if (lay && kindOf(w, h) !== lay.shape) { release(); arrange(shown.id === 'show' ? show() : shown, 1); if (after) after = null; if (phase === 'opening' && shown !== level) fresh(1); blend = 1; } moveCamera(0);
  }
  /** One picture for somebody to share, drawn at once: the whole shining bay in the middle of what safe leaves free. Read the canvas straight afterwards, then portrait(false). */
  let posed = null; function portrait(on = true, safe = {}) {
    if (!place || !eye) return; if (tour && postcard && on) { const { top = 0, left: l = 0 } = safe; painter.drawPicture(postcard.t, [l / W, top / H, 1 - 2 * l / W, 1 - 2 * top / H]); return; } if (trip?.stage === 'through') { painter.drawVeil(); return; } if (on) { posed ||= { ...eye }; const o = { top: 0, right: 0, bottom: 0, left: 0, ...safe }; look(frame(closing, W, H, { ...o, bottom: o.bottom - 0.42 * Math.max(0, o.bottom - o.top) }));          /* the words begin softly: the water in front of the lowest islets may lie under them, and everything gets larger */ } else if (posed) { look(posed); posed = null; } place.trim(); painter.render(place, true);
  }

  const lost = (e) => { e.preventDefault(); emit('lost'); }; canvas.addEventListener('webglcontextlost', lost);
  painter.resize(W, H, D);
  return {
    levels: LEVELS, places: PLACES, multi: true, mouseLook: false, get usesTab() { return phase === 'play' || phase === 'opening'; }, state,          // behind the menus Tab belongs to the page
    load, attract, start, restart, reset: restart, quit: attract, skip: () => { skip(true); }, unveil, finale, setLit, portrait, undo, hint, pointer, key, input, update,
    setPaused(yes) { if (paused === !!yes) return; paused = !!yes; if (paused) tones.hush(); release(); for (const k in loops) loops[k].set({ volume: paused ? 0 : level_[k] }, paused ? 0.4 : 0.9); },
    /** The photo mode (photo.js), while the game is paused: photo(true) stops all time, photoMove(dx, dy) pulls the picture along by so many CSS pixels, photoZoom(1.1) comes a tenth closer, photo(false) puts the camera back. */
    photo(on) { if (on) photo.set(true); else noPhoto(); }, photoMove(dx, dy) { photo.move(dx, dy); }, photoZoom(k) { photo.zoom(k); },
    autoplay(on) { auto = !!on; autoWait = 0.8; },
    render() { if (trip?.stage === 'through') painter.drawVeil(); else if (place) painter.render(place); },
    resize,
    setQuality(q) { painter.setQuality(q); place?.setDetail(); painter.resize(W, H, D); fetchHalf(); },
    setSafe(s) { for (const k in safe) wantSafe[k] = s?.[k] || 0; if (phase === 'empty' || phase === 'attract' && clock < 0.5) Object.assign(safe, wantSafe); },
    info: () => ({ calls: painter.renderer.info.render.calls, tris: painter.renderer.info.render.triangles, textureMB: +(painter.megabytes(place?.geos || []) + (place?.megabytes() || 0)).toFixed(1), geometries: painter.renderer.info.memory.geometries, textures: painter.renderer.info.memory.textures, sprites: place?.fx.sprites || 0 }),
    dispose() { dead = true; canvas.removeEventListener('webglcontextlost', lost); for (const k in loops) loops[k].stop(0.2); place?.dispose(); postcard?.t.dispose(); painter.dispose(); },
    dev: { rafts, get friend() { return friend; }, get memory() { return memory; }, get place() { return place; }, get lay() { return lay; }, get eye() { return eye; }, get turns() { return turns; }, physical, toScreen: (x, y, z) => toScreen(eye, x, y, z), touch: (i) => touchArea(eye, place.bay.mirrors[i]) },           // for the tests only
  };
}
