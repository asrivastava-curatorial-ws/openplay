import type { TurnGame, Level, Action } from '../../core/types';
import { rng } from '../../core/rng';
import { C, PCOL, type Item } from '../../core/scene';
import { layout, players, note } from '../../kits/board';

interface S { np: number; dice: number[]; turn: number; turnPts: number; scores: number[]; phase: 'start' | 'pick' | 'farkle' | 'over'; target: number; finalFrom: number; seed: number; msg: string; setAside: number }

/** points for a set of dice where every die must count; returns 0 if any die does not score */
function points(d: number[]): number {
  if (!d.length) return 0;
  const c = [0, 0, 0, 0, 0, 0, 0];
  d.forEach((x) => c[x]++);
  const n = d.length;
  if (n === 6) {
    if (c.slice(1).every((x) => x === 1)) return 1500;
    if (c.filter((x) => x === 2).length === 3) return 1500;
    if (c.filter((x) => x === 3).length === 2) return 2500;
    if (c.includes(4) && c.includes(2)) return 1500;
  }
  let pts = 0;
  for (let f = 1; f <= 6; f++) {
    let k = c[f];
    if (k >= 3) { pts += k === 6 ? 3000 : k === 5 ? 2000 : k === 4 ? 1000 : f === 1 ? 1000 : f * 100; k = 0; }
    if (k) { if (f === 1) pts += 100 * k; else if (f === 5) pts += 50 * k; else return 0; }
  }
  return pts;
}

/** every subset (by index) of the dice that scores with all of its dice */
function scoringSets(dice: number[]): number[][] {
  const out: number[][] = [], n = dice.length;
  for (let m = 1; m < 1 << n; m++) {
    const idx = [...Array(n).keys()].filter((i) => m & (1 << i));
    if (points(idx.map((i) => dice[i]))) out.push(idx);
  }
  return out;
}

function roll(s: S, n: number): S {
  const t: S = { ...s, dice: [], msg: '' };
  const r = rng(t);
  t.dice = Array.from({ length: n }, () => r.range(1, 6));
  if (!scoringSets(t.dice).length) { t.phase = 'farkle'; t.msg = 'Farkle! No scoring dice'; }
  else t.phase = 'pick';
  return t;
}

function endTurn(s: S, bank: boolean) {
  if (bank) s.scores[s.turn] += s.turnPts;
  if (s.finalFrom < 0 && s.scores[s.turn] >= s.target) s.finalFrom = s.turn;
  s.turnPts = 0; s.setAside = 0;
  s.turn = (s.turn + 1) % s.np;
  s.dice = [];
  s.phase = s.finalFrom === s.turn ? 'over' : 'start';
}

const act = (idx: number[], how: 'roll' | 'bank'): Action => ({ k: how, keep: idx, path: [...idx.map((i) => 'd' + i), '@' + how], set: true, label: how === 'roll' ? 'Keep & roll' : 'Keep & bank' });

const game: TurnGame<S> = {
  kind: 'turn',
  rules: `## Goal
Be the first to reach the target score (10,000 by default). When someone reaches it, everyone else gets one last turn.

## A turn
- Roll six dice. Set aside at least one scoring die or combination (tap the dice), then either **roll** the remaining dice or **bank** your points.
- If a roll has no scoring dice at all, that's a **Farkle**: you lose the points from this turn.
- If all six dice have scored, you may roll all six again ("hot dice").

## Scoring
- Single 1: 100 · single 5: 50
- Three of a kind: face × 100 (three 1s: 1,000) · four of a kind: 1,000 · five: 2,000 · six: 3,000
- Straight 1–6: 1,500 · three pairs: 1,500 · four of a kind + a pair: 1,500 · two triplets: 2,500`,
  options: [{ key: 'target', label: 'Target', type: 'select', default: 10000, choices: [{ value: 3000, label: '3,000' }, { value: 5000, label: '5,000' }, { value: 10000, label: '10,000' }] }],
  engine: {
    setup: (o) => ({ np: o.players, dice: [], turn: 0, turnPts: 0, scores: Array(o.players).fill(0), phase: 'start', target: o.options.target || 10000, finalFrom: -1, seed: o.seed, msg: '', setAside: 0 }),
    toAct: (s) => (s.phase === 'start' || s.phase === 'pick' ? [s.turn] : []),
    legal: (s, seat) => {
      if (seat !== s.turn) return [];
      if (s.phase === 'start') return [{ k: 'start', path: ['@roll'], label: 'Roll' }];
      if (s.phase !== 'pick') return [];
      const out: Action[] = [];
      for (const idx of scoringSets(s.dice)) { out.push(act(idx, 'roll')); out.push(act(idx, 'bank')); }
      return out;
    },
    apply: (s0, a) => {
      let s: S = { ...s0, scores: s0.scores.slice() };
      if (a.k === 'start') return roll(s, 6);
      const kept = a.keep.map((i: number) => s.dice[i]);
      s.turnPts += points(kept);
      s.setAside += kept.length;
      if (a.k === 'bank') { s.msg = `Banked ${s.turnPts}`; endTurn(s, true); return s; }
      const left = 6 - s.setAside;
      if (left === 0) { s.setAside = 0; s = roll(s, 6); s.msg = 'Hot dice!'; return s; }
      return roll(s, left);
    },
    advance: (s0) => { const s: S = { ...s0, scores: s0.scores.slice() }; s.turnPts = 0; endTurn(s, false); return s; },
    pause: () => 1500,
    result: (s) => {
      if (s.phase !== 'over') return null;
      const best = Math.max(...s.scores);
      return { winners: s.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), scores: s.scores };
    },
    status: (s, seat) => (seat !== s.turn ? s.msg : s.phase === 'start' ? (s.finalFrom >= 0 ? 'Last turn! ' : '') + 'Roll six dice' : s.phase === 'pick' ? `Turn: ${s.turnPts} — pick scoring dice, then roll or bank` : s.msg),
    bot: (s, seat, level: Level) => {
      if (s.phase === 'start') return { k: 'start', path: ['@roll'], label: 'Roll' };
      const sets = scoringSets(s.dice);
      // keep the most points, but with fewer dice when it is only 1s and 5s
      let best = sets[0], bv = -Infinity;
      for (const idx of sets) {
        const pts = points(idx.map((i) => s.dice[i]));
        const left = 6 - s.setAside - idx.length;
        const v = pts + (left === 0 ? 400 : left * (level === 1 ? 0 : 45));
        if (v > bv) { bv = v; best = idx; }
      }
      const pts = s.turnPts + points(best.map((i) => s.dice[i]));
      const left = 6 - s.setAside - best.length;
      const mustCatchUp = s.finalFrom >= 0 && s.scores[seat] + pts <= Math.max(...s.scores);
      const leader = Math.max(...s.scores.filter((_, i) => i !== seat));
      let bankAt = left === 0 ? Infinity : left >= 5 ? 2000 : left === 4 ? 1000 : left === 3 ? 500 : 300;
      if (level === 1) bankAt = 350;
      if (level === 3 && leader - s.scores[seat] > 3000) bankAt *= 1.6;
      if (s.scores[seat] + pts >= s.target && s.finalFrom < 0) bankAt = 0;
      const bank = !mustCatchUp && pts >= bankAt;
      return act(best, bank ? 'bank' : 'roll');
    },
  },
  sound: (a) => (a.k === 'bank' ? 'coin' : 'dice'),
  scene: (s, ctx) => {
    const L = layout(ctx, 760, 520);
    const items: Item[] = [{ k: 'rect', x: L.bx + 10, y: L.by + 10, w: 740, h: 500, r: 24, fill: '#1d5c3a', stroke: '#0f3a24', sw: 6 }];
    const dsz = 90;
    s.dice.forEach((v, i) => items.push({ k: 'die', id: 'd' + i, x: L.bx + 60 + i * (dsz + 22), y: L.by + 150, v, size: dsz }));
    for (let k = 0; k < s.setAside; k++) items.push({ k: 'die', x: L.bx + 60 + k * 62, y: L.by + 380, v: 1, size: 48, fill: '#3b4a42', pip: '#3b4a42' });
    items.push({ k: 'text', x: L.bx + 380, y: L.by + 80, t: s.phase === 'farkle' ? 'FARKLE!' : `Turn points: ${s.turnPts}`, size: 34, fill: s.phase === 'farkle' ? C.red : '#fff', weight: 800 });
    if (s.setAside) items.push({ k: 'text', x: L.bx + 60, y: L.by + 360, t: 'set aside', size: 16, fill: '#cfe7d6', anchor: 'start' });
    items.push(...players(L, s.scores.map((sc, p) => ({ name: ctx.names[p], active: s.phase !== 'over' && s.turn === p, extra: sc.toLocaleString(), col: PCOL[p] }))));
    if (!L.portrait) items.push(note(L, 4, `Target ${s.target.toLocaleString()}${s.finalFrom >= 0 ? ' · final round' : ''}`));
    return { w: L.W, h: L.H, items };
  },
};
export default game;
