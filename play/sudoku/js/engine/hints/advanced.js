/**
 * The 2026-12 pattern finders: Empty Rectangle, Finned (and Sashimi)
 * X-Wing and Swordfish, Jellyfish, Unique Rectangle (types 1, 2 and 4)
 * and BUG+1. Each reads the HintContext working candidates
 * (context.masks) and presents with the existing 3-step board
 * choreography (blue = the pattern, green = the deciding cells, orange
 * = the cells that lose a number).
 *
 * Unique Rectangle and BUG+1 rely on the puzzle having ONE solution —
 * every shipped puzzle does (`unique: true` in the banks).
 *
 * Port of lib/game/hints/advanced_finders.dart — same loops, same order,
 * same early exits. Pure module: no DOM, no storage.
 */

import { HintApply, HintTechnique, HintTokenRole, SmartHint, UnitType, hintFill, hintStep, hintToken, unitRef } from './model.js';
import {
  bit,
  blockOf,
  cellKey,
  cellSet,
  colOf,
  digitToken,
  digitsOf,
  eliminationApply,
  has,
  houseRef,
  houses,
  housesOf,
  placesIn,
  popCount,
  posOf,
  rowOf,
  sees,
  unitToken,
} from './grid.js';

// ─── Empty Rectangle ───────────────────────────────────────────────

/**
 * Digit `d`'s places in a block all lie on one row `r` and one column
 * `c` of the block (but not on one line only), so the block's `d` is on
 * row `r` or column `c`. A column `C` outside the block where `d` has
 * exactly two places, one of them on row `r`: the other end `q` — or,
 * failing it, the block's `d` on column `c` — rules out `d` at
 * (`q`'s row, `c`). The mirror case uses a row.
 */
export function findEmptyRectangle(context) {
  const m = context.masks;
  for (let d = 1; d <= 9; d++) {
    for (let b = 0; b < 9; b++) {
      const box = placesIn(m, 18 + b, d);
      if (box.length < 2) continue;
      const rows = new Set(box.map((i) => rowOf(i)));
      const cols = new Set(box.map((i) => colOf(i)));
      if (rows.size < 2 || cols.size < 2) continue;
      const r0 = ((b / 3) | 0) * 3;
      const c0 = (b % 3) * 3;
      for (let r = r0; r < r0 + 3; r++) {
        for (let c = c0; c < c0 + 3; c++) {
          if (!box.every((i) => rowOf(i) === r || colOf(i) === c)) continue;
          // Column-based link: a column outside the block, conjugate on
          // d, one end on row r.
          for (let col = 0; col < 9; col++) {
            if (col >= c0 && col < c0 + 3) continue;
            const pair = placesIn(m, 9 + col, d);
            if (pair.length !== 2) continue;
            for (const p of pair) {
              if (rowOf(p) !== r) continue;
              const q = firstWhere(pair, (x) => x !== p);
              if (rowOf(q) >= r0 && rowOf(q) < r0 + 3) continue;
              const t = rowOf(q) * 9 + c;
              if (!has(m[t], d)) continue;
              const hint = erHint(context, d, b, box, p, q, t, r, c, { lineType: 'column', boxLine: 'row' });
              if (hint != null) return hint;
            }
          }
          // Row-based link: a row outside the block, one end on column c.
          for (let row = 0; row < 9; row++) {
            if (row >= r0 && row < r0 + 3) continue;
            const pair = placesIn(m, row, d);
            if (pair.length !== 2) continue;
            for (const p of pair) {
              if (colOf(p) !== c) continue;
              const q = firstWhere(pair, (x) => x !== p);
              if (colOf(q) >= c0 && colOf(q) < c0 + 3) continue;
              const t = r * 9 + colOf(q);
              if (!has(m[t], d)) continue;
              const hint = erHint(context, d, b, box, p, q, t, r, c, { lineType: 'row', boxLine: 'column' });
              if (hint != null) return hint;
            }
          }
        }
      }
    }
  }
  return null;
}

/** Dart list.firstWhere (throws when nothing matches, like Dart's StateError). */
function firstWhere(list, test) {
  for (const x of list) if (test(x)) return x;
  throw new Error('Bad state: No element');
}

/**
 * Paints the block's cross — its row r and column c, across the
 * whole board — on every step, so "the highlighted row or column" in
 * the texts always points at one visible line.
 */
function erHint(context, d, b, box, p, q, t, r, c, { lineType, boxLine }) {
  const key = `ER_d${d}_b${b}_${cellKey(p)}_${cellKey(q)}_${cellKey(t)}`;
  if (context.presentedKeys.has(key)) return null;
  const blue = cellSet(box);
  const green = cellSet([p, q]);
  const orange = new Set([posOf(t)]);
  const block = unitRef(UnitType.block, b);
  const dTok = digitToken(d);
  const cross = cellSet([...houses[r], ...houses[9 + c]]);
  const unitTok = unitToken('unit', lineType, HintTokenRole.target);
  return new SmartHint({
    technique: HintTechnique.emptyRectangle,
    dedupKey: key,
    showsCandidateOverlay: true,
    apply: eliminationApply(context, new Map([[t, bit(d)]])),
    steps: [
      hintStep({
        templateId: 'hint_empty_rectangle_step0',
        tokens: [dTok],
        unitHighlightCells: cross,
        causeCells: blue,
        outlinedUnit: block,
      }),
      hintStep({
        templateId: 'hint_empty_rectangle_step1',
        tokens: [dTok, unitTok, unitToken('type', boxLine, HintTokenRole.plain)],
        unitHighlightCells: cross,
        causeCells: blue,
        targetCells: green,
        outlinedUnit: block,
      }),
      hintStep({
        templateId: 'hint_empty_rectangle_step2',
        tokens: [dTok, unitToken('unit', lineType, HintTokenRole.plain)],
        unitHighlightCells: cross,
        causeCells: blue,
        targetCells: green,
        affectedCells: orange,
        outlinedUnit: block,
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── Fish: Jellyfish, Finned X-Wing / Swordfish ────────────────────

/**
 * A plain Jellyfish: in four rows (or columns) digit `d` fits only four
 * columns (rows); those columns lose `d` everywhere else. (X-Wing and
 * Swordfish have their own finders.)
 */
export const findJellyfish = (context) => findFish(context, { size: 4, finned: false });

/** A Finned or Sashimi X-Wing (see findFish). */
export const findFinnedXWing = (context) => findFish(context, { size: 2, finned: true });

/** A Finned or Sashimi Swordfish (see findFish). */
export const findFinnedSwordfish = (context) => findFish(context, { size: 3, finned: true });

/**
 * `size` base lines (rows, then columns) whose places for `d` fit in
 * `size` cover lines — exactly (a plain fish) or apart from a few "fin"
 * cells that all sit in one block (a finned fish; a sashimi fish when a
 * corner is missing too). Plain: the cover lines lose `d` outside the
 * base lines. Finned: either a fin is `d` (its block loses `d`) or the
 * plain fish holds, so cells in the cover lines AND the fins' block, off
 * the base lines, lose `d`.
 */
function findFish(context, { size, finned }) {
  const m = context.masks;
  for (let d = 1; d <= 9; d++) {
    for (const byRow of [true, false]) {
      // Places of d per base line, as a cover-index mask.
      const lines = [];
      const spots = new Array(9).fill(0);
      for (let l = 0; l < 9; l++) {
        let mask = 0;
        for (let k = 0; k < 9; k++) {
          const i = byRow ? l * 9 + k : k * 9 + l;
          if (has(m[i], d)) mask |= 1 << k;
        }
        spots[l] = mask;
        const n = popCount(mask);
        if (n === 0) continue;
        if (!finned && n > size) continue;
        lines.push(l);
      }
      for (const base of combos(lines, size)) {
        let union = 0;
        for (const l of base) {
          union |= spots[l];
        }
        if (!finned) {
          if (popCount(union) !== size) continue;
          if (base.some((l) => popCount(spots[l]) < 2)) continue;
          const hint = fishHint(context, d, byRow, base, union, 0, { size, finned: false });
          if (hint != null) return hint;
          continue;
        }
        if (popCount(union) <= size) continue; // plain fish: other finders
        for (const cover of combos(bitsOf(union), size)) {
          let coverMask = 0;
          for (const k of cover) {
            coverMask |= 1 << k;
          }
          // Every base line needs a place in the cover lines.
          if (base.some((l) => (spots[l] & coverMask) === 0)) continue;
          // Fins: base places outside the cover, all in one block.
          const fins = [];
          for (const l of base) {
            for (const k of bitsOf(spots[l] & ~coverMask)) {
              fins.push(byRow ? l * 9 + k : k * 9 + l);
            }
          }
          if (fins.length === 0) continue;
          const fb = blockOf(fins[0]);
          if (fins.some((f) => blockOf(f) !== fb)) continue;
          const hint = fishHint(context, d, byRow, base, coverMask, fb, { size, finned: true, fins });
          if (hint != null) return hint;
        }
      }
    }
  }
  return null;
}

function fishHint(context, d, byRow, base, coverMask, finBlock, { size, finned, fins = [] }) {
  const m = context.masks;
  const elims = new Map();
  for (const k of bitsOf(coverMask)) {
    for (let l = 0; l < 9; l++) {
      if (base.includes(l)) continue;
      const i = byRow ? l * 9 + k : k * 9 + l;
      if (!has(m[i], d)) continue;
      if (finned && blockOf(i) !== finBlock) continue;
      elims.set(i, bit(d));
    }
  }
  if (elims.size === 0) return null;
  const tag = finned ? `F${size}` : 'J';
  const key =
    `${tag}_d${d}_${byRow ? 'r' : 'c'}${base.join('')}` +
    `_${bitsOf(coverMask).join('')}${finned ? `_f${fins.map(cellKey).join('')}` : ''}`;
  if (context.presentedKeys.has(key)) return null;

  const body = [];
  const wash = [];
  for (const l of base) {
    for (let k = 0; k < 9; k++) {
      const i = byRow ? l * 9 + k : k * 9 + l;
      wash.push(i);
      if (has(m[i], d) && (coverMask & (1 << k)) !== 0) body.push(i);
    }
  }
  const technique = !finned
    ? HintTechnique.jellyfish
    : size === 2
      ? HintTechnique.finnedXWing
      : HintTechnique.finnedSwordfish;
  const baseWord = byRow ? 'rows' : 'columns';
  const coverWord = byRow ? 'columns' : 'rows';
  const dTok = digitToken(d);
  const id = finned ? 'hint_finned_fish' : 'hint_jellyfish';
  const blue = cellSet(body);
  const green = cellSet(fins);
  const orange = cellSet(elims.keys());
  return new SmartHint({
    technique,
    dedupKey: key,
    showsCandidateOverlay: true,
    apply: eliminationApply(context, elims),
    steps: [
      hintStep({
        templateId: `${id}_step0`,
        tokens: [
          dTok,
          unitToken('baseUnit', baseWord, HintTokenRole.plain),
          unitToken('coverUnit', coverWord, HintTokenRole.cause),
        ],
        unitHighlightCells: cellSet(wash),
        causeCells: blue,
        targetCells: green,
      }),
      hintStep({
        templateId: `${id}_step1`,
        tokens: [
          dTok,
          unitToken('baseUnit', baseWord, HintTokenRole.plain),
          unitToken('coverUnit', coverWord, HintTokenRole.cause),
        ],
        unitHighlightCells: cellSet(wash),
        causeCells: blue,
        targetCells: green,
        outlinedUnit: finned ? unitRef(UnitType.block, finBlock) : null,
      }),
      hintStep({
        templateId: `${id}_step2`,
        tokens: [dTok, unitToken('coverUnit', coverWord, HintTokenRole.cause)],
        causeCells: blue,
        targetCells: green,
        affectedCells: orange,
        outlinedUnit: finned ? unitRef(UnitType.block, finBlock) : null,
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

function bitsOf(mask) {
  const out = [];
  for (let k = 0; k < 9; k++) if ((mask & (1 << k)) !== 0) out.push(k);
  return out;
}

/** All k-element combinations of items, in lexicographic order. */
function* combos(items, k) {
  if (k === 0) {
    yield [];
    return;
  }
  for (let i = 0; i <= items.length - k; i++) {
    for (const rest of combos(items.slice(i + 1), k - 1)) {
      yield [items[i], ...rest];
    }
  }
}

// ─── Unique Rectangle ──────────────────────────────────────────────

/**
 * Four empty cells on two rows and two columns, spread over exactly two
 * blocks, that can all still be `x` and `y`. If all four were limited to
 * `x`/`y`, the two digits could swap and the puzzle would have two
 * solutions — so the pattern must be broken:
 *   - type 1: three corners hold only `x`/`y` → the fourth is neither;
 *   - type 2: two side-by-side corners hold only `x`/`y`, the other two
 *     only `x`/`y`/`z` → one of those two is `z`, so any cell seeing both
 *     is not `z`;
 *   - type 4: two side-by-side corners hold only `x`/`y`, and in a house
 *     the other two share, `x` has no other place → one of them is `x`,
 *     so neither can be `y`.
 */
export function findUniqueRectangle(context) {
  const m = context.masks;
  for (let r1 = 0; r1 < 8; r1++) {
    for (let r2 = r1 + 1; r2 < 9; r2++) {
      for (let c1 = 0; c1 < 8; c1++) {
        for (let c2 = c1 + 1; c2 < 9; c2++) {
          const sameBand = ((r1 / 3) | 0) === ((r2 / 3) | 0);
          const sameStack = ((c1 / 3) | 0) === ((c2 / 3) | 0);
          if (sameBand === sameStack) continue; // must span exactly 2 blocks
          const corners = [r1 * 9 + c1, r1 * 9 + c2, r2 * 9 + c1, r2 * 9 + c2];
          let common = 0x1ff;
          for (const i of corners) {
            common &= m[i];
          }
          if (popCount(common) < 2) continue;
          const ds = digitsOf(common);
          for (let a = 0; a < ds.length; a++) {
            for (let b = a + 1; b < ds.length; b++) {
              const hint = uniqueRectangle(context, corners, ds[a], ds[b]);
              if (hint != null) return hint;
            }
          }
        }
      }
    }
  }
  return null;
}

function uniqueRectangle(context, corners, x, y) {
  const m = context.masks;
  const pair = bit(x) | bit(y);
  const floor = corners.filter((i) => m[i] === pair);
  const roof = corners.filter((i) => m[i] !== pair);
  if (roof.length === 0) return null; // a full deadly pattern can't happen
  const keyBase = `UR_${corners.map(cellKey).join('')}_${x}${y}`;

  // Type 1.
  if (floor.length === 3) {
    const t = roof[0]; // Dart roof.single (floor has 3 of the 4 corners)
    const key = `${keyBase}_1`;
    if (context.presentedKeys.has(key)) return null;
    return urHint(context, key, corners, x, y, {
      type: 1,
      blue: floor,
      green: [],
      orange: [t],
      elims: new Map([[t, pair]]),
    });
  }
  if (floor.length !== 2) return null;
  // Floor corners must share a row or a column (not a diagonal).
  if (rowOf(floor[0]) !== rowOf(floor[1]) && colOf(floor[0]) !== colOf(floor[1])) {
    return null;
  }
  const extras0 = m[roof[0]] & ~pair;
  const extras1 = m[roof[1]] & ~pair;

  // Type 2: both roof cells are x/y/z with the same single extra z.
  if (extras0 === extras1 && popCount(extras0) === 1) {
    const z = digitsOf(extras0)[0]; // Dart .single (popCount is 1)
    const elims = new Map();
    for (let i = 0; i < 81; i++) {
      if (corners.includes(i) || !has(m[i], z)) continue;
      if (sees(i, roof[0]) && sees(i, roof[1])) elims.set(i, bit(z));
    }
    if (elims.size > 0) {
      const key = `${keyBase}_2_${z}`;
      if (!context.presentedKeys.has(key)) {
        return urHint(context, key, corners, x, y, {
          type: 2,
          z,
          blue: floor,
          green: roof,
          orange: [...elims.keys()],
          elims,
        });
      }
    }
  }

  // Type 4: x (or y) is locked to the roof in a house they share.
  const roof1Houses = housesOf(roof[1]);
  const shared = housesOf(roof[0]).filter((h) => roof1Houses.includes(h));
  for (const h of shared) {
    for (const [lock, drop] of [
      [x, y],
      [y, x],
    ]) {
      const places = placesIn(m, h, lock);
      if (places.length !== 2 || !places.includes(roof[0]) || !places.includes(roof[1])) {
        continue;
      }
      const key = `${keyBase}_4_${lock}`;
      if (context.presentedKeys.has(key)) continue;
      return urHint(context, key, corners, lock, drop, {
        type: 4,
        house: h,
        blue: floor,
        green: roof,
        orange: roof,
        elims: new Map([
          [roof[0], bit(drop)],
          [roof[1], bit(drop)],
        ]),
      });
    }
  }
  return null;
}

function urHint(context, key, corners, x, y, { type, z = null, house = null, blue, green, orange, elims }) {
  const xTok = hintToken('x', `${x}`, HintTokenRole.digit);
  const yTok = hintToken('y', `${y}`, HintTokenRole.digit);
  const rect = cellSet(corners);
  const tokens = [xTok, yTok];
  if (z != null) tokens.push(hintToken('z', `${z}`, HintTokenRole.digit));
  if (house != null) tokens.push(unitToken('unit', houseRef(house).type, HintTokenRole.cause));
  return new SmartHint({
    technique: HintTechnique.uniqueRectangle,
    dedupKey: key,
    showsCandidateOverlay: true,
    apply: eliminationApply(context, elims),
    steps: [
      hintStep({
        templateId: 'hint_unique_rectangle_step0',
        // Ascending on the shared first text (type 4 names the locked
        // digit x first in its own texts).
        tokens: [
          hintToken('x', `${x < y ? x : y}`, HintTokenRole.digit),
          hintToken('y', `${x < y ? y : x}`, HintTokenRole.digit),
        ],
        causeCells: rect,
      }),
      hintStep({
        templateId: `hint_unique_rectangle_type${type}_step1`,
        tokens,
        causeCells: cellSet(blue),
        targetCells: cellSet(green),
        affectedCells: type === 1 ? cellSet(orange) : new Set(),
        outlinedUnit: house == null ? null : houseRef(house),
      }),
      hintStep({
        templateId: `hint_unique_rectangle_type${type}_step2`,
        tokens,
        causeCells: cellSet(blue),
        targetCells: type === 4 ? new Set() : cellSet(green),
        affectedCells: cellSet(orange),
        outlinedUnit: house == null ? null : houseRef(house),
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}

// ─── BUG+1 ─────────────────────────────────────────────────────────

/**
 * Every empty cell has two candidates except one cell with three. If
 * that cell lost its odd digit `v` (the one that appears three times in
 * its row, column and block), every digit would have exactly two places
 * in every house — a "bivalue universal grave", which always has two
 * solutions. So the cell is `v`.
 */
export function findBugPlusOne(context) {
  const m = context.masks;
  let odd = null;
  for (let i = 0; i < 81; i++) {
    const n = popCount(m[i]);
    if (n === 0 || n === 2) continue;
    if (n !== 3 || odd !== null) return null;
    odd = i;
  }
  if (odd === null) return null;
  for (const v of digitsOf(m[odd])) {
    const reduced = m.slice();
    reduced[odd] = m[odd] & ~bit(v);
    let grave = true;
    for (let h = 0; h < 27 && grave; h++) {
      for (let d = 1; d <= 9 && grave; d++) {
        const n = placesIn(reduced, h, d).length;
        if (n !== 0 && n !== 2) grave = false;
      }
    }
    if (!grave) continue;
    const key = `BUG_${cellKey(odd)}_${v}`;
    if (context.presentedKeys.has(key)) return null;
    const dTok = digitToken(v);
    const target = new Set([posOf(odd)]);
    return new SmartHint({
      technique: HintTechnique.bugPlusOne,
      dedupKey: key,
      showsCandidateOverlay: true,
      apply: new HintApply({ primaryCell: posOf(odd), fills: [hintFill(posOf(odd), v)] }),
      steps: [
        hintStep({ templateId: 'hint_bug_step0', targetCells: target }),
        hintStep({ templateId: 'hint_bug_step1', tokens: [dTok], targetCells: target }),
        hintStep({ templateId: 'hint_bug_step2', tokens: [dTok], targetCells: target }),
      ],
    });
  }
  return null;
}
