// Joined mirrors (pairs.js) in the player's hands: whatever turns one of them turns the others in the same moment, also in the middle of a pull. game.js owns one of these and asks it at a few places;
// in a puzzle without pairs it does nothing. The rope belongs to the bay: pair-look.js draws it from the angles of the mirrors, so it can never disagree with them.
import { steps } from './rules.js';

export function makePairHand(game) {
  let groups = [];                                                                  // all mirrors that turn together: [{ m, way }], way against the first of the list
  const mates = (i) => game.lay?.puzzle.mates?.[i].slice(1) || [], pan = (m) => game.pan(m.x, m.y, m.z);

  /** A puzzle was put in its place. */
  function arrange() {
    const { mates: all } = game.lay.puzzle, { bay } = game.place; groups = []; bay.ropes = game.lay.puzzle.pairs.map(([a, b, way = 1]) => ({ a: bay.mirrors[a], b: bay.mirrors[b], way, pluck: 0 })); if (!all) return;
    all.forEach((list, i) => { if (list.length > 1 && list.every(([q]) => q >= i)) groups.push(list.map(([q, way]) => ({ m: bay.mirrors[q], way }))); }); for (const g of groups) for (const { m } of g) { m.joined = g; m.base = m.goal; m.led = false; }
  }
  /** Mirror i was turned by some steps (it is done already): the others follow. */
  function turn(i, by) {
    const { place: { bay, wish }, turns } = game; for (const [q, way] of mates(i)) {
      const m = bay.mirrors[q]; turns[q] = (turns[q] + way * by + 16) % 8; game.point(m, q, m.led ? 0 : way * by); m.led = false; m.liftV += 2.2; m.touch = Math.max(m.touch, 0.75);
      if (wish.mirror === m) wish.left = Math.min(wish.left, steps((turns[q] - m.spin + 8) % 8, wish.turn) ? 99 : 0.15); game.learned('pair', way < 0 ? 'cross' : 'pair');
    }
    const r = bay.ropes.filter((p) => p.a.n === i || p.b.n === i); for (const p of r) p.pluck = 1; if (r.length) game.sound.play('belt', { volume: 0.34, rate: 0.95 + 0.1 * game.ear(), pan: pan(bay.mirrors[i]) });
  }
  /** Every frame, before the mirrors move: while one is held in the hand, the others keep step with it. */
  function follow() {
    for (const g of groups) {
      const lead = g.find((q) => q.m.held && !q.m.led), near = g.some((q) => q.m.hover === 1 || q.m.chosen === 1);
      for (const q of g) {
        const { m } = q; if (near && !m.hover && !m.chosen) m.hover = 0.6; else if (!near && m.hover === 0.6) m.hover = 0;                                       // what one points at shows its mate too
        if (lead && q !== lead) { m.led = m.held = true; m.goal = m.base + q.way * lead.way * (lead.m.goal - lead.m.base); } else if (m.led) { m.led = false; game.point(m, m.n, 0); } else if (!m.held) m.base = m.goal;
      }
    }
  }
  return { arrange, turn, follow, get count() { return groups.length; } };
}
