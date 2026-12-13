// Chain finders (X-Chain, XY-Chain, AIC, Forcing Chain) on real board
// states. Port of the chain fixtures in the Flutter app's
// test/game/hints/hint_upgrade_test.dart (the `_fixtures` list, the
// `_parse` / `_format` / `_expectSound` helpers and the 'technique
// fixtures (real board states)' group).
//
// The Dart test drives the FULL search through the provider
// (searchHint with SudokuGameProvider.smartHintFinders, no presented keys,
// no notes). Here each fixture calls its technique's finder directly on a
// HintContext built the same way the search's first pass builds it (grid
// string as the puzzle, so every placed digit is a given; the fixture's
// memory via WorkingCandidates({memory}); presentedKeys empty). That is
// the same context the search hands the finder, so the direct call gives
// the recorded hint whenever no earlier finder fires — which the Dart
// test's expectations imply. For the chain finders that come earlier in
// the search order (X-Chain → XY-Chain → AIC → Forcing Chain), this file
// also checks they find nothing, so the chain part of the search order is
// covered too; the non-chain finders before them are not ported in this
// file and are not checked here.
//
// Fixtures keep their index in the Dart `_fixtures` list, so test names
// match the Dart ones (`#9 xyChain — hint_xy_chain_step1`, …). Every chain
// fixture's recorded hint comes out of the direct call; none needed the
// full search.
//
// Not ported from `_expectSound`: the HintStrings.debugTemplateIds check
// (a Flutter l10n table with no web counterpart yet). The overlay check
// uses context.overlay — exactly what the search attaches to the hint it
// returns (hint.withOverlay(context.overlay)).
//
// Run: node --test _tools/tests/sudoku-hints-chains.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../../play/sudoku/js/engine/board.js';
import { Game } from '../../play/sudoku/js/engine/game.js';
import { HintContext, WorkingCandidates } from '../../play/sudoku/js/engine/hints/engine.js';
import { HintTechnique } from '../../play/sudoku/js/engine/hints/model.js';
import { findXChain, findXYChain, findAic, findForcingChain } from '../../play/sudoku/js/engine/hints/chains.js';

/** The chain finders in the app's search order, and which one each technique's fixture calls. */
const CHAIN_ORDER = [findXChain, findXYChain, findAic, findForcingChain];
const FINDER_OF = new Map([
  [HintTechnique.xChain, findXChain],
  [HintTechnique.xyChain, findXYChain],
  [HintTechnique.aic, findAic],
  [HintTechnique.forcingChain, findForcingChain],
]);

/** Dart _Fixture: index in the Dart list, technique, middle-step template id, grid, solution, memory, elims, fills. */
const fixture = (index, technique, variant, grid, solution, memory, elims, fills) => ({
  index,
  technique,
  variant,
  grid, // placed digits, '.' = empty
  solution,
  memory, // 'rc:digits' entries
  elims,
  fills, // 'rc=d' entries
});

// The chain-technique entries of the Dart `_fixtures` list (indices 9–20, 22, 23).
const fixtures = [
  fixture(9, HintTechnique.xyChain, 'hint_xy_chain_step1', '...472651125.9.4786...5.93281..3.725..2.1.396.9..2.1844...8..69.6..4..172...67.43', '938472651125396478647158932814639725752814396396725184473581269569243817281967543', '13:79 15:9 21:8 22:8 23:7 41:7 52:7 82:8 83:5', '02:3', ''), // diabolical#0 XYChain_r0c1d3-r0c1d8-r8c1d8-r8c1d5-r4c1d5-r4c1d4-r3c2d4-r3c
  fixture(10, HintTechnique.aic, 'hint_aic_mixed_step1', '5.7....8.8963.4..13.27.....68....1..173..52.892.817..643.5...6.75......426.47..1.', '547961382896324751312758649684293175173645298925817436431582967759136824268479513', '37:3 38:3 64:2 76:7 77:7', '17:2', ''), // diabolical#3 AIC_r0c8d2-r6c8d2-r6c8d7-r6c6d7-r1c6d7-r1c7d7
  fixture(11, HintTechnique.forcingChain, 'hint_forcing_try_dead_cell', '.6..1.3....4..9...1..7..5........41...35..7..4......8.942.......7...6...6.5..8..4', '267815349584329671139764528756982413823541796491637285942153867378496152615278934', '38:269 44:2 45:2 58:269 66:1 68:135 73:1 76:8 77:29 78:358 83:1 87:29', '22:8', '22=9'), // diabolical#18 FC_r2c2_r2c2_9
  fixture(12, HintTechnique.aic, 'hint_aic_step1', '.6..1.3....4..9...1.97..5........41...35..7..4......8.942...8...7...6...6.5..8..4', '267815349584329671139764528756982413823541796491637285942153867378496152615278934', '07:7 08:7 10:7 14:6 16:8 17:6 18:6 30:8 34:6 38:269 44:2 45:2 54:6 58:269 68:135 73:1 76:8 77:29 78:358 83:1 87:29', '86:1', ''), // diabolical#18 AIC_r1c6d1-r1c8d1-r1c8d7-r1c7d7-r8c7d7-r8c7d3-r8c1d3-r8c1d1
  fixture(13, HintTechnique.aic, 'hint_aic_cell_step1', '5..9..7..39...7....6..4....6..2....5....1.9...2.......8765..134...17856..51463...', '542931786398627451167845293619284375785316942423759618876592134234178569951463827', '04:8 07:1 08:12 27:12 28:1 31:4 55:6', '08:8', ''), // diabolical#24 AIC_r0c8d3-r0c4d3-r2c3d3-r2c3d8-r1c3d8-r1c3d6-r0c5d6-r0c8d6
  fixture(14, HintTechnique.aic, 'hint_aic_mixed_step1', '.287...9431...4.57.4.....6.....984.14.1.659.88924..635254...71....54..8..8....549', '528736194316924857947851362765398421431265978892417635254689713179543286683172549', '04:8 06:8 12:8 13:28 22:8 23:239 54:3 55:3 63:3 72:6 75:29 83:23 85:136', '05:1 75:6', ''), // diabolical#45 AIC_r0c5d6-r0c0d6-r1c2d6-r1c2d9-r2c0d9-r7c0d9-r7c0d1-r7c5d1
  fixture(15, HintTechnique.xChain, 'hint_x_chain_step1', '.287...9431...4.57.4.....6.....984.14.1.659.88924..635254...71....54..8..8....549', '528736194316924857947851362765398421431265978892417635254689713179543286683172549', '04:8 05:1 06:8 12:8 13:28 22:8 23:239 54:3 55:3 63:3 72:6 75:269 83:23 85:136', '32:6', ''), // diabolical#45 XChain_r1c2d6-r1c3d6-r0c5d6-r6c5d6-r6c8d6-r7c8d6-r7c1d6-r3c1
  fixture(16, HintTechnique.forcingChain, 'hint_forcing_try_remove', '.7.19...3.9...3...5.3.4...2.2..1.6.9431926.........2.1........6.....152..4..79318', '674192853892653174513847962728315649431926785965784231157238496389461527246579318', '07:4 17:4 37:578 53:5 57:578 60:79 62:9 66:13 67:134 78:3', '27:8', ''), // diabolical#57 FC_r6c7_r2c7_679
  fixture(17, HintTechnique.forcingChain, 'hint_forcing_try_fill', '.54...6...8.4..7...6.5.......57..86...6..4.7.....1.39.......1.6.9...3...6.2...9.7', '754328619289461753361597428915732864836954271427816395573249186198673542642185937', '00:9 07:3 08:1 10:9 17:3 18:1 20:9 27:3 28:14 30:2 40:2 50:28 65:5 74:5 78:4', '38:12', '38=4'), // diabolical#60 FC_r5c0_r3c8_4
  fixture(18, HintTechnique.forcingChain, 'hint_forcing_try_dead_cell', '.....78...86...4.....81.2..4937856.....321948812.9.357.5.1..7.4..1.485633..57.1..', '249657831186239475537814296493785612675321948812496357958163724721948563364572189', '00:4 02:4 03:29 10:258 20:4 28:9 60:28 70:8 85:9', '00:159', '00=2'), // diabolical#102 FC_r0c2_r0c0_2
  fixture(19, HintTechnique.forcingChain, 'hint_forcing_try_dead_place', '6.....1.3....21.....8.6..7..84.527.6.56..4......6.8345.6.28....8..5..9.25..1.....', '642879153735421698918365274384952716156734829297618345469287531871543962523196487', '04:4 10:3 20:3 26:6 40:2 60:13 74:6', '30:19', '30=3'), // diabolical#297 FC_r3c3_r3c0_3
  fixture(20, HintTechnique.forcingChain, 'hint_forcing_try_dead_place', '.1.37.2..4.51.93...3....1...5..9....39.....75....3.9121.3.567....79.35..5.97.86..', '918374256425169387736582194851297463392641875674835912183456729267913548549728631', '14:18 20:8 22:8 23:2 27:8 28:8 30:6 32:6 33:6 37:48 38:48 43:2 44:1 51:4 61:2 74:2', '02:6', '02=8'), // diabolical#435 FC_r0c2_r0c2_8
  fixture(22, HintTechnique.forcingChain, 'hint_forcing_try_dead_place', '5.3.1.8..19.8...3.28..3..1.429583761731...5848651......5.2.1..8..8...1...123.8...', '543912876197864235286735419429583761731629584865147923654271398378496152912358647', '05:47 54:29 55:29 58:9 62:6 78:57 88:5', '22:4', ''), // clues17#12 FC_r2c2_r2c2_67
  fixture(23, HintTechnique.forcingChain, 'hint_forcing_try_dead_cell', '5..632.41162...7.3...1.7.2..31....6.....613....6.73.1..1.8.62.424831..7.6..7241.8', '587632941162549783394187526931258467875461392426973815713896254248315679659724138', '14:59 20:689 22:69 24:4 26:3 28:3 30:8 36:8 41:8 42:9 47:57 50:9 51:8 67:7 75:6', '15:5', ''), // clues17#90 FC_r1c5_r1c5_89
];

const rc = (i) => `${(i / 9) | 0}${i % 9}`;

/** Dart _parse: 'rc:digits' entries → Map cell → Set of digits. */
const parse = (s) =>
  new Map(
    s
      .split(' ')
      .filter((p) => p.length !== 0)
      .map((part) => [Number(part[0]) * 9 + Number(part[1]), new Set(part.slice(3).split('').map(Number))]),
  );

/** Dart _format: Map cell → Set of digits → sorted 'rc:digits' entries. */
const format = (m) =>
  [...m]
    .map(([cell, digits]) => `${rc(cell)}:${[...digits].sort((a, b) => a - b).join('')}`)
    .sort()
    .join(' ');

/** Dart _game. */
const newGame = (grid, solution) =>
  new Game(Board.fromStrings(grid, solution), { difficulty: 'Expert', allowedMistakes: 3 });

/** The context the search's first pass builds: memory only, no learned facts, no notes, no presented keys. */
const contextFor = (game, memory) =>
  new HintContext({ game, candidates: new WorkingCandidates({ memory: parse(memory) }), presentedKeys: new Set() });

/** Dart _expectSound (overlay = context.overlay, see the header; no template-id table check). */
function expectSound(hint, game, overlay) {
  for (const f of hint.apply.fills) {
    assert.equal(f.digit, game.board.solutionAt(f.cell), `fill ${rc(f.cell)}`);
  }
  for (const [cell, digits] of hint.apply.eliminations) {
    assert.equal(digits.has(game.board.solutionAt(cell)), false, `removes the solution at ${rc(cell)}`);
  }
  for (const [cell, digits] of overlay) {
    assert.equal(digits.has(game.board.solutionAt(cell)), true, `overlay keeps the solution at ${rc(cell)}`);
  }
  // Forcing chains show one step per try (owner pick 3B): 3 or more.
  if (hint.technique === HintTechnique.forcingChain) {
    assert.ok(hint.steps.length >= 3, `${hint.steps.length} steps`);
    assert.ok(hint.steps.some((s) => s.ghosts.length !== 0), 'a step with ghosts');
  } else {
    assert.equal(hint.steps.length, 3);
  }
}

describe('technique fixtures (real board states)', () => {
  for (const f of fixtures) {
    test(`#${f.index} ${f.technique.name} — ${f.variant}`, () => {
      const game = newGame(f.grid, f.solution);
      const finder = FINDER_OF.get(f.technique);
      // The chain finders the search runs before this one find nothing here.
      for (const earlier of CHAIN_ORDER.slice(0, CHAIN_ORDER.indexOf(finder))) {
        assert.equal(earlier(contextFor(game, f.memory)), null, `${earlier.name} fires first`);
      }
      const context = contextFor(game, f.memory);
      const hint = finder(context);
      assert.ok(hint, 'a hint');
      assert.equal(hint.technique, f.technique);
      assert.equal(hint.steps[1].templateId, f.variant);
      assert.equal(format(hint.apply.eliminations), f.elims);
      assert.equal(hint.apply.fills.map((x) => `${rc(x.cell)}=${x.digit}`).join(' '), f.fills);
      expectSound(hint, game, context.overlay);
    });
  }
});
