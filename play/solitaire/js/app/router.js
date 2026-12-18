/**
 * Where a visit starts, in one place (decided without asking the owner, and
 * listed in the hand-over):
 * - a plain visit opens Home (board pick 1A: the app's Home first);
 * - ?game=klondike|spider|freecell (the guides' "Play in your browser"
 *   badges) skips Home and opens that game;
 * - a Home tile opens that game's table (resuming its saved game if any);
 * - a Daily Challenges medallion starts that game's daily;
 * - the toolbar's Home button returns to Home;
 * - the switch sheet (board pick 2B) replaces the app's per-game menu.
 */

export const GAMES = Object.freeze(['klondike', 'spider', 'freecell']);

/** Aliases a guide or a person might type. */
const ALIASES = {
  klondike: 'klondike', solitaire: 'klondike', 'klondike-solitaire': 'klondike',
  spider: 'spider', 'spider-solitaire': 'spider',
  freecell: 'freecell', 'free-cell': 'freecell',
};

/**
 * The first screen for a URL: { screen: 'home' } or { screen: 'game', game, mode }
 * (mode 'daily' with &daily: today's challenge, e.g. after a reload).
 * @param {string} search location.search
 */
export function initialRoute(search) {
  let game = null;
  try {
    const v = new URLSearchParams(search).get('game');
    if (v) game = ALIASES[v.trim().toLowerCase()] || null;
  } catch { /* malformed query: plain visit */ }
  let daily = false;
  try { daily = new URLSearchParams(search).has('daily'); } catch { /* plain visit */ }
  return game ? { screen: 'game', game, mode: daily ? 'daily' : 'normal' } : { screen: 'home' };
}

/**
 * Keeps the address bar in step with the screen without adding history
 * entries (Back still leaves the page, like the web Sudoku), so a reload
 * reopens the same game and a copied link shares it.
 */
export function reflectRoute(route) {
  try {
    const url = new URL(location.href);
    if (route.screen === 'game') url.searchParams.set('game', route.game);
    else url.searchParams.delete('game');
    // today's challenge survives a reload (mobile browsers reload discarded tabs)
    if (route.screen === 'game' && route.mode === 'daily') url.searchParams.set('daily', '');
    else url.searchParams.delete('daily');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  } catch { /* sandboxed or file: URL */ }
}
