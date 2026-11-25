import type { TurnGame, Action, Level } from '../../core/types';
import { C, PCOL } from '../../core/scene';
import type { Item } from '../../core/scene';
import { rng } from '../../core/rng';
import { validWords } from '../../kits/words';
import { CENTRE, N, PREMIUM, Trie, VALUE, evaluate, generateMoves, newBag, type Move, type Placement } from '../../kits/wordtiles';

let VALID = new Set<string>();
export const ready = validWords().then((v) => { VALID = v; });
const valid = (w: string) => VALID.has(w);
let TRIE: Trie | null = null;

interface Staged { i: number; cell: number; letter: string }
interface S {
  board: string[]; blank: boolean[]; bag: string[]; racks: string[][]; scores: number[]; turn: number; players: number;
  staged: Staged[]; pendingBlank: { i: number; cell: number } | null; swap: number[] | null;
  passes: number; last: { cells: number[]; text: string } | null; log: string[]; over: boolean; seed: number; moveNo: number;
}

const placedOf = (s: S): Placement[] => s.staged.map((t) => ({ cell: t.cell, letter: t.letter, blank: s.racks[s.turn][t.i] === '?' }));
const rackLeft = (s: S, seat: number) => s.racks[seat].reduce((a, t) => a + VALUE[t], 0);

function draw(s: S, seat: number, f: () => number) {
  while (s.racks[seat].length < 7 && s.bag.length) s.racks[seat].push(s.bag.splice(Math.floor(f() * s.bag.length), 1)[0]);
}
function endGame(s: S, out: number) {
  // everyone loses what is left on their rack; whoever went out gains it
  let sum = 0;
  for (let p = 0; p < s.players; p++) { const v = rackLeft(s, p); s.scores[p] -= v; sum += v; }
  if (out >= 0) s.scores[out] += sum;
  s.over = true;
}

function legal(s: S, seat: number): Action[] {
  if (s.over || seat !== s.turn) return [];
  if (s.pendingBlank) return [...'abcdefghijklmnopqrstuvwxyz'.split('').map((ch) => ({ k: 'blank', ch, path: ['@b' + ch], label: ch.toUpperCase() })), { k: 'unblank', path: ['@cancel'], label: 'Cancel' }];
  const rack = s.racks[seat];
  if (s.swap) {
    const out: Action[] = rack.map((_, i) => ({ k: 'mark', i, path: ['t' + i] }));
    if (s.swap.length) out.push({ k: 'swapGo', path: ['@swapgo'], label: `Exchange ${s.swap.length}` });
    out.push({ k: 'swapOff', path: ['@swapoff'], label: 'Cancel' });
    return out;
  }
  const out: Action[] = [];
  const stagedCells = new Set(s.staged.map((t) => t.cell)), stagedTiles = new Set(s.staged.map((t) => t.i));
  for (let i = 0; i < rack.length; i++) {
    if (stagedTiles.has(i)) continue;
    for (let c = 0; c < N * N; c++) if (!s.board[c] && !stagedCells.has(c)) out.push({ k: 'stage', i, c, path: ['t' + i, 'c' + c] });
  }
  for (const t of s.staged) out.push({ k: 'unstage', c: t.cell, path: ['c' + t.cell] });
  if (s.staged.length) {
    out.push({ k: 'recall', path: ['@recall'], label: 'Recall' });
    const ev = evaluate(s.board, s.blank, placedOf(s), valid);
    if (ev.ok) out.push({ k: 'play', path: ['@play'], label: `Play ${ev.main!.toUpperCase()} · ${ev.score}` });
  } else {
    out.push({ k: 'shuffle', path: ['@shuffle'], label: 'Shuffle' });
    if (s.bag.length >= 7) out.push({ k: 'swapOn', path: ['@swap'], label: 'Exchange' });
    out.push({ k: 'pass', path: ['@pass'], label: 'Pass' });
  }
  return out;
}

function apply(s0: S, a: Action): S {
  const s: S = { ...s0, board: s0.board.slice(), blank: s0.blank.slice(), bag: s0.bag.slice(), racks: s0.racks.map((r) => r.slice()), scores: s0.scores.slice(), staged: s0.staged.slice(), log: s0.log.slice() };
  const f = rng({ seed: s.seed * 7919 + s.moveNo * 31 + 1 }).f, rack = s.racks[s.turn];
  const next = () => { s.staged = []; s.swap = null; s.pendingBlank = null; s.turn = (s.turn + 1) % s.players; s.moveNo++; };
  switch (a.k) {
    case 'stage': if (rack[a.i] === '?') s.pendingBlank = { i: a.i, cell: a.c }; else s.staged.push({ i: a.i, cell: a.c, letter: rack[a.i] }); break;
    case 'blank': s.staged.push({ i: s.pendingBlank!.i, cell: s.pendingBlank!.cell, letter: a.ch }); s.pendingBlank = null; break;
    case 'unblank': s.pendingBlank = null; break;
    case 'unstage': s.staged = s.staged.filter((t) => t.cell !== a.c); break;
    case 'recall': s.staged = []; break;
    case 'shuffle': for (let i = rack.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [rack[i], rack[j]] = [rack[j], rack[i]]; } break;
    case 'swapOn': s.swap = []; break;
    case 'swapOff': s.swap = null; break;
    case 'mark': s.swap = s.swap!.includes(a.i) ? s.swap!.filter((x) => x !== a.i) : [...s.swap!, a.i]; break;
    case 'swapGo': {
      const give = s.swap!.map((i) => rack[i]);
      s.racks[s.turn] = rack.filter((_, i) => !s.swap!.includes(i));
      draw(s, s.turn, f);
      s.bag.push(...give);
      s.log.push(`${s.turn}|exchanged ${give.length}`);
      s.passes++; s.last = null;
      next();
      if (s.passes >= 2 * s.players) endGame(s, -1);
      break;
    }
    case 'pass': s.log.push(`${s.turn}|passed`); s.passes++; s.last = null; next(); if (s.passes >= 2 * s.players) endGame(s, -1); break;
    case 'play': {
      const placed = placedOf(s), ev = evaluate(s.board, s.blank, placed, valid);
      for (const p of placed) { s.board[p.cell] = p.letter; s.blank[p.cell] = p.blank; }
      const used = new Set(s.staged.map((t) => t.i));
      s.racks[s.turn] = rack.filter((_, i) => !used.has(i));
      s.scores[s.turn] += ev.score;
      s.last = { cells: placed.map((p) => p.cell), text: `${ev.words.map((w) => w.toUpperCase()).join(', ')} · ${ev.score}${placed.length === 7 ? ' (all seven!)' : ''}` };
      s.log.push(`${s.turn}|${s.last.text}`);
      s.passes = 0;
      const seat = s.turn;
      draw(s, seat, f);
      next();
      if (!s.racks[seat].length && !s.bag.length) endGame(s, seat);
      break;
    }
  }
  return s;
}

// ---------------- computer player ----------------
const PLANS = new Map<string, { kind: 'play'; move: Move } | { kind: 'swap'; tiles: string[] } | { kind: 'pass' }>();
const leaveValue = (left: string[]) => {
  const vow = left.filter((t) => 'aeiou'.includes(t)).length, con = left.length - vow - left.filter((t) => t === '?').length;
  let v = left.filter((t) => t === '?').length * 12 + left.filter((t) => t === 's').length * 4 - Math.abs(vow - con) * 2.5;
  if (left.includes('q') && !left.includes('u')) v -= 8;
  return v;
};
function choose(s: S, seat: number, level: Level) {
  TRIE = TRIE || new Trie(VALID);
  const rack = s.racks[seat], moves = generateMoves(s.board, s.blank, rack, TRIE, valid);
  const f = rng({ seed: s.seed + s.moveNo * 977 }).f;
  if (!moves.length) return s.bag.length >= 7 ? { kind: 'swap' as const, tiles: rack.filter((t) => !'?s'.includes(t)).slice(0, 4) } : { kind: 'pass' as const };
  const left = (m: Move) => { const r = rack.slice(); for (const t of m.tiles) r.splice(r.indexOf(t.blank ? '?' : t.letter), 1); return r; };
  if (level >= 3) {
    const val = (m: Move) => m.score + (s.bag.length ? leaveValue(left(m)) : 0) - m.tiles.filter((t) => t.blank).length * (m.score < 30 ? 15 : 0);
    return { kind: 'play' as const, move: moves.reduce((a, b) => (val(b) > val(a) ? b : a)) };
  }
  moves.sort((a, b) => b.score - a.score);
  const pick = level <= 1 ? moves.slice(Math.floor(moves.length * 0.4), Math.max(Math.floor(moves.length * 0.4) + 1, Math.floor(moves.length * 0.9))) : moves.slice(0, Math.max(1, Math.ceil(moves.length * 0.15)));
  return { kind: 'play' as const, move: pick[Math.floor(f() * pick.length)] };
}
function bot(s: S, seat: number, level: Level): Action {
  const acts = legal(s, seat), find = (o: Record<string, any>) => acts.find((a) => Object.keys(o).every((k) => a[k] === o[k]))!;
  const key = `${s.seed}:${s.moveNo}:${level}`;
  if (!PLANS.has(key)) { if (PLANS.size > 200) PLANS.clear(); PLANS.set(key, choose(s, seat, level)); }
  const plan = PLANS.get(key)!;
  if (plan.kind === 'pass') return find({ k: s.staged.length ? 'recall' : 'pass' });
  if (plan.kind === 'swap') {
    if (s.staged.length) return find({ k: 'recall' });
    if (!s.swap) return find({ k: 'swapOn' });
    const rack = s.racks[seat], want: number[] = [];
    for (const t of plan.tiles) { const i = rack.findIndex((x, j) => x === t && !want.includes(j)); if (i >= 0) want.push(i); }
    const toggle = want.find((i) => !s.swap!.includes(i)) ?? s.swap.find((i) => !want.includes(i));
    return toggle !== undefined ? find({ k: 'mark', i: toggle }) : find({ k: 'swapGo' });
  }
  const m = plan.move, rack = s.racks[seat];
  if (s.pendingBlank) { const t = m.tiles.find((x) => x.cell === s.pendingBlank!.cell); return t ? find({ k: 'blank', ch: t.letter }) : find({ k: 'unblank' }); }
  if (s.staged.some((t) => !m.tiles.some((x) => x.cell === t.cell && x.letter === t.letter))) return find({ k: 'recall' });
  const todo = m.tiles.find((x) => !s.staged.some((t) => t.cell === x.cell));
  if (!todo) return find({ k: 'play' });
  const usedI = new Set(s.staged.map((t) => t.i)), i = rack.findIndex((x, j) => !usedI.has(j) && x === (todo.blank ? '?' : todo.letter));
  return find({ k: 'stage', i, c: todo.cell });
}

// ---------------- drawing ----------------
const PCOLR: Record<string, string> = { W3: '#b62324', W2: '#a8326e', L3: '#1158c7', L2: '#1b7c83' };
function tile(items: Item[], id: string | undefined, x: number, y: number, s: number, letter: string, blank: boolean, o: { staged?: boolean; last?: boolean; tgt?: string; dim?: boolean } = {}) {
  items.push({ k: 'rect', id, x, y, w: s - 2, h: s - 2, r: s * 0.14, fill: o.dim ? '#8b7d62' : '#f3e2bf', stroke: o.staged ? '#d29922' : o.last ? '#3fb950' : '#a68a5b', sw: o.staged || o.last ? 3 : 1.5, tgt: o.tgt, hl: 'soft', z: 5 });
  if (letter !== '?') items.push({ k: 'text', x: x + s * 0.46, y: y + s * 0.68, t: letter.toUpperCase(), size: s * 0.56, fill: blank ? '#9a6700' : '#24292f', weight: 800, tgt: o.tgt ?? id, z: 6 });
  if (!blank && letter !== '?') items.push({ k: 'text', x: x + s * 0.8, y: y + s * 0.88, t: String(VALUE[letter]), size: s * 0.24, fill: '#57606a', weight: 700, tgt: o.tgt ?? id, z: 6 });
}

const game: TurnGame<S> = {
  kind: 'turn',
  workerBot: true,
  rules: `## Goal
Score the most points by making words on the board, crossword-style.

## A turn
- **Place tiles:** tap a tile on your rack, then a square. Tiles must lie in one row or column with no gaps, and join tiles already on the board (the first word covers the centre ★). Every new word formed must be in the word list. Tap a placed tile to take it back, or **Recall** all. Then **Play**.
- **Exchange:** swap any of your tiles for new ones (needs at least seven tiles in the bag) — your turn ends.
- **Pass.**

## Scoring
Add the letter values of every word you made. **L2/L3** squares double or triple a new letter; **W2/W3** squares double or triple the whole word. Using all seven tiles in one turn earns **50** extra. A blank tile (shown empty) is any letter you choose and scores nothing.

## End
The game ends when someone uses their last tile and the bag is empty, or after everyone has passed or exchanged twice in a row. Tiles left on a rack are subtracted (and given to the player who went out).`,
  seatLabels: (_o, n) => Array.from({ length: n }, (_, i) => `Player ${i + 1}`),
  engine: {
    hidden: true,
    setup: ({ players, seed }) => {
      const s: S = { board: Array(N * N).fill(''), blank: Array(N * N).fill(false), bag: newBag(), racks: Array.from({ length: players }, () => []), scores: Array(players).fill(0), turn: 0, players, staged: [], pendingBlank: null, swap: null, passes: 0, last: null, log: [], over: false, seed, moveNo: 0 };
      const f = rng({ seed }).f;
      for (let p = 0; p < players; p++) draw(s, p, f);
      return s;
    },
    toAct: (s) => (s.over ? [] : [s.turn]),
    legal,
    apply: (s, a) => apply(s, a),
    view: (s, seat) => ({ ...s, racks: s.racks.map((r, p) => (p === seat ? r : r.map(() => '#'))), staged: seat === s.turn ? s.staged : [], bag: s.bag.map(() => '#'), pendingBlank: seat === s.turn ? s.pendingBlank : null, swap: seat === s.turn ? s.swap : null }),
    result: (s) => {
      if (!s.over) return null;
      const best = Math.max(...s.scores), winners = s.scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
      return { winners, scores: s.scores, draw: winners.length > 1, text: s.scores.map((v, i) => `P${i + 1} ${v}`).join(' · ') };
    },
    status: (s) => `Bag ${s.bag.length} · ${s.scores.map((v, i) => `P${i + 1} ${v}`).join(' · ')}`,
    bot,
  },
  sound: (a) => (a.k === 'play' ? 'chime' : a.k === 'stage' ? 'place' : 'click'),
  scene: (v: S, ctx) => {
    const S0 = 42, B = N * S0, portrait = ctx.portrait, items: Item[] = [];
    const ox = 10, oy = 10, rackY = oy + B + 16, panelX = portrait ? 10 : B + 40;
    const me = ctx.seat >= 0 ? ctx.seat : v.turn, myTurn = v.turn === me && !v.over;
    items.push({ k: 'rect', x: ox - 4, y: oy - 4, w: B + 8, h: B + 8, r: 8, fill: '#3b2f22' });
    const staged = new Map(v.staged.map((t) => [t.cell, t])), lastSet = new Set(v.last?.cells || []);
    for (let i = 0; i < N * N; i++) {
      const x = ox + (i % N) * S0, y = oy + Math.floor(i / N) * S0, pr = PREMIUM[i];
      items.push({ k: 'rect', id: !v.board[i] && !staged.has(i) ? 'c' + i : undefined, x: x + 1, y: y + 1, w: S0 - 2, h: S0 - 2, r: 4, fill: pr ? PCOLR[pr] : '#1c2128', hl: 'soft' });
      if (!v.board[i] && !staged.has(i)) {
        if (i === CENTRE) items.push({ k: 'text', x: x + S0 / 2, y: y + S0 * 0.68, t: '★', size: S0 * 0.5, fill: '#f2cc60', font: 'sym', tgt: 'c' + i });
        else if (pr) items.push({ k: 'text', x: x + S0 / 2, y: y + S0 * 0.62, t: pr, size: S0 * 0.3, fill: '#ffffffcc', weight: 700, tgt: 'c' + i });
      }
      if (v.board[i]) tile(items, undefined, x + 1, y + 1, S0, v.board[i], v.blank[i], { last: lastSet.has(i) });
      const st = staged.get(i);
      if (st) tile(items, 'c' + i, x + 1, y + 1, S0, st.letter, v.racks[me][st.i] === '?', { staged: true });
    }
    // rack
    const rack = v.racks[me] || [], usedI = new Set(v.staged.map((t) => t.i)), T = 58;
    const rx = portrait ? ox + (B - 7 * (T + 6)) / 2 : ox + (B - 7 * (T + 6)) / 2;
    items.push({ k: 'rect', x: rx - 10, y: rackY - 6, w: 7 * (T + 6) + 14, h: T + 12, r: 10, fill: '#5c4630' });
    rack.forEach((t, i) => {
      if (usedI.has(i) || t === '#') return;
      const marked = v.swap?.includes(i);
      tile(items, 't' + i, rx + i * (T + 6), rackY + (marked ? -10 : 0), T, t, t === '?', { staged: marked });
    });
    // panel
    const px = panelX, py = portrait ? rackY + T + 30 : oy;
    v.scores.forEach((sc, p) => {
      const y = py + 10 + p * 46, act = p === v.turn && !v.over;
      items.push({ k: 'rect', x: px, y, w: 250, h: 38, r: 8, fill: act ? '#1f6feb33' : '#161b22', stroke: act ? C.accent : C.line, sw: 2 });
      items.push({ k: 'circle', x: px + 20, y: y + 19, r: 8, fill: PCOL[p % PCOL.length] });
      items.push({ k: 'text', x: px + 38, y: y + 26, t: `${ctx.names[p] || 'Player ' + (p + 1)}`, size: 17, fill: C.fg, anchor: 'start', weight: act ? 800 : 500 });
      items.push({ k: 'text', x: px + 238, y: y + 26, t: String(sc), size: 19, fill: C.gold, anchor: 'end', weight: 800 });
    });
    let ly = py + 20 + v.players * 46;
    items.push({ k: 'text', x: px, y: ly, t: `Tiles in bag: ${v.bag.length}`, size: 16, fill: C.muted, anchor: 'start' }); ly += 28;
    if (myTurn && v.staged.length) {
      const ev = evaluate(v.board, v.blank, v.staged.map((t) => ({ cell: t.cell, letter: t.letter, blank: v.racks[me][t.i] === '?' })), valid);
      items.push({ k: 'text', x: px, y: ly, t: ev.ok ? `${ev.words.map((w) => w.toUpperCase()).join(', ')} = ${ev.score}` : ev.error || '', size: 16, fill: ev.ok ? C.green : C.red, anchor: 'start', weight: 700 }); ly += 28;
    } else if (v.pendingBlank) { items.push({ k: 'text', x: px, y: ly, t: 'Choose a letter for the blank', size: 16, fill: C.gold, anchor: 'start' }); ly += 28; }
    else if (v.swap) { items.push({ k: 'text', x: px, y: ly, t: 'Tap tiles to exchange', size: 16, fill: C.gold, anchor: 'start' }); ly += 28; }
    for (const line of v.log.slice(-6).reverse()) {
      const [p, text] = line.split('|');
      items.push({ k: 'text', x: px, y: ly, t: `P${+p + 1}: ${text}`.slice(0, 34), size: 14, fill: C.muted, anchor: 'start' }); ly += 22;
    }
    const W = portrait ? B + 20 : B + 320, H = portrait ? ly + 20 : Math.max(rackY + T + 20, ly + 20);
    return { w: W, h: H, items, banner: v.over ? 'Game over' : undefined };
  },
};
export default game;
