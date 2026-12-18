/**
 * Player settings, with the app's defaults (lib/game/services/game_settings.dart).
 * Only what means something on the web is kept: no card backs/fronts (one free
 * set), no vibration, no notifications. Themes: the two free tables.
 */

export const DEFAULTS = Object.freeze({
  soundEffectsEnabled: true,     // app default true
  soundEffectsVolume: 0.5,       // app default 0.5
  musicEnabled: false,           // app default false (owner: music off at first)
  musicVolume: 0.5,              // app default 0.5
  autoCompleteEnabled: true,     // app default true
  autoHintEnabled: true,         // app default true (idle nudge)
  table: 'classic',              // classic_green (default) | midnight
  drawMode: 1,                   // 1 | 3
  spiderDifficulty: 0,           // 0 = 1 suit, 1 = 2 suits, 2 = 4 suits
  leftHandedMode: false,
  animationSpeed: 1,             // 0 = Slow, 1 = Normal, 2 = Fast
  klondikeScoringMode: 0,        // 0 = Standard, 1 = Vegas, 2 = Vegas Cumulative
  vegasBank: 0,                  // Vegas Cumulative lifetime bank (dollars)
});

const KEY = 'settings';

/** Multiplier for animation DURATIONS (GameSettings.animationDurationScale). */
export function animationDurationScale(speed) {
  return speed === 0 ? 1.5 : speed === 2 ? 0.55 : 1.0;
}

/** Loads, validates and saves settings; notifies listeners on change. */
export class Settings {
  /** @param {import('./store.js').Store} store */
  constructor(store) {
    this.store = store;
    this.v = { ...DEFAULTS, ...sanitize(store.get(KEY, {})) };
    this.listeners = new Set();
  }

  get(name) { return this.v[name]; }

  /** Sets one or more values, saves, and tells listeners which keys changed. */
  set(patch) {
    const clean = sanitize(patch);
    const changed = Object.keys(clean).filter((k) => this.v[k] !== clean[k]);
    if (!changed.length) return;
    Object.assign(this.v, clean);
    this.store.set(KEY, this.v);
    for (const fn of this.listeners) fn(changed, this.v);
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}

function sanitize(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  const bool = (k) => { if (typeof o[k] === 'boolean') out[k] = o[k]; };
  const num = (k, ok) => { if (typeof o[k] === 'number' && ok(o[k])) out[k] = o[k]; };
  bool('soundEffectsEnabled'); bool('musicEnabled'); bool('autoCompleteEnabled');
  bool('autoHintEnabled'); bool('leftHandedMode');
  num('soundEffectsVolume', (x) => x >= 0 && x <= 1);
  num('musicVolume', (x) => x >= 0 && x <= 1);
  num('drawMode', (x) => x === 1 || x === 3);
  num('spiderDifficulty', (x) => x === 0 || x === 1 || x === 2);
  num('animationSpeed', (x) => x === 0 || x === 1 || x === 2);
  num('klondikeScoringMode', (x) => x === 0 || x === 1 || x === 2);
  num('vegasBank', (x) => Number.isFinite(x) && Math.abs(x) < 1e9);
  if (o.table === 'classic' || o.table === 'midnight') out.table = o.table;
  return out;
}
