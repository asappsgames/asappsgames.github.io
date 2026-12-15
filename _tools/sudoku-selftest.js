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
    // The rail sits after the game: on the right, or on the left in a right-to-left language.
    const railGap = document.documentElement.dir === 'rtl'
      ? Math.min(board.left, game.left) - rr.right
      : rr.left - Math.max(board.right, game.right);
    check('rail ad space is ≥150 px from the game', railGap >= 150, Math.round(railGap));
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
  {
    // Owner pick (Dec 2026): texts during play show in the status row, never on the board.
    const br = document.querySelector('.board-wrap').getBoundingClientRect();
    const onBoard = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left < br.right && r.right > br.left && r.top < br.bottom && r.bottom > br.top; };
    const chip = document.querySelector('.s-score .sup');
    check('"+points" shows beside the score, not on the board', !!chip && !onBoard(chip));
    app.message('Please select an empty cell');
    await sleep(400);
    const lane = document.querySelector('.status .lane.on');
    check('a message shows in the status row, not on the board', !!lane && !onBoard(lane) && lane.textContent.includes('empty cell'));
    app.lane.hide({ instant: true });
  }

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

  // ── number lock: the key preview chip and the hidden selection ─
  {
    const chipEl = () => document.querySelector('.kprev');
    const press = (el, type = 'touch', pointerId = 9) => {
      const r = el.getBoundingClientRect();
      const o = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId, button: 0, isPrimary: pointerId === 9, pointerType: type };
      el.dispatchEvent(new PointerEvent('pointerdown', o));
      return { up: () => el.dispatchEvent(new PointerEvent('pointerup', o)), cancel: () => el.dispatchEvent(new PointerEvent('pointercancel', o)) };
    };
    const openCell = (d) => [...Array(81).keys()].find((i) => s().game.isCellEmpty(i) && s().game.board.solutionAt(i) === d);
    // Digits with ≥ 2 cells to go, so one entry leaves the lock on.
    const [dA, dB] = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => s().game.remainingForDigit(d) >= 2 && openCell(d) !== undefined);
    const lensOff = () => document.querySelector('.lens').classList.contains('off');
    const noSelection = () => lensOff() && !document.querySelector('.cell.sel') && !document.querySelector('.cell.rel');
    const mistakes0 = s().game.mistakes;

    let p = press(keyEl(dA));
    await sleep(60);
    const c = chipEl();
    const kr = keyEl(dA).getBoundingClientRect();
    const cr = c && c.getBoundingClientRect();
    check('a touch press shows the key preview above the finger', !!c && c.textContent === String(dA) && cr.bottom <= kr.top + 1 && cr.left >= 0 && cr.right <= document.documentElement.clientWidth);
    p.cancel();
    await sleep(30);
    check('a cancelled press (a scroll) drops the preview', !chipEl());
    // A relayout mid-press can leave the key without its pointerup: the lift lands elsewhere.
    p = press(keyEl(dA));
    await sleep(60);
    document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 9, clientX: 1, clientY: 1, button: 0, isPrimary: true, pointerType: 'touch' }));
    await sleep(30);
    check('a finger lifted away from the key still ends the press', !chipEl() && !keyEl(dA).classList.contains('down'));
    // Two fingers on two keys: each key shows its own chip.
    p = press(keyEl(dA));
    const q = press(keyEl(dB), 'touch', 10);
    await sleep(60);
    const two = [...document.querySelectorAll('.kprev')].map((el) => el.textContent).sort().join();
    p.cancel();
    await sleep(30);
    const left = [...document.querySelectorAll('.kprev')].map((el) => el.textContent).join();
    q.cancel();
    await sleep(30);
    check('two fingers on two keys show a chip each', two === [dA, dB].sort().join() && left === String(dB) && !chipEl(), `${two} / ${left}`);
    p = press(keyEl(dB), 'mouse');
    await sleep(950);
    check('a mouse hold shows no preview; its trace runs on the key', !chipEl() && !!keyEl(dB).style.boxShadow);
    await until(() => s().lockedDigit === dB, 1500);
    p.up();
    await sleep(60);
    check('a mouse hold locks the number too', s().lockedDigit === dB && !keyEl(dB).style.boxShadow);
    await tap(keyEl(dB));

    p = press(keyEl(dA));
    await sleep(950);
    const dash = chipEl()?.querySelector('.kp-trace path')?.getAttribute('stroke-dasharray') || '';
    const u = parseFloat(dash);
    check('holding a key runs the lock trace round the preview', chipEl()?.querySelector('.kp-trace').style.visibility === '' && u > 0.2 && u < 0.95, dash);
    await until(() => s().lockedDigit === dA, 1500);
    check('the hold locks the number', s().lockedDigit === dA && keyEl(dA).classList.contains('locked'));
    check('the preview drops after the lock, finger still down', await until(() => !chipEl(), 600));
    p.up();
    await sleep(60);

    const ariaSel = () => [...document.querySelectorAll('.cell[aria-selected="true"]')].map((el) => Number(el.dataset.i));
    const cA = openCell(dA);
    await tap(cellEl(cA));
    check('a locked number goes into the tapped cell', s().game.valueAt(cA) === dA && s().selected === cA);
    check('a locked number shows no selection or row / column / block shading', noSelection());
    check('screen readers still follow the selection under a lock', ariaSel().join() === String(cA), ariaSel().join());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await sleep(30);
    check('an arrow key shows the selection under a lock', !lensOff() && !!document.querySelector('.cell.sel'));
    p = press(keyEl(dB));
    await until(() => s().lockedDigit === dB, 2000);
    p.up();
    await sleep(60);
    const same = [...document.querySelectorAll('.cell.same')];
    const sameOk = same.length > 0 && same.every((el) => s().game.valueAt(Number(el.dataset.i)) === dB);
    check('locking another number keeps the last entry unselected', s().lockedDigit === dB && noSelection() && sameOk);
    await tap(keyEl(dB));
    check('a key tap unlocks and the selection comes back', s().lockedDigit === null && !lensOff() && !!document.querySelector('.cell.sel') && !!document.querySelector('.cell.rel'));
    check('one cell is selected for screen readers', ariaSel().join() === String(s().selected), ariaSel().join());
    check('no preview stays up after a tap', !chipEl());

    const cB = openCell(dB);
    await tap(cellEl(cB));
    p = press(keyEl(dB));
    await sleep(800);
    p.up();
    await sleep(60);
    check('letting go before the lock is an ordinary entry', s().lockedDigit === null && s().game.valueAt(cB) === dB && !chipEl());
    check('the lock flow made no mistakes', s().game.mistakes === mistakes0);
  }

  // ── right-to-left languages keep the pad 1→9 and the tools in the app's order ─
  {
    const x = (el) => el.getBoundingClientRect().left;
    const prevDir = document.documentElement.dir;
    document.documentElement.dir = 'rtl';
    const padLtr = x(keyEl(1)) < x(keyEl(2)) && x(keyEl(2)) < x(keyEl(3));
    const toolsLtr = x(app.tools.erase.el) < x(app.tools.hint.el);
    document.documentElement.dir = prevDir;
    check('in a right-to-left language the pad still runs 1→9 and the tools keep their order', padLtr && toolsLtr);
  }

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
