/**
 * The number keys' preview chip (port of the app's NumberKeyPreview and
 * GamePressable preview, owner 14 Dec 2026: "the finger covers the number
 * button"). On a touch press a key-cap 1.5× the key's width floats above the
 * key, so the thumb never hides the digit. While a hold runs, the number
 * lock's frame trace runs clockwise round the chip's edge from the top centre;
 * when the lock lands the chip gives one small bounce and drops 220 ms later.
 * A release removes it at once, as the iOS keyboard does. Mouse presses get no
 * chip (the pointer hides nothing). The chip mirrors the web key's face: the
 * digit (accent ink in notes mode) or the colour swatch in Colour mode.
 */
import { h } from './dom.js';

const SCALE = 1.5; // chip side = key width × 1.5
const GAP = 0.18; // gap above the key = key height × 0.18
const MARGIN = 6; // the chip stays this far inside the window
const LINGER_MS = 220; // after the lock lands
const POP_MS = 110;
const BOUNCE_MS = 180;
const EASE_OUT_BACK = 'cubic-bezier(.34, 1.56, .64, 1)'; // --ease-spring
const NS = 'http://www.w3.org/2000/svg';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A rounded square's edge, clockwise from the top centre (the app's start point). */
function framePath(side, r, inset) {
  const a = inset;
  const b = side - inset;
  const m = side / 2;
  const q = Math.max(r - inset, 0);
  const f = (n) => +n.toFixed(2);
  return `M${f(m)} ${f(a)}H${f(b - q)}A${f(q)} ${f(q)} 0 0 1 ${f(b)} ${f(a + q)}`
    + `V${f(b - q)}A${f(q)} ${f(q)} 0 0 1 ${f(b - q)} ${f(b)}`
    + `H${f(a + q)}A${f(q)} ${f(q)} 0 0 1 ${f(a)} ${f(b - q)}`
    + `V${f(a + q)}A${f(q)} ${f(q)} 0 0 1 ${f(a + q)} ${f(a)}Z`;
}

export class KeyPreview {
  constructor(host = document.body) {
    this.host = host;
    this.el = null;
    this.key = null;
    this.path = null;
    this.box = null;
    this.drop = null;
    // A rotation mid-press moves the key away from the chip: the chip goes.
    addEventListener('resize', () => this.remove());
  }

  /** Whether `key` has the chip up now. */
  owns(key) {
    return !!this.el && this.key === key;
  }

  /**
   * Shows the chip above `key`.
   * @param {HTMLElement} key
   * @param {{digit: number, notes?: boolean, swatch?: string|null}} face
   */
  show(key, { digit, notes = false, swatch = null }) {
    this.remove();
    const kw = key.offsetWidth;
    const kh = key.offsetHeight;
    if (!kw || !kh) return;
    // The centre ignores the key's own press scale (it scales about its centre).
    const r = key.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const keyTop = r.top + r.height / 2 - kh / 2;
    const side = Math.round(kw * SCALE);
    const radius = side * 0.24;
    const vw = document.documentElement.clientWidth;
    const maxX = vw - side - MARGIN;
    const left = maxX < MARGIN ? (vw - side) / 2 : Math.min(Math.max(cx - side / 2, MARGIN), maxX);
    const top = Math.max(MARGIN, keyTop - kh * GAP - side);

    const stroke = Math.max(side * 0.07, 2.5);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'kp-trace');
    svg.setAttribute('viewBox', `0 0 ${side} ${side}`);
    svg.setAttribute('width', String(side));
    svg.setAttribute('height', String(side));
    const path = document.createElementNS(NS, 'path');
    // Centred a hair outside the chip's own border line, so the trace covers it.
    path.setAttribute('d', framePath(side, radius, stroke / 2 - 0.5));
    path.setAttribute('pathLength', '1');
    path.setAttribute('stroke-width', stroke.toFixed(2));
    path.setAttribute('stroke-dasharray', '0 1');
    svg.append(path);
    svg.style.visibility = 'hidden'; // until this press's hold starts

    const face = swatch
      ? h('i.kp-swatch', { style: { background: swatch } })
      : h('b.kp-digit', {}, String(digit));
    const cap = h('span.kp-cap', {}, face);
    const box = h('span.kp-box', {}, cap, svg);
    const el = h('div.kprev', { 'aria-hidden': 'true' }, box);
    if (notes && !swatch) el.classList.add('notes');
    Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${side}px`, height: `${side}px` });
    el.style.setProperty('--kp-side', `${side}px`);
    el.style.setProperty('--kp-r', `${radius.toFixed(2)}px`);
    el.style.setProperty('--kp-gap', `${(keyTop - top - side).toFixed(1)}px`);
    this.host.append(el);
    this.el = el;
    this.key = key;
    this.path = path;
    this.box = box;
    // Grows up out of the key: a quick linear fade, and a scale from the key's top edge.
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: POP_MS });
    if (!reduced()) el.animate([{ transform: 'scale(.7)' }, { transform: 'none' }], { duration: POP_MS, easing: EASE_OUT_BACK });
  }

  /** The hold's progress 0→1 on `key`: the frame trace runs round the chip. */
  progress(key, u) {
    if (!this.owns(key) || u <= 0) return; // nothing drawn yet (a round cap would show a dot)
    this.path.parentNode.style.visibility = '';
    this.path.setAttribute('stroke-dasharray', `${Math.min(1, Math.max(0, u))} 1`);
  }

  /** The lock landed: the frame closes all the way round, one bounce, then the chip drops. */
  complete(key) {
    if (!this.owns(key)) return;
    this.path.parentNode.style.visibility = '';
    this.path.removeAttribute('stroke-dasharray'); // closed: no seam, no gap
    if (!reduced()) {
      const s = (t) => `scale(${(1 + 0.08 * Math.sin(Math.PI * t)).toFixed(4)})`;
      this.box.animate([0, 0.25, 0.5, 0.75, 1].map((t) => ({ transform: s(t), offset: t })), { duration: BOUNCE_MS });
    }
    clearTimeout(this.drop);
    this.drop = setTimeout(() => {
      this.drop = null;
      if (this.key === key) this.remove();
    }, LINGER_MS);
  }

  /** The press on `key` ended (released, cancelled or scrolled away): the chip goes at once. */
  hide(key) {
    if (this.key === key) this.remove();
  }

  remove() {
    clearTimeout(this.drop);
    this.drop = null;
    this.el?.remove();
    this.el = null;
    this.key = null;
    this.path = null;
    this.box = null;
  }
}
