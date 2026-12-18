# The table (`js/ui/table/`)

The velvet, the cards on it, every touch and every card animation for Klondike, Spider and
FreeCell. It implements the Table contract in `_design/solitaire-ui-ARCH.md`, plus a few
optional extras (marked **extra**).

| File | What it is |
|---|---|
| `index.js` | `createTable()`: DOM, render/diff, flights, drag resolution, hint, shake |
| `layout.js` | Pure geometry (no DOM): card size, pile places, the 3B close-up. Checked in Node |
| `motion.js` | `LivelyMotion` numbers, Flutter curves, the per-frame pose, keyframe sampling |
| `hand.js` | The card in the hand: spring trail, lean, lift; release velocity |
| `match.js` | Card identity across renders (Spider's duplicate ids) |
| `art.js` | Card art sets and loading. A view shows once the back and the faces it shows face up are decoded; the rest of the set loads in the background. Cards draw as `<img decoding="sync">`, so a face is never painted blank. |
| `../../../css/table.css` | Every style the table uses |
| `../../../img/cards/<id>.webp`, `img/back.webp` | Card art, 300 × 450, 411 KB: tablets, desktops, and `cardImage()` for celebrations |
| `../../../img/cards-s/<id>.webp`, `img/cards-s/back.webp` | Card art, 160 × 240, 164 KB: used when card width × devicePixelRatio ≤ 160 (phones; most non-retina screens) |
| `../../../img/table-tile.webp`, `img/table-carve-<game>.webp` | Damask tile (780 px, shown at 390) and the carved emblem masks (512 px) |

## API

```js
import { createTable } from './ui/table/index.js';
const table = createTable(stageEl, { onTap, onStock, onDragStart, canDrop, onDrop, onFeel });
```

`stageEl` is the full-height game stage. The table prepends `.sol-tbl` (the velvet and the carving)
and appends `.sol-cards` (cards at rest) and `.sol-air` (cards in flight or in the hand). If the
stage is `position: static` it gets `position: relative`. It needs the `.sol` root (tokens.css)
above it for `--th`, `--v5`, `--gold`…, and `css/table.css` loaded.

### Handlers (table → main)

| Handler | When |
|---|---|
| `onTap(ref, index)` | A tap (no drag) on a face-up tableau card, the waste's top card, a foundation's or a cell's top card. `index` −1 is a tap on an empty pile's well. Nothing fires for face-down cards, lower waste cards, or Spider's row of kings (as in the app). |
| `onStock()` | A tap on the stock, its paper edge, or its empty slot. |
| `onDragStart(ref, index) → boolean` | The finger moved past the slop (10 px touch and pen, 5 px mouse) on a draggable card. Return `true` for any face-up run to match the app (it lifts any face-up run; an illegal drop glides back). `false` means no drag and no tap. |
| `canDrop(fromRef, index, toRef, opts?) → boolean` | The game's own rule (FreeCell's supermove limit, Spider's same-suit runs). Asked with 3 arguments (the plain rule) for every tableau, foundation and cell pile when a drag starts, to light the legal ones, and for the pile under the finger at release. Asked with `{ magnet: true }` only for the flick and the near-miss magnet, so a stricter near-miss rule applies there (FreeCell: never snap into a free cell). |
| `onDrop(fromRef, index, toRef) → boolean` | Release on a legal pile, or a flick or magnet hit. Apply the move. Then call `render(vm, { cause: 'drop', from: { ref: fromRef, index } })`, inside `onDrop` or right after, and return `true`. If you return `false` the run glides home. If you return `true` but no `'drop'` render arrives within 600 ms, the run also glides home. |
| `onFeel(event, info)` **extra** | The moments the app plays sounds and haptics. These are timed inside the flights, so only the table knows when they happen. See the table below. |

### Methods (main → table)

| Method | |
|---|---|
| `setInsets({ top, bottom })` | Pixels the kit's HUD (top, its bottom edge) and toolbar (bottom, its full extent) take. Feed it the kit's `onInsets`. The table adds the app's own gap under the HUD (8; Spider 6; tablet 10). |
| `setOptions({ leftHanded, reduceMotion, speed, locked })` | `speed` is the app's **duration scale**: Slow 1.5, Normal 1, Fast 0.55 (`GameSettings.animationDurationScale`, game_settings.dart:549). `reduceMotion` defaults to `prefers-reduced-motion`. `locked` (**extra**) makes the board take no touch, like the app's `AbsorbPointer` during Show Me How, auto-complete and on a won board. Set it then; a run in the hand goes home. The table locks itself while a deal or a Spider row is in the air. |
| `render(vm, { cause, from }) → Promise` | Shows `vm` and animates the difference from the last one. The promise resolves when every animation **this render started** has settled. A view whose face-up cards aren't decoded yet (only in the first seconds, on a slow network) waits for them, in order behind any view already waiting. |
| `pulseHint({ from: { ref, index }, to?: { ref } }) → Promise` | Three gold pulses (500 ms each) around the run to move and the destination's top card, then they go. `from.ref: 'stock'` pulses the stock, or its empty well for a reset hint. Resolves when over (1.5 s). |
| `clearHint()` | Removes the pulse at once. A render that changes the board also clears it. |
| `shake(ref, index) → Promise` | The decline shake on the run from `index` to the top (320 ms × speed). Play the invalid sound yourself when you call it; the table sends `onFeel('shake')` for the haptic. |
| `rectOf(ref) → DOMRect` | Viewport rect of a pile (tableau: the whole column). |
| `cardImage(id) → string` | URL of a face image. |
| `settled() → Promise` **extra** | Resolves when nothing is in the air. |
| `busy` **extra** | `true` while any card is flying. |
| `hidePiles(refs)` **extra** | Hides every card of those piles, for example while the celebration draws the foundations itself. Call `hidePiles([])` to show them again. |
| `destroy()` | |

### View model

```js
{ game: 'klondike' | 'spider' | 'freecell',
  piles: [ { ref, kind, cards: [ { id, up, dim? } ] } ],  // bottom → top; missing refs = empty
  stockEmptyIcon: 'recycle' | 'none',   // Klondike's empty stock: recycle mark + "Tap to reset", or a plain well
  suits: 1 | 2 | 4,                     // extra, Spider: shows the app's "2 Suits" pill; omit to hide it
  doneCount, wasteFan }                 // accepted; see "Deviations" for wasteFan
```

- **refs:** `stock`, `waste`, `f0`–`f3`, `c0`–`c3`, `t0`–`t9`, `done`.
- **Spider `done`:** put each completed run's 13 cards in, K first (bottom) to A, as the app's
  foundation piles hold them. The table draws the King of each run in the app's overlapping row.
  A done pile holding only the Kings also works, but the run-home gather then has nothing to gather.
- **`dim`:** optional. Without it the table dims what the app dims. In Spider that is a face-up
  card not in the movable same-suit run at the top of its column (`getDimmedCards`,
  spider_game_state.dart:1684). In FreeCell it is the same with alternating colours
  (freecell_game_state.dart:1594). Klondike dims nothing.
- **Duplicate ids (Spider):** cards both views share at the bottom of a pile keep their element.
  Everything else is matched by id, the `from` hint first, then the nearest previous position
  (`match.js`). So the duplicate that really moved is the one that flies.

### Causes

| cause | What animates |
|---|---|
| `deal`, `restart` | Everything placed afresh. Tableau cards fly from the deck in the app's row order: Klondike from the stock (28 ms apart, flip 35–85 %, squash ×0.75), Spider from the stock's top back (19.6 ms), FreeCell from cell 0 (28 ms, squash ×0.75). 300 ms flights, −14° spin. Board input is ignored until the deal is down. |
| `load`, `none` | No flights: every card is placed at once. A `none` render of an unchanged view is a no-op that keeps any flight going. |
| `tap`, `move`, `replay` | The Lively flight per run (30 ms chain). A revealed card turns over after 70 ms. |
| `drop` | The run glides on from exactly where the hand let go. A revealed card turns after 40 ms. |
| `undo`, `redo` | Every flight lands first, then the move flies back. Cards turned by the move flip in place at once. |
| `auto` | Flights are a fixed 280 ms (`autoFlight`). **Gaps are yours** (see below). |

Whatever the cause, these are recognised from the diff:

- Klondike stock → waste: the draw-1 flip with a full-fan slide, or draw 3 at 70 ms apart.
- Klondike waste → stock: the recycle. The top 6 fly, the rest wait under them.
- Spider stock → tableau: a dealt row, 40 ms apart.
- Spider tableau → done: run home. The fan gathers into the King's place in 240 ms, the King flies
  to its slot in 380 ms, and the uncovered card turns 80 ms after the gather. If no face-down card
  is left, an all-clear sweep follows.

Cards that stay in a pile but change place (a fan making room, a column closing up, the stock
thinning) slide flat. A render lands only the flights of the cards it touches again (the app's
`landFlightsOf`). Other flights keep flying, so overlapping renders are fine.

### `onFeel` events: the app's sound and haptic for each

| event | info | The app plays |
|---|---|---|
| `pickup` | `{ ref, index, count }` | `SoundService.pickUp`, haptic `cardPickup` |
| `land` | `{ from, to, toKind, count, cause, ids }` | At the first card's touch-down. To a foundation: `playFoundationPlacement` (the pitch ladder), haptic `foundationPlacement`, or `suitCompleted` when that foundation now holds 13 (Klondike/FreeCell). Otherwise `place` (1 card) or `placeStack`, haptic `cardDrop`. For the winning move, the win fanfare instead. `cause: 'auto'`: the ladder note of the card's rank (`foundation(rank·6/13)`) and no haptic. `stock→waste` / `waste→stock`: haptic `cardDrop` only. |
| `flip` | `{ ref, index }` | `flip`, when a revealed card stands edge-on |
| `draw` | `{ count }` | `draw`, edge-on, once per drawn card |
| `recycle` | `{ count }` | `recycle` |
| `dealTick` | `{ ref, index }` | `dealTick` + haptic `dealTick`, per dealt card |
| `dealDone` | `{ game, row? }` | `stopDeal` (cut the shuffle) + haptic `dealDone`. Start `shuffleForDeal` yourself when you render a `deal`. |
| `rowFlip` | `{}` | Spider row deal: one `flip`, edge-on |
| `runHome` | `{ from, count, ids }` | Spider: `suitComplete` + haptic `suitCompleted` (in a cascade: the ladder note, no haptic) |
| `return` | `{ ref, index, count }` | A drag that found no home glides back: `invalid` + haptic `invalidMove` |
| `shake` | `{ ref, index }` | haptic `invalidMove` |

### What the main session drives

- **Auto-complete cadence** (solitaire_game_scene.dart:3542). Commit one card, `render(vm, { cause: 'auto' })`
  **without awaiting**, then wait 110 ms, ×0.88 per card, never below 42 ms, all × `speed`, and do
  the next. Spider: the same gaps between merges; its runs go home through the run-home path.
- **Spider sweep.** Render the move, await it, then render the view with the run in `done`.
  This is the app's order: the run sweeps as the move lands. A single render with both also works.
- **Deal sounds.** Start the shuffle with the `deal` render; `dealDone` tells you when to stop it.

## Layering

| Layer | z-index | What sits there |
|---|---|---|
| `.sol-tbl` | `--sol-z-table` 0 | The velvet and the carving |
| `.sol-cards` | `--sol-z-cards` 10 | Cards at rest, wells, rings, the hint, the pill, the sweep |
| kit `.kv-chrome` | 20 | HUD, toolbar, toasts |
| `.sol-air` | `--sol-z-air` 25 | Cards in flight or in the hand: they pass over the HUD like the app's Overlay |
| kit screens, sheets, dialogs | 40+ | Cover everything |

Only a card in the hand has `will-change: transform`, and the lifted shadow renders only for a card in flight or in the hand. Flights composite by themselves (Web Animations). A deal shows all its cards at rest together when the last lands (the app's `flyBatch`), so resting cards need no layers of their own. Screen readers: the foundation A marks are hidden, a covered well is hidden, and the empty stock's "Tap to reset" is read even when it is too long to show (the app's `_resetLabel`).

Touch: `touch-action: none` sits only on the card elements. A finger that starts on the felt or on a
well scrolls the page. Pointer capture sits on the resting layer, which never moves.

## Ported numbers (Dart file:line)

Paths are under the app's `lib/` folder.

**Card sizes** (`_calculateCardDimensions`: solitaire_game_scene.dart:1742, spider_game_scene.dart:1110, freecell_game_scene.dart:828)

| | phone | tablet portrait | landscape |
|---|---|---|---|
| Klondike card width | W / 8.2 | W / 9.5 | min((W−80)/9.5, avail/4.3/1.5) |
| Klondike gap | clamp((W−7cw−4)/6, 4, 8) | 0.10·cw | 0.08·cw |
| Spider card width | W / 11.5 | W / 12 | min((W−80)/12, …) |
| Spider gap | 4 | 0.08·cw | 0.06·cw |
| FreeCell card width | W / 9.5 | W / 10.5 | min((W−80)/12, …) |
| FreeCell gap | 6 | 0.10·cw | 0.08·cw |
| Steps (face-up / face-down / fan) | 25 / 15 / 18 (Spider 21.25 / 12.75) | (25, 15, 18) × cw/120 × (2.2, 3, 2.2) | × (2.1, 3, 2.0) |

- Card height is 1.5 × width (constants.dart:16).
- Landscape `avail` = H − max(chrome, 230), with chrome = insets + gaps + 30.
- **Top rows**
  - Klondike: margin 7, foundation gap 7.5, waste–stock gap 5. On tablets these are 1.2 sp, 0.8 sp and 1.2 sp. The waste is pinned at its stock-side edge and fans its top 3 cards (solitaire_game_scene.dart:1838).
  - FreeCell: margin 5 and pile gap 5 (:1419).
  - Spider: margin 5 (tablet 12, landscape 16). The kings and the stock overlap by 0.35 cw, one back per 10 stock cards (spider_game_scene.dart:1564, :1657, :1726, :2669).
- **Gaps**
  - Under the HUD: 8, Spider 6, tablet 10 (landscape 8, Spider 4).
  - Top row to tableau: 10, Spider 8, tablet 12 (Spider landscape 6) (solitaire_game_scene.dart:1268–1289, spider :1270–1286).
- **Landscape**
  - Klondike: foundations left (12 | 8), tableau, then the waste box (cw + 2 fan, pinned outer) with the stock under it (solitaire_game_scene.dart:1428).
  - FreeCell: foundations | tableau | cells (freecell_game_scene.dart:1131).
  - The side piles step by clamp((availH − 4ch)/3, 0, sp/2).
  - Left-handed mirrors the sides. The tableau never mirrors.
- **The board stays left to right in every language:** `VelvetBoardLtr`, velvet_board.dart:59.
- **Carved emblem**
  - Width 0.41 × the stage's shortest side, at Alignment(0, .30) in portrait and (0, .35) in landscape.
  - Three alpha layers: light +3 px at .24 (th→white 60 %), shadow −2 px at .22, floor at .30 (th→black 72 %).
  - Source: VelvetTableEmblem, velvet_board.dart:140.
- **Table background**
  - The tile is 390 px, repeated from the centre and coloured by the theme (`BlendMode.color`).
  - Shade: ellipse 120 % × 90 % at (50 %, 42 %), v5 from 0 at 52 % to .75.
  - Still candle: 60 % × 34 % at (50 %, 6 %), rgba(255,214,140,.165).
  - Source: velvet_background.dart:268–387, :719.
- **Wells**
  - Radius 0.12 cw. A v5 gradient from 45 % to 25 %, a 1 px gold rim at .35, and an 8 px top shade at .6.
  - Free cells add a 4 px dark band and a gold hairline 4 px in.
  - Foundations show an "A" in Rozha One at 0.42 ch, gold at .55.
  - The empty stock shows the refresh mark (24 px, 1.6 stroke) and "Tap to reset" in 12 px, 700 weight, only when it fits.
  - Source: velvet_board.dart:191–282, card_pile_widget.dart:1049–1160.
- **Cards**
  - Radius 0.08 cw.
  - Resting shadow by stack depth: alpha .18 + .03d (max .12), blur 3 + d, offset (1 + .2d, 1.5 + .5d), plus an ambient shadow .08, blur 8 + .8d, spread −1.
  - Edge treatment: fronts get a dark top line (.10 → 0 at 5 %), backs a white sheen (.10 → 0 at 9 %), both with a .08 foot at 93 %.
  - Dimmed cards get v5 at 50 %.
  - Press: scale .96 over 90 ms easeOut.
  - Source: simple_card_widget.dart:14–47, :103–200.
- **Klondike stock edge**
  - 5/4/3/2/1 leaves at ≥ 20/14/9/5/2 cards, step max(1.8, 0.02 cw).
  - Colour #EDE7D6 darkened 6 % per leaf.
  - Source: card_pile_widget.dart:431.
- **Drop target ring**
  - 2 px goldHi plus a gold glow, around the landing card ± 3 px.
  - Opacity .5 on every legal pile and 1 under the card, fading in 140 ms.
  - Source: card_pile_widget.dart:203–311.
- **Hint**
  - goldHi 2 px, radius 10, a three-layer glow.
  - Pulses from 0.3 to 1 and back, 250 ms each way, three times. Under Reduce Motion it holds at .85 for 1.5 s.
  - Source: card_pile_widget.dart:1165–1363.

**Motion** (constants.dart `LivelyMotion` :209, `AppCurves` :301; card_animation_service.dart)

- **Flight** (_flight :808, _drawFlight :1050)
  - Duration: 150 + 9√d ms, clamped to 220–400.
  - Arc: 0.22·d, clamped to 26–70 (×0.8 for a run).
  - Lean: 10° into the direction of travel (×0.6 for a run), unwinding as the card goes.
  - Lift: up to 1.09 (tablet 1.05; a run lifts 60 % of that), peaking at 30 % of the flight.
  - Curve: `livelyFlight` = 1 + 1.9u³ + 0.9u².
  - Landing squash 0.08 over a 180 ms settle (spread 0.42 × squash).
  - Runs chain 30 ms apart.
  - The flight shadow blends towards black .32, blur 18, offset (1, 8.5).
- **Release from the hand** (:401)
  - Duration: 220 + 4√d ms, clamped to 240–360. No arc. Starts at the hand's scale, lean and lift.
  - Polite return: 380 ms, arc min(0.16·d, 50), then a 5 px side-to-side settle over 220 ms.
- **The hand** (card_pile_widget.dart:1396)
  - Lift 1.09 (tablet 1.05) with an easeOutBack spring over 260 ms.
  - Spring k 0.0032/ms² and damping 0.075/ms, in 8 ms steps. Each card down the run follows k/(1 + 0.5·min(i, 3)).
  - Lean 22° per px/ms of speed, at most 9°, smoothed over τ 70 ms. Cards down the run lean 12 % less each.
  - Shadows: the head card 0.75, the rest 0.3.
- **Flip in place** (:621): 280 ms with a hop of 0.17 ch and a squash of 0.07. Reveal delays: 70 ms for a tap, 40 ms for a drop (solitaire_game_scene.dart:449).
- **Draw** (:562, scene :2639)
  - 280 ms, turning between 5 % and 70 %, spin −8°, arc 0.15 ch.
  - A full fan slides one slot over 182 ms while its first card fades. A short fan slides in 138 ms.
  - Draw 3: cards leave 70 ms apart, nearly flat.
- **Recycle** (scene :2793): the top 6 cards fly, 260 ms, 14 ms apart.
- **Deals** (scene :4338, spider :4625, :2608, freecell :3676): see Causes.
- **Shake** (:702): 320 ms; offsets 0 → 6 → −6 → 4 → −4 → 2 → 0 px (weights 1, 2, 2, 2, 2, 2), easeOut; it rocks 3° per 6 px about the run's top centre.
- **Magnet and flick** (game_scene_mixin.dart:251–366)
  - Drop test: a pile under the finger (a column counts down to 300 px below its last card).
  - Then a flick: a single card, vy < −1500 px/s and steeper than 45°, goes to the first legal foundation.
  - Then the magnet: the nearest legal pile whose top-card centre is within 0.9 cw of the released card's centre.
  - Otherwise the card goes back.
- **Reduce Motion** (:228): every flight is a straight 120 ms easeOut slide, turning at its middle, with no arc, lean, lift, squash or stagger. The hand lifts plainly, with no trail or lean.

## Web-only: long columns close up (owner's board pick 3B)

When a column's last card would pass the toolbar's top (stage height − `insets.bottom` − 4 px),
only that column closes up (`layout.js closeUp`):

1. Face-down steps shrink first, down to max(4, 0.075 ch).
2. Then the face-up steps, down to 0.271 ch + 1. Below that the corner (rank + suit, the top 27.1 % of a Classic face) would be cut.
3. Only if the column still doesn't fit do they go lower, to max(4, 0.1 ch).

Cards slide to the new steps in 200 ms. While a run is in the hand, its column keeps its steps.
The same rule applies in landscape and on desktop.

## Deviations from the app, and why

- **`LivelyMotion` instead of ARCH's numbers.** ARCH quotes the older `AppMotion` (110 + 9√d, 150–360,
  arc .18, ±5°, flips 180 ms). The app's `CardAnimationService` runs `LivelyMotion` (above), so that is ported.
- **Waste fan.** The app fans the waste's top 3 cards in Draw 1 as well as Draw 3
  (`maxVisibleWasteCards`, used unconditionally). The table does the same and ignores `vm.wasteFan`.
- **Landscape phones.** The app is portrait-only on phones. On a landscape phone the tablet-landscape
  formula is used without the app's 230 px banner-ad floor, which would leave about 19 px cards.
  It still gives about 25 px cards at 844 × 390, because the site bar, HUD and toolbar take 170 of 390 px.
- **Pick-up.** The app's feedback jumps to the finger by the touch slop. Here the cards spring from the pile to the
  finger (the same spring), so nothing jumps. The slop is 10 px touch and 5 px mouse (Flutter: 18 on iOS, about 8 on Android).
- **Press feedback** shows on pointer-down. Flutter waits up to 100 ms because the tap competes with the drag.
- **Flying shadow.** A card in the air keeps its small resting contact shadow under the lifted one. The app swaps it.
  This is cross-faded for speed and is barely visible.
- **Slides.** A waste fan re-spreading after a play, the Spider stock thinning, and columns closing up slide
  in 200 ms. The app snaps them.
- **Spider stock hint** pulses like the other hints. The app shows a steady glow.
- **King of spades art.** The app's `card_king_spades.webp` is the one face without the shared frame and
  rounded corners (400 × 600, opaque square corners, so it shows square on the app's table). The web copy is
  given K♥'s frame and corner alpha. This is an app asset defect worth fixing in the app too.
- **Not drawn here (other agents):** the Held Breath vignette and the celebrations (FX), the HUD, toolbar,
  toasts and the auto-complete pill (kit).
