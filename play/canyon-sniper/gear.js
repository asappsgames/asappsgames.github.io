// The armoury as plain data: the menus read it too, so nothing here may need three.js. Every rifle and every part is our own design.
// A rifle: weight, bolt (quick), kick, reach: 0..1, what the menus show. need: { rings, bells } that open it; the first of each list is free. hand: how it handles:
//   bolt, reload, raise: seconds to work the bolt, to load a new clip, to bring the scope up. clip: bullets in it. kick: recoil. sway: how restless the shooter gets: the breath lasts 4.2 seconds / sway
//   (the glass itself never wanders). drift: how far the wind pushes the bullet, drop: how long it is on its way, so how far one has to aim ahead (1 = the first rifle; the marks on the glass always tell the truth). edge: seconds of a closing shutter it still smashes through. noise: how fast machines notice (1 = at once)
//   breath: how long the held breath lasts (1 = 4.2 seconds). still: how slow the world gets while it is held (1 = 0.7 of its speed through the glass, see AIMING and HELD in game.js)
// A part changes the picture and, a little, the numbers of the rifle: they are multiplied (edge is added). No part and no rifle is needed to win: dev/canyon-sniper/check.mjs plays every mission with each rifle.
export const RIFLES = [
  { id: 'longhorn', weight: 0.5, bolt: 0.55, kick: 0.5, reach: 0.6, hand: { bolt: 0.95, reload: 1.9, raise: 0.30, clip: 5, kick: 1, sway: 1, drift: 1, drop: 1, edge: 0, noise: 1 } },
  { id: 'heron', weight: 0.25, bolt: 0.95, kick: 0.25, reach: 0.5, need: { rings: 4 }, hand: { bolt: 0.62, reload: 1.6, raise: 0.22, clip: 6, kick: 0.55, sway: 1.15, drift: 1.12, drop: 1.05, edge: 0, noise: 1 } },
  { id: 'anvil', weight: 1, bolt: 0.22, kick: 0.9, reach: 0.9, need: { rings: 10 }, hand: { bolt: 1.35, reload: 2.5, raise: 0.40, clip: 4, kick: 1.7, sway: 0.75, drift: 0.62, drop: 0.80, edge: 0.14, noise: 1.1 } },
  { id: 'whisper', weight: 0.45, bolt: 0.6, kick: 0.3, reach: 0.55, need: { rings: 16, bells: 5 }, hand: { bolt: 0.90, reload: 1.8, raise: 0.28, clip: 5, kick: 0.6, sway: 0.95, drift: 1.08, drop: 1.08, edge: 0, noise: 0.5 } },
  { id: 'carousel', weight: 0.7, bolt: 1, kick: 0.75, reach: 0.45, need: { rings: 26 }, hand: { bolt: 0.36, reload: 3.0, raise: 0.30, clip: 8, kick: 1.35, sway: 1.12, drift: 1.12, drop: 1.05, edge: 0, noise: 1.1 } },
  { id: 'spire', weight: 0.8, bolt: 0.15, kick: 0.6, reach: 1, need: { rings: 38, bells: 12 }, hand: { bolt: 1.55, reload: 2.7, raise: 0.42, clip: 3, kick: 1.1, sway: 0.55, drift: 0.46, drop: 0.60, edge: 0, noise: 1 } },
  { id: 'firefly', weight: 0.15, bolt: 0.45, kick: 0.1, reach: 0.65, need: { rings: 54 }, hand: { bolt: 1.10, reload: 1.5, raise: 0.17, clip: 4, kick: 0.30, sway: 1.05, drift: 0.80, drop: 0.70, edge: 0, noise: 0.8 } },
  { id: 'lullaby', weight: 0.5, bolt: 0.3, kick: 0.4, reach: 0.75, need: { rings: 76, bells: 22 }, hand: { bolt: 1.30, reload: 2.4, raise: 0.34, clip: 4, kick: 0.8, sway: 0.70, drift: 0.90, drop: 0.95, edge: 0, noise: 0.9, breath: 1.9, still: 0.66 } },
];
// small pictures for the pieces that have no colour of their own: what the screen puts into the round field
const icon = (s) => `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${s}</svg>`)}') center/cover`;
const charm_ = (d, c = '#f0bf55') => icon(`<rect width="32" height="32" fill="#2a2430"/><g fill="${c}">${d}</g>`), mark_ = (d) => icon(`<rect width="32" height="32" fill="#8fa3ad"/><g fill="none" stroke="#15181c" stroke-width="3.4" stroke-linecap="round">${d}</g><g fill="none" stroke="#fff6dc" stroke-width="1.5" stroke-linecap="round">${d}</g>`);
export const PARTS = {
  // field: how much world the glass shows (1 = as the first); in a wide one what moves is easier to follow. help: how brightly its ring glows, and how far beside a hit still counts (half of what stands here)
  scope: [
    { id: 'brass' },
    { id: 'wide', need: { bells: 5 }, hand: { field: 1.32 } },                         // short and fat: shows more of the world
    { id: 'amber', need: { rings: 13 }, hand: {} },                                      // yellow glass that finds light in the dark
    { id: 'star', need: { rings: 24 }, hand: { field: 0.74, sway: 0.92 } },             // a long one, for the farthest shots
    { id: 'owl', need: { rings: 31, bells: 10 }, hand: { help: 1.5 } },                 // two eyes: its ring glows, and what is nearly hit is hit
    { id: 'opera', need: { rings: 36 }, hand: { raise: 0.72, field: 1.08 } },           // pearl and gold: it is at the eye in no time
    { id: 'prism', need: { rings: 51 }, hand: { sway: 0.84 } },                         // a cut crystal: one breathes calmer behind it
    { id: 'porthole', need: { bells: 24 }, hand: { field: 1.58, sway: 1.06 } },         // the widest window of all
  ],
  muzzle: [
    { id: 'plain' },
    { id: 'brake', need: { rings: 6 }, hand: { kick: 0.6 } },
    { id: 'long', need: { rings: 18 }, hand: { drift: 0.86, drop: 0.9, raise: 1.1 } },
    { id: 'hush', need: { bells: 9 }, hand: { noise: 0.7, kick: 0.9 } },
    { id: 'tulip', need: { rings: 44 }, hand: { kick: 0.78 } },
    { id: 'serpent', need: { rings: 62 }, hand: { kick: 0.72, reload: 0.94 } },
    { id: 'harp', need: { rings: 82 }, hand: { drift: 0.80 } },
  ],
  stock: [
    { id: 'walnut', color: '#7a4a2a' },
    { id: 'ash', color: '#cdb48c', need: { rings: 3 } },
    { id: 'cherry', color: '#9c3a22', need: { rings: 8 } },
    { id: 'lagoon', color: '#1f7f86', need: { bells: 7 } },
    { id: 'ebony', color: '#2b2320', need: { rings: 21 } },
    { id: 'ember', color: '#ff7a2a', need: { rings: 42, bells: 14 } },
    { id: 'pearl', color: 'linear-gradient(135deg, #f6efe6, #cfe3e4 45%, #efc9d6 75%, #f3ecd8)', need: { rings: 33 } },
    { id: 'jade', color: '#3f8f63', need: { rings: 49 } },
    { id: 'china', color: 'repeating-radial-gradient(circle at 50% 100%, #eef1ee 0 3px, #2a4fa8 3px 5px)', need: { rings: 65 } },
    { id: 'copper', color: 'linear-gradient(135deg, #b8683f, #5fa392)', need: { bells: 17 } },
    { id: 'cosmos', color: 'radial-gradient(circle at 70% 28%, #fff 0 5%, transparent 7%), radial-gradient(circle at 30% 64%, #cfe0ff 0 4%, transparent 6%), linear-gradient(135deg, #0a1030, #2d1450)', need: { rings: 100, bells: 30 } },      // the last piece of all
  ],
  ribbon: [
    { id: 'red', color: '#ff4a26' },
    { id: 'blue', color: '#2d7be0', need: { bells: 2 } },
    { id: 'gold', color: '#f2b63c', need: { bells: 3 } },
    { id: 'mint', color: '#4fcf9e', need: { rings: 11 } },
    { id: 'violet', color: '#8a5be0', need: { rings: 19 } },
    { id: 'snow', color: '#f1ede2', need: { rings: 29 } },
    { id: 'night', color: '#18264f', need: { bells: 11 } },
    { id: 'dawn', color: 'linear-gradient(135deg, #ffcf5a, #ff5a6e 55%, #6a4be0)', need: { rings: 70 } },
    { id: 'candy', color: 'repeating-linear-gradient(120deg, #e3303f 0 5px, #f6efe4 5px 10px)', need: { rings: 41 } },
    { id: 'tiger', color: 'repeating-linear-gradient(100deg, #f08a26 0 6px, #1c1410 6px 9px)', need: { rings: 57 } },
    { id: 'leaf', color: 'linear-gradient(135deg, #f0b632, #e2571c 50%, #8c1f16)', need: { rings: 79 } },
    { id: 'comet', color: 'radial-gradient(circle at 34% 60%, #ffd97a 0 8%, transparent 11%), linear-gradient(60deg, #0b1442 45%, #6a5a30 50%, #0b1442 56%)', need: { rings: 92 } },
  ],
  trail: [
    { id: 'white', color: '#ffffff' },
    { id: 'gold', color: '#ffc247', need: { bells: 8 } },
    { id: 'sky', color: '#6fc4ff', need: { rings: 14 } },
    { id: 'rose', color: '#ff7fa0', need: { rings: 28 } },
    { id: 'spark', color: '#ff8a3a', need: { bells: 13 } },
    { id: 'aurora', color: 'linear-gradient(135deg, #59f0b0, #6a7bff)', need: { rings: 73 } },
    { id: 'ink', color: '#14151f', need: { rings: 46 } },
    { id: 'bubble', color: 'radial-gradient(circle, transparent 0 48%, #bfe9ff 52% 60%, transparent 66%), #3f7f9c', need: { rings: 60 } },
    { id: 'petal', color: '#f3a9bf', need: { bells: 19 } },
    { id: 'meteor', color: 'linear-gradient(135deg, #fff3c4, #ff7a1c 45%, #5a1408)', need: { rings: 95, bells: 26 } },
  ],
  // dangles from the stock and swings with every shot. Looks only
  charm: [
    { id: 'none', color: '#3a3440' },
    { id: 'bell', color: charm_('<path d="M16 7c-5 0-6 5-6 9 0 3-3 4-3 6h18c0-2-3-3-3-6 0-4-1-9-6-9z"/><circle cx="16" cy="25" r="2.4"/>'), need: { bells: 4 } },
    { id: 'key', color: charm_('<path fill-rule="evenodd" d="M16 4a6 6 0 0 1 2 11.600V21h4v3h-4v4h-4V15.600A6 6 0 0 1 16 4zm0 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>'), need: { rings: 23 } },
    { id: 'whale', color: charm_('<path d="M4 17c0-6 6-8 11-7 5 1 7 5 11 4l3-5 1 6-4 4c-4 5-22 6-22-2z"/>', '#e9e2ea'), need: { rings: 47 } },
    { id: 'moon', color: charm_('<path d="M20 5a11 11 0 1 0 6 17A10 10 0 0 1 20 5z"/>'), need: { rings: 67 } },
    { id: 'lantern', color: charm_('<path d="M13 6h6l4 5v11l-4 4h-6l-4-4V11z"/>', '#ff9a3a'), need: { bells: 21 } },
    { id: 'moth', color: charm_('<path d="M16 14C12 5 4 6 4 11s5 7 10 6c-5 1-7 5-5 8s6 0 7-5c1 5 5 8 7 5s0-7-5-8c5 1 10-1 10-6s-8-6-12 3z"/>', '#ffb050'), need: { rings: 86 } },
  ],
  // the lines on the glass. Each has a dark edge and a light core: readable on snow and salt and at night
  mark: [
    { id: 'own', color: mark_('<path d="M16 3v10M16 19v10M3 16h10M19 16h10"/>') },
    { id: 'dot', color: mark_('<circle cx="16" cy="16" r="1.200"/><path d="M3 16h5M24 16h5M16 3v5M16 24v5"/>'), need: { rings: 9 } },
    { id: 'ring', color: mark_('<circle cx="16" cy="16" r="7"/><path d="M3 16h4M25 16h4M16 3v4M16 25v4"/>'), need: { rings: 34 } },
    { id: 'sun', color: mark_('<circle cx="16" cy="16" r="4"/><path d="M16 4v4M16 24v4M4 16h4M24 16h4M7.500 7.500l3 3M21.500 21.500l3 3M7.500 24.500l3-3M21.500 10.500l3-3"/>'), need: { rings: 59 } },
    { id: 'wings', color: mark_('<path d="M13 16C9 11 5 11 3 12c2 6 7 7 10 4zM19 16c4-5 8-5 10-4-2 6-7 7-10 4z"/>'), need: { rings: 89 } },
  ],
};

export const KINDS = ['rifle', ...Object.keys(PARTS)];
const list = (kind) => kind === 'rifle' ? RIFLES : PARTS[kind];
/** fills in what is missing or unknown with the first of each kind */
export const gearOf = (wish = {}) => Object.fromEntries(KINDS.map((k) => [k, (list(k).find((x) => x.id === wish?.[k]) || list(k)[0]).id]));
/** the numbers a rifle handles with, all its parts included. even: the same bullet for everybody (the daily shot) */
export function handling(gear, even = false) {
  const g = gearOf(gear), out = { field: 1, help: 1, breath: 1, still: 1, ...RIFLES.find((r) => r.id === g.rifle).hand };
  for (const k in PARTS) for (const [n, v] of Object.entries(PARTS[k].find((p) => p.id === g[k]).hand || {})) out[n] = n === 'edge' ? out[n] + v : out[n] * v;
  if (even) out.drift = out.drop = 1;
  return out;
}
