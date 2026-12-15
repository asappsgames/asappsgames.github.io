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
import { loadStrings, resolveLocale } from './ui/i18n.js';
import {
  dialog, sheet, tiles, button, storeBadges, qrImage, closeOverlay, overlayOpen,
  confetti,
} from './ui/overlays.js';
import { StatusLane } from './ui/lane.js';
import { KeyPreview } from './ui/keypreview.js';

/** First day of the web Daily Challenge (set to the publish day). */
const WEB_DAILY_LAUNCH = new Date(2026, 11, 15); // published 16 Dec in Australia, still 15 Dec in the Americas: no one's today falls before it
const PREFS_KEY = 'asapps.sudoku.prefs';
const LAST_LEVEL_KEY = 'asapps.sudoku.lastLevel';
const LAST_MODE_KEY = 'asapps.sudoku.lastMode';
const WIDE = '(min-width: 900px) and (min-height: 521px)';
const LEVEL_KEYS = {
  Beginner: 'gDifficultyBeginner', Easy: 'gDifficultyEasy', Medium: 'gDifficultyMedium', Hard: 'gDifficultyHard',
  Expert: 'gDifficultyExpert', Master: 'gDifficultyMaster', Diabolical: 'gDifficultyDiabolical', Clues17: 'gDifficultyClues17',
};
const TOOL_ART = { erase: 'erase.webp', fast: 'fastNote.webp', notes: 'notes.webp', hint: 'hint.webp', undo: 'undo.webp', colour: 'colourTool.webp' };
const TOOL_SCALE = { erase: 0.74, fast: 0.7, notes: 0.7, hint: 0.8, undo: 0.7, colour: 0.72 };
const LEVEL_MIN_FS = 10; // a long level name shrinks to this before it is cut with "…" (fitLevel)
const CAPTION_MIN_FS = 8; // a long tool caption shrinks to this before a word may break (fitCaptions)
const SCORE_STEP_MS = 1100;
const BONUS_MS = 1600; // how long one bonus line shows (the app's banner)
const BONUS_AFTER_POP_MS = 550; // the "+120" beside the score is seen before the bonus pill covers it
/** "+120" in the player's language (where the sign goes; Western digits, given i18n.intl). */
const signed = (n, lang) => new Intl.NumberFormat(lang, { signDisplay: 'always' }).format(n);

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
      // The app checks the shield before recording a win (a long-open tab can cross days).
      streak: {
        recordGameCompletion: () => {
          if (this.streak.checkAndUseStreakShield() === StreakShieldResult.repairable) this.streak.declineStreakRepair();
          return this.streak.recordGameCompletion();
        },
      },
      awardCup: (date, r) => this.daily.awardCup(date, r),
    });
    this.hintsReady = this.loadHints();
    this.view = { popCell: null, shakeCell: null, kbSel: null };
    this.timers = new Set();
    this.busy = false;
    this.stale = false;
    this.build();
  }

  /** The Smart Hint engine loads after first paint; a failed load can be retried. */
  loadHints() {
    return import('./engine/hints/index.js')
      .then((m) => {
        this.session.setHintFinders(m.SMART_HINT_FINDERS);
        return true;
      })
      .catch(() => {
        this.hintsReady = null;
        return false;
      });
  }

  /** setTimeout that a new game cancels (win menu, game-over dialog, banners). */
  later(fn, ms) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  clearTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    this.lane?.stopBonuses();
  }

  // ─── building the page ───────────────────────────────────────────

  build() {
    const t = this.t;
    const stage = document.getElementById('stage');
    // Slim bar buttons (static HTML) and the site header's Get the app link.
    pressable(document.getElementById('btn-pause'), { onTap: () => this.openPause() });
    pressable(document.getElementById('btn-settings'), { onTap: () => this.openSettings() });
    // Pause and Settings for wide layouts, where the slim bar is hidden: at the end of the status row.
    const actPause = h('button.gbtn', { type: 'button', 'aria-label': t('webPause'), html: glyph('pause') });
    const actSettings = h('button.gbtn', { type: 'button', 'aria-label': t('webSettings'), html: glyph('gear') });
    pressable(actPause, { onTap: () => this.openPause() });
    pressable(actSettings, { onTap: () => this.openSettings() });

    this.status = {
      el: h('div.status'),
      level: h('button.chip', { type: 'button' }),
      score: h('b', {}, '0'),
      time: h('b', {}, '00:00'),
      mist: h('b', {}, '0/3'),
    };
    pressable(this.status.level, { onTap: () => (this.session.mode === 'daily' ? this.openCalendar() : this.openLevels()) });
    this.status.mistWrap = h('span.s-mist', { html: STATUS.heart }, this.status.mist);
    this.status.scoreWrap = h('span.s-score', { html: STATUS.star }, this.status.score);
    this.status.timeWrap = h('span.s-time', { html: STATUS.clock }, this.status.time);
    this.status.el.append(
      h('span.s-level', {}, this.status.level),
      this.status.scoreWrap,
      this.status.timeWrap,
      this.status.mistWrap,
      h('span.s-acts', {}, actPause, actSettings),
    );
    // Bonus lines, messages and "+120" all show in the status row, never on the board (owner pick).
    this.lane = new StatusLane(this.status.el, this.status.scoreWrap, { refocus: () => this.board.grid.focus({ preventScroll: true }) });

    this.board = new BoardView({
      onCell: (i) => this.onCell(i),
      label: (i, c) => this.cellLabel(i, c),
    });
    this.board.grid.setAttribute('aria-label', t('webBoardLabel'));
    this.board.deferTap = () => this.session.lockedDigit !== null || this.session.lockedColour !== null;

    this.tools = {};
    const tool = (key, labelKey, hold) => {
      const img = h('img', { src: IMG(TOOL_ART[key]), alt: '', width: 88, height: 88 });
      const disc = h('span.disc', { style: { '--art': String(TOOL_SCALE[key]) } }, img);
      const badge = h('span.bdg', { hidden: true });
      const ring = h('span.hold', { hidden: true, html: '<svg viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="50" r="48" pathLength="1" stroke-dasharray="0 1"/></svg>' });
      disc.append(badge, ring);
      const cap = h('span.cap', {}, t(labelKey));
      const b = h('button.tool', { type: 'button' }, disc, cap);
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
    this.padEl = h('div.pad', { role: 'group', 'aria-label': t('webNumbers') });
    for (let d = 1; d <= 9; d++) {
      // Touch presses show the key's own preview chip above the finger, with the lock's trace on it.
      const preview = new KeyPreview();
      const kd = h('span.kd', {}, String(d));
      const kc = h('span.kc', {}, '9');
      const key = h('button.key', { type: 'button', 'aria-label': String(d) }, kd, kc);
      this.padEl.append(key);
      this.keys.push({ el: key, kd, kc });
      let touch = false; // this press is a finger (or pen): the trace runs on the chip, not the key
      pressable(key, {
        onTap: () => this.handle(this.session.inputDigit(d)),
        onPress: (e) => {
          touch = e.pointerType !== 'mouse';
          if (!touch) return;
          const colour = this.session.colourMode;
          preview.show(key, { digit: d, notes: !colour && this.session.game?.notesMode, swatch: colour ? CELL_COLOURS[d - 1] : null });
        },
        onRelease: () => preview.hide(key),
        hold: {
          delay: 500, fill: 800,
          arm: () => (this.session.canLockDigit(d) && !overlayOpen() ? 'run' : 'tap'),
          progress: (u) => {
            if (touch) preview.progress(key, u);
            else key.style.boxShadow = `inset 0 0 0 ${Math.max(0.5, 3 * u)}px color-mix(in srgb, var(--acc) ${Math.round(70 * u)}%, transparent)`;
          },
          complete: () => {
            key.style.boxShadow = '';
            // A dialog that opened mid-hold (Pause from the keyboard) keeps the board as it was.
            if (overlayOpen()) {
              preview.hide(key);
              return;
            }
            preview.complete(key);
            this.handle(this.session.lockDigit(d));
          },
          cancel: () => {
            key.style.boxShadow = '';
          },
        },
      });
    }

    this.side = h('div.side');
    this.game = h('div.game', {}, this.status.el, this.board.el, this.toolsEl, this.padEl);
    stage.replaceChildren(this.game);

    this.hintSheet = new HintSheet(this.i18n, {
      onPrev: () => { this.session.hintPrevStep(); this.render(); },
      onNext: () => { this.session.hintNextStep(); this.render(); },
      onApply: () => this.handle(this.session.applyHint()),
    });

    this.layout();
    // Re-lay out on width / orientation changes only: not when a pinch-zoom or a
    // collapsing browser toolbar changes the visible height (the board would jump).
    this.lastW = document.documentElement.clientWidth;
    this.lastSvh = this.stableHeight();
    matchMedia(WIDE).addEventListener?.('change', () => this.layout());
    addEventListener('resize', () => {
      const w = document.documentElement.clientWidth;
      const hh = this.stableHeight();
      if (w !== this.lastW || Math.abs(hh - this.lastSvh) > 40) {
        this.lastW = w;
        this.lastSvh = hh;
        this.layout();
      }
    });
    document.addEventListener('keydown', (e) => this.onKey(e));
    // Audio may only start from a user gesture; iOS wants a click / touchend, others a press.
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) {
      document.addEventListener(type, () => this.sound.unlock(), { once: true, capture: true });
    }
    this.fillStaticText();
  }

  /**
   * Translates the page's static HTML (site bar, install card, promo).
   * A translated link inside an English part of the page (the site menu)
   * carries the game's language and direction itself.
   */
  fillStaticText() {
    const { lang, rtl } = this.i18n;
    for (const el of document.querySelectorAll('[data-t]')) {
      el.textContent = this.t(el.dataset.t);
      if (el.parentElement?.closest('[lang]')?.lang === 'en' && lang !== 'en') {
        el.lang = lang;
        el.dir = rtl ? 'rtl' : 'ltr';
      }
    }
    for (const el of document.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', this.t(el.dataset.tAria));
    for (const el of document.querySelectorAll('[data-t-alt]')) el.alt = this.t(el.dataset.tAlt);
  }

  /** The small-viewport height (browser toolbars shown): stable while the page scrolls. */
  stableHeight() {
    if (!this.svhProbe) {
      this.svhProbe = h('div', { 'aria-hidden': 'true', style: { position: 'fixed', top: '0', left: '0', width: '0', height: '100svh', visibility: 'hidden', pointerEvents: 'none' } });
      document.body.append(this.svhProbe);
    }
    return this.svhProbe.offsetHeight || innerHeight;
  }

  /** True while the board is at least partly on screen (keyboard play acts only then). */
  gameOnScreen() {
    const r = this.board.el.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight;
  }

  layout() {
    const bar = document.querySelector('.sbar');
    const head = document.querySelector('header.site-head');
    const barH = bar && getComputedStyle(bar).display !== 'none' ? bar.offsetHeight : 0;
    const headH = head && getComputedStyle(head).display !== 'none' ? head.offsetHeight : 0;
    const W = document.documentElement.clientWidth;
    const H = this.stableHeight() - barH - headH;
    // One breakpoint for CSS and JS: the media query the stylesheet uses.
    const L = computeLayout(W, H, { wide: matchMedia(WIDE).matches, tools: this.session.settings.undoButton ? 5 : 4 });
    this.L = L;
    applyLayout(this.game, L);
    // Arrange the controls for the mode. Desk: the pad column comes first in the
    // DOM too, so keyboard focus moves left to right as the eye does.
    for (const c of [this.toolsEl, this.padEl, this.side]) c.inert = false;
    if (L.mode === 'phone') {
      if (this.side.isConnected) {
        this.game.append(this.toolsEl, this.padEl);
        this.side.remove();
      }
    } else {
      this.side.replaceChildren(...(L.mode === 'desk' ? [this.padEl, this.toolsEl] : [this.toolsEl, this.padEl]));
      if (L.mode === 'desk') this.game.insertBefore(this.side, this.board.el);
      else this.game.append(this.side);
    }
    document.querySelector('.play').classList.toggle('with-rail', L.rail);
    const rail = document.querySelector('.rail');
    if (rail) {
      rail.hidden = !L.rail;
      rail.style.marginInlineStart = L.rail ? '158px' : ''; // ≥150 px (AdSense), with room for rounding
    }
    this.board.resize(L.side);
    // Desk: dialogs and sheets centre on the board, not the window (the rail sits to one side).
    const sdk = document.querySelector('.sdk');
    if (sdk) {
      const b = this.board.el.getBoundingClientRect();
      const dx = L.mode === 'desk' ? Math.round(b.left + b.width / 2 - document.documentElement.clientWidth / 2) : 0;
      sdk.style.setProperty('--game-dx', `${dx}px`);
    }
    if (this.session.game) this.render();
  }

  // ─── starting games ──────────────────────────────────────────────

  async start() {
    const url = new URL(location.href);
    const param = url.searchParams.get('daily');
    // A Daily save whose day can no longer be played (it locked at midnight) is dropped.
    const dailySave = this.session.savedInfo('daily');
    if (dailySave && !this.playableDay(dailySave.dailyDate)) this.session.clearSave('daily');
    if (param !== null) {
      // A ?daily= link opens that day only when it can be played; otherwise today's.
      const lang = url.searchParams.get('lang');
      history.replaceState(null, '', url.pathname + (lang ? `?lang=${encodeURIComponent(lang)}` : '') + url.hash);
      const key = this.playableDay(param) ? param : this.daily.todayKey;
      await this.startDaily(key, { fromLink: true, confirm: false });
    } else if (this.storage.get(LAST_MODE_KEY) === 'daily' && this.session.savedInfo('daily')) {
      this.session.resume('daily');
      this.afterLoad();
    } else if (this.session.resume('normal')) {
      this.afterLoad();
    } else {
      const last = this.storage.get(LAST_LEVEL_KEY);
      await this.newGame(DIFFICULTIES.includes(last) ? last : 'Easy', { silent: true });
    }
    this.startClock();
    this.watchLifecycle();
    // The app's open-time streak check: a missed day breaks the streak (no repair offer without ads).
    this.streakCheckedOn = this.daily.todayKey;
    setTimeout(() => this.checkStreak(), 700);
  }

  /** Whether a 'yyyy-MM-dd' Daily can be played now (today, or an earned / unlocked day). */
  playableDay(key) {
    const day = typeof key === 'string' ? DailyRules.parseDateKey(key) : null;
    return !!day && this.daily.canPlay(day);
  }

  /** Runs `fn` unless a game is already being started (double taps, racing rows). */
  async once(fn) {
    if (this.busy) return;
    this.busy = true;
    try {
      await fn();
    } finally {
      this.busy = false;
    }
  }

  newGame(difficulty, { silent = false } = {}) {
    return this.once(async () => {
      this.session.persist(); // keep the clock of the game being left
      await closeOverlay();
      const p = await this.puzzles.classic(difficulty);
      this.session.clearSave('normal');
      this.session.start({ puzzle: p.puzzle, solution: p.solution, difficulty, mode: 'normal' });
      this.storage.set(LAST_LEVEL_KEY, difficulty);
      this.storage.set(LAST_MODE_KEY, 'normal');
      track('sudoku_game_start', { mode: 'classic', difficulty });
      this.afterLoad(!silent);
    });
  }

  /** Back to the saved Classic game (from a Daily). */
  continueClassic() {
    return this.once(async () => {
      this.session.persist();
      await closeOverlay();
      if (this.session.resume('normal')) {
        this.storage.set(LAST_MODE_KEY, 'normal');
        this.afterLoad(true);
      } else if (!document.hidden && !overlayOpen()) {
        this.session.resumeClock();
      }
    });
  }

  async startDaily(dateKey, { fromLink = false, restart = false, confirm = true } = {}) {
    // Starting a different day's Daily would discard an unfinished one: ask first (as the app does).
    const saved = this.session.savedInfo('daily');
    if (confirm && !restart && saved && saved.dailyDate && saved.dailyDate !== dateKey) {
      const fmt = new Intl.DateTimeFormat(this.i18n.intl, { weekday: 'long', day: 'numeric', month: 'long' });
      const day = fmt.format(DailyRules.parseDateKey(dateKey));
      const other = fmt.format(DailyRules.parseDateKey(saved.dailyDate));
      dialog({
        title: this.t('dcDiscardTitle'),
        body: this.t('dcDiscardBody', { day, other }),
        sec: { label: this.t('dlgCancel'), onClick: () => this.close(() => this.openCalendar()) },
        prim: { label: this.t('dcStart'), onClick: () => this.startDaily(dateKey, { confirm: false }) },
        dismiss: () => this.close(() => this.openCalendar()),
      });
      return;
    }
    await this.once(async () => {
      this.session.persist();
      await closeOverlay();
      if (!restart && saved && saved.dailyDate === dateKey) {
        this.session.resume('daily');
        this.storage.set(LAST_MODE_KEY, 'daily');
        this.afterLoad(true);
        return;
      }
      const p = await this.puzzles.daily(dateKey);
      if (!p) {
        if (fromLink && !this.session.game) {
          if (this.session.resume('normal')) this.afterLoad();
          else {
            const pz = await this.puzzles.classic('Easy');
            this.session.start({ puzzle: pz.puzzle, solution: pz.solution, difficulty: 'Easy', mode: 'normal' });
            this.afterLoad();
          }
        }
        this.message(this.t('webDailyMissing'), { error: true });
        if (!document.hidden && !overlayOpen()) this.session.resumeClock();
        return;
      }
      this.session.clearSave('daily');
      this.session.start({ puzzle: p.puzzle, solution: p.solution, difficulty: p.level, mode: 'daily', dailyDate: dateKey });
      this.storage.set(LAST_MODE_KEY, 'daily');
      track('sudoku_game_start', { mode: 'daily', difficulty: p.level });
      this.afterLoad(true);
    });
  }

  afterLoad(animate = false) {
    this.clearTimers();
    clearInterval(this.autoTimer);
    this.autoTimer = null;
    this.hintSheet.hide();
    this.lane.hide({ instant: true });
    this.view.popCell = null;
    if (!document.hidden && !overlayOpen()) this.session.resumeClock();
    if (this.session.checkAutoComplete()) this.runAutoComplete();
    this.render();
    // A hint that was open when the page closed comes straight back (it was paid for).
    if (this.session.reopenHintKey) setTimeout(() => this.useHint(), 300);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animate && !reduce) {
      this.board.el.animate([{ opacity: 0.4, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,.9,.3,1)' });
    }
  }

  // ─── input ───────────────────────────────────────────────────────

  onCell(i) {
    this.view.kbSel = null;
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
      const ok = await (this.hintsReady || (this.hintsReady = this.loadHints()));
      if (!ok) {
        this.sound.feedback('warning');
        this.message(this.t('hintNoSmartHints'), { error: true, ms: 3000 });
        return;
      }
      o = this.session.useHint();
    }
    this.handle(o);
  }

  onKey(e) {
    const k = e.key;
    const zKey = k === 'z' || k === 'Z';
    if (e.defaultPrevented || e.altKey || ((e.ctrlKey || e.metaKey) && !zKey)) return;
    const target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (overlayOpen()) return;
    // Keys belong to the game only while focus is in it (or nowhere) and it is on screen:
    // arrow keys still scroll the article, digits typed on a link don't land on the board.
    const ae = document.activeElement;
    if (ae && ae !== document.body && !this.game.contains(ae) && !ae.closest('.sbar, .s-acts')) return;
    if (!this.gameOnScreen()) return;
    const s = this.session;
    if (!s.game) return;
    // The typed digit: the key itself, or (for layouts whose number row types symbols,
    // e.g. AZERTY's &) the physical key — never a NumLock-off numpad arrow.
    const digit = /^[1-9]$/.test(k) ? Number(k) : k.length === 1 && /^(Digit|Numpad)[1-9]$/.test(e.code) ? Number(e.code.slice(-1)) : 0;
    const held = e.repeat && (digit || (!k.startsWith('Arrow') && k !== 'Backspace' && k !== 'Delete'));
    if (held) return; // a held key must never repeat a move (or a mistake)
    if (s.hintActive) {
      // Enter on a focused sheet button is that button's own click.
      if (k === 'Enter' && e.target && e.target.closest && e.target.closest('button')) return;
      // Right to left, Back sits on the right (hintview): the arrows follow the buttons.
      const [fwd, back] = this.i18n.rtl ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
      if (k === fwd || k === 'Enter') {
        e.preventDefault();
        const a = s.activeHint;
        if (a.stepIndex >= a.hint.steps.length - 1) this.handle(s.applyHint());
        else { s.hintNextStep(); this.render(); }
      } else if (k === back) {
        e.preventDefault();
        s.hintPrevStep();
        this.render();
      } else if (k === 'Escape' || k === 'p' || k === 'P') {
        this.openPause();
      }
      return;
    }
    if (digit && e.shiftKey && !/^[1-9]$/.test(k)) {
      // Shift + number: the number lock (hold a key on touch screens).
      e.preventDefault();
      this.handle(s.lockedDigit === digit || s.lockedColour === digit ? s.unlockDigit() : s.canLockDigit(digit) ? s.lockDigit(digit) : null);
    } else if (digit) {
      e.preventDefault();
      this.flashKey(digit);
      this.handle(s.inputDigit(digit));
    } else if (k.startsWith('Arrow')) {
      e.preventDefault();
      const r = rowOf(s.selected);
      const c = colOf(s.selected);
      const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k] || [0, 0];
      // Moving with the keyboard only selects (a locked digit is not entered).
      s.selected = ((r + dr + 9) % 9) * 9 + ((c + dc + 9) % 9);
      this.view.kbSel = s.lockedDigit; // the lock the arrow was pressed under
      this.render();
    } else if ((k === 'Backspace' || k === 'Delete') && e.shiftKey) {
      // Shift + Backspace: clear every note (hold Erase on touch screens).
      e.preventDefault();
      const r = s.beginHoldClear();
      if (r.start === 'run') this.handle(s.completeHoldClear(s.colourMode));
      else if (r.start === 'consumed') this.message(this.t('gFastNotesAreOn'));
    } else if (k === 'Backspace' || k === 'Delete' || k === '0') {
      e.preventDefault();
      this.handle(s.erase());
    } else if (zKey && (e.ctrlKey || e.metaKey) || k === 'u' || k === 'U') {
      // Undo from the keyboard follows the Undo button setting (off by default, as in the app).
      if (!s.settings.undoButton) return;
      e.preventDefault();
      this.handle(s.undo());
    } else if (k === 'n' || k === 'N') {
      this.handle(s.toggleNotes());
    } else if (k === 'c' || k === 'C') {
      this.handle(s.toggleColourMode());
    } else if (k === 'f' || k === 'F') {
      this.handle(s.toggleFastNotes());
    } else if (k === 'h' || k === 'H') {
      this.useHint();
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
        action: { label: this.t('gTapToUndo'), onClick: () => { this.handle(this.session.undoHoldClear(o.cleared === 'colours')); this.lane.hide(); } },
      });
    }
    if (o.hint) track('sudoku_hint', { technique: o.hint.hint.technique.name });
    if (o.applied || o.revealed != null) {
      this.view.popCell = o.fills?.length ? o.fills[o.fills.length - 1] : o.revealed ?? null;
    }
    this.render();
    if (o.gate) this.openGate(o.gate);
    if (o.gameOver) this.later(() => this.openGameOver(), 450);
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
      const pop = s.settings.pointsPopups && s.settings.displayScore && p.result.scoreDelta > 0;
      if (pop) this.lane.pop(signed(p.result.scoreDelta, this.i18n.intl));
      if (s.settings.completionEffects) this.board.sweep(p.result.completedRows, p.result.completedCols, p.result.completedBlocks);
      // The bonus pill opens out of the score once the "+120" beside it has been seen;
      // on the winning move it shows at once (the win stops the lines still to come, as in the app).
      if (s.settings.bonusMessages && p.result.breakdown) this.queueScoreMessages(p.result.breakdown, pop && !g.isWon ? BONUS_AFTER_POP_MS : 0);
      this.status.score.classList.remove('bump');
      void this.status.score.offsetWidth;
      this.status.score.classList.add('bump');
      if (g.isWon) this.board.winSweep();
    } else if (p.result.status === 'wrong') {
      this.view.shakeCell = p.cell;
    }
  }

  queueScoreMessages(b, delay = 0) {
    const t = this.t;
    const lines = [];
    const lang = this.i18n.intl;
    const times = (x) => `×${x.toFixed(1)}`; // the app's GameStrings.multiplier: a point in every language
    if (b.speedMultiplier >= 2.5) lines.push([t('gLightningSpeed'), times(b.speedMultiplier)]);
    else if (b.speedMultiplier >= 2.0) lines.push([t('gQuickMove'), times(b.speedMultiplier)]);
    if (b.hintBonus > 0) lines.push([t('gSmartHintBonus'), signed(b.hintBonus, lang)]);
    if (b.comebackBonus > 0) lines.push([t('gComeback'), signed(b.comebackBonus, lang)]);
    if (b.streakBonus > 0) lines.push([t('gStreakMessage', { count: b.streakAfter }), signed(b.streakBonus, lang)]);
    this.lane.bonuses(lines, { delay, step: SCORE_STEP_MS, hold: BONUS_MS });
  }

  message(text, opts = {}) {
    this.lane.message(text, opts);
  }

  runAutoComplete() {
    clearInterval(this.autoTimer);
    this.autoTimer = setInterval(() => {
      if (overlayOpen() || document.hidden) return; // wait behind Pause, as the clock does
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
    this.status.score.textContent = num(g.score, this.i18n.intl);
    this.status.time.textContent = clock(s.elapsed);
    this.status.mist.textContent = `${g.mistakes}/${g.allowedMistakes}`;
    this.fitLevel(set);
    this.status.scoreWrap.setAttribute('aria-label', `${t('hiScore')} ${num(g.score, this.i18n.intl)}`);
    this.status.mistWrap.setAttribute('aria-label', `${t('dlgMistakes')} ${g.mistakes}/${g.allowedMistakes}`);
    this.status.mistWrap.classList.toggle('hit', g.mistakes > 0);
    this.status.el.classList.toggle('no-score', !set.displayScore);
    this.status.el.classList.toggle('no-time', !set.displayTimer);

    // board view model
    const sel = s.selected;
    const selVal = g.valueAt(sel) || 0;
    const locked = s.lockedDigit;
    // A locked number owns the highlight (app, owner 2026-09-28): only its copies light up;
    // the last selection and its row / column / block shading stay off until the lock ends.
    // Arrow keys bring the selection back for that lock, so a keyboard player sees where they are.
    if (this.view.kbSel !== locked) this.view.kbSel = null; // a new lock (or none) starts hidden again
    const showSel = locked === null || this.view.kbSel === locked;
    // No same-number emphasis while a hint is open (it would compete with the hint's drawing).
    const emphasis = s.hintActive ? null : locked || (g.isCorrectAt(sel) || g.board.isGiven(sel) ? selVal : 0) || null;
    const wash = new Set();
    const same = new Set();
    if (!s.hintActive) {
      for (let i = 0; i < 81; i++) {
        if (showSel && ((set.highlightRowsCols && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel))) || (set.highlightBlocks && blockOf(i) === blockOf(sel)))) wash.add(i);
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
      cells, selected: sel, showSel, emphasis, wash, same, theme: this.root.dataset.theme, hint,
      popCell: this.view.popCell, shakeCell: this.view.shakeCell,
    });

    // tools
    const tl = this.tools;
    this.toolsEl.classList.toggle('five', !!set.undoButton);
    if (tl.undo.el.hidden !== !set.undoButton) {
      tl.undo.el.hidden = !set.undoButton;
      this.layout(); // 4 or 5 tools change the column sizes
      return;
    }
    this.setBadge(tl.undo, set.undoButton ? String(g.freeUndosRemaining) : '', false);
    this.setBadge(tl.fast, s.fastNotesUnlocked ? (g.fastNotesOn ? 'ON' : 'OFF') : 'lock', g.fastNotesOn);
    tl.fast.el.classList.toggle('on', g.fastNotesOn);
    const colour = s.colourMode;
    tl.notes.img.src = IMG(colour ? TOOL_ART.colour : TOOL_ART.notes);
    tl.notes.cap.textContent = t(colour ? 'gColor' : 'gNotes');
    this.setBadge(tl.notes, colour ? '' : g.notesMode ? 'ON' : 'OFF', g.notesMode);
    tl.notes.el.classList.toggle('on', g.notesMode || colour);
    tl.hint.cap.textContent = t(set.smartHints ? 'gSmartHint' : 'gHint');
    this.fitCaptions();
    this.setBadge(tl.hint, s.hintsLeft > 0 ? String(s.hintsLeft) : 'lock', s.hintsLeft > 0);
    // Screen readers: the visible caption plus its state.
    const lockWord = t('dcLocked');
    tl.erase.el.setAttribute('aria-label', t('gErase'));
    tl.undo.el.setAttribute('aria-label', `${t('gUndo')}, ${g.freeUndosRemaining}`);
    tl.fast.el.setAttribute('aria-label', s.fastNotesUnlocked ? t('gFastNotes') : `${t('gFastNotes')}, ${lockWord}`);
    tl.fast.el.setAttribute('aria-pressed', String(!!g.fastNotesOn));
    tl.notes.el.setAttribute('aria-label', t(colour ? 'gColor' : 'gNotes'));
    tl.notes.el.setAttribute('aria-pressed', String(!!(g.notesMode || colour)));
    tl.hint.el.setAttribute('aria-label', `${t(set.smartHints ? 'gSmartHint' : 'gHint')}, ${s.hintsLeft > 0 ? s.hintsLeft : lockWord}`);

    // pad
    for (let d = 1; d <= 9; d++) {
      const k = this.keys[d - 1];
      const left = g.remainingForDigit(d);
      const down = k.el.classList.contains('down') ? ' down' : ''; // keep a press flash across renders
      if (colour) {
        k.el.className = `key colour${s.lockedColour === d ? ' locked' : ''}${down}`;
        k.el.style.setProperty('--swatch', CELL_COLOURS[d - 1]);
        k.kc.textContent = '';
        k.el.setAttribute('aria-label', `${t('gColor')} ${d}`);
      } else {
        k.el.className = `key${left <= 0 ? ' done' : ''}${locked === d ? ' locked' : ''}${g.notesMode ? ' notes' : ''}${down}`;
        k.kc.textContent = left > 0 ? String(left) : '';
        k.el.setAttribute('aria-label', t('webKeyLabel', { digit: d, count: Math.max(0, left) }));
      }
      k.el.setAttribute('aria-pressed', String(locked === d || (colour && s.lockedColour === d)));
      k.el.tabIndex = !colour && left <= 0 ? -1 : 0;
    }

    // hint sheet over the controls
    const controls = this.L.mode === 'phone' ? [this.toolsEl, this.padEl] : [this.side];
    for (const c of [this.toolsEl, this.padEl, this.side]) c.inert = false;
    if (s.activeHint) {
      const base = this.game.getBoundingClientRect();
      const rects = controls.map((c) => c.getBoundingClientRect());
      const boardRect = this.board.el.getBoundingClientRect();
      let top;
      let bottom;
      let left;
      let width;
      if (this.L.mode === 'phone') {
        // Exactly over the tools and pad (never lower: the ad space must stay ≥150 px away).
        top = boardRect.bottom - base.top + 8;
        bottom = Math.max(...rects.map((r) => r.bottom)) - base.top + 12; // past the keys' corners
        const screenL = -base.left + 4;
        const screenR = document.documentElement.clientWidth - base.left - 4;
        left = Math.max(screenL, Math.min(boardRect.left, ...rects.map((r) => r.left)) - base.left - 6);
        const right = Math.min(screenR, Math.max(boardRect.right, ...rects.map((r) => r.right)) - base.left + 6);
        width = right - left;
      } else {
        top = Math.min(...rects.map((r) => r.top)) - base.top - 8;
        bottom = Math.max(...rects.map((r) => r.bottom)) - base.top + 8;
        const colL = Math.min(...rects.map((r) => r.left)) - base.left;
        const colR = Math.max(...rects.map((r) => r.right)) - base.left;
        const boardL = boardRect.left - base.left;
        const boardR = boardRect.right - base.left;
        const winL = -base.left + 8;
        const winR = document.documentElement.clientWidth - base.left - 8;
        // The column sits before the board on desk and after it in landscape; a right-to-left page swaps the sides.
        const colAfter = colL >= boardR - 1;
        if (this.L.mode === 'desk') {
          // A little wider than the pad column, into the gap between it and the board; never past
          // the window or onto the board (five tools make the column wider than its track).
          const lo = colAfter ? boardR + 12 : winL;
          const hi = colAfter ? winR : boardL - 12;
          width = Math.min(320, colR - colL + 48, hi - lo);
          left = Math.min(Math.max((colL + colR) / 2 - width / 2, lo), hi - width);
        } else if (colAfter) {
          left = Math.max(colL - 8, boardR + 8);
          width = Math.min(Math.max(colR + 8, left + 220), winR) - left;
        } else {
          const right = Math.min(colR + 8, boardL - 8);
          left = Math.max(winL, Math.min(colL - 8, right - 220));
          width = right - left;
        }
        if (bottom - top < 260) {
          const extra = 260 - (bottom - top);
          top -= extra / 2;
          bottom += extra / 2;
        }
        if (this.L.mode === 'land') {
          // The status row runs over the column too: the sheet starts no higher than the board and ends
          // just past its foot, inside the window; on the shortest windows its text scrolls.
          const boardTop = boardRect.top - base.top;
          if (top < boardTop) {
            bottom += boardTop - top;
            top = boardTop;
          }
          const foot = Math.min(boardRect.bottom - base.top + 8, document.documentElement.clientHeight - base.top - 8);
          bottom = Math.min(bottom, Math.max(foot, top + 180));
        }
      }
      this.hintSheet.show(this.game, { left, top, width, height: bottom - top }, s.activeHint);
      for (const c of controls) c.inert = true;
    } else {
      this.hintSheet.hide();
    }
  }

  /**
   * The level name shrinks to fit its chip rather than being cut, as the
   * app's level label scales down (status_row.dart, FittedBox). The chip
   * is rebuilt on every render, so the size found is kept and re-applied
   * until the name, the row's width, the chip kind, or the score's or
   * time's length changes.
   */
  fitLevel(set) {
    const b = this.status.level.querySelector('b');
    const row = this.status.el.clientWidth;
    if (!b || !row || !this.status.level.offsetParent) return;
    const key = [b.textContent, row, this.session.mode, this.status.score.textContent.length, this.status.time.textContent.length,
      set.displayScore, set.displayTimer].join('|');
    if (this.levelFit?.key === key) {
      if (this.levelFit.fs) b.style.fontSize = `${this.levelFit.fs}px`;
      return;
    }
    b.style.fontSize = ''; // the clock's refit reuses a chip that may already be shrunk
    const base = parseFloat(getComputedStyle(b).fontSize);
    let fs = base;
    while (b.scrollWidth > b.clientWidth + 0.5 && fs > LEVEL_MIN_FS) {
      fs -= 0.5;
      b.style.fontSize = `${fs}px`;
    }
    this.levelFit = { key, fs: fs < base ? fs : 0 };
  }

  /**
   * A long tool caption shrinks until it fits its two lines, as the app
   * scales one down (tool_bar.dart); a word too long even at the smallest
   * size breaks anywhere. Measured again only when its text, the tool's
   * width or the window's width (the base size is 3.1vw) changes.
   */
  fitCaptions() {
    const vw = document.documentElement.clientWidth;
    for (const { el, cap } of Object.values(this.tools)) {
      const w = el.clientWidth;
      if (!w || !cap.offsetParent) {
        delete cap.dataset.fit; // hidden (no Undo button): measure once it shows
        continue;
      }
      const key = `${cap.textContent}|${w}|${vw}|${this.L?.mode}`;
      if (cap.dataset.fit === key) continue;
      cap.dataset.fit = key;
      cap.style.fontSize = '';
      cap.classList.remove('brk');
      const fits = () => cap.scrollWidth <= cap.clientWidth + 0.5 && cap.scrollHeight <= cap.clientHeight + 0.5;
      const base = parseFloat(getComputedStyle(cap).fontSize);
      const shrink = () => {
        let fs = base;
        cap.style.fontSize = '';
        while (!fits() && fs > CAPTION_MIN_FS) {
          fs -= 0.5;
          cap.style.fontSize = `${fs}px`;
        }
      };
      shrink();
      if (!fits()) {
        cap.classList.add('brk');
        shrink();
      }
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

  /**
   * Opens an overlay with the clock stopped. The clock only ever ticks while
   * no overlay is open (see startClock), so an overlay that replaces another,
   * or a game started from a sheet, can never leave it frozen.
   */
  pauseFor(fn) {
    this.session.pauseClock();
    fn(() => {
      if (!this.session.won && !this.session.gameOver) this.session.resumeClock();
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
          art: 'hint.webp', artW: 72, title: t(s.settings.smartHints ? 'gSmartHint' : 'gHint'),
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

  async openGameOver() {
    if (overlayOpen()) await closeOverlay(); // e.g. Pause opened in the last moment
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
    this.lane.stopBonuses(); // bonus lines stop at the win, as in the app
    this.sound.play('win');
    this.sound.feedback('success');
    track('sudoku_win', { mode: summary.mode, difficulty: summary.difficulty, mistakes: summary.mistakes });
    // The app shows the mistake penalty line for the Daily; Classic settles it in the score.
    const showPenalty = summary.penalty > 0 && summary.mode === 'daily';
    const delay = showPenalty ? 1700 : 900;
    if (showPenalty) {
      this.later(() => this.message(`${summary.mistakes} ${t('dlgMistakes')}  \u2066\u2212${num(summary.penalty, this.i18n.intl)}\u2069`, { error: true, ms: 1500 }), 650);
    }
    this.later(() => this.render(), delay - 100);
    this.later(async () => {
      if (overlayOpen()) await closeOverlay();
      this.openWin(summary);
    }, delay);
  }

  openWin(summary) {
    const t = this.t;
    const lang = this.i18n.intl;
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
    const award = summary.dailyAward;
    if (daily && award && award.monthCompleted && award.monthKey) {
      // A whole month of cups: the month's trophy.
      const md = DailyRules.parseDateKey(`${award.monthKey}-01`);
      const monthName = md ? new Intl.DateTimeFormat(lang, { month: 'long' }).format(md) : award.monthKey;
      mid.push(h('div.well.trophy', {}, h('img', { src: IMG('cup.webp'), alt: '', width: 40, height: 40 }), h('b', {}, t('dcMonthTrophy', { month: monthName }))));
      this.daily.markMonthCelebrated(award.monthKey);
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
        label: h('span', { style: { display: 'grid', gap: '3px', textAlign: 'start' } }, t('dcCoachTitle'), h('small', {}, `${t('webDailyToday')} · ${todayLevel}`)),
        right: h('img', { src: IMG('dailyCup.webp'), alt: '', width: 34, height: 34 }),
        onClick: () => this.close(() => this.openCalendar()),
      }));
      const saved = s.mode !== 'normal' ? s.savedInfo('normal') : null;
      if (saved) {
        rows.push(this.lrow({
          label: h('span', { style: { display: 'grid', gap: '3px', textAlign: 'start' } }, t('dlgContinueGame'), h('small', {}, `${t(LEVEL_KEYS[saved.difficulty])} · ${clock(saved.elapsed)}`)),
          right: h('span', { html: glyph('play', { size: 22 }) }),
          onClick: () => this.continueClassic(),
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
    // Tips 12 and 19 talk about watching ads; there are none on the web.
    const tips = Array.from({ length: 33 }, (_, i) => `dlgPauseTips${i + 1}`).filter((k) => k !== 'dlgPauseTips19' && k !== 'dlgPauseTips12');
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
      const themes = [['auto', 'webThemeAuto'], ['light', 'webThemeLight'], ['dark', 'webThemeDark'], ['soft', 'webThemeSoft']];
      const seg = h('div.seg3', { role: 'group', 'aria-label': t('webThemeTitle'), style: { gridTemplateColumns: 'repeat(4, 1fr)' } },
        ...themes.map(([k, label]) => {
          const b = h('button', { type: 'button', 'aria-pressed': String((this.prefs.theme || 'auto') === k) }, t(label));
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

  openCalendar() {
    const t = this.t;
    const lang = this.i18n.intl;
    const dc = this.daily;
    const today = dc.today;
    let shown = new Date(today.getFullYear(), today.getMonth(), 1);
    let selected = today;
    this.pauseFor((resume) => {
      const head = h('b');
      const grid = h('div.cal-grid');
      const action = h('div');
      const meta = h('div.cal-meta');
      const fmtMonth = new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' });
      const fmtDay = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' });
      const wd = new Intl.DateTimeFormat(lang, { weekday: 'narrow' });
      const launch = dc.launchDate;
      const prev = button('gbtn', '', () => { shown = new Date(shown.getFullYear(), shown.getMonth() - 1, 1); draw(); }, { html: glyph('left'), 'aria-label': t('webPrevMonth') });
      const next = button('gbtn', '', () => { shown = new Date(shown.getFullYear(), shown.getMonth() + 1, 1); draw(); }, { html: glyph('right'), 'aria-label': t('webNextMonth') });
      const stateWord = { [DayState.earned]: t('eEarned'), [DayState.locked]: t('dcLocked'), [DayState.today]: t('eToday') };
      const draw = () => {
        head.textContent = fmtMonth.format(shown);
        prev.disabled = shown.getFullYear() < launch.getFullYear() || (shown.getFullYear() === launch.getFullYear() && shown.getMonth() <= launch.getMonth());
        next.disabled = shown.getFullYear() > today.getFullYear() || (shown.getFullYear() === today.getFullYear() && shown.getMonth() >= today.getMonth());
        grid.replaceChildren();
        for (let i = 0; i < 7; i++) grid.append(h('span.wd', { 'aria-hidden': 'true' }, wd.format(new Date(2024, 0, 1 + i)))); // 2024-01-01 is a Monday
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
          const label = stateWord[state] ? `${fmtDay.format(day)}, ${stateWord[state]}` : fmtDay.format(day);
          const b = h(`button.cal-day${cls ? `.${cls}` : ''}${isSel ? '.sel' : ''}`, { type: 'button', 'aria-label': label, 'aria-pressed': String(isSel) },
            h('span', {}, String(d)),
            state === DayState.earned ? h('img', { src: IMG('dailyCup.webp'), alt: '' }) : null,
            state === DayState.locked ? h('i.lk', { html: LOCK, 'aria-hidden': 'true' }) : null);
          if (state === DayState.beforeLaunch || state === DayState.future) b.disabled = true;
          b.addEventListener('click', () => {
            selected = day;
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
      draw();
      sheet({
        eye: t('dcTitle'),
        children: [h('div.cal-head', {}, prev, head, next), grid, meta, action, button('btxt', t('dlgCancel'), () => this.close(resume))],
        dismiss: () => this.close(resume),
      });
    });
  }

  checkStreak() {
    const t = this.t;
    // Read the gap first: the check clears the last-completed date on a break (as the app does).
    const missed = this.streak.missedDays;
    let r = this.streak.checkAndUseStreakShield();
    if (r === StreakShieldResult.repairable) {
      // The repair needs a rewarded ad; without ads the streak simply breaks.
      this.streak.declineStreakRepair();
      r = StreakShieldResult.streakBroken;
    }
    if (r === StreakShieldResult.shieldUsed) {
      const cur = this.streak.currentStreak;
      this.pauseFor((resume) => dialog({
        art: 'shield.webp', artW: 72, title: t('ssShieldUsedTitle'),
        body: t('ssShieldUsedMessage', { currentStreak: cur, daysToRecharge: Math.max(0, CompletionStreak.streakShieldDaysRequired - cur) }),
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
      if (document.hidden || overlayOpen() || !s.running) return;
      s.tick();
      const text = clock(s.elapsed);
      const grew = text.length !== this.status.time.textContent.length; // 59:59 → 1:00:00
      this.status.time.textContent = text;
      if (grew) this.fitLevel(s.settings);
    }, 1000);
  }

  watchLifecycle() {
    const s = this.session;
    // Never save over a newer game from another tab.
    const save = () => {
      if (!this.stale && !this.saveChanged()) s.persist();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        s.pauseClock();
        save();
      } else {
        if (this.stale || this.saveChanged()) this.resync();
        if (!overlayOpen()) s.resumeClock();
        // A tab left open overnight: run the day's streak check.
        if (this.streakCheckedOn !== this.daily.todayKey) {
          this.streakCheckedOn = this.daily.todayKey;
          this.checkStreak();
        }
      }
    });
    addEventListener('pagehide', save);
    // Back / Forward from the page cache: storage events may arrive late, so compare the save itself.
    addEventListener('pageshow', (e) => {
      if (e.persisted && (this.stale || this.saveChanged())) this.resync();
    });
    // Another tab saved over this game's slot: reload it when this tab returns.
    addEventListener('storage', (e) => {
      if (e.key === `asapps.sudoku.save.${s.mode}`) this.stale = true;
    });
  }

  /** Whether the stored save of this game differs from what this tab last wrote. */
  saveChanged() {
    const key = `asapps.sudoku.save.${this.session.mode}`;
    if (!(key in this.written)) return false;
    let now = null;
    try { now = localStorage.getItem(key); } catch { return false; }
    return now !== this.written[key];
  }

  resync() {
    this.stale = false;
    const mode = this.session.mode;
    if (this.session.resume(mode)) {
      this.afterLoad();
      this.message(this.t('webOtherTab'));
    } else if (mode === 'daily' ? this.session.resume('normal') : false) {
      this.afterLoad();
    } else {
      // The other tab finished this game: start the next one rather than replay (and
      // re-save) the stale board.
      this.session.game = null;
      this.newGame(this.session.difficulty || 'Easy', { silent: true });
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
  // The storage this tab uses, remembering the raw save it last wrote (to spot newer saves from other tabs).
  const base = browserStorage();
  const written = {};
  const storage = {
    get: (k) => base.get(k),
    set(k, v) {
      base.set(k, v);
      if (k.startsWith('asapps.sudoku.save.')) {
        try { written[k] = localStorage.getItem(k); } catch { /* ignore */ }
      }
    },
    remove(k) {
      base.remove(k);
      if (k.startsWith('asapps.sudoku.save.')) written[k] = null;
    },
  };
  const prefs = loadPrefs(storage);
  applyTheme(document.body, resolveTheme(prefs.theme));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (!prefs.theme) {
      applyTheme(document.body, resolveTheme(null));
      window.__sudoku?.render();
    }
  });
  // The browser's languages pick the locale, as the phone's do in the app; ?lang=de forces one (testing).
  const forced = new URLSearchParams(location.search).get('lang');
  const i18n = await loadStrings(resolveLocale(forced ? [forced] : navigator.languages?.length ? navigator.languages : [navigator.language]));
  document.documentElement.lang = i18n.lang;
  document.documentElement.dir = i18n.rtl ? 'rtl' : 'ltr';
  const app = new App({ storage, prefs, i18n });
  app.written = written;
  window.__sudoku = app;
  await app.start();
  document.body.classList.add('ready');
}

boot().catch((e) => {
  console.error(e);
  const stage = document.getElementById('stage');
  if (stage) stage.dataset.error = 'The game could not load. Please reload the page.';
});
