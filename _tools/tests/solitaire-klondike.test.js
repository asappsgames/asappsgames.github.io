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
const LINES = [{"seed":914970545,"layout":{"t":["l","eP","Mvg","TObQ","oqVBU","nGkuNm","ZdrpRah"],"s":"CDFIcAsfSjiWELJwzYHXxtKy"},"line":[[1,23,-1,0,-1,-1],[1,11,-1,5,-1,-1],[1,35,-1,0,-1,-1],[0,0,-1,-1,-1,0],[3,-1,2,4,1,-1],[3,-1,4,2,2,-1],[2,1,4,-1,-1,0],[3,-1,6,4,1,-1],[2,26,6,-1,-1,2],[1,28,-1,3,-1,-1],[0,2,-1,-1,-1,0],[0,3,-1,-1,-1,0],[0,4,-1,-1,-1,0],[1,18,-1,2,-1,-1],[0,5,-1,-1,-1,0],[3,-1,4,0,2,-1],[3,-1,1,4,1,-1],[3,-1,3,1,2,-1],[2,27,3,-1,-1,2],[3,-1,4,6,2,-1],[3,-1,1,2,3,-1],[3,-1,5,1,2,-1],[2,13,5,-1,-1,1],[2,14,3,-1,-1,1],[2,28,2,-1,-1,2],[2,15,6,-1,-1,1],[2,16,2,-1,-1,1],[1,44,-1,3,-1,-1],[3,-1,6,3,2,-1],[3,-1,3,0,4,-1],[1,51,-1,3,-1,-1],[3,-1,1,3,1,-1],[1,24,-1,1,-1,-1],[1,49,-1,1,-1,-1],[1,22,-1,1,-1,-1],[3,-1,2,1,5,-1],[1,50,-1,2,-1,-1],[1,10,-1,2,-1,-1],[1,48,-1,2,-1,-1],[1,8,-1,2,-1,-1],[3,-1,5,2,1,-1],[3,-1,5,3,1,-1],[2,6,5,-1,-1,0],[2,39,5,-1,-1,3],[2,40,4,-1,-1,3],[2,41,6,-1,-1,3],[2,42,0,-1,-1,3],[2,43,6,-1,-1,3],[2,17,0,-1,-1,1],[2,29,6,-1,-1,2],[2,44,0,-1,-1,3],[2,30,1,-1,-1,2],[0,31,-1,-1,-1,2],[0,45,-1,-1,-1,3],[2,18,1,-1,-1,1],[2,46,2,-1,-1,3],[0,7,-1,-1,-1,0],[2,19,0,-1,-1,1],[2,32,1,-1,-1,2],[2,8,2,-1,-1,0],[2,33,0,-1,-1,2],[2,20,1,-1,-1,1],[0,9,-1,-1,-1,0],[0,34,-1,-1,-1,2],[2,21,0,-1,-1,1],[2,47,1,-1,-1,3],[2,48,2,-1,-1,3],[2,35,0,-1,-1,2],[2,22,1,-1,-1,1],[2,10,2,-1,-1,0],[2,36,3,-1,-1,2],[2,23,0,-1,-1,1],[2,49,1,-1,-1,3],[2,50,2,-1,-1,3],[2,11,3,-1,-1,0],[2,37,0,-1,-1,2],[2,24,1,-1,-1,1],[2,12,2,-1,-1,0],[2,51,3,-1,-1,3],[2,25,6,-1,-1,1],[2,38,1,-1,-1,2]],"score":1895,"moves":179,"steps":179},{"seed":660498523,"layout":{"t":["q","hj","uWd","XtJF","zNLHQ","bREZrD","PYUkfpo"],"s":"CvOBmGiSaegcwATyxsMIVlnK"},"line":[[0,39,-1,-1,-1,3],[0,0,-1,-1,-1,0],[0,26,-1,-1,-1,2],[0,1,-1,-1,-1,0],[0,2,-1,-1,-1,0],[2,40,6,-1,-1,3],[2,3,5,-1,-1,0],[2,41,6,-1,-1,3],[3,-1,4,5,1,-1],[3,-1,5,3,2,-1],[2,42,0,-1,-1,3],[3,-1,5,0,1,-1],[2,4,5,-1,-1,0],[3,-1,5,6,1,-1],[2,27,5,-1,-1,2],[1,8,-1,1,-1,-1],[1,50,-1,0,-1,-1],[0,28,-1,-1,-1,2],[2,29,2,-1,-1,2],[0,30,-1,-1,-1,2],[1,38,-1,5,-1,-1],[1,47,-1,2,-1,-1],[3,-1,4,2,1,-1],[3,-1,4,5,1,-1],[2,13,4,-1,-1,1],[0,14,-1,-1,-1,1],[1,10,-1,0,-1,-1],[1,49,-1,5,-1,-1],[1,32,-1,2,-1,-1],[3,-1,3,2,3,-1],[1,34,-1,3,-1,-1],[3,-1,2,5,7,-1],[1,6,-1,2,-1,-1],[3,-1,6,2,2,-1],[3,-1,3,6,2,-1],[3,-1,5,3,3,-1],[1,18,-1,5,-1,-1],[3,-1,3,5,2,-1],[2,5,3,-1,-1,0],[3,-1,1,0,2,-1],[1,19,-1,1,-1,-1],[3,-1,5,3,3,-1],[3,-1,5,4,6,-1],[1,44,-1,1,-1,-1],[3,-1,2,1,1,-1],[2,31,2,-1,-1,2],[2,6,2,-1,-1,0],[2,32,4,-1,-1,2],[2,7,4,-1,-1,0],[3,-1,1,2,3,-1],[2,33,1,-1,-1,2],[2,8,0,-1,-1,0],[2,34,6,-1,-1,2],[2,35,0,-1,-1,2],[2,9,6,-1,-1,0],[2,36,6,-1,-1,2],[3,-1,6,4,1,-1],[3,-1,6,5,1,-1],[2,15,6,-1,-1,1],[2,16,3,-1,-1,1],[2,17,2,-1,-1,1],[2,43,3,-1,-1,3],[2,44,2,-1,-1,3],[2,18,3,-1,-1,1],[2,19,2,-1,-1,1],[2,45,3,-1,-1,3],[2,46,2,-1,-1,3],[2,20,4,-1,-1,1],[2,47,4,-1,-1,3],[0,48,-1,-1,-1,3],[0,21,-1,-1,-1,1],[2,10,0,-1,-1,0],[2,22,4,-1,-1,1],[0,37,-1,-1,-1,2],[2,23,3,-1,-1,1],[2,49,4,-1,-1,3],[2,24,5,-1,-1,1],[2,50,0,-1,-1,3],[2,11,4,-1,-1,0],[2,38,5,-1,-1,2],[0,12,-1,-1,-1,0],[2,25,0,-1,-1,1],[2,51,4,-1,-1,3]],"score":1885,"moves":151,"steps":151}];
const TRACES = [{"game":0,"mode":"normal","drawMode":1,"seed":429829357,"dailySeed":20260671,"duration":26,"prefix":81,"line":[[0,13,-1,-1,-1,1],[0,0,-1,-1,-1,0],[0,26,-1,-1,-1,2],[2,27,3,-1,-1,2],[2,28,4,-1,-1,2],[2,14,5,-1,-1,1],[3,-1,6,5,1,-1],[3,-1,3,6,1,-1],[2,29,3,-1,-1,2],[1,8,-1,2,-1,-1],[1,32,-1,1,-1,-1],[1,3,-1,3,-1,-1],[1,33,-1,2,-1,-1],[0,15,-1,-1,-1,1],[1,21,-1,4,-1,-1],[1,18,-1,1,-1,-1],[3,-1,3,1,2,-1],[1,12,-1,3,-1,-1],[3,-1,2,4,1,-1],[1,46,-1,2,-1,-1],[1,37,-1,3,-1,-1],[1,10,-1,3,-1,-1],[3,-1,2,3,3,-1],[3,-1,2,1,1,-1],[2,30,2,-1,-1,2],[1,38,-1,2,-1,-1],[3,-1,6,2,2,-1],[3,-1,5,6,2,-1],[3,-1,5,2,1,-1],[3,-1,6,4,3,-1],[1,5,-1,6,-1,-1],[1,47,-1,2,-1,-1],[1,20,-1,2,-1,-1],[3,-1,6,2,2,-1],[3,-1,4,6,6,-1],[2,39,4,-1,-1,3],[3,-1,1,4,6,-1],[3,-1,6,1,7,-1],[3,-1,6,3,1,-1],[2,40,6,-1,-1,3],[2,41,4,-1,-1,3],[3,-1,4,2,2,-1],[1,44,-1,3,-1,-1],[3,-1,5,3,1,-1],[2,1,5,-1,-1,0],[2,2,0,-1,-1,0],[2,3,2,-1,-1,0],[2,4,3,-1,-1,0],[2,16,5,-1,-1,1],[2,17,1,-1,-1,1],[2,31,1,-1,-1,2],[2,18,4,-1,-1,1],[2,32,4,-1,-1,2],[2,19,1,-1,-1,1],[2,33,1,-1,-1,2],[3,-1,2,4,3,-1],[2,20,2,-1,-1,1],[2,21,1,-1,-1,1],[3,-1,4,2,4,-1],[2,34,4,-1,-1,2],[2,42,4,-1,-1,3],[2,43,2,-1,-1,3],[2,44,3,-1,-1,3],[2,5,2,-1,-1,0],[2,6,3,-1,-1,0],[2,45,2,-1,-1,3],[2,46,3,-1,-1,3],[2,7,2,-1,-1,0],[2,8,3,-1,-1,0],[2,47,2,-1,-1,3],[2,48,3,-1,-1,3],[0,49,-1,-1,-1,3],[0,9,-1,-1,-1,0],[2,35,1,-1,-1,2],[2,22,2,-1,-1,1],[2,10,3,-1,-1,0],[0,11,-1,-1,-1,0],[2,23,1,-1,-1,1],[2,36,2,-1,-1,2],[2,37,3,-1,-1,2],[2,50,1,-1,-1,3]],"actions":[["undo",0,0],["stock",0,0],["saveload",0,0],["drop",800,12],["drop",900,6],["raw","seq 5 empty"],["tick",0,0],["stock",0,0],["drop",600,10],["raw","moveCard 2 2 0"],["raw","isValid 47 true 9 2 0"],["stock",0,0],["tap",12,0],["drop",101,10],["drop",100,9],["hint",0,0],["tap",49,0],["tap",38,0],["tap",48,0],["drop",602,5],["drop",700,5],["auto",0,0],["drop",1000,5],["drop",212,11],["tick",0,0],["drop",600,4],["skip",0,0],["end",0,0]],"expect":["5bb02d00","b7d470f7","b7d470f7","76114287","8cf53786","8cf53786","d7e33b98","c2e1f9ac","52cf1105","52cf1105","52cf1105","cf870848","1ead4f40","9c62b6e9","93199e96","93199e96","57b26186","b008a01f","b008a01f","67d46929","27abb593","7e9fca00","3cf43d1e","904c7ee3","2d92cc65","be7624de","4a2648b5","4a2648b5"],"last":"S:|W:|F:A+B+C+D+E+F+G+H+I+J+K+L+M+,N+O+P+Q+R+S+T+U+V+W+X+Y+Z+,a+b+c+d+e+f+g+h+i+j+k+l+m+,n+o+p+q+r+s+t+u+v+w+x+y+z+|T:,,,,,,|sc=1910 mv=183 el=2 gd=2 dm=1 won=1 u=1 r=0 cr=1 ac=1 ar=1 an=0 tdur=null trem=null tx=0 ds=null ns=429829357 gm=normal vis=MZmz|mh=179:T0>F2:m+:0:730:180:0|rh=0|h=none","layout":{"t":["C","yH","epw","rdkb","qinjc","QBEWfO","oGXtTYR"],"s":"hMIgDxSLmFalsAuVzKPUZJNv"}},{"game":5,"mode":"timed","drawMode":3,"seed":57025506,"dailySeed":20260412,"duration":22,"prefix":0,"line":null,"actions":[["stock",0,0],["tap",11,0],["stock",0,0],["saveload",0,0],["stock",0,0],["undo",0,0],["tap",30,0],["undo",0,0],["stock",0,0],["tap",7,0],["tap",44,0],["tick",0,0],["tick",0,0],["mundo",0,0],["drop",102,5],["stock",0,0],["stock",0,0],["raw","dragMove 17 3 0"],["undo",0,0],["tap",33,0],["redo",0,0],["stock",0,0],["stock",0,0],["tick",0,0],["undo",0,0],["stock",0,0],["tick",0,0],["undo",0,0],["raw","autoMove 9 0"],["tap",44,0],["stock",0,0],["stock",0,0],["tick",0,0],["stock",0,0],["tick",0,0],["tick",0,0],["tap",42,0],["saveload",0,0],["stock",0,0],["undo",0,0]],"expect":["592b2cf8","592b2cf8","595accfa","595accfa","4c6ccea7","703ff7de","703ff7de","46576598","c98cc9d2","c98cc9d2","c98cc9d2","664051e3","d0dc4188","a77eef91","77228503","876af14f","64cffd1d","64cffd1d","2107aa95","2107aa95","6c565efc","4ecbbbe4","1e0584c3","cf62cd0f","53e708c1","c8d5283f","decd5b36","9ff3a7fa","9ff3a7fa","9ff3a7fa","7a638642","e19275bf","91e88660","b1b6fde5","48fca240","bf8ffb4b","bf8ffb4b","bf8ffb4b","5da65126","53dff789"],"last":"S:W-r-U-|W:c+p+O+K+e+N+j+E+v+I+f+X+J+m+Q+R+D+T+A+g+|F:,,,n+|T:Y+,d-l+,B-G-q+,M-y-o-s+,w-P-a-V-h+,C-t-x-S-u-H+,i-k-b-z-Z-F-L+|sc=10 mv=22 el=0 gd=0 dm=3 won=0 u=1 r=1 cr=1 ac=0 ar=0 an=0 tdur=22 trem=15 tx=0 ds=null ns=57025506 gm=timed vis=UgnYlqshHL|mh=8:S>W:T+A+g+:0:10:19:1|rh=1:S>W:U-r-W-:0:10:21:1|h=W>T5:g+:g+","layout":{"t":["Y","dl","BGq","Myos","wPaVh","CtxSuH","ikbzZFL"],"s":"WrUgATDRQmJXfIvEjNeKOnpc"}},{"game":10,"mode":"timed","drawMode":3,"seed":950184010,"dailySeed":20260661,"duration":53,"prefix":0,"line":null,"actions":[["tap",5,0],["stock",0,0],["drop",1105,10],["stock",0,0],["tap",15,0],["tick",0,0],["stock",0,0],["tap",51,0],["stock",0,0],["undo",0,0],["stock",0,0],["tap",29,0],["stock",0,0],["stock",0,0],["undo",0,0],["undo",0,0],["saveload",0,0],["mredo",0,0],["stock",0,0],["tap",35,0],["stock",0,0],["tap",41,0],["stock",0,0],["stock",0,0],["tap",41,0],["stock",0,0],["stock",0,0],["tick",0,0],["stock",0,0],["raw","moveCards 5 4 0 0"],["raw","dragMove 25 0 0"],["tick",0,0],["tap",49,0],["tap",15,0],["hint",0,0],["stock",0,0],["drop",111,2],["tap",15,0],["hint",0,0],["tap",21,0]],"expect":["41fb666d","4841f3d2","8eeab676","8115740c","44e552c5","2c433f06","88c8017","88c8017","79f0e92a","36f9f3d1","9831308e","9831308e","f0a6cf0f","c9cb5e6e","234ab993","2dacb61","2dacb61","2a89f4e","396895e1","396895e1","fe5589ca","fe5589ca","59e588de","38a2bba9","38a2bba9","2a2595be","e5ef6b13","3d837fa6","9d4ec470","9d4ec470","9d4ec470","74fe7a9f","74fe7a9f","74fe7a9f","74fe7a9f","5f50b622","b83fa1be","b83fa1be","b83fa1be","b83fa1be"],"last":"S:Y-C-L-i-I-t-j-Z-o-S-K-|W:c+e+E+U+R+H+B+r+k+a+Q+|F:n+,,,|T:d+P+,y-G+,X-J-F+,W-w-f-V+,T-v-u-s-p+O+,M-m-D-A-z+,q-h-N-l-b-g-x+|sc=20 mv=22 el=0 gd=0 dm=3 won=0 u=1 r=0 cr=1 ac=0 ar=0 an=0 tdur=53 trem=50 tx=0 ds=null ns=950184010 gm=timed vis=KQndPGFVpOzx|mh=16:W>F0:n+:0:10:21:0|rh=0|h=S>W:K-:K-f","layout":{"t":["d","yG","XJF","WwfV","Tvusp","MmDAzO","qhNlbgx"],"s":"YCLiItjZoSKnQakrBHPRUEec"}},{"game":12,"mode":"timed","drawMode":1,"seed":619163635,"dailySeed":20261242,"duration":31,"prefix":0,"line":null,"actions":[["tick",0,0],["hint",0,0],["drop",1105,3],["stock",0,0],["tick",0,0],["tap",35,0],["stock",0,0],["undo",0,0],["undo",0,0],["redo",0,0],["tap",20,0],["stock",0,0],["saveload",0,0],["tap",0,0],["stock",0,0],["stock",0,0],["drop",1207,2],["tap",0,0],["stock",0,0],["stock",0,0],["stock",0,0],["undo",0,0],["undo",0,0],["stock",0,0],["tick",0,0],["tap",0,0],["undo",0,0],["drop",903,6],["drop",1207,3],["tick",0,0],["stock",0,0],["undo",0,0],["undo",0,0],["saveload",0,0],["tap",27,0],["undo",0,0],["drop",903,6],["tick",0,0],["drop",1207,3],["stock",0,0]],"expect":["e500a268","e500a268","83838b53","40fb83ac","ef51a7c2","ef51a7c2","1f68deca","dd3787b3","7353f1d1","d2c504e9","d2c504e9","345242e2","345242e2","352d4ce3","4dddbceb","85a05762","b39a6465","6b0098f2","300a7e7a","6252e325","3ffccd5","7f729fa8","d3e201d2","3bb9d405","6966deec","85f6b1cb","ee1a5e1d","4aded5ef","7f5a9362","63facd25","48d68224","df88984a","83d2032","83d2032","83d2032","14b37198","d16b318e","b97672ed","bd4a294","b07bfb81"],"last":"S:G-p-X-D-Z-S-n-y-W-J-R-g-i-v-x-P-M-|W:U+L+m+F+c+Q+V+|F:,A+,,|T:s+E+,z-j+,B-N-Y+,f-d-k+,O-q-T-e-H+,h-I-u-o-w+,K-C-r-a-t-l-b+|sc=20 mv=29 el=0 gd=0 dm=1 won=0 u=1 r=0 cr=1 ac=0 ar=0 an=0 tdur=31 trem=26 tx=0 ds=null ns=619163635 gm=timed vis=MVAsEjYkHwb|mh=13:S>W:V+:0:20:28:1|rh=0|h=T3>T2:k+:k+","layout":{"t":["s","zj","BNY","fdkE","OqTeH","hIuowA","KCratlb"],"s":"GpXDZSnyWJRgivxPMVQcFmLU"}},{"game":55,"mode":"timed","drawMode":1,"seed":26088702,"dailySeed":20260145,"duration":36,"prefix":68,"line":[[0,0,-1,-1,-1,0],[0,26,-1,-1,-1,2],[0,13,-1,-1,-1,1],[0,27,-1,-1,-1,2],[0,39,-1,-1,-1,3],[0,14,-1,-1,-1,1],[2,15,6,-1,-1,1],[0,16,-1,-1,-1,1],[0,40,-1,-1,-1,3],[2,1,6,-1,-1,0],[3,-1,1,0,1,-1],[3,-1,3,0,1,-1],[3,-1,4,5,1,-1],[3,-1,4,1,1,-1],[3,-1,4,2,1,-1],[3,-1,4,5,1,-1],[2,2,4,-1,-1,0],[0,17,-1,-1,-1,1],[0,3,-1,-1,-1,0],[3,-1,2,4,2,-1],[3,-1,2,0,1,-1],[3,-1,5,2,3,-1],[3,-1,5,3,1,-1],[2,4,1,-1,-1,0],[2,5,2,-1,-1,0],[3,-1,2,6,3,-1],[3,-1,5,2,1,-1],[2,28,5,-1,-1,2],[0,29,-1,-1,-1,2],[0,30,-1,-1,-1,2],[2,31,0,-1,-1,2],[2,32,6,-1,-1,2],[2,6,0,-1,-1,0],[2,33,0,-1,-1,2],[2,7,6,-1,-1,0],[2,8,0,-1,-1,0],[3,-1,5,0,1,-1],[2,41,5,-1,-1,3],[0,42,-1,-1,-1,3],[0,43,-1,-1,-1,3],[2,44,1,-1,-1,3],[2,34,6,-1,-1,2],[2,9,6,-1,-1,0],[3,-1,3,6,2,-1],[0,10,-1,-1,-1,0],[0,35,-1,-1,-1,2],[3,-1,6,3,2,-1],[2,36,6,-1,-1,2],[2,45,6,-1,-1,3],[2,18,6,-1,-1,1],[0,46,-1,-1,-1,3],[3,-1,3,6,3,-1],[2,19,3,-1,-1,1],[2,47,6,-1,-1,3],[0,48,-1,-1,-1,3],[0,37,-1,-1,-1,2],[0,20,-1,-1,-1,1],[0,21,-1,-1,-1,1],[2,22,6,-1,-1,1],[0,23,-1,-1,-1,1],[2,38,0,-1,-1,2],[2,49,6,-1,-1,3],[2,50,4,-1,-1,3],[2,11,6,-1,-1,0],[0,12,-1,-1,-1,0],[0,24,-1,-1,-1,1],[2,51,2,-1,-1,3],[2,25,4,-1,-1,1]],"actions":[["mundo",0,0],["drop",212,6],["drop",512,12],["drop",1200,11],["drop",211,11],["raw","moveCards 6 0 2 0"],["undo",0,0],["tap",38,0],["drop",700,9],["drop",211,11],["undo",0,0],["tap",51,0],["drop",900,12],["drop",600,11],["auto",0,0],["tick",0,0],["auto",0,0],["auto",0,0],["hint",0,0],["tick",0,0],["raw","moveCards 6 5 4 0"],["end",0,0]],"expect":["35c5e83","75d1d09a","92cf88fd","f858ee61","b2a59c05","b2a59c05","beeafc8d","a721f51a","1437bf79","bbaac6fd","1900e075","40a10f4b","69247ca1","86b343ef","1a07360b","fa6cc8f6","d5dafb16","7884c3fe","7884c3fe","7884c3fe","7884c3fe","7884c3fe"],"last":"S:|W:|F:A+B+C+D+E+F+G+H+I+J+K+L+M+,N+O+P+Q+R+S+T+U+V+W+X+Y+Z+,a+b+c+d+e+f+g+h+i+j+k+l+m+,n+o+p+q+r+s+t+u+v+w+x+y+z+|T:,,,,,,|sc=1825 mv=176 el=0 gd=0 dm=1 won=1 u=1 r=0 cr=1 ac=1 ar=1 an=0 tdur=36 trem=35 tx=0 ds=null ns=26088702 gm=timed vis=MZmz|mh=170:T6>F2:m+:0:765:175:0|rh=0|h=none","layout":{"t":["I","sh","ifZ","TxWG","CFyEg","pmczvH","LStkJBP"],"s":"nXVbwuoNrQljMdqUDKYaeAOR"}},{"game":145,"mode":"dailyChallenge","drawMode":1,"seed":440324245,"dailySeed":20260728,"duration":64,"prefix":67,"line":[[0,0,-1,-1,-1,0],[0,13,-1,-1,-1,1],[0,39,-1,-1,-1,3],[0,40,-1,-1,-1,3],[0,26,-1,-1,-1,2],[0,41,-1,-1,-1,3],[0,27,-1,-1,-1,2],[0,14,-1,-1,-1,1],[0,15,-1,-1,-1,1],[0,28,-1,-1,-1,2],[3,-1,3,4,1,-1],[3,-1,2,3,1,-1],[3,-1,3,1,2,-1],[3,-1,6,3,1,-1],[2,42,6,-1,-1,3],[2,43,5,-1,-1,3],[3,-1,1,5,3,-1],[3,-1,3,1,2,-1],[3,-1,6,2,1,-1],[3,-1,6,4,1,-1],[2,44,6,-1,-1,3],[3,-1,6,5,1,-1],[0,29,-1,-1,-1,2],[2,30,3,-1,-1,2],[3,-1,4,3,3,-1],[2,1,4,-1,-1,0],[1,33,-1,6,-1,-1],[0,2,-1,-1,-1,0],[3,-1,0,1,1,-1],[1,38,-1,0,-1,-1],[3,-1,5,0,5,-1],[3,-1,2,5,1,-1],[2,45,2,-1,-1,3],[3,-1,5,0,2,-1],[2,16,5,-1,-1,1],[0,17,-1,-1,-1,1],[0,3,-1,-1,-1,0],[0,18,-1,-1,-1,1],[0,19,-1,-1,-1,1],[3,-1,4,5,1,-1],[2,31,4,-1,-1,2],[2,4,4,-1,-1,0],[2,5,0,-1,-1,0],[2,6,1,-1,-1,0],[0,7,-1,-1,-1,0],[2,32,0,-1,-1,2],[2,46,1,-1,-1,3],[2,33,6,-1,-1,2],[2,20,0,-1,-1,1],[2,21,1,-1,-1,1],[2,8,6,-1,-1,0],[0,22,-1,-1,-1,1],[0,47,-1,-1,-1,3],[2,34,0,-1,-1,2],[2,23,3,-1,-1,1],[2,48,1,-1,-1,3],[2,9,0,-1,-1,0],[2,49,2,-1,-1,3],[2,10,5,-1,-1,0],[0,11,-1,-1,-1,0],[0,35,-1,-1,-1,2],[2,36,0,-1,-1,2],[2,37,3,-1,-1,2],[2,50,5,-1,-1,3],[2,24,0,-1,-1,1],[2,12,3,-1,-1,0],[2,51,5,-1,-1,3]],"actions":[["stock",0,0],["drop",512,10],["stock",0,0],["stock",0,0],["drop",1000,7],["drop",600,12],["drop",212,10],["tick",0,0],["drop",311,12],["drop",1000,2],["tap",38,0],["drop",600,11],["drop",1100,8],["drop",212,9],["drop",700,5],["drop",900,2],["undo",0,0],["drop",800,6],["drop",600,8],["tap",24,0],["stock",0,0],["skip",0,0],["tick",0,0],["end",0,0]],"expect":["e00aabc","646b382","3f4fb266","aa20b9f7","914d3ab6","4339fdb5","3d5d259b","41393c8d","40a366ed","99d167e5","45458ed0","a532dbd5","9a022c4f","4cb3a1ef","1e38f19e","4a76e115","6df389cd","492f8b0f","dd1df01a","9f9302ac","f72e7443","708a57a4","708a57a4","708a57a4"],"last":"S:|W:|F:A+B+C+D+E+F+G+H+I+J+K+L+M+,N+O+P+Q+R+S+T+U+V+W+X+Y+Z+,a+b+c+d+e+f+g+h+i+j+k+l+m+,n+o+p+q+r+s+t+u+v+w+x+y+z+|T:,,,,,,|sc=1835 mv=182 el=1 gd=1 dm=1 won=1 u=1 r=0 cr=1 ac=1 ar=1 an=0 tdur=null trem=null tx=0 ds=20260728 ns=null gm=dailyChallenge vis=MZmz|mh=177:S>W:Z+:0:655:178:1|rh=0|h=none","layout":{"t":["G","wk","xti","eVJl","EfKBM","zyQgYr","IUsXFqu"],"s":"ahvdPoLmSjnWNCTHObDApcZR"}}];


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

  test('completing a suit +50; the last foundation card wins +1000; undo un-wins; redo keeps the one +1000', () => {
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
    assert.equal(g.score, 1240); // the restored score already holds the bonus
  });

  test('round trips gain nothing: column to column, a card off its foundation, a finished suit', () => {
    // J♠ (x) between Q♥ (L) and Q♦ (Y)
    const g = board({ t: ['Lx', 'Y'] });
    for (let i = 0; i < 3; i++) {
      assert.ok(g.moveCard(g.tableauPiles[0], g.tableauPiles[1]));
      assert.ok(g.moveCard(g.tableauPiles[1], g.tableauPiles[0]));
      assert.equal(g.score, 0);
    }
    const q = board({ t: ['m'], f: [HEARTS.slice(0, 12)] }); // Q♥ onto K♣ and home
    assert.ok(q.moveCard(q.foundationPiles[0], q.tableauPiles[0]));
    assert.equal(q.score, -10);
    assert.ok(q.moveCard(q.tableauPiles[0], q.foundationPiles[0]));
    assert.equal(q.score, 0);
    const k = board({ f: [HEARTS] }); // the King of a finished suit to an empty column and home
    assert.ok(k.moveCard(k.foundationPiles[0], k.tableauPiles[0]));
    assert.equal(k.score, -60);
    assert.ok(k.moveCard(k.tableauPiles[0], k.foundationPiles[0]));
    assert.equal(k.score, 0);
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

  test('a card already home never moves to another foundation: tap, drop, glow and model', () => {
    const g = board({ f: ['n'], w: 'a' }); // A♠ home, A♣ on the waste
    assert.equal(tapTarget(g, C('n')), null);
    assert.equal(tapCard(g, C('n')).moved, false);
    const ace = dragSequence(g.foundationPiles[0], 0);
    assert.equal(canDropSequence(ace, g.foundationPiles[1]), false);
    assert.equal(dropSequence(g, ace, g.foundationPiles[1]).moved, false);
    assert.equal(g.moveCard(g.foundationPiles[0], g.foundationPiles[1]), false);
    assert.deepEqual([g.score, g.moves, g.moveHistory.length], [0, 0, 0]);
    assert.equal(canDropSequence(dragSequence(g.wastePile, 0), g.foundationPiles[1]), true, 'from the waste it may');
    // with a red 2 on the table the tap takes it there (-10), and home again
    const h = board({ t: ['B'], f: ['n'] });
    assert.equal(pileCode(h, tapCard(h, C('n')).destination), 'T0');
    assert.equal(h.score, -10);
    assert.equal(pileCode(h, tapCard(h, C('n')).destination), 'F0');
    assert.equal(h.score, 0);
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
