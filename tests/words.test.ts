// Word games: data loads, generators build valid puzzles.
import { describe, expect, test } from 'vitest';
import { rng } from '../src/core/rng';
import { aksharas, generate } from '../src/kits/crossword';
import { answers, clueBank, validWords } from '../src/kits/words';
import { WORDS } from '../src/games/hindi-crossword/words';
import { QUOTES } from '../src/games/cryptogram/quotes';
import { THEMES } from '../src/games/word-search/themes';
import { mark } from '../src/games/word-guess/index';

/** every crossing agrees and every word reads correctly off the grid */
function checkGrid(g: ReturnType<typeof generate>) {
  for (const x of g.words) x.units.forEach((u, k) => expect(g.cells[(x.r + (x.across ? 0 : k)) * g.w + x.c + (x.across ? k : 0)]).toBe(u));
  // no stray words: every run of 2+ filled squares is one of the words
  const runs: string[] = [];
  for (const across of [true, false]) for (let a = 0; a < (across ? g.h : g.w); a++) {
    let cur: string[] = [];
    for (let b = 0; b <= (across ? g.w : g.h); b++) {
      const i = across ? a * g.w + b : b * g.w + a, u = b < (across ? g.w : g.h) ? g.cells[i] : null;
      if (u !== null) cur.push(u); else { if (cur.length > 1) runs.push(cur.join('')); cur = []; }
    }
  }
  expect(runs.sort()).toEqual(g.words.map((x) => x.units.join('')).sort());
}

describe('word data', () => {
  test('clue bank has over 10,000 clues and the word list is large', async () => {
    const bank = await clueBank(), valid = await validWords();
    expect(bank.length).toBeGreaterThan(10000);
    expect(valid.size).toBeGreaterThan(100000);
    expect(answers(bank, 5, 2).length).toBeGreaterThan(500);
  });
  test('Hindi words split into aksharas', () => {
    expect(aksharas('क्षत्रिय')).toEqual(['क्ष', 'त्रि', 'य']);
    expect(aksharas('विद्यालय')).toEqual(['वि', 'द्या', 'ल', 'य']);
    expect(aksharas('आँख')).toEqual(['आँ', 'ख']);
    expect(WORDS.length).toBeGreaterThanOrEqual(500);
    expect(WORDS.every(([w, c]) => !/\s/.test(w) && c.length > 1)).toBe(true);
  });
  test('quotes and themes', () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(200);
    for (const [name, ws] of Object.entries(THEMES)) { expect(ws.length, name).toBeGreaterThanOrEqual(20); expect(ws.every((w) => /^[A-Z]+$/.test(w))).toBe(true); }
  });
  test('word guess marks repeated letters properly', () => {
    expect(mark('speed', 'abide')).toEqual(['miss', 'miss', 'near', 'miss', 'near']);
    expect(mark('eerie', 'tease')).toEqual(['miss', 'hit', 'miss', 'miss', 'hit']);
  });
});

describe('crossword generator', () => {
  test('English grids', async () => {
    const bank = await clueBank(), es = answers(bank, [3, 10], 2).map(([w, , c]) => ({ units: w.split(''), clue: c }));
    for (let seed = 1; seed <= 12; seed++) { const g = generate(es, 13, 14, rng({ seed }).f); expect(g.words.length).toBeGreaterThanOrEqual(10); checkGrid(g); }
  });
  test('Hindi grids', () => {
    const es = WORDS.map(([w, c]) => ({ units: aksharas(w), clue: c })).filter((e) => e.units.length >= 2);
    for (let seed = 1; seed <= 12; seed++) { const g = generate(es, 10, 11, rng({ seed }).f); expect(g.words.length).toBeGreaterThanOrEqual(7); checkGrid(g); }
  });
});
