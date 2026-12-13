// Cases ported from the Flutter app's test/game/provider_smoke_test.dart
// (number lock, hold-to-erase, notes on a wrong entry, Fast Notes / Notes
// exclusivity) and test/game/colouring_test.dart (engine colours). Same
// puzzle as the app's tests. Streak-shield and background-clock cases come
// with phases 3 and 4.
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Session, memoryStorage } from '../../play/sudoku/js/engine/session.js';
import { Board, ALL_CELLS, cellAt } from '../../play/sudoku/js/engine/board.js';
import { Game, Undo } from '../../play/sudoku/js/engine/game.js';

const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const PUZZLE = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const P = (r, c) => cellAt(r, c);
const eqSet = (actual, expected, msg) => assert.deepEqual([...actual].sort((a, b) => a - b), [...expected].sort((a, b) => a - b), msg);

const fresh = (opts = {}) => new Session({ storage: memoryStorage(), ...opts })
  .start({ puzzle: PUZZLE, solution: SOLUTION, difficulty: 'Beginner' });
// The app's tests unlock Fast Notes with unlockFastNotesFromAd(); the web
// equivalent is the 14-day perk (or, later, the reward).
const unlockFast = (s) => s.unlockFastNotesFromReward();

describe('Fast Notes and Notes are mutually exclusive', () => {
  test('editing adopts the fast notes as durable user notes', () => {
    const s = fresh();
    const g = s.game;
    unlockFast(s);
    assert.equal(g.fastNotesOn, true);
    assert.equal(g.notesMode, false);
    const cell = P(0, 2);
    const shown = g.fastNotesAt(cell);
    assert.ok(shown.size > 0);
    s.toggleNotes();
    assert.equal(g.fastNotesOn, false, 'mutually exclusive');
    assert.equal(g.notesMode, true);
    eqSet(g.userNotesAt(cell), shown);
    s.toggleFastNotes();
    assert.equal(g.notesMode, false, 'mutually exclusive');
    assert.equal(g.fastNotesOn, true);
    eqSet(g.userNotesAt(cell), shown, 'preserved, just hidden');
  });
});

describe('hold Erase clears all notes', () => {
  const withNotes = () => {
    const s = fresh();
    s.toggleNotes();
    s.selectCell(P(0, 2)); s.inputDigit(4);
    s.selectCell(P(0, 3)); s.inputDigit(6);
    eqSet(s.game.userNotesAt(P(0, 2)), [4]);
    eqSet(s.game.userNotesAt(P(0, 3)), [6]);
    return s;
  };
  test('an early release clears nothing; a full hold clears every note and one undo restores them', () => {
    const s = withNotes();
    const g = s.game;
    assert.equal(s.beginHoldClear().start, 'run');
    // (release before completion: nothing is called on the session)
    eqSet(g.userNotesAt(P(0, 2)), [4], 'kept');
    assert.equal(s.beginHoldClear().start, 'run');
    s.completeHoldClear(false);
    assert.equal(g.userNotesAt(P(0, 2)).size, 0);
    assert.equal(g.userNotesAt(P(0, 3)).size, 0);
    assert.equal(g.hasAnyUserNotes, false);
    const undos = g.freeUndosRemaining;
    s.undo();
    eqSet(g.userNotesAt(P(0, 2)), [4]);
    eqSet(g.userNotesAt(P(0, 3)), [6]);
    assert.equal(g.freeUndosRemaining, undos - 1, 'one undo step');
  });
  test('Fast Notes turned on mid-hold clears nothing', () => {
    const s = withNotes();
    assert.equal(s.beginHoldClear().start, 'run');
    s.completeHoldClear(false);
    s.undo();
    assert.equal(s.beginHoldClear().start, 'run');
    unlockFast(s);
    s.completeHoldClear(false);
    eqSet(s.game.userNotesAt(P(0, 2)), [4], 'the completion re-checks the Fast Notes gate');
  });
  test('the cleared pill restores every note without spending an undo; a later move closes the window', () => {
    const s = withNotes();
    const g = s.game;
    s.beginHoldClear();
    s.completeHoldClear(false);
    assert.equal(g.hasAnyUserNotes, false);
    const undos = g.freeUndosRemaining;
    s.undoHoldClear(false);
    eqSet(g.userNotesAt(P(0, 2)), [4]);
    eqSet(g.userNotesAt(P(0, 3)), [6]);
    assert.equal(g.freeUndosRemaining, undos, 'free, no gate');
    assert.equal(s.beginHoldClear().start, 'run');
    s.completeHoldClear(false);
    s.selectCell(P(0, 5));
    s.inputDigit(8); // notes mode is on: a newer note toggle
    s.undoHoldClear(false);
    assert.equal(g.userNotesAt(P(0, 2)).size, 0, 'window closed by the newer move');
    eqSet(g.userNotesAt(P(0, 5)), [8]);
  });
  test('no user notes → the press stays a tap', () => {
    assert.equal(fresh().beginHoldClear().start, 'tap');
  });
  test('Fast Notes on → the warning, nothing cleared, release consumed', () => {
    const s = withNotes();
    unlockFast(s);
    assert.equal(s.game.fastNotesOn, true);
    const r = s.beginHoldClear();
    assert.equal(r.start, 'consumed');
    assert.equal(r.message, 'fastNotesAreOn');
    eqSet(s.game.userNotesAt(P(0, 2)), [4], 'user notes untouched behind the fast layer');
  });
});

describe('locked number entry', () => {
  test('lock → cell taps enter the digit; a key tap only unlocks', () => {
    const s = fresh();
    const g = s.game;
    assert.equal(s.lockedDigit, null);
    assert.equal(s.canLockDigit(4), true);
    s.lockDigit(4);
    assert.equal(s.lockedDigit, 4);
    s.selectCell(P(0, 2));
    assert.equal(g.isCorrectAt(P(0, 2)), true);
    assert.equal(s.selected, P(0, 2));
    const mistakes = g.mistakes;
    s.selectCell(P(0, 3));
    assert.equal(g.isWrongAt(P(0, 3)), true);
    assert.equal(g.mistakes, mistakes + 1);
    assert.equal(s.lockedDigit, 4, 'a wrong entry keeps the lock');
    s.selectCell(P(0, 0));
    assert.equal(g.valueAt(P(0, 0)), 5);
    assert.equal(s.lockedDigit, 4);
    s.inputDigit(7);
    assert.equal(s.lockedDigit, null);
    assert.equal(g.valueAt(P(0, 0)), 5);
    assert.equal(g.isCellEmpty(P(0, 5)), true);
  });
  test('a hold on another key moves the lock; tapping the locked key unlocks', () => {
    const s = fresh();
    s.lockDigit(4);
    s.lockDigit(6);
    assert.equal(s.lockedDigit, 6);
    s.inputDigit(6);
    assert.equal(s.lockedDigit, null);
  });
  test('the lock clears itself when the digit is finished; a spent key cannot be held', () => {
    const s = fresh();
    const g = s.game;
    s.lockDigit(4);
    for (const i of ALL_CELLS) if (g.isCellEmpty(i) && g.board.solutionAt(i) === 4) s.selectCell(i);
    assert.equal(g.remainingForDigit(4), 0);
    assert.equal(s.lockedDigit, null);
    assert.equal(s.canLockDigit(4), false);
    s.lockDigit(4);
    assert.equal(s.lockedDigit, null, 'spent digits never lock');
  });
  test('a hint that finishes the locked digit drops the lock', () => {
    const s = fresh();
    const g = s.game;
    s.lockDigit(4);
    for (const i of ALL_CELLS) if (g.isCellEmpty(i) && g.board.solutionAt(i) === 4) g.autoCompleteFill(i);
    assert.equal(g.remainingForDigit(4), 0);
    assert.equal(s.lockedDigit, null);
    const mistakes = g.mistakes;
    s.selectCell(P(0, 3));
    assert.equal(g.isCellEmpty(P(0, 3)), true);
    assert.equal(g.mistakes, mistakes);
    assert.equal(s.selected, P(0, 3));
  });
  test('a refused locked tap still moves the selection; a second tap on the wrong locked digit costs nothing', () => {
    const s = fresh();
    const g = s.game;
    s.lockDigit(4);
    s.selectCell(P(0, 1)); // a given: refused
    assert.equal(s.selected, P(0, 1));
    s.selectCell(P(0, 3)); // wants a 6: wrong 4
    assert.equal(g.isWrongAt(P(0, 3)), true);
    const mistakes = g.mistakes;
    s.selectCell(P(0, 3));
    assert.equal(g.mistakes, mistakes, 'no double charge');
    assert.equal(s.lockedDigit, 4);
  });
  test('notes mode: locked cell taps toggle that pencil mark', () => {
    const s = fresh();
    s.toggleNotes();
    s.lockDigit(4);
    s.selectCell(P(0, 2));
    eqSet(s.game.userNotesAt(P(0, 2)), [4]);
    s.selectCell(P(0, 2));
    assert.equal(s.game.userNotesAt(P(0, 2)).size, 0, 'tapping the same cell again toggles it off');
    assert.equal(s.lockedDigit, 4);
  });
  test('the settings switches turn both holds back into plain presses and drop a live lock', () => {
    const s = fresh();
    s.toggleNotes();
    s.selectCell(P(0, 2));
    s.inputDigit(4);
    s.toggleNotes();
    assert.equal(s.beginHoldClear().start, 'run');
    assert.equal(s.canLockDigit(4), true);
    s.lockDigit(4);
    assert.equal(s.lockedDigit, 4);
    s.settings.holdToErase = false;
    s.settings.numberFirst = false;
    assert.equal(s.beginHoldClear().start, 'tap');
    assert.equal(s.canLockDigit(4), false);
    assert.equal(s.lockedDigit, null, 'switched off mid-game');
  });
  test('a new game starts unlocked', () => {
    const s = fresh();
    s.lockDigit(4);
    s.start({ puzzle: PUZZLE, solution: SOLUTION, difficulty: 'Beginner' });
    assert.equal(s.lockedDigit, null);
  });
});

describe('notes mode on a wrong entry', () => {
  const firstEmpty = (g) => ALL_CELLS.find((i) => g.isCellEmpty(i));
  test('the tap writes a note, costs no mistake, fills nothing', () => {
    const s = fresh();
    const g = s.game;
    const pos = firstEmpty(g);
    const answer = g.board.solutionAt(pos);
    const wrong = (answer % 9) + 1;
    s.selectCell(pos);
    s.inputDigit(wrong);
    assert.equal(g.isWrongAt(pos), true);
    const mistakes = g.mistakes;
    s.toggleNotes();
    s.inputDigit(answer);
    assert.equal(g.isCellEmpty(pos), true);
    eqSet(g.userNotesAt(pos), [answer]);
    assert.equal(g.mistakes, mistakes);
    s.undo();
    assert.equal(g.isWrongAt(pos), true);
    assert.equal(g.valueAt(pos), wrong);
    assert.equal(g.userNotesAt(pos).size, 0);
  });
  test('a wrong second digit under Notes costs no mistake either', () => {
    const s = fresh();
    const g = s.game;
    const pos = firstEmpty(g);
    const answer = g.board.solutionAt(pos);
    const wrong = (answer % 9) + 1;
    const otherWrong = (wrong % 9) + 1;
    s.selectCell(pos);
    s.inputDigit(wrong);
    const mistakes = g.mistakes;
    s.toggleNotes();
    s.inputDigit(otherWrong);
    assert.equal(g.mistakes, mistakes);
    eqSet(g.userNotesAt(pos), [otherWrong]);
  });
});

describe('engine colours (colouring_test.dart)', () => {
  const given = P(0, 0); // 5
  const empty = P(0, 2);
  const other = P(4, 4);
  const newGame = (unlimitedUndos = false) =>
    new Game(Board.fromStrings(PUZZLE, SOLUTION), { difficulty: 'Beginner', allowedMistakes: 3, hasUnlimitedUndos: unlimitedUndos });

  test('a key paints, another key repaints, the same key clears', () => {
    const g = newGame();
    assert.equal(g.hasAnyColours, false);
    assert.equal(g.paintCell(empty, 1), 1);
    assert.equal(g.paintCell(empty, 2), 2);
    assert.equal(g.colourAt(empty), 2);
    assert.equal(g.paintCell(empty, 2), null);
    assert.equal(g.colourAt(empty), null);
    assert.equal(g.hasAnyColours, false);
    assert.throws(() => g.paintCell(empty, 0), RangeError);
    assert.throws(() => g.paintCell(empty, 10), RangeError);
  });
  test('undoing a colour on a given leaves the digit, score, streak and free undos alone', () => {
    const g = newGame();
    const undos = g.freeUndosRemaining;
    assert.equal(g.paintCell(given, 3), 3);
    const r = g.undo();
    assert.equal(r.status, Undo.undone);
    assert.ok(r.action.previousColours.length > 0);
    assert.equal(g.colourAt(given), null);
    assert.equal(g.valueAt(given), 5);
    assert.equal(g.isCorrectAt(given), true);
    assert.equal(g.score, 0);
    assert.equal(g.currentStreak, 0);
    assert.equal(g.freeUndosRemaining, undos, 'colour undo is free');
  });
  test('colour undo works with no free undos left', () => {
    const g = newGame();
    for (let k = 0; k < 5; k++) { g.toggleNote(empty, 1); assert.equal(g.undo().status, Undo.undone); }
    assert.equal(g.freeUndosRemaining, 0);
    g.toggleNote(empty, 1);
    assert.equal(g.undo().status, Undo.needsMoreUndos);
    g.paintCell(other, 6);
    assert.equal(g.undo().status, Undo.undone);
    assert.equal(g.colourAt(other), null);
    assert.equal(g.undo().status, Undo.needsMoreUndos);
  });
  test('undo walks colour changes back one at a time', () => {
    const g = newGame(true);
    g.paintCell(empty, 1); g.paintCell(empty, 4); g.paintCell(empty, 4);
    g.undo(); assert.equal(g.colourAt(empty), 4);
    g.undo(); assert.equal(g.colourAt(empty), 1);
    g.undo(); assert.equal(g.colourAt(empty), null);
    assert.equal(g.undo().status, Undo.nothingToUndo);
  });
  test('a colour entry describes its cell as it stands', () => {
    const g = newGame();
    g.paintCell(given, 2);
    const a = g.undoStack.at(-1);
    assert.equal(a.cell, given);
    assert.equal(a.previousLabelHidden, false);
    assert.equal(a.previousLabelWasCorrect, true);
    assert.equal(a.previousFilledDictValue, 5);
    assert.equal(a.previousLabelText, '5');
    assert.equal(a.wasNoteToggle, false);
    assert.deepEqual(a.previousColours, [{ cell: given, colour: 0 }]);
  });
  test('clearing one cell: nothing to clear pushes nothing', () => {
    const g = newGame();
    assert.equal(g.clearCellColour(empty), false);
    assert.equal(g.undoStack.length, 0);
    g.paintCell(empty, 7);
    assert.equal(g.clearCellColour(empty), true);
    g.undo();
    assert.equal(g.colourAt(empty), 7);
  });
  test('clear all is one entry; tap-to-undo only while it is newest', () => {
    const g = newGame();
    assert.equal(g.clearAllColours(), false);
    g.paintCell(empty, 1); g.paintCell(given, 2); g.paintCell(other, 9);
    const undos = g.freeUndosRemaining;
    assert.equal(g.clearAllColours(), true);
    assert.equal(g.hasAnyColours, false);
    assert.equal(g.undoStack.at(-1).clearedAllColours, true);
    assert.equal(g.undoStack.at(-1).cell, given, 'first in reading order');
    assert.equal(g.undoClearAllColours(), true);
    assert.deepEqual([...g.cellColours].sort((a, b) => a[0] - b[0]), [[given, 2], [empty, 1], [other, 9]]);
    assert.equal(g.freeUndosRemaining, undos);
    g.clearAllColours();
    g.toggleNote(empty, 3);
    assert.equal(g.undoClearAllColours(), false);
    assert.equal(g.hasAnyColours, false);
    g.toggleNote(other, 3);
    g.clearAllUserNotes();
    assert.equal(g.undoClearAllColours(), false);
  });
  test('restore keeps valid colours and drops bad ones', () => {
    const src = newGame();
    const data = { ...src.toJSON(), colours: [[empty, 4], [given, 0], [other, 12]] };
    assert.deepEqual([...Game.restore(src.board, data).cellColours], [[empty, 4]]);
  });
});
