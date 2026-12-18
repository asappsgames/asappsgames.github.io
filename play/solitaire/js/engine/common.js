/**
 * Cards, piles and dragged sequences shared by the three games.
 *
 * Port of the Flutter app's lib/game/models/card.dart, pile.dart and
 * card_sequence.dart (same names, same rules). Pure module: no DOM, no
 * storage.
 *
 * Card id (used by the deal data and the app's solvers): suit * 13 + rank,
 * suit 0 = hearts, 1 = diamonds, 2 = clubs, 3 = spades (the app's Suit enum
 * order), rank 0 = ace … 12 = king.
 *
 * Do not mutate the array a pile's `cards` getter returns: the app hands out
 * an unmodifiable view, and every change must go through the pile's methods.
 */

/** Suit enum, in the app's order. */
export const Suit = Object.freeze({ hearts: 0, diamonds: 1, clubs: 2, spades: 3 });
/** Suit names by index (the app's `suit.name`). */
export const SUIT_NAMES = Object.freeze(['hearts', 'diamonds', 'clubs', 'spades']);
/** Rank names by index (the app's Rank enum: ace … king). */
export const RANK_NAMES = Object.freeze(['ace', 'two', 'three', 'four', 'five', 'six', 'seven',
  'eight', 'nine', 'ten', 'jack', 'queen', 'king']);
const RANK_STRINGS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT_SYMBOLS = ['♥', '♦', '♣', '♠'];

/** PlayingCard (card.dart). `isFlipped` true means face up. */
export class PlayingCard {
  /**
   * @param {number} suit 0–3 (Suit)
   * @param {number} rank 0–12 (0 = ace)
   * @param {boolean} [isFlipped]
   */
  constructor(suit, rank, isFlipped = false) {
    this.suit = suit;
    this.rank = rank;
    this.isFlipped = isFlipped;
  }

  get isRed() { return this.suit === Suit.hearts || this.suit === Suit.diamonds; }
  get isBlack() { return !this.isRed; }
  /** Ace = 1 … King = 13. */
  get value() { return this.rank + 1; }
  /** suit * 13 + rank (the solvers' and the deal data's card id). */
  get id() { return this.suit * 13 + this.rank; }
  get rankString() { return RANK_STRINGS[this.rank]; }
  get suitSymbol() { return SUIT_SYMBOLS[this.suit]; }

  /** Same card (suit and rank), as the app's operator ==. */
  equals(other) {
    return other instanceof PlayingCard && other.suit === this.suit && other.rank === this.rank;
  }

  /** The app's save format: {suit, rank, isFlipped}. */
  toJSON() { return { suit: this.suit, rank: this.rank, isFlipped: this.isFlipped }; }
  /** Throws on malformed input, as the app's `as int` / `as bool` casts and
   * enum lookups do, so a corrupted save is refused instead of loaded. */
  static fromJSON(j) {
    if (!j || !Number.isInteger(j.suit) || j.suit < 0 || j.suit > 3 ||
        !Number.isInteger(j.rank) || j.rank < 0 || j.rank > 12 || typeof j.isFlipped !== 'boolean') {
      throw new TypeError('bad card json');
    }
    return new PlayingCard(j.suit, j.rank, j.isFlipped);
  }

  /** A face-down copy of the card with this id. */
  static fromId(id) { return new PlayingCard((id / 13) | 0, id % 13, false); }

  toString() { return `${this.rankString}${this.suitSymbol}`; }
}

/** PileType enum, in the app's order. */
export const PileType = Object.freeze({ stock: 0, waste: 1, foundation: 2, tableau: 3, freeCell: 4 });

/** CardPile (pile.dart). */
export class CardPile {
  /**
   * @param {{type:number, foundationSuit?:number|null, tableauColumn?:number|null,
   *   freeCellIndex?:number|null, allowAnyOnEmpty?:boolean, allowAnySuitStacking?:boolean}} o
   */
  constructor({ type, foundationSuit = null, tableauColumn = null, freeCellIndex = null,
    allowAnyOnEmpty = false, allowAnySuitStacking = false }) {
    this.type = type;
    this._cards = [];
    this.foundationSuit = foundationSuit;
    this.tableauColumn = tableauColumn;
    this.freeCellIndex = freeCellIndex;
    /** FreeCell/Spider: any card on an empty tableau column. */
    this.allowAnyOnEmpty = allowAnyOnEmpty;
    /** Spider: any suit can stack (not just alternating colours). */
    this.allowAnySuitStacking = allowAnySuitStacking;
  }

  /** The cards, bottom first. Read only (see the file comment). */
  get cards() { return this._cards; }
  get length() { return this._cards.length; }
  get isEmpty() { return this._cards.length === 0; }
  get isNotEmpty() { return this._cards.length !== 0; }
  get topCard() { return this._cards.length === 0 ? null : this._cards[this._cards.length - 1]; }

  /** Tableau: the face-up run at the top; other piles: the top card. */
  get visibleCards() {
    if (this.type === PileType.tableau) {
      const visible = [];
      for (let i = this._cards.length - 1; i >= 0; i--) {
        if (!this._cards[i].isFlipped) break;
        visible.unshift(this._cards[i]);
      }
      return visible;
    }
    return this._cards.length === 0 ? [] : [this._cards[this._cards.length - 1]];
  }

  addCard(card) { this._cards.push(card); }
  addCards(cards) { for (const c of cards) this._cards.push(c); }
  removeCard() { return this._cards.length === 0 ? null : this._cards.pop(); }

  /** Removes up to `count` cards from the top, returned bottom first. */
  removeCards(count) {
    const removed = [];
    for (let i = 0; i < count && this._cards.length !== 0; i++) {
      removed.unshift(this._cards.pop());
    }
    return removed;
  }

  clear() { this._cards.length = 0; }

  canAcceptCard(card) {
    switch (this.type) {
      case PileType.foundation: return this._canAcceptFoundationCard(card);
      case PileType.tableau: return this._canAcceptTableauCard(card);
      case PileType.waste: return false;
      case PileType.stock: return false;
      case PileType.freeCell: return this._cards.length === 0;
      default: return false;
    }
  }

  canAcceptCards(cards) {
    if (cards.length === 0) return false;
    if (this.type === PileType.foundation) return cards.length === 1 && this.canAcceptCard(cards[0]);
    if (this.type === PileType.freeCell) return cards.length === 1 && this.canAcceptCard(cards[0]);
    if (this.type !== PileType.tableau) return false;
    if (!this.allowAnySuitStacking) {
      // Klondike/FreeCell: alternating colours, descending ranks.
      for (let i = 0; i < cards.length - 1; i++) {
        if (!isValidTableauSequence(cards[i], cards[i + 1])) return false;
      }
    }
    // Spider: the sequence itself is validated by findCardSequence.
    return this.canAcceptCard(cards[0]);
  }

  _canAcceptFoundationCard(card) {
    if (this._cards.length === 0) return card.rank === 0;
    return card.suit === this._cards[0].suit &&
      card.value === this._cards[this._cards.length - 1].value + 1;
  }

  _canAcceptTableauCard(card) {
    if (this._cards.length === 0) return this.allowAnyOnEmpty || card.rank === 12;
    const top = this._cards[this._cards.length - 1];
    if (this.allowAnySuitStacking) return top.value === card.value + 1;
    return isValidTableauSequence(top, card);
  }

  /** The app's save format. */
  toJSON() {
    const j = {
      type: this.type,
      cards: this._cards.map((c) => c.toJSON()),
      foundationSuit: this.foundationSuit,
      tableauColumn: this.tableauColumn,
      freeCellIndex: this.freeCellIndex,
    };
    if (this.allowAnyOnEmpty) j.allowAnyOnEmpty = true;
    if (this.allowAnySuitStacking) j.allowAnySuitStacking = true;
    return j;
  }

  /** Throws on malformed input, like the app's casts (see PlayingCard.fromJSON). */
  static fromJSON(j) {
    if (!j || !Number.isInteger(j.type) || j.type < 0 || j.type > 4 || !Array.isArray(j.cards)) {
      throw new TypeError('bad pile json');
    }
    const p = new CardPile({
      type: j.type,
      foundationSuit: j.foundationSuit ?? null,
      tableauColumn: j.tableauColumn ?? null,
      freeCellIndex: j.freeCellIndex ?? null,
      allowAnyOnEmpty: j.allowAnyOnEmpty ?? false,
      allowAnySuitStacking: j.allowAnySuitStacking ?? false,
    });
    for (const c of j.cards) p.addCard(PlayingCard.fromJSON(c));
    return p;
  }
}

/** Alternating colours and one rank lower (pile.dart _isValidTableauSequence). */
export function isValidTableauSequence(topCard, cardToPlace) {
  return topCard.isRed !== cardToPlace.isRed && topCard.value === cardToPlace.value + 1;
}

/** CardSequence (card_sequence.dart): the cards being dragged. */
export class CardSequence {
  constructor({ cards, sourcePile, startIndex }) {
    this.cards = cards;
    this.sourcePile = sourcePile;
    this.startIndex = startIndex;
  }
  get isSingleCard() { return this.cards.length === 1; }
  get isMultiCard() { return this.cards.length > 1; }
  get firstCard() { return this.cards[0]; }
  get lastCard() { return this.cards[this.cards.length - 1]; }
  get isValidSequence() {
    for (let i = 0; i < this.cards.length - 1; i++) {
      const a = this.cards[i], b = this.cards[i + 1];
      if (a.isRed === b.isRed || a.value !== b.value + 1) return false;
    }
    return true;
  }
}

/** Face-down cards for a list of card ids (a deal's deck order). */
export const cardsFromIds = (ids) => ids.map((id) => PlayingCard.fromId(id));
