/**
 * Sound effects — the app's SoundService (lib/game/services/sound_service.dart)
 * on the Web Audio API: the app's own sounds (snd/*.mp3, converted from
 * assets/sounds/sfx), its names, gains, overlap caps and the foundation run
 * (game_scene_mixin.dart playFoundationPlacement).
 *
 * Decoded buffers, so a repeat tap has no lag. Browsers allow audio only after
 * a user activation (pointerup / touchend / click / keydown — a touch's
 * pointerdown is not one): nothing is created or downloaded before it. The
 * first activation never pays for audio inside its handler, so the tap it
 * belongs to stays instant: Chromium and Firefox make the context after the
 * next frame (their autoplay policy honours the page's sticky activation),
 * WebKit (iOS) inside the gesture, where it must (it is cheap there). Every
 * later gesture, and a return to the tab, resumes a context the browser
 * suspended. The sounds are fetched at low priority, the move sounds first.
 * On iOS the page's audio session is set to 'ambient' where supported, like
 * the app's .ambient + mixWithOthers: it follows the silent switch and never
 * stops the player's own music. No vibration on the web (see _tools/solitaire-docs/fx.md).
 *
 * Usage: sound.play('place'); sound.play('foundation', { step: 3 });
 *        sound.foundationRun(); sound.setEnabled(false); sound.setVolume(0.5);
 */

const BASE = new URL('../../snd/', import.meta.url);

/** Every file and how many copies may sound at once (the app's _eventFiles). */
const FILES = {
  tap: 2, selection: 2, win: 1, pickup: 2,
  place_1: 2, place_2: 2, place_3: 2, stack: 2,
  foundation_1: 2, foundation_2: 2, foundation_3: 2, foundation_4: 2,
  foundation_5: 2, foundation_6: 2, foundation_7: 2, foundation_8: 2,
  flip: 2, invalid: 2, undo: 2, draw: 3, recycle: 1, deal_shuffle: 1, deal_tick: 3, hint: 1,
};
/** The rarer sounds (the win fanfare is 65 KB), fetched after the move sounds. */
const LATER = ['win', 'selection', 'recycle'];
const LADDER = 8;
/** Longest gap that still counts as the same foundation run (ms). */
const RUN_WINDOW = 2500;

/** @type {AudioContext|null} */
let ctx = null;
/** @type {GainNode|null} */
let master = null;
/** @type {Map<string, { buf: AudioBuffer, offset: number }>} */
const buffers = new Map();
/** @type {Map<string, Array<{ src: AudioBufferSourceNode }>>} */
const voices = new Map();
let loading = false;
let enabled = true;
let volume = 0.5; // the app's default effects volume
let lastPlace = -1;
let lastDealTick = 0;
let run = 0, lastRunAt = 0;

/** The shared audio context (music.js routes through it), or null before a gesture. */
export function audioContext() {
  return ctx;
}

/**
 * WebKit (Safari, every iOS browser) starts audio only inside the gesture
 * itself, so there the context is made in the handler; elsewhere it waits for
 * the frame after the tap.
 */
const GESTURE_BOUND = typeof window !== 'undefined'
  && ('GestureEvent' in window || 'webkitAudioContext' in window || 'audioSession' in navigator);
let creating = false;

/** Makes the audio context (once), then fetches the sounds in a later task. */
function createContext() {
  if (ctx) return;
  const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
  if (!AC) return;
  try {
    // iOS 16.4+: mix with other apps and follow the silent switch, as the app
    const session = /** @type {any} */ (navigator).audioSession;
    if (session && session.type !== 'ambient') session.type = 'ambient';
  } catch { /* not supported */ }
  try {
    ctx = new AC({ latencyHint: 'interactive' });
  } catch {
    try { ctx = new AC(); } catch { return; } // older webkitAudioContext takes no options
  }
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  // a silent one-sample blip finishes the unlock on older iOS
  const blip = ctx.createBufferSource();
  blip.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  blip.connect(ctx.destination);
  blip.start(0);
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  unlockListeners.forEach((fn) => fn(/** @type {AudioContext} */ (ctx)));
  // the fetches start in their own task: the gesture's handler returns at once
  if (enabled) setTimeout(load, 0);
}

/**
 * Called on every user activation: the first makes the context (see above),
 * the rest resume one the browser suspended (cheap).
 */
function unlock() {
  if (typeof window === 'undefined') return;
  if (ctx) {
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return;
  }
  if (GESTURE_BOUND) {
    createContext();
    return;
  }
  if (creating) return;
  creating = true;
  // after the frame that shows the tap's own response
  requestAnimationFrame(() => setTimeout(() => {
    creating = false;
    createContext();
  }, 0));
}

/** @type {Array<(ctx: AudioContext) => void>} */
const unlockListeners = [];
/** music.js hears when the context first exists. */
export function onUnlock(fn) {
  unlockListeners.push(fn);
}

/** The user-activation events (a touch's pointerdown is not one). */
export const ACTIVATION_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'];
if (typeof window !== 'undefined') {
  for (const type of ACTIVATION_EVENTS) window.addEventListener(type, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  });
}

/** Fetches and decodes one sound (low priority: the table's own requests go first). */
function fetchSound(ac, name) {
  return fetch(new URL(`${name}.mp3`, BASE), /** @type {RequestInit} */ ({ priority: 'low' }))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((data) => new Promise((ok, fail) => ac.decodeAudioData(data, ok, fail)))
    .then((buf) => { buffers.set(name, { buf: /** @type {AudioBuffer} */ (buf), offset: leadIn(/** @type {AudioBuffer} */ (buf)) }); })
    .catch(() => { /* a missing sound must never break the game */ });
}

/**
 * Fetches and decodes every sound once (only after a gesture, only while on):
 * the move sounds first, then the rarer ones.
 */
function load() {
  if (loading || !ctx) return;
  loading = true;
  const ac = ctx;
  const first = Object.keys(FILES).filter((n) => !LATER.includes(n));
  Promise.all(first.map((n) => fetchSound(ac, n))).then(() => Promise.all(LATER.map((n) => fetchSound(ac, n))));
}

/**
 * The sounds start on their first sample; anything quieter before it after
 * decoding is the MP3 encoder's delay, which browsers strip inconsistently.
 * Skipping it keeps every tap instant.
 * @param {AudioBuffer} buf
 */
function leadIn(buf) {
  const limit = Math.min(buf.length, Math.round(buf.sampleRate * 0.15));
  let first = limit;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < Math.min(first, limit); i++) {
      if (Math.abs(d[i]) > 0.001) {
        first = i;
        break;
      }
    }
  }
  if (first >= limit) return 0;
  return Math.max(0, first / buf.sampleRate - 0.0005);
}

/** Plays one file at gain × the player's volume, within its overlap cap. */
function playFile(name, gain = 1) {
  if (!enabled || !ctx || !master) return;
  const entry = buffers.get(name);
  if (!entry) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  const list = voices.get(name) || [];
  // the native pools hand out their players round robin: past the cap, the
  // oldest copy is cut and reused
  while (list.length >= (FILES[name] || 1)) {
    const old = list.shift();
    try { old?.src.stop(); } catch { /* already ended */ }
  }
  const src = ctx.createBufferSource();
  src.buffer = entry.buf;
  let out = /** @type {AudioNode} */ (master);
  if (gain !== 1) {
    const g = ctx.createGain();
    g.gain.value = gain; // gains are ≤ 1, so volume × gain stays ≤ 1 as the app clamps it
    g.connect(master);
    out = g;
  }
  src.connect(out);
  const voice = { src };
  list.push(voice);
  voices.set(name, list);
  src.onended = () => {
    const l = voices.get(name);
    if (l) {
      const i = l.indexOf(voice);
      if (i >= 0) l.splice(i, 1);
    }
    src.disconnect();
    if (out !== master) out.disconnect();
  };
  src.start(0, entry.offset);
}

function stopFile(name) {
  for (const v of voices.get(name) || []) {
    try { v.src.stop(); } catch { /* already ended */ }
  }
  voices.set(name, []);
}

/**
 * The app's sounds, by its SoundService method names.
 * @type {Record<string, (opts?: { step?: number }) => void>}
 */
const EVENTS = {
  /** Every button press. */
  tap: () => playFile('tap'),
  /** Picking a style (the table colour). */
  selection: () => playFile('selection'),
  /** The win (at the winning card's touch-down). */
  win: () => playFile('win'),
  /** A Spider run is finished: the app plays the win sound. */
  suitComplete: () => playFile('win'),
  /** A card or run is lifted (drag start). */
  pickUp: () => playFile('pickup'),
  /** One card lands on a column or a free cell: three takes, never the same twice running. */
  place: () => {
    let i = Math.floor(Math.random() * 3);
    if (i === lastPlace) i = (i + 1) % 3;
    lastPlace = i;
    playFile(`place_${i + 1}`);
  },
  /** Two or more cards land together. */
  placeStack: () => playFile('stack'),
  /** A card goes home; step counts the run (0 = first), up to eight notes. */
  foundation: (o) => playFile(`foundation_${Math.max(0, Math.min(LADDER - 1, Math.floor(o?.step ?? 0))) + 1}`),
  /** A face-down card turns over (at its edge-on moment). */
  flip: () => playFile('flip'),
  /** A move that can't happen. */
  invalid: () => playFile('invalid'),
  /** A move flies back (undo); redo plays the same sound in the app. */
  undo: () => playFile('undo'),
  redo: () => playFile('undo'),
  /** A card turns over from the stock onto the waste. */
  draw: () => playFile('draw'),
  /** The waste goes back onto the stock. */
  recycle: () => playFile('recycle'),
  /** The riffle that starts a deal (a new deal cuts the last one's). */
  shuffleForDeal: () => playFile('deal_shuffle'),
  /** Each card of a deal, quietly; at most one tick per 55 ms. */
  dealTick: () => {
    const now = performance.now();
    if (now - lastDealTick < 55) return;
    lastDealTick = now;
    playFile('deal_tick', 0.55);
  },
  /** The hint shows a move. */
  hint: () => playFile('hint', 0.8),
};

export const sound = {
  /** Plays the app's sound `name` (see EVENTS); unknown names are ignored. */
  play(name, opts) {
    EVENTS[name]?.(opts);
  },

  /** Cuts the deal's riffle when a deal ends or is cut short. */
  stopDeal() {
    stopFile('deal_shuffle');
  },

  /**
   * A card landed on a foundation: plays the next note of the run (the app's
   * playFoundationPlacement). Consecutive foundation cards climb the ladder;
   * a pause of more than 2.5 s starts it again from the root.
   */
  foundationRun() {
    const now = performance.now();
    run = !lastRunAt || now - lastRunAt > RUN_WINDOW ? 0 : run + 1;
    lastRunAt = now;
    playFile(`foundation_${Math.min(run, LADDER - 1) + 1}`);
  },

  /** Any other move starts the foundation phrase over. */
  resetFoundationRun() {
    run = 0;
    lastRunAt = 0;
  },

  /** The sound-effects setting. Turning it on loads the sounds (after a gesture). */
  setEnabled(on) {
    enabled = !!on;
    if (!enabled) for (const name of voices.keys()) stopFile(name);
    else if (ctx) load();
  },

  /** The effects volume setting, 0..1 (the app's default 0.5). */
  setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.01);
  },

  get enabled() {
    return enabled;
  },

  /** Call from a user gesture if you want the context before the first tap lands. */
  unlock,
};
