import { Shell } from '../kit/shell.js';
import { menus } from './menus.js';
import { words } from './words.js';
import { common } from '../kit/words.js';
import { speak } from '../kit/i18n.js';
import { LEVELS, PLACES } from './levels.js';

const shell = new Shell(document.getElementById('game'), { id: 'race-to-sunrise', base: './', menus, words: await speak(import.meta.url, words, common, '?v=30f0c382'), LEVELS, PLACES, lower: true });
// The page stands first; the 3D part (a few megabytes) follows as soon as the browser has time. With data saving on, it waits for the Play button.
if (!navigator.connection?.saveData) addEventListener('load', () => setTimeout(() => shell.boot().catch(() => {}), 60), { once: true });
if (document.readyState === 'complete' && !navigator.connection?.saveData) shell.boot().catch(() => {});
