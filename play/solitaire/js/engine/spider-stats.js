/**
 * Spider statistics: games, wins, best time and score, streaks, totals and
 * the last 50 results. One set for all suit counts, as in the app.
 *
 * Port of the Flutter app's lib/game/services/spider_statistics.dart as a
 * pure class: the UI loads it with fromJSON, calls the record methods and
 * stores toJSON (the app keeps the same values in prefs under the same
 * `sp_` keys; the cloud/keychain backups have no web counterpart).
 *
 * Where the app's Spider screen records them:
 *  - recordGameStarted: every fresh deal (new normal game, a timed deal or
 *    Try Again, today's daily), and on Restart of a daily or a timed game
 *    (a normal game's Restart does not record a new start).
 *  - recordGameLost: on New Game / Restart when the game had started, was
 *    not over and not won (engagementOnly for daily and timed), and when a
 *    timed game runs out (engagementOnly).
 *  - recordGameWon: on the win (engagementOnly for daily and timed; a Show
 *    Me How demo win records nothing).
 *
 * Pure module: no DOM, no storage.
 */

/** The app's prefs keys, used as the JSON keys. */
export const SPIDER_STATS_KEYS = Object.freeze({
  totalGamesPlayed: 'sp_total_games_played',
  gamesWon: 'sp_games_won',
  bestTimeSeconds: 'sp_best_time_seconds',
  bestScore: 'sp_best_score',
  currentWinStreak: 'sp_current_win_streak',
  longestWinStreak: 'sp_longest_win_streak',
  totalPlayTimeSeconds: 'sp_total_play_time_seconds',
  totalMoves: 'sp_total_moves',
  recentResults: 'sp_recent_game_results',
});

const MAX_RECENT_GAMES = 50;

const intOr0 = (v) => (Number.isInteger(v) ? v : 0);

/** _decodeResults: a corrupt list reads as empty; non-bools are dropped. */
function decodeResults(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    if (raw.length === 0) return [];
    try { list = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(list)) return [];
  return list.filter((v) => typeof v === 'boolean');
}

/** SpiderStatistics (spider_statistics.dart). */
export class SpiderStatistics {
  constructor() {
    this._totalGamesPlayed = 0;
    this._gamesWon = 0;
    this._bestTimeSeconds = 0;
    this._bestScore = 0;
    this._currentWinStreak = 0;
    this._longestWinStreak = 0;
    this._totalPlayTimeSeconds = 0;
    this._totalMoves = 0;
    /** @type {boolean[]} oldest first */
    this._recentResults = [];
  }

  get totalGamesPlayed() { return this._totalGamesPlayed; }
  get gamesWon() { return this._gamesWon; }
  get gamesLost() { return this._totalGamesPlayed - this._gamesWon; }
  get bestTimeSeconds() { return this._bestTimeSeconds; }
  get bestScore() { return this._bestScore; }
  get currentWinStreak() { return this._currentWinStreak; }
  get longestWinStreak() { return this._longestWinStreak; }
  get totalPlayTimeSeconds() { return this._totalPlayTimeSeconds; }
  get totalMoves() { return this._totalMoves; }
  /** A copy, oldest first. */
  get recentResults() { return this._recentResults.slice(); }

  get winPercentage() {
    if (this._totalGamesPlayed === 0) return 0;
    return (this._gamesWon / this._totalGamesPlayed) * 100;
  }

  get averageTimePerGame() {
    if (this._totalGamesPlayed === 0) return 0;
    return this._totalPlayTimeSeconds / this._totalGamesPlayed;
  }

  get averageMovesPerGame() {
    if (this._totalGamesPlayed === 0) return 0;
    return this._totalMoves / this._totalGamesPlayed;
  }

  /** '--:--' for 0, else mm:ss, or hh:mm:ss from an hour. */
  formatTime(totalSeconds) {
    if (totalSeconds === 0) return '--:--';
    const p = (n) => String(n).padStart(2, '0');
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) return `${p(hours)}:${p(minutes)}:${p(seconds)}`;
    return `${p(minutes)}:${p(seconds)}`;
  }

  get bestTimeFormatted() { return this.formatTime(this._bestTimeSeconds); }
  get totalPlayTimeFormatted() { return this.formatTime(this._totalPlayTimeSeconds); }
  /** Dart's round() rounds halves away from zero (times are never negative). */
  get averageTimeFormatted() { return this.formatTime(Math.round(this.averageTimePerGame)); }

  recordGameStarted() {
    this._totalGamesPlayed++;
  }

  /**
   * A win. engagementOnly (timed and daily) counts it but leaves best time,
   * best score and the streak alone.
   */
  recordGameWon({ timeSeconds, score, moves, engagementOnly = false }) {
    this._gamesWon++;
    this._totalPlayTimeSeconds += timeSeconds;
    this._totalMoves += moves;
    this._addRecentResult(true);

    if (!engagementOnly) {
      if (this._bestTimeSeconds === 0 || timeSeconds < this._bestTimeSeconds) {
        this._bestTimeSeconds = timeSeconds;
      }
      if (score > this._bestScore) this._bestScore = score;
      this._currentWinStreak++;
      if (this._currentWinStreak > this._longestWinStreak) {
        this._longestWinStreak = this._currentWinStreak;
      }
    }
  }

  /** A loss. engagementOnly keeps the streak. */
  recordGameLost({ timeSeconds, moves, engagementOnly = false }) {
    this._totalPlayTimeSeconds += timeSeconds;
    this._totalMoves += moves;
    if (!engagementOnly) this._currentWinStreak = 0;
    this._addRecentResult(false);
  }

  _addRecentResult(won) {
    this._recentResults.push(won);
    if (this._recentResults.length > MAX_RECENT_GAMES) this._recentResults.shift();
  }

  resetStatistics() {
    this._totalGamesPlayed = 0;
    this._gamesWon = 0;
    this._bestTimeSeconds = 0;
    this._bestScore = 0;
    this._currentWinStreak = 0;
    this._longestWinStreak = 0;
    this._totalPlayTimeSeconds = 0;
    this._totalMoves = 0;
    this._recentResults.length = 0;
  }

  /** The app's prefs values under its keys (recent results as a list). */
  toJSON() {
    const k = SPIDER_STATS_KEYS;
    return {
      [k.totalGamesPlayed]: this._totalGamesPlayed,
      [k.gamesWon]: this._gamesWon,
      [k.bestTimeSeconds]: this._bestTimeSeconds,
      [k.bestScore]: this._bestScore,
      [k.currentWinStreak]: this._currentWinStreak,
      [k.longestWinStreak]: this._longestWinStreak,
      [k.totalPlayTimeSeconds]: this._totalPlayTimeSeconds,
      [k.totalMoves]: this._totalMoves,
      [k.recentResults]: this._recentResults.slice(),
    };
  }

  /**
   * _loadFromPrefs on stored values: a missing or non-integer value reads as
   * 0, a corrupt results list as empty (also accepts it JSON-encoded, as the
   * app stores it).
   */
  static fromJSON(json) {
    const s = new SpiderStatistics();
    if (json == null || typeof json !== 'object') return s;
    const k = SPIDER_STATS_KEYS;
    s._totalGamesPlayed = intOr0(json[k.totalGamesPlayed]);
    s._gamesWon = intOr0(json[k.gamesWon]);
    s._bestTimeSeconds = intOr0(json[k.bestTimeSeconds]);
    s._bestScore = intOr0(json[k.bestScore]);
    s._currentWinStreak = intOr0(json[k.currentWinStreak]);
    s._longestWinStreak = intOr0(json[k.longestWinStreak]);
    s._totalPlayTimeSeconds = intOr0(json[k.totalPlayTimeSeconds]);
    s._totalMoves = intOr0(json[k.totalMoves]);
    s._recentResults = decodeResults(json[k.recentResults]);
    return s;
  }
}
