/**
 * Scoring engine — exact port of the Flutter app's lib/game/scoring.dart
 * (itself a 1:1 port of the legacy Swift formulas). Multiplications run in
 * the same order and are truncated with Math.trunc, matching Dart's
 * double.truncate(), so integer results are identical to the app.
 *
 * Pure module: no DOM, no storage.
 */

/** Base points per correct placement. */
export const BASE_POINTS = 100;

/** Points for continuing after the mistake limit ("Persistence!"). */
export const PERSISTENCE_BONUS = 200;

const DIFFICULTY_MULT = {
  Beginner: 1.0, Easy: 1.5, Medium: 2.0, Hard: 3.0,
  Expert: 4.0, Master: 5.0, Diabolical: 6.0, Clues17: 7.0,
};

const TIMING_ALLOWANCE = { Clues17: 7, Diabolical: 6, Master: 5, Expert: 4, Hard: 3 };

const PENALTY_BASE = {
  Beginner: 500, Easy: 750, Medium: 1000, Hard: 1500,
  Expert: 2000, Master: 2500, Diabolical: 3000, Clues17: 3500,
};

const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

/** Difficulty multiplier; unknown names default to Easy's 1.5. */
export function difficultyMultiplier(difficulty) {
  return own(DIFFICULTY_MULT, difficulty) ? DIFFICULTY_MULT[difficulty] : 1.5;
}

/** Seconds subtracted from the per-move timer before speed tiers. */
export function timingAllowance(difficulty) {
  return own(TIMING_ALLOWANCE, difficulty) ? TIMING_ALLOWANCE[difficulty] : 0;
}

/** Speed multiplier from the already-adjusted per-move timer. */
export function speedMultiplier(adjustedSeconds) {
  if (adjustedSeconds < 3) return 3.0;
  if (adjustedSeconds < 7) return 2.5;
  if (adjustedSeconds < 12) return 2.0;
  if (adjustedSeconds < 20) return 1.5;
  if (adjustedSeconds < 35) return 1.2;
  if (adjustedSeconds < 60) return 1.0;
  if (adjustedSeconds < 90) return 0.9;
  return 0.8;
}

/** Progress multiplier from the filled count (including this move). */
export function progressMultiplier(filledCount) {
  if (filledCount < 10) return 1.0;
  if (filledCount < 20) return 1.1;
  if (filledCount < 30) return 1.2;
  if (filledCount < 40) return 1.3;
  if (filledCount < 50) return 1.4;
  if (filledCount < 60) return 1.5;
  return 2.0;
}

/** Streak multiplier, on the streak count AFTER the move. */
export function streakMultiplier(streak) {
  if (streak >= 10) return 1.3;
  if (streak >= 5) return 1.2;
  if (streak >= 3) return 1.1;
  return 1.0;
}

/** Milestone bonus: +150 @3, +300 @5, +1000 @10, +500 every 5 beyond 10. */
export function streakMilestoneBonus(streak) {
  if (streak === 3) return 150;
  if (streak === 5) return 300;
  if (streak === 10) return 1000;
  if (streak > 10 && streak % 5 === 0) return 500;
  return 0;
}

/**
 * Full move score for one correct placement (ScoringEngine.scoreCorrectMove).
 * @param {{difficulty:string, scoringTimerSeconds:number, filledCount:number,
 *   hintWasUsed:boolean, comebackActive:boolean, streakBefore:number}} p
 */
export function scoreCorrectMove(p) {
  const diffMult = difficultyMultiplier(p.difficulty);
  const adjusted = Math.max(0, p.scoringTimerSeconds - timingAllowance(p.difficulty));
  const speedMult = speedMultiplier(adjusted);
  const progressMult = progressMultiplier(p.filledCount);

  let moveScore = Math.trunc(BASE_POINTS * speedMult * diffMult * progressMult);

  let hintBonus = 0;
  if (p.hintWasUsed) {
    hintBonus = 100;
    moveScore += hintBonus;
  }

  let comebackBonus = 0;
  if (p.comebackActive) {
    const original = moveScore;
    moveScore = Math.trunc(moveScore * 1.5);
    comebackBonus = moveScore - original;
  }

  const streakAfter = p.streakBefore + 1;
  const streakMult = streakMultiplier(streakAfter);
  moveScore = Math.trunc(moveScore * streakMult);

  const streakBonus = streakMilestoneBonus(streakAfter);
  moveScore += streakBonus;

  return {
    moveScore,
    difficultyMultiplier: diffMult,
    speedMultiplier: speedMult,
    progressMultiplier: progressMult,
    streakMultiplier: streakMult,
    hintBonus,
    comebackBonus,
    comebackApplied: !!p.comebackActive,
    streakBonus,
    streakAfter,
  };
}

/** Row +250, column +250, block +500; doubled when 2+ units complete at once. */
export function completionBonus({ rows, cols, blocks }) {
  let bonus = rows * 250 + cols * 250 + blocks * 500;
  if (rows + cols + blocks >= 2) bonus *= 2;
  return bonus;
}

/** Per-mistake base penalty; unknown names default to 1000. */
export function mistakePenaltyBase(difficulty) {
  return own(PENALTY_BASE, difficulty) ? PENALTY_BASE[difficulty] : 1000;
}

/** Progressive penalty: base × 1 + base × 2 + … for each mistake. */
export function mistakePenalty({ difficulty, mistakes }) {
  if (mistakes <= 0) return 0;
  const base = mistakePenaltyBase(difficulty);
  let total = 0;
  for (let i = 1; i <= mistakes; i++) total += base * i;
  return total;
}

/** Final score at win: score minus the progressive penalty, floored at 0. */
export function finalScore({ score, difficulty, mistakes }) {
  if (mistakes <= 0) return score;
  return Math.max(0, score - mistakePenalty({ difficulty, mistakes }));
}
