/**
 * Where puzzles come from: the Classic level files (a random puzzle the
 * player hasn't had yet) and the Daily Challenge month files (the same
 * puzzle the app serves that day). Files are built by
 * _tools/sudoku-puzzles.mjs from the app's banks.
 *
 * The no-repeat cycle is a port of PuzzleLoader._selectRandomUnservedPuzzle
 * (lib/game/puzzle_loader.dart): every puzzle of a level is served once
 * before any repeats, and the most recent third is skipped when a new
 * cycle starts. If a level file can't be loaded, the app's built-in
 * fallback puzzle for that level is used, so a game always starts.
 */

/** The app's fallback puzzles (_FallbackPuzzles), one per level. */
const FALLBACK = {
  beginner: ['.53..7.......8.5.2...16593..6523.7....8.1.6.3.29476815.....34818.16.23..5.489127.', '653927148917384562482165937165238794748519623329476815296753481871642359534891276'],
  easy: ['9137....482....7.57.4.86392..1.682..4.2..7..8368......14..25...2.98.....685..142.', '913752864826493715754186392571368249492517638368249571147625983239874156685931427'],
  medium: ['....5489.4....3..1...6.7...6.3....1..1....9282.....365.....9.5....46528..6.1724..', '176254893452983671389617542693528714517346928248791365724839156931465287865172439'],
  hard: ['4..6..9.....21..463...4..2...8..47...4.....32.9....56.86...147.1.........5.8....3', '412673958975218346386945127628534791541769832793182564869321475137456289254897613'],
  expert: ['.8....9.4...4.61..2...9...8..3..8.1.4..5.3.....76..3..8.....2...79..2......8.5..7', '786251934935486172241397568623978415498513726157624389864739251579162843312845697'],
  master: ['4...896...8...3.....16....8...5.73..195...4...4......2...2..79..2.95...3.........', '452789631986413527371625948268547319195832476743196852834261795627954183519378264'],
  diabolical: ['........1.......2..34.56...........3..5...1..7.82..........9.8.....3....1.......2', '567928431981347526234156897649581273325794168718263954472619385856432719193875642'],
  clues17: ['.......31.28..................2.84..73.....6....5.....16..7.......4..2..3........', '476982531528316974913754628691238457735149862284567193162875349857493216349621785'],
};

const KEY = {
  served: (d) => `asapps.sudoku.served.${d}`,
  recent: (d) => `asapps.sudoku.recent.${d}`,
  lastTotal: (d) => `asapps.sudoku.lastTotal.${d}`,
};

const intList = (v) => (Array.isArray(v) ? v.filter((x) => Number.isInteger(x)) : []);

/**
 * Picks a puzzle index the player hasn't had in this cycle.
 * @param {number} total puzzles in the level
 * @param {string} difficulty level name
 * @param {{get(k:string):any, set(k:string,v:any):void}} storage
 * @param {() => number} random in [0, 1)
 */
export function selectRandomUnserved(total, difficulty, storage, random = Math.random) {
  if (total <= 0) return 0;
  const d = difficulty.toLowerCase();
  const lastTotal = Number(storage.get(KEY.lastTotal(d))) || 0;
  let served = intList(storage.get(KEY.served(d)));
  let recent = intList(storage.get(KEY.recent(d)));

  if (lastTotal !== 0 && lastTotal !== total) {
    served = served.filter((i) => i < total);
    recent = recent.filter((i) => i < total);
    if (total < lastTotal) {
      served = [];
      recent = [];
    }
  }
  storage.set(KEY.lastTotal(d), total);

  const servedSet = new Set(served);
  let unserved = [];
  for (let i = 0; i < total; i++) if (!servedSet.has(i)) unserved.push(i);

  if (unserved.length === 0) {
    served = [];
    unserved = Array.from({ length: total }, (_, i) => i);
    const recentSet = new Set(recent);
    const nonRecent = unserved.filter((i) => !recentSet.has(i));
    if (nonRecent.length > 0) unserved = nonRecent;
  }

  const recentSet = new Set(recent);
  const nonRecentUnserved = unserved.filter((i) => !recentSet.has(i));
  const candidates = nonRecentUnserved.length === 0 ? unserved : nonRecentUnserved;
  const selected = candidates.length === 0 ? 0 : candidates[Math.floor(random() * candidates.length)];

  served = [...served, selected];
  storage.set(KEY.served(d), served);
  const recentCount = Math.max(1, Math.trunc(total / 3));
  recent = [...recent, selected];
  if (recent.length > recentCount) recent = recent.slice(recent.length - recentCount);
  storage.set(KEY.recent(d), recent);
  return selected;
}

const split = (p162) => ({ puzzle: p162.slice(0, 81), solution: p162.slice(81, 162) });

export class PuzzleSource {
  /**
   * @param {object} deps
   * @param {(path: string) => Promise<any>} deps.load JSON loader for a path
   *   relative to play/sudoku/ (the page uses fetch; tests read files)
   * @param {{get(k:string):any, set(k:string,v:any):void}} deps.storage
   * @param {() => number} [deps.random]
   */
  constructor({ load, storage, random = Math.random }) {
    this.load = load;
    this.storage = storage;
    this.random = random;
    this._levels = new Map();
    this._months = new Map();
  }

  /** The puzzle list of a level (cached), or null when it can't be loaded. */
  async level(difficulty) {
    const d = difficulty.toLowerCase();
    if (!this._levels.has(d)) {
      this._levels.set(
        d,
        this.load(`puzzles/${d}.json`)
          .then((data) => (data && Array.isArray(data.puzzles) && data.puzzles.length ? data.puzzles : null))
          .catch(() => null),
      );
    }
    const list = await this._levels.get(d);
    if (list === null) this._levels.delete(d); // try again next time
    return list;
  }

  /** A Classic puzzle for a level: {puzzle, solution, fallback?}. */
  async classic(difficulty) {
    const list = await this.level(difficulty);
    if (!list) {
      const [puzzle, solution] = FALLBACK[difficulty.toLowerCase()] || FALLBACK.medium;
      return { puzzle, solution, fallback: true };
    }
    return split(list[selectRandomUnserved(list.length, difficulty, this.storage, this.random)]);
  }

  /**
   * The Daily Challenge for a 'yyyy-MM-dd' key: {puzzle, solution, level,
   * index}, or null when its month file is missing (the page then says the
   * puzzle can't be loaded rather than serving a different one).
   */
  async daily(dateKey) {
    const month = dateKey.slice(0, 7);
    if (!this._months.has(month)) {
      this._months.set(month, this.load(`daily/${month}.json`).catch(() => null));
    }
    const days = await this._months.get(month);
    if (!days) {
      this._months.delete(month);
      return null;
    }
    const e = days[dateKey];
    if (!e || typeof e.p !== 'string' || e.p.length !== 162) return null;
    return { ...split(e.p), level: e.level, index: e.index };
  }
}
