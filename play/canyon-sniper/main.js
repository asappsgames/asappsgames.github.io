import { Shell } from '../kit/shell.js';
import { menus } from './menus.js';
import { words } from './words.js';
import { common } from '../kit/words.js';
import { speak } from '../kit/i18n.js';
import { LEVELS, PLACES } from './levels.js';
import { early } from './early.js';

const shell = new Shell(document.getElementById('game'), { id: 'canyon-sniper', base: './', menus, words: await speak(import.meta.url, words, common, '?v=db3f921f'), LEVELS, PLACES, lower: false });
if (!navigator.connection?.saveData) early(shell.next(), innerWidth < innerHeight ? 'assets/start-p.webp' : 'assets/start-w.webp').catch(() => {}); // what it needs is asked for before its code has been read
// The page stands first; the 3D part (a few megabytes) follows as soon as the browser has time. With data saving on, it waits for the Play button.
if (!navigator.connection?.saveData) addEventListener('load', () => setTimeout(() => shell.boot().catch(() => {}), 60), { once: true });
if (document.readyState === 'complete' && !navigator.connection?.saveData) shell.boot().catch(() => {});
