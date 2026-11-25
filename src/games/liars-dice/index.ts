import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, seatSpot, relSeat, type Item } from '../../core/scene';

interface Bid { q: number; f: number }
interface S { np: number; dice: number[][]; turn: number; bid: Bid | null; bidder: number; phase: 'bid' | 'reveal' | 'over'; wild: boolean; msg: string; loser: number; seed: number; round: number; history: { p: number; q: number; f: number }[] }

const FACE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const alive = (s: S) => s.dice.map((d, i) => (d.length ? i : -1)).filter((i) => i >= 0);
const totalDice = (s: S) => s.dice.reduce((a, d) => a + d.length, 0);
const nextAlive = (s: S, from: number) => { for (let k = 1; k <= s.np; k++) { const j = (from + k) % s.np; if (s.dice[j].length) return j; } return from; };
const matches = (d: number[], f: number, wild: boolean) => d.filter((x) => x === f || (wild && f !== 1 && x === 1)).length;
const higher = (a: Bid, b: Bid | null) => !b || a.q > b.q || (a.q === b.q && a.f > b.f);

function rollAll(s: S) {
  const r = rng(s);
  s.dice = s.dice.map((d) => d.map(() => r.range(1, 6)).sort());
  s.bid = null; s.bidder = -1; s.phase = 'bid'; s.round++;
}

function bidActions(s: S): Action[] {
  const out: Action[] = [];
  const n = totalDice(s), minF = s.wild ? 2 : 1;
  const q0 = s.bid ? s.bid.q : 1;
  for (let q = q0; q <= n; q++) for (let f = minF; f <= 6; f++) {
    const b = { q, f };
    if (!higher(b, s.bid)) continue;
    out.push({ k: 'bid', q, f, path: ['@q' + q, '@f' + f], label: `Bid ${q} × ${FACE[f]}`, btn: { ['@q' + q]: `${q} ×`, ['@f' + f]: FACE[f] } });
  }
  if (s.bid) out.push({ k: 'liar', path: ['@liar'], label: 'Liar!' });
  return out;
}

/** probability that at least k of n unknown dice match */
function atLeast(n: number, k: number, p: number) {
  if (k <= 0) return 1;
  if (k > n) return 0;
  let tot = 0, c = 1;
  for (let i = 0; i <= n; i++) { if (i >= k) tot += c * p ** i * (1 - p) ** (n - i); c = (c * (n - i)) / (i + 1); }
  return tot;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the last player with dice left.

## A round
- Everyone rolls their dice in secret.
- Players take turns **bidding** on how many dice *on the whole table* show a face — for example "four 5s". Each bid must be higher: more dice, or the same number of a higher face.
- Instead of raising you may call **Liar!** All dice are shown. If there are at least as many as the bid, the caller loses a die; otherwise the bidder does.
- **Wild ones (option):** 1s count as every face, so nobody bids on 1s.

The loser of a round starts the next one.`,
  options: [{ key: 'wild', label: 'Ones are wild', type: 'toggle', default: true }, { key: 'dice', label: 'Dice each', type: 'select', default: 5, choices: [{ value: 3, label: '3' }, { value: 4, label: '4' }, { value: 5, label: '5' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { np: o.players, dice: Array.from({ length: o.players }, () => Array(o.options.dice || 5).fill(1)), turn: 0, bid: null, bidder: -1, phase: 'bid', wild: o.options.wild !== false, msg: '', loser: -1, seed: o.seed, round: 0, history: [] }; rollAll(s); return s; },
    toAct: (s) => (s.phase === 'bid' ? [s.turn] : []),
    legal: (s, seat) => (s.phase === 'bid' && seat === s.turn ? bidActions(s) : []),
    apply: (s0, a, seat) => {
      const s: S = { ...s0, dice: s0.dice.map((d) => d.slice()), history: s0.history.slice() };
      if (a.k === 'bid') {
        s.bid = { q: a.q, f: a.f }; s.bidder = seat; s.turn = nextAlive(s, seat);
        s.history = [...s.history.slice(-5), { p: seat, q: a.q, f: a.f }];
        return s;
      }
      const b = s.bid!;
      const have = s.dice.reduce((n, d) => n + matches(d, b.f, s.wild), 0);
      const loser = have >= b.q ? seat : s.bidder;
      s.loser = loser;
      s.msg = `${have} × ${FACE[b.f]} on the table — ${have >= b.q ? 'the bid was good' : 'the bid was a bluff'}`;
      s.phase = 'reveal';
      return s;
    },
    advance: (s0) => {
      const s: S = { ...s0, dice: s0.dice.map((d) => d.slice()), history: [] };
      s.dice[s.loser].pop();
      if (alive(s).length <= 1) { s.phase = 'over'; return s; }
      s.turn = s.dice[s.loser].length ? s.loser : nextAlive(s, s.loser);
      rollAll(s);
      s.msg = '';
      return s;
    },
    pause: () => 4200,
    view: (s, seat) => (s.phase === 'reveal' || s.phase === 'over' ? s : { ...s, dice: s.dice.map((d, i) => (i === seat ? d : d.map(() => 0))) }),
    result: (s) => (s.phase === 'over' ? { winners: alive(s) } : null),
    status: (s, seat) => (s.phase === 'reveal' ? s.msg : s.phase === 'bid' && seat === s.turn ? (s.bid ? `Raise ${s.bid.q} × ${FACE[s.bid.f]} — or call Liar!` : 'Open the bidding') : ''),
    bot: (s, seat, level: Level) => {
      const L = bidActions(s);
      const mine = s.dice[seat], unknown = totalDice(s) - mine.length;
      const pm = (f: number) => (s.wild && f !== 1 ? 1 / 3 : 1 / 6);
      const truth = (b: Bid) => atLeast(unknown, b.q - matches(mine, b.f, s.wild), pm(b.f));
      if (s.bid) {
        const p = truth(s.bid);
        if (p < (level === 1 ? 0.25 : level === 2 ? 0.4 : 0.45)) return L.find((a) => a.k === 'liar')!;
      }
      const raises = L.filter((a) => a.k === 'bid').slice(0, 30);
      if (!raises.length) return L.find((a) => a.k === 'liar')!;
      if (level === 1) return R.pick(raises.slice(0, 6));
      const scored = raises.map((a) => ({ a, v: truth(a as unknown as Bid) + (matches(mine, a.f, s.wild) ? 0.05 : 0) - (a.q - (s.bid?.q || 0)) * 0.04 + (level === 2 ? R.f() * 0.1 : 0) }));
      scored.sort((x, y) => y.v - x.v);
      if (s.bid && scored[0].v < 0.35 && level === 3) return L.find((a) => a.k === 'liar')!;
      return scored[0].a;
    },
  },
  sound: (a) => (a.k === 'liar' ? 'chime' : 'click'),
  scene: (s, ctx) => {
    const W = 1100, H = ctx.portrait ? 1100 : 760;
    const items: Item[] = [];
    items.push({ k: 'rect', x: 60, y: 60, w: W - 120, h: H - 120, r: 300, fill: '#5a2330', stroke: '#3a141e', sw: 8 });
    for (let p = 0; p < s.np; p++) {
      const rel = relSeat(p, ctx.seat, s.np), spot = seatSpot(rel, s.np, W, H);
      const d = s.dice[p], show = d.length && (p === ctx.seat || s.phase !== 'bid');
      const sz = p === ctx.seat ? 56 : 38, gap = sz + 8, x0 = spot.x - (d.length * gap) / 2;
      d.forEach((v, i) => {
        const hit = s.phase === 'reveal' && s.bid && (v === s.bid.f || (s.wild && v === 1 && s.bid.f !== 1));
        items.push(show && v ? { k: 'die', x: x0 + i * gap, y: spot.y - (rel === 0 ? 110 : 20), v, size: sz, held: !!hit } : { k: 'rect', x: x0 + i * gap, y: spot.y - (rel === 0 ? 110 : 20), w: sz, h: sz, r: sz * 0.2, fill: '#2b2b33', stroke: '#555' });
      });
      items.push({ k: 'rect', x: spot.x - 80, y: spot.y + (rel === 0 ? -40 : 30), w: 160, h: 32, r: 16, fill: s.phase === 'bid' && s.turn === p ? PCOL[p] : 'rgba(13,17,23,.75)', stroke: d.length ? C.line : '#000' });
      items.push({ k: 'text', x: spot.x, y: spot.y + (rel === 0 ? -18 : 52), t: `${ctx.names[p]}${d.length ? '' : ' (out)'}`, size: 16, fill: s.phase === 'bid' && s.turn === p ? '#0d1117' : C.fg, weight: 700 });
    }
    if (s.bid) {
      items.push({ k: 'text', x: W / 2, y: H / 2 - 20, t: `${s.bid.q} × ${FACE[s.bid.f]}`, size: 64, fill: '#fff', weight: 800, font: 'sym' });
      items.push({ k: 'text', x: W / 2, y: H / 2 + 24, t: `bid by ${ctx.names[s.bidder]}`, size: 18, fill: '#f2c9d2' });
    } else items.push({ k: 'text', x: W / 2, y: H / 2, t: `Round ${s.round} · ${totalDice(s)} dice on the table`, size: 22, fill: '#f2c9d2' });
    if (s.phase === 'bid') s.history.slice(-4, -1).forEach((h, i) => items.push({ k: 'text', x: W / 2, y: H / 2 + 70 + i * 24, t: `${ctx.names[h.p]}: ${h.q} × ${FACE[h.f]}`, size: 15, fill: '#d8a7b3' }));
    if (s.phase === 'reveal') items.push({ k: 'text', x: W / 2, y: H / 2 + 70, t: s.msg, size: 20, fill: C.gold, weight: 700 });
    return { w: W, h: H, items };
  },
};
export default game;
