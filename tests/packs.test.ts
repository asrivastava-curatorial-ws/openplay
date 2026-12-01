/** Puzzle packs: the sample packs import cleanly, guesses work, bad files are explained. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePack, type NonoItem, type SudokuItem } from '../src/core/packs';

const DIR = join(process.cwd(), 'packs'), read = (f: string) => readFileSync(join(DIR, f), 'utf8');
describe('puzzle packs', () => {
  it('every sample pack imports with nothing skipped', () => {
    const want: Record<string, [string, number]> = {
      'indian-rivers.txt': ['words', 26], 'science-museum.json': ['crossword', 36], 'hindi-fal-sabzi.txt': ['hindi-crossword', 24],
      'science-quotes.txt': ['quotes', 12], 'sudoku-starter.txt': ['sudoku', 6], 'nonogram-animals.txt': ['nonogram', 3],
    };
    const files = readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isFile() && !d.name.endsWith('.md')).map((d) => d.name);
    expect(files.sort()).toEqual(Object.keys(want).sort());
    for (const f of files) {
      const p = parsePack(read(f), f);
      expect([p.kind, p.items.length, p.skipped], f).toEqual([...want[f], 0]);
    }
  });
  it('sudoku items carry their solution and pictures their colours', () => {
    const s = parsePack(read('sudoku-starter.txt'), 'x.txt').items[0] as SudokuItem;
    expect(s.sol.every((d, i) => !s.given[i] || s.given[i] === d)).toBe(true);
    const n = parsePack(read('nonogram-animals.txt'), 'x.txt').items as NonoItem[];
    expect(n.map((x) => x.name)).toEqual(['Fish', 'Cat', 'Elephant']);
    expect(n[0].colors.o).toBe('#f0883e');
  });
  it('guesses the kind of a plain list and skips what does not fit', () => {
    const p = parsePack('APPLE\nMANGO\nGUAVA\nX\nLITCHI', 'fruit-basket.txt');
    expect(p.kind).toBe('words'); expect(p.name).toBe('Fruit basket'); expect(p.items).toEqual(['APPLE', 'MANGO', 'GUAVA', 'LITCHI']);
    expect(parsePack('ATOM — Smallest unit\nLENS: Bends light', 'c.txt').kind).toBe('crossword');
    expect(parsePack('आम — फलों का राजा\nकेला — पीला फल', 'h.txt').kind).toBe('hindi-crossword');
    expect(parsePack('[["ATOM","Smallest unit"]]', 'c.json').kind).toBe('crossword');
  });
  it('explains files it cannot use', () => {
    expect(() => parsePack('{ "items": [1, 2', 'bad.json')).toThrow(/could not be read/);
    expect(() => parsePack('', 'empty.txt')).toThrow(/empty/);
    expect(() => parsePack('# kind: sudoku\n123', 'bad.txt')).toThrow(/Nothing in this file/);
    // a sudoku with two solutions is refused
    expect(() => parsePack('# kind: sudoku\n' + '.'.repeat(81), 's.txt')).toThrow(/Nothing in this file/);
  });
});
