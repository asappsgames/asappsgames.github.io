// What the menus need to know about each road. Plain data: no three.js here.
//   metres   length from the start line to the finish      solo   seconds for three and for two stars in a time trial (no rivals)
//   best     a time only a very good player reaches        surface, sun: words the menus may use as keys
export const PLACES = [{ id: 'harbour', levels: ['r1'] }, { id: 'canyon', levels: ['r2'] }, { id: 'pass', levels: ['r3'] }, { id: 'coast', levels: ['r4'] }, { id: 'lake', levels: ['r5'] }, { id: 'volcano', levels: ['r6'] }, { id: 'oldtown', levels: ['r7'] }, { id: 'forest', levels: ['r8'] }, { id: 'launch', levels: ['r9'] }, { id: 'fair', levels: ['r10'] }, { id: 'garden', levels: ['r11'] }, { id: 'harvest', levels: ['r12'] }];
export const LEVELS = [
  { id: 'r1', place: 'harbour', metres: 5442, best: 76, solo: [80, 86], surface: 'wet', sun: 'sea' },
  { id: 'r2', place: 'canyon', metres: 6022, best: 80, solo: [85, 92], surface: 'sand', sun: 'mesa' },
  { id: 'r3', place: 'pass', metres: 5362, best: 78, solo: [84, 91], surface: 'snow', sun: 'clouds' },
  { id: 'r4', place: 'coast', metres: 5842, best: 80, solo: [85, 91], surface: 'wet', sun: 'storm' },
  { id: 'r5', place: 'lake', metres: 5922, best: 80, solo: [85, 92], surface: 'ice', sun: 'ring' },
  { id: 'r6', place: 'volcano', metres: 5782, best: 77, solo: [84, 90], surface: 'ash', sun: 'mountain' },
  { id: 'r7', place: 'oldtown', metres: 4214, best: 78, solo: [85, 92], surface: 'stone', sun: 'harbour' },
  { id: 'r8', place: 'forest', metres: 5412, best: 77, solo: [82, 89], surface: 'planks', sun: 'crowns' },
  { id: 'r9', place: 'launch', metres: 5670, best: 78, solo: [83, 90], surface: 'concrete', sun: 'rocket' },
  { id: 'r10', place: 'fair', metres: 5660, best: 78, solo: [83, 90], surface: 'wood', sun: 'pier' },
  { id: 'r11', place: 'garden', metres: 5500, best: 78, solo: [83, 90], surface: 'moss', sun: 'glass' },
  { id: 'r12', place: 'harvest', metres: 6020, best: 78, solo: [83, 90], surface: 'earth', sun: 'balloons' },
  { id: 'r1b', place: 'harbour', back: 'r1', metres: 5750, best: 84, solo: [88, 95], surface: 'wet', sun: 'fields' },                                      // back: the second side of that road
  { id: 'r6b', place: 'volcano', back: 'r6', metres: 5768, best: 79, solo: [85, 92], surface: 'ash', sun: 'springs' },
  { id: 'r2b', place: 'canyon', back: 'r2', metres: 5772, best: 78, solo: [84, 91], surface: 'sand', sun: 'slit' },
  { id: 'r3b', place: 'pass', back: 'r3', metres: 5850, best: 81, solo: [87, 94], surface: 'snow', sun: 'terraces' },
  { id: 'r4b', place: 'coast', back: 'r4', metres: 6010, best: 80, solo: [85, 91], surface: 'wet', sun: 'fleet' },
  { id: 'r5b', place: 'lake', back: 'r5', metres: 6012, best: 78, solo: [83, 90], surface: 'ice', sun: 'berg' },
  { id: 'r7b', place: 'oldtown', back: 'r7', metres: 4668, best: 78, solo: [85, 92], surface: 'stone', sun: 'gate' },
  { id: 'r8b', place: 'forest', back: 'r8', metres: 5940, best: 82, solo: [88, 95], surface: 'planks', sun: 'river' },
  { id: 'r9b', place: 'launch', back: 'r9', metres: 5750, best: 80, solo: [86, 93], surface: 'concrete', sun: 'silk' },
  { id: 'r10b', place: 'fair', back: 'r10', metres: 5720, best: 80, solo: [86, 93], surface: 'ice', sun: 'tree' },
  { id: 'r11b', place: 'garden', back: 'r11', metres: 5660, best: 81, solo: [86, 93], surface: 'moss', sun: 'window' },
  { id: 'r12b', place: 'harvest', back: 'r12', metres: 5980, best: 78, solo: [83, 90], surface: 'earth', sun: 'poplars' },
];
export const CARS = [ // the bars of the car picker, 0..1; need: suns to earn first
  { id: 'ember', speed: 0.76, pull: 0.78, grip: 0.75, slide: 0.8 },
  { id: 'kite', speed: 0.68, pull: 0.95, grip: 1.0, slide: 0.55 },
  { id: 'basalt', speed: 0.87, pull: 0.62, grip: 0.52, slide: 1.0 },
  { id: 'comet', speed: 0.74, pull: 0.68, grip: 0.6, slide: 0.92, need: { suns: 4 } },
  { id: 'moss', speed: 0.68, pull: 0.88, grip: 0.86, slide: 0.84, need: { suns: 10 } },
  { id: 'volt', speed: 0.79, pull: 1.0, grip: 0.88, slide: 0.42, need: { suns: 15 } },
  { id: 'duchess', speed: 0.94, pull: 0.55, grip: 0.46, slide: 0.95, need: { suns: 20 } },
  { id: 'brick', speed: 0.61, pull: 0.82, grip: 0.8, slide: 0.66, need: { suns: 26 } },
  { id: 'pip', speed: 0.63, pull: 0.92, grip: 1.0, slide: 0.5, need: { suns: 32 } },
  { id: 'otter', speed: 0.67, pull: 0.8, grip: 0.9, slide: 0.86, need: { suns: 38 } },
  { id: 'hauler', speed: 0.55, pull: 1.0, grip: 0.5, slide: 0.7, need: { suns: 45 } },
  { id: 'zephyr', speed: 0.97, pull: 0.52, grip: 0.42, slide: 1.0, need: { suns: 53 } },
  { id: 'kettle', speed: 0.57, pull: 0.85, grip: 0.74, slide: 0.7, need: { suns: 62 } },
  { id: 'fathom', speed: 0.67, pull: 0.9, grip: 0.58, slide: 0.76, need: { suns: 73 } },
  { id: 'lampion', speed: 0.74, pull: 0.78, grip: 0.88, slide: 0.88, need: { suns: 84 } },
  { id: 'koi', speed: 0.75, pull: 0.76, grip: 0.82, slide: 0.86, need: { suns: 96 } },
  { id: 'scarab', speed: 0.69, pull: 0.82, grip: 1.0, slide: 0.36, need: { suns: 104 } },
  { id: 'saucer', speed: 0.66, pull: 0.79, grip: 0.76, slide: 1.0, need: { suns: 116 } },
  { id: 'clover', speed: 0.78, pull: 0.34, grip: 0.68, slide: 0.74, need: { suns: 130 } },
  { id: 'booster', speed: 1.0, pull: 0.60, grip: 0.36, slide: 0.80, need: { suns: 146 } },
];
export const RIVALS = 5;
