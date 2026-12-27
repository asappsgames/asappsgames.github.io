// Turning islands: a round garden on the water that turns by quarters, with everything that stands on it. Pure, like rules.js, which calls it.
//
// In the data: islands: [[i, j, { mirrors: [1, 2], lamps: [0], prisms: [0], ... }], ...]: the hub (whole or half places, both the same kind), and which rows of the other lists stand on it.
// A quarter turn goes clockwise, seen from above: what stood to the right of the hub then stands towards the viewer. Mirrors turn along, by four of their steps, so against the garden they stand as before; lamps, crystals,
// panes and whirls only change their place, a shell also the way it looks. The first mirror never stands on an island: the tower shines straight at it.
//
// gears: [[a, b], ...]: the teeth of island a and island b reach into each other. Whoever turns one turns the other as well, the other way round, and pays once.
//
// Turning an island costs one turn for each quarter, the short way round. How the islands stand is a list of numbers from 0 to 3, `spots`, one for each. For every such list the bay is an ordinary puzzle without islands, a
// "board", made by makePuzzle itself when it is first asked for: the same way as with rafts (rafts.js), so trace() and solve() need not know anything, and every other piece may stand on an island.
// A mirror's position in `turns` is always the one in the world. Two boards therefore count a mirror from different starts: `from` tells one from the other.
const mod4 = (n) => ((n % 4) + 4) % 4, mod8 = (n) => ((n % 8) + 8) % 8;

/** Fewest quarters from one position of an island to another. */
export const quarters = (a, b) => { const d = mod4(b - a); return Math.min(d, 4 - d); };
/** Where a place on an island lies after q quarters. */
export const turned = ([hi, hj], i, j, q) => { let x = i - hi, y = j - hj; for (let k = mod4(q); k; k--) [x, y] = [-y, x]; return [hi + x, hj + y]; };

/** The puzzle with every island as in the data. puzzle.fleet: { islands: [{ hub, on: things on it by number, lead: the first island that turns with it, way: 1 like that one, -1 against it }], spots, board(spots), cost(a, b), turn(spots, k, by): how all stand after island k was turned by so many quarters, all: every way in which they can stand } */
export function gardenOf(level, spin, makePuzzle) {
  const made = new Map(), { islands } = level, turn = (spots, k, by) => spots.map((s, q) => (about[q].lead === about[k].lead ? mod4(s + by * about[q].way * about[k].way) : s)), board = (spots) => {
    const key = spots.join(); if (made.has(key)) return made.get(key); const l = { ...level, islands: undefined };
    islands.forEach(([hi, hj, on], k) => { for (const list in on) { if (l[list] === level[list]) l[list] = level[list].slice(); for (const n of on[list]) { const [i, j, v, ...more] = level[list][n], [x, y] = turned([hi, hj], i, j, spots[k]), look = list === 'shells' || (list === 'mirrors' && more.length); l[list][n] = [x, y, ...(list === 'mirrors' || look ? [mod8(v + (look ? 2 : 4) * spots[k])] : v === undefined ? [] : [v]), ...more]; } } });
    const pz = makePuzzle(l, spin); pz.fleet = { rafts: [], islands: about, spots: spots.slice(), board, turn, all: every, cost: (a, b) => a.reduce((n, q, k) => n + (about[k].lead === k ? quarters(q, b[k]) : 0), 0) }; made.set(key, pz); return pz;
  };
  const about = islands.map(([i, j], k) => ({ hub: [i, j], on: [], places: [0, 1, 2, 3], lead: k, way: 1 }));
  for (let again = true; again;) { again = false; for (const [a, b] of level.gears || []) for (const [p, q] of [[about[a], about[b]], [about[b], about[a]]]) if (q.lead > p.lead) { q.lead = p.lead; q.way = -p.way; again = true; } }
  let every = [islands.map(() => 0)]; about.forEach((o, k) => { if (o.lead === k) every = every.flatMap((s) => [0, 1, 2, 3].map((q) => turn(s, k, q))); }); const first = board(islands.map(() => 0));
  // the numbers that things have in the finished puzzle: found by their place, which nobody shares
  islands.forEach(([, , on], k) => { for (const list in on) for (const n of on[list]) { const [i, j] = level[list][n]; about[k].on.push(first.things.findIndex((t) => t.i === i && t.j === j)); } about[k].on.sort((a, b) => a - b); }); return first;
}
/** Positions of the mirrors in one board, told for another: a mirror on an island that has turned stands turned as well. */
export const across = (pz, to, turns) => (pz === to || !pz.fleet?.islands ? turns : turns.map((t, m) => mod8(t - pz.start[m] + to.start[m])));
