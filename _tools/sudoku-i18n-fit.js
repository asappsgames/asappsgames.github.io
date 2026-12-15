// Text fit in one language: opens every screen and fails on any label whose
// text spills out of its box (button, chip, tile, pill…), is cut off, or
// leaves the window. Run by sudoku-check.mjs:
//   node _tools/sudoku-check.mjs <out> --script=_tools/sudoku-i18n-fit.js --query=lang=de [--only=iphone-se,laptop]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = window.__sudoku;
const s = app.session;
const pass = [];
const fail = [];

/** The nearest box a label has to stay inside. */
const BOX = 'button, a, .chip, .tile, .set-row, .ribbon, .lrow, .seg3, .lane, .tool, .key, .icard, .pg, .insrow, .streak-well .row, .cal-head';

/** Elements that hold text themselves (not only through children). */
function labels(root) {
  const out = [];
  for (const el of root.querySelectorAll('*')) {
    // .bdg: the tool's corner badge overhangs it by design
    // .gone: a lane text on its way out
    // .key .kd: a pad digit, the same in every language; at line-height 1 the font's ascent overhangs its box by a pixel or two
    if (el.closest('.vh, svg, [aria-hidden="true"] .n, .board, .bdg, .gone, .key .kd')) continue;
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) out.push(el);
  }
  return out;
}

const outside = (a, b) => a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1;

function scan(screen, roots) {
  let n = 0;
  for (const root of roots.filter(Boolean)) {
    for (const el of labels(root)) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.visibility === 'hidden' || r.width < 1 || r.height < 1) continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      const t = range.getBoundingClientRect();
      if (t.width < 1) continue;
      n++;
      const text = el.textContent.trim().slice(0, 40);
      const where = `${screen}: "${text}" (${el.className || el.tagName.toLowerCase()})`;
      const scrolls = /auto|scroll/.test(cs.overflowY);
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible') fail.push(`${where} is cut off (${el.scrollWidth} > ${el.clientWidth})`);
      else if (!scrolls && el.scrollHeight > el.clientHeight + 1 && cs.overflowY !== 'visible') fail.push(`${where} is cut off at the bottom`);
      else if (outside(t, r) && !scrolls) fail.push(`${where} spills out of itself (${Math.round(t.width)} > ${Math.round(r.width)})`);
      else {
        const box = el.parentElement?.closest(BOX);
        const b = box?.getBoundingClientRect();
        if (b && b.width > 0 && outside(t, b)) fail.push(`${where} spills out of its ${box.className || box.tagName.toLowerCase()} (${Math.round(t.width)} > ${Math.round(b.width)})`);
        else if (t.left < -1 || t.right > innerWidth + 1) fail.push(`${where} leaves the window`);
      }
    }
  }
  pass.push(`${screen}: ${n} labels fit`);
}

const layer = () => document.querySelector('.layer:not(.out)');
async function closeAll() {
  if (layer()) await app.close();
  await sleep(350);
}
async function shown(open, screen, extra = []) {
  await closeAll();
  await open();
  await sleep(650);
  scan(screen, [layer(), ...extra]);
}

try {
  // the page shows the language asked for (a failed load would fall back to English)
  const want = new URLSearchParams(location.search).get('lang');
  if (want && app.i18n.locale !== want) fail.push(`asked for ${want}, the page is in ${app.i18n.locale}`);
  await app.hintsReady;
  // every level's name in the status row, beside a five-digit score
  for (const level of ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert', 'Master', 'Diabolical', 'Clues17']) {
    app.newGame(level);
    await sleep(350);
    s.game._score = 54321;
    app.render();
    await sleep(80);
    scan(`status, ${level}`, [document.querySelector('.game .status')]);
  }
  // the game screen, the site bar, the install card and promo, the status row
  scan('game', [document.querySelector('.sbar'), document.querySelector('.game'), document.querySelector('.rail'), document.querySelector('.below .icard'), document.getElementById('ad-mob')]);
  // landscape: the tools and pad, badges included, stand beside the board below the status row (layout.js budgets their height)
  if (app.L.mode === 'land') {
    const row = document.querySelector('.game .status').getBoundingClientRect();
    const board = document.querySelector('.board-wrap').getBoundingClientRect();
    const parts = [...document.querySelectorAll('.game .side :is(.tool, .bdg, .key)')].map((e) => e.getBoundingClientRect()).filter((r) => r.height);
    const top = Math.min(...parts.map((r) => r.top));
    const bottom = Math.max(...parts.map((r) => r.bottom));
    if (top < row.bottom - 0.5 || bottom > board.bottom + 0.5) fail.push(`landscape column: ${Math.round(top)}..${Math.round(bottom)} outside the board's row (${Math.round(row.bottom)}..${Math.round(board.bottom)})`);
  }
  // the longest status-row message, and a bonus line
  for (const key of ['webOtherTab', 'webDailyMissing', 'gAllNotesCleared', 'gComebackModeActive']) {
    app.message(app.t(key));
    await sleep(700);
    scan(`message ${key}`, [document.querySelector('.lane')]);
  }
  // a message with its action (the undo offer), and the longest bonus lines
  for (const key of ['gAllNotesCleared', 'gAllColorsCleared']) {
    app.message(app.t(key), { action: { label: app.t('gTapToUndo'), onClick() {} } });
    await sleep(700);
    scan(`message ${key} + undo`, [document.querySelector('.lane')]);
  }
  app.lane.hide({ instant: true }); // the undo offer stays up longer than its scan
  await sleep(100);
  for (const title of [app.t('gStreakMessage', { count: 12 }), app.t('gLightningSpeed'), app.t('gQuickMove'), app.t('gSmartHintBonus'), app.t('gComeback')]) {
    app.lane.bonuses([[title, '+1,200']], { hold: 1500 });
    await sleep(700);
    if (!document.querySelector('.lane .lt:not(.gone) .lb')) fail.push(`bonus "${title}": no bonus line showing`);
    scan(`bonus "${title}"`, [document.querySelector('.lane')]);
    app.lane.hide({ instant: true });
    await sleep(100);
  }
  await sleep(1600);
  await shown(() => app.openSettings(), 'settings');
  await shown(() => app.openPause(), 'pause');
  await shown(() => app.openLevels(), 'levels');
  await shown(() => app.openCalendar(), 'calendar');
  // a past (locked) day in the calendar shows its note
  const past = [...(layer()?.querySelectorAll('.cal-day:not(.future):not(.flat)') || [])].find((d) => !d.classList.contains('today'));
  if (past) {
    past.click();
    await sleep(300);
    scan('calendar, past day', [layer()]);
  }
  await shown(() => app.openGate({ kind: 'FastNotes', state: 'locked' }), 'fast notes locked');
  await shown(() => app.openGate({ kind: 'Hint', state: 'locked' }), 'no hints left');
  await shown(() => app.openGate({ kind: 'Undo', state: 'locked' }), 'undos used up');
  // Expert has no free hints: the "games at this level" wording with a long level name
  await closeAll();
  // the Daily Challenge: its status chip
  await app.startDaily(app.daily.todayKey, { confirm: false });
  await sleep(700);
  scan('daily status', [document.querySelector('.game .status')]);
  // a smart hint sheet
  await closeAll();
  app.newGame('Master');
  await sleep(500);
  s.hintsLeft = 3;
  await app.useHint();
  await sleep(900);
  scan('hint sheet', [document.querySelector('.hsheet'), layer()]);
  s.hintNextStep();
  app.render();
  await sleep(600);
  scan('hint sheet, step 2', [document.querySelector('.hsheet'), layer()]);
  // the same with the Undo button on (five tools: a wider column)
  await closeAll();
  s.settings.undoButton = true;
  app.layout();
  app.newGame('Master');
  await sleep(500);
  s.hintsLeft = 3;
  await app.useHint();
  await sleep(900);
  scan('hint sheet, Undo on', [document.querySelector('.hsheet'), layer()]);
  const sheet = document.querySelector('.hsheet')?.getBoundingClientRect();
  if (sheet && (sheet.left < -1 || sheet.right > innerWidth + 1)) fail.push(`hint sheet, Undo on: leaves the window (${Math.round(sheet.left)}..${Math.round(sheet.right)} of ${innerWidth})`);
  s.settings.undoButton = false;
  app.layout();
  // game over
  await closeAll();
  app.newGame('Easy');
  await sleep(500);
  for (let k = 0; k < 3; k++) {
    const c = [...Array(81).keys()].find((i) => s.game.isCellEmpty(i));
    s.selectCell(c);
    app.handle(s.inputDigit((s.game.board.solutionAt(c) % 9) + 1));
    await sleep(120);
  }
  await sleep(1400);
  scan('game over', [layer()]);
  // a perfect win
  await closeAll();
  app.newGame('Beginner');
  await sleep(500);
  s.settings.autoComplete = false;
  const empties = [...Array(81).keys()].filter((i) => s.game.isCellEmpty(i));
  for (const i of empties) {
    s.selectCell(i);
    app.handle(s.inputDigit(s.game.board.solutionAt(i)));
  }
  await sleep(3500);
  scan('win', [layer()]);
} catch (e) {
  fail.push(`exception: ${e && e.stack ? e.stack.split('\n').slice(0, 2).join(' | ') : e}`);
}
return { pass: pass.length, fail: [...new Set(fail)], passed: pass, lang: document.documentElement.lang, dir: document.documentElement.dir };
