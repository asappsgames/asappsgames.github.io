// Klondike game adapter (play/solitaire/js/app/adapters/klondike.js): deals
// from the real bank (data/bank/k1, k3; falls back to the deal harness output
// in _design/parity-solitaire/out/bank while the data is not exported yet),
// plans applied step by step with the VM checked against the engine after
// every step, sounds per step, Show Me How to a win, auto-complete, Vegas,
// save → load, and the order of the statistics calls.
// Run: node --test _tools/tests/solitaire-adapter-klondike.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAdapter, formatDuration } from '../../play/solitaire/js/app/adapters/klondike.js';
import { PlayingCard } from '../../play/solitaire/js/engine/common.js';

// ── Real deals ──────────────────────────────────────────────────────────

const BANKS = [
  new URL('../../play/solitaire/data/bank/', import.meta.url),
  new URL('../../../_design/parity-solitaire/out/bank/', import.meta.url),
];
function chunk(flavour, n = 0) {
  const name = `${flavour}/${String(n).padStart(3, '0')}.json`;
  for (const base of BANKS) {
    const path = fileURLToPath(new URL(name, base));
    if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8')).deals;
  }
  return null;
}
const K1 = chunk('k1');
const K3 = chunk('k3');
const skip = !K1 || !K3 ? 'bank data (k1/k3) not found' : false;

// ── Helpers ─────────────────────────────────────────────────────────────

/** A clock the tests move by hand. */
function testClock(start = Date.UTC(2026, 11, 17, 12)) {
  let t = start;
  const now = () => new Date(t);
  now.advance = (ms) => { t += ms; };
  return now;
}
/** A stats store that records every save. */
function spyStore(initial = null) {
  const saves = [];
  return { saves, load: () => initial, save: (json) => saves.push(JSON.parse(JSON.stringify(json))) };
}
const fresh = (opts = {}) => {
  const now = testClock();
  const stats = spyStore();
  return { a: createAdapter({ now, stats }), now, stats, ...opts };
};

const REFS = ['stock', 'waste', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6'];
const KINDS = new Set(['move', 'toFoundation', 'flip', 'draw', 'recycle', 'undo', 'redo', 'restart', 'auto']);
const SOUNDS = new Set(['place', 'placeStack', 'foundation', 'flip', 'draw', 'recycle', 'undo', 'shuffleForDeal']);

/** The VM the engine state implies (every card as the model has it). */
function engineVm(g) {
  const pile = (p) => p.cards.map((c) => ({ id: c.id, up: c.isFlipped }));
  return [pile(g.stockPile), pile(g.wastePile), ...g.foundationPiles.map(pile), ...g.tableauPiles.map(pile)];
}

/**
 * Applies a plan step by step. After each step the VM must equal the engine,
 * except a card the next 'flip' step will turn (shown face down until then).
 */
function applyPlan(a, plan, log = []) {
  plan.steps.forEach((step, i) => {
    assert.ok(KINDS.has(step.kind), `kind ${step.kind}`);
    if (step.sound) assert.ok(SOUNDS.has(step.sound), `sound ${step.sound}`);
    const card = (ref, index) => a.vm().piles.find((p) => p.ref === ref).cards[index];
    if (step.kind === 'flip') assert.equal(card(step.ref, step.index).up, false, 'a flip turns a face-down card');
    const wonBefore = a.isWon;
    step.apply();
    log.push(step);
    if (step.kind === 'flip') assert.equal(card(step.ref, step.index).up, true);
    assert.equal(!wonBefore && a.isWon, !!step.wins, `step.wins must say whether this step won (${step.kind})`);
    const vm = a.vm();
    assert.deepEqual(vm.piles.map((p) => p.ref), REFS);
    const want = engineVm(a.engine);
    const nextFlip = plan.steps[i + 1]?.kind === 'flip';
    vm.piles.forEach((p, k) => {
      assert.equal(p.cards.length, want[k].length);
      p.cards.forEach((c, j) => {
        assert.equal(c.id, want[k][j].id);
        if (c.up !== want[k][j].up) {
          assert.ok(nextFlip && !c.up && want[k][j].up && p.kind === 'tableau' && j === p.cards.length - 1,
            `only the card the next flip turns may differ (${p.ref}[${j}])`);
        }
      });
    });
  });
  return log;
}

/** Plays a deal's whole line through replayPlan. */
function playLine(a, line, log = [], { stopForAuto = false } = {}) {
  for (const entry of line) {
    if (a.isWon) break;
    const plan = a.replayPlan(entry);
    assert.equal(plan.ok, true);
    applyPlan(a, plan, log);
    if (stopForAuto && a.shouldStartAutoComplete()) return 'auto';
  }
  return a.isWon ? 'won' : 'open';
}

/** A tap on the fresh deal that moves a card and reveals one (move → flip), if any. */
function findRevealingTap(a) {
  for (const p of a.vm().piles.filter((x) => x.kind === 'tableau')) {
    const i = p.cards.length - 1;
    if (i < 1) continue;
    const plan = a.tap(p.ref, i);
    if (plan.ok && plan.steps.length === 2) return { ref: p.ref, index: i, plan };
  }
  return null;
}

// ── Tests ───────────────────────────────────────────────────────────────

describe('Klondike adapter', { skip }, () => {
  test('a bank deal: the VM, the HUD and the first "game started"', () => {
    const { a, stats } = fresh();
    a.dealNormal(K1[0], { drawMode: 1, scoringMode: 0, vegasBank: 0 });
    const vm = a.vm();
    assert.equal(vm.game, 'klondike');
    assert.deepEqual(vm.piles.map((p) => p.ref), REFS);
    assert.deepEqual(vm.piles.map((p) => p.kind), ['stock', 'waste', 'foundation', 'foundation', 'foundation',
      'foundation', 'tableau', 'tableau', 'tableau', 'tableau', 'tableau', 'tableau', 'tableau']);
    vm.piles.slice(6).forEach((p, c) => {
      assert.equal(p.cards.length, c + 1);
      assert.deepEqual(p.cards.map((x) => x.up), [...Array(c).fill(false), true]);
    });
    assert.equal(vm.piles[0].cards.length, 24);
    assert.equal(vm.wasteFan, 3);
    assert.equal(vm.stockEmptyIcon, 'recycle');
    assert.equal(vm.doneCount, 0);
    const ids = vm.piles.flatMap((p) => p.cards.map((c) => c.id)).sort((x, y) => x - y);
    assert.deepEqual(ids, [...Array(52).keys()]);
    assert.deepEqual(a.hud(), {
      items: [{ key: 'score', labelKey: 'score', value: '0' }, { key: 'moves', labelKey: 'hudMoves', value: '0' }],
      seconds: 0, timeText: '0:00', modeLine: null,
    });
    a.tick(); a.tick();
    assert.equal(a.hud().timeText, '0:02');
    assert.equal(formatDuration(3725), '62:05');
    assert.equal(stats.saves.length, 1);
    assert.equal(stats.saves[0].total_games_played, 1);
    assert.deepEqual(a.dealInfo, { seed: K1[0].seed, flavour: 'k1', line: K1[0].line });
    assert.deepEqual(a.options, { drawMode: 1, scoringMode: 0 });
    assert.equal(a.mode, 'normal');
    assert.equal(a.showMeHowOffered(), true);
  });

  test('a plan changes nothing until apply(); the move lands, then the revealed card turns', () => {
    let found = null;
    let a;
    for (const deal of K1) {
      ({ a } = fresh());
      a.dealNormal(deal, { drawMode: 1 });
      found = findRevealingTap(a);
      if (found) break;
    }
    assert.ok(found, 'a bank deal with a revealing first tap');
    const before = JSON.stringify(a.vm());
    const again = a.tap(found.ref, found.index);
    assert.equal(JSON.stringify(a.vm()), before);
    assert.deepEqual(again.steps.map((s) => s.kind).slice(1), ['flip']);
    assert.ok(['move', 'toFoundation'].includes(again.steps[0].kind));
    assert.equal(again.steps[1].sound, 'flip');
    assert.equal(again.steps[1].delayMs, 70);
    applyPlan(a, again);
    assert.equal(a.engine.moves, 1);
    // the first plan was made for the old board: it can't apply any more
    assert.throws(() => found.plan.steps[0].apply(), /out of order|changed board/);
  });

  test('undo and redo are one step each with the undo sound; refused on a won board', () => {
    const { a } = fresh();
    a.dealNormal(K1[1], { drawMode: 1 });
    const start = JSON.stringify(a.vm());
    applyPlan(a, a.stock());
    const u = a.undo();
    assert.deepEqual(u.steps.map((s) => [s.kind, s.sound]), [['undo', 'undo']]);
    applyPlan(a, u);
    assert.equal(JSON.stringify(a.vm()), start);
    assert.equal(a.canRedo, true);
    const r = a.redo();
    assert.deepEqual(r.steps.map((s) => [s.kind, s.sound]), [['redo', 'undo']]);
    applyPlan(a, r);
    assert.equal(a.engine.moves, 3); // the app counts undo and redo as moves
  });

  test('drag and drop: legal drops apply like the app, refused ones decline with the invalid sound', () => {
    const { a } = fresh();
    let legal = null;
    for (const deal of K1) {
      a.dealNormal(deal, { drawMode: 1 });
      for (const p of a.vm().piles) {
        p.cards.forEach((c, i) => {
          if (legal || !a.canDrag(p.ref, i)) return;
          for (const to of REFS.slice(2)) if (a.canDrop(p.ref, i, to)) legal = { from: p.ref, index: i, to };
        });
      }
      if (legal) break;
      a.abandon();
    }
    assert.ok(legal, 'a deal with a legal drop');
    assert.equal(a.canDrag('stock', 23), false);
    assert.equal(a.canDrag('t6', 0), false); // face down
    const bad = REFS.slice(6).find((to) => to !== legal.from && to !== legal.to && !a.canDrop(legal.from, legal.index, to));
    assert.deepEqual(a.drop(legal.from, legal.index, bad), { ok: false, steps: [], sound: 'invalid', haptic: 'invalidMove' });
    const plan = a.drop(legal.from, legal.index, legal.to);
    assert.equal(plan.ok, true);
    if (plan.steps[1]) assert.equal(plan.steps[1].delayMs, 40);
    applyPlan(a, plan);
  });

  test('the stock: Draw 3 draws three with three draw sounds; an empty stock recycles', () => {
    const { a } = fresh();
    a.dealNormal(K3[0], { drawMode: 3 });
    assert.equal(a.dealInfo.flavour, 'k3');
    assert.equal(a.dealInfo.line, undefined);
    assert.equal(a.showMeHowOffered(), false);
    const stockIds = a.vm().piles[0].cards.map((c) => c.id);
    const p = a.stock();
    assert.deepEqual(p.steps.map((s) => [s.kind, s.sound, s.soundCount, s.soundGapMs]), [['draw', 'draw', 3, 70]]);
    assert.deepEqual(p.steps[0].cards, stockIds.slice(-3).reverse());
    applyPlan(a, p);
    assert.equal(a.vm().piles[1].cards.length, 3);
    assert.equal(a.vm().wasteFan, 3);
    for (let i = 0; i < 7; i++) applyPlan(a, a.stock());
    assert.equal(a.vm().piles[0].cards.length, 0);
    const r = a.stock();
    assert.deepEqual(r.steps.map((s) => [s.kind, s.sound]), [['recycle', 'recycle']]);
    applyPlan(a, r);
    assert.equal(a.vm().piles[0].cards.length, 24);
  });

  test('Show Me How: a full bank line wins through replayPlan; the demo is not a win; the deal is handed back', () => {
    const { a, stats } = fresh();
    const deal = K1[2];
    a.dealNormal(deal, { drawMode: 1 });
    const dealt = JSON.stringify(a.vm());
    assert.equal(a.replayNeedsRestart(), false);
    assert.deepEqual(a.beginReplay(), { ok: true, steps: [] });
    assert.equal(a.isReplaying, true);
    assert.deepEqual(a.tap('t6', 6), { ok: true, steps: [] }); // input refused while it plays
    assert.equal(a.shouldStartAutoComplete(), false);
    const log = [];
    assert.equal(playLine(a, a.replayLine(), log), 'won');
    // the replay's own foundation run: 0, 1, 2 … reset by any other move
    let run = 0;
    for (const s of log) {
      if (s.kind === 'toFoundation') { assert.equal(s.pitchStep, Math.min(run, 7)); run++; }
      if (s.kind === 'move') { run = 0; assert.ok(['place', 'placeStack'].includes(s.sound)); }
    }
    assert.equal(log.at(-1).wins, true);
    assert.equal(log.at(-1).fanfare, 'win');
    assert.ok(log.some((s) => s.kind === 'draw') && log.some((s) => s.kind === 'flip'));
    assert.equal(a.recordWin(), null); // a demo's win is not the player's
    const back = a.endReplay(true);
    assert.deepEqual(back.steps.map((s) => [s.kind, s.sound]), [['restart', 'shuffleForDeal']]);
    applyPlan(a, back);
    assert.equal(a.isReplaying, false);
    assert.equal(JSON.stringify(a.vm()), dealt);
    assert.equal(a.engine.moves, 0);
    assert.deepEqual([stats.saves.at(-1).total_games_played, stats.saves.at(-1).games_won,
      stats.saves.at(-1).recent_game_results], [1, 0, '[]']);
  });

  test('Show Me How on a touched board restarts it first and records the abandoned attempt', () => {
    const { a, stats } = fresh();
    a.dealNormal(K1[3], { drawMode: 1 });
    applyPlan(a, a.stock());
    assert.equal(a.replayNeedsRestart(), true);
    const begin = a.beginReplay();
    assert.deepEqual(begin.steps.map((s) => s.kind), ['restart']);
    applyPlan(a, begin);
    assert.equal(stats.saves.at(-1).recent_game_results, '[false]');
    assert.equal(stats.saves.at(-1).total_games_played, 1); // a normal restart records no new start
    applyPlan(a, a.replayPlan(a.replayLine()[0]));
    assert.deepEqual(a.endReplay('restart').steps.map((s) => s.kind), ['restart']);
  });

  test('auto-complete: the cascade sends the lowest card first, notes by rank, then the win is recorded', () => {
    let a, stats, outcome;
    for (const deal of K1) {
      ({ a, stats } = fresh());
      a.dealNormal(deal, { drawMode: 1 });
      outcome = playLine(a, deal.line, [], { stopForAuto: true });
      if (outcome === 'auto') break;
    }
    assert.equal(outcome, 'auto', 'a bank line that reaches auto-complete before the end');
    const t = a.autoTiming;
    assert.deepEqual([t.startDelayMs, t.firstGapMs, t.minGapMs, t.flightMs, t.skipArmMs], [250, 110, 42, 280, 1000]);
    let last = null;
    let n = 0;
    for (;;) {
      const p = a.autoStep();
      if (!p.steps.length) break;
      const s = p.steps[0];
      assert.equal(s.kind, 'auto');
      assert.equal(s.sound, 'foundation');
      const id = a.vm().piles.find((x) => x.ref === s.from).cards.at(-1).id;
      assert.equal(s.pitchStep, Math.trunc(((id % 13) * 6) / 13));
      applyPlan(a, p);
      last = s;
      n++;
    }
    assert.ok(n > 0);
    assert.equal(a.isWon, true);
    assert.equal(last.wins, true);
    assert.equal(last.fanfare, 'win');
    assert.deepEqual(a.undo(), { ok: true, steps: [] }); // a won board takes no more moves
    assert.equal(a.canUndo, false);
    const w = a.recordWin();
    assert.equal(w.stars, 3);
    assert.equal(w.newBestScore, true);
    assert.equal(w.moves, a.engine.moves);
    assert.equal(w.scoreText, String(a.engine.score));
    assert.equal(a.recordWin(), null); // once per deal
    assert.equal(stats.saves.at(-1).games_won, 1);
    assert.equal(a.save(), null); // a won board has no save
  });

  test('the skip finishes at once and wins', () => {
    let a, outcome;
    for (const deal of K1) {
      ({ a } = fresh());
      a.dealNormal(deal, { drawMode: 1 });
      outcome = playLine(a, deal.line, [], { stopForAuto: true });
      if (outcome === 'auto') break;
    }
    const p = a.autoSkip();
    assert.deepEqual(p.steps.map((s) => [s.kind, s.wins, s.fanfare]), [['auto', true, 'win']]);
    applyPlan(a, p);
    assert.equal(a.isWon, true);
    assert.equal(a.vm().piles.slice(2, 6).every((f) => f.cards.length === 13), true);
  });

  test('player foundation moves climb the ladder within 2.5 s and start again after a pause', () => {
    const { a, now } = fresh();
    a.dealNormal(K1[0], { drawMode: 1 });
    const g = a.engine;
    // a position with four aces on the columns (set up through the engine)
    for (const p of [g.stockPile, g.wastePile, ...g.foundationPiles, ...g.tableauPiles]) p.clear();
    [0, 13, 26, 39].forEach((id, i) => g.tableauPiles[i].addCard(new PlayingCard((id / 13) | 0, 0, true)));
    const pitch = (ref) => {
      const p = a.tap(ref, 0);
      assert.equal(p.steps[0].kind, 'toFoundation');
      applyPlan(a, p);
      return p.steps[0].pitchStep;
    };
    assert.equal(pitch('t0'), 0);
    now.advance(1000);
    assert.equal(pitch('t1'), 1);
    now.advance(3000);
    assert.equal(pitch('t2'), 0);
  });

  test('an invalid tap declines (shake + invalid sound) and costs a star', () => {
    let a, inv = null;
    for (const deal of K1) {
      ({ a } = fresh());
      a.dealNormal(deal, { drawMode: 1 });
      inv = a.vm().piles.slice(6).find((p) => !a.tap(p.ref, p.cards.length - 1).ok);
      if (inv) break;
    }
    assert.ok(inv);
    assert.deepEqual(a.tap(inv.ref, inv.cards.length - 1), { ok: false, steps: [], sound: 'invalid', haptic: 'invalidMove' });
    assert.deepEqual(a.tap('t3', 0), { ok: true, steps: [] }); // a face-down card is not tappable
    assert.deepEqual(a.tap('f0', -1), { ok: true, steps: [] }); // an empty pile does nothing
    playLine(a, a.dealInfo.line);
    assert.equal(a.isWon, true);
    assert.equal(a.recordWin().stars, 2);
  });

  test('hints: the Hint button (free repeat) and the idle nudge (4 quiet ticks, at most 3)', () => {
    const { a } = fresh();
    a.dealNormal(K1[4], { drawMode: 1 });
    const h = a.hint();
    assert.ok(h);
    assert.equal(h.sound, 'hint');
    assert.ok(['move', 'draw', 'recycle'].includes(h.kind));
    assert.ok(h.cards.length >= 1);
    a.hint();
    assert.equal(JSON.parse(a.save()).state.hintCountThisGame, 1);
    assert.equal(a.idleHintDelayMs, 2000);
    const seen = [];
    for (let i = 0; i < 20; i++) seen.push(a.idleHint() ? 1 : 0);
    assert.equal(seen.join(''), '00001000100010000000');
    assert.equal(a.idleHint({ autoHintEnabled: false }), null);
  });

  test('save → load round trip: the same board, HUD and play; refusals', () => {
    const { a } = fresh();
    a.dealNormal(K1[5], { drawMode: 1, scoringMode: 1 });
    for (let i = 0; i < 5; i++) applyPlan(a, a.stock());
    applyPlan(a, a.undo());
    a.tick();
    const str = a.save();
    const { a: b, stats } = fresh();
    assert.equal(b.load(str, { mode: 'normal' }), true);
    assert.equal(stats.saves.length, 0); // resuming records nothing
    assert.equal(JSON.stringify(b.vm()), JSON.stringify(a.vm()));
    assert.deepEqual(b.hud(), a.hud());
    assert.deepEqual(b.dealInfo, a.dealInfo);
    assert.deepEqual(b.options, a.options);
    assert.equal(b.save(), str);
    applyPlan(a, a.redo());
    applyPlan(b, b.redo());
    applyPlan(a, a.stock());
    applyPlan(b, b.stock());
    assert.equal(JSON.stringify(b.vm()), JSON.stringify(a.vm()));
    assert.equal(b.load(str, { mode: 'daily', dateSeed: 20261217 }), false); // a normal save is not a daily
    assert.equal(b.load('{bad', { mode: 'normal' }), false);
    assert.equal(b.load(str.replace('"klondike"', '"spider"'), { mode: 'normal' }), false);
  });

  test('dailies: Draw 1, Standard score, only today\'s save resumes', () => {
    const { a } = fresh();
    a.dealDaily({ seed: K1[6].seed, layout: K1[6].layout }, { dateSeed: 20261217 });
    assert.equal(a.mode, 'daily');
    assert.equal(a.options.drawMode, 1);
    assert.equal(a.showMeHowOffered(), false);
    a.setScoring({ scoringMode: 2, vegasBank: 500 });
    assert.equal(a.hud().items[0].value, '0');
    assert.equal(a.hud().modeLine, 'daily');
    const str = a.save();
    const { a: b } = fresh();
    assert.equal(b.load(str, { mode: 'daily', dateSeed: 20261218 }), false);
    assert.throws(() => b.load(str, { mode: 'daily' }), /dateSeed/);
    assert.equal(b.load(str, { mode: 'daily', dateSeed: 20261217 }), true);
    assert.equal(a.abandon(), false); // a daily has no New Game
  });

  test('Vegas: money in the HUD, settled into the cumulative bank once when the deal is abandoned', () => {
    const { a } = fresh();
    a.dealNormal(K1[7], { drawMode: 1, scoringMode: 1 });
    assert.equal(a.hud().items[0].value, '-$52');
    a.setScoring({ scoringMode: 2, vegasBank: 100 });
    assert.equal(a.hud().items[0].value, '$48');
    assert.equal(a.abandon(), true);
    assert.equal(a.vegasBank, 48);
    assert.equal(a.abandon(), false); // idempotent
    a.dealNormal(K1[8], { drawMode: 1, scoringMode: 2 });
    assert.equal(a.hud().items[0].value, '-$4');
    // a page reload: a new adapter resumes the save with the settings' bank
    const str = a.save();
    const { a: b } = fresh();
    assert.equal(b.load(str, { mode: 'normal', vegasBank: 48, scoringMode: 2 }), true);
    assert.equal(b.hud().items[0].value, '-$4');
    assert.equal(b.abandon(), true);
    assert.equal(b.vegasBank, -4);
  });

  test('a New Game during a demo leaves no demo flag behind: the next real win records', () => {
    const { a } = fresh();
    a.dealNormal(K1[12], { drawMode: 1 });
    a.beginReplay();
    applyPlan(a, a.replayPlan(a.replayLine()[0]));
    a.abandon();
    a.dealNormal(K1[13], { drawMode: 1 });
    assert.equal(a.isReplaying, false);
    assert.deepEqual(a.autoSkip(), { ok: true, steps: [] }); // the skip needs an auto-completable board
    playLine(a, a.replayLine());
    assert.equal(a.isWon, true);
    assert.ok(a.recordWin());
  });

  test('statistics calls in the app\'s order: start, abandon loss, restart loss (no new start), daily restart start', () => {
    const { a, stats } = fresh();
    a.dealNormal(K1[9], { drawMode: 1 });
    applyPlan(a, a.stock());
    a.abandon();
    a.dealNormal(K1[10], { drawMode: 1 });
    applyPlan(a, a.stock());
    applyPlan(a, a.restart());
    const seq = stats.saves.map((s) => `${s.total_games_played}:${s.recent_game_results}`);
    assert.deepEqual(seq, ['1:[]', '1:[false]', '2:[false]', '2:[false,false]']);
    a.dealDaily({ seed: K1[11].seed, layout: K1[11].layout }, { dateSeed: 20261217 });
    applyPlan(a, a.stock());
    applyPlan(a, a.restart());
    const last = stats.saves.at(-1);
    assert.equal(last.total_games_played, 4); // the daily's start and its restart's start
    assert.equal(last.current_win_streak, 0);
    assert.equal(a.stats().totalGamesPlayed, 4);
    a.resetStats();
    assert.equal(stats.saves.at(-1).total_games_played, 0);
  });
});
