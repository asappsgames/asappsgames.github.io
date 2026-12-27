// The bay remembers: every solved puzzle leaves a small light on the shore, always in the same places, from the village outwards: gold for the puzzles by day, silver for those at night. (The windows of the village wake in
// the same measure: bay.woke, read by the reward of every bay.) When a chapter is finished, the bay stays awake for ever: lanterns drift in the sky, a night watchman walks his round from light to light, and a ship has come home.
// While somebody plays all this is small and far down, and never near a piece of the puzzle: only the lamps of the puzzle are large, stand on islets and wait in blue-green.
import { FLARE, MOTE, SOFT } from './fx.js';
import { TAU, clamp, damp, ease, lerp, lin, random } from './tools.js';

const FULL = 20, GOLD = lin('#ffc878'), SILVER = lin('#bcd8ff'), APART = 2.7;
/** In some bays the small lights are something else than lanterns. */
const TINT = { deep: [lin('#7ffff0'), lin('#c9b2ff')], lagoon: [lin('#ffd08a'), lin('#8affea')], sky: [lin('#ffdc96'), lin('#cfe0ff')], grotto: [lin('#8ffcf0'), lin('#ffb6d2')], garden: [lin('#ffd27a'), lin('#d8ff9a')] };

/** One for every bay that is open. place: from openPlace. hear: { play, pan }. */
export function makeMemory(place, hear) {
  const { fx, bay } = place, spots = {}, rnd = random(9), [gold, silver] = TINT[place.id] || [GOLD, SILVER]; let list = [], lit = [0, 0], glow = [], up_ = [], fresh = [], kind = '', loud = 1, walk = 0, ship = null, sailed = 0, awake = 0;

  /** Where the lights stand in this composition: along the edge of the land, from the village or the tower outwards, only where one sees them. */
  function shore(lay) {
    const room = place.survey(lay.kind), { plan } = lay, [mx, mz, mw, md] = plan.map, [, vx, vz] = plan.still[0], eyes = [[0, 26, 34], [vx * 0.4, 18, 26]], sky = place.sea < -2, found = [], tall = lay.kind === 'tall', [ox, oz] = tall ? [plan.source[0] - 2, plan.source[2] + 4] : [vx, vz + 5];                    // on an upright screen the village is half outside: there they begin at the tower
    for (let x = mx + 2; x < mx + mw - 2; x += 0.75) for (let z = mz + 6; z < Math.min(mz + md - 2, 12); z += 0.75) {
      if (tall && Math.abs(x) > 13 + Math.max(0, -z - 10) * 0.12) continue; const h = room.height(x, z); if (h < 0.15 || h > (sky ? 9 : 2.8)) continue; let edge = false; for (let a = 0; a < 8 && !edge; a++) edge = room.height(x + 1.2 * Math.cos(a * TAU / 8), z + 1.2 * Math.sin(a * TAU / 8)) < 0; if (!edge || eyes.some(([ex, ey, ez]) => room.hides({ x: ex, y: ey, z: ez }, x, h + 0.5, z))) continue;
      found.push({ x, y: h + 0.42, z, far: Math.hypot(x - ox, z - oz) });
    }
    let out = []; found.sort((a, b) => a.far - b.far); for (let apart = APART; apart > 1 && out.length < 2 * FULL; apart -= 0.4) { out = []; for (const p of found) { if (out.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > apart)) out.push(p); if (out.length >= 2 * FULL) break; } } return { lights: out, home: harbour(lay, room, vx, vz) };
  }
  /** Where the ship lies when it has come home, and the way it came: open water before the village, and a straight way out to the horizon. */
  function harbour(lay, room, vx, vz) {
    const { plan } = lay; let best = null; for (let r = 7; r < 24 && !best; r += 1.5) for (let a = -0.6; a < 1.9; a += 0.12) {
      const x = vx + r * Math.cos(a), z = vz + r * Math.sin(a); if (room.near(x, z, 2.4) > -0.5 || plan.boats.some(([, bx, bz]) => Math.hypot(bx - x, bz - z) < 4)) continue;
      for (const way of [-1.35, -1.55, -1.15, -1.8, -0.9, -2.1]) { let free = true; for (let k = 0; k < 62 && free; k += 1.5) free = room.near(x + k * Math.cos(way), z + k * Math.sin(way), 1.6) < -0.5; if (free) { best = { x, z, way }; break; } } if (best) break;
    } return best;
  }
  const count = (i) => (i < FULL ? i < lit[0] : i - FULL < lit[1]);

  return {
    /** Before a puzzle is put on the water. -> a boat for place.js, if the bay is awake for ever. things: what it must keep away from. */
    boat(lay) {
      if (kind !== lay.kind) { kind = lay.kind; spots[kind] ||= shore(lay); } const { lights, home } = spots[kind], model = place.floats.find((k) => !/bowl|floe|buoy/.test(k)); ship = null;
      list = lights.map((p, i) => ({ ...p, i, off: lay.things.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 2.6 * t.size + 0.8) || lay.rafts.some((r) => r.spots.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 3.4)) || (lay.islands || []).some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.rim + 0.8) }));
      if (lit[0] < FULL || !model || !home || lay.things.some((t) => Math.hypot(t.x - home.x, t.z - home.z) < 5) || (lay.islands || []).some((o) => Math.hypot(o.x - home.x, o.z - home.z) < o.rim + 4)) return null; return (ship = { model, x: home.x, y: 0, z: home.z, turn: -home.way, size: 0.95, wait: -1, tone: 1, port: home });
    },
    /** by day and at night: how many puzzles of this bay are solved. sudden: without a word, as when a bay is opened. */
    set(day, night, sudden) { const was = lit; lit = [clamp(day | 0, 0, FULL), clamp(night | 0, 0, FULL)]; bay.solved = lit; bay.woke = { calm: lerp(0.10, 1.05, lit[0] / FULL), play: 0.62 * lit[0] / FULL }; if (sudden) { glow = Array.from({ length: 2 * FULL }, (_, i) => (count(i) ? 1 : 0)); sailed = lit[0] >= FULL ? 1 : 0; fresh.length = 0; } else for (let i = was[0]; i < lit[0]; i++) fresh.push([i, 0.5 + 0.35 * (i - was[0])]); if (!sudden) for (let i = was[1]; i < lit[1]; i++) fresh.push([FULL + i, 0.5 + 0.35 * (i - was[1])]); },
    get lit() { return lit; }, get spots() { return list; },
    /** quiet: somebody plays. */
    move(t, dt, quiet) {
      loud = damp(loud, quiet ? 0.55 : 1, 1.5, dt); const up = ease(clamp(bay.up * 2 - 1));
      for (let i = fresh.length - 1; i >= 0; i--) { const f = fresh[i]; if ((f[1] -= dt) > 0) continue; fresh.splice(i, 1); const p = list[f[0]]; if (!p) continue; glow[f[0]] = 2.6; hear.play('window', { volume: 0.22, rate: f[0] < FULL ? 1 : 1.5, pan: hear.pan(p.x, p.y, p.z) }); fx.ripple(p.x, p.z + 1, 0.3, 0.3, 1.5, 2.4); for (let k = 0; k < 10; k++) { const a = rnd() * TAU, v = 0.3 + rnd() * 0.8; fx.spark(p.x, p.y, p.z, Math.cos(a) * v, 0.6 + rnd() * 1.2, Math.sin(a) * v, 0.6 + rnd() * 0.6, 0.07, gold, 0.8, 1.2); } }
      for (const p of list) {
        const { i } = p, to = count(i) && !fresh.some((f) => f[0] === i) ? 1 : 0; glow[i] = damp(glow[i] || 0, to, glow[i] > 1 ? 1.4 : 2.5, dt); const k = glow[i] * loud * up; if (k < 0.01 || p.off) continue; const c = i < FULL ? gold : silver, f = 0.90 + 0.10 * Math.sin(t * (1.9 + (i * 0.37) % 1) + i * 2.1);
        fx.sprite(p.x, p.y, p.z, 0.36, c, 3.0 * k * f, MOTE); fx.sprite(p.x, p.y, p.z, 1.9, c, 0.30 * k * f, SOFT); if (k > 1.05) fx.sprite(p.x, p.y, p.z, 1.6, c, 0.5 * (k - 1), FLARE, 0.03); if (i % 2 === 0) fx.spot(p.x, p.z, 3.4, 0.30 * k);
      }
      // lanterns that drift over the horizon, slowly from left to right: behind the menus one for every second puzzle, while somebody plays only when the bay is awake for ever
      awake = damp(awake, lit[0] >= FULL ? 1 : 0, 0.8, dt); const many = quiet ? 0 : lit[0] / 2; for (let i = 0; i < 10; i++) { up_[i] = damp(up_[i] || 0, i < many || awake > 0.5 ? 1 : 0, 0.7, dt); if (up_[i] < 0.01) continue; const h = (i * 0.618) % 1, u = ((t * (0.0035 + 0.0015 * h) + h * 3.1 + i / 10) % 1) * 2 - 1, z = -78 - 30 * h, x = u * (kind === 'tall' ? 42 : 86), y = 15 + 25 * ((i * 0.381) % 1) + 1.2 * Math.sin(t * 0.13 + i), k = up_[i] * loud * up * Math.min(1, (1 - Math.abs(u)) * 5) * (0.88 + 0.12 * Math.sin(t * 1.3 + i * 2)); fx.sprite(x, y, z, 1.5, gold, 1.7 * k, MOTE); fx.sprite(x, y, z, 5.5, gold, 0.24 * k, SOFT); }
      if (awake < 0.01) return; const a = awake * up;
      // the night watchman with his lamp, from one light of the shore to the next
      const way = list.slice(0, FULL).filter((p) => !p.off); if (way.length > 3) { walk = (walk + dt * 0.055) % (2 * way.length - 2); const s = walk < way.length - 1 ? walk : 2 * way.length - 2 - walk, i = Math.min(way.length - 2, Math.floor(s)), p = way[i], q = way[i + 1], k = ease((s - i) * 1.25 - 0.12), near = Math.hypot(p.x - q.x, p.z - q.z) < 9 ? 1 : Math.abs(k * 2 - 1); const x = lerp(p.x, q.x, k), z = lerp(p.z, q.z, k), y = lerp(p.y, q.y, k) + 0.10 + 0.05 * Math.abs(Math.sin(t * 4)) * Math.sin(Math.PI * k); fx.sprite(x, y, z, 0.20, gold, 3.2 * a * loud * near, MOTE); fx.sprite(x, y, z, 0.9, gold, 0.24 * a * loud * near, SOFT); }
      if (ship && sailed < 1) { sailed = Math.min(1, sailed + dt / 34); const k = (1 - ease(sailed)) * 60, { x, z, way: w } = ship.port; ship.x = x + k * Math.cos(w); ship.z = z + k * Math.sin(w); }          // the first time one sees it come in from the open sea
    },
  };
}
