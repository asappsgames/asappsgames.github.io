/**
 * The stage a celebration plays on — the app's FxStage (fx_stage.dart) on a
 * canvas 2D. It owns:
 *  - the design space: the mockups' 390×844 phone fitted into the real stage
 *    (contain, centred), with the table's foundation piles and floor mapped
 *    into it, so cards leave from where the piles really are;
 *  - card objects (mkCard / setC / hideC / staticAt): they keep their last
 *    state until set again and are drawn in z order with their own soft
 *    shadow; their 3D tumble is drawn with its orthographic projection (canvas
 *    2D has no perspective: the app's 700 px perspective adds only a 2–3 %
 *    keystone at the largest tilts);
 *  - two drawing contexts per frame, under (gU) and over (gO) the cards — gO is
 *    its own layer, so additive light adds within it and does not burn the
 *    cards under it — and a lights layer on top (the light sweep);
 *  - the gathering: when the foundations are a column (the app's tablet
 *    landscape, the web's desktop), their cards first fly into the row.
 */

import { D2R, c01 } from './math.js';
import { rrectPath, spritesFor } from './sprites.js';

/** The mockups' phone, in design points. */
export const FX_W = 390, FX_H = 844;
/** Card size at k = 1 (the game's 2:3). */
export const CARD_W = 50, CARD_H = 75;
/** The mockups' suit letters, in their order (♠ ♥ ♦ ♣). */
export const SUITS = 'shdc';
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
/** The web's card ids: suit*13 + rank, suits 0 = hearts, 1 = diamonds, 2 = clubs, 3 = spades. */
const WEB_SUIT = { h: 0, d: 1, c: 2, s: 3 };
export const SUIT_LETTER = ['h', 'd', 'c', 's'];

/** @typedef {{ r: string, s: string }} FxCard */
/** @param {string} r @param {string} s @returns {FxCard} */
export const card = (r, s) => ({ r, s });
/** @param {FxCard} c */
export const cardId = (c) => WEB_SUIT[c.s] * 13 + RANKS.indexOf(c.r);

/** @typedef {{ x: number, y: number, w: number, h: number }} Box  a rect in stage pixels */

/**
 * Whether the piles can stand in for the celebrations' row of four: four of
 * them, side by side (a column can't).
 * @param {Box[]} piles
 */
export function isRow(piles) {
  if (piles.length < 4) return false;
  const ys = piles.slice(0, 4).map((r) => r.y + r.h / 2);
  return Math.max(...ys) - Math.min(...ys) < piles[0].h * 0.5;
}

let seqN = 0;
const GATHER_STAGGER = 70, GATHER_FLIGHT = 420;

export class Stage {
  /**
   * Fits the design phone into the stage and maps the board into it.
   * @param {number} width @param {number} height stage size (CSS px)
   * @param {{ piles?: Box[], suits?: string[]|null, floorY?: number, gather?: Box[] }} board
   */
  constructor(width, height, board = {}) {
    const s = Math.min(width / FX_W, height / FX_H);
    const ox = (width - FX_W * s) / 2, oy = (height - FX_H * s) / 2;
    let fx = [30, 85, 140, 195], fy = 159, pk = 1, floor = 747;
    const piles = board.piles || [];
    const usePiles = isRow(piles);
    const gather = board.gather || [];
    /** @type {Record<string, string>} */
    let suitMap = {};
    if (usePiles) {
      const use = piles.slice(0, 4);
      fx = use.map((r) => (r.x + r.w / 2 - ox) / s);
      fy = (use.reduce((v, r) => v + r.y + r.h / 2, 0) / 4 - oy) / s;
      pk = use[0].w / (CARD_W * s);
    }
    // the suits travel with the board's own piles (a row, or a column the
    // cards are gathered from)
    const suits = board.suits;
    if ((usePiles || gather.length >= 4) && suits && suits.length >= 4 && new Set(suits.slice(0, 4)).size === 4) {
      for (let i = 0; i < 4; i++) suitMap[SUITS[i]] = suits[i];
    }
    this.gatherFrom = gather.length
      ? [0, 1, 2, 3].map((i) => {
        const r = gather[Math.min(i, gather.length - 1)];
        return { x: (r.x + r.w / 2 - ox) / s, y: (r.y + r.h / 2 - oy) / s };
      })
      : [];
    this.gatherK = gather.length ? gather[0].w / (CARD_W * s) : 1;
    if (board.floorY != null) floor = Math.min((board.floorY - oy) / s, FX_H - 20);

    this.width = width;
    this.height = height;
    this.scale = s;
    this.ox = ox;
    this.oy = oy;
    this.FX = fx;
    this.FY = fy;
    this.PK = pk;
    this.FLOOR = floor;
    this.suitMap = suitMap;
    /** True when the piles are the board's: the board hides its own foundation cards meanwhile. */
    this.boardPiles = usePiles || gather.length > 0;
    /** The part of the design space the stage shows (exits and walls use these). */
    this.xMin = -ox / s;
    this.xMax = (width - ox) / s;
    this.yMin = -oy / s;
    this.yMax = (height - oy) / s;

    /** @type {any[]} */
    this.cards = [];
    /** @type {Array<{z:number, seq:number, paint:((g:CanvasRenderingContext2D)=>void)|null}>} */
    this.lights = [];
    /** @type {CanvasRenderingContext2D} */ this.gU = /** @type {any} */ (null);
    /** @type {CanvasRenderingContext2D} */ this.gO = /** @type {any} */ (null);
    /** @type {ReturnType<typeof spritesFor>} */ this.a = /** @type {any} */ (null);
  }

  /** How long the gathering takes (ms); the celebration's clock starts after. */
  get gatherMs() {
    return this.gatherFrom.length ? 3 * GATHER_STAGGER + GATHER_FLIGHT + 60 : 0;
  }

  /** @param {FxCard} c the card as drawn: with the board's suits */
  shown(c) {
    const m = this.suitMap[c.s];
    return m ? card(c.r, m) : c;
  }

  /** Every web card id the celebration draws. */
  ids() {
    return [...new Set(this.cards.map((cd) => cardId(this.shown(cd.c))))];
  }

  /** The widest a card gets on screen, in CSS px (pre-scaled faces use it). */
  maxCardCss() {
    return CARD_W * Math.max(this.PK, this.gatherK, 1) * 1.12 * this.scale;
  }

  // ── cards (the mockups' mkCard / setC / hideC) ──

  /** @param {FxCard} c @param {{ k?: number, back?: boolean, shadow?: boolean }} [o] */
  mkCard(c, o = {}) {
    const k = o.k ?? 1;
    const cd = {
      c, k, w: CARD_W * k, h: CARD_H * k, back: !!o.back, shadow: !!o.shadow, seq: seqN++,
      vis: false, x: 0, y: 0, z: 10, rz: 0, rx: 0, ry: 0, s: 1, sx: 1, sy: 1, op: 1, sh: 0, sn: null,
    };
    this.cards.push(cd);
    return cd;
  }

  /**
   * Places a card by its centre. Every call sets the whole state, as the
   * mockups' setC does (z defaults to 10).
   */
  setC(cd, x, y, o = {}) {
    const op = o.op ?? 1;
    if (op <= 0.004) {
      cd.vis = false;
      return;
    }
    cd.vis = true;
    cd.x = x;
    cd.y = y;
    cd.z = o.z ?? 10;
    cd.rz = o.rz ?? 0;
    cd.rx = o.rx ?? 0;
    cd.ry = o.ry ?? 0;
    cd.s = o.s ?? 1;
    cd.sx = o.sx ?? 1;
    cd.sy = o.sy ?? 1;
    cd.op = op;
    cd.sn = o.sn ?? null;
    cd.sh = o.sh ?? 0;
  }

  hideC(cd) {
    cd.vis = false;
  }

  /** A still card on foundation pile i, at the piles' own size. */
  staticAt(c, i, z = 3) {
    const cd = this.mkCard(c, { k: this.PK });
    this.setC(cd, this.FX[i], this.FY, { z });
    return cd;
  }

  /** A piece in the lights layer: set `paint` each frame, or null to hide it. */
  light(z = 1) {
    const l = { z, seq: seqN++, paint: null };
    this.lights.push(l);
    return l;
  }

  // ── painting ──

  /**
   * Binds the drawing surface: the visible canvas, the over layer and the
   * pre-scaled card faces (web id → canvas).
   * @param {{ ctx: CanvasRenderingContext2D, over: CanvasRenderingContext2D, dpr: number, faces: Map<number, HTMLCanvasElement> }} surf
   */
  attach(surf) {
    this.surf = surf;
    this.a = spritesFor(this.scale * surf.dpr);
    const k = surf.dpr * this.scale;
    this.base = [k, 0, 0, k, surf.dpr * this.ox, surf.dpr * this.oy];
  }

  _begin() {
    const { ctx, over } = this.surf;
    for (const g of [ctx, over]) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, g.canvas.width, g.canvas.height);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.setTransform(...this.base);
    }
    this.gU = ctx;
    this.gO = over;
  }

  /** Runs fx's frame at t and paints the whole stage. */
  paint(fx, t) {
    this._begin();
    const { ctx, over } = this.surf;
    fx.frame(this, t);
    this._drawCards(ctx, this.cards.filter((cd) => cd.vis));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(over.canvas, 0, 0);
    const lit = this.lights.filter((l) => l.paint).sort((p, q) => p.z - q.z || p.seq - q.seq);
    for (const l of lit) {
      ctx.save();
      ctx.setTransform(...this.base);
      /** @type {(g: CanvasRenderingContext2D) => void} */ (l.paint)(ctx);
      ctx.restore();
    }
  }

  /**
   * The cards fx shows on each pile at its start (its first frame): the cards
   * the gathering flies in.
   */
  pileCardsAtStart(fx) {
    const scratch = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'));
    this.gU = scratch;
    this.gO = scratch;
    fx.frame(this, 0);
    const out = [[], [], [], []];
    for (const cd of this.cards) {
      if (!cd.vis) continue;
      for (let i = 0; i < 4; i++) {
        if (Math.abs(cd.x - this.FX[i]) < cd.w * 0.5 && Math.abs(cd.y - this.FY) < cd.h * 0.5) {
          out[i].push(cd);
          break;
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      if (!out[i].length) {
        const king = this.mkCard(card('K', SUITS[i]), { k: this.PK });
        this.cards.pop(); // drawn only by the gathering
        Object.assign(king, { vis: true, x: this.FX[i], y: this.FY, z: 3 });
        out[i].push(king);
      }
      out[i].sort((p, q) => p.z - q.z || p.seq - q.seq);
    }
    return out;
  }

  /** Piles whose cards have landed g ms into the gathering. */
  gatheredBy(g) {
    let n = 0;
    for (let i = 0; i < 4; i++) if (g >= i * GATHER_STAGGER + GATHER_FLIGHT) n++;
    return n;
  }

  /**
   * The gathering at g ms: each pile's start cards fly from where they come
   * from onto their pile, one pile after the other, in a low arc with a little
   * turn, growing to the pile's size.
   *
   * Web change: a pile still waiting for its turn stays drawn where it is (the
   * app skips it, so with the table's piles hidden the later piles blinked out
   * for up to 210 ms), and the 14° turn eases in over the flight's first 15 %
   * instead of snapping on; from there it straightens exactly as in the app.
   */
  paintGather(piles, g) {
    this._begin();
    const { ctx } = this.surf;
    const drawn = [];
    const keep = [];
    for (let i = 0; i < 4; i++) {
      const u = c01((g - i * GATHER_STAGGER) / GATHER_FLIGHT);
      const e = 1 - (1 - u) ** 3;
      const from = this.gatherFrom[i], tx = this.FX[i], ty = this.FY;
      const ax = from.x + (tx - from.x) * e, ay = from.y + (ty - from.y) * e - 46 * Math.sin(Math.PI * e);
      const grow = (this.gatherK + (this.PK - this.gatherK) * e) / this.PK;
      for (const cd of piles[i]) {
        keep.push([cd, cd.x, cd.y, cd.rz, cd.s, cd.z]);
        cd.x = ax + (cd.x - tx);
        cd.y = ay + (cd.y - ty);
        cd.rz += (i % 2 === 0 ? -1 : 1) * 14 * (1 - e) * c01(u / 0.15);
        cd.s *= grow;
        cd.z += 40;
        drawn.push(cd);
      }
    }
    // pile by pile, each in its own z order (as the app paints them)
    for (const cd of drawn) {
      if (cd.shadow) this._drawShadow(ctx, cd);
      this._drawCard(ctx, cd);
    }
    for (const [cd, x, y, rz, s, z] of keep) Object.assign(cd, { x, y, rz, s, z });
  }

  /** @param {CanvasRenderingContext2D} ctx */
  _drawCards(ctx, list) {
    const items = [];
    for (const cd of list) {
      if (cd.shadow) items.push([cd.z * 2 - 1, cd.seq, cd, true]);
      items.push([cd.z * 2, cd.seq, cd, false]);
    }
    items.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (const [, , cd, sh] of items) (sh ? this._drawShadow(ctx, cd) : this._drawCard(ctx, cd));
  }

  /**
   * The soft shadow a card lays on the velvet; `sh` (0..1) is how high the card
   * is: the shadow moves away and softens.
   */
  _drawShadow(ctx, cd) {
    const lift = cd.sh, off = 2 + lift * 20, sc = cd.s * (1 + lift * 0.1);
    const a = c01((0.62 - lift * 0.22) * cd.op);
    if (a <= 0.004) return;
    const img = this.a.cardShadow, kw = cd.w / CARD_W;
    ctx.setTransform(...this.base);
    ctx.translate(cd.x + off * 0.4, cd.y + off);
    ctx.rotate(cd.rz * D2R);
    ctx.scale(sc, sc);
    ctx.globalAlpha = Math.min(1, a * 1.15);
    ctx.drawImage(img.img, (-img.cw * kw) / 2, (-img.ch * kw) / 2, img.cw * kw, img.ch * kw);
    ctx.globalAlpha = 1;
  }

  _drawCard(ctx, cd) {
    // the card's linear part: rotateX · rotateY · rotateZ · scale
    const rz = cd.rz * D2R, cz = Math.cos(rz), sz = Math.sin(rz);
    let A = cz, B = sz, C = -sz, D = cz;
    if (cd.rx || cd.ry) {
      const rx = cd.rx * D2R, ry = cd.ry * D2R;
      const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
      A = cy * cz;
      C = -cy * sz;
      B = cx * sz + sx * sy * cz;
      D = cx * cz - sx * sy * sz;
    }
    const kx = cd.s * cd.sx, ky = cd.s * cd.sy;
    A *= kx; B *= kx; C *= ky; D *= ky;
    // which side faces us (a 2D mirror from a negative scale is not a turn)
    const mirror = kx * ky < 0;
    const facingAway = (A * D - B * C) * (mirror ? -1 : 1) < 0;
    if (facingAway && !cd.back) return;
    const w = cd.w, h = cd.h, op = c01(cd.op);
    ctx.setTransform(...this.base);
    ctx.transform(A, B, C, D, cd.x, cd.y);
    ctx.globalAlpha = op;
    const face = this.surf.faces.get(cardId(this.shown(cd.c)));
    if (face) ctx.drawImage(face, -w / 2, -h / 2, w, h);
    const sn = cd.sn;
    if (sn != null && Math.abs(sn) < 120) {
      const sa = c01(1 - Math.abs(sn) / 110) * op;
      if (sa > 0.004) {
        ctx.save();
        rrectPath(ctx, -w / 2, -h / 2, w, h, w * 0.08);
        ctx.clip();
        ctx.translate(-sn / (cd.s || 1), 0);
        ctx.rotate((22 - cd.rz) * D2R);
        ctx.scale(w * 0.46, h * 2.2);
        ctx.globalAlpha = sa;
        ctx.fillStyle = sheenBand(ctx);
        ctx.fillRect(-0.5, -0.5, 1, 1);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
}

const bands = new WeakMap();
/** The sweep's sheen band across a card (unit wide; scaled by the caller). */
function sheenBand(ctx) {
  let band = bands.get(ctx);
  if (band) return band;
  band = ctx.createLinearGradient(-0.5, 0, 0.5, 0);
  band.addColorStop(0, 'rgba(255,255,255,0)');
  band.addColorStop(0.45, 'rgba(255,250,235,0.549)');
  band.addColorStop(0.5, 'rgba(255,255,255,0.902)');
  band.addColorStop(0.55, 'rgba(255,250,235,0.549)');
  band.addColorStop(1, 'rgba(255,255,255,0)');
  bands.set(ctx, band);
  return band;
}

/**
 * A card face pre-scaled once to the size it is drawn at, with the board's
 * rounded corners (8 % of the width, as the app's cards): rotating cards then
 * blit a near 1:1 image instead of shimmering down from the full art.
 * @param {CanvasImageSource & { width: number, height: number }} img
 * @param {number} wPx target width in device pixels
 */
export function prescaleFace(img, wPx) {
  const w = Math.max(8, Math.ceil(wPx)), h = Math.ceil((w * CARD_H) / CARD_W);
  let src = /** @type {CanvasImageSource} */ (img), sw = img.width, sh = img.height;
  // halve in steps first: one big downscale aliases in some browsers
  while (sw > w * 2.2) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(sw / 2);
    c.height = Math.ceil(sh / 2);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, c.width, c.height);
    src = c;
    sw = c.width;
    sh = c.height;
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = /** @type {CanvasRenderingContext2D} */ (out.getContext('2d'));
  g.imageSmoothingQuality = 'high';
  rrectPath(g, 0, 0, w, h, w * 0.08);
  g.clip();
  g.drawImage(src, 0, 0, w, h);
  return out;
}
