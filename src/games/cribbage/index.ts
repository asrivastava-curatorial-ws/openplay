import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { combos } from '../../core/util';
import { deck, rank, sortHand, suit } from '../../kits/cards';
import { badge, C, CW, CH, PCOL, TABLE, rowX, type Item } from '../../core/scene';

const pip = (c: number) => Math.min(10, rank(c));

export function scoreHand(hand: number[], starter: number, crib: boolean): number {
  const all = [...hand, starter];
  let pts = 0;
  for (let k = 2; k <= 5; k++) for (const cs of combos(all, k)) if (cs.reduce((n, c) => n + pip(c), 0) === 15) pts += 2;
  for (const [a, b] of combos(all, 2)) if (rank(a) === rank(b)) pts += 2;
  // runs: longest length with multiplicity
  const cnt = new Map<number, number>();
  all.forEach((c) => cnt.set(rank(c), (cnt.get(rank(c)) || 0) + 1));
  let best = 0, mult = 0;
  for (let start = 1; start <= 11; start++) {
    let len = 0, m = 1;
    while (cnt.get(start + len)) { m *= cnt.get(start + len)!; len++; }
    if (len >= 3 && len > best) { best = len; mult = m; } else if (len >= 3 && len === best) mult += m;
  }
  if (best) pts += best * mult;
  if (hand.every((c) => suit(c) === suit(hand[0]))) {
    if (suit(starter) === suit(hand[0])) pts += 5;
    else if (!crib) pts += 4;
  }
  if (hand.some((c) => rank(c) === 11 && suit(c) === suit(starter))) pts += 1;
  return pts;
}

/** points for playing card `c` onto the current pegging sequence */
function pegPoints(seq: number[], c: number) {
  const s = [...seq, c];
  const count = s.reduce((n, x) => n + pip(x), 0);
  let pts = count === 15 || count === 31 ? 2 : 0;
  let same = 1;
  for (let i = s.length - 2; i >= 0 && rank(s[i]) === rank(c); i--) same++;
  pts += same === 2 ? 2 : same === 3 ? 6 : same === 4 ? 12 : 0;
  for (let k = s.length; k >= 3; k--) {
    const tail = s.slice(-k).map(rank).sort((a, b) => a - b);
    if (tail.every((x, i) => i === 0 || x === tail[i - 1] + 1)) { pts += k; break; }
  }
  return pts;
}

interface S {
  seed: number; dealer: number; hands: number[][]; kept: number[][]; crib: number[]; starter: number; phase: 'discard' | 'cut' | 'peg' | 'show' | 'over';
  disc: (number[] | null)[]; turn: number; seq: number[]; played: number[][]; go: boolean[]; lastPlayer: number;
  score: number[]; prev: number[]; target: number; msg: string; showStep: number; stock: number[];
}

const over = (s: S) => s.phase === 'over';

function add(s: S, p: number, n: number, why: string) {
  if (!n || over(s)) return;
  s.prev[p] = s.score[p];
  s.score[p] = Math.min(s.target, s.score[p] + n);
  s.msg = `${why} +${n}`;
  if (s.score[p] >= s.target) s.phase = 'over';
}

function deal(s: S) {
  const d = rng(s).shuffle(deck());
  s.hands = [sortHand(d.slice(0, 6)), sortHand(d.slice(6, 12))];
  s.stock = d.slice(12);
  s.kept = [[], []]; s.crib = []; s.starter = -1; s.disc = [null, null];
  s.phase = 'discard'; s.seq = []; s.played = [[], []]; s.go = [false, false]; s.lastPlayer = -1; s.showStep = 0; s.msg = '';
}
const count = (s: S) => s.seq.reduce((n, x) => n + pip(x), 0);
const canPlay = (s: S, p: number) => s.hands[p].filter((c) => count(s) + pip(c) <= 31);

function bestDiscard(hand: number[], ownCrib: boolean, level: Level): number[] {
  if (level === 1) return R.shuffle(hand.slice()).slice(0, 2);
  const rest = deck().filter((c) => !hand.includes(c));
  let best: number[] = [], bv = -Infinity;
  for (const keep of combos(hand, 4)) {
    const toss = hand.filter((c) => !keep.includes(c));
    let v = 0;
    const sample = level === 3 ? rest : rest.filter((_, i) => i % 3 === 0);
    for (const st of sample) v += scoreHand(keep, st, false);
    v /= sample.length;
    let cv = (pip(toss[0]) + pip(toss[1]) === 15 ? 2 : 0) + (rank(toss[0]) === rank(toss[1]) ? 2 : 0) + toss.filter((c) => rank(c) === 5).length * 1.5;
    v += ownCrib ? cv : -cv;
    if (v > bv) { bv = v; best = toss; }
  }
  return best;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be first to peg 121 points around the board.

## Each deal
- Both players get six cards and put two face down into the **crib**, which belongs to the dealer.
- A **starter** card is cut. If it's a Jack the dealer pegs 2 ("his heels").

## Pegging
Take turns playing a card and announcing the running total (never above 31). Score 2 for making 15 or 31, 2 for a pair, 6 for three of a kind, 12 for four, and the length of any run in the last cards played. If you can't play, say **Go**; the last player to play scores 1.

## The show
Each hand (with the starter) scores: 2 per combination adding to 15, 2 per pair, runs by length, 4 for a flush (5 with the starter), and 1 for the Jack of the starter's suit ("nobs"). The dealer then also scores the crib (flush only if all five match).`,
  options: [{ key: 'target', label: 'Play to', type: 'select', default: 121, choices: [{ value: 61, label: '61 (short)' }, { value: 121, label: '121' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { seed: o.seed, dealer: 1, hands: [], kept: [], crib: [], starter: -1, phase: 'discard', disc: [null, null], turn: 0, seq: [], played: [[], []], go: [false, false], lastPlayer: -1, score: [0, 0], prev: [0, 0], target: o.options.target || 121, msg: '', showStep: 0, stock: [] }; deal(s); return s; },
    toAct: (s) => (s.phase === 'discard' ? [0, 1].filter((p) => !s.disc[p]) : s.phase === 'peg' ? [s.turn] : []),
    legal: (s, p) => {
      if (s.phase === 'discard' && !s.disc[p]) return combos(s.hands[p].slice().sort((a, b) => a - b), 2).map((cs) => ({ k: 'crib', cs, path: [...cs.map((c) => 'c' + c), '@crib'], set: true, label: p === s.dealer ? 'To my crib' : "To dealer's crib" }));
      if (s.phase === 'peg' && p === s.turn) {
        const L = canPlay(s, p).map((c) => ({ k: 'play', c, path: ['c' + c] }) as Action);
        return L.length ? L : [{ k: 'go', path: ['@go'], label: 'Go' }];
      }
      return [];
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'crib') {
        s.disc[p] = a.cs;
        if (s.disc[0] && s.disc[1]) {
          for (const q of [0, 1]) { s.hands[q] = s.hands[q].filter((c) => !s.disc[q]!.includes(c)); s.kept[q] = s.hands[q].slice(); s.crib.push(...s.disc[q]!); }
          s.phase = 'cut';
        }
        return s;
      }
      if (a.k === 'play') {
        s.hands[p] = s.hands[p].filter((c) => c !== a.c);
        const pts = pegPoints(s.seq, a.c);
        s.seq.push(a.c);
        s.played[p].push(a.c);
        s.lastPlayer = p;
        s.msg = `Count ${count(s)}`;
        add(s, p, pts, `Count ${count(s)}`);
        if (over(s)) return s;
        if (count(s) === 31) { s.seq = []; s.go = [false, false]; s.turn = 1 - p; }
        else if (!s.go[1 - p]) s.turn = 1 - p;
      } else {
        s.go[p] = true;
        s.msg = 'Go';
        const other = 1 - p;
        if (s.go[other] || !canPlay(s, other).length) {
          // neither can play: last card scores 1, count restarts
          if (s.lastPlayer >= 0 && count(s) !== 31) add(s, s.lastPlayer, 1, 'Go');
          s.seq = []; s.go = [false, false];
          s.turn = 1 - s.lastPlayer;
        } else s.turn = other;
      }
      if (over(s)) return s;
      if (!s.hands[0].length && !s.hands[1].length) {
        if (s.seq.length && count(s) !== 31) add(s, s.lastPlayer, 1, 'Last card');
        if (!over(s)) { s.phase = 'show'; s.showStep = 0; }
      } else if (!s.hands[s.turn].length) {
        // a player out of cards: the other keeps playing
        s.turn = 1 - s.turn;
        if (!canPlay(s, s.turn).length) { if (count(s) !== 31) add(s, s.lastPlayer, 1, 'Go'); s.seq = []; s.go = [false, false]; }
      }
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (s.phase === 'cut') {
        s.starter = s.stock[rng(s).int(s.stock.length)];
        if (rank(s.starter) === 11) add(s, s.dealer, 2, 'His heels');
        if (!over(s)) { s.phase = 'peg'; s.turn = 1 - s.dealer; }
        return s;
      }
      if (s.phase === 'show') {
        const pone = 1 - s.dealer;
        if (s.showStep === 0) add(s, pone, scoreHand(s.kept[pone], s.starter, false), 'Hand');
        else if (s.showStep === 1) add(s, s.dealer, scoreHand(s.kept[s.dealer], s.starter, false), "Dealer's hand");
        else if (s.showStep === 2) add(s, s.dealer, scoreHand(s.crib, s.starter, true), 'Crib');
        else { s.dealer = 1 - s.dealer; deal(s); return s; }
        if (!over(s)) s.showStep++;
      }
      return s;
    },
    pause: (s) => (s.phase === 'show' ? 2600 : 1200),
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)), crib: s.phase === 'show' && s.showStep >= 2 ? s.crib : s.crib.length, kept: s.phase === 'show' ? s.kept : s.kept.map((k, i) => (i === seat ? k : [])), stock: [] }),
    result: (s) => (s.phase === 'over' ? { winners: [s.score[0] >= s.target ? 0 : 1], scores: s.score } : null),
    status: (s, seat) => (s.phase === 'discard' && !s.disc[seat] ? `Choose 2 cards for ${seat === s.dealer ? 'your' : "the dealer's"} crib` : s.phase === 'peg' ? `Count ${count(s)}` + (s.turn === seat ? ' — your play' : '') : s.msg),
    bot: (s, p, level: Level) => {
      if (s.phase === 'discard') {
        const cs = bestDiscard(s.hands[p], p === s.dealer, level).sort((a, b) => a - b);
        return { k: 'crib', cs, path: [...cs.map((c) => 'c' + c), '@crib'], set: true, label: p === s.dealer ? 'To my crib' : "To dealer's crib" };
      }
      const L = canPlay(s, p);
      if (!L.length) return { k: 'go', path: ['@go'], label: 'Go' };
      if (level === 1) { const c = R.pick(L); return { k: 'play', c, path: ['c' + c] }; }
      const n = count(s);
      const v = (c: number) => {
        let x = pegPoints(s.seq, c) * 10;
        const after = n + pip(c);
        if (after === 5 || after === 21) x -= 6;
        if (after < 15 && 15 - after <= 10) x -= 3;
        if (level === 3 && s.hands[p].some((d) => d !== c && rank(d) === rank(c))) x += 2;
        return x - pip(c) * 0.1;
      };
      const c = L.slice().sort((a, b) => v(b) - v(a))[0];
      return { k: 'play', c, path: ['c' + c] };
    },
  },
  scene: (v: any, ctx) => {
    const W = ctx.portrait ? 820 : 1240, H = ctx.portrait ? 1240 : 820;
    const me = ctx.seat, op = 1 - me;
    const items: Item[] = [];
    // board
    const bx = 40, bw = W - 80, by = ctx.portrait ? 360 : 300;
    items.push({ k: 'rect', x: bx - 16, y: by - 30, w: bw + 32, h: 92, r: 18, fill: '#7a4f2a', stroke: '#3b2a1a', sw: 3 });
    const holeX = (n: number) => bx + (n / v.target) * bw;
    [op, me].forEach((p, row) => {
      const y = by + row * 34;
      for (let n = 0; n <= v.target; n += v.target > 61 ? 5 : 5) items.push({ k: 'circle', x: holeX(n), y, r: 2.2, fill: '#3b2a1a' });
      items.push({ k: 'circle', id: 'peg-b' + p, x: holeX(v.prev[p]), y, r: 7, fill: PCOL[p], stroke: '#000', op: 0.55 });
      items.push({ k: 'circle', id: 'peg-f' + p, x: holeX(v.score[p]), y, r: 8, fill: PCOL[p], stroke: '#fff', sw: 2 });
      items.push({ k: 'text', x: bx - 4, y: y + 6, t: String(v.score[p]), size: 15, anchor: 'end', fill: '#fff' });
    });
    // opponent hand / my hand
    const ohY = 60, mhY = H - CH - 40;
    const ocount = typeof v.hands[op] === 'number' ? v.hands[op] : v.hands[op].length;
    for (let i = 0; i < ocount; i++) items.push({ k: 'card', id: `h${op}_${i}`, v: null, x: W / 2 - 120 + i * 40, y: ohY, s: 0.7 });
    items.push(...badge(W / 2, ohY - 18, ctx.names[op] + (v.dealer === op ? ' (dealer)' : ''), ctx.acting.includes(op)));
    const mine: number[] = v.hands[me];
    const xs = rowX(mine.length, W / 2, W - 200);
    mine.forEach((c, i) => items.push({ k: 'card', id: 'c' + c, v: c, x: xs[i], y: mhY, z: 10 + i }));
    items.push(...badge(W / 2, mhY - 24, ctx.names[me] + (v.dealer === me ? ' (dealer)' : ''), ctx.acting.includes(me)));
    // play area
    const py = ctx.portrait ? 560 : 470;
    v.played[op].forEach((c: number, i: number) => items.push({ k: 'card', id: 'c' + c, v: c, x: 200 + i * 60, y: py - 50, s: 0.75, z: 20 + i, from: { x: W / 2, y: ohY } }));
    v.played[me].forEach((c: number, i: number) => items.push({ k: 'card', id: 'c' + c, v: c, x: 200 + i * 60, y: py + 40, s: 0.75, z: 20 + i }));
    items.push({ k: 'text', x: 120, y: py + 40, t: v.phase === 'peg' ? String(v.seq.reduce((n: number, x: number) => n + pip(x), 0)) : '', size: 44, fill: C.gold });
    // starter + crib
    if (v.starter >= 0) items.push({ k: 'card', id: 'c' + v.starter, v: v.starter, x: W - 260, y: py - 20 });
    const cribN = typeof v.crib === 'number' ? v.crib : v.crib.length;
    if (cribN) {
      if (Array.isArray(v.crib)) v.crib.forEach((c: number, i: number) => items.push({ k: 'card', id: 'c' + c, v: c, x: W - 140 - i * 22, y: py - 20, s: 0.75 }));
      else items.push({ k: 'card', id: 'crib', v: null, x: W - 140, y: py - 20, s: 0.75 });
      items.push({ k: 'text', x: W - 100, y: py + 100, t: 'crib', size: 16, fill: C.muted });
    }
    if (v.phase === 'show') {
      const p = v.showStep === 0 ? 1 - v.dealer : v.dealer;
      const show = v.showStep >= 2 ? v.crib : v.kept[p];
      if (Array.isArray(show)) show.forEach((c: number, i: number) => items.push({ k: 'card', id: 'sh' + c, v: c, x: W / 2 - 160 + i * 80, y: py - 10, s: 0.8, z: 50 + i }));
    }
    if (v.msg) items.push({ k: 'text', x: W / 2, y: py - 80, t: v.msg, size: 22, fill: C.fg });
    return { w: W, h: H, bg: TABLE[ctx.settings.table], items };
  },
};
export default game;
