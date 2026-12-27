// Canyon Sniper. Hold, aim, let go: machines only, nobody aboard. This file is the frame: it loads, keeps the state, runs the steps of a frame and speaks the contract of dev/BRIEF.md.
// The parts: core.js (renderer, light, shadows), post.js (picture), fx.js (smoke, sparks, scraps), metal.js (machines), rifle.js and gun.js (what is held; aiming and shooting),
// flight.js (bullet camera), bodies.js (falling things), canyon.js (a place), mission-*.js (one mission each), props.js (bells, flags), levels.js (data). dev/canyon-sniper/NOTES.md tells how they fit.
import * as THREE from 'three';
import { RAD, clamp, createCore, damp, lerp, loadPack, packsDone, rng, sstep } from './core.js';
import { createPost } from './post.js';
import { createMetal } from './metal.js';
import { createFx } from './fx.js';
import { LONG_ as LOSS, createLosses } from './losses.js';
import { createRifle } from './rifle.js';
import { createGun } from './gun.js';
import { createFlight } from './flight.js';
import { createProps } from './props.js';
import { createDeaths } from './deaths.js';
import { createShow } from './showcase.js';
import { createPhoto } from './photo.js';
import { KINDS, gearOf, handling } from './gear.js';
import { LEVELS, levelOf } from './levels.js';
import { SOUNDS as GORGE } from './gorge-sounds.js';
import { SOUNDS as FJORD } from './fjord-sounds.js';
import { NEEDLES_SOUNDS } from './needles-sounds.js';
import { SOUNDS as CHASM } from './chasm-sounds.js';
import { SOUNDS as ARMS } from './arms-sounds.js';
import { SOUNDS as RANGE_ } from './range-sounds.js';
import { RAVINE_SOUNDS } from './ravine-sounds.js';
import { WATCH_SOUNDS } from './watch-sounds.js';
import { planOf } from './daily.js';
import { MISSION, PLACE } from './worlds.js';
import { grab } from './early.js';

/** files every mission needs, with their size in KB for the loading bar; the rest is in worlds.js */
const COMMON = [['gear.bin', 136], ['props.bin', 11], ['smoke.pic.bin', 248]];
const HERO = 0.9, HOME = 2.1, QUICK = 1.2;   // seconds before the player has control: beside the hero of the mission, the flight back to the ledge; the whole of it from the second time on
const BYKEYS = new Set(['first', 'go', 'aim', 'zoom', 'lower']);      // tips with words of their own for somebody who plays with the keys alone
const AIMING = 0.75, HELD = 0.7;   // how fast the world runs while the glass is up, and times this while the breath is held
const ARM = 15;        // KB of a rifle, scope or muzzle in arms/, roughly
// what one sees through each scope: tint of the glass, below 1 it lifts the dark, metal of the eyepiece and its shine, cut of the lines (etch() in post.js)
const GLASS = {
  brass: {},
  wide: { tint: [1.0, 1.02, 1.03], lip: [0.55, 0.25, 0.12], shine: [1.5, 0.85, 0.5], lines: 1 },
  amber: { tint: [1.16, 1.0, 0.72], lift: 0.80, lip: [0.10, 0.11, 0.13], shine: [0.9, 0.95, 1.05], lines: 4 },
  star: { tint: [0.98, 1.0, 1.05], lines: 2 },
  owl: { tint: [0.97, 1.03, 1.0], lift: 0.93, lip: [0.40, 0.385, 0.35], shine: [1.5, 1.45, 1.35], lines: 3 },
  opera: { tint: [1.03, 1.0, 0.985], lip: [0.72, 0.68, 0.66], shine: [1.7, 1.5, 1.4], lines: 2 },
  prism: { tint: [1.0, 0.985, 1.05], lip: [0.10, 0.11, 0.14], shine: [0.9, 1.0, 1.5], lines: 4 },
  porthole: { tint: [0.965, 1.02, 1.0], lip: [0.56, 0.255, 0.125], shine: [1.6, 0.9, 0.55], lines: 1 },
};
// the crosshairs of the armoury, numbers as in post.js; without one the scope brings its own lines
const MARKS = { dot: 5, ring: 6, sun: 7, wings: 8 };
// points for a hit; a target may bring its own as `worth`
const WORTH = { sentry: 60, hunter: 110, cell: 90, drum: 140, core: 200, winch: 90, pod: 120, hook: 140, heart: 200 };

export async function create(ctx) {
  const core = createCore(ctx), { cam, view, U, tier } = core, post = createPost(core), { FX } = post, metals = createMetal(core);
  const S = {
    // the run, as the parts of the game see it
       t: 0, w: 0, ts: 1, cam: 'attract', play: false, paused: false, auto: false, yaw: 0, pitch: -7.2 * RAD, sc: 0, flow: 1, ay: 0, ap: 0, wind: 0, rangeS: 600, focus: null, left: 0, shots: 0, hits: 0, bells: 0, longest: 0, chain: 0, time: 0, check: 0, it: 0, over: 0, frame: 0, holes: [], // where every hit sat on its target: x right, y down, 1 = the edge
  };
  const R = rng(5), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), P1 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), P0 = new THREE.Vector3(), loops = {},
    parts = {};
  let hints = new Set(), saved = null, ended = false, level = null, calls = 0, tris = 0, dead = false;
  const G = {
    ctx, core, cam, post, FX, metals, S, R, touch: ctx.touch, reduced: ctx.reducedMotion, emit: (type, data) => ctx.emit?.(type, data),
    place: null, mission: null, state: null,
    hand: handling()      // how the rifle handles, always the same object
  };

  // ---------------------------------------------------------------- sound: every loop is kept, so that a pause can hush it
  let hush = false;
  const NONE = { set() {}, stop() {} };
  G.play = (name, o) => hush ? NONE : ctx.sound.play(name, o);
  G.loop = (name, volume = 0, rate = 1) => {
    G.stopLoop(name, 0.1);
    loops[name] = { h: ctx.sound.play(name, { loop: true, volume, rate, fadeIn: 0.8 }), v: volume };
  };
  G.stopLoop = (name, fade = 0.4) => {
    loops[name]?.h.stop(fade);
    delete loops[name];
  };
  const level_ = (name, volume, rate = 1, pan = 0) => {
    if (!loops[name]) {
      if (volume < 0.005) return;
      G.loop(name, 0, rate);
    }
    const L = loops[name];
    L.v = volume;
    L.h.set({ volume: S.paused ? 0 : volume, rate, pan }, 0.3);
  };
  G.later = (p) => p.distanceTo(cam.position) / 340;   // sound needs time to cross the canyon
  G.pan = (p) => clamp(Math.sin(G.gun.yawOf(p) - S.yaw) * 1.4, -0.8, 0.8);
  G.thud = (name, p, volume, rate) => G.play(name, { volume, rate, delay: Math.min(G.later(p), 2.5), pan: G.pan(p) });
  // the heart
  G.beat = (t) => {
    const x = (t * 1.05) % 1;
    return Math.exp(-(((x - 0.06) / 0.045) ** 2)) + 0.6 * Math.exp(-(((x - 0.30) / 0.055) ** 2));
  };
  let soundT = 0;
  function soundStep(dt) {
    if ((soundT -= dt) > 0) return;
    soundT = 0.1;
    if (!loops.music) G.loop('music', 0.42);
    const eye = S.cam === 'eye', glass = eye && S.sc > 0.5, slow = S.ts < 0.3 ? 0.55 : S.ts < 0.7 ? 0.8 : 1;
    level_('wind', (eye ? (glass ? 0.22 : 0.5) : S.cam === 'film' || S.cam === 'flight' ? 0.25 : 0.55) * (0.8 + 0.06 * Math.abs(S.wind)), glass ? 0.85 : 1);
    const all = G.mission.sounds();
    for (const k in all) level_(k, all[k][0], (all[k][1] || 1) * slow, all[k][2] || 0);
  }

  // ---------------------------------------------------------------- score. Everything that is not a plain hit counts as style
  const STYLE = ['far', 'clean', 'chain', 'bells', 'time', 'extra'];
  G.points = (part, n) => {
    parts[part] = (parts[part] || 0) + Math.round(n);
  };
  G.score = (t, d, close, hole) => {
    G.deaths.mark(t, d, close, hole);
    if (G.mission.score) return G.mission.score(t, d, close, hole);
    S.hits++;
    if (t.kind === 'bell') return;
    S.holes.push(hole);
    const base = t.worth ?? WORTH[t.kind] ?? 80, far = Math.round(base * clamp((d - 350) / 900, 0, 1)), clean = close < 0.35 ? 25 : 0;
    S.longest = Math.max(S.longest, d);
    G.points('hits', base);
    G.points('far', far);
    G.points('clean', clean);
    G.emit('hit', { kind: t.kind, distance: Math.round(d), points: base + far + clean, clean: !!clean });
  };
  G.bonus = (part, n) => {
    if (part === 'chain') S.chain = Math.max(S.chain, n + 1);
    G.points(part, n * 90);
    G.emit('bonus', { kind: part, n: n + 1, points: n * 90 });
  };
  /** a shot in style: 'two' with one bullet, the last bullet that was left ('lastBullet'), through a 'gap', a very 'far' one, a 'snap' shot. The page hears it as a bonus of that kind; every kind counts three times in a run */
  G.style = (kind, n) => {
    const k = S.styles[kind] = (S.styles[kind] || 0) + 1;
    if (k > 3 || !S.play && !S.won) return;
    if (k > 1) n = Math.round(n / 10) * 5;
    G.points('flair', n);      // a part of its own: it counts for the score, but not for the third ring (STYLE), which stays as hard as it was (dev/canyon-sniper/aim/third.mjs)
    G.emit('bonus', { kind, n: k, points: n });
  };
  G.penalty = (kind) => {
    G.points('extra', -60);
    G.emit('hurt', { kind });
  };
  const total = () => Math.max(0, Object.values(parts).reduce((a, b) => a + b, 0)), style = () => STYLE.reduce((a, k) => a + (parts[k] || 0), 0);

  // ---------------------------------------------------------------- what the page hears
  /** a moment to explain something. The page knows whether to speak of fingers or of a mouse */
  /** stay: until it is done. All others go after twelve seconds */
  G.hint = (key, stay = false) => {
    if (hints.has(key)) return;
    hints.add(key);
    tip.key = key;
    tip.t = stay ? 1e9 : 12;
    if (S.check && S.t - tip.at < 2) tip.after[S.check] = [key, stay];      // it belongs to the part that has just begun
    G.emit('hint', BYKEYS.has(key) && G.gun?.inp.keyed ? { key, kind: 'keys' } : { key });
  };
  G.hintDone = (key) => {
    if (!hints.has(key) || hints.has('-' + key)) return;
    hints.add('-' + key);
    if (tip.key === key) tip.key = '';
    G.emit('hintDone', { key });
  };
  const tip = { key: '', t: 0, at: -9, after: {} };
  const tipStep = (dt) => {
    if (tip.key && S.play && (tip.t -= dt) < 0) G.hintDone(tip.key);
    if (tip.again && S.play && S.t > 0.8) { G.hint(...tip.again); tip.again = null; }      // after "Try again" one hears once more what this part is about
  };
  G.checkpoint = (n) => {
    if (n <= S.check) return;
    S.check = n;
    tip.at = S.t;
    G.mission.remember?.(n);
    saved = { parts: { ...parts }, shots: S.shots, hits: S.hits, bells: S.bells, bellIds: [...S.bellIds], time: S.time, longest: S.longest, chain: S.chain, holes: [...S.holes], stock: S.stock };
    G.emit('checkpoint', { n });
  };
  G.kick = (p, r = 0) => {
    // with less motion the shot is still felt, but the picture does not tilt
    S.kickV += p * (G.reduced ? 0.2 : 1);
    if (!G.reduced) S.rollV += r;
  };
  /** nothing can change any more, won or lost: with the next step the page hears 'won', with the numbers that 'end' brings again with the card */
  G.decide = () => {
    S.decided ||= 1e-6;
  };
  /** the last hit: from here on the run can only be won */
  G.finish = () => {
    S.won = true;
    G.decide();
    S.play = false;
    G.points('time', Math.max(0, (level.seconds - S.time) * 4));
    const a = S.hits / Math.max(S.shots, 1);
    G.points('clean', a > 0.99 ? 150 : a > 0.8 ? 60 : 0);
  };
  G.fail = (reason) => {
    if (S.over) return;
    S.play = false;
    S.over = 0.001;
    S.toFilm = true;      // the losing film begins when the mission has done what it does at that moment
    S.reason = S.stock === 0 && S.bullets === 0 ? 'bullets' : reason;      // whoever has none left could not have stopped it any more
    G.losses.note(S.reason);
    G.decide();
    G.gun.drop();
  };
  /** the paper target of the end screen: the last sixteen hits. Two that went through the same place would look like one, so the later one moves aside, just as far as it takes to see it */
  const onPaper = (list) => {
    const out = [];
    for (const [x, y] of list.slice(-16)) {
      let at = [x, y];
      for (let k = 1; k < 90 && out.some((q) => Math.hypot(q[0] - at[0], q[1] - at[1]) < 0.135); k++) at = [x + Math.cos(k * 2.4 + out.length) * 0.042 * Math.sqrt(k * 2), y + Math.sin(k * 2.4 + out.length) * 0.042 * Math.sqrt(k * 2)];
      out.push(at.map((v) => +Math.max(-1, Math.min(1, v)).toFixed(3)));
    }
    return out;
  };
  let told = null;
  /** tells the page how it went, once, at the moment it is decided */
  const tell = () => {
    if (told) return;
    ctx.canvas.style.cursor = '';
    G.fails = S.won ? 0 : (G.fails || 0) + 1;
    // twice at the same place: the next try begins with a look at what can be hit there (flight.js, teach)
    const at = level.id + ' ' + S.check;
    G.lost = S.won ? null : { at, n: G.lost?.at === at ? G.lost.n + 1 : 1, kind: S.wants || G.lost?.kind };
    const won = !!S.won, few = S.shots <= level.par, stars = !won ? 0 : 1 + (few ? 1 : 0) + (few && style() >= level.style ? 1 : 0);
    told = {
      level: level.id, won, stars, score: total(), parts: { ...parts }, holes: onPaper(S.holes), bullets: S.shots, bulletsMax: level.par, par: level.par, have: level.bullets == null ? null : S.shots + S.stock, hits: S.hits,
      accuracy: S.hits / Math.max(S.shots, 1), longest: Math.round(S.longest), chain: S.chain, style: style(), styleNeed: level.style,
      time: S.time, bells: S.bells, bellsMax: 3, bellIds: [...S.bellIds].sort(), checkpoint: S.check, reason: won ? '' : S.reason,
      // what the next ring still needs
      next: !won || stars > 2 || !level.par ? null : few ? { ring: 3, kind: 'style', now: style(), want: level.style } : { ring: 2, kind: 'bullets', now: S.shots, want: level.par }, ...(won ? {} : G.losses.said()), ...G.mission.result?.()
    };
    G.emit('won', { ...told });
  };
  /** the picture is ready for the end screen */
  G.end = () => {
    if (ended) return;
    ended = true;
    tell();
    G.emit('end', { ...told });
  };

  // ---------------------------------------------------------------- the middle of the picture moves to where no text lies
  const shift = { x: 0, y: 0, set: false };
  G.aside = () => {
    if (G.alone) { cam.shift.x = (G.alone.left + view.W - G.alone.right) / view.W - 1; cam.shift.y = (G.alone.top + view.H - G.alone.bottom) / view.H - 1; return; }      // portrait(): for the picture somebody shares
    const { W, H, safe: s } = view, none = !(s.top || s.right || s.bottom || s.left), l = none && !view.tall ? W * 0.42 : s.left,
      b = none && view.tall ? H * 0.45 : s.bottom, x = (l + W - s.right) / W - 1, y = (s.top + H - b) / H - 1;
    if (!shift.set) {
      shift.x = x;
      shift.y = y;
      shift.set = true;
    }
    shift.x = damp(shift.x, x, 3, G.dt);
    shift.y = damp(shift.y, y, 3, G.dt);
    cam.shift.x = shift.x;
    cam.shift.y = shift.y;
  };

  // ================================================================ loading
  const got = {}, done = {};
  const isImage = (f) => f.endsWith('.pic.bin');
  const file = (f) => got[f] ||= (isImage(f) ? grab(ctx.assets + f).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.blob(); }) : loadPack(ctx.assets + f)).then((x) => { done[f] = true; return x; }, (e) => { delete got[f]; throw e; });
  /** a file of grey strips (dev/canyon-sniper/pics.py) -> { tex: one texture each, width, mini: the first one again, small, for the game to read }. One after the other is opened, goes to the graphics chip
   *  as one number a point and is let go of. As one large picture Safari held three copies of up to 37 MB. The textures belong to who asks for them: free() */
  async function picture(f) {
    const blob = await file(f), head = new Uint32Array(await blob.slice(0, 48).arrayBuffer()), n = head[1], side = head[2], out = { tex: [], width: 0, mini: null, free() { for (const t of out.tex) t.dispose(); } };
    for (let i = 0, at = 12 + n * 4; i < n; i++) {
      const img = await createImageBitmap(blob.slice(at, at += head[3 + i], 'image/webp'), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(img);
      out.width = img.width;
      if (side && !i) {
        const x = new OffscreenCanvas(side, side).getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, side, side);
        const d = x.getImageData(0, 0, side, side).data, h = new Uint8Array(side * side);
        for (let k = 0; k < h.length; k++) h[k] = d[k * 4];
        out.mini = { n: side, h };
      }
      t.format = THREE.RedFormat;
      t.flipY = false;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      core.renderer.initTexture(t);
      img.close();
      out.tex.push(t);
    }
    return out;
  }
  const stem = (f) => f.split('/').at(-1).split('.')[0];
  /** fetches a list of [name, KB] and tells the page how far it is */
  async function files(list) {
    const all = list.reduce((s, [, kb]) => s + kb, 0);
    const tell = () => G.emit('progress', 0.92 * list.reduce((s, [f, kb]) => s + (done[f] ? kb : 0), 0) / all);
    tell();
    await Promise.all(list.map(([f]) => file(f).then(tell)));
  }
  /** today's bullet as a level: made from its date, see daily.js. Everybody shoots with the same bullet, whatever rifle it is (even) */
  const today = (day = new Date().toISOString().slice(0, 10)) => {
    const plan = planOf(String(day));
    return { id: 'daily', day: plan.day, plan, place: plan.place, light: plan.light, wind: Math.abs(plan.wind.base) > 3.4 ? 2 : 1, par: 1, style: 1, distance: Math.round(plan.dist), seconds: 0, bells: 0, checkpoints: 0, bullets: 1, clip: 1, even: true, exact: true, windMarks: 1 };
  };
  /** the files of a mission: a list, or a list made for this level */
  const partsOf = (L) => { const f = MISSION[L.base || L.id]?.files; return (typeof f === 'function' ? f(L) : f) || []; };
  /** every file of a place and of its missions */
  const filesOf = (place) => [...PLACE[place].files, ...LEVELS.filter((l) => l.place === place).flatMap(partsOf)].map(([f]) => f);
  /** what belongs only to other places leaves the memory */
  const forget = (place) => {
    const keep = new Set([...COMMON.map(([f]) => f), ...filesOf(place)]);
    for (const f in got) if (!keep.has(f) && !f.startsWith('arms/')) {
      // models that several missions of that place shared belong to none of them: they go here
      got[f].then((p) => { for (const k in p?.geo) p.geo[k].dispose(); }, () => {});
      delete got[f]; delete done[f]; }
  };
  /** the same list, opened, by short name */
  const opened = async (list) => {
    const out = {};
    for (const [f] of list) out[stem(f)] = isImage(f) ? await picture(f) : await file(f);
    return out;
  };
  /** things every mission needs: built once */
  async function common() {
    if (G.rifle) return;
    const gear = G.gear = await file('gear.bin');
    G.props = await file('props.bin');
    G.scopeY = gear.js.scopeY;
    core.base.pack(G.props);
    G.fx = createFx(core, post, metals, await picture('smoke.pic.bin'));
    G.rifle = createRifle(core, metals, G.fx, gear, G.play);
    G.rifle.setEtch(post.etchTex);
    G.gun = createGun(G);
    G.flight = createFlight(G);
    G.deaths = createDeaths(G);
    G.losses = createLosses(G);
    const p = createProps(G);
    G.bell = p.bell;
    G.flags = p.flags;
    G.show = createShow(G);
    G.photo = createPhoto(G, (all) => { frame(0); if (!all) G.rifle.show(false); });
  }
  // ================================================================ what the player has chosen in the armoury
  const armsOf = (g) => [...['rifle', 'scope', 'muzzle'].map((k) => g[k]).filter((id) => !/^(longhorn|brass|plain)$/.test(id)), ...(g.charm === 'none' ? [] : ['charm-' + g.charm])];
  let chosen = gearOf(), dressing = null;
  /** puts it on, as soon as its files are there. smooth: in front of the player's eyes. even: the same bullet for everybody */
  async function dress(g, smooth = false, even = false) {
    const mine = dressing = {}, packs = {}, hold = (h) => { Object.assign(G.hand, h, level?.clip ? { clip: Math.min(level.clip, h.clip) } : {}); G.rifle.handle(G.hand); };
    hold(handling(g, even));                 // the numbers at once: a run may start before the last file is there
    await Promise.all(armsOf(g).map(async (id) => { packs[id] = await file(`arms/${id}.bin`).catch(() => null); }));
    if (dead || mine !== dressing) return;
    // a part that could not be fetched: the first one of its kind does it as well
    const safe = gearOf({ ...g, ...Object.fromEntries(['rifle', 'scope', 'muzzle'].filter((k) => packs[g[k]] === null).map((k) => [k, ''])) });
    G.rifle.wear(safe, packs, smooth);
    if (G.rifle.voice[0] !== 'bolt') ctx.sound.need?.('arms');
    hold(handling(safe, even));
    post.setGlass({ ...GLASS[safe.scope], ...(MARKS[safe.mark] ? { lines: MARKS[safe.mark] } : {}) });
  }
  function lightUp(name) {
    G.place.setLight(name);
    const light = G.place.light;
    FX.uExp.value = light.exposure;
    FX.uCool.value.copy(light.cool);
    FX.uWarm.value.copy(light.warm);
    FX.uSat.value = light.sat;
  }
  /** the armoury: the rifle on its ledge in the best light of the place. Call it again with another gear: the parts change in front of the player. tab: the part to show; the camera glides there and stays */
  function showcase(wish, tab) {
    if (!G.mission) return;
    const g = gearOf(wish), first = S.cam !== 'show', kind = tab || (first ? 'rifle' : KINDS.find((k) => g[k] !== shown[k]) || 'rifle');
    shown = g;
    if (first) {
      attract();
      S.cam = 'show';
      if (G.place.evening && G.place.evening !== G.mission.light) lightUp(G.place.evening);
    }
    G.show.look(kind, first);
    dress(g, !first);
  }
  let shown = chosen;
  function leaveShow() {
    if (S.cam !== 'show') return;
    S.cam = '';
    G.show.leave();
    if (G.place.evening && G.place.evening !== G.mission.light) lightUp(G.mission.light);
    dress(chosen, false, level.even);      // what was only looked at stays in the armoury
  }
  let loading = null, stands = () => {};
  async function load(id, options = {}) {
    const L = id === 'daily' ? today(options.daily) : levelOf(id), gear = gearOf(options.gear);
    if (!L) throw new Error('no level ' + id);
    G.bellsHad = new Set(options.bells || []);      // golden bells found in earlier runs: they shine and ring, and are not counted again
    G.found = new Set(options.found || []);      // surprises found in earlier runs (album.js): not told again
    G.novice = !!options.novice;      // somebody who has not won it yet: first.js, and the hands in gun.js
    if (level?.id !== id) G.fails = 0;
    if (level?.id === id && level.day === L.day && G.mission) {
      // the same mission with other things in hand
      loading = {};
      leaveShow();
      chosen = gear;
      await dress(gear, false, L.even);
      G.emit('progress', 1);
      return;
    }
    // Everything is fetched and opened first; what is on screen stays until the new things are ready
    const mine = loading = {}, late = () => dead || mine !== loading;
    const P = PLACE[L.place], M = MISSION[L.base || id];   // base: a hard shot is played with the module of the mission it comes from
    const all = Promise.all([P.module(), M.module(), files([...COMMON, ...P.files, ...partsOf(L), ...armsOf(gear).map((n) => [`arms/${n}.bin`, ARM])])]);
    ctx.sound.after?.(new Promise((ok) => { stands = ok; all.catch(ok); }));      // the picture first, then the sounds: opening them takes as much memory as the place itself
    const [placeModule, missionModule] = await all;
    if (late()) return;
    await common();
    const fresh = G.place?.id !== L.place, ofPlace = await opened(P.files.filter(([f]) => fresh || !isImage(f))), ofMission = await opened(partsOf(L));
    if (late()) {
      for (const p of Object.values(ofPlace)) p.free?.();
      return;
    }
    leaveShow();
    pristine = false;
    G.mission?.dispose();
    G.mission = null;
    G.fx.clear();
    G.deaths.clear();
    if (fresh) {
      G.place?.dispose();
      G.place = placeModule[P.make](core, metals, { ...ofPlace, gear: G.gear, mirror: post.mirror }, G);
      G.fx.setGround(G.place.ground);
      forget(L.place);
    } else G.place.whole?.();      // the same place again: what the last mission broke or changed there is as it was
    G.level = level = L;
    chosen = gear;
    await dress(gear, false, L.even);
    if (dead) return;
    const mission = missionModule[M.make](G, { ...ofPlace, ...ofMission });
    await ahead();
    if (late()) { mission.dispose(); return; }
    G.mission = mission;
    lightUp(G.mission.light);
    warm();
    begin(0);
    attract();
    frame(1 / 60);
    core.shadow.drawStill();
    render();
    pristine = true;
    G.emit('progress', 1);
    stands();
    packsDone();
    rest = filesOf(L.place);
    restT = 0;
  }
  // the other missions of this place come along quietly once this one is played, so that they start at once and take nothing from the first picture and its sounds
  let rest = null, restT = 0;
  let pristine = false;       // nothing has been played since loading: all that stands still still stands where its shadow was drawn
  function fetchRest(dt) {
    if (!rest || (restT += dt) < (S.cam === 'attract' ? 12 : 20) && !ended) return;
    for (const f of rest) file(f).catch(() => {});
    rest = null;
  }
  /** orders the programs ahead of the first picture, a few at a time: the browser builds them side by side, while the page goes on. One after the other it would stand still for many seconds
   *  on the first visit (Safari, Firefox); all sixty in one go take 150 MB in Safari for that moment. */
  const blank = new THREE.Scene();
  async function ahead(most = 8) {
    const { renderer } = core, end = performance.now() + 15000, seen = new Set(), known = new Set(renderer.info.programs), open = new Set();
    const wait = async (n) => {
      while (performance.now() < end) {
        for (const p of open) if (p.isReady()) open.delete(p);
        if (open.size <= n || dead) return;
        await new Promise((ok) => setTimeout(ok, 4));
      }
    };
    for (const root of [core.world, G.fx.air, core.shadow.moving, core.shadow.still, core.shadow.hand]) {
      const list = [];
      root.traverse((o) => { if (o.material) list.push(o); });
      for (const o of list) {
        const key = `${o.material.uuid}${o.isInstancedMesh ? 'i' : ''}${o.instanceColor ? 'c' : ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        renderer.compile(o, cam, blank);
        for (const p of renderer.info.programs) if (!known.has(p)) { known.add(p); open.add(p); }
        if (open.size >= most) await wait(most - 1);
        if (dead) return;
      }
    }
    await wait(0);
  }
  /** draws everything once behind the curtain, so that nothing has to be compiled in the middle of a shot */
  function warm() {
    const all = [], roots = [core.world, G.fx.air, core.shadow.moving, core.shadow.still, core.shadow.hand];
    for (const root of roots) root.traverse((o) => {
      all.push([o, o.visible, o.count, o.geometry]);
      o.visible = true;
      if (o.isInstancedMesh && !o.count) o.count = 1;
      if (o.userData.near) o.geometry = o.userData.near;
    });
    const inst = [];
    for (const root of roots) root.traverse((o) => {
      if (o.geometry?.isInstancedBufferGeometry && !o.geometry.instanceCount) {
        inst.push(o.geometry);
        o.geometry.instanceCount = 1;
      }
    });
    cam.position.copy(G.gun.EP);
    cam.fov = 60;
    core.lens();
    core.shadow.drawStill();
    core.shadow.drawMoving(V3.set(0, 300, -900), 60);
    G.rifle.castShadow();
    post.drawWorld(false, G.place.sky);
    post.drawAir(G.fx.air, G.place.light.shaft);
    post.keepSoft();
    post.drawFinal(S.cam === 'film');
    if (tier.mirror) post.drawMirror(G.place.mirrorLevel ?? 1.2, G.place.sky);
    for (const g of inst) g.instanceCount = 0;
    for (const [o, v, c, g] of all) {
      o.visible = v;
      if (o.isInstancedMesh) o.count = c;
      if (g) o.geometry = g;
    }
  }

  // ================================================================ beginnings and endings
  /** the name of the mission and what is to be done: the page shows it as long as show is true */
  const title = (show) => { if (!!S.titled === show) return; S.titled = show; G.emit('title', { show }); };
  function begin(n) {
    title(false);
    const keep = n > 0 && saved;
    // A hard shot counts every bullet. But whoever tries again from a checkpoint finds at least the share of the parts that are left, and up to three more after lost tries: else he would come back to a part that cannot be won
    const share = level.bullets == null ? null : Math.ceil(level.bullets * (1 - n / ((level.checkpoints || 0) + 1))) + Math.min(G.fails || 0, 3);
    S.stock = keep && saved.stock != null ? Math.max(saved.stock, share) : level.bullets ?? null;
    for (const k in parts) delete parts[k];
    Object.assign(parts, keep ? saved.parts : {});
    Object.assign(
      S,
      {
        t: 0, w: 0, ts: 1, play: false, won: false, decided: 0, over: 0, reason: '', check: n, yaw: 0, pitch: -7.2 * RAD, shots: 0, hits: 0, bells: 0, bellIds: [], time: 0,
        longest: 0, chain: 0, holes: [], styles: {}, zoomed: false
      },
      keep ? { shots: saved.shots, hits: saved.hits, bells: saved.bells, bellIds: [...saved.bellIds], time: saved.time, longest: saved.longest, chain: saved.chain, holes: [...saved.holes] } : {}
    );
    // (not in trials, watches, and not for the bullet of the day)
    S.lesson = G.lost?.at === level.id + ' ' + n && G.lost.n >= 2 && G.lost.n % 2 === 0 && !level.isRange && !level.isWatch && level.id !== 'daily' ? G.lost.kind || '' : '';
    S.shots0 = S.shots;
    S.wants = '';
    hints = new Set();
    tip.key = '';
    tip.at = -9;
    if (!n) {
      saved = null;
      tip.after = {};
    }
    tip.again = n ? tip.after[n] : null;
    ended = false;
    told = null;
    for (const k of ['train', 'rotor', 'heart']) G.stopLoop(k, 0.2);
    G.fx.clear();
    G.deaths.clear();
    G.flight.stop();
    G.losses.reset(); S.toFilm = false;
    G.gun.reset();
    FX.uFade.value = 0;
    FX.uSc.value.x = 0;
    G.mission.begin(n);
    const f = G.mission.frame();
    S.yaw = f.y;
    S.pitch = f.p;
    G.gun.layout();
    if (!pristine) core.shadow.stale = true;
  }
  function attract() {
    leaveShow();
    if (S.cam !== 'attract' || !level) begin(0);
    S.cam = 'attract';
    S.play = false;
    G.mission.st.phase = 'attract';
    shift.set = false;
    ctx.canvas.style.cursor = '';
  }
  function ready() {
    pristine = false;
    S.cam = 'eye';
    S.play = true;
    S.it = 0;
    title(false);
    G.mission.opening?.end?.();
    ctx.canvas.style.cursor = 'none';      // the ring in the middle is where one looks, a second cross beside it would only confuse
    G.emit('ready');
  }
  const flown = S.flown = new Set();
  /** known: the player has seen the opening of this mission before (in this visit the game remembers it by itself), then it is short */
  function start(o = {}) {
    leaveShow();
    begin(0);
    S.cam = 'intro';
    S.it = 0;
    S.quick = !!o.known || flown.has(level.id);
    flown.add(level.id);
    G.mission.opening.begin?.(S.quick);
    title(true);
  }
  /** from the beginning, or { checkpoint: true }: from the last checkpoint */
  function restart(o = {}) {
    leaveShow();
    begin(o.checkpoint ? S.check : 0);
    ready();
  }
  /** opening: { hero(t, P, K) -> angle: a camera beside the hero of the mission, t seconds after the start; or from, look: a place that stands. hold: how long. begin(quick), end(): what the mission puts there for it and takes away again } */
  const lasts = () => S.quick ? QUICK : (G.mission.opening.hold ?? HERO) + HOME;
  function opening(dt) {
    // first the hero of the mission from close by, then in one breath back to the ledge
    S.it += dt;
    const o = G.mission.opening, all = lasts(), len = S.quick ? QUICK : HOME, k = clamp((S.it - all + len) / len, 0, 1);
    let e = S.quick ? 0.35 + 0.65 * (1 - (1 - k) ** 2.6) : sstep(0, 1, k ** 0.62);
    if (G.reduced) e = +(k > 0.35);      // less motion: the hero, then a cut to the ledge
    G.gun.eyeCam();
    P0.copy(cam.position);
    Q0.copy(cam.quaternion);
    const fov = cam.fov;
    let wide = fov + 10;
    if (o.hero) wide = o.hero(S.it, V3, V4);
    else { const s = Math.min(S.it, HERO + 0.4); V3.set(...o.from); V4.set(...o.look); V3.addScaledVector(P1.copy(V4).sub(V3).normalize(), 5 * s); V3.x += 3 * s; }      // a place that stands: a slow step towards it
    cam.position.copy(V3);
    cam.up.set(0, 1, 0);
    cam.lookAt(V4);
    Q1.copy(cam.quaternion);
    cam.quaternion.slerpQuaternions(Q1, Q0, sstep(0, 1, e));
    const s = Math.sin(Math.PI * e);
    cam.position.lerpVectors(V3, P0, e);
    cam.position.x -= s * 14;
    cam.position.y += s * 10 + 0.55 * s;
    cam.fov = lerp(wide, fov, e);
    cam.near = 1.2;
    FX.uStreak.value.set(0.5, 0.5, G.reduced || !k ? 0 : 0.13 * Math.sin(Math.PI * Math.min(1, k * 1.4)), 0.12);
    if (S.it > all - 0.35) title(false);
    if (k >= 1) {
      FX.uStreak.value.z = 0;
      ready();
    }
  }

  // ================================================================ one step
  function step(dt) {
    const M = G.mission;
    S.t += dt;
    G.dt = dt;
    tipStep(dt);
    if (S.decided) {
      tell();
      S.decided += dt;
    }
    if (S.play && S.cam !== 'film') S.time += S.cam === 'flight' ? G.flight.fl.teach ? 0 : dt * 0.6 : dt;      // riding along costs no more than it did when the rides were shorter
    M.aimTargets();
    if (S.play && S.cam === 'eye') wish(M);
    M.story(S.cam === 'flight' ? G.flight.fl.teach ? 0 : dt * 0.35 : dt);      // while one watches a bullet, the others hardly get on
    if (S.toFilm) { S.toFilm = false; G.losses.start(); }
    if (S.over && (S.over += dt) > (S.cam === 'lost' ? LOSS : 2.6)) G.end();
    // the world slows while the breath is held, on the viaduct, beside the bullet; it stops for a blink when something is hit
    // a trial counts seconds: there the world keeps its time while one aims
    S.flow = Math.min(M.slowmo(), lerp(1, M.keepsTime ? 1 : AIMING, S.play ? sstep(0.5, 1, S.sc) : 0)) * lerp(1, HELD * (G.hand.still ?? 1), M.keepsTime ? 0 : S.hush);
    if (S.cam === 'eye') {
      S.ts = S.flow;
      if (S.stop > 0) {
        S.stop -= dt;
        S.ts = 0.02;
      }
    } else S.ts = S.cam === 'flight' ? G.flight.slow : S.cam === 'film' ? M.filmRate() : 1;
    const w = dt * S.ts;
    S.w += w;
    U.uTime.value = S.w;
    S.wind = M.wind(S.w) * (level.windK || 1);
    M.move(w);
    M.aimTargets();
    G.gun.step(dt);
    G.gun.shotStep(dt);
    if (S.cam !== 'eye') {
      FX.uSc.value.x = 0;
      FX.uAim.value = 0;
      cam.near = 1.2;
      if (S.cam !== 'attract' && S.cam !== 'quiet' && !ended) cam.shift.x = cam.shift.y = 0;
    } else shift.set = false;
    if (S.cam === 'eye') G.gun.eyeCam();
    else if (S.cam === 'intro') opening(dt);
    else if (S.cam === 'flight') G.flight.step(dt);
    else if (S.cam === 'film') {
      M.film(dt);
      if (ended) G.aside();      // the card came before the film was over
    }
    else if (S.cam === 'lost') G.losses.step(dt, ended);
    else if (S.cam === 'quiet') {
      M.quiet(dt);
      G.aside();
    } else {
      M.attract(dt);
      if (S.cam === 'show') G.show.step(dt);
    }
    if (S.stock === 0 && S.bullets === 0 && S.play && S.cam === 'eye' && !G.gun.shot.on && S.ready <= 0 && !G.mission.patient) G.fail('bullets');
    const lane = G.fx.lane, t = S.focus;
    lane.on = !!t?.on && S.cam === 'eye';
    lane.target = t;
    if (lane.on) {
      lane.from.copy(G.gun.EP);
      lane.dir.copy(t.pos).sub(lane.from);
      lane.dist = lane.dir.length();
      lane.dir.divideScalar(lane.dist);
      lane.r = t.r * 1.6;
    }
    G.deaths.step(w);
    G.fx.step(w, dt, S.wind * 1.5 / (level.windK || 1));      // in the wind of a hard shot the steam of a train would lie over what is to be hit
    G.place.step(w, S.w, S.wind);
    G.rifle.step(dt, { wind: S.wind, yaw: S.yaw, wide: S.cam === 'eye', reload: S.reload });
  }
  /** what the part is about just now, and, after two lost tries at the same place, the look at it */
  function wish(M) {
    const first = (l) => l.reduce((a, t) => t.on && !t.hidden && !t.bell && !t.ghost && t.kind !== 'gift' && t.dist > 120 && !(a && (a.rank || 0) <= (t.rank || 0)) ? t : a, null);
    if (S.lesson) {
      const t = S.t > 0.7 && S.sc < 0.05 && !G.gun.shot.on ? first(M.targets.filter((q) => q.kind === S.lesson)) : null;
      if (t) { S.lesson = ''; G.flight.teach(t); } else if (S.t > 16 || S.shots > S.shots0) S.lesson = '';
    } else if ((S.wishT = (S.wishT || 0) + 1) % 30 === 0) S.wants = first(M.targets)?.kind || S.wants;
  }
  let wasGlass = false, wasCam = '', soft = false;
  /** the machines: which are in the picture, and how finely */
  function choose(glass) {
    const visible = (m, there, r, near) => {
      const o = m.userData;
      m.visible = o.caster.visible = false;
      if (!there) return;
      const size = o.pos.distanceTo(cam.position) * U.uPix.value * view.DPR;
      m.geometry = size < near * tier.near ? o.near : o.far;
      m.visible = core.seen(o.pos, r, glass);
      o.caster.visible = o.pos.distanceTo(shadowAt) < shadowR * 1.45 + 26;
    };
    G.mission.look(visible);
    G.deaths.look(visible);
  }
  /** once a picture: what is seen, and what the page may know */
  function frame(dt) {
    S.frame++;
    G.rifle.show((S.cam === 'eye' && S.sc <= 0.5) || (S.cam === 'intro' && cam.position.distanceTo(G.gun.EP) < 260) || S.cam === 'show');      // from further away it is smaller than a few pixels
    core.lens();
    const glass = G.gun.glass(), inGlass = S.cam === 'eye' && S.sc > 0.5;
    if (inGlass && !wasGlass) soft = true;
    if (wasCam !== S.cam) wasCam = S.cam;
    wasGlass = inGlass;
    shadowR = G.mission.shadowAt(shadowAt);
    if (G.photo.on) shadowR = G.photo.shadow(shadowAt, shadowR);
    G.mission.lamps(G.fx.lamp);
    G.deaths.lamps(G.fx.lamp);
    G.place.look(glass, S.frame);
    choose(glass);
    G.fx.flush(S.cam === 'eye' && S.sc <= 0.5 || S.cam === 'quiet' || S.cam === 'attract');
    soundStep(dt);
    fill();
  }
  // What the other half of the eye still sees around the scope: the wide look without the rifle, as a blur. It is drawn at a quarter of the size and in parts, while the scope comes up,
  // so that no picture has to draw the whole world twice; what is missing when the glass opens comes then
  const wide = { part: 0, of: 4, last: 0, bin: new Map(), at: new THREE.Vector3(), turn: new THREE.Quaternion(), fov: 0, x: 0, y: 0 };
  /** too small to leave a trace in a blur: machines seen from afar, splinters */
  const trifle = (o) => { const u = o.userData; return u.tiny || u.near && u.pos && u.near.boundingSphere && u.near.boundingSphere.radius < 0.035 * u.pos.distanceTo(cam.position); };
  const nothing = () => {};
  function drawWide() {
    // look() is asked again within the same picture: it may choose, but nothing is to be gathered twice (G.again) and no lamp lit twice
    const lamp = G.fx.lamp;
    G.fx.lamp = nothing;
    G.again = true;
    const u = S.sc, near = tier.near, rifle = G.rifle.rig.visible, first = wide.part === 0;
    S.sc = 0.5;
    G.gun.eyeCam();
    if (first) { wide.at.copy(cam.position); wide.turn.copy(cam.quaternion); wide.fov = cam.fov; wide.x = cam.shift.x; wide.y = cam.shift.y; }
    else { cam.position.copy(wide.at); cam.quaternion.copy(wide.turn); cam.fov = wide.fov; cam.shift.x = wide.x; cam.shift.y = wide.y; }
    G.rifle.show(false);
    core.lens();
    tier.near = near * 0.2;      // a blur needs no fine models
    G.place.look(0, 0);
    choose(0);
    if (first) {
      // parts of about the same weight; what appears later belongs to the last one
      const all = [];
      core.world.traverseVisible((o) => { const g = o.geometry; if (g && !trifle(o)) all.push([o, (g.index || g.attributes.position)?.count * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1) || 0]); });
      wide.bin.clear();
      wide.of = clamp(Math.ceil(all.reduce((n, a) => n + a[1], 0) / 3 / 34000), 3, 8);
      const sum = new Array(wide.of).fill(0);
      // what one can see through (falls, mist, glass) comes last, or the rock behind it would be painted over it
      for (const [o, n] of all.sort((a, b) => b[1] - a[1])) { const i = o.material.transparent && o.material.depthTest ? wide.of - 1 : sum.indexOf(Math.min(...sum)); sum[i] += n; wide.bin.set(o, i); }
    }
    const moved = [];
    core.world.traverseVisible((o) => { if (o.geometry && (trifle(o) || (wide.bin.get(o) ?? wide.of - 1) !== wide.part)) { o.layers.disable(0); moved.push(o); } });
    post.drawWide(first, G.place.sky);
    for (const o of moved) o.layers.enable(0);
    wide.part++;
    tier.near = near;
    S.sc = u;
    G.gun.eyeCam();
    G.rifle.show(rifle);
    core.lens();
    G.place.look(G.gun.glass(), 0);
    choose(G.gun.glass());
    G.fx.lamp = lamp;
    G.again = false;
  }
  let drawnR = 0, late = 0, handAge = 0, movedAge = 0;      // late: pictures the big map has waited; handAge: pictures with the rifle in view since its shadow was drawn
  const drawnAt = new THREE.Vector3(), shadowAt = new THREE.Vector3();
  let shadowR = 60;
  function update(dt) {
    if (!G.mission) return;
    if (G.photo.on) { G.photo.step(dt); return; }
    // a pause stops everything, however long it lasts
    const n = S.paused ? 0 : Math.max(1, Math.ceil(dt * 60 - 0.01)), h = dt / n;
    for (let i = 0; i < n; i++) step(h);
    frame(S.paused ? 0 : dt);
    fetchRest(dt);
  }
  function render() {
    if (!G.mission) return;
    const r = core.renderer, { shadow } = core;
    r.info.reset();
    // where the moving things get their shadow only every second or third picture, the big map is drawn in one between
    const thrifty = tier.every > 1, jump = Math.abs(drawnR - shadowR) > (thrifty ? 0.25 * shadowR : 0) || drawnAt.distanceTo(shadowAt) > shadowR * (thrifty ? 0.5 : 0.1), area = shadowR < 40 || S.frame % (tier.every > 1 && S.cam === 'film' ? tier.every + 1 : tier.every) === 0,
      big = shadow.stale && (!thrifty || !area && !jump || ++late > (shadow.calm && shadowR >= 40 ? 6 : 1));
    if (big) { shadow.drawStill(!thrifty); late = 0; }
    // over a wide area nothing moves far in one picture: there the map may be a few pictures old, except when the view jumps
    let moved = false;      // something has been drawn besides the picture itself: enough for this one
    const busy = soft && wasGlass && wide.part < wide.of && thrifty;      // the picture in which the scope opens has enough to do
    const due = thrifty && G.rifle.rig.visible && (handAge > 1 && S.frame % tier.every > 0 || handAge > 8 && S.cam !== 'show');      // a small area is drawn in every picture, but now it is the rifle's turn
    // while the scope comes up, a part of the blur around it is drawn in every picture or two: for that quarter of a second the small map may be up to four pictures old
    const opening = thrifty && S.cam === 'eye' && S.sc > wide.last && S.sc <= 0.5 && wide.part < wide.of && ++movedAge < 4;
    if (!busy && !due && !opening && area && !(big && shadow.crowd) || jump) {
      moved = true;
      movedAge = 0;
      shadow.drawMoving(shadowAt, shadowR);
      drawnAt.copy(shadowAt);
      drawnR = shadowR;
    }
    if (S.cam !== 'eye' || S.sc <= wide.last && S.sc <= 0.5) wide.part = 0;
    else if (S.sc <= 0.5 && wide.part < wide.of && (tier.every < 2 || !moved && !big || wide.of - wide.part > (0.5 - S.sc) / (S.sc - wide.last) / 2)) { drawWide(); moved = true; }      // in the pictures without a shadow map, or in every one if the scope comes up from halfway
    wide.last = S.sc;
    if (soft && wasGlass) {
      soft = false;
      while (wide.part < wide.of) drawWide();
      post.keepSoft();
      wide.part = 0;
    }
    // the rifle's own: in turn with the ones above, except when somebody looks at it from close by
    if (G.rifle.rig.visible) handAge++;
    if (G.rifle.rig.visible && (!thrifty || S.cam === 'show' || !big && !moved && S.frame % tier.every || handAge > 8)) { G.rifle.castShadow(); handAge = 0; }
    if (!wasGlass && G.place.wantsMirror?.()) {
      const v = G.rifle.rig.visible;
      G.rifle.show(false);
      post.drawMirror(G.place.mirrorLevel ?? 1.2, G.place.sky);
      G.rifle.show(v);
    } else post.mirror.uMirrorOn.value = 0;
    post.drawWorld(true, G.place.sky);
    post.drawAir(G.fx.air, G.place.light.shaft, G.mission.bow || 0);
    post.drawFinal(S.cam === 'film');
    calls = r.info.render.calls;
    tris = r.info.render.triangles;
    if (G.photo.on) G.photo.drawn();
  }

  // ================================================================ what the page reads, always the same object
  const state = {
    phase: 'attract', stage: '', scoped: false, zoom: 1, bullets: 5, bulletsMax: 5, reloading: false, scope: { x: 0, y: 0, r: 0 },
    wind: { x: 1, strength: 0 }, range: 0, breath: 1, holding: false, cancel: false, targetsLeft: 0, targets: 0,
    marker: { on: false, off: false, x: 0.5, y: 0.5, angle: 0, kind: '' }, checkpoint: 0, time: 0, score: 0, shots: 0, bells: 0, danger: 0,
    slow: 1, stock: -1, timeLeft: -1, streak: 0
  };
  G.state = state;
  function fill() {
    const M = G.mission, s = state, m = s.marker, t = S.focus;
    s.phase = S.cam === 'attract' || S.cam === 'show' ? 'attract' : S.cam === 'intro' ? 'intro' : ended ? 'end' : S.cam === 'film' || S.cam === 'quiet' ? 'film' : S.cam === 'flight' ? 'ride' : S.over ? 'lost' : 'play';
    s.stage = M.stage;
    s.scoped = S.cam === 'eye' && S.sc > 0.5;
    s.zoom = Math.tan(23 * RAD) / Math.tan(S.zoom);
    s.bullets = S.bullets;
    s.bulletsMax = S.bulletsMax;
    s.stock = S.stock ?? -1;                                                 // hard shots and the daily one: all the bullets there are, the ones in the rifle included. -1: no end of them
    s.reloading = S.reload >= 0;
    s.wind.x = S.wind < 0 ? -1 : 1;
    s.wind.strength = G.gun.windy() ? Math.abs(S.wind) : 0;                  // where the scope takes care of it there is nothing to read
    s.range = S.open ? 0 : S.rangeS;                                       // 0: nothing but sky and haze in the glass
    s.breath = S.breath;
    s.holding = S.hush > 0.5;
    s.cancel = S.cancel > 0.5;
    s.timeLeft = -1;                                                         // the range: seconds left, and how many hits in a row
    s.streak = 0;
    M.count(s);
    if (s.scoped) {
      const c = G.gun.circle;
      s.scope.x = c.x;
      s.scope.y = c.y;
      s.scope.r = c.r * 1.26;
    }
    s.checkpoint = S.check;
    s.time = S.time;
    s.score = total();
    s.shots = S.shots;
    s.bells = S.bells;
    s.danger = M.danger;
    s.slow = S.ts;
    m.on = !!t?.on && s.phase === 'play' && !s.scoped;
    if (!m.on) return;
    m.kind = t.kind;
    V3.copy(t.pos).applyMatrix4(cam.matrixWorldInverse);
    const behind = V3.z > 0;
    V3.applyMatrix4(cam.projectionMatrix);
    let x = V3.x * (behind ? -1 : 1), y = V3.y * (behind ? -1 : 1);
    m.angle = Math.atan2(-y / view.W * view.H, x);
    m.off = behind || Math.abs(x) > 0.94 || Math.abs(y) > 0.94;
    if (m.off) {
      const k = 0.9 / Math.max(Math.abs(x), Math.abs(y), 1e-3);
      x *= k;
      y *= k;
    }
    m.x = x * 0.5 + 0.5;
    m.y = 0.5 - y * 0.5;
  }

  const resize = (w, h, dpr) => {
    view.W = w;
    view.H = h;
    view.DPR = dpr;
    cam.aspect = w / h;
    post.resize();
    G.gun?.layout();
    if (S.sc > 0.5) soft = true;
  };
  view.W = ctx.width;
  view.H = ctx.height;
  view.tall = view.W / view.H < 0.8;
  resize(ctx.width, ctx.height, ctx.dpr);
  const lost = (e) => {
    e.preventDefault();
    G.emit('lost');
  };
  ctx.canvas.addEventListener('webglcontextlost', lost);
  /** on to what comes next: over the opening flight into the game, over the finish to the card */
  const skip = () => {
    if (S.cam === 'intro') { title(false); S.it = lasts(); }
    else if (S.decided) G.end();
  };
  /** a touch while the finish plays: on to the next camera. The world runs there unseen and unheard, so nothing is missing afterwards */
  function nextCut() {
    const M = G.mission;
    if (S.decided) {
      if (S.decided > 0.5) skip();
      return;
    }
    if (S.cam !== 'film' || M.cut.seconds < 2.4) return;
    const now = M.cut.n;
    hush = true;
    for (let i = 0; i < 420 && S.cam === 'film' && M.cut.n === now; i++) step(1 / 40);
    hush = false;
  }
  let alone = null;      // where the picture stood before portrait()
  return {
    levels: LEVELS, multi: true, usesTab: true, state, get mouseLook() {
      return S.play && !S.paused;
    },
    load, attract, start, restart, skip, showcase, quit: attract, update, render, resize, setPaused(yes) {
      S.paused = !!yes;
      if (S.cam === 'intro') title(!yes && lasts() - S.it > 0.7);
      if (yes) G.gun?.drop();
      for (const k in loops) loops[k].h.set({ volume: yes ? 0 : loops[k].v }, yes ? 0.5 : 0.8);
    },
    autoplay(yes) {
      S.auto = !!yes;
      G.gun?.drop();
    },
    setQuality(q) {
      core.setTier(q);
      post.resize();
      if (S.sc > 0.5) soft = true;
    },
    /** what the player began with: 'keys', 'mouse' or 'touch' */
    input(kind) {
      if (G.gun) G.gun.inp.keyed = kind === 'keys';
    },
    /** how far the glass turns for what the hand does: 1 as made, 0.4 to 2.5. For finger, mouse and keys */
    setAim(k) {
      S.aimK = clamp(+k || 1, 0.4, 2.5);
    },
    setSafe(s) {
      Object.assign(view.safe, { top: 0, right: 0, bottom: 0, left: 0 }, s);
      G.gun?.layout();
    },
    /** the right stick of a gamepad in the armoury, -1 to 1 each: it turns the rifle like a finger */
    turn(x, y) { if (S.cam === 'show') G.show.push(x, y); },
    /** the photo mode, photo.js: the world stands still, rifle and glass are gone, the player moves the camera. photoZoom(1.1): a tenth closer */
    photo(on) { G.photo?.set(on); }, photoMove(dx, dy) { G.photo?.move(dx, dy); }, photoZoom(k) { G.photo?.zoom(k); },
    /** one picture with the subject in the middle, for sharing, drawn at once: read the canvas before anything else happens. safe: what your own words will cover. portrait(false): as before */
    portrait(on = true, safe = {}) {
      if (!G.mission) return;
      if (on && !G.alone) alone = [cam.shift.x, cam.shift.y];
      G.alone = on ? { top: 0, right: 0, bottom: 0, left: 0, ...safe } : null;
      if (on) G.aside();
      else if (alone) [cam.shift.x, cam.shift.y] = alone;
      frame(0);
      render();
    },
    pointer(e) {
      if (!G.mission || S.paused) return;
      if (S.cam === 'show') { G.show.pointer(e); return; }      // the armoury: turn the rifle
      if (e.type === 'down') {
        if (S.cam === 'intro') {
          skip();
          return;
        }
        if (S.cam === 'flight') G.flight.hurry();
        else if (S.cam === 'film' || S.decided) nextCut();
      }
      G.gun.pointer(e);
    },
    key(name, down) {
      if (!G.mission || S.paused) return;
      if (down && S.cam === 'intro') {
        skip();
        return;
      }
      if (down && S.cam === 'flight') G.flight.hurry();
      if (down && (S.cam === 'film' || S.decided) && /action|enter/.test(name)) nextCut();
      G.gun.key(name, down);
    },
    info: () => ({
      calls, tris, textureMB: Math.round((post.bytes() + core.base.bytes() + (G.place?.own.bytes() || 0) + (G.mission?.own.bytes() || 0)) / 1048576), gpu: { ...core.renderer.info.memory }, puffs: G.fx?.count || 0, cam: S.cam, stage: G.mission?.stage
    }), dispose() {
      dead = true;
      ctx.canvas.removeEventListener('webglcontextlost', lost);
      for (const k in loops) G.stopLoop(k, 0.1);
      G.mission?.dispose();
      G.place?.dispose();
      post.dispose();
      core.dispose();
    },
    debug: { G, S, THREE, choose }, // for the tests in dev/canyon-sniper
  };
}

// What the game asks the sound man for. The lead makes the files (dev/sounds-make.mjs).
export const SOUNDS = {
  ...NEEDLES_SOUNDS,
  ...CHASM, ...ARMS,
  ...RANGE_,
  ...RAVINE_SOUNDS,
  ...WATCH_SOUNDS,
  ...GORGE, ...FJORD,
  shot: { seconds: 2.6, prompt: 'Single shot of a large old bolt-action rifle outdoors, heard by the shooter: sharp dry crack, short deep thump, then a long natural echo rolling away through a wide rock canyon, no music' },
  bolt: { seconds: 0.8, prompt: 'Heavy well-oiled steel rifle bolt worked once, close up: lift, slide back, slide forward, lock, precise metallic clicks, dry, no echo' },
  casing: { seconds: 0.7, prompt: 'One empty brass cartridge falls on sandstone and bounces twice, bright small ringing, close, dry' },
  scope: { seconds: 0.5, prompt: 'Brass telescope tube slides into place, soft smooth metal slide with a gentle click and a tiny breath of cloth, close, quiet' },
  breath: { seconds: 1.4, prompt: 'Calm slow inhale through the nose and then held breath, very close, soft, almost silent' },
  heart: { seconds: 5.7, loop: true, prompt: 'Slow deep heartbeat heard from inside the body, 63 beats per minute, warm low thumps, nothing else, seamless loop' },
  clang: { seconds: 1.0, prompt: 'Bullet strikes thick armour plate far away: hard metallic ping with a short ringing tail, open air' },
  burst: { seconds: 2.4, prompt: 'Machine explodes in open air at a distance: electric crack, then a deep round boom with metal fragments scattering, echo from canyon walls' },
  crash: { seconds: 3.0, prompt: 'Heavy iron railway wagon crashes on rocks far below in a canyon: deep crunch of steel, stones rolling, long distant echo' },
  rotor: {
    seconds: 6, loop: true,
    prompt: 'Two small ducted fans of a hovering clockwork machine, low steady hum with a faint brass whirr, medium distance, seamless loop'
  },
  train: {
    seconds: 8, loop: true,
    prompt: 'Very heavy old armoured steam train at full speed heard across a canyon: pounding wheels on rails, deep rhythmic engine beat, iron rumble, seamless loop'
  },
  horn: { seconds: 3.5, prompt: 'Huge low steam train horn, two dissonant brass notes, far away, long echo through a desert canyon' },
  wind: { seconds: 10, loop: true, prompt: 'High desert wind over a cliff edge, soft gusts, dry grass, wide open space, calm, seamless loop' },
  flight: { seconds: 6.5, prompt: 'Riding beside a bullet in slow motion: airy rushing tone with a fast fluttering spin, low pressure waves, slowly rising tension, ends abruptly' },
  collapse: { seconds: 11, prompt: 'Enormous stone and steel railway bridge collapses slowly into a deep canyon: groaning iron, falling masonry, endless heavy rumble that rolls away into dust and small stones' },
  eagle: { seconds: 1.6, prompt: 'One clear eagle cry high in the open air, lonely, short natural echo' },
  music: {
    seconds: 75, loop: true, music: true,
    prompt: 'Instrumental western adventure score, tense and wide: low plucked strings, muted hand drum, distant whistle-like high strings, slow build of brass towards the end, 90 beats per minute, no vocals'
  },
  bell: { seconds: 2.6, prompt: 'Small golden bronze bell struck once by a bullet far away: bright clear ring with a long sweet shimmering tail, open air, no music' },
  cable: { seconds: 2.2, prompt: 'Thick steel mooring cable snaps under huge tension: sharp metallic crack, then a fast singing whip through the air, open canyon, short echo' },
  fans: {
    seconds: 8, loop: true,
    prompt: 'Four enormous slow airship propellers heard across a canyon: deep soft chopping of air with a low engine drone under it, seamless loop'
  },
  groan: { seconds: 5.0, prompt: 'Hull of a gigantic riveted steel ship bends and slowly tears: long deep metallic groan, popping rivets, wide open space' },
  slide: { seconds: 7.0, prompt: 'Gigantic steel hull slides down a rock wall: grinding screech of iron on stone, boulders breaking loose, deep rumble, growing' },
  wave: { seconds: 9.0, prompt: 'Huge wall of water rushes up a narrow rocky gorge: deep roar that comes closer, crashes past with heavy spray and slowly runs off over stones' }
};
