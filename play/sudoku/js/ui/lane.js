/**
 * The status-row lane (owner pick, 14 Dec 2026: texts stay off the board, on
 * phones and on the web). Everything the game says during play shows in the
 * status row: bonus lines ("3 Streak! +30"), short messages ("All notes
 * cleared · Tap to undo") and the "+120" of a move.
 *
 * A pill opens out of a point of the row (the score for bonuses, the centre for
 * messages) while the row's level, score, time and mistakes fade; a new text
 * slides up to replace the one showing; the pill closes back into the same
 * point. On desktop it stops short of Pause and Settings, which stay usable.
 * A tap on the open pill closes it, and the faded level chip is inert, so no
 * control takes a tap or a key press nobody can see.
 */
import { h, pressable } from './dom.js';

const OPEN_MS = 300;
const CLOSE_MS = 260;
const FADE_MS = 90;
const KNOB = 18; // half the pill it opens from and closes into
const MIN_FS = 12; // long texts shrink to this before they are cut with "…"
const TWO_LINE_MIN_FS = 11; // a message on two lines may go this small
const EASE_OUT = 'cubic-bezier(.22, .9, .3, 1)'; // --ease-out
const EASE_IN_OUT = 'cubic-bezier(.65, 0, .35, 1)';
const FULL = 'inset(0px 0px 0px 0px round 999px)';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export class StatusLane {
  /**
   * @param {HTMLElement} row the status row (the lane is appended to it)
   * @param {HTMLElement} scoreWrap the score item: bonuses open from its centre, "+120" sits beside it
   * @param {{refocus?: () => void}} [opts] refocus: where keyboard focus goes when a control in the row goes away
   */
  constructor(row, scoreWrap, { refocus = () => {} } = {}) {
    this.row = row;
    this.scoreWrap = scoreWrap;
    this.refocus = refocus;
    this.level = row.querySelector('.s-level');
    this.el = h('div.lane');
    // Screen readers: a live region that is always on the page (one shown and filled in the same moment is often skipped).
    this.live = h('span.vh', { role: 'status', 'aria-live': 'polite' });
    this.row.append(this.el, this.live);
    this.bonusTimers = [];
    this.msgTimer = null;
    this.isOpen = false;
    this.shut = FULL;
    this.chip = null;
    this.kind = null; // what the pill shows: 'bonus' | 'message'
    this.hasAction = false; // the message offers an action (Tap to undo)
    this.lineEnds = 0; // when the bonus line showing has had its time
    this.el.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('button')) this.hide();
    });
  }

  clearBonus() {
    for (const t of this.bonusTimers) clearTimeout(t);
    this.bonusTimers = [];
  }

  clearMsg() {
    clearTimeout(this.msgTimer);
    this.msgTimer = null;
  }

  clearTimers() {
    this.clearBonus();
    this.clearMsg();
  }

  /** A short message: opens from the centre, stays `ms`, closes. It replaces anything showing or queued. */
  message(text, { error = false, ms = 2000, action = null } = {}) {
    this.clearTimers();
    this.kind = 'message';
    this.hasAction = !!action;
    const kids = [h('span.lm', {}, text)];
    if (action) {
      const b = h('button.la', { type: 'button' }, h('span', {}, action.label));
      let done = false;
      pressable(b, {
        onTap: () => {
          if (done) return; // once only
          done = true;
          action.onClick();
        },
      });
      kids.push(b);
    }
    this.open(null);
    this.show(h(`span.lx${error ? '.err' : ''}`, {}, ...kids));
    this.announce(action ? `${text}. ${action.label}` : text);
    this.msgTimer = setTimeout(() => this.hide(), ms);
  }

  /**
   * Bonus lines ([title, sub]) one after another, `step` ms apart; the last
   * stays `hold` ms (the pill has closed by then). The first waits `delay` ms,
   * so a "+120" beside the score is seen before the pill covers it. A message
   * showing gives way, except an offer to undo: the lines are then skipped.
   */
  bonuses(lines, { delay = 0, step = 1100, hold = 1600 } = {}) {
    if (!lines.length) return;
    this.clearBonus();
    const run = (i) => {
      if (i === 0) {
        if (this.isOpen && this.kind === 'message' && this.hasAction) {
          this.clearBonus();
          return false;
        }
        this.clearMsg();
        this.kind = 'bonus';
        this.hasAction = false;
        this.open(this.scoreX());
      }
      const [title, sub] = lines[i];
      this.show(h('span.lx.lb', { 'aria-hidden': 'true' }, h('b', {}, title), h('span', {}, sub)));
      this.lineEnds = Date.now() + hold;
      return true;
    };
    // With no wait the first line shows at once, as the app's does: a win that follows in the
    // same moment (stopBonuses) keeps it and drops only the lines still to come.
    if (delay === 0 && !run(0)) return;
    for (let i = delay === 0 ? 1 : 0; i < lines.length; i++) this.bonusTimers.push(setTimeout(() => run(i), delay + i * step));
    this.bonusTimers.push(setTimeout(() => this.hide(), delay + (lines.length - 1) * step + hold - CLOSE_MS));
  }

  /** Bonus lines not shown yet are dropped; the one showing finishes (the win). A message is left alone. */
  stopBonuses() {
    this.clearBonus();
    if (this.isOpen && this.kind === 'bonus') {
      this.bonusTimers.push(setTimeout(() => this.hide(), Math.max(0, this.lineEnds - Date.now() - CLOSE_MS)));
    }
  }

  /** Closes the pill: animated, or at once (a new game). */
  hide({ instant = false } = {}) {
    this.clearTimers();
    if (!instant) {
      this.close();
      return;
    }
    this.releaseFocus(this.el);
    for (const a of this.el.getAnimations()) a.cancel();
    this.isOpen = false;
    this.setLaned(false);
    this.el.classList.remove('on');
    this.el.replaceChildren();
    this.chip?.remove();
    this.chip = null;
  }

  /** "+120" beside the score for 0.9 s. */
  pop(text) {
    // A new move's points come first: a bonus pill or a plain message steps aside; an offer to undo stays.
    if (this.isOpen && !(this.kind === 'message' && this.hasAction)) this.hide();
    this.chip?.remove();
    const chip = h('span.sup', { 'aria-hidden': 'true' }, text);
    this.scoreWrap.append(chip);
    this.chip = chip;
    const kf = reduced()
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }]
      : [
        { opacity: 0, transform: 'translateY(4px) scale(.8)', easing: EASE_OUT },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.22, easing: EASE_OUT },
        { opacity: 1, transform: 'translateY(-1px) scale(1)', offset: 0.65, easing: EASE_OUT },
        { opacity: 0, transform: 'translateY(-2px) scale(1)' },
      ];
    chip.animate(kf, { duration: 900, fill: 'forwards' }).onfinish = () => {
      chip.remove();
      if (this.chip === chip) this.chip = null;
    };
  }

  // ─── the pill ────────────────────────────────────────────────────

  /** The score's centre, in px from the lane's left edge (null when the score is hidden: open from the centre). */
  scoreX() {
    if (this.row.classList.contains('no-score')) return null;
    const l = this.el.getBoundingClientRect();
    const s = this.scoreWrap.getBoundingClientRect();
    return s.left + s.width / 2 - l.left;
  }

  /** The row's items fade under the pill; the level chip can't be reached while it is hidden. */
  setLaned(on) {
    this.row.classList.toggle('laned', on);
    if (!this.level) return;
    if (on) this.releaseFocus(this.level);
    this.level.inert = on;
  }

  /** Before a control goes away: focus moves to the board, and its buttons stop taking taps. */
  releaseFocus(scope) {
    if (scope.contains(document.activeElement)) this.refocus();
    if (scope === this.level) return;
    for (const b of scope.querySelectorAll('button')) b.disabled = true;
  }

  open(ox) {
    this.setLaned(true);
    this.el.classList.add('on');
    if (this.isOpen) return; // already open: the text swaps in place
    this.isOpen = true;
    for (const a of this.el.getAnimations()) a.cancel();
    const w = this.el.offsetWidth;
    const x = ox == null ? w / 2 : Math.max(KNOB, Math.min(w - KNOB, ox));
    this.shut = `inset(0px ${(w - x - KNOB).toFixed(1)}px 0px ${(x - KNOB).toFixed(1)}px round 999px)`;
    if (reduced()) {
      this.el.animate([{ opacity: 0, clipPath: FULL }, { opacity: 1, clipPath: FULL }], { duration: 120, fill: 'forwards' });
      return;
    }
    this.el.animate([{ clipPath: this.shut }, { clipPath: FULL }], { duration: OPEN_MS, easing: EASE_OUT, fill: 'forwards' });
    this.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, fill: 'forwards' });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.setLaned(false);
    this.releaseFocus(this.el); // no second tap on "Tap to undo" while the pill closes
    for (const a of this.el.getAnimations()) a.cancel();
    const r = reduced();
    const clip = this.el.animate([{ clipPath: FULL }, { clipPath: r ? FULL : this.shut }], { duration: r ? 120 : CLOSE_MS, easing: EASE_IN_OUT, fill: 'forwards' });
    this.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: r ? 120 : FADE_MS, delay: r ? 0 : CLOSE_MS - FADE_MS, fill: 'forwards' });
    clip.onfinish = () => {
      if (this.isOpen) return; // reopened meanwhile
      this.el.classList.remove('on');
      this.el.replaceChildren();
    };
  }

  /** Puts a text in the pill: the first rises in, a later one slides up over the last. */
  show(content) {
    const old = [...this.el.children].filter((c) => !c.classList.contains('gone'));
    const box = h('div.lt', {}, content);
    this.el.append(box);
    this.fit(box);
    const r = reduced();
    for (const o of old) {
      o.classList.add('gone');
      this.releaseFocus(o);
      const a = o.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: r ? 'none' : 'translateY(-9px)' }], { duration: r ? 1 : 180, easing: EASE_OUT, fill: 'forwards' });
      a.onfinish = () => o.remove();
    }
    const dy = old.length ? 9 : 6;
    box.animate([{ opacity: 0, transform: r ? 'none' : `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], {
      duration: r ? 1 : old.length ? 240 : 220, delay: r ? 0 : old.length ? 90 : 60, easing: EASE_OUT, fill: 'backwards',
    });
  }

  /**
   * Long texts (other languages, small phones) shrink a little, then are cut
   * with "…" (message and action alike). A message first takes two lines,
   * its action staying whole beside it, so a sentence keeps its end
   * ("…can't be loaded right now."). Bonus lines stay on one.
   */
  fit(box) {
    const parts = [...box.querySelectorAll('.lm, .la > span, .lb b')];
    for (let fs = 15; fs >= MIN_FS; fs--) {
      box.style.setProperty('--fs', `${fs}px`);
      if (parts.every((p) => p.scrollWidth <= p.clientWidth + 0.5)) return;
    }
    const lm = box.querySelector('.lm');
    if (!lm) return;
    box.classList.add('two');
    for (let fs = MIN_FS + 1; fs >= TWO_LINE_MIN_FS; fs--) {
      box.style.setProperty('--fs', `${fs}px`);
      const flat = parts.every((p) => p.scrollWidth <= p.clientWidth + 0.5);
      if (flat && lm.scrollHeight <= lm.clientHeight + 0.5 && lm.offsetHeight <= box.clientHeight) return;
    }
  }

  /** Says a message to screen readers (cleared first, so the same text is said again). */
  announce(text) {
    this.live.textContent = '';
    setTimeout(() => {
      this.live.textContent = text;
    }, 60);
  }
}
