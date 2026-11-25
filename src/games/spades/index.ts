import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, rankHi, sortHand, suit } from '../../kits/cards';
import { table } from '../../kits/table';
import { estimateTricks, follow, teamOf, trickBot, winning, type Play } from '../../kits/tricks';

interface S {
  seed: number; dealer: number; hands: number[][]; phase: 'bid' | 'play' | 'trick' | 'hand' | 'over';
  bids: (number | null)[]; turn: number; trick: Play[]; won: number[]; broken: boolean;
  score: number[]; bags: number[]; target: number; last: number[] | null; winner: number; handNo: number; nilOn: boolean;
}

function deal(s: S) {
  const d = rng(s).shuffle(deck());
  s.hands = [0, 1, 2, 3].map((i) => sortHand(d.slice(i * 13, i * 13 + 13)));
  s.bids = [null, null, null, null];
  s.won = [0, 0, 0, 0];
  s.trick = [];
  s.broken = false;
  s.phase = 'bid';
  s.turn = (s.dealer + 1) % 4;
}

function playable(s: S, p: number) {
  const h = s.hands[p];
  if (!s.trick.length) {
    const non = h.filter((c) => suit(c) !== 3);
    return s.broken || !non.length ? h : non;
  }
  return follow(h, s.trick);
}

function scoreHand(s: S) {
  const pts = [0, 0];
  for (const t of [0, 1]) {
    const ps = [t, t + 2];
    let contract = 0, tricks = 0, bags = 0;
    for (const p of ps) {
      if (s.bids[p] === 0) { pts[t] += s.won[p] === 0 ? 100 : -100; bags += s.won[p]; }
      else { contract += s.bids[p]!; tricks += s.won[p]; }
    }
    if (contract > 0) {
      if (tricks >= contract) { pts[t] += contract * 10 + (tricks - contract); bags += tricks - contract; }
      else pts[t] -= contract * 10;
    }
    s.bags[t] += bags;
    if (s.bags[t] >= 10) { pts[t] -= 100; s.bags[t] -= 10; }
  }
  return pts;
}

function botBid(h: number[], level: Level, nilOn: boolean): number {
  const est = estimateTricks(h, 3);
  const spades = h.filter((c) => suit(c) === 3);
  if (nilOn && level > 1 && est < 1.1 && !spades.some((c) => rankHi(c) > 10) && spades.length <= 3 && !h.some((c) => rankHi(c) === 14)) return 0;
  const b = Math.round(est + (level === 1 ? R.range(-1, 1) : 0));
  return Math.max(1, Math.min(13, b));
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
A partnership game: you and the player opposite against the other two. Make your team's bid and reach the target score first.

## Bidding
Each player bids how many tricks they expect to win (0–13). A bid of **Nil** (0) means you promise to win no tricks at all.

## Play
- The player left of the dealer leads. Follow suit if you can; spades are always trumps.
- Spades cannot be led until a spade has been played, unless you hold nothing else.

## Scoring
- Make your combined bid: 10 points per trick bid, plus 1 point for each extra trick (a "bag").
- Miss it: lose 10 points per trick bid.
- Every 10 bags costs 100 points.
- Nil: +100 if the bidder takes no tricks, −100 if they take any.`,
  options: [
    { key: 'target', label: 'Play to', type: 'select', default: 300, choices: [{ value: 200, label: '200' }, { value: 300, label: '300' }, { value: 500, label: '500' }] },
    { key: 'nil', label: 'Allow Nil bids', type: 'toggle', default: true },
  ],
  engine: {
    hidden: true,
    setup: (o) => {
      const s: S = { seed: o.seed, dealer: 3, hands: [], phase: 'bid', bids: [], turn: 0, trick: [], won: [], broken: false, score: [0, 0], bags: [0, 0], target: o.options.target || 300, last: null, winner: -1, handNo: 1, nilOn: o.options.nil !== false };
      deal(s);
      return s;
    },
    toAct: (s) => (s.phase === 'bid' || s.phase === 'play' ? [s.turn] : []),
    legal: (s, p) => {
      if (p !== s.turn) return [];
      if (s.phase === 'bid') return Array.from({ length: 14 }, (_, b) => b).filter((b) => b > 0 || s.nilOn).map((b) => ({ k: 'bid', b, path: ['@bid' + b], label: b === 0 ? 'Nil' : String(b) }));
      if (s.phase === 'play') return playable(s, p).map((c) => ({ k: 'play', c, path: ['c' + c] }));
      return [];
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'bid') {
        s.bids[p] = a.b;
        s.turn = (p + 1) % 4;
        if (s.bids.every((b) => b != null)) { s.phase = 'play'; s.turn = (s.dealer + 1) % 4; }
        return s;
      }
      s.hands[p] = s.hands[p].filter((c) => c !== a.c);
      s.trick.push({ p, c: a.c });
      if (suit(a.c) === 3) s.broken = true;
      if (s.trick.length === 4) { s.phase = 'trick'; s.winner = winning(s.trick, 3).p; }
      else s.turn = (p + 1) % 4;
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'trick') {
        s.won[s.winner]++;
        s.turn = s.winner;
        s.trick = [];
        s.winner = -1;
        if (s.hands.every((h) => !h.length)) { s.last = scoreHand(s); s.phase = 'hand'; }
        else s.phase = 'play';
      } else if (s.phase === 'hand') {
        s.score = s.score.map((x, t) => x + s.last![t]);
        const [a, b] = s.score;
        if ((a >= s.target || b >= s.target) && a !== b) s.phase = 'over';
        else if (a <= -200 || b <= -200) s.phase = 'over';
        else { s.dealer = (s.dealer + 1) % 4; s.handNo++; deal(s); }
      }
      return s;
    },
    pause: (s) => (s.phase === 'trick' ? 900 : 3000),
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)) }),
    result: (s) => {
      if (s.phase !== 'over') return null;
      const t = s.score[0] > s.score[1] ? 0 : 1;
      return { winners: [t, t + 2], scores: [s.score[0], s.score[1], s.score[0], s.score[1]], text: `Team score ${s.score[0]} – ${s.score[1]}` };
    },
    status: (s, seat) => (s.phase === 'bid' && s.turn === seat ? 'How many tricks will you take?' : s.phase === 'hand' ? 'Hand over' : ''),
    bot: (s, p, level) => {
      if (s.phase === 'bid') { const b = botBid(s.hands[p], level, s.nilOn); return { k: 'bid', b, path: ['@bid' + b], label: b === 0 ? 'Nil' : String(b) }; }
      const L = playable(s, p);
      if (level === 1 && R.chance(0.35)) { const c = R.pick(L); return { k: 'play', c, path: ['c' + c] }; }
      const team = teamOf(p);
      const need = [p, (p + 2) % 4].filter((x) => s.bids[x] !== 0).reduce((n, x) => n + (s.bids[x] || 0), 0);
      const have = [p, (p + 2) % 4].filter((x) => s.bids[x] !== 0).reduce((n, x) => n + s.won[x], 0);
      const nil = s.bids[p] === 0;
      const wantWin = !nil && (have < need || level < 3 || R.chance(0.3));
      const c = trickBot({ legal: L, trick: s.trick, me: p, trump: 3, players: 4, partners: true, wantWin });
      void team;
      return { k: 'play', c, path: ['c' + c] };
    },
  },
  scene: (v: any, ctx) => {
    const tags = [0, 1, 2, 3].map((p) => (v.bids[p] == null ? '' : `bid ${v.bids[p] === 0 ? 'Nil' : v.bids[p]} · ${v.won[p]}`));
    const legalCards = new Set(ctx.legal.filter((a) => a.k === 'play').map((a) => a.c));
    const me = ctx.seat;
    const us = teamOf(me);
    const t = table(ctx, {
      n: 4, viewer: me, hands: v.hands, trick: v.trick, tags, winner: v.winner, dealer: v.dealer,
      info: [`You ${v.score[us]} (${v.bags[us]} bags) · Them ${v.score[1 - us]} (${v.bags[1 - us]} bags)`, `Hand ${v.handNo} · to ${v.target}`, v.broken ? 'Spades broken' : ''],
      dim: v.phase === 'play' && ctx.acting.includes(me) ? (c) => !legalCards.has(c) : undefined,
    });
    const banner = v.phase === 'hand' && v.last ? `You ${v.last[us] >= 0 ? '+' : ''}${v.last[us]} · Them ${v.last[1 - us] >= 0 ? '+' : ''}${v.last[1 - us]}` : undefined;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
