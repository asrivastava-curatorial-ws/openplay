import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, rank, rankHi, sortHand, suit, SUITS, SUIT_NAMES, isRed } from '../../kits/cards';
import { table } from '../../kits/table';
import { trickBot, winning, type Play } from '../../kits/tricks';

interface S {
  seed: number; n: number; dealer: number; hands: number[][]; phase: 'bid' | 'play' | 'trick' | 'hand' | 'over';
  turn: number; bid: number; bidder: number; bids: (number | null)[]; trump: number; trick: Play[];
  taken: number[][]; played: { p: number; c: number }[]; score: number[]; target: number; last: { pts: number[]; text: string } | null; winner: number; handNo: number;
}
const GAMEPTS = (c: number) => ({ 10: 10, 1: 4, 13: 3, 12: 2, 11: 1 } as Record<number, number>)[rank(c)] || 0;

function deal(s: S) {
  const d = rng(s).shuffle(deck());
  s.hands = Array.from({ length: s.n }, (_, i) => sortHand(d.slice(i * 6, i * 6 + 6)));
  s.phase = 'bid'; s.turn = (s.dealer + 1) % s.n; s.bid = 0; s.bidder = -1; s.bids = Array(s.n).fill(null);
  s.trump = -1; s.trick = []; s.taken = Array.from({ length: s.n }, () => []); s.played = [];
}

function legalPitch(s: S, p: number) {
  const h = s.hands[p];
  if (!s.trick.length) return h;
  const led = suit(s.trick[0].c);
  const fol = h.filter((c) => suit(c) === led);
  if (led === s.trump) return fol.length ? fol : h;
  if (!fol.length) return h;
  return h.filter((c) => suit(c) === led || suit(c) === s.trump);
}

function scoreHand(s: S) {
  const pts = Array(s.n).fill(0);
  const tr = s.played.filter((x) => suit(x.c) === s.trump);
  const parts: string[] = [];
  if (tr.length) {
    const hi = tr.reduce((a, b) => (rankHi(b.c) > rankHi(a.c) ? b : a));
    const lo = tr.reduce((a, b) => (rankHi(b.c) < rankHi(a.c) ? b : a));
    pts[hi.p]++; pts[lo.p]++;
    parts.push(`High: P${hi.p}`, `Low: P${lo.p}`);
    const jackOwner = s.taken.findIndex((t) => t.some((c) => suit(c) === s.trump && rank(c) === 11));
    if (jackOwner >= 0) pts[jackOwner]++;
  }
  const gp = s.taken.map((t) => t.reduce((n, c) => n + GAMEPTS(c), 0));
  const top = Math.max(...gp);
  if (gp.filter((x) => x === top).length === 1) pts[gp.indexOf(top)]++;
  const res = pts.slice();
  if (pts[s.bidder] < s.bid) res[s.bidder] = -s.bid;
  return { pts: res, text: parts.join(' ') };
}

function suitValue(h: number[], su: number) {
  const cs = h.filter((c) => suit(c) === su);
  let v = 0;
  if (cs.some((c) => rank(c) === 1)) v += 1; else if (cs.some((c) => rank(c) === 13)) v += 0.55;
  if (cs.some((c) => rankHi(c) <= 3)) v += 0.8;
  if (cs.some((c) => rank(c) === 11)) v += cs.length >= 3 ? 0.8 : 0.45;
  v += h.filter((c) => rank(c) === 10 || rank(c) === 1).length * 0.15 + cs.length * 0.18;
  return v;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Auction Pitch for 2–4 players, each for themselves. First to the target score wins.

## Bidding
Each player gets six cards and bids once: 2, 3 or 4 points, or passes. If everyone passes, the dealer must bid 2. The highest bidder is the **pitcher**.

## Play
- The pitcher leads; the suit of that first card becomes trumps.
- You may always play a trump. Otherwise follow suit if you can; if you can't, play anything. When trumps are led you must follow with a trump if you have one.

## Points (one each)
- **High** — whoever plays the highest trump. **Low** — whoever plays the lowest trump.
- **Jack** — whoever wins the trick with the Jack of trumps (if it was dealt).
- **Game** — most card points in tricks won (10 = 10, A = 4, K = 3, Q = 2, J = 1).
The pitcher must make the bid or loses that many points.`,
  options: [{ key: 'target', label: 'Play to', type: 'select', default: 11, choices: [{ value: 7, label: '7' }, { value: 11, label: '11' }, { value: 15, label: '15' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { seed: o.seed, n: o.players, dealer: o.players - 1, hands: [], phase: 'bid', turn: 0, bid: 0, bidder: -1, bids: [], trump: -1, trick: [], taken: [], played: [], score: Array(o.players).fill(0), target: o.options.target || 11, last: null, winner: -1, handNo: 1 }; deal(s); return s; },
    toAct: (s) => (s.phase === 'bid' || s.phase === 'play' ? [s.turn] : []),
    legal: (s, p) => {
      if (p !== s.turn) return [];
      if (s.phase === 'bid') {
        const out: Action[] = [];
        for (let b = Math.max(2, s.bid + 1); b <= 4; b++) out.push({ k: 'bid', b, path: ['@b' + b], label: `Bid ${b}` });
        const forced = p === s.dealer && s.bidder < 0;
        if (!forced) out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
        return out;
      }
      if (s.phase === 'play') return legalPitch(s, p).map((c) => ({ k: 'play', c, path: ['c' + c] }));
      return [];
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'bid') {
        if (a.k === 'bid') { s.bid = a.b; s.bidder = p; }
        s.bids[p] = a.k === 'bid' ? a.b : 0;
        if (p === s.dealer || s.bid === 4) { s.phase = 'play'; s.turn = s.bidder; }
        else s.turn = (p + 1) % s.n;
        return s;
      }
      s.hands[p] = s.hands[p].filter((c) => c !== a.c);
      if (s.trump < 0) s.trump = suit(a.c);
      s.trick.push({ p, c: a.c });
      s.played.push({ p, c: a.c });
      if (s.trick.length === s.n) { s.phase = 'trick'; s.winner = winning(s.trick, s.trump).p; } else s.turn = (p + 1) % s.n;
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'trick') {
        s.taken[s.winner].push(...s.trick.map((t) => t.c)); s.turn = s.winner; s.trick = []; s.winner = -1;
        if (s.hands.every((h) => !h.length)) { s.last = scoreHand(s); s.phase = 'hand'; } else s.phase = 'play';
      } else if (s.phase === 'hand') {
        s.score = s.score.map((x, i) => x + s.last!.pts[i]);
        const top = Math.max(...s.score);
        if (top >= s.target) s.phase = 'over';
        else { s.dealer = (s.dealer + 1) % s.n; s.handNo++; deal(s); }
      }
      return s;
    },
    pause: (s) => (s.phase === 'trick' ? 850 : 2800),
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)) }),
    result: (s) => {
      if (s.phase !== 'over') return null;
      const top = Math.max(...s.score);
      let winners = s.score.map((x, i) => (x === top ? i : -1)).filter((i) => i >= 0);
      if (winners.length > 1 && winners.includes(s.bidder)) winners = [s.bidder];
      return { winners, scores: s.score };
    },
    status: (s, seat) => (s.turn === seat && s.phase === 'bid' ? (seat === s.dealer && s.bidder < 0 ? 'Everyone passed — you must bid' : 'Bid or pass') : s.turn === seat && s.phase === 'play' && s.trump < 0 ? 'Lead a card — its suit becomes trumps' : ''),
    bot: (s, p, level: Level) => {
      if (s.phase === 'bid') {
        const best = Math.max(...[0, 1, 2, 3].map((su) => suitValue(s.hands[p], su)));
        const want = Math.floor(best + (level === 1 ? R.f() - 0.5 : 0.25));
        const min = Math.max(2, s.bid + 1);
        if (want >= min && min <= 4) return { k: 'bid', b: min, path: ['@b' + min], label: `Bid ${min}` };
        if (p === s.dealer && s.bidder < 0) return { k: 'bid', b: 2, path: ['@b2'], label: 'Bid 2' };
        return { k: 'pass', path: ['@pass'], label: 'Pass' };
      }
      const L = legalPitch(s, p);
      if (s.trump < 0) {
        let su = 0, bv = -1;
        for (let x = 0; x < 4; x++) { const v = suitValue(s.hands[p], x); if (v > bv) { bv = v; su = x; } }
        const cs = L.filter((c) => suit(c) === su).sort((a, b) => rankHi(b) - rankHi(a));
        const c = cs[0] ?? L[0];
        return { k: 'play', c, path: ['c' + c] };
      }
      const c = level === 1 && R.chance(0.3) ? R.pick(L) : trickBot({ legal: L, trick: s.trick, me: p, trump: s.trump, players: s.n, partners: false });
      return { k: 'play', c, path: ['c' + c] };
    },
  },
  scene: (v: any, ctx) => {
    const me = ctx.seat;
    const legalCards = new Set(ctx.legal.filter((a) => a.k === 'play').map((a) => a.c));
    const tags = v.score.map((x: number, i: number) => `${x}` + (v.bidder === i ? ` · bid ${v.bid}` : v.phase === 'bid' && v.bids[i] === 0 ? ' · pass' : ''));
    const t = table(ctx, {
      n: v.n, viewer: me, hands: v.hands, trick: v.trick, tags, winner: v.winner, dealer: v.dealer,
      info: [`Pitch · to ${v.target}`, v.trump >= 0 ? `Trumps ${SUITS[v.trump]} ${SUIT_NAMES[v.trump]}` : v.bid ? `High bid ${v.bid}` : 'Bidding', `Hand ${v.handNo}`],
      dim: v.phase === 'play' && ctx.acting.includes(me) ? (c) => !legalCards.has(c) : undefined,
    });
    if (v.trump >= 0) t.items.push({ k: 'text', x: t.w - 30, y: 50, t: SUITS[v.trump], size: 52, anchor: 'end', fill: isRed(v.trump * 13) ? '#ff7b72' : '#e6edf3', font: 'sans' });
    const banner = v.phase === 'hand' && v.last ? v.last.pts.map((x: number, i: number) => `${ctx.names[i]} ${x >= 0 ? '+' : ''}${x}`).join('  ') : undefined;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
