/**
 * The one overlay layer every popup, sheet, menu, screen and the Victory panel uses:
 * it covers its parent (the stage), moves focus in, traps Tab, closes on Escape when
 * allowed, makes the rest of the parent inert while open, and gives focus back to the
 * opener when it closes. Layers stack: only the top one hears Escape and Tab.
 */
import { h, settle, reduced, nextFrame } from './core.js';

/** Open layers, oldest first (the kit's own bookkeeping, not app state). */
const stack = [];

const Z = { screen: 40, sheet: 50, dialog: 52, menu: 50, victory: 60 };

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

function onKey(e) {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (e.key === 'Escape') {
    if (top.dismissible) {
      e.preventDefault();
      e.stopPropagation();
      top.dismiss();
    }
    return;
  }
  if (e.key !== 'Tab') return;
  const f = [...top.el.querySelectorAll(FOCUSABLE)].filter((x) => !x.disabled && x.tabIndex >= 0 && !x.closest('[inert]') && x.getClientRects().length > 0);
  if (!f.length) {
    e.preventDefault();
    return;
  }
  const first = f[0];
  const last = f[f.length - 1];
  const at = document.activeElement;
  const inside = top.el.contains(at);
  if (e.shiftKey && (at === first || !inside || at === top.focusEl)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (at === last || !inside)) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * Opens a layer in `parent`.
 * @param {HTMLElement} parent the stage (inside .sol, positioned)
 * @param {object} o
 * @param {'screen'|'sheet'|'dialog'|'menu'|'victory'} o.kind
 * @param {string} [o.cls] extra class on the layer
 * @param {boolean} [o.scrim=true] a velvet scrim under the content (tap = dismiss when dismissible)
 * @param {number} [o.scrimAlpha=.62]
 * @param {boolean} [o.dismissible=true] Escape and the scrim close it
 * @param {HTMLElement} [o.focusEl] the element that takes focus (gets role/aria; default: the layer)
 * @param {string} [o.label] aria-label (when there is no labelledby)
 * @param {string} [o.labelledby]
 * @param {(value: any) => void} [o.onDismiss] called with null when dismissed by Escape / scrim
 * @param {HTMLElement} [o.restore] where focus returns on close (default: the focused element)
 * @param {number} [o.outMs] how long the exit takes
 */
export function openLayer(parent, o) {
  // focus goes back to the opener when this closes: the given one (a click on a button does
  // not focus it in Safari), else whatever had it
  const restore = o.restore || document.activeElement;
  // a layer opened while others are open stacks above all of them (Settings from an open
  // sheet, Statistics over Settings), whatever its kind's usual place
  const below = stack.filter((e) => e.el.parentElement === parent).map((e) => Number(e.el.style.zIndex) || 0);
  const z = Math.max(o.z ?? Z[o.kind] ?? 50, below.length ? Math.max(...below) + 1 : 0);
  const layer = h(`div.kv-layer.kv-layer-${o.kind}${o.cls ? `.${o.cls}` : ''}`, { style: { zIndex: String(z) } });
  if (reduced(parent)) layer.classList.add('kv-still');
  const scrim = o.scrim === false ? null : h('div.kv-scrim', { style: { '--kv-scrim': String(o.scrimAlpha ?? 0.62) } });
  if (scrim) layer.append(scrim);
  const focusEl = o.focusEl || layer;
  focusEl.setAttribute('role', o.role || 'dialog');
  focusEl.setAttribute('aria-modal', 'true');
  if (o.labelledby) focusEl.setAttribute('aria-labelledby', o.labelledby);
  else if (o.label) focusEl.setAttribute('aria-label', o.label);
  focusEl.tabIndex = -1;

  // the rest of the stage cannot be reached while this is open
  const madeInert = [];
  for (const kid of parent.children) {
    // the live region (createFloaters) stays outside the inert set: toasts are still announced
    if (!kid.inert && !kid.classList.contains('kv-livezone')) {
      kid.inert = true;
      madeInert.push(kid);
    }
  }
  parent.append(layer);
  // a held Undo / Redo must not keep repeating under a popup
  document.dispatchEvent(new CustomEvent('kv:layeropen'));

  let closing = null;
  let resolveClosed;
  const closed = new Promise((r) => { resolveClosed = r; });
  const entry = {
    el: layer,
    focusEl,
    dismissible: o.dismissible !== false,
    dismiss: () => { o.onDismiss ? o.onDismiss(null) : ctrl.close(null); },
  };
  stack.push(entry);
  if (stack.length === 1) document.addEventListener('keydown', onKey, true);
  if (scrim && entry.dismissible) scrim.addEventListener('click', () => entry.dismiss());

  const ctrl = {
    el: layer,
    scrim,
    closed,
    /** Plays `beforeOut` (the content's own exit), fades the layer, removes it. */
    close(value = null, { beforeOut } = {}) {
      if (closing) return closing;
      closing = (async () => {
        const i = stack.indexOf(entry);
        if (i >= 0) stack.splice(i, 1);
        if (!stack.length) document.removeEventListener('keydown', onKey, true);
        layer.classList.add('kv-out');
        layer.style.pointerEvents = 'none';
        await Promise.all([beforeOut?.(), scrim ? settle(scrim, o.outMs ?? 200) : null]);
        layer.remove();
        for (const kid of madeInert) kid.inert = false;
        if (restore && restore.isConnected && typeof restore.focus === 'function') restore.focus({ preventScroll: true });
        resolveClosed(value);
        return value;
      })();
      return closing;
    },
    /** Puts focus inside (the dialog itself: announced, no ring on a button nobody chose). */
    async focus() {
      await nextFrame();
      if (layer.isConnected) focusEl.focus({ preventScroll: true });
    },
  };
  requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('kv-in')));
  ctrl.focus();
  return ctrl;
}

/** True while any kit layer is open (e.g. stop a held Undo when a popup appears). */
export const layerOpen = () => stack.length > 0;
