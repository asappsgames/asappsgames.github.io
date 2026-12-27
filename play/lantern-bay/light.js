// The living light: follows the beam through the bay with the mirrors as they stand this very moment, also in the middle of a turn.
// (Whether a puzzle is solved is decided by rules.js, on whole positions. When every mirror rests, both agree; dev/lantern-bay/check.mjs tests that.)
import { TAU, clamp, damp } from './tools.js';
import { FLARE, MOTE, SOFT } from './fx.js';
import { DYE } from './colour.js';
import { lookAngle } from './view.js';

const SPEED = 46, DEEPEST = 16, wrap = (a) => a - TAU * Math.round(a / TAU), MOUTH = -Math.cos(TAU * 3 / 16);           // MOUTH: light gets into a shell from in front or an eighth aside (enters() in rules.js)

export function makeLight({ fx, look, bay }) {
  const slots = new Map(), at = { x: 0, z: 0, k: 0, thing: null }; let pulse = -1, longest = 0, spent = -1; const held = [];             // held: light that waits at shut gates

  /** First thing that a ray from (x, z) meets; fills `at`. Lamps on the way are lit once the light has come that far. */
  function cast(x, z, c, s, skip) {
    at.k = 1e9; at.thing = null;
    for (const t of bay.things) {
      if (t === skip || t.kind === 'lamp') continue; const dx = t.x - x, dz = t.z - z, along = dx * c + dz * s; if (along < 0.4) continue; let k;
      if (t.kind === 'prism' || t.kind === 'pane' || t.kind === 'lens') { if (Math.abs(dx * s - dz * c) > 0.55 * t.size) continue; k = along; }
      else if (t.kind === 'gate') { if (Math.abs(dx * s - dz * c) > 0.6 * t.size) continue; k = along - (t.open > 0.6 ? 0 : 0.70 * t.size); }          // shut: the light ends on its stone
      else if (t.kind === 'shell') { if (Math.abs(dx * s - dz * c) > 0.6 * t.size) continue; k = along - (Math.cos(Math.atan2(s, c) - lookAngle(bay.lay, t)) < MOUTH ? 0 : 0.62 * t.size); }          // on its outside
      else { // a mirror is a flat disc: where does the ray cross it?
        const nx = Math.cos(t.angle), nz = Math.sin(t.angle), face = c * nx + s * nz; if (Math.abs(face) < 0.03) continue; k = (dx * nx + dz * nz) / face;
        if (k < 0.3 || Math.abs((x + c * k - t.x) * -nz + (z + s * k - t.z) * nx) > 0.92 * t.size) continue;
      }
      if (k < at.k) { at.k = k; at.thing = t; }
    }
    if (/prism|pane|lens/.test(at.thing?.kind)) { at.x = at.thing.x; at.z = at.thing.z; } else { if (!at.thing) at.k = bay.reach(x, z, Math.atan2(s, c)); at.x = x + c * at.k; at.z = z + s * at.k; }
  }

  /** dye: 0 for plain light, else the number of its colour (colour.js). */
  function go(key, from, x, z, angle, tint, depth, behind, dt, dye = 0) {
    let b = slots.get(key); if (!b) { if (slots.size > 26) return; b = { head: 0, tail: 0, power: 0 }; slots.set(key, b); }
    if (b.tail > 0) { b.tail = 0; b.head = 0; }
    const c = Math.cos(angle), s = Math.sin(angle), first = !from; let hit, ex, ez, length;
    if (first) { hit = bay.things[0]; ex = hit.x; ez = hit.z; length = Math.hypot(ex - bay.source.x, hit.y - bay.source.y, ez - bay.source.z); } else { cast(x, z, c, s, from); hit = at.thing; ex = at.x; ez = at.z; length = at.k; }
    Object.assign(b, { on: true, first, x, z, ex, ez, c, s, y: hit?.y ?? from.y, tint, dye, hit, length, behind, last: 0 }); b.head = Math.min(b.head + SPEED * dt, length); b.power = damp(b.power, 1, 14, dt); b.there = b.head >= length - 0.01; longest = Math.max(longest, behind + length);
    if (!first) for (const t of bay.things) if (t.kind === 'lamp') { const k = (t.x - x) * c + (t.z - z) * s; if (k > 0.4 && k < Math.min(b.head, length) && Math.abs((t.x - x) * s - (t.z - z) * c) < 0.5 * t.size) { t.got |= 1 << dye; b.last = Math.max(b.last, k); } }
    // a lamp feels light that swings towards it, long before it is hit: warmer, warmer. One that wishes for a colour feels only the colours it can use
    if (!first && b.there) for (const t of bay.things) if (t.kind === 'lamp' && (!t.value || dye && t.value >> dye - 1 & 1)) { const u = Math.atan2(t.z - z, t.x - x), off = Math.abs(wrap(u - angle)); if (off < 0.42 && (t.x - x) * c + (t.z - z) * s < length + 1) t.near = Math.max(t.near, (1 - off / 0.42) ** 2); }
    // a mirror that stands exactly edge-on lets the light slide past on both sides. It feels that, or it would look as if the light had missed it (place.js draws two glints on its ring)
    if (!first) for (const t of bay.things) if (t.kind === 'mirror' && t !== from && t !== hit && Math.abs(Math.cos(t.angle - angle)) < 0.05) { const k = (t.x - x) * c + (t.z - z) * s; if (k > 0.4 && k < b.head && Math.abs((t.x - x) * s - (t.z - z) * c) < 0.3 * t.size) t.slip = angle; }
    if (!hit || !b.there || depth > DEEPEST) return;
    if (hit.met.some(([a, c]) => c === dye && Math.abs(wrap(a - angle)) < 0.02)) return; hit.met.push([angle, dye]);                              // the same light twice: a round trip
    if (hit.kind === 'gate') { hit.on = true; hit.incoming = angle; held.push([key + hit.id, hit, angle, tint, depth + 1, behind + length, dye]); return; }
    if (hit.kind === 'shell') { // into its mouth and, a moment later, out of its twin. Two beams of one colour that go in from two sides come out as one
      if (hit.incoming === null) { hit.incoming = angle; hit.steps = depth; hit.far = behind + length; } const w = hit.twin; if (Math.cos(angle - lookAngle(bay.lay, hit)) >= MOUTH) { hit.wall = [ex, ez]; return; } hit.on = true; if (hit.carry < 1 || w.sent.includes(dye)) return; w.sent.push(dye); const way = lookAngle(bay.lay, w); if (w.incoming === null) { w.incoming = way + TAU / 2; w.steps = depth + 1; w.far = behind + length; } go(key + hit.id, w, w.x, w.z, way, tint, depth + 1, behind + length, dt, dye); return; }
    if (hit.kind === 'lens') { hit.on = true; hit.incoming = angle; go(key + hit.id, hit, hit.x, hit.z, angle + hit.value * TAU / 8, tint, depth + 1, behind + length, dt, dye); return; }
    if (hit.kind === 'pane') { hit.on = true; hit.incoming = angle; const own = 1 + Math.log2(hit.value); go(key + hit.id, hit, hit.x, hit.z, angle, DYE[hit.value], depth + 1, behind + length, dt, own); return; }
    if (hit.kind === 'prism') { hit.on = true; hit.incoming = angle; go(key + 'a', hit, hit.x, hit.z, angle + TAU / 8, dye ? tint : first ? look.halves[0] : tint === look.halves[1] ? look.halves[2] : look.halves[0], depth + 1, behind + length, dt, dye); go(key + 'b', hit, hit.x, hit.z, angle - TAU / 8, dye ? tint : look.halves[1], depth + 1, behind + length, dt, dye); return; }
    if (hit.incoming === null) { hit.incoming = angle; hit.fromSource = first; hit.steps = depth; hit.far = behind + length; }
    if (Math.abs(Math.cos(hit.angle - angle)) < 0.03) { go(key + hit.id, hit, hit.x, hit.z, angle, tint, depth + 1, behind + length, dt, dye); return; }   // edge-on (only the first mirror gets here): the light passes by
    go(key + hit.id, hit, ex, ez, 2 * hit.angle - angle + TAU / 2, tint, depth + 1, behind + length, dt, dye);
  }

  return {
    /** Recomputes everything the light touches: things get .on, .incoming, .fromSource. */
    shine(dt, on = true) {
      for (const b of slots.values()) b.on = false; for (const t of bay.things) { t.near = 0; t.on = false; t.incoming = null; t.met.length = 0; t.got = 0; t.slip = null; if (t.sent) { t.sent.length = 0; t.wall = null; } } longest = 0;
      if (on && bay.things.length) { const t = bay.things[0]; go('S', null, bay.source.x, bay.source.z, Math.atan2(t.z - bay.source.z, t.x - bay.source.x), look.beam, 0, 0, dt); }
      // gates whose lamps burn let their light go on, and that may light the lamp of the next gate (release() in rules.js)
      for (let i = 0; i < held.length; i++) { const [key, g, angle, tint, depth, behind, dye] = held[i]; if (g.open > 0.6 && bay.lamps[g.value]?.got) { held.splice(i, 1); i = -1; go(key, g, g.x, g.z, angle, tint, depth, behind, dt, dye); } } held.length = 0;
      for (const t of bay.lamps) t.on = t.value ? t.got >> 1 === t.value : t.got > 0;                                      // the same as awake() in rules.js
      for (const t of bay.things) if (t.kind === 'gate') t.open = clamp((t.open || 0) + (bay.lamps[t.value].on ? dt / 0.8 : -dt / 0.55));
      for (const t of bay.things) if (t.kind === 'shell') t.carry = clamp(t.carry + (t.on ? dt / 0.32 : -dt / 0.2));              // the way from shell to shell takes a moment
      for (const [k, b] of slots) if (!b.on) { b.tail += SPEED * 1.25 * dt; b.power = damp(b.power, 0, 5, dt); if (b.tail >= b.head || b.power < 0.01) slots.delete(k); }
      if (pulse >= 0) { pulse += dt; if (pulse > 1.2) pulse = -1; } if (spent >= 0) spent = Math.min(1, spent + dt / 0.8);
    },
    /** All lamps are lit: a flash runs home along every beam, and light that meets nothing more fades away behind its last mirror or lamp: what stays is the figure that somebody has made. */
    runBack() { pulse = spent = 0; },
    /** The puzzle begins anew: light runs to its end again. */
    again() { spent = -1; },
    /** It is over already (the bay was laid out anew in the finish). */
    over() { spent = 1; },
    /** How long the longest way of light is, from the tower to its end. */
    get longest() { return longest; },
    /** Does any beam change at this moment: grow, fade, wait at a gate that opens, or flash? */
    get busy() { if (pulse >= 0 || (spent >= 0 && spent < 1)) return true; for (const b of slots.values()) if (!b.on || !b.there || b.tail > 0 || b.power < 0.985) return true; return bay.things.some((t) => (t.kind === 'gate' && t.open > 0 && t.open < 1) || (t.kind === 'shell' && t.carry > 0 && t.carry < 1)); },
    get home() { return pulse >= 0.85 || pulse < 0; },
    draw(t, motes) {
      let i = 0; const front = pulse < 0 ? -1 : longest * (1 - pulse / 0.85);
      for (const b of slots.values()) {
        const gone = b.hit || spent < 0 ? 0 : spent, ay = b.first ? bay.source.y : b.y, by = b.y, len = b.length; if (len < 0.01) continue; const swell = front >= 0 && front < b.behind + len ? 0.5 * Math.exp(-Math.max(front - b.behind, 0) * 0.08) : 0;
        fx.beam(b.x, ay, b.z, b.ex, by, b.ez, b.tint, b.power * (b.first ? 1.15 : 1) * (1 + swell), b.tail, b.head, 1, b.dye, b.last, gone); i++;
        if (front >= b.behind && front < b.behind + len) { const k = (front - b.behind) / len, x = b.x + (b.ex - b.x) * k, y = ay + (by - ay) * k, z = b.z + (b.ez - b.z) * k; fx.sprite(x, y, z, 3.4, b.dye ? b.tint : look.gold, 2.2, FLARE, 0.03); fx.sprite(x, y, z, 5, b.dye ? b.tint : look.warm, 0.8, SOFT); fx.spot(x, z, 10, 1.4); }
        if (!b.hit && b.there && b.on && len < 90) { const f = Math.exp(-Math.max(len - 20, 0) * 0.05) * b.power * (1 - gone); fx.sprite(b.ex - b.c * 0.25, by, b.ez - b.s * 0.25, 1.5, b.tint, 0.75 * f, SOFT); fx.spot(b.ex - b.c * 0.5, b.ez - b.s * 0.5, 5, 0.5 * f); }
        // dust that glitters inside the shaft
        const show = Math.min(len, 34, gone > 0.5 ? b.last + 5 : 99), n = Math.ceil(show * 1.5 * motes);
        for (let j = 0; j < n; j++) {
          const h = Math.sin((j + 1) * 78.233 + i * 12.9) * 43758.5453 % 1, h2 = Math.abs(h * 7.13 % 1), h3 = Math.abs(h * 3.77 % 1), u = ((j + Math.abs(h)) / n * show + t * (0.10 + 0.25 * h2)) % show; if (u < b.tail || u > b.head) continue;
          const k = u / len, w = (h3 - 0.5) * 0.62, y = (h2 - 0.5) * 0.62 + Math.sin(t * 0.6 + j) * 0.06, tw = 0.35 + 0.65 * Math.max(0, Math.sin(t * (1.2 + h2 * 2) + j * 1.7)) ** 3;
          fx.sprite(b.x + (b.ex - b.x) * k - b.s * w, ay + (by - ay) * k + y, b.z + (b.ez - b.z) * k + b.c * w, 0.05 + 0.07 * h3, b.dye ? b.tint : look.gold, tw * 0.9 * b.power, MOTE);
        }
      }
    },
    clear() { slots.clear(); pulse = spent = -1; },
  };
}
