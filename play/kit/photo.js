// Photo mode, from the pause: the menus go, one looks around with a finger, mouse, wheel or stick, and saves the picture.
// The game's part: game.photo(on), photoMove(dx, dy) in pixels, photoZoom(k). Only games that have it show the button.
import { ic } from './icons.js';
import { share } from './share.js';
export const canPhoto = (s) => !!s.stage?.game?.photo;
export const photoScreen = (s) => `<div class="phold"></div><button class="phx" data-do="photoEnd" aria-label="${s.t('back')}">${ic.close}</button><p class="phint">${s.t('photoHint')}</p><button class="phgo" data-do="snap" data-main aria-label="${s.t('snap')}"><i></i></button>`;
export function mountPhoto(el, s) {
  const G = s.stage.game, pts = new Map(); let gap = 0; if (G.photo(true) === false) { setTimeout(() => s.escape(), 0); return; } s.stage.run(); const pad = el.querySelector('.phold'), hint = el.querySelector('.phint'), seen = () => hint.classList.add('gone'); setTimeout(seen, 5000);
  pad.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  pad.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); try { pad.setPointerCapture(e.pointerId); } catch {} gap = 0; });
  pad.addEventListener('pointermove', (e) => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; seen(); if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) G.photoZoom(d / gap); gap = d; } else G.photoMove(dx, dy); });
  for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, (e) => { pts.delete(e.pointerId); gap = 0; });
  pad.addEventListener('wheel', (e) => { e.preventDefault(); G.photoZoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.004)); seen(); }, { passive: false });
}
export async function snap(s, b) { if (b.classList.contains('busy')) return; b.classList.add('busy'); const f = document.createElement('div'); f.className = 'phflash'; s.el.append(f); setTimeout(() => f.remove(), 420); const how = await share(s, null, s.t('shareText')); b.classList.remove('busy'); if (how === 'saved') s.note(s.t('saved'), 2.4); }
