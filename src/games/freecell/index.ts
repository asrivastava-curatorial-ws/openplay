import type { TurnGame, Action } from '../../core/types';
import { CH, type Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { isRed, make, rank, suit, SUITS } from '../../kits/cards';
import { colX, felt, fitStep, infoText, slot, widthFor } from '../../kits/solitaire';

interface S { seed: number; deal: number; t: number[][]; cells: (number | null)[]; f: number[][]; moves: number }
const top = <T,>(a: T[]) => a[a.length - 1];

/** the classic Microsoft FreeCell deal for game numbers 1–32000 */
function msDeal(n: number): number[][] {
  let seed = n;
  const cards = Array.from({ length: 52 }, (_, i) => 51 - i);
  for (let i = 0; i < 52; i++) {
    seed = (seed * 214013 + 2531011) & 0x7fffffff;
    const r = seed >> 16;
    const j = 51 - (r % (52 - i));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const cols: number[][] = Array.from({ length: 8 }, () => []);
  // MS numbering: rank = c >> 2 (0 = Ace), suit = c & 3 in order clubs, diamonds, hearts, spades
  cards.forEach((c, k) => cols[k % 8].push(make(c & 3, (c >> 2) + 1)));
  return cols;
}

const fsuit = (c: number) => suit(c);
function canFound(c: number, s: S) {
  const f = s.f[fsuit(c)];
  return f.length === rank(c) - 1;
}
function canStack(c: number, on: number | undefined) {
  return on == null || (isRed(on) !== isRed(c) && rank(on) === rank(c) + 1);
}
function runLen(col: number[]) {
  let n = col.length ? 1 : 0;
  for (let i = col.length - 1; i > 0; i--) {
    if (isRed(col[i]) !== isRed(col[i - 1]) && rank(col[i - 1]) === rank(col[i]) + 1) n++;
    else break;
  }
  return n;
}
function capacity(s: S, toEmpty: boolean) {
  const free = s.cells.filter((x) => x == null).length;
  const empty = s.t.filter((c) => !c.length).length - (toEmpty ? 1 : 0);
  return (free + 1) * Math.pow(2, Math.max(0, empty));
}

function moves(s: S): Action[] {
  const out: Action[] = [];
  const srcs: { from: string; cards: number[] }[] = [];
  s.t.forEach((col, i) => {
    const n = runLen(col);
    for (let k = 1; k <= n; k++) srcs.push({ from: 't' + i, cards: col.slice(col.length - k) });
  });
  s.cells.forEach((c, i) => c != null && srcs.push({ from: 'x' + i, cards: [c] }));
  for (const src of srcs) {
    const c = src.cards[0];
    if (src.cards.length === 1 && canFound(c, s)) out.push({ k: 'mv', from: src.from, n: 1, to: 'f' + fsuit(c), path: ['c' + c, 'f' + fsuit(c)], auto: true });
    if (src.cards.length === 1 && src.from[0] === 't') {
      const fc = s.cells.findIndex((x) => x == null);
      if (fc >= 0) out.push({ k: 'mv', from: src.from, n: 1, to: 'x' + fc, path: ['c' + c, 'cells'] });
    }
    s.t.forEach((col, i) => {
      if ('t' + i === src.from) return;
      if (!canStack(c, top(col))) return;
      if (src.cards.length > capacity(s, !col.length)) return;
      if (!col.length && src.from[0] === 't' && src.cards.length === s.t[+src.from.slice(1)].length) return;
      out.push({ k: 'mv', from: src.from, n: src.cards.length, to: 't' + i, path: ['c' + c, 't' + i] });
    });
  }
  return out;
}

function take(s: S, from: string, n: number) {
  const i = +from.slice(1);
  if (from[0] === 'x') { const c = s.cells[i]!; s.cells[i] = null; return [c]; }
  return s.t[i].splice(s.t[i].length - n, n);
}

/** move cards no longer needed on the tableau to the foundations automatically */
function autoplay(s: S) {
  let again = true;
  while (again) {
    again = false;
    const lowRed = Math.min(s.f[1].length, s.f[2].length), lowBlack = Math.min(s.f[0].length, s.f[3].length);
    const safe = (c: number) => rank(c) <= 2 || rank(c) <= (isRed(c) ? lowBlack : lowRed) + 1;
    for (let i = 0; i < 8; i++) { const c = top(s.t[i]); if (c != null && canFound(c, s) && safe(c)) { s.f[fsuit(c)].push(s.t[i].pop()!); again = true; } }
    for (let i = 0; i < 4; i++) { const c = s.cells[i]; if (c != null && canFound(c, s) && safe(c)) { s.f[fsuit(c)].push(c); s.cells[i] = null; again = true; } }
  }
}

const won = (s: S) => s.f.every((f) => f.length === 13);

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Move every card to the four foundations, building each suit from Ace to King.

## Play
- All cards are dealt face up. Build columns down in alternating colours.
- The four free cells at the top-left each hold one card.
- You can move a stack at once if there are enough free cells and empty columns to do it one card at a time.
- Any card can go into an empty column.
- Cards that are no longer needed move to the foundations automatically.

Deals are numbered 1–32000 like the classic version, so you can replay a deal or share its number.`,
  options: [{ key: 'deal', label: 'Deal number (0 = random)', type: 'number', default: 0, min: 0, max: 32000 }],
  engine: {
    setup: (o) => {
      const r = rng({ seed: o.seed });
      const deal = o.options.deal > 0 ? Math.min(32000, o.options.deal | 0) : 1 + r.int(32000);
      const s: S = { seed: o.seed, deal, t: msDeal(deal), cells: [null, null, null, null], f: [[], [], [], []], moves: 0 };
      autoplay(s);
      return s;
    },
    toAct: (s) => (won(s) ? [] : [0]),
    legal: (s) => moves(s),
    apply: (s0, a) => {
      const s: S = structuredClone(s0);
      s.moves++;
      const cards = take(s, a.from, a.n);
      const i = +a.to.slice(1);
      if (a.to[0] === 'f') s.f[i].push(...cards);
      else if (a.to[0] === 'x') s.cells[i] = cards[0];
      else s.t[i].push(...cards);
      autoplay(s);
      return s;
    },
    result: (s) => (won(s) ? { winners: [0], scores: [s.moves], low: true, text: `Deal #${s.deal} solved in ${s.moves} moves` } : !moves(s).length ? { winners: [], text: `No more moves in deal #${s.deal}.` } : null),
    status: (s) => `Deal #${s.deal} · ${s.moves} moves`,
    bot: (s) => {
      const L = moves(s);
      const v = (a: Action) => {
        if (a.to[0] === 'f') return 100;
        let x = 0;
        const src = a.from[0] === 't' ? s.t[+a.from.slice(1)] : null;
        if (src && src.length === a.n) x += 20;
        if (a.to[0] === 't' && s.t[+a.to.slice(1)].length) x += 30 + a.n;
        if (a.to[0] === 'x') x -= 10;
        if (a.from[0] === 'x') x += 15;
        if (src) { const under = src[src.length - a.n - 1]; if (under != null && rank(under) <= 3) x += 25; }
        return x;
      };
      return L.slice().sort((a, b) => v(b) - v(a))[0];
    },
  },
  scene: (s, ctx) => {
    const W = widthFor(8), H = ctx.portrait ? 1400 : 840;
    const items: Item[] = [];
    const y0 = 24;
    items.push({ k: 'rect', id: 'cells', x: colX(0) - 6, y: y0 - 6, w: colX(3) - colX(0) + 112, h: CH + 12, r: 10, fill: 'rgba(0,0,0,.12)', hl: 'soft' });
    s.cells.forEach((c, i) => {
      items.push(...slot('x' + i, colX(i), y0, '', { tgt: 'cells' } as any));
      if (c != null) items.push({ k: 'card', id: 'c' + c, v: c, x: colX(i), y: y0, tgt: 'cells', z: 3 });
    });
    s.f.forEach((f, i) => {
      items.push(...slot('f' + i, colX(4 + i), y0, SUITS[i]));
      f.forEach((c, j) => items.push({ k: 'card', id: 'c' + c, v: c, x: colX(4 + i), y: y0, tgt: 'f' + i, top: j === f.length - 1, z: 3 }));
    });
    const ty = y0 + CH + 30;
    const up = fitStep(Math.max(...s.t.map((c) => c.length)) + 1, H - ty - 24, 36, 14);
    s.t.forEach((col, i) => {
      items.push(...slot('t' + i, colX(i), ty));
      col.forEach((c, j) => items.push({ k: 'card', id: 'c' + c, v: c, x: colX(i), y: ty + j * up, tgt: 't' + i, top: j === col.length - 1, drag: col.slice(j + 1).map((d) => 'c' + d), z: 5 + j }));
    });
    items.push(infoText(W - 22, H - 12, `Deal #${s.deal}`, 'end'));
    return { w: W, h: H, bg: felt(ctx.settings), items };
  },
};
export default game;
