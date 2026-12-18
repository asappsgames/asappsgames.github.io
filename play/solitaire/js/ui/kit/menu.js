/**
 * The Play menu (showVelvetPlayMenu): a small card that rises from the gold disc and
 * points at it, over the velvet scrim, with the disc lit above the scrim. The picked
 * row's action runs once the menu has closed. Rows that throw the deal away (New Game,
 * Restart) are quiet; a disabled row dims once.
 */
import { h, icon, pressable, feedback, t, svg, metrics } from './core.js';
import { iconBox } from './controls.js';
import { openLayer } from './layer.js';
import { fadeEdges } from './dialog.js';

/**
 * @param {HTMLElement} parent the stage
 * @param {{anchor: HTMLElement, items: Array<{icon: string, label: string, onSelect: Function, quiet?: boolean, enabled?: boolean, trailing?: string}>}} data
 *   anchor: the toolbar's gold disc (createGameChrome → toolbar.disc, or onMenu's argument)
 * @param {{onFeedback?: Function, onClose?: Function}} [cb]
 * @returns {{ el, close(index?): Promise, closed: Promise<number|null> }}
 */
export function openPlayMenu(parent, data, cb = {}) {
  const pr = parent.getBoundingClientRect();
  const ar = data.anchor.getBoundingClientRect();
  const m = metrics(pr.width, pr.height);
  const anchor = { left: ar.left - pr.left, top: ar.top - pr.top, width: ar.width, height: ar.height };
  const cx = anchor.left + anchor.width / 2;
  const width = m.tablet ? 360 : Math.min(330, pr.width - 48);
  const left = Math.min(Math.max(12, cx - width / 2), Math.max(12, pr.width - 12 - width));
  const gap = 14;
  const maxH = Math.max(120, anchor.top - gap - 12);

  const titleId = `kv-menu-${Math.random().toString(36).slice(2, 8)}`;
  const scroll = h('div.kv-menu-scroll');
  // a short stage (a phone on its side): shorter rows, and what still does not fit scrolls
  const compact = m.h < 420;
  const card = h(`div.kv-menu${compact ? '.kv-compact' : ''}`, {
    style: { left: `${left}px`, bottom: `${pr.height - anchor.top + gap}px`, width: `${width}px`, maxHeight: `${maxH}px`, transformOrigin: `${((cx - left) / width) * 100}% 100%`,
      '--kv-mrow-h': compact ? '46px' : m.tablet ? '62px' : '58px', '--kv-mrow-fs': compact ? '16px' : m.tablet ? '19px' : '18px' },
  }, h('span.kv-sr', { id: titleId, text: t('playMenuLabel') }), scroll);

  let layer;
  let picked = null;
  const close = (index = null) => {
    picked = index;
    data.anchor.setAttribute('aria-expanded', 'false');
    return layer.close(index);
  };

  data.items.forEach((it, i) => {
    if (i > 0) scroll.append(h('div.kv-mdiv', { 'aria-hidden': 'true' }));
    const enabled = it.enabled !== false;
    const quiet = it.quiet && enabled;
    const box = quiet ? h('span.kv-mrow-qbox', {}, icon(it.icon, { size: compact ? 18 : 20 })) : iconBox(it.icon, compact ? 32 : 38);
    const row = h(`button.kv-btn.kv-mrow${quiet ? '.kv-quiet' : ''}${enabled ? '' : '.kv-off'}`, { type: 'button', style: { '--kv-d': `${Math.round(Math.min(0.15 + 0.05 * i, 0.6) * 300)}ms` } },
      box, h('span.kv-mrow-label', { text: it.label }), it.trailing ? icon(it.trailing, { size: 20, stroke: 1.7, cls: 'kv-mrow-trail' }) : null);
    if (!enabled) row.setAttribute('aria-disabled', 'true');
    pressable(row, { onTap: () => { feedback(cb); close(i); } });
    scroll.append(row);
  });
  const cancel = h('button.kv-btn.kv-mcancel', { type: 'button', text: t('cancel'), style: { '--kv-d': `${Math.round(Math.min(0.15 + 0.05 * data.items.length, 0.6) * 300)}ms` } });
  pressable(cancel, { onTap: () => { feedback(cb); close(null); } });
  scroll.append(cancel);

  // the arrow under the card, pointing at the disc
  const arrow = svg('svg', { class: 'kv-menu-arrow', viewBox: '0 0 20 10', width: '20', height: '10', 'aria-hidden': 'true', style: `left:${cx - 10}px;top:${anchor.top - gap - 1}px` },
    svg('path', { d: 'M0 0L10 10L20 0Z', fill: 'var(--v4)' }),
    svg('path', { d: 'M0 0L10 10L20 0', fill: 'none', stroke: 'rgba(216,178,92,.8)', 'stroke-width': '1' }));
  // the disc stays lit above the scrim; a tap on it closes the menu
  const disc = h('button.kv-btn.kv-disc.kv-hot.kv-menu-disc', { type: 'button', tabindex: '-1', 'aria-hidden': 'true', 'aria-label': t('cancel'),
    style: { left: `${anchor.left}px`, top: `${anchor.top}px`, '--kv-disc': `${anchor.width}px` } }, icon('cards', { size: Math.round(anchor.width * 0.45), stroke: 1.8 }));
  pressable(disc, { onTap: () => close(null) });

  layer = openLayer(parent, { kind: 'menu', focusEl: card, labelledby: titleId, restore: data.anchor, onDismiss: () => close(null), outMs: 160 });
  layer.el.append(card, arrow, disc);
  fadeEdges(scroll);
  data.anchor.setAttribute('aria-expanded', 'true');
  const closed = layer.closed.then((v) => {
    cb.onClose?.();
    if (v != null) data.items[v]?.onSelect?.();
    return v;
  });
  return { el: layer.el, close: (i) => close(i ?? null).then(() => closed), closed };
}

