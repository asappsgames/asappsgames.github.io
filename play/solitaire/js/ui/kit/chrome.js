/**
 * The game chrome over the table (velvet_board.dart): the HUD (stats · the time pill ·
 * stats, with the DAILY CHALLENGE / TIMED GAME line), the toolbar (Home · Hint · the gold
 * Play disc · Undo · Redo, Undo/Redo repeat while held), and the floaters above the
 * toolbar (toast, Show Me How chips, the solver's Thinking chip, auto-complete).
 * Left to right in every language; only left-handed mode mirrors the toolbar.
 */
import { h, icon, pressable, feedback, t, watchSize, reduced, num } from './core.js';
import { setEnabled } from './controls.js';

/* ------------------------------------------------------------------- HUD -- */

/** The HUD's sizes for a stage (VelvetBoardHud, VelvetHudClock, VelvetModeLine). */
function hudDims(m) {
  const tablet = m.tablet;
  if (m.compact) return { h: 44, cap: 11, num: 17, timeFs: 16, timePx: 12, timePy: 4, pairGap: 10, clockGap: 8, side: 14, modeH: 20, modeFs: 11, streakFs: 12, modeIcon: 14, gap: 6 };
  return {
    h: tablet && !m.landscape ? 60 : 54,
    cap: tablet ? 13 : 12,
    num: tablet ? 23 : 20,
    timeFs: tablet ? 21 : 18,
    timePx: tablet ? 20 : m.narrow ? 12 : 16,
    timePy: tablet ? 7 : 6,
    pairGap: tablet ? 18 : m.narrow ? 8 : 14,
    clockGap: tablet ? 16 : 10,
    side: tablet ? 20 : 14,
    modeH: tablet ? 28 : 24,
    modeFs: tablet ? 13 : 12,
    streakFs: tablet ? 14 : 13,
    modeIcon: tablet ? 17 : 15,
    gap: tablet && !m.landscape ? 10 : 8,
  };
}

/**
 * The HUD. data: { left: [{label, value, warn?}], right: [...], time: '00:00',
 * mode: null | 'daily' | 'timed', streak: 0 }.
 * @returns {{ el, update(data), setTime(text), layout(m), bottom(): number, destroy() }}
 */
export function createHud(parent, data = {}, { onLayout } = {}) {
  const el = h('div.kv-hudwrap');
  const mode = h('div.kv-modeline');
  const left = h('div.kv-hud-side');
  const right = h('div.kv-hud-side.kv-r');
  const time = h('span.kv-time', { role: 'timer', 'aria-live': 'off' });
  const hud = h('div.kv-hud', {}, left, time, right);
  const row = h('div.kv-hudrow', {}, mode, hud);
  el.append(row);
  parent.append(el);
  let cur = {};
  let m = null;
  let dims = null;
  /** The mode line has its own row on a landscape stage (it would shrink under 10 px beside the HUD). */
  let stacked = false;

  const statEl = (s, side) => {
    const val = h('span.kv-stat-val', {}, h('span.kv-new', { text: s.value }));
    const box = h('div.kv-stat', { role: 'group', 'aria-label': `${s.label}: ${s.value}` }, h('span.kv-stat-cap', { text: s.label, 'aria-hidden': 'true' }), val);
    val.setAttribute('aria-hidden', 'true');
    box.classList.toggle('kv-warn', !!s.warn);
    box._kv = { s: { ...s }, val, side };
    return box;
  };
  const setStats = (side, list) => {
    const kids = [...side.children];
    const same = kids.length === list.length && kids.every((k, i) => k._kv.s.label === list[i].label);
    if (!same) {
      side.replaceChildren(...list.map((s) => statEl(s, side)));
      return;
    }
    list.forEach((s, i) => {
      const k = kids[i];
      k.classList.toggle('kv-warn', !!s.warn);
      if (k._kv.s.value === s.value) return;
      k._kv.s.value = s.value;
      k.setAttribute('aria-label', `${s.label}: ${s.value}`);
      // the old number fades out under the new one (AnimatedSwitcher, 200 ms)
      const old = k._kv.val.querySelector('.kv-new');
      if (old && !reduced(parent)) {
        old.className = 'kv-old';
        old.addEventListener('animationend', () => old.remove(), { once: true });
        setTimeout(() => old.remove(), 260);
      } else old?.remove();
      for (const o of k._kv.val.querySelectorAll('.kv-old')) if (o !== old) o.remove();
      k._kv.val.append(h('span.kv-new', { text: s.value }));
    });
  };
  const setMode = () => {
    const md = cur.mode;
    if (!md) { mode.replaceChildren(); mode.hidden = true; return; }
    mode.hidden = false;
    const word = t(md === 'daily' ? 'dailyChallengeHeader' : 'timedGameHeader');
    const kids = [icon(md === 'daily' ? 'calendar' : 'timer', { size: dims?.modeIcon || 15, stroke: 2 }), h('span.kv-mode-word', { text: word })];
    if (md === 'daily' && cur.streak > 0) kids.push(h('span.kv-mode-streak', {}, icon('flame', { size: dims?.modeIcon || 15, stroke: 2 }), h('b', { text: num(cur.streak) })));
    mode.replaceChildren(...kids);
    mode.setAttribute('aria-label', md === 'daily' && cur.streak > 0 ? `${word}, ${num(cur.streak)}` : word);
    mode.setAttribute('role', 'note');
  };
  /**
   * VelvetBoardHud's fit: a stat needs its caption or its number, whichever is wider; two
   * stats share their side by that need (FreeCell's MAX MOVE gets what MOVES leaves). One
   * rule for every caption: tracked when every side fits tracked, else none is; and only
   * when a side still does not fit does it shrink (FittedBox).
   */
  const fit = () => {
    if (!el.isConnected) return;
    const gap = parseFloat(getComputedStyle(left).columnGap) || 0;
    const needs = (side, tracked) => [...side.children].map((st) => {
      const cap = st.querySelector('.kv-stat-cap');
      const val = st.querySelector('.kv-stat-val .kv-new');
      const k = parseFloat(st.dataset.k) || 1;
      cap.style.letterSpacing = tracked ? '' : '0';
      cap.style.width = 'max-content';
      const w = Math.max(cap.getBoundingClientRect().width, val ? val.getBoundingClientRect().width : 0) / k;
      cap.style.letterSpacing = '';
      cap.style.width = '';
      return w + 1;
    });
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const room = (side) => side.clientWidth - gap * Math.max(0, side.children.length - 1);
    const tracked = [left, right].every((side) => sum(needs(side, true)) <= room(side));
    hud.classList.toggle('kv-untracked', !tracked);
    for (const side of [left, right]) {
      const n = needs(side, tracked);
      const total = sum(n);
      const k = total > room(side) && total > 0 ? room(side) / total : 1;
      [...side.children].forEach((st, i) => {
        st.style.flex = side.children.length > 1 ? `${Math.max(1, Math.round(n[i]))} 1 0px` : '1 1 0px';
        st.style.transform = k < 1 ? `scale(${k.toFixed(3)})` : '';
        st.dataset.k = String(k);
        st.style.transformOrigin = side === right ? '100% 50%' : '0 50%';
      });
    }
  };
  const api = {
    el,
    update(d = {}) {
      if ('mode' in d && d.mode !== cur.mode) stacked = false;
      cur = { ...cur, ...d };
      setStats(left, cur.left || []);
      setStats(right, cur.right || []);
      api.setTime(cur.time ?? '00:00');
      setMode();
      if (m) api.layout(m);
      requestAnimationFrame(fit);
    },
    /** Cheap: the time pill only (call it every second). */
    setTime(text) {
      if (time.textContent !== text) {
        time.textContent = text;
        time.setAttribute('aria-label', `${t('time')}: ${text}`);
      }
    },
    /** Applies the sizes for stage metrics m (createGameChrome calls it). */
    layout(metricsNow, keep = false) {
      if (!keep && metricsNow !== m) stacked = false;
      m = metricsNow;
      dims = hudDims(m);
      const s = el.style;
      s.setProperty('--kv-hud-h', `${dims.h}px`);
      s.setProperty('--kv-cap-fs', `${dims.cap}px`);
      s.setProperty('--kv-num-fs', `${dims.num}px`);
      s.setProperty('--kv-time-fs', `${dims.timeFs}px`);
      s.setProperty('--kv-time-px', `${dims.timePx}px`);
      s.setProperty('--kv-time-py', `${dims.timePy}px`);
      s.setProperty('--kv-pair-gap', `${dims.pairGap}px`);
      s.setProperty('--kv-clock-gap', `${dims.clockGap}px`);
      s.setProperty('--kv-hud-side', `${dims.side}px`);
      s.setProperty('--kv-mode-h', `${dims.modeH}px`);
      s.setProperty('--kv-mode-fs', `${dims.modeFs}px`);
      s.setProperty('--kv-streak-fs', `${dims.streakFs}px`);
      const beside = m.landscape && !(cur.mode && stacked);
      row.classList.toggle('kv-beside', beside);
      if (beside) {
        // VelvetLandscapeTop: the mode line on the left, the HUD centred at 460, giving up
        // width (to 340) when the line would not fit beside it
        el.style.paddingTop = '4px';
        let need = 0;
        if (cur.mode) {
          mode.style.width = 'max-content';
          need = mode.getBoundingClientRect().width + 12;
          mode.style.width = '';
        }
        const avail = m.w - 40;
        const w = Math.max(340, Math.min(460, avail - 2 * need));
        s.setProperty('--kv-hud-w', `${Math.min(w, avail)}px`);
        s.setProperty('--kv-hud-side', '20px');
      } else {
        el.style.paddingTop = cur.mode ? '0px' : `${m.tablet ? 4 : 2}px`;
      }
      // the mode line's icons follow the size
      setMode();
      requestAnimationFrame(() => {
        fit();
        // _FitCaps: the line drops its tracking before it shrinks, and shrinks only as a last resort
        if (cur.mode) {
          const cell = beside ? (m.w - 40 - parseFloat(s.getPropertyValue('--kv-hud-w'))) / 2 - 4 : m.w - 2 * dims.side;
          const natural = () => { mode.style.width = 'max-content'; const w = mode.getBoundingClientRect().width; mode.style.width = ''; return w; };
          mode.classList.remove('kv-untracked');
          mode.style.transform = '';
          mode.style.removeProperty('--kv-mode-fs');
          let w = natural();
          if (w > cell) { mode.classList.add('kv-untracked'); w = natural(); }
          // beside the HUD it may shrink to 10 px at the least; smaller than that, it takes
          // its own row above the HUD (as on a portrait stage) and the cards move down
          if (beside && w > cell && (cell / w) * dims.modeFs < 10) {
            stacked = true;
            api.layout(m, true);
            onLayout?.();
            return;
          }
          // shrinks the word's type, not the box: a scaled box keeps its layout width, so a long word
          // (German "TÄGLICHE HERAUSFORDERUNG") was clipped first and then scaled
          if (w > cell) {
            const word = mode.querySelector('.kv-mode-word');
            const fixed = w - (word?.scrollWidth || 0); // the icon, the gaps, the streak
            const fs = (dims.modeFs * Math.max(0, cell - fixed)) / Math.max(1, w - fixed) * 0.98;
            mode.style.setProperty('--kv-mode-fs', `${fs.toFixed(2)}px`);
          }
        }
      });
    },
    /** Where the HUD ends, from the stage top, plus the gap before the cards. */
    bottom() {
      if (!dims) return 0;
      const beside = m?.landscape && !(cur.mode && stacked);
      const top = beside ? 4 : cur.mode ? dims.modeH : m?.tablet ? 4 : 2;
      return top + dims.h + dims.gap;
    },
    destroy() { el.remove(); },
  };
  api.update(data);
  // the captions and the mode line are measured: again once the fonts have arrived
  document.fonts?.ready.then(() => { if (m && el.isConnected) api.layout(m); });
  return api;
}

/* --------------------------------------------------------------- toolbar -- */

/** _BarDims: bar height, disc, icon, label size, how far the disc stands above the bar. */
function barDims(m) {
  let d;
  if (m.tablet) d = m.landscape ? [62, 58, 26, 14, 12] : [70, 64, 28, 15, 14];
  else if (m.compact) d = [50, 46, 22, 12, 8]; // web only: a landscape phone
  else if (m.short) d = [58, 52, 24, 13, 11];
  else d = [64, 58, 26, 14, 13];
  const [bar, disc, ic, label, lift] = d;
  const rise = Math.max(0, disc / 2 + lift - bar / 2);
  return { bar, disc, icon: ic, label, lift, rise, extent: 4 + rise + bar + 10 };
}

/**
 * The toolbar. data: { canHint, hintActive, canUndo, canRedo, hidden, leftHanded, hintsLeft?, undosLeft? }
 * cb: { onHome, onHint, onMenu(discEl), onUndo, onRedo, onFeedback }
 * @returns {{ el, disc, update(data), layout(m), extent(): number, destroy() }}
 */
export function createToolbar(parent, data = {}, cb = {}) {
  const el = h('div.kv-tb');
  const face = h('div.kv-tb-face');
  const inner = h('div.kv-tb-in', {}, face);
  el.append(inner);
  parent.append(el);
  let cur = { canHint: true, canUndo: false, canRedo: false, hidden: false, leftHanded: false, ...data };
  let dims = null;

  const mk = (key, ic, labelKey, spokenKey, onTap, repeat) => {
    const iconBox = h('span.kv-tbb-icon', { 'aria-hidden': 'true' }, icon(ic, { size: 24, stroke: 1.6, mirror: false }));
    const b = h(`button.kv-btn.kv-tbb.kv-tbb-${key}`, { type: 'button' }, iconBox, h('span.kv-tbb-label', { text: t(labelKey), 'aria-hidden': 'true' }));
    b._kv = { spokenKey, iconBox };
    const enabled = () => !b.classList.contains('kv-off');
    holds.push(pressable(b, { repeat, enabled, onTap: () => { feedback(cb); onTap(); } }));
    return b;
  };
  /** Ends any press in progress (a held Undo stops repeating). */
  const holds = [];
  const stopHolds = () => holds.forEach((x) => x.cancel());
  document.addEventListener('kv:layeropen', stopHolds);
  const home = mk('home', 'home', 'toolbarHome', 'home', () => cb.onHome?.());
  const hint = mk('hint', 'bulb', 'toolbarHint', 'hint', () => cb.onHint?.());
  const undo = mk('undo', 'undo', 'toolbarUndo', 'undo', () => cb.onUndo?.(), true);
  const redo = mk('redo', 'redo', 'toolbarRedo', 'redo', () => cb.onRedo?.(), true);
  home.classList.add('kv-end');
  redo.classList.add('kv-end');
  const disc = h('button.kv-btn.kv-disc', { type: 'button', 'aria-label': t('playMenuLabel'), 'aria-haspopup': 'dialog' }, icon('cards', { size: 26, stroke: 1.8 }));
  pressable(disc, { onTap: () => { feedback(cb); cb.onMenu?.(disc); } });
  const discCell = h('div.kv-disc-cell', {}, disc);

  const badge = (b, n) => {
    b._kv.iconBox.querySelector('.kv-count')?.remove();
    if (n == null) return;
    b._kv.iconBox.append(h(`span.kv-count${n <= 0 ? '.kv-spent' : ''}`, { text: num(n) }));
  };
  const label = (b, n) => {
    const spoken = t(b._kv.spokenKey);
    b.setAttribute('aria-label', n == null ? spoken : `${spoken}, ${t('toolbarCountLeft', { count: n })}`);
  };
  const order = () => {
    const items = [home, hint, discCell, undo, redo];
    inner.replaceChildren(face, ...(cur.leftHanded ? items.reverse() : items));
  };
  /**
   * A long word (German "Rückgängig", Finnish "Tee uudelleen") shrinks to its fifth of the bar
   * rather than being cut (the app's FittedBox scaleDown); the end buttons keep their wider
   * side room clear of the bar's rounded ends.
   */
  const fitLabels = () => {
    if (!dims || !el.isConnected) return;
    for (const b of [home, hint, undo, redo]) {
      const lab = b.querySelector('.kv-tbb-label');
      lab.style.fontSize = '';
      b.style.removeProperty('--kv-lpad');
      const pad = parseFloat(getComputedStyle(b).paddingInlineStart) || 0;
      const room = b.clientWidth - 2 * pad;
      lab.style.width = 'max-content';
      lab.style.maxWidth = 'none';
      const w = lab.getBoundingClientRect().width;
      lab.style.width = '';
      lab.style.maxWidth = '';
      if (!(room > 0) || w <= room) continue;
      let size = (dims.label * room) / w * 0.98;
      // an end button keeps 10 px from the bar's rounded end; when that would leave a tiny word
      // (German "Wiederholen" on a 320 px phone), it uses the 7 px the corner really reaches in
      if (size < 9 && pad > 7) {
        b.style.setProperty('--kv-lpad', '7px');
        size = (dims.label * (b.clientWidth - 14)) / w * 0.98;
      }
      lab.style.fontSize = `${Math.max(6, size).toFixed(2)}px`;
    }
  };
  document.fonts?.ready.then(() => requestAnimationFrame(fitLabels));
  let lastHanded = null;
  const api = {
    el,
    disc,
    update(d = {}) {
      cur = { ...cur, ...d };
      if (lastHanded !== !!cur.leftHanded) { lastHanded = !!cur.leftHanded; order(); }
      setEnabled(home, true);
      setEnabled(hint, !!cur.canHint);
      setEnabled(undo, !!cur.canUndo);
      setEnabled(redo, !!cur.canRedo);
      hint.classList.toggle('kv-glow', !!cur.hintActive);
      badge(hint, cur.hintsLeft);
      badge(undo, cur.undosLeft);
      label(home, null);
      label(hint, cur.hintsLeft);
      label(undo, cur.undosLeft);
      label(redo, null);
      // disabled mid-hold is the button's own check; hidden (the win, auto-complete) ends every hold
      if (cur.hidden) stopHolds();
      el.classList.toggle('kv-hidden', !!cur.hidden);
      el.inert = !!cur.hidden;
    },
    layout(m) {
      dims = barDims(m);
      const s = el.style;
      s.setProperty('--kv-bar', `${dims.bar}px`);
      s.setProperty('--kv-disc', `${dims.disc}px`);
      s.setProperty('--kv-icon', `${dims.icon}px`);
      s.setProperty('--kv-label', `${dims.label}px`);
      s.setProperty('--kv-rise', `${dims.rise}px`);
      s.setProperty('--kv-tb-max', m.tablet || m.landscape ? '600px' : 'none');
      for (const b of [home, hint, undo, redo]) {
        const svgEl = b.querySelector('.kv-tbb-icon > svg');
        svgEl.setAttribute('width', dims.icon);
        svgEl.setAttribute('height', dims.icon);
      }
      const dsvg = disc.querySelector('svg');
      dsvg.setAttribute('width', Math.round(dims.disc * 0.45));
      dsvg.setAttribute('height', Math.round(dims.disc * 0.45));
      requestAnimationFrame(fitLabels);
    },
    /** The toolbar's full height (VelvetGameToolbar.extent): the table's bottom inset. */
    extent: () => (dims ? dims.extent : 0),
    destroy() { stopHolds(); document.removeEventListener('kv:layeropen', stopHolds); el.remove(); },
  };
  api.update(cur);
  return api;
}

/* -------------------------------------------------------------- floaters -- */

/**
 * The messages and chips that float above the toolbar.
 * cb: { onStop, onResume, onRestart, onWatchAgain, onLetsPlay, onAutoComplete, onSkipAutoComplete, onFeedback }
 * @returns {{ el, toast(message, o?), hideToast(), setReplay(state), setAutoComplete(state), setBottom(px), destroy() }}
 */
export function createFloaters(parent, cb = {}, { liveParent } = {}) {
  const el = h('div.kv-floaters');
  const toastSlot = h('div.kv-toastslot', { style: { display: 'contents' } });
  // the announcement: a hidden live region straight in the stage (liveParent), which layers
  // leave out of their inert set, so a toast under an open popup is still read out; the
  // visible pill (a button that dismisses it) is not a live region, so nothing is read twice
  const live = h('div.kv-sr.kv-livezone', { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  (liveParent || parent).append(live);
  const replaySlot = h('div', { style: { display: 'contents' } });
  const pillSlot = h('div', { style: { display: 'contents' } });
  el.append(toastSlot, replaySlot, pillSlot);
  parent.append(el);
  let cover = null;
  let toastEl = null;
  let toastTimer = null;
  let replayKey = '';
  let pillKey = '';
  let baseBottom = 96;

  const chip = (ic, labelKey, onTap) => {
    const b = h('button.kv-btn.kv-bchip', { type: 'button' }, icon(ic, { size: 18, stroke: 1.8, fill: ic === 'play' }), h('span', { text: t(labelKey) }));
    pressable(b, { onTap: () => { feedback(cb); onTap?.(); } });
    return b;
  };

  const dismissToast = () => {
    if (!toastEl) return;
    const elT = toastEl;
    toastEl = null;
    live.textContent = '';
    clearTimeout(toastTimer);
    toastTimer = null;
    elT.classList.remove('kv-shown');
    elT.classList.add('kv-leaving');
    setTimeout(() => elT.remove(), 200);
  };

  const api = {
    el,
    /**
     * Shows a message, replacing any on screen (never queues); a repeat call resets the hold.
     * Hold = reading time, 3.5–5 s (BoardToast.durationForMessage). Tap dismisses.
     * @param {string} message ready text
     * @param {{icon?: string, tone?: 'neutral'|'success'|'warning', duration?: number}} [o]
     */
    toast(message, o = {}) {
      const hold = o.duration ?? Math.min(5000, Math.max(3500, 2200 + 35 * message.length));
      const same = toastEl && toastEl._kv === `${message}|${o.icon}|${o.tone}`;
      if (!same) {
        if (toastEl) { toastEl.remove(); toastEl = null; }
        const b = h(`button.kv-btn.kv-toast${o.tone === 'success' ? '.kv-success' : ''}`, { type: 'button' },
          o.icon ? icon(o.icon, { size: 18, stroke: 1.8 }) : null, h('span', { text: message }));
        b._kv = `${message}|${o.icon}|${o.tone}`;
        pressable(b, { onTap: () => { feedback(cb); dismissToast(); } });
        toastSlot.append(b);
        toastEl = b;
        live.textContent = '';
        requestAnimationFrame(() => { live.textContent = message; });
        requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('kv-shown')));
      } else {
        toastEl.classList.remove('kv-leaving');
        toastEl.classList.add('kv-shown');
      }
      clearTimeout(toastTimer);
      toastTimer = setTimeout(dismissToast, hold);
    },
    hideToast: dismissToast,
    /**
     * Show Me How. state: null (none) | { mode: 'playing' | 'paused' | 'done', thinking?: bool, stopping?: bool }
     * playing: Stop · paused: Resume + Restart · done: Watch Again + Let's Play;
     * thinking adds the solver's "Thinking" chip above; stopping dims the row.
     */
    setReplay(state) {
      const key = state ? `${state.mode}|${!!state.thinking}|${!!state.stopping}` : '';
      if (key === replayKey) return;
      replayKey = key;
      replaySlot.replaceChildren();
      if (!state) return;
      if (state.thinking) {
        replaySlot.append(h('div.kv-bchip.kv-think', { role: 'status' }, h('span', { text: t('solutionReplayThinking') }), h('span.kv-dots', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))));
      }
      const row = h(`div.kv-chiprow${state.stopping ? '.kv-stopping' : ''}`);
      if (state.mode === 'playing') row.append(chip('pause', 'solutionReplayStop', cb.onStop));
      else if (state.mode === 'paused') row.append(chip('play', 'solutionReplayResume', cb.onResume), chip('refresh', 'restart', cb.onRestart));
      else if (state.mode === 'done') row.append(chip('replay', 'watchAgain', cb.onWatchAgain), chip('play', 'letsPlay', cb.onLetsPlay));
      if (row.children.length) replaySlot.append(row);
    },
    /**
     * Auto-complete. state: null | 'available' (the setting is off: a lit, tappable pill
     * "Auto-complete available!") | 'status' (the setting is on: "Auto-completing…" as a
     * status line) | 'running' (the cards fly home: the toolbar hides and a small card at the
     * foot says "Auto-completing... Tap to skip"; a tap anywhere skips).
     */
    setAutoComplete(state) {
      if (state === pillKey) return;
      pillKey = state || '';
      pillSlot.replaceChildren();
      cover?.remove();
      cover = null;
      if (state === 'available' || state === 'status') {
        const lit = state === 'available';
        const label = t(lit ? 'autoCompleteAvailable' : 'autoCompleting');
        const pill = h(`${lit ? 'button.kv-btn' : 'div'}.kv-acpill${lit ? '.kv-lit' : ''}`, lit ? { type: 'button' } : { role: 'status' }, icon('wand', { size: 18, stroke: 1.8 }), h('span', { text: label }));
        if (lit) pressable(pill, { onTap: () => { feedback(cb); cb.onAutoComplete?.(); } });
        pillSlot.append(pill);
      } else if (state === 'running') {
        const title = t('autoCompleting');
        const hint = t('tapToSkip');
        cover = h('div.kv-accover', { role: 'button', tabindex: '0', 'aria-label': `${title} ${hint}` },
          h('div.kv-accard', { 'aria-hidden': 'true' }, h('span.kv-dots', {}, h('i'), h('i'), h('i')),
            h('div.kv-accard-text', {}, h('b', { text: title }), document.createTextNode(' '), h('span', { text: hint }))));
        const skip = () => { feedback(cb); cb.onSkipAutoComplete?.(); };
        cover.addEventListener('click', skip);
        cover.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); skip(); } });
        parent.append(cover);
        // a toast stays clear of the card (a long word wraps it to two lines on a narrow phone)
        requestAnimationFrame(() => {
          if (!cover?.isConnected) return;
          const card = cover.querySelector('.kv-accard').getBoundingClientRect();
          const pb = parent.getBoundingClientRect().bottom;
          el.style.setProperty('--kv-float-bottom', `${Math.max(baseBottom, Math.round(pb - card.top + 12))}px`);
        });
      }
      if (state !== 'running') el.style.setProperty('--kv-float-bottom', `${baseBottom}px`);
    },
    setBottom(px) { baseBottom = px; if (!cover) el.style.setProperty('--kv-float-bottom', `${px}px`); },
    destroy() { clearTimeout(toastTimer); cover?.remove(); live.remove(); el.remove(); },
  };
  return api;
}

/* ----------------------------------------------------------- game chrome -- */

/**
 * HUD + toolbar + floaters over the table, sized from the stage, reporting the insets.
 * data: { hud: {...createHud data}, toolbar: {...createToolbar data} }
 * cb: createToolbar's and createFloaters' callbacks, plus onInsets({top, bottom})
 * @returns {{ el, hud, toolbar, floaters, insets(), update(data), destroy() }}
 */
export function createGameChrome(stage, data = {}, cb = {}) {
  const el = h('div.kv-chrome');
  stage.append(el);
  let report = () => {};
  const hud = createHud(el, data.hud || {}, { onLayout: () => report() });
  const toolbar = createToolbar(el, data.toolbar || {}, cb);
  const floaters = createFloaters(el, cb, { liveParent: stage });
  let insets = { top: 0, bottom: 0 };
  let m = null;
  report = () => {
    const next = { top: Math.round(hud.bottom()), bottom: Math.round(toolbar.extent()) };
    floaters.setBottom(next.bottom + 12);
    if (next.top !== insets.top || next.bottom !== insets.bottom) {
      insets = next;
      cb.onInsets?.({ ...insets });
    }
  };
  const stop = watchSize(stage, (mm) => {
    m = mm;
    hud.layout(m);
    toolbar.layout(m);
    report();
  });
  return {
    el, hud, toolbar, floaters,
    insets: () => ({ ...insets }),
    /** Updates parts: { hud?, toolbar? } (a mode change can move the top inset). */
    update(d = {}) {
      if (d.hud) hud.update(d.hud);
      if (d.toolbar) toolbar.update(d.toolbar);
      if (m && d.hud) report();
    },
    destroy() { stop(); toolbar.destroy(); floaters.destroy(); el.remove(); },
  };
}
