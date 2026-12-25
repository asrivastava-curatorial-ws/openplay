#!/usr/bin/env node
// Writes the text of a GitHub release: what is new (from CHANGELOG.md) and which file is for which
// device. Only files that were really built are listed.
//   node scripts/release-notes.mjs folder-with-the-files
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = process.argv[2];
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const log = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), part = log.split(/^## /m).find((s) => s.startsWith(version));
const docs = `https://github.com/${process.env.GITHUB_REPOSITORY || 'asrivastava-curatorial-ws/openplay'}/blob/v${version}/docs`;
const files = dir && fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
const KINDS = [
  ['Android phone or tablet', /_android\.apk$/, 'Open it and allow installing from your browser or file manager when asked.'],
  ['Android, smaller file for phones from about 2017 on', /_android_arm64\.apk$/, ''],
  ['Windows 10 and 11', /_x64-setup\.exe$/, 'If SmartScreen appears: **More info → Run anyway**.'],
  ['Windows, without installing', /_portable\.zip$/, 'Unpack it anywhere and start `OpenPlay.exe`.'],
  ['Windows, for administrators', /\.msi$/, ''],
  ['Debian, Ubuntu, Mint', /_amd64\.deb$/, '`sudo apt install ./FILE`'],
  ['Fedora, openSUSE', /x86_64\.rpm$/, '`sudo dnf install ./FILE`'],
  ['Any other Linux', /_amd64\.AppImage$/, 'Make it executable and start it.'],
  ['Raspberry Pi and other 64-bit ARM Linux', /(_arm64\.deb|aarch64\.rpm|_aarch64\.AppImage)$/, ''],
  ['Mac (Apple and Intel)', /\.dmg$/, 'The first time: **System Settings → Privacy & Security → Open Anyway**.'],
  ['iPhone and iPad', /_ios\.ipa$/, ''],
  ['iPhone and iPad (unsigned)', /_ios_unsigned\.ipa$/, 'Install it with AltStore, SideStore or Sideloadly and your own free Apple account, or use the web app: open it in Safari, **Share → Add to Home Screen**.'],
  ['Web app for your own server', /_web\.zip$/, 'Unpack it into a folder of any https site.'],
];
const rows = KINDS.flatMap(([who, re, how]) => { const f = files.filter((x) => re.test(x)); return f.length ? [`| ${who} | ${f.map((x) => `\`${x}\``).join('<br>')} | ${how.replace('FILE', f[0])} |`] : []; });

console.log(`${(part ? part.slice(part.indexOf('\n') + 1).trim() : `OpenPlay ${version}.`)}

## Which file do I need?

| For | File | How |
|---|---|---|
${rows.join('\n')}

Free, offline and open source (GPL-3.0). No ads, no accounts, no tracking. \`SHA256SUMS.txt\` lists the checksums.
[All games](${docs}/GAMES.md) · [Playing together over WiFi](${docs}/WIFI.md) · [Signing and building](${docs}/BUILDING.md)`);
