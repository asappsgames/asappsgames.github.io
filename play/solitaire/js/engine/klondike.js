/**
 * Klondike: the game state (piles, moves, scoring, undo/redo, hints,
 * auto-complete, restart, save format).
 *
 * Port of the Flutter app's lib/game/models/game_state.dart
 * (SolitaireGameState, Hint, GameMove). Same names, same rules, same order of
 * operations — including the app's quirks, which are deliberate here because
 * the web game must behave exactly like the app:
 *  - moving cards back and forth never gains points: waste to column is +5,
 *    column to column nothing, and a card that leaves a foundation gives
 *    back its 10 (and the suit's 50, if it was complete). moveCards onto a
 *    foundation scores nothing;
 *  - undo and redo both count as a move (moves++);
 *  - a card already on a foundation never moves to another foundation;
 *  - autoCompleteGame() (the "skip") records no history and always ends
 *    with isGameWon = true;
 *  - a GameMove holds the LIVE card objects, so a saved history records each
 *    card's face state at save time (after a load they are frozen copies).
 * Proven identical to the Dart model by the differential driver in
 * _design/parity-solitaire (README-klondike.txt).
 *
 * What replaces Dart here:
 *  - Random(seed) shuffles are not ported. A deal comes from the deal data as
 *    a layout {t:[7 strings], s:"stock"} (see newGameFromLayout); the cards
 *    are dealt exactly as _dealFromDeck deals the shuffled deck.
 *  - SharedPreferences: saveGame/loadGame become toJSON()/loadFromJSON(); the
 *    UI stores the JSON string under `saveKey`.
 *  - DateTime.now(): the state reads time only through `clock` (inject one
 *    for tests); startTime is kept as the app's toIso8601String() text.
 *  - Crashlytics non-fatals: dropped (the guarded branches still behave the
 *    same).
 *
 * Pure module: no DOM, no storage, no timers.
 */
import { PlayingCard, PileType, CardPile, CardSequence } from './common.js';

/** GameMode (game_state.dart), by name. Not saved: loadFromJSON is told. */
export const GameMode = Object.freeze({
  normal: 'normal',
  dailyChallenge: 'dailyChallenge',
  timed: 'timed',
});

/** Card char of the deal data: id → CARD_CHARS[id]. */
export const CARD_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const KING = 12;

/** Dart's DateTime.toIso8601String() for a local time (ms precision). */
export function dartIsoString(date) {
  const p2 = (n) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const yy = y >= 0 && y <= 9999 ? String(y).padStart(4, '0') : String(y);
  return `${yy}-${p2(date.getMonth() + 1)}-${p2(date.getDate())}T${p2(date.getHours())}` +
    `:${p2(date.getMinutes())}:${p2(date.getSeconds())}.${String(date.getMilliseconds()).padStart(3, '0')}`;
}

/** Index of `card` in `list` by suit + rank (the app's PlayingCard ==). */
function indexOfCard(list, card) {
  for (let i = 0; i < list.length; i++) if (list[i].equals(card)) return i;
  return -1;
}

/** Dart `x as int` (throws like the cast would). */
function asInt(v) {
  if (!Number.isInteger(v)) throw new TypeError('expected int');
  return v;
}
/** Dart `x as int?`. */
function asIntOrNull(v) {
  if (v === null || v === undefined) return null;
  return asInt(v);
}
/** Dart `x as bool`. */
function asBool(v) {
  if (typeof v !== 'boolean') throw new TypeError('expected bool');
  return v;
}
/** Dart `x as bool?`. */
function asBoolOrNull(v) {
  if (v === null || v === undefined) return null;
  return asBool(v);
}
/** Dart `x as List<dynamic>`. */
function asList(v) {
  if (!Array.isArray(v)) throw new TypeError('expected list');
  return v;
}

/**
 * The deck order (index 0 = bottom, last = the first card dealt) whose deal
 * gives `layout`. _dealFromDeck deals with removeLast: columns 0..6, row by
 * row, then the rest onto the stock.
 * @param {{t:string[], s:string}} layout
 * @returns {number[]} card ids
 */
export function deckFromLayout(layout) {
  if (!layout || !Array.isArray(layout.t) || layout.t.length !== 7 || typeof layout.s !== 'string') {
    throw new TypeError('layout must be {t:[7 strings], s:string}');
  }
  const dealt = [];
  for (let col = 0; col < 7; col++) {
    const s = layout.t[col];
    if (typeof s !== 'string' || s.length !== col + 1) throw new RangeError(`layout column ${col} must hold ${col + 1} cards`);
    for (const c of s) dealt.push(c);
  }
  for (const c of layout.s) dealt.push(c);
  if (dealt.length !== 52) throw new RangeError('layout must hold 52 cards');
  const ids = dealt.map((c) => {
    const id = CARD_CHARS.indexOf(c);
    if (id < 0) throw new RangeError(`bad card char ${c}`);
    return id;
  });
  if (new Set(ids).size !== 52) throw new RangeError('layout repeats a card');
  return ids.reverse();
}

/** Hint (game_state.dart): the move the hint pulses. */
export class Hint {
  constructor({ sourceCard, sourcePile, destinationPile, cards, isStockFlip = false,
    isStockReset = false, isGenericFreeCell = false }) {
    this.sourceCard = sourceCard;
    this.sourcePile = sourcePile;
    this.destinationPile = destinationPile;
    this.cards = cards;
    this.isStockFlip = isStockFlip;
    this.isStockReset = isStockReset;
    /** FreeCell only ("move a card to a free cell"); always false here. */
    this.isGenericFreeCell = isGenericFreeCell;
  }
}

/** GameMove (game_state.dart): one undo record. `cards` are live objects. */
export class GameMove {
  constructor({ fromPile, toPile, cards, wasCardFlipped = false, previousScore, previousMoves,
    wasFromStock = false }) {
    this.fromPile = fromPile;
    this.toPile = toPile;
    this.cards = cards;
    this.wasCardFlipped = wasCardFlipped;
    this.previousScore = previousScore;
    this.previousMoves = previousMoves;
    this.wasFromStock = wasFromStock;
  }

  /** The app's save format. */
  toJSON() {
    return {
      fromPileType: this.fromPile.type,
      fromPileIndex: this.fromPile.foundationSuit ?? this.fromPile.tableauColumn,
      toPileType: this.toPile.type,
      toPileIndex: this.toPile.foundationSuit ?? this.toPile.tableauColumn,
      cards: this.cards.map((c) => c.toJSON()),
      wasCardFlipped: this.wasCardFlipped,
      previousScore: this.previousScore,
      previousMoves: this.previousMoves,
      wasFromStock: this.wasFromStock,
    };
  }

  /** GameMove.fromJson: resolves the piles on `gameState`; throws if missing. */
  static fromJSON(json, gameState) {
    const fromType = asInt(json.fromPileType);
    const toType = asInt(json.toPileType);
    if (fromType < 0 || fromType > 4 || toType < 0 || toType > 4) throw new RangeError('bad pile type');
    const fromIndex = asIntOrNull(json.fromPileIndex);
    const toIndex = asIntOrNull(json.toPileIndex);
    const fromPile = gameState._findPileByTypeAndIndex(fromType, fromIndex);
    const toPile = gameState._findPileByTypeAndIndex(toType, toIndex);
    if (fromPile == null || toPile == null) throw new Error('Could not find piles for move');
    const cards = [];
    for (const cardData of asList(json.cards)) cards.push(PlayingCard.fromJSON(cardData));
    return new GameMove({
      fromPile,
      toPile,
      cards,
      wasCardFlipped: asBool(json.wasCardFlipped),
      previousScore: asInt(json.previousScore),
      previousMoves: asInt(json.previousMoves),
      wasFromStock: asBool(json.wasFromStock),
    });
  }
}

/** SolitaireGameState (game_state.dart): the Klondike model. */
export class SolitaireGameState {
  /** @param {{clock?: () => Date}} [opts] clock: the time source for startTime. */
  constructor({ clock = () => new Date() } = {}) {
    this.clock = clock;
    /** @type {CardPile} */ this.stockPile = null;
    /** @type {CardPile} */ this.wastePile = null;
    /** @type {CardPile[]} */ this.foundationPiles = [];
    /** @type {CardPile[]} */ this.tableauPiles = [];

    this.score = 0;
    this.moves = 0;
    /** The app's DateTime.toIso8601String() text, or null. */
    this.startTime = null;
    this.isGameWon = false;
    /** Seconds played; the UI calls incrementTimer() once a second. */
    this.elapsedSeconds = 0;
    /** 1 = Draw 1, 3 = Draw 3; fixed for the game. */
    this.drawMode = 1;
    this.gameMode = GameMode.normal;
    /** Daily challenge identity (YYYYMMDD), or null. */
    this.dailyChallengeSeed = null;
    /** The app's solver-verified deal seed (normal/timed), or null. */
    this.normalGameSeed = null;
    this.timedGameDurationSeconds = null;
    /** Updated by the UI's countdown. */
    this.timedGameRemainingSeconds = null;
    this.isTimedGameExpired = false;
    this.undoCountThisGame = 0;
    this.bonusUndosRemaining = 0;
    this.hintCountThisGame = 0;
    this.bonusHintsRemaining = 0;
    /** @type {GameMove[]} */ this.moveHistory = [];
    /** @type {GameMove[]} */ this.redoHistory = [];
    /** Deal-time snapshot for restartGame (plain JSON). */
    this._initialGameState = null;
    this._isAnimating = false;
    this._lastMoveWasFromFoundation = false;
    /** Past daily replay: routes the save to its own slot. Not saved. */
    this.isPastDailyChallenge = false;
    this._initializePiles();
  }

  /** The app's SharedPreferences key for this mode's save. */
  get saveKey() {
    switch (this.gameMode) {
      case GameMode.normal: return 'solitaire_game_save_normal';
      case GameMode.dailyChallenge:
        return this.isPastDailyChallenge ? 'solitaire_game_save_past_daily' : 'solitaire_game_save_daily';
      case GameMode.timed: return 'solitaire_game_save_timed';
      default: return 'solitaire_game_save_normal';
    }
  }

  get isAnimating() { return this._isAnimating; }
  setAnimating(value) { this._isAnimating = value; }

  /** The last move came off a foundation (blocks one tryAutoMoveToFoundation). */
  get lastMoveWasFromFoundation() { return this._lastMoveWasFromFoundation; }

  _initializePiles() {
    this.stockPile = new CardPile({ type: PileType.stock });
    this.wastePile = new CardPile({ type: PileType.waste });
    this.foundationPiles = [0, 1, 2, 3].map((i) => new CardPile({ type: PileType.foundation, foundationSuit: i }));
    this.tableauPiles = [0, 1, 2, 3, 4, 5, 6].map((i) => new CardPile({ type: PileType.tableau, tableauColumn: i }));
  }

  _now() { return dartIsoString(this.clock()); }

  /**
   * newGame (normal mode). The app shuffles with Random(seed); here the
   * shuffled deal comes in as `layout` (or `deck`, the deck order).
   * @param {{drawMode?: number, seed?: number|null, layout?: {t:string[], s:string}, deck?: number[]}} o
   */
  newGame({ drawMode = 1, seed = null, layout = null, deck = null } = {}) {
    const order = deck ?? (layout ? deckFromLayout(layout) : null);
    if (!order) throw new TypeError('newGame needs the deal (layout or deck)');
    this.gameMode = GameMode.normal;
    this.normalGameSeed = seed;
    this._clearAllPiles();
    this._dealFromDeck(order);
    this.score = 0;
    this.moves = 0;
    this.startTime = this._now();
    this.isGameWon = false;
    this.drawMode = drawMode;
    this.moveHistory.length = 0;
    this.redoHistory.length = 0;
    this._lastMoveWasFromFoundation = false;
    this._isAnimating = false;
    this.timedGameDurationSeconds = null;
    this.timedGameRemainingSeconds = null;
    this.isTimedGameExpired = false;
    this.elapsedSeconds = 0;
    this._saveInitialState();
  }

  /**
   * newDailyChallenge: always Draw 1. `seed` is the date identity (YYYYMMDD).
   * @param {{seed: number, layout?: {t:string[], s:string}, deck?: number[]}} o
   */
  newDailyChallenge({ seed, layout = null, deck = null }) {
    const order = deck ?? (layout ? deckFromLayout(layout) : null);
    if (!order) throw new TypeError('newDailyChallenge needs the deal (layout or deck)');
    this.gameMode = GameMode.dailyChallenge;
    this.dailyChallengeSeed = seed;
    this.normalGameSeed = null;
    this._clearAllPiles();
    this._dealFromDeck(order);
    this.score = 0;
    this.moves = 0;
    this.startTime = this._now();
    this.isGameWon = false;
    this.drawMode = 1;
    this.moveHistory.length = 0;
    this.redoHistory.length = 0;
    this._lastMoveWasFromFoundation = false;
    this._isAnimating = false;
    this.timedGameDurationSeconds = null;
    this.timedGameRemainingSeconds = null;
    this.isTimedGameExpired = false;
    this.elapsedSeconds = 0;
    this._saveInitialState();
  }

  /**
   * newTimedGame: countdown game.
   * @param {{durationSeconds: number, drawMode?: number, seed?: number|null,
   *   layout?: {t:string[], s:string}, deck?: number[]}} o
   */
  newTimedGame({ durationSeconds, drawMode = 1, seed = null, layout = null, deck = null }) {
    const order = deck ?? (layout ? deckFromLayout(layout) : null);
    if (!order) throw new TypeError('newTimedGame needs the deal (layout or deck)');
    this.gameMode = GameMode.timed;
    this.normalGameSeed = seed;
    this._clearAllPiles();
    this._dealFromDeck(order);
    this.score = 0;
    this.moves = 0;
    this.startTime = this._now();
    this.isGameWon = false;
    this.drawMode = drawMode;
    this.moveHistory.length = 0;
    this.redoHistory.length = 0;
    this._lastMoveWasFromFoundation = false;
    this._isAnimating = false;
    this.timedGameDurationSeconds = durationSeconds;
    this.timedGameRemainingSeconds = durationSeconds;
    this.isTimedGameExpired = false;
    this.elapsedSeconds = 0;
    this._saveInitialState();
  }

  _saveInitialState() {
    this._initialGameState = {
      stockPile: this.stockPile.toJSON(),
      wastePile: this.wastePile.toJSON(),
      foundationPiles: this.foundationPiles.map((p) => p.toJSON()),
      tableauPiles: this.tableauPiles.map((p) => p.toJSON()),
      startTime: this.startTime,
      drawMode: this.drawMode,
      timedGameDurationSeconds: this.timedGameDurationSeconds,
    };
  }

  /** Back to the deal-time snapshot. False when there is none. */
  restartGame() {
    const init = this._initialGameState;
    if (init == null) return false;
    this._clearAllPiles();
    this.stockPile = CardPile.fromJSON(init.stockPile);
    this.wastePile = CardPile.fromJSON(init.wastePile);
    this.foundationPiles.length = 0;
    for (const pileData of init.foundationPiles) this.foundationPiles.push(CardPile.fromJSON(pileData));
    this.tableauPiles.length = 0;
    for (const pileData of init.tableauPiles) this.tableauPiles.push(CardPile.fromJSON(pileData));
    this.score = 0;
    this.moves = 0;
    if (init.startTime != null) this.startTime = this._now();
    this.isGameWon = false;
    this.drawMode = init.drawMode ?? 1;
    this.moveHistory.length = 0;
    this.redoHistory.length = 0;
    this._lastMoveWasFromFoundation = false;
    this._isAnimating = false;
    this.timedGameDurationSeconds = init.timedGameDurationSeconds ?? null;
    if (this.timedGameDurationSeconds != null) this.timedGameRemainingSeconds = this.timedGameDurationSeconds;
    this.isTimedGameExpired = false;
    this.elapsedSeconds = 0;
    return true;
  }

  get canRestart() { return this._initialGameState != null; }

  _clearAllPiles() {
    this.stockPile.clear();
    this.wastePile.clear();
    for (const p of this.foundationPiles) p.clear();
    for (const p of this.tableauPiles) p.clear();
  }

  /** _dealFromDeck: `deck` = card ids, index 0 = bottom (dealCard = removeLast). */
  _dealFromDeck(deck) {
    const cards = deck.map((id) => PlayingCard.fromId(id));
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row <= col; row++) {
        const card = cards.length ? cards.pop() : null;
        if (card != null) {
          card.isFlipped = row === col;
          this.tableauPiles[col].addCard(card);
        }
      }
    }
    while (cards.length) {
      const card = cards.pop();
      card.isFlipped = false;
      this.stockPile.addCard(card);
    }
  }

  /** saveGame's JSON body (the app's save format). */
  toJSON() {
    return {
      stockPile: this.stockPile.toJSON(),
      wastePile: this.wastePile.toJSON(),
      foundationPiles: this.foundationPiles.map((p) => p.toJSON()),
      tableauPiles: this.tableauPiles.map((p) => p.toJSON()),
      score: this.score,
      moves: this.moves,
      startTime: this.startTime,
      isGameWon: this.isGameWon,
      drawMode: this.drawMode,
      moveHistory: this.moveHistory.map((m) => m.toJSON()),
      redoHistory: this.redoHistory.map((m) => m.toJSON()),
      lastMoveWasFromFoundation: this._lastMoveWasFromFoundation,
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
    };
  }

  /**
   * loadGame body: restores a save (parsed JSON) into this state. `mode` is
   * the save slot's mode (not stored in the JSON). Returns false on a bad
   * save — like the app, fields read before the failure stay changed.
   * Fields the save leaves out keep their current value where the app's do
   * (startTime, initialGameState).
   */
  loadFromJSON(gameData, mode) {
    try {
      this.gameMode = mode;
      if (gameData == null) return false;
      if (typeof gameData === 'string') gameData = JSON.parse(gameData);
      this._clearAllPiles();
      this.stockPile = CardPile.fromJSON(gameData.stockPile);
      this.wastePile = CardPile.fromJSON(gameData.wastePile);
      this.foundationPiles.length = 0;
      for (const pileData of asList(gameData.foundationPiles)) this.foundationPiles.push(CardPile.fromJSON(pileData));
      this.tableauPiles.length = 0;
      for (const pileData of asList(gameData.tableauPiles)) this.tableauPiles.push(CardPile.fromJSON(pileData));
      this.score = asInt(gameData.score);
      this.moves = asInt(gameData.moves);
      this.isGameWon = asBool(gameData.isGameWon);
      this.drawMode = asIntOrNull(gameData.drawMode) ?? 1;
      this._lastMoveWasFromFoundation = asBool(gameData.lastMoveWasFromFoundation);
      if (gameData.startTime != null) {
        if (typeof gameData.startTime !== 'string') throw new TypeError('expected String');
        this.startTime = gameData.startTime;
      }
      this.moveHistory.length = 0;
      for (const moveData of asList(gameData.moveHistory)) this.moveHistory.push(GameMove.fromJSON(moveData, this));
      this.redoHistory.length = 0;
      const redoData = gameData.redoHistory;
      if (redoData != null) {
        for (const moveData of asList(redoData)) this.redoHistory.push(GameMove.fromJSON(moveData, this));
      }
      if (gameData.initialGameState != null) this._initialGameState = gameData.initialGameState;
      this.timedGameDurationSeconds = asIntOrNull(gameData.timedGameDurationSeconds);
      this.timedGameRemainingSeconds = asIntOrNull(gameData.timedGameRemainingSeconds);
      this.isTimedGameExpired = asBoolOrNull(gameData.isTimedGameExpired) ?? false;
      this.elapsedSeconds = asIntOrNull(gameData.elapsedSeconds) ?? 0;
      this.dailyChallengeSeed = asIntOrNull(gameData.dailyChallengeSeed);
      this.normalGameSeed = asIntOrNull(gameData.normalGameSeed);
      this.undoCountThisGame = asIntOrNull(gameData.undoCountThisGame) ?? 0;
      this.bonusUndosRemaining = asIntOrNull(gameData.bonusUndosRemaining) ?? 0;
      this.hintCountThisGame = asIntOrNull(gameData.hintCountThisGame) ?? 0;
      this.bonusHintsRemaining = asIntOrNull(gameData.bonusHintsRemaining) ?? 0;
      return true;
    } catch (e) {
      return false;
    }
  }

  /** A fresh state loaded from a save; null if the save is bad. */
  static fromJSON(gameData, mode, { clock, isPastDailyChallenge = false } = {}) {
    const g = new SolitaireGameState(clock ? { clock } : undefined);
    g.isPastDailyChallenge = isPastDailyChallenge;
    return g.loadFromJSON(gameData, mode) ? g : null;
  }

  _findPileByTypeAndIndex(type, index) {
    switch (type) {
      case PileType.stock: return this.stockPile;
      case PileType.waste: return this.wastePile;
      case PileType.foundation:
        if (index != null && index >= 0 && index < this.foundationPiles.length) return this.foundationPiles[index];
        break;
      case PileType.tableau:
        if (index != null && index >= 0 && index < this.tableauPiles.length) return this.tableauPiles[index];
        break;
      default: break;
    }
    return null;
  }

  peekTopCard(pile) { return pile.topCard; }

  peekCardSequence(pile, count) {
    if (pile.cards.length < count) return null;
    return pile.cards.slice(pile.cards.length - count);
  }

  /** Stock tap: draw drawMode cards, or recycle the waste when the stock is empty. */
  flipStockCard() {
    if (this._isAnimating) return false;
    const drawCount = this.drawMode;
    if (this.stockPile.isEmpty) {
      if (this.wastePile.isEmpty) return false;
      const wasteCards = this.wastePile.cards.slice().reverse();
      this.moveHistory.push(new GameMove({
        fromPile: this.wastePile,
        toPile: this.stockPile,
        cards: wasteCards,
        wasCardFlipped: false,
        previousScore: this.score,
        previousMoves: this.moves,
        wasFromStock: true,
      }));
      this.redoHistory.length = 0;
      while (this.wastePile.isNotEmpty) {
        const card = this.wastePile.removeCard();
        if (card != null) {
          card.isFlipped = false;
          this.stockPile.addCard(card);
        }
      }
      this.moves++;
      this._lastMoveWasFromFoundation = false;
      return true;
    }
    const cardsToDraw = Math.min(Math.max(drawCount, 1), this.stockPile.length);
    const drawnCards = [];
    for (let i = 0; i < cardsToDraw; i++) {
      if (this.stockPile.length > i) drawnCards.push(this.stockPile.cards[this.stockPile.length - 1 - i]);
    }
    if (drawnCards.length === 0) return false;
    this.moveHistory.push(new GameMove({
      fromPile: this.stockPile,
      toPile: this.wastePile,
      cards: drawnCards.slice(),
      wasCardFlipped: false,
      previousScore: this.score,
      previousMoves: this.moves,
      wasFromStock: true,
    }));
    this.redoHistory.length = 0;
    for (let i = drawnCards.length - 1; i >= 0; i--) {
      const card = this.stockPile.removeCard();
      card.isFlipped = true;
      this.wastePile.addCard(card);
    }
    this.moves++;
    this._lastMoveWasFromFoundation = false;
    return true;
  }

  /** Foundations (single cards not already on one), then tableau columns, in pile order. */
  getPossibleMovesForSequence(sequence) {
    const possibleMoves = [];
    if (sequence.isSingleCard && sequence.sourcePile.type !== PileType.foundation) {
      for (const foundation of this.foundationPiles) {
        if (foundation.canAcceptCard(sequence.firstCard)) possibleMoves.push(foundation);
      }
    }
    for (const tableau of this.tableauPiles) {
      if (tableau.canAcceptCards(sequence.cards)) possibleMoves.push(tableau);
    }
    return possibleMoves;
  }

  /**
   * Tap-to-move target: the first foundation that takes a single card (not one already home); else
   * for a King the first empty legal column; else the first legal column.
   */
  getBestMoveForSequence(sequence) {
    const possibleMoves = this.getPossibleMovesForSequence(sequence);
    if (possibleMoves.length === 0) return null;
    if (sequence.isSingleCard && sequence.sourcePile.type !== PileType.foundation) {
      for (const foundation of this.foundationPiles) {
        if (foundation.canAcceptCard(sequence.firstCard)) return foundation;
      }
    }
    const tableauMoves = possibleMoves.filter((p) => p.type === PileType.tableau);
    if (tableauMoves.length) {
      if (sequence.firstCard.rank === KING) {
        for (const tableau of tableauMoves) if (tableau.isEmpty) return tableau;
      }
      return tableauMoves[0];
    }
    return null;
  }

  /** The run a tap or drag on `card` picks up (waste top, foundation top, or tableau face-up run). */
  findCardSequence(card) {
    if (this.wastePile.topCard != null && this.wastePile.topCard.equals(card)) {
      return new CardSequence({ cards: [card], sourcePile: this.wastePile, startIndex: this.wastePile.cards.length - 1 });
    }
    for (const pile of this.foundationPiles) {
      if (pile.topCard != null && pile.topCard.equals(card)) {
        return new CardSequence({ cards: [card], sourcePile: pile, startIndex: pile.cards.length - 1 });
      }
    }
    for (const pile of this.tableauPiles) {
      const visibleCards = pile.visibleCards;
      const cardIndex = indexOfCard(visibleCards, card);
      if (cardIndex !== -1) {
        const sequence = visibleCards.slice(cardIndex);
        const actualIndex = indexOfCard(pile.cards, card);
        return new CardSequence({ cards: sequence, sourcePile: pile, startIndex: actualIndex });
      }
    }
    return null;
  }

  /** Tap-to-move: the card's run to getBestMoveForSequence's target. */
  performAutoMove(card) {
    if (this._isAnimating) return false;
    const sequence = this.findCardSequence(card);
    if (sequence == null) return false;
    const bestDestination = this.getBestMoveForSequence(sequence);
    if (bestDestination == null) return false;
    return this.performSequenceMove(sequence, bestDestination);
  }

  /** Single-card drop: moves the TOP card of the pile holding `draggedCard`. */
  performDragMove(draggedCard, destinationPile) {
    if (this._isAnimating) return false;
    const sourcePile = this.findPileContaining(draggedCard);
    if (sourcePile == null) return false;
    return this.moveCard(sourcePile, destinationPile);
  }

  findPileContaining(card) {
    if (this.wastePile.topCard != null && this.wastePile.topCard.equals(card)) return this.wastePile;
    for (const pile of this.foundationPiles) {
      if (pile.topCard != null && pile.topCard.equals(card)) return pile;
    }
    for (const pile of this.tableauPiles) {
      if (indexOfCard(pile.visibleCards, card) !== -1) return pile;
    }
    return null;
  }

  /** Moves the source's top sequence.cards.length cards onto destinationPile. */
  performSequenceMove(sequence, destinationPile) {
    if (this._isAnimating) return false;
    if (sequence.cards.length === 0) return false;
    if (sequence.isSingleCard) return this.moveCard(sequence.sourcePile, destinationPile);
    if (!destinationPile.canAcceptCards(sequence.cards)) return false;
    if (sequence.sourcePile.type === PileType.foundation) {
      if (sequence.cards.length > 1) return false;
    }
    let willFlipCard = false;
    if (sequence.sourcePile.type === PileType.tableau &&
        sequence.sourcePile.cards.length > sequence.cards.length) {
      const remainingIndex = sequence.sourcePile.cards.length - sequence.cards.length - 1;
      if (remainingIndex >= 0 && !sequence.sourcePile.cards[remainingIndex].isFlipped) willFlipCard = true;
    }
    this.moveHistory.push(new GameMove({
      fromPile: sequence.sourcePile,
      toPile: destinationPile,
      cards: sequence.cards.slice(),
      wasCardFlipped: willFlipCard,
      previousScore: this.score,
      previousMoves: this.moves,
    }));
    this.redoHistory.length = 0;
    const numCardsToMove = sequence.cards.length;
    const movedCards = sequence.sourcePile.removeCards(numCardsToMove);
    destinationPile.addCards(movedCards);
    this._autoFlipTableauCard(sequence.sourcePile);
    if (sequence.sourcePile.type === PileType.foundation && destinationPile.type === PileType.tableau) {
      this.score -= 10;
      this._lastMoveWasFromFoundation = true;
    } else if (destinationPile.type === PileType.foundation) {
      this.score += 10 * numCardsToMove;
      this._lastMoveWasFromFoundation = false;
    } else {
      this._lastMoveWasFromFoundation = false;
    }
    this.moves++;
    this._checkWinCondition();
    return true;
  }

  isValidMove(card, fromPile, toPile) {
    if (!card.isFlipped) return false;
    if (fromPile.isEmpty) return false;
    if (fromPile.type === PileType.tableau) {
      if (indexOfCard(fromPile.visibleCards, card) === -1) return false;
    } else if (!(fromPile.topCard != null && fromPile.topCard.equals(card))) {
      return false;
    }
    return toPile.canAcceptCard(card);
  }

  /** Moves fromPile's top card (face up) onto toPile. */
  moveCard(fromPile, toPile) {
    if (this._isAnimating) return false;
    if (fromPile.isEmpty) return false;
    const card = fromPile.topCard;
    if (card == null || !card.isFlipped) return false;
    // A lone Ace fits every empty foundation, but swapping one for another
    // changes nothing on the board, so it isn't a move.
    if (fromPile.type === PileType.foundation && toPile.type === PileType.foundation) return false;
    if (!toPile.canAcceptCard(card)) return false;
    let willFlipCard = false;
    if (fromPile.type === PileType.tableau && fromPile.cards.length > 1) {
      const cardBelowIndex = fromPile.cards.length - 2;
      if (!fromPile.cards[cardBelowIndex].isFlipped) willFlipCard = true;
    }
    this.moveHistory.push(new GameMove({
      fromPile,
      toPile,
      cards: [card],
      wasCardFlipped: willFlipCard,
      previousScore: this.score,
      previousMoves: this.moves,
    }));
    this.redoHistory.length = 0;
    const movedCard = fromPile.removeCard();
    toPile.addCard(movedCard);
    this._autoFlipTableauCard(fromPile);
    this._updateScore(movedCard, fromPile, toPile);
    this.moves++;
    this._checkWinCondition();
    return true;
  }

  /** Moves the top cardCount cards (tableau: of the face-up run; else 1). */
  moveCards(fromPile, toPile, cardCount) {
    if (this._isAnimating) return false;
    if (cardCount <= 0) return false;
    let cardsToMove;
    if (fromPile.type === PileType.tableau) {
      const visibleCards = fromPile.visibleCards;
      if (cardCount > visibleCards.length) return false;
      cardsToMove = visibleCards.slice(visibleCards.length - cardCount);
    } else {
      if (cardCount !== 1 || fromPile.isEmpty) return false;
      cardsToMove = [fromPile.topCard];
    }
    if (!toPile.canAcceptCards(cardsToMove)) return false;
    let willFlipCard = false;
    if (fromPile.type === PileType.tableau && fromPile.cards.length > cardCount) {
      const remainingIndex = fromPile.cards.length - cardCount - 1;
      if (remainingIndex >= 0 && !fromPile.cards[remainingIndex].isFlipped) willFlipCard = true;
    }
    this.moveHistory.push(new GameMove({
      fromPile,
      toPile,
      cards: cardsToMove.slice(),
      wasCardFlipped: willFlipCard,
      previousScore: this.score,
      previousMoves: this.moves,
    }));
    this.redoHistory.length = 0;
    const movedCards = fromPile.removeCards(cardCount);
    toPile.addCards(movedCards);
    this._autoFlipTableauCard(fromPile);
    if (fromPile.type === PileType.foundation && toPile.type === PileType.tableau) {
      this.score -= 10 * cardCount;
      this._lastMoveWasFromFoundation = true;
    } else {
      this._lastMoveWasFromFoundation = false;
    }
    this.moves++;
    this._checkWinCondition();
    return true;
  }

  _autoFlipTableauCard(tableauPile) {
    if (tableauPile.type === PileType.tableau && tableauPile.isNotEmpty && !tableauPile.topCard.isFlipped) {
      tableauPile.topCard.isFlipped = true;
      this.score += 5;
    }
  }

  /**
   * Whatever a move can earn twice, the way back takes off again. (Waste to
   * column and turning a card over can't be repeated, so those keep their +5.)
   */
  _updateScore(card, fromPile, toPile) {
    if (toPile.type === PileType.foundation) {
      this.score += 10;
      this._lastMoveWasFromFoundation = false;
    } else if (toPile.type === PileType.tableau) {
      if (fromPile.type === PileType.foundation) {
        this.score -= 10;
        if (fromPile.length === 12) this.score -= 50; // The suit is no longer done
        this._lastMoveWasFromFoundation = true;
      } else {
        if (fromPile.type === PileType.waste) this.score += 5; // Column to column earns nothing
        this._lastMoveWasFromFoundation = false;
      }
    } else {
      this._lastMoveWasFromFoundation = false;
    }
    if (toPile.type === PileType.foundation && toPile.length === 13) this.score += 50;
  }

  /** Model helper the app never calls: one waste/tableau card home. */
  tryAutoMoveToFoundation() {
    if (this._isAnimating) return false;
    if (this._lastMoveWasFromFoundation) {
      this._lastMoveWasFromFoundation = false;
      return false;
    }
    let moved = false;
    if (this.wastePile.isNotEmpty) {
      const topCard = this.wastePile.topCard;
      for (const foundation of this.foundationPiles) {
        if (foundation.canAcceptCard(topCard)) {
          this.moveCard(this.wastePile, foundation);
          moved = true;
          break;
        }
      }
    }
    if (!moved) {
      for (const tableau of this.tableauPiles) {
        if (tableau.isNotEmpty && tableau.topCard.isFlipped) {
          const topCard = tableau.topCard;
          for (const foundation of this.foundationPiles) {
            if (foundation.canAcceptCard(topCard)) {
              this.moveCard(tableau, foundation);
              moved = true;
              break;
            }
          }
          if (moved) break;
        }
      }
    }
    return moved;
  }

  /** awardBonus is false on a redo: the score it restores already holds the bonus. */
  _checkWinCondition({ awardBonus = true } = {}) {
    for (const pile of this.foundationPiles) {
      if (pile.length !== 13) return;
    }
    this.isGameWon = true;
    if (awardBonus) this.score += 1000;
    this._lastMoveWasFromFoundation = false;
  }

  /** Stock top, waste top, foundation tops, every tableau face-up card. */
  get allVisibleCards() {
    const visible = [];
    if (this.stockPile.isNotEmpty) visible.push(this.stockPile.topCard);
    if (this.wastePile.isNotEmpty) visible.push(this.wastePile.topCard);
    for (const pile of this.foundationPiles) if (pile.isNotEmpty) visible.push(pile.topCard);
    for (const pile of this.tableauPiles) visible.push(...pile.visibleCards);
    return visible;
  }

  /** Game duration in seconds (Dart: Duration(seconds: elapsedSeconds)). */
  get gameDuration() { return this.elapsedSeconds; }

  /** One second of play (the UI's 1 s timer; not while won). */
  incrementTimer() {
    if (!this.isGameWon) this.elapsedSeconds++;
  }

  get canUndo() { return this.moveHistory.length !== 0 && !this._isAnimating; }

  /** Stock empty, every tableau card face up, and at most one waste card. */
  canAutoComplete() {
    if (!this.areAllCardsRevealed()) return false;
    return this.wastePile.cards.length <= 1;
  }

  /** The instant finish (the auto-complete "skip"): scores each card, no history, always won. */
  autoCompleteGame() {
    let madeMove = true;
    while (madeMove) {
      madeMove = false;
      if (this.wastePile.isNotEmpty) {
        const topCard = this.wastePile.topCard;
        for (const foundation of this.foundationPiles) {
          if (foundation.canAcceptCard(topCard)) {
            const card = this.wastePile.removeCard();
            if (card != null) {
              foundation.addCard(card);
              this.score += 10;
              if (foundation.length === 13) this.score += 50;
              this.moves++;
              madeMove = true;
              break;
            }
          }
        }
      }
      for (const tableau of this.tableauPiles) {
        if (tableau.isNotEmpty && tableau.topCard.isFlipped) {
          const topCard = tableau.topCard;
          for (const foundation of this.foundationPiles) {
            if (foundation.canAcceptCard(topCard)) {
              const card = tableau.removeCard();
              if (card != null) {
                foundation.addCard(card);
                this.score += 10;
                if (foundation.length === 13) this.score += 50;
                this.moves++;
                madeMove = true;
                break;
              }
            }
          }
        }
        if (madeMove) break;
      }
    }
    if (!this.isGameWon) this._checkWinCondition();
    this.isGameWon = true;
  }

  areAllCardsRevealed() {
    if (this.stockPile.isNotEmpty) return false;
    for (const tableau of this.tableauPiles) {
      for (const card of tableau.cards) if (!card.isFlipped) return false;
    }
    return true;
  }

  /** Undo the last move (counts as a move). */
  undo() {
    if (!this.canUndo) return false;
    if (this._isAnimating) return false;
    const lastMove = this.moveHistory.pop();
    this.redoHistory.push(new GameMove({
      fromPile: lastMove.fromPile,
      toPile: lastMove.toPile,
      cards: lastMove.cards.slice(),
      wasCardFlipped: lastMove.wasCardFlipped,
      previousScore: this.score,
      previousMoves: this.moves,
      wasFromStock: lastMove.wasFromStock,
    }));
    this.score = lastMove.previousScore;
    this.moves++;
    if (lastMove.wasFromStock) {
      if (lastMove.fromPile.type === PileType.waste && lastMove.toPile.type === PileType.stock) {
        // Undo a recycle: pop the stock straight back onto the waste.
        while (this.stockPile.isNotEmpty) {
          const card = this.stockPile.removeCard();
          if (card != null) {
            card.isFlipped = true;
            this.wastePile.addCard(card);
          }
        }
      } else if (lastMove.fromPile.type === PileType.stock && lastMove.toPile.type === PileType.waste) {
        const cardsToReturn = lastMove.cards.length;
        for (let i = 0; i < cardsToReturn; i++) {
          if (this.wastePile.isNotEmpty) {
            const card = this.wastePile.removeCard();
            if (card != null) {
              card.isFlipped = false;
              this.stockPile.addCard(card);
            }
          }
          // (the app reports a non-fatal when the waste ran dry here)
        }
      }
    } else {
      const cardsToReturn = [];
      for (let i = 0; i < lastMove.cards.length; i++) {
        const card = lastMove.toPile.removeCard();
        if (card != null) cardsToReturn.unshift(card);
      }
      if (lastMove.wasCardFlipped && lastMove.fromPile.isNotEmpty) {
        const topCard = lastMove.fromPile.topCard;
        if (topCard != null) topCard.isFlipped = false;
      }
      lastMove.fromPile.addCards(cardsToReturn);
    }
    this.isGameWon = false;
    this._lastMoveWasFromFoundation = false;
    return true;
  }

  get canRedo() { return this.redoHistory.length !== 0; }

  /** Redo the last undone move (counts as a move). */
  redo() {
    if (!this.canRedo) return false;
    if (this._isAnimating) return false;
    const redoMove = this.redoHistory.pop();
    this.moveHistory.push(new GameMove({
      fromPile: redoMove.fromPile,
      toPile: redoMove.toPile,
      cards: redoMove.cards.slice(),
      wasCardFlipped: redoMove.wasCardFlipped,
      previousScore: this.score,
      previousMoves: this.moves,
      wasFromStock: redoMove.wasFromStock,
    }));
    this.score = redoMove.previousScore;
    this.moves++;
    if (redoMove.wasFromStock) {
      if (redoMove.fromPile.type === PileType.waste && redoMove.toPile.type === PileType.stock) {
        while (this.wastePile.isNotEmpty) {
          const card = this.wastePile.removeCard();
          if (card != null) {
            card.isFlipped = false;
            this.stockPile.addCard(card);
          }
        }
      } else if (redoMove.fromPile.type === PileType.stock && redoMove.toPile.type === PileType.waste) {
        const cardsToDraw = redoMove.cards.length;
        for (let i = 0; i < cardsToDraw; i++) {
          if (this.stockPile.isNotEmpty) {
            const card = this.stockPile.removeCard();
            if (card != null) {
              card.isFlipped = true;
              this.wastePile.addCard(card);
            }
          }
          // (the app reports a non-fatal when the stock ran dry here)
        }
      }
    } else {
      const cardsToMove = [];
      for (let i = 0; i < redoMove.cards.length; i++) {
        const card = redoMove.fromPile.removeCard();
        if (card != null) cardsToMove.unshift(card);
      }
      redoMove.toPile.addCards(cardsToMove);
      // Re-reveal without the +5 (the restored score already has it).
      if (redoMove.wasCardFlipped && redoMove.fromPile.isNotEmpty) redoMove.fromPile.topCard.isFlipped = true;
    }
    this._checkWinCondition({ awardBonus: false });
    return true;
  }

  /**
   * The hint (getHint), first match wins:
   *  1. a column's whole face-up run onto another column, when that reveals a
   *     face-down card or empties the column (not a King run that would
   *     merely empty it);
   *  2. a King-headed run with cards under it onto an empty column;
   *  3. waste top, then tableau tops, to a foundation;
   *  4. waste top to a column;
   *  5. draw from the stock (isStockFlip);
   *  6. recycle the waste (isStockReset, cards empty).
   * @returns {Hint|null}
   */
  getHint() {
    for (const tableau of this.tableauPiles) {
      if (tableau.isEmpty) continue;
      const visibleCards = tableau.visibleCards;
      if (visibleCards.length === 0) continue;
      const hasHiddenCard = tableau.cards.length > visibleCards.length;
      const wouldEmptyPile = tableau.cards.length === visibleCards.length;
      if (!hasHiddenCard && !wouldEmptyPile) continue;
      if (wouldEmptyPile && visibleCards[0].rank === KING) continue;
      const bottomCard = visibleCards[0];
      for (const destTableau of this.tableauPiles) {
        if (destTableau === tableau) continue;
        if (destTableau.canAcceptCards(visibleCards)) {
          return new Hint({ sourceCard: bottomCard, sourcePile: tableau, destinationPile: destTableau, cards: visibleCards });
        }
      }
    }
    for (const tableau of this.tableauPiles) {
      if (tableau.isEmpty) continue;
      const visibleCards = tableau.visibleCards;
      if (visibleCards.length === 0) continue;
      const firstVisible = visibleCards[0];
      if (firstVisible.rank === KING) {
        const hasHiddenCard = tableau.cards.length > visibleCards.length;
        if (hasHiddenCard) {
          for (const destTableau of this.tableauPiles) {
            if (destTableau === tableau) continue;
            if (destTableau.isEmpty) {
              return new Hint({ sourceCard: firstVisible, sourcePile: tableau, destinationPile: destTableau, cards: visibleCards });
            }
          }
        }
      }
    }
    if (this.wastePile.isNotEmpty) {
      const topCard = this.wastePile.topCard;
      for (const foundation of this.foundationPiles) {
        if (foundation.canAcceptCard(topCard)) {
          return new Hint({ sourceCard: topCard, sourcePile: this.wastePile, destinationPile: foundation, cards: [topCard] });
        }
      }
    }
    for (const tableau of this.tableauPiles) {
      if (tableau.isNotEmpty && tableau.topCard.isFlipped) {
        const topCard = tableau.topCard;
        for (const foundation of this.foundationPiles) {
          if (foundation.canAcceptCard(topCard)) {
            return new Hint({ sourceCard: topCard, sourcePile: tableau, destinationPile: foundation, cards: [topCard] });
          }
        }
      }
    }
    if (this.wastePile.isNotEmpty) {
      const topCard = this.wastePile.topCard;
      for (const tableau of this.tableauPiles) {
        if (tableau.canAcceptCard(topCard)) {
          return new Hint({ sourceCard: topCard, sourcePile: this.wastePile, destinationPile: tableau, cards: [topCard] });
        }
      }
    }
    if (this.stockPile.isNotEmpty) {
      return new Hint({
        sourceCard: this.stockPile.topCard,
        sourcePile: this.stockPile,
        destinationPile: this.wastePile,
        cards: [this.stockPile.topCard],
        isStockFlip: true,
      });
    }
    if (this.stockPile.isEmpty && this.wastePile.isNotEmpty) {
      return new Hint({
        sourceCard: this.wastePile.cards[0],
        sourcePile: this.wastePile,
        destinationPile: this.stockPile,
        cards: [],
        isStockReset: true,
      });
    }
    return null;
  }
}

/**
 * A new game dealt from the deal data, left exactly as the app's
 * newGame(seed) / newDailyChallenge / newTimedGame leaves it.
 * @param {{t:string[], s:string}} layout 7 column strings bottom→top, stock bottom→top (last = top)
 * @param {{mode?: string, drawMode?: number, seed?: number|null, dailySeed?: number,
 *   durationSeconds?: number, clock?: () => Date, isPastDailyChallenge?: boolean}} [opts]
 *   mode: GameMode (default normal). seed: the deal's app seed (normalGameSeed;
 *   normal/timed). dailySeed: the daily's date identity YYYYMMDD (daily only).
 */
export function newGameFromLayout(layout, opts = {}) {
  const { mode = GameMode.normal, drawMode = 1, seed = null, dailySeed, durationSeconds, clock,
    isPastDailyChallenge = false } = opts;
  const g = new SolitaireGameState(clock ? { clock } : undefined);
  g.isPastDailyChallenge = isPastDailyChallenge;
  if (mode === GameMode.dailyChallenge) {
    if (!Number.isInteger(dailySeed)) throw new TypeError('daily needs dailySeed (YYYYMMDD)');
    g.newDailyChallenge({ seed: dailySeed, layout });
  } else if (mode === GameMode.timed) {
    if (!Number.isInteger(durationSeconds)) throw new TypeError('timed needs durationSeconds');
    g.newTimedGame({ durationSeconds, drawMode, seed, layout });
  } else {
    g.newGame({ drawMode, seed, layout });
  }
  return g;
}
