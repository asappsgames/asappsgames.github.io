/**
 * The game chip (site bar: emblem + game name + ▾) and the switch sheet it opens (board
 * pick 2B, replacing the app's per-game menu screen): game tabs, the chosen game's
 * options as segmented pills, the gold New Game and the lit velvet Today's Challenge.
 */
import { h, icon, pressable, feedback, t, metrics, reduced, num } from './core.js';
import { emblem, gameName, gameTabs, segmented, suitsFace, sectionHeader, goldButton, velvetButton, badge } from './controls.js';
import { openLayer } from './layer.js';
import { fadeEdges } from './dialog.js';

/**
 * The game chip for the site bar's slot (its parent must be inside a `.sol` element).
 * @param {HTMLElement} parent
 * @param {{game: 'klondike'|'freecell'|'spider', expanded?: boolean}} data
 * @param {{onOpen?: (chipEl: HTMLElement) => void, onFeedback?: Function}} cb
 * @returns {{ el, update(data), destroy() }}
 */
export function createGameChip(parent, data, cb = {}) {
  const el = h('button.kv-btn.kv-chip', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
  parent.append(el);
  let cur = {};
  const api = {
    el,
    update(d = {}) {
      cur = { ...cur, ...d };
      el.replaceChildren(emblem(cur.game, 24), h('span', { text: gameName(cur.game) }), icon('chev', { size: 16, stroke: 2.4, mirror: false }));
      el.setAttribute('aria-expanded', String(!!cur.expanded));
    },
    destroy() { el.remove(); },
  };
  pressable(el, { onTap: () => { feedback(cb); cb.onOpen?.(el); } });
  api.update(data);
  return api;
}

const SUIT_COUNT = [1, 2, 4];
const DIFF_KEY = ['gameSettingsDifficulty1Suit', 'gameSettingsDifficulty2Suits', 'gameSettingsDifficulty4Suits'];
const SUIT_WORD = ['oneSuit', 'twoSuits', 'fourSuits'];

/**
 * The switch sheet.
 * @param {HTMLElement} parent the stage
 * @param {object} data
 * @param {'klondike'|'freecell'|'spider'} data.game the tab shown first (the game on the table)
 * @param {{drawMode: 1|3, klondikeScoringMode: 0|1|2, spiderDifficulty: 0|1|2}} data.options the
 *   saved choices (js/app/settings.js names)
 * @param {Record<string, {status: 'new'|'inProgress'|'won', streak?: number}>} data.daily today's
 *   challenge per game (a game left out shows no Today's Challenge button)
 * @param {object} cb
 * @param {(game: string, options: object) => void} cb.onNewGame New Game, with that game's options
 * @param {(game: string) => void} cb.onDaily Today's Challenge
 * @param {(patch: object) => void} [cb.onOptions] a pill changed: the settings patch (save it)
 * @param {() => void} [cb.onClose]
 * @returns {{ el, close(): Promise, closed: Promise<null|{game, action}> }}
 */
export function openSwitchSheet(parent, data, cb = {}) {
  const games = ['klondike', 'spider', 'freecell'].filter((g) => !data.games || data.games.includes(g));
  const opts = { drawMode: 1, klondikeScoringMode: 0, spiderDifficulty: 0, ...data.options };
  let game = data.game || 'klondike';
  const pr = parent.getBoundingClientRect();
  const m = metrics(pr.width, pr.height);

  const titleId = `kv-sheet-${Math.random().toString(36).slice(2, 8)}`;
  const grab = h('div.kv-grab', { 'aria-hidden': 'true' });
  const names = Object.fromEntries(games.map((g) => [g, gameName(g)]));
  const tabs = gameTabs({ games, value: game, names, cb, label: t('gameSelectionTitle'), onChange: (g) => { game = g; showOptions(); showActions(); } });
  const optsBox = h('div.kv-opts');
  const actions = h('div.kv-sheet-actions');
  // the choices scroll on a short stage; New Game and Today's Challenge stay in view (side by
  // side on a phone held sideways)
  const body = h('div.kv-sheet-body', {}, tabs.el, optsBox);
  const short = m.landscape && m.h < 480;
  const sheet = h(`div.kv-sheet${m.w > 560 ? '.kv-wide' : ''}${short ? '.kv-short' : ''}`, {}, h('h2.kv-sr', { id: titleId, text: t('gameSelectionTitle') }), grab, body, actions);

  const setOpt = (patch) => {
    Object.assign(opts, patch);
    cb.onOptions?.(patch);
  };
  const page = (g) => {
    const p = h('div.kv-opts-page');
    if (g === 'klondike') {
      p.append(sectionHeader(t('gameSettingsDrawMode')),
        segmented({ label: t('gameSettingsDrawMode'), value: opts.drawMode, cb, options: [{ value: 1, label: t('draw1Label') }, { value: 3, label: t('draw3Label') }], onChange: (v) => setOpt({ drawMode: v }) }).el,
        sectionHeader(t('gameSettingsScoring')),
        segmented({ label: t('gameSettingsScoring'), value: opts.klondikeScoringMode, cb,
          options: [{ value: 0, label: t('scoringStandard') }, { value: 1, label: t('scoringVegas') }, { value: 2, label: t('scoringVegasCumulative') }],
          onChange: (v) => setOpt({ klondikeScoringMode: v }) }).el);
    } else if (g === 'spider') {
      const note = h('p.kv-opt-note', { text: t(DIFF_KEY[opts.spiderDifficulty] || DIFF_KEY[0]) });
      p.append(sectionHeader(t('gameSettingsDifficulty')),
        segmented({ label: t('gameSettingsDifficulty'), value: opts.spiderDifficulty, cb,
          options: [0, 1, 2].map((i) => ({ value: i, face: suitsFace(SUIT_COUNT[i]), ariaLabel: t(SUIT_WORD[i]) })),
          onChange: (v) => { setOpt({ spiderDifficulty: v }); note.textContent = t(DIFF_KEY[v]); } }).el,
        note);
    }
    return p;
  };
  let first = true;
  const showOptions = () => {
    const next = page(game);
    const still = reduced(parent) || first;
    if (still) {
      optsBox.replaceChildren(next);
      optsBox.style.height = '';
      optsBox.hidden = !next.children.length;
      first = false;
      return;
    }
    // the box eases to the next page's height as the page fades in
    const from = optsBox.getBoundingClientRect().height;
    optsBox.hidden = false;
    optsBox.replaceChildren(next);
    optsBox.style.height = 'auto';
    const to = next.children.length ? optsBox.getBoundingClientRect().height : 0;
    optsBox.style.height = `${from}px`;
    optsBox.getBoundingClientRect();
    optsBox.style.height = `${to}px`;
    const done = () => { optsBox.style.height = ''; if (!next.children.length) optsBox.hidden = true; };
    optsBox.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 300);
  };
  const showActions = () => {
    const newGame = goldButton({ label: t('newGame'), icon: 'play', cb, onTap: () => { ctrl.close({ game, action: 'new' }); } });
    newGame.classList.add('kv-sheet-new');
    const kids = [newGame];
    const d = data.daily?.[game];
    if (d) {
      const st = d.status || 'new';
      const b = st === 'won' ? badge(t('dailyStatusCompleted'), { ic: 'check' }) : st === 'inProgress' ? badge(t('dailyStatusInProgress'), { kind: 'dark' }) : badge(t('dailyStatusNew'));
      const streak = d.streak > 0 ? h('span.kv-daily-streak', {}, icon('flame', { size: 15, stroke: 2 }), h('b', { text: num(d.streak) })) : null;
      const daily = velvetButton({ label: t('todaysChallenge'), icon: 'calendar', lit: st !== 'won', cb, height: 50, onTap: () => { ctrl.close({ game, action: 'daily' }); } });
      daily.classList.add('kv-daily-btn');
      // the label and its icon, then the status and the streak: two groups that wrap as
      // units (a long status word on a narrow phone goes under the label, never splits it)
      const first = h('span.kv-dg', {}, ...daily.childNodes);
      daily.replaceChildren(first, h('span.kv-dg', {}, b, streak));
      const word = st === 'won' ? t('dailyStatusCompleted') : st === 'inProgress' ? t('dailyStatusInProgress') : t('dailyStatusNew');
      daily.setAttribute('aria-label', `${t('todaysChallenge')}, ${word}${d.streak > 0 ? `, ${t('dayStreakFormat', { count: d.streak })}` : ''}`);
      kids.push(daily);
    }
    actions.replaceChildren(...kids);
  };
  showOptions();
  showActions();

  fadeEdges(body);
  const layer = openLayer(parent, { kind: 'sheet', focusEl: sheet, labelledby: titleId, restore: data.opener, onDismiss: () => ctrl.close(null), outMs: 220 });
  layer.el.append(sheet);

  // drag the handle (or the sheet's top) down to dismiss
  let drag = null;
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = Math.max(0, e.clientY - drag.y);
    drag.dy = dy;
    drag.v = (dy - drag.last) / Math.max(1, e.timeStamp - drag.t);
    drag.last = dy;
    drag.t = e.timeStamp;
    sheet.style.transform = `translate(-50%, ${dy}px)`;
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { dy, v } = drag;
    drag = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    sheet.classList.remove('kv-drag');
    sheet.style.transform = '';
    if (dy > 80 || v > 0.6) ctrl.close(null);
  };
  grab.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || reduced(parent)) return;
    drag = { id: e.pointerId, y: e.clientY, dy: 0, last: 0, t: e.timeStamp, v: 0 };
    sheet.classList.add('kv-drag');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  });

  const ctrl = {
    el: layer.el,
    closed: layer.closed.then((v) => {
      cb.onClose?.();
      if (v?.action === 'new') cb.onNewGame?.(v.game, { ...opts });
      else if (v?.action === 'daily') cb.onDaily?.(v.game);
      return v;
    }),
    close(v = null) { return layer.close(v); },
  };
  return ctrl;
}
