import type { TurnGame, Level, Action } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players, note } from '../../kits/board';
import { C, type Item } from '../../core/scene';
import { fairyMove } from '../../kits/fairy';

/** 9 files × 10 ranks, index r*9+c, r = 0 at the top (Black's side). Red (seat 0) moves first from the bottom.
 *  Pieces: K general, A advisor, E elephant, H horse, R chariot, C cannon, P soldier — upper case Red, lower case Black. */
interface S { b: string[]; ids: number[]; turn: number; last: number[]; quiet: number; hist: string[]; seed: number; moves: number; uci: string[] }
interface M { f: number; t: number }

const START = [
  'rheakaehr', '.........', '.c.....c.', 'p.p.p.p.p', '.........',
  '.........', 'P.P.P.P.P', '.C.....C.', '.........', 'RHEAKAEHR',
].join('');
const red = (p: string) => p !== '.' && p === p.toUpperCase();
const side = (p: string) => (p === '.' ? -1 : red(p) ? 0 : 1);
const rc = (i: number) => [Math.floor(i / 9), i % 9];
const inPalace = (r: number, c: number, s: number) => c >= 3 && c <= 5 && (s === 0 ? r >= 7 : r <= 2);
const VAL: Record<string, number> = { k: 0, a: 20, e: 20, h: 40, r: 90, c: 45, p: 10 };

function pseudo(b: string[], me: number): M[] {
  const out: M[] = [];
  const add = (f: number, r: number, c: number) => {
    if (r < 0 || r > 9 || c < 0 || c > 8) return false;
    const t = r * 9 + c, q = b[t];
    if (q === '.' || side(q) !== me) out.push({ f, t });
    return q === '.';
  };
  for (let i = 0; i < 90; i++) {
    const p = b[i];
    if (side(p) !== me) continue;
    const [r, c] = rc(i), k = p.toLowerCase(), fwd = me === 0 ? -1 : 1;
    if (k === 'k') {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inPalace(r + dr, c + dc, me)) add(i, r + dr, c + dc);
      // flying general: capture the enemy general on an open file
      for (let rr = r + fwd; rr >= 0 && rr <= 9; rr += fwd) { const q = b[rr * 9 + c]; if (q === '.') continue; if (q.toLowerCase() === 'k') out.push({ f: i, t: rr * 9 + c }); break; }
    } else if (k === 'a') {
      for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (inPalace(r + dr, c + dc, me)) add(i, r + dr, c + dc);
    } else if (k === 'e') {
      for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr > 9 || cc < 0 || cc > 8 || (me === 0 ? rr < 5 : rr > 4)) continue;
        if (b[(r + dr / 2) * 9 + c + dc / 2] !== '.') continue;
        add(i, rr, cc);
      }
    } else if (k === 'h') {
      for (const [dr, dc, lr, lc] of [[-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0], [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1]]) {
        const lr2 = r + lr, lc2 = c + lc;
        if (lr2 < 0 || lr2 > 9 || lc2 < 0 || lc2 > 8 || b[lr2 * 9 + lc2] !== '.') continue;
        add(i, r + dr, c + dc);
      }
    } else if (k === 'r') {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let n = 1; add(i, r + dr * n, c + dc * n); n++);
    } else if (k === 'c') {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let n = 1, screen = false;
        for (; ; n++) {
          const rr = r + dr * n, cc = c + dc * n;
          if (rr < 0 || rr > 9 || cc < 0 || cc > 8) break;
          const t = rr * 9 + cc, q = b[t];
          if (!screen) { if (q === '.') out.push({ f: i, t }); else screen = true; }
          else if (q !== '.') { if (side(q) !== me) out.push({ f: i, t }); break; }
        }
      }
    } else if (k === 'p') {
      add(i, r + fwd, c);
      const crossed = me === 0 ? r <= 4 : r >= 5;
      if (crossed) { add(i, r, c - 1); add(i, r, c + 1); }
    }
  }
  return out;
}

const kingOf = (b: string[], me: number) => b.indexOf(me === 0 ? 'K' : 'k');
function attacked(b: string[], me: number) { const k = kingOf(b, me); return k < 0 || pseudo(b, 1 - me).some((m) => m.t === k); }
function makeB(b: string[], m: M) { const t = b.slice(); t[m.t] = t[m.f]; t[m.f] = '.'; return t; }
const LEGAL = new WeakMap<S, M[]>();
function legal(s: S): M[] { const hit = LEGAL.get(s); if (hit) return hit; const out = pseudo(s.b, s.turn).filter((m) => !attacked(makeB(s.b, m), s.turn)); LEGAL.set(s, out); return out; }

function play(s: S, m: M): S {
  const cap = s.b[m.t] !== '.';
  const b = makeB(s.b, m), ids = s.ids.slice();
  ids[m.t] = ids[m.f]; ids[m.f] = 0;
  const files = 'abcdefghi';
  const u = `${files[m.f % 9]}${10 - Math.floor(m.f / 9)}${files[m.t % 9]}${10 - Math.floor(m.t / 9)}`;
  return { ...s, b, ids, turn: 1 - s.turn, last: [m.f, m.t], quiet: cap ? 0 : s.quiet + 1, hist: [...s.hist.slice(-60), b.join('') + (1 - s.turn)], moves: s.moves + 1, uci: [...s.uci, u] };
}

function outcome(s: S): { w: number[]; text: string } | null {
  if (kingOf(s.b, s.turn) < 0) return { w: [1 - s.turn], text: 'General captured' };
  if (!legal(s).length) return { w: [1 - s.turn], text: attacked(s.b, s.turn) ? 'Checkmate' : 'Stalemate — no legal move' };
  if (s.quiet >= 120) return { w: [], text: 'Draw — 60 moves without a capture' };
  const k = s.b.join('') + s.turn;
  if (s.hist.filter((h) => h === k).length >= 3) return { w: [], text: 'Draw by repetition' };
  return null;
}

function pst(p: string, i: number) {
  const [r, c] = rc(i), me = side(p), k = p.toLowerCase();
  const adv = me === 0 ? 9 - r : r;
  if (k === 'p') return adv >= 5 ? 10 + (4 - Math.abs(c - 4)) * 2 + (adv >= 7 ? 4 : 0) : 0;
  if (k === 'h' || k === 'c') return 4 - Math.abs(c - 4) + (k === 'h' ? Math.min(adv, 6) : 0);
  if (k === 'r') return adv >= 6 ? 6 : 0;
  return 0;
}

const AI: Searchable<S, M> = {
  moves: (s) => pseudo(s.b, s.turn),
  play,
  turn: (s) => s.turn,
  terminal: (s) => (kingOf(s.b, s.turn) < 0 ? -WIN : s.quiet >= 120 ? 0 : null),
  evaluate: (s) => {
    let v = 0;
    for (let i = 0; i < 90; i++) { const p = s.b[i]; if (p === '.') continue; const x = VAL[p.toLowerCase()] * 10 + pst(p, i); v += side(p) === s.turn ? x : -x; }
    return v;
  },
  key: (s) => s.b.join('') + s.turn,
  order: (s, ms) => ms.slice().sort((a, b) => (s.b[b.t] === '.' ? 0 : VAL[s.b[b.t].toLowerCase()] * 10 + 1000) - (s.b[a.t] === '.' ? 0 : VAL[s.b[a.t].toLowerCase()] * 10 + 1000)),
};

const GLYPH: Record<string, string> = { K: '帥', A: '仕', E: '相', H: '傌', R: '俥', C: '炮', P: '兵', k: '將', a: '士', e: '象', h: '馬', r: '車', c: '砲', p: '卒' };
const act = (m: M): Action => ({ f: m.f, t: m.t, path: ['x' + m.f, 'x' + m.t] });
const toFen = (s: S) => {
  const rows: string[] = [];
  for (let r = 0; r < 10; r++) { let row = '', e = 0; for (let c = 0; c < 9; c++) { const p = s.b[r * 9 + c]; if (p === '.') e++; else { if (e) row += e; e = 0; row += p.replace('H', 'N').replace('h', 'n').replace('E', 'B').replace('e', 'b'); } } if (e) row += e; rows.push(row); }
  return `${rows.join('/')} ${s.turn ? 'b' : 'w'} - - ${s.quiet} ${Math.floor(s.moves / 2) + 1}`;
};

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Checkmate the enemy **general**. In Xiangqi, leaving your opponent with no legal move also wins.

## Pieces
- **General** 帥/將: one step along a line, inside the palace (the 3×3 box). The two generals may never face each other on an open file.
- **Advisor** 仕/士: one step diagonally, inside the palace.
- **Elephant** 相/象: exactly two points diagonally; cannot cross the river and is blocked if the point in between is occupied.
- **Horse** 傌/馬: one point straight then one diagonally outward; blocked by a piece next to it in the direction it starts.
- **Chariot** 俥/車: any distance along a line, like a rook.
- **Cannon** 炮/砲: moves like a chariot, but captures by jumping over exactly one piece.
- **Soldier** 兵/卒: one point forward; after crossing the river it may also step sideways. Never backwards.

## Draws
Three-fold repetition or 60 moves without a capture.`,
  workerBot: true,
  seatLabels: () => ['Red (moves first)', 'Black'],
  engine: {
    setup: (o) => { const b = START.split(''); let id = 1; return { b, ids: b.map((p) => (p === '.' ? 0 : id++)), turn: 0, last: [], quiet: 0, hist: [], seed: o.seed, moves: 0, uci: [] }; },
    toAct: (s) => (outcome(s) ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : legal(s).map(act)),
    apply: (s, a) => play(s, { f: a.f, t: a.t }),
    result: (s) => { const o = outcome(s); return o ? { winners: o.w, draw: !o.w.length, text: o.text } : null; },
    status: (s, seat) => (outcome(s) ? '' : (seat === s.turn ? 'Your move' : '') + (attacked(s.b, s.turn) ? ' — check!' : '')),
    bot: async (s, _seat, level: Level) => {
      const L = legal(s);
      if (level === 3) {
        const u = await fairyMove('xiangqi', toFen(s), 1500);
        const files = 'abcdefghi';
        if (u) {
          const parse = (sq: string) => (10 - +sq.slice(1)) * 9 + files.indexOf(sq[0]);
          const mm = u.match(/^([a-i]\d+)([a-i]\d+)/);
          if (mm) { const f = parse(mm[1]), t = parse(mm[2]); if (L.some((x) => x.f === f && x.t === t)) return act({ f, t }); }
        }
      }
      const pick = level === 1 ? search(AI, s, { depth: 2, ms: 300, noise: 60 }) : level === 2 ? search(AI, s, { depth: 3, ms: 900, noise: 8 }) : search(AI, s, { depth: 6, ms: 2500 });
      const ok = L.find((x) => x.f === pick.f && x.t === pick.t);
      return act(ok || L[0]);
    },
  },
  sound: () => 'move',
  scene: (s, ctx) => {
    const flip = ctx.seat === 1 && ctx.local[1] && !ctx.local[0];
    const gap = 72, pad = 50;
    const bw = 8 * gap + pad * 2, bh = 9 * gap + pad * 2;
    const L = layout(ctx, bw, bh);
    const at = (i: number) => { let [r, c] = rc(i); if (flip) { r = 9 - r; c = 8 - c; } return { x: L.bx + pad + c * gap, y: L.by + pad + r * gap }; };
    const items: Item[] = [{ k: 'rect', x: L.bx, y: L.by, w: bw, h: bh, r: 12, fill: '#e8c88f' }];
    const ink = '#5a3a14', X = (c: number) => L.bx + pad + c * gap, Y = (r: number) => L.by + pad + r * gap;
    for (let r = 0; r < 10; r++) items.push({ k: 'line', x: X(0), y: Y(r), x2: X(8), y2: Y(r), stroke: ink, sw: 2 });
    for (let c = 0; c < 9; c++) {
      if (c === 0 || c === 8) items.push({ k: 'line', x: X(c), y: Y(0), x2: X(c), y2: Y(9), stroke: ink, sw: 2 });
      else { items.push({ k: 'line', x: X(c), y: Y(0), x2: X(c), y2: Y(4), stroke: ink, sw: 2 }); items.push({ k: 'line', x: X(c), y: Y(5), x2: X(c), y2: Y(9), stroke: ink, sw: 2 }); }
    }
    for (const [r0, r1] of [[0, 2], [7, 9]]) { items.push({ k: 'line', x: X(3), y: Y(r0), x2: X(5), y2: Y(r1), stroke: ink, sw: 2 }); items.push({ k: 'line', x: X(5), y: Y(r0), x2: X(3), y2: Y(r1), stroke: ink, sw: 2 }); }
    items.push({ k: 'text', x: X(2), y: Y(4.5) + 12, t: flip ? '漢 界' : '楚 河', size: 34, font: 'cjk', fill: ink });
    items.push({ k: 'text', x: X(6), y: Y(4.5) + 12, t: flip ? '楚 河' : '漢 界', size: 34, font: 'cjk', fill: ink });
    for (let i = 0; i < 90; i++) { const p = at(i); items.push({ k: 'circle', id: 'x' + i, x: p.x, y: p.y, r: gap * 0.44, fill: s.last.includes(i) ? '#c9a24d66' : 'transparent', hl: 'dot', occ: s.b[i] !== '.' }); }
    const checkK = attacked(s.b, s.turn) ? kingOf(s.b, s.turn) : -1;
    s.b.forEach((p, i) => {
      if (p === '.') return;
      const q = at(i), r = red(p);
      items.push({ k: 'piece', id: 'q' + s.ids[i], x: q.x, y: q.y, r: gap * 0.42, shape: 'disc', fill: '#f6e7c1', stroke: i === checkK ? C.red : r ? '#b3261e' : '#1d1d1f', glyph: GLYPH[p], font: 'cjk', gfill: r ? '#b3261e' : '#1d1d1f', gsize: gap * 0.5, tgt: 'x' + i, hl: 'none', z: 3 });
    });
    const o = outcome(s);
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: !o && s.turn === p, col: p ? '#8b949e' : '#e5534b' }))));
    if (!L.portrait) items.push(note(L, 0, `Move ${Math.floor(s.moves / 2) + 1}`));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
