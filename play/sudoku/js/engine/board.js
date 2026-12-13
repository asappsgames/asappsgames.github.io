/**
 * Sudoku board model: cell coordinates, the immutable puzzle (solution +
 * givens) and candidate computation.
 *
 * Port of the Flutter app's lib/game/board.dart (classic boards only;
 * Killer cages come with the Killer mode). Cells are indices 0–80,
 * row-major: index = row * 9 + col.
 *
 * Pure module: no DOM, no storage.
 */

/** Row of a cell index. */
export const rowOf = (i) => (i / 9) | 0;
/** Column of a cell index. */
export const colOf = (i) => i % 9;
/** 3×3 block index 0–8, row-major (CellPos.blockIndex). */
export const blockOf = (i) => ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0);
/** Cell index from row and column. */
export const cellAt = (row, col) => row * 9 + col;

/** All 81 cell indices, row-major (CellPos.all). */
export const ALL_CELLS = Object.freeze(Array.from({ length: 81 }, (_, i) => i));

const range9 = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** The 9 cells in a row, given the row number. */
export const rowCells = (row) => range9.map((c) => row * 9 + c);
/** The 9 cells in a column, given the column number. */
export const colCells = (col) => range9.map((r) => r * 9 + col);
/** The 9 cells in a 3×3 block, given the block number. */
export const blockCells = (block) => {
  const r0 = ((block / 3) | 0) * 3;
  const c0 = (block % 3) * 3;
  return range9.map((k) => (r0 + ((k / 3) | 0)) * 9 + c0 + (k % 3));
};

/** The 9 cells in the row of cell i (including i) — SudokuBoard.rowOf. */
export const rowPeers = (i) => rowCells(rowOf(i));
/** The 9 cells in the column of cell i (including i) — SudokuBoard.colOf. */
export const colPeers = (i) => colCells(colOf(i));
/** The 9 cells in the block of cell i (including i) — SudokuBoard.blockOf. */
export const blockPeers = (i) => blockCells(blockOf(i));

/**
 * Immutable puzzle definition. Build with Board.fromStrings().
 */
export class Board {
  /**
   * @param {Int8Array} solution 81 digits 1–9
   * @param {Map<number, number>} givens cell → digit
   */
  constructor(solution, givens) {
    this.solution = solution;
    this.givens = givens;
    Object.freeze(this);
  }

  /**
   * Builds a board from the bundled puzzle format: puzzle81 has 81 chars
   * where '.' or '0' is empty; solution81 has 81 digit chars.
   * Throws when lengths/characters are invalid, a given contradicts the
   * solution, or the solution is not a valid solved grid
   * (SudokuBoard.fromPuzzleStrings).
   */
  static fromStrings(puzzle81, solution81) {
    if (typeof puzzle81 !== 'string' || puzzle81.length !== 81) {
      throw new Error('puzzle81 must be 81 characters');
    }
    if (typeof solution81 !== 'string' || solution81.length !== 81) {
      throw new Error('solution81 must be 81 characters');
    }
    const solution = new Int8Array(81);
    const givens = new Map();
    for (let i = 0; i < 81; i++) {
      const s = solution81.charCodeAt(i) - 48;
      if (!(s >= 1 && s <= 9)) throw new Error(`solution81: invalid digit at index ${i}`);
      solution[i] = s;
      const ch = puzzle81[i];
      if (ch === '.' || ch === '0') continue;
      const g = puzzle81.charCodeAt(i) - 48;
      if (!(g >= 1 && g <= 9)) throw new Error(`puzzle81: invalid character at index ${i}`);
      if (g !== s) throw new Error(`puzzle81: given at index ${i} contradicts solution`);
      givens.set(i, g);
    }
    validateSolvedGrid(solution);
    return new Board(solution, givens);
  }

  /** Solution digit at cell i. */
  solutionAt(i) {
    return this.solution[i];
  }

  /** Whether cell i is a given. */
  isGiven(i) {
    return this.givens.has(i);
  }

  /**
   * Candidate digits for cell i among `placed` (cell → digit): digits free
   * in its row, column and block. Empty for an already-placed cell
   * (legacy getCandidatesForCell semantics).
   * @param {number} i
   * @param {Map<number, number>} placed
   * @returns {Set<number>}
   */
  candidatesFor(i, placed) {
    const out = new Set();
    if (placed.has(i)) return out;
    const used = new Set();
    for (const c of rowPeers(i)) if (placed.has(c)) used.add(placed.get(c));
    for (const c of colPeers(i)) if (placed.has(c)) used.add(placed.get(c));
    for (const c of blockPeers(i)) if (placed.has(c)) used.add(placed.get(c));
    for (let d = 1; d <= 9; d++) if (!used.has(d)) out.add(d);
    return out;
  }

  /** The 81-char puzzle string ('.' for empty). */
  puzzleString() {
    let s = '';
    for (let i = 0; i < 81; i++) s += this.givens.has(i) ? String(this.givens.get(i)) : '.';
    return s;
  }

  /** The 81-char solution string. */
  solutionString() {
    return Array.from(this.solution).join('');
  }
}

/** Each row, column and block must hold 1–9 exactly once. */
function validateSolvedGrid(solution) {
  for (let u = 0; u < 9; u++) {
    for (const cells of [rowCells(u), colCells(u), blockCells(u)]) {
      const seen = new Set(cells.map((c) => solution[c]));
      if (seen.size !== 9) throw new Error('solution81 is not a valid solved Sudoku grid');
    }
  }
}
