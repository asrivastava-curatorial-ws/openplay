import type { TurnGame, Level, Action } from '../../core/types';
import { rng } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';

/** b[i] > 0: seat 0 checkers on point i (seat 0 moves 23 → 0, home 0..5); b[i] < 0: seat 1 (moves 0 → 23, home 18..23) */
interface S {
  b: number[]; bar: number[]; off: number[]; turn: number; dice: number[]; left: number[];
  phase: 'roll' | 'offer' | 'move' | 'none' | 'between' | 'over';
  cube: number; owner: number; useCube: boolean; crawford: boolean; crawfordDone: boolean;
  score: number[]; length: number; game: number; seed: number; msg: string; last: number[]; opening: boolean; resultText: string;
}
interface Step { from: number; to: number; die: number }
const BAR = 24, OFF = -1;

const START = (() => { const b = Array(24).fill(0); b[23] = 2; b[12] = 5; b[7] = 3; b[5] = 5; b[0] = -2; b[11] = -5; b[16] = -3; b[18] = -5; return b; })();
const sign = (p: number) => (p === 0 ? 1 : -1);
const mine = (b: number[], i: number, p: number) => b[i] * sign(p) > 0;
const count = (b: number[], i: number, p: number) => Math.max(0, b[i] * sign(p));
const blocked = (b: number[], i: number, p: number) => b[i] * sign(p) < -1;

function allHome(s: { b: number[]; bar: number[] }, p: number) {
  if (s.bar[p]) return false;
  for (let i = 0; i < 24; i++) if (mine(s.b, i, p) && (p === 0 ? i > 5 : i < 18)) return false;
  return true;
}

type Pos = { b: number[]; bar: number[]; off: number[] };
function stepsFor(s: Pos, p: number, d: number): Step[] {
  const out: Step[] = [];
  if (s.bar[p]) {
    const to = p === 0 ? 24 - d : d - 1;
    if (!blocked(s.b, to, p)) out.push({ from: BAR, to, die: d });
    return out;
  }
  const home = allHome(s, p);
  for (let i = 0; i < 24; i++) {
    if (!mine(s.b, i, p)) continue;
    const to = p === 0 ? i - d : i + d;
    if (to >= 0 && to <= 23) { if (!blocked(s.b, to, p)) out.push({ from: i, to, die: d }); continue; }
    if (!home) continue;
    const exact = p === 0 ? i - d === -1 : i + d === 24;
    let higher = false;
    for (let j = 0; j < 24; j++) if (mine(s.b, j, p) && (p === 0 ? j > i : j < i)) higher = true;
    if (exact || !higher) out.push({ from: i, to: OFF, die: d });
  }
  return out;
}

function doStep(s: Pos, p: number, m: Step): Pos {
  const b = s.b.slice(), bar = s.bar.slice(), off = s.off.slice();
  if (m.from === BAR) bar[p]--; else b[m.from] -= sign(p);
  if (m.to === OFF) off[p]++;
  else {
    if (b[m.to] * sign(p) === -1) { b[m.to] = 0; bar[1 - p]++; }
    b[m.to] += sign(p);
  }
  return { b, bar, off };
}

/** every way to play the dice; only sequences using the most dice (and the larger die when only one fits) are legal */
function sequences(s: Pos, p: number, dice: number[]): Step[][] {
  const out: Step[][] = [];
  const rec = (pos: Pos, left: number[], seq: Step[]) => {
    let moved = false;
    const tried = new Set<number>();
    for (let k = 0; k < left.length; k++) {
      if (tried.has(left[k])) continue;
      tried.add(left[k]);
      const rest = left.slice(0, k).concat(left.slice(k + 1));
      for (const m of stepsFor(pos, p, left[k])) { moved = true; rec(doStep(pos, p, m), rest, [...seq, m]); }
    }
    if (!moved) out.push(seq);
  };
  rec(s, dice, []);
  const most = Math.max(...out.map((q) => q.length));
  let best = out.filter((q) => q.length === most);
  if (most === 1 && dice.length === 2 && dice[0] !== dice[1]) {
    const big = Math.max(...dice);
    if (best.some((q) => q[0].die === big)) best = best.filter((q) => q[0].die === big);
  }
  return best;
}

function legalSteps(s: S): Step[] {
  if (s.phase !== 'move') return [];
  const seqs = sequences(s, s.turn, s.left);
  const seen = new Map<string, Step>();
  for (const q of seqs) if (q.length) {
    const m = q[0], k = m.from + '>' + m.to;
    const prev = seen.get(k);
    if (!prev || m.die < prev.die) seen.set(k, m); // same checker, same target: spend the smaller die
  }
  return [...seen.values()];
}

const pips = (s: Pos, p: number) => {
  let n = s.bar[p] * 25;
  for (let i = 0; i < 24; i++) if (mine(s.b, i, p)) n += count(s.b, i, p) * (p === 0 ? i + 1 : 24 - i);
  return n;
};

// rolls (out of 36) that hit a blot at distance d, ignoring blocks
const SHOTS = [0, 11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 3, 3, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1];

function contact(s: Pos) {
  let lo0 = 99, hi1 = -1;
  for (let i = 0; i < 24; i++) { if (s.b[i] > 0) lo0 = Math.min(lo0, i); if (s.b[i] < 0) hi1 = Math.max(hi1, i); }
  if (s.bar[0] || s.bar[1]) return true;
  return hi1 > lo0;
}

/** score of a position for player p (higher = better) */
function evaluate(s: Pos, p: number): number {
  const o = 1 - p;
  if (s.off[p] === 15) return 1e6;
  let v = (pips(s, o) - pips(s, p)) * 1.0 + (s.off[p] - s.off[o]) * 4;
  if (!contact(s)) return v * 1.6;
  v += (s.bar[o] - s.bar[p]) * 14;
  // opponent positions measured along p's track
  for (let i = 0; i < 24; i++) {
    const n = count(s.b, i, p);
    if (!n) continue;
    const depth = p === 0 ? 23 - i : i; // how far the checker has travelled
    if (n >= 2) {
      const homeIdx = p === 0 ? i : 23 - i;
      v += homeIdx <= 5 ? 6 : homeIdx <= 8 ? 4 : 1.5;
    } else {
      // exposure to the opponent's checkers behind it
      let shots = 0;
      for (let j = 0; j < 24; j++) {
        if (!mine(s.b, j, o)) continue;
        const d = o === 0 ? j - i : i - j;
        if (d > 0 && d < SHOTS.length) shots = Math.max(shots, SHOTS[d]);
      }
      if (s.bar[o]) { const d = o === 0 ? 24 - i : i + 1; if (d > 0 && d < SHOTS.length) shots = Math.max(shots, SHOTS[d]); }
      v -= (shots / 36) * (8 + depth * 0.5);
    }
  }
  // primes: consecutive made points
  let run = 0, best = 0;
  for (let k = 0; k < 24; k++) { const i = p === 0 ? k : 23 - k; if (count(s.b, i, p) >= 2) { run++; best = Math.max(best, run); } else run = 0; }
  v += best >= 3 ? (best - 2) * 5 : 0;
  return v;
}

function bestSequence(s: S, level: Level): Step[] {
  const seqs = sequences(s, s.turn, s.left);
  if (level === 1 && Math.random() < 0.4) return seqs[(Math.random() * seqs.length) | 0];
  let best = seqs[0], bv = -Infinity;
  for (const q of seqs) {
    let pos: Pos = s;
    for (const m of q) pos = doStep(pos, s.turn, m);
    const v = evaluate(pos, s.turn) - (level === 2 ? Math.random() * 3 : 0);
    if (v > bv) { bv = v; best = q; }
  }
  return best;
}

const winProb = (s: Pos, p: number) => 1 / (1 + Math.exp(-evaluate(s, p) / (contact(s) ? 22 : 12)));
const canDouble = (s: S) => s.useCube && !s.crawford && s.cube < 64 && (s.owner < 0 || s.owner === s.turn) && (s.length === 1 || s.score[s.turn] + s.cube < s.length);

function newGame(s: S, first?: number) {
  s.b = START.slice(); s.bar = [0, 0]; s.off = [0, 0]; s.cube = 1; s.owner = -1; s.last = [];
  s.game++;
  // opening roll: each player throws one die; the higher starts and plays both
  const r = rng(s);
  let a = 0, b = 0;
  while (a === b) { a = r.range(1, 6); b = r.range(1, 6); }
  s.turn = first ?? (a > b ? 0 : 1);
  s.dice = [a, b]; s.left = [a, b]; s.phase = 'move'; s.opening = true;
  s.msg = `Opening roll ${a}–${b}`;
  if (!legalSteps(s).length) { s.phase = 'none'; }
}

function endGame(s: S, winner: number, value: number, text: string) {
  s.score = s.score.slice(); s.score[winner] += value;
  s.resultText = text;
  if (s.score[winner] >= s.length) { s.phase = 'over'; return; }
  if (!s.crawfordDone && s.score[winner] === s.length - 1) { s.crawford = true; s.crawfordDone = true; }
  else s.crawford = false;
  s.phase = 'between';
}

function finishTurn(s: S) {
  s.turn = 1 - s.turn; s.dice = []; s.left = []; s.phase = 'roll'; s.opening = false;
}

function gameValue(s: S, w: number) {
  const l = 1 - w;
  if (s.off[l] > 0) return 1;
  let back = s.bar[l] > 0;
  for (let i = 0; i < 24; i++) if (mine(s.b, i, l) && (w === 0 ? i <= 5 : i >= 18)) back = true;
  return back ? 3 : 2;
}

const BTN = { roll: { k: 'roll', path: ['@roll'], label: 'Roll' }, double: { k: 'double', path: ['@double'], label: 'Double' }, take: { k: 'take', path: ['@take'], label: 'Take' }, drop: { k: 'drop', path: ['@drop'], label: 'Pass' } };
const pid = (i: number) => (i === BAR ? 'bar' : i === OFF ? 'off' : 'pt' + i);
const stepAct = (m: Step): Action => ({ k: 'step', from: m.from, to: m.to, die: m.die, path: [pid(m.from), pid(m.to)] });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Move all fifteen of your checkers into your home board and then bear them off. The first player to bear off all their checkers wins.

## Moving
- Roll two dice and move checkers by those numbers, one die at a time; doubles are played four times.
- A checker may land on an empty point, on your own checkers, or on a single enemy checker (a **blot**), which is hit and placed on the bar. It may not land on a point held by two or more enemy checkers.
- Checkers on the bar must re-enter in the opponent's home board before any other move.
- You must use both dice if you can; if only one can be played, you must play the larger one.

## Bearing off
When all your checkers are in your home board you may bear them off with a matching roll — or a higher roll when no checker is further back.

## Doubling and scoring
- Before rolling you may offer to **double** the stakes. Your opponent either takes (and owns the cube) or passes and loses the game at the current value.
- A game is worth the cube value — twice that for a **gammon** (loser bore off nothing) and three times for a **backgammon** (loser still has a checker on the bar or in the winner's home board).
- In a match, the game after a player first reaches one point short of victory is played without doubling (Crawford rule).

## Controls
Tap a checker, then where to move it. Your home board is at the bottom right.`,
  options: [
    { key: 'length', label: 'Match length', type: 'select', default: 1, choices: [{ value: 1, label: 'Single game' }, { value: 3, label: '3 points' }, { value: 5, label: '5 points' }, { value: 7, label: '7 points' }] },
    { key: 'cube', label: 'Doubling cube', type: 'toggle', default: true },
  ],
  seatLabels: () => ['White (bottom)', 'Red'],
  engine: {
    setup: (o) => {
      const s: S = { b: [], bar: [0, 0], off: [0, 0], turn: 0, dice: [], left: [], phase: 'roll', cube: 1, owner: -1, useCube: o.options.cube !== false, crawford: false, crawfordDone: false, score: [0, 0], length: o.options.length || 1, game: 0, seed: o.seed, msg: '', last: [], opening: false, resultText: '' };
      newGame(s);
      return s;
    },
    toAct: (s) => (s.phase === 'roll' || s.phase === 'move' ? [s.turn] : s.phase === 'offer' ? [1 - s.turn] : []),
    legal: (s, seat) => {
      if (s.phase === 'roll' && seat === s.turn) return canDouble(s) ? [BTN.roll, BTN.double] : [BTN.roll];
      if (s.phase === 'offer' && seat === 1 - s.turn) return [BTN.take, BTN.drop];
      if (s.phase === 'move' && seat === s.turn) return legalSteps(s).map(stepAct);
      return [];
    },
    apply: (s0, a) => {
      const s: S = { ...s0, b: s0.b.slice(), bar: s0.bar.slice(), off: s0.off.slice(), left: s0.left.slice(), score: s0.score.slice() };
      if (a.k === 'double') { s.phase = 'offer'; s.msg = `${s.turn ? 'Red' : 'White'} doubles to ${s.cube * 2}`; return s; }
      if (a.k === 'take') { s.cube *= 2; s.owner = 1 - s.turn; s.phase = 'roll'; s.msg = 'Double taken'; return s; }
      if (a.k === 'drop') { endGame(s, s.turn, s.cube, 'Double declined'); return s; }
      if (a.k === 'roll') {
        const r = rng(s), d1 = r.range(1, 6), d2 = r.range(1, 6);
        s.dice = [d1, d2]; s.left = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2]; s.phase = 'move'; s.msg = ''; s.last = [];
        if (!legalSteps(s).length) { s.phase = 'none'; s.msg = 'No legal move'; }
        return s;
      }
      // a single checker step
      const pos = doStep(s, s.turn, { from: a.from, to: a.to, die: a.die });
      s.b = pos.b; s.bar = pos.bar; s.off = pos.off;
      s.left.splice(s.left.indexOf(a.die), 1);
      s.last = [...(s.last || []), a.from, a.to];
      if (s.off[s.turn] === 15) { const v = gameValue(s, s.turn); endGame(s, s.turn, v * s.cube, v === 3 ? 'Backgammon!' : v === 2 ? 'Gammon!' : 'Single game'); return s; }
      if (!s.left.length || !legalSteps(s).length) finishTurn(s);
      return s;
    },
    advance: (s0) => {
      const s: S = { ...s0, b: s0.b.slice(), bar: s0.bar.slice(), off: s0.off.slice(), score: s0.score.slice() };
      if (s.phase === 'none') { finishTurn(s); return s; }
      if (s.phase === 'between') { newGame(s); return s; }
      return s;
    },
    pause: (s) => (s.phase === 'between' ? 3500 : 1500),
    result: (s) => (s.phase === 'over' ? { winners: [s.score[0] > s.score[1] ? 0 : 1], scores: s.score, text: s.length > 1 ? `Match ${s.score[0]}–${s.score[1]}` : s.resultText } : null),
    status: (s, seat) => {
      if (s.phase === 'over') return '';
      if (s.phase === 'between') return `${s.resultText} — next game…`;
      if (s.phase === 'offer') return seat === 1 - s.turn ? `Your opponent doubles to ${s.cube * 2}. Take or pass?` : 'Waiting for an answer to your double';
      if (seat !== s.turn) return s.msg;
      if (s.phase === 'roll') return canDouble(s) ? 'Roll the dice or offer a double' : 'Roll the dice';
      if (s.phase === 'move') return `${s.msg ? s.msg + ' · ' : ''}Move ${s.left.join(' and ')}`;
      return s.msg;
    },
    bot: (s, seat, level: Level) => {
      if (s.phase === 'offer') return winProb(s, seat) >= (level === 1 ? 0.15 : 0.24) ? BTN.take : BTN.drop;
      if (s.phase === 'roll') {
        if (canDouble(s) && level > 1) { const w = winProb(s, seat); if (w > 0.7 && w < 0.92) return BTN.double; }
        return BTN.roll;
      }
      const seq = bestSequence(s, level);
      const legal = legalSteps(s);
      const m = seq[0];
      const pick = legal.find((x) => x.from === m.from && x.to === m.to) || legal[0];
      return stepAct(pick);
    },
  },
  sound: (a) => (a.k === 'roll' ? 'dice' : a.k === 'step' ? 'place' : 'click'),
  scene: (s, ctx) => {
    const W = 1180, H = 800, top = 40, bot = 760, px0 = 40, pw = 74, barW = 70, trayX = px0 + 12 * pw + barW + 26;
    const colX = (col: number) => px0 + col * pw + (col >= 6 ? barW : 0); // col 0..11 left→right
    const items: Item[] = [{ k: 'rect', x: 20, y: 20, w: trayX + 110 - 20, h: H - 40, r: 16, fill: '#5a3a1e' }];
    items.push({ k: 'rect', x: px0, y: top, w: 12 * pw + barW, h: bot - top, r: 6, fill: '#1e4d33' });
    items.push({ k: 'rect', id: 'bar', x: px0 + 6 * pw, y: top, w: barW, h: bot - top, fill: '#4a2f17', hl: 'soft' });
    items.push({ k: 'rect', id: 'off', x: trayX, y: top, w: 90, h: bot - top, r: 8, fill: '#3b2412', stroke: '#2a180a', hl: 'soft' });
    // which screen column/row each point occupies: bottom row has points 0..11 right→left
    const flip = ctx.seat === 1 && !ctx.local[0];
    const place = (i0: number) => { const i = flip ? 23 - i0 : i0; return i <= 11 ? { col: 11 - i, up: false } : { col: i - 12, up: true }; };
    const low = (p: number) => (p === 0) !== flip; // this player's side of the board is the bottom
    for (let i = 0; i < 24; i++) {
      const { col, up } = place(i), x = colX(col);
      const tipY = up ? top + 300 : bot - 300;
      const baseY = up ? top : bot;
      const fill = (col + (up ? 0 : 1)) % 2 ? '#c9a46a' : '#8c3b2a';
      items.push({ k: 'poly', id: 'pt' + i, x: 0, y: 0, pts: [x + 3, baseY, x + pw - 3, baseY, x + pw / 2, tipY], fill: s.last.includes(i) ? '#e3b341' : fill, hl: 'soft' });
      items.push({ k: 'text', x: x + pw / 2, y: up ? top - 8 : bot + 24, t: String(flip ? 24 - i : i + 1), size: 14, fill: '#d8c6a5' });
    }
    const R = 32;
    const col0 = '#f1eadb', col1 = '#b3261e';
    for (let i = 0; i < 24; i++) {
      const n = Math.abs(s.b[i]);
      if (!n) continue;
      const p = s.b[i] > 0 ? 0 : 1, { col, up } = place(i), x = colX(col) + pw / 2;
      const shown = Math.min(n, 5);
      for (let k = 0; k < shown; k++) {
        const y = up ? top + R + k * R * 1.9 : bot - R - k * R * 1.9;
        items.push({ k: 'piece', id: `c${i}_${k}`, x, y, r: R, shape: 'disc', fill: p ? col1 : col0, stroke: p ? '#5a0f0a' : '#7d7566', tgt: 'pt' + i, top: k === shown - 1, z: 3 });
      }
      if (n > 5) items.push({ k: 'text', x, y: up ? top + R + 4 * R * 1.9 + 8 : bot - R - 4 * R * 1.9 + 8, t: String(n), size: 22, fill: p ? '#fff' : '#222', z: 4 });
    }
    for (const p of [0, 1]) {
      for (let k = 0; k < s.bar[p]; k++) items.push({ k: 'piece', id: `bar${p}_${k}`, x: px0 + 6 * pw + barW / 2, y: low(p) ? (top + bot) / 2 + 60 + k * 26 : (top + bot) / 2 - 60 - k * 26, r: 28, shape: 'disc', fill: p ? col1 : col0, stroke: '#000', tgt: 'bar', top: true, z: 3 });
      for (let k = 0; k < s.off[p]; k++) items.push({ k: 'rect', x: trayX + 10, y: low(p) ? bot - 14 - k * 16 : top + 2 + k * 16, w: 70, h: 12, r: 3, fill: p ? col1 : col0, stroke: '#000', sw: 1 });
    }
    // dice and cube
    const dx = low(s.turn) ? px0 + 9 * pw + barW - 60 : px0 + 3 * pw - 60;
    s.dice.forEach((d, k) => items.push({ k: 'die', x: dx + k * 74, y: (top + bot) / 2 - 30, v: d, size: 60, fill: s.turn ? col1 : col0, pip: s.turn ? '#fff' : '#1f2328', op: s.left.length || s.phase !== 'move' ? 1 : 0.4 }));
    if (s.useCube) {
      const cy = s.owner < 0 ? (top + bot) / 2 - 28 : low(s.owner) ? bot - 70 : top + 14;
      items.push({ k: 'rect', x: trayX + 17, y: cy, w: 56, h: 56, r: 8, fill: '#fbfbf8', stroke: s.phase === 'offer' ? C.gold : '#333', sw: 3 });
      items.push({ k: 'text', x: trayX + 45, y: cy + 38, t: String(s.phase === 'offer' ? s.cube * 2 : s.cube === 1 ? 64 : s.cube), size: 26, fill: '#1f2328', weight: 800 });
    }
    items.push({ k: 'text', x: trayX + 45, y: H - 6, t: s.length > 1 ? `${s.score[0]}–${s.score[1]} / ${s.length}` : `${pipsOf(s, 0)} · ${pipsOf(s, 1)}`, size: 15, fill: '#d8c6a5' });
    void PCOL;
    return { w: W, h: H, items, banner: s.phase === 'between' ? s.resultText : undefined };
  },
};
function pipsOf(s: S, p: number) { return pips(s, p); }
export default game;
