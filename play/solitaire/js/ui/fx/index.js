/**
 * Win celebrations for the web Solitaire — the app's win flow
 * (VelvetVictoryOverlay + FxPlayer, lib/ui/velvet/velvet_win.dart and
 * lib/ui/celebrations/fx_player.dart):
 *  - 'cardShower': the celebration plays first, on the table — its cards leave
 *    from the real foundation piles — and the Victory panel arrives at its
 *    panel moment (`panelAt`); it finishes under the panel's scrim. A tap
 *    anywhere skips straight to the panel (the run goes on underneath).
 *  - 'confetti': the classic confetti; the panel is there from the first frame.
 *  - Reduce Motion: nothing plays; both promises resolve at once (the app
 *    draws neither under Reduce Motion).
 * prepare() builds the Card Shower during the Held Breath, so celebrate()
 * starts without a long task.
 * See _tools/solitaire-docs/fx.md for the contract, layers and what differs from the app.
 */

import { rng } from './math.js';
import { SUIT_LETTER, Stage, cardId, isRow, prescaleFace } from './stage.js';
import { cardShower } from './shower.js';
import { runConfetti } from './confetti.js';

export { heldBreath } from './breath.js';

/** The table's face art (img/cards/<id>.webp, id = suit*13 + rank). */
const defaultCardImage = (id) => new URL(`../../../img/cards/${id}.webp`, import.meta.url).href;

/** @type {Map<string, Promise<HTMLImageElement>>} */
const images = new Map();

/** @param {string} url @returns {Promise<HTMLImageElement>} */
function fetchImage(url) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => resolve(im));
    im.onerror = () => reject(new Error(`card art failed: ${url}`));
    im.src = url;
  });
}

/** @param {string} url */
function loadImage(url) {
  let p = images.get(url);
  if (!p) {
    // one quiet retry: a single dropped request must not cost the celebration
    p = fetchImage(url).catch(() => new Promise((r) => setTimeout(r, 120)).then(() => fetchImage(url)));
    // a failed load isn't kept: the next win tries again
    p.catch(() => images.delete(url));
    images.set(url, p);
  }
  return p;
}

/**
 * Warms the card art Card Shower draws (7 to K of every suit), e.g. when the
 * last card is played, so the celebration starts the moment the Held Breath
 * ends. Safe to call more than once.
 * @param {(id: number) => string} [cardImage]
 */
export function preload(cardImage = defaultCardImage) {
  const jobs = [];
  for (let suit = 0; suit < 4; suit++) for (let rank = 6; rank <= 12; rank++) jobs.push(loadImage(cardImage(suit * 13 + rank)).catch(() => null));
  return Promise.all(jobs).then(() => undefined);
}

const prefersReduced = () => !!(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

function deferred() {
  /** @type {() => void} */
  let resolve = () => {};
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

let safeProbe = null;
/** env(safe-area-inset-bottom) in px (the home indicator). */
function safeBottom() {
  if (!safeProbe) {
    safeProbe = document.createElement('div');
    safeProbe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
    document.body.appendChild(safeProbe);
  }
  return safeProbe.offsetHeight || 0;
}

/** Backing-store pixel ratio, capped at about 6 MP per canvas. */
function pixelRatio(w, h, max) {
  const d = Math.min(window.devicePixelRatio || 1, max);
  const cap = Math.sqrt(6e6 / Math.max(1, w * h));
  return Math.max(1, Math.min(d, cap));
}

/**
 * The board as the celebration sees it, measured now (FxPlayer._board).
 * @returns {{ width: number, height: number, board: object }}
 */
function measure(stageEl, opts) {
  const sr = stageEl.getBoundingClientRect();
  const width = stageEl.clientWidth, height = stageEl.clientHeight;
  const ox = sr.left + stageEl.clientLeft, oy = sr.top + stageEl.clientTop;
  const box = (r) => ({ x: r.left - ox, y: r.top - oy, w: r.width, h: r.height });
  const list = (typeof opts.piles === 'function' ? opts.piles() : opts.piles) || [];
  let areaRect = typeof opts.area === 'function' ? opts.area() : opts.area;
  if (!areaRect && list.length === 1) areaRect = list[0].rect;
  // the bottom of the play area: above the home indicator when the stage
  // reaches the bottom of the screen
  const atBottom = sr.bottom >= window.innerHeight - 1;
  const floorY = height - (atBottom ? safeBottom() : 0) - 6;
  /** @type {import('./stage.js').Box[]} */
  let piles = [];
  /** @type {import('./stage.js').Box[]} */
  const gather = [];
  let suits = null;
  if (areaRect && areaRect.height > 0) {
    // Spider's row of completed runs: four piles a card high, at the
    // celebrations' spacing, centred on it and kept on screen; the suits stay
    // the celebration's own (Spider's may repeat)
    const a = box(areaRect);
    const cw = (a.h * 50) / 75, gap = cw * 1.1;
    let x0 = a.x + a.w / 2 - 1.5 * gap;
    x0 = Math.min(Math.max(x0, 8 + cw / 2), Math.max(8 + cw / 2, width - 8 - cw / 2 - 3 * gap));
    for (let i = 0; i < 4; i++) piles.push({ x: x0 + i * gap - cw / 2, y: a.y, w: cw, h: a.h });
  } else {
    piles = list.filter((p) => p && p.rect && p.rect.width > 0).map((p) => box(p.rect));
    const four = list.slice(0, 4);
    if (four.length === 4 && four.every((p) => p.ids && p.ids.length && p.ids[0] >= 0 && p.ids[0] < 52)) {
      suits = four.map((p) => SUIT_LETTER[Math.floor(p.ids[0] / 13)]);
    }
    // a column of foundations can't stand in for the row: its cards are
    // gathered into the row instead
    if (piles.length >= 4 && !isRow(piles)) gather.push(...piles.slice(0, 4));
  }
  return { width, height, board: { piles, suits, floorY, gather } };
}


const yieldTask = () => new Promise((r) => setTimeout(r, 0));

/**
 * One Card Shower run: its canvases, card art, pre-scaled faces, stage and
 * clock. Built ahead by prepare() (during the Held Breath, in small tasks) or
 * by celebrate() itself; `ready` settles when the first frame is painted (the
 * canvas may not be in the page yet).
 */
class ShowerRun {
  /** @param {HTMLElement} stageEl @param {object} opts */
  constructor(stageEl, opts) {
    this.stageEl = stageEl;
    this.opts = opts;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'fx-celebration';
    this.canvas.setAttribute('aria-hidden', 'true');
    Object.assign(this.canvas.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    this.over = document.createElement('canvas');
    this.ctx = /** @type {CanvasRenderingContext2D} */ (this.canvas.getContext('2d'));
    this.octx = /** @type {CanvasRenderingContext2D} */ (this.over.getContext('2d'));
    /** @type {Map<number, HTMLImageElement>} */
    this.art = new Map();
    /** @type {Map<number, HTMLCanvasElement>} */
    this.faces = new Map();
    this.faceW = 0;
    /** @type {Stage|null} */ this.st = null;
    /** @type {ReturnType<typeof cardShower>|null} */ this.fx = null;
    this.gather = null;
    this.gatherMs = 0;
    this.sizeKey = '';
    this.dpr = 1;
    /** The run's clock (ms since its first frame, the gathering included). */
    this.elapsed = 0;
    this.disposed = false;
    this.expire = 0;
    this.ready = this._prepare();
    this.ready.catch(() => {}); // the caller handles a failure
  }

  async _prepare() {
    await yieldTask(); // the caller's task returns at once
    if (this.disposed) throw new Error('disposed');
    if (!this.stageEl.clientWidth || !this.stageEl.clientHeight) throw new Error('the stage has no size');
    const ids = this.build(true);
    const cardImage = this.opts.cardImage || defaultCardImage;
    let timer = 0;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('card art timed out')), this.opts.loadTimeout ?? 2500);
    });
    let loaded;
    try {
      loaded = await Promise.race([Promise.all(ids.map((id) => loadImage(cardImage(id)))), timeout]);
    } finally {
      clearTimeout(timer);
    }
    if (this.disposed) throw new Error('disposed');
    ids.forEach((id, i) => this.art.set(id, /** @type {HTMLImageElement[]} */ (loaded)[i]));
    await this.prescale(ids, true);
    if (this.disposed) throw new Error('disposed');
    this.attach();
    this.paint(); // the first frame, on the canvas before it is shown
  }

  /** Sets the stage up for the current size; returns the card ids it draws. */
  build(first) {
    const m = measure(this.stageEl, this.opts);
    this.dpr = pixelRatio(m.width, m.height, 3);
    this.sizeKey = `${m.width}x${m.height}@${this.dpr}`;
    const st = new Stage(m.width, m.height, m.board);
    const fx = cardShower();
    fx.setup(st, rng(fx.seed));
    const start = st.gatherMs > 0 ? st.pileCardsAtStart(fx) : null;
    const gathering = !!start && start.some((p) => p.length);
    if (first) this.gatherMs = gathering ? st.gatherMs : 0;
    this.gather = gathering ? start : null;
    this.st = st;
    this.fx = fx;
    for (const c of [this.canvas, this.over]) {
      c.width = Math.round(m.width * this.dpr);
      c.height = Math.round(m.height * this.dpr);
    }
    return [...new Set([...st.ids(), ...(this.gather ? this.gather.flat().map((cd) => cardId(st.shown(cd.c))) : [])])];
  }

  /**
   * Pre-scales the faces for the current size (kept when the size barely
   * changed). `chunked`: four faces per task, so no single task is long.
   */
  async prescale(ids, chunked) {
    const want = /** @type {Stage} */ (this.st).maxCardCss() * this.dpr;
    if (this.faces.size && want <= this.faceW * 1.05 && want >= this.faceW * 0.7 && ids.every((id) => this.faces.has(id))) return;
    const faces = new Map();
    let n = 0;
    for (const id of ids) {
      const im = this.art.get(id);
      if (im) faces.set(id, prescaleFace(im, want));
      if (chunked && ++n % 4 === 0) {
        await yieldTask();
        if (this.disposed) return;
      }
    }
    this.faceW = want;
    this.faces = faces;
  }

  attach() {
    /** @type {Stage} */ (this.st).attach({ ctx: this.ctx, over: this.octx, dpr: this.dpr, faces: this.faces });
  }

  /** Paints the clock's moment; returns the celebration's t (negative while gathering). */
  paint() {
    const st = /** @type {Stage} */ (this.st), fx = /** @type {ReturnType<typeof cardShower>} */ (this.fx);
    const t = Math.min(this.elapsed - this.gatherMs, fx.T);
    if (t < 0) {
      if (this.gather) st.paintGather(this.gather, t + this.gatherMs);
    } else {
      st.paint(fx, t);
    }
    return t;
  }

  /** Refits to a new stage size (a phone turning); the clock carries on. */
  relayout() {
    if (this.disposed || !this.st) return;
    const w = this.stageEl.clientWidth, h = this.stageEl.clientHeight;
    if (!w || !h || this.sizeKey.startsWith(`${w}x${h}@`)) return;
    const ids = this.build(false);
    this.prescale(ids, false); // not chunked: it completes before the next line
    this.attach();
    this.paint(); // resizing cleared the canvas: never show a blank frame
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.expire);
    this.canvas.remove();
    // let Safari free the backing stores now
    this.canvas.width = this.canvas.height = 0;
    this.over.width = this.over.height = 0;
    this.faces = new Map();
    this.art.clear();
  }
}

/** @type {WeakMap<HTMLElement, ShowerRun>} */
const prepared = new WeakMap();

/**
 * Builds the Card Shower ahead of celebrate() — call it when the Held Breath
 * starts, with the same options celebrate() will get (the timing ones aside):
 * the card art, the pre-scaled faces, the stage and the first frame are then
 * ready during the 1.15 s dim, in small tasks, and celebrate() on the same
 * stage starts without a hitch. Unused, it is dropped after 15 s; a new call
 * replaces the last. Nothing to do for confetti or under Reduce Motion.
 * @param {HTMLElement} stageEl
 * @param {object} [opts] as celebrate()'s: kind, piles, area, cardImage, reduceMotion, loadTimeout
 * @returns {Promise<void>} settles when ready (or when it could not be: celebrate() then goes straight to the panel)
 */
export function prepare(stageEl, opts = {}) {
  if (opts.kind === 'confetti' || (opts.reduceMotion ?? prefersReduced())) return Promise.resolve();
  prepared.get(stageEl)?.dispose();
  const run = new ShowerRun(stageEl, opts);
  prepared.set(stageEl, run);
  run.expire = setTimeout(() => {
    if (prepared.get(stageEl) === run) prepared.delete(stageEl);
    run.dispose();
  }, 15000);
  return run.ready.then(() => undefined, () => undefined);
}

/**
 * Plays the win celebration over the stage.
 *
 * @param {HTMLElement} stageEl the positioned element the game screen lives in
 * @param {{
 *   kind?: 'cardShower' | 'confetti',
 *   piles?: Array<{ rect: DOMRect, ids: number[] }> | (() => Array<{ rect: DOMRect, ids: number[] }>),
 *   area?: DOMRect | (() => DOMRect),
 *   cardImage?: (id: number) => string,
 *   reduceMotion?: boolean,
 *   onBoardPiles?: (own: boolean) => void,
 *   tapToSkip?: boolean,
 *   zIndex?: number,
 *   loadTimeout?: number,
 *   seed?: number,
 * }} [opts]
 * @returns {{ panelAt: Promise<void>, done: Promise<void>, skip: () => void, destroy: () => void }}
 */
export function celebrate(stageEl, opts = {}) {
  const panel = deferred(), done = deferred();
  let panelSent = false, doneSent = false, dead = false;
  /** @type {Array<() => void>} */
  const cleanups = [];
  let removeCatcher = () => {};
  const sendPanel = () => {
    if (panelSent) return;
    panelSent = true;
    removeCatcher();
    panel.resolve();
  };
  const sendDone = () => {
    if (doneSent) return;
    doneSent = true;
    done.resolve();
  };
  const destroy = () => {
    if (dead) return;
    dead = true;
    for (const fn of cleanups.splice(0)) fn();
    removeCatcher();
    sendPanel();
    sendDone();
  };
  const handle = { panelAt: panel.promise, done: done.promise, skip: sendPanel, destroy };

  if (opts.reduceMotion ?? prefersReduced()) {
    // no celebration under Reduce Motion: straight to the panel
    prepared.get(stageEl)?.dispose();
    prepared.delete(stageEl);
    sendPanel();
    sendDone();
    return handle;
  }

  if (opts.kind === 'confetti') {
    // the classic confetti plays OVER the panel, which is there at once
    const canvas = document.createElement('canvas');
    canvas.className = 'fx-celebration';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none',
      zIndex: String(opts.zIndex ?? 60),
    });
    cleanups.push(() => {
      canvas.remove();
      canvas.width = canvas.height = 0;
    });
    stageEl.appendChild(canvas);
    sendPanel();
    const size = () => {
      const w = stageEl.clientWidth, h = stageEl.clientHeight, dpr = pixelRatio(w, h, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      return { w, h, dpr };
    };
    const s0 = size();
    const run = runConfetti(canvas, {
      width: s0.w, height: s0.h, dpr: s0.dpr,
      seedRand: rng(opts.seed ?? (Math.random() * 2 ** 32) | 0),
      onDone: () => destroy(),
    });
    cleanups.push(() => run.stop());
    const ro = new ResizeObserver(() => {
      if (dead) return;
      const s = size();
      run.resize(s.w, s.h, s.dpr);
    });
    ro.observe(stageEl);
    cleanups.push(() => ro.disconnect());
    return handle;
  }

  // ── Card Shower ──
  let run = prepared.get(stageEl);
  if (run && !run.disposed) {
    // built during the Held Breath: this call's options win from here on
    prepared.delete(stageEl);
    clearTimeout(run.expire);
    run.opts = { ...run.opts, ...opts };
  } else {
    run = new ShowerRun(stageEl, opts);
  }
  const r = run;
  cleanups.push(() => r.dispose());
  const zIndex = opts.zIndex ?? 40;
  r.canvas.style.zIndex = String(zIndex);
  stageEl.appendChild(r.canvas);
  if (opts.tapToSkip !== false) {
    // the celebration owns the screen until the panel: a tap skips to it
    const catcher = document.createElement('div');
    catcher.className = 'fx-skip';
    Object.assign(catcher.style, { position: 'absolute', inset: '0', zIndex: String(zIndex), background: 'transparent', touchAction: 'none' });
    const onDown = (e) => {
      e.stopPropagation();
      sendPanel();
    };
    catcher.addEventListener('pointerdown', onDown);
    stageEl.appendChild(catcher);
    removeCatcher = () => {
      catcher.removeEventListener('pointerdown', onDown);
      catcher.remove();
      removeCatcher = () => {};
    };
  }

  let last = 0, raf = 0;
  const tick = (now) => {
    raf = 0;
    if (dead) return;
    if (last) r.elapsed += Math.min(100, now - last);
    last = now;
    const fx = /** @type {ReturnType<typeof cardShower>} */ (r.fx);
    const t = r.paint();
    if (t >= fx.P) sendPanel();
    if (t >= fx.T) {
      sendDone();
      return; // the last frame stays under the scrim until destroy()
    }
    raf = requestAnimationFrame(tick);
  };

  r.ready.then(() => {
    if (dead) return;
    // the stage may have changed since prepare(); then the first frame, on the
    // canvas before the table hides its own piles, so they never blink empty
    r.relayout();
    r.paint();
    opts.onBoardPiles?.(/** @type {Stage} */ (r.st).boardPiles);
    // the panel must never wait on a hidden tab's paused frames
    const panelTimer = setTimeout(sendPanel, r.gatherMs + /** @type {ReturnType<typeof cardShower>} */ (r.fx).P + 400);
    cleanups.push(() => clearTimeout(panelTimer));
    const ro = new ResizeObserver(() => requestAnimationFrame(() => { if (!dead) r.relayout(); }));
    ro.observe(stageEl);
    cleanups.push(() => ro.disconnect());
    cleanups.push(() => { if (raf) cancelAnimationFrame(raf); raf = 0; });
    raf = requestAnimationFrame(tick);
  }, () => {
    // a celebration that can't start must never hold the win back
    destroy();
  });

  return handle;
}
