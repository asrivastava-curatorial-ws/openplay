import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, rank, RANKS, sortHand } from '../../kits/cards';
import { table } from '../../kits/table';
import { C, CW, CH } from '../../core/scene';

interface S { seed: number; n: number; hands: number[][]; stock: number[]; books: number[][]; turn: number; msg: string; asked: { p: number; r: number }[] }

function takeBooks(s: S, p: number) {
  for (let r = 1; r <= 13; r++) {
    const cs = s.hands[p].filter((c) => rank(c) === r);
    if (cs.length === 4) { s.hands[p] = s.hands[p].filter((c) => rank(c) !== r); s.books[p].push(r); }
  }
}
const totalBooks = (s: S) => s.books.reduce((n, b) => n + b.length, 0);

function nextTurn(s: S, p: number) {
  for (let i = 1; i <= s.n; i++) {
    const q = (p + i) % s.n;
    if (!s.hands[q].length && s.stock.length) s.hands[q].push(s.stock.pop()!);
    if (s.hands[q].length) return q;
  }
  return p;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Collect the most **books** — sets of all four cards of a rank.

## Play
- On your turn, choose a card from your hand and the player to ask. You ask for that rank ("Ravi, do you have any 7s?").
- If they have any, they give you all of them and you go again.
- If not — **Go fish!** Draw from the pond. If you draw the rank you asked for, you go again.
- Complete books are laid down automatically. When all 13 books are made, the player with the most wins.`,
  engine: {
    hidden: true,
    setup: (o) => {
      const s: S = { seed: o.seed, n: o.players, hands: [], stock: [], books: Array.from({ length: o.players }, () => []), turn: 0, msg: '', asked: [] };
      const d = rng(s).shuffle(deck());
      const k = s.n <= 3 ? 7 : 5;
      s.hands = Array.from({ length: s.n }, (_, i) => sortHand(d.slice(i * k, i * k + k)));
      s.stock = d.slice(s.n * k);
      for (let p = 0; p < s.n; p++) takeBooks(s, p);
      return s;
    },
    toAct: (s) => (totalBooks(s) < 13 ? [s.turn] : []),
    legal: (s, p) => {
      if (p !== s.turn || totalBooks(s) >= 13) return [];
      const out: Action[] = [];
      for (const c of s.hands[p]) for (let q = 0; q < s.n; q++) if (q !== p && s.hands[q].length) out.push({ k: 'ask', r: rank(c), q, c, path: ['c' + c, s.n === 2 ? '@go' : '@ask' + q], label: s.n === 2 ? `Ask for ${RANKS[rank(c)]}s` : `Ask player ${q + 1}` });
      if (!out.length) out.push({ k: 'fish', path: ['@fish'], label: 'Draw' });
      return out;
    },
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'fish') {
        if (s.stock.length) s.hands[p] = sortHand([...s.hands[p], s.stock.pop()!]);
        takeBooks(s, p);
        s.turn = nextTurn(s, p);
        return s;
      }
      s.asked.push({ p, r: a.r });
      const got = s.hands[a.q].filter((c) => rank(c) === a.r);
      if (got.length) {
        s.hands[a.q] = s.hands[a.q].filter((c) => rank(c) !== a.r);
        s.hands[p] = sortHand([...s.hands[p], ...got]);
        s.msg = `P${p + 1} took ${got.length} × ${RANKS[a.r]} from P${a.q + 1}`;
        takeBooks(s, p);
        if (!s.hands[p].length) s.turn = nextTurn(s, p);
        return s;
      }
      let again = false;
      if (s.stock.length) {
        const c = s.stock.pop()!;
        s.hands[p] = sortHand([...s.hands[p], c]);
        again = rank(c) === a.r;
      }
      s.msg = `P${a.q + 1}: "Go fish!"` + (again ? ` — P${p + 1} drew a ${RANKS[a.r]}` : '');
      takeBooks(s, p);
      s.turn = again && s.hands[p].length ? p : nextTurn(s, p);
      return s;
    },
    view: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.length)), stock: s.stock.length }),
    result: (s) => {
      if (totalBooks(s) < 13) return null;
      const best = Math.max(...s.books.map((b) => b.length));
      return { winners: s.books.map((b, i) => (b.length === best ? i : -1)).filter((i) => i >= 0), scores: s.books.map((b) => b.length) };
    },
    status: (s, seat) => (s.turn === seat ? 'Pick a card to ask for' + (s.n > 2 ? ', then who to ask' : '') : ''),
    bot: (s, p, level: Level) => {
      const L = (game.engine.legal(s, p) as Action[]);
      if (L[0].k === 'fish') return L[0];
      if (level >= 2) {
        // remember what other players asked for: they must hold that rank
        const known = s.asked.slice(-12).filter((x) => x.p !== p && s.hands[x.p].length);
        const mine = new Set(s.hands[p].map(rank));
        for (const k of known.reverse()) if (mine.has(k.r)) { const a = L.find((x) => x.r === k.r && x.q === k.p); if (a && (level === 3 || R.chance(0.6))) return a; }
        const counts = new Map<number, number>();
        s.hands[p].forEach((c) => counts.set(rank(c), (counts.get(rank(c)) || 0) + 1));
        const r = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
        const cands = L.filter((x) => x.r === r);
        return R.pick(cands);
      }
      return R.pick(L);
    },
  },
  scene: (v: any, ctx) => {
    const t = table(ctx, { n: v.n, viewer: ctx.seat, hands: v.hands, tags: v.books.map((b: number[]) => `${b.length} book${b.length === 1 ? '' : 's'}`), info: ['Go Fish', v.msg] });
    const cx = t.g.cx, cy = t.g.cy;
    for (let i = 0; i < Math.min(v.stock, 8); i++) t.items.push({ k: 'card', id: 'st' + i, v: null, x: cx - CW / 2 + (i % 4) * 22 - 33, y: cy - CH / 2 + Math.floor(i / 4) * 14 - 8, rot: (i * 37) % 30 - 15, s: 0.9 });
    t.items.push({ k: 'text', x: cx, y: cy + CH / 2 + 30, t: `Pond: ${v.stock}`, size: 18, fill: C.fg });
    v.books[ctx.seat].forEach((r: number, i: number) => t.items.push({ k: 'text', x: 24 + i * 34, y: t.h - CH - 70, t: RANKS[r], size: 20, anchor: 'start', fill: C.gold }));
    return { w: t.w, h: t.h, bg: t.bg, items: t.items };
  },
};
export default game;
