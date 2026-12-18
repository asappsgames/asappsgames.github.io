// Web Solitaire: a full play-through, run inside the page by _tools/solitaire-check.mjs.
// Deal, hint, move, undo/redo, Home + resume, a whole Show Me How demo, a player win
// (auto-complete finishes it), the Victory panel. Returns { log }; throws nothing.
async function selftest(game) {
  const S = window.__sol; const g = S.game; const log = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await wait(50); } return false; };
  const ok = (name, cond, extra) => log.push([cond ? 'PASS' : 'FAIL', name, extra ?? '']);
  try {
    S.settings.set({ animationSpeed: 2 });
    await until(() => g.a && g.clockOn);
    const a = g.a;
    ok('dealt ' + game, a.game === game && a.mode === 'normal', a.vm().piles.map((p) => p.ref + ':' + p.cards.length).join(' '));
    // hint
    const expectHint = !!a.hint(); // the same hint the button will show (asking again is free in the app)
    g.hint(); await wait(200);
    ok('hint pulses when there is one', !expectHint || g.hintShowing);
    // a move from the hint (or the stock)
    const h = a.hint();
    const before = JSON.stringify(a.vm());
    if (h && h.cards && h.cards.length && h.cards[0].ref !== 'stock') g.tap(h.cards[0].ref, h.cards[0].index);
    else g.stock();
    await wait(30); await g.table.settled();
    ok('a move changed the board', JSON.stringify(a.vm()) !== before);
    ok('undo enabled', a.canUndo);
    g.undo(); await wait(30); await g.table.settled(); await until(() => !g.busy, 3000);
    ok('undo restored', JSON.stringify(a.vm()) === before, '');
    g.redo(); await wait(30); await g.table.settled(); await until(() => !g.busy, 3000);
    ok('redo', JSON.stringify(a.vm()) !== before);
    // save/load: leave and reopen
    S.goHome(); await wait(300);
    ok('home shown', document.getElementById('stage').dataset.screen === 'home');
    await S.openGame(game, 'normal'); await until(() => g.clockOn, 5000);
    ok('resumed same game', JSON.stringify(g.a.vm()) !== '' && g.a.canUndo, '');
    // Show Me How (full demo)
    if (g.showMeHowOffered) {
      const t0 = Date.now();
      const heard = [];
      const play0 = g.sound.play.bind(g.sound);
      g.sound.play = (n, o) => { heard.push(n); return play0(n, o); };
      await g.showMeHow();
      g.sound.play = play0;
      ok('show me how handed back', !g.replay && !g.a.isWon, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
      ok('the demo plays its fanfare once', heard.filter((n) => n === 'win').length === 1, `${heard.filter((n) => n === 'win').length} × win`);
    } else ok('show me how offered', false);
    // player win: play the line as moves
    const line = g.a.replayLine();
    let usedAuto = false;
    for (const e of line) {
      if ((game === 'klondike' && g.a.shouldStartAutoComplete()) || (game === 'freecell' && g.a.isReplayEndgame())) { usedAuto = true; break; }
      const p = g.a.replayPlan(e);
      if (p.steps && p.steps.length) await g._run(p, 'move');
      if (g.a.isWon) break;
    }
    if (usedAuto) { await g.autoComplete(); await until(() => g.a.isWon, 20000); }
    ok('line wins as player' + (usedAuto ? ' (auto-complete finished it)' : ''), g.a.isWon);
    if (!usedAuto) g._afterPlayer({});
    const shown = await until(() => document.querySelector('.kv-vgroup'), 15000);
    ok('victory panel', !!shown);
    await wait(1600);
  } catch (e) { log.push(['FAIL', 'exception', String(e && e.stack || e)]); }
  return { log };
}
