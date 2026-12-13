/**
 * One switch for every ad-gated extra.
 *
 * In the app, four extras are unlocked by watching a rewarded ad: continuing
 * after the mistake limit, an extra hint, Fast Notes, and more undos. The
 * web build launches without ads, so each gate answers 'locked' (the extra
 * is simply unavailable). When ads arrive, set ADS_ENABLED to true and give
 * the UI a rewarded-ad callback: every gate then answers 'ad' and nothing
 * else in the game changes.
 *
 * Pure module: no DOM, no storage.
 */

/** Flip to true once rewarded ads (H5 Games Ads) are approved and wired. */
export const ADS_ENABLED = false;

/** Gate kinds — mirror the app's ad placements. */
export const Gate = Object.freeze({
  continue: 'Continue',
  hint: 'Hint',
  fastNotes: 'FastNotes',
  undo: 'Undo',
});

/**
 * What happens when the player asks for a gated extra.
 * @param {string} kind one of Gate
 * @param {{adsEnabled?: boolean}} [opts]
 * @returns {'ad' | 'locked'}
 */
export function gateFor(kind, opts = {}) {
  if (!Object.values(Gate).includes(kind)) throw new Error(`unknown gate ${kind}`);
  const ads = opts.adsEnabled ?? ADS_ENABLED;
  return ads ? 'ad' : 'locked';
}
