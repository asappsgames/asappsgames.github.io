/**
 * The game logic that lives in the app's FreeCell SCENE: tap-to-move, drop
 * rules, the auto-complete cascade, Show Me How's move executor, the hint
 * button's bookkeeping, the idle hint and the HUD's "Max Move".
 *
 * Port of lib/game/scenes/freecell_game_scene.dart and game_scene_mixin.dart
 * (model calls, their order and their guards; no widgets, animation, sound
 * or timers). Pure module: the UI owns timers, flights and storage, and
 * calls these at the same points the scene does.
 *
 * Show Me How line format (the deal data): one array per move, in the key
 * order of FreeCellSolverMove.toMap(): [ft, fi, tt, ti, n, c] — from type,
 * from index, to type, to index, count, card id. Kinds: 0 tableau, 1 free
 * cell, 2 foundation; fi = -1 for a free-cell source, ti = -1 for a
 * free-cell destination, ti = suit for a foundation. No field is ever null.
 */

import { PileType, CardSequence } from './common.js';

// ── Moves: the one path every player move takes ────────────────────────────

/**
 * _playMove's model call: one card → moveCard, a run → performSequenceMove.
 * The UI reads the cards' on-screen positions BEFORE calling this, then flies
 * them (the move is committed first, as in the app).
 * @returns {boolean} false: refused, nothing changed
 */
export function playMove(state, sequence, dest) {
  return sequence.cards.length === 1
    ? state.moveCard(sequence.sourcePile, dest)
    : state.performSequenceMove(sequence, dest);
}

/**
 * A tap on `card` (_handleTapWithAnimation), without committing it: the run
 * it picks up and where it goes, or why it can't move (the toast; the run
 * then shakes and the scene counts an invalid move).
 *
 * The scene's guards, in its order, are the UI's: ignore the tap while Show
 * Me How replays; ignore it on a won board; then dismiss the "watch again"
 * chips and close the free re-watch window; then ignore it while the board
 * auto-completes; then reset the idle-hint timer and clear the shown hint.
 *
 * @returns {null|{sequence:CardSequence, destination:import('./common.js').CardPile|null,
 *   failure:import('./freecell-move-failure.js').MoveFailureInfo|null}}
 *   null when the card is not one a tap can pick up (e.g. under a foundation top).
 */
export function findTapMove(state, card) {
  const sequence = state.findCardSequence(card);
  if (sequence == null) return null;
  const destination = state.getBestMoveForSequence(sequence);
  if (destination == null) {
    return { sequence, destination: null, failure: state.getMoveFailureReason(sequence) };
  }
  return { sequence, destination, failure: null };
}

/**
 * findTapMove + playMove. `moved` false with a destination means the model
 * refused (the scene then does nothing more).
 * @returns {null|{sequence:CardSequence, destination:any, failure:any, moved:boolean}}
 */
export function tapCard(state, card) {
  const plan = findTapMove(state, card);
  if (plan == null) return null;
  const moved = plan.destination != null ? playMove(state, plan.sequence, plan.destination) : false;
  return { ...plan, moved };
}

/**
 * _canAcceptSequence: can this run land on that pile (the drop AND the gold
 * glow while a card is held): the pile's own test plus the supermove limit.
 */
export function canAcceptSequence(state, sequence, pile) {
  if (sequence.cards.length === 0 || sequence.sourcePile === pile) return false;
  // a card already home doesn't move to another foundation
  if (pile.type === PileType.foundation && sequence.sourcePile.type === PileType.foundation) return false;
  if (!pile.canAcceptCards(sequence.cards)) return false;
  if (sequence.cards.length === 1) return true;
  const toEmpty = pile.type === PileType.tableau && pile.isEmpty;
  return state.canMoveSequence(sequence.cards, { toEmptyColumn: toEmpty });
}

/** magnetCanAccept: a near-miss drop never spends a free cell. */
export function magnetCanAccept(state, sequence, pile) {
  if (pile.type === PileType.freeCell) return false;
  return canAcceptSequence(state, sequence, pile);
}

/**
 * The pile list in the scene's pile-key-map order (free cells, foundations,
 * columns): the order the magnet's candidates and the flick are walked in.
 */
export function scenePiles(state) {
  return [...state.freeCellPiles, ...state.foundationPiles, ...state.tableauPiles];
}

/**
 * resolveFoundationFlick's pick (after the UI's "fast and mostly upward"
 * test): the first foundation the single card may go to, or null.
 */
export function flickFoundation(state, sequence) {
  if (sequence.cards.length !== 1) return null;
  for (const pile of state.foundationPiles) {
    if (pile === sequence.sourcePile) continue;
    if (!magnetCanAccept(state, sequence, pile)) continue;
    return pile;
  }
  return null;
}

/**
 * _isLive: the run is still the top of the pile it was picked up from, on
 * the current board (a drag carries the run it lifted).
 */
export function isSequenceLive(state, sequence) {
  const pile = sequence.sourcePile;
  const cards = sequence.cards;
  const n = cards.length;
  const pc = pile.cards;
  if (n === 0 || pc.length < n) return false;
  if (!scenePiles(state).includes(pile)) return false;
  for (let i = 0; i < n; i++) {
    if (pc[pc.length - n + i] !== cards[i]) return false;
  }
  return true;
}

/**
 * A run dropped on a pile (_handleCardSequenceDropAt, after its guards: no
 * moves during a replay, on a won board or while auto-completing; a run that
 * is no longer live is ignored). Refused → the toast's reason (may be null:
 * then no toast) and the run flies home.
 * @returns {{moved:boolean, failure:any}}
 */
export function dropSequence(state, sequence, dest) {
  if (playMove(state, sequence, dest)) return { moved: true, failure: null };
  return { moved: false, failure: state.getMoveFailureReason(sequence, { destination: dest }) };
}

/**
 * _handleDragMissed's toast after the flick and the magnet found nothing:
 * released over a pile whose own shape test takes the run, the reason is
 * the supermove limit (or whatever the model says). Null: no toast (nor for
 * an Ace let go over another foundation: that is no move).
 */
export function missedDropFailure(state, sequence, overPile) {
  if (overPile == null || !overPile.canAcceptCards(sequence.cards)) return null;
  if (overPile.type === PileType.foundation && sequence.sourcePile.type === PileType.foundation) return null;
  return state.getMoveFailureReason(sequence, { destination: overPile });
}

// ── Auto-complete ──────────────────────────────────────────────────────────

/** checkForAutoComplete's condition (then: start, or show the banner if the setting is off). */
export function shouldStartAutoComplete(state, isAutoCompleting) {
  return state.canAutoComplete() && !state.isGameWon && !isAutoCompleting;
}

/**
 * _nextAutoCompleteMove: the next card home — free cells first, then the
 * column tops, each to the first foundation that takes it.
 * @returns {null|{card:any, source:any, dest:any}}
 */
export function nextAutoCompleteMove(state) {
  for (const fc of state.freeCellPiles) {
    const top = fc.topCard;
    if (top == null) continue;
    for (const foundation of state.foundationPiles) {
      if (foundation.canAcceptCard(top)) return { card: top, source: fc, dest: foundation };
    }
  }
  for (const tableau of state.tableauPiles) {
    const top = tableau.topCard;
    if (top == null) continue;
    for (const foundation of state.foundationPiles) {
      if (foundation.canAcceptCard(top)) return { card: top, source: tableau, dest: foundation };
    }
  }
  return null;
}

/**
 * One step of the animated cascade (_autoCompleteStep's model work): the
 * next card home via moveCard (one undo entry per card). Null: nothing to
 * move (the scene stops auto-completing and saves). The UI stops on a win
 * or `moved` false. Timing: AUTO_COMPLETE_TIMING.
 * @returns {null|{card:any, source:any, dest:any, moved:boolean}}
 */
export function autoCompleteStep(state) {
  const next = nextAutoCompleteMove(state);
  if (next == null) return null;
  const moved = state.moveCard(next.source, next.dest);
  return { ...next, moved };
}

/**
 * The cascade's timing (game_scene_mixin.dart + LivelyMotion in the app's
 * utils/constants.dart): it starts START_DELAY_MS after checkForAutoComplete
 * (which runs after a player's move only — not after undo, redo or a Show
 * Me How move); a tap skips it (autoCompleteGame) only once SKIP_ARM_MS have
 * passed; each card flies FLIGHT_MS; the gap before the next card starts at
 * FIRST_GAP_MS and is multiplied by ACCEL per card, never below MIN_GAP_MS
 * (the gaps are scaled by the animation-speed setting). Undo/redo stop it.
 */
export const AUTO_COMPLETE_TIMING = Object.freeze({
  START_DELAY_MS: 250, SKIP_ARM_MS: 1000, FLIGHT_MS: 280, FIRST_GAP_MS: 110, ACCEL: 0.88, MIN_GAP_MS: 42,
});

// ── HUD ────────────────────────────────────────────────────────────────────

/** _maxMoveValue: "max" or "max/toEmpty"; "-" while finishing or won. */
export function maxMoveValue(state, isAutoCompleting) {
  if (isAutoCompleting || state.isGameWon) return '-';
  const max = state.getMaxMovableCards();
  const maxToEmpty = state.getMaxMovableCardsToEmpty();
  const hasEmptyCols = state.tableauPiles.some((p) => p.isEmpty);
  return hasEmptyCols && maxToEmpty !== max ? `${max}/${maxToEmpty}` : `${max}`;
}

/** The Max Move stat's light-ruby warning: only one card can go to an empty column. */
export function maxMoveWarn(state, isAutoCompleting) {
  return !isAutoCompleting && !state.isGameWon && state.getMaxMovableCardsToEmpty() <= 1;
}

// ── Hints ──────────────────────────────────────────────────────────────────

/**
 * _showHintExplanation: the toast for a hint — ARB key and the VIcon name.
 * @returns {{key:string, icon:string}}
 */
export function hintMessage(hint) {
  if (hint.isStockFlip || hint.isStockReset) return { key: 'hintFlipStock', icon: 'refresh' };
  if (hint.isGenericFreeCell) return { key: 'hintStoreInFreeCell', icon: 'cell' };
  if (hint.destinationPile.type === PileType.foundation) return { key: 'hintMoveToFoundation', icon: 'up' };
  if (hint.destinationPile.type === PileType.freeCell) return { key: 'hintStoreInFreeCell', icon: 'cell' };
  if (hint.destinationPile.isEmpty) return { key: 'hintMoveToEmptyColumn', icon: 'moves' };
  if (hint.sourcePile.type === PileType.freeCell) return { key: 'hintMoveFromFreeCell', icon: 'cell' };
  const cards = hint.sourcePile.cards;
  let startIdx = -1;
  for (let i = 0; i < cards.length; i++) if (cards[i].equals(hint.sourceCard)) { startIdx = i; break; }
  if (startIdx > 0 && !cards[startIdx - 1].isFlipped) return { key: 'hintRevealsHiddenCard', icon: 'eye' };
  return { key: 'hintBuildTableauSequence', icon: 'list' };
}

/**
 * The Hint button (_showHint). `session` holds the scene's counters and is
 * updated in place: {hintCountThisGame, bonusHintsRemaining,
 * lastHintAtMoveCount (-1 on a new game; a restart keeps it),
 * hintUsedThisGame}. `limits` = {isUnlimited, maxFreeHints}.
 * A second press with no move in between is free. Ignored on a won board.
 * @returns {{status:'won'|'limit'|'none'|'shown', hint?:any, counted?:boolean}}
 *   'limit': show the out-of-hints dialog; 'none': invalid haptic + the
 *   "No moves available" toast (noMovesAvailable); 'shown': highlight
 *   `hint`, haptic, sound, and toast hintMessage(hint).
 */
export function requestHint(state, session, limits) {
  if (state.isGameWon) return { status: 'won' };
  const isFreeRepeat = session.lastHintAtMoveCount === state.moves;
  if (!isFreeRepeat && !limits.isUnlimited) {
    const totalAllowed = limits.maxFreeHints + session.bonusHintsRemaining;
    if (session.hintCountThisGame >= totalAllowed) return { status: 'limit' };
  }
  const hint = state.getHint();
  if (hint == null) return { status: 'none' };
  if (!isFreeRepeat) session.hintCountThisGame++;
  session.lastHintAtMoveCount = state.moves;
  session.hintUsedThisGame = true;
  return { status: 'shown', hint, counted: !isFreeRepeat };
}

/** The idle hint fires this long after the last reset (_idleHintDelay). */
export const IDLE_HINT_DELAY_MS = 15000;

/**
 * _resetIdleTimer: whether to arm the idle timer (single shot,
 * IDLE_HINT_DELAY_MS). The scene resets it after the deal lands, on every
 * tap/drop, on the Hint button and after an idle hint.
 */
export function idleHintArmable(state, { isAutoCompleting, replayActive, autoHintEnabled }) {
  return !state.isGameWon && !isAutoCompleting && !replayActive && autoHintEnabled;
}

/**
 * When the idle timer fires: the FREE display-only hint (no counter, no
 * dialog, no toast when there is nothing to show), or null.
 */
export function idleHint(state, { isAutoCompleting, replayActive, autoHintEnabled, currentHint }) {
  if (state.isGameWon || currentHint != null || isAutoCompleting || replayActive || !autoHintEnabled) {
    return null;
  }
  return state.getHint();
}

/**
 * handleUndo's limit check (mixin): true → show the out-of-undos dialog
 * instead of undoing. Undo is ignored on a won board or with nothing to undo.
 */
export function undoLimitReached(session, limits) {
  if (limits.isUnlimited) return false;
  return session.undoCountThisGame >= limits.maxFreeUndos + session.bonusUndosRemaining;
}

// ── Show Me How to Win ─────────────────────────────────────────────────────

/** FreeCellSolverMove (freecell_solver.dart). */
export class FreeCellSolverMove {
  static tableau = 0;
  static freeCell = 1;
  static foundation = 2;

  constructor({ fromType, fromIndex, toType, toIndex, count, card }) {
    this.fromType = fromType;
    this.fromIndex = fromIndex;
    this.toType = toType;
    this.toIndex = toIndex;
    this.count = count;
    /** The single card, or the TOP card of a moved run. */
    this.card = card;
  }

  /** From the deal data's [ft, fi, tt, ti, n, c]. */
  static fromArray(a) {
    return new FreeCellSolverMove({ fromType: a[0], fromIndex: a[1], toType: a[2], toIndex: a[3], count: a[4], card: a[5] });
  }

  /** From the app's toMap() {ft, fi, tt, ti, n, c}. */
  static fromMap(m) {
    return new FreeCellSolverMove({ fromType: m.ft, fromIndex: m.fi, toType: m.tt, toIndex: m.ti, count: m.n, card: m.c });
  }

  toArray() { return [this.fromType, this.fromIndex, this.toType, this.toIndex, this.count, this.card]; }

  toMap() {
    return { ft: this.fromType, fi: this.fromIndex, tt: this.toType, ti: this.toIndex, n: this.count, c: this.card };
  }

  toString() {
    const src = this.fromType === 0 ? `col${this.fromIndex}` : `free(${this.card})`;
    const dst = this.toType === 0 ? `col${this.toIndex}` : this.toType === 2 ? `found${this.toIndex}` : 'free';
    return `${src}->${dst} x${this.count}`;
  }
}

const cardId = (c) => c.suit * 13 + c.rank;
const asSolverMove = (m) => (m instanceof FreeCellSolverMove ? m
  : Array.isArray(m) ? FreeCellSolverMove.fromArray(m) : FreeCellSolverMove.fromMap(m));

/**
 * _performReplayMove's first half: the source pile, the moving cards and
 * the destination for one solver move, or null on a board/line desync (the
 * replay then ends). A free-cell source is found by card id; a column's top
 * `count` cards must end with that card; a free-cell destination is the
 * first empty cell; a foundation is foundationPiles[suit].
 * @param {FreeCellSolverMove|number[]|object} move
 * @returns {null|{source:any, cards:any[], dest:any}}
 */
export function resolveSolutionMove(state, move) {
  const m = asSolverMove(move);
  let source;
  let cards;
  if (m.fromType === FreeCellSolverMove.freeCell) {
    let cell = state.freeCellPiles.find((p) => p.cards.length !== 0 && cardId(p.cards[p.cards.length - 1]) === m.card);
    if (cell === undefined) cell = state.freeCellPiles[0];
    if (cell.isEmpty || cardId(cell.cards[cell.cards.length - 1]) !== m.card) return null;
    source = cell;
    cards = [cell.cards[cell.cards.length - 1]];
  } else {
    if (m.fromIndex < 0 || m.fromIndex >= state.tableauPiles.length) return null;
    source = state.tableauPiles[m.fromIndex];
    if (source.cards.length < m.count) return null;
    cards = source.cards.slice(source.cards.length - m.count);
    if (cardId(cards[cards.length - 1]) !== m.card) return null;
  }

  let dest;
  if (m.toType === FreeCellSolverMove.foundation) {
    dest = state.foundationPiles[m.toIndex];
    // Dart would throw a RangeError here; a bad index is a desync.
    if (dest === undefined) return null;
  } else if (m.toType === FreeCellSolverMove.freeCell) {
    const empty = state.freeCellPiles.filter((p) => p.isEmpty);
    if (empty.length === 0) return null;
    dest = empty[0];
  } else {
    if (m.toIndex < 0 || m.toIndex >= state.tableauPiles.length) return null;
    dest = state.tableauPiles[m.toIndex];
  }
  return { source, cards, dest };
}

/**
 * _performReplayMove's second half (at the end of the card's flight): one
 * card → moveCard, a run → performSequenceMove. False: the replay ends.
 */
export function applySolutionStep(state, step) {
  const captured = step.cards.slice();
  if (captured.length === 1) return state.moveCard(step.source, step.dest);
  let startIndex = -1;
  const sc = step.source.cards;
  for (let i = 0; i < sc.length; i++) if (sc[i].equals(captured[0])) { startIndex = i; break; }
  const seq = new CardSequence({ cards: captured, sourcePile: step.source, startIndex });
  return state.performSequenceMove(seq, step.dest);
}

/**
 * Both halves at once (no animation).
 * @returns {{step:null|{source:any, cards:any[], dest:any}, applied:boolean}}
 */
export function performSolutionMove(state, move) {
  const step = resolveSolutionMove(state, move);
  if (step == null) return { step: null, applied: false };
  return { step, applied: applySolutionStep(state, step) };
}

/**
 * Whether Show Me How restarts the deal before playing the line: only when
 * the player has moved (history, redo or a move count).
 */
export function replayNeedsRestart(state) {
  return state.moveHistory.length !== 0 || state.redoHistory.length !== 0 || state.moves > 0;
}

/**
 * The seed Show Me How solves: the normal deal's seed, or a daily's deal
 * seed (falling back to its date seed). Timed games don't offer it.
 */
export function showMeHowSeed(state) {
  if (state.gameMode === 2) return null;
  if (state.gameMode === 1) return state.dailyDealSeed ?? state.dailyChallengeSeed;
  return state.normalGameSeed;
}

/**
 * _runSolutionReplay's timing. Before each move: endgame =
 * state.canAutoComplete() → the flight takes FAST_FLIGHT_MS (else the
 * default) and the pause after it FAST_CADENCE_MS (else CADENCE_MS); the
 * pauses and WIN_HOLD_MS are scaled by the animation-speed setting. Stop on
 * a not-applied move or a win; after a win hold WIN_HOLD_MS, restart the
 * deal and show the "watch again / play" chips. The replay never triggers
 * auto-complete.
 */
export const REPLAY_TIMING = Object.freeze({
  CADENCE_MS: 380, FAST_CADENCE_MS: 110, FAST_FLIGHT_MS: 120, WIN_HOLD_MS: 1200,
});

/**
 * Plays a whole line at once (tests, or a "skip to the end"): the scene's
 * loop without the waits. Stops on a not-applied move or a win.
 * @returns {{played:number, won:boolean}}
 */
export function runSolutionLine(state, moves) {
  let played = 0;
  for (const move of moves) {
    const { applied } = performSolutionMove(state, move);
    if (!applied) break;
    played++;
    if (state.isGameWon) break;
  }
  return { played, won: state.isGameWon };
}
