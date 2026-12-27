// The settings, the same in all three games and dressed in the colours of each (variables --s-... in shell.css). Opened from the pause and from the start screen; everything works at once and is kept in this browser.
// A game adds its own rows with menus.settings = [{ id: 'aim', label: 'aim', now: (s) => 'normal', all: [['slow', 'aim.slow'], ...], set: (s, v) => ... }]
import { soundPrefs, saveSound } from './save.js';
import { setSound } from './sound.js';
import { canFeel, feel } from './feel.js';
export const loud = (k) => (soundPrefs[k] ? soundPrefs[k + 'Vol'] ?? 1 : 0);
const PICTURE = ['auto', 'high', 'low'];
const slider = (s, k) => `<label class="sl"><span>${s.t('set.' + k)}</span><input type="range" min="0" max="10" step="1" value="${Math.round(loud(k) * 10)}" data-set="${k}" style="--v:${loud(k) * 100}%"><output>${Math.round(loud(k) * 10)}</output></label>`;
const choice = (s, id, label, now, all, line = '') => `<div class="ch" role="group" aria-label="${s.t(label)}"><span>${s.t(label)}</span><div>${all.map(([v, w]) => `<button data-do="set" data-v="${id}:${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}">${s.t(w)}</button>`).join('')}</div>${line ? `<small>${s.t(line)}</small>` : ''}</div>`;
export const settingsScreen = (s) => { const p = soundPrefs.picture || 'auto'; return `<div class="sback"></div><div class="sets"><h2>${s.t('settings')}</h2>${slider(s, 'effects')}${slider(s, 'music')}${(s.menus.settings || []).map((r) => choice(s, r.id, r.label, r.now(s), r.all)).join('')}${choice(s, 'picture', 'set.picture', p, PICTURE.map((v) => [v, 'set.' + v]), `set.${p}Line`)}${canFeel() || s.byPad ? choice(s, 'buzz', 'set.buzz', soundPrefs.buzz === false ? 'off' : 'on', [['on', 'set.on'], ['off', 'set.off']]) : ''}<button class="sdone" data-do="setDone" data-main>${s.t('set.done')}</button></div>`; };
/** A slider has been moved. */
export function slide(s, input) {
  const k = input.dataset.set, v = +input.value / 10; input.was ??= loud(k) || (soundPrefs[k + 'Vol'] ?? 1); clearTimeout(input.rest); input.rest = setTimeout(() => { input.was = undefined; }, 1500); // pulled down to nothing in one go: the switch in the pause brings back the loudness from before the pull, not its last step
  soundPrefs[k + 'Vol'] = v || input.was || 1; soundPrefs[k] = v > 0; saveSound(); setSound(k, loud(k)); input.style.setProperty('--v', v * 100 + '%'); input.nextElementSibling.textContent = input.value;
}
/** A button has been pressed: "picture:low". */
export function choose(s, v) {
  const [id, x] = v.split(':'), own = (s.menus.settings || []).find((r) => r.id === id); if (own) own.set(s, x); else if (id === 'picture') { soundPrefs.picture = x; saveSound(); s.stage?.choosePicture?.(x); } else if (id === 'buzz') { soundPrefs.buzz = x === 'on'; saveSound(); feel(30, s.byPad); }
  const keep = document.activeElement?.dataset.v; s.go('settings', s.arg, true); if (id === 'picture') peek(s); if (keep) s.el.querySelector(`[data-v="${keep}"]`)?.focus({ preventScroll: true });
}
/** The picture behind the page stands clear for a moment, so that one sees what the choice does. */
function peek(s) { const el = s.el; el.classList.add('peek'); clearTimeout(s.peekT); s.peekT = setTimeout(() => el.classList.remove('peek'), 2600); }
