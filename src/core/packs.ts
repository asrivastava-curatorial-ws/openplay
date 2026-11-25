/** Puzzle packs: extra content the player imports from a .json or .txt file — crossword words with
 *  clues (English or Hindi), Word Search themes, Cryptogram quotes, Sudoku grids and Nonogram
 *  pictures. Packs are checked on import, kept on the device and work offline.
 *  The file formats are described in packs/README.md, with samples next to it. */
import { store } from './store';
import { solve } from '../kits/sudoku';

export type PackKind = 'crossword' | 'hindi-crossword' | 'words' | 'quotes' | 'sudoku' | 'nonogram';
export const KINDS: Record<PackKind, { label: string; game: string; unit: string }> = {
  crossword: { label: 'Crossword words and clues', game: 'Crossword', unit: 'word' },
  'hindi-crossword': { label: 'Hindi crossword words and clues', game: 'Hindi Crossword', unit: 'word' },
  words: { label: 'Word Search theme', game: 'Word Search', unit: 'word' },
  quotes: { label: 'Cryptogram quotations', game: 'Cryptogram', unit: 'quote' },
  sudoku: { label: 'Sudoku puzzles', game: 'Sudoku', unit: 'puzzle' },
  nonogram: { label: 'Nonogram pictures', game: 'Nonogram', unit: 'picture' },
};
export interface NonoItem { name: string; rows: string[]; colors: Record<string, string> }
export interface SudokuItem { given: number[]; sol: number[] }
export interface Pack { id: string; name: string; kind: PackKind; added: number; items: unknown[]; skipped: number }
export const packs = store<Pack[]>('packs', []);

export function itemsOf<T>(kind: PackKind): T[] { return packs.get().filter((p) => p.kind === kind).flatMap((p) => p.items as T[]); }
export const hasPacks = (kind: PackKind) => packs.get().some((p) => p.kind === kind);
export function addPack(p: Pack) { packs.set((all) => [...all.filter((x) => !(x.name === p.name && x.kind === p.kind)), p]); }
export function removePack(id: string) { packs.set((all) => all.filter((p) => p.id !== id)); }

const DEVA = /[ऀ-ॿ]/;
const PALETTE = ['#e5534b', '#f0883e', '#e3b341', '#3fb950', '#4493f8', '#a371f7', '#db61a2', '#8b949e', '#6e4b2a', '#ffffff'];
/** "WORD — clue", "WORD: clue", "WORD | clue" or a tab */
const splitPair = (line: string) => { const m = line.match(/^(.+?)\s*(?:\t|\s[—–-]{1,2}\s|:\s|\s\|\s)\s*(.+)$/); return m ? [m[1].trim(), m[2].trim()] as [string, string] : null; };

function check(kind: PackKind, raw: unknown[]): { items: unknown[]; skipped: number } {
  const items: unknown[] = [];
  let skipped = 0;
  for (const it of raw) {
    let ok: unknown = null;
    if (kind === 'crossword' && Array.isArray(it) && typeof it[0] === 'string' && typeof it[1] === 'string') {
      const w = it[0].toUpperCase().replace(/[^A-Z]/g, '');
      if (w.length >= 3 && w.length <= 15 && it[1].trim()) ok = [w, it[1].trim()];
    } else if (kind === 'hindi-crossword' && Array.isArray(it) && typeof it[0] === 'string' && typeof it[1] === 'string') {
      const w = it[0].replace(/\s+/g, '');
      if (DEVA.test(w) && w.length >= 2 && it[1].trim()) ok = [w, it[1].trim()];
    } else if (kind === 'words' && typeof it === 'string') {
      const w = it.toUpperCase().replace(/[^A-Z]/g, '');
      if (w.length >= 3 && w.length <= 12) ok = w;
    } else if (kind === 'quotes') {
      const [q, a] = Array.isArray(it) ? it : typeof it === 'string' ? (splitPair(it) ?? [it, 'Unknown']) : [];
      if (typeof q === 'string' && q.replace(/[^a-z]/gi, '').length >= 12 && q.length <= 220) ok = [q.trim(), String(a || 'Unknown').trim()];
    } else if (kind === 'sudoku' && typeof it === 'string') {
      const s = it.replace(/\s/g, '');
      if (/^[0-9.]{81}$/.test(s)) {
        const given = [...s].map((ch) => (ch === '.' ? 0 : +ch));
        const sols = solve(given, 2);
        if (sols.length === 1 && !sols.capped) ok = { given, sol: sols[0] } as SudokuItem;
      }
    } else if (kind === 'nonogram' && it && typeof it === 'object' && Array.isArray((it as NonoItem).rows)) {
      const p = it as NonoItem, rows = p.rows.map((r) => String(r).replace(/#/g, 'a'));
      const w = rows[0]?.length ?? 0;
      if (rows.length >= 3 && rows.length <= 25 && w >= 3 && w <= 25 && rows.every((r) => r.length === w) && rows.join('').replace(/\./g, '').length > 0) {
        const colors: Record<string, string> = { ...(p.colors || {}) };
        [...new Set(rows.join('').replace(/\./g, ''))].forEach((ch, k) => { if (!colors[ch]) colors[ch] = PALETTE[k % PALETTE.length]; });
        ok = { name: String(p.name || 'Picture'), rows, colors };
      }
    }
    if (ok) items.push(ok); else skipped++;
  }
  return { items, skipped };
}
/** guess what a plain text file holds when it does not say */
function guess(lines: string[]): PackKind {
  const most = (f: (l: string) => boolean) => lines.filter(f).length >= Math.max(1, Math.ceil(lines.length * 0.8));
  if (most((l) => /^[0-9.]{81}$/.test(l.replace(/\s/g, '')))) return 'sudoku';
  if (lines.some((l) => /^[.#]+$/.test(l)) && most((l) => /^[.#a-z]{3,25}$/i.test(l) || /^(name\s*:|[a-z]\s*=)/i.test(l))) return 'nonogram';
  const pairs = lines.map(splitPair);
  if (most((l) => !!splitPair(l))) {
    const ok = pairs.filter(Boolean) as [string, string][];
    if (ok.filter((p) => DEVA.test(p[0])).length >= ok.length * 0.8) return 'hindi-crossword';
    if (ok.filter((p) => /^[A-Za-z]+$/.test(p[0]) && p[0].length <= 15).length >= ok.length * 0.8) return 'crossword';
    return 'quotes';
  }
  if (most((l) => /^[A-Za-z]{3,12}$/.test(l))) return 'words';
  return 'quotes';
}
/** read a pack file; throws an Error with a message for the player if it cannot be used */
export function parsePack(text: string, fileName: string): Pack {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[._-]+/g, ' ').trim();
  let name = base[0] ? base[0].toUpperCase() + base.slice(1) : 'My pack', kind: PackKind | null = null, raw: unknown[] = [];
  const isKind = (k: unknown): k is PackKind => typeof k === 'string' && k in KINDS;
  const t = text.replace(/^﻿/, '').trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    let j: any;
    try { j = JSON.parse(t); } catch { throw new Error('This .json file could not be read — check for a missing comma or quote.'); }
    if (Array.isArray(j)) raw = j; else { raw = j.items ?? j.words ?? j.quotes ?? j.puzzles ?? j.pictures ?? []; if (typeof j.name === 'string' && j.name.trim()) name = j.name.trim(); if (isKind(j.kind)) kind = j.kind; }
    if (!Array.isArray(raw) || !raw.length) throw new Error('No items found. A pack needs an "items" list.');
    if (!kind) kind = raw.every((x) => typeof x === 'string') ? (raw.every((x) => /^[0-9.\s]{81,}$/.test(x as string)) ? 'sudoku' : 'words') : raw.every((x) => x && typeof x === 'object' && !Array.isArray(x)) ? 'nonogram' : raw.every((x) => Array.isArray(x) && DEVA.test(String(x[0]))) ? 'hindi-crossword' : raw.every((x) => Array.isArray(x) && /^[A-Za-z]+$/.test(String(x[0]))) ? 'crossword' : 'quotes';
  } else {
    const lines: string[] = [];
    for (const l0 of t.split(/\r?\n/)) {
      const l = l0.trim();
      const h = l.match(/^#\s*(name|kind|title)\s*:\s*(.+)$/i);
      if (h) { if (h[1].toLowerCase() === 'kind') { const k = h[2].trim().toLowerCase(); if (isKind(k)) kind = k; } else name = h[2].trim(); continue; }
      if (l.startsWith('#') && !/^#[.#]*$/.test(l)) continue;
      lines.push(l);
    }
    const body = lines.filter(Boolean);
    if (!body.length) throw new Error('The file is empty.');
    kind = kind ?? guess(body);
    if (kind === 'nonogram') {
      // pictures are blocks of rows separated by blank lines, each optionally starting with "name: …"
      let cur: NonoItem | null = null;
      for (const l of [...lines, '']) {
        if (!l) { if (cur && cur.rows.length) raw.push(cur); cur = null; continue; }
        cur = cur ?? { name: `Picture ${raw.length + 1}`, rows: [], colors: {} };
        const nm = l.match(/^name\s*:\s*(.+)$/i), col = l.match(/^([a-z])\s*=\s*(#[0-9a-f]{3,8})$/i);
        if (nm) cur.name = nm[1]; else if (col) cur.colors[col[1]] = col[2]; else cur.rows.push(l);
      }
    } else if (kind === 'crossword' || kind === 'hindi-crossword') raw = body.map((l) => splitPair(l) ?? [l, '']);
    else raw = body;
  }
  const { items, skipped } = check(kind, raw);
  if (!items.length) throw new Error(`Nothing in this file could be used as ${KINDS[kind].label.toLowerCase()}. See packs/README.md for the format.`);
  return { id: `${kind}:${Date.now().toString(36)}:${Math.floor(Math.random() * 1e6).toString(36)}`, name, kind, added: Date.now(), items, skipped };
}
