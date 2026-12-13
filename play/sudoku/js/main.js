/**
 * The web Sudoku page: wires the session (game rules, ported from the app)
 * to the views (board, tools, number pad, sheets and dialogs).
 *
 * Owner picks (decision board, 2026-12-13): slim site bar on phones; a game
 * already running on Easy with a level chip on first visit; locked extras
 * explain the 14-day streak; the 3rd mistake shows the app's NEW GAME?
 * dialog; the win menu carries an install row; desktop has the 3×3 pad with
 * the tools under it, the board, and a rail ≥150 px away; system font;
 * theme follows the device.
 */
import { Session, browserStorage, DEFAULT_SETTINGS, DIFFICULTIES, hintBudgetFor } from './engine/session.js';
import { Gate } from './engine/gates.js';
import { rowOf, colOf, blockOf } from './engine/board.js';
import { PuzzleSource } from './engine/puzzles.js';
import { DailyChallenge, DailyRules, DayState } from './engine/daily.js';
import { CompletionStreak, StreakShieldResult, perksFrom } from './engine/streak.js';
import { h, IMG, glyph, STATUS, LOCK, clock, num, pressable } from './ui/dom.js';
import { applyTheme, resolveTheme, CELL_COLOURS } from './ui/theme.js';
import { computeLayout, applyLayout } from './ui/layout.js';
import { BoardView } from './ui/board.js';
import { HintSheet } from './ui/hintview.js';
import { Sound } from './ui/sound.js';
import { loadStrings } from './ui/i18n.js';
import {
  dialog, sheet, tiles, button, storeBadges, qrImage, closeOverlay, overlayOpen,
  showMessage, hideMessage, pointsPopup, bonusBanner, confetti,
} from './ui/overlays.js';

/** First day of the web Daily Challenge (set to the publish day). */
const WEB_DAILY_LAUNCH = new Date(2026, 11, 13); // TODO at publish: the publish day
const PREFS_KEY = 'asapps.sudoku.prefs';
const LAST_LEVEL_KEY = 'asapps.sudoku.lastLevel';
const LEVEL_KEYS = {
  Beginner: 'gDifficultyBeginner', Easy: 'gDifficultyEasy', Medium: 'gDifficultyMedium', Hard: 'gDifficultyHard',
  Expert: 'gDifficultyExpert', Master: 'gDifficultyMaster', Diabolical: 'gDifficultyDiabolical', Clues17: 'gDifficultyClues17',
};
const TOOL_ART = { erase: 'erase.webp', fast: 'fastNote.webp', notes: 'notes.webp', hint: 'hint.webp', undo: 'undo.webp', colour: 'colourTool.webp' };
const TOOL_SCALE = { erase: 0.74, fast: 0.7, notes: 0.7, hint: 0.8, undo: 0.7, colour: 0.72 };
const SCORE_STEP_MS = 1100;

const track = (name, params = {}) => {
  try { window.gtag?.('event', name, params); } catch { /* analytics never breaks play */ }
};

class App {
  constructor({ storage, prefs, i18n }) {
    this.storage = storage;
    this.prefs = prefs;
    this.i18n = i18n;
    this.t = i18n.t;
    this.root = document.body;
    this.sound = new Sound({ enabled: prefs.sound !== false, vibration: prefs.vibration !== false });
    this.streak = new CompletionStreak({ storage });
    this.daily = new DailyChallenge({ storage, launchDate: WEB_DAILY_LAUNCH });
    this.puzzles = new PuzzleSource({
      storage,
      load: async (path) => {
        const res = await fetch(new URL(`../${path}`, import.meta.url));
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      },
    });
    this.session = new Session({
      storage,
      settings: prefs.settings,
      perks: () => perksFrom(this.streak),
      streak: { recordGameCompletion: () => this.streak.recordGameCompletion() },
      awardCup: (date, r) => this.daily.awardCup(date, r),
    });
    this.hintsReady = import('./engine/hints/index.js').then((m) => {
      this.session.setHintFinders(m.SMART_HINT_FINDERS);
      return true;
    });
    this.view = { popCell: null, shakeCell: null };
    this.scoreQueue = [];
    this.userPaused = false;
    this.stale = false;
    this.build();
  }

  // ─── building the page ───────────────────────────────────────────

  build() {
    const t = this.t;
    const stage = document.getElementById('stage');
    // Slim bar buttons (static HTML) and the site header's Get the app link.
    pressable(document.getElementById('btn-pause'), { onTap: () => this.openPause() });
    pressable(document.getElementById('btn-settings'), { onTap: () => this.openSettings() });

    this.status = {
      el: h('div.status'),
      level: h('button.chip', { type: 'button' }),
      score: h('b', {}, '0'),
      time: h('b', {}, '00:00'),
      mist: h('b', {}, '0/3'),
    };
    pressable(this.status.level, { onTap: () => (this.session.mode === 'daily' ? this.openCalendar() : this.openLevels()) });
    this.status.mistWrap = h('span.s-mist', { html: STATUS.heart }, this.status.mist);
    this.status.el.append(
      h('span.s-level', {}, this.status.level),
      h('span.s-score', { html: STATUS.star }, this.status.score),
      h('span.s-time', { html: STATUS.clock }, this.status.time),
      this.status.mistWrap,
    );

    this.board = new BoardView({
      onCell: (i) => this.onCell(i),
      label: (i, c) => this.cellLabel(i, c),
    });
    this.board.grid.setAttribute('aria-label', t('webBoardLabel'));

    this.tools = {};
    const tool = (key, labelKey, hold) => {
      const img = h('img', { src: IMG(TOOL_ART[key]), alt: '', width: 88, height: 88 });
      const disc = h('span.disc', { style: { '--art': String(TOOL_SCALE[key]) } }, img);
      const badge = h('span.bdg', { hidden: true });
      const ring = h('span.hold', { hidden: true, html: '<svg viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="50" r="48" pathLength="1" stroke-dasharray="0 1"/></svg>' });
      disc.append(badge, ring);
      const cap = h('span.cap', {}, t(labelKey));
      const b = h('button.tool', { type: 'button', 'aria-label': t(labelKey) }, disc, cap);
      this.tools[key] = { el: b, img, badge, cap, ring, labelKey };
      pressable(b, { onTap: () => this.onTool(key), hold });
      return b;
    };
    const ringProgress = (key) => (u) => {
      const r = this.tools[key].ring;
      r.hidden = false;
      r.querySelector('circle').setAttribute('stroke-dasharray', `${u} 1`);
    };
    const ringHide = (key) => () => {
      this.tools[key].ring.hidden = true;
    };
    this.toolsEl = h('div.tools', {},
      tool('undo', 'gUndo'),
      tool('erase', 'gErase', {
        delay: 500, fill: 1000,
        arm: () => {
          const r = this.session.beginHoldClear();
          if (r.start === 'consumed') {
            this.sound.feedback('warning');
            this.message(t('gFastNotesAreOn'));
          }
          return r.start;
        },
        progress: ringProgress('erase'),
        complete: () => {
          ringHide('erase')();
          this.handle(this.session.completeHoldClear(this.session.colourMode));
        },
        cancel: ringHide('erase'),
      }),
      tool('fast', 'gFastNotes'),
      tool('notes', 'gNotes', {
        delay: 500, fill: 800,
        arm: () => (this.session.hintActive || this.session.won || this.session.gameOver ? 'tap' : 'run'),
        progress: ringProgress('notes'),
        complete: () => {
          ringHide('notes')();
          this.handle(this.session.toggleColourMode());
        },
        cancel: ringHide('notes'),
      }),
      tool('hint', 'gSmartHint'));

    this.keys = [];
    this.padEl = h('div.pad', { role: 'group', 'aria-label': 'Numbers' });
    for (let d = 1; d <= 9; d++) {
      const kd = h('span.kd', {}, String(d));
      const kc = h('span.kc', {}, '9');
      const key = h('button.key', { type: 'button', 'aria-label': String(d) }, kd, kc);
      this.padEl.append(key);
      this.keys.push({ el: key, kd, kc });
      pressable(key, {
        onTap: () => this.handle(this.session.inputDigit(d)),
        hold: {
          delay: 500, fill: 800,
          arm: () => (this.session.canLockDigit(d) ? 'run' : 'tap'),
          progress: (u) => {
            key.style.boxShadow = `inset 0 0 0 ${Math.max(0.5, 3 * u)}px color-mix(in srgb, var(--acc) ${Math.round(70 * u)}%, transparent)`;
          },
          complete: () => {
            key.style.boxShadow = '';
            this.handle(this.session.lockDigit(d));
          },
          cancel: () => {
            key.style.boxShadow = '';
          },
        },
      });
    }

    this.msgs = h('div.msgs');
    this.side = h('div.side');
    this.game = h('div.game', {}, this.status.el, this.board.el, this.toolsEl, this.padEl, this.msgs);
    stage.replaceChildren(this.game);

    this.hintSheet = new HintSheet(this.i18n, {
      onPrev: () => { this.session.hintPrevStep(); this.render(); },
      onNext: () => { this.session.hintNextStep(); this.render(); },
      onApply: () => this.handle(this.session.applyHint()),
    });

    this.layout();
    addEventListener('resize', () => this.layout());
    visualViewport?.addEventListener('resize', () => this.layout());
    document.addEventListener('keydown', (e) => this.onKey(e));
    document.addEventListener('pointerdown', () => this.sound.unlock(), { once: true, capture: true });
    document.addEventListener('keydown', () => this.sound.unlock(), { once: true, capture: true });
    this.fillStaticText();
  }

  /** The install card / promo text in the page is static HTML; only the QR alt needs the translator. */
  fillStaticText() {
    for (const el of document.querySelectorAll('[data-t]')) el.textContent = this.t(el.dataset.t);
  }

  layout() {
    const bar = document.querySelector('.sbar');
    const head = document.querySelector('header.site-head');
    const barH = bar && getComputedStyle(bar).display !== 'none' ? bar.offsetHeight : 0;
    const headH = head && getComputedStyle(head).display !== 'none' ? head.offsetHeight : 0;
    const W = document.documentElement.clientWidth;
    const H = (window.visualViewport?.height || innerHeight) - barH - headH;
    const L = computeLayout(W, H);
    this.L = L;
    applyLayout(this.game, L);
    // Arrange the controls for the mode.
    if (L.mode === 'phone') {
      if (this.side.isConnected) {
        this.game.insertBefore(this.toolsEl, this.msgs);
        this.game.insertBefore(this.padEl, this.msgs);
        this.side.remove();
      }
    } else {
      this.side.replaceChildren(...(L.mode === 'desk' ? [this.padEl, this.toolsEl] : [this.toolsEl, this.padEl]));
      this.game.insertBefore(this.side, this.msgs);
    }
    document.querySelector('.play').classList.toggle('with-rail', L.rail);
    const rail = document.querySelector('.rail');
    if (rail) {
      rail.hidden = !L.rail;
      rail.style.marginLeft = L.rail ? '158px' : ''; // ≥150 px (AdSense), with room for rounding
    }
    this.board.resize(L.side);
    if (this.session.game) this.render();
  }

  // ─── starting games ──────────────────────────────────────────────

  async start() {
    const url = new URL(location.href);
    const dailyParam = url.searchParams.get('daily');
    if (dailyParam !== null) {
      await this.startDaily(DailyRules.parseDateKey(dailyParam) ? dailyParam : this.daily.todayKey, { fromLink: true });
    } else if (!this.session.resume('normal')) {
      const last = this.storage.get(LAST_LEVEL_KEY);
      await this.newGame(DIFFICULTIES.includes(last) ? last : 'Easy', { silent: true });
    } else {
      this.afterLoad();
    }
    this.startClock();
    this.watchLifecycle();
    // The app's open-time streak check: a missed day breaks the streak (no repair offer without ads).
    setTimeout(() => this.checkStreak(), 700);
  }

  async newGame(difficulty, { silent = false } = {}) {
    await closeOverlay();
    const p = await this.puzzles.classic(difficulty);
    this.session.clearSave('normal');
    this.session.start({ puzzle: p.puzzle, solution: p.solution, difficulty, mode: 'normal' });
    this.storage.set(LAST_LEVEL_KEY, difficulty);
    track('sudoku_game_start', { mode: 'classic', difficulty });
    this.afterLoad(!silent);
  }

  async startDaily(dateKey, { fromLink = false, restart = false } = {}) {
    await closeOverlay();
    const saved = this.session.savedInfo('daily');
    if (!restart && saved && saved.dailyDate === dateKey) {
      this.session.resume('daily');
      this.afterLoad(true);
      return;
    }
    const p = await this.puzzles.daily(dateKey);
    if (!p) {
      if (fromLink && !this.session.game && !this.session.resume('normal')) await this.newGame('Easy', { silent: true });
      this.message(this.t('webDailyMissing'), { error: true });
      return;
    }
    this.session.clearSave('daily');
    this.session.start({ puzzle: p.puzzle, solution: p.solution, difficulty: p.level, mode: 'daily', dailyDate: dateKey });
    track('sudoku_game_start', { mode: 'daily', difficulty: p.level });
    this.afterLoad(true);
  }

  afterLoad(animate = false) {
    this.hintSheet.hide();
    hideMessage(this.msgs);
    this.scoreQueue = [];
    this.view.popCell = null;
    if (!document.hidden && !overlayOpen()) this.session.resumeClock();
    if (this.session.checkAutoComplete()) this.runAutoComplete();
    this.render();
    if (animate) {
      this.board.el.animate([{ opacity: 0.4, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,.9,.3,1)' });
    }
  }

  // ─── input ───────────────────────────────────────────────────────

  onCell(i) {
    this.handle(this.session.selectCell(i));
  }

  onTool(key) {
    const s = this.session;
    switch (key) {
      case 'erase': this.handle(s.erase()); break;
      case 'fast': this.handle(s.toggleFastNotes()); break;
      case 'notes': this.handle(s.toggleNotes()); break;
      case 'undo': this.handle(s.undo()); break;
      case 'hint': this.useHint(); break;
      default: break;
    }
  }

  async useHint() {
    if (this.session.hintActive) return;
    this.tools.hint.el.classList.add('down');
    // Let the pressed state paint before the search runs (worst case ~20 ms).
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    this.tools.hint.el.classList.remove('down');
    let o = this.session.useHint();
    if (o.pending) {
      await this.hintsReady;
      o = this.session.useHint();
    }
    this.handle(o);
  }

  onKey(e) {
    if (e.defaultPrevented || e.metaKey && e.key !== 'z' || e.altKey) return;
    const target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (overlayOpen()) return;
    const s = this.session;
    if (!s.game) return;
    if (s.hintActive) {
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        const a = s.activeHint;
        if (a.stepIndex >= a.hint.steps.length - 1) this.handle(s.applyHint());
        else { s.hintNextStep(); this.render(); }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        s.hintPrevStep();
        this.render();
      }
      return;
    }
    const k = e.key;
    if (/^[1-9]$/.test(k)) {
      e.preventDefault();
      this.flashKey(Number(k));
      this.handle(s.inputDigit(Number(k)));
    } else if (k.startsWith('Arrow')) {
      e.preventDefault();
      const r = rowOf(s.selected);
      const c = colOf(s.selected);
      const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      const next = ((r + dr + 9) % 9) * 9 + ((c + dc + 9) % 9);
      // Moving with the keyboard only selects (a locked digit is not entered).
      s.selected = next;
      this.render();
    } else if (k === 'Backspace' || k === 'Delete' || k === '0') {
      e.preventDefault();
      this.handle(s.erase());
    } else if ((k === 'z' || k === 'Z') && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      this.handle(s.undo());
    } else if (k === 'n' || k === 'N') {
      this.handle(s.toggleNotes());
    } else if (k === 'f' || k === 'F') {
      this.handle(s.toggleFastNotes());
    } else if (k === 'h' || k === 'H') {
      this.useHint();
    } else if (k === 'u' || k === 'U') {
      this.handle(s.undo());
    } else if (k === 'Escape' || k === 'p' || k === 'P') {
      this.openPause();
    }
  }

  flashKey(d) {
    const el = this.keys[d - 1].el;
    el.classList.add('down');
    setTimeout(() => el.classList.remove('down'), 120);
  }

  // ─── outcomes ────────────────────────────────────────────────────

  handle(o) {
    if (!o) return;
    if (o.feedback) this.sound.feedback(o.feedback);
    if (o.placement) this.onPlacement(o.placement);
    if (o.message) this.message(this.t(o.message === 'noSmartHints' ? 'hintNoSmartHints' : o.message === 'selectEmptyCell' ? 'gSelectEmptyCell' : o.message === 'fastNotesAreOn' ? 'gFastNotesAreOn' : o.message), { error: o.message === 'noSmartHints', ms: o.message === 'noSmartHints' ? 3000 : 2000 });
    if (o.cleared) {
      this.message(this.t(o.cleared === 'colours' ? 'gAllColorsCleared' : 'gAllNotesCleared'), {
        ms: 4000,
        action: { label: this.t('gTapToUndo'), onClick: () => { this.handle(this.session.undoHoldClear(o.cleared === 'colours')); hideMessage(this.msgs); } },
      });
    }
    if (o.hint) track('sudoku_hint', { technique: o.hint.hint.technique.name });
    if (o.applied || o.revealed != null) {
      this.view.popCell = o.fills?.length ? o.fills[o.fills.length - 1] : o.revealed ?? null;
    }
    this.render();
    if (o.gate) this.openGate(o.gate);
    if (o.gameOver) setTimeout(() => this.openGameOver(), 450);
    if (o.won) this.onWin(o.won);
    if (o.autoComplete) this.runAutoComplete();
    this.view.popCell = null;
    this.view.shakeCell = null;
  }

  onPlacement(p) {
    const s = this.session;
    if (p.result.status === 'correct') {
      this.view.popCell = p.cell;
      const g = s.game;
      if (s.settings.pointsPopups && s.settings.displayScore && p.result.scoreDelta > 0) {
        const r = this.board.cellRect(p.cell);
        const base = this.game.getBoundingClientRect();
        pointsPopup(this.game, r.left - base.left + r.width / 2, r.top - base.top + 2, `+${num(p.result.scoreDelta, this.i18n.lang)}`);
      }
      if (s.settings.completionEffects) this.board.sweep(p.result.completedRows, p.result.completedCols, p.result.completedBlocks);
      if (s.settings.bonusMessages && p.result.breakdown) this.queueScoreMessages(p.result.breakdown);
      this.status.score.classList.remove('bump');
      void this.status.score.offsetWidth;
      this.status.score.classList.add('bump');
      if (g.isWon) this.board.winSweep();
    } else if (p.result.status === 'wrong') {
      this.view.shakeCell = p.cell;
    }
  }

  queueScoreMessages(b) {
    const t = this.t;
    const lines = [];
    if (b.speedMultiplier >= 2.5) lines.push([t('gLightningSpeed'), `×${b.speedMultiplier.toFixed(1)}`]);
    else if (b.speedMultiplier >= 2.0) lines.push([t('gQuickMove'), `×${b.speedMultiplier.toFixed(1)}`]);
    if (b.hintBonus > 0) lines.push([t('gSmartHintBonus'), `+${b.hintBonus}`]);
    if (b.comebackBonus > 0) lines.push([t('gComeback'), `+${b.comebackBonus}`]);
    if (b.streakBonus > 0) lines.push([t('gStreakMessage', { count: b.streakAfter }), `+${b.streakBonus}`]);
    clearTimeout(this.scoreTimer);
    this.scoreQueue = lines;
    const next = () => {
      const line = this.scoreQueue.shift();
      if (!line) return;
      bonusBanner(this.game, line[0], line[1]);
      if (this.scoreQueue.length) this.scoreTimer = setTimeout(next, SCORE_STEP_MS);
    };
    next();
  }

  message(text, opts = {}) {
    showMessage(this.msgs, text, opts);
  }

  runAutoComplete() {
    clearInterval(this.autoTimer);
    this.autoTimer = setInterval(() => {
      const r = this.session.autoCompleteStep();
      if (r.cell != null) {
        this.sound.play('tap');
        this.view.popCell = r.cell;
        this.render();
        this.view.popCell = null;
      }
      if (r.done) {
        clearInterval(this.autoTimer);
        this.autoTimer = null;
        this.render();
        if (r.won) {
          this.board.winSweep();
          this.onWin(r.won);
        }
      }
    }, 400);
  }

  // ─── rendering ───────────────────────────────────────────────────

  render() {
    const s = this.session;
    const g = s.game;
    if (!g) return;
    const t = this.t;
    const set = s.settings;

    // status row
    const lvl = t(LEVEL_KEYS[s.difficulty] || 'gDifficultyMedium');
    if (s.mode === 'daily') {
      this.status.level.className = 'chip daily';
      this.status.level.innerHTML = `<img src="${IMG('dailyCup.webp')}" alt="" width="20" height="20"><b>${escapeHtml(lvl)}</b>${glyph('chev', { stroke: 2.4 })}`;
    } else {
      this.status.level.className = 'chip';
      this.status.level.innerHTML = `${STATUS.bars}<b>${escapeHtml(lvl)}</b>${glyph('chev', { stroke: 2.4 })}`;
    }
    this.status.level.querySelector('.chev, svg:last-child')?.classList.add('chev');
    this.status.level.setAttribute('aria-label', `${s.mode === 'daily' ? t('dcTitle') : t('dlgDifficulty')}: ${lvl}`);
    this.status.score.textContent = num(g.score, this.i18n.lang);
    this.status.time.textContent = clock(s.elapsed);
    this.status.mist.textContent = `${g.mistakes}/${g.allowedMistakes}`;
    this.status.mistWrap.classList.toggle('hit', g.mistakes > 0);
    this.status.el.classList.toggle('no-score', !set.displayScore);
    this.status.el.classList.toggle('no-time', !set.displayTimer);

    // board view model
    const sel = s.selected;
    const selVal = g.valueAt(sel) || 0;
    const locked = s.lockedDigit;
    const emphasis = locked || (g.isCorrectAt(sel) || g.board.isGiven(sel) ? selVal : 0) || null;
    const wash = new Set();
    const same = new Set();
    if (!s.hintActive) {
      for (let i = 0; i < 81; i++) {
        if ((set.highlightRowsCols && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel))) || (set.highlightBlocks && blockOf(i) === blockOf(sel))) wash.add(i);
        if (set.highlightIdentical && emphasis && g.valueAt(i) === emphasis && !g.isWrongAt(i)) same.add(i);
      }
    }
    const cells = [];
    for (let i = 0; i < 81; i++) {
      const value = g.valueAt(i) || 0;
      const kind = !value ? null : g.board.isGiven(i) || s.isRevealed(i) ? 'given' : g.isWrongAt(i) ? 'wrong' : 'user';
      const notes = value ? EMPTY : g.fastNotesOn ? g.fastNotesAt(i) : g.userNotesAt(i);
      cells.push({ value, kind, notes, fast: g.fastNotesOn, colour: g.colourAt(i) });
    }
    let hint = null;
    if (s.activeHint) {
      const a = s.activeHint;
      const overlay = a.hint.showsCandidateOverlay ? a.hint.overlayCandidates : null;
      hint = {
        step: a.hint.steps[a.stepIndex],
        overlay,
        eliminations: a.hint.apply.eliminations,
        placed: g.filled,
        notesAt: (i) => (overlay ? overlay.get(i) || EMPTY : cells[i].notes),
      };
    }
    this.board.render({
      cells, selected: sel, emphasis, wash, same, theme: this.root.dataset.theme, hint,
      popCell: this.view.popCell, shakeCell: this.view.shakeCell,
    });

    // tools
    const tl = this.tools;
    tl.undo.el.hidden = !set.undoButton;
    this.setBadge(tl.undo, set.undoButton ? String(g.freeUndosRemaining) : '', false);
    this.setBadge(tl.fast, s.fastNotesUnlocked ? (g.fastNotesOn ? 'ON' : 'OFF') : 'lock', g.fastNotesOn);
    tl.fast.el.classList.toggle('on', g.fastNotesOn);
    const colour = s.colourMode;
    tl.notes.img.src = IMG(colour ? TOOL_ART.colour : TOOL_ART.notes);
    tl.notes.cap.textContent = t(colour ? 'gColor' : 'gNotes');
    this.setBadge(tl.notes, colour ? '' : g.notesMode ? 'ON' : 'OFF', g.notesMode);
    tl.notes.el.classList.toggle('on', g.notesMode || colour);
    tl.hint.cap.textContent = t(set.smartHints ? 'gSmartHint' : 'gHint');
    this.setBadge(tl.hint, s.hintsLeft > 0 ? String(s.hintsLeft) : 'lock', s.hintsLeft > 0);

    // pad
    for (let d = 1; d <= 9; d++) {
      const k = this.keys[d - 1];
      const left = g.remainingForDigit(d);
      if (colour) {
        k.el.className = `key colour${s.lockedColour === d ? ' locked' : ''}`;
        k.el.style.setProperty('--swatch', CELL_COLOURS[d - 1]);
        k.kc.textContent = '';
        k.el.setAttribute('aria-label', `${t('gColor')} ${d}`);
      } else {
        k.el.className = `key${left <= 0 ? ' done' : ''}${locked === d ? ' locked' : ''}${g.notesMode ? ' notes' : ''}`;
        k.kc.textContent = left > 0 ? String(left) : '';
        k.el.setAttribute('aria-label', String(d));
      }
      k.el.tabIndex = !colour && left <= 0 ? -1 : 0;
    }

    // hint sheet over the controls
    const controls = this.L.mode === 'phone' ? [this.toolsEl, this.padEl] : [this.side];
    if (s.activeHint) {
      // Phone: from just under the board to the bottom of the screen (the
      // tools and pad are underneath); desk / landscape: over the pad column.
      const base = this.game.getBoundingClientRect();
      const rects = controls.map((c) => c.getBoundingClientRect());
      const viewBottom = (window.visualViewport?.height || innerHeight) - base.top - 8;
      let top;
      let bottom;
      let left;
      let width;
      const boardRect = this.board.el.getBoundingClientRect();
      if (this.L.mode === 'phone') {
        // Cover the tools and pad (they are wider than the board) down to the screen bottom.
        top = boardRect.bottom - base.top + 10;
        bottom = Math.max(viewBottom, Math.max(...rects.map((r) => r.bottom)) - base.top + 4);
        const l = Math.min(boardRect.left, ...rects.map((r) => r.left)) - base.left - 6;
        const r = Math.max(boardRect.right, ...rects.map((r) => r.right)) - base.left + 6;
        left = l;
        width = r - l;
      } else {
        top = Math.min(...rects.map((r) => r.top)) - base.top - 8;
        bottom = Math.max(...rects.map((r) => r.bottom)) - base.top + 8;
        const colL = Math.min(...rects.map((r) => r.left)) - base.left;
        const colR = Math.max(...rects.map((r) => r.right)) - base.left;
        if (this.L.mode === 'desk') {
          // A little wider than the pad column, into the gap before the board.
          width = Math.min(320, colR - colL + 48);
          left = Math.max(-((base.left) - 8), (colL + colR) / 2 - width / 2);
          left = Math.min(left, boardRect.left - base.left - 12 - width);
        } else {
          left = Math.max(colL - 8, boardRect.right - base.left + 8);
          width = Math.max(colR + 8, left + 220) - left;
        }
        if (bottom - top < 260) {
          const extra = 260 - (bottom - top);
          top -= extra / 2;
          bottom += extra / 2;
        }
      }
      this.hintSheet.show(this.game, { left, top, width, height: bottom - top }, s.activeHint);
      for (const c of controls) c.inert = true;
    } else {
      this.hintSheet.hide();
      for (const c of controls) c.inert = false;
    }
  }

  setBadge(tool, value, accent) {
    const b = tool.badge;
    if (value === '' || value == null) {
      b.hidden = true;
      return;
    }
    b.hidden = false;
    b.classList.toggle('acc', !!accent && value !== 'lock' && value !== 'OFF');
    if (value === 'lock') b.innerHTML = LOCK;
    else b.textContent = value;
  }

  cellLabel(i, c) {
    const row = rowOf(i) + 1;
    const col = colOf(i) + 1;
    if (c.value) return this.t(c.kind === 'wrong' ? 'webCellWrong' : 'webCellValue', { row, col, value: c.value });
    if (c.notes && c.notes.size) return this.t('webCellNotes', { row, col, notes: [...c.notes].sort().join(' ') });
    return this.t('webCellEmpty', { row, col });
  }

  // ─── dialogs ─────────────────────────────────────────────────────

  pauseFor(fn) {
    const wasRunning = this.session.running;
    this.session.pauseClock();
    this.userPaused = true;
    fn(() => {
      this.userPaused = false;
      if (wasRunning || (!this.session.won && !this.session.gameOver)) this.session.resumeClock();
    });
  }

  close(after) {
    return closeOverlay().then(() => after?.());
  }

  openGate(gate) {
    const t = this.t;
    if (gate.state === 'ad') return; // ads era: the rewarded flow plugs in here
    const s = this.session;
    if (gate.kind === Gate.fastNotes) {
      this.pauseFor((resume) => {
        dialog({
          art: 'fastNote.webp', artW: 76, title: t('perkFastNotesTitle'),
          body: this.perkBody('perkFastNotes', CompletionStreak.freeFastNotesDaysRequired),
          mid: this.streakWell(CompletionStreak.freeFastNotesDaysRequired),
          prim: { label: t('dlgOk'), onClick: () => this.close(resume) },
          dismiss: () => this.close(resume),
        });
      });
    } else if (gate.kind === Gate.hint) {
      const free = hintBudgetFor(s.difficulty) + (perksFrom(this.streak).hasExtraHintPerk ? 1 : 0);
      const lvl = t(LEVEL_KEYS[s.difficulty] || 'gDifficultyMedium');
      this.pauseFor((resume) => {
        dialog({
          art: 'hint.webp', artW: 72, title: t('gSmartHint'),
          body: `${free === 0 ? t('webHintsNotOnLevel', { level: lvl }) : t('webHintsNoneLeft')} ${t('webHintsStreak')}`,
          mid: this.streakWell(CompletionStreak.extraHintDaysRequired),
          prim: { label: t('dlgOk'), onClick: () => this.close(resume) },
          dismiss: () => this.close(resume),
        });
      });
    } else if (gate.kind === Gate.undo) {
      this.pauseFor((resume) => {
        dialog({
          art: 'undo.webp', artW: 64, title: t('gUndo'), body: t('webUndoUsedUp'),
          prim: { label: t('dlgOk'), onClick: () => this.close(resume) },
          dismiss: () => this.close(resume),
        });
      });
    }
  }

  /** The app's perk message for the current streak state. */
  perkBody(prefix, required) {
    const t = this.t;
    const cur = this.streak.currentStreak;
    if (this.streak.isStreakActive && cur > 0) return t(`${prefix}Progress`, { remaining: Math.max(1, required - cur), streak: cur });
    if (this.streak.lastGameCompletedDate) return t(`${prefix}Broken`, { required });
    return t(`${prefix}NoStreak`, { required });
  }

  streakWell(required) {
    const cur = this.streak.isStreakActive ? this.streak.currentStreak : 0;
    const pct = Math.min(100, (cur / required) * 100);
    return h('div.well.streak-well', {},
      h('div.row', {}, h('span', {}, this.t('webDayStreak')), h('span', {}, this.t('dcDaysOfRequired', { cups: cur, required }))),
      h('div.track', {}, h('i', { style: { width: `${pct}%` } })));
  }

  openGameOver() {
    const t = this.t;
    const s = this.session;
    const daily = s.mode === 'daily';
    const date = s.dailyDate;
    const level = s.difficulty;
    track('sudoku_game_over', { mode: s.mode, difficulty: level });
    dialog({
      title: t(daily ? 'dlgTryAgainTitle' : 'dlgNewGameTitle'),
      body: t('webGameOverBody'),
      sec: { label: t('dlgHome'), onClick: () => { location.href = '/'; } },
      prim: {
        label: t(daily ? 'dlgTryAgain' : 'dlgYes'),
        onClick: () => (daily ? this.startDaily(date, { restart: true }) : this.newGame(level)),
      },
    });
  }

  onWin(summary) {
    if (!summary) return;
    const t = this.t;
    this.sound.play('win');
    this.sound.feedback('success');
    track('sudoku_win', { mode: summary.mode, difficulty: summary.difficulty, mistakes: summary.mistakes });
    const delay = summary.penalty > 0 ? 1700 : 900;
    if (summary.penalty > 0) {
      setTimeout(() => this.message(`${summary.mistakes} ${t('dlgMistakes')}  −${num(summary.penalty, this.i18n.lang)}`, { error: true, ms: 1500 }), 650);
    }
    setTimeout(() => this.render(), delay - 100);
    setTimeout(() => this.openWin(summary), delay);
  }

  openWin(summary) {
    const t = this.t;
    const lang = this.i18n.lang;
    const daily = summary.mode === 'daily';
    const mid = [
      tiles([
        [t('hiLevel'), t(LEVEL_KEYS[summary.difficulty] || 'gDifficultyMedium')],
        [t('hiScore'), num(summary.finalScore, lang)],
        [t('hiTime'), clock(summary.timeSeconds)],
      ]),
    ];
    if (!daily) {
      mid.push(h('div.pbl', {}, t('dlgPersonalBest')));
      mid.push(tiles([
        [t('hiScore'), num(summary.highScore, lang), summary.isNewHighScore],
        [t('hiTime'), clock(summary.bestTimeSeconds), summary.isNewBestTime],
      ]));
    } else {
      const day = DailyRules.parseDateKey(this.session.dailyDate || this.daily.todayKey) || new Date();
      const cups = this.daily.cupsInMonth(day.getFullYear(), day.getMonth() + 1);
      const req = this.daily.daysRequiredForTrophy(day.getFullYear(), day.getMonth() + 1);
      mid.push(h('div.well.streak-well', {},
        h('div.row', {}, h('span', {}, new Intl.DateTimeFormat(lang, { month: 'long' }).format(day)), h('span', {}, t('dcDaysOfRequired', { cups, required: req }))),
        h('div.track', {}, h('i', { style: { width: `${req ? (cups / req) * 100 : 0}%` } }))));
    }
    const foot = h('div.insrow', {}, h('span', {}, t('webWinInstall')),
      h('div.qr', {}, qrImage(t('webInstallScan'))),
      storeBadges(t, { size: 36 }));
    foot.querySelector('.qr img').style.cssText = 'width:112px;height:112px;background:#fff;border-radius:10px;padding:6px';
    confetti();
    dialog({
      art: daily ? 'dailyCup.webp' : 'cup.webp', artW: 84, ribbon: summary.mistakes === 0 ? t('winPerfect') : null,
      heading: t('dlgCongratulations'), mid,
      sec: { label: t('dlgHome'), onClick: () => { location.href = '/'; } },
      prim: { label: t('dlgNewGame'), onClick: () => this.close(() => this.openLevels()) },
      text: daily ? { label: t('webCalendar'), onClick: () => this.close(() => this.openCalendar()) } : null,
      foot,
    });
  }

  openLevels() {
    const t = this.t;
    const s = this.session;
    this.pauseFor((resume) => {
      const rows = [];
      const today = this.daily.today;
      const todayLevel = t(LEVEL_KEYS[DailyRules.difficultyFor(today)]);
      rows.push(this.lrow({
        cls: 'pri',
        label: h('span', { style: { display: 'grid', gap: '3px', textAlign: 'left' } }, t('dcCoachTitle'), h('small', {}, `${t('webDailyToday')} · ${todayLevel}`)),
        right: h('img', { src: IMG('dailyCup.webp'), alt: '', width: 34, height: 34 }),
        onClick: () => this.close(() => this.openCalendar()),
      }));
      const saved = s.mode !== 'normal' ? s.savedInfo('normal') : null;
      if (saved) {
        rows.push(this.lrow({
          label: h('span', { style: { display: 'grid', gap: '3px', textAlign: 'left' } }, t('dlgContinueGame'), h('small', {}, `${t(LEVEL_KEYS[saved.difficulty])} · ${clock(saved.elapsed)}`)),
          right: h('span', { html: glyph('play', { size: 22 }) }),
          onClick: () => this.close(() => { s.resume('normal'); this.afterLoad(true); }),
        }));
      }
      const order = [...DIFFICULTIES].reverse();
      for (const d of order) {
        const steps = DIFFICULTIES.indexOf(d) + 1;
        const meter = h('span.meter', { 'aria-hidden': 'true' }, ...Array.from({ length: 8 }, (_, b) => h(`i${b < steps ? '.on' : ''}`, { style: { height: `${5 + 2 * b}px` } })));
        rows.push(this.lrow({
          cls: s.mode === 'normal' && s.difficulty === d ? 'cur' : '',
          label: t(LEVEL_KEYS[d]),
          right: meter,
          onClick: () => this.newGame(d),
        }));
      }
      sheet({
        eye: t('dlgNewGameTitle'),
        children: [...rows, button('btxt', t('dlgCancel'), () => this.close(resume))],
        dismiss: () => this.close(resume),
      });
    });
  }

  lrow({ cls = '', label, right, onClick }) {
    const b = h(`button.lrow${cls ? `.${cls}` : ''}`, { type: 'button' }, label, right);
    pressable(b, { onTap: onClick });
    return b;
  }

  openPause() {
    if (overlayOpen() || !this.session.game) return;
    const t = this.t;
    const s = this.session;
    const g = s.game;
    const tips = Array.from({ length: 33 }, (_, i) => `dlgPauseTips${i + 1}`).filter((k) => k !== 'dlgPauseTips19');
    const tip = t(tips[Math.floor(Math.random() * tips.length)]);
    this.pauseFor((resume) => {
      dialog({
        title: t('dlgPaused'),
        mid: [
          tiles([
            [t('hiLevel'), t(LEVEL_KEYS[s.difficulty] || 'gDifficultyMedium')],
            [t('hiTime'), clock(s.elapsed)],
            [t('dlgMistakes'), `${g.mistakes}/${g.allowedMistakes}`],
          ]),
          h('div.well.tip', {}, tip),
        ],
        sec: { label: t('dlgNewGame'), onClick: () => this.close(() => this.openLevels()) },
        prim: { label: t('dlgResume'), onClick: () => this.close(resume) },
        dismiss: () => this.close(resume),
      });
    });
  }

  openSettings() {
    if (overlayOpen()) return;
    const t = this.t;
    const s = this.session;
    this.pauseFor((resume) => {
      const row = (title, desc, checked, onChange) => {
        const input = h('input', { type: 'checkbox', role: 'switch', 'aria-label': title });
        input.checked = checked;
        input.addEventListener('change', () => onChange(input.checked));
        return h('label.set-row', {}, h('span', {}, h('b', {}, title), desc ? h('small', {}, desc) : null), h('span.switch', {}, input, h('i')));
      };
      const setting = (key, titleKey, descKey) =>
        row(t(titleKey), descKey ? t(descKey) : '', !!s.settings[key], (v) => {
          s.settings[key] = v;
          this.savePrefs();
          this.render();
        });
      const themes = [['auto', 'webThemeAuto'], ['light', 'themesLightMode'], ['dark', 'themesDarkMode'], ['soft', 'themesSoftMode']];
      const seg = h('div.seg3', { role: 'group', 'aria-label': t('webThemeTitle'), style: { gridTemplateColumns: 'repeat(4, 1fr)' } },
        ...themes.map(([k, label]) => {
          const b = h('button', { type: 'button', 'aria-pressed': String((this.prefs.theme || 'auto') === k) }, t(label).replace(/ Mode$/, ''));
          b.addEventListener('click', () => {
            this.prefs.theme = k === 'auto' ? null : k;
            this.savePrefs();
            applyTheme(this.root, resolveTheme(this.prefs.theme));
            for (const x of seg.children) x.setAttribute('aria-pressed', String(x === b));
            this.render();
          });
          return b;
        }));
      const smart = setting('smartHints', 'dlgSmartHintsTitle', s.settings.smartHints ? 'dlgSmartHintsOnDesc' : 'dlgSmartHintsOffDesc');
      sheet({
        eye: t('dlgGameSettings'),
        children: [
          h('div.set-sec', {}, t('webThemeTitle')), seg,
          h('div.set-sec', {}, t('dlgSectionPlay')),
          smart,
          setting('autoComplete', 'dlgAutoCompleteTitle', 'dlgAutoCompleteDesc'),
          setting('numberFirst', 'dlgNumberFirstTitle', 'dlgNumberFirstDesc'),
          setting('holdToErase', 'dlgHoldToEraseTitle', 'dlgHoldToEraseDesc'),
          setting('undoButton', 'dlgUndoButtonTitle', 'dlgUndoButtonDesc'),
          h('div.set-sec', {}, t('dlgSectionHighlights')),
          setting('highlightRowsCols', 'dlgHighlightColRowTitle', 'dlgHighlightColRowDesc'),
          setting('highlightBlocks', 'dlgHighlightBlocksTitle', 'dlgHighlightBlocksDesc'),
          setting('highlightIdentical', 'dlgHighlightIdenticalTitle', 'dlgHighlightIdenticalDesc'),
          h('div.set-sec', {}, t('dlgSectionDisplay')),
          setting('displayScore', 'dlgDisplayScoreTitle', 'dlgDisplayScoreDesc'),
          setting('displayTimer', 'dlgDisplayTimerTitle', 'dlgDisplayTimerDesc'),
          setting('pointsPopups', 'dlgPointsPopupsTitle', 'dlgPointsPopupsDesc'),
          h('div.set-sec', {}, t('dlgSectionEffects')),
          setting('completionEffects', 'dlgCompletionEffectsTitle', 'dlgCompletionEffectsDesc'),
          setting('bonusMessages', 'dlgBonusMessagesTitle', 'dlgBonusMessagesDesc'),
          h('div.set-sec', {}, t('webSectionApp')),
          row(t('webSound'), t('webSoundDesc'), this.prefs.sound !== false, (v) => { this.prefs.sound = v; this.sound.enabled = v; this.savePrefs(); }),
          row(t('webVibration'), t('webVibrationDesc'), this.prefs.vibration !== false, (v) => { this.prefs.vibration = v; this.sound.vibration = v; this.savePrefs(); }),
          button('btxt', t('dlgOk'), () => this.close(resume)),
        ],
        dismiss: () => this.close(resume),
      });
      // keep the Smart Hints description in step with its switch
      smart.querySelector('input').addEventListener('change', (e) => {
        smart.querySelector('small').textContent = t(e.target.checked ? 'dlgSmartHintsOnDesc' : 'dlgSmartHintsOffDesc');
      });
    });
  }

  savePrefs() {
    this.prefs.settings = { ...this.session.settings };
    this.storage.set(PREFS_KEY, this.prefs);
  }

  openCalendar(month = null) {
    const t = this.t;
    const lang = this.i18n.lang;
    const dc = this.daily;
    const today = dc.today;
    const shown = month || new Date(today.getFullYear(), today.getMonth(), 1);
    let selected = this.calendarSel && this.calendarSel.getMonth() === shown.getMonth() ? this.calendarSel : today;
    this.pauseFor((resume) => {
      const grid = h('div.cal-grid');
      const action = h('div');
      const meta = h('div.cal-meta');
      const fmtMonth = new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' });
      const fmtDay = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' });
      const wd = new Intl.DateTimeFormat(lang, { weekday: 'narrow' });
      const draw = () => {
        grid.replaceChildren();
        for (let i = 0; i < 7; i++) grid.append(h('span.wd', {}, wd.format(new Date(2024, 0, 1 + i)))); // 2024-01-01 is a Monday
        const first = new Date(shown.getFullYear(), shown.getMonth(), 1);
        const lead = (first.getDay() + 6) % 7;
        for (let i = 0; i < lead; i++) grid.append(h('span'));
        const last = DailyRules.lastDayOfMonth(shown.getFullYear(), shown.getMonth() + 1).getDate();
        for (let d = 1; d <= last; d++) {
          const day = new Date(shown.getFullYear(), shown.getMonth(), d);
          const state = dc.stateFor(day);
          const cls = {
            [DayState.beforeLaunch]: 'flat', [DayState.future]: 'future', [DayState.today]: 'today',
            [DayState.earned]: 'earned', [DayState.locked]: 'locked', [DayState.unlocked]: '',
          }[state];
          const isSel = DailyRules.compareDays(day, selected) === 0;
          const b = h(`button.cal-day${cls ? `.${cls}` : ''}${isSel ? '.sel' : ''}`, { type: 'button', 'aria-label': fmtDay.format(day), 'aria-pressed': String(isSel) },
            h('span', {}, String(d)), state === DayState.earned ? h('img', { src: IMG('dailyCup.webp'), alt: '' }) : null);
          if (state === DayState.beforeLaunch || state === DayState.future) b.disabled = true;
          b.addEventListener('click', () => {
            selected = day;
            this.calendarSel = day;
            draw();
          });
          grid.append(b);
        }
        const y = shown.getFullYear();
        const m = shown.getMonth() + 1;
        const streakDays = dc.currentStreak();
        meta.replaceChildren(
          h('span', {}, t('dcDaysOfRequired', { cups: dc.cupsInMonth(y, m), required: dc.daysRequiredForTrophy(y, m) })),
          streakDays > 0 ? h('b', {}, t('dcStreakDays', { count: streakDays })) : '');
        const key = DailyRules.dateKey(selected);
        const state = dc.stateFor(selected);
        const isToday = DailyRules.compareDays(selected, today) === 0;
        const saved = this.session.savedInfo('daily');
        action.replaceChildren();
        if (state === DayState.locked) {
          action.append(h('p.dbody', { style: { margin: '10px 4px', fontSize: '15px', textAlign: 'center' } }, t('webDailyLocked')));
        } else if (dc.canPlay(selected)) {
          const label = saved && saved.dailyDate === key
            ? t('dcContinue')
            : state === DayState.earned ? t('dcPlayAgain') : isToday ? t('dcPlayToday') : t('dcPlayDay', { day: fmtDay.format(selected) });
          action.append(h('div.btns.one', {}, button('bpri', label, () => this.startDaily(key))));
        }
      };
      const prev = button('gbtn', '', () => this.close(() => this.openCalendar(new Date(shown.getFullYear(), shown.getMonth() - 1, 1))), { html: glyph('left'), 'aria-label': '‹' });
      const next = button('gbtn', '', () => this.close(() => this.openCalendar(new Date(shown.getFullYear(), shown.getMonth() + 1, 1))), { html: glyph('right'), 'aria-label': '›' });
      const launch = dc.launchDate;
      prev.disabled = shown.getFullYear() < launch.getFullYear() || (shown.getFullYear() === launch.getFullYear() && shown.getMonth() <= launch.getMonth());
      next.disabled = shown.getFullYear() > today.getFullYear() || (shown.getFullYear() === today.getFullYear() && shown.getMonth() >= today.getMonth());
      draw();
      sheet({
        eye: t('dcTitle'),
        children: [h('div.cal-head', {}, prev, h('b', {}, fmtMonth.format(shown)), next), grid, meta, action, button('btxt', t('dlgCancel'), () => this.close(resume))],
        dismiss: () => this.close(resume),
      });
    });
  }

  checkStreak() {
    const t = this.t;
    let r = this.streak.checkAndUseStreakShield();
    let missed = this.streak.missedDays;
    if (r === StreakShieldResult.repairable) {
      // The repair needs a rewarded ad; without ads the streak simply breaks.
      missed = this.streak.missedDays;
      this.streak.declineStreakRepair();
      r = StreakShieldResult.streakBroken;
    }
    if (r === StreakShieldResult.shieldUsed) {
      this.pauseFor((resume) => dialog({
        art: 'shield.webp', artW: 72, title: t('ssShieldUsedTitle'), body: t('ssShieldUsedMessage', { currentStreak: this.streak.currentStreak }),
        prim: { label: t('ssOk'), onClick: () => this.close(resume) }, dismiss: () => this.close(resume),
      }));
    } else if (r === StreakShieldResult.streakBroken && missed > 0) {
      this.pauseFor((resume) => dialog({
        art: 'heart.webp', artW: 64, title: t('ssStreakLostTitle'), body: t('ssStreakLostMessage', { missedDays: missed }),
        prim: { label: t('ssOk'), onClick: () => this.close(resume) }, dismiss: () => this.close(resume),
      }));
    }
  }

  // ─── clock and page lifecycle ────────────────────────────────────

  startClock() {
    this.clockTimer = setInterval(() => {
      const s = this.session;
      if (document.hidden || this.userPaused || overlayOpen()) return;
      if (!s.running) return;
      s.tick();
      this.status.time.textContent = clock(s.elapsed);
    }, 1000);
  }

  watchLifecycle() {
    const s = this.session;
    const save = () => s.persist();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        s.pauseClock();
        save();
      } else {
        if (this.stale) this.resync();
        if (!this.userPaused && !overlayOpen()) s.resumeClock();
      }
    });
    addEventListener('pagehide', save);
    addEventListener('pageshow', (e) => {
      if (e.persisted) this.resync();
    });
    // Another tab saved over this game's slot: reload it when this tab returns.
    addEventListener('storage', (e) => {
      if (e.key && e.key.startsWith('asapps.sudoku.save.')) this.stale = true;
    });
  }

  resync() {
    this.stale = false;
    const mode = this.session.mode;
    if (this.session.resume(mode)) {
      this.afterLoad();
      this.message(this.t('webOtherTab'));
    }
  }
}

const EMPTY = new Set();
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function loadPrefs(storage) {
  const raw = storage.get(PREFS_KEY);
  const prefs = raw && typeof raw === 'object' ? raw : {};
  return {
    theme: ['light', 'dark', 'soft'].includes(prefs.theme) ? prefs.theme : null,
    sound: prefs.sound !== false,
    vibration: prefs.vibration !== false,
    settings: { ...DEFAULT_SETTINGS, ...(prefs.settings || {}) },
  };
}

async function boot() {
  const storage = browserStorage();
  const prefs = loadPrefs(storage);
  applyTheme(document.body, resolveTheme(prefs.theme));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (!prefs.theme) {
      applyTheme(document.body, resolveTheme(null));
      window.__sudoku?.render();
    }
  });
  const i18n = await loadStrings(document.documentElement.lang || 'en');
  const app = new App({ storage, prefs, i18n });
  window.__sudoku = app;
  await app.start();
  document.body.classList.add('ready');
}

boot().catch((e) => {
  console.error(e);
  const stage = document.getElementById('stage');
  if (stage) stage.dataset.error = '1';
});
