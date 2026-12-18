/**
 * Normal-game deals from the precomputed bank (data/bank/<flavour>/NNN.json,
 * made by the Dart harness with the app's own solvers): every deal is
 * solver-verified winnable, and Klondike Draw 1, FreeCell and Spider deals
 * carry the winning line Show Me How plays.
 *
 * Like the app's SolvableDealService pantry, the next deal per flavour is
 * fetched ahead of time so New Game never waits. Recently played deals are
 * remembered so a player does not meet the same deal again soon.
 *
 * Flavours: k1 (Klondike Draw 1), k3 (Draw 3), fc (FreeCell), s1 / s2 / s4
 * (Spider 1, 2, 4 suits).
 */

const RECENT_MAX = 400;

export function flavourOf(game, { drawMode = 1, spiderDifficulty = 0 } = {}) {
  if (game === 'klondike') return drawMode === 3 ? 'k3' : 'k1';
  if (game === 'freecell') return 'fc';
  return ['s1', 's2', 's4'][spiderDifficulty] || 's1';
}

export class Bank {
  /**
   * @param {string} base data folder URL (ends with '/')
   * @param {import('./store.js').Store} store
   * @param {() => number} [rand] 0 ≤ x < 1
   */
  constructor(base, store, rand = Math.random) {
    this.base = base;
    this.store = store;
    this.rand = rand;
    this.index = null;
    this.chunks = new Map();     // 'k1/003' -> Promise<deals[]>
    this.ready = new Map();      // flavour -> Promise<deal>
  }

  async _index() {
    if (!this.index) {
      this.index = fetch(`${this.base}bank/index.json`).then((r) => {
        if (!r.ok) throw new Error(`bank index ${r.status}`);
        return r.json();
      });
      this.index.catch(() => { this.index = null; });
    }
    return this.index;
  }

  _chunk(flavour, n) {
    const key = `${flavour}/${String(n).padStart(3, '0')}`;
    let p = this.chunks.get(key);
    if (!p) {
      p = fetch(`${this.base}bank/${key}.json`).then((r) => {
        if (!r.ok) throw new Error(`bank chunk ${key} ${r.status}`);
        return r.json();
      }).then((j) => j.deals);
      p.catch(() => this.chunks.delete(key));
      this.chunks.set(key, p);
    }
    return p;
  }

  _recent(flavour) {
    const all = this.store.get('recentDeals', {}) || {};
    return Array.isArray(all[flavour]) ? all[flavour] : [];
  }

  /** Remembers that the deal with this seed was dealt. */
  markPlayed(flavour, seed) {
    const all = this.store.get('recentDeals', {}) || {};
    const list = (Array.isArray(all[flavour]) ? all[flavour] : []).filter((s) => s !== seed);
    list.push(seed);
    while (list.length > RECENT_MAX) list.shift();
    all[flavour] = list;
    this.store.set('recentDeals', all);
  }

  async _pick(flavour) {
    const idx = await this._index();
    const info = idx[flavour];
    if (!info || !info.chunks) throw new Error(`no deals for ${flavour}`);
    const recent = new Set(this._recent(flavour));
    // A few tries at a random chunk with an unplayed deal; the bank is far
    // larger than RECENT_MAX for every flavour, so this rarely loops.
    for (let attempt = 0; attempt < 6; attempt++) {
      const n = Math.floor(this.rand() * info.chunks);
      const deals = await this._chunk(flavour, n);
      const fresh = deals.filter((d) => !recent.has(d.seed));
      const pool = fresh.length ? fresh : (attempt === 5 ? deals : null);
      if (pool) return { flavour, ...pool[Math.floor(this.rand() * pool.length)] };
    }
    throw new Error('unreachable');
  }

  /**
   * The next deal for `flavour` (instant when prefetched), then starts
   * fetching the one after it. Resolves to { flavour, seed, layout, line? }.
   */
  async take(flavour) {
    let p = this.ready.get(flavour);
    this.ready.delete(flavour);
    if (!p) p = this._pick(flavour);
    let deal;
    try {
      deal = await p;
    } catch {
      deal = await this._pick(flavour); // one retry (network blip)
    }
    this.markPlayed(flavour, deal.seed);
    this.prefetch(flavour);
    return deal;
  }

  /** Starts fetching a deal for `flavour` so the next take is instant. */
  prefetch(flavour) {
    if (this.ready.has(flavour)) return;
    const p = this._pick(flavour);
    p.catch(() => { if (this.ready.get(flavour) === p) this.ready.delete(flavour); });
    this.ready.set(flavour, p);
  }
}
