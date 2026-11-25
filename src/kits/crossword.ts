/** Free-form crossword generator shared by the English and Hindi crosswords. Words are lists of
 *  "units": letters for English, aksharas (syllables) for Hindi. */

export interface CwEntry { units: string[]; clue: string }
export interface CwWord { r: number; c: number; across: boolean; units: string[]; clue: string; num: number }
export interface CwGrid { w: number; h: number; cells: (string | null)[]; words: CwWord[]; nums: number[] }

/** split Devanagari text into aksharas: a consonant cluster (joined by virama) with its vowel sign and marks */
export function aksharas(s: string): string[] {
  const out: string[] = [];
  const isCons = (ch: string) => /[क-हक़-य़ॸ-ॿ]/.test(ch);
  const isMark = (ch: string) => /[ऀ-ःऺ-ौॎॏ॑-ॗॢॣ‌‍]/.test(ch);
  for (const ch of s) {
    const prev = out.length ? out[out.length - 1] : '';
    if (isMark(ch) || ch === '्') { if (out.length) out[out.length - 1] += ch; else out.push(ch); continue; }
    if (isCons(ch) && prev.endsWith('्')) { out[out.length - 1] += ch; continue; }
    out.push(ch);
  }
  return out;
}

export function generate(entries: CwEntry[], size: number, target: number, f: () => number, tries = 6): CwGrid {
  let best: { cells: (string | null)[]; words: Omit<CwWord, 'num'>[] } | null = null;
  for (let t = 0; t < tries; t++) {
    const pool = entries.slice().sort(() => f() - 0.5);
    const longest = Math.max(...pool.filter((e) => e.units.length <= size).map((e) => e.units.length));
    const first = pool.findIndex((e) => e.units.length >= Math.min(longest, 7, size - 2) && e.units.length <= size);
    if (first < 0) break;
    const cells: (string | null)[] = Array(size * size).fill(null), words: Omit<CwWord, 'num'>[] = [], used = new Set<string>();
    // which squares already belong to an across / a down word (a crossing must be with the other direction)
    const inA = new Uint8Array(size * size), inD = new Uint8Array(size * size);
    const at = (r: number, c: number) => (r < 0 || c < 0 || r >= size || c >= size ? null : cells[r * size + c]);
    const put = (e: CwEntry, r: number, c: number, across: boolean) => {
      e.units.forEach((u, k) => { const i = (r + (across ? 0 : k)) * size + c + (across ? k : 0); cells[i] = u; (across ? inA : inD)[i] = 1; });
      words.push({ r, c, across, units: e.units, clue: e.clue }); used.add(e.units.join(''));
    };
    const fits = (e: CwEntry, r: number, c: number, across: boolean) => {
      const n = e.units.length, dr = across ? 0 : 1, dc = across ? 1 : 0;
      if (r < 0 || c < 0 || r + dr * (n - 1) >= size || c + dc * (n - 1) >= size) return -1;
      if (at(r - dr, c - dc) !== null || at(r + dr * n, c + dc * n) !== null) return -1;
      let cross = 0;
      for (let k = 0; k < n; k++) {
        const rr = r + dr * k, cc = c + dc * k, cur = at(rr, cc);
        if (cur !== null) { if (cur !== e.units[k] || (across ? inA : inD)[rr * size + cc]) return -1; cross++; continue; }
        // a new square must not touch letters on either side (that would make stray words)
        if (at(rr + dc, cc + dr) !== null || at(rr - dc, cc - dr) !== null) return -1;
      }
      return cross === n ? -1 : cross;
    };
    put(pool[first], Math.floor(size / 2), Math.floor((size - pool[first].units.length) / 2), true);
    for (let pass = 0; pass < 2 && words.length < target; pass++) {
      for (const e of pool) {
        if (words.length >= target) break;
        if (used.has(e.units.join('')) || e.units.length > size) continue;
        let bestP: [number, number, boolean] | null = null, bv = 0;
        for (let i = 0; i < size * size; i++) {
          const u = cells[i];
          if (u === null) continue;
          const r = Math.floor(i / size), c = i % size;
          e.units.forEach((x, k) => {
            if (x !== u) return;
            for (const across of [true, false]) {
              const sr = across ? r : r - k, sc = across ? c - k : c, cross = fits(e, sr, sc, across);
              if (cross <= 0) continue;
              // prefer more crossings, then squares near the middle
              const mid = Math.abs(sr + (across ? 0 : e.units.length / 2) - size / 2) + Math.abs(sc + (across ? e.units.length / 2 : 0) - size / 2);
              const v = cross * 10 - mid * 0.3 + f();
              if (v > bv) { bv = v; bestP = [sr, sc, across]; }
            }
          });
        }
        if (bestP) put(e, ...bestP);
      }
    }
    const filled = cells.filter((x) => x !== null).length;
    if (!best || words.length > best.words.length || (words.length === best.words.length && filled > best.cells.filter((x) => x !== null).length)) best = { cells, words };
    if (words.length >= target) break;
  }
  // crop to the used area and number the words in reading order
  const b = best!, rows = b.cells.map((x, i) => (x !== null ? Math.floor(i / size) : -1)).filter((x) => x >= 0), cols = b.cells.map((x, i) => (x !== null ? i % size : -1)).filter((x) => x >= 0);
  const r0 = Math.min(...rows), c0 = Math.min(...cols), h = Math.max(...rows) - r0 + 1, w = Math.max(...cols) - c0 + 1;
  const cells: (string | null)[] = Array.from({ length: w * h }, (_, i) => b.cells[(Math.floor(i / w) + r0) * size + (i % w) + c0]);
  const starts = [...new Set(b.words.map((x) => (x.r - r0) * w + x.c - c0))].sort((a, z) => a - z), nums: number[] = Array(w * h).fill(0);
  starts.forEach((s, k) => (nums[s] = k + 1));
  const words = b.words.map((x) => ({ ...x, r: x.r - r0, c: x.c - c0, num: nums[(x.r - r0) * w + x.c - c0] })).sort((a, z) => Number(z.across) - Number(a.across) || a.num - z.num);
  return { w, h, cells, words, nums };
}
