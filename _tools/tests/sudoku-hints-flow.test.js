// Session-level smart-hint flow — port of the app's
// test/game/hints/hint_flow_test.dart (provider tests):
//   - charged ONLY when a hint is found (not found → message, no charge;
//     the budget gate only for a deliverable hint);
//   - shown-hint keys persist through save/resume and suppress a re-show;
//   - Apply runs the whole plan with no scoring and no undo entry.
// Web differences: a new install's Beginner budget is 2 (the app's test
// runs as a legacy user with 3); without ads the hint gate is 'locked';
// the app's quest-mode (event) test and the old-save rebuild branch have
// no web counterpart.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Session, memoryStorage } from '../../play/sudoku/js/engine/session.js';
import { cellAt } from '../../play/sudoku/js/engine/board.js';
import { Gate } from '../../play/sudoku/js/engine/gates.js';
import { HintTechnique, SmartHint, HintApply, hintStep, hintNoteRewrite } from '../../play/sudoku/js/engine/hints/model.js';
import { findHiddenTriples } from '../../play/sudoku/js/engine/hints/subsets.js';
import { SMART_HINT_FINDERS } from '../../play/sudoku/js/engine/hints/index.js';

const K_SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const P = (r, c) => cellAt(r, c);
const puzzleWithEmpties = (empties) => [...K_SOLUTION].map((d, i) => (empties.has(i) ? '.' : d)).join('');

const K_HIDDEN_TRIPLES_FIXTURE = new Set([
  3, 5, 6, 10, 12, 15, 17, 20, 24, 25, 26, 27, 28, 29, 34, 36, 37, 38, 39, 42, 43, 44, 48, 50, 51, 53, 55, 56, 58, 60, 62,
  64, 67, 69, 70, 71, 74, 79,
]);
// (4,4)=5 and (4,5)=3 blanked; block 4's number scan finds 3 first.
const HIDDEN_SINGLE_EMPTIES = new Set([40, 41]);

function build({ empties, storage = memoryStorage(), hintFinders, difficulty = 'Beginner', adsEnabled } = {}) {
  const s = new Session({ storage, now: () => 1_700_000_000_000, hintFinders: hintFinders || SMART_HINT_FINDERS, adsEnabled });
  s.start({ puzzle: puzzleWithEmpties(empties), solution: K_SOLUTION, difficulty });
  return s;
}

/** A canned elimination-style hint (Naked Pairs shape). */
const cannedNakedPairsHint = (apply) =>
  new SmartHint({
    technique: HintTechnique.nakedPairs,
    dedupKey: 'naked_pairs_row_0_4_6_0_2_0_3',
    showsCandidateOverlay: true,
    apply,
    steps: [
      hintStep({ templateId: 'hint_naked_pairs_step0' }),
      hintStep({ templateId: 'hint_naked_pairs_step1' }),
      hintStep({ templateId: 'hint_naked_pairs_step2', showEliminatedNotesRemoved: true }),
    ],
  });

const setOf = (...d) => new Set(d);

describe('hint flow', () => {
  test('found smart hint: charged once, presented, inputs locked, apply fills without scoring', () => {
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES });
    assert.equal(s.settings.smartHints, true, 'setting defaults on');
    assert.equal(s.hintsLeft, 2);

    const o = s.useHint();
    const active = s.activeHint;
    assert.ok(active, 'hidden single exists');
    assert.equal(o.hint, active);
    assert.equal(active.hint.technique, HintTechnique.hiddenSingle);
    assert.equal(active.hint.dedupKey, 'hidden_single_block_4_3_4_5');
    assert.equal(active.stepIndex, 0);
    assert.equal(s.hintsLeft, 1, 'charged on found');
    assert.equal(s.game.hintWasUsed, true, 'hintWasUsed set at find time');
    assert.equal(o.message, undefined);

    assert.equal(active.hint.stepCount, 3);
    s.hintNextStep();
    assert.equal(s.activeHint.stepIndex, 1);
    s.hintNextStep();
    assert.equal(s.activeHint.stepIndex, 2);
    s.hintNextStep();
    assert.equal(s.activeHint.stepIndex, 2, 'clamped');
    s.hintPrevStep();
    assert.equal(s.activeHint.stepIndex, 1);
    s.hintPrevStep();
    assert.equal(s.activeHint.stepIndex, 0);
    s.hintPrevStep();
    assert.equal(s.activeHint.stepIndex, 0, 'clamped');

    const selectedBefore = s.selected;
    s.selectCell(P(8, 8));
    assert.equal(s.selected, selectedBefore);
    s.inputDigit(5);
    assert.equal(s.game.isCellEmpty(P(4, 4)), true);

    const scoreBefore = s.game.score;
    const applied = s.applyHint();
    assert.equal(s.activeHint, null);
    assert.deepEqual(applied.fills, [P(4, 5)]);
    assert.equal(s.game.isCorrectAt(P(4, 5)), true);
    assert.equal(s.game.valueAt(P(4, 5)), 3);
    assert.equal(s.game.score, scoreBefore, 'a hint fill never scores');
    assert.equal(s.game.canUndo, false);
    assert.equal(s.won, false, '(4,4) still empty');
    assert.equal(s.selected, P(4, 5), 'selection lands on the fill');
  });

  test('not found: message, hint NOT consumed, no hint mode', () => {
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES, hintFinders: [() => null] });
    const o = s.useHint();
    assert.equal(s.activeHint, null);
    assert.equal(s.hintsLeft, 2, 'nothing charged');
    assert.equal(s.game.hintWasUsed, false);
    assert.equal(o.message, 'noSmartHints');
  });

  test('0 hints + NO findable hint: message immediately, the gate is NEVER offered', () => {
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES, hintFinders: [() => null], difficulty: 'Hard', adsEnabled: true });
    assert.equal(s.hintsLeft, 0, 'precondition: no budget');
    const o = s.useHint();
    assert.equal(o.gate, undefined, 'never sell an ad for an undeliverable hint');
    assert.equal(s.activeHint, null);
    assert.equal(o.message, 'noSmartHints');
  });

  test('0 hints + findable hint: gate offered with nothing recorded; the post-reward tap re-finds and presents it', () => {
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES, difficulty: 'Hard', adsEnabled: true });
    s.resumeClock();
    assert.equal(s.hintsLeft, 0);
    const o = s.useHint();
    assert.deepEqual(o.gate, { kind: Gate.hint, state: 'ad' });
    assert.equal(s.running, false, 'the ad gate pauses the clock');
    assert.equal(s.activeHint, null, 'nothing presents before the ad');
    assert.equal(o.message, undefined);
    assert.equal(s.hintsLeft, 0, 'nothing charged at the gate');

    s.grantHintFromReward();
    const again = s.useHint();
    assert.equal(again.gate, undefined, 'no second gate with budget in hand');
    assert.ok(s.activeHint, 'the earned hint presents');
    assert.equal(s.hintsLeft, 0, 'charged on present');
  });

  test('without ads the hint gate is locked', () => {
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES, difficulty: 'Hard' });
    const o = s.useHint();
    assert.deepEqual(o.gate, { kind: Gate.hint, state: 'locked' });
    assert.equal(o.feedback, 'warning');
    assert.equal(s.activeHint, null);
  });

  test('apply that completes the board fires the win pipeline', () => {
    const s = build({ empties: new Set([40]) });
    s.useHint();
    assert.ok(s.activeHint);
    const o = s.applyHint();
    assert.equal(s.won, true);
    assert.equal(s.activeHint, null);
    assert.ok(o.won, 'win summary returned');
    assert.equal(s.history.length, 1);
  });

  test('rewriteNotes apply replaces the affected cell notes only', () => {
    const affected = P(4, 4);
    const other = P(4, 5);
    const s = build({
      empties: HIDDEN_SINGLE_EMPTIES,
      hintFinders: [
        () =>
          cannedNakedPairsHint(
            new HintApply({
              primaryCell: affected,
              noteRewrites: [hintNoteRewrite(affected, setOf(5))],
              eliminations: new Map([[affected, setOf(4, 6)]]),
            }),
          ),
      ],
    });
    s.game.notesMode = true;
    s.selectCell(other);
    s.inputDigit(3);
    s.selectCell(affected);
    s.inputDigit(4);
    s.inputDigit(6);

    s.useHint();
    assert.ok(s.activeHint);
    s.applyHint();
    assert.equal(s.activeHint, null);
    assert.deepEqual(s.game.userNotesAt(affected), setOf(5));
    assert.deepEqual(s.game.userNotesAt(other), setOf(3), 'only the affected cell is rewritten');
    assert.equal(s.game.isCellEmpty(affected), true, 'rewriteNotes never fills');
  });

  test('2026-12: a rewrite only REMOVES from correct notes — it never adds a number the player did not have', () => {
    const cell = P(4, 4); // its number is 5
    const s = build({
      empties: HIDDEN_SINGLE_EMPTIES,
      hintFinders: [
        () =>
          cannedNakedPairsHint(
            new HintApply({
              primaryCell: cell,
              noteRewrites: [hintNoteRewrite(cell, setOf(5, 8))],
              eliminations: new Map([[cell, setOf(6)]]),
            }),
          ),
      ],
    });
    s.game.notesMode = true;
    s.selectCell(cell);
    s.inputDigit(5);
    s.inputDigit(6);
    s.useHint();
    s.applyHint();
    assert.deepEqual(s.game.userNotesAt(cell), setOf(5));
    assert.deepEqual(s.game.hintEliminations, new Map([[cell, setOf(6)]]), 'the game remembers what the hint ruled out');
  });

  test('2026-12-05: a cell noted to one number is still a hint — shown and charged', () => {
    const s = build({ empties: new Set([40]) });
    const budget = s.hintsLeft;
    s.game.notesMode = true;
    s.selectCell(P(4, 4));
    s.inputDigit(5);
    const o = s.useHint();
    const shown = s.activeHint;
    assert.ok(shown);
    assert.equal(shown.hint.apply.fills.length, 1);
    assert.equal(shown.hint.apply.fills[0].cell, P(4, 4));
    assert.equal(shown.hint.apply.fills[0].digit, 5);
    assert.equal(o.message, undefined);
    assert.equal(s.hintsLeft, budget - 1, 'charged');
  });

  test('2026-12: a resume restores what shown hints removed — Fast Notes keep those numbers out', () => {
    // The app's test uses master bank #0.
    const puzzle = '.7.2..8..2..91.....8..6.3...5.....67....9...16..4.7...96.3......2..4.7.........43';
    const solution = '576234819243918675189765324458123967732596481691487532964372158325841796817659243';
    const storage = memoryStorage();
    const first = new Session({ storage, now: () => 1, hintFinders: SMART_HINT_FINDERS });
    first.start({ puzzle, solution, difficulty: 'Master' });
    first.unlockFastNotesFromReward();
    for (let n = 0; n < 200 && first.game.hintEliminations.size < 4; n++) {
      first.hintsLeft = Math.max(first.hintsLeft, 1); // the app's debug top-up
      first.useHint();
      first.applyHint();
    }
    const remembered = first.game.hintEliminations;
    assert.ok(remembered.size > 0);
    first.persist();

    const resumed = new Session({ storage, now: () => 1, hintFinders: SMART_HINT_FINDERS });
    assert.equal(resumed.resume('normal'), true);
    const game = resumed.game;
    const rebuilt = game.hintEliminations;
    for (const [cell, digits] of remembered) {
      if (!game.isCellEmpty(cell)) continue;
      for (const d of digits) assert.ok(rebuilt.get(cell)?.has(d), `${cell}`);
      for (const d of digits) assert.equal(game.fastNotesAt(cell).has(d), false);
    }
    for (const [cell, digits] of rebuilt) assert.equal(digits.has(game.board.solutionAt(cell)), false);
    assert.deepEqual(rebuilt, remembered, 'exactly as saved');
  });

  test('dedup key persists through save/load and suppresses re-presentation without charging', () => {
    const storage = memoryStorage();
    const canned = cannedNakedPairsHint(
      new HintApply({ primaryCell: P(4, 4), noteRewrites: [hintNoteRewrite(P(4, 4), setOf(5))] }),
    );
    // Deliberately ignores presentedKeys — the search's own check must drop it.
    const finders = [() => canned];

    const first = build({ empties: HIDDEN_SINGLE_EMPTIES, storage, hintFinders: finders });
    first.useHint();
    assert.ok(first.activeHint);
    assert.equal(first.hintsLeft, 1);
    first.applyHint();
    assert.deepEqual(storage.get('asapps.sudoku.save.normal').presentedHints, {
      presentedNakedPairsHints: [canned.dedupKey],
    });

    const second = new Session({ storage, now: () => 1, hintFinders: finders });
    assert.equal(second.resume('normal'), true);
    assert.equal(second.hintsLeft, 1, 'budget round-tripped');
    const o = second.useHint();
    assert.equal(second.activeHint, null, 'the saved key suppresses it');
    assert.equal(second.hintsLeft, 1, 'suppressed → not charged');
    assert.equal(o.message, 'noSmartHints');
  });

  test('the singles keys are never saved (as in the app)', () => {
    const storage = memoryStorage();
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES, storage });
    s.useHint();
    assert.deepEqual(storage.get('asapps.sudoku.save.normal').presentedHints, {});
  });

  test('presented sets clear when a NEW game replaces the slot', () => {
    const storage = memoryStorage();
    const canned = cannedNakedPairsHint(
      new HintApply({ primaryCell: P(4, 4), noteRewrites: [hintNoteRewrite(P(4, 4), setOf(5))] }),
    );
    const first = build({ empties: HIDDEN_SINGLE_EMPTIES, storage, hintFinders: [() => canned] });
    first.useHint();
    first.applyHint();

    const second = build({ empties: HIDDEN_SINGLE_EMPTIES, storage, hintFinders: [() => canned] });
    second.useHint();
    assert.ok(second.activeHint, 'new game — dedup state reset');
    second.applyHint();
    assert.deepEqual(storage.get('asapps.sudoku.save.normal').presentedHints, {
      presentedNakedPairsHints: [canned.dedupKey],
    });
  });

  test('multi-cell apply: BOTH collapsing cells fill, the rewrite cell is replaced, untouched notes are restored, and the selection ends on the last fill', () => {
    const s = build({ empties: K_HIDDEN_TRIPLES_FIXTURE, hintFinders: [findHiddenTriples] });
    const rewriteCell = P(7, 1);
    const untouched = P(0, 3);
    s.game.notesMode = true;
    s.selectCell(rewriteCell);
    s.inputDigit(3);
    s.selectCell(untouched);
    s.inputDigit(7);
    s.game.notesMode = false;

    s.useHint();
    const apply = s.activeHint.hint.apply;
    assert.equal(s.activeHint.hint.technique, HintTechnique.hiddenTriples);
    const fills = apply.fills.map((f) => [f.cell, f.digit]).sort((a, b) => a[0] - b[0]);
    assert.deepEqual(fills, [
      [P(6, 2), 1],
      [P(8, 2), 5],
    ]);
    assert.equal(apply.noteRewrites.length, 1);
    assert.equal(apply.noteRewrites[0].cell, P(7, 1));
    assert.deepEqual(apply.noteRewrites[0].notes, setOf(5, 8));

    s.applyHint();
    assert.equal(s.activeHint, null);
    assert.equal(s.game.valueAt(P(6, 2)), 1);
    assert.equal(s.game.isCorrectAt(P(6, 2)), true);
    assert.equal(s.game.valueAt(P(8, 2)), 5);
    assert.equal(s.game.isCorrectAt(P(8, 2)), true);
    assert.equal(s.game.score, 0, 'apply never scores');
    // {3} replaced by {5,8}; the (8,2)=5 fill then purged the 5 from its block-peer.
    assert.deepEqual(s.game.userNotesAt(rewriteCell), setOf(8));
    assert.deepEqual(s.game.userNotesAt(untouched), setOf(7));
    assert.equal(s.selected, apply.fills[apply.fills.length - 1].cell);
    assert.equal(s.selected, P(8, 2));
  });

  test('elimination apply is VISIBLE with Fast Notes ON: the rewrite is written through to the fast layer minus the digits its own fills purged', () => {
    const s = build({ empties: K_HIDDEN_TRIPLES_FIXTURE, hintFinders: [findHiddenTriples] });
    s.game.setFastNotesOn(true);
    s.useHint();
    const rewriteCell = P(7, 1);
    assert.equal(s.activeHint.hint.apply.noteRewrites[0].cell, rewriteCell);
    assert.deepEqual(s.activeHint.hint.apply.noteRewrites[0].notes, setOf(5, 8));
    assert.deepEqual(s.game.fastNotesAt(rewriteCell), setOf(5, 6, 8));

    s.applyHint();
    assert.deepEqual(s.game.fastNotesAt(rewriteCell), setOf(8));
    assert.deepEqual(s.game.userNotesAt(rewriteCell), setOf(8));
  });

  test('an active hint blocks every board intent; apply clears it', () => {
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES });
    s.game.notesMode = true;
    s.selectCell(P(4, 4));
    s.inputDigit(2);
    s.game.notesMode = false;
    assert.equal(s.game.canUndo, true);
    const selectedBefore = s.selected;

    s.useHint();
    assert.equal(s.hintActive, true);
    const hintsBefore = s.hintsLeft;
    s.selectCell(P(8, 8));
    assert.equal(s.selected, selectedBefore);
    s.inputDigit(5);
    assert.equal(s.game.isCellEmpty(P(4, 4)), true, 'inputDigit blocked');
    s.erase();
    assert.deepEqual(s.game.userNotesAt(P(4, 4)), setOf(2), 'erase blocked');
    s.useHint();
    assert.equal(s.hintsLeft, hintsBefore, 're-entry blocked');
    s.undo();
    assert.equal(s.game.canUndo, true, 'undo gated during a hint');
    assert.deepEqual(s.game.userNotesAt(P(4, 4)), setOf(2));
    assert.equal(s.selected, selectedBefore);

    s.applyHint();
    assert.equal(s.hintActive, false, 'apply clears the hint');
  });
});

describe('web: saves and open hints', () => {
  test('a hint open when the page closed comes back on resume without a second charge (and no refund to farm)', () => {
    const storage = memoryStorage();
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES, storage });
    s.useHint();
    assert.equal(s.hintsLeft, 1);
    const key = s.activeHint.hint.dedupKey;
    // the page closes with the sheet open — twice
    for (let n = 0; n < 2; n++) {
      const again = new Session({ storage, now: () => 1, hintFinders: SMART_HINT_FINDERS });
      assert.equal(again.resume('normal'), true);
      assert.equal(again.hintsLeft, 1, 'no refund');
      assert.equal(again.reopenHintKey, key);
      again.useHint();
      assert.equal(again.activeHint.hint.dedupKey, key, 'the same hint comes back');
      assert.equal(again.hintsLeft, 1, 'not charged again');
    }
  });

  test('the free re-open applies only to that hint, and even with no hints left', () => {
    const storage = memoryStorage();
    const s = build({ empties: K_HIDDEN_TRIPLES_FIXTURE, storage, difficulty: 'Easy' });
    s.useHint(); // Easy: the only free hint
    assert.equal(s.hintsLeft, 0);
    const again = new Session({ storage, now: () => 1, hintFinders: SMART_HINT_FINDERS });
    again.resume('normal');
    const o = again.useHint();
    assert.equal(o.gate, undefined, 'the paid hint re-opens, no gate');
    assert.ok(again.activeHint);
    again.applyHint();
    const next = again.useHint();
    assert.ok(next.gate, 'the next hint is gated again');
  });

  test('a corrupt save is dropped instead of loading a broken game', () => {
    const storage = memoryStorage();
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES, storage });
    s.persist();
    const save = storage.get('asapps.sudoku.save.normal');
    for (const corrupt of [
      { ...save, game: { ...save.game, filled: [] } },
      { ...save, game: { ...save.game, mistakes: undefined } },
      { ...save, elapsed: '12' },
      { ...save, difficulty: 'Impossible' },
    ]) {
      storage.set('asapps.sudoku.save.normal', corrupt);
      const fresh = new Session({ storage, now: () => 1, hintFinders: SMART_HINT_FINDERS });
      assert.equal(fresh.resume('normal'), false);
      assert.equal(storage.get('asapps.sudoku.save.normal'), null, 'dropped');
    }
  });
});

describe('finders load after first paint', () => {
  test('before setHintFinders the hint button reports pending and charges nothing', () => {
    const s = new Session({ storage: memoryStorage(), now: () => 1 });
    s.start({ puzzle: puzzleWithEmpties(HIDDEN_SINGLE_EMPTIES), solution: K_SOLUTION, difficulty: 'Beginner' });
    assert.deepEqual(s.useHint(), { feedback: null, pending: true });
    assert.equal(s.hintsLeft, 2);
    s.setHintFinders(SMART_HINT_FINDERS);
    assert.ok(s.useHint().hint);
  });
});

describe('Smart Hints off: the plain reveal', () => {
  test('fills the selected empty cell with its answer, as a given; no score, no undo', () => {
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES });
    s.settings.smartHints = false;
    s.selectCell(P(4, 4));
    const o = s.useHint();
    assert.equal(o.revealed, P(4, 4));
    assert.equal(s.game.valueAt(P(4, 4)), 5);
    assert.equal(s.isRevealed(P(4, 4)), true);
    assert.equal(s.hintsLeft, 1);
    assert.equal(s.game.score, 0);
    assert.equal(s.game.canUndo, false);
    assert.equal(s.game.hintWasUsed, true);
  });

  test('an occupied cell asks for an empty one; no budget → the gate', () => {
    const s = build({ empties: HIDDEN_SINGLE_EMPTIES, difficulty: 'Hard' });
    s.settings.smartHints = false;
    s.selectCell(P(0, 0));
    assert.deepEqual(s.useHint(), { feedback: 'warning', message: 'selectEmptyCell' });
    s.selectCell(P(4, 4));
    assert.deepEqual(s.useHint().gate, { kind: Gate.hint, state: 'locked' });
  });
});
