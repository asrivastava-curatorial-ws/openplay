import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { swipe, useKeys } from '../../kits/arcade';

interface Tile { id: number; v: number; r: number; c: number; gone?: boolean; pop?: boolean; fresh?: boolean }
interface G { tiles: Tile[]; score: number; next: number; merges?: Tile[] }

const COL: Record<number, [string, string]> = {
  2: ['#30363d', '#e6edf3'], 4: ['#3d444d', '#e6edf3'], 8: ['#9e6a03', '#fff'], 16: ['#bd561d', '#fff'], 32: ['#da3633', '#fff'], 64: ['#e5534b', '#fff'],
  128: ['#d29922', '#0d1117'], 256: ['#e3b341', '#0d1117'], 512: ['#3fb950', '#0d1117'], 1024: ['#1f6feb', '#fff'], 2048: ['#a371f7', '#fff'],
};
const colour = (v: number) => COL[v] || ['#db61a2', '#fff'];

function slide(g: G, n: number, dir: 'left' | 'right' | 'up' | 'down') {
  const tiles = g.tiles.filter((t) => !t.gone).map((t) => ({ ...t, pop: false, fresh: false }));
  const at = new Map(tiles.map((t) => [t.r * n + t.c, t]));
  let moved = false, gained = 0;
  const out: Tile[] = [], merges: Tile[] = [];
  for (let line = 0; line < n; line++) {
    const cells: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      const p = dir === 'left' ? [line, k] : dir === 'right' ? [line, n - 1 - k] : dir === 'up' ? [k, line] : [n - 1 - k, line];
      cells.push(p as [number, number]);
    }
    const row = cells.map(([r, c]) => at.get(r * n + c)).filter(Boolean) as Tile[];
    let k = 0;
    for (let j = 0; j < row.length; j++) {
      const t = row[j], [r, c] = cells[k];
      if (j + 1 < row.length && row[j + 1].v === t.v) {
        const u = row[j + 1];
        out.push({ ...t, r, c, gone: true }, { ...u, r, c, gone: true });
        merges.push({ id: g.next++, v: t.v * 2, r, c, pop: true });
        gained += t.v * 2; moved = true; j++;
      } else {
        if (t.r !== r || t.c !== c) moved = true;
        out.push({ ...t, r, c });
      }
      k++;
    }
  }
  return moved ? { tiles: out, merges, score: g.score + gained, next: g.next } : null;
}

function addTile(g: G, n: number, f: () => number): G {
  const taken = new Set(g.tiles.filter((t) => !t.gone).map((t) => t.r * n + t.c));
  const free = [...Array(n * n).keys()].filter((i) => !taken.has(i));
  if (!free.length) return g;
  const i = free[Math.floor(f() * free.length)];
  return { ...g, tiles: [...g.tiles, { id: g.next, v: f() < 0.9 ? 2 : 4, r: Math.floor(i / n), c: i % n, fresh: true }], next: g.next + 1 };
}
const stuck = (g: G, n: number) => (['left', 'right', 'up', 'down'] as const).every((d) => !slide({ ...g, next: g.next }, n, d));

function Game2048({ options, seed, sfx, onEnd }: GameProps) {
  const n = +options.size || 4;
  const rand = useRef(rng({ seed }).f);
  const [g, setG] = useState<G>(() => addTile(addTile({ tiles: [], score: 0, next: 1 }, n, rand.current), n, rand.current));
  const [undo, setUndo] = useState<G | null>(null);
  const [won, setWon] = useState(false);
  const [over, setOver] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const t0 = useRef(Date.now());

  const go = (dir: 'left' | 'right' | 'up' | 'down') => {
    if (over || busy.current) return;
    const nx = slide({ ...g }, n, dir);
    if (!nx) return;
    busy.current = true;
    setUndo(g);
    setG(nx);
    sfx.play(nx.score > g.score ? 'pop' : 'tick', 0.5);
    setTimeout(() => {
      const after = addTile({ tiles: [...nx.tiles.filter((t) => !t.gone), ...(nx.merges || [])], score: nx.score, next: nx.next }, n, rand.current);
      setG(after);
      busy.current = false;
      if (!won && after.tiles.some((t) => t.v >= 2048)) { setWon(true); sfx.play('win'); }
      if (stuck(after, n)) {
        setOver(true);
        const best = Math.max(...after.tiles.map((t) => t.v));
        setTimeout(() => onEnd({ won: best >= 2048, score: after.score, time: Date.now() - t0.current, text: `Score ${after.score} · biggest tile ${best}` }), 700);
      }
    }, 110);
  };

  useKeys((k) => {
    const m: Record<string, 'left' | 'right' | 'up' | 'down'> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
    if (m[k]) go(m[k]);
    if (k === 'u' || k === 'z') doUndo();
  });
  useEffect(() => (box.current ? swipe(box.current, (d) => { if (d !== 'tap') go(d); }, 24) : undefined), [g, over]);
  const doUndo = () => { if (undo && !busy.current && !over) { setG(undo); setUndo(null); sfx.play('click'); } };

  const gap = 10, size = 100, B = n * size + (n + 1) * gap;
  const best = Math.max(...g.tiles.map((t) => t.v));
  return (
    <>
      <div class="cg-hud">
        <span>Score <b>{g.score}</b></span>
        <span>Best tile <b>{best}</b></span>
        <button class="btn" disabled={!undo || over} onClick={doUndo}>↶ Undo</button>
      </div>
      <div class="cg-center">
        <div ref={box} class="t2048" style={{ width: `min(92vw, 62vh, ${B}px)`, aspectRatio: '1', touchAction: 'none' }}>
          <svg viewBox={`0 0 ${B} ${B}`} style={{ width: '100%', height: '100%', display: 'block' }}>
            <rect width={B} height={B} rx="14" fill="#161b22" stroke="#30363d" stroke-width="2" />
            {[...Array(n * n).keys()].map((i) => <rect key={'e' + i} x={gap + (i % n) * (size + gap)} y={gap + Math.floor(i / n) * (size + gap)} width={size} height={size} rx="10" fill="#0d1117" />)}
            {g.tiles.map((t) => {
              const [bg, fg] = colour(t.v), x = gap + t.c * (size + gap), y = gap + t.r * (size + gap), digits = String(t.v).length;
              return (
                <g key={t.id} class={'t2048-tile' + (t.pop ? ' pop' : '') + (t.fresh ? ' fresh' : '')} style={{ transform: `translate(${x}px, ${y}px)`, opacity: t.gone ? 0.9 : 1 }}>
                  <g class="t2048-in" style={{ transformOrigin: `${size / 2}px ${size / 2}px` }}>
                    <rect width={size} height={size} rx="10" fill={bg} />
                    <text x={size / 2} y={size / 2 + (digits > 3 ? 11 : 14)} text-anchor="middle" font-size={digits <= 2 ? 44 : digits === 3 ? 36 : digits === 4 ? 28 : 22} font-weight="800" font-family="'JetBrains Mono',monospace" fill={fg}>{t.v}</text>
                  </g>
                </g>
              );
            })}
          </svg>
          {(over || (won && !over)) && <div class="t2048-msg">{over ? 'No more moves' : '2048! Keep going'}</div>}
        </div>
      </div>
      <div class="pad">
        {(['left', 'up', 'down', 'right'] as const).map((d) => <button key={d} class="btn" aria-label={d} onPointerDown={(e) => { e.preventDefault(); go(d); }}>{{ left: '◀', up: '▲', down: '▼', right: '▶' }[d]}</button>)}
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Game2048,
  options: [{ key: 'size', label: 'Board', type: 'select', default: 4, choices: [3, 4, 5, 6].map((v) => ({ value: v, label: `${v}×${v}` })) }],
  rules: `## Goal
Slide the tiles to join equal numbers and build a **2048** tile — then keep going for a high score.

## How to play
- Swipe (or use the arrow keys, WASD or the buttons) to slide every tile as far as it goes.
- Two tiles with the same number merge into one with their sum, which is added to your score.
- A new 2 or 4 appears after every move. The game ends when no move is possible.

**Undo** takes back your last move (U or Z on the keyboard).`,
};
export default game;
