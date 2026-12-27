// The missions as plain data: the menus read this too, so nothing here may need three.js.
// par: bullets for the second star. style: points for the third (long shots, clean hits, chains, bells, time). distance: the farthest thing one can hit, in metres, seconds: how long it takes, light: time of day, wind: 0 none, 1 light, 2 strong; windShown: the same as the player feels it, 0 where the scope takes care of it (dev/canyon-sniper/NOTES.md).
// hard: what its hard shot changes, id + 'h' (`c1h`): windK: wind times this, windMarks: 1 = the wind stands on the glass instead of in the dot, bullets: all there are, clip: at most so many in the rifle, help: how much
// the game helps to hit (1 = as before), flip: true lets the mission play its targets in another order (a mission reads G.level.flip), and its own par, style and seconds. A mission without `hard` has none.
export const PLACES = [{ id: 'canyon', levels: ['c1', 'c2'] }, { id: 'gorge', levels: ['c3', 'c4'] }, { id: 'fjord', levels: ['c5', 'c6'] }, { id: 'ravine', levels: ['c7', 'c8'] }, { id: 'chasm', levels: ['c9', 'c10'] }, { id: 'needles', levels: ['c11', 'c12'] }, { id: 'city', levels: ['c13', 'c14'] }, { id: 'valley', levels: ['c15', 'c16'] }];
export const LEVELS = [
  { id: 'c1', place: 'canyon', light: 'noon', wind: 1, windShown: 0, par: 12, style: 900, distance: 1490, seconds: 110, bells: 3, checkpoints: 2,
    hard: { windK: 1.7, windMarks: 1, bullets: 14, clip: 4, help: 0.8, flip: true, wind: 2, windShown: 2, par: 11, style: 1050, seconds: 120 } },
  { id: 'c2', place: 'canyon', light: 'gold', wind: 2, windShown: 2, par: 13, style: 900, distance: 1170, seconds: 120, bells: 3, checkpoints: 2,
    hard: { windK: 1.3, bullets: 16, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 13, style: 950, seconds: 130 } },
  { id: 'c3', place: 'gorge', light: 'dawn', wind: 1, windShown: 1, par: 11, style: 850, distance: 930, seconds: 115, bells: 3, checkpoints: 2,
    hard: { windK: 1.5, bullets: 14, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 10, style: 850, seconds: 95 } },
  { id: 'c4', place: 'gorge', light: 'blue', wind: 1, windShown: 1, par: 9, style: 700, distance: 680, seconds: 115, bells: 3, checkpoints: 2,
    hard: { windK: 1.6, bullets: 12, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 1, par: 9, style: 680, seconds: 95 } },
  { id: 'c5', place: 'fjord', light: 'storm', wind: 1, windShown: 2, bullets: 25, par: 12, style: 1700, distance: 920, seconds: 125, bells: 3, checkpoints: 2,
    hard: { windK: 1.6, bullets: 16, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 11, style: 1900, seconds: 135 } },
  { id: 'c6', place: 'fjord', light: 'storm', wind: 1, windShown: 2, par: 14, style: 900, distance: 1170, seconds: 135, bells: 3, checkpoints: 3,
    hard: { windK: 1.6, bullets: 18, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 13, style: 950, seconds: 145 } },
  { id: 'c7', place: 'ravine', light: 'morning', wind: 1, windShown: 0, par: 17, style: 1400, distance: 990, seconds: 130, bells: 3, checkpoints: 3,
    hard: { windK: 1.8, windMarks: 1, bullets: 21, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 1, par: 17, style: 1250, seconds: 140 } },
  { id: 'c8', place: 'ravine', light: 'dusk', wind: 1, windShown: 0, par: 15, style: 1200, distance: 950, seconds: 135, bells: 3, checkpoints: 3,
    hard: { windK: 1.8, windMarks: 1, bullets: 18, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 1, par: 13, style: 1250, seconds: 145 } },
  { id: 'c9', place: 'chasm', light: 'glare', wind: 2, windShown: 2, par: 12, style: 1450, distance: 1560, seconds: 115, bells: 3, checkpoints: 2,
    hard: { windK: 1.6, windMarks: 1, bullets: 14, clip: 4, help: 0.8, flip: true, wind: 2, windShown: 2, par: 11, style: 1300, seconds: 105 } },
  { id: 'c10', place: 'chasm', light: 'dusk', wind: 1, windShown: 1, par: 15, style: 1400, distance: 970, seconds: 115, bells: 3, checkpoints: 2,
    hard: { windK: 1.7, windMarks: 1, bullets: 23, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 15, style: 1450, seconds: 120 } },
  { id: 'c11', place: 'needles', light: 'dawn', wind: 1, windShown: 1, par: 12, style: 1300, distance: 1200, seconds: 125, bells: 3, checkpoints: 2,
    hard: { windK: 1.7, windMarks: 1, bullets: 16, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 12, style: 1250, seconds: 135 } },
  { id: 'c12', place: 'needles', light: 'sunrise', wind: 1, windShown: 1, par: 15, style: 1500, distance: 930, seconds: 150, bells: 3, checkpoints: 3,
    hard: { windK: 1.6, windMarks: 1, bullets: 20, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 15, style: 1500, seconds: 160 } },
  { id: 'c13', place: 'city', light: 'midnight', wind: 1, windShown: 0, par: 13, style: 1300, distance: 770, seconds: 95, bells: 3, checkpoints: 2,
    hard: { windK: 1.7, windMarks: 1, bullets: 16, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 12, style: 1300, seconds: 95 } },
  { id: 'c14', place: 'city', light: 'embers', wind: 1, windShown: 0, par: 18, style: 1300, distance: 820, seconds: 175, bells: 3, checkpoints: 2,
    hard: { windK: 1.7, windMarks: 1, bullets: 24, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 19, style: 1400, seconds: 180 } },
  { id: 'c15', place: 'valley', light: 'rain', wind: 1, windShown: 1, par: 19, style: 1500, distance: 910, seconds: 190, bells: 3, checkpoints: 2,
    hard: { windK: 1.6, windMarks: 1, bullets: 24, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 18, style: 1500, seconds: 190 } },
  { id: 'c16', place: 'valley', light: 'lamps', wind: 1, windShown: 0, par: 22, style: 1200, distance: 890, seconds: 180, bells: 3, checkpoints: 4,
    hard: { windK: 1.7, windMarks: 1, bullets: 26, clip: 4, help: 0.85, flip: true, wind: 2, windShown: 2, par: 21, style: 1200, seconds: 175 } },
];

// The range: short trials for the joy of shooting. The clock starts with the first shot; hits in a row are worth more. marks: points for one, two and three rings. hint: the key of its one line of help (`tip.<hint>`)
export const RANGE = [
  { id: 't01', place: 'canyon', light: 'noon', seconds: 45, marks: [800, 3000, 5600], hint: 'gong' },
  { id: 't02', place: 'canyon', light: 'gold', seconds: 50, marks: [500, 2500, 6000], hint: 'pair' },
  { id: 't03', place: 'gorge', light: 'dawn', seconds: 50, marks: [1100, 4000, 8500], hint: 'tune' },
  { id: 't04', place: 'gorge', light: 'blue', seconds: 45, marks: [1200, 4500, 9500], hint: 'spark' },
  { id: 't05', place: 'fjord', light: 'storm', seconds: 50, marks: [650, 2700, 5600], hint: 'lift' },
  { id: 't06', place: 'fjord', light: 'storm', seconds: 45, marks: [900, 4800, 9000], hint: 'flare' },
  { id: 't07', place: 'ravine', light: 'morning', seconds: 45, marks: [600, 4200, 10500], hint: 'beam' },
  { id: 't08', place: 'ravine', light: 'dusk', seconds: 50, marks: [500, 1900, 3900], hint: 'stalk' },
  { id: 't09', place: 'chasm', light: 'glare', seconds: 50, marks: [700, 3500, 7000], hint: 'far' },
  { id: 't10', place: 'chasm', light: 'dusk', seconds: 45, marks: [700, 2200, 5000], hint: 'pace' },
  { id: 't11', place: 'needles', light: 'dawn', seconds: 45, marks: [750, 3800, 8500], hint: 'greed' },
  { id: 't12', place: 'needles', light: 'sunrise', seconds: 50, marks: [2800, 8000, 16000], hint: 'line' },
  { id: 't13', place: 'city', light: 'midnight', seconds: 50, marks: [450, 1900, 5000], hint: 'cuckoo' },
  { id: 't14', place: 'city', light: 'embers', seconds: 50, marks: [500, 2900, 6400], hint: 'theatre' },
  { id: 't15', place: 'valley', light: 'clear', seconds: 50, marks: [400, 2400, 5400], hint: 'ducks' },
  { id: 't16', place: 'valley', light: 'lamps', seconds: 50, marks: [300, 1900, 4100], hint: 'frogs' },
];

// The long watch: guard one lamp against wave after wave, until it goes out. marks: waves held for one, two and three rings. The night goes by, and after wave 20 the sun rises. What happens is in watch.js
export const WATCH = [
  { id: 'w1', place: 'gorge', light: 'blue', marks: [5, 12, 18] },
  { id: 'w2', place: 'fjord', light: 'storm', marks: [5, 12, 18] },
  { id: 'w3', place: 'ravine', light: 'dusk', marks: [5, 12, 18] },
  { id: 'w4', place: 'city', light: 'midnight', marks: [5, 12, 18] },
];

/** the entry for an id: a mission, or its hard shot (c1h), or a trial of the range (t01) */
export const levelOf = (id) => {
  const L = LEVELS.find((l) => l.id === id);
  if (L) return L;
  const T = RANGE.find((t) => t.id === id);
  if (T) return { wind: 1, bells: 0, checkpoints: 0, isRange: true, ...T };
  const W = WATCH.find((w) => w.id === id);
  if (W) return { wind: 1, bells: 0, checkpoints: 0, isWatch: true, ...W };
  const B = id.endsWith('h') && LEVELS.find((l) => l.id === id.slice(0, -1));
  return B?.hard ? { ...B, ...B.hard, id, base: B.id, hard: null, isHard: true } : null;
};
/** all hard shots, for the menus */
export const HARD = LEVELS.filter((l) => l.hard).map((l) => levelOf(l.id + 'h'));
