/** Complete chess rules on a 64-square board (index 0 = a8 … 63 = h1, FEN order). */
export type Color = 'w' | 'b';
export interface Pos {
  b: string[]; // '' or piece letter, uppercase = white
  id: number[]; // stable piece identity for animation
  turn: Color;
  castle: string;
  ep: number;
  half: number;
  full: number;
}
export interface Move { from: number; to: number; promo?: string; flag?: 'ep' | 'castle' | 'double' }

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const fileOf = (i: number) => i & 7;
const rankOf = (i: number) => i >> 3; // 0 = rank 8
export const sqName = (i: number) => 'abcdefgh'[fileOf(i)] + (8 - rankOf(i));
export const sqIndex = (n: string) => (8 - +n[1]) * 8 + 'abcdefgh'.indexOf(n[0]);
export const colorOf = (p: string): Color | '' => (!p ? '' : p === p.toUpperCase() ? 'w' : 'b');

export function fromFen(fen: string): Pos {
  const [board, turn, castle, ep, half, full] = fen.split(' ');
  const b: string[] = [];
  for (const ch of board.replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push('');
    else b.push(ch);
  }
  return { b, id: b.map((p, i) => (p ? i + 1 : 0)), turn: turn as Color, castle: castle === '-' ? '' : castle, ep: ep === '-' ? -1 : sqIndex(ep), half: +half || 0, full: +full || 1 };
}

export function toFen(p: Pos): string {
  let s = '';
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let f = 0; f < 8; f++) {
      const x = p.b[r * 8 + f];
      if (!x) e++;
      else { if (e) { s += e; e = 0; } s += x; }
    }
    if (e) s += e;
    if (r < 7) s += '/';
  }
  return `${s} ${p.turn} ${p.castle || '-'} ${p.ep >= 0 ? sqName(p.ep) : '-'} ${p.half} ${p.full}`;
}

export const posKey = (p: Pos) => toFen(p).split(' ').slice(0, 4).join(' ');

const N_OFF = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const K_OFF = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export function attacked(b: string[], sq: number, by: Color): boolean {
  const r = rankOf(sq), f = fileOf(sq);
  const at = (rr: number, ff: number) => (rr < 0 || rr > 7 || ff < 0 || ff > 7 ? null : b[rr * 8 + ff]);
  const own = (x: string | null, t: string) => !!x && colorOf(x) === by && x.toLowerCase() === t;
  // pawns
  const dir = by === 'w' ? 1 : -1; // white pawns attack upward (towards rank index - 1), so attacker sits at r+1
  if (own(at(r + dir, f - 1), 'p') || own(at(r + dir, f + 1), 'p')) return true;
  for (const [dr, df] of N_OFF) if (own(at(r + dr, f + df), 'n')) return true;
  for (const [dr, df] of K_OFF) if (own(at(r + dr, f + df), 'k')) return true;
  for (const [dr, df] of DIAG) {
    for (let k = 1; k < 8; k++) {
      const x = at(r + dr * k, f + df * k);
      if (x === null) break;
      if (x) { if (own(x, 'b') || own(x, 'q')) return true; break; }
    }
  }
  for (const [dr, df] of ORTH) {
    for (let k = 1; k < 8; k++) {
      const x = at(r + dr * k, f + df * k);
      if (x === null) break;
      if (x) { if (own(x, 'r') || own(x, 'q')) return true; break; }
    }
  }
  return false;
}

export const kingSq = (b: string[], c: Color) => b.indexOf(c === 'w' ? 'K' : 'k');
export const inCheck = (p: Pos, c: Color = p.turn) => attacked(p.b, kingSq(p.b, c), c === 'w' ? 'b' : 'w');

function pseudo(p: Pos): Move[] {
  const out: Move[] = [];
  const me = p.turn, them: Color = me === 'w' ? 'b' : 'w';
  for (let i = 0; i < 64; i++) {
    const x = p.b[i];
    if (!x || colorOf(x) !== me) continue;
    const t = x.toLowerCase(), r = rankOf(i), f = fileOf(i);
    const add = (to: number, flag?: Move['flag']) => {
      if (t === 'p' && (rankOf(to) === 0 || rankOf(to) === 7)) for (const pr of ['q', 'r', 'b', 'n']) out.push({ from: i, to, promo: pr });
      else out.push({ from: i, to, flag });
    };
    const slide = (dirs: number[][], max: number) => {
      for (const [dr, df] of dirs) {
        for (let k = 1; k <= max; k++) {
          const rr = r + dr * k, ff = f + df * k;
          if (rr < 0 || rr > 7 || ff < 0 || ff > 7) break;
          const to = rr * 8 + ff, y = p.b[to];
          if (!y) add(to);
          else { if (colorOf(y) === them) add(to); break; }
        }
      }
    };
    if (t === 'p') {
      const d = me === 'w' ? -1 : 1, start = me === 'w' ? 6 : 1;
      const one = (r + d) * 8 + f;
      if (r + d >= 0 && r + d <= 7 && !p.b[one]) {
        add(one);
        const two = (r + 2 * d) * 8 + f;
        if (r === start && !p.b[two]) add(two, 'double');
      }
      for (const df of [-1, 1]) {
        const ff = f + df, rr = r + d;
        if (ff < 0 || ff > 7 || rr < 0 || rr > 7) continue;
        const to = rr * 8 + ff;
        if (p.b[to] && colorOf(p.b[to]) === them) add(to);
        else if (to === p.ep) add(to, 'ep');
      }
    } else if (t === 'n') {
      for (const [dr, df] of N_OFF) {
        const rr = r + dr, ff = f + df;
        if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
        const to = rr * 8 + ff;
        if (!p.b[to] || colorOf(p.b[to]) === them) add(to);
      }
    } else if (t === 'b') slide(DIAG, 7);
    else if (t === 'r') slide(ORTH, 7);
    else if (t === 'q') slide([...DIAG, ...ORTH], 7);
    else if (t === 'k') {
      slide([...DIAG, ...ORTH], 1);
      const home = me === 'w' ? 60 : 4;
      if (i === home && !attacked(p.b, i, them)) {
        const [kc, qc] = me === 'w' ? ['K', 'Q'] : ['k', 'q'];
        if (p.castle.includes(kc) && !p.b[i + 1] && !p.b[i + 2] && !attacked(p.b, i + 1, them) && !attacked(p.b, i + 2, them)) out.push({ from: i, to: i + 2, flag: 'castle' });
        if (p.castle.includes(qc) && !p.b[i - 1] && !p.b[i - 2] && !p.b[i - 3] && !attacked(p.b, i - 1, them) && !attacked(p.b, i - 2, them)) out.push({ from: i, to: i - 2, flag: 'castle' });
      }
    }
  }
  return out;
}

export function makeMove(p: Pos, m: Move): Pos {
  const b = p.b.slice(), id = p.id.slice();
  const piece = b[m.from], t = piece.toLowerCase();
  const captured = b[m.to] || (m.flag === 'ep' ? 'p' : '');
  b[m.to] = m.promo ? (p.turn === 'w' ? m.promo.toUpperCase() : m.promo) : piece;
  id[m.to] = id[m.from];
  b[m.from] = ''; id[m.from] = 0;
  if (m.flag === 'ep') { const cap = m.to + (p.turn === 'w' ? 8 : -8); b[cap] = ''; id[cap] = 0; }
  if (m.flag === 'castle') {
    const [rf, rt] = m.to > m.from ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1];
    b[rt] = b[rf]; id[rt] = id[rf]; b[rf] = ''; id[rf] = 0;
  }
  let castle = p.castle;
  const strip = (sq: number) => {
    if (sq === 60) castle = castle.replace(/[KQ]/g, '');
    if (sq === 4) castle = castle.replace(/[kq]/g, '');
    if (sq === 63) castle = castle.replace('K', '');
    if (sq === 56) castle = castle.replace('Q', '');
    if (sq === 7) castle = castle.replace('k', '');
    if (sq === 0) castle = castle.replace('q', '');
  };
  strip(m.from); strip(m.to);
  return {
    b, id, castle,
    turn: p.turn === 'w' ? 'b' : 'w',
    ep: m.flag === 'double' ? (m.from + m.to) / 2 : -1,
    half: t === 'p' || captured ? 0 : p.half + 1,
    full: p.full + (p.turn === 'b' ? 1 : 0),
  };
}

export function legalMoves(p: Pos): Move[] {
  return pseudo(p).filter((m) => {
    const n = makeMove(p, m);
    return !attacked(n.b, kingSq(n.b, p.turn), n.turn);
  });
}

export function insufficient(b: string[]) {
  const pcs = b.filter(Boolean).map((x) => x.toLowerCase());
  if (pcs.some((x) => x === 'p' || x === 'r' || x === 'q')) return false;
  const minors = pcs.filter((x) => x === 'n' || x === 'b');
  if (minors.length <= 1) return true;
  if (minors.every((x) => x === 'b')) {
    const sqs = b.map((x, i) => (x.toLowerCase() === 'b' ? (rankOf(i) + fileOf(i)) % 2 : -1)).filter((c) => c >= 0);
    return sqs.every((c) => c === sqs[0]);
  }
  return false;
}

export const toUci = (m: Move) => sqName(m.from) + sqName(m.to) + (m.promo || '');

export function fromUci(p: Pos, u: string): Move | null {
  const from = sqIndex(u.slice(0, 2)), to = sqIndex(u.slice(2, 4)), promo = u[4];
  return legalMoves(p).find((m) => m.from === from && m.to === to && (m.promo || '') === (promo || '')) || null;
}

// ---------- tiny fallback engine (used only if Stockfish cannot start) ----------
const VAL: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const PST_P = [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0];
const PST_N = [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50];
function evaluate(p: Pos): number {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const x = p.b[i];
    if (!x) continue;
    const t = x.toLowerCase(), w = x !== t;
    const idx = w ? i : (7 - rankOf(i)) * 8 + fileOf(i);
    let v = VAL[t] + (t === 'p' ? PST_P[idx] : t === 'n' || t === 'b' ? PST_N[idx] / 2 : 0);
    s += w ? v : -v;
  }
  return p.turn === 'w' ? s : -s;
}
function search(p: Pos, d: number, a: number, b: number): number {
  const ms = legalMoves(p);
  if (!ms.length) return inCheck(p) ? -100000 - d : 0;
  if (d === 0) return evaluate(p);
  ms.sort((x, y) => (p.b[y.to] ? VAL[p.b[y.to].toLowerCase()] : 0) - (p.b[x.to] ? VAL[p.b[x.to].toLowerCase()] : 0));
  for (const m of ms) {
    const v = -search(makeMove(p, m), d - 1, -b, -a);
    if (v >= b) return v;
    if (v > a) a = v;
  }
  return a;
}
export function fallbackBest(p: Pos, depth: number): Move {
  const ms = legalMoves(p);
  let best = ms[0], bv = -Infinity;
  for (const m of ms) {
    const v = -search(makeMove(p, m), depth - 1, -Infinity, Infinity) + Math.random() * 8;
    if (v > bv) { bv = v; best = m; }
  }
  return best;
}
