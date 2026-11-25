/** The Morris (mill) family on one engine: Three, Four (Achi), Five, Six, Nine and Twelve Men's Morris. */
import type { TurnGame, Level, OptionDef } from '../core/types';
import { search, WIN, type Searchable } from './search';
import { layout, players, note } from './board';
import { C, PCOL, type Item } from '../core/scene';

interface Board { pts: [number, number][]; adj: number[][]; mills: number[][]; size: number }

function build(pts: [number, number][], edges: [number, number][], mills: number[][], size: number): Board {
  const adj: number[][] = pts.map(() => []);
  for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
  return { pts, adj, mills, size };
}

function ringBoard(rings: number, diagonals: boolean): Board {
  const pts: [number, number][] = [], edges: [number, number][] = [], mills: number[][] = [];
  const S = rings * 2; // coordinate span
  for (let k = 0; k < rings; k++) {
    const a = k, b = S - k, m = S / 2;
    const ring: [number, number][] = [[a, a], [m, a], [b, a], [b, m], [b, b], [m, b], [a, b], [a, m]];
    const base = pts.length;
    pts.push(...ring);
    for (let i = 0; i < 8; i++) edges.push([base + i, base + ((i + 1) % 8)]);
    for (let side = 0; side < 4; side++) mills.push([base + side * 2, base + side * 2 + 1, base + ((side * 2 + 2) % 8)]);
    if (k > 0) for (let i = 0; i < 8; i++) if (i % 2 === 1 || diagonals) edges.push([base - 8 + i, base + i]);
  }
  if (rings === 3) {
    for (let i = 1; i < 8; i += 2) mills.push([i, 8 + i, 16 + i]);
    if (diagonals) for (let i = 0; i < 8; i += 2) mills.push([i, 8 + i, 16 + i]);
  }
  return build(pts, edges, mills, S);
}

function smallBoard(): Board {
  const pts: [number, number][] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) pts.push([c, r]);
  const edges: [number, number][] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const i = r * 3 + c; if (c < 2) edges.push([i, i + 1]); if (r < 2) edges.push([i, i + 3]); }
  edges.push([0, 4], [2, 4], [6, 4], [8, 4]);
  const mills = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  return build(pts, edges, mills, 2);
}

export interface MorrisRules { board: 'small' | 'six' | 'nine' | 'twelve'; men: number; /** form a line to win (Three/Four Men's) instead of capturing */ align: boolean; flying?: boolean }

interface S { b: number[]; turn: number; hand: number[]; capture: boolean; moves: number; quiet: number; last: number[]; seed: number; fly: boolean; hist: string[] }

export function makeMorris(rules: MorrisRules, text: { rules: string }): TurnGame<S> {
  const B = rules.board === 'small' ? smallBoard() : rules.board === 'six' ? ringBoard(2, false) : rules.board === 'nine' ? ringBoard(3, false) : ringBoard(3, true);
  const N = B.pts.length;
  const onBoard = (s: S, p: number) => s.b.filter((x) => x === p + 1).length;
  const inMill = (b: number[], i: number) => B.mills.some((m) => m.includes(i) && m.every((j) => b[j] === b[i]));
  const lineOf = (b: number[], p: number) => B.mills.find((m) => m.every((j) => b[j] === p + 1)) || null;

  function canFly(s: S, p: number) { return !rules.align && s.fly && s.hand[p] === 0 && onBoard(s, p) === 3; }

  type Mv = { k: 'place' | 'move' | 'take'; from?: number; to: number };
  function moves(s: S): Mv[] {
    const p = s.turn;
    if (s.capture) {
      const opp = s.b.map((v, i) => (v === 2 - p ? i : -1)).filter((i) => i >= 0);
      const free = opp.filter((i) => !inMill(s.b, i));
      return (free.length ? free : opp).map((i) => ({ k: 'take' as const, to: i }));
    }
    if (s.hand[p] > 0) return s.b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0).map((i) => ({ k: 'place' as const, to: i }));
    const out: Mv[] = [];
    const fly = canFly(s, p);
    for (let i = 0; i < N; i++) {
      if (s.b[i] !== p + 1) continue;
      const tos = fly ? s.b.map((v, j) => (v ? -1 : j)).filter((j) => j >= 0) : B.adj[i].filter((j) => !s.b[j]);
      for (const j of tos) out.push({ k: 'move', from: i, to: j });
    }
    return out;
  }

  function outcome(s: S): { w: number[]; text: string } | null {
    if (rules.align) {
      for (const p of [0, 1]) if (lineOf(s.b, p)) return { w: [p], text: 'Three in a row' };
      if (!s.capture && !moves(s).length) return { w: [1 - s.turn], text: 'No legal move' };
      if (s.quiet >= 60) return { w: [], text: 'Draw — 30 moves each without a line' };
      return null;
    }
    for (const p of [0, 1]) if (s.hand[p] === 0 && onBoard(s, p) < 3) return { w: [1 - p], text: 'Reduced to two pieces' };
    if (!s.capture && !moves(s).length) {
      if (rules.board === 'twelve' && s.b.every((x) => x)) return { w: [], text: 'Board full — draw' };
      return { w: [1 - s.turn], text: 'No legal move' };
    }
    if (s.quiet >= 100) return { w: [], text: 'Draw — 50 moves each without a capture' };
    const key = s.b.join('') + s.turn;
    if (s.hist.filter((h) => h === key).length >= 3) return { w: [], text: 'Draw by repetition' };
    return null;
  }

  function apply(s: S, m: Mv): S {
    const t: S = { ...s, b: s.b.slice(), hand: s.hand.slice(), hist: s.hist };
    const p = s.turn;
    if (m.k === 'take') {
      t.b[m.to] = 0; t.capture = false; t.turn = 1 - p; t.quiet = 0; t.last = [m.to];
    } else {
      if (m.k === 'place') { t.b[m.to] = p + 1; t.hand[p]--; t.last = [m.to]; }
      else { t.b[m.from!] = 0; t.b[m.to] = p + 1; t.last = [m.from!, m.to]; }
      t.moves++;
      t.quiet = s.quiet + 1;
      if (!rules.align && inMill(t.b, m.to)) t.capture = true;
      else t.turn = 1 - p;
    }
    if (!t.capture && t.hand[0] + t.hand[1] === 0) t.hist = [...s.hist.slice(-40), t.b.join('') + t.turn];
    return t;
  }

  const AI: Searchable<S, Mv> = {
    moves,
    play: apply,
    turn: (s) => s.turn,
    terminal: (s) => { const o = outcome(s); return !o ? null : !o.w.length ? 0 : o.w[0] === s.turn ? WIN : -WIN; },
    evaluate: (s) => {
      const me = s.turn, op = 1 - me;
      let v = (onBoard(s, me) + s.hand[me] - onBoard(s, op) - s.hand[op]) * 100;
      for (const m of B.mills) {
        let a = 0, b = 0;
        for (const j of m) { if (s.b[j] === me + 1) a++; else if (s.b[j] === op + 1) b++; }
        if (a === 2 && !b) v += rules.align ? 40 : 18;
        if (b === 2 && !a) v -= rules.align ? 45 : 20;
        if (a === 3) v += 10;
        if (b === 3) v -= 10;
      }
      if (s.hand[me] + s.hand[op] === 0) {
        const mob = (p: number) => { const t = { ...s, turn: p, capture: false }; return moves(t).length; };
        v += (mob(me) - mob(op)) * 4;
      }
      if (s.capture) v += 60;
      return v;
    },
    key: (s) => s.b.join('') + s.turn + (s.capture ? 'x' : '') + s.hand.join(','),
  };

  const act = (m: Mv) => ({ k: m.k, from: m.from, to: m.to, path: m.k === 'move' ? ['p' + m.from, 'p' + m.to] : ['p' + m.to] });
  const options: OptionDef[] = rules.board === 'nine' ? [{ key: 'fly', label: 'Flying with three pieces', type: 'toggle', default: true }] : [];

  return {
    kind: 'turn',
    rules: text.rules,
    options,
    workerBot: true,
    engine: {
      setup: (o) => ({ b: Array(N).fill(0), turn: 0, hand: [rules.men, rules.men], capture: false, moves: 0, quiet: 0, last: [], seed: o.seed, fly: rules.flying ?? o.options.fly !== false, hist: [] }),
      toAct: (s) => (outcome(s) ? [] : [s.turn]),
      legal: (s, seat) => (seat !== s.turn ? [] : moves(s).map(act)),
      apply: (s, a) => apply(s, { k: a.k, from: a.from, to: a.to }),
      result: (s) => { const o = outcome(s); return o ? { winners: o.w, draw: !o.w.length, text: o.text } : null; },
      status: (s, seat) => {
        if (outcome(s) || seat !== s.turn) return '';
        if (s.capture) return 'Mill! Remove one of your opponent\'s pieces';
        if (s.hand[seat] > 0) return `Place a piece (${s.hand[seat]} left)`;
        return canFly(s, seat) ? 'Fly a piece to any empty point' : 'Move a piece along a line';
      },
      bot: (s, _seat, level: Level) => act(level === 1 ? search(AI, s, { depth: 1, ms: 150, noise: 30 }) : level === 2 ? search(AI, s, { depth: 3, ms: 600, noise: 4 }) : search(AI, s, { depth: 8, ms: 2000 })),
    },
    sound: (a) => (a.k === 'take' ? 'capture' : 'place'),
    scene: (s, ctx) => {
      const span = B.size, unit = Math.floor(600 / span), pad = 50;
      const bw = span * unit + pad * 2;
      const L = layout(ctx, bw, bw);
      const P = (i: number) => ({ x: L.bx + pad + B.pts[i][0] * unit, y: L.by + pad + B.pts[i][1] * unit });
      const items: Item[] = [{ k: 'rect', x: L.bx, y: L.by, w: bw, h: bw, r: 18, fill: '#d9b77e' }];
      const seen = new Set<string>();
      B.adj.forEach((l, a) => l.forEach((b) => {
        const k = a < b ? a + ':' + b : b + ':' + a;
        if (seen.has(k)) return;
        seen.add(k);
        const p = P(a), q = P(b);
        items.push({ k: 'line', x: p.x, y: p.y, x2: q.x, y2: q.y, stroke: '#4a3418', sw: 5 });
      }));
      const r = Math.min(34, unit * 0.36);
      for (let i = 0; i < N; i++) {
        const p = P(i);
        items.push({ k: 'circle', id: 'p' + i, x: p.x, y: p.y, r: r * 0.42, fill: '#4a3418', hl: 'dot', occ: !!s.b[i] });
      }
      s.b.forEach((v, i) => {
        if (!v) return;
        const p = P(i);
        items.push({ k: 'piece', id: 'pc' + i, x: p.x, y: p.y, r, shape: 'disc', fill: v === 1 ? '#1d1d1f' : '#f4f4f0', stroke: s.last.includes(i) ? C.gold : '#000', tgt: 'p' + i, top: true, z: 3 });
      });
      const o = outcome(s);
      items.push(...players(L, [0, 1].map((p) => ({
        name: ctx.names[p], active: !o && s.turn === p, extra: rules.align ? (s.hand[p] ? `${s.hand[p]} to place` : '') : `${s.hand[p] ? s.hand[p] + ' in hand · ' : ''}${onBoard(s, p)} on board`,
        col: PCOL[p ? 3 : 0], swatch: { k: 'circle', x: 0, y: 0, r: 12, fill: p ? '#f4f4f0' : '#1d1d1f', stroke: '#888', sw: 2, z: 52 } as Item,
      }))));
      if (!L.portrait && s.capture && !o) items.push(note(L, 0, 'Mill formed — remove a piece', { fill: C.gold }));
      return { w: L.W, h: L.H, items };
    },
  };
}
