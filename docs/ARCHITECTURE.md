# How OpenPlay is put together

OpenPlay is one web app (TypeScript + Preact, built with Vite) wrapped by Tauri 2 into desktop and
phone apps, and published on its own as an installable web app. Every game runs in the app's web view; the small Rust side only adds what a browser
cannot do — the WiFi server and network discovery. Nothing needs the internet.

```
src/
  main.tsx, styles.css     entry point and the one stylesheet (GitHub-dark look, JetBrains Mono)
  app/                     the shell: launcher, game screen, settings, rules, about, navigation
  core/                    shared engine pieces
    types.ts               the game contracts (TurnGame, ComponentGame, GameProps, Scene …)
    session.ts             runs a turn-based game: legal moves, undo, computer seats, saving
    bots.ts, botWorker.ts  computer players (search in a Web Worker for heavy games)
    scene.ts               declarative scene items drawn by ui/SceneView
    store.ts               settings, statistics and saves in localStorage (never throws)
    audio.ts               every sound is synthesised with WebAudio — no audio files
    rng.ts                 seeded random numbers (daily puzzles, replays, tests)
    packs.ts               imported puzzle packs (see packs/README.md)
  kits/                    reusable game parts: cards, chess rules + UCI engines, sudoku solver,
                           crossword generator, word lists, arcade helpers, puzzle helpers …
  games/<id>/              one folder per game; registry.ts lists them all with their metadata
  net/                     WiFi play: lan.ts (turn games: host + clients), live.ts (real-time games),
                           HostLobby, JoinPage, RemoteClient
  ui/                      SceneView and other shared widgets
src-tauri/                 the Rust app: window, WiFi server (lan.rs), bundling config, icons
public/                    static files: chess engines and word data (made by scripts/prepare-assets.mjs)
packs/                     sample puzzle packs and their format
web/                       what only the web release needs: service worker, manifest, icons
scripts/                   assets, version numbers, phone projects, signing, release notes
tests/                     Vitest tests, plus tests/e2e for the screenshot tour
```

## Two kinds of game

**Turn games** (`TurnGame`) — card, board, dice and most puzzle games — are pure state machines:

| engine function | what it does |
|---|---|
| `setup(options, seed)` | the starting state |
| `toAct(state)` | which seats may act now |
| `legal(state, seat)` | the actions that seat can take, each with a `path` of scene ids to tap |
| `apply(state, action)` | the next state (never mutates) |
| `view(state, seat)` | what that seat is allowed to see (hidden cards stay hidden) |
| `result`, `status`, `bot` | the outcome, a status line and the computer player |

`scene(view, ctx)` turns a view into a list of shapes (cards, pieces, squares, text) that
`SceneView` draws and animates. Because rules and drawing are separate, the same game works for
pass-and-play, against the computer and over WiFi, and is easy to test. A turn game can also
offer a `custom` view — chess uses this for its 3D board. With `custom.remote` WiFi guests get that view,
too; Topchi does this. Actions that cannot be listed, such as an angle and a force, are checked by
`valid(state, action, seat)`, and `steady` says that `pause` is the length of an animation and must not be
shortened.

**Component games** (`ComponentGame`) — the arcade games and a few puzzles — are Preact
components that own their screen and loop. They get `GameProps` (options, seed, settings, sound,
`onEnd`) and call `onEnd` when a game finishes so the shell can record it and offer *Play again*. A game
with a result screen of its own passes `quiet: true`.
The bigger ones keep their rules in a plain `engine.ts` (no DOM) with a separate `view.ts`
renderer, so the rules can be tested headless: Pinball, Brick Blitz, Snake Arena 3D, Mithai Match,
Gem Ruins, Zone Cutter 3D, Highway Brawl, Surang, Bhed Chaal, Kalpurza, Kismat and Tilism all work this way.

Levels that come with a solution carry it as data: Surang's solver finds one, Bhed Chaal, Kalpurza and
Tilism keep a `plan`. *Show me* plays it, and the tests play it as well, so no level can be impossible.
Whether a Surang level is also fair while the watchmen are awake is a question for a bot that looks a few
seconds ahead, as a player does: `npx vite-node tests/tools/surang-bot.ts` plays all of them, and
`npx vite-node tests/tools/surang-bot.ts old4,new10 5` plays two of them five times.

A component game can also be played over WiFi in real time: `Component` hosts with a `LiveHost`, and the
optional `Remote` component is what a guest sees. **Jugaad Jets** is the example, and the biggest game
of this kind:

| file | what it does |
|---|---|
| `data.ts` | robots, launchers, tapes, creatures and house rules as plain tables |
| `field.ts`, `maps.ts` | arenas from polygons, a signed-distance field for collisions, way-finding |
| `engine.ts` | all rules, 60 steps a second, no drawing; leaves a list of events behind |
| `bots.ts`, `lesson.ts` | computer players, creatures and the tutorial |
| `net.ts` | inputs, pictures of the match, prediction and correction on a guest |
| `art.ts`, `scenery.ts`, `stage.ts`, `fx.ts`, `view.ts` | robots and parts, arenas in tiles, moving scenery, effects, camera and instruments |
| `sound.ts`, `controls.ts`, `match.ts`, `index.tsx` | sounds and generated music, input devices, the loop, the screens |

## Graphics and sound

All art is drawn in code — SVG for scenes and icons, canvas 2D for most arcade games, three.js for
the 3D ones (Snake Arena 3D, Zone Cutter 3D, Bazaar Dash, the 3D chess board). Textures such as
wood, grass and sky are painted onto canvases at start-up. Sounds are synthesised on the fly. The
only bundled binaries are fonts and the open-source chess engines. Two small kits help: `kits/pixels.ts` turns
pictures written as text into sprites, `kits/chip.ts` plays short sounds and tunes written as notes.

## Computer players

Chess uses Stockfish (WebAssembly); shogi and xiangqi use Fairy-Stockfish. Other games have their
own players in `bot()` — rule-based play for card games, Monte-Carlo or alpha–beta search for
board games — with three strengths chosen in Settings. Heavy searches run in a Web Worker so the
screen stays smooth.

## Saving

Settings, statistics, favourites, unfinished turn games, level progress and puzzle packs live in
`localStorage` under the `openplay:` prefix, through `core/store.ts`. Nothing is sent anywhere.

## Tests

`npm test` runs Vitest. Engines are tested directly: legal moves and scoring for card and board
games, unique solutions for puzzles, and for the arcade games a simulated player that has to clear
levels (Gem Ruins, Zone Cutter 3D, Snake Arena 3D, Mithai Match and Brick Blitz all have bots).
`tests/e2e/run-shots.sh` drives the built app in WebKitGTK and takes screenshots.
