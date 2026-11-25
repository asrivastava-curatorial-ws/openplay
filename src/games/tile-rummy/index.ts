import type { TurnGame, Action, Level } from '../../core/types';
import { rng, R } from '../../core/rng';
import { deck, isJoker, rank, suit } from '../../kits/cards';
import { allMelds, meldKind, type MeldRules } from '../../kits/melds';
import { badge, C, PCOL, relSeat, type Item } from '../../core/scene';

// tiles are card ids: colour = suit, number = rank (1–13), two copies; 52 and 53 are the jokers
const RULES: MeldRules = { distinctSuits: true, maxSet: 4 };
const COLORS = ['#24292f', '#0969da', '#cf222e', '#bf8700'];
const COLOR_NAMES = ['black', 'blue', 'red', 'orange'];
const tval = (t: number) => (isJoker(t) ? 30 : rank(t));

interface S { seed: number; n: number; racks: number[][]; pool: number[]; table: number[][]; turn: number; melded: boolean[]; played: number[]; turnSets: number[]; startTable: number[][]; startRack: number[]; winner: number; passes: number }

/** value of a set counting jokers as the tile they stand for */
function setValue(cs: number[]) {
  const nat = cs.filter((c) => !isJoker(c));
  if (!nat.length) return 0;
  if (meldKind(cs, RULES) === 'set' && nat.every((c) => rank(c) === rank(nat[0]))) return rank(nat[0]) * cs.length;
  const rs = nat.map(rank).sort((a, b) => a - b);
  let lo = rs[0], hi = rs[rs.length - 1];
  let spare = cs.length - (hi - lo + 1);
  while (spare > 0 && hi < 13) { hi++; spare--; }
  while (spare > 0 && lo > 1) { lo--; spare--; }
  let v = 0;
  for (let r = lo; r <= hi; r++) v += r;
  return v;
}

function sortSet(cs: number[]) {
  const nat = cs.filter((c) => !isJoker(c));
  if (meldKind(cs, RULES) === 'set' && nat.every((c) => rank(c) === rank(nat[0]))) return nat.sort((a, b) => suit(a) - suit(b)).concat(cs.filter(isJoker));
  // run: place jokers into gaps
  const rs = nat.slice().sort((a, b) => rank(a) - rank(b));
  const jokers = cs.filter(isJoker);
  const out: number[] = [];
  for (let i = 0; i < rs.length; i++) {
    if (i) for (let g = rank(rs[i - 1]) + 1; g < rank(rs[i]); g++) out.push(jokers.pop()!);
    out.push(rs[i]);
  }
  return [...out, ...jokers];
}

const turnPoints = (s: S) => s.turnSets.reduce((n, i) => n + setValue(s.table[i]), 0);

function acts(s: S, p: number): Action[] {
  const out: Action[] = [];
  const rack = s.racks[p];
  for (const m of allMelds(rack, RULES)) {
    const cs = m.cards.slice().sort((a, b) => a - b);
    out.push({ k: 'set', cs, path: [...cs.map((c) => 't' + c), '@play'], set: true, label: 'Play set' });
  }
  if (s.melded[p]) s.table.forEach((g, i) => { for (const t of rack) if (meldKind([...g, t], RULES)) out.push({ k: 'add', t, g: i, path: ['t' + t, 'g' + i] }); });
  if (!s.played.length) out.push({ k: 'draw', path: ['@draw'], label: s.pool.length ? 'Draw a tile' : 'Pass' });
  else {
    if (s.melded[p] || turnPoints(s) >= 30) out.push({ k: 'done', path: ['@done'], label: 'End turn' });
    out.push({ k: 'reset', path: ['@reset'], label: 'Take back' });
  }
  return out;
}

function endTurn(s: S) {
  s.played = []; s.turnSets = [];
  s.turn = (s.turn + 1) % s.n;
  s.startTable = structuredClone(s.table);
  s.startRack = s.racks[s.turn].slice();
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to play every tile from your rack.

## Tiles
Numbers 1–13 in four colours (two of each) plus two jokers that stand for any tile.

## Sets
- A **group**: three or four tiles of the same number in different colours.
- A **run**: three or more consecutive numbers in one colour.

## Your turn
- Play new sets from your rack, and (once you have made your first meld) add tiles to sets already on the table. Then press **End turn**.
- Your first meld must be worth at least **30** points from your own tiles.
- If you can't or don't want to play, **draw** a tile instead.

When someone empties their rack, everyone else loses the value of the tiles they still hold (jokers 30).`,
  engine: {
    hidden: true,
    setup: (o) => {
      const s: S = { seed: o.seed, n: o.players, racks: [], pool: [], table: [], turn: 0, melded: Array(o.players).fill(false), played: [], turnSets: [], startTable: [], startRack: [], winner: -1, passes: 0 };
      const tiles = rng(s).shuffle(deck(2, 0).concat([52, 53]));
      s.racks = Array.from({ length: s.n }, (_, i) => tiles.slice(i * 14, i * 14 + 14));
      s.pool = tiles.slice(s.n * 14);
      s.startRack = s.racks[0].slice();
      return s;
    },
    toAct: (s) => (s.winner >= 0 || s.passes >= s.n * 2 ? [] : [s.turn]),
    legal: (s, p) => (p === s.turn && s.winner < 0 ? acts(s, p) : []),
    apply: (s0, a, p) => {
      const s: S = structuredClone(s0);
      if (a.k === 'set') {
        s.racks[p] = s.racks[p].filter((t) => !a.cs.includes(t));
        s.table.push(sortSet(a.cs));
        s.turnSets.push(s.table.length - 1);
        s.played.push(...a.cs);
      } else if (a.k === 'add') {
        s.racks[p] = s.racks[p].filter((t) => t !== a.t);
        s.table[a.g] = sortSet([...s.table[a.g], a.t]);
        s.played.push(a.t);
      } else if (a.k === 'reset') {
        s.table = structuredClone(s.startTable);
        s.racks[p] = s.startRack.slice();
        s.played = []; s.turnSets = [];
      } else if (a.k === 'draw') {
        if (s.pool.length) { s.racks[p].push(s.pool.pop()!); s.passes = 0; } else s.passes++;
        endTurn(s);
      } else if (a.k === 'done') {
        s.melded[p] = true;
        s.passes = 0;
        if (!s.racks[p].length) { s.winner = p; return s; }
        endTurn(s);
      }
      if (a.k !== 'draw' && a.k !== 'done' && !s.racks[p].length && (s.melded[p] || turnPoints(s) >= 30)) s.winner = p;
      return s;
    },
    view: (s, seat) => ({ ...s, racks: s.racks.map((r, i) => (i === seat ? r.slice().sort((a, b) => (isJoker(a) ? 99 : suit(a) * 20 + rank(a)) - (isJoker(b) ? 99 : suit(b) * 20 + rank(b))) : r.length)), pool: s.pool.length, startTable: [], startRack: [] }),
    result: (s) => {
      if (s.winner < 0 && s.passes < s.n * 2) return null;
      const left = s.racks.map((r) => r.reduce((n, t) => n + tval(t), 0));
      if (s.winner >= 0) {
        const scores = left.map((v, i) => (i === s.winner ? left.reduce((a, b) => a + b, 0) : -v));
        return { winners: [s.winner], scores };
      }
      const lo = Math.min(...left);
      return { winners: left.map((v, i) => (v === lo ? i : -1)).filter((i) => i >= 0), scores: left.map((v) => -v), text: 'No tiles left to draw — lowest rack wins' };
    },
    status: (s, seat) => (s.turn !== seat ? '' : !s.melded[seat] ? `First meld: ${turnPoints(s)}/30 points` : s.played.length ? 'Keep playing or end your turn' : 'Play tiles or draw'),
    bot: (s, p, level: Level) => {
      const L = acts(s, p);
      const sets = L.filter((a) => a.k === 'set');
      const adds = L.filter((a) => a.k === 'add');
      const value = (a: Action) => a.cs.length * 100 + setValue(a.cs) - a.cs.filter(isJoker).length * 60;
      if (!s.melded[p]) {
        // plan a whole first meld greedily; play its sets one by one
        const rack = s.racks[p].slice();
        let total = turnPoints(s);
        const plan: number[][] = [];
        const pool = allMelds(rack, RULES).map((m) => m.cards).sort((a, b) => setValue(b) - setValue(a));
        const used = new Set<number>();
        for (const cs of pool) if (cs.every((c) => !used.has(c))) { plan.push(cs); cs.forEach((c) => used.add(c)); total += setValue(cs); }
        if (total >= 30 || (s.played.length && turnPoints(s) >= 30)) {
          const next = plan[0] && sets.find((a) => a.cs.length === plan[0].length && a.cs.every((c: number) => plan[0].includes(c)));
          if (next) return next;
          const done = L.find((a) => a.k === 'done');
          if (done) return done;
        }
        if (s.played.length) return L.find((a) => a.k === 'reset')!;
        return L.find((a) => a.k === 'draw')!;
      }
      if (level === 1 && R.chance(0.3) && !s.played.length) return L.find((a) => a.k === 'draw')!;
      if (sets.length) return sets.sort((a, b) => value(b) - value(a))[0];
      const add = adds.find((a) => !isJoker(a.t)) || adds[0];
      if (add) return add;
      return L.find((a) => a.k === 'done') || L.find((a) => a.k === 'draw')!;
    },
  },
  scene: (v: any, ctx) => {
    const W = ctx.portrait ? 820 : 1240, H = ctx.portrait ? 1300 : 840;
    const me = ctx.seat;
    const items: Item[] = [{ k: 'rect', x: 10, y: 70, w: W - 20, h: H - 290, r: 16, fill: '#1d4a36' }];
    const tw = 44, th = 60;
    const tileSvg = (t: number, sel = false) => {
      const j = isJoker(t);
      const col = j ? '#8250df' : COLORS[suit(t)];
      return `<rect width="${tw}" height="${th}" rx="7" fill="#fbf7ea" stroke="${sel ? '#d29922' : '#9a8f72'}" stroke-width="1.5"/><rect y="${th - 6}" width="${tw}" height="6" rx="3" fill="#d8ccab"/>` +
        (j ? `<circle cx="${tw / 2}" cy="${th / 2 - 4}" r="13" fill="none" stroke="${col}" stroke-width="3"/><circle cx="${tw / 2 - 5}" cy="${th / 2 - 8}" r="2.2" fill="${col}"/><circle cx="${tw / 2 + 5}" cy="${th / 2 - 8}" r="2.2" fill="${col}"/><path d="M${tw / 2 - 7} ${th / 2}q7 7 14 0" stroke="${col}" stroke-width="2.4" fill="none"/>`
          : `<text x="${tw / 2}" y="${th / 2 + 4}" text-anchor="middle" font-family="'JetBrains Mono',monospace" font-weight="800" font-size="24" fill="${col}">${rank(t)}</text><circle cx="${tw / 2}" cy="${th - 14}" r="3" fill="${col}"/>`);
    };
    // table sets
    let x = 30, y = 90;
    v.table.forEach((g: number[], i: number) => {
      const w = g.length * (tw + 2) + 16;
      if (x + w > W - 30) { x = 30; y += th + 22; }
      items.push({ k: 'rect', id: 'g' + i, x: x - 6, y: y - 6, w, h: th + 12, r: 8, fill: v.turnSets.includes(i) ? 'rgba(210,153,34,.25)' : 'rgba(0,0,0,.18)' });
      g.forEach((t, j) => items.push({ k: 'svg', id: 'tt' + t, x: x + j * (tw + 2), y, w: tw, h: th, html: tileSvg(t), tgt: 'g' + i, hl: 'none' }));
      x += w + 14;
    });
    // opponents
    for (let p = 0; p < v.n; p++) {
      if (p === me) continue;
      const rel = relSeat(p, me, v.n);
      const bx = (W / v.n) * (rel - 0.5) + W / (2 * v.n);
      items.push(...badge(Math.min(W - 90, Math.max(90, bx + W / (2 * v.n))), 36, `${ctx.names[p]} · ${v.racks[p]} tiles${v.melded[p] ? '' : ' · not melded'}`, ctx.acting.includes(p), '', PCOL[p]));
    }
    // my rack
    const rack: number[] = Array.isArray(v.racks[me]) ? v.racks[me] : [];
    const perRow = Math.floor((W - 40) / (tw + 4));
    const ry = H - 200;
    items.push({ k: 'rect', x: 10, y: ry - 14, w: W - 20, h: 190, r: 14, fill: '#3b2a1a' });
    rack.forEach((t, i) => items.push({ k: 'svg', id: 't' + t, x: 24 + (i % perRow) * (tw + 4), y: ry + Math.floor(i / perRow) * (th + 10), w: tw, h: th, html: tileSvg(t), z: 5 }));
    items.push({ k: 'text', x: W - 24, y: ry - 24, t: `Pool ${v.pool}`, size: 16, anchor: 'end', fill: C.fg });
    items.push(...badge(W / 2, ry - 30, ctx.names[me] + (v.melded[me] ? '' : ' · first meld needs 30'), ctx.acting.includes(me), '', PCOL[me]));
    void COLOR_NAMES;
    return { w: W, h: H, bg: '#0d1117', items };
  },
};
export default game;
