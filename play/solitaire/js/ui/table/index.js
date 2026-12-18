/**
 * The table: the velvet, the cards on it, every touch and every card
 * animation, for Klondike, Spider and FreeCell (ARCH.md "Table contract").
 *
 *   const table = createTable(stageEl, { onTap, onDragStart, onDrop, canDrop, onStock, onFeel });
 *   table.setInsets({ top, bottom });
 *   table.setOptions({ leftHanded, reduceMotion, speed });
 *   await table.render(vm, { cause, from });
 *
 * Like the app, a move is committed first and flown after: render() puts
 * every card in its new place at once (state), then animates the difference
 * (picture). A card in the air never blocks a tap; touching a card that is
 * still landing lands its flight on the spot. Flights are sampled into Web
 * Animations keyframes, so they run on the compositor thread.
 *
 * See _tools/solitaire-docs/table.md for the full API, the ported numbers and the
 * events the main session should turn into sounds and haptics.
 */
import { t } from '../i18n.js';
import { layout, dims, dealOrder, CARD_RATIO, MAGNET } from './layout.js';
import { LM, CALM_MS, Curves, livelyFlight, handFlight, flipInPlace, flight, sample, pose, matrix, rest, shakeAt } from './motion.js';
import { faceUrl, CardArt, setFor, SMALL_MAX } from './art.js';
import { matchCards } from './match.js';
import { Hand, velocityOf } from './hand.js';

const FLY_Z = 1000;
const HELD_Z = 4000;
const SVGNS = 'http://www.w3.org/2000/svg';
/** VIcon.refresh (velvet_icons.dart, from the mockup's kit.js). */
const REFRESH = 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7';
/** SuitGlyph paths (lib/ui/widgets/suit_glyph.dart), 100-unit box. */
const SUIT_PATH = {
  spade: 'M50 3C31 26 7 40 7 60C7 74 17 82 29 82C37 82 44 78 47 71C47 83 43 92 35 97L65 97C57 92 53 83 53 71C56 78 63 82 71 82C83 82 93 74 93 60C93 40 69 26 50 3Z',
  heart: 'M50 30C50 17 39 8 28 8C13 8 5 20 5 32C5 55 30 71 50 94C70 71 95 55 95 32C95 20 87 8 72 8C61 8 50 17 50 30Z',
  diamond: 'M50 2Q66 28 88 50Q66 72 50 98Q34 72 12 50Q34 28 50 2Z',
  club: 'M50 4a23 23 0 1 1 0 46a23 23 0 1 1 0-46ZM28 36a23 23 0 1 1 0 46a23 23 0 1 1 0-46ZM72 36a23 23 0 1 1 0 46a23 23 0 1 1 0-46ZM46 62C46 79 42 91 34 97L66 97C58 91 54 79 54 62Z',
};
const REFS = {
  klondike: ['stock', 'waste', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6'],
  spider: ['stock', 'done', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9'],
  freecell: ['f0', 'f1', 'f2', 'f3', 'c0', 'c1', 'c2', 'c3', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'],
};
const KIND = (ref) => (ref === 'stock' ? 'stock' : ref === 'waste' ? 'waste' : ref === 'done' ? 'done'
  : ref[0] === 'f' ? 'foundation' : ref[0] === 'c' ? 'cell' : 'tableau');

const h = (tag, cls, parent) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (parent) parent.append(e);
  return e;
};

/**
 * @param {HTMLElement} stageEl the game stage (full height; the kit draws
 *   the HUD and the toolbar over it)
 * @param {{
 *   onTap?: (ref:string, index:number) => void,
 *   onStock?: () => void,
 *   onDragStart?: (ref:string, index:number) => boolean,
 *   canDrop?: (fromRef:string, index:number, toRef:string, opts?:{magnet:boolean}) => boolean,
 *   onDrop?: (fromRef:string, index:number, toRef:string) => boolean,
 *   onFeel?: (event:string, info:object) => void,
 * }} handlers
 */
export function createTable(stageEl, handlers = {}) {
  return new Table(stageEl, handlers);
}

class Table {
  constructor(stage, handlers) {
    this.stage = stage;
    this.hd = handlers;
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.opts = { leftHanded: false, reduceMotion: !!(mq && mq.matches), speed: 1 };
    this.insets = { top: 0, bottom: 0 };
    this.vm = null;
    this.L = null;
    /** @type {Map<number, object>} key → card */
    this.cards = new Map();
    /** @type {Map<string, object>} `${ref}:${index}` → card */
    this.slots = new Map();
    this.groups = new Set();
    this.keySeq = 1;
    this.zSeq = 0;
    this.hiddenPiles = new Set();
    this.dealing = null;
    this.press = null;
    this.drag = null;
    this.release = null;
    this.freeze = null;
    this.hintEls = [];
    /** renders waiting for their faces to decode, in order */
    this.queue = [];
    this.pumping = false;

    if (getComputedStyle(stage).position === 'static') stage.style.position = 'relative';
    this.bg = h('div', 'sol-tbl');
    this.carve = h('div', 'sol-carve', this.bg);
    for (const k of ['lt', 'sh', 'fl']) h('i', k, this.carve);
    stage.prepend(this.bg);
    // cards at rest sit under the kit's HUD and toolbar; a card in the air or
    // in the hand moves up to a layer above them (the app's Overlay)
    this.layer = h('div', 'sol-cards');
    this.air = h('div', 'sol-cards sol-air');
    stage.append(this.layer, this.air);
    this.wells = new Map();
    this.rings = new Map();
    this.leaves = null;
    this.pill = null;

    this._down = (e) => this.onDown(e);
    this._move = (e) => this.onMove(e);
    this._up = (e) => this.onUp(e, false);
    this._cancel = (e) => this.onUp(e, true);
    this.layer.addEventListener('pointerdown', this._down);
    this.layer.addEventListener('contextmenu', (e) => { if (e.target.closest('.sc,.well')) e.preventDefault(); });

    this.ro = new ResizeObserver(() => {
      if (this.roFrame) return;
      this.roFrame = requestAnimationFrame(() => { this.roFrame = 0; this.relayout(); });
    });
    this.ro.observe(stage);

    // the card set for this screen (phones: 160 px; else 300 px), back first
    this.art = new CardArt(this.pickSet());
    this.art.ensure([]);
  }

  /** The art set for the biggest cards this stage can show (Klondike's). */
  pickSet() {
    const w = this.stage.clientWidth, hh = this.stage.clientHeight;
    const W = w > 1 ? w : innerWidth, H = hh > 1 ? hh : innerHeight;
    return setFor(dims('klondike', W, H, this.insets).cw);
  }

  /** Cards bigger than the small set allows (a zoomed or resized page): switch once the 300 px set is decoded. */
  checkArt() {
    if (this.art.set !== 's' || this.upgrading || !this.L) return;
    if (this.L.d.cw * (globalThis.devicePixelRatio || 1) <= SMALL_MAX + 8) return;
    this.upgrading = true;
    CardArt.whole('l').then(() => {
      if (this.destroyed) return;
      this.art = new CardArt('l');
      for (const c of this.cards.values()) {
        if (c.shown !== null) c.faImg.src = c.shown ? this.art.face(c.id) : this.art.back();
        if (c.fbUp !== null) c.fbImg.src = c.fbUp ? this.art.face(c.id) : this.art.back();
      }
    });
  }

  // ── public API ────────────────────────────────────────────────────

  /** Space the kit's HUD (top) and toolbar (bottom) take over the stage. */
  setInsets({ top = 0, bottom = 0 } = {}) {
    if (top === this.insets.top && bottom === this.insets.bottom) return;
    this.insets = { top, bottom };
    this.relayout();
  }

  /**
   * @param {{leftHanded?:boolean, reduceMotion?:boolean, speed?:number, locked?:boolean}} o
   *   speed: the app's duration scale (Slow 1.5, Normal 1, Fast 0.55);
   *   locked: the board takes no touch (the app's AbsorbPointer: replay, auto-complete, a won board)
   */
  setOptions(o = {}) {
    const lh = this.opts.leftHanded;
    Object.assign(this.opts, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)));
    if (!(this.opts.speed > 0)) this.opts.speed = 1;
    if (this.opts.locked && this.drag) this.returnHand(false);
    if (lh !== this.opts.leftHanded) this.relayout();
  }

  /**
   * Show `vm`, animating from the last one.
   * @param {object} vm
   * @param {{cause?:string, from?:{ref:string,index:number}}} [o]
   * @returns {Promise<void>} when every animation this render started has settled
   */
  render(vm, { cause = 'none', from = null } = {}) {
    const snap = normalize(vm);
    const ids = upIds(snap);
    // shown at once when its faces are decoded (always, after the first seconds)
    if (!this.queue.length && this.art.has(ids)) return this.doRender(snap, cause, from);
    // else it waits for them, behind any view already waiting: never a blank face
    return new Promise((res) => { this.queue.push({ snap, cause, from, ids, res }); this.pump(); });
  }

  async pump() {
    if (this.pumping) return;
    this.pumping = true;
    while (this.queue.length && !this.destroyed) {
      const j = this.queue[0];
      await this.art.ensure(j.ids);
      if (this.destroyed) break;
      this.queue.shift();
      j.res(this.doRender(j.snap, j.cause, j.from));
    }
    this.pumping = false;
  }

  /** Resolves when nothing is in the air any more. */
  settled() {
    return Promise.all([...this.groups].map((g) => g.promise)).then(() => (this.groups.size ? this.settled() : undefined));
  }

  /** True while any card is flying. */
  get busy() { return this.groups.size > 0; }

  /**
   * The app's hint pulse: three gold pulses around the cards to move and the
   * card they go onto. Resolves when the pulse is over (about 1.5 s).
   * @param {{from:{ref:string,index:number}, to?:{ref:string}}} hint
   */
  pulseHint(hint) {
    this.clearHint();
    if (!this.L || !hint || !hint.from) return Promise.resolve();
    const rects = [];
    const src = this.L.piles.get(hint.from.ref);
    if (src) rects.push(this.hintRect(src, hint.from.index));
    const to = hint.to && this.L.piles.get(hint.to.ref);
    if (to && hint.to.ref !== hint.from.ref) {
      const n = this.pileCards(to.ref).length;
      if (n) rects.push(this.hintRect(to, n - 1));
    }
    const calm = this.opts.reduceMotion;
    const els = rects.filter(Boolean).map((r) => {
      const e = h('i', 'hint', this.layer);
      Object.assign(e.style, { transform: `translate(${r.x}px,${r.y}px)`, width: `${r.w}px`, height: `${r.h}px` });
      if (calm) e.style.opacity = '0.85';
      else {
        const ease = 'cubic-bezier(.42,0,.58,1)';
        e.animate([{ opacity: 0.3, easing: ease }, { opacity: 1, easing: ease }, { opacity: 0.3 }],
          { duration: 500, iterations: 3, fill: 'both' });
      }
      return e;
    });
    this.hintEls = els;
    return new Promise((res) => {
      this.hintTimer = setTimeout(() => { this.clearHint(); res(); }, 1500);
      this.hintDone = res;
    });
  }

  /** Take the hint pulse off at once. */
  clearHint() {
    clearTimeout(this.hintTimer);
    for (const e of this.hintEls) e.remove();
    this.hintEls = [];
    const d = this.hintDone;
    this.hintDone = null;
    if (d) d();
  }

  /**
   * The decline shake on a tapped run that has nowhere to go (from `index`
   * to the top of the pile). Resolves when it is over.
   */
  shake(ref, index) {
    const cards = this.pileCards(ref).slice(Math.max(0, index));
    if (!cards.length || !this.L) return Promise.resolve();
    this.landCards(cards);
    this.feel('shake', { ref, index });
    if (this.opts.reduceMotion) return new Promise((r) => setTimeout(r, LM.shake * this.opts.speed));
    const { cw, ch } = this.L.d;
    const px = cards[0].x + cw / 2, py = cards[0].y;
    const dur = LM.shake * this.opts.speed;
    const steps = Math.ceil(dur / 16.67);
    const anims = cards.map((c) => {
      const frames = [];
      for (let i = 0; i <= steps; i++) {
        const { dx, angle } = shakeAt(i / steps);
        const cs = Math.cos(angle), sn = Math.sin(angle);
        const ux = c.x - px, uy = c.y - py;
        const e = px + dx + cs * ux - sn * uy, f = py + sn * ux + cs * uy;
        frames.push({ offset: i / steps, transform: `matrix(${cs},${sn},${-sn},${cs},${e},${f})` });
      }
      return c.el.animate(frames, { duration: dur, easing: 'linear' });
    });
    return Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(() => {});
  }

  /** Where pile `ref` is on screen (a viewport DOMRect), for celebrations and toasts. */
  rectOf(ref) {
    const p = this.L && this.L.piles.get(ref);
    const s = this.stage.getBoundingClientRect();
    if (!p) return new DOMRect(s.left, s.top, 0, 0);
    return new DOMRect(s.left + p.x, s.top + p.y, p.w, p.h);
  }

  /** URL of the face image of card `id` (suit*13 + rank). */
  cardImage(id) { return faceUrl(id); }

  /** Hide every card of these piles (a celebration draws them itself); [] shows them again. */
  hidePiles(refs = []) {
    this.hiddenPiles = new Set(refs);
    for (const c of this.cards.values()) c.el.classList.toggle('hid', this.hiddenPiles.has(c.ref));
  }

  destroy() {
    this.destroyed = true;
    for (const j of this.queue) j.res();
    this.queue = [];
    this.cancelAll();
    this.endDrag();
    this.clearHint();
    this.ro.disconnect();
    cancelAnimationFrame(this.roFrame);
    cancelAnimationFrame(this.dragFrame);
    this.unlisten();
    this.bg.remove();
    this.layer.remove();
    this.air.remove();
    this.cards.clear();
    this.slots.clear();
  }

  // ── render ────────────────────────────────────────────────────────

  doRender(vmIn, cause, from) {
    const vm = normalize(vmIn);
    const prev = this.vm;
    if (cause === 'none' && prev && prev.game === vm.game && same(prev, vm)) {
      // nothing moved: keep every flight, refresh the extras (pill, stock mark)
      this.vm = { ...vm, piles: prev.piles, byRef: prev.byRef };
      this.decor();
      return Promise.resolve();
    }
    const fresh = !prev || prev.game !== vm.game || cause === 'deal' || cause === 'restart' || cause === 'load' || cause === 'none';
    if (fresh) this.cancelAll();
    else if (cause === 'undo' || cause === 'redo') this.landAll();
    if (this.drag && (fresh || changed(prev, vm, this.drag.ref))) this.returnHand(false, fresh);
    else if (this.press && !this.drag && (fresh || changed(prev, vm, this.press.ref))) { this.pressScale(false); this.press.dead = true; }
    if (cause !== 'none' || fresh) this.clearHint();
    if (this.release && (fresh || cause !== 'drop')) this.release.stale = true;

    this.vm = vm;
    this.L = layout(vm, this.W(), this.H(), this.insets, { leftHanded: this.opts.leftHanded, freeze: this.freezeMap() });
    this.decor();
    this.layer.classList.add('ready');
    this.air.classList.add('ready');

    const run = { groups: [], cause };
    if (fresh) this.assignFresh(vm, cause, run);
    else this.assignDiff(prev, vm, cause, from, run);

    this.applyDim();
    this.updateWells();
    // the first view is up: the rest of the set decodes in the background
    if (!this.restStarted) { this.restStarted = true; this.art.loadRest(); }
    this.checkArt();
    return Promise.all(run.groups.map((g) => g.promise)).then(() => {});
  }

  W() { return this.stage.clientWidth || 1; }
  H() { return this.stage.clientHeight || 1; }

  freezeMap() {
    return this.freeze ? new Map([[this.freeze.ref, { fd: this.freeze.fd, fu: this.freeze.fu }]]) : null;
  }

  /** Lay everything out again at once (resize, insets, left-handed): flights land. */
  relayout() {
    if (!this.vm) return;
    if (this.drag) this.returnHand(false, true);
    this.landAll();
    this.L = layout(this.vm, this.W(), this.H(), this.insets, { leftHanded: this.opts.leftHanded, freeze: this.freezeMap() });
    this.decor();
    for (const [k, c] of this.slots) {
      const [ref, i] = splitKey(k);
      this.target(c, ref, i);
      this.toRest(c);
    }
    this.applyDim();
    this.updateWells();
    this.checkArt();
  }

  /** The slot of card `index` of pile `ref` in the current layout. */
  slot(ref, index) {
    const p = this.L.piles.get(ref);
    return (p && p.slots[index]) || { x: p ? p.x : 0, y: p ? p.y : 0, z: 10 + index };
  }

  /** Point card `c` at its place in the current view (state, not picture). */
  target(c, ref, index) {
    const pile = this.vm.byRef.get(ref);
    const s = this.slot(ref, index);
    c.ref = ref;
    c.index = index;
    c.up = !!pile.cards[index].up;
    c.x = s.x;
    c.y = s.y;
    c.z = s.z;
    const kind = KIND(ref);
    c.depth = kind === 'tableau' ? Math.min(index, 8) : (kind === 'waste' || kind === 'foundation' || kind === 'cell') ? Math.min(index, 3) : 0;
  }

  /** A new card element. */
  makeCard(id) {
    const el = h('div', 'sc', this.layer);
    // <img decoding="sync">: a face is never painted before it is decoded
    const img = '<img alt="" decoding="sync" draggable="false">';
    el.innerHTML = `<div class="ps"><i class="lf"></i><div class="fl"><span class="fa">${img}</span><span class="fb">${img}</span></div></div>`;
    const ps = el.firstChild;
    const fl = ps.lastChild;
    const c = { key: this.keySeq++, id, el, ps, lf: ps.firstChild, fl, fa: fl.firstChild, fb: fl.lastChild,
      faImg: fl.firstChild.firstChild, fbImg: fl.lastChild.firstChild, fbUp: null,
      ref: '', index: -1, up: false, x: 0, y: 0, z: 0, depth: 0, dim: false, group: null, anims: null, held: false, shown: null };
    el._card = c;
    this.cards.set(c.key, c);
    return c;
  }

  /** Show card `c` at rest, as its state says. */
  toRest(c) {
    const el = c.el;
    if (el.parentNode !== this.layer) this.layer.append(el);
    el.style.transform = rest(c.x, c.y);
    el.style.zIndex = String(c.z);
    el.style.opacity = '';
    el.style.visibility = '';
    el.dataset.d = String(c.depth);
    el.classList.remove('fly', 'held');
    el.classList.toggle('hid', this.hiddenPiles.has(c.ref));
    c.lf.style.opacity = '';
    c.fl.classList.remove('turn');
    c.fl.style.transform = '';
    this.showFace(c, c.up);
    c.fa.classList.toggle('dim', !!c.dim);
  }

  showFace(c, up) {
    if (c.shown === up) return;
    c.shown = up;
    c.fa.classList.toggle('up', up);
    c.fa.classList.toggle('dn', !up);
    c.faImg.src = up ? this.art.face(c.id) : this.art.back();
  }

  /** New game, restart, load, or another game: every card placed afresh. */
  assignFresh(vm, cause, run) {
    const pool = new Map();
    for (const c of this.cards.values()) {
      const list = pool.get(c.id);
      if (list) list.push(c); else pool.set(c.id, [c]);
    }
    this.slots.clear();
    for (const p of vm.piles) {
      p.cards.forEach((cd, i) => {
        const list = pool.get(cd.id);
        const c = (list && list.pop()) || this.makeCard(cd.id);
        this.target(c, p.ref, i);
        this.slots.set(`${p.ref}:${i}`, c);
      });
    }
    for (const list of pool.values()) for (const c of list) { c.el.remove(); this.cards.delete(c.key); }
    this.applyDim();
    for (const c of this.slots.values()) this.toRest(c);
    if (cause === 'deal' || cause === 'restart') this.deal(vm, run);
  }

  /** The opening deal (the scenes' _animateDealAndStart), row by row from the deck. */
  deal(vm, run) {
    const game = vm.game;
    const L = this.L;
    const src = game === 'spider' ? (L.piles.get('stock').top || L.piles.get('stock'))
      : game === 'freecell' ? L.piles.get('c0') : L.piles.get('stock');
    const at = { x: src.x, y: src.y };
    const stagger = game === 'spider' ? LM.dealStagger * 0.7 : LM.dealStagger;
    const squashScale = game === 'spider' ? 1 : LM.dealSquash / LM.squash;
    const flip = game === 'klondike' ? [0.35, 0.85] : [0.25, 0.8];
    const g = this.group(run);
    dealOrder(vm).forEach(({ ref, index }, i) => {
      const c = this.slots.get(`${ref}:${index}`);
      if (!c) return;
      const f = livelyFlight(at, { x: c.x, y: c.y }, {
        delay: i * stagger, duration: LM.dealFlight, startFace: false, endFace: c.up,
        flipFrom: flip[0], flipTo: flip[1], spinDeg: LM.dealSpinDeg, squashScale,
        lift: this.liftScale(), calm: this.opts.reduceMotion,
      });
      this.add(g, c, f);
      g.events.push({ at: f.landAt, fn: () => this.feel('dealTick', { ref, index }) });
    });
    if (!g.members.length) return;
    g.batch = true;
    this.dealing = g;
    g.onEnd = () => {
      if (this.dealing === g) this.dealing = null;
      this.feel('dealDone', { game });
    };
    this.launch(g);
  }

  /** An ordinary render: match cards to their previous selves and animate the difference. */
  assignDiff(prev, vm, cause, from, run) {
    const prevPiles = new Map();
    for (const p of prev.piles) prevPiles.set(p.ref, p.cards.map((cd, i) => ({ key: this.slots.get(`${p.ref}:${i}`).key, id: cd.id })));
    const hint = from || (this.release && !this.release.stale ? { ref: this.release.ref, index: this.release.index } : null);
    const { at, gone } = matchCards(prevPiles, vm.piles,
      (key) => this.cards.get(key),
      (ref, i) => this.slot(ref, i), hint);

    const before = new Map(); // card → {ref, index, up, x, y}
    for (const c of this.cards.values()) before.set(c, { ref: c.ref, index: c.index, up: c.up, x: c.x, y: c.y });
    const goneCards = gone.map((k) => this.cards.get(k));
    this.slots.clear();
    const fresh = [];
    for (const p of vm.piles) {
      p.cards.forEach((cd, i) => {
        const key = at.get(`${p.ref}:${i}`);
        let c = key != null ? this.cards.get(key) : null;
        if (!c) { c = this.makeCard(cd.id); fresh.push(c); }
        this.target(c, p.ref, i);
        this.slots.set(`${p.ref}:${i}`, c);
      });
    }
    this.applyDim();

    // what happened to each card
    const movers = new Map(); // `${from}>${to}` → [card]
    const reveals = [], turns = [], sliders = [];
    for (const c of this.slots.values()) {
      const b = before.get(c);
      if (!b) continue;
      if (b.ref !== c.ref) {
        const k = `${b.ref}>${c.ref}`;
        (movers.get(k) || movers.set(k, []).get(k)).push(c);
      } else if (b.up !== c.up) {
        (c.up ? reveals : turns).push(c);
      } else if (Math.abs(b.x - c.x) > 0.5 || Math.abs(b.y - c.y) > 0.5) {
        sliders.push(c);
      } else if (!c.group && !c.held) {
        this.toRest(c);
      }
    }
    // anything these moves touch lands first (the app's landFlightsOf)
    const touched = [...reveals, ...turns, ...sliders, ...[].concat(...movers.values()), ...goneCards];
    this.landCards(touched);
    for (const c of this.slots.values()) if (!c.group && !c.held && !touched.includes(c)) this.toRest(c);

    const calm = this.opts.reduceMotion;
    const game = vm.game;
    const ctx = { cause, calm, before, run, revealDelay: cause === 'drop' ? 40 : cause === 'undo' || cause === 'redo' ? 0 : 70 };

    // Spider: a finished run goes home (its reveal waits for the gather).
    // Grouped by the run each card joins, so a move and its sweep sent in one
    // view still gather into one King.
    const runs = new Map();
    for (const [k, list] of movers) {
      const [a, b] = k.split('>');
      if (game !== 'spider' || KIND(a) !== 'tableau' || b !== 'done') continue;
      movers.delete(k);
      for (const c of list) {
        const r = this.L.piles.get('done').slots.length === vm.byRef.get('done').cards.length && vm.byRef.get('done').cards.length % 13 === 0
          ? Math.floor(c.index / 13) : c.index;
        (runs.get(r) || runs.set(r, { from: a, list: [] }).get(r)).list.push(c);
      }
    }
    const runHome = [...runs.values()];
    for (const r of runHome) r.list.sort((p, q) => ctx_index(before, p, q));
    const revealLate = new Set();
    for (const r of runHome) for (const c of reveals) if (r.list.some((m) => before.get(m).ref === c.ref)) revealLate.add(c);

    // 1. reveals and turns go in first, so the cards leaving pass over them
    for (const c of reveals) this.flipCard(c, revealLate.has(c) ? 240 + 80 : ctx.revealDelay, true, ctx);
    for (const c of turns) this.flipCard(c, 0, false, ctx);

    // 2. sliders (a fan making room, a column closing up, the stock thinning)
    const draw = [...movers.keys()].find((k) => k === 'stock>waste');
    const drawn = draw ? movers.get(draw).length : 0;
    const prevWaste = prev.byRef.get('waste');
    const wasteBefore = prevWaste ? prevWaste.cards.length : 0;
    if (sliders.length) this.slide(sliders, ctx, game === 'klondike' && drawn ? { drawn, wasteBefore } : null);

    // 3. the moves
    let rowDeal = null;
    for (const [k, list] of movers) {
      const [a, b] = k.split('>');
      list.sort((p, q) => before.get(p).index - before.get(q).index);
      if (cause === 'drop' && this.release && !this.release.stale && a === this.release.ref && this.release.cards.some((c) => list.includes(c))) {
        this.flyFromHand(list, b, ctx);
      } else if (game === 'klondike' && a === 'stock' && b === 'waste') {
        this.drawToWaste(list, ctx);
      } else if (game === 'klondike' && a === 'waste' && b === 'stock') {
        this.recycle(list, ctx);
      } else if (game === 'spider' && a === 'stock' && KIND(b) === 'tableau') {
        (rowDeal || (rowDeal = [])).push(...list);
      } else {
        this.flyRun(list, a, b, ctx);
      }
    }
    if (rowDeal) this.dealRow(rowDeal, ctx);
    for (const r of runHome) this.flyRunHome(r.list, r.from, ctx);

    // 4. cards that came or went without a match (should not happen in play)
    for (const c of fresh) {
      this.toRest(c);
      if (!calm) c.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
    }
    for (const c of goneCards) {
      if (!c) continue;
      this.cards.delete(c.key);
      const a = c.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm ? 0 : 150, fill: 'forwards' });
      a.finished.catch(() => {}).then(() => c.el.remove());
    }
  }

  // ── flights ───────────────────────────────────────────────────────

  liftScale() { return this.L && this.L.d.tablet ? LM.liftTablet : LM.lift; }

  group(run) {
    const g = { members: [], events: [], timers: [], done: false, onEnd: null, promise: null, resolve: null };
    g.promise = new Promise((r) => { g.resolve = r; });
    if (run) run.groups.push(g);
    return g;
  }

  /** @param {object} [o] hideAfter: vanish when its own flight ends, until the group ends */
  add(g, c, f, o = {}) { g.members.push({ c, f, hideAfter: !!o.hideAfter, settled: false }); }

  /** Start group `g`: every member's keyframes, its timed events, its end. */
  launch(g) {
    if (!g.members.length) {
      g.done = true;
      for (const ev of g.events) ev.fn();
      if (g.onEnd) g.onEnd();
      g.resolve();
      return g;
    }
    const speed = this.opts.speed;
    const { cw, ch } = this.L.d;
    // a card flies in one group at a time: one still flying elsewhere lands first
    const others = new Set();
    for (const m of g.members) if (m.c.group && m.c.group !== g) others.add(m.c.group);
    for (const o of others) this.finish(o, true);
    this.groups.add(g);
    let left = g.members.length;
    for (const m of g.members) {
      const c = m.c;
      m.g = g;
      c.group = g;
      if (c.el.parentNode !== this.air) this.air.append(c.el);
      const S = sample(m.f, cw, ch, speed);
      const P0 = pose(m.f, 0);
      c.el.classList.add('fly');
      c.el.classList.remove('hid');
      c.el.style.zIndex = String(FLY_Z + (++this.zSeq));
      c.el.style.transform = matrix(P0.x, P0.y, cw, ch, P0.angle, P0.scale, P0.sx, P0.sy);
      c.el.style.visibility = '';
      c.el.dataset.d = '0';
      c.fa.classList.remove('dim');
      c.lf.style.opacity = String(P0.lift);
      const timing = { duration: S.duration, delay: S.delay, fill: 'forwards', easing: 'linear' };
      const frames = S.fade ? S.card.map((k, i) => ({ ...k, opacity: S.fade[i].opacity })) : S.card;
      const anims = [c.el.animate(frames, timing), c.lf.animate(S.lift, timing)];
      if (S.flip) {
        c.fl.classList.add('turn');
        c.fl.style.transform = 'perspective(833px) rotateY(0deg)';
        this.showFace(c, m.f.startFace);
        if (c.fbUp !== m.f.endFace) {
          c.fbUp = m.f.endFace;
          c.fb.className = `fb ${m.f.endFace ? 'up' : 'dn'}`;
          c.fbImg.src = m.f.endFace ? this.art.face(c.id) : this.art.back();
        }
        anims.push(c.fl.animate(S.flip, timing));
      } else {
        c.fl.classList.remove('turn');
        this.showFace(c, m.f.startFace);
      }
      c.anims = anims;
      Promise.all(anims.map((a) => a.finished)).then(() => {
        if (m.settled || g.done) return;
        // a deal keeps every landed card drawn at its slot until the last is
        // down, then shows them all at once (the app's flyBatch): one repaint
        if (g.batch) { m.landed = true; if (--left === 0) this.finish(g, true); return; }
        if (m.hideAfter) { if (c.group === g) { this.dropAnims(c); c.el.style.visibility = 'hidden'; } m.settled = true; }
        else this.settle(m);
        if (--left === 0) this.finish(g, true);
      }, () => {});
    }
    for (const ev of g.events) {
      g.timers.push(setTimeout(() => { if (!ev.fired && !g.done) { ev.fired = true; ev.fn(); } }, ev.at * speed));
    }
    return g;
  }

  dropAnims(c) {
    const a = c.anims;
    c.anims = null;
    if (a) for (const x of a) x.cancel();
  }

  /** Member `m` has landed: show it at rest. */
  settle(m) {
    m.settled = true;
    const c = m.c;
    // another group (or the hand) owns this card now: its picture is theirs
    if (c.group !== m.g) return;
    c.group = null;
    if (c.held) { this.dropAnims(c); return; }
    this.toRest(c);
    this.dropAnims(c);
  }

  /**
   * End group `g` now. With `land`, it finishes as if it had flown (its
   * touch-down events fire); without, it is cancelled (a new deal).
   */
  finish(g, land) {
    if (g.done) return;
    g.done = true;
    for (const tmr of g.timers) clearTimeout(tmr);
    for (const m of g.members) {
      if (m.c.group === g || !m.settled) { m.settled = false; this.settle(m); }
    }
    if (land) for (const ev of g.events) if (!ev.fired) { ev.fired = true; ev.fn(); }
    this.groups.delete(g);
    const end = land ? g.onEnd : g.onCancel;
    if (end) end();
    if (this.dealing === g) this.dealing = null;
    g.resolve();
    this.updateWells();
  }

  /** Land, on the spot, every flight carrying any of `cards`. */
  landCards(cards) {
    const gs = new Set();
    for (const c of cards) if (c && c.group) gs.add(c.group);
    for (const g of gs) this.finish(g, true);
  }

  landAll() { for (const g of [...this.groups]) this.finish(g, true); }
  cancelAll() { for (const g of [...this.groups]) this.finish(g, false); this.dealing = null; }

  /** A card turning over where it lies (a reveal, or an undone one). */
  flipCard(c, delay, toUp, ctx) {
    const g = this.group(ctx.run);
    const f = flipInPlace({ x: c.x, y: c.y }, { delay: ctx.calm ? 0 : delay, toUp, ch: this.L.d.ch, calm: ctx.calm });
    this.add(g, c, f);
    if (toUp && ctx.cause !== 'undo' && ctx.cause !== 'redo') {
      // heard the moment the card stands edge-on
      g.events.push({ at: (ctx.calm ? 0 : delay) + (ctx.calm ? 60 : LM.flip / 2), fn: () => this.feel('flip', { ref: c.ref, index: c.index }) });
    }
    this.launch(g);
  }

  /** Cards that stay in their pile but change place: a flat slide. */
  slide(cards, ctx, draw) {
    const g = this.group(ctx.run);
    const { fan } = this.L.d;
    for (const c of cards) {
      const b = ctx.before.get(c);
      const from = { x: b.x, y: b.y };
      let travel = 200, fadeOut = false, end = { x: c.x, y: c.y }, curve = Curves.easeOutCubic;
      if (draw && c.ref === 'waste') {
        if (draw.drawn > 1) travel = LM.drawFlight;
        else if (draw.wasteBefore >= 3) travel = Math.round(LM.drawFlight * 0.65);
        else travel = 138;
      } else if (c.ref !== 'waste' && KIND(c.ref) !== 'tableau') {
        curve = Curves.emphasizedDecelerate;
      }
      const f = ctx.calm ? flight({ start: from, end, travel: CALM_MS, curve: Curves.easeOut })
        : flight({ start: from, end, travel, curve, fadeOut });
      this.add(g, c, f);
    }
    // Draw 1 onto a full fan: the fan's first card slides one slot further and slips under
    if (draw && draw.drawn === 1 && draw.wasteBefore >= 3 && !ctx.calm) {
      const waste = this.pileCards('waste');
      const under = waste[waste.length - 4];
      if (under && !cards.includes(under)) {
        this.landCards([under]);
        const at = { x: under.x, y: under.y };
        const f = flight({ start: at, end: { x: at.x - fan, y: at.y }, travel: Math.round(LM.drawFlight * 0.65), curve: Curves.easeOutCubic, fadeOut: true });
        this.add(g, under, f);
      }
    }
    this.launch(g);
  }

  /** A run moving between piles (tap, hint replay, undo, auto): the Lively flight, cards 30 ms apart. */
  flyRun(list, fromRef, toRef, ctx) {
    const g = this.group(ctx.run);
    const stack = list.length > 1;
    list.forEach((c, i) => {
      const b = ctx.before.get(c);
      const f = livelyFlight({ x: b.x, y: b.y }, { x: c.x, y: c.y }, {
        delay: i * LM.stackLag, duration: ctx.cause === 'auto' ? LM.autoFlight : undefined,
        startFace: b.up, endFace: c.up, stackMember: stack, lift: this.liftScale(), calm: ctx.calm,
      });
      this.add(g, c, f);
    });
    this.contact(g, fromRef, toRef, list, ctx);
    this.launch(g);
  }

  /** The glide out of the player's hand onto the pile the drop chose. */
  flyFromHand(list, toRef, ctx) {
    const rel = this.release;
    rel.used = true;
    const g = this.group(ctx.run);
    list.forEach((c, i) => {
      const k = rel.cards.indexOf(c);
      const p = rel.poses[k >= 0 ? k : i];
      c.held = false;
      const f = handFlight({ x: p.x, y: p.y }, { x: c.x, y: c.y }, {
        index: i, scale: p.scale, lean: p.lean, lift: p.lift, calm: ctx.calm,
      });
      this.add(g, c, f);
    });
    // a run the drop didn't take (should not happen) goes home
    for (const c of rel.cards) if (!list.includes(c)) c.held = false;
    this.contact(g, rel.ref, toRef, list, ctx);
    this.launch(g);
    this.release = null;
  }

  /** Klondike: the stock's top card(s) turn face up onto the waste. */
  drawToWaste(list, ctx) {
    // the stock's top card leaves first (and, in Draw 3, ends lowest of the three)
    list.sort((p, q) => ctx.before.get(q).index - ctx.before.get(p).index);
    const g = this.group(ctx.run);
    const n = list.length;
    const { ch } = this.L.d;
    list.forEach((c, i) => {
      const b = ctx.before.get(c);
      const from = { x: b.x, y: b.y }, to = { x: c.x, y: c.y };
      const f = n === 1
        ? livelyFlight(from, to, { duration: LM.drawFlight, startFace: false, endFace: true, flipFrom: 0.05, flipTo: 0.7,
          spinDeg: -LM.drawSpinDeg, arcOverride: ch * 0.15, lift: this.liftScale(), calm: ctx.calm })
        : livelyFlight(from, to, { delay: i * LM.drawStagger, duration: LM.drawFlight, startFace: false, endFace: true,
          spinDeg: -LM.drawSpinDeg, arc: false, stackMember: true, lift: this.liftScale(), calm: ctx.calm });
      this.add(g, c, f);
    });
    for (let i = 0; i < (ctx.calm ? 1 : n); i++) {
      const at = ctx.calm ? 60 : n === 1 ? LM.drawFlight * 0.375 : LM.drawStagger * i + LM.drawFlight * 0.525;
      g.events.push({ at, fn: () => this.feel('draw', { count: n }) });
    }
    this.contact(g, 'stock', 'waste', list, ctx);
    this.launch(g);
  }

  /** Klondike: the empty stock takes the waste back; the top six fly, the rest wait under them. */
  recycle(list, ctx) {
    const g = this.group(ctx.run);
    const fly = list.slice(-6);
    for (const c of list) if (!fly.includes(c)) c.el.style.visibility = 'hidden';
    fly.forEach((c, i) => {
      const b = ctx.before.get(c);
      const f = livelyFlight({ x: b.x, y: b.y }, { x: c.x, y: c.y }, {
        delay: i * 14, duration: 260, startFace: true, endFace: false, arc: false,
        stackMember: fly.length > 1, lift: this.liftScale(), calm: ctx.calm,
      });
      this.add(g, c, f);
    });
    // the deck reappears whole as the packet lands
    const under = list.filter((c) => !fly.includes(c));
    g.onEnd = () => { for (const c of under) if (!c.group && !c.held) this.toRest(c); };
    g.onCancel = g.onEnd;
    this.feel('recycle', { count: list.length });
    this.contact(g, 'waste', 'stock', list, ctx);
    this.launch(g);
  }

  /** Spider: one row dealt from the stock, a card to each column, 40 ms apart. */
  dealRow(list, ctx) {
    list.sort((p, q) => +p.ref.slice(1) - +q.ref.slice(1));
    const g = this.group(ctx.run);
    list.forEach((c, i) => {
      const b = ctx.before.get(c);
      const f = livelyFlight({ x: b.x, y: b.y }, { x: c.x, y: c.y }, {
        delay: i * 40, duration: LM.dealFlight, startFace: false, endFace: c.up,
        spinDeg: LM.dealSpinDeg, lift: this.liftScale(), calm: ctx.calm,
      });
      this.add(g, c, f);
      g.events.push({ at: f.landAt, fn: () => this.feel('dealTick', { ref: c.ref, index: c.index }) });
    });
    // the row turns over in the air: one flip sound, at the first card's edge-on frame
    g.events.push({ at: ctx.calm ? 60 : LM.dealFlight * 0.525, fn: () => this.feel('rowFlip', {}) });
    g.batch = true;
    this.dealing = g;
    g.onEnd = () => this.feel('dealDone', { game: 'spider', row: true });
    this.launch(g);
  }

  /**
   * Spider: a finished K → A run goes home. The fan gathers into its King's
   * place (240 ms, flat), then the King flies to its slot in the row of kings
   * (380 ms) and the run shows there as it lands (spider_game_scene.dart:2742).
   */
  flyRunHome(list, fromRef, ctx) {
    const g = this.group(ctx.run);
    const king = list.find((c) => c.id % 13 === 12) || list[0];
    // a dropped card that finished the run gathers in from the hand
    const rel = ctx.cause === 'drop' && this.release && !this.release.stale ? this.release : null;
    const startOf = (c) => {
      const k = rel ? rel.cards.indexOf(c) : -1;
      if (k >= 0) { c.held = false; rel.used = true; return { x: rel.poses[k].x, y: rel.poses[k].y }; }
      const b = ctx.before.get(c);
      return { x: b.x, y: b.y };
    };
    const kingAt = startOf(king);
    const gather = ctx.calm ? CALM_MS : 240;
    for (const c of list) {
      if (c === king) continue;
      this.add(g, c, flight({ start: startOf(c), end: kingAt, travel: gather, curve: ctx.calm ? Curves.easeOut : Curves.easeOutCubic }), { hideAfter: true });
    }
    if (rel && rel.used && this.release === rel) this.release = null;
    const f = ctx.calm
      ? flight({ start: kingAt, end: { x: king.x, y: king.y }, delay: gather, travel: CALM_MS, curve: Curves.easeOut })
      : livelyFlight(kingAt, { x: king.x, y: king.y }, { delay: gather, duration: 380, lift: this.liftScale() });
    // added last, so the King flies above the gathered run
    this.add(g, king, f);
    g.events.push({ at: f.landAt, fn: () => this.feel('runHome', { from: fromRef, count: list.length, ids: list.map((c) => c.id) }) });
    g.onEnd = () => this.maybeSweep();
    this.launch(g);
  }

  /** The touch-down event of a move: what the app's _landingFeedback plays. */
  contact(g, fromRef, toRef, list, ctx) {
    const head = g.members[0];
    if (!head) return;
    g.events.push({
      at: head.f.landAt,
      fn: () => this.feel('land', { from: fromRef, to: toRef, toKind: KIND(toRef), count: list.length, cause: ctx.cause, ids: list.map((c) => c.id) }),
    });
  }

  /** Spider: one light sweep across the board when a run leaves no face-down card on it. */
  maybeSweep() {
    if (!this.vm || this.vm.game !== 'spider' || this.opts.reduceMotion) return;
    const runs = this.L.piles.get('done').runs;
    if (runs >= 8) return;
    const anyDown = this.vm.piles.some((p) => p.kind === 'tableau' && p.cards.some((c) => !c.up));
    if (anyDown || this.sweepEl) return;
    const s = h('div', 'sweep', this.layer);
    const band = h('i', '', s);
    this.sweepEl = s;
    const a = band.animate([{ transform: 'translate(-50%,-50%)' }, { transform: 'translate(50%,50%)' }],
      { duration: 700 * this.opts.speed, easing: 'cubic-bezier(.42,0,.58,1)' });
    a.finished.catch(() => {}).then(() => { s.remove(); this.sweepEl = null; });
  }

  feel(event, info) {
    const f = this.hd.onFeel;
    if (f) { try { f(event, info); } catch (e) { console.error(e); } }
  }

  // ── decor: wells, rings, the stock's edge, the suit pill, the carving ──

  decor() {
    const L = this.L;
    const vm = this.vm;
    const { cw, ch } = L.d;
    for (const l of [this.layer, this.air]) {
      const st = l.style;
      st.setProperty('--cw', `${cw}px`);
      st.setProperty('--ch', `${ch}px`);
      st.setProperty('--r', `${cw * 0.08}px`);
      st.setProperty('--wr', `${cw * 0.12}px`);
      st.setProperty('--amark', `${ch * 0.42}px`);
      l.dataset.game = vm.game;
      l.classList.toggle('tablet', L.d.tablet);
    }

    const cv = L.carve;
    this.carve.dataset.game = vm.game;
    Object.assign(this.carve.style, { left: `${cv.x}px`, top: `${cv.y}px`, width: `${cv.w}px`, height: `${cv.h}px` });

    if (this.decorGame !== vm.game) {
      for (const e of this.wells.values()) e.remove();
      for (const e of this.rings.values()) e.remove();
      this.wells.clear();
      this.rings.clear();
      if (this.leaves) { this.leaves.remove(); this.leaves = null; }
      if (this.pill) { this.pill.remove(); this.pill = null; }
      this.decorGame = vm.game;
      for (const ref of REFS[vm.game]) {
        const kind = KIND(ref);
        if (kind === 'tableau' || kind === 'foundation' || kind === 'cell' || (kind === 'stock' && vm.game === 'klondike')) {
          const w = h('div', `well ${kind}`, this.layer);
          w.dataset.ref = ref;
          if (kind === 'foundation') {
            // a mark on the felt, not text: nothing to read aloud (the app's ExcludeSemantics)
            const a = h('b', 'amark', w);
            a.textContent = 'A';
            a.setAttribute('aria-hidden', 'true');
          }
          this.wells.set(ref, w);
        }
        if (kind === 'tableau' || kind === 'foundation' || kind === 'cell') {
          const r = h('i', 'ring', this.layer);
          this.rings.set(ref, r);
        }
      }
      if (vm.game === 'klondike') {
        this.leaves = h('div', 'lvs', this.layer);
        for (let i = 5; i >= 1; i--) { const lv = h('i', '', this.leaves); lv.style.setProperty('--i', String(i)); }
      }
      if (vm.game === 'spider') this.pill = h('div', 'pill', this.layer);
    }

    for (const [ref, w] of this.wells) {
      const p = L.piles.get(ref);
      w.style.transform = `translate(${p.x}px,${p.y}px)`;
    }
    for (const [ref, r] of this.rings) {
      const p = L.piles.get(ref);
      r.style.transform = `translate(${p.ring.x - 3}px,${p.ring.y - 3}px)`;
    }
    const sw = this.wells.get('stock');
    if (sw) this.stockIcon(sw, vm.stockEmptyIcon !== 'none');
    if (this.leaves) {
      const p = L.piles.get('stock');
      this.leaves.style.transform = `translate(${p.x}px,${p.y}px)`;
      this.leaves.style.setProperty('--step', `${p.leafStep}px`);
      this.leaves.dataset.n = String(p.leaves);
    }
    if (this.pill) this.suitPill();
  }

  /** The empty Klondike stock: the recycle mark, with "Tap to reset" under it when it fits. */
  stockIcon(w, on) {
    if (w.dataset.icon !== String(on)) {
      w.dataset.icon = String(on);
      w.textContent = '';
      if (on) {
        const box = h('div', 'reset', w);
        const svg = document.createElementNS(SVGNS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(SVGNS, 'path');
        path.setAttribute('d', REFRESH);
        svg.append(path);
        box.append(svg);
        const label = h('span', '', box);
        label.textContent = t('tapToReset');
        label.dir = document.documentElement.dir || 'auto';
      }
    }
    const label = w.querySelector('.reset span');
    if (label) {
      // 12 px or not at all: a long word or large text leaves the mark alone
      // too long for the slot: the mark stays alone and the words go to the
      // screen reader only (card_pile_widget.dart _resetLabel)
      label.classList.remove('sr');
      const fits = label.scrollWidth <= label.clientWidth + 0.5 && 24 + 4 + label.offsetHeight <= w.clientHeight - 0.5;
      label.classList.toggle('sr', !fits);
    }
  }

  /** Spider's "2 Suits" pill, centred in the top row, clear of both card groups. */
  suitPill() {
    const pl = this.L.pill;
    const e = this.pill;
    const suits = this.vm.suits;
    if (!pl || !suits) { e.hidden = true; return; }
    e.hidden = false;
    if (e.dataset.suits !== String(suits)) {
      e.dataset.suits = String(suits);
      e.textContent = '';
      const inner = h('span', 'in', e);
      const kinds = suits === 1 ? ['spade'] : suits === 2 ? ['spade', 'heart'] : ['spade', 'heart', 'diamond', 'club'];
      const gl = h('span', 'gl', inner);
      for (const k of kinds) {
        const svg = document.createElementNS(SVGNS, 'svg');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('aria-hidden', 'true');
        const p = document.createElementNS(SVGNS, 'path');
        p.setAttribute('d', SUIT_PATH[k]);
        svg.append(p);
        gl.append(svg);
      }
      const label = h('span', 'lb', inner);
      label.textContent = t(suits === 1 ? 'oneSuit' : suits === 2 ? 'twoSuits' : 'fourSuits');
      label.dir = document.documentElement.dir || 'auto';
    }
    e.style.left = `${pl.cx}px`;
    e.style.top = `${pl.cy}px`;
    const inner = e.firstChild;
    inner.style.transform = '';
    const w = e.offsetWidth;
    const k = w > pl.maxW && w > 0 ? pl.maxW / w : 1;
    inner.style.transform = k < 1 ? `scale(${k})` : '';
    e.classList.toggle('won', (this.L.piles.get('done').runs || 0) >= 8);
  }

  /** A well shows when nothing rests on its pile (a card in the air or in the hand doesn't cover it). */
  updateWells() {
    if (!this.vm) return;
    for (const [ref, w] of this.wells) {
      let covered = false;
      for (const c of this.pileCards(ref)) if (!c.group && !c.held) { covered = true; break; }
      w.classList.toggle('covered', covered);
      // a covered well is not there (the stock's "Tap to reset" only counts when the stock is empty)
      w.setAttribute('aria-hidden', String(covered));
    }
  }

  /** Spider and FreeCell dim the cards that can't move (getDimmedCards); a VM may say so itself. */
  applyDim() {
    const vm = this.vm;
    const given = vm.piles.some((p) => p.cards.some((c) => c.dim !== undefined));
    for (const p of vm.piles) {
      const cards = p.cards;
      let from = cards.length;
      if (!given && p.kind === 'tableau' && vm.game !== 'klondike') {
        for (let i = cards.length - 1; i >= 0; i--) {
          if (!cards[i].up) break;
          if (i < cards.length - 1) {
            const a = cards[i].id, b = cards[i + 1].id;
            const ok = vm.game === 'spider'
              ? Math.floor(a / 13) === Math.floor(b / 13) && a % 13 === (b % 13) + 1
              : (Math.floor(a / 13) < 2) !== (Math.floor(b / 13) < 2) && a % 13 === (b % 13) + 1;
            if (!ok) break;
          }
          from = i;
        }
      }
      cards.forEach((cd, i) => {
        const c = this.slots.get(`${p.ref}:${i}`);
        if (!c) return;
        c.dim = given ? !!cd.dim && cd.up : p.kind === 'tableau' && vm.game !== 'klondike' && cd.up && i < from;
        if (!c.group && !c.held) c.fa.classList.toggle('dim', c.dim);
      });
    }
  }

  // ── piles ─────────────────────────────────────────────────────────

  pileCards(ref) {
    const out = [];
    for (let i = 0; ; i++) {
      const c = this.slots.get(`${ref}:${i}`);
      if (!c) return out;
      out.push(c);
    }
  }

  hintRect(p, index) {
    const { cw, ch } = this.L.d;
    const n = this.pileCards(p.ref).length;
    if (p.kind === 'tableau' && n) {
      const i = Math.max(0, Math.min(index, n - 1));
      const y1 = p.slots[i].y, y2 = p.slots[n - 1].y + ch;
      return { x: p.x - 3, y: y1 - 3, w: cw + 6, h: y2 - y1 + 6 };
    }
    if (p.kind === 'stock' && this.vm.game === 'spider') {
      const top = p.top || p;
      return { x: top.x - 3, y: top.y - 3, w: cw + 6, h: ch + 6 };
    }
    const at = p.ring || p;
    return { x: at.x - 3, y: at.y - 3, w: cw + 6, h: ch + 6 };
  }

  /** What a press on element `el` means. */
  hitOf(el) {
    const vm = this.vm;
    if (el.classList.contains('lvs')) return { kind: 'stock', ref: 'stock' };
    if (el.classList.contains('well')) {
      const ref = el.dataset.ref;
      return ref === 'stock' ? { kind: 'stock', ref } : { kind: 'empty', ref, index: -1, well: el };
    }
    const c = el._card;
    if (!c || c.group || c.held) return null;
    const kind = KIND(c.ref);
    if (kind === 'stock') return { kind: 'stock', ref: 'stock' };
    if (kind === 'done') return null;
    const n = vm.byRef.get(c.ref).cards.length;
    const top = c.index === n - 1;
    if (kind === 'tableau') return c.up ? { kind: 'card', ref: c.ref, index: c.index, c, drag: true } : null;
    if (kind === 'waste' || kind === 'foundation' || kind === 'cell') return top ? { kind: 'card', ref: c.ref, index: c.index, c, drag: true } : null;
    return null;
  }

  // ── touch and mouse ───────────────────────────────────────────────

  pointIn(e) {
    const r = this.stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  onDown(e) {
    if (this.press || this.drag || !this.vm) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.dealing || this.opts.locked) return;
    const el = e.target.closest('.sc,.well,.lvs');
    if (!el) return;
    const hit = this.hitOf(el);
    if (!hit) return;
    if (e.pointerType === 'mouse') e.preventDefault();
    const p = this.pointIn(e);
    this.press = { ...hit, id: e.pointerId, type: e.pointerType, x0: p.x, y0: p.y, el, samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }], dead: false };
    // captured by the layer, which never moves (a held card changes layers)
    try { this.layer.setPointerCapture(e.pointerId); } catch { /* a pointer the page lost */ }
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
    window.addEventListener('pointercancel', this._cancel);
    this.pressScale(true);
  }

  pressScale(on) {
    const pr = this.press;
    if (!pr) return;
    if (pr.kind === 'card') pr.c.ps.classList.toggle('pr', on);
    else if (pr.kind === 'empty') pr.well.classList.toggle('pr', on);
    else if (pr.kind === 'stock') {
      const cards = this.pileCards('stock');
      if (cards.length) for (const c of cards.slice(-10)) c.ps.classList.toggle('pr', on);
      else { const w = this.wells.get('stock'); if (w) w.classList.toggle('pr', on); }
    }
  }

  onMove(e) {
    const pr = this.press;
    if (!pr || e.pointerId !== pr.id) return;
    pr.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    if (pr.samples.length > 12) pr.samples.shift();
    const p = this.pointIn(e);
    if (this.drag) {
      this.drag.hand.to(p.x - this.drag.grab.x, p.y - this.drag.grab.y);
      this.drag.at = p;
      this.hover(p);
      return;
    }
    if (pr.dead) return;
    const slop = pr.type === 'mouse' ? 5 : 10;
    if (Math.hypot(p.x - pr.x0, p.y - pr.y0) <= slop) return;
    if (pr.kind !== 'card' || !pr.drag) { pr.dead = true; this.pressScale(false); return; }
    const ok = this.hd.onDragStart ? this.hd.onDragStart(pr.ref, pr.index) !== false : true;
    if (!ok || !this.vm) { pr.dead = true; this.pressScale(false); return; }
    this.beginDrag(pr, p);
  }

  beginDrag(pr, p) {
    this.pressScale(false);
    const run = this.pileCards(pr.ref).slice(pr.index);
    if (!run.length || run[0] !== pr.c) { pr.dead = true; return; }
    this.landCards(run);
    const pile = this.L.piles.get(pr.ref);
    if (pile.kind === 'tableau') this.freeze = { ref: pr.ref, fd: pile.fd, fu: pile.fu };
    const head = run[0];
    const fan = pile.kind === 'tableau' ? pile.fu : 0;
    const hand = new Hand(run.map((c) => ({ x: c.x, y: c.y })), { fan, tablet: this.L.d.tablet, calm: this.opts.reduceMotion });
    const grab = { x: pr.x0 - head.x, y: pr.y0 - head.y };
    hand.to(p.x - grab.x, p.y - grab.y);
    run.forEach((c, i) => {
      c.held = true;
      this.air.append(c.el);
      c.el.classList.add('held');
      c.el.style.zIndex = String(HELD_Z + i);
      c.el.dataset.d = '0';
      c.fa.classList.remove('dim');
      c.lf.style.opacity = String(Hand.liftOf(i));
    });
    // every pile the run could land on glows softly; the one under it brightly
    const legal = new Set();
    for (const ref of REFS[this.vm.game]) {
      const k = KIND(ref);
      if (ref === pr.ref || !(k === 'tableau' || k === 'foundation' || k === 'cell')) continue;
      if (this.hd.canDrop && this.hd.canDrop(pr.ref, pr.index, ref)) legal.add(ref);
    }
    this.drag = { ref: pr.ref, index: pr.index, run, hand, grab, legal, hovered: null, at: p, last: performance.now() };
    for (const [ref, r] of this.rings) r.dataset.on = legal.has(ref) ? '1' : '';
    this.hover(p);
    this.updateWells();
    this.feel('pickup', { ref: pr.ref, index: pr.index, count: run.length });
    const step = (now) => {
      const d = this.drag;
      if (!d) return;
      const dt = now - d.last;
      d.last = now;
      if (d.hand.tick(dt)) this.drawHand();
      this.dragFrame = requestAnimationFrame(step);
    };
    this.drawHand();
    this.dragFrame = requestAnimationFrame(step);
  }

  drawHand() {
    const d = this.drag;
    if (!d) return;
    const { cw, ch } = this.L.d;
    const s = d.hand.scale;
    d.run.forEach((c, i) => {
      const p = d.hand.pos[i];
      c.el.style.transform = matrix(p.x, p.y, cw, ch, d.hand.leanOf(i), s);
    });
  }

  /** The pile whose drop zone is under point `p` (a column's runs 300 px below it). */
  pileAt(p) {
    for (const [ref, q] of this.L.piles) {
      const k = q.kind;
      if (!(k === 'tableau' || k === 'foundation' || k === 'cell')) continue;
      const z = q.zone;
      if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) return ref;
    }
    return null;
  }

  hover(p) {
    const d = this.drag;
    const ref = this.pileAt(p);
    const hov = ref && ref !== d.ref && d.legal.has(ref) ? ref : null;
    if (hov === d.hovered) return;
    if (d.hovered) this.rings.get(d.hovered).dataset.on = '1';
    if (hov) this.rings.get(hov).dataset.on = '2';
    d.hovered = hov;
  }

  unlisten() {
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._cancel);
  }

  onUp(e, cancelled) {
    const pr = this.press;
    if (!pr || e.pointerId !== pr.id) return;
    this.press = null;
    this.unlisten();
    try { this.layer.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (this.drag) {
      if (cancelled) { this.returnHand(true); return; }
      this.dropHand(e, pr);
      return;
    }
    pr.samples.length = 0;
    // the scale-down eases back while the tap is answered
    this.press = pr;
    this.pressScale(false);
    this.press = null;
    if (cancelled || pr.dead) return;
    if (pr.kind === 'stock') { if (this.hd.onStock) this.hd.onStock(); return; }
    if (pr.kind === 'empty') { if (this.hd.onTap) this.hd.onTap(pr.ref, -1); return; }
    if (pr.kind === 'card' && this.hd.onTap) this.hd.onTap(pr.ref, pr.index);
  }

  /**
   * Let go: on a pile that takes the run; else a hard upward flick sends a
   * single card home; else the magnet looks for a legal pile within 0.9 card
   * widths of where it was let go; else it glides back (the app's
   * _handleDragMissed, resolveFoundationFlick, resolveMagneticDrop).
   */
  dropHand(e, pr) {
    const d = this.drag;
    const p = this.pointIn(e);
    d.hand.to(p.x - d.grab.x, p.y - d.grab.y);
    const v = velocityOf(pr.samples, e.timeStamp);
    const { cw, ch } = this.L.d;
    // the plain rule for the pile under the finger (the glow asked the same);
    // the flick and the magnet ask with { magnet: true }, the game's stricter
    // rule for a near miss (FreeCell: never snap into a free cell)
    const ask = (ref, magnet) => (this.hd.canDrop
      ? !!(magnet ? this.hd.canDrop(d.ref, d.index, ref, { magnet: true }) : this.hd.canDrop(d.ref, d.index, ref))
      : false);
    let to = null;
    const under = this.pileAt(p);
    if (under && under !== d.ref && (d.legal.has(under) || ask(under, false))) to = under;
    if (!to && d.run.length === 1 && v.y < -1500 && Math.abs(v.y) >= Math.abs(v.x)) {
      for (let i = 0; i < 4 && !to; i++) {
        const ref = `f${i}`;
        if (ref !== d.ref && this.L.piles.has(ref) && ask(ref, true)) to = ref;
      }
    }
    if (!to) {
      const c = { x: p.x - d.grab.x + cw / 2, y: p.y - d.grab.y + ch / 2 };
      const near = [];
      for (const [ref, q] of this.L.piles) {
        if (ref === d.ref) continue;
        const dist = Math.hypot(q.landing.x - c.x, q.landing.y - c.y);
        if (dist <= cw * MAGNET) near.push([dist, ref]);
      }
      near.sort((a, b) => a[0] - b[0]);
      for (const [, ref] of near) if (ask(ref, true)) { to = ref; break; }
    }
    if (!to) { this.returnHand(true); return; }
    // freeze the hand where it is; the 'drop' render flies it on from there
    cancelAnimationFrame(this.dragFrame);
    this.release = {
      ref: d.ref, index: d.index, cards: d.run, used: false, stale: false,
      poses: d.run.map((c, i) => ({ x: d.hand.pos[i].x, y: d.hand.pos[i].y, scale: d.hand.scale, lean: d.hand.leanOf(i), lift: Hand.liftOf(i) })),
    };
    const rel = this.release;
    this.endDrag();
    let ok = false;
    try { ok = this.hd.onDrop ? !!this.hd.onDrop(rel.ref, rel.index, to) : false; } catch (err) { console.error(err); }
    if (rel.used) return;
    if (!ok) { this.flyHome(rel, true); return; }
    // accepted, but the view hasn't come yet: wait a moment, then send the run home
    const wait = () => {
      if (rel.used || this.release !== rel) return;
      // a view still waiting for a face to decode keeps the run in the hand
      if (this.queue.length) { setTimeout(wait, 100); return; }
      this.flyHome(rel, false);
    };
    setTimeout(wait, 600);
  }

  /** The run goes back to its pile from wherever the hand has it. */
  returnHand(polite, quiet) {
    const d = this.drag;
    if (!d) return;
    // the finger is still down: it may not pick the run up again
    if (this.press) this.press.dead = true;
    cancelAnimationFrame(this.dragFrame);
    const rel = {
      ref: d.ref, index: d.index, cards: d.run, used: false, stale: false,
      poses: d.run.map((c, i) => ({ x: d.hand.pos[i].x, y: d.hand.pos[i].y, scale: d.hand.scale, lean: d.hand.leanOf(i), lift: Hand.liftOf(i) })),
    };
    this.endDrag();
    if (quiet) { for (const c of rel.cards) { c.held = false; this.toRest(c); } this.updateWells(); return; }
    this.flyHome(rel, polite);
  }

  flyHome(rel, polite) {
    if (this.release === rel) this.release = null;
    rel.used = true;
    const g = this.group(null);
    rel.cards.forEach((c, i) => {
      c.held = false;
      const p = rel.poses[i];
      const f = handFlight({ x: p.x, y: p.y }, { x: c.x, y: c.y }, {
        index: i, scale: p.scale, lean: p.lean, lift: p.lift, isReturn: true, calm: this.opts.reduceMotion,
      });
      this.add(g, c, f);
    });
    if (polite) this.feel('return', { ref: rel.ref, index: rel.index, count: rel.cards.length });
    this.launch(g);
    this.updateWells();
  }

  /** The hand is empty: rings fade, the column's close-up is free again. */
  endDrag() {
    const d = this.drag;
    if (!d) return;
    cancelAnimationFrame(this.dragFrame);
    this.drag = null;
    for (const r of this.rings.values()) r.dataset.on = '';
    if (this.freeze) {
      this.freeze = null;
      if (this.vm) {
        // re-read the source column without the freeze (its run may have left)
        this.L = layout(this.vm, this.W(), this.H(), this.insets, { leftHanded: this.opts.leftHanded });
        for (const [k, c] of this.slots) {
          const [ref, i] = splitKey(k);
          if (ref !== d.ref) continue;
          const s = this.slot(ref, i);
          if (Math.abs(s.x - c.x) > 0.5 || Math.abs(s.y - c.y) > 0.5) {
            c.x = s.x; c.y = s.y;
            if (!c.group && !c.held && !d.run.includes(c)) this.toRest(c);
          }
        }
        const r = this.rings.get(d.ref);
        const p = this.L.piles.get(d.ref);
        if (r && p) r.style.transform = `translate(${p.ring.x - 3}px,${p.ring.y - 3}px)`;
      }
    }
  }
}

/** The distinct ids a view shows face up. */
function upIds(vm) {
  const s = new Set();
  for (const p of vm.piles) for (const c of p.cards) if (c.up) s.add(c.id);
  return [...s];
}

/** The view model with every ref the game has, and a lookup by ref. */
function normalize(vm) {
  const refs = REFS[vm.game];
  if (!refs) throw new Error(`table: unknown game ${vm.game}`);
  const given = new Map((vm.piles || []).map((p) => [p.ref, p]));
  const piles = refs.map((ref) => {
    const p = given.get(ref);
    return { ref, kind: KIND(ref), cards: p ? p.cards.map((c) => ({ id: c.id, up: !!c.up, dim: c.dim })) : [] };
  });
  return { ...vm, piles, byRef: new Map(piles.map((p) => [p.ref, p])) };
}

function same(a, b) {
  return a.piles.every((p) => !changed(a, b, p.ref));
}

function changed(a, b, ref) {
  const x = a.byRef.get(ref), y = b.byRef.get(ref);
  if (!x || !y || x.cards.length !== y.cards.length) return true;
  return x.cards.some((c, i) => c.id !== y.cards[i].id || c.up !== y.cards[i].up);
}

/** Order of two cards in the piles they came from (bottom first). */
function ctx_index(before, p, q) {
  const a = before.get(p), b = before.get(q);
  return a.ref === b.ref ? a.index - b.index : a.ref < b.ref ? -1 : 1;
}

function splitKey(k) {
  const i = k.lastIndexOf(':');
  return [k.slice(0, i), +k.slice(i + 1)];
}

export { CARD_RATIO };
