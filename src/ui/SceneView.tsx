import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Item, Scene } from '../core/scene';
import { C } from '../core/scene';
import type { Action } from '../core/types';
import { ensureCardDefs } from '../kits/cards';
import { settings, useStore } from '../core/store';
import { sfx } from '../core/audio';

const isBtn = (id: string) => id.charCodeAt(0) === 64; // "@"
const P = (a: Action) => a.path || [];

export function consistent(a: Action, sel: string[]) {
  const p = P(a);
  if (a.set) {
    const items = p.filter((x) => !isBtn(x));
    return sel.every((x) => items.includes(x));
  }
  if (sel.length > p.length) return false;
  for (let i = 0; i < sel.length; i++) if (p[i] !== sel[i]) return false;
  return true;
}

export function complete(a: Action, sel: string[]) {
  const p = P(a);
  if (a.set) {
    if (p.some(isBtn)) return false;
    return p.length === sel.length && p.every((x) => sel.includes(x));
  }
  return p.length === sel.length && consistent(a, sel);
}

export function nextIds(legal: Action[], sel: string[]) {
  const out = new Set<string>();
  for (const a of legal) {
    if (!consistent(a, sel)) continue;
    const p = P(a);
    if (a.set) {
      const items = p.filter((x) => !isBtn(x));
      for (const x of items) if (!sel.includes(x)) out.add(x);
      if (items.length === sel.length) for (const b of p) if (isBtn(b)) out.add(b);
    } else if (p.length > sel.length) out.add(p[sel.length]);
  }
  return out;
}

/** one click on `id` given current partial path `cur` */
export function step(live: Action[], cur: string[], id: string): { fire?: Action; sel?: string[] } | null {
  const setMode = live.some((a) => a.set && consistent(a, cur));
  if (!isBtn(id) && setMode && cur.includes(id)) return { sel: cur.filter((x) => x !== id) };
  if (isBtn(id)) {
    const exact = live.find((a) => !a.set && P(a).length === cur.length + 1 && consistent(a, [...cur, id]));
    if (exact) return { fire: exact };
    const setA = live.find((a) => a.set && consistent(a, cur) && P(a).includes(id) && P(a).filter((x) => !isBtn(x)).length === cur.length);
    if (setA) return { fire: setA };
    if (live.some((a) => !a.set && consistent(a, [...cur, id]))) return { sel: [...cur, id] };
    return null;
  }
  const ext = [...cur, id];
  const m = live.filter((a) => consistent(a, ext));
  if (!m.length) return null;
  const done = m.find((a) => complete(a, ext));
  if (done) return { fire: done };
  return { sel: ext };
}

const FONT: Record<string, string> = {
  mono: "'JetBrains Mono', ui-monospace, monospace",
  sans: "system-ui, 'Segoe UI', Roboto, 'Noto Sans', sans-serif",
  serif: "Georgia, 'Noto Serif', 'DejaVu Serif', serif",
  cjk: "'OpenPlay CJK', 'Noto Serif CJK TC', 'Noto Sans CJK TC', serif",
  sym: "'OpenPlay Symbols', 'Noto Sans Symbols 2', 'DejaVu Sans', 'Segoe UI Symbol', sans-serif",
  deva: "'Noto Sans Devanagari', 'Mangal', 'Nirmala UI', sans-serif",
};

const DIE: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

function pentagon(r: number) {
  const w = r * 0.86;
  return `M0 ${-r} L${w} ${-r * 0.55} L${w * 1.05} ${r} L${-w * 1.05} ${r} L${-w} ${-r * 0.55} Z`;
}
function hexPts(r: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
}

function dotMark(cx: number, cy: number, size: number, occ: boolean, col: string) {
  return occ
    ? <circle cx={cx} cy={cy} r={size * 0.44} fill="none" stroke={col} stroke-width={size * 0.08} opacity={0.75} />
    : <circle cx={cx} cy={cy} r={size * 0.15} fill={col} opacity={0.7} />;
}

function shape(it: Item, nx0: boolean, sl: boolean, hn: boolean) {
  const ring = sl ? C.gold : hn ? C.purple : C.accent;
  const hlMode = it.hl;
  const nx = nx0 && hlMode !== 'none';
  const on = (nx && hlMode !== 'dot') || sl || hn;
  const soft = hlMode === 'soft' && !sl && !hn;
  switch (it.k) {
    case 'card':
      return (
        <>
          {(on || it.glow) && <rect x={-4} y={-4} width={108} height={148} rx={11} fill="none" stroke={on ? ring : it.glow} stroke-width={sl ? 6 : soft ? 2.5 : 3.5} opacity={soft ? 0.55 : 0.9} />}
          <use href={it.v == null ? '#cb' : `#cf-${it.v % 54}`} width={100} height={140} />
          {it.dim && <rect width={100} height={140} rx={8} fill="#000" opacity={0.4} />}
        </>
      );
    case 'rect':
      return (
        <>
          <rect width={it.w} height={it.h} rx={it.r || 0} fill={it.fill ?? 'none'} stroke={it.stroke} stroke-width={it.sw ?? (it.stroke ? 2 : 0)} stroke-dasharray={it.dash} />
          {on && <rect x={2} y={2} width={Math.max(0, it.w - 4)} height={Math.max(0, it.h - 4)} rx={it.r || 0} fill={ring} fill-opacity={sl ? 0.35 : soft ? 0.1 : 0.22} stroke={ring} stroke-width={soft ? 2 : 4} />}
          {nx && hlMode === 'dot' && !sl && dotMark(it.w / 2, it.h / 2, Math.min(it.w, it.h), !!it.occ, C.accent)}
        </>
      );
    case 'circle':
      return (
        <>
          <circle r={it.r} fill={it.fill ?? 'none'} stroke={it.stroke} stroke-width={it.sw ?? (it.stroke ? 2 : 0)} stroke-dasharray={it.dash} />
          {on && <circle r={Math.max(it.r, 9) + 3} fill={ring} fill-opacity={soft ? 0.12 : 0.25} stroke={ring} stroke-width={soft ? 2 : 3.5} />}
          {nx && hlMode === 'dot' && !sl && dotMark(0, 0, Math.max(it.r * 2, 20), !!it.occ, C.accent)}
        </>
      );
    case 'poly': {
      const pts = it.pts.reduce((s, v, i) => s + (i % 2 ? ',' : ' ') + v, '');
      return (
        <>
          <polygon points={pts} fill={it.fill ?? 'none'} stroke={it.stroke} stroke-width={it.sw ?? (it.stroke ? 2 : 0)} stroke-linejoin="round" />
          {on && <polygon points={pts} fill={ring} fill-opacity={0.3} stroke={ring} stroke-width={4} stroke-linejoin="round" />}
          {nx && hlMode === 'dot' && !sl && (() => {
            const xs = it.pts.filter((_, i) => i % 2 === 0), ys = it.pts.filter((_, i) => i % 2 === 1);
            const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cy = ys.reduce((a, b) => a + b, 0) / ys.length;
            return dotMark(cx, cy, Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), !!it.occ, C.accent);
          })()}
        </>
      );
    }
    case 'line':
      return <line x1={0} y1={0} x2={it.x2 - it.x} y2={it.y2 - it.y} stroke={it.stroke} stroke-width={it.sw ?? 2} stroke-dasharray={it.dash} stroke-linecap="round" />;
    case 'path':
      return (
        <>
          <path d={it.d} fill={it.fill ?? 'none'} stroke={it.stroke} stroke-width={it.sw ?? (it.stroke ? 2 : 0)} stroke-linejoin="round" stroke-linecap="round" />
          {on && <path d={it.d} fill={ring} fill-opacity={0.3} stroke={ring} stroke-width={4} />}
        </>
      );
    case 'text':
      return (
        <text text-anchor={it.anchor || 'middle'} font-size={it.size || 22} fill={it.fill || C.fg} font-weight={it.weight || 600}
          font-family={FONT[it.font || 'mono']} stroke={it.stroke} stroke-width={it.stroke ? 3 : 0} paint-order="stroke"
          fill-opacity={on ? 1 : undefined} text-decoration={on && it.id ? 'underline' : undefined}>
          {it.t}
        </text>
      );
    case 'piece': {
      const rr = it.r;
      const sh = it.shape || 'disc';
      let body = null;
      if (sh === 'stone') body = <circle r={rr} fill={it.fill === 'white' ? 'url(#g-stone-w)' : 'url(#g-stone-b)'} stroke="#000" stroke-opacity={0.35} stroke-width={1} />;
      else if (sh === 'marble') body = (
        <>
          <circle r={rr} fill={it.fill} stroke={it.stroke || 'rgba(0,0,0,.5)'} stroke-width={1.5} />
          <circle r={rr} fill="url(#g-shine)" />
        </>
      );
      else if (sh === 'shogi') body = <path d={pentagon(rr)} fill={it.fill} stroke={it.stroke || '#5a4520'} stroke-width={1.8} transform={it.flip ? 'rotate(180)' : undefined} />;
      else if (sh === 'ring') body = <circle r={rr} fill="none" stroke={it.fill} stroke-width={rr * 0.3} />;
      else if (sh === 'square') body = <rect x={-rr} y={-rr} width={rr * 2} height={rr * 2} rx={rr * 0.25} fill={it.fill} stroke={it.stroke || 'rgba(0,0,0,.45)'} stroke-width={2} />;
      else if (sh === 'hex') body = <polygon points={hexPts(rr)} fill={it.fill} stroke={it.stroke || 'rgba(0,0,0,.5)'} stroke-width={2} />;
      else if (sh === 'pawn') body = (
        <>
          <circle r={rr} fill={it.fill} stroke={it.stroke || 'rgba(0,0,0,.55)'} stroke-width={2.5} />
          <circle r={rr * 0.55} fill="none" stroke="rgba(255,255,255,.75)" stroke-width={rr * 0.16} />
        </>
      );
      else if (sh !== 'none') body = (
        <>
          <circle r={rr} fill={it.fill} stroke={it.stroke || 'rgba(0,0,0,.5)'} stroke-width={2} />
          <circle r={rr} fill="url(#g-shine)" />
          {it.king && <circle r={rr * 0.62} fill="none" stroke={it.gfill || '#ffd33d'} stroke-width={rr * 0.14} />}
        </>
      );
      return (
        <>
          {on && <circle r={rr + (soft ? 3 : 6)} fill={ring} fill-opacity={soft ? 0.1 : 0.22} stroke={ring} stroke-width={soft ? 2 : 4} />}
          {body}
          {it.glyph && (
            <text text-anchor="middle" dominant-baseline="central" y={sh === 'shogi' ? rr * 0.12 : 1}
              font-size={it.gsize || rr * 1.3} fill={it.gfill || '#fff'} font-family={FONT[it.font || 'sym']} font-weight={700}
              stroke={it.gstroke} stroke-width={it.gstroke ? Math.max(1.5, rr * 0.06) : 0} paint-order="stroke" stroke-linejoin="round"
              transform={it.flip ? 'rotate(180)' : undefined}>
              {it.glyph}
            </text>
          )}
        </>
      );
    }
    case 'die': {
      const s = it.size || 60;
      return (
        <>
          <rect width={s} height={s} rx={s * 0.18} fill={it.fill || '#fbfbf8'} stroke={it.held ? C.gold : on ? ring : '#57606a'} stroke-width={it.held || on ? 5 : 2} />
          {(DIE[it.v] || []).map(([px, py], i) => <circle key={i} cx={px * s} cy={py * s} r={s * 0.09} fill={it.pip || '#1f2328'} />)}
        </>
      );
    }
    case 'svg':
      return (
        <>
          <g dangerouslySetInnerHTML={{ __html: it.html }} />
          {on && <rect x={-3} y={-3} width={it.w + 6} height={it.h + 6} rx={8} fill={ring} fill-opacity={sl ? 0.3 : 0.18} stroke={ring} stroke-width={soft ? 2 : 4} />}
        </>
      );
  }
  return null;
}

export interface SceneViewProps {
  scene: Scene;
  legal: Action[];
  interactive: boolean;
  onAction(a: Action): void;
  hint?: Action | null;
  labels?: (id: string, a: Action) => string;
}

export function SceneView({ scene, legal, interactive, onAction, hint }: SceneViewProps) {
  const st = useStore(settings);
  ensureCardDefs(st);
  const [sel, setSel] = useState<string[]>([]);
  const [drag, setDrag] = useState<{ ids: Set<string>; dx: number; dy: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const ptr = useRef<any>(null);
  const lastTap = useRef<{ id: string; t: number }>({ id: '', t: 0 });

  const live = interactive ? legal : [];
  const legalKey = useMemo(() => JSON.stringify(legal.map(P)) + interactive, [legal, interactive]);
  useEffect(() => setSel([]), [legalKey]);
  const next = useMemo(() => nextIds(live, sel), [legalKey, sel]);
  const first = useMemo(() => nextIds(live, []), [legalKey]);
  const hintIds = useMemo(() => new Set(hint ? P(hint) : []), [hint]);

  const fire = (a: Action) => {
    setSel([]);
    onAction(a);
  };

  const tgtOf = (id: string) => scene.items.find((i) => i.id === id)?.tgt;
  const click = (id: string) => {
    if (!interactive || !id) return;
    const alias = tgtOf(id);
    const now = performance.now();
    const dbl = lastTap.current.id === id && now - lastTap.current.t < 330;
    lastTap.current = { id, t: now };
    if (dbl) {
      const auto = live.find((a) => a.auto && P(a)[0] === id);
      if (auto) return fire(auto);
    }
    let r = step(live, sel, id) || (alias ? step(live, sel, alias) : null);
    if (!r && sel.length) r = step(live, [], id);
    if (!r) {
      if (sel.length) setSel([]);
      return;
    }
    if (r.fire) fire(r.fire);
    else {
      setSel(r.sel!);
      sfx.play('tick');
    }
  };

  const unitsPerPx = () => {
    const m = svgRef.current?.getScreenCTM();
    return m && m.a ? 1 / m.a : 1;
  };

  const onDown = (e: PointerEvent) => {
    if (!interactive) return;
    const el = (e.target as Element).closest?.('[data-id]');
    const id = el?.getAttribute('data-id');
    if (!id) {
      if (sel.length) setSel([]);
      return;
    }
    const canDrag = (next.has(id) || first.has(id)) && !isBtn(id);
    const item = scene.items.find((i) => i.id === id);
    ptr.current = { id, x: e.clientX, y: e.clientY, moved: false, canDrag, ids: new Set([id, ...(item?.drag || [])]) };
    try { svgRef.current?.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  const onMove = (e: PointerEvent) => {
    const p = ptr.current;
    if (!p || !p.canDrag) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) < 9) return;
    p.moved = true;
    const k = unitsPerPx();
    setDrag({ ids: p.ids, dx: dx * k, dy: dy * k });
  };

  const onUp = (e: PointerEvent) => {
    const p = ptr.current;
    ptr.current = null;
    if (!p) return;
    if (!p.moved) return click(p.id);
    setDrag(null);
    let target: string | null = null;
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      const g = (el as Element).closest?.('[data-id]');
      const tid = g?.getAttribute('data-id');
      if (tid && !p.ids.has(tid)) { target = tid; break; }
    }
    if (!target) return;
    const base = next.has(p.id) ? sel : [];
    const r1 = step(live, base, p.id) || step(live, [], p.id);
    if (!r1) return;
    if (r1.fire) return fire(r1.fire);
    const alias = tgtOf(target);
    const r2 = step(live, r1.sel!, target) || (alias ? step(live, r1.sel!, alias) : null);
    if (r2?.fire) fire(r2.fire);
    else if (r2?.sel) setSel(r2.sel);
    else { setSel([]); sfx.play('error', 0.5); }
  };

  // items that appear for the first time with `from` start there and glide in on the next frame
  const seen = useRef<Set<string>>(new Set());
  const [, setSettle] = useState(0);
  const fresh = new Set<string>();
  if (st.anim !== 0) for (const it of scene.items) if (it.id && it.from && !seen.current.has(it.id)) fresh.add(it.id);
  useLayoutEffect(() => {
    const ids = new Set<string>();
    for (const it of scene.items) if (it.id) ids.add(it.id);
    seen.current = ids;
    if (fresh.size) requestAnimationFrame(() => requestAnimationFrame(() => setSettle((x) => x + 1)));
  });

  const trans = st.anim === 0 ? '' : `transform ${st.anim === 2 ? 0.13 : 0.26}s ease, opacity 0.2s`;

  const items = useMemo(() => {
    const arr = scene.items.map((it, i) => ({ it, i }));
    arr.sort((a, b) => (a.it.z || 0) - (b.it.z || 0) || a.i - b.i);
    return arr;
  }, [scene]);

  const buttons: { id: string; label: string; hint: boolean }[] = [];
  for (const id of next) {
    if (!isBtn(id)) continue;
    const a = live.find((a) => consistent(a, sel) && P(a).includes(id));
    const isLast = a && P(a)[P(a).length - 1] === id;
    const label = (a && a.btn && a.btn[id]) || (isLast && a && a.label) || id.slice(1).replace(/[-_]/g, ' ');
    buttons.push({ id, label, hint: hintIds.has(id) });
  }

  const dragIds = drag?.ids;
  const liftIds = new Set<string>();
  for (const sid of sel) for (const x of scene.items.find((i) => i.id === sid)?.drag || []) liftIds.add(x);
  return (
    <div class="scene-wrap">
      <svg ref={svgRef} class={'scene' + (interactive ? ' live' : '')} viewBox={`0 0 ${scene.w} ${scene.h}`} preserveAspectRatio="xMidYMid meet"
        onPointerDown={onDown as any} onPointerMove={onMove as any} onPointerUp={onUp as any} onPointerCancel={() => { ptr.current = null; setDrag(null); }}>
        {scene.bg && <rect width={scene.w} height={scene.h} fill={scene.bg} rx={18} />}
        {items.filter(({ it }) => !(dragIds && it.id && dragIds.has(it.id))).concat(items.filter(({ it }) => dragIds && it.id && dragIds.has(it.id))).map(({ it, i }) => {
          const id = it.id;
          const nx = (!!id && next.has(id)) || (!!it.top && !!it.tgt && next.has(it.tgt));
          const sl = !!id && (sel.includes(id) || liftIds.has(id));
          const hn = !!id && hintIds.has(id);
          const off = drag && id && drag.ids.has(id) ? drag : null;
          const fr = id && fresh.has(id) ? it.from : null;
          const x = fr ? fr.x : it.x + (off ? off.dx : 0);
          let y = fr ? fr.y : it.y + (off ? off.dy : 0);
          if (it.k === 'card' && sl) y -= 18;
          const style: any = {
            transform: `translate(${x}px,${y}px)` + (it.rot ? ` rotate(${it.rot}deg)` : '') + (it.s && it.s !== 1 ? ` scale(${it.s})` : ''),
          };
          // only items with a stable id animate; anonymous decorations just appear where they belong
          if (off || fr || !id) style.transition = 'none';
          else if (trans && !it.still) style.transition = trans;
          if (it.op != null) style.opacity = it.op;
          if (it.k === 'text' && !id) style.pointerEvents = 'none';
          if (off) style.pointerEvents = 'none';
          const cls = 'it' + (nx ? ' nx' : '') + (sl ? ' sl' : '') + (it.cls ? ' ' + it.cls : '');
          return (
            <g key={id ?? '_' + i} data-id={id} class={cls} style={style}>
              {shape(it, nx, sl, hn)}
            </g>
          );
        })}
        {scene.banner && (
          <g style={{ pointerEvents: 'none' }}>
            {(() => {
              const fs = Math.min(26, (scene.w * 0.86) / (scene.banner.length * 0.62));
              const bw = Math.min(scene.w * 0.94, scene.banner.length * fs * 0.62 + 50);
              return (
                <>
                  <rect x={scene.w / 2 - bw / 2} y={scene.h / 2 - 34} width={bw} height={68} rx={14} fill="rgba(13,17,23,.88)" stroke={C.accent} stroke-width={2} />
                  <text x={scene.w / 2} y={scene.h / 2 + fs * 0.35} text-anchor="middle" font-size={fs} font-weight={700} fill={C.fg} font-family={FONT.mono}>{scene.banner}</text>
                </>
              );
            })()}
          </g>
        )}
      </svg>
      {(buttons.length > 0 || sel.length > 0) && (
        <div class="abar">
          {buttons.map((b) => (
            <button key={b.id} class={'btn' + (b.hint ? ' hint' : '')} onClick={() => click(b.id)}>{b.label}</button>
          ))}
          {sel.length > 0 && <button class="btn ghost" onClick={() => setSel([])}>Cancel</button>}
        </div>
      )}
    </div>
  );
}
