// Port of the wing / coloring part of the Flutter app's
// test/game/hints/fish_wing_test.dart — the findXYWing, findXYZWing,
// findWWing, dispatcher integration and findSimpleColoring groups, with the
// fixtures and helpers they use. Same names, same fixtures, same
// expectations. The pointing / box-line / X-Wing / Skyscraper / Kite /
// Swordfish groups are ported with fish.js; the dispatcher group needs
// both halves, so it imports fish.js too.
//
// The wing techniques use a stub candidates source — candidates come
// EXCLUSIVELY through that seam, so authoring them directly both
// exercises the seam contract and makes the classic pivot/wing patterns
// constructible exactly.
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Board, cellAt } from '../../play/sudoku/js/engine/board.js';
import { Game } from '../../play/sudoku/js/engine/game.js';
import { HintContext, BoardCandidates, hintAlreadyDiscovered } from '../../play/sudoku/js/engine/hints/engine.js';
import {
  HintTechnique,
  HintTokenRole,
  UnitType,
  hintToken,
  hintNoteRewrite,
  unitRef,
} from '../../play/sudoku/js/engine/hints/model.js';
import {
  findXYWing,
  findXYZWing,
  findWWing,
  findSimpleColoring,
} from '../../play/sudoku/js/engine/hints/wings.js';
import {
  findPointingPairsTriples,
  findBoxLineReduction,
  findXWing,
  findSwordfish,
} from '../../play/sudoku/js/engine/hints/fish.js';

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
 * Only (4,4)=5 empty: every unit has at most one candidate position per
 * digit — none of the seven techniques can fire.
 */
const kFixtureNone = new Set([40]);

/**
 * Simple Coloring (singles chain) on digit 2: conjugate pairs link
 * (5,3)-(5,4) (row 5) and (5,3)-(8,3) (column 3) into a 3-cell chain;
 * blue={(5,3)}, green={(5,4),(8,3)}; Rule-4 eliminates 2 from (5,2) (it
 * sees a cell of each color).
 */
const kFixtureSimpleColoring = new Set([0, 5, 7, 11, 28, 29, 37, 38, 47, 48, 49, 54, 59, 62, 71, 72, 75]);

/**
 * Both a pointing pair (block 3, digit 1, column 1) AND a box-line
 * reduction (row 5, block 4, digit 2) exist — the dispatcher must return
 * the higher-priority pointing pair first, then the BLR once the
 * pointing key is presented.
 */
const kFixturePointingAndBlr = new Set([
  2, 6, 10, 15, 18, 19, 24, 28, 30, 32, 34, 46, 48, 49, 53, 61, 66, //
  68, 69, 74, 75,
]);

function gameWithEmpties(emptyIndices) {
  let puzzle = '';
  for (let i = 0; i < 81; i++) puzzle += emptyIndices.has(i) ? '.' : kSolution[i];
  return new Game(Board.fromStrings(puzzle, kSolution), { difficulty: 'Beginner', allowedMistakes: 3 });
}

const contextFor = (game, { presented = new Set() } = {}) =>
  new HintContext({ game, candidates: BoardCandidates, presentedKeys: presented });

/**
 * Hand-authored candidates keyed by cell; empty for unlisted cells.
 * Exercises the candidates seam the finders must rely on.
 */
const stubCandidates = (map) => ({ candidatesFor: (pos, _placed) => map.get(pos) ?? new Set() });

function stubContext(candidates, { presented = new Set() } = {}) {
  const empties = new Set(candidates.keys());
  return new HintContext({
    game: gameWithEmpties(empties),
    candidates: stubCandidates(candidates),
    presentedKeys: presented,
  });
}

const cand = (entries) => new Map(entries.map(([r, c, digits]) => [P(r, c), new Set(digits)]));

// Stub fixtures for the wing techniques.

/**
 * XY-Wing: pivot (0,0){1,2}, wing1 (0,4){1,3} (row-visible), wing2
 * (4,0){2,3} (column-visible) → x=1, y=2, z=3; (4,4){3,8,9} sees both
 * wings and holds z.
 */
const xyWingStub = () =>
  cand([
    [0, 0, [1, 2]],
    [0, 4, [1, 3]],
    [4, 0, [2, 3]],
    [4, 4, [3, 8, 9]],
  ]);

/**
 * XYZ-Wing: pivot (0,0){1,2,3}, wing1 (0,4){1,3}, wing2 (2,1){2,3} →
 * z=3 (x=1, y=2); (0,1){3,7,8} sees pivot (row), wing1 (row) and wing2
 * (block) and holds z.
 */
const xyzWingStub = () =>
  cand([
    [0, 0, [1, 2, 3]],
    [0, 1, [3, 7, 8]],
    [0, 4, [1, 3]],
    [2, 1, [2, 3]],
  ]);

/**
 * W-Wing: bi-value cells (0,0){1,2} and (4,4){1,2} (not mutually
 * visible); strong link on 1 in ROW 8 at (8,0) (sees only cell1 via col
 * 0) and (8,4) (sees only cell2 via col 4); (0,4){2,5,6} sees both cells
 * and holds the elimination candidate 2.
 */
const wWingStub = () =>
  cand([
    [0, 0, [1, 2]],
    [0, 4, [2, 5, 6]],
    [4, 4, [1, 2]],
    [8, 0, [1, 4, 5]],
    [8, 4, [1, 6, 7]],
  ]);

/**
 * W-Wing with a COLUMN strong link: bi-value cells (0,0){1,2} and
 * (4,4){1,2}; the link on 1 lives in COLUMN 8 — (0,8) sees only cell1
 * (row 0) and (4,8) sees only cell2 (row 4). No row/earlier-column link
 * on 1 exists, so the column scan is what fires. (0,4){2,5,6} sees both
 * cells and holds the elimination candidate 2. Key suffix `_c8`.
 */
const wWingColumnStub = () =>
  cand([
    [0, 0, [1, 2]],
    [4, 4, [1, 2]],
    [0, 4, [2, 5, 6]],
    [0, 8, [1, 3, 4]],
    [4, 8, [1, 6, 7]],
  ]);

/**
 * W-Wing with a BLOCK strong link: bi-value cells (0,0){1,2} and
 * (5,5){1,2}; the link on 1 lives in BLOCK 3 — (3,0) sees only cell1
 * (column 0) and (5,2) sees only cell2 (row 5). No row/column link on 1
 * forms a valid strong link, so the block scan is what fires.
 * (0,5){2,7,8} sees both cells and holds the elimination candidate 2.
 * Key suffix `_b3`.
 */
const wWingBlockStub = () =>
  cand([
    [0, 0, [1, 2]],
    [5, 5, [1, 2]],
    [0, 5, [2, 7, 8]],
    [3, 0, [1, 3, 4]],
    [5, 2, [1, 6, 7]],
  ]);

/** Dart Iterable.singleWhere: exactly one match, else throw. */
function singleWhere(list, pred) {
  const hits = list.filter(pred);
  assert.equal(hits.length, 1, `singleWhere: expected exactly 1 match, got ${hits.length}`);
  return hits[0];
}

// Dart Set / Map equality is unordered; node's deepStrictEqual on Set /
// Map is unordered too.
const S = (...xs) => new Set(xs);

/**
 * Test-local mirror of the app's SmartHintEngine.findHint (hint_engine.dart),
 * which the web engine deliberately does not port (engine.js uses
 * searchHint). Tries `finders` in order; the first non-null, non-presented
 * hint wins; with userNotes, findings the player already worked out are
 * temp-muted and the first of them is the fallback.
 */
function findHint({ game, candidates, presentedKeys, finders, userNotes = new Map() }) {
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

describe('findXYWing', () => {
  test('pivot (0,0){1,2}, wings (0,4){1,3}/(4,0){2,3}, z=3', () => {
    const hint = findXYWing(stubContext(xyWingStub()));
    assert.notEqual(hint, null);

    assert.equal(hint.technique, HintTechnique.xyWing);
    assert.equal(hint.dedupKey, 'XYW_p00_12_w04_w40_z3');
    assert.equal(hint.sourceUnit, null);
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // Apply: (4,4) = {3,8,9} loses 3 → rewrite notes to {8,9}.
    assert.equal(hint.apply.primaryCell, P(4, 4));
    assert.deepEqual(
      hint.apply.fills.filter((f) => f.cell === P(4, 4)),
      [],
    );
    assert.deepEqual(singleWhere(hint.apply.noteRewrites, (r) => r.cell === P(4, 4)).notes, S(8, 9));
    assert.deepEqual(hint.apply.eliminations, new Map([[P(4, 4), S(3)]]));

    const definingCells = S(P(0, 0), P(0, 4), P(4, 0));
    assert.equal(hint.steps[0].templateId, 'hint_xy_wing_step0');
    assert.deepEqual(hint.steps[0].tokens, []);
    assert.deepEqual(hint.steps[0].causeCells, definingCells);

    const xyzTokens = [
      hintToken('x', '1', HintTokenRole.cause),
      hintToken('y', '2', HintTokenRole.cause),
      hintToken('z', '3', HintTokenRole.cause),
    ];
    assert.deepEqual(hint.steps[1].tokens, xyzTokens);
    assert.deepEqual(hint.steps[1].causeCells, definingCells);
    assert.deepEqual(hint.steps[2].tokens, xyzTokens);
    assert.deepEqual(hint.steps[2].affectedCells, S(P(4, 4)));
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('presented key suppresses both wing orders (same legacy key)', () => {
    assert.equal(findXYWing(stubContext(xyWingStub(), { presented: S('XYW_p00_12_w04_w40_z3') })), null);
  });

  test('no-find with fewer than 3 bi-value cells', () => {
    assert.equal(findXYWing(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});

describe('findXYZWing', () => {
  test('pivot (0,0){1,2,3}, wings (0,4){1,3}/(2,1){2,3}, z=3', () => {
    const hint = findXYZWing(stubContext(xyzWingStub()));
    assert.notEqual(hint, null);

    assert.equal(hint.technique, HintTechnique.xyzWing);
    assert.equal(hint.dedupKey, 'XYZW_p00_123_w04_w21_z3');
    assert.equal(hint.sourceUnit, null);
    assert.equal(hint.stepCount, 3);

    // Apply: (0,1) = {3,7,8} loses 3 → rewrite notes to {7,8}.
    assert.equal(hint.apply.primaryCell, P(0, 1));
    assert.deepEqual(singleWhere(hint.apply.noteRewrites, (r) => r.cell === P(0, 1)).notes, S(7, 8));
    assert.deepEqual(hint.apply.eliminations, new Map([[P(0, 1), S(3)]]));

    const definingCells = S(P(0, 0), P(0, 4), P(2, 1));
    assert.equal(hint.steps[0].templateId, 'hint_xyz_wing_step0');
    assert.deepEqual(hint.steps[0].causeCells, definingCells);
    assert.deepEqual(hint.steps[1].tokens, [
      hintToken('x', '1', HintTokenRole.cause),
      hintToken('y', '2', HintTokenRole.cause),
      hintToken('z', '3', HintTokenRole.cause),
    ]);
    assert.deepEqual(hint.steps[2].tokens, [hintToken('z', '3', HintTokenRole.cause)]);
    assert.deepEqual(hint.steps[2].affectedCells, S(P(0, 1)));
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test(
    'presented key suppresses it; the tri-value (0,1) cannot pivot ' + '(wings do not cover its candidates)',
    () => {
      assert.equal(findXYZWing(stubContext(xyzWingStub(), { presented: S('XYZW_p00_123_w04_w21_z3') })), null);
    },
  );

  test('no-find without a tri-value pivot', () => {
    assert.equal(findXYZWing(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});

describe('findWWing', () => {
  test('cells (0,0)/(4,4){1,2}, strong link on 1 in row 8, eliminate 2', () => {
    const hint = findWWing(stubContext(wWingStub()));
    assert.notEqual(hint, null);

    assert.equal(hint.technique, HintTechnique.wWing);
    assert.equal(hint.dedupKey, 'WW_00_44_l1_e2_r8');
    // Strong-link unit + index live on sourceUnit (legacy scene fields
    // strongLinkUnit / strongLinkIndex).
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.row, 8));
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // Apply: (0,4) = {2,5,6} loses 2 → rewrite notes to {5,6}.
    assert.equal(hint.apply.primaryCell, P(0, 4));
    assert.deepEqual(singleWhere(hint.apply.noteRewrites, (r) => r.cell === P(0, 4)).notes, S(5, 6));
    assert.deepEqual(hint.apply.eliminations, new Map([[P(0, 4), S(2)]]));

    const definingCells = S(P(0, 0), P(4, 4));
    const strongLinkCells = S(P(8, 0), P(8, 4));

    assert.equal(hint.steps[0].templateId, 'hint_w_wing_step0');
    assert.deepEqual(hint.steps[0].causeCells, definingCells);
    assert.deepEqual(hint.steps[0].targetCells, S());

    // Step 1 — strong-link cells green (targetCells, legacy
    // strongLinkPositions1/2).
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_w_wing_step1');
    assert.deepEqual(step1.tokens, [
      hintToken('linkingCandidate', '1', HintTokenRole.target),
      hintToken('eliminationCandidate', '2', HintTokenRole.cause),
      hintToken('unit', 'row', HintTokenRole.target),
    ]);
    assert.deepEqual(step1.causeCells, definingCells);
    assert.deepEqual(step1.targetCells, strongLinkCells);

    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_w_wing_step2');
    assert.deepEqual(step2.tokens, [
      hintToken('linkingCandidate', '1', HintTokenRole.target),
      hintToken('eliminationCandidate', '2', HintTokenRole.affected),
    ]);
    assert.deepEqual(step2.targetCells, strongLinkCells);
    assert.deepEqual(step2.affectedCells, S(P(0, 4)));
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test(
    'presented key skips to the next link candidate (legacy ' + 'continue quirk) — no link on 2 exists → null',
    () => {
      assert.equal(findWWing(stubContext(wWingStub(), { presented: S('WW_00_44_l1_e2_r8') })), null);
    },
  );

  test('strong link in a COLUMN: cells (0,0)/(4,4){1,2}, link 1 in ' + 'column 8, eliminate 2', () => {
    const hint = findWWing(stubContext(wWingColumnStub()));
    assert.notEqual(hint, null);

    assert.equal(hint.technique, HintTechnique.wWing);
    assert.equal(hint.dedupKey, 'WW_00_44_l1_e2_c8');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.column, 8));
    assert.equal(hint.stepCount, 3);

    // Apply: (0,4) = {2,5,6} loses 2 → rewrite notes to {5,6}.
    assert.equal(hint.apply.primaryCell, P(0, 4));
    assert.deepEqual(hint.apply.fills, []);
    assert.deepEqual(singleWhere(hint.apply.noteRewrites, (r) => r.cell === P(0, 4)).notes, S(5, 6));
    assert.deepEqual(hint.apply.eliminations, new Map([[P(0, 4), S(2)]]));

    const definingCells = S(P(0, 0), P(4, 4));
    const strongLinkCells = S(P(0, 8), P(4, 8));
    assert.deepEqual(hint.steps[1].tokens, [
      hintToken('linkingCandidate', '1', HintTokenRole.target),
      hintToken('eliminationCandidate', '2', HintTokenRole.cause),
      hintToken('unit', 'column', HintTokenRole.target),
    ]);
    assert.deepEqual(hint.steps[1].causeCells, definingCells);
    assert.deepEqual(hint.steps[1].targetCells, strongLinkCells);
    assert.deepEqual(hint.steps[2].targetCells, strongLinkCells);
    assert.deepEqual(hint.steps[2].affectedCells, S(P(0, 4)));
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('strong link in a BLOCK: cells (0,0)/(5,5){1,2}, link 1 in ' + 'block 3, eliminate 2', () => {
    const hint = findWWing(stubContext(wWingBlockStub()));
    assert.notEqual(hint, null);

    assert.equal(hint.technique, HintTechnique.wWing);
    assert.equal(hint.dedupKey, 'WW_00_55_l1_e2_b3');
    assert.deepEqual(hint.sourceUnit, unitRef(UnitType.block, 3));
    assert.equal(hint.stepCount, 3);

    // Apply: (0,5) = {2,7,8} loses 2 → rewrite notes to {7,8}.
    assert.equal(hint.apply.primaryCell, P(0, 5));
    assert.deepEqual(hint.apply.fills, []);
    assert.deepEqual(singleWhere(hint.apply.noteRewrites, (r) => r.cell === P(0, 5)).notes, S(7, 8));
    assert.deepEqual(hint.apply.eliminations, new Map([[P(0, 5), S(2)]]));

    const definingCells = S(P(0, 0), P(5, 5));
    const strongLinkCells = S(P(3, 0), P(5, 2));
    assert.deepEqual(hint.steps[1].tokens, [
      hintToken('linkingCandidate', '1', HintTokenRole.target),
      hintToken('eliminationCandidate', '2', HintTokenRole.cause),
      hintToken('unit', 'block', HintTokenRole.target),
    ]);
    assert.deepEqual(hint.steps[1].causeCells, definingCells);
    assert.deepEqual(hint.steps[1].targetCells, strongLinkCells);
    assert.deepEqual(hint.steps[2].affectedCells, S(P(0, 5)));
    assert.equal(hint.steps[2].showEliminatedNotesRemoved, true);
  });

  test('no-find with fewer than 2 bi-value cells', () => {
    assert.equal(findWWing(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});

describe('dispatcher integration', () => {
  test('all seven finders return null on a pattern-free board', () => {
    const context = contextFor(gameWithEmpties(kFixtureNone));
    assert.equal(findPointingPairsTriples(context), null);
    assert.equal(findBoxLineReduction(context), null);
    assert.equal(findXWing(context), null);
    assert.equal(findSwordfish(context), null);
    assert.equal(findXYWing(context), null);
    assert.equal(findXYZWing(context), null);
    assert.equal(findWWing(context), null);
  });

  test('engine picks pointing over BLR when both exist ' + '(legacy priority)', () => {
    // This fixture holds BOTH a pointing pair (block 3, digit 1,
    // column 1) and an independent box-line reduction (row 5, block 4,
    // digit 2) — the new BLR direction no longer mirrors pointing, so the
    // two are distinct findings on distinct cells.
    const hint = findHint({
      game: gameWithEmpties(kFixturePointingAndBlr),
      candidates: BoardCandidates,
      presentedKeys: new Set(),
      finders: [
        findPointingPairsTriples,
        findBoxLineReduction,
        findXWing,
        findSwordfish,
        findXYWing,
        findXYZWing,
        findWWing,
      ],
    });
    assert.notEqual(hint, null);
    assert.equal(hint.technique, HintTechnique.pointingPairs);
    assert.equal(hint.dedupKey, 'hint_pointing_pair_3_1_5_1_1');

    // Pointing presented → the box-line reduction is next in priority.
    const next = findHint({
      game: gameWithEmpties(kFixturePointingAndBlr),
      candidates: BoardCandidates,
      presentedKeys: S('hint_pointing_pair_3_1_5_1_1'),
      finders: [findPointingPairsTriples, findBoxLineReduction],
    });
    assert.notEqual(next, null);
    assert.equal(next.technique, HintTechnique.boxLineReduction);
    assert.equal(next.dedupKey, 'BLR_r5_b11_d2');
  });
});

describe('findSimpleColoring', () => {
  test('digit 2 singles chain (5,3)/(5,4)/(8,3), Rule-4 eliminates ' + '(5,2)', () => {
    const hint = findSimpleColoring(contextFor(gameWithEmpties(kFixtureSimpleColoring)));
    assert.notEqual(hint, null);

    assert.equal(hint.technique, HintTechnique.simpleColoring);
    // Chain cells sorted row-major in the key.
    assert.equal(hint.dedupKey, 'SC_d2_r5c3_r5c4_r8c3');
    assert.equal(hint.sourceUnit, null);
    assert.equal(hint.showsCandidateOverlay, true);
    assert.equal(hint.stepCount, 3);

    // (5,2) = {2,3,9} loses 2 → notes rewritten to {3,9} (kept).
    assert.equal(hint.apply.primaryCell, P(5, 2));
    assert.deepEqual(hint.apply.fills, []);
    assert.deepEqual(hint.apply.noteRewrites, [hintNoteRewrite(P(5, 2), S(3, 9))]);
    assert.deepEqual(hint.apply.eliminations, new Map([[P(5, 2), S(2)]]));

    const chain = S(P(5, 3), P(5, 4), P(8, 3));
    // colorA (blue = causeCells) starts at the row-major smallest cell;
    // colorB (green = targetCells) is the opposite class.
    const colorA = S(P(5, 3));
    const colorB = S(P(5, 4), P(8, 3));

    // Step 0 — whole chain washed, no colors yet.
    const step0 = hint.steps[0];
    assert.equal(step0.templateId, 'hint_simple_coloring_step0');
    assert.deepEqual(step0.tokens, [hintToken('digit', '2', HintTokenRole.digit)]);
    assert.deepEqual(step0.unitHighlightCells, chain);
    assert.deepEqual(step0.causeCells, S());
    assert.deepEqual(step0.targetCells, S());

    // Step 1 — split into the blue / green color classes.
    const step1 = hint.steps[1];
    assert.equal(step1.templateId, 'hint_simple_coloring_step1');
    assert.deepEqual(step1.unitHighlightCells, chain);
    assert.deepEqual(step1.causeCells, colorA);
    assert.deepEqual(step1.targetCells, colorB);

    // Step 2 — orange elimination, notes removed.
    const step2 = hint.steps[2];
    assert.equal(step2.templateId, 'hint_simple_coloring_step2');
    assert.deepEqual(step2.unitHighlightCells, chain);
    assert.deepEqual(step2.causeCells, colorA);
    assert.deepEqual(step2.targetCells, colorB);
    assert.deepEqual(step2.affectedCells, S(P(5, 2)));
    assert.equal(step2.showEliminatedNotesRemoved, true);
  });

  test('presented key suppresses the finding (no other chain)', () => {
    assert.equal(
      findSimpleColoring(
        contextFor(gameWithEmpties(kFixtureSimpleColoring), { presented: S('SC_d2_r5c3_r5c4_r8c3') }),
      ),
      null,
    );
  });

  test('no-find on a pattern-free board', () => {
    assert.equal(findSimpleColoring(contextFor(gameWithEmpties(kFixtureNone))), null);
  });
});
