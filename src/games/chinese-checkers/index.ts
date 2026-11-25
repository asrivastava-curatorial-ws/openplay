import type { TurnGame, Level, Action } from '../../core/types';
import { layout, players } from '../../kits/board';
import { PCOL, C, type Item } from '../../core/scene';
import { R } from '../../core/rng';
import { think } from '../../kits/search';

/** b[i]: 0 empty, p+1 for seat p. ids[i]: stable marble id for animation */
interface S { np: number; b: number[]; ids: number[]; turn: number; corners: number[]; last: number[]; moves: number; winner: number; seed: number }

// cube coordinates of the 121 holes: inside one of the two big triangles
const PTS: [number, number, number][] = [];
for (let x = -8; x <= 8; x++) for (let y = -8; y <= 8; y++) {
  const z = -x - y;
  if (z < -8 || z > 8) continue;
  if (Math.max(x, y, z) <= 4 || Math.min(x, y, z) >= -4) PTS.push([x, y, z]);
}
const INDEX = new Map(PTS.map((p, i) => [p.join(','), i]));
const at = (x: number, y: number, z: number) => INDEX.get(`${x},${y},${z}`) ?? -1;
const DIRS: [number, number, number][] = [[1, -1, 0], [1, 0, -1], [0, 1, -1], [-1, 1, 0], [-1, 0, 1], [0, -1, 1]];
const NB = PTS.map(([x, y, z]) => DIRS.map(([a, b, c]) => at(x + a, y + b, z + c)));
const JUMP = PTS.map(([x, y, z]) => DIRS.map(([a, b, c]) => [at(x + a, y + b, z + c), at(x + 2 * a, y + 2 * b, z + 2 * c)]));

/** the six corner triangles, clockwise from the bottom: [axis, sign] — a hole is in it when sign*coord >= 5 */
const CORNERS: [number, number][] = [[2, 1], [0, -1], [1, 1], [2, -1], [0, 1], [1, -1]];
const inCorner = (i: number, k: number) => CORNERS[k][1] * PTS[i][CORNERS[k][0]] >= 5;
const opposite = (k: number) => (k + 3) % 6;
const SEATS: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };
const holes = (k: number) => PTS.map((_, i) => i).filter((i) => inCorner(i, k));

function destinations(b: number[], from: number): number[] {
  const out = new Set<number>();
  for (const j of NB[from]) if (j >= 0 && !b[j]) out.add(j);
  const seen = new Set<number>([from]), q = [from];
  while (q.length) {
    const i = q.pop()!;
    for (const [over, land] of JUMP[i]) {
      if (over < 0 || land < 0 || !b[over] || b[land] || seen.has(land)) continue;
      seen.add(land); out.add(land); q.push(land);
    }
  }
  out.delete(from);
  return [...out];
}

function moveList(s: S, p = s.turn): [number, number][] {
  const out: [number, number][] = [];
  s.b.forEach((v, i) => { if (v === p + 1) for (const d of destinations(s.b, i)) out.push([i, d]); });
  return out;
}

function finished(s: S, p: number) {
  const t = holes(opposite(s.corners[p]));
  return t.every((i) => s.b[i]) && t.some((i) => s.b[i] === p + 1);
}

/** progress towards the target corner: larger is better */
function progress(s: S, p: number) {
  const [ax, sg] = CORNERS[opposite(s.corners[p])];
  let sum = 0, worst = 99;
  s.b.forEach((v, i) => { if (v === p + 1) { const d = sg * PTS[i][ax]; sum += d; worst = Math.min(worst, d); } });
  return sum + worst * 0.6;
}

function play(s: S, from: number, to: number): S {
  const b = s.b.slice(), ids = s.ids.slice();
  b[to] = b[from]; b[from] = 0; ids[to] = ids[from]; ids[from] = 0;
  const t: S = { ...s, b, ids, last: [from, to], moves: s.moves + 1 };
  if (finished(t, s.turn)) t.winner = s.turn;
  else t.turn = (s.turn + 1) % s.np;
  return t;
}

function botMove(s: S, level: Level): [number, number] {
  const me = s.turn, ms = moveList(s);
  if (!ms.length) return [-1, -1];
  const base = progress(s, me);
  const scored = ms.map((m) => {
    const t = play(s, m[0], m[1]);
    let v = progress(t, me) - base;
    if (t.winner === me) v += 1000;
    // two players: look one reply ahead at the opponent's best progress
    if (level === 3 && s.np === 2 && t.winner < 0) {
      const o = 1 - me, ob = progress(t, o);
      let best = 0;
      for (const r of moveList(t, o)) { const u = play(t, r[0], r[1]); best = Math.max(best, progress(u, o) - ob + (u.winner === o ? 1000 : 0)); }
      v -= best * 0.5;
    }
    return { m, v };
  });
  scored.sort((a, b) => b.v - a.v);
  if (level === 1) return R.pick(scored.slice(0, Math.min(5, scored.length))).m;
  const top = scored.filter((x) => x.v >= scored[0].v - (level === 2 ? 0.5 : 0.01));
  void think;
  return R.pick(top).m;
}

const act = (m: [number, number]): Action => ({ from: m[0], to: m[1], path: ['h' + m[0], 'h' + m[1]] });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to move all ten of your marbles into the triangle opposite your own.

## Moves
- **Step** one hole in any direction, or
- **Hop** over a single neighbouring marble (anyone's) to the empty hole straight beyond it. Keep hopping as long as you can, in any directions — tap the hole where you want to finish.
- Marbles are never captured.

## Finishing
You win when the target triangle is completely filled and at least one of the marbles in it is yours — so an opponent cannot block you by leaving a marble there.`,
  workerBot: true,
  engine: {
    setup: (o) => {
      const np = o.players, corners = SEATS[np] || SEATS[2];
      const b = Array(PTS.length).fill(0), ids = Array(PTS.length).fill(0);
      let id = 1;
      corners.forEach((k, p) => holes(k).forEach((i) => { b[i] = p + 1; ids[i] = id++; }));
      return { np, b, ids, turn: 0, corners, last: [], moves: 0, winner: -1, seed: o.seed };
    },
    toAct: (s) => (s.winner >= 0 || s.moves >= 2000 ? [] : [s.turn]),
    legal: (s, seat) => (seat !== s.turn || s.winner >= 0 ? [] : moveList(s).map(act)),
    apply: (s, a) => play(s, a.from, a.to),
    result: (s) => (s.winner >= 0 ? { winners: [s.winner] } : s.moves >= 2000 ? { winners: [], draw: true, text: 'Move limit reached' } : null),
    status: (s, seat) => (s.winner >= 0 ? '' : seat === s.turn ? 'Your move — step or hop' : ''),
    bot: (s, _seat, level: Level) => act(botMove(s, level)),
  },
  sound: () => 'place',
  scene: (s, ctx) => {
    const size = 25, unit = size * Math.sqrt(3);
    // pixel position: rotate the board so the viewer's corner is at the bottom
    const meRel = ctx.local[ctx.seat] && !ctx.local.every(Boolean) ? s.corners[ctx.seat] : 0;
    const rot = (-meRel * Math.PI) / 3;
    const toPx = (x: number, z: number) => {
      const X = unit * (x + z / 2), Y = size * 1.5 * z;
      return { x: X * Math.cos(rot) - Y * Math.sin(rot), y: X * Math.sin(rot) + Y * Math.cos(rot) };
    };
    const px = (i: number) => toPx(PTS[i][0], PTS[i][2]);
    const ext = 8 * unit * 1.08;
    const L = layout(ctx, ext * 2 + 40, ext * 2 + 40);
    const cx = L.bx + ext + 20, cy = L.by + ext + 20;
    const items: Item[] = [];
    // star outline: six tips and six inner corners, pushed outwards a little
    const corners: [number, number, number, number][] = [
      [-4, -4, 8, 1.6], [8, -4, -4, 1.6], [-4, 8, -4, 1.6], [4, 4, -8, 1.6], [-8, 4, 4, 1.6], [4, -8, 4, 1.6],
      [4, -4, 0, 0.9], [4, 0, -4, 0.9], [0, 4, -4, 0.9], [-4, 4, 0, 0.9], [-4, 0, 4, 0.9], [0, -4, 4, 0.9],
    ];
    const star = corners.map(([x, , z, m]) => { const p = toPx(x, z), d = Math.hypot(p.x, p.y); return { a: Math.atan2(p.y, p.x), x: p.x * (d + m * size) / d, y: p.y * (d + m * size) / d }; })
      .sort((a, b) => a.a - b.a).flatMap((p) => [cx + p.x, cy + p.y]);
    items.push({ k: 'poly', x: 0, y: 0, pts: star, fill: '#d9b77e', stroke: '#8a6a3a', sw: 3 });
    PTS.forEach((_, i) => {
      const p = px(i);
      let tint = '#b48a52';
      s.corners.forEach((k, pl) => { if (inCorner(i, k)) tint = PCOL[pl] + '55'; if (inCorner(i, opposite(k))) tint = PCOL[pl] + '33'; });
      items.push({ k: 'circle', id: 'h' + i, x: cx + p.x, y: cy + p.y, r: size * 0.62, fill: tint, stroke: '#7a5a2a', sw: 1.5, hl: 'dot', occ: !!s.b[i] });
    });
    s.b.forEach((v, i) => {
      if (!v) return;
      const p = px(i);
      items.push({ k: 'piece', id: 'mb' + s.ids[i], x: cx + p.x, y: cy + p.y, r: size * 0.6, shape: 'disc', fill: PCOL[v - 1], stroke: s.last.includes(i) ? '#fff' : 'rgba(0,0,0,.5)', tgt: 'h' + i, top: true, z: 3 });
    });
    items.push(...players(L, Array.from({ length: s.np }, (_, p) => ({ name: ctx.names[p], active: s.winner < 0 && s.turn === p, col: PCOL[p] }))));
    void C;
    return { w: L.W, h: L.H, items };
  },
};
export default game;
