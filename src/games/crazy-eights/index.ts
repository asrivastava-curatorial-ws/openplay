import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, rank, sortHand, suit, SUITS, SUIT_NAMES } from '../../kits/cards';
import { table } from '../../kits/table';
import { C, CW, CH } from '../../core/scene';

interface S { seed: number; n: number; hands: number[][]; stock: number[]; pile: number[]; suit: number; turn: number; drew: number; score: number[]; target: number; phase: 'play' | 'round' | 'over'; roundWinner: number; last: number[] | null }
const top = <T,>(a: T[]) => a[a.length - 1];
const val = (c: number) => (rank(c) === 8 ? 50 : rank(c) >= 11 ? 10 : rank(c));

function deal(s: S) {
  const d = rng(s).shuffle(deck());
  const k = s.n === 2 ? 7 : 5;
  s.hands = Array.from({ length: s.n }, (_, i) => sortHand(d.slice(i * k, i * k + k)));
  s.stock = d.slice(s.n * k);
  // the first up-card may not be an eight
  let i = s.stock.findIndex((c) => rank(c) !== 8);
  s.pile = [s.stock.splice(i, 1)[0]];
  s.suit = suit(top(s.pile));
  s.drew = 0;
  s.phase = 'play';
}

const canPlay = (s: S, c: number) => rank(c) === 8 || suit(c) === s.suit || rank(c) === rank(top(s.pile));

function acts(s: S, p: number): Action[] {
  const out: Action[] = [];
  for (const c of s.hands[p]) {
    if (!canPlay(s, c)) continue;
    if (rank(c) === 8) for (let su = 0; su < 4; su++) out.push({ k: 'play', c, su, path: ['c' + c, '@s' + su], label: `${SUITS[su]} ${SUIT_NAMES[su]}` });
    else out.push({ k: 'play', c, path: ['c' + c] });
  }
  if (s.stock.length || s.pile.length > 1) out.push({ k: 'draw', path: ['stock'] });
  if (!s.stock.length && s.pile.length <= 1 && !out.length) out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
  else if (s.drew >= 3 && !out.some((a) => a.k === 'play')) out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
  return out;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to get rid of all your cards.

## Play
- Play a card that matches the top of the pile by **suit** or **rank**.
- **Eights are wild:** play one any time and choose the next suit.
- If you can't (or don't want to) play, draw from the stock. After three draws you may pass.

## Scoring
The winner of a round scores the cards left in the other hands: eights 50, picture cards 10, aces 1, other cards their number. Play a single round or race to 100.`,
  options: [{ key: 'target', label: 'Game', type: 'select', default: 0, choices: [{ value: 0, label: 'Single round' }, { value: 100, label: 'First to 100' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { seed: o.seed, n: o.players, hands: [], stock: [], pile: [], suit: 0, turn: 0, drew: 0, score: Array(o.players).fill(0), target: o.options.target || 0, phase: 'play', roundWinner: -1, last: null }; deal(s); return s; },
    toAct: (s) => (s.phase === 'play' ? [s.turn] : []),
    legal: (s, p) => (s.phase === 'play' && p === s.turn ? acts(s, p) : []),
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'draw') {
        if (!s.stock.length) { const keep = s.pile.pop()!; s.stock = rng(s).shuffle(s.pile); s.pile = [keep]; }
        s.hands[p] = sortHand([...s.hands[p], s.stock.pop()!]);
        s.drew++;
        return s;
      }
      if (a.k === 'play') {
        s.hands[p] = s.hands[p].filter((c) => c !== a.c);
        s.pile.push(a.c);
        s.suit = rank(a.c) === 8 ? a.su : suit(a.c);
        if (!s.hands[p].length) {
          const pts = s.hands.reduce((n, h) => n + h.reduce((m, c) => m + val(c), 0), 0);
          s.last = s.score.map((_, i) => (i === p ? pts : 0));
          s.score[p] += pts;
          s.roundWinner = p;
          s.phase = !s.target || s.score[p] >= s.target ? 'over' : 'round';
          return s;
        }
      }
      s.drew = 0;
      s.turn = (p + 1) % s.n;
      return s;
    },
    advance: (s0) => { const s: S = structuredClone(s0); s.turn = (s.roundWinner + 1) % s.n; deal(s); return s; },
    pause: () => 2600,
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)), stock: s.stock.length }),
    result: (s) => (s.phase === 'over' ? { winners: [s.roundWinner], scores: s.target ? s.score : undefined } : null),
    status: (s, seat) => (s.turn === seat && s.phase === 'play' ? `Match ${SUITS[s.suit]} or ${rank(top(s.pile)) === 1 ? 'A' : rank(top(s.pile))}` : ''),
    bot: (s, p, level: Level) => {
      const L = acts(s, p);
      const plays = L.filter((a) => a.k === 'play');
      if (!plays.length) return L.find((a) => a.k === 'draw') || L[0];
      if (level === 1) return R.pick(plays);
      const h = s.hands[p];
      const count = (su: number) => h.filter((c) => suit(c) === su && rank(c) !== 8).length;
      const nonEight = plays.filter((a) => rank(a.c) !== 8);
      const pool = nonEight.length ? nonEight : plays;
      // play high-value cards first; for eights pick the suit we hold most of
      const best = pool.slice().sort((a, b) => val(b.c) - val(a.c) || count(suit(b.c)) - count(suit(a.c)))[0];
      if (rank(best.c) === 8) {
        const su = [0, 1, 2, 3].sort((a, b) => count(b) - count(a))[0];
        return plays.find((a) => a.c === best.c && a.su === su) || best;
      }
      const opp = Math.min(...s.hands.map((x, i) => (i === p ? 99 : x.length)));
      if (level === 3 && opp <= 2) { const eight = plays.find((a) => rank(a.c) === 8); if (eight && h.length <= 2) return eight; }
      return best;
    },
  },
  scene: (v: any, ctx) => {
    const t = table(ctx, { n: v.n, viewer: ctx.seat, hands: v.hands, tags: v.target ? v.score.map(String) : undefined, info: [`Crazy Eights${v.target ? ` · to ${v.target}` : ''}`, `Suit to match: ${SUITS[v.suit]} ${SUIT_NAMES[v.suit]}`] });
    const cx = t.g.cx, cy = t.g.cy;
    t.items.push({ k: 'rect', id: 'stock', x: cx - CW - 30, y: cy - CH / 2, w: CW, h: CH, r: 8, fill: 'rgba(0,0,0,.18)', stroke: 'rgba(255,255,255,.3)', dash: '6 5' });
    for (let i = 0; i < Math.min(v.stock, 6); i++) t.items.push({ k: 'card', id: 'st' + i, v: null, x: cx - CW - 30 - i, y: cy - CH / 2 - i, tgt: 'stock', top: i === Math.min(v.stock, 6) - 1 });
    t.items.push({ k: 'text', x: cx - CW / 2 - 30, y: cy + CH / 2 + 26, t: `${v.stock} left`, size: 16, fill: C.fg, op: 0.8 });
    v.pile.slice(-4).forEach((c: number, i: number, arr: number[]) => t.items.push({ k: 'card', id: 'c' + c, v: c, x: cx + 30 + i * 3, y: cy - CH / 2 + i * 2, rot: (i - arr.length + 1) * 6, z: 40 + i }));
    t.items.push({ k: 'text', x: cx + 30 + CW / 2, y: cy + CH / 2 + 34, t: SUITS[v.suit], size: 40, fill: v.suit === 1 || v.suit === 2 ? '#ff7b72' : '#e6edf3', font: 'sans' });
    const banner = v.phase === 'round' && v.last ? `${ctx.names[v.roundWinner]} wins the round +${v.last[v.roundWinner]}` : undefined;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
