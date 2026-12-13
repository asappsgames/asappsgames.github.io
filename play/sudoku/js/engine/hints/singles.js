/**
 * The single-cell technique finders: Hidden Single (legacy type key
 * "LastPossibleNumner" [sic]), Last Remaining Cell, the Flutter-era
 * row/column Hidden Single (findHiddenSingleInLine), and the 2026-12
 * notes-aware fills (findNakedSingle, findHiddenSingleByNotes).
 *
 * Port of the Flutter app's lib/game/hints/singles_finders.dart — same
 * unit scan order (blocks → rows → columns), same acceptance conditions,
 * same in-search skip of presented dedup keys, same step choreography.
 * Every Set is built in the app's insertion order. Cells are indices 0–80.
 *
 * Pure module: no DOM, no storage.
 */

import { rowOf, colOf, blockOf, rowCells, colCells, rowPeers, colPeers, blockPeers } from '../board.js';
import { HintUnits } from './engine.js';
import {
  HintTechnique,
  UnitType,
  unitRef,
  HintTokenRole,
  hintToken,
  hintStep,
  hintFill,
  HintApply,
  SmartHint,
  containsAll,
} from './model.js';

// Legacy Localizable.strings template keys (renderer contract).
const hiddenSingleStep0 = 'hint_hidden_single_step0';
const hiddenSingleStep1 = 'hint_hidden_single_step1';
const hiddenSingleStep2 = 'hint_hidden_single_step2';
const lastRemainingStep0 = 'hint_last_remaining_step0';
const lastRemainingStep1 = 'hint_last_remaining_step1';
const lastRemainingStep2 = 'hint_last_remaining_step2';
// Flutter-era row/column Hidden Single (no legacy counterpart).
const lineSingleStep0 = 'hint_hidden_single_line_step0';
const lineSingleStep1 = 'hint_hidden_single_line_step1';
const lineSingleStep2 = 'hint_hidden_single_line_step2';

// Template slot names, verbatim from the legacy string templates.
const slotCorrectNumber = 'correctNumber';
const slotUnitName = 'unitName';

// ─── Hidden Single ─────────────────────────────────────────────────

/**
 * findHiddenSingle (LastPossibleNumberHint.swift:14-19): blocks first,
 * then rows, then columns.
 */
export function findHiddenSingle(context) {
  for (const unit of HintUnits.blocks) {
    const hint = findHiddenSingleInUnit(context, unit);
    if (hint != null) return hint;
  }
  for (const unit of HintUnits.rows) {
    const hint = findHiddenSingleInUnit(context, unit);
    if (hint != null) return hint;
  }
  for (const unit of HintUnits.columns) {
    const hint = findHiddenSingleInUnit(context, unit);
    if (hint != null) return hint;
  }
  return null;
}

/**
 * findHiddenSingleInUnit (LastPossibleNumberHint.swift:110-143): for each
 * number missing from the unit, exactly one unfilled cell may hold it AND
 * that cell must be a true naked single (hasEightConstrainingNumbers).
 */
function findHiddenSingleInUnit(context, unit) {
  const existingNumbers = new Set();
  for (const cell of unit.cells) {
    if (context.placed.get(cell) !== undefined) existingNumbers.add(context.placed.get(cell));
  }

  for (let number = 1; number <= 9; number++) {
    if (existingNumbers.has(number)) continue;

    const possibleCells = [];
    for (const cell of unit.cells) {
      if (context.isUnfilled(cell) && context.canPlaceOnBoard(number, cell)) possibleCells.push(cell);
    }

    if (possibleCells.length !== 1) continue;
    const cell = possibleCells[0];
    if (!hasEightConstrainingNumbers(context, cell, number)) continue;

    const dedupKey =
      `hidden_single_${unit.ref.type}` + `_${unit.ref.index}_${number}_${rowOf(cell)}_${colOf(cell)}`;
    if (context.presentedKeys.has(dedupKey)) continue;

    return buildHiddenSingleHint(context, {
      unit: unit.ref,
      cell,
      number,
      dedupKey,
    });
  }
  return null;
}

/**
 * hasEightConstrainingNumbers (LastPossibleNumberHint.swift:146-197): the
 * 8 digits other than number must ALL appear among the cell's placed
 * peers — block first, then the row (skipping the block's columns), then
 * the column (skipping the block's rows).
 */
function hasEightConstrainingNumbers(context, cell, number) {
  const requiredConstraints = new Set();
  for (let n = 1; n <= 9; n++) if (n !== number) requiredConstraints.add(n);
  const blockStartRow = Math.trunc(rowOf(cell) / 3) * 3;
  const blockStartCol = Math.trunc(colOf(cell) / 3) * 3;
  const foundConstraints = new Set();

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const pos = (blockStartRow + r) * 9 + (blockStartCol + c);
      if (pos === cell) continue;
      const value = context.placed.get(pos);
      if (value !== undefined && requiredConstraints.has(value)) {
        foundConstraints.add(value);
      }
    }
  }
  for (let c = 0; c < 9; c++) {
    if (c >= blockStartCol && c < blockStartCol + 3) continue;
    const value = context.placed.get(rowOf(cell) * 9 + c);
    if (value !== undefined && requiredConstraints.has(value)) {
      foundConstraints.add(value);
    }
  }
  for (let r = 0; r < 9; r++) {
    if (r >= blockStartRow && r < blockStartRow + 3) continue;
    const value = context.placed.get(r * 9 + colOf(cell));
    if (value !== undefined && requiredConstraints.has(value)) {
      foundConstraints.add(value);
    }
  }

  return foundConstraints.size === 8 && containsAll(foundConstraints, requiredConstraints);
}

/**
 * Board choreography from hiddenSingleHintSequence
 * (LastPossibleNumberHint.swift:279-296), extended from the legacy 2
 * steps to the 3-step teaching flow — rule → evidence → conclusion. The
 * conclusion step keeps the evidence step's cumulative board state.
 */
function buildHiddenSingleHint(context, { unit, cell, number, dedupKey }) {
  // Step 0 (highlightHiddenSingleStep1): wash the cell's row, column and
  // block; paint the target cell blue.
  const unitHighlight = new Set([...rowPeers(cell), ...colPeers(cell), ...blockPeers(cell)]);

  // Step 1 (highlightHiddenSingleStep2): orange constraint cells — first
  // placed occurrence of each distinct digit, block cells first
  // (row-major, skipping the target), then the row (skipping the block's
  // columns), then the column (skipping the block's rows), capped at 8.
  const blockStartRow = Math.trunc(rowOf(cell) / 3) * 3;
  const blockStartCol = Math.trunc(colOf(cell) / 3) * 3;
  const highlightedDigits = new Set();
  const constraintCells = new Set();

  const checkAndAddConstraint = (pos) => {
    if (pos === cell) return;
    const value = context.placed.get(pos);
    if (value !== undefined && !highlightedDigits.has(value) && constraintCells.size < 8) {
      constraintCells.add(pos);
      highlightedDigits.add(value);
    }
  };

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      checkAndAddConstraint((blockStartRow + r) * 9 + (blockStartCol + c));
    }
  }
  for (let c = 0; c < 9; c++) {
    if (c >= blockStartCol && c < blockStartCol + 3) continue;
    checkAndAddConstraint(rowOf(cell) * 9 + c);
  }
  for (let r = 0; r < 9; r++) {
    if (r >= blockStartRow && r < blockStartRow + 3) continue;
    checkAndAddConstraint(r * 9 + colOf(cell));
  }

  return new SmartHint({
    technique: HintTechnique.hiddenSingle,
    dedupKey,
    sourceUnit: unit,
    apply: new HintApply({
      primaryCell: cell,
      fills: [hintFill(cell, number)],
    }),
    steps: [
      // Rule: the washed row/column/block + the blue target cell.
      hintStep({
        templateId: hiddenSingleStep0,
        unitHighlightCells: unitHighlight,
        causeCells: new Set([cell]),
      }),
      // Evidence: the orange constraint cells (static copy).
      hintStep({
        templateId: hiddenSingleStep1,
        unitHighlightCells: unitHighlight,
        causeCells: new Set([cell]),
        affectedCells: constraintCells,
      }),
      // Conclusion: same board state, the digit named.
      hintStep({
        templateId: hiddenSingleStep2,
        tokens: [hintToken(slotCorrectNumber, `${number}`, HintTokenRole.cause)],
        unitHighlightCells: unitHighlight,
        causeCells: new Set([cell]),
        affectedCells: constraintCells,
      }),
    ],
  });
}

// ─── Last Remaining Cell ───────────────────────────────────────────

/**
 * findLastRemainingCellInUnit (LastRemainingCellHint.swift:116-133):
 * blocks first, then rows, then columns.
 */
export function findLastRemainingCellInUnit(context) {
  return (
    findLastRemainingCellInBlocks(context) ??
    findLastRemainingCellInRows(context) ??
    findLastRemainingCellInColumns(context)
  );
}

/** findLastRemainingCellInBlocks (LastRemainingCellHint.swift:271-317). */
function findLastRemainingCellInBlocks(context) {
  for (const unit of HintUnits.blocks) {
    for (let number = 1; number <= 9; number++) {
      const possibleCells = [];
      for (const cell of unit.cells) {
        if (context.isUnfilled(cell) && context.canPlaceOnBoard(number, cell)) possibleCells.push(cell);
      }
      const hint = acceptLastRemainingCell(context, {
        unit: unit.ref,
        number,
        possibleCells,
      });
      if (hint != null) return hint;
    }
  }
  return null;
}

/** findLastRemainingCellInRows (LastRemainingCellHint.swift:320-368). */
function findLastRemainingCellInRows(context) {
  for (const unit of HintUnits.rows) {
    for (let number = 1; number <= 9; number++) {
      // Skip numbers already placed in the row (legacy rowHasNumber
      // early-out; the blocks scan has no such check).
      if (unit.cells.some((cell) => context.placed.get(cell) === number)) continue;
      const possibleCells = [];
      for (const cell of unit.cells) {
        if (context.isUnfilled(cell) && context.canPlaceOnBoard(number, cell)) possibleCells.push(cell);
      }
      const hint = acceptLastRemainingCell(context, {
        unit: unit.ref,
        number,
        possibleCells,
      });
      if (hint != null) return hint;
    }
  }
  return null;
}

/** findLastRemainingCellInColumns (LastRemainingCellHint.swift:371-419). */
function findLastRemainingCellInColumns(context) {
  for (const unit of HintUnits.columns) {
    for (let number = 1; number <= 9; number++) {
      if (unit.cells.some((cell) => context.placed.get(cell) === number)) continue;
      const possibleCells = [];
      for (const cell of unit.cells) {
        if (context.isUnfilled(cell) && context.canPlaceOnBoard(number, cell)) possibleCells.push(cell);
      }
      const hint = acceptLastRemainingCell(context, {
        unit: unit.ref,
        number,
        possibleCells,
      });
      if (hint != null) return hint;
    }
  }
  return null;
}

/**
 * Shared accept step of the three scans: exactly one possible cell,
 * block-validated, not already presented.
 */
function acceptLastRemainingCell(context, { unit, number, possibleCells }) {
  if (possibleCells.length !== 1) return null;
  const cell = possibleCells[0];
  if (!validateLastRemainingCellInBlock(context, cell, number)) return null;

  const dedupKey =
    `last_remaining_cell_${unit.type}` + `_${unit.index}_${number}_${rowOf(cell)}_${colOf(cell)}`;
  if (context.presentedKeys.has(dedupKey)) return null;

  return buildLastRemainingCellHint(context, {
    unit,
    cell,
    number,
    dedupKey,
  });
}

/**
 * validateLastRemainingCell (LastRemainingCellHint.swift:136-226).
 *
 * LEGACY QUIRK (preserved): all three scans — blocks, rows AND columns —
 * call this with unitType "block", so a row/column finding must ALSO be
 * the only possible cell for number in the cell's 3×3 block.
 */
function validateLastRemainingCellInBlock(context, cell, number) {
  // Step 1: the cell itself must be unfilled and able to hold number.
  if (!context.isUnfilled(cell) || !context.canPlaceOnBoard(number, cell)) {
    return false;
  }

  // Step 3 (legacy numbering): count block cells that can hold number.
  let cellsCanContainNumber = 0;
  for (const blockCell of blockPeers(cell)) {
    if (!context.isUnfilled(blockCell)) continue;
    if (context.canPlaceOnBoard(number, blockCell)) {
      cellsCanContainNumber += 1;
      if (cellsCanContainNumber > 1) return false;
    }
  }

  // Step 4: the number must not already be placed in the block
  // (redundant after step 1, but ported faithfully).
  for (const blockCell of blockPeers(cell)) {
    if (context.placed.get(blockCell) === number) return false;
  }

  // Step 5.
  return cellsCanContainNumber === 1;
}

/**
 * Steps mirror the legacy 3-step default sequence (testHintSequence,
 * LastRemainingCellHint.swift:692-710). Each step carries the cumulative
 * state.
 */
function buildLastRemainingCellHint(context, { unit, cell, number, dedupKey }) {
  // Step 0 (highlightNumberAndConstraints): every placed number that
  // shares a row with the target BLOCK's rows washes that whole row (and
  // is painted blue); same for columns. Always block-centric, even for
  // row/column findings (legacy quirk).
  const blockStartRow = Math.trunc(rowOf(cell) / 3) * 3;
  const blockStartCol = Math.trunc(colOf(cell) / 3) * 3;
  const highlightRows = new Set();
  const highlightCols = new Set();
  const constraintCells = new Set();

  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const pos = row * 9 + col;
      if (context.placed.get(pos) !== number) continue;
      if (row >= blockStartRow && row < blockStartRow + 3) {
        highlightRows.add(row);
        constraintCells.add(pos);
      }
      if (col >= blockStartCol && col < blockStartCol + 3) {
        highlightCols.add(col);
        constraintCells.add(pos);
      }
    }
  }

  const unitHighlight = new Set();
  for (const row of highlightRows) for (const c of rowCells(row)) unitHighlight.add(c);
  for (const col of highlightCols) for (const c of colCells(col)) unitHighlight.add(c);

  // Step 1 (highlightTargetBlockAndEmptyCell): a blue BlockRing around
  // the CELL's block — even when the finding's unit is a row or column.
  const outlinedBlock = unitRef(UnitType.block, blockOf(cell));

  const digitToken = hintToken(slotCorrectNumber, `${number}`, HintTokenRole.digit);

  return new SmartHint({
    technique: HintTechnique.lastRemainingCell,
    dedupKey,
    sourceUnit: unit,
    apply: new HintApply({
      primaryCell: cell,
      fills: [hintFill(cell, number)],
    }),
    steps: [
      hintStep({
        templateId: lastRemainingStep0,
        tokens: [digitToken],
        unitHighlightCells: unitHighlight,
        causeCells: constraintCells,
        targetCells: new Set([cell]),
      }),
      hintStep({
        templateId: lastRemainingStep1,
        tokens: [hintToken(slotUnitName, unit.type, HintTokenRole.cause), digitToken],
        unitHighlightCells: unitHighlight,
        causeCells: constraintCells,
        targetCells: new Set([cell]),
        outlinedUnit: outlinedBlock,
      }),
      hintStep({
        templateId: lastRemainingStep2,
        tokens: [hintToken(slotUnitName, unit.type, HintTokenRole.cause), digitToken],
        unitHighlightCells: unitHighlight,
        causeCells: constraintCells,
        targetCells: new Set([cell]),
        outlinedUnit: outlinedBlock,
      }),
    ],
  });
}

// ─── Hidden Single, row/column (Flutter-era addition) ──────────────

/**
 * A digit with exactly ONE possible cell in a row (rows 0-8 first, then
 * columns 0-8) — the true hidden single the legacy Last-Remaining-Cell
 * validator rejects when the cell is not also block-unique. Runs after
 * findHiddenSingle and findLastRemainingCellInUnit in the dispatcher.
 */
export function findHiddenSingleInLine(context) {
  for (const units of [HintUnits.rows, HintUnits.columns]) {
    for (const unit of units) {
      for (let number = 1; number <= 9; number++) {
        if (unit.cells.some((cell) => context.placed.get(cell) === number)) {
          continue;
        }
        const possibleCells = [];
        for (const cell of unit.cells) {
          if (context.isUnfilled(cell) && context.canPlaceOnBoard(number, cell)) possibleCells.push(cell);
        }
        if (possibleCells.length !== 1) continue;
        const cell = possibleCells[0];

        const dedupKey =
          `hidden_single_line_${unit.ref.type}` + `_${unit.ref.index}_${number}_${rowOf(cell)}_${colOf(cell)}`;
        if (context.presentedKeys.has(dedupKey)) continue;

        return buildHiddenSingleLineHint(context, {
          unit,
          cell,
          number,
          dedupKey,
        });
      }
    }
  }
  return null;
}

/**
 * Same 3-step shape as the Last Remaining Cell choreography, applied to
 * a line: wash the whole row/column, paint blue the placed number cells
 * that block each OTHER empty line cell (first blocker per cell), the
 * target cell green, and outline the line.
 */
function buildHiddenSingleLineHint(context, { unit, cell, number, dedupKey }) {
  const constraintCells = new Set();
  for (const lineCell of unit.cells) {
    if (lineCell === cell || !context.isUnfilled(lineCell)) continue;
    // The first placed number that sees this blocked line cell — its
    // cross line first (column for a row unit, row for a column unit),
    // then its block.
    let blocker = null;
    for (let i = 0; i < 9 && blocker === null; i++) {
      const pos = unit.ref.type === UnitType.row ? i * 9 + colOf(lineCell) : rowOf(lineCell) * 9 + i;
      if (context.placed.get(pos) === number) blocker = pos;
    }
    if (blocker === null) {
      for (const pos of blockPeers(lineCell)) {
        if (context.placed.get(pos) === number) {
          blocker = pos;
          break;
        }
      }
    }
    if (blocker !== null) constraintCells.add(blocker);
  }

  const unitToken = hintToken(slotUnitName, unit.ref.type, HintTokenRole.cause);
  const digitToken = hintToken(slotCorrectNumber, `${number}`, HintTokenRole.digit);

  return new SmartHint({
    technique: HintTechnique.hiddenSingleLine,
    dedupKey,
    sourceUnit: unit.ref,
    apply: new HintApply({
      primaryCell: cell,
      fills: [hintFill(cell, number)],
    }),
    steps: [
      hintStep({
        templateId: lineSingleStep0,
        tokens: [digitToken, unitToken],
        unitHighlightCells: new Set(unit.cells),
        causeCells: constraintCells,
        targetCells: new Set([cell]),
      }),
      hintStep({
        templateId: lineSingleStep1,
        tokens: [unitToken, digitToken],
        unitHighlightCells: new Set(unit.cells),
        causeCells: constraintCells,
        targetCells: new Set([cell]),
        outlinedUnit: unit.ref,
      }),
      hintStep({
        templateId: lineSingleStep2,
        tokens: [unitToken, digitToken],
        unitHighlightCells: new Set(unit.cells),
        causeCells: constraintCells,
        targetCells: new Set([cell]),
        outlinedUnit: unit.ref,
      }),
    ],
  });
}

// ─── Naked Single (2026-12 hint upgrade) ───────────────────────────

const nakedSingleStep0 = 'hint_naked_single_step0';
const nakedSingleStep1 = 'hint_naked_single_step1';
const nakedSingleStep2 = 'hint_naked_single_step2';
const notesSingleStep1 = 'hint_hidden_single_notes_step1';
const slotDigit = 'digit';

/**
 * A cell with exactly ONE candidate left (row-major scan). Two
 * presentations:
 *   - the placed digits alone leave one number: the Last Possible Number
 *     texts (the Hidden Single build, keyed naked_single_board_…);
 *   - otherwise the Naked Single texts, which point at the cell's notes.
 */
export function findNakedSingle(context) {
  for (let cell = 0; cell < 81; cell++) {
    if (!context.isUnfilled(cell)) continue;
    const candidates = context.candidatesFor(cell);
    if (candidates.size !== 1) continue;
    const number = candidates.values().next().value;
    const index = rowOf(cell) * 9 + colOf(cell);
    const byBoard = context.boardMasks[index] === 1 << (number - 1);
    const dedupKey = byBoard
      ? `naked_single_board_${rowOf(cell)}_${colOf(cell)}_${number}`
      : `naked_single_${rowOf(cell)}_${colOf(cell)}_${number}`;
    if (context.presentedKeys.has(dedupKey)) continue;
    if (byBoard) {
      return buildHiddenSingleHint(context, {
        unit: unitRef(UnitType.block, blockOf(cell)),
        cell,
        number,
        dedupKey,
      });
    }
    const peers = new Set([...rowPeers(cell), ...colPeers(cell), ...blockPeers(cell)]);
    const digitToken = hintToken(slotDigit, `${number}`, HintTokenRole.digit);
    return new SmartHint({
      technique: HintTechnique.nakedSingle,
      dedupKey,
      showsCandidateOverlay: true,
      apply: new HintApply({ primaryCell: cell, fills: [hintFill(cell, number)] }),
      steps: [
        hintStep({
          templateId: nakedSingleStep0,
          unitHighlightCells: peers,
          targetCells: new Set([cell]),
        }),
        hintStep({
          templateId: nakedSingleStep1,
          tokens: [digitToken],
          unitHighlightCells: peers,
          targetCells: new Set([cell]),
        }),
        hintStep({
          templateId: nakedSingleStep2,
          tokens: [digitToken],
          targetCells: new Set([cell]),
        }),
      ],
    });
  }
  return null;
}

// ─── Hidden Single from the notes (2026-12 hint upgrade) ───────────

/**
 * A digit with exactly ONE possible cell in a block, row or column once
 * the notes are counted (blocks, then rows, then columns). Its middle
 * text points at the notes instead of at blocking digits; the first and
 * last texts are the row/column Hidden Single's.
 */
export function findHiddenSingleByNotes(context) {
  for (const units of [HintUnits.blocks, HintUnits.rows, HintUnits.columns]) {
    for (const unit of units) {
      for (let number = 1; number <= 9; number++) {
        if (unit.cells.some((cell) => context.placed.get(cell) === number)) {
          continue;
        }
        const possibleCells = [];
        for (const cell of unit.cells) {
          if (context.isUnfilled(cell) && context.canPlace(number, cell)) possibleCells.push(cell);
        }
        if (possibleCells.length !== 1) continue;
        const cell = possibleCells[0];
        const dedupKey =
          `hidden_single_notes_${unit.ref.type}` + `_${unit.ref.index}_${number}_${rowOf(cell)}_${colOf(cell)}`;
        if (context.presentedKeys.has(dedupKey)) continue;

        const unitToken = hintToken(slotUnitName, unit.ref.type, HintTokenRole.cause);
        const digitToken = hintToken(slotCorrectNumber, `${number}`, HintTokenRole.digit);
        const wash = new Set(unit.cells);
        return new SmartHint({
          technique: HintTechnique.hiddenSingleLine,
          dedupKey,
          sourceUnit: unit.ref,
          showsCandidateOverlay: true,
          apply: new HintApply({ primaryCell: cell, fills: [hintFill(cell, number)] }),
          steps: [
            hintStep({
              templateId: lineSingleStep0,
              tokens: [digitToken, unitToken],
              unitHighlightCells: wash,
              outlinedUnit: unit.ref,
            }),
            hintStep({
              templateId: notesSingleStep1,
              tokens: [unitToken, digitToken],
              unitHighlightCells: wash,
              targetCells: new Set([cell]),
              outlinedUnit: unit.ref,
            }),
            hintStep({
              templateId: lineSingleStep2,
              tokens: [unitToken, digitToken],
              unitHighlightCells: wash,
              targetCells: new Set([cell]),
              outlinedUnit: unit.ref,
            }),
          ],
        });
      }
    }
  }
  return null;
}
