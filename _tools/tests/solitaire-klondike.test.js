// Klondike engine tests: rules, scoring, undo/redo, hints, tap-to-move,
// auto-complete, Show Me How, Vegas, statistics, the save format, and
// recorded traces from the Dart-vs-JS differential driver (the expected
// values below were produced by the REAL app model in
// _design/parity-solitaire; see README-klondike.txt there).
// Run: node --test _tools/tests/solitaire-klondike.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PlayingCard, PileType, CardSequence } from '../../play/solitaire/js/engine/common.js';
import {
  SolitaireGameState, GameMode, newGameFromLayout, deckFromLayout, dartIsoString, CARD_CHARS,
} from '../../play/solitaire/js/engine/klondike.js';
import {
  KlondikeSession, IdleNudgeWatch, ScoringMode, tapCard, tapTarget, isTappable, dragSequence, canDropSequence,
  dropSequence, stockTap, nextAutoCompleteMove, autoCompleteStep, skipAutoComplete, shouldStartAutoComplete,
  hintHighlightCards, idleNudgeHint, vegasDelta, scoreDisplayValue, performSolutionMove, planSolutionMove,
  applySolutionStep, replaySolutionLine, solutionNeedsRestart, solverMoveFromArray, starsForWin,
  moveFailureReason, shouldConfirmAbandon, pileOf, pileRef, canShowMeHow, isResumableSave,
} from '../../play/solitaire/js/engine/klondike-scene.js';
import { GameStatistics, STATS_KEYS } from '../../play/solitaire/js/engine/klondike-stats.js';

// ── Helpers ─────────────────────────────────────────────────────────────

const clock = () => new Date(2026, 0, 1, 12, 0, 0, 0);
/** Card by its deal-data char. */
const C = (c, up = true) => { const id = CARD_CHARS.indexOf(c); return new PlayingCard((id / 13) | 0, id % 13, up); };
const id = (c) => CARD_CHARS.indexOf(c);
/** Fill a pile from a spec: chars bottom→top, '.' before a char = face down. */
function fill(pile, spec) {
  pile.clear();
  for (let i = 0; i < spec.length; i++) {
    if (spec[i] === '.') { pile.addCard(C(spec[++i], false)); continue; }
    pile.addCard(C(spec[i], true));
  }
}
/** A state with exactly these piles (empty by default). */
function board({ t = [], s = '', w = '', f = [], drawMode = 1 } = {}) {
  const g = new SolitaireGameState({ clock });
  g.drawMode = drawMode;
  for (let i = 0; i < 7; i++) fill(g.tableauPiles[i], t[i] ?? '');
  fill(g.stockPile, s.split('').map((c) => '.' + c).join(''));
  fill(g.wastePile, w);
  for (let i = 0; i < 4; i++) fill(g.foundationPiles[i], f[i] ?? '');
  return g;
}
const chars = (cards) => cards.map((c) => CARD_CHARS[c.id]).join('');
const ups = (cards) => cards.map((c) => (c.isFlipped ? '+' : '-')).join('');
// hearts A-M, diamonds N-Z, clubs a-m, spades n-z (ace first).
const HEARTS = 'ABCDEFGHIJKLM';
const DIAMONDS = 'NOPQRSTUVWXYZ';
const CLUBS = 'abcdefghijklm';
const SPADES = 'nopqrstuvwxyz';

// The state line of the differential driver (klondike_common.mjs), to
// check recorded Dart traces.
function fnv(s) {
  let h = 0x811C9DC5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
const normSave = (json) => json.replace(/"startTime":"[^"]*"/g, '"startTime":"T"');
const ch = (c) => CARD_CHARS[c.id];
const cardsTok = (cards) => cards.map((c) => `${ch(c)}${c.isFlipped ? '+' : '-'}`).join('');
function pileCode(g, p) {
  if (p == null) return 'null';
  if (p === g.stockPile) return 'S';
  if (p === g.wastePile) return 'W';
  for (let i = 0; i < 4; i++) if (p === g.foundationPiles[i]) return `F${i}`;
  for (let i = 0; i < 7; i++) if (p === g.tableauPiles[i]) return `T${i}`;
  return `X${p.type}:${p.foundationSuit ?? p.tableauColumn ?? '-'}`;
}
function hintTok(g, h) {
  if (h == null) return 'none';
  return `${pileCode(g, h.sourcePile)}>${pileCode(g, h.destinationPile)}:${cardsTok(h.cards)}` +
    `:${ch(h.sourceCard)}${h.sourceCard.isFlipped ? '+' : '-'}${h.isStockFlip ? 'f' : ''}${h.isStockReset ? 'r' : ''}`;
}
const moveTok = (g, m) => `${pileCode(g, m.fromPile)}>${pileCode(g, m.toPile)}:${cardsTok(m.cards)}` +
  `:${m.wasCardFlipped ? 1 : 0}:${m.previousScore}:${m.previousMoves}:${m.wasFromStock ? 1 : 0}`;
function stateLine(g) {
  let b = `S:${cardsTok(g.stockPile.cards)}|W:${cardsTok(g.wastePile.cards)}`;
  b += `|F:${g.foundationPiles.map((p) => cardsTok(p.cards)).join(',')}`;
  b += `|T:${g.tableauPiles.map((p) => cardsTok(p.cards)).join(',')}`;
  b += `|sc=${g.score} mv=${g.moves} el=${g.elapsedSeconds} gd=${g.gameDuration} dm=${g.drawMode}` +
    ` won=${g.isGameWon ? 1 : 0} u=${g.canUndo ? 1 : 0} r=${g.canRedo ? 1 : 0} cr=${g.canRestart ? 1 : 0}` +
    ` ac=${g.canAutoComplete() ? 1 : 0} ar=${g.areAllCardsRevealed() ? 1 : 0} an=${g.isAnimating ? 1 : 0}` +
    ` tdur=${g.timedGameDurationSeconds} trem=${g.timedGameRemainingSeconds} tx=${g.isTimedGameExpired ? 1 : 0}` +
    ` ds=${g.dailyChallengeSeed} ns=${g.normalGameSeed} gm=${g.gameMode} vis=${g.allVisibleCards.map(ch).join('')}`;
  b += `|mh=${g.moveHistory.length}`;
  if (g.moveHistory.length) b += `:${moveTok(g, g.moveHistory[g.moveHistory.length - 1])}`;
  b += `|rh=${g.redoHistory.length}`;
  if (g.redoHistory.length) b += `:${moveTok(g, g.redoHistory[g.redoHistory.length - 1])}`;
  b += `|h=${hintTok(g, g.getHint())}`;
  return b;
}
const pileAt = (g, i) => (i === 0 ? g.stockPile : i === 1 ? g.wastePile : i < 6 ? g.foundationPiles[i - 2] : g.tableauPiles[i - 6]);

// ── Fixtures recorded from the REAL app model (Dart) ──────────────────────
// DEALS: the Dart model save JSON (startTime normalised) right after newGame / newDailyChallenge /
// newTimedGame(seed): its FNV-1a hash and length. LINES: solveKlondikeDealForCompute lines and the
// score / moves / primitive steps the Dart replay of the scene logic ends with. TRACES: action scripts cut
// from the differential driver run, with the FNV-1a hash of the Dart state line after each action.
const DEALS = [{"g":0,"hdr":"mode=normal dm=1 seed=429829357 sm=1 past=0 daily=20260671 dur=26","layout":{"t":["C","yH","epw","rdkb","qinjc","QBEWfO","oGXtTYR"],"s":"hMIgDxSLmFalsAuVzKPUZJNv"},"fnv":"816e0fae","len":6712},{"g":1,"hdr":"mode=dailyChallenge dm=1 seed=415708296 sm=1 past=0 daily=20260305 dur=54","layout":{"t":["n","PI","LyG","bDsv","zmqHf","eRrcFJ","BwdZVXa"],"s":"uMONpUQCYkiojKSxATlhtgWE"},"fnv":"2b2edeaf","len":6711},{"g":10,"hdr":"mode=timed dm=3 seed=419876128 sm=0 past=0 daily=20260413 dur=47","layout":{"t":["r","QD","kEp","fCew","jJXvV","MtxKSl","ZUuYAqg"],"s":"BLnasdNzTiFOPWHyoIGhRcmb"},"fnv":"dcdd401b","len":6706}];
const LINES = [{"seed":914970545,"layout":{"t":["l","eP","Mvg","TObQ","oqVBU","nGkuNm","ZdrpRah"],"s":"CDFIcAsfSjiWELJwzYHXxtKy"},"line":[[1,23,-1,0,-1,-1],[1,11,-1,5,-1,-1],[1,35,-1,0,-1,-1],[0,0,-1,-1,-1,0],[3,-1,2,4,1,-1],[3,-1,4,2,2,-1],[2,1,4,-1,-1,0],[3,-1,6,4,1,-1],[2,26,6,-1,-1,2],[1,28,-1,3,-1,-1],[0,2,-1,-1,-1,0],[0,3,-1,-1,-1,0],[0,4,-1,-1,-1,0],[1,18,-1,2,-1,-1],[0,5,-1,-1,-1,0],[3,-1,4,0,2,-1],[3,-1,1,4,1,-1],[3,-1,3,1,2,-1],[2,27,3,-1,-1,2],[3,-1,4,6,2,-1],[3,-1,1,2,3,-1],[3,-1,5,1,2,-1],[2,13,5,-1,-1,1],[2,14,3,-1,-1,1],[2,28,2,-1,-1,2],[2,15,6,-1,-1,1],[2,16,2,-1,-1,1],[1,44,-1,3,-1,-1],[3,-1,6,3,2,-1],[3,-1,3,0,4,-1],[1,51,-1,3,-1,-1],[3,-1,1,3,1,-1],[1,24,-1,1,-1,-1],[1,49,-1,1,-1,-1],[1,22,-1,1,-1,-1],[3,-1,2,1,5,-1],[1,50,-1,2,-1,-1],[1,10,-1,2,-1,-1],[1,48,-1,2,-1,-1],[1,8,-1,2,-1,-1],[3,-1,5,2,1,-1],[3,-1,5,3,1,-1],[2,6,5,-1,-1,0],[2,39,5,-1,-1,3],[2,40,4,-1,-1,3],[2,41,6,-1,-1,3],[2,42,0,-1,-1,3],[2,43,6,-1,-1,3],[2,17,0,-1,-1,1],[2,29,6,-1,-1,2],[2,44,0,-1,-1,3],[2,30,1,-1,-1,2],[0,31,-1,-1,-1,2],[0,45,-1,-1,-1,3],[2,18,1,-1,-1,1],[2,46,2,-1,-1,3],[0,7,-1,-1,-1,0],[2,19,0,-1,-1,1],[2,32,1,-1,-1,2],[2,8,2,-1,-1,0],[2,33,0,-1,-1,2],[2,20,1,-1,-1,1],[0,9,-1,-1,-1,0],[0,34,-1,-1,-1,2],[2,21,0,-1,-1,1],[2,47,1,-1,-1,3],[2,48,2,-1,-1,3],[2,35,0,-1,-1,2],[2,22,1,-1,-1,1],[2,10,2,-1,-1,0],[2,36,3,-1,-1,2],[2,23,0,-1,-1,1],[2,49,1,-1,-1,3],[2,50,2,-1,-1,3],[2,11,3,-1,-1,0],[2,37,0,-1,-1,2],[2,24,1,-1,-1,1],[2,12,2,-1,-1,0],[2,51,3,-1,-1,3],[2,25,6,-1,-1,1],[2,38,1,-1,-1,2]],"score":1925,"moves":179,"steps":179},{"seed":660498523,"layout":{"t":["q","hj","uWd","XtJF","zNLHQ","bREZrD","PYUkfpo"],"s":"CvOBmGiSaegcwATyxsMIVlnK"},"line":[[0,39,-1,-1,-1,3],[0,0,-1,-1,-1,0],[0,26,-1,-1,-1,2],[0,1,-1,-1,-1,0],[0,2,-1,-1,-1,0],[2,40,6,-1,-1,3],[2,3,5,-1,-1,0],[2,41,6,-1,-1,3],[3,-1,4,5,1,-1],[3,-1,5,3,2,-1],[2,42,0,-1,-1,3],[3,-1,5,0,1,-1],[2,4,5,-1,-1,0],[3,-1,5,6,1,-1],[2,27,5,-1,-1,2],[1,8,-1,1,-1,-1],[1,50,-1,0,-1,-1],[0,28,-1,-1,-1,2],[2,29,2,-1,-1,2],[0,30,-1,-1,-1,2],[1,38,-1,5,-1,-1],[1,47,-1,2,-1,-1],[3,-1,4,2,1,-1],[3,-1,4,5,1,-1],[2,13,4,-1,-1,1],[0,14,-1,-1,-1,1],[1,10,-1,0,-1,-1],[1,49,-1,5,-1,-1],[1,32,-1,2,-1,-1],[3,-1,3,2,3,-1],[1,34,-1,3,-1,-1],[3,-1,2,5,7,-1],[1,6,-1,2,-1,-1],[3,-1,6,2,2,-1],[3,-1,3,6,2,-1],[3,-1,5,3,3,-1],[1,18,-1,5,-1,-1],[3,-1,3,5,2,-1],[2,5,3,-1,-1,0],[3,-1,1,0,2,-1],[1,19,-1,1,-1,-1],[3,-1,5,3,3,-1],[3,-1,5,4,6,-1],[1,44,-1,1,-1,-1],[3,-1,2,1,1,-1],[2,31,2,-1,-1,2],[2,6,2,-1,-1,0],[2,32,4,-1,-1,2],[2,7,4,-1,-1,0],[3,-1,1,2,3,-1],[2,33,1,-1,-1,2],[2,8,0,-1,-1,0],[2,34,6,-1,-1,2],[2,35,0,-1,-1,2],[2,9,6,-1,-1,0],[2,36,6,-1,-1,2],[3,-1,6,4,1,-1],[3,-1,6,5,1,-1],[2,15,6,-1,-1,1],[2,16,3,-1,-1,1],[2,17,2,-1,-1,1],[2,43,3,-1,-1,3],[2,44,2,-1,-1,3],[2,18,3,-1,-1,1],[2,19,2,-1,-1,1],[2,45,3,-1,-1,3],[2,46,2,-1,-1,3],[2,20,4,-1,-1,1],[2,47,4,-1,-1,3],[0,48,-1,-1,-1,3],[0,21,-1,-1,-1,1],[2,10,0,-1,-1,0],[2,22,4,-1,-1,1],[0,37,-1,-1,-1,2],[2,23,3,-1,-1,1],[2,49,4,-1,-1,3],[2,24,5,-1,-1,1],[2,50,0,-1,-1,3],[2,11,4,-1,-1,0],[2,38,5,-1,-1,2],[0,12,-1,-1,-1,0],[2,25,0,-1,-1,1],[2,51,4,-1,-1,3]],"score":1925,"moves":151,"steps":151}];
const TRACES = [{"game":0,"mode":"normal","drawMode":1,"seed":429829357,"dailySeed":20260671,"duration":26,"prefix":81,"line":[[0,13,-1,-1,-1,1],[0,0,-1,-1,-1,0],[0,26,-1,-1,-1,2],[2,27,3,-1,-1,2],[2,28,4,-1,-1,2],[2,14,5,-1,-1,1],[3,-1,6,5,1,-1],[3,-1,3,6,1,-1],[2,29,3,-1,-1,2],[1,8,-1,2,-1,-1],[1,32,-1,1,-1,-1],[1,3,-1,3,-1,-1],[1,33,-1,2,-1,-1],[0,15,-1,-1,-1,1],[1,21,-1,4,-1,-1],[1,18,-1,1,-1,-1],[3,-1,3,1,2,-1],[1,12,-1,3,-1,-1],[3,-1,2,4,1,-1],[1,46,-1,2,-1,-1],[1,37,-1,3,-1,-1],[1,10,-1,3,-1,-1],[3,-1,2,3,3,-1],[3,-1,2,1,1,-1],[2,30,2,-1,-1,2],[1,38,-1,2,-1,-1],[3,-1,6,2,2,-1],[3,-1,5,6,2,-1],[3,-1,5,2,1,-1],[3,-1,6,4,3,-1],[1,5,-1,6,-1,-1],[1,47,-1,2,-1,-1],[1,20,-1,2,-1,-1],[3,-1,6,2,2,-1],[3,-1,4,6,6,-1],[2,39,4,-1,-1,3],[3,-1,1,4,6,-1],[3,-1,6,1,7,-1],[3,-1,6,3,1,-1],[2,40,6,-1,-1,3],[2,41,4,-1,-1,3],[3,-1,4,2,2,-1],[1,44,-1,3,-1,-1],[3,-1,5,3,1,-1],[2,1,5,-1,-1,0],[2,2,0,-1,-1,0],[2,3,2,-1,-1,0],[2,4,3,-1,-1,0],[2,16,5,-1,-1,1],[2,17,1,-1,-1,1],[2,31,1,-1,-1,2],[2,18,4,-1,-1,1],[2,32,4,-1,-1,2],[2,19,1,-1,-1,1],[2,33,1,-1,-1,2],[3,-1,2,4,3,-1],[2,20,2,-1,-1,1],[2,21,1,-1,-1,1],[3,-1,4,2,4,-1],[2,34,4,-1,-1,2],[2,42,4,-1,-1,3],[2,43,2,-1,-1,3],[2,44,3,-1,-1,3],[2,5,2,-1,-1,0],[2,6,3,-1,-1,0],[2,45,2,-1,-1,3],[2,46,3,-1,-1,3],[2,7,2,-1,-1,0],[2,8,3,-1,-1,0],[2,47,2,-1,-1,3],[2,48,3,-1,-1,3],[0,49,-1,-1,-1,3],[0,9,-1,-1,-1,0],[2,35,1,-1,-1,2],[2,22,2,-1,-1,1],[2,10,3,-1,-1,0],[0,11,-1,-1,-1,0],[2,23,1,-1,-1,1],[2,36,2,-1,-1,2],[2,37,3,-1,-1,2],[2,50,1,-1,-1,3]],"actions":[["undo",0,0],["stock",0,0],["saveload",0,0],["drop",800,12],["drop",900,6],["raw","seq 5 empty"],["tick",0,0],["stock",0,0],["drop",600,10],["raw","moveCard 2 2 0"],["raw","isValid 47 true 9 2 0"],["stock",0,0],["tap",12,0],["drop",101,10],["drop",100,9],["hint",0,0],["tap",49,0],["tap",38,0],["tap",48,0],["drop",602,5],["drop",700,5],["auto",0,0],["drop",1000,5],["drop",212,11],["tick",0,0],["drop",600,4],["skip",0,0],["end",0,0]],"expect":["e7145ddc","4efae273","4efae273","a946208b","9d99bbda","9d99bbda","29d70090","a97edfcc","32fafb3a","32fafb3a","32fafb3a","80cfd424","929c347e","be6a42e6","4c0ad11b","4c0ad11b","2d82400c","7d572f25","7d572f25","d16df069","35628339","3facacd8","b4ad66bf","870eae8e","7441a258","74b9f3e8","6c2535d8","6c2535d8"],"last":"S:|W:|F:A+B+C+D+E+F+G+H+I+J+K+L+M+,N+O+P+Q+R+S+T+U+V+W+X+Y+Z+,a+b+c+d+e+f+g+h+i+j+k+l+m+,n+o+p+q+r+s+t+u+v+w+x+y+z+|T:,,,,,,|sc=2005 mv=183 el=2 gd=2 dm=1 won=1 u=1 r=0 cr=1 ac=1 ar=1 an=0 tdur=null trem=null tx=0 ds=null ns=429829357 gm=normal vis=MZmz|mh=179:T0>F2:m+:0:825:180:0|rh=0|h=none","layout":{"t":["C","yH","epw","rdkb","qinjc","QBEWfO","oGXtTYR"],"s":"hMIgDxSLmFalsAuVzKPUZJNv"}},{"game":5,"mode":"normal","drawMode":3,"seed":242330010,"dailySeed":20260169,"duration":56,"prefix":0,"line":null,"actions":[["stock",0,0],["tick",0,0],["tap",43,0],["undo",0,0],["saveload",0,0],["stock",0,0],["undo",0,0],["stock",0,0],["tap",35,0],["drop",1206,6],["drop",1004,8],["tap",20,0],["drop",102,2],["tap",35,0],["tap",11,0],["saveload",0,0],["tap",43,0],["stock",0,0],["raw","autoMove 35 0"],["stock",0,0],["stock",0,0],["stock",0,0],["stock",0,0],["tap",43,0],["tap",44,0],["tap",20,0],["tap",34,0],["stock",0,0],["stock",0,0],["tap",20,0],["tap",42,0],["tap",34,0],["stock",0,0],["drop",200,3],["undo",0,0],["stock",0,0],["restart",0,0],["stock",0,0],["drop",903,10],["tap",35,0]],"expect":["f50d197b","c19e9219","c19e9219","87403e4f","87403e4f","e8759a3d","334603bf","2f96e339","2f96e339","969ea515","46ae5c5f","c9a34205","12db7e37","12db7e37","12db7e37","12db7e37","12db7e37","8e11c600","8e11c600","affda5ea","cae4d638","8d40c7fd","e3e57e19","e3e57e19","e3e57e19","e3e57e19","e3e57e19","74e0f47f","1bb271aa","1bb271aa","1bb271aa","1bb271aa","e071536e","43a758f3","9fec5052","ffefc586","3a025b03","f50d197b","8b012f65","8b012f65"],"last":"S:R-l-D-h-m-e-w-b-G-S-a-T-k-F-Y-v-O-M-V-g-y-|W:A+z+N+|F:,,,|T:j+,X-r+,x-n-W+,Z-f-H+,u-E-p-s-i+U+,P-Q-c-B-K-q+,C-d-t-o-J-L-I+|sc=10 mv=2 el=0 gd=0 dm=3 won=0 u=1 r=0 cr=1 ac=0 ar=0 an=0 tdur=null trem=null tx=0 ds=null ns=242330010 gm=normal vis=yNjrWHiUqI|mh=2:T3>T4:U+:1:0:1:0|rh=0|h=T4>T2:i+U+:i+","layout":{"t":["j","Xr","xnW","ZfHU","uEpsi","PQcBKq","CdtoJLI"],"s":"RlDhmewbGSaTkFYvOMVgyNzA"}},{"game":10,"mode":"timed","drawMode":3,"seed":419876128,"dailySeed":20260413,"duration":47,"prefix":0,"line":null,"actions":[["hint",0,0],["tap",37,0],["stock",0,0],["tick",0,0],["drop",802,7],["stock",0,0],["stock",0,0],["raw","possible 9 null"],["stock",0,0],["tap",15,0],["tick",0,0],["tick",0,0],["drop",701,6],["undo",0,0],["stock",0,0],["drop",1004,9],["tap",47,0],["undo",0,0],["undo",0,0],["tap",41,0],["stock",0,0],["tick",0,0],["tap",37,0],["stock",0,0],["raw","possible 15 null"],["tap",43,0],["drop",701,6],["drop",117,5],["drop",1004,9],["mundo",0,0],["tap",43,0],["redo",0,0],["tap",16,0],["stock",0,0],["tap",13,0],["hint",0,0],["drop",602,7],["drop",200,5],["tap",48,0],["drop",500,4]],"expect":["97534874","97534874","77cb5e0c","1ca26b27","2d0c41a0","94eb1e63","c1d95911","c1d95911","e84b00e0","e84b00e0","bff7b17d","536db74a","e31302d7","90b2c7ea","c990e268","4119881f","4119881f","93027657","c504ffb4","c504ffb4","bd483dbc","4c805653","4c805653","1d1a61c7","1d1a61c7","1d1a61c7","8339a6df","d4beb0e5","62784502","384b939b","384b939b","ad7b1fc6","ad7b1fc6","5680c4e5","918c679b","918c679b","ddb036f2","1e1e242f","1e1e242f","2cfdbcea"],"last":"S:B-L-n-|W:b+m+c+R+h+G+I+o+y+H+W+P+O+F+i+T+z+d+s+a+|F:,,N+,|T:r+D+,Q+p+,k-E+,f-C-e-w+V+,j-J-X-v+,M-t-x-K-S-l+,Z-U-u-Y-A-q-g+|sc=70 mv=23 el=0 gd=0 dm=3 won=0 u=1 r=0 cr=1 ac=0 ar=0 an=0 tdur=47 trem=43 tx=0 ds=null ns=419876128 gm=timed vis=naNrDQpEwVvlg|mh=15:F3>F2:N+:0:60:22:0|rh=0|h=W>F0:a+:a+","layout":{"t":["r","QD","kEp","fCew","jJXvV","MtxKSl","ZUuYAqg"],"s":"BLnasdNzTiFOPWHyoIGhRcmb"}},{"game":12,"mode":"normal","drawMode":1,"seed":193515349,"dailySeed":20260052,"duration":18,"prefix":0,"line":null,"actions":[["tick",0,0],["tap",33,0],["tap",12,0],["tap",32,0],["stock",0,0],["tap",44,0],["stock",0,0],["stock",0,0],["stock",0,0],["tap",12,0],["tap",44,0],["tap",33,0],["tick",0,0],["stock",0,0],["tick",0,0],["tick",0,0],["drop",600,7],["stock",0,0],["drop",1004,6],["tick",0,0],["raw","peek 1 1 m+ top=m"],["tap",41,0],["tap",32,0],["stock",0,0],["tap",12,0],["undo",0,0],["redo",0,0],["stock",0,0],["stock",0,0],["tap",4,0],["stock",0,0],["stock",0,0],["stock",0,0],["tap",47,0],["stock",0,0],["stock",0,0],["tap",2,0],["saveload",0,0],["tap",4,0],["stock",0,0]],"expect":["5a24e5d2","5a24e5d2","5a24e5d2","5a24e5d2","c12330e7","c12330e7","58b6b593","f96fca0e","9831a83","9831a83","9831a83","9831a83","9ccee21d","993a7993","7f0943f9","2234881b","a0bbe6d5","c9a478d3","ae120a78","485bc176","485bc176","485bc176","485bc176","5dd4f6c4","5dd4f6c4","c8b0e99e","cb265d62","90342e14","5a56e69a","5a56e69a","fde6bba0","dd307da7","26a1b5b8","26a1b5b8","f06a1618","3d8302c5","3d8302c5","3d8302c5","3d8302c5","8f3fa33a"],"last":"S:T-U-w-G-c-B-q-S-N-|W:Q+a+z+x+d+m+Z+b+R+A+Y+v+f+C+O+|F:,,,|T:M+,P-s+E+,t-e-p+,D-j-X-k+,u-F-H-K+,r-n-l-y-W-g+,V-L-i-J-I-o-h+|sc=15 mv=19 el=5 gd=5 dm=1 won=0 u=1 r=0 cr=1 ac=0 ar=0 an=0 tdur=null trem=null tx=0 ds=null ns=193515349 gm=normal vis=NOMsEpkKgh|mh=17:S>W:O+:0:15:18:1|rh=0|h=W>T2:O+:O+","layout":{"t":["E","Ps","tep","DjXk","uFHKM","rnlyWg","VLiJIoh"],"s":"TUwGcBqSNOCfvYARbZmdxzaQ"}},{"game":40,"mode":"timed","drawMode":1,"seed":345746936,"dailySeed":20260921,"duration":26,"prefix":77,"line":[[0,0,-1,-1,-1,0],[0,13,-1,-1,-1,1],[2,1,4,-1,-1,0],[0,2,-1,-1,-1,0],[0,14,-1,-1,-1,1],[2,39,4,-1,-1,3],[0,40,-1,-1,-1,3],[0,41,-1,-1,-1,3],[1,21,-1,4,-1,-1],[0,15,-1,-1,-1,1],[0,42,-1,-1,-1,3],[0,43,-1,-1,-1,3],[2,44,3,-1,-1,3],[3,-1,3,6,1,-1],[2,16,1,-1,-1,1],[3,-1,2,1,1,-1],[3,-1,0,3,1,-1],[1,34,-1,3,-1,-1],[1,17,-1,1,-1,-1],[3,-1,5,1,1,-1],[3,-1,5,6,1,-1],[1,47,-1,5,-1,-1],[0,45,-1,-1,-1,3],[1,38,-1,0,-1,-1],[1,11,-1,0,-1,-1],[1,36,-1,0,-1,-1],[3,-1,5,0,2,-1],[1,50,-1,5,-1,-1],[3,-1,6,0,3,-1],[3,-1,4,6,1,-1],[3,-1,0,3,3,-1],[1,10,-1,5,-1,-1],[3,-1,6,5,2,-1],[2,46,6,-1,-1,3],[2,47,0,-1,-1,3],[2,48,4,-1,-1,3],[2,3,4,-1,-1,0],[2,26,4,-1,-1,2],[2,27,2,-1,-1,2],[0,28,-1,-1,-1,2],[2,29,1,-1,-1,2],[2,17,1,-1,-1,1],[2,18,6,-1,-1,1],[3,-1,3,2,6,-1],[2,4,3,-1,-1,0],[2,5,2,-1,-1,0],[3,-1,5,3,5,-1],[3,-1,5,4,1,-1],[2,30,5,-1,-1,2],[0,19,-1,-1,-1,1],[2,31,1,-1,-1,2],[2,32,2,-1,-1,2],[0,20,-1,-1,-1,1],[2,6,1,-1,-1,0],[2,7,2,-1,-1,0],[2,21,3,-1,-1,1],[0,8,-1,-1,-1,0],[2,9,0,-1,-1,0],[3,-1,2,0,2,-1],[2,49,2,-1,-1,3],[3,-1,3,6,1,-1],[2,10,3,-1,-1,0],[3,-1,6,3,2,-1],[2,33,6,-1,-1,2],[2,34,0,-1,-1,2],[2,35,3,-1,-1,2],[2,22,0,-1,-1,1],[2,23,3,-1,-1,1],[2,36,0,-1,-1,2],[2,24,2,-1,-1,1],[2,50,3,-1,-1,3],[2,51,6,-1,-1,3],[0,37,-1,-1,-1,2],[2,11,0,-1,-1,0],[2,12,3,-1,-1,0],[2,25,4,-1,-1,1],[2,38,0,-1,-1,2]],"actions":[["mundo",0,0],["drop",212,12],["auto",0,0],["auto",0,0],["raw","moveCards 10 8 3 0"],["end",0,0]],"expect":["d0932e73","204d4f67","e354765e","c7e512f0","c7e512f0","c7e512f0"],"last":"S:|W:|F:A+B+C+D+E+F+G+H+I+J+K+L+M+,N+O+P+Q+R+S+T+U+V+W+X+Y+Z+,a+b+c+d+e+f+g+h+i+j+k+l+m+,n+o+p+q+r+s+t+u+v+w+x+y+z+|T:,,,,,,|sc=1960 mv=174 el=0 gd=0 dm=1 won=1 u=1 r=0 cr=1 ac=1 ar=1 an=0 tdur=26 trem=26 tx=0 ds=null ns=345746936 gm=timed vis=MZmz|mh=172:T6>F0:M+:0:900:173:0|rh=0|h=none","layout":{"t":["W","GQ","Ybf","Exgs","aDwnB","eZMJFd","zhXSujH"],"s":"iRyVrKNLopOtmAUvqCTIkPcl"}},{"game":64,"mode":"dailyChallenge","drawMode":1,"seed":413249601,"dailySeed":20261039,"duration":46,"prefix":73,"line":[[2,0,4,-1,-1,0],[0,13,-1,-1,-1,1],[0,14,-1,-1,-1,1],[0,39,-1,-1,-1,3],[0,26,-1,-1,-1,2],[0,40,-1,-1,-1,3],[0,41,-1,-1,-1,3],[3,-1,1,5,1,-1],[2,1,1,-1,-1,0],[0,42,-1,-1,-1,3],[3,-1,2,1,1,-1],[3,-1,2,1,1,-1],[3,-1,5,1,2,-1],[2,2,5,-1,-1,0],[2,27,5,-1,-1,2],[0,3,-1,-1,-1,0],[2,4,2,-1,-1,0],[3,-1,6,2,1,-1],[0,43,-1,-1,-1,3],[1,21,-1,1,-1,-1],[1,49,-1,5,-1,-1],[1,46,-1,1,-1,-1],[0,28,-1,-1,-1,2],[0,5,-1,-1,-1,0],[0,6,-1,-1,-1,0],[1,22,-1,5,-1,-1],[1,34,-1,5,-1,-1],[1,7,-1,5,-1,-1],[3,-1,3,5,1,-1],[3,-1,1,6,2,-1],[1,19,-1,6,-1,-1],[3,-1,3,6,1,-1],[2,15,3,-1,-1,1],[2,29,3,-1,-1,2],[2,30,4,-1,-1,2],[2,31,6,-1,-1,2],[2,32,4,-1,-1,2],[3,-1,4,3,1,-1],[3,-1,5,3,6,-1],[2,44,4,-1,-1,3],[2,45,3,-1,-1,3],[2,7,3,-1,-1,0],[0,33,-1,-1,-1,2],[2,34,3,-1,-1,2],[2,35,1,-1,-1,2],[3,-1,6,1,4,-1],[2,16,6,-1,-1,1],[0,17,-1,-1,-1,1],[2,18,0,-1,-1,1],[2,19,1,-1,-1,1],[0,20,-1,-1,-1,1],[2,46,1,-1,-1,3],[2,21,1,-1,-1,1],[2,22,3,-1,-1,1],[3,-1,5,3,1,-1],[3,-1,6,5,1,-1],[2,8,6,-1,-1,0],[0,36,-1,-1,-1,2],[2,9,3,-1,-1,0],[3,-1,6,2,1,-1],[2,47,6,-1,-1,3],[0,23,-1,-1,-1,1],[2,48,1,-1,-1,3],[2,49,3,-1,-1,3],[2,24,5,-1,-1,1],[2,10,1,-1,-1,0],[2,50,2,-1,-1,3],[2,11,3,-1,-1,0],[2,51,5,-1,-1,3],[2,37,1,-1,-1,2],[2,12,2,-1,-1,0],[2,38,3,-1,-1,2],[2,25,1,-1,-1,1]],"actions":[["hint",0,0],["mundo",0,0],["undo",0,0],["mredo",0,0],["auto",0,0],["saveload",0,0],["hint",0,0],["tick",0,0],["end",0,0]],"expect":["91d40228","baf55fbf","daa3292","f39b38e9","60d56539","60d56539","60d56539","60d56539","60d56539"],"last":"S:|W:|F:A+B+C+D+E+F+G+H+I+J+K+L+M+,N+O+P+Q+R+S+T+U+V+W+X+Y+Z+,a+b+c+d+e+f+g+h+i+j+k+l+m+,n+o+p+q+r+s+t+u+v+w+x+y+z+|T:,,,,,,|sc=1910 mv=150 el=0 gd=0 dm=1 won=1 u=1 r=0 cr=1 ac=1 ar=1 an=0 tdur=null trem=null tx=0 ds=20261039 ns=null gm=dailyChallenge vis=MZmz|mh=146:T1>F1:Z+:0:850:149:0|rh=0|h=none","layout":{"t":["S","Bj","ElZ","dPft","smgeA","zJLbCK","vyIYQwM"],"s":"uXxUVoHRrWqDkipGancFhTNO"}}];


// ── Deal ────────────────────────────────────────────────────────────────

describe('deal from the data layout', () => {
  test('leaves the state exactly as the app model newGame(seed) does (Dart save JSON)', () => {
    for (const d of DEALS) {
      const f = Object.fromEntries(d.hdr.split(' ').map((kv) => kv.split('=')));
      const g = newGameFromLayout(d.layout, {
        mode: f.mode, drawMode: +f.dm, seed: +f.seed, dailySeed: +f.daily, durationSeconds: +f.dur, clock,
      });
      const json = normSave(JSON.stringify(g.toJSON()));
      assert.equal(json.length, d.len, `game ${d.g} save length`);
      assert.equal(fnv(json).toString(16), d.fnv, `game ${d.g} save JSON`);
    }
  });

  test('columns 1..7 with only the top card face up, 24 face-down stock, snapshot taken', () => {
    const d = DEALS[0];
    const g = newGameFromLayout(d.layout, { drawMode: 3, seed: 77, clock });
    g.tableauPiles.forEach((p, c) => {
      assert.equal(p.length, c + 1);
      assert.equal(chars(p.cards), d.layout.t[c]);
      assert.equal(ups(p.cards), '-'.repeat(c) + '+');
    });
    assert.equal(chars(g.stockPile.cards), d.layout.s);
    assert.ok(g.stockPile.cards.every((c) => !c.isFlipped));
    assert.equal(g.wastePile.length, 0);
    assert.ok(g.foundationPiles.every((p) => p.isEmpty));
    assert.deepEqual([g.score, g.moves, g.elapsedSeconds, g.drawMode, g.normalGameSeed], [0, 0, 0, 3, 77]);
    assert.equal(g.gameMode, GameMode.normal);
    assert.equal(g.canRestart, true);
    assert.equal(g.startTime, '2026-01-01T12:00:00.000');
    assert.equal(g.saveKey, 'solitaire_game_save_normal');
  });

  test('daily: Draw 1, date seed kept, no normal seed; timed: clock fields; save slots', () => {
    const lay = DEALS[1].layout;
    const d = newGameFromLayout(lay, { mode: GameMode.dailyChallenge, drawMode: 3, seed: 5, dailySeed: 20261217, clock });
    assert.deepEqual([d.drawMode, d.dailyChallengeSeed, d.normalGameSeed], [1, 20261217, null]);
    assert.equal(d.saveKey, 'solitaire_game_save_daily');
    d.isPastDailyChallenge = true;
    assert.equal(d.saveKey, 'solitaire_game_save_past_daily');
    const t = newGameFromLayout(lay, { mode: GameMode.timed, drawMode: 3, seed: 9, durationSeconds: 300, clock });
    assert.deepEqual([t.timedGameDurationSeconds, t.timedGameRemainingSeconds, t.isTimedGameExpired], [300, 300, false]);
    assert.equal(t.saveKey, 'solitaire_game_save_timed');
  });

  test('deckFromLayout is the deck _dealFromDeck deals (removeLast), and bad layouts throw', () => {
    const lay = DEALS[0].layout;
    const deck = deckFromLayout(lay);
    assert.equal(deck.length, 52);
    assert.equal(deck[51], id(lay.t[0][0]));
    assert.equal(deck[0], id(lay.s[23]));
    assert.throws(() => deckFromLayout({ t: lay.t.slice(0, 6), s: lay.s }));
    assert.throws(() => deckFromLayout({ t: lay.t, s: lay.s.slice(1) + lay.s[1] }));
  });

  test('dartIsoString is Dart toIso8601String for local times', () => {
    assert.equal(dartIsoString(new Date(2026, 11, 7, 9, 5, 3, 42)), '2026-12-07T09:05:03.042');
  });
});

// ── Stock, waste, recycle ───────────────────────────────────────────────

describe('stock and waste', () => {
  test('Draw 1 draws the top card face up; recycle turns the waste back over', () => {
    const g = board({ s: 'ABC' });
    assert.deepEqual(stockTap(g).cards.map(ch), ['C']);
    assert.equal(chars(g.wastePile.cards), 'C');
    assert.ok(g.wastePile.topCard.isFlipped);
    stockTap(g); stockTap(g);
    assert.equal(chars(g.wastePile.cards), 'CBA');
    const r = stockTap(g);
    assert.deepEqual([r.op, r.ok], ['recycle', true]);
    assert.equal(chars(g.stockPile.cards), 'ABC');
    assert.ok(g.stockPile.cards.every((c) => !c.isFlipped));
    assert.equal(g.moves, 4);
    assert.equal(g.score, 0);
  });

  test('Draw 3 draws three (the stock top ends at the bottom of the three), short draws take what is left', () => {
    const g = board({ s: 'ABCDE', drawMode: 3 });
    assert.deepEqual(stockTap(g).cards.map(ch), ['E', 'D', 'C']);
    assert.equal(chars(g.wastePile.cards), 'EDC');
    assert.deepEqual(stockTap(g).cards.map(ch), ['B', 'A']);
    assert.equal(chars(g.wastePile.cards), 'EDCBA');
    assert.equal(g.moveHistory[1].cards.length, 2);
  });

  test('empty stock and waste: the tap does nothing', () => {
    const g = board();
    assert.deepEqual(stockTap(g), { op: 'recycle', ok: false });
    assert.equal(g.moves, 0);
  });

  test('undo restores draws and recycles in the exact order; redo replays them', () => {
    const g = board({ s: 'ABCDE', drawMode: 3 });
    g.flipStockCard(); g.flipStockCard(); g.flipStockCard(); // recycle
    assert.equal(chars(g.stockPile.cards), 'ABCDE');
    assert.ok(g.undo());
    assert.equal(chars(g.wastePile.cards), 'EDCBA');
    assert.ok(g.wastePile.cards.every((c) => c.isFlipped));
    assert.ok(g.undo());
    assert.equal(chars(g.wastePile.cards), 'EDC');
    assert.equal(chars(g.stockPile.cards), 'AB');
    assert.ok(g.redo()); assert.ok(g.redo());
    assert.equal(chars(g.stockPile.cards), 'ABCDE');
    assert.equal(g.moves, 7); // 3 plays + 2 undos + 2 redos all count
  });
});

// ── Moves and scoring ───────────────────────────────────────────────────

describe('moves and scoring', () => {
  test('waste→tableau +5, tableau→foundation +10, reveal +5, foundation→tableau -10', () => {
    const g = board({ t: ['.zm'], w: 'L', f: ['ABCDEFGHIJK'] });
    // Q♥ from the waste onto K♣: +5
    assert.ok(g.moveCard(g.wastePile, g.tableauPiles[0]));
    assert.equal(g.score, 5);
    assert.ok(g.moveCard(g.tableauPiles[0], g.foundationPiles[0])); // Q♥ home
    assert.equal(g.score, 15);
    assert.ok(g.moveCard(g.foundationPiles[0], g.tableauPiles[0])); // back: -10
    assert.equal(g.score, 5);
    assert.equal(g.lastMoveWasFromFoundation, true);
  });

  test('a run of two or more scores nothing; moveCards to a foundation scores nothing; a reveal still +5', () => {
    // column 0: A♣ face down under J♠ 10♥; column 1: K♣ Q♥
    const g = board({ t: ['.axJ', 'mL'] });
    assert.ok(g.moveCards(g.tableauPiles[0], g.tableauPiles[1], 2));
    assert.equal(chars(g.tableauPiles[1].cards), 'mLxJ');
    assert.equal(g.score, 5); // only the reveal
    assert.ok(g.tableauPiles[0].topCard.isFlipped);
    assert.equal(g.moveHistory[0].wasCardFlipped, true);
    const h = board({ t: ['A'] });
    assert.ok(h.moveCards(h.tableauPiles[0], h.foundationPiles[2], 1));
    assert.equal(h.score, 0); // moveCards never scores a foundation move
    const s = board({ t: ['A'] });
    const seq = new CardSequence({ cards: [s.tableauPiles[0].topCard], sourcePile: s.tableauPiles[0], startIndex: 0 });
    assert.ok(s.performSequenceMove(seq, s.foundationPiles[3]));
    assert.equal(s.score, 10); // single card → moveCard
  });

  test('completing a suit +50; the last foundation card wins +1000; undo un-wins; redo re-applies +1000', () => {
    const g = board({ t: ['M', 'Z', 'm', 'z'],
      f: [HEARTS.slice(0, 12), DIAMONDS.slice(0, 12), CLUBS.slice(0, 12), SPADES.slice(0, 12)] });
    assert.ok(g.moveCard(g.tableauPiles[0], g.foundationPiles[0]));
    assert.equal(g.score, 60);
    g.moveCard(g.tableauPiles[1], g.foundationPiles[1]);
    g.moveCard(g.tableauPiles[2], g.foundationPiles[2]);
    assert.equal(g.isGameWon, false);
    g.moveCard(g.tableauPiles[3], g.foundationPiles[3]);
    assert.equal(g.isGameWon, true);
    assert.equal(g.score, 4 * 60 + 1000);
    assert.ok(g.undo());
    assert.equal(g.isGameWon, false);
    assert.equal(g.score, 180);
    assert.ok(g.redo());
    assert.equal(g.isGameWon, true);
    assert.equal(g.score, 1240 + 1000); // the app's double bonus on a redone win
  });

  test('refusals: face-down top, wrong colour, wrong rank, King-only empty column, waste/stock never accept', () => {
    const g = board({ t: ['.a', 'L', '', 'K'], w: 'J', s: 'B' });
    assert.equal(g.moveCard(g.tableauPiles[0], g.tableauPiles[1]), false);
    assert.equal(g.moveCard(g.wastePile, g.tableauPiles[1]), false); // 10♥ on Q♥
    assert.equal(g.moveCard(g.tableauPiles[3], g.tableauPiles[2]), false); // J♥ to an empty column
    assert.equal(g.moveCard(g.tableauPiles[1], g.wastePile), false);
    assert.equal(g.moveCard(g.stockPile, g.tableauPiles[1]), false);
    assert.equal(g.moveCards(g.tableauPiles[1], g.tableauPiles[2], 0), false);
    assert.equal(g.moves, 0);
    assert.equal(g.isValidMove(C('L'), g.tableauPiles[1], g.foundationPiles[0]), false);
  });

  test('undo restores score, turns the revealed card back down, and still counts a move', () => {
    const g = board({ t: ['.zA'] });
    g.moveCard(g.tableauPiles[0], g.foundationPiles[0]);
    assert.equal(g.score, 15);
    assert.ok(g.undo());
    assert.equal(g.score, 0);
    assert.equal(g.moves, 2);
    assert.equal(ups(g.tableauPiles[0].cards), '-+');
    assert.ok(g.redo());
    assert.equal(g.score, 15); // redo does not re-add the reveal bonus
    assert.equal(ups(g.tableauPiles[0].cards), '+');
  });

  test('restart returns to the deal snapshot', () => {
    const g = newGameFromLayout(DEALS[2].layout, { mode: GameMode.timed, drawMode: 3, durationSeconds: 60, clock });
    const before = normSave(JSON.stringify(g.toJSON()));
    g.flipStockCard(); g.incrementTimer(); g.timedGameRemainingSeconds = 12; g.isTimedGameExpired = true;
    assert.ok(g.restartGame());
    assert.equal(normSave(JSON.stringify(g.toJSON())), before);
    assert.equal(new SolitaireGameState().restartGame(), false);
  });
});

// ── Tap, drag, hint ─────────────────────────────────────────────────────

describe('tap-to-move and drag', () => {
  test('a single card goes home first; a King prefers an empty column; else the first legal column', () => {
    const g = board({ t: ['L', 'A', 'z', '', 'y'], w: 'k' });
    let r = tapCard(g, C('A'));
    assert.equal(pileCode(g, r.destination), 'F0');
    r = tapTarget(g, C('z'));
    assert.equal(pileCode(g, r.destination), 'T1'); // the first empty column (the ace just left it)
    // J♣ (k) has two homes: Q♥ in column 0 is first
    assert.equal(pileCode(g, tapTarget(g, C('k')).destination), 'T0');
  });

  test('a run moves as a whole; no destination is an invalid tap the session counts', () => {
    const g = board({ t: ['.byK', 'M'] }); // Q♠ J♥ over a face-down 2♣; K♥
    const s = new KlondikeSession();
    const r = s.tap(g, C('y'));
    assert.equal(r.moved, true);
    assert.equal(chars(g.tableauPiles[1].cards), 'MyK');
    const bad = s.tap(g, C('b'));
    assert.deepEqual([bad.moved, bad.invalid], [false, true]);
    assert.equal(s.invalidMoveCountThisGame, 1);
  });

  test('a lone ace on a foundation hops to the next empty foundation for +10 (app quirk)', () => {
    const g = board({ f: ['n'] });
    const r = tapCard(g, C('n'));
    assert.equal(r.moved, true);
    assert.equal(pileCode(g, r.destination), 'F1');
    assert.equal(g.score, 10);
  });

  test('a stale tap (the card has moved to another pile) is ignored', () => {
    const g = board({ t: ['A', 'B'] });
    assert.deepEqual(tapCard(g, C('A'), g.tableauPiles[1]), { moved: false });
    assert.equal(tapCard(g, C('A'), g.tableauPiles[0]).moved, true);
  });

  test('taps find cards by suit and rank; a won board ignores taps and drops', () => {
    const g = board({ t: ['A'] });
    assert.equal(tapCard(g, new PlayingCard(0, 0, false)).moved, true);
    g.isGameWon = true;
    assert.deepEqual(tapCard(g, C('A')), { moved: false });
  });

  test('tappable cards, drag runs and drop rules', () => {
    const g = board({ t: ['.ayK', 'M'], w: 'BC', f: ['A'] });
    assert.equal(isTappable(g, g.tableauPiles[0], 0), false);
    assert.equal(isTappable(g, g.tableauPiles[0], 1), true);
    assert.equal(isTappable(g, g.wastePile, 0), false);
    assert.equal(isTappable(g, g.wastePile, 1), true);
    const run = dragSequence(g.tableauPiles[0], 1);
    assert.equal(chars(run.cards), 'yK');
    assert.equal(canDropSequence(run, g.tableauPiles[1]), true);
    assert.equal(canDropSequence(run, g.foundationPiles[1]), false);
    assert.equal(canDropSequence(dragSequence(g.wastePile, 1), g.foundationPiles[0]), false); // C needs B
    const r = dropSequence(g, run, g.tableauPiles[1]);
    assert.deepEqual(r, { moved: true, willFlip: true });
    assert.equal(g.score, 5);
  });

  test('hint priorities: reveal/empty first, then King to empty, home, waste to column, draw, recycle', () => {
    let g = board({ t: ['.ayK', 'M', 'z'] });
    let h = g.getHint();
    assert.equal(`${pileCode(g, h.sourcePile)}>${pileCode(g, h.destinationPile)}`, 'T0>T1');
    assert.equal(chars(hintHighlightCards(h)), 'yKM'); // the run + the destination's top card
    g = board({ t: ['.az', ''] });
    h = g.getHint();
    assert.equal(`${pileCode(g, h.sourcePile)}>${pileCode(g, h.destinationPile)}`, 'T0>T1');
    assert.equal(chars(hintHighlightCards(h)), 'z'); // empty destination: source only
    g = board({ t: ['z'], w: 'A' });
    assert.equal(pileCode(g, g.getHint().destinationPile), 'F0');
    g = board({ t: ['m'], w: 'L' });
    assert.equal(pileCode(g, g.getHint().destinationPile), 'T0');
    g = board({ t: ['m'], s: 'B' });
    assert.equal(g.getHint().isStockFlip, true);
    g = board({ t: ['m'], w: 'BC' });
    h = g.getHint();
    assert.deepEqual([h.isStockReset, h.cards.length, ch(h.sourceCard)], [true, 0, 'B']);
    assert.equal(board().getHint(), null);
  });

  test('the session counts a hint once per position (free repeat until a move)', () => {
    const g = board({ t: ['m'], s: 'BC' });
    const s = new KlondikeSession();
    s.requestHint(g); s.requestHint(g);
    assert.equal(s.hintCountThisGame, 1);
    g.flipStockCard();
    s.requestHint(g);
    assert.equal(s.hintCountThisGame, 2);
    assert.equal(s.hintUsedThisGame, true);
  });

  test('idle nudge: after 4 quiet ticks, at most 3 per stall; free hint only when idle', () => {
    const w = new IdleNudgeWatch();
    const seen = [];
    for (let i = 0; i < 20; i++) seen.push(w.tick({ moves: 3, isGameWon: false }) ? 1 : 0);
    assert.equal(seen.join(''), '00001000100010000000');
    assert.equal(w.tick({ moves: 4, isGameWon: false }), false);
    assert.equal(w.tick({ moves: 4, isGameWon: false, autoHintEnabled: false }), false);
    const g = board({ t: ['m'], s: 'B' });
    assert.equal(idleNudgeHint(g, { solutionReplayActive: true }), null);
    assert.ok(idleNudgeHint(g).isStockFlip);
  });

  test('moveFailureReason (web-only diagnostics) names the refusal', () => {
    const g = board({ t: ['L', 'B'], f: ['A'] });
    const seq = (pile) => dragSequence(pile, pile.length - 1);
    assert.equal(moveFailureReason(g, seq(g.tableauPiles[0]), g.foundationPiles[0]), 'foundationWrongRank');
    assert.equal(moveFailureReason(g, seq(g.tableauPiles[0]), g.foundationPiles[1]), 'foundationNeedsAce');
    assert.equal(moveFailureReason(g, seq(g.tableauPiles[1]), g.foundationPiles[0]), null);
    assert.equal(moveFailureReason(g, seq(g.tableauPiles[0])), 'noValidDestination');
  });
});

// ── Auto-complete ───────────────────────────────────────────────────────

describe('auto-complete', () => {
  test('available only with the stock empty, every tableau card face up and at most one waste card', () => {
    assert.equal(board({ t: ['B'], w: 'A' }).canAutoComplete(), true);
    assert.equal(board({ t: ['B'], w: 'AC' }).canAutoComplete(), false);
    assert.equal(board({ t: ['.CB'] }).canAutoComplete(), false);
    assert.equal(board({ t: ['B'], s: 'A' }).canAutoComplete(), false);
    assert.equal(shouldStartAutoComplete(board({ t: ['B'] }), true), false);
  });

  test('the cascade sends the lowest card first, waste before columns on a tie', () => {
    const g = board({ t: ['B', 'O', 'a'], w: 'N', f: ['A'] });
    const n = nextAutoCompleteMove(g);
    assert.equal(ch(n.card), 'N'); // the aces A♦ (waste) and A♣ (column 2) tie: the waste goes first
    const step = autoCompleteStep(g);
    assert.equal(step.moved, true);
    assert.equal(pileCode(g, step.destPile), 'F1');
    assert.equal(step.note, 0);
  });

  test('a full cascade wins with the same score as the skip', () => {
    const cols = ['ML', 'ZY', 'ml', 'zy', '', '', ''];
    const fnds = [HEARTS.slice(0, 11), DIAMONDS.slice(0, 11), CLUBS.slice(0, 11), SPADES.slice(0, 11)];
    const a = board({ t: cols, f: fnds });
    let steps = 0;
    while (!autoCompleteStep(a).done) steps++;
    assert.equal(a.isGameWon, true);
    const b = board({ t: cols, f: fnds });
    assert.equal(skipAutoComplete(b), true);
    assert.deepEqual([a.score, a.moves], [b.score, b.moves]);
    assert.equal(a.score, 8 * 10 + 4 * 50 + 1000);
    assert.equal(b.moveHistory.length, 0); // the skip records no history
  });

  test('the skip always ends the game, even when cards are left (app guarantee)', () => {
    const g = board({ t: ['.AB'] });
    g.autoCompleteGame();
    assert.equal(g.isGameWon, true);
    assert.equal(g.score, 0);
  });
});

// ── Save format ─────────────────────────────────────────────────────────

describe('save format', () => {
  test('a save round-trips byte for byte and play continues identically', () => {
    const g = newGameFromLayout(DEALS[0].layout, { drawMode: 1, seed: 3, clock });
    for (let i = 0; i < 9; i++) g.flipStockCard();
    tapCard(g, g.wastePile.topCard);
    g.undo();
    const json = JSON.stringify(g.toJSON());
    const h = SolitaireGameState.fromJSON(JSON.parse(json), GameMode.normal, { clock });
    assert.equal(JSON.stringify(h.toJSON()), json);
    g.redo(); h.redo();
    g.flipStockCard(); h.flipStockCard();
    assert.equal(stateLine(h), stateLine(g));
  });

  test('history holds live cards: a saved move records the face state at save time', () => {
    const g = board({ s: 'AB' });
    g.flipStockCard(); g.flipStockCard(); g.flipStockCard(); // recycle: history cards now face down
    const saved = g.toJSON().moveHistory[0].cards[0];
    assert.equal(saved.isFlipped, false);
  });

  test('keys and move records match the app (GameMove.toJson)', () => {
    const g = board({ t: ['.zA'] });
    g.moveCard(g.tableauPiles[0], g.foundationPiles[2]);
    const j = g.toJSON();
    assert.deepEqual(Object.keys(j), ['stockPile', 'wastePile', 'foundationPiles', 'tableauPiles', 'score', 'moves',
      'startTime', 'isGameWon', 'drawMode', 'moveHistory', 'redoHistory', 'lastMoveWasFromFoundation',
      'initialGameState', 'timedGameDurationSeconds', 'timedGameRemainingSeconds', 'isTimedGameExpired',
      'elapsedSeconds', 'dailyChallengeSeed', 'normalGameSeed', 'undoCountThisGame', 'bonusUndosRemaining',
      'hintCountThisGame', 'bonusHintsRemaining']);
    assert.deepEqual(j.moveHistory[0], {
      fromPileType: PileType.tableau, fromPileIndex: 0, toPileType: PileType.foundation, toPileIndex: 2,
      cards: [{ suit: 0, rank: 0, isFlipped: true }], wasCardFlipped: true, previousScore: 0, previousMoves: 0,
      wasFromStock: false,
    });
  });

  test('which saves resume: today\'s daily only, an unexpired timed game of the picked length, any normal game', () => {
    const d = newGameFromLayout(DEALS[1].layout, { mode: GameMode.dailyChallenge, dailySeed: 20261217, clock }).toJSON();
    assert.equal(isResumableSave(d, GameMode.dailyChallenge, { todaySeed: 20261217 }), true);
    assert.equal(isResumableSave(d, GameMode.dailyChallenge, { todaySeed: 20261218 }), false);
    const t = newGameFromLayout(DEALS[2].layout, { mode: GameMode.timed, durationSeconds: 300, clock });
    assert.equal(isResumableSave(t.toJSON(), GameMode.timed, { requestedDurationSeconds: 300 }), true);
    assert.equal(isResumableSave(t.toJSON(), GameMode.timed, { requestedDurationSeconds: 600 }), false);
    t.isTimedGameExpired = true;
    assert.equal(isResumableSave(t.toJSON(), GameMode.timed, { requestedDurationSeconds: 300 }), false);
    assert.equal(isResumableSave(newGameFromLayout(DEALS[0].layout, { clock }).toJSON(), GameMode.normal), true);
    assert.equal(isResumableSave(null, GameMode.normal), false);
  });

  test('a bad save is refused; older saves without redoHistory load', () => {
    const g = newGameFromLayout(DEALS[0].layout, { clock });
    const j = g.toJSON();
    assert.equal(new SolitaireGameState().loadFromJSON({ ...j, score: 'x' }, GameMode.normal), false);
    const bad = { ...j, moveHistory: [{ fromPileType: 2, fromPileIndex: 9, toPileType: 3,
      toPileIndex: 0, cards: [], wasCardFlipped: false, previousScore: 0, previousMoves: 0, wasFromStock: false }] };
    assert.equal(new SolitaireGameState().loadFromJSON(bad, GameMode.normal), false);
    const old = { ...j };
    delete old.redoHistory;
    delete old.normalGameSeed;
    const h = new SolitaireGameState();
    assert.equal(h.loadFromJSON(old, GameMode.timed), true);
    assert.equal(h.gameMode, GameMode.timed);
    assert.equal(h.normalGameSeed, null);
  });
});

// ── Vegas ───────────────────────────────────────────────────────────────

describe('Vegas scoring (display only)', () => {
  test('delta = -$52 + $5 per foundation card; text per mode', () => {
    const g = board({ f: ['ABC', 'N'] });
    g.score = 42;
    assert.equal(vegasDelta(g), -32);
    assert.equal(scoreDisplayValue(g), '42');
    assert.equal(scoreDisplayValue(g, { scoringMode: ScoringMode.vegas }), '-$32');
    assert.equal(scoreDisplayValue(g, { scoringMode: ScoringMode.vegasCumulative, vegasBank: 100 }), '$68');
    assert.equal(scoreDisplayValue(g, { scoringMode: ScoringMode.vegasCumulative, vegasBank: 100, vegasSettled: true }), '$100');
    assert.equal(scoreDisplayValue(g, { scoringMode: ScoringMode.vegas, isDailyChallenge: true }), '42');
  });

  test('a normal deal settles into the cumulative bank once (abandon, restart, win); daily/timed never', () => {
    const g = newGameFromLayout(DEALS[0].layout, { clock });
    const s = new KlondikeSession({ scoringMode: ScoringMode.vegasCumulative, vegasBank: 10 });
    s.startFreshDeal(g);
    s.restart(g); // abandoned: -52
    assert.equal(s.vegasBank, -42);
    s.abandonForNewGame(g); // a restarted deal is a fresh buy-in
    assert.equal(s.vegasBank, -94);
    assert.equal(s.abandonForNewGame(g), false); // already ended
    const d = new KlondikeSession({ mode: GameMode.dailyChallenge, scoringMode: ScoringMode.vegasCumulative });
    d.startFreshDeal(g);
    d.restart(g);
    assert.equal(d.vegasBank, 0);
  });
});

// ── Statistics and the session ──────────────────────────────────────────

describe('statistics', () => {
  test('wins, losses, best time/score, streaks, engagement-only', () => {
    const st = new GameStatistics();
    st.recordGameStarted();
    st.recordGameWon({ timeSeconds: 300, score: 900, moves: 120 });
    st.recordGameStarted();
    st.recordGameWon({ timeSeconds: 200, score: 800, moves: 100 });
    assert.deepEqual([st.bestTimeSeconds, st.bestScore, st.currentWinStreak, st.longestWinStreak], [200, 900, 2, 2]);
    st.recordGameWon({ timeSeconds: 50, score: 5000, moves: 10, engagementOnly: true });
    assert.deepEqual([st.bestTimeSeconds, st.bestScore, st.currentWinStreak], [200, 900, 2]);
    st.recordGameLost({ timeSeconds: 10, moves: 5, engagementOnly: true });
    assert.equal(st.currentWinStreak, 2);
    st.recordGameLost({ timeSeconds: 10, moves: 5 });
    assert.equal(st.currentWinStreak, 0);
    assert.deepEqual([st.totalGamesPlayed, st.gamesWon, st.gamesLost], [2, 3, -1]);
    assert.deepEqual(st.recentResults, [true, true, true, false, false]);
    assert.equal(st.formatTime(0), '--:--');
    assert.equal(st.formatTime(3725), '01:02:05');
    assert.equal(st.bestTimeFormatted, '03:20');
  });

  test('recent results keep the last 50; toJSON/fromJSON use the app keys', () => {
    const st = new GameStatistics();
    for (let i = 0; i < 60; i++) st.recordGameLost({ timeSeconds: 1, moves: 1 });
    st.recordGameWon({ timeSeconds: 1, score: 1, moves: 1 });
    assert.equal(st.recentResults.length, 50);
    const j = st.toJSON();
    assert.equal(j[STATS_KEYS.totalMoves], 61);
    assert.equal(typeof j.recent_game_results, 'string');
    const back = GameStatistics.fromJSON(j);
    assert.deepEqual(back.toJSON(), j);
    assert.deepEqual(GameStatistics.fromJSON({ recent_game_results: '{bad' }).recentResults, []);
  });

  test('session: a normal restart records a loss but no new start; daily/timed restarts record a start', () => {
    const g = newGameFromLayout(DEALS[0].layout, { clock });
    const s = new KlondikeSession();
    s.startFreshDeal(g);
    g.flipStockCard();
    s.restart(g);
    assert.deepEqual([s.stats.totalGamesPlayed, s.stats.recentResults.length], [1, 1]);
    const d = new KlondikeSession({ mode: GameMode.dailyChallenge });
    d.startFreshDeal(g);
    d.restart(g);
    assert.equal(d.stats.totalGamesPlayed, 2);
  });

  test('session: a win records once with best flags and stars; a Show Me How win records nothing', () => {
    const cols = ['M', 'Z', 'm', 'z'];
    const fnds = [HEARTS.slice(0, 12), DIAMONDS.slice(0, 12), CLUBS.slice(0, 12), SPADES.slice(0, 12)];
    const g = board({ t: cols, f: fnds });
    g.elapsedSeconds = 99;
    const s = new KlondikeSession();
    s.startFreshDeal(g);
    g.autoCompleteGame();
    assert.deepEqual(s.recordWin(g), { newBestTime: true, newBestScore: true, stars: 3 });
    assert.equal(s.recordWin(g), null);
    assert.equal(s.stats.gamesWon, 1);
    const g2 = board({ t: cols, f: fnds });
    const r = new KlondikeSession();
    r.startFreshDeal(g2);
    r.solutionReplayActive = true;
    g2.autoCompleteGame();
    assert.deepEqual(r.recordWin(g2), { replay: true });
    assert.equal(r.stats.gamesWon, 0);
    assert.equal(starsForWin({ undoUsed: true, hintUsed: false, invalidMoveCount: 2 }), 1);
  });

  test('session: countdown expiry records one engagement loss; saveData syncs counters and clears when won', () => {
    const g = newGameFromLayout(DEALS[2].layout, { mode: GameMode.timed, durationSeconds: 2, clock });
    const s = new KlondikeSession({ mode: GameMode.timed });
    s.startFreshDeal(g);
    assert.deepEqual(s.countdownTick(g), { remaining: 1, warning: true, expired: false });
    assert.deepEqual(s.countdownTick(g), { remaining: 0, warning: false, expired: true });
    assert.equal(g.isTimedGameExpired, true);
    assert.equal(s.stats.recentResults.length, 1);
    assert.equal(s.countdownTick(g).stopped, true);
    s.undoCountThisGame = 4;
    assert.equal(s.saveData(g).undoCountThisGame, 4);
    g.isGameWon = true;
    assert.equal(s.saveData(g), null);
    assert.equal(shouldConfirmAbandon(g), false);
  });
});

// ── Show Me How ─────────────────────────────────────────────────────────

describe('Show Me How', () => {
  test('the app solver lines replay to a win with the Dart score and move count', () => {
    for (const rec of LINES) {
      const g = newGameFromLayout(rec.layout, { drawMode: 1, seed: rec.seed, clock });
      let steps = 0;
      const won = replaySolutionLine(g, rec.line, () => steps++);
      assert.equal(won, true);
      assert.deepEqual([g.score, g.moves, steps], [rec.score, rec.moves, rec.steps], `seed ${rec.seed}`);
    }
  });

  test('planned steps applied one by one give the same board as performSolutionMove', () => {
    const rec = LINES[0];
    const a = newGameFromLayout(rec.layout, { seed: rec.seed, clock });
    const b = newGameFromLayout(rec.layout, { seed: rec.seed, clock });
    for (const m of rec.line) {
      const plan = planSolutionMove(b, m);
      assert.equal(plan.ok, true);
      for (const st of plan.steps) assert.equal(applySolutionStep(b, st), true);
      assert.equal(performSolutionMove(a, solverMoveFromArray(m)), true);
      assert.equal(stateLine(b), stateLine(a));
    }
    assert.equal(a.isGameWon, true);
  });

  test('a touched board restarts first (the loss is recorded); the won demo hands the deal back', () => {
    const rec = LINES[1];
    const g = newGameFromLayout(rec.layout, { seed: rec.seed, clock });
    const s = new KlondikeSession();
    s.startFreshDeal(g);
    g.flipStockCard();
    assert.equal(solutionNeedsRestart(g), true);
    s.beginSolutionReplay(g);
    assert.equal(g.moves, 0);
    assert.equal(s.stats.recentResults.length, 1);
    assert.equal(replaySolutionLine(g, rec.line), true);
    assert.deepEqual(s.recordWin(g), { replay: true });
    s.endSolutionReplay(g);
    assert.deepEqual([g.isGameWon, g.moves, s.solutionReplayActive, s.stats.gamesWon], [false, 0, false, 0]);
  });

  test('offered on normal Draw 1 deals with a known seed only', () => {
    const lay = LINES[0].layout;
    assert.equal(canShowMeHow(newGameFromLayout(lay, { seed: 5, clock })), true);
    assert.equal(canShowMeHow(newGameFromLayout(lay, { clock })), false);
    assert.equal(canShowMeHow(newGameFromLayout(lay, { drawMode: 3, seed: 5, clock })), false);
    assert.equal(canShowMeHow(newGameFromLayout(lay, { mode: GameMode.timed, seed: 5, durationSeconds: 60, clock })), false);
    assert.equal(canShowMeHow(newGameFromLayout(lay, { mode: GameMode.dailyChallenge, dailySeed: 20261217, clock })), false);
  });

  test('a desynced line stops instead of guessing', () => {
    const g = board({ t: ['B'] });
    assert.equal(performSolutionMove(g, [0, id('A'), -1, -1, -1, 0]), false);
    assert.deepEqual(pileRef(g, g.tableauPiles[0]), { type: PileType.tableau, index: 0 });
    assert.equal(pileOf(g, { type: PileType.foundation, index: 3 }), g.foundationPiles[3]);
  });
});

// ── Recorded Dart traces ────────────────────────────────────────────────

describe('recorded traces from the real model', () => {
  function apply(g, s, mode, a) {
    const [kind, x, y] = a;
    switch (kind) {
      case 'stock': stockTap(g); return g;
      case 'tap': s.tap(g, new PlayingCard((x / 13) | 0, x % 13, true)); return g;
      case 'drop': dropSequence(g, dragSequence(pileAt(g, Math.trunc(x / 100)), x % 100), pileAt(g, y)); return g;
      case 'undo': s.undo(g); return g;
      case 'redo': s.redo(g); return g;
      case 'mundo': g.undo(); return g;
      case 'mredo': g.redo(); return g;
      case 'hint': s.requestHint(g); return g;
      case 'tick': if (mode === GameMode.timed) s.countdownTick(g); else g.incrementTimer(); return g;
      case 'auto': { const n = nextAutoCompleteMove(g); if (n) g.moveCard(n.sourcePile, n.destPile); return g; }
      case 'skip': g.autoCompleteGame(); return g;
      case 'restart': s.restart(g); return g;
      case 'end': return g;
      case 'saveload': {
        s.syncCountersToState(g);
        const h = SolitaireGameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())), mode, { clock });
        return h;
      }
      case 'raw': {
        const p = x.split(' ');
        const n = p.slice(1).map(Number);
        switch (p[0]) {
          case 'moveCard': g.moveCard(pileAt(g, n[0]), pileAt(g, n[1])); break;
          case 'moveCards': g.moveCards(pileAt(g, n[0]), pileAt(g, n[1]), n[2]); break;
          case 'seq': {
            if (p[2] === 'empty') break;
            const pile = g.tableauPiles[n[0]];
            const vis = pile.visibleCards;
            g.performSequenceMove(new CardSequence({ cards: vis.slice(n[1]), sourcePile: pile,
              startIndex: pile.cards.length - vis.length + n[1] }), pileAt(g, n[2]));
            break;
          }
          case 'tryAuto': g.tryAutoMoveToFoundation(); break;
          case 'autoMove': g.performAutoMove(new PlayingCard((n[0] / 13) | 0, n[0] % 13, true)); break;
          case 'dragMove': g.performDragMove(new PlayingCard((n[0] / 13) | 0, n[0] % 13, true), pileAt(g, n[1])); break;
          case 'autoCompleteGame': g.autoCompleteGame(); break;
          default: break; // isValid / possible / peek / skip-raw: read only
        }
        return g;
      }
      default: throw new Error(kind);
    }
  }

  for (const fx of TRACES) {
    test(`game ${fx.game} (${fx.mode}, Draw ${fx.drawMode}${fx.prefix ? `, line prefix ${fx.prefix}` : ''})`, () => {
      let g = newGameFromLayout(fx.layout, { mode: fx.mode, drawMode: fx.drawMode, seed: fx.seed,
        dailySeed: fx.dailySeed, durationSeconds: fx.duration, clock });
      const s = new KlondikeSession({ mode: fx.mode });
      s.startFreshDeal(g);
      for (const m of fx.line ?? []) if (!performSolutionMove(g, m) || g.isGameWon) break;
      fx.actions.forEach((a, i) => {
        g = apply(g, s, fx.mode, a);
        const line = stateLine(g);
        if (i === fx.actions.length - 1) assert.equal(line, fx.last);
        assert.equal(fnv(line).toString(16), fx.expect[i], `after action ${i} ${a.join(' ')}`);
      });
    });
  }
});
