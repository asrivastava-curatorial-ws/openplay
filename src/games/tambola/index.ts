import type { TurnGame, Action } from '../../core/types';
import { rng } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { layout, players, note } from '../../kits/board';

/** a ticket is 27 cells (3 rows × 9 columns), 0 = blank */
interface S { np: number; tickets: number[][]; marks: boolean[][]; pool: number[]; called: number[]; ready: boolean[]; prizes: (number[] | null)[]; points: number[]; auto: boolean; speed: number; msg: string; seed: number; tried: string[] }

const PRIZES = ['Early Five', 'Top Line', 'Middle Line', 'Bottom Line', 'Four Corners', 'Full House'];
const PRIZE_PTS = [1, 1, 1, 1, 1, 3];

function ticket(r: ReturnType<typeof rng>): number[] {
  for (;;) {
    const cnt = Array(9).fill(1);
    let extra = 6;
    while (extra > 0) { const c = r.int(9); if (cnt[c] < 3) { cnt[c]++; extra--; } }
    // choose rows for each column so that every row ends up with exactly five numbers
    const rows = [0, 0, 0], cells: number[][] = Array.from({ length: 9 }, () => []);
    const order = r.shuffle([...Array(9).keys()]).sort((a, b) => cnt[b] - cnt[a]);
    let ok = true;
    for (const c of order) {
      const avail = [0, 1, 2].filter((x) => rows[x] < 5).sort((a, b) => rows[a] - rows[b] || r.f() - 0.5);
      if (avail.length < cnt[c]) { ok = false; break; }
      const pick = avail.slice(0, cnt[c]).sort();
      pick.forEach((x) => rows[x]++);
      cells[c] = pick;
    }
    if (!ok || rows.some((x) => x !== 5)) continue;
    const t = Array(27).fill(0);
    for (let c = 0; c < 9; c++) {
      const lo = c === 0 ? 1 : c * 10, hi = c === 8 ? 90 : c * 10 + 9;
      const nums = r.shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, cells[c].length).sort((a, b) => a - b);
      cells[c].forEach((row, k) => (t[row * 9 + c] = nums[k]));
    }
    return t;
  }
}

function prizeCells(t: number[], k: number): number[] | null {
  const row = (r: number) => [...Array(9).keys()].map((c) => r * 9 + c).filter((i) => t[i]);
  if (k >= 1 && k <= 3) return row(k - 1);
  if (k === 4) { const a = row(0), b = row(2); return [a[0], a[a.length - 1], b[0], b[b.length - 1]]; }
  if (k === 5) return t.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  return null;
}
function qualifies(s: S, p: number, k: number) {
  const t = s.tickets[p], m = s.marks[p];
  const done = (i: number) => m[i] && s.called.includes(t[i]);
  if (k === 0) return t.filter((v, i) => v && done(i)).length >= 5;
  return prizeCells(t, k)!.every(done);
}

function call(s0: S): S {
  const s: S = { ...s0, marks: s0.marks.map((m) => m.slice()), called: s0.called.slice(), pool: s0.pool.slice() };
  const n = s.pool.pop();
  if (n === undefined) return s;
  s.called.push(n);
  if (s.auto) s.tickets.forEach((t, p) => { const i = t.indexOf(n); if (i >= 0) s.marks[p][i] = true; });
  s.ready = Array(s.np).fill(false);
  s.msg = '';
  return s;
}
const isOver = (s: S) => s.prizes[5] !== null || !s.pool.length;

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Tambola (Housie)
Numbers 1–90 are called one by one. Mark them on your ticket and claim prizes before anyone else.

## Ticket
Three rows of nine columns; each row has five numbers. The first column holds 1–9, the second 10–19, and so on up to 80–90.

## Prizes
- **Early Five:** the first five numbers marked anywhere on the ticket (1 point)
- **Top, Middle and Bottom Line:** every number in that row (1 point each)
- **Four Corners:** the first and last numbers of the top and bottom rows (1 point)
- **Full House:** all fifteen numbers (3 points) — this ends the game

Tap a prize button to claim it. The player with the most points wins.`,
  options: [
    { key: 'auto', label: 'Mark numbers for me', type: 'toggle', default: true },
    { key: 'speed', label: 'Calling speed', type: 'select', default: 4000, choices: [{ value: 6500, label: 'Relaxed' }, { value: 4000, label: 'Normal' }, { value: 2500, label: 'Fast' }] },
  ],
  engine: {
    setup: (o) => {
      const s: S = { np: o.players, tickets: [], marks: [], pool: [], called: [], ready: [], prizes: Array(6).fill(null), points: Array(o.players).fill(0), auto: o.options.auto !== false, speed: o.options.speed || 4000, msg: '', seed: o.seed, tried: [] };
      const r = rng(s);
      s.tickets = Array.from({ length: o.players }, () => ticket(r));
      s.marks = s.tickets.map(() => Array(27).fill(false));
      s.pool = r.shuffle(Array.from({ length: 90 }, (_, i) => i + 1));
      return call(s);
    },
    toAct: (s) => (isOver(s) ? [] : [...Array(s.np).keys()].filter((p) => !s.ready[p])),
    legal: (s, seat) => {
      if (isOver(s) || s.ready[seat]) return [];
      const out: Action[] = [];
      PRIZES.forEach((name, k) => { if (!s.prizes[k] && !s.tried.includes(seat + ':' + k)) out.push({ k: 'claim', prize: k, path: ['@p' + k], label: name }); });
      out.push({ k: 'next', path: ['@next'], label: 'Next number' });
      if (!s.auto) s.tickets[seat].forEach((n, i) => { if (n && !s.marks[seat][i] && s.called.includes(n)) out.push({ k: 'mark', i, path: ['t' + i] }); });
      return out;
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, marks: s0.marks.map((m) => m.slice()), ready: s0.ready.slice(), prizes: s0.prizes.slice(), points: s0.points.slice(), tried: s0.tried.slice() };
      // a claim that came too early may be right once the number is marked, so it can be tried again
      if (a.k === 'mark') { s.marks[seat][a.i] = true; s.tried = s.tried.filter((x) => x.split(':')[0] !== String(seat)); return s; }
      if (a.k === 'next') { s.ready[seat] = true; return s; }
      if (qualifies(s, seat, a.prize)) { s.prizes[a.prize] = [seat]; s.points[seat] += PRIZE_PTS[a.prize]; s.msg = `${PRIZES[a.prize]} claimed!`; }
      else { s.tried.push(seat + ':' + a.prize); s.msg = 'That claim is not complete yet'; }
      return s;
    },
    advance: (s0) => ({ ...call(s0), tried: [] }),
    pause: () => 700,
    timeout: (s) => s.speed,
    expire: (s0) => ({ ...call(s0), tried: [] }),
    result: (s) => {
      if (!isOver(s)) return null;
      const best = Math.max(...s.points);
      return { winners: best ? s.points.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0) : [], scores: s.points };
    },
    status: (s) => { const n = s.called[s.called.length - 1]; return isOver(s) ? '' : `Number ${n}${s.msg ? ' · ' + s.msg : ''}`; },
    bot: (s, seat) => {
      if (!s.auto) { const i = s.tickets[seat].findIndex((n, k) => n && !s.marks[seat][k] && s.called.includes(n)); if (i >= 0) return { k: 'mark', i, path: ['t' + i] }; }
      for (let k = 0; k < 6; k++) if (!s.prizes[k] && !s.tried.includes(seat + ':' + k) && qualifies(s, seat, k)) return { k: 'claim', prize: k, path: ['@p' + k], label: PRIZES[k] };
      return { k: 'next', path: ['@next'], label: 'Next number' };
    },
  },
  sound: (a) => (a.k === 'claim' ? 'chime' : a.k === 'mark' ? 'pop' : null),
  scene: (s, ctx) => {
    const me = Math.max(0, ctx.seat), cell = 70;
    const L = layout(ctx, cell * 9 + 40, cell * 3 + 520);
    const ox = L.bx + 20, oy = L.by + 200;
    const items: Item[] = [];
    // last number
    const last = s.called[s.called.length - 1];
    if (last) {
      items.push({ k: 'circle', x: ox + 100, y: L.by + 95, r: 80, fill: '#fbfaf5', stroke: '#e5534b', sw: 10 });
      items.push({ k: 'text', x: ox + 100, y: L.by + 120, t: String(last), size: 72, fill: '#1f2328', weight: 800 });
    }
    s.called.slice(-13, -1).reverse().forEach((n, i) => items.push({ k: 'text', x: ox + 220 + (i % 6) * 64, y: L.by + 70 + Math.floor(i / 6) * 50, t: String(n), size: 30, fill: C.muted, anchor: 'start', weight: 700 }));
    items.push({ k: 'text', x: ox + 220, y: L.by + 175, t: `${s.called.length} of 90 called`, size: 16, fill: C.muted, anchor: 'start' });
    // ticket
    items.push({ k: 'rect', x: ox - 8, y: oy - 8, w: cell * 9 + 16, h: cell * 3 + 16, r: 10, fill: PCOL[me] });
    s.tickets[me].forEach((n, i) => {
      const r = Math.floor(i / 9), c = i % 9, x = ox + c * cell, y = oy + r * cell;
      items.push({ k: 'rect', id: 't' + i, x: x + 2, y: y + 2, w: cell - 4, h: cell - 4, r: 6, fill: n ? '#fbfaf5' : '#e8e2d2', hl: 'soft' });
      if (n) items.push({ k: 'text', x: x + cell / 2, y: y + cell / 2 + 11, t: String(n), size: 30, fill: '#1f2328', weight: 800 });
      if (n && s.marks[me][i]) items.push({ k: 'circle', x: x + cell / 2, y: y + cell / 2, r: cell * 0.36, fill: '#3fb95066', stroke: '#1a7f37', sw: 3, z: 3 });
    });
    // prizes
    PRIZES.forEach((name, k) => {
      const y = oy + cell * 3 + 40 + Math.floor(k / 2) * 46, x = ox + (k % 2) * (cell * 4.6);
      const w = s.prizes[k];
      items.push({ k: 'text', x, y, t: `${name}: ${w ? ctx.names[w[0]] : '—'}`, size: 19, fill: w ? C.gold : C.muted, anchor: 'start', weight: 700 });
    });
    items.push(...players({ ...L, py: L.portrait ? L.py + 40 : L.py }, s.points.map((pt, p) => ({ name: ctx.names[p], active: false, extra: `${pt} pts`, col: PCOL[p] }))));
    if (s.msg && !L.portrait) items.push(note(L, 6, s.msg, { fill: C.gold }));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
