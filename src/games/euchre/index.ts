import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, rank, suit, SUITS, SUIT_NAMES, isRed } from '../../kits/cards';
import { table } from '../../kits/table';
import { follow, trickBot, winning, type Play, type TrickRules } from '../../kits/tricks';
import { C, CW, CH } from '../../core/scene';

interface S {
  seed: number; dealer: number; hands: number[][]; kitty: number[]; up: number;
  phase: 'order' | 'discard' | 'name' | 'play' | 'trick' | 'hand' | 'over';
  turn: number; passes: number; trump: number; maker: number; alone: boolean;
  trick: Play[]; won: number[]; score: number[]; target: number; last: number[] | null; winner: number; stick: boolean; handNo: number;
}

const sameColor = (a: number) => [3, 2, 1, 0][a]; // clubs<->spades, diamonds<->hearts
const isRight = (c: number, t: number) => rank(c) === 11 && suit(c) === t;
const isLeft = (c: number, t: number) => rank(c) === 11 && suit(c) === sameColor(t);
const rules = (t: number): TrickRules => ({
  suitOf: (c) => (isLeft(c, t) ? t : suit(c)),
  power: (c) => {
    if (isRight(c, t)) return 31;
    if (isLeft(c, t)) return 30;
    const r = rank(c) === 1 ? 14 : rank(c);
    return suit(c) === t ? 15 + r : r;
  },
});
const sortEuchre = (h: number[], t: number) => h.slice().sort((a, b) => {
  const R = rules(t < 0 ? 3 : t);
  const sa = R.suitOf!(a), sb = R.suitOf!(b);
  const oa = sa === t ? 9 : [3, 2, 0, 1].indexOf(sa), ob = sb === t ? 9 : [3, 2, 0, 1].indexOf(sb);
  return oa - ob || R.power!(a) - R.power!(b);
});

function deal(s: S) {
  const d = rng(s).shuffle(deck(1, 0, (c) => rank(c) === 1 || rank(c) >= 9));
  s.hands = [0, 1, 2, 3].map((i) => sortEuchre(d.slice(i * 5, i * 5 + 5), -1));
  s.kitty = d.slice(20);
  s.up = s.kitty[0];
  s.phase = 'order';
  s.turn = (s.dealer + 1) % 4;
  s.passes = 0;
  s.trump = -1;
  s.maker = -1;
  s.alone = false;
  s.trick = [];
  s.won = [0, 0, 0, 0];
}

const sitting = (s: S, p: number) => s.alone && p === (s.maker + 2) % 4;
const nextPlayer = (s: S, p: number) => { let q = (p + 1) % 4; if (sitting(s, q)) q = (q + 1) % 4; return q; };

function strength(h: number[], t: number) {
  const R = rules(t);
  let v = 0;
  for (const c of h) {
    if (R.suitOf!(c) === t) v += isRight(c, t) ? 3 : isLeft(c, t) ? 2.5 : rank(c) === 1 ? 2 : rank(c) === 13 ? 1.6 : 1.1;
    else if (rank(c) === 1) v += 0.9;
  }
  return v;
}

function startPlay(s: S) {
  s.phase = 'play';
  s.turn = nextPlayer(s, s.dealer);
  s.hands = s.hands.map((h) => sortEuchre(h, s.trump));
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
A fast partnership game with 24 cards (9 to Ace). First team to 10 points wins.

## Choosing trumps
- One card is turned face up. In turn, each player may **order it up** — making its suit trumps — or pass. The dealer then picks it up and discards a card.
- If everyone passes, each player may name a different suit as trumps. The dealer must choose if it comes back round.
- The team that chose trumps are the **makers**. A maker with a great hand can **go alone** without their partner.

## Cards
The Jack of trumps (right bower) is the highest card, then the other Jack of the same colour (left bower, which counts as a trump), then A K Q 10 9 of trumps.

## Scoring
Makers taking 3–4 tricks: 1 point. All 5: 2 points (4 when alone). If the makers take fewer than 3 they are **euchred** and the defenders score 2.`,
  options: [{ key: 'target', label: 'Play to', type: 'select', default: 10, choices: [{ value: 5, label: '5' }, { value: 10, label: '10' }] }],
  engine: {
    hidden: true,
    setup: (o) => {
      const s: S = { seed: o.seed, dealer: 3, hands: [], kitty: [], up: 0, phase: 'order', turn: 0, passes: 0, trump: -1, maker: -1, alone: false, trick: [], won: [], score: [0, 0], target: o.options.target || 10, last: null, winner: -1, stick: true, handNo: 1 };
      deal(s);
      return s;
    },
    toAct: (s) => (['order', 'discard', 'name', 'play'].includes(s.phase) ? [s.turn] : []),
    legal: (s, p) => {
      if (p !== s.turn) return [];
      if (s.phase === 'order') return [
        { k: 'order', path: ['@order'], label: p === s.dealer ? 'Pick it up' : 'Order up' },
        { k: 'order', alone: true, path: ['@alone'], label: 'Go alone' },
        { k: 'pass', path: ['@pass'], label: 'Pass' },
      ];
      if (s.phase === 'discard') return s.hands[p].map((c) => ({ k: 'discard', c, path: ['c' + c] }));
      if (s.phase === 'name') {
        const out: Action[] = [];
        for (let su = 0; su < 4; su++) if (su !== suit(s.up)) {
          out.push({ k: 'name', su, path: ['@n' + su], label: `${SUITS[su]} ${SUIT_NAMES[su]}` });
          out.push({ k: 'name', su, alone: true, path: ['@na' + su], label: `${SUITS[su]} alone` });
        }
        if (!(s.stick && p === s.dealer)) out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
        return out;
      }
      if (s.phase === 'play') return follow(s.hands[p], s.trick, rules(s.trump)).map((c) => ({ k: 'play', c, path: ['c' + c] }));
      return [];
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'order') {
        if (a.k === 'order') {
          s.trump = suit(s.up); s.maker = p; s.alone = !!a.alone;
          s.hands[s.dealer].push(s.up);
          s.phase = 'discard'; s.turn = s.dealer;
          if (sitting(s, s.dealer)) { s.hands[s.dealer] = s.hands[s.dealer].filter((c) => c !== s.up); startPlay(s); }
        } else {
          s.passes++;
          if (s.passes === 4) { s.phase = 'name'; s.passes = 0; }
          s.turn = (p + 1) % 4;
        }
      } else if (s.phase === 'discard') {
        s.hands[p] = s.hands[p].filter((c) => c !== a.c);
        startPlay(s);
      } else if (s.phase === 'name') {
        if (a.k === 'name') { s.trump = a.su; s.maker = p; s.alone = !!a.alone; startPlay(s); }
        else {
          s.passes++;
          s.turn = (p + 1) % 4;
          if (s.passes === 4) { s.dealer = (s.dealer + 1) % 4; deal(s); }
        }
      } else if (s.phase === 'play') {
        s.hands[p] = s.hands[p].filter((c) => c !== a.c);
        s.trick.push({ p, c: a.c });
        const n = s.alone ? 3 : 4;
        if (s.trick.length === n) { s.phase = 'trick'; s.winner = winning(s.trick, s.trump, rules(s.trump)).p; }
        else s.turn = nextPlayer(s, p);
      }
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'trick') {
        s.won[s.winner]++;
        s.turn = s.winner;
        s.trick = [];
        s.winner = -1;
        const left = s.hands.filter((_, i) => !sitting(s, i)).some((h) => h.length);
        if (!left) {
          const mt = s.maker % 2;
          const mk = s.won[mt] + s.won[mt + 2];
          const pts = [0, 0];
          if (mk >= 3) pts[mt] = mk === 5 ? (s.alone ? 4 : 2) : 1;
          else pts[1 - mt] = 2;
          s.last = pts;
          s.phase = 'hand';
        } else s.phase = 'play';
      } else if (s.phase === 'hand') {
        s.score = s.score.map((x, t) => x + s.last![t]);
        if (Math.max(...s.score) >= s.target) s.phase = 'over';
        else { s.dealer = (s.dealer + 1) % 4; s.handNo++; deal(s); }
      }
      return s;
    },
    pause: (s) => (s.phase === 'trick' ? 900 : 2600),
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)), kitty: [] }),
    result: (s) => {
      if (s.phase !== 'over') return null;
      const t = s.score[0] > s.score[1] ? 0 : 1;
      return { winners: [t, t + 2], text: `Final score ${s.score[0]} – ${s.score[1]}` };
    },
    status: (s, seat) => {
      if (s.turn !== seat) return '';
      if (s.phase === 'order') return `Make ${SUIT_NAMES[suit(s.up)]} trumps?`;
      if (s.phase === 'discard') return 'Discard one card';
      if (s.phase === 'name') return s.stick && seat === s.dealer && s.passes === 3 ? 'You must name trumps' : 'Name trumps or pass';
      return '';
    },
    bot: (s, p, level: Level) => {
      if (s.phase === 'order') {
        const h = p === s.dealer ? [...s.hands[p], s.up] : s.hands[p];
        const t = suit(s.up);
        let v = strength(h, t);
        if ((p + 2) % 4 === s.dealer) v += 0.7; // partner gets the card
        if ((p + 1) % 4 === s.dealer || (p + 3) % 4 === s.dealer) v -= 0.5;
        const need = level === 1 ? 6 + R.f() * 2 : 7.2;
        if (v >= 11.5 && level === 3) return { k: 'order', alone: true, path: ['@alone'], label: 'Go alone' };
        return v >= need ? { k: 'order', path: ['@order'], label: p === s.dealer ? 'Pick it up' : 'Order up' } : { k: 'pass', path: ['@pass'], label: 'Pass' };
      }
      if (s.phase === 'discard') {
        const R0 = rules(s.trump);
        const non = s.hands[p].filter((c) => R0.suitOf!(c) !== s.trump && rank(c) !== 1);
        const pool = non.length ? non : s.hands[p];
        const c = pool.slice().sort((a, b) => R0.power!(a) - R0.power!(b))[0];
        return { k: 'discard', c, path: ['c' + c] };
      }
      if (s.phase === 'name') {
        let best = -1, bv = -1;
        for (let su = 0; su < 4; su++) if (su !== suit(s.up)) { const v = strength(s.hands[p], su); if (v > bv) { bv = v; best = su; } }
        const forced = s.stick && p === s.dealer;
        if (bv >= 7 || forced) return { k: 'name', su: best, path: ['@n' + best], label: `${SUITS[best]} ${SUIT_NAMES[best]}` };
        return { k: 'pass', path: ['@pass'], label: 'Pass' };
      }
      const L = follow(s.hands[p], s.trick, rules(s.trump));
      const c = level === 1 && R.chance(0.3) ? R.pick(L) : trickBot({ legal: L, trick: s.trick, me: p, trump: s.trump, players: s.alone ? 3 : 4, partners: !s.alone, rules: rules(s.trump) });
      return { k: 'play', c, path: ['c' + c] };
    },
  },
  scene: (v: any, ctx) => {
    const me = ctx.seat;
    const us = me % 2;
    const tags = [0, 1, 2, 3].map((p) => (v.alone && p === (v.maker + 2) % 4 ? 'sitting out' : v.maker === p ? `maker · ${v.won[p]}` : v.phase === 'play' || v.phase === 'trick' ? String(v.won[p]) : ''));
    const legalCards = new Set(ctx.legal.filter((a) => a.k === 'play').map((a) => a.c));
    const t = table(ctx, {
      n: 4, viewer: me, hands: v.hands, trick: v.trick, tags, winner: v.winner, dealer: v.dealer,
      info: [`You ${v.score[us]} · Them ${v.score[1 - us]}`, v.trump >= 0 ? `Trumps: ${SUITS[v.trump]} ${SUIT_NAMES[v.trump]}` : 'Choosing trumps', `To ${v.target}`],
      dim: v.phase === 'play' && ctx.acting.includes(me) ? (c) => !legalCards.has(c) : undefined,
    });
    if (v.phase === 'order' || v.phase === 'name') {
      t.items.push({ k: 'card', id: 'c' + v.up, v: v.phase === 'order' ? v.up : null, x: t.g.cx - CW / 2, y: t.g.cy - CH / 2, z: 45 });
      if (v.phase === 'name') t.items.push({ k: 'text', x: t.g.cx, y: t.g.cy + CH / 2 + 30, t: `${SUITS[suit(v.up)]} turned down`, size: 18, fill: C.fg });
    }
    if (v.trump >= 0) t.items.push({ k: 'text', x: t.w - 30, y: 50, t: SUITS[v.trump], size: 52, anchor: 'end', fill: isRed(v.trump * 13) ? '#ff7b72' : '#e6edf3', font: 'sans' });
    const banner = v.phase === 'hand' && v.last ? (v.last[us] ? `Your team +${v.last[us]}` : `Their team +${v.last[1 - us]}`) : undefined;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
