/**
 * Daily Challenge: today's deal per game, completion and day streak.
 *
 * Port of the streak / completion rules shared by the app's
 * daily_challenge_service.dart, spider_daily_challenge_service.dart and
 * freecell_daily_challenge_service.dart (identical logic, one record per
 * game), and of SolvableDealService's daily deal choice (precomputed by the
 * Dart harness into data/daily/YYYY-MM.json).
 *
 * The web plays TODAY's challenge only: past days cost a rewarded ad in the
 * app, and ads come later. Dates are the player's local calendar day, like
 * the app (YYYYMMDD seed, resets at local midnight).
 */

/** First day the web daily exists: the day before publishing (the Americas
 * are a day behind Australia when it goes live). Set at publish time. */
export const WEB_DAILY_LAUNCH = '20261217';

/** YYYYMMDD of a local date. */
export function dateString(d) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

/** Local Date from YYYYMMDD, or null when malformed (the app's _parseDateString). */
export function parseDateString(s) {
  if (typeof s !== 'string' || s.length !== 8 || !/^\d{8}$/.test(s)) return null;
  const y = +s.slice(0, 4), m = +s.slice(4, 6), day = +s.slice(6, 8);
  if (m < 1 || m > 12 || day < 1 || day > 31) return null;
  return new Date(y, m - 1, day);
}

/** Whole calendar days from a to b, DST-proof (day_math.dart calendarDaysBetween). */
export function calendarDaysBetween(a, b) {
  const au = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const bu = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((bu - au) / 86400000);
}

const GAMES = ['klondike', 'spider', 'freecell'];

/**
 * One game's daily record (the app's per-service state, minus past-day
 * unlocks, replays, leaderboards and month trophies).
 */
function emptyRecord() {
  return {
    streak: 0, best: 0, last: null, // last = lastCompletedDate (YYYYMMDD)
    totalCompleted: 0, totalAttempts: 0,
    day: null,            // the date the today-fields belong to
    done: false, attempts: 0, bestTime: null, bestMoves: null, bestScore: null,
  };
}

export class DailyBook {
  /**
   * @param {import('./store.js').Store} store
   * @param {() => Date} [now] injectable clock (tests)
   */
  constructor(store, now = () => new Date()) {
    this.store = store;
    this.now = now;
    const saved = store.get('daily', {}) || {};
    this.r = {};
    for (const g of GAMES) this.r[g] = { ...emptyRecord(), ...(saved[g] || {}) };
  }

  _save() { this.store.set('daily', this.r); }

  /** Today's YYYYMMDD. */
  today() { return dateString(this.now()); }

  /** Whether the web has a daily today (on or after launch). */
  isAvailable() { return this.today() >= WEB_DAILY_LAUNCH; }

  /** The record for `game`, rolled over to today and with the streak checked. */
  rec(game) {
    const r = this.r[game];
    const today = this.today();
    if (r.day !== today) {
      r.day = today; r.done = false; r.attempts = 0;
      r.bestTime = null; r.bestMoves = null; r.bestScore = null;
    }
    this._checkStreakValidity(r);
    return r;
  }

  /** The app's _checkStreakValidity: a missed day (not today) breaks the streak. */
  _checkStreakValidity(r) {
    if (r.last == null || r.streak === 0) return;
    const lastDate = parseDateString(r.last);
    if (!lastDate) { r.streak = 0; this._save(); return; }
    const diff = calendarDaysBetween(lastDate, this.now());
    if (!r.done && diff > 1) { r.streak = 0; this._save(); }
  }

  /** 'won' | 'inProgress' | 'new' for today's challenge. */
  status(game, hasSave) {
    const r = this.rec(game);
    if (r.done) return 'won';
    return hasSave || r.attempts > 0 ? 'inProgress' : 'new';
  }

  streak(game) { return this.rec(game).streak; }
  bestStreak(game) { return this.rec(game).best; }

  /** recordAttemptStarted. */
  attempt(game) {
    const r = this.rec(game);
    r.attempts++; r.totalAttempts++;
    this._save();
  }

  /**
   * recordChallengeCompleted: best time/moves/score of the day, and on the
   * day's first completion the streak (+1 after yesterday, else 1).
   * @returns {{first:boolean, streak:number, newBestStreak:boolean}}
   */
  complete(game, { timeSeconds, moves, score }) {
    const r = this.rec(game);
    if (r.bestTime == null || timeSeconds < r.bestTime) r.bestTime = timeSeconds;
    if (r.bestMoves == null || moves < r.bestMoves) r.bestMoves = moves;
    if (r.bestScore == null || score > r.bestScore) r.bestScore = score;
    let first = false, newBestStreak = false;
    if (!r.done) {
      first = true;
      r.done = true;
      r.totalCompleted++;
      const lastDate = parseDateString(r.last);
      if (lastDate) {
        const diff = calendarDaysBetween(lastDate, this.now());
        if (diff === 1) r.streak++;
        else if (diff > 1) r.streak = 1;
      } else {
        r.streak = 1;
      }
      if (r.streak > r.best) { r.best = r.streak; newBestStreak = true; }
      r.last = this.today();
    }
    this._save();
    return { first, streak: r.streak, newBestStreak };
  }
}

const monthCache = new Map();

/**
 * Today's deal for a daily flavour: 'k' (Klondike, always Draw 1), 's1' /
 * 's2' (Spider 1-suit, or 2-suit for 2- AND 4-suit players: the app caps
 * dailies at 2 suits), 'fc' (FreeCell). Resolves to { seed, layout } or null
 * when the date is outside the shipped data.
 * @param {string} base URL of the data folder (ends with '/')
 */
export async function loadDailyDeal(base, ymd, flavour) {
  const month = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}`;
  let p = monthCache.get(month);
  if (!p) {
    p = fetch(`${base}daily/${month}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    monthCache.set(month, p);
  }
  const data = await p;
  if (!data) { monthCache.delete(month); return null; }
  const day = data.days && data.days[ymd];
  return (day && day[flavour]) || null;
}

/** The daily flavour for a game and the player's Spider difficulty. */
export function dailyFlavour(game, spiderDifficulty) {
  if (game === 'klondike') return 'k';
  if (game === 'freecell') return 'fc';
  return spiderDifficulty === 0 ? 's1' : 's2';
}
