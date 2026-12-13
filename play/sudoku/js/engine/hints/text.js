/**
 * Smart-hint message rendering: turns a hint step (template id + tokens)
 * into coloured text spans, and gives technique titles.
 *
 * Port of HintStrings.resolveMessage / title / localizeUnitWord
 * (lib/widgets/game/hint_strings.dart). The pipeline is the app's:
 *  1. substitute every {slot} in the localized template with its token
 *     (unit-word slots localized first);
 *  2. substitute the same values into each coloured phrase;
 *  3. paint every occurrence of each phrase, in declaration order (later
 *     phrases win on overlap). A composite phrase ('{x} and {y}') that does
 *     not occur in a translated template falls back to painting each slot
 *     value on its own.
 *
 * `strings` is a flat key → text object (the locale merged over English,
 * from play/sudoku/i18n/<locale>.js).
 */

import { TEMPLATES, TEMPLATE_KEYS, WORD_KEYS, UNIT_KEYS, UNIT_WORD_SLOTS, TITLE_KEYS } from './textSpec.js';

const SLOT_PATTERN = /\{(\w+)\}/g;
const SUM_PATTERN = /[0-9٠-٩۰-۹]+(?:\s*[−+=×-]\s*[0-9٠-٩۰-۹]+)+/g;

/** Localized title of a technique (HintTechnique object or its name). */
export function hintTitle(strings, technique) {
  const name = typeof technique === 'string' ? technique : technique.name;
  const key = TITLE_KEYS[name];
  return (key && strings[key]) || name;
}

/** Raw unit name ('row', 'columns', …) → localized word; unknown names pass through. */
export function localizeUnitWord(strings, raw) {
  const key = UNIT_KEYS[raw];
  return (key && strings[key]) || raw;
}

/** Wraps worked sums ("13 − 6 = 7") in LTR isolates for RTL text. */
export const isolateSums = (text) => text.replace(SUM_PATTERN, (m) => `⁦${m}⁩`);

/** A digit list ("1, 2, 4") with the language's own comma. */
const digitList = (lang, text) => (['ar', 'fa', 'ur'].includes(lang) ? text.split(', ').join('، ') : text);

const substitute = (text, values) => {
  let result = text;
  for (const [slot, value] of values) result = result.split(`{${slot}}`).join(value);
  return result;
};

/** Localized template text in {slot} form, or null for an unknown id. */
export function templateText(strings, id) {
  const key = TEMPLATE_KEYS[id];
  const raw = key ? strings[key] : undefined;
  if (raw == null) return null;
  return raw.replace(/\[\[(\w+)\]\]/g, (_, slot) => `{${slot}}`);
}

const localizePhrase = (strings, phrase) => {
  if (phrase.includes('{')) return phrase;
  const key = WORD_KEYS[phrase];
  return (key && strings[key]) || phrase;
};

function paintAll(text, roles, phrase, role) {
  let painted = false;
  let from = 0;
  while (from < text.length) {
    const index = text.indexOf(phrase, from);
    if (index < 0) break;
    painted = true;
    for (let i = index; i < index + phrase.length; i++) roles[i] = role;
    from = index + phrase.length;
  }
  return painted;
}

/**
 * Resolves one step's message into spans [{text, role}] (role: 'plain' |
 * 'digit' | 'cause' | 'target' | 'affected'). An unknown template id
 * renders as the raw id, so a missed key is loud instead of blank.
 * @param {Record<string, string>} strings
 * @param {{templateId: string, tokens: {slot: string, text: string}[]}} step
 * @param {{lang?: string, rtl?: boolean}} [options]
 */
export function resolveMessage(strings, step, { lang = 'en', rtl = false } = {}) {
  const template = TEMPLATES[step.templateId];
  if (!template) return [{ text: step.templateId, role: 'plain' }];

  const values = new Map();
  for (const token of step.tokens) {
    values.set(
      token.slot,
      UNIT_WORD_SLOTS.includes(token.slot)
        ? localizeUnitWord(strings, token.text)
        : token.slot === 'digits'
          ? digitList(lang, token.text)
          : token.text,
    );
  }

  const substituted = substitute(templateText(strings, step.templateId) ?? step.templateId, values);
  const text = rtl ? isolateSums(substituted) : substituted;
  const roles = new Array(text.length).fill('plain');

  for (const [spec, role] of template) {
    const phrase = substitute(localizePhrase(strings, spec), values);
    if (phrase.length === 0) continue;
    if (paintAll(text, roles, phrase, role)) continue;
    const slotValues = [...spec.matchAll(SLOT_PATTERN)].map((m) => values.get(m[1]) ?? '').filter((v) => v.length > 0);
    if (slotValues.length > 1) for (const value of slotValues) paintAll(text, roles, value, role);
  }

  const spans = [];
  let runStart = 0;
  for (let i = 1; i <= text.length; i++) {
    if (i === text.length || roles[i] !== roles[runStart]) {
      spans.push({ text: text.substring(runStart, i), role: roles[runStart] });
      runStart = i;
    }
  }
  return spans;
}
