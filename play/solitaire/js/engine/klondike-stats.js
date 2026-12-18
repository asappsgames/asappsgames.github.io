/**
 * Klondike statistics: games played and won, best time and score, win
 * streaks, totals and the last 50 results.
 *
 * Port of the Flutter app's lib/game/services/game_statistics.dart
 * (GameStatistics) as a plain class: same counters, same rules, same
 * storage keys in toJSON(). Storage, cloud sync and the keychain backup are
 * the UI's job (save toJSON() after every record or reset call).
 *
 * When the app records (see KlondikeSession in klondike-scene.js, which
 * makes these calls at the same points):
 *  - recordGameStarted: a fresh deal (normal, daily, timed), and a restart of
 *    a daily or timed game. A NORMAL restart records the abandoned attempt
 *    as a loss but does NOT record a new start.
 *  - recordGameWon: once per won deal (never for a Show Me How replay);
 *    daily and timed wins pass engagementOnly.
 *  - recordGameLost: New Game / Restart over an unfinished started deal, and
 *    a timed game running out (engagementOnly for daily and timed).
 *
 * Proven identical to a verbatim copy of the Dart class by the differential
 * driver in _design/parity-solitaire (README-klondike.txt).
 *
 * Pure module: no DOM, no storage.
 */

/** The app's SharedPreferences keys, used as the toJSON() keys. */
export const STATS_KEYS = Object.freeze({
  totalGamesPlayed: 'total_games_played',
  gamesWon: 'games_won',
  bestTime: 'best_time_seconds',
  bestScore: 'best_score',
  currentWinStreak: 'current_win_streak',
  longestWinStreak: 'longest_win_streak',
  totalPlayTime: 'total_play_time_seconds',
  totalMoves: 'total_moves',
  recentResults: 'recent_game_results',
});

const MAX_RECENT_GAMES = 50;

const intOr0 = (v) => (Number.isInteger(v) ? v : 0);

/** Dart's _decodeResults: a JSON list (or its string) of bools; junk → []. */
function decodeResults(raw) {
  if (raw == null || raw === '') return [];
  try {
    const decoded = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(decoded)) return [];
    return decoded.filter((v) => typeof v === 'boolean');
  } catch {
    return [];
  }
}

const pad2 = (n) => String(n).padStart(2, '0');

/** GameStatistics (game_statistics.dart). */
export class GameStatistics {
  constructor() {
    this._totalGamesPlayed = 0;
    this._gamesWon = 0;
    this._bestTimeSeconds = 0; // 0 = no best time yet
    this._bestScore = 0;
    this._currentWinStreak = 0;
    this._longestWinStreak = 0;
    this._totalPlayTimeSeconds = 0;
    this._totalMoves = 0;
    /** @type {boolean[]} */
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
  get recentResults() { return this._recentResults.slice(); }

  /** Percent (0–100). */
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

  /** "MM:SS" or "HH:MM:SS"; 0 → "--:--". */
  formatTime(totalSeconds) {
    if (totalSeconds === 0) return '--:--';
    const hours = Math.trunc(totalSeconds / 3600);
    const minutes = Math.trunc((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
    return `${pad2(minutes)}:${pad2(seconds)}`;
  }

  get bestTimeFormatted() { return this.formatTime(this._bestTimeSeconds); }
  get totalPlayTimeFormatted() { return this.formatTime(this._totalPlayTimeSeconds); }
  /** Dart's double.round(): halves away from zero (values here are >= 0). */
  get averageTimeFormatted() { return this.formatTime(Math.round(this.averageTimePerGame)); }

  recordGameStarted() {
    this._totalGamesPlayed++;
  }

  /**
   * A win. engagementOnly (timed and daily games): counts the win, time,
   * moves and result, but leaves best time, best score and the streak alone.
   */
  recordGameWon({ timeSeconds, score, moves, engagementOnly = false }) {
    this._gamesWon++;
    this._totalPlayTimeSeconds += timeSeconds;
    this._totalMoves += moves;
    this._addRecentResult(true);
    if (!engagementOnly) {
      if (this._bestTimeSeconds === 0 || timeSeconds < this._bestTimeSeconds) this._bestTimeSeconds = timeSeconds;
      if (score > this._bestScore) this._bestScore = score;
      this._currentWinStreak++;
      if (this._currentWinStreak > this._longestWinStreak) this._longestWinStreak = this._currentWinStreak;
    }
  }

  /** A loss. engagementOnly keeps the regular-game streak. */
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

  /** The values under the app's keys (recent results as a JSON string, like the app). */
  toJSON() {
    return {
      [STATS_KEYS.totalGamesPlayed]: this._totalGamesPlayed,
      [STATS_KEYS.gamesWon]: this._gamesWon,
      [STATS_KEYS.bestTime]: this._bestTimeSeconds,
      [STATS_KEYS.bestScore]: this._bestScore,
      [STATS_KEYS.currentWinStreak]: this._currentWinStreak,
      [STATS_KEYS.longestWinStreak]: this._longestWinStreak,
      [STATS_KEYS.totalPlayTime]: this._totalPlayTimeSeconds,
      [STATS_KEYS.totalMoves]: this._totalMoves,
      [STATS_KEYS.recentResults]: JSON.stringify(this._recentResults),
    };
  }

  /** initialize(): missing or bad values read as 0 / []. */
  static fromJSON(j) {
    const s = new GameStatistics();
    if (!j || typeof j !== 'object') return s;
    s._totalGamesPlayed = intOr0(j[STATS_KEYS.totalGamesPlayed]);
    s._gamesWon = intOr0(j[STATS_KEYS.gamesWon]);
    s._bestTimeSeconds = intOr0(j[STATS_KEYS.bestTime]);
    s._bestScore = intOr0(j[STATS_KEYS.bestScore]);
    s._currentWinStreak = intOr0(j[STATS_KEYS.currentWinStreak]);
    s._longestWinStreak = intOr0(j[STATS_KEYS.longestWinStreak]);
    s._totalPlayTimeSeconds = intOr0(j[STATS_KEYS.totalPlayTime]);
    s._totalMoves = intOr0(j[STATS_KEYS.totalMoves]);
    s._recentResults = decodeResults(j[STATS_KEYS.recentResults]);
    return s;
  }
}
