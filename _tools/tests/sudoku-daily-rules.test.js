// Pure date rules of the Daily Challenge (DailyRules), ported one-for-one
// from the app's test/game/daily_challenge_rules_test.dart: the weekday →
// difficulty table, the 'yyyy-MM-dd' key codec, DST-proof day arithmetic and
// the deterministic per-day puzzle index.
//
// Dates are built with the LOCAL constructor exactly as the module does, so
// every assertion is on y/m/d COMPONENTS and holds in any host zone. The DST
// cases use explicit transition dates (US 2026-03-08 / 2026-11-01, EU
// 2026-03-29 / 2026-10-25, AU 2026-04-05 / 2026-10-04); run under
// TZ=America/New_York, TZ=Europe/Berlin or TZ=Australia/Sydney to exercise
// them against a real transition.
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DailyRules } from '../../play/sudoku/js/engine/daily.js';

/** Dart's local DateTime(y, m, d, h, min, s) with a 1-based month. */
const D = (y, m, d, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s);
/** Dart DateTime.weekday: Monday = 1 … Sunday = 7. */
const weekday = (d) => ((d.getDay() + 6) % 7) + 1;
const MONDAY = 1;
const THURSDAY = 4;
const SUNDAY = 7;
const sameInstant = (actual, expected, message) => {
  assert.ok(actual instanceof Date, message);
  assert.equal(actual.getTime(), expected.getTime(), message);
};

describe('difficultyFor', () => {
  test('Mon Easy · Tue Medium · Wed Hard · Thu Medium · Fri Hard · Sat Expert · Sun Master for the launch week', () => {
    const monday = D(2026, 9, 14);
    assert.equal(weekday(monday), MONDAY, 'fixture guard');
    const expected = ['Easy', 'Medium', 'Hard', 'Medium', 'Hard', 'Expert', 'Master'];
    for (let i = 0; i < 7; i++) {
      const day = DailyRules.addDays(monday, i);
      assert.equal(DailyRules.difficultyFor(day), expected[i], `weekday ${i + 1} (${DailyRules.dateKey(day)})`);
    }
  });

  test('uses the exact legacy-capitalized difficulty names, and only the five owner-approved tiers', () => {
    assert.deepEqual(new Set(DailyRules.weekdayDifficulty), new Set(['Easy', 'Medium', 'Hard', 'Expert', 'Master']));
    assert.deepEqual(new Set(Object.keys(DailyRules.bankSizes)), new Set(DailyRules.weekdayDifficulty));
  });
});

describe('dateKey / parseDateKey', () => {
  test('zero-pads and round-trips a local day', () => {
    const day = D(2026, 9, 5);
    assert.equal(DailyRules.dateKey(day), '2026-09-05');
    sameInstant(DailyRules.parseDateKey('2026-09-05'), day);
    assert.equal(DailyRules.dateKey(D(2027, 12, 31)), '2027-12-31');
  });

  test('round-trips every day of a year', () => {
    let d = D(2026, 1, 1);
    while (d.getFullYear() === 2026) {
      const key = DailyRules.dateKey(d);
      sameInstant(DailyRules.parseDateKey(key), d, key);
      d = DailyRules.addDays(d, 1);
    }
  });

  test('ignores the time of day', () => {
    assert.equal(DailyRules.dateKey(D(2026, 9, 5, 23, 59, 59)), '2026-09-05');
  });

  test('monthKey is yyyy-MM', () => {
    assert.equal(DailyRules.monthKey(D(2026, 9, 17)), '2026-09');
    assert.equal(DailyRules.monthKey(D(2027, 1, 1)), '2027-01');
  });

  test('rejects malformed and impossible keys', () => {
    assert.equal(DailyRules.parseDateKey('2026-02-30'), null);
    assert.equal(DailyRules.parseDateKey('2026-02-29'), null, '2026 is not a leap year');
    assert.equal(DailyRules.parseDateKey('x'), null);
    assert.equal(DailyRules.parseDateKey(''), null);
    assert.equal(DailyRules.parseDateKey('2026-13-01'), null);
    assert.equal(DailyRules.parseDateKey('2026-00-10'), null);
    assert.equal(DailyRules.parseDateKey('2026-9-5'), null, 'keys are always zero-padded');
    assert.equal(DailyRules.parseDateKey('2026-09-05T00:00'), null);
  });

  test('accepts a leap day in a leap year', () => {
    sameInstant(DailyRules.parseDateKey('2028-02-29'), D(2028, 2, 29));
  });
});

describe('day arithmetic', () => {
  test('dayOnly strips the time', () => {
    const d = DailyRules.dayOnly(D(2026, 9, 17, 18, 45));
    assert.deepEqual([d.getFullYear(), d.getMonth() + 1, d.getDate()], [2026, 9, 17]);
    assert.equal(DailyRules.dateKey(d), '2026-09-17');
  });

  test('addDays crosses month and year boundaries', () => {
    assert.equal(DailyRules.dateKey(DailyRules.addDays(D(2026, 9, 30), 1)), '2026-10-01');
    assert.equal(DailyRules.dateKey(DailyRules.addDays(D(2026, 12, 31), 1)), '2027-01-01');
    assert.equal(DailyRules.dateKey(DailyRules.addDays(D(2026, 10, 1), -1)), '2026-09-30');
  });

  test('weekStart is the Monday of the same week', () => {
    // Thu 2026-09-17 → Mon 2026-09-14; Monday maps to itself; Sunday
    // (weekday 7) maps six days back.
    assert.equal(DailyRules.dateKey(DailyRules.weekStart(D(2026, 9, 17))), '2026-09-14');
    assert.equal(DailyRules.dateKey(DailyRules.weekStart(D(2026, 9, 14))), '2026-09-14');
    assert.equal(DailyRules.dateKey(DailyRules.weekStart(D(2026, 9, 20, 23, 30))), '2026-09-14');
  });

  test('weekStart across a month boundary', () => {
    // Thu 2026-10-01 belongs to the week starting Mon 2026-09-28.
    const thursday = D(2026, 10, 1);
    assert.equal(weekday(thursday), THURSDAY, 'fixture guard');
    const start = DailyRules.weekStart(thursday);
    assert.equal(weekday(start), MONDAY);
    assert.equal(DailyRules.dateKey(start), '2026-09-28');
    // Sat 2027-01-02 belongs to the week starting Mon 2026-12-28.
    assert.equal(DailyRules.dateKey(DailyRules.weekStart(D(2027, 1, 2))), '2026-12-28');
  });

  test('weekStart across DST transitions (spring forward + fall back)', () => {
    // Each fixture: (a Sunday that IS a DST-change day in the named zone) →
    // the Monday six days earlier, so the whole week spans the transition.
    const fixtures = [
      ['US spring forward', '2026-03-08', '2026-03-02'],
      ['US fall back', '2026-11-01', '2026-10-26'],
      ['EU spring forward', '2026-03-29', '2026-03-23'],
      ['EU fall back', '2026-10-25', '2026-10-19'],
      ['AU DST end', '2026-04-05', '2026-03-30'],
      ['AU DST start', '2026-10-04', '2026-09-28'],
    ];
    for (const [label, sundayKey, mondayKey] of fixtures) {
      const sunday = DailyRules.parseDateKey(sundayKey);
      assert.ok(sunday, `${label} parses`);
      assert.equal(weekday(sunday), SUNDAY, `${label} fixture`);
      const start = DailyRules.weekStart(sunday);
      assert.equal(weekday(start), MONDAY, label);
      assert.equal(DailyRules.dateKey(start), mondayKey, label);
      // Walking forward from that Monday day-by-day re-reaches the Sunday in
      // exactly six steps: no day skipped or doubled.
      let d = start;
      for (let i = 0; i < 6; i++) d = DailyRules.addDays(d, 1);
      assert.equal(DailyRules.dateKey(d), sundayKey, label);
    }
  });

  test('dayOrdinal counts whole days from 2026-09-01 across DST', () => {
    assert.equal(DailyRules.dayOrdinal(D(2026, 9, 1)), 0);
    assert.equal(DailyRules.dayOrdinal(D(2026, 9, 15)), 14);
    assert.equal(DailyRules.dayOrdinal(D(2026, 8, 31)), -1);
    // 2026-09-01 → 2027-03-15 straddles the US/EU fall-back and
    // spring-forward days: 30 + 31 + 30 + 31 + 31 + 28 + 14 = 195.
    assert.equal(DailyRules.dayOrdinal(D(2027, 3, 15)), 195);
  });

  test('compareDays orders by local day only', () => {
    assert.equal(DailyRules.compareDays(D(2026, 9, 17, 23), D(2026, 9, 17, 1)), 0);
    assert.ok(DailyRules.compareDays(D(2026, 9, 16, 23), D(2026, 9, 17, 1)) < 0);
    assert.ok(DailyRules.compareDays(D(2026, 10, 1), D(2026, 9, 30, 23, 59)) > 0);
  });

  test('lastDayOfMonth', () => {
    assert.equal(DailyRules.lastDayOfMonth(2026, 9).getDate(), 30);
    assert.equal(DailyRules.lastDayOfMonth(2026, 2).getDate(), 28);
    assert.equal(DailyRules.lastDayOfMonth(2028, 2).getDate(), 29);
    assert.equal(DailyRules.lastDayOfMonth(2026, 12).getDate(), 31);
  });
});

describe('puzzleIndex', () => {
  // The app's DailyChallengeRules.defaultLaunchDate (2026-09-14). The web
  // module has no compiled launch date (it is injected), so the sweeps pin
  // the app's value to walk exactly the same days as the app's tests.
  const launch = D(2026, 9, 14);

  test('golden: Tue 2026-09-15 is Medium occurrence 4 (weeks 2 × 2 + Tue slot 0) → (4 × 2027) mod 3312 = 1484', () => {
    // Pinned to a fixed day, NOT the launch date.
    const day = D(2026, 9, 15);
    assert.equal(DailyRules.occurrenceOrdinal(day), 4);
    assert.equal(DailyRules.difficultyFor(day), 'Medium');
    assert.equal(DailyRules.puzzleIndex(day), 1484);
  });

  test('is a pure function of the local day', () => {
    const a = DailyRules.puzzleIndex(D(2026, 9, 21));
    const b = DailyRules.puzzleIndex(D(2026, 9, 21, 23, 59));
    const c = DailyRules.puzzleIndex(DailyRules.parseDateKey('2026-09-21'));
    assert.equal(b, a);
    assert.equal(c, a);
  });

  test('is always inside the frozen bank for the first 20 years', () => {
    let d = launch;
    for (let i = 0; i < 366 * 20; i++) {
      const size = DailyRules.bankSizes[DailyRules.difficultyFor(d)];
      const index = DailyRules.puzzleIndex(d);
      assert.ok(Number.isInteger(index) && index >= 0 && index <= size - 1, `${DailyRules.dateKey(d)}: ${index}`);
      d = DailyRules.addDays(d, 1);
    }
  });

  test('frozen bank sizes and stride never change (every past date would remap otherwise)', () => {
    assert.deepEqual({ ...DailyRules.bankSizes }, {
      Easy: 3000,
      Medium: 3312,
      Hard: 999,
      Expert: 6885,
      Master: 528,
    });
    assert.equal(DailyRules.puzzleStep, 2027);
  });

  // NO REPEATS: walking forward from launch, the first `bankSize` days of a
  // difficulty class must each get a distinct puzzle.
  for (const [difficulty, size] of Object.entries(DailyRules.bankSizes)) {
    test(`no repeats within the first ${size} ${difficulty} days`, () => {
      const seen = new Map();
      let d = launch;
      let count = 0;
      while (count < size) {
        if (DailyRules.difficultyFor(d) === difficulty) {
          const index = DailyRules.puzzleIndex(d);
          const key = DailyRules.dateKey(d);
          assert.equal(seen.has(index), false,
            `${difficulty} occurrence #${count + 1} (${key}) repeats index ${index} first used on ${seen.get(index)}`);
          seen.set(index, key);
          count++;
        }
        d = DailyRules.addDays(d, 1);
      }
      assert.equal(seen.size, size);
    });
  }
});
