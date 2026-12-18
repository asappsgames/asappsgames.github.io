# FX — win celebrations, sound effects, music

Owner: the FX agent. Plain ES modules, no build step, no libraries.
Sources ported (read only): the app's `lib/ui/celebrations/` (Card Shower = `defs/fx_gilded.dart` `_CardShowerA`),
`lib/ui/widgets/win_celebration.dart` (WinConfetti), `lib/ui/velvet/velvet_win.dart` (VelvetVictoryOverlay),
`lib/ui/widgets/held_breath.dart` + `lib/game/scenes/game_scene_mixin.dart` (Held Breath, foundation run),
`lib/game/services/{sound,music}_service.dart` and the native players (AppDelegate.swift, MainActivity.kt).
Where the mockup JS (`_design/solitaire-web-board/ref/celebrations`) and the Dart differ, the Dart is followed.

## Files
| File | What |
|---|---|
| `fx/index.js` | public API: `celebrate`, `heldBreath`, `preload` |
| `fx/stage.js` | FxStage on canvas 2D: design-space fit, board mapping, cards, layers, the gathering |
| `fx/shower.js` | Card Shower (seed 11, P 3350 ms, T 5250 ms) |
| `fx/gilded.js` | card physics, light sweep, gold leaf, tumbling cards |
| `fx/confetti.js` | the classic confetti (the `confetti` 0.8.0 package with the app's settings) |
| `fx/breath.js` | the Held Breath vignette |
| `fx/sprites.js`, `fx/math.js` | pre-blurred sprites; easing, mulberry32, ballistics |
| `../sound.js` | sound effects (Web Audio) |
| `../music.js` | background music (streamed `<audio>` through Web Audio) |
| `../../../snd/*.mp3` | 24 effects, 150 KB in total |
| `../../../music/track_1..6.mp3` | 6 tracks, 7.0 MB in total; one track (1.1–1.4 MB) downloads at a time, only while music is on |

## API (one line each)
- `celebrate(stageEl, opts) → { panelAt, done, skip(), destroy() }`: plays the win celebration over `stageEl` (which must be positioned).
- `heldBreath(stageEl, { reduceMotion?, scale?, zIndex?, signal? }) → Promise<boolean>`: the 1150 ms × `scale` vignette; true when it ends, false if aborted.
- `preload(cardImage?) → Promise<void>`: warms the faces Card Shower draws (7 to K of each suit). Call it at the winning move.
- `prepare(stageEl, opts) → Promise<void>`: builds the Card Shower ahead (card art, pre-scaled faces, stage, first frame) in small tasks. Call it when the Held Breath starts, with the same options `celebrate()` will get. `celebrate()` on the same stage then adopts it and starts without a long task. If unused, it is dropped after 15 s; a new call replaces the last; it does nothing for confetti or under Reduce Motion.
- `sound.play(name, opts?)`: plays the app's sound `name` (table below); unknown names are ignored.
- `sound.foundationRun()` / `sound.resetFoundationRun()`: the app's foundation pitch run (8 notes, 2.5 s window).
- `sound.stopDeal()`: cuts the deal riffle.
- `sound.setEnabled(bool)` / `sound.setVolume(0..1)` / `sound.enabled`: the effects setting and volume (app default on, 0.5).
- `sound.unlock()`: optional; the module unlocks audio by itself on the first user activation (pointerup, touchend, click or keydown; a touch's pointerdown is not one). Chromium and Firefox create the context after the frame that shows the tap; WebKit (iOS) creates it inside the gesture, where it must. Later gestures and a return to the tab resume a suspended context. The 24 effects are fetched in a later task at low priority: the move sounds first, then `win`, `selection` and `recycle`.
- `music.setEnabled(bool)` / `music.setVolume(0..1)` / `music.enabled` / `music.playing`: the music setting (off by default, lazy) and volume (0.5). Music saved as on creates no element and downloads nothing until the page's first user activation, then starts inside it.

### `celebrate` options
| Option | Meaning |
|---|---|
| `kind` | `'cardShower'` (default) or `'confetti'` |
| `piles` | Klondike/FreeCell: the four foundations, left to right, `[{ rect: table.rectOf('f0'), ids }]`. `ids` are the pile's card ids, and the first id gives the suit, so the celebration's kings match the table's. **Pass a function** `() => [...]` so a resize (a phone turning) re-measures them. |
| `area` | Spider: `table.rectOf('done')`, the row of completed runs (or a function returning it). Four card-high piles are centred on it, as in the app; the suits stay the celebration's own. A `piles` array with exactly one entry is treated as `area`. |
| `cardImage` | `(id) => url`, e.g. `table.cardImage`. Default: `img/cards/<id>.webp` |
| `onBoardPiles(own)` | Called once, after the first frame is on the canvas. `true`: the celebration now draws the foundations, so hide the table's foundation (or done-row) cards until the next game. |
| `reduceMotion` | Defaults to `prefers-reduced-motion`. When true, nothing plays and both promises resolve at once. |
| `tapToSkip` | Default true. A transparent catcher covers the stage until the panel; a tap resolves `panelAt`. |
| `zIndex` | Card Shower 40 (above the table, HUD and toolbar, below the panel's scrim); confetti 60 (above the panel) |
| `loadTimeout` | ms to wait for the card art (default 2500). If it fails, nothing plays and both promises resolve. |

Contract details:
- **Card Shower:**
  - `panelAt` resolves at P = 3350 ms (plus 690 ms when piles are gathered), on `skip()`, or from a timer fallback (P + 400 ms) so a hidden tab never holds the win.
  - `done` resolves at T = 5250 ms. The run continues under the panel after a skip, as in the app.
  - After `done`, the frame loop has stopped and **the final frame stays on the canvas** (a loose heap under the scrim). Call `destroy()` when the panel goes away (new game, Home).
- **Confetti:** `panelAt` resolves at once. `done` resolves when the last piece has left the stage (about 4–6 s); the canvas then removes itself.
- **`destroy()`** stops everything, removes the canvas and the catcher, and settles both promises, so nothing waits forever. Check your own state after awaiting them.

### Win flow, as the app does it
1. At the winning move, call `preload(table.cardImage)`, then play the win sound at the winning card's touch-down.
2. Call `prepare(stage, o)` with `o = { kind: 'cardShower', piles: () => [...] /* or area */, cardImage, reduceMotion }`, then `await heldBreath(stage, { scale: animationDurationScale(speed) })`. The shower builds during the dim. Win recording never waits on it.
3. Call `celebrate(stage, { ...o, onBoardPiles })`.
4. Show the Victory panel when `panelAt` resolves; it slides in over its scrim while the shower finishes underneath.
5. When the panel closes, call `destroy()` and un-hide the foundations.

The app's new player with no celebration unlocked gets `kind: 'confetti'` with the panel at once. The owner picked Card Shower (5B) for every web win.

## Sound-event map (the app's calls, per game event)
Play at the moment a card **touches down** (the flight's contact), not after the settle.
| Game event | Call | Note |
|---|---|---|
| Any button press (toolbar, menus, sheet, settings) | `play('tap')` | |
| Picking a table colour | `play('selection')` | |
| A card or run is lifted (drag starts) | `play('pickUp')` | |
| A move lands on a **foundation** (drag, magnet, tap-to-move) | `foundationRun()` | consecutive cards climb 8 notes; a pause of more than 2.5 s starts again |
| A move lands anywhere else: 1 card / 2+ cards | `play('place')` / `play('placeStack')`, plus `resetFoundationRun()` | `place` picks one of three takes, never the same twice running |
| The winning move's landing | `play('win')` | the fanfare waits for the last card's touch-down |
| Klondike auto-complete, each card | `play('foundation', { step: Math.floor(rank * 6 / 13) })` | rank 0 = A … 12 = K: one rising phrase; the last card plays `win` |
| FreeCell auto-complete, each card | `foundationRun()`, then `resetFoundationRun()` after a King | four rising lines; the last card plays `win` |
| Show Me How replay, foundation moves | `play('foundation', { step: n++ })` | n starts at 0 for each replay; other moves play `place` / `placeStack` |
| Klondike: stock → waste / waste → stock | `play('draw')` / `play('recycle')` | |
| Deal starts / each dealt card / deal ends or is cut short | `play('shuffleForDeal')` / `play('dealTick')` / `stopDeal()` | ticks are throttled to one per 55 ms at gain 0.55 |
| Spider: a row dealt from the stock, each card | `play('dealTick')` | no riffle |
| Klondike and Spider: a face-down card turns up after a move | `play('flip')` | at the flip's edge-on moment (Klondike: `solitaire_game_scene.dart` `_soundAt(delay + _flipEdgeOn, _sound.flip)`). FreeCell has no face-down cards. |
| Spider: a K→A run completes (not in auto-complete) | `play('suitComplete')` | the win sound, as in the app; during auto-complete each run plays `foundationRun()` instead |
| Invalid tap or drop (the decline shake, or the polite return) | `play('invalid')` | |
| Undo / redo | `play('undo')` / `play('redo')` | the same sound |
| Hint button (all three games); idle nudge (Spider and FreeCell) | `play('hint')` | gain 0.8. Klondike's idle nudge is silent in the app. |
| Win: Spider when its eighth run lands; Show Me How's win too | `play('win')` | |
Not ported, since the web doesn't use them: TriPeaks chain/peak/wild, the reward `popup`, and the Palace ambience.

Overlap caps are the app's native pool sizes: draw 3, deal tick 3, win/recycle/deal shuffle/hint 1, the rest 2. Past a cap, the oldest copy is cut.

## What differs from the app, and why
- **3D tumble:** drawn with its orthographic projection. Canvas 2D has no perspective; at the app's 700 px perspective, the largest tumble (about 38°) would add only a 2–3 % keystone.
- **Card faces:** pre-scaled once to their drawn size, and rounded to 8 % of the width (the app's card radius), because the face art is square-cornered.
- **The gathering** (when the foundations are a column: desktop and landscape, like the app's tablet landscape): a pile waiting for its turn stays drawn where it is, and the 14° turn eases in over the first 15 % of the flight. In the app those piles vanished for up to 210 ms and appeared already turned.
- **No celebration sounds:** the app plays none either; the mockup's cues are labels only.
- **Reduce Motion:** nothing plays for either kind, exactly as the app. The brief called confetti "the Reduce Motion fallback", but the app's WinConfetti draws nothing under Reduce Motion. The Held Breath becomes a 400 ms static dim.
- **Pitch ladder:** it is 8 recorded files (`foundation_1..8`), not five pitch-shifted copies (the brief's `cardPlacement_1..5`).
- **Music:**
  - The app's tracks are 64 kbps, 22 kHz stereo. Re-encoding them to 96–128 kbps would only make them bigger and worse, so the audio is stream-copied as-is.
  - The embedded cover art and all tags were stripped.
  - The app has no music fades. Here a 0.25 s ramp-in and a 0.12 s ramp-out stop clicks on toggling; hiding the tab pauses at once.
- **Audio session:** on iOS 16.4+ `navigator.audioSession.type = 'ambient'`, the web twin of the app's `.ambient` + mix-with-others (follows the silent switch, never stops the player's own music). Older iOS ignores it.
- **No haptics:** iOS Safari has no vibration API, and Android's `navigator.vibrate` is a crude buzz, not the app's taptic clicks. The main session's settings already drop vibration.
- **Card Shower's first frame** is painted before `onBoardPiles(true)`, so the table's foundations never blink empty.
- **The mockup's `simCards`** read each card's row index as its starting rotation (an accident); the Dart starts every card at 0°, and so does this port. With the mockup's inputs restored, this port reproduces its landing times bit for bit.
- **SFX files:** each starts on its first sample (the source files already did). Dead tails were trimmed (`tap` was 1 s with 64 ms of sound and a −54 dB click at the end). MP3 encoder delay is skipped at decode time, so taps stay instant in every browser.

## Playground
`_design/solitaire-dev/fx/index.html` (outside the repo). Serve the folder that holds both `_design/` and the worktree, then
open `/_design/solitaire-dev/fx/`.
- Buttons for every sound, the ladder, music and both celebrations, plus phone, desktop (foundation column, gather path) and Spider-area layouts, the two tables and Reduce Motion.
- `?manual=1` replaces requestAnimationFrame with a manual clock (`window.__advance(ms)`) for frame captures.
- Until the table's `img/cards/` exists, the faces are the board's copies of the app's art.
