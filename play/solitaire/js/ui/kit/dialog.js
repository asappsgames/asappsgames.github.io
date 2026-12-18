/**
 * Popups (velvet_overlays.dart): VelvetDialog over the velvet scrim, crowned by the crest,
 * a gold-foil title that shrinks so no word splits (never under 20), the body, and the
 * actions (one gold or ruby, then quieter ones). When the room is short the title and the
 * buttons stay in view and only the body scrolls, its edges fading.
 */
import { h, textWidth, titleFont } from './core.js';
import { crest, foil, goldButton, rubyButton, velvetButton, textButton } from './controls.js';
import { openLayer } from './layer.js';

/** The widest word of `text` in Rozha One at `size` px (a no-break space joins words). */
function widestWord(text, size) {
  let w = 0;
  for (const word of String(text).split(/[^\S\u00A0]+/)) if (word) w = Math.max(w, textWidth(word, titleFont(size)));
  return w;
}

/** Sets a foil title's size so its widest word fits `room` (VelvetDialog / velvetTitleFloor). */
export function fitTitle(el, text, size, floor = 20) {
  const room = el.parentElement?.clientWidth || el.clientWidth;
  if (!room) return;
  const widest = widestWord(text, size);
  const s = widest <= room ? size : Math.max(floor, Math.min(size, (size * 0.97 * room) / widest));
  el.style.fontSize = `${s}px`;
}

/** Keeps a scrolling area's edge fades in step with where it is (VelvetFadeScroll). */
export function fadeEdges(scroller) {
  scroller.classList.add('kv-fadeedge');
  const upd = () => {
    scroller.classList.toggle('kv-above', scroller.scrollTop > 0.5);
    scroller.classList.toggle('kv-below', scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 0.5);
  };
  scroller.addEventListener('scroll', upd, { passive: true });
  new ResizeObserver(upd).observe(scroller);
  upd();
  return upd;
}

/**
 * A card with the crest, eyebrow, title, body and actions (VelvetDialog) — not yet shown.
 * @returns {{ card: HTMLElement, dlg: HTMLElement, body: HTMLElement|null, title: HTMLElement, titleId: string, fit(room: number): void }}
 */
export function dialogCard({ crestIcon, crestEl, eyebrow, title, body, actions = [], titleSize = 30, cls = '' }) {
  const titleId = `kv-dlg-${Math.random().toString(36).slice(2, 8)}`;
  const titleEl = foil(title, { size: titleSize, tag: 'h2', id: titleId, cls: 'kv-card-title' });
  titleEl.style.margin = '0';
  const head = h('div.kv-card-head', {}, eyebrow ? h('div.kv-card-eyebrow', { text: eyebrow }) : null, titleEl);
  let bodyEl = null;
  if (body != null) bodyEl = h('div.kv-card-body', {}, body instanceof Node ? body : String(body));
  const acts = actions.length ? h('div.kv-card-actions', {}, actions) : null;
  // the title and the body: what scrolls when even the body alone has no room (pinActions)
  const main = h('div.kv-card-main', {}, head, bodyEl);
  const card = h('div.kv-card', {}, main, acts);
  const hasCrest = !!(crestIcon || crestEl);
  const dlg = h(`div.kv-dlg${hasCrest ? '.kv-has-crest' : ''}${cls ? `.${cls}` : ''}`, {}, hasCrest ? (crestEl || crest(crestIcon)) : null, card);
  let bodyFader = null;
  let mainFader = null;
  return {
    card, dlg, body: bodyEl, title: titleEl, titleId,
    /**
     * Fits the popup into `room` px, the buttons always in view (VelvetDialog's fits): all of it;
     * else the title and buttons stay and the body scrolls (pinHead); else only the buttons stay
     * and the title scrolls with the body (pinActions). A short room (< 360, a phone on its side)
     * first takes the compact card: smaller crest and title, tighter gaps, buttons side by side.
     */
    fit(room, { wide = false } = {}) {
      const compact = room < 360;
      dlg.classList.toggle('kv-compact', compact);
      dlg.classList.toggle('kv-acts-row', compact && wide && actions.length === 2);
      const size = compact ? Math.min(titleSize, 24) : titleSize;
      titleEl.style.fontSize = `${size}px`;
      fitTitle(titleEl, title, size);
      bodyEl?.classList.remove('kv-scroll');
      if (bodyEl) bodyEl.style.maxHeight = '';
      main.classList.remove('kv-scroll');
      card.style.height = '';
      // layout sizes (offsetHeight): the card is still scaled while it arrives
      const total = dlg.offsetHeight;
      if (total <= room) return;
      const over = total - room;
      const minBody = compact ? 48 : 72;
      if (bodyEl && bodyEl.offsetHeight - over >= minBody) {
        bodyEl.classList.add('kv-scroll');
        bodyEl.style.maxHeight = `${bodyEl.offsetHeight - over}px`;
        bodyFader ||= fadeEdges(bodyEl);
        bodyFader();
        return;
      }
      card.style.height = `${Math.max(120, card.offsetHeight - over)}px`;
      main.classList.add('kv-scroll');
      mainFader ||= fadeEdges(main);
      mainFader();
    },
  };
}

/**
 * Opens a popup.
 * @param {HTMLElement} parent the stage
 * @param {object} o
 * @param {string} [o.crest] the crest's icon name (VIcon), e.g. 'refresh', 'school'
 * @param {string} [o.eyebrow]
 * @param {string} o.title ready text
 * @param {string|Node} [o.body] ready text ("\n" breaks lines) or a node
 * @param {Array<{label: string, kind?: 'gold'|'ruby'|'velvet'|'text', icon?: string, value?: any}>} [o.actions]
 * @param {boolean} [o.dismissible=true] Escape and a tap beside it close it (value null)
 * @param {number} [o.titleSize=30]
 * @param {{onFeedback?: Function}} [cb]
 * @returns {{ el, close(value?): Promise, closed: Promise<any> }}
 */
export function openDialog(parent, o, cb = {}) {
  let ctrl;
  const make = (a) => {
    const p = { label: a.label, icon: a.icon, cb, onTap: () => ctrl.close(a.value ?? a.label) };
    const kind = a.kind || 'gold';
    const b = kind === 'ruby' ? rubyButton(p) : kind === 'velvet' ? velvetButton(p) : kind === 'text' ? textButton(p) : goldButton(p);
    if (kind === 'text') b.classList.add('kv-center');
    return b;
  };
  const c = dialogCard({ crestIcon: o.crest, eyebrow: o.eyebrow, title: o.title, body: o.body, actions: (o.actions || []).map(make), titleSize: o.titleSize || 30 });
  const center = h('div.kv-dlg-center', {}, c.dlg);
  const wrap = h('div.kv-dlg-wrap', {}, center);
  const layer = openLayer(parent, { kind: 'dialog', focusEl: c.card, labelledby: c.titleId, dismissible: o.dismissible !== false, onDismiss: () => ctrl.close(null), outMs: 160 });
  layer.el.append(wrap);
  // a tap beside the card (on the wrap, not the scrim under it) dismisses too
  wrap.addEventListener('click', (e) => { if (e.target === wrap && o.dismissible !== false) ctrl.close(null); });
  const fit = () => c.fit(wrap.clientHeight - (wrap.clientHeight < 392 ? 16 : 32), { wide: parent.clientWidth > parent.clientHeight });
  const tablet = Math.min(parent.clientWidth, parent.clientHeight) >= 600;
  center.style.setProperty('--kv-dlg-max', tablet ? '440px' : '400px');
  requestAnimationFrame(fit);
  document.fonts?.ready.then(() => layer.el.isConnected && fit());
  const ro = new ResizeObserver(fit);
  ro.observe(wrap);
  ctrl = {
    el: layer.el,
    closed: layer.closed.then((v) => { ro.disconnect(); return v; }),
    close: (v = null) => layer.close(v),
  };
  return ctrl;
}

/**
 * A yes / no popup (showVelvetConfirm). Resolves true only when confirmed; Cancel, Escape and
 * a tap beside it are false. destructive (default) makes the confirm button ruby.
 * @param {HTMLElement} parent
 * @param {{title: string, message: string, confirmLabel: string, cancelLabel: string, destructive?: boolean, crest?: string}} o
 * @param {{onFeedback?: Function}} [cb]
 * @returns {Promise<boolean>}
 */
export function confirmDialog(parent, o, cb = {}) {
  const d = openDialog(parent, {
    crest: o.crest, title: o.title, body: o.message,
    actions: [{ label: o.confirmLabel, kind: o.destructive === false ? 'gold' : 'ruby', value: true }, { label: o.cancelLabel, kind: 'text', value: false }],
  }, cb);
  return d.closed.then((v) => v === true);
}
