#!/usr/bin/env node
// Copies the chess engines into public/engines and builds the word lists / clue data
// in public/data from npm packages. Runs before every build; safe to re-run.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const pub = (...p) => path.join(root, 'public', ...p);
fs.mkdirSync(pub('engines'), { recursive: true });
fs.mkdirSync(pub('data'), { recursive: true });

function copy(from, to) {
  if (!fs.existsSync(to) || fs.statSync(to).size !== fs.statSync(from).size) fs.copyFileSync(from, to);
}

// ---- engines ----
const sfDir = path.join(path.dirname(require.resolve('stockfish/package.json')), 'bin');
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copy(path.join(sfDir, f), pub('engines', f));
const fsfDir = path.dirname(require.resolve('fairy-stockfish-nnue.wasm/package.json'));
for (const f of ['stockfish.js', 'stockfish.wasm', 'stockfish.worker.js']) {
  if (fs.existsSync(path.join(fsfDir, f))) copy(path.join(fsfDir, f), pub('engines', 'fairy-' + f));
}
// fairy-stockfish.js looks for its wasm/worker next to itself by original name; patch file names
const fj = pub('engines', 'fairy-stockfish.js');
if (fs.existsSync(fj)) {
  let src = fs.readFileSync(fj, 'utf8');
  if (!src.includes('fairy-stockfish.wasm')) {
    src = src.replace(/stockfish\.wasm/g, 'fairy-stockfish.wasm').replace(/stockfish\.worker\.js/g, 'fairy-stockfish.worker.js');
    fs.writeFileSync(fj, src);
  }
}
copy(path.join(root, 'scripts', 'fairy-worker.js'), pub('engines', 'fairy-worker.js'));
for (const f of ['Copying.txt']) { const p = path.join(path.dirname(sfDir), f); if (fs.existsSync(p)) copy(p, pub('engines', 'STOCKFISH-COPYING.txt')); }

// ---- word lists ----
const wlDir = path.dirname(require.resolve('wordlist-english/package.json'));
const words = (key) => {
  const f = path.join(wlDir, `${key}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
};
const clean = (arr) => arr.filter((w) => /^[a-z]+$/.test(w));
const levels = (lo, hi) => [10, 20, 35, 40, 50, 55, 60, 70].filter((n) => n >= lo && n <= hi);
const collect = (lo, hi) => {
  const set = new Set();
  for (const variant of ['english', 'american', 'british']) for (const n of levels(lo, hi)) for (const w of clean(words(`${variant}-words-${n}`))) set.add(w);
  return [...set].sort();
};
const outCommon = pub('data', 'words-common.txt');
const outValid = pub('data', 'words-valid.txt');
if (!fs.existsSync(outCommon) || !fs.existsSync(outValid)) {
  const common = collect(10, 35);
  const valid = collect(10, 70);
  fs.writeFileSync(outCommon, common.join('\n'));
  fs.writeFileSync(outValid, valid.join('\n'));
  console.log(`words: ${common.length} common, ${valid.length} valid`);
}

// ---- crossword / hint clues from WordNet ----
const outClues = pub('data', 'clues-en.json');
if (!fs.existsSync(outClues)) {
  const wn = path.join(path.dirname(require.resolve('wordnet-db/package.json')), 'dict');
  const common = new Set(fs.readFileSync(outCommon, 'utf8').split('\n'));
  const clues = {};
  // prefer nouns, then verbs, adjectives, adverbs; first (most frequent) sense
  for (const pos of ['noun', 'verb', 'adj', 'adv']) {
    const data = fs.readFileSync(path.join(wn, `data.${pos}`), 'utf8').split('\n');
    const byOffset = new Map();
    for (const line of data) {
      if (!line || line.startsWith('  ')) continue;
      byOffset.set(line.slice(0, 8), line);
    }
    const index = fs.readFileSync(path.join(wn, `index.${pos}`), 'utf8').split('\n');
    for (const line of index) {
      if (!line || line.startsWith('  ')) continue;
      const parts = line.split(' ');
      const lemma = parts[0];
      if (!/^[a-z]{3,12}$/.test(lemma) || !common.has(lemma) || clues[lemma]) continue;
      const synsetCnt = +parts[2];
      const offsets = parts.slice(parts.length - synsetCnt);
      const syn = byOffset.get(offsets[0]);
      if (!syn) continue;
      const gloss = syn.split('| ')[1];
      if (!gloss) continue;
      let def = gloss.split(';')[0].replace(/\s+/g, ' ').trim();
      if (def.toLowerCase().includes(lemma) || def.length < 6) continue;
      if (def.length > 90) def = def.slice(0, 87).replace(/\s+\S*$/, '') + '…';
      clues[lemma] = def;
    }
  }
  fs.writeFileSync(outClues, JSON.stringify(clues));
  console.log(`clues: ${Object.keys(clues).length}`);
}
console.log('assets ready');
