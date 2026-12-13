/**
 * Smart-hint search plumbing: the per-pass context finders read, the
 * working candidates, and the search that picks the next hint.
 *
 * Port of lib/game/hints/hint_engine.dart (classic boards). Not ported:
 * the legacy SmartHintEngine.findHint dispatcher (the app's tutorial and
 * debug lab only) and relearnShownHints (rebuilds hint memory for app
 * saves made before the memory was saved; every web save carries it).
 */

import { rowCells, colCells, blockCells, rowOf, colOf, blockOf } from '../board.js';
import { unitRef, UnitType, intersection } from './model.js';

/**
 * The legacy board candidates (BoardCandidates): digits absent from the
 * cell's row, column and block among `placed`, ascending; empty for a
 * placed cell. Returns a fresh Set.
 * @param {number} i
 * @param {Map<number, number>} placed
 */
export function boardCandidates(i, placed) {
  const out = new Set();
  if (placed.has(i)) return out;
  let used = 0;
  const r0 = rowOf(i) * 9;
  const c0 = colOf(i);
  const b = blockOf(i);
  const br = ((b / 3) | 0) * 3;
  const bc = (b % 3) * 3;
  for (let k = 0; k < 9; k++) {
    const vr = placed.get(r0 + k);
    if (vr !== undefined) used |= 1 << vr;
    const vc = placed.get(k * 9 + c0);
    if (vc !== undefined) used |= 1 << vc;
    const vb = placed.get((br + ((k / 3) | 0)) * 9 + bc + (k % 3));
    if (vb !== undefined) used |= 1 << vb;
  }
  for (let d = 1; d <= 9; d++) if (!(used & (1 << d))) out.add(d);
  return out;
}

/** The plain board candidates as a CandidatesSource. */
export const BoardCandidates = Object.freeze({ candidatesFor: boardCandidates });

/**
 * Everything a finder may look at during one search pass. A context is
 * built per pass and must not be reused after the board changes.
 */
export class HintContext {
  /**
   * @param {{game: import('../game.js').Game,
   *          candidates: {candidatesFor(i: number, placed: Map<number, number>): Set<number>},
   *          presentedKeys: Set<string>}} args
   */
  constructor({ game, candidates, presentedKeys }) {
    this.game = game;
    this.candidates = candidates;
    /** Dedup keys the finders must skip (caller-owned, live). */
    this.presentedKeys = presentedKeys;
    /** Legacy filledDict: givens + correct placements (wrong entries count as empty). Snapshot. */
    this.placed = game.filled;
    this._cache = new Map();
    this._masks = null;
    this._boardMasks = null;
  }

  get board() {
    return this.game.board;
  }

  /** Legacy "cell is empty" for hint purposes. */
  isUnfilled(i) {
    return !this.placed.has(i);
  }

  /** The working candidates of cell i (cached per pass — do not mutate). */
  candidatesFor(i) {
    let set = this._cache.get(i);
    if (set === undefined) {
      set = this.candidates.candidatesFor(i, this.placed);
      this._cache.set(i, set);
    }
    return set;
  }

  /** The working candidates as bitmasks (bit d - 1 = digit d), 0 for a filled cell. */
  get masks() {
    if (this._masks === null) {
      const out = new Array(81);
      for (let i = 0; i < 81; i++) {
        let m = 0;
        if (this.isUnfilled(i)) for (const d of this.candidatesFor(i)) m |= 1 << (d - 1);
        out[i] = m;
      }
      this._masks = Object.freeze(out);
    }
    return this._masks;
  }

  /** Every empty cell's candidates (copies) — the overlay a hint shows. */
  get overlay() {
    const out = new Map();
    for (let i = 0; i < 81; i++) if (this.isUnfilled(i)) out.set(i, new Set(this.candidatesFor(i)));
    return out;
  }

  /** Legacy canPlaceNumber through the working candidates. */
  canPlace(number, i) {
    return this.candidatesFor(i).has(number);
  }

  /** canPlace judged by the placed digits alone (the legacy board candidates). */
  canPlaceOnBoard(number, i) {
    return (this.boardMasks[i] & (1 << (number - 1))) !== 0;
  }

  /** masks judged by the placed digits alone. */
  get boardMasks() {
    if (this._boardMasks === null) {
      const out = new Array(81);
      for (let i = 0; i < 81; i++) {
        let m = 0;
        if (this.isUnfilled(i)) for (const d of boardCandidates(i, this.placed)) m |= 1 << (d - 1);
        out[i] = m;
      }
      this._boardMasks = Object.freeze(out);
    }
    return this._boardMasks;
  }
}

/** Scan units in the legacy iteration order shared by every finder: {ref, cells}. */
export const HintUnits = Object.freeze({
  /** Blocks row-major, cells row-major within each block. */
  blocks: Object.freeze(
    Array.from({ length: 9 }, (_, b) => Object.freeze({ ref: unitRef(UnitType.block, b), cells: Object.freeze(blockCells(b)) })),
  ),
  /** Rows 0..8, cells left→right. */
  rows: Object.freeze(
    Array.from({ length: 9 }, (_, r) => Object.freeze({ ref: unitRef(UnitType.row, r), cells: Object.freeze(rowCells(r)) })),
  ),
  /** Columns 0..8, cells top→bottom. */
  columns: Object.freeze(
    Array.from({ length: 9 }, (_, c) => Object.freeze({ ref: unitRef(UnitType.column, c), cells: Object.freeze(colCells(c)) })),
  ),
});

/**
 * The candidates the search works from: the board's, minus every
 * elimination a hint has already shown (memory, plus the search's own
 * learned facts), minus whatever the player's trusted notes rule out.
 */
export class WorkingCandidates {
  constructor({ memory = new Map(), learned = new Map(), notes = new Map() } = {}) {
    this.memory = memory;
    this.learned = learned;
    this.notes = notes;
  }

  candidatesFor(i, placed) {
    const result = boardCandidates(i, placed);
    if (result.size === 0) return result;
    const forgotten = this.memory.get(i);
    if (forgotten) for (const d of forgotten) result.delete(d);
    const known = this.learned.get(i);
    if (known) for (const d of known) result.delete(d);
    const noted = this.notes.get(i);
    if (noted) for (const d of [...result]) if (!noted.has(d)) result.delete(d);
    return result;
  }
}

/**
 * The player's notes the search may build on: only cells whose notes
 * hold two or more numbers including the cell's solution digit.
 * @param {Map<number, Set<number>>} notes
 */
export function trustedNotes(game, notes) {
  const out = new Map();
  for (const [cell, set] of notes) {
    if (set.size > 1 && set.has(game.board.solutionAt(cell))) out.set(cell, set);
  }
  return out;
}

/**
 * The search (hint_engine.dart searchHint). Walks `finders` in priority
 * order on the working candidates:
 *   - a finding shown before (presentedKeys) is learned silently and the
 *     search restarts on the reduced candidates (a shown fill whose digit
 *     was never placed is still the hint);
 *   - a finding already in the player's correct notes is passed over;
 *   - the first finding left is the hint; when all are in the notes, the
 *     first of those is.
 * Deterministic. Returns {hint, learned}.
 */
export function searchHint({ game, presentedKeys, finders, memory = new Map(), userNotes = new Map() }) {
  const notes = trustedNotes(game, userNotes);
  const learned = new Map();
  const muted = new Set();
  let firstDiscovered = null;
  for (let pass = 0; pass < 2000; pass++) {
    const context = new HintContext({
      game,
      candidates: new WorkingCandidates({ memory, learned, notes }),
      presentedKeys: muted,
    });
    let restart = false;
    for (const finder of finders) {
      for (;;) {
        const hint = finder(context);
        if (hint == null || muted.has(hint.dedupKey)) break;
        if (presentedKeys.has(hint.dedupKey)) {
          if (learn(hint, context, learned)) {
            restart = true;
            break;
          }
          if (hint.apply.fills.some((f) => context.isUnfilled(f.cell))) {
            return { hint: hint.withOverlay(context.overlay), learned };
          }
          muted.add(hint.dedupKey);
          continue;
        }
        if (notes.size > 0 && hintAlreadyDiscovered(hint, notes)) {
          if (firstDiscovered === null) firstDiscovered = hint.withOverlay(context.overlay);
          muted.add(hint.dedupKey);
          continue;
        }
        return { hint: hint.withOverlay(context.overlay), learned };
      }
      if (restart) break;
    }
    if (!restart) break;
  }
  return { hint: firstDiscovered, learned };
}

/** Adds the hint's eliminations still live on `context` to `learned`; true when something was new. */
function learn(hint, context, learned) {
  let changed = false;
  for (const [cell, digits] of hint.apply.eliminations) {
    if (!context.isUnfilled(cell)) continue;
    const live = intersection(context.candidatesFor(cell), digits);
    if (live.size === 0) continue;
    if (!learned.has(cell)) learned.set(cell, new Set());
    const target = learned.get(cell);
    for (const d of live) target.add(d);
    changed = true;
  }
  return changed;
}

/**
 * True when the player's own notes already encode everything the hint
 * would teach: every fill cell noted to exactly the fill digit, and every
 * elimination cell noted without any of the removed digits.
 */
export function hintAlreadyDiscovered(hint, userNotes) {
  const apply = hint.apply;
  if (apply.fills.length === 0 && apply.eliminations.size === 0) return false;
  for (const fill of apply.fills) {
    const notes = userNotes.get(fill.cell);
    if (!notes || notes.size !== 1 || !notes.has(fill.digit)) return false;
  }
  for (const [cell, digits] of apply.eliminations) {
    const notes = userNotes.get(cell);
    if (!notes || notes.size === 0) return false;
    for (const d of digits) if (notes.has(d)) return false;
  }
  return true;
}
