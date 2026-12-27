// What only the ice gorge needs to hear (set 'gorge': the page fetches these files when a mission there is loaded). Same form as SOUNDS in game.js; the lead makes the files.
const ALL = {
  'music-gorge': {
    seconds: 80, loop: true, music: true,
    prompt: 'Instrumental winter adventure score, cold, wide and tense: glassy bowed high strings, low cello pulse, slow deep frame drum, distant alpine horn phrases, soft tubular bells, slowly rising low brass towards the end, 80 beats per minute, no vocals'
  },
  'gorge-air': { seconds: 12, loop: true, prompt: 'Cold wind high in the ice mountains: hollow soft howl between rock walls, fine powder snow hissing over a hard crust, wide open space, calm, seamless loop' },
  'gorge-crack': { seconds: 1.8, prompt: 'Huge block of glacier ice cracks once: a dry deep gunshot-like snap, then a short singing ring running away through the ice, cold open mountain air, no music' },
  'gorge-shatter': { seconds: 2.4, prompt: 'Great icicle of several tonnes shatters on rock: heavy crunch, hundreds of glassy pieces scattering and sliding, short echo from a rock wall' },
  'gorge-groan': { seconds: 5.0, prompt: 'Glacier under huge tension: long deep groaning and creaking of ice, low moan with slow pitch bends, a few sharp ticks, wide cold space' },
  'gorge-avalanche': { seconds: 14.0, prompt: 'Enormous powder snow avalanche: starts with a deep crack, swells to a roaring white rumble with ice blocks tumbling in it, rushes past, then slowly dies down into falling snow and small stones' },
  'gorge-step': { seconds: 1.1, prompt: 'One heavy step of a huge walking machine in deep packed snow, far away: soft deep thump, crunch of snow, faint hiss of a steam piston' },
  'gorge-march': { seconds: 8, loop: true, prompt: 'Column of six huge steam powered walking machines marching slowly through snow heard across a gorge: overlapping heavy muffled steps, creaking brass joints, low engine breath, seamless loop' },
  'gorge-wake': { seconds: 4.5, prompt: 'Gigantic old searchlight wakes up far away: heavy switch falls, electric hum rises slowly, big gears begin to turn, distant and cold' },
  'gorge-beam': { seconds: 6, loop: true, prompt: 'Very large rotating searchlight close by: steady deep electric hum with a slow turning gear and a soft high shimmer, menacing, calm, seamless loop' },
  'gorge-sweep': { seconds: 1.8, prompt: 'Beam of a giant searchlight passes over you: soft deep whoosh with an electric hum that swells and fades, tense, no impact' },
  'gorge-glass': { seconds: 3.2, prompt: 'Thick lens of a lighthouse, ten metres wide, bursts: sharp crack, cascade of heavy glass falling and ringing far down, electric arcs dying out' }
};
for (const k in ALL) ALL[k].set = 'gorge';
export const SOUNDS = ALL;
