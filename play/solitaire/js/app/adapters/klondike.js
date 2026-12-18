/**
 * Klondike game adapter: the one surface the controller (js/main.js) and the
 * table use for Klondike (spec: _design/solitaire-adapter-SPEC.md, VM:
 * _design/solitaire-ui-ARCH.md "Table contract").
 *
 * Wraps the engine (js/engine/klondike.js, a proven port of the app's
 * SolitaireGameState) and the scene bookkeeping beside it (KlondikeSession in
 * js/engine/klondike-scene.js: stats calls, Vegas bank, undo/hint counters,
 * Show Me How). Every player action returns a Plan; nothing changes until the
 * controller calls each step's apply(), in order. Steps are split the way the
 * app shows them (the move lands, THEN the revealed card turns over), and each
 * carries the app's SoundService name for that moment.
 *
 * Step fields: kind, sound (SoundService method name, as js/ui/sound.js plays
 * it), pitchStep (foundation ladder note, for sound 'foundation'),
 * soundCount (Draw 3 plays one draw per card), soundGapMs, delayMs (a reveal
 * waits this long before turning over), fanfare ('win' when this step wins:
 * play it as the card lands), haptic (the app's HapticService name; the web
 * has no vibration), wins (true when the board is won after this step), and
 * apply().
 *
 * Pure module: no DOM, no storage, no timers. The controller owns the clocks.
 */
import { PileType } from '../../engine/common.js';
import { GameMode, SolitaireGameState, newGameFromLayout } from '../../engine/klondike.js';
import {
  KlondikeSession, IdleNudgeWatch, ScoringMode, dragSequence, canDropSequence, dropSequence, isTappable,
  tapTarget, willRevealCard, nextAutoCompleteMove, hintHighlightCards, idleNudgeHint, planSolutionMove,
  applySolutionStep, solutionNeedsRestart, allTableauCardsFaceUp, canShowMeHow, isResumableSave,
  MAX_AUTO_COMPLETE_STEPS, AUTO_COMPLETE_START_DELAY_MS, AUTO_COMPLETE_SKIP_ARM_MS, REPLAY_TIMING,
} from '../../engine/klondike-scene.js';
import { GameStatistics } from '../../engine/klondike-stats.js';

/** game_scene_mixin playFoundationPlacement: a foundation run ends after this gap (ms). */
const FOUNDATION_RUN_WINDOW_MS = 2500;
/** SoundService._foundationLadder has 8 notes. */
const LADDER_NOTES = 8;
/** solitaire_game_scene _tapRevealDelay / _dropRevealDelay (ms). */
const TAP_REVEAL_DELAY_MS = 70;
const DROP_REVEAL_DELAY_MS = 40;
/** LivelyMotion.drawStagger: Draw 3 cards (and their sounds) leave 70 ms apart. */
const DRAW_STAGGER_MS = 70;

const SAVE_VERSION = 1;
const TABLEAU_REFS = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const FOUNDATION_REFS = ['f0', 'f1', 'f2', 'f3'];

/** Dart formatDuration: "m:ss" (minutes unpadded). */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.trunc(seconds));
  return `${Math.trunc(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A Plan that changes nothing (a no-op the app ignores silently). */
const nothing = () => ({ ok: true, steps: [] });
/** The app's refusal of a tap or drop: the "no" shake / return with the invalid sound. */
const decline = () => ({ ok: false, steps: [], sound: 'invalid', haptic: 'invalidMove' });
/** A refused request the app answers with nothing (no shake, no sound). */
const refused = () => ({ ok: false, steps: [] });

/**
 * @param {{ now?: () => Date, stats?: { load(): object|null, save(json: object): void } }} [o]
 */
export function createAdapter({ now = () => new Date(), stats = null } = {}) {
  return new KlondikeAdapter({ now, stats });
}

export class KlondikeAdapter {
  constructor({ now, stats }) {
    this.game = 'klondike';
    this._now = now;
    this._statsStore = stats;
    this._stats = GameStatistics.fromJSON(stats?.load?.() ?? null);
    /** @type {SolitaireGameState|null} */
    this._state = null;
    /** @type {KlondikeSession|null} */
    this._session = null;
    this._mode = 'normal';
    this._dealInfo = null;
    this._scoringMode = ScoringMode.standard;
    this._vegasBank = 0;
    /** A card the model has turned up whose 'flip' step has not been applied yet (shown face down). */
    this._pendingFlip = null;
    /** Bumped by every change, so a stale plan step can't apply. */
    this._ver = 0;
    this._watch = new IdleNudgeWatch();
    this._autoActive = false;
    this._autoSteps = 0;
    this._replaying = false;
    this._replayRun = 0;
    this._runStep = 0;
    this._runAt = null;
  }

  // ── State access ──────────────────────────────────────────────────────

  /** The engine state (read only: tests and debugging). */
  get engine() { return this._state; }
  /** 'normal' | 'daily' */
  get mode() { return this._mode; }
  /** { seed, line?, flavour, dateSeed? } as given at deal time. */
  get dealInfo() { return this._dealInfo; }
  /** The deal's options: { drawMode, scoringMode }. */
  get options() {
    return { drawMode: this._state ? this._state.drawMode : 1, scoringMode: this._scoringMode };
  }
  /** The Vegas Cumulative bank after any settle (persist it in settings). */
  get vegasBank() { return this._session ? this._session.vegasBank : this._vegasBank; }
  get isWon() { return !!this._state && this._state.isGameWon; }
  /** The model's animation lock (never set by the app's Klondike scene). */
  get isAnimatingLocked() { return !!this._state && this._state.isAnimating; }
  /** True while Show Me How plays (all input is refused, like the app's AbsorbPointer). */
  get isReplaying() { return this._replaying; }
  get canRestart() { return !!this._state && this._state.canRestart && !this._replaying; }
  get canUndo() { return !!this._state && !this._replaying && !this._state.isGameWon && this._state.canUndo; }
  get canRedo() { return !!this._state && !this._replaying && !this._state.isGameWon && this._state.canRedo; }

  /**
   * Scoring display mode and bank, live (the app's setting applies at once).
   * @param {{ scoringMode?: number, vegasBank?: number }} o
   */
  setScoring({ scoringMode, vegasBank } = {}) {
    if (Number.isInteger(scoringMode)) this._scoringMode = scoringMode;
    if (Number.isInteger(vegasBank)) this._vegasBank = vegasBank;
    if (this._session) {
      if (Number.isInteger(scoringMode)) this._session.scoringMode = scoringMode;
      if (Number.isInteger(vegasBank)) this._session.vegasBank = vegasBank;
    }
  }

  _bump() { this._ver++; }

  _saveStats() {
    this._statsStore?.save?.(this._stats.toJSON());
  }

  /** Runs `fn` and saves the stats if it changed them. */
  _withStats(fn) {
    const before = JSON.stringify(this._stats.toJSON());
    const r = fn();
    if (JSON.stringify(this._stats.toJSON()) !== before) this._saveStats();
    return r;
  }

  _resetTransient() {
    this._pendingFlip = null;
    this._autoActive = false;
    this._autoSteps = 0;
  }

  // ── Deals and saves ───────────────────────────────────────────────────

  /**
   * A normal deal from the bank. opts: { drawMode: 1|3, scoringMode, vegasBank }.
   * Records "game started" (the app's fresh deal / New Game). Call abandon()
   * first when it replaces an unfinished deal (New Game).
   * @param {{seed: number, layout: {t: string[], s: string}, line?: number[][]}} deal
   */
  dealNormal(deal, { drawMode = 1, scoringMode, vegasBank } = {}) {
    if (Number.isInteger(scoringMode)) this._scoringMode = scoringMode;
    if (Number.isInteger(vegasBank)) this._vegasBank = vegasBank;
    else if (this._session) this._vegasBank = this._session.vegasBank;
    const g = newGameFromLayout(deal.layout, { mode: GameMode.normal, drawMode, seed: deal.seed, clock: this._now });
    const prev = this._session;
    this._state = g;
    this._mode = 'normal';
    this._dealInfo = { seed: deal.seed, flavour: drawMode === 3 ? 'k3' : 'k1' };
    if (drawMode === 1 && Array.isArray(deal.line)) this._dealInfo.line = deal.line;
    this._withStats(() => {
      if (prev && prev.mode === GameMode.normal) {
        // _newGame on the same table
        prev.scoringMode = this._scoringMode;
        prev.vegasBank = this._vegasBank;
        prev.solutionReplayActive = false;
        prev.newGameDealt(g);
      } else {
        this._session = new KlondikeSession({ mode: GameMode.normal, stats: this._stats,
          scoringMode: this._scoringMode, vegasBank: this._vegasBank });
        this._session.startFreshDeal(g);
      }
    });
    this._replaying = false;
    this._resetTransient();
    this._bump();
  }

  /**
   * A daily deal (always Draw 1, Standard score). opts.dateSeed = YYYYMMDD.
   * Normally a fresh table (_initializeGame). opts.todaysChallenge: the won
   * daily's Victory-panel "Today's Challenge" on the same table
   * (_playTodaysChallenge), which in the app keeps the undo/hint counters.
   * @param {{seed: number, layout: {t: string[], s: string}}} deal
   * @param {{ dateSeed: number, todaysChallenge?: boolean }} opts
   */
  dealDaily(deal, { dateSeed, todaysChallenge = false } = {}) {
    if (!Number.isInteger(dateSeed)) throw new TypeError('dealDaily needs opts.dateSeed (YYYYMMDD)');
    const g = newGameFromLayout(deal.layout, { mode: GameMode.dailyChallenge, dailySeed: dateSeed, clock: this._now });
    const prev = this._session;
    const prevWonDaily = todaysChallenge && prev && prev.mode === GameMode.dailyChallenge && this._state &&
      this._state.isGameWon;
    this._state = g;
    this._mode = 'daily';
    this._dealInfo = { seed: deal.seed, flavour: 'k', dateSeed };
    this._withStats(() => {
      if (prevWonDaily) {
        prev.solutionReplayActive = false;
        prev.todaysChallengeDealt(g);
      } else {
        this._session = new KlondikeSession({ mode: GameMode.dailyChallenge, stats: this._stats,
          scoringMode: this._scoringMode, vegasBank: this.vegasBank });
        this._session.startFreshDeal(g);
      }
    });
    this._replaying = false;
    this._resetTransient();
    this._bump();
  }

  /**
   * New Game over an unfinished started deal: the app records a loss and
   * settles the Vegas delta (normal games; a daily has no New Game).
   * Idempotent. Leaving the table is NOT an abandon in the app (it saves).
   * @returns {boolean} whether a loss was recorded
   */
  abandon() {
    if (!this._state || !this._session) return false;
    return this._withStats(() => this._session.abandonForNewGame(this._state));
  }

  /** Restart to the deal-time snapshot (records the abandoned attempt like the app). */
  restart() {
    if (!this.canRestart) return nothing();
    return this._plan([{
      kind: 'restart',
      sound: 'shuffleForDeal',
      dealTickSound: 'dealTick',
      haptic: 'dealTick',
      run: () => {
        this._withStats(() => this._session.restart(this._state));
        this._resetTransient();
      },
    }]);
  }

  /**
   * The save string: the app's save JSON (with the scene's undo/hint
   * counters, as the app stores them) plus the deal info and options.
   * null when the board is won (the app clears the save then).
   */
  save() {
    if (!this._state || !this._session) return null;
    const data = this._session.saveData(this._state);
    if (data == null) return null;
    return JSON.stringify({
      v: SAVE_VERSION,
      game: 'klondike',
      mode: this._mode,
      dealInfo: this._dealInfo,
      options: { scoringMode: this._scoringMode },
      state: data,
    });
  }

  /**
   * Resumes a save. False (and nothing changes) when it is corrupt, another
   * game's, or not resumable (a daily from another day). opts.dateSeed is
   * required for a daily (today's YYYYMMDD). opts.vegasBank and
   * opts.scoringMode are the player's current settings and win over the
   * save (the app reads both live); pass them after a page reload, or the
   * bank starts from 0.
   * @param {string} str
   * @param {{ mode: 'normal'|'daily', dateSeed?: number, vegasBank?: number, scoringMode?: number }} opts
   */
  load(str, { mode, dateSeed = null, vegasBank, scoringMode } = {}) {
    if (mode === 'daily' && !Number.isInteger(dateSeed)) throw new TypeError('load of a daily needs opts.dateSeed (YYYYMMDD)');
    let o;
    try {
      o = typeof str === 'string' ? JSON.parse(str) : str;
    } catch {
      return false;
    }
    if (!o || o.v !== SAVE_VERSION || o.game !== 'klondike' || o.mode !== mode) return false;
    const gm = mode === 'daily' ? GameMode.dailyChallenge : GameMode.normal;
    if (!isResumableSave(o.state, gm, { todaySeed: dateSeed })) return false;
    const g = SolitaireGameState.fromJSON(o.state, gm, { clock: this._now });
    if (!g) return false;
    if (Number.isInteger(scoringMode)) this._scoringMode = scoringMode;
    else if (Number.isInteger(o.options?.scoringMode)) this._scoringMode = o.options.scoringMode;
    if (Number.isInteger(vegasBank)) this._vegasBank = vegasBank;
    else if (this._session) this._vegasBank = this._session.vegasBank;
    this._state = g;
    this._mode = mode;
    this._dealInfo = o.dealInfo ?? { seed: g.normalGameSeed };
    this._session = new KlondikeSession({ mode: gm, stats: this._stats, scoringMode: this._scoringMode,
      vegasBank: this._vegasBank });
    this._session.resumeSave(g);
    this._replaying = false;
    this._resetTransient();
    this._bump();
    return true;
  }

  // ── View ──────────────────────────────────────────────────────────────

  _cardsVm(pile) {
    return pile.cards.map((c) => ({ id: c.id, up: c.isFlipped && c !== this._pendingFlip }));
  }

  /** The table's view model (ARCH "Table contract"). */
  vm() {
    const g = this._state;
    if (!g) return { game: 'klondike', piles: [], wasteFan: 3, stockEmptyIcon: 'recycle', doneCount: 0 };
    const piles = [
      { ref: 'stock', kind: 'stock', cards: this._cardsVm(g.stockPile) },
      { ref: 'waste', kind: 'waste', cards: this._cardsVm(g.wastePile) },
      ...g.foundationPiles.map((p, i) => ({ ref: FOUNDATION_REFS[i], kind: 'foundation', cards: this._cardsVm(p) })),
      ...g.tableauPiles.map((p, i) => ({ ref: TABLEAU_REFS[i], kind: 'tableau', cards: this._cardsVm(p) })),
    ];
    // The app fans the waste's top three in BOTH draw modes
    // (CardPileWidget._buildWasteFanCards, GameConstants.maxVisibleWasteCards).
    return { game: 'klondike', piles, wasteFan: 3, stockEmptyIcon: 'recycle', doneCount: 0 };
  }

  /**
   * The HUD (_buildHud): Score (Vegas money in Vegas modes on normal games)
   * · the clock · Moves. timeText is the app's formatDuration.
   */
  hud() {
    const g = this._state;
    if (!g) return { items: [], seconds: 0, timeText: formatDuration(0) };
    return {
      items: [
        { key: 'score', labelKey: 'score', value: this._session.scoreDisplay(g) },
        { key: 'moves', labelKey: 'hudMoves', value: `${g.moves}` },
      ],
      seconds: g.elapsedSeconds,
      timeText: formatDuration(g.elapsedSeconds),
      modeLine: this._mode === 'daily' ? 'daily' : null,
    };
  }

  /** One second of play (the app's 1 s timer; the model ignores it once won). */
  tick() {
    if (!this._state) return;
    this._state.incrementTimer();
  }

  // ── Plans ─────────────────────────────────────────────────────────────

  /** Wraps step specs into a Plan whose steps apply in order, once, on the state they were made for. */
  _plan(specs, ok = true) {
    const base = this._ver;
    const steps = specs.map((spec, i) => {
      const { run, ...info } = spec;
      const step = { ...info };
      step.apply = () => {
        if (this._ver !== base + i) throw new Error('Klondike plan step applied out of order or on a changed board');
        run();
        this._ver = base + i + 1;
      };
      return step;
    });
    return { ok, steps };
  }

  _pileOfRef(ref) {
    const g = this._state;
    if (!g) return null;
    if (ref === 'stock') return g.stockPile;
    if (ref === 'waste') return g.wastePile;
    let i = FOUNDATION_REFS.indexOf(ref);
    if (i !== -1) return g.foundationPiles[i];
    i = TABLEAU_REFS.indexOf(ref);
    if (i !== -1) return g.tableauPiles[i];
    return null;
  }

  _refOfPile(pile) {
    const g = this._state;
    if (pile === g.stockPile) return 'stock';
    if (pile === g.wastePile) return 'waste';
    let i = g.foundationPiles.indexOf(pile);
    if (i !== -1) return FOUNDATION_REFS[i];
    i = g.tableauPiles.indexOf(pile);
    if (i !== -1) return TABLEAU_REFS[i];
    return null;
  }

  /** The player's foundation ladder note (playFoundationPlacement), without committing it. */
  _peekRunStep() {
    const t = this._now().getTime();
    if (this._runAt == null || t - this._runAt > FOUNDATION_RUN_WINDOW_MS) return 0;
    return this._runStep + 1;
  }

  _commitRunStep(step) {
    this._runStep = step;
    this._runAt = this._now().getTime();
  }

  _resetRun() {
    this._runStep = 0;
    this._runAt = null;
  }

  /**
   * The landing of a player move (_landingFeedback): its sound, haptic and
   * fanfare, worked out now; the ladder is committed when it applies.
   */
  _landingSpec(destination, cardCount, run, { winsAfter, suitDoneAfter }) {
    const home = destination.type === PileType.foundation;
    const spec = { kind: home ? 'toFoundation' : 'move' };
    if (home) {
      const pitch = this._peekRunStep();
      spec.sound = 'foundation';
      spec.pitchStep = Math.min(pitch, LADDER_NOTES - 1);
      spec.run = () => { run(); this._commitRunStep(pitch); };
    } else {
      spec.sound = cardCount === 1 ? 'place' : 'placeStack';
      spec.run = () => { run(); this._resetRun(); };
    }
    spec.haptic = winsAfter ? 'gameWin' : suitDoneAfter ? 'suitCompleted' : home ? 'foundationPlacement' : 'cardDrop';
    if (winsAfter) {
      spec.fanfare = 'win';
      spec.wins = true;
    }
    return spec;
  }

  /**
   * The steps of a committed tableau/waste/foundation move: the move lands,
   * then (if it uncovered one) the face-down card turns over.
   */
  _moveSpecs(sourcePile, firstCard, cardCount, destination, commit, revealDelayMs) {
    const g = this._state;
    const moveStartIndex = sourcePile.cards.indexOf(firstCard);
    const willFlip = willRevealCard(sourcePile, moveStartIndex);
    const revealed = willFlip ? sourcePile.cards[moveStartIndex - 1] : null;
    // Will this move win, or finish a suit? (one card can only add one)
    const home = destination.type === PileType.foundation;
    const suitDoneAfter = home && destination.length === 12;
    const winsAfter = home && suitDoneAfter &&
      g.foundationPiles.filter((p) => p !== destination).every((p) => p.length === 13);
    const from = this._refOfPile(sourcePile);
    const to = this._refOfPile(destination);
    const ids = sourcePile.cards.slice(moveStartIndex, moveStartIndex + cardCount).map((c) => c.id);
    const specs = [];
    const landing = this._landingSpec(destination, cardCount, () => {
      const moved = commit();
      if (!moved) throw new Error('Klondike: the model refused a planned move');
      if (revealed) this._pendingFlip = revealed;
      this._afterPlayerMove();
    }, { winsAfter, suitDoneAfter });
    specs.push({ ...landing, from, to, cards: ids });
    if (revealed) {
      specs.push({
        kind: 'flip',
        sound: 'flip',
        delayMs: revealDelayMs,
        ref: from,
        index: moveStartIndex - 1,
        run: () => { if (this._pendingFlip === revealed) this._pendingFlip = null; },
      });
    }
    return specs;
  }

  _afterPlayerMove() {
    this._autoActive = false;
  }

  /** Whether input is refused right now (replay, won board, no game). */
  _inputBlocked() {
    return !this._state || this._replaying || this._state.isGameWon;
  }

  /**
   * Tap-to-move (_handleTapWithAnimation). index -1 = an empty pile (does
   * nothing in Klondike; the stock goes through stock()). A tap on a card
   * the app doesn't make tappable does nothing. No destination → ok:false
   * (the app's "no" shake + invalid sound; it counts for the stars).
   */
  tap(ref, index) {
    if (this._inputBlocked()) return nothing();
    if (ref === 'stock') return this.stock();
    const pile = this._pileOfRef(ref);
    if (!pile || index < 0 || !isTappable(this._state, pile, index)) return nothing();
    const card = pile.cards[index];
    const target = tapTarget(this._state, card);
    if (target == null) {
      this._session.invalidMoveCountThisGame++;
      return decline();
    }
    if (target.sequence.sourcePile !== pile) return nothing();
    const { sequence, destination } = target;
    return this._plan(this._moveSpecs(pile, sequence.cards[0], sequence.cards.length, destination,
      () => this._session.tap(this._state, card, pile).moved, TAP_REVEAL_DELAY_MS));
  }

  /**
   * The stock tap: draw (Draw 1: one card; Draw 3: up to three, one draw
   * sound each, 70 ms apart) or, on an empty stock, recycle the waste.
   * Both empty: nothing (the app only ticks a haptic).
   */
  stock() {
    if (this._inputBlocked()) return nothing();
    const g = this._state;
    if (g.stockPile.isEmpty) {
      if (g.wastePile.isEmpty) return { ok: true, steps: [], haptic: 'cardFlip' };
      return this._plan([{
        kind: 'recycle', sound: 'recycle', haptic: 'cardDrop',
        run: () => { g.flipStockCard(); this._afterPlayerMove(); },
      }]);
    }
    const n = Math.min(Math.max(g.drawMode, 1), g.stockPile.length);
    const stock = g.stockPile.cards;
    const ids = [];
    for (let i = 1; i <= n; i++) ids.push(stock[stock.length - i].id);
    return this._plan([{
      kind: 'draw', sound: 'draw', soundCount: n, soundGapMs: DRAW_STAGGER_MS, haptic: 'cardDrop', cards: ids,
      run: () => { g.flipStockCard(); this._afterPlayerMove(); },
    }]);
  }

  /** Whether the run at (ref, index) can be picked up. */
  canDrag(ref, index) {
    if (this._inputBlocked()) return false;
    const pile = this._pileOfRef(ref);
    return !!pile && pile.type !== PileType.stock && isTappable(this._state, pile, index);
  }

  /** _canDropSequence: the gold glow, a direct drop and the magnet all ask this. */
  canDrop(fromRef, index, toRef) {
    if (!this.canDrag(fromRef, index)) return false;
    const from = this._pileOfRef(fromRef);
    const to = this._pileOfRef(toRef);
    if (!to || to === from) return false;
    return canDropSequence(dragSequence(from, index), to);
  }

  /** A drop (_handleCardSequenceDrop). A refused drop → ok:false (return + invalid sound). */
  drop(fromRef, index, toRef) {
    if (this._inputBlocked()) return nothing();
    if (!this.canDrop(fromRef, index, toRef)) return decline();
    const from = this._pileOfRef(fromRef);
    const to = this._pileOfRef(toRef);
    const seq = dragSequence(from, index);
    return this._plan(this._moveSpecs(from, seq.cards[0], seq.cards.length, to,
      () => dropSequence(this._state, seq, to).moved, DROP_REVEAL_DELAY_MS));
  }

  /** Undo (handleUndo): refused on a won board or during a replay. */
  undo() {
    if (!this.canUndo) return nothing();
    return this._plan([{
      kind: 'undo', sound: 'undo', haptic: 'undoRedo',
      run: () => {
        if (!this._session.undo(this._state)) throw new Error('Klondike: undo refused');
        this._resetTransient();
      },
    }]);
  }

  /** Redo (handleRedo): the app plays the undo sound for both. A redo may win. */
  redo() {
    if (!this.canRedo) return nothing();
    const willWin = (() => {
      const m = this._state.redoHistory[this._state.redoHistory.length - 1];
      return m.toPile.type === PileType.foundation && m.toPile.length === 12 &&
        this._state.foundationPiles.filter((p) => p !== m.toPile).every((p) => p.length === 13);
    })();
    return this._plan([{
      kind: 'redo', sound: 'undo', haptic: 'undoRedo', wins: willWin || undefined,
      fanfare: willWin ? 'win' : undefined,
      run: () => {
        if (!this._session.redo(this._state)) throw new Error('Klondike: redo refused');
        this._resetTransient();
      },
    }]);
  }

  /** A Hint in the adapter's shape (the cards to pulse per _hintCards, and where). */
  _hintVm(h) {
    if (h == null) return null;
    const g = this._state;
    const at = (c) => {
      for (const pile of [g.stockPile, g.wastePile, ...g.foundationPiles, ...g.tableauPiles]) {
        const i = pile.cards.indexOf(c);
        if (i !== -1) return { ref: this._refOfPile(pile), index: i };
      }
      return null;
    };
    const kind = h.isStockReset ? 'recycle' : h.isStockFlip ? 'draw' : 'move';
    const cards = hintHighlightCards(h).map(at).filter(Boolean);
    const from = kind === 'recycle' ? { ref: 'stock', index: -1 } : at(h.cards[0]);
    // A draw's "destination" (the waste) is not where anything lands; a
    // recycle pulses the empty stock slot.
    const to = kind === 'move' ? this._refOfPile(h.destinationPile) : kind === 'recycle' ? 'stock' : null;
    return { kind, cards, from, to };
  }

  /**
   * The Hint button (_showHint): the hint (free repeat until a move), or
   * null → the app shows "No moves available" (noMovesAvailable) with an
   * invalid-move haptic and no sound. A hint plays sound 'hint'.
   */
  hint() {
    if (this._inputBlocked()) return null;
    const { hint } = this._session.requestHint(this._state);
    const h = this._hintVm(hint);
    if (h) h.sound = 'hint';
    return h;
  }

  /** The idle watch's tick period (game_scene_mixin _idleTick). */
  get idleHintDelayMs() { return IdleNudgeWatch.TICK_MS; }

  /**
   * The free idle nudge (showIdleNudge): call every idleHintDelayMs while
   * the table is playable and Auto-Hint is on. Returns a hint only when the
   * app would nudge (4 quiet ticks ≈ 8 s, at most 3 per stall); no sound,
   * no hint spent.
   * @param {{ hintShowing?: boolean, cardMoving?: boolean, autoHintEnabled?: boolean }} [o]
   */
  idleHint({ hintShowing = false, cardMoving = false, autoHintEnabled = true } = {}) {
    if (!this._state) return null;
    const fire = this._watch.tick({ moves: this._state.moves, isGameWon: this._state.isGameWon, autoHintEnabled });
    if (!fire) return null;
    return this._hintVm(idleNudgeHint(this._state, {
      isMovingCard: cardMoving,
      solutionReplayActive: this._replaying,
      currentHint: hintShowing ? {} : null,
    }));
  }

  // ── Auto-complete ─────────────────────────────────────────────────────

  /**
   * checkForAutoComplete: ask after a tap, a drop or a stock DRAW (the app
   * does not check after a recycle, undo or redo); never true during a
   * replay. With the Auto-Complete setting off the app shows the tappable
   * "auto-complete available" pill instead and starts on its tap.
   */
  shouldStartAutoComplete() {
    const g = this._state;
    return !!g && !this._replaying && !this._autoActive && g.canAutoComplete() && !g.isGameWon;
  }

  /** The app's cascade timing (LivelyMotion; scale by the animation-speed setting). */
  get autoTiming() {
    return {
      startDelayMs: AUTO_COMPLETE_START_DELAY_MS,
      firstGapMs: 110,
      accel: 0.88,
      minGapMs: 42,
      flightMs: 280,
      skipArmMs: AUTO_COMPLETE_SKIP_ARM_MS,
      maxSteps: MAX_AUTO_COMPLETE_STEPS,
    };
  }

  /**
   * One card of the cascade (autoCompleteGameAnimated): the lowest card that
   * can go home. Its note is the rank's (rank * 6 ~/ 13), no haptic; the
   * last one plays the win fanfare. Empty steps = the cascade is over.
   */
  autoStep() {
    const g = this._state;
    if (!this._autoActive) this._autoSteps = 0; // a new cascade (checkForAutoComplete resets the count)
    if (!g || this._replaying || g.isGameWon || !g.canAutoComplete() || this._autoSteps >= MAX_AUTO_COMPLETE_STEPS) {
      this._autoActive = false;
      return nothing();
    }
    const next = nextAutoCompleteMove(g);
    if (next == null) {
      this._autoActive = false;
      return nothing();
    }
    this._autoActive = true;
    const dest = next.destPile;
    const winsAfter = dest.length === 12 && g.foundationPiles.filter((p) => p !== dest).every((p) => p.length === 13);
    const spec = {
      kind: 'auto',
      sound: 'foundation',
      pitchStep: Math.trunc((next.card.rank * 6) / 13),
      from: this._refOfPile(next.sourcePile),
      to: this._refOfPile(dest),
      cards: [next.card.id],
      run: () => {
        if (!g.moveCard(next.sourcePile, dest)) throw new Error('Klondike: auto-complete move refused');
        this._autoSteps++;
        if (g.isGameWon || !g.canAutoComplete()) this._autoActive = false;
      },
    };
    if (winsAfter) {
      spec.fanfare = 'win';
      spec.wins = true;
    }
    return this._plan([spec]);
  }

  /** Tap-to-skip (skipAutoComplete, after autoTiming.skipArmMs): every card home at once. */
  autoSkip() {
    const g = this._state;
    if (!g || g.isGameWon || this._replaying || !g.canAutoComplete()) return nothing();
    return this._plan([{
      kind: 'auto',
      fanfare: 'win',
      wins: true,
      run: () => {
        g.autoCompleteGame();
        this._autoActive = false;
        this._pendingFlip = null;
      },
    }]);
  }

  // ── Show Me How ───────────────────────────────────────────────────────

  /** The Play menu's row: normal Draw 1 deals with a line (dailies need ads: not on the web). */
  showMeHowOffered() {
    return !!this._state && this._mode === 'normal' && canShowMeHow(this._state) &&
      Array.isArray(this._dealInfo?.line) && !this._replaying;
  }

  replayNeedsRestart() { return !!this._state && solutionNeedsRestart(this._state); }

  replayLine() { return Array.isArray(this._dealInfo?.line) ? this._dealInfo.line : null; }

  /** _runSolutionReplay's cadence (scale by the animation-speed setting). */
  get replayTiming() { return { ...REPLAY_TIMING }; }

  /** Endgame fast-forward: every tableau card is face up (110 ms cadence, instant draws). */
  isReplayEndgame() { return !!this._state && allTableauCardsFaceUp(this._state); }

  /**
   * Starts a demo (_beginSolutionReplay): input is refused from now on. A
   * touched board is restarted first, through the same restart the player
   * gets (the abandoned attempt is recorded as a loss): apply the returned
   * Plan (empty when the board is fresh), then play replayPlan per line move.
   */
  beginReplay() {
    if (!this.showMeHowOffered()) return refused();
    this._replaying = true;
    this._session.solutionReplayActive = true;
    this._replayRun = 0;
    this._resetTransient();
    if (!solutionNeedsRestart(this._state)) return nothing();
    return this._plan([{
      kind: 'restart', sound: 'shuffleForDeal', dealTickSound: 'dealTick', haptic: 'dealTick',
      run: () => {
        this._withStats(() => this._session.restart(this._state));
        this._resetTransient();
      },
    }]);
  }

  /**
   * One solver move as the app plays it (_performSolutionMove): draws and
   * recycles until the card surfaces, then the move, then the reveal. Sounds:
   * draw / recycle / the replay's own foundation run (0, 1, 2 … reset by any
   * other move) / place / placeStack / flip. ok:false = the line no longer
   * fits the board: apply the steps returned (the app had done them) and stop.
   * @param {number[]} lineEntry [type, card, fromCol, toCol, count, foundation]
   */
  replayPlan(lineEntry) {
    const g = this._state;
    if (!g || g.isGameWon) return refused();
    const { ok, steps } = planSolutionMove(g, lineEntry);
    const specs = [];
    let run = this._replayRun;
    for (const st of steps) {
      if (st.op === 'draw' || st.op === 'recycle') {
        specs.push({ kind: st.op, sound: st.op, run: () => { if (!applySolutionStep(g, st)) throw new Error('Klondike: replay step refused'); } });
        continue;
      }
      const toPile = g.foundationPiles[st.to.index];
      const home = st.to.type === PileType.foundation;
      const fromRef = st.from.type === PileType.waste ? 'waste' : TABLEAU_REFS[st.from.index];
      const toRef = home ? FOUNDATION_REFS[st.to.index] : TABLEAU_REFS[st.to.index];
      const myRun = home ? run : 0;
      run = home ? run + 1 : 0;
      // draws before it in this plan never touch the tableau
      const flipIndex = st.from.type === PileType.tableau
        ? g.tableauPiles[st.from.index].length - Math.max(1, st.count) - 1 : -1;
      // won after this move? (planned on a copy: every foundation full)
      const spec = {
        kind: home ? 'toFoundation' : 'move',
        sound: home ? 'foundation' : st.count <= 1 ? 'place' : 'placeStack',
        from: fromRef,
        to: toRef,
        run: () => {
          const fromPile = st.from.type === PileType.waste ? g.wastePile : g.tableauPiles[st.from.index];
          const idx = fromPile.length - Math.max(1, st.count);
          const revealed = st.willFlip ? fromPile.cards[idx - 1] : null;
          if (!applySolutionStep(g, st)) throw new Error('Klondike: replay step refused');
          if (revealed) this._pendingFlip = revealed;
          this._replayRun = home ? myRun + 1 : 0;
        },
      };
      if (home) spec.pitchStep = Math.min(myRun, LADDER_NOTES - 1);
      if (home && toPile && toPile.length === 12 &&
          g.foundationPiles.filter((p) => p !== toPile).every((p) => p.length === 13)) {
        spec.wins = true;
        spec.fanfare = 'win';
      }
      specs.push(spec);
      if (st.willFlip) {
        specs.push({
          kind: 'flip', sound: 'flip', delayMs: TAP_REVEAL_DELAY_MS, ref: fromRef, index: flipIndex,
          run: () => { this._pendingFlip = null; },
        });
      }
    }
    return this._plan(specs, ok);
  }

  /**
   * Ends a demo. outcome:
   *  - true / 'won': the demo won (nothing is recorded: a demo's win is not
   *    the player's); after the app's 1.2 s hold apply the returned Plan,
   *    which restarts the deal and hands it back (then show watch-again / play);
   *  - 'restart': Restart from the paused demo (no second loss);
   *  - false / 'stopped': the line failed; the board stays as it is.
   */
  endReplay(outcome) {
    if (!this._replaying) return nothing();
    const won = outcome === true || outcome === 'won';
    if (won || outcome === 'restart') {
      // won: _recordGameWin's demo branch only latches the end; Restart from
      // a paused demo: _restartFromPausedReplay latches it too (no 2nd loss)
      if (won) this._session.recordWin(this._state);
      else this._session.gameEndRecorded = true;
      return this._plan([{
        kind: 'restart', sound: 'shuffleForDeal', dealTickSound: 'dealTick', haptic: 'dealTick',
        run: () => {
          this._withStats(() => this._session.restart(this._state));
          this._session.solutionReplayActive = false;
          this._replaying = false;
          this._resetTransient();
        },
      }]);
    }
    this._session.solutionReplayActive = false;
    this._replaying = false;
    this._pendingFlip = null;
    this._bump();
    return nothing();
  }

  // ── Win and statistics ────────────────────────────────────────────────

  /**
   * The app's win bookkeeping (_recordGameWin), once per won deal: settles
   * Vegas, records the win in the stats. null if already recorded (or
   * during a demo: endReplay handles that). scoreText / timeText are the
   * Victory panel's values.
   */
  recordWin() {
    const g = this._state;
    if (!g || !g.isGameWon || this._replaying) return null;
    const r = this._withStats(() => this._session.recordWin(g));
    if (r == null || r.replay) return null;
    return {
      stars: r.stars,
      newBestTime: r.newBestTime,
      newBestScore: r.newBestScore,
      timeSeconds: g.elapsedSeconds,
      timeText: formatDuration(g.elapsedSeconds),
      moves: g.moves,
      score: g.score,
      scoreText: this._session.scoreDisplay(g),
    };
  }

  /** The statistics panel's numbers (GameStatistics getters; the app keeps one set for both draw modes). */
  stats() {
    const s = this._stats;
    return {
      totalGamesPlayed: s.totalGamesPlayed,
      gamesWon: s.gamesWon,
      gamesLost: s.gamesLost,
      winPercentage: s.winPercentage,
      bestTimeSeconds: s.bestTimeSeconds,
      bestTimeFormatted: s.bestTimeFormatted,
      bestScore: s.bestScore,
      currentWinStreak: s.currentWinStreak,
      longestWinStreak: s.longestWinStreak,
      totalPlayTimeSeconds: s.totalPlayTimeSeconds,
      totalPlayTimeFormatted: s.totalPlayTimeFormatted,
      totalMoves: s.totalMoves,
      averageTimePerGame: s.averageTimePerGame,
      averageTimeFormatted: s.averageTimeFormatted,
      averageMovesPerGame: s.averageMovesPerGame,
      recentResults: s.recentResults,
    };
  }

  resetStats() {
    this._stats.resetStatistics();
    this._saveStats();
  }
}
