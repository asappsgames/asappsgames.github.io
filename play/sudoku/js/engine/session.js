/**
 * One playing session: the layer between the pure game engine and the UI.
 *
 * Port of the gameplay parts of the Flutter app's
 * lib/providers/sudoku_game_provider.dart: selection, number-first lock,
 * notes routing, Fast Notes, erase / hold-to-clear, undo, colouring, the
 * game clock, the mistake limit, auto-complete, the win pipeline (final
 * score, personal bests, history) and saving after every move.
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
import { Board } from './board.js';
import { Game, Placement, Erase, Undo } from './game.js';
import * as Scoring from './scoring.js';
import { Gate, gateFor } from './gates.js';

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
   */
  constructor(deps) {
    this.storage = deps.storage;
    this.settings = { ...DEFAULT_SETTINGS, ...(deps.settings || {}) };
    this.perks = deps.perks || (() => NO_PERKS);
    this.streak = deps.streak || null;
    this.awardCup = deps.awardCup || null;
    this.adsEnabled = deps.adsEnabled;
    this.now = deps.now || (() => Date.now());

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
    /** Set by the hint layer (phase 2) while the hint sheet is open. */
    this.hintActive = false;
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
    this.hintActive = false;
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
