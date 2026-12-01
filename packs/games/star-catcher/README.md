# Star Catcher — an example OpenPlay game pack

Everything a pack needs is in this folder:

* `openplay.json` — the manifest: name, id, category, players, the entry script, icon, rules and options.
* `game.js` — the game. It uses the `OpenPlay` object the app provides (see `docs/GAME-PACKS.md`).
* `icon.svg` — the picture on the game's tile.
* `rules.md` — shown under **How to play**.

To try your own changes: zip the folder (`npm run pack -- packs/games/star-catcher`, or any zip tool) and
install the zip from **Settings → Game packs**, or choose **Install from a folder…** and pick this folder.
Installing a pack with the same `id` again replaces the old copy.
