// Daily Challenge progression (DailyChallenge), ported one-for-one from the
// app's test/game/daily_challenge_manager_test.dart. The web build has no
// Premium, no Remote Config / frozen launch date, no keychain flush and no
// debug tools: tests for those are registered as skipped with the reason,
// and Premium-only assertions inside shared tests are dropped (commented).
// Run: node --test _tools/tests/*.test.js
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DailyChallenge, DailyRules, DayState } from '../../play/sudoku/js/engine/daily.js';
import { memoryStorage } from '../../play/sudoku/js/engine/session.js';

const KEY = {
  cups: 'asapps.sudoku.daily.cups',
  unlocked: 'asapps.sudoku.daily.unlocked',
  celebrated: 'asapps.sudoku.daily.celebrated',
  results: 'asapps.sudoku.daily.results',
};

/** Dart's local DateTime(y, m, d, h) with a 1-based month. */
const D = (y, m, d, h = 0) => new Date(y, m - 1, d, h);
const sameInstant = (actual, expected, message) => {
  assert.ok(actual instanceof Date, message);
  assert.equal(actual.getTime(), expected.getTime(), message);
};

/** Global launch: Tue 2026-09-15. Fixed local "now": Thu 2026-09-17 noon. */
const LAUNCH = D(2026, 9, 15);
const NOW = D(2026, 9, 17, 12);

const RESULT = Object.freeze({ difficulty: 'Medium', seconds: 420, score: 1500, mistakes: 1 });

/** memoryStorage that counts set() calls per key. */
function countingStorage() {
  const inner = memoryStorage();
  const sets = new Map();
  return {
    get: inner.get,
    set: (k, v) => { sets.set(k, (sets.get(k) || 0) + 1); inner.set(k, v); },
    remove: inner.remove,
    _map: inner._map,
    setsOf: (k) => sets.get(k) || 0,
  };
}

let store;
beforeEach(() => {
  store = countingStorage();
});

const manager = ({ now, launch } = {}) =>
  new DailyChallenge({ storage: store, now: () => now ?? NOW, launchDate: launch ?? LAUNCH });

/** Seeds cups directly in the store (bypasses awardCup). */
const seedCups = (days) => {
  store.set(KEY.cups, [...(store.get(KEY.cups) ?? []), ...days.map(DailyRules.dateKey)]);
};

/** Every local day from `from` through `to` inclusive. */
const span = (from, to) => {
  const out = [];
  let d = DailyRules.dayOnly(from);
  while (DailyRules.compareDays(d, to) <= 0) {
    out.push(d);
    d = DailyRules.addDays(d, 1);
  }
  return out;
};

describe('clock & launch', () => {
  test('today/todayKey are the injected local day', () => {
    const m = manager();
    assert.equal(DailyRules.dateKey(m.today), '2026-09-17');
    assert.equal(m.todayKey, '2026-09-17');
    assert.equal(m.today.getHours(), 0);
  });

  test('forTest uses the injected launch date (no Remote Config)', () => {
    sameInstant(manager().launchDate, LAUNCH);
    sameInstant(manager({ launch: D(2026, 12, 20) }).launchDate, D(2026, 12, 20));
  });

  test('currentWeek is Monday … Sunday around today', () => {
    const week = manager().currentWeek().map(DailyRules.dateKey);
    assert.deepEqual(week, [
      '2026-09-14',
      '2026-09-15',
      '2026-09-16',
      '2026-09-17',
      '2026-09-18',
      '2026-09-19',
      '2026-09-20',
    ]);
  });
});

describe('stateFor', () => {
  test('before launch → beforeLaunch (even for Premium)', () => {
    assert.equal(manager().stateFor(D(2026, 9, 14)), DayState.beforeLaunch);
    assert.equal(manager().stateFor(D(2026, 8, 1)), DayState.beforeLaunch);
    // Premium assertion dropped: the web has no Premium.
  });

  test('after today → future (even for Premium)', () => {
    assert.equal(manager().stateFor(D(2026, 9, 18)), DayState.future);
    // Premium assertion dropped: the web has no Premium.
  });

  test('today without a cup → today; with a cup → earned', () => {
    assert.equal(manager().stateFor(D(2026, 9, 17, 22)), DayState.today);
    seedCups([D(2026, 9, 17)]);
    assert.equal(manager().stateFor(D(2026, 9, 17)), DayState.earned);
  });

  test('launch day itself is a challenge day', () => {
    assert.equal(manager().stateFor(LAUNCH), DayState.locked);
    assert.equal(manager({ now: D(2026, 9, 15, 9) }).stateFor(LAUNCH), DayState.today);
  });

  test('past day: locked → unlocked after unlockDay → earned with a cup', () => {
    const day = D(2026, 9, 16);
    assert.equal(manager().stateFor(day), DayState.locked);
    manager().unlockDay('2026-09-16');
    assert.equal(manager().stateFor(day), DayState.unlocked);
    seedCups([day]);
    assert.equal(manager().stateFor(day), DayState.earned);
  });

  test('Premium: past days are never locked', { skip: 'web has no Premium (isPremium is always false)' }, () => {});

  test('earned beats unlocked for a past day', () => {
    manager().unlockDay('2026-09-15');
    seedCups([D(2026, 9, 15)]);
    assert.equal(manager().stateFor(D(2026, 9, 15)), DayState.earned);
  });
});

describe('canPlay', () => {
  test('today, unlocked and earned days play; the rest do not', () => {
    const m = manager();
    assert.equal(m.canPlay(D(2026, 9, 17)), true, 'today');
    assert.equal(m.canPlay(D(2026, 9, 16)), false, 'locked');
    assert.equal(m.canPlay(D(2026, 9, 18)), false, 'future');
    assert.equal(m.canPlay(D(2026, 9, 14)), false, 'beforeLaunch');

    m.unlockDay('2026-09-16');
    assert.equal(m.canPlay(D(2026, 9, 16)), true, 'unlocked');

    seedCups([D(2026, 9, 15)]);
    assert.equal(m.canPlay(D(2026, 9, 15)), true, 'earned');
    // Premium assertion dropped: the web has no Premium.
  });
});

describe('unlockDay', () => {
  test('persists a sorted StringList under dailyChallengeUnlockedDays', () => {
    const m = manager();
    m.unlockDay('2026-09-16');
    m.unlockDay('2026-09-15');
    assert.deepEqual(store.get(KEY.unlocked), ['2026-09-15', '2026-09-16']);
    assert.equal(m.isUnlocked('2026-09-15'), true);
    assert.equal(m.isUnlocked('2026-09-17'), false);
  });

  test('is idempotent — a second unlock never duplicates or rewrites', () => {
    const m = manager();
    m.unlockDay('2026-09-16');
    const writesBefore = store.setsOf(KEY.unlocked);
    m.unlockDay('2026-09-16');
    assert.deepEqual(store.get(KEY.unlocked), ['2026-09-16']);
    // The app checks identical(); the web counts storage writes instead.
    assert.equal(store.setsOf(KEY.unlocked), writesBefore, 'no write on a no-op unlock');
  });

  test('survives a manager rebuild over the same store', () => {
    manager().unlockDay('2026-09-16');
    assert.equal(manager().stateFor(D(2026, 9, 16)), DayState.unlocked);
  });
});

describe('awardCup', () => {
  test('first completion → newCup, cup persisted, result recorded', () => {
    const m = manager();
    const award = m.awardCup('2026-09-17', RESULT);
    assert.equal(award.newCup, true);
    assert.equal(award.monthCompleted, false);
    assert.equal(award.monthKey, '2026-09');
    assert.deepEqual(store.get(KEY.cups), ['2026-09-17']);
    assert.equal(m.hasCup('2026-09-17'), true);
    assert.equal(m.totalCups, 1);

    const stored = m.resultFor('2026-09-17');
    assert.notEqual(stored, null);
    assert.equal(stored.difficulty, 'Medium');
    assert.equal(stored.seconds, 420);
    assert.equal(stored.score, 1500);
    assert.equal(stored.mistakes, 1);
    assert.equal(m.resultFor('2026-09-16'), null);
  });

  test('replay keeps the cup (newCup false) and keeps the BETTER score', () => {
    const m = manager();
    m.awardCup('2026-09-17', RESULT);

    const worse = { difficulty: 'Medium', seconds: 300, score: 900, mistakes: 0 };
    const replay = m.awardCup('2026-09-17', worse);
    assert.equal(replay.newCup, false);
    assert.equal(m.totalCups, 1);
    assert.equal(m.resultFor('2026-09-17').score, 1500, 'a lower-scoring replay must not overwrite the best');
    assert.equal(m.resultFor('2026-09-17').seconds, 420);

    const better = { difficulty: 'Medium', seconds: 800, score: 2100, mistakes: 2 };
    m.awardCup('2026-09-17', better);
    assert.equal(m.resultFor('2026-09-17').score, 2100);
    assert.equal(m.resultFor('2026-09-17').seconds, 800);
    assert.deepEqual(store.get(KEY.cups), ['2026-09-17']);
  });

  test('cups are stored sorted regardless of award order', () => {
    const m = manager();
    m.awardCup('2026-09-17', RESULT);
    m.awardCup('2026-09-15', RESULT);
    m.awardCup('2026-09-16', RESULT);
    assert.deepEqual(store.get(KEY.cups), ['2026-09-15', '2026-09-16', '2026-09-17']);
    assert.equal(m.cupsInMonth(2026, 9), 3);
    assert.equal(m.cupsInMonth(2026, 10), 0);
  });

  test('a corrupt results blob is ignored, not fatal', () => {
    // The app stores a JSON string; the web stores an object. Cover both a
    // wrong-typed value and raw bytes that are not JSON at all.
    store.set(KEY.results, '{not json');
    const m = manager();
    assert.equal(m.resultFor('2026-09-17'), null);
    m.awardCup('2026-09-17', RESULT);
    assert.equal(m.resultFor('2026-09-17').score, 1500);

    store._map.set(KEY.results, '{not json');
    assert.equal(m.resultFor('2026-09-17'), null);
    m.awardCup('2026-09-17', RESULT);
    assert.equal(m.resultFor('2026-09-17').score, 1500);
  });

  test('malformed date key still awards the cup but names no month', () => {
    const award = manager().awardCup('garbage', RESULT);
    assert.equal(award.newCup, true);
    assert.equal(award.monthKey, '');
    assert.equal(award.monthCompleted, false);
  });
});

describe('month trophies (launch mid-month 2026-09-15)', () => {
  test('daysRequiredForTrophy: launch-clamped first day … last day', () => {
    const m = manager();
    assert.equal(m.daysRequiredForTrophy(2026, 9), 16, '15 … 30');
    assert.equal(m.daysRequiredForTrophy(2026, 10), 31, 'AU DST starts 2026-10-04 — must still be 31');
    assert.equal(m.daysRequiredForTrophy(2027, 3), 31, 'US/EU DST starts in March — must still be 31');
    assert.equal(m.daysRequiredForTrophy(2027, 2), 28);
    assert.equal(m.daysRequiredForTrophy(2026, 8), 0, 'wholly before launch');
  });

  test('firstChallengeDay is launch-clamped, null before launch', () => {
    const m = manager();
    sameInstant(m.firstChallengeDay(2026, 9), LAUNCH);
    sameInstant(m.firstChallengeDay(2026, 10), D(2026, 10, 1));
    assert.equal(m.firstChallengeDay(2026, 8), null);
  });

  test('availableDaysInMonth: launch-clamped first day … today', () => {
    assert.equal(manager().availableDaysInMonth(2026, 9), 3, '15, 16, 17');
    assert.equal(manager().availableDaysInMonth(2026, 10), 0, 'month not started yet');
    assert.equal(manager().availableDaysInMonth(2026, 8), 0, 'before launch');

    const october = manager({ now: D(2026, 10, 5, 12) });
    assert.equal(october.availableDaysInMonth(2026, 9), 16, 'a finished month counts through its last day');
    assert.equal(october.availableDaysInMonth(2026, 10), 5);

    assert.equal(manager({ now: D(2026, 9, 15, 12) }).availableDaysInMonth(2026, 9), 1, 'launch day itself');
  });

  test('monthTrophyEarned needs EVERY day 15 … 30', () => {
    const m = manager({ now: D(2026, 10, 3, 12) });
    assert.equal(m.monthTrophyEarned(2026, 9), false, 'no cups');

    // All but one day.
    seedCups(span(D(2026, 9, 15), D(2026, 9, 29)));
    assert.equal(m.cupsInMonth(2026, 9), 15);
    assert.equal(m.monthTrophyEarned(2026, 9), false, 'the 30th is missing');

    seedCups([D(2026, 9, 30)]);
    assert.equal(m.monthTrophyEarned(2026, 9), true);
  });

  test('a gap in the middle of the month blocks the trophy', () => {
    const m = manager({ now: D(2026, 10, 3, 12) });
    seedCups(span(D(2026, 9, 15), D(2026, 9, 30)).filter((d) => d.getDate() !== 22));
    assert.equal(m.cupsInMonth(2026, 9), 15);
    assert.equal(m.monthTrophyEarned(2026, 9), false);
  });

  test('days before launch are not required (Sep 1 … 14 never needed)', () => {
    const m = manager({ now: D(2026, 10, 3, 12) });
    seedCups(span(D(2026, 9, 15), D(2026, 9, 30)));
    assert.equal(m.monthTrophyEarned(2026, 9), true);
    assert.equal(m.monthTrophyEarned(2026, 8), false, 'a month wholly before launch has no trophy');
  });

  test('the trophy can be completed ON the last day of the month', () => {
    const m = manager({ now: D(2026, 9, 30, 20) });
    seedCups(span(D(2026, 9, 15), D(2026, 9, 29)));
    assert.equal(m.monthTrophyEarned(2026, 9), false);

    const award = m.awardCup('2026-09-30', RESULT);
    assert.equal(award.newCup, true);
    assert.equal(award.monthCompleted, true, 'THIS cup completed the month');
    assert.equal(award.monthKey, '2026-09');
    assert.equal(m.monthTrophyEarned(2026, 9), true);
  });

  test('monthCompleted fires once — a replay after the trophy is false', () => {
    const m = manager({ now: D(2026, 10, 3, 12) });
    seedCups(span(D(2026, 9, 15), D(2026, 9, 30)));
    const replay = m.awardCup('2026-09-20', RESULT);
    assert.equal(replay.newCup, false);
    assert.equal(replay.monthCompleted, false);
  });

  test('an unlocked-and-completed missed day can finish the month late', () => {
    const m = manager({ now: D(2026, 10, 3, 12) });
    seedCups(span(D(2026, 9, 15), D(2026, 9, 30)).filter((d) => d.getDate() !== 22));
    m.unlockDay('2026-09-22');
    const award = m.awardCup('2026-09-22', RESULT);
    assert.equal(award.monthCompleted, true);
    assert.equal(m.monthTrophyEarned(2026, 9), true);
  });
});

describe('earnedTrophyMonths', () => {
  test('lists launch month … current month across a year boundary', () => {
    const launch = D(2026, 12, 20);
    const m = manager({ launch, now: D(2027, 2, 10, 12) });
    assert.deepEqual(m.earnedTrophyMonths(), []);

    seedCups(span(D(2026, 12, 20), D(2027, 1, 31)));
    assert.deepEqual(m.earnedTrophyMonths(), ['2026-12', '2027-01']);
    assert.equal(m.daysRequiredForTrophy(2026, 12), 12);
    assert.equal(m.daysRequiredForTrophy(2027, 1), 31);
  });

  test('a missing January day drops only January', () => {
    const m = manager({ launch: D(2026, 12, 20), now: D(2027, 2, 10, 12) });
    seedCups(span(D(2026, 12, 20), D(2027, 1, 31)).filter((d) => !(d.getMonth() + 1 === 1 && d.getDate() === 7)));
    assert.deepEqual(m.earnedTrophyMonths(), ['2026-12']);
  });

  test('the current, unfinished month is never listed', () => {
    const m = manager({ launch: D(2026, 12, 20), now: D(2027, 1, 15, 12) });
    seedCups(span(D(2026, 12, 20), D(2027, 1, 15)));
    assert.deepEqual(m.earnedTrophyMonths(), ['2026-12']);
  });
});

describe('markMonthCelebrated', () => {
  test('returns true once, then false; persists the month key', () => {
    const m = manager();
    assert.equal(m.monthCelebrated('2026-09'), false);
    assert.equal(m.markMonthCelebrated('2026-09'), true);
    assert.equal(m.monthCelebrated('2026-09'), true);
    assert.equal(m.markMonthCelebrated('2026-09'), false);
    assert.deepEqual(store.get(KEY.celebrated), ['2026-09']);

    assert.equal(manager().markMonthCelebrated('2026-09'), false, 'a rebuilt manager reads the same store');
    assert.equal(manager().markMonthCelebrated('2026-10'), true);
    assert.deepEqual(store.get(KEY.celebrated), ['2026-09', '2026-10']);
  });
});

// The app tests its DailyResult class directly; the web module keeps the
// codec private, so both tests run through awardCup / resultFor and the
// stored {d, s, sc, m} shape.
describe('DailyResult codec', () => {
  test('round-trips through toJson/fromJson', () => {
    const m = manager();
    m.awardCup('2026-09-17', RESULT);
    assert.deepEqual(store.get(KEY.results), { '2026-09-17': { d: 'Medium', s: 420, sc: 1500, m: 1 } });
    const back = m.resultFor('2026-09-17');
    assert.notEqual(back, null);
    assert.equal(back.difficulty, 'Medium');
    assert.equal(back.seconds, 420);
    assert.equal(back.score, 1500);
    assert.equal(back.mistakes, 1);
  });

  test('rejects malformed shapes', () => {
    store.set(KEY.results, {
      a: null,
      b: 'x',
      c: { d: 'Easy' },
      e: { d: 'Easy', s: '1', sc: 1, m: 0 },
    });
    const m = manager();
    assert.equal(m.resultFor('a'), null);
    assert.equal(m.resultFor('b'), null);
    assert.equal(m.resultFor('c'), null);
    assert.equal(m.resultFor('e'), null);
  });
});

describe('owner preview tools (debug)', () => {
  test('debugEarnMonth cups every required day (future days included) so the trophy is earned and uncelebrated',
    { skip: 'debug tools are not ported to the web' }, () => {});

  test('debugResetProgress wipes cups, unlocks, results, celebrations and the frozen launch date',
    { skip: 'debug tools and the frozen launch-date key are not ported to the web' }, () => {});
});

describe('currentStreak', () => {
  test('counts consecutive cups ending today', () => {
    seedCups([NOW, DailyRules.addDays(NOW, -1), DailyRules.addDays(NOW, -2)]);
    assert.equal(manager().currentStreak(), 3);
  });

  test("today's cup still open: counts back from yesterday", () => {
    seedCups([DailyRules.addDays(NOW, -1), DailyRules.addDays(NOW, -2)]);
    assert.equal(manager().currentStreak(), 2);
  });

  test('a gap yesterday breaks it, even with older cups', () => {
    seedCups([DailyRules.addDays(NOW, -2), DailyRules.addDays(NOW, -3)]);
    assert.equal(manager().currentStreak(), 0);
  });

  test('no cups at all → 0; today alone → 1', () => {
    assert.equal(manager().currentStreak(), 0);
    seedCups([NOW]);
    assert.equal(manager().currentStreak(), 1);
  });
});

// ─── Web-only ─────────────────────────────────────────────────────────

describe('web build', () => {
  test('isPremium is always false, so a past day stays locked until unlocked', () => {
    const m = manager();
    assert.equal(m.isPremium, false);
    assert.equal(m.stateFor(D(2026, 9, 16)), DayState.locked);
  });

  test('a missing or invalid launch date throws', () => {
    assert.throws(() => new DailyChallenge({ storage: store }), TypeError);
    assert.throws(() => new DailyChallenge({ storage: store, launchDate: new Date(NaN) }), TypeError);
  });

  test('corrupt key lists read as empty and never throw', () => {
    store.set(KEY.cups, 'nope');
    store.set(KEY.unlocked, { a: 1 });
    store._map.set(KEY.celebrated, '[not json');
    const m = manager();
    assert.equal(m.totalCups, 0);
    assert.equal(m.isUnlocked('2026-09-16'), false);
    assert.equal(m.monthCelebrated('2026-09'), false);
    assert.equal(m.stateFor(D(2026, 9, 16)), DayState.locked);
    // Writing over a corrupt value works.
    m.awardCup('2026-09-17', RESULT);
    m.unlockDay('2026-09-16');
    assert.equal(m.markMonthCelebrated('2026-09'), true);
    assert.deepEqual(store.get(KEY.cups), ['2026-09-17']);
    assert.deepEqual(store.get(KEY.unlocked), ['2026-09-16']);
    assert.deepEqual(store.get(KEY.celebrated), ['2026-09']);
  });

  test('duplicate stored keys count once (the app reads them through a Set)', () => {
    store.set(KEY.cups, ['2026-09-16', '2026-09-16', '2026-09-17']);
    const m = manager();
    assert.equal(m.totalCups, 2);
    assert.equal(m.cupsInMonth(2026, 9), 2);
  });

  test('accepts a millisecond clock like Session', () => {
    const m = new DailyChallenge({ storage: store, now: () => NOW.getTime(), launchDate: LAUNCH });
    assert.equal(m.todayKey, '2026-09-17');
  });

  test('launchDate is a copy: mutating it changes nothing', () => {
    const launch = D(2026, 9, 15);
    const m = new DailyChallenge({ storage: store, now: () => NOW, launchDate: launch });
    launch.setDate(1);
    m.launchDate.setDate(1);
    sameInstant(m.launchDate, LAUNCH);
  });
});
