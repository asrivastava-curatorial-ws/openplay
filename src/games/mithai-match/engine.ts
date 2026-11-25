/** Mithai Match rules, in the spirit of the big match-three saga games: swap sweets to make lines of
 *  three, four in a line makes a striped sweet, an L or T makes a wrapped one, five makes a thali.
 *  Specials can be swapped with each other for bigger effects. Levels have goals — a score, clearing
 *  every jelly square, bringing dry fruit down to the bottom, or an order of sweets — and blockers:
 *  icing, locks and chocolate that spreads. Moves left over at the end become a Mithai Mela bonus.
 *
 *  The engine advances in waves (clear → fall → look for new lines) so the screen can animate each one. */

export const N = 9;
export type Sp = '' | 'row' | 'col' | 'wrap' | 'bomb';
export interface Sweet { t: number; sp: Sp; id: number; locked: boolean; ing: number }
export interface Cell { hole: boolean; jelly: number; ice: number; choco: boolean }
export type Goal = { k: 'score' } | { k: 'jelly' } | { k: 'ing'; n: number } | { k: 'order'; items: { t?: number; sp?: Sp; n: number }[] };
export interface LevelDef { moves: number; colours: number; goal: Goal; stars: [number, number, number]; layout?: string[] }
export const NAMES = ['Laddoo', 'Jalebi', 'Barfi', 'Gulab jamun', 'Rasgulla', 'Peda'];
export const ING = ['kaju', 'badam'];
const PRAISE = ['', '', '', 'Badhiya!', 'Shabash!', 'Kya baat!', 'Zabardast!'];

// ------------------------------------------------------------------ levels
// . sweet   # no cell   j jelly   J double jelly   i icing   I double icing   l locked sweet   c chocolate
const P = (moves: number, colours: number, goal: Goal, stars: [number, number, number], layout?: string[]): LevelDef => ({ moves, colours, goal, stars, layout });
const S = { k: 'score' } as const, JL = { k: 'jelly' } as const;
export const LEVELS: LevelDef[] = [
  P(20, 4, S, [3000, 6000, 9000]),
  P(18, 5, S, [5000, 9000, 14000], ['#.......#', '.........', '.........', '.........', '.........', '.........', '.........', '.........', '#.......#']),
  P(20, 5, JL, [8000, 14000, 20000], ['.........', '.........', '.........', '...jjj...', '...jjj...', '...jjj...', '.........', '.........', '.........']),
  P(20, 5, { k: 'order', items: [{ t: 0, n: 25 }, { t: 1, n: 20 }] }, [6000, 11000, 16000]),
  P(22, 5, JL, [12000, 20000, 28000], ['##..j..##', '#..jjj..#', '..jjjjj..', '.jjj.jjj.', 'jjj...jjj', '.jjj.jjj.', '..jjjjj..', '#..jjj..#', '##..j..##']),
  P(25, 5, { k: 'ing', n: 2 }, [12000, 20000, 30000]),
  P(22, 5, S, [10000, 18000, 26000], ['.........', '.........', '.........', 'iiiiiiiii', '.........', 'iiiiiiiii', '.........', '.........', '.........']),
  P(22, 5, { k: 'order', items: [{ sp: 'row', n: 3 }, { sp: 'wrap', n: 2 }] }, [10000, 18000, 26000]),
  P(24, 5, JL, [15000, 25000, 35000], ['JJJ...JJJ', 'J.......J', 'J.......J', '...jjj...', '...jjj...', '...jjj...', 'J.......J', 'J.......J', 'JJJ...JJJ']),
  P(25, 5, { k: 'ing', n: 2 }, [14000, 24000, 34000], ['.........', '.l.l.l.l.', '.........', 'l.l.l.l.l', '.........', '.l.l.l.l.', '.........', '.........', '.........']),
  P(24, 5, S, [12000, 22000, 32000], ['.........', '.........', '.........', '.........', '.........', '.........', 'c.......c', 'cc.....cc', 'ccc...ccc']),
  P(22, 5, { k: 'order', items: [{ sp: 'bomb', n: 2 }] }, [12000, 22000, 32000]),
  P(26, 5, JL, [18000, 30000, 42000], ['jjjjjjjjj', 'jIIjjjIIj', 'jIIjjjIIj', 'jjjjjjjjj', 'jjj###jjj', 'jjjjjjjjj', 'jIIjjjIIj', 'jIIjjjIIj', 'jjjjjjjjj']),
  P(25, 6, { k: 'order', items: [{ t: 2, n: 30 }, { t: 3, n: 30 }, { t: 4, n: 30 }] }, [14000, 24000, 34000]),
  P(26, 5, { k: 'ing', n: 3 }, [18000, 30000, 42000], ['....#....', '....#....', '.........', 'ii.....ii', '.........', '..#...#..', '.........', '.........', '.........']),
  P(26, 5, JL, [20000, 32000, 46000], ['.........', '.........', '.........', '.........', 'ccccccccc', 'jjjjjjjjj', 'jjjjjjjjj', 'jjjjjjjjj', 'jjjjjjjjj']),
  P(24, 5, { k: 'order', items: [{ sp: 'row', n: 4 }, { sp: 'bomb', n: 1 }, { t: 4, n: 30 }] }, [16000, 28000, 40000]),
  P(28, 6, JL, [24000, 38000, 52000], ['#jjjjjjj#', 'jjllllljj', 'jl.....lj', 'jl.JJJ.lj', 'jl.JJJ.lj', 'jl.JJJ.lj', 'jl.....lj', 'jjllllljj', '#jjjjjjj#']),
  P(28, 5, { k: 'ing', n: 4 }, [24000, 38000, 52000], ['.........', '.........', '..iiiii..', '..i...i..', '..i...i..', '..iiiii..', '.........', 'c.......c', 'cc.....cc']),
  P(26, 6, S, [20000, 34000, 48000], ['##.....##', '#.......#', '.........', '.........', '.........', '.........', '.........', '#.......#', '##.....##']),
  P(28, 6, JL, [28000, 42000, 58000], ['JJJJJJJJJ', 'J.......J', 'J.iiiii.J', 'J.i...i.J', 'J.i.c.i.J', 'J.i...i.J', 'J.iiiii.J', 'J.......J', 'JJJJJJJJJ']),
  P(26, 6, { k: 'order', items: [{ sp: 'wrap', n: 4 }, { sp: 'row', n: 4 }, { sp: 'bomb', n: 2 }] }, [24000, 38000, 52000]),
  P(30, 6, { k: 'ing', n: 4 }, [30000, 46000, 62000], ['.l.l.l.l.', '.........', '.........', '..ccccc..', '.........', '.........', 'IIIIIIIII', '.........', '.........']),
  P(32, 6, JL, [40000, 60000, 80000], ['jjjj#jjjj', 'jIIjjjIIj', 'jIIlllIIj', 'jjlJJJljj', '#jlJcJlj#', 'jjlJJJljj', 'jIIlllIIj', 'jIIjjjIIj', 'jjjj#jjjj']),
];
LEVELS.forEach((l) => { if (l.layout) l.layout = l.layout.map((r) => r.padEnd(N, '.').slice(0, N)); });

// ------------------------------------------------------------------ state
export interface Game {
  level: number; lv: LevelDef; cells: Cell[]; b: (Sweet | null)[]; moves: number; score: number; cascade: number;
  phase: 'idle' | 'clear' | 'fall' | 'won' | 'lost'; bonus: boolean; pending: Set<number>; make: { i: number; sp: Sp; t: number }[];
  ingLeft: number; ingSpawned: number; order: { t?: number; sp?: Sp; n: number; got: number }[]; chocoHit: boolean; swapCells: number[];
  events: string[]; pops: { i: number; s: Sweet }[]; beams: { i: number; sp: Sp }[]; praise: string; rand: () => number; uid: number;
}
const rc = (i: number) => [Math.floor(i / N), i % N] as const;
const idx = (r: number, c: number) => (r >= 0 && c >= 0 && r < N && c < N ? r * N + c : -1);
export const playable = (g: Game, i: number) => i >= 0 && !g.cells[i].hole;
const open = (g: Game, i: number) => playable(g, i) && g.cells[i].ice === 0 && !g.cells[i].choco;
const matchable = (s: Sweet | null) => !!s && s.t >= 0 && s.sp !== 'bomb';

export function newLevel(level: number, seed = 1): Game {
  let s = (seed >>> 0) || 1;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lv = LEVELS[level], lay = lv.layout ?? Array(N).fill('.'.repeat(N));
  const g: Game = {
    level, lv, cells: [], b: [], moves: lv.moves, score: 0, cascade: 0, phase: 'idle', bonus: false, pending: new Set(), make: [],
    ingLeft: lv.goal.k === 'ing' ? lv.goal.n : 0, ingSpawned: 0, order: lv.goal.k === 'order' ? lv.goal.items.map((x) => ({ ...x, got: 0 })) : [], chocoHit: false, swapCells: [],
    events: [], pops: [], beams: [], praise: '', rand, uid: 1,
  };
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const ch = lay[r][c];
    g.cells.push({ hole: ch === '#', jelly: ch === 'j' ? 1 : ch === 'J' ? 2 : 0, ice: ch === 'i' ? 1 : ch === 'I' ? 2 : 0, choco: ch === 'c' });
  }
  for (let i = 0; i < N * N; i++) g.b.push(open(g, i) ? sweet(g, -1, lay[Math.floor(i / N)][i % N] === 'l') : null);
  // no lines to start with, and at least one move
  for (let t = 0; t < 50; t++) {
    let m = findMatches(g).hits;
    for (let k = 0; k < 20 && m.size; k++) { for (const i of m) if (g.b[i]) g.b[i]!.t = Math.floor(rand() * lv.colours); m = findMatches(g).hits; }
    if (!m.size && hasMove(g)) break;
    shuffle(g);
  }
  if (lv.goal.k === 'ing') for (let k = 0; k < Math.min(2, g.ingLeft); k++) { const c = 2 + k * 4, i = firstOpen(g, c); if (i >= 0) { g.b[i] = { ...sweet(g), t: -1, ing: k % 2 }; g.ingSpawned++; } }
  return g;
}
const firstOpen = (g: Game, c: number) => { for (let r = 0; r < N; r++) { const i = idx(r, c); if (open(g, i)) return i; } return -1; };
function sweet(g: Game, t = -1, locked = false): Sweet { return { t: t >= 0 ? t : Math.floor(g.rand() * g.lv.colours), sp: '', id: g.uid++, locked, ing: 0 }; }
export const jellyLeft = (g: Game) => g.cells.reduce((a, c) => a + c.jelly, 0);
export function goalDone(g: Game) {
  const gl = g.lv.goal;
  if (gl.k === 'score') return g.score >= g.lv.stars[0];
  if (gl.k === 'jelly') return jellyLeft(g) === 0;
  if (gl.k === 'ing') return g.ingLeft <= 0;
  return g.order.every((o) => o.got >= o.n);
}
export const starsOf = (g: Game) => (goalDone(g) || g.phase === 'won' ? g.lv.stars.filter((s) => g.score >= s).length || 1 : 0);

// ------------------------------------------------------------------ matching
/** lines of three or more, and the specials they make (preferring the cells the player swapped) */
export function findMatches(g: Game, prefer: number[] = []) {
  const hits = new Set<number>(), lines: { cells: number[]; horiz: boolean }[] = [];
  for (const horiz of [true, false]) for (let a = 0; a < N; a++) {
    let run: number[] = [];
    for (let k = 0; k <= N; k++) {
      const i = k < N ? (horiz ? idx(a, k) : idx(k, a)) : -1, s = i >= 0 ? g.b[i] : null;
      if (s && matchable(s) && run.length && g.b[run[0]]!.t === s.t) { run.push(i); continue; }
      if (run.length >= 3) lines.push({ cells: run, horiz });
      run = s && matchable(s) ? [i] : [];
    }
  }
  const count = new Map<number, number>();
  for (const l of lines) for (const i of l.cells) { hits.add(i); count.set(i, (count.get(i) || 0) + 1); }
  const make: { i: number; sp: Sp; t: number }[] = [], used = new Set<number>();
  const pick = (cells: number[], fallback: number) => cells.find((i) => prefer.includes(i)) ?? fallback;
  for (const l of lines) if (l.cells.length >= 5) { const i = pick(l.cells, l.cells[2]); make.push({ i, sp: 'bomb', t: g.b[i]!.t }); l.cells.forEach((c) => used.add(c)); }
  for (const [i, n] of count) if (n > 1 && !used.has(i)) {
    make.push({ i, sp: 'wrap', t: g.b[i]!.t });
    for (const l of lines) if (l.cells.includes(i)) l.cells.forEach((c) => used.add(c));
  }
  for (const l of lines) if (l.cells.length === 4 && !l.cells.some((c) => used.has(c))) {
    const i = pick(l.cells, l.cells[1]);
    // stripes follow the direction of the swap; a line made by falling sweets is striped across itself
    const sp: Sp = prefer.length === 2 ? (Math.abs(prefer[0] - prefer[1]) === 1 ? 'row' : 'col') : l.horiz ? 'col' : 'row';
    make.push({ i, sp, t: g.b[i]!.t });
  }
  return { hits, make };
}
const isSpecial = (s: Sweet | null) => !!s && s.sp !== '';
export function hasMove(g: Game) {
  for (let i = 0; i < N * N; i++) for (const j of [i + 1, i + N]) {
    if (j >= N * N || (j === i + 1 && j % N === 0)) continue;
    const a = g.b[i], b = g.b[j];
    if (!a || !b || a.locked || b.locked) continue;
    if ((a.sp === 'bomb' && b.t >= 0) || (b.sp === 'bomb' && a.t >= 0) || (isSpecial(a) && isSpecial(b))) return true;
    g.b[i] = b; g.b[j] = a; const m = findMatches(g).hits.size > 0; g.b[i] = a; g.b[j] = b;
    if (m) return true;
  }
  return false;
}
export function hint(g: Game): number[] {
  for (let i = 0; i < N * N; i++) for (const j of [i + 1, i + N]) {
    if (j >= N * N || (j === i + 1 && j % N === 0)) continue;
    const a = g.b[i], b = g.b[j];
    if (!a || !b || a.locked || b.locked) continue;
    g.b[i] = b; g.b[j] = a; const m = findMatches(g).hits.size > 0; g.b[i] = a; g.b[j] = b;
    if (m || (isSpecial(a) && isSpecial(b)) || a.sp === 'bomb' || b.sp === 'bomb') return [i, j];
  }
  return [];
}
function shuffle(g: Game) {
  const free = g.b.map((s, i) => (s && !s.locked && s.t >= 0 && !s.sp ? i : -1)).filter((i) => i >= 0);
  for (let t = 0; t < 40; t++) {
    const ts = free.map((i) => g.b[i]!.t);
    for (let k = ts.length - 1; k > 0; k--) { const j = Math.floor(g.rand() * (k + 1)); [ts[k], ts[j]] = [ts[j], ts[k]]; }
    free.forEach((i, k) => (g.b[i]!.t = ts[k]));
    if (!findMatches(g).hits.size && hasMove(g)) return;
  }
  for (const i of free) g.b[i]!.t = Math.floor(g.rand() * g.lv.colours);
}

// ------------------------------------------------------------------ moves
const line = (r: number, c: number, horiz: boolean) => Array.from({ length: N }, (_, k) => (horiz ? idx(r, k) : idx(k, c)));
const square = (r: number, c: number, d: number) => { const out: number[] = []; for (let y = -d; y <= d; y++) for (let x = -d; x <= d; x++) { const i = idx(r + y, c + x); if (i >= 0) out.push(i); } return out; };
/** try a swap; returns false (and changes nothing) if it makes no line and is no special combination */
export function swap(g: Game, i: number, j: number): boolean {
  if (g.phase !== 'idle' || g.moves <= 0) return false;
  const [r1, c1] = rc(i), [r2, c2] = rc(j);
  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return false;
  const a = g.b[i], b = g.b[j];
  if (!a || !b || a.locked || b.locked) return false;
  const hits = new Set<number>(), [r, c] = [r2, c2];
  g.b[i] = b; g.b[j] = a;
  const combo = (a.sp === 'bomb' && (b.t >= 0 || b.sp === 'bomb')) || (b.sp === 'bomb' && a.t >= 0) || (isSpecial(a) && isSpecial(b));
  if (combo) {
    const sps = [a.sp, b.sp].sort().join('+');
    const other = a.sp === 'bomb' ? b : a;
    g.events.push('combo');
    for (const x of [a, b]) if (x.sp) countSp(g, x.sp);
    if (sps === 'bomb+bomb') for (let k = 0; k < N * N; k++) { if (playable(g, k)) hits.add(k); }
    else if (a.sp === 'bomb' || b.sp === 'bomb') {
      hits.add(i); hits.add(j);
      const turn: Sp = other.sp === 'wrap' ? 'wrap' : other.sp === 'row' || other.sp === 'col' ? 'row' : '';
      g.b.forEach((s, k) => { if (s && s.t === other.t && s.t >= 0 && !s.locked) { if (turn && s.sp !== 'bomb') s.sp = turn === 'row' ? (g.rand() < 0.5 ? 'row' : 'col') : 'wrap'; hits.add(k); } });
      (a.sp === 'bomb' ? a : b).sp = '';
    } else {
      a.sp === 'wrap' && b.sp === 'wrap' ? square(r, c, 2).forEach((k) => hits.add(k))
        : a.sp === 'wrap' || b.sp === 'wrap' ? [-1, 0, 1].forEach((d) => { line(r + d, c, true).forEach((k) => k >= 0 && hits.add(k)); line(r, c + d, false).forEach((k) => k >= 0 && hits.add(k)); })
          : [...line(r, c, true), ...line(r, c, false)].forEach((k) => hits.add(k));
      a.sp = ''; b.sp = '';
      hits.add(i); hits.add(j);
    }
  } else {
    const m = findMatches(g, [i, j]);
    if (!m.hits.size) { g.b[i] = a; g.b[j] = b; return false; }
    m.hits.forEach((k) => hits.add(k)); g.make = m.make;
  }
  for (const k of [...hits]) if (!playable(g, k)) hits.delete(k);
  g.moves--; g.cascade = 1; g.chocoHit = false; g.swapCells = [i, j]; g.pending = hits; g.phase = 'clear'; g.events.push('swap');
  return true;
}
/** one wave of the cascade; the screen calls this every fifth of a second until the phase is idle */
export function tick(g: Game) {
  if (g.phase === 'clear') clearWave(g);
  else if (g.phase === 'fall') fallWave(g);
}
function clearWave(g: Game) {
  const hits = g.pending, keep = new Map(g.make.map((m) => [m.i, m]));
  // specials caught in the blast go off too
  const q = [...hits];
  for (let k = 0; k < q.length; k++) {
    const i = q[k], s = g.b[i];
    if (!s || s.locked || keep.has(i)) continue;
    const [r, c] = rc(i);
    let add: number[] = [];
    if (s.sp === 'row') add = line(r, c, true);
    else if (s.sp === 'col') add = line(r, c, false);
    else if (s.sp === 'wrap') add = square(r, c, 1);
    else if (s.sp === 'bomb') { const ts = g.b.filter((x) => x && x.t >= 0).map((x) => x!.t), t = ts[Math.floor(g.rand() * ts.length)]; add = g.b.map((x, j) => (x && x.t === t ? j : -1)); }
    if (s.sp) { g.beams.push({ i, sp: s.sp }); g.events.push(s.sp === 'bomb' ? 'bomb' : s.sp === 'wrap' ? 'wrap' : 'stripe'); }
    for (const j of add) if (j >= 0 && playable(g, j) && !hits.has(j)) { hits.add(j); q.push(j); }
  }
  const near = new Set<number>();
  let cleared = 0;
  for (const i of hits) {
    const cell = g.cells[i], s = g.b[i];
    // icing and chocolate are worn down by blasts that reach them
    if (cell.ice > 0) { cell.ice--; g.events.push('ice'); g.score += 40; continue; }
    if (cell.choco) { cell.choco = false; g.chocoHit = true; g.events.push('choco'); g.score += 40; continue; }
    if (!s) continue;
    if (s.locked) { s.locked = false; g.events.push('unlock'); g.score += 40; continue; }
    if (s.t < 0) continue; // dry fruit cannot be cleared
    const m = keep.get(i);
    g.pops.push({ i, s: { ...s } });
    for (const o of g.order) if (o.t !== undefined && o.t === s.t && !s.sp && !m) o.got++;
    if (s.sp) countSp(g, s.sp);
    if (cell.jelly > 0) { cell.jelly--; g.score += 1000; g.events.push('jelly'); }
    g.b[i] = m ? { ...sweet(g, m.t), sp: m.sp } : null;
    if (m) { g.score += m.sp === 'bomb' ? 200 : m.sp === 'wrap' ? 200 : 120; g.events.push('make'); }
    cleared++;
    const [r, c] = rc(i);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = idx(r + dr, c + dc); if (n >= 0 && !hits.has(n)) near.add(n); }
  }
  // a cleared sweet next to icing or chocolate chips it too
  for (const n of near) { const cell = g.cells[n]; if (cell.hole) continue; if (cell.ice > 0) { cell.ice--; g.events.push('ice'); } else if (cell.choco) { cell.choco = false; g.chocoHit = true; g.events.push('choco'); } }
  g.score += cleared * 60 * g.cascade;
  if (cleared) g.events.push(g.cascade > 1 ? 'cascade' : 'pop');
  if (g.cascade >= 3 && !g.bonus) { g.praise = PRAISE[Math.min(6, g.cascade)]; g.events.push('praise'); }
  g.make = []; g.pending = new Set(); g.phase = 'fall';
}
function fallWave(g: Game) {
  // gravity, with sweets sliding in diagonally under things that cannot fall
  let moved = true;
  for (let guard = 0; moved && guard < 200; guard++) {
    moved = false;
    for (let r = N - 1; r >= 0; r--) for (let c = 0; c < N; c++) {
      const i = idx(r, c);
      if (!open(g, i) || g.b[i]) continue;
      let ra = r - 1; while (ra >= 0 && g.cells[idx(ra, c)].hole) ra--;
      const up = ra >= 0 ? idx(ra, c) : -1;
      if (up < 0) { g.b[i] = spawn(g); moved = true; continue; }
      const s = g.b[up];
      if (open(g, up) && s && !s.locked) { g.b[i] = s; g.b[up] = null; moved = true; continue; }
      if (open(g, up) && !s) continue; // wait for the cell above to fill
      for (const dc of [-1, 1]) {
        const d = idx(r - 1, c + dc), sd = d >= 0 ? g.b[d] : null;
        if (d >= 0 && open(g, d) && sd && !sd.locked) { const below = idx(r, c + dc); if (below >= 0 && open(g, below) && !g.b[below]) continue; g.b[i] = sd; g.b[d] = null; moved = true; break; }
      }
    }
  }
  // dry fruit that reaches the bottom of its column is collected
  for (let c = 0; c < N; c++) {
    let r = N - 1; while (r >= 0 && !open(g, idx(r, c))) r--;
    const i = idx(r, c), s = r >= 0 ? g.b[i] : null;
    if (s && s.t < 0) { g.b[i] = null; g.ingLeft--; g.score += 10000; g.events.push('ing'); g.pops.push({ i, s: { ...s } }); g.phase = 'fall'; return; }
  }
  const m = findMatches(g);
  if (m.hits.size) { g.cascade++; g.pending = m.hits; g.make = m.make; g.phase = 'clear'; return; }
  endMove(g);
}
function countSp(g: Game, sp: Sp) { for (const o of g.order) if (o.sp && (o.sp === sp || (o.sp === 'row' && sp === 'col'))) o.got++; }
function spawn(g: Game): Sweet {
  const s = sweet(g);
  if (g.lv.goal.k === 'ing' && g.ingSpawned < g.lv.goal.n && g.b.filter((x) => x && x.t < 0).length < 2 && g.rand() < 0.12) { s.t = -1; s.ing = g.ingSpawned % 2; g.ingSpawned++; }
  return s;
}
function endMove(g: Game) {
  g.phase = 'idle';
  // chocolate grows if none was eaten this move
  if (!g.chocoHit && !g.bonus) {
    const choc = g.cells.map((c, i) => (c.choco ? i : -1)).filter((i) => i >= 0);
    const grow: number[] = [];
    for (const i of choc) { const [r, c] = rc(i); for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = idx(r + dr, c + dc); const s = n >= 0 ? g.b[n] : null; if (s && s.t >= 0 && !s.sp && !s.locked && open(g, n)) grow.push(n); } }
    if (grow.length) { const n = grow[Math.floor(g.rand() * grow.length)]; g.b[n] = null; g.cells[n].choco = true; g.events.push('chocoGrow'); }
  }
  g.chocoHit = false;
  if (g.bonus) {
    // Mithai Mela: every move left turns a sweet into a striped one and sets it off
    if (g.moves > 0) {
      const cand = g.b.map((s, i) => (s && s.t >= 0 && !s.sp && !s.locked ? i : -1)).filter((i) => i >= 0);
      if (cand.length) { const i = cand[Math.floor(g.rand() * cand.length)]; g.b[i]!.sp = g.rand() < 0.5 ? 'row' : 'col'; g.moves--; g.score += 3000; g.pending = new Set([i]); g.cascade = 1; g.phase = 'clear'; g.events.push('mela'); return; }
      g.moves = 0;
    }
    const sp = g.b.map((s, i) => (s && s.sp ? i : -1)).filter((i) => i >= 0);
    if (sp.length) { g.pending = new Set(sp); g.cascade = 1; g.phase = 'clear'; return; }
    g.phase = 'won'; g.events.push('won'); return;
  }
  // score levels play every move; the other goals finish as soon as they are met
  const done = g.lv.goal.k === 'score' ? g.moves <= 0 && g.score >= g.lv.stars[0] : goalDone(g);
  if (done) { g.bonus = true; g.praise = 'Mithai Mela!'; g.events.push('praise', 'goal'); g.phase = 'fall'; return; }
  if (g.moves <= 0) { g.phase = 'lost'; g.events.push('lost'); return; }
  if (!hasMove(g)) { shuffle(g); g.events.push('shuffle'); }
}
