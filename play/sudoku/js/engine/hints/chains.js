/**
 * The 2026-12 chain finders: X-Chain, XY-Chain and the general
 * Alternating Inference Chain (AIC), all on one search — plus the
 * Forcing Chain, the last resort.
 *
 * Port of lib/game/hints/chain_finders.dart (1:1 — same loops, same
 * order, same early exits; iteration order is behaviour here).
 *
 * A NODE is "cell c holds digit d" (index c * 9 + d - 1, 0–728). Two
 * kinds of link join nodes:
 *   - STRONG (at least one is true): the two digits of a cell with only
 *     two candidates, or the two places of a digit in a row, column or
 *     block where it has only two places;
 *   - WEAK (at most one is true): two digits of one cell, or one digit
 *     in two cells that see each other.
 * A chain starts and ends with a strong link and alternates. Assuming
 * its first node FALSE forces every other node in turn, ending with its
 * last node TRUE — so at least one END is true, and any candidate that
 * is weakly linked to BOTH ends is false.
 *
 * The search is a breadth-first walk from every node, so the SHORTEST
 * chain that removes something is the one shown (ties: lowest start
 * node). Deterministic.
 *
 * Port notes: BFS states are node * 2 + (0 false | 1 true), at most
 * 1457, so every shift / mask stays far inside 32 bits. Dart's
 * `state & 1 == 1` binds as `(state & 1) == 1` (Dart's & is tighter than
 * ==; JS's is not — parenthesised here). Int16List / Int32List / Int8List
 * map to the same-width typed arrays.
 *
 * Pure module: no DOM, no storage.
 */

import { HintTechnique, HintTokenRole, hintToken, hintStep, hintChainNode, hintChain, hintDeadEnd, hintFill, SmartHint, byNumber } from './model.js';
import {
  houses,
  houseRef,
  housesOf,
  sees,
  peers,
  posOf,
  bit,
  has,
  popCount,
  digitsOf,
  placesIn,
  cellKey,
  cellSet,
  eliminationApply,
  digitToken,
  unitToken,
} from './grid.js';

const KIND_X = 0;
const KIND_XY = 1;
const KIND_AIC = 2;

const EMPTY = Object.freeze([]);

/**
 * A single-digit chain (strong links = a digit's only two places in a
 * house), up to 13 links.
 */
export const findXChain = (context) => findChain(context, KIND_X, { maxLinks: 13 });

/** A chain through cells that each hold exactly two numbers, up to 15 links. */
export const findXYChain = (context) => findChain(context, KIND_XY, { maxLinks: 15 });

/** Any alternating chain, up to 15 links. */
export const findAic = (context) => findChain(context, KIND_AIC, { maxLinks: 15 });

/** _Found: path = nodes, start → end; elims = Map cell → digits mask. */
const found = (path, elims) => ({ path, elims });

function findChain(context, kind, { maxLinks }) {
  const m = context.masks;
  // Bilocation partners per node, for strong links.
  const strong = new Array(729).fill(EMPTY);
  for (let c = 0; c < 81; c++) {
    const mask = m[c];
    if (mask === 0) continue;
    for (const d of digitsOf(mask)) {
      const n = c * 9 + d - 1;
      const out = [];
      if (kind !== KIND_X && popCount(mask) === 2) {
        const other = digitsOf(mask & ~bit(d))[0];
        out.push(c * 9 + other - 1);
      }
      if (kind !== KIND_XY) {
        for (const h of housesOf(c)) {
          const places = placesIn(m, h, d);
          if (places.length === 2) {
            const p = places[0] === c ? places[1] : places[0];
            const node = p * 9 + d - 1;
            if (!out.includes(node)) out.push(node);
          }
        }
      }
      strong[n] = out;
    }
  }

  const dist = new Int16Array(1458);
  const parent = new Int32Array(1458);
  const queue = new Int32Array(1458);
  let best = null;
  let bestLen = maxLinks + 1;

  // Dart's per-dequeue `visit` closure, hoisted: it reads the current
  // start / state / depth and the queue tail from this scope.
  let start = 0;
  let state = 0;
  let depth = 0;
  let tail = 0;
  const visit = (next, nextTrue) => {
    const ns = next * 2 + nextTrue;
    if (dist[ns] !== -1) return;
    dist[ns] = depth + 1;
    parent[ns] = state;
    queue[tail++] = ns;
    if (nextTrue === 1 && depth + 1 >= 3) {
      const elims = eliminations(m, start, next);
      if (elims.size !== 0 && depth + 1 < bestLen) {
        const path = pathTo(parent, ns);
        // A chain already shown (or known) is skipped, and the search
        // goes on for the next one.
        const key = chainKey(classify(context, path)[0], path);
        if (!context.presentedKeys.has(key)) {
          bestLen = depth + 1;
          best = found(path, elims);
        }
      }
    }
  };

  for (start = 0; start < 729; start++) {
    const sc = (start / 9) | 0;
    const sd = (start % 9) + 1;
    if (!has(m[sc], sd) || strong[start].length === 0) continue;
    if (kind === KIND_XY && popCount(m[sc]) !== 2) continue;
    dist.fill(-1, 0, 1458);
    let head = 0;
    tail = 0;
    const s0 = start * 2; // state 0: node false
    dist[s0] = 0;
    parent[s0] = -1;
    queue[tail++] = s0;
    while (head < tail) {
      state = queue[head++];
      const node = state >> 1;
      const isTrue = (state & 1) === 1;
      depth = dist[state];
      if (depth + 1 >= bestLen) continue;
      const c = (node / 9) | 0;
      const d = (node % 9) + 1;

      if (!isTrue) {
        for (const next of strong[node]) {
          visit(next, 1);
        }
      } else {
        // Weak links: other digits of the cell, same digit in peers.
        if (kind === KIND_AIC) {
          for (const e of digitsOf(m[c])) {
            if (e !== d) visit(c * 9 + e - 1, 0);
          }
        }
        for (const p of peers[c]) {
          if (!has(m[p], d)) continue;
          if (kind === KIND_XY && popCount(m[p]) !== 2) continue;
          visit(p * 9 + d - 1, 0);
        }
      }
    }
    if (bestLen <= 3) break;
  }
  const f = best;
  if (f === null) return null;
  return chainHint(context, kind, f);
}

/** Nodes from the start to `state`'s node (Dart _path). */
function pathTo(parent, state) {
  const out = [];
  for (let s = state; s !== -1; s = parent[s]) {
    out.push(s >> 1);
  }
  return out.reverse();
}

/**
 * Candidates weakly linked to both ends a and z (nodes); the case
 * a == z (the start forced true) removes the cell's other digits.
 * Returns Map cell → digits mask (insertion-ordered, as Dart's).
 */
function eliminations(m, a, z) {
  const ac = (a / 9) | 0;
  const ad = (a % 9) + 1;
  const zc = (z / 9) | 0;
  const zd = (z % 9) + 1;
  const out = new Map();
  if (a === z) {
    const rest = m[ac] & ~bit(ad);
    if (rest !== 0) out.set(ac, rest);
    return out;
  }
  if (ac === zc) {
    const rest = m[ac] & ~bit(ad) & ~bit(zd);
    if (rest !== 0) out.set(ac, rest);
    return out;
  }
  if (ad === zd) {
    for (const x of peers[ac]) {
      if (x === zc || !has(m[x], ad)) continue;
      if (sees(x, zc)) out.set(x, bit(ad));
    }
    return out;
  }
  if (sees(ac, zc)) {
    if (has(m[ac], zd)) out.set(ac, bit(zd));
    if (has(m[zc], ad)) out.set(zc, bit(ad));
  }
  return out;
}

/**
 * The technique a chain is named after (by what it is made of) and its
 * template id prefix: [technique, id]. The ends' shape is checked first:
 * a chain that forces its own start true, or ends in its start's cell,
 * has its own texts whatever it is made of.
 */
function classify(context, path) {
  const a = path[0];
  const z = path[path.length - 1];
  const ac = (a / 9) | 0;
  const ad = (a % 9) + 1;
  const zc = (z / 9) | 0;
  const zd = (z % 9) + 1;
  if (a === z) return [HintTechnique.aic, 'hint_aic_true'];
  if (ac === zc) return [HintTechnique.aic, 'hint_aic_cell'];
  const cells = path.map((n) => (n / 9) | 0);
  const digits = new Set(path.map((n) => (n % 9) + 1));
  const masks = context.masks;
  const bivalueOnly = cells.every((c) => popCount(masks[c]) === 2);
  if (digits.size === 1) return [HintTechnique.xChain, 'hint_x_chain'];
  if (bivalueOnly && ad === zd && xyShape(path)) {
    return [HintTechnique.xyChain, 'hint_xy_chain'];
  }
  return [HintTechnique.aic, ad === zd ? 'hint_aic' : 'hint_aic_mixed'];
}

const chainKey = (technique, path) =>
  `${technique.typeKey}_${path.map((n) => `${cellKey((n / 9) | 0)}d${(n % 9) + 1}`).join('-')}`;

/**
 * Board choreography per chain shape (existing colours only):
 *   - same-digit ends: the ends blue, the cells that see both orange;
 *   - different digits in two cells that see each other ("mixed"): the
 *     end that keeps its notes blue, the other green — each is the other's
 *     alternative — and the notes they lose vanish on the last step;
 *   - both ends in one cell: blue, then orange (it loses its other notes);
 *   - the start forced true: blue, then green (it is filled).
 */
function chainHint(context, kind, f) {
  const path = f.path;
  const a = path[0];
  const z = path[path.length - 1];
  const ac = (a / 9) | 0;
  const ad = (a % 9) + 1;
  const zc = (z / 9) | 0;
  const zd = (z % 9) + 1;
  const cells = path.map((n) => (n / 9) | 0);
  const [technique, id] = classify(context, path);
  const key = chainKey(technique, path);

  const wash = cellSet(cells);
  const elimCells = new Set(f.elims.keys());
  let blue = new Set([ac, zc]);
  let green = new Set();
  let orange = elimCells;
  let x = ad;
  let y = zd;
  let lastId = `${id}_step2`;
  switch (id) {
    case 'hint_aic_mixed': {
      // Blue = an end that keeps its notes; when both lose one, the start.
      const swap = elimCells.has(ac) && !elimCells.has(zc);
      const [blueCell, blueDigit, greenCell, greenDigit] = swap ? [zc, zd, ac, ad] : [ac, ad, zc, zd];
      blue = new Set([blueCell]);
      green = new Set([greenCell]);
      orange = new Set();
      x = blueDigit;
      y = greenDigit;
      if (elimCells.size === 2) lastId = 'hint_aic_mixed_both_step2';
      break;
    }
    case 'hint_aic_true':
      blue = new Set([ac]);
      green = new Set([ac]);
      orange = new Set();
      break;
    case 'hint_aic_cell':
      blue = new Set([ac]);
      break;
  }
  const xTok = hintToken('x', `${x}`, HintTokenRole.digit);
  const yTok = hintToken('y', `${y}`, HintTokenRole.digit);
  const tokens = technique === HintTechnique.aic ? [xTok, yTok] : [digitToken(ad)];
  const apply = eliminationApply(context, f.elims);
  const trueEnd = id === 'hint_aic_true';
  // The path itself (owner pick 1C): every note ringed — open = false,
  // filled = true, following the chain from its open end — with solid
  // (strong) and dashed (weak) links. It traces once on the evidence step
  // and then stays; the chain's cells stop being washed so the rings and
  // the coloured ends read.
  const chainOf = ({ trace }) => {
    const nodes = [];
    for (let i = 0; i < path.length; i++) {
      nodes.push(hintChainNode(posOf((path[i] / 9) | 0), (path[i] % 9) + 1, i % 2 === 1));
    }
    const strongFlags = [];
    for (let i = 0; i + 1 < path.length; i++) strongFlags.push(i % 2 === 0);
    return hintChain({ nodes, strong: strongFlags, trace });
  };
  return new SmartHint({
    technique,
    dedupKey: key,
    showsCandidateOverlay: true,
    apply,
    steps: [
      hintStep({
        // The Alternating Chain variants share their first text.
        templateId: technique === HintTechnique.aic ? 'hint_aic_step0' : `${id}_step0`,
        tokens,
        unitHighlightCells: wash,
      }),
      hintStep({
        templateId: `${id}_step1`,
        tokens,
        causeCells: cellSet(blue),
        targetCells: trueEnd ? new Set() : cellSet(green),
        chain: chainOf({ trace: true }),
      }),
      hintStep({
        templateId: lastId,
        tokens,
        causeCells: trueEnd ? new Set() : cellSet(blue),
        targetCells: cellSet(green),
        affectedCells: cellSet(orange),
        showEliminatedNotesRemoved: true,
        chain: chainOf({ trace: false }),
      }),
    ],
  });
}

/**
 * An XY-Chain's links go cell → cell: every strong link stays inside a
 * cell and every weak link moves to another cell on the same digit.
 */
function xyShape(path) {
  for (let i = 0; i + 1 < path.length; i++) {
    const sameCell = ((path[i] / 9) | 0) === ((path[i + 1] / 9) | 0);
    const strongLink = i % 2 === 0;
    if (strongLink !== sameCell) return false;
    if (!strongLink && path[i] % 9 !== path[i + 1] % 9) return false;
  }
  return true;
}

// ─── Forcing Chains ────────────────────────────────────────────────

/**
 * The last resort: try every possibility of one cell (a cell with two or
 * three candidates) or of one digit in a house (two or three places).
 * Each try is followed through its FORCED moves only — naked and hidden
 * singles. Whatever every possible try agrees on is true: a cell they
 * all fill with the same number, or a number they all rule out of a
 * cell. A try that ends in a contradiction (a cell with no number left,
 * a number with no place in a house, or twice in one) is impossible.
 *
 * One conclusion is shown: the first cell (row-major) that all tries
 * fill the same way, else the first cell that loses a number. Starts
 * are tried cells-with-two first, then houses-with-two, then threes.
 *
 * Presentation (owner pick 3B): one step per try, its forced numbers
 * drawn small — only the moves its dead end (or the answer) needs —
 * then the conclusion.
 */
export function findForcingChain(context) {
  const m = context.masks;
  const values = new Int8Array(81);
  for (const [cell, digit] of context.placed) {
    values[cell] = digit;
  }
  for (const size of [2, 3]) {
    for (let c = 0; c < 81; c++) {
      if (popCount(m[c]) !== size) continue;
      const tries = digitsOf(m[c]).map((v) => [c, v]);
      const hint = forcing(context, values, tries, { cell: c });
      if (hint != null) return hint;
    }
    for (let h = 0; h < 27; h++) {
      for (let d = 1; d <= 9; d++) {
        const places = placesIn(m, h, d);
        if (places.length !== size) continue;
        const tries = places.map((p) => [p, d]);
        const hint = forcing(context, values, tries, { house: h, digit: d });
        if (hint != null) return hint;
      }
    }
  }
  return null;
}

/** How a try broke the rules (Dart _DeadKind). */
const DEAD_EMPTY_CELL = 'emptyCell';
const DEAD_NO_PLACE = 'noPlace';
const DEAD_TWICE = 'twice';

/** Dart _Dead: deps = placement indices that caused it; struck = Map cell → notes ruled out there. */
const deadOf = (kind, { cell = -1, house = -1, digit = 0, deps, struck = new Map() }) => ({
  kind,
  cell,
  house,
  digit,
  deps,
  struck,
});

/**
 * The result of following one try: every placement in order, what each
 * one depended on, and what removed each note.
 */
class Branch {
  constructor(start, masks, values) {
    this.start = start;
    this.masks = masks;
    this.values = values;
    this.cells = [];
    this.digits = [];
    this.deps = [];
    this.placedAt = new Int16Array(81).fill(-1);
    this.removedBy = new Int32Array(729).fill(-1);
    this.dead = null;
  }

  get contradiction() {
    return this.dead != null;
  }

  /** What this branch leaves possible in cell i. */
  allowed(i) {
    return this.values[i] !== 0 ? bit(this.values[i]) : this.masks[i];
  }

  /**
   * The placement (or note removal) that settled cell i or note (i, d):
   * its index, or -1 when it was so before the try.
   */
  causeOf(i, d) {
    return this.values[i] !== 0 && this.values[i] !== d ? this.placedAt[i] : this.removedBy[i * 9 + d - 1];
  }

  /** roots and every placement they depend on, in order. */
  needed(roots) {
    const seen = new Set();
    const stack = [];
    for (const r of roots) if (r >= 0) stack.push(r);
    while (stack.length !== 0) {
      const i = stack.pop();
      if (seen.has(i)) continue;
      seen.add(i);
      for (const d of this.deps[i]) if (d >= 0) stack.push(d);
    }
    return [...seen].sort(byNumber);
  }
}

function follow(start, startValues, assume) {
  const b = new Branch(start, start.slice(), Int8Array.from(startValues));
  const masks = b.masks;
  const values = b.values;
  for (let i = 0; i < 81; i++) {
    if (values[i] !== 0) b.placedAt[i] = -2; // on the board already
  }

  // Places v at c; false (with b.dead set) on a contradiction.
  const place = (c, v, deps) => {
    if (!has(masks[c], v) || values[c] !== 0) {
      // The cell lost v to a peer that holds it: v twice in a house.
      const p = b.removedBy[c * 9 + v - 1];
      const other = p >= 0 ? b.cells[p] : -1;
      b.dead = deadOf(DEAD_TWICE, {
        cell: c,
        house: other >= 0 ? sharedHouse(c, other) : housesOf(c)[0],
        digit: v,
        deps: [...deps, p],
      });
      return false;
    }
    const idx = b.cells.length;
    b.cells.push(c);
    b.digits.push(v);
    b.deps.push(deps);
    values[c] = v;
    masks[c] = 0;
    b.placedAt[c] = idx;
    for (const p of peers[c]) {
      if (values[p] !== 0 || !has(masks[p], v)) continue;
      masks[p] &= ~bit(v);
      b.removedBy[p * 9 + v - 1] = idx;
      if (masks[p] === 0) {
        b.dead = deadOf(DEAD_EMPTY_CELL, {
          cell: p,
          deps: digitsOf(start[p]).map((e) => b.causeOf(p, e)),
          struck: new Map([[p, start[p]]]),
        });
        return false;
      }
    }
    return true;
  };

  if (!place(assume[0], assume[1], EMPTY)) return b;
  for (let guard = 0; guard < 200; guard++) {
    // Next forced move: a naked single, else a hidden single.
    let moved = false;
    for (let i = 0; i < 81 && !moved; i++) {
      if (values[i] !== 0 || popCount(masks[i]) !== 1) continue;
      const v = digitsOf(masks[i])[0];
      const deps = [];
      for (const e of digitsOf(start[i])) if (e !== v) deps.push(b.causeOf(i, e));
      if (!place(i, v, deps)) return b;
      moved = true;
    }
    for (let h = 0; h < 27 && !moved; h++) {
      for (let d = 1; d <= 9 && !moved; d++) {
        let count = 0;
        let at = -1;
        let placedHere = false;
        for (const i of houses[h]) {
          if (values[i] === d) placedHere = true;
          if (values[i] === 0 && has(masks[i], d)) {
            count++;
            at = i;
          }
        }
        if (placedHere || count > 1) continue;
        const deps = [];
        for (const i of houses[h]) if (i !== at && has(start[i], d)) deps.push(b.causeOf(i, d));
        if (count === 0) {
          const struck = new Map();
          for (const i of houses[h]) if (values[i] === 0 && has(start[i], d)) struck.set(i, bit(d));
          b.dead = deadOf(DEAD_NO_PLACE, { house: h, digit: d, deps, struck });
          return b;
        }
        if (!place(at, d, deps)) return b;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return b;
}

/** A house both cells are in (row, then column, then block). */
function sharedHouse(a, b) {
  const hb = housesOf(b);
  for (const h of housesOf(a)) {
    if (hb.includes(h)) return h;
  }
  return housesOf(a)[0];
}

function forcing(context, values, tries, { cell = null, house = null, digit = null } = {}) {
  const m = context.masks;
  const branches = tries.map((t) => follow(m, values, t));
  const live = branches.filter((b) => !b.contradiction);
  if (live.length === 0) return null; // can't happen on a sound board
  // A fill all live tries agree on, else an elimination.
  let target = null;
  let keep = 0;
  for (const wantFill of [true, false]) {
    for (let i = 0; i < 81 && target === null; i++) {
      if (m[i] === 0) continue;
      let union = 0;
      for (const b of live) {
        union |= b.allowed(i);
      }
      const left = m[i] & union;
      if (left === m[i]) continue;
      if (wantFill && popCount(left) !== 1) continue;
      target = i;
      keep = left;
    }
    if (target !== null) break;
  }
  if (target === null) return null;
  const t = target;
  const gone = m[t] & ~keep;
  const starts = tries.map((tr) => tr[0]);
  const key =
    `FC_${cell != null ? cellKey(cell) : `${houseRef(house).type}${house}-d${digit}`}` +
    `_${cellKey(t)}_${digitsOf(keep).join('')}`;
  if (context.presentedKeys.has(key)) return null;

  const fill = popCount(keep) === 1;
  const kind = cell != null ? 'cell' : 'house';
  // A "dead end" conclusion is about the tries themselves: the tried cell
  // keeps only its working numbers, or the digit's only working place
  // wins. Then only the failing tries need showing.
  const dead =
    (cell != null && t === cell) ||
    (house != null && starts.includes(t) && (fill ? keep === bit(digit) : gone === bit(digit)));
  const digitsTok = hintToken(
    'digits',
    digitsOf(fill ? keep : gone).join(', '),
    fill ? HintTokenRole.target : HintTokenRole.affected,
  );
  const targetSet = new Set([posOf(t)]);
  const head = [];
  if (digit != null) head.push(digitToken(digit));
  if (house != null) head.push(unitToken('unit', houseRef(house).type, HintTokenRole.cause));

  // A "twice" dead end has no text of its own; it cannot happen with
  // valid moves (place() is only handed singles), so such a start is
  // simply not offered.
  if (branches.some((b) => b.dead?.kind === DEAD_TWICE)) return null;
  const trySteps = [];
  for (let i = 0; i < tries.length; i++) {
    const b = branches[i];
    if (dead && !b.contradiction) continue;
    const [tryCell, tryDigit] = tries[i];
    // A working try placed in the target cell itself proves nothing worth
    // a step (the cell would be both the try and the result).
    if (!b.contradiction && tryCell === t) continue;
    const xTok = digitToken(tryDigit, { slot: 'x' });
    let ghostsIdx;
    if (b.contradiction) {
      ghostsIdx = b.needed([0, ...b.dead.deps]);
    } else {
      const roots = [0];
      if (b.values[t] !== 0) {
        roots.push(b.placedAt[t]);
      } else {
        for (const g of digitsOf(gone)) roots.push(b.causeOf(t, g));
      }
      ghostsIdx = b.needed(roots);
    }
    const ghosts = ghostsIdx.map((g) => hintFill(posOf(b.cells[g]), b.digits[g]));
    const wash = new Set(ghosts.map((g) => g.cell));
    wash.delete(posOf(tryCell));
    if (b.contradiction) {
      const de = b.dead;
      const id = de.kind === DEAD_EMPTY_CELL ? 'hint_forcing_try_dead_cell' : 'hint_forcing_try_dead_place';
      const deadUnit = de.kind === DEAD_EMPTY_CELL ? null : houseRef(de.house);
      const tokens = [xTok];
      if (de.kind !== DEAD_EMPTY_CELL) {
        tokens.push(digitToken(de.digit, { slot: 'y' }), unitToken('unit', deadUnit.type, HintTokenRole.plain));
      }
      const struck = new Map();
      for (const [k, v] of de.struck) struck.set(posOf(k), new Set(digitsOf(v)));
      trySteps.push(
        hintStep({
          templateId: id,
          tokens,
          unitHighlightCells: wash,
          causeCells: new Set([posOf(tryCell)]),
          ghosts,
          deadEnd: hintDeadEnd({
            cell: de.kind === DEAD_EMPTY_CELL ? posOf(de.cell) : null,
            unit: deadUnit,
            digit: de.kind === DEAD_EMPTY_CELL ? null : de.digit,
            struck,
          }),
        }),
      );
    } else {
      trySteps.push(
        hintStep({
          templateId: fill ? 'hint_forcing_try_fill' : 'hint_forcing_try_remove',
          tokens: [xTok, digitsTok],
          unitHighlightCells: wash,
          causeCells: new Set([posOf(tryCell)]),
          targetCells: fill ? targetSet : new Set(),
          affectedCells: fill ? new Set() : targetSet,
          ghosts,
        }),
      );
    }
  }

  const blue = cellSet(starts);
  const otherStarts = cellSet(starts.filter((c) => c !== t));
  return new SmartHint({
    technique: HintTechnique.forcingChain,
    dedupKey: key,
    showsCandidateOverlay: true,
    apply: eliminationApply(context, new Map([[t, gone]])),
    steps: [
      hintStep({
        templateId: `hint_forcing_${kind}_step0`,
        tokens: [...head, digitsTok],
        causeCells: blue,
        outlinedUnit: house == null ? null : houseRef(house),
      }),
      ...trySteps,
      hintStep({
        templateId: dead ? `hint_forcing_${fill ? 'fill' : 'remove'}_step2` : `hint_forcing_all_${fill ? 'fill' : 'remove'}`,
        tokens: [...head, digitsTok],
        causeCells: dead ? otherStarts : blue,
        targetCells: fill ? targetSet : new Set(),
        affectedCells: fill ? new Set() : targetSet,
        showEliminatedNotesRemoved: true,
      }),
    ],
  });
}
