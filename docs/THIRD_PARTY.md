# Third-party software and data

OpenPlay itself is © 2026 Abhisht Srivastava and licensed under the GNU General Public License,
version 3 or later (see `LICENSE`). It includes or uses the following free and open-source work.
All game art, sounds, levels, boards, tables, puzzles and texts are original to OpenPlay unless
listed here.

## Bundled with the app

| Component | Licence | Used for |
|---|---|---|
| [Stockfish](https://stockfishchess.org) 19 (lite, WebAssembly build from the `stockfish` npm package) | GPL-3.0 | chess computer player |
| [Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish) (`fairy-stockfish-nnue.wasm`) | GPL-3.0 | shogi and xiangqi computer player |
| [Preact](https://preactjs.com) | MIT | user interface |
| [three.js](https://threejs.org) | MIT | 3D games and the 3D chess board |
| [planck.js](https://piqnt.com/planck.js/) (a JavaScript port of Box2D) | MIT | rigid-body physics in Gulel |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | MIT | WiFi join QR codes |
| [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (via `@fontsource/jetbrains-mono`) | SIL OFL 1.1 | interface font |
| [Noto Sans Devanagari](https://fonts.google.com/noto) (via `@fontsource/noto-sans-devanagari`) | SIL OFL 1.1 | Hindi text |
| [Modak](https://github.com/EkType/Modak) (via `@fontsource/modak`) | SIL OFL 1.1 | titles and comic words in Jugaad Jets |
| [Baloo 2](https://github.com/EkType/Baloo2) (via `@fontsource/baloo-2`) | SIL OFL 1.1 | text in Jugaad Jets |
| Noto Serif CJK, Noto Sans Symbols 2 (subsets made by `scripts/make-fonts.py`) | SIL OFL 1.1 | mahjong, shogi and xiangqi pieces, symbols |
| [SCOWL](http://wordlist.aspell.net) English word lists (via `wordlist-english`) | permissive (Kevin Atkinson et al.) | word games' dictionaries |
| [WordNet 3.1](https://wordnet.princeton.edu) (via `wordnet-db`) | WordNet licence (permissive) | crossword clues |

## The desktop and Android app

| Component | Licence |
|---|---|
| [Tauri](https://tauri.app) 2 and its crates | MIT or Apache-2.0 |
| [tokio](https://tokio.rs), [axum](https://github.com/tokio-rs/axum), tokio-tungstenite, futures-util | MIT |
| serde, serde_json, if-addrs | MIT or Apache-2.0 |

The full list of Rust crates and their licences is in `src-tauri/Cargo.lock`; run
`cargo install cargo-about && cargo about generate about.hbs` inside `src-tauri` for a complete
report.

## Build tools (not shipped)

Vite, TypeScript, Vitest, happy-dom, `@preact/preset-vite` and `@tauri-apps/cli` — MIT or
Apache-2.0.

## Quotations

Cryptogram quotations and the sample quotation pack are short quotations from people who died
long ago, or traditional sayings, used for puzzles.

## Names

Games inspired by well-known titles have new names and are written from scratch; only the way
they play is similar. Product names mentioned in the documentation and as search tags belong to
their owners and are used only to describe the style of a game.
