import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, rank, sortHand } from '../../kits/cards';
import { bestMelds, meldKind } from '../../kits/melds';
import { table } from '../../kits/table';
import { C, CW, CH, type Item } from '../../core/scene';

interface S {
  seed: number; dealer: number; hands: number[][]; stock: number[]; pile: number[]; turn: number; phase: 'draw' | 'discard' | 'show' | 'over';
  took: number; score: number[]; target: number; show: { knocker: number; text: string; melds: number[][][]; laid: number[]; pts: number[] } | null; oppPicks: number[];
}
const val = (c: number) => Math.min(10, rank(c));
const top = <T,>(a: T[]) => a[a.length - 1];
const dw = (h: number[]) => bestMelds(h, val).deadwood;

function deal(s: S) {
  const d = rng(s).shuffle(deck());
  s.hands = [sortHand(d.slice(0, 10)), sortHand(d.slice(10, 20))];
  s.pile = [d[20]];
  s.stock = d.slice(21);
  s.turn = 1 - s.dealer;
  s.phase = 'draw';
  s.took = -1;
  s.show = null;
  s.oppPicks = [];
}

function settle(s: S, knocker: number) {
  const def = 1 - knocker;
  const k = bestMelds(s.hands[knocker], val);
  const d = bestMelds(s.hands[def], val);
  const kd = k.deadwood;
  let rest = d.rest.slice();
  const laid: number[] = [];
  const gin = kd === 0;
  if (!gin) {
    // defender lays off on the knocker's melds
    const kms = k.melds.map((m) => m.slice());
    let again = true;
    while (again) {
      again = false;
      for (const c of rest) for (const m of kms) if (meldKind([...m, c])) { m.push(c); laid.push(c); rest = rest.filter((x) => x !== c); again = true; break; }
    }
  }
  const dd = rest.reduce((n, c) => n + val(c), 0);
  const pts = [0, 0];
  let text = '';
  if (gin) { pts[knocker] = dd + 25; text = `Gin! +${dd + 25}`; }
  else if (kd < dd) { pts[knocker] = dd - kd; text = `Knock: ${kd} vs ${dd} → +${dd - kd}`; }
  else { pts[def] = kd - dd + 25; text = `Undercut! ${dd} vs ${kd} → +${kd - dd + 25}`; }
  s.show = { knocker, text, melds: [k.melds, d.melds], laid, pts };
  s.score = s.score.map((x, i) => x + pts[i]);
  s.phase = 'show';
}

function acts(s: S, p: number): Action[] {
  if (s.phase === 'draw') {
    const out: Action[] = [{ k: 'draw', from: 'stock', path: ['stock'] }];
    if (s.pile.length) out.push({ k: 'draw', from: 'pile', path: ['pile'] });
    return out;
  }
  const out: Action[] = [];
  const h = s.hands[p];
  for (const c of h) {
    if (c === s.took) continue;
    const rest = h.filter((x) => x !== c);
    const d = dw(rest);
    out.push({ k: 'discard', c, path: ['c' + c, '@discard'], label: 'Discard' });
    if (d <= 10) out.push({ k: 'knock', c, path: ['c' + c, d === 0 ? '@gin' : '@knock'], label: d === 0 ? 'Gin!' : `Knock (${d})` });
  }
  return out;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Form your ten cards into melds — sets of 3–4 of a rank or runs of 3+ in one suit (Ace is low) — and catch your opponent with more unmatched points.

## Play
- Draw from the stock or take the top discard, then discard a card. You can't discard the card you just took.
- Unmatched cards are **deadwood**: pictures count 10, Aces 1, others their value.
- **Knock** when your deadwood is 10 or less: discard and reveal. Your opponent then lays off cards on your melds.
- **Gin:** knock with no deadwood for a 25-point bonus (no lay-offs allowed).
- You score the difference in deadwood. If the opponent ties or beats you, it's an **undercut**: they score the difference plus 25.
- If only two cards remain in the stock the hand is void. First to the target wins.`,
  options: [{ key: 'target', label: 'Play to', type: 'select', default: 100, choices: [{ value: 50, label: '50' }, { value: 100, label: '100' }, { value: 150, label: '150' }] }],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { seed: o.seed, dealer: 1, hands: [], stock: [], pile: [], turn: 0, phase: 'draw', took: -1, score: [0, 0], target: o.options.target || 100, show: null, oppPicks: [] }; deal(s); return s; },
    toAct: (s) => (s.phase === 'draw' || s.phase === 'discard' ? [s.turn] : []),
    legal: (s, p) => (p === s.turn && (s.phase === 'draw' || s.phase === 'discard') ? acts(s, p) : []),
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'draw') {
        const c = a.from === 'pile' ? s.pile.pop()! : s.stock.pop()!;
        if (a.from === 'pile') s.oppPicks.push(c);
        s.took = a.from === 'pile' ? c : -1;
        s.hands[p] = sortHand([...s.hands[p], c]);
        s.phase = 'discard';
        return s;
      }
      s.hands[p] = s.hands[p].filter((c) => c !== a.c);
      s.pile.push(a.c);
      if (a.k === 'knock') { settle(s, p); return s; }
      if (s.stock.length <= 2) { s.show = { knocker: -1, text: 'Stock exhausted — no score', melds: [[], []], laid: [], pts: [0, 0] }; s.phase = 'show'; return s; }
      s.phase = 'draw';
      s.turn = 1 - p;
      return s;
    },
    advance: (s0) => {
      const s: S = structuredClone(s0);
      if (Math.max(...s.score) >= s.target) { s.phase = 'over'; return s; }
      s.dealer = 1 - s.dealer;
      deal(s);
      return s;
    },
    pause: () => 4200,
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat || s.phase === 'show' ? h : h.length)), stock: s.stock.length }),
    result: (s) => (s.phase === 'over' ? { winners: [s.score[0] > s.score[1] ? 0 : 1], scores: s.score } : null),
    status: (s, seat) => (s.turn !== seat ? '' : s.phase === 'draw' ? 'Draw from the stock or the discard pile' : `Discard — deadwood ${dw(s.hands[seat])}`),
    bot: (s, p, level: Level) => {
      const L = acts(s, p);
      if (s.phase === 'draw') {
        const t = top(s.pile);
        if (t != null) {
          const cur = Math.min(...s.hands[p].map((c) => dw(s.hands[p].filter((x) => x !== c))));
          const withT = [...s.hands[p], t];
          const after = Math.min(...s.hands[p].map((c) => dw(withT.filter((x) => x !== c))));
          if (after < cur - (level === 1 ? 0 : 2)) return L.find((a) => a.from === 'pile')!;
        }
        return L[0];
      }
      const knocks = L.filter((a) => a.k === 'knock');
      const gin = knocks.find((a) => a.path[1] === '@gin');
      if (gin) return gin;
      const threshold = level === 1 ? 10 : level === 2 ? 8 : s.stock.length < 12 ? 10 : 5;
      const knock = knocks.map((a) => ({ a, d: dw(s.hands[p].filter((x) => x !== a.c)) })).filter((x) => x.d <= threshold).sort((x, y) => x.d - y.d)[0];
      if (knock) return knock.a;
      const discards = L.filter((a) => a.k === 'discard');
      if (level === 1 && R.chance(0.3)) return R.pick(discards);
      const risky = (c: number) => (level === 3 ? s.oppPicks.filter((o) => Math.abs(rank(o) - rank(c)) <= 1).length * 2 : 0);
      return discards.map((a) => ({ a, v: dw(s.hands[p].filter((x) => x !== a.c)) + risky(a.c) - val(a.c) * 0.1 })).sort((x, y) => x.v - y.v)[0].a;
    },
  },
  scene: (v: any, ctx) => {
    const t = table(ctx, { n: 2, viewer: ctx.seat, hands: v.phase === 'show' ? [v.hands[0].length, v.hands[1].length].map((n, i) => (i === ctx.seat ? v.hands[i] : n)) : v.hands, tags: v.score.map(String), info: [`Gin Rummy · to ${v.target}`, v.phase === 'discard' && v.turn === ctx.seat ? 'Choose a card, then Discard or Knock' : ''] });
    const items: Item[] = t.items;
    const cx = t.g.cx, cy = t.g.cy;
    if (v.phase !== 'show') {
      items.push({ k: 'rect', id: 'stock', x: cx - CW - 24, y: cy - CH / 2, w: CW, h: CH, r: 8, fill: 'rgba(0,0,0,.2)', stroke: 'rgba(255,255,255,.3)', dash: '6 5' });
      for (let i = 0; i < Math.min(v.stock, 5); i++) items.push({ k: 'card', id: 'st' + i, v: null, x: cx - CW - 24 - i, y: cy - CH / 2 - i, tgt: 'stock', top: i === Math.min(v.stock, 5) - 1 });
      items.push({ k: 'text', x: cx - CW / 2 - 24, y: cy + CH / 2 + 26, t: `${v.stock}`, size: 16, fill: C.fg, op: 0.7 });
      items.push({ k: 'rect', id: 'pile', x: cx + 24, y: cy - CH / 2, w: CW, h: CH, r: 8, fill: 'rgba(0,0,0,.2)', stroke: 'rgba(255,255,255,.3)', dash: '6 5' });
      v.pile.slice(-2).forEach((c: number, i: number) => items.push({ k: 'card', id: 'c' + c, v: c, x: cx + 24 + i * 4, y: cy - CH / 2, tgt: 'pile', top: i === Math.min(2, v.pile.length) - 1, z: 30 + i }));
    } else if (v.show) {
      // reveal both arranged hands
      [0, 1].forEach((p) => {
        const y = p === ctx.seat ? cy + 10 : cy - CH * 0.62 - 50;
        let x = 40;
        const groups: number[][] = [...v.show.melds[p], v.hands[p].filter((c: number) => !v.show.melds[p].flat().includes(c))];
        groups.forEach((g, gi) => { g.forEach((c, j) => items.push({ k: 'card', id: 'c' + c, v: c, x: x + j * 26, y, s: 0.62, z: 60 + j, dim: gi === groups.length - 1 && !v.show.laid.includes(c) })); x += (g.length - 1) * 26 + 80; });
      });
    }
    return { w: t.w, h: t.h, bg: t.bg, items, banner: v.phase === 'show' && v.show ? v.show.text : undefined };
  },
};
export default game;
