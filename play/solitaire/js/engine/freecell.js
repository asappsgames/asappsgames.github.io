/**
 * FreeCell game state: 8 columns, 4 free cells, 4 foundations, supermoves,
 * scoring, undo/redo, hints, auto-complete, restart and the save format.
 *
 * Port of the Flutter app's lib/game/models/freecell_game_state.dart (and the
 * Hint class it borrows from game_state.dart). Same names, same rules, same
 * quirks — proven identical to the Dart by the differential drivers in
 * _design/parity-solitaire (README-freecell.txt). Pure module: no DOM, no
 * storage, no timers.
 *
 * Differences from the Dart, all at the edges:
 * - Dealing: the app shuffles with Dart's Random(seed); the web deals from a
 *   stored layout instead (newGame / newDailyChallenge / newTimedGame take a
 *   layout {t: [8 strings]}, see newGameFromLayout). The state afterwards is
 *   exactly the model's own deal.
 * - Time: `now` (a Date) can be passed where the app calls DateTime.now().
 *   `startTime` is a Date; the save writes it in Dart's local
 *   toIso8601String() form, to the millisecond (Dart adds microseconds
 *   when they are not zero; both parse back).
 * - Storage: saveGame() returns the JSON string the app would write and
 *   loadGame(jsonString, mode) reads one back; the UI owns localStorage
 *   (key: `saveKey`). The static save helpers take the stored string.
 * - gameDuration is a number of seconds (Dart: a Duration).
 *
 * Unused by the app but ported (they are part of the model):
 * tryAutoMoveToFoundation, performAutoMove, getPossibleMovesForSequence,
 * findPileContaining, setAnimating. The app's FreeCell makes NO automatic
 * foundation moves during play.
 */

import { PlayingCard, PileType, CardPile, CardSequence } from './common.js';
import { MoveFailureType, MoveFailureInfo } from './freecell-move-failure.js';

/** FreeCellGameMode, in the app's enum order. */
export const FreeCellGameMode = Object.freeze({ normal: 0, dailyChallenge: 1, timed: 2 });

/** The app's SharedPreferences keys (reuse them as localStorage keys). */
export const FREECELL_SAVE_KEYS = Object.freeze({
  normal: 'freecell_game_save_normal',
  dailyChallenge: 'freecell_game_save_daily',
  timed: 'freecell_game_save_timed',
  pastDailyChallenge: 'freecell_game_save_past_daily',
});

/** One char per card id (suit * 13 + rank) — the deal data's alphabet. */
export const CARD_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const ACE = 0;
const TWO = 1;
const KING = 12;

// ── Card helpers (Dart's == / contains / indexOf compare suit + rank) ──────

const cardEq = (a, b) => a != null && b != null && a.equals(b);
const indexOfCard = (list, card) => {
  for (let i = 0; i < list.length; i++) if (cardEq(list[i], card)) return i;
  return -1;
};
const containsCard = (list, card) => indexOfCard(list, card) !== -1;

/** Dart's DateTime.toIso8601String() for a local time (milliseconds). */
export function dartIsoString(d) {
  const p = (v, w = 2) => String(v).padStart(w, '0');
  return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())}T` +
    `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

function parseDartDate(s) {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) throw new Error(`bad date ${s}`);
  return d;
}

// Dart `as` casts in loadGame throw on a wrong type; so do these.
const asInt = (v) => { if (!Number.isInteger(v)) throw new TypeError('int expected'); return v; };
const asBool = (v) => { if (typeof v !== 'boolean') throw new TypeError('bool expected'); return v; };
const asIntOrNull = (v) => (v == null ? null : asInt(v));
const asBoolOrNull = (v) => (v == null ? null : asBool(v));
const asList = (v) => { if (!Array.isArray(v)) throw new TypeError('list expected'); return v; };
const asMap = (v) => {
  if (v == null || typeof v !== 'object' || Array.isArray(v)) throw new TypeError('map expected');
  return v;
};

/** Empties `list` and fills it with `items` (keeps the array's identity). */
function refill(list, items) {
  list.length = 0;
  for (const it of items) list.push(it);
}

function pileFromJSON(j) {
  asMap(j);
  asInt(j.type);
  asList(j.cards);
  return CardPile.fromJSON(j);
}

/**
 * Parses a deal layout {t: [8 strings]} (each column bottom → top, one
 * CARD_CHARS char per card) into 8 arrays of card ids. Throws unless it is
 * a full 52-card FreeCell deal (columns 0-3: 7 cards, 4-7: 6).
 */
export function parseFreeCellLayout(layout) {
  const t = layout && layout.t;
  if (!Array.isArray(t) || t.length !== 8) throw new Error('FreeCell layout needs 8 columns');
  const seen = new Set();
  const cols = t.map((s, c) => {
    if (typeof s !== 'string' || s.length !== (c < 4 ? 7 : 6)) {
      throw new Error(`FreeCell layout column ${c} has the wrong length`);
    }
    return [...s].map((ch) => {
      const id = CARD_CHARS.indexOf(ch);
      if (id < 0 || seen.has(id)) throw new Error(`FreeCell layout card '${ch}' is bad or repeated`);
      seen.add(id);
      return id;
    });
  });
  return cols;
}

/** The layout {t: [...]} of the current tableau (bottom → top). */
export function layoutOf(state) {
  return { t: state.tableauPiles.map((p) => p.cards.map((c) => CARD_CHARS[c.id]).join('')) };
}

// ── Hint (game_state.dart) ────────────────────────────────────────────────

/** Hint (game_state.dart): a suggested move. */
export class Hint {
  constructor({ sourceCard, sourcePile, destinationPile, cards, isStockFlip = false,
    isStockReset = false, isGenericFreeCell = false }) {
    this.sourceCard = sourceCard;
    this.sourcePile = sourcePile;
    this.destinationPile = destinationPile;
    this.cards = cards;
    this.isStockFlip = isStockFlip;
    this.isStockReset = isStockReset;
    /** A generic "move a card to a free cell" hint: no card highlighted. */
    this.isGenericFreeCell = isGenericFreeCell;
  }
}

// ── FreeCellMove (history record) ──────────────────────────────────────────

/** FreeCellMove: one undo/redo record. */
export class FreeCellMove {
  constructor({ fromPile, toPile, cards, previousScore, previousMoves }) {
    this.fromPile = fromPile;
    this.toPile = toPile;
    this.cards = cards;
    this.previousScore = previousScore;
    this.previousMoves = previousMoves;
  }

  /** The app's save format. */
  toJSON() {
    return {
      fromPileType: this.fromPile.type,
      fromPileIndex: this.fromPile.foundationSuit ?? this.fromPile.tableauColumn ?? this.fromPile.freeCellIndex,
      toPileType: this.toPile.type,
      toPileIndex: this.toPile.foundationSuit ?? this.toPile.tableauColumn ?? this.toPile.freeCellIndex,
      cards: this.cards.map((c) => c.toJSON()),
      previousScore: this.previousScore,
      previousMoves: this.previousMoves,
    };
  }

  static fromJSON(json, gameState) {
    asMap(json);
    const fromType = asInt(json.fromPileType);
    const toType = asInt(json.toPileType);
    const fromIndex = asIntOrNull(json.fromPileIndex);
    const toIndex = asIntOrNull(json.toPileIndex);
    const fromPile = gameState._findPileByTypeAndIndex(fromType, fromIndex);
    const toPile = gameState._findPileByTypeAndIndex(toType, toIndex);
    if (fromPile == null || toPile == null) throw new Error('Could not find piles for FreeCell move');
    const cards = asList(json.cards).map((c) => PlayingCard.fromJSON(asMap(c)));
    return new FreeCellMove({
      fromPile, toPile, cards,
      previousScore: asInt(json.previousScore),
      previousMoves: asInt(json.previousMoves),
    });
  }
}

// ── The game state ─────────────────────────────────────────────────────────

/** FreeCellGameState (freecell_game_state.dart). */
export class FreeCellGameState {
  constructor() {
    /** @type {CardPile[]} */ this.freeCellPiles = [];
    /** @type {CardPile[]} */ this.foundationPiles = [];
    /** @type {CardPile[]} */ this.tableauPiles = [];

    this.score = 0;
    this.moves = 0;
    /** @type {Date|null} */ this.startTime = null;
    this.isGameWon = false;
    this.elapsedSeconds = 0;

    this.gameMode = FreeCellGameMode.normal;
    /** The daily's identity (YYYYMMDD date seed). */
    this.dailyChallengeSeed = null;
    /** The seed the daily board was actually dealt from (Show Me How solves it). */
    this.dailyDealSeed = null;
    /** Seed a normal game was dealt from (null = unseeded). */
    this.normalGameSeed = null;

    this.timedGameDurationSeconds = null;
    this.timedGameRemainingSeconds = null;
    this.isTimedGameExpired = false;

    this.undoCountThisGame = 0;
    this.bonusUndosRemaining = 0;
    this.hintCountThisGame = 0;
    this.bonusHintsRemaining = 0;

    this._usedFreeCell = false;

    /** @type {FreeCellMove[]} */ this.moveHistory = [];
    /** @type {FreeCellMove[]} */ this.redoHistory = [];

    this._initialGameState = null;
    this._isAnimating = false;
    this._lastMoveWasFromFoundation = false;

    /** A past-date daily replay (own save slot). Survives a re-deal. */
    this.isPastDailyChallenge = false;

    this._initializePiles();
  }

  /** Whether a free cell was ever used this game (for the achievement). */
  get usedFreeCell() { return this._usedFreeCell; }

  /** The app's save key for this game's mode. */
  get saveKey() {
    switch (this.gameMode) {
      case FreeCellGameMode.dailyChallenge:
        return this.isPastDailyChallenge ? FREECELL_SAVE_KEYS.pastDailyChallenge : FREECELL_SAVE_KEYS.dailyChallenge;
      case FreeCellGameMode.timed: return FREECELL_SAVE_KEYS.timed;
      default: return FREECELL_SAVE_KEYS.normal;
    }
  }

  get isAnimating() { return this._isAnimating; }
  setAnimating(value) { this._isAnimating = value; }

  _initializePiles() {
    this.freeCellPiles = Array.from({ length: 4 }, (_, i) =>
      new CardPile({ type: PileType.freeCell, freeCellIndex: i }));
    this.foundationPiles = Array.from({ length: 4 }, (_, i) =>
      new CardPile({ type: PileType.foundation, foundationSuit: i }));
    this.tableauPiles = Array.from({ length: 8 }, (_, i) =>
      new CardPile({ type: PileType.tableau, tableauColumn: i, allowAnyOnEmpty: true }));
  }

  // --- New Game Methods (the layout stands in for the app's seeded shuffle) ---

  /**
   * newGame({seed}): a normal game dealt from `layout`. `seed` is the deal's
   * seed (kept as normalGameSeed, as the app does, for Show Me How).
   * @param {{t:string[]}} layout
   * @param {{seed?:number|null, now?:Date}} [opts]
   */
  newGame(layout, { seed = null, now = new Date() } = {}) {
    const cols = parseFreeCellLayout(layout);
    this.gameMode = FreeCellGameMode.normal;
    this.normalGameSeed = seed;
    this.dailyDealSeed = null;
    this._clearAllPiles();
    this._dealFromLayout(cols);
    this._resetGameState(now);
    this._saveInitialState();
  }

  /**
   * newDailyChallenge({seed, dealSeed}): `seed` is the daily's identity (the
   * YYYYMMDD date seed); `dealSeed` the seed the layout was dealt from.
   * @param {{t:string[]}} layout
   * @param {{seed:number, dealSeed?:number|null, now?:Date}} opts
   */
  newDailyChallenge(layout, { seed, dealSeed = null, now = new Date() }) {
    const cols = parseFreeCellLayout(layout);
    this.gameMode = FreeCellGameMode.dailyChallenge;
    this.dailyChallengeSeed = seed;
    this.dailyDealSeed = dealSeed;
    this._clearAllPiles();
    this._dealFromLayout(cols);
    this._resetGameState(now);
    this._saveInitialState();
  }

  /**
   * newTimedGame({durationSeconds}).
   * @param {{t:string[]}} layout
   * @param {{durationSeconds:number, now?:Date}} opts
   */
  newTimedGame(layout, { durationSeconds, now = new Date() }) {
    const cols = parseFreeCellLayout(layout);
    this.gameMode = FreeCellGameMode.timed;
    this.dailyDealSeed = null;
    this._clearAllPiles();
    this._dealFromLayout(cols);
    this._resetGameState(now);
    this.timedGameDurationSeconds = durationSeconds;
    this.timedGameRemainingSeconds = durationSeconds;
    this._saveInitialState();
  }

  /**
   * Deals `layout` the way the model's own deal would, by mode:
   * opts.mode 'normal' (default) → newGame({seed}); 'dailyChallenge' →
   * newDailyChallenge({seed: dailyChallengeSeed, dealSeed}); 'timed' →
   * newTimedGame({durationSeconds}). `mode` may also be a FreeCellGameMode.
   * @param {{t:string[]}} layout
   * @param {{mode?:string|number, seed?:number|null, dailyChallengeSeed?:number,
   *   dealSeed?:number|null, durationSeconds?:number, now?:Date}} [opts]
   */
  newGameFromLayout(layout, opts = {}) {
    const { mode = 'normal', now = new Date() } = opts;
    if (mode === 'dailyChallenge' || mode === FreeCellGameMode.dailyChallenge) {
      this.newDailyChallenge(layout, { seed: opts.dailyChallengeSeed, dealSeed: opts.dealSeed ?? null, now });
    } else if (mode === 'timed' || mode === FreeCellGameMode.timed) {
      this.newTimedGame(layout, { durationSeconds: opts.durationSeconds, now });
    } else {
      this.newGame(layout, { seed: opts.seed ?? null, now });
    }
  }

  _resetGameState(now) {
    this.score = 0;
    this.moves = 0;
    this.startTime = now;
    this.isGameWon = false;
    this.elapsedSeconds = 0;
    this.moveHistory.length = 0;
    this.redoHistory.length = 0;
    this._lastMoveWasFromFoundation = false;
    this._isAnimating = false;
    this._usedFreeCell = false;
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
      freeCellPiles: this.freeCellPiles.map((p) => p.toJSON()),
      foundationPiles: this.foundationPiles.map((p) => p.toJSON()),
      tableauPiles: this.tableauPiles.map((p) => p.toJSON()),
      startTime: this.startTime ? dartIsoString(this.startTime) : null,
      timedGameDurationSeconds: this.timedGameDurationSeconds,
    };
  }

  /** Back to the deal-time snapshot. Leaves the undo/hint counters and seeds. */
  restartGame({ now = new Date() } = {}) {
    if (this._initialGameState == null) return false;
    const init = this._initialGameState;

    this._clearAllPiles();
    // Same lists, new pile objects (as the app's clear() + add()).
    refill(this.freeCellPiles, init.freeCellPiles.map((j) => pileFromJSON(j)));
    refill(this.foundationPiles, init.foundationPiles.map((j) => pileFromJSON(j)));
    refill(this.tableauPiles, init.tableauPiles.map((j) => {
      const pile = pileFromJSON(j);
      pile.allowAnyOnEmpty = true; // FreeCell allows any card on empty columns
      return pile;
    }));

    this.score = 0;
    this.moves = 0;
    this.startTime = now;
    this.isGameWon = false;
    this.elapsedSeconds = 0;
    this.moveHistory.length = 0;
    this.redoHistory.length = 0;
    this._lastMoveWasFromFoundation = false;
    this._isAnimating = false;
    this._usedFreeCell = false;
    this.timedGameDurationSeconds = init.timedGameDurationSeconds ?? null;
    if (this.timedGameDurationSeconds != null) {
      this.timedGameRemainingSeconds = this.timedGameDurationSeconds;
    }
    this.isTimedGameExpired = false;
    return true;
  }

  get canRestart() { return this._initialGameState != null; }

  _clearAllPiles() {
    for (const p of this.freeCellPiles) p.clear();
    for (const p of this.foundationPiles) p.clear();
    for (const p of this.tableauPiles) p.clear();
  }

  _dealFromLayout(cols) {
    for (let c = 0; c < 8; c++) {
      for (const id of cols[c]) {
        const card = PlayingCard.fromId(id);
        card.isFlipped = true; // All cards face-up in FreeCell
        this.tableauPiles[c].addCard(card);
      }
    }
  }

  // --- Supermove Calculation ---

  /** (1 + empty free cells) × 2^(empty columns). */
  getMaxMovableCards() {
    const emptyFreeCells = this.freeCellPiles.filter((p) => p.isEmpty).length;
    const emptyColumns = this.tableauPiles.filter((p) => p.isEmpty).length;
    return (1 + emptyFreeCells) * (1 << emptyColumns);
  }

  /** The same, moving TO an empty column (that column does not count). */
  getMaxMovableCardsToEmpty() {
    const emptyFreeCells = this.freeCellPiles.filter((p) => p.isEmpty).length;
    let emptyColumns = this.tableauPiles.filter((p) => p.isEmpty).length - 1;
    if (emptyColumns < 0) emptyColumns = 0;
    return (1 + emptyFreeCells) * (1 << emptyColumns);
  }

  // --- Move Validation ---

  /** A valid run within the supermove limit. */
  canMoveSequence(cards, { toEmptyColumn = false } = {}) {
    if (cards.length === 0) return false;
    if (cards.length === 1) return true;
    for (let i = 0; i < cards.length - 1; i++) {
      if (cards[i].isRed === cards[i + 1].isRed || cards[i].value !== cards[i + 1].value + 1) {
        return false;
      }
    }
    const maxMovable = toEmptyColumn ? this.getMaxMovableCardsToEmpty() : this.getMaxMovableCards();
    return cards.length <= maxMovable;
  }

  /**
   * Why a move fails (null: it would succeed), for the toast. Faithful to the
   * app, including that a non-empty tableau destination falls through to the
   * "any destination?" check.
   * @param {CardSequence} sequence
   * @param {{destination?:CardPile|null}} [opts]
   * @returns {MoveFailureInfo|null}
   */
  getMoveFailureReason(sequence, { destination = null } = {}) {
    if (sequence.cards.length === 0) {
      return new MoveFailureInfo({ type: MoveFailureType.emptySelection });
    }

    if (sequence.cards.length > 1) {
      for (let i = 0; i < sequence.cards.length - 1; i++) {
        if (sequence.cards[i].isRed === sequence.cards[i + 1].isRed ||
          sequence.cards[i].value !== sequence.cards[i + 1].value + 1) {
          return new MoveFailureInfo({ type: MoveFailureType.invalidSequence });
        }
      }

      const toEmpty = destination != null && destination.type === PileType.tableau && destination.isEmpty;
      const maxMovable = toEmpty ? this.getMaxMovableCardsToEmpty() : this.getMaxMovableCards();
      if (sequence.cards.length > maxMovable) {
        const emptyFC = this.freeCellPiles.filter((p) => p.isEmpty).length;
        let emptyCols = this.tableauPiles.filter((p) => p.isEmpty).length;
        if (toEmpty) emptyCols = emptyCols > 0 ? emptyCols - 1 : 0;
        return new MoveFailureInfo({
          type: MoveFailureType.supermoveLimit,
          maxMovable,
          attemptedCards: sequence.cards.length,
          emptyFreeCells: emptyFC,
          emptyColumns: emptyCols,
        });
      }
    }

    if (destination != null) {
      if (destination.type === PileType.foundation) {
        if (sequence.cards.length > 1) {
          return new MoveFailureInfo({ type: MoveFailureType.foundationSingleOnly });
        }
        if (destination.isEmpty && sequence.firstCard.rank !== ACE) {
          return new MoveFailureInfo({ type: MoveFailureType.foundationNeedsAce });
        }
        if (destination.isNotEmpty) {
          if (sequence.firstCard.suit !== destination.topCard.suit) {
            return new MoveFailureInfo({ type: MoveFailureType.foundationWrongSuit });
          }
          if (sequence.firstCard.value !== destination.topCard.value + 1) {
            return new MoveFailureInfo({ type: MoveFailureType.foundationWrongRank });
          }
        }
      }
      if (destination.type === PileType.freeCell) {
        if (destination.isNotEmpty) {
          return new MoveFailureInfo({ type: MoveFailureType.freeCellOccupied });
        }
        if (sequence.cards.length > 1) {
          return new MoveFailureInfo({ type: MoveFailureType.freeCellSingleOnly });
        }
      }
    }

    // No destination specified — check all possible destinations
    const best = this.getBestMoveForSequence(sequence);
    if (best == null) {
      if (sequence.cards.length > 1) {
        const maxNonEmpty = this.getMaxMovableCards();
        const maxToEmpty = this.getMaxMovableCardsToEmpty();
        let blockedBySupermove = false;
        let effectiveMax = maxNonEmpty;

        for (const t of this.tableauPiles) {
          if (t === sequence.sourcePile) continue;
          if (t.isEmpty) {
            if (sequence.cards.length > maxToEmpty) {
              blockedBySupermove = true;
              effectiveMax = maxToEmpty;
            }
          } else if (t.topCard != null &&
            t.topCard.isRed !== sequence.firstCard.isRed &&
            t.topCard.value === sequence.firstCard.value + 1) {
            if (sequence.cards.length > maxNonEmpty) {
              blockedBySupermove = true;
              effectiveMax = maxNonEmpty;
            }
          }
        }

        if (blockedBySupermove) {
          const emptyFC = this.freeCellPiles.filter((p) => p.isEmpty).length;
          const emptyCols = this.tableauPiles.filter((p) => p.isEmpty).length;
          return new MoveFailureInfo({
            type: MoveFailureType.supermoveLimit,
            maxMovable: effectiveMax,
            attemptedCards: sequence.cards.length,
            emptyFreeCells: emptyFC,
            emptyColumns: emptyCols,
          });
        }
      }
      if (sequence.isSingleCard && this.freeCellPiles.every((fc) => fc.isNotEmpty)) {
        return new MoveFailureInfo({ type: MoveFailureType.allFreeCellsFull });
      }
      return new MoveFailureInfo({ type: MoveFailureType.noValidDestination });
    }

    return null;
  }

  // --- Card Finding ---

  findPileContaining(card) {
    for (const pile of this.freeCellPiles) if (cardEq(pile.topCard, card)) return pile;
    for (const pile of this.foundationPiles) if (cardEq(pile.topCard, card)) return pile;
    for (const pile of this.tableauPiles) if (containsCard(pile.cards, card)) return pile;
    return null;
  }

  /**
   * The run a touch on `card` picks up: a free-cell or foundation top card,
   * or a tableau card and everything above it (NOT checked to be a valid run).
   * @returns {CardSequence|null}
   */
  findCardSequence(card) {
    for (const pile of this.freeCellPiles) {
      if (cardEq(pile.topCard, card)) {
        return new CardSequence({ cards: [card], sourcePile: pile, startIndex: 0 });
      }
    }
    for (const pile of this.foundationPiles) {
      if (cardEq(pile.topCard, card)) {
        return new CardSequence({ cards: [card], sourcePile: pile, startIndex: pile.cards.length - 1 });
      }
    }
    for (const pile of this.tableauPiles) {
      const cardIndex = indexOfCard(pile.cards, card);
      if (cardIndex !== -1 && card.isFlipped) {
        return new CardSequence({ cards: pile.cards.slice(cardIndex), sourcePile: pile, startIndex: cardIndex });
      }
    }
    return null;
  }

  // --- Move Execution ---

  /** Moves the top card of `fromPile` onto `toPile` if it accepts it. */
  moveCard(fromPile, toPile) {
    if (this._isAnimating) return false;
    if (fromPile.isEmpty) return false;

    const card = fromPile.topCard;
    if (card == null || !card.isFlipped) return false;
    // A lone Ace fits every empty foundation, but swapping one for another
    // changes nothing on the board, so it isn't a move.
    if (fromPile.type === PileType.foundation && toPile.type === PileType.foundation) return false;
    if (!toPile.canAcceptCard(card)) return false;

    this.moveHistory.push(new FreeCellMove({
      fromPile, toPile, cards: [card], previousScore: this.score, previousMoves: this.moves,
    }));
    this.redoHistory.length = 0;

    if (toPile.type === PileType.freeCell) this._usedFreeCell = true;

    const movedCard = fromPile.removeCard();
    toPile.addCard(movedCard);

    this._updateScore(movedCard, fromPile, toPile);
    this.moves++;

    this._checkWinCondition();
    return true;
  }

  /** Moves a run (one card: moveCard). Multi-card runs go to tableau only. */
  performSequenceMove(sequence, destinationPile) {
    if (this._isAnimating) return false;
    if (sequence.cards.length === 0) return false;

    if (sequence.isSingleCard) return this.moveCard(sequence.sourcePile, destinationPile);

    const toEmpty = destinationPile.type === PileType.tableau && destinationPile.isEmpty;
    if (!this.canMoveSequence(sequence.cards, { toEmptyColumn: toEmpty })) return false;

    if (destinationPile.type === PileType.tableau) {
      if (destinationPile.isNotEmpty) {
        const topCard = destinationPile.topCard;
        if (topCard.isRed === sequence.firstCard.isRed || topCard.value !== sequence.firstCard.value + 1) {
          return false;
        }
      }
    } else {
      return false; // Multi-card moves only to tableau
    }

    this.moveHistory.push(new FreeCellMove({
      fromPile: sequence.sourcePile,
      toPile: destinationPile,
      cards: sequence.cards.slice(),
      previousScore: this.score,
      previousMoves: this.moves,
    }));
    this.redoHistory.length = 0;

    const movedCards = sequence.sourcePile.removeCards(sequence.cards.length);
    destinationPile.addCards(movedCards);

    if (sequence.sourcePile.type === PileType.foundation && destinationPile.type === PileType.tableau) {
      this.score -= 10;
      this._lastMoveWasFromFoundation = true;
    } else {
      this._lastMoveWasFromFoundation = false;
    }

    this.moves++;
    this._checkWinCondition();
    return true;
  }

  /** Unused by the app's FreeCell scene. */
  performAutoMove(card) {
    if (this._isAnimating) return false;
    const sequence = this.findCardSequence(card);
    if (sequence == null) return false;
    const bestDest = this.getBestMoveForSequence(sequence);
    if (bestDest == null) return false;
    return this.performSequenceMove(sequence, bestDest);
  }

  // --- Auto-move Priority ---

  /** Unused by the app's FreeCell scene. */
  getPossibleMovesForSequence(sequence) {
    const moves = [];
    // (a card already home stays put: see moveCard)
    if (sequence.isSingleCard && sequence.sourcePile.type !== PileType.foundation) {
      for (const f of this.foundationPiles) {
        if (f.canAcceptCard(sequence.firstCard)) moves.push(f);
      }
    }
    for (const t of this.tableauPiles) {
      if (t === sequence.sourcePile) continue;
      if (t.isEmpty) {
        if (this.canMoveSequence(sequence.cards, { toEmptyColumn: true })) moves.push(t);
      } else if (t.canAcceptCards(sequence.cards) && this.canMoveSequence(sequence.cards)) {
        moves.push(t);
      }
    }
    if (sequence.isSingleCard) {
      for (const fc of this.freeCellPiles) {
        if (fc.isEmpty) moves.push(fc);
      }
    }
    return moves;
  }

  /**
   * Where a tap sends a run: a foundation (single cards not already on one), else a non-empty
   * column it builds on, else a free cell (single cards not already in one),
   * else an empty column.
   * @returns {CardPile|null}
   */
  getBestMoveForSequence(sequence) {
    if (sequence.isSingleCard && sequence.sourcePile.type !== PileType.foundation) {
      for (const f of this.foundationPiles) {
        if (f.canAcceptCard(sequence.firstCard)) return f;
      }
    }

    for (const t of this.tableauPiles) {
      if (t === sequence.sourcePile) continue;
      if (t.isNotEmpty) {
        const topCard = t.topCard;
        if (topCard.isRed !== sequence.firstCard.isRed && topCard.value === sequence.firstCard.value + 1) {
          if (this.canMoveSequence(sequence.cards)) return t;
        }
      }
    }

    if (sequence.isSingleCard && sequence.sourcePile.type !== PileType.freeCell) {
      for (const fc of this.freeCellPiles) {
        if (fc.isEmpty) return fc;
      }
    }

    for (const t of this.tableauPiles) {
      if (t.isEmpty) {
        if (sequence.isSingleCard || this.canMoveSequence(sequence.cards, { toEmptyColumn: true })) return t;
      }
    }

    return null;
  }

  // --- Scoring ---

  /**
   * Moving cards back and forth must never gain points, so only the
   * foundations score, and a card that leaves one gives back what it earned.
   * Every win is therefore the same: 52 × 10 + 4 × 50 + 1000 = 1720.
   */
  _updateScore(card, fromPile, toPile) {
    if (toPile.type === PileType.foundation) {
      this.score += 10;
      this._lastMoveWasFromFoundation = false;
      if (toPile.length === 13) this.score += 50; // Foundation completion bonus
    } else if (fromPile.type === PileType.foundation) {
      // To a column or a free cell alike
      this.score -= 10;
      if (fromPile.length === 12) this.score -= 50; // The suit is no longer done
      this._lastMoveWasFromFoundation = true;
    } else {
      this._lastMoveWasFromFoundation = false;
    }
  }

  // --- Win Condition ---

  /** awardBonus is false on a redo: the score it restores already holds the bonus. */
  _checkWinCondition({ awardBonus = true } = {}) {
    for (const pile of this.foundationPiles) {
      if (pile.length !== 13) return;
    }
    this.isGameWon = true;
    if (awardBonus) this.score += 1000;
    this._lastMoveWasFromFoundation = false;
  }

  // --- Auto-Complete ---

  /** Every free-cell card can go home now and every column is non-increasing. */
  canAutoComplete() {
    for (const fc of this.freeCellPiles) {
      if (fc.isNotEmpty) {
        const card = fc.topCard;
        let canGoToFoundation = false;
        for (const f of this.foundationPiles) {
          if (f.canAcceptCard(card)) { canGoToFoundation = true; break; }
        }
        if (!canGoToFoundation) return false;
      }
    }
    for (const t of this.tableauPiles) {
      const cards = t.cards;
      for (let i = 0; i < cards.length - 1; i++) {
        if (cards[i].value < cards[i + 1].value) return false;
      }
    }
    return true;
  }

  /**
   * The skip: finishes the board at once (no history entries), scores like
   * the animated path, and always leaves isGameWon true.
   */
  autoCompleteGame() {
    let madeMove = true;
    while (madeMove) {
      madeMove = false;

      for (const fc of this.freeCellPiles) {
        if (fc.isNotEmpty) {
          for (const f of this.foundationPiles) {
            if (f.canAcceptCard(fc.topCard)) {
              const card = fc.removeCard();
              f.addCard(card);
              this.score += 10;
              if (f.length === 13) this.score += 50;
              this.moves++;
              madeMove = true;
              break;
            }
          }
        }
      }

      for (const t of this.tableauPiles) {
        if (t.isNotEmpty) {
          for (const f of this.foundationPiles) {
            if (f.canAcceptCard(t.topCard)) {
              const card = t.removeCard();
              f.addCard(card);
              this.score += 10;
              if (f.length === 13) this.score += 50;
              this.moves++;
              madeMove = true;
              break;
            }
          }
        }
        if (madeMove) break;
      }
    }

    if (!this.isGameWon) this._checkWinCondition();
    this.isGameWon = true;
  }

  /** Unused by the app's FreeCell scene. */
  tryAutoMoveToFoundation() {
    if (this._isAnimating) return false;
    if (this._lastMoveWasFromFoundation) {
      this._lastMoveWasFromFoundation = false;
      return false;
    }
    for (const fc of this.freeCellPiles) {
      if (fc.isNotEmpty) {
        for (const f of this.foundationPiles) {
          if (f.canAcceptCard(fc.topCard)) { this.moveCard(fc, f); return true; }
        }
      }
    }
    for (const t of this.tableauPiles) {
      if (t.isNotEmpty) {
        for (const f of this.foundationPiles) {
          if (f.canAcceptCard(t.topCard)) { this.moveCard(t, f); return true; }
        }
      }
    }
    return false;
  }

  // --- Timer ---

  /** Elapsed play time in seconds (Dart: a Duration). */
  get gameDuration() { return this.elapsedSeconds; }

  /** One second of play (the scene ticks it every second). */
  incrementTimer() {
    if (!this.isGameWon) this.elapsedSeconds++;
  }

  // --- Undo/Redo ---

  get canUndo() { return this.moveHistory.length !== 0 && !this._isAnimating; }
  get canRedo() { return this.redoHistory.length !== 0 && !this._isAnimating; }

  /** Undo counts as a move (moves++), and restores the score. */
  undo() {
    if (!this.canUndo) return false;
    if (this._isAnimating) return false;

    const lastMove = this.moveHistory.pop();
    this.redoHistory.push(new FreeCellMove({
      fromPile: lastMove.fromPile,
      toPile: lastMove.toPile,
      cards: lastMove.cards.slice(),
      previousScore: this.score,
      previousMoves: this.moves,
    }));

    this.score = lastMove.previousScore;
    this.moves++;

    const cardsToReturn = [];
    for (let i = 0; i < lastMove.cards.length; i++) {
      const card = lastMove.toPile.removeCard();
      if (card != null) cardsToReturn.unshift(card);
    }
    lastMove.fromPile.addCards(cardsToReturn);

    this.isGameWon = false;
    this._lastMoveWasFromFoundation = false;
    return true;
  }

  /** Redo counts as a move and re-runs the win check. */
  redo() {
    if (!this.canRedo) return false;
    if (this._isAnimating) return false;

    const redoMove = this.redoHistory.pop();
    this.moveHistory.push(new FreeCellMove({
      fromPile: redoMove.fromPile,
      toPile: redoMove.toPile,
      cards: redoMove.cards.slice(),
      previousScore: this.score,
      previousMoves: this.moves,
    }));

    this.score = redoMove.previousScore;
    this.moves++;

    const cardsToMove = [];
    for (let i = 0; i < redoMove.cards.length; i++) {
      const card = redoMove.fromPile.removeCard();
      if (card != null) cardsToMove.unshift(card);
    }
    redoMove.toPile.addCards(cardsToMove);

    this._checkWinCondition({ awardBonus: false });
    return true;
  }

  // --- Hints ---

  get _emptyFreeCells() { return this.freeCellPiles.filter((p) => p.isEmpty).length; }
  get _emptyColumns() { return this.tableauPiles.filter((p) => p.isEmpty).length; }

  /**
   * The app's score-based hint: every move is scored, the best one wins
   * (ties: the first found). Null when there is nothing to suggest.
   * @returns {Hint|null}
   */
  getHint() {
    let bestHint = null;
    let bestScore = -1;

    const emptyFreeCells = this._emptyFreeCells;
    const emptyColumns = this._emptyColumns;

    // --- Foundation moves (highest priority) ---
    for (const fc of this.freeCellPiles) {
      if (fc.isNotEmpty) {
        for (const f of this.foundationPiles) {
          if (f.canAcceptCard(fc.topCard)) {
            let score = this._hintScoreFoundation(fc.topCard);
            score += 5;
            if (score > bestScore) {
              bestScore = score;
              bestHint = new Hint({ sourceCard: fc.topCard, sourcePile: fc, destinationPile: f, cards: [fc.topCard] });
            }
          }
        }
      }
    }

    for (const t of this.tableauPiles) {
      if (t.isNotEmpty) {
        for (const f of this.foundationPiles) {
          if (f.canAcceptCard(t.topCard)) {
            const score = this._hintScoreFoundation(t.topCard);
            if (score > bestScore) {
              bestScore = score;
              bestHint = new Hint({ sourceCard: t.topCard, sourcePile: t, destinationPile: f, cards: [t.topCard] });
            }
          }
        }
      }
    }

    if (bestHint != null && bestScore >= 100) return bestHint;

    // --- Tableau-to-tableau moves ---
    for (const t of this.tableauPiles) {
      if (t.isEmpty) continue;
      const tc = t.cards;

      let maxValidLen = 1;
      for (let i = tc.length - 1; i > 0; i--) {
        if (tc[i - 1].isRed !== tc[i].isRed && tc[i - 1].value === tc[i].value + 1) {
          maxValidLen++;
        } else {
          break;
        }
      }

      for (let len = maxValidLen; len >= 1; len--) {
        const seq = tc.slice(tc.length - len);

        for (const dest of this.tableauPiles) {
          if (dest === t) continue;
          const toEmpty = dest.isEmpty;

          if (toEmpty) {
            if (len === tc.length) continue; // Entire pile → pointless
            if (!this.canMoveSequence(seq, { toEmptyColumn: true })) continue;
          } else {
            const destTop = dest.topCard;
            if (destTop.isRed === seq[0].isRed || destTop.value !== seq[0].value + 1) continue;
            if (!this.canMoveSequence(seq)) continue;
          }

          const score = this._hintScoreTableauMove(t, seq, dest, toEmpty, emptyFreeCells, emptyColumns);
          if (score > bestScore) {
            bestScore = score;
            bestHint = new Hint({ sourceCard: seq[0], sourcePile: t, destinationPile: dest, cards: seq });
          }
        }
      }
    }

    // --- Free cell to tableau ---
    for (const fc of this.freeCellPiles) {
      if (fc.isEmpty) continue;
      const card = fc.topCard;

      let bestFcHint = null;
      let bestFcScore = -1;

      for (const t of this.tableauPiles) {
        if (t.isEmpty) {
          let score = 40;
          if (card.rank === KING) {
            score += 30;
          } else if (this._hasStrandedCardForNewTarget(card)) {
            score += 20;
          } else {
            continue; // Don't waste an empty column
          }
          if (score > bestFcScore) {
            bestFcScore = score;
            bestFcHint = new Hint({ sourceCard: card, sourcePile: fc, destinationPile: t, cards: [card] });
          }
        } else {
          const topCard = t.topCard;
          if (topCard.isRed !== card.isRed && topCard.value === card.value + 1) {
            let score = 55;
            if (emptyFreeCells <= 1) score += 25;
            if (this._hasStrandedCardForNewTarget(card)) score += 30;
            const tc = t.cards;
            if (tc.length >= 2) {
              const below = tc[tc.length - 2];
              if (below.isRed !== topCard.isRed && below.value === topCard.value + 1) score += 10;
            }
            if (score > bestFcScore) {
              bestFcScore = score;
              bestFcHint = new Hint({ sourceCard: card, sourcePile: fc, destinationPile: t, cards: [card] });
            }
          }
        }
      }

      if (bestFcHint != null && bestFcScore > bestScore) {
        bestScore = bestFcScore;
        bestHint = bestFcHint;
      }
    }

    // --- Tableau to free cell (last resort) ---
    if (bestHint == null && emptyFreeCells > 0) {
      let bestFcStoreHint = null;
      let bestFcStoreScore = -1;

      let targetFreeCell = null;
      for (const fc of this.freeCellPiles) {
        if (fc.isEmpty) { targetFreeCell = fc; break; }
      }

      if (targetFreeCell != null) {
        for (const t of this.tableauPiles) {
          if (t.isEmpty || t.cards.length < 2) continue;
          const tc = t.cards;
          const topCard = t.topCard;
          const cardBelow = tc[tc.length - 2];

          let score = 1;

          for (const f of this.foundationPiles) {
            if (f.canAcceptCard(cardBelow)) { score += 100; break; }
          }

          if (score < 50) {
            const dist = this._foundationDistance(cardBelow);
            if (dist >= 1 && dist <= 3) score += (4 - dist) * 12;
          }

          if (this._hasStrandedCardForNewTarget(cardBelow, [topCard])) score += 40;

          if (emptyFreeCells === 1) score -= 15;

          if (score > bestFcStoreScore) {
            bestFcStoreScore = score;
            bestFcStoreHint = new Hint({ sourceCard: topCard, sourcePile: t, destinationPile: targetFreeCell, cards: [topCard] });
          }
        }

        if (bestFcStoreHint != null && bestFcStoreScore > 0) {
          bestHint = bestFcStoreHint;
          bestScore = bestFcStoreScore;
        } else {
          for (const t of this.tableauPiles) {
            if (t.isNotEmpty) {
              return new Hint({
                sourceCard: t.topCard, sourcePile: t, destinationPile: targetFreeCell,
                cards: [], isGenericFreeCell: true,
              });
            }
          }
        }
      }
    }

    return bestHint;
  }

  _hintScoreFoundation(card) {
    if (card.rank === ACE) return 110;
    if (card.rank === TWO) return 105;

    const targetRank = card.value - 1;
    let oppositeColorCount = 0;
    let oppositeColorReady = 0;

    for (const f of this.foundationPiles) {
      if (f.isEmpty) continue;
      if (f.cards[0].isRed !== card.isRed) {
        oppositeColorCount++;
        if (f.cards.length >= targetRank) oppositeColorReady++;
      }
    }

    if (oppositeColorReady >= 2 ||
      (oppositeColorCount < 2 && oppositeColorReady === oppositeColorCount)) {
      return 100;
    }
    return 60 + card.value;
  }

  _hintScoreTableauMove(source, seq, dest, toEmpty, emptyFreeCells, emptyColumns) {
    let score = 0;
    const sc = source.cards;
    const emptiesSource = seq.length === sc.length;

    if (emptiesSource) {
      score += 200;
    } else {
      const cardBelow = sc[sc.length - seq.length - 1];
      const breaksSequence = cardBelow.isRed !== seq[0].isRed && cardBelow.value === seq[0].value + 1;

      let unlocksFoundation = false;
      for (const f of this.foundationPiles) {
        if (f.canAcceptCard(cardBelow)) {
          score += 150;
          unlocksFoundation = true;
          break;
        }
      }

      if (!unlocksFoundation) {
        const dist = this._foundationDistance(cardBelow);
        if (dist >= 1 && dist <= 3) score += (4 - dist) * 15;
      }

      if (this._hasStrandedCardForNewTarget(cardBelow, seq)) score += 80;

      if (breaksSequence) {
        score -= 40;
      } else {
        score += 30;
      }
    }

    if (toEmpty) {
      if (seq[0].rank === KING) {
        score += emptyColumns <= 1 ? 60 : 80;
      } else {
        score -= 30;
        if (emptyColumns <= 1) score -= 30;
      }
    } else {
      const dc = dest.cards;
      let destRunLen = 1;
      for (let i = dc.length - 1; i > 0; i--) {
        if (dc[i - 1].isRed !== dc[i].isRed && dc[i - 1].value === dc[i].value + 1) {
          destRunLen++;
        } else {
          break;
        }
      }
      if (destRunLen >= 3) score += 10;
      if (destRunLen >= 5) score += 10;
    }

    if (score <= 0) return -1;
    score += seq.length;
    return score;
  }

  _foundationDistance(card) {
    for (const f of this.foundationPiles) {
      if (f.isNotEmpty && f.cards[0].suit === card.suit) {
        return card.value - f.cards.length - 1;
      }
    }
    return card.value - 1;
  }

  _hasStrandedCardForNewTarget(newTarget, excludeFromCandidates = null) {
    const neededValue = newTarget.value - 1;
    if (neededValue < 1) return false;
    const neededIsRed = !newTarget.isRed;

    for (const pile of this.tableauPiles) {
      if (pile.isEmpty) continue;
      const top = pile.topCard;
      if (excludeFromCandidates != null && containsCard(excludeFromCandidates, top)) continue;
      if (top.value === neededValue && top.isRed === neededIsRed) {
        if (this._isCardStrandedNow(top)) return true;
      }
    }
    for (const fc of this.freeCellPiles) {
      if (fc.isEmpty) continue;
      const card = fc.topCard;
      if (card.value === neededValue && card.isRed === neededIsRed) {
        if (this._isCardStrandedNow(card)) return true;
      }
    }
    return false;
  }

  _isCardStrandedNow(card) {
    for (const pile of this.tableauPiles) {
      if (pile.isEmpty) continue;
      const top = pile.topCard;
      if (top.isRed !== card.isRed && top.value === card.value + 1) return false;
    }
    if (this._emptyColumns > 0) return false;
    return true;
  }

  // --- Save/Load ---

  /** The app's save (saveGame's gameData), as a plain object. */
  toJSON() {
    return {
      freeCellPiles: this.freeCellPiles.map((p) => p.toJSON()),
      foundationPiles: this.foundationPiles.map((p) => p.toJSON()),
      tableauPiles: this.tableauPiles.map((p) => p.toJSON()),
      score: this.score,
      moves: this.moves,
      startTime: this.startTime ? dartIsoString(this.startTime) : null,
      isGameWon: this.isGameWon,
      moveHistory: this.moveHistory.map((m) => m.toJSON()),
      redoHistory: this.redoHistory.map((m) => m.toJSON()),
      lastMoveWasFromFoundation: this._lastMoveWasFromFoundation,
      initialGameState: this._initialGameState,
      timedGameDurationSeconds: this.timedGameDurationSeconds,
      timedGameRemainingSeconds: this.timedGameRemainingSeconds,
      isTimedGameExpired: this.isTimedGameExpired,
      elapsedSeconds: this.elapsedSeconds,
      dailyChallengeSeed: this.dailyChallengeSeed,
      dailyDealSeed: this.dailyDealSeed,
      normalGameSeed: this.normalGameSeed,
      undoCountThisGame: this.undoCountThisGame,
      bonusUndosRemaining: this.bonusUndosRemaining,
      hintCountThisGame: this.hintCountThisGame,
      bonusHintsRemaining: this.bonusHintsRemaining,
      usedFreeCell: this._usedFreeCell,
    };
  }

  /** saveGame(): the JSON string the app writes under `saveKey`. */
  saveGame() {
    return JSON.stringify(this.toJSON());
  }

  /**
   * loadGame(mode): restores a save string (null/undefined = no save).
   * Returns false on a missing or unreadable save — like the app, a bad
   * save can leave the board half-read, so deal a new game then.
   * @param {string|null|undefined} jsonString
   * @param {number} mode FreeCellGameMode
   */
  loadGame(jsonString, mode) {
    try {
      this.gameMode = mode;
      if (jsonString == null) return false;

      const gameData = asMap(JSON.parse(jsonString));
      this._clearAllPiles();

      this.freeCellPiles.length = 0;
      for (const j of asList(gameData.freeCellPiles)) this.freeCellPiles.push(pileFromJSON(j));
      this.foundationPiles.length = 0;
      for (const j of asList(gameData.foundationPiles)) this.foundationPiles.push(pileFromJSON(j));
      this.tableauPiles.length = 0;
      for (const j of asList(gameData.tableauPiles)) {
        const pile = pileFromJSON(j);
        pile.allowAnyOnEmpty = true; // FreeCell allows any card on empty columns
        this.tableauPiles.push(pile);
      }

      this.score = asInt(gameData.score);
      this.moves = asInt(gameData.moves);
      this.isGameWon = asBool(gameData.isGameWon);
      this._lastMoveWasFromFoundation = asBool(gameData.lastMoveWasFromFoundation);

      if (gameData.startTime != null) this.startTime = parseDartDate(gameData.startTime);

      this.moveHistory.length = 0;
      for (const moveData of asList(gameData.moveHistory)) {
        this.moveHistory.push(FreeCellMove.fromJSON(moveData, this));
      }

      this.redoHistory.length = 0;
      const redoData = gameData.redoHistory;
      if (redoData != null) {
        for (const moveData of asList(redoData)) {
          this.redoHistory.push(FreeCellMove.fromJSON(moveData, this));
        }
      }

      if (gameData.initialGameState != null) {
        this._initialGameState = asMap(gameData.initialGameState);
      }

      this.timedGameDurationSeconds = asIntOrNull(gameData.timedGameDurationSeconds);
      this.timedGameRemainingSeconds = asIntOrNull(gameData.timedGameRemainingSeconds);
      this.isTimedGameExpired = asBoolOrNull(gameData.isTimedGameExpired) ?? false;
      this.elapsedSeconds = asIntOrNull(gameData.elapsedSeconds) ?? 0;
      this.dailyChallengeSeed = asIntOrNull(gameData.dailyChallengeSeed);
      this.dailyDealSeed = asIntOrNull(gameData.dailyDealSeed);
      this.normalGameSeed = asIntOrNull(gameData.normalGameSeed);
      this.undoCountThisGame = asIntOrNull(gameData.undoCountThisGame) ?? 0;
      this.bonusUndosRemaining = asIntOrNull(gameData.bonusUndosRemaining) ?? 0;
      this.hintCountThisGame = asIntOrNull(gameData.hintCountThisGame) ?? 0;
      this.bonusHintsRemaining = asIntOrNull(gameData.bonusHintsRemaining) ?? 0;
      this._usedFreeCell = asBoolOrNull(gameData.usedFreeCell) ?? false;

      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * A fresh state from a save object (toJSON's shape), or null when it
   * does not load. Same as `new FreeCellGameState().loadGame(...)`.
   */
  static fromJSON(data, mode) {
    const g = new FreeCellGameState();
    return g.loadGame(JSON.stringify(data), mode) ? g : null;
  }

  /**
   * hasSavedGame(mode, todaySeed) on the stored string. For a daily whose
   * saved seed is not `todaySeed`, the app deletes the save: `removeKey`.
   * @returns {{hasSave:boolean, removeKey:boolean}}
   */
  static hasSavedGame(jsonString, mode, { todaySeed = null } = {}) {
    try {
      if (jsonString == null) return { hasSave: false, removeKey: false };
      if (mode === FreeCellGameMode.dailyChallenge && todaySeed != null) {
        const gameData = asMap(JSON.parse(jsonString));
        const savedSeed = asIntOrNull(gameData.dailyChallengeSeed);
        if (savedSeed !== todaySeed) return { hasSave: false, removeKey: true };
      }
      return { hasSave: true, removeKey: false };
    } catch (_) {
      return { hasSave: false, removeKey: false };
    }
  }

  /** getSavedGameElapsedSeconds: the stored game's elapsed seconds, or null. */
  static getSavedGameElapsedSeconds(jsonString) {
    try {
      if (jsonString == null) return null;
      const gameData = asMap(JSON.parse(jsonString));
      return asIntOrNull(gameData.elapsedSeconds) ?? 0;
    } catch (_) {
      return null;
    }
  }

  /** getSavedTimedDurationSeconds: the stored timed game's length, null if none or expired. */
  static getSavedTimedDurationSeconds(jsonString) {
    try {
      if (jsonString == null) return null;
      const gameData = asMap(JSON.parse(jsonString));
      if (gameData.isTimedGameExpired === true) return null;
      return asIntOrNull(gameData.timedGameDurationSeconds);
    } catch (_) {
      return null;
    }
  }

  // --- Pile Finding ---

  _findPileByTypeAndIndex(type, index) {
    switch (type) {
      case PileType.freeCell:
        if (index != null && index >= 0 && index < this.freeCellPiles.length) return this.freeCellPiles[index];
        break;
      case PileType.foundation:
        if (index != null && index >= 0 && index < this.foundationPiles.length) return this.foundationPiles[index];
        break;
      case PileType.tableau:
        if (index != null && index >= 0 && index < this.tableauPiles.length) return this.tableauPiles[index];
        break;
      default:
        break;
    }
    return null;
  }

  // --- Dimmed Cards ---

  /** Face-up cards that are not part of a movable run (drawn dimmed). */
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
          if (current.isRed === below.isRed || current.value !== below.value + 1) break;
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
    for (const pile of this.freeCellPiles) if (pile.isNotEmpty) visible.push(pile.topCard);
    for (const pile of this.foundationPiles) if (pile.isNotEmpty) visible.push(pile.topCard);
    for (const pile of this.tableauPiles) visible.push(...pile.cards);
    return visible;
  }

  /** Always true in FreeCell. */
  areAllCardsRevealed() { return true; }
}
