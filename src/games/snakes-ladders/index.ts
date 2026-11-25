import type { TurnGame } from '../../core/types';
import { rng } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { layout, players, note } from '../../kits/board';

interface S { np: number; pos: number[]; turn: number; die: number; phase: 'roll' | 'slide' | 'over'; pending: number; again: boolean; six: boolean; exact: boolean; msg: string; seed: number; rolls: number }

const LADDERS: [number, number][] = [[4, 25], [13, 46], [33, 49], [42, 63], [50, 69], [62, 81], [74, 92]];
const SNAKES: [number, number][] = [[27, 5], [40, 3], [43, 18], [54, 31], [66, 45], [76, 58], [89, 53], [99, 41]];
const JUMP = new Map<number, number>([...LADDERS, ...SNAKES]);

function cellRC(n: number) { const i = n - 1, row = Math.floor(i / 10), col = row % 2 === 0 ? i % 10 : 9 - (i % 10); return { r: 9 - row, c: col }; }

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to reach square **100**. This is the ancient Indian game *Moksha Patam* — ladders for good deeds, snakes for bad ones.

## Play
- Roll the die and move your token forward that many squares.
- Land at the foot of a **ladder** and climb to its top. Land on a **snake's head** and slide down to its tail.
- Options: roll again on a 6; and whether you need the exact number to land on 100 (otherwise you bounce back from 100).`,
  options: [
    { key: 'six', label: 'Roll again on a 6', type: 'toggle', default: true },
    { key: 'exact', label: 'Bounce back from 100', type: 'toggle', default: true },
  ],
  engine: {
    setup: (o) => ({ np: o.players, pos: Array(o.players).fill(0), turn: 0, die: 0, phase: 'roll', pending: 0, again: false, six: o.options.six !== false, exact: o.options.exact !== false, msg: '', seed: o.seed, rolls: 0 }),
    toAct: (s) => (s.phase === 'roll' ? [s.turn] : []),
    legal: (s, seat) => (s.phase === 'roll' && seat === s.turn ? [{ k: 'roll', path: ['@roll'], label: 'Roll' }] : []),
    apply: (s0) => {
      const s: S = { ...s0, pos: s0.pos.slice(), rolls: s0.rolls + 1 };
      const d = rng(s).range(1, 6);
      s.die = d;
      let to = s.pos[s.turn] + d;
      if (to > 100) to = s.exact ? 200 - to : s.pos[s.turn];
      s.pos[s.turn] = to;
      s.again = s.six && d === 6;
      s.msg = '';
      if (to === 100) { s.phase = 'over'; return s; }
      const j = JUMP.get(to);
      if (j) { s.pending = j; s.phase = 'slide'; s.msg = j > to ? `Ladder! Up to ${j}` : `Snake! Down to ${j}`; }
      else if (!s.again) s.turn = (s.turn + 1) % s.np;
      return s;
    },
    advance: (s0) => {
      const s: S = { ...s0, pos: s0.pos.slice() };
      s.pos[s.turn] = s.pending; s.pending = 0;
      if (s.pos[s.turn] === 100) { s.phase = 'over'; return s; }
      s.phase = 'roll';
      if (!s.again) s.turn = (s.turn + 1) % s.np;
      return s;
    },
    pause: () => 900,
    result: (s) => (s.phase === 'over' ? { winners: [s.pos.indexOf(100)] } : null),
    status: (s, seat) => (s.phase === 'over' ? '' : seat === s.turn && s.phase === 'roll' ? 'Your roll' : s.msg),
    bot: () => ({ k: 'roll', path: ['@roll'], label: 'Roll' }),
  },
  sound: () => 'dice',
  scene: (s, ctx) => {
    const cell = 72, B = cell * 10;
    const L = layout(ctx, B + 20, B + 20);
    const ox = L.bx + 10, oy = L.by + 10;
    const ctr = (n: number) => { const { r, c } = cellRC(n); return { x: ox + c * cell + cell / 2, y: oy + r * cell + cell / 2 }; };
    const items: Item[] = [];
    const tint = ['#f6e7c1', '#e8f0d8', '#dbe9f6', '#f6dbe3', '#efe1f7'];
    for (let n = 1; n <= 100; n++) {
      const { r, c } = cellRC(n);
      items.push({ k: 'rect', x: ox + c * cell, y: oy + r * cell, w: cell, h: cell, fill: tint[(r + c) % tint.length], stroke: '#c9b98f', sw: 1 });
      items.push({ k: 'text', x: ox + c * cell + 6, y: oy + r * cell + 18, t: String(n), size: 14, fill: '#6e6046', anchor: 'start' });
    }
    for (const [a, b] of LADDERS) {
      const p = ctr(a), q = ctr(b), dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy), nx = (-dy / len) * 11, ny = (dx / len) * 11;
      items.push({ k: 'line', x: p.x + nx, y: p.y + ny, x2: q.x + nx, y2: q.y + ny, stroke: '#8a5a1f', sw: 6 });
      items.push({ k: 'line', x: p.x - nx, y: p.y - ny, x2: q.x - nx, y2: q.y - ny, stroke: '#8a5a1f', sw: 6 });
      const rungs = Math.max(2, Math.floor(len / 26));
      for (let k = 1; k < rungs; k++) { const t = k / rungs; items.push({ k: 'line', x: p.x + dx * t + nx, y: p.y + dy * t + ny, x2: p.x + dx * t - nx, y2: p.y + dy * t - ny, stroke: '#a8772f', sw: 4 }); }
    }
    SNAKES.forEach(([a, b], i) => {
      const h = ctr(a), t = ctr(b), mx = (h.x + t.x) / 2, my = (h.y + t.y) / 2, dx = t.x - h.x, dy = t.y - h.y;
      const w = 0.28;
      const d = `M${h.x} ${h.y} C${mx - dy * w} ${my + dx * w} ${mx + dy * w} ${my - dx * w} ${t.x} ${t.y}`;
      const col = ['#2da44e', '#bf3989', '#cf222e', '#8250df', '#1a7f37', '#9a6700', '#0969da', '#bc4c00'][i % 8];
      items.push({ k: 'path', x: 0, y: 0, d, stroke: '#0006', sw: 15 });
      items.push({ k: 'path', x: 0, y: 0, d, stroke: col, sw: 11 });
      items.push({ k: 'circle', x: h.x, y: h.y, r: 12, fill: col, stroke: '#0006', sw: 2 });
      items.push({ k: 'circle', x: h.x - 4, y: h.y - 3, r: 2.5, fill: '#fff' }, { k: 'circle', x: h.x + 4, y: h.y - 3, r: 2.5, fill: '#fff' });
    });
    s.pos.forEach((n, p) => {
      const base = ctr(Math.max(1, n));
      const off = s.pos.slice(0, p).filter((m) => m === n).length;
      items.push({ k: 'piece', id: 'tok' + p, x: base.x + (off % 3) * 12 - 12, y: base.y + Math.floor(off / 3) * 12 - 4, r: 17, shape: 'pawn', fill: PCOL[p], stroke: '#000', z: 10 + p });
    });
    if (s.die) items.push({ k: 'die', x: L.portrait ? ox + B - 70 : L.px, y: L.portrait ? oy + B + 20 : L.py + 340, v: s.die, size: 60, fill: '#fff', pip: PCOL[s.turn], z: 30 });
    items.push(...players(L, s.pos.map((n, p) => ({ name: ctx.names[p], active: s.phase !== 'over' && s.turn === p, extra: n ? `on ${n}` : 'start', col: PCOL[p] }))));
    if (!L.portrait && s.msg) items.push(note(L, 4, s.msg, { fill: C.gold }));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
