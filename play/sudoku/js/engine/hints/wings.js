/**
 * The wing / coloring technique finders: XY-Wing, XYZ-Wing, W-Wing and
 * Simple Coloring.
 *
 * Port of the "XY-Wing" … "Simple Coloring" sections of the Flutter
 * app's lib/game/hints/fish_wing_finders.dart (itself a 1:1 port of the
 * legacy Swift XYWingHint / XYZWingHint / WWingHint; Simple Coloring is
 * a Flutter-era addition). Same search order, same acceptance
 * conditions, same dedup-key formats, same step choreography. The
 * file's shared helpers live in fishWingShared.js.
 *
 * Candidates come exclusively through context.candidatesFor (never
 * mutated). Cells are indices 0–80 (see model.js). Pure module.
 */

import { rowOf, colOf } from '../board.js';
import {
  HintTechnique,
  HintTokenRole,
  hintToken,
  hintStep,
  SmartHint,
  UnitType,
  intersection,
  difference,
  union,
  containsAll,
  byNumber,
} from './model.js';
import { HintUnits } from './engine.js';
import {
  cellsAreVisible,
  fillingEliminationApply,
  cellsSeeingBothWithCandidate,
  candidateCell,
} from './fishWingShared.js';

// Legacy Localizable.strings template keys (renderer contract).
const xyWingStep0 = 'hint_xy_wing_step0';
const xyWingStep1 = 'hint_xy_wing_step1';
const xyWingStep2 = 'hint_xy_wing_step2';
const xyzWingStep0 = 'hint_xyz_wing_step0';
const xyzWingStep1 = 'hint_xyz_wing_step1';
const xyzWingStep2 = 'hint_xyz_wing_step2';
const wWingStep0 = 'hint_w_wing_step0';
const wWingStep1 = 'hint_w_wing_step1';
const wWingStep2 = 'hint_w_wing_step2';
const simpleColoringStep0 = 'hint_simple_coloring_step0';
const simpleColoringStep1 = 'hint_simple_coloring_step1';
const simpleColoringStep2 = 'hint_simple_coloring_step2';

// Template slot names, verbatim from the legacy string templates.
const slotDigit = 'digit';
const slotX = 'x';
const slotY = 'y';
const slotZ = 'z';
const slotLinkingCandidate = 'linkingCandidate';
const slotEliminationCandidate = 'eliminationCandidate';
const slotUnit = 'unit';

/** First value of a Set (Dart set.first). */
const first = (set) => set.values().next().value;

// ─── XY-Wing ───────────────────────────────────────────────────────

/**
 * findXYWing (XYWingHint.swift:15-151): bi-value cells collected
 * row-major; every cell tried as pivot, wings in row-major order (both
 * wing orders tried); wing1 shares exactly one candidate (X) with the
 * pivot, wing2 holds Y and Z; both wings must see the pivot. Dedup
 * check BEFORE computing affected cells.
 */
export function findXYWing(context) {
  const biValueCells = [];
  for (let pos = 0; pos < 81; pos++) {
    if (!context.isUnfilled(pos)) continue;
    const candidates = context.candidatesFor(pos);
    if (candidates.size === 2) {
      biValueCells.push(candidateCell(pos, candidates));
    }
  }
  if (biValueCells.length < 3) return null;

  for (let pivotIndex = 0; pivotIndex < biValueCells.length; pivotIndex++) {
    const pivot = biValueCells[pivotIndex];

    for (let wing1Index = 0; wing1Index < biValueCells.length; wing1Index++) {
      if (wing1Index === pivotIndex) continue;
      const wing1 = biValueCells[wing1Index];

      const wing1PivotIntersection = intersection(wing1.candidates, pivot.candidates);
      if (wing1PivotIntersection.size !== 1) continue;
      if (!cellsAreVisible(pivot.pos, wing1.pos)) continue;

      const x = first(wing1PivotIntersection);
      const y = first(difference(pivot.candidates, new Set([x])));
      const z = first(difference(wing1.candidates, new Set([x])));

      for (let wing2Index = 0; wing2Index < biValueCells.length; wing2Index++) {
        if (wing2Index === pivotIndex || wing2Index === wing1Index) continue;
        const wing2 = biValueCells[wing2Index];

        if (!cellsAreVisible(pivot.pos, wing2.pos)) continue;
        if (!wing2.candidates.has(y)) continue;
        if (!wing2.candidates.has(z)) continue;

        // Legacy order-independent key (XYWingHint.swift:104-113):
        // `XYW_p{pr}{pc}_{xy}_w{w1}_w{w2}_z{z}` — xy sorted, wing
        // position strings sorted.
        const sortedXY = [x, y].sort(byNumber);
        const pivotXY = `${sortedXY[0]}${sortedXY[1]}`;
        const wingsPositions = [
          `${rowOf(wing1.pos)}${colOf(wing1.pos)}`,
          `${rowOf(wing2.pos)}${colOf(wing2.pos)}`,
        ].sort();
        const dedupKey =
          `XYW_p${rowOf(pivot.pos)}${colOf(pivot.pos)}_${pivotXY}` +
          `_w${wingsPositions[0]}_w${wingsPositions[1]}_z${z}`;
        if (context.presentedKeys.has(dedupKey)) continue;

        const affectedCells = cellsSeeingBothWithCandidate(context, wing1.pos, wing2.pos, z);
        if (affectedCells.length === 0) continue;

        return buildXYWingHint(context, {
          pivot: pivot.pos,
          wing1: wing1.pos,
          wing2: wing2.pos,
          x,
          y,
          z,
          affectedCells,
          dedupKey,
        });
      }
    }
  }
  return null;
}

/**
 * Steps mirror xyWingHintSequence (XYWingHint.swift:426-443): step 0
 * paints pivot + wings blue; step 1 additionally emphasizes their
 * candidates (same cell state); step 2 adds the orange affected cells
 * with Z crossed out.
 */
function buildXYWingHint(context, { pivot, wing1, wing2, x, y, z, affectedCells, dedupKey }) {
  const definingCells = new Set([pivot, wing1, wing2]);
  const xyzTokens = () => [
    hintToken(slotX, `${x}`, HintTokenRole.cause),
    hintToken(slotY, `${y}`, HintTokenRole.cause),
    hintToken(slotZ, `${z}`, HintTokenRole.cause),
  ];

  return new SmartHint({
    technique: HintTechnique.xyWing,
    dedupKey,
    sourceUnit: null,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit: z }),
    steps: [
      hintStep({
        templateId: xyWingStep0,
        causeCells: definingCells,
      }),
      hintStep({
        templateId: xyWingStep1,
        tokens: xyzTokens(),
        causeCells: definingCells,
      }),
      hintStep({
        templateId: xyWingStep2,
        tokens: xyzTokens(),
        causeCells: definingCells,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── XYZ-Wing ──────────────────────────────────────────────────────

/**
 * findXYZWing (XYZWingHint.swift:15-166): tri-value pivots and bi-value
 * wings collected row-major in one pass; unordered wing pairs
 * (wing2Index > wing1Index); each wing shares ≥1 candidate with the
 * pivot and sees it; the wings' union covers the pivot; the single
 * candidate common to all three cells is Z. Dedup check BEFORE
 * computing affected cells.
 *
 * LEGACY QUIRK (preserved): the message tokens X and Y are simply the
 * two lowest pivot candidates — one of them may EQUAL Z.
 */
export function findXYZWing(context) {
  const triValueCells = [];
  const biValueCells = [];
  for (let pos = 0; pos < 81; pos++) {
    if (!context.isUnfilled(pos)) continue;
    const candidates = context.candidatesFor(pos);
    if (candidates.size === 3) {
      triValueCells.push(candidateCell(pos, candidates));
    } else if (candidates.size === 2) {
      biValueCells.push(candidateCell(pos, candidates));
    }
  }
  if (triValueCells.length === 0 || biValueCells.length < 2) return null;

  for (const pivot of triValueCells) {
    const candidatesArray = [...pivot.candidates].sort(byNumber);
    const x = candidatesArray[0];
    const y = candidatesArray[1];

    for (let wing1Index = 0; wing1Index < biValueCells.length; wing1Index++) {
      const wing1 = biValueCells[wing1Index];
      if (intersection(wing1.candidates, pivot.candidates).size === 0) continue;
      if (!cellsAreVisible(pivot.pos, wing1.pos)) continue;

      for (let wing2Index = wing1Index + 1; wing2Index < biValueCells.length; wing2Index++) {
        const wing2 = biValueCells[wing2Index];
        if (intersection(wing2.candidates, pivot.candidates).size === 0) continue;
        if (!cellsAreVisible(pivot.pos, wing2.pos)) continue;

        const wingsCombined = union(wing1.candidates, wing2.candidates);
        if (!containsAll(wingsCombined, pivot.candidates)) continue;

        const commonValue = intersection(intersection(pivot.candidates, wing1.candidates), wing2.candidates);
        if (commonValue.size !== 1) continue;
        const z = first(commonValue);

        // Legacy order-independent key (XYZWingHint.swift:114-125):
        // `XYZW_p{pr}{pc}_{xyz}_w{w1}_w{w2}_z{z}`.
        const sortedPivotCandidates = candidatesArray.join('');
        const wingsPositions = [
          `${rowOf(wing1.pos)}${colOf(wing1.pos)}`,
          `${rowOf(wing2.pos)}${colOf(wing2.pos)}`,
        ].sort();
        const dedupKey =
          `XYZW_p${rowOf(pivot.pos)}${colOf(pivot.pos)}_${sortedPivotCandidates}` +
          `_w${wingsPositions[0]}_w${wingsPositions[1]}_z${z}`;
        if (context.presentedKeys.has(dedupKey)) continue;

        // Affected cells see ALL THREE defining cells (the pivot too,
        // unlike XY-Wing) — findCellsAffectedByXYZWing.
        const affectedCells = [];
        for (let pos = 0; pos < 81; pos++) {
          if (!context.isUnfilled(pos)) continue;
          if (pos === pivot.pos || pos === wing1.pos || pos === wing2.pos) {
            continue;
          }
          if (
            !cellsAreVisible(pos, pivot.pos) ||
            !cellsAreVisible(pos, wing1.pos) ||
            !cellsAreVisible(pos, wing2.pos)
          ) {
            continue;
          }
          if (context.candidatesFor(pos).has(z)) affectedCells.push(pos);
        }
        if (affectedCells.length === 0) continue;

        return buildXYZWingHint(context, {
          pivot: pivot.pos,
          wing1: wing1.pos,
          wing2: wing2.pos,
          x,
          y,
          z,
          affectedCells,
          dedupKey,
        });
      }
    }
  }
  return null;
}

/**
 * Steps mirror xyzWingHintSequence (XYZWingHint.swift:432-449): same
 * shape as XY-Wing (blue defining cells → candidate emphasis → orange
 * affected cells).
 */
function buildXYZWingHint(context, { pivot, wing1, wing2, x, y, z, affectedCells, dedupKey }) {
  const definingCells = new Set([pivot, wing1, wing2]);
  const zToken = () => hintToken(slotZ, `${z}`, HintTokenRole.cause);

  return new SmartHint({
    technique: HintTechnique.xyzWing,
    dedupKey,
    sourceUnit: null,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit: z }),
    steps: [
      hintStep({
        templateId: xyzWingStep0,
        causeCells: definingCells,
      }),
      hintStep({
        templateId: xyzWingStep1,
        tokens: [
          hintToken(slotX, `${x}`, HintTokenRole.cause),
          hintToken(slotY, `${y}`, HintTokenRole.cause),
          zToken(),
        ],
        causeCells: definingCells,
      }),
      hintStep({
        templateId: xyzWingStep2,
        tokens: [zToken()],
        causeCells: definingCells,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── W-Wing ────────────────────────────────────────────────────────

/**
 * findWWing (WWingHint.swift:23-216): every unordered pair of bi-value
 * cells with identical candidates that do NOT see each other; for each
 * link candidate (ascending), a strong link is sought in rows, then
 * columns, then blocks. The strong-link unit + index is the hint's
 * sourceUnit; its two cells are the green targetCells of steps 1-2.
 *
 * LEGACY QUIRK (preserved): when a unit-scan's finding was already
 * presented, the Swift `continue` jumps to the NEXT link candidate —
 * the remaining unit scans for the current link candidate are skipped.
 */
export function findWWing(context) {
  const biValueCells = [];
  for (let pos = 0; pos < 81; pos++) {
    if (!context.isUnfilled(pos)) continue;
    const candidates = context.candidatesFor(pos);
    if (candidates.size === 2) {
      biValueCells.push(candidateCell(pos, candidates));
    }
  }
  if (biValueCells.length < 2) return null;

  for (let i = 0; i < biValueCells.length - 1; i++) {
    for (let j = i + 1; j < biValueCells.length; j++) {
      const cell1 = biValueCells[i];
      const cell2 = biValueCells[j];

      if (cell1.candidates.size !== cell2.candidates.size || !containsAll(cell1.candidates, cell2.candidates)) {
        continue;
      }
      if (cellsAreVisible(cell1.pos, cell2.pos)) continue;

      const candidatesArray = [...cell1.candidates].sort(byNumber);
      const candidate1 = candidatesArray[0];
      const candidate2 = candidatesArray[1];

      linkCandidates: for (const linkCandidate of [candidate1, candidate2]) {
        const eliminationCandidate = linkCandidate === candidate1 ? candidate2 : candidate1;

        for (const units of [HintUnits.rows, HintUnits.columns, HintUnits.blocks]) {
          const strongLink = findStrongLink(context, units, cell1, cell2, linkCandidate);
          if (strongLink == null) continue;

          const affectedCells = cellsSeeingBothWithCandidate(context, cell1.pos, cell2.pos, eliminationCandidate);
          if (affectedCells.length === 0) continue;

          // Legacy key (WWingHint.swift:102/145/188):
          // `WW_{c1}_{c2}_l{link}_e{elim}_{r|c|b}{index}` — cell
          // position strings sorted.
          const sortedCells = [
            `${rowOf(cell1.pos)}${colOf(cell1.pos)}`,
            `${rowOf(cell2.pos)}${colOf(cell2.pos)}`,
          ].sort();
          const [unit] = strongLink;
          let unitPrefix;
          switch (unit.type) {
            case UnitType.row:
              unitPrefix = 'r';
              break;
            case UnitType.column:
              unitPrefix = 'c';
              break;
            case UnitType.block:
              unitPrefix = 'b';
              break;
            default:
              throw new Error(`unknown unit type ${unit.type}`);
          }
          const dedupKey =
            `WW_${sortedCells[0]}_${sortedCells[1]}` +
            `_l${linkCandidate}_e${eliminationCandidate}` +
            `_${unitPrefix}${unit.index}`;
          if (context.presentedKeys.has(dedupKey)) {
            continue linkCandidates; // legacy quirk — see doc comment
          }

          return buildWWingHint(context, {
            cell1: cell1.pos,
            cell2: cell2.pos,
            linkingCandidate: linkCandidate,
            eliminationCandidate,
            strongLinkUnit: strongLink[0],
            strongLinkPos1: strongLink[1],
            strongLinkPos2: strongLink[2],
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
 * findStrongLinkInRows/Columns/Blocks (WWingHint.swift:219-407) — one
 * generic scan: a unit where `candidate` appears in EXACTLY two
 * unfilled cells, one connected exclusively to cell1 and the other
 * exclusively to cell2 (a position that IS a bi-value cell counts as
 * connected to it). Returns [unitRef, pos1, pos2] or null.
 */
function findStrongLink(context, units, cell1, cell2, candidate) {
  for (const unit of units) {
    const candidatePositions = [];
    for (const cell of unit.cells) {
      if (context.isUnfilled(cell) && context.candidatesFor(cell).has(candidate)) candidatePositions.push(cell);
    }
    if (candidatePositions.length !== 2) continue;

    const pos1 = candidatePositions[0];
    const pos2 = candidatePositions[1];

    const pos1IsCell1 = pos1 === cell1.pos;
    const pos1IsCell2 = pos1 === cell2.pos;
    const pos2IsCell1 = pos2 === cell1.pos;
    const pos2IsCell2 = pos2 === cell2.pos;

    // Ported verbatim (unreachable for distinct positions, as in the
    // legacy code).
    if ((pos1IsCell1 && pos2IsCell1) || (pos1IsCell2 && pos2IsCell2)) {
      continue;
    }

    const pos1SeesCell1 = pos1IsCell1 || cellsAreVisible(pos1, cell1.pos);
    const pos1SeesCell2 = pos1IsCell2 || cellsAreVisible(pos1, cell2.pos);
    const pos2SeesCell1 = pos2IsCell1 || cellsAreVisible(pos2, cell1.pos);
    const pos2SeesCell2 = pos2IsCell2 || cellsAreVisible(pos2, cell2.pos);

    if (
      (pos1SeesCell1 && !pos1SeesCell2 && pos2SeesCell2 && !pos2SeesCell1) ||
      (pos1SeesCell2 && !pos1SeesCell1 && pos2SeesCell1 && !pos2SeesCell2)
    ) {
      return [unit.ref, pos1, pos2];
    }
  }
  return null;
}

/**
 * Steps mirror wWingHintSequence (WWingHint.swift:677-694): step 0
 * paints the two bi-value cells blue; step 1 adds the GREEN strong-link
 * cells (targetCells); step 2 adds the orange affected cells with the
 * elimination candidate crossed out.
 */
function buildWWingHint(
  context,
  {
    cell1,
    cell2,
    linkingCandidate,
    eliminationCandidate,
    strongLinkUnit,
    strongLinkPos1,
    strongLinkPos2,
    affectedCells,
    dedupKey,
  },
) {
  const definingCells = new Set([cell1, cell2]);
  const strongLinkCells = new Set([strongLinkPos1, strongLinkPos2]);

  // {linkingCandidate} and {unit} render green (the strong link),
  // {eliminationCandidate} blue on step 1 and orange on step 2.
  const linkToken = () => hintToken(slotLinkingCandidate, `${linkingCandidate}`, HintTokenRole.target);
  const elimToken = (role) => hintToken(slotEliminationCandidate, `${eliminationCandidate}`, role);

  return new SmartHint({
    technique: HintTechnique.wWing,
    dedupKey,
    sourceUnit: strongLinkUnit,
    showsCandidateOverlay: true,
    apply: fillingEliminationApply(context, { affectedCells, digit: eliminationCandidate }),
    steps: [
      hintStep({
        templateId: wWingStep0,
        causeCells: definingCells,
      }),
      hintStep({
        templateId: wWingStep1,
        tokens: [
          linkToken(),
          elimToken(HintTokenRole.cause),
          // UnitType values are the legacy names (UnitType.legacyName).
          hintToken(slotUnit, strongLinkUnit.type, HintTokenRole.target),
        ],
        causeCells: definingCells,
        targetCells: strongLinkCells,
      }),
      hintStep({
        templateId: wWingStep2,
        tokens: [linkToken(), elimToken(HintTokenRole.affected)],
        causeCells: definingCells,
        targetCells: strongLinkCells,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── Simple Coloring (Flutter-era addition) ────────────────────────

/**
 * Finds a Simple Coloring (Singles Chains) elimination — Rule 4, the
 * "color trap". For one digit, every unit holding the digit in EXACTLY
 * two cells is a conjugate pair (a strong link). Chaining the pairs
 * 2-colors each connected component; an OUTSIDE cell that sees both
 * colors can never hold the digit.
 *
 * Components need at least 3 cells; components whose 2-coloring
 * conflicts (an odd cycle) are skipped.
 *
 * Scan order: digits 1..9; chain start cells, BFS neighbors and
 * eliminations all in row-major cell order.
 */
export function findSimpleColoring(context) {
  for (let digit = 1; digit <= 9; digit++) {
    // Strong-link adjacency: every unit where the digit has exactly
    // two candidate cells links those cells.
    const links = new Map();
    for (const unitList of [HintUnits.rows, HintUnits.columns, HintUnits.blocks]) {
      for (const unit of unitList) {
        const cells = [];
        for (const cell of unit.cells) {
          if (context.isUnfilled(cell) && context.canPlace(digit, cell)) cells.push(cell);
        }
        if (cells.length !== 2) continue;
        if (!links.has(cells[0])) links.set(cells[0], new Set());
        links.get(cells[0]).add(cells[1]);
        if (!links.has(cells[1])) links.set(cells[1], new Set());
        links.get(cells[1]).add(cells[0]);
      }
    }
    if (links.size === 0) continue;

    const visited = new Set();
    for (let start = 0; start < 81; start++) {
      if (!links.has(start) || visited.has(start)) continue;

      // BFS 2-coloring from the component's smallest cell (row-major),
      // so color A — rendered blue — is deterministic.
      const colorA = new Set([start]);
      const colorB = new Set();
      let conflict = false;
      const queue = [start];
      visited.add(start);
      while (queue.length > 0) {
        const cell = queue.shift();
        const cellInA = colorA.has(cell);
        const expected = cellInA ? colorB : colorA;
        const clashing = cellInA ? colorA : colorB;
        // Dart sorts by row * 9 + col — the cell index itself.
        const neighbors = [...links.get(cell)].sort(byNumber);
        for (const next of neighbors) {
          if (clashing.has(next)) conflict = true;
          if (!visited.has(next)) {
            visited.add(next);
            expected.add(next);
            queue.push(next);
          }
        }
      }
      if (conflict) continue;
      const chain = new Set([...colorA, ...colorB]);
      if (chain.size < 3) continue;

      // Rule 4: outside cells holding the digit that see BOTH colors.
      const affectedCells = [];
      for (let pos = 0; pos < 81; pos++) {
        if (
          !chain.has(pos) &&
          context.isUnfilled(pos) &&
          context.candidatesFor(pos).has(digit) &&
          [...colorA].some((c) => cellsAreVisible(pos, c)) &&
          [...colorB].some((c) => cellsAreVisible(pos, c))
        ) {
          affectedCells.push(pos);
        }
      }
      if (affectedCells.length === 0) continue;

      const sortedChain = [...chain].sort(byNumber);
      const dedupKey = `SC_d${digit}_` + sortedChain.map((c) => `r${rowOf(c)}c${colOf(c)}`).join('_');
      if (context.presentedKeys.has(dedupKey)) continue;

      return buildSimpleColoringHint(context, {
        digit,
        colorA,
        colorB,
        affectedCells,
        dedupKey,
      });
    }
  }
  return null;
}

/**
 * 3-step choreography: wash the chain cells; split them into the blue
 * (color A) and green (color B) classes; orange eliminations.
 */
function buildSimpleColoringHint(context, { digit, colorA, colorB, affectedCells, dedupKey }) {
  const chainWash = new Set([...colorA, ...colorB]);
  const digitToken = hintToken(slotDigit, `${digit}`, HintTokenRole.digit);

  return new SmartHint({
    technique: HintTechnique.simpleColoring,
    dedupKey,
    sourceUnit: null,
    showsCandidateOverlay: true,
    // Flutter-era addition, no legacy quirk to preserve → collapsing
    // cells fill (same choice as Skyscraper / 2-String Kite).
    apply: fillingEliminationApply(context, { affectedCells, digit }),
    steps: [
      hintStep({
        templateId: simpleColoringStep0,
        tokens: [digitToken],
        unitHighlightCells: chainWash,
      }),
      hintStep({
        templateId: simpleColoringStep1,
        tokens: [digitToken],
        unitHighlightCells: chainWash,
        causeCells: colorA,
        targetCells: colorB,
      }),
      hintStep({
        templateId: simpleColoringStep2,
        tokens: [digitToken],
        unitHighlightCells: chainWash,
        causeCells: colorA,
        targetCells: colorB,
        affectedCells: new Set(affectedCells),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}
