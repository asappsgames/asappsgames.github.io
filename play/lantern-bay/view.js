// From a puzzle on whole-number places to a bay on a screen: where everything stands, how large it is, and where the camera has to be.
// Pure maths, no three.js: the maker uses the same functions to prove that every thing can be seen and touched.
import { BEAM, HIGH, PLANS, planOf } from './plan.js';
import { makePuzzle } from './rules.js';
import { moor } from './rafts.js';
import { turned } from './islands.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;

/** Which composition a screen gets. 'short' is an upright phone with little height: it stands like 'tall', with some numbers of its own. */
export const kindOf = (w, h) => (w / h >= 1 ? 'wide' : w / h > 0.53 && h < 900 ? 'short' : 'tall');

/**
 * A level in one of its two compositions. level.tall and level.wide are [x, z, unit, spin, lift]: where the first mirror stands, how long one
 * whole-number step is, and by how many eighths the rest is turned round it. lift (may be missing): how much more from above the camera looks at this puzzle (radians), so that no light seems to touch a thing it passes. The tower always shines straight at the first mirror,
 * so the eight directions of a puzzle lie differently in every bay, and nothing looks like a board.
 */
export function layOut(level, kind) {
  const bay = level.bay || level.place, usual = planOf(bay, kind), [x, z, unit, spin, up = 0] = level[kind] || level.tall, puzzle = makePuzzle(level, spin), flat = usual.large && puzzle.things.length >= LARGE ? { ...usual, ...usual.large } : usual, lift = Math.min(up, liftMost(flat)), plan = lift ? { ...flat, pitch: flat.pitch - lift } : flat, [sx, , sz] = plan.source;      // plan.large: how the camera looks at a puzzle of many things (a little more from above, so that they stand clear of each other)
  const turn = Math.atan2(z - sz, x - sx) - puzzle.into * TAU / 8;                   // world angle of direction 0
  const c = Math.cos(turn), s = Math.sin(turn), first = puzzle.things[0];
  const grow = kind === 'wide' && puzzle.things.length < FEW ? 1.24 : 1, beam = plan.beam || (grow > 1 ? HIGH : BEAM);                    // few things on a wide screen are larger and stand nearer to the eye
  const things = puzzle.things.map((t) => {
    const i = (t.i - first.i) * unit, j = (t.j - first.j) * unit, wx = x + i * c - j * s, wz = z + i * s + j * c;
    return { kind: t.kind, value: t.value, pair: t.pair, x: wx, y: beam, z: wz, size: sizeAt(plan, wz) * grow * (t.kind === 'lamp' ? 0.96 : 1) };
  });
  /** Where the place [p, q] of the puzzle lies in the world, and how large a thing is there. */
  const sizeOf = (wz) => sizeAt(plan, wz) * grow, put = (p, q) => { const i = (p - first.i) * unit, j = (q - first.j) * unit, wz = z + i * s + j * c; return { x: x + i * c - j * s, y: beam, z: wz, size: sizeOf(wz) }; };
  // turning islands (islands.js): the hub, how far its rim is, which things stand on it, and where each of them stands after one, two and three quarters. off: from the hub, for a turn that is still going on
  const islands = (puzzle.fleet?.islands || []).map(({ hub, on }) => {
    const o = put(...hub), off = on.map((n) => [things[n].x - o.x, things[n].z - o.z]), far = Math.max(...off.map(([a, b]) => Math.hypot(a, b))); return { ...o, on, off, far, rim: far + 1.55 * o.size, others: [1, 2, 3].flatMap((q) => on.map((n) => ({ ...things[n], ...put(...turned(hub, puzzle.things[n].i, puzzle.things[n].j, q)), size: sizeOf(put(...turned(hub, puzzle.things[n].i, puzzle.things[n].j, q)).z) * (things[n].kind === 'lamp' ? 0.96 : 1), of: things[n] }))) };
  });
  // geared gardens are exactly so large that their rims touch. fit: how much each had to grow or shrink for that (the maker wants it near 1)
  for (const [a, b] of level.gears || []) { const p = islands[a], q = islands[b], fit = Math.hypot(p.x - q.x, p.z - q.z) / (p.rim + q.rim); for (const o of [p, q]) { o.rim *= fit; o.fit = fit; } }
  return { kind: kind === 'wide' ? 'wide' : 'tall', shape: kind, islands, gears: level.gears || [], sizeOf, beam, plan, pieces: PLANS[bay].pieces, puzzle, turn, things, unit, spin, lift,
    rafts: moor(puzzle, (p, q) => { const i = (p - first.i) * unit, j = (q - first.j) * unit, wz = z + i * s + j * c; return { kind: 'mirror', x: x + i * c - j * s, y: beam, z: wz, size: sizeAt(plan, wz) * grow }; }) };       // where every raft can lie
}
/** How far a puzzle may lift the camera in this composition: the horizon stays below the top tenth of the picture, for the sky belongs to every bay. On upright screens (their lens is wider) a puzzle that lies in a flat band may go a little further, for there it needs the depth more. */
export const liftMost = (plan) => { const upright = plan.fov >= 50; return clamp(Math.atan((upright ? 0.91 : 0.8) * Math.tan(plan.fov * TAU / 720)) + plan.pitch, 0, upright ? 0.13 : 0.09); };
/** Below this many things a puzzle counts as small. */
export const FEW = 6;
/** From this many things on it counts as large. */
const LARGE = 10;
const sizeAt = (plan, z) => lerp(plan.size[0], plan.size[1], clamp((z + 26) / 38));

/** Everywhere where a thing can stand: where it is at the start, other moorings of rafts, and the other quarters of turning islands. */
export const placesOf = (lay) => [...lay.things, ...lay.rafts.flatMap((r) => r.spots), ...(lay.islands || []).flatMap((o) => o.others)];
/** World angle of a light direction, and of the normal of a mirror in position `turn`. */
export const lightAngle = (lay, d) => lay.turn + d * TAU / 8;
export const mirrorAngle = (lay, turn) => lay.turn + turn * TAU / 16;
/** World angle in which a twin shell looks, also in the middle of a turn. It carries the angle of a mirror in the same position, so everything that turns mirrors turns shells too, twice as far. */
export const lookAngle = (lay, t) => 2 * t.angle - lay.turn;

/**
 * The camera that shows everything that matters inside the free part of the screen, as close as it can.
 * safe: { top, right, bottom, left } in CSS pixels, where buttons and numbers lie.
 * Looking direction and lens are fixed by the plan, so this is only a matter of moving: each edge of the free part gives a line
 * that the outermost thing may touch, and where the lines of two opposite edges meet is the nearest place that works.
 */
export function frame(lay, w, h, safe = {}, yaw = 0) {
  const { plan } = lay, points = []; for (const t of placesOf(lay)) points.push([t.x - 1.25 * t.size, t.y, t.z], [t.x + 1.25 * t.size, t.y, t.z], [t.x, t.y - 2.6 * t.size, t.z + 0.9 * t.size], [t.x, t.y + 1.35 * t.size, t.z]);
  if (plan.source) points.push([plan.source[0] - 1.7, plan.source[1] + 0.9, plan.source[2]], [plan.source[0] + 1.7, plan.source[1], plan.source[2]], ...(lay.things.length >= FEW && plan.show || []));                       // a small puzzle fills the picture by itself
  return aim(points, yaw ? { pitch: plan.pitch, fov: plan.fov, yaw } : plan, w, h, safe, plan.low);                   // plan.low: 0.5 (also when missing) = in the middle of the height that is free, more = lower, so more sky
}
export function aim(points, { pitch, fov, yaw = 0 }, w, h, { top = 0, right = 0, bottom = 0, left = 0 } = {}, low = 0.5) {
  const pad = Math.min(w, h) * 0.02 + 6, f = h / 2 / Math.tan(fov * TAU / 720), sp = Math.sin(pitch), cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
  const R = (w / 2 - right - pad) / f, L = (w / 2 - left - pad) / f, U = (h / 2 - top - pad) / f, D = (h / 2 - bottom - pad) / f;   // slopes of the four edges
  let r = -1e9, l = 1e9, u = -1e9, d = 1e9;
  for (const [x, y, z] of points) {
    const a = x * cy - z * sy, q = x * sy + z * cy, b = y * cp + q * sp, e = y * sp - q * cp;                 // to the right, up, and away from the eye
    r = Math.max(r, a - R * e); l = Math.min(l, a + L * e); u = Math.max(u, b - U * e); d = Math.min(d, b + D * e);
  }
  const back = Math.max((r - l) / (R + L), (u - d) / (U + D)), a = lerp(r - R * back, l + L * back, 0.5), b = lerp(u - U * back, d + D * back, low);   // where there is room to spare, `low` says how it is shared
  const q = b * sp + back * cp, y = b * cp - back * sp;
  return { x: a * cy + q * sy, y, z: q * cy - a * sy, pitch, yaw, fov, f, w, h, back };
}

const THUMB = 40, ROW = 0.72, LOW = 0.80, FIELD = 0.365, EDGE = 5;
/**
 * Upright: what one plays with lies where the thumb is. If the nearest thing stands higher than ROW of the picture, the camera climbs until it stands there; the room that is left over goes to the sky.
 * Puzzles that lie in a flat band take up at least FIELD of the free height: for them the camera climbs on, for from above they are deeper, until the nearest thing stands at LOW, and then
 * comes nearer, until the outermost things stand EDGE pixels from the sides.
 */
function thumbs(lay, p, w, h, { top = 0, bottom = 0 }) {
  const all = placesOf(lay), free = h - top - bottom, sp = Math.sin(p.pitch), cp = Math.cos(p.pitch), until = (ok, step) => { if (ok(0)) return 0; let k = 0; for (; step > 0.004; step /= 2) if (!ok(k + step)) k += step; return k; };
  const seen = (q) => { let foot = -1e9, head = 1e9, left = 1e9, right = -1e9; for (const t of all) { const a = touchArea(q, t); foot = Math.max(foot, a.foot); head = Math.min(head, a.y - a.r); left = Math.min(left, a.x - a.r); right = Math.max(right, a.x + a.r); } for (const o of lay.islands || []) { left = Math.min(left, toScreen(q, o.x - o.rim, 0.4, o.z)[0] + EDGE); right = Math.max(right, toScreen(q, o.x + o.rim, 0.4, o.z)[0] - EDGE); } return { row: foot / h, field: (foot - head) / free, left, right: w - right }; };
  const climb = (q) => { const at = (up) => ({ ...q, y: q.y + up * cp, z: q.z + up * sp }); return at(until((up) => { const { row, field } = seen(at(up)); return row >= LOW || (row >= ROW && field >= FIELD); }, 4)); };
  const near = (k) => { let q = { ...p, y: p.y + k * sp, z: p.z - k * cp }; for (let i = 0; i < 3; i++) { const { left, right } = seen(q); q = { ...q, x: q.x + (left - right) / 2 * q.back / q.f }; } return climb(q); };
  const q = climb(p); if (seen(q).field >= FIELD) return q; return near(until((k) => { const a = seen(near(k)); return a.field >= FIELD || Math.min(a.left, a.right) < EDGE; }, 2));
}
/**
 * A low window: the tower needs so much of the height that everything one plays with gets tiny. There the camera comes closer, until the smallest mirror is THUMB pixels wide, the puzzle fills the free part
 * of the screen, or one thing would begin to cover another. Everything of the puzzle stays inside; only the tower may leave the picture at the top, and its beam comes in from there.
 * p: the pose of frame(). Both poses keep all things inside, and so does every pose between them.
 */
export function closer(lay, p, w, h, safe = {}) {
  if (lay.kind !== 'wide') return thumbs(lay, p, w, h, safe); const all = [...lay.things, ...lay.rafts.flatMap((r) => r.spots.slice(1).map((t) => ({ ...t, of: lay.things[r.mirror] }))), ...(lay.islands || []).flatMap((o) => o.others)], small = (q) => all.reduce((n, t) => (t.kind === 'mirror' || t.kind === 'shell' ? Math.min(n, 2 * touchArea(q, t).r) : n), 1e9); if (small(p) >= THUMB) return p;
  const near = frame({ ...lay, plan: { ...lay.plan, source: null, show: null, low: 1 } }, w, h, safe), was = rooms(p, all); if (near.back >= p.back) return p;
  const at = (k) => ({ ...p, x: lerp(p.x, near.x, k), y: lerp(p.y, near.y, k), z: lerp(p.z, near.z, k), back: lerp(p.back, near.back, k) }); let k = 0; for (let step = 0.5; step > 0.002; step /= 2) { const q = at(k + step); if (small(q) <= THUMB && rooms(q, all).every((r, i) => r >= Math.min(1.02, was[i]) - 0.001)) k += step; } return at(k);
}
/** How much room every two things have between them on the screen: 1 when they just touch, less when one covers the other. The nearer one may cover the rocks of the other, never its disc. of: the same raft at its first mooring. */
function rooms(cam, things) {
  const list = [], areas = things.map((t) => touchArea(cam, t)); for (let i = 0; i < things.length; i++) for (let j = 0; j < i; j++) { const s = things[i], t = things[j]; if (s.of && (s.of === t || s.of === t.of)) continue; const [a, b] = s.z < t.z ? [areas[i], areas[j]] : [areas[j], areas[i]], k = clamp((a.y - b.y) / (b.foot - b.y)); list.push(Math.hypot(a.x - b.x, a.y - b.y - (b.foot - b.y) * k) / (a.r + b.r)); } return list;
}

/** A place on the screen, `e` metres away along the view -> [x, y, z] in the world: the way back of toScreen. */
export function fromScreen(cam, px, py, e) {
  const a = (px - cam.w / 2) * e / cam.f, b = (cam.h / 2 - py) * e / cam.f, sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), q = b * sp - e * cp;
  return [cam.x + a * cy + q * sy, cam.y + b * cp + e * sp, cam.z - a * sy + q * cy];
}

/** World place -> [x, y, distance along the view] in CSS pixels. */
export function toScreen(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
  const a = dx * cy - dz * sy, q = dx * sy + dz * cy, b = dy * cp + q * sp, e = dy * sp - q * cp;
  return [cam.w / 2 + cam.f * a / e, cam.h / 2 - cam.f * b / e, e];
}

/** Where a finger can touch a thing: from the middle of its disc down to its foot, in CSS pixels. */
export function touchArea(cam, t) {
  const a = toScreen(cam, t.x, t.y, t.z), b = toScreen(cam, t.x, t.y - 1.5 * t.size, t.z), r = 1.08 * t.size * cam.f / a[2];
  return { x: a[0], y: a[1], r, foot: b[1] };
}

/** How far, in CSS pixels, a point of the screen is from what one sees of a thing: its disc, and below it its narrow foot. 0 or less: on it. a: from touchArea. */
export const offThing = (a, px, py) => Math.min(Math.hypot(px - a.x, py - a.y) - a.r * 1.02, py > a.y && py < a.foot ? Math.abs(px - a.x) - a.r * 0.66 : 1e6, Math.hypot(px - a.x, py - a.foot) - a.r * 0.62);
/**
 * A test for everything that flies about in the finish: would something of radius r at (x, y, z) hide a mirror, a lamp, a prism or a beam
 * from one of these cameras? lines: [[x, y, z], [x, y, z]] for every beam.
 */
export function hiding(lay, cams, lines) {
  const seen = cams.map((cam) => ({ cam, discs: lay.things.map((t) => { const p = toScreen(cam, t.x, t.y, t.z); return [...p, 1.2 * t.size * cam.f / p[2]]; }), lines: lines.map(([a, b]) => [toScreen(cam, ...a), toScreen(cam, ...b)]).filter(([a, b]) => a[2] > 1 && b[2] > 1) }));
  return (x, y, z, r) => seen.some(({ cam, discs, lines: L }) => {
    const p = toScreen(cam, x, y, z), q = r * cam.f / p[2]; if (p[2] < 1) return true;
    if (discs.some((d) => d[2] > p[2] && Math.hypot(d[0] - p[0], d[1] - p[1]) < d[3] + q)) return true;
    return L.some(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy + 1e-6))), far = 1 / ((1 - k) / a[2] + k / b[2]); return far > p[2] && Math.hypot(a[0] + dx * k - p[0], a[1] + dy * k - p[1]) < q + 5; });
  });
}
