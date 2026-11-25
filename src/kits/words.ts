/** Word lists and the clue bank (built into public/data by scripts/prepare-assets.mjs), fetched once
 *  and shared by the word games. Tests install globalThis.__openplayData to read the files from disk. */

const G = globalThis as any;
async function text(name: string): Promise<string> {
  if (G.__openplayData) return G.__openplayData(name);
  const url = typeof document !== 'undefined' ? new URL('data/' + name, document.baseURI) : new URL('/data/' + name, (self as any).location.origin);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Missing data file ${name}`);
  return r.text();
}
const memo = new Map<string, Promise<any>>();
const once = <T>(k: string, f: () => Promise<T>): Promise<T> => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k)!; };

/** [word, tier 1 (very common) … 4 (rare), clue] */
export type Clue = [string, number, string];

export const validWords = () => once('valid', async () => new Set((await text('words-valid.txt')).split('\n').filter(Boolean)));
export const commonWords = () => once('common', async () => (await text('words-common.txt')).split('\n').filter(Boolean));
export const clueBank = () => once('clues', async () => JSON.parse(await text('clues-en.json')) as Clue[]);

/** single words (no phrases) from the clue bank, by length and up to a tier */
export function answers(bank: Clue[], len: number | [number, number], maxTier: number) {
  const [lo, hi] = typeof len === 'number' ? [len, len] : len;
  return bank.filter(([w, t, c]) => t <= maxTier && w.length >= lo && w.length <= hi && !/\(\d+(,\d+)+\)$/.test(c));
}
