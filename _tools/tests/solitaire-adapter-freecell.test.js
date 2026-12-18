// Tests for the FreeCell game adapter (play/solitaire/js/app/adapters/freecell.js):
// real bank deals, plans applied step by step with the VM checked against the
// engine after each step, the app's input guards, sounds, auto-complete, Show
// Me How through replayPlan, save→load, and the stats calls in the app's order.
// Run: node --test _tools/tests/solitaire-*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAdapter, SOUNDS } from '../../play/solitaire/js/app/adapters/freecell.js';
import { resolveSolutionMove } from '../../play/solitaire/js/engine/freecell-scene.js';

// Real deals: the shipped bank.
const BANK_PATHS = [
  fileURLToPath(new URL('../../play/solitaire/data/bank/fc/000.json', import.meta.url)),
];
const bankPath = BANK_PATHS.find((p) => existsSync(p));
assert.ok(bankPath, `no FreeCell bank chunk found at ${BANK_PATHS.join(' or ')}`);
const DEALS = JSON.parse(readFileSync(bankPath, 'utf8')).deals;

const REFS = ['c0', 'c1', 'c2', 'c3', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'];

/** A clock the test moves by hand. */
function clock(start = new Date(2026, 11, 17, 9, 0, 0)) {
  let t = start.getTime();
  const now = () => new Date(t);
  now.advance = (ms) => { t += ms; };
  return now;
}

/** The stats store: what the adapter saved, in order. */
function statsStore(initial = null) {
  return {
    data: initial, saves: [],
    load() { return this.data; },
    save(json) { this.data = json; this.saves.push(json); },
  };
}

function make({ deal = DEALS[0], daily = null } = {}) {
  const now = clock();
  const store = statsStore();
  const calls = [];
  const names = { dailyAttemptStarted: 'attempt', dailyChallengeFailed: 'failed', dailyChallengeCompleted: 'complete' };
  const a = createAdapter({
    now, stats: store,
    events: (name, data) => calls.push(data ? `${names[name]}:${data.moves}` : names[name]),
  });
  if (daily) a.dealDaily(deal, { dateSeed: daily });
  else a.dealNormal(deal);
  return { a, now, store, calls };
}

/** The VM shows exactly the engine's piles. */
function assertVm(a, msg = '') {
  const vm = a.vm();
  const s = a.state;
  const piles = [...s.freeCellPiles, ...s.foundationPiles, ...s.tableauPiles];
  assert.deepEqual(vm.piles.map((p) => p.ref), REFS, msg);
  assert.equal(vm.game, 'freecell');
  vm.piles.forEach((p, i) => {
    assert.equal(p.kind, { c: 'cell', f: 'foundation', t: 'tableau' }[p.ref[0]]);
    assert.deepEqual(p.cards.map((c) => [c.id, c.up]), piles[i].cards.map((c) => [c.id, c.isFlipped]), `${msg} ${p.ref}`);
  });
}

/** Applies a plan's steps in order, checking the VM after each. */
function run(a, plan, msg = '') {
  for (const step of plan.steps) {
    step.apply();
    assertVm(a, msg);
  }
  return plan;
}

/** Where a solver move starts and lands, as refs (what a player would drag). */
function asDrop(a, entry) {
  const step = resolveSolutionMove(a.state, entry);
  assert.ok(step, 'line move resolves');
  const fromRef = refOf(a, step.source);
  return { fromRef, index: step.source.cards.indexOf(step.cards[0]), toRef: refOf(a, step.dest) };
}
function refOf(a, pile) {
  const s = a.state;
  for (const [p, list] of [['c', s.freeCellPiles], ['f', s.foundationPiles], ['t', s.tableauPiles]]) {
    const i = list.indexOf(pile);
    if (i >= 0) return `${p}${i}`;
  }
  return null;
}

/** Plays a deal's line as the PLAYER (drops), then auto-completes like the scene. */
function playToWin(a, line) {
  for (const entry of line) {
    if (a.isWon) break;
    if (a.shouldStartAutoComplete()) break;
    const { fromRef, index, toRef } = asDrop(a, entry);
    assert.equal(a.canDrop(fromRef, index, toRef), true);
    const plan = a.drop(fromRef, index, toRef);
    assert.equal(plan.ok, true);
    run(a, plan);
  }
  while (!a.isWon) {
    const plan = a.autoStep();
    assert.equal(plan.steps.length, 1, 'cascade keeps going until the win');
    run(a, plan);
  }
}

describe('deal and view', () => {
  test('a bank deal: VM, HUD, game started once', () => {
    const { a, store } = make();
    assertVm(a, 'deal');
    assert.equal(a.game, 'freecell');
    assert.equal(a.mode, 'normal');
    assert.deepEqual(a.dealInfo, { seed: DEALS[0].seed, line: DEALS[0].line, flavour: 'fc' });
    assert.deepEqual(a.vm().piles.find((p) => p.ref === 't0').cards.length, 7);
    const hud = a.hud();
    assert.deepEqual(hud.items.map((i) => [i.key, i.labelKey, i.value, i.side]),
      [['score', 'score', '0', 'left'], ['moves', 'hudMoves', '0', 'right'], ['maxMove', 'hudMaxMove', '5', 'right']]);
    assert.equal(hud.items[2].warn, false);
    assert.equal(hud.seconds, 0);
    assert.equal(hud.timeText, '0:00');
    assert.equal(hud.modeLine, null);
    assert.equal(store.data.fc_total_games_played, 1);
    for (let i = 0; i < 65; i++) a.tick();
    assert.equal(a.hud().seconds, 65);
    assert.equal(a.hud().timeText, '1:05');
    assert.equal(createAdapter().save(), null, 'nothing dealt, nothing to save');
    assert.deepEqual(a.stock(), { ok: false, ignored: true, steps: [] });
  });

  test('dimmed cards are marked in the VM', () => {
    const { a } = make();
    const dimmed = a.state.getDimmedCards();
    const flagged = a.vm().piles.flatMap((p) => p.cards.filter((c) => c.dim).map((c) => c.id));
    assert.equal(flagged.length, dimmed.size);
  });
});

describe('plans', () => {
  test('nothing changes until apply(); then the move, its sound and the pitch ladder', () => {
    const { a, now } = make();
    const before = JSON.stringify(a.vm());
    // the line's first move as a drop
    const d = asDrop(a, DEALS[0].line[0]);
    const plan = a.drop(d.fromRef, d.index, d.toRef);
    assert.equal(plan.ok, true);
    assert.equal(plan.steps.length, 1);
    assert.equal(JSON.stringify(a.vm()), before, 'not applied yet');
    const step = plan.steps[0];
    run(a, plan);
    assert.equal(step.applied, true);
    assert.equal(a.state.moves, 1);
    assert.ok(['move', 'toFoundation'].includes(step.kind));
    assert.equal(step.sound, step.kind === 'toFoundation' ? 'foundation' : (step.move.ids.length === 1 ? 'place' : 'placeStack'));
    step.apply();
    assert.equal(a.state.moves, 1, 'apply() twice does nothing');
    assert.equal(now().getFullYear(), 2026);
  });

  test('the cascade climbs the pitch ladder; a King ends the phrase; a pause starts it again', () => {
    const { a, now } = make();
    const line = DEALS[0].line;
    let i = 0;
    while (!a.shouldStartAutoComplete()) {
      const d = asDrop(a, line[i++]);
      run(a, a.drop(d.fromRef, d.index, d.toRef));
    }
    now.advance(5000);
    let expected = 0;
    let steps = 0;
    while (!a.isWon) {
      const plan = a.autoStep();
      const step = plan.steps[0];
      assert.equal(step.kind, 'auto');
      assert.equal(step.sound, 'foundation');
      assert.equal(step.pitchStep, Math.min(expected, 7), `card ${steps} (the ladder has 8 notes)`);
      assert.equal(step.wins, a.state.foundationPiles.reduce((n, f) => n + f.length, 0) === 51);
      run(a, plan);
      const king = step.move.ids[0] % 13 === 12;
      expected = king ? 0 : expected + 1;
      now.advance(150);
      steps++;
    }
    assert.equal(a.autoStep().steps.length, 0);
    assert.ok(steps > 4);
    assert.deepEqual(a.autoStep(), { ok: true, steps: [] }, 'finished');
    // the player's own moves: within 2.5 s the run continues, after a pause it restarts
    const b = make({ deal: DEALS[7] }).a;
    const home = [];
    for (const entry of DEALS[7].line) {
      if (b.shouldStartAutoComplete() || b.isWon) break;
      const d = asDrop(b, entry);
      const plan = run(b, b.drop(d.fromRef, d.index, d.toRef));
      home.push(plan.steps[0].kind === 'toFoundation' ? plan.steps[0].pitchStep : null);
    }
    // the clock never moved: consecutive homes climb, any other move resets
    let run_ = -1;
    for (const p of home) {
      if (p === null) { run_ = -1; continue; }
      run_++;
      assert.equal(p, Math.min(run_, 7));
    }
    assert.ok(home.some((p) => p != null && p > 0), 'a run of two or more homes happened');
  });

  test('a declined tap counts against the stars', () => {
    const { a } = make({ deal: DEALS[8] });
    const plan = a.tap('t0', 0); // the whole first column is not a run
    assert.equal(plan.ok, false);
    assert.equal(plan.ignored, undefined);
    assert.ok(plan.failure);
    assert.deepEqual(plan.shake, { ref: 't0', index: 0 });
    playToWin(a, DEALS[8].line);
    assert.equal(a.recordWin().stars, 2);
  });

  test('a tap with nowhere to go: decline + reason + shake', () => {
    const { a } = make();
    // fill all four cells from column tops by tapping
    let taps = 0;
    for (let col = 0; col < 8 && a.state.freeCellPiles.some((p) => p.isEmpty); col++) {
      const t = a.state.tableauPiles[col];
      const plan = a.tap(`t${col}`, t.length - 1);
      if (plan.ok && plan.steps[0].move.to.startsWith('c')) { run(a, plan); taps++; }
    }
    assert.ok(taps > 0);
    // a card under the top that cannot move as a run
    let decline = null;
    for (let col = 0; col < 8 && decline == null; col++) {
      const t = a.state.tableauPiles[col];
      for (let i = 0; i < t.length - 1; i++) {
        const plan = a.tap(`t${col}`, i);
        if (!plan.ok && !plan.ignored) { decline = plan; break; }
      }
    }
    assert.ok(decline, 'found a refused tap');
    assert.deepEqual(decline.steps, []);
    assert.ok(decline.failure.messageKey.startsWith('moveFailure'));
    assert.ok(decline.shake.ref.startsWith('t'));
    assert.equal(SOUNDS.decline, 'invalid');
  });

  test('drops: the gold-glow rule, the magnet never takes a free cell, bare felt declines quietly', () => {
    const { a } = make();
    const t0 = a.state.tableauPiles[0];
    const top = t0.length - 1;
    assert.equal(a.canDrag('t0', top), true);
    assert.equal(a.canDrag('t0', 0), true, 'any face-up column card lifts its run');
    assert.equal(a.canDrag('c0', 0), false, 'empty cell');
    assert.equal(a.canDrop('t0', top, 'c0'), true);
    assert.equal(a.canDrop('t0', top, 'c0', { magnet: true }), false);
    assert.equal(a.canDrop('t0', top, 't0'), false);
    const felt = a.drop('t0', top, null);
    assert.deepEqual([felt.ok, felt.ignored, felt.failure, felt.steps.length], [false, undefined, null, 0]);
    assert.equal(a.flickTarget('t0', top), a.state.tableauPiles[0].topCard.rank === 0 ? 'f0' : null);
  });

  test('no cascade on a board that cannot finish; no skip without one', () => {
    const { a } = make();
    assert.equal(a.shouldStartAutoComplete(), false);
    assert.equal(a.startAutoComplete(), false);
    assert.deepEqual(a.autoStep(), { ok: true, steps: [] });
    assert.equal(a.isAutoCompleting, false);
    assert.equal(a.autoSkip().ignored, true);
    assert.equal(a.isWon, false);
  });

  test('undo / redo: plans, counters, refused on a won board', () => {
    const { a } = make();
    const d = asDrop(a, DEALS[0].line[0]);
    run(a, a.drop(d.fromRef, d.index, d.toRef));
    const vmAfter = JSON.stringify(a.vm());
    assert.equal(a.canUndo, true);
    const u = a.undo();
    assert.deepEqual([u.steps[0].kind, u.steps[0].sound], ['undo', 'undo']);
    run(a, u);
    assert.equal(a.state.moves, 2, 'undo counts as a move, like the app');
    assert.equal(a.canRedo, true);
    const r = a.redo();
    assert.deepEqual([r.steps[0].kind, r.steps[0].sound], ['redo', 'undo']);
    run(a, r);
    assert.equal(JSON.stringify(a.vm()), vmAfter);
  });
});

describe('a player win, auto-complete and the stats', () => {
  test('the line played as drops reaches the cascade; the win records once', () => {
    const { a, store } = make();
    playToWin(a, DEALS[0].line);
    assert.equal(a.isWon, true);
    // a won board takes nothing
    assert.equal(a.tap('f0', a.state.foundationPiles[0].length - 1).ignored, true);
    assert.equal(a.undo().ignored, true);
    assert.equal(a.canUndo, false);
    assert.equal(a.drop('f0', 12, 't0').ignored, true);
    assert.equal(a.hint(), null);
    assert.equal(a.hintStatus, 'ignored');
    assert.equal(a.save(), null, 'a won board has no save');
    const win = a.recordWin();
    assert.equal(win.stars, 3);
    assert.equal(win.newBestScore, true);
    assert.equal(win.newBestTime, false, 'no best time for 0 s');
    assert.equal(win.scoreText, `${a.state.score}`);
    assert.equal(a.recordWin(), null, 'once per deal');
    assert.equal(store.data.fc_games_won, 1);
    assert.equal(store.data.fc_current_win_streak, 1);
    assert.equal(a.stats().bestScore, win.score);
  });

  test('the cascade only after a player move; undo stops it; the skip', () => {
    const { a } = make();
    const line = DEALS[0].line;
    let i = 0;
    while (!a.shouldStartAutoComplete()) {
      const d = asDrop(a, line[i++]);
      run(a, a.drop(d.fromRef, d.index, d.toRef));
    }
    // undo then redo: the board can finish but no player move armed the check
    run(a, a.undo());
    run(a, a.redo());
    assert.equal(a.state.canAutoComplete(), true);
    assert.equal(a.shouldStartAutoComplete(), false, 'not after undo/redo');
    // the player taps a card home: the check is armed again
    const home = a.state.tableauPiles.findIndex((p) => p.isNotEmpty &&
      a.state.foundationPiles.some((f) => f.canAcceptCard(p.topCard)));
    if (home >= 0) {
      const tp = a.tap(`t${home}`, a.state.tableauPiles[home].length - 1);
      assert.equal(tp.steps[0].kind, 'toFoundation');
      run(a, tp);
    } else {
      const cell = a.state.freeCellPiles.findIndex((p) => p.isNotEmpty);
      run(a, a.tap(`c${cell}`, 0));
    }
    if (!a.isWon) assert.equal(a.shouldStartAutoComplete(), true, 'armed by a player move');
    assert.equal(a.startAutoComplete(), true);
    assert.equal(a.tap('t0', Math.max(0, a.state.tableauPiles[0].length - 1)).ignored, true, 'locked during the start delay');
    const step0 = a.autoStep();
    run(a, step0);
    assert.equal(a.isAutoCompleting, true);
    assert.equal(step0.steps[0].sound, 'foundation');
    assert.equal(a.tap('t0', Math.max(0, a.state.tableauPiles[0].length - 1)).ignored, true, 'no taps while it runs');
    run(a, a.undo());
    assert.equal(a.isAutoCompleting, false, 'undo stops the cascade');
    run(a, a.autoStep());
    const skip = a.autoSkip();
    assert.equal(skip.ok, true);
    run(a, skip);
    assert.equal(a.isWon, true);
    assert.deepEqual([skip.steps[0].fanfare, skip.steps[0].wins], ['win', true]);
    const win = a.recordWin();
    assert.equal(win.stars, 2, 'an undo costs the clean star');
  });

  test('stats calls in the app\'s order: start, abandon, restart, daily', () => {
    const { a, store, calls } = make();
    const results = () => store.data.fc_recent_game_results;
    assert.equal(store.data.fc_total_games_played, 1);
    // play a move, then New Game: the unfinished game is lost, then started
    const d = asDrop(a, DEALS[0].line[0]);
    run(a, a.drop(d.fromRef, d.index, d.toRef));
    a.abandon();
    a.abandon();
    assert.deepEqual(results(), [false], 'abandon is idempotent');
    a.dealNormal(DEALS[1]);
    assert.deepEqual(results(), [false]);
    assert.equal(store.data.fc_total_games_played, 2);
    // restart a normal game: a loss, no new start
    run(a, a.restart());
    assert.deepEqual(results(), [false, false]);
    assert.equal(store.data.fc_total_games_played, 2);
    assert.equal(store.data.fc_current_win_streak, 0);
    // a daily: attempt then start; its restart is engagement-only + failed + a new attempt
    a.dealDaily(DEALS[2], { dateSeed: 20261217 });
    assert.equal(a.mode, 'daily');
    assert.equal(a.hud().modeLine, 'daily');
    assert.equal(a.showMeHowOffered(), false, 'no Show Me How on a daily');
    assert.deepEqual(calls, ['attempt']);
    assert.equal(store.data.fc_total_games_played, 3);
    run(a, a.restart());
    assert.deepEqual(calls, ['attempt', 'failed', 'attempt']);
    assert.equal(store.data.fc_total_games_played, 4);
    // a daily abandon records nothing (its save stays)
    a.abandon();
    assert.equal(results().length, 3);
    playToWin(a, DEALS[2].line);
    const win = a.recordWin();
    assert.equal(win.newBestScore, false, 'no bests on a daily');
    assert.deepEqual(calls.slice(-1), [`complete:${a.state.moves}`]);
    assert.equal(store.data.fc_games_won, 1);
    assert.equal(store.data.fc_best_score, 0, 'a daily win is engagement only');
    a.resetStats();
    assert.equal(store.data.fc_total_games_played, 0);
  });
});

describe('hints', () => {
  test('the Hint button: cards to pulse, message, free repeat; the idle hint after 15 s', () => {
    const { a, now } = make();
    const h = a.hint();
    assert.equal(a.hintStatus, 'shown');
    assert.ok(h.cards.length >= 1);
    assert.ok(h.messageKey.startsWith('hint'));
    assert.ok(REFS.includes(h.to));
    for (const c of h.cards) assert.ok(REFS.includes(c.ref) && c.index >= 0 && c.index < a.vm().piles.find((p) => p.ref === c.ref).cards.length);
    const dest = a.vm().piles.find((p) => p.ref === h.to);
    if (dest.cards.length) {
      assert.deepEqual(h.cards[h.cards.length - 1], { ref: h.to, index: dest.cards.length - 1 }, 'the card it goes onto pulses too');
    }
    // a second press with no move between is free (no count)
    a.hint();
    assert.equal(JSON.parse(a.save()).hintCountThisGame, 1);
    assert.equal(h.sound, 'hint');
    now.advance(15000);
    assert.equal(a.idleHint(), null, 'no idle hint while one is on show (and the timer does not re-arm)');
    a.clearHint();
    now.advance(20000);
    assert.equal(a.idleHint(), null, 'one shot per reset');
    // a tap restarts the timer; 15 s later the free hint shows, without counting
    const t = a.state.tableauPiles.findIndex((p) => p.length > 0);
    a.tap(`t${t}`, 0); // a refused tap still resets the timer
    now.advance(14999);
    assert.equal(a.idleHint(), null);
    now.advance(1);
    const idle = a.idleHint();
    assert.ok(idle != null && idle.messageKey.startsWith('hint'));
    assert.equal(JSON.parse(a.save()).hintCountThisGame, 1, 'the idle hint is free');
    assert.equal(a.idleHint({ autoHintEnabled: true }), null);
    assert.equal(a.idleHintDelayMs, 15000);
  });
});

describe('Show Me How', () => {
  test('a full line through replayPlan wins; the demo records nothing; the deal is handed back', () => {
    const { a, store } = make({ deal: DEALS[3] });
    assert.equal(a.showMeHowOffered(), true);
    // the player moves first, so the demo restarts the deal (and records the abandon)
    const d = asDrop(a, DEALS[3].line[0]);
    run(a, a.drop(d.fromRef, d.index, d.toRef));
    assert.equal(a.replayNeedsRestart(), true);
    const begin = a.beginReplay();
    assert.equal(begin.steps[0].kind, 'restart');
    run(a, begin);
    assert.equal(a.state.moves, 0);
    assert.deepEqual(store.data.fc_recent_game_results, [false]);
    assert.equal(a.isReplaying, true);
    // read-only during the demo
    assert.equal(a.tap('t0', a.state.tableauPiles[0].length - 1).ignored, true);
    assert.equal(a.canUndo, false);
    assert.equal(a.canDrag('t0', 0), false);
    const pitches = [];
    let n = 0;
    for (const entry of a.replayLine()) {
      const plan = a.replayPlan(entry);
      assert.equal(plan.ok, true, `move ${n}`);
      run(a, plan, `replay ${n}`);
      assert.equal(plan.steps[0].applied, true);
      if (plan.steps[0].kind === 'toFoundation') pitches.push(plan.steps[0].pitchStep);
      n++;
      assert.equal(a.shouldStartAutoComplete(), false, 'never during a replay');
      if (a.isWon) break;
    }
    assert.equal(n, DEALS[3].line.length);
    assert.equal(a.isWon, true);
    assert.equal(pitches[0], 0);
    assert.equal(a.recordWin(), null, 'a demo win is not the player\'s');
    const end = a.endReplay(true);
    run(a, end);
    assert.equal(a.isReplaying, false);
    assert.equal(a.isWon, false);
    assert.equal(a.state.moves, 0);
    assert.equal(store.data.fc_games_won, 0);
    assert.deepEqual(store.data.fc_recent_game_results, [false], 'the hand-back restart records nothing');
    assert.equal(a.replayNeedsRestart(), false);
  });

  test('every line in the chunk wins through replayPlan', () => {
    for (const deal of DEALS) {
      const { a } = make({ deal });
      run(a, a.beginReplay());
      for (const entry of deal.line) {
        const plan = a.replayPlan(entry);
        assert.equal(plan.ok, true, `seed ${deal.seed}`);
        for (const s of plan.steps) s.apply();
        if (a.isWon) break;
      }
      assert.equal(a.isWon, true, `seed ${deal.seed}`);
    }
  });

  test('a desync ends the demo cleanly; stop → restart records no second loss', () => {
    const { a, store } = make({ deal: DEALS[4] });
    run(a, a.beginReplay());
    const bad = DEALS[4].line[0].slice();
    bad[5] = (bad[5] + 1) % 52;
    assert.deepEqual(a.replayPlan(bad), { ok: false, steps: [], desync: true });
    run(a, a.replayPlan(DEALS[4].line[0]));
    run(a, a.stopReplayAndRestart());
    assert.equal(a.isReplaying, false);
    assert.equal(a.state.moves, 0);
    assert.equal(store.data.fc_recent_game_results.length, 0);
    assert.deepEqual(a.endReplay(false), { ok: true, steps: [] });
  });
});

describe('save and load', () => {
  test('round trip keeps the board, the counters and the deal info', () => {
    const { a } = make({ deal: DEALS[5] });
    for (const entry of DEALS[5].line.slice(0, 12)) {
      const d = asDrop(a, entry);
      run(a, a.drop(d.fromRef, d.index, d.toRef));
    }
    run(a, a.undo());
    a.hint();
    a.tick();
    const s = a.save();
    const data = JSON.parse(s);
    assert.equal(data.undoCountThisGame, 1);
    assert.equal(data.hintCountThisGame, 1);
    assert.deepEqual(data.web.dealInfo.line, DEALS[5].line);
    const b = createAdapter({ now: clock(), stats: statsStore() });
    assert.equal(b.load(s, { mode: 'normal' }), true);
    assertVm(b, 'loaded');
    assert.deepEqual(b.vm(), a.vm());
    assert.deepEqual(b.hud(), a.hud());
    assert.equal(b.showMeHowOffered(), true);
    assert.equal(b.save(), s);
    // undo used before the save: the win can't be clean
    for (const entry of DEALS[5].line.slice(11)) {
      if (b.isWon || b.shouldStartAutoComplete()) break;
      const d = asDrop(b, entry);
      run(b, b.drop(d.fromRef, d.index, d.toRef));
    }
    while (!b.isWon) run(b, b.autoStep());
    assert.equal(b.recordWin().stars, 2);
  });

  test('refusals: garbage, another day\'s daily', () => {
    const { a } = make({ deal: DEALS[6], daily: 20261217 });
    const s = a.save();
    const b = createAdapter({ now: clock(), stats: statsStore() });
    assert.equal(b.load('nope', { mode: 'normal' }), false);
    assert.equal(b.load(s, { mode: 'daily', dateSeed: 20261218 }), false);
    assert.equal(b.load(s, { mode: 'daily', dateSeed: 20261217 }), true);
    assert.equal(b.mode, 'daily');
    assert.equal(b.dealInfo.dateSeed, 20261217);
  });
});
