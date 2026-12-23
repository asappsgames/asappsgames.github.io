// Tests for the web FreeCell engine: play/solitaire/js/engine/freecell.js
// (port of the app's lib/game/models/freecell_game_state.dart),
// freecell-scene.js (the scene's game logic), freecell-stats.js
// (freecell_statistics.dart) and freecell-move-failure.js.
// The full proof is the Dart-vs-JS differential in
// _design/parity-solitaire (README-freecell.txt); these pin the main rules,
// the app's quirks, and three traces recorded from the app's real model
// (bin/freecell_fixtures.dart).
// Run: node --test _tools/tests/solitaire-*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PlayingCard, PileType } from '../../play/solitaire/js/engine/common.js';
import {
  FreeCellGameState, FreeCellGameMode, FREECELL_SAVE_KEYS, CARD_CHARS, parseFreeCellLayout, layoutOf,
} from '../../play/solitaire/js/engine/freecell.js';
import * as scene from '../../play/solitaire/js/engine/freecell-scene.js';
import { FreeCellStatistics, FREECELL_STATS_KEYS } from '../../play/solitaire/js/engine/freecell-stats.js';
import { MoveFailureType, MoveFailureInfo } from '../../play/solitaire/js/engine/freecell-move-failure.js';

const NOW = new Date(2026, 11, 17, 12, 0, 0);

// Recorded from the app's model (bin/freecell_fixtures.dart over the
// solver-blessed cases of bin/freecell_prep.dart).
const TRACES = [{"name":"normal random play","mode":"normal","seed":7000000,"t":["ClvxUGH","MeDwLEJ","iXydNBY","mKhocPS","ntqWga","fQOFuT","VpRrkz","IZsbjA"],"start":"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M0 000 Ht4>f0:a:a:0:hintMoveToFoundation","line":[[0,4,2,2,1,26],[0,7,2,0,1,0],[0,2,0,6,1,24],[0,2,2,0,1,1],[0,2,2,1,1,13],[0,7,1,-1,1,35],[0,7,2,2,1,27],[0,3,0,4,1,18],[0,3,0,2,1,15],[0,3,2,2,1,28],[0,4,0,0,2,18],[0,7,0,5,1,44],[0,7,1,-1,1,25],[0,5,0,7,3,44],[0,5,1,-1,1,5],[0,5,2,1,1,14],[0,2,2,1,1,15],[0,2,2,2,1,29],[0,5,2,1,1,16],[0,5,1,-1,1,31],[1,-1,0,5,1,25],[0,2,0,5,1,50],[1,-1,0,2,1,35],[0,2,0,5,2,35],[0,2,0,1,1,34],[0,6,0,2,2,24],[0,1,0,6,2,34],[0,6,0,2,3,34],[0,6,0,0,1,43],[0,6,2,1,1,17],[0,4,1,-1,1,22],[0,4,0,1,1,42],[0,4,1,-1,1,45],[0,4,2,3,1,39],[0,3,2,3,1,40],[0,6,2,3,1,41],[0,1,2,3,1,42],[0,0,2,3,1,43],[0,0,2,1,1,18],[0,7,2,3,1,44],[1,-1,2,3,1,45],[0,7,2,1,1,19],[0,7,2,3,1,46],[0,0,0,2,2,32],[0,0,0,3,1,6],[0,0,2,1,1,20],[0,6,2,1,1,21],[1,-1,2,1,1,22],[0,0,0,4,1,49],[0,0,2,3,1,47],[0,0,0,6,1,37],[0,0,2,0,1,2],[0,1,0,0,1,4],[0,1,1,-1,1,11],[0,1,2,3,1,48],[0,1,2,0,1,3],[0,0,2,0,1,4],[0,1,2,2,1,30],[1,-1,2,0,1,5],[1,-1,2,2,1,31],[0,2,2,2,1,32],[0,3,2,0,1,6],[0,2,2,0,1,7],[0,3,2,2,1,33],[0,7,2,0,1,8],[0,2,2,2,1,34],[0,5,2,2,1,35],[0,2,2,0,1,9],[0,3,2,0,1,10],[0,4,2,3,1,49],[0,5,2,1,1,23],[0,2,2,2,1,36],[0,5,2,3,1,50],[0,6,2,2,1,37],[1,-1,2,0,1,11],[0,1,2,0,1,12],[0,2,2,1,1,24],[0,3,2,2,1,38],[0,5,2,1,1,25],[0,2,2,3,1,51]],"steps":[["t",10,0,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M0 000 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",11,6,3,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocP/ntqWga/fQOFuT/VpRrkz/IZsbjA ...S .,.,.,. S0 M1 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["t",14,3,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocP/ntqWga/fQOFuT/VpRrkz/IZsbjA ...S .,.,.,. S0 M1 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M2 010 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",10,6,3,"ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA ...Y .,.,.,. S0 M3 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M4 010 Ht4>f0:a:a:0:hintMoveToFoundation"],["h","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA .... 1,.,.,. S10 M5 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["r","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA .... 1,.,.,. S10 M5 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M6 010 Ht4>f0:a:a:0:hintMoveToFoundation"],["h","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA .... 1,.,.,. S10 M7 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M8 010 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",10,6,3,"ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA ...Y .,.,.,. S0 M9 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["h","ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA ...Y 1,.,.,. S10 M10 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["d",11,6,0,"ClvxUGH/MeDwLEJ/iXydNB/mKhocP/ntqWg/fQOFuT/VpRrkz/IZsbjA S..Y 1,.,.,. S10 M11 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["d",9,6,2,"ClvxUGH/MeDwLE/iXydNB/mKhocP/ntqWg/fQOFuT/VpRrkz/IZsbjA S.JY 1,.,.,. S10 M12 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["h","ClvxUGH/MeDwLE/iXydNB/mKhocP/ntqWg/fQOFuT/VpRrkz/IZsbj S.JY 1,1,.,. S20 M13 100 Ht2>f1:B:B:0:hintMoveToFoundation"],["d",14,5,1,"ClvxUGH/MeDwLE/iXydNB/mKhocP/ntqWg/fQOFuT/VpRrk/IZsbj SzJY 1,1,.,. S20 M14 100 Ht2>f1:B:B:0:hintMoveToFoundation"],["d",12,4,8,"ClvxUGHg/MeDwLE/iXydNB/mKhocP/ntqW/fQOFuT/VpRrk/IZsbj SzJY 1,1,.,. S20 M15 100 Ht2>f1:B:B:0:hintMoveToFoundation"],["d",5,0,7,"ClvxUGHg/MeDwLE/iXydNB/mKhocP/ntqW/fQOFuT/VpRrk/IZsbj SzJY 1,1,.,. S20 M15 100 Ht2>f1:B:B:0:hintMoveToFoundation"],["d",0,0,8,"ClvxUGHgS/MeDwLE/iXydNB/mKhocP/ntqW/fQOFuT/VpRrk/IZsbj .zJY 1,1,.,. S20 M16 100 Ht2>f1:B:B:0:hintMoveToFoundation"],["d",5,0,6,"ClvxUGHgS/MeDwLE/iXydNB/mKhocP/ntqW/fQOFuT/VpRrk/IZsbj .zJY 1,1,.,. S20 M16 100 Ht2>f1:B:B:0:hintMoveToFoundation"],["t",9,2,"ClvxUGHgS/MeDwLE/iXydNB/mKhocP/ntqW/fQOFuT/VpRrk/IZsbj .zJY 1,1,.,. S20 M16 100 Ht2>f1:B:B:0:hintMoveToFoundation"],["d",4,0,0,"ClvxUGHgS/MeDwLE/iXydNB/mKhocP/ntqW/fQOFuT/VpRrk/IZsbj azJY .,1,.,. S10 M17 100 Hc0>f0:a:a:0:hintMoveToFoundation"],["t",1,0,"ClvxUGHgS/MeDwLE/iXydNB/mKhocP/ntqW/fQOFuT/VpRrk/IZsbj azJY .,1,.,. S10 M17 100 Hc0>f0:a:a:0:hintMoveToFoundation"],["sl","ClvxUGHgS/MeDwLE/iXydNB/mKhocP/ntqW/fQOFuT/VpRrk/IZsbj azJY .,1,.,. S10 M17 100 Hc0>f0:a:a:0:hintMoveToFoundation"],["rs","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M0 000 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",13,5,2,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbjA ..T. .,.,.,. S0 M1 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["sl","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbjA ..T. .,.,.,. S0 M1 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",14,5,1,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrk/IZsbjA .zT. .,.,.,. S0 M2 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",1,0,0,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrk/IZsbjA z.T. .,.,.,. S0 M3 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["h","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWg/fQOFu/VpRrk/IZsbjA z.T. 1,.,.,. S10 M4 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrk/IZsbjA z.T. .,.,.,. S0 M5 110 Ht4>f0:a:a:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrk/IZsbjA .zT. .,.,.,. S0 M6 110 Ht4>f0:a:a:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbjA ..T. .,.,.,. S0 M7 110 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",15,5,1,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbj .AT. .,.,.,. S0 M8 100 Hc1>f0:A:A:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbjA ..T. .,.,.,. S0 M9 110 Ht4>f0:a:a:0:hintMoveToFoundation"],["r","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbj .AT. .,.,.,. S0 M10 100 Hc1>f0:A:A:0:hintMoveToFoundation"],["sl","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbj .AT. .,.,.,. S0 M10 100 Hc1>f0:A:A:0:hintMoveToFoundation"],["d",13,4,3,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOF/VpRrkz/IZsbj .ATu .,.,.,. S0 M11 100 Hc1>f0:A:A:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbj .AT. .,.,.,. S0 M12 110 Hc1>f0:A:A:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbjA ..T. .,.,.,. S0 M13 110 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",15,5,7,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbj ..T. .,.,.,1 S10 M14 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",10,6,14,"ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj ..T. .,.,.,1 S10 M15 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["r","ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj ..T. .,.,.,1 S10 M15 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",7,0,5,"ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj ..T. .,.,.,1 S10 M15 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",9,6,0,"ClvxUGH/MeDwLE/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj J.T. .,.,.,1 S10 M16 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj ..T. .,.,.,1 S10 M17 110 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",9,6,0,"ClvxUGH/MeDwLE/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj J.T. .,.,.,1 S10 M18 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",13,4,3,"ClvxUGH/MeDwLE/iXydNB/mKhocPS/ntqWga/fQOF/VpRrkzY/IZsbj J.Tu .,.,.,1 S10 M19 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",12,5,1,"ClvxUGH/MeDwLE/iXydNB/mKhocPS/ntqWg/fQOF/VpRrkzY/IZsbj JaTu .,.,.,1 S10 M20 100 Hc1>f0:a:a:0:hintMoveToFoundation"],["t",11,3,"ClvxUGH/MeDwLE/iXydNB/mKhocPS/ntqWg/fQOF/VpRrkzY/IZsbj JaTu .,.,.,1 S10 M20 100 Hc1>f0:a:a:0:hintMoveToFoundation"],["rs","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M0 000 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",15,5,7,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbj .... .,.,.,1 S10 M1 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",13,5,0,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbj T... .,.,.,1 S10 M2 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["t",11,0,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbj T... .,.,.,1 S10 M2 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",10,6,14,"ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj T... .,.,.,1 S10 M3 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["t",12,2,"ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj T... .,.,.,1 S10 M3 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["t",14,5,"ClvxUGH/MeDwLEJ/iXydNB/mKhocPS/ntqWga/fQOFu/VpRrkzY/IZsbj T... .,.,.,1 S10 M3 100 Ht4>f0:a:a:0:hintMoveToFoundation"],["u","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFu/VpRrkz/IZsbj T... .,.,.,1 S10 M4 110 Ht4>f0:a:a:0:hintMoveToFoundation"],["d",12,5,5,"ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWg/fQOFu/VpRrkz/IZsbj T... .,1,.,1 S20 M5 100 Ht2>t6:Y:Y:0:hintBuildTableauSequence"],["rs","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWga/fQOFuT/VpRrkz/IZsbjA .... .,.,.,. S0 M0 000 Ht4>f0:a:a:0:hintMoveToFoundation"],["h","ClvxUGH/MeDwLEJ/iXydNBY/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA .... 1,.,.,. S10 M1 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["d",9,6,0,"ClvxUGH/MeDwLE/iXydNBY/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA J... 1,.,.,. S10 M2 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["r","ClvxUGH/MeDwLE/iXydNBY/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA J... 1,.,.,. S10 M2 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["d",9,5,1,"ClvxUGH/MeDwL/iXydNBY/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA JE.. 1,.,.,. S10 M3 100 Ht7>f1:A:A:0:hintMoveToFoundation"],["t",14,2,"ClvxUGH/MeDwL/iXydNBY/mKhocPS/ntqWg/fQOFuT/VpRrkz/IZsbjA JE.. 1,.,.,. S10 M3 100 Ht7>f1:A:A:0:hintMoveToFoundation"]]},{"name":"daily endgame, cascade, undo/redo over the win","mode":"dailyChallenge","seed":7001013,"dailyChallengeSeed":20261217,"t":["gOYGIRc","XEzvbsM","iWwTAKr","PqtfjJQ","luHNkF","expCLU","mydoDa","SZBVhn"],"start":"gOYGIRc/XEzvbsM/iWwTAKr/PqtfjJQ/luHNkF/expCLU/mydoDa/SZBVhn .... .,.,.,. S0 M0 000 Ht6>f0:a:a:0:hintMoveToFoundation","line":[[0,6,2,2,1,26],[0,7,2,3,1,39],[0,6,0,2,1,3],[0,6,2,3,1,40],[0,0,0,2,1,28],[0,2,0,4,3,28],[0,2,1,-1,1,10],[0,2,2,0,1,0],[0,2,0,7,1,19],[0,7,0,2,3,19],[0,7,2,0,1,1],[0,6,0,0,1,29],[1,-1,0,6,1,10],[0,6,0,7,2,10],[0,2,0,7,4,19],[0,1,1,-1,1,12],[0,1,0,7,1,44],[0,1,2,2,1,27],[0,4,2,2,1,28],[0,0,2,2,1,29],[0,0,0,7,1,17],[0,1,0,2,1,47],[0,5,0,2,1,20],[0,5,0,1,1,11],[0,5,2,0,1,2],[0,5,2,3,1,41],[0,4,2,0,1,3],[0,5,0,1,1,49],[0,5,2,2,1,30],[0,1,0,5,3,49],[0,1,2,0,1,4],[0,4,1,-1,1,43],[0,4,2,0,1,5],[0,4,1,-1,1,36],[0,4,2,1,1,13],[0,0,1,-1,1,8],[0,0,2,0,1,6],[0,0,0,6,1,24],[0,0,2,1,1,14],[0,4,2,0,1,7],[1,-1,2,0,1,8],[0,3,1,-1,1,16],[0,3,2,0,1,9],[0,3,0,1,1,35],[0,3,2,2,1,31],[0,0,2,2,1,32],[0,3,0,0,1,45],[0,3,2,3,1,42],[0,3,2,1,1,15],[1,-1,2,1,1,16],[1,-1,2,3,1,43],[0,7,2,1,1,17],[0,7,2,3,1,44],[0,7,0,1,3,19],[0,0,2,3,1,45],[0,7,0,0,4,48],[0,7,2,1,1,18],[0,1,2,1,1,19],[0,2,2,1,1,20],[0,4,2,3,1,46],[0,1,2,2,1,33],[0,2,2,3,1,47],[0,1,2,1,1,21],[0,0,2,3,1,48],[0,2,2,1,1,22],[0,2,2,2,1,34],[0,5,2,3,1,49],[0,1,2,2,1,35],[1,-1,2,2,1,36],[0,0,2,0,1,10],[0,1,2,1,1,23],[0,4,2,2,1,37],[0,5,2,0,1,11],[0,6,2,1,1,24],[0,0,2,3,1,50],[0,5,2,3,1,51],[0,6,2,2,1,38],[1,-1,2,0,1,12],[0,0,2,1,1,25]],"steps":[["l*",65,"ZyK/Xj/i//l/zLx/mY/ M.k. 10,10,8,10 S380 M65 100 Ht2>f2:i:i:0:hintMoveToFoundation"],["l",65,"ZyK/Xj///l/zLx/mY/ M.k. 10,10,9,10 S390 M66 100 Ht1>f2:j:j:0:hintMoveToFoundation"],["l",66,"ZyK/Xj///l/zL/mY/ M.k. 10,10,9,11 S400 M67 100 Ht1>f2:j:j:0:hintMoveToFoundation"],["l",67,"ZyK/X///l/zL/mY/ M.k. 10,10,10,11 S410 M68 100 Hc2>f2:k:k:0:hintMoveToFoundation"],["l",68,"ZyK/X///l/zL/mY/ M... 10,10,11,11 S420 M69 100 Ht0>f0:K:K:0:hintMoveToFoundation"],["l",69,"Zy/X///l/zL/mY/ M... 11,10,11,11 S430 M70 100 Ht1>f1:X:X:0:hintMoveToFoundation"],["l",70,"Zy////l/zL/mY/ M... 11,11,11,11 S440 M71 100 Ht0>f3:y:y:0:hintMoveToFoundation"],["l",71,"Zy/////zL/mY/ M... 11,11,12,11 S450 M72 100 Ht0>f3:y:y:0:hintMoveToFoundation"],["l",72,"Zy/////z/mY/ M... 12,11,12,11 S460 M73 100 Ht0>f3:y:y:0:hintMoveToFoundation"],["sl","Zy/////z/mY/ M... 12,11,12,11 S460 M73 100 Ht0>f3:y:y:0:hintMoveToFoundation"],["ac","Zy/////z/mY/ .... 13,11,12,11 S520 M74 100 Ht0>f3:y:y:0:hintMoveToFoundation"],["ac","Z/////z/mY/ .... 13,11,12,12 S530 M75 100 Ht6>f1:Y:Y:0:hintMoveToFoundation"],["ac","Z//////mY/ .... 13,11,12,13 S590 M76 100 Ht6>f1:Y:Y:0:hintMoveToFoundation"],["ac","Z//////m/ .... 13,12,12,13 S600 M77 100 Ht0>f1:Z:Z:0:hintMoveToFoundation"],["ac","//////m/ .... 13,13,12,13 S660 M78 100 Ht6>f2:m:m:0:hintMoveToFoundation"],["ac","/////// .... 13,13,13,13 S1720 M79 101 H-"],["u","//////m/ .... 13,13,12,13 S660 M80 110 Ht6>f2:m:m:0:hintMoveToFoundation"],["u","Z//////m/ .... 13,12,12,13 S600 M81 110 Ht0>f1:Z:Z:0:hintMoveToFoundation"],["r","//////m/ .... 13,13,12,13 S660 M82 110 Ht6>f2:m:m:0:hintMoveToFoundation"],["r","/////// .... 13,13,13,13 S1720 M83 101 H-"],["u","//////m/ .... 13,13,12,13 S660 M84 110 Ht6>f2:m:m:0:hintMoveToFoundation"],["r","/////// .... 13,13,13,13 S1720 M85 101 H-"],["t",4,12,"/////// M... 12,13,13,13 S1660 M86 101 Hc0>f0:M:M:0:hintMoveToFoundation"]]},{"name":"instant skip, restart, foundation-ace taps","mode":"normal","seed":7002026,"t":["EceYNbz","IalUwMP","uKGpxjt","JvQfXHq","iRVgsh","oBDmdF","WZnOkA","rLTyCS"],"start":"EceYNbz/IalUwMP/uKGpxjt/JvQfXHq/iRVgsh/oBDmdF/WZnOkA/rLTyCS .... .,.,.,. S0 M0 000 Ht6>f0:A:A:0:hintMoveToFoundation","line":[[0,6,2,0,1,0],[0,5,0,2,1,5],[0,1,0,3,1,15],[0,1,1,-1,1,12],[0,0,1,-1,1,51],[0,0,0,3,1,27],[0,0,2,1,1,13],[0,6,0,0,1,36],[0,6,2,1,1,14],[0,6,2,3,1,39],[0,6,1,-1,1,25],[0,6,0,0,1,22],[1,-1,0,6,1,51],[0,0,0,6,3,22],[0,0,0,2,1,30],[0,4,1,-1,1,33],[0,0,1,-1,1,28],[0,0,0,4,1,4],[0,5,0,4,1,29],[0,5,0,0,1,38],[0,5,0,2,1,3],[0,5,2,0,1,1],[0,5,2,3,1,40],[1,-1,0,2,1,28],[1,-1,0,5,1,12],[0,1,1,-1,1,48],[0,1,1,-1,1,20],[0,1,0,5,1,37],[0,1,2,2,1,26],[0,3,2,2,1,27],[0,2,2,2,1,28],[0,3,2,1,1,15],[0,4,2,2,1,29],[1,-1,0,1,1,33],[0,3,0,4,1,42],[0,3,1,-1,1,7],[0,3,0,5,1,23],[1,-1,0,5,1,48],[0,7,1,-1,1,18],[0,7,2,0,1,2],[0,2,2,0,1,3],[0,2,2,2,1,30],[0,3,2,2,1,31],[0,3,2,1,1,16],[1,-1,0,3,1,7],[0,2,0,3,2,5],[0,7,1,-1,1,50],[0,7,0,1,1,19],[0,7,0,0,1,11],[0,7,0,3,1,43],[1,-1,0,7,1,25],[1,-1,0,7,1,50],[0,4,0,1,3,42],[0,4,2,2,1,32],[0,4,0,2,1,21],[0,4,2,1,1,17],[1,-1,2,1,1,18],[1,-1,0,4,1,20],[0,4,0,6,2,20],[0,2,0,4,2,21],[0,2,0,0,1,49],[0,2,2,3,1,41],[0,1,2,3,1,42],[0,3,2,3,1,43],[0,1,2,0,1,4],[0,3,2,0,1,5],[0,1,2,3,1,44],[0,2,2,0,1,6],[0,3,2,3,1,45],[0,1,2,1,1,19],[0,3,2,0,1,7],[0,6,2,1,1,20],[0,1,2,2,1,33],[0,6,2,2,1,34],[0,2,0,7,1,10],[0,2,2,3,1,46],[0,3,2,3,1,47],[0,4,2,1,1,21],[0,6,2,1,1,22],[0,1,2,0,1,8],[0,3,2,0,1,9],[0,4,2,2,1,35],[0,5,2,3,1,48],[0,6,2,2,1,36],[0,7,2,0,1,10],[0,0,2,3,1,49],[0,5,2,1,1,23],[0,6,2,1,1,24],[0,7,2,3,1,50],[0,0,2,0,1,11],[0,5,2,2,1,37],[0,6,2,3,1,51],[0,7,2,1,1,25],[0,0,2,2,1,38],[0,5,2,0,1,12]],"steps":[["l*",75,"mLx/I/u/Jv/jV/MlXw/zYkW/ZyK .... 8,8,9,7 S320 M75 100 Ht2>f3:u:u:0:hintMoveToFoundation"],["aci","/////// .... 13,13,13,13 S1720 M95 101 H-"],["rs","EceYNbz/IalUwMP/uKGpxjt/JvQfXHq/iRVgsh/oBDmdF/WZnOkA/rLTyCS .... .,.,.,. S0 M0 000 Ht6>f0:A:A:0:hintMoveToFoundation"],["l",0,"EceYNbz/IalUwMP/uKGpxjt/JvQfXHq/iRVgsh/oBDmdF/WZnOk/rLTyCS .... 1,.,.,. S10 M1 100 Ht7>t2:S:S:0:hintBuildTableauSequence"],["t",4,0,"EceYNbz/IalUwMP/uKGpxjt/JvQfXHq/iRVgsh/oBDmdF/WZnOk/rLTyCS A... .,.,.,. S0 M2 100 Hc0>f0:A:A:0:hintMoveToFoundation"],["t",0,0,"EceYNbz/IalUwMP/uKGpxjt/JvQfXHq/iRVgsh/oBDmdF/WZnOk/rLTyCS .... 1,.,.,. S10 M3 100 Ht7>t2:S:S:0:hintBuildTableauSequence"]]}];

// Expected "Show Me How" results (bin/freecell_lines.dart, run A).
const LINE_RESULTS = [
  { seed: 7000000, score: 1720, moves: 80 },
  { seed: 7001013, score: 1720, moves: 79 },
  { seed: 7002026, score: 1720, moves: 95 },
];

// ── helpers ───────────────────────────────────────────────────────────────

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['H', 'D', 'C', 'S'];
/** 'QH' → face-up queen of hearts. */
const C = (s) => new PlayingCard(SUITS.indexOf(s.slice(-1)), RANKS.indexOf(s.slice(0, -1)), true);
const cs = (str) => (str ? str.split(' ').map(C) : []);

/** A dealt game whose piles are then set by hand: {t: [8 strings], c: [4], f: [4]}. */
function board({ t = [], c = [], f = [] } = {}) {
  const g = new FreeCellGameState();
  g.newGame({ t: TRACES[0].t }, { seed: 1, now: NOW });
  for (const p of [...g.freeCellPiles, ...g.foundationPiles, ...g.tableauPiles]) p.clear();
  t.forEach((s, i) => g.tableauPiles[i].addCards(cs(s)));
  c.forEach((s, i) => { if (s) g.freeCellPiles[i].addCard(C(s)); });
  f.forEach((s, i) => g.foundationPiles[i].addCards(cs(s)));
  return g;
}
const suitRun = (suit, n) => Array.from({ length: n }, (_, r) => `${RANKS[r]}${suit}`).join(' ');

const cc = (c) => CARD_CHARS[c.suit * 13 + c.rank];
const ccs = (list) => list.map(cc).join('');
const b = (v) => (v ? '1' : '0');
function pileSig(g, p) {
  if (p == null) return '-';
  for (let i = 0; i < 4; i++) if (p === g.freeCellPiles[i]) return `c${i}`;
  for (let i = 0; i < 4; i++) if (p === g.foundationPiles[i]) return `f${i}`;
  for (let i = 0; i < 8; i++) if (p === g.tableauPiles[i]) return `t${i}`;
  return '?';
}
function hintSig(g, h) {
  if (h == null) return '-';
  return `${pileSig(g, h.sourcePile)}>${pileSig(g, h.destinationPile)}:${cc(h.sourceCard)}:${ccs(h.cards)}` +
    `:${h.isGenericFreeCell ? 1 : 0}:${scene.hintMessage(h).key}`;
}
/** Twin of `short` in bin/freecell_fixtures.dart. */
function short(g) {
  return g.tableauPiles.map((p) => ccs(p.cards)).join('/') + ' ' +
    g.freeCellPiles.map((p) => (p.isEmpty ? '.' : cc(p.topCard))).join('') + ' ' +
    g.foundationPiles.map((p) => (p.isEmpty ? '.' : `${p.length}`)).join(',') +
    ` S${g.score} M${g.moves} ${b(g.canUndo)}${b(g.canRedo)}${b(g.isGameWon)}` +
    ` H${hintSig(g, g.getHint())}`;
}
const allPiles = (g) => [...g.freeCellPiles, ...g.foundationPiles, ...g.tableauPiles];
const seqOf = (g, card) => g.findCardSequence(card);
const top = (p) => p.topCard;

// ── deal ──────────────────────────────────────────────────────────────────

describe('deal from a layout', () => {
  test('leaves the board as the model deal does', () => {
    const g = new FreeCellGameState();
    g.newGameFromLayout({ t: TRACES[0].t }, { seed: 7000000, now: NOW });
    assert.deepEqual(layoutOf(g).t, TRACES[0].t);
    assert.deepEqual(g.tableauPiles.map((p) => p.length), [7, 7, 7, 7, 6, 6, 6, 6]);
    assert.ok(g.tableauPiles.every((p) => p.cards.every((c) => c.isFlipped) && p.allowAnyOnEmpty));
    assert.ok(g.freeCellPiles.every((p) => p.isEmpty) && g.foundationPiles.every((p) => p.isEmpty));
    assert.equal(g.gameMode, FreeCellGameMode.normal);
    assert.equal(g.normalGameSeed, 7000000);
    assert.equal(g.dailyDealSeed, null);
    assert.equal(g.score, 0);
    assert.equal(g.moves, 0);
    assert.equal(g.isGameWon, false);
    assert.equal(g.canUndo, false);
    assert.equal(g.canRestart, true);
    assert.equal(g.saveKey, FREECELL_SAVE_KEYS.normal);
    assert.equal(short(g), TRACES[0].start, 'the app model\'s own deal of seed 7000000');
  });

  test('daily and timed fields', () => {
    const g = new FreeCellGameState();
    g.newGameFromLayout({ t: TRACES[1].t }, { mode: 'dailyChallenge', dailyChallengeSeed: 20261217, dealSeed: 7001013, now: NOW });
    assert.equal(g.gameMode, FreeCellGameMode.dailyChallenge);
    assert.equal(g.dailyChallengeSeed, 20261217);
    assert.equal(g.dailyDealSeed, 7001013);
    assert.equal(g.saveKey, FREECELL_SAVE_KEYS.dailyChallenge);
    assert.equal(scene.showMeHowSeed(g), 7001013);
    g.newGameFromLayout({ t: TRACES[1].t }, { mode: 'timed', durationSeconds: 480, now: NOW });
    assert.equal(g.gameMode, FreeCellGameMode.timed);
    assert.equal(g.timedGameDurationSeconds, 480);
    assert.equal(g.timedGameRemainingSeconds, 480);
    assert.equal(g.dailyDealSeed, null);
    // newTimedGame leaves dailyChallengeSeed alone, like the app
    assert.equal(g.dailyChallengeSeed, 20261217);
    assert.equal(scene.showMeHowSeed(g), null);
  });

  test('rejects a layout that is not a full FreeCell deal', () => {
    const t = TRACES[0].t;
    assert.throws(() => parseFreeCellLayout({ t: t.slice(0, 7) }));
    assert.throws(() => parseFreeCellLayout({ t: [t[0].slice(1), ...t.slice(1)] }));
    assert.throws(() => parseFreeCellLayout({ t: [t[1], ...t.slice(1)] }));
    assert.throws(() => parseFreeCellLayout({ t: ['?' + t[0].slice(1), ...t.slice(1)] }));
    const g = new FreeCellGameState();
    assert.throws(() => g.newGame({ t: t.slice(0, 7) }));
    assert.equal(g.canRestart, false, 'a refused layout changes nothing');
  });
});

// ── supermoves ────────────────────────────────────────────────────────────

describe('supermove limits', () => {
  test('(1 + empty cells) × 2^empty columns; to an empty column that column does not count', () => {
    const full = ['KS', 'KH', 'KD', 'KC', 'QS', 'QH', 'QD', 'QC'];
    let g = board({ t: full });
    assert.equal(g.getMaxMovableCards(), 5);
    assert.equal(g.getMaxMovableCardsToEmpty(), 5);
    g = board({ t: ['KS', 'KH', 'KD', 'KC', 'QS', 'QH'], c: ['2S', '2H'] });
    assert.equal(g.getMaxMovableCards(), 12); // (1+2) × 2²
    assert.equal(g.getMaxMovableCardsToEmpty(), 6); // (1+2) × 2¹
    g = board({ t: full, c: ['2S', '2H', '2D', '2C'] });
    assert.equal(g.getMaxMovableCards(), 1);
  });

  test('a run at the limit moves, one more card does not (with the reason)', () => {
    // 4 empty cells, 0 empty columns → 5 cards
    const run6 = '10S 9H 8S 7H 6S 5H';
    const g = board({ t: ['JH', run6, '10C', 'KH', 'KD', 'KC', 'QS', 'QC'] });
    const src = g.tableauPiles[1];
    const six = seqOf(g, src.cards[0]);
    assert.equal(g.canMoveSequence(six.cards), false);
    assert.equal(scene.canAcceptSequence(g, six, g.tableauPiles[0]), false, 'no gold glow either');
    assert.equal(scene.playMove(g, six, g.tableauPiles[0]), false);
    const why = g.getMoveFailureReason(six, { destination: g.tableauPiles[0] });
    assert.equal(why.type, MoveFailureType.supermoveLimit);
    assert.deepEqual([why.maxMovable, why.attemptedCards, why.emptyFreeCells, why.emptyColumns], [5, 6, 4, 0]);
    assert.equal(why.titleKey, 'moveFailureTooManyCards');
    assert.equal(why.isInformational, true);
    const five = seqOf(g, src.cards[1]); // 9H … 5H onto 10C: exactly the limit
    assert.equal(scene.canAcceptSequence(g, five, g.tableauPiles[2]), true);
    assert.equal(scene.playMove(g, five, g.tableauPiles[2]), true);
    assert.equal(ccs(g.tableauPiles[2].cards), ccs(cs('10C 9H 8S 7H 6S 5H')));
    assert.equal(g.moves, 1, 'a supermove is one move');
  });

  test('to an empty column uses the smaller limit', () => {
    // 0 empty cells, 2 empty columns: max 4, to empty 2
    const g = board({ t: ['KS', '5H 4S 3H', 'KD', 'KC', 'QS', 'QH'], c: ['2S', '2H', '2D', '2C'] });
    assert.equal(g.getMaxMovableCards(), 4);
    assert.equal(g.getMaxMovableCardsToEmpty(), 2);
    const three = seqOf(g, g.tableauPiles[1].cards[0]);
    const why = g.getMoveFailureReason(three, { destination: g.tableauPiles[6] });
    assert.deepEqual([why.type, why.maxMovable, why.emptyColumns], [MoveFailureType.supermoveLimit, 2, 1]);
    assert.equal(scene.playMove(g, three, g.tableauPiles[6]), false);
    const two = seqOf(g, g.tableauPiles[1].cards[1]);
    assert.equal(scene.playMove(g, two, g.tableauPiles[6]), true);
    assert.equal(ccs(g.tableauPiles[6].cards), ccs(cs('4S 3H')));
  });

  test('an invalid run is refused with invalidSequence', () => {
    const g = board({ t: ['KS', '5H 4H', 'KD'] });
    const s = seqOf(g, g.tableauPiles[1].cards[0]);
    assert.equal(g.getMoveFailureReason(s).type, MoveFailureType.invalidSequence);
    assert.equal(scene.findTapMove(g, s.firstCard).destination, null);
  });
});

// ── free cells and empty columns ──────────────────────────────────────────

describe('free cells and empty columns', () => {
  test('one card per cell; runs never go to a cell', () => {
    const g = board({ t: ['KS QH', 'KD', '9C 8H'], c: ['2S'] });
    assert.equal(g.usedFreeCell, false);
    assert.equal(g.moveCard(g.tableauPiles[0], g.freeCellPiles[1]), true);
    assert.equal(g.usedFreeCell, true);
    assert.equal(g.moveCard(g.tableauPiles[1], g.freeCellPiles[1]), false);
    assert.equal(g.getMoveFailureReason(seqOf(g, C('KD')), { destination: g.freeCellPiles[1] }).type,
      MoveFailureType.freeCellOccupied);
    const run = seqOf(g, C('9C'));
    assert.equal(g.performSequenceMove(run, g.freeCellPiles[2]), false);
    assert.equal(g.getMoveFailureReason(run, { destination: g.freeCellPiles[2] }).type, MoveFailureType.freeCellSingleOnly);
  });

  test('tap: foundation, then building, then a free cell, then an empty column', () => {
    const g = board({ t: ['KS', '7H', '8S', '9D', 'KD', 'KC', 'KH', 'QS'], f: ['AH 2H 3H 4H 5H 6H'] });
    assert.equal(pileSig(g, scene.findTapMove(g, C('7H')).destination), 'f0');
    const g2 = board({ t: ['KS', '7H', '8S', '9D', 'KD', 'KC', 'KH'] });
    assert.equal(pileSig(g2, scene.findTapMove(g2, C('7H')).destination), 't2');
    assert.equal(pileSig(g2, scene.findTapMove(g2, C('8S')).destination), 't3');
    assert.equal(pileSig(g2, scene.findTapMove(g2, C('KS')).destination), 'c0', 'a cell before an empty column');
    const g3 = board({ t: ['KS', '7H', '8S', '9D', 'KD', 'KC', 'KH'], c: ['5C'] });
    assert.equal(pileSig(g3, scene.findTapMove(g3, C('5C')).destination), 't7', 'from a cell: never another cell');
  });

  test('all cells full and nowhere to go → allFreeCellsFull', () => {
    const g = board({ t: ['KS', 'KD', 'KC', 'KH', 'QS', 'QH', 'QD', 'QC 5H'], c: ['2S', '2H', '2D', '2C'] });
    const plan = scene.findTapMove(g, C('5H'));
    assert.equal(plan.destination, null);
    assert.equal(plan.failure.type, MoveFailureType.allFreeCellsFull);
    assert.equal(plan.failure.messageKey, 'moveFailureAllCellsFullMsg');
  });

  test('a refused drop onto a column can have no reason (falls through to "any destination?")', () => {
    const g = board({ t: ['KS', '7H', '9D', 'QS'] });
    const s = seqOf(g, C('7H'));
    assert.equal(scene.dropSequence(g, s, g.tableauPiles[2]).moved, false);
    assert.equal(scene.dropSequence(g, s, g.tableauPiles[2]).failure, null, '7H could go to a cell, so no toast');
  });
});

// ── scoring, undo, redo, win ──────────────────────────────────────────────

describe('scoring and undo/redo', () => {
  test('+10 home, +50 a whole suit, nothing out of a cell, -10 off a foundation', () => {
    const g = board({ t: ['KH', '9S'], c: ['8H'], f: [suitRun('S', 12)] });
    assert.equal(g.moveCard(g.tableauPiles[0], g.foundationPiles[0]), false);
    assert.equal(g.moveCard(g.freeCellPiles[0], g.tableauPiles[1]), true);
    assert.equal(g.score, 0);
    const g2 = board({ t: ['KS'], f: [suitRun('S', 12), suitRun('H', 3)] });
    assert.equal(g2.moveCard(g2.tableauPiles[0], g2.foundationPiles[0]), true);
    assert.equal(g2.score, 60);
    const g3 = board({ t: ['4C'], f: [suitRun('H', 3)] });
    assert.equal(g3.moveCard(g3.foundationPiles[0], g3.tableauPiles[0]), true);
    assert.equal(g3.score, -10);
    assert.equal(g3.tryAutoMoveToFoundation(), false, 'right after a card came off a foundation');
  });

  test('round trips gain nothing: cell and column, a card off its foundation, a finished suit', () => {
    const g = board({ t: ['9S 8H', 'KH'] });
    for (let i = 0; i < 3; i++) {
      assert.equal(g.moveCard(g.tableauPiles[0], g.freeCellPiles[0]), true);
      assert.equal(g.moveCard(g.freeCellPiles[0], g.tableauPiles[0]), true);
      assert.equal(g.score, 0);
    }
    for (const [n, off] of [[3, -10], [13, -60]]) { // 3H, then the King of a finished suit
      for (const via of ['freeCellPiles', 'tableauPiles']) {
        const b = board({ t: [n === 3 ? '4C' : ''], f: [suitRun('H', n)] });
        assert.equal(b.moveCard(b.foundationPiles[0], b[via][0]), true);
        assert.equal(b.score, off, `${n} to ${via}`);
        assert.equal(b.moveCard(b[via][0], b.foundationPiles[0]), true);
        assert.equal(b.score, 0, `${n} back from ${via}`);
      }
    }
  });

  test('undo restores the score and counts as a move; redo of the winning move keeps its one +1000', () => {
    const g = board({ t: ['KC'], f: [suitRun('H', 13), suitRun('D', 13), suitRun('S', 13), suitRun('C', 12)] });
    assert.equal(g.moveCard(g.tableauPiles[0], g.foundationPiles[3]), true);
    assert.equal(g.isGameWon, true);
    assert.equal(g.score, 1060);
    assert.equal(g.undo(), true);
    assert.equal(g.isGameWon, false);
    assert.equal(g.score, 0);
    assert.equal(g.moves, 2);
    assert.equal(g.redo(), true);
    assert.equal(g.isGameWon, true);
    assert.equal(g.score, 1060, 'the restored score already holds the bonus');
    assert.equal(g.moves, 3);
    const rec = g.moveHistory[0].toJSON();
    assert.deepEqual(Object.keys(rec), ['fromPileType', 'fromPileIndex', 'toPileType', 'toPileIndex', 'cards', 'previousScore', 'previousMoves']);
    assert.deepEqual([rec.fromPileType, rec.fromPileIndex, rec.toPileType, rec.toPileIndex], [PileType.tableau, 0, PileType.foundation, 3]);
  });

  test('a new move clears redo; nothing moves while animating', () => {
    const g = board({ t: ['KS', 'QH', 'QD'] });
    g.moveCard(g.tableauPiles[1], g.tableauPiles[0]);
    g.undo();
    assert.equal(g.canRedo, true);
    g.moveCard(g.tableauPiles[2], g.tableauPiles[0]);
    assert.equal(g.canRedo, false);
    g.setAnimating(true);
    assert.equal(g.canUndo, false);
    assert.equal(g.undo(), false);
    assert.equal(g.moveCard(g.tableauPiles[1], g.freeCellPiles[0]), false);
    g.setAnimating(false);
    assert.equal(g.undo(), true);
  });

  test('restart returns to the deal and keeps the undo/hint counters', () => {
    const g = new FreeCellGameState();
    g.newGame({ t: TRACES[2].t }, { seed: 7002026, now: NOW });
    const dealt = short(g);
    scene.runSolutionLine(g, TRACES[2].line.slice(0, 10));
    g.undoCountThisGame = 3;
    g.incrementTimer();
    assert.equal(g.restartGame({ now: NOW }), true);
    assert.equal(short(g), dealt);
    assert.equal(g.elapsedSeconds, 0);
    assert.equal(g.undoCountThisGame, 3);
  });
});

// ── auto-complete ─────────────────────────────────────────────────────────

describe('auto-complete', () => {
  const endgame = () => board({
    t: ['KH QH', 'KS QS JS', '', 'KD QD JD 10D', 'KC QC JC'],
    c: ['JH'],
    f: [suitRun('H', 10), suitRun('S', 10), suitRun('D', 9), suitRun('C', 10)],
  });

  test('ready when every cell card can go home and every column is non-increasing', () => {
    const g = endgame();
    assert.equal(g.canAutoComplete(), true);
    assert.equal(scene.shouldStartAutoComplete(g, false), true);
    assert.equal(scene.shouldStartAutoComplete(g, true), false);
    const g2 = board({ t: ['5H 6S'], f: [suitRun('H', 4)] });
    assert.equal(g2.canAutoComplete(), false);
  });

  test('the cascade: free cells first, one undoable move per card, same score as the skip', () => {
    const g = endgame();
    const first = scene.nextAutoCompleteMove(g);
    assert.equal(pileSig(g, first.source), 'c0');
    let n = 0;
    while (!g.isGameWon) {
      assert.ok(scene.autoCompleteStep(g).moved);
      n++;
    }
    assert.equal(n, 13);
    assert.equal(g.moveHistory.length, 13);
    assert.equal(g.score, 13 * 10 + 4 * 50 + 1000);
    const skip = endgame();
    skip.autoCompleteGame();
    assert.equal(skip.isGameWon, true);
    assert.equal(skip.moveHistory.length, 0, 'the skip writes no history');
    assert.equal(skip.score, g.score);
    assert.equal(skip.moves, g.moves);
    assert.equal(scene.autoCompleteStep(g), null);
  });
});

// ── hints ─────────────────────────────────────────────────────────────────

describe('hints', () => {
  test('an ace goes home first', () => {
    const g = board({ t: ['KS QH', 'AD', '9C'] });
    const h = g.getHint();
    assert.equal(hintSig(g, h).startsWith('t1>f0'), true);
    assert.deepEqual(scene.hintMessage(h), { key: 'hintMoveToFoundation', icon: 'up' });
  });

  test('stuck: the generic "store in a free cell" hint (no card)', () => {
    const g = board({ t: ['KS', 'KH', 'KD', 'KC', '5S', '5C', '9S', '9C'] });
    const h = g.getHint();
    assert.equal(h.isGenericFreeCell, true);
    assert.equal(h.cards.length, 0);
    assert.equal(pileSig(g, h.destinationPile), 'c0');
    assert.equal(scene.hintMessage(h).key, 'hintStoreInFreeCell');
    const full = board({ t: ['KS', 'KH', 'KD', 'KC', '5S', '5C', '9S', '9C'], c: ['2S', '2H', '2D', '2C'] });
    assert.equal(full.getHint(), null);
  });

  test('the Hint button: a second press with no move is free; the limit', () => {
    const g = board({ t: ['KS QH', 'AD', '9C'] });
    const session = { hintCountThisGame: 0, bonusHintsRemaining: 0, lastHintAtMoveCount: -1, hintUsedThisGame: false };
    const limits = { isUnlimited: false, maxFreeHints: 1 };
    assert.equal(scene.requestHint(g, session, limits).status, 'shown');
    assert.equal(session.hintCountThisGame, 1);
    const again = scene.requestHint(g, session, limits);
    assert.deepEqual([again.status, again.counted], ['shown', false]);
    g.moveCard(g.tableauPiles[1], g.foundationPiles[0]);
    assert.equal(scene.requestHint(g, session, limits).status, 'limit');
    assert.equal(scene.requestHint(g, session, { isUnlimited: true, maxFreeHints: -1 }).status, 'shown');
    assert.equal(scene.idleHint(g, { isAutoCompleting: false, replayActive: false, autoHintEnabled: true, currentHint: null }) != null, true);
    assert.equal(scene.idleHint(g, { isAutoCompleting: false, replayActive: false, autoHintEnabled: false, currentHint: null }), null);
  });
});

// ── cards already home, and a quirk ───────────────────────────────────────

describe('cards already home, and a quirk kept on purpose', () => {
  test('a card already home never moves to another foundation: tap, drop, glow, flick and model', () => {
    const g = board({ t: ['KS'], c: ['5C', '6C', '7C', '8C'], f: ['AH'] });
    const ace = seqOf(g, C('AH'));
    const [from, to] = g.foundationPiles;
    assert.equal(scene.canAcceptSequence(g, ace, to), false);
    assert.equal(scene.magnetCanAccept(g, ace, to), false);
    assert.equal(scene.flickFoundation(g, ace), null);
    assert.equal(scene.missedDropFailure(g, ace, to), null, 'no toast blaming the full cells');
    assert.equal(g.moveCard(from, to), false);
    assert.ok(g.getPossibleMovesForSequence(ace).every((p) => p.type !== PileType.foundation));
    assert.deepEqual([g.score, g.moves, from.length, to.length], [0, 0, 1, 0]);
  });

  test('a tapped foundation top goes to a column that takes it, else a free cell (-10), and home again', () => {
    const g = board({ t: ['KS'], f: ['AH 2H'] });
    assert.equal(pileSig(g, scene.tapCard(g, C('2H')).destination), 'c0');
    assert.equal(g.score, -10);
    assert.equal(pileSig(g, scene.tapCard(g, C('2H')).destination), 'f0');
    assert.equal(g.score, 0);
    const h = board({ t: ['2S'], f: ['AH'] });
    assert.equal(pileSig(h, scene.tapCard(h, C('AH')).destination), 't0');
  });

  test('autoCompleteGame always ends the game as won', () => {
    const g = board({ t: ['KS', '5H 6S'], f: [suitRun('H', 4)] });
    g.autoCompleteGame();
    assert.equal(g.isGameWon, true);
  });
});

// ── save / load ───────────────────────────────────────────────────────────

describe('save and load', () => {
  test('round trip keeps everything (the app\'s format)', () => {
    const g = new FreeCellGameState();
    g.newGame({ t: TRACES[2].t }, { seed: 7002026, now: NOW });
    scene.runSolutionLine(g, TRACES[2].line.slice(0, 30));
    g.undo();
    g.undo();
    g.redo();
    g.incrementTimer();
    g.hintCountThisGame = 2;
    const s = g.saveGame();
    const data = JSON.parse(s);
    assert.deepEqual(Object.keys(data), ['freeCellPiles', 'foundationPiles', 'tableauPiles', 'score', 'moves',
      'startTime', 'isGameWon', 'moveHistory', 'redoHistory', 'lastMoveWasFromFoundation', 'initialGameState',
      'timedGameDurationSeconds', 'timedGameRemainingSeconds', 'isTimedGameExpired', 'elapsedSeconds',
      'dailyChallengeSeed', 'dailyDealSeed', 'normalGameSeed', 'undoCountThisGame', 'bonusUndosRemaining',
      'hintCountThisGame', 'bonusHintsRemaining', 'usedFreeCell']);
    assert.equal(data.startTime, '2026-12-17T12:00:00.000');
    const g2 = new FreeCellGameState();
    assert.equal(g2.loadGame(s, FreeCellGameMode.normal), true);
    assert.equal(g2.saveGame(), s);
    assert.equal(short(g2), short(g));
    g2.undo();
    g.undo();
    assert.equal(short(g2), short(g));
    g2.restartGame({ now: NOW });
    g.restartGame({ now: NOW });
    assert.equal(g2.saveGame(), g.saveGame());
    const g3 = FreeCellGameState.fromJSON(g.toJSON(), FreeCellGameMode.normal);
    assert.equal(g3.saveGame(), g.saveGame());
    assert.equal(FreeCellGameState.fromJSON({}, FreeCellGameMode.normal), null);
  });

  test('missing or broken saves; the stored-string helpers', () => {
    const g = new FreeCellGameState();
    assert.equal(g.loadGame(null, FreeCellGameMode.timed), false);
    assert.equal(g.gameMode, FreeCellGameMode.timed);
    assert.equal(g.loadGame('{"freeCellPiles": 3}', FreeCellGameMode.normal), false);
    assert.equal(g.loadGame('not json', FreeCellGameMode.normal), false);
    g.newDailyChallenge({ t: TRACES[1].t }, { seed: 20261217, dealSeed: 7001013, now: NOW });
    const s = g.saveGame();
    assert.deepEqual(FreeCellGameState.hasSavedGame(s, FreeCellGameMode.dailyChallenge, { todaySeed: 20261217 }), { hasSave: true, removeKey: false });
    assert.deepEqual(FreeCellGameState.hasSavedGame(s, FreeCellGameMode.dailyChallenge, { todaySeed: 20261218 }), { hasSave: false, removeKey: true });
    assert.deepEqual(FreeCellGameState.hasSavedGame(null, FreeCellGameMode.normal), { hasSave: false, removeKey: false });
    assert.equal(FreeCellGameState.getSavedGameElapsedSeconds(s), 0);
    g.newTimedGame({ t: TRACES[1].t }, { durationSeconds: 300, now: NOW });
    assert.equal(FreeCellGameState.getSavedTimedDurationSeconds(g.saveGame()), 300);
    g.isTimedGameExpired = true;
    assert.equal(FreeCellGameState.getSavedTimedDurationSeconds(g.saveGame()), null);
  });
});

// ── Show Me How ───────────────────────────────────────────────────────────

describe('Show Me How', () => {
  test('solver moves read from the data arrays and the app\'s maps', () => {
    const m = scene.FreeCellSolverMove.fromArray([0, 4, 2, 2, 1, 26]);
    assert.deepEqual(m.toMap(), { ft: 0, fi: 4, tt: 2, ti: 2, n: 1, c: 26 });
    assert.deepEqual(scene.FreeCellSolverMove.fromMap(m.toMap()).toArray(), [0, 4, 2, 2, 1, 26]);
    assert.equal(m.toString(), 'col4->found2 x1');
  });

  for (const [k, r] of LINE_RESULTS.entries()) {
    test(`line for seed ${r.seed} wins with the app's score and moves`, () => {
      const trace = TRACES[k];
      const line = trace.line;
      assert.ok(Array.isArray(line) && line.length > 0, 'fixture carries its line');
      const g = new FreeCellGameState();
      g.newGame({ t: trace.t }, { seed: r.seed, now: NOW });
      assert.equal(scene.replayNeedsRestart(g), false);
      const res = scene.runSolutionLine(g, line);
      assert.deepEqual([res.won, res.played, g.score, g.moves], [true, line.length, r.score, r.moves]);
    });
  }

  test('a desync ends the replay instead of guessing', () => {
    const g = new FreeCellGameState();
    g.newGame({ t: TRACES[2].t }, { seed: 7002026, now: NOW });
    const m = TRACES[2].line[0].slice();
    m[5] = (m[5] + 1) % 52; // the wrong card
    assert.equal(scene.resolveSolutionMove(g, m), null);
    assert.deepEqual(scene.performSolutionMove(g, m), { step: null, applied: false });
    assert.equal(g.moves, 0);
  });
});

// ── recorded traces ───────────────────────────────────────────────────────

describe('traces recorded from the app\'s model', () => {
  for (const trace of TRACES) {
    test(trace.name, () => {
      let g = new FreeCellGameState();
      if (trace.mode === 'dailyChallenge') {
        g.newDailyChallenge({ t: trace.t }, { seed: trace.dailyChallengeSeed, dealSeed: trace.seed, now: NOW });
      } else {
        g.newGame({ t: trace.t }, { seed: trace.seed, now: NOW });
      }
      assert.equal(short(g), trace.start, 'deal');
      for (const [i, step] of trace.steps.entries()) {
        const [op, ...rest] = step;
        const want = rest.pop();
        const piles = allPiles(g);
        switch (op) {
          case 'd': scene.playMove(g, g.findCardSequence(piles[rest[0]].cards[rest[1]]), piles[rest[2]]); break;
          case 't': scene.tapCard(g, piles[rest[0]].cards[rest[1]]); break;
          case 'u': g.undo(); break;
          case 'r': g.redo(); break;
          case 'rs': g.restartGame({ now: NOW }); break;
          case 'sl': {
            const g2 = new FreeCellGameState();
            assert.equal(g2.loadGame(g.saveGame(), g.gameMode), true);
            g = g2;
            break;
          }
          case 'h': {
            const h = g.getHint();
            scene.playMove(g, g.findCardSequence(h.sourceCard), h.destinationPile);
            break;
          }
          case 'l': scene.performSolutionMove(g, trace.line[rest[0]]); break;
          case 'l*': for (let k = 0; k < rest[0]; k++) scene.performSolutionMove(g, trace.line[k]); break;
          case 'ac': scene.autoCompleteStep(g); break;
          case 'aci': g.autoCompleteGame(); break;
          default: throw new Error(`unknown op ${op}`);
        }
        assert.equal(short(g), want, `step ${i} (${op})`);
      }
    });
  }
});

// ── statistics ────────────────────────────────────────────────────────────

describe('statistics', () => {
  test('wins, losses, streaks, bests; engagement-only games keep the streak', () => {
    const s = new FreeCellStatistics();
    s.recordGameStarted();
    s.recordGameWon({ timeSeconds: 300, score: 1700, moves: 90 });
    s.recordGameStarted();
    s.recordGameWon({ timeSeconds: 200, score: 1600, moves: 80 });
    assert.deepEqual([s.bestTimeSeconds, s.bestScore, s.currentWinStreak, s.longestWinStreak], [200, 1700, 2, 2]);
    s.recordGameStarted();
    s.recordGameLost({ timeSeconds: 50, moves: 10, engagementOnly: true });
    assert.equal(s.currentWinStreak, 2);
    s.recordGameStarted();
    s.recordGameWon({ timeSeconds: 100, score: 9999, moves: 70, engagementOnly: true });
    assert.deepEqual([s.bestTimeSeconds, s.bestScore, s.currentWinStreak], [200, 1700, 2]);
    s.recordGameStarted();
    s.recordGameLost({ timeSeconds: 40, moves: 5 });
    assert.equal(s.currentWinStreak, 0);
    assert.equal(s.longestWinStreak, 2);
    assert.deepEqual([s.totalGamesPlayed, s.gamesWon, s.gamesLost], [5, 3, 2]);
    assert.equal(s.winPercentage, 60);
    assert.equal(s.totalPlayTimeSeconds, 690);
    assert.equal(s.averageMovesPerGame, 51);
    assert.deepEqual(s.recentResults, [true, true, false, true, false]);
    assert.deepEqual(s.winIsNewBest({ elapsedSeconds: 150, score: 1800, isDailyChallenge: false, isTimedGame: false }), { time: true, score: true });
    assert.deepEqual(s.winIsNewBest({ elapsedSeconds: 150, score: 1800, isDailyChallenge: true, isTimedGame: false }), { time: false, score: false });
  });

  test('formatTime, the 50-result window and the JSON round trip', () => {
    const s = new FreeCellStatistics();
    assert.equal(s.formatTime(0), '--:--');
    assert.equal(s.formatTime(65), '01:05');
    assert.equal(s.formatTime(3725), '01:02:05');
    for (let i = 0; i < 60; i++) s.recordGameLost({ timeSeconds: 1, moves: 1 });
    assert.equal(s.recentResults.length, 50);
    const j = JSON.parse(JSON.stringify(s.toJSON()));
    assert.equal(j[FREECELL_STATS_KEYS.totalMoves], 60);
    assert.deepEqual(FreeCellStatistics.fromJSON(j).toJSON(), s.toJSON());
    assert.equal(FreeCellStatistics.fromJSON(null).totalGamesPlayed, 0);
  });
});

describe('move failure text', () => {
  test('keys and the English fallback', () => {
    const f = new MoveFailureInfo({ type: MoveFailureType.stockDealEmptyColumns, emptyColumns: 2 });
    assert.equal(f.message, 'Fill all 2 empty columns before dealing. Every column must have at least one card.');
    assert.deepEqual(f.messageArgs, ['all 2 empty columns']);
    assert.equal(new MoveFailureInfo({ type: MoveFailureType.freeCellSingleOnly }).titleKey, 'moveFailureSingleCardOnly');
    assert.equal(new MoveFailureInfo({ type: MoveFailureType.invalidSequence }).isInformational, false);
  });
});
