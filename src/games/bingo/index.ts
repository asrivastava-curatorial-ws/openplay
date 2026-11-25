import type { TurnGame, Action } from '../../core/types';
import { rng } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { layout, players, note } from '../../kits/board';

interface S { np: number; cards: number[][]; marks: boolean[][]; pool: number[]; called: number[]; ready: boolean[]; pattern: 'line' | 'corners' | 'blackout'; auto: boolean; speed: number; winners: number[]; msg: string; seed: number; falseClaims: number[] }

const LETTERS = 'BINGO';
function newCard(r: ReturnType<typeof rng>) {
  const card: number[] = Array(25).fill(0);
  for (let c = 0; c < 5; c++) {
    const nums = r.shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1)).slice(0, 5);
    nums.forEach((n, row) => (card[row * 5 + c] = n));
  }
  card[12] = 0; // free space
  return card;
}
const LINES: number[][] = [];
for (let i = 0; i < 5; i++) { LINES.push([0, 1, 2, 3, 4].map((k) => i * 5 + k)); LINES.push([0, 1, 2, 3, 4].map((k) => k * 5 + i)); }
LINES.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);

function wins(s: S, p: number) {
  const m = s.marks[p];
  // only squares whose numbers really were called count
  const ok = (i: number) => m[i] && (i === 12 || s.called.includes(s.cards[p][i]));
  if (s.pattern === 'blackout') return m.every((_, i) => ok(i));
  if (s.pattern === 'corners') return [0, 4, 20, 24].every(ok);
  return LINES.some((l) => l.every(ok));
}

function call(s0: S): S {
  const s: S = { ...s0, marks: s0.marks.map((m) => m.slice()), called: s0.called.slice(), pool: s0.pool.slice() };
  const n = s.pool.pop();
  if (n === undefined) { s.msg = 'All numbers called'; s.winners = []; return { ...s, pool: [] }; }
  s.called.push(n);
  if (s.auto) s.cards.forEach((c, p) => { const i = c.indexOf(n); if (i >= 0) s.marks[p][i] = true; });
  s.ready = Array(s.np).fill(false);
  s.msg = '';
  return s;
}
const isOver = (s: S) => s.winners.length > 0 || (!s.pool.length && s.called.length === 75);

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to complete the pattern on your card and call **Bingo!**

## Play
- Numbers from 1 to 75 are called one at a time (B 1–15, I 16–30, N 31–45, G 46–60, O 61–75).
- Mark the called numbers on your card — tap them, or let OpenPlay mark them for you (option). The centre is free.
- When your card shows the pattern, tap **Bingo!** before anyone else does. A false call is ignored.

## Patterns
**Line:** any row, column or diagonal. **Four corners.** **Blackout:** the whole card.`,
  options: [
    { key: 'pattern', label: 'Pattern', type: 'select', default: 'line', choices: [{ value: 'line', label: 'Any line' }, { value: 'corners', label: 'Four corners' }, { value: 'blackout', label: 'Blackout (full card)' }] },
    { key: 'auto', label: 'Mark numbers for me', type: 'toggle', default: true },
    { key: 'speed', label: 'Calling speed', type: 'select', default: 4000, choices: [{ value: 6500, label: 'Relaxed' }, { value: 4000, label: 'Normal' }, { value: 2500, label: 'Fast' }] },
  ],
  engine: {
    setup: (o) => {
      const s: S = { np: o.players, cards: [], marks: [], pool: [], called: [], ready: [], pattern: o.options.pattern || 'line', auto: o.options.auto !== false, speed: o.options.speed || 4000, winners: [], msg: '', seed: o.seed, falseClaims: Array(o.players).fill(0) };
      const r = rng(s);
      s.cards = Array.from({ length: o.players }, () => newCard(r));
      s.marks = s.cards.map(() => Array.from({ length: 25 }, (_, i) => i === 12));
      s.pool = r.shuffle(Array.from({ length: 75 }, (_, i) => i + 1));
      return call(s);
    },
    toAct: (s) => (isOver(s) ? [] : [...Array(s.np).keys()].filter((p) => !s.ready[p])),
    legal: (s, seat) => {
      if (isOver(s) || s.ready[seat]) return [];
      const out: Action[] = [{ k: 'bingo', path: ['@bingo'], label: 'Bingo!' }, { k: 'next', path: ['@next'], label: 'Next number' }];
      if (!s.auto) s.cards[seat].forEach((n, i) => { if (i !== 12 && !s.marks[seat][i] && s.called.includes(n)) out.push({ k: 'mark', i, path: ['b' + i] }); });
      return out;
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, marks: s0.marks.map((m) => m.slice()), ready: s0.ready.slice(), falseClaims: s0.falseClaims.slice() };
      if (a.k === 'mark') { s.marks[seat][a.i] = true; return s; }
      if (a.k === 'next') { s.ready[seat] = true; return s; }
      if (wins(s, seat)) { s.winners = [seat]; s.msg = 'Bingo!'; }
      else { s.falseClaims[seat]++; s.ready[seat] = true; s.msg = 'Not yet — keep playing'; }
      return s;
    },
    advance: (s) => call(s),
    pause: () => 700,
    timeout: (s) => s.speed,
    expire: (s) => call(s),
    result: (s) => (isOver(s) ? { winners: s.winners, text: s.winners.length ? 'Bingo!' : 'No winner' } : null),
    status: (s, seat) => (isOver(s) ? '' : s.called.length ? `${LETTERS[Math.floor((s.called[s.called.length - 1] - 1) / 15)]} ${s.called[s.called.length - 1]}${s.msg && seat === seat ? ' · ' + s.msg : ''}` : ''),
    bot: (s, seat) => {
      // computer players mark everything and call as soon as they can
      if (!s.auto) { const i = s.cards[seat].findIndex((n, k) => k !== 12 && !s.marks[seat][k] && s.called.includes(n)); if (i >= 0) return { k: 'mark', i, path: ['b' + i] }; }
      return wins(s, seat) ? { k: 'bingo', path: ['@bingo'], label: 'Bingo!' } : { k: 'next', path: ['@next'], label: 'Next number' };
    },
  },
  sound: (a) => (a.k === 'bingo' ? 'chime' : a.k === 'mark' ? 'pop' : null),
  scene: (s, ctx) => {
    const me = Math.max(0, ctx.seat), cell = 96;
    const L = layout(ctx, cell * 5 + 300, cell * 6 + 60);
    const ox = L.bx + 20, oy = L.by + 20;
    const items: Item[] = [{ k: 'rect', x: ox - 10, y: oy - 10, w: cell * 5 + 20, h: cell * 6 + 20, r: 16, fill: PCOL[me] }];
    for (let c = 0; c < 5; c++) items.push({ k: 'text', x: ox + c * cell + cell / 2, y: oy + cell * 0.7, t: LETTERS[c], size: 46, fill: '#fff', weight: 800 });
    s.cards[me].forEach((n, i) => {
      const r = Math.floor(i / 5), c = i % 5, x = ox + c * cell, y = oy + cell + r * cell;
      items.push({ k: 'rect', id: 'b' + i, x: x + 3, y: y + 3, w: cell - 6, h: cell - 6, r: 10, fill: '#fbfaf5', hl: 'soft' });
      items.push({ k: 'text', x: x + cell / 2, y: y + cell / 2 + 12, t: i === 12 ? 'FREE' : String(n), size: i === 12 ? 22 : 34, fill: '#1f2328', weight: 800 });
      if (s.marks[me][i]) items.push({ k: 'circle', x: x + cell / 2, y: y + cell / 2, r: cell * 0.36, fill: '#e5534b88', stroke: '#b3261e', sw: 3, z: 3 });
    });
    // called numbers board
    const bx = ox + cell * 5 + 40, by = oy;
    const last = s.called[s.called.length - 1];
    if (last) {
      items.push({ k: 'circle', x: bx + 110, y: by + 80, r: 70, fill: '#fbfaf5', stroke: PCOL[Math.floor((last - 1) / 15) % PCOL.length], sw: 10 });
      items.push({ k: 'text', x: bx + 110, y: by + 70, t: LETTERS[Math.floor((last - 1) / 15)], size: 30, fill: '#1f2328', weight: 800 });
      items.push({ k: 'text', x: bx + 110, y: by + 110, t: String(last), size: 48, fill: '#1f2328', weight: 800 });
    }
    s.called.slice(-11, -1).reverse().forEach((n, i) => items.push({ k: 'text', x: bx + 20 + (i % 5) * 44, y: by + 200 + Math.floor(i / 5) * 34, t: String(n), size: 22, fill: C.muted, anchor: 'start' }));
    items.push({ k: 'text', x: bx + 10, y: by + 290, t: `${s.called.length} of 75 called`, size: 16, fill: C.muted, anchor: 'start' });
    if (!L.portrait) items.push(...players({ ...L, py: L.py + 320 }, [...Array(s.np).keys()].map((p) => ({ name: ctx.names[p], active: false, extra: `${s.marks[p].filter(Boolean).length - 1} marked`, col: PCOL[p] }))));
    if (s.msg && !L.portrait) items.push(note(L, 8, s.msg, { fill: C.gold }));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
