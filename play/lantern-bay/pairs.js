// Pairs: mirrors joined by a rope turn together. Pure, like rules.js, which calls it.
//
// In the data: pairs: [[a, b], [c, d, -1], ...], the numbers of two mirrors and how the rope lies. Without a third number it runs straight round both wheels and they turn the same way;
// -1 is a crossed rope, and the second one turns the other way. A fourth number is only for the eye: how deep the rope hangs (pair-look.js). A mirror may be in several pairs, then all of them turn together.
//
// Turning one mirror of a pair turns all of it and costs what the one turn costs. So the angle between the mirrors of a pair never changes, and a pair is one dial with two hands.
// To the light every mirror is a mirror like any other: only solve() (rules.js), the hands (pair-hand.js) and the rope in the picture (pair-look.js) know about pairs.
const mod8 = (n) => ((n % 8) + 8) % 8;

/** For every mirror: all that turn with it, itself first, as [mirror, 1 or -1]. Null when no mirrors are joined. */
export function matesOf({ mirrors, pairs }) {
  if (!pairs?.length) return null; const next = mirrors.map(() => []); for (const [a, b, way = 1] of pairs) { next[a].push([b, way]); next[b].push([a, way]); }
  return next.map((_, m) => { const got = [[m, 1]]; for (let i = 0; i < got.length; i++) for (const [q, way] of next[got[i][0]]) if (!got.some((g) => g[0] === q)) got.push([q, got[i][1] * way]); return got; });
}
/** Puts mirror m into position k, and what is joined to it into theirs, in the list `set`. from: positions that were right before. */
export function setAll(mates, set, from, m, k) { for (const [q, way] of mates[m]) set[q] = mod8(from[q] + way * (k - from[m])); }
