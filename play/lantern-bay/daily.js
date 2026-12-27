// The daily puzzle: every weekday another bay, the same puzzle for everybody on the same date. Pure, like rules.js. The puzzles are in assets/daily/, made by dev/lantern-bay/daily-maker.mjs.
import { DAILY, dailyIndex, weekday } from './rules.js';

/** Monday to Sunday: where the puzzle of the day stands, and the hint for the piece it is about. A row of the list may say something else for itself. */
export const WEEK = [
  { place: 'harbour', piece: 'turn' }, { place: 'sound', piece: 'colour' }, { place: 'lagoon', piece: 'raft' }, { place: 'isle', piece: 'gate' }, { place: 'sky', piece: 'pair' }, { place: 'deep', piece: 'lens' },
  { place: 'harbour-night', bay: 'harbour', mood: 'tide', piece: 'turn' },
];
/** A row of the list as the game wants it. */
export const dailyLevel = (row, index) => ({ ...WEEK[weekday(index)], ...row, id: 'daily', seed: index + 1 });
/** Which file of the list a date is in, and where. */
export function dailySpot(date) { const index = dailyIndex(date); return { index, part: Math.floor(index / DAILY.part), row: index % DAILY.part }; }

/** The hints a daily puzzle shows, one after the other. met: the bays in which the player has solved something; left out: only the piece of the day. */
export function dailyLessons(level, met) {
  const piece = level.piece || 'turn', bay = level.bay || level.place, plain = piece === 'turn'; if (!met) return plain ? [] : [piece]; const list = [], known = met.map((m) => m.replace('-night', ''));
  if (!known.length) list.push('turn'); if (!plain && !known.includes(bay)) { list.push(piece); if (level.pairs?.some((p) => p[2] === -1)) list.push('cross'); if (level.lamps.some(([, , wish]) => wish & (wish - 1))) list.push('mix'); }
  if (level.prisms && !known.includes('harbour')) list.push('prism'); return list.slice(0, 3);
}
