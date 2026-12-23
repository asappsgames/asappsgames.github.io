/**
 * Spider Solitaire game state: 104 cards (1, 2 or 4 suits), 10 columns,
 * same-suit runs, finished K→A runs leaving for 8 foundations.
 *
 * Port of the Flutter app's lib/game/models/spider_game_state.dart, with the
 * parts of move_failure.dart (MoveFailureType / MoveFailureInfo) and
 * game_state.dart (Hint) that Spider uses. Same names, same rules, same
 * order of checks; proven against the real Dart model by the differential
 * driver in _design/parity-solitaire (README-spider.txt).
 *
 * Pure module: no DOM, no storage, no timers. Differences from the Dart, all
 * forced by the platform and none visible in play:
 *  - Deals come from the deal data (newGameFromLayout), not from Dart's
 *    Random(seed): the layout IS what the app's seeded deal produced.
 *  - The clock is injected (`now`), and `startTime` is kept as the string the
 *    app saves (DateTime.toIso8601String format, local time).
 *  - saveGame/loadGame are split: toJSON() gives the app's save map (store it
 *    under `saveKey`), loadGame(saved, {mode}) reads one back. The static
 *    save helpers take the stored string instead of reading prefs.
 *  - The corruption report goes to an optional `onCorruptBoard` callback
 *    instead of Crashlytics.
 *  - `gameDuration` is a number of seconds (Dart: a Duration).
 *
 * Card identity matters: two decks means duplicate cards, so the model (like
 * the app) matches piles and runs by object identity (===), and only uses
 * suit+rank equality where the app's code does (`equals`).
 */
import { PlayingCard, PileType, CardPile, CardSequence } from './common.js';

/** SpiderGameMode enum (index = the app's). */
export const SpiderGameMode = Object.freeze({ normal: 0, dailyChallenge: 1, timed: 2 });

/** SpiderSuitCount enum (index = the app's; saved as `suitCount`). */
export const SpiderSuitCount = Object.freeze({ oneSuit: 0, twoSuits: 1, fourSuits: 2 });

/** SpiderMoveType enum (index = the app's; saved as a move's `type`). */
export const SpiderMoveType = Object.freeze({ move: 0, deal: 1, sequence: 2 });

/** The deal data's card alphabet: char = CARD_CHARS[suit * 13 + rank]. */
export const CARD_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// Suit enum indices (card.dart): hearts 0, diamonds 1, clubs 2, spades 3.
const SPADES = 3;
const HEARTS = 0;
const DIAMONDS = 1;
const CLUBS = 2;
const ACE = 0;
const KING = 12;

/** The suits of each difficulty's deck, in _buildSpiderDeck's order. */
const SUITS_BY_COUNT = [[SPADES], [SPADES, HEARTS], [SPADES, HEARTS, DIAMONDS, CLUBS]];

/** Cards per column in the app's deal (_dealFromCards), and the stock size. */
const DEAL_COLUMN_SIZES = Object.freeze([6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
const DEAL_STOCK_SIZE = 50;

// ── Move failures (move_failure.dart) ────────────────────────────────────

/** MoveFailureType enum: the app's names, used as keys. */
export const MoveFailureType = Object.freeze({
  emptySelection: 'emptySelection',
  invalidSequence: 'invalidSequence',
  notSameSuitSequence: 'notSameSuitSequence',
  supermoveLimit: 'supermoveLimit',
  foundationNeedsAce: 'foundationNeedsAce',
  foundationWrongSuit: 'foundationWrongSuit',
  foundationWrongRank: 'foundationWrongRank',
  foundationSingleOnly: 'foundationSingleOnly',
  freeCellOccupied: 'freeCellOccupied',
  freeCellSingleOnly: 'freeCellSingleOnly',
  allFreeCellsFull: 'allFreeCellsFull',
  stockDealEmptyColumns: 'stockDealEmptyColumns',
  stockEmpty: 'stockEmpty',
  noValidDestination: 'noValidDestination',
  cannotPlaceOnCard: 'cannotPlaceOnCard',
});

/** ARB keys of each failure's title and message (localizedTitle/Message). */
const FAILURE_KEYS = Object.freeze({
  emptySelection: ['moveFailureEmptyPile', 'moveFailureEmptyPileMsg'],
  invalidSequence: ['moveFailureInvalidSequence', 'moveFailureInvalidSequenceMsg'],
  notSameSuitSequence: ['moveFailureMixedSuits', 'moveFailureMixedSuitsMsg'],
  supermoveLimit: ['moveFailureTooManyCards', 'moveFailureTooManyCardsFallbackMsg'],
  foundationNeedsAce: ['moveFailureAceRequired', 'moveFailureAceRequiredMsg'],
  foundationWrongSuit: ['moveFailureWrongSuit', 'moveFailureWrongSuitMsg'],
  foundationWrongRank: ['moveFailureWrongRank', 'moveFailureWrongRankMsg'],
  foundationSingleOnly: ['moveFailureSingleCardOnly', 'moveFailureSingleCardOnlyFoundationMsg'],
  freeCellOccupied: ['moveFailureCellOccupied', 'moveFailureCellOccupiedMsg'],
  freeCellSingleOnly: ['moveFailureSingleCardOnly', 'moveFailureFreeCellSingleOnlyMsg'],
  allFreeCellsFull: ['moveFailureAllCellsFull', 'moveFailureAllCellsFullMsg'],
  stockDealEmptyColumns: ['moveFailureEmptyColumns', 'moveFailureEmptyColumnsMsg'],
  stockEmpty: ['moveFailureStockEmpty', 'moveFailureStockEmptyMsg'],
  noValidDestination: ['moveFailureNoValidMove', 'moveFailureNoValidMoveMsg'],
  cannotPlaceOnCard: ['moveFailureInvalidMove', 'moveFailureInvalidMoveMsg'],
});

/** MoveFailureInfo (move_failure.dart): why a move was refused. */
export class MoveFailureInfo {
  /**
   * @param {{type:string, maxMovable?:number|null, attemptedCards?:number|null,
   *   emptyFreeCells?:number|null, emptyColumns?:number|null}} o
   */
  constructor({ type, maxMovable = null, attemptedCards = null, emptyFreeCells = null, emptyColumns = null }) {
    this.type = type;
    this.maxMovable = maxMovable;
    this.attemptedCards = attemptedCards;
    this.emptyFreeCells = emptyFreeCells;
    this.emptyColumns = emptyColumns;
  }

  /** ARB key of the title (localizedTitle). */
  get titleKey() { return FAILURE_KEYS[this.type][0]; }
  /** ARB key of the message (localizedMessage). */
  get messageKey() { return FAILURE_KEYS[this.type][1]; }

  /**
   * The message's placeholder, if it has one: stockDealEmptyColumns passes
   * the app's English `desc` ('all N empty columns' / 'the empty column').
   */
  get messageArgs() {
    if (this.type !== MoveFailureType.stockDealEmptyColumns) return null;
    const count = this.emptyColumns ?? 0;
    return { desc: count > 1 ? `all ${count} empty columns` : 'the empty column' };
  }

  /** Informational (orange) vs error (red), as the app's isInformational. */
  get isInformational() {
    switch (this.type) {
      case MoveFailureType.supermoveLimit:
      case MoveFailureType.allFreeCellsFull:
      case MoveFailureType.stockDealEmptyColumns:
      case MoveFailureType.stockEmpty:
      case MoveFailureType.noValidDestination:
        return true;
      default:
        return false;
    }
  }
}

// ── Hint (game_state.dart) ───────────────────────────────────────────────

/** Hint (game_state.dart): a suggested move. `cards` is a snapshot. */
export class Hint {
  /**
   * @param {{sourceCard:PlayingCard, sourcePile:CardPile, destinationPile:CardPile,
   *   cards:PlayingCard[], isStockFlip?:boolean, isStockReset?:boolean,
   *   isGenericFreeCell?:boolean}} o
   */
  constructor({ sourceCard, sourcePile, destinationPile, cards, isStockFlip = false,
    isStockReset = false, isGenericFreeCell = false }) {
    this.sourceCard = sourceCard;
    this.sourcePile = sourcePile;
    this.destinationPile = destinationPile;
    this.cards = cards;
    this.isStockFlip = isStockFlip;
    this.isStockReset = isStockReset;
    this.isGenericFreeCell = isGenericFreeCell;
  }
}

// ── JSON reading (Dart `as` casts throw on a wrong type) ─────────────────

const fail = (what) => { throw new Error(`Spider save: bad ${what}`); };
const asInt = (v, what) => (Number.isInteger(v) ? v : fail(what));
const asIntOrNull = (v, what) => (v == null ? null : asInt(v, what));
const asBool = (v, what) => (typeof v === 'boolean' ? v : fail(what));
const asBoolOrNull = (v, what) => (v == null ? null : asBool(v, what));
const asList = (v, what) => (Array.isArray(v) ? v : fail(what));
const asMap = (v, what) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : fail(what));
/** PileType.values[i] / SpiderMoveType.values[i]: out of range throws. */
const enumIndex = (v, count, what) => {
  const i = asInt(v, what);
  return i >= 0 && i < count ? i : fail(what);
};

/** A card pile read from the app's JSON, checked like the Dart casts. */
function pileFromJSON(j) {
  const m = asMap(j, 'pile');
  enumIndex(m.type, 5, 'pile type');
  for (const c of asList(m.cards, 'pile cards')) {
    const cm = asMap(c, 'card');
    enumIndex(cm.suit, 4, 'card suit');
    enumIndex(cm.rank, 13, 'card rank');
    asBool(cm.isFlipped, 'card isFlipped');
  }
  return CardPile.fromJSON(m);
}

/**
 * DateTime.toIso8601String() of a local time, as the app saves startTime:
 * `yyyy-MM-ddTHH:mm:ss.mmm` (the web clock has no microseconds).
 */
export function dartIsoString(date) {
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(date.getFullYear(), 4)}-${p(date.getMonth() + 1)}-${p(date.getDate())}` +
    `T${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}` +
    `.${p(date.getMilliseconds(), 3)}`;
}

// ── Deal data ────────────────────────────────────────────────────────────

/**
 * Reads a deal layout `{t: [10 strings], s: "stock"}` (one CARD_CHARS char
 * per card, bottom → top; the stock's last char is its top card, the first
 * one dealt) and checks it is a deal the app could have made at `suits`:
 * columns of 6,6,6,6,5,5,5,5,5,5, a stock of 50, and exactly the deck
 * _buildSpiderDeck builds. Throws on anything else.
 *
 * @returns {{columns: PlayingCard[][], stock: PlayingCard[]}} face-down cards
 */
export function spiderCardsFromLayout(layout, suits) {
  if (!layout || !Array.isArray(layout.t) || layout.t.length !== 10 || typeof layout.s !== 'string') {
    throw new Error('Spider layout: need {t: [10 columns], s: stock}');
  }
  const suitList = SUITS_BY_COUNT[suits];
  if (!suitList) throw new Error(`Spider layout: unknown suit count ${suits}`);
  const counts = new Array(52).fill(0);
  const read = (str, where) => Array.from(str, (ch) => {
    const id = CARD_CHARS.indexOf(ch);
    if (id < 0) throw new Error(`Spider layout: bad card '${ch}' in ${where}`);
    counts[id]++;
    return PlayingCard.fromId(id);
  });
  const columns = layout.t.map((col, c) => {
    if (typeof col !== 'string' || col.length !== DEAL_COLUMN_SIZES[c]) {
      throw new Error(`Spider layout: column ${c} must hold ${DEAL_COLUMN_SIZES[c]} cards`);
    }
    return read(col, `column ${c}`);
  });
  if (layout.s.length !== DEAL_STOCK_SIZE) throw new Error(`Spider layout: stock must hold ${DEAL_STOCK_SIZE} cards`);
  const stock = read(layout.s, 'stock');
  const copies = 8 / suitList.length;
  for (let id = 0; id < 52; id++) {
    const want = suitList.includes((id / 13) | 0) ? copies : 0;
    if (counts[id] !== want) {
      throw new Error(`Spider layout: card ${CARD_CHARS[id]} appears ${counts[id]}×, the ${suitList.length}-suit deck has ${want}`);
    }
  }
  return { columns, stock };
}

// ── The game ─────────────────────────────────────────────────────────────

/** SpiderGameState (spider_game_state.dart). */
export class SpiderGameState {
  /** A 2-deck game has exactly 104 cards (_maxCardsInPlay). */
  static maxCardsInPlay = 104;

  /** The app's save keys (one slot per mode, plus the past-daily slot). */
  static normalSaveKey = 'spider_game_save_normal';
  static dailyChallengeSaveKey = 'spider_game_save_daily';
  static timedSaveKey = 'spider_game_save_timed';
  static pastDailyChallengeSaveKey = 'spider_game_save_past_daily';

  /**
   * @param {{now?: () => Date, onCorruptBoard?: (where:string, info:object) => void}} [o]
   */
  constructor({ now = () => new Date(), onCorruptBoard = null } = {}) {
    this._now = now;
    this._onCorruptBoard = onCorruptBoard;

    /** @type {CardPile} 50 cards at the deal (5 rows of 10) */
    this.stockPile = null;
    /** @type {CardPile[]} 8 foundations, one finished K→A run each */
    this.foundationPiles = null;
    /** @type {CardPile[]} 10 columns */
    this.tableauPiles = null;

    this.score = 0;
    this.moves = 0;
    /** @type {string|null} the app's saved form (toIso8601String) */
    this.startTime = null;
    this.isGameWon = false;
    this.elapsedSeconds = 0;

    this.gameMode = SpiderGameMode.normal;
    this.suitCount = SpiderSuitCount.oneSuit;
    /** @type {number|null} the daily's date seed (YYYYMMDD) */
    this.dailyChallengeSeed = null;
    /** @type {number|null} the deal's seed (normal/timed; Show Me How) */
    this.normalGameSeed = null;

    this.timedGameDurationSeconds = null;
    this.timedGameRemainingSeconds = null;
    this.isTimedGameExpired = false;

    this.undoCountThisGame = 0;
    this.bonusUndosRemaining = 0;
    this.hintCountThisGame = 0;
    this.bonusHintsRemaining = 0;

    this.completedSequences = 0;

    /** @type {SpiderMove[]} */
    this.moveHistory = [];
    /** @type {SpiderMove[]} */
    this.redoHistory = [];

    this._corruptionReported = false;
    /** The deal-time snapshot restartGame restores (the app's save form). */
    this._initialGameState = null;
    this._isAnimating = false;

    /**
     * True while this daily is a PAST-date replay (routes its save to the
     * past slot). Set by the scene; survives newDailyChallenge / loadGame.
     */
    this.isPastDailyChallenge = false;

    this._initializePiles();
  }

  /** The save slot for the current mode (_saveKey). */
  get saveKey() {
    return SpiderGameState.saveKeyFor(this.gameMode, this.isPastDailyChallenge);
  }

  /** The save slot of a mode (the past-daily flag only matters for dailies). */
  static saveKeyFor(mode, isPastDailyChallenge = false) {
    switch (mode) {
      case SpiderGameMode.normal: return SpiderGameState.normalSaveKey;
      case SpiderGameMode.dailyChallenge:
        return isPastDailyChallenge
          ? SpiderGameState.pastDailyChallengeSaveKey
          : SpiderGameState.dailyChallengeSaveKey;
      case SpiderGameMode.timed: return SpiderGameState.timedSaveKey;
      default: throw new Error(`unknown Spider mode ${mode}`);
    }
  }

  get isAnimating() { return this._isAnimating; }
  setAnimating(value) { this._isAnimating = value; }

  _initializePiles() {
    this.stockPile = new CardPile({ type: PileType.stock });
    this.foundationPiles = Array.from({ length: 8 },
      (_, index) => new CardPile({ type: PileType.foundation, foundationSuit: index }));
    this.tableauPiles = Array.from({ length: 10 },
      (_, index) => new CardPile({ type: PileType.tableau, tableauColumn: index,
        allowAnyOnEmpty: true, allowAnySuitStacking: true }));
  }

  _nowIso() { return dartIsoString(this._now()); }

  // --- New Game Methods ---

  /**
   * Deals `layout` (the deal data for the app's seeded deal) the way the
   * app's newGame / newDailyChallenge / newTimedGame leave the state.
   *
   * @param {{t:string[], s:string}} layout
   * @param {{mode?:number, suits?:number, seed?:number|null,
   *   durationSeconds?:number}} [opts] mode = SpiderGameMode; suits =
   *   SpiderSuitCount; seed = the normal/timed deal seed (kept as
   *   normalGameSeed for Show Me How) or, for a daily, the date seed
   *   (YYYYMMDD, kept as dailyChallengeSeed); durationSeconds for timed.
   */
  newGameFromLayout(layout, { mode = SpiderGameMode.normal, suits = SpiderSuitCount.oneSuit,
    seed = null, durationSeconds = null } = {}) {
    switch (mode) {
      case SpiderGameMode.normal: return this.newGame(layout, { suits, seed });
      case SpiderGameMode.dailyChallenge: return this.newDailyChallenge(layout, { seed, suits });
      case SpiderGameMode.timed: return this.newTimedGame(layout, { durationSeconds, suits, seed });
      default: throw new Error(`unknown Spider mode ${mode}`);
    }
  }

  /** newGame({suits, seed}) with the deal from `layout`. */
  newGame(layout, { suits = SpiderSuitCount.oneSuit, seed = null } = {}) {
    const dealt = spiderCardsFromLayout(layout, suits); // validate before touching state
    this.gameMode = SpiderGameMode.normal;
    this.suitCount = suits;
    this.normalGameSeed = seed;
    this._clearAllPiles();
    this._dealFromLayout(dealt);
    this._resetGameState();
    this._saveInitialState();
  }

  /**
   * newDailyChallenge({seed, suits}) with the deal from `layout` (the app
   * shuffles with the derived dealSeed; the layout is that shuffle).
   * `seed` is the date-derived identity (YYYYMMDD).
   */
  newDailyChallenge(layout, { seed, suits = SpiderSuitCount.oneSuit }) {
    if (!Number.isInteger(seed)) throw new Error('newDailyChallenge needs the date seed');
    const dealt = spiderCardsFromLayout(layout, suits);
    this.gameMode = SpiderGameMode.dailyChallenge;
    this.suitCount = suits;
    this.dailyChallengeSeed = seed;
    // Dailies are gated out of Show Me How; keep the normal-game seed clear.
    this.normalGameSeed = null;
    this._clearAllPiles();
    this._dealFromLayout(dealt);
    this._resetGameState();
    this._saveInitialState();
  }

  /** newTimedGame({durationSeconds, suits, seed}) with the deal from `layout`. */
  newTimedGame(layout, { durationSeconds, suits = SpiderSuitCount.oneSuit, seed = null }) {
    if (!Number.isInteger(durationSeconds)) throw new Error('newTimedGame needs durationSeconds');
    const dealt = spiderCardsFromLayout(layout, suits);
    this.gameMode = SpiderGameMode.timed;
    this.suitCount = suits;
    this.normalGameSeed = seed;
    this._clearAllPiles();
    this._dealFromLayout(dealt);
    this._resetGameState();
    this.timedGameDurationSeconds = durationSeconds;
    this.timedGameRemainingSeconds = durationSeconds;
    this._saveInitialState();
  }

  _resetGameState() {
    this.score = 0;
    this.moves = 0;
    this.startTime = this._nowIso();
    this.isGameWon = false;
    this.elapsedSeconds = 0;
    this.moveHistory.length = 0;
    this.redoHistory.length = 0;
    this._corruptionReported = false;
    this._isAnimating = false;
    this.completedSequences = 0;
    this.timedGameDurationSeconds = null;
    this.timedGameRemainingSeconds = null;
    this.isTimedGameExpired = false;
    this.undoCountThisGame = 0;
    this.bonusUndosRemaining = 0;
    this.hintCountThisGame = 0;
    this.bonusHintsRemaining = 0;
  }

  _saveInitialState() {
    this._initialGameState = {
      stockPile: this.stockPile.toJSON(),
      foundationPiles: this.foundationPiles.map((p) => p.toJSON()),
      tableauPiles: this.tableauPiles.map((p) => p.toJSON()),
      startTime: this.startTime,
      timedGameDurationSeconds: this.timedGameDurationSeconds,
      suitCount: this.suitCount,
    };
  }

  /** Back to the deal-time snapshot. False when there is none. */
  restartGame() {
    if (this._initialGameState == null) return false;
    const init = this._initialGameState;

    this._clearAllPiles();

    this.stockPile = CardPile.fromJSON(init.stockPile);

    this.foundationPiles.length = 0;
    for (const pileData of init.foundationPiles) {
      this.foundationPiles.push(CardPile.fromJSON(pileData));
    }

    this.tableauPiles.length = 0;
    for (const pileData of init.tableauPiles) {
      const pile = CardPile.fromJSON(pileData);
      pile.allowAnyOnEmpty = true;
      pile.allowAnySuitStacking = true;
      this.tableauPiles.push(pile);
    }

    this.score = 0;
    this.moves = 0;
    this.startTime = this._nowIso();
    this.isGameWon = false;
    this.elapsedSeconds = 0;
    this.moveHistory.length = 0;
    this.redoHistory.length = 0;
    this._isAnimating = false;
    this.completedSequences = 0;
    this.timedGameDurationSeconds = init.timedGameDurationSeconds ?? null;
    if (this.timedGameDurationSeconds != null) {
      this.timedGameRemainingSeconds = this.timedGameDurationSeconds;
    }
    this.isTimedGameExpired = false;

    return true;
  }

  get canRestart() { return this._initialGameState != null; }

  _clearAllPiles() {
    this.stockPile.clear();
    for (const pile of this.foundationPiles) pile.clear();
    for (const pile of this.tableauPiles) pile.clear();
  }

  // --- Dealing ---

  /**
   * _dealFromCards on a layout: each column's last card face up, the rest
   * and the whole stock face down.
   */
  _dealFromLayout({ columns, stock }) {
    for (let col = 0; col < 10; col++) {
      const numCards = columns[col].length;
      for (let row = 0; row < numCards; row++) {
        const card = columns[col][row];
        card.isFlipped = row === numCards - 1;
        this.tableauPiles[col].addCard(card);
      }
    }
    for (const card of stock) {
      card.isFlipped = false;
      this.stockPile.addCard(card);
    }
  }

  // --- Stock Dealing ---

  /** The app deals whenever the stock has cards — empty columns allowed. */
  canDealFromStock() { return this.stockPile.isNotEmpty; }

  /** Rows of 10 left in the stock. */
  get stockDealsRemaining() { return Math.floor(this.stockPile.length / 10); }

  /**
   * Deals one card face up onto each column (top of stock → column 0
   * first). Returns the dealt cards (cards[i] went to column i).
   * Finished runs are NOT swept here (the scene does that).
   */
  dealFromStock() {
    if (!this.canDealFromStock()) return [];

    const dealtCards = [];

    // Record move for undo
    this.moveHistory.push(new SpiderMove({
      type: SpiderMoveType.deal,
      fromPile: this.stockPile,
      toPile: this.stockPile, // placeholder
      cards: [],
      previousScore: this.score,
      previousMoves: this.moves,
    }));
    this.redoHistory.length = 0;

    for (let i = 0; i < 10; i++) {
      const card = this.stockPile.removeCard();
      if (card != null) {
        card.isFlipped = true; // Face up
        this.tableauPiles[i].addCard(card);
        dealtCards.push(card);
      }
    }

    // Update the move record with the dealt cards
    this.moveHistory[this.moveHistory.length - 1] = new SpiderMove({
      type: SpiderMoveType.deal,
      fromPile: this.stockPile,
      toPile: this.stockPile,
      cards: dealtCards.slice(),
      previousScore: this.score,
      previousMoves: this.moves,
    });

    this.moves++;
    return dealtCards;
  }

  // --- Move Validation ---

  /** Same suit, each one rank lower (face state not checked, as in the app). */
  isValidSpiderSequence(cards) {
    if (cards.length <= 1) return true;
    for (let i = 0; i < cards.length - 1; i++) {
      if (cards[i].suit !== cards[i + 1].suit || cards[i].value !== cards[i + 1].value + 1) {
        return false;
      }
    }
    return true;
  }

  /** A same-suit run onto an empty column or a card one rank higher (any suit). */
  canMoveCards(cards, destination) {
    if (cards.length === 0) return false;
    if (destination.type !== PileType.tableau) return false;

    // Must be a valid same-suit sequence to move
    if (!this.isValidSpiderSequence(cards)) return false;

    if (destination.isEmpty) return true; // Any card/sequence can go on empty column

    // Top card of destination must be one rank higher than first moving card
    return destination.topCard.value === cards[0].value + 1;
  }

  // --- Move Failure Reasons ---

  /**
   * Why a move fails, or null if it would succeed.
   * @param {CardSequence} sequence
   * @param {CardPile|null} [destination]
   * @returns {MoveFailureInfo|null}
   */
  getMoveFailureReason(sequence, destination = null) {
    if (sequence.cards.length === 0) {
      return new MoveFailureInfo({ type: MoveFailureType.emptySelection });
    }

    // Check if sequence is valid same-suit descending
    if (sequence.cards.length > 1 && !this.isValidSpiderSequence(sequence.cards)) {
      return new MoveFailureInfo({ type: MoveFailureType.notSameSuitSequence });
    }

    // Check destination
    if (destination != null && destination.type === PileType.tableau) {
      if (destination.isNotEmpty) {
        if (destination.topCard.value !== sequence.firstCard.value + 1) {
          return new MoveFailureInfo({ type: MoveFailureType.cannotPlaceOnCard });
        }
      }
      return null; // Move would succeed
    }

    // No destination specified — check all possible
    const best = this.getBestMoveForSequence(sequence);
    if (best == null) {
      return new MoveFailureInfo({ type: MoveFailureType.noValidDestination });
    }

    return null;
  }

  /**
   * Why a stock deal "fails". Kept from the app, which no longer calls it:
   * the app deals onto empty columns (canDealFromStock only needs cards).
   */
  getStockDealFailureReason() {
    if (this.stockPile.isEmpty) {
      return new MoveFailureInfo({ type: MoveFailureType.stockEmpty });
    }
    const emptyCols = this.tableauPiles.filter((t) => t.isEmpty).length;
    if (emptyCols > 0) {
      return new MoveFailureInfo({ type: MoveFailureType.stockDealEmptyColumns, emptyColumns: emptyCols });
    }
    return null;
  }

  // --- Card Finding ---

  /** The column holding this card object (identity), or null. */
  findPileContaining(card) {
    for (const pile of this.tableauPiles) {
      for (const c of pile.cards) {
        if (c === card) return pile;
      }
    }
    return null;
  }

  /**
   * The run from this face-up card (identity) to the column's top, if it is
   * one same-suit descending run; else null.
   * @returns {CardSequence|null}
   */
  findCardSequence(card) {
    for (const pile of this.tableauPiles) {
      const cards = pile.cards;
      let cardIndex = -1;
      for (let i = 0; i < cards.length; i++) {
        if (cards[i] === card) {
          cardIndex = i;
          break;
        }
      }
      if (cardIndex !== -1 && card.isFlipped) {
        const sequence = cards.slice(cardIndex);
        if (this.isValidSpiderSequence(sequence)) {
          return new CardSequence({ cards: sequence, sourcePile: pile, startIndex: cardIndex });
        }
      }
    }
    return null;
  }

  // --- Move Execution ---

  /** Any column over 104 cards: only a corrupt (duplicated) board. */
  get _hasCorruptBoard() {
    return this.tableauPiles.some((p) => p.cards.length > SpiderGameState.maxCardsInPlay);
  }

  /** Reports a corrupt board once per game (the app: a Crashlytics non-fatal). */
  _reportCorruptBoard(where) {
    if (this._corruptionReported) return;
    this._corruptionReported = true;
    try {
      this._onCorruptBoard?.(where, {
        moves: this.moves,
        tableauSizes: this.tableauPiles.map((p) => p.cards.length),
      });
    } catch {
      // Never let telemetry make a bad situation worse.
    }
  }

  /** Moves the top card of fromPile onto toPile. No sweep (the scene sweeps). */
  moveCard(fromPile, toPile) {
    if (this._isAnimating) return false;
    if (fromPile.isEmpty) return false;
    // Corruption guard — abort rather than allocate into an OOM crash.
    if (this._hasCorruptBoard) {
      this._reportCorruptBoard('moveCard');
      return false;
    }

    const card = fromPile.topCard;
    if (card == null || !card.isFlipped) return false;

    if (!this.canMoveCards([card], toPile)) return false;

    // Check if a face-down card will be revealed
    let willRevealCard = false;
    if (fromPile.cards.length >= 2) {
      const cardBelow = fromPile.cards[fromPile.cards.length - 2];
      if (!cardBelow.isFlipped) willRevealCard = true;
    }

    // Record move
    this.moveHistory.push(new SpiderMove({
      type: SpiderMoveType.move,
      fromPile,
      toPile,
      cards: [card],
      previousScore: this.score,
      previousMoves: this.moves,
      revealedCard: willRevealCard,
    }));
    this.redoHistory.length = 0;

    // Perform move
    const movedCard = fromPile.removeCard();
    toPile.addCard(movedCard);

    // Reveal face-down card
    if (willRevealCard) {
      fromPile.topCard.isFlipped = true;
      this.score += 5; // Points for revealing card
    }

    this.moves++;
    return true;
  }

  /**
   * Moves a run. A single card goes through moveCard (the source's TOP
   * card, as in the app). No sweep (the scene sweeps).
   * @param {CardSequence} sequence
   * @param {CardPile} destinationPile
   */
  performSequenceMove(sequence, destinationPile) {
    if (this._isAnimating) return false;
    if (sequence.cards.length === 0) return false;
    // Corruption guard — abort rather than allocate into an OOM crash.
    if (this._hasCorruptBoard) {
      this._reportCorruptBoard('performSequenceMove');
      return false;
    }

    if (sequence.isSingleCard) {
      return this.moveCard(sequence.sourcePile, destinationPile);
    }

    // Multi-card move
    if (!this.canMoveCards(sequence.cards, destinationPile)) return false;

    // Check if a face-down card will be revealed
    let willRevealCard = false;
    const firstCardIndex = sequence.startIndex;
    if (firstCardIndex > 0) {
      const cardBelow = sequence.sourcePile.cards[firstCardIndex - 1];
      if (!cardBelow.isFlipped) willRevealCard = true;
    }

    // Record move
    this.moveHistory.push(new SpiderMove({
      type: SpiderMoveType.move,
      fromPile: sequence.sourcePile,
      toPile: destinationPile,
      cards: sequence.cards.slice(),
      previousScore: this.score,
      previousMoves: this.moves,
      revealedCard: willRevealCard,
    }));
    this.redoHistory.length = 0;

    // Perform move
    const movedCards = sequence.sourcePile.removeCards(sequence.cards.length);
    destinationPile.addCards(movedCards);

    // Reveal face-down card
    if (willRevealCard) {
      sequence.sourcePile.topCard.isFlipped = true;
      this.score += 5;
    }

    this.moves++;
    return true;
  }

  /** The run from `card` to its best destination (the model's helper). */
  performAutoMove(card) {
    if (this._isAnimating) return false;

    const sequence = this.findCardSequence(card);
    if (sequence == null) return false;

    const bestDest = this.getBestMoveForSequence(sequence);
    if (bestDest == null) return false;

    return this.performSequenceMove(sequence, bestDest);
  }

  // --- Completed Sequence Detection ---

  _checkForCompletedSequence(pile) {
    if (this.hasCompletedSequence(pile) == null) return null;
    return this._applyCompletedSequence(pile);
  }

  /**
   * Moves the validated K→A run on top of `pile` to the first empty
   * foundation, as its own `sequence` history entry. Caller validated it.
   */
  _applyCompletedSequence(pile) {
    // Reserve the destination BEFORE removing anything.
    let targetFoundation = null;
    for (const f of this.foundationPiles) {
      if (f.isEmpty) {
        targetFoundation = f;
        break;
      }
    }
    if (targetFoundation == null) {
      // 8 foundations fit all 8 runs — reaching here means corrupt state.
      this._reportCorruptBoard('applyCompletedSequence:noFoundation');
      return null;
    }

    const scoreBefore = this.score;
    const movesBefore = this.moves;

    const removed = pile.removeCards(13);
    targetFoundation.addCards(removed);

    this.completedSequences++;
    this.score += 100; // Bonus for completing a sequence

    // Reveal the card below if face-down
    let revealed = false;
    if (pile.isNotEmpty && !pile.topCard.isFlipped) {
      pile.topCard.isFlipped = true;
      this.score += 5;
      revealed = true;
    }

    this.moveHistory.push(new SpiderMove({
      type: SpiderMoveType.sequence,
      fromPile: pile,
      toPile: targetFoundation,
      cards: removed.slice(),
      previousScore: scoreBefore,
      previousMoves: movesBefore,
      revealedCard: revealed,
    }));
    this.redoHistory.length = 0;

    this._checkWinCondition();

    return removed;
  }

  /** Sweeps a finished K→A run on top of `pile`; returns its 13 cards or null. */
  checkAndRemoveCompletedSequence(pile) {
    return this._checkForCompletedSequence(pile);
  }

  /** The 13 cards of a face-up same-suit K→A run on top of `pile`, or null. */
  hasCompletedSequence(pile) {
    const cards = pile.cards;
    if (cards.length < 13) return null;

    const startIndex = cards.length - 13;
    const last13 = cards.slice(startIndex);

    if (last13[0].rank !== KING) return null;
    if (last13[12].rank !== ACE) return null;

    const sequenceSuit = last13[0].suit;
    for (let i = 0; i < 13; i++) {
      if (last13[i].suit !== sequenceSuit) return null;
      if (last13[i].value !== 13 - i) return null;
      if (!last13[i].isFlipped) return null;
    }

    return last13.slice();
  }

  /** Re-validated commit of a run seen earlier (a stale call is a no-op). */
  removeCompletedSequence(pile) {
    if (this.hasCompletedSequence(pile) == null) return;
    this._applyCompletedSequence(pile);
  }

  // --- Auto-move Priority ---

  getPossibleMovesForSequence(sequence) {
    const possibleMoves = [];
    for (const t of this.tableauPiles) {
      if (t === sequence.sourcePile) continue;
      if (this.canMoveCards(sequence.cards, t)) possibleMoves.push(t);
    }
    return possibleMoves;
  }

  /**
   * Where a tapped run goes: the first column (left to right) whose top is
   * one rank higher in the SAME suit; else in another suit; else the first
   * empty column — unless the run is the whole column. Null if none.
   */
  getBestMoveForSequence(sequence) {
    // Priority 1: Same-suit build on non-empty tableau
    for (const t of this.tableauPiles) {
      if (t === sequence.sourcePile) continue;
      if (t.isEmpty) continue;
      if (t.topCard.value === sequence.firstCard.value + 1 &&
          t.topCard.suit === sequence.firstCard.suit) {
        return t;
      }
    }

    // Priority 2: Different-suit build on non-empty tableau
    for (const t of this.tableauPiles) {
      if (t === sequence.sourcePile) continue;
      if (t.isEmpty) continue;
      if (t.topCard.value === sequence.firstCard.value + 1 &&
          t.topCard.suit !== sequence.firstCard.suit) {
        return t;
      }
    }

    // Priority 3: Empty tableau column (last resort), never a whole pile
    const isEntirePile = sequence.startIndex === 0;
    if (!isEntirePile) {
      for (const t of this.tableauPiles) {
        if (t === sequence.sourcePile) continue;
        if (t.isEmpty) return t;
      }
    }

    return null;
  }

  // --- Win Condition ---

  /** awardBonus is false on a redo: the score it restores already holds the bonus. */
  _checkWinCondition({ awardBonus = true } = {}) {
    if (this.completedSequences >= 8) {
      this.isGameWon = true;
      if (awardBonus) this.score += 1000; // Win bonus
    }
  }

  // --- Auto-Complete ---

  /**
   * Stock empty, every tableau card face up, every column one same-suit
   * descending run.
   */
  canAutoComplete() {
    if (this.stockPile.isNotEmpty) return false;

    for (const t of this.tableauPiles) {
      if (t.isEmpty) continue;
      const cards = t.cards;
      for (const card of cards) {
        if (!card.isFlipped) return false;
      }
      if (cards.length > 1) {
        for (let i = 0; i < cards.length - 1; i++) {
          if (cards[i].suit !== cards[i + 1].suit || cards[i].value !== cards[i + 1].value + 1) {
            return false;
          }
        }
      }
    }

    return true;
  }

  /**
   * The next merge: the first column (source order, then destination order)
   * whose WHOLE pile fits same-suit on another column's top.
   * @returns {{source:CardPile, dest:CardPile, cards:PlayingCard[]}|null}
   */
  getAutoCompleteMove() {
    for (let i = 0; i < this.tableauPiles.length; i++) {
      const source = this.tableauPiles[i];
      if (source.isEmpty) continue;

      for (let j = 0; j < this.tableauPiles.length; j++) {
        if (i === j) continue;
        const dest = this.tableauPiles[j];
        if (dest.isEmpty) continue;

        if (dest.topCard.suit === source.cards[0].suit &&
            dest.topCard.value === source.cards[0].value + 1) {
          return { source, dest, cards: source.cards.slice() };
        }
      }
    }
    return null;
  }

  // --- Timer ---

  /** Seconds played (the app's Duration). */
  get gameDuration() { return this.elapsedSeconds; }

  /** One second of play (not after the win). */
  incrementTimer() {
    if (!this.isGameWon) this.elapsedSeconds++;
  }

  // --- Undo/Redo ---

  get canUndo() { return this.moveHistory.length !== 0 && !this._isAnimating; }
  get canRedo() { return this.redoHistory.length !== 0 && !this._isAnimating; }

  undo() {
    if (!this.canUndo) return false;
    if (this._isAnimating) return false;

    const lastMove = this.moveHistory.pop();

    this.redoHistory.push(new SpiderMove({
      type: lastMove.type,
      fromPile: lastMove.fromPile,
      toPile: lastMove.toPile,
      cards: lastMove.cards.slice(),
      previousScore: this.score,
      previousMoves: this.moves,
      revealedCard: lastMove.revealedCard,
      completedSequenceCards: lastMove.completedSequenceCards != null
        ? lastMove.completedSequenceCards.slice()
        : null,
      completedSequenceFoundation: lastMove.completedSequenceFoundation,
      completedSequenceRevealedCard: lastMove.completedSequenceRevealedCard,
    }));

    this.score = lastMove.previousScore;
    this.moves = lastMove.previousMoves;

    if (lastMove.type === SpiderMoveType.deal) {
      // Undo a deal: last card of each column back to the stock, right to left
      for (let i = 9; i >= 0; i--) {
        if (this.tableauPiles[i].isNotEmpty) {
          const card = this.tableauPiles[i].removeCard();
          if (card != null) {
            card.isFlipped = false;
            this.stockPile.addCard(card);
          }
        }
      }
    } else if (lastMove.type === SpiderMoveType.sequence) {
      // Undo a completed-sequence removal: fromPile is the column the run
      // came from, toPile the foundation it landed on.
      if (lastMove.revealedCard && lastMove.fromPile.isNotEmpty) {
        lastMove.fromPile.topCard.isFlipped = false;
      }
      const seqCards = lastMove.toPile.removeCards(13);
      lastMove.fromPile.addCards(seqCards);
      this.completedSequences--;
    } else {
      // Undo a completed sequence if applicable (legacy saves)
      if (lastMove.completedSequenceCards != null && lastMove.completedSequenceFoundation != null) {
        if (lastMove.completedSequenceRevealedCard && lastMove.toPile.isNotEmpty) {
          lastMove.toPile.topCard.isFlipped = false;
        }
        const seqCards = lastMove.completedSequenceFoundation.removeCards(13);
        lastMove.toPile.addCards(seqCards);
        this.completedSequences--;
      }

      // Step 1: Remove cards from destination pile
      const cardsToReturn = [];
      for (let i = 0; i < lastMove.cards.length; i++) {
        const card = lastMove.toPile.removeCard();
        if (card != null) cardsToReturn.unshift(card);
      }

      // Step 2: Un-reveal the card that was auto-flipped on the source pile
      if (lastMove.revealedCard && lastMove.fromPile.isNotEmpty) {
        lastMove.fromPile.topCard.isFlipped = false;
      }

      // Step 3: Put the moved cards back on the source pile
      lastMove.fromPile.addCards(cardsToReturn);
    }

    this.isGameWon = false;
    return true;
  }

  redo() {
    if (!this.canRedo) return false;
    if (this._isAnimating) return false;

    const redoMove = this.redoHistory.pop();

    this.moveHistory.push(new SpiderMove({
      type: redoMove.type,
      fromPile: redoMove.fromPile,
      toPile: redoMove.toPile,
      cards: redoMove.cards.slice(),
      previousScore: this.score,
      previousMoves: this.moves,
      revealedCard: redoMove.revealedCard,
      completedSequenceCards: redoMove.completedSequenceCards != null
        ? redoMove.completedSequenceCards.slice()
        : null,
      completedSequenceFoundation: redoMove.completedSequenceFoundation,
      completedSequenceRevealedCard: redoMove.completedSequenceRevealedCard,
    }));

    this.score = redoMove.previousScore;
    this.moves = redoMove.previousMoves;

    if (redoMove.type === SpiderMoveType.deal) {
      for (let i = 0; i < 10; i++) {
        const card = this.stockPile.removeCard();
        if (card != null) {
          card.isFlipped = true;
          this.tableauPiles[i].addCard(card);
        }
      }
    } else if (redoMove.type === SpiderMoveType.sequence) {
      // Redo a completed-sequence removal: run goes back to the foundation.
      const seqCards = redoMove.fromPile.removeCards(13);
      redoMove.toPile.addCards(seqCards);
      this.completedSequences++;
      if (redoMove.revealedCard && redoMove.fromPile.isNotEmpty) {
        redoMove.fromPile.topCard.isFlipped = true;
      }
      this._checkWinCondition({ awardBonus: false });
    } else {
      const cardsToMove = [];
      for (let i = 0; i < redoMove.cards.length; i++) {
        const card = redoMove.fromPile.removeCard();
        if (card != null) cardsToMove.unshift(card);
      }
      redoMove.toPile.addCards(cardsToMove);

      if (redoMove.revealedCard && redoMove.fromPile.isNotEmpty) {
        redoMove.fromPile.topCard.isFlipped = true;
      }

      // Re-complete sequence if the original move triggered one (legacy saves)
      if (redoMove.completedSequenceCards != null && redoMove.completedSequenceFoundation != null) {
        const seqCards = redoMove.toPile.removeCards(13);
        redoMove.completedSequenceFoundation.addCards(seqCards);
        this.completedSequences++;
        if (redoMove.completedSequenceRevealedCard && redoMove.toPile.isNotEmpty) {
          redoMove.toPile.topCard.isFlipped = true;
        }
      }
    }

    return true;
  }

  // --- Hints ---

  /**
   * Every movable run at the top of a pile as [startIndex, cards], from the
   * top card alone down to the longest run (shortest first, as the loop
   * runs; the app's comment says "longest first").
   */
  _getMovableSequences(pile) {
    const results = [];
    if (pile.isEmpty) return results;
    const cards = pile.cards;
    for (let startIdx = cards.length - 1; startIdx >= 0; startIdx--) {
      if (!cards[startIdx].isFlipped) break;
      const seq = cards.slice(startIdx);
      if (!this.isValidSpiderSequence(seq)) break;
      results.push([startIdx, seq]);
    }
    return results;
  }

  /** Same-suit run length at the top of `pile` with `addedCards` on it. */
  _sameSuitRunLength(pile, addedCards) {
    const combined = [...pile.cards, ...addedCards];
    if (combined.length === 0) return 0;
    let run = 1;
    for (let i = combined.length - 2; i >= 0; i--) {
      if (!combined[i].isFlipped) break;
      if (combined[i].suit === combined[i + 1].suit && combined[i].value === combined[i + 1].value + 1) {
        run++;
      } else {
        break;
      }
    }
    return run;
  }

  /** Same-suit run length at the top of `pile`. */
  _currentRunLength(pile) {
    if (pile.isEmpty) return 0;
    const cards = pile.cards;
    let run = 1;
    for (let i = cards.length - 2; i >= 0; i--) {
      if (!cards[i].isFlipped) break;
      if (cards[i].suit === cards[i + 1].suit && cards[i].value === cards[i + 1].value + 1) {
        run++;
      } else {
        break;
      }
    }
    return run;
  }

  /** A lateral or run-breaking move that gains nothing. */
  _isNeutralMove(source, seq, dest) {
    if (dest.isEmpty) return false;

    const seqStart = source.cards.length - seq.length;

    // Lateral move: destination top is identical to card below at source
    if (seqStart > 0) {
      const cardBelow = source.cards[seqStart - 1];
      if (cardBelow.isFlipped &&
          cardBelow.value === dest.topCard.value &&
          cardBelow.suit === dest.topCard.suit) {
        return true;
      }
    }

    // Breaking a same-suit run at source without improving at destination
    if (seqStart > 0) {
      const cardBelow = source.cards[seqStart - 1];
      if (cardBelow.isFlipped &&
          cardBelow.suit === seq[0].suit &&
          cardBelow.value === seq[0].value + 1) {
        const destRun = this._sameSuitRunLength(dest, seq);
        const sourceRun = this._currentRunLength(source);
        if (destRun <= sourceRun) return true;
      }
    }

    return false;
  }

  /** Ranks candidate moves within a priority tier (higher = better). */
  _scoreMove(source, seq, dest, { reveals = false } = {}) {
    let score = 0;
    const seqStart = source.cards.length - seq.length;
    const isSameSuit = dest.isNotEmpty && dest.topCard.suit === seq[0].suit;

    if (isSameSuit) score += 100;

    const newRunLen = this._sameSuitRunLength(dest, seq);
    score += newRunLen * 15;

    if (newRunLen >= 10) {
      score += 50;
    } else if (newRunLen >= 7) {
      score += 25;
    }

    if (reveals) score -= seq.length * 2;

    if (dest.isNotEmpty) score += 20;

    if (seqStart === 0 && source.cards.some((c) => !c.isFlipped)) score -= 10;

    if (dest.isNotEmpty && !isSameSuit) score -= 30;

    return score;
  }

  /** The app's hint search (7 priority tiers). @returns {Hint|null} */
  getHint() {
    const pileSequences = new Map();
    for (const t of this.tableauPiles) pileSequences.set(t, this._getMovableSequences(t));
    const hint = (seq, t, dest) => new Hint({ sourceCard: seq[0], sourcePile: t, destinationPile: dest, cards: seq });

    // ── PRIORITY 1: Complete a K→A sequence ──
    let bestCompletion = null;
    let bestCompletionScore = -1;
    for (const t of this.tableauPiles) {
      for (const [startIdx, seq] of pileSequences.get(t)) {
        for (const dest of this.tableauPiles) {
          if (dest === t) continue;
          if (!this.canMoveCards(seq, dest)) continue;

          const resultingCards = dest.cards.length + seq.length;
          if (resultingCards >= 13) {
            const combined = [...dest.cards, ...seq];
            const checkStart = combined.length - 13;
            if (checkStart >= 0) {
              const bottom13 = combined.slice(checkStart);
              if (bottom13[0].rank === KING && bottom13[12].rank === ACE &&
                  this.isValidSpiderSequence(bottom13)) {
                let score = 0;
                if (startIdx > 0 && !t.cards[startIdx - 1].isFlipped) score += 10;
                if (score > bestCompletionScore) {
                  bestCompletionScore = score;
                  bestCompletion = hint(seq, t, dest);
                }
              }
            }
          }
        }
      }
    }
    if (bestCompletion != null) return bestCompletion;

    // ── PRIORITY 2: Revealing moves to non-empty piles ──
    let bestReveal = null;
    let bestRevealScore = -9999;
    for (const t of this.tableauPiles) {
      for (const [startIdx, seq] of pileSequences.get(t)) {
        const revealsCard = startIdx > 0 && !t.cards[startIdx - 1].isFlipped;
        if (!revealsCard) continue;
        for (const dest of this.tableauPiles) {
          if (dest === t || dest.isEmpty) continue;
          if (!this.canMoveCards(seq, dest)) continue;
          if (this._isNeutralMove(t, seq, dest)) continue;
          const score = this._scoreMove(t, seq, dest, { reveals: true });
          if (score > bestRevealScore) {
            bestRevealScore = score;
            bestReveal = hint(seq, t, dest);
          }
        }
      }
    }
    if (bestReveal != null) return bestReveal;

    // ── PRIORITY 3: Revealing move to empty column ──
    let bestRevealToEmpty = null;
    let bestRevealToEmptyScore = -9999;
    for (const t of this.tableauPiles) {
      for (const [startIdx, seq] of pileSequences.get(t)) {
        const revealsCard = startIdx > 0 && !t.cards[startIdx - 1].isFlipped;
        if (!revealsCard) continue;
        if (seq.length === t.cards.length) continue;
        for (const dest of this.tableauPiles) {
          if (dest === t || dest.isNotEmpty) continue;
          let score = -seq.length * 10;
          if (seq[0].rank === KING) score += 50;
          if (score > bestRevealToEmptyScore) {
            bestRevealToEmptyScore = score;
            bestRevealToEmpty = hint(seq, t, dest);
          }
          break; // Only need one empty column
        }
      }
    }
    if (bestRevealToEmpty != null) return bestRevealToEmpty;

    // ── PRIORITY 4: Same-suit consolidation (no reveal) ──
    let bestSameSuit = null;
    let bestSameSuitScore = -9999;
    for (const t of this.tableauPiles) {
      for (const [, seq] of pileSequences.get(t)) {
        for (const dest of this.tableauPiles) {
          if (dest === t || dest.isEmpty) continue;
          if (!this.canMoveCards(seq, dest)) continue;
          if (this._isNeutralMove(t, seq, dest)) continue;
          if (dest.topCard.suit !== seq[0].suit) continue;
          const score = this._scoreMove(t, seq, dest);
          if (score > bestSameSuitScore) {
            bestSameSuitScore = score;
            bestSameSuit = hint(seq, t, dest);
          }
        }
      }
    }
    if (bestSameSuit != null) return bestSameSuit;

    // ── PRIORITY 5: Cross-suit consolidation (no reveal) ──
    let bestCrossSuit = null;
    let bestCrossSuitScore = -9999;
    for (const t of this.tableauPiles) {
      for (const [, seq] of pileSequences.get(t)) {
        for (const dest of this.tableauPiles) {
          if (dest === t || dest.isEmpty) continue;
          if (!this.canMoveCards(seq, dest)) continue;
          if (this._isNeutralMove(t, seq, dest)) continue;
          const score = this._scoreMove(t, seq, dest);
          if (score > bestCrossSuitScore) {
            bestCrossSuitScore = score;
            bestCrossSuit = hint(seq, t, dest);
          }
        }
      }
    }
    if (bestCrossSuit != null) return bestCrossSuit;

    // ── PRIORITY 6: Move to empty column (reorganization) ──
    let bestToEmpty = null;
    let bestToEmptyScore = -9999;
    const hasEmptyColumn = this.tableauPiles.some((p) => p.isEmpty);

    if (hasEmptyColumn) {
      for (const t of this.tableauPiles) {
        if (t.isEmpty) continue;
        const sequences = pileSequences.get(t);
        if (sequences.length === 0) continue;

        const allFaceUp = t.cards.every((c) => c.isFlipped);

        for (const [startIdx, seq] of sequences) {
          if (seq.length === t.cards.length) continue;

          let score = -9999;

          if (seq[0].rank === KING) {
            score = 100 + seq.length * 5;
          } else if (!allFaceUp) {
            continue;
          } else {
            const cardBelow = t.cards[startIdx - 1];
            let unblocksSameSuit = false;
            for (const other of this.tableauPiles) {
              if (other === t || other.isEmpty) continue;
              const otherSeqs = pileSequences.get(other);
              for (const [, otherSeq] of otherSeqs) {
                if (otherSeq[0].suit === cardBelow.suit && cardBelow.value === otherSeq[0].value + 1) {
                  unblocksSameSuit = true;
                  break;
                }
              }
              if (unblocksSameSuit) break;
            }
            if (unblocksSameSuit) {
              score = 30 + seq.length * 3;
            } else {
              continue;
            }
          }

          if (score > bestToEmptyScore) {
            for (const dest of this.tableauPiles) {
              if (dest === t || dest.isNotEmpty) continue;
              bestToEmptyScore = score;
              bestToEmpty = hint(seq, t, dest);
              break;
            }
          }

          // For non-King moves, only try the longest sequence
          if (seq[0].rank !== KING) break;
        }
      }
    }
    if (bestToEmpty != null) return bestToEmpty;

    // ── PRIORITY 7: Deal from stock ──
    if (this.canDealFromStock()) {
      return new Hint({
        sourceCard: this.stockPile.topCard,
        sourcePile: this.stockPile,
        destinationPile: this.tableauPiles[0],
        cards: [this.stockPile.topCard],
        isStockFlip: true,
      });
    }

    return null;
  }

  // --- Save/Load ---

  /**
   * The app's save map (saveGame's gameData, same keys in the same order).
   * Store `JSON.stringify(state)` under `state.saveKey`.
   */
  toJSON() {
    return {
      stockPile: this.stockPile.toJSON(),
      foundationPiles: this.foundationPiles.map((p) => p.toJSON()),
      tableauPiles: this.tableauPiles.map((p) => p.toJSON()),
      score: this.score,
      moves: this.moves,
      startTime: this.startTime,
      isGameWon: this.isGameWon,
      moveHistory: this.moveHistory.map((m) => m.toJSON()),
      redoHistory: this.redoHistory.map((m) => m.toJSON()),
      initialGameState: this._initialGameState,
      timedGameDurationSeconds: this.timedGameDurationSeconds,
      timedGameRemainingSeconds: this.timedGameRemainingSeconds,
      isTimedGameExpired: this.isTimedGameExpired,
      elapsedSeconds: this.elapsedSeconds,
      dailyChallengeSeed: this.dailyChallengeSeed,
      normalGameSeed: this.normalGameSeed,
      undoCountThisGame: this.undoCountThisGame,
      bonusUndosRemaining: this.bonusUndosRemaining,
      hintCountThisGame: this.hintCountThisGame,
      bonusHintsRemaining: this.bonusHintsRemaining,
      completedSequences: this.completedSequences,
      suitCount: this.suitCount,
    };
  }

  /**
   * loadGame({mode}) on the stored save (`saved`: the JSON string, or its
   * parsed object; null/undefined = no save). Sets gameMode first, as the
   * app does. Returns false for no save or a save it cannot read (like the
   * app, a bad save can leave the state partly loaded).
   */
  loadGame(saved, { mode }) {
    try {
      this.gameMode = mode;
      if (saved == null) return false;

      const gameData = asMap(typeof saved === 'string' ? JSON.parse(saved) : saved, 'save');
      this._clearAllPiles();

      this.stockPile = pileFromJSON(gameData.stockPile);

      this.foundationPiles.length = 0;
      for (const pileData of asList(gameData.foundationPiles, 'foundationPiles')) {
        this.foundationPiles.push(pileFromJSON(pileData));
      }

      this.tableauPiles.length = 0;
      for (const pileData of asList(gameData.tableauPiles, 'tableauPiles')) {
        const pile = pileFromJSON(pileData);
        pile.allowAnyOnEmpty = true;
        pile.allowAnySuitStacking = true;
        this.tableauPiles.push(pile);
      }

      this.score = asInt(gameData.score, 'score');
      this.moves = asInt(gameData.moves, 'moves');
      this.isGameWon = asBool(gameData.isGameWon, 'isGameWon');

      if (gameData.startTime != null) {
        if (typeof gameData.startTime !== 'string') fail('startTime');
        this.startTime = gameData.startTime;
      }

      this.moveHistory.length = 0;
      for (const moveData of asList(gameData.moveHistory, 'moveHistory')) {
        this.moveHistory.push(SpiderMove.fromJSON(asMap(moveData, 'move'), this));
      }

      // Tolerant of older saves that pre-date redoHistory persistence.
      this.redoHistory.length = 0;
      if (gameData.redoHistory != null) {
        for (const moveData of asList(gameData.redoHistory, 'redoHistory')) {
          this.redoHistory.push(SpiderMove.fromJSON(asMap(moveData, 'move'), this));
        }
      }

      if (gameData.initialGameState != null) {
        this._initialGameState = asMap(gameData.initialGameState, 'initialGameState');
      }

      this.timedGameDurationSeconds = asIntOrNull(gameData.timedGameDurationSeconds, 'timedGameDurationSeconds');
      this.timedGameRemainingSeconds = asIntOrNull(gameData.timedGameRemainingSeconds, 'timedGameRemainingSeconds');
      this.isTimedGameExpired = asBoolOrNull(gameData.isTimedGameExpired, 'isTimedGameExpired') ?? false;
      this.elapsedSeconds = asIntOrNull(gameData.elapsedSeconds, 'elapsedSeconds') ?? 0;
      this.dailyChallengeSeed = asIntOrNull(gameData.dailyChallengeSeed, 'dailyChallengeSeed');
      // Tolerant of older saves written before the field existed.
      this.normalGameSeed = asIntOrNull(gameData.normalGameSeed, 'normalGameSeed');
      this.undoCountThisGame = asIntOrNull(gameData.undoCountThisGame, 'undoCountThisGame') ?? 0;
      this.bonusUndosRemaining = asIntOrNull(gameData.bonusUndosRemaining, 'bonusUndosRemaining') ?? 0;
      this.hintCountThisGame = asIntOrNull(gameData.hintCountThisGame, 'hintCountThisGame') ?? 0;
      this.bonusHintsRemaining = asIntOrNull(gameData.bonusHintsRemaining, 'bonusHintsRemaining') ?? 0;
      this.completedSequences = asIntOrNull(gameData.completedSequences, 'completedSequences') ?? 0;
      this.suitCount = enumIndex(asIntOrNull(gameData.suitCount, 'suitCount') ?? 0, 3, 'suitCount');

      return true;
    } catch {
      return false;
    }
  }

  /**
   * hasSavedGame(mode, todaySeed) on the stored string: 'none' (nothing
   * saved), 'ok', or 'stale' — a daily saved for another day, which the app
   * deletes at this point (the caller removes it).
   */
  static savedGameStatus(mode, saved, todaySeed = null) {
    if (saved == null) return 'none';
    if (mode === SpiderGameMode.dailyChallenge && todaySeed != null) {
      try {
        const gameData = typeof saved === 'string' ? JSON.parse(saved) : saved;
        const savedSeed = gameData.dailyChallengeSeed ?? null;
        if (savedSeed !== todaySeed) return 'stale';
      } catch {
        return 'none';
      }
    }
    return 'ok';
  }

  /** getSavedGameElapsedSeconds on the stored string (null = none). */
  static savedGameElapsedSeconds(saved) {
    if (saved == null) return null;
    try {
      const gameData = typeof saved === 'string' ? JSON.parse(saved) : saved;
      return gameData.elapsedSeconds ?? 0;
    } catch {
      return null;
    }
  }

  /**
   * getSavedTimedDurationSeconds on the stored timed save: its length, or
   * null when none would resume (none, expired, or another suit count).
   */
  static savedTimedDurationSeconds(saved, suitCount = null) {
    if (saved == null) return null;
    try {
      const gameData = typeof saved === 'string' ? JSON.parse(saved) : saved;
      if (gameData.isTimedGameExpired === true) return null;
      // saves from before the suit count was stored load as one suit
      if (suitCount != null && (gameData.suitCount ?? 0) !== suitCount) return null;
      return gameData.timedGameDurationSeconds ?? null;
    } catch {
      return null;
    }
  }

  // --- Pile Finding ---

  _findPileByTypeAndIndex(type, index) {
    switch (type) {
      case PileType.stock:
        return this.stockPile;
      case PileType.foundation:
        if (index != null && index >= 0 && index < this.foundationPiles.length) {
          return this.foundationPiles[index];
        }
        break;
      case PileType.tableau:
        if (index != null && index >= 0 && index < this.tableauPiles.length) {
          return this.tableauPiles[index];
        }
        break;
      default:
        break;
    }
    return null;
  }

  // --- Dimmed Cards (cards that can't be moved) ---

  /** Face-up cards above each column's movable run (a Set of card objects). */
  getDimmedCards() {
    const dimmed = new Set();

    for (const pile of this.tableauPiles) {
      if (pile.isEmpty) continue;
      const cards = pile.cards;

      let movableFromIndex = cards.length;
      for (let i = cards.length - 1; i >= 0; i--) {
        if (!cards[i].isFlipped) break;
        if (i < cards.length - 1) {
          const current = cards[i];
          const below = cards[i + 1];
          if (current.suit !== below.suit || current.value !== below.value + 1) break;
        }
        movableFromIndex = i;
      }

      for (let i = 0; i < movableFromIndex; i++) {
        if (cards[i].isFlipped) dimmed.add(cards[i]);
      }
    }

    return dimmed;
  }

  // --- Visible Cards ---

  get allVisibleCards() {
    const visible = [];
    for (const pile of this.tableauPiles) {
      for (const card of pile.cards) {
        if (card.isFlipped) visible.push(card);
      }
    }
    return visible;
  }

  areAllCardsRevealed() {
    if (this.stockPile.cards.length !== 0) return false;
    for (const t of this.tableauPiles) {
      for (const card of t.cards) {
        if (!card.isFlipped) return false;
      }
    }
    return true;
  }
}

// --- Spider Move ---

/** SpiderMove: one history entry (move, deal or completed run). */
export class SpiderMove {
  /**
   * @param {{type:number, fromPile:CardPile, toPile:CardPile, cards:PlayingCard[],
   *   previousScore:number, previousMoves:number, revealedCard?:boolean,
   *   completedSequenceCards?:PlayingCard[]|null, completedSequenceFoundation?:CardPile|null,
   *   completedSequenceRevealedCard?:boolean}} o
   */
  constructor({ type, fromPile, toPile, cards, previousScore, previousMoves, revealedCard = false,
    completedSequenceCards = null, completedSequenceFoundation = null,
    completedSequenceRevealedCard = false }) {
    this.type = type;
    this.fromPile = fromPile;
    this.toPile = toPile;
    this.cards = cards;
    this.previousScore = previousScore;
    this.previousMoves = previousMoves;
    this.revealedCard = revealedCard;
    /** Legacy saves only: a run the move completed, spliced onto it. */
    this.completedSequenceCards = completedSequenceCards;
    this.completedSequenceFoundation = completedSequenceFoundation;
    this.completedSequenceRevealedCard = completedSequenceRevealedCard;
  }

  /** The app's save form (cards serialize their face state at save time). */
  toJSON() {
    const map = {
      type: this.type,
      fromPileType: this.fromPile.type,
      fromPileIndex: this.fromPile.foundationSuit ?? this.fromPile.tableauColumn,
      toPileType: this.toPile.type,
      toPileIndex: this.toPile.foundationSuit ?? this.toPile.tableauColumn,
      cards: this.cards.map((c) => c.toJSON()),
      previousScore: this.previousScore,
      previousMoves: this.previousMoves,
      revealedCard: this.revealedCard,
    };
    if (this.completedSequenceFoundation != null) {
      map.csFoundationType = this.completedSequenceFoundation.type;
      map.csFoundationIndex = this.completedSequenceFoundation.foundationSuit ??
        this.completedSequenceFoundation.tableauColumn;
      map.csRevealedCard = this.completedSequenceRevealedCard;
    }
    return map;
  }

  /** Reads a saved entry against `gameState`'s piles. Throws if they are missing. */
  static fromJSON(json, gameState) {
    const fromType = enumIndex(json.fromPileType, 5, 'fromPileType');
    const toType = enumIndex(json.toPileType, 5, 'toPileType');
    const fromIndex = asIntOrNull(json.fromPileIndex, 'fromPileIndex');
    const toIndex = asIntOrNull(json.toPileIndex, 'toPileIndex');

    const fromPile = gameState._findPileByTypeAndIndex(fromType, fromIndex);
    const toPile = gameState._findPileByTypeAndIndex(toType, toIndex);

    if (fromPile == null || toPile == null) {
      throw new Error('Could not find piles for Spider move');
    }

    const cards = [];
    for (const cardData of asList(json.cards, 'move cards')) {
      const cm = asMap(cardData, 'card');
      enumIndex(cm.suit, 4, 'card suit');
      enumIndex(cm.rank, 13, 'card rank');
      asBool(cm.isFlipped, 'card isFlipped');
      cards.push(PlayingCard.fromJSON(cm));
    }

    // Restore completed sequence info if present (legacy saves)
    let csFoundation = null;
    let csRevealed = false;
    if (Object.prototype.hasOwnProperty.call(json, 'csFoundationType')) {
      const csType = enumIndex(json.csFoundationType, 5, 'csFoundationType');
      const csIndex = asIntOrNull(json.csFoundationIndex, 'csFoundationIndex');
      csFoundation = gameState._findPileByTypeAndIndex(csType, csIndex);
      csRevealed = asBoolOrNull(json.csRevealedCard, 'csRevealedCard') ?? false;
    }

    return new SpiderMove({
      type: enumIndex(json.type, 3, 'move type'),
      fromPile,
      toPile,
      cards,
      previousScore: asInt(json.previousScore, 'previousScore'),
      previousMoves: asInt(json.previousMoves, 'previousMoves'),
      revealedCard: asBoolOrNull(json.revealedCard, 'revealedCard') ?? false,
      completedSequenceFoundation: csFoundation,
      // Not serialized: the run is found on the foundation pile
      completedSequenceCards: csFoundation != null && csFoundation.cards.length >= 13
        ? csFoundation.cards.slice(csFoundation.cards.length - 13)
        : null,
      completedSequenceRevealedCard: csRevealed,
    });
  }
}
