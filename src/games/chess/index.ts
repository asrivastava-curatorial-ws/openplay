import type { TurnGame, Action, Level } from '../../core/types';
import { C, type Item } from '../../core/scene';
import { R } from '../../core/rng';
import { fallbackBest, fromFen, fromUci, inCheck, insufficient, kingSq, legalMoves, makeMove, posKey, START, toFen, toUci, type Move, type Pos } from '../../kits/chess';
import { getEngine } from '../../kits/uci';

interface S { pos: Pos; keys: string[]; last: [number, number] | null; caps: string[]; seed: number; moves: string[] }

const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PROMO: Record<string, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
const seatColor = (seat: number) => (seat === 0 ? 'w' : 'b');

function actionFor(m: Move): Action {
  const path = ['s' + m.from, 's' + m.to];
  if (m.promo) path.push('@' + m.promo);
  return { u: toUci(m), path, label: m.promo ? PROMO[m.promo] : undefined };
}

function outcome(s: S) {
  const ms = legalMoves(s.pos);
  if (!ms.length) return inCheck(s.pos) ? { mate: true } : { draw: 'stalemate' };
  if (s.pos.half >= 100) return { draw: 'fifty-move rule' };
  if (insufficient(s.pos.b)) return { draw: 'insufficient material' };
  const k = posKey(s.pos);
  if (s.keys.filter((x) => x === k).length >= 3) return { draw: 'threefold repetition' };
  return null;
}

const SF = 'stockfish-19-lite-single.js';

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Checkmate the opponent's king: attack it so that it cannot escape.

## Moves
- King: one square any way. Queen: any distance in a straight line or diagonal. Rook: straight lines. Bishop: diagonals. Knight: an L-shape, jumping over pieces. Pawn: one square forward (two on its first move), captures diagonally.
- **Castling:** move the king two squares towards a rook that hasn't moved; the rook jumps over. Not allowed out of, through or into check.
- **En passant:** a pawn that just moved two squares can be captured as if it had moved one.
- **Promotion:** a pawn reaching the far side becomes a queen, rook, bishop or knight.

## Draws
Stalemate, threefold repetition, the fifty-move rule and insufficient material are draws.

## Controls
Tap a piece, then a highlighted square — or drag it. Choose the **3D** board in the options for turned wooden pieces: drag to walk round the board and scroll or pinch to zoom. The computer opponent is Stockfish.`,
  engine: {
    setup: (o) => {
      const pos = fromFen(START);
      return { pos, keys: [posKey(pos)], last: null, caps: [], seed: o.seed, moves: [] };
    },
    toAct: (s) => (outcome(s) ? [] : [s.pos.turn === 'w' ? 0 : 1]),
    legal: (s) => legalMoves(s.pos).map(actionFor),
    apply: (s, a) => {
      const m = fromUci(s.pos, a.u)!;
      const cap = s.pos.b[m.to] || (m.flag === 'ep' ? (s.pos.turn === 'w' ? 'p' : 'P') : '');
      const pos = makeMove(s.pos, m);
      return { ...s, pos, keys: [...s.keys, posKey(pos)], last: [m.from, m.to], caps: cap ? [...s.caps, cap] : s.caps, moves: [...s.moves, a.u] };
    },
    result: (s) => {
      const o = outcome(s);
      if (!o) return null;
      if (o.mate) return { winners: [s.pos.turn === 'w' ? 1 : 0], text: 'Checkmate' };
      return { winners: [], draw: true, text: 'Draw by ' + o.draw };
    },
    status: (s, seat) => {
      if (outcome(s)) return '';
      const mine = seatColor(seat) === s.pos.turn;
      return (mine ? 'Your move' : (s.pos.turn === 'w' ? 'White' : 'Black') + ' to move') + (inCheck(s.pos) ? ' — check!' : '');
    },
    bot: async (s, _seat, level: Level) => {
      const ms = legalMoves(s.pos);
      if (level === 1 && R.chance(0.3)) return actionFor(R.pick(ms));
      const eng = await getEngine(SF);
      if (eng) {
        const skill = level === 1 ? 0 : level === 2 ? 6 : 20;
        const go = level === 1 ? 'go depth 2' : level === 2 ? 'go movetime 300' : 'go movetime 1000';
        const u = await eng.best([`setoption name Skill Level value ${skill}`, 'ucinewgame', `position fen ${toFen(s.pos)}`], go).catch(() => null);
        const m = u ? fromUci(s.pos, u) : null;
        if (m) return actionFor(m);
      }
      return actionFor(fallbackBest(s.pos, level === 3 ? 3 : 2));
    },
  },
  sound: (a: Action) => (a.path && a.path.length > 2 ? 'chime' : 'move'),
  seatLabels: () => ['White', 'Black'],
  options: [{ key: 'board', label: 'Board', type: 'select', default: '2d', choices: [{ value: '2d', label: 'Flat' }, { value: '3d', label: '3D' }] }],
  custom: { when: (o) => o.board === '3d', load: () => import('./view3d') },
  scene: (s, ctx) => {
    const flip = ctx.seat === 1 && ctx.local[1] && !ctx.local[0];
    const sq = 84, pad = 34;
    const B = sq * 8;
    const side = ctx.portrait ? 0 : 230;
    const top = ctx.portrait ? 80 : 0;
    const W = B + pad * 2 + side, H = B + pad * 2 + (ctx.portrait ? 160 : 0);
    const items: Item[] = [{ k: 'rect', x: 0, y: top, w: B + pad * 2, h: B + pad * 2, r: 14, fill: '#3b2a1a' }];
    const at = (i: number) => {
      let r = i >> 3, f = i & 7;
      if (flip) { r = 7 - r; f = 7 - f; }
      return { x: pad + f * sq, y: top + pad + r * sq };
    };
    const checkSq = inCheck(s.pos) ? kingSq(s.pos.b, s.pos.turn) : -1;
    for (let i = 0; i < 64; i++) {
      const { x, y } = at(i);
      const light = ((i >> 3) + (i & 7)) % 2 === 0;
      let fill = light ? '#ecd9b6' : '#ad7c52';
      if (s.last && (s.last[0] === i || s.last[1] === i)) fill = light ? '#f2e58a' : '#cdb848';
      if (i === checkSq) fill = '#e5534b';
      items.push({ k: 'rect', id: 's' + i, x, y, w: sq, h: sq, fill, hl: 'dot', occ: !!s.pos.b[i] });
    }
    for (let k = 0; k < 8; k++) {
      const file = 'abcdefgh'[flip ? 7 - k : k], rank = String(flip ? k + 1 : 8 - k);
      items.push({ k: 'text', x: pad + k * sq + sq / 2, y: top + pad + B + 24, t: file, size: 16, fill: '#e8d5b0' });
      items.push({ k: 'text', x: pad / 2, y: top + pad + k * sq + sq / 2 + 6, t: rank, size: 16, fill: '#e8d5b0' });
    }
    for (let i = 0; i < 64; i++) {
      const p = s.pos.b[i];
      if (!p) continue;
      const { x, y } = at(i);
      const white = p === p.toUpperCase();
      items.push({ k: 'piece', id: 'p' + s.pos.id[i], x: x + sq / 2, y: y + sq / 2, r: sq * 0.44, shape: 'none', fill: 'none', glyph: GLYPH[p.toLowerCase()], gsize: sq * 0.86, gfill: white ? '#fbfbf6' : '#1d1d1f', gstroke: white ? '#1d1d1f' : '#b8b8b8', font: 'sym', tgt: 's' + i, hl: 'none', z: 5 });
    }
    // captured pieces
    const capW = s.caps.filter((c) => c === c.toUpperCase());
    const capB = s.caps.filter((c) => c !== c.toUpperCase());
    const capRow = (list: string[], x: number, y: number, white: boolean) => list.forEach((c, i) => items.push({ k: 'text', x: x + (i % 8) * 26, y: y + Math.floor(i / 8) * 30, t: GLYPH[c.toLowerCase()], size: 28, font: 'sym', fill: white ? '#fbfbf6' : '#1d1d1f', stroke: white ? '#1d1d1f' : '#999', anchor: 'start' }));
    if (ctx.portrait) {
      capRow(flip ? capB : capW, pad, 50, !flip);
      capRow(flip ? capW : capB, pad, top + B + pad * 2 + 50, flip);
    } else {
      const sx = B + pad * 2 + 20;
      items.push({ k: 'text', x: sx, y: 40, t: ctx.names[flip ? 0 : 1] + (flip ? ' (White)' : ' (Black)'), size: 18, anchor: 'start', fill: C.fg });
      capRow(flip ? capB : capW, sx, 80, !flip);
      items.push({ k: 'text', x: sx, y: H - 110, t: ctx.names[flip ? 1 : 0] + (flip ? ' (Black)' : ' (White)'), size: 18, anchor: 'start', fill: C.fg });
      capRow(flip ? capW : capB, sx, H - 70, flip);
      items.push({ k: 'text', x: sx, y: H / 2, t: `Move ${s.pos.full}`, size: 18, anchor: 'start', fill: C.muted });
    }
    return { w: W, h: H, items };
  },
};
export default game;
