// What the range asks the sound man for (dev/sounds-make.mjs). All in the set `range`, fetched when a trial is loaded.
const ALL = {
  'range-gong': { seconds: 5.5, prompt: 'One stroke on a huge old bronze gong hanging free in the open: soft mallet attack, deep warm bloom, shimmering long decay, canyon echo far behind, no music' },
  'range-disc': { seconds: 1.6, prompt: 'Clay disc full of fine powder is hit by a bullet high in the air: crisp dry ceramic crack, soft puff of powder, small shards pattering down, open air' },
  'range-throw': { seconds: 1.4, prompt: 'Big wooden catapult throws a light clay disc: rope creak, dry wooden thwack, short whirring whoosh going away, open canyon' },
  'range-lantern': { seconds: 2.4, prompt: 'Paper lantern bursts into a small firework: soft paper pop, warm whoosh, gentle crackling glitter that fades, night air, no loud bang' },
  'range-glass': { seconds: 1.8, prompt: 'Big blown glass bottle bursts: bright clear crack, singing shards that tinkle away downwards, open air, beautiful not harsh' },
  'range-pop': { seconds: 1.0, prompt: 'Large rubber balloon pops outdoors: round soft pop with a little air, flutter of confetti, friendly, short echo' },
  'range-drum': { seconds: 2.6, prompt: 'One big strike on a giant barrel drum outdoors by something soft and heavy: deep round boom with a wooden body, a wet little splash on top, jungle gorge echo, joyful' },
  'range-up': { seconds: 0.9, prompt: 'Single small golden chime note, warm glockenspiel with a soft breath of air, clean pitch C5, short decay, reward sound for a hit in a row' },
  'range-down': { seconds: 0.9, prompt: 'Two soft falling wooden marimba notes, gentle, a little sad, very short, a streak is over' },
  'range-gold': { seconds: 2.6, prompt: 'Magic golden shimmer: many tiny bells rise quickly and sparkle away, warm and rich, no melody' },
  'range-over': { seconds: 3.2, prompt: 'Time is over: one deep friendly temple bell stroke with a warm low drum under it, slow decay, peaceful' },
};
for (const k in ALL) ALL[k].set = 'range';
export const SOUNDS = ALL;
