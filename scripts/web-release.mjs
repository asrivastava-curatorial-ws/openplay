#!/usr/bin/env node
// Turns dist/ (made with VITE_WEB=1) into the installable, offline web app: adds the service worker,
// the web manifest and icons, and the list of files to keep on the device.
//   VITE_WEB=1 npm run build && node scripts/web-release.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), web = path.join(root, 'web');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ is missing: run "VITE_WEB=1 npm run build" first'); process.exit(1); }
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

fs.cpSync(path.join(web, 'icons'), path.join(dist, 'icons'), { recursive: true });
fs.copyFileSync(path.join(web, 'manifest.webmanifest'), path.join(dist, 'manifest.webmanifest'));
for (const f of ['sw.js', 'offline.json']) fs.rmSync(path.join(dist, f), { force: true });

// what a phone needs to treat the page as an app; the native apps do not get these
const page = path.join(dist, 'index.html'), html = fs.readFileSync(page, 'utf8'), tags = [
  '<link rel="manifest" href="./manifest.webmanifest" />', '<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />', '<meta name="mobile-web-app-capable" content="yes" />', '<meta name="apple-mobile-web-app-capable" content="yes" />', '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />', '<meta name="apple-mobile-web-app-title" content="OpenPlay" />',
];
if (!html.includes('manifest.webmanifest')) fs.writeFileSync(page, html.replace('</head>', `${tags.map((t) => `    ${t}\n`).join('')}  </head>`));

const files = [], hash = createHash('sha256');
const walk = (dir) => { for (const e of fs.readdirSync(path.join(dist, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = dir ? `${dir}/${e.name}` : e.name; if (e.isDirectory()) walk(p); else if (!/\.(map|woff)$|^\.nojekyll$/.test(e.name)) { files.push(p); hash.update(p).update(fs.readFileSync(path.join(dist, p))); } } };
walk('');
// every current browser reads woff2, so the older woff copies need not be kept on the device
const id = `${version}-${hash.digest('hex').slice(0, 10)}`;
fs.writeFileSync(path.join(dist, 'offline.json'), JSON.stringify({ version: id, files }));
fs.writeFileSync(path.join(dist, 'sw.js'), fs.readFileSync(path.join(web, 'sw.js'), 'utf8').replace('__VERSION__', id));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
const size = files.reduce((n, f) => n + fs.statSync(path.join(dist, f)).size, 0);
console.log(`web app ${id}: ${files.length} files, ${(size / 1048576).toFixed(1)} MB for offline use`);
