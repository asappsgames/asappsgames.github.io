// The files of the mission a visitor will see first are asked for as soon as the start picture stands, while the browser still reads the code of the game.
// Without it they would only begin when all code has been read: more than a second later on a phone. core.js and game.js take the answers from here with grab().
import { MISSION, PLACE } from './worlds.js';
import { levelOf } from './levels.js';

const asked = new Map(), full = (url) => new URL(url, document.baseURI).href;
/** the answer for a file: the one that is already on its way, or a new one */
export function grab(url) {
  const k = full(url), r = asked.get(k);
  asked.delete(k);
  return r ? r.catch(() => fetch(url)) : fetch(url);
}
/** level: the id of the mission. picture: address of the start picture, it goes first */
export async function early(level, picture) {
  if (picture) await new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = picture; setTimeout(ok, 2500); });
  const L = levelOf(level), P = PLACE[L?.place], M = MISSION[L?.base || level];
  if (!P || !M) return;
  const list = [...P.files, ...(typeof M.files === 'function' ? M.files(L) : M.files), ['gear.bin'], ['smoke.pic.bin'], ['props.bin']];
  for (const [f] of list) { const k = full('./assets/' + f); if (!asked.has(k)) { const r = fetch(k); r.catch(() => {}); asked.set(k, r); } }
  for (const code of [() => import('./game.js'), P.module, M.module]) code().catch(() => {});
}
