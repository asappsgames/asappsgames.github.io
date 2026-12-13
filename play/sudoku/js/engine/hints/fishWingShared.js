/**
 * Helpers shared by the fish and wing finders (fish.js, wings.js).
 * Port of the "Shared helpers" section of lib/game/hints/fish_wing_finders.dart.
 */

import { rowOf, colOf, blockOf } from '../board.js';
import { HintApply, hintFill, hintNoteRewrite } from './model.js';

/** Same row, column or 3×3 block (legacy cellsAreVisible). True for a == b. */
export const cellsAreVisible = (a, b) => rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || blockOf(a) === blockOf(b);

/**
 * Elimination apply that FILLS collapsing cells: every affected cell loses
 * `digit`; a cell left with exactly one candidate is filled, the rest get
 * a notes rewrite. Primary cell = affectedCells[0].
 */
export const fillingEliminationApply = (context, { affectedCells, digit }) =>
  fishEliminationApply(context, { affectedCells, digit, allowFill: true });

/** Shared body (Dart _eliminationApply). */
export function fishEliminationApply(context, { affectedCells, digit, allowFill }) {
  const fills = [];
  const noteRewrites = [];
  const eliminations = new Map();
  for (const cell of affectedCells) {
    eliminations.set(cell, new Set([digit]));
    const remaining = new Set(context.candidatesFor(cell));
    remaining.delete(digit);
    if (allowFill && remaining.size === 1) {
      fills.push(hintFill(cell, remaining.values().next().value));
    } else {
      noteRewrites.push(hintNoteRewrite(cell, remaining));
    }
  }
  return new HintApply({ primaryCell: affectedCells[0], fills, noteRewrites, eliminations });
}

/**
 * Unfilled cells (row-major) that see BOTH a and b, are not a or b
 * themselves, and hold `digit` (legacy findCellsAffectedByXYWing /
 * ...ByWWing — an XY-Wing pivot is deliberately not excluded).
 */
export function cellsSeeingBothWithCandidate(context, a, b, digit) {
  const affected = [];
  for (let pos = 0; pos < 81; pos++) {
    if (!context.isUnfilled(pos)) continue;
    if (pos === a || pos === b) continue;
    if (!cellsAreVisible(pos, a) || !cellsAreVisible(pos, b)) continue;
    if (context.candidatesFor(pos).has(digit)) affected.push(pos);
  }
  return affected;
}

/** An unfilled cell with its candidate set (Dart _CandidateCell). */
export const candidateCell = (pos, candidates) => Object.freeze({ pos, candidates });
