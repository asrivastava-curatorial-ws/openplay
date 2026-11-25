import type { TurnGame, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, isRed, sortHand, suit, SUITS, SUIT_NAMES } from '../../kits/cards';
import { table } from '../../kits/table';
import { follow, trickBot, winning, type Play } from '../../kits/tricks';

interface S { seed: number; dealer: number; hands: number[][]; trump: number; turnUp: number; phase: 'play' | 'trick' | 'hand' | 'over'; turn: number; trick: Play[]; won: number[]; score: number[]; target: number; last: number[] | null; winner: number; handNo: number }

function deal(s: S) {
  const d = rng(s).shuffle(deck());
  s.hands = [0, 1, 2, 3].map((i) => d.slice(i * 13, i * 13 + 13));
  s.turnUp = s.hands[s.dealer][12]; // last card dealt goes to the dealer and sets trumps
  s.trump = suit(s.turnUp);
  s.hands = s.hands.map((h) => sortHand(h));
  s.phase = 'play';
  s.turn = (s.dealer + 1) % 4;
  s.trick = [];
  s.won = [0, 0, 0, 0];
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
The classic English partnership game. You and the player opposite try to win as many of the 13 tricks as possible.

## Play
- The dealer's last card is shown to everyone; its suit is trumps for the hand.
- The player left of the dealer leads. Follow suit if you can, otherwise play any card — a trump wins unless a higher trump is played.

## Scoring
The team that wins more than six tricks scores one point for every trick over six. The first team to the target (5 or 7) wins.`,
  options: [{ key: 'target', label: 'Play to', type: 'select', default: 5, choices: [{ value: 5, label: '5 (short)' }, { value: 7, label: '7 (long)' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { seed: o.seed, dealer: 3, hands: [], trump: 0, turnUp: 0, phase: 'play', turn: 0, trick: [], won: [], score: [0, 0], target: o.options.target || 5, last: null, winner: -1, handNo: 1 }; deal(s); return s; },
    toAct: (s) => (s.phase === 'play' ? [s.turn] : []),
    legal: (s, p) => (s.phase === 'play' && p === s.turn ? follow(s.hands[p], s.trick).map((c) => ({ k: 'play', c, path: ['c' + c] })) : []),
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      s.hands[p] = s.hands[p].filter((c) => c !== a.c);
      s.trick.push({ p, c: a.c });
      if (s.trick.length === 4) { s.phase = 'trick'; s.winner = winning(s.trick, s.trump).p; } else s.turn = (p + 1) % 4;
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'trick') {
        s.won[s.winner]++; s.turn = s.winner; s.trick = []; s.winner = -1;
        if (s.hands.every((h) => !h.length)) {
          const t0 = s.won[0] + s.won[2], t1 = s.won[1] + s.won[3];
          s.last = [Math.max(0, t0 - 6), Math.max(0, t1 - 6)];
          s.phase = 'hand';
        } else s.phase = 'play';
      } else if (s.phase === 'hand') {
        s.score = s.score.map((x, t) => x + s.last![t]);
        if (Math.max(...s.score) >= s.target) s.phase = 'over';
        else { s.dealer = (s.dealer + 1) % 4; s.handNo++; deal(s); }
      }
      return s;
    },
    pause: (s) => (s.phase === 'trick' ? 850 : 2600),
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)) }),
    result: (s) => (s.phase === 'over' ? { winners: s.score[0] > s.score[1] ? [0, 2] : [1, 3], text: `Final score ${s.score[0]} – ${s.score[1]}` } : null),
    bot: (s, p, level: Level) => {
      const L = follow(s.hands[p], s.trick);
      const c = level === 1 && R.chance(0.35) ? R.pick(L) : trickBot({ legal: L, trick: s.trick, me: p, trump: s.trump, players: 4, partners: true });
      return { k: 'play', c, path: ['c' + c] };
    },
  },
  scene: (v: any, ctx) => {
    const me = ctx.seat, us = me % 2;
    const legal = new Set(ctx.legal.map((a) => a.c));
    const t = table(ctx, {
      n: 4, viewer: me, hands: v.hands, trick: v.trick, winner: v.winner, dealer: v.dealer,
      tags: [0, 1, 2, 3].map((p) => String(v.won[p])),
      info: [`You ${v.score[us]} · Them ${v.score[1 - us]}`, `Trumps: ${SUITS[v.trump]} ${SUIT_NAMES[v.trump]}`, `Tricks: you ${v.won[us] + v.won[us + 2]} · them ${v.won[1 - us] + v.won[3 - us]}`],
      dim: ctx.acting.includes(me) ? (c) => !legal.has(c) : undefined,
    });
    t.items.push({ k: 'text', x: t.w - 30, y: 50, t: SUITS[v.trump], size: 52, anchor: 'end', fill: isRed(v.trump * 13) ? '#ff7b72' : '#e6edf3', font: 'sans' });
    const banner = v.phase === 'hand' && v.last ? (v.last[us] ? `Your team +${v.last[us]}` : v.last[1 - us] ? `Their team +${v.last[1 - us]}` : 'No score this hand') : undefined;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
