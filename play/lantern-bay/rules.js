// The puzzle rules of Lantern Bay. Pure: no three.js, no browser. The game, the maker and the tests all use this file.
//
// A puzzle lives on whole-number places [i, j]: i to the right, j towards the viewer. Light runs in eight directions,
// 0 = right, 2 = towards the viewer, 4 = left, 6 = away, always an eighth of a circle apart.
// A mirror has eight positions. One step on turns the mirror by a sixteenth and so the light that leaves it by an eighth.
// Light goes through a lamp (and wakes it), bounces off a mirror, and leaves a prism in two halves.
//
// Colour: light is plain, or it carries one dye. A pane gives the light its own dye, whatever it had before. A lamp that wishes for nothing wakes in any light.
// A lamp that wishes for a colour collects the dyes that reach it and wakes when they are exactly the ones it wishes for, so two beams can mix a colour
// that no pane has. Plain light does not disturb it. In the data a dye is a bit (1 rose, 2 green, 4 blue) and a wish is their sum: 5 is violet.
//
// Twin shells: light that goes into the mouth of a shell (from in front, or one step from the side) comes out of its twin, in the direction the twin looks, and it works both ways. On the outside of a shell light ends.
// In the data: shells: [[i, j, look, pair]] stand still; a row of `mirrors` with a fourth number, [i, j, look, pair], is a shell that the player turns: its position is the direction it looks. It always stands behind the real mirrors in the list.
// Light may run in a circle through shells: trace and solve follow every ray once for each direction and colour in which it arrives somewhere, so they always come to an end.
//
// How the places become a bay (where they stand, how large, seen from where) is the job of view.js.

import { fairOf, fleetOf, solveFleet } from './rafts.js';
import { matesOf, setAll } from './pairs.js';
import { across, gardenOf, quarters } from './islands.js';

export const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const mod8 = (n) => ((n % 8) + 8) % 8;
/** Fewest steps from one mirror position to another, either way round. */
export const steps = (a, b) => { const d = mod8(b - a); return Math.min(d, 8 - d); };

/** Things that stop light and never turn: list in the level data -> kind. A row in such a list is [i, j] or [i, j, value]. New bays add their kinds here and in LEAVE. */
const FIXED = { prisms: 'prism', panes: 'pane', gates: 'gate', lenses: 'lens', shells: 'shell' };
/** Which directions leave each kind of thing when light arrives in direction d. turn: position of a mirror. value: third number of its row. Lamps are not here: light passes them. Nor are shells, for their light leaves from somewhere else: see through. */
const LEAVE = {
  mirror: (d, turn) => [mod8(turn - d + 4)],        // edge-on (turn = 2d + 4) this gives d itself: the light passes by
  prism: (d) => [mod8(d + 1), mod8(d - 1)],
  pane: (d) => [d],                                 // straight on, with a new colour: see dyeOf
  lens: (d, turn, value) => [mod8(d + value)],      // a glass ball with a whirl in it takes the light round by one step: value 1 or -1
  gate: (d) => [d],                                 // straight on, but only while the lamp with the number `value` burns: see release
};
/** The direction shell t looks. set: positions of everything that turns. */
const lookOf = (pz, set, t) => (t < pz.mirrors ? set[t] : pz.things[t].value);
/** Does light in direction d get into the mouth of a shell that looks this way? */
export const enters = (d, look) => { const a = mod8(d - look); return a > 2 && a < 6; };
/** Directions in which the light that arrives at thing t goes on. It leaves from pz.twin[t]: for a shell that is its twin, for everything else the thing itself. */
export const through = (pz, t, d, set) => (pz.things[t].kind !== 'shell' ? LEAVE[pz.things[t].kind](d, set[t], pz.things[t].value) : enters(d, lookOf(pz, set, t)) ? [lookOf(pz, set, pz.twin[t])] : []);
/** Light on its way carries a number: 0 plain, 1 rose, 2 green, 3 blue. After a pane it is the one of the pane. */
const dyeOf = (t, dye) => (t.kind === 'pane' ? 1 + Math.log2(t.value) : dye);
/** got: what has reached the lamps, four bits for each (plain, rose, green, blue). -> the lamps that are awake, as bits. */
export function awake(pz, got) { let lit = 0; for (let l = 0; l < pz.lamps; l++) { const g = got >> l * 4 & 15; if (pz.wants[l] ? g >> 1 === pz.wants[l] : g) lit |= 1 << l; } return lit; }

/**
 * Level data -> puzzle. Things are numbered: mirrors first, then the fixed ones, then lamps.
 * The light comes to the first mirror along direction 2.
 * `spin` turns everything behind the first mirror by eighths (a wide screen shows the same puzzle turned round):
 * the first mirror then stands `spin` steps further back, and everything else stays the same puzzle.
 */
export function makePuzzle(level, spin = 0) {
  if (level.rafts && level.islands) return fairOf(level, spin, makePuzzle);           // both in one puzzle: see rafts.js
  if (level.rafts) return fleetOf(level, spin, makePuzzle);                           // mirrors that can lie at several places: see rafts.js
  if (level.islands) return gardenOf(level, spin, makePuzzle);                        // round gardens that turn by quarters: see islands.js
  const things = [];
  level.mirrors.forEach(([i, j, start, pair], n) => things.push({ kind: pair === undefined ? 'mirror' : 'shell', i, j, start: mod8(start - (n ? 0 : spin)), pair }));
  for (const list in FIXED) (level[list] || []).forEach(([i, j, value, pair]) => things.push({ kind: FIXED[list], i, j, value, pair }));
  level.lamps.forEach(([i, j, value]) => things.push({ kind: 'lamp', i, j, value }));
  const mirrors = level.mirrors.length, lamps = level.lamps.length, firstLamp = things.length - lamps, n = things.length;
  // For every thing and direction: which lamps the light passes, and what stops it (-1: nothing, it runs out to sea).
  const wakes = new Int32Array(n * 8), hits = new Int32Array(n * 8).fill(-1);
  for (let a = 0; a < n; a++) for (let d = 0; d < 8; d++) {
    const on = [];
    for (let b = 0; b < n; b++) { const k = b === a ? 0 : along(things[a], things[b], d); if (k > 0) on.push([k, b]); }
    on.sort((p, q) => p[0] - q[0]);
    for (const [, b] of on) { if (b >= firstLamp) wakes[a * 8 + d] |= 1 << (b - firstLamp); else { hits[a * 8 + d] = b; break; } }
  }
  const twin = things.map((t, a) => (t.kind === 'shell' ? things.findIndex((q, b) => b !== a && q.kind === 'shell' && q.pair === t.pair) : a)); if (twin.includes(-1)) throw new Error('a shell without a twin');
  return { things, twin, mirrors, lamps, firstLamp, mates: matesOf(level), pairs: level.pairs || [], into: mod8(2 - spin), all: (1 << lamps) - 1, start: things.slice(0, mirrors).map((t) => t.start), wakes, hits,
    wants: things.slice(firstLamp).map((t) => t.value || 0), gives: wakes.map((w) => (w & 1) | (w & 2) << 3 | (w & 4) << 6 | (w & 8) << 9) };       // gives: the same as wakes, with four bits for each lamp
}
/** Steps from a to b along direction d, or 0 when b does not lie on that line. */
function along(a, b, d) {
  const x = b.i - a.i, y = b.j - a.j, [dx, dy] = DIRS[d], k = dx ? x * dx : y * dy;
  return k > 0 && x === dx * k && y === dy * k ? k : 0;
}

/** Directions in which light that arrives at thing t in direction d leaves it again, with the mirror in position `turn`. */
export const leaving = (pz, t, d, turn) => LEAVE[pz.things[t].kind](d, turn, pz.things[t].value);

const shut = (pz, t, got) => pz.things[t].kind === 'gate' && !(awake(pz, got) >> pz.things[t].value & 1);
/** Light that waits at gates (held) goes on as soon as the lamps of the gates burn. More light never shuts a gate, so the order does not matter; a gate whose lamp is lit only through itself stays shut. */
function release(pz, held, todo, got) { for (let i = held.length - 3; i >= 0; i -= 3) if (!shut(pz, held[i], got)) todo.push(...held.splice(i, 3)); return todo.length > 0; }

/** Follow the light. turns: position of every mirror. -> { lit: lamps as bits, got: what reached them (see awake), used: mirrors as bits, rays: [[thing, direction, hit, dye]] } */
export function trace(pz, turns) {
  let got = 0, used = 0; const seen = new Uint8Array(pz.things.length * 32), todo = [0, pz.into, 0], rays = [], held = [];
  while (todo.length || release(pz, held, todo, got)) {
    const c = todo.pop(), d = todo.pop(), t = todo.pop(), key = (t * 8 + d) * 4 + c, dye = dyeOf(pz.things[t], c); if (seen[key]) continue; if (shut(pz, t, got)) { held.push(t, d, c); continue; } seen[key] = 1; const e = pz.twin[t];
    if (t < pz.mirrors) used |= 1 << t;
    for (const o of through(pz, t, d, turns)) { const k = e * 8 + o; if (e < pz.mirrors) used |= 1 << e; got |= pz.gives[k] << dye; rays.push([e, o, pz.hits[k], dye]); if (pz.hits[k] >= 0) todo.push(pz.hits[k], o, dye); }
  }
  return { lit: awake(pz, got), got, used, rays };
}

/**
 * Every way to light all lamps, found by letting the light run and turning a mirror only when it gets there.
 * Mirrors that the light never meets stay as they are, so the cost of each answer is exact.
 * from: positions to count from. most: ignore answers that cost more. -> { best, answers: [{ cost, turns, used }], nodes } cheapest first
 */
export function solve(pz, from = pz.start, { most = 99, onlyBest = false } = {}) {
  if (pz.fleet) return solveFleet(pz, from, { most, onlyBest }, solve, trace);
  const answers = [], set = new Int8Array(pz.mirrors).fill(-1); let best = most, nodes = 0;
  const order = pz.start.map((_, m) => Array.from({ length: 8 }, (_, k) => k).sort((a, b) => steps(from[m], a) - steps(from[m], b)));
  (function run(todo, seen, got, cost, held) {
    nodes++; todo = todo.slice(); seen = seen.slice(); held = held.slice();
    while (todo.length || release(pz, held, todo, got)) {
      const c = todo.pop(), d = todo.pop(), t = todo.pop(), key = (t * 8 + d) * 4 + c, dye = dyeOf(pz.things[t], c); if (seen[key]) continue; if (shut(pz, t, got)) { held.push(t, d, c); continue; }
      const e = pz.twin[t], m = t < pz.mirrors && set[t] < 0 ? t : e !== t && e < pz.mirrors && set[e] < 0 && enters(d, lookOf(pz, set, t)) ? e : -1;
      if (m >= 0) {                                                               // the light meets this mirror for the first time (or wants to leave by a twin shell that nobody has turned yet): try all eight positions
        for (const k of order[m]) { const sum = cost + steps(from[m], k); if (sum > best) break; if (pz.mates) setAll(pz.mates, set, from, m, k); else set[m] = k; run([...todo, t, d, c], seen, got, sum, held); }
        if (pz.mates) for (const [q] of pz.mates[m]) set[q] = -1; else set[m] = -1; return;
      }
      seen[key] = 1;
      for (const o of through(pz, t, d, set)) { const k = e * 8 + o; got |= pz.gives[k] << dye; if (pz.hits[k] >= 0) todo.push(pz.hits[k], o, dye); }
    }
    if (awake(pz, got) !== pz.all) return;
    let used = 0; const turns = from.slice(); for (let m = 0; m < pz.mirrors; m++) if (set[m] >= 0) { if (!pz.mates || pz.things[m].kind === 'shell' || seen.subarray(m * 32, m * 32 + 32).includes(1)) used |= 1 << m; turns[m] = set[m]; }              // a mirror that only turns along is not used
    answers.push({ cost, turns, used }); if (onlyBest) best = Math.min(best, cost);
  })([0, pz.into, 0], new Uint8Array(pz.things.length * 32), 0, 0, []);
  answers.sort((a, b) => a.cost - b.cost);
  return { best: answers.length ? answers[0].cost : -1, answers, nodes };
}

const goals = new WeakMap();
/** The answer with the fewest turns from the START of the puzzle, for every mirror and raft: { turns, spots, pz }. The number that counts is measured from there, so every hint leads there, wherever somebody has wandered. */
export function goalOf(pz) {
  const first = pz.fleet ? pz.fleet.board(pz.fleet.spots.map(() => 0)) : pz; let g = goals.get(first); if (!g) { const a = solve(first, first.start, { onlyBest: true }).answers[0]; g = a ? { turns: a.turns, spots: a.spots, pz: a.spots ? first.fleet.board(a.spots) : first } : null; goals.set(first, g); } return g;
}
/**
 * The next thing to do from here, or null when nothing is left. -> { mirror, turn, left } or, for a raft, { mirror, raft, spot, turn, left }, or, for a turning island, { island, spot, left }. left: how many turns it still takes.
 * First along the way of the light, a raft's place before its angle; then mirrors that somebody has turned although nobody needs them. But nothing that would light the last lamp while such a mirror still stands wrong:
 * the puzzle would be over, with more turns than it takes.
 */
export function advice(pz, turns) {
  const goal = goalOf(pz); if (!goal) return null; const { rafts = [], islands = [], spots = [], at = 0, board } = pz.fleet || {}, way = wayOf(goal.pz, goal.turns), aim = across(goal.pz, pz, goal.turns), list = [], done = new Set();          // aim: how the mirrors have to stand, told for the islands as they stand now
  const raft = (k) => { if (goal.spots[k] !== spots[k]) list.push({ mirror: rafts[k].mirror, raft: k, spot: goal.spots[k], turn: aim[rafts[k].mirror], cost: 1 }); };
  const mirror = (m) => { if (aim[m] === turns[m] || done.has(m)) return; for (const [q] of pz.mates?.[m] || [[m]]) done.add(q); list.push({ mirror: m, turn: aim[m], cost: steps(turns[m], aim[m]) }); };
  islands.forEach((o, k) => { if (o.lead === k && goal.spots[at + k] !== spots[at + k]) list.push({ island: k, spot: goal.spots[at + k], cost: quarters(spots[at + k], goal.spots[at + k]) }); });
  rafts.forEach((r, k) => { if (!way.includes(r.mirror)) raft(k); });                 // one that lies in the way of the light
  for (const m of way) { const k = rafts.findIndex((r) => r.mirror === m); if (k >= 0) raft(k); mirror(m); } turns.forEach((_, m) => mirror(m));
  if (!list.length) return null; const left = list.reduce((n, a) => n + a.cost, 0);
  const ends = (a) => { if (a.island !== undefined) { const on = board(pz.fleet.turn(spots, a.island, a.spot - spots[at + a.island])); return trace(on, across(pz, on, turns)).lit === on.all; } let on = pz; const t = turns.slice(); if (a.raft === undefined) { if (pz.mates) setAll(pz.mates, t, turns, a.mirror, a.turn); else t[a.mirror] = a.turn; } else on = board(spots.map((s, k) => (k === a.raft ? a.spot : s))); return trace(on, t).lit === on.all; };
  const next = (list.length > 1 && list.find((a) => !ends(a))) || list[0]; return { ...next, cost: undefined, left };
}
/** Mirrors in the order in which the light reaches them, and shells also where it only comes out. */
export function wayOf(pz, turns) { const way = [0]; for (const [from, , hit] of trace(pz, turns).rays) for (const q of [from, hit]) if (q >= 0 && q < pz.mirrors && !way.includes(q)) way.push(q); return way; }

/**
 * The number of turns that counts: how far the mirrors stand from where the puzzle began, the short way round, however often somebody tried in between.
 * Joined mirrors count once, a raft that lies at another mooring counts one, an island one for each quarter. For every answer of solve(pz) this is its cost, so it can never be less than `best` when all lamps burn.
 */
export const turnsOf = (pz, turns) => turns.reduce((n, k, m) => n + (pz.mates?.[m].some(([q]) => q < m) ? 0 : steps(pz.start[m], k)), pz.fleet ? pz.fleet.cost(pz.fleet.spots.map(() => 0), pz.fleet.spots) : 0);

/** 3 for the fewest possible turns, 2 for up to three more, 1 for any answer. Each hint costs a star, never the last. */
export const starsFor = (turns, best, hints = 0) => Math.max(1, (turns <= best ? 3 : turns <= best + 3 ? 2 : 1) - hints);

// ───────────────────────── the daily puzzle ─────────────────────────
// The list starts on Friday 1 January 2027 and has whole weeks, so Monday stays easy and Sunday hard however often it runs round.
export const DAILY = { first: '2027-01-01', count: 1106, part: 79 };             // part: puzzles per file
/** '2027-01-01' -> place in the list. Earlier dates count back from the end. */
export function dailyIndex(date) {
  const day = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5), n = day(date) - day(DAILY.first);
  if (!Number.isFinite(n)) throw new Error('not a date: ' + date);
  return ((n % DAILY.count) + DAILY.count) % DAILY.count;
}
/** 0 = Monday ... 6 = Sunday, for a place in the list. */
export const weekday = (index) => (index + 4) % 7;
