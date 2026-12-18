// Web Solitaire: checks for the bugs the four reviews found (2026-12-17), run inside the page
// by _tools/solitaire-check.mjs. Returns { log }; throws nothing.
async function selftest(game) {
  const S = window.__sol; const g = S.game; const log = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await wait(40); } return false; };
  const ok = (name, cond, extra) => log.push([cond ? 'PASS' : 'FAIL', name, extra ?? '']);
  const settle = async () => { await wait(30); await g.table.settled(); await until(() => !g.busy, 5000); };
  // every sound the controller asks for, in order
  const heard = [];
  const play0 = g.sound.play.bind(g.sound);
  g.sound.play = (name, o) => { heard.push(name); return play0(name, o); };
  const fr0 = g.sound.foundationRun?.bind(g.sound);
  if (fr0) g.sound.foundationRun = () => { heard.push('foundationRun'); return fr0(); };
  const moveSome = async (n) => {
    for (let i = 0; i < n; i++) {
      const h = g.a.hint();
      if (h && h.cards && h.cards.length && h.cards[0].ref !== 'stock') g.tap(h.cards[0].ref, h.cards[0].index); else g.stock();
      await settle();
    }
  };
  /** Plays the deal's line as player moves until auto-complete can take over (or the win). */
  const playLine = async (line) => {
    for (const e of line) {
      if ((game === 'klondike' && g.a.shouldStartAutoComplete()) || (game === 'freecell' && g.a.isReplayEndgame())) return 'auto';
      const p = g.a.replayPlan(e);
      if (p.steps && p.steps.length) await g._run(p, 'move');
      if (g.a.isWon) return 'won';
    }
    return g.a.isWon ? 'won' : 'end';
  };
  const victory = () => document.querySelector('.kv-vgroup');
  try {
    S.settings.set({ animationSpeed: 2 });
    await until(() => g.a && g.clockOn);
    await moveSome(4);
    const recent0 = [...(g.stats(game).recentResults || [])];
    const moves0 = g._moves();

    // 1. opening today's daily records no loss for the saved normal game
    S.goHome(); await wait(100);
    await S.openGame(game, 'daily'); await until(() => g.clockOn, 8000);
    ok('daily opened', g.a.mode === 'daily');
    ok('&daily in the address', /[?&]daily/.test(location.search), location.search);
    ok('no result recorded for the normal save', (g.stats(game).recentResults || []).length === recent0.length,
      JSON.stringify({ before: recent0, after: g.stats(game).recentResults }));
    S.goHome(); await wait(100);
    await S.openGame(game, 'normal'); await until(() => g.clockOn, 8000);
    ok('normal resumed with its moves', g._moves() === moves0, `${g._moves()} vs ${moves0}`);

    // 1b. the page hidden mid-move (mobile): the save is the board the player sees, move included
    {
      const h = g.a.hint();
      if (h && h.cards && h.cards.length && h.cards[0].ref !== 'stock') g.tap(h.cards[0].ref, h.cards[0].index); else g.stock();
      window.dispatchEvent(new Event('pagehide'));
      ok('pagehide mid-move saves the move', g.savedMoves(game, 'normal') === g._moves() && (() => {
        const str = S.store.get(`save.${game}.normal`, null); return typeof str === 'string';
      })(), `saved ${g.savedMoves(game, 'normal')} vs live ${g._moves()}`);
      await settle();
    }

    // 2. undo / redo play only their own sound
    await moveSome(1);
    heard.length = 0;
    g.undo(); await settle(); await wait(400);
    ok('undo plays only "undo"', heard.length >= 1 && heard.every((n) => n === 'undo'), heard.join(','));
    heard.length = 0;
    g.redo(); await settle(); await wait(400);
    ok('redo plays only "undo"', heard.length >= 1 && heard.every((n) => n === 'undo'), heard.join(','));

    // 3. Show Me How: Stop pauses; Restart from the paused demo restarts with no demo moves
    if (g.showMeHowOffered) {
      const p = g.showMeHow();
      await until(() => g.replay && !g.busy, 8000); await wait(1200);
      const h = g._chipHandlers();
      h.pause();
      ok('Stop pauses the demo', !!g.replay && g.replay.paused);
      h.restart();
      await p;
      ok('Restart from the paused demo: demo over, deal restarted', !g.replay && g._moves() === 0 && !g.a.isWon, `moves ${g._moves()}`);
      // leave mid-demo: the save is the restarted deal, never the demo's board
      const p2 = g.showMeHow();
      await until(() => g.replay && !g.busy, 8000); await wait(1500);
      S.goHome(); await wait(200);
      await p2.catch(() => {});
      ok('leaving mid-demo keeps the restarted deal', g.savedMoves(game, 'normal') === 0, `savedMoves ${g.savedMoves(game, 'normal')}`);
      await S.openGame(game, 'normal'); await until(() => g.clockOn, 8000);
      ok('reopened after the demo: the player\'s 0-move deal', !g.replay && g._moves() === 0, `moves ${g._moves()}`);
    }

    // 4. Klondike: the Vegas Cumulative bank survives a Restart
    if (game === 'klondike') {
      S.settings.set({ klondikeScoringMode: 2, vegasBank: 0 });
      await g.newGame('klondike', 'normal'); await until(() => g.clockOn, 8000);
      g.stock(); await settle();
      await g.restart(); await wait(50);
      ok('Vegas bank persisted after Restart', S.settings.get('vegasBank') === g.a.vegasBank && g.a.vegasBank !== 0, `${S.settings.get('vegasBank')} vs ${g.a.vegasBank}`);
      g.stock(); await settle();
      const r = g.restart(); S.goHome(); await r; await wait(100);
      ok('Vegas bank kept when leaving during the re-deal', S.settings.get('vegasBank') === g.a.vegasBank, `${S.settings.get('vegasBank')} vs ${g.a.vegasBank}`);
      await S.openGame('klondike', 'normal'); await until(() => g.clockOn, 8000);
      S.settings.set({ klondikeScoringMode: 0, vegasBank: 0 });
      await g.newGame('klondike', 'normal'); await until(() => g.clockOn, 8000);
    }

    // 5. a win: auto-complete + Skip plays one fanfare, no burst; Victory; the gear does nothing under it;
    //    switching game closes it
    const line = g.a.replayLine();
    if (line) {
      if (g._moves() > 0) { await g.restart(); await settle(); }
      const how = await playLine(line);
      heard.length = 0;
      if (how === 'auto') {
        const run = g.autoComplete();
        await until(() => !!g.auto, 3000); await wait(700);
        const atSkip = heard.length;
        g.skipAuto();
        await run; await until(() => g.a.isWon, 8000); await wait(900);
        const wins = heard.filter((n) => n === 'win').length;
        // after Skip: at most the cards already in the air land with their note, then the fanfare
        const after = heard.slice(atSkip).filter((n) => n === 'foundation' || n === 'foundationRun').length;
        ok('Skip: one fanfare', wins === 1, heard.join(','));
        ok('Skip: no burst of notes after it', after <= 3, `${after} notes after Skip: ${heard.slice(atSkip).join(',')}`);
      } else {
        g._afterPlayer({});
      }
      ok('won', g.a.isWon);
      if (await until(() => g.celebrating && !victory(), 4000)) {
        document.getElementById('btn-settings')?.click();
        await wait(300);
        ok('the gear opens nothing during the celebration', document.querySelectorAll('.kv-layer').length === 0);
      }
      ok('Victory panel', await until(() => !!victory(), 15000));
      ok('only the Victory panel is open', document.querySelectorAll('.kv-layer').length === 1, `${document.querySelectorAll('.kv-layer').length} layers`);
      const layers0 = document.querySelectorAll('.kv-layer').length;
      document.getElementById('btn-settings')?.click();
      await wait(500);
      ok('the gear opens nothing under the Victory panel', document.querySelectorAll('.kv-layer').length === layers0);
      const other = game === 'spider' ? 'freecell' : 'spider';
      await S.openGame(other, 'normal'); await wait(900);
      ok('switching game closes the Victory panel', !victory());
      S.goHome(); await wait(100);
      await S.openGame(game, 'normal'); await until(() => g.clockOn, 8000);
    }

    // 6. leaving during the winning move still records the win, and shows no panel over Home
    const line2 = g.a.replayLine();
    if (line2) {
      const won0 = g.stats(game).gamesWon;
      let last = null;
      for (const e of line2) {
        const p = g.a.replayPlan(e);
        if (!p.steps || !p.steps.length) continue;
        // the winning move: made as a player's tap (the hint's move), then leave at once
        const wins = p.steps.some((s) => s.wins || s.fanfare);
        if (wins) {
          const h = g.a.hint();
          if (h && h.cards && h.cards.length) { g.tap(h.cards[0].ref, h.cards[0].index); last = g.table.settled(); }
          else last = g._run(p, 'move');
          S.goHome();
          break;
        }
        await g._run(p, 'move');
        if (g.a.isWon) break;
      }
      await (last || Promise.resolve()); await wait(1500);
      if (last) {
        ok('a win during the flight is recorded', g.stats(game).gamesWon === won0 + 1, `${won0} → ${g.stats(game).gamesWon}`);
        ok('no Victory panel over Home', !victory() && document.getElementById('stage').dataset.screen === 'home');
      } else {
        ok('found a winning step to interrupt', false, 'no step flagged wins/fanfare');
      }
    }

    // 6b. Spider: hidden right after a move that completes a run — the run still goes home in the save
    if (game === 'spider') {
      await g.newGame('spider', 'normal'); await until(() => g.clockOn, 8000);
      const line3 = g.a.replayLine();
      let tested = false;
      for (const e of line3) {
        const p = g.a.replayPlan(e);
        if (!p.steps || !p.steps.length) continue;
        if (p.steps.some((s) => s.kind === 'runHome') && !p.steps.some((s) => s.wins)) {
          const done0 = g.a.vm().doneCount || 0;
          g._run(p, 'move');
          window.dispatchEvent(new Event('pagehide'));
          const done1 = g.a.vm().doneCount || 0;
          ok('pagehide after a run-completing move: the run went home', done1 === done0 + 1, `${done0} → ${done1}`);
          ok('...and the save matches the board', g.savedMoves('spider', 'normal') === g._moves(), `${g.savedMoves('spider', 'normal')} vs ${g._moves()}`);
          tested = true;
          await settle();
          break;
        }
        await g._run(p, 'move');
      }
      if (!tested) ok('found a run-completing move', false);
    }

    // 7. a full daily win: streak, completed, gold Home (no New Game)
    if (game === 'klondike') {
      const deal = (await (await fetch('../../play/solitaire/data/bank/k1/000.json'.replace('../../', '/'))).json()).deals[3];
      await S.openGame('klondike', 'daily'); await until(() => g.clockOn, 8000);
      // the test plays a bank deal as today's daily (dailies carry no Show Me How line)
      g.a.dealDaily({ seed: deal.seed, layout: deal.layout }, { dateSeed: Number(S.daily.today()) });
      await g.table.render(g.a.vm(), { cause: 'load' });
      const how = await playLine(deal.line);
      if (how === 'auto') { await g.autoComplete(); await until(() => g.a.isWon, 15000); } else g._afterPlayer({});
      ok('daily won', g.a.isWon && g.a.mode === 'daily');
      ok('daily marked completed with a streak', S.daily.status('klondike', false) === 'won' && S.daily.streak('klondike') >= 1);
      ok('daily Victory panel', await until(() => !!victory(), 15000));
      const txt = victory()?.textContent || '';
      ok('daily Victory has no New Game (Home is the gold action)', !/New Game/.test(txt), txt.slice(0, 80));
    }
  } catch (e) { log.push(['FAIL', 'exception', String(e && e.stack || e)]); }
  return { log };
}
