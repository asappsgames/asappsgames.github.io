// Spider game adapter (play/solitaire/js/app/adapters/spider.js): plans that
// change nothing until applied, in the app's visual order and with its
// sounds; the VM after every step; undo/redo, hints, auto-complete, Show Me
// How on real bank deals, saves, and the stats calls in the app's order.
// Run: node --test _tools/tests/solitaire-adapter-spider.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdapter } from '../../play/solitaire/js/app/adapters/spider.js';
import { CARD_CHARS } from '../../play/solitaire/js/engine/spider.js';
import { PileType } from '../../play/solitaire/js/engine/common.js';

// ── Data: the shipped bank ──────────────────────────────────────────────

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BANK = [
  path.join(HERE, '../../play/solitaire/data/bank'),
].find((p) => ['s1', 's2', 's4'].every((f) => fs.existsSync(path.join(p, f, '000.json'))));
const NO_BANK = BANK ? false : 'no Spider bank data (play/solitaire/data/bank/s1,s2,s4) found';
const bankDeal = (flavour, i = 0) =>
  JSON.parse(fs.readFileSync(path.join(BANK, flavour, '000.json'), 'utf8')).deals[i];

// ── Helpers ──────────────────────────────────────────────────────────────

/** A clock the test moves by hand. */
function clock(start = Date.UTC(2026, 11, 17, 10, 0, 0)) {
  let t = start;
  const now = () => new Date(t);
  now.advance = (ms) => { t += ms; };
  return now;
}

/** The injected stats store, keeping every save. */
function memStats() {
  return {
    data: null,
    saves: 0,
    load() { return this.data; },
    save(j) { this.data = JSON.parse(JSON.stringify(j)); this.saves++; },
  };
}

const make = (o = {}) => {
  const store = o.store ?? memStats();
  const events = [];
  const now = o.now ?? clock();
  const a = createAdapter({ now, stats: store, events: (n, d) => events.push(d ? [n, d] : n) });
  return { a, store, events, now };
};

/** A board from a sketch, loaded through the app's save format. Columns: 'down|up' card chars. */
function boardSave({ cols, stock = '', foundations = [], completed = 0, suits = 0 }) {
  const card = (ch, up) => {
    const id = CARD_CHARS.indexOf(ch);
    assert.ok(id >= 0, ch);
    return { suit: (id / 13) | 0, rank: id % 13, isFlipped: up };
  };
  const pileJ = (type, i, cards) => ({ type, cards,
    foundationSuit: type === PileType.foundation ? i : null,
    tableauColumn: type === PileType.tableau ? i : null, freeCellIndex: null,
    ...(type === PileType.tableau ? { allowAnyOnEmpty: true, allowAnySuitStacking: true } : {}) });
  const tableau = Array.from({ length: 10 }, (_, i) => {
    const spec = cols[i] ?? '';
    const [down, up] = spec.includes('|') ? spec.split('|') : ['', spec];
    return pileJ(PileType.tableau, i, [...Array.from(down, (c) => card(c, false)), ...Array.from(up, (c) => card(c, true))]);
  });
  const stockPile = pileJ(PileType.stock, 0, Array.from(stock, (c) => card(c, false)));
  const fps = Array.from({ length: 8 }, (_, i) => pileJ(PileType.foundation, i, Array.from(foundations[i] ?? '', (c) => card(c, true))));
  return JSON.stringify({
    stockPile, foundationPiles: fps, tableauPiles: tableau,
    score: 0, moves: 0, startTime: '2026-12-17T10:00:00.000', isGameWon: false,
    moveHistory: [], redoHistory: [],
    initialGameState: { stockPile, foundationPiles: fps, tableauPiles: tableau, startTime: null,
      timedGameDurationSeconds: null, suitCount: suits },
    timedGameDurationSeconds: null, timedGameRemainingSeconds: null, isTimedGameExpired: false,
    elapsedSeconds: 0, dailyChallengeSeed: null, normalGameSeed: 5,
    undoCountThisGame: 0, bonusUndosRemaining: 0, hintCountThisGame: 0, bonusHintsRemaining: 0,
    completedSequences: completed, suitCount: suits,
  });
}
const SPADES = 'zyxwvutsrqpon'; // K♠ … A♠
const HEARTS = 'MLKJIHGFEDCBA'; // K♥ … A♥

/** The VM straight from the engine (no pending flips). */
function engineVm(a) {
  const s = a.state;
  const p = (cards) => cards.map((c) => ({ id: c.id, up: c.isFlipped }));
  const done = s.foundationPiles.flatMap((f) => f.cards);
  return [p(s.stockPile.cards), p(done), ...s.tableauPiles.map((t) => p(t.cards))];
}
const vmCards = (vm) => vm.piles.map((x) => x.cards);
const pileOf = (vm, ref) => vm.piles.find((x) => x.ref === ref);
const chars = (pile) => pile.cards.map((c) => CARD_CHARS[c.id]).join('');
const ups = (pile) => pile.cards.map((c) => (c.up ? '1' : '0')).join('');

/**
 * Applies a plan step by step. After each step the VM must equal the
 * engine, except a card the next step turns (shown face down until then).
 */
function applyAll(a, plan, onStep = null) {
  plan.steps.forEach((step, i) => {
    step.apply();
    const vm = vmCards(a.vm());
    const eng = engineVm(a);
    let diffs = 0;
    eng.forEach((pile, pi) => pile.forEach((c, ci) => {
      const v = vm[pi][ci];
      assert.equal(v.id, c.id);
      if (v.up !== c.up) {
        diffs++;
        assert.equal(c.up, true, 'only a card waiting for its flip may differ');
      }
    }));
    const next = plan.steps[i + 1];
    assert.ok(diffs === 0 || (diffs === 1 && next?.kind === 'flip'), `step ${i} (${step.kind}): VM ≠ engine`);
    onStep?.(step, i);
  });
}

// ── Deals and the VM ─────────────────────────────────────────────────────

describe('deal', { skip: NO_BANK }, () => {
  test('a bank deal: refs, cards, HUD, deal info, stats started', () => {
    const { a, store } = make();
    const deal = bankDeal('s1');
    a.dealNormal(deal, { suits: 1 });
    const vm = a.vm();
    assert.equal(vm.game, 'spider');
    assert.deepEqual(vm.piles.map((p) => p.ref), ['stock', 'done', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9']);
    assert.deepEqual(vm.piles.map((p) => p.kind), ['stock', 'done', ...Array(10).fill('tableau')]);
    assert.equal(pileOf(vm, 'stock').cards.length, 50);
    assert.ok(pileOf(vm, 'stock').cards.every((c) => !c.up));
    assert.equal(chars(pileOf(vm, 'stock')), deal.layout.s);
    for (let c = 0; c < 10; c++) {
      assert.equal(chars(pileOf(vm, `t${c}`)), deal.layout.t[c]);
      assert.equal(ups(pileOf(vm, `t${c}`)), `${'0'.repeat(deal.layout.t[c].length - 1)}1`);
    }
    assert.deepEqual([vm.doneCount, vm.wasteFan, vm.stockEmptyIcon], [0, 1, 'none']);
    assert.equal(a.mode, 'normal');
    assert.deepEqual(a.dealInfo, { seed: deal.seed, line: deal.line, flavour: 's1' });
    assert.deepEqual(a.options, { suits: 1 });
    assert.equal(a.showMeHowOffered(), true);
    assert.equal(a.replayNeedsRestart(), false);
    assert.deepEqual(a.hud(), {
      items: [
        { key: 'score', labelKey: 'score', value: '0', side: 'left' },
        { key: 'moves', labelKey: 'hudMoves', value: '0', side: 'right' },
      ],
      seconds: 0, time: '0:00', modeLine: null,
    });
    assert.equal(store.data.sp_total_games_played, 1);
  });

  test('the clock: one tick a second, m:ss', () => {
    const { a } = make();
    a.dealNormal(bankDeal('s2'), { suits: 2 });
    for (let i = 0; i < 65; i++) a.tick();
    assert.equal(a.hud().time, '1:05');
    assert.equal(a.hud().seconds, 65);
  });

  test('a daily: date seed, 4 suits capped to 2, no Show Me How', () => {
    const { a, events } = make();
    const d = bankDeal('s2');
    a.dealDaily({ seed: d.seed, layout: d.layout }, { dateSeed: 20261217, suits: 4 });
    assert.equal(a.mode, 'daily');
    assert.deepEqual(a.options, { suits: 2 });
    assert.equal(a.state.dailyChallengeSeed, 20261217);
    assert.equal(a.dealInfo.dateSeed, 20261217);
    assert.equal(a.showMeHowOffered(), false);
    assert.equal(a.hud().modeLine, 'daily');
    assert.deepEqual(events, ['dailyAttemptStarted']);
  });
});

// ── Plans ────────────────────────────────────────────────────────────────

describe('plans', () => {
  const runBoard = () => {
    const { a } = make();
    // K..2♠ over a face-down card on t0; A♠ over a face-down card on t1
    assert.ok(a.load(boardSave({ cols: [`b|${SPADES.slice(0, 12)}`, 'c|n', 'd|o'] }), { mode: 'normal' }));
    return a;
  };

  test('nothing changes until a step is applied', () => {
    const a = runBoard();
    const before = JSON.stringify(a.vm());
    const plan = a.tap('t1', 1);
    assert.equal(plan.ok, true);
    assert.equal(JSON.stringify(a.vm()), before);
    assert.equal(a.state.moves, 0);
  });

  test('move lands → its flip → the finished run goes home → the card under it turns', () => {
    const a = runBoard();
    const plan = a.tap('t1', 1);
    assert.deepEqual(plan.steps.map((s) => s.kind), ['move', 'flip', 'runHome', 'flip']);
    assert.deepEqual(plan.steps.map((s) => s.sound), ['place', 'flip', 'suitComplete', 'flip']);
    assert.equal(plan.steps[0].soundAt, 'land');
    const seen = [];
    applyAll(a, plan, () => {
      const vm = a.vm();
      seen.push([chars(pileOf(vm, 't1')), ups(pileOf(vm, 't1')), pileOf(vm, 't0').cards.length, vm.doneCount, ups(pileOf(vm, 't0')).slice(0, 1)]);
    });
    assert.deepEqual(seen, [
      ['c', '0', 14, 0, '0'], // moved; 'c' still face down
      ['c', '1', 14, 0, '0'], // 'c' turned
      ['c', '1', 1, 1, '0'], // the run is home; 'b' still face down
      ['c', '1', 1, 1, '1'], // 'b' turned
    ]);
    assert.equal(a.state.score, 110);
  });

  test('steps must be applied in order, on the board they were made for', () => {
    const a = runBoard();
    const plan = a.tap('t1', 1);
    assert.throws(() => plan.steps[1].apply(), /out of order/);
    const p2 = a.tap('t1', 1);
    p2.steps[0].apply();
    assert.throws(() => plan.steps[0].apply(), /out of order|changed board/);
  });

  test('stock: a run lying finished goes home first, then the row (onto an empty column too), then new runs', () => {
    const { a } = make();
    // t0: a finished K→A run (an undone completion); t1: K..2♥; t9 empty.
    // The stock's top card goes to t0, the next (A♥) to t1.
    assert.ok(a.load(boardSave({ cols: [`a|${SPADES}`, HEARTS.slice(0, 12), 'w', 'w', 'w', 'w', 'w', 'w', 'w', ''],
      stock: 'ooooooooAo', suits: 1 }), { mode: 'normal' }));
    const plan = a.stock();
    assert.deepEqual(plan.steps.map((s) => s.kind), ['runHome', 'flip', 'deal', 'runHome']);
    assert.deepEqual(plan.steps.map((s) => s.sound), ['suitComplete', 'flip', 'dealTick', 'suitComplete']);
    assert.deepEqual([plan.steps[2].cardSound, plan.steps[2].turnSound], ['dealTick', 'flip']);
    applyAll(a, plan);
    const vm = a.vm();
    assert.equal(vm.doneCount, 2);
    assert.equal(chars(pileOf(vm, 't9')), 'o');
    assert.equal(pileOf(vm, 'stock').cards.length, 0);
    assert.equal(a.stock().ignored, true, 'empty stock: nothing');
  });

  test('a tap with no destination: the app\'s message, the invalid sound, one star less', () => {
    const { a } = make();
    a.load(boardSave({ cols: ['M', 'a|x', 'yxL'], suits: 1 }), { mode: 'normal' });
    const r = a.tap('t0', 0);
    assert.equal(r.ok, false);
    assert.deepEqual(r.failure, { titleKey: 'moveFailureNoValidMove', messageKey: 'moveFailureNoValidMoveMsg', args: null, type: 'noValidDestination' });
    assert.deepEqual([r.sound, r.shake], ['invalid', true]);
    assert.equal(a.counters.invalidMoveCountThisGame, 1);
    // ignored: a face-down card, a card above a mixed run, an empty column, the done row
    for (const [ref, i] of [['t1', 0], ['t2', 0], ['t5', -1], ['done', 0]]) {
      assert.equal(a.tap(ref, i).ignored, true, `${ref} ${i}`);
    }
    assert.equal(a.counters.invalidMoveCountThisGame, 1);
  });

  test('drag and drop', () => {
    const { a } = make();
    a.load(boardSave({ cols: ['a|zyx', 'b|q', 'c|M'], suits: 1 }), { mode: 'normal' });
    assert.equal(a.canDrag('t0', 0), false, 'face down');
    assert.equal(a.canDrag('t0', 2), true);
    assert.equal(a.canDrop('t0', 2, 't2'), true, 'Q♠ J♠ onto K♥');
    assert.equal(a.canDrop('t0', 2, 't1'), false);
    assert.equal(a.canDrop('t0', 2, 't0'), false, 'its own column');
    assert.equal(a.canDrop('t0', 2, 't5'), true, 'an empty column');
    const bad = a.drop('t0', 2, 't1');
    assert.deepEqual([bad.ok, bad.steps.length, bad.failure, bad.sound, bad.shake], [false, 0, undefined, 'invalid', undefined]);
    const plan = a.drop('t0', 2, 't2');
    assert.deepEqual(plan.steps.map((s) => [s.kind, s.sound]), [['move', 'placeStack']]);
    applyAll(a, plan);
    assert.equal(chars(pileOf(a.vm(), 't2')), 'cMyx');
  });
});

// ── Undo / redo ──────────────────────────────────────────────────────────

describe('undo and redo', () => {
  test('one step each, the app\'s undo sound; an undone run stays on its column', () => {
    const { a } = make();
    a.load(boardSave({ cols: [`b|${SPADES.slice(0, 12)}`, 'c|n'] }), { mode: 'normal' });
    applyAll(a, a.tap('t1', 1));
    const u = a.undo();
    assert.deepEqual(u.steps.map((s) => [s.kind, s.sound]), [['undo', 'undo']]);
    applyAll(a, u);
    assert.equal(a.vm().doneCount, 0);
    assert.equal(pileOf(a.vm(), 't0').cards.length, 14, 'the run is back, not re-swept');
    assert.equal(a.counters.undoCountThisGame, 1);
    applyAll(a, a.undo());
    assert.equal(chars(pileOf(a.vm(), 't1')), 'cn');
    const r = a.redo();
    assert.deepEqual(r.steps.map((s) => [s.kind, s.sound]), [['redo', 'undo']]);
    applyAll(a, r);
    applyAll(a, a.redo());
    assert.equal(a.vm().doneCount, 1);
    assert.equal(a.canRedo, false);
  });

  test('refused on a won board; a redo that wins says so', () => {
    const { a } = make();
    const f = HEARTS;
    a.load(boardSave({ cols: [HEARTS.slice(0, 12), 'A'], foundations: [f, f, f, f, f, f, f], completed: 7, suits: 1 }), { mode: 'normal' });
    const plan = a.tap('t1', 0);
    assert.deepEqual(plan.steps.map((s) => [s.kind, s.sound, s.fanfare ?? null, !!s.wins]),
      [['move', 'place', null, false], ['runHome', null, 'win', true]]);
    applyAll(a, plan);
    assert.equal(a.isWon, true);
    assert.equal(a.undo().ignored, true);
    assert.equal(a.canUndo, false);
    assert.equal(a.save(), null, 'a won board has no save');
    // the model's own undo (the scene never does it), then a redo that wins
    a.state.undo();
    const r = a.redo();
    assert.deepEqual([r.steps[0].sound, r.steps[0].wins, r.steps[0].fanfare], ['undo', true, 'win']);
  });
});

// ── Hints ────────────────────────────────────────────────────────────────

describe('hints', () => {
  test('the hint names the cards to pulse and where they go; a repeat before a move is free', () => {
    const { a } = make();
    a.load(boardSave({ cols: [`b|${SPADES.slice(0, 12)}`, 'c|n', 'd|o'] }), { mode: 'normal' });
    const h = a.hint();
    assert.deepEqual(h.cards, [{ ref: 't1', index: 1 }, { ref: 't0', index: 12 }]);
    assert.deepEqual(h.from, { ref: 't1', index: 1 });
    assert.equal(h.to, 't0');
    assert.equal(h.messageKey, 'hintBuildSameSuit');
    assert.equal(h.sound, 'hint');
    a.hint();
    assert.equal(a.counters.hintCountThisGame, 1);
    assert.equal(a.idleHint().to, 't0');
    assert.equal(a.counters.hintCountThisGame, 1, 'the idle hint is free');
    assert.equal(a.idleHintDelayMs, 15000);
  });

  test('a stock hint pulses the stock and clears itself; none → the app\'s toast key', () => {
    const { a } = make();
    a.load(boardSave({ cols: ['z', 'w', 'r'], stock: 'nnnnnnnnnn' }), { mode: 'normal' });
    const h = a.hint();
    assert.deepEqual([h.isStockFlip, h.to, h.messageKey, h.clearAfterMs], [true, null, 'hintDealFromStock', 3000]);
    assert.deepEqual(h.cards, [{ ref: 'stock', index: 9 }]);
    const { a: b } = make();
    b.load(boardSave({ cols: ['z', 'z', 'x', 'x', 'v', 'v', 't', 't', 'r', 'r'] }), { mode: 'normal' });
    assert.equal(b.hint(), null);
    assert.equal(b.noHintMessageKey, 'noMovesAvailable');
  });
});

// ── Auto-complete ────────────────────────────────────────────────────────

describe('auto-complete', () => {
  const endgame = (now) => {
    const { a } = make({ now });
    a.load(boardSave({ cols: ['zyxwvu', 'tsrq', 'pon', 'MLKJIHG', 'FEDCBA'], completed: 6, suits: 1 }), { mode: 'normal' });
    return a;
  };

  test('the cascade: merges, then each run goes home on the foundation ladder; then it is finished', () => {
    const now = clock();
    const a = endgame(now);
    assert.equal(a.shouldStartAutoComplete(), true);
    const kinds = [];
    for (let guard = 0; guard < 20; guard++) {
      const plan = a.autoStep();
      applyAll(a, plan, (s) => kinds.push([s.kind, s.sound ?? s.fanfare, s.pitchStep ?? null]));
      now.advance(400);
      if (plan.done) break;
    }
    assert.deepEqual(kinds, [
      ['auto', 'placeStack', null],
      ['auto', 'placeStack', null], ['runHome', 'foundation', 0],
      ['auto', 'placeStack', null], ['runHome', 'win', null],
    ]);
    assert.equal(a.isWon, true);
    assert.deepEqual(a.autoStep(), { ok: true, steps: [], done: true });
    assert.equal(a.autoTiming.gapMs(1), 110);
    assert.equal(a.autoTiming.stepMs, 110);
    assert.equal(a.autoTiming.gapMs(30), 42);
  });

  test('tap-to-skip finishes at once', () => {
    const a = endgame(clock());
    const plan = a.autoSkip();
    assert.deepEqual(plan.steps.map((s) => [s.kind, s.sound, s.fanfare, s.wins]), [['auto', null, 'win', true]]);
    applyAll(a, plan);
    assert.equal(a.isWon, true);
    assert.equal(a.state.score, 1200);
  });
});

// ── Show Me How ──────────────────────────────────────────────────────────

describe('Show Me How', { skip: NO_BANK }, () => {
  for (const [flavour, suits] of [['s1', 1], ['s2', 2], ['s4', 4]]) {
    test(`the bank line of a ${suits}-suit deal replays to the win through replayPlan`, () => {
      const { a, store } = make();
      const deal = bankDeal(flavour, 3);
      a.dealNormal(deal, { suits });
      const initial = JSON.stringify(a.vm());
      // the player has touched the board: the replay restarts it first
      const t = a.hint();
      if (t && !t.isStockFlip) applyAll(a, a.drop(t.from.ref, t.from.index, t.to));
      else applyAll(a, a.stock());
      assert.equal(a.replayNeedsRestart(), true);
      assert.equal(a.showMeHowOffered(), true);
      a.beginReplay();
      applyAll(a, a.restart());
      assert.equal(JSON.stringify(a.vm()), initial);
      assert.equal(store.data.sp_recent_game_results.length, 1, 'the abandoned attempt is a loss (the app\'s restart)');
      let n = 0;
      for (const entry of a.replayLine()) {
        const plan = a.replayPlan(entry);
        assert.equal(plan.ok, true, `move ${n}`);
        assert.ok(plan.gapAfterMs === (suits === 4 ? 160 : 450) || plan.gapAfterMs === 120);
        if (suits === 4) assert.ok(plan.steps.every((s) => s.kind === 'flip' || s.kind === 'runHome' || s.fast));
        applyAll(a, plan);
        if (a.state.canAutoComplete()) assert.equal(a.shouldStartAutoComplete(), false, 'never during a replay');
        assert.equal(a.canUndo, false, 'the board is the demo\'s');
        n++;
        if (a.isWon) break;
      }
      assert.equal(n, deal.line.length);
      assert.equal(a.isWon, true);
      const games = store.data.sp_games_won;
      assert.equal(a.recordWin(), null, 'a demo win is not the player\'s');
      assert.equal(store.data.sp_games_won, games);
      const back = a.endReplay(true);
      assert.deepEqual(back.steps.map((s) => s.kind), ['restart']);
      applyAll(a, back);
      assert.equal(JSON.stringify(a.vm()), initial, 'the same deal, handed back');
      assert.equal(store.data.sp_recent_game_results.length, 1, 'the hand-back records nothing');
      assert.equal(a.isWon, false);
      assert.equal(a.showMeHowOffered(), true);
    });
  }

  test('a move that does not fit stops the replay', { skip: NO_BANK }, () => {
    const { a } = make();
    a.dealNormal(bankDeal('s1'), { suits: 1 });
    a.beginReplay();
    assert.equal(a.replayPlan([0, 1, 5]).ok, false);
    assert.deepEqual(a.endReplay(false, { restart: false }).steps, []);
    assert.equal(a.isReplaying, false);
  });
});

// ── Saves ────────────────────────────────────────────────────────────────

describe('save and load', { skip: NO_BANK }, () => {
  test('round trip mid-game: board, HUD, history, deal info and line', () => {
    const { a } = make();
    const deal = bankDeal('s2', 1);
    a.dealNormal(deal, { suits: 2 });
    for (const entry of deal.line.slice(0, 30)) applyAll(a, a.replayPlan(entry));
    a.hint();
    applyAll(a, a.undo());
    for (let i = 0; i < 7; i++) a.tick();
    const saved = a.save();
    const { a: b } = make();
    assert.equal(b.load(saved, { mode: 'normal', suits: 2 }), true);
    assert.deepEqual(b.vm(), a.vm());
    assert.deepEqual(b.hud(), a.hud());
    assert.deepEqual(b.dealInfo, a.dealInfo);
    assert.deepEqual([b.canUndo, b.canRedo, b.mode], [a.canUndo, a.canRedo, 'normal']);
    assert.deepEqual([b.counters.undoCountThisGame, b.counters.hintCountThisGame, b.counters.undoUsedThisGame], [1, 1, true]);
    assert.equal(b.save(), saved);
    applyAll(b, b.redo());
    assert.equal(b.showMeHowOffered(), true);
  });

  test('refused saves leave the adapter as it was', () => {
    const { a } = make();
    a.dealNormal(bankDeal('s1'), { suits: 1 });
    const vm = JSON.stringify(a.vm());
    const saved = a.save();
    assert.equal(a.load('not json', { mode: 'normal' }), false);
    assert.equal(a.load('{"score":1}', { mode: 'normal' }), false);
    assert.equal(a.load(saved, { mode: 'normal', suits: 2 }), false, 'another suit count');
    assert.equal(JSON.stringify(a.vm()), vm);
    const { a: d } = make();
    const dd = bankDeal('s2');
    d.dealDaily({ seed: dd.seed, layout: dd.layout }, { dateSeed: 20261217, suits: 2 });
    const ds = d.save();
    const { a: e } = make();
    assert.equal(e.load(ds, { mode: 'daily', dateSeed: 20261218 }), false, 'another day');
    assert.equal(e.load(ds, { mode: 'daily', dateSeed: 20261217, suits: 2 }), true);
    assert.equal(e.mode, 'daily');
    assert.equal(e.dealInfo.dateSeed, 20261217);
  });
});

// ── The adapter's plans = the scene's actions (seeded, on bank deals) ────

import { SpiderGameState } from '../../play/solitaire/js/engine/spider.js';
import * as Scene from '../../play/solitaire/js/engine/spider-scene.js';

function mulberry32(seed) {
  let x = seed >>> 0;
  return (n) => {
    x = (x + 0x6D2B79F5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), x | 1) >>> 0;
    t = (((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0) ^ t) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

describe('plans apply exactly the scene\'s actions', { skip: NO_BANK }, () => {
  for (const [flavour, suits, seed] of [['s1', 1, 11], ['s2', 2, 22], ['s4', 4, 44]]) {
    test(`${suits} suit${suits > 1 ? 's' : ''}: 400 random actions, adapter vs a twin engine driven by spider-scene.js`, () => {
      const now = clock();
      const { a } = make({ now });
      const deal = bankDeal(flavour, 7);
      a.dealNormal(deal, { suits });
      const twin = new SpiderGameState({ now });
      twin.newGameFromLayout(deal.layout, { suits: ({ 1: 0, 2: 1, 4: 2 })[suits], seed: deal.seed });
      const rnd = mulberry32(seed);
      const kinds = {};
      for (let i = 0; i < 400; i++) {
        const r = rnd(100);
        let plan;
        let kind;
        if (r < 40) {
          // tap a random face-up card
          const ups = [];
          twin.tableauPiles.forEach((p, c) => p.cards.forEach((card, j) => { if (card.isFlipped) ups.push([c, j]); }));
          if (ups.length === 0) continue;
          const [c, j] = ups[rnd(ups.length)];
          kind = 'tap';
          plan = a.tap(`t${c}`, j);
          Scene.tapCard(twin, c, j);
        } else if (r < 70) {
          // a legal drop (or a random one)
          const legal = [];
          twin.tableauPiles.forEach((p, c) => p.cards.forEach((card, j) => {
            if (!card.isFlipped) return;
            const q = Scene.dragSequence(twin, c, j);
            for (let d = 0; d < 10; d++) if (Scene.canDrop(twin, q, d)) legal.push([c, j, d]);
          }));
          if (legal.length === 0) continue;
          const [c, j, d] = legal[rnd(legal.length)];
          assert.equal(a.canDrop(`t${c}`, j, `t${d}`), true);
          kind = 'drop';
          plan = a.drop(`t${c}`, j, `t${d}`);
          Scene.dropSequence(twin, Scene.dragSequence(twin, c, j), d);
        } else if (r < 80) {
          kind = 'stock';
          plan = a.stock();
          Scene.tapStock(twin);
        } else if (r < 92) {
          kind = 'undo';
          plan = a.undo();
          Scene.undoMove(twin);
        } else {
          kind = 'redo';
          plan = a.redo();
          Scene.redoMove(twin);
        }
        applyAll(a, plan);
        kinds[kind] = (kinds[kind] ?? 0) + plan.steps.length;
        assert.equal(JSON.stringify(a.state), JSON.stringify(twin), `action ${i} (${kind})`);
      }
      for (const k of ['tap', 'drop', 'stock', 'undo', 'redo']) assert.ok(kinds[k] > 0, `${k} exercised`);
    });
  }

  for (const [flavour, suits] of [['s1', 1], ['s2', 2], ['s4', 4]]) {
    test(`${suits} suit${suits > 1 ? 's' : ''}: a whole line (every run home, the win), replayPlan vs performSolutionMove`, () => {
      const now = clock();
      const { a } = make({ now });
      const deal = bankDeal(flavour, 9);
      a.dealNormal(deal, { suits });
      const twin = new SpiderGameState({ now });
      twin.newGameFromLayout(deal.layout, { suits: ({ 1: 0, 2: 1, 4: 2 })[suits], seed: deal.seed });
      a.beginReplay();
      let runs = 0;
      deal.line.forEach((entry, i) => {
        const plan = a.replayPlan(entry);
        applyAll(a, plan);
        runs += plan.steps.filter((x) => x.kind === 'runHome').length;
        assert.ok(Scene.performSolutionMove(twin, Scene.solutionMoveFromArray(entry)).ok);
        assert.equal(JSON.stringify(a.state), JSON.stringify(twin), `line move ${i}`);
      });
      assert.equal(runs, 8);
      assert.equal(a.isWon, true);
    });
  }
});

// ── Stats in the app's order ─────────────────────────────────────────────

describe('stats', { skip: NO_BANK }, () => {
  test('start, abandon, restart and win, as the app\'s scene records them', () => {
    const { a, store } = make();
    const d = bankDeal('s1', 5);
    a.dealNormal(d, { suits: 1 });
    applyAll(a, a.replayPlan(d.line[0]));
    a.abandon();
    a.abandon();
    assert.deepEqual([store.data.sp_total_games_played, store.data.sp_recent_game_results], [1, [false]]);
    a.dealNormal(bankDeal('s1', 6), { suits: 1 });
    assert.equal(store.data.sp_total_games_played, 2);
    applyAll(a, a.restart());
    assert.deepEqual([store.data.sp_total_games_played, store.data.sp_recent_game_results], [2, [false, false]],
      'a normal restart records the loss, not a new start');
    applyAll(a, a.restart());
    assert.deepEqual(store.data.sp_recent_game_results, [false, false, false]);

    // a win on a resumed board (7 runs home already)
    const f = HEARTS;
    assert.ok(a.load(boardSave({ cols: [HEARTS.slice(0, 12), 'A'], foundations: [f, f, f, f, f, f, f], completed: 7, suits: 1 }), { mode: 'normal' }));
    for (let i = 0; i < 90; i++) a.tick();
    applyAll(a, a.tap('t1', 0));
    const w = a.recordWin();
    assert.deepEqual(w, { stars: 3, newBestTime: true, newBestScore: true, timeSeconds: 90, moves: 1, score: 1100, scoreText: '1100' });
    assert.equal(a.recordWin(), null, 'once per won deal');
    const s = a.stats();
    assert.deepEqual([s.gamesWon, s.bestTimeSeconds, s.bestScore, s.currentWinStreak, s.totalGamesPlayed], [1, 90, 1100, 1, 2]);
    a.resetStats();
    assert.equal(a.stats().totalGamesPlayed, 0);
  });

  test('a daily: engagement-only loss on restart, a new start, the daily events', () => {
    const { a, store, events } = make();
    const d = bankDeal('s2', 2);
    a.dealDaily({ seed: d.seed, layout: d.layout }, { dateSeed: 20261217, suits: 2 });
    applyAll(a, a.stock());
    applyAll(a, a.restart());
    assert.deepEqual(events, ['dailyAttemptStarted', 'dailyChallengeFailed', 'dailyAttemptStarted']);
    assert.deepEqual([store.data.sp_total_games_played, store.data.sp_recent_game_results], [2, [false]]);
    a.abandon();
    assert.deepEqual(store.data.sp_recent_game_results, [false], 'a daily is never abandoned for a loss');
  });
});
