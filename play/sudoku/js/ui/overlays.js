/**
 * Overlays in the app's Platinum dialog kit (dialog_shell.dart): one layer
 * at a time — a centred dialog card or a bottom sheet over a scrim — plus
 * the message pill, points pop-ups, bonus banners and the win confetti.
 * Focus moves into the overlay and back out; Escape closes when the
 * overlay allows it.
 */
import { h, IMG, pressable } from './dom.js';

let current = null;

/** Closes the open overlay (animated). */
export function closeOverlay() {
  const cur = current;
  if (!cur) return Promise.resolve();
  current = null;
  cur.layer.classList.add('out');
  document.removeEventListener('keydown', cur.onKey, true);
  setPageInert(false);
  return new Promise((done) => {
    setTimeout(() => {
      cur.layer.remove();
      cur.restore?.focus?.({ preventScroll: true });
      cur.onClose?.();
      done();
    }, 180);
  });
}

export const overlayOpen = () => current !== null;

/** The page behind an overlay can't be reached by Tab or a screen reader. */
function setPageInert(on) {
  for (const sel of ['header.site-head', '.sbar', 'main', 'footer']) {
    const el = document.querySelector(sel);
    if (el) el.inert = on;
  }
}

function open(card, { bottom = false, dismiss = null, label = '' } = {}) {
  const restore = current ? current.restore : document.activeElement;
  if (current) {
    current.layer.remove();
    document.removeEventListener('keydown', current.onKey, true);
  }
  const scrim = h('div.scrim');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  if (!card.hasAttribute('aria-labelledby')) card.setAttribute('aria-label', label);
  const layer = h(`div.layer${bottom ? '.bottom' : ''}`, {}, scrim, card);
  const onKey = (e) => {
    if (e.key === 'Escape' && dismiss) {
      e.preventDefault();
      dismiss();
    } else if (e.key === 'Tab') {
      // Keep focus inside: wrap at both ends, and from the card itself or anywhere outside.
      const f = [...card.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) {
        e.preventDefault();
        return;
      }
      const first = f[0];
      const last = f[f.length - 1];
      const at = document.activeElement;
      const inside = f.includes(at);
      if (e.shiftKey && (at === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  if (dismiss) scrim.addEventListener('click', dismiss);
  document.addEventListener('keydown', onKey, true);
  document.querySelector('.sdk').append(layer);
  setPageInert(true);
  current = { layer, onKey, restore };
  // Focus the card itself: screen readers announce the dialog and Tab reaches its
  // buttons, without a focus ring appearing on a button the player didn't pick.
  card.tabIndex = -1;
  setTimeout(() => card.focus({ preventScroll: true }), 60);
  return current;
}

/** A button that reacts on press (scale) and acts on release. */
export function button(cls, label, onClick, attrs = {}) {
  const b = h(`button.${cls}`, { type: 'button', ...attrs }, label);
  pressable(b, { onTap: onClick });
  return b;
}

/** Store badges, linking to the smart redirect (one link for both stores). */
export function storeBadges(t, { size = 40 } = {}) {
  const as = h('a', { href: 'https://apps.apple.com/us/app/sudoku-no-pop-up-ads/id1624437334', target: '_blank', rel: 'noopener', 'aria-label': t('webBadgeAppStore') },
    h('img.badge-as', { src: IMG('app-store.webp'), alt: t('webBadgeAppStore'), width: Math.round(size * 2.99), height: size, style: { height: `${size}px` } }));
  const gp = h('a', { href: 'https://play.google.com/store/apps/details?id=com.ASAppsGamesAU.sudoku', target: '_blank', rel: 'noopener', 'aria-label': t('webBadgeGooglePlay') },
    h('img.badge-gp', { src: IMG('google-play.webp'), alt: t('webBadgeGooglePlay'), width: Math.round(size * 3.36), height: size, style: { height: `${size}px` } }));
  return h('div.stores', {}, as, gp);
}

/** The QR code that opens /get/sudoku/ (sends each phone to its store). */
export const qrImage = (alt) => h('img', { src: IMG('qr-get-sudoku.svg'), alt, width: 124, height: 124 });

/**
 * A dialog card.
 * @param {object} o art, artW, ribbon, heading, title, body, mid (Node[]), sec/prim ({label, onClick}),
 *   text ({label, onClick}), foot (Node), dismiss (fn | null), label
 */
export function dialog(o) {
  const kids = [];
  if (o.art) {
    kids.push(
      h('div.dart', { style: { '--art-w': `${o.artW || 84}px` } }, h('img', { src: IMG(o.art), alt: '', width: o.artW || 84, height: o.artW || 84 }), o.ribbon ? h('div.ribbon', {}, o.ribbon) : null),
    );
  }
  if (o.heading) kids.push(h('div.whead', {}, o.heading));
  if (o.title) kids.push(h('div.dtit', { id: 'dlg-title' }, o.title));
  if (o.body) kids.push(h('div.dbody', {}, o.body));
  if (o.mid) kids.push(...[].concat(o.mid));
  if (o.prim || o.sec) {
    kids.push(
      h(`div.btns${o.sec && o.prim ? '' : '.one'}`, {},
        o.sec ? button('bsec', o.sec.label, o.sec.onClick) : null,
        o.prim ? button('bpri', o.prim.label, o.prim.onClick) : null),
    );
  }
  if (o.text) kids.push(button('btxt', o.text.label, o.text.onClick));
  if (o.foot) kids.push(o.foot);
  const card = h('div.dlg', { 'aria-labelledby': o.title ? 'dlg-title' : null }, ...kids);
  return open(card, { dismiss: o.dismiss || null, label: o.label || o.title || o.heading || '' });
}

/** A bottom sheet (level picker, settings, calendar). */
export function sheet({ eye, children, dismiss, label }) {
  const card = h('div.sheet', {}, h('div.grab'), eye ? h('div.eye', {}, eye) : null, ...children);
  return open(card, { bottom: true, dismiss, label: label || eye || '' });
}

/** Score tiles ([[label, value, best?]]). */
export function tiles(rows) {
  return h('div.tiles', { style: { gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` } },
    ...rows.map(([l, v, best]) => h(`div.tile${best ? '.best' : ''}`, {}, h('span', {}, l), h('b', {}, v))));
}

// ─── message pill ───────────────────────────────────────────────────

let pillTimer = null;
/**
 * Shows the transient message pill (the app's state-managed banner with a
 * resettable timer — never a toast stack).
 */
export function showMessage(host, text, { error = false, ms = 2000, action = null } = {}) {
  clearTimeout(pillTimer);
  host.replaceChildren();
  const pill = h(`div.pill${error ? '.err' : ''}`, {}, h('span', {}, text));
  if (action) pill.append(button('pill-act', action.label, action.onClick));
  host.append(pill);
  pillTimer = setTimeout(() => {
    pill.classList.add('out');
    setTimeout(() => pill.remove(), 200);
  }, ms);
}
export function hideMessage(host) {
  clearTimeout(pillTimer);
  host.replaceChildren();
}

/** "+120" rising over a cell. */
export function pointsPopup(host, x, y, text) {
  const p = h('div.pts', { style: { left: `${x}px`, top: `${y}px` } }, text);
  host.append(p);
  setTimeout(() => p.remove(), 950);
}

/** A bonus banner over the board ("Lightning Speed!  +50"). */
export function bonusBanner(host, title, sub) {
  const b = h('div.bonus', {}, h('b', {}, title), sub ? h('span', {}, sub) : null);
  host.append(b);
  setTimeout(() => b.remove(), 1650);
}

// ─── confetti (the app's ribbon popper, simplified) ─────────────────

export function confetti() {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const W = innerWidth;
  const H = innerHeight;
  const host = h('div.confetti');
  document.querySelector('.sdk').append(host);
  // The theme's accent family (the app's popper uses the theme accent).
  const css = getComputedStyle(document.body);
  const cols = [css.getPropertyValue('--acc').trim() || '#1E90FF', css.getPropertyValue('--deep').trim() || '#1873CC', css.getPropertyValue('--acc-ink').trim() || '#78B6FF'];
  let seed = 7;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const parts = [];
  for (let i = 0; i < 28; i++) {
    const L = i % 2 === 0;
    const foil = i % 4 === 3;
    const el = h('i', {
      style: {
        width: `${foil ? 6.5 : 4.5}px`, height: `${foil ? 12 : 18}px`, left: `${L ? -4 : W + 4}px`, top: `${H * 0.72}px`, opacity: '0',
        background: foil ? 'linear-gradient(90deg,#B8862A,#F2C14E 30%,#FFE9A8 48%,#F2C14E 64%,#A87A22)' : cols[i % 3],
      },
    });
    host.append(el);
    parts.push({ el, L, ang: ((66 + (rnd() * 18 - 9)) * Math.PI) / 180, v: (950 + rnd() * 380) * Math.min(1, W / 520 + 0.2), d: 220 + rnd() * 140, life: 2500 + rnd() * 400, spin: (rnd() * 2 - 1) * 540 });
  }
  const g = 760;
  const k = 3.3;
  const t0 = performance.now();
  const frame = (now) => {
    const t = now - t0;
    let alive = false;
    for (const p of parts) {
      const tau = (t - p.d) / 1000;
      if (tau <= 0) {
        alive = true;
        continue;
      }
      const vx = p.v * Math.cos(p.ang) * (p.L ? 1 : -1);
      const vy = p.v * Math.sin(p.ang);
      const e = (1 - Math.exp(-k * tau)) / k;
      const x = vx * e;
      const y = -(vy + g / k) * e + (g * tau) / k;
      const lu = (tau * 1000) / p.life;
      const op = lu < 0.02 ? lu / 0.02 : lu > 0.8 ? Math.max(0, 1 - (lu - 0.8) / 0.2) : 1;
      if (lu < 1) alive = true;
      p.el.style.opacity = op.toFixed(3);
      p.el.style.transform = `translate(${x}px, ${y}px) rotate(${tau * p.spin}deg)`;
    }
    if (alive) requestAnimationFrame(frame);
    else host.remove();
  };
  requestAnimationFrame(frame);
}
