import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { combos } from '../../core/util';
import { deck, rank, rankHi, sortHand, suit, make } from '../../kits/cards';
import { table } from '../../kits/table';

const QS = make(3, 12);
const TWO_C = make(0, 2);
const DIRS = ['left', 'right', 'across', 'none'];

interface S {
  seed: number; hands: number[][]; round: number; phase: 'pass' | 'play' | 'trick' | 'round' | 'over';
  pass: (number[] | null)[]; trick: { p: number; c: number }[]; turn: number; taken: number[][];
  broken: boolean; scores: number[]; roundPts: number[]; target: number; first: boolean; winner: number; moonMode: string;
}

const pts = (c: number) => (suit(c) === 2 ? 1 : c === QS ? 13 : 0);
const passDir = (r: number) => r % 4;
const passTo = (p: number, r: number) => [(p + 1) % 4, (p + 3) % 4, (p + 2) % 4, p][passDir(r)];

function deal(s: S) {
  const d = rng(s).shuffle(deck());
  s.hands = [0, 1, 2, 3].map((i) => sortHand(d.slice(i * 13, i * 13 + 13)));
  s.taken = [[], [], [], []];
  s.trick = [];
  s.broken = false;
  s.first = true;
  s.pass = [null, null, null, null];
  if (passDir(s.round) === 3) startPlay(s);
  else s.phase = 'pass';
}
function startPlay(s: S) {
  s.phase = 'play';
  s.turn = s.hands.findIndex((h) => h.includes(TWO_C));
}

function playable(s: S, p: number): number[] {
  const h = s.hands[p];
  if (s.first && !s.trick.length) return h.includes(TWO_C) ? [TWO_C] : h;
  if (!s.trick.length) {
    const nonH = h.filter((c) => suit(c) !== 2);
    return s.broken || !nonH.length ? h : nonH;
  }
  const led = suit(s.trick[0].c);
  const follow = h.filter((c) => suit(c) === led);
  if (follow.length) return follow;
  if (s.first) {
    const clean = h.filter((c) => !pts(c));
    if (clean.length) return clean;
  }
  return h;
}

function trickWinner(t: { p: number; c: number }[]) {
  const led = suit(t[0].c);
  let w = t[0];
  for (const x of t) if (suit(x.c) === led && rankHi(x.c) > rankHi(w.c)) w = x;
  return w.p;
}

function passChoice(h: number[]): number[] {
  const spades = h.filter((c) => suit(c) === 3).length;
  const bySuit = [0, 1, 2, 3].map((su) => h.filter((c) => suit(c) === su).length);
  const danger = (c: number) => {
    let d = rankHi(c);
    if (c === QS) d += spades >= 5 ? -10 : 60;
    if (suit(c) === 3 && rankHi(c) > 12) d += spades >= 5 ? 0 : 40;
    if (suit(c) === 2) d += 6;
    if (suit(c) !== 3 && bySuit[suit(c)] <= 2) d += 8; // help make a void
    return d;
  };
  return h.slice().sort((a, b) => danger(b) - danger(a)).slice(0, 3);
}

function choosePlay(s: S, p: number, level: Level): number {
  const L = playable(s, p);
  if (level === 1 || L.length === 1) return level === 1 ? R.pick(L) : L[0];
  const played = new Set<number>(s.taken.flat());
  const qsOut = played.has(QS) || s.trick.some((t) => t.c === QS);
  const hand = s.hands[p];
  if (!s.trick.length) {
    // lead: low card of a safe suit; flush spades if we don't hold the dangerous ones
    const holdsDanger = hand.includes(QS) || (!qsOut && hand.some((c) => suit(c) === 3 && rankHi(c) > 12));
    const cand = L.filter((c) => !(suit(c) === 3 && holdsDanger)).filter((c) => !(suit(c) === 2 && !s.broken));
    const pool = cand.length ? cand : L;
    if (level === 3 && !holdsDanger && !qsOut) {
      const lowSpade = pool.filter((c) => suit(c) === 3 && rankHi(c) < 12).sort((a, b) => rankHi(a) - rankHi(b))[0];
      if (lowSpade != null) return lowSpade;
    }
    return pool.slice().sort((a, b) => rankHi(a) - rankHi(b))[0];
  }
  const led = suit(s.trick[0].c);
  const win = s.trick.reduce((w, t) => (suit(t.c) === led && rankHi(t.c) > rankHi(w.c) ? t : w), s.trick[0]);
  const trickPts = s.trick.reduce((n, t) => n + pts(t.c), 0);
  const last = s.trick.length === 3;
  if (suit(L[0]) === led) {
    if (led === 3 && L.includes(QS) && s.trick.some((t) => suit(t.c) === 3 && rankHi(t.c) > 12)) return QS;
    const under = L.filter((c) => rankHi(c) < rankHi(win.c)).sort((a, b) => rankHi(b) - rankHi(a));
    if (under.length && (trickPts > 0 || !last)) {
      const safe = under.filter((c) => c !== QS);
      return safe.length ? safe[0] : under[0];
    }
    const sorted = L.slice().sort((a, b) => rankHi(a) - rankHi(b));
    if (last && trickPts === 0) return sorted.filter((c) => c !== QS).pop() ?? sorted[0];
    if (!last && led === 3 && !qsOut) return sorted.filter((c) => c !== QS)[0] ?? sorted[0];
    return sorted.filter((c) => c !== QS).pop() ?? sorted[sorted.length - 1];
  }
  // void: dump danger
  if (L.includes(QS)) return QS;
  if (!qsOut) {
    const hiSp = L.filter((c) => suit(c) === 3 && rankHi(c) > 12);
    if (hiSp.length) return hiSp[0];
  }
  const hearts = L.filter((c) => suit(c) === 2).sort((a, b) => rankHi(b) - rankHi(a));
  if (hearts.length) return hearts[0];
  return L.slice().sort((a, b) => rankHi(b) - rankHi(a))[0];
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Avoid taking hearts and the Queen of Spades. The game ends when someone reaches the target score; the lowest score wins.

## Play
- Each round starts by passing 3 cards: left, right, across, then no pass.
- The player with the 2♣ leads it. Everyone must follow suit if they can; the highest card of the suit led wins the trick.
- Hearts cannot be led until a heart (or the Queen of Spades) has been played on a trick — unless you only have hearts.
- On the first trick you may not play hearts or the Queen of Spades unless you have nothing else.

## Points
- Each heart: 1 point. Queen of Spades: 13 points.
- **Shooting the moon:** take all 13 hearts and the Queen and everyone else gets 26 points instead.`,
  options: [{ key: 'target', label: 'Play to', type: 'select', default: 100, choices: [{ value: 50, label: '50' }, { value: 100, label: '100' }] }],
  engine: {
    hidden: true,
    setup: (o) => {
      const s: S = { seed: o.seed, hands: [], round: 0, phase: 'pass', pass: [null, null, null, null], trick: [], turn: 0, taken: [], broken: false, scores: [0, 0, 0, 0], roundPts: [0, 0, 0, 0], target: o.options.target || 100, first: true, winner: -1, moonMode: 'add' };
      deal(s);
      return s;
    },
    toAct: (s) => (s.phase === 'pass' ? [0, 1, 2, 3].filter((p) => !s.pass[p]) : s.phase === 'play' ? [s.turn] : []),
    legal: (s, p) => {
      if (s.phase === 'pass') return combos(s.hands[p].slice().sort((x, y) => x - y), 3).map((cs) => ({ k: 'pass', cards: cs, path: [...cs.map((c) => 'c' + c), '@pass'], set: true, label: `Pass ${DIRS[passDir(s.round)]}` }));
      if (s.phase === 'play' && p === s.turn) return playable(s, p).map((c) => ({ k: 'play', c, path: ['c' + c] }));
      return [];
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'pass') {
        s.pass[p] = a.cards.slice().sort((x: number, y: number) => x - y);
        if (s.pass.every(Boolean)) {
          const out = s.pass as number[][];
          for (let i = 0; i < 4; i++) s.hands[i] = s.hands[i].filter((c) => !out[i].includes(c));
          for (let i = 0; i < 4; i++) s.hands[passTo(i, s.round)].push(...out[i]);
          s.hands = s.hands.map((h) => sortHand(h));
          startPlay(s);
        }
        return s;
      }
      s.hands[p] = s.hands[p].filter((c) => c !== a.c);
      s.trick.push({ p, c: a.c });
      if (pts(a.c)) s.broken = true;
      if (s.trick.length === 4) { s.phase = 'trick'; s.winner = trickWinner(s.trick); }
      else s.turn = (p + 1) % 4;
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'trick') {
        const w = s.winner;
        s.taken[w].push(...s.trick.map((t) => t.c));
        s.trick = [];
        s.first = false;
        s.turn = w;
        s.winner = -1;
        if (s.hands.every((h) => !h.length)) {
          let rp = s.taken.map((t) => t.reduce((n, c) => n + pts(c), 0));
          const moon = rp.findIndex((x) => x === 26);
          if (moon >= 0) rp = rp.map((_, i) => (i === moon ? 0 : 26));
          s.roundPts = rp;
          s.phase = 'round';
        } else s.phase = 'play';
        return s;
      }
      if (s.phase === 'round') {
        s.scores = s.scores.map((x, i) => x + s.roundPts[i]);
        if (Math.max(...s.scores) >= s.target) { s.phase = 'over'; return s; }
        s.round++;
        deal(s);
        return s;
      }
      return s;
    },
    pause: (s) => (s.phase === 'trick' ? 900 : 2600),
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)), pass: s.pass.map((x, i) => (i === seat ? x : x ? [] : null)) }),
    result: (s) => {
      if (s.phase !== 'over') return null;
      const lo = Math.min(...s.scores);
      return { winners: s.scores.map((x, i) => (x === lo ? i : -1)).filter((i) => i >= 0), scores: s.scores };
    },
    status: (s, seat) => {
      if (s.phase === 'pass') return s.pass[seat] ? 'Waiting for others to pass…' : `Choose 3 cards to pass ${DIRS[passDir(s.round)]}`;
      if (s.phase === 'round') return 'Round over';
      if (s.phase === 'play' && s.turn === seat) return s.first && !s.trick.length ? 'Lead the 2♣' : 'Your turn';
      return '';
    },
    bot: (s, p, level) => {
      if (s.phase === 'pass') {
        const cs = level === 1 ? R.shuffle(s.hands[p].slice()).slice(0, 3) : passChoice(s.hands[p]);
        const sorted = cs.slice().sort((x, y) => x - y);
        return { k: 'pass', cards: sorted, path: [...sorted.map((c) => 'c' + c), '@pass'], set: true, label: `Pass ${DIRS[passDir(s.round)]}` };
      }
      const c = choosePlay(s, p, level);
      return { k: 'play', c, path: ['c' + c] };
    },
  },
  scene: (v: any, ctx) => {
    const me = ctx.seat;
    const legalCards = new Set(ctx.legal.filter((a) => a.k === 'play').map((a) => a.c));
    const tags = v.scores.map((x: number, i: number) => `${x}` + (v.phase === 'round' ? ` (+${v.roundPts[i]})` : v.taken[i]?.length ? ` · ${v.taken[i].reduce((n: number, c: number) => n + pts(c), 0)}` : ''));
    const t = table(ctx, {
      n: 4, viewer: me, hands: v.hands, trick: v.trick, tags, winner: v.winner,
      info: [`Hearts · round ${v.round + 1}`, passDir(v.round) < 3 ? `Pass ${DIRS[passDir(v.round)]}` : 'No passing', v.broken ? 'Hearts broken' : ''],
      dim: v.phase === 'play' && ctx.acting.includes(me) ? (c) => !legalCards.has(c) : undefined,
    });
    const banner = v.phase === 'round' ? 'Round over: ' + v.roundPts.map((x: number, i: number) => `${ctx.names[i]} +${x}`).join('  ') : undefined;
    return { w: t.w, h: t.h, bg: t.bg, items: t.items, banner };
  },
};
export default game;
void rank;
