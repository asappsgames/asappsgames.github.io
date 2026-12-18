/**
 * The Velvet Crown kit for the web Solitaire: everything but the card table.
 * See _tools/solitaire-docs/kit.md for every export's data shape, callbacks and t() keys.
 */
export { icon, suit, formatTime, mediumDate, plainTitle, shareOrCopy, STORE, GAMES, ART, ASSET, metrics, reduced, loadFaces } from './core.js';
export { goldButton, velvetButton, rubyButton, textButton, roundButton, panel, foil, badge, crest, lever, segmented, slider, gameTabs, row, group } from './controls.js';
export { openLayer, layerOpen } from './layer.js';
export { createGameChrome, createHud, createToolbar, createFloaters } from './chrome.js';
export { openPlayMenu } from './menu.js';
export { createGameChip, openSwitchSheet } from './sheet.js';
export { openDialog, confirmDialog } from './dialog.js';
export { createHome } from './home.js';
export { openVictory, installRow } from './victory.js';
export { openScreen, openSettings, openStatistics, openHowToPlay } from './screens.js';
