# Writing your own games for OpenPlay: game packs

A **game pack** is a game you write yourself — in plain JavaScript, in any code editor — and add to
OpenPlay on any computer or phone. It shows up in the launcher next to the built-in games, has its own
icon, rules and options, keeps scores and statistics like every other game, and works offline.

* A pack is a **.zip** (or a folder) holding an `openplay.json` manifest, your scripts and any pictures,
  sounds or data the game needs.
* Install it from **Settings → Game packs**: *Install a pack (.zip)…* or *Install from a folder…*.
  Installing a pack with the same `id` again replaces the old copy, so the edit → install → play loop is quick.
* Two complete examples live in [`packs/games/`](../packs/games): **Star Catcher** (a canvas arcade
  game) and **Lights Out** (a puzzle made of HTML elements). *Settings → Game packs → Add the example
  games* installs them in one tap.

---

## 1. Your first pack in five minutes

Make a folder `hello-pack/` with two files.

`openplay.json`:

```json
{
  "openplay": 1,
  "id": "hello-pack",
  "name": "Hello Pack",
  "version": "1.0.0",
  "author": "Your name",
  "category": "arcade",
  "players": [1, 1],
  "blurb": "Click the dot before it moves.",
  "entry": "game.js"
}
```

`game.js`:

```js
OpenPlay.ready((op) => {
  const view = op.canvas();               // a canvas that fills the game area
  let x = 0.5, y = 0.5, score = 0, left = 20;

  view.canvas.addEventListener('pointerdown', (e) => {
    const r = view.canvas.getBoundingClientRect();
    if (Math.hypot(e.clientX - r.left - x * view.width, e.clientY - r.top - y * view.height) < 30) {
      score++; op.sound('coin'); x = op.random(); y = op.random();
    }
  });

  const stop = op.loop((dt) => {
    left -= dt;
    const c = view.ctx;
    c.fillStyle = '#0d1117'; c.fillRect(0, 0, view.width, view.height);
    c.fillStyle = '#3fb950'; c.beginPath(); c.arc(x * view.width, y * view.height, 26, 0, 7); c.fill();
    c.fillStyle = '#e6edf3'; c.font = '20px monospace'; c.fillText(`${score} · ${Math.ceil(left)}s`, 14, 30);
    if (left <= 0) { stop(); op.end({ score, text: `You caught it ${score} times.` }); }
  });
});
```

Then either zip the folder — `npm run pack -- hello-pack` in the OpenPlay source, or any zip tool —
and choose **Install a pack (.zip)…**, or choose **Install from a folder…** and pick `hello-pack/`.
The game is now in the launcher under *Arcade* and under the *Game packs* chip.

---

## 2. The manifest: `openplay.json`

| Field | Required | What it is |
|---|---|---|
| `openplay` | yes | The pack API version. Always `1` for now. |
| `id` | yes | 2–40 lower-case letters, digits or dashes, e.g. `"star-catcher"`. Installing another pack with the same id replaces it. |
| `name` | yes | The game's name, up to 40 characters. |
| `entry` | yes | The script that starts the game, e.g. `"game.js"`. |
| `version` | | Your version string, e.g. `"1.2.0"`. Shown in Settings and in *How to play*. |
| `author`, `license`, `homepage` | | Credits. `homepage` must start with `http://` or `https://`. |
| `category` | | Where the game goes in the launcher: `cards`, `solitaire`, `casino`, `board`, `traditional`, `strategy`, `dice`, `puzzle`, `word` or `arcade` (the default). |
| `players` | | `[fewest, most]`, from 1 to 8. Default `[1, 1]`. With more than one, the setup screen asks how many. |
| `computer` | | `true` when your game can play some seats itself: the setup screen then offers *Computer* as well as *Human* for each seat. |
| `blurb` | | One line for the launcher tile (120 characters). Taken from `description` when missing. |
| `description` | | A longer description. |
| `icon` | | An `.svg`, `.png`, `.jpg` or `.webp` in the pack, at most 200 KB. Square works best; it is shown with rounded corners. |
| `rules` | | *How to play* in Markdown — the text itself, or the name of a `.md` file in the pack. |
| `options` | | Settings the player picks before a game (below). |
| `scripts` | | More classic scripts to run **before** the entry, in order — libraries, level data, your own modules. |
| `module` | | `true` to run the entry as an ES module (top-level `await` works; there are no relative imports, see §6). |

### Options

Each option appears on the game's setup screen and arrives in `OpenPlay.options`:

```json
"options": [
  { "key": "pace",  "label": "Pace",  "type": "select", "default": "normal",
    "choices": [ { "value": "calm", "label": "Calm" }, { "value": "normal", "label": "Normal" } ] },
  { "key": "lives", "label": "Lives", "type": "number", "default": 3, "min": 1, "max": 9 },
  { "key": "hints", "label": "Hints", "type": "toggle", "default": true }
]
```

The app remembers what the player chose last time. Up to 12 options; a select may have 20 choices.

### Limits

30 MB and 400 files per pack. File names may use letters, digits, `-`, `_`, `.` and folders (`img/ship.png`).

---

## 3. The `OpenPlay` object

Your scripts run in a page of their own that fills the game area. Before they run, the app sets up one
global object, `OpenPlay`:

### Starting and ending

| | |
|---|---|
| `OpenPlay.ready(fn)` | Calls `fn(OpenPlay)` once the pack is loaded. Put your game in here. |
| `OpenPlay.end(result)` | The game is over. `result` may have `won` (true/false), `draw`, `score`, `lowIsBetter` (true when fewer is better, e.g. moves), `time` (milliseconds) and `text`. The app shows the result card, plays a sound and updates the player's statistics. Call it once per game; **Play again** starts a fresh copy of your page. |

### What the app tells you

| | |
|---|---|
| `OpenPlay.options` | The options from the setup screen, e.g. `{ pace: 'calm', lives: 3 }`. |
| `OpenPlay.players`, `OpenPlay.humans` | How many players, and for each seat whether it is a person (`true`) or the computer. |
| `OpenPlay.level` | The difficulty chosen in Settings: 1 easy, 2 medium, 3 hard. |
| `OpenPlay.seed`, `OpenPlay.random()` | A new seed for every game, and random numbers from it (0 ≤ n < 1). Use `OpenPlay.random()` instead of `Math.random()` and the same seed replays the same game. |
| `OpenPlay.theme` | The app's colours, e.g. `{ bg: '#0d1117', fg: '#e6edf3', ac: '#58a6ff', ok, bad, warn, bd, mu, bg2, bg3 }`. They are also CSS variables (`var(--bg)`, `var(--fg)`, `var(--ac)` …) so your HTML follows the light, dark and high-contrast themes on its own. |
| `OpenPlay.settings` | `{ theme, sound, volume }`. |
| `OpenPlay.manifest` | Your manifest, as the app read it. |

### Drawing and timing

| | |
|---|---|
| `OpenPlay.root` | The element that fills the game area. Build HTML in it, or use: |
| `OpenPlay.canvas(opts?)` | Adds a canvas that fills the area and stays sharp on high-density screens. Returns `{ canvas, ctx, width, height, dpr, onResize(fn) }`: draw in CSS pixels; `width` and `height` change when the window does. `opts.context` may be `'webgl'` or `'webgl2'` for 3D. |
| `OpenPlay.loop(fn)` | Calls `fn(dt, t)` every frame, `dt` in seconds (at most 0.05). It pauses on its own while the app is hidden. Returns a function that stops it. |
| `OpenPlay.keys` | A `Set` of the keys held down right now (`KeyboardEvent.key` values: `'ArrowLeft'`, `'a'`, `' '` …). The arrow keys and space do not scroll the page. |
| `OpenPlay.on(name, fn)` | `'pause'` and `'resume'` (the app was hidden or shown), `'resize'`, `'theme'` (the player changed the theme; `fn` gets the new colours). Returns a function that removes the listener. |

Ordinary DOM events work too: `keydown`, `pointerdown`, `touchstart` and so on. Your page has the
keyboard focus once it starts; a click or tap gives it back after the player has used the app's buttons.

### Sound

`OpenPlay.sound(name, volume?)` plays one of the app's own sound effects (they follow the player's
sound settings): `click move card deal flip win lose error dice capture pop chime tick bounce boom coin
whoosh thud turn place siren shoot zap jump hurt power whistle kick cheer gun reload glass`.
For your own sounds use an audio file from the pack: `new Audio(OpenPlay.asset('sfx/ding.ogg')).play()`
— or the Web Audio API.

### Files in your pack

| | |
|---|---|
| `OpenPlay.asset(path)` | A `blob:` URL for a file — for `<img src>`, `new Image()`, `new Audio()`, CSS `url()`, `@font-face`, `fetch()`. |
| `OpenPlay.text(path)`, `OpenPlay.json(path)`, `OpenPlay.bytes(path)` | A file as text, parsed JSON or a `Uint8Array`. |
| `OpenPlay.files()` | The list of every file in the pack. |

### Saving

| | |
|---|---|
| `OpenPlay.save(key, value)` | Keeps any JSON value on this device for your pack only (512 KB in all). `save(key, null)` deletes it. |
| `OpenPlay.load(key)` | A promise of the saved value, or `null`. |

High scores, settings, unlocked levels and saved games all fit. Removing the pack removes its data.

---

## 4. What a pack can and cannot do — the sandbox

Packs run in a sandboxed frame (`<iframe sandbox="allow-scripts">`) with a strict content security policy:

* **No network.** `fetch`, `XMLHttpRequest`, `WebSocket`, `<img src="https://…">`, web fonts and the
  like are all blocked. Everything the game needs must be inside the pack.
* **No access to the app** — not its pages, storage, settings, other games or the desktop app's system bridge.
  The frame has an origin of its own, so cookies, `localStorage` and `IndexedDB` from OpenPlay are out of reach.
* **No pop-ups, forms, downloads or navigation** of the app.
* **Allowed:** JavaScript (including `eval` and WebAssembly), canvas, WebGL, Web Audio, Web Workers made
  from `blob:` URLs, and the `OpenPlay` messages above.

Errors in your scripts are shown under the game, which helps while you are writing it. A pack that loops
forever can still freeze its own page — press the app's ← to leave it.

Only install packs from people you trust, as you would with any program.

---

## 5. Multiplayer and the computer

For games where people take turns on one device, set `"players": [2, 4]`. The setup screen asks how
many play — and, with `"computer": true`, whether each seat is a person or the computer. Read
`OpenPlay.players` and `OpenPlay.humans` and run the computer's moves yourself (`OpenPlay.level` says how well). WiFi multiplayer is for the built-in games only.

---

## 6. Bigger games, libraries and modules

* Split your game into several **classic scripts** and list them in `"scripts"`; they share one global
  scope and run in order before the entry.
* Or write ES modules and **bundle** them into one file with any bundler (esbuild, Rollup, Vite,
  webpack), e.g. `npx esbuild src/main.js --bundle --format=iife --outfile=game.js`.
* Libraries such as three.js, Phaser, PixiJS, Kaboom or matter.js work when their file is inside the pack
  (bundled, or listed in `"scripts"`).
* With `"module": true` the entry runs as a module, but relative `import`s between your own files are
  not resolved — bundle instead.

---

## 7. Checklist before you share a pack

* `openplay.json` has `"openplay": 1`, a unique `id`, a `name` and an `entry`.
* Every file the manifest names is in the pack; nothing is loaded from the internet.
* The game works with the keyboard **and** with touch, in a wide window and on a tall phone screen.
* It calls `OpenPlay.end()` when a game is over.
* `npm run pack -- my-game` (in the OpenPlay source) checks the basics and writes `my-game-1.0.0.openplay.zip`.

Packs are yours: pick any licence you like and say so in `"license"`.
