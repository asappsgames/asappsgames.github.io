// Puzzle sources (play/sudoku/js/engine/puzzles.js) — the 'no-repeat cycle'
// group of the app's test/game/puzzle_loader_test.dart, plus the web
// files: every shipped level / daily file is well formed and checked.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { selectRandomUnserved, PuzzleSource } from '../../play/sudoku/js/engine/puzzles.js';
import { memoryStorage } from '../../play/sudoku/js/engine/session.js';
import { Board } from '../../play/sudoku/js/engine/board.js';

const ROOT = new URL('../../play/sudoku/', import.meta.url);
const readJson = async (path) => JSON.parse(readFileSync(new URL(path, ROOT), 'utf8'));
/** Seeded [0, 1) generator (Park–Miller). */
const seeded = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

describe('no-repeat cycle', () => {
  test('serves every puzzle once before resetting, then avoids the most recent pick', () => {
    const s = memoryStorage();
    const r = seeded(7);
    const first = new Set();
    for (let i = 0; i < 3; i++) first.add(selectRandomUnserved(3, 'Easy', s, r));
    assert.equal(first.size, 3, 'no repeats within a cycle');
    assert.deepEqual(new Set(s.get('asapps.sudoku.served.easy')), new Set([0, 1, 2]));
    assert.equal(s.get('asapps.sudoku.lastTotal.easy'), 3);
    const [lastPick] = s.get('asapps.sudoku.recent.easy');
    const fourth = selectRandomUnserved(3, 'Easy', s, r);
    assert.notEqual(fourth, lastPick);
    assert.equal(s.get('asapps.sudoku.served.easy').length, 1, 'served list restarts with just the new pick');
  });

  test('recently-served window is capped at max(1, total ~/ 3)', () => {
    const s = memoryStorage();
    const r = seeded(1);
    for (let i = 0; i < 6; i++) selectRandomUnserved(6, 'Easy', s, r);
    assert.equal(s.get('asapps.sudoku.recent.easy').length, 2);
  });

  test('puzzle-count decrease resets the cycle', () => {
    const s = memoryStorage();
    s.set('asapps.sudoku.lastTotal.easy', 5);
    s.set('asapps.sudoku.served.easy', [0, 1, 2, 3, 4]);
    s.set('asapps.sudoku.recent.easy', [3, 4]);
    selectRandomUnserved(3, 'Easy', s, seeded(3));
    assert.equal(s.get('asapps.sudoku.lastTotal.easy'), 3);
    assert.equal(s.get('asapps.sudoku.served.easy').length, 1, 'removal resets served list to just the new pick');
  });

  test('puzzle-count increase keeps history; new index is the only candidate', () => {
    const s = memoryStorage();
    s.set('asapps.sudoku.lastTotal.easy', 2);
    s.set('asapps.sudoku.served.easy', [0, 1]);
    s.set('asapps.sudoku.recent.easy', [0, 1]);
    assert.equal(selectRandomUnserved(3, 'Easy', s, () => 0), 2, 'index 2 is the only pick');
    assert.deepEqual(s.get('asapps.sudoku.served.easy'), [0, 1, 2]);
  });

  test('corrupt stored lists read as empty', () => {
    const s = memoryStorage();
    s.set('asapps.sudoku.served.easy', 'nope');
    s.set('asapps.sudoku.recent.easy', { a: 1 });
    const i = selectRandomUnserved(4, 'Easy', s, () => 0.5);
    assert.ok(i >= 0 && i < 4);
  });
});

describe('PuzzleSource', () => {
  test('a level that fails to load falls back to the app\'s built-in puzzle, and is retried next time', async () => {
    let calls = 0;
    const src = new PuzzleSource({
      load: async () => {
        calls++;
        throw new Error('offline');
      },
      storage: memoryStorage(),
    });
    const p = await src.classic('Hard');
    assert.equal(p.fallback, true);
    assert.doesNotThrow(() => Board.fromStrings(p.puzzle, p.solution));
    await src.classic('Hard');
    assert.equal(calls, 2);
  });

  test('every level fallback is a valid puzzle', async () => {
    const src = new PuzzleSource({ load: async () => null, storage: memoryStorage() });
    for (const d of ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert', 'Master', 'Diabolical', 'Clues17']) {
      const p = await src.classic(d);
      assert.doesNotThrow(() => Board.fromStrings(p.puzzle, p.solution), d);
    }
  });

  test('a missing daily month returns null (never a different puzzle)', async () => {
    const src = new PuzzleSource({ load: async () => { throw new Error('404'); }, storage: memoryStorage() });
    assert.equal(await src.daily('2040-01-01'), null);
  });
});

describe('shipped puzzle files', () => {
  test('every Classic level file holds valid, distinct puzzles', async () => {
    for (const d of ['beginner', 'easy', 'medium', 'hard', 'expert', 'master', 'diabolical', 'clues17']) {
      const data = await readJson(`puzzles/${d}.json`);
      assert.ok(data.puzzles.length >= 100, d);
      assert.equal(new Set(data.puzzles).size, data.puzzles.length, `${d}: no duplicates`);
      for (const p of data.puzzles) Board.fromStrings(p.slice(0, 81), p.slice(81));
    }
  });

  test('a Classic pick through the real files is a valid puzzle', async () => {
    const src = new PuzzleSource({ load: readJson, storage: memoryStorage(), random: seeded(5) });
    const p = await src.classic('Master');
    assert.equal(p.fallback, undefined);
    Board.fromStrings(p.puzzle, p.solution);
  });

  test('17 Clues: every puzzle has 17 givens', async () => {
    const data = await readJson('puzzles/clues17.json');
    for (const p of data.puzzles) assert.equal([...p.slice(0, 81)].filter((c) => c !== '.').length, 17);
  });

  test('every Daily month file matches the weekday rules and holds valid puzzles', async () => {
    const { DailyRules } = await import('../../play/sudoku/js/engine/daily.js');
    const files = readdirSync(new URL('daily/', ROOT)).filter((f) => f.endsWith('.json'));
    assert.ok(files.length >= 12, 'at least a year of dailies');
    for (const f of files) {
      const days = await readJson(`daily/${f}`);
      for (const [key, e] of Object.entries(days)) {
        const day = DailyRules.parseDateKey(key);
        assert.ok(day, key);
        assert.equal(e.level, DailyRules.difficultyFor(day), key);
        assert.equal(e.index, DailyRules.puzzleIndex(day), key);
        Board.fromStrings(e.p.slice(0, 81), e.p.slice(81));
      }
    }
  });
});
