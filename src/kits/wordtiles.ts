/** Word Tiles: board, tiles, scoring and a move generator (anchor squares + a letter trie). */

export const N = 15, CENTRE = 7 * N + 7;
export const VALUE: Record<string, number> = { a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 4, i: 1, j: 8, k: 5, l: 1, m: 3, n: 1, o: 1, p: 3, q: 10, r: 1, s: 1, t: 1, u: 1, v: 4, w: 4, x: 8, y: 4, z: 10, '?': 0 };
const COUNTS = 'e12a9i9o8n6r6t6l4s4u4d4g3b2c2m2p2f2h2v2w2y2k1j1x1q1z1?2';
export function newBag(): string[] { const out: string[] = []; for (const m of COUNTS.matchAll(/([a-z?])(\d+)/g)) for (let k = 0; k < +m[2]; k++) out.push(m[1]); return out; }

/** premium squares, OpenPlay's own symmetric layout: W3/W2 multiply the word, L3/L2 the letter */
export const PREMIUM: string[] = (() => {
  const p = Array(N * N).fill('');
  const put = (r: number, c: number, t: string) => { for (const [a, b] of [[r, c], [c, r]]) for (const [x, y] of [[a, b], [a, N - 1 - b], [N - 1 - a, b], [N - 1 - a, N - 1 - b]]) p[x * N + y] = t; };
  put(0, 0, 'W3'); put(0, 7, 'W3');
  put(1, 1, 'W2'); put(3, 3, 'W2'); put(5, 5, 'W2'); put(7, 7, 'W2');
  put(1, 5, 'L3'); put(4, 6, 'L3');
  put(0, 3, 'L2'); put(2, 6, 'L2'); put(3, 7, 'L2'); put(6, 7, 'L2');
  return p;
})();

export interface Placement { cell: number; letter: string; blank: boolean }
export interface Evaluated { ok: boolean; error?: string; words: string[]; score: number; main?: string }

/** check and score tiles placed this turn on a board ('' = empty) */
export function evaluate(board: string[], blankOn: boolean[], placed: Placement[], valid: (w: string) => boolean): Evaluated {
  if (!placed.length) return { ok: false, error: '', words: [], score: 0 };
  const rows = new Set(placed.map((p) => Math.floor(p.cell / N))), cols = new Set(placed.map((p) => p.cell % N));
  if (rows.size > 1 && cols.size > 1) return { ok: false, error: 'Tiles must be in one line', words: [], score: 0 };
  const at = new Map(placed.map((p) => [p.cell, p]));
  const letter = (i: number) => at.get(i)?.letter ?? board[i];
  const empty = board.every((x) => !x);
  if (empty && !at.has(CENTRE)) return { ok: false, error: 'The first word must cover the centre ★', words: [], score: 0 };
  if (empty && placed.length < 2) return { ok: false, error: 'The first word needs at least two letters', words: [], score: 0 };
  // direction of the main word: the line of the tiles, or for one tile the side with neighbours
  const one = placed[0].cell;
  const across = placed.length > 1 ? rows.size === 1 : (one % N > 0 && !!letter(one - 1)) || (one % N < N - 1 && !!letter(one + 1));
  const step = across ? 1 : N;
  const sorted = placed.map((p) => p.cell).sort((a, b) => a - b);
  for (let i = sorted[0]; i <= sorted[sorted.length - 1]; i += step) if (!letter(i)) return { ok: false, error: 'Tiles must be next to each other', words: [], score: 0 };
  // a run through `start` in steps of d
  const run = (start: number, d: number) => {
    const ok = (i: number, j: number) => j >= 0 && j < N * N && (d === 1 ? Math.floor(i / N) === Math.floor(j / N) : true);
    let a = start; while (ok(a, a - d) && letter(a - d)) a -= d;
    const cells: number[] = []; let b = a; while (b < N * N && letter(b) && (cells.length === 0 || ok(b - d, b))) { cells.push(b); b += d; }
    return cells;
  };
  const scoreRun = (cells: number[]) => {
    let sum = 0, mult = 1;
    for (const i of cells) {
      const p = at.get(i), v = p ? (p.blank ? 0 : VALUE[p.letter]) : blankOn[i] ? 0 : VALUE[board[i]];
      if (p) { const pr = PREMIUM[i]; sum += v * (pr === 'L3' ? 3 : pr === 'L2' ? 2 : 1); mult *= pr === 'W3' ? 3 : pr === 'W2' ? 2 : 1; } else sum += v;
    }
    return sum * mult;
  };
  const words: string[] = [];
  let score = 0, touches = false;
  const main = run(sorted[0], step);
  if (main.length > 1) { words.push(main.map(letter).join('')); score += scoreRun(main); }
  for (const p of placed) {
    const cross = run(p.cell, across ? N : 1);
    if (cross.length > 1) { words.push(cross.map(letter).join('')); score += scoreRun(cross); }
  }
  for (const i of main) if (!at.has(i)) touches = true;
  for (const p of placed) for (const j of [p.cell - N, p.cell + N, p.cell % N ? p.cell - 1 : -1, p.cell % N < N - 1 ? p.cell + 1 : -1]) if (j >= 0 && j < N * N && board[j]) touches = true;
  if (!empty && !touches) return { ok: false, error: 'New tiles must join the tiles on the board', words: [], score: 0 };
  if (!words.length) return { ok: false, error: 'Make a word of two or more letters', words: [], score: 0 };
  const bad = words.filter((w) => !valid(w));
  if (bad.length) return { ok: false, error: `${bad.map((w) => w.toUpperCase()).join(', ')} ${bad.length > 1 ? 'are not words' : 'is not a word'}`, words, score: 0 };
  if (placed.length === 7) score += 50;
  return { ok: true, words, score, main: words[0] };
}

// ---------------- trie and move generation ----------------
export class Trie {
  ch = new Uint8Array(1 << 16); kid = new Int32Array(1 << 16); sib = new Int32Array(1 << 16); end = new Uint8Array(1 << 16); n = 1;
  constructor(words: Iterable<string>) { this.kid[0] = -1; this.sib[0] = -1; for (const w of words) if (w.length >= 2 && w.length <= N) this.add(w); }
  private grow() {
    const m = this.ch.length * 2, g = <T extends Uint8Array | Int32Array>(a: T): T => { const b = new (a.constructor as any)(m); b.set(a); return b; };
    this.ch = g(this.ch); this.kid = g(this.kid); this.sib = g(this.sib); this.end = g(this.end);
  }
  child(node: number, c: number) { for (let k = this.kid[node]; k >= 0; k = this.sib[k]) if (this.ch[k] === c) return k; return -1; }
  add(w: string) {
    let node = 0;
    for (let i = 0; i < w.length; i++) {
      const c = w.charCodeAt(i) - 97;
      let k = this.child(node, c);
      if (k < 0) { if (this.n >= this.ch.length) this.grow(); k = this.n++; this.ch[k] = c; this.kid[k] = -1; this.sib[k] = this.kid[node]; this.kid[node] = k; }
      node = k;
    }
    this.end[node] = 1;
  }
  has(w: string) { let node = 0; for (let i = 0; i < w.length; i++) { node = this.child(node, w.charCodeAt(i) - 97); if (node < 0) return false; } return !!this.end[node]; }
}

export interface Move { tiles: Placement[]; score: number; words: string[] }

/** every legal move for a rack ('?' = blank) */
export function generateMoves(board: string[], blankOn: boolean[], rack: string[], trie: Trie, valid: (w: string) => boolean, limit = 20000): Move[] {
  const moves: Move[] = [], seen = new Set<string>();
  const empty = board.every((x) => !x);
  for (const across of [true, false]) {
    const idx = (r: number, c: number) => (across ? r * N + c : c * N + r);
    const get = (r: number, c: number) => (r < 0 || c < 0 || r >= N || c >= N ? '' : board[idx(r, c)]);
    // letters allowed in each empty square by the word crossing it
    const cross = new Int32Array(N * N).fill(0x3ffffff);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (get(r, c) || (!get(r - 1, c) && !get(r + 1, c))) continue;
      let up = '', down = '';
      for (let k = r - 1; get(k, c); k--) up = get(k, c) + up;
      for (let k = r + 1; get(k, c); k++) down += get(k, c);
      let m = 0;
      for (let l = 0; l < 26; l++) if (valid(up + String.fromCharCode(97 + l) + down)) m |= 1 << l;
      cross[r * N + c] = m;
    }
    for (let r = 0; r < N; r++) {
      const isAnchor = (c: number) => !get(r, c) && (empty ? idx(r, c) === CENTRE : !!(get(r - 1, c) || get(r + 1, c) || get(r, c - 1) || get(r, c + 1)));
      const counts: Record<string, number> = {};
      for (const t of rack) counts[t] = (counts[t] || 0) + 1;
      const placed: { c: number; l: string; blank: boolean }[] = [];
      const record = () => {
        if (!placed.length || moves.length >= limit) return;
        const tiles = placed.map((p) => ({ cell: idx(r, p.c), letter: p.l, blank: p.blank }));
        const key = tiles.map((t) => t.cell + t.letter + (t.blank ? '?' : '')).sort().join();
        if (seen.has(key)) return;
        seen.add(key);
        const ev = evaluate(board, blankOn, tiles, valid);
        if (ev.ok) moves.push({ tiles, score: ev.score, words: ev.words });
      };
      const extend = (c: number, node: number, anchored: boolean) => {
        if ((c >= N || !get(r, c)) && trie.end[node] && anchored) record();
        if (c >= N) return;
        const fixed = get(r, c);
        if (fixed) { const k = trie.child(node, fixed.charCodeAt(0) - 97); if (k >= 0) extend(c + 1, k, anchored); return; }
        const allowed = cross[r * N + c];
        for (let k = trie.kid[node]; k >= 0; k = trie.sib[k]) {
          const l = trie.ch[k];
          if (!(allowed & (1 << l))) continue;
          const ch = String.fromCharCode(97 + l);
          for (const asBlank of [false, true]) {
            const t = asBlank ? '?' : ch;
            if (!counts[t]) continue;
            counts[t]--; placed.push({ c, l: ch, blank: asBlank });
            extend(c + 1, k, anchored || isAnchor(c));
            placed.pop(); counts[t]++;
          }
        }
      };
      for (let a = 0; a < N; a++) {
        if (!isAnchor(a)) continue;
        if (get(r, a - 1)) {
          // the left part is already on the board
          let s = a - 1; while (get(r, s - 1)) s--;
          let node = 0;
          for (let c = s; c < a && node >= 0; c++) node = trie.child(node, get(r, c).charCodeAt(0) - 97);
          if (node >= 0) extendFrom(a, node);
          continue;
        }
        let lim = 0; while (a - lim - 1 >= 0 && !get(r, a - lim - 1) && !isAnchor(a - lim - 1)) lim++;
        // build left parts of up to `lim` tiles, then extend through the anchor
        const left = (start: number, node: number, len: number) => {
          // try a left part that starts at `start` and ends just before the anchor
          if (start + len === a) extendFrom(a, node);
          if (start + len >= a) return;
          const c = start + len;
          for (let k = trie.kid[node]; k >= 0; k = trie.sib[k]) {
            const l = trie.ch[k], ch = String.fromCharCode(97 + l);
            if (!(cross[r * N + c] & (1 << l))) continue;
            for (const asBlank of [false, true]) {
              const t = asBlank ? '?' : ch;
              if (!counts[t]) continue;
              counts[t]--; placed.push({ c, l: ch, blank: asBlank });
              left(start, k, len + 1);
              placed.pop(); counts[t]++;
            }
          }
        };
        for (let len = lim; len >= 0; len--) left(a - len, 0, 0);
      }
      function extendFrom(a: number, node: number) { extend(a, node, false); }
    }
  }
  return moves;
}
