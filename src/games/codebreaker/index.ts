import type { TurnGame, Level, Action } from '../../core/types';
import { rng } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';

interface Row { g: number[]; black: number; white: number }
/** with two players each breaks a secret code made by the computer, taking turns; fewest guesses wins */
interface S { np: number; pegs: number; colors: number; dup: boolean; max: number; codes: number[][]; rows: Row[][]; draft: number[][]; turn: number; solved: number[]; seed: number }

const COLS = ['#e5534b', '#3fb950', '#4493f8', '#e3b341', '#bc8cff', '#f0883e', '#39c5cf', '#f778ba'];

function score(code: number[], g: number[]) {
  let black = 0; const a: number[] = [], b: number[] = [];
  code.forEach((c, i) => (c === g[i] ? black++ : (a.push(c), b.push(g[i]))));
  let white = 0;
  for (const x of b) { const j = a.indexOf(x); if (j >= 0) { white++; a.splice(j, 1); } }
  return { black, white };
}
function allCodes(pegs: number, colors: number, dup: boolean): number[][] {
  const out: number[][] = [];
  const rec = (cur: number[]) => { if (cur.length === pegs) { out.push(cur.slice()); return; } for (let c = 0; c < colors; c++) { if (!dup && cur.includes(c)) continue; cur.push(c); rec(cur); cur.pop(); } };
  rec([]);
  return out;
}
const done = (s: S, p: number) => s.solved[p] >= 0 || s.rows[p].length >= s.max;
const over = (s: S) => [...Array(s.np).keys()].every((p) => done(s, p));
const nextTurn = (s: S, from: number) => { for (let k = 1; k <= s.np; k++) { const p = (from + k) % s.np; if (!done(s, p)) return p; } return from; };

function botGuess(s: S, p: number, level: Level): number[] {
  // deterministic for a given turn, so the guess can be entered peg by peg
  const R = rng({ seed: (s.seed ^ (p * 7919) ^ (s.rows[p].length * 104729)) | 0 });
  const cand = allCodes(s.pegs, s.colors, s.dup).filter((c) => s.rows[p].every((r) => { const x = score(c, r.g); return x.black === r.black && x.white === r.white; }));
  if (level === 1 && R.chance(0.4)) return R.pick(allCodes(s.pegs, s.colors, s.dup));
  if (!s.rows[p].length) return Array.from({ length: s.pegs }, (_, i) => (s.dup ? Math.floor(i / 2) : i) % s.colors);
  if (level < 3 || cand.length > 400) return R.pick(cand);
  // minimise the largest group of codes that could remain (Knuth-style), among consistent guesses
  let best = cand[0], bv = Infinity;
  for (const g of cand.slice(0, 200)) {
    const groups = new Map<string, number>();
    for (const c of cand) { const x = score(c, g); const k = x.black + ':' + x.white; groups.set(k, (groups.get(k) || 0) + 1); }
    const worst = Math.max(...groups.values());
    if (worst < bv) { bv = worst; best = g; }
  }
  return best;
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Work out the secret code of coloured pegs in as few guesses as you can.

## Play
- Tap colours to fill the slots of your next guess (tap a slot to clear it), then **Check**.
- Each **black** marker means a peg of the right colour in the right place. Each **white** marker means a right colour in the wrong place.
- With two players, each of you cracks your own secret code, taking turns. Fewer guesses wins.`,
  options: [
    { key: 'pegs', label: 'Pegs', type: 'select', default: 4, choices: [{ value: 4, label: '4' }, { value: 5, label: '5' }] },
    { key: 'colors', label: 'Colours', type: 'select', default: 6, choices: [{ value: 6, label: '6' }, { value: 8, label: '8' }] },
    { key: 'dup', label: 'Colours may repeat', type: 'toggle', default: true },
  ],
  engine: {
    setup: (o) => {
      const s: S = { np: o.players, pegs: o.options.pegs || 4, colors: o.options.colors || 6, dup: o.options.dup !== false, max: 10, codes: [], rows: [], draft: [], turn: 0, solved: [], seed: o.seed };
      const r = rng(s);
      for (let p = 0; p < s.np; p++) { const pool = r.shuffle([...Array(s.colors).keys()]); s.codes.push(Array.from({ length: s.pegs }, (_, i) => (s.dup ? r.int(s.colors) : pool[i]))); }
      s.rows = s.codes.map(() => []); s.draft = s.codes.map(() => []); s.solved = s.codes.map(() => -1);
      return s;
    },
    toAct: (s) => (over(s) ? [] : [s.turn]),
    legal: (s, seat) => {
      if (seat !== s.turn || over(s)) return [];
      const d = s.draft[seat], out: Action[] = [];
      if (d.length < s.pegs) for (let c = 0; c < s.colors; c++) if (s.dup || !d.includes(c)) out.push({ k: 'add', c, path: ['pal' + c] });
      d.forEach((_, i) => out.push({ k: 'del', i, path: ['slot' + i] }));
      if (d.length === s.pegs) out.push({ k: 'check', path: ['@check'], label: 'Check' });
      return out;
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0, draft: s0.draft.map((d) => d.slice()), rows: s0.rows.map((r) => r.slice()), solved: s0.solved.slice() };
      const d = s.draft[seat];
      if (a.k === 'add') { d.push(a.c); return s; }
      if (a.k === 'del') { d.splice(a.i, 1); return s; }
      const g = s.draft[seat], x = score(s.codes[seat], g);
      s.rows[seat].push({ g, ...x });
      s.draft[seat] = [];
      if (x.black === s.pegs) s.solved[seat] = s.rows[seat].length;
      s.turn = nextTurn(s, seat);
      return s;
    },
    view: (s) => ({ ...s, codes: s.codes.map((c, p) => (done(s, p) ? c : c.map(() => -1))) }),
    result: (s) => {
      if (!over(s)) return null;
      const tries = s.solved.map((x) => (x < 0 ? 99 : x)), best = Math.min(...tries);
      const winners = best === 99 ? [] : tries.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
      return { winners, scores: s.solved.map((x) => (x < 0 ? 0 : 11 - x)), text: s.np === 1 ? (s.solved[0] > 0 ? `Cracked in ${s.solved[0]} guesses` : 'Out of guesses') : undefined };
    },
    status: (s, seat) => (over(s) ? '' : seat === s.turn ? `Guess ${s.rows[seat].length + 1} of ${s.max}` : ''),
    bot: (s, seat, level: Level) => {
      const L = game.engine.legal(s, seat);
      // computer players enter their guess peg by peg so it can be followed on screen
      const want = botGuess(s, seat, level);
      const d = s.draft[seat];
      if (d.some((c, i) => c !== want[i])) return L.find((a) => a.k === 'del' && a.i === d.length - 1)!;
      if (d.length < s.pegs) return L.find((a) => a.k === 'add' && a.c === want[d.length]) || L[0];
      return L.find((a) => a.k === 'check')!;
    },
  },
  sound: (a) => (a.k === 'check' ? 'chime' : 'tick'),
  scene: (v: S, ctx) => {
    const me = Math.max(0, ctx.seat), boards = v.np, bw = 340, W = Math.max(720, boards * (bw + 30) + 40), H = 940;
    const items: Item[] = [];
    for (let p = 0; p < boards; p++) {
      const ox = 30 + p * (bw + 30), oy = 40;
      items.push({ k: 'rect', x: ox, y: oy, w: bw, h: 760, r: 18, fill: '#3a2a1a', stroke: p === v.turn && !over(v) ? PCOL[p] : '#24180c', sw: 4 });
      items.push({ k: 'text', x: ox + bw / 2, y: oy - 12, t: ctx.names[p] + (v.solved[p] > 0 ? ` ✓ ${v.solved[p]}` : ''), size: 18, fill: PCOL[p], weight: 800 });
      const peg = 46, row = 62;
      // secret code
      v.codes[p].forEach((c, i) => items.push(c < 0 ? { k: 'rect', x: ox + 30 + i * peg, y: oy + 18, w: 38, h: 38, r: 8, fill: '#24180c' } : { k: 'circle', x: ox + 49 + i * peg, y: oy + 37, r: 17, fill: COLS[c], stroke: '#000' }));
      for (let rI = 0; rI < v.max; rI++) {
        const y = oy + 100 + (v.max - 1 - rI) * row;
        const rr = v.rows[p][rI];
        const cur = rI === v.rows[p].length && p === v.turn;
        if (cur) items.push({ k: 'rect', x: ox + 10, y: y - 26, w: bw - 20, h: 52, r: 10, fill: '#5a4026' });
        for (let i = 0; i < v.pegs; i++) {
          const x = ox + 49 + i * peg, c = rr ? rr.g[i] : cur ? v.draft[p][i] : undefined;
          items.push(c !== undefined ? { k: 'circle', id: cur && p === me ? 'slot' + i : undefined, x, y, r: 17, fill: COLS[c], stroke: '#000', hl: 'none' } : { k: 'circle', x, y, r: 8, fill: '#24180c' });
        }
        if (rr) for (let k = 0; k < v.pegs; k++) {
          const kx = ox + 49 + v.pegs * peg + (k % 3) * 18, ky = y - 9 + Math.floor(k / 3) * 18;
          items.push({ k: 'circle', x: kx, y: ky, r: 6.5, fill: k < rr.black ? '#111' : k < rr.black + rr.white ? '#f4f4f0' : '#24180c', stroke: k < rr.black + rr.white ? '#000' : undefined });
        }
      }
    }
    // palette for the player to move
    if (!over(v) && ctx.legal.length) {
      const py = 830;
      for (let c = 0; c < v.colors; c++) items.push({ k: 'circle', id: 'pal' + c, x: 60 + c * 70, y: py, r: 26, fill: COLS[c], stroke: '#000', sw: 2, hl: 'soft' });
    }
    items.push({ k: 'text', x: W / 2, y: H - 20, t: 'black = right colour, right place · white = right colour, wrong place', size: 15, fill: C.muted });
    return { w: W, h: H, items };
  },
};
export default game;
