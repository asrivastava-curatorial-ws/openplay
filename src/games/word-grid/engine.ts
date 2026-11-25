/** Word Grid — find words in a square of letter dice by joining letters that touch (across, up and down,
 *  or diagonally), each die once per word. The dice are this game's own: faces shared out to follow how
 *  often letters turn up in English, with vowels on every die. */

export type Grid = string[]; // 'qu' counts as one face

/** English letter frequencies, per thousand */
const FREQ: Record<string, number> = { e: 120, t: 90, a: 81, o: 77, i: 73, n: 70, s: 63, r: 60, h: 59, d: 43, l: 40, u: 29, c: 27, m: 26, f: 22, y: 21, w: 21, g: 20, p: 18, b: 15, v: 10, k: 8, x: 2, qu: 2, j: 2, z: 1 };
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

/** the dice for a grid of n×n: 6 faces each, shared out once and for all from a fixed seed */
export function dice(n: number): string[][] {
  let s = 0x2545f491 + n;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const total = n * n * 6, letters = Object.keys(FREQ), sum = letters.reduce((a, l) => a + FREQ[l], 0);
  // how many faces each letter gets
  const count: Record<string, number> = {};
  let used = 0;
  for (const l of letters) { count[l] = Math.max(1, Math.round((FREQ[l] / sum) * total)); used += count[l]; }
  while (used > total) { const l = letters.filter((x) => count[x] > 1).sort((a, b) => count[b] - count[a])[0]; count[l]--; used--; }
  while (used < total) { count.e++; used++; }
  const vowels: string[] = [], rest: string[] = [];
  for (const l of letters) for (let k = 0; k < count[l]; k++) (VOWELS.has(l) ? vowels : rest).push(l);
  const shuffle = (a: string[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  shuffle(vowels); shuffle(rest);
  // every die gets at least one vowel and at most three; no die repeats a letter more than twice
  const out: string[][] = [...Array(n * n)].map(() => []);
  vowels.forEach((v, k) => { const d = out.filter((x) => x.filter((f) => VOWELS.has(f)).length < 3).sort((a, b) => a.length - b.length)[k % 3 === 0 ? 0 : 0]; (d ?? out[k % out.length]).push(v); });
  for (const l of rest) { const d = out.filter((x) => x.length < 6 && x.filter((f) => f === l).length < 2).sort((a, b) => a.length - b.length)[0] ?? out.find((x) => x.length < 6)!; d.push(l); }
  return out;
}
/** roll the dice into the grid */
export function roll(n: number, seed: number): Grid {
  let s = (seed * 2654435761) >>> 0 || 1;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const d = dice(n).map((x) => x[Math.floor(r() * 6)]);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
export const neighbours = (n: number, i: number) => { const out: number[] = [], x = i % n, y = Math.floor(i / n); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < n && ny < n) out.push(ny * n + nx); } return out; };
export const wordOf = (g: Grid, path: number[]) => path.map((i) => g[i]).join('');
export const adjacent = (n: number, a: number, b: number) => a !== b && Math.abs((a % n) - (b % n)) <= 1 && Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1;
/** a way to spell the word in the grid, or null */
export function trace(g: Grid, n: number, word: string): number[] | null {
  const w = word.toLowerCase();
  const go = (i: number, at: number, path: number[]): number[] | null => {
    const face = g[i];
    if (!w.startsWith(face, at)) return null;
    const p = [...path, i], next = at + face.length;
    if (next === w.length) return p;
    for (const j of neighbours(n, i)) if (!p.includes(j)) { const r = go(j, next, p); if (r) return r; }
    return null;
  };
  for (let i = 0; i < g.length; i++) { const r = go(i, 0, []); if (r) return r; }
  return null;
}
export const score = (w: string) => { const l = w.length; return l <= 4 ? 1 : l === 5 ? 2 : l === 6 ? 3 : l === 7 ? 5 : 11; };
/** every word in the list that the grid can make */
export function solveGrid(g: Grid, n: number, words: Iterable<string>, min: number) {
  // only words whose letters the grid has, in a little trie
  const have = new Map<string, number>();
  for (const f of g) for (const ch of f) have.set(ch, (have.get(ch) ?? 0) + 1);
  interface Node { k: Map<string, Node>; w?: string }
  const root: Node = { k: new Map() };
  for (const w of words) {
    if (w.length < min || w.length > n * n * 2 || !/^[a-z]+$/.test(w)) continue;
    let ok = true; const c = new Map<string, number>();
    for (const ch of w) { const v = (c.get(ch) ?? 0) + 1; c.set(ch, v); if (v > (have.get(ch) ?? 0)) { ok = false; break; } }
    if (!ok || (w.includes('q') && !w.includes('qu'))) continue;
    let node = root;
    for (const ch of w) { let nx = node.k.get(ch); if (!nx) { nx = { k: new Map() }; node.k.set(ch, nx); } node = nx; }
    node.w = w;
  }
  const found = new Set<string>(), used = new Uint8Array(g.length);
  const walk = (i: number, node: Node) => {
    let nd: Node | undefined = node;
    for (const ch of g[i]) { nd = nd?.k.get(ch); if (!nd) return; }
    if (nd!.w) found.add(nd!.w);
    used[i] = 1;
    for (const j of neighbours(n, i)) if (!used[j]) walk(j, nd!);
    used[i] = 0;
  };
  for (let i = 0; i < g.length; i++) walk(i, root);
  return [...found].sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
}
