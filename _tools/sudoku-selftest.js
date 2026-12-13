// In-page self-test for the web Sudoku, run by
//   node _tools/sudoku-check.mjs <out> --script=_tools/sudoku-selftest.js
// It measures the AdSense spacing and plays the real flows through pointer
// events on the actual controls (not the session API), so a broken wire
// shows up here. Returns {pass, fail}.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = window.__sudoku;
const pass = [];
const fail = [];
const check = (name, ok, info) => (ok ? pass : fail).push(info !== undefined ? `${name} (${info})` : name);
const tap = async (el, wait = 80) => {
  if (!el) throw new Error('tap: no element');
  const r = el.getBoundingClientRect();
  const o = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 7, button: 0, isPrimary: true, pointerType: 'touch' };
  el.dispatchEvent(new PointerEvent('pointerdown', o));
  await sleep(30);
  el.dispatchEvent(new PointerEvent('pointerup', o));
  await sleep(wait);
};
const cellEl = (i) => document.querySelector(`.cell[data-i="${i}"]`);
const keyEl = (d) => app.keys[d - 1].el;
const s = () => app.session;
const emptyCell = (skip = -1) => [...Array(81).keys()].find((i) => i !== skip && s().game.isCellEmpty(i));
const dlg = () => document.querySelector('.layer .dlg, .layer .sheet');
const until = async (fn, ms = 3000) => {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    if (fn()) return true;
    await sleep(50);
  }
  return false;
};

try {
  // ── AdSense spacing ────────────────────────────────────────────
  const board = document.querySelector('.board-wrap').getBoundingClientRect();
  const rail = document.querySelector('.rail');
  if (!rail.hidden) {
    const rr = rail.getBoundingClientRect();
    const game = document.querySelector('.game').getBoundingClientRect();
    check('rail ad space is ≥150 px from the game', rr.left - Math.max(board.right, game.right) >= 150, Math.round(rr.left - Math.max(board.right, game.right)));
  }
  const adm = document.getElementById('ad-mob');
  if (getComputedStyle(adm).display !== 'none') {
    const ctrls = [...document.querySelectorAll('.pad, .tools, .board-wrap')].map((e) => e.getBoundingClientRect().bottom);
    const gap = adm.getBoundingClientRect().top - Math.max(...ctrls);
    check('phone ad space is ≥150 px below the game', gap >= 150, Math.round(gap));
  }
  const game = document.querySelector('.game').getBoundingClientRect();
  check('the game fits the window width', game.left >= -1 && game.right <= document.documentElement.clientWidth + 1, `${Math.round(game.left)}..${Math.round(game.right)}`);
  const ctrlBottom = Math.max(...[...document.querySelectorAll('.pad .key, .tool')].map((e) => e.getBoundingClientRect().bottom));
  check('board, tools and pad fit in the first screen', ctrlBottom <= innerHeight + 1, `${Math.round(ctrlBottom)} of ${innerHeight}`);

  // ── placing ────────────────────────────────────────────────────
  const a = emptyCell();
  await tap(cellEl(a));
  check('tapping a cell selects it', s().selected === a);
  const sol = s().game.board.solutionAt(a);
  await tap(keyEl(sol));
  check('the right number lands', s().game.isCorrectAt(a));
  check('the score rises', s().game.score > 0, s().game.score);

  const b = emptyCell();
  const wrong = (s().game.board.solutionAt(b) % 9) + 1;
  await tap(cellEl(b));
  await tap(keyEl(wrong));
  check('a wrong number counts a mistake', s().game.mistakes === 1 && s().game.isWrongAt(b));
  await tap(app.tools.erase.el);
  check('Erase clears the wrong number', s().game.isCellEmpty(b));

  // ── notes ──────────────────────────────────────────────────────
  await tap(app.tools.notes.el);
  check('Notes turns on', s().game.notesMode === true);
  await tap(keyEl(wrong));
  check('a note goes in', s().game.userNotesAt(b).has(wrong));
  await tap(app.tools.notes.el);
  check('Notes turns off', s().game.notesMode === false);

  // ── keyboard: a held key must not repeat a mistake ─────────────
  {
    const c = emptyCell();
    await tap(cellEl(c));
    const before = s().game.mistakes;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: String((s().game.board.solutionAt(c) % 9) + 1), bubbles: true, repeat: true }));
    await sleep(30);
    check('a held (auto-repeating) number key does nothing', s().game.mistakes === before);
  }

  // ── keyboard ───────────────────────────────────────────────────
  const before = s().selected;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await sleep(30);
  check('arrow keys move the selection', s().selected === (Math.floor(before / 9) * 9 + ((before % 9) + 1) % 9));

  // ── locked Fast Notes ──────────────────────────────────────────
  await tap(app.tools.fast.el, 400);
  check('locked Fast Notes explains the 14-day streak', !!dlg() && /14/.test(dlg().textContent));
  await tap(dlg().querySelector('.bpri'), 350);
  check('the dialog closes', !dlg());

  // ── Smart Hint ─────────────────────────────────────────────────
  await app.hintsReady;
  await tap(app.tools.hint.el, 300);
  const hinted = await until(() => !!document.querySelector('.hsheet'));
  check('Smart Hint opens its sheet', hinted);
  if (hinted) {
    const title = document.querySelector('.hsheet .h-title').textContent;
    const text = document.querySelector('.hsheet .h-text').textContent;
    check('the sheet shows a title and the step text', title.length > 0 && text.length > 10 && !/\{|\[\[/.test(text), title);
    const adm2 = document.getElementById('ad-mob');
    if (getComputedStyle(adm2).display !== 'none') {
      const gapOf = () => adm2.getBoundingClientRect().top - document.querySelector('.hsheet').getBoundingClientRect().bottom;
      check('the open hint sheet keeps ≥150 px from the ad space', gapOf() >= 150, Math.round(gapOf()));
      scrollTo(0, 250);
      await sleep(80);
      check('… also when the page is scrolled', gapOf() >= 150, Math.round(gapOf()));
      scrollTo(0, 0);
      await sleep(80);
    }
    for (let i = 0; i < 2; i++) await tap(document.querySelector('.hsheet .bpri'), 120);
    const lastLabel = document.querySelector('.hsheet .bpri').textContent;
    check('the last step offers Apply', lastLabel === app.t('hintApply'), lastLabel);
    await tap(document.querySelector('.hsheet .bpri'), 300);
    check('Apply closes the hint', !s().hintActive && !document.querySelector('.hsheet:not([style*="sink"])'));
  }

  // ── pause, settings (slim bar on phones, end of the status row on wide screens) ──
  const visible = (el) => el && el.offsetParent !== null && el.getBoundingClientRect().width > 0;
  const pauseBtn = [document.getElementById('btn-pause'), document.querySelector('.s-acts .gbtn')].find(visible);
  const settingsBtn = [document.getElementById('btn-settings'), document.querySelector('.s-acts .gbtn + .gbtn')].find(visible);
  check('a Pause button is on screen', !!pauseBtn);
  check('a Settings button is on screen', !!settingsBtn);
  if (pauseBtn) {
    await tap(pauseBtn, 350);
    check('Pause opens', !!dlg() && !s().running);
    await tap(dlg().querySelector('.bpri'), 350);
    check('Resume closes it', !dlg());
  }
  if (settingsBtn) {
    await tap(settingsBtn, 350);
    check('Settings opens', !!dlg() && dlg().querySelectorAll('.set-row').length >= 13, dlg() && dlg().querySelectorAll('.set-row').length);
    await tap([...dlg().querySelectorAll('.btxt')].pop(), 350);
  }

  // ── level sheet → Medium ───────────────────────────────────────
  await tap(app.status.level, 350);
  check('the level chip opens the level sheet', !!dlg() && dlg().querySelectorAll('.lrow').length >= 9);
  const med = [...dlg().querySelectorAll('.lrow')].find((r) => r.textContent.trim().startsWith(app.t('gDifficultyMedium')));
  await tap(med, 900);
  check('a level starts a new game', s().difficulty === 'Medium' && s().mode === 'normal' && s().game.mistakes === 0);
  {
    const t0 = s().elapsed;
    await sleep(2300);
    check('the clock runs after starting a game from the sheet', s().elapsed - t0 >= 1, s().elapsed - t0);
  }

  // ── Daily Challenge ────────────────────────────────────────────
  await tap(app.status.level, 350);
  await tap(dlg().querySelector('.lrow.pri'), 450);
  check('the Daily row opens the calendar', !!dlg() && !!dlg().querySelector('.cal-grid'));
  const play = dlg().querySelector('.bpri');
  if (play) {
    await tap(play, 1200);
    check("today's Daily starts", s().mode === 'daily' && !!s().dailyDate, s().dailyDate);
    const t1 = s().elapsed;
    await sleep(2300);
    check('the clock runs in the Daily', s().elapsed - t1 >= 1, s().elapsed - t1);
  } else {
    fail.push('no Play button for today');
  }

  // ── game over ──────────────────────────────────────────────────
  for (let k = 0; k < 3 && !s().gameOver; k++) {
    const c = emptyCell();
    await tap(cellEl(c));
    await tap(keyEl((s().game.board.solutionAt(c) % 9) + 1));
  }
  await until(() => !!dlg(), 2000);
  check('the 3rd mistake ends the game with the app dialog', s().gameOver && !!dlg() && dlg().querySelector('.dtit').textContent === app.t('dlgTryAgainTitle'));
  if (dlg()) await tap(dlg().querySelector('.bpri'), 1200);
  check('Try Again restarts the same Daily', s().mode === 'daily' && !s().gameOver && s().game.mistakes === 0);

  // ── win ────────────────────────────────────────────────────────
  await tap(app.status.level, 350);
  if (dlg() && dlg().querySelector('.cal-grid')) {
    await tap([...dlg().querySelectorAll('.btxt')].pop(), 350);
  }
  // back to a Classic game, then solve it to the last cell through the session, and the last by touch
  await tap(app.status.level, 350);
  if (dlg() && dlg().querySelector('.cal-grid')) {
    await tap([...dlg().querySelectorAll('.btxt')].pop(), 350);
  }
  app.newGame('Beginner');
  await until(() => s().difficulty === 'Beginner' && s().mode === 'normal', 3000);
  s().settings.autoComplete = false;
  const empties = [...Array(81).keys()].filter((i) => s().game.isCellEmpty(i));
  for (const i of empties.slice(0, -1)) {
    s().selectCell(i);
    s().inputDigit(s().game.board.solutionAt(i));
  }
  app.render();
  const lastCell = empties[empties.length - 1];
  await tap(cellEl(lastCell));
  await tap(keyEl(s().game.board.solutionAt(lastCell)), 200);
  check('the last number wins', s().won);
  await until(() => !!dlg() && /CONGRATULATIONS|!/.test(dlg().textContent), 4000);
  check('the win menu shows with the install row', !!dlg() && !!dlg().querySelector('.insrow .stores a'));
  check('the win is recorded in history', s().history.length >= 1);
} catch (e) {
  fail.push(`exception: ${e && e.stack ? e.stack.split('\n').slice(0, 2).join(' | ') : e}`);
}
return { pass: pass.length, fail, passed: pass };
