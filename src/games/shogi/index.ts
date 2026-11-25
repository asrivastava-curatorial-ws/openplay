import type { TurnGame, Level, Action } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players, note } from '../../kits/board';
import { C, type Item } from '../../core/scene';
import { fairyMove } from '../../kits/fairy';

/** b[i] = piece type (1..14) × side sign (+ Sente = seat 0, bottom; − Gote). r = 0 is the top row.
 *  1 P 2 L 3 N 4 S 5 G 6 B 7 R 8 K · promoted 9 +P 10 +L 11 +N 12 +S 13 +B (horse) 14 +R (dragon) */
interface S { b: number[]; ids: number[]; hand: number[][]; turn: number; last: number[]; hist: string[]; moves: number; seed: number; nextId: number }
interface M { f: number; t: number; p: boolean; d: number }

const START = [
  [-2, -3, -4, -5, -8, -5, -4, -3, -2], [0, -7, 0, 0, 0, 0, 0, -6, 0], [-1, -1, -1, -1, -1, -1, -1, -1, -1],
  [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [1, 1, 1, 1, 1, 1, 1, 1, 1], [0, 6, 0, 0, 0, 0, 0, 7, 0], [2, 3, 4, 5, 8, 5, 4, 3, 2],
].flat();
const sideOf = (v: number) => (v > 0 ? 0 : v < 0 ? 1 : -1);
const base = (t: number) => (t >= 9 ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 6, 7][t] : t);
const canPromote = (t: number) => t >= 1 && t <= 7 && t !== 5;
const PROMO = [0, 9, 10, 11, 12, 0, 13, 14];
const GOLDISH = new Set([5, 9, 10, 11, 12]);
const VAL = [0, 100, 300, 350, 450, 500, 800, 1000, 0, 520, 500, 500, 500, 1150, 1350];
const zone = (r: number, me: number) => (me === 0 ? r <= 2 : r >= 6);

function steps(t: number, me: number): [number, number][] {
  const f = me === 0 ? -1 : 1;
  if (t === 1) return [[f, 0]];
  if (t === 3) return [[2 * f, -1], [2 * f, 1]];
  if (t === 4) return [[f, 0], [f, -1], [f, 1], [-f, -1], [-f, 1]];
  if (GOLDISH.has(t)) return [[f, 0], [f, -1], [f, 1], [0, -1], [0, 1], [-f, 0]];
  if (t === 8) return [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (t === 13) return [[1, 0], [-1, 0], [0, 1], [0, -1]];
  if (t === 14) return [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  return [];
}
function slides(t: number, me: number): [number, number][] {
  const f = me === 0 ? -1 : 1;
  if (t === 2) return [[f, 0]];
  if (t === 6 || t === 13) return [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (t === 7 || t === 14) return [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return [];
}

function pseudo(s: { b: number[]; hand: number[][] }, me: number, withDrops = true): M[] {
  const out: M[] = [], b = s.b;
  const push = (f: number, t: number, typ: number, fr: number, tr: number) => {
    const last = me === 0 ? tr === 0 : tr === 8;
    const last2 = me === 0 ? tr <= 1 : tr >= 7;
    const must = (typ === 1 || typ === 2) ? last : typ === 3 ? last2 : false;
    if (canPromote(typ) && (zone(fr, me) || zone(tr, me))) { out.push({ f, t, p: true, d: 0 }); if (!must) out.push({ f, t, p: false, d: 0 }); }
    else out.push({ f, t, p: false, d: 0 });
  };
  for (let i = 0; i < 81; i++) {
    const v = b[i];
    if (sideOf(v) !== me) continue;
    const typ = Math.abs(v), r = Math.floor(i / 9), c = i % 9;
    for (const [dr, dc] of steps(typ, me)) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr > 8 || cc < 0 || cc > 8) continue;
      const t = rr * 9 + cc;
      if (sideOf(b[t]) === me) continue;
      push(i, t, typ, r, rr);
    }
    for (const [dr, dc] of slides(typ, me)) {
      for (let n = 1; ; n++) {
        const rr = r + dr * n, cc = c + dc * n;
        if (rr < 0 || rr > 8 || cc < 0 || cc > 8) break;
        const t = rr * 9 + cc;
        if (sideOf(b[t]) === me) break;
        push(i, t, typ, r, rr);
        if (b[t]) break;
      }
    }
  }
  if (withDrops) {
    const h = s.hand[me];
    for (let typ = 1; typ <= 7; typ++) {
      if (!h[typ]) continue;
      for (let t = 0; t < 81; t++) {
        if (b[t]) continue;
        const r = Math.floor(t / 9);
        if ((typ === 1 || typ === 2) && (me === 0 ? r === 0 : r === 8)) continue;
        if (typ === 3 && (me === 0 ? r <= 1 : r >= 7)) continue;
        if (typ === 1) { const c = t % 9; let nifu = false; for (let rr = 0; rr < 9; rr++) if (b[rr * 9 + c] === (me === 0 ? 1 : -1)) nifu = true; if (nifu) continue; }
        out.push({ f: -1, t, p: false, d: typ });
      }
    }
  }
  return out;
}

function apply(s: S, m: M): S {
  const b = s.b.slice(), ids = s.ids.slice(), hand = [s.hand[0].slice(), s.hand[1].slice()], me = s.turn, sg = me === 0 ? 1 : -1;
  let nextId = s.nextId;
  if (m.f < 0) { b[m.t] = m.d * sg; hand[me][m.d]--; ids[m.t] = nextId++; }
  else {
    const cap = b[m.t];
    if (cap) { const bt = base(Math.abs(cap)); if (bt !== 8) hand[me][bt]++; }
    const typ = Math.abs(b[m.f]);
    b[m.t] = (m.p ? PROMO[typ] : typ) * sg; b[m.f] = 0;
    ids[m.t] = ids[m.f]; ids[m.f] = 0;
  }
  const key = b.join(',') + '|' + hand[0].join('') + hand[1].join('') + (1 - me);
  return { ...s, b, ids, hand, turn: 1 - me, last: m.f < 0 ? [m.t] : [m.f, m.t], hist: [...s.hist.slice(-80), key], moves: s.moves + 1, nextId };
}

const kingSq = (b: number[], me: number) => b.indexOf(me === 0 ? 8 : -8);
function inCheck(s: { b: number[]; hand: number[][] }, me: number) { const k = kingSq(s.b, me); return k < 0 || pseudo(s, 1 - me, false).some((m) => m.t === k); }
const LEGAL = new WeakMap<S, M[]>();
function legal(s: S): M[] {
  const hit = LEGAL.get(s);
  if (hit) return hit;
  const out = pseudo(s, s.turn).filter((m) => {
    const t = apply(s, m);
    if (inCheck(t, s.turn)) return false;
    // a pawn drop may not give immediate checkmate
    if (m.f < 0 && m.d === 1 && inCheck(t, 1 - s.turn) && !pseudo(t, t.turn).some((r) => !inCheck(apply(t, r), t.turn))) return false;
    return true;
  });
  LEGAL.set(s, out);
  return out;
}

function outcome(s: S): { w: number[]; text: string } | null {
  if (kingSq(s.b, s.turn) < 0) return { w: [1 - s.turn], text: 'King captured' };
  if (!legal(s).length) return { w: [1 - s.turn], text: 'Checkmate' };
  const k = s.hist[s.hist.length - 1];
  if (k && s.hist.filter((h) => h === k).length >= 4) return { w: [], text: 'Draw by repetition (sennichite)' };
  if (s.moves >= 500) return { w: [], text: 'Draw — move limit' };
  return null;
}

const AI: Searchable<S, M> = {
  moves: (s) => pseudo(s, s.turn),
  play: apply,
  turn: (s) => s.turn,
  terminal: (s) => (kingSq(s.b, s.turn) < 0 ? -WIN : null),
  evaluate: (s) => {
    let v = 0;
    const k0 = kingSq(s.b, 0), k1 = kingSq(s.b, 1);
    for (let i = 0; i < 81; i++) {
      const x = s.b[i];
      if (!x) continue;
      const me = sideOf(x), typ = Math.abs(x), r = Math.floor(i / 9);
      let val = VAL[typ];
      if (typ === 1) val += me === 0 ? (6 - r) * 4 : (r - 2) * 4;
      // golds and silvers guarding their king
      if (typ === 4 || typ === 5) { const k = me === 0 ? k0 : k1; if (k >= 0 && Math.abs(Math.floor(k / 9) - r) <= 1 && Math.abs((k % 9) - (i % 9)) <= 2) val += 30; }
      v += me === s.turn ? val : -val;
    }
    for (let typ = 1; typ <= 7; typ++) v += (s.hand[s.turn][typ] - s.hand[1 - s.turn][typ]) * VAL[typ] * 1.1;
    return v;
  },
  key: (s) => s.b.join(',') + s.hand[0].join('') + s.hand[1].join('') + s.turn,
  order: (s, ms) => ms.slice().sort((a, b) => (b.f >= 0 && s.b[b.t] ? VAL[Math.abs(s.b[b.t])] + 2000 : b.p ? 500 : 0) - (a.f >= 0 && s.b[a.t] ? VAL[Math.abs(s.b[a.t])] + 2000 : a.p ? 500 : 0)),
};

const KANJI = ['', '歩', '香', '桂', '銀', '金', '角', '飛', '玉', 'と', '杏', '圭', '全', '馬', '龍'];
const sq = (i: number) => 's' + i;
function act(m: M, all: M[]): Action {
  if (m.f < 0) return { f: -1, t: m.t, p: false, d: m.d, path: ['h' + m.d, sq(m.t)] };
  const both = all.filter((x) => x.f === m.f && x.t === m.t).length > 1;
  return { f: m.f, t: m.t, p: m.p, d: 0, path: both ? [sq(m.f), sq(m.t), m.p ? '@promote' : '@stay'] : [sq(m.f), sq(m.t)], label: both ? (m.p ? 'Promote' : 'Do not promote') : undefined };
}

const FEN_P = ['', 'P', 'L', 'N', 'S', 'G', 'B', 'R', 'K', '+P', '+L', '+N', '+S', '+B', '+R'];
function toFen(s: S) {
  const rows: string[] = [];
  for (let r = 0; r < 9; r++) { let row = '', e = 0; for (let c = 0; c < 9; c++) { const v = s.b[r * 9 + c]; if (!v) { e++; continue; } if (e) row += e; e = 0; const p = FEN_P[Math.abs(v)]; row += v > 0 ? p : p.toLowerCase(); } if (e) row += e; rows.push(row); }
  let hand = '';
  for (const me of [0, 1]) for (let t = 7; t >= 1; t--) for (let k = 0; k < s.hand[me][t]; k++) hand += me === 0 ? FEN_P[t] : FEN_P[t].toLowerCase();
  return `${rows.join('/')}[${hand || '-'}] ${s.turn ? 'b' : 'w'} - - 0 ${Math.floor(s.moves / 2) + 1}`;
}
function fromUci(s: S, u: string, L: M[]): M | null {
  const files = 'abcdefghi';
  const at = (x: string) => (9 - +x.slice(1)) * 9 + files.indexOf(x[0]);
  const d = u.match(/^([PLNSGBR])@([a-i][1-9])/i);
  if (d) { const typ = FEN_P.indexOf(d[1].toUpperCase()), t = at(d[2]); return L.find((m) => m.f < 0 && m.d === typ && m.t === t) || null; }
  const mv = u.match(/^([a-i][1-9])([a-i][1-9])(\+?)/);
  if (!mv) return null;
  const f = at(mv[1]), t = at(mv[2]), p = mv[3] === '+';
  return L.find((m) => m.f === f && m.t === t && m.p === p) || L.find((m) => m.f === f && m.t === t) || null;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Checkmate the opponent's king.

## Pieces
- **King** 玉/王: one square any direction. **Rook** 飛 and **Bishop** 角: like in chess.
- **Gold** 金: one square in any direction except diagonally backwards. **Silver** 銀: one square forwards or diagonally.
- **Knight** 桂: jumps two squares forward and one to the side — forwards only. **Lance** 香: any distance straight forward. **Pawn** 歩: one square forward, and captures that way too.

## Promotion
The three far ranks are the promotion zone. A piece moving into, within or out of it may promote: rook → dragon 龍 (adds one-step diagonals), bishop → horse 馬 (adds one-step orthogonals), silver, knight, lance and pawn → move like a gold. Pawns and lances on the last rank, and knights on the last two, must promote.

## Drops
Captured pieces join your hand. Instead of moving, you may **drop** one onto any empty square as your own (unpromoted). You may not drop a pawn onto a file that already has one of your unpromoted pawns, nor drop a pawn to give immediate checkmate; pawns, lances and knights may not be dropped where they could never move.

## Draws
The same position four times is a draw.`,
  workerBot: true,
  seatLabels: () => ['Sente (moves first)', 'Gote'],
  engine: {
    setup: (o) => { const b = START.slice(); let id = 1; const ids = b.map((v) => (v ? id++ : 0)); return { b, ids, hand: [Array(8).fill(0), Array(8).fill(0)], turn: 0, last: [], hist: [], moves: 0, seed: o.seed, nextId: id }; },
    toAct: (s) => (outcome(s) ? [] : [s.turn]),
    legal: (s, seat) => { if (seat !== s.turn) return []; const L = legal(s); return L.map((m) => act(m, L)); },
    apply: (s, a) => apply(s, { f: a.f, t: a.t, p: a.p, d: a.d }),
    result: (s) => { const o = outcome(s); return o ? { winners: o.w, draw: !o.w.length, text: o.text } : null; },
    status: (s, seat) => (outcome(s) ? '' : (seat === s.turn ? 'Your move' : '') + (inCheck(s, s.turn) ? ' — check!' : '')),
    bot: async (s, _seat, level: Level) => {
      const L = legal(s);
      if (level === 3) {
        const u = await fairyMove('shogi', toFen(s), 1500);
        const m = u ? fromUci(s, u, L) : null;
        if (m) return act(m, L);
      }
      const pick = level === 1 ? search(AI, s, { depth: 2, ms: 300, noise: 150 }) : level === 2 ? search(AI, s, { depth: 3, ms: 1200, noise: 20 }) : search(AI, s, { depth: 5, ms: 3000 });
      const ok = L.find((x) => x.f === pick.f && x.t === pick.t && x.p === pick.p && x.d === pick.d);
      return act(ok || L[0], L);
    },
  },
  sound: () => 'move',
  scene: (s, ctx) => {
    const flip = ctx.seat === 1 && ctx.local[1] && !ctx.local[0];
    const cell = 70, pad = 24, handH = 92;
    const bw = cell * 9 + pad * 2, bh = cell * 9 + pad * 2 + handH * 2;
    const L = layout(ctx, bw, bh);
    const ox = L.bx + pad, oy = L.by + handH + pad;
    const at = (i: number) => { let r = Math.floor(i / 9), c = i % 9; if (flip) { r = 8 - r; c = 8 - c; } return { x: ox + c * cell, y: oy + r * cell }; };
    const items: Item[] = [{ k: 'rect', x: L.bx, y: L.by + handH, w: bw, h: cell * 9 + pad * 2, r: 10, fill: '#e3c37f' }];
    for (let i = 0; i < 81; i++) { const p = at(i); items.push({ k: 'rect', id: sq(i), x: p.x, y: p.y, w: cell, h: cell, fill: s.last.includes(i) ? '#d6a94f' : '#e3c37f', stroke: '#6b4f1f', sw: 1.2, hl: 'dot', occ: !!s.b[i] }); }
    for (const [r, c] of [[3, 3], [3, 6], [6, 3], [6, 6]]) items.push({ k: 'circle', x: ox + c * cell, y: oy + r * cell, r: 4, fill: '#6b4f1f' });
    const checkK = inCheck(s, s.turn) ? kingSq(s.b, s.turn) : -1;
    s.b.forEach((v, i) => {
      if (!v) return;
      const p = at(i), me = sideOf(v), typ = Math.abs(v);
      const up = flip ? me === 1 : me === 0;
      const glyph = typ === 8 && me === 1 ? '王' : KANJI[typ];
      items.push({ k: 'piece', id: 'sp' + s.ids[i], x: p.x + cell / 2, y: p.y + cell / 2, r: cell * 0.42, shape: 'shogi', fill: '#f3d9a4', stroke: i === checkK ? C.red : '#8a5a1f', glyph, font: 'cjk', gfill: typ >= 9 ? '#b3261e' : '#1d1d1f', gsize: cell * 0.46, flip: !up, tgt: sq(i), hl: 'none', z: 3 });
    });
    // pieces in hand: the viewer's hand below the board, the opponent's above
    for (const me of [0, 1]) {
      const bottom = flip ? me === 1 : me === 0;
      const y = bottom ? oy + cell * 9 + pad + handH / 2 : L.by + handH / 2;
      let x = L.bx + 50;
      for (let typ = 7; typ >= 1; typ--) {
        const n = s.hand[me][typ];
        if (!n) continue;
        const id = me === s.turn ? 'h' + typ : undefined;
        items.push({ k: 'piece', id: id ? 'hp' + me + typ : 'hq' + me + typ, x, y, r: 30, shape: 'shogi', fill: '#f3d9a4', stroke: '#8a5a1f', glyph: KANJI[typ], font: 'cjk', gfill: '#1d1d1f', gsize: 28, flip: !bottom, tgt: id, top: !!id, z: 3 });
        if (n > 1) items.push({ k: 'text', x: x + 30, y: y + 28, t: '×' + n, size: 18, fill: C.fg, z: 4 });
        if (id) items.push({ k: 'rect', id, x: x - 32, y: y - 34, w: 64, h: 68, fill: 'transparent', hl: 'none', z: 1 });
        x += 82;
      }
    }
    const o = outcome(s);
    items.push(...players(L, [0, 1].map((p) => ({ name: ctx.names[p], active: !o && s.turn === p, col: p ? '#8b949e' : '#e3b341' }))));
    if (!L.portrait) items.push(note(L, 0, `Move ${s.moves + 1}`));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
