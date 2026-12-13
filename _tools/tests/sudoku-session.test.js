// Session layer: the provider behaviour the web build keeps from the app,
// plus the web decisions (3rd mistake = game over before ads, extras
// locked, save after every move).
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Session, memoryStorage, hintBudgetFor, DIFFICULTIES } from '../../play/sudoku/js/engine/session.js';
import { Gate, gateFor, ADS_ENABLED } from '../../play/sudoku/js/engine/gates.js';
import { ALL_CELLS, cellAt } from '../../play/sudoku/js/engine/board.js';

const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const PUZZLE = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const P = (r, c) => cellAt(r, c);

const make = (opts = {}) => {
  const storage = opts.storage || memoryStorage();
  const s = new Session({ storage, now: () => 1_700_000_000_000, ...opts, storage });
  return s;
};
const startGame = (s, difficulty = 'Easy', extra = {}) => s.start({ puzzle: PUZZLE, solution: SOLUTION, difficulty, ...extra });
const solveAllBut = (s, keep = 1) => {
  // Place every remaining cell except the last `keep` empty ones.
  const empties = ALL_CELLS.filter((i) => s.game.isCellEmpty(i));
  for (const i of empties.slice(0, empties.length - keep)) {
    s.selectCell(i);
    s.inputDigit(s.game.board.solutionAt(i));
  }
  return empties.slice(empties.length - keep);
};

describe('gates', () => {
  test('ads are off at launch: every gate is locked', () => {
    assert.equal(ADS_ENABLED, false);
    for (const k of Object.values(Gate)) assert.equal(gateFor(k), 'locked');
  });
  test('with ads on, every gate offers an ad', () => {
    for (const k of Object.values(Gate)) assert.equal(gateFor(k, { adsEnabled: true }), 'ad');
  });
  test('unknown gate throws', () => assert.throws(() => gateFor('Nope')));
});

describe('new game config', () => {
  test('hint budget follows the app (new install)', () => {
    const expected = { Beginner: 2, Easy: 1, Medium: 0, Hard: 0, Expert: 0, Master: 0, Diabolical: 0, Clues17: 0 };
    for (const d of DIFFICULTIES) assert.equal(hintBudgetFor(d), expected[d], d);
    assert.equal(hintBudgetFor('unknown'), 1);
  });
  test('defaults: 3 mistakes, 5 undos, Fast Notes locked, selection (0,0)', () => {
    const s = startGame(make(), 'Beginner');
    assert.equal(s.game.allowedMistakes, 3);
    assert.equal(s.game.freeUndosRemaining, 5);
    assert.equal(s.hintsLeft, 2);
    assert.equal(s.fastNotesUnlocked, false);
    assert.equal(s.selected, 0);
    assert.equal(s.elapsed, 0);
  });
  test('perks: extra life, extra hint, free Fast Notes', () => {
    const perks = () => ({ hasExtraLifePerk: true, hasExtraHintPerk: true, hasFreeFastNotesPerk: true });
    const s = startGame(make({ perks }), 'Medium');
    assert.equal(s.game.allowedMistakes, 4);
    assert.equal(s.hintsLeft, 1);
    assert.equal(s.fastNotesUnlocked, true);
  });
});

describe('digit routing and number lock', () => {
  test('tap a cell then a number places it', () => {
    const s = startGame(make());
    s.selectCell(P(0, 2));
    const o = s.inputDigit(4);
    assert.equal(o.feedback, 'success');
    assert.equal(s.game.isCorrectAt(P(0, 2)), true);
  });
  test('notes mode toggles a note on an empty cell and swaps a wrong entry', () => {
    const s = startGame(make());
    s.selectCell(P(0, 8));
    s.inputDigit(4); // wrong
    s.toggleNotes();
    assert.equal(s.inputDigit(7).feedback, 'light');
    assert.equal(s.game.isWrongAt(P(0, 8)), false);
    assert.deepEqual([...s.game.userNotesAt(P(0, 8))], [7]);
    s.selectCell(P(0, 2));
    s.inputDigit(1);
    assert.deepEqual([...s.game.userNotesAt(P(0, 2))], [1]);
    assert.equal(s.game.mistakes, 1);
  });
  test('locked digit: each cell tap enters it; a key tap only unlocks', () => {
    const s = startGame(make());
    assert.equal(s.canLockDigit(4), true);
    s.lockDigit(4);
    assert.equal(s.lockedDigit, 4);
    s.selectCell(P(0, 2));
    assert.equal(s.game.isCorrectAt(P(0, 2)), true);
    s.selectCell(P(0, 8)); // wrong (solution 2)
    assert.equal(s.game.mistakes, 1);
    s.selectCell(P(0, 8)); // same wrong digit again: only selects
    assert.equal(s.game.mistakes, 1);
    assert.equal(s.inputDigit(9).feedback, 'light'); // unlock only
    assert.equal(s.lockedDigit, null);
    assert.equal(s.game.valueAt(P(0, 8)), 4);
  });
  test('the lock drops when the digit is finished or the setting is off', () => {
    const s = startGame(make());
    s.lockDigit(4);
    s.settings.numberFirst = false;
    assert.equal(s.lockedDigit, null);
    assert.equal(s.canLockDigit(4), false);
  });
});

describe('mistake limit (web: no ads yet)', () => {
  test('3rd mistake ends the game and clears the save', () => {
    const storage = memoryStorage();
    const s = startGame(make({ storage }));
    s.resumeClock();
    for (const c of [P(0, 8), P(0, 6)]) { s.selectCell(c); assert.equal(s.inputDigit(4).gameOver, undefined); }
    assert.ok(s.savedInfo('normal'));
    s.selectCell(P(0, 7));
    const o = s.inputDigit(4);
    assert.equal(o.feedback, 'error');
    assert.equal(o.gameOver, true);
    assert.equal(s.gameOver, true);
    assert.equal(s.running, false);
    assert.equal(s.savedInfo('normal'), null);
    // Nothing more can be played.
    s.selectCell(P(0, 2));
    assert.equal(s.inputDigit(4).feedback, null);
  });
  test('with ads on, the 3rd mistake offers the Continue gate and pauses', () => {
    const s = startGame(make({ adsEnabled: true }));
    s.resumeClock();
    for (const c of [P(0, 8), P(0, 6)]) { s.selectCell(c); s.inputDigit(4); }
    s.selectCell(P(0, 7));
    const o = s.inputDigit(4);
    assert.deepEqual(o.gate, { kind: Gate.continue, state: 'ad' });
    assert.equal(s.running, false);
    s.continueAfterReward();
    assert.equal(s.game.allowedMistakes, 4);
    assert.equal(s.running, true);
    // Next mistake: 4 == 4 allowed → the gate again (second chances are unlimited in the app).
    s.selectCell(P(0, 5));
    assert.deepEqual(s.inputDigit(4).gate, { kind: Gate.continue, state: 'ad' });
  });
  test('declining the Continue gate loses the game', () => {
    const s = startGame(make({ adsEnabled: true }));
    for (const c of [P(0, 8), P(0, 6), P(0, 7)]) { s.selectCell(c); s.inputDigit(4); }
    assert.equal(s.abandon().gameOver, true);
    assert.equal(s.gameOver, true);
  });
});

describe('locked extras', () => {
  test('Fast Notes locked → locked gate, nothing changes', () => {
    const s = startGame(make());
    const o = s.toggleFastNotes();
    assert.deepEqual(o.gate, { kind: Gate.fastNotes, state: 'locked' });
    assert.equal(s.game.fastNotesOn, false);
  });
  test('Fast Notes unlocked by the 14-day perk works and turns Notes off', () => {
    const s = startGame(make({ perks: () => ({ hasFreeFastNotesPerk: true }) }));
    s.toggleNotes();
    s.toggleFastNotes();
    assert.equal(s.game.fastNotesOn, true);
    assert.equal(s.game.notesMode, false);
  });
  test('undo: 5 free, then the locked gate', () => {
    const s = startGame(make());
    s.toggleNotes();
    s.selectCell(P(0, 8));
    for (let d = 1; d <= 6; d++) s.inputDigit(d);
    for (let k = 0; k < 5; k++) assert.equal(s.undo().feedback, 'light');
    assert.deepEqual(s.undo().gate, { kind: Gate.undo, state: 'locked' });
  });
  test('undo selects the undone cell', () => {
    const s = startGame(make());
    s.selectCell(P(0, 2));
    s.inputDigit(4);
    s.selectCell(P(8, 8));
    s.undo();
    assert.equal(s.selected, P(0, 2));
  });
});

describe('erase and hold-to-clear', () => {
  test('erase clears a wrong entry; a correct cell warns', () => {
    const s = startGame(make());
    s.selectCell(P(0, 8));
    s.inputDigit(4);
    s.erase();
    assert.equal(s.game.isCellEmpty(P(0, 8)), true);
    s.selectCell(P(0, 2));
    s.inputDigit(4);
    assert.equal(s.erase().feedback, 'warning');
  });
  test('hold clears every note; tap-to-undo brings them back', () => {
    const s = startGame(make());
    s.toggleNotes();
    s.selectCell(P(0, 2)); s.inputDigit(1);
    s.selectCell(P(8, 0)); s.inputDigit(3);
    assert.equal(s.beginHoldClear().start, 'run');
    assert.equal(s.completeHoldClear(false).cleared, 'notes');
    assert.equal(s.game.hasAnyUserNotes, false);
    s.undoHoldClear(false);
    assert.equal(s.game.hasAnyUserNotes, true);
  });
  test('hold with nothing to clear is a tap; setting off is a tap', () => {
    const s = startGame(make());
    assert.equal(s.beginHoldClear().start, 'tap');
    s.settings.holdToErase = false;
    assert.equal(s.beginHoldClear().start, 'tap');
  });
});

describe('colour mode', () => {
  test('hold Notes → colour keys paint; erase clears; tap Notes leaves', () => {
    const s = startGame(make());
    s.toggleColourMode();
    assert.equal(s.colourMode, true);
    s.selectCell(P(4, 4));
    s.inputDigit(3);
    assert.equal(s.game.colourAt(P(4, 4)), 3);
    s.erase();
    assert.equal(s.game.colourAt(P(4, 4)), null);
    s.toggleNotes();
    assert.equal(s.colourMode, false);
    assert.equal(s.game.notesMode, false);
  });
});

describe('clock', () => {
  test('ticks only while running; pause stops it', () => {
    const s = startGame(make());
    s.tick();
    assert.equal(s.elapsed, 0);
    s.resumeClock();
    s.tick(); s.tick();
    assert.equal(s.elapsed, 2);
    assert.equal(s.game.scoringTimer, 2);
    s.pauseClock();
    s.tick();
    assert.equal(s.elapsed, 2);
  });
});

describe('save after every move / resume', () => {
  test('round-trips the game, clock, hints and revealed cells', () => {
    const storage = memoryStorage();
    const s = startGame(make({ storage }), 'Beginner');
    s.resumeClock();
    s.tick(); s.tick(); s.tick();
    s.selectCell(P(0, 2)); s.inputDigit(4);
    s.selectCell(P(0, 8)); s.inputDigit(4); // wrong
    s._revealed.add(P(5, 5));
    s.persist();

    const r = make({ storage });
    assert.equal(r.resume('normal'), true);
    assert.equal(r.difficulty, 'Beginner');
    assert.equal(r.elapsed, 3);
    assert.equal(r.hintsLeft, 2);
    assert.equal(r.game.score, s.game.score);
    assert.equal(r.game.mistakes, 1);
    assert.equal(r.game.valueAt(P(0, 8)), 4);
    assert.equal(r.isRevealed(P(5, 5)), true);
    assert.equal(r.selected, 0);
    assert.deepEqual(r.savedInfo('normal'), { difficulty: 'Beginner', elapsed: 3, dailyDate: null });
  });
  test('no save, or an unreadable save, does not resume', () => {
    const storage = memoryStorage();
    assert.equal(make({ storage }).resume('normal'), false);
    storage.set('asapps.sudoku.save.normal', { v: 1, game: { puzzle: 'bad', solution: 'bad' } });
    assert.equal(make({ storage }).resume('normal'), false);
    assert.equal(storage.get('asapps.sudoku.save.normal'), null);
  });
  test('daily and normal saves live in separate slots', () => {
    const storage = memoryStorage();
    startGame(make({ storage }), 'Easy');
    startGame(make({ storage }), 'Hard', { mode: 'daily', dailyDate: '2026-12-13' });
    assert.equal(make({ storage }).savedInfo('normal').difficulty, 'Easy');
    assert.equal(make({ storage }).savedInfo('daily').dailyDate, '2026-12-13');
  });
});

describe('auto-complete and win', () => {
  test('auto-complete fills the rest in row-major order, then wins', () => {
    const storage = memoryStorage();
    const s = startGame(make({ storage }), 'Easy');
    // Place everything except the digit-1 cells, ending on a correct move.
    const ones = ALL_CELLS.filter((i) => s.game.isCellEmpty(i) && s.game.board.solutionAt(i) === 1);
    let last;
    for (const i of ALL_CELLS) {
      if (!s.game.isCellEmpty(i) || s.game.board.solutionAt(i) === 1) continue;
      s.selectCell(i);
      last = s.inputDigit(s.game.board.solutionAt(i));
    }
    assert.equal(last.autoComplete, true);
    assert.equal(s.autoCompleting, true);
    // Input is blocked while it runs.
    assert.equal(s.inputDigit(1).feedback, null);
    const filled = [];
    let step;
    while (!(step = s.autoCompleteStep()).done) filled.push(step.cell);
    assert.deepEqual(filled, ones);
    assert.ok(step.won);
    assert.equal(s.won, true);
    assert.equal(s.savedInfo('normal'), null);
  });
  test('win summary: first record stored but not celebrated, then a new best', () => {
    const storage = memoryStorage();
    const play = (seconds) => {
      const s = startGame(make({ storage, settings: { autoComplete: false } }), 'Medium');
      s.resumeClock();
      for (let k = 0; k < seconds; k++) s.tick();
      const [lastCell] = solveAllBut(s, 1);
      s.selectCell(lastCell);
      return s.inputDigit(s.game.board.solutionAt(lastCell)).won;
    };
    const first = play(100);
    assert.equal(first.isFirstScoreRecord, true);
    assert.equal(first.isNewHighScore, false);
    assert.equal(first.isFirstTimeRecord, true);
    assert.equal(first.bestTimeSeconds, 100);
    const second = play(50);
    assert.equal(second.isNewBestTime, true);
    assert.equal(second.previousBestTimeSeconds, 100);
    assert.equal(second.bestTimeSeconds, 50);
    const s = make({ storage });
    assert.equal(s.gamesPlayed, 2);
    assert.equal(s.history.length, 2);
    assert.deepEqual(Object.keys(s.history[0]).sort(), ['dateCompleted', 'difficulty', 'finalScore', 'finalTime', 'mistakesMade']);
    assert.equal(s.bestsFor('Medium').time, 50);
  });
  test('penalty settles in the final score', () => {
    const s = startGame(make({ settings: { autoComplete: false } }), 'Beginner');
    s.selectCell(P(0, 8)); s.inputDigit(4); // 1 mistake
    s.inputDigit(2); // then the right digit over it
    assert.equal(s.game.mistakes, 1);
    const [lastCell] = solveAllBut(s, 1);
    s.selectCell(lastCell);
    const won = s.inputDigit(s.game.board.solutionAt(lastCell)).won;
    assert.equal(won.penalty, 500);
    assert.equal(won.finalScore, Math.max(0, won.scoreBeforePenalty - 500));
  });
  test('daily wins skip personal bests, tag history and award the cup', () => {
    const storage = memoryStorage();
    const cups = [];
    const s = startGame(make({ storage, settings: { autoComplete: false }, awardCup: (d, r) => { cups.push([d, r]); return { day: d }; } }),
      'Hard', { mode: 'daily', dailyDate: '2026-12-13' });
    const [lastCell] = solveAllBut(s, 1);
    s.selectCell(lastCell);
    const won = s.inputDigit(s.game.board.solutionAt(lastCell)).won;
    assert.equal(won.isFirstScoreRecord, false);
    assert.deepEqual(won.dailyAward, { day: '2026-12-13' });
    assert.equal(cups.length, 1);
    assert.equal(make({ storage }).history[0].mode, 'daily');
    assert.equal(make({ storage }).bestsFor('Hard').score, 0);
  });
  test('the day-streak hook runs on a win', () => {
    let calls = 0;
    const s = startGame(make({ settings: { autoComplete: false }, streak: { recordGameCompletion: () => { calls += 1; return 'ok'; } } }));
    const [lastCell] = solveAllBut(s, 1);
    s.selectCell(lastCell);
    assert.equal(s.inputDigit(s.game.board.solutionAt(lastCell)).won.streakResult, 'ok');
    assert.equal(calls, 1);
  });
});
