/**
 * Saved data for the web Solitaire: one JSON value per key in localStorage,
 * all under the "asapps.solitaire." prefix. Storage can be missing or throw
 * (private mode, quota, blocked cookies): every call is guarded and falls
 * back to memory, so the game still plays — it just forgets on reload.
 */

const PREFIX = 'asapps.solitaire.';

/** In-memory stand-in with the localStorage surface (tests, blocked storage). */
export function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

function pickStorage() {
  try {
    const s = globalThis.localStorage;
    const probe = PREFIX + '__probe';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return memoryStorage();
  }
}

/** A namespaced JSON store over a Storage-like object. */
export class Store {
  constructor(storage = pickStorage()) {
    this.s = storage;
  }

  /** The saved value for `key`, or `fallback` when missing or unreadable. */
  get(key, fallback = null) {
    try {
      const raw = this.s.getItem(PREFIX + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  /** Saves `value` (JSON). Returns false when storage refused it. */
  set(key, value) {
    try {
      this.s.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  remove(key) {
    try { this.s.removeItem(PREFIX + key); } catch { /* ignore */ }
  }
}
