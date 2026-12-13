/**
 * The intersection / fish technique finders: Pointing Pairs/Triples,
 * Box Line Reduction, X-Wing, Skyscraper, 2-String Kite, Swordfish.
 *
 * Port of lib/game/hints/fish_wing_finders.dart (lines 1–1196; the wing
 * finders live in wings.js, the shared helpers in fishWingShared.js).
 * Same scan order, same acceptance conditions, same dedup-key formats,
 * same step choreography; cells are indices 0–80.
 *
 * Pure module: no DOM, no storage.
 */

import { rowOf, colOf, blockOf, rowPeers, colPeers } from '../board.js';
import { HintUnits } from './engine.js';
import { fillingEliminationApply, cellsSeeingBothWithCandidate } from './fishWingShared.js';
import { HintTechnique, HintTokenRole, SmartHint, UnitType, byNumber, hintStep, hintToken, unitRef } from './model.js';

// Legacy Localizable.strings template keys (renderer contract).
const pointingPairsStep0 = 'hint_pointing_pairs_step0';
const pointingPairsStep1 = 'hint_pointing_pairs_step1';
const pointingPairsStep2 = 'hint_pointing_pairs_step2';
const pointingTriplesStep0 = 'hint_pointing_triples_step0';
const pointingTriplesStep1 = 'hint_pointing_triples_step1';
const pointingTriplesStep2 = 'hint_pointing_triples_step2';
const boxLineReductionStep0 = 'hint_box_line_reduction_step0';
const boxLineReductionStep1 = 'hint_box_line_reduction_step1';
const boxLineReductionStep2 = 'hint_box_line_reduction_step2';
const xWingStep0 = 'hint_x_wing_step0';
const xWingStep1 = 'hint_x_wing_step1';
const xWingStep2 = 'hint_x_wing_step2';
const swordfishStep0 = 'hint_swordfish_step0';
const swordfishStep1 = 'hint_swordfish_step1';
const swordfishStep2 = 'hint_swordfish_step2';
// Flutter-era turbot-fish additions (no legacy counterparts).
const skyscraperStep0 = 'hint_skyscraper_step0';
const skyscraperStep1 = 'hint_skyscraper_step1';
const skyscraperStep2 = 'hint_skyscraper_step2';
const twoStringKiteStep0 = 'hint_two_string_kite_step0';
const twoStringKiteStep1 = 'hint_two_string_kite_step1';
const twoStringKiteStep2 = 'hint_two_string_kite_step2';

// Template slot names, verbatim from the legacy string templates.
const slotDigit = 'digit';
const slotDirection = 'direction';
const slotType = 'type';
const slotBaseUnit = 'baseUnit';
const slotCoverUnit = 'coverUnit';

/** CellPos(row, col). */
const cellPos = (row, col) => row * 9 + col;

// ─── Pointing Pairs / Triples ──────────────────────────────────────

/**
 * findPointingPairsTriples: ALL blocks are scanned for pairs first, then
 * all blocks for triples. Emits pointingPairs or pointingTriples.
 */
export function findPointingPairsTriples(context) {
  return findPointingPairs(context) ?? findPointingTriples(context);
}

/** Blocks in blockRow 0..2 × blockCol 0..2 order, digits 1..9 inside. */
function findPointingPairs(context) {
  for (let blockRow = 0; blockRow < 3; blockRow++) {
    for (let blockCol = 0; blockCol < 3; blockCol++) {
      for (let digit = 1; digit <= 9; digit++) {
        const hint = findPointingInBlock(context, blockRow, blockCol, digit, { size: 2 });
        if (hint != null) return hint;
      }
    }
  }
  return null;
}

function findPointingTriples(context) {
  for (let blockRow = 0; blockRow < 3; blockRow++) {
    for (let blockCol = 0; blockCol < 3; blockCol++) {
      for (let digit = 1; digit <= 9; digit++) {
        const hint = findPointingInBlock(context, blockRow, blockCol, digit, { size: 3 });
        if (hint != null) return hint;
      }
    }
  }
  return null;
}

/** Pair / triple in one block — identical except for the position count (size 2 or 3). */
function findPointingInBlock(context, blockRow, blockCol, digit, { size }) {
  const blockCells = HintUnits.blocks[blockRow * 3 + blockCol].cells;

  // digitExistsInBlock.
  for (const cell of blockCells) {
    if (context.placed.get(cell) === digit) return null;
  }

  // Possible positions, in block row-major order.
  const possiblePositions = [];
  for (const cell of blockCells) {
    if (context.isUnfilled(cell) && context.canPlace(digit, cell)) possiblePositions.push(cell);
  }
  if (possiblePositions.length !== size) return null;

  // All positions in the same row?
  if (possiblePositions.every((p) => rowOf(p) === rowOf(possiblePositions[0]))) {
    const affectedCells = pointingAffectedCellsInRow(context, rowOf(possiblePositions[0]), blockCol, digit);
    if (affectedCells.length > 0) {
      // Legacy isPointingPair/TripleAlreadyApplied: an already presented
      // finding aborts this block+digit without checking the column
      // orientation.
      const dedupKey = pointingDedupKey(possiblePositions, digit, size);
      if (context.presentedKeys.has(dedupKey)) return null;
      return buildPointingHint(context, {
        blockRow,
        blockCol,
        positions: possiblePositions,
        affectedCells,
        digit,
        direction: UnitType.row,
        dedupKey,
      });
    }
  }

  // All positions in the same column?
  if (possiblePositions.every((p) => colOf(p) === colOf(possiblePositions[0]))) {
    const affectedCells = pointingAffectedCellsInColumn(context, colOf(possiblePositions[0]), blockRow, digit);
    if (affectedCells.length > 0) {
      const dedupKey = pointingDedupKey(possiblePositions, digit, size);
      if (context.presentedKeys.has(dedupKey)) return null;
      return buildPointingHint(context, {
        blockRow,
        blockCol,
        positions: possiblePositions,
        affectedCells,
        digit,
        direction: UnitType.column,
        dedupKey,
      });
    }
  }

  return null;
}

/** findAffectedCellsInRow. */
function pointingAffectedCellsInRow(context, row, blockCol, digit) {
  const blockStartCol = blockCol * 3;
  const out = [];
  for (let col = 0; col <= 8; col++) {
    if (
      (col < blockStartCol || col > blockStartCol + 2) &&
      context.isUnfilled(cellPos(row, col)) &&
      context.canPlace(digit, cellPos(row, col))
    ) {
      out.push(cellPos(row, col));
    }
  }
  return out;
}

/** findAffectedCellsInColumn. */
function pointingAffectedCellsInColumn(context, col, blockRow, digit) {
  const blockStartRow = blockRow * 3;
  const out = [];
  for (let row = 0; row <= 8; row++) {
    if (
      (row < blockStartRow || row > blockStartRow + 2) &&
      context.isUnfilled(cellPos(row, col)) &&
      context.canPlace(digit, cellPos(row, col))
    ) {
      out.push(cellPos(row, col));
    }
  }
  return out;
}

/**
 * Legacy hintsKey builders — positions sorted by (row, col):
 * hint_pointing_pair_{r1}_{c1}_{r2}_{c2}_{digit} /
 * hint_pointing_triple_{r1}_{c1}_{r2}_{c2}_{r3}_{c3}_{digit}.
 */
function pointingDedupKey(positions, digit, size) {
  const sorted = [...positions].sort((a, b) => (rowOf(a) !== rowOf(b) ? rowOf(a) - rowOf(b) : colOf(a) - colOf(b)));
  const coords = sorted.map((p) => `${rowOf(p)}_${colOf(p)}`).join('_');
  const name = size === 2 ? 'pair' : 'triple';
  return `hint_pointing_${name}_${coords}_${digit}`;
}

/**
 * Step 0 washes the block; step 1 adds the blue pointing cells (additive);
 * step 2 adds the row/column wash of the pointing line plus the orange
 * affected cells with the digit crossed out.
 */
function buildPointingHint(context, { blockRow, blockCol, positions, affectedCells, digit, direction, dedupKey }) {
  const isPair = positions.length === 2;
  const blockUnit = unitRef(UnitType.block, blockRow * 3 + blockCol);
  const blockWash = new Set(HintUnits.blocks[blockUnit.index].cells);
  const lineWash = direction === UnitType.row ? new Set(rowPeers(positions[0])) : new Set(colPeers(positions[0]));

  const digitToken = hintToken(slotDigit, `${digit}`, HintTokenRole.digit);
  // Renderer localizes the raw direction name ("row"/"column"); blue in steps 1 and 2.
  const directionToken = hintToken(slotDirection, direction, HintTokenRole.cause);

  return new SmartHint({
    technique: isPair ? HintTechnique.pointingPairs : HintTechnique.pointingTriples,
    dedupKey,
    sourceUnit: blockUnit,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit }),
    steps: [
      hintStep({
        templateId: isPair ? pointingPairsStep0 : pointingTriplesStep0,
        tokens: [digitToken],
        unitHighlightCells: blockWash,
      }),
      hintStep({
        templateId: isPair ? pointingPairsStep1 : pointingTriplesStep1,
        tokens: [digitToken, directionToken],
        unitHighlightCells: blockWash,
        causeCells: new Set(positions),
      }),
      hintStep({
        templateId: isPair ? pointingPairsStep2 : pointingTriplesStep2,
        tokens: [digitToken, directionToken],
        unitHighlightCells: new Set([...blockWash, ...lineWash]),
        causeCells: new Set(positions),
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── Box Line Reduction ────────────────────────────────────────────

/**
 * True box-line reduction (line → block): within one LINE, if digit's
 * candidates all fall inside a single block, eliminate it from the block's
 * other cells. Rows 0..8 before columns 0..8, digits 1..9, presented
 * findings skipped mid-scan (fall-through).
 */
export function findBoxLineReduction(context) {
  for (const lineType of [UnitType.row, UnitType.column]) {
    for (let lineIndex = 0; lineIndex <= 8; lineIndex++) {
      for (let digit = 1; digit <= 9; digit++) {
        const finding = boxLineReductionBlock(context, lineType, lineIndex, digit);
        if (finding == null) continue;
        const [blockRow, blockCol, lineCells, affectedCells] = finding;
        const linePrefix = lineType === UnitType.row ? 'r' : 'c';
        const dedupKey = `BLR_${linePrefix}${lineIndex}_b${blockRow}${blockCol}_d${digit}`;
        if (context.presentedKeys.has(dedupKey)) continue;
        return buildBoxLineReductionHint(context, {
          blockRow,
          blockCol,
          lineType,
          lineIndex,
          digit,
          lineCells,
          affectedCells,
          dedupKey,
        });
      }
    }
  }
  return null;
}

/**
 * [blockRow, blockCol, lineCells (Set), affectedCells (array)] when digit's
 * candidate cells within the line (at least two) all lie in one block and
 * that block has candidate cells off the line; else null.
 */
function boxLineReductionBlock(context, lineType, lineIndex, digit) {
  const lineCells = new Set();
  for (let i = 0; i <= 8; i++) {
    const cell = lineType === UnitType.row ? cellPos(lineIndex, i) : cellPos(i, lineIndex);
    if (!context.isUnfilled(cell)) continue;
    if (context.canPlace(digit, cell)) lineCells.add(cell);
  }
  if (lineCells.size < 2) return null;

  const blocks = new Set();
  for (const cell of lineCells) blocks.add(blockOf(cell));
  if (blocks.size !== 1) return null;
  const firstBlock = blocks.values().next().value;
  const blockRow = Math.trunc(firstBlock / 3);
  const blockCol = firstBlock % 3;

  const affectedCells = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cell = cellPos(blockRow * 3 + r, blockCol * 3 + c);
      const onLine = lineType === UnitType.row ? rowOf(cell) === lineIndex : colOf(cell) === lineIndex;
      if (onLine) continue;
      if (!context.isUnfilled(cell)) continue;
      if (context.canPlace(digit, cell)) affectedCells.push(cell);
    }
  }
  if (affectedCells.length === 0) return null;
  return [blockRow, blockCol, lineCells, affectedCells];
}

/**
 * Step 0 washes the LINE; step 1 washes line + block, painting the claiming
 * line∩block candidate cells blue; step 2 adds the orange affected block
 * cells with the digit crossed out.
 */
function buildBoxLineReductionHint(
  context,
  { blockRow, blockCol, lineType, lineIndex, digit, lineCells, affectedCells, dedupKey },
) {
  const lineUnit = unitRef(lineType, lineIndex);
  const blockWash = new Set(HintUnits.blocks[blockRow * 3 + blockCol].cells);
  const lineWash = lineType === UnitType.row ? new Set(rowPeers(cellPos(lineIndex, 0))) : new Set(colPeers(cellPos(0, lineIndex)));

  const digitToken = hintToken(slotDigit, `${digit}`, HintTokenRole.digit);
  // {type} is blue in steps 0-1, uncolored in step 2.
  const typeToken = (role) => hintToken(slotType, lineType, role);

  return new SmartHint({
    technique: HintTechnique.boxLineReduction,
    dedupKey,
    sourceUnit: lineUnit,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit }),
    steps: [
      hintStep({
        templateId: boxLineReductionStep0,
        tokens: [typeToken(HintTokenRole.cause)],
        unitHighlightCells: lineWash,
      }),
      hintStep({
        templateId: boxLineReductionStep1,
        tokens: [digitToken, typeToken(HintTokenRole.cause)],
        unitHighlightCells: new Set([...blockWash, ...lineWash]),
        causeCells: lineCells,
      }),
      hintStep({
        templateId: boxLineReductionStep2,
        tokens: [digitToken, typeToken(HintTokenRole.plain)],
        unitHighlightCells: new Set([...blockWash, ...lineWash]),
        causeCells: lineCells,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── X-Wing ────────────────────────────────────────────────────────

/** findXWing: rows first, then columns. */
export function findXWing(context) {
  return findXWingOnLines(context, UnitType.row) ?? findXWingOnLines(context, UnitType.column);
}

/**
 * Per digit, base lines holding it in exactly 2 positions; every base-line
 * pair with matching positions is an X-Wing. Dedup check BEFORE computing
 * affected cells.
 */
function findXWingOnLines(context, baseType) {
  const baseUnits = baseType === UnitType.row ? HintUnits.rows : HintUnits.columns;

  for (let digit = 1; digit <= 9; digit++) {
    const lineToPositions = new Map();
    for (const unit of baseUnits) {
      const positions = [];
      for (const cell of unit.cells) {
        if (context.isUnfilled(cell) && context.canPlace(digit, cell)) {
          positions.push(baseType === UnitType.row ? colOf(cell) : rowOf(cell));
        }
      }
      if (positions.length === 2) lineToPositions.set(unit.ref.index, positions);
    }
    if (lineToPositions.size < 2) continue;

    const lines = [...lineToPositions.keys()].sort(byNumber);
    for (let i = 0; i < lines.length - 1; i++) {
      for (let j = i + 1; j < lines.length; j++) {
        const line1 = lines[i];
        const line2 = lines[j];
        const positions1 = lineToPositions.get(line1);
        const positions2 = lineToPositions.get(line2);
        if (positions1[0] !== positions2[0] || positions1[1] !== positions2[1]) {
          continue;
        }

        const cover1 = positions1[0];
        const cover2 = positions1[1];
        // Legacy keys: XW_r{r1}_r{r2}_c{c1}_c{c2}_d{digit} (rows) /
        // XW_c{c1}_c{c2}_r{r1}_r{r2}_d{digit} (columns).
        const dedupKey =
          baseType === UnitType.row
            ? `XW_r${line1}_r${line2}_c${cover1}_c${cover2}_d${digit}`
            : `XW_c${line1}_c${line2}_r${cover1}_r${cover2}_d${digit}`;
        if (context.presentedKeys.has(dedupKey)) continue;

        const affectedCells = [];
        for (let other = 0; other <= 8; other++) {
          if (other === line1 || other === line2) continue;
          for (const cover of [cover1, cover2]) {
            const cell = baseType === UnitType.row ? cellPos(other, cover) : cellPos(cover, other);
            if (!context.isUnfilled(cell)) continue;
            if (context.canPlace(digit, cell)) affectedCells.push(cell);
          }
        }
        if (affectedCells.length === 0) continue;

        return buildXWingHint(context, {
          baseType,
          primary1: line1,
          primary2: line2,
          secondary1: cover1,
          secondary2: cover2,
          digit,
          affectedCells,
          dedupKey,
        });
      }
    }
  }
  return null;
}

/**
 * Step 0 washes both base lines; step 1 re-clears and paints only the four
 * defining cells blue; step 2 adds the orange affected cells.
 */
function buildXWingHint(context, { baseType, primary1, primary2, secondary1, secondary2, digit, affectedCells, dedupKey }) {
  const baseWash =
    baseType === UnitType.row
      ? new Set([...rowPeers(cellPos(primary1, 0)), ...rowPeers(cellPos(primary2, 0))])
      : new Set([...colPeers(cellPos(0, primary1)), ...colPeers(cellPos(0, primary2))]);

  // The four X-Wing cells, in the legacy highlightXWingStep2 order.
  const xWingCells =
    baseType === UnitType.row
      ? new Set([
          cellPos(primary1, secondary1),
          cellPos(primary1, secondary2),
          cellPos(primary2, secondary1),
          cellPos(primary2, secondary2),
        ])
      : new Set([
          cellPos(secondary1, primary1),
          cellPos(secondary1, primary2),
          cellPos(secondary2, primary1),
          cellPos(secondary2, primary2),
        ]);

  const digitToken = hintToken(slotDigit, `${digit}`, HintTokenRole.digit);
  // Step 0: both base and cover plural; steps 1-2: base singular, cover plural.
  const baseSingular = baseType;
  const basePlural = baseType === UnitType.row ? 'rows' : 'columns';
  const coverPlural = baseType === UnitType.row ? 'columns' : 'rows';
  const baseToken = (text, role) => hintToken(slotBaseUnit, text, role);
  const coverToken = (role) => hintToken(slotCoverUnit, coverPlural, role);

  return new SmartHint({
    technique: HintTechnique.xWing,
    dedupKey,
    sourceUnit: null,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit }),
    steps: [
      hintStep({
        templateId: xWingStep0,
        tokens: [baseToken(basePlural, HintTokenRole.plain), coverToken(HintTokenRole.plain)],
        unitHighlightCells: baseWash,
      }),
      hintStep({
        templateId: xWingStep1,
        tokens: [digitToken, baseToken(baseSingular, HintTokenRole.cause), coverToken(HintTokenRole.cause)],
        causeCells: xWingCells,
      }),
      hintStep({
        templateId: xWingStep2,
        tokens: [digitToken, coverToken(HintTokenRole.affected)],
        causeCells: xWingCells,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── Skyscraper (Flutter-era addition) ─────────────────────────────

/**
 * Skyscraper: digit appears exactly twice in each of two base lines (rows
 * first, then columns), the pairs sharing exactly one cover line, the two
 * roofs on different cover lines. Any outside cell seeing both roofs loses
 * the digit.
 */
export function findSkyscraper(context) {
  return findSkyscraperOnLines(context, UnitType.row) ?? findSkyscraperOnLines(context, UnitType.column);
}

function findSkyscraperOnLines(context, baseType) {
  const baseUnits = baseType === UnitType.row ? HintUnits.rows : HintUnits.columns;

  for (let digit = 1; digit <= 9; digit++) {
    const lineToPositions = new Map();
    for (const unit of baseUnits) {
      const positions = [];
      for (const cell of unit.cells) {
        if (context.isUnfilled(cell) && context.canPlace(digit, cell)) {
          positions.push(baseType === UnitType.row ? colOf(cell) : rowOf(cell));
        }
      }
      if (positions.length === 2) lineToPositions.set(unit.ref.index, positions);
    }
    if (lineToPositions.size < 2) continue;

    const lines = [...lineToPositions.keys()].sort(byNumber);
    for (let i = 0; i < lines.length - 1; i++) {
      for (let j = i + 1; j < lines.length; j++) {
        const line1 = lines[i];
        const line2 = lines[j];
        const positions1 = lineToPositions.get(line1);
        const positions2 = lineToPositions.get(line2);

        // Exactly ONE shared cover position (two shared = X-Wing).
        const shared = positions1.filter((position) => positions2.includes(position));
        if (shared.length !== 1) continue;
        const base = shared[0];
        const roofPos1 = positions1.find((p) => p !== base);
        const roofPos2 = positions2.find((p) => p !== base);

        const at = (line, position) => (baseType === UnitType.row ? cellPos(line, position) : cellPos(position, line));
        const baseCells = new Set([at(line1, base), at(line2, base)]);
        const roof1 = at(line1, roofPos1);
        const roof2 = at(line2, roofPos2);

        const prefix = baseType === UnitType.row ? 'r' : 'c';
        const dedupKey = `SKY_${prefix}${line1}_${prefix}${line2}` + `_b${base}_f${roofPos1}_f${roofPos2}_d${digit}`;
        if (context.presentedKeys.has(dedupKey)) continue;

        // Outside cells seeing BOTH roofs, holding the digit. Pattern cells
        // are excluded (a base cell can see both roofs).
        const patternCells = new Set([...baseCells, roof1, roof2]);
        const affectedCells = [];
        for (const pos of cellsSeeingBothWithCandidate(context, roof1, roof2, digit)) {
          if (!patternCells.has(pos)) affectedCells.push(pos);
        }
        if (affectedCells.length === 0) continue;

        return buildSkyscraperHint(context, {
          baseType,
          line1,
          line2,
          baseCells,
          roofCells: new Set([roof1, roof2]),
          digit,
          affectedCells,
          dedupKey,
        });
      }
    }
  }
  return null;
}

/** Wash the two base lines; blue base cells + green roofs; orange eliminations. */
function buildSkyscraperHint(context, { baseType, line1, line2, baseCells, roofCells, digit, affectedCells, dedupKey }) {
  const baseWash =
    baseType === UnitType.row
      ? new Set([...rowPeers(cellPos(line1, 0)), ...rowPeers(cellPos(line2, 0))])
      : new Set([...colPeers(cellPos(0, line1)), ...colPeers(cellPos(0, line2))]);

  const digitToken = hintToken(slotDigit, `${digit}`, HintTokenRole.digit);
  // Two base lines → plural; ONE shared cover line → singular.
  const basePlural = baseType === UnitType.row ? 'rows' : 'columns';
  const coverSingular = baseType === UnitType.row ? 'column' : 'row';
  const baseToken = (role) => hintToken(slotBaseUnit, basePlural, role);
  const coverToken = (role) => hintToken(slotCoverUnit, coverSingular, role);

  return new SmartHint({
    technique: HintTechnique.skyscraper,
    dedupKey,
    sourceUnit: null,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit }),
    steps: [
      hintStep({
        templateId: skyscraperStep0,
        tokens: [digitToken, baseToken(HintTokenRole.plain), coverToken(HintTokenRole.plain)],
        unitHighlightCells: baseWash,
      }),
      hintStep({
        templateId: skyscraperStep1,
        tokens: [digitToken, coverToken(HintTokenRole.cause)],
        unitHighlightCells: baseWash,
        causeCells: baseCells,
        targetCells: roofCells,
      }),
      hintStep({
        templateId: skyscraperStep2,
        tokens: [digitToken],
        unitHighlightCells: baseWash,
        causeCells: baseCells,
        targetCells: roofCells,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── 2-String Kite (Flutter-era addition) ──────────────────────────

/**
 * 2-String Kite: digit appears exactly twice in a row and exactly twice in
 * a column (four distinct cells), one cell of each pair meeting in the same
 * block. Cells seeing both free ends lose the digit. Digits 1..9, rows ×
 * columns, junction combinations in pair order.
 */
export function findTwoStringKite(context) {
  for (let digit = 1; digit <= 9; digit++) {
    // Rows / columns holding the digit in exactly two cells.
    const rowPairs = new Map();
    for (const unit of HintUnits.rows) {
      const cells = [];
      for (const cell of unit.cells) {
        if (context.isUnfilled(cell) && context.canPlace(digit, cell)) cells.push(cell);
      }
      if (cells.length === 2) rowPairs.set(unit.ref.index, cells);
    }
    if (rowPairs.size === 0) continue;
    const colPairs = new Map();
    for (const unit of HintUnits.columns) {
      const cells = [];
      for (const cell of unit.cells) {
        if (context.isUnfilled(cell) && context.canPlace(digit, cell)) cells.push(cell);
      }
      if (cells.length === 2) colPairs.set(unit.ref.index, cells);
    }
    if (colPairs.size === 0) continue;

    for (const [rowKey, rowCells] of rowPairs) {
      for (const [colKey, colCells] of colPairs) {
        // The strings must not share a cell (all four distinct).
        if (rowCells.some((c) => colCells.includes(c))) continue;

        for (const rowJunction of rowCells) {
          for (const colJunction of colCells) {
            if (blockOf(rowJunction) !== blockOf(colJunction)) continue;

            const rowFree = rowCells.find((cell) => cell !== rowJunction);
            const colFree = colCells.find((cell) => cell !== colJunction);

            const dedupKey =
              `KITE_r${rowKey}_c${colKey}` +
              `_j${rowOf(rowJunction)}${colOf(rowJunction)}` +
              `${rowOf(colJunction)}${colOf(colJunction)}_d${digit}`;
            if (context.presentedKeys.has(dedupKey)) continue;

            const patternCells = new Set([rowJunction, colJunction, rowFree, colFree]);
            const affectedCells = [];
            for (const pos of cellsSeeingBothWithCandidate(context, rowFree, colFree, digit)) {
              if (!patternCells.has(pos)) affectedCells.push(pos);
            }
            if (affectedCells.length === 0) continue;

            return buildTwoStringKiteHint(context, {
              rowIndex: rowKey,
              colIndex: colKey,
              junctionCells: new Set([rowJunction, colJunction]),
              freeCells: new Set([rowFree, colFree]),
              digit,
              affectedCells,
              dedupKey,
            });
          }
        }
      }
    }
  }
  return null;
}

/** Wash the row + column strings; blue junction cells + green free ends; orange eliminations. */
function buildTwoStringKiteHint(context, { rowIndex, colIndex, junctionCells, freeCells, digit, affectedCells, dedupKey }) {
  const stringWash = new Set([...rowPeers(cellPos(rowIndex, 0)), ...colPeers(cellPos(0, colIndex))]);

  const digitToken = hintToken(slotDigit, `${digit}`, HintTokenRole.digit);

  return new SmartHint({
    technique: HintTechnique.twoStringKite,
    dedupKey,
    sourceUnit: null,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit }),
    steps: [
      hintStep({
        templateId: twoStringKiteStep0,
        tokens: [digitToken],
        unitHighlightCells: stringWash,
      }),
      hintStep({
        templateId: twoStringKiteStep1,
        tokens: [digitToken],
        unitHighlightCells: stringWash,
        causeCells: junctionCells,
        targetCells: freeCells,
      }),
      hintStep({
        templateId: twoStringKiteStep2,
        tokens: [digitToken],
        unitHighlightCells: stringWash,
        causeCells: junctionCells,
        targetCells: freeCells,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── Swordfish ─────────────────────────────────────────────────────

/** findSwordfish: rows first, then columns. */
export function findSwordfish(context) {
  return findSwordfishOnLines(context, UnitType.row) ?? findSwordfishOnLines(context, UnitType.column);
}

/**
 * Base lines holding the digit in 2-3 positions; every base-line triple
 * whose positions union to exactly 3 cover lines is a Swordfish. Dedup
 * check BEFORE computing affected cells.
 */
function findSwordfishOnLines(context, baseType) {
  const baseUnits = baseType === UnitType.row ? HintUnits.rows : HintUnits.columns;

  for (let digit = 1; digit <= 9; digit++) {
    const lineToPositions = new Map();
    for (const unit of baseUnits) {
      const positions = [];
      for (const cell of unit.cells) {
        if (context.isUnfilled(cell) && context.canPlace(digit, cell)) {
          positions.push(baseType === UnitType.row ? colOf(cell) : rowOf(cell));
        }
      }
      if (positions.length >= 2 && positions.length <= 3) {
        lineToPositions.set(unit.ref.index, positions);
      }
    }
    if (lineToPositions.size < 3) continue;

    const lines = [...lineToPositions.keys()].sort(byNumber);
    for (let i = 0; i < lines.length - 2; i++) {
      for (let j = i + 1; j < lines.length - 1; j++) {
        for (let k = j + 1; k < lines.length; k++) {
          const line1 = lines[i];
          const line2 = lines[j];
          const line3 = lines[k];
          const allPositions = new Set([
            ...lineToPositions.get(line1),
            ...lineToPositions.get(line2),
            ...lineToPositions.get(line3),
          ]);
          if (allPositions.size !== 3) continue;

          const covers = [...allPositions].sort(byNumber);
          const cover1 = covers[0];
          const cover2 = covers[1];
          const cover3 = covers[2];
          // Legacy keys: SF_r{r1}_r{r2}_r{r3}_c{c1}_c{c2}_c{c3}_d{d} (rows) /
          // SF_c.._c.._c.._r.._r.._r.._d{d} (columns).
          const dedupKey =
            baseType === UnitType.row
              ? `SF_r${line1}_r${line2}_r${line3}` + `_c${cover1}_c${cover2}_c${cover3}_d${digit}`
              : `SF_c${line1}_c${line2}_c${line3}` + `_r${cover1}_r${cover2}_r${cover3}_d${digit}`;
          if (context.presentedKeys.has(dedupKey)) continue;

          const affectedCells = [];
          for (let other = 0; other <= 8; other++) {
            if (other === line1 || other === line2 || other === line3) continue;
            for (const cover of covers) {
              const cell = baseType === UnitType.row ? cellPos(other, cover) : cellPos(cover, other);
              if (!context.isUnfilled(cell)) continue;
              if (context.canPlace(digit, cell)) affectedCells.push(cell);
            }
          }
          if (affectedCells.length === 0) continue;

          return buildSwordfishHint(context, {
            baseType,
            primaries: [line1, line2, line3],
            secondaries: covers,
            digit,
            affectedCells,
            dedupKey,
          });
        }
      }
    }
  }
  return null;
}

/**
 * Step 0 washes the three base lines; step 1 re-clears and paints blue only
 * the intersection cells actually holding the digit; step 2 adds the orange
 * affected cells.
 */
function buildSwordfishHint(context, { baseType, primaries, secondaries, digit, affectedCells, dedupKey }) {
  const baseWash = new Set();
  for (const primary of primaries) {
    for (const cell of baseType === UnitType.row ? rowPeers(cellPos(primary, 0)) : colPeers(cellPos(0, primary))) {
      baseWash.add(cell);
    }
  }

  // highlightSwordfishStep2: primaries outer, secondaries inner; keep only
  // unfilled candidate cells.
  const swordfishCells = new Set();
  for (const primary of primaries) {
    for (const secondary of secondaries) {
      const cell = baseType === UnitType.row ? cellPos(primary, secondary) : cellPos(secondary, primary);
      if (context.isUnfilled(cell) && context.canPlace(digit, cell)) {
        swordfishCells.add(cell);
      }
    }
  }

  const digitToken = hintToken(slotDigit, `${digit}`, HintTokenRole.digit);
  // Three base and three cover lines → both unit tokens plural in every step.
  const basePlural = baseType === UnitType.row ? 'rows' : 'columns';
  const coverPlural = baseType === UnitType.row ? 'columns' : 'rows';
  const baseToken = (role) => hintToken(slotBaseUnit, basePlural, role);
  const coverToken = (role) => hintToken(slotCoverUnit, coverPlural, role);

  return new SmartHint({
    technique: HintTechnique.swordfish,
    dedupKey,
    sourceUnit: null,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit }),
    steps: [
      hintStep({
        templateId: swordfishStep0,
        tokens: [baseToken(HintTokenRole.cause), coverToken(HintTokenRole.plain)],
        unitHighlightCells: baseWash,
      }),
      hintStep({
        templateId: swordfishStep1,
        tokens: [digitToken, baseToken(HintTokenRole.cause), coverToken(HintTokenRole.cause)],
        causeCells: swordfishCells,
      }),
      hintStep({
        templateId: swordfishStep2,
        tokens: [digitToken, coverToken(HintTokenRole.affected)],
        causeCells: swordfishCells,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}
