// Port of the Flutter app's test/game/hints/singles_test.dart — same
// fixtures, same cases, same expectations — for the web port of the
// singles finders (play/sudoku/js/engine/hints/singles.js).
//
// The app's SmartHintEngine.findHint dispatcher is not ported to
// hints/engine.js (the web build uses searchHint), so the dispatcher
// tests run through findHint below: a line-for-line copy of the Dart
// SmartHintEngine.findHint, kept in this file only.
// Run: node --test _tools/tests/sudoku-hints-singles.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Board, blockOf, cellAt, rowPeers, colPeers, blockPeers } from '../../play/sudoku/js/engine/board.js';
import { Game, Placement } from '../../play/sudoku/js/engine/game.js';
import { HintContext, BoardCandidates, hintAlreadyDiscovered } from '../../play/sudoku/js/engine/hints/engine.js';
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
  byNumber,
} from '../../play/sudoku/js/engine/hints/model.js';
import {
  findHiddenSingle,
  findLastRemainingCellInUnit,
  findHiddenSingleInLine,
} from '../../play/sudoku/js/engine/hints/singles.js';

const P = (r, c) => cellAt(r, c);

// Well-known valid solution (same grid as engine_test.dart).
const kSolution =
  '534678912' +
  '672195348' +
  '198342567' +
  '859761423' +
  '426853791' +
  '713924856' +
  '961537284' +
  '287419635' +
  '345286179';

/// Fixture A: only (4,4)=5 empty — a naked single, so BOTH singles
/// techniques find it (hidden single must win in the dispatcher).
const kFixtureA = new Set([40]);

/// Fixture B: neither singles technique fires (every empty cell has
/// 2+ candidates and no unit has a block-validated unique spot).
const kFixtureB = new Set([
  1, 3, 4, 7, 8, 10, 12, 14, 15, 16, 18, 20, 21, 22, 23, 24, 25, 26, //
  27, 31, 32, 33, 34, 36, 37, 41, 46, 47, 50, 51, 52, 56, 57, 58, 60, //
  61, 62, 63, 65, 66, 71, 73, 74, 75, 77, 78, 79,
]);

/// Fixture C: no naked single anywhere (Hidden Single returns null),
/// but 7 has exactly one possible cell in block 0 — (1,1), which has
/// candidates {4,7} — so Last Remaining Cell fires.
const kFixtureC = new Set([
  2, 8, 10, 13, 16, 22, 24, 25, 28, 30, 33, 36, 37, 46, 47, 50, 51, //
  54, 55, 57, 62, 66, 71, 73, 76, 77, 78,
]);

/// Fixture D: no naked single, and NO valid Last Remaining Cell — even
/// though digit 4 is the ONLY column-7 cell that can hold it, at (1,7).
/// That candidate is REJECTED because block 2 has a SECOND 4-cell at
/// (1,8), so (1,7) is not block-unique.
const kFixtureLrcBlockInvalid = new Set([
  3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 19, 20, 21, 23, 24, 25, //
  26, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38, 40, 41, 42, 45, 46, 49, 52, //
  53, 54, 58, 60, 62, 63, 65, 67, 68, 69, 71, 72, 73, 74, 75, 77, 78, 80,
]);

/// Fixture E: a Hidden Single at (0,6)=9, found in block 2, whose 8
/// constraining digits are supplied by the block ({2,4,8}), the rest of
/// row 0 ({5,3,6}) AND column 6 ({7,1}).
const kFixtureHiddenSingleRowCol = new Set([
  4, 6, 7, 15, 21, 22, 23, 24, 25, 26, 28, 30, 32, 41, 50, 67, 74, 79, //
]);

function gameWithEmpties(emptyIndices) {
  let buffer = '';
  for (let i = 0; i < 81; i++) {
    buffer += emptyIndices.has(i) ? '.' : kSolution[i];
  }
  return new Game(Board.fromStrings(buffer, kSolution), { difficulty: 'Beginner', allowedMistakes: 3 });
}

const contextFor = (game, { presented = new Set() } = {}) =>
  new HintContext({
    game,
    candidates: BoardCandidates,
    presentedKeys: presented,
  });

/**
 * Line-for-line copy of the app's SmartHintEngine.findHint (hint_engine.dart),
 * which hints/engine.js does not port.
 */
function findHint({ game, candidates, presentedKeys, finders, userNotes = new Map() }) {
  const workingKeys = new Set(presentedKeys);
  const context = new HintContext({
    game,
    candidates,
    presentedKeys: workingKeys,
  });

  let firstDiscovered = null;
  for (const finder of finders) {
    for (;;) {
      const hint = finder(context);
      if (hint == null) break; // finder exhausted — next technique
      if (workingKeys.has(hint.dedupKey)) break; // safety net
      if (userNotes.size > 0 && hintAlreadyDiscovered(hint, userNotes)) {
        firstDiscovered ??= hint;
        workingKeys.add(hint.dedupKey); // temp mute, retry this finder
        continue;
      }
      return hint;
    }
  }
  return firstDiscovered;
}

/** Dart unorderedEquals: same elements, any order. */
const unorderedEquals = (actual, expected, msg) =>
  assert.deepEqual([...actual].sort(byNumber), [...expected].sort(byNumber), msg);

/** Dart `contains(HintFill(cell, digit))` on a fills list. */
const containsFill = (fills, cell, digit) =>
  assert.ok(
    fills.some((f) => f.cell === cell && f.digit === digit),
    `fills ${JSON.stringify(fills)} should contain ${cell}=${digit}`,
  );

describe('HintTechnique legacy constants', () => {
  test('typeKeys are verbatim, incl. the load-bearing typo', () => {
    assert.equal(HintTechnique.hiddenSingle.typeKey, 'LastPossibleNumner');
    assert.equal(HintTechnique.lastRemainingCell.typeKey, 'LastRemainingCell');
    // Flutter-era addition — new key, no legacy counterpart.
    assert.equal(HintTechnique.hiddenSingleLine.typeKey, 'HiddenSingleLine');
    assert.equal(HintTechnique.nakedPairs.typeKey, 'NakedPairs');
    assert.equal(HintTechnique.nakedTriples.typeKey, 'NakedTriples');
    assert.equal(HintTechnique.nakedQuads.typeKey, 'NakedQuads');
    assert.equal(HintTechnique.hiddenPairs.typeKey, 'HiddenPairs');
    assert.equal(HintTechnique.hiddenTriples.typeKey, 'HiddenTriples');
    assert.equal(HintTechnique.hiddenQuads.typeKey, 'HiddenQuads');
    assert.equal(HintTechnique.pointingPairs.typeKey, 'PointingPairs');
    assert.equal(HintTechnique.pointingTriples.typeKey, 'PointingTriples');
    assert.equal(HintTechnique.boxLineReduction.typeKey, 'BoxLineReduction');
    assert.equal(HintTechnique.xWing.typeKey, 'XWing');
    assert.equal(HintTechnique.swordfish.typeKey, 'Swordfish');
    assert.equal(HintTechnique.xyWing.typeKey, 'XYWing');
    assert.equal(HintTechnique.xyzWing.typeKey, 'XYZWing');
    assert.equal(HintTechnique.wWing.typeKey, 'WWing');
  });

  test('presented-set keys: null for singles, legacy names otherwise', () => {
    assert.equal(HintTechnique.hiddenSingle.presentedSetKey, null);
    assert.equal(HintTechnique.lastRemainingCell.presentedSetKey, null);
    assert.equal(HintTechnique.hiddenSingleLine.presentedSetKey, null);
    assert.equal(HintTechnique.nakedPairs.presentedSetKey, 'presentedNakedPairsHints');
    assert.equal(HintTechnique.pointingTriples.presentedSetKey, 'presentedPointingTriplesHints');
    assert.equal(HintTechnique.boxLineReduction.presentedSetKey, 'presentedBoxLineReductionHints');
    assert.equal(HintTechnique.wWing.presentedSetKey, 'presentedWWingHints');
    // The web model has no Killer techniques yet (they come with Killer
    // mode); their names stay in the skip list as in the app's test.
    const noDedupSet = new Set([
      'hiddenSingle',
      'lastRemainingCell',
      'hiddenSingleLine',
      // Killer's placing singles carry no dedup set either.
      'killerOnlyNote',
      'killerOnlyPlace',
      'killerCageLastCell',
      // 2026-12: the notes-aware fills.
      'nakedSingle',
      'bugPlusOne',
    ]);
    for (const technique of Object.values(HintTechnique)) {
      if (noDedupSet.has(technique.name)) {
        assert.equal(technique.presentedSetKey, null, technique.name);
        continue;
      }
      assert.ok(technique.presentedSetKey.startsWith('presented'), technique.name);
      assert.ok(technique.presentedSetKey.endsWith('Hints'), technique.name);
    }
  });
});

describe('findHiddenSingle', () => {
  test('block scan finds it first, with the 3-step teaching choreography', () => {
    const game = gameWithEmpties(kFixtureA);
    const hint = findHiddenSingle(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.hiddenSingle);
    assert.equal(hint.dedupKey, 'hidden_single_block_4_5_4_4');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 4));
    assert.equal(hint.showsCandidateOverlay, false);
    assert.equal(hint.apply.primaryCell, P(4, 4));
    containsFill(hint.apply.fills, P(4, 4), 5);
    assert.equal(hint.apply.eliminations.size, 0);
    // 3 teaching steps (rule → evidence → conclusion).
    assert.equal(hint.stepCount, 3);

    // Step 0 — rule: wash row+col+block, blue target.
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_hidden_single_step0');
    assert.deepEqual(step0.tokens, []);
    assert.deepEqual(step0.causeCells, new Set([P(4, 4)]));
    assert.equal(step0.targetCells.size, 0);
    assert.equal(step0.affectedCells.size, 0);
    assert.equal(step0.outlinedUnit, null);
    unorderedEquals(
      step0.unitHighlightCells,
      new Set([...rowPeers(P(4, 4)), ...colPeers(P(4, 4)), ...blockPeers(P(4, 4))]),
    );

    // Step 1 — evidence: 8 orange constraint cells (here: the 8 filled
    // block peers, one per distinct digit). Static copy → no tokens.
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_hidden_single_step1');
    assert.deepEqual(step1.tokens, []);
    assert.deepEqual(step1.causeCells, new Set([P(4, 4)]));
    unorderedEquals(
      step1.affectedCells,
      blockPeers(P(4, 4)).filter((cell) => cell !== P(4, 4)),
    );
    assert.deepEqual(step1.unitHighlightCells, step0.unitHighlightCells);

    // Step 2 — conclusion: same board state, the digit named.
    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_hidden_single_step2');
    assert.deepEqual(step2.tokens, [hintToken('correctNumber', '5', HintTokenRole.cause)]);
    assert.deepEqual(step2.causeCells, step1.causeCells);
    assert.deepEqual(step2.affectedCells, step1.affectedCells);
    assert.deepEqual(step2.unitHighlightCells, step1.unitHighlightCells);
  });

  test('cells holding a WRONG entry count as empty (filledDict port)', () => {
    const game = gameWithEmpties(kFixtureA);
    const wrong = game.place(P(4, 4), 1);
    assert.equal(wrong.status, Placement.wrong);

    const hint = findHiddenSingle(contextFor(game));
    assert.ok(hint);
    assert.equal(hint.dedupKey, 'hidden_single_block_4_5_4_4');
  });

  test('returns null when no cell has 8 constraining digits', () => {
    assert.equal(findHiddenSingle(contextFor(gameWithEmpties(kFixtureB))), null);
    assert.equal(findHiddenSingle(contextFor(gameWithEmpties(kFixtureC))), null);
  });

  test('8 constraints spanning block + row + column, first-occurrence per digit, capped at 8 (audit blind-spot)', () => {
    const game = gameWithEmpties(kFixtureHiddenSingleRowCol);
    const hint = findHiddenSingle(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.hiddenSingle);
    assert.equal(hint.dedupKey, 'hidden_single_block_2_9_0_6');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 2));
    assert.equal(hint.apply.primaryCell, P(0, 6));
    containsFill(hint.apply.fills, P(0, 6), 9);

    // Step 1's orange constraint cells are the FIRST placed occurrence
    // of each of the 8 non-target digits, scanning block (row-major) →
    // row (cols outside the block) → column (rows outside the block).
    // Later duplicates — e.g. (0,2)=4 and (3,6)=4 after the block's
    // (1,7)=4 — are skipped, and the scan stops at 8.
    assert.deepEqual(
      hint.steps[1].affectedCells,
      new Set([
        P(0, 8), // block: digit 2
        P(1, 7), // block: digit 4
        P(1, 8), // block: digit 8
        P(0, 0), // row:   digit 5
        P(0, 1), // row:   digit 3
        P(0, 3), // row:   digit 6
        P(4, 6), // column: digit 7
        P(8, 6), // column: digit 1
      ]),
    );
    assert.equal(hint.steps[1].affectedCells.size, 8);
  });

  test('dedup skips presented findings and keeps scanning', () => {
    const game = gameWithEmpties(kFixtureA);

    const afterBlock = findHiddenSingle(contextFor(game, { presented: new Set(['hidden_single_block_4_5_4_4']) }));
    assert.ok(afterBlock);
    assert.equal(afterBlock.dedupKey, 'hidden_single_row_4_5_4_4');
    assert.deepEqual(afterBlock.sourceUnit, unitRef(UnitType.row, 4));

    const afterRow = findHiddenSingle(
      contextFor(game, {
        presented: new Set(['hidden_single_block_4_5_4_4', 'hidden_single_row_4_5_4_4']),
      }),
    );
    assert.ok(afterRow);
    assert.equal(afterRow.dedupKey, 'hidden_single_column_4_5_4_4');

    assert.equal(
      findHiddenSingle(
        contextFor(game, {
          presented: new Set([
            'hidden_single_block_4_5_4_4',
            'hidden_single_row_4_5_4_4',
            'hidden_single_column_4_5_4_4',
          ]),
        }),
      ),
      null,
    );
  });
});

describe('findLastRemainingCellInUnit', () => {
  test('block scan finds it first, with the 3-step choreography', () => {
    const game = gameWithEmpties(kFixtureA);
    const hint = findLastRemainingCellInUnit(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.lastRemainingCell);
    assert.equal(hint.dedupKey, 'last_remaining_cell_block_4_5_4_4');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 4));
    assert.equal(hint.apply.primaryCell, P(4, 4));
    containsFill(hint.apply.fills, P(4, 4), 5);
    assert.equal(hint.stepCount, 3);

    // The four placed 5s that constrain block 4: rows 3/5 of the band
    // and columns 3/5 of the stack.
    const expectedCauses = new Set([
      P(3, 1), P(5, 7), // 5s in the block's rows
      P(6, 3), P(1, 5), // 5s in the block's cols
    ]);
    const expectedWash = new Set([
      ...rowPeers(P(3, 0)),
      ...rowPeers(P(5, 0)),
      ...colPeers(P(0, 3)),
      ...colPeers(P(0, 5)),
    ]);

    // Step 0 — highlightNumberAndConstraints.
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_last_remaining_step0');
    assert.deepEqual(step0.tokens, [hintToken('correctNumber', '5', HintTokenRole.digit)]);
    unorderedEquals(step0.causeCells, expectedCauses);
    assert.deepEqual(step0.targetCells, new Set([P(4, 4)]));
    unorderedEquals(step0.unitHighlightCells, expectedWash);
    assert.equal(step0.outlinedUnit, null);

    // Step 1 — highlightTargetBlockAndEmptyCell: blue BlockRing around
    // the CELL's block (cumulative over step 0).
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_last_remaining_step1');
    assert.deepEqual(step1.tokens, [
      hintToken('unitName', 'block', HintTokenRole.cause),
      hintToken('correctNumber', '5', HintTokenRole.digit),
    ]);
    assert.deepEqual(step1.outlinedUnit, unitRef(UnitType.block, 4));
    unorderedEquals(step1.causeCells, expectedCauses);
    assert.deepEqual(step1.targetCells, new Set([P(4, 4)]));

    // Step 2 — conclusion (names the unit + digit); visual state stays
    // cumulative.
    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_last_remaining_step2');
    assert.deepEqual(step2.tokens, [
      hintToken('unitName', 'block', HintTokenRole.cause),
      hintToken('correctNumber', '5', HintTokenRole.digit),
    ]);
    assert.deepEqual(step2.targetCells, new Set([P(4, 4)]));
    assert.deepEqual(step2.outlinedUnit, unitRef(UnitType.block, 4));
  });

  test('fires on a true LRC that is NOT a naked single (fixture C)', () => {
    const game = gameWithEmpties(kFixtureC);
    const context = contextFor(game);

    assert.equal(findHiddenSingle(context), null);

    const hint = findLastRemainingCellInUnit(context);
    assert.ok(hint);
    assert.equal(hint.dedupKey, 'last_remaining_cell_block_0_7_1_1');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 0));
    assert.equal(hint.apply.primaryCell, P(1, 1));
    containsFill(hint.apply.fills, P(1, 1), 7);

    // The target cell genuinely has 2 candidates — proves the
    // hidden-single 8-constraints gate rejected it.
    assert.deepEqual(context.candidatesFor(P(1, 1)), new Set([4, 7]));

    // 7 is genuinely unique in block 0: the only other empty block cell
    // (0,2) is blocked by the 7 at (0,4).
    assert.equal(context.canPlace(7, P(0, 2)), false);
  });

  test('returns null when no unit pins a number (fixture B)', () => {
    assert.equal(findLastRemainingCellInUnit(contextFor(gameWithEmpties(kFixtureB))), null);
  });

  test('a column-unique candidate that FAILS block-validation is rejected (block-validation-only quirk)', () => {
    const game = gameWithEmpties(kFixtureLrcBlockInvalid);
    const context = contextFor(game);

    // Pure LRC scenario — no naked single anywhere.
    assert.equal(findHiddenSingle(context), null);

    // Digit 4 is column-7-unique: (1,7) is the ONLY column-7 cell that
    // can take it.
    const col7FourCells = [];
    for (let row = 0; row < 9; row++) {
      if (context.isUnfilled(P(row, 7)) && context.canPlace(4, P(row, 7))) col7FourCells.push(P(row, 7));
    }
    assert.deepEqual(col7FourCells, [P(1, 7)]);

    // …but (1,7) is NOT block-unique for 4 — (1,8) shares its block and
    // can also take 4.
    assert.equal(context.canPlace(4, P(1, 8)), true);
    assert.equal(blockOf(P(1, 7)), blockOf(P(1, 8)));

    // A non-block-validating engine would surface (1,7)=4; the legacy
    // block validation rejects it, and no other unit pins a block-valid
    // number, so the finder returns null.
    assert.equal(findLastRemainingCellInUnit(context), null);
  });

  test('dedup skips presented findings and keeps scanning (row and column variants stay block-validated)', () => {
    const game = gameWithEmpties(kFixtureA);

    const afterBlock = findLastRemainingCellInUnit(
      contextFor(game, { presented: new Set(['last_remaining_cell_block_4_5_4_4']) }),
    );
    assert.ok(afterBlock);
    assert.equal(afterBlock.dedupKey, 'last_remaining_cell_row_4_5_4_4');
    assert.deepEqual(afterBlock.sourceUnit, unitRef(UnitType.row, 4));
    // The row variant's step-1 message names the ROW, but the ring still
    // outlines the cell's block (legacy quirk).
    assert.deepEqual(afterBlock.steps[1].tokens[0], hintToken('unitName', 'row', HintTokenRole.cause));
    assert.deepEqual(afterBlock.steps[1].outlinedUnit, unitRef(UnitType.block, 4));

    const afterRow = findLastRemainingCellInUnit(
      contextFor(game, {
        presented: new Set(['last_remaining_cell_block_4_5_4_4', 'last_remaining_cell_row_4_5_4_4']),
      }),
    );
    assert.ok(afterRow);
    assert.equal(afterRow.dedupKey, 'last_remaining_cell_column_4_5_4_4');

    assert.equal(
      findLastRemainingCellInUnit(
        contextFor(game, {
          presented: new Set([
            'last_remaining_cell_block_4_5_4_4',
            'last_remaining_cell_row_4_5_4_4',
            'last_remaining_cell_column_4_5_4_4',
          ]),
        }),
      ),
      null,
    );
  });
});

describe('findHiddenSingleInLine (Flutter-era row/column single)', () => {
  test('finds the column single the legacy block validation rejects (fixture D)', () => {
    const game = gameWithEmpties(kFixtureLrcBlockInvalid);
    const context = contextFor(game);

    // The legacy finders both miss it (pinned above).
    assert.equal(findHiddenSingle(context), null);
    assert.equal(findLastRemainingCellInUnit(context), null);

    const hint = findHiddenSingleInLine(context);
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.hiddenSingleLine);
    assert.equal(hint.dedupKey, 'hidden_single_line_column_7_4_1_7');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.column, 7));
    assert.equal(hint.stepCount, 3);
    assert.equal(hint.showsCandidateOverlay, false);
    assert.deepEqual(hint.apply.fills, [hintFill(P(1, 7), 4)]);
    assert.equal(hint.apply.eliminations.size, 0);

    // Choreography: whole column washed, target green, line outlined,
    // every blue cell a placed 4 blocking another empty column cell.
    for (const step of hint.steps) {
      unorderedEquals(step.unitHighlightCells, colPeers(P(0, 7)));
      assert.deepEqual(step.targetCells, new Set([P(1, 7)]));
      assert.ok(step.causeCells.size > 0);
      for (const cause of step.causeCells) {
        assert.equal(game.filled.get(cause), 4);
      }
    }
    assert.equal(hint.steps[0].outlinedUnit, null);
    assert.deepEqual(hint.steps[1].outlinedUnit, unitRef(UnitType.column, 7));
    assert.deepEqual(hint.steps[2].outlinedUnit, unitRef(UnitType.column, 7));
    assert.equal(hint.steps[0].templateId, 'hint_hidden_single_line_step0');
    assert.equal(hint.steps[1].templateId, 'hint_hidden_single_line_step1');
    assert.equal(hint.steps[2].templateId, 'hint_hidden_single_line_step2');
  });

  test('dedup suppresses the only finding', () => {
    const game = gameWithEmpties(kFixtureLrcBlockInvalid);
    assert.equal(
      findHiddenSingleInLine(contextFor(game, { presented: new Set(['hidden_single_line_column_7_4_1_7']) })),
      null,
    );
  });

  test('engine: runs AFTER the legacy singles (fixture A stays a hidden-single finding) and rescues fixture D', () => {
    const finders = [findHiddenSingle, findLastRemainingCellInUnit, findHiddenSingleInLine];

    // Fixture A: the naked single is claimed by the legacy hidden single
    // first — the line finder never gets to relabel it.
    const a = findHint({
      game: gameWithEmpties(kFixtureA),
      candidates: BoardCandidates,
      presentedKeys: new Set(),
      finders,
    });
    assert.ok(a);
    assert.equal(a.technique, HintTechnique.hiddenSingle);

    // Fixture D: both legacy singles miss; the line single rescues what
    // used to be "No smart hints available".
    const d = findHint({
      game: gameWithEmpties(kFixtureLrcBlockInvalid),
      candidates: BoardCandidates,
      presentedKeys: new Set(),
      finders,
    });
    assert.ok(d);
    assert.equal(d.technique, HintTechnique.hiddenSingleLine);
    assert.equal(d.dedupKey, 'hidden_single_line_column_7_4_1_7');
  });
});

describe('SmartHintEngine', () => {
  const finders = [findHiddenSingle, findLastRemainingCellInUnit];

  test('dispatcher order: hidden single wins when both singles apply', () => {
    const hint = findHint({
      game: gameWithEmpties(kFixtureA),
      candidates: BoardCandidates,
      presentedKeys: new Set(),
      finders,
    });
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.hiddenSingle);
    assert.equal(hint.dedupKey, 'hidden_single_block_4_5_4_4');
  });

  test('falls through to the next finder when one is exhausted', () => {
    const hint = findHint({
      game: gameWithEmpties(kFixtureA),
      candidates: BoardCandidates,
      presentedKeys: new Set([
        'hidden_single_block_4_5_4_4',
        'hidden_single_row_4_5_4_4',
        'hidden_single_column_4_5_4_4',
      ]),
      finders,
    });
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.lastRemainingCell);
    assert.equal(hint.dedupKey, 'last_remaining_cell_block_4_5_4_4');
  });

  test('returns null when no technique applies', () => {
    assert.equal(
      findHint({
        game: gameWithEmpties(kFixtureB),
        candidates: BoardCandidates,
        presentedKeys: new Set(),
        finders,
      }),
      null,
    );
  });

  test('returns null when every finding was already presented', () => {
    assert.equal(
      findHint({
        game: gameWithEmpties(kFixtureA),
        candidates: BoardCandidates,
        presentedKeys: new Set([
          'hidden_single_block_4_5_4_4',
          'hidden_single_row_4_5_4_4',
          'hidden_single_column_4_5_4_4',
          'last_remaining_cell_block_4_5_4_4',
          'last_remaining_cell_row_4_5_4_4',
          'last_remaining_cell_column_4_5_4_4',
        ]),
        finders,
      }),
      null,
    );
  });

  test('safety net: a presented result from a finder is skipped and the next finder is tried', () => {
    const stub = (key) =>
      new SmartHint({
        technique: HintTechnique.hiddenSingle,
        dedupKey: key,
        steps: [hintStep({ templateId: 'hint_hidden_single_step0' })],
        apply: new HintApply({
          primaryCell: P(0, 0),
          fills: [hintFill(P(0, 0), 1)],
        }),
      });
    const hint = findHint({
      game: gameWithEmpties(kFixtureA),
      candidates: BoardCandidates,
      presentedKeys: new Set(['rogue_key']),
      finders: [(context) => stub('rogue_key'), (context) => stub('fresh_key')],
    });
    assert.ok(hint);
    assert.equal(hint.dedupKey, 'fresh_key');
  });

  test(
    'legacyPriority matches the Swift dispatcher table',
    { skip: 'SmartHintEngine.legacyPriority is not ported: hints/engine.js has no legacy dispatcher' },
    () => {},
  );
});
