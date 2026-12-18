/**
 * The game logic of the app's Spider screen: what a tap, a drag, a stock
 * tap, undo/redo, a hint, auto-complete and "Show Me How to Win" do to the
 * model, in the app's order — without the widgets, flights and sounds.
 *
 * Port of lib/game/scenes/spider_game_scene.dart (plus the parts of
 * game_scene_mixin.dart Spider uses). Only logic is ported; every function
 * names the scene method it comes from.
 *
 * The app commits a move first and flies it after; a finished K→A run is
 * swept when the move LANDS. These functions apply the whole action at once
 * (the app's no-animation path) and return the primitive steps they applied,
 * in order, so the UI can fly each one from the step data:
 *
 *   {type:'move', from, to, cards, revealed}
 *       a run left column `from` for column `to` (cards bottom first);
 *       `revealed` is the card it turned face up, or null
 *   {type:'run', from, foundation, cards, revealed, won}
 *       a finished K→A run (13 cards, King first) went to foundation slot
 *       `foundation`; `won` = that was the 8th
 *   {type:'deal', cards}
 *       one stock row: cards[i] landed face up on column i
 *
 * The primitives (commitMove, sweepColumn, sweepAllColumns, dealRow) are
 * exported too, for a UI that commits a move, flies it, and sweeps on
 * landing exactly like the app.
 *
 * Guards that belong to the screen and stay with the UI: the board takes no
 * input while Show Me How plays or is paused, while auto-complete runs (taps
 * and the stock), or while a stock row is still being dealt (the stock).
 * Pure module: no DOM, no storage, no timers.
 */
import { CardSequence } from './common.js';
import { SpiderSuitCount } from './spider.js';

// ── Small helpers ────────────────────────────────────────────────────────

/** Column index of a tableau pile (identity), or -1. */
export const columnOf = (state, pile) => state.tableauPiles.indexOf(pile);

/**
 * _willRevealCard: removing `count` cards from `pile` uncovers a face-down
 * card. Read BEFORE the move.
 */
export function willRevealCard(pile, count) {
  const remaining = pile.cards.length - count;
  if (remaining <= 0) return false;
  return !pile.cards[remaining - 1].isFlipped;
}

// ── Primitives ───────────────────────────────────────────────────────────

/**
 * _commitMove: commits `sequence` onto column `destCol`. Only the run that
 * is really on top of its column may move (checked card by card, by
 * identity); one card goes through moveCard, a run through
 * performSequenceMove. Does NOT sweep (the app sweeps when it lands).
 * @returns {object|null} a 'move' step, or null when the rules refuse it
 */
export function commitMove(state, sequence, destCol) {
  const source = sequence.sourcePile;
  const dest = state.tableauPiles[destCol];
  if (!dest) return null;
  const cards = sequence.cards.slice();
  const n = cards.length;
  if (n === 0 || source.cards.length < n) return null;
  const startIdx = source.cards.length - n;
  for (let i = 0; i < n; i++) {
    if (source.cards[startIdx + i] !== cards[i]) return null;
  }
  const willReveal = willRevealCard(source, n);
  const moved = n === 1
    ? state.moveCard(source, dest)
    : state.performSequenceMove(new CardSequence({ cards, sourcePile: source, startIndex: startIdx }), dest);
  if (!moved) return null;
  return { type: 'move', from: columnOf(state, source), to: destCol, cards,
    revealed: willReveal ? source.topCard : null };
}

/**
 * _checkForCompletedSequenceAfterMove + _animateCompletedSequence: if a
 * finished K→A run lies on top of column `col`, the model sends it home
 * (re-validated) and turns the card under it.
 * @returns {object|null} a 'run' step, or null
 */
export function sweepColumn(state, col) {
  const pile = state.tableauPiles[col];
  const completed = state.hasCompletedSequence(pile);
  if (completed == null) return null;
  const willReveal = willRevealCard(pile, completed.length);
  const home = state.checkAndRemoveCompletedSequence(pile);
  if (home == null) return null;
  const king = home[0];
  const foundation = state.foundationPiles.findIndex((f) => f.isNotEmpty && f.cards[0] === king);
  return { type: 'run', from: col, foundation, cards: home,
    revealed: willReveal ? pile.topCard : null, won: state.isGameWon };
}

/** _checkAllColumnsForCompletedSequences: sweepColumn on columns 0 → 9. */
export function sweepAllColumns(state) {
  const steps = [];
  for (let col = 0; col < state.tableauPiles.length; col++) {
    const step = sweepColumn(state, col);
    if (step) steps.push(step);
  }
  return steps;
}

/**
 * The model's part of _dealRowFromStock: one row from the stock (empty
 * columns get a card too, as in the app). Does NOT sweep.
 * @returns {object|null} a 'deal' step, or null when the stock is empty
 */
export function dealRow(state) {
  const dealt = state.dealFromStock();
  if (dealt.length === 0) return null;
  return { type: 'deal', cards: dealt.slice() };
}

// ── Player actions ───────────────────────────────────────────────────────

/**
 * Tap-to-move target (_handleTapWithAnimation up to the commit). Only a
 * face-up card is tappable. The tapped card's run must be one same-suit
 * run, or the tap does nothing (no message). The destination is
 * getBestMoveForSequence: first column left→right whose top is one higher
 * in the same suit, else in another suit, else the first empty column
 * (never for a whole column).
 *
 * @returns {null | {sequence: CardSequence|null, dest: number,
 *   failure: import('./spider.js').MoveFailureInfo|null}}
 *   null = not tappable; sequence null = silent no-op; dest -1 with a
 *   failure = the refusal (toast + shake, counts as an invalid move)
 */
export function tapTarget(state, col, index) {
  const pile = state.tableauPiles[col];
  const card = pile ? pile.cards[index] : undefined;
  if (!card || !card.isFlipped) return null;
  const sequence = state.findCardSequence(card);
  // (The app also ignores a tap from a stale frame: the run found in
  // another column. With identity lookups it is always this column.)
  if (sequence == null || sequence.sourcePile !== pile) return { sequence: null, dest: -1, failure: null };
  const best = state.getBestMoveForSequence(sequence);
  if (best == null) {
    return { sequence, dest: -1, failure: state.getMoveFailureReason(sequence) };
  }
  return { sequence, dest: columnOf(state, best), failure: null };
}

/**
 * A tap on a tableau card (_handleTapWithAnimation): move its run to the
 * tap target, then sweep a run that finished there.
 *
 * @returns {{steps: object[], target: object|null, invalid: boolean, refused: boolean}}
 *   invalid: no destination (the scene shows target.failure, shakes, and
 *   counts it in invalidMoveCountThisGame — see SpiderSceneCounters);
 *   refused: the model refused the commit (invalid sound only)
 */
export function tapCard(state, col, index, counters = null) {
  const out = { steps: [], target: null, invalid: false, refused: false };
  if (state.isGameWon) return out;
  const target = tapTarget(state, col, index);
  out.target = target;
  if (target == null || target.sequence == null) return out;
  if (target.dest < 0) {
    out.invalid = true;
    if (counters) counters.invalidMoveCountThisGame++;
    return out;
  }
  const step = commitMove(state, target.sequence, target.dest);
  if (step == null) {
    out.refused = true;
    return out;
  }
  out.steps.push(step);
  const run = sweepColumn(state, target.dest);
  if (run) out.steps.push(run);
  return out;
}

/**
 * What a drag picks up (CardPileWidget._getCardSequenceFromIndex): the
 * face-up cards from `index` to the top. Only a face-up card can be dragged.
 * @returns {CardSequence|null}
 */
export function dragSequence(state, col, index) {
  const pile = state.tableauPiles[col];
  if (!pile || index < 0 || index >= pile.cards.length || !pile.cards[index].isFlipped) return null;
  const cards = [];
  for (let i = index; i < pile.cards.length; i++) {
    if (pile.cards[i].isFlipped) cards.push(pile.cards[i]);
  }
  return new CardSequence({ cards, sourcePile: pile, startIndex: index });
}

/**
 * Whether column `destCol` takes a dragged run (CardPileWidget._accepts with
 * the scene's magnetCanAccept): not its own column, and canMoveCards (a
 * same-suit run onto one rank higher, any suit, or an empty column). Also
 * the rule for the gold "you can drop here" glow and the magnet.
 */
export function canDrop(state, sequence, destCol) {
  const pile = state.tableauPiles[destCol];
  if (!pile || sequence.cards.length === 0) return false;
  if (sequence.sourcePile === pile) return false;
  return state.canMoveCards(sequence.cards, pile);
}

/**
 * A drop on a column (_handleCardSequenceDrop): commit, then sweep a run
 * that finished there.
 * @returns {{steps: object[], refused: boolean}} refused: glide home, invalid sound
 */
export function dropSequence(state, sequence, destCol) {
  const out = { steps: [], refused: false };
  if (state.isGameWon) return out;
  const step = commitMove(state, sequence, destCol);
  if (step == null) {
    out.refused = true;
    return out;
  }
  out.steps.push(step);
  const run = sweepColumn(state, destCol);
  if (run) out.steps.push(run);
  return out;
}

/**
 * A stock tap (_handleStockTap): runs lying finished on the board (an undone
 * completion) go home FIRST, since a dealt card would bury them; then one
 * row is dealt (onto empty columns too); then every column is swept again.
 * Nothing happens on a won board or an empty stock.
 * @returns {object[]} steps
 */
export function tapStock(state) {
  const steps = [];
  if (state.isGameWon) return steps;
  if (!state.canDealFromStock()) return steps;
  steps.push(...sweepAllColumns(state));
  if (state.isGameWon || !state.canDealFromStock()) return steps;
  const deal = dealRow(state);
  if (deal == null) return steps;
  steps.push(deal);
  steps.push(...sweepAllColumns(state));
  return steps;
}

/**
 * handleUndo: refused on a won board. Counts the undo (undo/hint counts
 * feed the stars and the save). The app's undo limit is unlimited
 * (AppConfig.undoHintPhases is empty), so there is no limit dialog.
 * Note: the app does NOT re-sweep after an undo — an undone completion
 * leaves its K→A run on the column until a move lands there or the stock
 * is tapped.
 * @returns {import('./spider.js').SpiderMove|null} the entry undone (to fly it back)
 */
export function undoMove(state, counters = null) {
  if (state.isGameWon) return null;
  if (!state.canUndo) return null;
  const move = state.moveHistory[state.moveHistory.length - 1];
  if (!state.undo()) return null;
  if (counters) {
    counters.undoCountThisGame++;
    counters.undoUsedThisGame = true;
  }
  return move;
}

/**
 * handleRedo: refused on a won board. When the redo wins the game the
 * scene records the win and clears the save (`won`).
 * @returns {{move: import('./spider.js').SpiderMove, won: boolean}|null}
 */
export function redoMove(state) {
  if (state.isGameWon) return null;
  if (!state.canRedo) return null;
  const move = state.redoHistory[state.redoHistory.length - 1];
  if (!state.redo()) return null;
  return { move, won: state.isGameWon };
}

// ── Hints ────────────────────────────────────────────────────────────────

/** _idleHintDelay: the idle hint shows after this long without input. */
export const IDLE_HINT_DELAY_MS = 15000;
/** A deal-from-stock hint has nothing to pulse: it clears after this. */
export const STOCK_HINT_CLEAR_MS = 3000;
/** The toast when there is no hint (ARB key). */
export const NO_HINT_KEY = 'noMovesAvailable';

/**
 * The Hint button (_showHint): the model's hint. Asking again before any
 * move is a free repeat (not counted). Unlimited, as in the app.
 * @returns {import('./spider.js').Hint|null} null → NO_HINT_KEY toast
 */
export function requestHint(state, counters) {
  if (state.isGameWon) return null;
  const isFreeRepeat = counters.lastHintAtMoveCount === state.moves;
  const hint = state.getHint();
  if (hint != null) {
    if (!isFreeRepeat) counters.hintCountThisGame++;
    counters.lastHintAtMoveCount = state.moves;
    counters.hintUsedThisGame = true;
  }
  return hint;
}

/**
 * The idle hint (_showIdleHint): same hint, costs nothing and counts
 * nothing. The UI shows it IDLE_HINT_DELAY_MS after the last input, only
 * with the Auto-Hint setting on, no hint showing, no auto-complete and no
 * Show Me How, and re-arms after showing it.
 */
export function idleHint(state) {
  if (state.isGameWon) return null;
  return state.getHint();
}

/**
 * The cards a hint pulses (_hintCards): the run, plus the destination's top
 * card — not for a stock hint (its destination is a placeholder) or an
 * empty destination.
 */
export function hintHighlightCards(hint) {
  if (hint == null) return [];
  if (hint.isStockFlip) return hint.cards;
  const destTop = hint.destinationPile.topCard;
  if (destTop == null) return hint.cards;
  if (hint.cards.some((c) => c === destTop)) return hint.cards;
  return [...hint.cards, destTop];
}

/**
 * The hint's sentence (_showHintExplanation): ARB key and the app's icon.
 * Uses suit+rank equality to find the source card, as the app's
 * List.indexOf does (with two decks it can find an identical lower copy).
 * @returns {{key: string, icon: string}}
 */
export function hintExplanation(hint) {
  if (hint.isStockFlip) return { key: 'hintDealFromStock', icon: 'layers' };
  if (hint.destinationPile.isEmpty) return { key: 'hintMoveToEmptyColumn', icon: 'moves' };
  const isSameSuit = hint.cards.length !== 0 &&
    hint.destinationPile.isNotEmpty &&
    hint.cards[0].suit === hint.destinationPile.topCard.suit;
  if (isSameSuit) return { key: 'hintBuildSameSuit', icon: 'list' };
  if (hint.sourcePile.cards.length > hint.cards.length) {
    const cards = hint.sourcePile.cards;
    const idx = cards.findIndex((c) => c.equals(hint.sourceCard));
    if (idx > 0 && !cards[idx - 1].isFlipped) return { key: 'hintRevealsHiddenCard', icon: 'eye' };
    return { key: 'hintBuildTableauSequence', icon: 'list' };
  }
  return { key: 'hintBuildTableauSequence', icon: 'list' };
}

// ── Auto-complete ────────────────────────────────────────────────────────

/** maxAutoCompleteSteps: the animated finish stops after this many merges. */
export const MAX_AUTO_COMPLETE_STEPS = 300;

/**
 * checkForAutoComplete: the finish starts (or, with the setting off, its
 * banner shows) when the model can auto-complete, the board isn't won and
 * no finish is running. The app checks after every committed move, every
 * stock row and every swept run (not after undo/redo).
 *
 * Note for the UI: in the app this check has no Show Me How guard, and a
 * run the replay completes calls it (_animateCompletedSequence). So with
 * Auto-Complete on, a replay that reaches a mergeable endgame can hand the
 * board to the finish; if the replay's next move then no longer fits, the
 * replay ends before the win and the finish's win would be recorded as the
 * player's (read from the code, timing-dependent, not seen on a device).
 * Matching that, or not starting the finish while Show Me How plays, is the
 * UI's choice; the port's playSolutionLine never starts it.
 */
export function shouldStartAutoComplete(state, isAutoCompleting = false) {
  return state.canAutoComplete() && !state.isGameWon && !isAutoCompleting;
}

/**
 * One step of the animated finish (autoCompleteGameAnimated): merge one
 * whole column onto another (getAutoCompleteMove), then sweep the run that
 * finishes there. With no merge left, sweep every column and stop.
 * `count` = merges done so far in this finish (the app's
 * autoCompleteSteps); pass back the returned count.
 *
 * The app sweeps a merge's run when its flight lands, which can be after
 * the next merge has started; this applies the sweep at once (the order the
 * app gets when each flight lands before the next step).
 * @returns {{steps: object[], done: boolean, count: number}}
 */
export function autoCompleteStep(state, count = 0) {
  if (state.isGameWon) return { steps: [], done: true, count };
  if (state.getAutoCompleteMove() == null) {
    return { steps: sweepAllColumns(state), done: true, count };
  }
  if (count >= MAX_AUTO_COMPLETE_STEPS) return { steps: [], done: true, count: count + 1 };
  const steps = [];
  const merge = autoCompleteMerge(state);
  if (merge == null) return { steps, done: true, count: count + 1 };
  steps.push(merge);
  const run = sweepColumn(state, merge.to);
  if (run) steps.push(run);
  return { steps, done: false, count: count + 1 };
}

/**
 * The merge half of an auto-complete step (no sweep): the next
 * getAutoCompleteMove through performSequenceMove.
 * @returns {object|null} a 'move' step, or null when there is no merge
 */
export function autoCompleteMerge(state) {
  const move = state.getAutoCompleteMove();
  if (move == null) return null;
  const from = columnOf(state, move.source);
  const to = columnOf(state, move.dest);
  const cards = move.cards.slice();
  const willReveal = willRevealCard(move.source, cards.length);
  const moved = state.performSequenceMove(new CardSequence({ cards, sourcePile: move.source, startIndex: 0 }), move.dest);
  if (!moved) return null;
  return { type: 'move', from, to, cards, revealed: willReveal ? move.source.topCard : null };
}

/**
 * Tap-to-skip (performInstantAutoComplete): passes of "sweep every
 * finished run, then one merge", until a pass changes nothing (at most 100).
 * @returns {object[]} steps
 */
export function instantAutoComplete(state) {
  const steps = [];
  let safety = 0;
  while (safety++ < 100) {
    let progressed = false;
    for (let col = 0; col < state.tableauPiles.length; col++) {
      const pile = state.tableauPiles[col];
      const willReveal = willRevealCard(pile, 13);
      const home = state.checkAndRemoveCompletedSequence(pile);
      if (home != null) {
        progressed = true;
        const foundation = state.foundationPiles.findIndex((f) => f.isNotEmpty && f.cards[0] === home[0]);
        steps.push({ type: 'run', from: col, foundation, cards: home,
          revealed: willReveal ? pile.topCard : null, won: state.isGameWon });
      }
    }
    const move = state.getAutoCompleteMove();
    if (move != null) {
      const from = columnOf(state, move.source);
      const to = columnOf(state, move.dest);
      const willReveal = willRevealCard(move.source, move.cards.length);
      if (state.performSequenceMove(new CardSequence({ cards: move.cards, sourcePile: move.source, startIndex: 0 }), move.dest)) {
        progressed = true;
        steps.push({ type: 'move', from, to, cards: move.cards.slice(),
          revealed: willReveal ? move.source.topCard : null });
      }
    }
    if (!progressed) break;
  }
  return steps;
}

// ── Show Me How to Win ───────────────────────────────────────────────────

/**
 * Whether the Play menu offers the free "Show Me How to Win": normal games
 * only (not daily, not timed), with the deal's seed known; at 4 suits only
 * for a board from the shipped pool (it carries the line). The daily entry
 * is paid (coins or an ad) in the app.
 */
export function showMeHowOffered({ isDailyChallenge, isTimedGame, dealSeed, suitCount, inFourSuitPool = false }) {
  return !isDailyChallenge && !isTimedGame && dealSeed != null &&
    (suitCount !== SpiderSuitCount.fourSuits || inFourSuitPool);
}

/** The daily's paid entry (coins or an ad): 1-/2-suit dailies only. */
export function dailyShowMeHowOffered({ isDailyChallenge, dailyChallengeSeed, suitCount }) {
  return isDailyChallenge && dailyChallengeSeed != null && suitCount !== SpiderSuitCount.fourSuits;
}

/**
 * The replay restarts the deal first unless the board is untouched
 * (_beginSolutionReplay: any history, any redo, or moves > 0). The restart
 * is the full Restart (it records the abandoned attempt as a loss).
 */
export function needsRestartBeforeReplay(state) {
  return state.moveHistory.length !== 0 || state.redoHistory.length !== 0 || state.moves > 0;
}

/**
 * _allTableauCardsFaceUpSpider && stock empty: from here every replay plays
 * at the fast cadence.
 */
export function isReplayEndgame(state) {
  return state.tableauPiles.every((p) => p.cards.every((c) => c.isFlipped)) && state.stockPile.isEmpty;
}

/**
 * _runSolutionReplay pacing (ms, before the animation-speed scaling): the
 * gap after each move; 4 suits and the endgame use the short 120 ms flight;
 * the won board shows HAND_BACK before the deal is restarted for the player.
 */
export const REPLAY_PACE = Object.freeze({
  gapMs: 450, fourSuitGapMs: 160, endgameGapMs: 120, fastFlightMs: 120, handBackMs: 1200,
});

/**
 * A line entry in our data — [from, to, count] (SpiderSolverMove.toMap key
 * order, -1 for null) — as SpiderSolverMove.fromMap reads it: from -1 is a
 * stock deal.
 */
export function solutionMoveFromArray(a) {
  const from = a[0] ?? -1;
  if (from === -1) return { fromCol: -1, toCol: -1, count: -1, isDeal: true };
  return { fromCol: from, toCol: a[1] ?? -1, count: a[2] ?? -1, isDeal: false };
}

/**
 * The primitive operations one solution move makes, in order
 * (_performSpiderReplayMove): a tableau move commits through the model and
 * then sweeps its destination; a deal deals a row and then sweeps every
 * column (no sweep before the deal, unlike a player's stock tap).
 */
export function solutionMovePlan(move) {
  if (move.isDeal) return [{ op: 'deal' }, { op: 'sweepAll' }];
  return [{ op: 'move', from: move.fromCol, to: move.toCol, count: move.count }, { op: 'sweep', col: move.toCol }];
}

/**
 * Applies one primitive of solutionMovePlan.
 * @returns {{ok: boolean, steps: object[]}} ok false = desync (stop the replay)
 */
export function applySolutionPrimitive(state, op) {
  switch (op.op) {
    case 'move': {
      const step = replayTableauMove(state, op.from, op.to, op.count);
      return step ? { ok: true, steps: [step] } : { ok: false, steps: [] };
    }
    case 'sweep': {
      const step = sweepColumn(state, op.col);
      return { ok: true, steps: step ? [step] : [] };
    }
    case 'deal': {
      if (!state.canDealFromStock()) return { ok: false, steps: [] };
      const step = dealRow(state);
      return step ? { ok: true, steps: [step] } : { ok: false, steps: [] };
    }
    case 'sweepAll':
      return { ok: true, steps: sweepAllColumns(state) };
    default:
      throw new Error(`unknown solution primitive ${op.op}`);
  }
}

/**
 * _performReplayTableauMove's commit: the top `count` cards of `fromCol`
 * must pass canMoveCards onto `toCol` (same-suit run; it does not check
 * that they are face up — the solver's lines never ask that); one card
 * goes through moveCard, a run through performSequenceMove.
 */
function replayTableauMove(state, fromCol, toCol, count) {
  if (count < 1) return null;
  const source = state.tableauPiles[fromCol];
  const dest = state.tableauPiles[toCol];
  if (!source || !dest) return null;
  if (source.cards.length < count) return null;
  const cards = source.cards.slice(source.cards.length - count);
  if (!state.canMoveCards(cards, dest)) return null;
  const startIdx = source.cards.length - count;
  const seq = new CardSequence({ cards: cards.slice(), sourcePile: source, startIndex: startIdx });
  const willReveal = willRevealCard(source, count);
  const moved = count === 1 ? state.moveCard(source, dest) : state.performSequenceMove(seq, dest);
  if (!moved) return null;
  return { type: 'move', from: fromCol, to: toCol, cards, revealed: willReveal ? source.topCard : null };
}

/**
 * One solution move, all of its primitives (_performSpiderReplayMove).
 * @returns {{ok: boolean, steps: object[]}}
 */
export function performSolutionMove(state, move) {
  const steps = [];
  for (const op of solutionMovePlan(move)) {
    const r = applySolutionPrimitive(state, op);
    steps.push(...r.steps);
    if (!r.ok) return { ok: false, steps };
  }
  return { ok: true, steps };
}

/**
 * The replay loop without its pacing (_runSolutionReplay): moves in order,
 * stopping at the first that fails or once the game is won. The app then
 * shows the won board for REPLAY_PACE.handBackMs and restarts the deal for
 * the player (a demo win records nothing).
 * @param {Array<number[]>|object[]} line [from,to,count] arrays or moves
 * @param {(index:number, steps:object[]) => void} [onMove]
 * @returns {{applied: number, ok: boolean, won: boolean}}
 */
export function playSolutionLine(state, line, onMove = null) {
  let applied = 0;
  for (const entry of line) {
    const move = Array.isArray(entry) ? solutionMoveFromArray(entry) : entry;
    const r = performSolutionMove(state, move);
    if (onMove) onMove(applied, r.steps);
    if (!r.ok) return { applied, ok: false, won: state.isGameWon };
    applied++;
    if (state.isGameWon) break;
  }
  return { applied, ok: true, won: state.isGameWon };
}

// ── Per-game counters (stars, saved counts) ──────────────────────────────

/**
 * starsForWin (win_celebration.dart): 1 star, +1 with no invalid move, +1
 * with neither a hint nor an undo.
 */
export function starsForWin({ undoUsed, hintUsed, invalidMoveCount }) {
  let stars = 1;
  if (invalidMoveCount === 0) stars++;
  if (!hintUsed && !undoUsed) stars++;
  return stars;
}

/**
 * The scene's per-game counters (mixin undo/hint counts + the scene's
 * invalid-move count and last-hint move number).
 */
export class SpiderSceneCounters {
  constructor() {
    this.undoUsedThisGame = false;
    this.hintUsedThisGame = false;
    this.undoCountThisGame = 0;
    this.bonusUndosRemaining = 0;
    this.hintCountThisGame = 0;
    this.bonusHintsRemaining = 0;
    this.invalidMoveCountThisGame = 0;
    /** -1 = no hint yet; a hint at the same move count is a free repeat. */
    this.lastHintAtMoveCount = -1;
  }

  /** _newGame (and the timed New Game): everything back to zero. */
  resetForNewGame() {
    this.resetForRestart();
    this.lastHintAtMoveCount = -1;
  }

  /** _restartGame: as a new game, but the last-hint move number is kept. */
  resetForRestart() {
    this.undoUsedThisGame = false;
    this.hintUsedThisGame = false;
    this.invalidMoveCountThisGame = 0;
    this.undoCountThisGame = 0;
    this.bonusUndosRemaining = 0;
    this.hintCountThisGame = 0;
    this.bonusHintsRemaining = 0;
  }

  /**
   * A resumed save (_initializeGame): the saved counts, and "used" whenever
   * a count is above zero.
   */
  loadFromModel(state) {
    this.undoCountThisGame = state.undoCountThisGame;
    this.bonusUndosRemaining = state.bonusUndosRemaining;
    this.hintCountThisGame = state.hintCountThisGame;
    this.undoUsedThisGame = state.undoCountThisGame > 0;
    this.hintUsedThisGame = state.hintCountThisGame > 0;
    this.bonusHintsRemaining = state.bonusHintsRemaining;
  }

  /** _saveGame copies the counts into the model before each save. */
  storeToModel(state) {
    state.undoCountThisGame = this.undoCountThisGame;
    state.bonusUndosRemaining = this.bonusUndosRemaining;
    state.hintCountThisGame = this.hintCountThisGame;
    state.bonusHintsRemaining = this.bonusHintsRemaining;
  }

  /** Stars for the win panel. */
  get stars() {
    return starsForWin({
      undoUsed: this.undoUsedThisGame,
      hintUsed: this.hintUsedThisGame,
      invalidMoveCount: this.invalidMoveCountThisGame,
    });
  }
}

/**
 * _saveGame: a won board clears its slot ({key, value: null}); otherwise the
 * counters go into the model and the whole state is saved under its key.
 */
export function sceneSave(state, counters = null) {
  if (state.isGameWon) return { key: state.saveKey, value: null };
  if (counters) counters.storeToModel(state);
  return { key: state.saveKey, value: JSON.stringify(state) };
}
