// Port of the Flutter app's test/game/scoring_test.dart — same cases, same
// expected values (bit-exact with the app's truncation semantics).
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../play/sudoku/js/engine/scoring.js';

describe('difficultyMultiplier', () => {
  const cases = {
    Beginner: 1.0, Easy: 1.5, Medium: 2.0, Hard: 3.0, Expert: 4.0,
    Master: 5.0, Diabolical: 6.0, Clues17: 7.0, SomethingElse: 1.5, '': 1.5,
  };
  for (const [d, e] of Object.entries(cases)) test(`${d} → ${e}`, () => assert.equal(S.difficultyMultiplier(d), e));
  test('prototype keys fall back to default', () => assert.equal(S.difficultyMultiplier('toString'), 1.5));
});

describe('timingAllowance', () => {
  const cases = { Clues17: 7, Diabolical: 6, Master: 5, Expert: 4, Hard: 3, Medium: 0, Easy: 0, Beginner: 0, SomethingElse: 0 };
  for (const [d, e] of Object.entries(cases)) test(`${d} → ${e}s`, () => assert.equal(S.timingAllowance(d), e));
});

describe('speedMultiplier tiers', () => {
  const cases = [[0, 3.0], [2, 3.0], [3, 2.5], [6, 2.5], [7, 2.0], [11, 2.0], [12, 1.5], [19, 1.5],
    [20, 1.2], [34, 1.2], [35, 1.0], [59, 1.0], [60, 0.9], [89, 0.9], [90, 0.8], [500, 0.8]];
  for (const [s, e] of cases) test(`${s}s → ×${e}`, () => assert.equal(S.speedMultiplier(s), e));
});

describe('progressMultiplier tiers', () => {
  const cases = [[0, 1.0], [9, 1.0], [10, 1.1], [19, 1.1], [20, 1.2], [29, 1.2], [30, 1.3], [39, 1.3],
    [40, 1.4], [49, 1.4], [50, 1.5], [59, 1.5], [60, 2.0], [81, 2.0]];
  for (const [f, e] of cases) test(`${f} filled → ×${e}`, () => assert.equal(S.progressMultiplier(f), e));
});

describe('streakMultiplier tiers', () => {
  const cases = [[0, 1.0], [1, 1.0], [2, 1.0], [3, 1.1], [4, 1.1], [5, 1.2], [9, 1.2], [10, 1.3], [25, 1.3]];
  for (const [s, e] of cases) test(`streak ${s} → ×${e}`, () => assert.equal(S.streakMultiplier(s), e));
});

describe('streakMilestoneBonus', () => {
  const cases = [[1, 0], [2, 0], [3, 150], [4, 0], [5, 300], [6, 0], [9, 0], [10, 1000], [11, 0], [12, 0],
    [15, 500], [20, 500], [23, 0], [25, 500]];
  for (const [s, e] of cases) test(`streak ${s} → +${e}`, () => assert.equal(S.streakMilestoneBonus(s), e));
});

describe('scoreCorrectMove', () => {
  const score = ({ difficulty = 'Beginner', timer = 0, filled = 5, hint = false, comeback = false, streakBefore = 0 } = {}) =>
    S.scoreCorrectMove({ difficulty, scoringTimerSeconds: timer, filledCount: filled, hintWasUsed: hint, comebackActive: comeback, streakBefore });

  test('slowest tier: Beginner, 100s, early game → 80', () => assert.equal(score({ timer: 100 }).moveScore, 80));
  test('lightning: Easy, 0s, early game → 450', () => assert.equal(score({ difficulty: 'Easy' }).moveScore, 450));
  test('Medium, 12s, 25 filled → 360', () => assert.equal(score({ difficulty: 'Medium', timer: 12, filled: 25 }).moveScore, 360));
  test('Hard timing allowance: 5s − 3s → ×3.0 → 1170', () => {
    const r = score({ difficulty: 'Hard', timer: 5, filled: 35 });
    assert.equal(r.speedMultiplier, 3.0);
    assert.equal(r.moveScore, 1170);
  });
  test('Expert timing allowance clamps to 0 → 1200', () => {
    const r = score({ difficulty: 'Expert', timer: 3 });
    assert.equal(r.speedMultiplier, 3.0);
    assert.equal(r.moveScore, 1200);
  });
  test('Diabolical 96s − 6s = 90s → ×0.8, end game ×2.0 → 960', () => {
    const r = score({ difficulty: 'Diabolical', timer: 96, filled: 61 });
    assert.equal(r.speedMultiplier, 0.8);
    assert.equal(r.progressMultiplier, 2.0);
    assert.equal(r.moveScore, 960);
  });
  test('hint bonus adds flat +100 → 200', () => {
    const r = score({ timer: 40, hint: true });
    assert.equal(r.hintBonus, 100);
    assert.equal(r.moveScore, 200);
  });
  test('comeback ×1.5 → 150, bonus 50', () => {
    const r = score({ timer: 40, comeback: true });
    assert.equal(r.comebackApplied, true);
    assert.equal(r.comebackBonus, 50);
    assert.equal(r.moveScore, 150);
  });
  test('streak reaching 3: ×1.1 then +150 → 260', () => {
    const r = score({ timer: 40, streakBefore: 2 });
    assert.equal(r.streakAfter, 3);
    assert.equal(r.streakMultiplier, 1.1);
    assert.equal(r.streakBonus, 150);
    assert.equal(r.moveScore, 260);
  });
  test('streak reaching 5 → 420', () => assert.equal(score({ timer: 40, streakBefore: 4 }).moveScore, 420));
  test('streak reaching 10 → 1130', () => assert.equal(score({ timer: 40, streakBefore: 9 }).moveScore, 1130));
  test('streak reaching 15 → 630', () => assert.equal(score({ timer: 40, streakBefore: 14 }).moveScore, 630));
  test('all bonuses stacked → 8215', () => {
    const r = score({ difficulty: 'Diabolical', filled: 70, hint: true, comeback: true, streakBefore: 9 });
    assert.equal(r.comebackBonus, 1850);
    assert.equal(r.moveScore, 8215);
  });
  test('FP truncation pin: Easy, 3s, 10 filled → 412 (not 413)', () =>
    assert.equal(score({ difficulty: 'Easy', timer: 3, filled: 10 }).moveScore, 412));
  test('persistence bonus constant is 200', () => assert.equal(S.PERSISTENCE_BONUS, 200));
});

describe('completionBonus', () => {
  test('single units', () => {
    assert.equal(S.completionBonus({ rows: 0, cols: 0, blocks: 0 }), 0);
    assert.equal(S.completionBonus({ rows: 1, cols: 0, blocks: 0 }), 250);
    assert.equal(S.completionBonus({ rows: 0, cols: 1, blocks: 0 }), 250);
    assert.equal(S.completionBonus({ rows: 0, cols: 0, blocks: 1 }), 500);
  });
  test('2+ simultaneous completions double the whole bonus', () => {
    assert.equal(S.completionBonus({ rows: 1, cols: 1, blocks: 0 }), 1000);
    assert.equal(S.completionBonus({ rows: 1, cols: 0, blocks: 1 }), 1500);
    assert.equal(S.completionBonus({ rows: 0, cols: 1, blocks: 1 }), 1500);
    assert.equal(S.completionBonus({ rows: 2, cols: 0, blocks: 0 }), 1000);
    assert.equal(S.completionBonus({ rows: 0, cols: 0, blocks: 2 }), 2000);
    assert.equal(S.completionBonus({ rows: 1, cols: 1, blocks: 1 }), 2000);
  });
});

describe('mistake penalty / finalScore', () => {
  test('per-difficulty base penalties', () => {
    const bases = { Beginner: 500, Easy: 750, Medium: 1000, Hard: 1500, Expert: 2000, Master: 2500, Diabolical: 3000, Clues17: 3500, SomethingElse: 1000 };
    for (const [d, e] of Object.entries(bases)) assert.equal(S.mistakePenaltyBase(d), e, d);
  });
  test('progressive penalty', () => {
    assert.equal(S.mistakePenalty({ difficulty: 'Beginner', mistakes: 0 }), 0);
    assert.equal(S.mistakePenalty({ difficulty: 'Beginner', mistakes: 1 }), 500);
    assert.equal(S.mistakePenalty({ difficulty: 'Easy', mistakes: 2 }), 2250);
    assert.equal(S.mistakePenalty({ difficulty: 'Medium', mistakes: 3 }), 6000);
    assert.equal(S.mistakePenalty({ difficulty: 'Diabolical', mistakes: 3 }), 18000);
  });
  test('identity with no mistakes', () => assert.equal(S.finalScore({ score: 12345, difficulty: 'Master', mistakes: 0 }), 12345));
  test('subtracts the progressive penalty', () => assert.equal(S.finalScore({ score: 10000, difficulty: 'Medium', mistakes: 2 }), 7000));
  test('floors at 0', () => {
    assert.equal(S.finalScore({ score: 100, difficulty: 'Beginner', mistakes: 1 }), 0);
    assert.equal(S.finalScore({ score: 5999, difficulty: 'Medium', mistakes: 3 }), 0);
  });
});
