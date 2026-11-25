/** Playing surface for the crosswords: grid, clue lists, on-screen keys (letters or akshara palette). */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { EndInfo } from '../core/types';
import type { Sfx } from '../core/audio';
import { fmtTime } from '../core/util';
import { useKeys } from './arcade';
import type { CwGrid, CwWord } from './crossword';

const ROWS_EN = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

export function CrosswordView({ grid, palette, sfx, onEnd, title, upper = true }: { grid: CwGrid; palette?: string[]; sfx: Sfx; onEnd(e: EndInfo): void; title: string; upper?: boolean }) {
  const { w, h, cells, words, nums } = grid;
  const [fill, setFill] = useState<string[]>(() => cells.map(() => ''));
  const [sel, setSel] = useState(() => words[0].r * w + words[0].c);
  const [across, setAcross] = useState(words[0].across);
  const [wrong, setWrong] = useState<Set<number>>(new Set());
  const [helps, setHelps] = useState(0);
  const [done, setDone] = useState(false);
  const t0 = useRef(Date.now());
  const wordAt = (i: number, a: boolean): CwWord | undefined => words.find((x) => x.across === a && (a ? Math.floor(i / w) === x.r && i % w >= x.c && i % w < x.c + x.units.length : i % w === x.c && Math.floor(i / w) >= x.r && Math.floor(i / w) < x.r + x.units.length));
  const cur = wordAt(sel, across) || wordAt(sel, !across)!;
  const curCells = useMemo(() => cur.units.map((_, k) => (cur.r + (cur.across ? 0 : k)) * w + cur.c + (cur.across ? k : 0)), [cur]);
  useEffect(() => { if (!wordAt(sel, across) && wordAt(sel, !across)) setAcross(!across); }, [sel]);
  const show = (u: string) => (upper ? u.toUpperCase() : u);

  const finish = (f: string[], hh: number) => {
    if (done || !cells.every((c, i) => c === null || f[i] === c)) return;
    setDone(true); sfx.play('win');
    const time = Date.now() - t0.current;
    setTimeout(() => onEnd({ won: true, time, score: hh, lowIsBetter: true, text: `${title} solved in ${fmtTime(time)}${hh ? ` with ${hh} reveal${hh > 1 ? 's' : ''}` : ''}` }), 1200);
  };
  const step = (dir: number) => { const k = curCells.indexOf(sel) + dir; if (k >= 0 && k < curCells.length) setSel(curCells[k]); };
  const enter = (u: string) => {
    if (done) return;
    const f = fill.slice(); f[sel] = u; setFill(f);
    if (wrong.has(sel)) { const nw = new Set(wrong); nw.delete(sel); setWrong(nw); }
    sfx.play('tick', 0.25);
    const k = curCells.indexOf(sel);
    const next = curCells.slice(k + 1).find((i) => !f[i]) ?? curCells[Math.min(k + 1, curCells.length - 1)];
    setSel(next);
    finish(f, helps);
  };
  const back = () => {
    if (done) return;
    const f = fill.slice();
    if (f[sel]) { f[sel] = ''; setFill(f); return; }
    const k = curCells.indexOf(sel);
    if (k > 0) { f[curCells[k - 1]] = ''; setFill(f); setSel(curCells[k - 1]); }
  };
  const jump = (dir: number) => { const k = words.indexOf(cur), nx = words[(k + dir + words.length) % words.length]; setAcross(nx.across); setSel(nx.r * w + nx.c); };
  const tap = (i: number) => { if (cells[i] === null) return; if (i === sel && wordAt(i, !across)) setAcross(!across); else setSel(i); };
  const check = () => { const nw = new Set<number>(); fill.forEach((u, i) => { if (u && u !== cells[i]) nw.add(i); }); setWrong(nw); sfx.play(nw.size ? 'error' : 'chime', 0.5); };
  const reveal = (all: boolean) => {
    const f = fill.slice();
    for (const i of all ? curCells : [sel]) f[i] = cells[i]!;
    setFill(f); setHelps(helps + 1); setWrong(new Set());
    finish(f, helps + 1);
  };
  useKeys((k, e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Backspace') back();
    else if (k === 'Tab' || k === 'Enter') { e.preventDefault(); jump(e.shiftKey ? -1 : 1); }
    else if (k === ' ') setAcross(!across);
    else if (k.startsWith('Arrow')) {
      const a = k === 'ArrowLeft' || k === 'ArrowRight', d = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1;
      if (a !== across && wordAt(sel, a)) { setAcross(a); return; }
      let r = Math.floor(sel / w), c = sel % w;
      do { r += a ? 0 : d; c += a ? d : 0; } while (r >= 0 && c >= 0 && r < h && c < w && cells[r * w + c] === null);
      if (r >= 0 && c >= 0 && r < h && c < w) setSel(r * w + c);
    } else if (!palette && /^[a-zA-Z]$/.test(k)) enter(k.toLowerCase());
  });

  const clueLine = (x: CwWord) => `${x.num} ${x.across ? 'Across' : 'Down'}`;
  return (
    <div class="cw">
      <div class="cg-hud">
        <button class="btn" onClick={check} disabled={done}>Check</button>
        <button class="btn" onClick={() => reveal(false)} disabled={done}>Reveal square</button>
        <button class="btn" onClick={() => reveal(true)} disabled={done}>Reveal word</button>
      </div>
      <div class="cw-main">
        <div class="cw-grid" style={{ gridTemplateColumns: `repeat(${w}, var(--cs))`, '--cs': `min(46px, calc(min(94vw, 58vh) / ${Math.max(w, h)}))` } as any}>
          {cells.map((u, i) => u === null ? <div key={i} class="cw-x" /> : (
            <button key={i} class={'cw-c' + (i === sel ? ' sel' : curCells.includes(i) ? ' word' : '') + (wrong.has(i) ? ' bad' : '') + (done ? ' done' : '')} onClick={() => tap(i)}>
              {nums[i] > 0 && <small>{nums[i]}</small>}<span class={palette ? 'cw-hi' : ''}>{fill[i] ? show(fill[i]) : ''}</span>
            </button>
          ))}
        </div>
        <div class="cw-clues">
          {[true, false].map((a) => (
            <div key={String(a)}><h4>{a ? 'Across' : 'Down'}</h4>
              <ol>{words.filter((x) => x.across === a).map((x) => <li key={x.num} class={x === cur ? 'on' : x.units.every((uu, k) => fill[(x.r + (a ? 0 : k)) * w + x.c + (a ? k : 0)] === uu) ? 'ok' : ''} onClick={() => { setAcross(a); setSel(x.r * w + x.c); }}><b>{x.num}</b> {x.clue}</li>)}</ol>
            </div>
          ))}
        </div>
      </div>
      <div class="cw-bar"><button class="btn" onClick={() => jump(-1)}>‹</button><span><b>{clueLine(cur)}</b> {cur.clue}</span><button class="btn" onClick={() => jump(1)}>›</button></div>
      <div class="cw-keys">
        {palette ? (
          <div class="cw-pal">{palette.map((u) => <button key={u} class="wg-k" onPointerDown={(e) => { e.preventDefault(); enter(u); }}>{u}</button>)}<button class="wg-k wide" onPointerDown={(e) => { e.preventDefault(); back(); }}>⌫</button></div>
        ) : ROWS_EN.map((row, r) => (
          <div key={r} class="wg-kr">{row.split('').map((ch) => <button key={ch} class="wg-k" onPointerDown={(e) => { e.preventDefault(); enter(ch.toLowerCase()); }}>{ch}</button>)}{r === 2 && <button class="wg-k wide" onPointerDown={(e) => { e.preventDefault(); back(); }}>⌫</button>}</div>
        ))}
      </div>
    </div>
  );
}
