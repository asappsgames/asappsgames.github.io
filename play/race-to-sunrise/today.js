// Today's road: one road, one car and one task for every day, the same for everybody. Plain data and arithmetic, no three.js: the menus may import it.
// today('2026-12-25') -> { day, road, car, task, goals: [three, two, one], less, solo, limit?, seed, cast }
//   task   'time'   seconds, alone on the road          goals are the most seconds for three, two and one sun
//          'drift'  metres of slides, alone             the least metres
//          'clean'  touches of a wall, with rivals      the most touches; and no slower than limit (seconds), or only one sun is left; slower than last: none
//          'near'   close passes, with rivals           the least passes; only his own overtaking counts (race.js, #standing)
//   Whoever never touches the wheel rolls to the sunrise all the same, but gets no sun for it: the goal for one sun is always beyond what the car does by itself (the last two columns of the table).
//   steady the others keep their line and drive by at arm's length, and there is always somebody to overtake (race.js, #parade), only for 'near'
//   less   true when a smaller value is better          seed, cast: how the rivals drive today (race.js)
// The goals come from today-table.js: every road was driven with every car by pretend players (dev/race-to-sunrise/today-table.mjs); today-test.mjs proves them for the next 400 days.
import { TABLE } from './today-table.js';

/** Roads and cars that take part, each list from its day on: a later list never changes the days before it. */
const FROM = [
  ['2026-01-01', ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r1b', 'r2b', 'r3b', 'r4b', 'r5b', 'r6b', 'r7b', 'r8b'], ['ember', 'kite', 'basalt', 'comet', 'moss', 'volt', 'duchess', 'pip', 'brick', 'lampion', 'otter', 'zephyr', 'kettle', 'koi', 'fathom', 'hauler']],
  ['2026-12-26', ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10', 'r11', 'r12', 'r1b', 'r2b', 'r3b', 'r4b', 'r5b', 'r6b', 'r7b', 'r8b', 'r9b', 'r10b'], ['ember', 'kite', 'basalt', 'comet', 'moss', 'volt', 'duchess', 'pip', 'brick', 'lampion', 'otter', 'zephyr', 'kettle', 'koi', 'fathom', 'hauler', 'scarab', 'saucer', 'clover', 'booster']],
  ['2026-12-27', ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10', 'r11', 'r12', 'r1b', 'r2b', 'r3b', 'r4b', 'r5b', 'r6b', 'r7b', 'r8b', 'r9b', 'r10b', 'r11b'], ['ember', 'kite', 'basalt', 'comet', 'moss', 'volt', 'duchess', 'pip', 'brick', 'lampion', 'otter', 'zephyr', 'kettle', 'koi', 'fathom', 'hauler', 'scarab', 'saucer', 'clover', 'booster']],
  ['2026-12-28', ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10', 'r11', 'r12', 'r1b', 'r2b', 'r3b', 'r4b', 'r5b', 'r6b', 'r7b', 'r8b', 'r9b', 'r10b', 'r11b', 'r12b'], ['ember', 'kite', 'basalt', 'comet', 'moss', 'volt', 'duchess', 'pip', 'brick', 'lampion', 'otter', 'zephyr', 'kettle', 'koi', 'fathom', 'hauler', 'scarab', 'saucer', 'clover', 'booster']],
];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TASKS = ['time', 'drift', 'near', 'clean'], CAST = [[0, 1, 2, 3, 4], [3, 0, 4, 1, 2], [1, 4, 3, 0, 2], [2, 1, 0, 4, 3]];
const num = (day) => { const [y, m, d] = String(day).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); }, key = (d) => (typeof d === 'string' ? d.slice(0, 10) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
const hash = (a, b) => { let x = (a * 374761393 + b * 668265263) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
/** The list in the order of round number r: everything comes once before anything comes again. */
const shuffled = (list, r, salt) => list.map((x, i) => [hash(r * 97 + i, salt), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
/** What comes on day n: from rounds, and never the same twice in a row where two rounds meet. */
function pick(list, n, salt) { const size = list.length, r = Math.floor(n / size), a = shuffled(list, r, salt), i = n - r * size; if (size > 2) { const before = shuffled(list, r - 1, salt).at(-1); if (a[0] === before) [a[0], a[1]] = [a[1], a[0]]; } return a[i]; }

export function today(date = new Date()) {
  const day = key(date), n = num(day), which = Math.max(0, FROM.findLastIndex(([d]) => day >= d)), [first, roads, cars] = FROM[which], at = n - num(first) + 1000 * Math.max(0, which - 1), /* every list from the third on begins somewhere else in its rounds, or its first day would be that of the list before it */ road = pick(roads, at, 11), car = pick(cars, at, 29), task = pick(TASKS, at, 47), [time, own, slides, near, careful, idle = time + 20, roll = careful + 20] = TABLE[road][car], ten = (x) => Math.round(x / 10) * 10, t = Math.round(time + clamp((idle - time - 3) * 0.3, 0.6, 1.8)), one = Math.min(t + 18, Math.floor(idle - 1)), last = Math.floor(roll - 0.8), many = clamp(Math.round(near * 0.8 + 0.6), 4, 6);
  const goals = { time: [t, Math.min(t + 7, Math.max(t + 1, Math.round((t + one) / 2))), one], drift: [ten(own * 10 + 0.25 * (slides - own) * 10), ten(own * 9.5), ten(own * 5)], near: [many, Math.max(3, Math.round(many * 0.6)), 2], clean: [0, 2, 6] }[task];
  return { day, road, car, task, goals, less: task === 'time' || task === 'clean', solo: task === 'time' || task === 'drift', ...(task === 'near' ? { steady: true } : {}), ...(task === 'clean' ? { limit: Math.min(Math.round((t + careful) / 2) + 3, last), last } : {}), seed: 11 + (n % 997), cast: CAST[Math.floor(hash(n, 71) * 4)] };
}
/** How many suns a value is worth. time: seconds the run took (only the task 'clean' asks). */
export function suns(T, value, time = 0) { const k = T.goals.findIndex((g) => (T.less ? value <= g : value >= g)), n = k < 0 ? 0 : 3 - k; return T.last && time > T.last ? 0 : T.limit && time > T.limit ? Math.min(n, 1) : n; }
