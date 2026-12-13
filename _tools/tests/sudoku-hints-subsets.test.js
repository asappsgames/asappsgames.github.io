// Port of the Flutter app's test/game/hints/subset_test.dart — the six
// subset finders (Naked Pairs/Triples/Quads, Hidden Pairs/Triples/Quads).
// Same fixtures, same cases, same expectations.
//
// Fixtures are crafted states of one known solved grid (cells of the
// solution emptied — same grid as singles_test.dart). Each positive test
// first asserts the raw candidate sets of the involved cells, so the
// expected pattern can be verified by hand from the test itself.
//
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Board, cellAt, blockPeers, colPeers } from '../../play/sudoku/js/engine/board.js';
import { Game } from '../../play/sudoku/js/engine/game.js';
import { HintContext, BoardCandidates, hintAlreadyDiscovered } from '../../play/sudoku/js/engine/hints/engine.js';
import {
  HintTechnique,
  HintTokenRole,
  UnitType,
  unitRef,
  hintToken,
  hintFill,
  hintNoteRewrite,
  intersection,
} from '../../play/sudoku/js/engine/hints/model.js';
import {
  findNakedPairs,
  findNakedTriples,
  findNakedQuads,
  findHiddenPairs,
  findHiddenTriples,
  findHiddenQuads,
} from '../../play/sudoku/js/engine/hints/subsets.js';

const P = (r, c) => cellAt(r, c);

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
 * Naked Pair in block 1: (1,4) and (1,5) both hold exactly {5,9};
 * (0,5) holds {5,8,9} and reduces to the single candidate 8.
 */
const kNakedPairsFixture = new Set([
  0, 5, 6, 7, 13, 14, 25, 28, 29, 32, 34, 35, 36, 37, 40, 45, 46,
  50, 51, 52, 53, 55, 57, 58, 60, 65, 66, 68, 69, 75, 80,
]);

/**
 * Naked Triple in block 0: (0,1){3,4}, (0,2){2,4}, (1,2){2,4} union
 * to {2,3,4}; (1,1){4,7} loses 4 and reduces to 7.
 */
const kNakedTriplesFixture = new Set([
  1, 2, 3, 5, 7, 8, 10, 11, 13, 16, 17, 22, 26, 27, 28, 29, 30, 32,
  35, 38, 40, 41, 44, 53, 54, 55, 56, 58, 59, 62, 66, 68, 71, 73,
  74, 77, 79, 80,
]);

/**
 * Naked Quad in block 5: (3,7){2,9}, (4,7){8,9}, (5,6){5,8},
 * (5,7){2,5,8,9} union to {2,5,8,9}; (4,6){7,8} loses 8 → 7.
 */
const kNakedQuadsFixture = new Set([
  1, 3, 4, 5, 7, 11, 13, 15, 20, 22, 24, 25, 26, 29, 30, 31, 32,
  34, 36, 39, 41, 42, 43, 46, 48, 49, 51, 52, 54, 55, 59, 61, 62,
  72, 74, 76, 78, 80,
]);

/**
 * Hidden Pair in block 8: digits 3 and 6 are possible only in (7,6)
 * {1,3,6} and (7,7){3,6}; (7,6) loses the extra 1.
 */
const kHiddenPairsFixture = new Set([
  5, 8, 11, 15, 17, 18, 23, 25, 26, 27, 28, 30, 35, 37, 39, 41, 47,
  52, 54, 62, 63, 66, 67, 69, 70, 73, 76, 78,
]);

/**
 * Hidden Triple in block 6: digits 1, 5, 8 are possible only in
 * (6,2){1,6}, (7,1){5,6,8}, (8,2){5}; both extra 6s are removed and
 * (6,2) reduces to the lone subset digit 1.
 */
const kHiddenTriplesFixture = new Set([
  3, 5, 6, 10, 12, 15, 17, 20, 24, 25, 26, 27, 28, 29, 34, 36, 37,
  38, 39, 42, 43, 44, 48, 50, 51, 53, 55, 56, 58, 60, 62, 64, 67,
  69, 70, 71, 74, 79,
]);

/**
 * Hidden Quad in column 2: digits 5, 6, 7, 9 are possible only in
 * (3,2){5,6,7,8,9}, (4,2){4,6,9}, (7,2){2,4,7,8}, (8,2){2,4,5,7,8}.
 */
const kHiddenQuadsFixture = new Set([
  2, 3, 4, 5, 7, 8, 11, 12, 14, 15, 16, 17, 18, 20, 22, 24, 25, 26,
  27, 28, 29, 30, 31, 32, 34, 36, 38, 41, 43, 44, 45, 48, 50, 51,
  53, 54, 57, 58, 59, 61, 63, 64, 65, 66, 67, 69, 70, 72, 73, 74,
  75, 76, 78, 79,
]);

/** One empty cell — no subset pattern of any kind can exist. */
const kNoSubsetFixture = new Set([40]);

function gameWithEmpties(emptyIndices) {
  let puzzle = '';
  for (let i = 0; i < 81; i++) puzzle += emptyIndices.has(i) ? '.' : kSolution[i];
  return new Game(Board.fromStrings(puzzle, kSolution), { difficulty: 'Beginner', allowedMistakes: 3 });
}

const contextFor = (game, { presented = new Set() } = {}) =>
  new HintContext({ game, candidates: BoardCandidates, presentedKeys: presented });

/**
 * Hand-authored candidates keyed by cell; cells absent from `map` are
 * treated as FILLED. The subset finders read candidates EXCLUSIVELY
 * through this seam, so authoring the pattern directly is exact.
 */
const stubCandidates = (map) => ({ candidatesFor: (i) => map.get(i) ?? new Set() });

function stubContext(candidates, { presented = new Set() } = {}) {
  const empties = new Set(candidates.keys());
  return new HintContext({
    game: gameWithEmpties(empties),
    candidates: stubCandidates(candidates),
    presentedKeys: presented,
  });
}

const S = (...xs) => new Set(xs);
const byNum = (a, b) => a - b;
/** Dart unorderedEquals on cell lists/sets. */
const unorderedCells = (actual, expected) => assert.deepEqual([...actual].sort(byNum), [...expected].sort(byNum));
/** Dart `contains(HintFill(cell, digit))` on the fills list. */
const containsFill = (fills, cell, digit) =>
  assert.ok(
    fills.some((f) => f.cell === cell && f.digit === digit),
    `fills ${JSON.stringify(fills)} must contain (${cell}, ${digit})`,
  );
/** Dart `singleWhere((r) => r.cell == cell)`. */
function singleWhereCell(list, cell) {
  const hits = list.filter((r) => r.cell === cell);
  assert.equal(hits.length, 1);
  return hits[0];
}

/**
 * Local mirror of the app's SmartHintEngine.findHint dispatcher (not
 * ported to hints/engine.js — the app uses it only for its tutorial and
 * debug lab): tries `finders` in order; the first non-null, non-presented
 * hint wins.
 */
function engineFindHint({ game, candidates, presentedKeys, finders, userNotes = new Map() }) {
  const workingKeys = new Set(presentedKeys);
  const context = new HintContext({ game, candidates, presentedKeys: workingKeys });
  let firstDiscovered = null;
  for (const finder of finders) {
    for (;;) {
      const hint = finder(context);
      if (hint == null) break;
      if (workingKeys.has(hint.dedupKey)) break;
      if (userNotes.size > 0 && hintAlreadyDiscovered(hint, userNotes)) {
        firstDiscovered ??= hint;
        workingKeys.add(hint.dedupKey);
        continue;
      }
      return hint;
    }
  }
  return firstDiscovered;
}

describe('findNakedPairs', () => {
  test('block scan finds the pair, 3-step choreography, fill apply', () => {
    const game = gameWithEmpties(kNakedPairsFixture);
    const context = contextFor(game);

    // The pattern, verifiable by hand: identical 2-candidate cells
    // in block 1, plus a unit peer that reduces to one candidate.
    assert.deepEqual(context.candidatesFor(P(1, 4)), S(5, 9));
    assert.deepEqual(context.candidatesFor(P(1, 5)), S(5, 9));
    assert.deepEqual(context.candidatesFor(P(0, 5)), S(5, 8, 9));

    const hint = findNakedPairs(context);
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.nakedPairs);
    // Verbatim legacy hintKey format (NakedPairsHint.swift:75).
    assert.equal(hint.dedupKey, 'naked_pairs_block_1_5_9_1_4_1_5');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 1));
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // Acceptance rule: the affected cell reduced to ONE candidate,
    // so apply always fills (applyNakedPairsHint single-cell path).
    assert.equal(hint.apply.primaryCell, P(0, 5));
    containsFill(hint.apply.fills, P(0, 5), 8);
    assert.deepEqual(hint.apply.eliminations, new Map([[P(0, 5), S(5, 9)]]));

    // Step 0 — highlightNakedPairsStep1: unit wash only.
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_naked_pairs_step0');
    assert.deepEqual(step0.tokens, [hintToken('unitName', 'block', HintTokenRole.plain)]);
    unorderedCells(step0.unitHighlightCells, blockPeers(P(0, 5)));
    assert.equal(step0.causeCells.size, 0);
    assert.equal(step0.affectedCells.size, 0);
    assert.equal(step0.outlinedUnit, null);

    // Step 1 — highlightNakedPairsStep2: pair blue, FIRST affected
    // cell orange (legacy shows only the most significant one).
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_naked_pairs_step1');
    assert.deepEqual(step1.tokens, [
      hintToken('candidate1', '5', HintTokenRole.cause),
      hintToken('candidate2', '9', HintTokenRole.cause),
      hintToken('unitName', 'block', HintTokenRole.plain),
    ]);
    assert.equal(step1.unitHighlightCells.size, 0); // legacy clears the wash
    assert.deepEqual(step1.causeCells, S(P(1, 4), P(1, 5)));
    assert.deepEqual(step1.affectedCells, S(P(0, 5)));
    assert.equal(step1.showEliminatedNotesRemoved, false);

    // Step 2 — highlightNakedPairsStep3: same + notes removed.
    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_naked_pairs_step2');
    assert.deepEqual(step2.tokens, [hintToken('remainingCandidate', '8', HintTokenRole.affected)]);
    assert.deepEqual(step2.causeCells, step1.causeCells);
    assert.deepEqual(step2.affectedCells, S(P(0, 5)));
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test('dedup skips the presented pair and keeps scanning', () => {
    const game = gameWithEmpties(kNakedPairsFixture);
    // The same pair also sits in row 1, but no OTHER row-1 cell
    // reduces to a single candidate, so nothing else is acceptable.
    assert.equal(findNakedPairs(contextFor(game, { presented: S('naked_pairs_block_1_5_9_1_4_1_5') })), null);
  });

  test('no find without an affected cell', () => {
    assert.equal(findNakedPairs(contextFor(gameWithEmpties(kNoSubsetFixture))), null);
  });

  test(
    'within-block cell iteration is ROW-MAJOR — two same-block pairs ' +
      'surface in row-major succession (audit blind-spot)',
    () => {
      // Block 0 holds two disjoint naked pairs. In row-major (row, col)
      // cell order Pair A {1,2} at (0,1),(1,2) is reached before Pair B
      // {3,4} at (0,2),(1,0); a COLUMN-major (col, row) scan would visit
      // Pair B's (1,0) first and reverse the succession. Affected peers:
      // (2,1){1,7}→7 for A, (2,2){4,8}→8 for B.
      const board = () =>
        new Map([
          [P(0, 1), S(1, 2)],
          [P(0, 2), S(3, 4)],
          [P(1, 0), S(3, 4)],
          [P(1, 2), S(1, 2)],
          [P(2, 1), S(1, 7)],
          [P(2, 2), S(4, 8)],
        ]);

      // First finding: Pair A (its earlier row-major first cell wins).
      const first = findNakedPairs(stubContext(board()));
      assert.ok(first);
      assert.equal(first.dedupKey, 'naked_pairs_block_0_1_2_0_1_1_2');
      assert.deepEqual(first.apply.fills, [hintFill(P(2, 1), 7)]);

      // With Pair A presented, the next same-block pair is Pair B — this
      // ORDER only holds under row-major iteration.
      const second = findNakedPairs(stubContext(board(), { presented: S('naked_pairs_block_0_1_2_0_1_1_2') }));
      assert.ok(second);
      assert.equal(second.dedupKey, 'naked_pairs_block_0_3_4_0_2_1_0');
      assert.deepEqual(second.apply.fills, [hintFill(P(2, 2), 8)]);

      // Both presented → nothing left.
      assert.equal(
        findNakedPairs(
          stubContext(board(), {
            presented: S('naked_pairs_block_0_1_2_0_1_1_2', 'naked_pairs_block_0_3_4_0_2_1_0'),
          }),
        ),
        null,
      );
    },
  );
});

describe('findNakedTriples', () => {
  test('block scan finds the triple; any-intersection acceptance', () => {
    const game = gameWithEmpties(kNakedTriplesFixture);
    const context = contextFor(game);

    assert.deepEqual(context.candidatesFor(P(0, 1)), S(3, 4));
    assert.deepEqual(context.candidatesFor(P(0, 2)), S(2, 4));
    assert.deepEqual(context.candidatesFor(P(1, 2)), S(2, 4));
    assert.deepEqual(context.candidatesFor(P(1, 1)), S(4, 7));

    const hint = findNakedTriples(context);
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.nakedTriples);
    // Verbatim format (NakedTriplesHint.swift:73-75): candidates
    // joined by "_", then cells as CONCATENATED "rowcol" pairs.
    assert.equal(hint.dedupKey, 'naked_triples_block_0_2_3_4_01_02_12');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 0));
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // Primary affected cell (1,1) collapses to {7} → fill.
    assert.equal(hint.apply.primaryCell, P(1, 1));
    containsFill(hint.apply.fills, P(1, 1), 7);
    assert.deepEqual(hint.apply.eliminations, new Map([[P(1, 1), S(4)]]));

    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_naked_triples_step0');
    assert.deepEqual(step0.tokens, [hintToken('unitName', 'block', HintTokenRole.plain)]);
    unorderedCells(step0.unitHighlightCells, blockPeers(P(0, 0)));

    const tripleCells = S(P(0, 1), P(0, 2), P(1, 2));
    const candidateTokens = [
      hintToken('candidate1', '2', HintTokenRole.cause),
      hintToken('candidate2', '3', HintTokenRole.cause),
      hintToken('candidate3', '4', HintTokenRole.cause),
      hintToken('unitName', 'block', HintTokenRole.plain),
    ];
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_naked_triples_step1');
    assert.deepEqual(step1.tokens, candidateTokens);
    assert.deepEqual(step1.causeCells, tripleCells);
    // Naked triples highlight ALL affected cells (unlike pairs).
    assert.deepEqual(step1.affectedCells, S(P(1, 1)));
    assert.equal(step1.showEliminatedNotesRemoved, false);

    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_naked_triples_step2');
    assert.deepEqual(step2.tokens, candidateTokens);
    assert.deepEqual(step2.causeCells, tripleCells);
    assert.deepEqual(step2.affectedCells, S(P(1, 1)));
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test('dedup skips the presented triple and finds the next one in ' + 'the same block', () => {
    const game = gameWithEmpties(kNakedTriplesFixture);
    const next = findNakedTriples(contextFor(game, { presented: S('naked_triples_block_0_2_3_4_01_02_12') }));
    assert.ok(next);
    // Next combination in legacy index order: (0,2),(1,1),(1,2)
    // with union {2,4,7}.
    assert.equal(next.dedupKey, 'naked_triples_block_0_2_4_7_02_11_12');
  });

  test('no find on a board without triples', () => {
    assert.equal(findNakedTriples(contextFor(gameWithEmpties(kNoSubsetFixture))), null);
  });

  test(
    'affected cell that does NOT collapse → notes-rewrite, proving ' +
      'broad any-intersection acceptance (audit blind-spot)',
    () => {
      // Block 0 naked triple {1,2,3} at (0,0),(0,1),(0,2); the affected
      // peer (1,0){1,4,5} shares only 1 and keeps {4,5} — it does NOT
      // reduce to a single, unlike the Naked Pairs ==1 gate.
      const context = stubContext(
        new Map([
          [P(0, 0), S(1, 2)],
          [P(0, 1), S(2, 3)],
          [P(0, 2), S(1, 3)],
          [P(1, 0), S(1, 4, 5)],
        ]),
      );
      const hint = findNakedTriples(context);
      assert.ok(hint);

      assert.equal(hint.technique, HintTechnique.nakedTriples);
      assert.equal(hint.dedupKey, 'naked_triples_block_0_1_2_3_00_01_02');

      // Broad acceptance: presented even though the affected cell does
      // not collapse → a notes-rewrite, NOT a fill.
      assert.equal(hint.apply.fills.length, 0);
      assert.deepEqual(hint.apply.noteRewrites, [hintNoteRewrite(P(1, 0), S(4, 5))]);
      assert.deepEqual(hint.apply.eliminations, new Map([[P(1, 0), S(1)]]));
      assert.deepEqual(hint.apply.touchedCells, S(P(1, 0)));

      // Shim: the primary cell is a notes-rewrite (contrast Naked Pairs,
      // whose primary always fills).
      assert.equal(hint.apply.primaryCell, P(1, 0));
      assert.deepEqual(singleWhereCell(hint.apply.noteRewrites, P(1, 0)).notes, S(4, 5));
    },
  );
});

describe('findNakedQuads', () => {
  test('block scan finds the quad', () => {
    const game = gameWithEmpties(kNakedQuadsFixture);
    const context = contextFor(game);

    assert.deepEqual(context.candidatesFor(P(3, 7)), S(2, 9));
    assert.deepEqual(context.candidatesFor(P(4, 7)), S(8, 9));
    assert.deepEqual(context.candidatesFor(P(5, 6)), S(5, 8));
    assert.deepEqual(context.candidatesFor(P(5, 7)), S(2, 5, 8, 9));
    assert.deepEqual(context.candidatesFor(P(4, 6)), S(7, 8));

    const hint = findNakedQuads(context);
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.nakedQuads);
    assert.equal(hint.dedupKey, 'naked_quads_block_5_2_5_8_9_37_47_56_57');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 5));
    assert.equal(hint.stepCount, 3);

    assert.equal(hint.apply.primaryCell, P(4, 6));
    containsFill(hint.apply.fills, P(4, 6), 7);
    assert.deepEqual(hint.apply.eliminations, new Map([[P(4, 6), S(8)]]));

    assert.equal(hint.steps[0].templateId, 'hint_naked_quads_step0');
    assert.equal(hint.steps[1].templateId, 'hint_naked_quads_step1');
    assert.equal(hint.steps[2].templateId, 'hint_naked_quads_step2');
    assert.deepEqual(hint.steps[1].tokens, [
      hintToken('candidate1', '2', HintTokenRole.cause),
      hintToken('candidate2', '5', HintTokenRole.cause),
      hintToken('candidate3', '8', HintTokenRole.cause),
      hintToken('candidate4', '9', HintTokenRole.cause),
      hintToken('unitName', 'block', HintTokenRole.plain),
    ]);
    assert.deepEqual(hint.steps[1].causeCells, S(P(3, 7), P(4, 7), P(5, 6), P(5, 7)));
    assert.deepEqual(hint.steps[1].affectedCells, S(P(4, 6)));
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('dedup skips the presented quad and keeps scanning', () => {
    const game = gameWithEmpties(kNakedQuadsFixture);
    const next = findNakedQuads(contextFor(game, { presented: S('naked_quads_block_5_2_5_8_9_37_47_56_57') }));
    assert.ok(next);
    assert.equal(next.dedupKey, 'naked_quads_row_4_4_7_8_9_40_43_46_47');
  });

  test('no find on a board without quads', () => {
    assert.equal(findNakedQuads(contextFor(gameWithEmpties(kNoSubsetFixture))), null);
  });
});

describe('findHiddenPairs', () => {
  test('block scan finds the pair; rewrite-notes apply', () => {
    const game = gameWithEmpties(kHiddenPairsFixture);
    const context = contextFor(game);

    assert.deepEqual(context.candidatesFor(P(7, 6)), S(1, 3, 6));
    assert.deepEqual(context.candidatesFor(P(7, 7)), S(3, 6));
    // 3 and 6 appear nowhere else in block 8.
    for (const cell of blockPeers(P(7, 6))) {
      if (cell === P(7, 6) || cell === P(7, 7)) {
        continue;
      }
      assert.equal(intersection(context.candidatesFor(cell), S(3, 6)).size, 0, `${cell} must not hold 3 or 6`);
    }

    const hint = findHiddenPairs(context);
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.hiddenPairs);
    // Verbatim legacy hintKey format (HiddenPairsHint.swift:71).
    assert.equal(hint.dedupKey, 'hidden_pairs_block_8_3_6_7_6_7_7');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 8));
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // A hidden pair cell always keeps BOTH pair digits → rewrite.
    assert.equal(hint.apply.primaryCell, P(7, 6));
    assert.equal(hint.apply.fills.filter((f) => f.cell === P(7, 6)).length, 0);
    assert.deepEqual(singleWhereCell(hint.apply.noteRewrites, P(7, 6)).notes, S(3, 6));
    // Only (7,6) has an extra candidate; (7,7) is already exact.
    assert.deepEqual(hint.apply.eliminations, new Map([[P(7, 6), S(1)]]));

    // Step 0: unit wash; unitName is the BLUE token here
    // (createHiddenPairsContent step 0), digits stay plain.
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_hidden_pairs_step0');
    assert.deepEqual(step0.tokens, [
      hintToken('unitName', 'block', HintTokenRole.cause),
      hintToken('candidate1', '3', HintTokenRole.digit),
      hintToken('candidate2', '6', HintTokenRole.digit),
    ]);
    unorderedCells(step0.unitHighlightCells, blockPeers(P(7, 6)));

    // Steps 1-2: BOTH pair cells orange (they lose candidates —
    // no blue cells in the hidden choreography).
    const pairCells = S(P(7, 6), P(7, 7));
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_hidden_pairs_step1');
    assert.deepEqual(step1.tokens, [
      hintToken('candidate1', '3', HintTokenRole.cause),
      hintToken('candidate2', '6', HintTokenRole.cause),
      hintToken('unitName', 'block', HintTokenRole.plain),
    ]);
    assert.equal(step1.causeCells.size, 0);
    assert.deepEqual(step1.affectedCells, pairCells);

    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_hidden_pairs_step2');
    assert.deepEqual(step2.tokens, [
      hintToken('candidate1', '3', HintTokenRole.cause),
      hintToken('candidate2', '6', HintTokenRole.cause),
    ]);
    assert.deepEqual(step2.affectedCells, pairCells);
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test('dedup: same pair is re-found in row 7 next (block → row ' + 'scan order)', () => {
    const game = gameWithEmpties(kHiddenPairsFixture);
    const next = findHiddenPairs(contextFor(game, { presented: S('hidden_pairs_block_8_3_6_7_6_7_7') }));
    assert.ok(next);
    assert.equal(next.dedupKey, 'hidden_pairs_row_7_3_6_7_6_7_7');
    assert.deepEqual(next.sourceUnit, unitRef(UnitType.row, 7));
  });

  test('no find on a board without hidden pairs', () => {
    assert.equal(findHiddenPairs(contextFor(gameWithEmpties(kNoSubsetFixture))), null);
  });
});

describe('findHiddenTriples', () => {
  test('block scan finds the triple; fill apply when the primary ' + 'cell keeps one subset digit', () => {
    const game = gameWithEmpties(kHiddenTriplesFixture);
    const context = contextFor(game);

    assert.deepEqual(context.candidatesFor(P(6, 2)), S(1, 6));
    assert.deepEqual(context.candidatesFor(P(7, 1)), S(5, 6, 8));
    assert.deepEqual(context.candidatesFor(P(8, 2)), S(5));

    const hint = findHiddenTriples(context);
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.hiddenTriples);
    // Verbatim legacy hintKey format (HiddenTriplesHint.swift:83).
    assert.equal(hint.dedupKey, 'hidden_triples_block_6_1_5_8_6_2_7_1_8_2');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 6));
    assert.equal(hint.stepCount, 3);

    // Primary = first affected cell (6,2); candidates ∩ {1,5,8} =
    // {1} → legacy checkForFillableTriple fills it.
    assert.equal(hint.apply.primaryCell, P(6, 2));
    containsFill(hint.apply.fills, P(6, 2), 1);
    assert.deepEqual(
      hint.apply.eliminations,
      new Map([
        [P(6, 2), S(6)],
        [P(7, 1), S(6)],
      ]),
    );

    assert.equal(hint.steps[0].templateId, 'hint_hidden_triples_step0');
    assert.deepEqual(hint.steps[0].tokens, [
      hintToken('unitName', 'block', HintTokenRole.cause),
      hintToken('candidate1', '1', HintTokenRole.digit),
      hintToken('candidate2', '5', HintTokenRole.digit),
      hintToken('candidate3', '8', HintTokenRole.digit),
    ]);

    // ALL subset cells go orange — including (8,2), which has no
    // eliminations (legacy highlights the triple cells themselves).
    const subsetCells = S(P(6, 2), P(7, 1), P(8, 2));
    assert.equal(hint.steps[1].templateId, 'hint_hidden_triples_step1');
    assert.equal(hint.steps[1].causeCells.size, 0);
    assert.deepEqual(hint.steps[1].affectedCells, subsetCells);
    assert.equal(hint.steps[2].templateId, 'hint_hidden_triples_step2');
    assert.deepEqual(hint.steps[2].affectedCells, subsetCells);
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('multi-cell apply plan: fills BOTH collapsing cells and rewrites ' + 'the third (audit blind-spot)', () => {
    const game = gameWithEmpties(kHiddenTriplesFixture);
    const hint = findHiddenTriples(contextFor(game));
    assert.ok(hint);

    // The plan iterates ALL subset cells: (6,2)∩{1,5,8}={1} and
    // (8,2)∩{1,5,8}={5} collapse → fills; (7,1)∩{1,5,8}={5,8} → rewrite.
    assert.deepEqual(
      [...hint.apply.fills].sort((a, b) => a.cell - b.cell || a.digit - b.digit),
      [hintFill(P(6, 2), 1), hintFill(P(8, 2), 5)],
    );
    assert.deepEqual(hint.apply.noteRewrites, [hintNoteRewrite(P(7, 1), S(5, 8))]);
    assert.deepEqual(hint.apply.touchedCells, S(P(6, 2), P(7, 1), P(8, 2)));

    // (8,2) is filled even though it has NO elimination record (it was
    // already exactly {5}); the fill comes from iterating every subset
    // cell, not just the ones that lose a candidate.
    assert.deepEqual(
      hint.apply.eliminations,
      new Map([
        [P(6, 2), S(6)],
        [P(7, 1), S(6)],
      ]),
    );

    // The single-cell shim still reports the legacy primary (6,2)=1.
    assert.equal(hint.apply.primaryCell, P(6, 2));
    containsFill(hint.apply.fills, P(6, 2), 1);
  });

  test('dedup skips the presented triple and keeps scanning', () => {
    const game = gameWithEmpties(kHiddenTriplesFixture);
    const next = findHiddenTriples(contextFor(game, { presented: S('hidden_triples_block_6_1_5_8_6_2_7_1_8_2') }));
    assert.ok(next);
    assert.equal(next.dedupKey, 'hidden_triples_block_6_1_6_8_6_1_6_2_7_1');
  });

  test('no find on a board without hidden triples', () => {
    assert.equal(findHiddenTriples(contextFor(gameWithEmpties(kNoSubsetFixture))), null);
  });
});

describe('findHiddenQuads', () => {
  test('column scan finds the quad; rewrite-notes apply with ' + 'eliminations in all four cells', () => {
    const game = gameWithEmpties(kHiddenQuadsFixture);
    const context = contextFor(game);

    assert.deepEqual(context.candidatesFor(P(3, 2)), S(5, 6, 7, 8, 9));
    assert.deepEqual(context.candidatesFor(P(4, 2)), S(4, 6, 9));
    assert.deepEqual(context.candidatesFor(P(7, 2)), S(2, 4, 7, 8));
    assert.deepEqual(context.candidatesFor(P(8, 2)), S(2, 4, 5, 7, 8));

    const hint = findHiddenQuads(context);
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.hiddenQuads);
    // Verbatim legacy hintKey format (HiddenQuadsHint.swift:86).
    assert.equal(hint.dedupKey, 'hidden_quads_column_2_5_6_7_9_3_2_4_2_7_2_8_2');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.column, 2));
    assert.equal(hint.stepCount, 3);

    // Primary (3,2) keeps {5,6,7,9} — more than one → rewrite.
    assert.equal(hint.apply.primaryCell, P(3, 2));
    assert.deepEqual(singleWhereCell(hint.apply.noteRewrites, P(3, 2)).notes, S(5, 6, 7, 9));
    assert.deepEqual(
      hint.apply.eliminations,
      new Map([
        [P(3, 2), S(8)],
        [P(4, 2), S(4)],
        [P(7, 2), S(2, 4, 8)],
        [P(8, 2), S(2, 4, 8)],
      ]),
    );

    assert.equal(hint.steps[0].templateId, 'hint_hidden_quads_step0');
    unorderedCells(hint.steps[0].unitHighlightCells, colPeers(P(0, 2)));
    assert.deepEqual(hint.steps[0].tokens[0], hintToken('unitName', 'column', HintTokenRole.cause));

    const subsetCells = S(P(3, 2), P(4, 2), P(7, 2), P(8, 2));
    assert.equal(hint.steps[1].templateId, 'hint_hidden_quads_step1');
    assert.deepEqual(hint.steps[1].tokens, [
      hintToken('candidate1', '5', HintTokenRole.cause),
      hintToken('candidate2', '6', HintTokenRole.cause),
      hintToken('candidate3', '7', HintTokenRole.cause),
      hintToken('candidate4', '9', HintTokenRole.cause),
      hintToken('unitName', 'column', HintTokenRole.plain),
    ]);
    assert.deepEqual(hint.steps[1].affectedCells, subsetCells);
    assert.equal(hint.steps[2].templateId, 'hint_hidden_quads_step2');
    assert.deepEqual(hint.steps[2].affectedCells, subsetCells);
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('dedup: the only quad, once presented, yields null', () => {
    const game = gameWithEmpties(kHiddenQuadsFixture);
    assert.equal(
      findHiddenQuads(contextFor(game, { presented: S('hidden_quads_column_2_5_6_7_9_3_2_4_2_7_2_8_2') })),
      null,
    );
  });

  test('no find on a board without hidden quads', () => {
    assert.equal(findHiddenQuads(contextFor(gameWithEmpties(kNoSubsetFixture))), null);
  });
});

describe('engine integration', () => {
  test('subset finders slot into the dispatcher after the singles', () => {
    const hint = engineFindHint({
      game: gameWithEmpties(kNakedPairsFixture),
      candidates: BoardCandidates,
      presentedKeys: new Set(),
      finders: [findNakedPairs, findNakedTriples, findNakedQuads, findHiddenPairs, findHiddenTriples, findHiddenQuads],
    });
    assert.ok(hint);
    assert.equal(hint.technique, HintTechnique.nakedPairs);
    assert.equal(hint.dedupKey, 'naked_pairs_block_1_5_9_1_4_1_5');
  });
});
