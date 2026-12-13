/**
 * Translations: the app's own strings (i18n/<locale>.js, copied from its
 * ARB files by _tools/sudoku-i18n.py) plus the web-only strings
 * (i18n/web-<locale>.js), each locale merged over English.
 *
 * Messages use the app's ICU subset: {name} placeholders and
 * {n, plural, =0{…} one{…} other{…}} (nested, with # for the number).
 */

/** Locales the game ships, as the app names them. */
export const LOCALES = ['en'];

const cache = new Map();

/**
 * Loads the strings for a locale (falls back to English per key).
 * @returns {Promise<{t: (key: string, args?: object) => string, lang: string, rtl: boolean, strings: object}>}
 */
export async function loadStrings(locale = 'en') {
  const lang = LOCALES.includes(locale) ? locale : 'en';
  if (!cache.has(lang)) {
    cache.set(
      lang,
      (async () => {
        const [appEn, webEn] = await Promise.all([import('../../i18n/en.js'), import('../../i18n/web-en.js')]);
        let strings = { ...appEn.default, ...webEn.default };
        if (lang !== 'en') {
          const [app, web] = await Promise.all([
            import(`../../i18n/${lang}.js`).catch(() => ({ default: {} })),
            import(`../../i18n/web-${lang}.js`).catch(() => ({ default: {} })),
          ]);
          strings = { ...strings, ...app.default, ...web.default };
        }
        return makeTranslator(strings, lang);
      })(),
    );
  }
  return cache.get(lang);
}

/** A translator over a flat key → message object. */
export function makeTranslator(strings, lang = 'en') {
  const plural = new Intl.PluralRules(lang);
  const t = (key, args = {}) => {
    const msg = strings[key];
    if (msg == null) return key;
    return format(msg, args, plural);
  };
  return { t, lang, rtl: ['ar', 'fa', 'he', 'ur'].includes(lang), strings };
}

/** Formats one ICU message. */
export function format(msg, args, plural = new Intl.PluralRules('en')) {
  let out = '';
  let i = 0;
  while (i < msg.length) {
    const ch = msg[i];
    if (ch !== '{') {
      out += ch;
      i++;
      continue;
    }
    const end = matching(msg, i);
    if (end < 0) {
      out += msg.slice(i);
      break;
    }
    out += formatArg(msg.slice(i + 1, end), args, plural);
    i = end + 1;
  }
  return out;
}

function matching(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

function formatArg(body, args, plural) {
  const comma = body.indexOf(',');
  if (comma < 0) {
    const name = body.trim();
    return name in args ? String(args[name]) : `{${name}}`;
  }
  const name = body.slice(0, comma).trim();
  const rest = body.slice(comma + 1);
  const comma2 = rest.indexOf(',');
  const type = (comma2 < 0 ? rest : rest.slice(0, comma2)).trim();
  if (type !== 'plural' && type !== 'select') return `{${body}}`;
  const options = parseOptions(comma2 < 0 ? '' : rest.slice(comma2 + 1));
  const value = args[name];
  let chosen;
  if (type === 'plural') {
    const n = Number(value);
    chosen = options[`=${n}`] ?? options[plural.select(n)] ?? options.other ?? '';
    // '#' is the number — replaced in the message itself, before any argument text goes in.
    return format(replaceHash(chosen, String(n)), args, plural);
  }
  chosen = options[String(value)] ?? options.other ?? '';
  return format(chosen, args, plural);
}

/** Replaces '#' outside nested {…} (those belong to inner plurals). */
function replaceHash(msg, n) {
  let out = '';
  let depth = 0;
  for (const ch of msg) {
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    out += ch === '#' && depth === 0 ? n : ch;
  }
  return out;
}

function parseOptions(s) {
  const out = {};
  let i = 0;
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++;
    let key = '';
    while (i < s.length && s[i] !== '{' && !/\s/.test(s[i])) key += s[i++];
    while (i < s.length && /\s/.test(s[i])) i++;
    if (s[i] !== '{') break;
    const end = matching(s, i);
    if (end < 0) break;
    out[key] = s.slice(i + 1, end);
    i = end + 1;
  }
  return out;
}
