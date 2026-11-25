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
// clues-en.json: [[word, tier, clue], ...]; tier 1 = very common … 4 = rare. Phrases ("ice cream")
// are written without spaces and their clue ends with the word lengths, e.g. "(3,5)".
const CLUE_VERSION = 3;
const outClues = pub('data', 'clues-en.json');
const stale = () => { try { const j = JSON.parse(fs.readFileSync(outClues, 'utf8')); return !Array.isArray(j) || j.length < 10000 || !j.some((e) => e[3] === CLUE_VERSION); } catch { return true; } };
if (!fs.existsSync(outClues) || stale()) {
  const wn = path.join(path.dirname(require.resolve('wordnet-db/package.json')), 'dict');
  const tierOf = new Map();
  [[1, 10, 20], [2, 35, 35], [3, 40, 50], [4, 55, 70]].forEach(([tier, lo, hi]) => { for (const w of collect(lo, hi)) if (!tierOf.has(w)) tierOf.set(w, tier); });
  // leave out anything WordNet itself marks as a slur or offensive
  const BAD = /slur|offensive|obscene|vulgar|derogatory|disparaging|insulting|taboo|contemptuous|abusive|sexual|genital|penis|vagina|feces|excrement/i;
  // and a short list of vulgar words WordNet does not flag
  const RUDE = /^(crap|piss|shit|fuck|cunt|twat|wank|bitch|bastard|whore|slut|fag|nigg|retard|chink|kike|gook|dyke|tits?$|boob|porn|horny|sexy|arse|asshole|bollock|bugger|dick$|dickhead|cock$|cocks$|prick$|pussy|screw(ed|ing)?$|damn|goddam|hell$|bloody$|bum$|turd|jizz|spunk|nipple|orgasm|erotic|nude|naked|rape|rapist|incest|pimp|hooker|stripper)/;
  const clues = new Map();
  for (const pos of ['noun', 'verb', 'adj', 'adv']) {
    const byOffset = new Map();
    for (const line of fs.readFileSync(path.join(wn, `data.${pos}`), 'utf8').split('\n')) {
      if (!line || line.startsWith('  ')) continue;
      byOffset.set(line.slice(0, 8), line);
    }
    for (const raw of fs.readFileSync(path.join(wn, `index.${pos}`), 'utf8').split('\n')) {
      if (!raw || raw.startsWith('  ')) continue;
      const parts = raw.trim().split(/\s+/), lemma = parts[0];
      const words = lemma.split('_'), phrase = words.length > 1, key = words.join('');
      if (phrase ? words.length > 3 || !words.every((w) => /^[a-z]+$/.test(w) && (tierOf.get(w) || 9) <= 2) || key.length < 5 || key.length > 13 : !/^[a-z]{3,13}$/.test(lemma) || !tierOf.has(lemma)) continue;
      if (clues.has(key) || RUDE.test(key)) continue;
      const synsets = +parts[2], offsets = parts.slice(parts.length - synsets);
      let clue = '';
      for (const off of offsets.slice(0, 3)) {
        const syn = byOffset.get(off), gloss = syn && syn.split('| ')[1];
        if (!gloss) continue;
        if (BAD.test(gloss)) { clue = '!'; break; }
        let d = gloss.split(';')[0].replace(/\s+/g, ' ').trim();
        if (words.some((w) => w.length > 2 && d.toLowerCase().includes(w.slice(0, Math.max(3, w.length - 2)))) || d.length < 6) continue;
        if (d.length > 90) d = d.slice(0, 87).replace(/\s+\S*$/, '') + '…';
        clue = d;
        break;
      }
      if (!clue || clue === '!') continue;
      const tier = phrase ? Math.max(...words.map((w) => tierOf.get(w))) + 1 : tierOf.get(lemma);
      clues.set(key, [key, Math.min(4, tier), phrase ? `${clue} (${words.map((w) => w.length).join(',')})` : clue]);
    }
  }
  const list = [...clues.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  list[0] = [...list[0], CLUE_VERSION]; // version marker on the first entry
  fs.writeFileSync(outClues, JSON.stringify(list));
  const byTier = [1, 2, 3, 4].map((k) => list.filter((e) => e[1] === k).length);
  console.log(`clues: ${list.length} (by tier ${byTier.join(' / ')}) v${CLUE_VERSION}`);
}
console.log('assets ready');
