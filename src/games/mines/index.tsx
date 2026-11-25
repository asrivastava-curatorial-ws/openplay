import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentGame, GameProps } from '../../core/types';
import { rng } from '../../core/rng';
import { fmtTime } from '../../core/util';

const LEVELS: Record<string, [number, number, number]> = { easy: [9, 9, 10], medium: [16, 16, 40], hard: [30, 16, 99] };
const NUM = ['', '#58a6ff', '#3fb950', '#f85149', '#a371f7', '#f0883e', '#39c5cf', '#e6edf3', '#8b949e'];

function Mines({ options, seed, sfx, onEnd }: GameProps) {
  const portrait = innerHeight > innerWidth;
  let [cols, rows, count] = LEVELS[options.level] || LEVELS.easy;
  if (options.level === 'hard' && portrait) [cols, rows] = [rows, cols];
  const N = cols * rows;
  const [mine, setMine] = useState<boolean[] | null>(null);
  const [open, setOpen] = useState<boolean[]>(() => Array(N).fill(false));
  const [flag, setFlag] = useState<boolean[]>(() => Array(N).fill(false));
  const [state, setState] = useState<'play' | 'won' | 'lost'>('play');
  const [boom, setBoom] = useState(-1);
  const [flagMode, setFlagMode] = useState(false);
  const [t0, setT0] = useState(0);
  const [now, setNow] = useState(0);
  const press = useRef<{ i: number; timer: any; long: boolean } | null>(null);

  useEffect(() => {
    if (!t0 || state !== 'play') return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [t0, state]);

  const nb = (i: number) => {
    const r = Math.floor(i / cols), c = i % cols, out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) out.push(rr * cols + cc);
    }
    return out;
  };
  const counts = useMemo(() => (mine ? mine.map((_, i) => nb(i).filter((j) => mine[j]).length) : []), [mine]);

  const place = (safe: number) => {
    const r = rng({ seed });
    const banned = new Set([safe, ...nb(safe)]);
    const cells = Array.from({ length: N }, (_, i) => i).filter((i) => !banned.has(i));
    r.shuffle(cells);
    const m = Array(N).fill(false);
    cells.slice(0, count).forEach((i) => (m[i] = true));
    return m;
  };

  const reveal = (start: number[], m: boolean[], o: boolean[], f: boolean[]) => {
    const cnt = m.map((_, i) => nb(i).filter((j) => m[j]).length);
    const stack = start.slice();
    let hit = -1;
    while (stack.length) {
      const i = stack.pop()!;
      if (o[i] || f[i]) continue;
      o[i] = true;
      if (m[i]) { hit = i; continue; }
      if (cnt[i] === 0) stack.push(...nb(i));
    }
    return hit;
  };

  const finish = (o: boolean[], m: boolean[], hit: number) => {
    if (hit >= 0) {
      setBoom(hit);
      setState('lost');
      setOpen(o.map((x, i) => x || m[i]));
      sfx.play('boom');
      setTimeout(() => onEnd({ won: false, text: 'You hit a mine.' }), 900);
      return;
    }
    if (o.filter((x, i) => !x && !m[i]).length === 0) {
      setState('won');
      setFlag(m.slice());
      const time = Date.now() - (t0 || Date.now());
      setTimeout(() => onEnd({ won: true, time, score: Math.round(time / 1000), lowIsBetter: true, text: `Cleared in ${fmtTime(time)}` }), 500);
    }
  };

  const act = (i: number, asFlag: boolean) => {
    if (state !== 'play') return;
    if (asFlag) {
      if (open[i]) return;
      const f = flag.slice();
      f[i] = !f[i];
      setFlag(f);
      sfx.play('tick');
      return;
    }
    if (flag[i]) return;
    let m = mine;
    if (!m) { m = place(i); setMine(m); setT0(Date.now()); setNow(Date.now()); }
    const o = open.slice();
    let hit = -1;
    if (open[i]) {
      // chord: open neighbours when the right number of flags surrounds a number
      const cnt = nb(i).filter((j) => m![j]).length;
      if (cnt && nb(i).filter((j) => flag[j]).length === cnt) hit = reveal(nb(i), m, o, flag);
      else return;
    } else hit = reveal([i], m, o, flag);
    sfx.play(hit >= 0 ? 'boom' : 'pop', 0.6);
    setOpen(o);
    finish(o, m, hit);
  };

  const down = (i: number, e: PointerEvent) => {
    if (e.button === 2) return;
    press.current = { i, long: false, timer: setTimeout(() => { if (press.current) { press.current.long = true; act(i, true); navigator.vibrate?.(30); } }, 420) };
  };
  const up = (i: number, e: PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p || p.i !== i) return;
    clearTimeout(p.timer);
    if (p.long || e.button === 2) return;
    act(i, flagMode);
  };

  const S = 32;
  const flags = flag.filter(Boolean).length;
  const time = t0 ? (state === 'play' ? now : now) - t0 : 0;
  return (
    <>
      <div class="cg-hud">
        <span>Mines <b>{count - flags}</b></span>
        <span>Time <b>{fmtTime(Math.max(0, time))}</b></span>
        <button class={'btn' + (flagMode ? ' on' : '')} onClick={() => setFlagMode(!flagMode)}>{flagMode ? '⚑ Flag mode on' : '⚑ Flag mode'}</button>
      </div>
      <div class="cg-center">
        <svg class="cg-canvas" viewBox={`0 0 ${cols * S + 8} ${rows * S + 8}`} style={{ width: '100%', height: '100%' }} onContextMenu={(e) => e.preventDefault()}>
          <rect width={cols * S + 8} height={rows * S + 8} rx="8" fill="#161b22" />
          {Array.from({ length: N }, (_, i) => {
            const x = 4 + (i % cols) * S, y = 4 + Math.floor(i / cols) * S;
            const o = open[i];
            return (
              <g key={i} transform={`translate(${x} ${y})`} style={{ cursor: 'pointer' }}
                onPointerDown={(e) => down(i, e as any)} onPointerUp={(e) => up(i, e as any)} onPointerLeave={() => { if (press.current?.i === i) { clearTimeout(press.current.timer); press.current = null; } }}
                onContextMenu={(e) => { e.preventDefault(); act(i, true); }}>
                <rect x="1" y="1" width={S - 2} height={S - 2} rx="4" fill={o ? (i === boom ? '#f85149' : '#0d1117') : '#30363d'} stroke={o ? '#21262d' : '#484f58'} />
                {o && mine && mine[i] && <circle cx={S / 2} cy={S / 2} r={S * 0.26} fill={i === boom ? '#fff' : '#e6edf3'} />}
                {o && mine && !mine[i] && counts[i] > 0 && <text x={S / 2} y={S / 2 + 6} text-anchor="middle" font-size="18" font-weight="800" font-family="'JetBrains Mono',monospace" fill={NUM[counts[i]]}>{counts[i]}</text>}
                {!o && flag[i] && <path d={`M${S * 0.36} ${S * 0.8}V${S * 0.2}L${S * 0.74} ${S * 0.36}L${S * 0.36} ${S * 0.52}`} fill="#f85149" stroke="#f85149" stroke-width="2" stroke-linejoin="round" />}
                {state === 'lost' && flag[i] && mine && !mine[i] && <path d={`M8 8L${S - 8} ${S - 8}M${S - 8} 8L8 ${S - 8}`} stroke="#f85149" stroke-width="3" />}
              </g>
            );
          })}
        </svg>
      </div>
    </>
  );
}

const game: ComponentGame = {
  kind: 'component',
  Component: Mines,
  options: [{ key: 'level', label: 'Difficulty', type: 'select', default: 'easy', choices: [{ value: 'easy', label: 'Beginner 9×9' }, { value: 'medium', label: 'Intermediate 16×16' }, { value: 'hard', label: 'Expert 30×16' }] }],
  rules: `## Goal
Uncover every square that does not hide a mine.

## Play
- Tap (or click) a square to uncover it. Your first tap is always safe.
- A number tells you how many of the 8 surrounding squares hold mines.
- Long-press, right-click, or switch on **Flag mode** to mark a square you think is a mine.
- Tap an uncovered number whose mines are all flagged to open all its other neighbours at once.`,
};
export default game;
