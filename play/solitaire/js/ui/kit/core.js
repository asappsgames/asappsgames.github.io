/**
 * Velvet Crown kit: the shared basics. DOM building, the app's line icons (one
 * inline sprite), press feedback (PressableScale: down on pointerdown, 90 ms),
 * hold-to-repeat, motion (the app's AppCurves, Reduce Motion), formats, sharing.
 */
import { t, i18n } from '../i18n.js';

export { t };

/** URL of a file under play/solitaire/ (this module is play/solitaire/js/ui/kit/core.js). */
export const ASSET = (path) => new URL(`../../../${path}`, import.meta.url).href;
/** URL of a Velvet art file (img/velvet/). */
export const ART = (name) => ASSET(`img/velvet/${name}`);

/** The app store pages, and the QR code that opens /get/solitaire/ (each phone to its store). */
export const STORE = Object.freeze({
  appStore: 'https://apps.apple.com/us/app/solitaire-freecell-spider/id6764765081',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.ASAppsGamesAU.solitaire',
  qr: ASSET('img/qr-get-solitaire.svg'),
  appStoreBadge: ASSET('img/app-store.webp'),
  googlePlayBadge: ASSET('img/google-play.webp'),
});

/** The three games, in the app's order on Home (Klondike, FreeCell, Spider). */
export const GAMES = Object.freeze(['klondike', 'freecell', 'spider']);
/** ARB key of each game's name. */
export const GAME_NAME = Object.freeze({ klondike: 'gameNameKlondike', freecell: 'gameNameFreeCell', spider: 'gameNameSpider' });

/** Creates an element: h('div.cls#id', {attr}, ...children). Same helper as the web Sudoku's dom.js. */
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
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) {
        if (p.startsWith('--')) el.style.setProperty(p, val);
        else el.style[p] = val;
      }
    } else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Creates an SVG element with attributes. */
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const kid of kids.flat()) if (kid) el.append(kid);
  return el;
}

/* ------------------------------------------------------------------ icons --
 * The app's Velvet Crown line icons (lib/ui/velvet/velvet_icons.dart is generated
 * from these same mockup paths: design/velvet-crown/mockup engine.js, kit.js and
 * screens_*.js), 24-unit viewBox, round caps and joins. Names are the app's VIcon names.
 */
const PATHS = {
  home: 'M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z',
  cards: 'M6.5 5h8a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 5 18.5v-12A1.5 1.5 0 0 1 6.5 5zM16 7.2l2.9.8a1.5 1.5 0 0 1 1 1.8L17.2 20',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  back: 'M15 5l-7 7 7 7',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3',
  volume: 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  swap: 'M7.5 16.5H3.5l3.5 3.5M3.5 16.5h13M16.5 7.5h4L17 4M20.5 7.5h-13',
  speed: 'M12 14.5l4-4.5M4 18a9 9 0 1 1 16 0',
  palette: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1 0-.8.7-1.4 1.5-1.4H16a5 5 0 0 0 5-5c0-4.4-4-8-9-8zM7.5 11.5h.01M9.5 7.5h.01M14.5 7.5h.01M17.5 11.5h.01',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8z',
  chev: 'M9 6l6 6-6 6',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  play: 'M8 5.5v13l10.5-6.5z',
  calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M9.5 2.5h5',
  flame: 'M12 21.5c4 0 7-2.8 7-6.8 0-3-2-5.4-3.5-6.9-.3 1.9-1.4 2.9-2.5 2.9.5-3-1-6-4-7.7 0 3-5 5.8-5 11.7 0 4 3 6.8 8 6.8z',
  check: 'M5 12.5l4.5 4.5L19 7',
  moves: 'M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5',
  medal: 'M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 9.8 5.5 3h4l2.5 5M15.5 9.8 18.5 3h-4L12 8M12 12.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z',
  close: 'M6 6l12 12M18 6 6 18',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  plus: 'M12 5v14M5 12h14',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.8-2.5 2.3-2.5 3.8M12 17h.01',
  pause: 'M8 5v14M16 5v14',
  share: 'M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6',
  wand: 'M4 20 15 9M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.7 1.3L21 13l-1.3.7L19 15l-.7-1.3L17 13l1.3-.7z',
  hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4.5a1.5 1.5 0 0 1 3 0v6M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5c0 4-2.5 7-6.5 7-3 0-4.5-1.5-6-4L3 13.5a1.5 1.5 0 0 1 2.5-1.6L8 15',
  bolt: 'M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z',
  layers: 'M12 3.5 3 8.5l9 5 9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5',
  playc: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 8.5v7l5.5-3.5z',
  school: 'M2.5 9.5 12 5l9.5 4.5L12 14zM6.5 11.6V16c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3v-4.4M21.5 9.5v5.5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  deck: 'M9.5 3.5h8A1.5 1.5 0 0 1 19 5v12a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 8 17V5a1.5 1.5 0 0 1 1.5-1.5zM5 6.5v12a2 2 0 0 0 2 2h8M13.5 8l2.2 3-2.2 3-2.2-3z',
  pct2: 'M19 5 5 19M7 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  hourglass: 'M6.5 3h11M6.5 21h11M8 3v2.5c0 2.5 4 4 4 6.5 0-2.5 4-4 4-6.5V3M8 21v-2.5c0-2.5 4-4 4-6.5 0 2.5 4 4 4 6.5V21',
  replay: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  ok: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.3l2.8 2.8 5.4-5.6',
  addcard: 'M7.5 3.5h9a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM12 9v6M9 12h6',
  cell: 'M4 8.5V5a1 1 0 0 1 1-1h3.5M15.5 4H19a1 1 0 0 1 1 1v3.5M20 15.5V19a1 1 0 0 1-1 1h-3.5M8.5 20H5a1 1 0 0 1-1-1v-3.5',
  grid2: 'M5 4.5h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5zM14 4.5h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5zM5 13.5h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5v-5a.5.5 0 0 1 .5-.5zM14 13.5h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5v-5a.5.5 0 0 1 .5-.5z',
  layers2: 'M12 3.5 21 8l-9 4.5L3 8zM3 12l9 4.5 9-4.5M3 16l9 4.5 9-4.5',
  swapv: 'M8 20V4M4.5 7.5 8 4l3.5 3.5M16 4v16M12.5 16.5 16 20l3.5-3.5',
  tune: 'M4 7h7M17 7h3M14 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM4 17h3M13 17h7M10 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  crown: 'M3 8.5l4.5 4L12 5l4.5 7.5L21 8.5 19 18H5z',
};
/** Icons that point along the reading direction (VelvetIcon.directional): they mirror in RTL. */
const DIRECTIONAL = new Set(['back', 'chev', 'ext', 'undo', 'redo', 'trend']);

let spriteDone = false;
/** Puts the icon sprite in the document once (an invisible <svg> of <symbol>s). */
function ensureSprite() {
  if (spriteDone || typeof document === 'undefined') return;
  spriteDone = true;
  const defs = svg('defs');
  for (const [name, d] of Object.entries(PATHS)) {
    defs.append(svg('symbol', { id: `kv-i-${name}`, viewBox: '0 0 24 24', overflow: 'visible' }, svg('path', { d })));
  }
  const sprite = svg('svg', { 'aria-hidden': 'true', focusable: 'false', width: '0', height: '0', style: 'position:absolute;width:0;height:0;overflow:hidden' }, defs);
  sprite.id = 'kv-icon-sprite';
  (document.body || document.documentElement).append(sprite);
}

/**
 * One of the app's line icons.
 * @param {string} name VIcon name (home, bulb, cards, undo, redo, …)
 * @param {{size?: number, stroke?: number, fill?: boolean, cls?: string, mirror?: boolean}} [o]
 *   mirror: flip in right-to-left pages (default: the app's rule, arrows only); false keeps it.
 */
export function icon(name, { size = 22, stroke = 1.6, fill = false, cls = '', mirror } = {}) {
  ensureSprite();
  const m = mirror ?? DIRECTIONAL.has(name);
  return svg('svg', {
    class: `kv-ic${fill ? ' kv-fill' : ''}${m ? ' kv-mirror' : ''}${cls ? ` ${cls}` : ''}`,
    viewBox: '0 0 24 24', width: size, height: size, 'stroke-width': stroke, 'aria-hidden': 'true', focusable: 'false',
  }, svg('use', { href: `#kv-i-${name}` }));
}

/* ---------------------------------------------------------------- suits --
 * The app's SuitGlyph shapes (lib/ui/widgets/suit_glyph.dart, a 100-unit box): the Unicode
 * suits come from colour-emoji fonts on phones and ignore the text colour.
 */
const SUIT_D = {
  spade: 'M50 3C31 26 7 40 7 60c0 14 10 22 22 22 8 0 15-4 18-11 0 12-4 21-12 26h30c-8-5-12-14-12-26 3 7 10 11 18 11 12 0 22-8 22-22 0-20-24-34-43-57z',
  heart: 'M50 30C50 17 39 8 28 8 13 8 5 20 5 32c0 23 25 39 45 62 20-23 45-39 45-62 0-12-8-24-23-24-11 0-22 9-22 22z',
  diamond: 'M50 2Q66 28 88 50 66 72 50 98 34 72 12 50 34 28 50 2z',
  club: 'M50 4a23 23 0 1 0 0 46 23 23 0 1 0 0-46zM28 36a23 23 0 1 0 0 46 23 23 0 1 0 0-46zM72 36a23 23 0 1 0 0 46 23 23 0 1 0 0-46zM46 62c0 17-4 29-12 35h32c-8-6-12-18-12-35z',
};
/** Unicode suit → glyph name. */
export const SUIT_OF = { '♠': 'spade', '♥': 'heart', '♦': 'diamond', '♣': 'club' };
/** A suit glyph (fill = currentColor unless a colour is given). */
export function suit(kind, { size = 12, color, cls = '' } = {}) {
  return svg('svg', { class: `kv-suit${cls ? ` ${cls}` : ''}`, viewBox: '0 0 100 100', width: size, height: size, 'aria-hidden': 'true', focusable: 'false', fill: color || 'currentColor' },
    svg('path', { d: SUIT_D[kind], 'fill-rule': 'nonzero' }));
}
export const isRedSuit = (kind) => kind === 'heart' || kind === 'diamond';

/* ---------------------------------------------------------------- motion -- */

/** The app's Reduce Motion: the OS setting, or data-motion="reduce" on an ancestor (the .sol root). */
export function reduced(el) {
  if (el?.closest?.('[data-motion="reduce"]')) return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A cubic-bezier easing function (x1, y1, x2, y2), like CSS / Flutter's Cubic. */
export function cubic(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (u) => ((ax * u + bx) * u + cx) * u;
  const sy = (u) => ((ay * u + by) * u + cy) * u;
  const dx = (u) => (3 * ax * u + 2 * bx) * u + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let u = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(u) - x;
      if (Math.abs(e) < 1e-6) break;
      const d = dx(u);
      if (Math.abs(d) < 1e-6) break;
      u -= e / d;
    }
    let lo = 0, hi = 1;
    for (let i = 0; i < 20 && Math.abs(sx(u) - x) > 1e-6; i++) {
      if (sx(u) < x) lo = u; else hi = u;
      u = (lo + hi) / 2;
    }
    return sy(u);
  };
}
/** Flutter's curves (Curves.* and AppCurves.*). */
export const EASE = Object.freeze({
  linear: (x) => Math.min(1, Math.max(0, x)),
  out: cubic(0, 0, 0.58, 1), // Curves.easeOut
  inOut: cubic(0.42, 0, 0.58, 1), // Curves.easeInOut
  outCubic: cubic(0.215, 0.61, 0.355, 1), // Curves.easeOutCubic
  inOutCubic: cubic(0.645, 0.045, 0.355, 1),
  emphDecel: cubic(0.05, 0.7, 0.1, 1), // AppCurves.emphasizedDecelerate
  emphAccel: cubic(0.3, 0, 0.8, 0.15), // AppCurves.emphasizedAccelerate
  pop: cubic(0.34, 1.56, 0.64, 1), // the tick / crown pop
  rise: cubic(0.2, 0.8, 0.2, 1),
});
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * A millisecond timeline on requestAnimationFrame: frame(ms) runs every frame until `total`,
 * then once more at `total`. seek(ms) jumps (and stops the clock: the playground freezes it).
 * @returns {{ seek(ms: number): void, stop(): void, done: Promise<void> }}
 */
export function timeline(total, frame) {
  let raf = 0;
  let t0 = null;
  let stopped = false;
  let finish;
  const done = new Promise((r) => { finish = r; });
  const tick = (now) => {
    if (stopped) return;
    if (t0 == null) t0 = now;
    const ms = now - t0;
    frame(Math.min(ms, total));
    if (ms >= total) { stopped = true; finish(); return; }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return {
    seek(ms) { stopped = true; cancelAnimationFrame(raf); frame(Math.min(Math.max(ms, 0), total)); finish(); },
    stop() { stopped = true; cancelAnimationFrame(raf); finish(); },
    done,
  };
}

/** Waits for a CSS transition / animation on `el` (or `ms`, whichever comes first). */
export function settle(el, ms) {
  return new Promise((done) => {
    let over = false;
    const end = (e) => {
      if (over || (e && e.target !== el)) return;
      over = true;
      el.removeEventListener('transitionend', end);
      el.removeEventListener('animationend', end);
      done();
    };
    el.addEventListener('transitionend', end);
    el.addEventListener('animationend', end);
    setTimeout(end, ms + 40);
  });
}

/** Two frames: lets a freshly appended element take its start style before a transition. */
export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/* ---------------------------------------------------------------- press --
 * PressableScale: the press state on pointerdown (never on release, so no tap feels
 * dead), the action on release inside, and a keyboard / screen-reader click acts once.
 * Scale and sink come from CSS (.kv-press.kv-down, per-component --kv-ps / --kv-py).
 */

/**
 * @param {HTMLElement} el
 * @param {{ onTap?: () => void, repeat?: boolean, enabled?: () => boolean }} o
 *   repeat: act on press, then again after 300 ms and every 150 ms while held (Undo / Redo).
 * @returns {{ cancel(): void }} stops a hold in progress
 */
export function pressable(el, { onTap, repeat = false, enabled } = {}) {
  el.classList.add('kv-press');
  let pointer = null;
  let lastUp = -1e9;
  let timer = null;
  const can = () => !(el.disabled || el.getAttribute('aria-disabled') === 'true') && (!enabled || enabled());
  const stopRepeat = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const inside = (e) => {
    const r = el.getBoundingClientRect();
    return (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) || el.contains(document.elementFromPoint(e.clientX, e.clientY));
  };
  const watch = (on) => {
    const m = on ? 'addEventListener' : 'removeEventListener';
    window[m]('pointerup', winUp, true);
    window[m]('pointercancel', winCancel, true);
    window[m]('blur', cancel);
    document[m]('visibilitychange', onHidden);
  };
  const release = (isInside) => {
    if (pointer == null) return;
    pointer = null;
    watch(false);
    stopRepeat();
    el.classList.remove('kv-down');
    if (!repeat && isInside && can()) onTap?.();
  };
  function winUp(e) { if (e.pointerId === pointer) { lastUp = performance.now(); release(inside(e)); } }
  function winCancel(e) { if (e.pointerId === pointer) release(false); }
  function onHidden() { if (document.hidden) release(false); }
  function cancel() { release(false); }
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !can()) return;
    release(false);
    pointer = e.pointerId;
    watch(true);
    el.classList.add('kv-down');
    if (!repeat) return;
    onTap?.();
    const again = () => {
      // gone, hidden, disabled (nothing left to undo) or covered by a popup: stop
      if (pointer == null || !can() || !el.isConnected || el.closest('[inert], .kv-hidden')) { release(false); return; }
      onTap?.();
      timer = setTimeout(again, 150);
    };
    timer = setTimeout(again, 300);
  });
  el.addEventListener('pointerleave', (e) => { if (repeat && e.pointerId === pointer) release(false); });
  el.addEventListener('lostpointercapture', (e) => { if (e.pointerId === pointer) release(false); });
  el.addEventListener('contextmenu', (e) => { if (repeat) e.preventDefault(); });
  // a click no pointer produced (Enter / Space, a screen reader) is a tap; the click that
  // follows a pointer press is not (the press already acted)
  el.addEventListener('click', (e) => {
    if (performance.now() - lastUp < 700) return;
    if (!can()) return;
    e.preventDefault();
    onTap?.();
  });
  return { cancel };
}

/* --------------------------------------------------------------- formats -- */

/** The page's number / date formatting tag (Gregorian, Western digits, as the app). */
export const intlTag = () => i18n()?.intl || 'en';
/** A grouped number in the page's language ("1,985"). */
export const num = (n) => new Intl.NumberFormat(intlTag()).format(n);
/** A number with `digits` decimals in the page's language ("347,9" in German). */
export const dec = (n, digits = 1) => new Intl.NumberFormat(intlTag(), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
/** A percentage from 0–100 in the page's language ("68 %" in German, "68%" in English). */
export const pct = (n, digits = 0) => new Intl.NumberFormat(intlTag(), { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format((Number(n) || 0) / 100);
/** The app's stats time: mm:ss, hh:mm:ss past an hour, '--:--' for none. */
export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  if (s === 0) return '--:--';
  const two = (n) => String(n).padStart(2, '0');
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return hh > 0 ? `${two(hh)}:${two(mm)}:${two(ss)}` : `${two(mm)}:${two(ss)}`;
}
/** The medium date ("Dec 17, 2026"), as the app's formatMediumDate. */
export function mediumDate(date) {
  return new Intl.DateTimeFormat(intlTag(), { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

/** The Victory title without its emoji ("🎉 Victory! 🎉" → "Victory!"), as the app's _plainTitle. */
export const plainTitle = (s) => String(s).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').trim();

/**
 * Shares with the Web Share API when there is one, else copies the link (or the text).
 * @returns {Promise<'shared' | 'copied' | 'cancelled' | 'failed'>}
 */
export async function shareOrCopy({ title, text, url } = {}) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
  }
  const value = url || text || '';
  try {
    await navigator.clipboard.writeText(value);
    return 'copied';
  } catch {
    try {
      const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
      ta.value = value;
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok ? 'copied' : 'failed';
    } catch {
      return 'failed';
    }
  }
}

/** Calls cb.onFeedback(kind) if given. */
export const feedback = (cb, kind = 'tap') => { try { cb?.onFeedback?.(kind); } catch { /* the caller's problem */ } };

/* ---------------------------------------------------------------- sizing --
 * The app decides sizes from the screen (shortestSide >= 600 = tablet, height < 740 =
 * short phone, width < 380 = narrow). On the web the kit measures its stage instead, which
 * has already lost the site bar and the browser's own bars, so "short" starts at 600.
 */
export function metrics(w, h) {
  const tablet = Math.min(w, h) >= 600;
  const landscape = w > h;
  return {
    w, h, tablet, landscape,
    short: !tablet && h < 600,
    narrow: w < 380,
    compact: h < 420, // web only: landscape phones
  };
}

/** Calls fn(metrics) now and whenever `el` changes size; returns the stop function. */
export function watchSize(el, fn) {
  let last = '';
  const run = () => {
    const r = el.getBoundingClientRect();
    const key = `${Math.round(r.width)}x${Math.round(r.height)}`;
    if (key === last || r.width === 0) return;
    last = key;
    fn(metrics(r.width, r.height));
  };
  const ro = new ResizeObserver(run);
  ro.observe(el);
  run();
  return () => ro.disconnect();
}

let measureCtx = null;
let measureSpan = null;
/** Languages drawn with the system's fallback fonts (no bundled face, velvet_type.dart). */
const SYSTEM_SCRIPT = /^(ja|ko|zh|th)\b/;
/** The width of `text` on one line in a CSS font ("400 30px \"Rozha One\""). */
export function textWidth(text, font) {
  // A detached canvas picks its fallback font by its own (English) language, about 6% narrower
  // than the Japanese face the page draws "ソリティア" in: these languages measure in the page.
  if (SYSTEM_SCRIPT.test(document.documentElement.lang)) {
    if (!measureSpan?.isConnected) {
      measureSpan = document.createElement('span');
      measureSpan.setAttribute('aria-hidden', 'true');
      measureSpan.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;white-space:pre;letter-spacing:0;text-transform:none;pointer-events:none';
      document.body.append(measureSpan);
    }
    measureSpan.style.font = font;
    measureSpan.textContent = String(text);
    return measureSpan.getBoundingClientRect().width;
  }
  measureCtx ||= document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  return measureCtx.measureText(String(text)).width;
}
/**
 * The page's faces as tokens.css sets them for the game's language (--title, --title-w, --font):
 * Rozha One + Figtree, or the app's face for another alphabet. Read once per <html lang>.
 */
let faces = null;
const pageFaces = () => {
  const lang = document.documentElement.lang;
  if (faces?.lang === lang) return faces;
  const cs = getComputedStyle(document.querySelector('.sol') || document.documentElement);
  const v = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
  faces = {
    lang,
    title: v('--title', '"Rozha One", "Playfair Display", Georgia, serif'),
    titleW: v('--title-w', '400'),
    body: v('--font', 'Figtree, system-ui, sans-serif'),
  };
  return faces;
};
/** The display face at a size (tokens.css --title at --title-w: Rozha One 400 in English). */
export const titleFont = (px) => `${pageFaces().titleW} ${px}px ${pageFaces().title}`;
/** The text face (tokens.css --font: Figtree in English) at a weight and size. */
export const bodyFont = (weight, px) => `${weight} ${px}px ${pageFaces().body}`;
/**
 * Loads the language's faces, so text fitted to a width is measured in the face it is drawn in.
 * Never waits more than `cap` ms: a slow font still swaps in (font-display: swap) when it lands.
 */
export function loadFaces(cap = 1500) {
  if (!document.fonts?.load) return Promise.resolve();
  // only the first family of each list: fonts.load() fetches every web font a list names, and the
  // Latin fallbacks (Figtree, Rozha One) are never drawn when the language's own face covers it
  const first = (list) => list.split(',')[0].trim();
  const { title, titleW, body } = pageFaces();
  const want = [];
  if (!/^(system-ui|-apple-system|serif|sans-serif)$/.test(first(title))) want.push(`${titleW} 32px ${first(title)}`);
  for (const w of [500, 600, 700, 800]) want.push(`${w} 16px ${first(body)}`);
  return Promise.race([
    Promise.allSettled(want.map((f) => document.fonts.load(f))),
    new Promise((resolve) => setTimeout(resolve, cap)),
  ]);
}
/**
 * FittedBox(scaleDown) for one line of gold foil: the size that keeps `text` inside `room`
 * px, never above `base` (a whole line shrinks; words never split).
 */
export const fitSize = (text, base, room) => {
  const w = textWidth(text, titleFont(base));
  return w <= room || room <= 0 ? base : Math.max(10, (base * room) / w * 0.98);
};
