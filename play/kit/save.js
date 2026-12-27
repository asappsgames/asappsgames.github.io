// What a player keeps: stars, best results, small choices. In this browser only, nothing is sent anywhere.
// Two open tabs cannot undo each other: every write first reads what is stored and never lowers stars or a best result.
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

export class Save {
  /** id: the game. lower: true where a smaller best is better (turns, seconds). */
  constructor(id, { lower = false } = {}) { this.blobs = new Map(); this.mine = {}; this.kept = true; this.key = `asapps-${id}`; this.lower = lower; this.data = { v: 1, stars: {}, best: {}, pick: {}, daily: {}, ...read(this.key) };
    globalThis.addEventListener?.('storage', (e) => { if (e.key !== this.key || !this.kept) return; const d = read(this.key); if (d.stars) this.data = { ...this.data, ...d, pick: { ...d.pick, ...this.mine } }; }); // a second tab has saved something: known here at once
  }
  stars(id) { return this.data.stars[id] || 0; }
  best(id) { return this.data.best[id]; }
  pick(name, fallback) { return this.data.pick[name] ?? fallback; }
  /** What is chosen in this tab (a word: car, road, view) stays chosen here, whatever a second open tab does. Lists (finds, bells) only grow: those of both tabs are put together. */
  setPick(name, v) { if (typeof v === 'string') this.mine[name] = v; else delete this.mine[name]; this.#change((d) => { const o = d.pick[name]; d.pick[name] = Array.isArray(v) && Array.isArray(o) ? [...new Set([...o, ...v])] : v; }); }
  /** Keeps a finished level. Returns { first, record, before }. */
  record(id, stars, value) {
    const before = this.best(id), first = before === undefined, better = value !== undefined && (first || (this.lower ? value < before : value > before));
    this.#change((d) => { d.stars[id] = Math.max(d.stars[id] || 0, stars); const b = d.best[id]; if (value !== undefined && (b === undefined || (this.lower ? value < b : value > b))) d.best[id] = value; });
    return { first, record: better, before };
  }
  /** The highest number ever reached under a name, for example bells in a mission. */
  top(kind, id) { return this.data.top?.[kind]?.[id] || 0; }
  setTop(kind, id, n) { if (n > this.top(kind, id)) this.#change((d) => { ((d.top ||= {})[kind] ||= {})[id] = Math.max(d.top[kind][id] || 0, n); }); }
  sumTop(kind) { return Object.values(this.data.top?.[kind] || {}).reduce((a, b) => a + b, 0); }
  count(name) { this.#change((d) => { d[name] = (d[name] || 0) + 1; }); }
  /** All stars of all levels. */
  get sum() { return Object.values(this.data.stars).reduce((a, b) => a + b, 0) + (this.data.extra || 0); }
  /** Stars that belong to no level: won with the puzzle or the shot of a day. */
  addExtra(n) { if (n > 0) this.#change((d) => { d.extra = (d.extra || 0) + n; }); }
  /** One result per day, the best one; old days are thrown away after a year. */
  recordDay(day, stars, value, lower = this.lower) {
    const own = day === today(); // the third number: solved on its own day (1) or caught up later (0). Only the first counts for days in a row
    this.#change((d) => { const o = d.daily[day], keep = o?.[0] > 0 ? o[2] ?? 1 : own && stars > 0 ? 1 : 0; if (!o || stars > o[0] || (stars === o[0] && (lower ? value < o[1] : value > o[1]))) d.daily[day] = [stars, value, keep]; for (const k of Object.keys(d.daily).sort().slice(0, -400)) delete d.daily[k]; });
  }
  day(day) { return this.data.daily[day]; }
  /** Bigger things (the ghost of a race) in their own entry. */
  blob(name) { if (this.blobs.has(name)) return this.blobs.get(name); try { return localStorage.getItem(`${this.key}-${name}`); } catch { return null; } }
  dropBlob(name) { this.blobs.delete(name); try { localStorage.removeItem(`${this.key}-${name}`); } catch { this.blobs.set(name, null); } }
  /** Where the browser keeps nothing, or no more, this page at least remembers it as long as it is open. */
  setBlob(name, text) { this.blobs.delete(name); try { localStorage.setItem(`${this.key}-${name}`, text); } catch { this.blobs.set(name, text); } }
  #change(f) {
    // the store may be forbidden or full (private windows): then what this page remembers is the truth, not the empty or old store
    const stored = read(this.key), mine = JSON.parse(JSON.stringify(this.data)), d = { v: 1, stars: {}, best: {}, pick: {}, daily: {}, ...(this.kept ? { ...mine, ...stored } : { ...stored, ...mine }) }; d.pick = { ...d.pick, ...this.mine }; for (const k in this.data.stars) d.stars[k] = Math.max(d.stars[k] || 0, this.data.stars[k]);
    for (const k in this.data.best) if (d.best[k] === undefined || (this.lower ? this.data.best[k] < d.best[k] : this.data.best[k] > d.best[k])) d.best[k] = this.data.best[k];
    f(d); this.data = d; this.kept = write(this.key, d);
  }
}
/** Sound switches, the same for all three games. */
export const soundPrefs = { ...{ effects: true, music: true }, ...read('asapps-3d-sound') };
export const saveSound = () => write('asapps-3d-sound', soundPrefs);
/** Today as the player's own calendar says: 2027-01-01. */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
