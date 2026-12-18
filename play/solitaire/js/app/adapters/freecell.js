/**
 * FreeCell game adapter: the engine (js/engine/freecell*.js, a proven port
 * of the app's FreeCellGameState) plus the bookkeeping the app's FreeCell
 * SCENE keeps beside it — undo/hint counters, stars, the stats calls in the
 * app's order, the foundation pitch ladder, the input guards, auto-complete
 * and Show Me How — behind the one shape every game adapter has
 * (_design/solitaire-adapter-SPEC.md; VM: _design/solitaire-ui-ARCH.md).
 *
 * Port of lib/game/scenes/freecell_game_scene.dart and game_scene_mixin.dart
 * (the parts that are not widgets, animation or storage). Pure module: no
 * DOM, no storage, no timers. Nothing touches the board until a Plan step's
 * apply() is called.
 *
 * Pile refs: 'c0'..'c3' free cells, 'f0'..'f3' foundations, 't0'..'t7'
 * columns. Card ids: suit*13+rank.
 *
 * Step fields (as the Klondike adapter): kind, sound (SoundService method
 * name, as js/ui/sound.js plays it), pitchStep (foundation ladder note, for
 * sound 'foundation'), haptic (HapticService name), fanfare ('win' when this
 * step wins: play it as the card lands, after the step's own sound), wins,
 * fast (a Show Me How endgame move: the short flight), move ({from:{ref,
 * index}, to, ids} — what flies), applied (set by apply()), apply().
 * Everything but `applied` is known when the plan is made.
 *
 * Plans: {ok, steps}. A decline — the app's "no" — is {ok:false, steps:[],
 * sound:'invalid', haptic:'invalidMove', failure?, shake?}; an action the app
 * ignores silently is {ok:false, steps:[], ignored:true} (no sound, no shake).
 */

import { PileType } from '../../engine/common.js';
import { FreeCellGameState, FreeCellGameMode } from '../../engine/freecell.js';
import * as scene from '../../engine/freecell-scene.js';
import { FreeCellStatistics } from '../../engine/freecell-stats.js';

const REFS = Object.freeze(['c0', 'c1', 'c2', 'c3', 'f0', 'f1', 'f2', 'f3',
  't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7']);
const KIND = { c: 'cell', f: 'foundation', t: 'tableau' };

/** Consecutive foundation cards within this gap climb the pitch ladder (the mixin's _runWindow). */
const RUN_WINDOW_MS = 2500;
/** SoundService._foundationLadder has 8 notes (it clamps the step). */
const LADDER_NOTES = 8;
const KING = 12;

/** The app's sounds and haptics for the moments that are not Plan steps. */
export const SOUNDS = Object.freeze({
  dragStart: 'pickUp', // + haptic cardPickup (card_pile_widget onDragStarted)
  decline: 'invalid', // + haptic invalidMove: a refused tap (with the shake) or a drop that flies home
  hint: 'hint', // + haptic hintShown: the Hint button or the idle hint shows a move
  noHint: null, // no sound; haptic invalidMove + the "noMovesAvailable" toast
  deal: 'shuffleForDeal', // as the deal animation starts (also a restart's re-deal)
  dealCard: 'dealTick', // + haptic dealTick as each dealt card lands
  dealEnd: 'stopDeal', // + haptic dealDone when the last card is down
  replayControl: 'tap', // + haptic buttonPress: Show Me How Stop / Resume / Restart chips
});

/** Unlimited undos and hints: the app's UserLimits.unlimited (no ads on the web yet). */
const UNLIMITED = Object.freeze({ isUnlimited: true, maxFreeUndos: -1, maxFreeHints: -1 });

/** starsForWin (win_celebration.dart): 1–3. */
function starsForWin({ undoUsed, hintUsed, invalidMoveCount }) {
  let stars = 1;
  if (invalidMoveCount === 0) stars++;
  if (!hintUsed && !undoUsed) stars++;
  return stars;
}

/** The mixin's formatDuration: "m:ss" (minutes unpadded) — the HUD clock and the Victory panel. */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.trunc(seconds));
  return `${Math.trunc(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const ignored = () => ({ ok: false, steps: [], ignored: true });
const empty = () => ({ ok: true, steps: [] });
const decline = (extra = {}) => ({ ok: false, steps: [], sound: 'invalid', haptic: 'invalidMove', ...extra });
const ladder = (n) => Math.min(n, LADDER_NOTES - 1);
const failureOf = (info) => (info == null ? null : {
  titleKey: info.titleKey,
  messageKey: info.messageKey, // the app's toast shows the message only
  args: info.messageArgs,
  informational: info.isInformational, // the toast's icon: info (true) or close (false)
  type: info.type,
});

/**
 * @param {{now?: () => Date,
 *   stats?: {load(): object|null, save(json: object): void},
 *   events?: (name: string, data?: object) => void,
 *   limits?: {isUnlimited:boolean, maxFreeUndos:number, maxFreeHints:number}}} [o]
 *   `events` (as the Spider adapter): the app's daily-challenge bookkeeping,
 *   which lives outside the adapter — 'dailyAttemptStarted',
 *   'dailyChallengeFailed', 'dailyChallengeCompleted' {timeSeconds, moves,
 *   score} — fired where the scene calls FreeCellDailyChallengeService.
 *   `limits`: undo/hint limits, default unlimited.
 */
export function createAdapter({ now = () => new Date(), stats = null, events = null, limits = UNLIMITED } = {}) {
  return new FreeCellAdapter({ now, stats, events, limits });
}

export class FreeCellAdapter {
  constructor({ now, stats, events, limits }) {
    this.game = 'freecell';
    this._now = now;
    this._statsStore = stats;
    this._events = events;
    this._limits = limits;
    this._stats = FreeCellStatistics.fromJSON(stats?.load?.() ?? null);
    /** The engine state (read it, don't change it). */
    this.state = new FreeCellGameState();
    this.dealInfo = null;
    /** Why the last hint() returned what it did: 'shown' | 'none' | 'limit' | 'ignored'. */
    this.hintStatus = null;
    this._gameStartRecorded = false;
    this._gameEndRecorded = false;
    this._foundationRun = 0;
    this._lastFoundationAt = null;
    this._idleArmed = false;
    this._idleAt = 0;
    this._resetSession();
  }

  // ── session (the scene's fields) ─────────────────────────────────────────

  _resetSession() {
    this._session = {
      undoCountThisGame: 0, bonusUndosRemaining: 0,
      hintCountThisGame: 0, bonusHintsRemaining: 0,
      undoUsedThisGame: false, hintUsedThisGame: false,
      lastHintAtMoveCount: -1,
    };
    this._invalidMoveCount = 0;
    this._autoCompleting = false;
    this._autoCheckArmed = false;
    this._currentHint = null;
    this._replayActive = false;
    this._replayFoundationRun = 0;
    this._idleArmed = false;
  }

  /** The scene's restart reset: the counters (lastHintAtMoveCount stays, like the app). */
  _resetCountersForRestart() {
    const s = this._session;
    s.undoCountThisGame = 0; s.bonusUndosRemaining = 0;
    s.hintCountThisGame = 0; s.bonusHintsRemaining = 0;
    s.undoUsedThisGame = false; s.hintUsedThisGame = false;
    this._invalidMoveCount = 0;
    this._autoCompleting = false;
    this._autoCheckArmed = false;
    this._currentHint = null;
  }

  _event(name, data) { this._events?.(name, data); }

  _saveStats() {
    if (this._statsStore) this._statsStore.save(this._stats.toJSON());
  }

  get _isDaily() { return this.state.gameMode === FreeCellGameMode.dailyChallenge; }

  _ms() { return this._now().getTime(); }

  // ── the foundation pitch ladder (mixin playFoundationPlacement) ──────────

  /** The run step the next foundation landing would play (not committed). */
  _peekRun() {
    const last = this._lastFoundationAt;
    return last == null || this._ms() - last > RUN_WINDOW_MS ? 0 : this._foundationRun + 1;
  }

  _commitRun(step) {
    this._foundationRun = step;
    this._lastFoundationAt = this._ms();
  }

  _resetFoundationRun() {
    this._foundationRun = 0;
    this._lastFoundationAt = null;
  }

  _homeCount() {
    let n = 0;
    for (const f of this.state.foundationPiles) n += f.length;
    return n;
  }

  // ── refs ─────────────────────────────────────────────────────────────────

  _pile(ref) {
    if (typeof ref !== 'string' || ref.length < 2) return null;
    const i = Number(ref.slice(1));
    const s = this.state;
    if (!Number.isInteger(i) || i < 0) return null;
    switch (ref[0]) {
      case 'c': return s.freeCellPiles[i] ?? null;
      case 'f': return s.foundationPiles[i] ?? null;
      case 't': return s.tableauPiles[i] ?? null;
      default: return null;
    }
  }

  _ref(pile) {
    const s = this.state;
    let i = s.freeCellPiles.indexOf(pile);
    if (i >= 0) return `c${i}`;
    i = s.foundationPiles.indexOf(pile);
    if (i >= 0) return `f${i}`;
    i = s.tableauPiles.indexOf(pile);
    if (i >= 0) return `t${i}`;
    return null;
  }

  /** The run a touch at (ref, index) picks up, as the app's pile widget allows. */
  _sequenceAt(ref, index) {
    const pile = this._pile(ref);
    if (pile == null || !Number.isInteger(index) || index < 0 || index >= pile.length) return null;
    if (pile.type !== PileType.tableau && index !== pile.length - 1) return null;
    const card = pile.cards[index];
    if (!card.isFlipped) return null;
    const seq = this.state.findCardSequence(card);
    return seq != null && seq.sourcePile === pile ? seq : null;
  }

  /** The board takes no input (the app's AbsorbPointer / auto-complete overlay). */
  get _locked() {
    return this.state.isGameWon || this._replayActive || this._autoCompleting;
  }

  // ── deals and saves ──────────────────────────────────────────────────────

  get mode() { return this._isDaily ? 'daily' : 'normal'; }
  get options() { return {}; }
  get canRestart() { return this.state.canRestart; }
  get isWon() { return this.state.isGameWon; }
  get isAnimatingLocked() { return this.state.isAnimating; }
  get isAutoCompleting() { return this._autoCompleting; }
  get isReplaying() { return this._replayActive; }

  /**
   * A normal deal (_newGame / a fresh _initializeGame): the unfinished game
   * it replaces counts as lost first (abandon), then "game started". Play
   * SOUNDS.deal as the deal animation starts.
   * @param {{seed:number, layout:{t:string[]}, line?:number[][]}} deal
   */
  dealNormal(deal, _opts = {}) {
    this.abandon();
    this.state.newGame(deal.layout, { seed: deal.seed, now: this._now() });
    this.dealInfo = { seed: deal.seed, line: deal.line ?? null, flavour: 'fc' };
    this._startDeal();
  }

  /**
   * Today's daily (the app: dailyAttemptStarted, then stats "game
   * started"). A daily never records an abandon.
   * @param {{seed:number, layout:{t:string[]}}} deal  seed = the derived deal seed
   * @param {{dateSeed:number}} opts
   */
  dealDaily(deal, { dateSeed }) {
    this.state.newDailyChallenge(deal.layout, { seed: dateSeed, dealSeed: deal.seed, now: this._now() });
    this.dealInfo = { seed: deal.seed, line: null, flavour: 'fc', dateSeed };
    this._event('dailyAttemptStarted');
    this._startDeal();
  }

  _startDeal() {
    this._resetSession();
    this._stats.recordGameStarted();
    this._saveStats();
    this._gameStartRecorded = true;
    this._gameEndRecorded = false;
    this.resetIdle();
  }

  /**
   * The New Game abandon (_newGame): a started, unfinished, unwon NORMAL game
   * counts as lost. Dailies keep their own save and record nothing here.
   * Idempotent.
   */
  abandon() {
    if (this._isDaily) return;
    if (this._gameStartRecorded && !this._gameEndRecorded && !this.state.isGameWon) {
      this._stats.recordGameLost({ timeSeconds: this.state.gameDuration, moves: this.state.moves });
      this._saveStats();
      this._gameEndRecorded = true;
    }
  }

  /**
   * Restart to the deal (_restartGame): an unfinished game counts as lost (a
   * daily: engagement only + dailyChallengeFailed), then the board goes back
   * to the deal and the counters reset; a daily also starts a new attempt
   * (dailyAttemptStarted, game started). One step, kind 'restart': render it
   * as a re-deal — sound 'shuffleForDeal' as it starts, 'dealTick' per card.
   */
  restart() {
    if (!this.state.canRestart) return ignored();
    return { ok: true, steps: [this._restartStep()] };
  }

  _restartStep({ endsReplay = false } = {}) {
    const step = {
      kind: 'restart', sound: SOUNDS.deal, soundAt: 'start', cardSound: SOUNDS.dealCard, haptic: null, applied: false,
      apply: () => {
        if (step.applied) return;
        step.applied = true;
        const s = this.state;
        if (this._gameStartRecorded && !this._gameEndRecorded && !s.isGameWon) {
          this._stats.recordGameLost({ timeSeconds: s.gameDuration, moves: s.moves, engagementOnly: this._isDaily });
          this._saveStats();
          if (this._isDaily) this._event('dailyChallengeFailed');
          this._gameEndRecorded = true;
        }
        s.restartGame({ now: this._now() });
        this._resetCountersForRestart();
        this._gameEndRecorded = false;
        if (this._isDaily) {
          this._event('dailyAttemptStarted');
          this._stats.recordGameStarted();
          this._saveStats();
        }
        if (endsReplay) this._replayActive = false;
        this.resetIdle();
      },
    };
    return step;
  }

  /**
   * The app's save JSON (the scene's counters copied in, as _saveGame does)
   * with one extra key, `web`: {v, dealInfo}. Null on a won board (remove the
   * save). The app also saves mid-demo if the player leaves during Show Me
   * How; the web can skip saving while isReplaying.
   */
  save() {
    const s = this.state;
    if (s.isGameWon || this.dealInfo == null) return null;
    const ss = this._session;
    s.undoCountThisGame = ss.undoCountThisGame;
    s.bonusUndosRemaining = ss.bonusUndosRemaining;
    s.hintCountThisGame = ss.hintCountThisGame;
    s.bonusHintsRemaining = ss.bonusHintsRemaining;
    const data = s.toJSON();
    data.web = { v: 1, dealInfo: this.dealInfo };
    return JSON.stringify(data);
  }

  /**
   * Resume a save (_initializeGame's resume branch). False: unreadable, won,
   * or (daily, when `dateSeed` is given) another day's daily.
   * @param {string} str
   * @param {{mode:'normal'|'daily', dateSeed?:number}} opts
   */
  load(str, { mode, dateSeed = null } = {}) {
    const g = new FreeCellGameState();
    const m = mode === 'daily' ? FreeCellGameMode.dailyChallenge : FreeCellGameMode.normal;
    if (!g.loadGame(str, m)) return false;
    if (g.isGameWon) return false;
    if (m === FreeCellGameMode.dailyChallenge && dateSeed != null && g.dailyChallengeSeed !== dateSeed) return false;
    let web = null;
    try { web = JSON.parse(str).web ?? null; } catch { web = null; }
    this.state = g;
    this._resetSession();
    const ss = this._session;
    ss.undoCountThisGame = g.undoCountThisGame;
    ss.bonusUndosRemaining = g.bonusUndosRemaining;
    ss.hintCountThisGame = g.hintCountThisGame;
    ss.bonusHintsRemaining = g.bonusHintsRemaining;
    // only the counts are saved; the scene rebuilds the flags from them
    ss.undoUsedThisGame = g.undoCountThisGame > 0;
    ss.hintUsedThisGame = g.hintCountThisGame > 0;
    this.dealInfo = web && web.dealInfo ? web.dealInfo : (m === FreeCellGameMode.dailyChallenge
      ? { seed: g.dailyDealSeed ?? g.dailyChallengeSeed, line: null, flavour: 'fc', dateSeed: g.dailyChallengeSeed }
      : { seed: g.normalGameSeed, line: null, flavour: 'fc' });
    this._gameStartRecorded = true;
    this._gameEndRecorded = false;
    return true;
  }

  // ── view ─────────────────────────────────────────────────────────────────

  /**
   * The table's VM. Cards carry `dim: true` where the app draws them dimmed
   * (face-up cards above a column's movable run, getDimmedCards).
   */
  vm() {
    const dimmed = this.state.getDimmedCards();
    const piles = REFS.map((ref) => ({
      ref,
      kind: KIND[ref[0]],
      cards: this._pile(ref).cards.map((c) => (dimmed.has(c)
        ? { id: c.id, up: c.isFlipped, dim: true } : { id: c.id, up: c.isFlipped })),
    }));
    return { game: 'freecell', piles, wasteFan: 1, stockEmptyIcon: 'none', doneCount: 0 };
  }

  /**
   * The HUD (_buildHud): Score on the left; Moves and Max Move on the right
   * (Max Move "max" or "max/toEmpty", "-" while finishing or won; warn when
   * only one card can go to an empty column); the time pill in the middle.
   * modeLine: 'daily' over the HUD (with the daily streak) or null.
   */
  hud() {
    const s = this.state;
    return {
      items: [
        { key: 'score', labelKey: 'score', value: `${s.score}`, side: 'left' },
        { key: 'moves', labelKey: 'hudMoves', value: `${s.moves}`, side: 'right' },
        {
          key: 'maxMove', labelKey: 'hudMaxMove', side: 'right',
          value: scene.maxMoveValue(s, this._autoCompleting),
          warn: scene.maxMoveWarn(s, this._autoCompleting),
        },
      ],
      seconds: s.elapsedSeconds,
      timeText: formatDuration(s.elapsedSeconds),
      modeLine: this._isDaily ? 'daily' : null,
    };
  }

  /**
   * One second of play. The app ticks every second while it is in the
   * foreground and the board is not won — also during auto-complete and a
   * Show Me How demo (a demo ends with a restart, which zeroes the clock).
   */
  tick() {
    this.state.incrementTimer();
  }

  // ── input → Plan ─────────────────────────────────────────────────────────

  /**
   * One move step. Player moves (tap/drop): the mixin's ladder, the scene's
   * haptics, the auto-complete check armed. Replay moves: the replay's own
   * ladder, no haptics, never arms the check.
   */
  _moveStep(seq, dest, { replay = false, fast = false } = {}) {
    const toFoundation = dest.type === PileType.foundation;
    const wins = toFoundation && seq.cards.length === 1 && this._homeCount() === 51;
    const completesSuit = toFoundation && dest.length === 12;
    const pitch = toFoundation ? (replay ? this._replayFoundationRun : this._peekRun()) : null;
    const step = {
      kind: toFoundation ? 'toFoundation' : 'move',
      sound: toFoundation ? 'foundation' : (seq.cards.length === 1 ? 'place' : 'placeStack'),
      pitchStep: toFoundation ? ladder(pitch) : undefined,
      haptic: replay ? null : wins ? 'gameWin' : completesSuit ? 'suitCompleted'
        : toFoundation ? 'foundationPlacement' : 'cardDrop',
      fanfare: wins ? 'win' : undefined,
      wins,
      fast,
      move: { from: { ref: this._ref(seq.sourcePile), index: seq.startIndex }, to: this._ref(dest), ids: seq.cards.map((c) => c.id) },
      applied: false,
      apply: () => {
        if (step.applied) return;
        if (!scene.isSequenceLive(this.state, seq)) return;
        if (!scene.playMove(this.state, seq, dest)) return;
        step.applied = true;
        if (replay) {
          this._replayFoundationRun = toFoundation ? this._replayFoundationRun + 1 : 0;
          // the replay's _recordGameWin: latch the end (a demo win is not the player's)
          if (this.state.isGameWon && this._gameStartRecorded) this._gameEndRecorded = true;
          return;
        }
        this._autoCheckArmed = true;
        this._currentHint = null;
        if (toFoundation) this._commitRun(pitch);
        else this._resetFoundationRun();
      },
    };
    return step;
  }

  /**
   * Tap-to-move (_handleTapWithAnimation). Ignored while a demo runs, on a
   * won board, while auto-completing, and on an empty pile or a card a tap
   * can't pick up. No destination: a decline with the reason (toast) and
   * `shake` — it counts as an invalid move (stars). Otherwise one step.
   * `clearHint: true`: the shown hint goes away and the idle timer restarts.
   */
  tap(ref, index) {
    if (this._locked) return ignored();
    const seq = this._sequenceAt(ref, index);
    if (seq == null) return ignored();
    this._currentHint = null;
    this.resetIdle();
    const plan = scene.findTapMove(this.state, seq.firstCard);
    if (plan == null) return ignored();
    if (plan.destination == null) {
      this._invalidMoveCount++;
      return decline({
        clearHint: true,
        failure: failureOf(plan.failure),
        shake: { ref: this._ref(plan.sequence.sourcePile), index: plan.sequence.startIndex },
      });
    }
    return { ok: true, clearHint: true, steps: [this._moveStep(plan.sequence, plan.destination)] };
  }

  /** FreeCell has no stock. */
  stock() { return ignored(); }

  /** Any face-up column card (its run comes along), or a cell's / foundation's top card. */
  canDrag(ref, index) {
    if (this._locked) return false;
    return this._sequenceAt(ref, index) != null;
  }

  /**
   * The drop rule and the gold glow (_canAcceptSequence). With
   * {magnet: true} — the near-miss forgiveness — a free cell never takes it.
   */
  canDrop(fromRef, index, toRef, { magnet = false } = {}) {
    if (this._locked) return false;
    const seq = this._sequenceAt(fromRef, index);
    const to = this._pile(toRef);
    if (seq == null || to == null) return false;
    return magnet ? scene.magnetCanAccept(this.state, seq, to) : scene.canAcceptSequence(this.state, seq, to);
  }

  /**
   * The flick (a fast, mostly upward release of ONE card, checked before
   * the magnet): the foundation it goes to, or null.
   */
  flickTarget(fromRef, index) {
    if (this._locked) return null;
    const seq = this._sequenceAt(fromRef, index);
    if (seq == null) return null;
    const f = scene.flickFoundation(this.state, seq);
    return f == null ? null : this._ref(f);
  }

  /**
   * A drop (_handleCardSequenceDropAt / _handleDragMissed). Ignored while a
   * demo runs, on a won board or while auto-completing (the run goes home
   * quietly). toRef null = released over bare felt. Not accepted: a decline
   * (the run flies home); `failure` only where the app shows one (released
   * over a pile whose shape fits but the supermove limit says no).
   */
  drop(fromRef, index, toRef) {
    if (this._locked) return ignored();
    const seq = this._sequenceAt(fromRef, index);
    if (seq == null) return ignored();
    const to = toRef == null ? null : this._pile(toRef);
    if (to == null || to === seq.sourcePile || !scene.canAcceptSequence(this.state, seq, to)) {
      const info = to == null || to === seq.sourcePile ? null : scene.missedDropFailure(this.state, seq, to);
      return decline({ failure: failureOf(info) });
    }
    this._currentHint = null;
    this.resetIdle();
    return { ok: true, clearHint: true, steps: [this._moveStep(seq, to)] };
  }

  get canUndo() { return !this.state.isGameWon && !this._replayActive && this.state.canUndo; }
  get canRedo() { return !this.state.isGameWon && !this._replayActive && this.state.canRedo; }

  /**
   * Undo (handleUndo): ignored on a won board and during a demo. With
   * limits, {ok:false, limit:'undo'} asks for the out-of-undos dialog. Stops
   * a running auto-complete; clears the hint.
   */
  undo() {
    if (!this.canUndo) return ignored();
    if (scene.undoLimitReached(this._session, this._limits)) return { ok: false, steps: [], limit: 'undo' };
    const last = this.state.moveHistory[this.state.moveHistory.length - 1];
    const step = {
      kind: 'undo', sound: 'undo', haptic: 'undoRedo', wins: false, applied: false,
      move: { from: { ref: this._ref(last.toPile), index: last.toPile.length - last.cards.length },
        to: this._ref(last.fromPile), ids: last.cards.map((c) => c.id) },
      apply: () => {
        if (step.applied || !this.state.canUndo) return;
        if (!this.state.undo()) return;
        step.applied = true;
        this._session.undoCountThisGame++;
        this._session.undoUsedThisGame = true;
        this._afterUndoRedo();
      },
    };
    return { ok: true, clearHint: true, steps: [step] };
  }

  /** Redo (handleRedo): like undo; a redo that wins carries the fanfare — then call recordWin(). */
  redo() {
    if (!this.canRedo) return ignored();
    const next = this.state.redoHistory[this.state.redoHistory.length - 1];
    const wins = next.toPile.type === PileType.foundation && next.cards.length === 1 && this._homeCount() === 51;
    const step = {
      kind: 'redo', sound: 'undo', haptic: 'undoRedo', fanfare: wins ? 'win' : undefined, wins, applied: false,
      move: { from: { ref: this._ref(next.fromPile), index: next.fromPile.length - next.cards.length },
        to: this._ref(next.toPile), ids: next.cards.map((c) => c.id) },
      apply: () => {
        if (step.applied || !this.state.canRedo) return;
        if (!this.state.redo()) return;
        step.applied = true;
        this._afterUndoRedo();
      },
    };
    return { ok: true, clearHint: true, steps: [step] };
  }

  _afterUndoRedo() {
    this._autoCompleting = false;
    this._autoCheckArmed = false;
    this._currentHint = null;
  }

  // ── hints ────────────────────────────────────────────────────────────────

  /** The hint as the app shows it: the run and the card it goes onto pulse (_hintCards). */
  _hintView(h) {
    const msg = scene.hintMessage(h);
    if (h.isGenericFreeCell) {
      // "park something in a free cell": nothing is highlighted
      return { kind: 'move', cards: [], from: null, to: null, generic: true, messageKey: msg.key, icon: msg.icon, sound: SOUNDS.hint };
    }
    const cards = [];
    const src = h.sourcePile;
    for (const c of h.cards) {
      const i = src.cards.indexOf(c);
      if (i >= 0) cards.push({ ref: this._ref(src), index: i });
    }
    const destTop = h.destinationPile.topCard;
    if (destTop != null && !h.cards.includes(destTop)) {
      cards.push({ ref: this._ref(h.destinationPile), index: h.destinationPile.length - 1 });
    }
    return {
      kind: 'move', cards, from: cards[0] ?? null, to: this._ref(h.destinationPile), generic: false,
      messageKey: msg.key, icon: msg.icon, sound: SOUNDS.hint,
    };
  }

  /**
   * The Hint button (_showHint): the hint to pulse (sound 'hint', haptic
   * hintShown, toast messageKey) or null. `hintStatus` says why: 'shown',
   * 'none' (haptic invalidMove + toast "noMovesAvailable", no sound),
   * 'limit' (the out-of-hints dialog), 'ignored' (won board). Allowed during
   * a demo and the cascade, like the app.
   */
  hint() {
    if (this.state.isGameWon) { this.hintStatus = 'ignored'; return null; }
    this.resetIdle();
    const r = scene.requestHint(this.state, this._session, this._limits);
    this.hintStatus = r.status;
    if (r.status !== 'shown') return null;
    this._currentHint = r.hint;
    return this._hintView(r.hint);
  }

  /** The app's idle delay: one free hint this long after the last reset. */
  get idleHintDelayMs() { return scene.IDLE_HINT_DELAY_MS; }
  /** How often the controller may poll idleHint() (any period works; it reads the clock). */
  get idleHintPollMs() { return 1000; }

  /**
   * Restarts the idle timer (_resetIdleTimer). The adapter does it itself on
   * a deal/restart, a tap, a drop, the Hint button and after an idle hint;
   * call it when the deal animation lands to match the app exactly. A resumed
   * game has no idle timer until the first tap or drop, like the app.
   */
  resetIdle() {
    this._idleAt = this._ms();
    this._idleArmed = scene.idleHintArmable(this.state, {
      isAutoCompleting: this._autoCompleting, replayActive: this._replayActive, autoHintEnabled: true,
    });
  }

  /**
   * The free idle hint (_showIdleHint): poll it (idleHintPollMs) while the
   * Auto-Hint setting is on. Returns a hint once idleHintDelayMs have passed
   * since the last reset — not when won, auto-completing, in a demo, or
   * with a hint already showing — then plays sound 'hint' and toasts
   * messageKey like the button, but costs nothing. Null otherwise.
   * @param {{autoHintEnabled?: boolean, hintShowing?: boolean}} [o]
   */
  idleHint({ autoHintEnabled = true, hintShowing = false } = {}) {
    if (!this._idleArmed || this._ms() - this._idleAt < scene.IDLE_HINT_DELAY_MS) return null;
    this._idleArmed = false; // the single-shot timer has fired
    // the timer's guard: when it fails, nothing happens and nothing re-arms
    if (this.state.isGameWon || this._currentHint != null || hintShowing || this._autoCompleting ||
      this._replayActive || !autoHintEnabled) {
      return null;
    }
    this.resetIdle(); // _showIdleHint re-arms before it looks for a move
    const h = this.state.getHint();
    if (h == null) return null; // nothing to show: no "no moves" toast for an idle board
    this._currentHint = h;
    return this._hintView(h);
  }

  /** The controller took the hint off the board (e.g. a toast was dismissed). */
  clearHint() { this._currentHint = null; }

  // ── auto-complete ────────────────────────────────────────────────────────

  /**
   * checkForAutoComplete: true only right after a PLAYER move (a tap or drop
   * step applied) when the board can finish — never after undo, redo or a
   * demo move, never during a demo. Setting on: start the cascade after
   * autoTiming.startDelayMs; off: the app's tap-to-finish banner starts it.
   */
  shouldStartAutoComplete() {
    return this._autoCheckArmed && !this._replayActive &&
      scene.shouldStartAutoComplete(this.state, this._autoCompleting);
  }

  /**
   * The cascade starts now (checkForAutoComplete with the setting on, or the
   * banner's tap): from here the board ignores input, as during the app's
   * 250 ms start delay; the first autoStep() follows after startDelayMs.
   * False when the board can't finish (nothing starts).
   */
  startAutoComplete() {
    if (this._autoCompleting) return true;
    if (this._replayActive || this.state.isGameWon || !this.state.canAutoComplete()) return false;
    this._autoCompleting = true;
    return true;
  }

  /**
   * One cascade card (_autoCompleteStep): kind 'auto', sound 'foundation' on
   * the ladder (a King ends the phrase), the fanfare on the last; no haptic
   * per card. Empty steps = finished (the app saves then). Input is ignored
   * while it runs; undo/redo stop it.
   */
  autoStep() {
    if (this.state.isGameWon || this._replayActive) {
      this._autoCompleting = false;
      return empty();
    }
    // a cascade only begins on a board that can finish (checkForAutoComplete)
    if (!this._autoCompleting && !this.state.canAutoComplete()) return empty();
    const next = scene.nextAutoCompleteMove(this.state);
    if (next == null) {
      this._autoCompleting = false;
      return empty();
    }
    this._autoCompleting = true;
    const pitch = this._peekRun();
    const wins = this._homeCount() === 51;
    const step = {
      kind: 'auto', sound: 'foundation', pitchStep: ladder(pitch), haptic: wins ? 'gameWin' : null,
      fanfare: wins ? 'win' : undefined, wins, applied: false,
      move: { from: { ref: this._ref(next.source), index: next.source.length - 1 }, to: this._ref(next.dest), ids: [next.card.id] },
      apply: () => {
        if (step.applied || next.source.topCard !== next.card) return;
        if (!this.state.moveCard(next.source, next.dest)) {
          this._autoCompleting = false;
          return;
        }
        step.applied = true;
        this._commitRun(pitch);
        if (next.card.rank === KING) this._resetFoundationRun();
        if (this.state.isGameWon) this._autoCompleting = false;
      },
    };
    return { ok: true, steps: [step] };
  }

  /**
   * Tap-to-skip (skipAutoComplete, armed autoTiming.skipArmMs after the
   * start): finishes the board at once (no history), with the fanfare — then
   * call recordWin().
   */
  autoSkip() {
    if (!this._autoCompleting || this.state.isGameWon) return ignored();
    const step = {
      kind: 'auto', sound: null, haptic: 'gameWin', fanfare: 'win', wins: true, applied: false,
      apply: () => {
        if (step.applied) return;
        step.applied = true;
        this._autoCompleting = false;
        this.state.autoCompleteGame();
      },
    };
    return { ok: true, steps: [step] };
  }

  /** Ends a running cascade without a move (the scene's cancel: leaving, a new deal). */
  stopAutoComplete() { this._autoCompleting = false; }

  /**
   * The cascade's timing (unscaled ms; the gaps scale with the speed
   * setting). Cards overlap: the next leaves gapMs(i) after card i started
   * its flight — the cascade does not wait for landings.
   */
  get autoTiming() {
    const t = scene.AUTO_COMPLETE_TIMING;
    return {
      startDelayMs: t.START_DELAY_MS, skipArmMs: t.SKIP_ARM_MS, flightMs: t.FLIGHT_MS,
      stepMs: t.FIRST_GAP_MS, firstGapMs: t.FIRST_GAP_MS, accel: t.ACCEL, minGapMs: t.MIN_GAP_MS,
      /** The gap after card i (0-based). */
      gapMs: (i) => Math.max(t.MIN_GAP_MS, t.FIRST_GAP_MS * t.ACCEL ** i),
    };
  }

  // ── Show Me How ──────────────────────────────────────────────────────────

  /** Normal deals with a line (dailies need ads on the web); not during a demo. */
  showMeHowOffered() {
    return this.mode === 'normal' && Array.isArray(this.dealInfo?.line) && this.dealInfo.line.length > 0 &&
      !this._replayActive;
  }

  replayNeedsRestart() { return scene.replayNeedsRestart(this.state); }
  replayLine() { return this.dealInfo?.line ?? null; }

  /**
   * Starts a demo (_beginSolutionReplay): the board becomes read-only. When
   * the player has moved, the returned plan restarts the deal first (with
   * the app's stats: an unfinished attempt counts as lost); else it is empty.
   */
  beginReplay() {
    if (!this.showMeHowOffered()) return ignored();
    this._replayActive = true;
    this._replayFoundationRun = 0;
    this._autoCompleting = false;
    this._autoCheckArmed = false;
    this._currentHint = null;
    this._idleArmed = false;
    if (!scene.replayNeedsRestart(this.state)) return empty();
    return { ok: true, steps: [this._restartStep()] };
  }

  /**
   * One solver move (_performReplayMove): one step, sound 'foundation' on
   * the demo's own ladder or 'place' / 'placeStack', no haptic; `fast` (the
   * endgame: replayTiming.fastFlightMs flight, fastCadenceMs pause). The app
   * commits a demo move when its flight lands (same board order). Not ok =
   * desync: end the demo (endReplay(false)).
   */
  replayPlan(lineEntry) {
    const fast = this.state.canAutoComplete();
    const resolved = scene.resolveSolutionMove(this.state, lineEntry);
    if (resolved == null) return { ok: false, steps: [], desync: true };
    // The executor's run (a cell's card, or a column's top `count` cards) is
    // exactly the run findCardSequence picks up from its first card, so the
    // commit is applySolutionStep's (moveCard / performSequenceMove).
    const seq = this.state.findCardSequence(resolved.cards[0]);
    if (seq == null || seq.sourcePile !== resolved.source || seq.cards.length !== resolved.cards.length) {
      return { ok: false, steps: [], desync: true };
    }
    return { ok: true, steps: [this._moveStep(seq, resolved.dest, { replay: true, fast })] };
  }

  get replayTiming() {
    const t = scene.REPLAY_TIMING;
    return { cadenceMs: t.CADENCE_MS, fastCadenceMs: t.FAST_CADENCE_MS, fastFlightMs: t.FAST_FLIGHT_MS, winHoldMs: t.WIN_HOLD_MS };
  }

  isReplayEndgame() { return this.state.canAutoComplete(); }

  /**
   * Ends a demo. Won: nothing is recorded for the demo's win; after
   * replayTiming.winHoldMs the returned restart plan hands the deal back —
   * then show the "watch again / play" chips. Not won (a desync): the demo
   * just stops, the board as it is.
   */
  endReplay(won) {
    if (won && this.state.isGameWon) {
      if (this._gameStartRecorded) this._gameEndRecorded = true;
      return { ok: true, steps: [this._restartStep({ endsReplay: true })] };
    }
    this._replayActive = false;
    return empty();
  }

  /** Stop → Restart from a paused demo (_restartFromPausedReplay): no second loss is recorded. */
  stopReplayAndRestart() {
    if (!this._replayActive) return ignored();
    this._gameEndRecorded = true;
    return { ok: true, steps: [this._restartStep({ endsReplay: true })] };
  }

  // ── win and stats ────────────────────────────────────────────────────────

  /**
   * _recordGameWin: once per won deal (null when already recorded, not
   * started, or a demo). A daily counts for engagement only and completes
   * the daily (dailyChallengeCompleted). New bests only for normal games.
   */
  recordWin() {
    const s = this.state;
    if (!s.isGameWon || this._gameEndRecorded || !this._gameStartRecorded) return null;
    this._gameEndRecorded = true;
    if (this._replayActive) return null;
    this._autoCompleting = false;
    const ss = this._session;
    const stars = starsForWin({ undoUsed: ss.undoUsedThisGame, hintUsed: ss.hintUsedThisGame, invalidMoveCount: this._invalidMoveCount });
    const timeSeconds = s.gameDuration;
    const best = this._stats.winIsNewBest({ elapsedSeconds: timeSeconds, score: s.score, isDailyChallenge: this._isDaily, isTimedGame: false });
    this._stats.recordGameWon({ timeSeconds, score: s.score, moves: s.moves, engagementOnly: this._isDaily });
    this._saveStats();
    if (this._isDaily) this._event('dailyChallengeCompleted', { timeSeconds, moves: s.moves, score: s.score });
    return {
      stars, newBestTime: best.time, newBestScore: best.score,
      timeSeconds, timeText: formatDuration(timeSeconds), moves: s.moves, score: s.score, scoreText: `${s.score}`,
    };
  }

  /** The statistics panel's numbers (FreeCellStatistics getters). */
  stats() {
    const st = this._stats;
    return {
      totalGamesPlayed: st.totalGamesPlayed, gamesWon: st.gamesWon, gamesLost: st.gamesLost,
      winPercentage: st.winPercentage, bestTimeSeconds: st.bestTimeSeconds, bestScore: st.bestScore,
      currentWinStreak: st.currentWinStreak, longestWinStreak: st.longestWinStreak,
      totalPlayTimeSeconds: st.totalPlayTimeSeconds, totalMoves: st.totalMoves,
      averageTimePerGame: st.averageTimePerGame, averageMovesPerGame: st.averageMovesPerGame,
      recentResults: st.recentResults,
      bestTimeFormatted: st.bestTimeFormatted, totalPlayTimeFormatted: st.totalPlayTimeFormatted,
      averageTimeFormatted: st.averageTimeFormatted,
    };
  }

  resetStats() {
    this._stats.resetStatistics();
    this._saveStats();
  }
}
