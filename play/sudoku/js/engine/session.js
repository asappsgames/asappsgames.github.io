/**
 * One playing session: the layer between the pure game engine and the UI.
 *
 * Port of the gameplay parts of the Flutter app's
 * lib/providers/sudoku_game_provider.dart: selection, number-first lock,
 * notes routing, Fast Notes, erase / hold-to-clear, undo, colouring, the
 * game clock, the mistake limit, hints (the smart-hint search, its budget
 * and Apply, or the plain reveal when Smart Hints are off), auto-complete,
 * the win pipeline (final score, personal bests, history) and saving after
 * every move.
 *
 * It owns no timers and touches no DOM: the UI calls tick() once a second
 * while the game is visible, and drives auto-complete with
 * autoCompleteStep() every 400 ms. Storage is injected (get/set/remove of
 * JSON-able values), so the whole layer runs under node tests.
 *
 * Every intent returns an Outcome the UI turns into sound, haptics,
 * animation and dialogs:
 *   { feedback: 'success'|'error'|'warning'|'light'|null,
 *     placement?, gate?: {kind, state}, gameOver?: true, won?: WinSummary,
 *     autoComplete?: true, message?: string, undone?: action }
 */
import { Board, rowOf, colOf, blockOf } from './board.js';
import { Game, Placement, Erase, Undo } from './game.js';
import * as Scoring from './scoring.js';
import { Gate, gateFor } from './gates.js';
import { searchHint } from './hints/engine.js';
import { intersection } from './hints/model.js';

/** The app's Sudoku Settings defaults (lib/game/mode_settings.dart). */
export const DEFAULT_SETTINGS = Object.freeze({
  highlightBlocks: true,
  highlightRowsCols: true,
  highlightIdentical: true,
  displayScore: true,
  pointsPopups: true,
  displayTimer: true,
  smartHints: true,
  autoComplete: true,
  numberFirst: true,
  holdToErase: true,
  undoButton: false,
  completionEffects: true,
  bonusMessages: true,
});

/** Level names in the app's order (Beginner → 17 Clues). */
export const DIFFICULTIES = Object.freeze(['Beginner', 'Easy', 'Medium', 'Hard', 'Expert', 'Master', 'Diabolical', 'Clues17']);

/**
 * Per-game hint budget for a new install (JsonPuzzle.hintCountFor with
 * isLegacyUser = false — every web player is new).
 */
export function hintBudgetFor(difficulty) {
  switch (String(difficulty).toLowerCase()) {
    case 'beginner': return 2;
    case 'easy': return 1;
    case 'medium': case 'hard': case 'expert': case 'master': case 'diabolical': case 'clues17': return 0;
    default: return 1;
  }
}

const KEY = {
  save: (mode) => `asapps.sudoku.save.${mode}`,
  history: 'asapps.sudoku.history',
  bestScore: (d) => `asapps.sudoku.best.score.${d}`,
  bestTime: (d) => `asapps.sudoku.best.time.${d}`,
  gamesPlayed: 'asapps.sudoku.gamesPlayed',
};

/** History is capped so browser storage can never fill up. */
const HISTORY_CAP = 5000;

const NO_PERKS = Object.freeze({ hasExtraLifePerk: false, hasExtraHintPerk: false, hasFreeFastNotesPerk: false });

const out = (feedback = null, extra = {}) => ({ feedback, ...extra });

const isInt = (v) => Number.isInteger(v);
/** A save the game can trust: the right shapes and whole-number counters. */
function validSave(d) {
  const g = d.game;
  if (typeof d.difficulty !== 'string' || !DIFFICULTIES.includes(d.difficulty)) return false;
  if (d.elapsed != null && !(isInt(d.elapsed) && d.elapsed >= 0)) return false;
  if (d.hintsLeft != null && !(isInt(d.hintsLeft) && d.hintsLeft >= 0)) return false;
  if (typeof g.puzzle !== 'string' || typeof g.solution !== 'string' || !Array.isArray(g.filled)) return false;
  if (!['score', 'mistakes', 'allowedMistakes', 'streak', 'scoringTimer', 'freeUndosRemaining'].every((k) => isInt(g[k]))) return false;
  const filled = new Map(g.filled);
  for (let i = 0; i < 81; i++) {
    const c = g.puzzle[i];
    if (c !== '.' && c !== '0' && filled.get(i) !== c.charCodeAt(0) - 48) return false; // every given is placed
  }
  for (const [i, v] of g.filled) if (!isInt(i) || i < 0 || i > 80 || g.solution.charCodeAt(i) - 48 !== v) return false;
  return true;
}

export class Session {
  /**
   * @param {object} deps
   * @param {{get(k:string):any, set(k:string,v:any):void, remove(k:string):void}} deps.storage
   * @param {object} [deps.settings] partial overrides of DEFAULT_SETTINGS
   * @param {() => object} [deps.perks] current streak perks (phase 3 supplies them)
   * @param {{recordGameCompletion?: () => any}} [deps.streak] day-streak hook (phase 3)
   * @param {(date:string, result:object) => any} [deps.awardCup] Daily cup hook (phase 3)
   * @param {boolean} [deps.adsEnabled] overrides gates.ADS_ENABLED (tests)
   * @param {() => number} [deps.now] clock in ms (tests)
   * @param {Function[]} [deps.hintFinders] the smart-hint finders (hints/index.js
   *   SMART_HINT_FINDERS). The page loads them after first paint and hands them
   *   over with setHintFinders(); until then useHint() returns {pending: true}.
   */
  constructor(deps) {
    this.storage = deps.storage;
    this.settings = { ...DEFAULT_SETTINGS, ...(deps.settings || {}) };
    this.perks = deps.perks || (() => NO_PERKS);
    this.streak = deps.streak || null;
    this.awardCup = deps.awardCup || null;
    this.adsEnabled = deps.adsEnabled;
    this.now = deps.now || (() => Date.now());
    this.hintFinders = deps.hintFinders || null;

    this.game = null;
    this.difficulty = null;
    this.mode = 'normal';
    this.dailyDate = null;

    this.selected = 0;
    this._lockedDigit = null;
    this.colourMode = false;
    this._lockedColour = null;

    this.elapsed = 0;
    this.running = false;
    this.won = false;
    this.gameOver = false;
    this.autoCompleting = false;
    this._autoCells = [];

    this.hintsLeft = 0;
    this.fastNotesUnlocked = false;
    /** The hint on screen: {hint: SmartHint, stepIndex}, or null. */
    this.activeHint = null;
    this._presentedKeys = new Set();
    this._presentedSets = new Map();
    this._hintNotesSnapshot = null;
  }

  /** True while the hint sheet is up (every board intent is blocked). */
  get hintActive() {
    return this.activeHint !== null;
  }

  // ─── Lifecycle ────────────────────────────────────────────────

  /**
   * Starts a fresh game (SudokuGameProvider._startOnBoard).
   * @param {{puzzle:string, solution:string, difficulty:string, mode?:string, dailyDate?:string}} p
   */
  start(p) {
    const board = Board.fromStrings(p.puzzle, p.solution);
    const perks = this.perks();
    let allowedMistakes = 3;
    if (perks.hasExtraLifePerk) allowedMistakes += 1;
    this.mode = p.mode || 'normal';
    this.dailyDate = p.dailyDate || null;
    this.difficulty = p.difficulty;
    this.game = new Game(board, { difficulty: p.difficulty, allowedMistakes, hasUnlimitedUndos: false });
    this.hintsLeft = hintBudgetFor(p.difficulty) + (perks.hasExtraHintPerk ? 1 : 0);
    this.fastNotesUnlocked = !!perks.hasFreeFastNotesPerk;
    this._resetPerGameState();
    this.persist();
    return this;
  }

  /** Restores the saved game for a mode; false when there is none (or it is unreadable). */
  resume(mode = 'normal') {
    const data = this._read(KEY.save(mode));
    if (!data || data.v !== 1 || !data.game) return false;
    try {
      if (!validSave(data)) throw new Error('corrupt save');
      const board = Board.fromStrings(data.game.puzzle, data.game.solution);
      this.game = Game.restore(board, data.game);
    } catch {
      this.storage.remove(KEY.save(mode));
      return false;
    }
    this.mode = mode;
    this.dailyDate = data.dailyDate || null;
    this.difficulty = data.difficulty;
    this.hintsLeft = data.hintsLeft ?? 0;
    // As in the app: the saved flag only (perks are applied when a game starts).
    this.fastNotesUnlocked = !!data.fastNotesUnlocked;
    this._resetPerGameState();
    this.elapsed = data.elapsed ?? 0;
    this._revealed = new Set(Array.isArray(data.revealed) ? data.revealed : []);
    // Shown-hint keys per technique set (the singles' keys are never saved).
    for (const [setKey, keys] of Object.entries(data.presentedHints ?? {})) {
      if (!Array.isArray(keys) || keys.length === 0) continue;
      this._presentedSets.set(setKey, new Set(keys));
      for (const k of keys) this._presentedKeys.add(k);
    }
    // A hint that was open when the page closed was already paid for: the next
    // search finds the same hint again (the board can't have changed) and it is
    // shown without a second charge. (A refund would let a reload farm hints.)
    if (typeof data.openHint === 'string') {
      this.reopenHintKey = data.openHint;
      this._presentedKeys.delete(data.openHint);
      for (const set of this._presentedSets.values()) set.delete(data.openHint);
    }
    return true;
  }

  /** Summary of the saved game for a "Continue Game" row, or null. */
  savedInfo(mode = 'normal') {
    const data = this._read(KEY.save(mode));
    if (!data || data.v !== 1 || !data.game) return null;
    return { difficulty: data.difficulty, elapsed: data.elapsed ?? 0, dailyDate: data.dailyDate || null };
  }

  /** Drops the saved game for a mode (picking a new level clears the slot). */
  clearSave(mode = this.mode) {
    this.storage.remove(KEY.save(mode));
  }

  _resetPerGameState() {
    this.selected = 0;
    this._lockedDigit = null;
    this.colourMode = false;
    this._lockedColour = null;
    this.elapsed = 0;
    this.running = false;
    this.won = false;
    this.gameOver = false;
    this.autoCompleting = false;
    this._autoCells = [];
    this.activeHint = null;
    this.reopenHintKey = null;
    this._hintNotesSnapshot = null;
    this._presentedKeys = new Set();
    this._presentedSets = new Map();
    /** Cells filled by a hint reveal: they behave like givens. */
    this._revealed = new Set();
  }

  /** Saves the game after a move. Never after a win or a loss. */
  persist() {
    if (!this.game || this.won || this.gameOver) return;
    this.storage.set(KEY.save(this.mode), {
      v: 1,
      difficulty: this.difficulty,
      dailyDate: this.dailyDate,
      elapsed: this.elapsed,
      hintsLeft: this.hintsLeft,
      fastNotesUnlocked: this.fastNotesUnlocked,
      revealed: [...this._revealed],
      presentedHints: Object.fromEntries([...this._presentedSets].map(([k, set]) => [k, [...set]])),
      openHint: this.activeHint ? this.activeHint.hint.dedupKey : null,
      game: this.game.toJSON(),
    });
  }

  _read(key) {
    try { return this.storage.get(key) ?? null; } catch { return null; }
  }

  // ─── Clock ────────────────────────────────────────────────────

  /** Starts / resumes the clock (no-op after a win or loss). */
  resumeClock() {
    if (!this.game || this.won || this.gameOver) return;
    this.running = true;
  }

  /** Pauses the clock (pause menu, dialogs, tab hidden). */
  pauseClock() {
    this.running = false;
  }

  /** One second of play: the game clock and the per-move speed timer. */
  tick() {
    if (!this.running || !this.game || this.won || this.gameOver) return;
    this.elapsed += 1;
    this.game.tickScoringTimer();
  }

  // ─── Guards ───────────────────────────────────────────────────

  get _blocked() {
    return !this.game || this.autoCompleting || this.won || this.gameOver || this.hintActive;
  }

  // ─── Selection & number lock ──────────────────────────────────

  /** The locked digit, or null; a finished digit (or the setting off) drops it. */
  get lockedDigit() {
    const d = this._lockedDigit;
    if (d !== null && (!this.game || this.game.remainingForDigit(d) <= 0 || !this.settings.numberFirst)) {
      this._lockedDigit = null;
    }
    return this._lockedDigit;
  }

  /** The locked colour key, or null. */
  get lockedColour() {
    if (!this.settings.numberFirst) this._lockedColour = null;
    return this.colourMode ? this._lockedColour : null;
  }

  /** Board tap. With a lock on, the tap selects AND enters the locked digit/colour. */
  selectCell(i) {
    if (this._blocked) return out();
    const colour = this.lockedColour;
    if (colour !== null) {
      this.selected = i;
      return this._paint(colour);
    }
    const locked = this.lockedDigit;
    if (locked !== null) {
      this.selected = i;
      // A second tap on the same wrong digit must not cost a second mistake.
      if (this.game.isWrongAt(i) && this.game.valueAt(i) === locked) return out();
      return this._enterDigit(locked);
    }
    this.selected = i;
    return out();
  }

  /** Whether a hold on this number key may start the lock trace. */
  canLockDigit(digit) {
    if (this._blocked || !this.settings.numberFirst) return false;
    return this.colourMode || this.game.remainingForDigit(digit) > 0;
  }

  /** The hold completed on a number key. */
  lockDigit(digit) {
    if (this._blocked) return out();
    if (this.colourMode) {
      this._lockedColour = digit;
      return out('success');
    }
    if (this.game.remainingForDigit(digit) <= 0) return out();
    this._lockedDigit = digit;
    return out('success');
  }

  unlockDigit() {
    if (this._lockedDigit === null && this._lockedColour === null) return out();
    this._lockedDigit = null;
    this._lockedColour = null;
    return out('light');
  }

  /** Number-pad tap. With a lock on, a tap only unlocks. */
  inputDigit(digit) {
    if (this._blocked) return out();
    if (this.colourMode) {
      if (this._lockedColour !== null) return this.unlockDigit();
      return this._paint(digit);
    }
    if (this.lockedDigit !== null) return this.unlockDigit();
    return this._enterDigit(digit);
  }

  /** Digit routing (buttonPressedWith(Number:) with the notes-on-wrong swap). */
  _enterDigit(digit) {
    if (this._blocked) return out();
    const g = this.game;
    const cell = this.selected;
    if (g.notesMode && g.isCellEmpty(cell)) {
      g.toggleNote(cell, digit);
      this.persist();
      return out('light');
    }
    if (g.notesMode && g.isWrongAt(cell)) {
      if (g.swapWrongForNote(cell, digit)) {
        this.persist();
        return out('light');
      }
      return out('warning');
    }

    const scoreBefore = g.score;
    const result = g.place(cell, digit);
    switch (result.status) {
      case Placement.correct: {
        if (this._lockedDigit === digit && g.remainingForDigit(digit) <= 0) this._lockedDigit = null;
        const o = out('success', { placement: { cell, digit, result, scoreBefore, digitDone: g.remainingForDigit(digit) <= 0 } });
        if (result.wonAfter) {
          o.won = this._handleWin();
        } else {
          this.persist();
          if (this._maybeAutoComplete()) o.autoComplete = true;
        }
        return o;
      }
      case Placement.wrong: {
        const o = out('error', { placement: { cell, digit, result, scoreBefore, digitDone: false } });
        if (g.isOverMistakeLimit) {
          this._loseGame();
          o.gameOver = true;
        } else if (g.isAtMistakeLimit) {
          const state = gateFor(Gate.continue, { adsEnabled: this.adsEnabled });
          if (state === 'locked') {
            // Before ads exist the third mistake simply ends the game.
            this._loseGame();
            o.gameOver = true;
          } else {
            this.pauseClock();
            this.persist();
            o.gate = { kind: Gate.continue, state };
          }
        } else {
          this.persist();
        }
        return o;
      }
      default:
        return out('warning', { placement: { cell, digit, result, scoreBefore, digitDone: false } });
    }
  }

  /** Reward granted for the mistake-limit gate (ads era): keep playing. */
  continueAfterReward() {
    if (!this.game || this.won || this.gameOver) return out();
    this.game.continueAfterAd();
    this.resumeClock();
    this.persist();
    return out('success');
  }

  /** The player declined to continue: the game is lost. */
  abandon() {
    if (!this.game || this.won || this.gameOver) return out();
    this._loseGame();
    return out(null, { gameOver: true });
  }

  _loseGame() {
    this.gameOver = true;
    this.pauseClock();
    this.autoCompleting = false;
    this._autoCells = [];
    this.clearSave(this.mode);
  }

  // ─── Notes, Fast Notes, colouring ─────────────────────────────

  /** Notes toggle; turning Notes on while Fast Notes is on adopts the candidates. */
  toggleNotes() {
    if (this._blocked) return out();
    if (this.colourMode) {
      this._resetColourMode();
      return out();
    }
    const g = this.game;
    const turningOn = !g.notesMode;
    if (turningOn && g.fastNotesOn) g.adoptFastNotesAsUserNotes();
    g.notesMode = turningOn;
    this.persist();
    return out();
  }

  /** Fast Notes toggle; locked until the 14-day perk (or, later, an ad). */
  toggleFastNotes() {
    if (this._blocked) return out();
    if (!this.fastNotesUnlocked) {
      const state = gateFor(Gate.fastNotes, { adsEnabled: this.adsEnabled });
      if (state === 'ad') this.pauseClock();
      return out('warning', { gate: { kind: Gate.fastNotes, state } });
    }
    const g = this.game;
    if (!g.fastNotesOn && g.notesMode) g.notesMode = false;
    g.setFastNotesOn(!g.fastNotesOn);
    this.persist();
    return out();
  }

  /** Reward granted for the Fast Notes gate (ads era). */
  unlockFastNotesFromReward() {
    if (!this.game) return out();
    this.fastNotesUnlocked = true;
    this.game.notesMode = false;
    this.game.setFastNotesOn(true);
    this.resumeClock();
    this.persist();
    return out('success');
  }

  /** A hold on the Notes disc completed: Colour mode on (or off again). */
  toggleColourMode() {
    if (this._blocked) return out();
    if (this.colourMode) {
      this._resetColourMode();
    } else {
      this.colourMode = true;
      this._lockedColour = null;
      this.game.notesMode = false;
      this._lockedDigit = null;
    }
    this.persist();
    return out('success');
  }

  _resetColourMode() {
    this.colourMode = false;
    this._lockedColour = null;
  }

  _paint(colour) {
    this.game.paintCell(this.selected, colour);
    this.persist();
    return out('light');
  }

  // ─── Erase ────────────────────────────────────────────────────

  erase() {
    if (this._blocked) return out();
    const g = this.game;
    if (this.colourMode) {
      if (g.clearCellColour(this.selected)) {
        this.persist();
        return out('light');
      }
      return out();
    }
    if (this.isRevealed(this.selected)) return out();
    switch (g.erase(this.selected)) {
      case Erase.notesCleared:
      case Erase.wrongCleared:
        this.persist();
        return out();
      case Erase.rejectedCorrect:
        return out('warning');
      default:
        return out();
    }
  }

  /** Hint-revealed cells behave like givens (the hint layer fills this set). */
  isRevealed(i) {
    return this._revealed.has(i);
  }

  /**
   * Whether a hold on Erase may start: 'run' (start the trace), 'tap' (treat
   * as a plain tap) or 'consumed' (Fast Notes are on — warn, show a message).
   */
  beginHoldClear() {
    if (this._blocked || !this.settings.holdToErase) return { start: 'tap' };
    const g = this.game;
    if (this.colourMode) return { start: g.hasAnyColours ? 'run' : 'tap', colours: true };
    if (g.fastNotesOn) return { start: 'consumed', feedback: 'warning', message: 'fastNotesAreOn' };
    return { start: g.hasAnyUserNotes ? 'run' : 'tap', colours: false };
  }

  /** The hold completed: clears every note (or colour) as one undo entry. */
  completeHoldClear(colours) {
    if (this._blocked || colours !== this.colourMode) return out();
    const g = this.game;
    const ok = colours ? g.clearAllColours() : (!g.fastNotesOn && g.clearAllUserNotes());
    if (!ok) return out();
    this.persist();
    return out('success', { cleared: colours ? 'colours' : 'notes' });
  }

  /** The cleared pill's free "Tap to undo". */
  undoHoldClear(colours) {
    if (this._blocked) return out();
    const ok = colours ? this.game.undoClearAllColours() : this.game.undoClearAllNotes();
    if (!ok) return out();
    this.persist();
    return out('light');
  }

  // ─── Undo ─────────────────────────────────────────────────────

  undo() {
    if (this._blocked) return out();
    const r = this.game.undo();
    switch (r.status) {
      case Undo.undone: {
        const a = r.action;
        if (!a.clearedAllNotes && !a.clearedAllColours) this.selected = a.cell;
        this.persist();
        return out(a.wasNoteToggle || a.previousColours.length ? 'light' : 'success', { undone: a });
      }
      case Undo.nothingToUndo:
        return out('warning');
      default: {
        const state = gateFor(Gate.undo, { adsEnabled: this.adsEnabled });
        if (state === 'ad') this.pauseClock();
        return out('warning', { gate: { kind: Gate.undo, state } });
      }
    }
  }

  /** Reward granted for the undo gate (ads era): +5 undos, then the undo. */
  grantUndosFromReward() {
    if (!this.game) return out();
    this.game.grantAdUndos();
    this.resumeClock();
    return this.undo();
  }

  // ─── Hints ────────────────────────────────────────────────────

  /**
   * Hint button. Smart Hints on: the smart-hint search, FOUND FIRST and
   * gated second — nothing is charged and no gate is offered for a hint
   * that can't be delivered. Off: the plain reveal of the selected cell.
   */
  useHint() {
    if (this._blocked) return out();
    if (this.settings.smartHints) return this._useSmartHint();

    const g = this.game;
    if (!g.isCellEmpty(this.selected)) return out('warning', { message: 'selectEmptyCell' });
    if (this.hintsLeft === 0) return this._hintGate();
    return this._revealHint(this.selected);
  }

  _hintGate() {
    const state = gateFor(Gate.hint, { adsEnabled: this.adsEnabled });
    if (state === 'ad') this.pauseClock();
    return out('warning', { gate: { kind: Gate.hint, state } });
  }

  /** Hands over the smart-hint finders once their module has loaded. */
  setHintFinders(finders) {
    this.hintFinders = finders;
  }

  _useSmartHint() {
    if (!this.hintFinders) return out(null, { pending: true });
    const g = this.game;
    // The player's own notes narrow the search — not while Fast Notes are
    // on (that layer is computed, and the notes beneath it are hidden).
    const userNotes = g.fastNotesOn ? new Map() : this._currentUserNotes();
    const result = searchHint({
      game: g,
      presentedKeys: this._presentedKeys,
      finders: this.hintFinders,
      memory: g.hintEliminations,
      userNotes,
    });
    if (result.learned.size > 0) {
      // Facts the search had to find again — sound; Fast Notes drop them at once.
      g.rememberHintEliminations(result.learned);
      if (g.fastNotesOn) g.regenerateFastNotes();
      this.persist();
    }
    const hint = result.hint;
    if (!hint) return out(null, { message: 'noSmartHints' });
    // A hint re-opened after a reload was paid for already.
    const prepaid = this.reopenHintKey === hint.dedupKey;
    this.reopenHintKey = null;
    // Deliverable — only now may the budget gate show. Nothing is recorded:
    // the board can't change behind the gate, so the next tap re-finds it.
    if (this.hintsLeft === 0 && !prepaid) return this._hintGate();

    this._presentedKeys.add(hint.dedupKey);
    const setKey = hint.technique.presentedSetKey;
    if (setKey !== null) {
      if (!this._presentedSets.has(setKey)) this._presentedSets.set(setKey, new Set());
      this._presentedSets.get(setKey).add(hint.dedupKey);
    }
    if (hint.showsCandidateOverlay) this._hintNotesSnapshot = this._currentUserNotes();
    if (!prepaid) this.hintsLeft -= 1;
    g.markHintUsed(); // the next correct move earns the hint bonus
    this.activeHint = { hint, stepIndex: 0 };
    this.persist();
    return out(null, { hint: this.activeHint });
  }

  /** Sheet "Next" — clamped to the last step. */
  hintNextStep() {
    const a = this.activeHint;
    if (!a || a.stepIndex >= a.hint.steps.length - 1) return;
    this.activeHint = { hint: a.hint, stepIndex: a.stepIndex + 1 };
  }

  /** Sheet "‹" — clamped to the first step. */
  hintPrevStep() {
    const a = this.activeHint;
    if (!a || a.stepIndex <= 0) return;
    this.activeHint = { hint: a.hint, stepIndex: a.stepIndex - 1 };
  }

  /**
   * Sheet "Apply": the hint's whole plan, with no scoring and no undo entry.
   * Order (the app's): remember the eliminations → restore every untouched
   * cell's notes → rewrite each touched cell (a cell whose notes are right
   * only LOSES numbers) → fill each collapsing cell, purging its digit from
   * peer notes → Fast Notes write-through → the win / auto-complete check.
   * @returns {{feedback: null, applied: true, fills: number[], won?: object, autoComplete?: true}}
   */
  applyHint() {
    const active = this.activeHint;
    if (!this.game || !active) return out();
    const apply = active.hint.apply;

    this.game.rememberHintEliminations(apply.eliminations);
    const snapshot = this._hintNotesSnapshot;
    this._hintNotesSnapshot = null;
    const base = snapshot ?? this._currentUserNotes();
    const touched = apply.touchedCells;
    const notes = new Map();
    for (const [cell, set] of base) {
      if (!touched.has(cell) && set.size > 0) notes.set(cell, new Set(set));
    }
    for (const rewrite of apply.noteRewrites) {
      const had = base.get(rewrite.cell);
      const trusted = had !== undefined && had.has(this.game.board.solutionAt(rewrite.cell));
      const next = trusted ? intersection(had, rewrite.notes) : rewrite.notes;
      if (next.size === 0) notes.delete(rewrite.cell);
      else notes.set(rewrite.cell, new Set(next));
    }
    this._setUserNotes(notes);

    let won = false;
    let lastFill = null;
    const filled = [];
    for (const fill of apply.fills) {
      won = this.game.autoCompleteFill(fill.cell);
      lastFill = fill.cell;
      filled.push(fill.cell);
      if (!won) this._purgeUserNotes(fill.digit, fill.cell);
    }
    if (!won && lastFill !== null && this.game.fastNotesOn) this.game.regenerateFastNotes();

    // The eliminations stay visible with Fast Notes on: write the rewrites
    // through to the fast layer (last — the regenerate above rebuilds it),
    // minus the digits this plan's own fills purged.
    if (!won && this.game.fastNotesOn) {
      for (const rewrite of apply.noteRewrites) {
        if (!this.game.isCellEmpty(rewrite.cell)) continue;
        const kept = intersection(this.game.fastNotesAt(rewrite.cell), rewrite.notes);
        for (const fill of apply.fills) {
          const sees =
            rowOf(fill.cell) === rowOf(rewrite.cell) ||
            colOf(fill.cell) === colOf(rewrite.cell) ||
            blockOf(fill.cell) === blockOf(rewrite.cell);
          if (sees) kept.delete(fill.digit);
        }
        this.game.rewriteFastNotes(rewrite.cell, kept);
      }
    }

    if (lastFill !== null) this.selected = lastFill; // a notes-only apply leaves it put
    this.activeHint = null;
    const o = out(null, { applied: true, fills: filled });
    if (won) {
      o.won = this._handleWin();
    } else {
      this.persist();
      if (lastFill !== null && this._maybeAutoComplete()) o.autoComplete = true;
    }
    return o;
  }

  /** Reward granted for the hint gate (ads era): +1 hint. */
  grantHintFromReward() {
    if (!this.game) return out();
    this.hintsLeft += 1;
    this.resumeClock();
    this.persist();
    return out('success');
  }

  /** Smart Hints off: fill the selected cell with its answer (no score, no undo). */
  _revealHint(cell) {
    const digit = this.game.board.solutionAt(cell);
    this.hintsLeft -= 1;
    const won = this.game.autoCompleteFill(cell);
    this._revealed.add(cell);
    if (!won) this._purgeUserNotes(digit, cell);
    if (!won && this.game.fastNotesOn) this.game.regenerateFastNotes();
    this.game.markHintUsed();
    const o = out(null, { revealed: cell });
    if (won) {
      o.won = this._handleWin();
    } else {
      this.persist();
      if (this._maybeAutoComplete()) o.autoComplete = true;
    }
    return o;
  }

  /** Every cell's non-empty user notes (copies). */
  _currentUserNotes() {
    const m = new Map();
    for (let i = 0; i < 81; i++) {
      const n = this.game.userNotesAt(i);
      if (n.size > 0) m.set(i, n);
    }
    return m;
  }

  /** Replaces the whole user-notes map, non-undoably (rebuilds the game, undo stack kept). */
  _setUserNotes(notes) {
    const data = this.game.toJSON();
    data.userNotes = [...notes].filter(([, set]) => set.size > 0).map(([cell, set]) => [cell, [...set]]);
    this.game = Game.restore(this.game.board, data);
  }

  /** Removes `digit` from the user notes of the peers of `cell`, non-undoably. */
  _purgeUserNotes(digit, cell) {
    const notes = new Map();
    let changed = false;
    for (let i = 0; i < 81; i++) {
      const n = this.game.userNotesAt(i);
      if (n.size === 0) continue;
      const isPeer = i !== cell && (rowOf(i) === rowOf(cell) || colOf(i) === colOf(cell) || blockOf(i) === blockOf(cell));
      if (isPeer && n.delete(digit)) changed = true;
      if (n.size > 0) notes.set(i, n);
    }
    if (changed) this._setUserNotes(notes);
  }

  // ─── Auto-complete ────────────────────────────────────────────

  /** Starts auto-complete when it applies; true when it started. */
  _maybeAutoComplete() {
    const g = this.game;
    if (!g || this.autoCompleting || this.won || this.gameOver || !this.settings.autoComplete) return false;
    if (g.autoCompleteDigit() === null) return false;
    this.autoCompleting = true;
    this._autoCells = g.unfilledCells;
    return true;
  }

  /** After a resume: the app re-checks auto-complete on load. */
  checkAutoComplete() {
    return this._maybeAutoComplete();
  }

  /**
   * Fills the next auto-complete cell (call every 400 ms).
   * @returns {{cell:number|null, done:boolean, won?:object}}
   */
  autoCompleteStep() {
    if (!this.autoCompleting) return { cell: null, done: true };
    const g = this.game;
    if (this._autoCells.length === 0) {
      this.autoCompleting = false;
      if (g.isWon) return { cell: null, done: true, won: this._handleWin() };
      this.persist();
      return { cell: null, done: true };
    }
    const cell = this._autoCells.shift();
    g.autoCompleteFill(cell);
    return { cell, done: false };
  }

  // ─── Win ──────────────────────────────────────────────────────

  /**
   * The win pipeline (SudokuGameProvider._handleWin): final score, day
   * streak, Daily cup, clear the save, history, personal bests (normal
   * mode only), games played.
   */
  _handleWin() {
    if (this.won) return null;
    this.won = true;
    this.running = false;
    this.autoCompleting = false;
    const g = this.game;
    const seconds = this.elapsed;
    const finalScore = Scoring.finalScore({ score: g.score, difficulty: this.difficulty, mistakes: g.mistakes });
    const penalty = Scoring.mistakePenalty({ difficulty: this.difficulty, mistakes: g.mistakes });

    const streakResult = this.streak?.recordGameCompletion?.() ?? null;

    let dailyAward = null;
    if (this.mode === 'daily' && this.dailyDate && this.awardCup) {
      dailyAward = this.awardCup(this.dailyDate, { difficulty: this.difficulty, seconds, score: finalScore, mistakes: g.mistakes });
    }

    this.clearSave(this.mode);

    const record = {
      dateCompleted: this.now(),
      difficulty: this.difficulty,
      finalScore,
      finalTime: seconds,
      mistakesMade: g.mistakes,
    };
    if (this.mode === 'daily') record.mode = 'daily';
    const history = this._read(KEY.history);
    const list = Array.isArray(history) ? history : [];
    list.push(record);
    if (list.length > HISTORY_CAP) list.splice(0, list.length - HISTORY_CAP);
    this.storage.set(KEY.history, list);

    // Personal bests: 0 = unset; the first record is stored, not celebrated.
    const skipBests = this.mode !== 'normal';
    let highScore = Number(this._read(KEY.bestScore(this.difficulty)) ?? 0) || 0;
    const previousHighScore = highScore;
    let isNewHighScore = false;
    let isFirstScoreRecord = false;
    if (!skipBests) {
      if (highScore === 0) { highScore = finalScore; isFirstScoreRecord = true; this.storage.set(KEY.bestScore(this.difficulty), highScore); }
      else if (highScore < finalScore) { highScore = finalScore; isNewHighScore = true; this.storage.set(KEY.bestScore(this.difficulty), highScore); }
    }
    let bestTime = Number(this._read(KEY.bestTime(this.difficulty)) ?? 0) || 0;
    const previousBestTime = bestTime;
    let isNewBestTime = false;
    let isFirstTimeRecord = false;
    if (!skipBests) {
      if (bestTime === 0) { bestTime = seconds; isFirstTimeRecord = true; this.storage.set(KEY.bestTime(this.difficulty), bestTime); }
      else if (bestTime > seconds) { bestTime = seconds; isNewBestTime = true; this.storage.set(KEY.bestTime(this.difficulty), bestTime); }
    }
    this.storage.set(KEY.gamesPlayed, (Number(this._read(KEY.gamesPlayed) ?? 0) || 0) + 1);

    return {
      difficulty: this.difficulty,
      mode: this.mode,
      finalScore,
      timeSeconds: seconds,
      mistakes: g.mistakes,
      highScore,
      isNewHighScore,
      bestTimeSeconds: bestTime,
      isNewBestTime,
      isFirstScoreRecord,
      isFirstTimeRecord,
      scoreBeforePenalty: g.score,
      penalty,
      previousHighScore,
      previousBestTimeSeconds: previousBestTime,
      dailyAward,
      streakResult,
    };
  }

  // ─── Stats readers (win menu, pause menu) ─────────────────────

  bestsFor(difficulty) {
    return {
      score: Number(this._read(KEY.bestScore(difficulty)) ?? 0) || 0,
      time: Number(this._read(KEY.bestTime(difficulty)) ?? 0) || 0,
    };
  }

  get history() {
    const h = this._read(KEY.history);
    return Array.isArray(h) ? h : [];
  }

  get gamesPlayed() {
    return Number(this._read(KEY.gamesPlayed) ?? 0) || 0;
  }
}

/** Browser storage adapter: JSON in localStorage, never throws. */
export function browserStorage(prefix = '') {
  return {
    get(k) {
      try { const v = localStorage.getItem(prefix + k); return v === null ? null : JSON.parse(v); } catch { return null; }
    },
    set(k, v) {
      try { localStorage.setItem(prefix + k, JSON.stringify(v)); } catch { /* full or private mode */ }
    },
    remove(k) {
      try { localStorage.removeItem(prefix + k); } catch { /* ignore */ }
    },
  };
}

/** In-memory storage (tests, or when localStorage is unavailable). */
export function memoryStorage() {
  const m = new Map();
  return {
    get: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null),
    set: (k, v) => { m.set(k, JSON.stringify(v)); },
    remove: (k) => { m.delete(k); },
    _map: m,
  };
}
