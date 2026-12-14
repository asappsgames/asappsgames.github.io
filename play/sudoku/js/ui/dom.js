/** Small DOM helpers and the line-art glyphs (the app's 24-unit icon grid). */

/** Creates an element: h('div.cls#id', {attr}, ...children). */
export function h(tag, attrs = {}, ...kids) {
  const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(tag);
  const el = document.createElement(m[1] || 'div');
  for (const part of (m[2] || '').match(/[.#][\w-]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1));
    else el.id = part.slice(1);
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

export const IMG = (name) => new URL(`../../img/${name}`, import.meta.url).href;

function gearPath() {
  let p = '';
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const pt = (r, d) => `${(12 + r * Math.cos(a + d)).toFixed(2)} ${(12 + r * Math.sin(a + d)).toFixed(2)}`;
    p += (k ? 'L' : 'M') + pt(6.3, -0.3) + 'L' + pt(8.7, -0.17) + 'L' + pt(8.7, 0.17) + 'L' + pt(6.3, 0.3);
  }
  return p + 'Z';
}

const GLYPHS = {
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  gear: `<path d="${gearPath()}"/><circle cx="12" cy="12" r="2.7"/>`,
  play: '<path d="M8.3 5.8v12.4l9.9-6.2z" fill="currentColor" stroke="none"/>',
  chev: '<path d="M7 10l5 5 5-5"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  home: '<path d="M4 11l8-7 8 7M6 9.5V20h12V9.5"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
};

/** An inline SVG glyph. */
export function glyph(name, { size, stroke = 2 } = {}) {
  const s = size ? ` width="${size}" height="${size}"` : '';
  return `<svg viewBox="0 0 24 24"${s} fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[name]}</svg>`;
}

/** The status-row glyphs (14-unit grid). */
export const STATUS = {
  bars: '<svg viewBox="0 0 14 14" aria-hidden="true"><g fill="currentColor"><rect x="3" y="10.5" width="2" height="2" rx=".4"/><rect x="6.5" y="7.5" width="2" height="5" rx=".4"/><rect x="10" y="3" width="2" height="9.5" rx=".4"/></g></svg>',
  star: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2l1.5 3.1 3.4.5-2.5 2.4.6 3.4L7 9.8 4 11.4l.6-3.4-2.5-2.4 3.4-.5z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  clock: '<svg viewBox="0 0 14 14" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><circle cx="7" cy="7" r="5.2"/><path d="M7 4.3V7l1.9 1.2"/></g></svg>',
  heart: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 11.8L2.6 7.4A2.6 2.6 0 0 1 7 3.9a2.6 2.6 0 0 1 4.4 3.5z" fill="var(--heart-fill, none)" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
};

export const LOCK = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2.4" y="5.3" width="7.2" height="5.4" rx="1.3" fill="currentColor"/><path d="M4 5.4V4a2 2 0 0 1 4 0v1.4" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';

/** mm:ss (or h:mm:ss past an hour), as the app's timer. */
export function clock(seconds) {
  const s = Math.max(0, seconds | 0);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const two = (n) => String(n).padStart(2, '0');
  return hh > 0 ? `${hh}:${two(mm)}:${two(ss)}` : `${two(mm)}:${two(ss)}`;
}

/** A thousands-grouped number in the page's language. */
export const num = (n, lang = 'en') => new Intl.NumberFormat(lang).format(n);

/**
 * Press feedback on pointerdown (never on release, so no tap feels dead),
 * with the app's two-stage hold (GamePressable): after `delay` (500 ms)
 * `arm()` decides — 'run' starts a `fill` (ms) whose progress 0→1 goes to
 * `progress(u)` and ends in `complete()`; 'consumed' swallows the release;
 * anything else leaves the release as a plain tap. A release before the
 * fill completes is the ordinary tap (and `cancel()` runs). `onPress(e)` runs
 * on every press and `onRelease()` whenever that press ends, however it ends.
 */
export function pressable(el, { onTap, hold, onPress, onRelease } = {}) {
  let armTimer = null;
  let raf = 0;
  let state = 'idle'; // idle | down | filling | held
  let pointer = null; // the pressing pointer
  let lastPointerUp = -1e9;
  const stopFill = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const reset = () => {
    if (armTimer) clearTimeout(armTimer);
    armTimer = null;
    stopFill();
    el.classList.remove('down');
  };
  const isInside = (e) => {
    const r = el.getBoundingClientRect();
    const inBox = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    // An enlarged hit area (a ::after reaching past the box) counts as the control too.
    return inBox || el.contains(document.elementFromPoint(e.clientX, e.clientY));
  };
  // A press must end even when the control misses its own events: a relayout that moves
  // it mid-press drops its pointer capture, and a hidden tab sends nothing at all.
  const winUp = (e) => {
    if (e.pointerId !== pointer) return;
    lastPointerUp = performance.now();
    release(isInside(e));
  };
  const winCancel = (e) => {
    if (e.pointerId === pointer) release(false);
  };
  const onHidden = () => {
    if (document.hidden) release(false);
  };
  const watch = (on) => {
    const m = on ? 'addEventListener' : 'removeEventListener';
    window[m]('pointerup', winUp);
    window[m]('pointercancel', winCancel);
    document[m]('visibilitychange', onHidden);
  };
  const release = (inside) => {
    if (state === 'idle') return;
    const was = state;
    state = 'idle';
    pointer = null;
    watch(false);
    reset();
    onRelease?.();
    if (was === 'filling') {
      hold.cancel?.();
      if (inside) onTap?.();
    } else if (was === 'down' && inside) {
      onTap?.();
    }
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || el.disabled) return;
    release(false); // a second finger on the same control starts over
    state = 'down';
    pointer = e.pointerId;
    watch(true);
    el.classList.add('down');
    try { el.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    onPress?.(e);
    if (!hold) return;
    armTimer = setTimeout(() => {
      armTimer = null;
      if (state !== 'down') return;
      const answer = hold.arm ? hold.arm() : 'run';
      if (answer === 'consumed') {
        state = 'held';
        el.classList.remove('down');
        return;
      }
      if (answer !== 'run') return;
      state = 'filling';
      const t0 = performance.now();
      const step = (now) => {
        if (state !== 'filling') return;
        const u = Math.min(1, (now - t0) / (hold.fill || 1000));
        hold.progress?.(u);
        if (u >= 1) {
          raf = 0;
          state = 'held';
          el.classList.remove('down');
          hold.complete?.();
          return;
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, hold.delay ?? 500);
  });
  el.addEventListener('pointerup', (e) => {
    lastPointerUp = performance.now();
    release(isInside(e));
  });
  el.addEventListener('pointercancel', () => release(false));
  el.addEventListener('lostpointercapture', () => release(false));
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  // A held Enter / Space must not repeat the press (each repeat would be a click).
  el.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.repeat) e.preventDefault();
  });
  // A click that no pointer press produced — Enter / Space on a focused button, or a
  // screen reader / switch control activating it — is a tap too. (The click that
  // follows a pointer press is ignored: the press already acted.)
  el.addEventListener('click', (e) => {
    if (performance.now() - lastPointerUp < 700) return;
    if (el.disabled) return;
    e.preventDefault();
    onTap?.();
  });
}
