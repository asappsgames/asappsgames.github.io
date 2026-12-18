/**
 * The soft sprites the celebrations draw with — the app's FxAssets
 * (fx_assets.dart) sprites, made once per resolution and cached: pre-blurred,
 * so no frame ever blurs anything. Only the ones Card Shower uses are made.
 */

/** @typedef {{ img: HTMLCanvasElement, cw: number, ch: number }} Sprite */

const cache = new Map();

/**
 * A sprite drawn at `res` device pixels per design point.
 * @param {number} w @param {number} h @param {number} res
 * @param {(g: CanvasRenderingContext2D, w: number, h: number) => void} paint
 * @returns {Sprite}
 */
function sprite(w, h, res, paint) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * res);
  c.height = Math.ceil(h * res);
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  g.scale(res, res);
  paint(g, w, h);
  return { img: c, cw: w, ch: h };
}

/** @param {CanvasRenderingContext2D} g @param {number} s @param {Array<[number, string]>} stops */
function radial(g, s, stops) {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  for (const [o, col] of stops) r.addColorStop(o, col);
  g.fillStyle = r;
  g.fillRect(0, 0, s, s);
}

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r */
export function rrectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The torn gold-leaf shapes (three), in a ±1 box. */
const SHAPES = [
  [[-1, -0.55], [0.75, -0.8], [1, 0.35], [-0.35, 0.8]],
  [[-0.9, -0.2], [0.1, -0.85], [0.95, -0.15], [0.3, 0.75], [-0.6, 0.6]],
  [[-1, -0.7], [0.9, -0.45], [0.55, 0.7], [-0.75, 0.45]],
];

/**
 * The sprite set for a resolution (device px per design pt), cached.
 * @param {number} res
 */
export function spritesFor(res) {
  const key = Math.max(1, Math.round(res * 2) / 2);
  const hit = cache.get(key);
  if (hit) return hit;
  const set = {
    /** A soft card-shaped shadow, drawn at 2× a 50×75 card (σ 7, as the app's mask blur). */
    cardShadow: (() => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(100 * key);
      c.height = Math.ceil(150 * key);
      const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
      // canvas shadowBlur is 2σ and ignores the transform: draw the shape off
      // the canvas and keep only its shadow (Safari has no ctx.filter)
      const off = c.width + 50;
      g.shadowColor = '#060200';
      g.shadowBlur = 14 * key;
      g.shadowOffsetX = off;
      g.fillStyle = '#000';
      rrectPath(g, 25 * key - off, 37.5 * key, 50 * key, 75 * key, 6 * key);
      g.fill();
      return { img: c, cw: 100, ch: 150 };
    })(),
    contact: sprite(128, 32, key, (g) => {
      g.scale(1, 0.25);
      radial(g, 128, [[0, 'rgba(8,3,0,.75)'], [0.5, 'rgba(8,3,0,.35)'], [1, 'rgba(8,3,0,0)']]);
    }),
    /** A four-point glint. */
    glint: sprite(64, 64, Math.max(2, key), (g) => {
      g.translate(32, 32);
      const arm = (len, wid, a) => {
        g.save();
        g.rotate(a);
        const gr = g.createLinearGradient(0, -len, 0, len);
        gr.addColorStop(0, 'rgba(255,240,200,0)');
        gr.addColorStop(0.5, 'rgba(255,255,250,1)');
        gr.addColorStop(1, 'rgba(255,240,200,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(0, -len);
        g.lineTo(wid, 0);
        g.lineTo(0, len);
        g.lineTo(-wid, 0);
        g.closePath();
        g.fill();
        g.restore();
      };
      arm(31, 3.2, 0);
      arm(31, 3.2, Math.PI / 2);
      arm(14, 2, Math.PI / 4);
      arm(14, 2, -Math.PI / 4);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 10);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(1, 'rgba(255,236,190,0)');
      g.fillStyle = r;
      g.fillRect(-10, -10, 20, 20);
    }),
    /** Gold leaf: three torn shapes × (lit face, shaded back). */
    flake: SHAPES.map((pts) => [true, false].map((lit) => sprite(40, 40, Math.max(2, key), (g) => {
      g.translate(20, 20);
      g.scale(17, 17);
      const gr = g.createLinearGradient(-1, -1, 1, 1);
      if (lit) {
        gr.addColorStop(0, '#FFF3CF');
        gr.addColorStop(0.45, '#E9C978');
        gr.addColorStop(1, '#B88A3A');
      } else {
        gr.addColorStop(0, '#B58A3E');
        gr.addColorStop(1, '#7C5A24');
      }
      g.fillStyle = gr;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
    }))),
  };
  cache.set(key, set);
  return set;
}

/**
 * Draws a sprite centred at (x, y), w×h, alpha a, turned rot radians.
 * Restores globalAlpha (the app's fix for the mockup's leaked alpha).
 * @param {CanvasRenderingContext2D} g @param {Sprite} s
 */
export function spr(g, s, x, y, w, h, a = 1, rot = 0) {
  if (a <= 0.004 || w <= 0.2) return;
  const prev = g.globalAlpha;
  g.globalAlpha = a > 1 ? 1 : a;
  if (rot) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.drawImage(s.img, -w / 2, -h / 2, w, h);
    g.restore();
  } else {
    g.drawImage(s.img, x - w / 2, y - h / 2, w, h);
  }
  g.globalAlpha = prev;
}
