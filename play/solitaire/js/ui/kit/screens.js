/**
 * The app's quiet screens, drawn over the stage: Settings (settings_screen.dart and the game
 * settings that mean something on the web), Statistics (statistics_screen.dart) and How to
 * Play (how_to_play_screen.dart's shared rules page). Each sits on the "quiet" damask room
 * under the screen header (round back button, eyebrow, gold-foil title), arrives with the
 * app's fade + 2 % rise (250 ms in, 200 out), and its groups ripple in (300 ms, 70 ms apart).
 */
import { h, icon, pressable, feedback, t, ART, metrics, reduced, formatTime, num, dec, pct, fitSize, suit, SUIT_OF, isRedSuit } from './core.js';
import { foil, roundButton, panel, sectionHeader, iconBox, lever, segmented, slider, gameTabs, gameName, row, group, tick, emblem } from './controls.js';
import { openLayer } from './layer.js';
import { confirmDialog, fadeEdges } from './dialog.js';

/* ----------------------------------------------------------------- shell -- */

/**
 * A full-stage screen with the header; returns its scrolling column to fill.
 * @returns {{ el, col: HTMLElement, body: HTMLElement, header: HTMLElement, close(v?): Promise, closed: Promise, m }}
 */
export function openScreen(parent, { title, eyebrow, eyebrowIcon, trailing, maxWidth = 560, above } = {}, cb = {}) {
  const pr = parent.getBoundingClientRect();
  const m = metrics(pr.width, pr.height);
  const titleId = `kv-scr-${Math.random().toString(36).slice(2, 8)}`;
  let layer;
  // the screen fades and sinks out (200 ms) before it is removed
  const closeScreen = (v) => layer.close(v, { beforeOut: () => new Promise((r) => setTimeout(r, reduced(parent) ? 120 : 200)) });
  const back = roundButton({ icon: 'back', ariaLabel: t('webBack'), size: m.w < 360 ? 44 : 50, cb, onTap: () => closeScreen(null) });
  const word = foil(title, { size: 40, tag: 'h2', id: titleId });
  word.style.margin = '0';
  const head = h('div.kv-shead', {}, back,
    h('div.kv-shead-texts', {}, eyebrow ? h('div.kv-shead-eyebrow', {}, eyebrowIcon || null, h('span.kv-eyebrow', { text: eyebrow })) : null, word),
    trailing || null);
  const col = h('div.kv-scol', { style: { '--kv-scol': `${maxWidth}px` } });
  const body = h('div.kv-sbody', {}, col);
  const screen = h('div.kv-screen', {}, h('div.kv-quietbg', { style: { '--kv-tile': `url("${ART('tile.webp')}")` } }), head, above || null, body);
  layer = openLayer(parent, { kind: 'screen', scrim: false, focusEl: screen, labelledby: titleId, outMs: 200, onDismiss: () => closeScreen(null) });
  layer.el.append(screen);
  fadeEdges(body);
  // the title keeps its size unless the row is too narrow (FittedBox scaleDown)
  const fitHead = () => {
    const room = head.querySelector('.kv-shead-texts').clientWidth;
    word.style.fontSize = `${fitSize(title, trailing ? 32 : 40, room)}px`;
  };
  requestAnimationFrame(fitHead);
  document.fonts?.ready.then(() => layer.el.isConnected && fitHead());
  return { el: layer.el, col, body, header: head, m, close: closeScreen, closed: layer.closed.then((v) => { cb.onClose?.(); return v; }) };
}

/** Puts the groups in, rippling (StaggeredEntrance 300 / 70 / 14). */
function ripple(col, parts) {
  parts.forEach((p, i) => {
    p.classList.add('kv-stagger');
    p.style.setProperty('--kv-d', `${Math.min(i, 8) * 70}ms`);
    p.style.setProperty('--kv-rise-y', '14px');
  });
  col.replaceChildren(...parts);
  setTimeout(() => parts.forEach((p) => p.classList.remove('kv-stagger')), 300 + 8 * 70 + 80);
}

const section = (title, ...kids) => h('section', {}, title ? sectionHeader(title) : null, ...kids);

/* -------------------------------------------------------------- settings -- */

/**
 * Settings.
 * @param {HTMLElement} parent the stage
 * @param {object} values js/app/settings.js names: soundEffectsEnabled, soundEffectsVolume,
 *   musicEnabled, musicVolume, autoCompleteEnabled, autoHintEnabled, leftHandedMode,
 *   animationSpeed (0 Slow · 1 Normal · 2 Fast), table ('classic' | 'midnight')
 * @param {object} cb
 * @param {(patch: object) => void} cb.onChange one or more values changed (save, apply)
 * @param {(v: number) => void} [cb.onVolumePreview] the sound slider moved (play a tap at it)
 * @param {() => void} [cb.onOpenStatistics] adds a Statistics row
 * @param {() => void} [cb.onOpenHowToPlay] adds a How to Play row
 * @param {() => void} [cb.onClose]
 * @returns {{ el, update(values), close(), closed }}
 */
export function openSettings(parent, values, cb = {}) {
  const v = { ...values };
  const scr = openScreen(parent, { title: t('settingsTitle'), eyebrow: t('homeWordmark') }, cb);
  const set = (patch) => { Object.assign(v, patch); cb.onChange?.(patch); };
  const controls = {};

  const toggle = (key, ic, titleKey, subKey) => {
    const sw = lever({ value: !!v[key], label: t(titleKey), cb, onChange: (on) => { set({ [key]: on }); vol[key]?.open(on); } });
    controls[key] = sw;
    const r = row({ ic, title: t(titleKey), sub: t(subKey), trailing: sw.el });
    // the label and the icon are what most people aim at: the whole row flips it
    r.classList.add('kv-row-tap');
    r.addEventListener('click', (e) => { if (!sw.el.contains(e.target)) sw.el.click(); });
    return r;
  };
  const vol = {};
  const withVolume = (rowEl, key, volKey, label, preview) => {
    const val = h('span.kv-vol-val', { text: pct(Math.round((v[volKey] ?? 0.5) * 100)), 'aria-hidden': 'true' });
    const sl = slider({ value: v[volKey] ?? 0.5, label,
      onInput: (x) => { val.textContent = pct(Math.round(x * 100)); if (preview) cb.onVolumePreview?.(x); },
      onChange: (x) => set({ [volKey]: x }) });
    controls[volKey] = { set: (x) => { sl.set(x); val.textContent = pct(Math.round(x * 100)); } };
    const wrap = h(`div.kv-volwrap${v[key] ? '.kv-open' : ''}`, {}, h('div', {}, h('div.kv-vol', {}, sl.el, val)));
    // a closed slider is out of reach (inert) as well as out of sight
    vol[key] = { open: (on) => { wrap.classList.toggle('kv-open', on); wrap.inert = !on; } };
    vol[key].open(!!v[key]);
    return h('div', {}, rowEl, wrap);
  };

  const audio = section(t('settingsSectionAudioFeedback'), group([
    withVolume(toggle('soundEffectsEnabled', 'volume', 'settingsSoundEffects', 'settingsSoundEffectsSubtitle'), 'soundEffectsEnabled', 'soundEffectsVolume', t('settingsSoundEffects'), true),
    withVolume(toggle('musicEnabled', 'music', 'settingsBackgroundMusic', 'settingsBackgroundMusicSubtitle'), 'musicEnabled', 'musicVolume', t('settingsBackgroundMusic'), false),
  ]));

  // Animation speed: beside the title when it fits whole, else under the row
  const speed = segmented({ label: t('settingsAnimationSpeed'), value: v.animationSpeed ?? 1, cb,
    options: [{ value: 0, label: t('animationSpeedSlow') }, { value: 1, label: t('animationSpeedNormal') }, { value: 2, label: t('animationSpeedFast') }],
    onChange: (x) => set({ animationSpeed: x }) });
  controls.animationSpeed = speed;
  const speedRow = h('div.kv-row-wrap');
  const placeSpeed = () => {
    const inline = scr.col.clientWidth >= 470;
    speed.el.style.width = inline ? '240px' : '';
    speedRow.replaceChildren(inline ? row({ ic: 'speed', title: t('settingsAnimationSpeed'), trailing: speed.el })
      : h('div', {}, row({ ic: 'speed', title: t('settingsAnimationSpeed') }), h('div.kv-row-below', {}, speed.el)));
  };
  const gameplay = section(t('gameSettingsGameplay'), group([
    toggle('autoCompleteEnabled', 'sparkle', 'gameSettingsAutoComplete', 'gameSettingsAutoCompleteSubtitle'),
    toggle('autoHintEnabled', 'bulb', 'gameSettingsAutoHint', 'gameSettingsAutoHintSubtitle'),
    toggle('leftHandedMode', 'swap', 'settingsLeftHanded', 'settingsLeftHandedSubtitle'),
    speedRow,
  ]));

  // the table: the two free looks as picker tiles (VelvetPickerTile)
  const themes = h('div.kv-themes', { role: 'radiogroup', 'aria-label': t('settingsBackground') });
  const THEMES = [['classic', '#244234', 'webTableClassicGreen'], ['midnight', '#202D46', 'webTableMidnight']];
  const themeName = (id) => t((THEMES.find((x) => x[0] === id) || THEMES[0])[2]);
  const bgRow = row({ ic: 'palette', title: t('settingsBackground'), sub: themeName(v.table || 'classic') });
  // the two tiles are built once and updated in place, so the one just chosen keeps the focus
  // (a rebuilt button would drop it to <body>); arrow keys move between them (a radio group)
  const themeBtns = THEMES.map(([id, th, key]) => {
    const b = h('button.kv-btn.kv-theme', { type: 'button', role: 'radio',
      style: { '--kv-sw': th, '--kv-sw5': `color-mix(in oklab, ${th} 24%, black)`, '--kv-tile': `url("${ART('tile.webp')}")` } },
    h('span.kv-theme-art'), h('span', { text: t(key) }));
    b._kv = id;
    const pick = (focus) => {
      if ((v.table || 'classic') === id) return;
      feedback(cb, 'select');
      set({ table: id });
      bgRow.querySelector('.kv-row-sub').textContent = themeName(id);
      paintThemes();
      if (focus) b.focus();
    };
    pressable(b, { onTap: () => pick(document.activeElement === b || themes.contains(document.activeElement)) });
    b.addEventListener('keydown', (e) => {
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const rtl = getComputedStyle(themes).direction === 'rtl' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight');
      const i = THEMES.findIndex((x) => x[0] === id);
      const n = themeBtns[(i + (rtl ? -dir : dir) + THEMES.length) % THEMES.length];
      n.click();
      n.focus();
    });
    return b;
  });
  const paintThemes = () => {
    for (const b of themeBtns) {
      const on = (v.table || 'classic') === b._kv;
      b.classList.toggle('kv-on', on);
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
      const tk = b.querySelector('.kv-tick');
      if (on && !tk) b.append(tick(24));
      if (!on && tk) tk.remove();
    }
  };
  themes.replaceChildren(...themeBtns);
  paintThemes();
  const display = section(t('settingsSectionDisplay'), group([h('div', {}, bgRow, themes)]));

  const parts = [audio, gameplay, display];
  const links = [];
  if (cb.onOpenStatistics) links.push(row({ ic: 'trophy', title: t('statisticsTitle'), chevron: true, cb, onTap: () => cb.onOpenStatistics() }));
  if (cb.onOpenHowToPlay) links.push(row({ ic: 'help', title: t('howToPlay'), chevron: true, cb, onTap: () => cb.onOpenHowToPlay() }));
  if (links.length) parts.push(section(null, group(links)));
  ripple(scr.col, parts);
  requestAnimationFrame(placeSpeed);
  const ro = new ResizeObserver(() => placeSpeed());
  ro.observe(scr.col);

  return {
    el: scr.el,
    /** New values from outside (another tab, a reset): switches and choices follow. */
    update(nv = {}) {
      Object.assign(v, nv);
      for (const k of ['soundEffectsEnabled', 'musicEnabled', 'autoCompleteEnabled', 'autoHintEnabled', 'leftHandedMode']) if (k in nv) { controls[k].set(!!nv[k]); vol[k]?.open(!!nv[k]); }
      for (const k of ['soundEffectsVolume', 'musicVolume']) if (k in nv) controls[k].set(nv[k]);
      if ('animationSpeed' in nv) speed.set(nv.animationSpeed);
      if ('table' in nv) { paintThemes(); bgRow.querySelector('.kv-row-sub').textContent = themeName(nv.table); }
    },
    close: () => scr.close(null),
    closed: scr.closed.then((x) => { ro.disconnect(); return x; }),
  };
}

/* ------------------------------------------------------------ statistics -- */

/**
 * Numbers side by side: icon, value, label (_StatStrip). The summary has bigger numbers and
 * gold caps; when a column cannot hold its words or number, four halve to 2 × 2, and at last
 * each becomes a row.
 */
function strip(items, { summary = false } = {}) {
  const el = h(`div.kv-strip${summary ? '.kv-summary' : ''}`);
  const cells = items.map((s) => h('div.kv-scell', { role: 'group', 'aria-label': `${s.label.replace(/\n/g, ' ')}: ${s.value}` },
    icon(s.icon, { size: summary ? 22 : 20, stroke: 1.7, cls: s.flame ? 'kv-flame' : '' }),
    h('b', { text: s.value, 'aria-hidden': 'true' }), h('small', { text: s.label, 'aria-hidden': 'true' })));
  el.append(...cells);
  const fit = () => {
    el.classList.remove('kv-wrap2', 'kv-col1');
    const over = () => cells.some((c) => c.scrollWidth > c.clientWidth + 1 || [...c.children].some((k) => k.scrollWidth > c.clientWidth + 1));
    if (!over()) return;
    if (cells.length === 4) {
      el.classList.add('kv-wrap2');
      if (!over()) return;
    }
    el.classList.add('kv-col1');
  };
  requestAnimationFrame(fit);
  new ResizeObserver(fit).observe(el);
  return el;
}

/** A compact stat row (_StatRow): 32 pt icon box, the label, the value in gold. */
const statRow = (ic, label, value, placeholder = false) => h('div.kv-srow', { role: 'group', 'aria-label': `${label}: ${value}` },
  iconBox(ic, 32), h('span.kv-row-title', { text: label, 'aria-hidden': 'true' }), h(`span.kv-srow-val${placeholder ? '.kv-ph' : ''}`, { text: value, 'aria-hidden': 'true' }));

/** The last 20 games: gold for a win, a shorter ruby bar for a loss, a stub for a slot to come. */
function recentBars(results, grow, firstDelay) {
  const slice = results.slice(-20);
  const n = slice.length;
  const bars = h(`div.kv-bars${grow ? '.kv-grow' : ''}`, { 'aria-hidden': 'true' });
  for (let i = 0; i < 20; i++) {
    const r = slice[i];
    const cls = i >= n ? '' : r ? '.kv-win' : '.kv-loss';
    const delay = (n <= 1 ? 0 : (i / (n - 1)) * 300) + firstDelay;
    bars.append(h(`i.kv-bar${cls}`, { style: { '--kv-d': `${Math.round(delay)}ms` } }));
  }
  return bars;
}

/**
 * Statistics: the games as tabs, then the app's numbers for the chosen one.
 * @param {HTMLElement} parent the stage
 * @param {object} data
 * @param {'klondike'|'freecell'|'spider'} data.game the tab shown first
 * @param {Record<string, {stats: object, daily?: object}>} data.games per game:
 *   stats: { totalGamesPlayed, gamesWon, currentWinStreak, longestWinStreak, bestTimeSeconds,
 *   bestScore, totalPlayTimeSeconds, totalMoves, recentResults: boolean[] (oldest first) }
 *   daily: { currentStreak, bestStreak, totalCompleted, completionRate (0–100) }
 * @param {object} cb
 * @param {(game: string) => (void|Promise)} [cb.onReset] after the player confirmed (call update)
 * @param {(game: string, button: HTMLElement) => void} [cb.onExport] adds the share button
 * @param {() => void} [cb.onClose]
 * @returns {{ el, update(data), close(), closed }}
 */
export function openStatistics(parent, data, cb = {}) {
  const games = ['klondike', 'freecell', 'spider'].filter((g) => data.games?.[g]);
  let cur = { ...data };
  let game = cur.game && games.includes(cur.game) ? cur.game : games[0];
  const TAB_KEY = { klondike: 'statisticsTabKlondike', freecell: 'statisticsTabFreeCell', spider: 'statisticsTabSpider' };
  let exportBtn = null;
  if (cb.onExport) exportBtn = roundButton({ icon: 'share', ariaLabel: t('statisticsExport'), size: parent.clientWidth < 360 ? 44 : 50, cb, onTap: () => cb.onExport(game, exportBtn) });
  const tabs = gameTabs({ games, value: game, cb, label: t('statisticsTitle'), names: Object.fromEntries(games.map((g) => [g, t(TAB_KEY[g])])), onChange: (g) => { game = g; render(true); } });
  const scr = openScreen(parent, { title: t('statisticsTitle'), eyebrow: t('homeWordmark'), trailing: exportBtn, above: h('div.kv-stabs', {}, tabs.el) }, cb);
  let firstRender = true;

  const render = (fromTab) => {
    const g = cur.games[game] || {};
    const s = { totalGamesPlayed: 0, gamesWon: 0, currentWinStreak: 0, longestWinStreak: 0, bestTimeSeconds: 0, bestScore: 0, totalPlayTimeSeconds: 0, totalMoves: 0, recentResults: [], ...g.stats };
    const played = s.totalGamesPlayed;
    const lost = Math.max(0, played - s.gamesWon);
    const rate = played ? (s.gamesWon / played) * 100 : 0;
    const results = s.recentResults || [];
    const slice = results.slice(-20);
    const wins = slice.filter(Boolean).length;
    const summary = panel('kv-sumpanel', strip([
      { icon: 'deck', value: num(played), label: t('statGames') },
      { icon: 'trophy', value: num(s.gamesWon), label: t('statWins') },
      { icon: 'trend', value: pct(rate, 0), label: t('statWinRate') },
    ], { summary: true }));
    summary.style.padding = '16px 6px 14px';
    const still = reduced(parent);
    const recent = panel('', recentBars(results, !still, firstRender ? 300 : 0),
      slice.length ? h('p.kv-bars-note', { text: t('statisticsRecentSummary', { count: slice.length, winRate: num(slice.length ? Math.round((wins / slice.length) * 100) : 0) }) }) : null);
    recent.style.padding = '16px 14px 12px';
    const grp = (rows) => { const el = group(rows); el.style.setProperty('--kv-indent', '58px'); return el; };
    const parts = [
      summary,
      section(t('statisticsSectionRecentPerformance'), recent),
      section(t('statisticsSectionGames'), grp([
        statRow('deck', t('statisticsTotalGamesPlayed'), num(played)),
        statRow('trophy', t('statisticsGamesWon'), num(s.gamesWon)),
        statRow('close', t('statisticsGamesLost'), num(lost)),
        statRow('pct2', t('statisticsWinPercentage'), pct(rate, 1)),
      ])),
      section(t('statisticsSectionStreaks'), grp([
        statRow('flame', t('statisticsCurrentWinStreak'), num(s.currentWinStreak)),
        statRow('medal', t('statisticsLongestWinStreak'), num(s.longestWinStreak)),
      ])),
      section(t('statisticsSectionBestRecords'), grp([
        statRow('timer', t('statisticsBestTime'), formatTime(s.bestTimeSeconds), !s.bestTimeSeconds),
        statRow('star', t('statisticsBestScore'), s.bestScore > 0 ? num(s.bestScore) : t('statisticsBestScorePlaceholder'), !(s.bestScore > 0)),
      ])),
      section(t('statisticsSectionTotals'), grp([
        statRow('clock', t('statisticsTotalPlayTime'), formatTime(s.totalPlayTimeSeconds)),
        statRow('hand', t('statisticsTotalMoves'), num(s.totalMoves)),
        statRow('timer', t('statisticsAverageTime'), formatTime(played ? Math.round(s.totalPlayTimeSeconds / played) : 0)),
        statRow('moves', t('statisticsAverageMoves'), dec(played ? s.totalMoves / played : 0, 1)),
      ])),
    ];
    if (g.daily) {
      const d = { currentStreak: 0, bestStreak: 0, totalCompleted: 0, completionRate: 0, ...g.daily };
      const dp = panel('', strip([
        { icon: 'flame', value: num(d.currentStreak), label: t('statCurrentStreak'), flame: true },
        { icon: 'trophy', value: num(d.bestStreak), label: t('statBestStreak') },
        { icon: 'check', value: num(d.totalCompleted), label: t('statTotalWins') },
        { icon: 'pct2', value: pct(d.completionRate, 0), label: t('statWinRateMultiline') },
      ]));
      dp.style.padding = '14px 4px 12px';
      parts.push(section(t('dailyChallengeHeader'), dp));
    }
    if (cb.onReset) {
      const reset = h('button.kv-btn.kv-reset', { type: 'button' }, icon('refresh', { size: 18, stroke: 1.9 }), h('span', { text: t('statisticsResetButton') }));
      pressable(reset, { onTap: async () => {
        feedback(cb);
        const sure = await confirmDialog(parent, { crest: 'refresh', title: t('statisticsResetTitle'), message: t('statisticsResetMessage'), confirmLabel: t('statisticsResetConfirm'), cancelLabel: t('cancel') }, cb);
        if (sure) await cb.onReset(game);
      } });
      parts.push(reset);
    }
    if (fromTab) {
      // a tab switch rebuilds in place: no ripple under the finger, the bars grow again
      scr.col.replaceChildren(...parts);
      scr.body.scrollTop = 0;
    } else ripple(scr.col, parts);
    firstRender = false;
  };
  render(false);

  return {
    el: scr.el,
    update(d = {}) { cur = { ...cur, ...d, games: { ...cur.games, ...(d.games || {}) } }; render(true); },
    close: () => scr.close(null),
    closed: scr.closed,
  };
}

/* ----------------------------------------------------------- how to play -- */

const C = (suitIdx, rank) => suitIdx * 13 + rank; // card id: suit*13+rank (0 ♥ 1 ♦ 2 ♣ 3 ♠; 0 = ace)

const RULES = {
  klondike: {
    objective: 'howToPlayObjectiveContent',
    sections: [
      { icon: 'grid2', title: 'howToPlayLayoutTitle', text: 'howToPlayLayoutContent' },
      { icon: 'layers2', title: 'howToPlayBuildingTableauTitle', text: 'howToPlayBuildingTableauContent', diagram: { fans: [[C(3, 7), C(0, 6)]] } },
      { icon: 'home', title: 'howToPlayBuildingFoundationsTitle', text: 'howToPlayBuildingFoundationsContent', diagram: { fans: [[C(0, 0), C(0, 1), C(0, 2)]], ratio: 0.22 } },
      { icon: 'refresh', title: 'howToPlayUsingStockTitle', text: 'howToPlayUsingStockContent' },
      { icon: 'star', title: 'howToPlayScoringTitle', text: 'howToPlayScoringContent' },
      { icon: 'bulb', title: 'howToPlayTipsTitle', text: 'howToPlayTipsContent' },
    ],
  },
  freecell: {
    objective: 'freecellObjectiveContent',
    sections: [
      { icon: 'grid2', title: 'howToPlayLayoutTitle', text: 'freecellLayoutContent' },
      { icon: 'cell', title: 'freecellFreeCellsTitle', text: 'freecellFreeCellsContent', diagram: { cells: C(0, 11), across: 4, gaps: 30 } },
      { icon: 'layers2', title: 'tutorialMovingCardsTitle', text: 'freecellMovingCardsContent', diagram: { fans: [[C(3, 8), C(0, 7), C(2, 6)]] } },
      { icon: 'swapv', title: 'freecellSupermoveTitle', text: 'freecellSupermoveContent' },
      { icon: 'bulb', title: 'howToPlayTipsTitle', text: 'freecellTipsContent' },
    ],
  },
  spider: {
    objective: 'spiderObjectiveContent',
    sections: [
      { icon: 'grid2', title: 'howToPlayLayoutTitle', text: 'spiderLayoutContent' },
      { icon: 'layers2', title: 'tutorialMovingCardsTitle', text: 'spiderMovingCardsContent', diagram: { fans: [[C(3, 8), C(3, 7), C(3, 6)], [C(0, 8), C(3, 7), C(0, 6)]], seals: [true, false], across: 2, gaps: 54 } },
      { icon: 'ok', title: 'spiderCompletingSuitsTitle', text: 'spiderCompletingSuitsContent' },
      { icon: 'addcard', title: 'spiderDealingFromStockTitle', text: 'spiderDealingFromStockContent' },
      { icon: 'tune', title: 'spiderDifficultyTitle', text: 'spiderDifficultyContent' },
      { icon: 'bulb', title: 'howToPlayTipsTitle', text: 'spiderTipsContent' },
    ],
  },
};

/** A line of rule text, with ♠ ♥ ♦ ♣ drawn as glyphs (red suits light ruby; _SuitLine). */
function richLine(text) {
  const frag = document.createDocumentFragment();
  let run = '';
  for (const ch of text) {
    const kind = SUIT_OF[ch.replace('︎', '').replace('️', '')];
    if (!kind) { if (ch !== '︎' && ch !== '️') run += ch; continue; }
    if (run) { frag.append(run); run = ''; }
    const g = suit(kind, { size: 13, cls: isRedSuit(kind) ? 'kv-red-suit' : '' });
    g.setAttribute('role', 'img');
    g.setAttribute('aria-label', ch);
    frag.append(g);
  }
  if (run) frag.append(run);
  return frag;
}

/** The rule's text, as the app sets it: "• " lines are gold diamond bullets, a line ending in ":" a quieter lead-in. */
function ruleBody(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('•')) { out.push(h('p.kv-bullet', {}, h('span', {}, richLine(line.slice(1).trim())))); continue; }
    const lead = line.endsWith(':') || line.endsWith('：');
    out.push(h(`p${lead ? '.kv-lead' : ''}`, {}, richLine(line)));
  }
  return out;
}

/** A rule drawn with real cards on a strip of the velvet table (VelvetRulesDiagram). */
function diagram(spec, cardImage, tablet, observer) {
  const across = spec.across || 1;
  const box = h('div.kv-diagram.kv-wait', { 'aria-hidden': 'true', style: { '--kv-tile': `url("${ART('tile.webp')}")` } });
  const base = tablet ? 60 : 50;
  const build = () => {
    const room = box.clientWidth - 24;
    const cw = Math.max(24, Math.min(base, (room - (spec.gaps || 0)) / across));
    const ch = cw * 1.5;
    const card = (id, cls = '') => h(`img.kv-dg-card${cls}`, { src: cardImage(id), alt: '', width: Math.round(cw), height: Math.round(ch), draggable: 'false', style: { width: `${cw}px`, height: `${ch}px` } });
    const fan = (ids) => {
      const off = Math.round(ch * (spec.ratio || 0.38));
      const f = h('div.kv-fan', { style: { width: `${cw}px`, height: `${ch + off * (ids.length - 1)}px` } });
      ids.forEach((id, i) => {
        const img = card(id);
        img.style.top = `${off * i}px`;
        img.style.setProperty('--kv-back', `${-off * i}px`);
        img.style.animationDelay = `${150 + Math.max(0, i - 1) * 120}ms`;
        f.append(img);
      });
      return f;
    };
    let content;
    if (spec.cells != null) {
      content = h('div.kv-dg-row', {}, card(spec.cells, '.kv-static'), ...[0, 1, 2].map(() => h('span.kv-well', { style: { width: `${cw}px`, height: `${ch}px` } })));
    } else if (spec.seals) {
      content = h('div.kv-dg-row', { style: { '--kv-dg-gap': '54px' } }, ...spec.fans.map((ids, i) => {
        const seal = h(`span.kv-seal${spec.seals[i] ? '.kv-yes' : '.kv-no'}`, { style: { animationDelay: `${350 + i * 140}ms` } }, icon(spec.seals[i] ? 'check' : 'close', { size: 14, stroke: 3 }));
        return h('div.kv-sealed', {}, fan(ids), seal);
      }));
    } else content = h('div.kv-dg-row', {}, ...spec.fans.map(fan));
    box.replaceChildren(content);
  };
  requestAnimationFrame(build);
  observer.observe(box);
  return box;
}

/**
 * How to Play for one game: the objective with the game's emblem, then one panel per rule.
 * @param {HTMLElement} parent the stage
 * @param {{game: 'klondike'|'freecell'|'spider', cardImage?: (id: number) => string}} data
 *   cardImage: a card face's URL by id (suit*13+rank), the table's (table.cardImage); without
 *   it the rules are shown without their card pictures
 * @param {{onClose?: Function, onFeedback?: Function}} [cb]
 * @returns {{ el, close(), closed }}
 */
export function openHowToPlay(parent, data, cb = {}) {
  const g = RULES[data.game] ? data.game : 'klondike';
  const rules = RULES[g];
  const scr = openScreen(parent, { title: t('howToPlay'), eyebrow: gameName(g), eyebrowIcon: emblem(g, 20), maxWidth: 600 }, cb);
  const still = reduced(parent);
  let first = true;
  // a picture's one moment plays when it first comes into view (450 ms after opening)
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting || e.intersectionRatio < 0.6) continue;
      io.unobserve(e.target);
      const go = () => { e.target.classList.remove('kv-wait'); e.target.classList.add('kv-play'); };
      if (still) go(); else setTimeout(go, first ? 450 : 0);
    }
    first = false;
  }, { root: scr.body, threshold: [0.6] });

  const objTexts = h('div.kv-obj-texts', {}, h('h3.kv-obj-label', { text: t('howToPlayObjectiveTitle'), style: { margin: '0' } }), h('p.kv-obj-text', { style: { margin: '0' } }, richLine(t(rules.objective))));
  const obj = panel('kv-obj', h('span.kv-medal', { 'aria-hidden': 'true' }, emblem(g, 46)), objTexts);
  const parts = [obj];
  for (const s of rules.sections) {
    const kids = [h('div.kv-rule-head', {}, iconBox(s.icon), h('h3', { text: t(s.title) })), h('div.kv-rule-line'), h('div.kv-rule-body', {}, ruleBody(t(s.text)))];
    if (s.diagram && data.cardImage) kids[2].append(diagram(s.diagram, data.cardImage, scr.m.tablet, io));
    parts.push(panel('kv-rule', ...kids));
  }
  ripple(scr.col, parts);
  // the medal goes above the words when the column beside it would be too narrow
  const placeObj = () => obj.classList.toggle('kv-stack', obj.clientWidth - 64 - 14 - 32 < 170);
  requestAnimationFrame(placeObj);
  const ro = new ResizeObserver(placeObj);
  ro.observe(obj);
  return { el: scr.el, close: () => scr.close(null), closed: scr.closed.then((v) => { io.disconnect(); ro.disconnect(); return v; }) };
}
