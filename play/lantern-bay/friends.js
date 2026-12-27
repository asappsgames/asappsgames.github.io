// The small guests: every chapter has an animal of its own, and it is shy. After the first puzzle that somebody solves with the fewest turns and without a hint it looks out for the first time; the more of them there are in this
// chapter, the nearer it comes. In the end it sits beside the puzzle, is glad about every lamp and lets itself be tapped. Nothing of the puzzle depends on it, and it never sits where it would hide something.
// The shell counts and keeps (load(id, { trust })); here is where the animal sits and what it does. Models: dev/lantern-bay/friends/friends.py, one small file for each chapter, fetched when the puzzle already runs.
import { FLARE, SOFT } from './fx.js';
import { fetchModels } from './models.js';
import { hiding, placesOf, toScreen, touchArea } from './view.js';
import { TAU, clamp, damp, ease, lerp, lin, random } from './tools.js';

/** From how many perfect puzzles on it sits far away, comes near, and is a friend. */
export const TRUST = [1, 4, 8];
/** How many of these steps a number of perfect puzzles is worth: 0 to 3. */
export const stageOf = (n) => TRUST.filter((t) => n >= t).length;
/** size. y: how high it is above the water. comes: how it appears (nothing said: out of the water, down: out of the clouds below, above: from the roof of the cave). light: [x, y, z, colour, size, how bright]. voice: [sound, volume, speed, seconds later]. */
const KINDS = {
  harbour: { size: 1.15, bob: 1, voice: [['surface', 0.16, 2.6, 0], ['window', 0.16, 1.9, 0.05], ['window', 0.14, 2.1, 0.19]] },
  sound: { size: 1.15, bob: 0.2, voice: [['seal', 0.30, 1.25, 0]] },
  lagoon: { size: 1.15, bob: 0, voice: [['koi', 0.5, 0.8, 0], ['window', 0.10, 1.25, 0.08]] },
  isle: { size: 1.05, bob: 0, voice: [['window', 0.22, 2.4, 0], ['window', 0.20, 2.4, 0.13], ['window', 0.22, 2.7, 0.26]] },
  sky: { size: 1.15, bob: 1.6, y: 1.0, comes: 'down', voice: [['hum', 0, 1, 0], ['hint', 0.12, 0.5, 0]] },
  deep: { size: 1.2, bob: 2.2, y: 1.1, voice: [['deep-bubbles', 0.34, 1.25, 0]] },
  'harbour-night': { size: 1.15, bob: 1.2, light: [0, 0.55, 0.16, '#ffb45c', 1.6, 0.55], voice: [['surface', 0.14, 2.2, 0], ['window', 0.16, 1.5, 0.1]] },
  'sound-night': { size: 1.15, bob: 0, voice: [['frost', 0.12, 1.5, 0], ['window', 0.12, 1.12, 0.08]] },
  'lagoon-night': { size: 1.1, bob: 0.7, light: [0, 0.62, -0.18, '#6ffff0', 1.8, 0.28], voice: [['koi', 0.6, 0.55, 0], ['koi', 0.5, 0.62, 0.16]] },
  'isle-night': { size: 1.15, bob: 0, light: [0.2, 0.62, -0.1, '#ff9a4a', 1.7, 0.30], voice: [['vent', 0.22, 1.4, 0]] },
  'sky-night': { size: 1.15, bob: 1.6, y: 1.0, comes: 'down', light: [0, 0.60, 0.50, '#ffe6b0', 0.7, 0.40], voice: [['window', 0.20, 2.5, 0], ['window', 0.16, 2.5, 0.10], ['window', 0.12, 2.5, 0.20]] },
  'deep-night': { size: 1.1, bob: 0, light: [0, 0.285, 0.50, '#fff0dc', 1.5, 0.60], voice: [['deep-bubbles', 0.30, 0.9, 0]] },
  grotto: { size: 1.1, bob: 0, light: [0, 1.04, 0.42, '#ffdc92', 1.1, 0.5], voice: [['window', 0.18, 0.9, 0], ['window', 0.14, 1.12, 0.12]] },
  'grotto-night': { size: 1.05, bob: 2.4, y: 1.5, comes: 'above', light: [0, 0.31, 0.40, '#ffc878', 1.0, 0.45], voice: [['window', 0.12, 2.9, 0], ['window', 0.12, 3.2, 0.07], ['window', 0.10, 2.9, 0.14]] },
  garden: { size: 1.2, bob: 0.2, voice: [['window', 0.14, 1.7, 0], ['window', 0.12, 1.5, 0.09], ['window', 0.14, 1.9, 0.18]] },
  'garden-night': { size: 1.15, bob: 0.2, voice: [['ratchet', 0.12, 2.6, 0], ['ratchet', 0.12, 2.6, 0.25], ['window', 0.16, 2, 0.5]] },
};
const HEARTS = lin('#ffc27a');

/** One for every bay that is open. place: from openPlace. hear: { play, pan }. base: where the model files are. */
export function makeFriend(place, hear, base) {
  const { fx, bay } = place, M = new place.THREE.Matrix4(), Q = new place.THREE.Quaternion(), E = new place.THREE.Euler(), P = new place.THREE.Vector3(), S = new place.THREE.Vector3(), rnd = random(31), meshes = {}, asked = new Set();
  let kind = null, id = '', stage = 0, at = null, out = 0, want = false, hop = -1, spin = 0, yaw = 0, look = null, clock = 0, next = 0, party = false, first = false, gone = false, cheers = 0;

  function fetch_(name) { if (asked.has(name)) return; asked.add(name); fetchModels(`${base}friends/${name}.bin`).then(({ friend }) => { if (gone) return; const m = meshes[name] = place.many(place.geometry(friend, { aInst: place.live(1, 2) }), place.wood, 1); m.count = 0; }).catch(() => asked.delete(name)); }

  /** Looks for its place: far away (1), nearer (2), or close to the puzzle (3). eye: how the player looks at it. safe: what the buttons cover. least: how large it must be on the screen, in pixels; far away it may be a little larger than it is. */
  function settle(lay, eye, safe, how, least) {
    const base_ = kind.size, room = place.survey(lay.kind), things = placesOf(lay), areas = things.map((t) => touchArea(eye, t)), xs = things.map((t) => t.x), zs = things.map((t) => t.z), found = [], y0 = (kind.comes === 'down' ? 0 : place.sea || 0) + (kind.y || 0), hides = hiding(lay, [eye], []), ropes = lay.rafts.map((r) => [r.spots[0], r.spots.at(-1)]);
    for (let x = Math.min(...xs) - 13; x <= Math.max(...xs) + 13; x += 0.85) for (let z = Math.min(...zs) - 9; z <= Math.max(...zs) + 9; z += 0.85) {
      const [px, py, e] = toScreen(eye, x, y0 + 0.65 * base_, z), s = base_ * clamp(least * e / (1.05 * base_ * eye.f), 1, 1.4), r = 1.05 * s * eye.f / e; if (e < 4 || px - r < safe.left + 6 || px + r > eye.w - safe.right - 6 || py - r < safe.top || py + r > eye.h - safe.bottom - 6 || r < 9) continue;
      let near = 1e9; for (const t of things) near = Math.min(near, Math.hypot(t.x - x, t.z - z) - 2.0 * t.size); if (near < 1.0 * s || near > 16) continue; if (room.near(x, z, 1.15 * s) > -0.5 || lay.plan.boats.some(([, bx, bz]) => Math.hypot(bx - x, bz - z) < 3.2) || (lay.islands || []).some((o) => Math.hypot(o.x - x, o.z - z) < o.rim + s)) continue;
      if (ropes.some(([a, b]) => { const dx = b.x - a.x, dz = b.z - a.z, k = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz + 1e-6)); return Math.hypot(x - a.x - dx * k, z - a.z - dz * k) < 2.6 * s; })) continue;
      if (areas.some((a) => Math.hypot(px - a.x, py - clamp(py, a.y, a.foot)) < r + a.r * 1.05) || hides(x, y0 + 0.65 * s, z, 0.9 * s) || room.hides(eye, x, y0 + 0.4, z)) continue;                    // it hides nothing, and nothing hides it
      found.push({ x, y: y0, z, s, r, near });
    }
    if (!found.length) return null; const size = Math.max(...found.map((p) => p.r)), score = [0, (p) => p.near * 2.0 - Math.abs(p.r - 14) * 0.35 - p.z * 0.10, (p) => -Math.abs(p.near - 4.5) - Math.abs(p.r - 0.75 * size) * 0.25, (p) => Math.min(p.r, 46) * 0.55 - p.near * 0.8][how]; return found.reduce((a, b) => (score(b) > score(a) ? b : a));
  }
  /** What of the rocks and leaves round the puzzle has to go, because it lies in this place or would hide it. */
  function clears(lay, eye) {
    const { x, y, z, s } = at, sizes = Object.fromEntries([...lay.pieces.loose, ...lay.pieces.floats].map(([name, r, h]) => [name, [r, h]])), l = Math.hypot(eye.x - x, eye.z - z), ux = (eye.x - x) / l, uz = (eye.z - z) / l, rise = (eye.y - y - 0.4) / l;
    return (e) => { const [r0, h] = sizes[e.model] || [2.4, 3], r = r0 * (e.size || 1), k = (e.x - x) * ux + (e.z - z) * uz; return Math.hypot(e.x - x, e.z - z) < 0.8 * r + 1.0 * s || (k > 0 && Math.hypot(e.x - x - ux * k, e.z - z - uz * k) < r + 0.9 * s && y + 0.3 + rise * k < h * (e.size || 1)); };
  }
  function appear(yes) { if (yes === want) return; want = yes; if (!at) return; const { s } = at; if (!kind.comes) { fx.ripple(at.x, at.z, 0.45, 0.5 * s, 1.8, 2.4); fx.ripple(at.x, at.z, 0.28, 0.4 * s, 1.5, 2.4, 0.16); } if (yes) { yaw = facing(null) + (rnd() - 0.5) * 1.6; } }
  function voice(k = 1) { if (at) for (const [name, volume, rate, delay] of kind.voice) if (volume) hear.play(name, { volume: volume * k, rate: rate * (0.97 + 0.06 * rnd()), delay, pan: hear.pan(at.x, 1, at.z) }); }
  function jump(high = 1) { hop = 0; cheers = high; }
  /** Which way it has to turn to look at something; null: at the player. */
  const facing = (to) => { const x = to ? to.x : place.cam.position.x, z = to ? to.z : place.cam.position.z; return Math.atan2(x - at.x, z - at.z); };

  return {
    /** A puzzle is about to be put on the water. chapter: whose animal it is, '' for none. trust: how many puzzles of this chapter are solved perfectly already. eye: how the player will look at it. -> which rocks and leaves have to make room (dress.js), or null */
    arrange(chapter, trust, lay, eye, safe) {
      if (id && meshes[id]) meshes[id].count = 0; id = KINDS[chapter] ? chapter : ''; kind = KINDS[chapter] || null; at = null; out = 0; want = party = first = false; hop = -1; look = null; clock = 0; next = 2.2; stage = stageOf(trust || 0); if (!kind) return null; const how = Math.max(1, stage);
      at = settle(lay, eye, safe, how, how > 1 ? 24 : 16) || settle(lay, eye, safe, how, 0); if (!at) { id = ''; kind = null; return null; } return clears(lay, eye);
    },
    /** The puzzle runs, there is time to fetch the model. */
    ready() { if (kind) fetch_(id); },
    /** A lamp has started to burn. */
    lamp(l) { if (!kind) return; look = l; if (stage === 1 && !party) next = Math.min(next, clock + 0.25); else if (want) { jump(0.8); voice(0.5); } },
    /** The player has turned something: it looks there. */
    see(m) { look = m; },
    /** Solved. perfect: with the fewest turns and without a hint. */
    finish(perfect) { if (!kind) return; first = stage === 0; party = perfect; look = null; next = clock + (first ? 2.0 : 1.1); },
    /** Where it is on the screen, or null. */
    touch(eye) { if (!at || !meshes[id] || out < 0.5) return null; const [x, y, e] = toScreen(eye, at.x, at.y + 0.6 * at.s, at.z); return { x, y, r: 1.05 * at.s * eye.f / e }; },
    /** A tap on it. The shy one dives, the friend turns a somersault of joy. */
    tap() { look = null; voice(stage > 1 || party ? 1 : 0.6); if (stage < 2 && !party) { appear(false); next = clock + 5; return; } jump(1.25); if (stage > 2) spin = TAU; for (let i = 0; i < (stage > 2 ? 16 : 7); i++) { const a = rnd() * TAU, v = 0.4 + rnd() * 1.0; fx.spark(at.x + Math.cos(a) * 0.5, at.y + 1.1 * at.s, at.z + Math.sin(a) * 0.5, Math.cos(a) * v, 1.0 + rnd() * 1.6, Math.sin(a) * v, 0.8 + rnd() * 0.7, 0.08 + rnd() * 0.06, HEARTS, 0.8, 1.2); } },
    /** Something of it can be seen. */
    get here() { return out > 0.02; }, get id() { return id; }, get seat() { return at; }, get stage() { return stage; },
    move(t, dt, playing) {
      const m = meshes[id]; if (!kind || !m) return; clock += dt; const { s } = at;
      if (clock > next) { // when it comes and when it goes
        if (party) { if (!want) { appear(true); jump(1); voice(0.9); } else { jump(0.7 + 0.5 * rnd()); if (rnd() < 0.3) voice(0.4); } next = clock + (first ? 2.6 : 1.5) + rnd() * 1.6; }
        else if (!playing) next = clock + 0.5;
        else if (stage > 1) { if (!want) { appear(true); if (stage > 2) { jump(1); voice(0.7); } } else if (rnd() < 0.3) look = null; next = clock + 3 + rnd() * 5; }
        else if (stage === 1) { appear(!want); next = clock + (want ? 5 + rnd() * 4 : 5 + rnd() * 7); }
        else next = clock + 9;
      }
      out = clamp(out + (want ? dt / 0.75 : -dt / 0.5)); if (out <= 0) { m.count = 0; return; } m.count = 1;
      const e = ease(out), bounce = want ? e + 0.16 * Math.sin(Math.PI * clamp(out * 1.0)) * (1 - out) : e, deep = kind.comes === 'down' ? 7 : kind.comes === 'above' ? -14 : 1.5 * s; if (hop >= 0 && (hop += dt) > 0.62) hop = -1; const h = hop < 0 ? 0 : Math.sin(Math.PI * hop / 0.62), land = hop < 0 ? 0 : Math.exp(-(((hop - 0.60) / 0.07) ** 2)) + 0.6 * Math.exp(-((hop / 0.06) ** 2));
      if (at) { const goal = facing(look && playing ? look : null) + 0.16 * Math.sin(t * 0.43 + 1) ; let turn = goal - yaw; turn -= TAU * Math.round(turn / TAU); yaw += turn * (1 - Math.exp(-3.4 * dt)); } const whirl = spin > 0 ? (spin = Math.max(0, spin - dt * TAU / 0.62)) : 0;
      const bob = kind.bob * (0.045 * Math.sin(t * 1.5 + 2) + 0.02 * Math.sin(t * 2.7)), breathe = 0.012 * Math.sin(t * 2.3), y = at.y + bob - (1 - bounce) * deep + 0.62 * s * h * cheers, size = s * (kind.comes ? 1 : lerp(0.55, 1, e));
      Q.setFromEuler(E.set(0.03 * kind.bob * Math.sin(t * 1.1) - 0.10 * h, yaw + whirl, 0.04 * kind.bob * Math.sin(t * 1.35 + 1), 'YXZ')); m.setMatrixAt(0, M.compose(P.set(at.x, y, at.z), Q, S.set(size * (1 + 0.10 * land - 0.05 * h - breathe), size * (1 - 0.14 * land + 0.08 * h + breathe * 2), size * (1 + 0.10 * land - 0.05 * h - breathe)))); m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aInst.setXY(0, 0.30 + 0.12 * h, 2); m.geometry.attributes.aInst.needsUpdate = true;
      fx.spot(at.x, at.z, 3.2 * s, 0.22 * e); if (kind.light) { const [lx, ly, lz, c, big, k] = kind.light, col = (kind.tint ||= lin(c)), a = yaw + whirl, cs = Math.cos(a), sn = Math.sin(a), f = k * e * (0.9 + 0.1 * Math.sin(t * 7.3) * Math.sin(t * 3.1)), x = at.x + (lx * cs + lz * sn) * size, z = at.z + (lz * cs - lx * sn) * size; fx.sprite(x, y + ly * size, z, big * s, col, 0.34 * f, SOFT); fx.sprite(x, y + ly * size, z, 0.55 * big * s, col, 0.6 * f, FLARE, 0.05); fx.glow(x, z, 3.4 * s, col, 0.45 * f); }
    },
    dispose() { gone = true; },
  };
}
