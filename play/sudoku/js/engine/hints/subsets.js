/**
 * The subset technique finders: Naked Pairs/Triples/Quads and Hidden
 * Pairs/Triples/Quads (plus findNakedPairsAll, the 2026-12 upgrade).
 *
 * Port of lib/game/hints/subset_finders.dart — same unit scan order
 * (blocks → rows → columns), same combination iteration order, same
 * acceptance conditions, dedup-key formats copied verbatim (including
 * their inconsistencies — pairs separate row/col with `_`, naked
 * triples/quads concatenate them).
 *
 * ACCEPTANCE RULES (they differ per technique):
 *   - Naked Pairs (findNakedPairs): an elimination is recorded ONLY when
 *     the affected cell reduces to exactly ONE candidate, so a Naked
 *     Pairs hint always ends in a fillable cell.
 *   - findNakedPairsAll, Naked Triples/Quads and all Hidden subsets: ANY
 *     removable candidate makes a cell "affected"; the finding is
 *     presented when at least one affected cell exists.
 *
 * DETERMINISM (as in the app): message-token candidate order is
 * ascending; hidden triple/quad cells are processed in (row, col) order;
 * per-cell `removed` digit lists are ascending.
 *
 * Finders never mutate context.presentedKeys (engine contract — the
 * caller records a key only when a hint is actually presented).
 *
 * Pure module: no DOM, no storage.
 */

import { rowOf, colOf } from '../board.js';
import { HintUnits } from './engine.js';
import {
  HintApply,
  HintTechnique,
  HintTokenRole,
  SmartHint,
  UnitType,
  byNumber,
  containsAll,
  difference,
  hintFill,
  hintNoteRewrite,
  hintStep,
  hintToken,
  intersection,
  union,
} from './model.js';

// Legacy Localizable.strings template keys (renderer contract).
const nakedPairsStep0 = 'hint_naked_pairs_step0';
const nakedPairsStep1 = 'hint_naked_pairs_step1';
const nakedPairsStep2 = 'hint_naked_pairs_step2';
const nakedTriplesStep0 = 'hint_naked_triples_step0';
const nakedTriplesStep1 = 'hint_naked_triples_step1';
const nakedTriplesStep2 = 'hint_naked_triples_step2';
const nakedQuadsStep0 = 'hint_naked_quads_step0';
const nakedQuadsStep1 = 'hint_naked_quads_step1';
const nakedQuadsStep2 = 'hint_naked_quads_step2';
const hiddenPairsStep0 = 'hint_hidden_pairs_step0';
const hiddenPairsStep1 = 'hint_hidden_pairs_step1';
const hiddenPairsStep2 = 'hint_hidden_pairs_step2';
const hiddenTriplesStep0 = 'hint_hidden_triples_step0';
const hiddenTriplesStep1 = 'hint_hidden_triples_step1';
const hiddenTriplesStep2 = 'hint_hidden_triples_step2';
const hiddenQuadsStep0 = 'hint_hidden_quads_step0';
const hiddenQuadsStep1 = 'hint_hidden_quads_step1';
const hiddenQuadsStep2 = 'hint_hidden_quads_step2';

// Template slot names, verbatim from the legacy string templates.
const slotUnitName = 'unitName';
const slotRemainingCandidate = 'remainingCandidate';
const candidateSlots = Object.freeze(['candidate1', 'candidate2', 'candidate3', 'candidate4']);

// ─── Shared plumbing ───────────────────────────────────────────────

/** The unit-type scan order every subset finder shares. */
const legacyUnitTypeOrder = Object.freeze([UnitType.block, UnitType.row, UnitType.column]);

function unitsOf(type) {
  switch (type) {
    case UnitType.block:
      return HintUnits.blocks;
    case UnitType.row:
      return HintUnits.rows;
    case UnitType.column:
      return HintUnits.columns;
  }
  throw new Error(`unknown unit type ${type}`);
}

/** Legacy cell sort `(row, col)` — row-major, i.e. ascending cell index. */
const sortedCells = (cells) => [...cells].sort(byNumber);

const sorted = (digits) => [...digits].sort(byNumber);

const sameCandidates = (a, b) => a.size === b.size && containsAll(a, b);

/** One legacy `(row, col, removed)` affected-cell record; removed ascending. */
const affectedCell = (cell, removed) => Object.freeze({ cell, removed });

function eliminationsOf(affected) {
  const out = new Map();
  for (const entry of affected) out.set(entry.cell, new Set(entry.removed));
  return out;
}

/**
 * The COMPLETE multi-cell apply plan for a Naked Triple/Quad (and
 * findNakedPairsAll): every AFFECTED cell loses the subset digits, then
 * any cell that collapses to one candidate is filled. Primary cell =
 * affected[0].
 */
function nakedSubsetApply(context, affected, subsetCandidates) {
  const fills = [];
  const noteRewrites = [];
  for (const entry of affected) {
    const remaining = difference(context.candidatesFor(entry.cell), subsetCandidates);
    if (remaining.size === 1) {
      fills.push(hintFill(entry.cell, remaining.values().next().value));
    } else {
      noteRewrites.push(hintNoteRewrite(entry.cell, remaining));
    }
  }
  return new HintApply({
    primaryCell: affected[0].cell,
    fills,
    noteRewrites,
    eliminations: eliminationsOf(affected),
  });
}

/**
 * The COMPLETE multi-cell apply plan for a Hidden Pair/Triple/Quad:
 * every SUBSET (member) cell's notes are rewritten to its candidates ∩
 * subset digits, then any cell left with one subset candidate is
 * filled. Primary cell = affected[0].
 */
function hiddenSubsetApply(context, subsetCells, subsetDigits, affected) {
  const fills = [];
  const noteRewrites = [];
  for (const cell of subsetCells) {
    const remaining = intersection(context.candidatesFor(cell), subsetDigits);
    if (remaining.size === 1) {
      fills.push(hintFill(cell, remaining.values().next().value));
    } else {
      noteRewrites.push(hintNoteRewrite(cell, remaining));
    }
  }
  return new HintApply({
    primaryCell: affected[0].cell,
    fills,
    noteRewrites,
    eliminations: eliminationsOf(affected),
  });
}

/** The {unitName} token; the unit type string is the legacy name. */
const unitToken = (type, role) => hintToken(slotUnitName, type, role);

/** `candidate1..candidateN` tokens for digits (ascending), all painted role. */
function candidateTokens(digits, role) {
  const out = [];
  for (let i = 0; i < digits.length; i++) out.push(hintToken(candidateSlots[i], `${digits[i]}`, role));
  return out;
}

/**
 * Ascending k-combinations of the digits 1–9 — same order as the legacy
 * nested `for i … for j in (i+1)…` loops.
 */
function* digitCombinations(size, start = 1) {
  if (size === 0) {
    yield [];
    return;
  }
  for (let digit = start; digit <= 10 - size; digit++) {
    for (const rest of digitCombinations(size - 1, digit + 1)) {
      yield [digit, ...rest];
    }
  }
}

// ─── Naked Pairs ───────────────────────────────────────────────────

/** findNakedPairs: blocks first, then rows, then columns. */
export function findNakedPairs(context) {
  for (const unitType of legacyUnitTypeOrder) {
    const hint = findNakedPairsInUnits(context, unitType);
    if (hint != null) return hint;
  }
  return null;
}

/**
 * Every unordered pair of unit cells in unit order; both unfilled with
 * the same exactly-2 candidate set.
 */
function findNakedPairsInUnits(context, unitType) {
  for (const unit of unitsOf(unitType)) {
    const cells = unit.cells;
    for (let i = 0; i < cells.length - 1; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        const cell1 = cells[i];
        const cell2 = cells[j];
        if (!context.isUnfilled(cell1) || !context.isUnfilled(cell2)) {
          continue;
        }
        const candidates1 = context.candidatesFor(cell1);
        const candidates2 = context.candidatesFor(cell2);
        if (candidates1.size !== 2 || !sameCandidates(candidates1, candidates2)) {
          continue;
        }

        const pairCells = sortedCells([cell1, cell2]);
        const sortedCandidates = sorted(candidates1);
        // NakedPairsHint.swift:75, verbatim format.
        const dedupKey =
          `naked_pairs_${unitType}_${unit.ref.index}` +
          `_${sortedCandidates[0]}_${sortedCandidates[1]}` +
          `_${rowOf(pairCells[0])}_${colOf(pairCells[0])}` +
          `_${rowOf(pairCells[1])}_${colOf(pairCells[1])}`;
        if (context.presentedKeys.has(dedupKey)) continue;

        const affected = cellsAffectedByNakedPair(context, candidates1, pairCells, unit);
        if (affected.length === 0) continue;

        return buildNakedPairsHint(context, {
          unit,
          pairCells,
          sortedCandidates,
          affected,
          dedupKey,
        });
      }
    }
  }
  return null;
}

/**
 * Every Naked Pair that removes something (2026-12 hint upgrade). Same
 * scan and the same key as findNakedPairs; every other cell of the unit
 * holding a pair number loses it, like the triples.
 */
export function findNakedPairsAll(context) {
  for (const unitType of legacyUnitTypeOrder) {
    for (const unit of unitsOf(unitType)) {
      const cells = unit.cells;
      for (let i = 0; i < cells.length - 1; i++) {
        for (let j = i + 1; j < cells.length; j++) {
          const cell1 = cells[i];
          const cell2 = cells[j];
          if (!context.isUnfilled(cell1) || !context.isUnfilled(cell2)) {
            continue;
          }
          const candidates1 = context.candidatesFor(cell1);
          if (candidates1.size !== 2 || !sameCandidates(candidates1, context.candidatesFor(cell2))) {
            continue;
          }
          const pairCells = sortedCells([cell1, cell2]);
          const sortedCandidates = sorted(candidates1);
          const dedupKey =
            `naked_pairs_${unitType}_${unit.ref.index}` +
            `_${sortedCandidates[0]}_${sortedCandidates[1]}` +
            `_${rowOf(pairCells[0])}_${colOf(pairCells[0])}` +
            `_${rowOf(pairCells[1])}_${colOf(pairCells[1])}`;
          if (context.presentedKeys.has(dedupKey)) continue;
          const affected = cellsAffectedByNakedSubset(context, candidates1, pairCells, unit);
          if (affected.length === 0) continue;
          return buildNakedSubsetHint(context, {
            technique: HintTechnique.nakedPairs,
            templateIds: [nakedPairsStep0, nakedPairsStep1, 'hint_naked_pairs_all_step2'],
            unit,
            subsetCells: pairCells,
            sortedCandidates,
            affected,
            dedupKey,
          });
        }
      }
    }
  }
  return null;
}

/**
 * The OTHER unit cells that share a pair candidate AND would reduce to
 * exactly one remaining candidate (the Naked Pairs acceptance rule).
 */
function cellsAffectedByNakedPair(context, pairCandidates, pairCells, unit) {
  const affected = [];
  for (const cell of unit.cells) {
    if (pairCells.includes(cell)) continue;
    const cellCandidates = context.candidatesFor(cell);
    if (cellCandidates.size === 0) continue; // filled cells report empty
    const common = intersection(cellCandidates, pairCandidates);
    if (common.size === 0) continue;
    const remaining = difference(cellCandidates, pairCandidates);
    if (remaining.size !== 1) continue;
    affected.push(affectedCell(cell, sorted(common)));
  }
  return affected;
}

/**
 * Steps mirror nakedPairsHintSequence; each step is the complete state.
 * Steps 1–2 show only the FIRST affected cell, and apply fills only that
 * cell — its single remaining candidate is guaranteed by acceptance.
 */
function buildNakedPairsHint(context, { unit, pairCells, sortedCandidates, affected, dedupKey }) {
  const target = affected[0];
  const remainingSet = difference(context.candidatesFor(target.cell), new Set(sortedCandidates));
  if (remainingSet.size !== 1) throw new Error('Bad state: expected a single remaining candidate');
  const remainingCandidate = remainingSet.values().next().value;
  const causeCells = new Set(pairCells);
  const tokens = candidateTokens(sortedCandidates, HintTokenRole.cause);

  return new SmartHint({
    technique: HintTechnique.nakedPairs,
    dedupKey,
    sourceUnit: unit.ref,
    showsCandidateOverlay: true,
    apply: new HintApply({
      primaryCell: target.cell,
      fills: [hintFill(target.cell, remainingCandidate)],
      eliminations: new Map([[target.cell, new Set(target.removed)]]),
    }),
    steps: [
      // Step 0 (highlightNakedPairsStep1): wash the unit.
      hintStep({
        templateId: nakedPairsStep0,
        tokens: [unitToken(unit.ref.type, HintTokenRole.plain)],
        unitHighlightCells: new Set(unit.cells),
      }),
      // Step 1 (highlightNakedPairsStep2): pair cells blue, first
      // affected cell orange.
      hintStep({
        templateId: nakedPairsStep1,
        tokens: [...tokens, unitToken(unit.ref.type, HintTokenRole.plain)],
        causeCells,
        affectedCells: new Set([target.cell]),
      }),
      // Step 2 (highlightNakedPairsStep3): same + the pair candidates
      // disappear from the affected cell.
      hintStep({
        templateId: nakedPairsStep2,
        tokens: [hintToken(slotRemainingCandidate, `${remainingCandidate}`, HintTokenRole.affected)],
        causeCells,
        affectedCells: new Set([target.cell]),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── Naked Triples / Naked Quads ───────────────────────────────────

/** findNakedTriples. */
export function findNakedTriples(context) {
  for (const unitType of legacyUnitTypeOrder) {
    const hint = findNakedSubsetInUnits(context, unitType, { size: 3 });
    if (hint != null) return hint;
  }
  return null;
}

/** findNakedQuads. */
export function findNakedQuads(context) {
  for (const unitType of legacyUnitTypeOrder) {
    const hint = findNakedSubsetInUnits(context, unitType, { size: 4 });
    if (hint != null) return hint;
  }
  return null;
}

/**
 * Collect unfilled cells with 2..size candidates in unit order, then
 * scan ascending index combinations for a combined candidate union of
 * exactly size.
 */
function findNakedSubsetInUnits(context, unitType, { size }) {
  for (const unit of unitsOf(unitType)) {
    const potential = [];
    for (const cell of unit.cells) {
      if (!context.isUnfilled(cell)) continue;
      const candidates = context.candidatesFor(cell);
      if (candidates.size >= 2 && candidates.size <= size) {
        potential.push({ cell, candidates });
      }
    }
    if (potential.length < size) continue;

    const hint = scanNakedCombinations(context, {
      unit,
      potential,
      size,
      picked: new Array(size).fill(0),
      depth: 0,
      startIndex: 0,
    });
    if (hint != null) return hint;
  }
  return null;
}

/** Recursive equivalent of the legacy nested index loops — identical visit order. */
function scanNakedCombinations(context, { unit, potential, size, picked, depth, startIndex }) {
  if (depth === size) {
    let combined = new Set();
    for (const index of picked) combined = union(combined, potential[index].candidates);
    return acceptNakedSubset(context, {
      unit,
      cells: picked.map((index) => potential[index].cell),
      combined,
      size,
    });
  }
  const remainingPicks = size - depth - 1;
  for (let i = startIndex; i < potential.length - remainingPicks; i++) {
    picked[depth] = i;
    const hint = scanNakedCombinations(context, {
      unit,
      potential,
      size,
      picked,
      depth: depth + 1,
      startIndex: i + 1,
    });
    if (hint != null) return hint;
  }
  return null;
}

/**
 * The accept body of the innermost legacy loop: exact-size union, dedup
 * key (row+col CONCATENATED per cell), then the any-intersection
 * affected scan.
 */
function acceptNakedSubset(context, { unit, cells, combined, size }) {
  if (combined.size !== size) return null;

  const sortedCandidates = sorted(combined);
  const cellsKey = sortedCells(cells)
    .map((cell) => `${rowOf(cell)}${colOf(cell)}`)
    .join('_');
  const candidatesKey = sortedCandidates.join('_');
  const prefix = size === 3 ? 'naked_triples' : 'naked_quads';
  const dedupKey = `${prefix}_${unit.ref.type}_${unit.ref.index}` + `_${candidatesKey}_${cellsKey}`;
  if (context.presentedKeys.has(dedupKey)) return null;

  const affected = cellsAffectedByNakedSubset(context, combined, cells, unit);
  if (affected.length === 0) return null;

  return buildNakedSubsetHint(context, {
    technique: size === 3 ? HintTechnique.nakedTriples : HintTechnique.nakedQuads,
    templateIds:
      size === 3
        ? [nakedTriplesStep0, nakedTriplesStep1, nakedTriplesStep2]
        : [nakedQuadsStep0, nakedQuadsStep1, nakedQuadsStep2],
    unit,
    subsetCells: cells,
    sortedCandidates,
    affected,
    dedupKey,
  });
}

/**
 * Every OTHER unfilled unit cell sharing any subset candidate — unlike
 * findNakedPairs there is NO single-remaining-candidate gate.
 */
function cellsAffectedByNakedSubset(context, subsetCandidates, subsetCells, unit) {
  const affected = [];
  for (const cell of unit.cells) {
    if (subsetCells.includes(cell)) continue;
    if (!context.isUnfilled(cell)) continue;
    const common = intersection(context.candidatesFor(cell), subsetCandidates);
    if (common.size === 0) continue;
    affected.push(affectedCell(cell, sorted(common)));
  }
  return affected;
}

/**
 * Steps mirror nakedTriplesHintSequence / nakedQuadsHintSequence: step 0
 * washes the unit; steps 1–2 paint the subset cells blue and ALL
 * affected cells orange; step 2 also removes the eliminated notes.
 */
function buildNakedSubsetHint(
  context,
  { technique, templateIds, unit, subsetCells, sortedCandidates, affected, dedupKey },
) {
  const causeCells = new Set(subsetCells);
  const affectedCells = new Set();
  for (const entry of affected) affectedCells.add(entry.cell);

  const tokens = candidateTokens(sortedCandidates, HintTokenRole.cause);
  const unitTok = unitToken(unit.ref.type, HintTokenRole.plain);

  return new SmartHint({
    technique,
    dedupKey,
    sourceUnit: unit.ref,
    showsCandidateOverlay: true,
    apply: nakedSubsetApply(context, affected, new Set(sortedCandidates)),
    steps: [
      hintStep({
        templateId: templateIds[0],
        tokens: [unitTok],
        unitHighlightCells: new Set(unit.cells),
      }),
      hintStep({
        templateId: templateIds[1],
        tokens: [...tokens, unitTok],
        causeCells,
        affectedCells,
      }),
      hintStep({
        templateId: templateIds[2],
        tokens: [...tokens, unitTok],
        causeCells,
        affectedCells,
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── Hidden Pairs ──────────────────────────────────────────────────

/**
 * findHiddenPairs: per unit, map each candidate digit to its possible
 * cells, then scan digit pairs i < j that both live in exactly the same
 * two cells.
 */
export function findHiddenPairs(context) {
  for (const unitType of legacyUnitTypeOrder) {
    for (const unit of unitsOf(unitType)) {
      const numberToCells = numberToCellsOf(context, unit);

      for (let i = 1; i <= 8; i++) {
        for (let j = i + 1; j <= 9; j++) {
          const iCells = numberToCells.get(i);
          const jCells = numberToCells.get(j);
          if (iCells == null || iCells.length !== 2) continue;
          if (jCells == null || jCells.length !== 2) continue;

          const commonCells = [];
          for (const cell of iCells) if (jCells.includes(cell)) commonCells.push(cell);
          if (commonCells.length !== 2) continue;

          // onlyInTheseCells — redundant given the counts above, ported
          // faithfully.
          const sortedICells = sortedCells(iCells);
          const sortedJCells = sortedCells(jCells);
          if (sortedICells[0] !== sortedJCells[0] || sortedICells[1] !== sortedJCells[1]) {
            continue;
          }

          const cell1 = commonCells[0];
          const cell2 = commonCells[1];
          const sortedPair = sortedCells(commonCells);
          // HiddenPairsHint.swift:71, verbatim format.
          const dedupKey =
            `hidden_pairs_${unitType}_${unit.ref.index}` +
            `_${i}_${j}_${rowOf(sortedPair[0])}_${colOf(sortedPair[0])}` +
            `_${rowOf(sortedPair[1])}_${colOf(sortedPair[1])}`;
          if (context.presentedKeys.has(dedupKey)) continue;

          const pairCandidates = new Set([i, j]);
          const other1 = difference(context.candidatesFor(cell1), pairCandidates);
          const other2 = difference(context.candidatesFor(cell2), pairCandidates);
          if (other1.size === 0 && other2.size === 0) continue;

          const affected = [];
          if (other1.size !== 0) affected.push(affectedCell(cell1, sorted(other1)));
          if (other2.size !== 0) affected.push(affectedCell(cell2, sorted(other2)));

          return buildHiddenSubsetHint(context, {
            technique: HintTechnique.hiddenPairs,
            templateIds: [hiddenPairsStep0, hiddenPairsStep1, hiddenPairsStep2],
            unit,
            subsetCells: [cell1, cell2],
            numbers: [i, j],
            affected,
            dedupKey,
          });
        }
      }
    }
  }
  return null;
}

// ─── Hidden Triples / Hidden Quads ─────────────────────────────────

/** findHiddenTriples. */
export const findHiddenTriples = (context) => findHiddenSubset(context, { size: 3 });

/** findHiddenQuads. */
export const findHiddenQuads = (context) => findHiddenSubset(context, { size: 4 });

/**
 * Shared body: scan ascending digit combinations; skip a combination
 * when any digit has more than size possible cells or none at all;
 * accept when the union of possible cells has exactly size members and
 * at least one of them holds a non-subset candidate.
 */
function findHiddenSubset(context, { size }) {
  for (const unitType of legacyUnitTypeOrder) {
    for (const unit of unitsOf(unitType)) {
      const numberToCells = numberToCellsOf(context, unit);

      for (const numbers of digitCombinations(size)) {
        const cellLists = numbers.map((number) => numberToCells.get(number) ?? []);
        if (cellLists.some((cells) => cells.length > size)) continue;
        if (cellLists.some((cells) => cells.length === 0)) continue;

        const unionCells = new Set();
        for (const cells of cellLists) for (const cell of cells) unionCells.add(cell);
        if (unionCells.size !== size) continue;

        // Deterministic (row, col) order.
        const subsetCells = sortedCells(unionCells);

        const prefix = size === 3 ? 'hidden_triples' : 'hidden_quads';
        // HiddenTriplesHint.swift:83 / HiddenQuadsHint.swift:86, verbatim.
        const dedupKey =
          `${prefix}_${unitType}_${unit.ref.index}` +
          `_${numbers.join('_')}` +
          `_${subsetCells.map((cell) => `${rowOf(cell)}_${colOf(cell)}`).join('_')}`;
        if (context.presentedKeys.has(dedupKey)) continue;

        const subsetSet = new Set(numbers);
        const affected = [];
        for (const cell of subsetCells) {
          const other = difference(context.candidatesFor(cell), subsetSet);
          if (other.size !== 0) affected.push(affectedCell(cell, sorted(other)));
        }
        if (affected.length === 0) continue;

        return buildHiddenSubsetHint(context, {
          technique: size === 3 ? HintTechnique.hiddenTriples : HintTechnique.hiddenQuads,
          templateIds:
            size === 3
              ? [hiddenTriplesStep0, hiddenTriplesStep1, hiddenTriplesStep2]
              : [hiddenQuadsStep0, hiddenQuadsStep1, hiddenQuadsStep2],
          unit,
          subsetCells,
          numbers,
          affected,
          dedupKey,
        });
      }
    }
  }
  return null;
}

/** candidate digit → possible cells, in unit-cell order (Dart _numberToCells). */
function numberToCellsOf(context, unit) {
  const numberToCells = new Map();
  for (const cell of unit.cells) {
    if (!context.isUnfilled(cell)) continue;
    for (const candidate of context.candidatesFor(cell)) {
      let list = numberToCells.get(candidate);
      if (list === undefined) {
        list = [];
        numberToCells.set(candidate, list);
      }
      list.push(cell);
    }
  }
  return numberToCells;
}

/**
 * Steps mirror the hidden hint sequences: step 0 washes the unit (unit
 * name blue, digits plain); step 1 paints ALL subset cells ORANGE
 * (digits blue, unit name plain); step 2 keeps the orange cells and
 * strips the non-subset notes.
 */
function buildHiddenSubsetHint(context, { technique, templateIds, unit, subsetCells, numbers, affected, dedupKey }) {
  const subsetSet = new Set(numbers);
  const orangeCells = new Set(subsetCells);

  return new SmartHint({
    technique,
    dedupKey,
    sourceUnit: unit.ref,
    showsCandidateOverlay: true,
    apply: hiddenSubsetApply(context, subsetCells, subsetSet, affected),
    steps: [
      hintStep({
        templateId: templateIds[0],
        tokens: [unitToken(unit.ref.type, HintTokenRole.cause), ...candidateTokens(numbers, HintTokenRole.digit)],
        unitHighlightCells: new Set(unit.cells),
      }),
      hintStep({
        templateId: templateIds[1],
        tokens: [...candidateTokens(numbers, HintTokenRole.cause), unitToken(unit.ref.type, HintTokenRole.plain)],
        affectedCells: orangeCells,
      }),
      hintStep({
        templateId: templateIds[2],
        tokens: candidateTokens(numbers, HintTokenRole.cause),
        affectedCells: orangeCells,
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}
