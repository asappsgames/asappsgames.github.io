// The traveller's album: everything one finds only through the glass, in the order of the places. The menus read it too, so nothing here may need three.js.
// The game tells of a find with the event 'found' { place, id }; load(level, { found: [ids] }) says what was found before. A picture of each: assets/album/<id>.webp, 480 x 320 (dev/canyon-sniper/life/album.mjs).
// The ids are kept in what players have saved: never change one. A new surprise gets its id in life-<place>.js and a line here.
const of = (place, ...names) => names.map((n) => ({ id: `${place}-${n}`, place }));
export const ALBUM = [
  ...of('canyon', 'traveller', 'bones', 'balloon'),
  ...of('gorge', 'traveller', 'snowman', 'mammoth', 'yeti'),
  ...of('fjord', 'traveller', 'periscope', 'serpent', 'whale'),
  ...of('ravine', 'traveller', 'goldmonkey', 'chameleon', 'idol'),
  ...of('chasm', 'traveller', 'chess', 'crab', 'mirage'),
  ...of('needles', 'traveller', 'nest', 'whale', 'kite'),
  ...of('city', 'traveller', 'cat', 'sweeps'),
  ...of('valley', 'traveller', 'cat', 'fish'),
];
