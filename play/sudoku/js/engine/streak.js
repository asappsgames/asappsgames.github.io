/**
 * Completion-day streak and its perks.
 *
 * Port of the Flutter app's lib/game/streak_perks.dart (itself ported from
 * the legacy Swift ProfileManager). A streak counts consecutive LOCAL
 * calendar days with at least one completed game; perks unlock at 14 / 28 /
 * 42 / 56 days while the streak is active (completed today or yesterday).
 *
 * The legacy quirks are kept exactly: the gap-reset path (streak back to 1)
 * does NOT update the highest badge; the shield fires on ANY gap length once
 * the streak is 56+ and the shield is unused; a 1-2 day miss is
 * "repairable" and writes nothing until repairStreak() or
 * declineStreakRepair().
 *
 * Web differences from the app: methods are synchronous (storage is
 * synchronous); the thresholds are always the release values (the app's
 * debugFastPerks 1/2/3/4 does not exist here); there is no keychain mirror.
 * Clearing the last-completed date removes the key (the app writes '', its
 * removal-equivalent); both read back as null.
 *
 * Storage (injected {get, set, remove} of JSON-able values):
 *   asapps.sudoku.streak.current        integer streak
 *   asapps.sudoku.streak.lastCompleted  UTC ISO-8601 string, read back as local
 *   asapps.sudoku.streak.shieldUsed     boolean
 *   asapps.sudoku.streak.highestBadge   badge rawValue 1/3/7/14/28
 * A corrupt value reads as the default (0 / null / false); nothing throws.
 */

const KEY = {
  current: 'asapps.sudoku.streak.current',
  lastCompleted: 'asapps.sudoku.streak.lastCompleted',
  shieldUsed: 'asapps.sudoku.streak.shieldUsed',
  highestBadge: 'asapps.sudoku.streak.highestBadge',
};

const DAY_MS = 86400000;

const badge = (name, rawValue) => Object.freeze({ name, rawValue });
const BADGES = Object.freeze([
  badge('newcomer', 1),
  badge('enthusiast', 3),
  badge('weekWarrior', 7),
  badge('dedicated', 14),
  badge('sudokuMaster', 28),
]);

/** Day-streak badges; rawValues 1/3/7/14/28 are what gets stored. */
export const DayStreakBadge = Object.freeze({
  newcomer: BADGES[0],
  enthusiast: BADGES[1],
  weekWarrior: BADGES[2],
  dedicated: BADGES[3],
  sudokuMaster: BADGES[4],
  /** In ascending order. */
  values: BADGES,

  /** Highest badge a streak qualifies for, null below 1. */
  forStreak(streak) {
    let best = null;
    for (const b of BADGES) if (streak >= b.rawValue) best = b;
    return best;
  },

  /** The badge with this rawValue, or null. */
  fromRawValue(rawValue) {
    for (const b of BADGES) if (b.rawValue === rawValue) return b;
    return null;
  },
});

/** Outcome of the app-open shield check. */
export const StreakShieldResult = Object.freeze({
  /** Streak is fine (completed today or yesterday), or there is none. */
  noAction: 'noAction',
  /** Shield consumed: streak protected at the 42-day tier. */
  shieldUsed: 'shieldUsed',
  /**
   * Broken, but inside the repair window (1-2 fully-missed days, no
   * shield). NOTHING was written: the caller either restores with
   * repairStreak() or finalizes with declineStreakRepair().
   */
  repairable: 'repairable',
  /** Streak was broken and reset to 0. */
  streakBroken: 'streakBroken',
});

/** Dart's local DateTime(y, m0 + 1, d) with overflow; years 0-99 literal. */
function localDay(y, m0, d) {
  const t = new Date(2000, 0, 1);
  t.setFullYear(y, m0, d);
  return t;
}

function utcDayMs(y, m0, d) {
  const t = new Date(0);
  t.setUTCFullYear(y, m0, d);
  return t.getTime();
}

const isSameCalendarDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * The previous CALENDAR day at local midnight (component arithmetic, not
 * minus 24 h: on a 25-hour DST fall-back day, minus 24 h from an
 * early-morning time lands two calendar days back).
 */
const previousCalendarDay = (d) => localDay(d.getFullYear(), d.getMonth(), d.getDate() - 1);

export class CompletionStreak {
  /**
   * @param {object} deps
   * @param {{get(k:string):any, set(k:string,v:any):void, remove(k:string):void}} deps.storage
   * @param {() => (Date|number)} [deps.now] clock (a Date, or ms)
   */
  constructor({ storage, now = () => new Date() }) {
    this.storage = storage;
    this._now = now;
  }

  /** Free Fast Notes: 14+ day streak. */
  static get freeFastNotesDaysRequired() {
    return 14;
  }

  /** +1 hint per game: 28+ day streak. */
  static get extraHintDaysRequired() {
    return 28;
  }

  /** +1 allowed mistake: 42+ day streak. */
  static get extraLifeDaysRequired() {
    return 42;
  }

  /** Streak Shield: 56+ day streak. */
  static get streakShieldDaysRequired() {
    return 56;
  }

  // ─── Storage ────────────────────────────────────────────────────

  _read(key) {
    try {
      return this.storage.get(key) ?? null;
    } catch {
      return null;
    }
  }

  _getInt(key) {
    const v = this._read(key);
    return Number.isInteger(v) ? v : 0;
  }

  _clock() {
    return new Date(this._now());
  }

  // ─── State ──────────────────────────────────────────────────────

  get currentStreak() {
    return this._getInt(KEY.current);
  }

  /** Last completion instant in local time, null when unset or unreadable. */
  get lastGameCompletedDate() {
    const raw = this._read(KEY.lastCompleted);
    if (typeof raw !== 'string' || raw === '') return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  get streakShieldUsedThisCycle() {
    return this._read(KEY.shieldUsed) === true;
  }

  /** Highest badge ever earned (never resets), null when none. */
  get highestStreakBadge() {
    return DayStreakBadge.fromRawValue(this._getInt(KEY.highestBadge));
  }

  /** Active when a game was completed today or yesterday. */
  get isStreakActive() {
    const last = this.lastGameCompletedDate;
    if (last === null) return false;
    const today = this._clock();
    if (isSameCalendarDay(last, today)) return true;
    return isSameCalendarDay(last, previousCalendarDay(today));
  }

  // ─── Mutations ──────────────────────────────────────────────────

  /**
   * Called when a game is completed:
   *   - same day → streak unchanged, date refreshed;
   *   - consecutive day → +1, badge write-through, and the shield re-arms
   *     once the streak is back at >= 56;
   *   - gap > 1 day → reset to 1 (legacy quirk: NO badge update);
   *   - first ever completion → 1, badge write-through.
   */
  recordGameCompletion() {
    const today = this._clock();
    const last = this.lastGameCompletedDate;

    if (last !== null) {
      if (isSameCalendarDay(last, today)) {
        this._setLastCompletedDate(today);
        return;
      }

      if (isSameCalendarDay(last, previousCalendarDay(today))) {
        const newStreak = this.currentStreak + 1;
        this._saveStreak(newStreak);
        this._setLastCompletedDate(today);
        this._updateHighestStreakBadge();
        if (newStreak >= CompletionStreak.streakShieldDaysRequired && this.streakShieldUsedThisCycle) {
          this.storage.set(KEY.shieldUsed, false);
        }
        return;
      }

      // More than one day gap: reset to 1 (no badge update).
      this._saveStreak(1);
      this._setLastCompletedDate(today);
      return;
    }

    // First game ever completed.
    this._saveStreak(1);
    this._setLastCompletedDate(today);
    this._updateHighestStreakBadge();
  }

  /**
   * App-open check. When the streak is broken (last completion neither
   * today nor yesterday, ANY gap):
   *   - streak >= 56 and shield unused → consume: streak = 42, flag set,
   *     last-completed date moved to yesterday so the streak continues;
   *   - 1-2 fully-missed days → repairable, NO writes;
   *   - otherwise → streak 0, flag cleared, date cleared.
   * @returns {string} one of StreakShieldResult
   */
  checkAndUseStreakShield() {
    const last = this.lastGameCompletedDate;
    if (last === null) return StreakShieldResult.noAction;

    const today = this._clock();
    const yesterday = previousCalendarDay(today);
    if (isSameCalendarDay(last, today) || isSameCalendarDay(last, yesterday)) {
      return StreakShieldResult.noAction;
    }

    if (this.currentStreak >= CompletionStreak.streakShieldDaysRequired && !this.streakShieldUsedThisCycle) {
      this._saveStreak(CompletionStreak.extraLifeDaysRequired);
      this.storage.set(KEY.shieldUsed, true);
      this._setLastCompletedDate(yesterday);
      return StreakShieldResult.shieldUsed;
    }

    if (this.currentStreak > 0 && this.missedDays <= 2) {
      return StreakShieldResult.repairable;
    }

    this._resetBrokenStreak();
    return StreakShieldResult.streakBroken;
  }

  /**
   * Fully-missed calendar days between the last completion and today
   * (completed yesterday → 0). UTC-date arithmetic keeps it exact across DST.
   */
  get missedDays() {
    const last = this.lastGameCompletedDate;
    if (last === null) return 0;
    const today = this._clock();
    const gap = Math.trunc(
      (utcDayMs(today.getFullYear(), today.getMonth(), today.getDate()) -
        utcDayMs(last.getFullYear(), last.getMonth(), last.getDate())) / DAY_MS,
    );
    return gap <= 1 ? 0 : gap - 1;
  }

  /**
   * Repair of a repairable break (after an earned rewarded ad): the streak
   * survives and the clock moves to yesterday, so today's completion
   * continues it. The shield flag is untouched.
   */
  repairStreak() {
    this._setLastCompletedDate(previousCalendarDay(this._clock()));
  }

  /** Finalizes a declined (or unfundable) repair: the exact broken reset. */
  declineStreakRepair() {
    this._resetBrokenStreak();
  }

  _resetBrokenStreak() {
    this._saveStreak(0);
    this.storage.set(KEY.shieldUsed, false);
    this.storage.remove(KEY.lastCompleted);
  }

  // ─── Perks (all gated on an active streak) ──────────────────────

  get hasFreeFastNotesPerk() {
    return this.isStreakActive && this.currentStreak >= CompletionStreak.freeFastNotesDaysRequired;
  }

  get hasExtraHintPerk() {
    return this.isStreakActive && this.currentStreak >= CompletionStreak.extraHintDaysRequired;
  }

  get hasExtraLifePerk() {
    return this.isStreakActive && this.currentStreak >= CompletionStreak.extraLifeDaysRequired;
  }

  /** Armed at 56+ days and not yet used this cycle. */
  get hasStreakShield() {
    return (
      this.isStreakActive &&
      this.currentStreak >= CompletionStreak.streakShieldDaysRequired &&
      !this.streakShieldUsedThisCycle
    );
  }

  // ─── Private ────────────────────────────────────────────────────

  _saveStreak(streak) {
    this.storage.set(KEY.current, streak);
  }

  _setLastCompletedDate(date) {
    this.storage.set(KEY.lastCompleted, date.toISOString());
  }

  /** Raises the stored highest badge when the current streak's badge beats it. */
  _updateHighestStreakBadge() {
    const current = DayStreakBadge.forStreak(this.currentStreak);
    if (current === null) return;
    const highest = this.highestStreakBadge?.rawValue ?? 0;
    if (current.rawValue > highest) this.storage.set(KEY.highestBadge, current.rawValue);
  }
}

/**
 * The perks a game starts with, in the shape Session's deps.perks returns:
 * `new Session({ ..., perks: () => perksFrom(streak) })`.
 * @param {CompletionStreak} streak
 */
export function perksFrom(streak) {
  return {
    hasExtraLifePerk: streak.hasExtraLifePerk,
    hasExtraHintPerk: streak.hasExtraHintPerk,
    hasFreeFastNotesPerk: streak.hasFreeFastNotesPerk,
  };
}
