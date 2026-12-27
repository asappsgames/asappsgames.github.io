// All puzzles, bay by bay, in the order of the picker. The puzzles themselves are in levels/<bay>.js, one file per bay, written by the maker.
import * as harbour from './levels/harbour.js';
import * as sound from './levels/sound.js';
import * as lagoon from './levels/lagoon.js';
import * as isle from './levels/isle.js';
import * as sky from './levels/sky.js';
import * as deep from './levels/deep.js';
import * as harbourNight from './levels/harbour-night.js';
import * as isleNight from './levels/isle-night.js';
import * as soundNight from './levels/sound-night.js';
import * as deepNight from './levels/deep-night.js';
import * as lagoonNight from './levels/lagoon-night.js';
import * as skyNight from './levels/sky-night.js';
import * as grotto from './levels/grotto.js';
import * as grottoNight from './levels/grotto-night.js';
import * as garden from './levels/garden.js';
import * as gardenNight from './levels/garden-night.js';
import * as festival from './levels/festival.js';
import * as festivalNight from './levels/festival-night.js';

const BAYS = { harbour, sound, lagoon, isle, sky, deep };                                                           // a new bay: one import and one name here
/** Later chapters in a bay one knows: [chapter, bay, puzzles]. Their puzzles have `place` = the chapter and `bay` = where they stand. */
const AGAIN = [['harbour-night', 'harbour', harbourNight], ['isle-night', 'isle', isleNight], ['sound-night', 'sound', soundNight], ['lagoon-night', 'lagoon', lagoonNight], ['deep-night', 'deep', deepNight], ['sky-night', 'sky', skyNight]];

/** Bays that were added after the night tides: they stand at the end, so that every puzzle keeps its number. */
const LATER = [['grotto', 'grotto', grotto], ['grotto-night', 'grotto', grottoNight], ['garden', 'garden', garden], ['garden-night', 'garden', gardenNight], ['festival', 'festival', festival], ['festival-night', 'festival', festivalNight]];

export const LEVELS = Object.entries(BAYS).flatMap(([place, bay]) => bay.LEVELS.map((l) => ({ place, ...l }))).concat([...AGAIN, ...LATER].flatMap(([place, bay, { LEVELS: list }]) => list.map((l) => ({ place, bay, ...l }))));
export const PLACES = Object.entries(BAYS).map(([id, bay]) => ({ id, levels: bay.LEVELS.map((l) => l.id) })).concat([...AGAIN, ...LATER].map(([id, bay, { LEVELS: list }]) => (id === bay ? { id, levels: list.map((l) => l.id) } : { id, bay, levels: list.map((l) => l.id) })).filter((p) => p.levels.length));
/** The arrangements behind the menus: SHOWS[bay].tall and .wide */
export const SHOWS = Object.fromEntries(Object.entries({ ...BAYS, ...Object.fromEntries(LATER.filter(([, , m]) => m.SHOW).map(([id, , m]) => [id, m])) }).map(([place, bay]) => [place, Object.fromEntries(Object.entries(bay.SHOW).map(([kind, l]) => [kind, { id: 'show', place, ...l }]))]));
