#!/usr/bin/env node
// Builds the web Sudoku's puzzle files from the Flutter app's banks
// (assets/puzzles/puzzles_<level>.json, read only):
//
//   play/sudoku/puzzles/<level>.json   N puzzles per level for Classic play
//   play/sudoku/daily/<yyyy-MM>.json   the Daily Challenge, one per day — the
//                                      SAME puzzle the app serves that day
//
// Classic picks are checked before they ship: a valid solved grid, givens
// that agree with it, exactly one solution (independent solver), and a game
// that Smart Hints alone can carry from the first move to the last (so the
// hint button never runs dry on a correct board). Picks are a seeded
// shuffle of the bank, so re-running gives the same files.
//
//   node _tools/sudoku-puzzles.mjs classic [perLevel=500]
//   node _tools/sudoku-puzzles.mjs daily <fromYYYY-MM> <toYYYY-MM>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Board } from '../play/sudoku/js/engine/board.js';
import { Game } from '../play/sudoku/js/engine/game.js';
import { searchHint } from '../play/sudoku/js/engine/hints/engine.js';
import { SMART_HINT_FINDERS } from '../play/sudoku/js/engine/hints/index.js';

const APP = '/Volumes/SSD/_Flutter_VSCode_Games/sudoku';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert', 'Master', 'Diabolical', 'Clues17'];

const bank = (level) => JSON.parse(readFileSync(`${APP}/assets/puzzles/puzzles_${level.toLowerCase()}.json`, 'utf8'));

// ─── Independent solver: counts solutions up to `limit` ────────────
export function countSolutions(puzzle81, limit = 2) {
  const grid = new Int8Array(81);
  const rows = new Int16Array(9);
  const cols = new Int16Array(9);
  const boxes = new Int16Array(9);
  const box = (i) => (((i / 27) | 0) * 3 + (((i % 9) / 3) | 0));
  for (let i = 0; i < 81; i++) {
    const ch = puzzle81[i];
    if (ch === '.' || ch === '0') continue;
    const d = ch.charCodeAt(0) - 48;
    const bit = 1 << d;
    const r = (i / 9) | 0;
    const c = i % 9;
    if (rows[r] & bit || cols[c] & bit || boxes[box(i)] & bit) return 0;
    grid[i] = d;
    rows[r] |= bit;
    cols[c] |= bit;
    boxes[box(i)] |= bit;
  }
  let found = 0;
  const solve = () => {
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = 0; i < 81; i++) {
      if (grid[i]) continue;
      const used = rows[(i / 9) | 0] | cols[i % 9] | boxes[box(i)];
      let mask = 0;
      let n = 0;
      for (let d = 1; d <= 9; d++) if (!(used & (1 << d))) { mask |= 1 << d; n++; }
      if (n === 0) return;
      if (n < bestCount) { best = i; bestMask = mask; bestCount = n; if (n === 1) break; }
    }
    if (best < 0) { found++; return; }
    const r = (best / 9) | 0;
    const c = best % 9;
    const b = box(best);
    for (let d = 1; d <= 9 && found < limit; d++) {
      if (!(bestMask & (1 << d))) continue;
      const bit = 1 << d;
      grid[best] = d; rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
      solve();
      grid[best] = 0; rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
    }
  };
  solve();
  return found;
}

/** Plays the puzzle on Smart Hints alone, applying each hint like the game does. */
export function solvableByHints(puzzle, solution) {
  const game = new Game(Board.fromStrings(puzzle, solution), { difficulty: 'Expert', allowedMistakes: 99, hasUnlimitedUndos: false });
  const presented = new Set();
  for (let step = 0; step < 300; step++) {
    if (game.isWon) return true;
    const r = searchHint({ game, presentedKeys: presented, finders: SMART_HINT_FINDERS, memory: game.hintEliminations });
    if (r.learned.size > 0) game.rememberHintEliminations(r.learned);
    if (!r.hint) return false;
    presented.add(r.hint.dedupKey);
    game.rememberHintEliminations(r.hint.apply.eliminations);
    for (const f of r.hint.apply.fills) if (game.isCellEmpty(f.cell)) game.autoCompleteFill(f.cell);
  }
  return game.isWon;
}

/** Throws unless the record is a valid puzzle/solution pair with one solution. */
function checkRecord(p) {
  if (typeof p.puzzle !== 'string' || typeof p.solution !== 'string') throw new Error('missing strings');
  Board.fromStrings(p.puzzle, p.solution); // lengths, digits, givens agree, solved grid valid
  if (countSolutions(p.puzzle) !== 1) throw new Error('not exactly one solution');
}

// Park–Miller, as in the parity harness.
function shuffled(n, seed) {
  let x = seed;
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    x = (x * 48271) % 2147483647;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function classic(perLevel) {
  const outDir = join(ROOT, 'play/sudoku/puzzles');
  mkdirSync(outDir, { recursive: true });
  for (const [k, level] of LEVELS.entries()) {
    const records = bank(level);
    const picked = [];
    const rejected = { invalid: 0, hints: 0 };
    const t0 = Date.now();
    for (const i of shuffled(records.length, 20261213 + k)) {
      if (picked.length >= perLevel) break;
      const p = records[i];
      try {
        checkRecord(p);
      } catch {
        rejected.invalid++;
        continue;
      }
      if (!solvableByHints(p.puzzle, p.solution)) {
        rejected.hints++;
        continue;
      }
      picked.push(p.puzzle + p.solution);
    }
    writeFileSync(join(outDir, `${level.toLowerCase()}.json`), JSON.stringify({ level, puzzles: picked }));
    console.log(`${level}: ${picked.length} of ${records.length} (rejected: ${rejected.invalid} invalid, ${rejected.hints} not hint-solvable) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}

async function daily(from, to) {
  const { DailyRules } = await import('../play/sudoku/js/engine/daily.js');
  const outDir = join(ROOT, 'play/sudoku/daily');
  mkdirSync(outDir, { recursive: true });
  const banks = {};
  let [y, m] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  let notHintSolvable = 0;
  while (y < ty || (y === ty && m <= tm)) {
    const days = {};
    const last = DailyRules.lastDayOfMonth(y, m).getDate();
    for (let d = 1; d <= last; d++) {
      const day = new Date(y, m - 1, d);
      const level = DailyRules.difficultyFor(day);
      const index = DailyRules.puzzleIndex(day);
      banks[level] ??= bank(level);
      const p = banks[level][index];
      checkRecord(p); // a bad daily record must stop the build, never ship
      if (!solvableByHints(p.puzzle, p.solution)) notHintSolvable++;
      days[DailyRules.dateKey(day)] = { level, index, p: p.puzzle + p.solution };
    }
    const key = `${y}-${String(m).padStart(2, '0')}`;
    writeFileSync(join(outDir, `${key}.json`), JSON.stringify(days));
    m++;
    if (m > 12) { m = 1; y++; }
  }
  console.log(`daily ${from} → ${to} written; ${notHintSolvable} day(s) Smart Hints alone can't finish (kept: the app serves the same puzzle)`);
}

const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'classic') classic(Number(a) || 500);
else if (cmd === 'daily' && a && b) await daily(a, b);
else {
  console.error('usage: node _tools/sudoku-puzzles.mjs classic [perLevel] | daily <fromYYYY-MM> <toYYYY-MM>');
  process.exit(2);
}
