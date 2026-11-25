import type { TurnGame, Level, Action } from '../../core/types';
import { rng, R } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { ensureTileDefs, tileSvg } from '../../kits/mjtiles';

/** tile t encodes (a, b) with a <= b; the line of play holds [left, right] pairs in display order */
interface S { np: number; variant: 'draw' | 'block' | 'fives'; target: number; hands: number[][]; yard: number[]; line: [number, number][]; turn: number; scores: number[]; phase: 'play' | 'between' | 'over'; passes: number; msg: string; lastWinner: number; seed: number; last: number; round: number }

const TILES: [number, number][] = [];
for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) TILES.push([a, b]);
const pipsOf = (t: number) => TILES[t][0] + TILES[t][1];
const handPips = (h: number[]) => h.reduce((a, t) => a + pipsOf(t), 0);
const ends = (s: S) => (s.line.length ? [s.line[0][0], s.line[s.line.length - 1][1]] : null);

function deal(s: S) {
  const r = rng(s);
  const all = r.shuffle(TILES.map((_, i) => i));
  const n = s.np === 2 ? 7 : s.variant === 'block' ? 7 : 5;
  s.hands = Array.from({ length: s.np }, () => all.splice(0, n));
  s.yard = all; s.line = []; s.passes = 0; s.phase = 'play'; s.last = -1;
  if (s.lastWinner >= 0) s.turn = s.lastWinner;
  else {
    // the highest double starts the first round
    let best = -1, who = 0;
    s.hands.forEach((h, p) => h.forEach((t) => { const [a, b] = TILES[t]; if (a === b && a > best) { best = a; who = p; } }));
    s.turn = who;
  }
}

function playsFor(s: S, p: number): { t: number; side: 'L' | 'R' }[] {
  const e = ends(s), out: { t: number; side: 'L' | 'R' }[] = [];
  for (const t of s.hands[p]) {
    const [a, b] = TILES[t];
    if (!e) { out.push({ t, side: 'R' }); continue; }
    if (a === e[0] || b === e[0]) out.push({ t, side: 'L' });
    if ((a === e[1] || b === e[1]) && !(e[0] === e[1] && out.some((x) => x.t === t))) out.push({ t, side: 'R' });
  }
  return out;
}

function endsCount(s: S) {
  if (!s.line.length) return 0;
  const l = s.line[0], r = s.line[s.line.length - 1];
  if (s.line.length === 1) return l[0] + l[1];
  return (l[0] === l[1] ? 2 * l[0] : l[0]) + (r[0] === r[1] ? 2 * r[1] : r[1]);
}

function endRound(s: S, winner: number, blocked: boolean) {
  let pts: number;
  if (blocked) {
    const totals = s.hands.map(handPips), low = Math.min(...totals);
    winner = totals.indexOf(low);
    pts = totals.reduce((a, x, i) => a + (i === winner ? 0 : x), 0) - (s.np === 2 ? low : 0);
  } else pts = s.hands.reduce((a, h, i) => a + (i === winner ? 0 : handPips(h)), 0);
  if (s.variant === 'fives') pts = Math.round(pts / 5) * 5;
  s.scores[winner] += Math.max(0, pts);
  s.lastWinner = winner;
  s.msg = `${blocked ? 'Blocked! ' : 'Domino! '}+${Math.max(0, pts)}`;
  s.phase = s.scores.some((x) => x >= s.target) ? 'over' : 'between';
}

function apply(s0: S, a: Action, seat: number): S {
  const s: S = { ...s0, hands: s0.hands.map((h) => h.slice()), yard: s0.yard.slice(), line: s0.line.slice(), scores: s0.scores.slice() };
  if (a.k === 'draw') { s.hands[seat].push(s.yard.pop()!); s.msg = ''; return s; }
  if (a.k === 'pass') {
    s.passes++; s.turn = (s.turn + 1) % s.np; s.msg = 'Pass';
    if (s.passes >= s.np) endRound(s, -1, true);
    return s;
  }
  const [x, y] = TILES[a.t], e = ends(s);
  s.hands[seat].splice(s.hands[seat].indexOf(a.t), 1);
  if (!e) s.line = [[x, y]];
  else if (a.side === 'L') s.line = [[x === e[0] ? y : x, e[0]], ...s.line];
  else s.line = [...s.line, [e[1], x === e[1] ? y : x]];
  s.last = a.t; s.passes = 0; s.msg = '';
  if (s.variant === 'fives') { const c = endsCount(s); if (c && c % 5 === 0) { s.scores[seat] += c; s.msg = `+${c}!`; if (s.scores[seat] >= s.target) { s.phase = 'over'; return s; } } }
  if (!s.hands[seat].length) { endRound(s, seat, false); return s; }
  s.turn = (s.turn + 1) % s.np;
  return s;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be first to the target score by emptying your hand before the others.

## Play
- The highest double starts the first round; afterwards the winner of the last round starts.
- On your turn, play a domino from your hand that matches one of the two open ends of the line.
- **Draw game:** if you cannot play, draw from the boneyard until you can. **Block game:** if you cannot play, you pass.
- When a player plays their last domino, they score the spots left in everyone else's hand. If nobody can play, the lightest hand wins the round.

## All Fives
After every play, if the two open ends add up to a multiple of five, you score that many points (a double at an end counts both halves). Round winnings are rounded to the nearest five.`,
  options: [
    { key: 'variant', label: 'Game', type: 'select', default: 'draw', choices: [{ value: 'draw', label: 'Draw' }, { value: 'block', label: 'Block' }, { value: 'fives', label: 'All Fives' }] },
    { key: 'target', label: 'Play to', type: 'select', default: 100, choices: [{ value: 50, label: '50' }, { value: 100, label: '100' }, { value: 150, label: '150' }] },
  ],
  engine: {
    hidden: true,
    setup: (o) => { const s: S = { np: o.players, variant: o.options.variant || 'draw', target: o.options.target || 100, hands: [], yard: [], line: [], turn: 0, scores: Array(o.players).fill(0), phase: 'play', passes: 0, msg: '', lastWinner: -1, seed: o.seed, last: -1, round: 1 }; deal(s); return s; },
    toAct: (s) => (s.phase === 'play' ? [s.turn] : []),
    legal: (s, seat) => {
      if (s.phase !== 'play' || seat !== s.turn) return [];
      const ps = playsFor(s, seat);
      if (ps.length) {
        const out: Action[] = [];
        for (const t of [...new Set(ps.map((p) => p.t))]) {
          const sides = ps.filter((p) => p.t === t);
          sides.forEach((p) => out.push({ k: 'play', t, side: p.side, path: sides.length > 1 ? ['t' + t, 'end' + p.side] : ['t' + t] }));
        }
        return out;
      }
      if (s.variant !== 'block' && s.yard.length > (s.np === 2 ? 0 : 0)) return [{ k: 'draw', path: ['@draw'], label: 'Draw' }];
      return [{ k: 'pass', path: ['@pass'], label: 'Pass' }];
    },
    apply,
    advance: (s0) => { const s: S = { ...s0, scores: s0.scores.slice() }; s.round++; deal(s); return s; },
    pause: () => 3500,
    view: (s, seat) => ({ ...s, yard: s.yard.map(() => -1), hands: s.hands.map((h, i) => (i === seat || s.phase !== 'play' ? h : h.map(() => -1))) }),
    result: (s) => { if (s.phase !== 'over') return null; const best = Math.max(...s.scores); return { winners: s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: s.scores }; },
    status: (s, seat) => (s.phase !== 'play' ? s.msg : seat === s.turn ? (playsFor(s, seat).length ? 'Play a domino' : s.variant === 'block' || !s.yard.length ? 'No move — pass' : 'No move — draw') : s.msg),
    bot: (s, seat, level: Level) => {
      const L = game.engine.legal(s, seat);
      if (L[0].k !== 'play') return L[0];
      if (level === 1) return R.pick(L);
      const myEnds = (a: Action) => { const t = apply(s, a, seat); return ends(t); };
      const scored = L.map((a) => {
        const [x, y] = TILES[a.t];
        let v = pipsOf(a.t) + (x === y ? 4 : 0);
        if (s.variant === 'fives') { const t = apply(s, a, seat); v += (t.scores[seat] - s.scores[seat]) * 3; }
        // keep ends I can follow
        const e = myEnds(a);
        if (e) { const rest = s.hands[seat].filter((t) => t !== a.t); v += rest.filter((t) => TILES[t].includes(e[0]) || TILES[t].includes(e[1])).length * (level === 3 ? 2 : 1); }
        return { a, v };
      });
      return scored.sort((p, q) => q.v - p.v)[0].a;
    },
  },
  sound: (a) => (a.k === 'play' ? 'place' : a.k === 'draw' ? 'deal' : 'click'),
  scene: (v: S, ctx) => {
    ensureTileDefs();
    const me = Math.max(0, ctx.seat), W = 1240, H = ctx.portrait ? 1100 : 820;
    const items: Item[] = [{ k: 'rect', x: 0, y: 0, w: W, h: H, fill: '#1d4d34' }];
    const dom = (cx: number, cy: number, l: number, r: number, mode: 'h' | 'v', id?: string, hl?: boolean) => {
      const lo = Math.min(l, r), hi = Math.max(l, r);
      const rot = mode === 'v' ? (l > r ? 180 : 0) : l <= r ? -90 : 90;
      items.push({ k: 'svg', id, x: cx - 30, y: cy - 40, w: 60, h: 80, html: `<g transform="translate(30 40) rotate(${rot}) translate(-30 -40)">${tileSvg(`dm-${lo}-${hi}`, { depth: 3 })}</g>`, z: 2, hl: hl ? undefined : 'none' } as Item);
    };
    // the line of play snakes outwards from the centre
    const n = v.line.length, mid = Math.floor(n / 2), cx0 = W / 2, cy0 = ctx.portrait ? 420 : 360, step = 84, rowH = 104, half = Math.floor((W - 200) / 2 / step);
    const posOf = (k: number) => {
      const off = k - mid, side = off < 0 ? -1 : 1, d = Math.abs(off), row = Math.floor(d / half), col = d % half;
      const x = row % 2 === 0 ? cx0 + side * col * step : cx0 + side * (half - 1 - col) * step;
      return { x, y: cy0 + side * row * rowH, flip: row % 2 === 1 };
    };
    v.line.forEach(([l, r], k) => {
      const p = posOf(k);
      dom(p.x, p.y, p.flip ? r : l, p.flip ? l : r, l === r ? 'v' : 'h');
    });
    if (n) for (const [side, k] of [['L', -1], ['R', n]] as const) {
      const p = posOf(k);
      items.push({ k: 'rect', id: 'end' + side, x: p.x - 40, y: p.y - 36, w: 80, h: 72, r: 10, fill: 'rgba(255,255,255,0.05)', stroke: 'rgba(255,255,255,0.2)', dash: '6 5', hl: 'soft' });
    }
    // hands
    const hand = v.hands[me], hx = W / 2 - (hand.length * 70) / 2 + 35, hy = H - 70;
    hand.forEach((t, k) => { if (t < 0) return; const [a, b] = TILES[t]; dom(hx + k * 70, hy, a, b, 'v', 't' + t, true); });
    v.hands.forEach((h, p) => {
      if (p === me) return;
      const others = [...Array(v.np).keys()].filter((q) => q !== me), k = others.indexOf(p);
      const x = 60 + k * 420, y = 40;
      items.push({ k: 'text', x, y: y + 8, t: `${ctx.names[p]} · ${h.length} tiles · ${v.scores[p]}`, size: 17, fill: v.turn === p && v.phase === 'play' ? PCOL[p] : C.fg, anchor: 'start', weight: 700 });
      if (v.phase !== 'play') h.forEach((t, j) => { if (t >= 0) { const [a, b] = TILES[t]; items.push({ k: 'text', x: x + j * 46, y: y + 36, t: `${a}|${b}`, size: 15, fill: C.muted, anchor: 'start' }); } });
    });
    items.push({ k: 'text', x: 60, y: H - 150, t: `${ctx.names[me]} · ${v.scores[me]} pts`, size: 18, fill: v.turn === me && v.phase === 'play' ? PCOL[me] : C.fg, anchor: 'start', weight: 800 });
    items.push({ k: 'text', x: W - 60, y: H - 150, t: v.variant === 'block' ? `Block · to ${v.target}` : `${v.yard.length} in the boneyard · to ${v.target}`, size: 16, fill: '#cfe7d6', anchor: 'end' });
    if (v.variant === 'fives' && n) items.push({ k: 'text', x: W - 60, y: 40, t: `Ends: ${endsCount(v)}`, size: 18, fill: C.gold, anchor: 'end' });
    return { w: W, h: H, items, banner: v.phase === 'between' ? v.msg : undefined };
  },
};
export default game;
