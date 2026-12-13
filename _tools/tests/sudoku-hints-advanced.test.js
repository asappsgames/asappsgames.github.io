// Port of the Flutter app's test/game/hints/hint_upgrade_test.dart,
// group 'technique fixtures (real board states)' — the fixtures of the
// advanced finders only (Empty Rectangle, Jellyfish, Finned X-Wing,
// Finned Swordfish, Unique Rectangle, BUG+1), with their original
// indices, test names and expectations. The app has no finder-level test
// for these.
//
// The fixtures are REAL board states from the shipped banks with the
// engine's memory at that moment. The Dart test drives the full search
// through the provider (searchHint over SudokuGameProvider.smartHintFinders);
// here the technique's finder is called directly on the same state (same
// board, same memory, no presented keys, no notes) — the search's answer is
// that finder's first finding, since every earlier finder finds nothing.
//
// Not ported: the HintStrings.debugTemplateIds check in _expectSound
// (Flutter l10n). The overlay check runs on context.overlay, the overlay
// the search would attach.
// Run: node --test _tools/tests/sudoku-hints-advanced.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Board, rowOf, colOf } from '../../play/sudoku/js/engine/board.js';
import { Game } from '../../play/sudoku/js/engine/game.js';
import { HintContext, WorkingCandidates } from '../../play/sudoku/js/engine/hints/engine.js';
import { HintTechnique } from '../../play/sudoku/js/engine/hints/model.js';
import {
  findEmptyRectangle,
  findJellyfish,
  findFinnedXWing,
  findFinnedSwordfish,
  findUniqueRectangle,
  findBugPlusOne,
} from '../../play/sudoku/js/engine/hints/advanced.js';

const FINDER = new Map([
  [HintTechnique.emptyRectangle, findEmptyRectangle],
  [HintTechnique.jellyfish, findJellyfish],
  [HintTechnique.finnedXWing, findFinnedXWing],
  [HintTechnique.finnedSwordfish, findFinnedSwordfish],
  [HintTechnique.uniqueRectangle, findUniqueRectangle],
  [HintTechnique.bugPlusOne, findBugPlusOne],
]);

/** [index in the Dart _fixtures list, technique, variant, grid, solution, memory, elims, fills]. */
const fixtures = [
  [2, HintTechnique.finnedSwordfish, 'hint_finned_fish_step1', '....9...3.7834..9239.2.....9...3.5....38.2..9.8.9..3..8314279654695132..257689431', '624198753178345692395276814916734528543862179782951346831427965469513287257689431', '07:8 24:5 27:8 28:8 55:5', '07:1', ''], // master#528 F3_d1_r125_057_fr1c6r2c6
  [3, HintTechnique.uniqueRectangle, 'hint_unique_rectangle_type4_step1', '....9...3.7834..9239.2.....9...3.5....38.2..9.8.9..3..8314279654695132..257689431', '624198753178345692395276814916734528543862179782951346831427965469513287257689431', '07:18 24:5 27:78 28:78 55:5', '37:7 38:7', ''], // master#528 UR_r3c7r3c8r7c7r7c8_78_4_8
  [4, HintTechnique.finnedXWing, 'hint_finned_fish_step1', '.6.38....5816..372..3...6..3.7...8494.8.......1.8...3.13.....5...9.72..3......9..', '264387591581649372793215684327156849458793216916824735132968457849572163675431928', '05:49 20:2 21:2 23:49 24:49 25:49 43:1 44:16 45:16 54:6 55:6 58:6 64:4 65:4 77:1 84:4 85:4 88:7', '43:5', ''], // master#537 F2_d5_r37_13_fr3c4r3c5
  [5, HintTechnique.bugPlusOne, 'hint_bug_step1', '..9.1.76576..9.318.18.67942.9..71..48.12.3697.7.9....1987.2.1536341852791..739486', '429318765765492318318567942296871534841253697573946821987624153634185279152739486', '00:2 03:4 05:4 23:6 30:3 32:25 33:45 50:3 52:25 55:4 65:29', '', '50=5'], // master#573 BUG_r5c0_5
  [6, HintTechnique.uniqueRectangle, 'hint_unique_rectangle_type2_step1', '94....3....3.29.8.8.6.31..921739..585....7..33..5.2..7.392.8..468....93.4..9.38..', '941685372753429186826731549217396458564817293398542617139258764682174935475963821', '02:5 04:6 08:5 16:6 41:8 43:4 44:6 47:6 51:8 54:6 57:6 64:7 66:6 73:4 81:5 84:7', '43:1 64:1 74:1 84:1', ''], // master#612 UR_r4c2r4c4r5c2r5c4_48_2_1
  [7, HintTechnique.uniqueRectangle, 'hint_unique_rectangle_type1_step1', '471..85...8....197.2.7.1....54......2..4.79.6.6.2.....6.....7......3......5.79.8.', '471398562386524197529761834754916328213487956968253471632845719897132645145679283', '04:2 14:56 15:356 24:49 33:138 62:39 64:158 67:2 68:2 70:19 72:9 76:2 77:2 78:2', '65:24', '65=5'], // master#642 UR_r1c4r1c5r6c4r6c5_24_1
  [8, HintTechnique.emptyRectangle, 'hint_empty_rectangle_step1', '394652718651487..32879....6.461.8..7.732..681128.76..9.62..9..5.19.2..64.3586...2', '394652718651487293287913456946138527573294681128576349862749135719325864435861972', '26:2 27:2 60:7 63:5 64:37 66:3 70:59 76:5 80:9 85:5', '37:3', ''], // master#648 ER_d3_b4_r6c3_r6c7_r3c7
  [21, HintTechnique.jellyfish, 'hint_jellyfish_step1', '7.1...83..3..8...9...73...221...39...9.5..3..3758...14163.5...8587....93...3.85.1', '741629835632185749859734162218473956496512387375896214163957428587241693924368571', '04:56 10:5 12:5 13:6 15:6 16:6 17:6 20:456 22:456 25:9 32:5 33:9 34:69 37:67 44:6 47:7 54:6 73:6 75:6 84:249 87:24', '05:6 45:6 47:6', ''], // diabolical#753 J_d6_r2578_4567
].map(([index, technique, variant, grid, solution, memory, elims, fills]) => ({
  index,
  technique,
  variant,
  grid,
  solution,
  memory,
  elims,
  fills,
}));

/** Dart _parse: 'rc:digits' entries → Map cell → Set of digits. */
const parse = (s) =>
  new Map(
    s
      .split(' ')
      .filter((p) => p.length > 0)
      .map((part) => [Number(part[0]) * 9 + Number(part[1]), new Set(part.substring(3).split('').map(Number))]),
  );

/** Dart _format: Map cell → Set of digits → sorted 'rc:digits' entries. */
const format = (m) =>
  [...m]
    .map(([cell, digits]) => `${rowOf(cell)}${colOf(cell)}:${[...digits].sort((a, b) => a - b).join('')}`)
    .sort()
    .join(' ');

/** Dart _game: the grid's placed digits are the puzzle's givens. */
const newGame = (grid, solution) => new Game(Board.fromStrings(grid, solution), { difficulty: 'Expert', allowedMistakes: 3 });

/** Dart _expectSound (minus the l10n template-id check); overlay = the one the search attaches. */
function expectSound(hint, game, overlay) {
  for (const f of hint.apply.fills) {
    assert.equal(f.digit, game.board.solutionAt(f.cell), `fill ${f.cell}`);
  }
  for (const [cell, digits] of hint.apply.eliminations) {
    assert.equal(digits.has(game.board.solutionAt(cell)), false, `removes the solution at ${cell}`);
  }
  for (const [cell, digits] of overlay) {
    assert.equal(digits.has(game.board.solutionAt(cell)), true, `overlay keeps the solution at ${cell}`);
  }
  // Forcing chains show one step per try; none of these techniques is one.
  assert.equal(hint.steps.length, 3);
}

describe('technique fixtures (real board states)', () => {
  for (const f of fixtures) {
    test(`#${f.index} ${f.technique.name} — ${f.variant}`, () => {
      const game = newGame(f.grid, f.solution);
      const context = new HintContext({
        game,
        candidates: new WorkingCandidates({ memory: parse(f.memory) }),
        presentedKeys: new Set(),
      });
      const hint = FINDER.get(f.technique)(context);
      assert.ok(hint, 'the finder finds the fixture hint');
      assert.equal(hint.technique, f.technique);
      assert.equal(hint.steps[1].templateId, f.variant);
      assert.equal(format(hint.apply.eliminations), f.elims);
      assert.equal(hint.apply.fills.map((x) => `${rowOf(x.cell)}${colOf(x.cell)}=${x.digit}`).join(' '), f.fills);
      expectSound(hint, game, context.overlay);
    });
  }
});
