#!/usr/bin/env node
// One version number, four files.
//   node scripts/version.mjs 1.2.0          set it everywhere
//   node scripts/version.mjs --check        do they agree? (CI)
//   node scripts/version.mjs --check v1.2.0 … and match this release tag? (other branch names are ignored)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (f) => path.join(root, f), read = (f) => fs.readFileSync(at(f), 'utf8');
const places = {
  'package.json': [/^(  "version": ")([^"]+)(")/m],
  'package-lock.json': [/^(  "version": ")([^"]+)(")/m, /("packages": \{\s+"": \{\s+"name": "openplay",\s+"version": ")([^"]+)(")/],
  'src-tauri/tauri.conf.json': [/^(  "version": ")([^"]+)(")/m],
  'src-tauri/Cargo.toml': [/^(version = ")([^"]+)(")/m],
  'src-tauri/Cargo.lock': [/(name = "openplay"\nversion = ")([^"]+)(")/],
};
const now = () => Object.entries(places).flatMap(([f, list]) => { const s = read(f).replace(/\r\n/g, '\n'); return list.map((re) => [f, s.match(re)?.[2] ?? '(not found)']); });
const [cmd, tag] = process.argv.slice(2);

if (cmd === '--check') {
  const all = now(), want = tag && /^v\d/.test(tag) ? tag.slice(1) : all[0][1], bad = all.filter(([, v]) => v !== want);
  for (const [f, v] of all) console.log(`${v === want ? 'ok ' : 'BAD'} ${f}: ${v}`);
  if (bad.length) { console.error(`\nExpected ${want} everywhere. Set it with: node scripts/version.mjs ${want}`); process.exit(1); }
} else if (/^\d+\.\d+\.\d+$/.test(cmd || '')) {
  for (const [f, list] of Object.entries(places)) { let s = read(f); for (const re of list) s = s.replace(re, `$1${cmd}$3`); fs.writeFileSync(at(f), s); }
  console.log(`Version ${cmd}. Next: add it to CHANGELOG.md, commit, then: git tag v${cmd} && git push origin main v${cmd}`);
} else { console.error('Usage: node scripts/version.mjs 1.2.0 | --check [tag]'); process.exit(1); }
