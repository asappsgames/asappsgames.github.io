// A picture of the moment with the result on it: into the phone's own share sheet, or saved as a file on a computer. Nothing is sent anywhere by us.
// A game says what stands on it: menus.card(shell, result) = { big: 'First', line: 'Neon harbour, 1:03.32', stars: 3 } and how it looks: menus.cardLook = { font, big, ink, sun, shade, star(ctx, x, y, size, on) }.
import { tongue, foreign } from './i18n.js';
const cover = (g, src, w, h) => { const k = Math.max(w / src.width, h / src.height), a = w / k, b = h / k; g.drawImage(src, (src.width - a) / 2, (src.height - b) / 2, a, b, 0, 0, w, h); };
function text(g, t, x, y, size, max, font) { let s = size; do { g.font = font(s); s -= 2; } while (g.measureText(t).width > max && s > 14); g.fillText(t, x, y); return s; }
export async function makePicture(s, card) {
  const G = s.stage.game, src = s.stage.canvas, tall = src.height > src.width, W = tall ? 1080 : 1600, H = card ? (tall ? 1350 : 900) : Math.round((W * s.root.clientHeight) / s.root.clientWidth), /* a photo is exactly what one has composed; the card has its own shape */ L = s.menus.cardLook || {}, c = document.createElement('canvas'), g = c.getContext('2d'), m = tall ? 64 : 72; c.width = W; c.height = H;
  if (card && foreign()) { const face = getComputedStyle(s.el).getPropertyValue('--face') || 'sans-serif', all = `${card.big} ${card.line || ''}`; await Promise.all([L.font, L.big].filter(Boolean).map((f) => document.fonts.load(f.replace('$', 40).replace('FACE', face), all).catch(() => 0))); } // a canvas does not wait for the letters of a language
  // the part of the canvas that will be seen, and in it the part above the words: there the game puts what matters
  { const cw = s.root.clientWidth, ch = s.root.clientHeight, k = Math.max(W / cw, H / ch), top = (ch - H / k) / 2, left = (cw - W / k) / 2; if (card && G.portrait) G.portrait(true, { top, left, right: left, bottom: top + (H / k) * 0.4 }); else G.render(); }
  cover(g, src, W, H); if (card && G.portrait) G.portrait(false); // straight after drawing the picture is still there
  if (card) {
    const f = g.createLinearGradient(0, H * 0.45, 0, H); f.addColorStop(0, `rgba(${L.shade || '8,8,16'},0)`); f.addColorStop(0.62, `rgba(${L.shade || '8,8,16'},.78)`); f.addColorStop(1, `rgba(${L.shade || '8,8,16'},.94)`); g.fillStyle = f; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    if (tongue.rtl) g.direction = 'rtl'; const look = getComputedStyle(s.el), face = look.getPropertyValue('--face') || 'sans-serif', font = (z) => (/Sofia Slant/.test(face) ? 'italic ' : '') + (L.font || '700 $px FACE').replace('$', z).replace('FACE', face), big = (z) => (L.big || L.font || '700 $px FACE').replace('$', z).replace('FACE', face).replace('italic', tongue.rtl ? 'normal' : 'italic'); let y = H - m;
    g.fillStyle = L.sun || '#fff'; g.textAlign = 'right'; g.font = font(tall ? 34 : 32); g.fillText('asappsgames.com', W - m, y); g.textAlign = 'left'; g.fillStyle = L.ink || '#fff'; text(g, L.name, m, y, tall ? 34 : 32, W * 0.5, font);
    y -= tall ? 92 : 84; if (card.line) { g.fillStyle = L.ink || '#fff'; text(g, card.line, m, y, tall ? 46 : 42, W - 2 * m, font); y -= tall ? 74 : 66; }
    g.fillStyle = L.sun || '#fff'; const z = text(g, card.big, m - 4, y, tall ? 150 : 140, W - 2 * m, big); if (card.stars !== undefined && L.star) { const q = tall ? 74 : 66; for (let i = 0; i < 3; i++) { g.save(); g.translate(m + q / 2 + i * q * 1.28, y - z - q * 0.72); L.star(g, q, i < card.stars); g.restore(); } }
  }
  else { g.font = (L.font || '700 $px FACE').replace('$', tall ? 30 : 28).replace('FACE', getComputedStyle(s.el).getPropertyValue('--face') || 'sans-serif'); g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.86)'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 10; g.fillText('asappsgames.com', W - m * 0.6, H - m * 0.6); }
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
}
/** Returns 'shared', 'saved', 'no' (the player closed the sheet) or 'failed'. */
export async function share(s, card, words = '') {
  try {
    const blob = await makePicture(s, card), name = `${s.id}.jpg`, file = new File([blob], name, { type: 'image/jpeg' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: words }); return 'shared'; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); return 'saved';
  } catch (e) { if (e?.name === 'AbortError') return 'no'; console.warn('share', e); return 'failed'; }
}
