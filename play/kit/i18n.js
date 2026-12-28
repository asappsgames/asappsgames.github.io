// The language of the games: chosen from the browser's own list (or ?lang=de for a look), one file per game and language, i18n/<locale>.json (made by dev/i18n/build.mjs).
// English needs no file and no waiting: its words are in words.js. When a file does not come, the whole game stays English.
// Texts may hold {n} and {n, plural, one{# lamp} few{...} other{# lamps}}; # is the number.
export const LOCALES = ['ar', 'bn', 'ca', 'cs', 'da', 'de', 'el', 'en', 'es', 'es_MX', 'fa', 'fi', 'fr', 'fr_CA', 'he', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'ko', 'ms', 'nb', 'nl', 'pl', 'pt', 'pt_PT', 'ro', 'ru', 'sk', 'sl', 'sv', 'th', 'tr', 'uk', 'vi', 'zh', 'zh_TW'];
const RTL = ['ar', 'fa', 'he'], ALIAS = { iw: 'he', in: 'id', no: 'nb', nn: 'nb' }, TRADITIONAL = ['TW', 'HK', 'MO'], TAG = { pt: 'pt-BR', zh: 'zh-Hans', zh_TW: 'zh-TW' };
// Spanish as spoken in Latin America and the United States
const AMERICAS = ['419', '005', '013', '029', 'AR', 'BO', 'BZ', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'GT', 'HN', 'MX', 'NI', 'PA', 'PE', 'PR', 'PY', 'SV', 'US', 'UY', 'VE'];
/** The same choice as in the web Sudoku and Solitaire: each wish of the browser in turn, with its region first, then the language alone; otherwise English. */
export function resolveLocale(wishes = []) {
  for (const raw of wishes) {
    const all = String(raw || '').replace(/_/g, '-').split('-').filter(Boolean), end = all.findIndex((p, i) => i > 0 && p.length === 1), parts = end > 0 ? all.slice(0, end) : all; if (!parts.length) continue;
    const base = parts[0].toLowerCase(), lang = ALIAS[base] || base, script = /^[a-z]{4}$/i.test(parts[1] || '') ? parts[1].toLowerCase() : '', r = parts[script ? 2 : 1] || '', region = /^([a-z]{2}|\d{3})$/i.test(r) ? r.toUpperCase() : '';
    if (lang === 'zh') return script === 'hant' || (!script && TRADITIONAL.includes(region)) ? 'zh_TW' : 'zh'; if (lang === 'es' && AMERICAS.includes(region)) return 'es_MX'; if (region && LOCALES.includes(`${lang}_${region}`)) return `${lang}_${region}`; if (LOCALES.includes(lang)) return lang;
  }
  return 'en';
}

/** What is spoken now. One page holds one game, so there is one of it. */
export const tongue = { locale: 'en', lang: 'en', intl: 'en-US', rtl: false, plural: null };
export const foreign = () => tongue.locale !== 'en';
function use(locale) { const lang = TAG[locale] || locale.replace('_', '-'); Object.assign(tongue, { locale, lang, intl: locale === 'en' ? 'en-US' : `${lang}-u-ca-gregory-nu-latn`, rtl: RTL.includes(locale), plural: new Intl.PluralRules(lang) }); }
/** Fetches the words of a game in the visitor's language and returns them over the English ones. */
export async function speak(base, words, common, version = '') {
  const asked = new URLSearchParams(location.search).get('lang'), locale = resolveLocale(asked ? [asked] : navigator.languages?.length ? navigator.languages : [navigator.language]), english = { ...common, ...words }; if (locale === 'en') return english;
  try { const r = await fetch(new URL(`i18n/${locale}.json${version}`, base)); if (!r.ok) throw new Error(r.status); const own = await r.json(); use(locale); return { ...english, ...own }; } catch (e) { console.warn(`no words for ${locale}, staying with English`, e); return english; }
}

/** Fills in a text. A number is written the way the language writes it. */
export function fill(s, v) {
  if (!v || !s.includes('{')) return s; if (!s.includes('plural')) return s.replace(/\{(\w+)\}/g, (_, k) => show(v[k]));
  let out = ''; for (let i = 0; i < s.length; i++) {
    if (s[i] !== '{') { out += s[i]; continue; } const j = close(s, i); if (j < 0) return out + s.slice(i); const m = s.slice(i + 1, j).match(/^\s*(\w+)\s*(?:,\s*plural\s*,([\s\S]*))?$/); i = j; if (!m) continue; const x = v[m[1]]; if (m[2] === undefined) { out += show(x); continue; }
    const n = typeof x === 'number' ? x : +String(x ?? 0).replace(/[^\d-]/g, ''), F = forms(m[2]); out += fill((F['=' + n] ?? F[(tongue.plural || (tongue.plural = new Intl.PluralRules(tongue.lang))).select(n)] ?? F.other ?? '').replace(/#/g, show(x)), v);
  }
  return out;
}
const show = (x) => (x === undefined || x === null ? '' : typeof x === 'number' && foreign() ? num(x, 0, 2) : String(x));
const close = (s, i) => { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && !--d) return j; } return -1; };
const forms = (s) => { const F = {}; for (let i = 0; i < s.length; ) { const m = s.slice(i).match(/^\s*(=?\w+)\s*\{/); if (!m) break; const a = i + m[0].length - 1, b = close(s, a); if (b < 0) break; F[m[1]] = s.slice(a + 1, b); i = b + 1; } return F; };

/** 1,203 or 1.203 or 1 203 */
export const num = (n, least = 0, most = least) => n.toLocaleString(tongue.intl, { minimumFractionDigits: least, maximumFractionDigits: most });
/** 24 December, from '2026-12-24' */
export const dayMonth = (d) => new Date(d + 'T12:00').toLocaleDateString(foreign() ? tongue.intl : 'en', { day: 'numeric', month: 'long' });
export const weekday = (d) => d.toLocaleDateString(foreign() ? tongue.intl : 'en', { weekday: 'narrow' });
/** A label in the middle of a sentence. German nouns stay large. */
export const low = (s) => (tongue.locale === 'de' ? s : s.toLocaleLowerCase(tongue.lang));
/** A line that begins with something filled in begins with a large letter all the same. */
export const cap = (s) => (foreign() ? s.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase(tongue.lang)) : s);
/** What stands between two pieces of a line. */
export const sep = () => ({ ar: '، ', fa: '، ', ja: '、', zh: '，', zh_TW: '，' }[tongue.locale] || ', ');
/** The end of a sentence, when another one follows. */
export const stop = () => ({ ja: '。', zh: '。', zh_TW: '。', hi: '। ', bn: '। ' }[tongue.locale] || '. ');
/** A headline of two lines, in one. */
export const flat = (s) => s.replace(/<br>/g, /^(ja|zh|zh_TW|th)$/.test(tongue.locale) ? '' : ' ');
/** The hours of the roads are all early in the morning: "am" is said only where it is usual. */
export const am = () => (foreign() ? '' : 'am');
/** How wide a word is, in letters: Chinese, Japanese and Korean signs are as wide as two. */
export const letters = (s) => [...s].reduce((n, c) => n + (/\p{M}/u.test(c) ? 0 : /[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uff60]/.test(c) ? 1.8 : 1), 0);

/* ── Longer words than the English ones ── */
const ownText = (e) => { for (const n of e.childNodes) if (n.nodeType === 3 && n.data.trim()) return true; return false; };
const inner = (a) => { const r = a.getBoundingClientRect(), c = getComputedStyle(a), k = a.offsetWidth ? r.width / a.offsetWidth : 1; return { l: r.left + (parseFloat(c.paddingLeft) + parseFloat(c.borderLeftWidth)) * k, r: r.right - (parseFloat(c.paddingRight) + parseFloat(c.borderRightWidth)) * k, t: r.top, b: r.bottom, c }; };
/** Makes text smaller where it does not fit into its button, its row or the screen: the longest words first, never below 62 %. The screens were drawn for English, so it only works for the other languages. */
export function fit(el, least = 0.62) {
  if (!foreign() || !el?.isConnected) return; const L = []; for (const e of el.querySelectorAll('*')) { if (e.full) { e.style.fontSize = ''; e.full = 0; } if (!(e instanceof SVGElement) && ownText(e) && e.offsetWidth && !e.closest('[inert], .nofit')) L.push(e); }
  const range = document.createRange(), text = (e) => { let l = 1e9, r = -1e9, t = 1e9, b = -1e9; for (const n of e.childNodes) if (n.nodeType === 3 && n.data.trim()) { range.selectNodeContents(n); for (const q of range.getClientRects()) if (q.width > 0.5) { l = Math.min(l, q.left); r = Math.max(r, q.right); t = Math.min(t, q.top); b = Math.max(b, q.bottom); } } return { l, r, t, b, w: r - l }; };
  const smaller = (e, k) => { const now = parseFloat(getComputedStyle(e).fontSize), was = e.full || (e.full = now), to = Math.max(was * (was < 17 ? Math.max(least, 0.82) : least) /* small print stays readable */, now * Math.max(0.8, Math.min(0.985, k))); if (to >= now - 0.05) return false; e.style.fontSize = to.toFixed(2) + 'px'; return true; };
  for (let round = 0; round < 12; round++) { let again = false;
    for (const K of el.querySelectorAll('.kinds')) { if (getComputedStyle(K).justifyContent !== 'space-between' || !K.offsetWidth) continue; // a row of tabs across the whole width: all of them get smaller together until there is air between them
      const B = L.filter((e) => e.parentNode === K), x = inner(K), room = x.r - x.l - (B.length - 1) * 14 * (K.getBoundingClientRect().width / K.offsetWidth), w = B.reduce((n, e) => n + text(e).w, 0); if (w > room + 1) for (const e of B) again = smaller(e, room / w) || again; }
    for (const e of L) { const q = text(e); if (q.w <= 0) continue;
      for (let a = e; a && a !== el.parentNode; a = a.parentElement) {
        if (a !== e && a.matches('.scroll, .slats.side')) break; const c = getComputedStyle(a); if (c.display === 'inline' || c.display === 'contents') continue; const x = inner(a), row = a.matches('.row, .top, .bar2, .bkt'), off = Math.max(q.r - x.r, x.l - q.l, row ? Math.max(...[...a.children].map((o) => o.getBoundingClientRect().right)) - x.r : 0); // a box the text should stay in; a row also counts its buttons and pictures
        if (off > 1.2 && e.closest('.row')) { const k = (x.r - x.l) / (x.r - x.l + off * 1.15), R = e.closest('.row'); for (const o of L) if (R.contains(o)) again = smaller(o, k) || again; break; } // buttons side by side keep one size
        if (off > 1.2) { let who = e, w = q.w; if (a !== e && /flex/.test(c.display) && !/column/.test(c.flexDirection)) for (const o of L) if (o !== e && a.contains(o)) { const p = text(o); if (p.w > w && !/^[\d\s.,:/+]*$/.test(o.textContent)) { who = o; w = p.w; } } /* in a row the longest text gives way, not the last one */ again = smaller(who, (w - off) / w) || again; break; }
        if (a.matches('button') && (q.b > x.b + 1 || q.t < x.t - 1)) { again = smaller(e, 0.93) || again; break; } if (/absolute|fixed/.test(c.position) && a !== e) { if (a === el) break; const S = inner(el), out = Math.max(q.r - S.r, S.l - q.l); if (out > 0) again = smaller(e, (q.w - out) / q.w) || again; break; }
      } }
    if (!again) break; }
}
