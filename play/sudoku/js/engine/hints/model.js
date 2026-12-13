/**
 * Smart-hint data model: the contract between the technique finders and
 * the hint sheet / board renderer.
 *
 * Port of the Flutter app's lib/game/hints/hint_model.dart. Conventions
 * for every hints/*.js module:
 *   - a cell is its index 0–80 (row * 9 + col) wherever Dart uses CellPos;
 *   - Set / Map keep insertion order exactly as Dart's default
 *     (linked) Set / Map do, so every list a finder builds comes out in
 *     the same order as the app's;
 *   - dedup keys and template ids are byte-identical to the app's.
 *
 * Pure module: no DOM, no storage.
 */

/**
 * The techniques, with the legacy "hintType" key (typos kept: the app
 * persists them) and the per-technique dedup-set name, or null for the
 * techniques that fill a cell (no dedup set — showing one ends in the
 * cell being filled). Killer techniques come with Killer mode.
 */
export const HintTechnique = Object.freeze(
  Object.fromEntries(
    [
      ['hiddenSingle', 'LastPossibleNumner', null],
      ['lastRemainingCell', 'LastRemainingCell', null],
      ['hiddenSingleLine', 'HiddenSingleLine', null],
      ['nakedPairs', 'NakedPairs', 'presentedNakedPairsHints'],
      ['nakedTriples', 'NakedTriples', 'presentedNakedTriplesHints'],
      ['nakedQuads', 'NakedQuads', 'presentedNakedQuadsHints'],
      ['hiddenPairs', 'HiddenPairs', 'presentedHiddenPairsHints'],
      ['hiddenTriples', 'HiddenTriples', 'presentedHiddenTriplesHints'],
      ['hiddenQuads', 'HiddenQuads', 'presentedHiddenQuadsHints'],
      ['pointingPairs', 'PointingPairs', 'presentedPointingPairsHints'],
      ['pointingTriples', 'PointingTriples', 'presentedPointingTriplesHints'],
      ['boxLineReduction', 'BoxLineReduction', 'presentedBoxLineReductionHints'],
      ['xWing', 'XWing', 'presentedXWingHints'],
      ['skyscraper', 'Skyscraper', 'presentedSkyscraperHints'],
      ['twoStringKite', 'TwoStringKite', 'presentedTwoStringKiteHints'],
      ['swordfish', 'Swordfish', 'presentedSwordfishHints'],
      ['xyWing', 'XYWing', 'presentedXYWingHints'],
      ['xyzWing', 'XYZWing', 'presentedXYZWingHints'],
      ['wWing', 'WWing', 'presentedWWingHints'],
      ['simpleColoring', 'SimpleColoring', 'presentedSimpleColoringHints'],
      ['nakedSingle', 'NakedSingle', null],
      ['emptyRectangle', 'EmptyRectangle', 'presentedEmptyRectangleHints'],
      ['finnedXWing', 'FinnedXWing', 'presentedFinnedXWingHints'],
      ['finnedSwordfish', 'FinnedSwordfish', 'presentedFinnedSwordfishHints'],
      ['jellyfish', 'Jellyfish', 'presentedJellyfishHints'],
      ['uniqueRectangle', 'UniqueRectangle', 'presentedUniqueRectangleHints'],
      ['bugPlusOne', 'BugPlusOne', null],
      ['xChain', 'XChain', 'presentedXChainHints'],
      ['xyChain', 'XYChain', 'presentedXYChainHints'],
      ['aic', 'AIC', 'presentedAICHints'],
      ['forcingChain', 'ForcingChain', 'presentedForcingChainHints'],
    ].map(([name, typeKey, presentedSetKey]) => [
      name,
      Object.freeze({ name, typeKey, presentedSetKey }),
    ]),
  ),
);

/** Row / column / block — the legacy "hintUnitType" strings. */
export const UnitType = Object.freeze({ row: 'row', column: 'column', block: 'block' });

/**
 * A concrete unit: type ('row' | 'column' | 'block') plus index 0–8
 * (rows top-down, columns left-right, blocks row-major).
 * @returns {{type: string, index: number}}
 */
export function unitRef(type, index) {
  if (!(index >= 0 && index <= 8)) throw new RangeError('unit index out of range');
  return Object.freeze({ type, index });
}

/** UnitRef equality (Dart ==). Null-safe. */
export const sameUnit = (a, b) =>
  a === b || (a != null && b != null && a.type === b.type && a.index === b.index);

/** How a message token is coloured: cause = blue, target = green, affected = orange. */
export const HintTokenRole = Object.freeze({
  plain: 'plain',
  cause: 'cause',
  target: 'target',
  affected: 'affected',
  digit: 'digit',
});

/** One template-slot value: {slot, text, role}. */
export const hintToken = (slot, text, role) => Object.freeze({ slot, text: String(text), role });

/**
 * One step of a hint: the message template id + slot tokens, and the
 * COMPLETE board state to render (paint precedence: unit wash → cause →
 * target → affected).
 */
export function hintStep({
  templateId,
  tokens = [],
  unitHighlightCells = new Set(),
  causeCells = new Set(),
  targetCells = new Set(),
  affectedCells = new Set(),
  outlinedUnit = null,
  showEliminatedNotesRemoved = false,
  chain = null,
  ghosts = [],
  deadEnd = null,
}) {
  return {
    templateId,
    tokens,
    unitHighlightCells,
    causeCells,
    targetCells,
    affectedCells,
    outlinedUnit,
    showEliminatedNotesRemoved,
    chain,
    ghosts,
    deadEnd,
  };
}

/** One note of a chain: digit in cell; on = the chain makes it true. */
export const hintChainNode = (cell, digit, on) => ({ cell, digit, on });

/**
 * A chain of notes drawn on the board: nodes in order and, per link,
 * whether it is strong (solid line) or weak (dashed). trace: the path
 * draws itself once when the step opens.
 */
export function hintChain({ nodes, strong, trace = false }) {
  if (strong.length !== nodes.length - 1) throw new Error('one flag per link');
  return { nodes, strong, trace };
}

/**
 * A forcing-chain try's dead end: an empty cell (no number left), or a
 * unit where digit has no place / appears twice. struck: the notes the
 * try ruled out there (cell → Set of digits).
 */
export const hintDeadEnd = ({ cell = null, unit = null, digit = null, struck = new Map() } = {}) => ({
  cell,
  unit,
  digit,
  struck,
});

/** A cell the apply plan fills with digit. */
export const hintFill = (cell, digit) => Object.freeze({ cell, digit });

/** A cell whose notes the apply plan rewrites to exactly `notes` (a Set). */
export const hintNoteRewrite = (cell, notes) => Object.freeze({ cell, notes });

/**
 * The complete board change a hint's Apply performs:
 *   fills — cells that collapse to one candidate and get filled;
 *   noteRewrites — cells that keep candidates; their notes are rewritten;
 *   eliminations — cell → Set of digits the hint removes;
 *   primaryCell — the "most significant" cell.
 * A cell is in at most one of fills / noteRewrites.
 */
export class HintApply {
  constructor({ primaryCell, fills = [], noteRewrites = [], eliminations = new Map() }) {
    this.primaryCell = primaryCell;
    this.fills = fills;
    this.noteRewrites = noteRewrites;
    this.eliminations = eliminations;
  }

  /** Every cell the plan changes (fills then rewrites, insertion order). */
  get touchedCells() {
    const out = new Set();
    for (const f of this.fills) out.add(f.cell);
    for (const r of this.noteRewrites) out.add(r.cell);
    return out;
  }
}

/** A found hint, ready to present. Three steps for every technique. */
export class SmartHint {
  constructor({
    technique,
    dedupKey,
    steps,
    apply,
    sourceUnit = null,
    showsCandidateOverlay = false,
    overlayCandidates = null,
  }) {
    this.technique = technique;
    this.dedupKey = dedupKey;
    this.steps = steps;
    this.apply = apply;
    this.sourceUnit = sourceUnit;
    this.showsCandidateOverlay = showsCandidateOverlay;
    /** Map cell → Set of the candidates the board shows, or null. */
    this.overlayCandidates = overlayCandidates;
  }

  get stepCount() {
    return this.steps.length;
  }

  /** This hint with `overlay` as its overlayCandidates. */
  withOverlay(overlay) {
    return new SmartHint({ ...this, overlayCandidates: overlay });
  }
}

// ─── Dart Set helpers (results keep the receiver's iteration order) ──

/** Dart a.intersection(b). */
export const intersection = (a, b) => {
  const out = new Set();
  for (const x of a) if (b.has(x)) out.add(x);
  return out;
};

/** Dart a.difference(b). */
export const difference = (a, b) => {
  const out = new Set();
  for (const x of a) if (!b.has(x)) out.add(x);
  return out;
};

/** Dart a.union(b). */
export const union = (a, b) => {
  const out = new Set(a);
  for (const x of b) out.add(x);
  return out;
};

/** Dart a.containsAll(b). */
export const containsAll = (a, b) => {
  for (const x of b) if (!a.has(x)) return false;
  return true;
};

/** Numeric ascending comparator — JS sort() is lexicographic by default. */
export const byNumber = (a, b) => a - b;
