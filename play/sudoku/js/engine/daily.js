/**
 * Daily Challenge: one deterministic puzzle per LOCAL calendar day from the
 * launch date, difficulty by weekday, a cup per completed day, a trophy per
 * fully completed month.
 *
 * Port of the Flutter app's lib/game/daily_challenge_rules.dart (DailyRules,
 * pure date functions) and lib/game/daily_challenge_manager.dart
 * (DailyChallenge, the progression over injected storage).
 *
 * Dates are JS Date objects in LOCAL time; day arithmetic runs in y/m/d space
 * (never ±24 h) so DST changes never shift a day, and day differences run in
 * UTC space. Months passed as (year, month) arguments are 1-based, as in the
 * app. Every method is synchronous (storage is synchronous).
 *
 * Web differences from the app:
 *   - No Premium: isPremium is always false, so a past day without a cup is
 *     locked until unlockDay() (an ad, once ads exist).
 *   - No Remote Config and no frozen launch-date key: the launch date is
 *     injected (the page passes the web launch day), so it can never move
 *     under existing progress. The app's compiled defaultLaunchDate is not
 *     used.
 *   - No keychain flush (the app mirrors to the keychain after each change).
 *   - No owner debug tools (debugEarnMonth / debugResetProgress).
 *   - Storage holds JSON-able values: cups, unlocked days and celebrated
 *     months as sorted arrays of keys, results as an object keyed by date
 *     (the app stores a JSON string). A result keeps the app's compact shape
 *     {d, s, sc, m}. A corrupt value reads as empty; nothing here throws on
 *     bad storage.
 */

// ─── Date helpers ──────────────────────────────────────────────────

const DAY_MS = 86400000;

/**
 * Dart's local DateTime(y, m0 + 1, d): month/day overflow rolls over, and
 * years 0-99 stay literal (the JS Date constructor would map them to 19xx).
 */
function localDay(y, m0, d) {
  const t = new Date(2000, 0, 1);
  t.setFullYear(y, m0, d);
  return t;
}

/** Milliseconds of DateTime.utc(y, m0 + 1, d) (years 0-99 literal too). */
function utcDayMs(y, m0, d) {
  const t = new Date(0);
  t.setUTCFullYear(y, m0, d);
  return t.getTime();
}

/** Whole days from UTC day b to UTC day a (Dart Duration.inDays). */
const daysBetween = (aMs, bMs) => Math.trunc((aMs - bMs) / DAY_MS);

/** Dart DateTime.weekday: Monday = 1 … Sunday = 7 (local). */
const weekdayOf = (d) => ((d.getDay() + 6) % 7) + 1;

/** Dart's % for a positive divisor: never negative. */
const mod = (a, n) => ((a % n) + n) % n;

const pad = (n, width) => String(n).padStart(width, '0');

// ─── Rules ─────────────────────────────────────────────────────────

/**
 * Owner-approved weekly rhythm (index = weekday - 1, Monday first):
 * Easy · Medium · Hard · Medium · Hard · Expert · Master.
 */
const WEEKDAY_DIFFICULTY = Object.freeze(['Easy', 'Medium', 'Hard', 'Medium', 'Hard', 'Expert', 'Master']);

/**
 * FROZEN bank sizes at the feature's release. The daily index is taken
 * modulo these; never bump them, or every past date maps to another puzzle.
 */
const BANK_SIZES = Object.freeze({
  Easy: 3000,
  Medium: 3312,
  Hard: 999,
  Expert: 6885,
  Master: 528,
});

/**
 * Affine stride over the per-difficulty occurrence ordinal. 2027 is prime
 * and divides none of the bank sizes, so each difficulty cycles through its
 * whole bank before any repeat.
 */
const PUZZLE_STEP = 2027;

/** Weekdays (Monday = 1) on which each difficulty occurs. */
const WEEKDAYS_OF = Object.freeze({
  Easy: Object.freeze([1]),
  Medium: Object.freeze([2, 4]),
  Hard: Object.freeze([3, 5]),
  Expert: Object.freeze([6]),
  Master: Object.freeze([7]),
});

/** DateTime.utc(2026, 9, 1): ordinal epoch. */
const EPOCH_MS = utcDayMs(2026, 8, 1);
/** The epoch's UTC weekday (Tuesday = 2), as Dart reads it on a UTC DateTime. */
const EPOCH_WEEKDAY = ((new Date(EPOCH_MS).getUTCDay() + 6) % 7) + 1;

/** Difficulty of the day's puzzle: 'Easy' | 'Medium' | 'Hard' | 'Expert' | 'Master'. */
function difficultyFor(day) {
  return WEEKDAY_DIFFICULTY[weekdayOf(day) - 1];
}

/** Local calendar day, midnight. */
function dayOnly(d) {
  return localDay(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Day arithmetic in y/m/d space so DST changes never shift a day. */
function addDays(d, days) {
  return localDay(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

/** Monday of d's week (local). */
function weekStart(d) {
  return addDays(dayOnly(d), 1 - weekdayOf(d));
}

/** Last day of a month (month 1-based). */
function lastDayOfMonth(year, month) {
  return localDay(year, month, 0);
}

/** 'yyyy-MM-dd' of the LOCAL day. */
function dateKey(d) {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;
}

/** 'yyyy-MM' of the LOCAL day. */
function monthKey(d) {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1, 2)}`;
}

/** Inverse of dateKey; null for anything malformed. */
function parseDateKey(key) {
  if (typeof key !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (m === null) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const parsed = localDay(y, mo - 1, d);
  if (parsed.getMonth() + 1 !== mo || parsed.getDate() !== d) return null; // e.g. Feb 30
  return parsed;
}

/** Days since 2026-09-01, computed in UTC space (DST-proof). */
function dayOrdinal(d) {
  return daysBetween(utcDayMs(d.getFullYear(), d.getMonth(), d.getDate()), EPOCH_MS);
}

/**
 * How many days with day's difficulty precede it since the epoch week
 * (0 for the first occurrence). Indexing by occurrence, not by raw day
 * ordinal, is what keeps two-weekday classes repeat-free.
 */
function occurrenceOrdinal(day) {
  const weekdays = WEEKDAYS_OF[difficultyFor(day)];
  // Days since the Monday of the epoch's week (floor division so dates
  // before the epoch stay consistent).
  const sinceMonday = dayOrdinal(day) + (EPOCH_WEEKDAY - 1);
  const weeks = (sinceMonday - mod(sinceMonday, 7)) / 7; // exact
  return weeks * weekdays.length + weekdays.indexOf(weekdayOf(day));
}

/** Index into the day's difficulty bank: the same for every player. */
function puzzleIndex(day) {
  const size = BANK_SIZES[difficultyFor(day)];
  const n = mod(occurrenceOrdinal(day), size);
  return (n * PUZZLE_STEP) % size;
}

/** -1 / 0 / 1 like Dart's compareTo, on local days only. */
function compareDays(a, b) {
  const ta = dayOnly(a).getTime();
  const tb = dayOnly(b).getTime();
  return ta < tb ? -1 : ta > tb ? 1 : 0;
}

/** Pure Daily Challenge date rules (DailyChallengeRules). */
export const DailyRules = Object.freeze({
  weekdayDifficulty: WEEKDAY_DIFFICULTY,
  bankSizes: BANK_SIZES,
  puzzleStep: PUZZLE_STEP,
  difficultyFor,
  dayOnly,
  addDays,
  weekStart,
  lastDayOfMonth,
  dateKey,
  monthKey,
  parseDateKey,
  dayOrdinal,
  occurrenceOrdinal,
  puzzleIndex,
  compareDays,
});

// ─── Manager ───────────────────────────────────────────────────────

/** How one calendar day presents on the strip and the calendar page. */
export const DayState = Object.freeze({
  /** Before the launch date: flat, no puzzle, never locked. */
  beforeLaunch: 'beforeLaunch',
  /** After today: faded, not tappable. */
  future: 'future',
  /** Today, cup not yet earned: tap plays. */
  today: 'today',
  /** Cup earned (today or past): tap shows the result / replays. */
  earned: 'earned',
  /** Past day without a cup, not unlocked: needs an unlock. */
  locked: 'locked',
  /** Past day without a cup that is playable (unlocked). */
  unlocked: 'unlocked',
});

const KEY = {
  cups: 'asapps.sudoku.daily.cups',
  unlocked: 'asapps.sudoku.daily.unlocked',
  celebrated: 'asapps.sudoku.daily.celebrated',
  results: 'asapps.sudoku.daily.results',
};

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** DailyResult.toJson: {difficulty, seconds, score, mistakes} → {d, s, sc, m}. */
const resultToJson = (r) => ({ d: r.difficulty, s: r.seconds, sc: r.score, m: r.mistakes });

/** DailyResult.fromJson: the stored shape back, or null when malformed. */
function resultFromJson(json) {
  if (!isPlainObject(json)) return null;
  const { d, s, sc, m } = json;
  if (typeof d !== 'string' || !Number.isInteger(s) || !Number.isInteger(sc) || !Number.isInteger(m)) return null;
  return { difficulty: d, seconds: s, score: sc, mistakes: m };
}

export class DailyChallenge {
  /**
   * @param {object} deps
   * @param {{get(k:string):any, set(k:string,v:any):void, remove(k:string):void}} deps.storage
   * @param {() => (Date|number)} [deps.now] clock (a Date, or ms)
   * @param {Date} deps.launchDate the web launch day (local)
   */
  constructor({ storage, now = () => new Date(), launchDate }) {
    if (!(launchDate instanceof Date) || Number.isNaN(launchDate.getTime())) {
      throw new TypeError('DailyChallenge: launchDate must be a valid Date');
    }
    this.storage = storage;
    this._now = now;
    this._launch = new Date(launchDate.getTime());
  }

  // ─── Clock & launch ─────────────────────────────────────────────

  /** Today, local midnight. */
  get today() {
    return dayOnly(new Date(this._now()));
  }

  get todayKey() {
    return dateKey(this.today);
  }

  /** The injected launch date (a copy). */
  get launchDate() {
    return new Date(this._launch.getTime());
  }

  /** Always false on the web (no Premium). */
  get isPremium() {
    return false;
  }

  // ─── Storage ────────────────────────────────────────────────────

  _read(key) {
    try {
      return this.storage.get(key) ?? null;
    } catch {
      return null;
    }
  }

  /** A stored key list as a Set; anything corrupt reads as empty. */
  _set(key) {
    const v = this._read(key);
    return new Set(Array.isArray(v) ? v.filter((k) => typeof k === 'string') : []);
  }

  _writeSet(key, set) {
    this.storage.set(key, [...set].sort());
  }

  get _cups() {
    return this._set(KEY.cups);
  }

  get _unlocked() {
    return this._set(KEY.unlocked);
  }

  get _celebrated() {
    return this._set(KEY.celebrated);
  }

  get _results() {
    const v = this._read(KEY.results);
    return isPlainObject(v) ? v : {};
  }

  hasCup(dateKey) {
    return this._cups.has(dateKey);
  }

  isUnlocked(dateKey) {
    return this._unlocked.has(dateKey);
  }

  get totalCups() {
    return this._cups.size;
  }

  /** @returns {{difficulty:string, seconds:number, score:number, mistakes:number}|null} */
  resultFor(dateKey) {
    const results = this._results;
    return Object.prototype.hasOwnProperty.call(results, dateKey) ? resultFromJson(results[dateKey]) : null;
  }

  // ─── Day state ──────────────────────────────────────────────────

  /** @returns {string} one of DayState */
  stateFor(day) {
    const d = dayOnly(day);
    if (compareDays(d, this._launch) < 0) return DayState.beforeLaunch;
    const cmp = compareDays(d, this.today);
    if (cmp > 0) return DayState.future;
    const key = dateKey(d);
    if (this._cups.has(key)) return DayState.earned;
    if (cmp === 0) return DayState.today;
    if (this.isPremium || this._unlocked.has(key)) return DayState.unlocked;
    return DayState.locked;
  }

  /** Today, an unlocked past day, or a replay of an earned day. */
  canPlay(day) {
    switch (this.stateFor(day)) {
      case DayState.today:
      case DayState.unlocked:
      case DayState.earned:
        return true;
      default:
        return false;
    }
  }

  /** Monday … Sunday of the current week (local days). */
  currentWeek() {
    const start = weekStart(this.today);
    const out = [];
    for (let i = 0; i < 7; i++) out.push(addDays(start, i));
    return out;
  }

  // ─── Mutations ──────────────────────────────────────────────────

  /** Permanently unlock a past day. A no-op (no write) when already unlocked. */
  unlockDay(dateKey) {
    const set = this._unlocked;
    if (set.has(dateKey)) return;
    set.add(dateKey);
    this._writeSet(KEY.unlocked, set);
  }

  /**
   * Awards the cup for dateKey (the PUZZLE's date, not the clock's) and
   * records the result. Idempotent: a replay keeps the cup and keeps the
   * better score.
   * @param {string} dateKey
   * @param {{difficulty:string, seconds:number, score:number, mistakes:number}} result
   * @returns {{newCup:boolean, monthCompleted:boolean, monthKey:string}}
   */
  awardCup(dateKey, result) {
    const day = parseDateKey(dateKey);
    const month = day === null ? '' : monthKey(day);
    const hadTrophy = day !== null && this.monthTrophyEarned(day.getFullYear(), day.getMonth() + 1);

    const cups = this._cups;
    const newCup = !cups.has(dateKey);
    if (newCup) {
      cups.add(dateKey);
      this._writeSet(KEY.cups, cups);
    }
    const results = this._results;
    const previous = Object.prototype.hasOwnProperty.call(results, dateKey) ? resultFromJson(results[dateKey]) : null;
    if (previous === null || result.score > previous.score) {
      results[dateKey] = resultToJson(result);
      this.storage.set(KEY.results, results);
    }
    const hasTrophy = day !== null && this.monthTrophyEarned(day.getFullYear(), day.getMonth() + 1);
    return { newCup, monthCompleted: !hadTrophy && hasTrophy, monthKey: month };
  }

  /** Marks a month's trophy celebration as shown; false when it already was. */
  markMonthCelebrated(monthKey) {
    const set = this._celebrated;
    if (set.has(monthKey)) return false;
    set.add(monthKey);
    this._writeSet(KEY.celebrated, set);
    return true;
  }

  // ─── Months & trophies (month 1-based) ──────────────────────────

  /** First challenge day of the month (launch-clamped), or null when the whole month precedes the launch. */
  firstChallengeDay(year, month) {
    const first = localDay(year, month - 1, 1);
    const last = lastDayOfMonth(year, month);
    const start = compareDays(this._launch, first) > 0 ? this.launchDate : first;
    return compareDays(start, last) > 0 ? null : start;
  }

  /** Days the trophy needs: launch-clamped first day … last day of month. */
  daysRequiredForTrophy(year, month) {
    const start = this.firstChallengeDay(year, month);
    if (start === null) return 0;
    const last = lastDayOfMonth(year, month);
    // Same month by construction → plain day arithmetic (DST-proof).
    return last.getDate() - start.getDate() + 1;
  }

  /** Days that have existed so far: launch-clamped first day … today. */
  availableDaysInMonth(year, month) {
    const start = this.firstChallengeDay(year, month);
    if (start === null) return 0;
    const last = lastDayOfMonth(year, month);
    const today = this.today;
    const end = compareDays(today, last) < 0 ? today : last;
    const span = daysBetween(
      utcDayMs(end.getFullYear(), end.getMonth(), end.getDate()),
      utcDayMs(start.getFullYear(), start.getMonth(), start.getDate()),
    ) + 1;
    return span < 0 ? 0 : span;
  }

  /**
   * Consecutive earned days ending today, or ending yesterday while today's
   * cup is still open. 0 when yesterday has no cup either.
   */
  currentStreak() {
    const cups = this._cups;
    let d = this.today;
    if (!cups.has(dateKey(d))) d = addDays(d, -1);
    let n = 0;
    while (cups.has(dateKey(d))) {
      n++;
      d = addDays(d, -1);
    }
    return n;
  }

  cupsInMonth(year, month) {
    const prefix = monthKey(localDay(year, month - 1, 1));
    let n = 0;
    for (const k of this._cups) if (k.startsWith(`${prefix}-`)) n++;
    return n;
  }

  /** Every required day of the month has its cup. */
  monthTrophyEarned(year, month) {
    const start = this.firstChallengeDay(year, month);
    if (start === null) return false;
    const last = lastDayOfMonth(year, month);
    const cups = this._cups;
    let d = start;
    while (compareDays(d, last) <= 0) {
      if (!cups.has(dateKey(d))) return false;
      d = addDays(d, 1);
    }
    return true;
  }

  /** Month keys, launch month … current month, whose trophy is earned. */
  earnedTrophyMonths() {
    const out = [];
    let y = this._launch.getFullYear();
    let m = this._launch.getMonth() + 1;
    const today = this.today;
    const ty = today.getFullYear();
    const tm = today.getMonth() + 1;
    while (y < ty || (y === ty && m <= tm)) {
      if (this.monthTrophyEarned(y, m)) out.push(monthKey(localDay(y, m - 1, 1)));
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
    return out;
  }

  monthCelebrated(monthKey) {
    return this._celebrated.has(monthKey);
  }
}
