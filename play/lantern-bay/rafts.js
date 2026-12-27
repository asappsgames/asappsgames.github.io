// Rafts: mirrors that lie on the water and can be moved to another mooring, so place and angle both matter. Pure, like rules.js, which calls it.
//
// In the data: rafts: [[mirror, [i, j], [i, j]], ...], the number of a mirror and its other moorings; the first mooring is where the mirror stands in `mirrors`.
// All moorings of a raft lie on one straight rope. The first mirror never floats: the tower shines straight at it and its place turns the whole puzzle.
// Moving a raft counts as one turn, however far it goes.
//
// Where every raft lies is a list of numbers, `spots`, one per raft. For every such list the bay is an ordinary puzzle without rafts, a "board"; boards are made when they are
// first asked for, by makePuzzle itself. So nothing else in the rules has to know about rafts, and any other piece (prisms, coloured panes ...) works together with them.

import { across, gardenOf, quarters } from './islands.js';

/** The puzzle with every raft at its first mooring. puzzle.fleet: { rafts: [{ mirror, places }], spots, board(spots) -> the puzzle with the rafts there } */
export function fleetOf(level, spin, makePuzzle) {
  const rafts = level.rafts.map(([mirror, ...more]) => ({ mirror, places: [level.mirrors[mirror].slice(0, 2), ...more] })), made = new Map();
  const board = (spots) => {
    const key = spots.join(); if (made.has(key)) return made.get(key);
    const mirrors = level.mirrors.map((m) => m.slice()); rafts.forEach((r, k) => { [mirrors[r.mirror][0], mirrors[r.mirror][1]] = r.places[spots[k]]; });
    const pz = makePuzzle({ ...level, rafts: undefined, mirrors }, spin); pz.fleet = { rafts, spots: spots.slice(), board, cost: (a, b) => a.reduce((n, k, i) => n + (k !== b[i] ? 1 : 0), 0) }; made.set(key, pz); return pz;
  };
  return board(rafts.map(() => 0));
}
/**
 * Rafts and turning islands in one puzzle (the festival). `spots` holds first the mooring of every raft, then the position of every island; fleet.at: how many rafts there are, so where the islands begin.
 * A raft never lies on an island. fleet.back(s, i, to): the list s with its number i as in the list `to`, and with it whatever turns along.
 */
export function fairOf(level, spin, makePuzzle) {
  const rafts = level.rafts.map(([mirror, ...more]) => ({ mirror, places: [level.mirrors[mirror].slice(0, 2), ...more] })), at = rafts.length, made = new Map(), gardens = new Map();
  const garden = (moored) => { const key = moored.join(); if (!gardens.has(key)) { const mirrors = level.mirrors.map((m) => m.slice()); rafts.forEach((r, k) => { [mirrors[r.mirror][0], mirrors[r.mirror][1]] = r.places[moored[k]]; }); gardens.set(key, gardenOf({ ...level, rafts: undefined, mirrors }, spin, makePuzzle)); } return gardens.get(key); };
  const { islands, turn: turnOnly, all } = garden(rafts.map(() => 0)).fleet, turn = (s, k, by) => [...s.slice(0, at), ...turnOnly(s.slice(at), k, by)], every = allSpots(rafts).flatMap((r) => all.map((q) => [...r, ...q]));
  const cost = (a, b) => a.reduce((n, k, i) => n + (i < at ? (k !== b[i] ? 1 : 0) : islands[i - at].lead === i - at ? quarters(k, b[i]) : 0), 0), back = (s, i, to) => (i < at ? s.map((k, j) => (j === i ? to[i] : k)) : turn(s, i - at, to[i] - s[i]));
  const board = (spots) => { const key = spots.join(); if (made.has(key)) return made.get(key); const pz = { ...garden(spots.slice(0, at)).fleet.board(spots.slice(at)) }; pz.fleet = { rafts, islands, at, spots: spots.slice(), board, turn, turnOnly, all: every, cost, back }; made.set(key, pz); return pz; };
  return board([...rafts.map(() => 0), ...islands.map(() => 0)]);
}
/** All ways to moor the rafts. */
function allSpots(rafts) { let all = [[]]; for (const r of rafts) all = all.flatMap((s) => r.places.map((_, k) => [...s, k])); return all; }

/** solve() for a puzzle with rafts or turning islands (islands.js), counted from where they lie now. Every answer also has `spots`. An answer that moves one of them for nothing is left out. */
export function solveFleet(pz, from, { most = 99, onlyBest = false }, solve, trace) {
  const { rafts, all, spots, board, cost: costs } = pz.fleet, moved = (s) => costs(spots, s), answers = []; let best = most, nodes = 0;
  for (const s of (all || allSpots(rafts)).sort((a, b) => moved(a) - moved(b))) {
    const cost = moved(s); if (cost > best) break; const here = board(s), r = solve({ ...here, fleet: null }, across(pz, here, from), { most: best - cost, onlyBest }); nodes += r.nodes;
    for (const a of r.answers) {
      if (cost && s.some((k, i) => k !== spots[i] && ((b) => trace(b, across(here, b, a.turns)))(board(pz.fleet.back ? pz.fleet.back(s, i, spots) : all ? pz.fleet.turn(s, i, spots[i] - k) : s.map((q, j) => (j === i ? spots[i] : q)))).lit === here.all)) continue;
      answers.push({ ...a, cost: a.cost + cost, spots: s }); if (onlyBest) best = Math.min(best, a.cost + cost);
    }
  }
  answers.sort((a, b) => a.cost - b.cost); return { best: answers.length ? answers[0].cost : -1, answers, nodes };
}

/** For view.js: the moorings in the world. put(i, j) -> { x, y, z, size }. row: their numbers in order along the rope, a and b: its two ends. */
export function moor(puzzle, put) {
  return (puzzle.fleet?.rafts || []).map(({ mirror, places }) => {
    const spots = places.map(([i, j]) => put(i, j)), far = spots.reduce((p, q) => (Math.hypot(q.x - spots[0].x, q.z - spots[0].z) > Math.hypot(p.x - spots[0].x, p.z - spots[0].z) ? q : p)), l = Math.hypot(far.x - spots[0].x, far.z - spots[0].z), ux = (far.x - spots[0].x) / l, uz = (far.z - spots[0].z) / l;
    spots.forEach((s) => { s.along = (s.x - spots[0].x) * ux + (s.z - spots[0].z) * uz; }); const row = spots.map((_, k) => k).sort((p, q) => spots[p].along - spots[q].along), flip = ux < 0 ? -1 : 1;            // a rope always runs from left to right
    if (flip < 0) { row.reverse(); spots.forEach((s) => { s.along *= -1; }); } return { mirror, spots, row, a: spots[row[0]], b: spots[row.at(-1)], ux: ux * flip, uz: uz * flip };
  });
}
/** How far (x, z) is from the rope of a raft. */
export function toRope({ a, b }, x, z) { const dx = b.x - a.x, dz = b.z - a.z, k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a.x - dx * k, z - a.z - dz * k); }
