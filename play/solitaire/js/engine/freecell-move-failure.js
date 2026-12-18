/**
 * Why a move was refused: the toast's title and message.
 *
 * Port of the Flutter app's lib/game/models/move_failure.dart (every type,
 * including Spider's, so the enum keeps the app's order). The UI looks the
 * text up by ARB key (`titleKey`, `messageKey`); `title` / `message` are the
 * app's English fallbacks. Pure module: no DOM, no storage.
 */

/** MoveFailureType, in the app's enum order (values are the Dart `.name`). */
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

/** type → [titleKey, englishTitle, messageKey, englishMessage] */
const TEXT = {
  emptySelection: ['moveFailureEmptyPile', 'Empty Pile', 'moveFailureEmptyPileMsg', 'This pile is empty.'],
  invalidSequence: ['moveFailureInvalidSequence', 'Invalid Sequence', 'moveFailureInvalidSequenceMsg',
    'Cards must alternate colors (red/black) in descending order to move together.'],
  notSameSuitSequence: ['moveFailureMixedSuits', 'Mixed Suits', 'moveFailureMixedSuitsMsg',
    'Only same-suit cards in descending order can be moved together in Spider.'],
  supermoveLimit: ['moveFailureTooManyCards', 'Too Many Cards', 'moveFailureTooManyCardsFallbackMsg',
    'Not enough free cells and empty columns to move this many cards.'],
  foundationNeedsAce: ['moveFailureAceRequired', 'Ace Required', 'moveFailureAceRequiredMsg',
    'Only an Ace can start a new foundation pile.'],
  foundationWrongSuit: ['moveFailureWrongSuit', 'Wrong Suit', 'moveFailureWrongSuitMsg',
    'This foundation is building a different suit.'],
  foundationWrongRank: ['moveFailureWrongRank', 'Wrong Rank', 'moveFailureWrongRankMsg',
    'Foundation needs the next rank in sequence (Ace, 2, 3...King).'],
  foundationSingleOnly: ['moveFailureSingleCardOnly', 'Single Card Only', 'moveFailureSingleCardOnlyFoundationMsg',
    'Only single cards can be placed on the foundation.'],
  freeCellOccupied: ['moveFailureCellOccupied', 'Cell Occupied', 'moveFailureCellOccupiedMsg',
    'This free cell already has a card. Move it first.'],
  freeCellSingleOnly: ['moveFailureSingleCardOnly', 'Single Card Only', 'moveFailureFreeCellSingleOnlyMsg',
    'Free cells can only hold one card at a time.'],
  allFreeCellsFull: ['moveFailureAllCellsFull', 'All Cells Full', 'moveFailureAllCellsFullMsg',
    'All free cells are full. Move a card out to make room.'],
  stockDealEmptyColumns: ['moveFailureEmptyColumns', 'Empty Columns', 'moveFailureEmptyColumnsMsg', null],
  stockEmpty: ['moveFailureStockEmpty', 'Stock Empty', 'moveFailureStockEmptyMsg',
    "No more cards in stock. Work with what's on the table."],
  noValidDestination: ['moveFailureNoValidMove', 'No Valid Move', 'moveFailureNoValidMoveMsg',
    'No valid destination for this card right now.'],
  cannotPlaceOnCard: ['moveFailureInvalidMove', 'Invalid Move', 'moveFailureInvalidMoveMsg',
    'This card cannot be placed here. Check the rank and suit.'],
};

const INFORMATIONAL = new Set(['supermoveLimit', 'allFreeCellsFull', 'stockDealEmptyColumns',
  'stockEmpty', 'noValidDestination']);

/** MoveFailureInfo (move_failure.dart). */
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

  /** ARB key of the title. */
  get titleKey() { return TEXT[this.type][0]; }
  /** ARB key of the message (stockDealEmptyColumns takes `messageArgs`). */
  get messageKey() { return TEXT[this.type][2]; }
  /** Placeholder values for the message, in the ARB's order. */
  get messageArgs() {
    if (this.type !== MoveFailureType.stockDealEmptyColumns) return [];
    return [this._emptyColumnsDesc()];
  }
  /** The app's English title fallback. */
  get title() { return TEXT[this.type][1]; }
  /** The app's English message fallback. */
  get message() {
    if (this.type === MoveFailureType.stockDealEmptyColumns) {
      return `Fill ${this._emptyColumnsDesc()} before dealing. Every column must have at least one card.`;
    }
    return TEXT[this.type][3];
  }

  _emptyColumnsDesc() {
    const count = this.emptyColumns ?? 0;
    return count > 1 ? `all ${count} empty columns` : 'the empty column';
  }

  /** Informational (orange) rather than an error (red). */
  get isInformational() { return INFORMATIONAL.has(this.type); }
}
