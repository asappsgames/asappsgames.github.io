// The book of honours: a calendar of the daily puzzles or shots, with older days to catch up, and a list that tells what else there is to find.
// A game brings menus.honours = [{ id: 'owl', goal: 1, now: (s) => 0..goal }] and the words 'h.owl' and 'h.owl.text'; menus.calendar = true shows the days.
import { ic } from './icons.js';
import { today } from './save.js';
const back = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() - n); return today(x); };
/** Days in a row up to today (or yesterday, as long as today can still be done). A day that was caught up later lights the calendar, but does not count here. */
export function streak(s) { const t = today(), on = (d) => { const o = s.save.day(d); return o?.[0] > 0 && o[2] !== 0; }; let n = 0, d = on(t) ? t : back(t, 1); while (on(d)) { n++; d = back(d, 1); } return n; }
const state = (s) => (s.menus.honours || []).map((h) => ({ ...h, n: Math.min(h.goal, Math.floor(h.now(s) || 0)) }));
export const wonNow = (s) => state(s).filter((h) => h.n >= h.goal).map((h) => h.id);
const medal = (on) => `<svg class="medal ${on ? 'on' : ''}" viewBox="0 0 40 48" aria-hidden="true"><path class="rb1" d="M10 2h8l5 17h-7z"/><path class="rb2" d="M30 2h-8l-5 17h7z"/><circle cx="20" cy="31" r="14"/><path class="st" d="M20 22.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z"/></svg>`;
function calendar(s) {
  const t = today(), d0 = new Date(t + 'T12:00'), lang = document.documentElement.lang || 'en', dow = (d0.getDay() + 6) % 7, cells = 28 + dow + 1, n = streak(s); let h = '';
  for (let i = 0; i < 7; i++) h += `<b>${new Date(2024, 0, 1 + i).toLocaleDateString(lang, { weekday: 'narrow' })}</b>`;
  for (let k = cells - 1; k >= 0; k--) { const d = back(t, k), st = s.save.day(d)?.[0] || 0, now = !k; h += `<button data-do="oldDay" data-v="${d}" class="${st ? 'did' : ''} ${now ? 'today' : ''}" aria-label="${new Date(d + 'T12:00').toLocaleDateString(lang, { day: 'numeric', month: 'long' })}${st ? ', ' + s.t('stars', { n: st }) : ''}"><span>${+d.slice(8)}</span><i>${'<u></u>'.repeat(st)}</i></button>`; }
  const best = Math.max(n, s.save.top('stat', 'streak')); return `<div class="cal"><div class="cals ${n ? '' : 'none'}">${n ? `<strong>${n}</strong><span>${s.t(n === 1 ? 'inRow1' : 'inRow')}</span>` : `<span>${s.t('rowNone')}</span>`}${best ? `<small>${s.t('inRowBest', { n: best })}</small>` : ''}</div><div class="days">${h}</div><p>${s.t('catchUp')}</p></div>`;
}
export function bookScreen(s) {
  const H = state(s), done = H.filter((h) => h.n >= h.goal), open = H.filter((h) => h.n < h.goal).sort((a, b) => b.n / b.goal - a.n / a.goal), row = (h) => { const on = h.n >= h.goal; return `<li class="${on ? 'on' : ''}">${medal(on)}<div><b>${s.t('h.' + h.id)}</b><small>${s.t('h.' + h.id + '.text')}</small>${on || h.goal < 2 ? '' : `<i class="bar"><u style="width:${(h.n / h.goal) * 100}%"></u></i>`}</div>${on || h.goal < 2 ? '' : `<em>${h.n.toLocaleString("en-US")} / ${h.goal.toLocaleString("en-US")}</em>`}</li>`; };
  return `<div class="sback"></div><div class="book scroll"><div class="bkt"><button class="bkb" data-do="bookEnd" aria-label="${s.t('back')}">${ic.back}</button><h2>${s.t('honours')}</h2><span>${s.t('honoursOf', { n: done.length, of: H.length })}</span></div>${s.menus.calendar ? calendar(s) : ''}${s.menus.bookPage?.(s) || ''}<ul>${[...open.slice(0, 3), ...done, ...open.slice(3)].map(row).join('')}</ul></div>`;
}
