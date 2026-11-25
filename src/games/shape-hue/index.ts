import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { players, note, type Layout } from '../../kits/board';

/** tile id t: shape = t % 36 / 6 | 0, colour = t % 6 (three copies of each of the 36 tiles) */
interface S { bag: number[]; hands: number[][]; board: Record<string, number>; pending: string[]; turn: number; scores: number[]; turnPts: number; phase: 'play' | 'over'; swapMode: boolean; marked: number[]; seed: number; last: string[]; lastPts: number; passes: number }

const shapeOf = (t: number) => Math.floor((t % 36) / 6), colorOf = (t: number) => t % 6;
const HUES = ['#e5534b', '#f0883e', '#e3b341', '#3fb950', '#4493f8', '#bc8cff'];
const K = (r: number, c: number) => `${r}_${c}`;
const P = (k: string) => k.split('_').map(Number) as [number, number];

/** the run of tiles through k along a direction (including k) */
function run(b: Record<string, number>, k: string, horiz: boolean): string[] {
  const [r, c] = P(k), out = [k];
  for (const d of [-1, 1]) { let n = 1; for (;;) { const kk = horiz ? K(r, c + d * n) : K(r + d * n, c); if (b[kk] === undefined) break; out.push(kk); n++; } }
  return out;
}
function validLine(b: Record<string, number>, ks: string[]) {
  if (ks.length > 6) return false;
  const ts = ks.map((k) => b[k] % 36);
  if (new Set(ts).size !== ts.length) return false;
  return ts.every((t) => shapeOf(t) === shapeOf(ts[0])) || ts.every((t) => colorOf(t) === colorOf(ts[0]));
}
function canPut(s: S, t: number, k: string): boolean {
  if (s.board[k] !== undefined) return false;
  const b = { ...s.board, [k]: t };
  const [r, c] = P(k);
  const empty = !Object.keys(s.board).length;
  if (!empty && ![K(r - 1, c), K(r + 1, c), K(r, c - 1), K(r, c + 1)].some((x) => s.board[x] !== undefined)) return false;
  if (s.pending.length) {
    const ps = [...s.pending, k].map(P);
    const sameRow = ps.every((p) => p[0] === ps[0][0]), sameCol = ps.every((p) => p[1] === ps[0][1]);
    if (!sameRow && !sameCol) return false;
    // the new tiles must be joined into one unbroken line
    const line = run(b, s.pending[0], sameRow);
    if (![...s.pending, k].every((x) => line.includes(x))) return false;
  }
  for (const h of [true, false]) { const l = run(b, k, h); if (l.length > 1 && !validLine(b, l)) return false; }
  return true;
}
function turnScore(b: Record<string, number>, pending: string[]): number {
  if (!pending.length) return 0;
  const lines = new Set<string>();
  let pts = 0;
  for (const k of pending) for (const h of [true, false]) {
    const l = run(b, k, h);
    if (l.length < 2) continue;
    const id = (h ? 'h' : 'v') + l.slice().sort().join('|');
    if (lines.has(id)) continue;
    lines.add(id);
    pts += l.length + (l.length === 6 ? 6 : 0);
  }
  return pts || 1;
}
function candidates(s: S): string[] {
  const ks = Object.keys(s.board);
  if (!ks.length) return [K(0, 0)];
  const out = new Set<string>();
  for (const k of ks) { const [r, c] = P(k); for (const x of [K(r - 1, c), K(r + 1, c), K(r, c - 1), K(r, c + 1)]) if (s.board[x] === undefined) out.add(x); }
  return [...out];
}
function puts(s: S): [number, string][] {
  const out: [number, string][] = [], seen = new Set<string>();
  for (const t of s.hands[s.turn]) {
    if (seen.has(String(t % 36))) continue; // identical tiles: one is enough
    seen.add(String(t % 36));
    for (const k of candidates(s)) if (canPut(s, t, k)) out.push([t, k]);
  }
  return out;
}

function put(s0: S, t: number, k: string): S {
  const s: S = { ...s0, board: { ...s0.board, [k]: t }, pending: [...s0.pending, k], hands: s0.hands.map((h) => h.slice()) };
  s.hands[s.turn].splice(s.hands[s.turn].indexOf(t), 1);
  return s;
}
function endTurn(s0: S): S {
  const s: S = { ...s0, hands: s0.hands.map((h) => h.slice()), scores: s0.scores.slice(), bag: s0.bag.slice() };
  const pts = turnScore(s.board, s.pending);
  s.scores[s.turn] += pts; s.lastPts = pts; s.last = s.pending; s.pending = []; s.passes = 0;
  while (s.hands[s.turn].length < 6 && s.bag.length) s.hands[s.turn].push(s.bag.pop()!);
  if (!s.hands[s.turn].length) { s.scores[s.turn] += 6; s.phase = 'over'; return s; }
  s.turn = (s.turn + 1) % s.hands.length;
  return s;
}

/** the computer looks for the best line it can lay down this turn */
function bestPlay(s: S, level: Level): string[] | null {
  let best: { pts: number; seq: [number, string][] } = { pts: 0, seq: [] };
  const budget = { n: level === 1 ? 300 : level === 2 ? 3000 : 20000 };
  const dfs = (st: S, seq: [number, string][]) => {
    if (--budget.n < 0) return;
    if (seq.length) {
      let pts = turnScore(st.board, st.pending);
      if (!st.hands[st.turn].length && !st.bag.length) pts += 6;
      if (pts > best.pts || (pts === best.pts && seq.length > best.seq.length)) best = { pts, seq };
    }
    let opts = puts(st);
    if (!seq.length && opts.length > 60) opts = opts.map((o) => ({ o, v: turnScore({ ...st.board, [o[1]]: o[0] }, [o[1]]) })).sort((a, b) => b.v - a.v).slice(0, 60).map((x) => x.o);
    for (const [t, k] of opts) dfs(put(st, t, k), [...seq, [t, k]]);
  };
  dfs(s, []);
  if (!best.seq.length) return null;
  if (level === 1 && best.seq.length > 1 && R.chance(0.5)) best.seq = best.seq.slice(0, 1);
  return best.seq.map(([t, k]) => t + '@' + k);
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Score the most points by making lines of tiles that share a **shape** or a **colour**.

## A turn
- **Play** one or more tiles in a single row or column, joined to the tiles already on the table. Every line they form must be all one colour with different shapes, or all one shape with different colours — never the same tile twice. A line can be at most six long.
- Or **swap** any of your tiles for new ones from the bag.

## Scoring
Each line you make or extend scores one point per tile in it. Completing a line of six (a full set) scores **6 extra**. The first player to use all their tiles once the bag is empty ends the game and scores 6 more.

Tap a tile in your hand, then a highlighted square. **Done** ends your turn; **Take back** lifts your last tile.`,
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { bag: [], hands: [], board: {}, pending: [], turn: 0, scores: Array(o.players).fill(0), turnPts: 0, phase: 'play', swapMode: false, marked: [], seed: o.seed, last: [], lastPts: 0, passes: 0 }; const r = rng(s); s.bag = r.shuffle(Array.from({ length: 108 }, (_, i) => i)); s.hands = Array.from({ length: o.players }, () => s.bag.splice(-6)); return s; },
    toAct: (s) => (s.phase === 'over' ? [] : [s.turn]),
    legal: (s, seat) => {
      if (s.phase === 'over' || seat !== s.turn) return [];
      if (s.swapMode) {
        const out: Action[] = s.hands[seat].map((t) => ({ k: 'mark', t, path: ['h' + t] }));
        if (s.marked.length && s.bag.length >= s.marked.length) out.push({ k: 'swap', path: ['@swap'], label: `Swap ${s.marked.length}` });
        out.push({ k: 'mode', path: ['@cancel'], label: 'Cancel' });
        return out;
      }
      const out: Action[] = [];
      for (const t of s.hands[seat]) for (const k of candidates(s)) if (canPut(s, t, k)) out.push({ k: 'put', t, at: k, path: ['h' + t, 'g' + k] });
      if (s.pending.length) { out.push({ k: 'end', path: ['@end'], label: `Done (+${turnScore(s.board, s.pending)})` }); out.push({ k: 'back', path: ['@back'], label: 'Take back' }); }
      else if (s.bag.length) out.push({ k: 'mode', path: ['@swapmode'], label: 'Swap tiles…' });
      if (!s.pending.length && !out.some((a) => a.k === 'put') && !s.bag.length) out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
      return out;
    },
    apply: (s0, a, seat) => {
      if (a.k === 'put') return put(s0, a.t, a.at);
      if (a.k === 'end') return endTurn(s0);
      const s: S = { ...s0, hands: s0.hands.map((h) => h.slice()), board: { ...s0.board }, marked: s0.marked.slice(), bag: s0.bag.slice() };
      if (a.k === 'back') { const k = s.pending[s.pending.length - 1]; s.hands[seat].push(s.board[k]); delete s.board[k]; s.pending = s.pending.slice(0, -1); return s; }
      if (a.k === 'mode') { s.swapMode = !s.swapMode; s.marked = []; return s; }
      if (a.k === 'mark') { s.marked = s.marked.includes(a.t) ? s.marked.filter((x) => x !== a.t) : [...s.marked, a.t]; return s; }
      if (a.k === 'swap') {
        const r = rng(s);
        s.hands[seat] = s.hands[seat].filter((t) => !s.marked.includes(t));
        const drawn = s.bag.splice(-s.marked.length);
        s.hands[seat].push(...drawn);
        s.bag.push(...s.marked); s.bag = r.shuffle(s.bag);
        s.marked = []; s.swapMode = false; s.last = []; s.lastPts = 0;
        s.turn = (s.turn + 1) % s.hands.length;
        return s;
      }
      // pass: nobody can do anything for a full round → game over
      s.passes = s0.passes + 1; s.turn = (s.turn + 1) % s.hands.length;
      if (s.passes >= s.hands.length) s.phase = 'over';
      return s;
    },
    view: (s, seat) => ({ ...s, bag: s.bag.map(() => -1), hands: s.hands.map((h, i) => (i === seat || s.phase === 'over' ? h : h.map(() => -1))) }),
    result: (s) => { if (s.phase !== 'over') return null; const best = Math.max(...s.scores); return { winners: s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: s.scores }; },
    status: (s, seat) => (s.phase === 'over' || seat !== s.turn ? (s.lastPts ? `Last turn scored ${s.lastPts}` : '') : s.swapMode ? 'Tap the tiles to swap, then Swap' : s.pending.length ? `This turn: ${turnScore(s.board, s.pending)} — add more or press Done` : 'Tap a tile, then a square'),
    bot: (s, seat, level: Level) => {
      const L = game.engine.legal(s, seat);
      if (s.swapMode) {
        const un = s.hands[seat].find((t) => !s.marked.includes(t));
        if (un !== undefined && s.marked.length < Math.min(s.bag.length, s.hands[seat].length)) return L.find((a) => a.k === 'mark' && a.t === un)!;
        return L.find((a) => a.k === 'swap') || L.find((a) => a.k === 'mode')!;
      }
      if (s.pending.length) {
        // continue a planned line, or finish
        const plan = bestPlay({ ...s, pending: s.pending }, level);
        if (plan) {
          const seq = plan.map((x) => { const [t, k] = x.split('@'); return { t: +t, k }; });
          const nextPut = seq[0];
          const extra = turnScore({ ...s.board, [nextPut.k]: nextPut.t }, [...s.pending, nextPut.k]) > turnScore(s.board, s.pending);
          if (extra) { const a = L.find((x) => x.k === 'put' && x.at === nextPut.k && s.hands[seat].includes(x.t) && x.t % 36 === nextPut.t % 36); if (a) return a; }
        }
        return L.find((a) => a.k === 'end')!;
      }
      const plan = bestPlay(s, level);
      if (!plan) {
        if (s.bag.length) {
          // swap everything (simple and effective)
          return L.find((a) => a.k === 'mode')!;
        }
        return L.find((a) => a.k === 'pass') || L[0];
      }
      const [t, k] = plan[0].split('@');
      return L.find((a) => a.k === 'put' && a.at === k && a.t % 36 === +t % 36)!;
    },
  },
  sound: (a) => (a.k === 'put' ? 'place' : a.k === 'end' ? 'chime' : 'click'),
  scene: (v: S, ctx) => {
    const me = Math.max(0, ctx.seat), T = 56;
    const keys = [...Object.keys(v.board), ...ctx.legal.filter((a) => a.at).map((a) => a.at as string), K(0, 0)];
    const rs = keys.map((k) => P(k)[0]), cs = keys.map((k) => P(k)[1]);
    const r0 = Math.min(...rs) - 1, r1 = Math.max(...rs) + 1, c0 = Math.min(...cs) - 1, c1 = Math.max(...cs) + 1;
    const scale = Math.min(1, 760 / ((c1 - c0 + 1) * T), 620 / ((r1 - r0 + 1) * T)), t = T * scale;
    const bw = (c1 - c0 + 1) * t, bh = (r1 - r0 + 1) * t;
    const W = ctx.portrait ? 800 : 1220, H = ctx.portrait ? 1100 : 820;
    const ox = (ctx.portrait ? 400 : 420) - bw / 2, oy = (ctx.portrait ? 340 : 340) - bh / 2;
    const items: Item[] = [{ k: 'rect', x: 20, y: 20, w: ctx.portrait ? 760 : 800, h: ctx.portrait ? 660 : 640, r: 16, fill: '#1b2027' }];
    const tile = (x: number, y: number, tt: number, size: number, extra: Partial<Item> = {}) => {
      items.push({ k: 'rect', x, y, w: size - 3, h: size - 3, r: size * 0.15, fill: '#0d1117', stroke: '#30363d', sw: 1.5, ...(extra as any) });
      if (tt < 0) return;
      const cx = x + size / 2 - 1.5, cy = y + size / 2 - 1.5, rr = size * 0.3, col = HUES[colorOf(tt)];
      const sh = shapeOf(tt);
      const star = (pts: number, inner: number) => { let d = ''; for (let i = 0; i < pts * 2; i++) { const a = (i * Math.PI) / pts - Math.PI / 2, q = i % 2 ? rr * inner : rr; d += (i ? 'L' : 'M') + (cx + q * Math.cos(a)).toFixed(1) + ' ' + (cy + q * Math.sin(a)).toFixed(1); } return d + 'Z'; };
      if (sh === 0) items.push({ k: 'circle', x: cx, y: cy, r: rr, fill: col, tgt: (extra as any).id });
      else if (sh === 1) items.push({ k: 'rect', x: cx - rr * 0.85, y: cy - rr * 0.85, w: rr * 1.7, h: rr * 1.7, fill: col, tgt: (extra as any).id });
      else if (sh === 2) items.push({ k: 'path', x: 0, y: 0, d: `M${cx} ${cy - rr}L${cx + rr} ${cy}L${cx} ${cy + rr}L${cx - rr} ${cy}Z`, fill: col, tgt: (extra as any).id });
      else if (sh === 3) items.push({ k: 'path', x: 0, y: 0, d: star(4, 0.42), fill: col, tgt: (extra as any).id });
      else if (sh === 4) items.push({ k: 'path', x: 0, y: 0, d: `M${cx - rr * 0.32} ${cy - rr}h${rr * 0.64}v${rr * 0.68}h${rr * 0.68}v${rr * 0.64}h${-rr * 0.68}v${rr * 0.68}h${-rr * 0.64}v${-rr * 0.68}h${-rr * 0.68}v${-rr * 0.64}h${rr * 0.68}Z`, fill: col, tgt: (extra as any).id });
      else items.push({ k: 'path', x: 0, y: 0, d: star(8, 0.55), fill: col, tgt: (extra as any).id });
    };
    const targets = new Set(ctx.legal.filter((a) => a.at).map((a) => a.at as string));
    for (const k of targets) { const [r, c] = P(k); items.push({ k: 'rect', id: 'g' + k, x: ox + (c - c0) * t, y: oy + (r - r0) * t, w: t - 3, h: t - 3, r: t * 0.15, fill: 'rgba(88,166,255,0.08)', hl: 'soft' }); }
    for (const [k, tt] of Object.entries(v.board)) { const [r, c] = P(k); tile(ox + (c - c0) * t, oy + (r - r0) * t, tt, t, { stroke: v.pending.includes(k) ? C.gold : v.last.includes(k) ? '#8b949e' : '#30363d', sw: v.pending.includes(k) ? 3 : 1.5 } as any); }
    // hand
    const hy = ctx.portrait ? 720 : 690, hx = 60;
    items.push({ k: 'text', x: hx, y: hy - 14, t: v.swapMode ? 'Choose tiles to swap' : 'Your tiles', size: 17, fill: C.muted, anchor: 'start' });
    v.hands[me].forEach((tt, i) => tile(hx + i * 84, hy, tt, 78, { id: tt >= 0 ? 'h' + tt : undefined, stroke: v.marked.includes(tt) ? C.gold : '#30363d', sw: v.marked.includes(tt) ? 4 : 1.5, hl: 'soft' } as any));
    const L: Layout = { W, H, bx: 0, by: 0, px: ctx.portrait ? 40 : 850, py: ctx.portrait ? 830 : 20, pw: ctx.portrait ? 720 : 330, ph: 300, portrait: ctx.portrait };
    items.push(...players(L, v.scores.map((sc, p) => ({ name: ctx.names[p], active: v.phase !== 'over' && v.turn === p, extra: String(sc), col: PCOL[p] }))));
    if (!ctx.portrait) items.push(note(L, 3, `${v.bag.length} tiles in the bag`));
    return { w: W, h: H, items };
  },
};
export default game;
