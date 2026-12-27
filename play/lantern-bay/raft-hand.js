// Moving rafts (rafts.js): fingers, mouse and keys, the way a raft glides and docks, and what the rest of the game has to know about it. game.js owns one of these and asks it at a
// few places; without rafts in a puzzle it does nothing. How a raft looks belongs to the bay (raft-look.js draws it from what is kept here in mirror.raft).
//
// One raft, two things to do with it. A tap turns its mirror. A pull along the rope moves the raft; a pull across the rope turns the mirror, like everywhere else.
// Tapping an empty mooring calls the raft there. Keys: Enter or Space sends the chosen raft to its next mooring.
import { mirrorAngle, toScreen, touchArea } from './view.js';
import { TAU, clamp, damp, lerp } from './tools.js';

const NOTCH = TAU / 16, STIFF = 46, DRAG = 11.4, FAST = 16;                          // how a raft that was let go swims to its mooring: pull, water, highest speed

/** When a raft shows for the first time that it floats, in seconds; the second one after the first. */
const WAVE = (k) => 0.7 + 0.9 * k;

export function makeRaftHand(game) {
  let rafts = [], spots = [], grab = null, slide = null;                             // spots: the mooring of every raft
  const pan = (m) => game.pan(m.x, m.y, m.z), playing = () => game.phase === 'play', at = (r, s) => [r.zero.x + r.rope.ux * s, r.zero.z + r.rope.uz * s];
  const size = (r, s) => { const { spots: p, row } = r.rope; let i = 0; while (i < row.length - 2 && s > p[row[i + 1]].along) i++; const a = p[row[i]], b = p[row[i + 1]]; return lerp(a.size, b.size, clamp((s - a.along) / (b.along - a.along))); };
  function place(r) { const [x, z] = at(r, r.s); r.m.x = x; r.m.z = z; r.m.size = size(r, r.s); }
  const onBoard = () => game.board('rafts', spots);

  /** A puzzle was put on the water. anew: a different one, so all rafts lie at their first mooring; else they stay where they are (the screen was turned). */
  function arrange(anew) {
    release(); const { lay } = game; if (anew) spots = lay.rafts.map(() => 0);
    rafts = lay.rafts.map((rope, k) => { const m = game.place.bay.mirrors[rope.mirror], zero = rope.spots[0], s = rope.spots[spots[k]].along; return (m.raft = { k, m, rope, zero, s, goal: s, v: 0, last: s, spot: spots[k], held: false, still: true, hover: 0, call: -1, sway: 0, swayV: 0, dip: 0, dipV: 0, wake: 0, near: spots[k], wave: WAVE(k), show: 0, known: false }); });
    if (rafts.length) { onBoard(); rafts.forEach(place); }
  }
  /** Back to the start of the puzzle. */
  function reset() { release(); spots = spots.map(() => 0); if (rafts.length) { onBoard(); for (const r of rafts) { r.spot = 0; r.goal = r.s = 0; r.v = 0; r.dipV -= 1.2; r.still = true; r.wave = WAVE(r.k); r.show = 0; place(r); } } }

  /** The rafts lie where somebody has left them (game.state.memory). */
  function recall(list) { spots = rafts.map((r) => clamp(list[r.k] | 0, 0, r.rope.spots.length - 1)); if (rafts.length) { onBoard(); for (const r of rafts) { r.spot = r.near = spots[r.k]; r.goal = r.s = r.last = r.rope.spots[r.spot].along; r.v = 0; r.still = true; r.known ||= r.spot > 0; place(r); } } }

  /** Commits a raft to a mooring. free: it does not count (undo). byKey: keys go from mooring to mooring, so a row of them is one move, like one long pull. */
  function send(r, spot, free = false, byKey = false) {
    r.goal = r.rope.spots[spot].along; r.still = r.docked = r.held = false; r.v = clamp(r.v, -7, 7); if (spot === r.spot) return; const was = r.spot; r.spot = spots[r.k] = spot; onBoard();
    const last = game.history.at(-1), same = byKey && last?.byKey && last.raft === r.k;
    if (free) game.state.taps--; else if (!same) { game.history.push({ i: r.m.n, raft: r.k, from: was, cost: 1, byKey }); game.state.taps++; } else if (last.from === spot) { game.history.pop(); game.state.taps--; }
    const { wish } = game.place; if (wish.mirror?.raft === r && wish.mirror.spot === spot) { if ((game.turns[r.m.n] - r.m.spin + 16) % 8 === wish.turn) wish.left = Math.min(wish.left, 0.6); else wish.mirror = r.m; }       // the hint was followed; if the angle is still wrong, the ghost stays on the mirror
    game.learned('raft', 'moor'); game.count();
  }
  function move(k, spot, byKey) { const r = rafts[k]; if (!r || !playing()) return; r.known = true; push(r); send(r, spot, false, byKey); }
  const push = (r) => { game.sound.play('push', { volume: 0.42, rate: 0.94 + 0.12 * game.ear(), pan: pan(r.m) }); r.dipV -= 0.7; r.m.touch = Math.max(r.m.touch, 0.6); };
  /** Takes back a move from the history. -> true if it was one of ours */
  function undo(h) { if (h.raft === undefined) return false; const r = rafts[h.raft]; push(r); send(r, h.from, true); return true; }
  /** The mirror of a hint stands ghostly at the mooring where the raft should be. -> is it the same hint as before? */
  function hint(a) {
    const { wish } = game.place, r = rafts[a.raft], p = r.rope.spots[a.spot], again = wish.mirror?.raft === r && wish.mirror.spot === a.spot && wish.left > 0;
    Object.assign(wish, { mirror: { x: p.x, y: p.y, z: p.z, size: p.size, raft: r, spot: a.spot }, turn: a.turn, angle: mirrorAngle(game.lay, a.turn), left: 99 }); return again;
  }

  // ───────────────────────── hands ─────────────────────────
  /** What lies under the pointer: the deck of a raft, or an empty mooring. */
  function under(e, room) {
    let best = null, score = 1; const { eye } = game;
    for (const r of rafts) {
      const { m } = r, d = toScreen(eye, m.x, 0.4, m.z), rx = Math.max(room, 1.55 * m.size * eye.f / d[2]), s = Math.hypot((e.px - d[0]) / rx, (e.py - d[1]) / Math.max(room * 0.8, rx * 0.55)); if (s < score) { score = s; best = { r, deck: true }; }
      r.rope.spots.forEach((p, k) => { if (k === r.near && Math.abs(r.s - p.along) < 1) return; const q = toScreen(eye, p.x, 0.15, p.z), px = Math.max(room, 1.5 * p.size * eye.f / q[2]), o = Math.hypot((e.px - q[0]) / px, (e.py - q[1]) / Math.max(room * 0.85, px * 0.6)); if (o < score) { score = o; best = { r, spot: k }; } });
    }
    return best;
  }
  /** Direction of the rope on the screen at this place, and how many pixels one step along it is. */
  function ropeOnScreen(r) { const { eye } = game, [x0, z0] = at(r, r.s - 0.5), [x1, z1] = at(r, r.s + 0.5), a = toScreen(eye, x0, 0.4, z0), b = toScreen(eye, x1, 0.4, z1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: (b[0] - a[0]) / l, y: (b[1] - a[1]) / l, px: Math.max(l, 7) }; }
  /** Which place on the rope lies under the finger. */
  function alongAt(r, e) {
    const { row, spots: p } = r.rope, lo = p[row[0]].along - 3, hi = p[row.at(-1)].along + 3, { eye } = game, g = grab.rope, far = (s) => { const [x, z] = at(r, s), q = toScreen(eye, x, 0.4, z); return (q[0] - e.px + grab.dx) * g.x + (q[1] - e.py + grab.dy) * g.y; };
    let a = lo, b = hi; if (far(a) > 0) return a; if (far(b) < 0) return b; for (let i = 0; i < 14; i++) { const c = (a + b) / 2; if (far(c) < 0) a = c; else b = c; } return (a + b) / 2;
  }

  /** -> true when the event was for a raft and nobody else needs to look at it. */
  function pointer(e) {
    if (!rafts.length || !playing()) return false; const mouse = e.kind === 'mouse', room = mouse ? 20 : 30;
    if (e.type === 'hover' && !grab) { const m = game.pick(e.px, e.py, 24), hit = m?.raft ? { r: m.raft } : m ? null : under(e, room); mark(hit); if (!hit) return false; game.hover(hit.spot === undefined ? hit.r.m : null); game.cursor(hit.spot === undefined ? 'grab' : 'pointer'); return true; }
    if (e.type === 'leave') { mark(null); return false; }
    if (e.type === 'down') {
      if (grab || game.busy()) return !!grab; if (e.button) return false; const m = game.pick(e.px, e.py, mouse ? 24 : 34), hit = m?.raft ? { r: m.raft } : m ? null : under(e, room); if (!hit) return false; game.select(-1); const { r } = hit;
      if (hit.spot !== undefined) { grab = { id: e.id, call: hit.spot, r, x: e.px, y: e.py }; r.call = hit.spot; return true; }
      const [x, z] = at(r, r.s), q = toScreen(game.eye, x, 0.4, z); grab = { id: e.id, r, m: r.m, deck: hit.deck, x: e.px, y: e.py, dx: e.px - q[0], dy: e.py - q[1], rope: ropeOnScreen(r), how: '', from: r.m.goal, notch: 0, reach: clamp(touchArea(game.eye, r.m).r, 48, 84), row: r.near };
      r.m.touch = Math.max(r.m.touch, 0.6); r.dipV -= 0.5; if (mouse) game.cursor('grabbing'); return true;
    }
    if (!grab || e.id !== grab.id) return !!grab && e.type !== 'hover'; const { r, m } = grab, dx = e.px - grab.x, dy = e.py - grab.y;
    if (grab.call !== undefined) { if (Math.hypot(dx, dy) > 26) { r.call = -1; grab = null; } else if (e.type === 'up') { const k = grab.call; grab = null; r.call = -1; move(r.k, k); } return true; }
    if (e.type === 'move') {
      if (!grab.how) {
        if (Math.hypot(dx, dy) < 8) return true; const g = grab.rope, along = Math.abs(dx * g.x + dy * g.y), across = Math.abs(dx * g.y - dy * g.x); grab.how = grab.deck || along >= across * 0.75 ? 'slide' : 'turn';
        if (grab.how === 'slide') { r.known = r.held = true; r.still = false; push(r); slide?.stop(0.2); slide = game.sound.play('glide', { volume: 0, loop: true, fadeIn: 0.1, pan: pan(m) }); } else { m.held = true; grab.flat = Math.abs(g.x) > 0.7; grab.at = grab.flat ? e.py : e.px; }
      }
      if (grab.how === 'slide') {
        const { row, spots: p } = r.rope, lo = p[row[0]].along, hi = p[row.at(-1)].along; let s = alongAt(r, e); s = s < lo ? lo - 0.7 * (1 - Math.exp((s - lo) * 0.7)) : s > hi ? hi + 0.7 * (1 - Math.exp((hi - s) * 0.7)) : s;     // the rope gives a little at its ends
        for (const q of p) { const d = s - q.along, a = Math.abs(d); if (a < 1.1) s = q.along + d * (0.25 + 0.75 * (a / 1.1) ** 2); }                                                        // moorings hold a raft gently
        r.goal = s;
      } else { m.goal = grab.from - ((grab.flat ? e.py : e.px) - grab.at) / grab.reach; const n = Math.round((m.goal - grab.from) / NOTCH); if (n !== grab.notch) { grab.notch = n; game.sound.play('ratchet', { volume: 0.22, rate: 1.35 + 0.1 * game.ear(), pan: pan(m) }); m.liftV += 0.8; } }
      return true;
    }
    if (e.type === 'up') { const g = grab; grab = null; if (g.how === 'slide') letGo(r); else if (g.how === 'turn') { game.turn(m.n, g.notch, 'drag'); m.held = false; } else game.turn(m.n, 1, 'tap'); if (mouse) game.cursor('grab'); }
    return true;
  }
  /** The nearest mooring in the direction it is moving gets the raft. */
  function letGo(r) { const { spots: p } = r.rope, to = r.s + clamp(r.v, -9, 9) * 0.22; let best = 0; p.forEach((q, k) => { if (Math.abs(q.along - to) < Math.abs(p[best].along - to)) best = k; }); send(r, best); }
  function release() { if (!grab) return; const { r, m, how } = grab; grab = null; r.call = -1; if (how === 'slide') { r.held = false; r.goal = r.rope.spots[r.spot].along; r.still = false; } if (how === 'turn') game.point(m, m.n, 0); }
  function mark(hit) { for (const r of rafts) { r.hovered = hit?.r === r && hit.spot === undefined; r.call = hit?.r === r && hit.spot !== undefined ? hit.spot : -1; } }
  /** -> true if the key was for a raft: Enter or Space sends the chosen one on, and back from the end of the rope. */
  function key(name) { const r = game.place.bay.mirrors[game.state.selected]?.raft; if (!r || !/action|enter/.test(name)) return false; const { row } = r.rope, i = row.indexOf(r.spot); move(r.k, row[(i + 1) % row.length], true); return true; }

  // ───────────────────────── every frame ─────────────────────────
  function update(dt) {
    if (dt <= 0) return; const { fx, wish } = game.place; let speed = 0, loud = null;
    for (const r of rafts) {
      const { m } = r, was = r.s, v0 = r.v; 
      // a raft nobody has moved yet says that it floats: a small wave runs under it, it rocks, and the places where it could lie light up for a moment
      if (!r.known && playing()) { if ((r.wave -= dt) < 0) { r.wave = 15; r.show = 1.3; r.swayV += r.k % 2 ? -1.1 : 1.1; r.dipV -= 1.0; fx.ripple(m.x, m.z, 0.42, 1.3 * m.size, 1.6, 2.8); fx.ripple(m.x, m.z, 0.28, 1.3 * m.size, 1.3, 2.8, 0.22); } } r.show = Math.max(0, r.show - dt);
      r.hover = damp(r.hover, r.hovered || r.held || r.show > 0.3 ? 1 : wish.mirror?.raft === r && wish.left > 0 ? 0.7 : 0, 14, dt);
      if (r.held) { r.s = damp(r.s, r.goal, 26, dt); r.v = lerp(r.v, (r.s - was) / dt, 1 - Math.exp(-dt * 18)); }
      else if (!r.still) {
        const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { r.v += ((r.goal - r.s) * STIFF - r.v * DRAG) * h; r.v = clamp(r.v, -FAST, FAST); r.s += r.v * h; }
        const { row, spots: p } = r.rope, lo = p[row[0]].along - 0.30, hi = p[row.at(-1)].along + 0.30; if (r.s < lo || r.s > hi) { r.s = clamp(r.s, lo, hi); r.v *= -0.25; }             // the posts at the ends of the rope stop it
        if (!r.docked && Math.abs(r.goal - r.s) < 0.16 && Math.abs(r.v) < 5) dock(r); if (Math.abs(r.goal - r.s) < 0.016 && Math.abs(r.v) < 0.14) { r.s = r.goal; r.v = 0; r.still = true; }
      }
      if (r.s !== was || r.held) place(r);
      // which mooring is nearest: a small click when that changes in the hand
      const near = r.rope.spots.reduce((b, q, k) => (Math.abs(q.along - r.s) < Math.abs(r.rope.spots[b].along - r.s) ? k : b), 0); if (near !== r.near) { r.near = near; if (r.held) game.sound.play('window', { volume: 0.14, rate: 0.84, pan: pan(m) }); }
      // the deck leans back when the raft sets off and forward when it stops, and rocks itself quiet
      const push_ = clamp((r.v - v0) / dt, -60, 60) * 0.0016; r.swayV += (-r.sway * 34 - r.swayV * 3.4 - push_ * 34) * dt; r.sway = clamp(r.sway + r.swayV * dt, -0.12, 0.12); r.dipV += (-r.dip * 46 - r.dipV * 4.2) * dt; r.dip = clamp(r.dip + r.dipV * dt, -0.25, 0.25);
      const a = Math.abs(r.v); if (a > speed) { speed = a; loud = r; } r.wake -= dt * Math.min(a, 9); if (a > 0.8 && r.wake < 0) { r.wake = 0.62; const s = m.size; fx.ripple(m.x - r.rope.ux * Math.sign(r.v) * 0.7 * s, m.z - r.rope.uz * Math.sign(r.v) * 0.7 * s, clamp(0.12 + a * 0.055, 0, 0.55), 1.15 * s, 1.25, 2.1); }
    }
    if (slide) { const on = speed > 0.25 || rafts.some((r) => r.held); if (on) slide.set({ volume: Math.min(0.42, speed * 0.055), rate: 0.86 + Math.min(speed, 9) * 0.035, ...(loud ? { pan: pan(loud.m) } : {}) }, 0.12); else { slide.stop(0.5); slide = null; } }
  }
  function dock(r) {
    r.docked = true; const { m } = r, { fx, look: { gold } } = game.place, hard = clamp(Math.abs(r.v) / 5, 0.25, 1), s = m.size; game.sound.play('dock', { volume: 0.30 + 0.35 * hard, rate: 0.95 + 0.1 * game.ear(), pan: pan(m) }); r.dipV -= 1.3 * hard; r.swayV += Math.sign(r.v) * 0.6 * hard; m.liftV += 1.6 * hard;
    fx.ripple(m.x, m.z, 0.5 * hard, 1.5 * s, 1.9, 2.8); fx.ripple(m.x, m.z, 0.3 * hard, 1.5 * s, 1.5, 2.8, 0.18); r.lamp = 1;
    for (let i = 0; i < 9; i++) { const a = game.ear() * TAU, v = 0.8 + game.ear() * 1.3; fx.spark(m.x + Math.cos(a) * 1.5 * s, 0.3, m.z + Math.sin(a) * 1.5 * s, Math.cos(a) * v, 1.0 + game.ear() * 1.6, Math.sin(a) * v, 0.5 + game.ear() * 0.4, 0.06, gold, 6); }
  }

  return { arrange, reset, recall, move, undo, hint, pointer, key, update, release, get still() { return rafts.every((r) => r.still); }, get holds() { return grab ? { id: grab.id, m: grab.r.m } : null; }, get count() { return rafts.length; }, get list() { return rafts; }, get spots() { return spots; } };
}
