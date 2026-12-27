// How the parts of the garage (parts.js) look, by id. null: what the car comes with. Colours are light in linear numbers (lin() turns a hex colour into them).
import { V3, lin } from './util.js';

/** paint: seen straight on. edge: towards the outline, darker and often a little different. metal: 0 solid lacquer .. 1 metallic. flake: sparkle in the metal. second: stripe, brake calipers and hubs. */
export const PAINTS = {
  own: null,
  coral: { paint: lin('#ff4f3f', 0.86), edge: lin('#b01f3a', 0.5), metal: 0, flake: 0, second: lin('#f4f0e6', 0.85) },
  ink: { paint: lin('#16276e', 0.62), edge: lin('#3a0f5e', 0.45), metal: 1, flake: 1.9, second: lin('#c9d4e6', 0.85) },
  lagoon: { paint: lin('#0f86b0', 0.80), edge: lin('#0a2f78', 0.5), metal: 0.15, flake: 0.1, second: lin('#f4c04a', 0.9) },
  mint: { paint: lin('#8fe6bd', 0.80), edge: lin('#3a9ab0', 0.5), metal: 0, flake: 0, second: lin('#0f3f5a', 0.7) },
  ash: { paint: lin('#868d98', 0.80), edge: lin('#4a5468', 0.5), metal: 0.1, flake: 0, second: lin('#ff6a1f', 0.9) },
  pearl: { paint: lin('#f3e6d8', 0.84), edge: lin('#c98fa8', 0.55), metal: 0.35, flake: 0.7, second: lin('#b01a3a', 0.8) },
  gold: { paint: lin('#e79c1c', 0.95), edge: lin('#8a3205', 0.55), metal: 1, flake: 1.5, second: lin('#1a1a20', 0.6) },
  plum: { paint: lin('#8c1560', 0.72), edge: lin('#2a0a6a', 0.5), metal: 1, flake: 1.7, second: lin('#ffb84a', 0.9) },
};
/** Multiplies the blue heart and the orange tail of the nitro flame. */
export const FLAMES = { blue: null, rose: new V3(1.7, 0.30, 0.85), violet: new V3(1.15, 0.38, 1.7), green: new V3(0.35, 1.6, 0.55), white: new V3(1.15, 1.5, 1.5) };
/** Light under the car. */
export const GLOWS = { none: null, magenta: lin('#ff2a93', 1.4), cyan: lin('#19d8ff', 1.3), amber: lin('#ff9a2e', 1.4), lime: lin('#6cff3a', 1.1), violet: lin('#7a4bff', 1.7) };
/** Patterns over the paint, in the second colour. sheet: picture made by make_livery.py; turn: a number, never seen in the mirror; twin: two stripes along the middle, no picture. Where they sit on a car: fit in garage.js. */
export const LIVERIES = { none: null, twin: { twin: true }, arrow: { sheet: 'arrow' }, checker: { sheet: 'checker' }, waves: { sheet: 'waves' }, stars: { sheet: 'stars' }, flames: { sheet: 'flames' }, number: { sheet: 'number-', own: true, turn: true } };
/** What stands on the roof (roof.bin, make_roof.py). still, move: names of the models; how: 'wave' in the wind or 'spin' with the speed; tip: it needs only a small place (fit.tip in garage.js), not a roof. */
export const ROOFS = { none: null, lamps: { still: 'lamps' }, surf: { still: 'surf' }, box: { still: 'box' }, flag: { still: 'pole', move: 'cloth', how: 'wave', tip: true }, pinwheel: { still: 'stick', move: 'wheel', how: 'spin', tip: true } };
/** sign: number of the wide sign (pictures.js) with symbol and marks. */
export const PLATES = {
  moon: { sign: 0, back: lin('#0c1230'), ink: lin('#ffe9b0', 1.1) }, star: { sign: 4, back: lin('#f2f0ea', 0.8), ink: lin('#b01228', 0.8) }, wave: { sign: 3, back: lin('#e9f2f7', 0.8), ink: lin('#0a4a9a', 0.8) },
  fish: { sign: 2, back: lin('#ff8a1f', 0.8), ink: lin('#1a0d06') }, leaf: { sign: 6, back: lin('#0d3d2a'), ink: lin('#c8f2a0', 0.9) }, peak: { sign: 7, back: lin('#f4c93a', 0.8), ink: lin('#14100a') },
};
