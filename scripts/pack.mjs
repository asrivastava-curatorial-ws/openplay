#!/usr/bin/env node
/* Zip an OpenPlay game pack folder, ready to install from Settings → Game packs.
 *   npm run pack -- packs/games/star-catcher            → star-catcher-1.0.0.openplay.zip
 *   npm run pack -- path/to/my-game  my-game.zip         → a name of your choice
 * It checks the basics first; the app checks everything again when the pack is installed. */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const [dir, outArg] = process.argv.slice(2);
const fail = (m) => { console.error('✗ ' + m); process.exit(1); };
if (!dir) fail('Usage: npm run pack -- <pack folder> [out.zip]');
const files = {};
const walk = (d) => {
  for (const n of readdirSync(d)) {
    if (n.startsWith('.') || n === 'node_modules' || n.endsWith('.zip')) continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else files[relative(dir, p).split('\\').join('/')] = new Uint8Array(readFileSync(p));
  }
};
try { walk(dir); } catch (e) { fail(`Cannot read ${dir}: ${e.message}`); }
if (!files['openplay.json']) fail(`${dir} has no openplay.json`);
let m;
try { m = JSON.parse(new TextDecoder().decode(files['openplay.json'])); } catch (e) { fail(`openplay.json is not valid JSON: ${e.message}`); }
if (m.openplay !== 1) fail('openplay.json must say "openplay": 1');
if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(m.id || '')) fail('"id" must be 2–40 lower-case letters, digits or dashes');
if (!m.name) fail('"name" is missing');
for (const f of [m.entry, ...(m.scripts || []), m.icon].filter(Boolean)) if (!files[f]) fail(`"${f}" is named in openplay.json but is not in the folder`);
const size = Object.values(files).reduce((n, b) => n + b.length, 0);
if (size > 30 * 1024 * 1024) fail('A pack can hold 30 MB at most');
const out = outArg || `${m.id}-${m.version || '1.0.0'}.openplay.zip`;
writeFileSync(out, zipSync(files, { level: 9 }));
console.log(`✓ ${out} — ${m.name} ${m.version || ''}, ${Object.keys(files).length} files, ${Math.round(size / 1024)} KB`);
