// What only the jungle ravine needs to hear (set 'ravine': the page fetches these files when a mission there is loaded). Same form as SOUNDS in game.js; the lead makes the files.
export const RAVINE_SOUNDS = {
  'music-ravine': {
    seconds: 80, loop: true, music: true, set: 'ravine',
    prompt: 'Instrumental jungle adventure score, mysterious and wide: deep hand drums and log drums, low bamboo flute phrases, soft bronze gongs, plucked strings, slowly rising low brass towards the end, 84 beats per minute, no vocals'
  },
  jungle: { seconds: 14, loop: true, set: 'ravine', prompt: 'Deep tropical rain forest gorge after rain: several distant waterfalls, soft drips, a few calling birds far away, light insect hum, calm and wide, no music, seamless loop' },
  drill: { seconds: 8, loop: true, set: 'ravine', prompt: 'Gigantic tunnel boring machine grinds slowly through earth and rock, heard across a valley: deep turning rumble, cracking stone, steam and heavy gears, steady, seamless loop' },
  stride: { seconds: 1.8, set: 'ravine', prompt: 'Two enormous steel shoes of a walking machine slam down into wet earth: hydraulic hiss, then a very deep heavy thud with a short metallic rattle, outdoors, distant' },
  mortar: { seconds: 3.0, set: 'ravine', prompt: 'Huge old mortar fires a heavy keg into the air: hollow deep thump, then a long wavering whistle that rises and fades, open valley echo' },
  disc: { seconds: 9.0, set: 'ravine', prompt: 'Gigantic ancient bronze gong, twenty metres wide, struck once: warm deep metallic boom that blooms into a long shimmering singing tail, wide valley, no other instruments' },
  wake: { seconds: 8.0, set: 'ravine', prompt: 'A mountain sized stone statue wakes up: very low stone groan, blocks grinding against each other, earth and pebbles running down, slow deep breath of wind, awe, no voice, no music' },
  crunch: { seconds: 2.2, set: 'ravine', prompt: 'Enormous stone jaws bite through a steel machine: sharp crack of stone, crushing and tearing metal, bolts popping, short heavy echo' },
  swarm: { seconds: 7, loop: true, set: 'ravine', prompt: 'Hundreds of small clockwork flying machines with ducted fans pass as one swarm: soft layered humming that swells and ebbs like a living creature, slightly musical, no insects, seamless loop' },
  rain: { seconds: 7.0, set: 'ravine', prompt: 'Hundreds of small glowing metal machines lose power and fall like a shower over a lake: descending fading hums, a shimmer of tiny glassy chimes, then many small splashes, beautiful and calm' },
};
