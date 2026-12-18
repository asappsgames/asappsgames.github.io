# Web Solitaire — how to check it

All from the repo root. Nothing here is published (`_tools/` is not served).

## Unit tests (engines, adapters, data, app layer)
    node --test _tools/tests/*.test.js

## The page, headless (Chrome via CDP, Node 22)
    node _tools/solitaire-serve.mjs "$PWD" 8461            # no-store static server (stop it after)
    node _tools/solitaire-check.mjs http://127.0.0.1:8461/play/solitaire/ klondike _tools/solitaire-play.js 390 844
    node _tools/solitaire-check.mjs http://127.0.0.1:8461/play/solitaire/ spider   _tools/solitaire-regress.js 390 844
- `solitaire-play.js`: a full play-through (deal, hint, move, undo/redo, Home + resume, a whole Show Me How
  demo, a player win finished by auto-complete, the Victory panel).
- `solitaire-regress.js`: the bugs the four reviews of 2026-12-17 found (daily vs saved game, undo/redo sounds,
  Stop = pause, Restart from a paused demo, leaving mid-demo, Vegas bank, Skip = one fanfare, gear under Victory,
  switching game closes Victory, a win during the flight, a full daily win).
- Games: klondike, spider, freecell. Any width/height; add a folder as 6th argument for a screenshot.
- `?selftest` in the page address exposes `window.__sol` (the controller and helpers) for these scripts.

## Phone testing on the LAN
    node _tools/solitaire-serve.mjs "$PWD" 8001 0.0.0.0
Then open http://<this Mac's LAN address>:8001/play/solitaire/ on the phone (no-store, so a reload is always fresh).

## Proof that the engines match the app
The Dart-vs-JS differential drivers and the deal export live outside the repo, in
`_design/parity-solitaire/` beside the website folder (README.txt, README-klondike.txt, README-spider.txt,
README-freecell.txt). They run the app's own Dart (copied, never edited) against the JS ports.

## Module notes
`table.md`, `kit.md`, `fx.md` in this folder: the API, the ported numbers (with the app's file:line) and what
differs from the app, for the table, the Velvet kit and the effects / sound.
