/**
 * The mutable Sudoku game: placements, notes, Fast Notes, mistakes, scoring
 * and the full undo system.
 *
 * Port of the Flutter app's lib/game/game_state.dart (classic boards only;
 * Killer cage handling comes with the Killer mode). Behaviour, including
 * the app's deliberate quirks, is kept 1:1 and pinned by the tests in
 * _tools/tests/sudoku-engine.test.js.
 *
 * This class owns no timers and reads no storage: the UI feeds it
 * 1-second ticks (tickScoringTimer) and a config built from perk state.
 *
 * Pure module: no DOM, no storage.
 */
import { ALL_CELLS, blockOf, blockPeers, colOf, colPeers, rowOf, rowPeers } from './board.js';
import * as Scoring from './scoring.js';

/** PlacementStatus */
export const Placement = Object.freeze({
  correct: 'correct',
  wrong: 'wrong',
  rejectedPrefilled: 'rejectedPrefilled',
  rejectedAlreadyCorrect: 'rejectedAlreadyCorrect',
});

/** NoteToggleStatus */
export const NoteToggle = Object.freeze({
  added: 'added',
  removed: 'removed',
  rejectedCellNotEmpty: 'rejectedCellNotEmpty',
});

/** EraseStatus */
export const Erase = Object.freeze({
  notesCleared: 'notesCleared',
  wrongCleared: 'wrongCleared',
  nothingToErase: 'nothingToErase',
  rejectedGiven: 'rejectedGiven',
  rejectedCorrect: 'rejectedCorrect',
});

/** UndoStatus */
export const Undo = Object.freeze({
  undone: 'undone',
  nothingToUndo: 'nothingToUndo',
  needsMoreUndos: 'needsMoreUndos',
});

const checkDigit = (d, name = 'digit') => {
  if (!Number.isInteger(d) || d < 1 || d > 9) throw new RangeError(`${name} must be 1–9`);
};

/** Notes in a cell as an ascending list (legacy getUserNotesInCell). */
const notesAt = (source, i) => {
  const set = source.get(i);
  if (!set || set.size === 0) return [];
  const out = [];
  for (let n = 1; n <= 9; n++) if (set.has(n)) out.push(n);
  return out;
};

/**
 * Builds an undo entry. Field names follow the app's UndoAction.
 * Defaults keep each call site short.
 */
const undoEntry = (f) => ({
  cell: f.cell,
  previousLabelText: f.previousLabelText ?? null,
  previousLabelHidden: !!f.previousLabelHidden,
  previousLabelWasCorrect: !!f.previousLabelWasCorrect,
  previousFilledDictValue: f.previousFilledDictValue ?? null,
  previousUserNotesInCell: f.previousUserNotesInCell ?? [],
  previousFastNotesInCell: f.previousFastNotesInCell ?? [],
  erasedUserNotesInOtherCells: f.erasedUserNotesInOtherCells ?? [],
  erasedFastNotesInOtherCells: f.erasedFastNotesInOtherCells ?? [],
  previousScore: f.previousScore,
  previousStreak: f.previousStreak,
  addedCompletedRows: f.addedCompletedRows ?? [],
  addedCompletedCols: f.addedCompletedCols ?? [],
  addedCompletedBlocks: f.addedCompletedBlocks ?? [],
  wasNoteToggle: !!f.wasNoteToggle,
  noteToggleNumber: f.noteToggleNumber ?? null,
  noteWasAdded: f.noteWasAdded ?? null,
  clearedAllNotes: !!f.clearedAllNotes,
  swappedWrongForNote: !!f.swappedWrongForNote,
  previousColours: f.previousColours ?? [],
  clearedAllColours: !!f.clearedAllColours,
});

const isColourEntry = (a) => a.previousColours.length > 0;

export class Game {
  /**
   * New game: givens are seeded into the filled map and free undos start
   * at 5 (SudokuGame constructor).
   * @param {import('./board.js').Board} board
   * @param {{difficulty:string, allowedMistakes:number, hasUnlimitedUndos?:boolean}} config
   */
  constructor(board, config) {
    this.board = board;
    this.config = Object.freeze({ hasUnlimitedUndos: false, ...config });

    /** Givens + correct placements (legacy filledDict). */
    this._filled = new Map(board.givens);
    this._wrong = new Map();
    this._userNotes = new Map();
    /** Candidates smart hints ruled out; undo never brings them back. */
    this._hintEliminations = new Map();
    this._fastNotes = new Map();
    /** Player cell colours, 1–9. */
    this._colours = new Map();

    this._lastCompletedRows = new Set();
    this._lastCompletedCols = new Set();
    this._lastCompletedBlocks = new Set();

    this._undoStack = [];

    this._score = 0;
    this._mistakes = 0;
    this._streak = 0;
    this._scoringTimer = 0;
    this._allowedMistakes = this.config.allowedMistakes;
    this._freeUndosRemaining = 5;
    this._hintWasUsed = false;
    this._comebackActive = false;
    this._comebackMovesRemaining = 0;
    this._fastNotesOn = false;

    /** Input-routing flag, persisted with the game. */
    this.notesMode = false;
  }

  // ─── Read-only state ──────────────────────────────────────────

  get score() { return this._score; }
  get mistakes() { return this._mistakes; }
  get allowedMistakes() { return this._allowedMistakes; }
  get currentStreak() { return this._streak; }
  get scoringTimer() { return this._scoringTimer; }
  get freeUndosRemaining() { return this._freeUndosRemaining; }
  get hintWasUsed() { return this._hintWasUsed; }
  get comebackActive() { return this._comebackActive; }
  get comebackMovesRemaining() { return this._comebackMovesRemaining; }
  get fastNotesOn() { return this._fastNotesOn; }
  get canUndo() { return this._undoStack.length > 0; }

  /** All 81 cells correctly filled. */
  get isWon() { return this._filled.size === 81; }
  /** mistakes == allowed → the mistake-limit dialog. */
  get isAtMistakeLimit() { return this._mistakes === this._allowedMistakes; }
  /** mistakes > allowed → game over. */
  get isOverMistakeLimit() { return this._mistakes > this._allowedMistakes; }

  /** A copy of the filled map (givens + correct placements). */
  get filled() { return new Map(this._filled); }
  /** A copy of the wrong-entry map. */
  get wrong() { return new Map(this._wrong); }
  /** The undo stack, oldest first (copy). */
  get undoStack() { return this._undoStack.slice(); }

  get lastCompletedRows() { return new Set(this._lastCompletedRows); }
  get lastCompletedCols() { return new Set(this._lastCompletedCols); }
  get lastCompletedBlocks() { return new Set(this._lastCompletedBlocks); }

  /** Mid-game allowance bump (streak-repair re-arms the extra-life perk). */
  grantExtraAllowedMistake() { this._allowedMistakes += 1; }

  /** Digit shown in a cell (correct wins over a stale wrong entry), or null. */
  valueAt(i) {
    if (this._filled.has(i)) return this._filled.get(i);
    if (this._wrong.has(i)) return this._wrong.get(i);
    return null;
  }

  isCellEmpty(i) { return !this._filled.has(i) && !this._wrong.has(i); }
  isWrongAt(i) { return !this._filled.has(i) && this._wrong.has(i); }
  isCorrectAt(i) { return this._filled.has(i); }

  userNotesAt(i) { return new Set(this._userNotes.get(i) ?? []); }
  fastNotesAt(i) { return new Set(this._fastNotes.get(i) ?? []); }

  /** A copy of the hint eliminations. */
  get hintEliminations() {
    const out = new Map();
    for (const [k, v] of this._hintEliminations) out.set(k, new Set(v));
    return out;
  }

  /** Adds sound eliminations (from a shown hint). Does not touch notes. */
  rememberHintEliminations(eliminations) {
    for (const [cell, set] of eliminations) {
      if (!set || set.size === 0) continue;
      if (!this._hintEliminations.has(cell)) this._hintEliminations.set(cell, new Set());
      const target = this._hintEliminations.get(cell);
      for (const n of set) target.add(n);
    }
  }

  // ─── Colouring ────────────────────────────────────────────────

  /** The player's colour on cell i (1–9), or null. */
  colourAt(i) { return this._colours.has(i) ? this._colours.get(i) : null; }
  /** A copy of the painted cells → colour. */
  get cellColours() { return new Map(this._colours); }
  get hasAnyColours() { return this._colours.size > 0; }

  /** Paints cell i, or clears it when it already has that colour. One undo entry. */
  paintCell(i, colour) {
    checkDigit(colour, 'colour');
    const previous = this._colours.has(i) ? this._colours.get(i) : null;
    this._undoStack.push(this._colourEntry(i, [{ cell: i, colour: previous ?? 0 }]));
    if (previous === colour) {
      this._colours.delete(i);
      return null;
    }
    this._colours.set(i, colour);
    return colour;
  }

  /** Erase in Colour mode. False (nothing pushed) when the cell has none. */
  clearCellColour(i) {
    if (!this._colours.has(i)) return false;
    const previous = this._colours.get(i);
    this._undoStack.push(this._colourEntry(i, [{ cell: i, colour: previous }]));
    this._colours.delete(i);
    return true;
  }

  /** Hold Erase in Colour mode: clears every colour as ONE undo entry. */
  clearAllColours() {
    if (this._colours.size === 0) return false;
    const painted = [...this._colours.keys()].sort((a, b) => a - b);
    this._undoStack.push(this._colourEntry(
      painted[0],
      painted.map((c) => ({ cell: c, colour: this._colours.get(c) })),
      true,
    ));
    this._colours.clear();
    return true;
  }

  /** "Tap to undo" for the colour clear, free while it is the newest entry. */
  undoClearAllColours() {
    const last = this._undoStack[this._undoStack.length - 1];
    if (!last || !last.clearedAllColours) return false;
    this._executeUndo(this._undoStack.pop());
    return true;
  }

  _colourEntry(anchor, previous, clearedAll = false) {
    const filled = this._filled.has(anchor) ? this._filled.get(anchor) : null;
    const wrong = this._wrong.has(anchor) ? this._wrong.get(anchor) : null;
    return undoEntry({
      cell: anchor,
      previousLabelText: String(filled ?? wrong ?? this.board.solutionAt(anchor)),
      previousLabelHidden: filled === null && wrong === null,
      previousLabelWasCorrect: filled !== null,
      previousFilledDictValue: filled,
      previousUserNotesInCell: notesAt(this._userNotes, anchor),
      previousFastNotesInCell: notesAt(this._fastNotes, anchor),
      previousScore: this._score,
      previousStreak: this._streak,
      previousColours: previous,
      clearedAllColours: clearedAll,
    });
  }

  // ─── Clear all notes (hold Erase) ─────────────────────────────

  /** Whether any empty cell carries a user note. */
  get hasAnyUserNotes() {
    for (const [i, set] of this._userNotes) if (set.size > 0 && this.isCellEmpty(i)) return true;
    return false;
  }

  /** Clears every user note as ONE undoable action; false when none. */
  clearAllUserNotes() {
    const noted = [];
    for (const [i, set] of this._userNotes) if (set.size > 0 && this.isCellEmpty(i)) noted.push(i);
    noted.sort((a, b) => a - b);
    if (noted.length === 0) return false;
    const anchor = noted[0];
    const erased = [];
    for (const c of noted.slice(1)) for (const n of notesAt(this._userNotes, c)) erased.push({ cell: c, number: n });
    this._undoStack.push(undoEntry({
      cell: anchor,
      previousLabelText: null,
      previousLabelHidden: true,
      previousUserNotesInCell: notesAt(this._userNotes, anchor),
      erasedUserNotesInOtherCells: erased,
      previousScore: this._score,
      previousStreak: this._streak,
      clearedAllNotes: true,
    }));
    for (const c of noted) this._userNotes.delete(c);
    return true;
  }

  /** "Tap to undo" for the notes clear, free while it is the newest entry. */
  undoClearAllNotes() {
    const last = this._undoStack[this._undoStack.length - 1];
    if (!last || !last.clearedAllNotes) return false;
    this._executeUndo(this._undoStack.pop());
    return true;
  }

  /** Remaining copies of a digit: 9 − (givens + correct placements). */
  remainingForDigit(digit) {
    checkDigit(digit);
    let count = 0;
    for (const v of this._filled.values()) if (v === digit) count++;
    return 9 - count;
  }

  // ─── Timer / external events ──────────────────────────────────

  /** Called by the UI's 1-second timer; feeds the per-move speed bonus. */
  tickScoringTimer() { this._scoringTimer += 1; }

  /** A hint was used: the next correct move earns +100. */
  markHintUsed() { this._hintWasUsed = true; }

  /** Continue after the mistake limit: +1 allowed, +200, comeback ×1.5 for one move. */
  continueAfterAd() {
    this._allowedMistakes += 1;
    this._score += Scoring.PERSISTENCE_BONUS;
    this._comebackActive = true;
    this._comebackMovesRemaining = 1;
  }

  // ─── Placement ────────────────────────────────────────────────

  /**
   * Places a digit. Wrong entries stay (red), are overwritable, and the
   * same wrong digit again counts another mistake (legacy quirk).
   */
  place(i, digit) {
    checkDigit(digit);
    if (this.board.isGiven(i)) return this._rejected(Placement.rejectedPrefilled);
    if (this._filled.has(i)) return this._rejected(Placement.rejectedAlreadyCorrect);

    const previousWrong = this._wrong.has(i) ? this._wrong.get(i) : null;
    const previousUserNotes = notesAt(this._userNotes, i);
    const previousFastNotes = notesAt(this._fastNotes, i);
    const previousScore = this._score;
    const previousStreak = this._streak;

    if (digit === this.board.solutionAt(i)) {
      const erased = this._collectNotesToBeErased(digit, i);
      this._wrong.delete(i);
      this._filled.set(i, digit);

      const breakdown = Scoring.scoreCorrectMove({
        difficulty: this.config.difficulty,
        scoringTimerSeconds: this._scoringTimer,
        filledCount: this._filled.size,
        hintWasUsed: this._hintWasUsed,
        comebackActive: this._comebackActive && this._comebackMovesRemaining > 0,
        streakBefore: this._streak,
      });
      this._score += breakdown.moveScore;
      this._streak = breakdown.streakAfter;
      this._hintWasUsed = false;
      if (breakdown.comebackApplied) {
        this._comebackMovesRemaining -= 1;
        if (this._comebackMovesRemaining === 0) this._comebackActive = false;
      }
      this._scoringTimer = 0;

      const completions = this._checkForCompletions(i);
      const bonus = Scoring.completionBonus({
        rows: completions.rows.length,
        cols: completions.cols.length,
        blocks: completions.blocks.length,
      });
      this._score += bonus;

      this._updateFastNotesForCell(i, digit);

      this._undoStack.push(undoEntry({
        cell: i,
        previousLabelText: previousWrong === null ? null : String(previousWrong),
        previousLabelHidden: previousWrong === null,
        previousUserNotesInCell: previousUserNotes,
        previousFastNotesInCell: previousFastNotes,
        erasedUserNotesInOtherCells: erased.user,
        erasedFastNotesInOtherCells: erased.fast,
        previousScore,
        previousStreak,
        addedCompletedRows: completions.rows,
        addedCompletedCols: completions.cols,
        addedCompletedBlocks: completions.blocks,
      }));

      this._eraseUserNotes(digit, i);

      return {
        status: Placement.correct,
        moveScore: breakdown.moveScore,
        completionBonus: bonus,
        scoreDelta: breakdown.moveScore + bonus,
        completedRows: completions.rows,
        completedCols: completions.cols,
        completedBlocks: completions.blocks,
        streakAfter: this._streak,
        mistakesAfter: this._mistakes,
        wonAfter: this.isWon,
        breakdown,
      };
    }

    // Wrong number.
    this._mistakes += 1;
    this._streak = 0;
    this._wrong.set(i, digit);
    this._undoStack.push(undoEntry({
      cell: i,
      previousLabelText: previousWrong === null ? null : String(previousWrong),
      previousLabelHidden: previousWrong === null,
      previousUserNotesInCell: previousUserNotes,
      previousFastNotesInCell: previousFastNotes,
      previousScore,
      previousStreak,
    }));
    // Only the empty-cell wrong path clears the cell's user notes.
    if (previousWrong === null) this._userNotes.delete(i);
    return {
      status: Placement.wrong,
      moveScore: 0,
      completionBonus: 0,
      scoreDelta: 0,
      completedRows: [],
      completedCols: [],
      completedBlocks: [],
      streakAfter: this._streak,
      mistakesAfter: this._mistakes,
      wonAfter: false,
      breakdown: null,
    };
  }

  // ─── Notes ────────────────────────────────────────────────────

  /** Toggles a note in the active layer (Fast Notes when on). Empty cells only. */
  toggleNote(i, digit) {
    checkDigit(digit);
    if (!this.isCellEmpty(i)) return NoteToggle.rejectedCellNotEmpty;
    const target = this._fastNotesOn ? this._fastNotes : this._userNotes;
    if (!target.has(i)) target.set(i, new Set());
    const cellNotes = target.get(i);
    const wasVisible = cellNotes.has(digit);
    if (wasVisible) cellNotes.delete(digit); else cellNotes.add(digit);
    this._undoStack.push(undoEntry({
      cell: i,
      previousLabelText: String(this.board.solutionAt(i)),
      previousLabelHidden: true,
      previousScore: this._score,
      previousStreak: this._streak,
      wasNoteToggle: true,
      noteToggleNumber: digit,
      noteWasAdded: !wasVisible,
    }));
    return wasVisible ? NoteToggle.removed : NoteToggle.added;
  }

  /**
   * Notes mode on a cell showing a WRONG entry: the entry goes and the digit
   * becomes the cell's note (no mistake, no fill). One undo restores both.
   */
  swapWrongForNote(i, digit) {
    checkDigit(digit);
    if (!this.isWrongAt(i) || this._fastNotesOn) return false;
    this._undoStack.push(undoEntry({
      cell: i,
      previousLabelText: String(this._wrong.get(i)),
      previousLabelHidden: false,
      previousUserNotesInCell: notesAt(this._userNotes, i),
      previousFastNotesInCell: notesAt(this._fastNotes, i),
      previousScore: this._score,
      previousStreak: this._streak,
      swappedWrongForNote: true,
    }));
    this._wrong.delete(i);
    this._userNotes.set(i, new Set([digit]));
    return true;
  }

  /** Fast Notes on/off; enabling regenerates the candidates. Gating is the UI's job. */
  setFastNotesOn(on) {
    if (on === this._fastNotesOn) return;
    this._fastNotesOn = on;
    if (on) this.regenerateFastNotes();
  }

  /**
   * The player turned Notes on while Fast Notes were on: seed user notes
   * from the shown candidates only if they have none yet, then leave Fast
   * Notes (mutually exclusive layers).
   */
  adoptFastNotesAsUserNotes() {
    if (!this._fastNotesOn) return;
    let hasUserNotes = false;
    for (const set of this._userNotes.values()) if (set.size > 0) { hasUserNotes = true; break; }
    if (!hasUserNotes) {
      this._userNotes.clear();
      for (const [i, set] of this._fastNotes) if (set.size > 0) this._userNotes.set(i, new Set(set));
    }
    this._fastNotes.clear();
    this._fastNotesOn = false;
  }

  /** Recomputes candidates for every unfilled cell, minus hint eliminations. */
  regenerateFastNotes() {
    this._fastNotes.clear();
    for (const i of ALL_CELLS) {
      if (this._filled.has(i)) continue;
      const candidates = this.board.candidatesFor(i, this._filled);
      const ruledOut = this._hintEliminations.get(i);
      if (ruledOut) for (const n of ruledOut) candidates.delete(n);
      if (candidates.size > 0) this._fastNotes.set(i, candidates);
    }
  }

  /** Hint-apply write-through for the Fast Notes layer. */
  rewriteFastNotes(i, candidates) {
    if (!candidates || candidates.size === 0) this._fastNotes.delete(i);
    else this._fastNotes.set(i, new Set(candidates));
  }

  // ─── Erase ────────────────────────────────────────────────────

  /** Empty cell → clear notes in the active layer; wrong → clear it; given/correct → rejected. */
  erase(i) {
    if (this.isCellEmpty(i)) {
      const prevUser = notesAt(this._userNotes, i);
      const prevFast = notesAt(this._fastNotes, i);
      const hasNotes = this._fastNotesOn ? prevFast.length > 0 : prevUser.length > 0;
      if (!hasNotes) return Erase.nothingToErase;
      this._undoStack.push(undoEntry({
        cell: i,
        previousLabelHidden: true,
        previousUserNotesInCell: prevUser,
        previousFastNotesInCell: prevFast,
        previousScore: this._score,
        previousStreak: this._streak,
      }));
      if (this._fastNotesOn) this._fastNotes.delete(i); else this._userNotes.delete(i);
      return Erase.notesCleared;
    }
    if (this.board.isGiven(i)) return Erase.rejectedGiven;
    if (this._filled.has(i)) return Erase.rejectedCorrect;

    const previousWrong = this._wrong.get(i);
    this._undoStack.push(undoEntry({
      cell: i,
      previousLabelText: String(previousWrong),
      previousLabelHidden: false,
      previousUserNotesInCell: notesAt(this._userNotes, i),
      previousFastNotesInCell: notesAt(this._fastNotes, i),
      previousScore: this._score,
      previousStreak: this._streak,
    }));
    this._wrong.delete(i);
    this._userNotes.delete(i);
    return Erase.wrongCleared;
  }

  // ─── Undo ─────────────────────────────────────────────────────

  /** Undo the last action. Never refunds mistakes. Colour entries are free. */
  undo() {
    if (this._undoStack.length === 0) return { status: Undo.nothingToUndo, action: null };
    const last = this._undoStack[this._undoStack.length - 1];
    if (!isColourEntry(last) && !this.config.hasUnlimitedUndos) {
      if (this._freeUndosRemaining <= 0) return { status: Undo.needsMoreUndos, action: null };
      this._freeUndosRemaining -= 1;
    }
    const action = this._undoStack.pop();
    this._executeUndo(action);
    return { status: Undo.undone, action };
  }

  /** Reward: +5 free undos (callers then undo()). */
  grantAdUndos() { this._freeUndosRemaining += 5; }

  _executeUndo(action) {
    if (isColourEntry(action)) {
      for (const c of action.previousColours) {
        if (c.colour >= 1 && c.colour <= 9) this._colours.set(c.cell, c.colour);
        else this._colours.delete(c.cell);
      }
      return;
    }

    // Note toggle: reverse it in the CURRENTLY active layer (legacy quirk).
    if (action.wasNoteToggle) {
      const digit = action.noteToggleNumber;
      if (action.noteWasAdded) {
        (this._fastNotesOn ? this._fastNotes : this._userNotes).get(action.cell)?.delete(digit);
      } else if (this._fastNotesOn) {
        this._addFastNote(action.cell, digit);
      } else {
        this._addUserNote(action.cell, digit);
      }
      return;
    }

    if (action.clearedAllNotes) {
      const restore = (c, n) => { if (this.isCellEmpty(c)) this._addUserNote(c, n); };
      for (const n of action.previousUserNotesInCell) restore(action.cell, n);
      for (const e of action.erasedUserNotesInOtherCells) restore(e.cell, e.number);
      return;
    }

    this._score = action.previousScore;
    this._streak = action.previousStreak;

    for (const r of action.addedCompletedRows) this._lastCompletedRows.delete(r);
    for (const c of action.addedCompletedCols) this._lastCompletedCols.delete(c);
    for (const b of action.addedCompletedBlocks) this._lastCompletedBlocks.delete(b);

    if (action.previousLabelHidden || action.previousLabelWasCorrect) {
      this._wrong.delete(action.cell);
    } else {
      const prev = Number.parseInt(action.previousLabelText ?? '', 10);
      if (Number.isInteger(prev)) this._wrong.set(action.cell, prev);
    }

    if (action.previousFilledDictValue !== null) this._filled.set(action.cell, action.previousFilledDictValue);
    else this._filled.delete(action.cell);

    if (action.swappedWrongForNote) this._userNotes.delete(action.cell);

    for (const n of action.previousUserNotesInCell) this._addUserNote(action.cell, n);
    if (this._fastNotesOn) for (const n of action.previousFastNotesInCell) this._addFastNote(action.cell, n);

    for (const e of action.erasedUserNotesInOtherCells) this._addUserNote(e.cell, e.number);
    if (this._fastNotesOn) for (const e of action.erasedFastNotesInOtherCells) this._addFastNote(e.cell, e.number);
  }

  /** Puts a note back on undo — unless a smart hint ruled it out. */
  _addUserNote(i, n) {
    if (this._hintEliminations.get(i)?.has(n)) return;
    if (!this._userNotes.has(i)) this._userNotes.set(i, new Set());
    this._userNotes.get(i).add(n);
  }

  _addFastNote(i, n) {
    if (this._hintEliminations.get(i)?.has(n)) return;
    if (!this._fastNotes.has(i)) this._fastNotes.set(i, new Set());
    this._fastNotes.get(i).add(n);
  }

  // ─── Auto-complete ────────────────────────────────────────────

  /** The digit to auto-complete with, when exactly ONE digit still has copies left. */
  autoCompleteDigit() {
    let single = null;
    let types = 0;
    for (let d = 1; d <= 9; d++) {
      if (this.remainingForDigit(d) > 0) { types += 1; single = d; }
    }
    return types === 1 ? single : null;
  }

  /** Cells not yet correctly filled, row-major (the auto-complete order). */
  get unfilledCells() { return ALL_CELLS.filter((i) => !this._filled.has(i)); }

  /**
   * Fills one cell with its solution: no score, no undo entry. Used by
   * auto-complete and by hint reveals. Returns isWon.
   */
  autoCompleteFill(i) {
    this._filled.set(i, this.board.solutionAt(i));
    this._wrong.delete(i);
    this._userNotes.delete(i);
    this._fastNotes.delete(i);
    return this.isWon;
  }

  // ─── Internals ────────────────────────────────────────────────

  /** Same-digit notes in OTHER cells a placement will erase (row, col, then block). */
  _collectNotesToBeErased(digit, i) {
    const user = [];
    const fast = [];
    const check = (c) => {
      if (this._userNotes.get(c)?.has(digit)) user.push({ cell: c, number: digit });
      if (this._fastNotes.get(c)?.has(digit)) fast.push({ cell: c, number: digit });
    };
    const r = rowOf(i);
    const c0 = colOf(i);
    for (let col = 0; col < 9; col++) if (col !== c0) check(r * 9 + col);
    for (let row = 0; row < 9; row++) if (row !== r) check(row * 9 + c0);
    for (const c of blockPeers(i)) {
      if (rowOf(c) === r || colOf(c) === c0) continue;
      check(c);
    }
    return { user, fast };
  }

  /** Clears the placed cell's user notes + same-digit notes in its units. */
  _eraseUserNotes(digit, i) {
    this._userNotes.delete(i);
    for (const c of rowPeers(i)) this._userNotes.get(c)?.delete(digit);
    for (const c of colPeers(i)) this._userNotes.get(c)?.delete(digit);
    for (const c of blockPeers(i)) this._userNotes.get(c)?.delete(digit);
  }

  /** Maintains Fast Notes after a correct placement (only while on). */
  _updateFastNotesForCell(i, digit) {
    if (!this._fastNotesOn) return;
    this._fastNotes.delete(i);
    for (const c of rowPeers(i)) this._fastNotes.get(c)?.delete(digit);
    for (const c of colPeers(i)) this._fastNotes.get(c)?.delete(digit);
    for (const c of blockPeers(i)) this._fastNotes.get(c)?.delete(digit);
  }

  /** Units NEWLY completed by the placement at i; registers them. */
  _checkForCompletions(i) {
    const rows = [];
    const cols = [];
    const blocks = [];
    const complete = (cells) => cells.every((c) => this._filled.has(c));
    const r = rowOf(i);
    const c = colOf(i);
    const b = blockOf(i);
    if (complete(rowPeers(i)) && !this._lastCompletedRows.has(r)) { rows.push(r); this._lastCompletedRows.add(r); }
    if (complete(colPeers(i)) && !this._lastCompletedCols.has(c)) { cols.push(c); this._lastCompletedCols.add(c); }
    if (complete(blockPeers(i)) && !this._lastCompletedBlocks.has(b)) { blocks.push(b); this._lastCompletedBlocks.add(b); }
    return { rows, cols, blocks };
  }

  _rejected(status) {
    return {
      status,
      moveScore: 0,
      completionBonus: 0,
      scoreDelta: 0,
      completedRows: [],
      completedCols: [],
      completedBlocks: [],
      streakAfter: this._streak,
      mistakesAfter: this._mistakes,
      wonAfter: this.isWon,
      breakdown: null,
    };
  }

  // ─── Save / restore ───────────────────────────────────────────

  /**
   * Plain-JSON snapshot of the whole game (board strings included), for
   * saving in the browser after every move. Fast notes are regenerated on
   * restore, not stored (as in the app).
   */
  toJSON() {
    const mapOfSets = (m) => [...m].filter(([, s]) => s.size > 0).map(([k, s]) => [k, [...s].sort((a, b) => a - b)]);
    return {
      v: 1,
      puzzle: this.board.puzzleString(),
      solution: this.board.solutionString(),
      config: { ...this.config },
      filled: [...this._filled],
      wrong: [...this._wrong],
      userNotes: mapOfSets(this._userNotes),
      hintEliminations: mapOfSets(this._hintEliminations),
      colours: [...this._colours],
      score: this._score,
      mistakes: this._mistakes,
      streak: this._streak,
      scoringTimer: this._scoringTimer,
      allowedMistakes: this._allowedMistakes,
      freeUndosRemaining: this._freeUndosRemaining,
      hintWasUsed: this._hintWasUsed,
      comebackActive: this._comebackActive,
      comebackMovesRemaining: this._comebackMovesRemaining,
      notesMode: this.notesMode,
      fastNotesOn: this._fastNotesOn,
      lastCompletedRows: [...this._lastCompletedRows],
      lastCompletedCols: [...this._lastCompletedCols],
      lastCompletedBlocks: [...this._lastCompletedBlocks],
      undoStack: this._undoStack,
    };
  }

  /**
   * Rebuilds a game from a toJSON() snapshot (SudokuGame.restored).
   * @param {import('./board.js').Board} board must match data.puzzle/solution
   * @param {object} data
   */
  static restore(board, data) {
    const game = new Game(board, data.config);
    game.rememberHintEliminations(new Map((data.hintEliminations ?? []).map(([k, a]) => [k, new Set(a)])));
    for (const [cell, colour] of data.colours ?? []) {
      if (colour >= 1 && colour <= 9) game._colours.set(cell, colour);
    }
    game._filled = new Map(data.filled);
    game._wrong = new Map(data.wrong ?? []);
    for (const [cell, arr] of data.userNotes ?? []) if (arr.length) game._userNotes.set(cell, new Set(arr));
    game._score = data.score;
    game._mistakes = data.mistakes;
    game._streak = data.streak;
    game._scoringTimer = data.scoringTimer;
    game._allowedMistakes = data.allowedMistakes;
    game._freeUndosRemaining = data.freeUndosRemaining;
    game._hintWasUsed = !!data.hintWasUsed;
    game._comebackActive = !!data.comebackActive;
    game._comebackMovesRemaining = data.comebackMovesRemaining ?? 0;
    // Fast Notes and Notes are mutually exclusive; Fast Notes wins.
    game.notesMode = data.fastNotesOn ? false : !!data.notesMode;
    game._fastNotesOn = !!data.fastNotesOn;
    for (const r of data.lastCompletedRows ?? []) game._lastCompletedRows.add(r);
    for (const c of data.lastCompletedCols ?? []) game._lastCompletedCols.add(c);
    for (const b of data.lastCompletedBlocks ?? []) game._lastCompletedBlocks.add(b);
    game._undoStack = (data.undoStack ?? []).map((a) => undoEntry(a));
    if (game._fastNotesOn) game.regenerateFastNotes();
    return game;
  }
}
