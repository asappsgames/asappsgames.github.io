// Turning islands (islands.js) in the player's hands, and how they swing round: a heavy round garden on a cogwheel. It answers the same calls as raft-hand.js, and game.js asks whichever of the two the puzzle needs.
//
// A tap on the garden turns it by a quarter, clockwise; the right mouse button turns it back; a pull takes its rim along and lets it fall into the nearest quarter. What stands on it can be tapped as everywhere else.
// Keys: Enter or Space turns the garden on which the chosen mirror stands.
import { across, quarters } from './islands.js';
import { makeIslandLook } from './island-look.js';
import { fromScreen, mirrorAngle, offThing, touchArea } from './view.js';
import { TAU, clamp, damp } from './tools.js';

const QUARTER = TAU / 4, STIFF = 30, DRAG = 9.2, mod4 = (n) => ((n % 4) + 4) % 4, mod8 = (n) => ((n % 8) + 8) % 8, short = (n) => (mod4(n) > 2 ? mod4(n) - 4 : mod4(n));
/** How high the ground of a garden lies above the water. */
export const TURF = 0.9;
/** When a garden shows for the first time that it can be turned, in seconds; the second one after the first. */
const NUDGE = (k) => 1.0 + 1.1 * k;

export function makeGardenHand(game) {
  let isles = [], spots = [], grab = null, look = null, owner = null;
  // Two gardens that are geared swing with the same spring, so their teeth stay in each other.
  const playing = () => game.phase === 'play', pan = (o) => game.pan(o.x, 1, o.z), onBoard = () => game.board('islands', spots), first = () => game.lay.puzzle.fleet.at || 0;          // first: where the gardens begin in the list of everything that moves (rafts come before them)

  /** Puts everything on the garden where it belongs at this moment. dphi: how far it has turned since the last time; the mirrors turn along. lean: what is still missing until it stands (game.js, point). */
  function carry(g, dphi) {
    const { bay, U } = game.place, { o } = g, c = Math.cos(g.phi), s = Math.sin(g.phi); o.on.forEach((n, i) => {
      const t = bay.things[n], [a, b] = o.off[i]; t.x = o.x + a * c - b * s; t.z = o.z + a * s + b * c; t.size = game.lay.sizeOf(t.z) * (t.kind === 'lamp' ? 0.96 : 1); if (t.kind === 'lamp') U.uLampPos.value[t.n].set(t.x, t.y, t.z); const part = t.kind === 'shell' ? 0.5 : 1; if (n < game.lay.puzzle.mirrors) { t.goal += dphi * part; t.angle += dphi * part; t.lean = (g.phi - g.goal) * part; } else if (t.kind === 'shell') t.angle = mirrorAngle(game.lay, t.value) + g.phi / 2;          // the angle of a shell is half of the way it looks (view.js)
    });
  }
  /** The angle at which it stands with `spot`, the one nearest to where it is now. */
  const nearest = (g) => g.spot * QUARTER + TAU * Math.round((g.phi - g.spot * QUARTER) / TAU), still = (g) => { g.phi = g.goal = g.spot * QUARTER; g.v = 0; g.still = true; g.hint = null; };
  /** A puzzle was put on the water. anew: a different one, so all gardens stand as at the beginning; else they stay as they are (the screen was turned). */
  function arrange(anew) {
    release(); const { lay, place } = game, list = lay.islands || []; if (anew || spots.length !== list.length) spots = list.map(() => 0); if (owner !== place) { owner = place; look = null; }
    isles = place.bay.isles = list.map((o, k) => ({ k, o, spot: spots[k], phi: spots[k] * QUARTER, goal: spots[k] * QUARTER, v: 0, still: true, held: false, hover: 0, hovered: false, touch: 0, dip: 0, dipV: 0, known: false, wave: NUDGE(k), nod: -1, sway: 0, hint: null, mark: { x: o.x, y: TURF + 0.75 * o.rim / 1.5, z: o.z, size: o.rim / 1.5, kind: 'hub', n: -1, sway: 0, touch: 0 } }));
    if (isles.length) { look ||= makeIslandLook(place); onBoard(); for (const g of isles) carry(g, 0); } look?.arrange(isles);
  }
  /** Back to the start of the puzzle. */
  function reset() { release(); if (!isles.length) return; spots = spots.map(() => 0); onBoard(); for (const g of isles) { g.spot = 0; still(g); g.dipV -= 1; g.wave = NUDGE(g.k); carry(g, 0); } }
  /** The gardens stand as somebody has left them (game.state.memory). */
  function recall(list) { if (!isles.length) return; spots = isles.map((g) => mod4(list[g.k] | 0)); onBoard(); for (const g of isles) { g.spot = spots[g.k]; still(g); g.known ||= g.spot > 0; carry(g, 0); } }

  /** All gardens whose teeth reach into those of this one, itself first, each with the way it turns. */
  const geared = (g) => { const { islands } = game.lay.puzzle.fleet, me = islands[g.k]; return [g, ...isles.filter((q) => q !== g && islands[q.k].lead === me.lead)].map((q) => [q, islands[q.k].way * me.way]); };
  /** Turns a garden by some quarters. free: it does not count (undo). */
  function send(g, by, free = false) {
    const all = geared(g); for (const [q] of all) { q.held = false; q.still = false; q.v = clamp(q.v, -5, 5); } if (!by) { for (const [q] of all) { q.goal = nearest(q); carry(q, 0); } return; } const from = g.spot, pz = game.lay.puzzle, { turns } = game, cost = quarters(0, by);
    spots = (pz.fleet.turnOnly || pz.fleet.turn)(spots, g.k, by); onBoard(); across(pz, game.lay.puzzle, turns.slice()).forEach((k, m) => { turns[m] = mod8(k); });
    for (const [q, way] of all) { q.spot = spots[q.k]; q.goal += way * by * QUARTER; carry(q, 0); if (q.hint === q.spot) q.hint = null; q.dipV -= 1.1; q.touch = q === g ? 1 : 0.6; const { fx } = game.place; fx.ripple(q.o.x, q.o.z, 0.55, q.o.rim, 1.8, 2.8); fx.ripple(q.o.x, q.o.z, 0.35, q.o.rim, 1.4, 2.8, 0.2); }
    if (free) game.state.taps -= cost; else { game.history.push({ i: g.o.on[0], raft: first() + g.k, from, cost, by }); game.state.taps += cost; }
    game.sound.play('ratchet', { volume: 0.55, rate: 0.62 + 0.05 * game.ear(), pan: pan(g.o) }); game.sound.play('push', { volume: 0.34, rate: 0.72, pan: pan(g.o) }); if (all.length > 1) game.sound.play('ratchet', { volume: 0.35, rate: 0.5, delay: 0.09, pan: pan(all[1][0].o) });
    if (!free) game.learned('island', ...(all.length > 1 ? ['gear'] : [])); game.count();
  }
  function move(k, spot) { const g = isles[k]; if (!g || !playing()) return; g.known = true; send(g, short(spot - g.spot)); }
  /** Takes back a move from the history. -> true if it was one of ours */
  function undo(h) { if (h.raft === undefined) return false; const g = isles[h.raft - first()]; send(g, h.by ? -h.by : short(h.from - g.spot), true); return true; }
  /** The garden that a hint means keeps two arrows of light round its rim until it stands right. -> is it the same hint as before? */
  function hint(a) { const g = isles[a.island], again = g.hint === a.spot; g.hint = a.spot; return again; }
  /** What the spark of a hint flies to. back: the short way is to turn it back. */
  const target = (a) => { const g = isles[a.island]; g.mark.back = short(a.spot - g.spot) < 0; return g.mark; };

  // ───────────────────────── hands ─────────────────────────
  /** Where the pointer touches the ground of the gardens: [x, z]. */
  function ground(e) { const { eye } = game, [x, y, z] = fromScreen(eye, e.px, e.py, 1), k = (TURF - eye.y) / (y - eye.y); return k > 0 ? [eye.x + (x - eye.x) * k, eye.z + (z - eye.z) * k] : [1e6, 1e6]; }
  function under(e) {
    const { bay } = game.place, [x, z] = ground(e), g = isles.find((q) => Math.hypot(x - q.o.x, z - q.o.z) < q.o.rim * 1.04); if (!g) return null;
    return bay.things.some((t) => offThing(touchArea(game.eye, t), e.px, e.py) < (t.i < game.lay.puzzle.mirrors ? 2 : -4)) ? null : g;                // on the ground of a garden a thing is only as large as it looks: with the room that fingers get elsewhere a small phone would leave no ground at all
  }
  const angle = (g, e) => { const [x, z] = ground(e); return Math.atan2(z - g.o.z, x - g.o.x); };
  /** -> true when the event was for a garden and nobody else needs to look at it. */
  function pointer(e) {
    if (!isles.length || !playing()) return false; const mouse = e.kind === 'mouse';
    if (e.type === 'hover' && !grab) { const g = under(e); for (const q of isles) q.hovered = q === g; if (!g) return false; game.hover(null); game.cursor('pointer'); return true; }
    if (e.type === 'leave') { for (const q of isles) q.hovered = false; return false; }
    if (e.type === 'down') {
      if (grab || game.busy()) return !!grab; const g = under(e); if (!g || e.button === 1) return false; game.select(-1); if (e.button === 2) { g.known = true; send(g, -1); return true; }
      grab = { id: e.id, g, m: game.place.bay.things[g.o.on[0]], x: e.px, y: e.py, last: 0, sum: 0, from: g.goal, moved: false, notch: 0 }; g.touch = Math.max(g.touch, 0.6); g.dipV -= 0.5; return true;
    }
    if (!grab || e.id !== grab.id) return !!grab && e.type !== 'hover'; const { g } = grab;
    if (e.type === 'move') {
      if (!grab.moved) { if (Math.hypot(e.px - grab.x, e.py - grab.y) < 9) return true; grab.moved = g.known = g.held = true; g.still = false; grab.last = angle(g, e); if (mouse) game.cursor('grabbing'); }
      const a = angle(g, e), d = a - grab.last; grab.last = a; grab.sum += d - TAU * Math.round(d / TAU); g.goal = grab.from + grab.sum; for (const [q, way] of geared(g).slice(1)) { q.held = true; q.still = false; q.goal = q.spot * QUARTER + way * grab.sum; } const n = Math.round(grab.sum / (QUARTER / 4)); if (n !== grab.notch) { grab.notch = n; game.sound.play('ratchet', { volume: 0.20, rate: 0.95 + 0.06 * game.ear(), pan: pan(g.o) }); } return true;
    }
    if (e.type === 'up') { const { sum, moved, from } = grab; grab = null; if (!moved) { for (const [q] of geared(g)) q.known = true; send(g, 1); } else { g.goal = from; for (const [q] of geared(g).slice(1)) q.goal = q.spot * QUARTER; send(g, short(Math.round(sum / QUARTER + Math.sign(sum) * 0.28))); for (const [q] of geared(g)) { q.goal = nearest(q); carry(q, 0); } } if (mouse) game.cursor('pointer'); }          // a pull of a third of a quarter is meant as a whole one; several times round is no turn at all
    return true;
  }
  function release() { if (!grab) return; const { g, moved, from } = grab; grab = null; if (moved) { g.goal = from; for (const [q] of geared(g).slice(1)) q.goal = q.spot * QUARTER; send(g, 0); } }
  /** -> true if the key was for a garden. */
  function key(name) { const m = game.place.bay.mirrors[game.state.selected], g = m && isles.find((q) => q.o.on.includes(m.i)); if (!g || !/action|enter/.test(name)) return false; g.known = true; send(g, 1); return true; }

  // ───────────────────────── every frame ─────────────────────────
  function update(dt) {
    if (dt <= 0) return; for (const g of isles) {
      const was = g.phi; if (!g.known && playing() && (g.wave -= dt) < 0) { g.wave = 14; g.nod = 0; } if (g.nod >= 0) { g.nod += dt / 1.3; g.sway = 0.09 * Math.sin(Math.PI * clamp(g.nod)) ** 2; if (g.nod >= 1) { g.nod = -1; g.sway = 0; } }                                     // nobody has turned it yet: it moves a little on its cogs and back
      if (g.held) { g.phi = damp(g.phi, g.goal, 18, dt); g.v = (g.phi - was) / dt; carry(g, g.phi - was); }
      else if (!g.still) {
        const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { g.v += ((g.goal - g.phi) * STIFF - g.v * DRAG) * h; g.phi += g.v * h; }
        if (Math.abs(g.goal - g.phi) < 0.004 && Math.abs(g.v) < 0.03) { g.phi = g.goal; carry(g, g.phi - was); still(g); for (const i of g.o.on) if (i < game.lay.puzzle.mirrors) game.place.bay.things[i].lean = 0; g.dipV -= 0.5; game.sound.play('dock', { volume: 0.36, rate: 0.72, pan: pan(g.o) }); game.place.fx.ripple(g.o.x, g.o.z, 0.32, g.o.rim, 1.4, 2.2); } else carry(g, g.phi - was);
      }
      g.hover = damp(g.hover, g.hovered || g.held ? 1 : isles.length > 1 && geared(g).some(([q]) => q.hovered) ? 0.6 : 0, 12, dt); g.touch = damp(g.touch, g.held ? 0.7 : 0, 3, dt); g.dipV += (-g.dip * 60 - g.dipV * 6) * dt; g.dip = clamp(g.dip + g.dipV * dt, -0.2, 0.2);
    }
  }
  return { arrange, reset, recall, move, undo, hint, target, pointer, key, update, release, draw: (t, dt) => { if (isles.length) look.move(t, dt); }, get still() { return isles.every((g) => g.still); }, get holds() { return grab ? { id: grab.id, m: grab.m } : null; }, get count() { return isles.length; }, get list() { return isles; }, get spots() { return spots; } };
}
/** Two hands with the same calls, and which of them is asked: the garden's while a puzzle has turning islands, else the raft's. Where a puzzle has both (the festival), each takes what is its own. fleet: that of the puzzle, or nothing. */
export function eitherHand(garden, raft, fleet) {
  const at = () => fleet()?.at || 0, now = () => (fleet()?.islands ? garden : raft), both = (name) => (...a) => { garden[name](...a); raft[name](...a); }, ask = (name) => (e) => { if (!at()) return now()[name](e); if (raft.holds) return raft[name](e); if (garden.holds) return garden[name](e); return raft[name](e) || garden[name](e); };
  return {
    ...Object.fromEntries(['reset', 'release', 'update'].map((n) => [n, both(n)])), arrange(anew) { raft.arrange(anew); garden.arrange(anew); }, pointer: ask('pointer'), key: ask('key'),
    recall(list) { if (at()) { raft.recall(list.slice(0, at())); garden.recall(list.slice(at())); } else now().recall(list); }, undo: (h) => (at() ? (h.raft === undefined ? false : (h.raft < at() ? raft : garden).undo(h)) : now().undo(h)), hint: (a) => (a.island !== undefined ? garden : raft).hint(a),
    /** Sends raft k to a mooring; in a puzzle without rafts it turns garden k. */
    move: (k, spot, byKey) => (at() ? raft : now()).move(k, spot, byKey), turn: (k, spot) => garden.move(k, spot),
    target: garden.target, draw: garden.draw, garden, get still() { return at() ? raft.still && garden.still : now().still; }, get holds() { return raft.holds || garden.holds; }, get count() { return raft.count; }, get list() { return raft.list; }, get spots() { return at() ? [...raft.spots, ...garden.spots] : now().spots; },
  };
}
