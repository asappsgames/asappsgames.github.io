// Race to Sunrise: a night street race whose every road ends in the first light. This file is the contract with the page (dev/BRIEF.md) and the conductor.
//
//   levels.js   plain data for the menus            garage.js    the three cars and the five rivals, as numbers
//   roads/*.js  one file per road: shape, walls, light, what stands beside it
//   course.js   turns a road's bends and slopes into places in the world      race.js     the race without pictures, in fixed steps
//   place.js    builds a road (plan, kits, meshes, pictures, shaders)         controls.js thumbs, mouse and keys      ghost.js   recording and playing back a run
//   light.js    the light script and the numbers all shaders share            bodies.js   cars on screen              effects.js spray, sparks, rain, flames
//   picture.js  mirror, world, bloom, speed blur, film curve                  camera.js   all shots                   sounds.js  the list of sounds and the loops
//
// Units are metres and seconds. Along the road: s forward, lat to the right, h up. Three axes: x right, y up, -z forward.
import * as THREE from 'three';
import { LEVELS } from './levels.js';
import { today, suns } from './today.js';
import { CARS } from './garage.js';
import { SOUNDS, Hum } from './sounds.js';
import { Light } from './light.js';
import { World } from './world.js';
import { Picture, QUALITY } from './picture.js';
import { Place } from './place.js';
import { Race, STEP, TIGHT, kmh, goodDriver } from './race.js';
import { Recorder, Ghost } from './ghost.js';
import { Controls } from './controls.js';
import { HeroBody, RivalBodies, GhostBody, fits } from './bodies.js';
import { LIVERIES, ROOFS } from './looks.js';
import { Effects } from './effects.js';
import { Rig } from './camera.js';
import { Turntable } from './turntable.js';
import { Flight } from './flight.js';
import { OPENINGS, plainOpening } from './openings.js';
import { Tape, Film } from './replay.js';
import { Podium } from './podium.js';
import { Finish } from './finish.js';
import { PhotoCam } from './photo.js';
import { Coat } from './coat.js';
import { noisePicture, facadePictures, signPicture } from './pictures.js';
import { model, image, picture, ahead } from './files.js';
import { V3, clamp, lerp, sstep, damp, keyed } from './util.js';

export { SOUNDS };
/** One file per road, fetched when it is first played. */
const ROADS = { r12b: () => import('./roads/r12b.js'), r11b: () => import('./roads/r11b.js'), r12: () => import('./roads/r12.js'), r10b: () => import('./roads/r10b.js'), r11: () => import('./roads/r11.js'), r9b: () => import('./roads/r9b.js'), r10: () => import('./roads/r10.js'), r9: () => import('./roads/r9.js'), r1: () => import('./roads/harbour.js'), r1b: () => import('./roads/r1b.js'), r4b: () => import('./roads/r4b.js'), r5b: () => import('./roads/r5b.js'), r2: () => import('./roads/r2.js'), r2b: () => import('./roads/r2b.js'), r3: () => import('./roads/r3.js'), r3b: () => import('./roads/r3b.js'), r4: () => import('./roads/r4.js'), r5: () => import('./roads/r5.js'), r7: () => import('./roads/r7.js'), r7b: () => import('./roads/r7b.js'), r6: () => import('./roads/r6.js'), r6b: () => import('./roads/r6b.js'), r8: () => import('./roads/r8.js'), r8b: () => import('./roads/r8b.js') };
const THREE_POINTS = [0, 1, 2].map(() => new THREE.Vector3());
const OPENING = 2.9, AGAIN = 1.35, AFTER = 1.95;                                 // seconds to the green light: first start, restart, after the flight

export async function create(ctx) {
  const { canvas, assets, reducedMotion: calm, sound, touch, emit } = ctx, bin = [], keep = (x) => { bin.push(x); return x; };
  if (sound) sound.light = true; // on phones all sounds are opened at 32000 values a second: what these files hold above 16 kHz nobody hears
  const light = new Light(), world = new World(), pic = new Picture(canvas, light, touch), rig = new Rig(calm), effects = new Effects(world, light, calm), hum = new Hum(sound), controls = new Controls(), { U, R } = light;
  let W = ctx.width, H = ctx.height, dpr = ctx.dpr, quality = ctx.quality || 'medium', gone = false;

  // pictures every road uses
  const shared = { noise: noisePicture(pic, keep), facades: facadePictures(pic, keep, ctx.quality === 'high' ? 1024 : 512), signs: signPicture(keep, touch && ctx.quality !== 'high'), rooms: null }; U.uNoise.value = shared.noise; pic.last.uniforms.uFog.value = shared.noise;
  const common = Promise.all([image(assets + (touch && quality !== 'high' ? 'rooms-s.webp' : 'rooms.webp')), model(assets + 'rivals.bin')]).then(([rooms, rivals]) => { shared.rooms = keep(picture(rooms)); shared.rooms.generateMipmaps = true; shared.rooms.minFilter = THREE.LinearMipmapLinearFilter; shared.rivals = rivals; });

  // what is loaded now
  let place = null, level = null, race = null, hero = null, rivals = null, ghostBody = null, ghost = null, token = 0; const bodies = {}, recorder = new Recorder(), waiting = {};
  // what is going on: mode 'idle' | 'attract' | 'table' | 'title' (the flight at the opening) | 'grid' | 'race' | 'after' | 'podium' (the end of a cup)
  let mode = 'idle', paused = false, auto = false, clock = 0, open = 1, debt = 0, opts = {}, hurry = false, endT = 0, ended = false; const state = { phase: 'idle', countdown: 0, place: 0, of: 0, speed: 0, nitro: 0, nitroOn: false, drift: false, driftMetres: 0, time: 0, progress: 0, ghostGap: null, near: 0, hunter: -1, hunterGap: 0, hunterSide: 0, wrongWay: false, boost: 0, inCut: false, air: false, view: 'behind', car: '', rivals: [0, 0, 0, 0, 0], ghost: -1 };
  const hints = {}, P = new V3(), skid = [0, 0], still = { s: 0, lat: 0, v: 0, latV: 0, psi: 0, pitch: 0, roll: 0, hv: 0, spin: 0, wheel: 0.0, wing: 0.55, tilt: 0.02 }, rest = { air: false, landT: 99, brake: 0, burn: 0, pop: 0, heat: 0.2, hot: 0, drift: 0, scrape: 0, aqua: 0, v: 0, s: 0, lat: 0, rpm: 0.28, slip: 0, slipOf: -1, latV: 0, psi: 0, scrapeSd: 1 };

  // hints: one at a time. hints: 1 stands, 2 over. tip: the one that stands, since and until when; told: how often each came in this race; can: what this person has done by himself since the page was opened
  const can = {}, lesson = { tip: null, at: 0, end: -9, last: null, told: {}, steered: 0, showOff: 0 };
  const say = (key) => { hints[key] = 1; lesson.tip = lesson.last = key; lesson.at = race.time; lesson.told[key] = (lesson.told[key] || 0) + 1; life[key] = (life[key] || 0) + 1; emit('hint', { key, kind: controls.kind || (touch ? 'touch' : 'keys') }); }, hint = (key) => { if (!hints[key] && !auto) say(key); }, hintDone = (key) => { if (hints[key] !== 1) return; hints[key] = 2; if (lesson.tip === key) { lesson.tip = null; lesson.end = race.time; } emit('hintDone', { key }); }, learned = (key) => { if (!can[key]) { can[key] = true; emit('learned', { key }); } hintDone(key); };
  /** How often each lesson has come in this player's life: what the page remembers (options.told: { brake: 1 }), and since then. MOST: more than that never. */
  const life = {}, MOST = { brake: 2 };

  /** The body of a car, loaded once and kept. */
  function body(id) { if (CARS[id].engine) sound?.need?.(CARS[id].engine); return (waiting[id] ||= Promise.all([model(assets + CARS[id].file), image(assets + CARS[id].lines), common]).then(([glb, lines]) => { if (gone) return null; const b = bodies[id] = new HeroBody(world, light, CARS[id], glb, picture(lines, false, true), shared.signs, id); b.calm = calm; b.dress(); b.show(false); return b; }).catch((e) => { delete waiting[id]; throw e; })); }
  /** What the garage adds to a car: wheel faces, the picture of a pattern, things for the roof. Each is fetched when somebody first wants it. */
  const extras = {}, fetched = (name, get) => (extras[name] ||= get(assets + name).catch((e) => { delete extras[name]; throw e; })), sheetOf = (id, look) => { const L = LIVERIES[look?.livery]; return L?.sheet && fits('livery', look.livery, id) ? `livery/${L.sheet}${L.own ? id : ''}.webp` : null; };
  const partsFor = async (id, look) => { const sheet = sheetOf(id, look), [a, b, c] = await Promise.all([look?.wheels && look.wheels !== 'own' ? fetched('wheels.bin', model) : null, sheet && fetched(sheet, (url) => image(url).then((i) => picture(i, false, true))), ROOFS[look?.roof] && fits('roof', look.roof, id) ? fetched('roof.bin', model) : null]); return { faces: a, sheet: b, roof: c }; };
  /** Frees the cars nobody looks at (about 9 MB each): all but these. */
  function forget(...keep) { keep.push(worn?.id, stand.now?.id, stand.next?.id, stand.queue?.id); for (const k in bodies) if (!keep.includes(k)) { bodies[k].dispose(); delete bodies[k]; delete waiting[k]; } const now = [sheetOf(opts.car, opts.look), worn && sheetOf(worn.id, worn.look)]; if (mode !== 'table') for (const k in extras) if (k.startsWith('livery/') && !now.includes(k)) { extras[k].then((t) => t.dispose()); delete extras[k]; } }

  // Who stands on the turntable or behind the start screen: now; next takes its place while a sheet of light runs from nose to tail; queue waits for that. wish: number of the last call of showcase(), an older one that is ready later is ignored
  const stand = { now: null, next: null, queue: null, k: 0, wish: 0 }, view = new Turntable(calm); let frames = 0, since = 0;
  /** A screen has just come up and its car still has to be fetched: the last picture stays for a moment (seconds left), so that neither a wrong car nor an empty road is seen. */
  let hold = 0; const patience = (most) => { if (frames === since) hold = most; };
  /** The car of the player and its clothes, for the road behind the menus: { id, look, parts (null: still being fetched) }. The car of a race is opts.car: a test drive must not change this one, nor this one a race that has been loaded. */
  let worn = null;
  /** This car alone, at once (null: nobody). */
  function alone(b) { stand.now = b; stand.next = stand.queue = null; for (const k in bodies) { bodies[k].u.uSplit.value.set(0, 0, 0, -99); bodies[k].show(bodies[k] === b); } if (b) hero = b; }
  /** This car next, with the sheet of light. */
  const bring = (b) => { stand.queue = b === (stand.next || stand.now) ? null : b; };
  /** Moves the change on. put(body): places a car. */
  function change(h, put) {
    const q = stand; if (q.queue && !q.next) { q.next = q.queue; q.queue = null; q.k = 0; q.next.show(true); q.next.u.uWetCar.value = q.now ? q.now.u.uWetCar.value : 1; } if (q.now) { q.now.tint(h); put(q.now); hero = q.now; } else if (!q.next) put(hero); if (!q.next) return;
    q.next.tint(h); put(q.next); q.k += h / 1.05; const o = q.now || q.next, L = Math.max(o.shape.long, q.next.shape.long) / 2 + 0.45, z = lerp(-L, L, sstep(0, 1, q.k)), n = o.fw, p = o.at, w = -(n.x * p.x + n.y * p.y + n.z * p.z); q.now?.u.uSplit.value.set(-n.x, -n.y, -n.z, w + z); q.next.u.uSplit.value.set(n.x, n.y, n.z, -w - z);
    place.cars.uGlowAt.value.set(p.x - n.x * z, p.y + 0.5, p.z - n.z * z, 0.35); effects.glowK = Math.max(effects.glowK, 3.2 * Math.sin(Math.min(1, q.k) * Math.PI)); if (q.k >= 1) { const later = q.queue; alone(q.next); q.queue = later; }
  }

  // From one picture to the next, a cloud between them: fade.old is a kept picture (another road, whose place is gone already), otherwise act() changes the scene while the cloud covers everything. With fewer movements the old picture simply melts into the new one
  let fade = null; const COVER = 0.27, CLEAR = 0.36, fogC = new V3();
  /** Keeps what is on the screen, and shows it until the next scene runs. */
  function freeze(soft = false) { if (!place || mode === 'idle') return; const old = pic.copy(), h = hold; hold = 0; if (fade) endFade(); render(old); hold = h; fade = { t: 0, old, act: null, from: fog(new V3()), over: false, soft: soft === true }; }
  function wipe(act) { if (calm) { freeze(); act(); } else { if (fade) endFade(); fade = { t: 0, old: null, act, from: null, over: false }; } }
  /** The softest change: the last picture melts into the next scene. */
  function melt(act) { freeze(true); act(); }
  function endFade() { const f = fade; fade = null; if (!f.over) f.act?.(); f.old?.dispose(); const L = pic.last.uniforms; L.uOld.value = null; L.uOldK.value = 0; L.uVeil.value.w = 0; }
  /** Once a picture. */
  function fading(dt) { const f = fade; f.t += dt; if (!f.over && f.t >= COVER) { f.from ||= fog(new V3()); f.over = true; f.act?.(); } if (f.t >= COVER + CLEAR) endFade(); }
  function drawFade() {
    const L = pic.last.uniforms, f = fade, v = L.uVeil.value; if (!f) return; L.uOld.value = f.old?.texture || null; if (calm || f.soft) { L.uOldK.value = f.old ? 1 - sstep(0, COVER + CLEAR, f.t) : 0; return; }
    L.uOldK.value = f.old && f.t < COVER ? 1 : 0; L.uDeep.value = f.t / (COVER + CLEAR); fog(fogC); if (f.from) fogC.lerp(f.from, 1 - sstep(COVER * 0.7, COVER + CLEAR * 0.7, f.t)); v.set(fogC.x, fogC.y, fogC.z, Math.max(mode === 'title' && f.over ? fly.veil : 0, f.t < COVER ? sstep(0, COVER - 0.02, f.t) : 1 - sstep(COVER, COVER + CLEAR, f.t)));
  }

  /** What is on the screen goes on living until everything has been fetched. While the new road is built its last picture stands still, and it goes when attract() or start() has something better. */
  async function load(id, options = {}) {
    // options.today: a day ('2026-12-25'): the road, the car, the rivals and the task of that day, whatever else was asked for (today.js)
    const T = options.today ? today(options.today) : null; if (T) { id = T.road; options = { ...options, car: T.car, solo: T.solo, cast: T.cast, seed: T.seed, steady: !!T.steady, rookie: false, task: T }; }
    const mine = ++token, off = () => mine !== token || gone; let ready; sound?.after?.(new Promise((ok) => { ready = ok; })); /* the sounds of the road are unpacked when it stands, not at the same time: that would be 40 MB on top */ if (!ROADS[id]) throw new Error('no road ' + id); const file = await ROADS[id](); if (off()) return; const o = { car: 'ember', ...options }; let a = 0, b = 0; const tell = () => { if (mine === token) emit('progress', Math.min(1, a * 0.6 + b * 0.4)); }; tell();
    const wantGhost = o.ghost ? Ghost.read(o.ghost, file.road.start) : null, clothes = partsFor(o.car, o.look), cars = [Promise.all([common, clothes]), body(o.car), wantGhost && body(wantGhost.car)].map((p) => Promise.resolve(p).then(() => { b += 1 / 3; tell(); })), fresh = !place || place.road.id !== id, shown = !!place && mode !== 'idle';
    if (shown) { await Promise.all([...cars, fresh && ahead(Place.files(file).map((n) => assets + n), (k) => { a = k * 0.7; tell(); })]); if (off()) return; } const table = mode === 'table'; freeze(); opts = o; mode = 'idle'; hold = 0;
    if (fresh) { if (place) { hum.end(0.2); sound?.leave?.(...(file.road.sounds || [id])); } /* the sounds of the old road, 26 to 45 MB, before the new one is built */ place?.dispose(); place = null; await common; const next = await Place.load({ assets, world, light, painter: pic, shared }, file, (k) => { a = Math.max(a, k); tell(); }); if (off()) { next.dispose(); return; } place = next; Object.assign(place, { calm, fx: effects, hint, hintDone, say: (n, o) => hum.say(n, o), loop: (n, volume, rate) => hum.own(n, volume, rate), kick: (k, side = 0) => rig.kick(k, side, 0) }); { const tune = place.road.music || 'music'; sound?.only?.(tune, tune.replace(/b$/, ''), 'music'); } /* before need(): then the music waits for the small sounds */ for (const set of place.road.sounds || [id]) sound?.need?.(set); effects.use(place); coat.use(place.road); warm.clear(); } a = 1; tell();
    await Promise.all(cars); if (off()) return; level = LEVELS.find((l) => l.id === id) || { id, solo: [0, 0] }; opts.parts = await clothes; if (off()) return; alone(bodies[opts.car]); hero.dress(opts.look, opts.parts); worn ||= { id: opts.car, look: opts.look || {}, parts: opts.parts }; rivals ||= new RivalBodies(world, light, shared.rivals, hero); Object.assign(rivals.mat.uniforms, { uFilm: { value: coat.theirs.value.clone() }, uSoil: coat.soil }); if (opts.view) state.view = rig.setView(opts.view); for (const k in opts.told || {}) life[k] = Math.max(life[k] || 0, opts.told[k]); for (const k of opts.knows || []) can[k] = true;
    race = new Race(place.course, opts.car, { solo: !!opts.solo, rookie: !!opts.rookie, cast: opts.cast, seed: opts.seed ?? 7, steady: !!opts.steady, foe: opts.foe ?? -1 }, happened); ghostBody?.dispose(); ghost = wantGhost; ghostBody = ghost ? new GhostBody(world, light, bodies[ghost.car].glb.geo.ghost) : null; forget(opts.car, ghost?.car);
    clear(OPENING); leaveTable(); pose(0); rig.cut(); shoot(0); await compiled(); if (off()) return; if (fresh || !warm.has(bodies[opts.car]) || ghost) { warmUp(); warm.add(bodies[opts.car]); } setTimeout(() => { ready(); if (mine === token) sound?.after?.(new Promise((ok) => setTimeout(ok, 1900))); }, 300); /* first the small sounds of the road; the music, 20 MB when it is open and twice that while it is being opened, when what the building left behind is gone */ emit('progress', 1); if (table) showcase(worn.id, worn.look, view.kind);
  }
  /** The cars that have been drawn on this road. */
  const warm = new Set();

  /** Orders all programs at once, also those of the mirror and of the last pass, and waits for them together. One after the other the page would stand still for seconds on the first visit (Safari, Firefox). */
  function compiled() { const r = pic.renderer, all = []; world.mirrorPass(true); all.push(r.compileAsync(world.scene, rig.cam)); world.mirrorPass(false); all.push(r.compileAsync(world.scene, rig.cam)); for (const m of pic.made) { pic.full.material = m; all.push(r.compileAsync(pic.post, pic.flatCam)); } return Promise.all(all); }
  /** Draws the road once every few hundred metres where nobody sees it, so that no program, picture or model reaches the GPU for the first time during the race. */
  function warmUp() { const S = race.me, { from, start, finish } = place.road, show = QUALITY[quality]; for (let s = start; s <= finish + 300; s += (finish - start) / 12) { S.s = S.now.s = S.old.s = Math.max(from, s); pose(0); rig.cut(); shoot(0); effects.puff(P.x, P.y, P.z, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0); effects.ray(P.x, P.y, P.z, 0, 1, 0, 0.01, 1, 0, 0, 0); effects.flush(0.001, 1, rig.dir); place.update(0, 0.001, s); hero.H.spin.visible = true; place.window(rig.cam, rig.dir, rig.planes, s, 60, show); pic.render(world, rig.cam, true); pic.renderer.getContext().finish(); } clear(OPENING); pose(0); rig.cut(); shoot(0); }

  /** Everything back to the grid. wait: seconds to the green light. */
  function clear(wait) { place.unwrap(); race.reset(wait); cheer.close(); recorder.reset(); tape.reset(); coat.clean(); film.close(); stage.close(); cam.close(); kept = posed = null; if (rivals) { rivals.mat.uniforms.uKey.value.w = 0; rivals.mat.uniforms.uStudio.value = 0.3; } moment = null; photo = 0; controls.reset(); effects.clear(); debt = 0; endT = 0; ended = false; paused = false; hum.hold(false); hurry = false; place.signal.value = 0; hero.u.uLamp.value = 1; pic.last.uniforms.uFlash.value = 0; for (const k in hints) delete hints[k]; Object.assign(lesson, { tip: null, at: 0, end: -9, last: null, told: {}, steered: 0, showOff: 0 }); rivals.show(!opts.solo); if (ghost) ghost.i = 0; }
  /** Off the turntable: nothing burns, nothing rolls any more. */
  function leaveTable() { rest.burn = rest.burnT = rest.pop = 0; rest.heat = 0.2; still.spin = 0; if (place) place.cars.uDisc.value.w = 0; }

  /** The road behind the menus, with the player's own car. */
  function attract() { if (!place) return; clear(OPENING); leaveTable(); const w = worn?.parts && bodies[worn.id] ? worn : { id: opts.car, look: opts.look, parts: opts.parts }; alone(bodies[w.id]); hero.dress(w.look, w.parts); mode = 'attract'; since = frames; rig.cut(); hum.begin(place.road.bed, CARS[opts.car].engine, place.road.music); }
  /** The car of the race, dressed as it was loaded: in the garage it may have tried on other things. */
  function lineUp() { clear(OPENING); leaveTable(); alone(bodies[opts.car]); hero.dress(opts.look, opts.parts); mode = 'grid'; hold = 0; }
  function start() { if (!place) return; const from = mode, kind = wanted || (flown.has(place.road.id) ? 'short' : 'full'); wanted = null; if (kind !== 'none') freeze(); lineUp(); open = 0; if (from !== 'attract') { clock = 0; rig.cut(); } hum.begin(place.road.bed, CARS[opts.car].engine, place.road.music); if (kind !== 'none') title(kind === 'full'); }
  // the opening: the flight, then the lights. wanted: 'full' | 'short' | 'none' of the menus for the next start; without it a road gets the full one once
  const fly = new Flight(), flown = new Set(), fogA = new V3(), fogB = new V3(); let wanted = null;
  function setOpening(kind) { wanted = kind; }
  function title(full) {
    const id = place.road.id; flown.add(id); mode = 'title'; open = 1; rig.cut(); fly.open(place.course, OPENINGS[id] || plainOpening(place.road), full && !calm, rig.wide); if (calm) { fly.total = 1.7; fly.still = true; } else fly.still = false;
    fogB.set(0, 0, 0); shown(!fly.there); emit('title', { show: true, full: fly.full, seconds: fly.total + (fade ? COVER : 0) });
  }
  /** The cars are only drawn when the camera comes down to them. */
  function shown(on) { hero.show(on); rivals.show(on && !opts.solo); }
  function landed() { if (mode !== 'title') return; fly.close(); shown(true); mode = 'grid'; open = 1; race.wait = AFTER; pic.last.uniforms.uVeil.value.w = 0; emit('title', { show: false }); }
  /** One tap or key: from the flight at once behind the car, from the finish at once to the card. */
  function skip() { if (mode === 'title') { landed(); rig.cut(); } else if (mode === 'after' && !ended) finishLine(); }
  /** The colour of the cloud: the haze of the place, as the screen shows it. */
  function fog(out) { const e = light.shot.exposure, h = U.uHazeA.value, k = U.uSkyMid.value, f = (a, b) => Math.pow(1 - Math.exp(-(a * 0.65 + b * 0.5) * e * 1.25), 1 / 2.2); return out.set(f(h.x, k.x), f(h.y, k.y), f(h.z, k.z)); }
  /** The end of a cup, called after 'end' of its last road: the three best cars on their stages in the sunrise (podium.js). best: the first, second and third, each { rival: number } or { car } for the player. When he is not among them, his car stands beside. */
  async function podium(best) {
    if (!place || (mode !== 'after' && mode !== 'podium') || !Array.isArray(best)) return; const mine = token, run = race; stage.open(best, place, race.rivals, rig, hero.shape.top); for (const o of stage.meshes) o.visible = true; const r = pic.renderer; try { await Promise.race([r.compileAsync(world.scene, rig.cam), new Promise((x) => setTimeout(x, 1500))]); } catch {} if (mine !== token || gone || run !== race || (mode !== 'after' && mode !== 'podium') || !stage.meshes.length) return; if (mode !== 'podium') for (const o of stage.meshes) o.visible = false;
    wipe(() => { if (mode !== 'after' && mode !== 'podium') return; finishLineOver(); mode = 'podium'; scene = stage; place.unwrap(); film.close(); moment = null; coat.clean(); effects.clear(); leaveTable(); rest.v = 0; alone(bodies[opts.car]); rivals.show(true); rivals.at.length = 0; stage.show(); rig.cut(); });
  }
  const finishLineOver = () => { if (!ended) finishLine(); };
  function restart() { if (!place) return; lineUp(); clear(AGAIN); open = 1; rig.cut(); hum.begin(place.road.bed, CARS[opts.car].engine, place.road.music); }
  /** The player's own car and its clothes. Behind the menus it is shown there: before the next picture when they have just come up, otherwise with the sheet of light. While anything else runs it is only remembered. The last call wins. */
  async function setCar(id, look) {
    if (!CARS[id] || gone) return; look ||= {}; if (worn && worn.id === id && JSON.stringify(worn.look) === JSON.stringify(look)) return; const w = worn = { id, look, parts: null }; let b, parts; if (mode === 'attract') patience(1.5); try { [b, parts] = await Promise.all([body(id), partsFor(id, look)]); } catch { if (worn === w) { worn = null; hold = 0; } return; }
    if (!b || worn !== w || gone) return; hold = 0; w.parts = parts; if (mode !== 'attract') return; const same = stand.now === b && !stand.next, now = frames === since; b.dress(look, parts, same && !now); if (now) alone(b); else if (!same) bring(b);
  }
  /** Puts a car on the turntable, in the clothes of look (ids of parts.js; may be called again for the same car while the player tries them on), seen the way the tab of the garage needs it (kind, see turntable.js). The next car takes its place while a sheet of light runs over them; the first one stands there at once, or steps out of the light when it still had to be fetched. */
  async function showcase(id, look, kind) {
    if (!place || !CARS[id]) return; if (mode !== 'table') { clear(OPENING); leaveTable(); alone(null); mode = 'table'; since = frames; rivals.show(false); view.open(); rig.cut(); hum.begin(place.road.bed, CARS[opts.car].engine, place.road.music); } const wish = ++stand.wish; if (!view.look(kind || view.kind)) view.flick(); if (Object.keys(bodies).length > 4) forget(id, opts.car, ghost?.car);
    const clothes = look || (id === opts.car ? opts.look : undefined) || {}; let b, parts; patience(0.5); try { [b, parts] = await Promise.all([body(id), partsFor(id, clothes)]); } catch { return; } if (!b || wish !== stand.wish || mode !== 'table' || gone) return; hold = 0;                     // without the network the car stays that stands there
    const same = stand.now === b && !stand.next; b.dress(clothes, parts, same); worn = { id, look: clothes, parts }; if (!stand.now && !stand.next && frames === since) alone(b); else if (!same || stand.queue) bring(b);
  }

  /* ---------------------------------------------------------------- what the race tells us */
  // film: the best moment again behind the card (replay.js); while it runs, its cars are drawn instead of those of the race, which waits. photo: seconds left of a photo finish
  // scene: what mode 'podium' draws, the stages or the car alone (portrait)
  const tape = new Tape(), film = new Film(tape), stage = new Podium(world, light, calm), cam = new PhotoCam(calm), coat = new Coat(), cheer = new Finish(world, light, effects); let scene = stage; let filmT = 0, rounds = 0, moment = null, photo = 0; const PHOTO = 1.4, snap = { eye: new V3(), aim: new V3(), fov: 40, k: 1 };
  const S = () => (film.on ? film.me : race.me), field = () => (film.on ? film : race), pan = (r) => clamp((r.lat - S().lat) / 4, -0.8, 0.8); let pops = 0;
  function happened(what, a, b, c) {
    const s = S(), { fx } = effects;
    switch (what) {
      case 'light': place.signal.value = a; hum.say('beep', { volume: 0.5 }); break;
      case 'go': place.signal.value = 4; hum.say('go', { volume: 0.7 }); flash(0.3); mode = 'race'; emit('ready'); if (opts.rookie && !can.steer) hint('steer'); break;
      case 'kick': rig.kick(a, b, fx() - 0.5); break;
      case 'slide': slid = race.time; break;
      case 'slideEnd': if (a > 30) { emit('drift', { metres: Math.round(a) }); tape.note({ kind: 'slide', at: race.time - 0.5, from: slid, to: race.time, way: Math.sign(s.drift) || 1, points: Math.min(84, 20 + a * 0.32) }); } break;
      case 'nitro': flash(0.6); rig.kick(0.8, 0, fx() - 0.5); hum.say('nitro', { volume: 0.9 }); if (lesson.showOff !== 1) learned('nitro'); emit('nitro'); break;
      case 'shift': if (pops++ % 2 === 0) hum.say('pop', { volume: 0.35, rate: 0.9 + fx() * 0.3 }); break;
      case 'splash': coat.splash(a); effects.splash(s, a); rig.kick(0.5 * a, 0, fx() - 0.5); hum.say(place.road.splash || 'splash', { volume: 0.4 + 0.5 * a, rate: 0.92 + fx() * 0.16 }); emit('splash'); break;
      case 'wall': effects.wallHit(s, a, b); rig.kick(clamp(b / 9, 0.3, 1.1), a, fx() - 0.5); hum.say('bump', { volume: clamp(b / 12, 0.25, 0.8), pan: a * 0.5 }); emit('hit', { hard: clamp(b / 12, 0, 1) }); break;
      case 'knock': effects.knock(s, a, b, c); rig.kick(0.35 + c * 0.6, b, fx() - 0.5); hum.say('bump', { volume: 0.35 + 0.5 * c, rate: 0.92 + fx() * 0.2, pan: b * 0.5 }); break;
      case 'lip': effects.lip(s); emit('jump'); jumped = race.time; break;
      case 'land': rig.kick(2.2, 0, fx() - 0.5); flash(0.35); hum.say('land', { volume: 1 }); effects.landing(s); emit('land', { clean: a }); if (jumped) tape.note({ kind: 'jump', at: (jumped + race.time) / 2, from: jumped, to: race.time, points: (a ? 56 : 40) + (race.rivals.some((r) => Math.abs(r.s - s.s) < 16) ? 22 : 0) }); jumped = 0; break;
      case 'rivalLand': for (let i = 0; i < 9; i++) effects.sparkAt(a.s - 1.5, a.lat + (fx() - 0.5) * 1.6, 0.06, a.v * 0.75); break;
      case 'rivalSlip': { const d = Math.abs(a.s - s.s); if (d < 90) { hum.say('skid', { volume: 0.5 * Math.exp(-d / 40), pan: pan(a), rate: 1.05 + fx() * 0.2 })?.stop(0.9); effects.skidding(a); } break; }
      case 'signal': horn(a, b); emit('greet', { who: a.i, how: b }); break;
      case 'near': emit('near', { count: race.near, own: b }); tape.note({ kind: 'near', at: race.time, rival: a.i, points: 40 + 26 * clamp((3 - a.closest) / 0.85, 0, 1) + 6 * race.progress }); break;
      case 'pass': hum.say('pass', { volume: clamp(0.25 + Math.abs(a.v - s.v) * 0.04, 0, 0.8), pan: pan(a), rate: 0.9 + fx() * 0.25 }); break;
      case 'cut': if (!a) emit('cut'); break;
      case 'place': { const r = race.rivals.reduce((x, y) => (Math.abs(y.s - s.s) < Math.abs(x.s - s.s) ? y : x)); emit('place', { place: a, was: b, rival: r.i }); if (a < b) { tape.note({ kind: 'pass', at: race.time, rival: r.i, points: 58 + (a === 1 ? 22 : 0) + 14 * race.progress + (Math.abs(r.lat - s.lat) < 2.8 ? 6 : 0) }); } break; }
      case 'sector': emit('sector', { index: a, time: b, gap: ghost ? ghost.gap(b, s.s) : null }); break;
      case 'wrap': { const [x, z] = place.wrap(a); cheer.close(); effects.shift(x, z); rig.shift(x, z); break; }
      case 'out': if (!fade?.out) { wipe(() => { if (race.phase === 'race') { result = null; race.end(); } }); fade.out = true; } break;
      case 'finish': { const d = race.rivals.map((r) => (r.s - s.s) / Math.max(r.v, 30)); lesson.behind = Math.min(...d.filter((x) => x > 0)); lesson.ahead = Math.min(...d.filter((x) => x <= 0).map((x) => -x)); } flash(1.6); hum.say('finish', { volume: 0.9 }); mode = 'after'; controls.release(); endT0 = 0; if (!calm && !race.out && race.gap() < TIGHT) shutter(); moment = calm ? null : tape.best(); filmT = 2.6; rounds = 0; result = numbers(); { const first = !result.out && (opts.solo ? result.stars === 3 : result.place === 1); if (!calm && !race.out) { if (!photo) { race.drag = 0.7; endT0 = first ? 1.75 : 1.3; } else if (first) endT0 = PHOTO + 1.5; if (first) cheer.open(place, hero); } if (result.rival) emit('rival', result.rival); emit('won', result); emit('line', { place: result.place, first }); } break;
    }
  }
  /** Every rival has his own horn: two notes of the start signal, high or low, short or long; signals without a sound only use the lamps. */
  const HORN = [[1.42, 1.79], [0.74, 0.93], [1.12, 1.58], [1.95, 2.34], [0.98, 1.23]];
  function horn(r, how) { const d = Math.abs(r.s - S().s), v = 0.34 * Math.exp(-d / 45), H = HORN[r.i], blow = (t, k = 1) => H.forEach((rate, i) => hum.say('beep', { volume: v * k * (i ? 0.7 : 1), rate, pan: pan(r), delay: t })); if (v < 0.03) return; if (how === 'honk') { blow(0); blow(0.13); } else if (how === 'beep') { blow(0, 0.8); blow(0.2, 0.8); } else if (how === 'flash3') blow(0, 0.7); }
  let slid = 0, jumped = 0, endT0 = 0;
  /** After the line in seconds, without the time a photo finish took. */
  const rolled = () => Math.max(0, endT - (endT0 > PHOTO + 0.8 ? PHOTO : 0));
  /** A photo finish: the camera stands ahead of the first car at the edge of the road, where one sees both beside each other, and time nearly stands still. */
  let pair = null; const V = new V3(), W2 = new V3();
  function shutter() {
    const s = race.me, c = place.course, r = race.rivals.reduce((x, y) => (Math.abs(y.s - s.s) < Math.abs(x.s - s.s) ? y : x)), [a, b] = pair = r.s > s.s ? [r, s] : [s, r], q = a.s + 23, L = c.lane(q, 0, {}), at = (o, v) => { c.place(o.s, o.lat, 0.6, P); return v.subVectors(P, snap.eye); }; let best = 9;
    for (const k of [0.04, 0.96, 0.25, 0.75, 0.5]) { const lat = lerp(L.lo + 0.6, L.hi - 0.6, k); c.place(q, lat, 0.8, snap.eye); at(a, V); at(b, W2); const apart = Math.abs(Math.atan2(V.x * W2.z - V.z * W2.x, V.x * W2.x + V.z * W2.z)), e = Math.abs(apart - 0.13) * (apart < 0.10 ? 3 : 1); if (e < best) { best = e; pair.lat = lat; } }
    c.place(q, pair.lat, 0.8, snap.eye); race.snail = PHOTO; photo = PHOTO; endT0 = PHOTO + 0.9; rig.cut(); expose();
  }
  /** Looks at both, as close as they allow. */
  function expose() {
    const c = place.course, [a, b] = pair, half = (o, v) => { c.place(o.now.s, o.now.lat, 0.55, P); v.subVectors(P, snap.eye); const d = v.length(); v.divideScalar(d); return 2.1 / d; }, x = half(a, V), y = half(b, W2), t = clamp(V.dot(W2), -1, 1), w = (Math.acos(t) + x + y) / 2; snap.aim.copy(V).add(W2).normalize().multiplyScalar(10).add(snap.eye); snap.fov = clamp(rig.fit(17, 1, 2 * Math.tan(w), 0.2), 17, 66);
  }
  /** The picture is taken: back behind the car. */
  function develop() { photo = 0; race.snail = 0; flash(1.0); rig.cut(); }
  /** Behind the card: some seconds of sunrise, the best moment twice from different places, sunrise again. */
  function replay(dt) {
    if (film.on) { if (film.update(dt)) return; const again = rounds % 2; melt(() => { effects.clear(); rig.cut(); if (again) film.open(moment, place, race.rivals, rig, rounds++); else { film.close(); filmT = 9; } }); return; }
    if ((filmT -= dt) > 0) return; melt(() => { place.unwrap(); effects.clear(); rig.cut(); film.open(moment, place, race.rivals, rig, rounds++); });
  }
  const flash = (k) => { pic.last.uniforms.uFlash.value = Math.max(pic.last.uniforms.uFlash.value, calm ? k * 0.4 : k); };

  /** The numbers of the run, taken at the line: nothing changes them any more. The page saves them at 'won' and shows them at 'end'. */
  let result = null; function finishLine() { ended = true; race.drag = 0; emit('end', result); }
  /** What counts for the task of the day, as it stands now. */
  const taskNow = () => ({ time: +race.time.toFixed(3), drift: Math.round(race.driftM), near: race.near, clean: race.hits })[opts.task.task];
  function numbers() {
    const solo = !!opts.solo, [three, two] = level.solo, stars = solo ? (race.time <= three ? 3 : race.time <= two ? 2 : 1) : Math.max(1, 4 - race.place), r = race, out = !!r.out, gap = (x) => (solo || out || !Number.isFinite(x) ? null : +x.toFixed(2));           // out: the race ended before he reached the line; time is then only a guess and nothing to keep
    const T = opts.task, value = T && !out ? taskNow() : null; return { ...(T ? { today: T.day, task: T.task, value, goals: T.goals } : {}), level: level.id, won: T ? !out && suns(T, value, r.time) > 0 : !out && (solo || r.place === 1), out, stars: T ? (out ? 0 : suns(T, value, r.time)) : stars, place: r.place, of: r.of, order: r.rivals.map((_, i) => i).sort((x, y) => r.rivals[y].s - r.rivals[x].s), time: +r.time.toFixed(3), topSpeed: Math.round(kmh(r.top)), drift: Math.round(r.driftM), near: r.near, hits: r.hits, behind: gap(lesson.behind), ahead: gap(lesson.ahead), sectors: r.sectors.map((t) => +t.toFixed(3)), car: opts.car, solo, rival: solo ? null : race.rival, ghostGap: ghost ? +(r.time - ghost.time).toFixed(3) : null, ghost: out ? null : recorder.text(opts.car, place.road.start, r.time) };
  }

  /* ---------------------------------------------------------------- one frame */
  function update(dt) {
    if (!place || mode === 'idle') return; if (cam.on) { cam.update(dt); standHere(cam.shot); hum.set(dt, sounding()); return; } if (hold > 0) { hold -= dt; hum.set(dt, sounding()); return; } if (paused) { rig.hold(dt); hum.set(dt, sounding()); return; } clock += dt; frames++; if (fade) fading(dt); let h = dt, share = 1; const s = S();
    if (mode === 'after' && ended && moment) replay(dt); if (film.on) h = film.h; else if (mode === 'grid' || mode === 'race' || mode === 'after') {
      if (hurry && mode === 'grid') { race.wait = Math.min(race.wait, Math.max(0.5, race.wait - dt * 3)); open = Math.max(open, Math.min(1, open + dt * 2)); }
      debt += dt; h = 0; while (debt >= STEP - 1e-7) { debt -= STEP; let c = controls.step(STEP); if (auto && race.phase === 'race') c = goodDriver(race); if (lesson.showOff === 1) c.fire = true; else if (opts.rookie && race.time < 2.5) c.fire = false; h += race.step(c, calm); if (race.phase === 'race') { recorder.add(race.time, s); tape.add(race, coat.mine.value); } } share = clamp(debt / STEP, 0, 1); race.show(share);
      const t = OPENING - race.wait; if (open < 1) open = Math.max(open, mode === 'grid' ? sstep(OPENING - 1.45, OPENING + 0.5, t) : sstep(-1.45, 0.5, race.time)); if (mode === 'race' && open < 1 && race.time > 0.5) open = 1;
      if (mode === 'race' && !auto) teach(s, h); if (mode === 'after') { endT += dt; if (photo > 0) { if ((photo -= dt) <= 0) develop(); else expose(); } if (!ended && endT > (endT0 || 0.9)) finishLine(); }
    }
    if (mode === 'title') { const on = fly.update(fly.still || (fade && !fade.over) ? 0 : dt); if (fly.still) { fly.k = 0; fly.veil = 0; fly.s = s.s; fly.t += dt; } if (fly.jumped) { rig.cut(); shown(true); } if (!on || (fly.still && fly.t > fly.total)) landed(); }
    if (mode === 'podium') stage.update(dt); const calmly = mode === 'table' || mode === 'podium'; pose(h); effects.trails(h, calmly ? rest : s, hero, calmly ? null : field()); effects.flames(calmly ? rest : s, hero, calmly ? null : field(), clock, hero.flame); effects.vapour(h, calmly ? rest : s, hero); if (mode === 'podium' && !calm && stage.t > stage.late + 0.2) effects.fountain(stage.s - 1.2, 7.4, h);
    skid[0] = skid[1] = s.v > 3 && !calmly ? Math.max(s.drift ? 0.62 : 0, s.landT < 0.35 ? 0.7 : 0, !film.on && race.phase === 'race' && race.time < 1.2 ? 0.55 : 0, s.brake * 0.5, 0.16 * R.uWet.value * (1 - U.uTun.value)) : 0; effects.marks(s, hero, skid);
    shoot(dt); effects.camV.copy(rig.vel); if (cheer.on) { if (mode === 'after' && !film.on) cheer.update(h, s.s); else cheer.close(); } effects.flush(h, field().slow, rig.dir); place.update(clock, h, at()); alive(h, s); hum.set(dt, sounding()); fill(race.me);
  }
  /** What answers the cars beside the road (life.js), and the puddles the others drive through. */
  const PLACES = []; function alive(h, s) {
    const live = mode === 'race' || mode === 'after' || film.on, v = live ? s.v : 0, g = U.uGust.value; g.set(hero.at.x, hero.at.z, hero.fw.x, hero.fw.z); { const l = Math.hypot(g.z, g.w) || 1; g.z /= l; g.w /= l; } U.uBlow.value = damp(U.uBlow.value, calm ? 0.25 * clamp(v / 75, 0, 1.2) : clamp(v / 75, 0, 1.2) * (s.air ? 0.2 : 1), 6, h);
    if (mode === 'race' || (mode === 'after' && !film.on)) coat.update(h, race.progress, race.me.v, R.uRain.value, R.uWet.value, !!race.me.drift); for (const k in bodies) { const u = bodies[k].u; if (bodies[k] === hero) { if (film.on) tape.paint(film.time, u.uFilm.value); else u.uFilm.value.copy(coat.mine.value); u.uSoil.value.copy(coat.soil.value); if (rivals) rivals.mat.uniforms.uFilm.value.copy(film.on ? u.uFilm.value : coat.theirs.value); } else u.uFilm.value.set(0, 0, 0, 0); }
    PLACES.length = 0; if (live) { PLACES.push(s); if (!opts.solo) for (const r of field().rivals) PLACES.push(r); } place.life.update(h, at(), PLACES, v, mode === 'race' || mode === 'after' ? 1 : 0, QUALITY[quality].crowd);
    if (live && place.road.pools && !opts.solo) for (const r of field().rivals) { let q = -1; for (let i = 0; i < place.road.pools.length; i++) { const p = place.road.pools[i], a = (r.s - p[0]) / (p[2] / 2), b = (r.lat - p[1]) / (p[3] / 2 + 0.7); if (a * a + b * b < 1) q = i; } if (q >= 0 && q !== r.pool && r.v > 24 && Math.abs(r.s - s.s) < 130) { effects.splash(r, 0.5); if (Math.abs(r.s - s.s) < 45) hum.say(place.road.splash || 'splash', { volume: 0.16, pan: pan(r), rate: 1.05 }); } r.pool = q; }
  }
  const at = () => (mode === 'table' ? place.road.show.s : mode === 'title' ? fly.s : mode === 'podium' ? scene.s : film.on ? film.near : S().now.s);
  const sounding = () => ({ mode, S: mode === 'table' || mode === 'attract' || mode === 'title' || mode === 'podium' ? rest : race.me, soft: mode === 'table', race, rain: R.uRain.value, tunnel: U.uTun.value, pitch: CARS[opts.car].sound, slow: race.slow, calmMusic: mode === 'attract' || mode === 'table' || mode === 'podium' });

  function pose(h) {
    const c = place.course; if (mode === 'table') { turntable(h); return; } if (mode === 'podium') { const n = scene.mine; rest.s = n.s; rest.lat = n.lat; hero.show(scene.seen); hero.pose(c, n, rest, h); rivals.pose(c, scene.cars); lampsOnRoad(); return; } const s = S(); if (mode === 'attract') change(h, (b) => b.pose(c, s.now, s, h)); else hero.pose(c, s.now, s, h); if (!opts.solo) rivals.pose(c, field().rivals); if (ghostBody) { const g = ghostBody.now; ghost.at(race.time, g); ghostBody.pose(c, rig.eye, hero.at, h || 1 / 60, (mode === 'race' && !g.over)); } lampsOnRoad();
  }
  function turntable(h) {
    const { show } = place.road, c = place.course, D = place.cars.uDisc.value; rest.s = still.s = show.s; still.lat = rest.lat = show.lat; view.room = W > H * 1.2; view.update(h, clock, (stand.queue || stand.next || stand.now || hero).shape); c.place(show.s, show.lat, 0, P); D.set(P.x, P.z, Math.PI * 0.62 - view.turn, damp(D.w, 1 - 0.6 * view.now.pool, 3, h));
    const fire = view.burn && !!stand.now; if (fire && !rest.burn) { rest.pop = 0.3; rest.burnT = 0; } rest.burn = fire ? 1 : 0; rest.burnT += h; rest.pop = Math.max(0, rest.pop - h); rest.heat = damp(rest.heat, fire ? 1 : 0.2, fire ? 2.5 : 0.8, h); still.spin += view.spin * h; change(h, (b) => b.pose(c, still, rest, h, view.turn)); lampsOnRoad();
  }
  /** What the asphalt needs to know about the cars: place and heading; lifted off, tail light, head light, flame. */
  function lampsOnRoad() {
    const { uCars, uCarK } = place.cars, dawn = U.uDawn.value, put = (i, p, f, lifted, tail, head, flame) => { const l = Math.hypot(f.x, f.z) || 1; uCars.value[i].set(p.x, p.z, f.x / l, -f.z / l); uCarK.value[i].set(lifted, tail * (1 - lifted) * (1 - 0.6 * dawn), head * (1 - lifted) * (1 - 0.85 * dawn), flame * (1 - lifted)); }, still_ = mode === 'table' || mode === 'podium', s = still_ ? rest : S(), lamp = hero.u.uLamp.value, up = (q, p) => (place.course.inAir(q) ? (q > place.road.jump.land - 2 ? clamp((p.y - place.course.y(q)) / 7, 0, 1) : 1) : 0);
    put(0, hero.at, hero.fw, mode === 'podium' ? (scene.mine.lift ? 1 : 0) : stand.now ? up(s.s, hero.at) : 1 - (stand.next ? stand.k : 0), (0.45 + s.brake * 1.4) * lamp, (mode === 'race' ? 1.25 : 0.5) * lamp, s.burn + (s.pop > 0 ? 0.6 : 0)); const L = field().rivals, n = L.length;
    let m = 1; if (!still_) for (let i = 0; i < n; i++) { const r = L[i]; if (r.at && r.now.s - s.s < 150 && r.now.s - s.s > -45) put(m++, r.at, r.fw, up(r.now.s, r.at), 0.55 + r.brake * 1.3 + (r.flash || 0) * 1.2, (r === race.hunter ? 1.5 : 0.35) + (r.flash || 0) * 2.4, r.burn * 0.8); } place.cars.uNear.value = m;
  }

  /** Camera, light and the numbers of the last pass. */
  function shoot(dt) {
    const s = mode === 'table' || mode === 'podium' ? rest : S(), n = mode === 'table' ? still : mode === 'podium' ? scene.mine : s.now, c = place.course, live = mode === 'race'; rig.update({ dt, course: c, S: s, n, hero, mode: mode === 'idle' ? 'attract' : mode === 'title' ? 'grid' : mode === 'podium' ? 'after' : mode, open, after: rolled(), sun: mode === 'after' && !film.on && !race.out ? U.uSun.value : null, clock, shot: view.shot, fly: mode === 'title' ? fly : mode === 'podium' ? scene.shot : film.on ? film.shot : photo > 0 ? snap : null, rivals: mode === 'table' || mode === 'podium' ? [] : field().rivals }); if (!opts.solo && mode !== 'table') rivals.seen(rig.cam);
    const cs = mode === 'title' ? fly.s : mode === 'podium' ? scene.s : n.s - (mode === 'after' && !film.on ? 0 : 5), tun = (light.set(cs, clock, mode === 'podium' ? 40 : mode === 'after' && !film.on ? rolled() : 0, calm), U.uTun.value), jump = place.road.jump; U.uCam.value.copy(rig.eye); U.uWake.value = 2;
    // one mirror: first for the road, then for the sea below the jump, then for the road again
    const ms = mode === 'title' ? fly.s : mode === 'podium' ? scene.s : n.s, ml = mode === 'title' || mode === 'podium' ? 0 : n.lat, over = jump?.sea, sea = !!over && ms > over[0] && ms < over[1]; U.uMirW.value = sea ? 1 : 0; R.uSeaMir.value = sea ? sstep(over[0], over[0] + 20, ms) * (1 - sstep(over[1] - 24, over[1], ms)) : 0; R.uRoadMir.value = sea ? 0 : over && ms > over[1] ? sstep(over[1], over[1] + 32, ms) : 1; place.walls.userData.dry = sea;
    world.car.copy(place.cars.uCars.value[0]); world.at.copy(hero.at); if (sea) world.ground.set(0, 0, 0, 0); else { const [a, b, d] = THREE_POINTS; c.place(ms, ml, 0, a); c.place(ms + 16, ml, 0, b).sub(a); c.place(ms, ml > 0 ? ml - 4 : ml + 4, 0, d).sub(a); const k = b.x * d.z - b.z * d.x, x = (b.y * d.z - d.y * b.z) / k, z = (b.x * d.y - d.x * b.y) / k; world.ground.set(x, z, a.y - x * a.x - z * a.z, 0); }
    const lat = Math.abs(n.lat), hw = c.hw(n.s), u = hero.u; u.uWidth.value = rivals.width.value = hw + keyed(place.road.facing || [[0, 1.1]], n.s) + Math.max(0, lat - hw); place.cars.uUnder.value.copy(u.uUnder.value); if (mode === 'table') place.cars.uUnder.value.multiplyScalar(1 + 1.0 * view.now.pool); u.uWetCar.value = damp(u.uWetCar.value, R.uRain.value > 0.5 ? 1 : 0.45, 0.3, dt); u.uShade.value = tun > 0.5 ? 0 : 1; P.copy(rig.dir).negate(); P.y += 0.42; P.addScaledVector(rig.right, 0.30).normalize(); for (const k in bodies) bodies[k].u.uKey.value.set(P.x, P.y, P.z, mode === 'table' ? view.now.key : mode === 'podium' ? 0.55 : 0); if (mode === 'podium') { rivals.mat.uniforms.uKey.value.set(P.x, P.y, P.z, 0.5); rivals.mat.uniforms.uStudio.value = 0.7; } { const goal = mode === 'table' ? 1 : mode === 'podium' ? 0.85 : mode === 'attract' || mode === 'grid' ? 0.55 : tun > 0.5 ? 0.12 : 0.30; for (const k in bodies) { const q = bodies[k].u.uStudio; q.value = damp(q.value, goal, 2.5, dt || 1); } } rivals.mat.uniforms.uShade = u.uShade; place.pixel.value = rig.C.fov * Math.PI / 360 * pic.pixel;
    if (mode === 'title') { const c = pic.last.uniforms.uVeil.value; if (fly.there) fog(fogA); else fog(fogB); P.copy(fogA).lerp(fogB, !fly.full ? 1 : fly.there ? 0 : sstep(0, 0.32, fly.t - fly.up)); c.set(P.x, P.y, P.z, fly.veil); pic.last.uniforms.uDeep.value = fly.deep; } drawFade();
    const L = pic.last.uniforms, sp = clamp(n.v / 85, 0, 1.2), burn = live && s.burn ? 1 : 0; L.uExp.value = light.shot.exposure; L.uWarm.value = light.shot.warm; L.uSat.value = light.shot.saturation; L.uTime.value = clock % 1000; L.uFlash.value = damp(L.uFlash.value, 0, 6, dt);
    L.uRush.value = damp(L.uRush.value, mode === 'title' && !calm ? fly.rush || 0 : calm || !live ? 0 : (0.85 * sp * sp + 0.65 * burn) * (s.air ? 0.25 : 1) * (1 - 0.8 * (place.road.over?.(n.s) || 0)) * lerp(0.72, 0.42, rig.wide), 5, dt); L.uBend.value = damp(L.uBend.value, burn && !calm ? 1 : 0, burn ? 7 : 3, dt); P.copy(U.uSun.value).multiplyScalar(4000).add(rig.eye); const front = rig.project(P, L.uSunS.value), q = L.uSunS.value; L.uFlare.value = front ? U.uDawn.value * sstep(1.1, 0.4, Math.hypot(q.x - 0.5, q.y - 0.5)) * (1 - tun) : 0;
    if (rig.vel.lengthSq() > 25) { P.copy(rig.vel).normalize().multiplyScalar(80).add(rig.eye); const v = L.uVan.value; if (!rig.project(P, v)) v.set(0.5, 0.5); v.set(clamp(v.x, 0.2, 0.8), clamp(v.y, 0.3, 0.7)); }                    // the streaks run away from where we are going
  }

  /** Moments to explain something; the page writes the words. One at a time, in the order steer, nitro, slide, and none while a hard bend is close: only 'steer' stays, whoever does not steer yet needs it most.
   *  In somebody's first races everything is told, and the first nitro is shown to those who do not find it: it fires by itself, once, on a free piece of road. Later on a hint only comes to people who seem to have forgotten. */
  function teach(s, h) {
    const L = lesson, t = race.time, c = place.course, rookie = !!opts.rookie; let bend = 999; for (let d = 0; d < 300; d += 10) if (Math.abs(c.kap(s.s + d)) > 0.0045) { bend = d; break; } if (s.air || c.inAir(s.s + 60) || c.inAir(s.s + 140)) bend = 0; const free = bend > Math.max(100, s.v * 2);
    if (Math.abs(s.steer) > 0.3) L.steered += h; if (!can.steer && L.steered > 0.35 && t > 1.5) learned('steer'); if (!can.slide && s.drift && s.driftLen > 25 && bend === 0) learned('slide'); if (controls.out.brake > 0.5 && !can.brake) learned('brake'); if (L.showOff === 1 && s.burn) L.showOff = 2;
    if (L.tip) { const T = t - L.at, k = L.tip; if (k === 'nitro' && rookie && !L.showOff && T > 3.2 && bend > s.v * 2.6 && s.nitro > 0.35) { hintDone(k); L.showOff = 1; say('boost'); } else if (k === 'steer' ? T > 7 : k === 'nitro' ? T > 9 || (!free && T > 2) : k === 'slide' ? T > 8 || (T > 2.5 && bend === 0) || (T > 3 && bend > 290) : k === 'boost' ? T > 5 : T > 7.5) hintDone(k); return; }
    if (t - L.end < 1.4 || s.air) return; const behind = race.rivals.some((r) => r.s - s.s > 9 && r.s - s.s < 40 && Math.abs(r.lat - s.lat) < 5);
    const due = [['steer', !can.steer && (rookie || t > 4)], ['nitro', !can.nitro && free && t > 4 && s.nitro > (rookie ? 0.45 : 0.97)], ['slide', !can.slide && can.steer && rookie && bend > 90 && bend < 290], ['brake', !can.brake && rookie && controls.kind === 'touch' && race.hits > 3 && free], ['slip', !can.slip && rookie && can.nitro && can.slide && free && behind && !s.slip && t > 20]].filter((x) => x[1] && (L.told[x[0]] || 0) < 4 && (life[x[0]] || 0) < (MOST[x[0]] || 99)), next = due.find((x) => x[0] !== L.last) || due[0]; if (!next) return; say(next[0]); if (next[0] === 'slip') can.slip = true;
  }

  function fill(s) {
    const st = state; st.phase = mode; st.countdown = mode === 'grid' ? (race.lights ? 4 - race.lights : 0) : 0; st.place = race.place; st.of = race.of; st.speed = kmh(s.v); st.nitro = s.nitro; st.nitroOn = !!s.burn; st.drift = !!s.drift; st.driftMetres = s.drift ? s.driftLen : 0; st.time = race.time; st.progress = race.progress;
    st.task = opts.task && race ? taskNow() : null; st.ghostGap = ghost && mode === 'race' && race.time > 0.6 ? ghost.gap(race.time, s.s) : null; { const q = mode === 'race' ? race.hunter : null; st.hunter = q ? q.i : -1; st.hunterGap = q ? Math.round(s.s - q.s) : 0; st.hunterSide = q ? Math.sign(q.lat - s.lat) : 0; } st.near = race.near; st.wrongWay = false; st.boost = s.boost / 8; st.inCut = !!s.cut; st.air = s.air; st.car = opts.car; const { start: a, finish: b } = place.road, part = (m) => clamp((m - a) / (b - a), 0, 1); for (let i = 0; i < 5; i++) st.rivals[i] = i < race.rivals.length ? part(race.rivals[i].now.s) : -1; st.ghost = ghost ? (race.phase === 'grid' ? 0 : part(ghostBody.now.s)) : -1;
  }

  /** to: a target that keeps the picture instead of the screen. */
  function render(to = null) {
    if (hold > 0 && !cam.on) return; if (!place || mode === 'idle') { if (fade?.old) { pic.show(fade.old); return; } pic.renderer.setRenderTarget(null); pic.renderer.setClearColor(0x05060f, 1); pic.renderer.clear(); return; } const s = cam.on ? cam.s : at(), back = cam.on ? 420 : mode === 'race' && race.time > 1.5 ? 60 : film.on || photo > 0 ? 400 : mode === 'after' ? 700 : 460, Q = QUALITY[quality];
    { const q = light.U.uStill, v = mode === 'table' || mode === 'attract' || mode === 'podium' || paused || cam.on ? 0 : S().now.v; q.value += (1 - sstep(18, 40, v) - q.value) * 0.1; if (q.value < 0.01) q.value = 0; }                                                     // rooms behind the windows get their depth when there is time to look
    place.window(rig.cam, rig.dir, rig.planes, s - (mode === 'race' ? 6 : 0), back, cam.on ? { stretch: Q.stretch, close: Math.max(0.6, Q.close), even: true } : film.on || photo > 0 || mode === 'podium' ? { stretch: Q.stretch * 0.6, close: Q.close * 0.4, even: true } : Q); pic.render(world, rig.cam, false, to?.isWebGLRenderTarget ? to : null);
  }
  /* ---------------------------------------------------------------- pictures for the player */
  /** The camera here, the world as it is: only what hangs on the camera is worked out anew. */
  function standHere(shot, safe) { rig.stand(shot, safe); U.uCam.value.copy(rig.eye); if (rivals && !opts.solo) rivals.seen(rig.cam); const L = pic.last.uniforms; P.copy(U.uSun.value).multiplyScalar(4000).add(rig.eye); const front = rig.project(P, L.uSunS.value), q = L.uSunS.value; L.uFlare.value = front ? U.uDawn.value * sstep(1.1, 0.4, Math.hypot(q.x - 0.5, q.y - 0.5)) * (1 - U.uTun.value) : 0; }
  let kept = null; const BLUR = ['uRush', 'uBend', 'uFlash', 'uFlare', 'uOldK'];
  function keepPicture() { const L = pic.last.uniforms; return { rig: rig.keep(), last: BLUR.map((k) => L[k].value), sun: L.uSunS.value.clone(), veil: L.uVeil.value.clone(), eye: U.uCam.value.clone(), still: U.uStill.value }; }
  function putBack(k) { const L = pic.last.uniforms; rig.back(k.rig); BLUR.forEach((n, i) => { L[n].value = k.last[i]; }); L.uSunS.value.copy(k.sun); L.uVeil.value.copy(k.veil); U.uCam.value.copy(k.eye); U.uStill.value = k.still; if (rivals && !opts.solo && mode !== 'table') rivals.seen(rig.cam); }
  /** Photo mode: everything stands still, the camera is free (photoMove, photoZoom). false: all as it was. Returns whether it is on. */
  function photograph(on) {
    if (!on) { if (cam.on) { cam.close(); putBack(kept); kept = null; } return false; } if (cam.on) return true; if (!place || mode === 'idle') return false; if (mode === 'title') { landed(); rig.cut(); pose(0); shoot(0); place.update(clock, 0, at()); } if (fade) endFade();
    kept = keepPicture(); const L = pic.last.uniforms; for (const k of ['uRush', 'uBend', 'uFlash']) L[k].value = 0; const s = mode === 'table' ? place.road.show.s : mode === 'podium' ? scene.mine.s : S().now.s, cup = mode === 'podium' && scene === stage;
    cam.open(rig.eye, rig.aim, rig.cam.fov, new V3(hero.at.x, hero.at.y + 0.62, hero.at.z), { course: place.course, s, hero, others: mode === 'table' || opts.solo ? [] : mode === 'podium' ? scene.cars : field().rivals, blocks: cup ? (p) => stage.inside(p) : null }); standHere(cam.shot); return true;
  }
  const photoMove = (dx, dy) => { if (cam.on) cam.move(dx, dy, Math.min(W, H)); }, photoZoom = (k) => { if (cam.on) cam.zoom(k); };
  /** One picture for the player to share, drawn at once: his car in the sunrise, in the middle of what safe leaves free ({ top, right, bottom, left } in CSS pixels). Read the canvas before anything else happens, then portrait(false). After a cup it is the podium. */
  let posed = null; const sitter = { s: 0, mine: null, cars: [], seen: true, shot: { eye: new V3(), aim: new V3(), fov: 40, k: 1 } };
  function portrait(on = true, safe = {}) {
    if (!on) { if (!posed) return; const p = posed; posed = null; effects.meshes.forEach((m, i) => { m.visible = p.seen[i]; }); mode = p.mode; scene = p.scene; film.on = p.film; hold = p.hold; fade = p.fade; stage.t = p.t; if (stage.on) stage.update(0); rivals.show(p.rivals); if (mode !== 'podium') { rivals.mat.uniforms.uKey.value.w = 0; rivals.mat.uniforms.uStudio.value = 0.3; } pose(0); shoot(0); place.update(clock, 0, at()); for (const [q, v] of p.studio) q.value = v; hero.u.uFilm.value.copy(p.film_); putBack(p.kept); render(); return; }
    if (!place || posed || cam.on || mode === 'idle' || mode === 'table') return; const free = { top: 0, right: 0, bottom: 0, left: 0, ...safe }, cup = mode === 'podium' && scene === stage;
    posed = { kept: keepPicture(), mode, scene, film: film.on, hold, fade, film_: hero.u.uFilm.value.clone(), t: stage.t, rivals: rivals.all[0].visible, seen: effects.meshes.map((m) => m.visible), studio: Object.values(bodies).map((b) => [b.u.uStudio, b.u.uStudio.value]) }; hold = 0; fade = null; film.on = false; const L = pic.last.uniforms, own = rig.safe; for (const k of BLUR) L[k].value = 0; L.uVeil.value.w = 0; rig.safe = free;
    let shot; if (cup) { stage.t = Math.max(stage.t, stage.late + 5); stage.update(0); shot = stage.shot; } else {
      const c = place.course, s = race.me.now.s, F = V, R1 = W2, b = hero.shape; for (const m of effects.meshes) m.visible = false; scene = sitter; mode = 'podium'; sitter.s = s; sitter.mine = { s, lat: 0, v: 0, latV: 0, psi: Math.PI - 0.52, pitch: 0, roll: 0, hv: 0, spin: 1.1, wheel: -0.34, wing: 0.7, tilt: 0.02, lift: 0 }; rivals.show(false); hero.u.uFilm.value.set(0, 0, 0, 0); c.place(s, 0, 0, P, R1, new V3(), F); shot = sitter.shot;
      shot.eye.copy(P).addScaledVector(F, -8.8).addScaledVector(R1, 0.9); shot.eye.y += 1.02; shot.aim.copy(P); shot.aim.y += b.high * 0.5 + 0.12; shot.fov = clamp(rig.fit(18, 8.8, Math.max(5.0, b.long * 0.92), b.high + 1.7), 18, 80); rest.v = 0; }
    pose(0); shoot(0); place.update(clock, 0, at()); standHere(shot, free); rig.safe = own; pic.seen = null; render();
  }
  function resize(w, h, d) { W = w; H = h; dpr = d; pic.resize(w, h, d, quality); rig.resize(w, h); effects.setCrowd(QUALITY[quality].crowd); }
  function setQuality(q) { if (!QUALITY[q] || q === quality) return; quality = q; if (q === 'high') for (const t of shared.facades) if (t.image.width < 1024) t.paint(1024, 1024); resize(W, H, dpr); }

  /* ---------------------------------------------------------------- hands */
  const reach = () => clamp(Math.min(W, H) * 0.20, 62, 130);
  function pointer(e) {
    if (paused) return; if (mode === 'title') { if (e.type !== 'down') return; skip(); controls.pointer(e, reach()); return; } if (mode === 'after') { canvas.style.cursor = 'default'; if (e.type === 'down' && endT > 0.5) skip(); return; } if (mode === 'table') { if (!view.shot) return; const on = view.pointer(e, H / (2 * view.shot.far * Math.tan(rig.C.fov * Math.PI / 360))); if (e.kind === 'mouse') canvas.style.cursor = on ? 'grabbing' : 'grab'; return; } if (mode === 'grid' && e.type === 'down') hurry = true; if (mode !== 'race' && mode !== 'grid') { canvas.style.cursor = 'default'; return; } controls.pointer(e, reach()); if (e.kind === 'mouse') canvas.style.cursor = e.type === 'down' || (e.type === 'move' && controls.id !== null) ? 'grabbing' : 'grab';
  }
  function key(name, down) {
    if (name === 'camera') { if (down && !paused && (mode === 'race' || mode === 'grid')) { state.view = rig.nextView(); emit('view', { view: state.view }); } return; }
    if (paused) { if (!down) controls.key(name, false); return; } if (mode === 'table') { view.key(name, down); return; } if (mode === 'title') { if (down) { skip(); controls.key(name, down); } return; } if (mode === 'after') { if (down && endT > 0.5) skip(); return; } if (mode === 'grid' && down) hurry = true; if (mode !== 'race' && mode !== 'grid') return; canvas.style.cursor = 'none'; controls.key(name, down);
  }
  /** The stick of a gamepad that steers, -1 to 1 (kit/pad.js). Letting go counts at any time. */
  function axis(x) { if (paused || (mode !== 'race' && mode !== 'grid')) { controls.axis(0); return; } if (x && mode === 'grid') hurry = true; controls.axis(x); }
  /** The other stick turns the car in the garage: how far it is pushed, -1 to 1, right and down; (0, 0) when it is let go. */
  function turn(x, y) { if (mode === 'table') view.push(x, y); }
  const lost = (e) => { e.preventDefault(); emit('lost'); }; canvas.addEventListener('webglcontextlost', lost);
  resize(W, H, dpr);

  return {
    levels: LEVELS, multi: true, mouseLook: false, usesTab: false, state, load, attract, showcase, setCar, setOpening, start, skip, restart, podium, photo: photograph, photoMove, photoZoom, portrait, update, render, resize, setQuality, pointer, key, axis, turn,
    setPaused(yes) { if (paused === yes) return; paused = yes; hum.hold(yes); if (yes) controls.release(); },
    quit() { attract(); },
    autoplay(yes) { auto = !!yes; },
    setSafe(s) { Object.assign(rig.safe, s); },
    info() { let geo = 0; const seen = new Set(); world.scene.traverse((o) => { const g = o.geometry; if (!g || seen.has(g)) return; seen.add(g); for (const k in g.attributes) { const a = g.attributes[k], arr = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (!seen.has(arr)) { seen.add(arr); geo += arr.byteLength; } } if (g.index && !seen.has(g.index)) { seen.add(g.index); geo += g.index.array.byteLength; } }); const m = pic.renderer.info; return { ...pic.frame, textureMB: Math.round((pic.bytes() + PICTURES + 4 * 4 * 1.34 * shared.facades[0].image.width ** 2 + 4 * 1.34 * (touch && ctx.quality !== 'high' ? 1024 : 1536) ** 2) / 1048576), bufferMB: Math.round(geo / 1048576), geometries: m.memory.geometries, textures: m.memory.textures, programs: m.programs.length, mode, s: race ? +S().s.toFixed(1) : 0 }; },
    dispose() { gone = true; token++; canvas.removeEventListener('webglcontextlost', lost); hum.end(0.1); ghostBody?.dispose(); rivals?.dispose(); for (const k in bodies) bodies[k].dispose(); for (const k in extras) extras[k].then((x) => x.dispose()); place?.dispose(); effects.dispose(); cheer.dispose(); bin.forEach((x) => x.dispose?.()); pic.dispose(); },
    debug: { roads: ROADS, get race() { return race; }, get place() { return place; }, get hero() { return hero; }, get rivals() { return rivals; }, rig, light, pic, world, effects, controls, keyed, can, view, fly, film, tape, stage, cam, get moment() { return moment; }, set moment(m) { moment = m; }, stand, still, bodies, get worn() { return worn; } },        // for the scripts in dev/race-to-sunrise only
  };
}
// Bytes of the pictures that are not render targets of the screen: facades and noise with their small copies, signs, rooms, sky, wall, ground, panel gaps.
const PICTURES = (512 * 512 * 4 + 2048 * 1024 * 4) * 1.34 + 2 * 2048 * 832 * 4 + 4096 * 432 * 4 + 3400 * 18 * 8 + 2048 * 512;
