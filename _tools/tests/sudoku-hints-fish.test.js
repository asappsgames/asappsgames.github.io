// Port of the Flutter app's test/game/hints/fish_wing_test.dart — the
// tests for the finders in hints/fish.js (Pointing Pairs/Triples, Box Line
// Reduction, X-Wing, Swordfish, Skyscraper, 2-String Kite). Same fixtures,
// same test names, same expectations. The XY-Wing / XYZ-Wing / W-Wing /
// Simple Coloring tests (and their stub-candidates fixtures) are ported
// with wings.js.
// Run: node --test _tools/tests/sudoku-hints-fish.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Board, cellAt, rowPeers, colPeers, blockPeers } from '../../play/sudoku/js/engine/board.js';
import { Game } from '../../play/sudoku/js/engine/game.js';
import { HintContext, BoardCandidates } from '../../play/sudoku/js/engine/hints/engine.js';
import { HintTechnique, HintTokenRole, UnitType, hintFill, hintToken, unitRef } from '../../play/sudoku/js/engine/hints/model.js';
import {
  findPointingPairsTriples,
  findBoxLineReduction,
  findXWing,
  findSkyscraper,
  findTwoStringKite,
  findSwordfish,
} from '../../play/sudoku/js/engine/hints/fish.js';

// Well-known valid solution (same grid as singles_test.dart).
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

/**
 * Only (4,4)=5 empty: every unit has at most one candidate position per
 * digit — none of the techniques can fire.
 */
const kFixtureNone = new Set([40]);

/**
 * Pointing PAIR: 7 confined to (1,0),(1,1) in block 0 (row 1).
 * Candidates: (1,0)={6,7}, (1,1)={7}, (1,6)={3,7}, others={7}.
 */
const kFixturePointingPair = new Set([9, 10, 15, 26, 42, 45]);

/**
 * Pointing TRIPLE: adds (1,2) (+ (7,2) to unblock col 2 for 7), so 7 is
 * confined to all of (1,0),(1,1),(1,2) — no pair exists anywhere, the
 * triple pass fires. (1,2)={2,7}.
 */
const kFixturePointingTriple = new Set([9, 10, 11, 15, 26, 42, 45, 65]);

/**
 * X-Wing on digit 9, rows 1 & 4, columns 4 & 7; (5,7) is the affected cell.
 * Candidates: (1,4)={9}, (1,7)={4,9}, (4,4)={5,9}, (4,7)={5,9},
 * (0,6)={9}, (5,3)={9}, (5,7)={5,9}.
 */
const kFixtureXWing = new Set([6, 13, 16, 40, 43, 48, 52]);

/**
 * Swordfish on digit 9, rows 1/4/5, columns 3/4/7: the X-Wing fixture plus
 * (0,3) (candidates {6,9}), which becomes the affected cell in column 3.
 */
const kFixtureSwordfish = new Set([3, 6, 13, 16, 40, 43, 48, 52]);

// ─── Board fixtures found by emptying the shared solved grid so the
//     target pattern is the FIRST finding of its finder's scan order. ──

/**
 * TRUE line→block box-line reduction: within ROW 2, digit 3's only
 * candidates are (2,3),(2,4) — both in block 1 — so 3 is eliminated from
 * block 1 off the row: (1,4)={3,9}→fill 9. A SECOND reduction (ROW 7,
 * block 8, digit 3) trails it for the dedup fall-through.
 */
const kFixtureBoxLineRow = new Set([0, 5, 13, 15, 17, 21, 22, 29, 34, 38, 51, 58, 60, 64, 68, 69, 70]);

/**
 * Both a pointing pair (block 3, digit 1, column 1) AND a box-line
 * reduction (row 5, block 4, digit 2) exist — the dispatcher must return
 * the higher-priority pointing pair first, then the BLR once the pointing
 * key is presented.
 */
const kFixturePointingAndBlr = new Set([
  2, 6, 10, 15, 18, 19, 24, 28, 30, 32, 34, 46, 48, 49, 53, 61, 66, //
  68, 69, 74, 75,
]);

/**
 * Column-based X-Wing: digit 6, base columns 2/8, cover rows 4/5;
 * eliminates 6 from (4,6). No row-based X-Wing exists.
 */
const kFixtureXWingColumn = new Set([2, 5, 8, 12, 17, 26, 29, 35, 38, 40, 42, 44, 47, 53, 57, 69, 70, 72]);

/**
 * Column-based Swordfish: digit 2, base columns 0/1/2, cover rows 1/4/7;
 * (4,7)={2,9}→fill 9. No row-based Swordfish exists.
 */
const kFixtureSwordfishColumn = new Set([
  1, 5, 6, 9, 11, 17, 20, 31, 34, 37, 38, 39, 43, 48, 50, 53, 63, 64, //
  69, 73, 76, 79,
]);

/**
 * Row-based Skyscraper: digit 2, base rows 5/8, shared cover column 3 (base
 * cells (5,3)/(8,3)), roofs (5,4)/(8,5); eliminates 2 from (4,5)→fill 3.
 */
const kFixtureSkyscraperRow = new Set([
  8, 9, 14, 18, 23, 24, 29, 30, 32, 35, 37, 38, 39, 41, 47, 48, 49, 56, //
  57, 75, 77,
]);

/**
 * Column-direction pointing pair: block 3, digit 6 confined to column 2 at
 * (4,2),(5,2); eliminates 6 from (6,2)→fill 1.
 */
const kFixturePointingColumn = new Set([
  1, 5, 11, 13, 14, 19, 23, 27, 28, 29, 33, 38, 40, 43, 47, 49, 53, 55, //
  56, 59, 61, 73, 77,
]);

function gameWithEmpties(emptyIndices) {
  let puzzle = '';
  for (let i = 0; i < 81; i++) puzzle += emptyIndices.has(i) ? '.' : kSolution[i];
  return new Game(Board.fromStrings(puzzle, kSolution), { difficulty: 'Beginner', allowedMistakes: 3 });
}

const contextFor = (game, { presented = new Set() } = {}) =>
  new HintContext({ game, candidates: BoardCandidates, presentedKeys: presented });

/**
 * The app's SmartHintEngine.findHint (not ported to the web engine — the
 * app's tutorial / debug dispatcher), with no user notes: the first
 * non-null, non-presented finding of `finders`, tried in order.
 */
function engineFindHint({ game, candidates, presentedKeys, finders }) {
  const workingKeys = new Set(presentedKeys);
  const context = new HintContext({ game, candidates, presentedKeys: workingKeys });
  for (const finder of finders) {
    const hint = finder(context);
    if (hint == null) continue;
    if (workingKeys.has(hint.dedupKey)) continue;
    return hint;
  }
  return null;
}

// ─── Assertion helpers (Dart matcher equivalents) ──────────────────

const P = (r, c) => cellAt(r, c);
const sorted = (xs) => [...xs].sort((a, b) => a - b);
/** expect(set, {…}) / unorderedEquals — same members, any order. */
const eqSet = (actual, expected, msg) => assert.deepEqual(sorted(actual), sorted(expected), msg);
/** expect(map, {cell: {digits}}) — Map<cell, Set<digit>> equality. */
const eqCellMap = (actual, expected) =>
  assert.deepEqual(
    [...actual].map(([k, v]) => [k, sorted(v)]).sort((a, b) => a[0] - b[0]),
    expected.map(([k, v]) => [k, sorted(v)]).sort((a, b) => a[0] - b[0]),
  );
/** expect(fills, contains(HintFill(cell, digit))). */
const containsFill = (fills, cell, digit) =>
  assert.ok(
    fills.some((f) => f.cell === cell && f.digit === digit),
    `fills ${JSON.stringify(fills)} lack (${cell}, ${digit})`,
  );
const T = hintToken;
const R = HintTokenRole;

describe('findPointingPairsTriples', () => {
  test('pair: block 0, digit 7, row direction, 3-step choreography', () => {
    const game = gameWithEmpties(kFixturePointingPair);
    const hint = findPointingPairsTriples(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.pointingPairs);
    assert.equal(hint.dedupKey, 'hint_pointing_pair_1_0_1_1_7');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 0));
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // Apply: (1,6) loses 7 and reduces to {3} → fill.
    assert.equal(hint.apply.primaryCell, P(1, 6));
    containsFill(hint.apply.fills, P(1, 6), 3);
    eqCellMap(hint.apply.eliminations, [[P(1, 6), [7]]]);

    const blockWash = new Set(blockPeers(P(0, 0)));
    const pairCells = [P(1, 0), P(1, 1)];

    // Step 0 — block wash only.
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_pointing_pairs_step0');
    assert.deepEqual(step0.tokens, [T('digit', '7', R.digit)]);
    eqSet(step0.unitHighlightCells, blockWash);
    assert.equal(step0.causeCells.size, 0);
    assert.equal(step0.showEliminatedNotesRemoved, false);

    // Step 1 — adds the blue pointing cells (additive).
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_pointing_pairs_step1');
    assert.deepEqual(step1.tokens, [T('digit', '7', R.digit), T('direction', 'row', R.cause)]);
    eqSet(step1.unitHighlightCells, blockWash);
    eqSet(step1.causeCells, pairCells);

    // Step 2 — adds the row wash + orange affected cells.
    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_pointing_pairs_step2');
    eqSet(step2.unitHighlightCells, new Set([...blockWash, ...rowPeers(P(1, 0))]));
    eqSet(step2.causeCells, pairCells);
    eqSet(step2.affectedCells, [P(1, 6)]);
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test('triple: fires only when no pair exists, emits PointingTriples', () => {
    const game = gameWithEmpties(kFixturePointingTriple);
    const hint = findPointingPairsTriples(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.pointingTriples);
    assert.equal(hint.dedupKey, 'hint_pointing_triple_1_0_1_1_1_2_7');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 0));
    assert.equal(hint.steps[0].templateId, 'hint_pointing_triples_step0');
    eqSet(hint.steps[1].causeCells, [P(1, 0), P(1, 1), P(1, 2)]);
    eqSet(hint.steps[2].affectedCells, [P(1, 6)]);
    assert.equal(hint.apply.primaryCell, P(1, 6));
    containsFill(hint.apply.fills, P(1, 6), 3);
  });

  test('presented pair key suppresses the finding (no other pattern)', () => {
    const game = gameWithEmpties(kFixturePointingPair);
    const hint = findPointingPairsTriples(contextFor(game, { presented: new Set(['hint_pointing_pair_1_0_1_1_7']) }));
    assert.equal(hint, null);
  });

  test('column direction: block 3, digit 6 confined to column 2 ' + '(exercises _pointingAffectedCellsInColumn)', () => {
    const game = gameWithEmpties(kFixturePointingColumn);
    const hint = findPointingPairsTriples(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.pointingPairs);
    assert.equal(hint.dedupKey, 'hint_pointing_pair_4_2_5_2_6');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 3));

    const pairCells = [P(4, 2), P(5, 2)];
    // The direction token now reads "column".
    assert.deepEqual(hint.steps[1].tokens, [T('digit', '6', R.digit), T('direction', 'column', R.cause)]);
    eqSet(hint.steps[1].causeCells, pairCells);

    // Step 2 washes the block + the pointing COLUMN.
    eqSet(hint.steps[2].unitHighlightCells, new Set([...blockPeers(P(3, 0)), ...colPeers(P(0, 2))]));
    eqSet(hint.steps[2].affectedCells, [P(6, 2)]);

    // (6,2) = {1,6} loses 6 → fill 1.
    assert.equal(hint.apply.primaryCell, P(6, 2));
    containsFill(hint.apply.fills, P(6, 2), 1);
    eqCellMap(hint.apply.eliminations, [[P(6, 2), [6]]]);
  });

  test('no-find on a board without pointing patterns', () => {
    assert.equal(findPointingPairsTriples(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});

describe('findBoxLineReduction', () => {
  test('row reduction: row 2, digit 3 confined to block 1', () => {
    // TRUE line→block direction: within ROW 2, digit 3's only candidates
    // ((2,3),(2,4)) both fall inside block 1, so 3 is claimed by row 2 and
    // eliminated from block 1's other cells.
    const game = gameWithEmpties(kFixtureBoxLineRow);
    const hint = findBoxLineReduction(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.boxLineReduction);
    assert.equal(hint.dedupKey, 'BLR_r2_b01_d3');
    // sourceUnit is now the LINE (row 2), not the block.
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.row, 2));
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // (1,4) = {3,9} loses 3 → fill 9.
    assert.equal(hint.apply.primaryCell, P(1, 4));
    containsFill(hint.apply.fills, P(1, 4), 9);
    eqCellMap(hint.apply.eliminations, [[P(1, 4), [3]]]);

    const blockWash = new Set(blockPeers(P(0, 3)));
    const lineWash = new Set(rowPeers(P(2, 0)));
    const lineCells = [P(2, 3), P(2, 4)];

    // Step 0 — washes the LINE (the premise unit) only.
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_box_line_reduction_step0');
    assert.deepEqual(step0.tokens, [T('type', 'row', R.cause)]);
    eqSet(step0.unitHighlightCells, lineWash);
    assert.equal(step0.causeCells.size, 0);

    // Step 1 — washes line + block, paints the claiming line∩block
    // candidate cells blue.
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_box_line_reduction_step1');
    assert.deepEqual(step1.tokens, [T('digit', '3', R.digit), T('type', 'row', R.cause)]);
    eqSet(step1.unitHighlightCells, new Set([...blockWash, ...lineWash]));
    eqSet(step1.causeCells, lineCells);

    // Step 2 — adds the orange block cells losing the digit.
    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_box_line_reduction_step2');
    assert.deepEqual(step2.tokens, [T('digit', '3', R.digit), T('type', 'row', R.plain)]);
    eqSet(step2.causeCells, lineCells);
    eqSet(step2.affectedCells, [P(1, 4)]);
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test('dedup falls through to the next reduction — row 7, block 8, ' + 'digit 3', () => {
    const game = gameWithEmpties(kFixtureBoxLineRow);
    const hint = findBoxLineReduction(contextFor(game, { presented: new Set(['BLR_r2_b01_d3']) }));
    assert.ok(hint);

    // Within ROW 7, digit 3 is confined to block 8 at (7,6),(7,7); (6,6) is
    // the block cell off the row that loses 3 → fill 2.
    assert.equal(hint.dedupKey, 'BLR_r7_b22_d3');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.row, 7));
    assert.deepEqual(hint.steps[0].tokens, [T('type', 'row', R.cause)]);
    eqSet(hint.steps[1].causeCells, [P(7, 6), P(7, 7)]);
    eqSet(hint.steps[2].affectedCells, [P(6, 6)]);
    eqSet(hint.steps[1].unitHighlightCells, new Set([...blockPeers(P(6, 6)), ...rowPeers(P(7, 0))]));

    assert.equal(hint.apply.primaryCell, P(6, 6));
    containsFill(hint.apply.fills, P(6, 6), 2);
  });

  test('no-find on a board without confinements', () => {
    assert.equal(findBoxLineReduction(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});

describe('findXWing', () => {
  test('row-based X-Wing: digit 9, rows 1/4, columns 4/7', () => {
    const game = gameWithEmpties(kFixtureXWing);
    const hint = findXWing(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.xWing);
    assert.equal(hint.dedupKey, 'XW_r1_r4_c4_c7_d9');
    assert.equal(hint.sourceUnit, null);
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // Apply: (5,7) = {5,9} loses 9 → collapses to {5} → filled with 5.
    assert.equal(hint.apply.primaryCell, P(5, 7));
    assert.deepEqual(hint.apply.fills, [hintFill(P(5, 7), 5)]);
    assert.equal(hint.apply.noteRewrites.length, 0);
    eqSet(hint.apply.touchedCells, [P(5, 7)]);
    eqCellMap(hint.apply.eliminations, [[P(5, 7), [9]]]);

    const corners = [P(1, 4), P(1, 7), P(4, 4), P(4, 7)];

    // Step 0 — both base rows washed, no cells painted yet. Base token
    // PLURAL here ("two different rows" — grammar fix).
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_x_wing_step0');
    assert.deepEqual(step0.tokens, [T('baseUnit', 'rows', R.plain), T('coverUnit', 'columns', R.plain)]);
    eqSet(step0.unitHighlightCells, new Set([...rowPeers(P(1, 0)), ...rowPeers(P(4, 0))]));
    assert.equal(step0.causeCells.size, 0);

    // Step 1 — legacy re-clears: ONLY the four corners, blue.
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_x_wing_step1');
    assert.deepEqual(step1.tokens, [
      T('digit', '9', R.digit),
      T('baseUnit', 'row', R.cause),
      T('coverUnit', 'columns', R.cause),
    ]);
    assert.equal(step1.unitHighlightCells.size, 0);
    eqSet(step1.causeCells, corners);

    // Step 2 — orange affected cell, digit crossed out.
    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_x_wing_step2');
    assert.deepEqual(step2.tokens, [T('digit', '9', R.digit), T('coverUnit', 'columns', R.affected)]);
    eqSet(step2.causeCells, corners);
    eqSet(step2.affectedCells, [P(5, 7)]);
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test('presented key suppresses the only X-Wing (columns yield none)', () => {
    const game = gameWithEmpties(kFixtureXWing);
    assert.equal(findXWing(contextFor(game, { presented: new Set(['XW_r1_r4_c4_c7_d9']) })), null);
  });

  test('column-based X-Wing: digit 6, columns 2/8, rows 4/5', () => {
    const game = gameWithEmpties(kFixtureXWingColumn);
    const hint = findXWing(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.xWing);
    // Column key form: XW_c{c1}_c{c2}_r{r1}_r{r2}_d{digit}.
    assert.equal(hint.dedupKey, 'XW_c2_c8_r4_r5_d6');
    assert.equal(hint.sourceUnit, null);
    assert.equal(hint.stepCount, 3);

    // X-Wing fills a collapsing cell: (4,6) = {6,7} loses 6 → {7} → fill.
    assert.equal(hint.apply.primaryCell, P(4, 6));
    assert.deepEqual(hint.apply.fills, [hintFill(P(4, 6), 7)]);
    assert.equal(hint.apply.noteRewrites.length, 0);
    eqCellMap(hint.apply.eliminations, [[P(4, 6), [6]]]);

    // The four defining cells: base columns 2/8, cover rows 4/5.
    const cells = [P(4, 2), P(4, 8), P(5, 2), P(5, 8)];

    // Step 0 — both base COLUMNS washed, base/cover tokens plural.
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_x_wing_step0');
    assert.deepEqual(step0.tokens, [T('baseUnit', 'columns', R.plain), T('coverUnit', 'rows', R.plain)]);
    eqSet(step0.unitHighlightCells, new Set([...colPeers(P(0, 2)), ...colPeers(P(0, 8))]));

    // Step 1 — re-clears to only the four cells, base token singular.
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_x_wing_step1');
    assert.deepEqual(step1.tokens, [
      T('digit', '6', R.digit),
      T('baseUnit', 'column', R.cause),
      T('coverUnit', 'rows', R.cause),
    ]);
    assert.equal(step1.unitHighlightCells.size, 0);
    eqSet(step1.causeCells, cells);

    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_x_wing_step2');
    assert.deepEqual(step2.tokens, [T('digit', '6', R.digit), T('coverUnit', 'rows', R.affected)]);
    eqSet(step2.causeCells, cells);
    eqSet(step2.affectedCells, [P(4, 6)]);
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test('no-find on a board without X-Wings', () => {
    assert.equal(findXWing(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});

describe('findSwordfish', () => {
  test('row-based Swordfish: digit 9, rows 1/4/5, columns 3/4/7', () => {
    const game = gameWithEmpties(kFixtureSwordfish);
    const hint = findSwordfish(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.swordfish);
    assert.equal(hint.dedupKey, 'SF_r1_r4_r5_c3_c4_c7_d9');
    assert.equal(hint.sourceUnit, null);
    assert.equal(hint.stepCount, 3);

    // Apply: (0,3) = {6,9} loses 9 → fill 6.
    assert.equal(hint.apply.primaryCell, P(0, 3));
    containsFill(hint.apply.fills, P(0, 3), 6);
    eqCellMap(hint.apply.eliminations, [[P(0, 3), [9]]]);

    // Step 0 — the three base rows washed.
    eqSet(hint.steps[0].unitHighlightCells, new Set([...rowPeers(P(1, 0)), ...rowPeers(P(4, 0)), ...rowPeers(P(5, 0))]));
    assert.equal(hint.steps[0].templateId, 'hint_swordfish_step0');
    // Base token PLURAL ("three rows" — grammar fix).
    assert.deepEqual(hint.steps[0].tokens, [T('baseUnit', 'rows', R.cause), T('coverUnit', 'columns', R.plain)]);

    // Step 1 — only the intersection cells that truly hold 9
    // (actualSwordfishCells): 6 of the 9 coordinates.
    eqSet(hint.steps[1].causeCells, [P(1, 4), P(1, 7), P(4, 4), P(4, 7), P(5, 3), P(5, 7)]);
    assert.equal(hint.steps[1].unitHighlightCells.size, 0);

    // Step 2 — affected cell orange.
    eqSet(hint.steps[2].affectedCells, [P(0, 3)]);
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('presented key suppresses it; no other triple unions to 3 ' + 'columns', () => {
    const game = gameWithEmpties(kFixtureSwordfish);
    assert.equal(findSwordfish(contextFor(game, { presented: new Set(['SF_r1_r4_r5_c3_c4_c7_d9']) })), null);
  });

  test('X-Wing fixture has no Swordfish (its triple has no affected ' + 'cells)', () => {
    assert.equal(findSwordfish(contextFor(gameWithEmpties(kFixtureXWing))), null);
  });

  test('column-based Swordfish: digit 2, columns 0/1/2, rows 1/4/7', () => {
    const game = gameWithEmpties(kFixtureSwordfishColumn);
    const hint = findSwordfish(contextFor(game));
    assert.ok(hint);

    assert.equal(hint.technique, HintTechnique.swordfish);
    // Column key form: SF_c.._c.._c.._r.._r.._r.._d{digit}.
    assert.equal(hint.dedupKey, 'SF_c0_c1_c2_r1_r4_r7_d2');
    assert.equal(hint.sourceUnit, null);
    assert.equal(hint.stepCount, 3);

    // (4,7) = {2,9} loses 2 → fill 9.
    assert.equal(hint.apply.primaryCell, P(4, 7));
    containsFill(hint.apply.fills, P(4, 7), 9);
    eqCellMap(hint.apply.eliminations, [[P(4, 7), [2]]]);

    // Step 0 — the three base COLUMNS washed; both unit tokens plural.
    assert.equal(hint.steps[0].templateId, 'hint_swordfish_step0');
    assert.deepEqual(hint.steps[0].tokens, [T('baseUnit', 'columns', R.cause), T('coverUnit', 'rows', R.plain)]);
    eqSet(hint.steps[0].unitHighlightCells, new Set([...colPeers(P(0, 0)), ...colPeers(P(0, 1)), ...colPeers(P(0, 2))]));

    // Step 1 — only the intersection cells that truly hold 2.
    eqSet(hint.steps[1].causeCells, [P(1, 0), P(7, 0), P(4, 1), P(7, 1), P(1, 2), P(4, 2)]);
    assert.equal(hint.steps[1].unitHighlightCells.size, 0);

    eqSet(hint.steps[2].affectedCells, [P(4, 7)]);
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('no-find on a board without Swordfish', () => {
    assert.equal(findSwordfish(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});

describe('dispatcher integration', () => {
  // 'all seven finders return null on a pattern-free board' calls the wing
  // finders directly — ported with wings.js.

  test('engine picks pointing over BLR when both exist ' + '(legacy priority)', () => {
    // This fixture holds BOTH a pointing pair (block 3, digit 1, column 1)
    // and an independent box-line reduction (row 5, block 4, digit 2).
    // The app's finder list continues with findXYWing, findXYZWing and
    // findWWing after findSwordfish; findHint returns at the first finding
    // (pointing, the first finder), so those never run and are left out
    // here (they live in wings.js).
    const hint = engineFindHint({
      game: gameWithEmpties(kFixturePointingAndBlr),
      candidates: BoardCandidates,
      presentedKeys: new Set(),
      finders: [findPointingPairsTriples, findBoxLineReduction, findXWing, findSwordfish],
    });
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.pointingPairs);
    assert.equal(hint.dedupKey, 'hint_pointing_pair_3_1_5_1_1');

    // Pointing presented → the box-line reduction is next in priority.
    const next = engineFindHint({
      game: gameWithEmpties(kFixturePointingAndBlr),
      candidates: BoardCandidates,
      presentedKeys: new Set(['hint_pointing_pair_3_1_5_1_1']),
      finders: [findPointingPairsTriples, findBoxLineReduction],
    });
    assert.ok(next);
    assert.equal(next.technique, HintTechnique.boxLineReduction);
    assert.equal(next.dedupKey, 'BLR_r5_b11_d2');
  });
});

// ─── Flutter-era turbot-fish additions ────────────────────────────
//
// Real mid-solve state from a SHIPPED puzzle (puzzles_medium.json entry 15,
// reached by hint-solving), which holds BOTH patterns.
const turbotSolution =
  '718654329' +
  '956123748' +
  '432879651' +
  '167238594' +
  '345791862' +
  '289465137' +
  '893512476' +
  '624387915' +
  '571946283';
const turbotEmpties = new Set([
  1, 2, 3, 7, 11, 17, 18, 20, 21, 22, 23, 24, 26, 27, 30, 32, 35, //
  36, 37, 38, 39, 40, 41, 42, 43, 44, 47, 48, 50, 56, 60, 62, 63, //
  64, 65, 70, 71, 72, 74, 78, 80,
]);

function turbotGame() {
  let puzzle = '';
  for (let i = 0; i < 81; i++) puzzle += turbotEmpties.has(i) ? '.' : turbotSolution[i];
  return new Game(Board.fromStrings(puzzle, turbotSolution), { difficulty: 'Medium', allowedMistakes: 3 });
}

describe('findSkyscraper', () => {
  test('column-based Skyscraper: digit 4, columns 1/6, base row 4, ' + 'roofs (7,1)/(6,6)', () => {
    const hint = findSkyscraper(contextFor(turbotGame()));
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.skyscraper);
    assert.equal(hint.dedupKey, 'SKY_c1_c6_b4_f7_f6_d4');
    assert.equal(hint.stepCount, 3);
    assert.equal(hint.showsCandidateOverlay, true);

    // Base cells blue, roofs green, from step 1 on.
    const baseCells = [P(4, 1), P(4, 6)];
    const roofCells = [P(7, 1), P(6, 6)];
    assert.equal(hint.steps[0].causeCells.size, 0);
    eqSet(hint.steps[1].causeCells, baseCells);
    eqSet(hint.steps[1].targetCells, roofCells);
    eqSet(hint.steps[2].causeCells, baseCells);
    eqSet(hint.steps[2].targetCells, roofCells);

    // Both base columns washed on every step.
    eqSet(hint.steps[0].unitHighlightCells, new Set([...colPeers(P(0, 1)), ...colPeers(P(0, 6))]));

    // Eliminations: 4 leaves the two cells seeing both roofs.
    eqCellMap(hint.apply.eliminations, [
      [P(6, 2), [4]],
      [P(7, 8), [4]],
    ]);
    eqSet(hint.steps[2].affectedCells, [P(6, 2), P(7, 8)]);
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('dedup suppresses the finding under its key', () => {
    assert.equal(findSkyscraper(contextFor(turbotGame(), { presented: new Set(['SKY_c1_c6_b4_f7_f6_d4']) })), null);
  });

  test('row-based Skyscraper: digit 2, rows 5/8, base column 3, ' + 'roofs (5,4)/(8,5)', () => {
    const hint = findSkyscraper(contextFor(gameWithEmpties(kFixtureSkyscraperRow)));
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.skyscraper);
    assert.equal(hint.dedupKey, 'SKY_r5_r8_b3_f4_f5_d2');
    assert.equal(hint.stepCount, 3);
    assert.equal(hint.showsCandidateOverlay, true);

    const baseCells = [P(5, 3), P(8, 3)];
    const roofCells = [P(5, 4), P(8, 5)];

    // Step 0 — two base rows plural, shared cover column singular.
    assert.deepEqual(hint.steps[0].tokens, [
      T('digit', '2', R.digit),
      T('baseUnit', 'rows', R.plain),
      T('coverUnit', 'column', R.plain),
    ]);
    eqSet(hint.steps[0].unitHighlightCells, new Set([...rowPeers(P(5, 0)), ...rowPeers(P(8, 0))]));
    assert.equal(hint.steps[0].causeCells.size, 0);
    eqSet(hint.steps[1].causeCells, baseCells);
    eqSet(hint.steps[1].targetCells, roofCells);
    eqSet(hint.steps[2].causeCells, baseCells);
    eqSet(hint.steps[2].targetCells, roofCells);

    // (4,5) = {2,3} loses 2 → fill 3.
    assert.equal(hint.apply.primaryCell, P(4, 5));
    containsFill(hint.apply.fills, P(4, 5), 3);
    eqCellMap(hint.apply.eliminations, [[P(4, 5), [2]]]);
    eqSet(hint.steps[2].affectedCells, [P(4, 5)]);
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('no-find on a pattern-free board', () => {
    assert.equal(findSkyscraper(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});

describe('findTwoStringKite', () => {
  test('kite: digit 6, row 1 + column 0, junction block 0, free ends ' + '(1,8)/(7,0)', () => {
    const hint = findTwoStringKite(contextFor(turbotGame()));
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.twoStringKite);
    assert.equal(hint.dedupKey, 'KITE_r1_c0_j1220_d6');
    assert.equal(hint.stepCount, 3);
    assert.equal(hint.showsCandidateOverlay, true);

    const junctionCells = [P(1, 2), P(2, 0)];
    const freeCells = [P(1, 8), P(7, 0)];
    eqSet(hint.steps[1].causeCells, junctionCells);
    eqSet(hint.steps[1].targetCells, freeCells);

    // Row 1 + column 0 washed on every step.
    eqSet(hint.steps[0].unitHighlightCells, new Set([...rowPeers(P(1, 0)), ...colPeers(P(0, 0))]));

    eqCellMap(hint.apply.eliminations, [[P(7, 8), [6]]]);
    eqSet(hint.steps[2].affectedCells, [P(7, 8)]);
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('dedup suppresses the finding under its key', () => {
    assert.equal(findTwoStringKite(contextFor(turbotGame(), { presented: new Set(['KITE_r1_c0_j1220_d6']) })), null);
  });

  test('no-find on a pattern-free board', () => {
    assert.equal(findTwoStringKite(contextFor(gameWithEmpties(kFixtureNone))), null);
  });

  test('engine priority: X-Wing family order — skyscraper before kite ' + 'on the shared fixture', () => {
    const hint = engineFindHint({
      game: turbotGame(),
      candidates: BoardCandidates,
      presentedKeys: new Set(),
      finders: [findXWing, findSkyscraper, findTwoStringKite],
    });
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.skyscraper);

    // Skyscraper presented → the kite is next.
    const next = engineFindHint({
      game: turbotGame(),
      candidates: BoardCandidates,
      presentedKeys: new Set(['SKY_c1_c6_b4_f7_f6_d4']),
      finders: [findXWing, findSkyscraper, findTwoStringKite],
    });
    assert.ok(next);
    assert.equal(next.technique, HintTechnique.twoStringKite);
  });
});
