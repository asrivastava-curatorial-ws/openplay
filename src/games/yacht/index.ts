import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';

interface S { np: number; dice: number[]; left: number; turn: number; sheet: (number | null)[][]; bonus: number[]; round: number; seed: number; last: [number, number] | null; msg: string }

const CATS = ['Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Three of a kind', 'Four of a kind', 'Full house', 'Small straight', 'Large straight', 'Yacht', 'Chance'];
const PAR = [2, 4.5, 7.5, 10, 12.5, 15.5, 16, 9, 12, 14, 11, 6, 21];
const sum = (d: number[]) => d.reduce((a, b) => a + b, 0);
const counts = (d: number[]) => { const c = [0, 0, 0, 0, 0, 0, 0]; d.forEach((x) => c[x]++); return c; };
const isYacht = (d: number[]) => d.every((x) => x === d[0]);

function scoreFor(s: S, p: number, cat: number, d: number[]): number {
  const c = counts(d), mx = Math.max(...c);
  const joker = isYacht(d) && s.sheet[p][11] !== null && s.sheet[p][d[0] - 1] !== null;
  if (cat < 6) return c[cat + 1] * (cat + 1);
  if (cat === 6) return mx >= 3 ? sum(d) : 0;
  if (cat === 7) return mx >= 4 ? sum(d) : 0;
  if (cat === 8) return (c.includes(3) && c.includes(2)) || joker ? 25 : 0;
  const has = (run: number[]) => run.every((v) => c[v] > 0);
  if (cat === 9) return has([1, 2, 3, 4]) || has([2, 3, 4, 5]) || has([3, 4, 5, 6]) || joker ? 30 : 0;
  if (cat === 10) return has([1, 2, 3, 4, 5]) || has([2, 3, 4, 5, 6]) || joker ? 40 : 0;
  if (cat === 11) return mx === 5 ? 50 : 0;
  return sum(d);
}
/** extra-yacht rule: when the upper box for that face is still open it must be used */
function openCats(s: S, p: number, d: number[]) {
  const open = CATS.map((_, k) => k).filter((k) => s.sheet[p][k] === null);
  if (isYacht(d) && s.sheet[p][11] !== null && s.sheet[p][d[0] - 1] === null) return [d[0] - 1];
  return open;
}
const upper = (s: S, p: number) => s.sheet[p].slice(0, 6).reduce<number>((a, b) => a + (b || 0), 0);
const total = (s: S, p: number) => s.sheet[p].reduce<number>((a, b) => a + (b || 0), 0) + (upper(s, p) >= 63 ? 35 : 0) + s.bonus[p];
const over = (s: S) => s.sheet.every((row) => row.every((v) => v !== null));

function bestCat(s: S, p: number, d: number[]) {
  let best = -1, bv = -Infinity;
  for (const k of openCats(s, p, d)) {
    let v = scoreFor(s, p, k, d) - PAR[k];
    if (k < 6) { const need = 63 - upper(s, p); if (need > 0 && scoreFor(s, p, k, d) >= (k + 1) * 3) v += 6; }
    if (k === 11 && scoreFor(s, p, k, d) === 0) v -= 8;
    if (v > bv) { bv = v; best = k; }
  }
  return { k: best, v: bv };
}

function keepValue(s: S, p: number, keep: number[], level: Level) {
  const n = 5 - keep.length, N = level === 3 ? 90 : 40;
  let tot = 0;
  for (let t = 0; t < N; t++) {
    const d = keep.slice();
    for (let k = 0; k < n; k++) d.push(1 + ((Math.random() * 6) | 0));
    tot += bestCat(s, p, d).v;
  }
  return tot / N;
}

const SUBSETS = Array.from({ length: 32 }, (_, m) => [0, 1, 2, 3, 4].filter((i) => m & (1 << i)));
const rollAct = (keep: number[]): Action => ({ k: 'roll', keep, path: [...keep.map((i) => 'd' + i), '@roll'], set: true, label: 'Roll' });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Score the most points by filling all 13 boxes of your score card.

## A turn
- Roll five dice up to three times. Between rolls, tap the dice you want to **keep**, then roll the rest.
- Then choose one empty box to score the dice in (tap it on the card). If they do not fit, you score 0 there.

## Boxes
- **Ones … Sixes:** the total of that number. 63 or more in this section earns a **35-point bonus**.
- **Three / Four of a kind:** total of all dice. **Full house** (three + two): 25. **Small straight** (four in a row): 30. **Large straight** (five in a row): 40. **Yacht** (all five the same): 50. **Chance:** total of all dice.
- Each extra Yacht scores a 100-point bonus, and must go in its matching upper box if that is open; otherwise it may count as a full house or straight.`,
  engine: {
    setup: (o) => ({ np: o.players, dice: [1, 1, 1, 1, 1], left: 3, turn: 0, sheet: Array.from({ length: o.players }, () => Array(13).fill(null)), bonus: Array(o.players).fill(0), round: 1, seed: o.seed, last: null, msg: '' }),
    toAct: (s) => (over(s) ? [] : [s.turn]),
    legal: (s, seat) => {
      if (seat !== s.turn || over(s)) return [];
      const out: Action[] = [];
      if (s.left === 3) return [rollAct([])];
      if (s.left > 0) SUBSETS.filter((k) => k.length < 5).forEach((k) => out.push(rollAct(k)));
      for (const k of openCats(s, seat, s.dice)) out.push({ k: 'score', cat: k, path: ['cat' + k] });
      return out;
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, dice: s0.dice.slice(), sheet: s0.sheet.map((r) => r.slice()), bonus: s0.bonus.slice() };
      if (a.k === 'roll') {
        const r = rng(s);
        s.dice = s.dice.map((v, i) => (a.keep.includes(i) ? v : r.range(1, 6)));
        s.left--;
        s.msg = '';
        return s;
      }
      const val = scoreFor(s, seat, a.cat, s.dice);
      if (isYacht(s.dice) && s.sheet[seat][11] === 50) { s.bonus[seat] += 100; s.msg = 'Yacht bonus +100!'; }
      s.sheet[seat][a.cat] = val;
      s.last = [seat, a.cat];
      s.left = 3;
      s.turn = (s.turn + 1) % s.np;
      if (s.turn === 0) s.round++;
      return s;
    },
    result: (s) => {
      if (!over(s)) return null;
      const t = s.sheet.map((_, p) => total(s, p)), best = Math.max(...t);
      return { winners: t.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: t };
    },
    status: (s, seat) => (over(s) ? '' : seat !== s.turn ? s.msg : s.left === 3 ? 'Roll the dice' : s.left > 0 ? `Tap dice to keep, then roll (${s.left} left) — or score` : 'Choose a box to score'),
    bot: (s, seat, level: Level) => {
      if (s.left === 3) return rollAct([]);
      const now = bestCat(s, seat, s.dice);
      if (s.left > 0) {
        let best: number[] | null = null, bv = now.v + (level === 1 ? 0 : 2);
        const cands = level === 1 ? [R.pick(SUBSETS)] : SUBSETS;
        for (const keep of cands) {
          if (keep.length === 5) continue;
          const v = keepValue(s, seat, keep.map((i) => s.dice[i]), level);
          if (v > bv) { bv = v; best = keep; }
        }
        if (best) return rollAct(best);
      }
      return { k: 'score', cat: now.k, path: ['cat' + now.k] };
    },
  },
  sound: (a) => (a.k === 'roll' ? 'dice' : 'click'),
  scene: (s, ctx) => {
    const W = ctx.portrait ? 760 : 1180, colW = Math.min(130, (W - 380) / Math.max(1, s.np));
    const items: Item[] = [];
    // dice
    const dy = 40, dsz = 84;
    const dx0 = ctx.portrait ? 40 : 40;
    s.dice.forEach((v, i) => items.push({ k: 'die', id: 'd' + i, x: dx0 + i * (dsz + 18), y: dy, v, size: dsz, op: s.left === 3 ? 0.35 : 1 }));
    items.push({ k: 'text', x: dx0, y: dy + dsz + 40, t: s.left === 3 ? 'Roll to start your turn' : `Rolls left: ${s.left}`, size: 18, fill: C.muted, anchor: 'start' });
    // score card
    const tx = ctx.portrait ? 30 : 600, ty = ctx.portrait ? 220 : 30, rowH = 40;
    items.push({ k: 'rect', x: tx, y: ty, w: 230 + colW * s.np, h: rowH * 17 + 10, r: 10, fill: '#161b22', stroke: C.line });
    s.sheet.forEach((_, p) => items.push({ k: 'text', x: tx + 230 + colW * p + colW / 2, y: ty + 28, t: ctx.names[p].slice(0, 9), size: 16, fill: p === s.turn ? PCOL[p] : C.fg, weight: 800 }));
    const rowsY = (k: number) => ty + rowH + 6 + (k >= 6 ? k + 2 : k) * rowH;
    CATS.forEach((name, k) => {
      const y = rowsY(k);
      items.push({ k: 'rect', id: 'cat' + k, x: tx + 6, y: y, w: 220 + colW * s.np, h: rowH - 4, r: 6, fill: k % 2 ? '#0d1117' : '#11161d', hl: 'soft' });
      items.push({ k: 'text', x: tx + 18, y: y + 25, t: name, size: 16, fill: C.fg, anchor: 'start' });
      s.sheet.forEach((row, p) => {
        const v = row[k];
        const cx = tx + 230 + colW * p + colW / 2;
        if (v !== null) items.push({ k: 'text', x: cx, y: y + 25, t: String(v), size: 18, fill: s.last && s.last[0] === p && s.last[1] === k ? C.gold : C.fg, weight: 700 });
        else if (p === s.turn && s.left < 3 && ctx.seat === p) items.push({ k: 'text', x: cx, y: y + 25, t: String(scoreFor(s, p, k, s.dice)), size: 16, fill: '#58a6ff99' });
      });
    });
    const extra = [['Upper bonus', (p: number) => (upper(s, p) >= 63 ? '35' : `${upper(s, p)}/63`)], ['Total', (p: number) => String(total(s, p))]] as const;
    [6, 15].forEach((rowIdx, j) => {
      const y = ty + rowH + 6 + rowIdx * rowH + (j ? rowH : 0);
      items.push({ k: 'text', x: tx + 18, y: y + 25, t: extra[j][0], size: 16, fill: C.muted, anchor: 'start', weight: 800 });
      s.sheet.forEach((_, p) => items.push({ k: 'text', x: tx + 230 + colW * p + colW / 2, y: y + 25, t: extra[j][1](p), size: 17, fill: j ? C.gold : C.muted, weight: 800 }));
    });
    const H = ty + rowH * 17 + 30;
    return { w: Math.max(W, tx + 240 + colW * s.np), h: Math.max(H, 600), items };
  },
};
export default game;
