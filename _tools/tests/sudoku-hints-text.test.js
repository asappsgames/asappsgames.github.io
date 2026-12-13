// Hint message rendering (play/sudoku/js/engine/hints/text.js).
// The app's HintStrings needs Flutter, so its outputs can't be diffed
// directly; these tests pin the pipeline on known steps and check the
// registry against the English strings (the English half of the app's
// hint_l10n_parity_test — the per-locale half lands with the languages).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import en from '../../play/sudoku/i18n/en.js';
import { TEMPLATES, TEMPLATE_KEYS, WORD_KEYS, TITLE_KEYS } from '../../play/sudoku/js/engine/hints/textSpec.js';
import { resolveMessage, hintTitle, templateText, localizeUnitWord, isolateSums } from '../../play/sudoku/js/engine/hints/text.js';
import { HintTechnique, hintToken } from '../../play/sudoku/js/engine/hints/model.js';

const step = (templateId, tokens) => ({ templateId, tokens: tokens.map(([s, t, r = 'digit']) => hintToken(s, t, r)) });
const joined = (spans) => spans.map((s) => s.text).join('');
const coloured = (spans) => spans.filter((s) => s.role !== 'plain').map((s) => [s.text, s.role]);

describe('registry', () => {
  test('every template has English text', () => {
    for (const id of Object.keys(TEMPLATES)) {
      assert.ok(TEMPLATE_KEYS[id], `${id} has a key`);
      assert.equal(typeof en[TEMPLATE_KEYS[id]], 'string', `${id} → ${TEMPLATE_KEYS[id]}`);
    }
  });

  test('every static coloured word appears verbatim in its English template', () => {
    const misses = [];
    for (const [id, phrases] of Object.entries(TEMPLATES)) {
      const text = templateText(en, id);
      for (const [phrase] of phrases) {
        if (phrase.includes('{')) continue;
        const word = WORD_KEYS[phrase] ? en[WORD_KEYS[phrase]] : phrase;
        if (!text.includes(word)) misses.push(`${id}|${phrase}`);
      }
    }
    assert.deepEqual(misses, []);
  });

  test('every technique has a title', () => {
    for (const t of Object.values(HintTechnique)) {
      assert.ok(TITLE_KEYS[t.name], t.name);
      assert.ok(en[TITLE_KEYS[t.name]], t.name);
    }
    assert.equal(hintTitle(en, HintTechnique.hiddenSingle), en.hintTitleHiddenSingle);
  });
});

// The English half of hint_flow_test.dart's 'HintStrings legacy parity'.
describe('HintStrings legacy parity', () => {
  test('titles — legacy names with the Numner typo deliberately fixed (display only; the persisted typeKey keeps the typo)', () => {
    assert.equal(hintTitle(en, HintTechnique.hiddenSingle), 'Last Possible Number');
    assert.equal(HintTechnique.hiddenSingle.typeKey, 'LastPossibleNumner');
    assert.equal(hintTitle(en, HintTechnique.hiddenSingleLine), 'Hidden Single');
    assert.equal(hintTitle(en, HintTechnique.xWing), 'X-Wing');
    assert.equal(hintTitle(en, HintTechnique.wWing), 'W-Wing');
    assert.equal(hintTitle(en, HintTechnique.nakedPairs), 'Naked Pair');
  });

  test('setHintMessage pipeline: substitution + all-occurrence coloring + unit-word localization', () => {
    const spans = resolveMessage(en, step('hint_hidden_single_step2', [['correctNumber', '6', 'cause']]));
    assert.equal(joined(spans), 'Only 6 is not ruled out. The blue cell must be 6.');
    assert.deepEqual(
      spans.filter((s) => s.role === 'cause').map((s) => s.text),
      ['6', 'blue cell', '6'],
    );

    const lr = resolveMessage(
      en,
      step('hint_last_remaining_step1', [
        ['unitName', 'block', 'cause'],
        ['correctNumber', '1', 'digit'],
      ]),
    );
    assert.equal(joined(lr), 'In this block, every empty cell except one is blocked by a 1. Only the green cell can still take 1.');
    assert.ok(lr.some((s) => s.text === 'block' && s.role === 'cause'));
    assert.ok(lr.some((s) => s.text === 'green cell' && s.role === 'target'));

    const np = resolveMessage(
      en,
      step('hint_naked_pairs_step1', [
        ['candidate1', '3', 'cause'],
        ['candidate2', '5', 'cause'],
        ['unitName', 'block', 'cause'],
      ]),
    );
    assert.ok(np.some((s) => s.text === '3 and 5' && s.role === 'cause'));
  });
});

describe('resolveMessage', () => {
  test('substitutes slots, localizes unit words and colours phrases (X-Wing step 1)', () => {
    const spans = resolveMessage(
      en,
      step('hint_x_wing_step1', [
        ['digit', '5'],
        ['baseUnit', 'row', 'plain'],
        ['coverUnit', 'column', 'plain'],
      ]),
    );
    assert.equal(
      joined(spans),
      'These four blue cells form an X-Wing pattern for digit 5. Since this digit must go in one of these cells in each row, it must appear in the same column.',
    );
    assert.deepEqual(coloured(spans), [
      ['blue cells', 'cause'],
      ['row', 'cause'],
      ['column', 'cause'],
    ]);
  });

  test('later phrases win on overlap and every occurrence is painted (W-Wing step 1)', () => {
    const spans = resolveMessage(
      en,
      step('hint_w_wing_step1', [
        ['linkingCandidate', '4'],
        ['eliminationCandidate', '7'],
        ['unit', 'row', 'plain'],
      ]),
    );
    const text = joined(spans);
    assert.ok(!text.includes('{'), text);
    // '4' is painted green (target) everywhere, after the blue '4 and 7'.
    for (const s of spans) if (s.text === '4') assert.equal(s.role, 'target');
  });

  test('a composite phrase missing from the text falls back to its slot values', () => {
    const strings = { ...en, hintTplXyWingStep1: 'X [[x]] und [[y]] Y' };
    const spans = resolveMessage(
      strings,
      step('hint_xy_wing_step1', [
        ['x', '3'],
        ['y', '8'],
        ['z', '6'],
      ]),
    );
    assert.deepEqual(coloured(spans), [
      ['3', 'cause'],
      ['8', 'cause'],
    ]);
  });

  test('an unknown template id renders as the raw id', () => {
    assert.deepEqual(resolveMessage(en, step('hint_nope', [])), [{ text: 'hint_nope', role: 'plain' }]);
  });

  test('unit words and RTL sums', () => {
    assert.equal(localizeUnitWord(en, 'rows'), en.hintUnitRows);
    assert.equal(localizeUnitWord(en, 'diagonal'), 'diagonal');
    assert.equal(isolateSums('a 13 − 6 = 7 b'), 'a ⁦13 − 6 = 7⁩ b');
  });
});
