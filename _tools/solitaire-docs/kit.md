# Velvet Crown kit (web Solitaire)

Every screen and component of the web Solitaire **except the card table**, in the app's
Velvet Crown look. Reference: the app's `lib/ui/velvet/*.dart` (numbers and timings in the
code are the Dart's; where the board or a mockup differs, the Dart wins). Presentational only:
plain data in, callbacks out. No app state, no storage, no game logic, no sound (see `onFeedback`).

Files: `css/kit.css` (all styles + `@font-face`), `js/ui/kit/*.js`, `img/velvet/*` (508 KB),
`fonts/*` (54 KB). Import everything from `js/ui/kit/index.js`.

Playground (outside the repo): `/_design/solitaire-dev/kit/index.html?c=<scenario>` served from
the Website folder — scenarios `game`, `sheet`, `dialog`, `home`, `victory`, `settings`,
`stats`, `howto`; flags `table=midnight`, `rm=1` (reduced motion), `desk=1`, `rtl=1`, `t=<ms>`.

## Conventions (all components)

- **Mount point.** Every builder takes a `parent`. It must be **inside the `.sol` root** (tokens
  and `data-table` live there; nothing is mounted on `document.body` except one invisible icon
  sprite) and be positioned. Screens, sheets, menus, dialogs and the Victory panel cover `parent`
  completely, so pass the **stage** (`#stage`). The game chip's parent (`#chip-slot`) is inside
  `.sbar.sol` — keep `data-table` on every `.sol` element in step.
- **Return values.** `createX(parent, data, cb)` → `{ el, update(data), destroy() }`.
  `openX(parent, data, cb)` → `{ el, close() → Promise, closed: Promise<result> }`; `closed`
  resolves after the exit animation (result `null` = dismissed). Callbacks that start something
  (New Game, a menu row, Victory's buttons) run **after** the overlay has closed.
- **Text.** The kit calls `t()` from `js/ui/i18n.js` for its own fixed words. Where the caller
  decides the words (HUD captions, Play menu rows, dialog title/body, toasts, Victory stats) the
  caller passes ready strings. `initI18n()` must have run first (no `t()` at module load).
- **Feedback.** Any `cb` may carry `onFeedback(kind)`; the kit calls it wherever the app plays its
  tap sound / haptic: `'tap'` (buttons, rows, chips, menu picks, toolbar), `'toggle'` (switches),
  `'select'` (segments, tabs, the table picker). Map it to `sound.play('tap')` and friends.
- **Motion.** Reduced motion = `prefers-reduced-motion: reduce` **or** `data-motion="reduce"` on
  the `.sol` root (the app's Reduce Motion path: no sheen, flicker, motes, staggers, pops or
  slides; overlays only fade; the Victory panel appears settled).
- **Overlays.** Focus moves into the overlay (the card itself, so nothing gets a ring the player
  didn't choose), Tab is trapped, **Escape closes** (when dismissible; the Victory panel is not),
  focus returns to the opener, and the parent's other children are `inert` while open. Stacking
  inside the stage: Home 35, chrome 20 (floaters 30, auto-complete cover 31), screens 40, sheet /
  menu 50, dialog 52, Victory 60 — and a layer opened while others are open always stacks
  **above** all of them (Settings from an open sheet goes on top, never under it). Each overlay's
  `close()` is safe to call twice. Toasts are announced through a hidden live region placed
  straight in the stage (`.kv-livezone`), which layers never make inert.
- **Scrolling.** Home is not modal and lets a swipe past its end carry on to the page (article,
  install card); modal layers (screens, sheet, menu, dialogs, Victory) contain their scrolling.
- **Direction.** HUD and toolbar stay left-to-right in every language (the app's `VelvetBoardLtr`);
  only left-handed mode mirrors the toolbar, and Undo / Redo arrows never flip. Everything else
  uses logical properties and follows `<html dir>`.
- **Sizes** follow the **stage**, not the window (`metrics(w, h)`): tablet = shorter side ≥ 600,
  landscape = w > h, short phone = not tablet and h < 600 (the app's 740 minus the browser bars),
  narrow = w < 380, compact = h < 420 (web only: a phone on its side).

## Exports

### Helpers — `core.js`
| Export | |
|---|---|
| `icon(name, { size=22, stroke=1.6, fill=false, cls, mirror })` → `<svg>` | The app's line icons (VIcon names: home, bulb, cards, undo, redo, gear, back, trophy, volume, music, swap, speed, palette, sparkle, info, star, chev, ext, play, calendar, timer, flame, check, moves, medal, close, refresh, plus, help, pause, share, wand, hand, bolt, layers, playc, school, clock, deck, pct2, hourglass, replay, trend, ok, addcard, cell, grid2, layers2, swapv, tune, crown). Geometry from the mockup sources the app's `velvet_icons.dart` is generated from. |
| `suit(kind, { size, color, cls })` | The app's SuitGlyph shapes (spade, heart, diamond, club). |
| `num(n)`, `dec(n, digits)`, `pct(n0to100, digits)` | Numbers in the page's language (`Intl.NumberFormat` with `i18n().intl`: Western digits, the locale's separators and % placement). |
| `formatTime(seconds)` | The app's stats time: `mm:ss`, `hh:mm:ss` past an hour, `--:--` for 0. |
| `mediumDate(date)` | "Dec 17, 2026" (the app's formatMediumDate) in the page's language. |
| `plainTitle(s)` | Strips emoji ("🎉 Victory! 🎉" → "Victory!"). |
| `shareOrCopy({ title, text, url })` → `Promise<'shared'|'copied'|'cancelled'|'failed'>` | Web Share API when there is one, else the clipboard. |
| `STORE` | `{ appStore, googlePlay, qr, appStoreBadge, googlePlayBadge }` URLs. |
| `metrics(w, h)`, `reduced(el)`, `ART(file)`, `ASSET(path)`, `GAMES` | Sizing, motion check, asset URLs. |

### Game chrome — `chrome.js`
```js
const chrome = createGameChrome(stage, {
  hud: { left: [{ label: t('score'), value: '1,985' }],
         right: [{ label: t('hudMoves'), value: '112' }],     // FreeCell adds { label: t('hudMaxMove'), value: '1', warn: true }
         time: '04:36', mode: null | 'daily' | 'timed', streak: 3 },
  toolbar: { canHint: true, hintActive: false, canUndo: true, canRedo: false,
             hidden: false, leftHanded: false, hintsLeft: undefined, undosLeft: undefined },
}, {
  onHome, onHint, onUndo, onRedo,          // Undo / Redo: on press, then every 150 ms after 300 ms held
  onMenu(discEl),                           // open the Play menu: openPlayMenu(stage, { anchor: discEl, items })
  onInsets({ top, bottom }),                // → table.setInsets(...)
  onStop, onResume, onRestart, onWatchAgain, onLetsPlay,  // Show Me How chips
  onAutoComplete, onSkipAutoComplete, onFeedback,
});
chrome.hud.setTime('04:37');               // cheap, every second
chrome.update({ hud: {...}, toolbar: {...} });   // partial updates are merged
chrome.insets();                           // { top, bottom } px the table must leave free
chrome.floaters.toast(message, { icon, tone: 'neutral'|'success'|'warning', duration });
chrome.floaters.hideToast();
chrome.floaters.setReplay(null | { mode: 'playing'|'paused'|'done', thinking, stopping });
chrome.floaters.setAutoComplete(null | 'available' | 'status' | 'running');
chrome.toolbar.disc;                        // the gold disc (Play menu anchor)
chrome.destroy();
```
- HUD: stats | time pill | stats, max 600 wide; a stat needs its caption or its number,
  whichever is wider, and two stats share a side by that need; captions drop their tracking
  together before anything shrinks. Mode line (`DAILY CHALLENGE` 🔥3 / `TIMED GAME`) above
  the HUD on a portrait stage, beside it on a landscape one (VelvetLandscapeTop).
- Insets: `top` = HUD bottom + 8 (10 on a tablet held upright); `bottom` = the toolbar's extent
  (4 + rise + bar + 10). They do **not** change when the toolbar hides (no re-layout mid-win).
- Toolbar hidden: during auto-complete, the win and the deal (the app hides it then) — set
  `toolbar.hidden`. `disabled` buttons dim to .5 and stop a hold in progress.
- Floaters (above the toolbar): the toast replaces, never queues; a repeat call resets its hold
  (3.5–5 s by length); a tap dismisses. `setReplay`: playing → Stop; paused → Resume + Restart;
  done → Watch Again + Let's Play; `thinking` adds the solver's chip above; `stopping` dims the
  row. `setAutoComplete`: `'available'` = lit, tappable pill (setting off) → `onAutoComplete`;
  `'status'` = the same pill as a status line (setting on); `'running'` = the small card at the
  foot ("Auto-completing... Tap to skip"), a tap anywhere → `onSkipAutoComplete`.
- `createHud`, `createToolbar`, `createFloaters` are exported for other layouts (same data).

### Play menu — `menu.js`
```js
openPlayMenu(stage, { anchor: discEl, items: [
  { icon: 'plus', label: t('newGame'), quiet: true, onSelect },        // not on a daily
  { icon: 'refresh', label: t('restart') /* restartChallenge on a daily */, quiet: true, enabled: canRestart, onSelect },
  { icon: 'school', label: t('showMeHowToWin'), onSelect },            // Klondike Draw 1 normal games with a known deal; FreeCell, Spider normal games
  { icon: 'help', label: t('howToPlay'), onSelect },
]}, { onFeedback, onClose }) → { el, close(), closed: Promise<index|null> }
```
The app's order and rules (solitaire/spider/freecell_game_scene.dart `_showPlayMenu`). Show Me
How on a Daily is ad-paid in the app (row with the video icon) — not offered on the web. The
picked row's `onSelect` runs once the menu has closed (confirm dialogs hang off it).

### Game chip and switch sheet — `sheet.js`
```js
const chip = createGameChip(chipSlot, { game: 'klondike', expanded: false }, { onOpen(chipEl), onFeedback });
openSwitchSheet(stage, {
  game: 'klondike',                                   // the tab shown first
  options: { drawMode: 1, klondikeScoringMode: 0, spiderDifficulty: 0 },  // js/app/settings.js names
  daily: { klondike: { status: 'new'|'inProgress'|'won', streak: 3 }, spider: {...}, freecell: {...} },
  opener: chip.el,                                    // focus returns here
}, {
  onNewGame(game, options), onDaily(game), onOptions(patch) /* settings.set(patch) */, onClose, onFeedback,
}) → { el, close(), closed }
```
Tabs Klondike · Spider · FreeCell (board 2B order); Klondike: Draw Mode (Draw 1 | Draw 3) and
Scoring (Standard | Vegas | Vegas Cumulative); Spider: Difficulty (1 ♠ | 2 ♠♥ | 4 ♠♥♦♣) and its
name line; FreeCell: none. Gold New Game (the one gold action), lit velvet Today's Challenge with
NEW / IN PROGRESS / ✓ COMPLETED and the 🔥 streak (a game left out of `daily` has no button).
Drag the handle down to dismiss. Call `chip.update({ expanded })` from `onOpen` / `onClose`.

### Popups — `dialog.js`
```js
openDialog(stage, { crest: 'school', eyebrow, title, body /* string ("\n" breaks) or Node */,
  actions: [{ label, kind: 'gold'|'ruby'|'velvet'|'text', icon, value }], dismissible: true, titleSize: 30 },
  { onFeedback }) → { el, close(value), closed: Promise<value|null> }
confirmDialog(stage, { title, message, confirmLabel, cancelLabel, destructive = true, crest }, cb) → Promise<boolean>
```
- Abandon (game_scene_mixin `confirmAbandonIfInvested`): `{ crest: 'refresh', title: t('abandonConfirmTitle'),
  message: t('abandonConfirmBody'), confirmLabel: t('newGame') /* or the restart label */, cancelLabel: t('cancel') }` (ruby).
- Show Me How (show_me_how_choice.dart): `openDialog(stage, { crest: 'school', title: t('showMeHowToWin'),
  body: t('solutionReplayBody'), actions: [{ label: t('showMeHowSolveButton'), value: true }, { label: t('cancel'), kind: 'text', value: false }] })`.
- The title shrinks so no word splits (never under 20); on a short stage the title and buttons
  stay and the body scrolls with fading edges.

### Home — `home.js`
```js
createHome(stage, { date: new Date(), dailies: { klondike: { done }, freecell: { done }, spider: { done } } },
  { onGame(game), onDaily(game), onFeedback }) → { el, update(data), destroy() }
```
Home is **not modal**: it covers the stage (z 35) but does not make the table or the chrome
under it inert — hide or `inert` them (or don't mount them) while Home is up.
Room backdrop (theme-tinted grey + untinted gold, candle flickering 21 s then still, gold motes
20 s), eyebrow + "Solitaire" in gold foil (sheen 3 passes) over the suit rule, Daily Challenges
(Klondike, FreeCell, Spider; crown when won), Klondike featured, FreeCell + Spider. A wide stage
(w ≥ 1.25 h, ≥ 640) puts the title and dailies beside the games (the app's tablet landscape).

### Screens — `screens.js`
```js
openSettings(stage, settingsValues, { onChange(patch), onVolumePreview(v), onOpenStatistics, onOpenHowToPlay, onClose, onFeedback })
  → { el, update(values), close(), closed }
openStatistics(stage, { game, games: { klondike: { stats, daily }, freecell: {...}, spider: {...} } },
  { onReset(game), onExport(game, buttonEl), onClose, onFeedback }) → { el, update(data), close(), closed }
openHowToPlay(stage, { game, cardImage }, { onClose, onFeedback }) → { el, close(), closed }
openScreen(stage, { title, eyebrow, eyebrowIcon, trailing, maxWidth, above }, cb)   // the shared shell
```
- **Settings** values use `js/app/settings.js` names: `soundEffectsEnabled`, `soundEffectsVolume`,
  `musicEnabled`, `musicVolume`, `autoCompleteEnabled`, `autoHintEnabled`, `leftHandedMode`,
  `animationSpeed` (0 Slow · 1 Normal · 2 Fast), `table` ('classic' | 'midnight'). Sections:
  Audio & Feedback (sound + volume, music + volume), Gameplay (auto-complete, auto-hint,
  left-handed, animation speed), Display (Background: Classic Green / Midnight picker tiles), then
  Statistics / How to Play rows when those callbacks are given. Draw mode, scoring and suits live
  in the switch sheet. Left out (no meaning on the web or not free): vibration, daily reminders,
  card backs / fronts, celebrations, rate / contact / privacy / version.
- **Statistics** `stats`: `{ totalGamesPlayed, gamesWon, currentWinStreak, longestWinStreak,
  bestTimeSeconds, bestScore, totalPlayTimeSeconds, totalMoves, recentResults: boolean[] }`
  (oldest first; the last 20 are drawn). `daily`: `{ currentStreak, bestStreak, totalCompleted,
  completionRate }` (0–100). Sections as the app: summary · Recent Performance (20 bars) · Games ·
  Streaks · Best Records · Totals · Daily Challenge · Reset Statistics (ruby confirm, then
  `onReset(game)`; call `update()` after). No Timed section (timed comes later).
- **How to Play** `cardImage(id)` → URL of a card face (id = suit·13 + rank; 0 ♥ 1 ♦ 2 ♣ 3 ♠,
  rank 0 = ace) — pass `table.cardImage`. Without it the card pictures are left out.

### Victory — `victory.js`
```js
const v = openVictory(stage, {
  stars: 3, newBestTime: true, newBestScore: false,
  stats: [{ icon: 'hand', value: '112', label: t('hudMoves') },
          { icon: 'timer', value: '04:36', label: t('time') },
          { icon: 'star', value: '1,240', count: 1240, label: t('score') }],   // count: the number to count up to
  streak: 0,                       // the daily streak after this win (0: not a daily)
  primary: { label: t('newGame') } | null,   // null: Home is the gold button
  share: true, install: true, qr: 'auto' | true | false,
}, { onPrimary, onHome, onShare(buttonEl) /* may return shareOrCopy(...) → shows "Link copied" */, onInstall(store), onFeedback })
// → { el, close(), closed: Promise<'primary'|'home'|null>, seek(ms) }
```
One timeline from velvet_win.dart (ms): pop-in 0–340 · crest stamp lands at 190 (from 2.5×,
squash, gold ring 460, ten glints 420, panel jolt 180–520) · stars at 240 + 120·i (420 each) ·
New Best 300 · count-up 300–1300 · streak pop 420 · gold action 420 · Home / Share 480 ·
install row 600 (web). Buttons take taps once ≥ 70 % in. One action per panel; Share may repeat.
Show it after FX's `panelAt`; hide the toolbar for the win. `installRow(o, cb)` is exported
for other places (badges, the QR on a desktop pointer ≥ 1024 px, "28 more celebrations").

### Controls — `controls.js` (used by the above; exported for the page)
`goldButton`, `velvetButton`, `rubyButton`, `textButton`, `roundButton` (`{ label, icon, onTap, cb }`),
`panel`, `foil(text, { size, sheen, period })`, `badge(text, { kind, ic })`, `crest(icon, size)`,
`lever`, `segmented`, `slider`, `gameTabs`, `row`, `group`.

## t() keys used
App (ARB) keys — all present in `i18n/en.json`:
animationSpeedFast, animationSpeedNormal, animationSpeedSlow, autoCompleteAvailable,
autoCompleting, cancel, dailyChallenge, dailyChallengeHeader, dailyChallenges,
dailyStatusCompleted, dailyStatusInProgress, dailyStatusNew, dayStreakFormat, draw1Label,
draw3Label, fourSuits, freecellFreeCellsContent, freecellFreeCellsTitle, freecellLayoutContent,
freecellMovingCardsContent, freecellObjectiveContent, freecellSubtitle, freecellSupermoveContent,
freecellSupermoveTitle, freecellTipsContent, gameNameFreeCell, gameNameKlondike, gameNameSpider,
gameSelectionTitle, gameSettingsAutoComplete, gameSettingsAutoCompleteSubtitle,
gameSettingsAutoHint, gameSettingsAutoHintSubtitle, gameSettingsDifficulty,
gameSettingsDifficulty1Suit, gameSettingsDifficulty2Suits, gameSettingsDifficulty4Suits,
gameSettingsDrawMode, gameSettingsGameplay, gameSettingsScoring, hint, home, homeEyebrow,
homeWordmark, howToPlay, howToPlayBuildingFoundationsContent, howToPlayBuildingFoundationsTitle,
howToPlayBuildingTableauContent, howToPlayBuildingTableauTitle, howToPlayLayoutContent,
howToPlayLayoutTitle, howToPlayObjectiveContent, howToPlayObjectiveTitle, howToPlayScoringContent,
howToPlayScoringTitle, howToPlayTipsContent, howToPlayTipsTitle, howToPlayUsingStockContent,
howToPlayUsingStockTitle, letsPlay, newBestScoreBadge, newBestTimeBadge, newGame, oneSuit,
playMenuLabel, redo, restart, scoringStandard, scoringVegas, scoringVegasCumulative,
settingsAnimationSpeed, settingsBackground, settingsBackgroundMusic,
settingsBackgroundMusicSubtitle, settingsLeftHanded, settingsLeftHandedSubtitle,
settingsSectionAudioFeedback, settingsSectionDisplay, settingsSoundEffects,
settingsSoundEffectsSubtitle, settingsTitle, share, solitaireSubtitle, solutionReplayResume,
solutionReplayStop, solutionReplayThinking, spiderCompletingSuitsContent,
spiderCompletingSuitsTitle, spiderDealingFromStockContent, spiderDealingFromStockTitle,
spiderDifficultyContent, spiderDifficultyTitle, spiderLayoutContent, spiderMovingCardsContent,
spiderObjectiveContent, spiderSubtitle, spiderTipsContent, statBestStreak, statCurrentStreak,
statGames, statTotalWins, statWinRate, statWinRateMultiline, statWins, statisticsAverageMoves,
statisticsAverageTime, statisticsBestScore, statisticsBestScorePlaceholder, statisticsBestTime,
statisticsCurrentWinStreak, statisticsExport, statisticsGamesLost, statisticsGamesWon,
statisticsLongestWinStreak, statisticsRecentSummary, statisticsResetButton,
statisticsResetConfirm, statisticsResetMessage, statisticsResetTitle,
statisticsSectionBestRecords, statisticsSectionGames, statisticsSectionRecentPerformance,
statisticsSectionStreaks, statisticsSectionTotals, statisticsTabFreeCell, statisticsTabKlondike,
statisticsTabSpider, statisticsTitle, statisticsTotalGamesPlayed, statisticsTotalMoves,
statisticsTotalPlayTime, statisticsWinPercentage, tapToSkip, time, timedGameHeader,
todaysChallenge, toolbarCountLeft, toolbarHint, toolbarHome, toolbarRedo, toolbarUndo,
tutorialMovingCardsTitle, twoSuits, undo, victoryTitle, watchAgain, winStarsLabel.

Web keys present in `i18n/web-en.json`: webBadgeAppStore, webBadgeGooglePlay, webInstallRow,
webInstallScan, webMoreCelebrations.

**REQUIRED: add these to `i18n/web-en.json`** — until then the Back button's label, "Link
copied" and the two table names show as raw key names (the playground patches them in):
| key | English |
|---|---|
| `webBack` | Back |
| `webLinkCopied` | Link copied |
| `webTableClassicGreen` | Classic Green |
| `webTableMidnight` | Midnight |

Callers' strings (HUD captions, menu rows, dialogs, toasts, Victory stats) use more app keys:
score, hudMoves, hudMaxMove, restartChallenge, showMeHowToWin, showMeHowSolveButton,
solutionReplayBody, abandonConfirmTitle, abandonConfirmBody, noMovesAvailable, …

## Fonts and art
- `fonts/rozha-one-400.woff2`, `fonts/figtree-{500,600,700,800}.woff2`: subset to Latin, Latin-1,
  Latin Extended-A, typographic punctuation, arrows, € ™ − (tabular figures kept). Other
  scripts fall back to system fonts until the translation pass (the app bundles Noto Serif
  Display / Manrope, Amiri / Vazirmatn, Frank Ruhl Libre / Heebo for those). OFL: `fonts/*-OFL.txt`.
- `img/velvet/`: `emblem_{klondike,freecell,spider}.webp` (192), `crest_ring.webp` (288),
  `crown.webp` (72, the app's 3.0x crown), `room_{phone,tablet}_{grey,gold}.webp` (Home),
  `tile.webp` (the quiet screens and theme swatches), `carve_{klondike,freecell,spider}.webp`
  (420, alpha carving masks for the table's carved emblem). Badges and the QR are the page's
  (`img/app-store.webp`, `img/google-play.webp`, `img/qr-get-solitaire.svg`).

## Fitting long words (the app's rules)
- HUD captions drop their tracking together, then shrink; the mode line drops its tracking, may
  shrink to 10 px beside the HUD, and below that takes its own row above the HUD (the top inset
  grows; `onInsets` fires).
- Toolbar labels, segment labels (a word wider than its segment puts the whole label on one
  shrunk line), Home tile names and subtitles (`_TileSubtitle`), dialog / screen titles: shrink to
  fit, never break inside a word.
- Arabic, Persian, Thai, Japanese, Korean and Chinese pages drop all letter tracking (`:lang()`).

## Spoken labels to revisit in the translation pass
Built with fixed English punctuation and order (numbers are already localized):
HUD stat `"{label}: {value}"` and time `"{time}: {mm:ss}"` (chrome.js), mode line `"{header}, {streak}"`,
toolbar `"{Undo}, {n left}"`, auto-complete cover `"{title} {hint}"`; Home medallion
`"{game} · {Daily Challenge} · {Completed}"` and tile `"{game}, {subtitle}"` (home.js); sheet daily button
`"{Today's Challenge}, {status}, {streak}"` (sheet.js); Victory cells `"{label}: {value}"` (victory.js);
statistics strips and rows `"{label}: {value}"` (screens.js).

## Notes (app vs brief, web-only choices)
- Tab order: the switch sheet uses the board's Klondike · Spider · FreeCell (pick 2B); Home's
  dailies and tiles and Statistics use the app's Klondike · FreeCell · Spider.
- The Play menu's quiet rows (New Game, Restart) use cream at 80 % (the app's 72 % measured
  about 4.2 : 1 under the menu's top light; 80 % gives 4.7 : 1). Everything else is ≥ 4.5 : 1
  where the text actually sits, in both tables.
- Not exported (no screen here uses them): the laurel, the filigree pieces, the curtains, the
  Velvet Crown card back.
- Statistics: the app keeps **one set per game** (game_statistics / spider_statistics /
  freecell_statistics have no draw-mode or suit split). The panel shows the app's per-game numbers;
  per-mode tabs were not added.
- The stats well counts up whole numbers only (as the app); give `count` for a formatted score.
- `webInstallRow` reads "Get Solitaire on your phone"; the brief's text was "Play on your phone too".
- Web-only: the compact chrome (h < 420), the compact Play menu (46 px rows) and compact popups
  (72 px crest, 24 px title, two buttons side by side) on a short stage, the two-column Victory
  panel and the side-by-side sheet buttons on a short wide stage, the sheet's side borders and 560 px width on a wide stage, the
  Background picker as two inline tiles, the QR in the install row on a desktop pointer.
- On a short stage the sheet's New Game / Today's Challenge, a popup's buttons and the Victory
  panel's buttons stay in view; the part above them scrolls with fading edges (the app's
  pinHead). The Victory body glides up at 1 s to show what is below, unless the player scrolled.
