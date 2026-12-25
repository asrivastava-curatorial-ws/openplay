# OpenPlay

A free, offline, open-source collection of **151 games** — card, board, casino, puzzle, word,
traditional Indian and arcade games — for **Linux, Windows, macOS, Android, iPhone and the web**.

- Play against the computer (three strengths), pass-and-play on one device, or connect players
  over **WiFi** from the app or from any phone's web browser.
- No ads, no accounts, no tracking, no internet needed. Everything stays on your device.
- All art and sound is made in code; the look is a GitHub-style dark theme with JetBrains Mono.
- Licensed under the GNU GPL v3 or later.

## The games

- **Solitaire:** Klondike, Spider, FreeCell, Pyramid, TriPeaks, Golf and more
- **Cards:** Hearts, Spades, Bridge, Euchre, Rummy, Gin Rummy, Canasta, Cribbage, Crazy Eights …
- **Casino:** Blackjack, Texas Hold'em, Omaha, Seven-Card Stud, Teen Patti, Baccarat, Video Poker, Pai Gow
- **Board and strategy:** Chess (with a 3D board), Go, Shogi, Xiangqi, Checkers, Reversi,
  Backgammon, Mahjong, Dominoes, Hex, Business Bharat, Senapati, a 3D village to build and defend, and
  Kismat, a hero who plays himself and writes a diary while you play Fate …
- **Traditional Indian games:** Pachisi, Ashta Chamma, Bagh-Chal, Pallanguzhi, Tambola,
  Snakes and Ladders, Carrom …
- **Puzzles:** Sudoku, Killer Sudoku, Kakuro, Nonogram, Mines, 2048, Magic Cube, Jigsaw, Godown,
  Traffic Jam, Pipe Link, Dot Link, Gulal, Jodi, Kalpurza (build silly machines), Bhed Chaal (lead a
  herd of sheep home) …
- **Words:** Crossword, Hindi Crossword (शब्द पहेली), Word Guess, Word Tiles, Word Grid, Word Search,
  Cryptogram, Hangman
- **Arcade:** Tilism (leap, climb and fence your way out of an enchanted fort), Surang (dig, run and grab
  the gold, with a level maker), Jugaad Jets (scrap robots on steam jets: a flying arena battle for up to
  eight, also over WiFi), Topchi (artillery duels for two to eight, also over WiFi), Ulka (break rocks in
  space), Operation Bichhu (a 3D light-gun rail shooter), Highway Brawl, Mutant City, Swarm Strike,
  Zone Cutter 3D, Snake Arena 3D, Gem Ruins, Brick Blitz, Bazaar Dash, Pinball: Nebula Patrol,
  Sun Temple, Gulel, Qila Defence, Bhoot Chase, Turbo Tracks, Mithai Match, Blockfall, Bubble Burst,
  Air Hockey
- **Sports:** Cover Drive (cricket), Five-a-Side, Hoop Rush, Beach Volley, Shuttle Smash, Ace Tennis,
  Rapid Run (kayaking), Updraft (paragliding), Waymark (orienteering)

Games inspired by well-known titles are written from scratch under new names; only the way they
play is similar. The full list is in [docs/GAMES.md](docs/GAMES.md).

## Download

Get the latest version from the
[Releases page](https://github.com/asrivastava-curatorial-ws/openplay/releases):

| System | File |
|---|---|
| Android 7 and newer | `OpenPlay_1.2.0_android.apk` (or the smaller `…_android_arm64.apk` for phones from about 2017 on) |
| iPhone and iPad | the web app, see below; or `OpenPlay_1.2.0_ios_unsigned.ipa` with AltStore, SideStore or Sideloadly |
| Windows 10 and 11 | `OpenPlay_1.2.0_x64-setup.exe`, or `…_x64_portable.zip` without installing |
| Mac, Apple and Intel | `OpenPlay_1.2.0_universal.dmg` — the first time, allow it in *System Settings → Privacy & Security* |
| Debian, Ubuntu, Mint | `OpenPlay_1.2.0_amd64.deb` — `sudo apt install ./OpenPlay_1.2.0_amd64.deb` |
| Fedora, openSUSE | `OpenPlay-1.2.0-1.x86_64.rpm` |
| Any Linux | `OpenPlay_1.2.0_amd64.AppImage` — `chmod +x` it and run |
| Raspberry Pi and other 64-bit ARM Linux | the same three with `arm64` or `aarch64` in the name |

For example, on Debian or Ubuntu:

```
wget https://github.com/asrivastava-curatorial-ws/openplay/releases/download/v1.2.0/OpenPlay_1.2.0_amd64.deb
sudo apt install ./OpenPlay_1.2.0_amd64.deb
```

The Debian package is called `open-play` (`sudo apt remove open-play` uninstalls it).

**On an iPhone**, open the web app at <https://asrivastava-curatorial-ws.github.io/openplay/> in Safari
and choose **Share → Add to Home Screen**. It then opens full screen like any app, and once
**Settings → On this device** says that all games are saved it needs no internet. It cannot host WiFi
games, but an iPhone can join one by scanning the code on the host's screen. (The page is there once
GitHub Pages is switched on, see [docs/BUILDING.md](docs/BUILDING.md).)

## Playing over WiFi

Pick a game with the **WiFi** tag and press **Host WiFi game**. Other players scan the QR code
or open the address shown, type the room code and play — on the OpenPlay app or any browser on
the same network. See [docs/WIFI.md](docs/WIFI.md).

## Your own puzzles

**Settings → Puzzle packs** imports crossword words and clues (English or Hindi), Word Search
themes, Cryptogram quotations, Sudoku grids and Nonogram pictures from `.json` or `.txt` files.
The format and sample packs are in [packs/](packs/README.md).

## Your own games

Anyone can write a game for OpenPlay in plain JavaScript and add it as a **game pack**: a .zip (or a
folder) with an `openplay.json` manifest, the scripts and any pictures or sounds. Install it from
**Settings → Game packs**; it appears in the launcher with its own icon, rules and options, keeps
scores like every other game and works offline. Packs run in a sandbox with no internet and no access
to your files or the rest of the app. The guide and the full API are in
[docs/GAME-PACKS.md](docs/GAME-PACKS.md); two example packs are in [packs/games/](packs/games), and
`npm run pack -- <folder>` zips a pack for sharing.

## Building from source

```
git clone https://github.com/asrivastava-curatorial-ws/openplay.git
cd openplay
npm ci
npx tauri dev        # run the desktop app
npm test             # run the tests
npx tauri build      # make the installers for this system
```

What changed in each version is in [CHANGELOG.md](CHANGELOG.md). Details, phone builds and signing are in [docs/BUILDING.md](docs/BUILDING.md); how the code
is organised is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); the open-source parts OpenPlay
uses are listed in [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md).

## Licence

Copyright © 2026 Abhisht Srivastava &lt;abhishtsrivastava@gmail.com&gt;.
OpenPlay is free software under the [GNU General Public License v3.0 or later](LICENSE).
