// What only the storm fjord needs to hear (set 'fjord': the page fetches these files when a mission there is loaded). Same form as SOUNDS in game.js; the lead makes the files.
export const SOUNDS = {
  'music-fjord': {
    seconds: 80, loop: true, music: true, set: 'fjord',
    prompt: 'Instrumental storm at sea adventure score, dark and grand: slow rowing cello and double bass ostinato, deep war drums like waves, low brass calls answered from far away, a lonely tin whistle in the middle, slow build to a full heavy swell, 80 beats per minute, no vocals'
  },
  'fjord-storm': { seconds: 14, loop: true, set: 'fjord', prompt: 'Heavy ocean swell in a narrow rocky fjord heard from a high cliff in steady rain: slow deep waves rolling, surf breaking on rock far below, rain on stone, gusts of wind, no thunder, seamless loop' },
  'fjord-thunder': { seconds: 6.0, set: 'fjord', prompt: 'Close thunder clap over a mountain fjord: sharp dry crack at once, then a deep long rolling rumble that echoes between high walls' },
  'fjord-rumble': { seconds: 7.0, set: 'fjord', prompt: 'Distant thunder inside heavy clouds, no crack, one long low soft rolling rumble' },
  'fjord-mine': { seconds: 3.4, set: 'fjord', prompt: 'Naval mine explodes in deep water at a distance: heavy dull underwater thump, then a tall column of water shoots up and falls back as roaring heavy rain' },
  'fjord-splash': { seconds: 2.6, set: 'fjord', prompt: 'Huge heavy steel object crashes into the sea: deep slap, big wall of water rises and falls back, foam fizzing out' },
  'fjord-skim': { seconds: 6, loop: true, set: 'fjord', prompt: 'Fast jet hydrofoil boat racing over waves: tight high whine with water hiss, aggressive, medium distance, seamless loop' },
  'fjord-break': { seconds: 12, set: 'fjord', prompt: 'Gigantic steel floating dock breaks in two and sinks: huge tearing groan of iron, snapping beams, a tall crane topples, rushing water, deep bubbling at the end' },
  'fjord-gust': { seconds: 3.5, set: 'fjord', prompt: 'A sudden wall of wind and heavy rain sweeps over a cliff, swells up and passes' },
  'fjord-giant': { seconds: 10, loop: true, set: 'fjord', prompt: 'Colossal walking steam machine heard from outside in rain: slow deep piston beats, creaking iron, bubbling boilers, low hum, seamless loop' },
  'fjord-roar': { seconds: 5.0, set: 'fjord', prompt: 'Cry of a colossal machine as tall as a cliff: foghorn and bending steel in one, two very low brass tones that slide down, echoing between fjord walls, powerful, no voice, no animal' },
  'fjord-step': { seconds: 2.8, set: 'fjord', prompt: 'One footstep of a gigantic machine in deep sea water: enormous dull thud from the sea bed, then a heavy wave of water slaps up and falls' },
  'fjord-steam': { seconds: 2.6, set: 'fjord', prompt: 'High pressure steam valve bursts: hard metallic pop, then a strong hissing jet that slowly weakens' },
  'fjord-fall': { seconds: 7.0, set: 'fjord', prompt: 'A machine two hundred metres tall slowly tips over and falls against a cliff: long rising groan of steel, rushing air, then a massive impact with breaking rock and a wave' },
  'fjord-slam': { seconds: 3.6, set: 'fjord', prompt: 'A giant iron hand crashes down on a rock ledge right beside the listener: brutal metal impact, stone cracks, gravel sprays, short low ring' }
};
