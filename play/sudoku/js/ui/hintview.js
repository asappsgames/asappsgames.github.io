/**
 * The Smart Hint sheet (hint_sheet.dart): technique title, step dots, the
 * step's message with its coloured words, ‹ back and Next / Apply. It sits
 * where the tools and number pad are, which are inert while a hint is open.
 *
 * Built once per hint and updated in place on each step, so keyboard focus
 * stays on its buttons and the message region announces each new step.
 */
import { h, IMG, glyph } from './dom.js';
import { button } from './overlays.js';
import { resolveMessage, hintTitle } from '../engine/hints/text.js';

export class HintSheet {
  /**
   * @param {{t: Function, strings: object, lang: string, rtl: boolean}} i18n
   * @param {{onPrev: Function, onNext: Function, onApply: Function}} actions
   */
  constructor(i18n, actions) {
    this.i18n = i18n;
    this.actions = actions;
    this.el = null;
    this.hint = null;
  }

  _build(host) {
    const { t, rtl } = this.i18n;
    this.titleEl = h('div.h-title');
    this.dots = h('div.h-steps', { 'aria-hidden': 'true' });
    this.inline = h('b.h-inline');
    this.body = h('span.h-body');
    // tabindex: a long step can be scrolled from the keyboard
    this.text = h('div.h-text', { 'aria-live': 'polite', tabindex: '0' }, this.inline, this.body);
    this.prev = button('bsec', '', () => this.actions.onPrev(), { 'aria-label': t('webHintBack'), html: glyph(rtl ? 'right' : 'left', { stroke: 2.4 }) });
    this.next = button('bpri', t('hintNext'), () => (this.last ? this.actions.onApply() : this.actions.onNext()));
    this.el = h('div.hsheet', { role: 'region', tabindex: '-1' },
      h('div.h-top', {}, h('img', { src: IMG('hint.webp'), alt: '', width: 30, height: 30 }), this.titleEl, this.dots),
      this.text,
      h('div.h-nav', {}, this.prev, this.next));
    host.append(this.el);
  }

  /** Shows (or updates) the sheet for {hint, stepIndex}, placed over `rect` of `host`. */
  show(host, rect, active) {
    const { t, strings, lang, rtl } = this.i18n;
    const { hint, stepIndex } = active;
    const fresh = !this.el;
    if (fresh) this._build(host);
    const title = hintTitle(strings, hint.technique);
    if (this.hint !== hint) {
      this.hint = hint;
      this.titleEl.textContent = title;
      this.inline.textContent = `${title} · `;
      this.el.setAttribute('aria-label', title);
      this.dots.replaceChildren(...hint.steps.map(() => h('i')));
    }
    [...this.dots.children].forEach((d, i) => d.classList.toggle('on', i === stepIndex));
    const step = hint.steps[stepIndex];
    this.last = stepIndex >= hint.steps.length - 1;
    const spans = resolveMessage(strings, step, { lang, rtl });
    this.body.replaceChildren(...spans.map((s) => (s.role === 'plain' || s.role === 'digit' ? s.text : h(`span.${s.role}`, {}, s.text))));
    this.text.scrollTop = 0;
    this.prev.disabled = stepIndex === 0;
    this.next.textContent = this.last ? t('hintApply') : t('hintNext');
    Object.assign(this.el.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    if (fresh) setTimeout(() => this.el?.focus({ preventScroll: true }), 80);
  }

  hide() {
    if (!this.el) return;
    const el = this.el;
    this.el = null;
    this.hint = null;
    el.style.animation = 'sink .18s ease-in forwards';
    setTimeout(() => el.remove(), 180);
  }
}
