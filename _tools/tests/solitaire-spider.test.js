// Spider engine: the app's rules (spider_game_state.dart), the screen's game
// logic (spider_game_scene.dart) and the statistics. The full proof is the
// Dart-vs-JS differential in _design/parity-solitaire (README-spider.txt);
// these pin the main rules and a few recorded traces from it.
// Run: node --test _tools/tests/solitaire-*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  SpiderGameState, SpiderGameMode, SpiderSuitCount, SpiderMoveType, MoveFailureType,
  CARD_CHARS, dartIsoString,
} from '../../play/solitaire/js/engine/spider.js';
import * as Scene from '../../play/solitaire/js/engine/spider-scene.js';
import { SpiderStatistics } from '../../play/solitaire/js/engine/spider-stats.js';
import { PileType } from '../../play/solitaire/js/engine/common.js';

// ── Helpers ──────────────────────────────────────────────────────────────

const NOW = () => new Date(2026, 11, 17, 9, 30, 15, 250);
const chars = (cards) => cards.map((c) => CARD_CHARS[c.id]).join('');
// Spades: n o p q r s t u v w x y z = A 2 … 10 J Q K; hearts A…K = A…M.
const SPADES_K_TO_A = 'zyxwvutsrqpon';
const HEARTS_K_TO_A = 'MLKJIHGFEDCBA';

/** A real 1-suit deal (seed 506964458) and the app's winning line for it. */
const DEAL_1 = {
  seed: 506964458,
  t: ['zovupv', 'rtoyrr', 'rwwovy', 'pvzznt', 'nsuts', 'rytyo', 'wqswt', 'oxqts', 'qxyzz', 'tnypw'],
  s: 'qyrupunupxnuzqvqpwuxroxxpwnxsntxsqonvrwqzozvsvsypu',
};
const LINE_1 = [[4, 3, 1], [7, 4, 1], [0, 9, 1], [2, 8, 1], [1, 3, 1], [5, 0, 1], [1, 4, 1], [-1, -1, -1], [2, 9, 1], [0, 2, 1], [8, 1, 1], [-1, -1, -1], [6, 2, 1], [6, 1, 1], [1, 8, 2], [4, 5, 1], [1, 0, 2], [2, 7, 2], [6, 2, 1], [2, 6, 3], [7, 9, 3], [1, 7, 1], [-1, -1, -1], [3, 8, 1], [3, 4, 1], [9, 3, 1], [0, 3, 4], [0, 9, 2], [0, 4, 1], [4, 7, 3], [8, 5, 2], [9, 7, 6], [6, 9, 1], [6, 9, 4], [3, 9, 6], [9, 2, 2], [-1, -1, -1], [1, 5, 1], [5, 2, 2], [5, 6, 3], [3, 4, 1], [3, 8, 3], [4, 8, 2], [5, 8, 2], [2, 0, 3], [-1, -1, -1], [1, 9, 1], [2, 8, 4], [2, 9, 1], [2, 0, 1], [7, 1, 1], [4, 2, 2], [4, 8, 3], [9, 8, 3], [3, 8, 1], [8, 7, 1], [8, 7, 1], [2, 7, 3], [8, 1, 1], [5, 1, 1], [2, 5, 1], [3, 2, 1], [5, 8, 2], [5, 3, 1], [5, 7, 1], [1, 7, 4], [1, 7, 1], [9, 7, 1], [2, 7, 1], [7, 4, 1], [9, 7, 1], [1, 6, 1], [7, 1, 2], [7, 5, 1], [4, 2, 2], [4, 6, 1], [4, 7, 1], [7, 1, 2], [1, 6, 5], [3, 1, 2], [9, 3, 1], [3, 4, 2], [3, 0, 1], [2, 0, 2], [5, 2, 2], [8, 0, 2], [0, 1, 7], [0, 4, 4], [0, 7, 1], [9, 0, 1], [0, 3, 2], [6, 7, 8], [6, 1, 4], [6, 9, 1], [6, 5, 1], [5, 9, 2], [3, 9, 3], [9, 4, 7], [7, 6, 9], [6, 2, 10], [2, 0, 12]];
/** A real 2-suit deal (seed 507004964) and a 4-suit pool deal (seed 1024714). */
const DEAL_2 = {
  t: ['qwCsuz', 'zLCGBr', 'rnzwKJ', 'nHBtBo', 'HwpMA', 'MFDzC', 'tqLKy', 'LxDEM', 'oIqFK', 'IJnMu'],
  s: 'FoGCHyxsAKupxEuvLEqAHpGIrpvyosDDtAxsFtvJvnwrGByJIE',
};
const DEAL_4 = {
  t: ['lBmJaA', 'CSkSCW', 'vwxDgq', 'cDYLWL', 'oxszF', 'kXIpR', 'teZGd', 'ZjUfn', 'aynsg', 'verQH'],
  s: 'dVKpfMhAOXMEFoqEyiTuImiQzwtuOhBUNHGrjbRPcYNVTlKPbJ',
};

const dealt = (layout = DEAL_1, opts = { suits: SpiderSuitCount.oneSuit, seed: 506964458 }) => {
  const g = new SpiderGameState({ now: NOW });
  g.newGameFromLayout(layout, opts);
  return g;
};

/**
 * A state from a board sketch, loaded through the app's save format.
 * Columns: 'down|up' card chars (bottom → top), e.g. 'ab|zyx'.
 */
function board({ cols, stock = '', foundations = [], suits = SpiderSuitCount.oneSuit, completed = 0 }) {
  const card = (ch, up) => {
    const id = CARD_CHARS.indexOf(ch);
    assert.ok(id >= 0, `bad card ${ch}`);
    return { suit: (id / 13) | 0, rank: id % 13, isFlipped: up };
  };
  const tableau = Array.from({ length: 10 }, (_, i) => {
    const [down, up] = (cols[i] ?? '').includes('|') ? cols[i].split('|') : ['', cols[i] ?? ''];
    return {
      type: PileType.tableau,
      cards: [...Array.from(down, (c) => card(c, false)), ...Array.from(up, (c) => card(c, true))],
      foundationSuit: null, tableauColumn: i, freeCellIndex: null,
      allowAnyOnEmpty: true, allowAnySuitStacking: true,
    };
  });
  const save = {
    stockPile: { type: PileType.stock, cards: Array.from(stock, (c) => card(c, false)),
      foundationSuit: null, tableauColumn: null, freeCellIndex: null },
    foundationPiles: Array.from({ length: 8 }, (_, i) => ({ type: PileType.foundation,
      cards: Array.from(foundations[i] ?? '', (c) => card(c, true)),
      foundationSuit: i, tableauColumn: null, freeCellIndex: null })),
    tableauPiles: tableau,
    score: 0, moves: 0, startTime: null, isGameWon: false,
    moveHistory: [], redoHistory: [], initialGameState: null,
    timedGameDurationSeconds: null, timedGameRemainingSeconds: null, isTimedGameExpired: false,
    elapsedSeconds: 0, dailyChallengeSeed: null, normalGameSeed: null,
    undoCountThisGame: 0, bonusUndosRemaining: 0, hintCountThisGame: 0, bonusHintsRemaining: 0,
    completedSequences: completed, suitCount: suits,
  };
  const g = new SpiderGameState({ now: NOW });
  assert.equal(g.loadGame(JSON.stringify(save), { mode: SpiderGameMode.normal }), true);
  return g;
};
const colStr = (g, c) => {
  const cards = g.tableauPiles[c].cards;
  const down = cards.filter((x) => !x.isFlipped);
  const up = cards.filter((x) => x.isFlipped);
  return `${chars(down)}|${chars(up)}`;
};

// ── Deal ─────────────────────────────────────────────────────────────────

describe('deal from layout', () => {
  test('leaves the state as the app deal does', () => {
    const g = dealt();
    assert.deepEqual(g.tableauPiles.map((p) => p.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
    for (const p of g.tableauPiles) {
      p.cards.forEach((c, i) => assert.equal(c.isFlipped, i === p.length - 1));
    }
    assert.equal(g.stockPile.length, 50);
    assert.ok(g.stockPile.cards.every((c) => !c.isFlipped));
    assert.equal(chars(g.stockPile.cards), DEAL_1.s);
    assert.deepEqual([g.score, g.moves, g.completedSequences, g.elapsedSeconds], [0, 0, 0, 0]);
    assert.equal(g.gameMode, SpiderGameMode.normal);
    assert.equal(g.normalGameSeed, 506964458);
    assert.equal(g.startTime, '2026-12-17T09:30:15.250');
    assert.equal(g.canRestart, true);
    assert.equal(g.canUndo, false);
    assert.equal(g.stockDealsRemaining, 5);
    assert.equal(g.saveKey, 'spider_game_save_normal');
  });

  test('daily and timed modes set their fields like the app', () => {
    const d = dealt(DEAL_2, { mode: SpiderGameMode.dailyChallenge, suits: SpiderSuitCount.twoSuits, seed: 20261217 });
    assert.equal(d.dailyChallengeSeed, 20261217);
    assert.equal(d.normalGameSeed, null);
    assert.equal(d.saveKey, 'spider_game_save_daily');
    d.isPastDailyChallenge = true;
    assert.equal(d.saveKey, 'spider_game_save_past_daily');
    const t = dealt(DEAL_4, { mode: SpiderGameMode.timed, suits: SpiderSuitCount.fourSuits, seed: 1024714, durationSeconds: 720 });
    assert.equal(t.timedGameDurationSeconds, 720);
    assert.equal(t.timedGameRemainingSeconds, 720);
    assert.equal(t.toJSON().initialGameState.timedGameDurationSeconds, 720);
    // newGame does not clear an earlier daily seed (the app's _resetGameState)
    d.newGameFromLayout(DEAL_2, { suits: SpiderSuitCount.twoSuits, seed: 7 });
    assert.equal(d.dailyChallengeSeed, 20261217);
  });

  test('refuses layouts the app could not deal', () => {
    const g = new SpiderGameState({ now: NOW });
    assert.throws(() => g.newGameFromLayout({ t: DEAL_1.t.slice(1), s: DEAL_1.s }, { suits: 0 }), /10 columns/);
    assert.throws(() => g.newGameFromLayout({ t: DEAL_1.t, s: DEAL_1.s.slice(1) }, { suits: 0 }), /stock/);
    assert.throws(() => g.newGameFromLayout(DEAL_1, { suits: SpiderSuitCount.twoSuits }), /deck/);
    assert.throws(() => g.newGameFromLayout(DEAL_2, { suits: SpiderSuitCount.oneSuit }), /deck/);
    assert.throws(() => g.newGameFromLayout({ t: DEAL_1.t, s: `${DEAL_1.s.slice(1)}*` }, { suits: 0 }), /bad card/);
    assert.equal(g.canRestart, false, 'nothing dealt on a refused layout');
  });

  test('dartIsoString matches DateTime.toIso8601String (local, ms)', () => {
    assert.equal(dartIsoString(new Date(2026, 0, 5, 3, 4, 5, 6)), '2026-01-05T03:04:05.006');
  });
});

// ── Moves and scoring ────────────────────────────────────────────────────

describe('moves', () => {
  test('only a same-suit run moves; any suit one rank higher, or an empty column, takes it', () => {
    const g = board({ cols: ['a|yx', 'b|M', '', 'c|yX'], suits: SpiderSuitCount.twoSuits });
    const run = g.tableauPiles[0].cards.slice(1); // Q♠ J♠
    assert.equal(g.canMoveCards(run, g.tableauPiles[1]), true, 'onto K♥ (other suit)');
    assert.equal(g.canMoveCards(run, g.tableauPiles[2]), true, 'onto an empty column');
    const mixed = g.tableauPiles[3].cards.slice(1); // Q♠ Q♦? not a run
    assert.equal(g.canMoveCards(mixed, g.tableauPiles[2]), false);
    assert.equal(g.canMoveCards(run, g.foundationPiles[0]), false, 'never onto a foundation');
  });

  test('a move that uncovers a card turns it and scores 5; one move each', () => {
    const g = board({ cols: ['ab|y', 'c|z'] });
    assert.equal(g.moveCard(g.tableauPiles[0], g.tableauPiles[1]), true);
    assert.equal(colStr(g, 0), 'a|b');
    assert.equal(colStr(g, 1), 'c|zy');
    assert.equal(g.score, 5);
    assert.equal(g.moves, 1);
    assert.equal(g.moveHistory[0].revealedCard, true);
    assert.equal(g.undo(), true);
    assert.equal(colStr(g, 0), 'ab|y');
    assert.equal(g.score, 0);
  });

  test('tap target: same suit first, then any suit, then an empty column (never a whole column)', () => {
    const g = board({ cols: ['a|x', 'M', 'y', '', 'b|w'], suits: SpiderSuitCount.twoSuits });
    // J♠ on col 0: Q♠ on col 2 beats K♥? no — Q is the only rank that fits; same suit wins
    assert.equal(Scene.tapTarget(g, 0, 1).dest, 2);
    // 10♠ on col 4: J♠ is on col 0 → col 0
    assert.equal(Scene.tapTarget(g, 4, 1).dest, 0);
    // K♥ alone on col 1: no K+1 exists; whole column → no empty-column move
    const t = Scene.tapTarget(g, 1, 0);
    assert.equal(t.dest, -1);
    assert.equal(t.failure.type, MoveFailureType.noValidDestination);
    assert.equal(t.failure.titleKey, 'moveFailureNoValidMove');
    assert.equal(t.failure.isInformational, true);
    // Q♠ on col 2: other-suit K♥ on col 1 before the empty col 3
    assert.equal(Scene.tapTarget(g, 2, 0).dest, 1);
    // face-down cards are not tappable
    assert.equal(Scene.tapTarget(g, 0, 0), null);
  });

  test('a tap on a card above a mixed run does nothing (no message)', () => {
    const g = board({ cols: ['yxL'], suits: SpiderSuitCount.twoSuits });
    const t = Scene.tapTarget(g, 0, 0);
    assert.equal(t.sequence, null);
    const r = Scene.tapCard(g, 0, 0);
    assert.deepEqual([r.steps.length, r.invalid], [0, false]);
  });

  test('a refused tap counts as an invalid move (stars)', () => {
    const g = board({ cols: ['M'], suits: SpiderSuitCount.twoSuits });
    const k = new Scene.SpiderSceneCounters();
    const r = Scene.tapCard(g, 0, 0, k);
    assert.equal(r.invalid, true);
    assert.equal(k.invalidMoveCountThisGame, 1);
    assert.equal(k.stars, 2);
  });

  test('drag: any face-up card lifts the cards above it; drops follow canMoveCards', () => {
    const g = board({ cols: ['a|zyx', 'b|q', 'c|M'], suits: SpiderSuitCount.twoSuits });
    const s = Scene.dragSequence(g, 0, 2); // Q♠ J♠
    assert.equal(chars(s.cards), 'yx');
    assert.equal(Scene.canDrop(g, s, 2), true, 'onto K♥');
    assert.equal(Scene.canDrop(g, s, 0), false, 'not its own column');
    assert.equal(Scene.canDrop(g, s, 1), false);
    assert.equal(Scene.dragSequence(g, 0, 0), null, 'face-down');
    const r = Scene.dropSequence(g, s, 2);
    assert.equal(r.steps[0].type, 'move');
    assert.equal(colStr(g, 2), 'c|Myx');
  });
});

// ── Stock ────────────────────────────────────────────────────────────────

describe('stock', () => {
  test('deals onto an empty column too (the app allows it), and undo puts the row back', () => {
    const g = board({ cols: ['a|z', 'b|y', 'c|x', 'd|w', 'e|v', 'f|u', 'g|t', 'h|s', 'i|r', ''],
      stock: 'nopqrstuvw' });
    assert.equal(g.canDealFromStock(), true);
    assert.equal(g.getStockDealFailureReason().type, MoveFailureType.stockDealEmptyColumns, 'kept, but unused by the app');
    const steps = Scene.tapStock(g);
    assert.equal(steps.length, 1);
    assert.equal(steps[0].type, 'deal');
    assert.equal(chars(steps[0].cards), 'wvutsrqpon', 'top of stock to column 0 first');
    assert.equal(colStr(g, 9), '|n');
    assert.equal(g.stockPile.length, 0);
    assert.equal(g.moves, 1);
    assert.equal(g.moveHistory[0].type, SpiderMoveType.deal);
    // undo: last card of each column back, right to left, face down; order restored
    assert.ok(Scene.undoMove(g));
    assert.equal(chars(g.stockPile.cards), 'nopqrstuvw');
    assert.ok(g.stockPile.cards.every((c) => !c.isFlipped));
    assert.equal(colStr(g, 9), '|');
    assert.equal(g.moves, 0);
    assert.ok(Scene.redoMove(g));
    assert.equal(colStr(g, 9), '|n');
    assert.equal(Scene.tapStock(g).length, 0, 'empty stock: nothing');
  });

  test('a stock tap first sends home a finished run lying on the board', () => {
    const g = board({ cols: [`a|${SPADES_K_TO_A}`], stock: 'qqqqqqqqqq' });
    const steps = Scene.tapStock(g);
    assert.deepEqual(steps.map((s) => s.type), ['run', 'deal']);
    assert.equal(steps[0].foundation, 0);
    assert.equal(chars(steps[0].revealed ? [steps[0].revealed] : []), 'a');
  });
});

// ── Finished runs ────────────────────────────────────────────────────────

describe('finished K→A runs', () => {
  test('completing a run sweeps it home (+100, +5 for the card it uncovers), as its own history entry', () => {
    const g = board({ cols: [`b|${SPADES_K_TO_A.slice(0, 12)}`, 'c|n'] }); // K..2 on col 0, A on col 1
    const r = Scene.tapCard(g, 1, 1);
    assert.deepEqual(r.steps.map((s) => s.type), ['move', 'run']);
    const run = r.steps[1];
    assert.equal(chars(run.cards), SPADES_K_TO_A);
    assert.equal(run.from, 0);
    assert.equal(run.foundation, 0);
    assert.equal(CARD_CHARS[run.revealed.id], 'b');
    assert.equal(g.completedSequences, 1);
    assert.equal(g.score, 5 + 100 + 5); // the ace's move uncovers 'c', the run uncovers 'b'
    assert.equal(g.moves, 1, 'a run going home is not a move');
    assert.deepEqual(g.moveHistory.map((m) => m.type), [SpiderMoveType.move, SpiderMoveType.sequence]);
  });

  test('undo of a finished run puts it back on its column (unswept); a second undo takes the move back', () => {
    const g = board({ cols: [`b|${SPADES_K_TO_A.slice(0, 12)}`, 'c|n'] });
    Scene.tapCard(g, 1, 1);
    const undone = Scene.undoMove(g);
    assert.equal(undone.type, SpiderMoveType.sequence);
    assert.equal(colStr(g, 0), `b|${SPADES_K_TO_A}`, 'the run is back, the card under it face down again');
    assert.equal(g.foundationPiles[0].length, 0);
    assert.equal(g.completedSequences, 0);
    assert.equal(g.score, 5);
    assert.equal(g.hasCompletedSequence(g.tableauPiles[0]).length, 13, 'not re-swept after an undo');
    Scene.undoMove(g);
    assert.equal(colStr(g, 1), 'c|n');
    assert.equal(g.score, 0);
    // redo twice restores the swept board
    Scene.redoMove(g);
    Scene.redoMove(g);
    assert.equal(g.completedSequences, 1);
    assert.equal(colStr(g, 0), '|b');
  });

  test('the eighth run wins (+1000); the won board takes no more scene actions', () => {
    const f = HEARTS_K_TO_A;
    const g = board({ cols: [HEARTS_K_TO_A.slice(0, 12), 'A'], foundations: [f, f, f, f, f, f, f],
      completed: 7, suits: SpiderSuitCount.twoSuits });
    // (the board sketch has 7 hearts runs home; only the rules matter here)
    const r = Scene.tapCard(g, 1, 0);
    assert.equal(r.steps[1].won, true);
    assert.equal(g.isGameWon, true);
    assert.equal(g.score, 100 + 1000);
    assert.equal(Scene.undoMove(g), null, 'undo refused on a won board');
    assert.equal(Scene.redoMove(g), null);
    assert.equal(Scene.tapCard(g, 0, 0).steps.length, 0);
    assert.equal(Scene.sceneSave(g).value, null, 'a won board clears its save');
    // the model itself still undoes (the scene never asks): redo of the 8th
    // run then adds the win bonus a second time — the app's behaviour.
    assert.equal(g.undo(), true);
    assert.equal(g.isGameWon, false);
    assert.equal(g.redo(), true);
    assert.equal(g.score, 2 * (100 + 1000) - 100);
  });
});

// ── Undo/redo/restart ────────────────────────────────────────────────────

describe('history', () => {
  test('undo counts for the stars; redo is cleared by a new move', () => {
    const g = board({ cols: ['a|y', 'b|z', 'c|x'] });
    const k = new Scene.SpiderSceneCounters();
    Scene.tapCard(g, 0, 1, k);
    assert.ok(Scene.undoMove(g, k));
    assert.deepEqual([k.undoCountThisGame, k.undoUsedThisGame, k.stars], [1, true, 2]);
    assert.equal(g.canRedo, true);
    Scene.tapCard(g, 2, 1, k);
    assert.equal(g.canRedo, false);
  });

  test('restart restores the deal snapshot and keeps the deal seed', () => {
    const g = dealt();
    const before = JSON.stringify(g.toJSON().tableauPiles);
    Scene.playSolutionLine(g, LINE_1.slice(0, 20));
    assert.ok(g.moves > 0);
    assert.equal(Scene.needsRestartBeforeReplay(g), true);
    assert.equal(g.restartGame(), true);
    assert.equal(JSON.stringify(g.toJSON().tableauPiles), before);
    assert.deepEqual([g.score, g.moves, g.moveHistory.length, g.canRedo], [0, 0, 0, false]);
    assert.equal(g.normalGameSeed, 506964458);
    assert.equal(Scene.needsRestartBeforeReplay(g), false);
  });

  test('setAnimating blocks every change, as in the app', () => {
    const g = board({ cols: ['a|y', 'b|z'] });
    g.setAnimating(true);
    assert.equal(g.moveCard(g.tableauPiles[0], g.tableauPiles[1]), false);
    assert.equal(g.canUndo, false);
    g.setAnimating(false);
    assert.equal(g.moveCard(g.tableauPiles[0], g.tableauPiles[1]), true);
  });
});

// ── Hints ────────────────────────────────────────────────────────────────

describe('hints', () => {
  test('a run that completes a K→A comes first', () => {
    const g = board({ cols: [`b|${SPADES_K_TO_A.slice(0, 12)}`, 'c|n', 'd|o'] });
    const h = g.getHint();
    assert.equal(h.sourcePile, g.tableauPiles[1]);
    assert.equal(h.destinationPile, g.tableauPiles[0]);
    assert.equal(Scene.hintExplanation(h).key, 'hintBuildSameSuit');
    // the pulse covers the run and the card it lands on
    assert.equal(chars(Scene.hintHighlightCards(h)), 'no');
  });

  test('with nothing to move the hint is the stock; asking again before a move is free', () => {
    const g = board({ cols: ['z', 'w', 'r'], stock: 'nnnnnnnnnn' });
    const k = new Scene.SpiderSceneCounters();
    const h = Scene.requestHint(g, k);
    assert.equal(h.isStockFlip, true);
    assert.equal(h.sourcePile, g.stockPile);
    assert.deepEqual(Scene.hintExplanation(h), { key: 'hintDealFromStock', icon: 'layers' });
    Scene.requestHint(g, k);
    assert.deepEqual([k.hintCountThisGame, k.hintUsedThisGame, k.lastHintAtMoveCount], [1, true, 0]);
    assert.equal(Scene.idleHint(g).isStockFlip, true);
    assert.equal(k.hintCountThisGame, 1, 'the idle hint costs nothing');
  });

  test('no move and no stock: no hint', () => {
    // K K J J 9 9 7 7 5 5: no card is one below another, no empty column
    const g = board({ cols: ['z', 'z', 'x', 'x', 'v', 'v', 't', 't', 'r', 'r'] });
    assert.equal(g.getHint(), null);
  });
});

// ── Auto-complete ────────────────────────────────────────────────────────

describe('auto-complete', () => {
  const endgame = () => board({ cols: ['zyxwvu', 'tsrq', 'pon', 'MLKJIHG', 'FEDCBA'],
    foundations: ['', '', '', '', '', ''], completed: 6, suits: SpiderSuitCount.twoSuits,
  });

  test('starts when the stock is empty and every column is one face-up same-suit run', () => {
    const g = endgame();
    assert.equal(g.canAutoComplete(), true);
    assert.equal(Scene.shouldStartAutoComplete(g, false), true);
    assert.equal(Scene.shouldStartAutoComplete(g, true), false);
    const g2 = board({ cols: ['a|z'] });
    assert.equal(g2.canAutoComplete(), false, 'a face-down card');
  });

  test('the animated steps and the instant skip both finish the game', () => {
    const a = endgame();
    let n = 0;
    const all = [];
    for (;;) {
      const r = Scene.autoCompleteStep(a, n);
      n = r.count;
      all.push(...r.steps);
      if (r.done) break;
    }
    assert.equal(a.isGameWon, true);
    assert.deepEqual(all.map((s) => s.type), ['move', 'move', 'run', 'move', 'run']);
    const b = endgame();
    const steps = Scene.instantAutoComplete(b);
    assert.equal(b.isGameWon, true);
    assert.equal(b.score, a.score);
    assert.equal(steps.filter((s) => s.type === 'run').length, 2);
  });
});

// ── Save / load ──────────────────────────────────────────────────────────

describe('save and load', () => {
  test('the save round-trips byte for byte, history included', () => {
    const g = dealt();
    Scene.playSolutionLine(g, LINE_1.slice(0, 40));
    Scene.undoMove(g);
    const saved = JSON.stringify(g);
    const h = new SpiderGameState({ now: NOW });
    assert.equal(h.loadGame(saved, { mode: SpiderGameMode.normal }), true);
    assert.equal(JSON.stringify(h), saved);
    // the loaded history still undoes and redoes
    assert.ok(Scene.redoMove(h));
    assert.ok(Scene.undoMove(h));
    assert.equal(JSON.stringify(h.tableauPiles), JSON.stringify(g.tableauPiles));
  });

  test('keys in the app\'s order', () => {
    assert.deepEqual(Object.keys(dealt().toJSON()), ['stockPile', 'foundationPiles', 'tableauPiles',
      'score', 'moves', 'startTime', 'isGameWon', 'moveHistory', 'redoHistory', 'initialGameState',
      'timedGameDurationSeconds', 'timedGameRemainingSeconds', 'isTimedGameExpired', 'elapsedSeconds',
      'dailyChallengeSeed', 'normalGameSeed', 'undoCountThisGame', 'bonusUndosRemaining',
      'hintCountThisGame', 'bonusHintsRemaining', 'completedSequences', 'suitCount']);
  });

  test('older saves (no redoHistory) load; a bad save is refused', () => {
    const g = dealt();
    const j = g.toJSON();
    delete j.redoHistory;
    const h = new SpiderGameState({ now: NOW });
    assert.equal(h.loadGame(JSON.stringify(j), { mode: SpiderGameMode.normal }), true);
    assert.equal(h.loadGame(null, { mode: SpiderGameMode.timed }), false);
    assert.equal(h.gameMode, SpiderGameMode.timed, 'the mode is set first, as in the app');
    assert.equal(new SpiderGameState().loadGame('{"score":1}', { mode: 0 }), false);
    assert.equal(new SpiderGameState().loadGame('not json', { mode: 0 }), false);
  });

  test('save helpers', () => {
    const d = dealt(DEAL_2, { mode: SpiderGameMode.dailyChallenge, suits: 1, seed: 20261217 });
    const s = JSON.stringify(d);
    assert.equal(SpiderGameState.savedGameStatus(SpiderGameMode.dailyChallenge, s, 20261217), 'ok');
    assert.equal(SpiderGameState.savedGameStatus(SpiderGameMode.dailyChallenge, s, 20261218), 'stale');
    assert.equal(SpiderGameState.savedGameStatus(SpiderGameMode.normal, null), 'none');
    const t = dealt(DEAL_4, { mode: SpiderGameMode.timed, suits: 2, seed: 1, durationSeconds: 420 });
    assert.equal(SpiderGameState.savedTimedDurationSeconds(JSON.stringify(t), 2), 420);
    assert.equal(SpiderGameState.savedTimedDurationSeconds(JSON.stringify(t), 1), null);
    assert.equal(SpiderGameState.savedGameElapsedSeconds(JSON.stringify(t)), 0);
  });

  test('scene save stores the counters in the model first', () => {
    const g = dealt();
    const k = new Scene.SpiderSceneCounters();
    k.hintCountThisGame = 2;
    k.undoCountThisGame = 3;
    const { key, value } = Scene.sceneSave(g, k);
    assert.equal(key, 'spider_game_save_normal');
    const j = JSON.parse(value);
    assert.deepEqual([j.hintCountThisGame, j.undoCountThisGame], [2, 3]);
    const k2 = new Scene.SpiderSceneCounters();
    const h = new SpiderGameState();
    h.loadGame(value, { mode: 0 });
    k2.loadFromModel(h);
    assert.deepEqual([k2.undoUsedThisGame, k2.hintUsedThisGame], [true, true]);
  });
});

// ── Show Me How ──────────────────────────────────────────────────────────

describe('Show Me How', () => {
  test('the app\'s line replays to the win with the Dart model\'s score and moves', () => {
    const g = dealt();
    const r = Scene.playSolutionLine(g, LINE_1);
    // spider_replay.dart on the real model: C0 END won1 ok1 applied101/101 score2020 moves101
    assert.deepEqual(r, { applied: 101, ok: true, won: true });
    assert.deepEqual([g.score, g.moves, g.completedSequences], [2020, 101, 8]);
  });

  test('plan: a move then its destination\'s sweep; a deal then every column\'s (no sweep before)', () => {
    assert.deepEqual(Scene.solutionMovePlan(Scene.solutionMoveFromArray([4, 3, 1])),
      [{ op: 'move', from: 4, to: 3, count: 1 }, { op: 'sweep', col: 3 }]);
    assert.deepEqual(Scene.solutionMovePlan(Scene.solutionMoveFromArray([-1, -1, -1])),
      [{ op: 'deal' }, { op: 'sweepAll' }]);
  });

  test('a move that does not fit stops the replay', () => {
    const g = dealt();
    assert.deepEqual(Scene.performSolutionMove(g, Scene.solutionMoveFromArray([0, 1, 3])), { ok: false, steps: [] });
  });

  test('when it is offered', () => {
    const base = { isDailyChallenge: false, isTimedGame: false, dealSeed: 5, suitCount: 0 };
    assert.equal(Scene.showMeHowOffered(base), true);
    assert.equal(Scene.showMeHowOffered({ ...base, isTimedGame: true }), false);
    assert.equal(Scene.showMeHowOffered({ ...base, dealSeed: null }), false);
    assert.equal(Scene.showMeHowOffered({ ...base, suitCount: 2 }), false);
    assert.equal(Scene.showMeHowOffered({ ...base, suitCount: 2, inFourSuitPool: true }), true);
    assert.equal(Scene.dailyShowMeHowOffered({ isDailyChallenge: true, dailyChallengeSeed: 20261217, suitCount: 1 }), true);
  });
});

// ── Recorded traces (from the differential driver) ───────────────────────

// Segments of spider_dart.out (the REAL Dart model driven by
// _design/parity-solitaire/bin/spider_drive.dart), replayed through the port:
// after each action the FNV-1a hash of the save JSON (startTime masked) must
// equal the Dart model's. Actions: [kind, a, b, c, hash].

function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
const maskedHash = (g) => fnv(JSON.stringify(g).replace(/"startTime":"[^"]*"/g, '"startTime":"T"'));

/** The driver's "legacy" save: no redoHistory, the last run folded into its move. */
function legacySave(json) {
  const m = JSON.parse(json);
  delete m.redoHistory;
  const mh = m.moveHistory;
  for (let i = mh.length - 1; i > 0; i--) {
    const s = mh[i];
    const p = mh[i - 1];
    if (s.type === 2 && p.type === 0 && p.toPileType === 3 && p.toPileIndex === s.fromPileIndex) {
      p.csFoundationType = 2;
      p.csFoundationIndex = s.toPileIndex;
      p.csRevealedCard = s.revealedCard;
      mh.splice(i, 1);
      break;
    }
  }
  return JSON.stringify(m);
}

// BEGIN TRACES (generated by spider_fixtures.mjs from spider_dart.out; do not edit by hand)
const TRACES = [
  {
    name: "random play: game 75 (1-suit, R), 60 actions",
    layout: {"t":["uprutv","wqwtnr","ypsqwy","pxorrw","zxsvt","zrtwn","uqzyy","zwpwq","qssts","vuytn"],"s":"txwpoxzvnqsqoyzouyvutuzonrsvopxnzoxrouvsxnqppxvnyr"},
    opts: {"mode":0,"suits":0,"seed":425576149,"durationSeconds":720},
    start: "87a261c5",
    line: null,
    actions: [
      ["tap",3,5,0,"87a261c5"], ["drop",8,4,4,"c5b6f3d0"], ["follow",0,0,0,"29755364"], ["tap",1,4,0,"29755364"],
      ["none",0,0,0,"29755364"], ["none",0,0,0,"29755364"], ["stock",0,0,0,"f9a8a75c"], ["tap",5,5,0,"39ea4427"],
      ["stock",0,0,0,"e01807c3"], ["drop",8,5,6,"d6a4259a"], ["undo",0,0,0,"31bc2170"], ["tap",6,4,0,"31bc2170"],
      ["hint",0,0,0,"31bc2170"], ["tap",3,5,0,"31bc2170"], ["stock",0,0,0,"915d02d4"], ["undo",0,0,0,"3b02635c"],
      ["follow",0,0,0,"d6a4259a"], ["undo",0,0,0,"31bc2170"], ["drop",2,7,1,"a3f64dd0"], ["none",0,0,0,"a3f64dd0"],
      ["legacy",0,0,0,"76b7f3d2"], ["tap",8,4,0,"76b7f3d2"], ["none",0,0,0,"76b7f3d2"], ["undo",0,0,0,"ee5144b4"],
      ["hint",0,0,0,"ee5144b4"], ["follow",0,0,0,"eb80b8f8"], ["redo",0,0,0,"eb80b8f8"], ["drop",3,7,7,"eb80b8f8"],
      ["drop",4,8,0,"c1eb66dc"], ["drop",6,7,3,"fad12b20"], ["tap",0,7,0,"fad12b20"], ["tap",9,4,0,"fad12b20"],
      ["redo",0,0,0,"fad12b20"], ["stock",0,0,0,"9f4d99d2"], ["follow",0,0,0,"67b59c56"], ["drop",8,5,1,"faec4e0d"],
      ["drop",5,6,6,"93ba741c"], ["none",0,0,0,"93ba741c"], ["follow",0,0,0,"5a160e0f"], ["stock",0,0,0,"a6d9b037"],
      ["redo",0,0,0,"a6d9b037"], ["redo",0,0,0,"a6d9b037"], ["tap",4,4,0,"a6d9b037"], ["none",0,0,0,"a6d9b037"],
      ["follow",0,0,0,"dd5210e2"], ["drop",9,6,2,"4b9bd582"], ["undo",0,0,0,"45f2a9e2"], ["drop",9,6,6,"b3049756"],
      ["follow",0,0,0,"dc8296ee"], ["none",0,0,0,"dc8296ee"], ["none",0,0,0,"dc8296ee"], ["stock",0,0,0,"f997b841"],
      ["undo",0,0,0,"3dc0e545"], ["none",0,0,0,"3dc0e545"], ["save",0,0,0,"ae5b1bf3"], ["tap",1,8,0,"ae5b1bf3"],
      ["drop",0,11,4,"6f667388"], ["undo",0,0,0,"ab690eac"], ["undo",0,0,0,"9f778db6"], ["tick",3,0,0,"b6e4d135"],
    ],
  },
  {
    name: "hint-led play: game 31 (2-suit, H), 60 actions",
    layout: {"t":["tGzoKq","JnBAAv","ICAnHE","AxyCIM","pxEpI","uuFLo","vsFDD","Ewpyw","HrGGJ","KFDJz"],"s":"ErrLqDqwyLHsuCGstztBFoMnKuJwBovyLMHMCIspKBtvxrqxnz"},
    opts: {"mode":0,"suits":1,"seed":158570319,"durationSeconds":720},
    start: "bde8a857",
    line: null,
    actions: [
      ["drop",1,5,7,"24d7cacb"], ["tap",3,5,0,"24d7cacb"], ["follow",0,0,0,"0bf2b759"], ["follow",0,0,0,"37772f38"],
      ["follow",0,0,0,"00a3a9bc"], ["follow",0,0,0,"b0f6af45"], ["follow",0,0,0,"5a072328"], ["follow",0,0,0,"64994e5f"],
      ["tick",3,0,0,"58d798f0"], ["follow",0,0,0,"ec6ecb80"], ["follow",0,0,0,"7d380d39"], ["legacy",0,0,0,"7d380d39"],
      ["follow",0,0,0,"3ab19fc9"], ["follow",0,0,0,"d7db492a"], ["hint",0,0,0,"d7db492a"], ["tap",0,8,0,"d7db492a"],
      ["follow",0,0,0,"74b5cc43"], ["tap",3,5,0,"74b5cc43"], ["tap",6,2,0,"74b5cc43"], ["follow",0,0,0,"26489293"],
      ["drop",4,0,6,"a4b92317"], ["none",0,0,0,"a4b92317"], ["drop",7,3,9,"aee6b8b0"], ["follow",0,0,0,"63fbeda9"],
      ["follow",0,0,0,"ea23ca03"], ["follow",0,0,0,"7495a028"], ["save",0,0,0,"7b97323f"], ["follow",0,0,0,"6c25fc53"],
      ["follow",0,0,0,"40f34b50"], ["redo",0,0,0,"40f34b50"], ["follow",0,0,0,"373f95cc"], ["undo",0,0,0,"fa848105"],
      ["follow",0,0,0,"373f95cc"], ["none",0,0,0,"373f95cc"], ["redo",0,0,0,"373f95cc"], ["drop",3,2,0,"a314e6c3"],
      ["tick",4,0,0,"8f6bfa67"], ["follow",0,0,0,"c0d8778b"], ["undo",0,0,0,"7cdcda74"], ["legacy",0,0,0,"56114309"],
      ["follow",0,0,0,"aa0f79dd"], ["follow",0,0,0,"f22987d6"], ["follow",0,0,0,"1beece3b"], ["follow",0,0,0,"8354a237"],
      ["tap",8,3,0,"ba508e02"], ["follow",0,0,0,"097184d5"], ["follow",0,0,0,"cb626388"], ["redo",0,0,0,"cb626388"],
      ["follow",0,0,0,"9d3cf517"], ["tap",4,3,0,"9d3cf517"], ["save",0,0,0,"9d3cf517"], ["drop",2,5,9,"d9ce6631"],
      ["none",0,0,0,"d9ce6631"], ["drop",9,15,2,"fa79a4de"], ["follow",0,0,0,"575f0417"], ["follow",0,0,0,"20146067"],
      ["follow",0,0,0,"5be07477"], ["drop",8,3,4,"644e6a3c"], ["redo",0,0,0,"644e6a3c"], ["undo",0,0,0,"5db2d45c"],
    ],
  },
  {
    name: "line-led play to the win: game 27 (1-suit, L), 150 actions, won",
    layout: {"t":["xtzovn","yqrwzu","rzrwvn","vorqsx","pnznr","tuost","uwuyy","yqnnt","yzxzz","pvows"],"s":"tynsxxvrqrqosswrpxtpquotqnuupywyvzxwspqosppwvtoxvu"},
    opts: {"mode":2,"suits":0,"seed":894241375,"durationSeconds":720},
    start: "e97d5e85",
    line: [
      [6,8,1], [4,9,1], [9,7,2], [9,3,1], [0,9,1], [0,3,1], [2,0,1], [1,2,1], [5,2,1], [5,2,1], [4,5,1], [6,4,1], [6,3,1], [2,6,4], [3,8,4], [7,8,3],
      [-1,-1,-1], [3,7,1], [3,4,1], [1,6,1], [6,2,2], [0,2,1], [0,8,2], [4,2,2], [8,3,3], [3,8,4], [3,9,1], [2,4,6], [5,2,1], [-1,-1,-1], [0,2,1], [5,8,1],
      [4,8,1], [7,8,1], [2,1,2], [-1,-1,-1], [1,9,1], [4,7,1], [6,8,1], [7,9,2], [7,5,2], [7,1,1], [7,5,1], [-1,-1,-1], [9,4,1], [8,0,1], [7,8,1], [0,7,2],
      [2,0,1], [2,0,3], [2,8,1], [9,8,4], [5,8,1], [6,1,1], [3,4,1], [1,3,2], [-1,-1,-1], [7,0,4], [4,8,1], [0,6,5], [6,9,6], [9,0,7], [7,6,1], [3,9,1],
      [3,9,3], [2,9,1], [2,7,1], [1,9,1], [1,2,4], [5,6,1], [9,6,7], [8,7,2], [2,3,5], [1,2,1], [1,7,1], [5,9,4], [5,4,2], [0,5,1], [3,5,6], [4,3,1],
      [3,4,2], [4,6,3], [5,3,8], [3,7,9], [6,0,5], [1,0,1], [1,0,1], [8,1,2], [1,2,3], [9,5,6], [9,1,2], [9,2,1], [9,0,1], [1,0,2], [6,2,1], [5,2,7],
      [8,1,1], [8,1,1], [0,1,11],
    ],
    actions: [
      ["line",0,0,0,"1bf91939"], ["line",0,0,0,"cd3f0033"], ["line",0,0,0,"b9883e79"], ["uredo",0,0,0,"b9883e79"],
      ["line",0,0,0,"198e42ec"], ["line",0,0,0,"9f147431"], ["line",0,0,0,"7fad5109"], ["line",0,0,0,"87d4a37e"],
      ["line",0,0,0,"8b395aa6"], ["line",0,0,0,"63c641a7"], ["line",0,0,0,"74a6e6a3"], ["line",0,0,0,"5148aabc"],
      ["line",0,0,0,"5b4a551b"], ["line",0,0,0,"18249130"], ["uredo",0,0,0,"18249130"], ["line",0,0,0,"ba6ba9a2"],
      ["line",0,0,0,"47015b08"], ["line",0,0,0,"dae8527d"], ["line",0,0,0,"88991809"], ["uredo",0,0,0,"88991809"],
      ["line",0,0,0,"6c552f77"], ["line",0,0,0,"70518a2e"], ["line",0,0,0,"0acf886e"], ["line",0,0,0,"cd52f801"],
      ["line",0,0,0,"140e8db1"], ["line",0,0,0,"fac0426e"], ["line",0,0,0,"415def8e"], ["line",0,0,0,"20167c7c"],
      ["line",0,0,0,"6dc06fae"], ["line",0,0,0,"5c8c032e"], ["line",0,0,0,"29803c79"], ["line",0,0,0,"437fae1e"],
      ["line",0,0,0,"61f47888"], ["line",0,0,0,"481a757e"], ["line",0,0,0,"616332d8"], ["line",0,0,0,"30bc779e"],
      ["line",0,0,0,"ca300797"], ["line",0,0,0,"37fd1904"], ["line",0,0,0,"fa7c788b"], ["hint",0,0,0,"fa7c788b"],
      ["line",0,0,0,"132e8190"], ["line",0,0,0,"691a8df3"], ["line",0,0,0,"efbf96f0"], ["line",0,0,0,"3e38e0d2"],
      ["redo",0,0,0,"3e38e0d2"], ["line",0,0,0,"8e2d6f2d"], ["line",0,0,0,"7623e196"], ["line",0,0,0,"bb5e8a2d"],
      ["line",0,0,0,"f5dc85fc"], ["line",0,0,0,"a1a766d1"], ["line",0,0,0,"f5b10b74"], ["line",0,0,0,"93a714ff"],
      ["line",0,0,0,"7a89306f"], ["line",0,0,0,"8bffbdf1"], ["line",0,0,0,"59abeba6"], ["line",0,0,0,"2a923de1"],
      ["line",0,0,0,"4bff97a7"], ["redo",0,0,0,"4bff97a7"], ["uredo",0,0,0,"4bff97a7"], ["uredo",0,0,0,"4bff97a7"],
      ["line",0,0,0,"6e7c80ed"], ["line",0,0,0,"1d9b8820"], ["line",0,0,0,"4fa8c073"], ["line",0,0,0,"2ce75475"],
      ["line",0,0,0,"ecf0c430"], ["line",0,0,0,"ca8d6f9b"], ["line",0,0,0,"f2d244ab"], ["uredo",0,0,0,"f2d244ab"],
      ["line",0,0,0,"7d50cbec"], ["line",0,0,0,"2b35aa46"], ["line",0,0,0,"d6eb8588"], ["line",0,0,0,"9291307a"],
      ["line",0,0,0,"86755a80"], ["line",0,0,0,"6961fd29"], ["uredo",0,0,0,"6961fd29"], ["line",0,0,0,"64d205f0"],
      ["line",0,0,0,"e153d484"], ["none",0,0,0,"e153d484"], ["uredo",0,0,0,"e153d484"], ["line",0,0,0,"db73b62c"],
      ["line",0,0,0,"5b8b7231"], ["line",0,0,0,"02ed87dd"], ["none",0,0,0,"02ed87dd"], ["line",0,0,0,"28cea191"],
      ["uredo",0,0,0,"28cea191"], ["line",0,0,0,"bb86aac3"], ["line",0,0,0,"28ecb2a9"], ["line",0,0,0,"0dc546c5"],
      ["line",0,0,0,"f06b8a9a"], ["line",0,0,0,"b2984edf"], ["line",0,0,0,"43c3434b"], ["uredo",0,0,0,"43c3434b"],
      ["line",0,0,0,"8887fabb"], ["line",0,0,0,"9eb105ac"], ["line",0,0,0,"f19c9154"], ["line",0,0,0,"5f2c0366"],
      ["line",0,0,0,"e4127387"], ["line",0,0,0,"15760263"], ["line",0,0,0,"74d6a423"], ["uredo",0,0,0,"74d6a423"],
      ["line",0,0,0,"01650f57"], ["line",0,0,0,"d15d36e7"], ["uredo",0,0,0,"d15d36e7"], ["uredo",0,0,0,"d15d36e7"],
      ["line",0,0,0,"110561a6"], ["line",0,0,0,"7271543a"], ["line",0,0,0,"fcef8df9"], ["line",0,0,0,"7dba61b8"],
      ["line",0,0,0,"e62038ca"], ["line",0,0,0,"8e2a5620"], ["line",0,0,0,"a493c339"], ["line",0,0,0,"cd0c8368"],
      ["line",0,0,0,"60ad9b95"], ["line",0,0,0,"0441e4e5"], ["uredo",0,0,0,"0441e4e5"], ["redo",0,0,0,"0441e4e5"],
      ["tick",1,0,0,"d3ce37f8"], ["line",0,0,0,"7c5eb7cf"], ["line",0,0,0,"b72e34be"], ["line",0,0,0,"e2308e1e"],
      ["redo",0,0,0,"e2308e1e"], ["wundo",0,0,0,"eca923a0"], ["follow",0,0,0,"194b294c"], ["wundo",0,0,0,"b6d28bfc"],
      ["follow",0,0,0,"c4c768d9"], ["undo",0,0,0,"c4c768d9"], ["stock",0,0,0,"c4c768d9"], ["stock",0,0,0,"c4c768d9"],
      ["store",0,0,0,"c4c768d9"], ["wundo",0,0,0,"3a07bdb3"], ["redo",0,0,0,"d2b7b086"], ["wundo",0,0,0,"a8bf7444"],
      ["uredo",0,0,0,"a8bf7444"], ["autoanim",0,0,0,"c4c768d9"], ["stock",0,0,0,"c4c768d9"], ["undo",0,0,0,"c4c768d9"],
      ["none",0,0,0,"c4c768d9"], ["wundo",1,0,0,"d2b7b086"], ["redo",0,0,0,"d2b7b086"], ["none",0,0,0,"d2b7b086"],
      ["wundo",1,0,0,"80aa642b"], ["none",0,0,0,"80aa642b"], ["none",0,0,0,"80aa642b"], ["redo",0,0,0,"80aa642b"],
      ["hint",0,0,0,"80aa642b"], ["legacy",0,0,0,"ade3b65a"], ["redo",0,0,0,"ade3b65a"], ["tap",null,null,0,"ade3b65a"],
      ["hint",0,0,0,"ade3b65a"], ["none",0,0,0,"ade3b65a"],
    ],
  },
  {
    name: "line-led play, 4 suits: game 77 (4-suit, L), 80 actions",
    layout: {"t":["UiJbyu","SDAOfm","InWYdo","ICAzWt","BHyVb","irwTa","KXdVv","cTClL","gGDqg","jFqGp"],"s":"cXSPmneRwaKsUJfMHBRZMElhrOxFtpQekLjoNxzNZQuEhYvsPk"},
    opts: {"mode":0,"suits":2,"seed":1018681,"durationSeconds":720},
    start: "81a83f87",
    line: [
      [0,6,1], [3,6,1], [4,9,1], [4,3,1], [4,1,1], [5,2,1], [4,3,1], [5,3,1], [6,5,3], [-1,-1,-1], [5,3,1], [0,4,1], [5,4,4], [5,2,1], [0,9,1], [0,1,1],
      [5,0,1], [8,6,1], [8,3,1], [8,2,1], [2,4,3], [4,5,7], [4,9,1], [5,9,7], [8,5,1], [7,0,1], [8,0,1], [2,1,1], [-1,-1,-1], [9,8,1], [9,2,7], [9,6,1],
      [9,1,1], [7,1,1], [7,9,1], [5,6,1], [3,4,1], [2,9,8], [0,2,1], [9,1,7], [6,9,1], [6,7,1], [1,0,3], [-1,-1,-1], [1,6,1], [0,1,4], [2,0,1], [2,4,1],
      [2,1,1], [1,3,9], [2,8,1], [2,9,1], [1,9,1], [3,1,10], [2,9,1], [2,1,1], [2,9,1], [0,2,2], [6,0,1], [2,6,2], [5,6,1], [5,6,1], [0,9,2], [3,0,2],
      [9,3,2],
    ],
    actions: [
      ["uredo",0,0,0,"81a83f87"], ["line",0,0,0,"9a387218"], ["line",0,0,0,"7d3dc794"], ["line",0,0,0,"4875b5e6"],
      ["uredo",0,0,0,"4875b5e6"], ["line",0,0,0,"e5dba901"], ["line",0,0,0,"1a418828"], ["line",0,0,0,"490c40b9"],
      ["line",0,0,0,"d61bafb1"], ["line",0,0,0,"26bd6a2b"], ["line",0,0,0,"7b29292b"], ["line",0,0,0,"6f785f51"],
      ["uredo",0,0,0,"6f785f51"], ["line",0,0,0,"b49af6d2"], ["line",0,0,0,"7fa03e04"], ["line",0,0,0,"c8af7572"],
      ["line",0,0,0,"f089779a"], ["line",0,0,0,"a91424a9"], ["line",0,0,0,"5dbf85ba"], ["line",0,0,0,"32a1a3d9"],
      ["line",0,0,0,"cfff1066"], ["uredo",0,0,0,"cfff1066"], ["line",0,0,0,"c9c8960f"], ["line",0,0,0,"172f7066"],
      ["line",0,0,0,"51915361"], ["line",0,0,0,"1edce628"], ["line",0,0,0,"413d0e80"], ["hint",0,0,0,"413d0e80"],
      ["line",0,0,0,"dd25a2cc"], ["uredo",0,0,0,"dd25a2cc"], ["line",0,0,0,"ca5ce8fc"], ["line",0,0,0,"4c4e4090"],
      ["line",0,0,0,"5a995dc3"], ["line",0,0,0,"7b2da930"], ["line",0,0,0,"bfc2d9ef"], ["line",0,0,0,"9420f411"],
      ["line",0,0,0,"037ed953"], ["line",0,0,0,"90330ef4"], ["line",0,0,0,"a520f80d"], ["line",0,0,0,"07c2a781"],
      ["line",0,0,0,"05480209"], ["line",0,0,0,"8397b998"], ["line",0,0,0,"e42b7db4"], ["line",0,0,0,"767f3d50"],
      ["none",0,0,0,"767f3d50"], ["line",0,0,0,"99756a2b"], ["line",0,0,0,"036e2454"], ["line",0,0,0,"b1818e83"],
      ["line",0,0,0,"011415e1"], ["hint",0,0,0,"011415e1"], ["line",0,0,0,"9ffb6a92"], ["line",0,0,0,"bfaf5b44"],
      ["line",0,0,0,"935d376b"], ["line",0,0,0,"c39e2839"], ["none",0,0,0,"c39e2839"], ["line",0,0,0,"81202049"],
      ["uredo",0,0,0,"81202049"], ["line",0,0,0,"8905b85c"], ["line",0,0,0,"b85583d9"], ["line",0,0,0,"5335cee5"],
      ["hint",0,0,0,"5335cee5"], ["line",0,0,0,"dca03a68"], ["line",0,0,0,"045186fc"], ["line",0,0,0,"204a8e34"],
      ["line",0,0,0,"39ede2bb"], ["none",0,0,0,"39ede2bb"], ["line",0,0,0,"c9d65f75"], ["uredo",0,0,0,"c9d65f75"],
      ["line",0,0,0,"546d09b5"], ["line",0,0,0,"f1e14ecd"], ["none",0,0,0,"f1e14ecd"], ["uredo",0,0,0,"f1e14ecd"],
      ["line",0,0,0,"f2864f1d"], ["line",0,0,0,"e87aabc5"], ["line",0,0,0,"1790749a"], ["line",0,0,0,"1b6fcf44"],
      ["line",0,0,0,"a0f6dbeb"], ["line",0,0,0,"7211bd94"], ["line",0,0,0,"54d87eae"], ["line",0,0,0,"112efcf0"],
    ],
  },
];
// END TRACES

describe('recorded traces', () => {
  for (const tr of TRACES) {
    test(tr.name, () => {
      let g = new SpiderGameState({ now: NOW });
      g.newGameFromLayout(tr.layout, tr.opts);
      assert.equal(maskedHash(g), tr.start);
      let k = new Scene.SpiderSceneCounters();
      let linePos = 0;
      const reload = (json) => {
        g = new SpiderGameState({ now: NOW });
        assert.ok(g.loadGame(json, { mode: tr.opts.mode }));
        k = new Scene.SpiderSceneCounters();
        k.loadFromModel(g);
      };
      tr.actions.forEach(([act, a, b, c, want], i) => {
        switch (act) {
          case 'tap': Scene.tapCard(g, a, b, k); break;
          case 'drop': Scene.dropSequence(g, Scene.dragSequence(g, a, b), c); break;
          case 'stock': Scene.tapStock(g); break;
          case 'undo': Scene.undoMove(g, k); break;
          case 'redo': Scene.redoMove(g); break;
          case 'uredo': Scene.undoMove(g, k); Scene.redoMove(g); break;
          case 'wundo': g.undo(); if (a) Scene.redoMove(g); break;
          case 'restart': k.resetForRestart(); g.restartGame(); break;
          case 'hint': Scene.requestHint(g, k); break;
          case 'line':
            assert.ok(Scene.performSolutionMove(g, Scene.solutionMoveFromArray(tr.line[linePos++])).ok);
            break;
          case 'follow': {
            const h = g.isGameWon ? null : g.getHint();
            if (h == null) break;
            if (h.isStockFlip) Scene.tapStock(g);
            else {
              const col = g.tableauPiles.indexOf(h.sourcePile);
              Scene.dropSequence(g, Scene.dragSequence(g, col, h.sourcePile.cards.indexOf(h.sourceCard)),
                g.tableauPiles.indexOf(h.destinationPile));
            }
            break;
          }
          case 'autoanim':
            for (let n = 0, r; !(r = Scene.autoCompleteStep(g, n)).done;) n = r.count;
            break;
          case 'autoinstant': Scene.instantAutoComplete(g); break;
          case 'tick':
            for (let t = 0; t < a; t++) g.incrementTimer();
            if (g.gameMode === SpiderGameMode.timed && !g.isTimedGameExpired) {
              let rem = (g.timedGameRemainingSeconds ?? 0) - a * 37;
              if (rem <= 0) {
                rem = 0;
                g.isTimedGameExpired = true;
              }
              g.timedGameRemainingSeconds = rem;
            }
            break;
          case 'store': if (!g.isGameWon) k.storeToModel(g); break;
          case 'save':
            if (!g.isGameWon) k.storeToModel(g);
            reload(JSON.stringify(g));
            break;
          case 'legacy':
            if (!g.isGameWon) k.storeToModel(g);
            reload(legacySave(JSON.stringify(g)));
            break;
          case 'none': break; // read-only: idle hints, refused autos, probes that changed nothing
          default: throw new Error(act);
        }
        assert.equal(maskedHash(g), want, `${tr.name}: action ${i} (${act})`);
      });
    });
  }
});

// ── Statistics ───────────────────────────────────────────────────────────

describe('statistics', () => {
  test('wins, losses, streaks and bests like the app', () => {
    const s = new SpiderStatistics();
    s.recordGameStarted();
    s.recordGameWon({ timeSeconds: 300, score: 1500, moves: 120 });
    s.recordGameStarted();
    s.recordGameWon({ timeSeconds: 200, score: 1400, moves: 100 });
    assert.deepEqual([s.bestTimeSeconds, s.bestScore, s.currentWinStreak, s.longestWinStreak], [200, 1500, 2, 2]);
    s.recordGameStarted();
    s.recordGameWon({ timeSeconds: 100, score: 9999, moves: 50, engagementOnly: true });
    assert.deepEqual([s.bestTimeSeconds, s.bestScore, s.currentWinStreak, s.gamesWon], [200, 1500, 2, 3]);
    s.recordGameLost({ timeSeconds: 10, moves: 5, engagementOnly: true });
    assert.equal(s.currentWinStreak, 2, 'engagement-only loss keeps the streak');
    s.recordGameLost({ timeSeconds: 10, moves: 5 });
    assert.equal(s.currentWinStreak, 0);
    assert.equal(s.longestWinStreak, 2);
    assert.deepEqual([s.totalGamesPlayed, s.gamesLost, s.totalMoves, s.totalPlayTimeSeconds], [3, 0, 280, 620]);
    assert.equal(s.winPercentage, 100);
    assert.deepEqual(s.recentResults, [true, true, true, false, false]);
  });

  test('keeps the last 50 results; formats times', () => {
    const s = new SpiderStatistics();
    for (let i = 0; i < 60; i++) s.recordGameLost({ timeSeconds: 0, moves: 0 });
    s.recordGameWon({ timeSeconds: 3725, score: 1, moves: 1 });
    assert.equal(s.recentResults.length, 50);
    assert.equal(s.recentResults.at(-1), true);
    assert.equal(s.formatTime(0), '--:--');
    assert.equal(s.formatTime(65), '01:05');
    assert.equal(s.bestTimeFormatted, '01:02:05');
  });

  test('JSON round trip under the app\'s keys; corrupt values read as zero/empty', () => {
    const s = new SpiderStatistics();
    s.recordGameStarted();
    s.recordGameWon({ timeSeconds: 90, score: 1200, moves: 80 });
    const j = s.toJSON();
    assert.equal(j.sp_games_won, 1);
    assert.deepEqual(SpiderStatistics.fromJSON(JSON.parse(JSON.stringify(j))).toJSON(), j);
    const bad = SpiderStatistics.fromJSON({ sp_games_won: 'x', sp_recent_game_results: '[true, 1, false' });
    assert.deepEqual([bad.gamesWon, bad.recentResults], [0, []]);
    assert.deepEqual(SpiderStatistics.fromJSON({ sp_recent_game_results: '[true,1,false]' }).recentResults, [true, false]);
    s.resetStatistics();
    assert.equal(s.totalGamesPlayed, 0);
  });
});
