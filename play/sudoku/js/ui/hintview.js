/**
 * The Smart Hint sheet (hint_sheet.dart): technique title, step dots, the
 * step's message with its coloured words, ‹ back and Next / Apply. It sits
 * where the tools and number pad are, which are inert while a hint is open.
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
  }

  /** Shows (or updates) the sheet for {hint, stepIndex}, placed over `rect` of `host`. */
  show(host, rect, active) {
    const { t, strings, lang, rtl } = this.i18n;
    const { hint, stepIndex } = active;
    const step = hint.steps[stepIndex];
    const last = stepIndex >= hint.steps.length - 1;
    const spans = resolveMessage(strings, step, { lang, rtl });
    const text = h('div.h-text', { 'aria-live': 'polite' },
      h('b.h-inline', {}, `${hintTitle(strings, hint.technique)} · `),
      ...spans.map((s) => (s.role === 'plain' || s.role === 'digit' ? s.text : h(`span.${s.role}`, {}, s.text))));
    const dots = h('div.h-steps', { 'aria-hidden': 'true' }, ...hint.steps.map((_, i) => h(`i${i === stepIndex ? '.on' : ''}`)));
    const prev = button('bsec', '', this.actions.onPrev, { 'aria-label': t('webHintBack'), html: glyph(rtl ? 'right' : 'left', { stroke: 2.4 }) });
    prev.disabled = stepIndex === 0;
    const next = button('bpri', last ? t('hintApply') : t('hintNext'), last ? this.actions.onApply : this.actions.onNext);
    const sheet = h('div.hsheet', { role: 'region', 'aria-label': hintTitle(strings, hint.technique) },
      h('div.h-top', {}, h('img', { src: IMG('hint.webp'), alt: '', width: 30, height: 30 }), h('div.h-title', {}, hintTitle(strings, hint.technique)), dots),
      text,
      h('div.h-nav', {}, prev, next));
    Object.assign(sheet.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    const fresh = !this.el;
    if (this.el) this.el.replaceWith(sheet);
    else host.append(sheet);
    if (!fresh) sheet.style.animation = 'none';
    this.el = sheet;
    // The sheet takes focus (Enter / arrow keys drive it), without a ring on Next.
    sheet.tabIndex = -1;
    if (fresh) setTimeout(() => sheet.focus({ preventScroll: true }), 80);
  }

  hide() {
    if (!this.el) return;
    const el = this.el;
    this.el = null;
    el.style.animation = 'sink .18s ease-in forwards';
    setTimeout(() => el.remove(), 180);
  }
}
