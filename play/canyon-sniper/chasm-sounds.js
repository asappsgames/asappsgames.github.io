// What only the salt chasm needs to hear (set 'chasm': the page fetches these files when a mission there is loaded). Same form as SOUNDS in game.js; the lead makes the files.
const ALL = {
  'music-chasm': { seconds: 80, loop: true, music: true, prompt: 'Instrumental desert adventure score, wide, white and strange: plucked saz and dulcimer over long glassy string drones, hand drums like far hooves, a low bowed bass that opens like an abyss, lonely duduk phrases, builds slowly with brass, 92 beats per minute, no vocals' },
  'chasm-air': { seconds: 12, loop: true, prompt: 'Wind over an endless dry salt flat: thin steady hiss of salt grains, soft low breath from a huge hole in the ground, very wide, hot and lonely, calm, seamless loop' },
  'chasm-roll': { seconds: 8, loop: true, prompt: 'Huge wooden sailing ship on iron spoked wheels races over a hard salt crust, heard from some distance: deep rumble, crunching crust, creaking timber, taut canvas, seamless loop' },
  'chasm-sail': { seconds: 1.6, prompt: 'Very large canvas sail loses the wind and cracks like a whip twice, then flaps down, ropes rattle, open air' },
  'chasm-mast': { seconds: 3.2, prompt: 'Tall ship mast as thick as a tree breaks at its foot: splintering wood, singing ropes that snap one after another, then a heavy crash of timber and canvas on deck' },
  'chasm-skid': { seconds: 6.0, prompt: 'Gigantic wheeled ship is dragged sideways over a hard salt crust: roaring scrape, crust breaking in slabs, iron wheels screaming and folding one by one, growing, then dying down' },
  'chasm-crash': { seconds: 3.4, prompt: 'Two big wooden ships on wheels ram each other at full speed on dry ground: enormous dull impact, bursting planks, iron wheels rolling away, salt raining down' },
  'chasm-chain': { seconds: 3.0, prompt: 'Heavy anchor chain runs out at full speed over an iron drum, faster and faster, then stops with a giant metallic jerk and a deep twang' },
  'chasm-coin': { seconds: 7.0, prompt: 'Enormous toothed iron wheel, as big as a house, rolls alone over a salt crust like a coin: deep rhythmic crunching that slowly becomes slower and wobbles, then a short silence' },
  'chasm-deep': { seconds: 6.0, prompt: 'Something very heavy has fallen into a bottomless hole: only rushing air that gets softer and softer and deeper, a faint endless echo, and never an impact' },
  'chasm-drill': { seconds: 8, loop: true, prompt: 'Gigantic drilling tower over an abyss heard across a wide hole: slow deep strokes every four seconds, turning gears, huge chains under tension, low steam breath, seamless loop' },
  'chasm-weight': { seconds: 3.6, prompt: 'Counterweight of a hundred tonnes breaks loose: iron coupling bursts, chain whips upwards with a howl, the weight tears along a rail and falls away into the deep' },
  'chasm-fall': { seconds: 15.0, prompt: 'Burning iron tower falls down an endless shaft: groaning steel, first impact on a rock ledge with a huge boom, metal tearing, further impacts deeper and deeper and farther away, each with more echo, until only a low rumble is left' },
  'chasm-wake': { seconds: 7.0, prompt: 'Thousands of giant crystals in a deep dark cave begin to glow and sing one after another: soft glass harmonica tones rising from below, shimmering, wonderful, very wide, slowly fading' },
};
for (const k in ALL) ALL[k].set = 'chasm';
export const SOUNDS = ALL;
