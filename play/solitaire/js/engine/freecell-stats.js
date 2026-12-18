/**
 * FreeCell statistics: games, wins, best time/score, streaks, totals and the
 * last 50 results.
 *
 * Port of the Flutter app's lib/game/services/freecell_statistics.dart (the
 * numbers and their rules; no singleton, no SharedPreferences, no cloud
 * sync). The UI loads it with fromJSON, calls the record* methods where the
 * scene does, and stores toJSON(). The JSON uses the app's preference keys.
 * Pure module: no DOM, no storage.
 */

const MAX_RECENT_GAMES = 50;

/** The app's SharedPreferences keys, used as the JSON field names. */
export const FREECELL_STATS_KEYS = Object.freeze({
  totalGamesPlayed: 'fc_total_games_played',
  gamesWon: 'fc_games_won',
  bestTimeSeconds: 'fc_best_time_seconds',
  bestScore: 'fc_best_score',
  currentWinStreak: 'fc_current_win_streak',
  longestWinStreak: 'fc_longest_win_streak',
  totalPlayTimeSeconds: 'fc_total_play_time_seconds',
  totalMoves: 'fc_total_moves',
  recentResults: 'fc_recent_game_results',
});

const intOr0 = (v) => (Number.isInteger(v) ? v : 0);

/** FreeCellStatistics (freecell_statistics.dart). */
export class FreeCellStatistics {
  constructor() {
    this._totalGamesPlayed = 0;
    this._gamesWon = 0;
    this._bestTimeSeconds = 0; // 0 = no best time yet
    this._bestScore = 0;
    this._currentWinStreak = 0;
    this._longestWinStreak = 0;
    this._totalPlayTimeSeconds = 0;
    this._totalMoves = 0;
    /** @type {boolean[]} */ this._recentResults = [];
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
  /** Oldest first, at most 50. */
  get recentResults() { return this._recentResults.slice(); }

  /** 0–100. */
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

  /** MM:SS or HH:MM:SS; '--:--' for 0. */
  formatTime(totalSeconds) {
    if (totalSeconds === 0) return '--:--';
    const hours = Math.trunc(totalSeconds / 3600);
    const minutes = Math.trunc((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const p = (v) => String(v).padStart(2, '0');
    if (hours > 0) return `${p(hours)}:${p(minutes)}:${p(seconds)}`;
    return `${p(minutes)}:${p(seconds)}`;
  }

  get bestTimeFormatted() { return this.formatTime(this._bestTimeSeconds); }
  get totalPlayTimeFormatted() { return this.formatTime(this._totalPlayTimeSeconds); }
  /** Dart's double.round(): halves away from zero (values here are >= 0). */
  get averageTimeFormatted() { return this.formatTime(Math.round(this.averageTimePerGame)); }

  /** A game was dealt (the scene calls it for every new deal, restart of a daily/timed game too). */
  recordGameStarted() {
    this._totalGamesPlayed++;
  }

  /**
   * A win. `engagementOnly` (timed games and dailies) counts it but leaves
   * best time, best score and the streak alone.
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

  /** A loss (abandoned by New Game / Restart). `engagementOnly` keeps the streak. */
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

  /**
   * The win panel's "new best" flags (the scene computes them BEFORE
   * recording the win): never for dailies or timed games.
   */
  winIsNewBest({ elapsedSeconds, score, isDailyChallenge, isTimedGame }) {
    const normal = !isDailyChallenge && !isTimedGame;
    return {
      time: normal && elapsedSeconds > 0 &&
        (this._bestTimeSeconds === 0 || elapsedSeconds < this._bestTimeSeconds),
      score: normal && score > 0 && score > this._bestScore,
    };
  }

  /** The app's stored values, keyed by its preference keys. */
  toJSON() {
    const K = FREECELL_STATS_KEYS;
    return {
      [K.totalGamesPlayed]: this._totalGamesPlayed,
      [K.gamesWon]: this._gamesWon,
      [K.bestTimeSeconds]: this._bestTimeSeconds,
      [K.bestScore]: this._bestScore,
      [K.currentWinStreak]: this._currentWinStreak,
      [K.longestWinStreak]: this._longestWinStreak,
      [K.totalPlayTimeSeconds]: this._totalPlayTimeSeconds,
      [K.totalMoves]: this._totalMoves,
      [K.recentResults]: this._recentResults.slice(),
    };
  }

  /** Missing or bad values read as 0 / empty, like the app's prefs read. */
  static fromJSON(j) {
    const K = FREECELL_STATS_KEYS;
    const s = new FreeCellStatistics();
    if (j == null || typeof j !== 'object') return s;
    s._totalGamesPlayed = intOr0(j[K.totalGamesPlayed]);
    s._gamesWon = intOr0(j[K.gamesWon]);
    s._bestTimeSeconds = intOr0(j[K.bestTimeSeconds]);
    s._bestScore = intOr0(j[K.bestScore]);
    s._currentWinStreak = intOr0(j[K.currentWinStreak]);
    s._longestWinStreak = intOr0(j[K.longestWinStreak]);
    s._totalPlayTimeSeconds = intOr0(j[K.totalPlayTimeSeconds]);
    s._totalMoves = intOr0(j[K.totalMoves]);
    const rr = j[K.recentResults];
    s._recentResults = Array.isArray(rr) ? rr.filter((v) => typeof v === 'boolean') : [];
    return s;
  }
}
