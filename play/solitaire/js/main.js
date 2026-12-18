/**
 * Web Solitaire: start-up and the wiring between the page, the screens (kit),
 * the table, the effects and the game controller (js/app/game.js).
 *
 * Routing (decided without asking, see js/app/router.js): a plain visit opens
 * Home; ?game=… opens that game; a Home tile opens its table; a Daily
 * medallion starts today's challenge; the toolbar's Home returns to Home; the
 * game chip opens the switch sheet (board pick 2B).
 */

import { initI18n, resolveLocale, t } from './ui/i18n.js';
import {
  createGameChrome, openPlayMenu, createGameChip, openSwitchSheet, confirmDialog, openDialog,
  createHome, openSettings, openStatistics, openHowToPlay, openVictory, shareOrCopy, formatTime, layerOpen, loadFaces,
} from './ui/kit/index.js';
import { createTable } from './ui/table/index.js';
import * as fx from './ui/fx/index.js';
import { sound } from './ui/sound.js';
import { music } from './ui/music.js';
import { Store } from './app/store.js';
import { Settings, animationDurationScale } from './app/settings.js';
import { DailyBook } from './app/daily.js';
import { Bank } from './app/bank.js';
import { initialRoute, reflectRoute } from './app/router.js';
import { GameController } from './app/game.js';
import { createAdapter as klondike } from './app/adapters/klondike.js';
import { createAdapter as spider } from './app/adapters/spider.js';
import { createAdapter as freecell } from './app/adapters/freecell.js';

const DATA = new URL('../data/', import.meta.url).href;
const GAMES = ['klondike', 'spider', 'freecell'];
const DESK = matchMedia('(min-width: 1200px) and (min-height: 521px)');
/** The app asks before abandoning a deal the player has invested in. */
const ABANDON_CONFIRM_MOVES = 15;

async function boot() {
  // The browser's languages pick the locale, as the phone's do in the app; ?lang=de forces one (testing).
  const forced = new URLSearchParams(location.search).get('lang');
  await initI18n(forced ? resolveLocale([forced]) : undefined);
  // the language's faces before anything is fitted to a width (titles, tiles, toolbar captions)
  await loadFaces();
  const stage = document.getElementById('stage');
  if (!stage) return;
  const store = new Store();
  const settings = new Settings(store);
  const daily = new DailyBook(store);
  const bank = new Bank(DATA, store);
  const feedback = (kind) => sound.play(kind === 'select' ? 'selection' : 'tap');

  // ── look and sound settings, before the first tap ──────────────────────
  const applyLook = () => {
    for (const el of document.querySelectorAll('.sol')) el.dataset.table = settings.get('table');
  };
  const applyAudio = () => {
    sound.setEnabled(settings.get('soundEffectsEnabled'));
    sound.setVolume(settings.get('soundEffectsVolume'));
    music.setVolume(settings.get('musicVolume'));
    music.setEnabled(settings.get('musicEnabled'));
  };
  applyLook();
  applyAudio();

  // ── the table and the chrome ───────────────────────────────────────────
  let game = null; // the controller, once built
  const table = createTable(stage, {
    onTap: (ref, index) => game?.tap(ref, index),
    onStock: () => game?.stock(),
    onDragStart: (ref, index) => !!game?.canDrag(ref, index),
    canDrop: (fromRef, index, toRef, opts) => !!game?.canDrop(fromRef, index, toRef, opts),
    onDrop: (fromRef, index, toRef) => !!game?.drop(fromRef, index, toRef),
    onFeel: (event, info) => game?.feel(event, info),
  });
  table.setOptions({ leftHanded: settings.get('leftHandedMode'), speed: animationDurationScale(settings.get('animationSpeed')) });

  let chipHandlers = {};
  let autoTap = null;
  let victoryPanel = null;
  const chrome = createGameChrome(stage, {
    hud: { left: [], right: [], time: '0:00', mode: null },
    toolbar: { canHint: false, canUndo: false, canRedo: false, hidden: true, leftHanded: settings.get('leftHandedMode') },
  }, {
    onHome: () => goHome(),
    onHint: () => game?.hint(),
    onUndo: () => game?.undo(),
    onRedo: () => game?.redo(),
    onMenu: (disc) => openMenu(disc),
    onInsets: (ins) => table.setInsets(ins),
    onStop: () => chipHandlers.pause?.(),
    onResume: () => chipHandlers.pause?.(),
    onRestart: () => chipHandlers.restart?.(),
    onWatchAgain: () => chipHandlers.watchAgain?.(),
    onLetsPlay: () => chipHandlers.play?.(),
    onAutoComplete: () => autoTap?.(),
    onSkipAutoComplete: () => game?.skipAuto(),
    onFeedback: feedback,
  });
  table.setInsets(chrome.insets());

  // ── screen state ───────────────────────────────────────────────────────
  let screen = 'home';
  let current = { game: 'klondike', mode: 'normal' };
  let home = null;
  let chip = null;
  let lastHud = null;

  const hasSave = (g, mode) => typeof store.get(`save.${g}.${mode}`, null) === 'string';
  const dailyInfo = () => Object.fromEntries(GAMES.map((g) => [g, {
    status: daily.status(g, hasSave(g, 'daily')),
    streak: daily.streak(g),
  }]));

  const toHud = (h) => {
    const items = h.items || [];
    const pick = (side) => items.filter((it, i) => (it.side ? it.side === side : (side === 'left' ? i === 0 : i > 0)))
      .map((it) => ({ label: t(it.labelKey), value: String(it.value), ...(it.warn ? { warn: true } : {}) }));
    const mode = h.modeLine === 'daily' ? 'daily' : null;
    return {
      left: pick('left'), right: pick('right'),
      time: h.timeText ?? h.time ?? formatTime(h.seconds || 0),
      mode,
      ...(mode === 'daily' ? { streak: daily.streak(current.game) } : {}),
    };
  };

  const ui = {
    hud(h) {
      const next = toHud(h);
      const key = JSON.stringify([next.left, next.right, next.mode, next.streak]);
      if (key === lastHud) chrome.hud.setTime(next.time);
      else { lastHud = key; chrome.update({ hud: next }); }
    },
    toolbar(s) {
      chrome.update({ toolbar: {
        canHint: s.canHint, canUndo: s.canUndo, canRedo: s.canRedo,
        hidden: screen !== 'game' || s.won || !!game?.auto, leftHanded: settings.get('leftHandedMode'),
      } });
    },
    toast(key, args = [], tone = 'neutral') {
      const text = t(key, ...(Array.isArray(args) ? args : [args]));
      chrome.floaters.toast(text, { tone: tone === 'warn' ? 'warning' : 'neutral' });
    },
    chips(state, handlers) {
      chipHandlers = handlers || {};
      const mode = state === 'running' ? 'playing' : state === 'paused' ? 'paused' : state === 'handback' ? 'done' : null;
      chrome.floaters.setReplay(mode ? { mode } : null);
    },
    autoControl(state, fn) {
      autoTap = fn || null;
      chrome.floaters.setAutoComplete(state === 'pill' ? 'available' : state === 'skip' ? 'running' : null);
      chrome.update({ toolbar: { hidden: screen !== 'game' || state === 'skip' || !!game?.a?.isWon } });
    },
    screenChanged(g, mode) {
      current = { game: g, mode };
      lastHud = null;
      chip?.update({ game: g });
      if (screen === 'game') reflectRoute({ screen: 'game', game: g, mode });
    },
    victory(res) {
      chrome.update({ toolbar: { hidden: true } });
      showVictory(res);
    },
    wonBoard() { chrome.update({ toolbar: { hidden: true } }); },
    closeVictory() {
      const v = victoryPanel;
      victoryPanel = null;
      v?.close();
    },
    /** Nothing could be dealt (no connection): a retry, or Home. */
    async failedToLoad(retry) {
      const d = openDialog(stage, {
        crest: 'refresh', title: t('webLoadFailedTitle'), body: t('webLoadFailed'),
        actions: [{ label: t('webTryAgain'), value: true }, { label: t('home'), kind: 'text', value: false }],
      }, { onFeedback: feedback });
      if (await d.closed) retry();
      else goHome();
    },
  };

  game = new GameController({
    stage, table, adapters: { klondike, spider, freecell }, bank, daily, store, settings,
    sound, fx, dataBase: DATA, ui,
  });

  // ── chip (site bar on phones, header on desktop) ──────────────────────
  const chipSlot = () => document.getElementById(DESK.matches ? 'chip-slot-desk' : 'chip-slot');
  const mountChip = () => {
    chip?.destroy();
    chip = null;
    for (const id of ['chip-slot', 'chip-slot-desk']) document.getElementById(id)?.replaceChildren();
    if (screen !== 'game') return;
    const slot = chipSlot();
    if (!slot) return;
    chip = createGameChip(slot, { game: current.game, expanded: false }, {
      // nothing opens under a panel that is already up (Victory, the sheet, a dialog)
      onOpen: (el) => { if (!layerOpen() && !game.celebrating) { showStage(); openSheet(el); } },
      onFeedback: feedback,
    });
  };
  DESK.addEventListener?.('change', mountChip);

  /** "Get the app" in the slim bar: a long translation shrinks to fit its pill (not under 10 px) rather than end in "…". */
  const getApp = document.querySelector('.sbar .getp');
  let getAppFrame = 0;
  const fitGetApp = () => {
    getAppFrame = 0;
    if (!getApp?.offsetWidth) return;
    getApp.style.fontSize = '';
    const cs = getComputedStyle(getApp);
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const need = getApp.scrollWidth - pad;
    const room = getApp.clientWidth - pad;
    if (room > 0 && need > room + 0.5) getApp.style.fontSize = `${Math.max(10, (parseFloat(cs.fontSize) * room) / need * 0.98).toFixed(2)}px`;
  };
  // a frame later, so the size the fit changes is never observed inside the observer's own callback
  // and when the chip comes, goes or changes (a pill already shrunk to its text would not resize by itself)
  if (getApp) {
    const ro = new ResizeObserver(() => { getAppFrame ||= requestAnimationFrame(fitGetApp); });
    ro.observe(getApp);
    const slot = document.getElementById('chip-slot');
    if (slot) ro.observe(slot);
    document.fonts?.ready.then(() => { getAppFrame ||= requestAnimationFrame(fitGetApp); });
  }

  /** The bar is sticky: when the page is scrolled into the article, bring the game back first. */
  const showStage = () => {
    if (stage.getBoundingClientRect().top < -4) window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // ── screens ────────────────────────────────────────────────────────────
  const setScreen = (s) => {
    screen = s;
    stage.dataset.screen = s;
    if (s === 'home') {
      chrome.update({ toolbar: { hidden: true } });
      if (!home) {
        home = createHome(stage, { date: new Date(), dailies: homeDailies() }, {
          onGame: (g) => openGame(g, 'normal'),
          onDaily: (g) => openGame(g, 'daily'),
          onFeedback: feedback,
        });
      } else {
        home.update({ date: new Date(), dailies: homeDailies() });
      }
    } else if (home) {
      home.destroy();
      home = null;
    }
    mountChip();
  };
  const homeDailies = () => Object.fromEntries(GAMES.map((g) => [g, { done: daily.status(g, false) === 'won' }]));

  /** Keyboard focus follows the screen (else it falls to <body> and Tab lands in the article). */
  const focusStage = () => {
    if (!stage.hasAttribute('tabindex')) stage.setAttribute('tabindex', '-1');
    if (document.activeElement === document.body || !stage.contains(document.activeElement)) stage.focus({ preventScroll: true });
  };

  async function openGame(g, mode) {
    setScreen('game');
    reflectRoute({ screen: 'game', game: g, mode });
    chrome.update({ toolbar: { hidden: false } });
    focusStage();
    await game.open(g, mode);
  }

  function goHome() {
    game.leave();
    setScreen('home');
    reflectRoute({ screen: 'home' });
    focusStage();
  }

  /** The app's confirmAbandonIfInvested: asks before throwing away a deal with 15+ moves. */
  async function confirmAbandon(label, g = current.game, mode = current.mode) {
    if (game.savedMoves(g, mode) < ABANDON_CONFIRM_MOVES) return true;
    return confirmDialog(stage, {
      crest: 'refresh', title: t('abandonConfirmTitle'), message: t('abandonConfirmBody'),
      confirmLabel: label, cancelLabel: t('cancel'),
    }, { onFeedback: feedback });
  }

  function openSheet(opener) {
    chip?.update({ expanded: true });
    openSwitchSheet(stage, {
      game: current.game,
      options: {
        drawMode: settings.get('drawMode'),
        klondikeScoringMode: settings.get('klondikeScoringMode'),
        spiderDifficulty: settings.get('spiderDifficulty'),
      },
      daily: daily.isAvailable() ? dailyInfo() : {},
      opener,
    }, {
      onNewGame: async (g, options) => {
        if (options) settings.set(options);
        if (!(await confirmAbandon(t('newGame'), g, 'normal'))) return;
        setScreen('game');
        await game.newGame(g, 'normal');
      },
      onDaily: async (g) => { await openGame(g, 'daily'); },
      onOptions: (patch) => settings.set(patch),
      onClose: () => chip?.update({ expanded: false }),
      onFeedback: feedback,
    });
  }

  function openMenu(disc) {
    const a = game.a;
    if (!a) return;
    const isDaily = a.mode === 'daily';
    const items = [];
    if (!isDaily) {
      items.push({ icon: 'plus', label: t('newGame'), quiet: true, onSelect: async () => {
        if (await confirmAbandon(t('newGame'), current.game, 'normal')) game.newGame(current.game, 'normal');
      } });
    }
    const restartLabel = isDaily ? t('restartChallenge') : t('restart');
    items.push({ icon: 'refresh', label: restartLabel, quiet: true, enabled: game.canRestart, onSelect: async () => {
      if (await confirmAbandon(restartLabel, current.game, a.mode)) game.restart();
    } });
    if (game.showMeHowOffered) {
      items.push({ icon: 'school', label: t('showMeHowToWin'), onSelect: async () => {
        const d = openDialog(stage, {
          crest: 'school', title: t('showMeHowToWin'), body: t('solutionReplayBody'),
          actions: [{ label: t('showMeHowSolveButton'), value: true }, { label: t('cancel'), kind: 'text', value: false }],
        }, { onFeedback: feedback });
        if (await d.closed) game.showMeHow();
      } });
    }
    items.push({ icon: 'help', label: t('howToPlay'), onSelect: () => openHowToPlay(stage, { game: current.game, cardImage: table.cardImage }, { onFeedback: feedback }) });
    openPlayMenu(stage, { anchor: disc, items }, { onFeedback: feedback });
  }

  function statsData() {
    return Object.fromEntries(GAMES.map((g) => {
      const r = daily.rec(g);
      const rate = r.totalAttempts ? Math.round((r.totalCompleted / Math.max(1, r.totalAttempts)) * 100) : 0;
      return [g, { stats: game.stats(g), daily: { currentStreak: r.streak, bestStreak: r.best, totalCompleted: r.totalCompleted, completionRate: Math.min(100, rate) } }];
    }));
  }

  function openStats() {
    const s = openStatistics(stage, { game: current.game, games: statsData() }, {
      onReset: (g) => { game.resetStats(g); s.update({ game: g, games: statsData() }); },
      onFeedback: feedback,
    });
  }

  function openSettingsScreen() {
    const vals = () => ({ ...settings.v });
    const scr = openSettings(stage, vals(), {
      onChange: (patch) => { settings.set(patch); scr.update(vals()); },
      onVolumePreview: () => sound.play('tap'),
      onOpenStatistics: () => openStats(),
      onOpenHowToPlay: () => openHowToPlay(stage, { game: current.game, cardImage: table.cardImage }, { onFeedback: feedback }),
      onFeedback: feedback,
    });
  }
  for (const id of ['btn-settings', 'btn-settings-desk']) {
    document.getElementById(id)?.addEventListener('click', () => {
      if (layerOpen() || game.celebrating) return; // never open Settings under an open panel, or under the win about to show
      feedback('tap');
      showStage();
      openSettingsScreen();
    });
  }

  settings.onChange((changed) => {
    if (changed.includes('table')) applyLook();
    if (changed.some((k) => /sound|music/i.test(k))) applyAudio();
    if (changed.includes('leftHandedMode')) chrome.update({ toolbar: { leftHanded: settings.get('leftHandedMode') } });
    game.applySettings(changed);
  });

  /** The app's HUD time (m:ss, h:mm:ss past an hour). */
  const clock = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  };

  /** The app's share message (buildShareText per game scene). */
  function shareText(res) {
    const modeLabel = res.mode === 'daily' ? t('dailyChallenge') : t('classic');
    const time = t('shareTime', { time: res.timeText ?? clock(res.timeSeconds) });
    const st = game.stats(res.game);
    const stores = `${t('shareDownloadSolitaire')}\niOS: https://apps.apple.com/app/id6764765081\nAndroid: https://play.google.com/store/apps/details?id=com.ASAppsGamesAU.solitaire`;
    if (res.game === 'spider') {
      const suits = game.a?.options?.suits ?? 1;
      const suitLabel = t(suits === 4 ? 'fourSuits' : suits === 2 ? 'twoSuits' : 'oneSuit');
      return `${t('shareSpiderVictory', { mode: modeLabel, suitLabel })}\n${t('shareCompletedInMoves', { moves: res.moves })}\n${time}\n${t('scoreValue', { score: res.score })}\n${t('shareSequences', { completed: 8 })}\n\n${stores}\n\n${t('shareHashtagsSpider')}`;
    }
    if (res.game === 'freecell') {
      return `${t('shareFreeCellVictory', { mode: modeLabel })}\n${t('shareCompletedInMoves', { moves: res.moves })}\n${time}\n${t('score')}: ${res.score}\n${t('shareWinStreak', { streak: st.currentWinStreak })}\n\n${stores}\n\n${t('shareHashtagsFreeCell')}`;
    }
    return `${t('shareSolitaireVictory', { mode: modeLabel })}\n${t('shareCompletedInMoves', { moves: res.moves })}\n${time}\n${t('scoreValue', { score: res.scoreText ?? res.score })}\n${t('shareWinStreak', { streak: st.currentWinStreak })}\n\n${stores}\n\n${t('shareHashtagsSolitaire')}`;
  }

  function showVictory(res) {
    const isDaily = res.mode === 'daily';
    // a daily won after midnight: the app offers the new day's challenge
    const newDay = isDaily && res.dateSeed != null && String(res.dateSeed) !== daily.today() && daily.isAvailable();
    const v = victoryPanel = openVictory(stage, {
      stars: res.stars, newBestTime: !!res.newBestTime, newBestScore: !!res.newBestScore,
      stats: [
        { icon: 'hand', value: String(res.moves), count: res.moves, label: t('hudMoves') },
        { icon: 'timer', value: res.timeText ?? clock(res.timeSeconds), label: t('time') },
        { icon: 'star', value: String(res.scoreText ?? res.score), ...(/^-?\d+$/.test(String(res.scoreText ?? res.score)) ? { count: Number(res.scoreText ?? res.score) } : {}), label: t('score') },
      ],
      streak: isDaily ? res.streak : 0,
      primary: isDaily ? (newDay ? { label: t('todaysChallenge') } : null) : { label: t('newGame') },
      share: true, install: true, qr: 'auto',
    }, {
      onPrimary: () => (isDaily ? openGame(res.game, 'daily') : game.newGame(res.game, 'normal')),
      onHome: () => goHome(),
      onShare: () => shareOrCopy({ title: document.title, text: shareText(res), url: location.origin + location.pathname + `?game=${res.game}` }),
      onFeedback: feedback,
    });
    v.closed.then(() => {
      if (victoryPanel === v) victoryPanel = null;
      game.victoryClosed();
    });
  }

  // desktop keyboard: undo / redo / hint (no overlay open, not typing)
  addEventListener('keydown', (e) => {
    if (screen !== 'game' || e.defaultPrevented || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (layerOpen()) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); game.undo(); }
    else if (mod && ((k === 'z' && e.shiftKey) || k === 'y')) { e.preventDefault(); game.redo(); }
    else if (!mod && !e.shiftKey && k === 'h') {
      // a single-key shortcut only while the game has the focus and is on screen (WCAG 2.1.4)
      const r = stage.getBoundingClientRect();
      const inGame = stage.contains(document.activeElement) || document.activeElement === document.body;
      if (inGame && r.bottom > innerHeight / 2 && r.top < innerHeight / 2) { e.preventDefault(); game.hint(); }
    }
  });

  // headless self-test hook (only with ?selftest in the address)
  if (/[?&]selftest\b/.test(location.search)) {
    window.__sol = { game, table, settings, store, daily, chrome, goHome, openGame, openMenu, openSheet, openSettingsScreen, openStats,
      ui, stage, t, kit: { openDialog, confirmDialog, openHowToPlay: () => openHowToPlay(stage, { game: current.game, cardImage: table.cardImage }, { onFeedback: feedback }) } };
  }

  // ── start ──────────────────────────────────────────────────────────────
  const route = initialRoute(location.search);
  window.__solBooted = true;
  if (route.screen === 'game') await openGame(route.game, route.mode === 'daily' && daily.isAvailable() ? 'daily' : 'normal');
  else setScreen('home');

  // back/forward cache: a page restored on a later day shows today's dailies
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    if (screen === 'home') home?.update({ date: new Date(), dailies: homeDailies() });
  });

  // prefetch the most likely next deals so New Game never waits
  bank.prefetch('k1');
}

boot().catch((e) => {
  console.error('Solitaire failed to start', e);
  const stage = document.getElementById('stage');
  if (stage) {
    let msg = "The game couldn't load. Check your connection and reload the page.";
    try { const m = t('webLoadFailed'); if (m && m !== 'webLoadFailed') msg = m; } catch { /* strings not loaded */ }
    stage.dataset.error = msg;
  }
});
