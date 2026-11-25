import type { TurnGame, Level } from '../../core/types';
import { search, WIN, type Searchable } from '../../kits/search';
import { layout, players } from '../../kits/board';
import { C, PCOL, type Item } from '../../core/scene';
import { R as Rnd } from '../../core/rng';

interface S { R: number; C: number; lines: number[]; boxes: number[]; turn: number; np: number; scores: number[]; last: number; seed: number }

const H = (s: S) => (s.R + 1) * s.C;
function sides(s: S, b: number) {
  const r = Math.floor(b / s.C), c = b % s.C, h = H(s);
  return [r * s.C + c, (r + 1) * s.C + c, h + r * (s.C + 1) + c, h + r * (s.C + 1) + c + 1];
}
/** boxes touching line k */
function boxesOf(s: S, k: number): number[] {
  const h = H(s), out: number[] = [];
  if (k < h) { const r = Math.floor(k / s.C), c = k % s.C; if (r > 0) out.push((r - 1) * s.C + c); if (r < s.R) out.push(r * s.C + c); }
  else { const j = k - h, r = Math.floor(j / (s.C + 1)), c = j % (s.C + 1); if (c > 0) out.push(r * s.C + c - 1); if (c < s.C) out.push(r * s.C + c); }
  return out;
}
const count = (s: S, b: number) => sides(s, b).filter((k) => s.lines[k]).length;
const done = (s: S) => s.boxes.every((x) => x);

function draw(s: S, k: number): S {
  const t: S = { ...s, lines: s.lines.slice(), boxes: s.boxes.slice(), scores: s.scores.slice(), last: k };
  t.lines[k] = s.turn + 1;
  let made = 0;
  for (const b of boxesOf(t, k)) if (!t.boxes[b] && count(t, b) === 4) { t.boxes[b] = s.turn + 1; t.scores[s.turn]++; made++; }
  if (!made) t.turn = (s.turn + 1) % s.np;
  return t;
}
const free = (s: S) => s.lines.map((v, k) => (v ? -1 : k)).filter((k) => k >= 0);
const completes = (s: S, k: number) => boxesOf(s, k).some((b) => count(s, b) === 3);
const safe = (s: S, k: number) => !boxesOf(s, k).some((b) => count(s, b) === 2);

/** size of the chain of boxes the opponent would collect after line k is drawn */
function giveaway(s: S, k: number) {
  let t = draw({ ...s, turn: 0, np: 2 }, k);
  if (t.turn === 0) return 0; // our own box — not a giveaway
  let got = 0;
  for (let guard = 0; guard < 200; guard++) {
    const c = free(t).find((x) => completes(t, x));
    if (c === undefined) break;
    const before = t.scores[1];
    t = draw({ ...t, turn: 1 }, c);
    got += t.scores[1] - before;
  }
  return got;
}

const AI: Searchable<S, number> = {
  moves: (s) => { const f = free(s); const c = f.filter((k) => completes(s, k)); return c.length ? [...c, ...f.filter((k) => !c.includes(k))] : f; },
  play: draw,
  turn: (s) => s.turn,
  terminal: (s) => { if (!done(s)) return null; const d = s.scores[s.turn] - s.scores[1 - s.turn]; return d > 0 ? WIN + d : d < 0 ? -WIN + d : 0; },
  evaluate: (s) => (s.scores[s.turn] - s.scores[1 - s.turn]) * 10,
};

function botMove(s: S, level: Level): number {
  const f = free(s);
  const take = f.filter((k) => completes(s, k));
  const safeMoves = f.filter((k) => safe(s, k) && !completes(s, k));
  if (level === 1) return take.length && Rnd.chance(0.8) ? Rnd.pick(take) : Rnd.pick(safeMoves.length ? safeMoves : f);
  // exact search in the endgame (two players)
  if (level === 3 && s.np === 2 && f.length <= 16) return search(AI, s, { depth: 40, ms: 2500 });
  if (take.length) {
    // all-but-two: when the last two boxes of a long chain can be left to keep control
    if (level === 3 && s.np === 2 && !safeMoves.length && take.length === 1) {
      const t = draw(s, take[0]);
      const more = free(t).filter((k) => completes(t, k));
      if (!more.length) {
        const rest = free(t);
        if (rest.length && rest.every((k) => !safe(t, k))) {
          // decline the final pair if the remaining chains are long
          const chains = rest.map((k) => giveaway(t, k));
          if (Math.min(...chains) >= 3) return take[0];
        }
      }
    }
    return take[0];
  }
  if (safeMoves.length) return Rnd.pick(safeMoves);
  // every move gives boxes away: give away as few as possible
  let best = f[0], bv = Infinity;
  for (const k of f) { const g = giveaway(s, k); if (g < bv) { bv = g; best = k; } }
  return best;
}

const SIZES: Record<string, [number, number]> = { '3': [3, 3], '4': [4, 4], '5': [5, 5], '6': [6, 6], '8': [6, 8] };

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Complete more boxes than anyone else.

## Play
- On your turn, join two neighbouring dots with a line.
- If your line completes the fourth side of a box, the box is yours and you **must draw again**.
- When every line is drawn, the player with the most boxes wins.

## Tip
Avoid drawing the third side of a box — your opponent will take it, and maybe a whole chain.`,
  options: [{ key: 'size', label: 'Boxes', type: 'select', default: '4', choices: [{ value: '3', label: '3 × 3' }, { value: '4', label: '4 × 4' }, { value: '5', label: '5 × 5' }, { value: '6', label: '6 × 6' }, { value: '8', label: '6 × 8' }] }],
  engine: {
    setup: (o) => { const [R, Cc] = SIZES[o.options.size] || SIZES['4']; return { R, C: Cc, lines: Array((R + 1) * Cc + R * (Cc + 1)).fill(0), boxes: Array(R * Cc).fill(0), turn: 0, np: o.players, scores: Array(o.players).fill(0), last: -1, seed: o.seed }; },
    toAct: (s) => (done(s) ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn ? [] : free(s).map((k) => ({ k, path: ['l' + k] }))),
    apply: (s, a) => draw(s, a.k),
    result: (s) => { if (!done(s)) return null; const best = Math.max(...s.scores); const w = s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0); return { winners: w, scores: s.scores, draw: w.length > 1 }; },
    status: (s, seat) => (done(s) ? '' : seat === s.turn ? 'Your turn — draw a line' : ''),
    bot: (s, _seat, level: Level) => { const k = botMove(s, level); return { k, path: ['l' + k] }; },
  },
  sound: () => 'tick',
  scene: (s, ctx) => {
    const gap = Math.min(110, Math.floor(620 / Math.max(s.R, s.C))), pad = 40;
    const bw = s.C * gap + pad * 2, bh = s.R * gap + pad * 2;
    const L = layout(ctx, bw, bh);
    const ox = L.bx + pad, oy = L.by + pad, h = H(s);
    const items: Item[] = [{ k: 'rect', x: L.bx, y: L.by, w: bw, h: bh, r: 16, fill: '#f3efe3' }];
    s.boxes.forEach((v, b) => {
      if (!v) return;
      const r = Math.floor(b / s.C), c = b % s.C;
      items.push({ k: 'rect', id: 'b' + b, x: ox + c * gap + 4, y: oy + r * gap + 4, w: gap - 8, h: gap - 8, r: 6, fill: PCOL[v - 1] + '66' });
      items.push({ k: 'text', x: ox + c * gap + gap / 2, y: oy + r * gap + gap / 2 + 10, t: ctx.names[v - 1].slice(0, 1), size: gap * 0.36, fill: PCOL[v - 1] });
    });
    s.lines.forEach((v, k) => {
      const horiz = k < h;
      let x: number, y: number;
      if (horiz) { const r = Math.floor(k / s.C), c = k % s.C; x = ox + c * gap; y = oy + r * gap; }
      else { const j = k - h, r = Math.floor(j / (s.C + 1)), c = j % (s.C + 1); x = ox + c * gap; y = oy + r * gap; }
      const th = 22;
      items.push({ k: 'rect', id: 'l' + k, x: horiz ? x + 8 : x - th / 2, y: horiz ? y - th / 2 : y + 8, w: horiz ? gap - 16 : th, h: horiz ? th : gap - 16, r: 8, fill: 'transparent', hl: 'soft' });
      if (v) items.push({ k: 'rect', x: horiz ? x : x - 4, y: horiz ? y - 4 : y, w: horiz ? gap : 8, h: horiz ? 8 : gap, r: 4, fill: k === s.last ? C.fg : PCOL[v - 1], z: 2 });
    });
    for (let r = 0; r <= s.R; r++) for (let c = 0; c <= s.C; c++) items.push({ k: 'circle', x: ox + c * gap, y: oy + r * gap, r: 7, fill: '#24292f', z: 3 });
    items.push(...players(L, s.scores.map((sc, p) => ({ name: ctx.names[p], active: !done(s) && s.turn === p, extra: String(sc), col: PCOL[p] }))));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
