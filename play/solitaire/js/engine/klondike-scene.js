/**
 * Klondike: the game logic the app keeps in its SCENE rather than its model —
 * tap-to-move, drag-and-drop rules, the stock tap, the auto-complete cascade,
 * "Show Me How to Win" (solver line → model calls), Vegas scoring, the hint
 * highlight and counters, the idle nudge, and the per-deal bookkeeping that
 * drives statistics and the Vegas bank.
 *
 * Port of the logic (not the widgets or animation) in the Flutter app's
 * lib/game/scenes/solitaire_game_scene.dart and game_scene_mixin.dart, plus
 * starsForWin from lib/ui/widgets/win_celebration.dart. Each function names
 * the Dart member it ports. The order of model calls is the app's, so the
 * board, score and move count match the app step for step (checked by the
 * differential driver in _design/parity-solitaire, README-klondike.txt).
 *
 * Not ported (services outside this engine): DailyChallengeService,
 * TimedGameService, achievements, coins, XP, analytics, sounds, haptics.
 * Undo/hint limits: the app ships with no limit phases (AppConfig
 * .undoHintPhases is empty), so every player is unlimited; the limit checks
 * are kept for completeness with UNLIMITED as the default.
 *
 * Pure module: no DOM, no storage, no timers. The UI owns the clocks and
 * calls the tick functions.
 */
import { PileType, CardSequence } from './common.js';
import { GameMode, SolitaireGameState } from './klondike.js';
import { GameStatistics } from './klondike-stats.js';

/** Index of `card` in `list` by suit + rank (Dart's List.indexOf with PlayingCard ==). */
function indexOfCard(list, card) {
  for (let i = 0; i < list.length; i++) if (list[i].equals(card)) return i;
  return -1;
}

// ── Piles by reference ──────────────────────────────────────────────────

/**
 * A pile as plain data: {type: PileType, index} (index: foundation 0–3,
 * tableau 0–6, null for stock and waste). Lets a step be planned on one
 * state and applied to another.
 */
export function pileRef(state, pile) {
  if (pile === state.stockPile) return { type: PileType.stock, index: null };
  if (pile === state.wastePile) return { type: PileType.waste, index: null };
  let i = state.foundationPiles.indexOf(pile);
  if (i !== -1) return { type: PileType.foundation, index: i };
  i = state.tableauPiles.indexOf(pile);
  if (i !== -1) return { type: PileType.tableau, index: i };
  return null;
}

/** The pile a pileRef names on `state` (null if none). */
export function pileOf(state, ref) {
  if (!ref) return null;
  switch (ref.type) {
    case PileType.stock: return state.stockPile;
    case PileType.waste: return state.wastePile;
    case PileType.foundation: return state.foundationPiles[ref.index] ?? null;
    case PileType.tableau: return state.tableauPiles[ref.index] ?? null;
    default: return null;
  }
}

// ── Input: tap, drag, stock ─────────────────────────────────────────────

/**
 * Which cards a tap or drag can start on (CardPileWidget): every face-up
 * tableau card, the waste's top card and each foundation's top card. The
 * stock is tapped as a pile (stockTap).
 */
export function isTappable(state, pile, cardIndex) {
  const cards = pile.cards;
  if (cardIndex < 0 || cardIndex >= cards.length) return false;
  if (pile.type === PileType.tableau) return cards[cardIndex].isFlipped;
  if (pile.type === PileType.waste || pile.type === PileType.foundation) return cardIndex === cards.length - 1;
  return false;
}

/**
 * The run a drag picks up at cardIndex (CardPileWidget
 * _getCardSequenceFromIndex): on the tableau every face-up card from there
 * up; elsewhere the one card.
 */
export function dragSequence(pile, cardIndex) {
  let cards;
  if (pile.type !== PileType.tableau) {
    cards = [pile.cards[cardIndex]];
  } else {
    cards = [];
    for (let i = cardIndex; i < pile.cards.length; i++) if (pile.cards[i].isFlipped) cards.push(pile.cards[i]);
  }
  return new CardSequence({ cards, sourcePile: pile, startIndex: cardIndex });
}

/**
 * _willRevealCard: moving from moveStartIndex up will turn a face-down card
 * over (the UI's cue for the flip-in-place animation).
 */
export function willRevealCard(sourcePile, moveStartIndex) {
  if (sourcePile.type !== PileType.tableau) return false;
  if (moveStartIndex <= 0) return false;
  return !sourcePile.cards[moveStartIndex - 1].isFlipped;
}

/**
 * Tap-to-move (_handleTapWithAnimation, model part): the card's run goes to
 * getBestMoveForSequence's target via performAutoMove. A won board ignores
 * taps. `invalid` true = no destination (the app shakes the run "no" and
 * counts an invalid move for the star rating).
 * `tappedPile` (optional, the pile the tap landed on): a tap drawn before
 * the last move that finds its card in ANOTHER pile now is ignored, as the
 * app does (no double move from two taps in one frame).
 * @returns {{moved: boolean, invalid?: boolean, sequence?: CardSequence,
 *   destination?: import('./common.js').CardPile, willFlip?: boolean}}
 */
export function tapCard(state, card, tappedPile = null) {
  if (state.isGameWon) return { moved: false };
  const sequence = state.findCardSequence(card);
  if (sequence == null) return { moved: false };
  if (tappedPile != null && sequence.sourcePile !== tappedPile) return { moved: false };
  const destination = state.getBestMoveForSequence(sequence);
  if (destination == null) return { moved: false, invalid: true, sequence };
  const sourcePile = sequence.sourcePile;
  const moveStartIndex = indexOfCard(sourcePile.cards, sequence.cards[0]);
  const willFlip = willRevealCard(sourcePile, moveStartIndex);
  const moved = state.performAutoMove(card);
  return { moved, sequence, destination, willFlip };
}

/** The tap target without moving (getBestMoveForSequence of the tapped run), or null. */
export function tapTarget(state, card) {
  const sequence = state.findCardSequence(card);
  if (sequence == null) return null;
  const destination = state.getBestMoveForSequence(sequence);
  return destination == null ? null : { sequence, destination };
}

/**
 * _canDropSequence: whether the gold glow / a drop / the magnet accepts the
 * dragged run on `destination` (only foundations and tableau columns).
 */
export function canDropSequence(sequence, destination) {
  const cards = sequence.cards;
  if (cards.length === 0 || !cards.every((c) => c.isFlipped)) return false;
  if (sequence.sourcePile.topCard !== cards[cards.length - 1]) return false;
  switch (destination.type) {
    case PileType.foundation:
      // a card already home doesn't move to another foundation
      return sequence.sourcePile.type !== PileType.foundation && destination.canAcceptCards(cards);
    case PileType.tableau:
      return destination.canAcceptCards(cards);
    default:
      return false;
  }
}

/**
 * A drop (_handleCardSequenceDrop, model part): one card → performDragMove,
 * a run → performSequenceMove. A won board ignores drops.
 * @returns {{moved: boolean, willFlip?: boolean}}
 */
export function dropSequence(state, sequence, destinationPile) {
  if (state.isGameWon) return { moved: false };
  const cards = sequence.cards;
  const sourcePile = sequence.sourcePile;
  const moveStartIndex = indexOfCard(sourcePile.cards, cards[0]);
  const willFlip = willRevealCard(sourcePile, moveStartIndex);
  const moved = cards.length === 1
    ? state.performDragMove(cards[0], destinationPile)
    : state.performSequenceMove(sequence, destinationPile);
  return { moved, willFlip };
}

/**
 * The stock tap (_flipStockCardWithAnimation / _recycleWaste, model part).
 * `cards` (a draw) are the drawn cards in draw order: the stock's top card
 * first, which in Draw 3 ends at the BOTTOM of the three on the waste.
 * ok false on a recycle = stock and waste both empty (the app plays a tick).
 * @returns {{op: 'draw'|'recycle', ok: boolean, cards?: import('./common.js').PlayingCard[]}}
 */
export function stockTap(state) {
  if (state.stockPile.isEmpty) return { op: 'recycle', ok: state.flipStockCard() };
  const stock = state.stockPile.cards;
  const n = Math.min(Math.max(state.drawMode, 1), stock.length);
  const drawn = [];
  for (let i = 1; i <= n; i++) drawn.push(stock[stock.length - i]);
  return { op: 'draw', ok: state.flipStockCard(), cards: drawn };
}

// ── Auto-complete ───────────────────────────────────────────────────────

/** maxAutoCompleteSteps (the mixin's safety bound). */
export const MAX_AUTO_COMPLETE_STEPS = 300;
/** checkForAutoComplete: the cascade starts this long after the trigger. */
export const AUTO_COMPLETE_START_DELAY_MS = 250;
/** _armAutoCompleteSkip: taps skip the cascade only after this grace. */
export const AUTO_COMPLETE_SKIP_ARM_MS = 1000;

/**
 * checkForAutoComplete: call after every move. True = start the cascade (if
 * the Auto-Complete setting is on; otherwise show the tappable banner).
 */
export function shouldStartAutoComplete(state, isAutoCompleting) {
  return state.canAutoComplete() && !state.isGameWon && !isAutoCompleting;
}

/**
 * The next card of the cascade (autoCompleteGameAnimated): the LOWEST-ranked
 * face-up top card (waste first, then columns 0–6; ties keep the earlier
 * pile) that a foundation takes, to the first foundation that takes it.
 * @returns {{card, sourcePile, destPile}|null}
 */
export function nextAutoCompleteMove(state) {
  let cardToMove = null;
  let sourcePile = null;
  let destPile = null;
  const sources = [state.wastePile, ...state.tableauPiles];
  for (const pile of sources) {
    const top = pile.topCard;
    if (top == null || !top.isFlipped) continue;
    if (cardToMove != null && top.rank >= cardToMove.rank) continue;
    for (const foundation of state.foundationPiles) {
      if (foundation.canAcceptCard(top)) {
        cardToMove = top;
        sourcePile = pile;
        destPile = foundation;
        break;
      }
    }
  }
  return cardToMove == null ? null : { card: cardToMove, sourcePile, destPile };
}

/**
 * One card of the cascade: moveCard of nextAutoCompleteMove. `done` = stop
 * the cascade (won, nothing to move, or no longer auto-completable).
 * `note` = the foundation ladder note the app plays (rank * 6 ~/ 13).
 */
export function autoCompleteStep(state) {
  if (state.isGameWon) return { moved: false, done: true };
  const next = nextAutoCompleteMove(state);
  if (next == null) return { moved: false, done: true };
  const moved = state.moveCard(next.sourcePile, next.destPile);
  if (!moved) return { moved: false, done: true };
  const won = state.isGameWon;
  return {
    moved: true,
    card: next.card,
    sourcePile: next.sourcePile,
    destPile: next.destPile,
    won,
    done: won || !state.canAutoComplete(),
    note: Math.trunc((next.card.rank * 6) / 13),
  };
}

/** skipAutoComplete (after the 1 s grace): the model's instant finish. */
export function skipAutoComplete(state) {
  state.autoCompleteGame();
  return state.isGameWon;
}

// ── Hints and the idle nudge ────────────────────────────────────────────

/**
 * _hintCards: the cards that pulse — the hint's run plus the destination's
 * top card (so the pulse also says WHERE), except for stock hints and empty
 * destinations.
 */
export function hintHighlightCards(hint) {
  if (hint == null) return [];
  if (hint.isStockFlip || hint.isStockReset) return hint.cards;
  const destTop = hint.destinationPile.topCard;
  if (destTop == null) return hint.cards;
  if (hint.cards.some((c) => c === destTop)) return hint.cards;
  return [...hint.cards, destTop];
}

/**
 * The idle nudge timer (game_scene_mixin startIdleNudgeWatch): call tick()
 * every TICK_MS while a game is playable. Returns true when the free nudge
 * should show (then call idleNudgeHint). Progress = a change in the move
 * count; after 4 quiet ticks (~8 s) it nudges, at most 3 times per stall.
 */
export class IdleNudgeWatch {
  static TICK_MS = 2000;
  static TICKS_BEFORE_NUDGE = 4;
  static MAX_NUDGES = 3;

  constructor() {
    this._idleLastMoves = -1;
    this._idleTicks = 0;
    this._idleNudgesShown = 0;
  }

  /** @param {{moves: number, isGameWon: boolean, autoHintEnabled?: boolean}} o */
  tick({ moves, isGameWon, autoHintEnabled = true }) {
    if (!autoHintEnabled) return false;
    if (moves !== this._idleLastMoves) {
      this._idleLastMoves = moves;
      this._idleTicks = 0;
      this._idleNudgesShown = 0;
      return false;
    }
    if (isGameWon) return false;
    this._idleTicks++;
    if (this._idleTicks >= IdleNudgeWatch.TICKS_BEFORE_NUDGE &&
        this._idleNudgesShown < IdleNudgeWatch.MAX_NUDGES) {
      this._idleTicks = 0;
      this._idleNudgesShown++;
      return true;
    }
    return false;
  }
}

/**
 * showIdleNudge: the hint to pulse for free (spends nothing), or null when
 * a card is moving, the game is won, a Show Me How replay is on, or a hint
 * is already showing.
 */
export function idleNudgeHint(state, { isMovingCard = false, solutionReplayActive = false, currentHint = null } = {}) {
  if (isMovingCard) return null;
  if (state.isGameWon) return null;
  if (solutionReplayActive) return null;
  if (currentHint != null) return null;
  return state.getHint();
}

// ── Vegas scoring (display only) ────────────────────────────────────────

/** GameSettings.klondikeScoringMode. */
export const ScoringMode = Object.freeze({ standard: 0, vegas: 1, vegasCumulative: 2 });

/** _vegasDelta: -$52 buy-in + $5 per card on the foundations (derived, never stored). */
export function vegasDelta(state) {
  let n = 0;
  for (const p of state.foundationPiles) n += p.cards.length;
  return -52 + 5 * n;
}

/** "$8", "-$42" (sign before the dollar sign). */
export function formatMoney(money) {
  return money < 0 ? `-$${-money}` : `$${money}`;
}

/**
 * _scoreDisplayValue: the score text for the HUD and the Victory panel.
 * Standard (and every daily/timed game) shows state.score; Vegas the deal's
 * delta; Vegas Cumulative bank + live delta (bank alone once settled).
 */
export function scoreDisplayValue(state, { scoringMode = ScoringMode.standard, vegasBank = 0, vegasSettled = false,
  isDailyChallenge = false, isTimedGame = false } = {}) {
  if (isDailyChallenge || isTimedGame || scoringMode === ScoringMode.standard) return `${state.score}`;
  const money = scoringMode === ScoringMode.vegasCumulative
    ? vegasBank + (vegasSettled ? 0 : vegasDelta(state))
    : vegasDelta(state);
  return formatMoney(money);
}

// ── Show Me How to Win ──────────────────────────────────────────────────

/** KlondikeSolverMove.toMap() key order: one line move = [type, card, fromCol, toCol, count, foundation]. */
export const SOLVER_MOVE_KEYS = Object.freeze(['type', 'card', 'fromCol', 'toCol', 'count', 'foundation']);

/** KlondikeSolverMove.typeByIndex. */
export const SolverMoveType = Object.freeze({
  talonToFoundation: 0,
  talonToTableau: 1,
  tableauToFoundation: 2,
  tableauToTableau: 3,
});

/** A line move (int array in SOLVER_MOVE_KEYS order; -1 = unused) as an object. */
export function solverMoveFromArray(a) {
  return { type: a[0], card: a[1], fromCol: a[2], toCol: a[3], count: a[4], foundation: a[5] };
}

/**
 * The Play menu's "Show Me How to Win" row for a normal game (_showPlayMenu):
 * not daily, not timed, Draw 1, and the deal's seed known (the scene's
 * _currentDealSeed = state.normalGameSeed, kept through restart and
 * resume). Dailies have their own paid row in the app (not on the web).
 */
export function canShowMeHow(state) {
  return state.gameMode === GameMode.normal && state.drawMode === 1 && state.normalGameSeed != null;
}

/**
 * _beginSolutionReplay: the line is played from the exact deal, so a board
 * that has been touched (history, redo stack or a move count) is restarted
 * first — through KlondikeSession.restart, which records the abandoned
 * attempt like the app.
 */
export function solutionNeedsRestart(state) {
  return state.moveHistory.length !== 0 || state.redoHistory.length !== 0 || state.moves > 0;
}

/** _allTableauCardsFaceUp: the replay fast-forwards from here (110 ms cadence). */
export function allTableauCardsFaceUp(state) {
  return state.tableauPiles.every((p) => p.cards.every((c) => c.isFlipped));
}

/** The replay's timing (scaled by the animation-speed setting in the app). */
export const REPLAY_TIMING = Object.freeze({
  normalCadenceMs: 450,
  fastCadenceMs: 110,
  fastMoveMs: 120,
  flipPauseMs: 120,
  wonHoldMs: 1200,
});

/** _surfaceTalonCard's loop bound. */
const SURFACE_MAX_FLIPS = 110;

/**
 * _performReplayStockFlip (model part): a recycle when the stock is empty,
 * else one draw (replays are Draw 1 in the app).
 */
function replayStockFlip(state, onStep) {
  if (state.stockPile.isEmpty) {
    if (state.flipStockCard()) onStep({ op: 'recycle' });
    return;
  }
  const cardToFlip = state.stockPile.topCard;
  if (cardToFlip == null) return;
  state.flipStockCard();
  onStep({ op: 'draw', card: cardToFlip });
}

/**
 * _surfaceTalonCard: draw (recycling when the stock runs out) until cardId
 * is the waste's top card. False if it never surfaces (board desync).
 */
function surfaceTalonCard(state, cardId, onStep) {
  for (let i = 0; i < SURFACE_MAX_FLIPS; i++) {
    const top = state.wastePile.topCard;
    if (top != null && top.id === cardId) return true;
    if (state.stockPile.isEmpty && state.wastePile.isEmpty) return false;
    replayStockFlip(state, onStep);
  }
  return false;
}

/**
 * _performReplayPileMove (model part): the top `count` cards via the
 * model's moveCard (count <= 1) or moveCards — so a replayed run of two or
 * more scores like moveCards (nothing), exactly as in the app.
 */
function replayPileMove(state, fromPile, toPile, count, onStep) {
  if (fromPile == null || toPile == null) return false;
  let cards;
  if (count <= 1) {
    const top = fromPile.topCard;
    if (top == null) return false;
    cards = [top];
  } else {
    const visible = fromPile.visibleCards;
    if (visible.length < count) return false;
    cards = visible.slice(visible.length - count);
  }
  const moveStartIndex = indexOfCard(fromPile.cards, cards[0]);
  const willFlip = willRevealCard(fromPile, moveStartIndex);
  const from = pileRef(state, fromPile);
  const to = pileRef(state, toPile);
  const moved = count <= 1 ? state.moveCard(fromPile, toPile) : state.moveCards(fromPile, toPile, count);
  if (moved) onStep({ op: 'move', from, to, count, cards, willFlip });
  return moved;
}

/**
 * _performSolutionMove: one solver move as the app's primitive model calls,
 * in the app's order — draws/recycles to surface a talon card, then the
 * play. onStep(step) runs after each primitive commits, so the UI can
 * animate them one by one:
 *   {op:'draw', card} | {op:'recycle'} |
 *   {op:'move', from: pileRef, to: pileRef, count, cards, willFlip}
 * Returns false if the move could not be applied (the replay then stops).
 * @param {SolitaireGameState} state
 * @param {{type:number, card:number, fromCol:number, toCol:number, count:number, foundation:number}|number[]} move
 * @param {(step: object) => void} [onStep]
 */
export function performSolutionMove(state, move, onStep = () => {}) {
  const m = Array.isArray(move) ? solverMoveFromArray(move) : move;
  switch (m.type) {
    case SolverMoveType.talonToFoundation:
      if (!surfaceTalonCard(state, m.card, onStep)) return false;
      return replayPileMove(state, state.wastePile, state.foundationPiles[m.foundation], 1, onStep);
    case SolverMoveType.talonToTableau:
      if (!surfaceTalonCard(state, m.card, onStep)) return false;
      return replayPileMove(state, state.wastePile, state.tableauPiles[m.toCol], 1, onStep);
    case SolverMoveType.tableauToFoundation:
      return replayPileMove(state, state.tableauPiles[m.fromCol], state.foundationPiles[m.foundation], 1, onStep);
    case SolverMoveType.tableauToTableau:
      return replayPileMove(state, state.tableauPiles[m.fromCol], state.tableauPiles[m.toCol], m.count, onStep);
    default:
      return false;
  }
}

/**
 * The steps performSolutionMove would take, worked out on a copy (the
 * state is not changed). Apply them one at a time with applySolutionStep.
 * @returns {{ok: boolean, steps: object[]}} steps without card objects
 */
export function planSolutionMove(state, move) {
  const copy = SolitaireGameState.fromJSON(JSON.parse(JSON.stringify(state.toJSON())), state.gameMode);
  const steps = [];
  const ok = performSolutionMove(copy, move, (s) => {
    const { cards, card, ...rest } = s;
    steps.push(rest);
  });
  return { ok, steps };
}

/** Applies one planned step to the live state; false if the model refused it. */
export function applySolutionStep(state, step) {
  switch (step.op) {
    case 'draw':
    case 'recycle':
      return state.flipStockCard();
    case 'move': {
      const from = pileOf(state, step.from);
      const to = pileOf(state, step.to);
      if (from == null || to == null) return false;
      return step.count <= 1 ? state.moveCard(from, to) : state.moveCards(from, to, step.count);
    }
    default:
      return false;
  }
}

/**
 * _runSolutionReplay's loop without the waits: plays the line until a move
 * fails or the game is won. Call after KlondikeSession.beginSolutionReplay.
 * @returns {boolean} won
 */
export function replaySolutionLine(state, moves, onStep = () => {}) {
  for (const move of moves) {
    const applied = performSolutionMove(state, move, onStep);
    if (!applied || state.isGameWon) break;
  }
  return state.isGameWon;
}

// ── Stars ───────────────────────────────────────────────────────────────

/** starsForWin (win_celebration.dart): 1 + no invalid taps + no hint/undo. */
export function starsForWin({ undoUsed, hintUsed, invalidMoveCount }) {
  let stars = 1;
  if (invalidMoveCount === 0) stars++;
  if (!hintUsed && !undoUsed) stars++;
  return stars;
}

// ── Resuming a save ─────────────────────────────────────────────────────

/**
 * Whether a stored save (parsed JSON) is the game to resume when the table
 * opens (_initializeGame + SolitaireGameState.hasSavedGame):
 *  - daily: only today's (its dailyChallengeSeed must be todaySeed — for a
 *    past-day replay, that day's seed); otherwise discard it and deal fresh;
 *  - timed: not once it ran out, and not when the player picked a different
 *    length (requestedDurationSeconds);
 *  - normal: always.
 */
export function isResumableSave(save, mode, { todaySeed = null, requestedDurationSeconds = null } = {}) {
  if (save == null || typeof save !== 'object') return false;
  if (mode === GameMode.dailyChallenge) return todaySeed == null || save.dailyChallengeSeed === todaySeed;
  if (mode === GameMode.timed) {
    if (save.isTimedGameExpired === true) return false;
    return !(requestedDurationSeconds != null && save.timedGameDurationSeconds != null &&
      save.timedGameDurationSeconds !== requestedDurationSeconds);
  }
  return true;
}

// ── Per-deal bookkeeping ────────────────────────────────────────────────

/** UserLimits.unlimited (the app's current state for every player). */
export const UNLIMITED = Object.freeze({
  isUnlimited: true, maxFreeUndos: -1, maxFreeHints: -1, bonusUndosPerAd: 0, bonusHintsPerAd: 0,
});

/** AppConfig.abandonConfirmMoves: New Game / Restart ask first from this many moves. */
export const ABANDON_CONFIRM_MOVES = 15;

/** confirmAbandonIfInvested: true = ask before New Game / Restart. */
export function shouldConfirmAbandon(state) {
  if (ABANDON_CONFIRM_MOVES <= 0) return false;
  if (state.isGameWon) return false;
  return state.moves >= ABANDON_CONFIRM_MOVES;
}

/**
 * The scene's per-deal state and the order in which it records statistics
 * and settles the Vegas bank (solitaire_game_scene.dart _initializeGame,
 * _newGame, _restartGame, _recordGameWin, _settleVegasBank, _saveGame,
 * _showHint; game_scene_mixin.dart handleUndo/handleRedo, the countdown).
 * One session per open table; the UI persists `stats` and `vegasBank`.
 *
 * Call order the UI follows:
 *  - fresh deal on opening a table → state.newGame…() then startFreshDeal(state)
 *  - resumed save → resumeSave(state)
 *  - New Game → abandonForNewGame(state), deal, newGameDealt(state)
 *  - Restart → restart(state)  (it calls state.restartGame itself)
 *  - after any move/undo/redo/auto-complete that leaves state.isGameWon → recordWin(state)
 *  - before saving → saveData(state) (null = clear the save: the game is won)
 */
export class KlondikeSession {
  /**
   * @param {{mode?: string, isPastDailyChallenge?: boolean, stats?: GameStatistics,
   *   scoringMode?: number, vegasBank?: number, limits?: object}} [o]
   */
  constructor({ mode = GameMode.normal, isPastDailyChallenge = false, stats = new GameStatistics(),
    scoringMode = ScoringMode.standard, vegasBank = 0, limits = UNLIMITED } = {}) {
    this.mode = mode;
    this.isPastDailyChallenge = isPastDailyChallenge;
    this.stats = stats;
    this.scoringMode = scoringMode;
    /** Vegas Cumulative bank (persist it). */
    this.vegasBank = vegasBank;
    this.vegasSettled = false;
    this.limits = limits;
    this.gameStartRecorded = false;
    this.gameEndRecorded = false;
    this.undoUsedThisGame = false;
    this.hintUsedThisGame = false;
    this.undoCountThisGame = 0;
    this.bonusUndosRemaining = 0;
    this.hintCountThisGame = 0;
    this.bonusHintsRemaining = 0;
    this.invalidMoveCountThisGame = 0;
    this.lastHintAtMoveCount = -1;
    /** True while Show Me How plays (wins are not recorded). */
    this.solutionReplayActive = false;
    /** Timed games: the countdown (the UI ticks it once a second). */
    this.timedGameRemaining = 0;
    this.timedGameExpired = false;
  }

  get isDailyChallenge() { return this.mode === GameMode.dailyChallenge; }
  get isTimedGame() { return this.mode === GameMode.timed; }

  _resetCounters() {
    this.undoUsedThisGame = false;
    this.hintUsedThisGame = false;
    this.invalidMoveCountThisGame = 0;
    this.undoCountThisGame = 0;
    this.bonusUndosRemaining = 0;
    this.hintCountThisGame = 0;
    this.bonusHintsRemaining = 0;
  }

  /** _settleVegasBank: a NORMAL deal's outcome is final; Cumulative banks the delta once. */
  _settleVegasBank(state) {
    if (this.isDailyChallenge || this.isTimedGame || this.vegasSettled) return;
    this.vegasSettled = true;
    if (this.scoringMode === ScoringMode.vegasCumulative) this.vegasBank += vegasDelta(state);
  }

  /** The score text (_scoreDisplayValue). */
  scoreDisplay(state) {
    return scoreDisplayValue(state, {
      scoringMode: this.scoringMode,
      vegasBank: this.vegasBank,
      vegasSettled: this.vegasSettled,
      isDailyChallenge: this.isDailyChallenge,
      isTimedGame: this.isTimedGame,
    });
  }

  /** _initializeGame, fresh-deal branch (after state.newGame / newDailyChallenge / newTimedGame). */
  startFreshDeal(state) {
    this.stats.recordGameStarted();
    this.gameStartRecorded = true;
    if (this.isTimedGame) this.timedGameRemaining = state.timedGameDurationSeconds ?? 0;
  }

  /** _initializeGame, resumed-save branch (after loadFromJSON). */
  resumeSave(state) {
    this.gameStartRecorded = true;
    if (this.isTimedGame) this.timedGameRemaining = state.timedGameRemainingSeconds ?? 0;
    this.undoCountThisGame = state.undoCountThisGame;
    this.bonusUndosRemaining = state.bonusUndosRemaining;
    this.hintCountThisGame = state.hintCountThisGame;
    this.undoUsedThisGame = state.undoCountThisGame > 0;
    this.hintUsedThisGame = state.hintCountThisGame > 0;
    this.bonusHintsRemaining = state.bonusHintsRemaining;
    if (state.isGameWon) {
      this.gameEndRecorded = true;
      // The session that won it already settled its Vegas delta.
      if (!this.isDailyChallenge && !this.isTimedGame) this.vegasSettled = true;
    }
  }

  /**
   * _newGame, before the deal: an unfinished started deal is recorded as a
   * loss and its Vegas delta settled. Daily challenges have no New Game.
   * @returns {boolean} whether a loss was recorded
   */
  abandonForNewGame(state) {
    if (this.isDailyChallenge) return false;
    if (this.gameStartRecorded && !this.gameEndRecorded && !state.isGameWon) {
      this.stats.recordGameLost({
        timeSeconds: state.gameDuration,
        moves: state.moves,
        engagementOnly: this.isDailyChallenge || this.isTimedGame,
      });
      this._settleVegasBank(state);
      this.gameEndRecorded = true;
      return true;
    }
    return false;
  }

  /** _newGame, after the deal (state.newGame / newTimedGame): fresh counters, a recorded start. */
  newGameDealt(state) {
    this.gameStartRecorded = false;
    this.gameEndRecorded = false;
    if (!this.isTimedGame) this.vegasSettled = false;
    this._resetCounters();
    this.lastHintAtMoveCount = -1;
    if (this.isTimedGame) {
      this.timedGameExpired = false;
      this.timedGameRemaining = state.timedGameDurationSeconds ?? 0;
    }
    this.stats.recordGameStarted();
    this.gameStartRecorded = true;
  }

  /**
   * _dealTimedAgain (Time's Up → Try Again, and a won timed game's Play
   * Again), after state.newTimedGame: a new clock and a recorded start. No
   * loss is recorded here (the expiry already did) and, as in the app, the
   * undo/hint counters are not reset.
   */
  timedTryAgainDealt(state) {
    this.timedGameExpired = false;
    this.timedGameRemaining = state.timedGameDurationSeconds ?? 0;
    this.gameEndRecorded = false;
    this.stats.recordGameStarted();
    this.gameStartRecorded = true;
  }

  /**
   * _playTodaysChallenge (a won daily's "Today's Challenge" when a new day
   * has started), after state.newDailyChallenge: a recorded start; the
   * counters are not reset (as in the app).
   */
  todaysChallengeDealt(state) {
    this.gameEndRecorded = false;
    this.stats.recordGameStarted();
    this.gameStartRecorded = true;
  }

  /**
   * _restartGame: records the abandoned attempt (unless won/ended), restarts
   * the model to the deal, resets the per-game counters (not the hint
   * repeat marker, as in the app), and records a new start for daily/timed
   * games only. Returns the model's restartGame() result.
   */
  restart(state, { defaultDurationSeconds = 0 } = {}) {
    if (this.gameStartRecorded && !this.gameEndRecorded && !state.isGameWon) {
      this.stats.recordGameLost({
        timeSeconds: state.gameDuration,
        moves: state.moves,
        engagementOnly: this.isDailyChallenge || this.isTimedGame,
      });
      this._settleVegasBank(state);
      this.gameEndRecorded = true;
    }
    const ok = state.restartGame();
    this.gameEndRecorded = false;
    this.vegasSettled = false;
    this._resetCounters();
    if (this.isTimedGame) {
      this.timedGameExpired = false;
      this.timedGameRemaining = state.timedGameDurationSeconds ?? defaultDurationSeconds;
    }
    if (this.isDailyChallenge) this.stats.recordGameStarted();
    if (this.isTimedGame) {
      this.stats.recordGameStarted();
      this.gameStartRecorded = true;
    }
    return ok;
  }

  /**
   * _recordGameWin: once per won deal. During Show Me How nothing is
   * recorded (only the end latch). Returns null when nothing was recorded,
   * else the Victory panel's facts.
   * @returns {null|{replay?: boolean, newBestTime?: boolean, newBestScore?: boolean, stars?: number}}
   */
  recordWin(state) {
    if (this.solutionReplayActive) {
      if (this.gameEndRecorded) return null;
      this.gameEndRecorded = true;
      return { replay: true };
    }
    if (this.gameEndRecorded || !this.gameStartRecorded) return null;
    this.gameEndRecorded = true;
    this._settleVegasBank(state);
    const stars = starsForWin({
      undoUsed: this.undoUsedThisGame,
      hintUsed: this.hintUsedThisGame,
      invalidMoveCount: this.invalidMoveCountThisGame,
    });
    const elapsedSec = state.gameDuration;
    const newBestTime = !this.isDailyChallenge && !this.isTimedGame && elapsedSec > 0 &&
      (this.stats.bestTimeSeconds === 0 || elapsedSec < this.stats.bestTimeSeconds);
    const newBestScore = !this.isDailyChallenge && !this.isTimedGame && state.score > 0 &&
      state.score > this.stats.bestScore;
    this.stats.recordGameWon({
      timeSeconds: elapsedSec,
      score: state.score,
      moves: state.moves,
      engagementOnly: this.isDailyChallenge || this.isTimedGame,
    });
    return { newBestTime, newBestScore, stars };
  }

  /** A tap (tapCard) that also counts invalid taps for the stars. */
  tap(state, card, tappedPile = null) {
    const r = tapCard(state, card, tappedPile);
    if (r.invalid) this.invalidMoveCountThisGame++;
    return r;
  }

  /** handleUndo: not on a won board; counts the undo. */
  undo(state) {
    if (state.isGameWon) return false;
    if (!state.canUndo) return false;
    if (!this.limits.isUnlimited) {
      const totalAllowed = this.limits.maxFreeUndos + this.bonusUndosRemaining;
      if (this.undoCountThisGame >= totalAllowed) return false;
    }
    const undone = state.undo();
    if (undone) {
      this.undoCountThisGame++;
      this.undoUsedThisGame = true;
    }
    return undone;
  }

  /** handleRedo: not on a won board. A redo that wins needs recordWin. */
  redo(state) {
    if (state.isGameWon) return false;
    if (!state.canRedo) return false;
    return state.redo();
  }

  /**
   * _showHint: the hint to pulse (null = "No moves available"). Asking
   * again with no move in between is a free repeat.
   * @returns {{hint: import('./klondike.js').Hint|null, limitReached?: boolean}}
   */
  requestHint(state) {
    if (state.isGameWon) return { hint: null };
    const isFreeRepeat = this.lastHintAtMoveCount === state.moves;
    if (!isFreeRepeat && !this.limits.isUnlimited) {
      const totalAllowed = this.limits.maxFreeHints + this.bonusHintsRemaining;
      if (this.hintCountThisGame >= totalAllowed) return { hint: null, limitReached: true };
    }
    const hint = state.getHint();
    if (hint != null) {
      if (!isFreeRepeat) this.hintCountThisGame++;
      this.lastHintAtMoveCount = state.moves;
      this.hintUsedThisGame = true;
    }
    return { hint };
  }

  /**
   * _saveGame: copies the counters into the state and returns the save JSON,
   * or null when the game is won (the app clears the save then).
   */
  saveData(state) {
    if (state.isGameWon) return null;
    this.syncCountersToState(state);
    return state.toJSON();
  }

  /** _saveGame's sync: the undo/hint counters live in the scene and are saved on the state. */
  syncCountersToState(state) {
    state.undoCountThisGame = this.undoCountThisGame;
    state.bonusUndosRemaining = this.bonusUndosRemaining;
    state.hintCountThisGame = this.hintCountThisGame;
    state.bonusHintsRemaining = this.bonusHintsRemaining;
  }

  /**
   * One second of the countdown (startCountdownTimer). On expiry the loss is
   * recorded once (engagement only) and the UI clears the save.
   * @returns {{remaining: number, warning: boolean, expired: boolean, stopped?: boolean}}
   */
  countdownTick(state) {
    if (state.isGameWon || this.timedGameExpired) {
      return { remaining: this.timedGameRemaining, warning: false, expired: false, stopped: true };
    }
    let warning = false;
    if (this.timedGameRemaining > 0) {
      this.timedGameRemaining--;
      state.timedGameRemainingSeconds = this.timedGameRemaining;
      warning = this.timedGameRemaining <= 30 && this.timedGameRemaining > 0;
    }
    if (this.timedGameRemaining <= 0 && !this.timedGameExpired) {
      this.timedGameRemaining = 0;
      this.timedGameExpired = true;
      state.isTimedGameExpired = true;
      if (this.gameStartRecorded && !this.gameEndRecorded) {
        this.stats.recordGameLost({ timeSeconds: state.gameDuration, moves: state.moves, engagementOnly: true });
        this.gameEndRecorded = true;
      }
      return { remaining: 0, warning: false, expired: true };
    }
    return { remaining: this.timedGameRemaining, warning, expired: false };
  }

  /**
   * _beginSolutionReplay's board step: marks the replay active and restarts
   * a touched board (recording the abandoned attempt). Then play the line
   * with replaySolutionLine; when it wins call recordWin (records nothing)
   * and handBackAfterReplay.
   */
  beginSolutionReplay(state) {
    this.solutionReplayActive = true;
    if (solutionNeedsRestart(state)) this.restart(state);
  }

  /**
   * _runSolutionReplay's end: after a won replay the deal is restarted and
   * handed back (records nothing: the replay already latched the end), then
   * the replay is off. A stopped replay just turns it off.
   */
  endSolutionReplay(state) {
    if (state.isGameWon) this.restart(state);
    this.solutionReplayActive = false;
  }
}

// ── Move-failure reasons (web only) ─────────────────────────────────────

/**
 * NOT in the app's Klondike: its model only returns true/false and its
 * scene shows no reason (a refused move shakes / returns with the invalid
 * sound). This read-only helper names the refusal with the shared
 * MoveFailureType keys (move_failure.dart), modelled on FreeCell's
 * getMoveFailureReason, for diagnostics. It never changes an outcome; to
 * match the app, do not show it to players.
 * @returns {string|null} a MoveFailureType key, or null if the move is legal
 */
export function moveFailureReason(state, sequence, destination = null) {
  const cards = sequence.cards;
  if (cards.length === 0) return 'emptySelection';
  if (cards.length > 1) {
    for (let i = 0; i < cards.length - 1; i++) {
      if (cards[i].isRed === cards[i + 1].isRed || cards[i].value !== cards[i + 1].value + 1) return 'invalidSequence';
    }
  }
  if (destination != null) {
    if (destination.type === PileType.foundation) {
      if (cards.length > 1) return 'foundationSingleOnly';
      if (sequence.sourcePile.type === PileType.foundation) return 'noValidDestination';
      if (destination.isEmpty && cards[0].rank !== 0) return 'foundationNeedsAce';
      if (destination.isNotEmpty) {
        if (cards[0].suit !== destination.topCard.suit) return 'foundationWrongSuit';
        if (cards[0].value !== destination.topCard.value + 1) return 'foundationWrongRank';
      }
      return null;
    }
    if (destination.type === PileType.tableau) {
      return destination.canAcceptCards(cards) ? null : 'cannotPlaceOnCard';
    }
    return 'cannotPlaceOnCard';
  }
  return state.getBestMoveForSequence(sequence) == null ? 'noValidDestination' : null;
}
