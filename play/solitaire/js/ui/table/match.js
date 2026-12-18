/**
 * Card identity across renders. Spider deals two decks, so the same id can
 * lie on the table up to eight times; the table must still fly the card that
 * really moved (the app compares by identity, `identical()`, for this).
 *
 * 1. In every pile the cards both renders share at the bottom stay put (a
 *    card turning over keeps its place).
 * 2. What is left over leaves and arrives. Each arriving card takes a leaving
 *    card with the same id: the drag's origin first (`hint`), then the
 *    nearest by where it lay.
 */

/**
 * @param {Map<string, {key:any,id:number}[]>} prev cards per pile ref, bottom → top
 * @param {{ref:string, cards:{id:number}[]}[]} piles the new view model's piles
 * @param {(key:any) => {x:number,y:number}} wasAt where a previous card lay
 * @param {(ref:string, index:number) => {x:number,y:number}} willBe where a new slot is
 * @param {{ref:string,index:number}|null} [hint] origin of a drop
 * @returns {{at: Map<string, any>, gone: any[]}} at: `${ref}:${index}` → previous
 *   key (missing = a new card), gone: keys no slot took
 */
export function matchCards(prev, piles, wasAt, willBe, hint) {
  const at = new Map();
  const leaving = new Map(); // id → [{key, ref, index}]
  const arriving = [];       // {ref, index, id}
  const seen = new Set();
  for (const p of piles) {
    const old = prev.get(p.ref) || [];
    seen.add(p.ref);
    let k = 0;
    while (k < old.length && k < p.cards.length && old[k].id === p.cards[k].id) {
      at.set(`${p.ref}:${k}`, old[k].key);
      k++;
    }
    for (let i = k; i < old.length; i++) push(leaving, old[i].id, { key: old[i].key, ref: p.ref, index: i });
    for (let i = k; i < p.cards.length; i++) arriving.push({ ref: p.ref, index: i, id: p.cards[i].id });
  }
  for (const [ref, old] of prev) {
    if (seen.has(ref)) continue;
    old.forEach((c, i) => push(leaving, c.id, { key: c.key, ref, index: i }));
  }

  // every same-id (arrival, departure) pair, cheapest first
  const pairs = [];
  for (const a of arriving) {
    const cands = leaving.get(a.id);
    if (!cands) continue;
    const to = willBe(a.ref, a.index);
    for (const c of cands) {
      const from = wasAt(c.key);
      let cost = Math.hypot(to.x - from.x, to.y - from.y);
      if (hint && c.ref === hint.ref && c.index >= hint.index) cost -= 1e6;
      pairs.push({ a, c, cost });
    }
  }
  pairs.sort((p, q) => p.cost - q.cost);
  const took = new Set();
  const placed = new Set();
  for (const { a, c } of pairs) {
    if (took.has(c.key) || placed.has(a)) continue;
    took.add(c.key);
    placed.add(a);
    at.set(`${a.ref}:${a.index}`, c.key);
  }
  const gone = [];
  for (const list of leaving.values()) for (const c of list) if (!took.has(c.key)) gone.push(c.key);
  return { at, gone };
}

function push(map, k, v) {
  const list = map.get(k);
  if (list) list.push(v); else map.set(k, [v]);
}
