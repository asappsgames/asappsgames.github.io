// Completion-day streak + perks (CompletionStreak), ported one-for-one from
// the app's test/game/streak_perks_test.dart. The app's methods are async;
// the web ones are synchronous, so the awaits are gone. Thresholds are always
// the release values 14/28/42/56 (the app's tests force the same).
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CompletionStreak, DayStreakBadge, StreakShieldResult, perksFrom } from '../../play/sudoku/js/engine/streak.js';
import { memoryStorage } from '../../play/sudoku/js/engine/session.js';

const KEY = {
  current: 'asapps.sudoku.streak.current',
  lastCompleted: 'asapps.sudoku.streak.lastCompleted',
  shieldUsed: 'asapps.sudoku.streak.shieldUsed',
  highestBadge: 'asapps.sudoku.streak.highestBadge',
};

// Fixed local "now": noon avoids any midnight edge flakiness.
const now = new Date(2026, 6, 10, 12);

let store = memoryStorage();

const streak = ({ at } = {}) => new CompletionStreak({ storage: store, now: () => at ?? now });

const seed = ({ days, last, shieldUsed, badge } = {}) => {
  store = memoryStorage();
  if (days !== undefined) store.set(KEY.current, days);
  if (last !== undefined) store.set(KEY.lastCompleted, last.toISOString());
  if (shieldUsed !== undefined) store.set(KEY.shieldUsed, shieldUsed);
  if (badge !== undefined) store.set(KEY.highestBadge, badge);
};

/** Dart's now.subtract(Duration(days: n)): exactly n × 24 h earlier. */
const daysAgo = (days) => new Date(now.getTime() - days * 86400000);
const hoursAgo = (hours) => new Date(now.getTime() - hours * 3600000);
const sameInstant = (actual, expected, message) => {
  assert.ok(actual instanceof Date, message);
  assert.equal(actual.getTime(), expected.getTime(), message);
};

describe('recordGameCompletion', () => {
  test('first ever completion → streak 1, newcomer badge, UTC ISO date stored', () => {
    seed();
    streak().recordGameCompletion();

    assert.equal(streak().currentStreak, 1);
    assert.equal(streak().highestStreakBadge, DayStreakBadge.newcomer);
    const raw = store.get(KEY.lastCompleted);
    assert.equal(typeof raw, 'string');
    assert.equal(raw.endsWith('Z'), true, 'ISO-8601 UTC string');
    sameInstant(new Date(raw), now);
  });

  test('second completion the same day → streak unchanged, date refreshed', () => {
    seed({ days: 4, last: hoursAgo(3) });
    streak().recordGameCompletion();

    assert.equal(streak().currentStreak, 4);
    sameInstant(streak().lastGameCompletedDate, now);
  });

  test('consecutive day → +1', () => {
    seed({ days: 4, last: daysAgo(1) });
    streak().recordGameCompletion();
    assert.equal(streak().currentStreak, 5);
  });

  test('gap of 2+ days → reset to 1 and (legacy quirk, ProfileManager.swift:444-446) NO badge write on this path', () => {
    seed({ days: 9, last: daysAgo(3) });
    streak().recordGameCompletion();

    assert.equal(streak().currentStreak, 1);
    assert.equal(store.get(KEY.highestBadge), null, 'reset-to-1 path never calls updateHighestStreakBadge');
  });

  test('badge thresholds write legacy rawValues 1/3/7/14/28', () => {
    for (const [start, expected] of [
      [2, 3],
      [6, 7],
      [13, 14],
      [27, 28],
    ]) {
      seed({ days: start, last: daysAgo(1) });
      streak().recordGameCompletion();
      assert.equal(store.get(KEY.highestBadge), expected, `streak ${start + 1} → badge rawValue ${expected}`);
    }
  });

  test('highest badge never downgrades', () => {
    seed({ days: 6, last: daysAgo(1), badge: 28 });
    streak().recordGameCompletion();
    assert.equal(store.get(KEY.highestBadge), 28);
  });

  test('reaching 56 again re-arms a used shield', () => {
    seed({ days: 55, last: daysAgo(1), shieldUsed: true });
    streak().recordGameCompletion();
    assert.equal(streak().currentStreak, 56);
    assert.equal(streak().streakShieldUsedThisCycle, false);
  });

  test('below 56 a used shield stays used', () => {
    seed({ days: 50, last: daysAgo(1), shieldUsed: true });
    streak().recordGameCompletion();
    assert.equal(streak().currentStreak, 51);
    assert.equal(streak().streakShieldUsedThisCycle, true);
  });
});

describe('isStreakActive (completed today or yesterday)', () => {
  test('today → active', () => {
    seed({ days: 3, last: hoursAgo(2) });
    assert.equal(streak().isStreakActive, true);
  });

  test('yesterday → active', () => {
    seed({ days: 3, last: daysAgo(1) });
    assert.equal(streak().isStreakActive, true);
  });

  test('two days ago → inactive', () => {
    seed({ days: 3, last: daysAgo(2) });
    assert.equal(streak().isStreakActive, false);
  });

  test('never completed → inactive', () => {
    seed();
    assert.equal(streak().isStreakActive, false);
  });
});

describe('checkAndUseStreakShield (ProfileManager.swift:547-602)', () => {
  test('no completion date → noAction', () => {
    seed({ days: 60 });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.noAction);
  });

  test('completed today or yesterday → noAction', () => {
    seed({ days: 60, last: hoursAgo(1) });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.noAction);

    seed({ days: 60, last: daysAgo(1) });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.noAction);
    assert.equal(streak().currentStreak, 60, 'untouched');
  });

  test('gap with streak >= 56 and shield unused → consume: streak 42, flag set, date moved to yesterday', () => {
    seed({ days: 60, last: daysAgo(3), shieldUsed: false });
    const result = streak().checkAndUseStreakShield();

    assert.equal(result, StreakShieldResult.shieldUsed);
    assert.equal(streak().currentStreak, 42);
    assert.equal(streak().streakShieldUsedThisCycle, true);
    const last = streak().lastGameCompletedDate;
    assert.equal(last.getFullYear() === now.getFullYear() && last.getMonth() === now.getMonth(), true);
    assert.equal(last.getDate(), now.getDate() - 1, 'continues from today');
    assert.equal(streak().isStreakActive, true);
  });

  test('shield fires on ANY gap length, not just one missed day (source parity, ProfileManager.swift:575-592)', () => {
    seed({ days: 70, last: daysAgo(10), shieldUsed: false });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.shieldUsed);
    assert.equal(streak().currentStreak, 42);
  });

  test('long gap with shield already used → broken: streak 0, flag reset, date cleared (1-2 missed days now route to repairable)', () => {
    seed({ days: 60, last: daysAgo(4), shieldUsed: true });
    const result = streak().checkAndUseStreakShield();

    assert.equal(result, StreakShieldResult.streakBroken);
    assert.equal(streak().currentStreak, 0);
    assert.equal(streak().streakShieldUsedThisCycle, false);
    assert.equal(streak().lastGameCompletedDate, null);
  });

  test('long gap with streak below 56 → broken even if shield unused', () => {
    seed({ days: 55, last: daysAgo(4), shieldUsed: false });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.streakBroken);
    assert.equal(streak().currentStreak, 0);
  });

  test('after shield use, completing today continues the streak at 43', () => {
    seed({ days: 60, last: daysAgo(4), shieldUsed: false });
    streak().checkAndUseStreakShield();
    streak().recordGameCompletion();
    assert.equal(streak().currentStreak, 43);
  });
});

describe('ad repair window (owner feature 2026-08-16)', () => {
  test('1 missed day (last completed 2 days ago) → repairable, NO state change', () => {
    seed({ days: 7, last: daysAgo(2), shieldUsed: false });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.repairable);
    assert.equal(streak().currentStreak, 7, 'nothing written');
    assert.notEqual(streak().lastGameCompletedDate, null);
  });

  test('2 missed days (last completed 3 days ago) → repairable', () => {
    seed({ days: 7, last: daysAgo(3) });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.repairable);
  });

  test('3 missed days (last completed 4 days ago) → broken, no offer', () => {
    seed({ days: 7, last: daysAgo(4) });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.streakBroken);
    assert.equal(streak().currentStreak, 0);
  });

  test('the shield outranks repair: 56+ with unused shield takes the free shield path even on a 1-day miss', () => {
    seed({ days: 60, last: daysAgo(2), shieldUsed: false });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.shieldUsed);
    assert.equal(streak().currentStreak, 42);
  });

  test('a zero streak with a stale date is not repairable', () => {
    seed({ days: 0, last: daysAgo(2) });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.streakBroken);
  });

  test('missedDays: active → 0; 2 days ago → 1; 4 days ago → 3', () => {
    seed({ days: 7, last: daysAgo(1) });
    assert.equal(streak().missedDays, 0);
    seed({ days: 7, last: daysAgo(2) });
    assert.equal(streak().missedDays, 1);
    seed({ days: 7, last: daysAgo(4) });
    assert.equal(streak().missedDays, 3);
  });

  test("repairStreak: streak survives, clock moves to yesterday, today's completion continues it (7 → 8)", () => {
    seed({ days: 7, last: daysAgo(2), shieldUsed: false });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.repairable);

    streak().repairStreak();
    assert.equal(streak().currentStreak, 7);
    assert.equal(streak().isStreakActive, true);
    assert.equal(streak().missedDays, 0);

    streak().recordGameCompletion();
    assert.equal(streak().currentStreak, 8);
  });

  test('repairStreak leaves the shield flag untouched', () => {
    seed({ days: 20, last: daysAgo(2), shieldUsed: true });
    streak().repairStreak();
    assert.equal(streak().streakShieldUsedThisCycle, true);
  });

  test('declineStreakRepair performs the exact broken reset', () => {
    seed({ days: 7, last: daysAgo(2), shieldUsed: true });
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.repairable);

    streak().declineStreakRepair();
    assert.equal(streak().currentStreak, 0);
    assert.equal(streak().streakShieldUsedThisCycle, false);
    assert.equal(streak().lastGameCompletedDate, null);
  });
});

describe('perk getters', () => {
  test('thresholds 14/28/42/56 while active', () => {
    seed({ days: 13, last: daysAgo(1) });
    assert.equal(streak().hasFreeFastNotesPerk, false);

    seed({ days: 14, last: daysAgo(1) });
    assert.equal(streak().hasFreeFastNotesPerk, true);
    assert.equal(streak().hasExtraHintPerk, false);

    seed({ days: 28, last: daysAgo(1) });
    assert.equal(streak().hasExtraHintPerk, true);
    assert.equal(streak().hasExtraLifePerk, false);

    seed({ days: 42, last: daysAgo(1) });
    assert.equal(streak().hasExtraLifePerk, true);
    assert.equal(streak().hasStreakShield, false);

    seed({ days: 56, last: daysAgo(1), shieldUsed: false });
    assert.equal(streak().hasStreakShield, true);
  });

  test('used shield disarms hasStreakShield; other perks stay', () => {
    seed({ days: 60, last: daysAgo(1), shieldUsed: true });
    assert.equal(streak().hasStreakShield, false);
    assert.equal(streak().hasFreeFastNotesPerk, true);
    assert.equal(streak().hasExtraHintPerk, true);
    assert.equal(streak().hasExtraLifePerk, true);
  });

  test('inactive streak (2+ day gap) disables ALL perks', () => {
    seed({ days: 60, last: daysAgo(2), shieldUsed: false });
    assert.equal(streak().hasFreeFastNotesPerk, false);
    assert.equal(streak().hasExtraHintPerk, false);
    assert.equal(streak().hasExtraLifePerk, false);
    assert.equal(streak().hasStreakShield, false);
  });
});

describe('DayStreakBadge', () => {
  test('forStreak returns the highest qualifying badge', () => {
    assert.equal(DayStreakBadge.forStreak(0), null);
    assert.equal(DayStreakBadge.forStreak(1), DayStreakBadge.newcomer);
    assert.equal(DayStreakBadge.forStreak(2), DayStreakBadge.newcomer);
    assert.equal(DayStreakBadge.forStreak(3), DayStreakBadge.enthusiast);
    assert.equal(DayStreakBadge.forStreak(10), DayStreakBadge.weekWarrior);
    assert.equal(DayStreakBadge.forStreak(14), DayStreakBadge.dedicated);
    assert.equal(DayStreakBadge.forStreak(100), DayStreakBadge.sudokuMaster);
  });

  test('rawValues match legacy 1/3/7/14/28', () => {
    assert.deepEqual(DayStreakBadge.values.map((b) => b.rawValue), [1, 3, 7, 14, 28]);
  });
});

// ─── Web-only ─────────────────────────────────────────────────────────

describe('web build', () => {
  test('static day thresholds are the release values 14/28/42/56', () => {
    assert.equal(CompletionStreak.freeFastNotesDaysRequired, 14);
    assert.equal(CompletionStreak.extraHintDaysRequired, 28);
    assert.equal(CompletionStreak.extraLifeDaysRequired, 42);
    assert.equal(CompletionStreak.streakShieldDaysRequired, 56);
  });

  test('fromRawValue maps stored values and rejects others', () => {
    assert.equal(DayStreakBadge.fromRawValue(14), DayStreakBadge.dedicated);
    assert.equal(DayStreakBadge.fromRawValue(0), null);
    assert.equal(DayStreakBadge.fromRawValue(5), null);
  });

  test('perksFrom gives the shape Session expects', () => {
    seed({ days: 42, last: daysAgo(1) });
    assert.deepEqual(perksFrom(streak()), { hasExtraLifePerk: true, hasExtraHintPerk: true, hasFreeFastNotesPerk: true });
    seed({ days: 20, last: daysAgo(1) });
    assert.deepEqual(perksFrom(streak()), { hasExtraLifePerk: false, hasExtraHintPerk: false, hasFreeFastNotesPerk: true });
    seed({ days: 60, last: daysAgo(2) });
    assert.deepEqual(perksFrom(streak()), { hasExtraLifePerk: false, hasExtraHintPerk: false, hasFreeFastNotesPerk: false });
  });

  test('corrupt stored values read as defaults and never throw', () => {
    seed();
    store.set(KEY.current, 'seven');
    store.set(KEY.lastCompleted, 'not a date');
    store.set(KEY.shieldUsed, 'yes');
    store.set(KEY.highestBadge, 2.5);
    assert.equal(streak().currentStreak, 0);
    assert.equal(streak().lastGameCompletedDate, null);
    assert.equal(streak().streakShieldUsedThisCycle, false);
    assert.equal(streak().highestStreakBadge, null);
    assert.equal(streak().checkAndUseStreakShield(), StreakShieldResult.noAction);

    store._map.set(KEY.current, '{not json');
    store._map.set(KEY.lastCompleted, '{not json');
    assert.equal(streak().currentStreak, 0);
    assert.equal(streak().lastGameCompletedDate, null);
    streak().recordGameCompletion();
    assert.equal(streak().currentStreak, 1);
  });

  test('a completion just after midnight next to a DST change still continues the streak', () => {
    // Previous calendar day by components, not minus 24 h. Holds in any zone;
    // under America/New_York, Europe/Berlin or Australia/Sydney it exercises
    // the day after a 23-hour spring-forward day (where minus 24 h from
    // 00:30 lands two calendar days back) and the 25-hour fall-back days.
    const days = [
      [2026, 3, 9], [2026, 3, 30], [2026, 10, 5], // day after spring forward: US, EU, AU
      [2026, 11, 1], [2026, 10, 25], [2026, 4, 5], // fall back: US, EU, AU
    ];
    for (const [y, m, d] of days) {
      const at = new Date(y, m - 1, d, 0, 30);
      const yesterdayEvening = new Date(y, m - 1, d - 1, 23, 0);
      store = memoryStorage();
      store.set(KEY.current, 5);
      store.set(KEY.lastCompleted, yesterdayEvening.toISOString());
      assert.equal(streak({ at }).isStreakActive, true, `${y}-${m}-${d}`);
      streak({ at }).recordGameCompletion();
      assert.equal(streak({ at }).currentStreak, 6, `${y}-${m}-${d}`);
    }
  });
});
