/**
 * The table's geometry: where every pile, well and card sits, for Klondike,
 * Spider and FreeCell. Pure (no DOM), so it can be checked in Node.
 *
 * Port of the scenes' `_calculateCardDimensions` and build trees:
 *   Klondike  lib/game/scenes/solitaire_game_scene.dart:1742 (sizes),
 *             :1838 (top row), :1290 (tableau), :1428 (landscape)
 *   Spider    lib/game/scenes/spider_game_scene.dart:1110, :1564, :1613, :1657, :1726
 *   FreeCell  lib/game/scenes/freecell_game_scene.dart:828, :1419, :1131
 * plus one web-only rule (owner's board pick 3B): a tableau column that would
 * reach the toolbar closes up — face-down steps first, then its face-up steps,
 * never below a readable corner unless there is no other way.
 *
 * Modes: portrait phones use the app's phone layout, portrait tablets
 * (shortest side >= 600) the app's tablet-portrait one, and every landscape
 * stage (phones too, which the app locks to portrait) the app's
 * tablet-landscape layout.
 */

/** GameConstants.cardWidth / cardHeight (constants.dart:16). */
export const CARD_RATIO = 1.5;
/** constants.dart:26–32: tableau face-down 15, face-up 25, waste fan 18. */
const FD = 15;
const FU = 25;
const FAN = 18;
/** The corner (rank + suit) fills the top 27.1 % of every Classic face (measured on the art). */
export const CORNER = 0.271;
/** CardPileWidget: a tableau column's drop zone runs 300 px below its last card (card_pile_widget.dart:184). */
export const DROP_BELOW = 300;
/** game_scene_mixin.dart:251: a missed drop still lands within 0.9 card widths of a pile. */
export const MAGNET = 0.9;
/** Keep a closed-up column this far above the toolbar's top edge. */
const BAR_CLEAR = 4;

const N_COLS = { klondike: 7, spider: 10, freecell: 8 };

/**
 * Phone, tablet-portrait or landscape, as the app decides it
 * (`shortestSide >= 600`, `width > height`).
 * @param {number} W stage width
 * @param {number} H stage height
 */
export function modeOf(W, H) {
  const land = W > H;
  const tablet = Math.min(W, H) >= 600;
  return { land, tablet, kind: land ? 'land' : tablet ? 'tabPort' : 'phone' };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Card size, gaps and fan steps (the scenes' _calculateCardDimensions).
 * @param {'klondike'|'spider'|'freecell'} game
 * @param {number} W
 * @param {number} H
 * @param {{top:number,bottom:number}} insets
 */
export function dims(game, W, H, insets) {
  const m = modeOf(W, H);
  let cw, sp, fu, fd, fan;
  if (m.kind === 'phone') {
    if (game === 'klondike') {
      cw = W / 8.2;
      sp = clamp((W - 7 * cw - 4) / 6, 4, 8);
      fu = FU; fd = FD;
    } else if (game === 'spider') {
      cw = W / 11.5; sp = 4; fu = FU * 0.85; fd = FD * 0.85;
    } else {
      cw = W / 9.5; sp = 6; fu = FU; fd = FD;
    }
    fan = FAN;
  } else if (m.kind === 'land') {
    const byWidth = game === 'klondike' ? (W - 80) / 9.5 : (W - 80) / 12;
    // The fixed chrome the app subtracts (HUD + the gaps under it + toolbar
    // + ~30 of margins), floored at 230 on tablets as the app does. The floor
    // exists for the app's banner ad; on a landscape PHONE (a web-only case,
    // the app is portrait-only there) it would leave ~20 px cards, so phones
    // use the measured chrome alone.
    const gaps = game === 'spider' ? 4 + 6 : 8;
    const fixed = insets.top + gaps + insets.bottom + 30;
    const overhead = m.tablet ? Math.max(fixed, 230) : fixed;
    const avail = Math.max(m.tablet ? 120 : 60, H - overhead);
    const byHeight = (avail / 4.3) / CARD_RATIO;
    cw = Math.min(byWidth, byHeight);
    sp = cw * (game === 'spider' ? 0.06 : 0.08);
    const k = cw / 120;
    fu = FU * k * 2.1; fd = FD * k * 3; fan = FAN * k * 2;
  } else {
    cw = game === 'klondike' ? W / 9.5 : game === 'spider' ? W / 12 : W / 10.5;
    sp = cw * (game === 'spider' ? 0.08 : 0.10);
    const k = cw / 120;
    fu = FU * k * 2.2; fd = FD * k * 3; fan = FAN * k * 2.2;
  }
  return { ...m, cw, ch: cw * CARD_RATIO, sp, fu, fd, fan };
}

/**
 * The 3B close-up of one column: its face-down and face-up steps.
 * @param {{up:boolean}[]} cards bottom → top
 * @param {number} top y of the column's first card
 * @param {number} limit lowest y the column's last card may reach
 * @param {{ch:number,fd:number,fu:number}} d
 * @returns {{fd:number, fu:number, squeezed:boolean, cut:boolean}}
 */
export function closeUp(cards, top, limit, d) {
  let nd = 0, nu = 0;
  for (let i = 0; i < cards.length - 1; i++) (cards[i].up ? nu++ : nd++);
  let fd = d.fd, fu = d.fu;
  const natural = top + nd * fd + nu * fu + d.ch;
  if (natural <= limit || cards.length < 2) return { fd, fu, squeezed: false, cut: false };
  let need = natural - limit;
  // 1. face-down steps, down to a sliver that still counts the hidden cards
  const fdMin = Math.min(fd, Math.max(4, d.ch * 0.075));
  if (nd) { const c = Math.min(need, nd * (fd - fdMin)); fd -= c / nd; need -= c; }
  // 2. the face-up run, down to a step that still shows each card's corner
  const fuMin = Math.min(fu, d.ch * CORNER + 1);
  if (need > 0.01 && nu) { const c = Math.min(need, nu * (fu - fuMin)); fu -= c / nu; need -= c; }
  // 3. no other way: past the corner, to a sliver
  let cut = false;
  if (need > 0.01 && nu) {
    const floor = Math.min(fu, Math.max(4, d.ch * 0.1));
    const c = Math.min(need, nu * (fu - floor)); fu -= c / nu; need -= c; cut = c > 0.01;
  }
  return { fd, fu, squeezed: true, cut };
}

/**
 * Every pile's place and every card's slot.
 *
 * @param {object} vm the view model (see index.js)
 * @param {number} W stage width
 * @param {number} H stage height
 * @param {{top:number,bottom:number}} insets
 * @param {{leftHanded?:boolean, freeze?:Map<string,{fd:number,fu:number}>}} [opts]
 *   freeze: steps to keep for a column (its run is in the hand)
 */
export function layout(vm, W, H, insets, opts = {}) {
  const game = vm.game;
  const d = dims(game, W, H, insets);
  const lh = !!opts.leftHanded;
  const { cw, ch, sp, fan, tablet } = d;
  const byRef = new Map(vm.piles.map((p) => [p.ref, p]));
  const cardsOf = (ref) => (byRef.get(ref) || { cards: [] }).cards;
  const limit = H - insets.bottom - BAR_CLEAR;
  /** @type {Map<string, object>} */
  const piles = new Map();
  const put = (ref, kind, x, y, extra = {}) => {
    const p = { ref, kind, x, y, w: cw, h: ch, slots: [], ...extra };
    piles.set(ref, p);
    return p;
  };
  const single = (p) => { // foundation / cell / Klondike stock: all on one spot
    const n = cardsOf(p.ref).length;
    for (let i = 0; i < n; i++) p.slots.push({ x: p.x, y: p.y, z: 10 + i });
    p.ring = { x: p.x, y: p.y };
  };

  let tabTop;           // y of the tableau's first row
  let tabLeft, tabRight; // the region the columns centre in
  let pill = null;

  if (game === 'klondike') {
    if (!d.land) {
      const y0 = insets.top + (tablet ? 10 : 8);
      const m = tablet ? sp * 1.2 : 7;
      const fs = tablet ? sp * 0.8 : 7.5;
      const gWS = tablet ? sp * 1.2 : 5;
      const stockX = lh ? m : W - m - cw;
      for (let i = 0; i < 4; i++) {
        const x = lh ? W - m - (4 - i) * cw - (3 - i) * fs : m + i * (cw + fs);
        single(put(`f${i}`, 'foundation', x, y0));
      }
      wastePile(lh ? { left: stockX + cw + gWS } : { right: stockX - gWS }, y0);
      stockPile(stockX, y0);
      tabTop = y0 + ch + (tablet ? 12 : 10);
      tabLeft = 0; tabRight = W;
    } else {
      const y0 = insets.top + 8;
      const availH = limit + BAR_CLEAR - y0;
      const dyn = clamp((availH - 4 * ch) / 3, 0, sp * 0.5);
      const fx = lh ? W - 12 - cw : 12;
      for (let i = 0; i < 4; i++) single(put(`f${i}`, 'foundation', fx, y0 + i * (ch + dyn)));
      const boxW = cw + 2 * fan;
      wastePile(lh ? { left: 12 } : { right: W - 12 }, y0);
      stockPile(lh ? 12 : W - 12 - cw, y0 + ch + sp);
      tabTop = y0;
      tabLeft = lh ? 12 + boxW + 8 : cw + 20;
      tabRight = lh ? W - cw - 20 : W - (8 + boxW + 12);
    }
  } else if (game === 'freecell') {
    if (!d.land) {
      const y0 = insets.top + (tablet ? 10 : 8);
      const m = tablet ? sp * 1.2 : 5;
      const ps = tablet ? sp * 0.8 : 5;
      for (let i = 0; i < 4; i++) {
        const left = m + i * (cw + ps);
        const right = W - m - (4 - i) * cw - (3 - i) * ps;
        single(put(`f${i}`, 'foundation', lh ? right : left, y0));
        single(put(`c${i}`, 'cell', lh ? left : right, y0));
      }
      tabTop = y0 + ch + (tablet ? 12 : 10);
      tabLeft = 0; tabRight = W;
    } else {
      const y0 = insets.top + 8;
      const availH = limit + BAR_CLEAR - y0;
      const dyn = clamp((availH - 4 * ch) / 3, 0, sp * 0.5);
      const fx = lh ? W - 12 - cw : 12;
      const cx = lh ? 12 : W - 12 - cw;
      for (let i = 0; i < 4; i++) {
        single(put(`f${i}`, 'foundation', fx, y0 + i * (ch + dyn)));
        single(put(`c${i}`, 'cell', cx, y0 + i * (ch + dyn)));
      }
      tabTop = y0;
      tabLeft = cw + 20; tabRight = W - cw - 20;
    }
  } else {
    // Spider: completed runs (row of kings) on one side, the stock on the other
    const y0 = insets.top + (d.land ? 4 : tablet ? 10 : 6);
    const m = d.land ? 16 : tablet ? 12 : 5;
    const ov = cw * 0.35;
    // the stock: one back per ten cards, fanned right, the top one last
    const stock = cardsOf('stock');
    const backs = Math.floor(stock.length / 10);
    const sp0 = lh ? m : W - m - cw - Math.max(0, backs - 1) * ov;
    const sPile = put('stock', 'stock', sp0, y0, { w: cw + Math.max(0, backs - 1) * ov });
    for (let i = 0; i < stock.length; i++) {
      const g = Math.min(Math.floor(i / 10), Math.max(0, backs - 1));
      sPile.slots.push({ x: sp0 + g * ov, y: y0, z: 10 + i });
    }
    sPile.top = { x: sp0 + Math.max(0, backs - 1) * ov, y: y0 };
    sPile.backs = backs;
    // completed runs: one king per run, overlapping, later ones on top
    const done = cardsOf('done');
    const runs = runsOf(done, vm.doneCount);
    const dx0 = lh ? W - m - cw - Math.max(0, runs.count - 1) * ov : m;
    const dPile = put('done', 'done', dx0, y0, { w: cw + Math.max(0, runs.count - 1) * ov });
    for (let i = 0; i < done.length; i++) {
      const r = runs.runOf[i];
      dPile.slots.push({ x: dx0 + r * ov, y: y0, z: 10 + r * 14 + (runs.isKing[i] ? 13 : runs.depth[i]) });
    }
    dPile.runSlot = (r) => ({ x: (lh ? W - m - cw - Math.max(0, Math.max(runs.count, r + 1) - 1) * ov : m) + r * ov, y: y0 });
    dPile.runs = runs.count;
    const side = cw * (1 + 6 * 0.35);
    pill = { cx: W / 2, cy: y0 + ch / 2, maxW: Math.max(0, W - 2 * m - 2 * (side + 4)) };
    tabTop = y0 + ch + (d.land ? 6 : tablet ? 12 : 8);
    tabLeft = 0; tabRight = W;
  }

  // the tableau: columns centred in their region, never mirrored
  const n = N_COLS[game];
  const total = n * cw + (n - 1) * sp;
  const x0 = tabLeft + Math.max(0, (tabRight - tabLeft - total) / 2);
  for (let i = 0; i < n; i++) {
    const ref = `t${i}`;
    const cards = cardsOf(ref);
    const x = x0 + i * (cw + sp);
    const frozen = opts.freeze && opts.freeze.get(ref);
    const st = frozen ? { ...frozen, squeezed: true, cut: false } : closeUp(cards, tabTop, limit, d);
    const p = put(ref, 'tableau', x, tabTop, { fd: st.fd, fu: st.fu, squeezed: st.squeezed, cut: st.cut });
    let y = tabTop;
    for (let j = 0; j < cards.length; j++) {
      p.slots.push({ x, y, z: 10 + j });
      if (j < cards.length - 1) y += cards[j].up ? st.fu : st.fd;
    }
    p.h = (cards.length ? y - tabTop : 0) + ch;
    p.ring = { x, y: cards.length ? y : tabTop };
    p.zone = { x, y: tabTop, w: cw, h: p.h + DROP_BELOW };
    // the magnet aims at the top card's centre (game_scene_mixin.dart:354)
    p.landing = { x: x + cw / 2, y: tabTop + Math.min(y - tabTop + ch / 2, p.h) };
  }
  for (const p of piles.values()) {
    if (!p.zone) p.zone = { x: p.x, y: p.y, w: p.w, h: p.h };
    if (!p.landing) p.landing = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
  }

  const ar = game === 'klondike' ? 549 / 647 : 1;
  const cwid = Math.min(W, H) * 0.41;
  const chgt = cwid * ar;
  const a = d.land ? 0.35 : 0.30;
  const carve = { x: (W - cwid) / 2, y: ((H - chgt) / 2) * (1 + a), w: cwid, h: chgt };

  return { d, piles, carve, pill, limit, W, H };

  /** Klondike waste: pinned by its stock-side edge, the top three fanned. */
  function wastePile(edge, y) {
    const cards = cardsOf('waste');
    const v = Math.min(cards.length, 3);
    const span = Math.max(0, v - 1) * fan;
    const left = edge.right != null ? edge.right - cw - span : edge.left;
    const p = put('waste', 'waste', left, y, { w: cw + span });
    const first = cards.length - v;
    for (let k = 0; k < cards.length; k++) {
      const j = Math.max(0, k - first);
      p.slots.push({ x: left + j * fan, y, z: 10 + k });
    }
    p.ring = { x: left + span, y };
    // the slot a card drawn next lands in, and the fan width it will have
    p.fan = fan;
  }

  /** Klondike stock: the deck with its paper edge (CardPileWidget._buildStockStack). */
  function stockPile(x, y) {
    const p = put('stock', 'stock', x, y);
    single(p);
    const count = cardsOf('stock').length;
    p.leaves = count >= 20 ? 5 : count >= 14 ? 4 : count >= 9 ? 3 : count >= 5 ? 2 : count >= 2 ? 1 : 0;
    p.leafStep = Math.max(1.8, cw * 0.02);
  }
}

/**
 * Spider's completed runs from the `done` pile: runs of 13 (K → A, as the
 * app's foundation piles hold them) or one card per run (just the kings).
 * @param {{id:number}[]} cards
 * @param {number} [doneCount]
 */
export function runsOf(cards, doneCount) {
  const runOf = [], depth = [], isKing = [];
  const kings = cards.filter((c) => c.id % 13 === 12).length;
  const per = kings && cards.length === kings * 13 ? 13 : 1;
  for (let i = 0; i < cards.length; i++) {
    const r = per === 13 ? Math.floor(i / 13) : i;
    runOf.push(r);
    depth.push(per === 13 ? 12 - (i % 13) : 0);
    isKing.push(cards[i].id % 13 === 12 && (per === 1 || i % 13 === 0));
  }
  const count = per === 13 ? cards.length / 13 : cards.length;
  return { runOf, depth, isKing, count: Math.max(count, cards.length ? count : 0) || 0, doneCount: doneCount || count };
}

/**
 * Deal order and timing per game (the scenes' _animateDealAndStart):
 * row by row across the columns.
 * @param {object} vm
 * @returns {{ref:string, index:number}[]}
 */
export function dealOrder(vm) {
  const cols = vm.piles.filter((p) => p.kind === 'tableau').sort((a, b) => +a.ref.slice(1) - +b.ref.slice(1));
  const rows = Math.max(0, ...cols.map((c) => c.cards.length));
  const out = [];
  for (let r = 0; r < rows; r++) {
    // Klondike starts each row at its own column (solitaire_game_scene.dart:4369)
    const from = vm.game === 'klondike' ? Math.min(r, cols.length) : 0;
    for (let c = from; c < cols.length; c++) {
      if (r < cols[c].cards.length) out.push({ ref: cols[c].ref, index: r });
    }
  }
  return out;
}
