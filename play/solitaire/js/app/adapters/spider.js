/**
 * Spider game adapter: the one surface the controller (js/main.js) drives for
 * Spider, per _design/solitaire-adapter-SPEC.md. It wraps the engine
 * (engine/spider.js, the port of spider_game_state.dart), the screen's game
 * logic (engine/spider-scene.js, from spider_game_scene.dart) and the
 * bookkeeping the app's scene keeps beside the model: per-game counters
 * (stars), the stats calls in the app's order, auto-complete and Show Me How
 * state, the foundation pitch ladder.
 *
 * Plans: an action returns a Plan whose steps change NOTHING until the
 * controller calls each step's apply() in order. The adapter learns which
 * steps an action makes by playing it on a copy of the game first; each
 * apply() then plays the same primitive on the real game, in the app's
 * visual order: a move lands → the card it uncovered turns → a K→A run it
 * finished goes home (→ the card under the run turns). Between a move and its
 * flip step the VM still shows the uncovered card face down, so the table can
 * animate the turn as its own step. Steps carry the app's sound for that
 * moment (SoundService method names; see STEP_SOUNDS below).
 *
 * Step fields (as the Klondike and FreeCell adapters): kind, sound,
 * soundAt ('land' = at touch-down, 'start' = as the step begins), pitchStep
 * (the foundation ladder note, set by apply() for sound 'foundation'),
 * cardSound / turnSound (a stock row: dealTick per card landing, one flip as
 * the row turns), fanfare ('win' on the step that wins: the app plays only
 * the win sound there), wins, haptic (the app's HapticService name; the web
 * has no vibration), fast (Show Me How's short flight), apply().
 * Plans: {ok, steps}. A decline (the app's "no") is {ok:false, steps:[],
 * sound:'invalid', haptic:'invalidMove', failure?, shake?}; an action the app
 * ignores is {ok:false, steps:[], ignored:true} (no sound, no shake).
 *
 * Pure module: no DOM, no storage (stats go through the injected store), no
 * timers (the controller paces steps with autoTiming / replayTiming).
 */
import { SpiderGameState, SpiderGameMode, SpiderSuitCount } from '../../engine/spider.js';
import * as Scene from '../../engine/spider-scene.js';
import { SpiderStatistics } from '../../engine/spider-stats.js';

/** Suit count (1, 2, 4) ↔ the engine's SpiderSuitCount index. */
const SUITS_TO_INDEX = Object.freeze({ 1: SpiderSuitCount.oneSuit, 2: SpiderSuitCount.twoSuits, 4: SpiderSuitCount.fourSuits });
const INDEX_TO_SUITS = Object.freeze([1, 2, 4]);
const FLAVOURS = Object.freeze(['s1', 's2', 's4']);

/** game_scene_mixin.dart _runWindow: a later home run restarts the pitch ladder. */
const FOUNDATION_RUN_WINDOW_MS = 2500;

/**
 * The app's sound for each step (SoundService method names):
 *  move / auto (merge): place (1 card) | placeStack (a run), at touch-down
 *  flip:     flip (the uncovered card turning)
 *  runHome:  suitComplete (= the win file) | foundation + pitchStep during
 *            auto-complete (the ladder) | the run that wins: no sound, fanfare 'win'
 *  deal:     dealTick per card as it lands, and one flip as the row turns
 *  undo/redo: undo (the app plays undo() for both)
 *  restart:  shuffleForDeal, then dealTick per card
 */
export const STEP_SOUNDS = Object.freeze({
  place: 'place', placeStack: 'placeStack', flip: 'flip', suitComplete: 'suitComplete',
  foundation: 'foundation', win: 'win', dealTick: 'dealTick', undo: 'undo',
  shuffleForDeal: 'shuffleForDeal', invalid: 'invalid', hint: 'hint',
});

/** Auto-complete pacing (game_scene_mixin + LivelyMotion), in ms. */
const AUTO_TIMING = Object.freeze({
  /** checkForAutoComplete → first step */
  startDelayMs: 250,
  /** the first gap between steps (then gapMs(step)) */
  stepMs: 110,
  /** gap before step n: firstGapMs · accel^(n-1), never below minGapMs */
  firstGapMs: 110,
  accel: 0.88,
  minGapMs: 42,
  /** a merge's flight */
  flightMs: 280,
  /** taps skip the finish only after this grace */
  skipArmMs: 1000,
  maxSteps: Scene.MAX_AUTO_COMPLETE_STEPS,
  /** _autoGap(step), step counted from 1 */
  gapMs(step) {
    const ms = 110 * Math.pow(0.88, Math.max(step - 1, 0));
    return Math.max(Math.round(ms), 42);
  },
});

/** Show Me How pacing (_runSolutionReplay / _dealRowFromStock), in ms. */
const REPLAY_TIMING = Object.freeze({
  /** gap after a move: 1-/2-suit, 4-suit, and the endgame fast-forward */
  gapMs: Scene.REPLAY_PACE.gapMs,
  fourSuitGapMs: Scene.REPLAY_PACE.fourSuitGapMs,
  endgameGapMs: Scene.REPLAY_PACE.endgameGapMs,
  /** a move's flight when `fast` (4 suits, or the endgame) */
  fastFlightMs: Scene.REPLAY_PACE.fastFlightMs,
  /** a fast stock row: flight and per-card stagger */
  fastDealFlightMs: 110,
  fastDealStaggerMs: 20,
  /** the won board shows this long before the deal is handed back */
  handBackMs: Scene.REPLAY_PACE.handBackMs,
  // the same values under the FreeCell adapter's names (cadenceMs is the
  // 1-/2-suit pace; 4 suits use fourSuitGapMs — every replayPlan carries its
  // own gapAfterMs anyway)
  cadenceMs: Scene.REPLAY_PACE.gapMs,
  fastCadenceMs: Scene.REPLAY_PACE.endgameGapMs,
  winHoldMs: Scene.REPLAY_PACE.handBackMs,
});

const refOfCol = (c) => `t${c}`;

/** 't3' → 3; anything else → -1. */
function colOfRef(ref) {
  const m = /^t(\d)$/.exec(ref ?? '');
  return m ? Number(m[1]) : -1;
}

/** MoveFailureInfo → the spec's failure shape. */
const failureOf = (info) => (info == null ? undefined
  : { titleKey: info.titleKey, messageKey: info.messageKey, args: info.messageArgs ?? null, type: info.type });

/** formatDuration (game_scene_mixin): m:ss, minutes unbounded. */
function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** A plan that changes nothing and makes the app do nothing (no sound, no shake). */
const ignored = () => ({ ok: false, ignored: true, steps: [] });
/** The app's "no": the invalid sound (+ shake for a tap; a drop glides home). */
const decline = (extra = {}) => ({ ok: false, steps: [], sound: 'invalid', haptic: 'invalidMove', ...extra });

/**
 * @param {{ now?: () => Date, stats: { load(): object|null, save(json: object): void },
 *   events?: (name: string, data?: object) => void }} o
 *   events (optional): the app's daily-challenge bookkeeping, which lives
 *   outside the adapter — 'dailyAttemptStarted', 'dailyChallengeFailed',
 *   'dailyChallengeCompleted' {timeSeconds, moves, score} — fired where the
 *   app's scene calls its SpiderDailyChallengeService.
 */
export function createAdapter({ now = () => new Date(), stats, events = null } = {}) {
  return new SpiderAdapter({ now, stats, events });
}

class SpiderAdapter {
  constructor({ now, stats, events }) {
    this.game = 'spider';
    this._now = now;
    this._store = stats;
    this._events = events;
    this._stats = null;
    this.state = new SpiderGameState({ now });
    this.counters = new Scene.SpiderSceneCounters();
    this._dealInfo = null;
    this._options = { suits: 1 };
    // the scene's flags (game_scene_mixin / spider_game_scene)
    this._gameStartRecorded = false;
    this._gameEndRecorded = false;
    this._replaying = false;
    this._autoActive = false;
    this._autoCount = 0;
    // the foundation pitch ladder (playFoundationPlacement)
    this._ladder = 0;
    this._ladderAt = null;
    /** cards shown face down until their flip step (visual only) */
    this._faceDown = new Set();
    /** bumps on every real change; a plan's steps must apply in order on the revision they were made for */
    this._rev = 0;
    this.idleHintDelayMs = Scene.IDLE_HINT_DELAY_MS;
    this.autoTiming = AUTO_TIMING;
    this.replayTiming = REPLAY_TIMING;
    /** The toast for "no hint" (ARB key). */
    this.noHintMessageKey = Scene.NO_HINT_KEY;
  }

  // ── Stats (the injected store) ─────────────────────────────────────────

  _statsObj() {
    if (!this._stats) this._stats = SpiderStatistics.fromJSON(this._store?.load?.() ?? null);
    return this._stats;
  }

  _statsSave() { this._store?.save?.(this._statsObj().toJSON()); }

  _event(name, data) { this._events?.(name, data); }

  /** Numbers for the statistics panel (one set for all suit counts, as the app). */
  stats() {
    const s = this._statsObj();
    return {
      totalGamesPlayed: s.totalGamesPlayed, gamesWon: s.gamesWon, gamesLost: s.gamesLost,
      winPercentage: s.winPercentage, bestTimeSeconds: s.bestTimeSeconds, bestScore: s.bestScore,
      currentWinStreak: s.currentWinStreak, longestWinStreak: s.longestWinStreak,
      totalPlayTimeSeconds: s.totalPlayTimeSeconds, totalMoves: s.totalMoves,
      averageTimePerGame: s.averageTimePerGame, averageMovesPerGame: s.averageMovesPerGame,
      recentResults: s.recentResults,
      bestTimeFormatted: s.bestTimeFormatted, totalPlayTimeFormatted: s.totalPlayTimeFormatted,
      averageTimeFormatted: s.averageTimeFormatted,
    };
  }

  resetStats() {
    this._statsObj().resetStatistics();
    this._statsSave();
  }

  // ── Deals and saves ────────────────────────────────────────────────────

  get mode() { return this.state.gameMode === SpiderGameMode.dailyChallenge ? 'daily' : 'normal'; }
  get dealInfo() { return this._dealInfo; }
  get options() { return { ...this._options }; }
  get canRestart() { return this.state.canRestart; }
  get isWon() { return this.state.isGameWon; }
  get isAnimatingLocked() { return this.state.isAnimating; }

  /** Everything a fresh deal resets in the scene. */
  _freshScene() {
    this._replaying = false;
    this._autoActive = false;
    this._autoCount = 0;
    this._faceDown.clear();
    this._ladder = 0;
    this._ladderAt = null;
    this._rev++;
  }

  /**
   * A normal game from the bank: deal = { seed, layout, line? },
   * opts.suits = 1 | 2 | 4. Records "game started" like the app's deal.
   */
  dealNormal(deal, { suits = 1 } = {}) {
    const idx = SUITS_TO_INDEX[suits];
    if (idx == null) throw new Error(`Spider suits must be 1, 2 or 4 (got ${suits})`);
    this.state.newGameFromLayout(deal.layout, { mode: SpiderGameMode.normal, suits: idx, seed: deal.seed });
    this._dealInfo = { seed: deal.seed, line: deal.line ?? null, flavour: FLAVOURS[idx] };
    this._options = { suits };
    this.counters.resetForNewGame();
    this._freshScene();
    this._gameEndRecorded = false;
    this._statsObj().recordGameStarted();
    this._statsSave();
    this._gameStartRecorded = true;
  }

  /**
   * Today's daily: deal = { seed (the derived deal seed), layout },
   * opts.dateSeed = YYYYMMDD, opts.suits = 1 | 2 (a 4-suit player gets the
   * 2-suit daily, as the app caps it).
   */
  dealDaily(deal, { dateSeed, suits = 1 } = {}) {
    if (!Number.isInteger(dateSeed)) throw new Error('dealDaily needs opts.dateSeed (YYYYMMDD)');
    const capped = suits === 4 ? 2 : suits;
    const idx = SUITS_TO_INDEX[capped];
    if (idx == null || idx > 1) throw new Error(`Spider daily suits must be 1 or 2 (got ${suits})`);
    this.state.newGameFromLayout(deal.layout, { mode: SpiderGameMode.dailyChallenge, suits: idx, seed: dateSeed });
    this._dealInfo = { seed: deal.seed, line: null, flavour: FLAVOURS[idx], dateSeed };
    this._options = { suits: capped };
    this.counters.resetForNewGame();
    this._freshScene();
    this._gameEndRecorded = false;
    this._event('dailyAttemptStarted');
    this._statsObj().recordGameStarted();
    this._statsSave();
    this._gameStartRecorded = true;
  }

  /**
   * _newGame's preamble: an unfinished normal game being replaced counts as
   * a loss. A daily is never replaced in the app (it keeps its own slot), so
   * this records nothing for a daily. Idempotent.
   */
  abandon() {
    if (this.mode !== 'normal') return;
    if (this._gameStartRecorded && !this._gameEndRecorded && !this.state.isGameWon) {
      this._statsObj().recordGameLost({ timeSeconds: this.state.gameDuration, moves: this.state.moves });
      this._statsSave();
    }
    this._gameEndRecorded = true;
  }

  /**
   * _restartGame: an unfinished attempt is recorded as a loss (a daily also
   * fails its challenge), the deal-time snapshot comes back, the counters
   * reset (the last-hint move number stays), and a daily records a new
   * start (a normal game does not, as in the app).
   */
  restart() {
    if (!this.state.canRestart) return ignored();
    return this._plan([{
      kind: 'restart', sound: 'shuffleForDeal', soundAt: 'start', cardSound: 'dealTick', haptic: null,
      apply: () => this._restartNow(),
    }]);
  }

  _restartNow() {
    const daily = this.mode === 'daily';
    if (this._gameStartRecorded && !this._gameEndRecorded && !this.state.isGameWon) {
      this._statsObj().recordGameLost({ timeSeconds: this.state.gameDuration, moves: this.state.moves, engagementOnly: daily });
      this._statsSave();
      if (daily) this._event('dailyChallengeFailed');
    }
    this.state.restartGame();
    this._gameEndRecorded = false;
    this.counters.resetForRestart();
    this._autoActive = false;
    this._autoCount = 0;
    this._faceDown.clear();
    if (daily) {
      this._event('dailyAttemptStarted');
      this._statsObj().recordGameStarted();
      this._statsSave();
    }
  }

  /**
   * The app's save JSON (+ the counts the scene stores in it), with the
   * web's deal info and options under an extra `web` key the app's loader
   * would ignore. Null on a won board (the controller removes the save).
   */
  save() {
    const r = Scene.sceneSave(this.state, this.counters);
    if (r.value == null) return null;
    const j = JSON.parse(r.value);
    j.web = { v: 1, dealInfo: this._dealInfo, options: this._options };
    return JSON.stringify(j);
  }

  /**
   * Resumes a save. mode 'normal' | 'daily'. Optional checks the app makes:
   * dateSeed (a daily saved for another day is refused) and suits (a normal
   * save of another suit count is refused; a legacy 4-suit daily is kept).
   * False = refuse; the adapter is unchanged then.
   */
  load(str, { mode = 'normal', dateSeed = null, suits = null } = {}) {
    let j;
    try { j = typeof str === 'string' ? JSON.parse(str) : str; } catch { return false; }
    if (j == null || typeof j !== 'object') return false;
    const g = new SpiderGameState({ now: this._now });
    const m = mode === 'daily' ? SpiderGameMode.dailyChallenge : SpiderGameMode.normal;
    if (!g.loadGame(j, { mode: m })) return false;
    if (m === SpiderGameMode.dailyChallenge) {
      if (dateSeed != null && g.dailyChallengeSeed !== dateSeed) return false;
      if (suits != null) {
        const want = SUITS_TO_INDEX[suits === 4 ? 2 : suits];
        if (g.suitCount !== want && g.suitCount !== SpiderSuitCount.fourSuits) return false;
      }
    } else if (suits != null && g.suitCount !== SUITS_TO_INDEX[suits]) {
      return false;
    }
    this.state = g;
    const web = j.web && typeof j.web === 'object' ? j.web : null;
    const suitN = INDEX_TO_SUITS[g.suitCount];
    this._dealInfo = web?.dealInfo ?? (m === SpiderGameMode.dailyChallenge
      ? { seed: null, line: null, flavour: FLAVOURS[g.suitCount], dateSeed: g.dailyChallengeSeed }
      : { seed: g.normalGameSeed, line: null, flavour: FLAVOURS[g.suitCount] });
    this._options = web?.options ?? { suits: suitN };
    // _initializeGame, resumed save
    this.counters = new Scene.SpiderSceneCounters();
    this.counters.loadFromModel(g);
    this._freshScene();
    this._gameStartRecorded = true;
    this._gameEndRecorded = g.isGameWon;
    return true;
  }

  // ── View ───────────────────────────────────────────────────────────────

  /** The table's view model (refs 'stock', 'done', 't0'..'t9'). */
  vm() {
    const s = this.state;
    const cardVm = (c) => ({ id: c.id, up: c.isFlipped && !this._faceDown.has(c) });
    const pile = (ref, kind, cards) => ({ ref, kind, cards: cards.map(cardVm) });
    const done = [];
    for (const f of s.foundationPiles) done.push(...f.cards);
    return {
      game: 'spider',
      piles: [
        pile('stock', 'stock', s.stockPile.cards),
        pile('done', 'done', done), // 13 cards per finished run, King first
        ...s.tableauPiles.map((p, i) => pile(refOfCol(i), 'tableau', p.cards)),
      ],
      wasteFan: 1,
      stockEmptyIcon: 'none',
      doneCount: s.completedSequences,
    };
  }

  /**
   * _buildHud: Score · the time pill · Moves (a daily adds the DAILY
   * CHALLENGE mode line with the streak, which the daily book knows).
   */
  hud() {
    const s = this.state;
    return {
      items: [
        { key: 'score', labelKey: 'score', value: String(s.score), side: 'left' },
        { key: 'moves', labelKey: 'hudMoves', value: String(s.moves), side: 'right' },
      ],
      seconds: s.elapsedSeconds,
      time: formatDuration(s.elapsedSeconds),
      modeLine: this.mode === 'daily' ? 'daily' : null,
    };
  }

  /**
   * One second of play (incrementTimer; nothing once won). The app's clock
   * also runs during auto-complete and Show Me How (a demo's restart then
   * zeroes it), and starts when the opening deal has landed.
   */
  tick() { this.state.incrementTimer(); }

  // ── Plans ──────────────────────────────────────────────────────────────

  /** A plan from finished step descriptions (each with its own apply). */
  _plan(descs, extra = {}) {
    const base = this._rev;
    const steps = descs.map((d, i) => {
      const step = { ...d };
      step.apply = () => {
        if (this._rev !== base + i) {
          throw new Error(`Spider plan step ${i} (${d.kind}) applied out of order or on a changed board`);
        }
        d.apply(step);
        this._rev++;
      };
      return step;
    });
    return { ok: true, steps, ...extra };
  }

  /** A copy of the game to learn what an action does. */
  _copy() {
    const c = new SpiderGameState({ now: this._now });
    if (!c.loadGame(JSON.stringify(this.state), { mode: this.state.gameMode })) {
      throw new Error('Spider adapter: the game could not be copied');
    }
    return c;
  }

  /**
   * Builds a plan from primitive ops. Each op is (state, real) → scene step
   * (move / run / deal) or null; ops run on a copy first, and those that did
   * something become plan steps that run the same op on the real game (a
   * step with a turned card is followed by its flip step).
   * @param {Array<{ run: Function, required?: boolean }>} ops
   * @param {{ cascade?: boolean, kind?: string, fast?: boolean, playerMove?: boolean }} ctx
   */
  _opsPlan(ops, ctx = {}) {
    const copy = this._copy();
    const found = [];
    for (const op of ops) {
      const r = op.run(copy, false);
      if (r == null) {
        if (op.required) return null;
        continue;
      }
      found.push({ op, r });
    }
    const descs = [];
    for (const { op, r } of found) {
      const desc = this._describe(r, ctx);
      let real = null;
      desc.apply = (step) => {
        real = op.run(this.state, true);
        if (real == null || real.type !== r.type) {
          throw new Error(`Spider plan: the board no longer matches (${r.type})`);
        }
        if (real.revealed) this._faceDown.add(real.revealed);
        if (real.type === 'move' && ctx.playerMove) this._resetLadder();
        if (real.type === 'run' && desc.sound === 'foundation') step.pitchStep = this._nextLadderStep();
      };
      descs.push(desc);
      if (r.revealed) {
        descs.push({
          kind: 'flip', sound: 'flip', soundAt: 'start', haptic: null,
          apply: () => { if (real?.revealed) this._faceDown.delete(real.revealed); },
        });
      }
    }
    return descs;
  }

  /** The step's kind and the app's sound for one scene step. */
  _describe(r, ctx) {
    switch (r.type) {
      case 'move':
        // a player's move lands with a haptic; an auto-complete merge does not
        return { kind: ctx.kind ?? 'move', sound: r.cards.length === 1 ? 'place' : 'placeStack',
          soundAt: 'land', haptic: ctx.cascade ? null : 'cardDrop', cards: r.cards.length,
          ...(ctx.fast ? { fast: true } : {}) };
      case 'run':
        // _runLanded: the winning run plays only the win (_recordGameWin);
        // in the cascade a run climbs the foundation ladder, with no haptic
        if (r.won) return { kind: 'runHome', sound: null, fanfare: 'win', wins: true, soundAt: 'land', haptic: 'gameWin' };
        return { kind: 'runHome', sound: ctx.cascade ? 'foundation' : 'suitComplete', soundAt: 'land',
          haptic: ctx.cascade ? null : 'suitCompleted' };
      case 'deal':
        return { kind: 'deal', sound: 'dealTick', soundAt: 'land', cardSound: 'dealTick', turnSound: 'flip',
          haptic: 'dealDone', ...(ctx.fast ? { fast: true } : {}) };
      default:
        throw new Error(r.type);
    }
  }

  _resetLadder() {
    this._ladder = 0;
    this._ladderAt = null;
  }

  /** playFoundationPlacement: climbs within 2.5 s, else starts from the root. */
  _nextLadderStep() {
    const t = this._now().getTime();
    if (this._ladderAt == null || t - this._ladderAt > FOUNDATION_RUN_WINDOW_MS) this._ladder = 0;
    else this._ladder++;
    this._ladderAt = t;
    return this._ladder;
  }

  /** Sweep ops for every column, in the app's order (0 → 9). */
  static _sweepAllOps() {
    return Array.from({ length: 10 }, (_, c) => ({ run: (s) => Scene.sweepColumn(s, c) }));
  }

  _boardLocked() { return this.state.isGameWon || this._replaying; }

  // ── Input ──────────────────────────────────────────────────────────────

  /**
   * Tap-to-move (_handleTapWithAnimation). A face-down card, an empty
   * column, the done row, or a card above a mixed run do nothing at all
   * (ignored). No destination: ok false with the app's message (the decline
   * shake + invalid sound; counts against the stars). 'stock' = stock().
   */
  tap(ref, index) {
    if (ref === 'stock') return this.stock();
    const col = colOfRef(ref);
    if (col < 0 || index < 0 || this._boardLocked()) return ignored();
    this._faceDown.clear();
    const target = Scene.tapTarget(this.state, col, index);
    if (target == null || target.sequence == null) return ignored();
    if (target.dest < 0) {
      this.counters.invalidMoveCountThisGame++;
      return decline({ failure: failureOf(target.failure), shake: true });
    }
    const dest = target.dest;
    const seqOn = (s) => Scene.tapTarget(s, col, index)?.sequence ?? null;
    const descs = this._opsPlan([
      { required: true, run: (s) => { const q = seqOn(s); return q ? Scene.commitMove(s, q, dest) : null; } },
      { run: (s) => Scene.sweepColumn(s, dest) },
    ], { playerMove: true });
    if (descs == null) return decline();
    return this._plan(descs, { to: refOfCol(dest) });
  }

  /** Any face-up tableau card can be picked up (with everything above it). */
  canDrag(ref, index) {
    const col = colOfRef(ref);
    if (col < 0 || this._boardLocked()) return false;
    return Scene.dragSequence(this.state, col, index) != null;
  }

  /** The drop rule (and the gold glow / magnet): a same-suit run onto one rank higher or an empty column. */
  canDrop(fromRef, index, toRef) {
    const from = colOfRef(fromRef);
    const to = colOfRef(toRef);
    if (from < 0 || to < 0 || this._boardLocked()) return false;
    const seq = Scene.dragSequence(this.state, from, index);
    return seq != null && Scene.canDrop(this.state, seq, to);
  }

  /** A drop (_handleCardSequenceDrop). Refused: ok false, no message (the run glides home). */
  drop(fromRef, index, toRef) {
    const from = colOfRef(fromRef);
    const to = colOfRef(toRef);
    if (from < 0 || to < 0 || this._boardLocked()) return decline();
    this._faceDown.clear();
    const seqOn = (s) => Scene.dragSequence(s, from, index);
    const descs = this._opsPlan([
      { required: true, run: (s) => { const q = seqOn(s); return q ? Scene.commitMove(s, q, to) : null; } },
      { run: (s) => Scene.sweepColumn(s, to) },
    ], { playerMove: true });
    if (descs == null) return decline();
    return this._plan(descs, { to: refOfCol(to) });
  }

  /**
   * A stock tap (_handleStockTap): finished runs lying on the board go home
   * first, then one row is dealt (onto empty columns too), then every
   * column is swept again. An empty stock or a won board: nothing.
   */
  stock() {
    if (this._boardLocked() || !this.state.canDealFromStock()) return ignored();
    this._faceDown.clear();
    const deal = { required: true, run: (s) => (s.isGameWon || !s.canDealFromStock() ? null : Scene.dealRow(s)) };
    const copy = this._copy();
    // the pre-sweep may win the game, and then no row is dealt (the app returns)
    const pre = Scene.sweepAllColumns(copy);
    const ops = [...SpiderAdapter._sweepAllOps()];
    if (!copy.isGameWon && copy.canDealFromStock()) ops.push(deal, ...SpiderAdapter._sweepAllOps());
    const descs = this._opsPlan(ops);
    if (descs == null || (descs.length === 0 && pre.length === 0)) return ignored();
    return this._plan(descs);
  }

  get canUndo() { return !this._boardLocked() && this.state.canUndo; }
  get canRedo() { return !this._boardLocked() && this.state.canRedo; }

  /**
   * handleUndo: refused on a won board (ignored). One step; the table flies
   * the difference (a stock row back to the stock, a run back out of the
   * done row). Counts for the stars. After a load the history holds copies
   * of the cards; the VM ids are what matter.
   */
  undo() {
    if (!this.canUndo) return ignored();
    this._faceDown.clear();
    return this._plan([{
      kind: 'undo', sound: 'undo', soundAt: 'start', haptic: 'undoRedo',
      apply: () => {
        if (Scene.undoMove(this.state, this.counters) == null) throw new Error('Spider plan: undo refused');
        this._autoActive = false;
      },
    }]);
  }

  /** handleRedo: refused on a won board. A redo that wins: the controller records the win. */
  redo() {
    if (!this.canRedo) return ignored();
    this._faceDown.clear();
    const wins = (() => { const c = this._copy(); c.redo(); return c.isGameWon; })();
    return this._plan([{
      kind: 'redo', sound: 'undo', soundAt: 'start', haptic: 'undoRedo', ...(wins ? { wins: true, fanfare: 'win' } : {}),
      apply: () => {
        if (Scene.redoMove(this.state) == null) throw new Error('Spider plan: redo refused');
        this._autoActive = false;
      },
    }]);
  }

  // ── Hints ──────────────────────────────────────────────────────────────

  /** Where a card object lies: { ref, index }. */
  _where(card) {
    const s = this.state;
    for (let c = 0; c < 10; c++) {
      const i = s.tableauPiles[c].cards.indexOf(card);
      if (i >= 0) return { ref: refOfCol(c), index: i };
    }
    const i = s.stockPile.cards.indexOf(card);
    return i >= 0 ? { ref: 'stock', index: i } : null;
  }

  _refOfPile(pile) {
    if (pile === this.state.stockPile) return 'stock';
    const c = this.state.tableauPiles.indexOf(pile);
    return c >= 0 ? refOfCol(c) : null;
  }

  _hintOut(h) {
    if (h == null) return null;
    const ex = Scene.hintExplanation(h);
    return {
      cards: Scene.hintHighlightCards(h).map((c) => this._where(c)).filter(Boolean),
      from: this._where(h.sourceCard),
      to: h.isStockFlip ? null : this._refOfPile(h.destinationPile),
      messageKey: ex.key,
      icon: ex.icon,
      args: null,
      isStockFlip: h.isStockFlip,
      /** a stock hint has nothing to pulse to: it clears itself after this */
      clearAfterMs: h.isStockFlip ? Scene.STOCK_HINT_CLEAR_MS : null,
      sound: 'hint',
      haptic: 'hintShown',
    };
  }

  /** The Hint button (_showHint): asking again before a move is free. Null: toast noHintMessageKey. */
  hint() {
    if (this.state.isGameWon) return null;
    return this._hintOut(Scene.requestHint(this.state, this.counters));
  }

  /**
   * The free idle hint (_showIdleHint), never during Show Me How or
   * auto-complete. The controller also checks the Auto-Hint setting and
   * that no hint is showing; it re-arms the idle timer on a tap, a drop, a
   * stock tap and a hint (not on undo/redo), as the app.
   */
  idleHint() {
    if (this.state.isGameWon || this._replaying || this._autoActive) return null;
    return this._hintOut(Scene.idleHint(this.state));
  }

  // ── Auto-complete ──────────────────────────────────────────────────────

  /**
   * checkForAutoComplete, after a player's plan. Never during Show Me How:
   * the app's check has no replay guard (a run the replay finishes can start
   * the finish); the web deliberately never starts it there.
   */
  shouldStartAutoComplete() {
    if (this._replaying) return false;
    return Scene.shouldStartAutoComplete(this.state, this._autoActive);
  }

  /**
   * One cascade step (autoCompleteGameAnimated): merge one whole column onto
   * another, then the run it finishes goes home (the foundation ladder).
   * With nothing left to merge, the last runs go home and the plan has
   * done: true; the call after that returns no steps.
   */
  autoStep() {
    if (this._replaying || this.state.isGameWon) {
      this._autoActive = false;
      return { ok: true, steps: [], done: true };
    }
    const wasActive = this._autoActive;
    this._autoActive = true;
    if (!wasActive) this._autoCount = 0;
    this._faceDown.clear();
    const copy = this._copy();
    const move = copy.getAutoCompleteMove();
    if (move == null) {
      const descs = this._opsPlan(SpiderAdapter._sweepAllOps(), { cascade: true });
      this._autoActive = false;
      return this._plan(descs ?? [], { done: true });
    }
    if (this._autoCount >= Scene.MAX_AUTO_COMPLETE_STEPS) {
      this._autoActive = false;
      return { ok: true, steps: [], done: true };
    }
    const to = copy.tableauPiles.indexOf(move.dest);
    const descs = this._opsPlan([
      { required: true, run: (s) => Scene.autoCompleteMerge(s) },
      { run: (s) => Scene.sweepColumn(s, to) },
    ], { cascade: true, kind: 'auto' });
    if (descs == null) {
      this._autoActive = false;
      return { ok: true, steps: [], done: true };
    }
    this._autoCount++;
    return this._plan(descs, { done: false });
  }

  /** Tap-to-skip (performInstantAutoComplete): the board finishes at once. */
  autoSkip() {
    const copy = this._copy();
    Scene.instantAutoComplete(copy);
    const wins = copy.isGameWon;
    this._faceDown.clear();
    return this._plan([{
      kind: 'auto', sound: null, soundAt: 'land', haptic: wins ? 'gameWin' : null, ...(wins ? { wins: true, fanfare: 'win' } : {}),
      apply: () => {
        Scene.instantAutoComplete(this.state);
        this._autoActive = false;
      },
    }]);
  }

  // ── Show Me How ────────────────────────────────────────────────────────

  /**
   * Offered on normal deals that carry a line (1-/2-suit: the line the app's
   * solver would find; 4-suit: the shipped pool line). Dailies need ads.
   */
  showMeHowOffered() {
    const line = this._dealInfo?.line;
    return this.mode === 'normal' && Array.isArray(line) && line.length > 0 &&
      Scene.showMeHowOffered({
        isDailyChallenge: false, isTimedGame: false, dealSeed: this._dealInfo?.seed ?? null,
        suitCount: this.state.suitCount, inFourSuitPool: true,
      });
  }

  /** The app restarts the deal first unless it is untouched (restart() then records the abandoned attempt). */
  replayNeedsRestart() { return Scene.needsRestartBeforeReplay(this.state); }

  replayLine() { return this._dealInfo?.line ?? null; }

  isReplayEndgame() { return Scene.isReplayEndgame(this.state); }

  /**
   * _beginSolutionReplay's flag: board input, hints on idle and
   * auto-complete stop until endReplay. Order: beginReplay(); if
   * replayNeedsRestart() play restart(); then replayPlan() per line entry.
   */
  beginReplay() {
    this._replaying = true;
    this._autoActive = false;
  }

  get isReplaying() { return this._replaying; }

  /**
   * The primitive steps of one solver move ([from, to, count]; a deal is
   * [-1, -1, -1]) in the app's order: the move lands (its flip), the run it
   * finishes goes home; or the row is dealt (no sweep before it), then every
   * column's run goes home. plan.gapAfterMs = the app's pause after it.
   * ok false = the move does not fit (the app stops the replay).
   */
  replayPlan(lineEntry) {
    const move = Array.isArray(lineEntry) ? Scene.solutionMoveFromArray(lineEntry) : lineEntry;
    const fourSuits = this.state.suitCount === SpiderSuitCount.fourSuits;
    const endgame = Scene.isReplayEndgame(this.state);
    const fast = endgame || fourSuits;
    const gapAfterMs = endgame ? REPLAY_TIMING.endgameGapMs : (fourSuits ? REPLAY_TIMING.fourSuitGapMs : REPLAY_TIMING.gapMs);
    this._faceDown.clear();
    const ops = [];
    for (const op of Scene.solutionMovePlan(move)) {
      if (op.op === 'sweepAll') ops.push(...SpiderAdapter._sweepAllOps());
      else if (op.op === 'sweep') ops.push({ run: (s) => Scene.sweepColumn(s, op.col) });
      else {
        ops.push({ required: true, run: (s) => {
          const r = Scene.applySolutionPrimitive(s, op);
          return r.ok ? r.steps[0] ?? null : null;
        } });
      }
    }
    const descs = this._opsPlan(ops, { fast });
    if (descs == null) return { ok: false, steps: [], gapAfterMs };
    return this._plan(descs, { gapAfterMs, fast });
  }

  /**
   * Ends the demo. won: the app shows the won board (replayTiming.handBackMs)
   * and hands the SAME deal back restarted — that restart records nothing
   * (a demo's win is not a player's). Not won, restart true: the paused
   * demo's Restart chip (no second loss). restart false (a line that stopped
   * fitting): the board stays where the demo left it. Returns the restart
   * Plan, or an empty plan.
   */
  endReplay(won, { restart = true } = {}) {
    this._replaying = false;
    if (won) this._gameEndRecorded = true;
    else if (restart) this._gameEndRecorded = true;
    if (!won && !restart) return { ok: true, steps: [] };
    return this.restart();
  }

  // ── Win ────────────────────────────────────────────────────────────────

  /**
   * _recordGameWin, once per won deal. A Show Me How demo's win records
   * nothing and returns null (so does a second call). New best time/score
   * only count in normal games; a daily's win is engagement-only (and
   * fires 'dailyChallengeCompleted').
   */
  recordWin() {
    if (!this.state.isGameWon) return null;
    if (this._replaying) {
      this._gameEndRecorded = true;
      return null;
    }
    if (this._gameEndRecorded || !this._gameStartRecorded) return null;
    this._gameEndRecorded = true;
    const s = this._statsObj();
    const daily = this.mode === 'daily';
    const g = this.state;
    const timeSeconds = g.gameDuration;
    const stars = this.counters.stars;
    const newBestTime = !daily && timeSeconds > 0 && (s.bestTimeSeconds === 0 || timeSeconds < s.bestTimeSeconds);
    const newBestScore = !daily && g.score > 0 && g.score > s.bestScore;
    s.recordGameWon({ timeSeconds, score: g.score, moves: g.moves, engagementOnly: daily });
    this._statsSave();
    if (daily) this._event('dailyChallengeCompleted', { timeSeconds, moves: g.moves, score: g.score });
    return { stars, newBestTime, newBestScore, timeSeconds, moves: g.moves, score: g.score, scoreText: String(g.score) };
  }
}
