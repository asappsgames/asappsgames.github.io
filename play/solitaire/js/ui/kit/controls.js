/**
 * Velvet Crown buttons, surfaces and controls (velvet_buttons.dart, velvet_surfaces.dart,
 * velvet_controls.dart). The gold rule: one solid-gold action per screen; second actions
 * are velvet with gold letters, the one that should still pull the eye has a lit edge.
 * Selections are gold rings, never gold fills.
 */
import { h, icon, pressable, feedback, ART, suit, isRedSuit, t, textWidth, bodyFont } from './core.js';

/* ---------------------------------------------------------------- buttons -- */

function content(label, ic, { iconSize = 16, stroke = 1.6, fillIcon } = {}) {
  const kids = [];
  if (ic) kids.push(icon(ic, { size: iconSize, stroke, fill: fillIcon ?? ic === 'play' }));
  if (label) kids.push(h('span.kv-btn-label', { text: label }));
  return kids;
}

/**
 * The screen's one main action: polished gold with a pressed-in lip (GoldButton).
 * @param {{label: string, sub?: string, icon?: string, onTap?: Function, caps?: boolean, height?: number, cb?: object}} o
 */
export function goldButton(o) {
  const big = o.sub != null;
  const b = h(`button.kv-btn.kv-gold${big ? '.kv-big' : ''}${o.caps ? '.kv-caps' : ''}`, { type: 'button', style: o.height ? { minHeight: `${o.height}px` } : null });
  if (big) {
    const top = h('span.kv-btn-row', {}, content(o.label, o.icon, { iconSize: 20, stroke: 2 }));
    b.append(top, h('span.kv-btn-sub', { text: o.sub }));
  } else b.append(...content(o.label, o.icon, { iconSize: 16 }));
  setEnabled(b, !!o.onTap);
  pressable(b, { onTap: () => { feedback(o.cb); o.onTap?.(); } });
  return b;
}

/** Ruby: the rare action that throws work away (RubyButton). */
export function rubyButton(o) {
  const b = h('button.kv-btn.kv-ruby', { type: 'button' }, content(o.label, o.icon, { iconSize: 17, stroke: 2 }));
  setEnabled(b, !!o.onTap);
  pressable(b, { onTap: () => { feedback(o.cb); o.onTap?.(); } });
  return b;
}

/**
 * Velvet with gold letters (VelvetButton). lit = the gold edge for the second action that
 * should still draw the eye. An icon-only button passes `ariaLabel` and no label.
 */
export function velvetButton(o) {
  const big = o.sub != null;
  const only = !o.label;
  const b = h(`button.kv-btn.kv-velvet${o.lit ? '.kv-lit' : ''}${big ? '.kv-big' : ''}${o.caps ? '.kv-caps' : ''}${only ? '.kv-iconly' : ''}`, {
    type: 'button', 'aria-label': only ? o.ariaLabel : null, style: o.height ? { minHeight: `${o.height}px` } : null,
  });
  if (big) b.append(h('span.kv-btn-label', { text: o.label }), h('span.kv-btn-sub', { text: o.sub }));
  else b.append(...content(o.label, o.icon, { iconSize: only ? 20 : 18, stroke: 1.7 }));
  if (o.trailing) b.append(o.trailing);
  setEnabled(b, !!o.onTap);
  pressable(b, { onTap: () => { feedback(o.cb); o.onTap?.(); } });
  return b;
}

/** Quiet third action ("Cancel"): gold letters, a 44 pt target (VelvetTextButton). */
export function textButton(o) {
  const b = h('button.kv-btn.kv-text', { type: 'button' }, content(o.label, o.icon, { iconSize: 17, stroke: 1.8 }));
  setEnabled(b, !!o.onTap);
  pressable(b, { onTap: () => { feedback(o.cb); o.onTap?.(); } });
  return b;
}

/** Round velvet button with a gold ring: back, settings, close (VelvetRoundButton). */
export function roundButton(o) {
  const size = Math.max(44, o.size || 50);
  const b = h('button.kv-btn.kv-round', { type: 'button', 'aria-label': o.ariaLabel, style: { '--kv-d': `${size}px` } },
    icon(o.icon, { size: Math.round(size * 0.44), stroke: 1.6 }));
  setEnabled(b, !!o.onTap);
  pressable(b, { onTap: () => { feedback(o.cb); o.onTap?.(); } });
  return b;
}

/** Enables or disables a kit button (aria-disabled keeps it focusable and announced). */
export function setEnabled(b, on) {
  b.disabled = false;
  if (on) b.removeAttribute('aria-disabled');
  else b.setAttribute('aria-disabled', 'true');
  b.classList.toggle('kv-off', !on);
}

/* --------------------------------------------------------------- surfaces -- */

/** The upholstered panel (VelvetPanel). */
export const panel = (cls = '', ...kids) => h(`div.kv-panel${cls ? `.${cls}` : ''}`, {}, ...kids);

/**
 * A title in the gold foil (GoldFoilText): Rozha One, the gold gradient on the letters, a
 * hard plum edge and a soft drop shadow, and an optional sheen that crosses the letters
 * every `period` ms for the first 20 s (none under Reduce Motion; CSS handles that).
 */
export function foil(text, { size = 30, tag = 'span', sheen = false, period = 9000, id, cls = '' } = {}) {
  const el = h(`${tag}.kv-foil${sheen ? '.kv-sheen' : ''}${cls ? `.${cls}` : ''}`, { text, id, style: { fontSize: `${size}px` } });
  if (sheen) {
    // passes at 0.6 s, then every `period` while they still end inside the 20 s budget
    const n = Math.floor((20000 - 600) / period) + 1;
    el.style.setProperty('--kv-sheen-period', `${period}ms`);
    el.style.setProperty('--kv-sheen-count', String(n));
  }
  return el;
}

/** Tracked gold caps over a group of rows (VelvetSectionHeader). */
export const sectionHeader = (text) => h('h3.kv-section', { text });

/** The small domed velvet box that holds a row's icon (VelvetIconBox). */
export const iconBox = (name, size = 36) => h('span.kv-iconbox', { style: { '--kv-s': `${size}px` } }, icon(name, { size: Math.round(size * 0.53) }));

/** Small tracked-caps badge: NEW, IN PROGRESS, COMPLETED (VelvetBadge). kind: gold | dark | ruby. */
export function badge(text, { kind = 'gold', ic } = {}) {
  return h(`span.kv-badge.kv-badge-${kind}`, {}, ic ? icon(ic, { size: 12, stroke: 2.2 }) : null, h('span', { text }));
}

/** A gold rule fading out to both sides, with an optional centre (VelvetOrnamentRule). */
export const ornamentRule = (center, cls = '') => h(`div.kv-orn${cls ? `.${cls}` : ''}`, { 'aria-hidden': 'true' }, h('i'), center || null, h('i'));

/** The four suits on a short gold rule (VelvetSuitRule, under the Home title). */
export function suitRule(width = 250) {
  const suits = h('span.kv-orn-suits', {}, ['spade', 'heart', 'diamond', 'club'].map((k) => suit(k, { size: 13 })));
  const el = ornamentRule(suits, 'kv-suitrule');
  el.style.width = `${width}px`;
  return el;
}

/** The game's emblem image. */
export const emblem = (game, size, cls = '') => h(`img.kv-emblem${cls ? `.${cls}` : ''}`, { src: ART(`emblem_${game}.webp`), alt: '', width: size, height: size, draggable: 'false', decoding: 'async' });

/** The gold crest ring with a velvet disc and an icon (VelvetCrest). */
export function crest(ic, size = 96) {
  const disc = size * 0.7;
  return h('div.kv-crest', { style: { '--kv-s': `${size}px` }, 'aria-hidden': 'true' },
    h('span.kv-crest-disc', {}, ic ? icon(ic, { size: Math.round(disc * 0.5), stroke: 1.5 }) : null),
    h('img.kv-crest-ring', { src: ART('crest_ring.webp'), alt: '', width: size, height: size, draggable: 'false' }));
}

/** The picked item's gold tick (VelvetTick): pops in (CSS), simply there under Reduce Motion. */
export const tick = (size = 24) => h('span.kv-tick', { style: { '--kv-s': `${size}px` }, 'aria-hidden': 'true' }, icon('check', { size: Math.round(size * 0.58), stroke: 3 }));

/* --------------------------------------------------------------- controls -- */

/**
 * Gold lever switch (VelvetSwitch): a sunken well when off, gold when on.
 * @returns {{el: HTMLElement, set(v: boolean): void}}
 */
export function lever({ value = false, label, onChange, cb } = {}) {
  const el = h('button.kv-switch', { type: 'button', role: 'switch', 'aria-checked': String(!!value), 'aria-label': label },
    h('span.kv-switch-track', {}, h('span.kv-switch-knob')));
  let v = !!value;
  const set = (nv) => { v = !!nv; el.setAttribute('aria-checked', String(v)); };
  pressable(el, { onTap: () => { feedback(cb, 'toggle'); set(!v); onChange?.(v); } });
  return { el, set, get: () => v };
}

/**
 * A short list of choices in a sunken well; the chosen one raised in a gold ring
 * (VelvetSegmented). options: [{ value, label, face?: Node, ariaLabel? }].
 * @returns {{el: HTMLElement, set(value): void}}
 */
export function segmented({ options, value, label, onChange, cb, cls = '' }) {
  const el = h(`div.kv-seg${cls ? `.${cls}` : ''}`, { role: 'radiogroup', 'aria-label': label });
  const buttons = options.map((o) => {
    const b = h('button.kv-seg-opt', { type: 'button', role: 'radio', 'aria-label': o.ariaLabel || null }, o.face || h('span.kv-seg-text', { text: o.label }));
    pressable(b, { onTap: () => { if (cur === o.value) return; feedback(cb, 'select'); set(o.value); onChange?.(o.value); } });
    b.addEventListener('keydown', (e) => {
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const rtl = getComputedStyle(el).direction === 'rtl' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight');
      const i = options.findIndex((x) => x.value === cur);
      const n = options[(i + (rtl ? -dir : dir) + options.length) % options.length];
      feedback(cb, 'select');
      set(n.value);
      onChange?.(n.value);
      buttons[options.indexOf(n)].focus();
    });
    el.append(b);
    return b;
  });
  let cur = value;
  const set = (v) => {
    cur = v;
    options.forEach((o, i) => {
      const on = o.value === v;
      buttons[i].setAttribute('aria-checked', String(on));
      buttons[i].classList.toggle('kv-on', on);
      buttons[i].tabIndex = on ? 0 : -1;
    });
  };
  set(value);
  /**
   * VelvetSegmented: a label wraps (two lines at most) while each of its words fits the
   * segment; a single word wider than the segment (Finnish "kumulatiivinen") puts the whole
   * label on one line, shrunk to fit, so no word ever breaks. A drawn face (the suits) scales.
   */
  const fit = () => {
    if (!el.isConnected) return;
    for (const b of buttons) {
      const room = b.clientWidth - 14;
      if (room <= 0) continue;
      const txt = b.querySelector(':scope > .kv-seg-text');
      if (!txt) {
        const face = b.firstElementChild;
        face.style.transform = '';
        const w = face.getBoundingClientRect().width;
        if (w > room) face.style.transform = `scale(${(room / w).toFixed(3)})`;
        continue;
      }
      txt.style.fontSize = '';
      b.classList.remove('kv-fit1');
      const font = bodyFont(800, 14);
      const words = txt.textContent.split(/\s+/).filter(Boolean);
      const widths = words.map((w) => textWidth(w, font));
      const widest = Math.max(0, ...widths);
      if (widest > room) {
        // web: first the size at which the widest word fits, still wrapping, when that keeps the
        // label to two lines (Russian "Vegas с накоплением" at 11 px, not one line at 9 px)
        const size = (14 * room) / widest * 0.97;
        const k = size / 14;
        const space = textWidth(' ', font) * k;
        let lines = 1;
        let line = 0;
        for (const w of widths) {
          const ww = w * k;
          if (line && line + space + ww > room) { lines++; line = ww; } else line += (line ? space : 0) + ww;
        }
        if (lines <= 2 && size >= 9) {
          txt.style.fontSize = `${size.toFixed(2)}px`;
          continue;
        }
        b.classList.add('kv-fit1');
        txt.style.fontSize = `${Math.max(9, (14 * room) / textWidth(txt.textContent, font) * 0.97).toFixed(2)}px`;
      }
    }
  };
  requestAnimationFrame(fit);
  document.fonts?.ready.then(fit);
  new ResizeObserver(fit).observe(el);
  return { el, set, get: () => cur };
}

/** "2 ♠♥": a Spider suit count with its suits, red suits soft red (game_settings_screen _suitsLabel). */
export function suitsFace(count) {
  const kinds = ['spade', 'heart', 'diamond', 'club'].slice(0, count);
  return h('span.kv-suits-face', {}, h('span.kv-seg-text', { text: String(count) }),
    h('span.kv-suits', {}, kinds.map((k) => suit(k, { size: 12, cls: isRedSuit(k) ? 'kv-red' : '' }))));
}

/**
 * Gold track in a sunken well with a porcelain knob (VelvetSlider), on a native range
 * input (keyboard and screen readers for free). value 0..1.
 */
export function slider({ value = 0.5, label, onInput, onChange } = {}) {
  const input = h('input.kv-range', { type: 'range', min: '0', max: '100', step: '1', 'aria-label': label });
  const paint = () => input.style.setProperty('--kv-pct', `${input.value}%`);
  input.value = String(Math.round(value * 100));
  paint();
  input.addEventListener('input', () => { paint(); onInput?.(Number(input.value) / 100); });
  input.addEventListener('change', () => onChange?.(Number(input.value) / 100));
  return { el: input, set: (v) => { input.value = String(Math.round(v * 100)); paint(); } };
}

/**
 * The games as tabs: emblem over name (VelvetGameTabs). games: ['klondike', …].
 * @returns {{el: HTMLElement, set(game): void}}
 */
export function gameTabs({ games, value, onChange, cb, label, names }) {
  const el = h('div.kv-tabs', { role: 'tablist', 'aria-label': label });
  const tabs = games.map((g) => {
    const b = h('button.kv-tab', { type: 'button', role: 'tab' }, emblem(g, 28), h('span.kv-tab-name', { text: names ? names[g] : g }));
    pressable(b, { onTap: () => { if (cur === g) return; feedback(cb, 'select'); set(g); onChange?.(g); } });
    b.addEventListener('keydown', (e) => {
      const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const rtl = getComputedStyle(el).direction === 'rtl';
      const i = games.indexOf(cur);
      const n = games[(i + (rtl ? -dir : dir) + games.length) % games.length];
      feedback(cb, 'select');
      set(n);
      onChange?.(n);
      tabs[games.indexOf(n)].focus();
    });
    el.append(b);
    return b;
  });
  let cur = value;
  const set = (g) => {
    cur = g;
    games.forEach((x, i) => {
      tabs[i].setAttribute('aria-selected', String(x === g));
      tabs[i].classList.toggle('kv-on', x === g);
      tabs[i].tabIndex = x === g ? 0 : -1;
    });
  };
  set(value);
  return { el, set, tabs };
}

/**
 * One settings row (VelvetRow): icon box, title and subtitle, and a trailing control.
 * stack: the control goes under the title (narrow rows, wide controls).
 */
export function row({ ic, title, sub, trailing, below, onTap, chevron, cb, cls = '' }) {
  const texts = h('span.kv-row-texts', {}, h('span.kv-row-title', { text: title }), sub ? h('span.kv-row-sub', { text: sub }) : null);
  const tag = onTap ? 'button.kv-row.kv-row-tap' : 'div.kv-row';
  const el = h(`${tag}${cls ? `.${cls}` : ''}`, onTap ? { type: 'button' } : {},
    ic ? iconBox(ic) : null, texts,
    trailing ? h('span.kv-row-trail', {}, trailing) : null,
    chevron ? icon('chev', { size: 18, stroke: 2, cls: 'kv-row-chev' }) : null);
  if (onTap) pressable(el, { onTap: () => { feedback(cb); onTap(); } });
  if (!below) return el;
  return h('div.kv-row-wrap', {}, el, h('div.kv-row-below', {}, below));
}

/** Rows on one panel, with hairlines that start after the icon column (VelvetGroup). */
export const group = (rows, cls = '') => h(`div.kv-panel.kv-group${cls ? `.${cls}` : ''}`, {}, rows);

/** The localized word for a game. */
export const gameName = (g) => t({ klondike: 'gameNameKlondike', freecell: 'gameNameFreeCell', spider: 'gameNameSpider' }[g] || g);
