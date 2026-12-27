// The voices of rifles that are not worked with a bolt (set 'arms': fetched when one of them is worn). Same form as SOUNDS in game.js; until a file is there the bolt stands in.
const ALL = {
  'arm-drum': { seconds: 0.7, prompt: 'Big revolving drum of a fairground-like brass machine turns one step and locks: quick ratchet, oiled bearing, one firm bright click, close, dry, no echo' },
  'arm-charge': { seconds: 1.3, prompt: 'Row of glass bulbs fills with warm light: soft rising glassy hum with a small brass pump stroke at the start and a tiny clear chime when full, close, dry, gentle' },
  'arm-hammer': { seconds: 0.9, prompt: 'Old silver hammer lock of a hand-made rifle is cocked slowly with the thumb: two deep soft clicks of a fine clockwork, a little wood creak, close, dry' },
};
for (const k in ALL) ALL[k].set = 'arms';
export const SOUNDS = ALL;
