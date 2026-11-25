import type { TurnGame, Level, Action } from '../../core/types';
import { layout, lines, goStars, players, note } from '../../kits/board';
import { think } from '../../kits/search';
import { C, type Item } from '../../core/scene';

interface S {
  n: number; b: number[]; turn: number; ko: number; passes: number; last: number; moves: number;
  caps: number[]; komi: number; seed: number;
  phase: 'play' | 'score' | 'over';
  dead: number[]; accepted: boolean[]; resigned: number; score: number[] | null; hist: string[];
}

// ------------------------------------------------------------------ board mechanics
const NB = new Map<number, Int32Array[]>();
function nbrs(n: number) {
  if (NB.has(n)) return NB.get(n)!;
  const out: Int32Array[] = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, l: number[] = [];
    if (r > 0) l.push(i - n); if (r < n - 1) l.push(i + n); if (c > 0) l.push(i - 1); if (c < n - 1) l.push(i + 1);
    out.push(Int32Array.from(l));
  }
  NB.set(n, out);
  return out;
}

/** stones of the group at i and whether it has any liberty */
function group(b: ArrayLike<number>, n: number, i: number) {
  const col = b[i], nb = nbrs(n), seen = new Set<number>([i]), st = [i], libs = new Set<number>();
  while (st.length) {
    const x = st.pop()!;
    for (const y of nb[x]) {
      if (b[y] === 0) libs.add(y);
      else if (b[y] === col && !seen.has(y)) { seen.add(y); st.push(y); }
    }
  }
  return { stones: [...seen], libs };
}

/** plays colour `col` (1/2) at i on a copy; returns null if illegal (occupied, suicide or ko) */
function tryPlay(b: number[], n: number, i: number, col: number, ko: number): { b: number[]; caps: number; ko: number } | null {
  if (b[i] !== 0 || i === ko) return null;
  const nb = nbrs(n), t = b.slice();
  t[i] = col;
  let caps = 0, capAt = -1;
  for (const y of nb[i]) {
    if (t[y] === 3 - col) {
      const g = group(t, n, y);
      if (!g.libs.size) { for (const s of g.stones) t[s] = 0; caps += g.stones.length; capAt = g.stones.length === 1 ? g.stones[0] : -1; }
    }
  }
  const me = group(t, n, i);
  if (!me.libs.size) return null;
  const newKo = caps === 1 && me.stones.length === 1 && me.libs.size === 1 ? capAt : -1;
  return { b: t, caps, ko: newKo };
}

/** area scoring: stones + surrounded empty points (dead stones removed first) */
function areaScore(b: number[], n: number, dead: number[]) {
  const t = b.slice();
  const prisoners = [0, 0];
  for (const d of dead) { if (t[d]) { prisoners[t[d] - 1]++; t[d] = 0; } }
  const owner = Array(n * n).fill(0);
  const score = [0, 0];
  const nb = nbrs(n), seen = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    if (t[i]) { score[t[i] - 1]++; owner[i] = t[i]; continue; }
    if (seen[i]) continue;
    const region: number[] = [], st = [i];
    seen[i] = 1;
    let border = 0;
    while (st.length) {
      const x = st.pop()!;
      region.push(x);
      for (const y of nb[x]) {
        if (t[y]) border |= t[y];
        else if (!seen[y]) { seen[y] = 1; st.push(y); }
      }
    }
    if (border === 1 || border === 2) { score[border - 1] += region.length; region.forEach((x) => (owner[x] = border)); }
  }
  return { score, owner };
}

// ------------------------------------------------------------------ fast play-outs for the computer player
function isEye(b: Int8Array, n: number, i: number, col: number) {
  const nb = nbrs(n);
  for (const y of nb[i]) if (b[y] !== col) return false;
  const r = Math.floor(i / n), c = i % n;
  let bad = 0, edge = r === 0 || c === 0 || r === n - 1 || c === n - 1;
  for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
    if (b[rr * n + cc] === 3 - col) bad++;
  }
  return edge ? bad === 0 : bad < 2;
}

function libsOf(b: Int8Array, n: number, i: number, mark: Int32Array, gen: number) {
  const col = b[i], nb = nbrs(n), st = [i];
  mark[i] = gen;
  let libs = 0;
  const stones: number[] = [];
  const libSeen = new Set<number>();
  while (st.length) {
    const x = st.pop()!;
    stones.push(x);
    for (const y of nb[x]) {
      if (b[y] === 0) { if (!libSeen.has(y)) { libSeen.add(y); libs++; } }
      else if (b[y] === col && mark[y] !== gen) { mark[y] = gen; st.push(y); }
    }
  }
  return { libs, stones };
}

/** random play-out; returns the winner (0 black, 1 white) by area score */
function playout(b0: number[], n: number, toPlay: number, ko0: number, komi: number): number {
  const b = Int8Array.from(b0), N = n * n, mark = new Int32Array(N), nb = nbrs(n);
  let gen = 1, turn = toPlay, ko = ko0, passes = 0;
  const empties: number[] = [];
  for (let i = 0; i < N; i++) if (!b[i]) empties.push(i);
  for (let step = 0; step < N * 3 && passes < 2; step++) {
    const col = turn + 1;
    let played = false;
    // try random empty points until a sensible legal one is found
    for (let tries = empties.length; tries > 0; tries--) {
      const k = (Math.random() * empties.length) | 0;
      const i = empties[k];
      if (i === ko || isEye(b, n, i, col)) continue;
      b[i] = col;
      let caps = 0, capAt = -1;
      for (const y of nb[i]) {
        if (b[y] === 3 - col) {
          const g = libsOf(b, n, y, mark, ++gen);
          if (!g.libs) { for (const s of g.stones) { b[s] = 0; empties.push(s); } caps += g.stones.length; capAt = g.stones[0]; }
        }
      }
      const me = libsOf(b, n, i, mark, ++gen);
      if (!me.libs) { b[i] = 0; continue; } // suicide (no capture happened)
      empties[k] = empties[empties.length - 1]; empties.pop();
      ko = caps === 1 && me.stones.length === 1 && me.libs === 1 ? capAt : -1;
      played = true;
      break;
    }
    passes = played ? 0 : passes + 1;
    turn = 1 - turn;
  }
  const sc = areaScore(Array.from(b), n, []).score;
  return sc[0] > sc[1] + komi ? 0 : 1;
}

/** dead stones: groups that are lost in most play-outs */
function estimateDead(s: S): number[] {
  const n = s.n, N = n * n, trials = n <= 9 ? 160 : n <= 13 ? 90 : 50;
  const alive = new Float32Array(N);
  for (let t = 0; t < trials; t++) {
    const b = Int8Array.from(s.b), mark = new Int32Array(N), nb = nbrs(n);
    let gen = 1, turn = t % 2;
    const empties: number[] = [];
    for (let i = 0; i < N; i++) if (!b[i]) empties.push(i);
    let passes = 0;
    for (let step = 0; step < N * 3 && passes < 2; step++) {
      const col = turn + 1;
      let played = false;
      for (let tries = empties.length; tries > 0; tries--) {
        const k = (Math.random() * empties.length) | 0, i = empties[k];
        if (isEye(b, n, i, col)) continue;
        b[i] = col;
        for (const y of nb[i]) if (b[y] === 3 - col) { const g = libsOf(b, n, y, mark, ++gen); if (!g.libs) for (const x of g.stones) { b[x] = 0; empties.push(x); } }
        if (!libsOf(b, n, i, mark, ++gen).libs) { b[i] = 0; continue; }
        empties[k] = empties[empties.length - 1]; empties.pop();
        played = true;
        break;
      }
      passes = played ? 0 : passes + 1;
      turn = 1 - turn;
    }
    for (let i = 0; i < N; i++) if (s.b[i] && b[i] === s.b[i]) alive[i]++;
  }
  const dead: number[] = [];
  const done = new Set<number>();
  for (let i = 0; i < N; i++) {
    if (!s.b[i] || done.has(i)) continue;
    const g = group(s.b, n, i);
    g.stones.forEach((x) => done.add(x));
    const avg = g.stones.reduce((a, x) => a + alive[x], 0) / g.stones.length / trials;
    if (avg < 0.3) dead.push(...g.stones);
  }
  return dead;
}

// ------------------------------------------------------------------ Monte-Carlo tree search over real moves
interface Node { m: number; n: number; w: number; kids: Node[] | null; who: number }
function botMove(s: S, level: Level): number {
  const n = s.n, N = n * n, col = s.turn + 1;
  const legalNow = (b: number[], c: number, ko: number) => {
    const out: number[] = [], bb = Int8Array.from(b);
    for (let i = 0; i < N; i++) if (!b[i] && i !== ko && !isEye(bb, n, i, c) && tryPlay(b, n, i, c, ko)) out.push(i);
    return out;
  };
  const root = legalNow(s.b, col, s.ko);
  if (!root.length) return -1;
  // pass when the opponent passed and we are ahead
  if (s.passes === 1) {
    const sc = areaScore(s.b, n, estimateDead(s)).score;
    const lead = s.turn === 0 ? sc[0] - sc[1] - s.komi : sc[1] + s.komi - sc[0];
    if (lead > 0) return -1;
  }
  if (level === 1 && Math.random() < 0.35) return root[(Math.random() * root.length) | 0];
  const end = performance.now() + think(level === 1 ? 300 : level === 2 ? 1500 : 4000);
  // flat UCT with a shallow tree: children of the root, each expanded once visited enough
  const kids: Node[] = root.map((m) => ({ m, n: 0, w: 0, kids: null, who: s.turn }));
  let total = 0;
  while (performance.now() < end || total < kids.length) {
    for (let rep = 0; rep < 8; rep++) {
      total++;
      let best = kids[0], bv = -1;
      const ln = Math.log(total + 1);
      for (const k of kids) { const v = k.n ? k.w / k.n + 1.0 * Math.sqrt(ln / k.n) : 10 + Math.random(); if (v > bv) { bv = v; best = k; } }
      const r = tryPlay(s.b, n, best.m, col, s.ko)!;
      const w = playout(r.b, n, 1 - s.turn, r.ko, s.komi);
      best.n++;
      if (w === s.turn) best.w++;
    }
  }
  const pick = kids.reduce((a, b) => (b.n > a.n ? b : a));
  // resign-free: if every move is hopeless, still play the most visited
  return pick.m;
}

function finishScore(s: S): S {
  const t: S = { ...s, phase: 'score', dead: estimateDead(s), accepted: [false, false] };
  return t;
}

function result(s: S) {
  if (s.resigned >= 0) return { winners: [1 - s.resigned], text: `${s.resigned ? 'White' : 'Black'} resigned` };
  if (s.phase !== 'over' || !s.score) return null;
  const [bl, wh] = s.score;
  const w = bl > wh + s.komi ? 0 : 1;
  return { winners: [w], scores: [bl, wh + s.komi], text: `Black ${bl} – White ${wh + s.komi}` };
}

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Surround more of the board than your opponent.

## Play
- Black plays first. Players take turns placing a stone on an empty point; stones do not move once placed.
- A stone or connected group with no empty neighbouring point (no **liberties**) is captured and removed.
- You may not play a stone that would have no liberties unless it captures something (no suicide).
- **Ko:** you may not immediately recapture a single stone if that would repeat the previous position.
- You may **pass**. When both players pass in a row, the game ends.

## Scoring (area)
Each player scores their stones on the board plus the empty points they surround. White receives **komi** for moving second. After both pass, OpenPlay marks stones it thinks are dead — tap a group to change it, then both players accept the score.`,
  options: [
    { key: 'size', label: 'Board', type: 'select', default: 9, choices: [{ value: 9, label: '9 × 9' }, { value: 13, label: '13 × 13' }, { value: 19, label: '19 × 19' }] },
    { key: 'komi', label: 'Komi', type: 'select', default: 7.5, choices: [{ value: 0.5, label: '0.5' }, { value: 5.5, label: '5.5' }, { value: 6.5, label: '6.5' }, { value: 7.5, label: '7.5' }] },
  ],
  workerBot: true,
  engine: {
    setup: (o) => { const n = o.options.size || 9; return { n, b: Array(n * n).fill(0), turn: 0, ko: -1, passes: 0, last: -1, moves: 0, caps: [0, 0], komi: o.options.komi ?? 7.5, seed: o.seed, phase: 'play', dead: [], accepted: [false, false], resigned: -1, score: null, hist: [] }; },
    toAct: (s) => (s.resigned >= 0 || s.phase === 'over' ? [] : s.phase === 'score' ? [0, 1].filter((p) => !s.accepted[p]) : [s.turn]),
    legal: (s, seat) => {
      if (s.resigned >= 0) return [];
      if (s.phase === 'score') {
        if (s.accepted[seat]) return [];
        const out: Action[] = [{ k: 'accept', path: ['@accept'], label: 'Accept score' }];
        for (let i = 0; i < s.b.length; i++) if (s.b[i]) out.push({ k: 'toggle', i, path: ['p' + i] });
        return out;
      }
      if (s.phase !== 'play' || seat !== s.turn) return [];
      const out: Action[] = [];
      for (let i = 0; i < s.b.length; i++) if (!s.b[i] && i !== s.ko && tryPlay(s.b, s.n, i, s.turn + 1, s.ko)) out.push({ k: 'play', i, path: ['p' + i] });
      out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
      out.push({ k: 'resign', path: ['@resign'], label: 'Resign' });
      return out;
    },
    apply: (s0, a, seat) => {
      const s: S = { ...s0 };
      if (a.k === 'resign') { s.resigned = seat; return s; }
      if (a.k === 'accept') {
        s.accepted = s.accepted.slice(); s.accepted[seat] = true;
        if (s.accepted.every(Boolean)) { s.phase = 'over'; s.score = areaScore(s.b, s.n, s.dead).score; }
        return s;
      }
      if (a.k === 'toggle') {
        const g = group(s.b, s.n, a.i).stones;
        const isDead = s.dead.includes(a.i);
        s.dead = isDead ? s.dead.filter((x) => !g.includes(x)) : [...s.dead, ...g];
        s.accepted = [false, false];
        return s;
      }
      if (a.k === 'pass') {
        s.passes++; s.turn = 1 - s.turn; s.ko = -1; s.last = -1; s.moves++;
        return s.passes >= 2 ? finishScore(s) : s;
      }
      const r = tryPlay(s.b, s.n, a.i, s.turn + 1, s.ko)!;
      s.caps = s.caps.slice(); s.caps[s.turn] += r.caps;
      s.b = r.b; s.ko = r.ko; s.last = a.i; s.passes = 0; s.turn = 1 - s.turn; s.moves++;
      return s;
    },
    result,
    status: (s, seat) => {
      if (s.resigned >= 0 || s.phase === 'over') return '';
      if (s.phase === 'score') return s.accepted[seat] ? 'Waiting for the other player to accept' : 'Tap groups to mark them dead or alive, then accept';
      return seat === s.turn ? (s.passes ? 'Your opponent passed' : 'Your move') : '';
    },
    bot: (s, seat, level: Level) => {
      if (s.phase === 'score') return { k: 'accept', path: ['@accept'], label: 'Accept score' };
      const i = botMove(s, level);
      void seat;
      return i < 0 ? { k: 'pass', path: ['@pass'], label: 'Pass' } : { k: 'play', i, path: ['p' + i] };
    },
  },
  sound: (a) => (a.k === 'play' ? 'place' : 'click'),
  seatLabels: () => ['Black', 'White'],
  scene: (s, ctx) => {
    const gap = s.n >= 19 ? 34 : s.n >= 13 ? 46 : 62;
    const g = lines({ rows: s.n, cols: s.n, gap, x: 0, y: 0, stars: goStars(s.n), hl: 'none' });
    const L = layout(ctx, g.w, g.h);
    const shift = (it: any) => ({ ...it, x: it.x + L.bx, y: it.y + L.by, ...(it.k === 'line' ? { x2: it.x2 + L.bx, y2: it.y2 + L.by } : {}) });
    const items: Item[] = g.items.map(shift);
    const dead = new Set(s.dead);
    s.b.forEach((v, i) => {
      if (!v) return;
      const p = g.at(i);
      items.push({ k: 'piece', id: 'st' + i, x: p.x + L.bx, y: p.y + L.by, r: gap * 0.47, shape: 'stone', fill: v === 1 ? 'black' : 'white', tgt: 'p' + i, hl: 'none', op: s.phase !== 'play' && dead.has(i) ? 0.35 : 1, z: 3 });
    });
    if (s.phase !== 'play') {
      const own = areaScore(s.b, s.n, s.dead).owner;
      own.forEach((o, i) => {
        if (!o || (s.b[i] && !dead.has(i))) return;
        const p = g.at(i);
        items.push({ k: 'rect', x: p.x + L.bx - gap * 0.15, y: p.y + L.by - gap * 0.15, w: gap * 0.3, h: gap * 0.3, fill: o === 1 ? '#111' : '#f4f4f0', stroke: '#777', sw: 1, z: 4 });
      });
    }
    if (s.last >= 0 && s.b[s.last]) { const p = g.at(s.last); items.push({ k: 'circle', x: p.x + L.bx, y: p.y + L.by, r: gap * 0.17, stroke: s.b[s.last] === 1 ? '#fff' : '#000', sw: 2.5, z: 4 }); }
    const sc = s.phase !== 'play' ? areaScore(s.b, s.n, s.dead).score : null;
    const over = s.resigned >= 0 || s.phase === 'over';
    items.push(...players(L, [0, 1].map((p) => ({
      name: ctx.names[p], active: !over && (s.phase === 'score' ? !s.accepted[p] : s.turn === p),
      extra: sc ? `${p ? sc[1] + s.komi : sc[0]} pts` : `${s.caps[p]} captured`, col: p ? '#e6edf3' : '#8b949e',
      swatch: { k: 'circle', x: 0, y: 0, r: 12, fill: p ? '#f4f4f0' : '#1d1d1f', stroke: '#888', sw: 2, z: 52 } as Item,
    }))));
    if (!L.portrait) {
      items.push(note(L, 0, `Komi ${s.komi} · move ${s.moves + 1}`));
      if (s.passes === 1 && s.phase === 'play') items.push(note(L, 1, `${s.turn ? 'Black' : 'White'} passed`, { fill: C.gold }));
    }
    return { w: L.W, h: L.H, items };
  },
};
export default game;
