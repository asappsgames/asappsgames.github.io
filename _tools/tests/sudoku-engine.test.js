// Port of the Flutter app's test/game/engine_test.dart,
// clear_all_notes_test.dart and notes_on_wrong_entry_test.dart — same
// puzzle, same cases, same expectations — plus colouring and save/restore
// round-trip checks for the web build.
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Board, ALL_CELLS, blockOf, rowPeers, colPeers, blockPeers, cellAt } from '../../play/sudoku/js/engine/board.js';
import { Game, Placement, NoteToggle, Erase, Undo } from '../../play/sudoku/js/engine/game.js';
import * as S from '../../play/sudoku/js/engine/scoring.js';

const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const PUZZLE = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';

const P = (r, c) => cellAt(r, c);
const newGame = ({ difficulty = 'Beginner', allowedMistakes = 3, hasUnlimitedUndos = false } = {}) =>
  new Game(Board.fromStrings(PUZZLE, SOLUTION), { difficulty, allowedMistakes, hasUnlimitedUndos });
const set = (s) => [...s].sort((a, b) => a - b);
const eqSet = (actual, expected, msg) => assert.deepEqual(set(actual), [...expected].sort((a, b) => a - b), msg);

function fillRow(game, row, except = []) {
  for (let col = 0; col < 9; col++) {
    const i = P(row, col);
    if (except.includes(col) || !game.isCellEmpty(i)) continue;
    assert.equal(game.place(i, game.board.solutionAt(i)).status, Placement.correct);
  }
}

describe('cells', () => {
  test('blockIndex is row-major 0-8', () => {
    assert.equal(blockOf(P(0, 0)), 0);
    assert.equal(blockOf(P(2, 8)), 2);
    assert.equal(blockOf(P(4, 4)), 4);
    assert.equal(blockOf(P(8, 0)), 6);
    assert.equal(blockOf(P(6, 8)), 8);
  });
  test('81 unique cells', () => {
    assert.equal(ALL_CELLS.length, 81);
    assert.equal(new Set(ALL_CELLS).size, 81);
  });
});

describe('Board construction/validation', () => {
  test('parses givens and solution', () => {
    const b = Board.fromStrings(PUZZLE, SOLUTION);
    assert.equal(b.givens.size, 30);
    assert.equal(b.solution.length, 81);
    assert.equal(b.isGiven(P(0, 0)), true);
    assert.equal(b.isGiven(P(0, 2)), false);
    assert.equal(b.solutionAt(P(0, 2)), 4);
    assert.equal(b.puzzleString(), PUZZLE);
    assert.equal(b.solutionString(), SOLUTION);
  });
  test('rejects wrong lengths', () => {
    assert.throws(() => Board.fromStrings('123', SOLUTION));
    assert.throws(() => Board.fromStrings(PUZZLE, '123'));
  });
  test('rejects invalid characters', () => {
    assert.throws(() => Board.fromStrings('x' + PUZZLE.slice(1), SOLUTION));
    assert.throws(() => Board.fromStrings(PUZZLE, '0' + SOLUTION.slice(1)));
  });
  test('rejects a given that contradicts the solution', () => {
    assert.throws(() => Board.fromStrings('6' + PUZZLE.slice(1), SOLUTION));
  });
  test('rejects an invalid solved grid', () => {
    const bad = SOLUTION.slice(0, 2) + '5' + SOLUTION.slice(3);
    assert.throws(() => Board.fromStrings(PUZZLE, bad));
  });
  test('row/col/block peers return the 9 unit cells', () => {
    const i = P(4, 7);
    assert.equal(rowPeers(i).length, 9);
    assert.ok(rowPeers(i).every((c) => Math.floor(c / 9) === 4));
    assert.ok(colPeers(i).every((c) => c % 9 === 7));
    assert.ok(blockPeers(i).every((c) => blockOf(c) === blockOf(i)));
  });
});

describe('candidates', () => {
  test('derived from placed digits', () => {
    const b = Board.fromStrings(PUZZLE, SOLUTION);
    eqSet(b.candidatesFor(P(0, 2), b.givens), [1, 2, 4]);
  });
  test('already-placed cell → empty set', () => {
    const b = Board.fromStrings(PUZZLE, SOLUTION);
    assert.equal(b.candidatesFor(P(0, 0), b.givens).size, 0);
  });
});

describe('new game state', () => {
  test('givens seeded into filled, undo/mistake defaults', () => {
    const g = newGame();
    assert.equal(g.filled.size, 30);
    assert.equal(g.score, 0);
    assert.equal(g.mistakes, 0);
    assert.equal(g.allowedMistakes, 3);
    assert.equal(g.freeUndosRemaining, 5);
    assert.equal(g.currentStreak, 0);
    assert.equal(g.isWon, false);
    assert.equal(g.canUndo, false);
  });
});

describe('place — correct', () => {
  test('scores the exact legacy amount and updates state', () => {
    const g = newGame();
    const r = g.place(P(0, 2), 4);
    assert.equal(r.status, Placement.correct);
    assert.equal(r.moveScore, 390);
    assert.equal(r.completionBonus, 0);
    assert.equal(r.scoreDelta, 390);
    assert.equal(r.streakAfter, 1);
    assert.equal(r.wonAfter, false);
    assert.equal(g.score, 390);
    assert.equal(g.filled.get(P(0, 2)), 4);
    assert.equal(g.currentStreak, 1);
  });
  test('speed tier reflects ticked scoring timer, then resets', () => {
    const g = newGame();
    g.tickScoringTimer(); g.tickScoringTimer(); g.tickScoringTimer();
    assert.equal(g.scoringTimer, 3);
    const r = g.place(P(0, 2), 4);
    assert.equal(r.breakdown.speedMultiplier, 2.5);
    assert.equal(g.scoringTimer, 0);
  });
});

describe('place — wrong', () => {
  test('counts a mistake, resets streak, entry overwritable', () => {
    const g = newGame();
    g.place(P(0, 2), 4);
    const w = g.place(P(0, 8), 4);
    assert.equal(w.status, Placement.wrong);
    assert.equal(w.mistakesAfter, 1);
    assert.equal(w.streakAfter, 0);
    assert.equal(w.scoreDelta, 0);
    assert.equal(g.wrong.get(P(0, 8)), 4);
    assert.equal(g.isWrongAt(P(0, 8)), true);
    const fixed = g.place(P(0, 8), 2);
    assert.equal(fixed.status, Placement.correct);
    assert.equal(g.wrong.has(P(0, 8)), false);
    assert.equal(g.filled.get(P(0, 8)), 2);
    assert.equal(g.mistakes, 1);
  });
  test('re-entering the SAME wrong digit counts another mistake (quirk)', () => {
    const g = newGame();
    g.place(P(0, 8), 4);
    g.place(P(0, 8), 4);
    assert.equal(g.mistakes, 2);
  });
  test('does NOT reset the scoring timer (legacy quirk)', () => {
    const g = newGame();
    g.tickScoringTimer(); g.tickScoringTimer();
    g.place(P(0, 8), 4);
    assert.equal(g.scoringTimer, 2);
  });
  test('clears user notes in the cell (empty-cell path only)', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 2);
    g.place(P(0, 8), 4);
    assert.equal(g.userNotesAt(P(0, 8)).size, 0);
  });
  test('mistake limit flags', () => {
    const g = newGame();
    g.place(P(0, 8), 4);
    g.place(P(0, 6), 4);
    assert.equal(g.isAtMistakeLimit, false);
    g.place(P(0, 7), 4);
    assert.equal(g.isAtMistakeLimit, true);
    assert.equal(g.isOverMistakeLimit, false);
    g.place(P(0, 5), 4);
    assert.equal(g.isOverMistakeLimit, true);
  });
});

describe('place — rejections', () => {
  test('given cell → rejectedPrefilled, no undo entry', () => {
    const g = newGame();
    assert.equal(g.place(P(0, 0), 5).status, Placement.rejectedPrefilled);
    assert.equal(g.mistakes, 0);
    assert.equal(g.canUndo, false);
  });
  test('already-correct cell → rejectedAlreadyCorrect', () => {
    const g = newGame();
    g.place(P(0, 2), 4);
    assert.equal(g.place(P(0, 2), 1).status, Placement.rejectedAlreadyCorrect);
    assert.equal(g.mistakes, 0);
    assert.equal(g.filled.get(P(0, 2)), 4);
    assert.equal(g.undoStack.length, 1);
  });
  test('digit out of range throws', () => {
    assert.throws(() => newGame().place(P(0, 2), 0), RangeError);
    assert.throws(() => newGame().place(P(0, 2), 10), RangeError);
  });
});

describe('user notes', () => {
  test('toggle add/remove', () => {
    const g = newGame();
    assert.equal(g.toggleNote(P(0, 8), 4), NoteToggle.added);
    eqSet(g.userNotesAt(P(0, 8)), [4]);
    assert.equal(g.toggleNote(P(0, 8), 4), NoteToggle.removed);
    assert.equal(g.userNotesAt(P(0, 8)).size, 0);
  });
  test('rejected on non-empty cells', () => {
    const g = newGame();
    assert.equal(g.toggleNote(P(0, 0), 4), NoteToggle.rejectedCellNotEmpty);
    g.place(P(0, 8), 4);
    assert.equal(g.toggleNote(P(0, 8), 4), NoteToggle.rejectedCellNotEmpty);
  });
  test('correct placement auto-erases same-digit notes in row/col/block', () => {
    const g = newGame();
    g.toggleNote(P(0, 2), 1);
    g.toggleNote(P(0, 8), 4);
    g.toggleNote(P(0, 8), 5);
    g.toggleNote(P(4, 2), 4);
    g.toggleNote(P(1, 1), 4);
    g.toggleNote(P(5, 5), 4);
    g.place(P(0, 2), 4);
    assert.equal(g.userNotesAt(P(0, 2)).size, 0);
    eqSet(g.userNotesAt(P(0, 8)), [5]);
    assert.equal(g.userNotesAt(P(4, 2)).size, 0);
    assert.equal(g.userNotesAt(P(1, 1)).size, 0);
    eqSet(g.userNotesAt(P(5, 5)), [4]);
  });
});

describe('fast notes', () => {
  test('enabling generates full candidates for empty cells', () => {
    const g = newGame();
    g.setFastNotesOn(true);
    assert.equal(g.fastNotesOn, true);
    eqSet(g.fastNotesAt(P(0, 2)), [1, 2, 4]);
    assert.equal(g.fastNotesAt(P(0, 0)).size, 0);
  });
  test('kept separate from user notes', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 4);
    g.setFastNotesOn(true);
    eqSet(g.userNotesAt(P(0, 8)), [4]);
    g.toggleNote(P(0, 8), 8);
    eqSet(g.fastNotesAt(P(0, 8)), [2, 4]);
    eqSet(g.userNotesAt(P(0, 8)), [4]);
  });
  test('auto-maintained after a correct placement', () => {
    const g = newGame();
    g.setFastNotesOn(true);
    eqSet(g.fastNotesAt(P(0, 8)), [2, 4, 8]);
    assert.ok(g.fastNotesAt(P(1, 1)).has(4));
    g.place(P(0, 2), 4);
    assert.equal(g.fastNotesAt(P(0, 2)).size, 0);
    eqSet(g.fastNotesAt(P(0, 8)), [2, 8]);
    assert.equal(g.fastNotesAt(P(1, 1)).has(4), false);
  });
  test('not maintained while off; regenerated on re-enable', () => {
    const g = newGame();
    g.setFastNotesOn(true);
    g.setFastNotesOn(false);
    g.place(P(0, 2), 4);
    g.setFastNotesOn(true);
    assert.equal(g.fastNotesAt(P(0, 2)).size, 0);
    eqSet(g.fastNotesAt(P(0, 8)), [2, 8]);
  });
  test('hint eliminations stay out of regenerated fast notes', () => {
    const g = newGame();
    g.rememberHintEliminations(new Map([[P(0, 8), new Set([8])]]));
    g.setFastNotesOn(true);
    eqSet(g.fastNotesAt(P(0, 8)), [2, 4]);
  });
});

describe('adopt fast notes as user notes', () => {
  test('promotes the displayed candidates and leaves fast-notes mode', () => {
    const g = newGame();
    g.setFastNotesOn(true);
    const shown = g.fastNotesAt(P(0, 2));
    eqSet(shown, [1, 2, 4]);
    g.adoptFastNotesAsUserNotes();
    assert.equal(g.fastNotesOn, false);
    eqSet(g.userNotesAt(P(0, 2)), shown);
    assert.equal(g.fastNotesAt(P(0, 2)).size, 0);
  });
  test('preserves existing user notes — seeds only when the layer is empty', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 9);
    g.setFastNotesOn(true);
    eqSet(g.fastNotesAt(P(0, 8)), [2, 4, 8]);
    g.adoptFastNotesAsUserNotes();
    assert.equal(g.fastNotesOn, false);
    eqSet(g.userNotesAt(P(0, 8)), [9]);
    assert.equal(g.userNotesAt(P(0, 2)).size, 0);
  });
  test('round-trip does NOT resurrect crossed-off candidates', () => {
    const g = newGame();
    g.setFastNotesOn(true);
    g.adoptFastNotesAsUserNotes();
    eqSet(g.userNotesAt(P(0, 8)), [2, 4, 8]);
    g.toggleNote(P(0, 8), 2);
    eqSet(g.userNotesAt(P(0, 8)), [4, 8]);
    g.setFastNotesOn(true);
    eqSet(g.fastNotesAt(P(0, 8)), [2, 4, 8]);
    g.adoptFastNotesAsUserNotes();
    eqSet(g.userNotesAt(P(0, 8)), [4, 8]);
  });
  test('adopted notes are durable across a later placement', () => {
    const g = newGame();
    g.setFastNotesOn(true);
    g.adoptFastNotesAsUserNotes();
    g.toggleNote(P(0, 8), 2);
    eqSet(g.userNotesAt(P(0, 8)), [4, 8]);
    g.place(P(8, 0), 3);
    eqSet(g.userNotesAt(P(0, 8)), [4, 8]);
  });
  test('undo after adoption reverses the note in the (now) user layer', () => {
    const g = newGame({ hasUnlimitedUndos: true });
    g.setFastNotesOn(true);
    g.toggleNote(P(0, 8), 5);
    g.adoptFastNotesAsUserNotes();
    assert.ok(g.userNotesAt(P(0, 8)).has(5));
    g.undo();
    assert.equal(g.userNotesAt(P(0, 8)).has(5), false);
  });
  test('no-op when fast notes are already off', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 4);
    g.adoptFastNotesAsUserNotes();
    assert.equal(g.fastNotesOn, false);
    eqSet(g.userNotesAt(P(0, 8)), [4]);
  });
  test('restore forces Notes OFF when a save has both flags on', () => {
    const src = newGame();
    const data = { ...src.toJSON(), notesMode: true, fastNotesOn: true };
    const g = Game.restore(src.board, data);
    assert.equal(g.fastNotesOn, true);
    assert.equal(g.notesMode, false);
  });
});

describe('erase', () => {
  test('empty cell with user notes → notesCleared (undoable)', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 4);
    const depth = g.undoStack.length;
    assert.equal(g.erase(P(0, 8)), Erase.notesCleared);
    assert.equal(g.userNotesAt(P(0, 8)).size, 0);
    assert.equal(g.undoStack.length, depth + 1);
  });
  test('empty cell without notes → nothingToErase, no undo entry', () => {
    const g = newGame();
    assert.equal(g.erase(P(0, 8)), Erase.nothingToErase);
    assert.equal(g.canUndo, false);
  });
  test('only the ACTIVE notes layer counts and is cleared', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 4);
    g.setFastNotesOn(true);
    assert.equal(g.erase(P(0, 8)), Erase.notesCleared);
    assert.equal(g.fastNotesAt(P(0, 8)).size, 0);
    eqSet(g.userNotesAt(P(0, 8)), [4]);
  });
  test('wrong entry → wrongCleared', () => {
    const g = newGame();
    g.place(P(0, 8), 4);
    assert.equal(g.erase(P(0, 8)), Erase.wrongCleared);
    assert.equal(g.wrong.has(P(0, 8)), false);
    assert.equal(g.isCellEmpty(P(0, 8)), true);
    assert.equal(g.mistakes, 1);
  });
  test('given → rejectedGiven; correct → rejectedCorrect', () => {
    const g = newGame();
    assert.equal(g.erase(P(0, 0)), Erase.rejectedGiven);
    g.place(P(0, 2), 4);
    assert.equal(g.erase(P(0, 2)), Erase.rejectedCorrect);
    assert.equal(g.filled.get(P(0, 2)), 4);
  });
});

describe('undo', () => {
  test('correct placement round-trip restores score, streak, notes', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 4);
    g.toggleNote(P(0, 2), 1);
    g.setFastNotesOn(true);
    eqSet(g.fastNotesAt(P(0, 2)), [1, 2, 4]);
    g.place(P(0, 2), 4);
    assert.equal(g.score, 390);
    assert.equal(g.currentStreak, 1);
    const r = g.undo();
    assert.equal(r.status, Undo.undone);
    assert.equal(r.action.cell, P(0, 2));
    assert.equal(g.score, 0);
    assert.equal(g.currentStreak, 0);
    assert.equal(g.filled.has(P(0, 2)), false);
    eqSet(g.userNotesAt(P(0, 2)), [1]);
    eqSet(g.userNotesAt(P(0, 8)), [4]);
    eqSet(g.fastNotesAt(P(0, 2)), [1, 2, 4]);
    assert.ok(g.fastNotesAt(P(0, 8)).has(4));
    assert.equal(g.freeUndosRemaining, 4);
  });
  test('completions are rolled back', () => {
    const g = newGame();
    fillRow(g, 0, [8]);
    assert.deepEqual(g.place(P(0, 8), 2).completedRows, [0]);
    eqSet(g.lastCompletedRows, [0]);
    g.undo();
    assert.equal(g.lastCompletedRows.size, 0);
    assert.deepEqual(g.place(P(0, 8), 2).completedRows, [0]);
  });
  test('wrong placement: mistakes are NOT refunded', () => {
    const g = newGame();
    g.place(P(0, 2), 4);
    g.place(P(0, 8), 4);
    assert.equal(g.mistakes, 1);
    g.undo();
    assert.equal(g.wrong.has(P(0, 8)), false);
    assert.equal(g.currentStreak, 1);
    assert.equal(g.score, 390);
    assert.equal(g.mistakes, 1);
  });
  test('overwrite-wrong-with-correct restores the wrong entry', () => {
    const g = newGame();
    g.place(P(0, 8), 4);
    g.place(P(0, 8), 2);
    g.undo();
    assert.equal(g.wrong.get(P(0, 8)), 4);
    assert.equal(g.filled.has(P(0, 8)), false);
  });
  test('erased wrong entry is restored', () => {
    const g = newGame();
    g.place(P(0, 8), 4);
    g.erase(P(0, 8));
    g.undo();
    assert.equal(g.wrong.get(P(0, 8)), 4);
  });
  test('note toggle undo reverses the toggle and costs an undo', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 4);
    g.undo();
    assert.equal(g.userNotesAt(P(0, 8)).size, 0);
    assert.equal(g.freeUndosRemaining, 4);
  });
  test('note toggle undo targets the CURRENT layer (legacy quirk)', () => {
    const g = newGame();
    g.toggleNote(P(0, 8), 4);
    g.setFastNotesOn(true);
    g.undo();
    eqSet(g.userNotesAt(P(0, 8)), [4]);
    eqSet(g.fastNotesAt(P(0, 8)), [2, 8]);
  });
  test('empty stack → nothingToUndo without consuming an undo', () => {
    const g = newGame();
    assert.equal(g.undo().status, Undo.nothingToUndo);
    assert.equal(g.freeUndosRemaining, 5);
  });
  test('free undos exhaust at 5; grant adds 5', () => {
    const g = newGame();
    for (let d = 1; d <= 6; d++) g.toggleNote(P(0, 8), d);
    for (let k = 0; k < 5; k++) assert.equal(g.undo().status, Undo.undone);
    assert.equal(g.freeUndosRemaining, 0);
    assert.equal(g.undo().status, Undo.needsMoreUndos);
    assert.equal(g.canUndo, true);
    g.grantAdUndos();
    assert.equal(g.freeUndosRemaining, 5);
    assert.equal(g.undo().status, Undo.undone);
  });
  test('unlimited undos never decrement the counter', () => {
    const g = newGame({ hasUnlimitedUndos: true });
    g.toggleNote(P(0, 8), 4);
    assert.equal(g.undo().status, Undo.undone);
    assert.equal(g.freeUndosRemaining, 5);
  });
  test('undo never restores a note a hint ruled out', () => {
    const g = newGame({ hasUnlimitedUndos: true });
    g.toggleNote(P(0, 8), 8);
    g.erase(P(0, 8));
    g.rememberHintEliminations(new Map([[P(0, 8), new Set([8])]]));
    g.undo();
    assert.equal(g.userNotesAt(P(0, 8)).has(8), false);
  });
});

describe('completions & bonuses', () => {
  test('completing a row pays +250', () => {
    const g = newGame();
    fillRow(g, 0, [8]);
    const before = g.score;
    const r = g.place(P(0, 8), 2);
    assert.deepEqual(r.completedRows, [0]);
    assert.deepEqual(r.completedCols, []);
    assert.deepEqual(r.completedBlocks, []);
    assert.equal(r.completionBonus, 250);
    assert.equal(g.score, before + r.moveScore + 250);
  });
  test('completing a column pays +250', () => {
    const g = newGame();
    for (const row of [2, 6, 7]) {
      const i = P(row, 0);
      assert.equal(g.place(i, g.board.solutionAt(i)).status, Placement.correct);
    }
    const before = g.score;
    const r = g.place(P(8, 0), 3);
    assert.deepEqual(r.completedCols, [0]);
    assert.deepEqual(r.completedRows, []);
    assert.deepEqual(r.completedBlocks, []);
    assert.equal(r.completionBonus, 250);
    eqSet(g.lastCompletedCols, [0]);
    assert.equal(g.score, before + r.moveScore + 250);
  });
  test('row + block simultaneously → (250 + 500) × 2 = 1500', () => {
    const g = newGame();
    fillRow(g, 0);
    fillRow(g, 1);
    fillRow(g, 2, [8]);
    const r = g.place(P(2, 8), 7);
    assert.deepEqual(r.completedRows, [2]);
    assert.deepEqual(r.completedBlocks, [2]);
    assert.deepEqual(r.completedCols, []);
    assert.equal(r.completionBonus, 1500);
  });
});

describe('per-digit remaining counts', () => {
  test('counts givens + correct placements only', () => {
    const g = newGame();
    assert.equal(g.remainingForDigit(5), 6);
    assert.equal(g.remainingForDigit(4), 7);
    g.place(P(0, 2), 4);
    assert.equal(g.remainingForDigit(4), 6);
    g.place(P(0, 8), 4);
    assert.equal(g.remainingForDigit(4), 6);
  });
});

describe('hint bonus & comeback', () => {
  test('+100 on first correct move after a hint, then cleared', () => {
    const g = newGame();
    g.markHintUsed();
    assert.equal(g.hintWasUsed, true);
    assert.equal(g.place(P(0, 2), 4).breakdown.hintBonus, 100);
    assert.equal(g.hintWasUsed, false);
    assert.equal(g.place(P(0, 3), 6).breakdown.hintBonus, 0);
  });
  test('continueAfterAd: +1 life, +200, comeback ×1.5 for one move', () => {
    const g = newGame();
    g.place(P(0, 8), 4);
    g.place(P(0, 6), 4);
    g.place(P(0, 7), 4);
    assert.equal(g.isAtMistakeLimit, true);
    const before = g.score;
    g.continueAfterAd();
    assert.equal(g.allowedMistakes, 4);
    assert.equal(g.score, before + 200);
    assert.equal(g.comebackActive, true);
    assert.equal(g.comebackMovesRemaining, 1);
    const boosted = g.place(P(0, 2), 4);
    assert.equal(boosted.breakdown.comebackApplied, true);
    assert.ok(boosted.breakdown.comebackBonus > 0);
    assert.equal(g.comebackActive, false);
    assert.equal(g.place(P(0, 3), 6).breakdown.comebackApplied, false);
  });
});

describe('win & auto-complete', () => {
  test('win when all 81 cells are correct', () => {
    const g = newGame();
    let last = null;
    for (const i of ALL_CELLS) {
      if (!g.isCellEmpty(i)) continue;
      last = g.place(i, g.board.solutionAt(i));
    }
    assert.equal(last.wonAfter, true);
    assert.equal(g.isWon, true);
    assert.equal(g.filled.size, 81);
    assert.equal(g.mistakes, 0);
    assert.equal(S.finalScore({ score: g.score, difficulty: g.config.difficulty, mistakes: g.mistakes }), g.score);
  });
  test('autoCompleteDigit only when exactly one digit type remains', () => {
    const g = newGame();
    assert.equal(g.autoCompleteDigit(), null);
    for (const i of ALL_CELLS) {
      if (!g.isCellEmpty(i) || g.board.solutionAt(i) === 1) continue;
      g.place(i, g.board.solutionAt(i));
    }
    assert.equal(g.autoCompleteDigit(), 1);
    assert.equal(g.unfilledCells.length, 6);
  });
  test('autoCompleteFill adds no score and no undo entries', () => {
    const g = newGame();
    for (const i of ALL_CELLS) {
      if (!g.isCellEmpty(i) || g.board.solutionAt(i) === 1) continue;
      g.place(i, g.board.solutionAt(i));
    }
    const before = g.score;
    const depth = g.undoStack.length;
    let won = false;
    for (const i of g.unfilledCells) won = g.autoCompleteFill(i);
    assert.equal(won, true);
    assert.equal(g.isWon, true);
    assert.equal(g.score, before);
    assert.equal(g.undoStack.length, depth);
  });
});

describe('clear all notes (hold Erase)', () => {
  const a = P(0, 2), b = P(0, 3), c = P(8, 0);
  const unl = () => newGame({ hasUnlimitedUndos: true });
  test('clears every user note as one undo entry and undo restores all', () => {
    const g = unl();
    assert.equal(g.hasAnyUserNotes, false);
    g.toggleNote(a, 1); g.toggleNote(a, 4); g.toggleNote(b, 6); g.toggleNote(c, 3);
    assert.equal(g.hasAnyUserNotes, true);
    const score = g.score, streak = g.currentStreak;
    assert.equal(g.clearAllUserNotes(), true);
    for (const x of [a, b, c]) assert.equal(g.userNotesAt(x).size, 0);
    assert.equal(g.hasAnyUserNotes, false);
    assert.equal(g.score, score);
    assert.equal(g.currentStreak, streak);
    const r = g.undo();
    assert.equal(r.status, Undo.undone);
    eqSet(g.userNotesAt(a), [1, 4]);
    eqSet(g.userNotesAt(b), [6]);
    eqSet(g.userNotesAt(c), [3]);
    assert.equal(r.action.cell, a);
    for (let k = 0; k < 4; k++) assert.equal(g.undo().status, Undo.undone);
    assert.equal(g.undo().status, Undo.nothingToUndo);
  });
  test('tap-to-undo takes the clear back for free while it is the newest move', () => {
    const g = unl();
    assert.equal(g.undoClearAllNotes(), false);
    g.toggleNote(a, 4); g.toggleNote(c, 3);
    assert.equal(g.clearAllUserNotes(), true);
    assert.equal(g.undoClearAllNotes(), true);
    eqSet(g.userNotesAt(a), [4]);
    eqSet(g.userNotesAt(c), [3]);
    assert.equal(g.undo().status, Undo.undone);
    assert.equal(g.undo().status, Undo.undone);
    assert.equal(g.undo().status, Undo.nothingToUndo);
    g.toggleNote(a, 4);
    assert.equal(g.clearAllUserNotes(), true);
    assert.equal(g.toggleNote(b, 6), NoteToggle.added);
    assert.equal(g.undoClearAllNotes(), false);
    assert.equal(g.userNotesAt(a).size, 0);
  });
  test('nothing to clear pushes nothing', () => {
    const g = unl();
    assert.equal(g.clearAllUserNotes(), false);
    assert.equal(g.undo().status, Undo.nothingToUndo);
  });
  test('undo after a hint filled the anchor keeps the digit and restores the rest', () => {
    const g = unl();
    g.toggleNote(a, 4); g.toggleNote(c, 3);
    assert.equal(g.clearAllUserNotes(), true);
    g.autoCompleteFill(a);
    assert.equal(g.undo().status, Undo.undone);
    assert.equal(g.isCorrectAt(a), true);
    assert.equal(g.userNotesAt(a).size, 0);
    eqSet(g.userNotesAt(c), [3]);
  });
  test('fast notes are never touched', () => {
    const g = unl();
    g.toggleNote(a, 4);
    g.setFastNotesOn(true);
    const fast = g.fastNotesAt(b);
    assert.ok(fast.size > 0);
    assert.equal(g.clearAllUserNotes(), true);
    eqSet(g.fastNotesAt(b), fast);
    assert.equal(g.userNotesAt(a).size, 0);
    g.setFastNotesOn(false);
    assert.equal(g.undo().status, Undo.undone);
    eqSet(g.userNotesAt(a), [4]);
  });
});

describe('notes on a wrong entry', () => {
  const cell = P(0, 8); // solution 2
  const unl = () => newGame({ hasUnlimitedUndos: true });
  test('swaps the wrong entry for the note; score, streak and mistakes stay', () => {
    const g = unl();
    assert.equal(g.place(cell, 4).status, Placement.wrong);
    const mistakes = g.mistakes, score = g.score, streak = g.currentStreak, undos = g.undoStack.length;
    assert.equal(g.swapWrongForNote(cell, 2), true);
    assert.equal(g.isWrongAt(cell), false);
    assert.equal(g.isCellEmpty(cell), true);
    eqSet(g.userNotesAt(cell), [2]);
    assert.equal(g.mistakes, mistakes);
    assert.equal(g.score, score);
    assert.equal(g.currentStreak, streak);
    assert.equal(g.undoStack.length, undos + 1);
    assert.equal(g.undoStack.at(-1).swappedWrongForNote, true);
  });
  test('one undo brings the wrong entry back and takes the note away', () => {
    const g = unl();
    g.place(cell, 4);
    g.swapWrongForNote(cell, 7);
    assert.equal(g.undo().status, Undo.undone);
    assert.equal(g.isWrongAt(cell), true);
    assert.equal(g.valueAt(cell), 4);
    assert.equal(g.userNotesAt(cell).size, 0);
  });
  test('later note toggles undo first, then the swap', () => {
    const g = unl();
    g.place(cell, 4);
    g.swapWrongForNote(cell, 7);
    assert.equal(g.toggleNote(cell, 9), NoteToggle.added);
    eqSet(g.userNotesAt(cell), [7, 9]);
    g.undo();
    eqSet(g.userNotesAt(cell), [7]);
    g.undo();
    assert.equal(g.valueAt(cell), 4);
    assert.equal(g.userNotesAt(cell).size, 0);
  });
  test('refused on givens, solved, empty cells and while Fast Notes are on', () => {
    const g = unl();
    assert.equal(g.swapWrongForNote(P(0, 0), 3), false);
    g.place(cell, 2);
    assert.equal(g.swapWrongForNote(cell, 3), false);
    assert.equal(g.valueAt(cell), 2);
    assert.equal(g.swapWrongForNote(P(0, 2), 3), false);
    const f = unl();
    f.place(cell, 4);
    f.setFastNotesOn(true);
    const undos = f.undoStack.length;
    assert.equal(f.swapWrongForNote(cell, 3), false);
    assert.equal(f.valueAt(cell), 4);
    assert.equal(f.undoStack.length, undos);
  });
});

describe('colouring', () => {
  test('paint, repaint with same colour clears, undo is free', () => {
    const g = newGame();
    assert.equal(g.paintCell(P(0, 0), 3), 3);
    assert.equal(g.colourAt(P(0, 0)), 3);
    assert.equal(g.paintCell(P(0, 0), 3), null);
    assert.equal(g.colourAt(P(0, 0)), null);
    g.undo();
    assert.equal(g.colourAt(P(0, 0)), 3);
    assert.equal(g.freeUndosRemaining, 5);
  });
  test('clearAllColours is one entry; tap-to-undo restores all', () => {
    const g = newGame();
    g.paintCell(P(4, 4), 2);
    g.paintCell(P(0, 1), 5);
    assert.equal(g.clearAllColours(), true);
    assert.equal(g.hasAnyColours, false);
    assert.equal(g.undoClearAllColours(), true);
    assert.equal(g.colourAt(P(4, 4)), 2);
    assert.equal(g.colourAt(P(0, 1)), 5);
  });
  test('colour undo leaves fill and score alone', () => {
    const g = newGame();
    g.place(P(0, 2), 4);
    const score = g.score;
    g.paintCell(P(0, 2), 1);
    g.undo();
    assert.equal(g.filled.get(P(0, 2)), 4);
    assert.equal(g.score, score);
    assert.equal(g.colourAt(P(0, 2)), null);
  });
});

describe('save / restore', () => {
  test('round-trips a mid-game snapshot through JSON', () => {
    const src = newGame({ difficulty: 'Medium' });
    src.toggleNote(P(0, 8), 4);
    src.place(P(0, 2), 4);
    src.place(P(0, 6), 5); // wrong (solution 9)
    src.continueAfterAd();
    src.paintCell(P(3, 3), 7);
    src.rememberHintEliminations(new Map([[P(1, 1), new Set([4])]]));
    src.setFastNotesOn(true);
    src.tickScoringTimer();

    const data = JSON.parse(JSON.stringify(src.toJSON()));
    const board = Board.fromStrings(data.puzzle, data.solution);
    const g = Game.restore(board, data);

    assert.equal(g.score, src.score);
    assert.equal(g.mistakes, src.mistakes);
    assert.equal(g.allowedMistakes, src.allowedMistakes);
    assert.deepEqual([...g.filled], [...src.filled]);
    assert.deepEqual([...g.wrong], [...src.wrong]);
    eqSet(g.userNotesAt(P(0, 8)), src.userNotesAt(P(0, 8)));
    assert.equal(g.comebackActive, src.comebackActive);
    assert.equal(g.colourAt(P(3, 3)), 7);
    assert.equal(g.scoringTimer, 1);
    assert.equal(g.config.difficulty, 'Medium');
    assert.equal(g.fastNotesOn, true);
    assert.ok(g.fastNotesAt(P(0, 3)).size > 0);
    assert.equal(g.fastNotesAt(P(1, 1)).has(4), false, 'elimination survives restore');
    assert.equal(g.undoStack.length, src.undoStack.length);

    // Undo works on the restored stack exactly as on the source.
    const a = g.undo();
    const b = src.undo();
    assert.equal(a.status, b.status);
    assert.equal(g.colourAt(P(3, 3)), src.colourAt(P(3, 3)));
    g.undo(); src.undo();
    assert.deepEqual([...g.wrong], [...src.wrong]);
    assert.equal(g.score, src.score);
  });
});
