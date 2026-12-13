/**
 * Bitmask grid helpers shared by the pattern and chain finders.
 * Port of lib/game/hints/hint_grid.dart. Cells are indices 0–80
 * (row-major); a candidate mask has bit d - 1 set for digit d.
 */

import { rowOf, colOf, blockOf } from '../board.js';
import { HintApply, hintFill, hintNoteRewrite, hintToken, HintTokenRole, unitRef, UnitType } from './model.js';

export { rowOf, colOf, blockOf };

/**
 * The 27 houses as cell-index lists: rows 0–8, columns 9–17, blocks
 * 18–26 (blocks row-major, cells row-major within the block).
 */
export const houses = Object.freeze([
  ...Array.from({ length: 9 }, (_, r) => Object.freeze(Array.from({ length: 9 }, (_, c) => r * 9 + c))),
  ...Array.from({ length: 9 }, (_, c) => Object.freeze(Array.from({ length: 9 }, (_, r) => r * 9 + c))),
  ...Array.from({ length: 9 }, (_, b) => {
    const out = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) out.push((((b / 3) | 0) * 3 + r) * 9 + (b % 3) * 3 + c);
    }
    return Object.freeze(out);
  }),
]);

const HOUSE_REFS = Object.freeze(
  Array.from({ length: 27 }, (_, h) =>
    h < 9 ? unitRef(UnitType.row, h) : h < 18 ? unitRef(UnitType.column, h - 9) : unitRef(UnitType.block, h - 18),
  ),
);

/** The UnitRef of house h (see houses). */
export const houseRef = (h) => HOUSE_REFS[h];

/** The three houses of cell i: row, column, block indices into houses. */
export const housesOf = (i) => [rowOf(i), 9 + colOf(i), 18 + blockOf(i)];

/** True when cells a and b (a != b) share a house. */
export const sees = (a, b) =>
  a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || blockOf(a) === blockOf(b));

/** The 20 peers of each cell, ascending. */
export const peers = Object.freeze(
  Array.from({ length: 81 }, (_, i) => {
    const out = [];
    for (let j = 0; j < 81; j++) if (sees(i, j)) out.push(j);
    return Object.freeze(out);
  }),
);

/** Dart posOf: the cell itself (cells are already indices here). */
export const posOf = (i) => i;

export const bit = (d) => 1 << (d - 1);

export const has = (mask, d) => (mask & (1 << (d - 1))) !== 0;

export function popCount(m) {
  let n = 0;
  while (m !== 0) {
    m &= m - 1;
    n++;
  }
  return n;
}

/** Digits of mask, ascending. */
export function digitsOf(mask) {
  const out = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << (d - 1))) out.push(d);
  return out;
}

/** Cells of house h whose candidates include d. */
export function placesIn(masks, h, d) {
  const out = [];
  for (const i of houses[h]) if (has(masks[i], d)) out.push(i);
  return out;
}

/** `r1c2`-style label used in dedup keys. */
export const cellKey = (i) => `r${rowOf(i)}c${colOf(i)}`;

/** Cells as a Set (Dart cellSet). */
export const cellSet = (cells) => new Set(cells);

/**
 * The apply plan for a set of eliminations (Map cell → digits mask):
 * every cell loses those digits; a cell left with exactly one candidate
 * is filled, the others get a notes rewrite. Cells in row-major order;
 * the first is the primary cell.
 */
export function eliminationApply(context, eliminations) {
  const fills = [];
  const rewrites = [];
  const removed = new Map();
  const cells = [...eliminations.keys()].sort((a, b) => a - b);
  const masks = context.masks;
  for (const i of cells) {
    const gone = eliminations.get(i);
    const left = masks[i] & ~gone;
    removed.set(i, new Set(digitsOf(gone)));
    if (popCount(left) === 1) {
      fills.push(hintFill(i, digitsOf(left)[0]));
    } else {
      rewrites.push(hintNoteRewrite(i, new Set(digitsOf(left))));
    }
  }
  return new HintApply({
    primaryCell: cells[0],
    fills,
    noteRewrites: rewrites,
    eliminations: removed,
  });
}

/** A digit token for the {digit} slot (and friends). Dart named args → options. */
export const digitToken = (d, { slot = 'digit', role = HintTokenRole.digit } = {}) =>
  hintToken(slot, `${d}`, role);

/** A unit-word token (`row`, `column`, `block`, `rows`, `columns`) the renderer localizes. */
export const unitToken = (slot, word, role) => hintToken(slot, word, role);
