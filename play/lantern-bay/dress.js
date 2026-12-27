// Dresses a puzzle: gives every mirror, lamp and prism an islet, and fills the empty water with rocks, small wooded islands, boats and lilies,
// so that each puzzle looks like a place somebody composed. Pure and seeded: the maker sees exactly what the player will see.
import { FAR } from './land.js';
import { toRope } from './rafts.js';
import { FEW, closer, lightAngle, frame, toScreen, touchArea } from './view.js';
import { TAU, random } from './tools.js';

export const USUAL = { short: [375, 667, { top: 68, bottom: 108 }], tall: [390, 844, { top: 68, bottom: 108 }], wide: [1440, 900, { top: 68, bottom: 108, left: 24, right: 24 }] };   // the screens that puzzles are composed for

const toLine = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, k = Math.min(1, Math.max(0, ((px - a.x) * dx + (pz - a.z) * dz) / l)); return Math.hypot(px - a.x - dx * k, pz - a.z - dz * k); };

/** lay: from view.js. land: from land.js. clear: tells which loose pieces must not be there. -> { isles: one per thing, extras, reach(x, z, angle) } with places as { model, x, y, z, turn, size, floats } */
export function dress(lay, land, seed = 1, clear = null) {
  const { pieces } = lay, rnd = random(seed * 977 + (lay.kind === 'wide' ? 5 : 0)), real = lay.things, things = [...real, ...lay.rafts.flatMap((r) => r.spots.slice(1)), ...(lay.islands || []).flatMap((o) => o.others)], cam = closer(lay, frame(lay, ...USUAL[lay.shape]), ...USUAL[lay.shape]), floats = (i) => i >= real.length || lay.rafts.some((r) => r.mirror === i) || (lay.islands || []).some((o) => o.on.includes(i)), areas = things.map((t, i) => { const a = touchArea(cam, t); return floats(i) ? { ...a, r: a.r * 1.4, foot: toScreen(cam, t.x, 0, t.z + 1.5 * t.size)[1] } : a; });      // a raft is seen down to the water
  // Lines that light may take from one thing to another: nothing tall may stand there.
  const lines = [[{ x: lay.plan.source[0], z: lay.plan.source[2] }, things[0]]]; for (const a of things) for (let d = 0; d < 8; d++) { const g = lightAngle(lay, d); for (const b of things) if (a !== b && Math.abs(Math.atan2(Math.sin(Math.atan2(b.z - a.z, b.x - a.x) - g), Math.cos(Math.atan2(b.z - a.z, b.x - a.x) - g))) < 1e-3) lines.push([a, b]); }
  const ropes = lay.puzzle.pairs.map(([a, b]) => [real[a], real[b]]); lines.push(...ropes);                                                   // the rope of joined mirrors must be seen from end to end

  /** Would a piece of this size, standing here, cover something that must be seen? Land counts nothing here, only the picture. */
  const covers = (x, y, z, w, high) => {
    const foot = toScreen(cam, x, y, z), top = toScreen(cam, x, y + high, z); if (foot[2] < 6) return true; const half = w * cam.f / foot[2] + 5; if (high > 2.5 && half > cam.w * (lay.kind === 'tall' ? 0.17 : 0.11)) return true;
    for (let i = 0; i < areas.length; i++) { const a = areas[i], t = things[i]; if (t.z > z + 0.5) continue; if (a.x + a.r > foot[0] - half && a.x - a.r < foot[0] + half && a.foot > top[1] - 4 && a.y - a.r < foot[1]) return true; }
    if (high > 2) for (const [a, b] of lines) for (let k = 0.04; k < 1; k += 0.08) { // a beam behind it should stay visible
      const lx = a.x + (b.x - a.x) * k, lz = a.z + (b.z - a.z) * k; if (lz > z) continue; const s = toScreen(cam, lx, lay.beam, lz); if (Math.abs(s[0] - foot[0]) < half * 0.8 && s[1] > top[1] + 6 && s[1] < foot[1]) return true; }
    return false;
  };

  const isles = [], used = {}; let trees = 0;
  things.forEach((t, i) => {
    if (floats(i)) return;                                                            // a raft needs no islet, nor does what stands on a turning island
    const y = t.y - 3 * t.size, pick = (names) => names.sort((a, b) => (used[a] || 0) - (used[b] || 0) || (rnd() < 0.5 ? -1 : 1))[0]; let model = pick([...(pieces.isles[t.kind] || pieces.isles.other)]), turn = rnd() * TAU;
    // now and then an islet with its own pine, if there is a side where the tree hides nothing
    if (pieces.isles.tree && t.kind === 'mirror' && trees < 2 && t.z < 6) for (const a of [0, Math.PI, 0.6, Math.PI - 0.6]) {
      const px = t.x - Math.cos(a) * 2.3 * t.size, pz = t.z + Math.sin(a) * 2.3 * t.size; if (things.some((o, k) => k !== i && Math.hypot(o.x - px, o.z - pz) < 3.2) || lines.some(([p, q]) => toLine(px, pz, p, q) < 1.15 * t.size) || covers(px, y + t.size, pz + 0.4, 1.5 * t.size, 3.6 * t.size) || land.near(px, pz, 2) > 0) continue;
      model = pieces.isles.tree; turn = a; trees++; break;
    }
    used[model] = (used[model] || 0) + 1; isles.push({ i, model, x: t.x, y, z: t.z, turn, size: t.size, trunk: model === pieces.isles.tree ? [t.x - Math.cos(turn) * 1.7 * t.size, t.z + Math.sin(turn) * 1.7 * t.size] : null });
  });

  // Loose pieces: thrown at random, kept where they stand free, hide nothing and stop no light.
  const extras = [], wideX = lay.kind === 'wide' ? 1.45 : 1.1, zs = things.map((t) => t.z), far = Math.min(-24, ...zs), near = Math.max(Math.max(...zs) + 3.5, cam.z - cam.y / Math.tan(Math.atan(cam.h / 2 / cam.f) - cam.pitch) - 2.5), few = real.length < FEW;       // near: down to the lower edge of the picture
  const list = [...pieces.loose.map((p) => [p, false]), ...pieces.floats.map((p) => [p, true])].sort(([a], [b]) => b[2] - a[2]);              // the high ones first: they need the best places
  for (const [[model, room, high, w, wall, tall, wide], floats] of list) {
    let left = Math.round((lay.kind === 'tall' ? tall : wide) * (few && high < 2.5 && lay.kind === 'wide' ? 1.5 : 1));                       // open water needs more to look at
    for (let k = 0; k < 220 && left; k++) {
      const z = far + (near - far) * rnd() ** 0.8, e = toScreen(cam, cam.x, 0, z)[2], half = e * cam.w / 2 / cam.f, u = (rnd() * 2 - 1) * wideX, big = high > 2.5; if (big && Math.abs(u) < 0.62) continue;       // tall pieces frame the picture, they do not stand in it
      const x = cam.x + half * u, size = (big ? 0.85 : 0.8) + rnd() * 0.4, r = room * size; if (e < 9) continue;
      if (lay.rafts.some((f) => toRope(f, x, z) < r + 1.9)) continue;                 // a raft needs room on its way
      if ((lay.islands || []).some((o) => Math.hypot(o.x - x, o.z - z) < o.rim + r + 0.5)) continue;            // and a turning island
      if (ropes.some(([a, b]) => toLine(x, z, a, b) < r + 0.6)) continue;
      if (land.near(x, z, r * 0.8) > -0.5 || things.some((t) => Math.hypot(t.x - x, t.z - z) < r + 1.75 * t.size) || extras.some((o) => Math.hypot(o.x - x, o.z - z) < (r + o.r) * (o.model === model ? 1.8 : 0.95))) continue;
      if (wall && lines.some(([a, b]) => toLine(x, z, a, b) < wall * size + 1.3)) continue; if (covers(x, 0, z, w * size, high * size)) continue;
      extras.push({ model, x, y: 0, z, turn: rnd() * TAU, size, r, floats, wall: wall * size }); left--;
    }
  }
  if (pieces.skirt) real.forEach((t, i) => { if (t.kind === 'lamp') extras.push({ model: pieces.skirt[i % pieces.skirt.length], x: t.x, y: 0, z: t.z, turn: rnd() * TAU, size: t.size, r: 1.7 * t.size, floats: false, wall: 0 }); });      // leaves that float round the foot of a lotus
  // heavy dark rocks in the lower corners give the picture depth: as near as the lower edge of the screen allows
  if (pieces.fore) for (const s of [-1, 1]) for (const back of [0, 1.5, 3, 5]) {
    const size = lay.kind === 'wide' ? 0.95 : 0.62, low = Math.atan(cam.h / 2 / cam.f) - cam.pitch, z = cam.z - cam.y / Math.tan(low) - 0.4 - back, e = toScreen(cam, cam.x, 0, z)[2], x = cam.x + s * e * cam.w / 2 / cam.f * (lay.kind === 'wide' ? 0.97 : 0.94);
    if (covers(x, 0, z, 2.6 * size, 2 * size) || things.some((t) => Math.hypot(t.x - x, t.z - z) < 1.7 * t.size + 2.6 * size) || extras.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2 * size)) continue; extras.push({ model: pieces.fore, x, y: -0.1, z, turn: s < 0 ? 0.3 : Math.PI - 0.5, size, r: 3 * size }); break;
  }
  if (clear) for (let i = extras.length; i--;) if (clear(extras[i])) extras.splice(i, 1);                      // the small guest needs this place (friends.js)
  const walls = [...extras.filter((e) => e.wall).map((e) => [e.x, e.z, e.wall]), ...isles.filter((i) => i.trunk).map((i) => [...i.trunk, 0.5])];
  return {
    isles, extras,
    /** How far stray light runs from here until it lands on something you can see. */
    reach(x, z, angle) { let far = land.reach(x, z, angle, lay.beam); const c = Math.cos(angle), s = Math.sin(angle); for (const [a, b, r] of walls) { const k = (a - x) * c + (b - z) * s, o = Math.abs((a - x) * s - (b - z) * c); if (k > 0.5 && o < r) far = Math.min(far, k - Math.sqrt(r * r - o * o)); } return Math.min(far, FAR); },
  };
}
