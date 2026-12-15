/**
 * Translations: the app's own strings (i18n/<locale>.js, copied from its
 * ARB files by _tools/sudoku-i18n.py) plus the web-only strings
 * (i18n/web-<locale>.js), each locale merged over English.
 *
 * Messages use the app's ICU subset: {name} placeholders and
 * {n, plural, =0{…} one{…} other{…}} (nested, with # for the number).
 */

/** Locales the game ships, as the app names them (its lib/l10n/app_<locale>.arb files). */
export const LOCALES = [
  'ar', 'bn', 'ca', 'cs', 'da', 'de', 'el', 'en', 'es', 'es_MX', 'fa', 'fi', 'fr', 'fr_CA', 'he', 'hi', 'hr', 'hu', 'id',
  'it', 'ja', 'ko', 'ms', 'nb', 'nl', 'pl', 'pt', 'pt_PT', 'ro', 'ru', 'sk', 'sv', 'th', 'tr', 'uk', 'vi', 'zh', 'zh_TW',
];

/** Languages written right to left. */
const RTL = ['ar', 'fa', 'he', 'ur'];

/** Old or umbrella language codes browsers still send. */
const ALIASES = { iw: 'he', in: 'id', no: 'nb', nn: 'nb' };

/** Regions that write Chinese in Traditional characters. */
const TRADITIONAL = ['TW', 'HK', 'MO'];

/**
 * Regions whose Spanish reads as Latin American: Latin America (419) and its
 * parts (South America 005, Central America 013, the Caribbean 029), the
 * Spanish-speaking countries there, and the United States.
 */
const LATIN_AMERICA = [
  '419', '005', '013', '029', 'AR', 'BO', 'BZ', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'GT', 'HN', 'MX', 'NI', 'PA', 'PE',
  'PR', 'PY', 'SV', 'US', 'UY', 'VE',
];

/**
 * Picks the locale for the browser's ordered language list, as the app's
 * resolveAppLocale does for the phone's: exact language + region first,
 * then language only, trying each preference in turn; English otherwise.
 * Three web additions: Chinese follows its script (Hant, or Taiwan / Hong
 * Kong / Macau with no script, is Traditional), Norwegian 'no' / 'nn' read
 * as Bokmål, and Latin American Spanish (es-419, es-AR, es-US…) gets the
 * Mexican translation; Spanish with no region, or Spain's, stays es.
 * @param {readonly string[]} preferred e.g. navigator.languages
 */
export function resolveLocale(preferred = []) {
  for (const raw of preferred) {
    const all = String(raw || '').replace(/_/g, '-').split('-').filter(Boolean);
    // language[-script][-region] only: stop at an extension (-u-…, -x-…)
    const end = all.findIndex((p, i) => i > 0 && p.length === 1);
    const parts = end > 0 ? all.slice(0, end) : all;
    if (!parts.length) continue;
    const base = parts[0].toLowerCase();
    const language = ALIASES[base] || base;
    const script = /^[a-z]{4}$/i.test(parts[1] || '') ? parts[1].toLowerCase() : undefined;
    const regionTag = parts[script ? 2 : 1] || '';
    const region = /^([a-z]{2}|\d{3})$/i.test(regionTag) ? regionTag.toUpperCase() : undefined;
    if (language === 'zh') return script === 'hant' || (!script && TRADITIONAL.includes(region)) ? 'zh_TW' : 'zh';
    if (language === 'es' && LATIN_AMERICA.includes(region)) return 'es_MX';
    if (region && LOCALES.includes(`${language}_${region}`)) return `${language}_${region}`;
    if (LOCALES.includes(language)) return language;
  }
  return 'en';
}

/** The BCP 47 tag for a locale (html lang, Intl). The app's pt is Brazilian and its zh Simplified. */
const TAGS = { pt: 'pt-BR', zh: 'zh-Hans', zh_TW: 'zh-TW' };
export const tagFor = (locale) => TAGS[locale] || locale.replace('_', '-');

const cache = new Map();

/**
 * Loads the strings for a locale (falls back to English per key). If a
 * locale's file fails to load the whole page stays English, rather than an
 * English page marked (and mirrored) as that language.
 * @returns {Promise<{t: (key: string, args?: object) => string, locale: string, lang: string, intl: string, rtl: boolean, strings: object}>}
 */
export async function loadStrings(locale = 'en') {
  const code = LOCALES.includes(locale) ? locale : 'en';
  if (!cache.has(code)) {
    cache.set(
      code,
      (async () => {
        // All four files at once: a visitor in another language waits for one round trip, not two.
        const files = [import('../../i18n/en.js'), import('../../i18n/web-en.js')];
        if (code !== 'en') files.push(import(`../../i18n/${code}.js`), import(`../../i18n/web-${code}.js`));
        const [appEn, webEn, app, web] = await Promise.allSettled(files);
        if (appEn.status === 'rejected') throw appEn.reason;
        if (webEn.status === 'rejected') throw webEn.reason;
        const english = { ...appEn.value.default, ...webEn.value.default };
        if (code === 'en') return makeTranslator(english, 'en');
        if (app.status === 'rejected' || web.status === 'rejected') {
          console.error(`Sudoku: the ${code} strings did not load; showing English.`, (app.status === 'rejected' ? app : web).reason);
          return makeTranslator(english, 'en');
        }
        return makeTranslator({ ...english, ...app.value.default, ...web.value.default }, code);
      })(),
    );
  }
  return cache.get(code);
}

/**
 * A translator over a flat key → message object.
 * `locale` is the app's name ('es_MX'), `lang` its BCP 47 tag ('es-MX'),
 * and `intl` the tag every number and date formatter takes: Gregorian
 * dates and Western digits in every language, as the app shows them
 * (Intl would otherwise give fa the Persian calendar and digits, th the
 * Buddhist year, bn Bengali digits).
 */
export function makeTranslator(strings, locale = 'en') {
  const lang = tagFor(locale);
  const plural = new Intl.PluralRules(lang);
  const t = (key, args = {}) => {
    const msg = strings[key];
    if (msg == null) return key;
    return format(msg, args, plural);
  };
  return { t, locale, lang, intl: `${lang}-u-ca-gregory-nu-latn`, rtl: RTL.includes(lang.split('-')[0]), strings };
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
