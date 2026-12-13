/**
 * The game's Smart Hint finders in the app's priority order
 * (SudokuGameProvider.smartHintFinders): the board singles, the
 * notes-aware singles, every naked pair, the subsets, intersections, fish
 * and wings, then the harder patterns and chains, easiest first.
 */
import {
  findHiddenSingle,
  findLastRemainingCellInUnit,
  findHiddenSingleInLine,
  findNakedSingle,
  findHiddenSingleByNotes,
} from './singles.js';
import {
  findNakedPairsAll,
  findNakedTriples,
  findNakedQuads,
  findHiddenPairs,
  findHiddenTriples,
  findHiddenQuads,
} from './subsets.js';
import {
  findPointingPairsTriples,
  findBoxLineReduction,
  findXWing,
  findSkyscraper,
  findTwoStringKite,
  findSwordfish,
} from './fish.js';
import { findXYWing, findXYZWing, findWWing, findSimpleColoring } from './wings.js';
import {
  findEmptyRectangle,
  findFinnedXWing,
  findFinnedSwordfish,
  findJellyfish,
  findUniqueRectangle,
  findBugPlusOne,
} from './advanced.js';
import { findXChain, findXYChain, findAic, findForcingChain } from './chains.js';

export const SMART_HINT_FINDERS = Object.freeze([
  findHiddenSingle,
  findLastRemainingCellInUnit,
  findHiddenSingleInLine,
  findNakedSingle,
  findHiddenSingleByNotes,
  findNakedPairsAll,
  findNakedTriples,
  findNakedQuads,
  findHiddenPairs,
  findHiddenTriples,
  findHiddenQuads,
  findPointingPairsTriples,
  findBoxLineReduction,
  findXWing,
  findSkyscraper,
  findTwoStringKite,
  findSwordfish,
  findXYWing,
  findXYZWing,
  findWWing,
  findSimpleColoring,
  findEmptyRectangle,
  findFinnedXWing,
  findFinnedSwordfish,
  findJellyfish,
  findUniqueRectangle,
  findBugPlusOne,
  findXChain,
  findXYChain,
  findAic,
  findForcingChain,
]);
