// Named UI states for screenshots (run by sudoku-check.mjs --script=… --state=name).
// Hint states use the app's own technique fixtures (hint_upgrade_test.dart):
// real bank positions plus the hint memory at that moment.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = window.__sudoku;
const s = app.session;
const parseMem = (str) => new Map(str.split(' ').filter(Boolean).map((p) => [Number(p[0]) * 9 + Number(p[1]), new Set(p.slice(3).split('').map(Number))]));
const FIX = {
  aic: ['.6..1.3....4..9...1.97..5........41...35..7..4......8.942...8...7...6...6.5..8..4', '267815349584329671139764528756982413823541796491637285942153867378496152615278934', '07:7 08:7 10:7 14:6 16:8 17:6 18:6 30:8 34:6 38:269 44:2 45:2 54:6 58:269 68:135 73:1 76:8 77:29 78:358 83:1 87:29'],
  forcing: ['.6..1.3....4..9...1..7..5........41...35..7..4......8.942.......7...6...6.5..8..4', '267815349584329671139764528756982413823541796491637285942153867378496152615278934', '38:269 44:2 45:2 58:269 66:1 68:135 73:1 76:8 77:29 78:358 83:1 87:29'],
  ur: ['....9...3.7834..9239.2.....9...3.5....38.2..9.8.9..3..8314279654695132..257689431', '624198753178345692395276814916734528543862179782951346831427965469513287257689431', '07:18 24:5 27:78 28:78 55:5'],
  xwing: ['.762..8..243918.7..8976.3..45....967.3..9.4.16914.7.3.96437.1..32..4.7...1...9.43', '576234819243918675189765324458123967732596481691487532964372158325841796817659243', ''],
};
const tap = async (el, wait = 350) => {
  const r = el.getBoundingClientRect();
  const o = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 9, button: 0, isPrimary: true, pointerType: 'mouse' };
  el.dispatchEvent(new PointerEvent('pointerdown', o));
  await sleep(30);
  el.dispatchEvent(new PointerEvent('pointerup', o));
  await sleep(wait);
};
async function hintState(name, step) {
  const [grid, sol, mem] = FIX[name];
  s.start({ puzzle: grid, solution: sol, difficulty: 'Master' });
  s.game.rememberHintEliminations(parseMem(mem));
  s.hintsLeft = 9;
  app.afterLoad();
  await app.hintsReady;
  await app.useHint();
  await sleep(200);
  for (let i = 0; i < step; i++) s.hintNextStep();
  app.render();
  await sleep(2600);
  return { technique: s.activeHint?.hint.technique.name, step: s.activeHint?.stepIndex, template: s.activeHint?.hint.steps[s.activeHint.stepIndex].templateId };
}
async function busyBoard() {
  // a mid-game board: some numbers, notes, a colour, a number lock
  const g = s.game;
  const empties = [...Array(81).keys()].filter((i) => g.isCellEmpty(i));
  for (const i of empties.slice(0, 10)) { s.selectCell(i); s.inputDigit(g.board.solutionAt(i)); }
  const rest = [...Array(81).keys()].filter((i) => g.isCellEmpty(i));
  g.notesMode = true;
  for (const i of rest.slice(0, 14)) {
    s.selectCell(i);
    const sol = g.board.solutionAt(i);
    for (const d of [sol, (sol % 9) + 1, ((sol + 3) % 9) + 1]) s.inputDigit(d);
  }
  g.notesMode = false;
  const w = rest[20];
  s.selectCell(w);
  s.inputDigit((g.board.solutionAt(w) % 9) + 1);
  s.selectCell(rest[3]);
  app.render();
}
let out = {};
switch (STATE) {
  case 'aic': out = await hintState('aic', 1); break;
  case 'forcing': out = await hintState('forcing', 1); break;
  case 'ur': out = await hintState('ur', 1); break;
  case 'xwing': out = await hintState('xwing', 2); break;
  case 'single': {
    await app.hintsReady;
    s.hintsLeft = 3;
    await app.useHint();
    await sleep(200);
    s.hintNextStep();
    app.render();
    await sleep(600);
    out = { technique: s.activeHint?.hint.technique.name };
    break;
  }
  case 'busy': await busyBoard(); break;
  case 'dark': document.body.dataset.theme = ''; (await import('/play/sudoku/js/ui/theme.js')).applyTheme(document.body, 'dark'); await busyBoard(); break;
  case 'soft': (await import('/play/sudoku/js/ui/theme.js')).applyTheme(document.body, 'soft'); await busyBoard(); break;
  case 'gameover': {
    for (let k = 0; k < 3; k++) {
      const c = [...Array(81).keys()].find((i) => s.game.isCellEmpty(i));
      s.selectCell(c);
      app.handle(s.inputDigit((s.game.board.solutionAt(c) % 9) + 1));
    }
    await sleep(900);
    break;
  }
  case 'lock': await busyBoard(); s.lockDigit(7); app.render(); await sleep(300); break;
  case 'colour': {
    await busyBoard();
    app.handle(s.toggleColourMode());
    const cells = [0, 1, 2, 10, 20, 40, 41, 50, 60];
    cells.forEach((c, k) => { s.selectCell(c); app.handle(s.inputDigit(k + 1)); });
    app.render();
    await sleep(300);
    break;
  }
  case 'popup': {
    const c = [...Array(81).keys()].find((i) => s.game.isCellEmpty(i));
    s.selectCell(c);
    app.handle(s.inputDigit(s.game.board.solutionAt(c)));
    await sleep(260);
    break;
  }
  case 'daily': await app.startDaily(app.daily.todayKey); await sleep(600); break;
  case 'levels': app.openLevels(); await sleep(500); break;
  case 'settings': app.openSettings(); await sleep(500); break;
  case 'calendar': app.openCalendar(); await sleep(500); break;
  case 'locked': await tap(app.tools.fast.el, 700); break;
  case 'hintlocked': s.hintsLeft = 0; await app.useHint(); await sleep(700); break;
  case 'pause': app.openPause(); await sleep(500); break;
  default: {
    // hold-<digit>[-notes|-colour][-dark|-soft]: a touch hold part-way through the lock trace
    const m = /^hold-(\d)(?:-(notes|colour))?(?:-(dark|soft))?$/.exec(STATE);
    if (!m) { out = { error: `unknown state ${STATE}` }; break; }
    if (m[3]) (await import('/play/sudoku/js/ui/theme.js')).applyTheme(document.body, m[3]);
    await busyBoard();
    if (m[2] === 'notes') s.game.notesMode = true;
    if (m[2] === 'colour') app.handle(s.toggleColourMode());
    app.render();
    const el = app.keys[Number(m[1]) - 1].el;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 11, button: 0, isPrimary: true, pointerType: 'touch' }));
    await sleep(550); // the screenshot lands about 950 ms in: the trace part-way round
  }
}
return out;
